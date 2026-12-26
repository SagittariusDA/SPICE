// Tier 10 「FPGA」 from the empty chip to three stars: every level by real clicks (1440x900) and by taps alone (390x844).
// node tests/e2e-fpga.js [folder for screenshots] [levels, e.g. fpga-3]
'use strict';
const path = require('path');
const { chromium } = require('playwright');
const PAGE = require('node:url').pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlockall=1&nostory=1';
const SHOTS = process.argv[2] !== '-' && process.argv[2], ONLY = process.argv.slice(3);
let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL ' + m); } };

// What a player does. The guide is on, so its steps have to go on by themselves when their thing is done.
// Exercise variants start without a guide. Operate the same controls as on the main boards.
async function table(g, swap, vote, cmp) {
  await g.tap('.fb-line', 0);
  await g.tap('.fb-line', swap);
  for (const [i, bits] of [vote, cmp].entries()) {
    await g.tap('.fb-tab', i);
    for (const n of bits) await g.tap('.fb-cell', n);
  }
}
async function slices(g, relay) {
  const col = k => g.tap('.fb-col', k);
  const flip = async (...bits) => { for (const k of bits) await g.tap('.fb-bit', k); };
  const source = async (pin, name) => {
    await g.tap('.fb-pick.' + pin);
    await g.tap('.fb-src:text-is("' + name + '")');
  };
  await col(1); await flip(1, 2);
  if (relay) { await flip(3); await col(2); await flip(3); }
  await g.tap('.fb-tab', 1);
  await col(relay ? 2 : 1); await source('p0', 'RX');
  if (!relay) await flip(1, 2, 3);
  await col(relay ? 3 : 2); await source('p0', 'MOVE');
  if (!relay) await flip(1, 3);
  await col(6); await source('q0', '不接'); await source('q1', relay ? 'K3' : 'K2');
}
async function charge(g, entries) {
  for (const [units, cell, beat] of entries) {
    await g.tap('.st-w', units - 1);
    await g.tap('.st-put', beat * 6 + cell);
  }
}
const PLAY = {
  'fpga-1s1': g => table(g, 1, [3, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15], [4, 5, 6, 7, 10, 11, 12, 13, 14, 15]),
  'fpga-1s2': g => table(g, 2, [5, 6, 9, 10], [2, 4, 5, 10, 11, 13]), // burnt 3 and 12 stay high
  'fpga-2s1': g => slices(g, false),
  'fpga-2s2': g => slices(g, true),
  async 'fpga-3s1'(g) { await g.tap('.st-cell.g0', 1); await g.tap('.st-cell.g1', 3); },
  async 'fpga-3s2'(g) {
    await g.tap('.st-cell.g1', 1); await g.tap('.st-head.g1');
    await g.tap('.st-cell.g2', 2); await g.tap('.st-head.g2');
    await g.tap('.st-cell.g3', 3); await g.tap('.st-cell.g3', 4);
  },
  'fpga-4s1': g => charge(g, [[4, 0, 0], [4, 1, 3], [2, 2, 1], [4, 3, 6], [4, 4, 4], [2, 5, 7]]),
  'fpga-4s2': g => charge(g, [[4, 0, 0], [4, 0, 2], [4, 1, 4], [2, 1, 6], [4, 2, 0], [1, 2, 4], [4, 3, 1],
    [4, 3, 2], [1, 3, 7], [4, 4, 3], [3, 4, 6], [1, 5, 2], [1, 5, 4], [4, 5, 5], [4, 5, 7]]),
  async 'fpga-1'(g) {
    await g.step('tree'); await g.shot('1-guide'); await g.next();
    await g.step('probe'); await g.tap('.fb-sw', 0); await g.tap('.fb-sw', 1); await g.next();
    await g.step('fill:vote'); await g.shot('2-guide'); for (const i of [7, 11, 13, 14, 15]) await g.tap('.fb-cell', i);
    await g.step('fill:cmp'); await g.tap('.fb-tab', 1); for (const i of [10, 11, 12, 13, 14, 15]) await g.tap('.fb-cell', i);
    await g.step('line:0'); await g.run(/12/); await g.shot('3-fail');
    await g.tap('.fb-line', 0); await g.shot('4-line'); await g.tap('.fb-line', 2);
    await g.step('run');
  },
  async 'fpga-2'(g) {
    await g.step('strip'); await g.shot('1-guide'); await g.next(); await g.step('pic:day'); await g.next();
    await g.step('pins'); await g.tap('.fb-tab', 1); await g.tap('.fb-col .hd', 6);
    await g.tap('.fb-pick.q0'); await g.shot('1-pins'); await g.tap('.fb-src:text-is("不接")');
    await g.step('counter'); await g.next();
    await g.run(/./); await g.shot('2-fail');
    const col = (k) => g.tap('.fb-col', k), bit = (i) => g.tap('.fb-bit', i), from = async (pick, name) => { await g.tap(pick); await g.shot('3-picker'); await g.tap('.fb-src:text-is("' + name + '")'); };
    await g.tap('.fb-tab', 0); await col(2); await bit(3); await col(4); for (const i of [0, 1, 2, 3]) await bit(i); await col(5); await bit(2); await bit(3);
    await g.tap('.fb-tab', 1); await col(3); await from('.fb-pick.p0', 'RX'); await col(4); await from('.fb-pick.p0', 'MOVE');
    await g.run(/./); await g.shot('4-fail');
    await col(6); await from('.fb-pick.q1', 'K4'); await g.shot('5-done');
  },
  async 'fpga-3'(g) {
    const cell = (k, b) => g.tap('.st-cell.g' + k, b);
    await g.step('cell:0:2'); await g.shot('1-guide'); await cell(0, 2);
    await g.step('bar:0'); await g.shot('2-guide'); await g.next(); await g.step('delay:1'); await g.next();
    await cell(1, 2); await cell(2, 3); await cell(2, 4); await cell(3, 3); await g.run(/./); await g.shot('3-fail');
    await g.tap('.st-head.g2'); await g.tap('.st-head.g2'); await g.tap('.st-step', 1); await g.shot('4-done');
  },
  async 'fpga-4'(g) {
    const cell = (b, beat) => g.tap('.st-put', beat * 6 + b), brush = (w) => g.tap('.st-w', w - 1);
    await g.step('brush'); await g.shot('1-guide'); await cell(0, 1); await g.step('board:P1'); await g.next(); await g.step('buffer'); await g.next(); await g.step('cell:5:1'); await g.next();
    for (const [b, t] of [[0, 2], [1, 3], [2, 2], [2, 3], [3, 5], [4, 4], [4, 5], [5, 3]]) await cell(b, t);
    await g.run(/./); await g.shot('2-fail');
    await brush(3); await cell(1, 0); await brush(1); await cell(2, 6); await cell(5, 1); await cell(5, 2); await brush(2); await cell(3, 6);
    await g.run(/./); await g.shot('3-fail'); await brush(4); await cell(5, 6);
  },
};

/** Buttons a finger can hit, letters an eye can read, nothing cut off: of the stage as it stands. */
function look(touch) {
  const host = document.querySelector('.stage-host'), said = [], seen = host.getBoundingClientRect();
  host.querySelectorAll('button').forEach((b) => { const r = b.getBoundingClientRect(); if (r.width && touch && (r.width < 43.5 || r.height < 43.5)) said.push('small button ' + b.className + ' ' + Math.round(r.width) + 'x' + Math.round(r.height)); if (r.width && (r.left < seen.left - 1 || r.right > seen.right + 1)) said.push('button beside the stage ' + b.className); });
  const walk = document.createTreeWalker(host, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) {
    const e = walk.currentNode.parentElement; if (!walk.currentNode.textContent.trim() || !e.getClientRects().length) continue;
    const size = parseFloat(getComputedStyle(e).fontSize); if (size < 12) said.push('letters of ' + size + ' px: ' + e.textContent);
    if (e.tagName !== 'S' && e.clientWidth && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') said.push('cut off: ' + e.tagName + ' ' + e.className + ' ' + e.textContent);
  }
  // A short timetable scrolls vertically. Its editing tools must still be in view.
  for (const n of host.querySelectorAll('.fb-strip, .fb-lines:not([hidden]), .st-brush')) {
    const r = n.getBoundingClientRect();
    if (r.height && (r.top < seen.top - 1 || r.bottom > seen.bottom + 1)) said.push('editor outside the stage: ' + n.className);
  }
  const lines = [...host.querySelectorAll('.fb-line')].map(b => b.getBoundingClientRect());
  for (let i = 0; i < lines.length; ++i) for (const b of lines.slice(i + 1)) {
    const a = lines[i];
    if (a.right > b.left && b.right > a.left && a.top < b.bottom && b.top < a.bottom) said.push('overlap: two wire buttons');
  }
  return [...new Set(said)].slice(0, 6);
}

(async () => {
  const browser = await chromium.launch();
  for (const [name, opt] of Object.entries(require('./fixtures/stage-sizes.js').views)) {
    const ctx = await browser.newContext({ locale: 'zh-CN', ...opt }), page = await ctx.newPage(), touch = !!opt.hasTouch;
    page.setDefaultTimeout(6000);
    const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (/error|warning/.test(m.type())) errs.push(m.text()); });
    await page.goto(PAGE);
    for (const id of Object.keys(PLAY).filter((x) => !ONLY.length || ONLY.includes(x))) {
      const at = name + ' ' + id, byId = (x) => page.locator('[data-testid=' + x + ']'), press = (l) => (touch ? l.tap() : l.click());
      const g = {
        tap: (sel, n) => press(page.locator('.stage-host ' + sel).nth(n || 0)), next: () => press(byId('tutorial-next')),
        shot: async (x) => { if (SHOTS) { await page.waitForTimeout(260); await page.screenshot({ path: path.join(SHOTS, id + '-' + name + '-' + x + '.png') }); } },
        async step(target) { const is = () => page.evaluate(() => (SPICE.UI.debug.state().tutorial || {}).target); for (let i = 0; i < 30 && (await is()) !== target; i++) await page.waitForTimeout(100); check((await is()) === target, at + ': the guide is at ' + target + ', not at ' + (await is())); },
        async run(why) { await press(byId('run')); await byId('fail-message').waitFor(); check(why.test(await byId('fail-message').textContent()), at + ': the reason of a run that fails'); check(!(await byId('result-pass').isVisible()), at + ': no result card for it'); },
      };
      try {
        await page.evaluate((x) => SPICE.UI.debug.gotoLevel(x, { tutorial: true }), id); await page.waitForTimeout(400);
        const said = await page.evaluate(look, touch); check(!said.length, at + ': ' + said.join(' | '));
        await PLAY[id](g);
        const more = await page.evaluate(look, touch); check(!more.length, at + ', filled in: ' + more.join(' | '));
        const start = Date.now();
        await press(byId('run')); await byId('result-pass').waitFor(); check(Date.now() - start <= 2000, at + ': verdict within two seconds'); await g.shot('9-result');
        const done = await page.evaluate((x) => SPICE.UI.debug.state().save.done[x], id); check(done && done.stars === 3, at + ': three stars, not ' + JSON.stringify(done));
        check(await page.locator('.res-tbl tbody tr').count() === 2, at + ': two numbers on the card');
      } catch (e) { check(false, at + ': ' + String(e).slice(0, 300)); await g.shot('0-stuck'); }
      check(!errs.length, at + ': no errors: ' + errs.splice(0).join(' | ').slice(0, 400));
    }
    // an old or a broken save opens as an empty chip
    if (!ONLY.length) for (const id of Object.keys(PLAY)) for (const work of [{}, { pins: [1] }, { lines: 'x', cells: [[]] }, 7, 'x', { day: { cells: [] }, night: null }]) {
      const said = await page.evaluate(([x, w]) => { const lv = SPICE.LEVELS.find((l) => l.id === x), E = SPICE.Stage.engine(lv.stage), host = document.createElement('div'), sheet = document.createElement('div'); host.style.cssText = 'position:fixed;left:0;top:0;width:376px;height:580px;overflow:hidden'; document.body.append(host);
        const api = { get: () => w, set() {}, t: (k) => k, touch: true, size: () => ({}), sound() {} }, V = SPICE.Stage.view(lv.stage);
        try { const v = V.mount(host, lv, api), s = V.sheet(sheet, lv, api); v.update(w); s.update(w, null); v.destroy(); return E.judge(lv, w).passed ? 'passed' : ''; } catch (e) { return String(e); } finally { host.remove(); } }, [id, work]);
      check(!said, name + ' ' + id + ' with the save ' + JSON.stringify(work) + ': ' + said);
    }
    await ctx.close();
  }
  await browser.close();
  console.log('e2e-fpga: ' + ok + ' passed, ' + bad + ' failed');
  process.exit(bad ? 1 : 0);
})();
