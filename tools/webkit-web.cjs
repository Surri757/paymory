// iPhone 引擎冒烟：Playwright WebKit，不是真机，不冒充 Safari 验收。
// 只使用跨引擎 API（不碰 CDP）；覆盖四主标签、三处净土、记忆卡、sheet、reduced-motion，以及一组可步进的转场。
// 用法: node tools/webkit-web.cjs
const L = require('./lib.cjs');
const fs = require('node:fs');
const path = require('node:path');

const URL = 'http://127.0.0.1:8377/web/index.html';
const OUT = path.join(__dirname, 'out', 'webkit');

(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const s = await L.open(URL, { width: 390, height: 844, mobile: true, scale: 2, engine: 'webkit' });
  const { page, browser } = s;
  const results = [];
  const check = (name, pass, detail = '') => {
    results.push({ name, pass: !!pass, detail });
    console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail ? ' · ' + detail : ''));
  };
  const shot = async (name) => { await page.screenshot({ path: path.join(OUT, name + '.png') }); };
  const ready = async () => {
    await page.waitForFunction(() => document.documentElement.classList.contains('is-ready'), null, { timeout: 10000 });
    await page.waitForTimeout(500);
  };
  // 截图必须等活页面稳定：hidden 刚变 false 时 sheet 还在屏幕外，记忆卡还在转场中
  const settle = async () => {
    await page.waitForFunction(() => !PM.motion.isTransitioning(), null, { timeout: 8000 });
    await page.waitForTimeout(300);
  };
  const tab = async (name, sel) => {
    await page.locator('[data-tab="' + name + '"]').first().click();
    await page.waitForSelector(sel, { state: 'visible', timeout: 6000 });
    await settle();
  };

  try {
    await ready();
    check('WebKit 内核启动', true, await browser.version());
    const support = await page.evaluate(() => ({
      viewTransition: typeof document.startViewTransition,
      viewTransitionOldNew: CSS.supports('selector(::view-transition-old(page))'),
      viewTransitionTypes: CSS.supports('selector(:active-view-transition-type(*))'),
      viewTransitionClass: CSS.supports('view-transition-class', 'x'),
      allowDiscrete: CSS.supports('transition-behavior', 'allow-discrete'),
      scrollTimeline: CSS.supports('animation-timeline', 'scroll()'),
      scrollend: 'onscrollend' in window,
      textWrapBalance: CSS.supports('text-wrap', 'balance'),
      vibrate: 'vibrate' in navigator,
      standalone: navigator.standalone === true,
      devicePixelRatio,
    }));
    console.log('SUPPORT ' + JSON.stringify(support));

    check('本子首页渲染', await page.locator('.page--home').count() === 1);
    await shot('01-home');
    await tab('archives', '.album');
    check('档案夹渲染', await page.locator('.album').count() === 1);
    await shot('02-archives');
    await tab('review', '.page--night');
    check('回望页渲染', await page.locator('.page--night').count() === 1);
    await page.waitForFunction(() => {
      const first = document.querySelector('.page--night .rv-s, .page--night .rv-a');
      return first && first.classList.contains('in') && Number(getComputedStyle(first).opacity) > .95;
    }, null, { timeout: 6000 });
    check('回望第一屏可见', true);
    await shot('03-review');
    await tab('me', '.bookplate');
    check('扉页渲染', await page.locator('.bookplate').count() === 1);
    await shot('04-me');

    await tab('home', '.page--home');
    await page.locator('.card.note[data-id]').first().click();
    await page.waitForSelector('#mcard:not([hidden]) .mcard__note', { state: 'visible', timeout: 6000 });
    await settle();
    check('记忆卡可打开', true);
    await shot('05-memory-card');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#mcard[hidden]', { state: 'attached', timeout: 6000 });
    check('记忆卡可收回', true);

    await page.locator('[data-compose]').click();
    await page.waitForSelector('#screen.is-sheet #sheet:not([hidden])', { state: 'visible', timeout: 6000 });
    await page.waitForTimeout(650);
    check('贴一张可打开', true);
    await shot('06-sheet');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#screen:not(.is-sheet)', { state: 'attached', timeout: 6000 });
    check('贴一张可关闭', true);

    await tab('me', '.bookplate');
    await page.locator('#app [data-world-go="youth"]').click();
    await page.waitForSelector('[data-world-page="youth"]', { state: 'visible', timeout: 6000 });
    await settle();
    check('课后天台渲染', true);
    await shot('07-world-youth');
    await page.locator('[data-world-page="youth"] [data-world-go="worker"]').click();
    await page.waitForSelector('[data-world-page="worker"]', { state: 'visible', timeout: 6000 });
    await settle();
    check('交班以后渲染', true);
    await shot('08-world-worker');
    await page.locator('[data-world-page="worker"] [data-world-go="office"]').click();
    await page.waitForSelector('[data-world-page="office"]', { state: 'visible', timeout: 6000 });
    await settle();
    check('城市书房渲染', true);
    await shot('09-world-office');
    await page.locator('[data-world-page="office"] [data-world-back]').click();
    await page.waitForSelector('.page--home', { state: 'visible', timeout: 6000 });
    check('从净土返回本子', true);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.reload({ waitUntil: 'load' });
    await ready();
    await tab('review', '.page--night');
    check('减少动态效果路径可用', true);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    await tab('home', '.page--home');

    // 最后一组：WebKit 能产生可步进的动画，但 Playwright 的 WebKit 截图捕不到转场伪元素。
    // 所以这里只验“动画存在 + 最终到达”，不拿这些帧判断转场视觉；视觉验收留真机。
    const stepper = await L.installStepper(page);
    let animationCount = 0;
    try {
      animationCount = await stepper.vt(async () => { await page.locator('.flash').first().click(); });
      const clip = await L.rect(page.locator('.screen'));
      const frames = await stepper.snap([0, 120, 240, 350, 500], { clip });
      await L.sheet(frames, path.join(OUT, '10-push-frames-not-visual-evidence.png'), { cols: 5, cellW: 220, clipped: true, max: 5 });
      await stepper.release();
      await settle();
      const finalPage = await page.locator('#app .page').getAttribute('class');
      check('View Transition 产生可步进动画', animationCount > 0, animationCount + ' 条动画');
      check('转场最终到达档案页', /page--detail/.test(finalPage || ''), finalPage || '');
    } catch (e) {
      check('View Transition 产生可步进动画', false, e.message);
    }

    check('运行无脚本或控制台错误', s.errors.length === 0, s.errors.join('\n'));
    fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ engine: await browser.version(), support, results, errors: s.errors }, null, 2));
  } finally {
    await browser.close();
    L.finish(s.errors);
  }
  process.exitCode = results.some((r) => !r.pass) ? 1 : 0;
})().catch((e) => { console.error('FAILED:', e.message); process.exit(1); });
