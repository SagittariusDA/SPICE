#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the 步骤表 (docs/DESIGN-v15-seq.md §3.7, §3.10 E6 and the UI half of E10;
// CONTRACT §8 'The 步骤表').
//   node tests/e2e-v15-steps.js [--shots=<folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. It builds its own page
// (dist/SPICE-v15-steps.html, tests/fixtures/v15-seq.js): the game with its seven sequence levels.
// Every section runs at 390×844 (touch) and at 1440×900 (mouse).
//   s  all seven levels: the heading, the legend, the tip, the columns, every cell (worked out here from the level's
//      tests, not with the game's code), the clock's arrows, the strips of 1-bit values; layout: nothing sticks out
//      or is cut, 22 px rows and 32 rows in view beside the board, columns of 44 px on the phone, the header row
//      stays while the rows scroll, the last-row rule
//   r  「运行测试」 on every reference: the rows tick down, the verdict comes within 2 s, every row is marked
//   w  a wrong circuit of every level: the failing step is the one SPICE.runLevel names, its wrong cell is red, the
//      message reads as CONTRACT §8 says (the engine's on a level without groups and in 按位, one sentence a group
//      in 按数)
//   c  a click on a row: the board shows that step replayed from power-on (the lamps), the switches show the row,
//      the rows down to it show what the replay gave; a switch afterwards leaves the table
//   t  seq-1's tutorial: its first two bubbles (target 'truth') point at the 步骤表, the third goes on to the 零件栏
//   o  the 真值表 of levels that are not sequence levels has nothing of the 步骤表; a level in volts (v1.6) has neither
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const FX = require('./fixtures/v15-seq.js');
const FIX = FX.build({ out: path.join(path.dirname(FX.OUT), 'SPICE-v15-steps.html') });
const LEVELS = FX.gameLevels();
const BASE = pathToFileURL(FIX.file).href;
const VERBOSE = process.argv.includes('-v');
const SHOTS = (process.argv.find(a => a.indexOf('--shots=') === 0) || '').slice(8);
const T = id => '[data-testid="' + id + '"]';

// the columns of the design (§3.7): a group is one column; rises = the clock's rising steps
const COLS = {
  'seq-1': { ins: ['S', 'R'], outs: ['Q', 'QN'], steps: 13, rises: 0 },
  'seq-2': { ins: ['D', 'E'], outs: ['Q'], steps: 16, rises: 0 },
  'seq-3': { ins: ['D', 'CLK'], outs: ['Q'], steps: 16, rises: 4 },
  'seq-4': { ins: ['D', 'LD', 'CLK'], outs: ['Q'], steps: 25, rises: 7 },
  'seq-5': { ins: ['D', 'LD', 'CLK'], outs: ['Q'], steps: 32, rises: 12 },
  'seq-6': { ins: ['A', 'DI', 'WE', 'CLK'], outs: ['DO'], steps: 31, rises: 9 },
  'seq-7': { ins: ['F', 'B', 'LD', 'EN', 'CLK'], outs: ['ACC', 'Z'], steps: 32, rises: 11 },
};
const IDS = Object.keys(COLS);
const SIZES = require('./fixtures/stage-sizes.js').sizes.filter(s => ['desktop', 'phone', 'phone664'].includes(s.tag));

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
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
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
async function open(browser, size, flags) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: !!size.touch, isMobile: !!size.touch });
  const page = await ctx.newPage();
  const problems = watch(page, size.tag);
  await page.goto(BASE + '?' + (flags || 'unlockall=1&nostory=1'));
  await page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS));
  return { ctx, page, problems, touch: !!size.touch, tag: size.tag, size };
}
const press = (P, sel) => (P.touch ? P.page.tap(sel) : P.page.click(sel));
// on a phone the level is three tabs: 电路 (main: the board and 「运行测试」), 任务 (info: the 步骤表), 网表
async function tab(P, name) {
  if (!P.touch) return;
  const did = await P.page.evaluate(name => { const t = document.querySelector('.lv-tabs .tab-' + name); if (!t || t.getAttribute('aria-selected') === 'true') return false; t.click(); return true; }, name);
  if (did) await sleep(220);
}
async function goto(P, id, opts) {
  await P.page.evaluate(([id, opts]) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, opts || undefined); }, [id, opts || null]);
  await sleep(350);
  // (a real seq-1 comes with its own tutorial; gotoLevel does not start it)
  await tab(P, 'info');
}
const level = id => LEVELS.find(l => l.id === id);
const setCircuit = (P, circuit) => P.page.evaluate(c => SPICE.UI.debug.setCircuit(c), JSON.parse(JSON.stringify(circuit)));
async function shot(P, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await sleep(250);
  await P.page.screenshot({ path: path.join(SHOTS, 'v15-steps-' + P.tag + '-' + name + '.png') });
}

// the 步骤表 as it is on screen
const table = P => P.page.evaluate(() => {
  const truth = document.querySelector('[data-testid=truth]'), tt = truth.querySelector('table.tt');
  const txt = e => (e ? e.textContent : null);
  const body = Array.from(tt.querySelectorAll('tbody tr'));
  return {
    truthCls: truth.className, cls: tt.className,
    title: Array.from(truth.querySelector('.sec-h').childNodes).filter(n => n.nodeType === 3).map(n => n.data).join('').trim(),
    note: txt(truth.querySelector('.sec-h .note')),
    legend: Array.from(truth.querySelectorAll('.st-legend .st-key')).map(e => e.textContent),
    tip: txt(truth.querySelector('.tt-tip span')),
    modes: Array.from(truth.querySelectorAll('.tt-mode-b')).map(b => b.textContent + ':' + b.getAttribute('aria-pressed')),
    head: Array.from(tt.querySelectorAll('thead tr')).map(tr => Array.from(tr.children).map(c => ({ t: c.textContent, span: c.colSpan, rows: c.rowSpan, cls: c.className }))),
    rows: body.map(tr => ({
      id: tr.dataset.testid, cls: tr.className, title: tr.title,
      n: txt(tr.querySelector('td.st-n')),
      ins: Array.from(tr.querySelectorAll('td.st-in')).map(c => c.textContent),
      inCls: Array.from(tr.querySelectorAll('td.st-in')).map(c => c.className),
      exp: Array.from(tr.querySelectorAll('td.st-out .e')).map(c => c.textContent),
      expCls: Array.from(tr.querySelectorAll('td.st-out .e')).map(c => c.className),
      act: Array.from(tr.querySelectorAll('td.st-out .a')).map(c => c.textContent),
      actCls: Array.from(tr.querySelectorAll('td.st-out .a')).map(c => c.className),
      mark: txt(tr.querySelector('td.mark')),
    })),
    chip: document.querySelector('.live-chip').textContent.replace(/\s+/g, ' ').trim(),
  };
});
// what the table should say, from the level's tests alone (not with the game's own code)
const levelData = (P, id) => P.page.evaluate(id => {
  const lv = SPICE.LEVELS.find(l => l.id === id);
  const cols = names => { const out = []; names.forEach(n => { const g = (lv.groups || []).find(g => g.bits.includes(n)); const c = g || n; if (!out.includes(c)) out.push(c); }); return out; };
  const ins = cols(lv.inputs), outs = cols(lv.outputs), clocks = lv.clocks || [];
  const num = (g, v) => g.bits.reduce((s, b) => s * 2 + (v[b] ? 1 : 0), 0);
  const inText = (c, k, bits) => {
    const v = lv.tests[k].inputs;
    if (typeof c !== 'string') return bits ? c.bits.map(b => (v[b] ? 1 : 0)).join('') : (c.labels && c.labels[num(c, v)] != null ? c.labels[num(c, v)] : String(num(c, v)));
    const now = v[c] ? 1 : 0, was = k > 0 ? (lv.tests[k - 1].inputs[c] ? 1 : 0) : now;
    return clocks.includes(c) && now !== was ? (now ? '↑' : '↓') : String(now);
  };
  const outText = (c, v, bits) => {
    if (typeof c === 'string') return v[c] == null ? '–' : v[c] === 'X' ? '?' : String(v[c]);
    if (c.bits.every(b => v[b] == null)) return '–';
    if (bits) return c.bits.map(b => (v[b] === 0 || v[b] === 1 ? v[b] : v[b] === 'Z' ? 'Z' : '?')).join('');
    if (c.bits.every(b => v[b] === 'Z')) return 'Z';
    if (c.bits.some(b => v[b] !== 0 && v[b] !== 1)) return '?';
    return c.labels && c.labels[num(c, v)] != null ? c.labels[num(c, v)] : String(num(c, v));
  };
  const run = SPICE.runLevel(lv, lv.solution);
  const row = bits => lv.tests.map((t, k) => ({ ins: ins.map(c => inText(c, k, bits)), exp: outs.map(c => outText(c, t.expected, bits)), act: outs.map(c => outText(c, run.rows[k].actual, bits)) }));
  return {
    n: lv.tests.length, inputs: lv.inputs, outputs: lv.outputs, clocks, grouped: (lv.groups || []).length > 0,
    ins: ins.map(c => (typeof c === 'string' ? c : c.name)), outs: outs.map(c => (typeof c === 'string' ? c : c.name)),
    oneBitIn: ins.map(c => typeof c === 'string'), oneBitOut: outs.map(c => typeof c === 'string'),
    num: row(false), bits: row(true), tests: lv.tests,
    rises: lv.tests.filter((t, k) => k > 0 && clocks.some(c => t.inputs[c] === 1 && lv.tests[k - 1].inputs[c] === 0)).length,
    refPassed: run.passed,
  };
}, id);
// the rows of a text on screen, for the last-row rule (tests/e2e-lastrow.js)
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
// sizes: nothing of the 步骤表 sticks out sideways, no text is wider than its box, the page does not scroll sideways
const fit = P => P.page.evaluate(() => {
  const truth = document.querySelector('[data-testid=truth]'), wrap = truth.querySelector('.tt-wrap'), tt = wrap.querySelector('table');
  const tb = truth.getBoundingClientRect();
  const out = [], tight = [];
  Array.from(truth.querySelectorAll('.sec-h > *, .st-legend, .st-key, th, td, .tt-tip')).forEach(e => {
    if (!e.getClientRects().length) return;
    const b = e.getBoundingClientRect();
    if (b.left < tb.left - 0.6 || b.right > tb.right + 0.6) out.push((e.className || e.tagName) + ' ' + b.left.toFixed(1) + '…' + b.right.toFixed(1));
  });
  // a text that is wider than its cell or its half of a cell (it would be cut or run into its neighbour)
  const r = document.createRange();
  Array.from(tt.querySelectorAll('th, td.st-n, td.st-in, td.mark, td.st-out span, th.st-ea span')).forEach(c => {
    if (c.querySelector('span')) return;
    r.selectNodeContents(c);
    const t = r.getBoundingClientRect(), b = c.getBoundingClientRect();
    if (t.width > 0 && (t.left < b.left - 0.6 || t.right > b.right + 0.6 || t.top < b.top - 0.6 || t.bottom > b.bottom + 0.6)) tight.push(c.textContent + ' ' + t.width.toFixed(1) + ' in ' + b.width.toFixed(1));
  });
  const tr0 = tt.querySelector('tbody tr');
  const colW = Array.from(tr0.querySelectorAll('td.st-in, td.st-out')).map(c => c.getBoundingClientRect().width);
  const rowsH = Array.from(tt.querySelectorAll('tbody tr')).map(t => t.getBoundingClientRect().height);
  const legendTops = Array.from(truth.querySelectorAll('.st-legend .st-key')).map(e => Math.round(e.getBoundingClientRect().top));
  return { doc: document.documentElement.scrollWidth, vw: innerWidth, wrapW: wrap.clientWidth, wrapScrollW: wrap.scrollWidth, tableW: tt.getBoundingClientRect().width, out, tight, colW,
    rowMin: Math.min.apply(null, rowsH), rowMax: Math.max.apply(null, rowsH), headH: tt.querySelector('thead').getBoundingClientRect().height, legendTops };
});

// ---------------------------------------------------------------- s: what the table says, and its layout
async function s(browser, size) {
  section('s  the 步骤表 of the seven levels (' + size.tag + ')');
  const P = await open(browser, size);
  try {
    for (const id of IDS) {
      const want = COLS[id];
      await goto(P, id);
      const L = await levelData(P, id), t = await table(P);
      const what = id + ' (' + size.tag + ')';
      check(/\bsteps\b/.test(t.truthCls) && /\btt-steps\b/.test(t.cls), what + ': the panel shows a 步骤表', [t.truthCls, t.cls]);
      check(t.title === '步骤表' && t.note === '共 ' + want.steps + ' 步' && L.n === want.steps, what + ': heading 步骤表, 共 ' + want.steps + ' 步', [t.title, t.note, L.n]);
      check(same(t.legend, want.rises ? ['? 未知', '– 不检查', '↑ 上升沿'] : ['? 未知', '– 不检查']), what + ': the legend', t.legend);
      check(t.tip === '点一下某一行，机器就会从刚上电开始重放到这一步', what + ': the tip', t.tip);
      check(same(L.ins, want.ins) && same(L.outs, want.outs), what + ': the level has the columns of the design', [L.ins, L.outs]);
      check(t.head.length === 2 && same(t.head[0].map(c => c.t), ['步', '输入'].concat(want.outs, '')) && t.head[0][1].span === want.ins.length && t.head[0].slice(2, -1).every(c => c.span === 1),
        what + ': first header row 步 | 输入 | ' + want.outs.join(' | '), t.head[0]);
      check(same(t.head[1].map(c => c.t), want.ins.concat(want.outs.map(() => '期望实际'))), what + ': second header row = ' + want.ins.join(' ') + ', then 期望 实际 under every output', t.head[1].map(c => c.t));
      const over = await P.page.evaluate(() => {   // 期望 and 实际 stand over their own half of the column
        const mid = e => { const b = e.getBoundingClientRect(); return b.left + b.width / 2; };
        const tt = document.querySelector('.tt-steps'), row = tt.querySelector('tbody tr'), cells = Array.from(row.querySelectorAll('td.st-out'));
        return Array.from(tt.querySelectorAll('thead th.st-ea')).map((h, j) => ['.e', '.a'].map(s => Math.abs(mid(h.querySelector(s)) - mid(cells[j].querySelector(s)))));
      });
      check(over.length === want.outs.length && over.every(x => x[0] <= 1.5 && x[1] <= 1.5), what + ': 期望 and 实际 stand over their values', over);
      check(same(t.modes, L.grouped ? ['按数:true', '按位:false'] : []), what + ': 按数 / 按位 only with groups', t.modes);
      check(t.rows.length === want.steps && t.rows.every((r, k) => r.id === 'truth-row-' + k && r.n === String(k)), what + ': one row a step, numbered from 0, time downward', t.rows.map(r => r.n).join(' '));
      check(t.rows.every((r, k) => same(r.ins, L.num[k].ins)), what + ': the inputs of every step (a group is one number or its label; the clock shows ↑ ↓)', t.rows.map((r, k) => same(r.ins, L.num[k].ins) ? null : [k, r.ins, L.num[k].ins]).filter(Boolean).slice(0, 3));
      check(t.rows.every((r, k) => same(r.exp, L.num[k].exp)), what + ': the expected values of every step (– = not checked)', t.rows.map((r, k) => same(r.exp, L.num[k].exp) ? null : [k, r.exp, L.num[k].exp]).filter(Boolean).slice(0, 3));
      check(t.rows[0].exp.every(x => x === '–'), what + ': the power-on step is not checked (–)', t.rows[0].exp);
      const arrows = t.rows.reduce((a, r) => a + r.ins.filter(x => x === '↑').length, 0), falls = t.rows.reduce((a, r) => a + r.ins.filter(x => x === '↓').length, 0);
      check(arrows === want.rises && L.rises === want.rises, what + ': ' + want.rises + ' rising steps show ↑', [arrows, L.rises]);
      check(want.rises ? falls >= want.rises - 1 && falls <= want.rises : falls === 0, what + ': the falling steps show ↓', falls);
      check(t.rows.every(r => r.act.every(x => x === '·') && r.mark === '' && !/\b(live|pass|fail|running)\b/.test(r.cls)), what + ': no actual values and no marks before anything is run', t.rows.filter(r => r.act.some(x => x !== '·')).length);
      check(t.rows.every(r => r.title === '点一下某一行，机器就会从刚上电开始重放到这一步'), what + ': every row carries the tip as its title');
      // 1-bit columns are strips: filled for 1, a line for 0
      const strips = await P.page.evaluate(() => Array.from(document.querySelectorAll('.tt-steps tbody tr')).map(tr => Array.from(tr.querySelectorAll('td.st-in, td.st-out .e')).map(c => {
        const cs = getComputedStyle(c);
        return { t: c.textContent, w: /\bw\b/.test(c.className), w1: /\bw1\b/.test(c.className), img: cs.backgroundImage !== 'none', sizeW: parseFloat(cs.backgroundSize) };
      })));
      const oneBit = L.oneBitIn.concat(L.oneBitOut);
      let stripBad = [];
      strips.forEach((row, k) => row.forEach((c, j) => {
        const bit = oneBit[j] && c.t !== '–';
        const one = c.t === '1' || c.t === '↑';
        if (bit !== c.w || (bit && (!c.img || c.w1 !== one || (one ? c.sizeW < 10 : c.sizeW > 4))) || (!bit && c.img)) stripBad.push([k, j, c]);
      }));
      check(!stripBad.length, what + ': every 1-bit value is a strip (filled = 1, a line = 0), numbers are not', stripBad.slice(0, 3));

      // layout
      const f = await fit(P);
      check(f.doc <= f.vw && f.wrapScrollW <= f.wrapW + 1 && Math.abs(f.tableW - f.wrapW) <= 1, what + ': the table fills its box and nothing scrolls sideways', f);
      check(!f.out.length, what + ': nothing sticks out of the panel', f.out.slice(0, 4));
      check(!f.tight.length, what + ': no text is wider than its cell', f.tight.slice(0, 6));
      check(new Set(f.legendTops).size === 1, what + ': the legend is one row', f.legendTops);
      if (size.touch) {
        check(f.colW.length === want.ins.length + want.outs.length && Math.min.apply(null, f.colW) >= 40 && f.colW.slice(want.ins.length).every(x => x >= 48), what + ': every column is at least 40 px wide, an output 48 px (' + f.colW.length + ' columns)', f.colW.map(x => +x.toFixed(1)));
        check(f.rowMin >= 30 && f.rowMax <= 31, what + ': rows 30 px tall on touch', [f.rowMin, f.rowMax]);
      } else {
        check(f.rowMin >= 21.9 && f.rowMax <= 22.1, what + ': rows 22 px tall', [f.rowMin, f.rowMax]);
        // 32 rows of 22 px and the header are in view at once in the side panel, the table itself does not scroll
        const view = await P.page.evaluate(() => {
          const wrap = document.querySelector('[data-testid=truth] .tt-wrap'), box = wrap.closest('.scroll');
          box.scrollTop += wrap.getBoundingClientRect().top - box.getBoundingClientRect().top;
          const cb = box.getBoundingClientRect(), wb = wrap.getBoundingClientRect();
          const rows = Array.from(wrap.querySelectorAll('tbody tr')), last = rows[rows.length - 1].getBoundingClientRect(), th = wrap.querySelector('thead').getBoundingClientRect();
          // (the room is the panel's: its scrolling box is only as tall as what it holds, less for a level of 13 steps)
          const room = Math.floor(box.closest('.panel').getBoundingClientRect().bottom - cb.top) - 1;
          const res = { boxH: Math.max(box.clientHeight, room), need: th.height + 32 * 22, headIn: th.top >= cb.top - 1, lastIn: last.bottom <= cb.bottom + 1 && last.bottom <= innerHeight, own: getComputedStyle(wrap).overflowY, wrapScroll: wrap.scrollHeight - wrap.clientHeight, top: wb.top - cb.top };
          box.scrollTop = 0;
          return res;
        });
        check(view.headIn && view.lastIn && view.wrapScroll <= 1 && view.own !== 'auto' && view.own !== 'scroll', what + ': with the table at the top of the panel its header and all ' + want.steps + ' rows are in view, and the table does not scroll in itself', view);
        check(view.need <= view.boxH, what + ': the panel has room for the header and 32 rows of 22 px (' + view.need + ' of ' + view.boxH + ' px)', view);
      }
      await lastRowOk(P, what + ' tip', '[data-testid=truth-tip] span');

      // the header row stays while the rows scroll (the panel scrolls; on the phone that is the 任务 tab)
      if (want.steps >= 25) {
        const stay = await P.page.evaluate(() => {
          const wrap = document.querySelector('[data-testid=truth] .tt-wrap'), box = wrap.closest('.scroll');
          const rows = Array.from(wrap.querySelectorAll('tbody tr')), last = rows[rows.length - 1];
          box.scrollTop += last.getBoundingClientRect().bottom - box.getBoundingClientRect().bottom + 4;
          const cb = box.getBoundingClientRect(), th = wrap.querySelector('thead').getBoundingClientRect(), lb = last.getBoundingClientRect();
          const names = Array.from(wrap.querySelectorAll('thead tr:last-child th')).map(e => { const b = e.getBoundingClientRect(); const top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return top === e || e.contains(top); });
          // what is hit in the header's rows and just above the header: the header itself, never a row
          const band = [2, th.height / 2, th.height - 2].map(dy => { const e = document.elementFromPoint(th.left + th.width / 2, Math.max(cb.top + 1, th.top) + dy - (th.top - cb.top > 1 ? th.top - cb.top - 1 : 0)); return !e || !e.closest('tbody'); });
          const res = { band, scrolled: box.scrollTop, headTop: th.top - cb.top, headBottom: th.bottom, lastTop: lb.top, lastIn: lb.bottom <= cb.bottom + 1, names, firstRowTop: rows[0].getBoundingClientRect().top - cb.top };
          box.scrollTop = 0;
          return res;
        });
        // (beside the board the whole table is in view with its last step: nothing has gone under the header there)
        if (stay.firstRowTop < 0) {
          check(Math.abs(stay.headTop) <= 1.5 && stay.names.every(Boolean) && stay.band.every(Boolean) && stay.lastIn && stay.lastTop >= stay.headBottom - 1,
            what + ': scrolled to the last step, the header row is still at the top of the panel, over the rows, and no row shows above it', stay);
        } else check(!size.touch && stay.lastIn, what + ': the table is in view down to its last step', stay);
        check(!size.touch || stay.firstRowTop < 0, what + ': on the phone the rows scroll under the header', stay);
      }

      // 按位: the bits of a group as one string
      if (L.grouped) {
        await press(P, T('truth-mode-bits')); await sleep(150);
        const b = await table(P), fb = await fit(P);
        check(/\btt-bits\b/.test(b.cls) && b.rows.every((r, k) => same(r.ins, L.bits[k].ins) && same(r.exp, L.bits[k].exp)), what + ' 按位: every group shows its bits', b.rows.map((r, k) => same(r.ins, L.bits[k].ins) && same(r.exp, L.bits[k].exp) ? null : [k, r.ins, r.exp]).filter(Boolean).slice(0, 2));
        check(fb.doc <= fb.vw && fb.wrapScrollW <= fb.wrapW + 1 && !fb.out.length && !fb.tight.length, what + ' 按位: nothing scrolls sideways, sticks out or is cut', { out: fb.out.slice(0, 3), tight: fb.tight.slice(0, 4), w: [fb.wrapScrollW, fb.wrapW] });
        if (id === 'seq-7') await shot(P, 'seq-7-bits');
        await press(P, T('truth-mode-num')); await sleep(150);
        const n = await table(P);
        check(n.rows.every((r, k) => same(r.ins, L.num[k].ins)), what + ': back to 按数', n.rows[1].ins);
      }
      await shot(P, id);
    }
    check(!P.problems.length, 's ' + size.tag + ': no console errors / warnings / network requests', P.problems);
  } catch (e) { check(false, 's ' + size.tag + ' threw: ' + (e && e.stack || e)); }
  await P.ctx.close();
}

// ---------------------------------------------------------------- r: a run on every reference
// One run from the press on 「运行测试」 to its verdict (the result card with its last star lit, or the fail message).
// ticks: the running row of the table, sampled on every frame; marks: every row that the game marked as running, painted
// or not (a row of a table of 32 lasts 37 ms, and a browser without a graphics card draws a frame about every 40 ms).
async function run(P) {
  const page = P.page;
  await tab(P, 'main');
  await page.evaluate(() => {
    const R = window.__run = { t0: 0, done: 0, card: 0, kind: '', frames: 0, ticks: [], marks: [], chips: [] };
    document.querySelector('[data-testid=run]').addEventListener('pointerdown', () => { R.t0 = performance.now(); }, { once: true, capture: true });
    new MutationObserver(() => {
      const run = document.querySelector('[data-testid=truth] tbody tr.running'), k = run ? +run.dataset.testid.slice(10) : -1;
      if (k >= 0 && k !== R.marks[R.marks.length - 1]) R.marks.push(k);
    }).observe(document.querySelector('[data-testid=truth]'), { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    let last = '', lastRow = -1;
    const tick = () => {
      if (R.t0 && !R.card) R.frames++;
      const run = document.querySelector('[data-testid=truth] tbody tr.running');
      const k = run ? +run.dataset.testid.slice(10) : -1;
      if (k >= 0 && k !== lastRow) { lastRow = k; R.ticks.push({ k, t: Math.round(performance.now() - R.t0), done: document.querySelectorAll('[data-testid=truth] tbody tr.pass').length }); }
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
  return page.evaluate(() => { const R = window.__run; return { ms: R.done ? Math.round(R.done - R.t0) : -1, card: R.card ? Math.round(R.card - R.t0) : 0, kind: R.kind, frames: R.frames, ticks: R.ticks, marks: R.marks, chips: R.chips }; });
}
async function r(browser, size) {
  section('r  运行测试 on every reference: the rows tick down, verdict within 2 s (' + size.tag + ', load ' + os.loadavg()[0].toFixed(1) + ')');
  const P = await open(browser, size);
  try {
    for (const id of IDS) {
      const what = id + ' (' + size.tag + ')', n = COLS[id].steps;
      let res = null, tries = 0;
      // the 2 s are a promise about the game, not about a machine that three other suites are using: best of three
      for (; tries < 3; tries++) {
        await goto(P, id);
        await setCircuit(P, level(id).solution);
        await sleep(150);
        res = await run(P);
        if (res.kind === 'pass' && res.ms <= 2000) break;
        await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
      }
      check(res.kind === 'pass', what + ': the reference passes', res.kind);
      check(res.ms > 0 && res.ms <= 2000, what + ': the verdict (card and last star) ' + res.ms + ' ms after the press' + (tries ? ' (try ' + (tries + 1) + ')' : ''), res);
      const ks = res.ticks.map(x => x.k), ms = res.marks, down = l => l.every((k, i) => i === 0 || k > l[i - 1]);
      // eight rows and more; on a busy machine that draws fewer than 20 frames in that time, one row for every 2.5 frames
      // (a row is marked as running for six tenths of its time)
      const least = Math.min(n, 8, Math.floor(res.frames * 0.4));
      check(ks.length >= least && ks.length >= 2 && down(ks) && ks.every(k => ms.includes(k)), what + ': the running row ticks down the table (' + ks.length + ' of ' + n + ' rows seen running in ' + res.frames + ' frames, in order)', ks);
      check(down(ms) && ms[ms.length - 1] === n - 1, what + ': it goes to the last row (' + ms.length + ' of ' + n + ' rows marked as running, in order)', ms);
      check(res.ticks.every((x, i) => i === 0 || x.t >= res.ticks[i - 1].t) && res.ticks[res.ticks.length - 1].t >= 600 && res.ticks[res.ticks.length - 1].t <= 1500, what + ': the rows take about 1.2 s (today\'s pacing), not one instant', res.ticks.slice(-2));
      check(res.chips.some(c => /^第 \d+ \/ \d+ 步$/.test(c)) && res.chips[res.chips.length - 1] === '全部通过', what + ': the run badge counts the steps, then 全部通过', res.chips.slice(-3));
      await P.page.evaluate(() => SPICE.UI.debug.closeOverlays());
      await tab(P, 'info');
      const t = await table(P), L = await levelData(P, id);
      check(t.rows.every(x => /\bpass\b/.test(x.cls) && x.mark === '✓'), what + ': every row is marked ✓', t.rows.filter(x => x.mark !== '✓').map(x => x.n));
      check(t.rows.every((x, k) => same(x.act, L.num[k].act)), what + ': the 实际 halves show what the circuit gave in every step', t.rows.map((x, k) => same(x.act, L.num[k].act) ? null : [k, x.act, L.num[k].act]).filter(Boolean).slice(0, 3));
      check(t.rows.every(x => x.exp.every((e, j) => e === '–' || e === x.act[j])) && t.rows.every(x => x.actCls.every(c => !/\bbad\b/.test(c))), what + ': 实际 = 期望 wherever a step is checked; no red cell');
      check(t.rows[0].act.every(a => a === '?'), what + ': after power-on the lamps read ? (unknown)', t.rows[0].act);
      check(/\blive\b/.test(t.rows[n - 1].cls) && t.rows.filter(x => /\blive\b/.test(x.cls)).length === 1, what + ': after the run the board is at the last step (that row is the current one)', t.rows.filter(x => /\blive\b/.test(x.cls)).map(x => x.n));
      if (id === 'seq-5' || id === 'seq-7') await shot(P, id + '-passed');
    }
    check(!P.problems.length, 'r ' + size.tag + ': no console errors / warnings / network requests', P.problems);
  } catch (e) { check(false, 'r ' + size.tag + ' threw: ' + (e && e.stack || e)); }
  await P.ctx.close();
}

// ---------------------------------------------------------------- w: wrong circuits
// the message of a failing step as CONTRACT §8 gives it, from the row of SPICE.runLevel (not with the game's code)
const failInfo = (P, id, circuit) => P.page.evaluate(([id, c]) => {
  const lv = SPICE.LEVELS.find(l => l.id === id);
  const res = SPICE.runLevel(lv, c), k = res.firstFail, row = res.rows[k];
  const cols = names => { const out = []; names.forEach(n => { const g = (lv.groups || []).find(g => g.bits.includes(n)); const x = g || n; if (!out.includes(x)) out.push(x); }); return out; };
  const outs = cols(lv.outputs), ins = cols(lv.inputs);
  const num = (g, v) => g.bits.reduce((s, b) => s * 2 + v[b], 0);
  const show = (g, n) => (g.labels && g.labels[n] != null ? g.labels[n] : String(n));
  const one = v => (v === 0 || v === 1 ? '是 ' + v : v === 'Z' ? '悬空' : '是 ?（未知）');
  const list = [], badCols = [];
  outs.forEach((c, j) => {
    const bits = typeof c === 'string' ? [c] : c.bits;
    const bad = bits.filter(b => row.expected[b] != null && row.actual[b] !== row.expected[b]);
    if (!bad.length) return;
    badCols.push(j);
    if (typeof c === 'string') { list.push(c + ' 应为 ' + row.expected[c] + '，实际' + one(row.actual[c])); return; }
    const known = bits.every(b => row.actual[b] === 0 || row.actual[b] === 1);
    // some lamps of the group have no wire: those are named, one by one
    const open = bits.filter(b => row.actual[b] === 'Z');
    if (open.length && open.length < bits.length) { open.forEach(b => list.push(b + ' 应为 ' + row.expected[b] + '，实际悬空')); return; }
    list.push(c.name + ' 应为 ' + show(c, num(c, row.expected)) + '，实际' + (known ? '是 ' + show(c, num(c, row.actual)) : bits.every(b => row.actual[b] === 'Z') ? '悬空' : '是 ?（未知）'));
  });
  const inTxt = ins.map(c => {
    const v = lv.tests[k].inputs;
    if (typeof c !== 'string') return c.name + '=' + show(c, c.bits.reduce((s, b) => s * 2 + (v[b] ? 1 : 0), 0));
    const now = v[c] ? 1 : 0, was = k > 0 ? (lv.tests[k - 1].inputs[c] ? 1 : 0) : now;
    return c + '=' + ((lv.clocks || []).includes(c) && now !== was ? (now ? '↑' : '↓') : now);
  }).join('，');
  // a wrong lamp that is not known, and the engine noted something in this step: the message goes on with a reason
  const notes = (row.state || {}).notes || [], lost = lv.outputs.some(o => row.expected[o] != null && row.actual[o] === 'X');
  const why = !lost || !notes.length ? null : notes.some(n => n.kind === 'osc') ? /^。[^。]+(变成 [01] 的那一瞬间|一起变化的那一瞬间)，回路里的信号开始来回翻转，一直停不下来，所以这个值没能存住。$/ : '。' + row.state.warnings[0];
  return { k, passed: res.passed, why: why instanceof RegExp ? why.source : why, osc: why instanceof RegExp, engine: row.message, grouped: '第 ' + k + ' 步：' + list.join('；'), badCols, title: '这一步没通过（' + inTxt + '）', actual: row.actual, hasGroups: (lv.groups || []).length > 0, inputs: lv.tests[k].inputs, n: res.rows.length };
}, [id, JSON.parse(JSON.stringify(circuit))]);
const failCard = P => P.page.evaluate(() => {
  const f = document.querySelector('[data-testid=fail-message]');
  if (!f || f.hidden) return null;
  const chip = document.querySelector('.run-chip');
  return { t: f.querySelector('.body .t').textContent, d: (f.querySelector('.body .d') || {}).textContent || '', chip: chip ? chip.textContent : '' };   // (with ?fast=1 the badge is hidden at once; its words stay)
});
async function w(browser, size) {
  section('w  wrong circuits: the failing step, its red cell, its message (' + size.tag + ')');
  const P = await open(browser, size, 'unlockall=1&nostory=1&fast=1');
  try {
    for (const id of IDS) {
      const wrongs = level(id).wrong;
      for (let wi = 0; wi < wrongs.length; wi++) {
        if (size.touch && wi > 0 && id !== 'seq-7') continue;   // the phone: one wrong circuit a level, and all of seq-7's
        const what = id + ' 「' + wrongs[wi].why.slice(0, 14) + '…」 (' + size.tag + ')';
        await goto(P, id);
        await setCircuit(P, wrongs[wi].circuit);
        const F = await failInfo(P, id, wrongs[wi].circuit);
        if (!check(!F.passed && F.k >= 0, what + ': SPICE.runLevel fails it', F)) continue;
        await tab(P, 'main');
        await press(P, T('run'));
        await P.page.waitForFunction(() => { const f = document.querySelector('[data-testid=fail-message]'); return f && !f.hidden; }, null, { timeout: 5000 });
        const card = await failCard(P);
        await tab(P, 'info');
        const t = await table(P);
        const fails = t.rows.filter(x => /\bfail\b/.test(x.cls)).map(x => +x.n);
        check(same(fails, [F.k]) && t.rows[F.k].mark === '✗', what + ': step ' + F.k + ' is the failing row (✗)', fails);
        check(t.rows.every((x, k) => (k < F.k ? /\bpass\b/.test(x.cls) && x.mark === '✓' : k === F.k || (x.mark === '' && x.act.every(a => a === '·')))), what + ': the steps before it are ✓, the steps after it were not played');
        const red = t.rows[F.k].actCls.map((c, j) => (/\bbad\b/.test(c) ? j : -1)).filter(j => j >= 0);
        check(same(red, F.badCols), what + ': the wrong column of that step is red, the others are not', [red, F.badCols]);
        const redCss = await P.page.evaluate(k => Array.from(document.querySelectorAll('[data-testid=truth-row-' + k + '] .a.bad')).map(e => getComputedStyle(e).color), F.k);
        check(redCss.length > 0 && redCss.every(c => c === 'rgb(255, 77, 109)'), what + ': red is the game\'s red', redCss);
        check(/\blive\b/.test(t.rows[F.k].cls), what + ': the board stays at the failing step', t.rows.filter(x => /\blive\b/.test(x.cls)).map(x => x.n));
        const st = await P.page.evaluate(() => { const s = SPICE.UI.debug.state(); return { inputs: s.inputs, outputs: s.outputs, lamps: SPICE.UI.debug.editor().sim.outputs }; });
        check(same(st.outputs, F.actual) && same(st.lamps, F.actual) && Object.keys(F.inputs).every(n => st.inputs[n] === F.inputs[n]), what + ': the lamps and the switches show that step', st);
        check(card && card.chip === '第 ' + F.k + ' 步没通过' && card.t === F.title, what + ': the badge names the step, the title its switches', card);
        const says = (card, base) => !!card && card.d.startsWith(base) && (F.why === null ? card.d === base : F.osc ? new RegExp(F.why).test(card.d.slice(base.length)) : card.d === base + F.why);
        check(says(card, F.hasGroups ? F.grouped : F.engine), what + ': the message — ' + (F.hasGroups ? F.grouped : F.engine) + (F.why ? ' + a reason' : ''), [card && card.d, F.why]);
        if (!F.hasGroups) check(F.grouped === F.engine, what + ': (a level without groups: that is the engine\'s message as it is)', [F.grouped, F.engine]);
        else {
          // 按位 turns the message on screen into the engine's, 按数 back
          await press(P, T('truth-mode-bits')); await sleep(150);
          const c2 = await failCard(P);
          check(says(c2, F.engine), what + ' 按位: the engine\'s message, one sentence a lamp', c2 && c2.d);
          await press(P, T('truth-mode-num')); await sleep(150);
          const c3 = await failCard(P);
          check(says(c3, F.grouped), what + ' 按数 again: one sentence a group', c3 && c3.d);
        }
        if (wi === 0 && (id === 'seq-3' || id === 'seq-7')) await shot(P, id + '-failed');
      }
    }
    check(!P.problems.length, 'w ' + size.tag + ': no console errors / warnings / network requests', P.problems);
  } catch (e) { check(false, 'w ' + size.tag + ' threw: ' + (e && e.stack || e)); }
  await P.ctx.close();
}

// ---------------------------------------------------------------- c: click-to-replay
async function c(browser, size) {
  section('c  a click on a row: the board replays to that step (' + size.tag + ')');
  const P = await open(browser, size, 'unlockall=1&nostory=1&fast=1');
  const boardNow = () => P.page.evaluate(() => { const s = SPICE.UI.debug.state(); return { inputs: s.inputs, outputs: s.outputs, lamps: SPICE.UI.debug.editor().sim.outputs, chip: document.querySelector('.live-chip').textContent.replace(/\s+/g, ' ').trim() }; });
  const clickRow = async k => {
    await tab(P, 'info');
    await P.page.evaluate(k => document.querySelector('[data-testid=truth-row-' + k + ']').scrollIntoView({ block: 'center' }), k);
    await press(P, T('truth-row-' + k));
    await sleep(120);
  };
  try {
    for (const id of IDS) {
      const what = id + ' (' + size.tag + ')', n = COLS[id].steps;
      await goto(P, id);
      await setCircuit(P, level(id).solution);
      const L = await levelData(P, id);
      const rows = await P.page.evaluate(id => { const lv = SPICE.LEVELS.find(l => l.id === id); return SPICE.runLevel(lv, lv.solution).rows.map(r => r.actual); }, id);
      for (const k of [Math.floor(n / 2), n - 1, 2]) {
        await clickRow(k);
        const b = await boardNow(), t = await table(P);
        check(same(b.lamps, rows[k]) && same(b.outputs, rows[k]), what + ': a click on step ' + k + ' → the lamps are those of that step', [b.lamps, rows[k]]);
        check(L.inputs.every(i => b.inputs[i] === (L.tests[k].inputs[i] ? 1 : 0)), what + ': … and the switches show its row', b.inputs);
        check(t.rows.filter(x => /\blive\b/.test(x.cls)).length === 1 && /\blive\b/.test(t.rows[k].cls), what + ': … and row ' + k + ' is the current one', t.rows.filter(x => /\blive\b/.test(x.cls)).map(x => x.n));
        check(t.rows.every((x, i) => (i <= k ? same(x.act, L.num[i].act) : x.act.every(a => a === '·'))), what + ': … the rows down to ' + k + ' show what the replay gave, the rows after it nothing', t.rows.map((x, i) => (i <= k ? same(x.act, L.num[i].act) : x.act.every(a => a === '·')) ? null : [i, x.act]).filter(Boolean).slice(0, 3));
        check(t.rows.every(x => x.mark === '' && !/\b(pass|fail)\b/.test(x.cls) && x.actCls.every(c => !/\bbad\b/.test(c))), what + ': … a replay judges nothing (no marks, no red)');
      }
      // two steps with the same switches and another past: the board shows the past, not just the switches
      const pair = await P.page.evaluate(id => {
        const lv = SPICE.LEVELS.find(l => l.id === id), rows = SPICE.runLevel(lv, lv.solution).rows;
        for (let a = 1; a < rows.length; a++) for (let b = a + 1; b < rows.length; b++) {
          if (JSON.stringify(rows[a].inputs) === JSON.stringify(rows[b].inputs) && JSON.stringify(rows[a].actual) !== JSON.stringify(rows[b].actual) && !/X/.test(JSON.stringify(rows[a].actual) + JSON.stringify(rows[b].actual))) return [a, b];
        }
        return null;
      }, id);
      if (check(!!pair, what + ': the level has two steps with the same switches and other lamps', pair)) {
        await clickRow(pair[0]); const a = await boardNow();
        await clickRow(pair[1]); const b = await boardNow();
        check(same(a.inputs, b.inputs) && same(a.lamps, rows[pair[0]]) && same(b.lamps, rows[pair[1]]) && !same(a.lamps, b.lamps), what + ': steps ' + pair.join(' and ') + ' have the same switches; the board shows each one\'s own lamps (replayed from power-on)', [a.lamps, b.lamps]);
      }
      // a wrong circuit: the replay shows what THAT circuit does (the row's state of its own run)
      const wr = level(id).wrong[0].circuit;
      await setCircuit(P, wr);
      const F = await failInfo(P, id, wr);
      await clickRow(F.k);
      const bw = await boardNow();
      check(same(bw.lamps, F.actual), what + ': on a wrong circuit a click on its failing step ' + F.k + ' shows the wrong lamps', [bw.lamps, F.actual]);
      // a switch afterwards: the board leaves the table, no row is current
      await setCircuit(P, level(id).solution);
      await clickRow(3);
      const before = await table(P);
      await tab(P, 'main');
      // a switch that is in view and not under a chip (on the phone a big board is shown close up: 适配 first)
      await P.page.evaluate(() => SPICE.UI.debug.editor().fit());
      await sleep(350);
      const sw = await P.page.evaluate(() => {
        const ed = SPICE.UI.debug.editor(), host = document.querySelector('[data-testid=canvas]');
        for (const n of ed.level.inputs) {
          const r = ed.getScreenRect('input:' + n), x = r.x + r.w / 2, y = r.y + r.h / 2, e = document.elementFromPoint(x, y);
          if (e && e.tagName === 'CANVAS' && host.contains(e)) return { x, y, n };
        }
        return null;
      });
      if (!check(!!sw, what + ': a switch of the board is in view', sw)) continue;
      const in0 = (await boardNow()).inputs;
      if (P.touch) await P.page.touchscreen.tap(sw.x, sw.y); else await P.page.mouse.click(sw.x, sw.y);
      await sleep(150);
      const in1 = (await boardNow()).inputs;
      await tab(P, 'info');
      const after = await table(P);
      check(!same(in0, in1), what + ': a switch on the board is flipped', [in0, in1]);
      check(before.rows.some(x => /\blive\b/.test(x.cls)) && !after.rows.some(x => /\blive\b/.test(x.cls)) && after.rows.every(x => x.act.every(a => a === '·')), what + ': after that no row is current and the table shows no replayed values', after.rows.filter(x => /\blive\b/.test(x.cls)).map(x => x.n));
      // the keyboard: Enter on a row does what a click does
      if (!P.touch) {
        await P.page.focus(T('truth-row-5'));   // (a row that is not the table's Tab stop can still be focused by a script)
        await P.page.keyboard.press('Enter');
        await sleep(100);
        const kb = await boardNow();
        check(same(kb.lamps, rows[5]), what + ': Enter on a focused row replays it too', [kb.lamps, rows[5]]);
      }
      if (id === 'seq-4') { await clickRow(12); await shot(P, 'seq-4-replay'); await tab(P, 'main'); await shot(P, 'seq-4-replay-board'); }
    }
    check(!P.problems.length, 'c ' + size.tag + ': no console errors / warnings / network requests', P.problems);
  } catch (e) { check(false, 'c ' + size.tag + ' threw: ' + (e && e.stack || e)); }
  await P.ctx.close();
}

// ---------------------------------------------------------------- t: the tutorial target 'truth'
async function t(browser, size) {
  section('t  a tutorial step with target truth points at the 步骤表 (' + size.tag + ')');
  const P = await open(browser, size);
  try {
    await P.page.evaluate(() => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel('seq-1', { tutorial: true }); });
    await P.page.waitForSelector(T('tutorial'), { timeout: 5000 });
    await sleep(900);
    const look = () => P.page.evaluate(() => {
      const s = SPICE.UI.debug.state().tutorial, box = e => { if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom }; };
      const truth = document.querySelector('[data-testid=truth]'), wrap = truth.querySelector('.tt-wrap'), ring = document.querySelector('.tut-ring'), bub = document.querySelector('[data-testid=tutorial]');
      const info = document.querySelector('.p-info'), tr = SPICE.UI.debug.targetRect('truth');
      const rows = Array.from(wrap.querySelectorAll('tbody tr'));
      const vis = rows.filter(r => { const b = r.getBoundingClientRect(); const e = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2); return !!e && (r.contains(e) || (!bub.contains(e) && b.top >= 0 && b.bottom <= innerHeight && wrap.contains(e))); }).length;
      return { s, steps: /\bsteps\b/.test(truth.className), truth: box(truth), wrap: box(wrap), ring: ring && !ring.hidden ? box(ring) : null, bub: box(bub), text: bub.textContent, infoShown: !!info && info.getClientRects().length > 0, tr, rows: rows.length, vis, vw: innerWidth, vh: innerHeight };
    });
    const a = await look();
    check(a.s && a.s.index === 0 && a.s.target === 'truth' && a.s.view === 'ok', 'tutorial (' + size.tag + '): step 1 is on its target truth, in view', a.s);
    check(a.steps && a.infoShown, 'tutorial (' + size.tag + '): the panel with the 步骤表 is on screen' + (size.touch ? ' (the 任务 tab was opened)' : ''), [a.steps, a.infoShown]);
    check(a.tr && Math.abs(a.tr.x - a.truth.x) < 1 && Math.abs(a.tr.w - a.truth.w) < 1 && Math.abs(a.tr.h - a.truth.h) < 1, 'tutorial (' + size.tag + '): the target truth is the 步骤表\'s section', [a.tr, a.truth]);
    const ov = (r, b) => Math.max(0, Math.min(r.r, b.r) - Math.max(r.x, b.x)) * Math.max(0, Math.min(r.b, b.b) - Math.max(r.y, b.y));
    check(a.ring && ov(a.ring, a.wrap) > 0.5 * Math.min(a.wrap.w * a.wrap.h, a.ring.w * a.ring.h), 'tutorial (' + size.tag + '): the ring is on the table', [a.ring, a.wrap]);
    check(a.bub.x >= 0 && a.bub.r <= a.vw + 0.5 && a.bub.y >= 0 && a.bub.b <= a.vh + 0.5, 'tutorial (' + size.tag + '): the bubble is on screen', a.bub);
    check(a.vis >= 6, 'tutorial (' + size.tag + '): the bubble leaves rows of the table to read (' + a.vis + ' of ' + a.rows + ')', a.vis);
    const rowH = await P.page.evaluate(() => document.querySelector('.tt-steps tbody tr').getBoundingClientRect().height);
    check(size.touch ? rowH >= 24 && rowH <= 31 : Math.abs(rowH - 22) < 0.2, 'tutorial (' + size.tag + '): the rows keep their height (' + rowH + ' px)', rowH);
    await shot(P, 'tutorial');
    await press(P, T('tutorial-next'));
    await sleep(600);
    const b = await look();
    check(b.s && b.s.index === 1 && b.s.target === 'truth' && b.s.view === 'ok' && b.text.indexOf('不检查') >= 0 && b.text.indexOf('未知') >= 0, 'tutorial (' + size.tag + '): step 2 is on the 步骤表 too, and says what 「?」 and 「–」 mean', [b.s, b.text]);
    // a row can be clicked while the bubble is there (the step table is not covered by a shield)
    const free = await P.page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.tt-steps tbody tr'));
      for (const r of rows) { const q = r.getBoundingClientRect(); const e = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); if (e && r.contains(e)) return r.dataset.testid; }
      return null;
    });
    if (check(!!free, 'tutorial (' + size.tag + '): a row of the table is free to press', free)) {
      await press(P, T(free)); await sleep(150);
      const live = await P.page.evaluate(() => { const r = document.querySelector('.tt-steps tbody tr.live'); return r ? r.dataset.testid : null; });
      check(live === free, 'tutorial (' + size.tag + '): … and a press on it replays that step', [live, free]);
    }
    await press(P, T('tutorial-next'));
    await sleep(700);
    const c3 = await P.page.evaluate(() => SPICE.UI.debug.state().tutorial);
    check(c3 && c3.index === 2 && c3.target === 'palette:NOR' && c3.view === 'ok', 'tutorial (' + size.tag + '): step 3 goes on to the 零件栏' + (size.touch ? ' (back on the 电路 tab)' : ''), c3);
    check(!P.problems.length, 't ' + size.tag + ': no console errors / warnings / network requests', P.problems);
  } catch (e) { check(false, 't ' + size.tag + ' threw: ' + (e && e.stack || e)); }
  await P.ctx.close();
}

// ---------------------------------------------------------------- o: the other levels
async function o(browser, size) {
  section('o  the 真值表 of the other levels has nothing of the 步骤表 (' + size.tag + ')');
  const P = await open(browser, size, 'unlockall=1&nostory=1&fast=1');
  try {
    // Compare the actual level ids. The 23 main levels and all their exercises use truth tables.
    const { ids, expected } = await P.page.evaluate(() => ({
      ids: SPICE.LEVELS.filter(l => !l.sequence && !l.bus && (l.mode === 'switch' || l.mode === 'gate')).map(l => l.id),
      expected: SPICE.LEVELS.map(l => l.id).filter(id => /^(mos|gate|add|alu)-/.test(id)),
    }));
    check(expected.length === 71 && ids.join() === expected.join(), 'all levels in tiers 1–4 have a 真值表', { ids, expected });
    const bad = [];
    for (const id of ids) {
      await P.page.evaluate(id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id);
      const x = await P.page.evaluate(() => {
        const truth = document.querySelector('[data-testid=truth]'), tt = truth.querySelector('table');
        return { cls: truth.className, tt: tt.className, title: Array.from(truth.querySelector('.sec-h').childNodes).filter(n => n.nodeType === 3).map(n => n.data).join('').trim(), legend: !!truth.querySelector('.st-legend'),
          col: !!tt.querySelector('colgroup'), stepCells: tt.querySelectorAll('.st-n, .st-in, .st-out, .st-ea').length, tip: truth.querySelector('.tt-tip span').textContent, note: truth.querySelector('.sec-h .note').textContent,
          sticky: getComputedStyle(tt.querySelector('thead')).position, over: getComputedStyle(truth.querySelector('.tt-wrap')).overflowY, rowTitle: (tt.querySelector('tbody tr') || {}).title };
      });
      if (x.cls !== 'truth' || /steps/.test(x.tt) || x.title !== '真值表' || x.legend || x.col || x.stepCells || x.tip !== '点真值表里的一行，输入开关就会拨成那一组，马上能看到实际输出。' || !/^\d+ 行测试$/.test(x.note) || x.sticky !== 'static' || x.over !== 'hidden' || x.rowTitle !== '点一下这一行，就把输入开关设成这一行的组合') bad.push([id, x]);
    }
    check(!bad.length, 'every one of them (' + size.tag + '): 真值表, its own words, no legend, no step cells, no sticky header', bad.slice(0, 2));
    // v1.6: a level in volts has neither table: its 任务 panel holds the 打印纸
    const volts = await P.page.evaluate(() => SPICE.LEVELS.filter(l => l.mode === 'analog').map(l => l.id)), badV = [];
    check(volts.length === 33, 'all eleven CANCER and SPICE boards and their 22 exercises use volts', volts);
    for (const id of volts) {
      await P.page.evaluate(id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id);
      const x = await P.page.evaluate(() => {
        const box = document.querySelector('.p-info'), paper = box.querySelectorAll('[data-testid=paper]').length;
        return { paper, tables: document.querySelectorAll('[data-testid=truth], table.tt, .st-legend').length, words: (box.textContent.match(/步骤表|真值表|重新上电/g) || []).join(), repower: !!document.querySelector('[data-testid=repower]') };
      });
      if (x.paper !== 1 || x.tables || x.words || x.repower) badV.push([id, x]);
    }
    check(!badV.length, 'every one of these (' + size.tag + '): one 打印纸, no table, none of the words of one, no 「重新上电」', badV.slice(0, 2));
    check(!P.problems.length, 'o ' + size.tag + ': no console errors / warnings / network requests', P.problems);
  } catch (e) { check(false, 'o ' + size.tag + ' threw: ' + (e && e.stack || e)); }
  await P.ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  const only = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7);
  const parts = { s, r, w, c, t, o };
  try {
    for (const name of Object.keys(parts)) {
      if (only && !only.includes(name)) continue;
      for (const size of SIZES) await parts[name](browser, size);
    }
  } finally { await browser.close(); }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})();
