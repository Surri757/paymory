// 颜色令牌对比度审计：正文/状态文字在纸、卡纸、牛皮纸、墨夜上必须 ≥ 4.5:1。
// 用法: node tools/contrast-audit.cjs
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const tokens = fs.readFileSync(path.join(ROOT, 'web', 'css', 'tokens.css'), 'utf8');
const base = fs.readFileSync(path.join(ROOT, 'web', 'css', 'base.css'), 'utf8');
const parse = (css) => {
  const out = {};
  for (const m of css.matchAll(/(--[\w-]+)\s*:\s*(#[0-9a-fA-F]{3,8})\s*;/g)) out[m[1]] = m[2];
  return out;
};
const day = parse(tokens);
const kraftBlock = (base.match(/\.screen\[data-paper="kraft"\]\s*\{([^}]+)\}/) || [,''])[1];
const kraft = { ...day, ...parse(kraftBlock) };
const resolve = (v, vars) => {
  const m = String(v).match(/^var\((--[\w-]+)\)$/);
  return m ? resolve(vars[m[1]], vars) : v;
};
const lum = (hex) => {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const a = h.match(/../g).map((x) => parseInt(x, 16) / 255).map((v) => v <= .04045 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4));
  return .2126 * a[0] + .7152 * a[1] + .0722 * a[2];
};
const ratio = (a, b, vars) => {
  const x = lum(resolve(a, vars)), y = lum(resolve(b, vars));
  return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
};
const pairs = [];
for (const fg of ['--ink', '--ink-2', '--ink-3', '--red']) {
  pairs.push([fg, '--paper', '日间/纸', day], [fg, '--card', '日间/卡纸', day]);
}
for (const fg of ['--ink', '--ink-2', '--ink-3', '--red', '--red-ink']) {
  pairs.push([fg, '--paper', '牛皮纸', kraft], [fg, '--card', '牛皮纸/卡纸', kraft]);
}
for (const fg of ['--cream', '--cream-2', '--cream-3', '--gold']) pairs.push([fg, '--night', '墨夜', day]);
pairs.push(['--on-red', '--red', '朱砂按钮', day]);
let failed = 0;
for (const [fg, bg, label, vars] of pairs) {
  if (!vars[fg]) { console.log('FAIL 缺少令牌 ' + fg + '（' + label + '）'); failed++; continue; }
  if (!vars[bg]) { console.log('FAIL 缺少令牌 ' + bg + '（' + label + '）'); failed++; continue; }
  const r = ratio(vars[fg], vars[bg], vars);
  const ok = r >= 4.5;
  if (!ok) failed++;
  console.log((ok ? 'PASS ' : 'FAIL ') + label + ' ' + r.toFixed(2) + ':1  ' + vars[fg] + ' on ' + vars[bg]);
}
console.log('SUMMARY ' + (failed ? 'FAIL ' : 'PASS ') + pairs.length + ' 组对比度' + (failed ? '，' + failed + ' 组未达 4.5:1' : ''));
process.exitCode = failed ? 1 : 0;
