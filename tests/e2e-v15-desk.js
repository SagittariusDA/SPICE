#!/usr/bin/env node
// SPICE — browser checks for what the v1.5 play test with the mouse found (tier 5, 1440 × 900 unless a check says other).
//   node tests/e2e-v15-desk.js [--shots=<folder>] [--only=space,undo,why,list,keys,card,texts] [-v]      SPICE_DIST=<html>
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
//   space  the space bar is the clock after a click on 重新上电, on a row of the 步骤表, on 按位, and with nothing focused; who
//          came to a button with Tab presses the button; in the 网表 it types a space; a level without a clock is as before
//   undo   Ctrl+Z over several changes (a deletion with 18 wires, a move, 清空, a new part), Ctrl+Y and Ctrl+Shift+Z back; the
//          memory of the board stays; in the 网表 the keys belong to the text; nothing left to undo is said
//   why    a step that ends unknown says why: the selector loop in seq-2, the narrow pulse in seq-3; a wrong value has no reason
//   list   the level list opens at the level just left, or at the next one, in the middle of the window
//   keys   the 步骤表 is one stop of the Tab key, ↑ ↓ Home End go through it; the board shows its frame when Tab reaches it
//   card   the red card starts as the strip when it would lie on the lamp it speaks of; the strip shows what went wrong
//   texts  重新上电 has its words from 1280 × 720 on; a part no level offers yet says so; the bracket of DI is whole
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const D = require('./fixtures/board-driver.js');

const DIST = path.resolve(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html'));
const BASE = pathToFileURL(DIST).href;
const VERBOSE = process.argv.includes('-v');
const SHOTS = (process.argv.find(a => a.indexOf('--shots=') === 0) || '').slice(8);
const ONLY = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7).split(',').filter(Boolean);
const T = id => '[data-testid="' + id + '"]';
const sleep = ms => new Promise(r => setTimeout(r, ms));
let passed = 0, failed = 0;
const failures = [];
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  failed++;
  const line = msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '');
  failures.push(line); console.log('  FAIL ' + line);
  return false;
}
const section = name => console.log('\n# ' + name);

async function open(browser, w, hh, flags) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w || 1440, height: hh || 900 }, deviceScaleFactor: SHOTS ? 2 : 1 });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t))) problems.push(m.type() + ': ' + t); });
  page.on('pageerror', e => problems.push('pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push('request: ' + u); });
  await page.goto(BASE + '?' + (flags || 'unlockall=1&nostory=1&fast=1'));
  await page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS));
  const P = await D.pointer(page, false);
  return { ctx, page, problems, P, async done(tag) { check(!problems.length, tag + ': no errors, warnings or network requests', problems); await ctx.close(); } };
}
const dbg = (o, fn, arg) => o.page.evaluate(fn, arg);
const level = async (o, id) => { await dbg(o, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id); await sleep(300); };
const solution = async (o, id) => { await dbg(o, id => { SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === id).solution))); }, id); await sleep(200); };
const io = o => dbg(o, () => { const s = SPICE.UI.debug.state(); return { in: s.inputs, out: s.outputs }; });
const at = (o, id) => dbg(o, id => { const e = SPICE.UI.debug.editor(), c = e.compById.get(id), q = e.worldToClient(c.x, c.y); return { x: q.x, y: q.y }; }, id);
const board = o => dbg(o, () => { const c = SPICE.UI.debug.getCircuit(); return JSON.stringify([c.comps.map(k => [k.id, k.type, k.x, k.y]).sort(), c.wires.map(w => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('-')).sort()]); });
const counts = o => dbg(o, () => { const c = SPICE.UI.debug.getCircuit(); return [c.comps.length, c.wires.length]; });
const toast = o => dbg(o, () => { const t = document.querySelector('.toast'); return t ? t.querySelector('span').textContent : null; });
const shot = async (o, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await sleep(150); await o.page.screenshot({ path: path.join(SHOTS, 'v15-desk-' + name + '.png') }); };

// ------------------------------------------------------------------ space
async function space(browser) {
  section('space: the clock on the space bar');
  const o = await open(browser), K = o.page.keyboard;
  // a register that stores 5: LD = 1, D = 0101; each press of the space bar is one rising edge
  const tick = async (label, want) => {
    await K.down(' '); await sleep(90);
    const down = await io(o);
    await K.up(' '); await sleep(90);
    const up = await io(o);
    check(down.in.CLK === (want ? 1 : 0) && up.in.CLK === 0, label + (want ? ': Space is the clock (1 while it is held, then 0)' : ': Space is not the clock'), [down.in.CLK, up.in.CLK]);
    return up;
  };
  await level(o, 'seq-4'); await solution(o, 'seq-4');
  await tick('just entered, nothing focused', true);
  for (const n of ['IN:LD', 'IN:D2', 'IN:D0']) { const p = await at(o, n); await o.page.mouse.click(p.x, p.y); await sleep(50); }
  await o.page.click(T('repower')); await sleep(150);
  check((await io(o)).out.Q0 === 'X', '重新上电: Q is not known', (await io(o)).out);
  const a = await tick('after a click on 重新上电', true);
  check(a.out.Q2 === 1 && a.out.Q1 === 0 && a.out.Q0 === 1, '… and it stores 5 at the first press', a.out);
  await o.page.click(T('truth-row-3')); await sleep(150);
  const r3 = await dbg(o, () => SPICE.LEVELS.find(l => l.id === 'seq-4').tests[3].inputs);
  await tick('after a click on row 3 of the 步骤表', true);
  const s = await io(o);
  check(['LD', 'D3', 'D2', 'D1', 'D0'].every(n => (s.in[n] || 0) === (r3[n] || 0)), '… and does not replay the row', s.in);
  await o.page.click(T('truth-mode-bits')); await sleep(120);
  await tick('after a click on 按位', true);
  check(await dbg(o, () => document.querySelector('[data-testid=truth-mode-bits]').getAttribute('aria-pressed')) === 'true', '… and 按位 stays chosen');
  await o.page.click(T('truth-mode-num')); await sleep(100);
  // the failed run leaves CLK at 1 and the focus on 运行测试
  await dbg(o, () => { const L = SPICE.LEVELS.find(l => l.id === 'seq-4'); SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(L.wrong[1].circuit))); }); await sleep(150);
  await o.page.click(T('run')); await sleep(700);
  await tick('after a failed run', true);
  // Tab to a button: Space presses it
  await solution(o, 'seq-4');
  let n = 0;
  for (; n < 60; n++) { await K.press('Tab'); if (await dbg(o, () => (document.activeElement.dataset || {}).testid) === 'repower') break; }
  check(n < 60, 'Tab reaches 重新上电', n);
  await K.press(' '); await sleep(150);
  check((await io(o)).in.CLK === 0 && /重新上电/.test(await toast(o) || ''), 'Space on a button reached with Tab presses that button', await toast(o));
  // in the 网表 a space is a space
  await o.page.click(T('netlist-input')); await sleep(80);
  const t0 = await dbg(o, () => document.querySelector('[data-testid=netlist-input]').value);
  await K.press('End'); await K.press(' '); await sleep(120);
  const t1 = await dbg(o, () => document.querySelector('[data-testid=netlist-input]').value);
  check(t1.length === t0.length + 1 && (await io(o)).in.CLK === 0, 'in the 网表 Space types a space', [t0.length, t1.length]);
  // no clock: as before
  await level(o, 'gate-5'); await o.page.click(T('truth-row-2')); await sleep(80);
  await o.page.click(T('truth-row-1')); await sleep(80);
  const i0 = (await io(o)).in; await K.press(' '); await sleep(100);
  check(JSON.stringify((await io(o)).in) === JSON.stringify(i0), 'a level without a clock: Space on a clicked row sets that row, as before', (await io(o)).in);
  await o.done('space');
}

// ------------------------------------------------------------------ undo
async function undo(browser) {
  section('undo: Ctrl+Z and Ctrl+Y');
  const o = await open(browser), K = o.page.keyboard;
  await level(o, 'seq-7'); await solution(o, 'seq-7');
  const S0 = await board(o), n0 = await counts(o);
  // the memory of the board: ACC = 6
  for (const n of ['IN:LD', 'IN:B2', 'IN:B1']) { const p = await at(o, n); await o.page.mouse.click(p.x, p.y); await sleep(40); }
  await K.down(' '); await sleep(60); await K.up(' '); await sleep(80);
  const acc = await io(o);
  check(acc.out.Q2 === 1 && acc.out.Q1 === 1 && acc.out.Q0 === 0, 'ACC holds 6', acc.out);
  // one wrong Delete: REG4 and its wires
  const reg = await dbg(o, () => SPICE.UI.debug.getCircuit().comps.find(c => c.type === 'REG4').id);
  const p = await at(o, reg); await o.page.mouse.click(p.x, p.y); await sleep(80); await K.press('Delete'); await sleep(200);
  const n1 = await counts(o);
  check(n1[0] === n0[0] - 1 && n1[1] <= n0[1] - 15, 'Delete on REG4 takes it and its ' + (n0[1] - n1[1]) + ' wires', [n0, n1]);
  const S1 = await board(o);
  // … then a move by the arrow keys (one change), a new part, 清空
  const m = await dbg(o, () => SPICE.UI.debug.getCircuit().comps.find(c => c.type === 'NOR').id);
  const q = await at(o, m); await o.page.mouse.click(q.x, q.y); await sleep(60);
  for (let i = 0; i < 2; i++) { await K.press('ArrowDown'); await sleep(30); }
  await sleep(100);
  const S2 = await board(o);
  check(S2 !== S1, 'the arrow keys move a part');
  await o.page.click(T('palette-NOT')); await sleep(200);
  const S3 = await board(o);
  await o.page.click(T('clear')); await sleep(200);
  check((await counts(o))[0] === 0, '清空');
  const go = async k => { await K.press(k); await sleep(120); return board(o); };
  check(await go('Control+z') === S3, 'Ctrl+Z: 清空 is taken back');
  check(await go('Control+z') === S2, 'Ctrl+Z: the new part is gone');
  check(await go('Control+z') === S1, 'Ctrl+Z: the part is where it was before the arrow keys (one change)');
  await sleep(5200);   // the toast of the deletion is long gone
  check(await go('Control+z') === S0, 'Ctrl+Z: REG4 and all its wires are back, long after 撤销 is gone', await counts(o));
  const back = await io(o);
  check(back.in.LD === 1 && ['Q3', 'Q2', 'Q1', 'Q0', 'Z'].every(x => back.out[x] === 'X' || back.out[x] === acc.out[x]), 'the switches stay, and the board goes on with what it still knew', back);
  check(await go('Control+y') === S1, 'Ctrl+Y does it again');
  check(await go('Control+Shift+z') === S2, 'Ctrl+Shift+Z does the next one');
  check(await go('Control+z') === S1 && await go('Control+z') === S0, 'and Ctrl+Z goes back once more');
  // a new change forgets what could be done again
  await o.page.click(T('palette-NOT')); await sleep(200);
  const S4 = await board(o);
  check(await go('Control+y') === S4 && /没有可以重做/.test(await toast(o) || ''), 'after a new change there is nothing to do again, and it says so', await toast(o));
  // to the very beginning: the board the level was opened with
  await go('Control+z'); await go('Control+z');
  check((await counts(o))[0] === 0, 'the first board of this visit is the empty one', await counts(o));
  await go('Control+z');
  check(/没有可以撤销/.test(await toast(o) || ''), 'then there is nothing left, and it says so', await toast(o));
  // in the 网表 the keys belong to the text
  await solution(o, 'seq-7');
  const S5 = await board(o);
  await o.page.click(T('netlist-input')); await K.press('Control+End'); await K.type('* x'); await sleep(200);
  await K.press('Control+z'); await sleep(300);
  check(await board(o) === S5, 'Ctrl+Z in the 网表 is the text\'s own');
  // another level: a history of its own
  await level(o, 'seq-1'); await o.page.mouse.click(500, 700); await K.press('Control+z'); await sleep(120);
  check((await counts(o))[0] === 0 && /没有可以撤销/.test(await toast(o) || ''), 'another level begins with nothing to undo', [await counts(o), await toast(o)]);
  await o.done('undo');
}

// ------------------------------------------------------------------ why
async function why(browser) {
  section('why: a step that ends unknown');
  const o = await open(browser);
  const run = async (id, circuit) => {
    await level(o, id);
    await dbg(o, c => SPICE.UI.debug.setCircuit(c), circuit); await sleep(150);
    await o.page.click(T('run')); await sleep(700);
    return dbg(o, () => { const f = document.querySelector('[data-testid=fail-message]'); return f && !f.hidden ? { d: f.querySelector('.d').textContent, compact: f.classList.contains('compact') } : null; });
  };
  const wrong = (id, k) => dbg(o, ([id, k]) => JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === id).wrong[k].circuit)), [id, k]);
  const loop = await dbg(o, () => SPICE.LEVELS.find(l => l.id === 'seq-2').wrong.findIndex(w => /选择器回路/.test(w.why)));
  const a = await run('seq-2', await wrong('seq-2', loop));
  check(a && /^第 5 步：Q 应为 1，实际是 \?（未知）。E 变成 0 的那一瞬间，回路里的信号开始来回翻转，一直停不下来，所以这个值没能存住。$/.test(a.d) && !a.compact, 'seq-2, a selector loop of AND, OR, NOT: the card says what happened as E changed', a);
  await shot(o, 'why-seq-2');
  const pulse = await dbg(o, () => SPICE.LEVELS.find(l => l.id === 'seq-3').wrong.findIndex(w => /窄脉冲/.test(w.why)));
  const b = await run('seq-3', await wrong('seq-3', pulse));
  check(b && /。X\d+ 的输入还没稳定就又变了，电路来不及看清，所以结果未知。$/.test(b.d), 'seq-3, a pulse shorter than the latch: the card says so', b);
  const c = await run('seq-2', await wrong('seq-2', 0));
  check(c && /实际是 [01]$/.test(c.d), 'a value that is wrong but known has no such sentence', c);
  await o.done('why');
}

// ------------------------------------------------------------------ list
async function list(browser) {
  section('list: where the level list opens');
  for (const [w, hh] of [[1440, 900], [1280, 720], [1024, 768]]) {
    const o = await open(browser, w, hh, 'nostory=1&fast=1');
    // seq-1 … seq-3 passed: seq-4 comes next
    await dbg(o, () => {
      const done = {}; SPICE.LEVELS.forEach(l => { if (l.tier !== 'seq' || l.num < 4) done[l.id] = { stars: 3, metrics: {} }; });
      localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, done, circuits: {}, seen: {}, hints: {}, settings: {} }));
    });
    await o.page.reload(); await o.page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug));
    const middle = id => dbg(o, id => { const r = document.querySelector('[data-testid="level-' + id + '"]').getBoundingClientRect(), t = document.querySelector('[data-testid="level-' + id + '"]').closest('.tier').getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight, max: document.documentElement.scrollHeight - innerHeight, y: Math.round(scrollY), tier: Math.round(t.top) }; }, id);
    const mid = m => m.top >= 0 && m.bottom <= m.h && (Math.abs((m.top + m.bottom) / 2 - m.h / 2) < 40 || m.y >= m.max - 2 || m.y <= 2);
    await o.page.click(T('open-levels')); await sleep(300);
    const a = await middle('seq-4');
    check(mid(a), w + ' × ' + hh + ', from the title: the next level (seq-4) is in the middle', a);
    if (w === 1440) await shot(o, 'list-next');
    await o.page.click(T('level-seq-4')); await sleep(400); await dbg(o, () => SPICE.UI.debug.closeOverlays());
    await o.page.click(T('back')); await sleep(300);
    check(mid(await middle('seq-4')), w + ' × ' + hh + ', back from seq-4: it is in the middle', await middle('seq-4'));
    await o.page.locator(T('level-gate-2')).scrollIntoViewIfNeeded(); await o.page.click(T('level-gate-2')); await sleep(400); await dbg(o, () => SPICE.UI.debug.closeOverlays());
    await o.page.click(T('back')); await sleep(300);
    check(mid(await middle('gate-2')), w + ' × ' + hh + ', back from an old level: that one is, not the next', await middle('gate-2'));
    await o.done('list ' + w);
  }
}

// ------------------------------------------------------------------ keys
async function keys(browser) {
  section('keys: Tab, the 步骤表 and the board');
  const o = await open(browser), K = o.page.keyboard;
  await level(o, 'seq-6'); await solution(o, 'seq-6');
  const focus = () => dbg(o, () => { const a = document.activeElement; return a.tagName === 'CANVAS' ? 'canvas' : (a.dataset && a.dataset.testid) || a.tagName; });
  const seen = [];
  for (let i = 0; i < 40; i++) { await K.press('Tab'); const f = await focus(); seen.push(f); if (f === 'canvas') break; }
  check(seen[seen.length - 1] === 'canvas' && seen.length <= 24, 'Tab reaches the board after ' + seen.length + ' presses (it was 40)', seen);
  check(seen.filter(f => /^truth-row/.test(f)).length === 1, 'the 步骤表 is one stop', seen.filter(f => /^truth-row/.test(f)));
  check(await dbg(o, () => SPICE.UI.debug.editor()._kbdFocus === true), 'the board shows its frame as soon as Tab reaches it');
  await shot(o, 'board-focus');
  for (let i = 0; i < 40 && !/^truth-row/.test(await focus()); i++) await K.press('Shift+Tab');
  check(await focus() === 'truth-row-0', 'Shift+Tab comes back to the first row', await focus());
  await K.press('ArrowDown'); await K.press('ArrowDown');
  check(await focus() === 'truth-row-2', '↓ ↓ goes to row 2', await focus());
  await K.press('Enter'); await sleep(120);
  check(await dbg(o, () => document.querySelector('[data-testid=truth-row-2]').classList.contains('live')), 'Enter replays to that row');
  await K.press('End');
  const last = await dbg(o, () => 'truth-row-' + (SPICE.LEVELS.find(l => l.id === 'seq-6').tests.length - 1));
  check(await focus() === last, 'End goes to the last row', await focus());
  check(await dbg(o, t => { const r = document.querySelector('[data-testid=' + t + ']').getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight; }, last), '… and brings it into view');
  await K.press('ArrowUp'); await K.press('Tab'); await K.press('Shift+Tab');
  check(await focus() === last.replace(/\d+$/, d => String(d - 1)), 'the row one left is the stop', await focus());
  await K.press('Home');
  check(await focus() === 'truth-row-0', 'Home goes to the first', await focus());
  // the mouse shows no frame
  await o.page.mouse.click(720, 300); await sleep(100);
  check(await dbg(o, () => SPICE.UI.debug.editor()._kbdFocus === false), 'a click on the board shows no frame');
  await o.done('keys');
}

// ------------------------------------------------------------------ card
async function card(browser) {
  section('card: the red card and the lamp it speaks of');
  for (const [w, hh] of [[1280, 720], [1024, 768], [1440, 900]]) {
    const o = await open(browser, w, hh);
    await level(o, 'seq-7');
    const k = await dbg(o, () => SPICE.LEVELS.find(l => l.id === 'seq-7').wrong.findIndex(x => /Z 接了 ALU4 的 Z/.test(x.why)));
    await dbg(o, k => SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'seq-7').wrong[k].circuit))), k); await sleep(200);
    await o.page.click(T('run')); await sleep(800);
    const r = await dbg(o, () => {
      const f = document.querySelector('[data-testid=fail-message]'), a = f.getBoundingClientRect(), d = f.querySelector('.d'), t = f.querySelector('.t');
      const q = SPICE.UI.debug.targetRect('output:Z');
      return { compact: f.classList.contains('compact'), toggle: f.querySelector('.tg').getClientRects().length > 0, text: d.textContent, cut: d.scrollWidth > d.clientWidth + 1, title: !!t.getClientRects().length,
        over: q.x < a.right && q.x + q.w > a.left && q.y < a.bottom && q.y + q.h > a.top };
    });
    check(!r.over, w + ' × ' + hh + ': the card does not lie on Z', r);
    check(r.text === '第 12 步：Z 应为 0，实际是 1' && !r.cut, w + ' × ' + hh + ': what went wrong is there in full', r);
    await shot(o, 'card-' + w);
    // the strip leaves the switch values out (they stand in the line below); it has all it says in view, so nothing to open
    if (r.compact) check(!r.title && r.toggle === false, w + ' × ' + hh + ': the strip is short, and there is nothing to open', r);
    else check(r.title && r.toggle === true, w + ' × ' + hh + ': the open card has its title and can be folded', r);
    await o.done('card ' + w);
  }
}

// ------------------------------------------------------------------ texts
async function texts(browser) {
  section('texts: words that were missing or cut');
  for (const [w, hh] of [[1280, 720], [1440, 900], [1366, 768]]) {
    const o = await open(browser, w, hh);
    await level(o, 'seq-7');
    const b = await dbg(o, () => { const r = document.querySelector('[data-testid=repower]'), l = r.querySelector('.lbl'), run = document.querySelector('[data-testid=run]'), rr = run.querySelector('.lbl');
      const tb = document.querySelector('.toolbar').getBoundingClientRect(); return { word: l.getClientRects().length > 0 && l.scrollWidth <= l.clientWidth + 1 || l.getClientRects().length === 1, h: r.getBoundingClientRect().height, run: rr.getClientRects().length, right: run.getBoundingClientRect().right <= tb.right, cut: r.scrollWidth > r.clientWidth + 1 }; });
    check(b.word && !b.cut && b.run === 1 && b.right, w + ' × ' + hh + ': 重新上电 has its words, 运行测试 is whole', b);
    if (w === 1280) await shot(o, 'toolbar-1280');
    await o.done('toolbar ' + w);
  }
  const o = await open(browser);
  for (const [id, later] of [['seq-1', false], ['seq-5', false], ['seq-6', false], ['seq-7', true], ['spi-4', false], ['spi-5', false], ['cpu-1', true]]) {
    await level(o, id); await solution(o, id); await o.page.click(T('run'));
    await o.page.waitForSelector(T('result-pass')); await sleep(300);
    const t = await dbg(o, () => { const b = document.querySelector('.res-unlock .later'); return b ? b.textContent : null; });
    check(later ? /后面的关卡/.test(t || '') : t === null, id + ': ' + (later ? 'the new part is for a later tier, and the card says so' : 'no promise of fixed use on a later board'), t);
    if (id === 'seq-6') {
      check(await o.page.isVisible(T('practice')) && !await o.page.isVisible('.res-unlock .stored'), 'RAM2 is available in practice');
      const parts = await dbg(o, () => SPICE.LEVELS.filter(l => l.parent === 'seq-6').map(l => l.palette.includes('RAM2')));
      check(parts.length === 2 && parts.every(Boolean), 'both exercises actually use RAM2');
    }
    if (id.startsWith('spi-')) check(await o.page.isVisible('.res-unlock .stored'), id + ': the part is kept in the manual');
    if (id === 'seq-7') await shot(o, 'part-later');
    await dbg(o, () => SPICE.UI.debug.closeOverlays());
  }
  await level(o, 'seq-6');
  const cuts = await dbg(o, () => SPICE.UI.debug.editor()._groupMarks().map(m => [m.name, m.cuts.length, Math.round(m.x)]));
  check(cuts.every(c => c[1] === 0), 'seq-6: the brackets of DI and DO are whole', cuts);
  await shot(o, 'seq-6-empty');
  const mux = await dbg(o, () => SPICE.LIB.MUX.desc);
  check(/0 脚/.test(mux) && /1 脚/.test(mux), 'the MUX card names the inputs as they are marked on the board', mux);
  await o.done('texts');
}

(async () => {
  const PARTS = { space, undo, why, list, keys, card, texts };
  const browser = await chromium.launch();
  try {
    for (const k of Object.keys(PARTS)) {
      if (ONLY.length && !ONLY.includes(k)) continue;
      try { await PARTS[k](browser); } catch (e) { check(false, k + ' threw', String(e && e.stack || e).slice(0, 900)); }
    }
  } finally { await browser.close(); }
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  failures.forEach(f => console.log('  - ' + f));
  process.exit(failed ? 1 : 0);
})();
