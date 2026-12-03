#!/usr/bin/env node
/* 性能基线与预算棘轮（开发用，不参与站点运行）
 *
 * Chromium + CDP 节流：CPU 4x、Slow 4G（1.6 Mbps 下行 / 750 kbps 上行 / 150 ms）。每个 run 都是新 context（冷缓存）：
 *   1. 冷加载：LCP（含元素）、显形时刻 is-ready、FCP、CLS、长任务、传输字节、字体切片数、DOM 节点
 *   2. 脚本化交互：开记忆卡到可见、转场结束、Esc 收回、切到档案夹再回本子——用 Event Timing 量输入到处理完的时长
 *   3. 滚动：1.8 秒里 rAF 的最大帧间隔（卡顿的代理指标）
 * 各指标取 RUNS 次的中位数。有 tools/perf-baseline.json 时按容差比较，超了就 FAIL。
 * 主机速度校准：先跑固定 CPU 循环，基线记录 _hostMs；审计后段机器变慢时，CPU 类指标按实测漂移归一化，网络类指标直接比。
 *
 * 用法：
 *   node tools/perf-web.cjs                 预热 1 次 + 测 5 次取中位数，和基线比（没有基线只报告）；自带 H2 静态服务在 8378
 *   node tools/perf-web.cjs --runs=3        测 3 次（仍先预热）
 *   node tools/perf-web.cjs --warmup=false  不预热（只用于排查冷机差异）
 *   node tools/perf-web.cjs --update        默认移动档 headless 跑完才覆盖基线；GPU/tag/desktop 不允许更新
 *   node tools/perf-web.cjs --desktop       1280×900 桌面展台，只报告，不碰基线
 *   node tools/perf-web.cjs --gpu --tag=gpu 有头 + GPU 光栅（窗口在屏幕外）：看首帧与滚动的真实帧间隔，不进基线
 *   node tools/perf-web.cjs --url=http://127.0.0.1:8377/web/index.html   用别的服务（例如 http-server，但它不压缩文本）
 * 产出：tools/out/perf/report.json、report.md
 * 服务：自带 HTTP/2（openssl 自签证书）+ 文本压缩，贴近 GitHub Pages / Cloudflare；openssl 不可用时退回 HTTP/1.1（6 个连接会被字体占满，LCP 偏晚）。
 */
const fs = require('fs');
const path = require('path');
const { finish } = require('./lib.cjs');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'tools', 'out', 'perf');
const BASELINE = path.join(ROOT, 'tools', 'perf-baseline.json');
const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] === undefined ? true : m[2]] : [a, true];
}));
const RUNS = Math.max(1, Number(args.runs || 5));
const WARMUP = args.warmup === false ? 0 : 1;
const PORT = Number(args.port || 8378);
// --root 指向别的目录（比如从快照里解出来的旧版 web/）就能在同一套服务下量“改前”
const SERVE = args.root ? path.resolve(String(args.root)) : ROOT;
const TAG = args.tag ? `-${String(args.tag)}` : '';
let URL = args.url;
const DESKTOP = !!args.desktop;
const GPU = !!args.gpu;
const CPU = Number(args.cpu || 4);
const NET = { latency: 150, down: Math.round(1.6 * 1024 * 1024 / 8), up: Math.round(750 * 1024 / 8) };
const errors = [];
let PROTOCOL = 'http/1.1';

/* 自带静态服务，尽量贴近线上：
 *   - 文本 gzip（http-server 裸传 CSS/JS，基线会比 GitHub Pages / Cloudflare 悲观一倍）
 *   - 优先 HTTP/2（用 openssl 签一张本机自签证书，Playwright 忽略证书错误）。HTTP/1.1 只有 6 个连接，
 *     17 个字体切片会把 LCP 图片排到几秒后，线上 H2/H3 不会这样。openssl 不可用时退回 HTTP/1.1并在报告里写明。
 */
const http = require('http');
const http2 = require('http2');
const zlib = require('zlib');
const { execFileSync } = require('child_process');
const { ENGINES, findChrome } = require('./lib.cjs');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };

function handler(req, res) {
  const rel = decodeURIComponent((req.url || '/').split('?')[0]);
  const file = path.normalize(path.join(SERVE, rel === '/' ? 'web/index.html' : rel));
  if (!file.startsWith(SERVE)) { res.writeHead(403); return res.end(); }
  fs.readFile(file, (err, buf) => {
    if (err) { res.writeHead(404); return res.end('not found'); }
    const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
    const headers = { 'content-type': type, 'cache-control': 'no-store' };
    const gzippable = /^(text\/|application\/json|image\/svg)/.test(type) && buf.length > 1024;
    const accepts = String(req.headers['accept-encoding'] || '');
    if (gzippable && /br/.test(accepts)) { headers['content-encoding'] = 'br'; buf = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 5 } }); }
    else if (gzippable && /gzip/.test(accepts)) { headers['content-encoding'] = 'gzip'; buf = zlib.gzipSync(buf, { level: 6 }); }
    res.writeHead(200, headers);
    res.end(buf);
  });
}

function ensureCert(dir) {
  const key = path.join(dir, 'key.pem'), cert = path.join(dir, 'cert.pem');
  if (fs.existsSync(key) && fs.existsSync(cert)) return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
  fs.mkdirSync(dir, { recursive: true });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', key, '-out', cert, '-days', '365', '-subj', '/CN=127.0.0.1'], { stdio: 'ignore' });
  return { key: fs.readFileSync(key), cert: fs.readFileSync(cert) };
}

async function startServer(port) {
  try {
    const { key, cert } = ensureCert(path.join(OUT, 'certs'));
    const srv = http2.createSecureServer({ key, cert, allowHTTP1: true }, handler);
    await new Promise((r, j) => { srv.listen(port, '127.0.0.1', r); srv.on('error', j); });
    PROTOCOL = 'h2';
    URL = URL || `https://127.0.0.1:${port}/web/index.html`;
    return srv;
  } catch (err) {
    errors.push(`HTTP/2 起不来（${err.message.split('\n')[0]}），退回 HTTP/1.1：6 个连接会被字体占满，LCP 会偏晚`);
  }
  const srv = http.createServer(handler);
  await new Promise((r) => srv.listen(port, '127.0.0.1', r));
  PROTOCOL = 'http/1.1';
  URL = URL || `http://127.0.0.1:${port}/web/index.html`;
  return srv;
}

/* 自己起浏览器：和 lib.open 一样收控制台错误，但多了 ignoreHTTPSErrors（自签证书）。
   --gpu 用有头模式（窗口放到屏幕外）走 GPU 光栅：headless 是软件光栅，首帧和滚动的帧间隔会被光栅化拖长，不代表真机。 */
async function launch(setup, width, height, mobile, scale) {
  const browser = await ENGINES.chromium.launch({ executablePath: findChrome(), headless: !GPU, args: ['--window-position=-2400,-2400', `--window-size=${width + 20},${height + 120}`] });
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: mobile, isMobile: mobile, ignoreHTTPSErrors: true });
  const page = await ctx.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') pageErrors.push('console: ' + m.text() + (m.location().url ? ' @ ' + m.location().url : '')); });
  if (setup) await setup({ page, ctx });
  await page.goto('about:blank', { waitUntil: 'load' });
  return { browser, page, pageErrors };
}

/* 在任何页面脚本之前装好观察器 */
const INIT = () => {
  const P = { lcp: null, cls: 0, longtasks: [], events: [], readyAt: null, textAt: null, gaps: [] };
  window.__perf = P;
  const desc = (el) => {
    if (!el) return '';
    const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 2).join('.') : '';
    return el.tagName.toLowerCase() + (cls ? '.' + cls : '');
  };
  try {
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) P.lcp = { t: e.startTime, size: e.size, renderTime: e.renderTime, loadTime: e.loadTime, el: desc(e.element), url: e.url || '' };
    }).observe({ type: 'largest-contentful-paint', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) P.cls += e.value; }).observe({ type: 'layout-shift', buffered: true });
    new PerformanceObserver((l) => { for (const e of l.getEntries()) P.longtasks.push({ t: e.startTime, d: e.duration }); }).observe({ type: 'longtask', buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries()) P.events.push({ name: e.name, t: e.startTime, d: e.duration, delay: e.processingStart - e.startTime, proc: e.processingEnd - e.processingStart, el: desc(e.target) });
    }).observe({ type: 'event', buffered: true, durationThreshold: 16 });
  } catch (err) { P.err = String(err); }
  const mark = () => {
    const el = document.documentElement;
    if (!el) return;
    if (!P.readyAt && el.classList.contains('is-ready')) P.readyAt = performance.now();
    if (!P.textAt && el.classList.contains('fonts-ready')) P.textAt = performance.now();
  };
  // init script 跑在 <html> 出现之前，所以观察 document 整棵树，不能直接 observe documentElement
  new MutationObserver(mark).observe(document, { attributes: true, attributeFilter: ['class'], subtree: true });
  addEventListener('DOMContentLoaded', mark);
};

/* 页面里的交互脚本：全部用 performance.now() 记时刻，避开协议往返的误差。
   起点放在 click() 之前，同步处理耗时也算进 openVisible / openSettle；超时返回 -1，由调用方显式判失败。 */
const INTERACT = async () => {
  const M = window.PM.motion;
  const raf = () => new Promise((r) => requestAnimationFrame(r));
  const until = async (fn, t0, timeout) => {
    while (!fn()) { if (performance.now() - t0 > (timeout || 5000)) return -1; await raf(); }
    return performance.now() - t0;
  };
  const settle = async (t0) => { await raf(); return until(() => !M.isTransitioning(), t0); };
  const out = {};
  const note = document.querySelector('.note[data-id]');
  if (!note) return { error: 'no .note[data-id] on home' };
  const lt0 = window.__perf.longtasks.length;
  const ev0 = window.__perf.events.length;
  let t0 = performance.now();
  note.click();
  out.clickSync = performance.now() - t0;
  out.openVisible = await until(() => { const c = document.getElementById('mcard'); return c && !c.hidden; }, t0);
  out.openSettle = await settle(t0);
  await new Promise((r) => setTimeout(r, 300));
  t0 = performance.now();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  out.closeSync = performance.now() - t0;
  out.closeHidden = await until(() => document.getElementById('mcard').hidden, t0);
  out.closeSettle = await settle(t0);
  await new Promise((r) => setTimeout(r, 200));
  t0 = performance.now();
  document.querySelector('.tab[data-tab="archives"]').click();
  out.tabSync = performance.now() - t0;
  out.tabDom = await until(() => { const p = document.querySelector('.page[data-tab="archives"]'); return p && p.parentNode && p.parentNode.id === 'app'; }, t0);
  out.tabSettle = await settle(t0);
  await new Promise((r) => setTimeout(r, 200));
  t0 = performance.now();
  document.querySelector('.tab[data-tab="home"]').click();
  out.backSync = performance.now() - t0;
  out.backSettle = await settle(t0);
  out.longtasks = window.__perf.longtasks.slice(lt0).reduce((s, x) => s + x.d, 0);
  const evs = window.__perf.events.slice(ev0).filter((e) => e.d >= 16 && e.name !== 'pointermove' && e.name !== 'mousemove');
  // Event Timing 不报 <16ms 的事件；同步 click 耗时补上这段，maxEvent 不再恒为 0
  out.maxEvent = Math.max(out.clickSync, out.closeSync, out.tabSync, out.backSync, ...evs.map((e) => e.d));
  out.maxDelay = evs.reduce((m, e) => Math.max(m, e.delay), 0);
  out.events = evs.map((e) => `${e.name}@${e.el} ${Math.round(e.d)}ms`);
  out.sync = { click: out.clickSync, close: out.closeSync, tab: out.tabSync, back: out.backSync };
  return out;
};

const SCROLL_START = () => {
  const g = (window.__gaps = []);
  let last = performance.now();
  const start = last;
  const loop = (now) => { g.push(now - last); last = now; if (now - start < 1800) requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
};
const SCROLL_READ = () => {
  const g = window.__gaps.filter((x) => x > 0);
  return { maxGap: Math.max(0, ...g), over50: g.filter((x) => x > 50).length, frames: g.length };
};

const RESOURCES = () => {
  const nav = performance.getEntriesByType('navigation')[0];
  const rs = performance.getEntriesByType('resource');
  const pick = (re) => rs.filter((r) => re.test(r.name));
  const stat = (arr) => ({ n: arr.length, transfer: arr.reduce((s, r) => s + (r.transferSize || 0), 0), decoded: arr.reduce((s, r) => s + (r.decodedBodySize || 0), 0), last: Math.max(0, ...arr.map((r) => r.responseEnd)) });
  const font = pick(/\.woff2?(?:$|\?)/), img = pick(/\.(?:jpe?g|png|webp|avif|gif|svg)(?:$|\?)/), css = pick(/\.css(?:$|\?)/), js = pick(/\.js(?:$|\?)/);
  const fcp = performance.getEntriesByName('first-contentful-paint')[0];
  return {
    fcp: fcp ? fcp.startTime : 0,
    ttfb: nav ? nav.responseStart : 0,
    nav: nav ? { transfer: nav.transferSize || 0, decoded: nav.decodedBodySize || 0, proto: nav.nextHopProtocol } : { transfer: 0, decoded: 0, proto: '' },
    font: stat(font), img: stat(img), css: stat(css), js: stat(js),
    total: { n: rs.length + 1, transfer: rs.reduce((s, r) => s + (r.transferSize || 0), 0) + ((nav && nav.transferSize) || 0), decoded: rs.reduce((s, r) => s + (r.decodedBodySize || 0), 0) + ((nav && nav.decodedBodySize) || 0) },
    fonts: font.map((r) => r.name.replace(location.origin + '/', '')),
    imgs: img.map((r) => ({ u: r.name.replace(location.origin + '/', ''), t: r.transferSize || 0, d: r.decodedBodySize || 0 })),
    domNodes: document.getElementsByTagName('*').length,
    raster: (() => { try { const g = document.createElement('canvas').getContext('webgl'); if (!g) return 'software'; const d = g.getExtension('WEBGL_debug_renderer_info'); return d ? String(g.getParameter(d.UNMASKED_RENDERER_WEBGL)).slice(0, 48) : 'gpu'; } catch (e) { return 'n/a'; } })(),
  };
};

const median = (arr) => { const s = [...arr].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };
const r1 = (x) => Math.round(x * 10) / 10;
const kb = (b) => r1(b / 1024);

/* 主机速度校准：不经过应用、不加 4x 节流，跑固定 CPU 循环。审计后段机器热降频/被占用时，
   用实测漂移归一化 CPU 类指标；网络类指标仍直接比。基线用 --update 记录 _hostMs。 */
async function calibrateHost() {
  const browser = await ENGINES.chromium.launch({ executablePath: findChrome() });
  try {
    const page = await browser.newPage();
    const values = [];
    for (let i = 0; i < 3; i++) {
      const r = await page.evaluate(() => {
        const t0 = performance.now();
        let x = 0;
        for (let j = 0; j < 20000000; j++) x = (x + j * 3) % 1000003;
        return { ms: performance.now() - t0, x };
      });
      values.push(r.ms);
    }
    return r1(median(values));
  } finally {
    await browser.close();
  }
}

async function runOnce(i) {
  const width = DESKTOP ? 1280 : 390, height = DESKTOP ? 900 : 844;
  const { browser, page, pageErrors } = await launch(async ({ page: p, ctx }) => {
    const cdp = await ctx.newCDPSession(p);
    await cdp.send('Network.enable');
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: NET.latency, downloadThroughput: NET.down, uploadThroughput: NET.up });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU });
    await ctx.addInitScript(INIT);
  }, width, height, !DESKTOP, DESKTOP ? 1 : 2);
  try {
    await page.goto(URL, { waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 20000 });
    await page.waitForTimeout(1500); // 让 LCP 候选稳定下来
    const perf = await page.evaluate(() => {
      const P = window.__perf;
      const lt = P.longtasks;
      return {
        readyAt: P.readyAt, textAt: P.textAt, lcp: P.lcp, cls: P.cls,
        longTotal: lt.reduce((s, x) => s + x.d, 0), longMax: Math.max(0, ...lt.map((x) => x.d)), longN: lt.length,
        longList: lt.map((x) => [Math.round(x.t), Math.round(x.d)]),
      };
    });
    const first = await page.evaluate(RESOURCES);
    const interact = await page.evaluate(INTERACT);
    const timedOut = ['openVisible', 'openSettle', 'closeHidden', 'closeSettle', 'tabDom', 'tabSettle', 'backSettle'].filter((k) => interact[k] < 0);
    if (interact.error || timedOut.length) errors.push(`run ${i + 1}: interaction failed: ${interact.error || timedOut.join(', ')}`);
    await page.mouse.move(width / 2, height * 0.6);
    await page.evaluate(SCROLL_START);
    for (let k = 0; k < 5; k++) { await page.mouse.wheel(0, 700); await page.waitForTimeout(280); }
    await page.waitForTimeout(400);
    const scroll = await page.evaluate(SCROLL_READ);
    const res = await page.evaluate(RESOURCES);
    const row = {
      run: i + 1,
      readyAt: r1(perf.readyAt || 0), textAt: r1(perf.textAt || 0), lcp: r1(perf.lcp ? perf.lcp.t : 0), lcpEl: perf.lcp ? perf.lcp.el : '', lcpSize: perf.lcp ? perf.lcp.size : 0,
      lcpRender: perf.lcp ? r1(perf.lcp.renderTime) : 0, lcpLoad: perf.lcp ? r1(perf.lcp.loadTime) : 0,
      fcp: r1(res.fcp), ttfb: r1(res.ttfb), cls: r1(perf.cls * 1000) / 1000,
      longTotal: r1(perf.longTotal), longMax: r1(perf.longMax), longN: perf.longN,
      transferKB: kb(res.total.transfer), fontKB: kb(res.font.transfer), fontN: res.font.n, imgKB: kb(res.img.transfer), imgN: res.img.n,
      imgKBFirst: kb(first.img.transfer), imgNFirst: first.img.n, transferKBFirst: kb(first.total.transfer),
      cssKB: kb(res.css.transfer), jsKB: kb(res.js.transfer), reqN: res.total.n, domNodes: res.domNodes, proto: res.nav.proto, raster: res.raster,
      openVisible: r1(interact.openVisible), openSettle: r1(interact.openSettle), closeHidden: r1(interact.closeHidden), closeSettle: r1(interact.closeSettle),
      tabDom: r1(interact.tabDom), tabSettle: r1(interact.tabSettle), backSettle: r1(interact.backSettle),
      maxEvent: r1(interact.maxEvent || 0), maxDelay: r1(interact.maxDelay || 0), interactLong: r1(interact.longtasks || 0),
      clickSync: r1(interact.clickSync || 0), closeSync: r1(interact.closeSync || 0), tabSync: r1(interact.tabSync || 0), backSync: r1(interact.backSync || 0),
      maxGap: r1(scroll.maxGap), gapsOver50: scroll.over50, frames: scroll.frames,
      fonts: res.fonts, imgs: res.imgs, imgsFirst: first.imgs, longList: perf.longList, sync: interact.sync, events: interact.events,
    };
    return row;
  } finally {
    if (pageErrors.length) errors.push(...pageErrors.map((e) => `run ${i + 1}: ${e}`));
    await browser.close();
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const hostMs = await calibrateHost();
  console.log(`host 校准 ${hostMs}ms（固定 CPU 循环，不加 4x 节流）`);
  const own = args.url ? null : await startServer(PORT);
  const runs = [];
  try {
    for (let i = 0; i < WARMUP; i++) {
      const row = await runOnce(-1);
      console.log(`warm-up  ready ${row.readyAt}ms · LCP ${row.lcp}ms · 开卡 ${row.openVisible}ms（不计入中位数）`);
    }
    for (let i = 0; i < RUNS; i++) {
      const t = Date.now();
      const row = await runOnce(i);
      runs.push(row);
      console.log(`run ${i + 1}/${RUNS}  ready ${row.readyAt}ms · 字 ${row.textAt}ms · LCP ${row.lcp}ms · 传输 ${row.transferKB}kB（首屏 ${row.transferKBFirst}kB，图片 ${row.imgKBFirst}kB）· 字体 ${row.fontN} 片 · 开卡 ${row.openVisible}ms · 最大事件 ${row.maxEvent}ms · 最大帧间隔 ${row.maxGap}ms  (${((Date.now() - t) / 1000).toFixed(1)}s)`);
    }
  } finally {
    if (own) own.close();
  }
  const keys = ['readyAt', 'textAt', 'lcp', 'lcpRender', 'lcpLoad', 'fcp', 'ttfb', 'cls', 'longTotal', 'longMax', 'longN', 'transferKB', 'transferKBFirst', 'fontKB', 'fontN', 'imgKB', 'imgKBFirst', 'imgN', 'cssKB', 'jsKB', 'reqN', 'domNodes', 'openVisible', 'openSettle', 'closeHidden', 'closeSettle', 'tabDom', 'tabSettle', 'backSettle', 'clickSync', 'closeSync', 'tabSync', 'backSync', 'maxEvent', 'maxDelay', 'interactLong', 'maxGap', 'gapsOver50'];
  const med = {};
  for (const k of keys) med[k] = r1(median(runs.map((r) => r[k])));
  const last = runs[runs.length - 1];
  const report = {
    date: new Date().toISOString(), url: URL, runs: RUNS, warmup: WARMUP, desktop: DESKTOP, hostMs,
    throttle: { cpu: CPU, latencyMs: NET.latency, downKbps: Math.round(NET.down * 8 / 1000), upKbps: Math.round(NET.up * 8 / 1000), cache: false },
    viewport: DESKTOP ? '1280x900@1x' : '390x844@2x',
    median: med, lcpEl: last.lcpEl, fonts: last.fonts, imgs: last.imgs, imgsFirst: last.imgsFirst, longList: last.longList, protocol: last.proto || PROTOCOL, raster: last.raster, events: last.events, samples: runs,
  };
  const name = DESKTOP ? `report-desktop${TAG}` : `report${TAG}`;
  fs.writeFileSync(path.join(OUT, `${name}.json`), JSON.stringify(report, null, 2));

  /* 和基线比：相对容差，只在移动档做 */
  let lines = [];
  let failed = 0;
  let hostDrift = 1;
  if (!DESKTOP && !TAG && fs.existsSync(BASELINE)) {
    const base = JSON.parse(fs.readFileSync(BASELINE, 'utf8'));
    const baseHost = Number(base._hostMs) || 0;
    hostDrift = baseHost > 0 ? Math.max(1, hostMs / baseHost) : 1;
    const cpuKeys = new Set(['longTotal', 'longMax', 'openVisible', 'openSettle', 'closeHidden', 'closeSettle', 'tabDom', 'tabSettle', 'backSettle', 'clickSync', 'closeSync', 'tabSync', 'backSync', 'maxEvent', 'maxDelay', 'interactLong', 'maxGap']);
    const tol = {
      readyAt: (b) => b * 1.15 + 100, textAt: (b) => b * 1.15 + 100, lcp: (b) => b * 1.15 + 100, cls: (b) => b + 0.05, longTotal: (b) => b * 1.2 + 100,
      transferKB: (b) => b * 1.05 + 10, fontKB: (b) => b * 1.05 + 10, fontN: (b) => b + 1, imgKB: (b) => b * 1.05 + 10, reqN: (b) => b * 1.05 + 2,
      domNodes: (b) => b * 1.03 + 10, openVisible: (b) => b * 1.25 + 40, openSettle: (b) => b * 1.25 + 80, tabSettle: (b) => b * 1.25 + 80,
      maxEvent: (b) => b * 1.25 + 40, interactLong: (b) => b * 1.3 + 80, maxGap: (b) => b * 1.25 + 40,
    };
    for (const [k, lim] of Object.entries(tol)) {
      if (k === 'maxGap' && !!base._gpu !== GPU) continue; // 帧间隔依赖光栅方式，headless 与 GPU 的基线不互比
      if (!(k in base) || base[k] <= 0) continue;
      const cpu = cpuKeys.has(k);
      const rawLimit = lim(base[k]) * (cpu ? hostDrift : 1);
      const normalized = med[k] / (cpu ? hostDrift : 1);
      const ok = normalized >= 0 && normalized <= lim(base[k]);
      if (!ok) failed++;
      lines.push(`${ok ? 'PASS' : 'FAIL'}  ${k.padEnd(11)} ${String(med[k]).padStart(8)}  基线 ${String(base[k]).padStart(8)}  上限 ${r1(rawLimit)}${cpu && hostDrift > 1 ? `  ×${hostDrift.toFixed(2)} 主机漂移` : ''}`);
    }
    const other = keys.filter((k) => !(k in tol));
    lines.push(`INFO  其余指标（中位数）：` + other.map((k) => `${k} ${med[k]}`).join(' · '));
    lines.push(`INFO  主机校准 ${hostMs}ms · 基线 ${baseHost || '未记录'}ms · CPU 指标归一化漂移 ×${hostDrift.toFixed(2)}`);
  } else {
    lines = keys.map((k) => `INFO  ${k.padEnd(11)} ${med[k]}`);
    lines.push(`INFO  主机校准 ${hostMs}ms（基线未记录，不做漂移归一化）`);
  }
  if (args.update && !DESKTOP && !TAG && !GPU) {
    fs.writeFileSync(BASELINE, JSON.stringify({ ...med, _date: report.date, _hostMs: hostMs, _gpu: GPU, _protocol: report.protocol, _note: 'tools/perf-web.cjs 的移动档中位数；只在有意的性能改动后用 --update 刷新' }, null, 2) + '\n');
    lines.push(`INFO  基线已更新 → ${path.relative(ROOT, BASELINE)}`);
  } else if (args.update) {
    errors.push('--update 只允许默认的移动档 headless 跑；GPU/tag/desktop 报告不写基线');
  }
  const md = [
    `# 性能基线 · ${DESKTOP ? '桌面展台 1280×900' : '手机 390×844 @2x'}`,
    '',
    `节流：CPU ${CPU}x · 下行 ${report.throttle.downKbps} kbps · 上行 ${report.throttle.upKbps} kbps · ${NET.latency} ms · 冷缓存 · 预热 ${WARMUP} 次 + 测量 ${RUNS} 次取中位数 · 协议 ${report.protocol} · 文本压缩（brotli/gzip）· 光栅 ${report.raster} · 主机校准 ${hostMs}ms · 漂移 ×${hostDrift.toFixed(2)} · ${report.date.slice(0, 16).replace('T', ' ')}`,
    '',
    `LCP 元素：\`${last.lcpEl || '?'}\`（面积 ${last.lcpSize}）`,
    '',
    '## 指标',
    '',
    '| 指标 | 中位数 | ' + runs.map((r) => `#${r.run}`).join(' | ') + ' |',
    '|---|---:|' + runs.map(() => '---:').join('|') + '|',
    ...keys.map((k) => `| ${k} | ${med[k]} | ${runs.map((r) => r[k]).join(' | ')} |`),
    '',
    '## 传输',
    '',
    `首屏（交互前）：${med.transferKBFirst} kB，其中图片 ${med.imgNFirst} 张 / ${med.imgKBFirst} kB。全部请求 ${med.reqN} 个 · ${med.transferKB} kB：字体 ${med.fontN} 片 / ${med.fontKB} kB，图片 ${med.imgN} 张 / ${med.imgKB} kB，CSS ${med.cssKB} kB，JS ${med.jsKB} kB`,
    '',
    '首屏图片：' + last.imgsFirst.map((im) => `${im.u.replace('img/', '')} ${kb(im.t)}`).join(' · '),
    '',
    '## 长任务（起点 ms · 时长 ms）',
    '',
    ...last.longList.map(([t, d]) => `- ${t} · ${d}`),
    '',
    '| 图片 | 传输 kB | 解码 kB |', '|---|---:|---:|',
    ...last.imgs.map((im) => `| ${im.u} | ${kb(im.t)} | ${kb(im.d)} |`),
    '',
    '## 基线比较',
    '',
    ...lines.map((l) => `- ${l}`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(OUT, `${name}.md`), md);
  console.log('');
  console.log(lines.join('\n'));
  console.log('');
  console.log(`报告：${path.relative(ROOT, path.join(OUT, `${name}.md`))}`);
  finish(failed ? [...errors, `perf: ${failed} 项超出基线容差`] : errors);
})();
