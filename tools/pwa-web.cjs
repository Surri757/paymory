#!/usr/bin/env node
/* PWA 端到端闸门（开发用）：manifest、图标、SW 注册、完整离线缓存、三页断网重载、新版本提示与激活刷新。
 * 测试自带静态服务（随机端口、/web/ 子路径）并能切换 SW 版本；不依赖开发服务器，也不碰源码。
 * 用法：node tools/pwa-web.cjs
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');
const { ENGINES, findChrome, finish } = require('./lib.cjs');
const sharp = require('sharp');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out', 'pwa');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const errors = [];
const ok = (m) => console.log('PASS  ' + m);
let swVersion = 'v1';
let pageUrl = '';

async function startServer() {
  const srv = http.createServer((req, res) => {
    const rel = decodeURIComponent((req.url || '/').split('?')[0]);
    if (rel === '/web/sw.js') {
      let body = fs.readFileSync(path.join(ROOT, 'web', 'sw.js'), 'utf8');
      if (swVersion === 'v2-test') body = body.replace(/const CACHE = 'paymory-v[\w-]+';/, "const CACHE = 'paymory-v2-test';");
      res.writeHead(200, { 'content-type': 'application/javascript; charset=utf-8', 'cache-control': 'no-store' });
      return res.end(body);
    }
    if (!rel.startsWith('/web/')) { res.writeHead(404); return res.end('not found'); }
    const file = path.normalize(path.join(ROOT, rel === '/web/' ? '/web/index.html' : rel));
    if (!file.startsWith(path.join(ROOT, 'web'))) { res.writeHead(403); return res.end(); }
    fs.readFile(file, (err, buf) => {
      if (err) { res.writeHead(404); return res.end('not found'); }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(buf);
    });
  });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  pageUrl = `http://127.0.0.1:${srv.address().port}/web/index.html?pwa=test`;
  return srv;
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await startServer();
  const browser = await ENGINES.chromium.launch({ executablePath: findChrome() });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true, serviceWorkers: 'allow' });
  const page = await ctx.newPage();
  let navigations = 0;
  let offlinePhase = false;
  const offlineFailures = [];
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text() + (m.location().url ? ' @ ' + m.location().url : '')); });
  page.on('requestfailed', (r) => { if (offlinePhase) offlineFailures.push(r.url()); });
  page.on('framenavigated', (frame) => { if (frame === page.mainFrame()) navigations++; });
  try {
    await page.goto(pageUrl, { waitUntil: 'load' });
    await page.waitForSelector('html.is-ready', { timeout: 15000 });
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 20000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.images].filter((img) => img.loading !== 'lazy' && (img.currentSrc || img.src) && img.getClientRects().length).every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => PM.pwa.enabled), true);
    assert.equal(navigations, 1, '首次安装不该刷新页面');
    ok('本地测试开关启用，Service Worker 已接管页面，首次安装 0 次刷新');

    const manifest = await page.evaluate(async () => (await fetch('manifest.webmanifest')).json());
    assert.ok(manifest.name || manifest.short_name);
    assert.equal(manifest.start_url, './');
    assert.equal(manifest.scope, './');
    assert.equal(manifest.display, 'standalone');
    assert.notEqual(manifest.prefer_related_applications, true);
    for (const size of ['192x192', '512x512']) assert.ok(manifest.icons.some((i) => i.sizes === size), `缺 ${size} 图标`);
    assert.ok(manifest.icons.some((i) => i.purpose === 'maskable'));
    ok('manifest 必需字段、相对 start_url/scope、192/512/maskable 图标齐全');

    for (const icon of manifest.icons.filter((i) => i.type === 'image/png')) {
      const res = await page.request.get(new URL(icon.src, pageUrl).href);
      assert.equal(res.status(), 200, icon.src);
      const meta = await sharp(await res.body()).metadata();
      assert.equal(`${meta.width}x${meta.height}`, icon.sizes, icon.src);
      assert.equal(meta.format, 'png', icon.src);
    }
    ok('所有 PNG 图标可访问且尺寸正确');

    // 先在线走过另外两页，让它们的模板与图片也进运行时缓存；断网验的是“访问过的页面能离线重开”
    for (const tab of ['archives', 'review', 'home']) {
      await page.locator(`[data-tab="${tab}"]`).click();
      await page.waitForTimeout(900);
    }
    await page.evaluate(() => document.fonts.ready);
    const firstUrls = await page.evaluate(() => performance.getEntriesByType('resource').map((e) => e.name).filter((u) => u.startsWith(location.origin) && !u.endsWith('/sw.js')));
    await page.waitForFunction(async (urls) => {
      const cache = await caches.open('paymory-v1');
      const have = new Set((await cache.keys()).map((r) => r.url));
      return urls.every((u) => have.has(u));
    }, firstUrls, { timeout: 20000 });
    ok('本子、档案夹、回望访问过的字体、图片与代码全部放进离线缓存');

    await page.screenshot({ path: path.join(OUT, 'online.png') });
    offlinePhase = true;
    await ctx.setOffline(true);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForSelector('html.is-ready', { timeout: 15000 });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForFunction(() => [...document.images].filter((img) => img.loading !== 'lazy' && (img.currentSrc || img.src) && img.getClientRects().length).every((img) => img.complete && img.naturalWidth > 0), null, { timeout: 15000 });
    assert.equal(await page.evaluate(() => navigator.onLine), false);
    assert.equal(await page.locator('.page--home').count(), 1);
    assert.equal(await page.locator('.flash .ph img').evaluate((img) => img.complete && img.naturalWidth > 0), true);
    await page.waitForTimeout(1200); // 等数字滚动落定再截图
    await page.screenshot({ path: path.join(OUT, 'offline.png') });
    for (const tab of ['archives', 'review']) {
      await page.locator(`[data-tab="${tab}"]`).click();
      await page.waitForTimeout(900);
      assert.equal(await page.locator(tab === 'archives' ? '.page--albums' : '.page--night').count(), 1);
      await page.waitForFunction((sel) => { const img = document.querySelector(sel); return img && img.complete && img.naturalWidth > 0; }, tab === 'archives' ? '.astick__photo img' : '.film__it img', { timeout: 15000 });
    }
    assert.deepEqual(offlineFailures, [], '离线阶段不该有失败请求');
    offlinePhase = false;
    ok('断网重载本子、档案夹、回望都可用，字体与关键图片完整，零失败请求');

    await ctx.setOffline(false);
    await page.locator('[data-tab="home"]').click();
    await page.waitForTimeout(900);
    swVersion = 'v2-test';
    await page.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
    await page.waitForSelector('#pwaUpdate:not([hidden])', { timeout: 20000 });
    assert.match(await page.locator('#pwaUpdate').innerText(), /新版本好了/);
    assert.equal(await page.evaluate(() => !!navigator.serviceWorker.controller), true);
    await page.screenshot({ path: path.join(OUT, 'update-prompt.png') });
    ok('新 SW 安装后先等待，页面显示非阻断更新提示');

    const before = navigations;
    const nav = page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 20000 });
    await page.locator('#pwaRefresh').click();
    await nav;
    await page.waitForSelector('html.is-ready', { timeout: 15000 });
    assert.equal(navigations, before + 1, '更新只能刷新一次');
    const names = await page.evaluate(() => caches.keys());
    assert.ok(names.includes('paymory-v2-test'), '新缓存未激活');
    assert.ok(!names.includes('paymory-v1'), '旧缓存未清理');
    assert.equal(await page.locator('#pwaUpdate').isVisible(), false);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, 'updated.png') });
    ok('点击刷新后新 SW 激活、旧缓存清理、页面只重载一次');

    const plain = await ctx.newPage();
    plain.on('pageerror', (e) => errors.push('plain pageerror: ' + e.message));
    plain.on('console', (m) => { if (m.type() === 'error') errors.push('plain console: ' + m.text()); });
    await plain.goto(pageUrl.replace('?pwa=test', ''), { waitUntil: 'load' });
    await plain.waitForFunction(() => PM.pwa.enabled === false, null, { timeout: 10000 });
    await plain.waitForFunction(async () => (await navigator.serviceWorker.getRegistrations()).length === 0 && (await caches.keys()).every((n) => !n.startsWith('paymory-')), null, { timeout: 10000 });
    await plain.close();
    ok('本地无查询页会注销测试 SW 并清理 paymory 缓存');
  } finally {
    await browser.close();
    srv.close();
  }
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
