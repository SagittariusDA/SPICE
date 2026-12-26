#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the board, the 零件栏 and the level-screen layout (v1.1 round 4).
//   node build.js && node tests/e2e-board.js [--only=b1|b2|b3|b4|b5|b6|b7|rr] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. SPICE_DIST=<file> tests another build.
//   B-1  parts keep their 引脚 on the board, off the switches and lamps; 「适配」 frames every part; old saves
//   B-2  a 零件栏 button can be dragged onto the board (mouse and touch)
//   B-3  390×844: the close-up view after a part is placed, 引脚 spacing, edge panning
//   B-4  the 目标 chip and the status line keep clear of the board frame
//   B-5  844×390: the 零件栏 reads row by row
//   B-6  the status line wraps, the run badge does not cover it
//   B-7  the 网表 wraps long lines on narrow screens
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const BASE = pathToFileURL(DIST).href;
const URL_FAST = BASE + '?fast=1&unlockall=1&nostory=1';
const VERBOSE = process.argv.includes('-v');
const ONLY = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7);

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
const center = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
const edRect = (page, target) => dbg(page, t => { const ed = SPICE.UI.debug.editor(); return ed ? ed.getScreenRect(t) : null; }, target);
const circuit = page => dbg(page, () => SPICE.UI.debug.getCircuit());
async function open(browser, w, h, opts) {
  opts = opts || {};
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1 },
    opts.touch ? { hasTouch: true, isMobile: true } : {}));
  const page = await ctx.newPage();
  const problems = watch(page, opts.label || (w + 'x' + h));
  await page.goto(opts.url || URL_FAST);
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  return { ctx, page, problems };
}
// enter a level (no story, no tutorial) and show the 电路 tab where the layout has tabs
async function goto(page, id, opts) {
  await dbg(page, ([id, o]) => { SPICE.UI.debug.gotoLevel(id, o || undefined); }, [id, opts || null]);
  await page.waitForSelector('[data-testid=level-screen]');
  await sleep(120);
  await dbg(page, () => {
    const t = document.querySelector('.lv-tabs .tab-main');
    if (t && getComputedStyle(t.parentNode).display !== 'none' && getComputedStyle(t).display !== 'none' && t.getAttribute('aria-selected') !== 'true') t.click();
  });
  await sleep(150);
}
async function mouseDrag(page, a, b, hold) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 });
  await page.mouse.move(b.x, b.y, { steps: 6 });
  if (hold) await hold();
  await page.mouse.up();
}
// one-finger touch through CDP (real touch → pointer events with pointerType 'touch')
async function touchSession(page) {
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id || 0 })) });
  return {
    down: p => send('touchStart', [p]), move: p => send('touchMove', [p]), up: () => send('touchEnd', []),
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
// world-space facts about the parts on the board, read from the live editor and SPICE.partGeom
const boardFacts = page => dbg(page, () => {
  const ed = SPICE.UI.debug.editor();
  const cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
  const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
  const KEEP = { IN: [-58, -22, 60, 22], OUT: [-60, -24, 56, 24] };
  const io = ed.comps.filter(c => KEEP[c.type]).map(c => ({ id: c.id, r: KEEP[c.type].map((v, i) => v + (i % 2 ? c.y : c.x)) }));
  const parts = ed.comps.filter(c => !({ IN: 1, OUT: 1, VDD: 1, GND: 1 })[c.type]).map(c => {
    const g = SPICE.partGeom(c.type), f = g.rect.map((v, i) => v + (i % 2 ? c.y : c.x));
    const pins = Object.keys(g.pins).map(n => {
      const s = ed.worldToClient(c.x + g.pins[n][0], c.y + g.pins[n][1]);
      return { pin: n, wx: c.x + g.pins[n][0], wy: c.y + g.pins[n][1], sx: s.x, sy: s.y, onCanvas: s.x >= cv.left && s.x <= cv.right && s.y >= cv.top && s.y <= cv.bottom };
    });
    return {
      id: c.id, type: c.type, x: c.x, y: c.y, foot: f, pins,
      inBoard: f[0] >= 0 && f[1] >= 0 && f[2] <= 1000 && f[3] <= 600,
      pinsOnCanvas: pins.every(p => p.onCanvas),
      ioGap: Math.min.apply(null, io.map(k => gap(f, k.r)).concat([9999])),
    };
  });
  return { parts, canvas: { left: cv.left, top: cv.top, right: cv.right, bottom: cv.bottom }, view: ed.getView ? ed.getView() : null };
});

// ---------------------------------------------------------------- B-1
async function b1(browser) {
  const { ctx, page, problems } = await open(browser, 1440, 900);
  try {
    section('B-1 desktop 1440×900: a part dragged onto a lamp at the board edge (add-2)');
    await goto(page, 'add-2');
    await page.click('[data-testid=palette-OR]');
    await sleep(80);
    let id = (await circuit(page)).comps[0].id;
    const lamp = await edRect(page, 'output:COUT');
    let part = await edRect(page, 'comp:' + id);
    let during = null;
    await mouseDrag(page, center(part), { x: lamp.x + lamp.w / 2 + 30, y: lamp.y + lamp.h / 2 }, async () => { during = await boardFacts(page); });
    await sleep(80);
    let f = await boardFacts(page);
    check(during.parts[0].inBoard, 'while it is dragged past the edge, the OR keeps every 引脚 on the board', during.parts[0].foot);
    check(f.parts[0].inBoard && f.parts[0].pinsOnCanvas, 'after the drop every 引脚 of the OR is on the board and on the canvas', f.parts[0]);
    check(f.parts[0].ioGap >= 20, 'the OR does not rest on a lamp or a switch (20 units clear)', f.parts[0].ioGap);
    const lampNow = await edRect(page, 'output:COUT'), partNow = await edRect(page, 'comp:' + id);
    const lc = center(lampNow);
    check(!(lc.x >= partNow.x && lc.x <= partNow.x + partNow.w && lc.y >= partNow.y && lc.y <= partNow.y + partNow.h), 'the COUT lamp is not under the part');
    // the finding: no 导线 could reach the output 引脚, and the run said 「输出 COUT 悬空」
    await mouseDrag(page, center(await edRect(page, 'pin:' + id + '.Y')), center(lampNow));
    await sleep(60);
    const c1 = await circuit(page);
    check(c1.wires.some(w => [w.a, w.b].some(e => e.comp === id && e.pin === 'Y') && [w.a, w.b].some(e => e.comp === 'OUT:COUT')), 'a 导线 can be drawn from the OR output to COUT', c1.wires);

    section('B-1 every part type, dragged far past each corner of the board');
    for (const [lv, types] of [['add-3', ['NOT', 'NAND', 'MUX', 'MAJ', 'HA', 'FA']], ['mos-5', ['NMOS', 'PMOS']]]) {
      await goto(page, lv);
      for (const type of types) {
        await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
        await page.click('[data-testid=palette-' + type + ']');
        await sleep(50);
        id = (await circuit(page)).comps[0].id;
        const bad = [];
        for (const corner of [[-300, -300], [1300, -300], [1300, 900], [-300, 900], [1300, 300], [-300, 300]]) {
          part = await edRect(page, 'comp:' + id);
          const to = await dbg(page, c => SPICE.UI.debug.editor().worldToClient(c[0], c[1]), corner);
          await mouseDrag(page, center(part), to);
          await sleep(30);
          f = await boardFacts(page);
          const p = f.parts[0];
          if (!p.inBoard || !p.pinsOnCanvas || p.ioGap < 20) bad.push({ corner, foot: p.foot, ioGap: p.ioGap });
        }
        check(!bad.length, lv + ' ' + type + ': all 引脚 stay on the board and off the switches and lamps at 6 edge drops', bad);
      }
    }

    section('B-1 a part dropped on an input switch; the switch still works');
    await goto(page, 'add-2');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.click('[data-testid=palette-NOT]');
    await sleep(60);
    id = (await circuit(page)).comps[0].id;
    const sw = await edRect(page, 'input:B');
    await mouseDrag(page, center(await edRect(page, 'comp:' + id)), center(sw));
    await sleep(60);
    f = await boardFacts(page);
    check(f.parts[0].ioGap >= 20 && f.parts[0].inBoard, 'a NOT dropped on switch B moves clear of it', f.parts[0]);
    await page.mouse.click(sw.x + sw.w / 2, sw.y + sw.h / 2);
    await sleep(60);
    check((await dbg(page, () => SPICE.UI.debug.state().inputs.B)) === 1, 'a click on switch B still flips it');

    section('B-1 arrow keys');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'OR', x: 860, y: 440 }], wires: [] }));
    await sleep(60);
    part = await edRect(page, 'comp:X1');
    await page.mouse.click(part.x + part.w / 2, part.y + part.h / 2);
    for (let i = 0; i < 12; i++) await page.keyboard.press('ArrowRight');
    for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown');
    f = await boardFacts(page);
    check(f.parts[0].inBoard && f.parts[0].ioGap >= 20, 'arrow keys cannot push a part past the edge or onto a lamp', f.parts[0]);

    section('B-1 a circuit saved by an older version (parts out of bounds / on a lamp)');
    const old = { comps: [{ id: 'X1', type: 'OR', x: 980, y: 440 }, { id: 'X2', type: 'NOT', x: 20, y: 20 }, { id: 'X3', type: 'HA', x: 500, y: 580 }, { id: 'X4', type: 'XOR', x: 500, y: 310 }],
      wires: [{ id: 'w1', a: { comp: 'X4', pin: 'Y' }, b: { comp: 'OUT:S', pin: 'P' } }] };
    await dbg(page, c => SPICE.UI.debug.setCircuit(c), old);
    await sleep(80);
    f = await boardFacts(page);
    check(f.parts.length === 4 && f.parts.every(p => p.inBoard && p.pinsOnCanvas && p.ioGap >= 20), 'setCircuit: every part is brought back onto the board', f.parts.map(p => [p.id, p.x, p.y, p.ioGap]));
    const x4 = f.parts.find(p => p.id === 'X4');
    check(x4 && x4.x === 500 && x4.y === 310, 'a part that was fine keeps its exact position (off-grid too)', x4 && [x4.x, x4.y]);
    check((await circuit(page)).wires.length === 1, 'its 导线 are kept');
    // the same through the save file and a reload
    await dbg(page, c => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1') || 'null') || { version: 1, done: {}, circuits: {}, seen: {}, hints: {}, settings: { sound: true, textSpeed: 'normal' } };
      s.circuits['add-2'] = c;
      window.__save = JSON.stringify(s);
    }, old);
    await dbg(page, () => { SPICE.UI.debug.showSelect(); });
    await sleep(80);
    await dbg(page, () => localStorage.setItem('spice.save.v1', window.__save));
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]');
    await goto(page, 'add-2');
    f = await boardFacts(page);
    check(f.parts.length === 4 && f.parts.every(p => p.inBoard && p.pinsOnCanvas && p.ioGap >= 20), 'reload with the old save: every part is on the board, all 引脚 on the canvas', f.parts.map(p => [p.id, p.x, p.y, p.ioGap]));

    section('B-1 「适配」 frames the board plus every part');
    // a part the editor did not place itself (forced out of the board): 适配 must still show all of it
    await dbg(page, () => { const ed = SPICE.UI.debug.editor(); const c = ed.comps.find(c => c.id === 'X1'); c.x = 1100; c.y = 640; ed.requestDraw(); });
    await page.click('button[aria-label="适配视图"]');
    await sleep(80);
    f = await boardFacts(page);
    const corners = await dbg(page, () => { const ed = SPICE.UI.debug.editor(); return [ed.worldToClient(0, 0), ed.worldToClient(1000, 600)]; });
    check(f.parts.find(p => p.id === 'X1').pinsOnCanvas, '适配 shows every 引脚 of a part that is outside the board', f.parts.find(p => p.id === 'X1').pins);
    check(corners[0].x >= f.canvas.left && corners[0].y >= f.canvas.top && corners[1].x <= f.canvas.right && corners[1].y <= f.canvas.bottom, '… and the whole board', corners);
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.click('button[aria-label="适配视图"]');
    await sleep(60);
    f = await boardFacts(page);
    check(Math.abs(f.view.zoom - 1) < 1e-6 && f.view.cx === 500 && f.view.cy === 300, 'with every part on the board, 适配 is the whole-board view as before', f.view);

    section('B-1 a full board: parts added by clicks stay on the board');
    await goto(page, 'add-3');
    for (let i = 0; i < 14; i++) { await page.click('[data-testid=palette-' + ['FA', 'HA', 'MUX', 'NAND'][i % 4] + ']'); await sleep(15); }
    f = await boardFacts(page);
    check(f.parts.length >= 10 && f.parts.every(p => p.inBoard), 'every auto-placed part has its footprint on the board', f.parts.filter(p => !p.inBoard).map(p => [p.id, p.type, p.x, p.y]));
    check(!problems.length, 'B-1: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-1 threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------- B-2
const palCenter = async (page, type) => { const b = await page.locator('[data-testid=palette-' + type + ']').boundingBox(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; };
const worldPt = (page, x, y) => dbg(page, c => SPICE.UI.debug.editor().worldToClient(c[0], c[1]), [x, y]);
const ghost = page => dbg(page, () => { const g = document.querySelector('[data-testid=palette-ghost]'); if (!g) return null; const r = g.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, over: g.classList.contains('over') }; });
async function b2(browser) {
  let { ctx, page, problems } = await open(browser, 1440, 900);
  try {
    section('B-2 desktop: dragging a 零件栏 button onto the board (mos-2, tutorial step 1)');
    await goto(page, 'mos-2', { tutorial: true });
    await waitFor(page, () => !!SPICE.UI.debug.state().tutorial);
    let st = await dbg(page, () => SPICE.UI.debug.state().tutorial);
    check(st && st.index === 0 && st.until === 'placed:NMOS', 'the tutorial waits for an NMOS', st);
    let from = await palCenter(page, 'NMOS'), to = await worldPt(page, 500, 300), seen = null;
    await mouseDrag(page, from, to, async () => { seen = await ghost(page); });
    await sleep(120);
    let c = await circuit(page);
    check(seen && Math.abs(seen.x - to.x) < 3 && Math.abs(seen.y - to.y) < 3 && seen.over, 'a ghost of the part follows the pointer and lights up over the board', seen);
    check(c.comps.length === 1 && c.comps[0].type === 'NMOS', 'the drop places exactly one NMOS', c.comps);
    check(c.comps[0] && c.comps[0].x === 500 && c.comps[0].y === 300, '… at the drop point, on the grid', c.comps[0]);
    check(!(await ghost(page)), 'the ghost is gone after the drop');
    st = await dbg(page, () => SPICE.UI.debug.state().tutorial);
    check(st && st.index === 1, "the tutorial step until 'placed:NMOS' accepts the drop", st);

    section('B-2 desktop: click, drop off the board, drop on a part, Escape');
    await goto(page, 'gate-8');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.click('[data-testid=palette-NAND]');
    await sleep(60);
    c = await circuit(page);
    check(c.comps.length === 1, 'a click still places one part', c.comps);
    const first = c.comps[0];
    from = await palCenter(page, 'NOT');
    const net = await page.locator('[data-testid=netlist]').boundingBox();
    await mouseDrag(page, from, { x: net.x + net.width / 2, y: net.y + net.height / 2 }, async () => { seen = await ghost(page); });
    await sleep(80);
    check(seen && !seen.over, 'off the board the ghost is not lit', seen);
    check((await circuit(page)).comps.length === 1 && !(await ghost(page)), 'a drag that ends off the board places nothing');
    // snapped: a drop between grid points lands on the grid
    to = await worldPt(page, 613, 187);
    await mouseDrag(page, from, to);
    await sleep(80);
    c = await circuit(page);
    const not1 = c.comps.find(k => k.type === 'NOT');
    check(c.comps.length === 2 && not1 && not1.x === 620 && not1.y === 180, 'a drop between grid points is snapped to the grid', not1);
    // on top of the first part: moved clear
    to = await worldPt(page, first.x + 10, first.y + 10);
    await mouseDrag(page, await palCenter(page, 'XOR'), to);
    await sleep(80);
    const f = await boardFacts(page);
    const xor = f.parts.find(k => k.type === 'XOR'), nand = f.parts.find(k => k.type === 'NAND');
    const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
    check(xor && gap(xor.foot, nand.foot) >= 20, 'a part dropped on another part is moved clear of it', xor && [xor.x, xor.y, nand.x, nand.y]);
    check(xor && Math.hypot(xor.x - first.x, xor.y - first.y) <= 260, '… to a spot near the drop point', xor && [xor.x, xor.y]);
    check(f.parts.every(k => k.inBoard && k.ioGap >= 20), 'dropped parts are on the board and off the switches and lamps');
    // dropped on a lamp
    const lamp = await edRect(page, 'output:Y');
    await mouseDrag(page, await palCenter(page, 'AND'), center(lamp));
    await sleep(80);
    const f2 = await boardFacts(page);
    const and = f2.parts.find(k => k.type === 'AND');
    check(and && and.inBoard && and.ioGap >= 20, 'a part dropped on a lamp is moved clear of it', and && [and.x, and.y, and.ioGap]);
    // Escape cancels
    const n0 = (await circuit(page)).comps.length;
    from = await palCenter(page, 'OR'); to = await worldPt(page, 500, 500);
    await page.mouse.move(from.x, from.y); await page.mouse.down(); await page.mouse.move(to.x, to.y, { steps: 8 });
    await page.keyboard.press('Escape');
    const gone = !(await ghost(page));
    await page.mouse.up();
    await sleep(80);
    check(gone && (await circuit(page)).comps.length === n0, 'Escape cancels the drag: no ghost, nothing placed');
    await page.click('[data-testid=palette-OR]');
    await sleep(60);
    check((await circuit(page)).comps.length === n0 + 1, 'after a cancelled drag a click places a part again');
    check(!problems.length, 'B-2 desktop: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-2 desktop threw: ' + (e && e.stack || e)); }
  await ctx.close();

  ({ ctx, page, problems } = await open(browser, 390, 844, { touch: true }));
  try {
    section('B-2 phone 390×844 (touch): drag, tap, long-press');
    await goto(page, 'gate-8');
    const T = await touchSession(page);
    const from = await palCenter(page, 'NAND'), to = await worldPt(page, 500, 300);
    let seen = null;
    // the ghost (and the drop point) sits 44 px above the finger
    // (the last touch move may still be on its way on a busy machine: wait for the ghost to arrive)
    await T.drag(from, { x: to.x, y: to.y + 44 }, { steps: 10, hold: async () => {
      await waitFor(page, t => { const g = document.querySelector('[data-testid=palette-ghost]'); if (!g) return false; const r = g.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - t.x) < 3 && Math.abs(r.top + r.height / 2 - t.y) < 3; }, to, 1500);
      seen = await ghost(page);
    } });
    await sleep(150);
    let c = await circuit(page);
    check(seen && Math.abs(seen.x - to.x) < 3 && Math.abs(seen.y - to.y) < 3 && seen.over, 'touch: the ghost rides above the finger, over the board', seen);
    check(c.comps.length === 1 && c.comps[0].type === 'NAND' && c.comps[0].x === 500 && c.comps[0].y === 300, 'touch: the drop places one NAND where the ghost was', c.comps);
    await T.drag(await palCenter(page, 'NOT'), { x: from.x + 20, y: 40 }, { steps: 8 });
    await sleep(150);
    check((await circuit(page)).comps.length === 1 && !(await ghost(page)), 'touch: a drag that ends off the board places nothing');
    // another button than the one just dragged: on a loaded machine the drag above can be slow enough to count
    // as a long-press on NOT, and the tap after a long-press is (by design) not a placement
    await page.tap('[data-testid=palette-AND]');
    // on a stalled machine the tap itself can last 450 ms and count as a long-press (tooltip, no part): once more
    if (!(await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 2, null, 2000)) && await tipShown(page)) {
      console.log('  note: the tap was slow enough to count as a long-press; tapping again');
      await sleep(300); await page.tap('[data-testid=palette-AND]');
      await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 2, null, 2000);
    }
    check((await circuit(page)).comps.length === 2, 'touch: a tap still places a part');
    // long-press: the tooltip, no part (press, hold, then drag is checked in the repair section, rr)
    const p = await palCenter(page, 'XOR');
    await T.down(p);
    await sleep(650);
    const tipUp = await dbg(page, () => { const t = document.querySelector('[data-testid=part-tip]'); return !!t && !t.hidden; });
    await T.up();
    await sleep(150);
    check(tipUp, 'touch: a long-press on a 零件栏 button still opens the tooltip');
    check((await circuit(page)).comps.length === 2 && !(await ghost(page)), 'touch: a long-press places nothing');
    check(!problems.length, 'B-2 phone: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-2 phone threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------- B-5
async function b5(browser) {
  const { ctx, page, problems } = await open(browser, 844, 390, { touch: true });
  try {
    section('B-5 landscape 844×390: the 零件栏 reads row by row');
    for (const id of ['add-2', 'add-3', 'gate-3', 'mos-5']) {
      await goto(page, id);
      const m = await dbg(page, () => {
        const pal = document.querySelector('.palette').getBoundingClientRect();
        const bs = [...document.querySelectorAll('.pal-btn')].map(b => { const r = b.getBoundingClientRect(); return { t: b.dataset.testid.replace('palette-', ''), x: Math.round(r.left), y: Math.round(r.top), b: r.bottom, r: r.right, fresh: b.classList.contains('fresh') }; });
        const cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
        return { pal: { left: pal.left, right: pal.right, top: pal.top, bottom: pal.bottom, sh: document.querySelector('.palette').scrollHeight, ch: document.querySelector('.palette').clientHeight }, bs, cvW: cv.width };
      });
      const cols = [...new Set(m.bs.map(b => b.x))].sort((a, b) => a - b);
      // reading order: sorted by row then column equals the DOM order
      const sorted = m.bs.slice().sort((a, b) => a.y - b.y || a.x - b.x).map(b => b.t).join(' ');
      check(sorted === m.bs.map(b => b.t).join(' '), id + ': parts are in reading order (row by row)', { dom: m.bs.map(b => b.t + '@' + b.x + ',' + b.y).join(' ') });
      if (cols.length > 1) {
        const per = cols.map(x => m.bs.filter(b => b.x === x).length);
        check(Math.max.apply(null, per) - Math.min.apply(null, per) <= 1, id + ': the columns are balanced', per);
      } else check(m.bs.length <= 6, id + ': one column only for six parts or fewer', m.bs.length);
      const fresh = m.bs.filter(b => b.fresh);
      if (fresh.length) check(m.bs[m.bs.length - 1].fresh && fresh[0].y === Math.max.apply(null, m.bs.map(b => b.y)), id + ': the new part is the last one, in the last row');
      check(m.bs.every(b => b.b <= m.pal.bottom + 0.5 && b.r <= m.pal.right + 0.5) && m.pal.sh <= m.pal.ch + 1, id + ': every part is visible without scrolling', m.pal);
      check(m.cvW >= 560, id + ': the board keeps its width', m.cvW);
    }
    // B-2 in the landscape rail: a finger drag from a 零件栏 button across to the board places the part
    await goto(page, 'gate-8');
    const T = await touchSession(page);
    const to = await worldPt(page, 500, 300);
    await T.drag(await palCenter(page, 'NAND'), { x: to.x, y: to.y + 44 }, { steps: 10 });
    await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 1, null, 2000);
    const lc = (await circuit(page)).comps;
    check(lc.length === 1 && lc[0].type === 'NAND' && lc[0].x === 500 && lc[0].y === 300, 'landscape touch: a drag from the 零件栏 rail places the part at the drop point', lc);
    check(!problems.length, 'B-5: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-5 threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------- B-3 / B-4 / B-6 helpers
// the board frame, the chips and the 引脚 of the player's parts, in client px
const layoutFacts = page => dbg(page, () => {
  const ed = SPICE.UI.debug.editor();
  const rect = el => { if (!el || !el.offsetParent) return null; const r = el.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, w: r.width, h: r.height }; };
  const a = ed.worldToClient(-10, -10), z = ed.worldToClient(1010, 610);
  const cv = rect(document.querySelector('[data-testid=canvas]'));
  const live = document.querySelector('.live-chip'), run = document.querySelector('.run-chip');
  let minChipPins = Infinity;
  const pins = [];
  for (const c of SPICE.UI.debug.getCircuit().comps) {
    const g = SPICE.partGeom(c.type), P = Object.keys(g.pins).map(n => ed.worldToClient(c.x + g.pins[n][0], c.y + g.pins[n][1]));
    P.forEach((p, i) => { pins.push(p); P.forEach((q, j) => { if (j > i) minChipPins = Math.min(minChipPins, Math.hypot(p.x - q.x, p.y - q.y)); }); });
  }
  const ins = ed.comps.filter(c => c.type === 'IN').map(c => ed.getScreenRect('comp:' + c.id));
  const inside = (r, p) => p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  return {
    frame: { left: a.x, top: a.y, right: z.x, bottom: z.y, h: z.y - a.y }, canvas: cv,
    goal: rect(document.querySelector('.goal-chip')), live: rect(live), run: run && !run.hidden ? rect(run) : null,
    liveText: live.textContent, liveCut: live.scrollWidth > live.clientWidth + 1 || live.scrollHeight > live.clientHeight + 1,
    liveParts: [...live.querySelectorAll('span span, span.bad, span.warn')].map(e => { const r = e.getBoundingClientRect(); return { t: e.textContent, left: r.left, top: r.top, right: r.right, bottom: r.bottom }; }),
    minPinGap: minChipPins, pinsOnCanvas: pins.every(p => inside(cv, p)),
    switchesOnCanvas: ins.every(r => r && r.x >= cv.left && r.x + r.w <= cv.right),
    view: ed.getView(), palRows: new Set([...document.querySelectorAll('.pal-btn')].map(b => Math.round(b.getBoundingClientRect().top))).size,
  };
});
const overlap = (a, b) => !!a && !!b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;

// ---------------------------------------------------------------- B-3
async function b3(browser) {
  let { ctx, page, problems } = await open(browser, 390, 844, { touch: true });
  try {
    const T = await touchSession(page);
    section('B-3 portrait 390×844: the close-up view after a part is placed');
    const rows = [];
    for (const [id, parts] of [['add-3', ['HA', 'FA']], ['add-2', ['HA', 'HA', 'OR']], ['gate-8', ['NAND', 'NAND', 'NAND']], ['gate-7', ['NOT', 'AND', 'AND', 'OR']], ['mos-5', ['PMOS', 'PMOS', 'NMOS', 'NMOS']]]) {
      await goto(page, id);
      await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
      await sleep(80);
      const m0 = await layoutFacts(page);
      for (const t of parts) { await page.tap('[data-testid=palette-' + t + ']'); await sleep(60); }
      await sleep(120);
      const m = await layoutFacts(page);
      rows.push(id + ': board ' + Math.round(m0.frame.h) + ' → ' + Math.round(m.frame.h) + ' px tall, scale ' + m0.view.scale.toFixed(3) + ' → ' + m.view.scale.toFixed(3) + ', closest 引脚 ' + m.minPinGap.toFixed(1) + ' px, 零件栏 rows ' + m.palRows);
      check(Math.abs(m0.view.zoom - 1) < 1e-6, id + ': an empty board shows the whole board');
      check(m.view.scale * 40 >= 20, id + ': after placing parts, chip 引脚 (40 units) are at least 20 px apart', (m.view.scale * 40).toFixed(1));
      check(m.minPinGap >= 20, id + ': the closest two 引脚 of any placed part are at least 20 px apart', m.minPinGap.toFixed(1));
      check(m.pinsOnCanvas, id + ': every 引脚 of the placed parts is in view');
      check(m.frame.h >= 300 && m.frame.h <= m.canvas.h, id + ': the board is at least 300 px tall and fits the canvas height', [Math.round(m.frame.h), Math.round(m.canvas.h)]);
      check(!overlap(m.goal, m.frame) && !overlap(m.live, m.frame), id + ': the 目标 chip and the status line are clear of the board frame in the close-up', { goal: m.goal && m.goal.bottom, top: m.frame.top, bottom: m.frame.bottom, live: m.live && m.live.top });
      if (id === 'add-3' || id === 'mos-5') check(m.switchesOnCanvas, id + ': the input switches are in view together with the parts');
    }
    console.log('  measured:\n    ' + rows.join('\n    '));
    await goto(page, 'add-3');
    const mm = await layoutFacts(page);
    check(mm.palRows === 2, "add-3: the 零件栏's eleven parts take two rows", mm.palRows);

    section('B-3 a 导线 dragged to the edge of the canvas pans the view (add-3)');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.tap('[data-testid=palette-HA]'); await sleep(60);
    await page.tap('[data-testid=palette-FA]'); await sleep(150);
    const fa = (await circuit(page)).comps.find(c => c.type === 'FA');
    let lamp = await edRect(page, 'output:S1');
    const cv = (await layoutFacts(page)).canvas;
    check(lamp.x > cv.right, 'the S1 lamp is out of view before the drag', [lamp.x, cv.right]);
    const pin = center(await edRect(page, 'pin:' + fa.id + '.S'));
    await T.down(pin);
    for (let i = 1; i <= 8; i++) { await T.move({ x: pin.x + (cv.right - 6 - pin.x) * i / 8, y: pin.y }); await sleep(16); }
    // hold at the edge until the lamp has come into view
    const came = await waitFor(page, () => { const ed = SPICE.UI.debug.editor(); const r = ed.getScreenRect('output:S1'); const c = document.querySelector('[data-testid=canvas]').getBoundingClientRect(); return r.x + r.w < c.right - 30; }, null, 4000);
    check(came, 'holding the 导线 at the edge brings the lamp into view');
    lamp = await edRect(page, 'output:S1');
    await T.move({ x: lamp.x + lamp.w / 2 - 12, y: lamp.y + lamp.h / 2 }); await sleep(30);
    await T.move(center(lamp)); await sleep(30);
    await T.up();
    await sleep(120);
    const c1 = await circuit(page);
    check(c1.wires.some(w => [w.a, w.b].some(e => e.comp === fa.id && e.pin === 'S') && [w.a, w.b].some(e => e.comp === 'OUT:S1')), 'the 导线 from FA.S reaches the S1 lamp', c1.wires);

    // a look at the 任务 tab and back: the close-up is still there
    const before = (await layoutFacts(page)).view;
    await page.tap('.lv-tabs .tab-info'); await sleep(150);
    await page.tap('.lv-tabs .tab-main'); await sleep(200);
    const back = (await layoutFacts(page)).view;
    check(Math.abs(back.scale - before.scale) < 1e-6 && Math.abs(back.cx - before.cx) < 1e-6, 'the close-up survives a visit to the 任务 tab', [before, back]);

    section('B-3 适配, and a view the player set by hand');
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    let v = (await layoutFacts(page)).view;
    check(Math.abs(v.zoom - 1) < 1e-6 && v.cx === 500, '适配 shows the whole board', v);
    await page.tap('[data-testid=palette-NOT]'); await sleep(150);
    v = (await layoutFacts(page)).view;
    check(v.scale * 40 >= 20, 'after 适配, the next part placed brings the close-up back', v);
    // one finger on empty board: the player pans → the view is theirs
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    const empty = await dbg(page, () => SPICE.UI.debug.editor().worldToClient(500, 560));
    await T.drag(empty, { x: empty.x - 40, y: empty.y - 10 }, { steps: 6 });
    await sleep(80);
    const v1 = (await layoutFacts(page)).view;
    await page.tap('[data-testid=palette-NOT]'); await sleep(150);
    const v2 = (await layoutFacts(page)).view;
    check(Math.abs(v2.zoom - v1.zoom) < 1e-6 && Math.abs(v2.cx - v1.cx) < 1e-6, 'after the player panned by hand, placing a part leaves the view alone', [v1, v2]);

    section('B-3 the tutorial keeps the whole board in view');
    await goto(page, 'mos-2', { tutorial: true });
    await waitFor(page, () => !!SPICE.UI.debug.state().tutorial);
    await page.tap('[data-testid=palette-NMOS]'); await sleep(200);
    v = (await layoutFacts(page)).view;
    const st = await dbg(page, () => SPICE.UI.debug.state().tutorial);
    check(st && st.index === 1 && Math.abs(v.zoom - 1) < 1e-6, 'mos-2 tutorial: the part is placed, the view stays on the whole board', [st, v]);
    check(!problems.length, 'B-3 phone: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-3 threw: ' + (e && e.stack || e)); }
  await ctx.close();

  section('B-3 landscape and desktop keep the whole-board view');
  for (const [w, h, touch] of [[844, 390, true], [1440, 900, false], [1024, 768, false]]) {
    ({ ctx, page, problems } = await open(browser, w, h, { touch }));
    try {
      await goto(page, 'add-3');
      const m0 = await layoutFacts(page);
      for (const t of ['HA', 'FA']) { await page.click('[data-testid=palette-' + t + ']'); await sleep(60); }
      const m = await layoutFacts(page);
      check(Math.abs(m.view.zoom - 1) < 1e-6 && Math.abs(m.frame.top - m0.frame.top) < 0.5 && Math.abs(m.frame.h - m0.frame.h) < 0.5, w + '×' + h + ': placing parts does not change the view', [m0.frame, m.frame]);
      check(!problems.length, w + '×' + h + ': no console errors', problems);
    } catch (e) { check(false, 'B-3 ' + w + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- B-4
async function b4(browser) {
  for (const [w, h, touch, ids] of [[1024, 768, false, null], [1440, 900, false, null], [390, 844, true, null], [820, 1180, true, ['gate-8', 'add-3']]]) {
    const { ctx, page, problems } = await open(browser, w, h, { touch });
    try {
      section('B-4 ' + w + '×' + h + ': the chips keep clear of the board frame');
      // The 20 workbenches have no canvas or world coordinates. Their header and target are checked in e2e-workbenches.
      const all = ids || await dbg(page, () => SPICE.LEVELS.filter(l => !SPICE.Stage.is(l)).map(l => l.id));
      const bad = [], rowsOf = {}, denseIds = [];
      for (const id of all) {
        await goto(page, id);
        await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
        await sleep(60);
        const m = await layoutFacts(page);
        rowsOf[id] = m.palRows;
        // v1.4 (review P2-4): a dense board (switches under 22 px apart in the whole view: tier 4 on a phone) opens in
        // the close-up, which is wider than the canvas; top and bottom still fit (tests/e2e-v14-board.js, section z)
        const dense = await dbg(page, () => { const ed = SPICE.UI.debug.editor(); return ed.isDense() && ed.getView().focused; });
        if (dense) {
          // the close-up uses the canvas' full height, as it does once a part is placed on any level: the chips may
          // lie on the frame's edge rows, but on no switch, lamp, rail or number label
          denseIds.push(id);
          const things = await dbg(page, () => {
            const ed = SPICE.UI.debug.editor(), out = [];
            const box = (id, r) => { if (r && isFinite(r.x)) out.push({ id, left: r.x, top: r.y, right: r.x + r.w, bottom: r.y + r.h }); };
            ed.comps.filter(c => /^(IN:|OUT:|VDD$|GND$)/.test(c.id)).forEach(c => box(c.id, ed.getScreenRect('comp:' + c.id)));
            ed.getGroupMarks().forEach(g => box('label ' + g.name, g.label));
            return out;
          });
          const hit = things.filter(t => overlap(m.goal, t) || overlap(m.live, t)).map(t => t.id);
          if (hit.length) bad.push({ id, chipsOn: hit, goal: m.goal && [m.goal.top, m.goal.bottom], live: m.live && [m.live.top, m.live.bottom] });
        } else
        if (overlap(m.goal, m.frame) || overlap(m.live, m.frame)) bad.push({ id, goal: m.goal && [m.goal.top, m.goal.bottom], frame: [m.frame.top, m.frame.bottom], live: m.live && [m.live.top, m.live.bottom] });
        if (m.frame.top < m.canvas.top - 0.5 || m.frame.bottom > m.canvas.bottom + 0.5 || (!dense && (m.frame.left < m.canvas.left - 0.5 || m.frame.right > m.canvas.right + 0.5))) bad.push({ id, frameOutsideCanvas: m.frame });
      }
      check(!bad.length, 'on every level the 目标 chip and the status line are clear of the board frame, and the frame is inside the canvas (a dense board in its close-up: clear of every switch, lamp, rail and label; top and bottom inside)', bad);
      check(denseIds.every(id => /^(?:(alu|seq)-|cpu-[134](?:s[12])?$)/.test(id)) && (w === 390 ? ['alu-1', 'seq-4', 'cpu-1', 'cpu-1s1', 'cpu-1s2', 'cpu-3', 'cpu-4'].every(id => denseIds.includes(id)) : denseIds.length === 0), 'only dense ALU, sequential and CPU switch banks open in close-up on the phone (' + denseIds.length + ')', denseIds);
      if (w === 1024) {
        check(rowsOf['gate-8'] === 1, "gate-8 (8 parts): the 零件栏 fits in one row", rowsOf['gate-8']);
        check(rowsOf['add-3'] === 2, 'add-3 (11 parts) still wraps into two rows, and its chips are clear all the same', rowsOf['add-3']);
        // the board does not jump when the status line grows a warning
        await goto(page, 'add-3');
        await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
        const m0 = await layoutFacts(page);
        await page.click('[data-testid=palette-FA]'); await sleep(120);
        const m1 = await layoutFacts(page);
        check(Math.abs(m0.frame.top - m1.frame.top) < 0.5 && Math.abs(m0.frame.h - m1.frame.h) < 0.5, 'the board keeps its place when the status line shows a warning', [m0.frame, m1.frame]);
        check(!overlap(m1.live, m1.frame) && !m1.liveCut, '… and the longer status line is still clear of the frame and not cut off', m1.live);
      }
      if (w === 1440) {
        const m = await (async () => { await goto(page, 'gate-8'); return layoutFacts(page); })();
        check(Math.abs((m.frame.top + m.frame.bottom) / 2 - (m.canvas.top + m.canvas.bottom) / 2) < 1, '1440×900: the board stays in the middle of the canvas, as before');
      }
      check(!problems.length, 'B-4 ' + w + ': no console errors / warnings / network requests', problems);
    } catch (e) { check(false, 'B-4 threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- B-6
async function b6(browser) {
  const { ctx, page, problems } = await open(browser, 390, 844, { touch: true, url: BASE + '?unlockall=1&nostory=1' });
  try {
    section('B-6 portrait 390×844, add-3: the status line and the run badge');
    await goto(page, 'add-3');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.tap('[data-testid=palette-HA]'); await sleep(400);
    let m = await layoutFacts(page);
    const whole = L => L.liveParts.length > 0 && L.liveParts.every(p => p.left >= L.live.left - 0.5 && p.right <= L.live.right + 0.5 && p.top >= L.live.top - 0.5 && p.bottom <= L.live.bottom + 0.5);
    check(/X1 有 2 个输入引脚没接导线，先按 0 来算/.test(m.liveText), 'the status line carries a warning (v1.4 E6: one per part)', m.liveText);
    check(!m.liveCut && whole(m), 'every value and the whole warning are visible (nothing cut off)', { cut: m.liveCut, live: m.live, last: m.liveParts[m.liveParts.length - 1] });
    check(m.live.right <= m.canvas.right && m.live.h <= 80, 'the status line stays inside the canvas, at most three lines', m.live);
    // a run with the reference solution: sample while the badge counts
    await dbg(page, () => { SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'add-3').solution); });
    await sleep(300);
    await dbg(page, () => {
      window.__samples = [];
      const chip = document.querySelector('.run-chip'), live = document.querySelector('.live-chip');
      const grab = () => {
        if (chip.hidden || !/测试 \d+ \/ 16/.test(chip.textContent)) return;
        const a = chip.getBoundingClientRect(), b = live.getBoundingClientRect();
        const vals = [...live.querySelectorAll('.io span')].map(e => e.getBoundingClientRect());
        window.__samples.push({
          text: chip.textContent, badge: [a.left, a.top, a.right, a.bottom], live: [b.left, b.top, b.right, b.bottom], liveText: live.textContent,
          cut: live.scrollWidth > live.clientWidth + 1 || live.scrollHeight > live.clientHeight + 1,
          hit: a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5,
          valsHidden: vals.filter(v => v.right > b.right + 0.5 || v.bottom > b.bottom + 0.5 || (a.left < v.right - 0.5 && v.left < a.right - 0.5 && a.top < v.bottom - 0.5 && v.top < a.bottom - 0.5)).length,
        });
      };
      new MutationObserver(grab).observe(chip, { childList: true, characterData: true, subtree: true, attributes: true });
      SPICE.UI.debug.run();
    });
    await waitFor(page, () => !!document.querySelector('[data-testid=result-pass]'), null, 8000);
    const S = await dbg(page, () => window.__samples);
    check(S.length >= 8, 'the badge 「测试 n / 16」 was seen during the run', S.length);
    check(S.length && S.every(x => !x.hit), 'the badge never covers the status line', S.find(x => x.hit));
    check(S.length && S.every(x => !x.cut && x.valsHidden === 0 && /S2=\d S1=\d S0=\d/.test(x.liveText)), 'every output value can be read during the run', S.find(x => x.cut || x.valsHidden));
    check(!problems.length, 'B-6: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-6 threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------- B-7
const netFacts = page => dbg(page, () => {
  const head = document.querySelector('.nl-pre.head'), foot = document.querySelector('.nl-pre.foot'), ta = document.querySelector('[data-testid=netlist-input]');
  const lvl = SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level);
  const nl = SPICE.toNetlist(lvl, SPICE.UI.debug.getCircuit());
  const hr = head.getBoundingClientRect();
  // every piece of text in the header is inside the header box (nothing clipped at the side)
  const rg = document.createRange(); rg.selectNodeContents(head);
  const boxes = [...rg.getClientRects()];
  const gut = [...document.querySelectorAll('.nl-gutter .lines span')].map(e => e.getBoundingClientRect().height);
  const cs = getComputedStyle(ta);
  // the height of the text itself: the textarea's scroll height when its box is collapsed
  const keepH = ta.style.height; ta.style.height = '0px'; const textH = ta.scrollHeight; ta.style.height = keepH;
  return {
    textH,
    headText: head.textContent, wantHead: String(nl.header || '').replace(/\n+$/, ''), footText: foot.textContent,
    headSW: head.scrollWidth, headCW: head.clientWidth, headWS: getComputedStyle(head).whiteSpace,
    headClipped: boxes.filter(b => b.width > 0 && (b.right > hr.right + 0.5 || b.left < hr.left - 0.5)).length,
    headEditable: head.isContentEditable || foot.isContentEditable, headRows: Math.round(hr.height / 18),
    value: ta.value, taWS: cs.whiteSpace, taSW: ta.scrollWidth, taCW: ta.clientWidth, taSH: ta.scrollHeight,
    padV: parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom), gut,
    status: document.querySelector('[data-testid=netlist-status]').textContent, comps: SPICE.UI.debug.getCircuit().comps.map(c => c.id + ':' + c.type),
  };
});
async function b7(browser) {
  let { ctx, page, problems } = await open(browser, 390, 844, { touch: true });
  try {
    section('B-7 portrait 390×844: the 网表 wraps long lines (mos-1 header, then a long body line on mos-2)');
    await goto(page, 'mos-1');
    await page.tap('.lv-tabs .tab-net'); await sleep(150);
    let m = await netFacts(page);
    check(/VA A 0 DC 0\s+; 输入 A：测试时在 0V \/ 5V 之间切换/.test(m.headText), 'the header holds the long comment line', m.headText);
    check(m.headSW <= m.headCW + 1 && m.headClipped === 0, 'no header text is cut off at the side (it wraps)', { sw: m.headSW, cw: m.headCW, clipped: m.headClipped });
    check(m.headText === m.wantHead, 'the header text is still the netlist header, line for line');
    check(!m.headEditable && /\.END/.test(m.footText), 'the header and the footer are still locked (read-only), the footer ends with .END');
    await goto(page, 'mos-2');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.tap('.lv-tabs .tab-net'); await sleep(150);
    await page.tap('[data-testid=netlist-input]');
    const typed = 'M1 Y A 0 NMOS\n* a long comment line that must wrap on a narrow screen without moving the line numbers out of step\nM2 Y A 0 NMOS';
    await page.keyboard.type(typed);
    await waitFor(page, () => /已同步/.test(document.querySelector('[data-testid=netlist-status]').textContent));
    m = await netFacts(page);
    check(m.value === typed, 'editing: the text holds exactly what was typed (wrapping adds no line breaks)', m.value);
    check(m.taSW <= m.taCW + 1 && m.taWS.indexOf('wrap') >= 0, 'the long body line wraps instead of scrolling sideways', { sw: m.taSW, cw: m.taCW, ws: m.taWS });
    check(m.gut.length === 3 && m.gut[0] === 20 && m.gut[1] >= 40 && m.gut[2] === 20, 'three line numbers; number 2 is as tall as its wrapped line', m.gut);
    check(Math.abs(m.gut.reduce((a, b) => a + b, 0) + m.padV - m.textH) <= 1, 'the line numbers are exactly as tall as the text', { gut: m.gut, textH: m.textH });
    check(m.comps.join(' ') === 'M1:NMOS M2:NMOS', 'two-way sync: the typed parts are on the board', m.comps);
    // board → text: a part added on the board appears in the body
    await page.tap('.lv-tabs .tab-main'); await sleep(120);
    await page.tap('[data-testid=palette-NMOS]'); await sleep(150);
    m = await netFacts(page);
    check(/^M3 /m.test(m.value) && m.gut.length === m.value.split('\n').length, 'two-way sync: a part placed on the board gets its line and its number', { value: m.value, gut: m.gut });
    // an error line is still marked on the right number
    await page.tap('.lv-tabs .tab-net'); await sleep(120);
    await page.tap('[data-testid=netlist-input]');
    await page.keyboard.press('Control+End');
    await page.keyboard.type('\nQ9 bogus line');
    await waitFor(page, () => document.querySelector('[data-testid=netlist-status]').classList.contains('err'));
    const err = await dbg(page, () => [...document.querySelectorAll('.nl-gutter .lines span')].map((e, i) => e.classList.contains('err') ? i + 1 : 0).filter(Boolean));
    const nLines = (await netFacts(page)).value.split('\n').length;
    check(err.length === 1 && err[0] === nLines, 'a bad line is marked at its own line number', { err, nLines });
    check(!problems.length, 'B-7 phone: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-7 threw: ' + (e && e.stack || e)); }
  await ctx.close();

  ({ ctx, page, problems } = await open(browser, 1440, 900));
  try {
    section('B-7 desktop 1440×900: header wraps in its 340 px column, the body is unchanged');
    await goto(page, 'mos-1');
    const m = await netFacts(page);
    check(m.headSW <= m.headCW + 1 && m.headClipped === 0, 'desktop: no header text is cut off', { sw: m.headSW, cw: m.headCW, clipped: m.headClipped });
    check(m.taWS === 'pre', 'desktop: the body does not wrap (one row per line, as before)', m.taWS);
    check(!problems.length, 'B-7 desktop: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'B-7 desktop threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------- repair round (verifier: B-3 gap, N1–N6)
const tipShown = page => dbg(page, () => { const t = document.querySelector('[data-testid=part-tip]'); return !!t && !t.hidden; });
async function rr(browser) {
  let { ctx, page, problems } = await open(browser, 1440, 900);
  try {
    section('Repair N1 desktop: a press that slips a little on a 零件栏 button is still a click');
    await goto(page, 'gate-8');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    const p = await palCenter(page, 'XOR');
    await page.mouse.move(p.x - 4, p.y); await page.mouse.down(); await page.mouse.move(p.x + 4, p.y + 2, { steps: 4 }); await page.mouse.up();
    await sleep(150);
    let c = await circuit(page);
    check(c.comps.length === 1 && c.comps[0].type === 'XOR', 'mouse: 8 px of travel inside the button places exactly one part', c.comps);
    check(!(await ghost(page)), 'mouse: no ghost is left behind');
    // dragged out (never over the board) and back onto the button: still a click, and not two parts
    const off = await dbg(page, () => { const pr = document.querySelector('.palette').getBoundingClientRect(), b = document.querySelector('[data-testid=palette-XOR]').getBoundingClientRect(); return { x: b.right + 30, y: b.top + b.height / 2, inPal: b.right + 30 < pr.right }; });
    await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(off.x, off.y, { steps: 4 });
    const g1 = await dbg(page, () => { const g = document.querySelector('[data-testid=palette-ghost]'); return g ? g.className : null; });
    await page.mouse.move(p.x + 3, p.y, { steps: 4 }); await page.mouse.up();
    await sleep(450);
    check(g1 === 'pal-ghost' && (await circuit(page)).comps.length === 2, 'mouse: a drag that leaves the button, stays off the board and comes back places one part', [g1, (await circuit(page)).comps.length]);
    // f5 BR-2: carried over the board and back onto its button: the player cancels, nothing is placed
    const mid = center(await dbg(page, () => { const r = document.querySelector('[data-testid=canvas]').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }));
    await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(mid.x, mid.y, { steps: 6 });
    const g2 = await dbg(page, () => { const g = document.querySelector('[data-testid=palette-ghost]'); return g ? g.className : null; });
    await page.mouse.move(p.x + 3, p.y, { steps: 6 }); await page.mouse.up();
    await sleep(450);
    check(/\bover\b/.test(g2 || '') && (await circuit(page)).comps.length === 2 && !(await ghost(page)), 'BR-2 mouse: a part carried over the board and back onto its 零件栏 button places nothing', [g2, (await circuit(page)).comps.length]);
    // … and the same drag released over the board still places it there
    await page.mouse.move(p.x, p.y); await page.mouse.down(); await page.mouse.move(mid.x, mid.y, { steps: 6 }); await page.mouse.up();
    await sleep(200);
    check((await circuit(page)).comps.length === 3, 'mouse: released over the board, the part is placed', (await circuit(page)).comps.length);
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: SPICE.UI.debug.getCircuit().comps.slice(0, 2), wires: [] }));
    await page.click('[data-testid=palette-XOR]'); await sleep(80);
    check((await circuit(page)).comps.length === 3, 'mouse: the next plain click places one part');
    check(!problems.length, 'repair desktop: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'repair desktop threw: ' + (e && e.stack || e)); }
  await ctx.close();

  ({ ctx, page, problems } = await open(browser, 390, 844, { touch: true }));
  try {
    const T = await touchSession(page);
    section('Repair N1/N3 phone 390×844: a tap that slips; press, hold, then drag');
    await goto(page, 'gate-8');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    let p = await palCenter(page, 'XOR');
    await T.drag({ x: p.x - 6, y: p.y }, { x: p.x + 6, y: p.y + 2 }, { steps: 4 });
    await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 1, null, 1500);
    await sleep(400);
    check((await circuit(page)).comps.length === 1, 'touch: 12 px of travel inside the button places exactly one part', (await circuit(page)).comps.length);
    // press, hold (the tooltip shows), then drag to the board: the part is picked up
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    p = await palCenter(page, 'NOT');
    const to = await worldPt(page, 500, 300);
    await T.down(p); await sleep(650);
    const tip1 = await tipShown(page);
    let g = null, tip2 = null;
    for (let i = 1; i <= 8; i++) { await T.move({ x: p.x + (to.x - p.x) * i / 8, y: p.y + (to.y + 44 - p.y) * i / 8 }); await sleep(16); }
    g = await ghost(page); tip2 = await tipShown(page);
    await T.up();
    await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 2, null, 1500);
    let c = await circuit(page);
    const not1 = c.comps.find(k => k.type === 'NOT');
    check(tip1, 'touch: holding a 零件栏 button shows the tooltip');
    check(g && g.over && !tip2, 'touch: moving on after the hold picks the part up (ghost shown, tooltip gone)', { g, tip2 });
    check(c.comps.length === 2 && not1 && not1.x === 500 && not1.y === 300, 'touch: hold, then drag, places the part at the drop point', c.comps);
    // hold, slip a little, release on the button: the long-press never places a part
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    p = await palCenter(page, 'AND');
    await T.down(p); await sleep(650);
    await T.move({ x: p.x + 7, y: p.y + 3 }); await sleep(20); await T.move({ x: p.x + 14, y: p.y + 4 }); await sleep(30);
    await T.up(); await sleep(450);
    check((await circuit(page)).comps.length === 2 && !(await ghost(page)), 'touch: a long-press that slips and ends on its button places nothing', (await circuit(page)).comps.length);
    await T.tap(p);
    await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 3, null, 1500);
    check((await circuit(page)).comps.length === 3, 'touch: a tap on the same button right after that places a part');

    section('Repair N2 phone: the fail card stays above the two-line status line (add-3)');
    await goto(page, 'add-3');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'XOR', x: 500, y: 300 }], wires: [] }));
    await sleep(200);
    await dbg(page, () => { SPICE.UI.debug.run(); });
    await waitFor(page, () => { const f = document.querySelector('[data-testid=fail-message]'); return !!f && !f.hidden; }, null, 5000);
    await sleep(350);
    const fm = await dbg(page, () => {
      const r = q => { const e = document.querySelector(q); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
      const live = document.querySelector('.live-chip');
      return { fail: r('[data-testid=fail-message]'), live: r('.live-chip'), wrap: r('.canvas-wrap'), lines: Math.round((live.getBoundingClientRect().height - 10) / 18), text: live.textContent };
    });
    check(fm.fail && fm.live && fm.lines >= 2, 'the fail card is up and the status line takes two lines', fm);
    check(fm.fail && fm.live && fm.fail.bottom <= fm.live.top - 4, 'the fail card ends above the status line: every value can be read', fm);
    check(fm.fail && fm.fail.top >= fm.wrap.top, 'the fail card stays inside the canvas area', fm);

    section('Repair B-3 phone: the close-up on entering a level that already has parts');
    await goto(page, 'add-3');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    await page.tap('[data-testid=palette-HA]'); await sleep(80);
    await page.tap('[data-testid=palette-FA]'); await sleep(500);   // 400 ms: the circuit is saved
    await goto(page, 'gate-1');
    await goto(page, 'add-3');
    let m = await layoutFacts(page);
    check(m.view.focused && m.minPinGap >= 20 && m.pinsOnCanvas, 'leaving add-3 and coming back: the close-up is on, 引脚 at least 20 px apart, all in view', { view: m.view, gap: m.minPinGap });
    check(!overlap(m.goal, m.frame) && !overlap(m.live, m.frame), '… and the chips are clear of the board frame');
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    await goto(page, 'add-3');
    m = await layoutFacts(page);
    check((await circuit(page)).comps.length === 2 && m.view.focused && m.minPinGap >= 20, 'after a reload the saved parts come back in the close-up', { view: m.view, gap: m.minPinGap });
    // an empty level still starts with the whole board
    await goto(page, 'gate-5');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await sleep(500);
    await goto(page, 'gate-1'); await goto(page, 'gate-5');
    m = await layoutFacts(page);
    check(!m.view.focused && Math.abs(m.view.zoom - 1) < 1e-6, 'a level entered with an empty board shows the whole board', m.view);
    // a part typed into the 网表
    await page.tap('.lv-tabs .tab-net'); await sleep(200);
    await page.fill('[data-testid=netlist-input]', 'X1 A B Y NAND\n');
    await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 1, null, 3000);
    await page.tap('.lv-tabs .tab-main'); await sleep(300);
    m = await layoutFacts(page);
    check(m.view.focused && m.minPinGap >= 20, 'a part typed into the 网表 is shown in the close-up when the board comes back', m.view);
    // the player's own view is kept when the 网表 changes again
    await page.tap('button[aria-label="适配视图"]'); await sleep(100);
    const empty = await worldPt(page, 500, 560);
    await T.drag(empty, { x: empty.x - 40, y: empty.y - 10 }, { steps: 6 }); await sleep(80);
    const v1 = (await layoutFacts(page)).view;
    await page.tap('.lv-tabs .tab-net'); await sleep(200);
    await page.fill('[data-testid=netlist-input]', 'X1 A B Y NAND\nX2 A B Y NAND\n');
    await waitFor(page, () => SPICE.UI.debug.getCircuit().comps.length === 2, null, 3000);
    await page.tap('.lv-tabs .tab-main'); await sleep(300);
    const v2 = (await layoutFacts(page)).view;
    check(!v2.focused && Math.abs(v2.zoom - v1.zoom) < 1e-6 && Math.abs(v2.cx - v1.cx) < 1e-6, 'after the player panned by hand, a typed part leaves the view alone', [v1, v2]);

    section('Repair B-3 phone: a tutorial resumed on a level with parts shows the whole board');
    await dbg(page, () => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1'));
      delete s.seen['tut:mos-2'];
      s.circuits['mos-2'] = { comps: [{ id: 'M1', type: 'NMOS', x: 500, y: 300 }], wires: [] };
      localStorage.setItem('spice.save.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    await goto(page, 'mos-2', { tutorial: true });
    await waitFor(page, () => !!SPICE.UI.debug.state().tutorial);
    await sleep(300);
    const tu = await dbg(page, () => {
      const ed = SPICE.UI.debug.editor(), cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
      const inView = t => { const r = ed.getScreenRect(t); return !!r && r.x >= cv.left && r.x + r.w <= cv.right && r.y >= cv.top && r.y + r.h <= cv.bottom; };
      return { tut: SPICE.UI.debug.state().tutorial, view: ed.getView(), pin: inView('pin:M1.G'), sw: inView('input:A'), lamp: inView('output:Y') };
    });
    check(tu.tut && tu.tut.index >= 1 && Math.abs(tu.view.zoom - 1) < 1e-6 && tu.pin && tu.sw && tu.lamp, 'mos-2 tutorial resumed with a part: the whole board, both ends of the 导线 it asks for in view', tu);

    section('Repair N4 phone: a close-up panned by an edge drag does not stay zoomed in after a rotation');
    await goto(page, 'add-3');
    m = await layoutFacts(page);
    const fa = (await circuit(page)).comps.find(k => k.type === 'FA');
    const pin = center(await edRect(page, 'pin:' + fa.id + '.S'));
    await T.down(pin);
    for (let i = 1; i <= 8; i++) { await T.move({ x: pin.x + (m.canvas.right - 6 - pin.x) * i / 8, y: pin.y }); await sleep(16); }
    await waitFor(page, () => !SPICE.UI.debug.editor().getView().focused, null, 3000);
    await sleep(300);
    await T.up(); await sleep(120);
    const vp = (await layoutFacts(page)).view;
    check(!vp.focused && vp.zoom > 1.2 && vp.cx > m.view.cx + 20, 'the edge drag panned the close-up', [m.view, vp]);
    await page.setViewportSize({ width: 392, height: 840 }); await sleep(300);
    const vq = (await layoutFacts(page)).view;
    check(Math.abs(vq.scale - vp.scale) < 0.02 && Math.abs(vq.cx - vp.cx) < 1, 'a small resize in portrait keeps the panned view', [vp, vq]);
    await page.setViewportSize({ width: 844, height: 390 }); await sleep(400);
    await dbg(page, () => { const t = document.querySelector('.lv-tabs .tab-main'); if (t && t.offsetParent && t.getAttribute('aria-selected') !== 'true') t.click(); });
    await sleep(200);
    const L = await layoutFacts(page);
    check(Math.abs(L.view.zoom - 1) < 1e-6 && L.view.cx === 500 && L.frame.left >= L.canvas.left && L.frame.right <= L.canvas.right, 'turned to landscape: the whole board is back, inside the canvas', { view: L.view, frame: L.frame, canvas: L.canvas });
    check(!problems.length, 'repair phone: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'repair phone threw: ' + (e && e.stack || e)); }
  await ctx.close();

  section('Repair N6 landscape: six parts keep one column where it fits');
  for (const [w, h, want6] of [[667, 375, 1], [844, 390, 1], [740, 360, 2]]) {
    ({ ctx, page, problems } = await open(browser, w, h, { touch: true }));
    try {
      for (const id of ['gate-6', 'gate-7']) {
        await goto(page, id);
        const f = await dbg(page, () => { const p = document.querySelector('.palette'), bs = [...p.querySelectorAll('.pal-btn')]; return { n: bs.length, cols: new Set(bs.map(b => Math.round(b.getBoundingClientRect().left))).size, sh: p.scrollHeight, ch: p.clientHeight, scale: SPICE.UI.debug.editor().getView().scale }; });
        check(f.cols === (id === 'gate-6' ? want6 : 2) && f.sh <= f.ch + 1, w + '×' + h + ' ' + id + ': ' + f.n + ' parts in ' + f.cols + ' column(s), nothing to scroll', f);
        if (w === 667 && id === 'gate-6') check(f.scale >= 0.49, '667×375 gate-6: the board is as large as before (scale 0.493)', f.scale);
      }
      check(!problems.length, w + '×' + h + ': no console errors', problems);
    } catch (e) { check(false, 'repair N6 ' + w + ' threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- v1.1 f5 (round 4 re-verifier: R1, R3; INT-1)
async function f5(browser) {
  let ctx, page, problems;
  const view = p => dbg(p, () => { const v = SPICE.UI.debug.editor().getView(); return { scale: +v.scale.toFixed(3), zoom: +v.zoom.toFixed(3), focused: v.focused, cx: Math.round(v.cx) }; });
  const mainTab = p => dbg(p, () => { const t = document.querySelector('.lv-tabs .tab-main'); if (t && t.offsetParent && t.getAttribute('aria-selected') !== 'true') t.click(); });
  const turn = async (p, w, h) => { await p.setViewportSize({ width: w, height: h }); await sleep(350); await mainTab(p); await sleep(200); };

  section('f5 BR-1 phone: the close-up comes back after the phone was turned on its side and upright again');
  ({ ctx, page, problems } = await open(browser, 390, 844, { touch: true }));
  try {
    await goto(page, 'add-3');
    await page.tap('[data-testid=palette-FA]'); await sleep(250);
    const a = await view(page);
    check(a.focused && Math.abs(a.scale - 0.6) < 0.01, '390×844 add-3 with an FA placed: the close-up (scale 0.600)', a);
    await turn(page, 844, 390);
    const b = await view(page);
    check(!b.focused && Math.abs(b.zoom - 1) < 1e-6, 'turned to 844×390: the whole board', b);
    await turn(page, 390, 844);
    const c = await view(page);
    check(c.focused && Math.abs(c.scale - a.scale) < 0.01, 'BR-1: turned back to 390×844: the close-up is back (scale 0.600)', c);
    const pins = await dbg(page, () => { const ed = SPICE.UI.debug.editor(), k = SPICE.UI.debug.getCircuit().comps.find(q => q.type === 'FA'); const p = ed.getScreenRect('pin:' + k.id + '.A'), q = ed.getScreenRect('pin:' + k.id + '.B'); return Math.abs((q.y + q.h / 2) - (p.y + p.h / 2)); });
    check(pins >= 23.5, 'BR-1: the FA\'s 引脚 are 24 px apart again', pins);
    // twice more: the wish survives every round trip
    await turn(page, 844, 390); await turn(page, 390, 844);
    check((await view(page)).focused, 'BR-1: a second round trip keeps the close-up too', await view(page));
    // 「适配」 ends it for good, as before: a round trip does not bring the close-up back
    await page.tap('[aria-label="适配视图"]'); await sleep(200);
    await turn(page, 844, 390); await turn(page, 390, 844);
    const d = await view(page);
    check(!d.focused && Math.abs(d.zoom - 1) < 1e-6, 'after 「适配」 a round trip leaves the whole board', d);
    // the player's own zoom is never replaced by the close-up
    await page.tap('[data-testid=palette-HA]'); await sleep(250);
    check((await view(page)).focused, 'the next part placed zooms in again', await view(page));
    await turn(page, 844, 390);
    await dbg(page, () => SPICE.UI.debug.editor().zoomBy(1.3)); await sleep(100);
    const z = await view(page);
    await turn(page, 390, 844);
    const e = await view(page);
    check(!e.focused && Math.abs(e.zoom - z.zoom) < 0.01, 'a zoom by hand on the side keeps the player\'s view when turned upright', [z, e]);

    // a close-up panned by an edge drag (repair N4) comes back as the close-up as well
    await goto(page, 'add-2'); await goto(page, 'add-3');
    await dbg(page, () => SPICE.UI.debug.editor().fit()); await sleep(100);
    await page.tap('[data-testid=palette-FA]'); await sleep(250);
    const fa = (await circuit(page)).comps.filter(k => k.type === 'FA').pop();
    const pin = center(await edRect(page, 'pin:' + fa.id + '.S'));
    const cv = await dbg(page, () => { const r = document.querySelector('[data-testid=canvas]').getBoundingClientRect(); return { right: r.right }; });
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pt) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pt ? [{ x: Math.round(pt.x), y: Math.round(pt.y), id: 1 }] : [] });
    await touch('touchStart', pin);
    for (let i = 1; i <= 8; i++) { await touch('touchMove', { x: pin.x + (cv.right - 6 - pin.x) * i / 8, y: pin.y }); await sleep(16); }
    await waitFor(page, () => !SPICE.UI.debug.editor().getView().focused, null, 3000);
    await sleep(300);
    await touch('touchEnd'); await sleep(120);
    const pv = await view(page);
    if (check(!pv.focused && pv.zoom > 1.2, 'the edge drag panned the close-up', pv)) {
      await turn(page, 844, 390);
      check(Math.abs((await view(page)).zoom - 1) < 1e-6, 'panned close-up, turned to landscape: the whole board', await view(page));
      await turn(page, 390, 844);
      check((await view(page)).focused, 'BR-1: … and turned upright again: the close-up is back', await view(page));
    }
    check(!problems.length, 'BR-1: no console errors / warnings / network requests', problems);
  } catch (e) { check(false, 'f5 BR-1 threw: ' + (e && e.stack || e)); }
  await ctx.close();

  section('f5 BR-1: a part placed while the phone is on its side gets the close-up when it is turned upright');
  ({ ctx, page, problems } = await open(browser, 844, 390, { touch: true }));
  try {
    await goto(page, 'add-3');
    await page.tap('[data-testid=palette-FA]'); await sleep(250);
    check(!(await view(page)).focused, '844×390: placing a part keeps the whole board', await view(page));
    await turn(page, 390, 844);
    check((await view(page)).focused, 'turned to 390×844: the close-up starts', await view(page));
    check(!problems.length, 'no console errors', problems);
  } catch (e) { check(false, 'f5 BR-1 landscape threw: ' + (e && e.stack || e)); }
  await ctx.close();

  section('f5 BR-3 landscape: six parts never overflow the 零件栏 rail (heights 360–390)');
  ({ ctx, page, problems } = await open(browser, 800, 371, { touch: true }));
  try {
    for (const hh of [360, 368, 370, 371, 372, 373, 374, 375, 390]) {
      await page.setViewportSize({ width: 800, height: hh });
      for (const id of ['gate-6', 'gate-7', 'gate-8', 'add-3']) {
        await goto(page, id);
        const f = await dbg(page, () => { const p = document.querySelector('.palette'), bs = [...p.querySelectorAll('.pal-btn')], pr = p.getBoundingClientRect(); return { n: bs.length, cols: new Set(bs.map(b => Math.round(b.getBoundingClientRect().left))).size, sh: p.scrollHeight, ch: p.clientHeight, cut: bs.filter(b => b.getBoundingClientRect().bottom > pr.bottom + 0.5).length }; });
        // gate-8 (8 parts) and add-3 (11) scroll at these heights, as before; six and seven parts must fit
        if (f.n <= 7) check(f.sh <= f.ch && f.cut === 0, '800×' + hh + ' ' + id + ': ' + f.n + ' parts in ' + f.cols + ' column(s), none cut off, nothing to scroll', f);
        if (id === 'gate-6') check(f.cols === (hh >= 373 ? 1 : 2), '800×' + hh + ' gate-6: ' + (hh >= 373 ? 'one column' : 'two columns'), f);
      }
    }
    check(!problems.length, 'BR-3: no console errors', problems);
  } catch (e) { check(false, 'f5 BR-3 threw: ' + (e && e.stack || e)); }
  await ctx.close();

  section('f5 INT-1: a short, wide canvas (1024×600) keeps the whole board when parts are placed');
  ({ ctx, page, problems } = await open(browser, 1024, 600));
  try {
    await goto(page, 'add-3');
    const v0 = await view(page);
    await page.click('[data-testid=palette-FA]'); await sleep(250);
    await page.click('[data-testid=palette-HA]'); await sleep(250);
    const v1 = await view(page);
    check(!v1.focused && Math.abs(v1.zoom - 1) < 1e-6 && Math.abs(v1.scale - v0.scale) < 0.005, '1024×600 add-3: two parts placed from the 零件栏, the view does not change', [v0, v1]);
    const f = await dbg(page, () => {
      const ed = SPICE.UI.debug.editor(), lv = SPICE.LEVELS.find(l => l.id === 'add-3'), cv = document.querySelector('[data-testid=canvas]').getBoundingClientRect();
      const chip = document.querySelector('.goal-chip').getBoundingClientRect();
      const names = lv.inputs.map(n => 'input:' + n).concat(lv.outputs.map(n => 'output:' + n));
      const rs = names.map(n => [n, ed.getScreenRect(n)]);
      return { canvasH: Math.round(cv.height), chipBottom: Math.round(chip.bottom), chipH: Math.round(chip.height),
        out: rs.filter(([, r]) => r.y < cv.top || r.y + r.h > cv.bottom).map(([n]) => n),
        under: rs.filter(([, r]) => r.x < chip.right && chip.left < r.x + r.w && r.y < chip.bottom && chip.top < r.y + r.h).map(([n]) => n) };
    });
    check(f.out.length === 0 && f.under.length === 0, '1024×600 add-3: every switch and lamp is in the canvas and none is under the 目标 chip', f);
    check(!problems.length, 'INT-1: no console errors', problems);
  } catch (e) { check(false, 'f5 INT-1 threw: ' + (e && e.stack || e)); }
  await ctx.close();

  // f5 repair NP-1: INT-1's rule is for a board with panels beside it; a short upright phone keeps the close-up
  section('f5 repair NP-1: short upright phones keep the close-up (390×520, 360×500, 320×480)');
  for (const [w, hh, id, want] of [[390, 520, 'add-3', 0.5], [360, 500, 'add-3', 0.5], [320, 480, 'gate-6', 0.5]]) {
    ({ ctx, page, problems } = await open(browser, w, hh, { touch: true }));
    try {
      await goto(page, id);
      await dbg(page, (id) => SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === id).solution))), id);
      await sleep(300);
      const v = await view(page);
      check(v.focused && Math.abs(v.scale - want) < 0.01, 'NP-1: ' + w + '×' + hh + ' ' + id + ' with its solution: the close-up (scale ' + want + '), not the whole board', v);
      check(!problems.length, w + '×' + hh + ': no console errors', problems);
    } catch (e) { check(false, 'f5 NP-1 threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }

  // f5 repair NP-3: the kept wish is for a board with the player's parts on it
  section('f5 repair NP-3: an emptied board is shown whole after a rotation');
  ({ ctx, page, problems } = await open(browser, 390, 844, { touch: true }));
  try {
    await goto(page, 'add-3');
    await page.tap('[data-testid=palette-FA]'); await sleep(250);
    check((await view(page)).focused, '390×844 add-3 with an FA: the close-up', await view(page));
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] })); await sleep(200);
    await turn(page, 844, 390); await turn(page, 390, 844);
    const v = await view(page);
    check(!v.focused && Math.abs(v.zoom - 1) < 1e-6, 'NP-3: circuit cleared, turned on its side and back: the whole (empty) board', v);
    await page.tap('[data-testid=palette-FA]'); await sleep(250);
    check((await view(page)).focused, 'NP-3: the next part placed gets the close-up again', await view(page));
    check(!problems.length, 'NP-3: no console errors', problems);
  } catch (e) { check(false, 'f5 NP-3 threw: ' + (e && e.stack || e)); }
  await ctx.close();
  ({ ctx, page, problems } = await open(browser, 1440, 900));
  try {
    await goto(page, 'add-3');
    await page.click('[data-testid=palette-FA]'); await sleep(250);
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] })); await sleep(200);
    await turn(page, 390, 844);
    const v = await view(page);
    check(!v.focused && Math.abs(v.zoom - 1) < 1e-6, 'NP-3: a part placed and cleared at 1440×900, window made 390×844: the whole board', v);
    check(!problems.length, 'NP-3 desktop: no console errors', problems);
  } catch (e) { check(false, 'f5 NP-3 desktop threw: ' + (e && e.stack || e)); }
  await ctx.close();
}

const PARTS = { b1, b2, b3, b4, b5, b6, b7, rr, f5 };
(async () => {
  const browser = await chromium.launch();
  for (const k of Object.keys(PARTS)) if (!ONLY || ONLY === k) await PARTS[k](browser);
  await browser.close();
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
