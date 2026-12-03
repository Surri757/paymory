// 最坏数据审计：只换数据，不改组件。fixture 经 data.js 的显式锚点注进 PM.store 的 IIFE。
// 用法: node tools/break-ui.cjs
//       node tools/break-ui.cjs --scenario=worst --width=390
// 产出: tools/out/break-ui/report.json / report.md / 分组截图。Broken 或页面错误 => 退出码 1。
const L = require('./lib.cjs');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const URL = 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'break-ui');
const MARKER = '  // __PAYMORY_FIXTURE_ANCHOR__';
const source = fs.readFileSync(path.join(ROOT, 'web', 'js', 'data.js'), 'utf8');
const fixture = fs.readFileSync(path.join(__dirname, 'fixtures', 'break-ui.js'), 'utf8');
if (!source.includes(MARKER)) throw new Error('data.js 里找不到 fixture 锚点；不要猜一个 return 去替换');
const injected = source.replace(MARKER, fixture + '\n' + MARKER);

const arg = (name, fallback) => {
  const a = process.argv.find((x) => x.startsWith('--' + name + '='));
  return a ? a.slice(name.length + 3).split(',').map((s) => s.trim()).filter(Boolean) : fallback;
};
const scenarios = arg('scenario', ['worst', 'empty', 'one', 'huge']);
const widths = arg('width', [320, 390, 1280]).map(Number);
const states = ['home', 'archives', 'review', 'review-one', 'me', 'detail', 'memory', 'sheet', 'save'];

// 在页面里找“真的坏了”的证据。只检查最终稳定状态，不拿转场中的截图判断。
async function inspect(page) {
  return page.evaluate(() => {
    const sheet = document.querySelector('#screen.is-sheet #sheet:not([hidden])');
    const card = document.querySelector('#mcard:not([hidden])');
    const root = sheet || card || app;
    const issues = [];
    const sel = (el) => {
      if (!el) return '';
      if (el.id) return '#' + el.id;
      const cls = typeof el.className === 'string' ? el.className.trim().split(/\s+/).filter(Boolean).slice(0, 3).join('.') : '';
      return el.tagName.toLowerCase() + (cls ? '.' + cls : '');
    };
    const add = (severity, kind, el, detail) => issues.push({ severity, kind, selector: sel(el), detail: String(detail).slice(0, 180) });
    if (!root || !root.firstElementChild) { add('Broken', 'empty-app', root, '页面没有渲染出内容'); return issues; }
    const text = root.innerText || '';
    for (const bad of ['NaN', 'undefined', 'Infinity']) {
      if (new RegExp('\\b' + bad + '\\b').test(text)) add('Broken', 'bad-value', app, '界面出现 ' + bad);
    }
    const ar = root.getBoundingClientRect();
    if (root.scrollWidth > root.clientWidth + 2) add('Broken', 'horizontal-overflow', root, root.scrollWidth + ' > ' + root.clientWidth);
    const inScroller = (el) => !!el.closest('.reel, .film, .ink12__x--pick, .world-picks, .world-switch, .world-top, .tabs, .chips');
    for (const el of root.querySelectorAll('*')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      const directText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      // 省略号是设计决定：文字被 intentional clip，不等于溢出。横向滚动容器同理。
      const ellipsized = cs.textOverflow === 'ellipsis' && cs.overflowX === 'hidden';
      const hasClippedChild = [...el.children].some((ch) => {
        const c = getComputedStyle(ch);
        return c.textOverflow === 'ellipsis' && c.overflowX === 'hidden';
      });
      if (directText && !ellipsized && !hasClippedChild) {
        if (!inScroller(el)) {
          const range = document.createRange(); range.selectNodeContents(el);
          const rr = range.getBoundingClientRect();
          if (rr.right > ar.right + 2 || rr.left < ar.left - 2) add('Broken', 'text-outside-screen', el, (el.textContent || '').trim().slice(0, 60) + ' / ' + Math.round(rr.left) + '–' + Math.round(rr.right));
        }
        if (el.scrollWidth > el.clientWidth + 2 && cs.overflowX !== 'visible') add('Ugly', 'text-overflow', el, el.clientWidth + ' < ' + el.scrollWidth + ' / ' + (el.textContent || '').trim().slice(0, 50));
        if (el.scrollHeight > el.clientHeight + 2 && cs.overflowY === 'hidden') add('Ugly', 'text-clipped', el, el.clientHeight + ' < ' + el.scrollHeight + ' / ' + (el.textContent || '').trim().slice(0, 50));
      }
    }
    for (const el of root.querySelectorAll('button, a, [role="button"], [role="radio"], input, textarea')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width && r.height && (r.width < 44 || r.height < 44)) add('Ugly', 'small-target', el, Math.round(r.width) + '×' + Math.round(r.height) + ' / ' + (el.getAttribute('aria-label') || el.textContent || '').trim().slice(0, 40) + ' / ' + getComputedStyle(el).transform + ' / down=' + el.classList.contains('is-down'));
    }
    let expectedMissing = 0;
    for (const img of root.querySelectorAll('img')) {
      if (img.complete && img.naturalWidth === 0) {
        if (/does-not-exist(?:-\d+)?\.jpg/.test(img.getAttribute('src') || '')) expectedMissing++;
        else add('Ugly', 'broken-image', img, img.getAttribute('src'));
      }
    }
    issues.expectedMissing = expectedMissing;
    return issues;
  });
}

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(250);
}
async function settle(page) {
  await page.waitForFunction(() => !PM.motion.isTransitioning(), null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(300);
}
// 先滚过整页，触发屏外 reveal 与数字滚动，再等可见数字落定；否则审计只看了首屏中途帧。
async function scanPage(page, state) {
  const shots = [];
  const deep = state === 'review' || state === 'review-one' || state === 'detail';
  const steps = deep ? [0, .33, .66, 1] : [0, 1];
  for (const p of steps) {
    await page.evaluate((p) => {
      const app = document.getElementById('app');
      app.scrollTop = p * Math.max(0, app.scrollHeight - app.clientHeight);
    }, p);
    await page.waitForTimeout(deep ? 450 : 300);
    await page.waitForTimeout(120);
    await page.waitForFunction(() => {
      const app = document.getElementById('app');
      const ar = app.getBoundingClientRect();
      return [...app.querySelectorAll('.cnt[data-count][data-done]')].filter((el) => {
        const r = el.getBoundingClientRect();
        return r.bottom > ar.top && r.top < ar.bottom;
      }).every((el) => el.classList.contains('is-set'));
    }, null, { timeout: 2500 }).catch(() => {});
    if (deep && p > 0) shots.push(await page.screenshot({ type: 'jpeg', quality: 85 }).then((b) => b.toString('base64')));
  }
  await page.evaluate(() => { document.getElementById('app').scrollTop = 0; });
  await page.waitForTimeout(350);
  return shots;
}
async function goTab(page, name) {
  await page.locator('[data-tab="' + name + '"]').first().click();
  await page.waitForTimeout(250);
  await settle(page);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const results = [];
  for (const scenario of scenarios) {
    for (const width of widths) {
      const s = await L.open(URL, {
        width, height: width <= 560 ? 844 : 900, mobile: width <= 560, scale: 1,
        setup: async ({ page }) => {
          await page.addInitScript((scenario) => { window.__BREAK_SCENARIO__ = scenario; }, scenario);
          await page.route('**/web/js/data.js', (route) => route.fulfill({ status: 200, contentType: 'application/javascript', body: injected }));
        },
      });
      const { page } = s;
      for (const state of states) {
        s.errors.length = 0;
        await page.goto(URL, { waitUntil: 'load' });
        await ready(page);
        const fixtureInfo = await page.evaluate(() => window.__fixture || null).catch(() => null);
        if (!fixtureInfo || fixtureInfo.scenario !== scenario) {
          results.push({ scenario, width, state, status: 'error', issues: [{ severity: 'Broken', kind: 'fixture-not-applied', selector: '', detail: JSON.stringify(fixtureInfo) }], errors: s.errors.slice(), screenshot: null });
          continue;
        }
        let skipped = '';
        try {
          if (state === 'archives') await goTab(page, 'archives');
          else if (state === 'review') await goTab(page, 'review');
          else if (state === 'review-one') {
            await goTab(page, 'review');
            const who = page.locator('.film__it[data-who]:not([data-who="all"])').last();
            if (await who.count()) { await who.click(); await settle(page); }
            else skipped = '没有单个档案可回望';
          } else if (state === 'me') await goTab(page, 'me');
          else if (state === 'detail') {
            await goTab(page, 'archives');
            if (await page.locator('.astick').count()) {
              await page.locator('.astick').first().click();
              await settle(page);
            } else skipped = '没有档案可打开';
          } else if (state === 'memory') {
            if (await page.locator('.card.note[data-id]').count()) {
              await page.locator('.card.note[data-id]').first().click();
              await settle(page);
            } else skipped = '没有记忆可打开';
          } else if (state === 'sheet') {
            await page.locator('[data-compose]').click();
            await page.waitForTimeout(650);
          } else if (state === 'save') {
            await page.locator('[data-compose]').click();
            await page.waitForTimeout(650);
            await page.locator('#fWhat').fill('最坏数据保存测试');
            await page.locator('[data-save]').click();
            await page.waitForTimeout(900);
          }
        } catch (e) {
          s.errors.push('navigation: ' + e.message);
        }
        const scanShots = skipped ? [] : await scanPage(page, state).catch(() => []);
        // 触控目标按静止态量：等按压回弹弹簧落定，否则量到的是按下/回弹中途的缩放
        await page.waitForFunction(() => !document.querySelector('.pressable.is-down'), null, { timeout: 3000 }).catch(() => {});
        await page.waitForTimeout(420);
        const issues = await inspect(page).catch((e) => [{ severity: 'Broken', kind: 'inspect-failed', selector: '', detail: e.message }]);
        const expectedMissing = issues.expectedMissing || 0;
        // fixture 故意缺图；这种 404 是测试数据的一部分，不算应用错误。其他 404 仍然算。
        const errors = s.errors.filter((e) => !(/404/.test(e) && /does-not-exist(?:-\d+)?\.jpg/.test(e)));
        const broken = issues.filter((i) => i.severity === 'Broken').length + errors.length;
        const ugly = issues.filter((i) => i.severity === 'Ugly').length;
        const file = skipped ? null : path.join(OUT, scenario + '-' + width + '-' + state + '.png');
        if (file) await page.screenshot({ path: file }).catch(() => {});
        if (scanShots.length) await L.sheet(scanShots.map((data, i) => ({ t: i, data })), path.join(OUT, scenario + '-' + width + '-' + state + '-scan.png'), { cols: 3, cellW: 220, clipped: true, max: 3 });
        results.push({ scenario, width, state, status: skipped ? 'skipped' : broken ? 'broken' : ugly ? 'ugly' : 'pass', issues, errors, expectedMissing, screenshot: file ? path.relative(ROOT, file) : null, skipped });
        console.log((skipped ? 'SKIP' : broken ? 'FAIL' : ugly ? 'WARN' : 'PASS') + ' ' + scenario + ' / ' + width + ' / ' + state + (broken ? ' · Broken ' + broken : '') + (ugly ? ' · Ugly ' + ugly : '') + (skipped ? ' · ' + skipped : ''));
      }
      await s.browser.close();
    }
  }

  const all = results.flatMap((r) => r.issues.map((i) => ({ ...i, scenario: r.scenario, width: r.width, state: r.state })));
  const broken = all.filter((i) => i.severity === 'Broken');
  const ugly = all.filter((i) => i.severity === 'Ugly');
  const report = { generatedAt: new Date().toISOString(), scenarios, widths, results, summary: { pages: results.length, broken: broken.length, ugly: ugly.length, pageErrors: results.reduce((n, r) => n + r.errors.length, 0), expectedMissing: results.reduce((n, r) => n + (r.expectedMissing || 0), 0) } };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  const md = [
    '# 最坏数据审计 · ' + report.generatedAt.slice(0, 16).replace('T', ' '),
    '',
    '页面 ' + report.summary.pages + '　Broken ' + broken.length + '　Ugly ' + ugly.length + '　页面错误 ' + report.summary.pageErrors + '　预期缺图 ' + report.summary.expectedMissing,
    '',
    '| 严重度 | 数据 | 宽度 | 页面 | 类型 | 选择器 | 现象 |',
    '|---|---|---:|---|---|---|---|',
    ...all.map((i) => `| ${i.severity} | ${i.scenario} | ${i.width} | ${i.state} | ${i.kind} | \`${i.selector}\` | ${i.detail.replaceAll('|', '/')} |`),
    '',
  ].join('\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), md);
  for (const scenario of scenarios) {
    const files = results.filter((r) => r.scenario === scenario && r.width === 390 && r.screenshot).map((r) => path.join(ROOT, r.screenshot));
    if (files.length) await L.grid(files, path.join(OUT, scenario + '-390.jpg'), { cols: 4, cellW: 240 });
  }
  console.log('\nBroken ' + broken.length + '　Ugly ' + ugly.length + '　页面错误 ' + report.summary.pageErrors);
  console.log('报告：tools/out/break-ui/report.md');
  process.exitCode = broken.length || report.summary.pageErrors ? 1 : 0;
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
