// 冒烟检查：把每一关的参考解装进页面，按「运行测试」，桌面和手机各一遍，看是不是都三星。
// 用法：node build.js && NODE_PATH=$(npm root -g) node docs/handoff/tools/smoke.js [关卡 id 前缀，逗号分隔] [截图文件夹]
'use strict';
const path = require('path'), { chromium, devices } = require('playwright');
const PAGE = 'file://' + path.join(__dirname, '../../../dist/SPICE-MVP.html') + '?unlock=all&fast=1';
const only = (process.argv[2] || '').split(',').filter(Boolean), shots = process.argv[3];
(async () => {
  const browser = await chromium.launch();
  let failed = false;
  await Promise.all([['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', devices['iPhone 13']]].map(async ([name, opt]) => {
    const page = await (await browser.newContext(opt)).newPage(), errs = [], bad = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(PAGE);
    const ids = (await page.evaluate(() => SPICE.LEVELS.map((l) => l.id))).filter((id) => !only.length || only.some((p) => id.startsWith(p)));
    for (const id of ids) {
      await page.evaluate((x) => SPICE.UI.debug.gotoLevel(x), id);
      const load = () => page.evaluate((x) => { const l = SPICE.LEVELS.find((q) => q.id === x); SPICE.UI.debug.setCircuit(l.mode === 'stage' ? SPICE.Stage.circuitOf(l.solution) : l.solution); }, id);
      await load();
      if (shots) { await page.waitForTimeout(300); await page.screenshot({ path: path.join(shots, id + '-' + name + '.png') }); }
      const stars = await page.evaluate(async () => { const r = await SPICE.UI.debug.run(); return r && r.stars; });
      if (stars !== 3) bad.push(id + ':' + stars);
    }
    if (bad.length || errs.length) failed = true;
    console.log(name, ids.length, '关；不是三星的：', bad.join(' ') || '无', '；页面错误：', errs.slice(0, 4).join(' | ') || '无');
  }));
  await browser.close();
  process.exitCode = failed ? 1 : 0;
})();
