// Paymory 总审计入口：一条命令知道这棵树是不是绿的
// 用法: node tools/audit-all.cjs           全部（最坏数据默认跑 worst+empty/390 的 18 状态）
//       node tools/audit-all.cjs --full-data  最坏数据跑四组×三宽度的 108 状态（数据/布局改动时用）
//       node tools/audit-all.cjs --fast    只跑静态与功能断言
//       node tools/audit-all.cjs --only=interaction,touch
// 产出: tools/out/audit-last.json / .md，逐工具完整日志在 tools/out/audit-logs/
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(__dirname, 'out');
const LOGS = path.join(OUT, 'audit-logs');
const REPORT = path.join(OUT, 'audit-last.json');
const args = process.argv.slice(2);
const fast = args.includes('--fast');
const fullData = args.includes('--full-data');
const onlyArg = args.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7).split(',').map((s) => s.trim()).filter(Boolean) : null;

const CHECKS = [
  { id: 'syntax', kind: 'builtin', group: 'static' },
  { id: 'css', kind: 'builtin', group: 'static' },
  { id: 'css-vars', file: 'css-vars-audit.cjs', group: 'static' },
  { id: 'contrast', file: 'contrast-audit.cjs', group: 'static' },
  { id: 'icons', file: 'icon-audit.cjs', group: 'static' },
  { id: 'store', file: 'store-test.cjs', group: 'static' },
  { id: 'font-coverage', file: 'font-coverage.cjs', group: 'static' },
  { id: 'thumbs', file: 'img-thumbs.cjs', group: 'static', args: ['--check'] },
  { id: 'whitespace', kind: 'builtin', group: 'static' },
  { id: 'grid', file: 'grid-audit.cjs', group: 'static', ratchet: true },
  { id: 'interaction', file: 'interaction-web.cjs', group: 'functional' },
  { id: 'touch', file: 'touch-mobile.cjs', group: 'functional' },
  { id: 'sanctuary', file: 'sanctuary-web.cjs', group: 'functional' },
  { id: 'atmosphere', file: 'atmosphere-web.cjs', group: 'functional', timeout: 180000 },
  { id: 'launch', file: 'launch-web.cjs', group: 'functional', timeout: 180000 },
  { id: 'overture', file: 'overture-web.cjs', group: 'functional', timeout: 180000 },
  { id: 'a11y', file: 'a11y-web.cjs', group: 'functional' },
  { id: 'break-ui', file: 'break-ui.cjs', group: 'full', timeout: 600000, args: fullData ? [] : ['--scenario=worst,empty', '--width=390'] },
  { id: 'webkit', file: 'webkit-web.cjs', group: 'full' },
  { id: 'shots-web', file: 'shots-web.cjs', group: 'full' },
  { id: 'shots-mobile', file: 'shots-mobile.cjs', group: 'full' },
  { id: 'poster', file: 'poster-test.cjs', group: 'full' },
  { id: 'motion', file: 'motion-web.cjs', group: 'full' },
  { id: 'motion-v2', file: 'motion-v2.cjs', group: 'full' },
  { id: 'review-web', file: 'review-web.cjs', group: 'full', timeout: 180000 },
  { id: 'review-motion', file: 'review-motion.cjs', group: 'full', timeout: 180000 },
  { id: 'sanctuary-motion', file: 'sanctuary-motion.cjs', group: 'full' },
  { id: 'fonts-reveal', file: 'fonts-reveal.cjs', group: 'full', timeout: 180000 },
  { id: 'perf', file: 'perf-web.cjs', group: 'full', timeout: 240000 },
  { id: 'pwa', file: 'pwa-web.cjs', group: 'full', timeout: 180000 },
];

function run(cmd, argv, timeout = 240000) {
  const t0 = Date.now();
  const r = spawnSync(cmd, argv, { cwd: ROOT, encoding: 'utf8', timeout, maxBuffer: 32 * 1024 * 1024 });
  return { code: r.status, signal: r.signal, error: r.error ? r.error.message : '', stdout: r.stdout || '', stderr: r.stderr || '', ms: Date.now() - t0 };
}

function parseOutput(text) {
  const lines = text.split(/\r?\n/);
  const passLines = lines.filter((l) => /^PASS\b/.test(l)).length;
  const failLines = lines.filter((l) => /^FAIL\b/.test(l)).length;
  const warnLines = lines.filter((l) => /^WARN\b/.test(l)).length;
  const skipLines = lines.filter((l) => /^SKIP\b/.test(l)).length;
  const summary = text.match(/(\d+)\s*\/\s*(\d+)\s+checks passed/);
  const errLine = [...lines].reverse().find((l) => /^errors:\s*/.test(l));
  let errors = [];
  if (errLine) {
    try { errors = JSON.parse(errLine.slice(errLine.indexOf(':') + 1).trim()); } catch { errors = [errLine]; }
  }
  const grid = text.match(/off-grid declarations:\s*(\d+)/);
  const worst = text.match(/Broken\s+(\d+)\s+Ugly\s+(\d+)\s+页面错误\s+(\d+)/);
  return {
    pass: summary ? Number(summary[1]) : passLines,
    total: summary ? Number(summary[2]) : passLines + failLines + warnLines + skipLines,
    fail: failLines + (summary ? Math.max(0, Number(summary[2]) - Number(summary[1])) : 0),
    warn: warnLines,
    skip: skipLines,
    broken: worst ? Number(worst[1]) : null,
    ugly: worst ? Number(worst[2]) : null,
    pageErrors: worst ? Number(worst[3]) : null,
    errors: Array.isArray(errors) ? errors : [String(errors)],
    grid: grid ? Number(grid[1]) : null,
  };
}

function builtin(check) {
  if (check.id === 'syntax') {
    const dirs = [path.join(ROOT, 'web', 'js'), __dirname];
    const files = dirs.flatMap((d) => fs.readdirSync(d).filter((f) => f.endsWith('.js') || f.endsWith('.cjs')).map((f) => path.join(d, f)));
    const bad = [];
    for (const f of files) {
      const r = run(process.execPath, ['--check', f], 20000);
      if (r.code !== 0) bad.push(path.relative(ROOT, f) + ': ' + (r.stderr || r.error).trim());
    }
    return { ...check, code: bad.length ? 1 : 0, ms: 0, stdout: bad.join('\n'), stderr: '', detail: bad.length ? bad.join('\n') : files.length + ' 个脚本语法通过', parsed: { pass: files.length - bad.length, total: files.length, fail: bad.length, errors: bad, grid: null } };
  }
  if (check.id === 'css') {
    const dir = path.join(ROOT, 'web', 'css');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.css'));
    const bad = [];
    for (const f of files) {
      const raw = fs.readFileSync(path.join(dir, f), 'utf8');
      // 去注释和字符串，避免 data URI / 引号里的括号干扰
      const s = raw.replace(/\/\*[\s\S]*?\*\//g, '').replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'/g, '""');
      const stack = [];
      let start = 0;
      for (let i = 0; i < s.length; i++) {
        const c = s[i];
        if (c === '{') {
          const selector = s.slice(start, i).trim();
          const nestedInRule = stack.some((x) => !x.at);
          if (nestedInRule && !selector.startsWith('@')) bad.push(f + ':' + (s.slice(0, i).split('\n').length) + ' 意外嵌套规则 ' + selector.slice(0, 60));
          stack.push({ at: selector.startsWith('@') });
          start = i + 1;
        } else if (c === '}') {
          if (!stack.length) bad.push(f + ':' + (s.slice(0, i).split('\n').length) + ' 多余的 }');
          else stack.pop();
          start = i + 1;
        } else if (c === ';') start = i + 1;
      }
      if (stack.length) bad.push(f + ' 有 ' + stack.length + ' 个未闭合的 {');
    }
    return { ...check, code: bad.length ? 1 : 0, ms: 0, stdout: bad.join('\n'), stderr: '', detail: bad.length ? bad.join('\n') : files.length + ' 个样式表结构正常', parsed: { pass: files.length - bad.length, total: files.length, fail: bad.length, errors: bad, grid: null } };
  }
  const r = run('git', ['diff', '--check'], 20000);
  return { ...check, ...r, detail: r.code === 0 ? '无空白错误' : (r.stdout + r.stderr).trim(), parsed: { pass: r.code === 0 ? 1 : 0, total: 1, fail: r.code === 0 ? 0 : 1, errors: r.code === 0 ? [] : [(r.stdout + r.stderr).trim()], grid: null } };
}

(async () => {
  fs.mkdirSync(LOGS, { recursive: true });
  const mode = only ? 'only' : fast ? 'fast' : 'full';
  const previous = mode !== 'only' && fs.existsSync(REPORT) ? JSON.parse(fs.readFileSync(REPORT, 'utf8')) : null;
  const reportBase = mode === 'full' ? 'audit-last' : 'audit-' + mode + (only ? '-' + only.join('-') : '');
  const reportJson = path.join(OUT, reportBase + '.json');
  const reportMd = path.join(OUT, reportBase + '.md');
  const selected = CHECKS.filter((c) => {
    if (only) return only.includes(c.id);
    return fast ? c.group !== 'full' : true;
  });
  if (!selected.length) { console.error('没有选中的检查：' + (onlyArg || '')); process.exit(1); }

  const startedAt = new Date().toISOString();
  const results = [];
  for (const check of selected) {
    process.stdout.write('RUN  ' + check.id + ' … ');
    const r = check.kind === 'builtin' ? builtin(check) : run(process.execPath, [path.join(__dirname, check.file), ...(check.args || [])], check.timeout || 240000);
    const parsed = r.parsed || parseOutput(r.stdout + '\n' + r.stderr);
    let code = r.code === 0 && parsed.fail === 0 && parsed.errors.length === 0 && !(parsed.broken > 0) && !(parsed.pageErrors > 0) ? 0 : 1;
    let note = parsed.broken !== null && parsed.broken !== undefined
      ? `Broken ${parsed.broken} · Ugly ${parsed.ugly} · 页面错误 ${parsed.pageErrors}${parsed.total ? `（${parsed.total} 状态）` : ''}`
      : parsed.total ? `${parsed.pass}/${parsed.total} 断言${parsed.warn ? `（${parsed.warn} 警告）` : ''}${parsed.skip ? `（${parsed.skip} 跳过）` : ''}` : '';
    if (check.ratchet && parsed.grid !== null) {
      const base = previous && previous.grid !== null ? previous.grid : parsed.grid;
      if (parsed.grid > base) { code = 1; note += `；网格回退 ${base} → ${parsed.grid}`; }
      else note += `；网格 ${parsed.grid}（上限 ${base}）`;
    }
    if (r.error) note += '；' + r.error;
    const result = { id: check.id, file: check.file || null, ok: code === 0, ms: r.ms, code: r.code, ...parsed, note };
    results.push(result);
    fs.writeFileSync(path.join(LOGS, check.id + '.log'), (r.stdout || '') + (r.stderr || ''));
    console.log((result.ok ? 'PASS' : 'FAIL') + '  ' + String(r.ms) + 'ms  ' + note);
  }

  const gridResult = results.find((r) => r.id === 'grid');
  const ok = results.every((r) => r.ok);
  // 只有完整审计通过时才推进网格基线；--fast / --only 不覆盖完整报告，也不推进基线
  const gridBaseline = mode === 'full' && gridResult && gridResult.ok ? gridResult.grid : (previous && previous.grid !== null ? previous.grid : gridResult ? gridResult.grid : null);
  const report = { startedAt, finishedAt: new Date().toISOString(), mode, dataMode: fullData ? 'full' : 'smoke', ok, grid: gridBaseline, results };
  fs.writeFileSync(reportJson, JSON.stringify(report, null, 2));
  const md = [
    '# Paymory 审计 · ' + startedAt.slice(0, 16).replace('T', ' ') ,
    '',
    '模式：' + report.mode + '　数据：' + report.dataMode + '　结果：' + (ok ? '全绿' : '有失败') + (gridResult ? '　网格：' + gridResult.grid : ''),
    '',
    '| 检查 | 结果 | 耗时 | 证据 |',
    '|---|---|---:|---|',
    ...results.map((r) => `| ${r.id} | ${r.ok ? '通过' : '**失败**'} | ${(r.ms / 1000).toFixed(1)}s | ${r.note.replaceAll('|', '/')} |`),
    '',
  ].join('\n');
  fs.writeFileSync(reportMd, md);
  console.log('\n' + (ok ? 'Audit: 全绿' : 'Audit: 有失败') + `（${results.filter((r) => r.ok).length}/${results.length}）`);
  console.log('报告：' + path.relative(ROOT, reportMd));
  process.exitCode = ok ? 0 : 1;
})().catch((e) => { console.error('FAILED:', e.stack || e.message); process.exit(1); });
