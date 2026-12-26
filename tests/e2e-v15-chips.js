#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the v1.5 engine work (docs/DESIGN-v15-seq.md §3.10 E1, E2).
//   node tests/e2e-v15-chips.js [--shots=<folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. It builds its own page
// (dist/SPICE-v15-seq.html, tests/fixtures/v15-seq.js): the game with its seven sequence levels.
//   c  the seven parts with memory as chips: the type name is clear of the pin names, the clock pin of a clocked
//      part carries its triangle and its name stands behind it; 390×844 and 1440×900
//   r  the engine in the page: every reference passes with three stars in SPICE.runLevel, a row's state shows on the
//      board (editor.setSimResult(row.sim)), SPICE.seq steps on from it; 运行测试 on a reference gives 通过
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const FIX = require('./fixtures/v15-seq.js').build();
const URL_FAST = pathToFileURL(FIX.file).href + '?fast=1&unlockall=1&nostory=1';
const VERBOSE = process.argv.includes('-v');
const SHOTS = (process.argv.find(a => a.indexOf('--shots=') === 0) || '').slice(8);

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
const dbg = (page, fn, arg) => page.evaluate(fn, arg);
const PHONE = { w: 390, h: 844, touch: true }, DESK = { w: 1440, h: 900 };
async function open(browser, size) {
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1 },
    size.touch ? { hasTouch: true, isMobile: true } : {}));
  const page = await ctx.newPage();
  const problems = watch(page, size.w + 'x' + size.h);
  await page.goto(URL_FAST);
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  return { ctx, page, problems };
}
async function goto(page, id) {
  await dbg(page, (id) => { SPICE.UI.debug.gotoLevel(id); }, id);
  await page.waitForSelector('[data-testid=level-screen]');
  await sleep(120);
  await dbg(page, () => {
    const t = document.querySelector('.lv-tabs .tab-main');
    if (t && getComputedStyle(t.parentNode).display !== 'none' && getComputedStyle(t).display !== 'none' && t.getAttribute('aria-selected') !== 'true') t.click();
  });
  await sleep(150);
}

// ---------------------------------------------------------------- c: the chips
async function c(browser) {
  section('c  the parts with memory as chips: type name, pin names, clock mark');
  const SETS = [['SR', 'DLATCH', 'DFF', 'REG4'], ['CNT4', 'RAM2', 'ACC', 'ADD4']];
  for (const [size, tag] of [[DESK, 'desktop'], [PHONE, 'phone']]) {
    const { ctx, page, problems } = await open(browser, size);
    try {
      await goto(page, 'seq-7');
      for (const set of SETS) {
        await dbg(page, (set) => { const ed = SPICE.UI.debug.editor(); ed.load(ed.level, { comps: set.map((t, i) => ({ id: 'X' + (i + 1), type: t, x: 260 + i * 160, y: 300 })), wires: [] }); ed.focusParts(); }, set);
        await sleep(200);
        const f = await dbg(page, (set) => {
          const ed = SPICE.UI.debug.editor();
          const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
          return set.map(type => {
            const lib = SPICE.LIB[type], label = lib.short || type, clock = lib.clocked ? lib.clock : null;
            const g = SPICE.Editor.geom(type), comp = ed.comps.find(k => k.type === type);
            const [x0, y0, x1, y1] = g.box;
            // what the editor draws: every canvas call of _drawChip, recorded
            const calls = [];
            const rec = new Proxy({}, { get: (t, k) => (k in t ? t[k] : (...a) => { calls.push([k].concat(a)); return { width: ed._textW(String(a[0]), 8.5, '600') }; }), set: (t, k, v) => { t[k] = v; return true; } });
            const texts = [];
            const text0 = ed._text;
            ed._text = function (cx, s, x, y, sz, col, align) { texts.push({ s: String(s), x, y, sz, align }); };
            try { ed._drawChip(rec, comp, g); } finally { ed._text = text0; }
            const ppx = ed._fontPx(8.5), size = label.length > 3 ? 10 : 12, px = ed._fontPx(size), w = ed._textW(label, size, '700');
            const names = lib.pins.map(p => {
              const t = texts.find(k => k.s === p.name && k.sz === 8.5), pw = ed._textW(p.name, 8.5, '600');
              return t ? { n: p.name, x: t.x, r: t.align === 'left' ? [t.x, t.y - ppx / 2, t.x + pw, t.y + ppx / 2] : [t.x - pw, t.y - ppx / 2, t.x, t.y + ppx / 2] } : { n: p.name, r: null };
            });
            // the type name: through _text, or, in smaller letters, by fillText (the factor is in the font)
            let lab = texts.find(k => k.s === label && k.sz === size), small = 1;
            if (!lab) {
              const i = calls.findIndex(k => k[0] === 'fillText' && k[1] === label);
              if (i >= 0) { lab = { x: calls[i][2], y: calls[i][3] - 0.5 }; small = parseFloat(/([\d.]+)px/.exec(rec.font)[1]) / px; }
            } else lab.y -= 0.5;
            const lr = lab ? [lab.x - small * w / 2, lab.y - small * px / 2, lab.x + small * w / 2, lab.y + small * px / 2] : null;
            const hits = lr ? names.filter(k => k.r && gap(lr, k.r) < 0).map(k => k.n) : ['no label'];
            const rows = [];
            names.forEach((a, i) => names.forEach((b, j) => { if (j > i && a.r && b.r && gap(a.r, b.r) < 1) rows.push(a.n + '/' + b.n); }));
            // the triangle: moveTo(x0, y − 5), lineTo(x0 + 7, y), lineTo(x0, y + 5) at the clock pin's row
            const tri = [];
            calls.forEach((k, i) => {
              if (k[0] === 'moveTo' && k[1] === x0 && (calls[i + 1] || [])[0] === 'lineTo' && calls[i + 1][1] > x0 && (calls[i + 2] || [])[0] === 'lineTo' && calls[i + 2][1] === x0) tri.push([k[2], calls[i + 1][1] - x0, calls[i + 1][2], calls[i + 2][2]]);
            });
            const cy = clock ? g.pins[clock][1] : null;
            const cn = clock ? names.find(k => k.n === clock) : null;
            return {
              type, clock, hits, rows, tri, cy, missing: names.filter(k => !k.r).map(k => k.n),
              inside: !!lr && lr[0] >= x0 + 2 && lr[2] <= x1 - 2 && lr[1] >= y0 && lr[3] <= y1,
              clockNameAt: cn && cn.r ? cn.x - x0 : null, plainNameAt: (names.find(k => k.r && k.n !== clock && g.pins[k.n][0] < 0) || {}).x - x0,
              px: ppx * ed.scale, labelPx: small * px * ed.scale, there: !!comp, drawAs: g.drawAs,
            };
          });
        }, set);
        f.forEach(x => {
          check(x.there && x.drawAs === 'CHIP' && !x.missing.length, x.type + ' (' + tag + '): drawn as a chip with every pin name', x);
          check(!x.hits.length && x.inside, x.type + ' (' + tag + '): the type name is inside the body and on no pin name', x);
          check(!x.rows.length, x.type + ' (' + tag + '): pin names on the two sides of a row do not meet', x.rows);
          check(x.px >= 6, x.type + ' (' + tag + '): pin names are ' + x.px.toFixed(1) + ' px tall on the screen', x.px);
          check(x.labelPx >= 6.8, x.type + ' (' + tag + '): the type name is ' + x.labelPx.toFixed(1) + ' px tall on the screen', x.labelPx);
          if (x.clock) {
            check(x.tri.length === 1 && x.tri[0][2] === x.cy && x.tri[0][0] === x.cy - 5 && x.tri[0][3] === x.cy + 5 && x.tri[0][1] === 7,
              x.type + ' (' + tag + '): one triangle, on the row of ' + x.clock + ', pointing into the body', x);
            check(x.clockNameAt === x.plainNameAt + 7, x.type + ' (' + tag + '): the name ' + x.clock + ' stands behind the triangle', [x.clockNameAt, x.plainNameAt]);
          } else check(x.tri.length === 0, x.type + ' (' + tag + '): no clock mark', x.tri);
        });
        if (SHOTS) { const box = await page.locator('[data-testid=canvas]').boundingBox(); fs.mkdirSync(SHOTS, { recursive: true }); await sleep(300); await page.screenshot({ path: path.join(SHOTS, 'v15-chips-' + tag + '-' + set[0] + '.png'), clip: box }); }
      }
      check(!problems.length, 'c ' + tag + ': no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'c ' + tag + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- r: the engine in the page
async function r(browser) {
  section('r  the sequential engine in the built page');
  const { ctx, page, problems } = await open(browser, DESK);
  try {
    const res = await dbg(page, () => SPICE.LEVELS.filter(l => l.tier === 'seq' && l.sequence).map(l => {
      const t0 = performance.now();
      let r = null;
      for (let k = 0; k < 20; k++) r = SPICE.runLevel(l, l.solution);
      return { id: l.id, passed: r.passed, stars: r.stars, rows: r.rows.length, steps: r.rows.every((x, k) => x.step === k && !!x.state), ms: (performance.now() - t0) / 20 };
    }));
    check(res.length === 21, 'seven sequence levels with two exercises each', res.map(x => x.id));
    res.forEach(x => {
      check(x.passed && x.stars === 3 && x.steps, x.id + ': the reference passes with three stars; every row has step and state', x);
      check(x.ms < 2, x.id + ': a run takes ' + x.ms.toFixed(2) + ' ms in the page (mean of 20)', x.ms);
    });
    await goto(page, 'seq-4');
    await dbg(page, () => { const l = SPICE.LEVELS.find(l => l.id === 'seq-4'); SPICE.UI.debug.setCircuit(l.solution); });
    await sleep(200);
    const shown = await dbg(page, () => {
      const l = SPICE.LEVELS.find(l => l.id === 'seq-4'), ed = SPICE.UI.debug.editor();
      const c = SPICE.UI.debug.getCircuit();
      const run = SPICE.runLevel(l, c), M = SPICE.seq.compile(l, c);
      const k = run.rows.findIndex(x => x.actual.Q3 === 1 || x.actual.Q0 === 1);
      ed.setSimResult(run.rows[k].sim);
      const lamp = ed.sim.outputs;
      const next = SPICE.seq.step(M, run.rows[k].state, l.tests[k + 1].inputs);
      ed.setSimResult(SPICE.seq.view(M, next));
      return { k, lamp, want: run.rows[k].actual, next: SPICE.seq.outputs(M, next), wantNext: run.rows[k + 1].actual, board: ed.sim.outputs };
    });
    check(JSON.stringify(shown.lamp) === JSON.stringify(shown.want), 'seq-4: row ' + shown.k + ' of the run shows on the board through editor.setSimResult(row.sim)', shown);
    check(JSON.stringify(shown.next) === JSON.stringify(shown.wantNext) && JSON.stringify(shown.board) === JSON.stringify(shown.wantNext), 'seq-4: SPICE.seq.step from that row\'s state gives the next row', shown);
    if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await sleep(300); await page.screenshot({ path: path.join(SHOTS, 'v15-seq4-board.png') }); }
    check(!problems.length, 'r: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'r threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try { await c(browser); await r(browser); } finally { await browser.close(); }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})();
