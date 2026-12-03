// 图标审计：PM.ui.icon 必须逐字匹配 Lucide 1.85.0，不能混回自绘 SVG。
// 用法: node tools/icon-audit.cjs
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(ROOT, 'web', 'js', 'ui.js'), 'utf8');
const fixture = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'lucide-icons.json'), 'utf8'));
const license = fs.readFileSync(path.join(ROOT, 'web', 'js', 'LUCIDE-LICENSE.txt'), 'utf8');
const match = source.match(/const IC = (\{[\s\S]*?\n  \});/);
if (!match) { console.log('FAIL 找不到 IC 映射'); process.exit(1); }
const actual = new Function('return (' + match[1] + ')')();
const expected = fixture.icons;
const errors = [];
const keys = [...new Set([...Object.keys(actual), ...Object.keys(expected)])].sort();
for (const key of keys) {
  if (!actual[key]) errors.push('缺少图标 ' + key);
  else if (!expected[key]) errors.push('多出非 Lucide 图标 ' + key);
  else if (actual[key] !== expected[key].svg) errors.push(key + ' 与 Lucide ' + expected[key].lucide + ' 不一致');
}
if (!source.includes('lucide-static ' + fixture.version)) errors.push('ui.js 未注明 Lucide 版本');
if (!license.includes('ISC License') || !license.includes('The MIT License')) errors.push('许可证不完整');
const wrapper = source.match(/const icon = \(n, cls\) => `([^`]+)`/);
if (!wrapper) errors.push('找不到 icon() 包装器');
else {
  for (const attr of ['viewBox="0 0 24 24"', 'stroke="currentColor"', 'stroke-linecap="round"', 'stroke-linejoin="round"']) {
    if (!wrapper[1].includes(attr)) errors.push('icon() 缺少 ' + attr);
  }
  const widths = [...source.matchAll(/stroke-width="([\d.]+)"/g)].map((m) => m[1]);
  if (new Set(widths).size > 1) errors.push('stroke-width 不统一: ' + [...new Set(widths)].join(', '));
}
for (const e of errors) console.log('FAIL ' + e);
console.log((errors.length ? 'FAIL ' : 'PASS ') + keys.length + ' 个图标' + (errors.length ? '' : '，全部匹配 Lucide ' + fixture.version));
process.exitCode = errors.length ? 1 : 0;
