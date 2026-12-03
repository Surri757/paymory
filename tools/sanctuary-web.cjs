// Paymory 三处净土第二版：生活内容、原生横滑、物件记忆、歇息与保存验收
const fs = require('fs');
const path = require('path');
const { open, grid, center, finish } = require('./lib.cjs');
const URL = 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'sanctuary');
fs.mkdirSync(OUT, { recursive: true });

(async () => {
  const results = [];
  const shots = [];
  const check = (name, pass, detail = '') => {
    results.push({ name, pass: !!pass, detail });
    console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + detail : ''));
  };
  const { browser, page, errors } = await open(URL, { width: 390, height: 844, mobile: true, scale: 1 });
  const shot = async (name) => {
    const file = path.join(OUT, name + '.png');
    await page.screenshot({ path: file });
    shots.push(file);
  };
  const settle = () => page.waitForTimeout(850);
  const home = async () => { await page.locator('#tabbar [data-tab="home"]').click(); await settle(); };
  const enter = async (world) => {
    await page.locator('.world-gate [data-world-go="' + world + '"]').click();
    await settle();
    await page.locator('#app').evaluate((el) => { el.scrollTop = 0; });
  };
  const fmt = (n) => String(Math.floor(n / 60)).padStart(2, '0') + ':' + String(n % 60).padStart(2, '0');

  try {
    await page.waitForSelector('html.is-ready');
    check('首页三处净土入口', await page.locator('.world-gate [data-world-go]').count() === 3);
    await page.locator('.world-gate').scrollIntoViewIfNeeded();
    await shot('00-home-gate');
    await page.evaluate(() => {
      window.__audio = [];
      const AC = window.AudioContext;
      if (AC) window.AudioContext = class extends AC { constructor(...args) { super(...args); window.__audio.push(this); } };
    });

    const expected = {
      youth: { title: '下课了', pick: 'chord', memory: 'm10', prompt: '同桌分了我一只耳机' },
      worker: { title: '先吃口热的', pick: 'run', memory: 'm5', prompt: '今晚这碗面很热乎' },
      office: { title: '电脑合上了', pick: 'show', memory: 'm8', prompt: '今晚没有打开电脑' },
    };

    for (const world of ['youth', 'worker', 'office']) {
      await enter(world);
      const root = page.locator('[data-world-page="' + world + '"]');
      check(world + ' 专属路由', await root.count() === 1);
      check(world + ' 生活化标题', (await root.locator('h1').innerText()).includes(expected[world].title));
      check(world + ' 场景图已加载', await root.locator('.world-hero__scene img').evaluate((img) => img.complete && img.naturalWidth > 0));
      check(world + ' 无横向页面溢出', await page.locator('#app').evaluate((el) => el.scrollWidth <= el.clientWidth + 1));
      check(world + ' 场景窗口有共享元素名', await root.locator('.world-hero__scene').evaluate((el) => getComputedStyle(el).viewTransitionName === 'world-scene'));
      const sceneBox = await root.locator('.world-hero__scene').boundingBox();
      check(world + ' 场景窗使用同一尺寸', Math.abs(sceneBox.height - 424) < 1);
      const photoBox = await root.locator('[data-recall-img]').boundingBox();
      check(world + ' 回忆照片保持统一 4:3', Math.abs(photoBox.width / photoBox.height - 4 / 3) < .02, JSON.stringify(photoBox));
      check(world + ' 歇息区使用同一暖纸色', await root.locator('.world-rest').evaluate((el) => getComputedStyle(el).backgroundColor === 'rgb(236, 228, 211)'));
      check(world + ' 旧展板口号已移除', !(await root.innerText()).includes('喜欢过的，都算数') && !(await root.innerText()).includes('辛苦换来的生活'));
      await shot(world + '-01-top');

      if (world === 'youth') {
        const reel = root.locator('.world-picks--youth');
        check('天台使用原生横向吸附', await reel.evaluate((el) => getComputedStyle(el).scrollSnapType.includes('x') && el.scrollWidth > el.clientWidth));
        await reel.evaluate((el) => { el.scrollLeft = el.scrollWidth; });
        await page.waitForTimeout(400);
        check('横滑照片同步记忆内容', await root.locator('[data-hold-memory]').getAttribute('data-memory-id') === 'm5');
        const topAfterReel = await page.locator('#app').evaluate((el) => el.scrollTop);
        check('横滑不主动滚动正文', topAfterReel === 0, 'scrollTop=' + topAfterReel);
      }
      if (world === 'office') {
        const lamp = root.locator('[data-world-light]');
        await lamp.click();
        check('书房台灯可以真实关闭', await lamp.getAttribute('aria-pressed') === 'false' && await root.evaluate((el) => el.classList.contains('is-lamp-off')));
        await lamp.click();
        check('书房台灯可以重新打开', await lamp.getAttribute('aria-pressed') === 'true');
      }

      await root.locator('[data-world-pick="' + expected[world].pick + '"]').click();
      check(world + ' 记忆选择同步', await root.locator('[data-hold-memory]').getAttribute('data-memory-id') === expected[world].memory);
      const hold = root.locator('[data-hold-memory]');
      await hold.scrollIntoViewIfNeeded();
      let pt = await center(hold);
      await page.mouse.move(pt.x, pt.y);
      await page.mouse.down();
      await page.mouse.move(pt.x + 24, pt.y + 8, { steps: 4 });
      await page.mouse.up();
      await page.waitForTimeout(720);
      check(world + ' 移动不误触长按', !(await root.locator('[data-recall-story]').isVisible()));

      await hold.focus();
      await page.keyboard.press('Enter');
      check(world + ' 键盘轻点展开记忆', await root.locator('[data-recall-story]').isVisible());
      await page.keyboard.press('Escape');
      check(world + ' 轻点只展开纸条不挡整页', !(await page.locator('#mcard').isVisible()));
      // 收起后重新生成页面状态不方便，直接换一张再换回来，验证独立长按路径
      const other = world === 'youth' ? 'show' : world === 'worker' ? 'food' : 'music';
      await root.locator('[data-world-pick="' + other + '"]').click();
      await root.locator('[data-world-pick="' + expected[world].pick + '"]').click();
      await hold.scrollIntoViewIfNeeded();
      await page.waitForTimeout(400);
      pt = await center(hold);
      await page.mouse.move(pt.x, pt.y);
      await page.mouse.down();
      await page.waitForTimeout(720);
      check(world + ' 按住展开物件背面', await root.locator('[data-recall-story]').isVisible());
      await page.mouse.up();
      await page.waitForTimeout(450);
      check(world + ' 长按后同一张照片长成记忆卡', await page.locator('#mcard').isVisible() && await page.locator('#mcard [data-id]').getAttribute('data-id') === expected[world].memory);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(450);
      check(world + ' 收回后原物件恢复', await root.locator('.world-recall__picture').evaluate((el) => getComputedStyle(el).visibility !== 'hidden'));
      await shot(world + '-02-recall');

      await root.locator('[data-rest-jump]').click();
      await page.waitForTimeout(1250);
      const total = Number(await root.locator('[data-rest]').getAttribute('data-total'));
      const afterStart = await root.locator('[data-rest-time]').innerText();
      check(world + ' 真实倒计时', afterStart !== fmt(total), afterStart);
      if (world === 'youth') check('风声由主动操作真实创建', await page.evaluate(() => window.__audio.length > 0 && window.__audio.some((ctx) => ctx.state === 'running')));
      await root.locator('[data-rest-toggle]').click();
      const paused = await root.locator('[data-rest-time]').innerText();
      await page.waitForTimeout(1100);
      check(world + ' 暂停保持稳定', paused === await root.locator('[data-rest-time]').innerText(), paused);
      if (world === 'youth') check('暂停同时关闭风声', await page.evaluate(() => window.__audio.every((ctx) => ctx.state === 'closed')));
      await root.locator('[data-rest-toggle]').click();
      await page.waitForTimeout(450);
      await root.locator('[data-rest-stop]').click();
      check(world + ' 提前结束有出口', await root.locator('[data-rest-after]').isVisible());
      check(world + ' 收尾文案符合当前世界', !(await root.locator('[data-rest-after-text]').innerText()).includes('风声') || world === 'youth');
      await shot(world + '-03-rest');

      const input = root.locator('[data-world-note]');
      await input.fill('');
      await root.locator('[data-world-save]').click();
      check(world + ' 空文本可恢复', await root.locator('[data-write-error]').isVisible() && await input.getAttribute('aria-invalid') === 'true');
      await root.locator('.world-write [data-world-prompt]').first().click();
      check(world + ' 人群化提示填入', await input.inputValue() === expected[world].prompt);
      await root.locator('[data-world-save]').click();
      check(world + ' 保存后显示结果', await root.locator('[data-world-saved]').isVisible());
      const newest = await page.evaluate(() => { const m = PM.store.list()[0]; return { what: m.what, amount: m.amount, id: m.id }; });
      check(world + ' 新记忆进入现有数据', newest.what === expected[world].prompt && newest.amount === 0, newest.id);
      await page.waitForTimeout(600);
      await shot(world + '-04-write');
      await root.locator('[data-world-open-new]').click();
      await page.waitForTimeout(400);
      check(world + ' 打开刚保存的记忆', (await page.locator('#mcard').innerText()).includes(expected[world].prompt));
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);

      const smallControls = await root.locator('button').evaluateAll((buttons) => buttons.filter((b) => {
        const r = b.getBoundingClientRect();
        return r.width > 0 && r.height > 0 && (r.height < 43.5 || r.width < 43.5);
      }).map((b) => ({ text: b.textContent.trim().slice(0, 20), w: b.getBoundingClientRect().width, h: b.getBoundingClientRect().height })));
      check(world + ' 触控目标不小于 44px', smallControls.length === 0, JSON.stringify(smallControls));

      if (world === 'youth') {
        await root.locator('[data-rest]').evaluate((el) => { el.dataset.total = '1'; });
        await root.locator('[data-rest-jump]').click();
        await page.waitForTimeout(1350);
        check('歇息自然结束到 00:00', await root.locator('[data-rest-time]').innerText() === '00:00' && await root.locator('[data-rest-after]').isVisible());
      }
      if (world === 'worker') {
        await root.locator('[data-rest-jump]').click();
        await home();
        await enter('worker');
        check('离开页面清理并重置计时', await page.locator('[data-world-page="worker"] [data-rest-time]').innerText() === '01:30');
      }
      if (world === 'office') {
        await root.locator('[data-world-review]').click();
        await settle();
        check('城市书房进入六幕回望', await page.locator('.page--night .rv-cover').count() === 1);
      }
      await home();
    }

    await enter('worker');
    await page.locator('.world-switch [data-world-go="office"]').click();
    await settle();
    check('打工页可直接切换白领页且不再昼夜跳壳', await page.locator('[data-world-page="office"]').count() === 1 && await page.locator('#screen').getAttribute('data-mood') === 'day');
    await page.locator('.world-switch [data-world-go="youth"]').click();
    await settle();
    check('白领页可直接切换学生页', await page.locator('[data-world-page="youth"]').count() === 1 && await page.locator('#screen').getAttribute('data-mood') === 'day');
    check('三个世界没有共用同一份模板', await page.locator('.world-picks--youth').count() === 1 && await page.locator('.world--office .world-picks--office').count() === 0);

    // 真实触摸事件：横滑轨道、纵向滚正文、长按打开、快速连续换世界
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    const reel = page.locator('.world-picks--youth');
    await reel.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    const beforeSwipe = await page.locator('[data-hold-memory]').getAttribute('data-memory-id');
    const beforeSwipeTop = await page.locator('#app').evaluate((el) => el.scrollTop);
    const rb = await reel.boundingBox();
    const ry = rb.y + Math.min(88, rb.height / 2);
    await touch('touchStart', 320, ry);
    for (const x of [280, 240, 200, 160, 120, 80]) { await touch('touchMove', x, ry); await page.waitForTimeout(28); }
    await touch('touchEnd', 80, ry);
    await page.waitForTimeout(800);
    check('真实手指横滑更换记忆', await page.locator('[data-hold-memory]').getAttribute('data-memory-id') !== beforeSwipe);
    check('真实手指横滑不带动正文', await page.locator('#app').evaluate((el) => el.scrollTop) === beforeSwipeTop);

    const touchRoot = page.locator('[data-world-page="youth"]');
    await touchRoot.locator('[data-world-pick="listen"]').click();
    let touchHold = touchRoot.locator('[data-hold-memory]');
    await touchHold.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    let hp = await center(touchHold);
    const beforeVertical = await page.locator('#app').evaluate((el) => el.scrollTop);
    await touch('touchStart', hp.x, hp.y);
    for (const dy of [12, 28, 48, 68, 88]) { await touch('touchMove', hp.x, hp.y - dy); await page.waitForTimeout(24); }
    await touch('touchEnd', hp.x, hp.y - 88);
    await page.waitForTimeout(720);
    check('照片上竖滑不误触长按', !(await touchRoot.locator('[data-recall-story]').isVisible()));
    check('照片上竖滑仍然滚动正文', await page.locator('#app').evaluate((el) => el.scrollTop) > beforeVertical);

    await touchRoot.locator('[data-world-pick="show"]').click();
    await touchHold.scrollIntoViewIfNeeded();
    await page.waitForTimeout(400);
    hp = await center(touchHold);
    await touch('touchStart', hp.x, hp.y);
    await page.waitForTimeout(720);
    await touch('touchEnd', hp.x, hp.y);
    await page.waitForTimeout(500);
    check('真实手指按住后长成记忆卡', await page.locator('#mcard').isVisible() && await page.locator('#mcard [data-id]').getAttribute('data-id') === 'm8');
    await page.keyboard.press('Escape');
    await page.waitForTimeout(450);
    await page.locator('.world-switch [data-world-go="office"]').dispatchEvent('click');
    await page.waitForTimeout(30);
    await page.locator('.world-switch [data-world-go="youth"]').dispatchEvent('click');
    await settle();
    check('快速连续切世界停在最后选择', await page.locator('[data-world-page="youth"]').count() === 1);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.locator('[data-world-pick="listen"]').click();
    await page.locator('[data-world-pick="show"]').click();
    await page.locator('[data-hold-memory]').click();
    check('减少动态时轻点仍可回忆', await page.locator('[data-recall-story]').isVisible() && !(await page.locator('#mcard').isVisible()));
    check('运行无脚本或控制台错误', errors.length === 0, errors.join('\n'));
  } catch (error) {
    check('验收脚本执行', false, error.stack || String(error));
  } finally {
    await browser.close();
  }

  if (shots.length) await grid(shots, path.join(OUT, 'grid.jpg'), { cols: 3, cellW: 300 });
  const topFiles = ['youth', 'worker', 'office'].map((w) => path.join(OUT, w + '-01-top.png')).filter((f) => fs.existsSync(f));
  if (topFiles.length === 3) await grid(topFiles, path.join(OUT, 'overview.jpg'), { cols: 3, cellW: 390 });
  const detailFiles = ['youth', 'worker', 'office'].flatMap((w) => ['02-recall', '03-rest'].map((s) => path.join(OUT, w + '-' + s + '.png'))).filter((f) => fs.existsSync(f));
  if (detailFiles.length === 6) await grid(detailFiles, path.join(OUT, 'details.jpg'), { cols: 3, cellW: 300 });

  const desktopShots = [];
  const desk = await open(URL, { width: 1440, height: 900, mobile: false, scale: 1 });
  try {
    await desk.page.waitForSelector('html.is-ready');
    await desk.page.locator('.brand__index [data-world-go="youth"]').click();
    await desk.page.waitForTimeout(850);
    for (const world of ['youth', 'worker', 'office']) {
      if (world !== 'youth') {
        await desk.page.locator('.world-switch [data-world-go="' + world + '"]').click();
        await desk.page.waitForTimeout(850);
      }
      const file = path.join(OUT, 'desktop-' + world + '.png');
      await desk.page.screenshot({ path: file });
      desktopShots.push(file);
      check('桌面展台 ' + world, await desk.page.locator('[data-world-page="' + world + '"]').count() === 1);
    }
    check('桌面运行无脚本或控制台错误', desk.errors.length === 0, desk.errors.join('\n'));
  } catch (error) {
    check('桌面验收脚本执行', false, error.stack || String(error));
  } finally {
    await desk.browser.close();
  }
  if (desktopShots.length) await grid(desktopShots, path.join(OUT, 'desktop-grid.jpg'), { cols: 3, cellW: 520 });

  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, errors }, null, 2));
  const failed = results.filter((r) => !r.pass);
  console.log('\n' + (results.length - failed.length) + '/' + results.length + ' checks passed');
  finish(errors);
  process.exitCode = failed.length || errors.length ? 1 : 0;
})();
