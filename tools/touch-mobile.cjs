// 手机触屏链路：真实 CDP touch 输入，不用 mouse 代替。
const L = require('./lib.cjs');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const s = await L.open('http://127.0.0.1:8377/web/index.html', { width: 390, height: 844, mobile: true, scale: 2 });
  const { page, browser, errors } = s;
  const cdp = await page.context().newCDPSession(page);
  const wait = (ms = 800) => page.waitForTimeout(ms);
  const center = async (sel) => { const b = await page.locator(sel).first().boundingBox(); assert.ok(b, sel); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
  const tap = async (sel) => { const p = await center(sel); await page.touchscreen.tap(p.x, p.y); await wait(); };
  const swipe = async (sel, dx, dy) => {
    const p = await center(sel);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p.x, y: p.y }] });
    for (let i = 1; i <= 12; i++) {
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p.x + dx * i / 12, y: p.y + dy * i / 12 }] });
      await page.waitForTimeout(12);
    }
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await wait();
  };
  const passed = [];
  try {
    await page.waitForSelector('html.is-ready', { timeout: 15000 });
    await wait(700);
    assert.equal(await page.locator('.brand').isVisible(), false);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    passed.push('手机全屏且无页面级横向溢出');

    await tap('[data-filter="laowang"]');
    assert.equal(await page.locator('.card.note[data-id]').count(), 2);
    await tap('[data-filter="all"]');
    passed.push('触屏档案筛选');

    await tap('[data-tab="archives"]');
    await tap('.astick');
    await wait(500);
    assert.equal(await page.locator('.cover h1').textContent(), '旺财');
    await swipe('[data-archive-cover]', -120, 0);
    assert.equal(await page.locator('.cover h1').textContent(), '老王麻辣烫');
    passed.push('触屏横滑翻档案');

    await tap('[data-back]');
    await tap('[data-tab="home"]');
    const note = page.locator('.card.note[data-id]').first();
    await note.scrollIntoViewIfNeeded();
    await wait(300);
    const before = await note.getAttribute('data-id');
    await tap('.card.note[data-id]');
    await wait(400);
    assert.equal(await page.locator('#mcard').isVisible(), true);
    await swipe('.mcard__note', -120, 0);
    assert.notEqual(await page.locator('.mcard__note').getAttribute('data-id'), before);
    await swipe('.mcard__note', 0, 170);
    assert.equal(await page.locator('#mcard').isVisible(), false);
    passed.push('触屏记忆卡横滑切换与下滑收回');

    await tap('[data-compose]');
    await tap('[data-amt="16"]');
    assert.equal(await page.locator('#fAmt').inputValue(), '16');
    await tap('.sheet__x');
    assert.equal(await page.locator('#sheet').isVisible(), false);
    passed.push('触屏快捷金额与 sheet 关闭');
    assert.deepEqual(errors, []);
    passed.push('触屏链路无页面脚本错误');
    fs.writeFileSync(path.join(__dirname, 'out', 'touch-results.json'), JSON.stringify({ passed, errors }, null, 2));
    passed.forEach((x) => console.log('PASS', x));
  } finally {
    await browser.close();
    L.finish(errors);
  }
})().catch((e) => { console.error(e); process.exit(1); });
