// 第二轮新增交互的确定性逐帧验收：筛选、换纸、记忆切换、档案步进，以及屏外 content-visibility 段落的记忆卡开/收。
const L = require('./lib.cjs');
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const out = path.resolve(__dirname, 'out/web-motion-v2');

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const s = await L.open('http://127.0.0.1:8377/web/index.html', { width: 1280, height: 900, mobile: false, scale: 2 });
  const { page } = s;
  await page.waitForSelector('html.is-ready', { timeout: 15000 });
  await page.waitForTimeout(1200);
  const st = await L.installStepper(page);
  const clip = await L.rect(page.locator('.screen'));
  const C = (sel) => L.center(page.locator(sel).first());
  const click = async (sel) => { const c = await C(sel); await page.mouse.click(c.x, c.y); };
  const put = (name, frames) => L.sheet(frames, path.join(out, name + '.png'), { cols: 5, cellW: 250, clipped: true, max: frames.length });
  async function vt(name, trigger, steps) {
    const n = await st.vt(trigger);
    const frames = await st.snap(steps, { clip });
    await page.evaluate(() => window.__release());
    await st.afterVt();
    frames.push(...await st.snap([0, 280, 560], { clip, t0: 1000 }));
    await st.release();
    await put(name, frames);
    console.log(name, '暂停的动画数:', n);
  }

  await vt('13-filter', () => click('[data-filter="laowang"]'), [0, 40, 90, 140, 200, 240, 320, 460]);
  await click('[data-filter="all"]');
  await page.waitForTimeout(800);
  await vt('14-paper', () => click('.pp[data-paper="kraft"]'), [0, 40, 90, 140, 200, 240, 320, 460]);
  await click('.pp[data-paper="dot"]');
  await page.waitForTimeout(800);

  const note = page.locator('.card.note[data-id]').first();
  await note.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await click('.card.note[data-id]');
  await page.waitForTimeout(1000);
  await vt('15-memory-next', () => click('[data-memory-step="1"]'), [0, 50, 100, 150, 200, 260, 350, 520]);
  await vt('16-memory-prev', () => click('[data-memory-step="-1"]'), [0, 50, 100, 150, 200, 260, 350, 520]);
  await page.evaluate(() => PM.motion.closeMemory());
  await page.waitForTimeout(900);

  // 第 4 轮：后续 .day 是 content-visibility:auto；打开/收回其中的便签时，来源那天必须临时恢复 visible，
  // 否则命名 mcard 的祖先会跳过布局/绘制。用步进器验“转场中 pinned、转场后恢复 auto”。
  const cvNote = page.locator('.day + .day .card.note[data-id]').first();
  await cvNote.scrollIntoViewIfNeeded();
  await page.waitForTimeout(350);
  const cvId = await cvNote.getAttribute('data-id');
  assert.equal(await cvNote.evaluate((el) => getComputedStyle(el.closest('.day')).contentVisibility), 'auto');
  const cvState = () => page.evaluate(() => {
    const day = document.querySelector('.day.is-mcard-source');
    return { pinned: !!day, cv: day ? getComputedStyle(day).contentVisibility : null };
  });
  let n = await st.vt(() => click('.day + .day .card.note[data-id]'));
  let during = await cvState();
  assert.deepEqual(during, { pinned: true, cv: 'visible' });
  let frames = await st.snap([0, 40, 90, 140, 200, 240, 320, 460], { clip });
  await page.evaluate(() => window.__release());
  await st.afterVt();
  frames.push(...await st.snap([0, 280, 560], { clip, t0: 1000 }));
  await st.release();
  await put('18-memory-cv-open', frames);
  assert.equal(await page.locator('#mcard .mcard__note').getAttribute('data-id'), cvId);
  assert.equal((await cvState()).pinned, false);
  console.log('18-memory-cv-open 暂停的动画数:', n);

  n = await st.vt(() => page.keyboard.press('Escape'));
  during = await cvState();
  assert.deepEqual(during, { pinned: true, cv: 'visible' });
  frames = await st.snap([0, 40, 90, 140, 200, 240, 320, 460], { clip });
  await page.evaluate(() => window.__release());
  await st.afterVt();
  frames.push(...await st.snap([0, 280, 560], { clip, t0: 1000 }));
  await st.release();
  await put('19-memory-cv-close', frames);
  assert.equal((await cvState()).pinned, false);
  console.log('19-memory-cv-close 暂停的动画数:', n);

  await click('[data-tab="archives"]');
  await page.waitForTimeout(900);
  await click('.astick');
  await page.waitForTimeout(1200);
  const nextArchive = page.locator('[data-archive-step="1"]');
  await nextArchive.scrollIntoViewIfNeeded();
  await page.waitForTimeout(250);
  await vt('17-archive-next', () => click('[data-archive-step="1"]'), [0, 50, 100, 150, 200, 260, 350, 520]);

  L.finish(s.errors);
  await s.browser.close();
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
