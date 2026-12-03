/* Paymory · 从用户入口验证新增交互。运行：node tools/interaction-web.cjs */
const L = require('./lib.cjs');
const { open } = L;
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const OUT = path.join(__dirname, 'out');

(async () => {
  fs.mkdirSync(path.join(OUT, 'web'), { recursive: true });
  const { browser, page, errors } = await open('http://127.0.0.1:8377/web/index.html', { width: 1440, height: 1000, mobile: false, scale: 1 });
  const results = [];
  const ok = (name) => { results.push(name); console.log('PASS', name); };
  const wait = (ms = 650) => page.waitForTimeout(ms);
  const tab = async (name) => { await page.locator(`.brand__index [data-stage-tab="${name}"]`).click(); await wait(name === 'review' ? 1150 : 650); };
  const drag = async (selector, dx, dy) => {
    const box = await page.locator(selector).boundingBox();
    assert.ok(box, `${selector} has a box`);
    const x = box.x + box.width / 2, y = box.y + box.height / 2;
    await page.mouse.move(x, y); await page.mouse.down();
    await page.mouse.move(x + dx, y + dy, { steps: 10 }); await page.mouse.up();
    await wait(700);
  };

  try {
    await page.waitForSelector('html.is-ready', { timeout: 45000 });
    await wait(1000);
    await page.screenshot({ path: path.join(OUT, 'web', 'stage-v2.png') });
    assert.equal(await page.locator('.brand__index button').count(), 5);
    assert.equal(await page.locator('.reel__it').count(), 9);
    ok('桌面章节导航与首页档案胶卷就绪');

    await page.locator('[data-filter="laowang"]').click(); await wait();
    assert.equal(await page.locator('.card.note[data-id]').count(), 2);
    assert.equal(await page.locator('.flash').count(), 0);
    assert.equal(await page.locator('[data-filter="laowang"]').getAttribute('aria-pressed'), 'true');
    await page.locator('[data-filter="all"]').first().click(); await wait();
    assert.ok(await page.locator('.flash').count());
    ok('档案筛选切换内容与空态恢复');

    await page.locator('.pp[data-paper="kraft"]').click(); await wait(350);
    assert.equal(await page.locator('#screen').getAttribute('data-paper'), 'kraft');
    await page.locator('.pp[data-paper="dot"]').click(); await wait(350);
    ok('三种纸色可切换');

    await tab('archives');
    await page.locator('[data-album-view="list"]').click(); await wait();
    assert.equal(await page.locator('.album--list').count(), 1);
    await page.locator('[data-album-view="board"]').click(); await wait();
    assert.equal(await page.locator('.album--list').count(), 0);
    ok('贴纸册与名录视图互切');

    await page.locator('.astick').first().click(); await wait(1450);
    assert.equal(await page.locator('.cover h1').textContent(), '旺财');
    await drag('[data-archive-cover]', -120, 0);
    assert.equal(await page.locator('.cover h1').textContent(), '老王麻辣烫');
    await page.locator('[data-archive-step="1"]').click(); await wait();
    assert.equal(await page.locator('.cover h1').textContent(), '那把吉他');
    ok('封面滑动与按钮都能连续翻档案');

    await tab('review');
    assert.equal(await page.locator('#screen').getAttribute('data-mood'), 'night');
    assert.equal(await page.locator('#scrollProgress').isVisible(), true);
    // 明确滚到章节顶：只 scrollIntoViewIfNeeded 可能让它停在视口底部，44% 阈值仍属于上一章
    await page.locator('.dots100').evaluate((el) => el.closest('.rv-s').scrollIntoView({ block: 'start' })); await wait(500);
    assert.equal(await page.locator('#progressName').textContent(), '去向');
    await page.locator('.dl[data-id="wangcai"]').click(); await wait();
    assert.equal(await page.locator('.dl[data-id="wangcai"]').getAttribute('aria-pressed'), 'true');
    assert.equal(await page.locator('.dots100').evaluate((el) => el.classList.contains('has-focus')), true);
    const dotFilters = await page.evaluate(() => [getComputedStyle(document.querySelector('.dot[data-id="wangcai"]')).filter, getComputedStyle(document.querySelector('.dot[data-id="barber"]')).filter]);
    assert.notEqual(dotFilters[0], dotFilters[1], '图例高亮必须真的改变墨点 filter');
    await page.locator('.dl[data-id="wangcai"]').click(); await wait();
    await page.locator('.lines__r[data-id="wangcai"]').click(); await wait();
    assert.equal(await page.locator('.cover h1').textContent(), '旺财');
    assert.equal(await page.locator('.back').textContent(), '回望');
    await page.locator('[data-back]').click(); await wait();
    assert.equal(await page.locator('.page--night').count(), 1);
    await page.locator('[data-who="wangcai"]').click(); await wait(900);
    assert.equal(await page.locator('.rv-a__n').textContent(), '旺财');
    assert.equal(await page.locator('#progressTotal').textContent(), '08');
    ok('墨夜章节进度、图例高亮与档案往返');

    await tab('home');
    await page.locator('.card.note[data-id]').first().click(); await wait(700);
    const firstId = await page.locator('.mcard__note').getAttribute('data-id');
    await page.locator('[data-memory-step="1"]').click(); await wait();
    const secondId = await page.locator('.mcard__note').getAttribute('data-id');
    assert.notEqual(firstId, secondId);
    await page.keyboard.press('ArrowLeft'); await wait();
    assert.equal(await page.locator('.mcard__note').getAttribute('data-id'), firstId);
    await drag('.mcard__note', -120, 0);
    assert.equal(await page.locator('.mcard__note').getAttribute('data-id'), secondId);
    await page.keyboard.press('Escape'); await wait();
    assert.equal(await page.locator('#mcard').isVisible(), false);
    ok('记忆卡按钮、方向键与左右滑动切换');

    await page.keyboard.press('n'); await wait(450);
    assert.equal(await page.locator('#screen').evaluate((el) => el.classList.contains('is-sheet')), true);
    await page.locator('[data-amt="23"]').click();
    assert.equal(await page.locator('#fAmt').inputValue(), '23');
    await page.locator('[data-zero]').click();
    assert.equal(await page.locator('#fAmt').inputValue(), '0');
    await page.locator('#fWhat').fill('操场散步');
    await page.locator('[data-save]').click(); await wait();
    assert.equal(await page.locator('#screen').evaluate((el) => el.classList.contains('is-sheet')), false);
    assert.equal(await page.locator('.note__what').first().textContent(), '操场散步');
    ok('键盘贴一张、快捷金额、零元记忆与保存');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await tab('review');
    assert.equal(await page.locator('.page--night').count(), 1);
    ok('减少动态效果路径可用');

    assert.deepEqual(errors, []);
    ok('全流程无页面脚本错误');
    fs.writeFileSync(path.join(OUT, 'interaction-results.json'), JSON.stringify({ results, errors }, null, 2));
  } catch (e) {
    fs.writeFileSync(path.join(OUT, 'interaction-results.json'), JSON.stringify({ results, errors, failure: e.stack }, null, 2));
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    L.finish(errors);
  }
})();
