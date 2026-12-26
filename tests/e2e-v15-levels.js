#!/usr/bin/env node
// SPICE：静电纪元 — the seven levels of tier 5 (时序与存储器, seq-1 … seq-7) played by hand in the built game
// (docs/DESIGN-v15-seq.md §2, items E9 and E10).
//   node build.js && node tests/e2e-v15-levels.js [--only=<letters>] [--all] [--shots=<folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. Every press is a real pointer: the mouse
// at 1440×900, one finger at 390×844 (tests/fixtures/board-driver.js).
//   g  seq-1 with its whole guide, and the two bubbles of seq-3 (its clock is the first one): every bubble is followed
//      as it says. Each one points at something in view and does not lie over it; the board shows what the next bubble
//      says (Q on, Q still on; CLK 1 while it is held, 0 after); 「运行测试」 on seq-1 gives ★★★
//   p  what a player sees first on each level: the goal, whole; every part of the 零件栏, whole and with its name; the
//      first ten steps of the 步骤表 without scrolling; and room for the reference's parts where the reference has them
//   h  the last step: the board as the three hints describe it, without the step hint 3 leaves (tests/steps/seq.js),
//      does not pass; that step done by hand gives ★★★
//   b  from an empty board to ★★★ by hand: seq-4 and seq-7 by touch, seq-6 by mouse (--all: every level, both ways);
//      the verdict comes within 2 s at the game's own pace
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { sleep, dbg, waitFor, pointer, hands, build } = require('./fixtures/board-driver.js');
const { gameLevels, IDS } = require('./fixtures/v15-seq.js');

const DIST = process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html');
const BASE = pathToFileURL(DIST).href + '?unlockall=1&nostory=1';
const LEVELS = gameLevels();
const VERBOSE = process.argv.includes('-v'), ALL = process.argv.includes('--all');
const ONLY = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7);
const SHOTS = (process.argv.find(a => a.indexOf('--shots=') === 0) || '').slice(8);
const T = id => '[data-testid="' + id + '"]';
const DESK = { tag: 'desktop 1440×900, mouse', w: 1440, h: 900 }, PHONE = { tag: 'phone 390×844, touch', w: 390, h: 844, touch: true };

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
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1 }, size.touch ? { hasTouch: true, isMobile: true } : {}));
  const page = await ctx.newPage();
  const problems = watch(page, size.tag);
  await page.goto(BASE + (flags || ''));
  await page.waitForSelector(T('title-screen'), { timeout: 10000 });
  return { ctx, page, problems, P: await pointer(page, !!size.touch), size };
}
async function goto(page, id, opts) {
  await dbg(page, ([id, o]) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, o || undefined); }, [id, opts || null]);
  await page.waitForSelector(T('level-screen'));
  await sleep(300);
}
const state = page => dbg(page, () => { const s = SPICE.UI.debug.state(); return { level: s.level, tutorial: s.tutorial, inputs: s.inputs, outputs: s.outputs, running: s.running, last: s.lastResult, result: s.result }; });
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
// press the middle of an element of the page (the 零件栏, a button), as a finger or the mouse does
async function press(o, sel) {
  const loc = o.page.locator(sel);
  await loc.scrollIntoViewIfNeeded();
  const b = await loc.boundingBox();
  await o.P.tap({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
}
// 「运行测试」 pressed; → { last: the result (null: no verdict came), ms: until the verdict stands on the screen (the card,
// or the red message; the one of an earlier run is closed before this is called) }
async function runTests(o) {
  const t0 = Date.now();
  await press(o, T('run'));
  const came = await waitFor(o.page, () => { const s = SPICE.UI.debug.state(), f = document.querySelector('[data-testid=fail-message]'); return !s.running && !!s.lastResult && (s.result || (f && !f.hidden)); }, null, 15000);
  return { last: came ? (await state(o.page)).last : null, ms: Date.now() - t0 };
}
const pinOf = s => { const i = s.lastIndexOf('.'); return { comp: s.slice(0, i), pin: s.slice(i + 1) }; };   // 'IN:R.P' → { comp: 'IN:R', pin: 'P' }

// ---------------------------------------------------------------- g: the guide of seq-1, the clock bubbles of seq-3
async function g(browser) {
  check(LEVELS.filter(l => (l.tutorial || []).length).map(l => l.id).join() === 'seq-1,seq-3', 'two levels of the tier have bubbles: seq-1 and seq-3');
  for (const lv of LEVELS.filter(l => (l.tutorial || []).length)) for (const size of [DESK, PHONE]) {
    section('g  ' + lv.id + ' with its guide (' + size.tag + ')');
    const o = await open(browser, size), page = o.page, tag = lv.id + ' ' + (size.touch ? 'phone' : 'desktop'), name = lv.id + '-' + (size.touch ? 'phone' : 'desktop');
    try {
      await goto(page, lv.id, { tutorial: true });
      await page.waitForSelector(T('tutorial'), { timeout: 5000 });
      const H = hands(page, o.P), n = lv.tutorial.length;
      let i = 0;
      for (; i < n; i++) {
        if (!check(await waitFor(page, i => { const t = SPICE.UI.debug.state().tutorial; return !!t && t.index === i; }, i, 6000), tag + ' bubble ' + (i + 1) + ' of ' + n + ' comes', (await state(page)).tutorial)) break;
        await sleep(650);   // the bubble has moved to its place
        const step = lv.tutorial[i], at = tag + ' bubble ' + (i + 1) + ' 「' + step.text.slice(0, 12) + '…」';
        const f = await dbg(page, target => {
          const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(), s = SPICE.UI.debug.state(), t = SPICE.UI.debug.targetRect(target);
          return { text: document.querySelector('[data-testid=tutorial] .txt').textContent, view: s.tutorial.view, t, b: [b.left, b.top, b.right, b.bottom], vw: innerWidth, vh: innerHeight, out: s.outputs };
        }, step.target);
        check(f.text === step.text && f.view === 'ok', at + ': its text, and its target ' + step.target + ' is in view', [f.text, f.view]);
        check(f.b[0] >= -0.5 && f.b[1] >= -0.5 && f.b[2] <= f.vw + 0.5 && f.b[3] <= f.vh + 0.5, at + ': the bubble is on the screen', f.b);
        // (the 步骤表 is taller than a phone: there the bubble leaves rows to read, tests/e2e-v15-steps.js section t)
        if (step.target !== 'truth') check(f.t && !(f.t.x < f.b[2] && f.t.x + f.t.w > f.b[0] && f.t.y < f.b[3] && f.t.y + f.t.h > f.b[1]), at + ': the bubble does not lie over what it points at', [f.t, f.b]);
        if (/Q 亮了/.test(step.text)) check(f.out.Q === 0 && f.out.QN === 1, at + ': before the flip Q is out (or nobody would see it light)', f.out);
        if (/拨回去/.test(step.text)) check(f.out.Q === 1 && f.out.QN === 0, at + ': S is on, Q has lit and QN is out, as the bubble before said', f.out);
        if (/它记住了/.test(step.text)) check(f.out.Q === 1 && f.out.QN === 0 && (await state(page)).inputs.S === 0, at + ': S is off again and Q is still lit', f.out);
        await shot(page, 'guide-' + name + '-' + String(i + 1).padStart(2, '0'));
        // what the bubble asks for
        const m = /^(\w+):?(.*)$/.exec(step.until);
        if (m[1] === 'next') await press(o, T('tutorial-next'));
        else if (m[1] === 'placed') await press(o, T('palette-' + m[2]));
        else if (m[1] === 'wire') { const e = /^(.+)-([^-]+)$/.exec(m[2]); await H.wire(pinOf(e[1]), pinOf(e[2])); }
        else if (m[1] === 'toggled') {
          const r = await dbg(page, t => SPICE.UI.debug.editor().getScreenRect(t), step.target), mid = { x: r.x + r.w / 2, y: r.y + r.h / 2 }, sw = step.target.slice('input:'.length);
          if ((lv.clocks || []).includes(sw)) {   // a button: 1 while it is held, 0 when it is let go
            let held = null;
            await o.P.drag(mid, mid, { steps: 2, hold: async () => { held = (await state(page)).inputs[sw]; } });
            check(held === 1 && (await state(page)).inputs[sw] === 0, at + ': ' + sw + ' is 1 while it is held and 0 after, as the bubble says', held);
          } else await o.P.tap(mid);
        }
        else if (m[1] === 'ran') {
          const r = await runTests(o);
          check(r.last && r.last.passed && r.last.stars === 3, tag + ': 「运行测试」 on what the bubbles built: passed with ★★★', r.last);
          check(r.ms <= 2000, tag + ': the verdict within 2 s (' + r.ms + ' ms)', r.ms);
        } else check(false, at + ': unknown kind of step', step.until);
      }
      check(i === n, tag + ': all ' + n + ' bubbles were followed to the end', i);
      check(!H.misses.length, tag + ': every wire landed on the pins the bubbles name', H.misses);
      check(H.stats.pans === 0, tag + ': the view never had to be dragged: what a bubble asks for is in view', H.stats);
      check(await waitFor(page, () => !document.querySelector('[data-testid=tutorial]')), tag + ': the guide is gone after its last bubble');
      check(await waitFor(page, () => { const c = document.querySelector('[data-testid=canvas]'); return !!c && c.getClientRects().length > 0; }), tag + ': and the board is in front');
      await shot(page, 'guide-' + name + '-after');
      check(!o.problems.length, 'g ' + tag + ': no console errors / warnings / network requests', o.problems);
    } catch (e) { check(false, 'g ' + tag + ' threw: ' + (e && e.stack || e)); }
    await o.ctx.close();
  }
}

// ---------------------------------------------------------------- p: what is on screen when a level opens
async function p(browser) {
  for (const size of [DESK, PHONE]) {
    const tag = size.touch ? 'phone' : 'desktop';
    section('p  the goal and the 零件栏 of the seven levels (' + size.tag + ')');
    const o = await open(browser, size, '&fast=1'), page = o.page;
    try {
      for (const lv of LEVELS) {
        await goto(page, lv.id);
        // the goal: over the board on a phone, in the 任务 panel beside the board on a desktop
        const f = await dbg(page, () => {
          const chip = document.querySelector('.goal-chip'), over = chip.getClientRects().length > 0, e = over ? chip : document.querySelector('.goal .txt');
          const b = e.getBoundingClientRect(), box = (over ? document.querySelector('.canvas-wrap') : e.closest('.panel')).getBoundingClientRect(), at = document.elementFromPoint(b.left + b.width / 2, b.bottom - 3);
          return { over, text: e.textContent, cut: e.scrollHeight > e.clientHeight + 1 || e.scrollWidth > e.clientWidth + 1, share: b.height / box.height,
            in: b.width > 0 && b.left >= box.left - 0.5 && b.right <= box.right + 0.5 && b.top >= box.top - 0.5 && b.bottom <= box.bottom + 0.5 && (over || e.contains(at)) };
        });
        check(f.text.indexOf(lv.goal) >= 0 && !f.cut && f.in && f.over === !!size.touch, tag + ' ' + lv.id + ': the whole goal stands ' + (size.touch ? 'over the board' : 'beside the board'), f);
        check(f.share <= 0.2, tag + ' ' + lv.id + ': and takes at most a fifth of the height there (' + Math.round(f.share * 100) + ' %)', f.share);
        const bad = [];
        for (const type of lv.palette) {
          const loc = page.locator(T('palette-' + type));
          if (await loc.count() !== 1) { bad.push([type, 'missing']); continue; }
          await loc.scrollIntoViewIfNeeded();
          const q = await loc.evaluate(b => {
            const r = b.getBoundingClientRect(), box = b.parentNode.getBoundingClientRect(), cut = Array.from(b.querySelectorAll('*')).filter(e => e.children.length === 0 && e.textContent.trim() && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline').map(e => e.textContent);
            const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
            return { whole: r.left >= Math.min(0, box.left) - 0.5 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5, cut, free: !!at && b.contains(at), h: r.height, w: r.width };
          });
          if (!q.whole || q.cut.length || !q.free || (size.touch && Math.min(q.w, q.h) < 44)) bad.push([type, q]);
        }
        const all = await page.locator('[data-testid^="palette-"]').count();
        check(!bad.length && all === lv.palette.length, tag + ' ' + lv.id + ': the 零件栏 holds its ' + lv.palette.length + ' parts, each whole, named and free to press', [all, bad]);
        await shot(page, 'open-' + tag + '-' + lv.id);
        // the 步骤表 as it opens: its first ten steps are in view, and they tell the level's idea (tests/seq-steps.test.js).
        // (Once the level has its client and brief, they stand above the table and take four or five rows of a phone.)
        if (size.touch) { await press(o, '.lv-tabs .tab-info'); await sleep(150); }
        const rows = await dbg(page, () => Array.from(document.querySelectorAll('[data-testid^="truth-row-"]')).map(r => {
          const b = r.getBoundingClientRect(), e = b.height && b.bottom <= innerHeight ? document.elementFromPoint(b.left + 20, b.bottom - 2) : null;
          return !!e && r.contains(e);
        }));
        const first = rows.indexOf(false) < 0 ? rows.length : rows.indexOf(false);
        check(first >= (lv.brief || lv.client ? 6 : 10), tag + ' ' + lv.id + ': without scrolling the first ' + first + ' of its ' + rows.length + ' steps are in view', rows);
        if (size.touch) { await shot(page, 'steps-' + tag + '-' + lv.id); await press(o, '.lv-tabs .tab-main'); }
        // room for the parts: dropped one after another where the reference has them, they stay there (a dropped part
        // keeps 20 units from the others: with too little room the last one used to land in another column)
        else {
          const off = await dbg(page, () => {
            const ed = SPICE.UI.debug.editor(), sol = SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level).solution, out = [];
            for (const c of sol.comps) {
              const id = ed.addComponent(c.type, { x: c.x, y: c.y }), k = ed.getCircuit().comps.find(q => q.id === id);
              if (Math.max(Math.abs(k.x - c.x), Math.abs(k.y - c.y)) > 20) out.push([c.id, c.type, [c.x, c.y], [k.x, k.y]]);
            }
            SPICE.UI.debug.setCircuit({ comps: [], wires: [] });
            return out;
          });
          check(!off.length, tag + ' ' + lv.id + ': the ' + lv.solution.comps.length + ' parts of the reference, dropped one by one at their places, stay there', off);
        }
      }
      check(!o.problems.length, 'p ' + tag + ': no console errors / warnings / network requests', o.problems);
    } catch (e) { check(false, 'p ' + tag + ' threw: ' + (e && e.stack || e)); }
    await o.ctx.close();
  }
}

// ---------------------------------------------------------------- h: the step hint 3 leaves
// Everything else of the reference is what hints 1 to 3 say; parts and wires of the step are named here (the ids of
// the reference). In words: tests/steps/seq.js; that the hints really say the rest: tests/hints-steps.test.js.
const LEFT = {
  'seq-1': { wires: /^IN:[SR]\.P-/ },                       // which NOR takes R, which S
  'seq-2': { parts: ['X1', 'X3'] },                         // R = 非D 且 E
  'seq-3': { parts: ['X1'], wires: /^IN:CLK\.P-/ },         // which latch gets 非CLK
  'seq-4': { wires: /\.Q-X[5-8]\.A$/ },                     // Q back into its own MUX
  'seq-5': { wires: /^X1\.Q0-X3\.B$/ },                     // the carry into bit 1 is Q0 itself
  'seq-6': { parts: ['X3', 'X4'] },                         // LD of word 0 = WE 且 非A
  'seq-7': { parts: ['X7'] },                               // REG4.LD = LD 或 EN
};
async function h(browser) {
  let k = 0;
  for (const lv of LEVELS) {
    const size = k++ % 2 ? DESK : PHONE, left = LEFT[lv.id], sol = lv.solution, tag = lv.id + ' (' + (size.touch ? 'phone' : 'desktop') + ')';
    section('h  ' + lv.id + ': the hints leave one step (' + size.tag + ')');
    const o = await open(browser, size, '&fast=1'), page = o.page;
    try {
      await goto(page, lv.id);
      const key = w => w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin;
      const gone = c => (left.parts || []).includes(c), todo = sol.wires.filter(w => gone(w.a.comp) || gone(w.b.comp) || (left.wires && left.wires.test(key(w))));
      const start = { comps: sol.comps.filter(c => !gone(c.id)), wires: sol.wires.filter(w => !todo.includes(w)) };
      await dbg(page, c => SPICE.UI.debug.setCircuit(c), start);
      await sleep(200);
      const r0 = await runTests(o);
      check(r0.last && !r0.last.passed, tag + ': without that step (' + (left.parts || []).length + ' parts, ' + todo.length + ' wires) the tests do not pass', r0.last);
      await press(o, T('fail-close'));
      await sleep(150);
      const H = hands(page, o.P), idOf = {};
      for (const c of sol.comps.filter(c => gone(c.id))) idOf[c.id] = await H.place(c);
      const ref = e => ({ comp: idOf[e.comp] || e.comp, pin: e.pin });
      for (const w of todo) await H.wire(ref(w.a), ref(w.b));
      const r = await runTests(o);
      check(r.last && r.last.passed && r.last.stars === 3, tag + ': with it, done by hand: ★★★', [r.last, H.misses]);
      await shot(page, 'hints-' + lv.id);
      check(!o.problems.length, 'h ' + tag + ': no console errors / warnings / network requests', o.problems);
    } catch (e) { check(false, 'h ' + tag + ' threw: ' + (e && e.stack || e)); }
    await o.ctx.close();
  }
}

// ---------------------------------------------------------------- b: from nothing to ★★★
async function b(browser) {
  const jobs = ALL ? IDS.flatMap(id => [[id, PHONE], [id, DESK]]) : [['seq-4', PHONE], ['seq-7', PHONE], ['seq-6', DESK]];
  for (const [id, size] of jobs) {
    section('b  ' + id + ' built by hand (' + size.tag + ')');
    const o = await open(browser, size), page = o.page, tag = id + ' (' + (size.touch ? 'phone' : 'desktop') + ')';
    try {
      await goto(page, id);
      const t0 = Date.now(), r = await build(page, o.P, VERBOSE ? (m, st) => console.log('  ' + m, JSON.stringify(st)) : null), st = r.stats;
      console.log('  ' + r.parts + ' parts, ' + r.wires + ' wires: ' + st.placeDrags + ' part drags, ' + st.moveDrags + ' part moves, ' + st.wireDrags + ' wire drags, ' + st.wireTaps + ' pin taps, ' + st.pans + ' view drags, ' +
        r.misses.length + ' misses, ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s of driving');
      check(!r.misses.length, tag + ': every part landed where it was dropped and every wire on the two pins it was drawn between', r.misses.slice(0, 5));
      await shot(page, 'built-' + id + '-' + (size.touch ? 'phone' : 'desktop'));
      const v = await runTests(o);
      check(v.last && v.last.passed && v.last.stars === 3, tag + ': 「运行测试」 gives ★★★', v.last);
      check(v.ms <= 2000, tag + ': the verdict within 2 s (' + v.ms + ' ms)', v.ms);
      await shot(page, 'passed-' + id + '-' + (size.touch ? 'phone' : 'desktop'));
      check(!o.problems.length, 'b ' + tag + ': no console errors / warnings / network requests', o.problems);
    } catch (e) { check(false, 'b ' + tag + ' threw: ' + (e && e.stack || e)); }
    await o.ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch(), parts = { g, p, h, b };
  const bad = [...ONLY].filter(c => !parts[c]);
  if (bad.length) { console.error('unknown part: --only=' + ONLY + ' (parts: ' + Object.keys(parts).join('') + ')'); process.exit(2); }
  try { for (const name of Object.keys(parts)) if (!ONLY || ONLY.includes(name)) await parts[name](browser); } finally { await browser.close(); }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})();
