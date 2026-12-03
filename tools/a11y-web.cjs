// 无障碍永久闸门：标准 axe 规则 + 模态框焦点/背景隔离。覆盖 10 个页面状态。
// 用法: node tools/a11y-web.cjs
// 产出: tools/out/a11y/report.json / report.md / 违规元素截图。critical/serious => 退出码 1。
const L = require('./lib.cjs');
const fs = require('node:fs');
const path = require('node:path');

const URL = 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'a11y');
const AXE = path.join(__dirname, 'vendor', 'axe-core', 'axe.min.js');
const STATES = ['home', 'archives', 'review', 'detail', 'memory', 'sheet', 'poster', 'me', 'youth', 'worker', 'office'];

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 8000 });
  await page.waitForTimeout(400);
}
async function settle(page) {
  await page.waitForFunction(() => !PM.motion.isTransitioning(), null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(350);
}
async function tab(page, name, sel) {
  await page.locator('[data-tab="' + name + '"]').first().click();
  if (sel) await page.waitForSelector(sel, { state: 'visible', timeout: 6000 });
  await settle(page);
}
async function navigate(page, state) {
  if (state === 'archives') return tab(page, 'archives', '.album');
  if (state === 'review') return tab(page, 'review', '.page--night');
  if (state === 'me') return tab(page, 'me', '.bookplate');
  if (state === 'detail') {
    await tab(page, 'archives', '.album');
    await page.locator('.astick').first().click();
    await page.waitForSelector('.page--detail', { state: 'visible', timeout: 6000 });
    return settle(page);
  }
  if (state === 'memory') {
    await page.locator('.card.note[data-id]').first().click();
    await page.waitForSelector('#mcard:not([hidden])', { state: 'visible', timeout: 6000 });
    return settle(page);
  }
  if (state === 'sheet') {
    await page.locator('[data-compose]').click();
    await page.waitForSelector('#screen.is-sheet #sheet:not([hidden])', { state: 'visible', timeout: 6000 });
    await page.waitForTimeout(650);
    return;
  }
  if (state === 'poster') {
    await tab(page, 'review', '.page--night');
    await page.evaluate(() => { const a = document.getElementById('app'); a.scrollTop = a.scrollHeight; });
    await page.waitForTimeout(500);
    await page.locator('[data-poster="all"]').click();
    await page.waitForSelector('#pveil:not([hidden])', { state: 'visible', timeout: 10000 });
    await page.waitForFunction(() => document.getElementById('posterImg').naturalWidth > 0, null, { timeout: 10000 });
    await page.waitForTimeout(500);
    return;
  }
  if (['youth', 'worker', 'office'].includes(state)) {
    await tab(page, 'me', '.bookplate');
    await page.locator('#app [data-world-go="youth"]').click();
    await page.waitForSelector('[data-world-page="youth"]', { state: 'visible', timeout: 6000 });
    await settle(page);
    if (state !== 'youth') {
      await page.locator('[data-world-page="youth"] [data-world-go="' + state + '"]').click();
      await page.waitForSelector('[data-world-page="' + state + '"]', { state: 'visible', timeout: 6000 });
      await settle(page);
    }
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const s = await L.open(URL, { width: 390, height: 844, mobile: true, scale: 1 });
  const { page } = s;
  const results = [];
  for (const state of STATES) {
    s.errors.length = 0;
    await page.goto(URL, { waitUntil: 'load' });
    await ready(page);
    let navError = '';
    try { await navigate(page, state); } catch (e) { navError = e.message; }
    await page.addScriptTag({ path: AXE });
    const axe = await page.evaluate(async () => {
      const r = await axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice'] } });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, helpUrl: v.helpUrl, description: v.description, nodes: v.nodes.map((n) => ({ target: n.target, failureSummary: n.failureSummary, html: n.html })) }));
    });
    // 模态框标准规则覆盖不到的两条：焦点必须在对话框内，背景必须 inert
    const modal = await page.evaluate(() => {
      const dialog = document.querySelector('#screen.is-sheet #sheet:not([hidden]), #mcard:not([hidden]), #pveil:not([hidden])');
      if (!dialog) return null;
      const stack = document.querySelector('.stack');
      return {
        focusInside: dialog.contains(document.activeElement),
        backgroundInert: !stack || stack.inert || stack.getAttribute('aria-hidden') === 'true',
        dialogLabel: dialog.getAttribute('aria-label') || document.getElementById(dialog.getAttribute('aria-labelledby') || '')?.textContent || '',
      };
    });
    if (modal) {
      if (!modal.focusInside) axe.push({ id: 'modal-focus-not-inside', impact: 'serious', help: '打开对话框后焦点必须移入对话框', helpUrl: '', description: '当前焦点仍在对话框外', nodes: [{ target: ['document.activeElement'], failureSummary: 'focus is outside the dialog', html: '' }] });
      if (!modal.backgroundInert) axe.push({ id: 'modal-background-not-inert', impact: 'serious', help: '对话框打开时背景必须 inert 或 aria-hidden', helpUrl: '', description: '辅助技术仍能进入背景页面', nodes: [{ target: ['.stack'], failureSummary: 'background is not inert', html: '' }] });
      if (!modal.dialogLabel) axe.push({ id: 'dialog-name-missing', impact: 'serious', help: '对话框必须有可访问名称', helpUrl: '', description: '', nodes: [{ target: ['dialog'], failureSummary: 'no accessible name', html: '' }] });
    }
    const serious = axe.filter((v) => ['critical', 'serious'].includes(v.impact));
    const warnings = axe.filter((v) => !['critical', 'serious'].includes(v.impact));
    for (const v of serious) {
      const node = v.nodes[0];
      if (!node || !node.target[0]) continue;
      try {
        const loc = page.locator(node.target[0]).first();
        await loc.screenshot({ path: path.join(OUT, state + '-' + v.id + '.png'), timeout: 3000 });
      } catch { /* 元素不可见时跳过截图，报告里仍有选择器 */ }
    }
    const result = { state, navError, errors: s.errors.slice(), serious, warnings };
    results.push(result);
    console.log((navError || s.errors.length || serious.length ? 'FAIL ' : warnings.length ? 'WARN ' : 'PASS ') + state + (serious.length ? ' · serious/critical ' + serious.length : '') + (warnings.length ? ' · warnings ' + warnings.length : '') + (navError ? ' · ' + navError : ''));
  }
  const failed = results.filter((r) => r.navError || r.errors.length || r.serious.length);
  const report = { generatedAt: new Date().toISOString(), states: results.length, failed: failed.length, results };
  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 2));
  const md = [
    '# 无障碍审计 · ' + report.generatedAt.slice(0, 16).replace('T', ' '),
    '',
    '状态 ' + report.states + '　失败 ' + report.failed,
    '',
    ...results.flatMap((r) => [
      '## ' + r.state,
      ...(r.navError ? ['- 导航错误：' + r.navError] : []),
      ...(r.errors.length ? ['- 页面错误：' + r.errors.join('；')] : []),
      ...r.serious.map((v) => '- **' + v.id + '**：' + v.help + '（' + v.nodes.length + ' 个节点）'),
      ...r.warnings.map((v) => '- 警告 ' + v.id + '：' + v.help + '（' + v.nodes.length + ' 个节点）'),
      '',
    ]),
  ].join('\n');
  fs.writeFileSync(path.join(OUT, 'report.md'), md);
  await s.browser.close();
  L.finish(results.flatMap((r) => r.errors));
  process.exitCode = failed.length ? 1 : 0;
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
