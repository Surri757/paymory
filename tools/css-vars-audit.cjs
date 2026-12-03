// CSS 变量审计：所有 var(--name) 引用都必须在 CSS / HTML / JS 里有定义。
// 用法: node tools/css-vars-audit.cjs
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '..');
const cssDir = path.join(ROOT, 'web', 'css');
const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css')).map((f) => path.join(cssDir, f));
const otherFiles = [path.join(ROOT, 'web', 'index.html'), ...fs.readdirSync(path.join(ROOT, 'web', 'js')).filter((f) => f.endsWith('.js')).map((f) => path.join(ROOT, 'web', 'js', f))];
const definitions = new Set();
const references = [];
for (const file of [...cssFiles, ...otherFiles]) {
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/(--[\w-]+)\s*:/g)) definitions.add(m[1]);
  for (const m of text.matchAll(/setProperty\(\s*['"](--[\w-]+)['"]/g)) definitions.add(m[1]);
  if (file.endsWith('.css')) {
    // 只要求"没有 fallback"的引用必须有定义；var(--x, 默认值) 本来就是可选变量
    for (const m of text.matchAll(/var\(\s*(--[\w-]+)\s*(,?)/g)) {
      if (!m[2]) references.push({ name: m[1], file: path.relative(ROOT, file) });
    }
  }
}
const missing = references.filter((r) => !definitions.has(r.name));
for (const r of missing) console.log('FAIL ' + r.file + ' 引用了未定义的 ' + r.name);
console.log((missing.length ? 'FAIL ' : 'PASS ') + references.length + ' 处变量引用，' + definitions.size + ' 个定义' + (missing.length ? '，' + missing.length + ' 处未定义' : ''));
process.exitCode = missing.length ? 1 : 0;
