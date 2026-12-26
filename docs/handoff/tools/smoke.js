// 先运行 node build.js，再运行 node docs/handoff/tools/smoke.js [关卡前缀，以逗号分隔] [截图文件夹]
// 默认快速检查桌面和手机。加 --full 后按正常速度用鼠标或触屏点「运行测试」，五种尺寸都要在两秒内看到三星。
// --wrong 同样按正常速度跑完每个预设错误解。--size=phone553 可单独检查一个尺寸。
'use strict';
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium, devices } = require('playwright');
const { sizes } = require('../../../tests/fixtures/stage-sizes.js');
const args = process.argv.slice(2);
const wrong = args.includes('--wrong'), full = wrong || args.includes('--full');
const sizeTag = (args.find(s => s.startsWith('--size=')) || '').slice(7);
if (sizeTag && (!full || !sizes.some(s => s.tag === sizeTag))) {
  throw new Error('请配合 --full 或 --wrong 选择尺寸 ' + sizes.map(s => s.tag).join('、'));
}
const [prefix = '', shots] = args.filter(s => !s.startsWith('--'));
const only = prefix.split(',').map(s => s.trim()).filter(Boolean);
const file = process.env.SPICE_DIST || path.join(__dirname, '../../../dist/SPICE-MVP.html');
const url = pathToFileURL(file).href + '?unlockall=1&nostory=1' + (full ? '' : '&fast=1');

async function clickAndTime(page, touch) {
  await page.evaluate(() => {
    window.runStart = null;
    document.querySelector('[data-testid=run]').addEventListener('click', e => {
      window.runStart = e.timeStamp;
    }, { once: true, capture: true });
  });
  const run = page.getByTestId('run');
  if (touch) await run.tap();
  else await run.click();
  await page.waitForFunction(() => {
    if (window.runStart === null) return false;
    const fail = document.querySelector('[data-testid=fail-message]');
    const card = document.querySelector('[data-testid=result-pass] .res-card');
    if (card) {
      const stars = [...card.querySelectorAll('.res-stars svg.lit')];
      // 透明度先到 1，星星还会再缩回原来的大小。等三颗星全部停稳。
      if (getComputedStyle(card).opacity < 0.999 || !stars.length ||
          stars.some(s => getComputedStyle(s).opacity < 0.999 || s.getAnimations().some(a => a.playState === 'running'))) return false;
    } else if (!fail || fail.hidden || SPICE.UI.debug.state().running ||
               fail.getAnimations().some(a => a.playState === 'running')) return false;
    window.elapsed = performance.now() - window.runStart;
    return true;
  });
  return page.evaluate(() => {
    const d = SPICE.UI.debug.state(), card = document.querySelector('[data-testid=result-pass] .res-card');
    if (!card) {
      const fail = document.querySelector('[data-testid=fail-message]'), r = fail.getBoundingClientRect();
      const close = fail.querySelector('[data-testid=fail-close]').getBoundingClientRect();
      const hit = document.elementFromPoint(close.left + close.width / 2, close.top + close.height / 2);
      if (!r.width || !r.height || r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1 ||
          !hit?.closest('[data-testid=fail-close]') || !fail.innerText.trim()) return { problem: '错误卡越界、空白或无法关闭' };
      return { id: d.level, failed: d.lastResult?.passed === false, ms: window.elapsed };
    }
    const r = card.getBoundingClientRect();
    if (r.top < -1 || r.left < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth + 1 ||
        card.scrollWidth > card.clientWidth + 2) return { problem: '结算卡越界' };
    const lit = card.querySelectorAll('.res-stars svg.lit').length;
    return { id: d.level, stars: d.lastResult?.passed && d.lastResult.stars === lit ? lit : 0, ms: window.elapsed };
  });
}

async function check(browser, size) {
  const { tag, w, h, touch } = size;
  const context = await browser.newContext(full || !touch
    ? { viewport: { width: w, height: h }, isMobile: !!touch, hasTouch: !!touch, deviceScaleFactor: 1 }
    : devices['iPhone 13']);
  try {
    const page = await context.newPage(), errors = [], bad = [];
    page.setDefaultTimeout(5000);
    page.on('pageerror', err => errors.push(String(err)));
    page.on('request', req => { if (!/^(file|data|blob):/.test(req.url())) errors.push('外部请求 ' + req.url().slice(0, 100)); });
    await page.goto(url);
    await page.getByTestId('title-screen').waitFor();
    const levels = (await page.evaluate(() => SPICE.LEVELS.map(l => ({ id: l.id, count: l.wrong.length }))))
      .filter(l => !only.length || only.some(p => l.id.startsWith(p)));
    if (!levels.length) throw new Error('没有符合条件的关卡 ' + prefix);
    const cases = levels.flatMap(({ id, count }) => wrong
      ? Array.from({ length: count }, (_, index) => ({ id, index })) : [{ id, index: -1 }]);
    if (!cases.length) throw new Error('没有可运行的测试');
    let slowest = 0, slowId = '';
    for (const { id, index } of cases) {
      const key = index < 0 ? id : id + '-wrong-' + (index + 1);
      try {
        await page.evaluate(({ id, index }) => {
          const d = SPICE.UI.debug, level = SPICE.LEVELS.find(l => l.id === id);
          d.closeOverlays();
          d.gotoLevel(id, { tutorial: false });
          const stage = SPICE.Stage.is(level);
          const example = index < 0 ? level.solution : stage ? level.wrong[index].work : level.wrong[index].circuit;
          d.setCircuit(stage ? SPICE.Stage.circuitOf(example) : example);
        }, { id, index });
        if (shots) {
          await page.waitForTimeout(300);
          await page.screenshot({ path: path.join(shots, key + '-' + tag + '.png') });
        }
        const result = full ? await clickAndTime(page, touch) : await page.evaluate(async () => {
          const d = SPICE.UI.debug, r = await d.run();
          return { id: d.state().level, stars: r && r.passed && r.stars };
        });
        if (result.ms > slowest) { slowest = result.ms; slowId = key; }
        if (result.id !== id || (wrong ? !result.failed : result.stars !== 3) || result.ms > 2000) bad.push(key + ' ' + JSON.stringify(result));
        if (full && shots) await page.screenshot({ path: path.join(shots, key + '-' + tag + '-result.png') });
      } catch (err) { bad.push(key + ' ' + err.message.slice(0, 160)); }
    }
    console.log(tag, levels.length + ' 关', wrong ? cases.length + ' 个错误解' : '', full ? '最慢 ' + Math.ceil(slowest) + ' 毫秒（' + slowId + '）' : '',
      bad.length + ' 项异常', errors.length + ' 个页面错误');
    if (bad.length || errors.length) {
      console.error([...bad, ...errors.slice(0, 4)].join('\n'));
      process.exitCode = 1;
    }
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch();
  try {
    // 计时检查逐台进行，避免不同页面抢占绘制时间。
    if (full) for (const size of sizes.filter(s => !sizeTag || s.tag === sizeTag)) await check(browser, size);
    else await Promise.all(sizes.filter(s => ['desktop', 'phone'].includes(s.tag)).map(s => check(browser, s)));
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
