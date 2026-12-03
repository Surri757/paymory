#!/usr/bin/env node
/* 字体重切分验收（开发用）：应用文本必须全部落在关键片的 unicode-range 里，
 * 关键片文件必须存在，且其余分片的 range 不能再包含这些字（否则浏览器会把两片都拉下来）。
 * 用法：node tools/font-coverage.cjs */
const assert = require('assert');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const CSS = path.join(ROOT, 'web/fonts/lxgw/lxgwwenkai-regular.css');
const TEXT = ['web/index.html', 'web/privacy.html', 'web/terms.html', 'web/manifest.webmanifest',
  'web/js/data.js', 'web/js/ui.js', 'web/js/sanctuary.js', 'web/js/launch.js'];
const ok = (m) => console.log('PASS  ' + m);

const parse = (t) => {
  const out = new Set();
  t.split(',').forEach((p) => {
    p = p.trim().toUpperCase().replace('U+', '');
    if (!p) return;
    if (p.includes('-')) { const [a, b] = p.split('-'); for (let c = parseInt(a, 16); c <= parseInt(b, 16); c++) out.add(c); } else out.add(parseInt(p, 16));
  });
  return out;
};

const css = fs.readFileSync(CSS, 'utf8');
const blocks = [...css.matchAll(/@font-face\s*\{([\s\S]*?)\}/g)].map((m) => m[1]);
assert.ok(blocks.length > 1, 'CSS 里应有关键片与其余分片');
const first = blocks[0];
assert.match(first, /files-v2\/lxgwwenkai-regular-critical\.woff2/, '第一块必须是关键片');
const critFile = path.join(ROOT, 'web/fonts/lxgw/files-v2/lxgwwenkai-regular-critical.woff2');
assert.ok(fs.existsSync(critFile), '关键片文件要存在');
const critRange = parse((first.match(/unicode-range:\s*([^;}]+)/) || [])[1] || '');

const need = new Set();
TEXT.forEach((f) => { for (const ch of fs.readFileSync(path.join(ROOT, f), 'utf8')) need.add(ch.codePointAt(0)); });
const missing = [...need].filter((c) => c > 0x7f && !critRange.has(c));
assert.equal(missing.length, 0, '应用文本里有字不在关键片：' + missing.slice(0, 20).map((c) => String.fromCodePoint(c)).join(''));
ok(`应用文本 ${need.size} 个字符全部落在关键片（${(fs.statSync(critFile).size / 1024).toFixed(1)} kB）`);

let overlap = 0;
blocks.slice(1).forEach((b) => {
  const r = parse((b.match(/unicode-range:\s*([^;}]+)/) || [])[1] || '');
  for (const c of critRange) if (r.has(c)) { overlap++; break; }
});
assert.equal(overlap, 0, '其余分片的 range 不该再包含关键片的字');
ok('其余分片已从 unicode-range 去掉关键片的字（不会重复下载）');

console.log('\n2/2 checks passed');
console.log('errors: []');
