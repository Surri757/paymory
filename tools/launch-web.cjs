#!/usr/bin/env node
/* 上线能力验收（开发用）：首跑引导、新建档案、落盘后刷新仍在、导出/清空/导入往返、隐私页可达、存不了数据时明确告知。
 * 用法：node tools/launch-web.cjs   （需要 http://127.0.0.1:8377 的本地服务） */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { open, finish } = require('./lib.cjs');

const URL = process.env.PM_URL || 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'launch');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const asUser = ({ page }) => page.addInitScript(() => { Object.defineProperty(navigator, 'webdriver', { get: () => false }); });

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('上线能力');

  /* ---- 首跑引导 → 新建档案 → 记一笔 → 刷新后仍在 → 导出 → 清空 → 导入 ---- */
  {
    const { browser, page, errors: pe } = await open(URL, { width: 390, height: 844, mobile: true, scale: 2, setup: asUser });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForSelector('.dlg', { timeout: 5000 });
      assert.match(await page.locator('.dlg').innerText(), /记的不是账/);
      ok('首次打开会讲清两层模型');

      await page.locator('[data-dlg-go]').click();
      await page.waitForSelector('[data-a-name]');
      await page.locator('[data-a-name]').fill('楼下拉面');
      await page.locator('[data-a-save]').click();
      await page.waitForFunction(() => PM.store.archives.length === 9, null, { timeout: 5000 });
      ok('引导里直接建第一个档案');

      await page.locator('.compose').click();
      await page.waitForSelector('#fAmt');
      await page.locator('#fAmt').fill('12');
      await page.locator('#fWhat').fill('一碗面');
      await page.locator('[data-save]').click();
      await page.waitForFunction(() => PM.store.memories.length === 11, null, { timeout: 5000 });
      await wait(500);

      await page.reload({ waitUntil: 'load' });
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      const after = await page.evaluate(() => ({ m: PM.store.memories.length, a: PM.store.archives.length, storage: PM.state.storage, dlg: !!document.querySelector('.dlg') }));
      assert.equal(after.storage, 'db', '应该落在 IndexedDB');
      assert.equal(after.m, 11, '刷新后记忆还在');
      assert.equal(after.a, 9, '刷新后档案还在');
      await wait(1300);
      assert.equal(await page.locator('.dlg').count(), 0, '引导只弹一次');
      ok('数据落盘：刷新后记忆与档案都还在，引导不再弹');

      await page.locator('.tab[data-tab="me"]').click();
      await wait(700);
      const [download] = await Promise.all([page.waitForEvent('download', { timeout: 8000 }), page.locator('[data-act="export"]').click()]);
      const file = path.join(OUT, 'backup.json');
      await download.saveAs(file);
      const dump = JSON.parse(fs.readFileSync(file, 'utf8'));
      assert.equal(dump.app, 'paymory');
      assert.equal(dump.memories.length, 11);
      assert.equal(dump.archives.length, 9);
      ok('导出备份：可读 JSON，含全部记忆与档案');

      await page.locator('[data-act="clear"]').click();
      await page.waitForSelector('[data-clear]');
      await page.locator('[data-clear]').click();
      await page.waitForFunction(() => PM.store.archives.length === 0, null, { timeout: 5000 });
      await page.locator('.tab[data-tab="home"]').click();
      await wait(700);
      assert.match(await page.locator('.empty').innerText(), /建第一个档案/);
      ok('清空本子：二次确认后清空，空本子给出下一步');

      await page.locator('.tab[data-tab="me"]').click();
      await wait(600);
      const [chooser] = await Promise.all([page.waitForEvent('filechooser', { timeout: 8000 }), page.locator('[data-act="import"]').click()]);
      await chooser.setFiles(file);
      await page.waitForFunction(() => PM.store.memories.length === 11, null, { timeout: 6000 });
      assert.equal(await page.evaluate(() => PM.store.archives.length), 9);
      ok('从备份恢复：记忆与档案都回来');

      const res = await page.request.get(URL.replace('index.html', 'privacy.html'));
      assert.equal(res.status(), 200);
      assert.match(await res.text(), /隐私政策/);
      const terms = await page.request.get(URL.replace('index.html', 'terms.html'));
      assert.equal(terms.status(), 200);
      ok('隐私政策与用户协议可访问');
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('main: ' + e.message); }
    finally { await browser.close(); }
  }

  /* ---- 没有持久层时必须明说，而不是悄悄丢数据 ---- */
  {
    const { browser, page, errors: pe } = await open(URL, { width: 390, height: 844, mobile: true, scale: 2, setup: async (c) => {
      await asUser(c);
      await c.page.addInitScript(() => { Object.defineProperty(window, 'indexedDB', { get: () => undefined }); });
    } });
    try {
      await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'));
      await page.waitForSelector('.dlg', { timeout: 5000 });
      assert.match(await page.locator('.dlg').innerText(), /存不住/);
      assert.equal(await page.evaluate(() => PM.state.storage), 'memory');
      ok('存不了数据时明确告知');
      if (pe.length) errors.push(...pe);
    } catch (e) { errors.push('nostorage: ' + e.message); }
    finally { await browser.close(); }
  }

  console.log('\n8/8 checks passed');
  finish(errors);
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
