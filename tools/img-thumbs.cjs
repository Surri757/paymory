#!/usr/bin/env node
/* 生成 web/img/thumb/ 下的缩略图（开发用，不参与站点运行）
 *
 * 源图是 720×540 或 665×540 的 4:3 照片。界面里真正大的只有便签里的拍立得和档案封面，那些继续用原图；
 * 圆头像（24–44px）、小拍立得（104–180px）、闪回的小背照和桌面摆件照（125–240px）改用这里的档位：
 *   96 / 192 / 320  方形裁切（头像、贴纸册、小拍立得）
 *   240 / 480      4:3（闪回小背照、桌面摆件照）
 * 模板里通过 ui.js 的 thumb()/img() 引用；原图不动。world-*.jpg 是净土的大场景图，不切。
 * manifest.json 记录源图 SHA-256 与每个档位的尺寸/字节；--check 会抓“源图换了但缩略图没重生成”。
 *
 * 用法：NODE_PATH="$(npm root -g)" node tools/img-thumbs.cjs      （需要全局 sharp：npm i -g sharp）
 *       node tools/img-thumbs.cjs --check                             只核对完整性与新鲜度，缺了/过期就非零退出
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'web', 'img');
const OUT = path.join(SRC, 'thumb');
const MANIFEST = path.join(OUT, 'manifest.json');
const SIZES = [96, 192, 240, 320, 480];
const square = (w) => w === 96 || w === 192 || w === 320;
const target = (name, w) => path.join(OUT, `${name}-${w}.jpg`);
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const sources = fs.readdirSync(SRC).filter((f) => /\.jpg$/i.test(f) && !/^world-/.test(f)).sort();

if (process.argv.includes('--check')) {
  let failed = false;
  if (!fs.existsSync(MANIFEST)) { console.error('FAIL  缺少 thumb/manifest.json，请先运行 node tools/img-thumbs.cjs'); process.exit(1); }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST, 'utf8'));
  for (const f of sources) {
    const name = f.replace(/\.jpg$/i, '');
    const entry = manifest.sources[f];
    const src = fs.readFileSync(path.join(SRC, f));
    if (!entry || entry.sha256 !== sha(src)) { console.error(`FAIL  ${f} 源图已变，缩略图过期`); failed = true; continue; }
    for (const w of SIZES) {
      const p = target(name, w);
      const want = entry.thumbs[String(w)];
      if (!fs.existsSync(p)) { console.error(`FAIL  缺少 ${name}-${w}.jpg`); failed = true; continue; }
      const stat = fs.statSync(p);
      if (!want || stat.size !== want.bytes) { console.error(`FAIL  ${name}-${w}.jpg 尺寸/字节与清单不符`); failed = true; }
    }
  }
  if (failed) process.exit(1);
  console.log(`PASS  缩略图齐全且新鲜：${sources.length} 张原图 × ${SIZES.length} 档`);
  process.exit(0);
}

let sharp;
try { sharp = require('sharp'); } catch (e) {
  console.error('找不到 sharp。全局装一次：npm i -g sharp，再用 NODE_PATH="$(npm root -g)" 运行。');
  process.exit(1);
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const manifest = { version: 1, tiers: SIZES, sources: {} };
  for (const f of sources) {
    const name = f.replace(/\.jpg$/i, '');
    const src = path.join(SRC, f);
    const srcBuf = fs.readFileSync(src);
    const entry = { sha256: sha(srcBuf), bytes: srcBuf.length, thumbs: {} };
    const parts = [];
    for (const w of SIZES) {
      const h = square(w) ? w : Math.round(w * 0.75);
      const out = target(name, w);
      await sharp(src).rotate().resize(w, h, { fit: 'cover', position: 'centre' }).jpeg({ quality: 80, mozjpeg: true }).toFile(out);
      const size = fs.statSync(out).size;
      entry.thumbs[String(w)] = { bytes: size, width: w, height: h };
      parts.push(`${w}${square(w) ? '²' : '×' + h}:${(size / 1024).toFixed(1)}kB`);
    }
    manifest.sources[f] = entry;
    console.log(`${f.padEnd(16)} 原图 ${(srcBuf.length / 1024).toFixed(1)}kB → ${parts.join('  ')}`);
  }
  fs.writeFileSync(MANIFEST, JSON.stringify(manifest, null, 2) + '\n');
  const all = fs.readdirSync(OUT).filter((f) => f.endsWith('.jpg'));
  const total = all.reduce((s, f) => s + fs.statSync(path.join(OUT, f)).size, 0);
  console.log(`\n${all.length} 个文件，共 ${(total / 1024).toFixed(0)} kB，在 ${path.relative(ROOT, OUT)}/；清单 ${path.relative(ROOT, MANIFEST)}`);
})();
