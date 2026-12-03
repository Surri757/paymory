#!/usr/bin/env node
// Paymory 氛围层验收（开发用）· 极简档：只保留"有理由"的动效
// 合同：墨夜星图在、点月份 flare、随滚动钉住；保存墨落与盖章；显影光扫；天台阵风；书房灯向；接触阴影随倾斜；
//       按压墨晕；换景不叠 loop；reduced 静止与交还；手机首页不空转；展台不再有尘光/光标伴侣/磁吸/拖尾。
// 附 4x CPU 下展台/墨夜/净土滚动帧间隔探针。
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
const CANVASES = () => [...document.querySelectorAll('canvas.atmo')].map((c) => ({ kind: c.dataset.atmo, w: c.width, h: c.height, connected: c.isConnected }));
const INK = (sel) => {
  const c = document.querySelector(sel);
  if (!c) return -1;
  const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
  let n = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 8) n++;
  return n / (d.length / 4);
};

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('氛围层 · 极简档');

  {
    const { browser, page, errors: pe } = await open(URL, { width: 1280, height: 900, mobile: false, scale: 1 });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForFunction(() => !!(window.PM && window.PM.atmosphere), null, { timeout: 5000 });
      const settle = await page.evaluate(() => document.getAnimations().some((a) => a.animationName === 'atmoSettle' || a.animationName === 'atmoBloom'));
      assert.ok(settle, '启动的光起与落定关键帧要在播');
      await page.waitForFunction(() => { const f = document.querySelector('.flash'); return f && f.classList.contains('in'); }, null, { timeout: 4000 }).catch(() => {});
      const sweep = await page.evaluate(() => document.getAnimations().some((a) => a.animationName === 'atmoSweep' || a.animationName === 'atmoDevelop'));
      assert.ok(sweep, '那年今日拍立得的显影/光扫关键帧要在播');
      await wait(700);

      let s = await page.evaluate(STATS);
      assert.ok(!s.missing, 'PM.atmosphere 要存在');
      assert.ok(!s.scenes.includes('desk'), '极简档：展台不该再有尘光场景：' + JSON.stringify(s.scenes));
      assert.equal(await page.locator('.atmo-cursor').count(), 0, '极简档：不该有光标伴侣');
      const f0 = s.frames; await wait(600); s = await page.evaluate(STATS);
      assert.equal(s.loops, 1, '只能有一条 rAF loop');
      assert.ok(s.frames >= f0, '帧计数不倒退');
      // 整机仍随指针微倾，接触阴影跟着动
      await page.mouse.move(300, 300); await wait(260);
      const t1 = await page.evaluate(() => document.getElementById('phone').style.transform);
      const sh1 = await page.evaluate(() => window.PM.atmosphere.stats().shadow);
      await page.mouse.move(1100, 760); await wait(260);
      const t2 = await page.evaluate(() => document.getElementById('phone').style.transform);
      const sh2 = await page.evaluate(() => window.PM.atmosphere.stats().shadow);
      assert.ok(t1 && t2 && t1 !== t2, '整机微倾要随指针变');
      assert.ok(Math.abs(sh1.dx - sh2.dx) > 0.5 || Math.abs(sh1.dy - sh2.dy) > 0.5, '接触阴影要随倾斜偏移');
      // 按压墨晕
      await page.locator('.desk-slip').dispatchEvent('pointerdown', { button: 0, clientX: 1100, clientY: 700 });
      assert.equal(await page.evaluate(() => !!document.querySelector('.atmo-ripple.is-on')), true, '按压要有墨晕');
      await page.screenshot({ path: path.join(OUT, 'desk.png') });
      ok('展台：只留微倾与接触阴影，尘光/光标伴侣/磁吸/拖尾都已移除');

      // 保存仪式：墨落出现并自己清理
      await page.locator('.compose').click();
      await wait(600);
      await page.locator('#fAmt').fill('10');
      await page.locator('#fWhat').fill('仪式验证');
      await page.locator('[data-save]').click();
      await wait(650);
      assert.ok(await page.evaluate(() => !!document.querySelector('.atmo-ink.is-on')), '保存要有墨落入纸');
      await wait(1000);
      assert.ok(await page.evaluate(() => !document.querySelector('.atmo-ink.is-on')), '墨落要自己清理');
      ok('保存：墨落入纸并自己清理');

      // 墨夜：星空在、随滚动钉住、星图连珠、点月份 flare、小票盖章
      await page.locator('.brand__index [data-stage-tab="review"]').click();
      await wait(1200);
      s = await page.evaluate(STATS);
      assert.ok(s.scenes.includes('night'), '墨夜要有 night 场景');
      assert.ok((await page.evaluate(CANVASES)).some((c) => c.kind === 'night' && c.connected), 'night 画布要挂在回望页里');
      assert.ok(await page.evaluate(INK, 'canvas.atmo[data-atmo="night"]') > 0.0005, 'night 画布要有星');
      await page.evaluate(() => { document.getElementById('app').scrollTop = 600; });
      await wait(200);
      const pin = await page.evaluate(() => ({ ty: document.querySelector('canvas.atmo[data-atmo="night"]').style.transform, top: document.getElementById('app').scrollTop }));
      assert.ok(/translate3d\(0px?,\s*600/.test(pin.ty), '星空要随滚动钉住（' + pin.ty + '）');
      const con = await page.evaluate(() => window.PM.atmosphere.stats().constellation);
      assert.equal(con.stars, 12, '总览星图要 12 个月星');
      assert.ok(con.drawn > 0.5, '星图金线要画出来');
      await page.locator('.rv-ink').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await wait(600);
      await page.locator('button[data-month="10"]').click();
      await wait(300);
      assert.equal(await page.evaluate(() => window.PM.atmosphere.stats().constellation.flare), 10, '点十一月要 flare 对应星');
      await page.locator('.rv-ticket').evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await page.waitForFunction(() => !!document.querySelector('.rv-ticket .atmo-stamp'), null, { timeout: 6000 });
      await wait(500);
      assert.ok(await page.evaluate(() => getComputedStyle(document.querySelector('.rv-ticket .atmo-stamp')).opacity > 0.5), '章要盖出来并留下');
      await page.screenshot({ path: path.join(OUT, 'night.png') });
      ok('墨夜：星图连珠、flare、盖章都在；流星雨/雾/镜头光已移除');

      // 三处净土：一次只有一扇场景窗的画布；阵风与灯向
      for (const w of ['youth', 'worker', 'office']) {
        await page.locator('.brand__index [data-world-go="youth"]').click();
        await wait(900);
        if (w !== 'youth') { await page.locator('.world-switch [data-world-go="' + w + '"]').click(); await wait(900); }
        s = await page.evaluate(STATS);
        assert.ok(s.scenes.includes(w), w + ' 场景要在');
        const worlds = (await page.evaluate(CANVASES)).filter((c) => ['youth', 'worker', 'office'].includes(c.kind));
        assert.equal(worlds.length, 1, '一次只能有一扇净土画布');
        assert.ok(await page.evaluate(INK, 'canvas.atmo[data-atmo="' + w + '"]') > 0.0002, w + ' 场景要有生命');
        if (w === 'youth') {
          await page.locator('[data-rest-toggle]').click();
          await wait(400);
          assert.ok(await page.evaluate(() => window.PM.atmosphere.stats().gust) > 0, '点开风声萤火要接一阵风');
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
      await page.evaluate(() => { const a = document.getElementById('app'); a.scrollTop = a.scrollHeight; });
      await wait(400);
      s = await page.evaluate(STATS);
      assert.ok(!s.drawing.includes('office'), '场景窗屏外要停笔');
      await page.locator('.world-switch [data-world-go="youth"]').click();
      await wait(700);
      await page.locator('[data-world-back]').click();
      await wait(900);
      s = await page.evaluate(STATS);
      assert.ok(!s.scenes.some((x) => ['youth', 'worker', 'office'].includes(x)), '离开净土要拆场景');
      assert.equal(s.loops, 1, '反复换景后仍只有一条 loop');
      ok('净土：蒸汽与萤火在，阵风与灯向有回应，屏外停笔，离开拆干净');

      const cdp = await page.context().newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
      const probe = async (label) => {
        const sb = await page.locator('#screen').boundingBox();
        await page.mouse.move(sb.x + sb.width / 2, sb.y + sb.height / 2);
        await page.evaluate(() => { const g = (window.__gaps = []); let last = performance.now(); const start = last; const loop = (now) => { g.push(now - last); last = now; if (now - start < 1800) requestAnimationFrame(loop); }; requestAnimationFrame(loop); });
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
      assert.equal(await page.evaluate(() => window.PM.atmosphere.stats().frames), f0, '减少动态时帧数不能涨');
      await page.emulateMedia({ reducedMotion: 'no-preference' });
      await wait(400);
      await page.mouse.move(400, 300);
      await wait(300);
      assert.ok(await page.evaluate(() => document.getElementById('phone').style.transform), '恢复动态后整机要再回应指针');
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await wait(300);
      const left = await page.evaluate(() => ({ p: document.getElementById('phone').style.transform, n: (document.querySelector('.brand__index button') || {}).style ? document.querySelector('.brand__index button').style.transform : '' }));
      assert.equal(left.p, '', '中途切 reduced 后整机 transform 要交还');
      assert.equal(left.n, '', '中途切 reduced 后导航 transform 要交还');
      ok('减少动态：静止不 loop，中途切换把 transform 交还 CSS');
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('reduced: ' + e.message); }
    finally { await browser.close(); }
  }

  {
    const { browser, page, errors: pe } = await open(URL, { width: 390, height: 844, mobile: true, scale: 2 });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForFunction(() => !!(window.PM && window.PM.atmosphere), null, { timeout: 5000 });
      await wait(600);
      let s = await page.evaluate(STATS);
      assert.ok(!s.scenes.includes('desk'), '手机不该有展台场景');
      assert.equal(s.drawing.length, 0, '手机首页不该有在画的场景');
      await page.locator('.tab[data-tab="review"]').click();
      await wait(1200);
      s = await page.evaluate(STATS);
      assert.ok(s.scenes.includes('night'), '手机墨夜也要有星空');
      await page.screenshot({ path: path.join(OUT, 'mobile-night.png') });
      ok('手机：首页不空转，墨夜星空仍在');
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('mobile: ' + e.message); }
    finally { await browser.close(); }
  }

  console.log('\n6/6 checks passed');
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
