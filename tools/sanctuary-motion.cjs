// Paymory 三处净土：确定性逐帧验收（只使用步进器，不用连拍判断转场）
const fs = require('fs');
const path = require('path');
const { open, installStepper, sheet, shot, center, finish } = require('./lib.cjs');
const OUT = path.join(__dirname, 'out', 'sanctuary-motion');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const { browser, page, errors } = await open('http://127.0.0.1:8377/web/index.html', { width: 390, height: 844, mobile: true, scale: 1 });
  const results = [];
  const check = (name, pass, detail = '') => { results.push({ name, pass, detail }); console.log((pass ? 'PASS ' : 'FAIL ') + name + detail); };
  try {
    await page.waitForSelector('html.is-ready');
    await page.locator('.world-gate [data-world-go="youth"]').click();
    await page.waitForTimeout(900);
    const stepper = await installStepper(page);

    async function transition(name, world, steps, entrance) {
      await page.locator('#app').evaluate((el) => { el.scrollTop = 0; });
      const count = await stepper.vt(() => page.locator('.world-switch [data-world-go="' + world + '"]').click());
      check(name + ' 转场动画存在', count > 0, ' · ' + count + ' animations');
      const layers = await page.evaluate(() => (window.__anims || []).map((x) => x.a.effect && x.a.effect.pseudoElement).filter(Boolean));
      check(name + ' 同一场景窗连续显影', layers.some((x) => x.includes('old(world-scene)')) && layers.some((x) => x.includes('new(world-scene)')), ' · ' + layers.filter((x) => x.includes('world-scene')).join(','));
      check(name + ' 不再使用整页模糊', await page.locator('html').getAttribute('data-vt') === 'world');
      const frames = await stepper.snap(steps);
      await page.evaluate(() => window.__release());
      await stepper.afterVt();
      const entered = await stepper.snap(entrance, { t0: 1000 });
      await sheet(frames.concat(entered), path.join(OUT, name + '.png'), { cols: 6, cellW: 210, max: 12, clipped: true, viewport: { width: 390, height: 844 } });
      check(name + ' 到达 ' + world, await page.locator('[data-world-page="' + world + '"]').count() === 1);
      await stepper.release();
    }

    await transition('01-youth-worker', 'worker', [0, 90, 180, 260, 350], [0, 120, 240, 420, 560]);
    await transition('02-worker-office', 'office', [0, 120, 240, 360, 500], [0, 120, 240, 420, 560]);
    await transition('03-office-youth', 'youth', [0, 120, 240, 360, 500], [0, 120, 240, 420, 560]);

    const hold = page.locator('[data-hold-memory]');
    await hold.scrollIntoViewIfNeeded();
    const pt = await center(hold);
    await page.mouse.move(pt.x, pt.y);
    await page.mouse.down();
    await page.evaluate(() => window.__freeze());
    const frames = await stepper.snap([0, 160, 320, 480, 650]);
    // 暂停态拨到精确终点不会自动进入 finished；回到 600ms 再放开，让最后 50ms 自然走完
    await page.evaluate(() => window.__step(600));
    await page.evaluate(() => window.__release());
    await page.waitForTimeout(150);
    check('按住 650ms 展开批注', await page.locator('[data-recall-story]').isVisible());
    await page.mouse.up();
    frames.push({ t: 1, data: (await page.screenshot({ type: 'jpeg', quality: 88 })).toString('base64') });
    await sheet(frames, path.join(OUT, '04-hold.png'), { cols: 6, cellW: 210, max: 6, clipped: true, viewport: { width: 390, height: 844 } });
    await shot(page, path.join(OUT, 'hold-final.png'));
    await page.mouse.up();
    await page.waitForTimeout(550);
    if (await page.locator('#mcard').isVisible()) { await page.keyboard.press('Escape'); await page.waitForTimeout(600); }

    const openCount = await stepper.vt(() => page.locator('[data-world-open]').dispatchEvent('click'));
    check('物件展开记忆卡有转场', openCount > 0, ' · ' + openCount);
    const openLayers = await page.evaluate(() => (window.__anims || []).map((x) => x.a.effect && x.a.effect.pseudoElement).filter(Boolean));
    check('物件与记忆卡使用同一 mcard', openLayers.some((x) => x.includes('old(mcard)')) && openLayers.some((x) => x.includes('new(mcard)')));
    const opening = await stepper.snap([0, 90, 180, 260, 350, 440]);
    await sheet(opening, path.join(OUT, '05-object-card.png'), { cols: 6, cellW: 210, clipped: true, viewport: { width: 390, height: 844 } });
    await page.evaluate(() => window.__release());
    await stepper.afterVt();
    await stepper.release();
    check('记忆卡展开完成', await page.locator('#mcard').isVisible());

    const closeCount = await stepper.vt(() => page.keyboard.press('Escape'));
    check('记忆卡收回到物件有转场', closeCount > 0, ' · ' + closeCount);
    const closing = await stepper.snap([0, 90, 180, 260, 350, 440]);
    await sheet(closing, path.join(OUT, '06-card-return.png'), { cols: 6, cellW: 210, clipped: true, viewport: { width: 390, height: 844 } });
    await page.evaluate(() => window.__release());
    await stepper.afterVt();
    await stepper.release();
    check('收回后物件重新可见', await page.locator('.world-recall__picture').evaluate((el) => getComputedStyle(el).visibility !== 'hidden'));
    check('逐帧验收无脚本错误', errors.length === 0, errors.join('\n'));
  } catch (error) {
    check('逐帧脚本执行', false, error.stack || String(error));
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  finish(errors);
  process.exitCode = results.some((r) => !r.pass) || errors.length ? 1 : 0;
})();
