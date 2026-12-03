#!/usr/bin/env node
/* 从 web/img/icon.svg 确定性栅格化 PWA 图标（开发用，不参与站点运行）。
 * 192 / 512 给 Chromium 安装，180 / 167 / 152 给 iOS touch icon，512 同时用作 maskable（图案本身在安全圆内）。
 * 用法：NODE_PATH="$(npm root -g)" node tools/pwa-icons.cjs   （需要全局 sharp）
 */
const fs = require('fs');
const path = require('path');
const sharp = require('sharp');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'web', 'img', 'icon.svg');
const OUT = path.join(ROOT, 'web', 'img');
const sizes = [152, 167, 180, 192, 512];

(async () => {
  for (const size of sizes) {
    const file = path.join(OUT, `icon-${size}.png`);
    await sharp(SRC, { density: 384 }).resize(size, size, { fit: 'contain' }).png({ compressionLevel: 9 }).toFile(file);
    console.log(`icon-${size}.png  ${(fs.statSync(file).size / 1024).toFixed(1)}kB`);
  }
  await fs.promises.copyFile(path.join(OUT, 'icon-512.png'), path.join(OUT, 'icon-maskable-512.png'));
  console.log('icon-maskable-512.png  复制自 512（图案在 maskable 安全圆内）');
})();
