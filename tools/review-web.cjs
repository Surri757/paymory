#!/usr/bin/env node
/* 回望页数据与交互闸门：真实年份/峰值归一化、100 点分配、月份点读、图例高亮、贴一张后回望缓存失效、reduced-motion。
 * 用法：node tools/review-web.cjs   （需要 http://127.0.0.1:8377 的本地服务）
 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { open, ENGINES, findChrome, finish } = require('./lib.cjs');

const URL = 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'review');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const s = await open(URL, { width: 390, height: 844, scale: 2 });
  const { page } = s;
  try {
    await page.waitForFunction(() => document.documentElement.classList.contains('fonts-ready'), null, { timeout: 10000 });
    await page.locator('[data-tab="review"]').click();
    await page.waitForTimeout(1200);

    const data = await page.evaluate(() => {
      const bars = [...document.querySelectorAll('.rv-ink .ink12 i')];
      const dots = [...document.querySelectorAll('.dot')];
      const counts = {};
      dots.forEach((d) => { counts[d.dataset.id] = (counts[d.dataset.id] || 0) + 1; });
      return {
        rows: [...document.querySelectorAll('.ink12__row')].map((r) => r.querySelector('.ink12__y').textContent),
        bars: bars.length,
        peakH: bars.find((b) => b.classList.contains('is-peak')).style.getPropertyValue('--h'),
        peakMonth: bars.find((b) => b.classList.contains('is-peak')).dataset.month,
        months: document.querySelectorAll('.ink12__x--pick button').length,
        dots: dots.length, counts,
        share: document.querySelector('[data-dots-say] b').textContent,
        dotPointer: getComputedStyle(dots[0]).pointerEvents,
        line: document.querySelector('[data-month-line]').textContent,
      };
    });
    assert.deepEqual(data.rows, [String(new Date().getFullYear())]);
    assert.equal(data.bars, 12);
    assert.equal(data.months, 12);
    assert.equal(data.peakH, '1.000');
    assert.equal(data.dots, 100);
    assert.equal(Object.values(data.counts).reduce((a, b) => a + b, 0), 100);
    assert.equal(data.counts.barber, 4);
    // 份额最大的是谁由数据决定：100 点与文字共用同一组分配
    const topId = Object.keys(data.counts).sort((a, b) => data.counts[b] - data.counts[a])[0];
    assert.equal(Number(data.share), data.counts[topId], '每 100 块的主语应是占比最高的档案');
    assert.equal(data.dotPointer, 'none');
    const peakLabel = await page.locator(`button[data-month="${data.peakMonth}"]`).getAttribute('data-label');
    assert.ok(data.line.startsWith(peakLabel), '峰值句应指向真实峰值月份');
    ok('墨迹只有真实一年、12 个月、峰值归一化为 1；100 点与文字共用分配，阿强 4 点');

    await page.locator('.rv-ink').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1000);
    await page.locator('button[data-month="10"]').click();
    assert.equal(await page.locator('button[data-month="10"]').getAttribute('aria-pressed'), 'true');
    assert.match(await page.locator('[data-month-line]').textContent(), /十一月/);
    assert.equal(await page.locator('.rv-ink .ink12 i.is-peak').getAttribute('data-month'), data.peakMonth);
    assert.equal(await page.locator('.rv-ink .ink12 i.is-on').getAttribute('data-month'), '10');
    await page.screenshot({ path: path.join(OUT, 'month-selected.png') });
    await page.locator(`button[data-month="${data.peakMonth}"]`).click();
    assert.equal(await page.locator('[data-month-line]').textContent(), peakLabel);
    ok('月份轴可点读，选中态与数字行走，真实峰值不被选中态篡改');

    await page.locator('.dots100').evaluate((el) => el.closest('.rv-s').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1400);
    const originalSay = await page.locator('[data-dots-say]').innerText();
    await page.locator('.dl[data-id="barber"]').click();
    assert.equal(await page.locator('.dl[data-id="barber"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.dots100').evaluate((el) => el.classList.contains('has-focus')), true);
    assert.equal(await page.locator('.dot[data-id="barber"].is-on').count(), 4);
    assert.match(await page.locator('[data-dots-say]').innerText(), /4 块给了阿强理发/);
    const filters = await page.evaluate(() => ({ on: getComputedStyle(document.querySelector('.dot[data-id="barber"]')).filter, off: getComputedStyle(document.querySelector('.dot[data-id="wangcai"]')).filter }));
    assert.match(filters.on, /brightness\(1\.2\)/);
    assert.match(filters.off, /brightness\(0\.35\)/);
    await page.screenshot({ path: path.join(OUT, 'dots-highlight.png') });
    await page.locator('.dl[data-id="barber"]').click();
    assert.equal(await page.locator('.dots100').evaluate((el) => el.classList.contains('has-focus')), false);
    assert.equal(await page.locator('[data-dots-say]').innerText(), originalSay);
    ok('图例高亮 4 个阿强墨点并改写主语，再点还原；墨点本身不可点');

    await page.locator('[data-who="wangcai"]').click();
    await page.waitForTimeout(1000);
    await page.locator('.two-pol').evaluate((el) => el.closest('.rv-s').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(300);
    const beforeLast = await page.locator('.two-pol .mini-pol').last().locator('figcaption').innerText();
    const beforeTop = await page.locator('#app').evaluate((el) => el.scrollTop);
    await page.locator('[data-compose]').first().click();
    await page.locator('#fAmt').fill('10');
    await page.locator('#fWhat').fill('回望缓存验证');
    await page.locator('[data-save]').click();
    await page.waitForTimeout(900);
    assert.equal(await page.evaluate(() => PM.state.tab), 'review');
    const afterLast = await page.locator('.two-pol .mini-pol').last().locator('figcaption').innerText();
    const afterTop = await page.locator('#app').evaluate((el) => el.scrollTop);
    assert.notEqual(afterLast, beforeLast, '回望缓存未重建，最近一次没变');
    assert.match(afterLast, /回望缓存验证/);
    assert.ok(Math.abs(afterTop - beforeTop) < 80, `保存后章节跳了：${beforeTop} → ${afterTop}`);
    ok('在回望页贴一张后当前页立即更新“最近一次”，且留在原章节');

    await page.locator('.rv-ticket').evaluate((el) => el.closest('.rv-s').scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(900);
    await page.screenshot({ path: path.join(OUT, 'spend.png') });
    await page.locator('.rv-ink').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(OUT, 'ink.png') });
  } finally {
    if (s.errors.length) errors.push(...s.errors);
    await s.browser.close();
  }

  // reduced-motion：新揭晓不能把句子/峰值永久藏住
  const browser = await ENGINES.chromium.launch({ executablePath: findChrome() });
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: 'reduce' });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push('reduced pageerror: ' + e.message));
  try {
    await p.goto(URL);
    await p.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
    await p.locator('[data-tab="review"]').click();
    await p.waitForTimeout(500);
    await p.locator('.rv-ink').evaluate((el) => el.scrollIntoView({ block: 'center' }));
    // 机器被别的审计占着时 150ms 不够 io + 一帧动画：等条件成立，不靠固定 sleep
    await p.waitForFunction(() => {
      const say = document.querySelector('.rv-ink .rv-say');
      const peak = document.querySelector('.rv-ink .ink12 i.is-peak');
      return say && peak && getComputedStyle(say).opacity === '1' && getComputedStyle(peak).opacity === '1';
    }, null, { timeout: 5000 });
    assert.equal(await p.locator('.rv-ink .rv-say').evaluate((el) => getComputedStyle(el).opacity), '1');
    assert.equal(await p.locator('.rv-ink .ink12 i.is-peak').evaluate((el) => getComputedStyle(el).opacity), '1');
    ok('reduced-motion 下墨迹句子与峰值直接可见');
  } finally {
    await browser.close();
  }
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
