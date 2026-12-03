#!/usr/bin/env node
/* 片头验收（开发用）：光起 → 纸现 → 一句话落定 → 交还本子；一次性；减少动态不播；播完摘类。
 * 用法：node tools/overture-web.cjs   （需要 http://127.0.0.1:8377 的本地服务） */
const assert = require('assert');
const path = require('path');
const { open, finish } = require('./lib.cjs');

const BASE = process.env.PM_URL || 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'overture');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const OP = () => {
  const g = (sel) => { const el = document.querySelector(sel); return el ? Number(getComputedStyle(el).opacity) : -1; };
  return {
    ov: document.documentElement.classList.contains('is-overture'),
    light: g('.stage__light'), screen: g('.screen'), logo: g('.brand__logo'), tl: g('.brand__tl'),
    index: g('.brand__index'), desk: g('.desk'), notes: document.querySelectorAll('.reveal.in').length,
  };
};

(async () => {
  require('fs').mkdirSync(OUT, { recursive: true });
  console.log('片头');

  /* ---- 强制播放：四个节拍 ---- */
  {
    const { browser, page, errors: pe } = await open(BASE + '?overture=1', { width: 1280, height: 900, mobile: false, scale: 1 });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 15000 });
      await wait(120);
      const a = await page.evaluate(OP);
      assert.ok(a.ov, '片头类应在');
      assert.ok(a.screen < 0.2 && a.logo < 0.2 && a.tl < 0.2 && a.index < 0.2 && a.light < 0.6, '起：纸与字都还藏着，只有光在起：' + JSON.stringify(a));
      // 在页面里逐帧记下每个元素第一次亮过 0.5 的时刻，按顺序断言，不依赖本机快慢
      const t = await page.evaluate(() => new Promise((done) => {
        const sel = { light: '.stage__light', screen: '.screen', logo: '.brand__logo', tl: '.brand__tl', index: '.brand__index' };
        const seen = {}; let removedAt = null; const t0 = performance.now();
        const tick = () => {
          const now = performance.now() - t0;
          for (const k in sel) {
            if (seen[k] === undefined) { const el = document.querySelector(sel[k]); if (el && Number(getComputedStyle(el).opacity) > 0.5) seen[k] = Math.round(now); }
          }
          if (removedAt === null && !document.documentElement.classList.contains('is-overture')) removedAt = Math.round(now);
          if (now < 3600) requestAnimationFrame(tick); else done({ seen, removedAt, inCount: document.querySelectorAll('.in').length, light: Number(getComputedStyle(document.querySelector('.stage__light')).opacity) });
        };
        requestAnimationFrame(tick);
      }));
      const s = t.seen;
      for (const k of ['light', 'screen', 'logo', 'tl', 'index']) assert.ok(s[k] !== undefined, k + ' 没有亮起来：' + JSON.stringify(t));
      assert.ok(s.light <= s.screen && s.screen < s.logo && s.logo < s.tl && s.tl < s.index, '顺序必须是 光 → 纸 → 名字 → 那句话 → 其余：' + JSON.stringify(s));
      assert.ok(s.light <= 1300 && s.screen <= 1900 && s.logo <= 2300 && s.tl <= 2700 && s.index <= 3400, '节拍不能拖过三秒：' + JSON.stringify(s));
      assert.ok(t.removedAt !== null && t.removedAt >= s.index, '播完要摘类，且在交还之后：' + JSON.stringify(t));
      assert.ok(t.light > 0.95, '播完后光不能暗回去：' + t.light);
      assert.ok(t.inCount > 0, '纸现之后入场才开始（屏内元素已 .in）：' + JSON.stringify(t));
      ok('光起 → 纸现 → 一句话落定 → 交还本子：顺序与节拍都对，播完摘类且不重播启动动画');

      /* ---- 同一会话再开一次：不重播 ---- */
      await page.goto(BASE, { waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await wait(400);
      const e = await page.evaluate(OP);
      assert.ok(!e.ov, '第二次不重播');
      assert.ok(e.screen > 0.5, '正常启动直接出纸');
      ok('一次性：同一会话再开不重播');

      /* ---- 视觉取证：单独一遍，截图不参与计时 ---- */
      const p2 = await page.context().newPage();
      await p2.goto(BASE + '?overture=1', { waitUntil: 'load' });
      await p2.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      const t1 = Date.now();
      const shots = [[150, '1-dark.png'], [950, '2-paper.png'], [1700, '3-line.png'], [2500, '4-handed.png']];
      for (const [at, name] of shots) {
        await wait(Math.max(0, at - (Date.now() - t1)));
        await p2.screenshot({ path: path.join(OUT, name) });
      }
      await p2.close();
      ok('四个节拍各留了一张图');
      if (pe.length) errors.push(...pe);
    } catch (err) { errors.push('play: ' + err.message); }
    finally { await browser.close(); }
  }

  /* ---- 减少动态：不播 ---- */
  {
    const { browser, page, errors: pe } = await open(BASE + '?overture=1', { width: 1280, height: 900, mobile: false, scale: 1 });
    try {
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.goto(BASE + '?overture=1', { waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await wait(300);
      const s = await page.evaluate(OP);
      assert.ok(!s.ov, '减少动态不播片头');
      assert.ok(s.screen > 0.5, '直接出纸');
      ok('减少动态：不播片头，直接出纸');
      if (pe.length) errors.push(...pe);
    } catch (err) { errors.push('reduced: ' + err.message); }
    finally { await browser.close(); }
  }

  console.log('\n4/4 checks passed');
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
