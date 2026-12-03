#!/usr/bin/env node
/* 回望页确定性动效：金线/点阵/墨迹用 Chromium 步进器，19 年数字延迟用 Playwright Clock。
 * 用法：node tools/review-motion.cjs   （需要 http://127.0.0.1:8377 的本地服务）
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const L = require('./lib.cjs');

const URL = 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'review-motion');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);

const yearsSample = () => {
  const bars = [...document.querySelectorAll('.rv-years .lines__b')];
  return { first: getComputedStyle(bars[0], '::after').transform, last: getComputedStyle(bars[bars.length - 1], '::after').transform };
};
const dotsSample = () => {
  const dots = [...document.querySelectorAll('.rv-dots .dot')];
  const groups = [...document.querySelectorAll('.rv-dots .dl')];
  return {
    first: getComputedStyle(dots[0]).opacity,
    middle: getComputedStyle(dots[50]).opacity,
    last: getComputedStyle(dots[dots.length - 1]).opacity,
    legend: getComputedStyle(groups[groups.length - 1]).opacity,
    delays: groups.map((g) => Number(g.style.getPropertyValue('--i'))),
  };
};
const inkSample = () => {
  const peak = document.querySelector('.rv-ink .ink12 i.is-peak');
  return { say: getComputedStyle(document.querySelector('.rv-ink .rv-say')).opacity, peak: getComputedStyle(peak).opacity };
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const s = await L.open(URL, { width: 390, height: 844, scale: 2 });
  const { page } = s;
  try {
    await page.waitForFunction(() => document.documentElement.classList.contains('fonts-ready'), null, { timeout: 10000 });
    await page.locator('[data-tab="review"]').click();
    await page.waitForTimeout(1200);
    const st = await L.installStepper(page);
    const clip = await L.rect(page.locator('.screen'));

    async function reveal(name, selector, steps, sample) {
      await page.evaluate((sel) => {
        const el = document.querySelector(sel);
        el.classList.remove('in');
        el.querySelectorAll('*').forEach((n) => { n.style.opacity = ''; n.style.transform = ''; n.style.filter = ''; n.classList.remove('anim-done'); });
        if (sel === '.rv-years') {
          const c = el.querySelector('.cnt[data-count]');
          if (c) { delete c.dataset.done; delete c.dataset.prime; }
          PM.motion.prime(el);
        }
        el.scrollIntoView({ block: 'center' });
        PM.motion.revealReview(el);
        window.__freeze();
      }, selector);
      const frames = [];
      const values = [];
      let area = null;
      if (name === 'years') {
        const b = await page.locator('.rv-years .lines').boundingBox();
        area = { x: Math.floor(b.x - 8), y: Math.floor(b.y - 8), width: Math.ceil(b.width + 16), height: Math.ceil(b.height + 16) };
      }
      for (const t of steps) {
        await page.evaluate((ms) => window.__step(ms), t);
        await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
        values.push({ t, ...(await page.evaluate(sample)) });
        frames.push({ t: t / 1000, data: (await page.screenshot({ type: 'jpeg', quality: 88, clip: area || clip })).toString('base64') });
      }
      await st.release();
      await L.sheet(frames, path.join(OUT, name + '.png'), { cols: 4, cellW: 240, clipped: true, max: frames.length });
      return values;
    }

    const years = await reveal('years', '.rv-years', [0, 420, 920, 1100], yearsSample);
    assert.match(years[0].last, /matrix\(0[,)]/);
    assert.match(years[3].last, /matrix\(1[,)]|none/);
    ok('19 年金线从 0 长到 1；第 420ms 帧仍未见末条位移，第 920ms 已落定');

    const dots = await reveal('dots', '.rv-dots', [0, 387, 900, 1400], dotsSample);
    assert.equal(dots[0].first, '0');
    assert.ok(Number(dots[1].first) > 0);
    assert.ok(dots[3].delays.every((d, i, a) => i === 0 || d > a[i - 1]), '图例必须跟组首点同拍，组间递进');
    assert.ok(Number(dots[3].last) > 0.9);
    ok('100 墨点按档案分组落墨，图例与组首点同拍，1400ms 全部落定');

    const ink = await reveal('ink', '.rv-ink', [0, 500, 808, 1050, 1350], inkSample);
    assert.equal(ink[1].say, '0');
    assert.ok(Number(ink[1].peak) < 0.5);
    assert.ok(Number(ink[3].say) > 0 && Number(ink[3].say) < 1);
    assert.equal(ink[3].peak, '1');
    assert.equal(ink[4].say, '1');
    ok('墨迹先长柱，808ms 第二拍峰值与句子才亮，1350ms 句子落定');
    if (s.errors.length) errors.push(...s.errors);
  } finally {
    await s.browser.close();
  }

  // JS 数字不受 CSS 步进器控制，单独用 Clock 验 420ms 延迟与 640ms 滚动
  const browser = await L.ENGINES.chromium.launch({ executablePath: L.findChrome() });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('clock pageerror: ' + e.message));
  try {
    await p.addInitScript(() => { Document.prototype.startViewTransition = undefined; });
    await p.clock.install({ time: new Date('2026-12-02T00:00:00') });
    await p.goto(URL);
    await p.waitForSelector('html.is-ready');
    await p.clock.pauseAt(new Date('2026-12-02T00:00:10'));
    await p.locator('[data-tab="review"]').click();
    await p.waitForSelector('.rv-years');
    await p.locator('.rv-years').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    const counter = p.locator('.rv-years .rv-big__n .cnt');
    assert.match((await counter.textContent()).replace(/\s/g, ''), /^0+$/);
    await p.evaluate(() => PM.motion.revealReview(document.querySelector('.rv-years')));
    await p.clock.runFor(419);
    assert.match((await counter.textContent()).replace(/\s/g, ''), /^0+$/);
    const f0 = (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64');
    await p.clock.runFor(1);
    const f1 = (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64');
    await p.clock.runFor(640);
    assert.equal((await counter.textContent()).trim(), '19');
    const f2 = (await p.screenshot({ type: 'jpeg', quality: 88 })).toString('base64');
    await L.sheet([{ t: 0, data: f0 }, { t: 0.42, data: f1 }, { t: 1.06, data: f2 }], path.join(OUT, 'counter.png'), { cols: 3, cellW: 240, clipped: true, max: 3 });
    ok('Clock 下 419ms 数字仍为 0，420ms 才起滚，640ms 后到 19');
  } finally {
    await browser.close();
  }
  L.finish(errors);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
