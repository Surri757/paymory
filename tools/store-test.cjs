#!/usr/bin/env node
/* 数据层单测（开发用）：聚合必须由记忆推导、导出/导入可往返、错误上报只发 http(s) 且拒绝本机与内网。
 * 用法：node tools/store-test.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);

function sandbox() {
  const win = { PM: {} };
  win.window = win;
  win.addEventListener = () => {};
  win.location = { pathname: '/web/index.html', hostname: '127.0.0.1' };
  win.navigator = { userAgent: 'node' };
  win.fetch = () => Promise.resolve();
  win.matchMedia = () => ({ matches: false });
  win.document = { createElement: () => ({ style: {}, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, appendChild() {}, addEventListener() {} }), head: { appendChild() {} }, body: { appendChild() {} } };
  win.URL = URL;
  const ctx = vm.createContext(win);
  for (const f of ['web/js/data.js', 'web/js/launch.js']) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  }
  return win.PM;
}

(function run() {
  const PM = sandbox();
  const S = PM.store;

  // 播种后聚合由记忆推导
  S.seedDemo();
  const wangcai = S.stats('wangcai');
  assert.equal(wangcai.count, 2, '旺财应有 2 条记忆');
  assert.equal(wangcai.total, 120, '旺财金额应为记忆之和');
  const all = S.statsAll();
  assert.equal(all.count, 10, '总记忆数');
  assert.equal(all.total, 1440, '总金额由记忆推导');
  const months = S.allMonthTotal();
  assert.equal(months.length, 12);
  assert.equal(months.reduce((a, b) => a + b, 0), 1440, '十二个月加起来等于总额');
  const laowang = S.getArchive('laowang');
  assert.equal(laowang.total, 51, '老王金额');
  assert.ok(Array.isArray(laowang.menu) && laowang.menu.length > 0, '最常做的由记忆推导');
  assert.ok(laowang.marks.every((d) => d >= 1 && d <= 31), '脚印是当月的日子');
  ok('聚合值全部由记忆推导（总额/次数/月份/脚印/最常做）');

  // 新增记忆后聚合立刻变
  S.addMemory({ archive: 'laowang', what: '微辣加蛋', amount: 23, when: new Date(S.today), kind: 'receipt' });
  assert.equal(S.stats('laowang').count, 3);
  assert.equal(S.stats('laowang').total, 74);
  assert.equal(S.statsAll().total, 1463);
  assert.equal(S.getMemory(S.list()[0].id).nth, 3, '第 N 次按时间排位');
  ok('新增记忆后总额/次数/第 N 次即时重算');

  // 新建档案与删除
  const a = S.addArchive({ name: '测试档案', kind: '物品' });
  assert.equal(S.archives.length, 9);
  S.addMemory({ archive: a.id, what: '第一笔', amount: 10, when: new Date(S.today) });
  assert.equal(S.stats(a.id).total, 10);
  S.removeArchive(a.id);
  assert.equal(S.archives.length, 8);
  assert.equal(S.statsAll().count, 11, '删档案连带删它的记忆');
  ok('新建/删除档案，连带聚合与记忆');

  // 导出 → 清空 → 导入 往返
  const dump = JSON.parse(JSON.stringify(S.exportAll()));
  S.clearAll();
  assert.equal(S.archives.length, 0);
  assert.equal(S.statsAll().count, 0);
  const res = S.importAll(dump);
  assert.equal(res.ok, true);
  assert.equal(S.statsAll().count, 11);
  assert.equal(S.statsAll().total, 1463);
  assert.equal(S.getArchive('laowang').total, 74, '导入后聚合一致');
  ok('导出/清空/导入往返一致');

  // 坏备份被拒绝，且不破坏现有数据
  assert.equal(S.importAll({ app: 'other' }).ok, false);
  assert.equal(S.importAll({ app: 'paymory', archives: [{}], memories: [] }).ok, false);
  assert.equal(S.importAll(null).ok, false);
  assert.equal(S.statsAll().count, 11, '坏备份不改动现有数据');
  ok('坏备份被拒绝且不破坏数据');

  // 小票行由记忆归类
  const rows = S.breakdown('laowang');
  assert.ok(rows.length > 0 && rows.every((r) => Array.isArray(r) && r.length === 2));
  ok('小票行项目由记忆归类');

  // 错误上报：只允许 http(s)，拒绝本机与内网
  const R = PM.report;
  assert.equal(R.safeEndpoint('https://example.com/collect'), 'https://example.com/collect');
  assert.equal(R.safeEndpoint('http://example.com/collect'), 'http://example.com/collect');
  for (const bad of ['ftp://example.com', 'http://localhost:8377/x', 'http://127.0.0.1/x', 'http://10.0.0.5/x', 'http://192.168.1.2/x', 'http://172.16.0.9/x', 'http://169.254.169.254/x', 'http://[::1]/x', 'http://foo.local/x', 'javascript:alert(1)', 'not a url']) {
    assert.equal(R.safeEndpoint(bad), null, '应拒绝：' + bad);
  }
  ok('错误上报端点只允许 http(s)，拒绝本机/环回/私有/保留地址');
})();

console.log('\n7/7 checks passed');
finish(errors);
function finish(list) {
  if (list && list.length) { console.error('errors:', JSON.stringify(list)); process.exitCode = 1; } else console.log('errors: []');
}
