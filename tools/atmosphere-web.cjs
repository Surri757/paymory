// Paymory 氛围层验收（开发用）：活画作的合同——画布在、帧在走、指针有回应、换景不叠loop、减少动态静止、屏外停笔
// 用法: node tools/atmosphere-web.cjs   （需要 http://127.0.0.1:8377 的本地服务）
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { open, finish } = require('./lib.cjs');

const URL = process.env.PM_URL || 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'atmosphere');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const STATS = () => {
  const A = window.PM && window.PM.atmosphere;
  if (!A) return { missing: true };
  return A.stats();
};
const CANVASES = () => [...document.querySelectorAll('canvas.atmo')].map((c) => ({
  kind: c.dataset.atmo, w: c.width, h: c.height, connected: c.isConnected,
  host: c.parentElement ? (c.parentElement.className || c.parentElement.tagName).toString().slice(0, 40) : '',
}));
/* 画布当前有没有真的画东西：非透明像素占比 */
const INK = (sel) => {
  const c = document.querySelector(sel);
  if (!c) return -1;
  const x = c.getContext('2d');
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (d.length / 4);
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('氛围层');

  /* ---- 桌面展台：尘光在走、指针有回应、磁吸与光标伴侣 ---- */
  {
    const { browser, page, errors: pe } = await open(URL, { width: 1280, height: 900, mobile: false, scale: 1 });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForFunction(() => !!(window.PM && window.PM.atmosphere), null, { timeout: 5000 });
      const settle = await page.evaluate(() => document.getAnimations().some((a) => a.animationName === 'atmoSettle' || a.animationName === 'atmoBloom'));
      assert.ok(settle, '启动落定/光晕关键帧要在播');
      // 显影光扫只给"那年今日"那张大拍立得：等它进入视口（.in）后关键帧才在播
      await page.waitForFunction(() => { const f = document.querySelector('.flash'); return f && f.classList.contains('in'); }, null, { timeout: 4000 }).catch(() => {});
      const sweep = await page.evaluate(() => document.getAnimations().some((a) => a.animationName === 'atmoSweep' || a.animationName === 'atmoDevelop'));
      assert.ok(sweep, '那年今日拍立得的显影/光扫关键帧要在播');
      await wait(700);
      let s = await page.evaluate(STATS);
      assert.ok(!s.missing, 'PM.atmosphere 要存在');
      assert.ok(s.scenes.includes('desk'), '桌面要有 desk 场景：' + JSON.stringify(s.scenes));
      const f0 = s.frames;
      await wait(600);
      s = await page.evaluate(STATS);
      assert.ok(s.frames > f0, 'desk 帧要在走（' + f0 + ' → ' + s.frames + '）');
      assert.equal(s.loops, 1, '只能有一条 rAF loop');
      const cv = await page.evaluate(CANVASES);
      assert.ok(cv.some((c) => c.kind === 'desk' && c.w > 100 && c.h > 100), 'desk 画布要有尺寸：' + JSON.stringify(cv));
      const ink = await page.evaluate(INK, 'canvas.atmo[data-atmo="desk"]');
      assert.ok(ink > 0.0005 && ink < 0.2, 'desk 画布要有尘光但不能糊满（' + ink.toFixed(4) + '）');

      // 指针回应：整机倾斜 + 光标伴侣跟随
      await page.mouse.move(300, 300); await wait(260);
      const t1 = await page.evaluate(() => document.getElementById('phone').style.transform);
      const c1 = await page.evaluate(() => { const el = document.querySelector('.atmo-cursor'); return el ? el.style.transform : ''; });
      await page.mouse.move(1100, 760); await wait(260);
      const t2 = await page.evaluate(() => document.getElementById('phone').style.transform);
      const c2 = await page.evaluate(() => { const el = document.querySelector('.atmo-cursor'); return el ? el.style.transform : ''; });
      assert.ok(t1 && t2 && t1 !== t2, '整机倾斜要随指针变（' + t1 + ' / ' + t2 + '）');
      assert.ok(c1 && c2 && c1 !== c2, '光标伴侣要跟随指针');
      // 磁吸：导航按钮被指针轻轻拉过去
      const nav = page.locator('.brand__index [data-stage-tab="archives"]');
      const b = await nav.boundingBox();
      await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await wait(300);
      const mag = await nav.evaluate((el) => el.style.transform);
      assert.ok(mag && /translate/.test(mag), '展台导航要有磁吸位移（' + mag + '）');
      // 光标伴侣悬到可按的东西上环张开；按压有墨晕；启动落定关键帧真的在
      const hot = await page.evaluate(() => document.querySelector('.atmo-cursor').classList.contains('is-hot'));
      assert.equal(hot, true, '悬在导航上光标环要张开');
      await page.locator('.desk-slip').dispatchEvent('pointerdown', { button: 0, clientX: 1100, clientY: 700 });
      const rip = await page.evaluate(() => !!document.querySelector('.atmo-ripple.is-on'));
      assert.equal(rip, true, '按压要有墨晕');
      await page.screenshot({ path: path.join(OUT, 'desk.png') });
      // 保存仪式：墨落出现并自己清理；小票合计落定盖章
      await page.locator('.compose').click();
      await wait(600);
      await page.locator('#fAmt').fill('10');
      await page.locator('#fWhat').fill('仪式验证');
      await page.locator('[data-save]').click();
      await wait(650);
      assert.ok(await page.evaluate(() => !!document.querySelector('.atmo-ink.is-on')), '保存要有墨落入纸');
      await wait(1000);
      assert.ok(await page.evaluate(() => !document.querySelector('.atmo-ink.is-on')), '墨落要自己清理');
      // 装订墨痕：滚过的日子左缘上墨
      await page.evaluate(() => { const a = document.getElementById('app'); a.scrollTop = a.scrollHeight; });
      await wait(700);
      assert.ok(await page.evaluate(() => document.querySelectorAll('.atmo-tick.is-inked').length > 0), '滚过的日子要有装订墨痕');
      await page.evaluate(() => { document.getElementById('app').scrollTop = 0; });
      await wait(400);
      ok('桌面：尘光在走、倾斜/光标/磁吸都回应指针');

      // 换到墨夜：星空画布在页面里、随滚动钉住、指针透镜改像素
      await page.locator('.brand__index [data-stage-tab="review"]').click();
      await wait(1200);
      s = await page.evaluate(STATS);
      assert.ok(s.scenes.includes('night'), '墨夜要有 night 场景');
      const cv2 = await page.evaluate(CANVASES);
      assert.ok(cv2.some((c) => c.kind === 'night' && c.connected), 'night 画布要挂在回望页里：' + JSON.stringify(cv2));
      const n0 = await page.evaluate(INK, 'canvas.atmo[data-atmo="night"]');
      assert.ok(n0 > 0.0005, 'night 画布要有星（' + n0.toFixed(4) + '）');
      await page.evaluate(() => { document.getElementById('app').scrollTop = 600; });
      await wait(200);
      const pin = await page.evaluate(() => {
        const c = document.querySelector('canvas.atmo[data-atmo="night"]');
        const app = document.getElementById('app');
        return { ty: c.style.transform, top: app.scrollTop };
      });
      assert.ok(/translate3d\(0px?,\s*600/.test(pin.ty) || /translate3d\(0,\s*600/.test(pin.ty), '星空要随滚动钉住（' + pin.ty + '）');
      // 指针透镜：指针处与远处的像素不同
      const box = await page.locator('#screen').boundingBox();
      await page.mouse.move(box.x + 80, box.y + 200); await wait(320);
      const near = await page.evaluate(INK, 'canvas.atmo[data-atmo="night"]');
      await page.mouse.move(box.x + box.width - 40, box.y + box.height - 60); await wait(320);
      const far = await page.evaluate(INK, 'canvas.atmo[data-atmo="night"]');
      assert.ok(Math.abs(near - far) > 1e-5, '指针透镜要改变星画面（' + near.toFixed(5) + ' / ' + far.toFixed(5) + '）');
      // 回归：带滚动位置重建回望（离开再回来会恢复 scrollTop），透镜原点不能偏
      await page.locator('.brand__index [data-stage-tab="home"]').click();
      await wait(800);
      await page.locator('.brand__index [data-stage-tab="review"]').click();
      await wait(1100);
      const restored = await page.evaluate(() => document.getElementById('app').scrollTop);
      assert.ok(restored > 300, '回到回望要恢复滚动位置（' + restored + '）');
      const sb2 = await page.locator('#screen').boundingBox();
      await page.mouse.move(sb2.x + sb2.width / 2, sb2.y + sb2.height / 2);
      await wait(400);
      const lens = await page.evaluate(() => window.PM.atmosphere.stats().lens);
      assert.ok(lens > .5, '带滚动重建后透镜仍要跟着指针（gon ' + lens.toFixed(2) + '）');
      // 星图连珠：12 个月星、线在画、点月份 flare、流星雨揭幕一次
      const con = await page.evaluate(() => window.PM.atmosphere.stats().constellation);
      assert.equal(con.stars, 12, '总览星图要 12 个月星：' + JSON.stringify(con));
      assert.ok(con.drawn > 0.5, '星图金线要画出来（' + con.drawn + '）');
      assert.ok(con.showerDone, '进页流星雨要揭幕过一次');
      await page.locator('.rv-ink').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await wait(600);
      await page.locator('button[data-month="10"]').click();
      await wait(300);
      const flare = await page.evaluate(() => window.PM.atmosphere.stats().constellation.flare);
      assert.equal(flare, 10, '点十一月要 flare 对应星（' + flare + '）');
      // 小票合计落定盖章
      await page.locator('.rv-ticket').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForFunction(() => !!document.querySelector('.rv-ticket .atmo-stamp'), null, { timeout: 6000 });
      await wait(500);
      assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('.rv-ticket .atmo-stamp')).opacity > 0.5), '章要盖出来并留下');
      // 接触阴影随倾斜动
      const sh1 = await page.evaluate(() => window.PM.atmosphere.stats().shadow);
      await page.mouse.move(300, 250); await wait(300);
      const sh2 = await page.evaluate(() => window.PM.atmosphere.stats().shadow);
      assert.ok(Math.abs(sh1.dx - sh2.dx) > 0.5 || Math.abs(sh1.dy - sh2.dy) > 0.5, '接触阴影要随整机倾斜偏移');
      await page.screenshot({ path: path.join(OUT, 'night.png') });
      ok('墨夜：星空在、随滚动钉住、指针透镜有回应');

      // 三处净土：一次只有一扇场景窗的画布，离开就拆
      for (const w of ['youth', 'worker', 'office']) {
        await page.locator('.brand__index [data-world-go="youth"]').click();
        await wait(900);
        if (w !== 'youth') { await page.locator('.world-switch [data-world-go="' + w + '"]').click(); await wait(900); }
        s = await page.evaluate(STATS);
        assert.ok(s.scenes.includes(w), w + ' 场景要在：' + JSON.stringify(s.scenes));
        const cw = await page.evaluate(CANVASES);
        const worlds = cw.filter((c) => ['youth', 'worker', 'office'].includes(c.kind));
        assert.equal(worlds.length, 1, '一次只能有一扇净土画布：' + JSON.stringify(cw));
        assert.equal(worlds[0].kind, w, '画布要跟着当前净土');
        const wi = await page.evaluate(INK, 'canvas.atmo[data-atmo="' + w + '"]');
        assert.ok(wi > 0.0002, w + ' 场景要有生命（' + wi.toFixed(4) + '）');
        if (w === 'youth') {
          await page.locator('[data-rest-toggle]').click();
          await wait(400);
          const gust = await page.evaluate(() => window.PM.atmosphere.stats().gust);
          assert.ok(gust > 0, '点开风声萤火要接一阵风（gust ' + gust + '）');
          await page.locator('[data-rest-toggle]').click();
          await wait(300);
        }
        if (w === 'office') {
          await page.locator('[data-world-light]').click();
          await wait(300);
          assert.equal(await page.evaluate(() => window.PM.atmosphere.stats().lamp), false, '台灯熄了光向要切换');
          await page.locator('[data-world-light]').click();
          await wait(300);
        }
        await page.screenshot({ path: path.join(OUT, 'world-' + w + '.png') });
      }
      // 滚到页底：场景窗屏外，停笔
      await page.evaluate(() => { const a = document.getElementById('app'); a.scrollTop = a.scrollHeight; });
      await wait(400);
      s = await page.evaluate(STATS);
      assert.ok(!s.drawing.includes('office'), '场景窗屏外要停笔：' + JSON.stringify(s.drawing));
      await page.locator('.world-switch [data-world-go="youth"]').click();
      await wait(700);
      await page.locator('[data-world-back]').click();
      await wait(900);
      s = await page.evaluate(STATS);
      assert.ok(!s.scenes.some((x) => ['youth', 'worker', 'office'].includes(x)), '离开净土要拆场景');
      const cw2 = await page.evaluate(CANVASES);
      assert.ok(!cw2.some((c) => ['youth', 'worker', 'office'].includes(c.kind)), '离开净土画布要移除');
      assert.equal(s.loops, 1, '反复换景后仍只有一条 loop');
      ok('净土：一扇窗一幅活画，屏外停笔，离开拆干净');

      // 性能证据：现有 perf 棘轮只测移动本子，测不到这三处重场景；这里在 4x CPU 下量滚动帧间隔
      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const probe = async (label) => {
        const sb = await page.locator('#screen').boundingBox();
        await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);   // 轮子要落在本子滚轮上，不是展台导航上
        await page.evaluate(() => {
          const g = (window.__gaps = []);
          let last = performance.now();
          const start = last;
          const loop = (now) => { g.push(now - last); last = now; if (now - start < 1800) requestAnimationFrame(loop); };
          requestAnimationFrame(loop);
        });
        for (let k = 0; k < 5; k++) { await page.mouse.wheel(0, 700); await wait(280); }
        await wait(400);
        const g = await page.evaluate(() => { const a = window.__gaps.filter((x) => x > 0); return { maxGap: Math.round(Math.max(0, ...a)), over50: a.filter((x) => x > 50).length }; });
        console.log('INFO  ' + label + ' 4x 滚动最大帧间隔 ' + g.maxGap + 'ms · >50ms ' + g.over50 + ' 帧');
        assert.ok(g.maxGap < 400, label + ' 滚动帧间隔失控：' + g.maxGap + 'ms');
      };
      await probe('展台');
      await page.locator('.brand__index [data-stage-tab="review"]').click();
      await wait(1100);
      await probe('墨夜');
      await page.locator('.brand__index [data-world-go="youth"]').click();
      await wait(1000);
      await probe('净土');
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('desktop: ' + e.message); }
    finally { await browser.close(); }
  }

  /* ---- 减少动态：静止一帧，不loop ---- */
  {
    const { browser, page, errors: pe } = await open(URL, { width: 1280, height: 900, mobile: false, scale: 1 });
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(URL, { waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForFunction(() => !!(window.PM && window.PM.atmosphere), null, { timeout: 5000 });
      await wait(600);
      const f0 = await page.evaluate(() => window.PM.atmosphere.stats().frames);
      await wait(450);
      const f1 = await page.evaluate(() => window.PM.atmosphere.stats().frames);
      assert.equal(f1, f0, '减少动态时帧数不能涨（' + f0 + ' → ' + f1 + '）');
      const ink = await page.evaluate(INK, 'canvas.atmo[data-atmo="desk"]');
      assert.ok(ink > 0.0005, '减少动态也要留一帧静止的尘光');
      // 回归：会话中途切 reduced，停笔前要把整机/导航的内联 transform 交还 CSS
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await wait(400);
      await page.mouse.move(400, 300);
      await wait(300);
      const tilted = await page.evaluate(() => document.getElementById('phone').style.transform);
      assert.ok(tilted, '恢复动态后整机要再回应指针');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await wait(300);
      const left = await page.evaluate(() => ({ p: document.getElementById('phone').style.transform, n: (document.querySelector('.brand__index button') || {}).style ? document.querySelector('.brand__index button').style.transform : '' }));
      assert.equal(left.p, '', '中途切 reduced 后整机 transform 要交还（' + left.p + '）');
      assert.equal(left.n, '', '中途切 reduced 后导航 transform 要交还（' + left.n + '）');
      ok('减少动态：静止一帧，不loop');
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('reduced: ' + e.message); }
    finally { await browser.close(); }
  }

  /* ---- 手机：首页不跑氛围loop，墨夜星空仍在 ---- */
  {
    const { browser, page, errors: pe } = await open(URL, { width: 390, height: 844, mobile: true, scale: 2 });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForFunction(() => !!(window.PM && window.PM.atmosphere), null, { timeout: 5000 });
      await wait(600);
      let s = await page.evaluate(STATS);
      assert.ok(!s.scenes.includes('desk'), '手机不该有展台场景');
      assert.equal(s.drawing.length, 0, '手机首页不该有在画的场景：' + JSON.stringify(s.drawing));
      await page.locator('.tab[data-tab="review"]').click();
      await wait(1200);
      s = await page.evaluate(STATS);
      assert.ok(s.scenes.includes('night'), '手机墨夜也要有星空');
      const f0 = s.frames; await wait(400);
      s = await page.evaluate(STATS);
      assert.ok(s.frames > f0, '手机墨夜帧要在走');
      await page.screenshot({ path: path.join(OUT, 'mobile-night.png') });
      ok('手机：首页不空转，墨夜星空仍在');
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('mobile: ' + e.message); }
    finally { await browser.close(); }
  }

  const total = 5;
  console.log(`\n${total - errors.length}/${total} checks passed`);
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });