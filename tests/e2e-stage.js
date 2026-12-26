// The frame of the levels that are not a board of parts (CONTRACT §15), with a toy stage registered in the page: a row of
// lamps that all have to be on. node tests/e2e-stage.js [folder for screenshots]
'use strict';
const path = require('path');
const { chromium, devices } = require('playwright');
const PAGE = 'file://' + path.join(__dirname, '..', 'dist', 'SPICE-MVP.html') + '?unlock=all';
const SHOTS = process.argv[2];
let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL ' + m); } };

function toy() {
  const S = window.SPICE;
  S.Stage.engine('toy', {
    empty: (l) => l.start.slice(),
    judge: (l, w) => { const n = w.filter(Boolean).length, p = n === w.length; return { passed: p, stars: p ? 3 : 0, message: p ? '' : '还有灯没亮。', metrics: { size: n, speed: 1 }, rows: w.map(x => ({ ok: !!x })) }; },
    text: (l, w) => w.map((x, i) => 'LAMP ' + i + ' = ' + (x ? 1 : 0)).join('\n'),
    parse: (l, t) => ({ work: t.split('\n').map(x => +x.trim().slice(-1)), errors: /[^\s=A-Z\d]/.test(t) ? [{ line: 1, message: '看不懂' }] : [] }),
    stars: () => [{ label: '灯数', limit: 3 }, { label: '拍数', limit: 2 }],
    reached: (l, w, name) => name === 'first' && !!w[0],
  });
  S.Stage.view('toy', {
    mount(host, l, api) {
      const el = document.createElement('div'); el.style.cssText = 'display:flex;gap:8px;padding:20px'; host.append(el);
      const draw = (w) => { el.replaceChildren(...w.map((x, i) => { const b = document.createElement('button'); b.className = 'btn lamp'; b.textContent = x ? '亮' : '灭'; b.onclick = () => { const n = api.get(); n[i] = n[i] ? 0 : 1; api.set(n); }; return b; })); };
      return { update: draw, play: () => { window.__played = (window.__played || 0) + 1; return Promise.resolve(); }, target: (n) => el.children[+n].getBoundingClientRect(), destroy() { window.__gone = true; } };
    },
    sheet(host) { return { update: (w, r) => { host.textContent = r ? '判过了' : '灯 ' + w.join(''); } }; },
  });
  const lv = S._lv.level({ id: 'toy-1', tier: 'vhdl', num: 9, title: '三盏灯', goal: '三盏灯全亮。', brief: '', client: '', fact: '', mode: 'stage', stage: 'toy', start: [0, 0, 0], solution: [1, 1, 1],
    hints: ['一', '二', '三'], tutorial: [{ text: '点第一盏灯。', target: '0', until: 'work:first' }, { text: '点「运行测试」。', target: 'run', until: 'ran' }] });
  S.LEVELS.push(lv); S.MAIN_LEVELS.push(lv);
}

(async () => {
  const browser = await chromium.launch();
  for (const [name, opt] of [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', devices['iPhone 13']]]) {
    const ctx = await browser.newContext({ locale: 'zh-CN', ...opt }), page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (/error|warning/.test(m.type())) errs.push(m.text()); });
    await page.goto(PAGE); await page.evaluate(toy);
    await page.evaluate(() => SPICE.UI.debug.gotoLevel('toy-1', { tutorial: true }));
    const lamp = (i) => page.locator('.lamp').nth(i), txt = () => page.locator('[data-testid=netlist-input]').inputValue();
    check(await lamp(0).isVisible(), name + ': the stage stands');
    check((await txt()) === 'LAMP 0 = 0\nLAMP 1 = 0\nLAMP 2 = 0', name + ': the live text');
    check(await page.locator('[data-testid=tutorial]').isVisible(), name + ': the guide');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'stage-' + name + '.png') });
    await lamp(0).click(); await page.waitForTimeout(700);
    check((await page.evaluate(() => SPICE.UI.debug.state().tutorial.index)) === 1, name + ': work:<name> takes the guide on');
    check(/0 = 1/.test(await txt()), name + ': the text follows');
    await page.locator('[data-testid=undo]').click(); check((await lamp(0).textContent()) === '灭', name + ': undo');
    await page.locator('[data-testid=redo]').click(); check((await lamp(0).textContent()) === '亮', name + ': redo');
    await page.locator('[data-testid=run]').click(); await page.waitForTimeout(1500);
    check(/还有灯没亮/.test(await page.locator('[data-testid=fail-message]').textContent()), name + ': the message of a run that fails');
    await page.locator('[data-testid=clear]').click(); check((await lamp(0).textContent()) === '灭', name + ': 清空');
    if (name === 'desktop') { await page.locator('[data-testid=netlist-input]').fill('LAMP 0 = 1\nLAMP 1 = 1\nLAMP 2 = 1'); await page.waitForTimeout(700); check((await lamp(2).textContent()) === '亮', name + ': typed text reaches the stage'); }
    else for (let i = 0; i < 3; i++) await lamp(i).click();
    await page.locator('[data-testid=run]').click(); await page.waitForTimeout(2300);
    check(await page.locator('[data-testid=result-pass]').isVisible(), name + ': the result card');
    check(await page.locator('.res-tbl tbody tr').count() === 2 && /灯数/.test(await page.locator('.res-tbl').textContent()), name + ': its two numbers');
    if (SHOTS) await page.screenshot({ path: path.join(SHOTS, 'stage-' + name + '-result.png') });
    const saved = await page.evaluate(() => SPICE.UI.debug.state().save);
    check(saved.done['toy-1'] && saved.done['toy-1'].stars === 3 && saved.circuits['toy-1'].work.join('') === '111', name + ': saved');
    await page.evaluate(() => { SPICE.UI.debug.showSelect(); }); check(await page.evaluate(() => window.__gone), name + ': destroyed');
    check(!errs.length, name + ': no errors: ' + errs.slice(0, 3).join(' | ').slice(0, 400));
    await ctx.close();
  }
  await browser.close();
  console.log('e2e-stage: ' + ok + ' passed, ' + bad + ' failed');
  process.exit(bad ? 1 : 0);
})();
