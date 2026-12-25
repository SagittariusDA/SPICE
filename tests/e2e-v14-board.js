#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the board of v1.4 (docs/DESIGN-v14-alu.md §3, work item E7; §8 Q7).
//   node tests/e2e-v14-board.js [--only=g|h|k|c|w|s|z] [--shots=<folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. It builds its own page
// (dist/SPICE-v14-board.html, tests/fixtures/v14-board.js): the game plus the design levels of tools/design-v14 that
// the game does not have yet.
//   g  numbers on the board: a bracket per level.groups entry with the name and the value, live
//   h  press boxes of switches in a bank (40 units apart): every switch flips by a tap, 390×844 and 1440×900
//   k  brackets and labels keep clear of switches (and their names), lamps, rails and parts; the reference circuits stay
//      where they are
//   c  the six chips of the tier: the type name is clear of the pin names (COUT …), desktop and phone
//   w  wires from a 4-bit bank run into a chip at the 40-unit pitch without crossing
//   s  wiring load (Q7): alu-7 and alu-5 built from nothing by touch (390×844) and by mouse (1440×900), 3 stars
//   z  the close-up on boards with tight banks (review P2-4): empty boards, the alu-1 tutorial on a phone; a bubble
//      without a target on the 任务 tab (P3-16)
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const FIX = require('./fixtures/v14-board.js').build();
const BASE = pathToFileURL(FIX.file).href;
const URL_FAST = BASE + '?fast=1&unlockall=1&nostory=1';
const ID = (id) => FIX.ids[id] || id;
const VERBOSE = process.argv.includes('-v');
const ONLY = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7);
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
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
const PHONE = { w: 390, h: 844, touch: true }, DESK = { w: 1440, h: 900 };
async function open(browser, size) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1 },
    size.touch ? { hasTouch: true, isMobile: true } : {}));
  const page = await ctx.newPage();
  const problems = watch(page, size.w + 'x' + size.h);
  await page.goto(URL_FAST);
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  return { ctx, page, problems };
}
async function goto(page, id) {
  await dbg(page, (id) => { SPICE.UI.debug.gotoLevel(id); }, ID(id));
  await page.waitForSelector('[data-testid=level-screen]');
  await sleep(120);
  await dbg(page, () => {
    const t = document.querySelector('.lv-tabs .tab-main');
    if (t && getComputedStyle(t.parentNode).display !== 'none' && getComputedStyle(t).display !== 'none' && t.getAttribute('aria-selected') !== 'true') t.click();
  });
  await sleep(150);
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await sleep(350);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
const loadSolution = (page) => dbg(page, () => { const l = SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level); return SPICE.UI.debug.setCircuit(l.solution); });
const marks = (page) => dbg(page, () => SPICE.UI.debug.editor().getGroupMarks());
const inputs = (page) => dbg(page, () => SPICE.UI.debug.state().inputs);
const worldPt = (page, x, y) => dbg(page, c => SPICE.UI.debug.editor().worldToClient(c[0], c[1]), [x, y]);
const circuit = page => dbg(page, () => SPICE.UI.debug.getCircuit());
// one-finger touch through CDP (real touch → pointer events with pointerType 'touch')
async function touchSession(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: 0 })) });
  return {
    async drag(a, b, opt) {
      const n = (opt && opt.steps) || 8;
      await send('touchStart', [a]);
      for (let i = 1; i <= n; i++) { await send('touchMove', [{ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }]); await sleep(16); }
      if (opt && opt.hold) await opt.hold();
      await send('touchEnd', []);
    },
    async tap(p) { await send('touchStart', [p]); await sleep(30); await send('touchEnd', []); },
  };
}
// a pointer for the solver: the same moves by finger or by mouse
async function pointer(page, touch) {
  if (touch) { const T = await touchSession(page); return { touch: true, tap: p => T.tap(p), drag: (a, b, opt) => T.drag(a, b, opt) }; }
  return {
    touch: false,
    async tap(p) { await page.mouse.click(p.x, p.y); },
    async drag(a, b, opt) {
      await page.mouse.move(a.x, a.y); await page.mouse.down();
      await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await page.mouse.move(b.x, b.y, { steps: 5 });
      if (opt && opt.hold) await opt.hold();
      await page.mouse.up();
    },
  };
}
// the fixed switches and lamps of the level, with client rects of body and pin
const ioFacts = (page) => dbg(page, () => {
  const ed = SPICE.UI.debug.editor();
  return ed.comps.filter(c => c.type === 'IN' || c.type === 'OUT').map(c => {
    const r = ed.getScreenRect((c.type === 'IN' ? 'input:' : 'output:') + c.name);
    return { id: c.id, type: c.type, name: c.name, x: c.x, y: c.y, rect: r, c: ed.worldToClient(c.x, c.y), scale: ed.scale };
  });
});

// ---------------------------------------------------------------- g: numbers on the board
async function g(browser) {
  for (const size of [DESK, PHONE]) {
    const { ctx, page, problems } = await open(browser, size);
    const tag = size.touch ? 'phone' : 'desktop';
    try {
      section('g ' + tag + ' ' + size.w + '×' + size.h + ': brackets with name and value (alu-7, alu-1, alu-6)');
      await goto(page, 'alu-7');
      const P = await pointer(page, size.touch);
      let m = await marks(page);
      check(m.map(x => x.name).join(' ') === 'F A B Y', 'alu-7: one bracket per group: F A B Y', m.map(x => x.name));
      check(m.slice(0, 3).every(x => x.side === 'in' && x.value === 0) && m[3].side === 'out', 'the switch groups read 0, the lamp group is on the lamp side', m);
      check(m[3].value === null && m[3].text === 'Y ?', 'lamps that show no 0 or 1 yet: 「Y ?」', m[3]);
      const keep0 = await dbg(page, () => SPICE.UI.debug.editor()._ioRects());
      const lv = await dbg(page, () => { const l = SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level); return { groups: l.groups }; });
      const fl = lv.groups.find(x => x.name === 'F').labels;
      check(!fl || m[0].text === 'F ' + fl[0], 'F shows the level\'s word for its value', [m[0].text, fl]);
      // flip switches with the pointer: A = 9, B = 2, F = 2
      const io = await ioFacts(page);
      for (const n of ['A3', 'A0', 'B1', 'F1']) { const s = io.find(c => c.name === n); await P.tap(s.c); await sleep(60); }
      m = await marks(page);
      check(m[1].value === 9 && m[1].text === 'A 9' && m[2].value === 2 && m[2].text === 'B 2', 'after flipping A3, A0 and B1: 「A 9」 「B 2」', m.map(x => x.text));
      check(m[0].value === 2 && (!fl || m[0].text === 'F ' + fl[2]), 'after flipping F1: F is 2' + (fl ? ' (「F ' + fl[2] + '」)' : ''), m[0]);
      await shot(page, 'alu-7-' + tag + '-empty');
      await loadSolution(page);
      await sleep(200);
      m = await marks(page);
      check(m[3].value === 11 && m[3].text === 'Y 11', 'with the reference circuit: 9 + 2 → 「Y 11」', m[3]);
      // brackets are on the canvas side of their members and inside the board
      const world = await dbg(page, () => SPICE.UI.debug.editor()._groupMarks().map(k => ({ name: k.name, x: k.x, y0: k.y0, y1: k.y1, rect: k.rect, label: k.label })));
      const keep1 = await dbg(page, () => SPICE.UI.debug.editor()._ioRects());
      check(keep0.length === 16 + 4 && JSON.stringify(keep1) === JSON.stringify(keep0), 'what a part keeps clear of (16 switches and lamps, 4 labels) is the same whatever the values and the zoom', [keep0.length, keep1.slice(16), keep0.slice(16)]);
      check(world.every(k => k.x >= 0 && k.x <= 1000 && k.rect[1] >= -6 && k.rect[3] <= 606), 'every bracket is on the board', world);
      if (!size.touch) await dbg(page, () => SPICE.UI.debug.editor().fit());
      await shot(page, 'alu-7-' + tag + '-solved');

      await goto(page, 'alu-1');
      await loadSolution(page);
      const io1 = await ioFacts(page);
      const vis = async (name) => { const s = io1.find(c => c.name === name); return dbg(page, (p) => { const e = document.elementFromPoint(p.x, p.y); return !!e && e.tagName === 'CANVAS'; }, s.c); };
      if (await vis('A3')) { for (const n of ['A3', 'A0', 'B2', 'B1', 'CIN']) { await P.tap(io1.find(c => c.name === n).c); await sleep(60); } }
      else await dbg(page, () => { const ed = SPICE.UI.debug.editor(); ['A3', 'A0', 'B2', 'B1', 'CIN'].forEach(n => ed.opts.onEvent('toggleInput', { name: n })); });
      await sleep(150);
      m = await marks(page);
      check(m.map(x => x.text).join(' | ') === 'A 9 | B 6 | S 16', 'alu-1 with the reference circuit: 9 + 6 + CIN → 「S 16」 (COUT is the top bit)', m.map(x => x.text));
      await shot(page, 'alu-1-' + tag + '-solved');

      await goto(page, 'alu-6');
      m = await marks(page);
      check(m.length === 1 && m[0].name === 'F', 'alu-6: only F is a number; A, B and CIN stay single switches', m);
      await goto(page, 'gate-8');
      check((await marks(page)).length === 0, 'a level without groups has no bracket');
      check(!problems.length, 'g ' + tag + ': no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'g ' + tag + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- h: press boxes
async function h(browser) {
  for (const size of [DESK, PHONE]) {
    const { ctx, page, problems } = await open(browser, size);
    const tag = size.touch ? 'phone' : 'desktop';
    try {
      section('h ' + tag + ' ' + size.w + '×' + size.h + ': every switch of alu-7 flips by a ' + (size.touch ? 'tap' : 'click'));
      await goto(page, 'alu-7');
      const P = await pointer(page, size.touch);
      const ptype = size.touch ? 'touch' : 'mouse';
      // what the editor would hit at a world point
      const hitAt = (pts) => dbg(page, ([pts, ptype]) => {
        const ed = SPICE.UI.debug.editor();
        return pts.map(p => { const s = ed.worldToScreen(p[0], p[1]); const k = ed._hitTest(s[0], s[1], ptype); return k.kind === 'comp' ? k.id : k.kind === 'pin' ? 'pin:' + k.pin.comp : k.kind; });
      }, [pts, ptype]);
      const run = async (label) => {
        const io = (await ioFacts(page)).filter(c => c.type === 'IN');
        const pitch = Math.min.apply(null, io.slice(1).map((c, i) => (c.y - io[i].y) * c.scale));
        console.log('  ' + label + ': ' + io.length + ' switches, nearest two ' + pitch.toFixed(1) + ' px apart');
        // the body, top to bottom: every point of a switch's own half of the gap belongs to that switch
        const pts = [], want = [];
        io.forEach(c => { [-19.5, -12, 0, 12, 19.5].forEach(dy => { [-50, -20, 0, 20].forEach(dx => { pts.push([c.x + dx, c.y + dy]); want.push(c.id); }); }); });
        const got = await hitAt(pts);
        // (in the 1-unit strip between a switch's body and the edge of its box a press near the pin starts a wire from
        // that switch's own pin, as on every level: never the neighbour's switch or pin)
        const edge = (i) => Math.abs(Math.abs(pts[i][1] - io.find(c => c.id === want[i]).y) - 19.5) < 0.01;
        const bad = got.map((k, i) => (k === want[i] || (edge(i) && k === 'pin:' + want[i]) ? null : [want[i], pts[i], k])).filter(Boolean);
        check(!bad.length, label + ': name, body and the rows 19.5 units above and below the middle all belong to their own switch (' + pts.length + ' points)', bad.slice(0, 6));
        // real presses, one switch at a time
        const wrong = [];
        for (const c of io) {
          const before = await inputs(page);
          await P.tap(c.c);
          await sleep(50);
          const after = await inputs(page);
          const changed = Object.keys(after).filter(k => after[k] !== before[k]);
          if (!(changed.length === 1 && changed[0] === c.name)) wrong.push([c.name, changed]);
        }
        check(!wrong.length, label + ': a press on the middle of each switch flips that switch and no other', wrong);
        // … and off the middle: a finger that lands a third of the pitch too low or too high
        const wrong2 = [];
        for (const c of io) {
          for (const dy of [-13, 13]) {
            const p = await worldPt(page, c.x, c.y + dy);
            const before = await inputs(page);
            await P.tap(p);
            await sleep(40);
            const after = await inputs(page);
            const changed = Object.keys(after).filter(k => after[k] !== before[k]);
            if (!(changed.length === 1 && changed[0] === c.name)) wrong2.push([c.name, dy, changed]);
          }
        }
        check(!wrong2.length, label + ': 13 units above or below the middle still flips the same switch', wrong2);
        // the pin of each switch starts a wire, not the neighbour's
        const pins = await hitAt(io.map(c => [c.x + 60, c.y]));
        check(pins.every((k, i) => k === 'pin:' + io[i].id), label + ': the pin of each switch is its own', pins);
      };
      // (v1.4 review P2-4: on the phone alu-7 now opens in the close-up; section z)
      await run(size.touch ? 'as the board opens' : 'whole board');
      const boxes = await dbg(page, () => { const ed = SPICE.UI.debug.editor(); return Array.from(ed._ioHit.entries()); });
      check(boxes.length === 10 && boxes.every(b => b[1][3] - b[1][1] <= 44), 'the ten switches of the banks have press boxes cut to the pitch; lamps 80 apart keep theirs', boxes.map(b => [b[0], b[1][1], b[1][3]]));
      const a3 = boxes.find(b => b[0] === 'IN:A3'), a2 = boxes.find(b => b[0] === 'IN:A2');
      check(a3 && a3[1][1] === -22 && a3[1][3] === 20 && a2 && a2[1][1] === -20 && a2[1][3] === 20, 'A3 (top of its bank) keeps its full box upwards; A2 has 20 units on both sides', [a3, a2]);
      if (size.touch) {
        // the close-up: a part on the board, then the view dragged to the switches
        await dbg(page, () => { SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'ALU1', x: 300, y: 300 }], wires: [] }); });
        await sleep(250);
        const v = await dbg(page, () => SPICE.UI.debug.editor().getView());
        check(v.focused && v.scale * 40 >= 20, 'with a part on the board the phone shows the close-up: switches of a bank ≥ 20 px apart', v);
        const first = (await ioFacts(page)).find(c => c.name === 'F1');
        const cv = await page.locator('[data-testid=canvas]').boundingBox();
        check(first.c.x > cv.x + 10 && first.c.x < cv.x + cv.width, 'the close-up starts at the switches', [first.c, cv]);
        await run('close-up');
        await shot(page, 'alu-7-phone-closeup-switches');
      }
      // a level whose switches are far apart keeps the old boxes
      await goto(page, 'gate-8');
      check((await dbg(page, () => SPICE.UI.debug.editor()._ioHit.size)) === 0, 'gate-8 (switches far apart): no press box changes');
      check(!problems.length, 'h ' + tag + ': no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'h ' + tag + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- k: brackets keep clear
async function k(browser) {
  for (const size of [DESK, PHONE]) {
    const { ctx, page, problems } = await open(browser, size);
    const tag = size.touch ? 'phone' : 'desktop';
    try {
      section('k ' + tag + ': brackets and labels keep clear of switches, lamps, rails, parts and each other');
      // every level with numbers on the board (the fixture's and, once the tier is in the game, all of its levels)
      const grouped = await dbg(page, () => SPICE.LEVELS.filter(l => Array.isArray(l.groups) && l.groups.length).map(l => l.id));
      const ids = Object.keys(FIX.ids).map(ID).concat(grouped).filter((id, i, a) => a.indexOf(id) === i);
      for (const id of ids) {
        await goto(page, id);
        const sol = await dbg(page, () => SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level).solution.comps.map(c => [c.id, c.x, c.y]));
        await loadSolution(page);
        await sleep(120);
        for (const view of size.touch ? ['close-up', 'whole board'] : ['whole board']) {
          if (view === 'whole board' && size.touch) { await dbg(page, () => SPICE.UI.debug.editor().fit()); await sleep(80); }
          const f = await dbg(page, () => {
            const ed = SPICE.UI.debug.editor();
            const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
            const KEEP = { IN: [-30, -19, 30, 19], OUT: [-21, -21, 21, 21], VDD: [-150, -18, 150, 14], GND: [-24, -8, 64, 18] };
            const ms = ed._groupMarks();
            // the name beside each switch and lamp, at the size it is drawn now (review P2-1: on alu-7 the label 「A n」
            // sat on the name F0, 40 units above A3)
            const px = ed._fontPx(17);
            const names = ed.comps.filter(c => c.type === 'IN' || c.type === 'OUT').map(c => {
              const w = ed._textW(c.name || c.id, 17, '700');
              return { id: c.id, r: c.type === 'IN' ? [c.x - 36 - w, c.y - px / 2, c.x - 36, c.y + px / 2] : [c.x + 27, c.y - px / 2, c.x + 27 + w, c.y + px / 2] };
            });
            const out = { n: ms.length, bad: [], moved: ed.getCircuit().comps.map(c => [c.id, c.x, c.y]) };
            const fixed = ed.comps.filter(c => KEEP[c.type]).map(c => ({ id: c.id, r: KEEP[c.type].map((v, i) => v + (i % 2 ? c.y : c.x)) }));
            const parts = ed.comps.filter(c => !KEEP[c.type]).map(c => { const g = SPICE.partGeom(c.type); return { id: c.id, r: g.rect.map((v, i) => v + (i % 2 ? c.y : c.x)) }; });
            ms.forEach((m, i) => {
              // the label: off every switch body, lamp, rail and part, and off the other labels
              fixed.forEach(o => { if (gap(m.label, o.r) < 0) out.bad.push([m.name, 'label on', o.id]); });
              names.forEach(o => { if (gap(m.label, o.r) < 0) out.bad.push([m.name, 'label on the name of', o.id]); });
              parts.forEach(o => { if (gap(m.rect, o.r) < 0) out.bad.push([m.name, 'bracket on part', o.id]); });
              ms.forEach((o, j) => { if (j > i && gap(m.label, o.label) < 0) out.bad.push([m.name, 'label on label', o.name]); });
              // the bracket's line: off every switch body and lamp
              const line = [m.x - 1, m.y0, m.x + 1, m.y1];
              fixed.forEach(o => { if (gap(line, o.r) < 0) out.bad.push([m.name, 'line on', o.id]); });
              // and off every wire
              for (const w of ed.wires) {
                const cv = ed._curveFor(w.a, w.b);
                for (let d = 0; cv && d <= cv.len; d += 6) { const p = cv.at(d); if (p[0] >= m.rect[0] && p[0] <= m.rect[2] && p[1] >= m.rect[1] && p[1] <= m.rect[3]) { out.bad.push([m.name, 'wire through', w.id]); break; } }
              }
            });
            return out;
          });
          check(!f.bad.length, id + ' (' + view + '): ' + f.n + ' bracket(s) clear of everything', f.bad.slice(0, 8));
          if (view !== 'whole board' || !size.touch) check(JSON.stringify(f.moved) === JSON.stringify(sol), id + ': the reference circuit\'s parts stay where the level put them', [f.moved, sol].map(x => x.slice(0, 4)));
        }
      }
      if (!size.touch) {
        section('k desktop: a part dropped on a label moves clear of it');
        await goto(page, 'alu-7');
        await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
        const lab = await dbg(page, () => SPICE.UI.debug.editor()._groupMarks().find(m => m.name === 'Y').label);
        const b = await page.locator('[data-testid=palette-NOT]').boundingBox();
        const to = await worldPt(page, lab[0] - 20, (lab[1] + lab[3]) / 2);
        await (await pointer(page, false)).drag({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, to);
        await sleep(120);
        const f = await dbg(page, () => {
          const ed = SPICE.UI.debug.editor(), c = ed.getCircuit().comps[0];
          if (!c) return null;
          const g = SPICE.partGeom(c.type), r = g.rect.map((v, i) => v + (i % 2 ? c.y : c.x)), m = ed._groupMarks().find(m => m.name === 'Y');
          const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
          return { c, gap: gap(r, m.label) };
        });
        check(f && f.gap >= 20, 'a NOT dropped on 「Y ?」 lands 20 units or more from the label', f);
      }
      check(!problems.length, 'k ' + tag + ': no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'k ' + tag + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- c: the six chips
async function c(browser) {
  const CHIPS = ['ADD4', 'SUB4', 'CMP4', 'MUL2', 'ALU1', 'ALU4', 'FA', 'HA', 'MAJ'];
  for (const size of [DESK, PHONE]) {
    const { ctx, page, problems } = await open(browser, size);
    const tag = size.touch ? 'phone' : 'desktop';
    try {
      section('c ' + tag + ': chip names and pin names');
      await goto(page, 'gate-8');
      for (const set of [CHIPS.slice(0, 3), CHIPS.slice(3, 6), CHIPS.slice(6)]) {
        await dbg(page, (set) => { const ed = SPICE.UI.debug.editor(); ed.load(ed.level, { comps: set.map((t, i) => ({ id: 'X' + (i + 1), type: t, x: 260 + i * 160, y: 300 })), wires: [] }); ed.focusParts(); }, set);
        await sleep(200);
        const f = await dbg(page, (set) => {
          const ed = SPICE.UI.debug.editor();
          const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
          return set.map(type => {
            const lib = SPICE.LIB[type], label = lib.short || type;
            const left = lib.pins.filter(p => p.dir === 'in'), right = lib.pins.filter(p => p.dir !== 'in');
            const n = Math.max(left.length, right.length), half = n * 20, x0 = -36, x1 = 36;
            const ppx = ed._fontPx(8.5), size = label.length > 3 ? 10 : 12, px = ed._fontPx(size), w = ed._textW(label, size, '700');
            const names = [];
            left.forEach((p, i) => { const y = (i - (left.length - 1) / 2) * 40, pw = ed._textW(p.name, 8.5, '600'); names.push({ n: p.name, r: [x0 + 6, y - ppx / 2, x0 + 6 + pw, y + ppx / 2] }); });
            right.forEach((p, i) => { const y = (i - (right.length - 1) / 2) * 40, pw = ed._textW(p.name, 8.5, '600'); names.push({ n: p.name, r: [x1 - 6 - pw, y - ppx / 2, x1 - 6, y + ppx / 2] }); });
            const comp = ed.comps.find(k => k.type === type);
            const at = ed._chipLabelAt({ box: [x0, -half, x1, half], pinList: names.map(k => k.n), pins: Object.fromEntries(names.map(k => [k.n, [k.r[0] < 0 ? -60 : 60, (k.r[1] + k.r[3]) / 2]])) }, label);
            const lr = [at[0] - w / 2, at[1] - px / 2, at[0] + w / 2, at[1] + px / 2];
            const hits = names.filter(k => gap(lr, k.r) < 0).map(k => k.n);
            // pin names of the two sides on one row must not meet
            const rows = [];
            names.forEach((a, i) => names.forEach((b, j) => { if (j > i && gap(a.r, b.r) < 1) rows.push(a.n + '/' + b.n); }));
            return { type, at, hits, rows, inside: lr[0] >= x0 + 3 && lr[2] <= x1 - 3, h: 2 * half, px: ppx * ed.scale, there: !!comp };
          });
        }, set);
        f.forEach(x => {
          check(x.there && !x.hits.length && x.inside, x.type + ' (' + tag + '): the type name is inside the body and on no pin name', x);
          check(!x.rows.length, x.type + ' (' + tag + '): pin names on the two sides of a row do not meet (COUT …)', x.rows);
          check(x.px >= 6, x.type + ' (' + tag + '): pin names are ' + x.px.toFixed(1) + ' px tall on the screen', x.px);
        });
        if (SHOTS) { const box = await page.locator('[data-testid=canvas]').boundingBox(); fs.mkdirSync(SHOTS, { recursive: true }); await sleep(300); await page.screenshot({ path: path.join(SHOTS, 'chips-' + tag + '-' + set[0] + '.png'), clip: box }); }
      }
      const tall = await dbg(page, () => ['ADD4', 'ALU4'].map(t => { const g = SPICE.partGeom(t); return [t, g.rect[2] - g.rect[0], g.rect[3] - g.rect[1]]; }));
      check(tall[0][1] === 120 && tall[1][1] === 120 && tall[0][2] <= 360 && tall[1][2] <= 400, 'ADD4 and ALU4 footprints: 120 wide, at most 360 and 400 units tall (they fit the 600-unit board)', tall);
      check(!problems.length, 'c ' + tag + ': no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'c ' + tag + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- w: bank → chip wires
async function w(browser) {
  const { ctx, page, problems } = await open(browser, DESK);
  try {
    section('w: wires from a 4-bit bank into a chip at the 40-unit pitch');
    for (const [id, re] of [['alu-2', /^IN:A\d$/], ['alu-7s2', /^IN:A\d$/], ['alu-2s1', /^IN:A\d$/]]) {
      await goto(page, id);
      await loadSolution(page);
      await sleep(100);
      const f = await dbg(page, (src) => {
        const ed = SPICE.UI.debug.editor(), re = new RegExp(src);
        const ws = ed.wires.filter(w => re.test(w.a.comp) || re.test(w.b.comp));
        const cvs = ws.map(w => ed._curveFor(w.a, w.b));
        let min = Infinity, cross = 0;
        const sample = cv => { const o = []; for (let i = 0; i <= 60; i++) o.push(cv.at(cv.len * i / 60)); return o; };
        const pts = cvs.map(sample);
        for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
          // same order top to bottom along the whole run = no crossing
          const sign = Math.sign(pts[i][0][1] - pts[j][0][1]);
          for (let k = 0; k <= 60; k++) {
            const x = pts[i][k][0];
            // the other wire's height at the same x
            let y = null;
            for (let q = 1; q <= 60; q++) { const a = pts[j][q - 1], b = pts[j][q]; if ((a[0] - x) * (b[0] - x) <= 0 && a[0] !== b[0]) { y = a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0]); break; } }
            if (y == null) continue;
            if (Math.sign(pts[i][k][1] - y) !== sign) cross++;
            min = Math.min(min, Math.abs(pts[i][k][1] - y));
          }
        }
        return { n: ws.length, min, cross, scale: ed.scale };
      }, re.source);
      check(f.n === 4 && f.cross === 0, id + ': the four wires of bank A run side by side, none crosses another', f);
      check(f.min * f.scale >= 8, id + ': … and stay ' + (f.min * f.scale).toFixed(1) + ' px or more apart (straight above each other)', f);
    }
    check(!problems.length, 'w: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'w threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------- s: building a whole level by hand (Q7)
// Builds the level's reference circuit as a player would: every part dragged from the 零件栏 to its place, every
// wire drawn by a drag from pin to pin when both ends are in view, otherwise by a tap on each end with the view
// dragged over in between. Every step is checked against the circuit; a wire that lands on another pin than the one
// aimed at is recorded (and taken out again) → { stats, misses }.
async function build(page, P, log) {
  const stats = { placeDrags: 0, moveDrags: 0, wireDrags: 0, wireTaps: 0, pans: 0, retries: 0 };
  const misses = [];
  const sol = await dbg(page, () => SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level).solution);
  const cvBox = () => page.locator('[data-testid=canvas]').boundingBox();
  // is this client point on the bare canvas, `m` px inside it?
  const onCanvas = (p, m) => dbg(page, ([p, m]) => {
    const cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    if (p.x < cv.left + m || p.x > cv.right - m || p.y < cv.top + m || p.y > cv.bottom - m) return false;
    const e = document.elementFromPoint(p.x, p.y);
    return !!e && e.tagName === 'CANVAS';
  }, [p, m]);
  // drag the view by (dx, dy) px with one finger (or the mouse) on empty board
  const pan = async (dx, dy) => {
    const start = await dbg(page, ([dx, dy, ptype]) => {
      const ed = SPICE.UI.debug.editor(), cv = ed.canvas.getBoundingClientRect();
      let best = null, bd = Infinity;
      for (let y = cv.top + 20; y < cv.bottom - 20; y += 10) for (let x = cv.left + 20; x < cv.right - 20; x += 10) {
        const ex = x + dx, ey = y + dy;
        if (ex < cv.left + 8 || ex > cv.right - 8 || ey < cv.top + 8 || ey > cv.bottom - 8) continue;
        const e = document.elementFromPoint(x, y);
        if (!e || e.tagName !== 'CANVAS') continue;
        if (ed._hitTest(x - cv.left, y - cv.top, ptype).kind !== 'empty') continue;
        const d = Math.hypot(x - (cv.left + cv.right) / 2, y - (cv.top + cv.bottom) / 2);
        if (d < bd) { bd = d; best = { x, y }; }
      }
      return best;
    }, [dx, dy, P.touch ? 'touch' : 'mouse']);
    if (!start) throw new Error('no empty spot on the board to drag the view from');
    await P.drag(start, { x: start.x + dx, y: start.y + dy });
    stats.pans++;
    await sleep(60);
  };
  // bring a world point into view, `m` px inside the canvas (and its finger point `fy` px below it)
  const reveal = async (wx, wy, m, fy) => {
    for (let i = 0; i < 8; i++) {
      const p = await worldPt(page, wx, wy);
      if (await onCanvas(p, m) && (!fy || await onCanvas({ x: p.x, y: p.y + fy }, 4))) return p;
      const cv = await cvBox();
      const tx = Math.max(cv.x + m + 30, Math.min(cv.x + cv.width - m - 30, p.x));
      let dx = tx - p.x, dy = 0;
      if (p.y < cv.y + m + 30) dy = cv.y + m + 60 - p.y; else if (p.y + (fy || 0) > cv.y + cv.height - m - 30) dy = cv.y + cv.height - m - 60 - p.y - (fy || 0);
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) dy = 40;   // under one of the UI's chips: any move helps
      dx = Math.max(-220, Math.min(220, dx)); dy = Math.max(-160, Math.min(160, dy));
      await pan(dx, dy);
    }
    throw new Error('could not bring (' + wx + ', ' + wy + ') into view');
  };
  const pinWorld = (ref) => dbg(page, (r) => SPICE.UI.debug.editor()._pinWorld(r.comp, r.pin), ref);

  // ---- parts
  const idOf = {};
  for (const sc of sol.comps) {
    const lift = P.touch ? 44 : 0;   // the ghost (and the drop point) rides 44 px above a finger
    const to = await reveal(sc.x, sc.y, 40, lift);
    const btn = page.locator('[data-testid=palette-' + sc.type + ']');
    await btn.scrollIntoViewIfNeeded();
    const b = await btn.boundingBox();
    const before = (await circuit(page)).comps.map(k => k.id);
    const to2 = await worldPt(page, sc.x, sc.y);
    await P.drag({ x: b.x + b.width / 2, y: b.y + b.height / 2 }, { x: to2.x, y: to2.y + lift }, { steps: 10, hold: P.touch ? async () => {
      await waitFor(page, t => { const g = document.querySelector('[data-testid=palette-ghost]'); if (!g) return false; const r = g.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - t.x) < 3 && Math.abs(r.top + r.height / 2 - t.y) < 3; }, to2, 1500);
    } : null });
    stats.placeDrags++;
    await sleep(150);
    const now = (await circuit(page)).comps;
    const made = now.filter(k => before.indexOf(k.id) < 0);
    if (made.length !== 1 || made[0].type !== sc.type) throw new Error('dropping ' + sc.type + ' made ' + JSON.stringify(made));
    idOf[sc.id] = made[0].id;
    // not where it was aimed (the drop snapped elsewhere, or it was moved clear of something): drag it there
    // (a reference circuit may stand between grid points; a dropped part is on the grid: one grid step off is its place)
    let cur = made[0];
    const off = (k) => Math.max(Math.abs(k.x - sc.x), Math.abs(k.y - sc.y)) > 20;
    for (let i = 0; i < 3 && off(cur); i++) {
      misses.push({ what: 'part', id: sc.id, type: sc.type, wanted: [sc.x, sc.y], got: [cur.x, cur.y] });
      await reveal(sc.x, sc.y, 40);
      const from = await reveal(cur.x, cur.y, 30);
      const dst = await worldPt(page, sc.x, sc.y);
      await P.drag(from, dst, { steps: 10 });
      stats.moveDrags++;
      await sleep(100);
      cur = (await circuit(page)).comps.find(k => k.id === cur.id);
    }
    if (off(cur)) throw new Error(sc.id + ' could not be moved to its place: ' + JSON.stringify(cur));
  }
  if (log) log('parts placed', stats);

  // ---- wires
  const ref = (e) => ({ comp: idOf[e.comp] || e.comp, pin: e.pin });
  const same = (w, a, b) => (w.a.comp === a.comp && w.a.pin === a.pin && w.b.comp === b.comp && w.b.pin === b.pin) || (w.a.comp === b.comp && w.a.pin === b.pin && w.b.comp === a.comp && w.b.pin === a.pin);
  for (const sw of sol.wires) {
    const a = ref(sw.a), b = ref(sw.b);
    let done = false;
    for (let attempt = 0; attempt < 3 && !done; attempt++) {
      const before = (await circuit(page)).wires;
      const wa = await pinWorld(a), wb = await pinWorld(b);
      let pa = await worldPt(page, wa.x, wa.y), pb = await worldPt(page, wb.x, wb.y);
      let how;
      if (attempt === 0 && await onCanvas(pa, 34) && await onCanvas(pb, 34)) {
        await P.drag(pa, pb, { steps: 10 });
        stats.wireDrags++; how = 'drag';
      } else {
        pa = await reveal(wa.x, wa.y, 14);
        await P.tap(pa);
        await sleep(40);
        pb = await reveal(wb.x, wb.y, 14);
        await P.tap(pb);
        stats.wireTaps += 2; how = 'taps';
      }
      await sleep(70);
      const after = (await circuit(page)).wires;
      const made = after.filter(k => !before.some(o => o.id === k.id));
      if (made.length === 1 && same(made[0], a, b)) { done = true; break; }
      misses.push({ what: 'wire', how, wanted: a.comp + '.' + a.pin + ' — ' + b.comp + '.' + b.pin, got: made.map(k => k.a.comp + '.' + k.a.pin + ' — ' + k.b.comp + '.' + k.b.pin), pa, pb });
      stats.retries++;
      // take the wrong wire out again (not a player's move: the count of a miss is what is reported)
      await dbg(page, (ids) => { const c = SPICE.UI.debug.getCircuit(); c.wires = c.wires.filter(w => ids.indexOf(w.id) < 0); SPICE.UI.debug.setCircuit(c); SPICE.UI.debug.editor().cancelWire(); }, made.map(k => k.id));
      await sleep(60);
    }
    if (!done) throw new Error('wire ' + JSON.stringify(sw) + ' could not be drawn');
  }
  return { stats, misses, parts: sol.comps.length, wires: sol.wires.length };
}
async function s(browser) {
  const report = [];
  for (const id of ['alu-7', 'alu-5']) {
    for (const size of [PHONE, DESK]) {
      const { ctx, page, problems } = await open(browser, size);
      const tag = size.touch ? 'phone 390×844, touch' : 'desktop 1440×900, mouse';
      try {
        section('s ' + id + ' (' + tag + '): the whole level built by hand');
        await goto(page, id);
        const P = await pointer(page, size.touch);
        const t0 = Date.now();
        const r = await build(page, P, VERBOSE ? (m, st) => console.log('  ' + m, JSON.stringify(st)) : null);
        const st = r.stats;
        const moves = st.placeDrags + st.moveDrags + st.wireDrags + st.wireTaps + st.pans;
        const line = id + ' · ' + tag + ': ' + r.parts + ' parts, ' + r.wires + ' wires → ' + moves + ' moves (' + st.placeDrags + ' part drags, ' + st.moveDrags + ' part moves, ' +
          st.wireDrags + ' wire drags, ' + st.wireTaps + ' pin taps, ' + st.pans + ' view drags), ' + r.misses.length + ' wrong target(s), ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s of driving';
        console.log('  ' + line);
        report.push(line);
        r.misses.forEach(m => { console.log('    wrong target: ' + JSON.stringify(m)); report.push('    wrong target: ' + JSON.stringify(m)); });
        check(r.misses.filter(m => m.what === 'wire').length === 0, 'every wire landed on the two pins it was aimed at', r.misses.filter(m => m.what === 'wire').slice(0, 5));
        check(r.misses.filter(m => m.what === 'part').length === 0, 'every part landed where it was dropped', r.misses.filter(m => m.what === 'part').slice(0, 5));
        const c = await circuit(page);
        check(c.comps.length === r.parts && c.wires.length === r.wires, 'the board holds ' + r.parts + ' parts and ' + r.wires + ' wires');
        await shot(page, id + '-' + (size.touch ? 'phone' : 'desktop') + '-built');
        // every switch still flips (the phone is in its own view by now: bring each one into view first)
        if (id === 'alu-7') {
          const io = (await ioFacts(page)).filter(k => k.type === 'IN');
          const wrong = [];
          for (const k of io) {
            let p = await worldPt(page, k.x, k.y);
            const vis = await dbg(page, ([p]) => { const cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect(); const e = document.elementFromPoint(p.x, p.y); return p.x > cv.left + 4 && p.x < cv.right - 4 && !!e && e.tagName === 'CANVAS'; }, [p]);
            if (!vis) { await dbg(page, () => SPICE.UI.debug.editor().fit()); await sleep(80); p = await worldPt(page, k.x, k.y); }
            const before = await inputs(page);
            await P.tap(p); await sleep(40);
            const after = await inputs(page);
            const ch = Object.keys(after).filter(n => after[n] !== before[n]);
            if (!(ch.length === 1 && ch[0] === k.name)) wrong.push([k.name, ch]);
          }
          check(!wrong.length, 'with the 32 wires on the board every one of the 10 switches still flips by a press', wrong);
        }
        // a press that is a little off: every pin of the board, 6 and 10 px off its middle in eight directions
        if (size.touch) { await dbg(page, () => SPICE.UI.debug.editor().focusParts()); await sleep(80); }
        const sweep = await dbg(page, (ptype) => {
          const ed = SPICE.UI.debug.editor(), out = { scale: ed.scale, pins: 0, off: {} };
          for (const r of [6, 10]) {
            const bad = [];
            for (const c of ed.comps) {
              const g = SPICE.partGeom(c.type);
              for (const n of Object.keys(g.pins)) {
                const p = ed.worldToScreen(c.x + g.pins[n][0], c.y + g.pins[n][1]);
                if (r === 6) out.pins++;
                for (let a = 0; a < 8; a++) {
                  const k = ed._hitTest(p[0] + r * Math.cos(a * Math.PI / 4), p[1] + r * Math.sin(a * Math.PI / 4), ptype);
                  if (!(k.kind === 'pin' && k.pin.comp === c.id && k.pin.pin === n)) bad.push(c.id + '.' + n + ' @' + a * 45 + '° → ' + (k.kind === 'pin' ? k.pin.comp + '.' + k.pin.pin : k.kind + (k.id ? ' ' + k.id : '')));
                }
              }
            }
            out.off[r] = bad;
          }
          return out;
        }, size.touch ? 'touch' : 'mouse');
        const sline = '    off-centre presses (' + (sweep.scale * 40).toFixed(0) + ' px between chip pins): ' + sweep.pins + ' pins × 8 directions; 6 px off: ' + sweep.off[6].length + ' wrong, 10 px off: ' + sweep.off[10].length + ' wrong' + (sweep.off[10].length ? ' (' + sweep.off[10].slice(0, 4).join('; ') + ' …)' : '');
        console.log(sline); report.push(sline);
        check(sweep.off[6].length === 0, 'a press 6 px off the middle of any pin, in any direction, is still that pin (' + sweep.pins + ' pins)', sweep.off[6].slice(0, 6));
        // 「运行测试」 (in ?fast=1 a 1024-row table keeps the page busy for a while until long tables are cut, E3)
        await dbg(page, () => { document.querySelector('[data-testid=run]').scrollIntoView({ block: 'nearest' }); });
        if (size.touch) await page.tap('[data-testid=run]', { timeout: 120000, noWaitAfter: true }); else await page.click('[data-testid=run]', { timeout: 120000, noWaitAfter: true });
        const ok = await waitFor(page, () => { const s = SPICE.UI.debug.state(); return !!s.lastResult && !s.running; }, null, 120000);
        const res = await dbg(page, () => SPICE.UI.debug.state().lastResult);
        check(ok && res && res.passed && res.stars === 3, '「运行测试」: passed with 3 stars', res);
        check(!problems.length, 's ' + id + ' ' + (size.touch ? 'phone' : 'desktop') + ': no console errors / warnings / network requests', problems);
      } catch (e) { check(false, 's ' + id + ' (' + tag + ') threw: ' + (e && e.stack || e)); }
      await ctx.close();
    }
  }
  console.log('\nwiring load (Q7):\n  ' + report.join('\n  '));
}

// ---------------------------------------------------------------- z: the close-up on boards with tight banks (review P2-4, P3-16)
// A phone's whole-board view shows alu-1's switches 14.6 px apart. A board whose switches (or lamps) would stand
// closer than 22 px there opens in the close-up, empty too, and keeps it while the tutorial points at things on
// the board: the view moves to the target. Boards with switches further apart (every level of tiers 1–3) are shown
// whole while empty, as since v1.1, and their tutorials show the whole board.
async function z(browser) {
  const URL_PLAY = BASE + '?unlockall=1&nostory=1';
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  // a fresh game (no save: every tutorial is unseen) on `id` with its tutorial at bubble 1
  const fresh = async (page, id) => {
    await dbg(page, () => { try { localStorage.clear(); } catch (e) { /* ignore */ } });
    await page.goto(URL_PLAY);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    await dbg(page, (id) => { SPICE.UI.debug.gotoLevel(id, { tutorial: true }); }, id);
    await page.waitForSelector('[data-testid=tutorial]', { timeout: 5000 });
    await sleep(350);
  };
  // follow the tutorial (「下一步」, the 零件栏 for a part, 「跳过这一步」 for a wire) until its step is number `n` (from 1)
  const upTo = async (page, n, touch) => {
    for (let guard = 0; guard < 40; guard++) {
      const t = await dbg(page, () => SPICE.UI.debug.state().tutorial);
      if (!t || t.index >= n - 1) return t;
      const sel = /^placed:/.test(t.until) ? '[data-testid=palette-' + t.until.slice(7) + ']' : '[data-testid=tutorial-next]';
      if (touch) await page.tap(sel); else await page.click(sel);
      await waitFor(page, (i) => { const q = SPICE.UI.debug.state().tutorial; return !q || q.index !== i; }, t.index, 3000);
      await sleep(260);
    }
    return null;
  };
  const view = (page) => dbg(page, () => { const ed = SPICE.UI.debug.editor(), v = ed.getView(); return { scale: v.scale, fit: v.fitScale, focused: v.focused, cx: v.cx, dense: ed.isDense() }; });
  // the level's switches and lamps: the smallest distance between two of a kind (units), and where they are on screen
  const ioOf = (page) => dbg(page, () => {
    const ed = SPICE.UI.debug.editor(), cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
    const io = ed.comps.filter(c => /^(IN|OUT):/.test(c.id)).map(c => { const p = ed.worldToClient(c.x, c.y); return { id: c.id, x: c.x, y: c.y, cx: p.x, cy: p.y }; });
    let u = Infinity;
    for (const a of io) for (const b of io) if (a !== b && a.id.slice(0, 3) === b.id.slice(0, 3) && Math.abs(a.x - b.x) < 60) u = Math.min(u, Math.abs(a.y - b.y));
    return { units: u, io, cv: { l: cv.left, r: cv.right, t: cv.top, b: cv.bottom } };
  });
  {
    const { ctx, page, problems } = await open(browser, PHONE);
    try {
      section('z phone 390×844: which empty boards open in the close-up');
      const ids = await dbg(page, () => SPICE.LEVELS.map(l => [l.id, l.tier]));
      const whole = [], close = [], bad = [];
      for (const [id, tier] of ids) {
        await goto(page, id);
        const v = await view(page), f = await ioOf(page);
        const px = f.units * v.fit;
        const want = px < 22;
        if (v.focused !== want || v.dense !== want) bad.push([id, 'pitch ' + px.toFixed(1) + ' px in the whole view', v]);
        if (tier !== 'alu' && (v.focused || Math.abs(v.scale - v.fit) > 1e-6)) bad.push([id, 'a level of tiers 1–3 is not shown whole', v]);
        if (v.focused) {
          close.push(id);
          if (f.units * v.scale < 22 - 1e-6) bad.push([id, 'close-up, and still under 22 px', f.units * v.scale]);
          // it starts at the switches: every one of them is in the canvas
          const out = f.io.filter(c => c.id.indexOf('IN:') === 0 && !(c.cx > f.cv.l + 8 && c.cx < f.cv.r - 8 && c.cy > f.cv.t && c.cy < f.cv.b)).map(c => c.id);
          if (out.length) bad.push([id, 'switches out of view', out]);
        } else whole.push(id);
      }
      check(!bad.length, 'an empty board opens in the close-up exactly when its switches or lamps would be under 22 px apart in the whole view; tiers 1–3 are shown whole', bad.slice(0, 6));
      check(close.length >= 8 && close.includes('alu-1') && close.includes('alu-7') && close.every(id => /^alu-/.test(id)), 'the close-up boards are tier-4 boards with banks (' + close.join(', ') + ')', close);
      check(whole.includes('gate-1') && whole.includes('add-3') && whole.includes('mos-5'), 'gate-1, add-3 and mos-5 are among the ' + whole.length + ' boards shown whole');
      console.log('  close-up from the start: ' + close.join(', '));

      // the close-up is the editor's own view: 「适配」 shows the whole board, a cleared board comes back to the close-up
      await goto(page, 'alu-1');
      const v0 = await view(page);
      await dbg(page, () => SPICE.UI.debug.editor().fit());
      await sleep(80);
      const v1 = await view(page);
      check(v0.focused && !v1.focused && Math.abs(v1.scale - v1.fit) < 1e-6, 'alu-1: 「适配」 still shows the whole board', [v0, v1]);
      await page.tap('[data-testid=palette-FA]');
      await sleep(250);
      const v2 = await view(page);
      check(v2.focused && v2.scale * 40 >= 22, 'a part placed after that brings the close-up back (as on every level)', v2);
      await dbg(page, () => { SPICE.UI.debug.setCircuit({ comps: [], wires: [] }); });
      await sleep(250);
      const v3 = await view(page);
      check(v3.focused && v3.scale * 40 >= 22, 'alu-1 cleared: still the close-up (its switches are too tight for the whole view)', v3);
      await goto(page, 'add-3');
      await dbg(page, () => { SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'FA', x: 400, y: 300 }], wires: [] }); });
      await sleep(250);
      const a1 = await view(page);
      await dbg(page, () => { SPICE.UI.debug.setCircuit({ comps: [], wires: [] }); window.dispatchEvent(new Event('resize')); });
      await sleep(300);
      const a2 = await view(page);
      check(a1.focused && !a2.dense, 'add-3 (switches far apart): a part brings the close-up, and the board is not a dense one', [a1, a2]);

      section('z phone: the alu-1 tutorial stays in the close-up and brings every target into view');
      await fresh(page, 'alu-1');
      const tutState = () => dbg(page, () => {
        const st = SPICE.UI.debug.state().tutorial; if (!st) return null;
        const ed = SPICE.UI.debug.editor(), v = ed.getView();
        const cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
        const lv = SPICE.LEVELS.find(l => l.id === 'alu-1'), step = lv.tutorial[st.index];
        const rc = t => { const r = SPICE.UI.debug.targetRect(t); return r ? { x: r.x, y: r.y, w: r.w, h: r.h } : null; };
        const inCv = r => !!r && r.x >= cv.left && r.x + r.w <= cv.right && r.y >= cv.top && r.y + r.h <= cv.bottom;
        const board = /^(pin|comp|input|output):/.test(step.target || '');
        const m = /^wire:(.+?\.[A-Z0-9]+)-(.+)$/.exec(step.until || '');
        const ends = m ? [m[1], m[2]].map(k => { const r = rc('pin:' + k); const w = ed.clientToWorld(r.x + r.w / 2, r.y + r.h / 2); return { k, r, in: inCv(r), wx: w.x }; }) : null;
        const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect();
        const t = board ? rc(step.target) : null;
        const tab = (document.querySelector('.lv-tabs [aria-selected=true]') || {}).className || '';
        return { i: st.index, n: st.total, view: st.view, until: step.until, target: step.target, board, focused: v.focused, pin: v.scale * 40, t, tIn: inCv(t), ends, tab,
          vwUnits: cv.width / v.scale,
          bubble: { l: b.left, t: b.top, r: b.right, b: b.bottom },
          covered: !!t && b.left < t.x + t.w && b.right > t.x && b.top < t.y + t.h && b.bottom > t.y,
          hidden: document.querySelector('.tut-layer').hidden };
      });
      const T = await touchSession(page);
      const bad2 = [], both = [];
      let steps = 0, boardSteps = 0, wiredByTaps = 0, minPin = Infinity;
      for (let guard = 0; guard < 40; guard++) {
        const st = await tutState();
        if (!st) break;
        steps++;
        if (st.board) {
          boardSteps++;
          minPin = Math.min(minPin, st.pin);
          if (!st.focused || st.pin < 22) bad2.push([st.i + 1, 'not in the close-up', st.pin.toFixed(1)]);
          if (st.view !== 'ok' || !st.tIn) bad2.push([st.i + 1, 'target not in view', st.target, st.view]);
          if (st.covered) bad2.push([st.i + 1, 'the bubble lies on the target', st.target]);
          if (st.ends) {
            const span = Math.abs(st.ends[0].wx - st.ends[1].wx);
            if (st.ends.every(e => e.in)) both.push(st.i + 1);
            // two ends that fit the view together (with the margin of 44 units each side, and the ring) must both be in it
            else if (span + 28 / (st.pin / 40) <= st.vwUnits - 2 * 44 - 1) bad2.push([st.i + 1, 'both ends would fit, one is out of view', st.ends.map(e => [e.k, e.in]), Math.round(span)]);
          }
        }
        // do what the step asks
        if (st.until === 'next') await page.tap('[data-testid=tutorial-next]');
        else if (/^placed:/.test(st.until)) await page.tap('[data-testid=palette-' + st.until.slice(7) + ']');
        else if (st.ends && st.ends.every(e => e.in)) {
          // by finger: a tap on each end
          for (const e of st.ends) { await T.tap({ x: e.r.x + e.r.w / 2, y: e.r.y + e.r.h / 2 }); await sleep(90); }
          wiredByTaps++;
        } else if (st.ends) {
          await dbg(page, (ks) => { const ed = SPICE.UI.debug.editor(); const sp = k => { const d = k.lastIndexOf('.'); return { comp: k.slice(0, d), pin: k.slice(d + 1) }; }; ed._tryWire(sp(ks[0]), sp(ks[1])); }, st.ends.map(e => e.k));
        } else if (st.until === 'ran') break;
        else { bad2.push([st.i + 1, 'unknown step', st.until]); break; }
        const moved = await waitFor(page, (i) => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index !== i; }, st.i, 3000);
        if (!moved) { bad2.push([st.i + 1, 'the step did not finish', st.until, st.ends && st.ends.map(e => e.in)]); break; }
        await sleep(260);
      }
      check(!bad2.length, 'every step that points at the board: close-up (pins ≥ 22 px apart), target in view, bubble off the target', bad2.slice(0, 8));
      check(steps === 24 && boardSteps === 17, 'walked all 24 steps, 17 of them on the board (' + steps + ', ' + boardSteps + ')');
      check(minPin >= 22, 'pins are ' + minPin.toFixed(1) + ' px apart at the least during the tutorial (14.6 px before)', minPin);
      check(both.length >= 8 && wiredByTaps === both.length, 'in ' + both.length + ' of the 17 wire steps both ends are in view together, and two taps make the wire', [both, wiredByTaps]);
      const circ = await circuit(page);
      const sol = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'alu-1').solution.wires.length);
      check(circ.comps.length === 4 && circ.wires.length === sol, 'the board now holds the reference: 4 FA and ' + sol + ' wires', [circ.comps.length, circ.wires.length]);
      await shot(page, 'alu-1-phone-tutorial-closeup');
      check(!problems.length, 'z phone: no console errors / warnings / network requests', problems);

      // a target the player moved out of sight: the bubble offers the way back, which is the close-up at the target
      section('z phone: a target dragged out of sight comes back in the close-up; tutorials of boards that are not dense show the whole board');
      await fresh(page, 'alu-1');
      // S → lamp: the two ends do not fit; the target stands at the left, the lamps' side is in view
      await upTo(page, 7, true);
      const far = await tutState();
      check(far && far.until === 'wire:X1.S-OUT:S0.P' && far.tIn && far.focused, 'step 7 (S to the lamp S0): the close-up shows the pin S', far);
      if (far && far.ends) {
        const cvw = 390;
        check(far.ends[1].r.x > far.ends[0].r.x && far.t.x < cvw * 0.4, 'the pin stands in the left part of the view, toward the lamp that is further right', [far.t, far.ends[1].r]);
      }
      // the player drags the view away
      const cvb = await page.locator('[data-testid=canvas]').boundingBox();
      const top = await worldPt(page, 500, 40);   // an empty row of the board, above the switches and the lamps
      await T.drag({ x: cvb.x + 330, y: top.y }, { x: cvb.x + 40, y: top.y }, { steps: 10 });
      await sleep(400);
      const away = await tutState();
      const go = await page.$('[data-testid=tutorial-goto]');
      if (check(away && away.view === 'offscreen' && !!go, 'dragged away: the bubble says the target is out of sight and offers a button', away && [away.view, away.t])) {
        await page.tap('[data-testid=tutorial-goto]');
        await sleep(400);
        const back = await tutState();
        check(back && back.view === 'ok' && back.tIn && back.focused && back.pin >= 22, 'the button brings the target back, still in the close-up (not the whole board at 14.6 px)', back && [back.view, back.tIn, back.focused, back.pin]);
      }

      // P3-16: bubble 1 on the 任务 tab
      section('z phone: a tutorial bubble without a target keeps off the brief and the goal on the 任务 tab (review P3-16)');
      const firsts = await dbg(page, () => SPICE.LEVELS.filter(l => (l.tutorial || []).length && !l.tutorial[0].target && l.tutorial[0].until === 'next').map(l => l.id));
      check(firsts.includes('alu-1'), 'alu-1 opens with a bubble that points at nothing (' + firsts.length + ' levels do)', firsts);
      for (const id of firsts.filter(x => x === 'alu-1').concat(firsts.filter(x => x !== 'alu-1').slice(0, 3))) {
        await fresh(page, id);
        if (!await waitFor(page, () => !!document.querySelector('[data-testid=tutorial]') && SPICE.UI.debug.state().tutorial && SPICE.UI.debug.state().tutorial.index === 0, null, 3000)) { check(false, id + ': the tutorial starts at its first bubble', await dbg(page, () => SPICE.UI.debug.state().tutorial)); continue; }
        await sleep(300);
        const onMain = await dbg(page, () => { const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(); return { t: b.top, b: b.bottom }; });
        await dbg(page, () => document.querySelector('.lv-tabs .tab-info').click());
        await sleep(450);
        const r = await dbg(page, () => {
          const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect();
          const hit = e => { if (!e) return null; const q = e.getBoundingClientRect(); return Math.max(0, Math.min(b.right, q.right) - Math.max(b.left, q.left)) * Math.max(0, Math.min(b.bottom, q.bottom) - Math.max(b.top, q.top)); };
          const info = document.querySelector('[data-testid=truth]').closest('.scroll') || document.body;
          return { bubble: [b.left, b.top, b.right, b.bottom].map(Math.round), brief: hit(info.querySelector('.brief')), goal: hit(info.querySelector('.goal')), inView: b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth,
            nav: hit(document.querySelector('.lv-tabs')), view: SPICE.UI.debug.state().tutorial.view, btn: !!document.querySelector('[data-testid=tutorial-next]') };
        });
        check(r.brief === 0 && r.goal === 0, id + ': on the 任务 tab bubble 1 covers neither the client\'s brief nor the goal', r);
        check(r.inView && r.nav === 0 && r.btn && r.view === 'ok', id + ': it is on screen, off the tabs, with its 「下一步」', r);
        // scrolling the panel does not move it; back on 电路 it is where it was
        await dbg(page, () => { const s = document.querySelector('[data-testid=truth]').closest('.scroll'); if (s) s.scrollTop = 200; });
        await sleep(300);
        const r2 = await dbg(page, () => { const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); });
        check(same(r2, r.bubble), id + ': it stays put while the 任务 panel is scrolled', [r.bubble, r2]);
        await dbg(page, () => document.querySelector('.lv-tabs .tab-main').click());
        await sleep(450);
        const backMain = await dbg(page, () => { const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(); return { t: b.top, b: b.bottom }; });
        check(Math.abs(backMain.t - onMain.t) <= 1, id + ': back on 电路 the bubble is where it was', [onMain, backMain]);
      }

      // a tutorial on a board that is not dense: the whole board while it points at the board (v1.1)
      await fresh(page, 'add-1');
      let seenBoard = null;
      for (let guard = 0; guard < 12 && !seenBoard; guard++) {
        const st = await dbg(page, () => { const t = SPICE.UI.debug.state().tutorial, v = SPICE.UI.debug.editor().getView(); return t ? { i: t.index, until: t.until, target: t.target, focused: v.focused, whole: Math.abs(v.scale - v.fitScale) < 1e-6, dense: SPICE.UI.debug.editor().isDense() } : null; });
        if (!st) break;
        if (/^(pin|comp|input|output):/.test(st.target || '') && (await circuit(page)).comps.length) { seenBoard = st; break; }
        if (/^placed:/.test(st.until)) await page.tap('[data-testid=palette-' + st.until.slice(7) + ']'); else await page.tap('[data-testid=tutorial-next]');
        await sleep(350);
      }
      check(seenBoard && !seenBoard.focused && seenBoard.whole && !seenBoard.dense, 'add-1 (switches far apart), a step that points at a pin with a part on the board: the whole board, as before', seenBoard);
      check(!problems.length, 'z phone: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'z phone threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
  {
    const { ctx, page, problems } = await open(browser, DESK);
    try {
      section('z desktop 1440×900: no board is dense, the tutorial shows the whole board');
      const ids = await dbg(page, () => SPICE.LEVELS.filter(l => l.tier === 'alu' || /^(gate-1|add-3)$/.test(l.id)).map(l => l.id));
      const bad = [];
      for (const id of ids) { await goto(page, id); const v = await view(page); if (v.focused || v.dense || Math.abs(v.scale - v.fit) > 1e-6) bad.push([id, v]); }
      check(!bad.length, ids.length + ' boards (all of tier 4, gate-1, add-3): shown whole, none is dense', bad.slice(0, 4));
      await fresh(page, 'alu-1');
      await upTo(page, 4, false);
      const st = await dbg(page, () => { const t = SPICE.UI.debug.state().tutorial, v = SPICE.UI.debug.editor().getView(); return { i: t.index, target: t.target, view: t.view, focused: v.focused, whole: Math.abs(v.scale - v.fitScale) < 1e-6 }; });
      check(st.target === 'pin:X1.A' && st.view === 'ok' && !st.focused && st.whole, 'alu-1 step 4 on the desktop: the whole board, the pin in view', st);
      check(!problems.length, 'z desktop: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'z desktop threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

(async () => {
  console.log('page: ' + path.relative(process.cwd(), FIX.file) + (FIX.fixture.length ? ' (fixture levels from tools/design-v14: ' + FIX.fixture.join(', ') + ')' : ' (the game has every level this suite uses)'));
  const browser = await chromium.launch();
  const all = { g, h, k, c, w, s, z };
  try {
    for (const name of Object.keys(all)) if (!ONLY || ONLY.split(',').includes(name)) await all[name](browser);
  } finally { await browser.close(); }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
