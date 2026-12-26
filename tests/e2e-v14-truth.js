#!/usr/bin/env node
// SPICE：静电纪元 — v1.4 browser checks for the 真值表 by numbers (work item E2: level.groups, 「按数 / 按位」, value
// labels, the status line) and for long tables (E3: level.showRows, the summary row, a failing row that the table
// did not show, the 2 s limit on 1024 rows, also with the CPU slowed down four times).
//   node tests/e2e-v14-truth.js [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
// It runs on a fixture build that it makes itself (tests/fixtures/v14-truth.js → dist/SPICE-v14-truth.html): six
// levels of the design (tools/design-v14/levels-v14.js) as side levels of add-3, so it needs no tier-4 level file.
// SPICE_DIST=<file> tests another build instead; that build must have the same levels under the fixture's ids.
// Fails on any console error, page error or network request that is not file:/data:/blob:.
'use strict';
const path = require('path');
const os = require('os');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const FX = require('./fixtures/v14-truth.js');

const VERBOSE = process.argv.includes('-v');
const LIMIT = 2000;                 // 「运行测试」: the verdict within 2 s of the press, for any table
const ID = FX.IDS;                  // design id → the id in the fixture build
const T = id => '[data-testid="' + id + '"]';

let passed = 0, failed = 0;
const failures = [], allProblems = [];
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
const loadavg = () => os.loadavg()[0].toFixed(1);
function watch(page, label) {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(label + ' console.error: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  allProblems.push(problems);
  return problems;
}
let BASE = '';
async function open(browser, w, h, touch, flags, label) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch });
  const page = await ctx.newPage();
  watch(page, label || (w + 'x' + h));
  // every <tr> the page ever makes is counted (E3: the table of a 1024-row level is never built in full)
  await page.addInitScript(() => {
    window.__tr = 0;
    const make = Document.prototype.createElement;
    Document.prototype.createElement = function (tag) { if (String(tag).toLowerCase() === 'tr') window.__tr++; return make.apply(this, arguments); };
  });
  await page.goto(BASE + '?' + (flags || 'unlockall=1&nostory=1'));
  await page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS));
  return { ctx, page, touch: !!touch };
}
const press = (P, sel) => (P.touch ? P.page.tap(sel) : P.page.click(sel));
// on a phone the level is three tabs: 电路 (main: the board and 「运行测试」), 任务 (info: the 真值表), 网表
async function tab(P, name) {
  if (!P.touch) return;
  const did = await P.page.evaluate(name => { const t = document.querySelector('.lv-tabs .tab-' + name); if (!t || t.getAttribute('aria-selected') === 'true') return false; t.click(); return true; }, name);
  if (did) await sleep(220);
}
async function goto(P, id) {
  await P.page.evaluate(id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id);
  await sleep(350);
  await tab(P, 'info');
}
const setCircuit = (P, id, which) => P.page.evaluate(([id, which]) => {
  const lv = SPICE.LEVELS.find(l => l.id === id);
  const c = which == null ? lv.solution : lv.wrong.find(w => w.why.indexOf(which) >= 0).circuit;
  return SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(c)));
}, [id, which == null ? null : which]);
async function mode(P, m) { await tab(P, 'info'); await press(P, T('truth-mode-' + m)); await sleep(120); }
// the table as it is on screen
const table = P => P.page.evaluate(() => {
  const tt = document.querySelector('[data-testid=truth] table.tt');
  const cells = tr => Array.from(tr.children).map(c => c.textContent);
  const body = Array.from(tt.querySelectorAll('tbody tr'));
  return {
    cls: tt.className,
    head: Array.from(tt.querySelectorAll('thead tr')).map(tr => Array.from(tr.children).map(c => ({ t: c.textContent, span: c.colSpan, cls: c.className }))),
    rows: body.filter(tr => /^truth-row-/.test(tr.dataset.testid || '')).map(tr => ({ i: +tr.dataset.testid.slice(10), cells: cells(tr), cls: tr.className, tds: Array.from(tr.children).map(c => c.className) })),
    trs: body.length,
    rest: (() => { const r = tt.querySelector('[data-testid=truth-rest]'); return r ? { text: r.children[0].textContent, mark: r.children[1].textContent, cls: r.className, last: r === body[body.length - 1], span: r.children[0].colSpan } : null; })(),
    note: document.querySelector('[data-testid=truth] .sec-h .note').textContent,
    modes: Array.from(document.querySelectorAll('[data-testid=truth] .tt-mode-b')).map(b => b.textContent + ':' + b.getAttribute('aria-pressed')),
    chip: document.querySelector('.live-chip').textContent.replace(/\s+/g, ' ').trim(),
  };
});
// the level's data and what the table should say, worked out from the tests alone (not with the game's own code)
const levelData = (P, id) => P.page.evaluate(id => {
  const lv = SPICE.LEVELS.find(l => l.id === id);
  const num = (g, v) => g.bits.reduce((s, b) => s * 2 + (v[b] ? 1 : 0), 0);
  const cols = names => { const out = []; names.forEach(n => { const g = (lv.groups || []).find(g => g.bits.includes(n)); const c = g || n; if (!out.includes(c)) out.push(c); }); return out; };
  const text = (c, v, bits) => typeof c === 'string' ? String(v[c] ? 1 : 0) : bits ? c.bits.map(b => v[b] ? 1 : 0).join('') : (c.labels && c.labels[num(c, v)] != null ? c.labels[num(c, v)] : String(num(c, v)));
  const ins = cols(lv.inputs), outs = cols(lv.outputs);
  const row = (i, bits) => ins.map(c => text(c, lv.tests[i].inputs, bits)).concat(outs.map(c => text(c, lv.tests[i].expected, bits)));
  const shown = lv.tests.length > 32 && lv.showRows ? lv.showRows : lv.tests.map((t, i) => i);
  return { n: lv.tests.length, showRows: lv.showRows || null, shown, inputs: lv.inputs, outputs: lv.outputs,
    ins: ins.map(c => typeof c === 'string' ? c : c.name), outs: outs.map(c => typeof c === 'string' ? c : c.name),
    insBits: ins.map(c => typeof c === 'string' ? c : c.bits[0] + '…' + c.bits[c.bits.length - 1]), outsBits: outs.map(c => typeof c === 'string' ? c : c.bits[0] + '…' + c.bits[c.bits.length - 1]),
    num: shown.map(i => row(i, false)), bits: shown.map(i => row(i, true)), tests: lv.tests.map(t => t.inputs) };
}, id);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// One run from the press on 「运行测试」 to its verdict: the result card with its last star lit, or the fail message.
// → { ms, card, kind: 'pass' | 'fail', maxTrs (the most rows the table had during the run), chips }
async function run(P) {
  const page = P.page;
  await tab(P, 'main');
  await page.evaluate(() => {
    const R = window.__run = { t0: 0, done: 0, card: 0, kind: '', maxTrs: 0, chips: [] };
    document.querySelector('[data-testid=run]').addEventListener('pointerdown', () => { R.t0 = performance.now(); }, { once: true, capture: true });
    let last = '';
    const tick = () => {
      R.maxTrs = Math.max(R.maxTrs, document.querySelectorAll('[data-testid=truth] tbody tr').length);
      const chip = document.querySelector('.run-chip'), txt = chip && !chip.hidden ? chip.textContent : '';
      if (txt && txt !== last) { last = txt; R.chips.push(txt); }
      if (R.t0) {
        const f = document.querySelector('[data-testid=fail-message]');
        if (f && !f.hidden) { R.kind = 'fail'; R.done = performance.now(); return; }
        const c = document.querySelector('[data-testid=result-pass]');
        if (c) {
          if (!R.card) R.card = performance.now();
          const an = c.getAnimations({ subtree: true }).filter(a => !(a.effect && a.effect.getTiming().iterations === Infinity));
          const stars = Array.from(c.querySelectorAll('.res-stars svg'));
          const lit = stars.length === 3 && stars.every(s => s.classList.contains('lit') ? Math.abs(+getComputedStyle(s).opacity - 1) < 0.002 : true);
          if (an.every(a => a.playState === 'finished' || a.playState === 'idle') && lit) { R.kind = 'pass'; R.done = performance.now(); return; }
        }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await press(P, T('run'));
  try { await page.waitForFunction(() => window.__run.done > 0, null, { timeout: 15000 }); } catch (e) { /* reported by the caller */ }
  await sleep(60);
  await tab(P, 'info');
  return page.evaluate(() => { const R = window.__run; return { ms: R.done ? Math.round(R.done - R.t0) : -1, card: R.card ? Math.round(R.card - R.t0) : 0, kind: R.kind, maxTrs: R.maxTrs, chips: R.chips }; });
}
// The rows of a text on screen (one string per row), for the last-row rule: a text of more than one row has at
// least three characters on its last row, punctuation and spaces not counted (tests/e2e-lastrow.js).
const textRows = (P, sel) => P.page.evaluate(sel => {
  const e = document.querySelector(sel);
  if (!e || !e.getClientRects().length) return null;
  const rows = [];
  const w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  const r = document.createRange();
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    for (let k = 0; k < n.data.length; k++) {
      r.setStart(n, k); r.setEnd(n, k + 1);
      const b = r.getClientRects()[0];
      if (!b || !b.width) continue;
      const mid = b.top + b.height / 2;
      let row = rows.find(x => Math.abs(x.mid - mid) < b.height / 2);
      if (!row) rows.push(row = { mid, s: '' });
      row.s += n.data[k];
    }
  }
  return rows.sort((a, b) => a.mid - b.mid).map(x => x.s);
}, sel);
const rowChars = row => [...row.replace(/[\s。，、；：？！（）「」“”…—=]/g, '')].length;
async function lastRowOk(P, what, sel) {
  const rows = await textRows(P, sel);
  if (!check(!!rows && rows.length > 0, what + ': the text is on screen', sel)) return;
  check(rows.length === 1 || rowChars(rows[rows.length - 1]) >= 3, what + ': no one or two characters alone on the last row', rows);
}
// nothing of the 真值表 sticks out sideways, and the page does not scroll sideways
const fit = P => P.page.evaluate(() => {
  const box = e => { const b = e.getBoundingClientRect(); return { l: Math.round(b.left * 10) / 10, r: Math.round(b.right * 10) / 10, w: b.width }; };
  const truth = document.querySelector('[data-testid=truth]'), wrap = truth.querySelector('.tt-wrap'), tt = wrap.querySelector('table');
  const tb = box(truth), wb = box(wrap);
  const out = [];
  Array.from(truth.querySelectorAll('.sec-h > *, th, td, .tt-tip')).forEach(e => { if (!e.getClientRects().length) return; const b = box(e); if (b.l < tb.l - 0.6 || b.r > tb.r + 0.6) out.push((e.className || e.tagName) + ' ' + b.l + '…' + b.r); });
  // a cell whose text is wider than the cell (it would be cut or would run into its neighbour)
  const tight = Array.from(tt.querySelectorAll('th, td')).filter(c => c.scrollWidth > c.clientWidth + 1).map(c => c.textContent);
  const wraps = Array.from(tt.querySelectorAll('tbody tr')).filter(tr => tr.getBoundingClientRect().height > 34).length;
  const chip = document.querySelector('.live-chip'), cw = document.querySelector('.canvas-wrap');
  return { doc: document.documentElement.scrollWidth, body: document.body.scrollWidth, vw: innerWidth, truth: tb, wrapW: wrap.clientWidth, tableW: tt.scrollWidth, wrapScroll: wrap.scrollWidth, out, tight, wraps,
    chip: chip && chip.getClientRects().length ? { l: chip.getBoundingClientRect().left, r: chip.getBoundingClientRect().right, h: chip.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(chip).lineHeight), cl: cw.getBoundingClientRect().left, cr: cw.getBoundingClientRect().right } : null };
});

async function main() {
  const dist = process.env.SPICE_DIST || FX.make();
  BASE = pathToFileURL(dist).href;
  const browser = await chromium.launch();
  console.log('build: ' + path.relative(path.resolve(__dirname, '..'), dist) + '  (load ' + loadavg() + ')');
  const A1 = ID['alu-1'], A3 = ID['alu-3'], A3X = ID['alu-3x'], A4 = ID['alu-4'], A5 = ID['alu-5'], A6 = ID['alu-6'], A7 = ID['alu-7'];
  const times = [];
  try {
    // ------------------------------------------------------------------------------------------ A
    section('A: grouped columns, 按数 / 按位 (1440×900)');
    {
      const P = await open(browser, 1440, 900, false);
      try {
        // alu-1: A 9, B 7, CIN 1 | S 17
        await goto(P, A1);
        const d = await levelData(P, A1);
        check(d.n === 512 && d.showRows && d.showRows.length === 16, 'alu-1 has 512 tests and 16 showRows', [d.n, d.showRows && d.showRows.length]);
        let t = await table(P);
        check(same(t.modes, ['按数:true', '按位:false']), 'a level with groups has the 「按数 / 按位」 switch, 按数 first', t.modes);
        check(same(t.head[0].map(c => [c.t, c.span]), [['输入', 3], ['期望', 1], ['实际', 1], ['', 1]]), 'alu-1: 输入 spans A, B and CIN; 期望 and 实际 one column each (S)', t.head[0]);
        check(same(t.head[1].map(c => c.t), ['A', 'B', 'CIN', 'S', 'S', '']), 'alu-1: one column per number: A B CIN | S | S', t.head[1].map(c => c.t));
        check(same(t.rows.map(r => r.i), d.showRows), 'alu-1: the rows are the level\'s showRows, in its order', t.rows.map(r => r.i));
        check(same(t.rows.map(r => r.cells.slice(0, 4)), d.num), 'alu-1: every row shows its numbers in decimal', t.rows.slice(0, 3));
        const r97 = t.rows.find(r => r.cells[0] === '9' && r.cells[1] === '6' && r.cells[2] === '0');
        check(!!r97 && r97.cells[3] === '15', 'alu-1: the row A 9, B 6, CIN 0 expects S 15', r97);
        const r1515 = t.rows.find(r => r.cells[0] === '15' && r.cells[1] === '15' && r.cells[2] === '1');
        check(!!r1515 && r1515.cells[3] === '31', 'alu-1: the row A 15, B 15, CIN 1 expects S 31', r1515);
        // 按位
        await mode(P, 'bits');
        t = await table(P);
        check(same(t.modes, ['按数:false', '按位:true']), '按位 is pressed after a click on it', t.modes);
        check(same(t.head[1].map(c => c.t), d.insBits.concat(d.outsBits, d.outsBits, [''])), '按位: a group\'s heading names its first and last signal (A3…A0, COUT…S0)', t.head[1].map(c => c.t));
        check(same(t.rows.map(r => r.cells.slice(0, 4)), d.bits), '按位: every number is shown as its bits, MSB first (1001)', t.rows.slice(0, 3));
        check(t.rows.length === 16 && t.rest && t.rest.text === '其余 496 行', '按位: the same 16 rows and the summary row', [t.rows.length, t.rest]);
        // the choice stays for the next level, and goes back
        await goto(P, A4);
        t = await table(P);
        check(same(t.modes, ['按数:false', '按位:true']) && t.rows[5].cells[0] === '01', 'the 按位 choice is kept on the next level', [t.modes, t.rows[5]]);
        await mode(P, 'num');
        t = await table(P);
        const d4 = await levelData(P, A4);
        check(same(t.head[1].map(c => c.t), ['A', 'B', 'P', 'P', '']) && same(t.rows.map(r => r.cells.slice(0, 3)), d4.num), 'alu-4 (16 rows): A B | P in decimal, e.g. 3 × 3 = 9', t.rows[15]);
        check(t.rows.length === 16 && t.rest === null && t.note === '16 行测试', 'alu-4: all 16 rows and no summary row', [t.rows.length, t.rest, t.note]);
        check(t.rows[15].cells.slice(0, 3).join() === '3,3,9', 'alu-4: the last row reads 3 3 9', t.rows[15].cells);
      } catch (e) { check(false, 'A threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ B
    section('B: value labels, signals outside a group, the status line');
    {
      const P = await open(browser, 1440, 900, false);
      try {
        await goto(P, A6);
        const d = await levelData(P, A6);
        let t = await table(P);
        check(same(t.head[1].map(c => c.t), ['F', 'A', 'B', 'CIN', 'Y', 'COUT', 'Y', 'COUT', '']), 'alu-6: F is one column; A, B, CIN, Y and COUT are columns as before', t.head[1].map(c => c.t));
        check(same(t.rows.map(r => r.cells.slice(0, 6)), d.num) && t.rows.length === 32 && !t.rest, 'alu-6: 32 rows, all shown; F shows its label, the other columns 0 / 1', t.rows[0]);
        check(same([0, 8, 16, 24].map(i => t.rows[i].cells[0]), ['与', '或', '加', '加非B']), 'alu-6: F reads 与, 或, 加, 加非B (labels in place of 0 1 2 3)', [0, 8, 16, 24].map(i => t.rows[i].cells[0]));
        check(t.rows.every(r => r.cells.slice(1, 6).every(c => c === '0' || c === '1')), 'alu-6: every signal outside a group is 0 or 1');
        check(t.rows[0].tds.slice(1, 4).every(c => /^v[01]$/.test(c)), 'alu-6: those cells keep their classes (v0 / v1)', t.rows[0].tds);
        check(/^F=与 A=0 B=0 CIN=0 → Y=/.test(t.chip), 'alu-6: the status line reads F=与 A=0 B=0 CIN=0 → …', t.chip);
        await setCircuit(P, A6);
        await press(P, T('truth-row-27'));   // F 加非B (11), A 0, B 1, CIN 1 → 0 + 0 + 1
        await sleep(120);
        t = await table(P);
        check(t.chip === 'F=加非B A=0 B=1 CIN=1 → Y=1 COUT=0', 'alu-6: a tap on a row sets the switches; the status line reads F=加非B A=0 B=1 CIN=1 → Y=1 COUT=0', t.chip);
        await mode(P, 'bits');
        t = await table(P);
        check(t.chip === 'F=11 A=0 B=1 CIN=1 → Y=1 COUT=0' && t.rows[27].cells[0] === '11', 'alu-6, 按位: F reads 11 in the table and in the status line', [t.chip, t.rows[27].cells]);
        await mode(P, 'num');

        // alu-7: labels and numbers together
        await goto(P, A7);
        const d7 = await levelData(P, A7);
        t = await table(P);
        check(same(t.head[1].map(c => c.t), ['F', 'A', 'B', 'C', 'Y', 'Z', 'C', 'Y', 'Z', '']), 'alu-7: F A B | C Y Z | C Y Z', t.head[1].map(c => c.t));
        check(same(t.rows.map(r => r.cells.slice(0, 6)), d7.num), 'alu-7: F by label, A, B and Y in decimal, C and Z as 0 / 1', t.rows[4]);
        check(same(t.rows[4].cells.slice(0, 6), ['加', '9', '7', '1', '0', '1']), 'alu-7: the row 加 9 7 expects C 1, Y 0, Z 1', t.rows[4].cells);

        // alu-1: the status line by numbers, and a row tap sets all nine switches
        await goto(P, A1);
        await setCircuit(P, A1);
        const d1 = await levelData(P, A1);
        const i88 = d1.showRows.find(i => { const v = d1.tests[i]; return v.A3 === 1 && !v.A2 && !v.A1 && !v.A0 && v.B3 === 1 && !v.B2 && !v.B1 && !v.B0 && !v.CIN; });
        await press(P, T('truth-row-' + i88));
        await sleep(120);
        t = await table(P);
        check(t.chip === 'A=8 B=8 CIN=0 → S=16', 'alu-1: the status line reads A=8 B=8 CIN=0 → S=16', t.chip);
        const st = await P.page.evaluate(() => SPICE.UI.debug.state());
        check(same(st.inputs, { A3: 1, A2: 0, A1: 0, A0: 0, B3: 1, B2: 0, B1: 0, B0: 0, CIN: 0 }), 'alu-1: the tap set every switch of the row', st.inputs);
        const live = t.rows.find(r => r.i === i88);
        check(/\blive\b/.test(live.cls) && live.cells[4] === '16', 'alu-1: that row is the live row and its 实际 reads 16', live);
        await mode(P, 'bits');
        t = await table(P);
        check(t.chip === 'A=1000 B=1000 CIN=0 → S=10000', 'alu-1, 按位: the status line reads A=1000 B=1000 CIN=0 → S=10000', t.chip);
        await mode(P, 'num');
        // no circuit: an open group reads Z, like an open lamp
        await P.page.evaluate(() => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
        await sleep(100);
        t = await table(P);
        check(/→ S=Z$/.test(t.chip), 'alu-1 with nothing connected: S reads Z', t.chip);
      } catch (e) { check(false, 'B threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ C
    section('C: long tables: showRows and the summary row; the page never holds 1024 rows');
    {
      const P = await open(browser, 1440, 900, false);
      try {
        const before = await P.page.evaluate(() => window.__tr);
        await goto(P, A7);
        const d = await levelData(P, A7);
        let t = await table(P);
        check(d.n === 1024 && d.showRows.length === 16, 'alu-7 has 1024 tests and 16 showRows', [d.n, d.showRows.length]);
        check(t.trs === 17 && t.rows.length === 16 && same(t.rows.map(r => r.i), d.showRows), 'alu-7: 16 rows (the showRows, in order) and one summary row', [t.trs, t.rows.map(r => r.i)]);
        check(t.rest && t.rest.text === '其余 1008 行' && t.rest.last && t.rest.mark === '' && t.rest.span === 9, 'alu-7: the summary row is last and reads 「其余 1008 行」', t.rest);
        check(t.note === '1024 行测试', 'alu-7: the heading still says 1024 行测试', t.note);
        const made = (await P.page.evaluate(() => window.__tr)) - before;
        check(made <= 40, 'opening alu-7 made at most 40 table rows (not 1024)', made);
        // tapping the summary row does nothing
        const in0 = (await P.page.evaluate(() => SPICE.UI.debug.state())).inputs;
        await press(P, T('truth-rest'));
        await sleep(80);
        check(same((await P.page.evaluate(() => SPICE.UI.debug.state())).inputs, in0), 'a click on the summary row changes no switch');
        // a row tap sets all ten switches
        await press(P, T('truth-row-' + d.showRows[4]));
        await sleep(100);
        const st = await P.page.evaluate(() => SPICE.UI.debug.state());
        check(same(st.inputs, d.tests[d.showRows[4]]), 'alu-7: a tap on a row sets all ten switches', st.inputs);
        t = await table(P);
        check(/^F=加 A=9 B=7 → /.test(t.chip), 'alu-7: the status line reads F=加 A=9 B=7 → …', t.chip);
        // alu-3: no output group
        await goto(P, A3);
        t = await table(P);
        check(same(t.head[1].map(c => c.t), ['A', 'B', 'GT', 'EQ', 'LT', 'GT', 'EQ', 'LT', '']) && t.trs === 17 && t.rest.text === '其余 240 行' && t.note === '256 行测试', 'alu-3: A B | GT EQ LT, 16 rows and 「其余 240 行」', [t.head[1].map(c => c.t), t.trs, t.rest, t.note]);
        // alu-5: 64 rows and no showRows: every row is shown, as on a v1.3 table
        await goto(P, A5);
        t = await table(P);
        const d5 = await levelData(P, A5);
        check(d5.n === 64 && !d5.showRows && t.rows.length === 64 && t.trs === 64 && t.rest === null && t.note === '64 行测试', 'alu-5 (64 rows, no showRows): all 64 rows and no summary row', [d5.n, t.rows.length, t.rest]);
        check(same(t.head[1].map(c => c.t), ['A', 'B', 'P', 'P', '']) && t.rows[63].cells.slice(0, 3).join() === '15,3,45', 'alu-5: A B | P, the last row reads 15 3 45', t.rows[63].cells);
        await setCircuit(P, A5);
        const r5 = await run(P);
        t = await table(P);
        check(r5.kind === 'pass' && r5.ms <= LIMIT && t.rows.every(r => /\bpass\b/.test(r.cls)), 'alu-5: a passing run marks all 64 rows within 2 s', [r5.kind, r5.ms]);
        await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
      } catch (e) { check(false, 'C threw', String(e && e.stack || e)); }
      await P.ctx.close();
      const F = await open(browser, 1440, 900, false, 'fast=1&unlockall=1&nostory=1', 'fast');
      try {
        await goto(F, A7);
        await setCircuit(F, A7);
        const res = await F.page.evaluate(() => SPICE.UI.debug.run());
        await sleep(200);
        const t = await table(F);
        check(res && res.passed && res.rows.length === 1024, '?fast=1: the run checks all 1024 rows and passes', res && [res.passed, res.rows.length]);
        check(t.rest.text === '其余 1008 行全部通过' && t.rest.mark === '✓' && t.rows.every(r => /pass/.test(r.cls)), '?fast=1: the 16 rows and the summary row are marked', t.rest);
        const total = await F.page.evaluate(() => window.__tr);
        check(total <= 80, '?fast=1: opening and running alu-7 made at most 80 table rows in all', total);
      } catch (e) { check(false, 'C (fast) threw', String(e && e.stack || e)); }
      await F.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ D
    section('D: a passing run on alu-7 (1024 rows), real pacing, 1440×900 and 390×844');
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const P = await open(browser, w, h, touch);
      const tag = w + 'x' + h;
      try {
        let best = null, t = null;
        for (let k = 0; k < 3; k++) {
          await goto(P, A7);
          await setCircuit(P, A7);
          await sleep(200);
          const r = await run(P);
          console.log('  ' + tag + ' alu-7 pass: card at ' + r.card + ' ms, last star lit at ' + r.ms + ' ms (load ' + loadavg() + ')');
          if (!best || (r.ms > 0 && r.ms < best.ms)) { best = r; t = await table(P); }
          if (r.ms > 0 && r.ms <= LIMIT) break;
        }
        times.push([tag + ' alu-7 pass', best.ms]);
        check(best.kind === 'pass' && best.ms > 0 && best.ms <= LIMIT, tag + ': the verdict (the card with its last star lit) comes within 2 s of the press', best.ms);
        check(best.card >= 1150, tag + ': the rows are not rushed (the card comes 1.2 s after the press or later)', best.card);
        check(best.maxTrs === 17, tag + ': the table has 17 rows during the whole run', best.maxTrs);
        const steps = best.chips.filter(c => /^测试 \d+ \/ 1024$/.test(c));
        check(steps.length >= 8 && best.chips.includes('测试 1024 / 1024') && best.chips[best.chips.length - 1] === '全部通过', tag + ': the count runs up to 测试 1024 / 1024, then 全部通过', best.chips);
        check(t.rows.length === 16 && t.rows.every(r => /\bpass\b/.test(r.cls) && r.cells[9] === '✓'), tag + ': the 16 shown rows are marked ✓', t.rows.map(r => r.cls));
        check(t.rest.text === '其余 1008 行全部通过' && t.rest.mark === '✓' && /\bpass\b/.test(t.rest.cls), tag + ': the summary row reads 「其余 1008 行全部通过」', t.rest);
        check(same(t.rows.map(r => r.cells.slice(6, 9)), t.rows.map(r => r.cells.slice(3, 6))), tag + ': 实际 shows the same numbers as 期望', t.rows[4]);
        const st = await P.page.evaluate(() => SPICE.UI.debug.state());
        check(st.lastResult && st.lastResult.passed && st.lastResult.stars === 3 && st.save.done[A7] && st.save.done[A7].stars === 3, tag + ': three stars, saved', st.lastResult);
        // an edit after the run takes the marks away, the summary row's too
        await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
        await P.page.evaluate(() => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
        await sleep(100);
        t = await table(P);
        check(t.rest.text === '其余 1008 行' && t.rest.mark === '' && !/pass/.test(t.rest.cls) && t.rows.every(r => !/pass/.test(r.cls)), tag + ': after an edit the marks are gone', t.rest);
      } catch (e) { check(false, 'D ' + tag + ' threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ E
    section('E: a circuit that fails only on rows the table does not show');
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const P = await open(browser, w, h, touch);
      const tag = w + 'x' + h;
      try {
        // alu-3x: alu-3 with shown rows that never have A = B (tests/fixtures/v14-truth.js)
        for (const [name, id, why, rest] of [['alu-7', A7, 'Z 少看了一位', '其余 1007 行'], ['alu-3x', A3X, 'GT 直接接了 C', '其余 239 行']]) {
          let best = null, t = null;
          const d = await levelData(P, id);
          for (let k = 0; k < 3; k++) {
            await goto(P, id);
            await setCircuit(P, id, why);
            await sleep(200);
            const r = await run(P);
            console.log('  ' + tag + ' ' + name + ' 「' + why + '」: fail message at ' + r.ms + ' ms (load ' + loadavg() + ')');
            if (!best || (r.ms > 0 && r.ms < best.ms)) { best = r; t = await table(P); }
            if (r.ms > 0 && r.ms <= LIMIT) break;
          }
          times.push([tag + ' ' + name + ' hidden fail', best.ms]);
          const res = await P.page.evaluate(id => { const r = SPICE.runLevel(SPICE.LEVELS.find(l => l.id === id), SPICE.UI.debug.getCircuit()); return { passed: r.passed, firstFail: r.firstFail, fails: r.rows.filter(x => !x.passed).length, failsShown: r.rows.filter((x, i) => !x.passed && SPICE.LEVELS.find(l => l.id === id).showRows.includes(i)).length }; }, id);
          const tagN = tag + ' ' + name + ': ';
          check(!res.passed && res.fails > 0 && res.failsShown === 0, tagN + 'the wrong circuit fails ' + res.fails + ' rows and none of the 16 shown rows', res);
          check(best.kind === 'fail' && best.ms > 0 && best.ms <= LIMIT, tagN + 'the fail message comes within 2 s of the press', best.ms);
          check(best.ms >= 1150, tagN + 'the 16 shown rows are played first (about 1.2 s)', best.ms);
          const f = res.firstFail;
          const added = t.rows.find(r => r.i === f);
          check(t.rows.length === 17 && t.trs === 18 && !!added && t.rows[16] === added, tagN + 'the failing row (' + (f + 1) + ') is added to the table, after the shown rows', t.rows.map(r => r.i));
          check(!!added && /\bfail\b/.test(added.cls) && added.cells[added.cells.length - 1] === '✗', tagN + 'it is highlighted as a failing row (✗)', added);
          check(t.rows.slice(0, 16).every(r => /\bpass\b/.test(r.cls)), tagN + 'the 16 shown rows are marked ✓', t.rows.map(r => r.cls));
          check(t.rest.text === rest && t.rest.last && t.rest.mark === '' && !/pass/.test(t.rest.cls), tagN + 'the summary row reads 「' + rest + '」 and is not marked', t.rest);
          const msg = await P.page.evaluate(() => { const f = document.querySelector('[data-testid=fail-message]'); return { t: f.querySelector('.t').textContent, d: f.querySelector('.d').textContent }; });
          const ins = d.ins.map((n, k) => n + '=' + added.cells[k]).join('，');
          check(msg.t === '第 ' + (f + 1) + ' 行没通过（' + ins + '）', tagN + 'the message names the row and its inputs by number: 第 ' + (f + 1) + ' 行没通过（' + ins + '）', msg);
          const st = await P.page.evaluate(() => SPICE.UI.debug.state());
          check(same(st.inputs, d.tests[f]) && !st.running, tagN + 'the run stopped on that row: the switches show it', st.inputs);
          const bad = await P.page.evaluate(i => Array.from(document.querySelectorAll('[data-testid=truth-row-' + i + '] td.act.bad')).length, f);
          check(bad >= 1, tagN + 'the wrong 实际 value is marked', bad);
          if (!touch) {
            const vis = await P.page.evaluate(i => { const tr = document.querySelector('[data-testid=truth-row-' + i + ']'), b = tr.getBoundingClientRect(), s = document.querySelector('.p-info .scroll').getBoundingClientRect(); return b.top >= s.top - 1 && b.bottom <= Math.min(s.bottom, innerHeight) + 1; }, f);
            check(vis, tagN + 'the added row is in view', vis);
          }
          await tab(P, 'main');
          await lastRowOk(P, tagN + 'fail message', '[data-testid=fail-message] .t');
          const fm = await P.page.evaluate(() => { const b = document.querySelector('[data-testid=fail-message]').getBoundingClientRect(); return [b.left, b.right, innerWidth, document.documentElement.scrollWidth]; });
          check(fm[0] >= 0 && fm[1] <= fm[2] && fm[3] <= fm[2], tagN + 'the fail message is inside the screen', fm);
          // the added row is a row like the others: a tap sets its switches; 按位 keeps it
          await tab(P, 'info');
          await press(P, T('truth-row-' + d.shown[0]));
          await sleep(80);
          await press(P, T('truth-row-' + f));
          await sleep(100);
          check(same((await P.page.evaluate(() => SPICE.UI.debug.state())).inputs, d.tests[f]), tagN + 'a tap on the added row sets its switches');
          await mode(P, 'bits');
          let t2 = await table(P);
          check(t2.rows.length === 17 && t2.rows[16].i === f && /\bfail\b/.test(t2.rows[16].cls), tagN + '按位 keeps the added row and its mark', t2.rows.map(r => r.i));
          await mode(P, 'num');
          // the next run starts from the 16 rows again; with the reference circuit it passes
          await setCircuit(P, id);
          await sleep(150);
          t2 = await table(P);
          check(t2.rows.length === 17 && !/fail/.test(t2.rows[16].cls), tagN + 'after an edit the added row stays, without its mark', t2.rows.map(r => r.cls));
          const r2 = await run(P);
          t2 = await table(P);
          check(r2.kind === 'pass' && r2.maxTrs <= 18 && t2.rows.length === 16 && t2.trs === 17 && /全部通过$/.test(t2.rest.text), tagN + 'the next run takes the added row away; the reference circuit passes', [r2.kind, r2.maxTrs, t2.rows.length, t2.rest]);
          await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
        }
        // a failure on a shown row stops there, as on a short table
        await goto(P, A7);
        await setCircuit(P, A7, '最低位的 CIN 空着');
        await sleep(150);
        const r = await run(P);
        const t = await table(P);
        const failRow = t.rows.find(x => /\bfail\b/.test(x.cls));
        const d7 = await levelData(P, A7);
        check(r.kind === 'fail' && t.rows.length === 16 && t.trs === 17 && !!failRow && d7.showRows.includes(failRow.i), tag + ' alu-7 「最低位的 CIN 空着」: the run stops on a shown row; no row is added', [r.kind, t.rows.length, failRow && failRow.i]);
        check(!!failRow && failRow.cells[0] === '减' && t.rest.text === '其余 1008 行', tag + ' …on the first 减 row; the summary row is unchanged', [failRow && failRow.cells, t.rest]);
        // alu-3 with the design's own showRows: 「GT 直接接了 C」 fails where A = B, and the table shows four such rows
        await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
        await goto(P, A3);
        await setCircuit(P, A3, 'GT 直接接了 C');
        await sleep(150);
        const r3 = await run(P);
        const t3 = await table(P);
        const msg3 = await P.page.evaluate(() => document.querySelector('[data-testid=fail-message] .t').textContent);
        check(r3.kind === 'fail' && t3.rows.length === 16 && t3.trs === 17 && /\bfail\b/.test(t3.rows[2].cls) && t3.rows[2].cells.slice(0, 2).join() === '7,7' && t3.rows.slice(0, 2).every(x => /\bpass\b/.test(x.cls)),
          tag + ' alu-3 「GT 直接接了 C」: stops on the shown row A 7, B 7 (the third row); no row is added', [r3.kind, t3.rows.slice(0, 3).map(x => x.cls)]);
        check(msg3 === '第 120 行没通过（A=7，B=7）' && r3.ms <= LIMIT, tag + ' alu-3: 第 120 行没通过（A=7，B=7）, within 2 s', [msg3, r3.ms]);
        const total = await P.page.evaluate(() => window.__tr);
        check(total <= 400, tag + ': all of this made ' + total + ' table rows (a full alu-7 table alone is 1024)', total);
      } catch (e) { check(false, 'E ' + tag + ' threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ F
    section('F: the 2 s limit with the CPU slowed down four times (CDP Emulation.setCPUThrottlingRate 4)');
    for (const [w, h, touch] of [[390, 844, true], [1440, 900, false]]) {
      const P = await open(browser, w, h, touch);
      const tag = w + 'x' + h + ' 4× slower';
      try {
        const cdp = await P.ctx.newCDPSession(P.page);
        const slow = rate => cdp.send('Emulation.setCPUThrottlingRate', { rate });
        // how long runLevel itself takes on the 1024 rows at this speed (the margin the report asks for)
        await goto(P, A7);
        await setCircuit(P, A7);
        await slow(4);
        const sim = await P.page.evaluate(id => { const lv = SPICE.LEVELS.find(l => l.id === id), c = SPICE.UI.debug.getCircuit(); const out = []; for (let k = 0; k < 3; k++) { const t = performance.now(); SPICE.runLevel(lv, c); out.push(Math.round(performance.now() - t)); } return out; }, A7);
        console.log('  ' + tag + ': SPICE.runLevel on alu-7 (1024 rows) takes ' + sim.join(', ') + ' ms');
        times.push([tag + ' runLevel(alu-7)', Math.min.apply(null, sim)]);
        await slow(1);
        for (const [name, id, why] of [['alu-7 pass', A7, null], ['alu-7 hidden fail', A7, 'Z 少看了一位'], ['alu-1 pass', A1, null], ['alu-3x hidden fail', A3X, 'GT 直接接了 C']]) {
          let best = null, t = null;
          for (let k = 0; k < 3; k++) {
            await slow(1);
            await goto(P, id);
            await setCircuit(P, id, why);
            await sleep(200);
            await slow(4);
            const r = await run(P);
            console.log('  ' + tag + ' ' + name + ': verdict at ' + r.ms + ' ms' + (r.card ? ' (card at ' + r.card + ' ms)' : '') + ' (load ' + loadavg() + ')');
            if (!best || (r.ms > 0 && r.ms < best.ms)) { best = r; t = await table(P); }
            if (r.ms > 0 && r.ms <= LIMIT) break;
          }
          await slow(1);
          times.push([tag + ' ' + name, best.ms]);
          check(best.kind === (why ? 'fail' : 'pass') && best.ms > 0 && best.ms <= LIMIT, tag + ' ' + name + ': the verdict comes within 2 s of the press', best);
          if (why) check(t.rows.length === 17 && /\bfail\b/.test(t.rows[16].cls), tag + ' ' + name + ': the failing row is added and marked', t.rows.map(r => r.i));
          else check(/全部通过$/.test(t.rest.text) && t.rows.every(r => /\bpass\b/.test(r.cls)), tag + ' ' + name + ': all rows and the summary row are marked', t.rest);
          await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
        }
      } catch (e) { check(false, 'F ' + tag + ' threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ G
    section('G: layout, 390×844 (phone, 任务 tab) and 1440×900');
    for (const [w, h, touch] of [[390, 844, true], [1440, 900, false]]) {
      const P = await open(browser, w, h, touch);
      const tag = w + 'x' + h;
      try {
        for (const [name, id] of [['alu-1', A1], ['alu-3', A3], ['alu-4', A4], ['alu-5', A5], ['alu-6', A6], ['alu-7', A7]]) {
          await goto(P, id);
          await setCircuit(P, id);
          for (const m of ['num', 'bits']) {
            await mode(P, m);
            const f = await fit(P);
            const tg = tag + ' ' + name + ' ' + (m === 'num' ? '按数' : '按位') + ': ';
            check(f.doc <= f.vw && f.body <= f.vw, tg + 'the page does not scroll sideways', [f.doc, f.body, f.vw]);
            check(f.tableW <= f.wrapW + 1 && f.wrapScroll <= f.wrapW + 1, tg + 'the table fits its box (' + f.tableW + ' of ' + f.wrapW + ' px)', f);
            check(f.out.length === 0, tg + 'heading, switch, cells and tip stay inside the 真值表', f.out);
            check(f.tight.length === 0, tg + 'no cell is narrower than its text', f.tight);
            check(f.wraps === 0, tg + 'no row of the table wraps', f.wraps);
            await lastRowOk(P, tg + 'heading', '[data-testid=truth] .sec-h');
            await lastRowOk(P, tg + 'tip', '[data-testid=truth-tip]');
            if (await P.page.evaluate(() => !!document.querySelector('[data-testid=truth-rest]'))) await lastRowOk(P, tg + 'summary row', '[data-testid=truth-rest]');
            const hd = await textRows(P, '[data-testid=truth] .sec-h');
            check(hd && hd.length === 1, tg + 'the heading (真值表, the switch, n 行测试) is one row', hd);
          }
          await mode(P, 'num');
          // the switch is big enough for a finger
          const sw = await P.page.evaluate(() => Array.from(document.querySelectorAll('.tt-mode-b')).map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
          check(sw.length === 2 && sw.every(s => s[0] >= (touch ? 40 : 30) && s[1] >= (touch ? 32 : 28)), tag + ' ' + name + ': the two buttons of the switch are at least ' + (touch ? '40×32' : '30×28') + ' px', sw);
        }
        // the status line on the board, both ways, with the widest level
        for (const [name, id] of [['alu-7', A7], ['alu-1', A1]]) {
          await goto(P, id);
          await setCircuit(P, id);
          await press(P, T('truth-row-' + (await levelData(P, id)).showRows[15]));
          for (const m of ['num', 'bits']) {
            await mode(P, m);
            await tab(P, 'main');
            const f = await fit(P);
            const text = (await table(P)).chip;
            check(!!f.chip && f.chip.l >= f.chip.cl - 0.5 && f.chip.r <= f.chip.cr + 0.5, tag + ' ' + name + ' ' + m + ': the status line is inside the board (' + text + ')', f.chip);
            check(!!f.chip && f.chip.h <= (w < 520 ? 2 : 1) * f.chip.lh + 14, tag + ' ' + name + ' ' + m + ': the status line takes ' + (w < 520 ? 'two rows at most' : 'one row'), f.chip);
            check(f.doc <= f.vw, tag + ' ' + name + ' ' + m + ': the board tab does not scroll sideways', [f.doc, f.vw]);
            await tab(P, 'info');
          }
          await mode(P, 'num');
        }
        // after a passing run: the marked summary row
        await goto(P, A7);
        await setCircuit(P, A7);
        await run(P);
        await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
        await tab(P, 'info');
        const f = await fit(P);
        check(f.tableW <= f.wrapW + 1 && f.out.length === 0 && f.wraps === 0 && f.doc <= f.vw, tag + ' alu-7 after a pass: the table still fits', f);
        await lastRowOk(P, tag + ' alu-7 「其余 1008 行全部通过」', '[data-testid=truth-rest]');
        const rr = await textRows(P, '[data-testid=truth-rest]');
        check(rr && rr.length === 1, tag + ': the marked summary row is one row of text', rr);
      } catch (e) { check(false, 'G ' + tag + ' threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ H
    section('H: levels without groups have the table they had in v1.3');
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const P = await open(browser, w, h, touch);
      const tag = w + 'x' + h;
      try {
        for (const id of ['mos-1', 'gate-2', 'add-2', 'add-3']) {
          await goto(P, id);
          // the v1.3 markup, written out here from the level's data
          const r = await P.page.evaluate(id => {
            const lv = SPICE.LEVELS.find(l => l.id === id), ins = lv.inputs, outs = lv.outputs;
            const fv = v => v === 0 ? '0' : v === 1 ? '1' : (v == null ? '?' : String(v));
            const vc = v => v === 1 ? 'v1' : v === 0 ? 'v0' : v === 'Z' ? 'vz' : 'vx';
            const want = { cls: 'tt',
              head: [[['输入', ins.length, 'grp'], ['期望', outs.length, 'grp sep'], ['实际', outs.length, 'grp sep'], ['', 1, 'grp']],
                ins.map(n => [n, 1, 'in']).concat(outs.map((n, j) => [n, 1, 'exp' + (j === 0 ? ' sep' : '')]), outs.map((n, j) => [n, 1, 'act' + (j === 0 ? ' sep' : '')]), [['', 1, '']])],
              rows: lv.tests.map((t, i) => ['truth-row-' + i, '0', '点一下这一行，就把输入开关设成这一行的组合'].concat(
                ins.map(n => { const v = (t.inputs || {})[n] || 0; return fv(v) + '|' + vc(v); }),
                outs.map((n, j) => { const v = (t.expected || {})[n]; return fv(v) + '|' + vc(v) + (j === 0 ? ' sep' : ''); }),
                outs.map((n, j) => 'act' + (j === 0 ? ' sep' : '')), ['mark'])) };
            const tt = document.querySelector('[data-testid=truth] table.tt');
            const got = { cls: tt.className,
              head: Array.from(tt.querySelectorAll('thead tr')).map(tr => Array.from(tr.children).map(c => [c.textContent, c.colSpan, c.className])),
              rows: Array.from(tt.querySelectorAll('tbody tr')).map(tr => [tr.dataset.testid, tr.getAttribute('tabindex'), tr.title].concat(
                Array.from(tr.children).map((c, k) => k < ins.length + outs.length ? c.textContent + '|' + c.className : c.className))) };
            const truth = document.querySelector('[data-testid=truth]');
            return { same: JSON.stringify(want) === JSON.stringify(got), want: JSON.stringify(want).slice(0, 300), got: JSON.stringify(got).slice(0, 300), n: lv.tests.length,
              kids: Array.from(truth.children).map(c => c.tagName + '.' + c.className).join(' '), secH: Array.from(truth.querySelector('.sec-h').children).map(c => c.className).join(' '),
              sw: document.querySelectorAll('.tt-mode, .tt-mode-b, [data-testid=truth-rest], .tt-num, .tt td.num, .tt td.bits').length,
              note: truth.querySelector('.note').textContent, chip: document.querySelector('.live-chip').textContent.replace(/\s+/g, ' ').trim(), groups: !!lv.groups, wrapKids: truth.querySelector('.tt-wrap').children.length };
          }, id);
          check(!r.groups && r.same, tag + ' ' + id + ': the table (classes, headings, cells, row attributes) is the v1.3 table', r.same ? undefined : [r.want, r.got]);
          check(r.sw === 0 && r.kids === 'DIV.sec-h DIV.tt-wrap P.tt-tip' && r.secH === 'pad grow note' && r.wrapKids === 1, tag + ' ' + id + ': no switch, no summary row, the same parts around the table', [r.sw, r.kids, r.secH]);
          check(r.note === r.n + ' 行测试', tag + ' ' + id + ': the heading says ' + r.n + ' 行测试', r.note);
        }
        // and a run on a 32-row v1.3 table behaves as before
        await goto(P, 'add-3');
        await P.page.evaluate(() => SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'add-3').solution))));
        const ins = await P.page.evaluate(() => SPICE.LEVELS.find(l => l.id === 'add-3').inputs);
        const chip0 = (await table(P)).chip;
        check(chip0.indexOf(ins.map(n => n + '=0').join(' ') + ' → ') === 0, tag + ' add-3: the status line lists every signal, as before', chip0);
        const r = await run(P);
        const t = await table(P);
        const n = t.rows.length;
        check(r.kind === 'pass' && r.ms <= LIMIT && r.maxTrs === n && t.rest === null && t.rows.every(x => /\bpass\b/.test(x.cls)), tag + ' add-3: a passing run marks all ' + n + ' rows within 2 s; no summary row', [r.kind, r.ms, r.maxTrs]);
        check(r.chips.includes('测试 1 / ' + n) && r.chips[r.chips.length - 1] === '全部通过', tag + ' add-3: the count starts at 测试 1 / ' + n, r.chips.slice(0, 3));
        await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
        // a failing run names its inputs signal by signal
        await goto(P, 'gate-2');
        const wrongOk = await P.page.evaluate(() => { const lv = SPICE.LEVELS.find(l => l.id === 'gate-2'); const w = (lv.wrong || [])[0]; if (!w) return false; SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(w.circuit))); return true; });
        if (wrongOk) {
          const r2 = await run(P);
          const msg = await P.page.evaluate(() => document.querySelector('[data-testid=fail-message] .t').textContent);
          const res = await P.page.evaluate(() => { const st = SPICE.UI.debug.state(), lv = SPICE.LEVELS.find(l => l.id === 'gate-2'); return { f: st.lastResult.firstFail, text: lv.inputs.map(n => n + '=' + (lv.tests[st.lastResult.firstFail].inputs[n] ? 1 : 0)).join('，') }; });
          check(r2.kind === 'fail' && msg === '第 ' + (res.f + 1) + ' 行没通过（' + res.text + '）', tag + ' gate-2: the fail message is the v1.3 one: ' + msg, [r2.kind, msg, res]);
        }
      } catch (e) { check(false, 'H ' + tag + ' threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ I
    // v1.4 review: P2-5 (the fail message says what the table says), P3-8 (signed groups), P2-7 (the switch on touch).
    // On the game's own tier-4 levels (the fixture build has them too). What the message should say is worked out
    // here from SPICE.runLevel's row, not with the game's own text code.
    section('I: the fail message by numbers, signed groups, the switch under a finger (review P2-5, P3-8, P2-7)');
    const failText = P => P.page.evaluate(() => { const f = document.querySelector('[data-testid=fail-message]'); if (!f || f.hidden) return null; const t = f.querySelector('.body .t'), d = f.querySelector('.body .d'); return { t: t ? t.textContent : '', d: d ? d.textContent : '' }; });
    const wantFail = (P, id, k) => P.page.evaluate(([id, k]) => {
      const lv = SPICE.LEVELS.find(l => l.id === id);
      const c = k < 0 ? { comps: [], wires: [] } : lv.wrong[k].circuit;
      const res = SPICE.runLevel(lv, JSON.parse(JSON.stringify(c)));
      const shown = lv.tests.length > 32 && lv.showRows ? lv.showRows : lv.tests.map((t, i) => i);
      let f = shown.find(i => !res.rows[i].passed);
      if (f == null) f = res.rows.findIndex(r => !r.passed);
      const row = res.rows[f], exp = row.expected, act = row.actual;
      const num = (g, v) => g.bits.reduce((n, b) => n * 2 + v[b], 0);
      const word = (g, v) => { const n = num(g, v); if (g.labels && g.labels[n] != null) return g.labels[n]; const m = g.signed && n >= Math.pow(2, g.bits.length - 1) ? n - Math.pow(2, g.bits.length) : n; return m < 0 ? '\u2212' + (-m) : String(m); };
      const cols = []; lv.outputs.forEach(n => { const g = (lv.groups || []).find(g => g.bits.includes(n)); const c = g || n; if (!cols.includes(c)) cols.push(c); });
      const out = []; let plain = true, groupsWrong = 0;
      cols.forEach(c => {
        if (typeof c === 'string') { if (act[c] !== exp[c]) { if (act[c] !== 0 && act[c] !== 1) plain = false; out.push('输出 ' + c + ' 应为 ' + exp[c] + '，实际为 ' + act[c]); } return; }
        if (c.bits.every(b => act[b] === exp[b])) return;
        groupsWrong++;
        if (c.bits.every(b => act[b] === 'Z')) { out.push('输出 ' + c.name + ' 悬空了，没有接到任何信号，检查有没有漏接'); return; }
        if (c.bits.some(b => act[b] !== 0 && act[b] !== 1)) { plain = false; return; }
        out.push('输出 ' + c.name + ' 应为 ' + word(c, exp) + '，实际为 ' + word(c, act));
      });
      return { row: f, num: out.join('；'), sentences: out.length, bits: row.message, plain, groupsWrong, simOk: !!(row.sim && row.sim.ok !== false), floating: Object.keys(exp).filter(o => act[o] === 'Z').length };
    }, [id, k]);
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const P = await open(browser, w, h, touch);
      const tag = w + 'x' + h;
      try {
        // every wrong circuit of four grouped levels, and their empty boards
        let seenGroup = 0, seenSigned = 0;
        for (const id of ['alu-2', 'alu-2s1', 'alu-6', 'alu-7s2']) {
          const nWrong = await P.page.evaluate(id => SPICE.LEVELS.find(l => l.id === id).wrong.length, id);
          for (let k = -1; k < nWrong; k++) {
            await goto(P, id);
            await mode(P, 'num');
            await P.page.evaluate(([id, k]) => { const lv = SPICE.LEVELS.find(l => l.id === id); SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(k < 0 ? { comps: [], wires: [] } : lv.wrong[k].circuit))); }, [id, k]);
            const want = await wantFail(P, id, k);
            if (!want.simOk) continue;   // a message about the whole circuit (a short, a loop): not this rule
            const r = await run(P);
            const got = await failText(P);
            const name = tag + ' ' + id + (k < 0 ? ' empty board' : ' wrong circuit ' + (k + 1)) + ': ';
            if (!check(r.kind === 'fail' && !!got, name + 'the run fails with a message', [r.kind, got])) continue;
            check(got.t.indexOf('第 ' + (want.row + 1) + ' 行没通过') === 0, name + 'on row ' + (want.row + 1) + ' (' + got.t + ')', got.t);
            if (want.plain) {
              check(got.d === want.num, name + '按数: 「' + got.d + '」', { got: got.d, want: want.num });
              check(got.d.split('；').length === want.sentences, name + 'one sentence a wrong group (' + want.sentences + ')', got.d);
              if (want.groupsWrong && k >= 0) seenGroup++;
              if (/\u2212/.test(got.d)) seenSigned++;
            }
            // 按位: the sentences per bit, as before; and back
            await mode(P, 'bits');
            const b = await failText(P);
            check(!!b && b.d === want.bits, name + '按位: the message turns into the one per bit (「' + (b && b.d) + '」)', { got: b && b.d, want: want.bits });
            await mode(P, 'num');
            const n = await failText(P);
            if (want.plain) check(!!n && n.d === want.num, name + '按数 again: the group sentence is back', n && n.d);
            // a run in 按位 says it per bit from the start
            if (k === 0) {
              await mode(P, 'bits');
              const r2 = await run(P);
              const b2 = await failText(P);
              check(r2.kind === 'fail' && !!b2 && b2.d === want.bits, name + 'a run in 按位 reports bits', b2 && b2.d);
              await mode(P, 'num');
            }
          }
        }
        check(seenGroup >= 6, tag + ': at least six wrong circuits were reported by group (' + seenGroup + ')', seenGroup);
        check(seenSigned >= 1, tag + ': a signed group was reported with a minus sign', seenSigned);
        // the review's own case
        await goto(P, 'alu-2');
        await mode(P, 'num');
        const w2 = await P.page.evaluate(() => SPICE.LEVELS.find(l => l.id === 'alu-2').wrong.findIndex(x => /\+1|加 ?1|CIN/.test(x.why)));
        if (w2 >= 0) {
          await P.page.evaluate(k => SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'alu-2').wrong[k].circuit))), w2);
          await run(P);
          const got = await failText(P);
          check(!!got && /^输出 D 应为 \d+，实际为 \d+$/.test(got.d), tag + ' alu-2 without the +1: 「' + (got && got.d) + '」 (was: 输出 D1 应为 1…；输出 D0 应为 0…)', got);
        }
        // a level without groups keeps the message of logic.js (gate-2, an empty board)
        await goto(P, 'gate-2');
        await run(P);
        const g2 = await failText(P), g2w = await wantFail(P, 'gate-2', -1);
        check(!!g2 && g2.d === g2w.bits, tag + ' gate-2 (no groups): the message is the one of v1.3 (' + (g2 && g2.d) + ')', [g2, g2w.bits]);

        // ---- P3-8: signed: true on alu-7s2's N
        await goto(P, 'alu-7s2');
        await mode(P, 'num');
        const sg = await P.page.evaluate(() => { const lv = SPICE.LEVELS.find(l => l.id === 'alu-7s2'); return { groups: lv.groups.map(g => [g.name, g.signed === true, g.bits.length]), rows: lv.tests.map(t => [lv.groups[0].bits.reduce((n, b) => n * 2 + (t.inputs[b] ? 1 : 0), 0), lv.groups[1].bits.reduce((n, b) => n * 2 + (t.expected[b] ? 1 : 0), 0)]) }; });
        check(same(sg.groups, [['A', false, 4], ['N', true, 4]]), tag + ' alu-7s2: N is a signed group of four bits, A is not', sg.groups);
        const tn = await table(P);
        const wantN = sg.rows.map(r => [String(r[0]), r[1] >= 8 ? '\u2212' + (16 - r[1]) : String(r[1])]);
        check(same(tn.rows.map(r => r.cells.slice(0, 2)), wantN), tag + ' alu-7s2 按数: N reads 0, −1, −2 … −8, 7 … 1 (two\'s complement)', tn.rows.map(r => r.cells.slice(0, 2).join('→')).join(' '));
        check(tn.rows[1].cells[1] === '\u22121' && tn.rows[8].cells[1] === '\u22128' && tn.rows[9].cells[1] === '7', tag + ' alu-7s2: A=1 → −1, A=8 → −8, A=9 → 7', [tn.rows[1].cells, tn.rows[8].cells, tn.rows[9].cells]);
        await mode(P, 'bits');
        const tb = await table(P);
        check(tb.rows[1].cells[1] === '1111' && tb.rows[8].cells[1] === '1000', tag + ' alu-7s2 按位: the bits are what they were (1111, 1000)', [tb.rows[1].cells, tb.rows[8].cells]);
        await mode(P, 'num');
        await setCircuit(P, 'alu-7s2');
        await press(P, T('truth-row-1'));
        await sleep(200);
        const live = await table(P);
        check(/A=1 → N=\u22121( |$)/.test(live.chip), tag + ' alu-7s2: the status line reads N=−1 (' + live.chip + ')', live.chip);
        check(live.rows[1].cells[2] === '\u22121', tag + ' alu-7s2: the 实际 cell of the live row reads −1', live.rows[1].cells);
        await tab(P, 'main');
        await sleep(150);
        const marks = await P.page.evaluate(() => SPICE.UI.debug.editor().getGroupMarks().map(m => ({ text: m.text, value: m.value, w: m.label.w })));
        check(same(marks.map(m => m.text), ['A 1', 'N \u22121']), tag + ' alu-7s2: the brackets on the board read 「A 1」 and 「N −1」', marks);
        // the label's box does not change with the value (room for the widest: −8)
        await tab(P, 'info'); await press(P, T('truth-row-8')); await sleep(150); await tab(P, 'main'); await sleep(150);
        const marks8 = await P.page.evaluate(() => SPICE.UI.debug.editor().getGroupMarks().map(m => ({ text: m.text, w: m.label.w })));
        check(marks8[1].text === 'N \u22128' && Math.abs(marks8[1].w - marks[1].w) < 0.01, tag + ' alu-7s2: 「N −8」 has the box of 「N −1」', [marks, marks8]);
        // an unsigned group next to it, and labels win over the sign rule
        const gt = await P.page.evaluate(() => [SPICE.groupText({ bits: ['a', 'b', 'c', 'd'] }, 15), SPICE.groupText({ bits: ['a', 'b', 'c', 'd'], signed: true }, 15), SPICE.groupText({ bits: ['a', 'b', 'c', 'd'], signed: true }, 7),
          SPICE.groupText({ bits: ['a', 'b'], signed: true, labels: { 3: '减' } }, 3), SPICE.groupText({ bits: ['a'], signed: true }, 1), SPICE.groupNumber({ bits: ['a', 'b', 'c', 'd'], signed: true }, 8)]);
        check(same(gt, ['15', '\u22121', '7', '减', '1', -8]), tag + ': SPICE.groupText: unsigned 15, signed −1 and 7, a label wins, one bit has no sign, 1000 is −8', gt);

        // ---- P2-7: the switch under a finger
        await goto(P, 'alu-1');
        await mode(P, 'num');
        const swi = await P.page.evaluate(() => {
          const bs = Array.from(document.querySelectorAll('[data-testid=truth] .tt-mode-b'));
          const hd = document.querySelector('[data-testid=truth] .sec-h').getBoundingClientRect();
          const tt = document.querySelector('[data-testid=truth] .tt-wrap').getBoundingClientRect();
          return { hd: [hd.top, hd.bottom, hd.height].map(Math.round), tableTop: Math.round(tt.top),
            b: bs.map(b => {
              const r = b.getBoundingClientRect(), bf = getComputedStyle(b, '::before');
              // presses at the box's corners and edges (2 px inside) reach this button
              const pts = [[r.left + 2, r.top + 2], [r.right - 2, r.top + 2], [r.left + 2, r.bottom - 2], [r.right - 2, r.bottom - 2], [r.left + r.width / 2, r.top + 2], [r.left + r.width / 2, r.bottom - 2]];
              return { w: r.width, h: r.height, l: r.left, r: r.right, t: r.top, btm: r.bottom, hits: pts.filter(p => document.elementFromPoint(p[0], p[1]) === b).length,
                look: bf.content !== 'none' ? Math.round(parseFloat(bf.height) + (bf.boxSizing === 'border-box' ? 0 : parseFloat(bf.borderTopWidth) + parseFloat(bf.borderBottomWidth))) : Math.round(r.height) };
            }) };
        });
        if (touch) {
          check(swi.b.length === 2 && swi.b.every(b => b.w >= 44 && b.h >= 44), tag + ': each half of 按数 / 按位 is at least 44×44 px (was 46×32)', swi.b.map(b => [b.w, b.h]));
          check(swi.b.every(b => b.hits === 6), tag + ': a press anywhere in that box reaches its button', swi.b.map(b => b.hits));
          check(swi.b[0].r <= swi.b[1].l + 0.5, tag + ': the two boxes do not overlap', swi.b.map(b => [b.l, b.r]));
          check(swi.b.every(b => b.look === 34), tag + ': the switch still looks 34 px tall, as before', swi.b.map(b => b.look));
        } else {
          check(swi.b.length === 2 && swi.b.every(b => Math.round(b.h) === 28 && b.look === 28), tag + ': with a mouse the switch is what it was (28 px tall)', swi.b.map(b => [b.w, b.h, b.look]));
        }
        // … and the heading is as tall as it was (30 px with the 28 px switch of a mouse, 32 px on touch)
        if (!touch) check(swi.hd[2] <= 30, tag + ': the 真值表 heading is ' + swi.hd[2] + ' px tall, as before', swi.hd);
        if (touch) check(swi.hd[2] <= 34, tag + ': the 44 px boxes do not make the heading taller than it was (34 px)', swi.hd);
      } catch (e) { check(false, 'I ' + tag + ' threw', String(e && e.stack || e)); }
      await P.ctx.close();
    }

    const probs = [].concat.apply([], allProblems);
    check(probs.length === 0, 'no console error, page error or network request', probs.slice(0, 5));
  } finally { await browser.close(); }

  console.log('\ntimes from the press to the verdict (limit ' + LIMIT + ' ms):');
  times.forEach(([n, ms]) => console.log('  ' + String(ms).padStart(5) + ' ms  ' + n));
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log('\nfailures:'); failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
}
main().catch(e => { console.error(e); process.exit(1); });
