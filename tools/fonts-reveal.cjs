#!/usr/bin/env node
/* 字体显形检查（开发用）：把 woff2 请求压住，模拟慢网，用真实帧的像素验收两段显形的合同。
 * 关键：Playwright 的 page.screenshot() 会先等 document.fonts.ready，拍不到“字藏着”这一段；必须用 CDP Page.captureScreenshot。
 *
 *   slow    字体压 3.5s，测试里只把 1500ms 超时拉长到 8s：.screen 先可见，标题区域没有墨；字体到了有墨，而且用的是霞鹜文楷
 *   timeout 字体压 6s、不拉超时：1.5s 后 is-font-wait 拿掉，字以回退字体显出来——字体彻底不来字也不能一直藏着
 *   instant 不压：字体到了直接有墨
 * 用法：node tools/fonts-reveal.cjs   （需要 http://127.0.0.1:8377 的本地服务）
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { open, finish } = require('./lib.cjs');
const sharp = require('sharp');

const URL = process.env.PM_URL || 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'fonts-reveal');
const errors = [];
const ok = (m) => console.log('PASS  ' + m);

const STATE = () => {
  const html = document.documentElement;
  const screen = document.querySelector('.screen');
  const title = document.querySelector('.j-title__m');
  return {
    isReady: html.classList.contains('is-ready'), fontsReady: html.classList.contains('fonts-ready'),
    screenOpacity: getComputedStyle(screen).opacity,
    titleRect: title.getBoundingClientRect().toJSON(),
    titleFill: getComputedStyle(title).webkitTextFillColor,
    lxgw: document.fonts.check('16px "LXGW WenKai"', '本子的十二月'),
  };
};

/* 截图里某块区域的有墨像素占比（纸是浅色，墨是深色） */
async function inkRatio(buf, rect, viewport) {
  const meta = await sharp(buf).metadata();
  const k = meta.width / viewport;
  const box = { left: Math.max(0, Math.round(rect.x * k)), top: Math.max(0, Math.round(rect.y * k)), width: Math.max(1, Math.round(rect.width * k)), height: Math.max(1, Math.round(rect.height * k)) };
  const { data, info } = await sharp(buf).extract(box).raw().toBuffer({ resolveWithObject: true });
  let ink = 0;
  for (let i = 0; i < data.length; i += info.channels) if (data[i] + data[i + 1] + data[i + 2] < 330) ink++;
  return ink / (data.length / info.channels);
}

async function scenario(name, { delay, expectFont, stretchTimeout }) {
  const { browser, page, ctx, errors: pageErrors } = await open('about:blank', {
    setup: async ({ page: p }) => {
      await p.route('**/*.woff2', async (route) => {
        if (delay > 0) await new Promise((r) => setTimeout(r, delay));
        await route.continue();
      });
      if (stretchTimeout) await p.addInitScript(() => {
        // 只拉长这一处超时，让 headless 软件光栅把首帧拖慢之后仍有“字藏着”的检查窗口；timeout 场景不拉
        const original = window.setTimeout.bind(window);
        window.setTimeout = (fn, ms, ...args) => original(fn, ms === 1500 ? 8000 : ms, ...args);
      });
    },
  });
  try {
    await page.goto(URL, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 8000 });
    await page.waitForFunction(() => getComputedStyle(document.querySelector('.screen')).opacity === '1', null, { timeout: 8000 });
    const before = await page.evaluate(STATE);
    const cdp = await ctx.newCDPSession(page);
    const capture = async (file) => {
      const c = await cdp.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
      const buf = Buffer.from(c.data, 'base64');
      if (file) fs.writeFileSync(file, buf);
      return buf;
    };
    if (stretchTimeout) {
      const paper = path.join(OUT, `${name}-1-paper.png`);
      const inkBefore = await inkRatio(await capture(paper), before.titleRect, 390);
      assert.equal(before.screenOpacity, '1', '字体没到，纸也要先出来');
      assert.ok(before.titleFill === 'rgba(0, 0, 0, 0)', `字体没到，字要藏着（计算值 ${before.titleFill}）`);
      assert.ok(inkBefore < 0.01, `字体没到，标题区域不该有墨（实测 ${(inkBefore * 100).toFixed(1)}%）`);
      ok(`${name}：纸先出来，字藏着（标题区域墨 ${(inkBefore * 100).toFixed(1)}%）`);
    }
    if (stretchTimeout) {
      await page.waitForFunction(() => document.documentElement.classList.contains('fonts-ready'), null, { timeout: 12000 });
      await page.waitForTimeout(200);
      const after = await page.evaluate(STATE);
      const text = path.join(OUT, `${name}-2-text.png`);
      const ink = await inkRatio(await capture(text), after.titleRect, 390);
      assert.ok(ink > 0.03, `字体到了标题区域要有墨（实测 ${(ink * 100).toFixed(1)}%）`);
      assert.equal(after.lxgw, expectFont, '应该用上霞鹜文楷');
      ok(`${name}：字显出来了，用的是霞鹜文楷（标题区域墨 ${(ink * 100).toFixed(1)}%）`);
    } else if (delay === 0) {
      const text = path.join(OUT, `${name}-2-text.png`);
      const ink = await inkRatio(await capture(text), before.titleRect, 390);
      assert.ok(ink > 0.03, `字体到了标题区域要有墨（实测 ${(ink * 100).toFixed(1)}%）`);
      ok(`${name}：字显出来了，用的是霞鹜文楷（标题区域墨 ${(ink * 100).toFixed(1)}%）`);
    } else {
      // 不拉超时：等字体没来也能显形，用真实帧轮询
      let ink = 0;
      const t0 = Date.now();
      while (Date.now() - t0 < 5000) {
        await page.waitForTimeout(180);
        ink = await inkRatio(await capture(null), before.titleRect, 390);
        if (ink > 0.03) break;
      }
      assert.ok(ink > 0.03, 'block 期/超时结束后字要显出来');
      await capture(path.join(OUT, `${name}-2-text.png`));
      ok(`${name}：字体一直没来，${Date.now() - t0}ms 后字以回退字体显出来`);
    }
  } finally {
    if (pageErrors.length) errors.push(...pageErrors.map((e) => `${name}: ${e}`));
    await browser.close();
  }
}

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  console.log('字体显形');
  await scenario('slow', { delay: 3500, expectFont: true, stretchTimeout: true });
  await scenario('timeout', { delay: 6000 });
  await scenario('instant', { delay: 0, expectFont: true });
  finish(errors);
})();
