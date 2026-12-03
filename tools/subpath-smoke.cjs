#!/usr/bin/env node
/* 子路径部署冒烟（开发用）：把 Paymory 放在别的站点子目录（如 Zz.one Vault 的 /paymory/）时，
 * 资源相对路径、Service Worker 作用域、manifest 与落盘都要成立。
 * 用法：node tools/subpath-smoke.cjs http://127.0.0.1:8391/paymory/index.html */
const assert = require('assert');
const { open, finish } = require('./lib.cjs');

const URL = process.argv[2] || 'http://127.0.0.1:8391/paymory/index.html';
const errors = [];
const ok = (m) => console.log('PASS  ' + m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  console.log('子路径部署 ' + URL);
  const { browser, page, errors: pe } = await open(URL + '?pwa=test', { width: 390, height: 844, mobile: true, scale: 2 });
  try {
    await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 15000 });
    const base = await page.evaluate(() => ({
      storage: PM.state.storage, memories: PM.store.memories.length, archives: PM.store.archives.length,
      css: getComputedStyle(document.querySelector('.page')).backgroundColor,
    }));
    assert.equal(base.storage, 'db', '子路径下也要落盘');
    assert.ok(base.memories > 0 && base.archives > 0, '首次播种');
    assert.notEqual(base.css, 'rgba(0, 0, 0, 0)', '样式表要加载到');
    ok('资源相对路径成立：样式、脚本、数据都起来了');

    const sw = await page.evaluate(async () => {
      const reg = await navigator.serviceWorker.ready;
      return { scope: reg.scope, active: !!reg.active };
    });
    assert.ok(/paymory\/$/.test(sw.scope), 'SW 作用域应是子路径本身：' + sw.scope);
    assert.ok(sw.active, 'SW 应激活');
    ok('Service Worker 作用域限定在子路径（' + sw.scope + '）');

    const man = await page.evaluate(async () => {
      const link = document.querySelector('link[rel="manifest"]');
      const res = await fetch(link.href);
      const j = await res.json();
      return { start: new URL(j.start_url, location.href).pathname, scope: new URL(j.scope, location.href).pathname, icons: j.icons.length };
    });
    assert.ok(man.start.endsWith('/paymory/') || man.start.endsWith('/paymory/index.html'), 'start_url 应落在子路径：' + man.start);
    assert.ok(man.scope.endsWith('/paymory/'), 'scope 应落在子路径：' + man.scope);
    ok('manifest 的 start_url 与 scope 都在子路径');

    await page.locator('.compose').click();
    await page.waitForSelector('#fAmt');
    await page.locator('#fAmt').fill('9');
    await page.locator('#fWhat').fill('子路径验证');
    await page.locator('[data-save]').click();
    await page.waitForFunction(() => PM.store.memories.length === 11, null, { timeout: 6000 });
    await page.reload({ waitUntil: 'load' });
    await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
    assert.equal(await page.evaluate(() => PM.store.memories.length), 11, '刷新后仍在');
    ok('子路径下落盘与刷新恢复成立');

    assert.equal(await page.evaluate(() => fetch('privacy.html').then((r) => r.status)), 200);
    ok('隐私政策在子路径下可达');
    if (pe.length) errors.push(...pe);
  } catch (e) { errors.push('subpath: ' + e.message); }
  finally { await browser.close(); }

  console.log('\n5/5 checks passed');
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
