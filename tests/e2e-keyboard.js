#!/usr/bin/env node
// SPICE：静电纪元 — keyboard-only pass (round 4, K-2) and the 说明 text checks (K-3, K-4).
//   node build.js && node tests/e2e-keyboard.js      (-v lists every check)
// The first part never touches the mouse: Tab, Shift+Tab, Enter, Space, Esc, Ctrl+Enter and typing only. It starts
// a fresh save, reads and skips the opening dialogue, uses the hint card, edits and leaves the 网表, opens 说明
// and 设置 (checking where the focus lands when each closes) and runs mos-1 to a pass.
// Standalone Playwright script like tests/e2e.js: exits non-zero when any check fails.
// Screenshots (deviceScaleFactor 1): shots/keyboard-*.png
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const BASE = pathToFileURL(DIST).href;
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');

let passed = 0, failed = 0;
const failures = [];
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  failed++;
  const line = msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '');
  failures.push(line);
  console.log('  FAIL ' + line);
  return false;
}
function section(name) { console.log('\n# ' + name); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function shot(page, name) {
  const p = path.join(SHOTS, 'keyboard-' + name + '.png');
  await page.screenshot({ path: p });
  console.log('  shot ' + path.relative(ROOT, p));
}
function watch(page, label) {
  const problems = [];
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error') problems.push(label + ' console.error: ' + t);
    else if (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t)) problems.push(label + ' ui warning: ' + t);
  });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  return problems;
}
const T = id => '[data-testid="' + id + '"]';
const state = page => page.evaluate(() => SPICE.UI.debug.state());
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
const has = (page, id) => page.evaluate(s => { const el = document.querySelector(s); return !!el && !el.hidden && el.getClientRects().length > 0; }, T(id));
// what has the focus: its data-testid, else a short description
const focus = page => page.evaluate(() => {
  const a = document.activeElement;
  if (!a || a === document.body) return 'BODY';
  return a.getAttribute('data-testid') || (a.className && typeof a.className === 'string' ? '.' + a.className.split(/\s+/).join('.') : a.tagName);
});
const key = (page, k) => page.keyboard.press(k);
// press Tab (or Shift+Tab) until the focus is on `want` (a testid, or a function of the focus name); the number of
// presses, or -1 when `max` presses did not get there
async function tabTo(page, want, opts) {
  const max = (opts && opts.max) || 60, k = opts && opts.back ? 'Shift+Tab' : 'Tab';
  const ok = f => (typeof want === 'function' ? want(f) : f === want);
  for (let i = 1; i <= max; i++) {
    await key(page, k);
    if (ok(await focus(page))) return i;
  }
  return -1;
}

const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7); // --only=kr: the f5 hint-key checks alone

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run node build.js first'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const allProblems = [];
  try {
    // ================================================================= keyboard only, fresh save, no URL flags
    if (!ONLY) {
      section('keyboard only, 1440×900, fresh save: title → opening dialogue');
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      allProblems.push(watch(page, 'keyboard'));
      try { // (a build without the round-4 fixes loses its way here: the rest of the file still runs)
      await page.goto(BASE);
      await page.waitForSelector(T('title-screen'));
      check((await state(page)).save.seen.prologue === undefined, 'the save is fresh');

      const nStart = await tabTo(page, 'start');
      check(nStart > 0, 'Tab reaches 「开始游戏」', nStart);
      await key(page, 'Enter');
      check(await waitFor(page, s => !!document.querySelector(s), T('dialogue')), 'Enter on it starts the game: the opening dialogue is on screen');
      check(await focus(page) === 'dialogue-next', 'the focus is on 「继续」', await focus(page));
      const total = (await state(page)).dialogue.total;

      // read: the first key finishes the typing, the next goes on
      await key(page, 'Enter');
      check((await state(page)).dialogue.index === 0 && !(await state(page)).dialogue.typing, 'Enter finishes the line that is typing');
      await key(page, 'Enter');
      check((await state(page)).dialogue.index === 1, 'Enter goes to the next line');
      await key(page, ' ');
      await key(page, ' ');
      check((await state(page)).dialogue.index === 2, 'Space does the same (once to finish the line, once to go on)');

      // 设置 from inside the dialogue (K-2d)
      section('keyboard only: 设置 in the middle of a scene (K-2d)');
      const nGear = await tabTo(page, 'open-settings', { max: 12 });
      check(nGear > 0, 'Tab from 「继续」 reaches the 设置 gear during a dialogue', nGear);
      await key(page, 'Enter');
      check(await waitFor(page, s => !!document.querySelector(s), T('settings')), 'Enter opens 设置 over the dialogue');
      check(await focus(page) === 'settings-close', 'the focus is in 设置 (on ✕)', await focus(page));
      const nInst = await tabTo(page, 'text-speed-instant', { max: 12 });
      check(nInst > 0, 'Tab reaches 「立即」', nInst);
      await key(page, ' ');
      check((await state(page)).save.settings.textSpeed === 'instant', 'Space on it sets the text speed to 立即', (await state(page)).save.settings.textSpeed);
      await key(page, 'Escape');
      let st = await state(page);
      check(!st.settings && st.dialogue && st.dialogue.index === 2, 'Esc closes 设置; the dialogue is still on its line', st.dialogue);
      check(await focus(page) === 'dialogue-next', 'and the focus is back on 「继续」', await focus(page));
      // the tab ring of the dialogue: its three buttons and the HUD, nothing behind
      const ring = [];
      for (let i = 0; i < 12; i++) { await key(page, 'Tab'); ring.push(await focus(page)); }
      const uniq = Array.from(new Set(ring)).sort();
      check(JSON.stringify(uniq) === JSON.stringify(['dialogue-log', 'dialogue-next', 'dialogue-skip', 'mute', 'open-manual', 'open-settings'].sort()),
        'Tab cycles through 回看 / 跳过 / 继续 and the HUD (说明 · 设置 · 声音) only', uniq);

      // 回看
      section('keyboard only: 回看, and Esc on the dialogue (K-1)');
      await tabTo(page, 'dialogue-log', { max: 12 });
      await key(page, 'Enter');
      check(await has(page, 'dialogue-log-panel'), 'Enter on 「回看」 opens the panel');
      check(await focus(page) === 'dialogue-log-close', 'the focus is on its ✕', await focus(page));
      const seenBefore = Object.keys((await state(page)).save.seen).length;
      await key(page, 'Escape');
      await sleep(150);
      await key(page, 'Escape');
      st = await state(page);
      check(st.dialogue && st.dialogue.index === 2 && !st.dialogue.log && Object.keys(st.save.seen).length === seenBefore,
        'Esc, Esc 150 ms apart: 回看 closes, the dialogue stays on line 3, nothing is marked seen', { d: st.dialogue, seen: Object.keys(st.save.seen) });
      check(await focus(page) === 'dialogue-next', 'the focus is on 「继续」', await focus(page));
      await key(page, 'Enter');
      check((await state(page)).dialogue.index === 3, 'Enter carries on with the dialogue');
      // skip: two Escs
      await sleep(450);
      await key(page, 'Escape');
      st = await state(page);
      check(st.dialogue && st.dialogue.index === 3, 'one Esc does not skip');
      check(await page.$eval(T('dialogue-skip'), b => b.textContent) === '再按一次 Esc 跳过', '「跳过」 now reads 「再按一次 Esc 跳过」', await page.$eval(T('dialogue-skip'), b => b.textContent));
      await shot(page, 'skip-armed');
      await sleep(300);
      await key(page, 'Escape');
      check(await waitFor(page, s => !document.querySelector(s), T('dialogue')), 'a second Esc within 2 s skips the scene');
      st = await state(page);
      check(st.level === 'mos-1' && st.save.seen.prologue === true && st.save.seen['lvl:mos-1:before'] === true, 'mos-1 is on screen, the opening is marked seen', { level: st.level, seen: Object.keys(st.save.seen) });
      check(total >= 10, '(the opening had ' + total + ' lines)');

      // the tutorial of mos-1: skip it by keyboard
      section('keyboard only: the level screen');
      if (await has(page, 'tutorial-skip')) {
        const n = await tabTo(page, 'tutorial-skip');
        check(n > 0, 'Tab reaches the tutorial\'s 「关闭教程」', n);
        await key(page, 'Enter');
        check(await waitFor(page, () => !SPICE.UI.debug.state().tutorial), 'Enter on it ends the tutorial');
      } else check(false, 'the tutorial of mos-1 is on screen after the opening');

      // the hint card (K-2a)
      section('keyboard only: the hint card (K-2a)');
      const nHint = await tabTo(page, 'hint');
      check(nHint > 0, 'Tab reaches 「提示」', nHint);
      await key(page, 'Enter');
      check(await has(page, 'hint-card'), 'Enter opens the hint card');
      check(await focus(page) === 'hint-next', 'the focus is on 「看第 1 条提示」', await focus(page));
      check(await page.$eval(T('hint-next'), b => b.textContent) === '看第 1 条提示', 'the button reads 「看第 1 条提示」');
      const nHints = await page.evaluate(() => SPICE.LEVELS[0].hints.length);
      // repair N-1: the reveal button ignores Enter and Space for 400 ms after the focus arrives on it
      await key(page, 'Enter');
      check((await state(page)).hintsShown === 0, 'an Enter right after the card opened reveals nothing (N-1)', (await state(page)).hintsShown);
      await sleep(450);
      await key(page, 'Enter');
      check((await state(page)).hintsShown === 1, 'Enter reveals hint 1');
      check(await focus(page) === 'hint-next' && await page.$eval(T('hint-next'), b => b.textContent) === '看第 2 条提示', 'the focus is on 「看第 2 条提示」', await focus(page));
      await shot(page, 'hint-card');
      // Tab from the reveal button stays reachable: ✕ is one Shift+Tab away
      await key(page, 'Shift+Tab');
      check(await focus(page) === 'hint-close', 'Shift+Tab from it is the card\'s ✕', await focus(page));
      await key(page, 'Tab');
      for (let i = 1; i < nHints; i++) { await sleep(450); await key(page, i % 2 ? ' ' : 'Enter'); }
      check((await state(page)).hintsShown === nHints, 'Space / Enter reveal the rest (' + nHints + ' hints)', (await state(page)).hintsShown);
      check(await focus(page) === 'hint-card', 'with every hint shown the focus is on the card itself', await focus(page));
      await key(page, 'Tab');
      check(await focus(page) === 'hint-close', 'and the next Tab is its ✕', await focus(page));
      await key(page, 'Escape');
      check(!(await has(page, 'hint-card')), 'Esc closes the card');
      check(await focus(page) === 'hint', 'the focus returns to 「提示」', await focus(page));
      await sleep(100);
      await key(page, 'Enter');
      check(await has(page, 'hint-card') && await focus(page) === 'hint-card', 'Enter opens it again (focus in the card)', await focus(page));
      await key(page, 'Tab');
      await key(page, 'Enter');
      check(!(await has(page, 'hint-card')) && await focus(page) === 'hint', 'Enter on ✕ closes it; the focus returns to 「提示」', await focus(page));

      // the 网表 (K-2b)
      section('keyboard only: the 网表 box (K-2b)');
      const nNet = await tabTo(page, 'netlist-input');
      check(nNet > 0, 'Tab reaches the 网表 box', nNet);
      const before = await page.$eval(T('netlist-input'), t => t.value);
      await key(page, 'Tab');
      const afterTab = await focus(page);
      check(afterTab !== 'netlist-input', 'Tab leaves the 网表 box', afterTab);
      check(await page.$eval(T('netlist-input'), t => t.value) === before, 'and types nothing into it');
      await key(page, 'Shift+Tab');
      check(await focus(page) === 'netlist-input', 'Shift+Tab comes back to it', await focus(page));
      await key(page, 'Shift+Tab');
      const back1 = await focus(page);
      check(back1 !== 'netlist-input', 'Shift+Tab leaves it the other way', back1);
      // 语法 → 说明 → Esc: the focus returns to 「语法」 (K-2c)
      const isHelp = f => /nl-help/.test(f);
      const nHelp = isHelp(back1) ? 0 : await tabTo(page, isHelp, { back: true, max: 6 });
      check(nHelp >= 0, 'the 「语法」 button is next to it in the tab order', await focus(page));
      await key(page, 'Enter');
      check(await has(page, 'manual'), 'Enter on 「语法」 opens 说明');
      check(await page.$eval(T('manual') + ' .tab[aria-selected="true"]', b => b.textContent) === 'SPICE 网表', 'on its SPICE 网表 tab');
      await key(page, 'Escape');
      check(!(await has(page, 'manual')) && isHelp(await focus(page)), 'Esc closes 说明; the focus returns to 「语法」', await focus(page));
      // write the circuit
      await tabTo(page, 'netlist-input', { max: 6 });
      await page.keyboard.type('V1 A Y DC 0');
      check(await waitFor(page, () => { const s = SPICE.UI.debug.state(); return !s.netlistDirty && s.outputs && SPICE.UI.debug.getCircuit().wires.length > 0; }, null, 3000),
        'typing 「V1 A Y DC 0」 puts a wire on the canvas', await page.$eval(T('netlist-status'), e => e.textContent));
      await shot(page, 'netlist-typed');

      // 说明 and 设置 from the HUD (K-2c)
      section('keyboard only: 说明 and 设置 from the HUD');
      check(await tabTo(page, 'open-manual') > 0, 'Tab reaches the 说明 button');
      await key(page, 'Enter');
      check(await has(page, 'manual') && await focus(page) === 'manual-close', 'Enter opens 说明, focus on ✕', await focus(page));
      const tabsIn = [];
      for (let i = 0; i < 10; i++) { await key(page, 'Tab'); tabsIn.push(await page.evaluate(s => !!document.activeElement.closest(s), T('manual'))); }
      check(tabsIn.every(Boolean), 'Tab stays inside 说明');
      await key(page, 'Escape');
      check(!(await has(page, 'manual')), 'Esc closes 说明');
      check(await focus(page) === 'open-manual', 'the focus returns to the 说明 button', await focus(page));
      await key(page, ' ');
      check(await has(page, 'manual'), 'Space opens it again');
      await tabTo(page, 'manual-close', { max: 12 });
      await key(page, 'Enter');
      check(!(await has(page, 'manual')) && await focus(page) === 'open-manual', 'Enter on ✕ closes it; the focus returns to the 说明 button', await focus(page));
      await key(page, 'Tab');
      check(await focus(page) === 'open-settings', 'the next Tab is the gear', await focus(page));
      await key(page, 'Enter');
      check(await has(page, 'settings'), 'Enter opens 设置');
      await key(page, 'Escape');
      check(!(await has(page, 'settings')) && await focus(page) === 'open-settings', 'Esc closes 设置; the focus returns to the gear', await focus(page));

      // run
      section('keyboard only: run mos-1 to a pass');
      await key(page, 'Control+Enter');
      check(await waitFor(page, s => !!document.querySelector(s), T('result-pass'), 6000), 'Ctrl+Enter runs the tests: the pass card is on screen');
      st = await state(page);
      check(st.lastResult && st.lastResult.passed && st.save.done['mos-1'] && st.save.done['mos-1'].stars >= 1, 'mos-1 is passed and saved', st.lastResult);
      await sleep(400);
      await shot(page, 'pass');
      const inCard = await page.evaluate(() => !!document.activeElement.closest('.res, .overlay'));
      check(inCard, 'the focus is in the result card', await focus(page));
      await key(page, 'Enter');
      check(await waitFor(page, () => { const s = SPICE.UI.debug.state(); return !s.result; }, null, 5000), 'Enter on its main button goes on', await focus(page));
      } catch (e) { check(false, 'the keyboard pass ran to its end', String(e && e.message || e).split('\n')[0]); }
      await ctx.close();
    }

    // ================================================================= the 说明 text (K-3, K-4)
    if (!ONLY) {
      section('说明 text against the game (K-3)');
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      allProblems.push(watch(page, 'manual'));
      await page.goto(BASE + '?fast=1&nostory=1&unlockall=1');
      await page.waitForSelector(T('title-screen'));
      await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-1'); });
      await page.waitForSelector(T('hint'));
      await page.click(T('open-manual'));
      const texts = {};
      for (const name of ['怎么玩', '零件', 'SPICE 网表']) {
        await page.click(T('manual') + ' .tab:text-is("' + name + '")');
        texts[name] = await page.$eval(T('manual') + ' .man-body', b => b.innerText);
      }
      const play = texts['怎么玩'], spice = texts['SPICE 网表'], all = play + '\n' + texts['零件'] + '\n' + spice;
      check(spice.indexOf('你在画布上连线时，网表会跟着更新') >= 0 && spice.indexOf('右边的网表') < 0, 'SPICE tab: 「网表会跟着更新」, without 「右边的」');
      const pos = all.match(/左边|右边|上边|下边|上方|下方|左侧|右侧|顶部|底部|旁边|左上|右上|左下|右下/g);
      check(!pos, 'no screen-position word anywhere in 说明', pos);
      check(play.indexOf('看下一条提示') < 0 && play.indexOf('「看第 1 条提示」') >= 0, 'the hint button is described as it reads: 「看第 1 条提示」');
      check(/方向键可以平移（选中零件时是移动它）/.test(play), 'the canvas keys say that the arrow keys move a selected part (N-3)');
      await page.keyboard.press('Escape');
      await page.click(T('hint'));
      check(await page.$eval(T('hint-next'), b => b.textContent) === '看第 1 条提示', 'and the real button reads 「看第 1 条提示」');
      await page.click(T('hint'));
      check(['支线只有三条提示，不提供参考答案', '主线普通关的第四条', '难关的第六条给出完整解法', '不重复计数', '选关页', '看提示不会扣星'].every(t => play.includes(t)), 'the hint rules cover explicit fourth and sixth answers, counts and stars');
      check(['每达标一项就再多得一颗星', '成本超了也能拿两星', '反过来也一样', '两项都达标就是三星'].every(s => play.includes(s)), 'pass, cost and delay each earn a star');
      check(['晶体管关看零件数和漏电行数', '电压关看零件数和平均功率', '门电路关看成本', '其他关卡看任务栏标星的两项要求'].every(s => play.includes(s)), 'the manual covers the different targets');
      const tierModes = await page.evaluate(() => SPICE.TIERS.map(t => t.mode));
      check(tierModes.join() === 'switch,gate,gate,gate,gate,analog,analog,gate,stage,stage,stage,stage', 'the twelve tiers use all four scoring families', tierModes);
      check(['晶体管关', '门电路和其他层级的关', '电压关'].every(h => spice.split('\n').some(l => l.trim() === h)), 'and the SPICE tab shows how each of the three kinds is written', spice.split('\n').filter(l => /关$/.test(l.trim())));
      check(/再按一次 Esc 跳过/.test(play) && /按两次\s*Esc\s*跳过/.test(play), 'the keys block says Esc must be pressed twice to skip a dialogue');
      check(/按\s*Tab\s*离开网表/.test(play), 'and that Tab leaves the 网表');
      check(/Ctrl\s*\+\s*Enter\s*运行测试/.test(play), 'and Ctrl + Enter runs the tests');
      check(!/网络/.test(all), 'glossary: 节点, never 网络');
      check(!/\b(null|undefined|NaN)\b/.test(all), 'no stray 「null」 in any tab (it stood at the end of 怎么玩 while the game had one language)', (all.match(/.{0,12}\b(null|undefined|NaN)\b.{0,12}/) || [])[0]);
      const order = await (async () => { await page.click(T('open-manual')); return page.$$eval(T('manual') + ' .ctl h4', hs => hs.map(h => h.textContent)); })();
      check(JSON.stringify(order) === JSON.stringify(['鼠标', '键盘', '触屏']), 'fine pointer: the blocks are 鼠标, 键盘, 触屏', order);
      await sleep(400);
      await shot(page, 'manual-desktop');

      // v1.5: the levels with a memory. Their section is there for everybody, and right after 目标 on such a level
      section('说明: 步骤表和时钟 (v1.5)');
      const heads = () => page.$$eval(T('manual') + ' .man-body h3', hs => hs.map(h => h.textContent));
      const h0 = await heads();
      check(JSON.stringify(h0) === JSON.stringify(['目标', '操作', '颜色', '步骤表和时钟', '电压关', '星级']), 'on gate-1: 步骤表和时钟 and 电压关 stand after 颜色', h0);
      const steps = await page.$eval(T('manual-steps'), e => e.innerText);
      check(steps.indexOf('按住是 1，松开是 0') >= 0 && steps.indexOf('「?」表示未知') >= 0 && steps.indexOf('「–」表示不检查') >= 0, 'it explains the clock button, 「?」 and 「–」', steps);
      check(/CLK/.test(steps) && /振荡器/.test(steps) && /上升沿/.test(steps) && /下降沿/.test(steps) && await has(page, 'clock-guide'), 'the manual connects the push button, oscillator and clock cycle', steps);
      check(/另一根手指/.test(steps) && /按住空格键/.test(steps), 'and how to flip a switch while the clock is held: a second finger, or Space');
      check(/真值表.*会记事，就看步骤表；到了电压关，就看打印纸/.test(play), '目标 does not say that every level has a 真值表');
      await page.keyboard.press('Escape');
      await page.evaluate(() => { SPICE.UI.debug.gotoLevel('seq-4'); });
      await page.waitForSelector(T('repower'));
      await page.click(T('open-manual'));
      check(/按住空格就是按住时钟/.test(await page.$eval(T('manual') + ' .man-body', b => b.innerText)), 'on a level with a clock the keys block says that Space presses the clock');
      await page.keyboard.press('Escape');
      const ui = await page.evaluate(() => ({ repower: document.querySelector('[data-testid=repower]').textContent.trim(), tip: SPICE.I18N.t('ui.clock.tip'), x: SPICE.I18N.t('ui.steps.legend.x'), none: SPICE.I18N.t('ui.steps.legend.none'), rise: SPICE.I18N.t('ui.steps.legend.rise'), title: SPICE.I18N.t('ui.steps.title'), tier: SPICE.TIERS.find(t => t.id === 'seq').name }));
      check(steps.indexOf('「' + ui.repower + '」') >= 0 && steps.indexOf(ui.tip) >= 0 && ['x', 'none', 'rise', 'title'].every(k => steps.indexOf(ui[k]) >= 0) && steps.indexOf('「' + ui.tier + '」') >= 0, 'in the words the level screen uses', ui);
      await page.click(T('open-manual'));
      const h1 = await heads();
      check(JSON.stringify(h1) === JSON.stringify(['目标', '步骤表和时钟', '操作', '颜色', '电压关', '星级']), 'on seq-4: right after 目标', h1);
      await sleep(400);
      await shot(page, 'manual-seq');

      // v1.6: the levels in volts, in the same way: a section for everybody, right after 目标 on such a level
      section('说明: 电压关 (v1.6)');
      const volts = await page.$eval(T('manual-analog'), e => e.innerText);
      await page.keyboard.press('Escape');
      await page.evaluate(() => { SPICE.UI.debug.gotoLevel('can-5', { tutorial: false }); });
      await page.waitForSelector(T('paper'));
      const an = await page.evaluate(() => { const t = SPICE.I18N.t; return { sheet: t('ui.paper.title'), down: document.querySelector('[data-testid=value-down]').textContent, up: document.querySelector('[data-testid=value-up]').textContent, run: document.querySelector('[data-testid=run]').textContent.trim(), tier: SPICE.TIERS.find(x => x.mode === 'analog').name }; });
      check([an.sheet, an.down, an.up, an.run, an.tier].every(w => w && volts.indexOf(w) >= 0) && /绿色带/.test(volts) && /铅笔线/.test(volts) && /扫描条/.test(volts) && /档位/.test(volts), 'it names the sheet, the two buttons of the value strip and the run button as the level screen does', [an, volts]);
      check(/\* 表示落在绿色带里，X 表示超出了范围/.test(volts), 'and says what * and X on the sheet mean');
      await page.click(T('open-manual'));
      const h2 = await heads();
      check(JSON.stringify(h2) === JSON.stringify(['目标', '电压关', '操作', '颜色', '步骤表和时钟', '星级']), 'on can-5: right after 目标', h2);
      await sleep(400);
      await shot(page, 'manual-volts');
      // the sample lines of the SPICE tab are lines the 网表 takes
      await page.click(T('manual') + ' .tab:text-is("SPICE 网表")');
      const sample = await page.evaluate(() => {
        const h = [...document.querySelectorAll('[data-testid=manual] .man-body h3')].find(x => x.textContent.trim() === '电压关');
        const text = h && h.nextElementSibling ? h.nextElementSibling.textContent : '';
        // The manual covers both tiers. Capacitors first appear in the next tier.
        const lines = text.split('\n');
        const read = (id, body) => SPICE.parseNetlist(SPICE.LEVELS.find(l => l.id === id), body.join('\n'));
        const can = read('can-5', lines.filter(l => !l.startsWith('C1 ')));
        const spi = read('spi-1', lines.filter(l => l.startsWith('C1 ')));
        return { text, errors: [...can.errors, ...spi.errors], types: [can, spi].map(r => r.circuit && r.circuit.comps.map(c => c.type).join()) };
      });
      check(!sample.errors.length && sample.types[0] === 'R,DZ,NPN' && sample.types[1] === 'C', 'the voltage examples parse on boards that allow the pictured parts', sample);
      await ctx.close();

      // what 零件 counts as still to come: the types that some level offers or hands over and that the player has not met.
      // Opening spi-1 makes C available. Completing spi-5 unlocks the clock even without a palette entry.
      section('说明 → 零件: the clock and the components still to come');
      const c3 = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
      const p3 = await c3.newPage();
      allProblems.push(watch(p3, 'manual-parts'));
      await p3.goto(BASE + '?fast=1&nostory=1');
      await p3.waitForSelector(T('title-screen'));
      for (const [through, shown, toCome, has] of [
        [null, 0, 40, []], ['seq-7', 27, 13, ['CNT4', 'RAM2', 'ACC']],
        ['can-6', 32, 8, ['ACC', 'C', 'D', 'DZ', 'NPN', 'INV']],
        ['spi-5', 34, 6, ['C', 'POR', 'CLKGEN']], ['mod-5', 40, 0, ['CLKGEN', 'CTL', 'RF']]
      ]) {
        await p3.evaluate(through => {
          const M = SPICE.MAIN_LEVELS, done = {};
          M.slice(0, M.findIndex(l => l.id === through) + 1).forEach(l => { done[l.id] = { stars: 3, metrics: null }; });
          localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, done, circuits: {}, seen: {}, hints: {}, settings: { sound: false, textSpeed: 'instant' } }));
        }, through);
        await p3.reload();
        await p3.waitForSelector(T('title-screen'));
        await p3.click(T('open-manual'));
        await p3.click(T('manual') + ' .tab:text-is("零件")');
        const g = await p3.evaluate(() => {
          const body = document.querySelector('[data-testid=manual] .man-body');
          return { types: [...body.querySelectorAll('.part .nm .mono')].map(e => e.textContent).filter(t => !['IN', 'OUT', 'VDD', 'GND'].includes(t)), line: (/还有 (\d+) 种零件等着你亲手造出来。/.exec(body.textContent) || [])[1] || null };
        });
        const tag = through ? 'passed up to ' + through : 'a fresh save';
        check(g.types.length === shown && has.every(t => g.types.includes(t)) && g.types.includes('C') === (shown >= 32) && g.types.includes('CLKGEN') === (shown >= 34), tag + ': ' + shown + ' parts are shown' + (has.length ? ', ' + has.join(', ') + ' among them' : ''), g.types);
        check(g.line === (toCome ? String(toCome) : null), tag + ': ' + (toCome ? '「还有 ' + toCome + ' 种零件等着你亲手造出来。」' : 'nothing is left to come, so nothing is said about it'), g.line);
      }
      await c3.close();

      for (const vp of [{ width: 390, height: 844 }, { width: 844, height: 390 }]) {
        section('说明 on a touch device ' + vp.width + '×' + vp.height + ' (K-4)');
        const c2 = await browser.newContext({ locale: 'zh-CN', viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
        const p2 = await c2.newPage();
        allProblems.push(watch(p2, 'manual-touch'));
        await p2.goto(BASE + '?fast=1&nostory=1');
        await p2.waitForSelector(T('title-screen'));
        check(await p2.evaluate(() => matchMedia('(pointer: coarse)').matches), '(pointer: coarse) matches here');
        await p2.tap(T('open-manual'));
        await p2.waitForSelector(T('manual'));
        const o = await p2.$$eval(T('manual') + ' .ctl', cs => cs.map(c => ({ name: c.querySelector('h4').textContent, top: Math.round(c.getBoundingClientRect().top), bottom: Math.round(c.getBoundingClientRect().bottom) })));
        check(o.length === 3 && o[0].name === '触屏', 'the 触屏 block comes first', o.map(x => x.name));
        const bodyBottom = await p2.$eval(T('manual') + ' .man-body', b => Math.round(b.getBoundingClientRect().bottom));
        // (in landscape the 目标 paragraphs alone fill the first screen)
        if (vp.height > vp.width) check(o[0].top < bodyBottom - 60, 'and it starts in view (not below the fold)', { top: o[0].top, bodyBottom });
        check(o.every(x => x.name === '触屏' || x.top >= o[0].top), '鼠标 and 键盘 do not come before it', o);
        await sleep(350);
        await shot(p2, 'manual-touch-' + vp.width);
        await c2.close();
      }
    }

    // ================================================================= f5 KR-1, KR-2: the hint card's key guard
    // KR-1: a Space held past the key-repeat delay on 「看第 k 条提示」 reveals one hint when it is let go (round 4's
    // guard set its "ignore" flag on every repeated keydown, so the keyup's click was cancelled and nothing was shown).
    // KR-2: quick presses on 「提示」 reveal nothing however many there are (the guard used to end 400 ms after the
    // focus arrived, so the sixth press 90 ms apart revealed a hint).
    if (!ONLY || ONLY === 'kr') {
      section('the hint card\'s key guard: held Space, quick presses (f5 KR-1, KR-2)');
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      allProblems.push(watch(page, 'hint keys'));
      await page.goto(BASE + '?nostory=1&unlockall=1');
      await page.waitForSelector(T('title-screen'));
      const shown = async () => (await state(page)).hintsShown;
      const fresh = async () => {   // gate-2 with no hint shown, the card closed, the focus on 「提示」
        await page.evaluate(() => { localStorage.clear(); });
        await page.reload();
        await page.waitForSelector(T('title-screen'));
        await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-2', { story: false }); });
        await page.waitForSelector(T('hint'));
        await page.focus(T('hint'));
      };
      // a held key as the browser sends it: one keydown, repeated keydowns, one keyup
      const hold = async (k, ms) => {
        await page.keyboard.down(k);
        const t0 = Date.now();
        await sleep(250);                                             // the key-repeat delay
        while (Date.now() - t0 < ms) { await page.keyboard.down(k); await sleep(33); }
        await page.keyboard.up(k);
        await sleep(80);
      };
      for (const [k, name] of [[' ', 'Space'], ['Enter', 'Enter']]) {
        for (const ms of [700, 1500]) {
          await fresh();
          await key(page, 'Enter');                                   // opens the card: the focus goes to the reveal button
          check(await focus(page) === 'hint-next', name + ' ' + ms + ' ms: the focus is on 「看第 1 条提示」', await focus(page));
          await sleep(600);                                           // well after the guard
          await hold(k, ms);
          check(await shown() === 1, 'KR-1: ' + name + ' held for ' + ms + ' ms on 「看第 1 条提示」 reveals exactly one hint', await shown());
          check(await focus(page) === 'hint-next', '… and the focus is on 「看第 2 条提示」', await focus(page));
        }
      }
      // reached by Tab (no guard at all), then a long Space
      await fresh();
      await key(page, 'Enter'); await sleep(500);
      await key(page, 'Shift+Tab'); await key(page, 'Tab');
      check(await focus(page) === 'hint-next', 'Tab back onto 「看第 1 条提示」', await focus(page));
      await hold(' ', 900);
      check(await shown() === 1, 'KR-1: Space held for 900 ms on a reveal button reached by Tab reveals exactly one hint', await shown());
      // a short Space still reveals one; a Space inside the guard still reveals nothing
      await sleep(500);
      await page.keyboard.down(' '); await sleep(120); await page.keyboard.up(' '); await sleep(80);
      check(await shown() === 2, 'a 120 ms Space reveals the next hint', await shown());
      await page.keyboard.down(' '); await sleep(60); await page.keyboard.up(' '); await sleep(80);
      check(await shown() === 2, 'a Space right after a reveal (inside the guard) reveals nothing', await shown());
      // round 4's N-1 still holds: a held key on 「提示」 only opens the card, also when held long past the guard
      for (const [k, name] of [[' ', 'Space'], ['Enter', 'Enter']]) {
        await fresh();
        await hold(k, 1500);
        check(await has(page, 'hint-card') && await shown() === 0, 'N-1: ' + name + ' held for 1.5 s on 「提示」 opens the card and reveals nothing', await shown());
        // … and the reveal button works again after 400 ms without a key
        if (await focus(page) === 'hint-next') { await sleep(450); await key(page, k); await sleep(60); check(await shown() === 1, '… after 450 ms of quiet, ' + name + ' reveals hint 1', await shown()); }
      }
      // KR-2: quick presses on 「提示」
      for (const [k, name] of [[' ', 'Space'], ['Enter', 'Enter']]) {
        for (const n of [2, 6, 10]) {
          await fresh();
          for (let i = 0; i < n; i++) { await page.keyboard.down(k); await sleep(30); await page.keyboard.up(k); await sleep(60); }
          await sleep(100);
          const saved = await page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('spice.save.v1')) || {}).hints || {}; } catch (e) { return 'unreadable'; } });
          check(await shown() === 0, 'KR-2: ' + n + ' quick ' + name + ' presses on 「提示」 (90 ms apart) reveal nothing', { shown: await shown(), saved });
          check(await has(page, 'hint-card'), '… and the card is open', await focus(page));
        }
      }
      await sleep(450);
      await key(page, 'Enter'); await sleep(60);
      check(await shown() === 1, 'KR-2: 450 ms after the last quick press, Enter reveals hint 1', await shown());
      // the mouse is never delayed
      await fresh();
      await page.click(T('hint'));
      await page.click(T('hint-next'));
      check(await shown() === 1, 'a mouse click on 「看第 1 条提示」 right after the card opened reveals hint 1', await shown());
      await page.click(T('hint-next'));
      check(await shown() === 2, '… and the next click reveals hint 2 at once', await shown());
      await ctx.close();
    }

    section('console / network');
    const problems = [].concat.apply([], allProblems);
    check(problems.length === 0, 'no console errors, page errors, UI warnings or network requests', problems.slice(0, 5));
  } finally {
    await browser.close();
  }
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
