#!/usr/bin/env node
// SPICE — end-to-end browser playthrough (integration).
//   node build.js && node tests/e2e.js
// Plain node script (not a node:test suite): exits non-zero when any check fails.
// Opens dist/SPICE-MVP.html?fast=1 in headless Chromium and:
//   1. title screen → manual → level select (lock state)
//   2. mos-1 with REAL mouse input (dialogue, tutorial, toggle A, drag a wire A→Y, run, result)
//   3. `next` flow into mos-2 (story + tutorial appear)
//   4. every level: each wrong circuit fails with fail-message, the reference solution passes ★≥1
//   5. gate-mode placement + wiring with the real mouse; netlist typing (two-way sync)
//   6. reload → progress, stars and saved circuits persist
//   7. touch contexts (390×844 phone, 1024×768 tablet): wire mos-1 with taps, run, pass; then play
//      the other circuit tutorials with taps and finish them by hand
//   8. layout + review regressions: run button visible/clickable at tablet, small-laptop and landscape
//      phone sizes; tutorial vs. phone tabs; ✕ badge vs. pin taps; tutorial resume; hint card; run with a
//      broken netlist; undo toasts; mute during dialogue; result card on short screens
//  10. v1.1 review fixes (fix-board): sound button after 清除进度 + 撤销, damaged saves, result card vs. the
//      HUD on short screens, no run during the level transition (--only=fixboard)
//  11. round 4 (--only=round4): result rows whose star cannot be won yet, the cue of a result card taller than
//      its screen, the end card after the ending, the level-select footer, 清除进度 only with progress, v1.1
//  12. the row of the result card holds still on every level at five widths (--only=rows, or row360 … for one width)
//   9. round 2 (playtest findings): the undo toast vs. modal cards, 撤销 keeps later edits, result rows
//      without a star, hint card vs. fail card, the truth-table cue, tutorial bubble without a target,
//      orphan last lines
// Fails on any console error, page error, swallowed UI/editor exception ("[SPICE.UI]" warning)
// or network request that is not file:/data:/blob:.
// Screenshots (deviceScaleFactor 1): shots/e2e-*.png
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html'); // SPICE_DIST: test another build
const MAIN_COUNT = 65, LAST_MAIN = 'mod-5'; // the finale follows the last modern computer task
const PAGE_URL = pathToFileURL(DIST).href + '?fast=1'; // file:///…/dist/SPICE-MVP.html?fast=1
const SHOTS = path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
// --only=desktop|touch|regressions|round2|fixboard|round4|rows|row360|row345|row350|row667|row330 runs one part (for work
// on the tests, or to run the parts side by side; the full run is the check)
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
const center = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
async function shot(page, name, opts) {
  const p = path.join(SHOTS, 'e2e-' + name + '.png');
  await page.screenshot(Object.assign({ path: p }, opts || {}));
  console.log('  shot ' + path.relative(ROOT, p));
}

// ---------------------------------------------------------------- page helpers
function watch(page, label) {
  const problems = [];
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error') problems.push(label + ' console.error: ' + t);
    else if (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t)) problems.push(label + ' ui warning: ' + t);
    else if (m.type() === 'warning' && VERBOSE) console.log('  (warning) ' + t);
  });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => {
    const u = r.url();
    if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u);
  });
  return problems;
}
const dbg = (page, fn, arg) => page.evaluate(fn, arg);
// A workshop style once stretched these icons over the surrounding panel and blocked taps.
const starsInRows = (page, selector, count) => dbg(page, ([sel, n]) => {
  const stars = [...document.querySelectorAll(sel)];
  return stars.length === n && stars.every(el => {
    const r = el.getBoundingClientRect(), row = el.parentElement.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && r.left >= row.left - 0.5 && r.right <= row.right + 0.5 &&
      r.top >= row.top - 0.5 && r.bottom <= row.bottom + 0.5;
  });
}, [selector, count]);
const state = page => dbg(page, () => SPICE.UI.debug.state());
// ed.getScreenRect(target) of the live editor (client coordinates)
const edRect = (page, target) => dbg(page, t => {
  const ed = SPICE.UI.debug.editor();
  return ed ? ed.getScreenRect(t) : null;
}, target);
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
async function skipDialogues(page, rounds) {
  for (let k = 0; k < (rounds || 6); k++) {
    await sleep(60);
    const d = await page.$('[data-testid=dialogue]');
    if (d) { await page.click('[data-testid=dialogue-skip]'); }
    else if (k > 1) break;
  }
}
async function hasWire(page, a, b) {
  return dbg(page, ([a, b]) => {
    const c = SPICE.UI.debug.getCircuit();
    const k = p => p.comp + '.' + p.pin;
    return c.wires.some(w => (k(w.a) === a && k(w.b) === b) || (k(w.a) === b && k(w.b) === a));
  }, [a, b]);
}
async function mouseDrag(page, a, b) {
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 6 });
  await page.mouse.move(b.x, b.y, { steps: 6 });
  await page.mouse.up();
}
async function litStars(page) {
  return page.$$eval('[data-testid=result-pass] .res-stars .lit', els => els.length);
}
async function failVisible(page) {
  return page.$eval('[data-testid=fail-message]', el => !el.hidden && el.offsetParent !== null && el.textContent.trim().length > 0)
    .catch(() => false);
}

// ---------------------------------------------------------------- desktop playthrough
async function desktop(browser) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const problems = watch(page, 'desktop');
  const levels = [];

  try {
    section('desktop 1440×900: title screen');
    await page.goto(PAGE_URL);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    for (const id of ['start', 'open-levels', 'open-manual', 'mute']) {
      check(await page.isVisible('[data-testid=' + id + ']'), 'title: ' + id + ' visible');
    }
    // r4 R-7: a fresh save has nothing to clear, so the red 清除进度 button is not there yet
    check(!(await page.$('[data-testid=reset-progress]')), 'title: no 清除进度 button on a fresh save');
    const meta = await dbg(page, () => ({
      levels: SPICE.LEVELS.map(l => ({
        id: l.id, mode: l.mode, inputs: l.inputs, outputs: l.outputs, palette: l.mode === 'stage' ? [] : l.palette,
        solution: l.mode === 'stage' ? SPICE.Stage.circuitOf(l.solution) : l.solution,
        wrong: l.wrong.map(w => ({ why: w.why, circuit: l.mode === 'stage' ? SPICE.Stage.circuitOf(w.work) : w.circuit })),
      })),
      main: SPICE.MAIN_LEVELS.map(l => l.id),
      fast: SPICE.UI.debug.state().fast,
      fx: SPICE.FX && SPICE.FX.status ? SPICE.FX.status() : null,
    }));
    levels.push(...meta.levels);
    // v1.2: `levels` holds the main path and the side levels (支线练习关); what goes level by level below covers all
    // of them. The progress counter covers the 65 main levels only (195 stars).
    const MAIN_N = meta.main.length;
    check(MAIN_N === MAIN_COUNT && meta.main[MAIN_N - 1] === LAST_MAIN, MAIN_COUNT + ' main levels defined, the last one ' + LAST_MAIN, [MAIN_N, meta.main[MAIN_N - 1]]);
    check(levels.filter(l => meta.main.includes(l.id)).length === MAIN_N && levels.length >= MAIN_N, 'LEVELS holds them all (and ' + (levels.length - MAIN_N) + ' side levels)');
    check(meta.fast === true, '?fast=1 picked up');
    await sleep(900); // let the title logo power on
    await shot(page, 'title');

    // manual opens and closes
    await page.click('[data-testid=open-manual]');
    check(await page.isVisible('[data-testid=manual]'), 'manual opens');
    await page.click('[data-testid=manual-close]');
    check(await waitFor(page, () => !document.querySelector('[data-testid=manual]')), 'manual closes');

    section('level select');
    await page.click('[data-testid=open-levels]');
    await page.waitForSelector('[data-testid=level-select]');
    const btns = await page.$$eval('[data-testid^=level-]', els => els.filter(e => e.tagName === 'BUTTON').map(e => ({ id: e.dataset.testid, disabled: e.disabled })));
    check(btns.length === levels.length, 'level select has one button per level (' + levels.length + ')', btns.length);
    check(btns.find(b => b.id === 'level-mos-1') && !btns.find(b => b.id === 'level-mos-1').disabled, 'mos-1 unlocked');
    check(btns.filter(b => b.disabled).length === levels.length - 1, 'the other ' + (levels.length - 1) + ' levels are locked', btns.filter(b => b.disabled).length);
    await shot(page, 'level-select');

    section('mos-1 with real mouse input');
    await page.click('[data-testid=level-mos-1]');
    await page.waitForSelector('[data-testid=level-screen]');
    await page.waitForSelector('[data-testid=dialogue]');
    const d0 = (await state(page)).dialogue;
    await page.click('[data-testid=dialogue-next]'); // finishes the typewriter or advances
    await page.click('[data-testid=dialogue-next]');
    const d1 = (await state(page)).dialogue;
    check(d0 && d1 && d1.index > d0.index, 'dialogue-next advances', { d0, d1 });
    check(d0 && d0.total >= 8, 'prologue + tier intro + level intro queued', d0);
    await sleep(500);
    await shot(page, 'dialogue');
    await page.click('[data-testid=dialogue-skip]');
    check(await waitFor(page, () => !document.querySelector('[data-testid=dialogue]')), 'dialogue-skip closes the dialogue');
    await page.waitForSelector('[data-testid=tutorial]', { timeout: 5000 });
    let st = await state(page);
    check(st.level === 'mos-1' && st.tutorial && st.tutorial.index === 0, 'mos-1 tutorial starts at step 1', st.tutorial);
    check(st.inputs.A === 0, 'input A starts at 0');
    await sleep(300);
    await shot(page, 'tutorial');

    // 1) toggle input A by clicking the switch on the canvas
    const inA = await edRect(page, 'input:A');
    check(!!inA, 'ed.getScreenRect(input:A)', inA);
    await page.mouse.click(center(inA).x, center(inA).y);
    check(await waitFor(page, () => SPICE.UI.debug.state().inputs.A === 1), 'clicking switch A toggles it to 1');
    check(await waitFor(page, () => SPICE.UI.debug.state().tutorial && SPICE.UI.debug.state().tutorial.index === 1), 'tutorial advanced after toggle');
    check((await state(page)).outputs.Y === 'Z', 'lamp Y floating before wiring', (await state(page)).outputs);
    await page.click('[data-testid=tutorial-next]');

    // 2) drag a wire from A's pin to Y's pin
    const pA = await edRect(page, 'pin:IN:A.P'), pY = await edRect(page, 'pin:OUT:Y.P');
    check(!!pA && !!pY, 'ed.getScreenRect for both pins', { pA, pY });
    await mouseDrag(page, center(pA), center(pY));
    check(await hasWire(page, 'IN:A.P', 'OUT:Y.P'), 'mouse drag created wire IN:A.P–OUT:Y.P');
    check(await waitFor(page, () => (SPICE.UI.debug.state().outputs || {}).Y === 1), 'lamp Y lights up (A=1)');
    check(await waitFor(page, () => SPICE.UI.debug.state().tutorial && SPICE.UI.debug.state().tutorial.index === 3), 'tutorial advanced after wiring');
    const nl = await page.inputValue('[data-testid=netlist-input]');
    check(/V1\s+A\s+Y\s+DC\s+0/i.test(nl), 'netlist body shows the wire as a 0 V source', nl);

    // 3) toggle again → Y follows
    await page.mouse.click(center(inA).x, center(inA).y);
    check(await waitFor(page, () => SPICE.UI.debug.state().inputs.A === 0 && SPICE.UI.debug.state().outputs.Y === 0), 'toggle A back: Y follows to 0');
    // the tutorial advances on a timer after the event; wait for it rather than racing it
    check(await waitFor(page, () => SPICE.UI.debug.state().tutorial && SPICE.UI.debug.state().tutorial.index === 4), 'tutorial advanced after the second toggle');
    // 4) netlist + truth steps, then run
    for (let k = 0; k < 3; k++) {
      const t = (await state(page)).tutorial;
      if (!t || t.until !== 'next') break;
      await page.click('[data-testid=tutorial-next]');
      await sleep(80);
    }
    st = await state(page);
    check(st.tutorial && st.tutorial.target === 'run', 'tutorial now points at run', st.tutorial);
    await page.click('[data-testid=run]');
    await page.waitForSelector('[data-testid=result-pass]', { timeout: 10000 });
    st = await state(page);
    check(st.lastResult && st.lastResult.passed && st.lastResult.stars === 3, 'mos-1 passes with ★★★', st.lastResult);
    check(await litStars(page) === 3, 'result overlay shows 3 lit stars');
    check(!st.tutorial, 'tutorial closed on pass');
    check(st.save.done['mos-1'] && st.save.done['mos-1'].stars === 3, 'mos-1 saved as done');
    await sleep(1500); // let the FX spark burst fade
    await shot(page, 'result');

    section('next → mos-2 story flow');
    await page.click('[data-testid=next]');
    await page.waitForSelector('[data-testid=dialogue]', { timeout: 5000 }); // lvl:mos-1:after
    await skipDialogues(page);
    check(await waitFor(page, () => SPICE.UI.debug.state().level === 'mos-2'), 'next opens mos-2');
    await skipDialogues(page);
    check(await waitFor(page, () => !!document.querySelector('[data-testid=tutorial]')), 'mos-2 tutorial appears');
    await page.click('[data-testid=tutorial-skip]');
    check(await waitFor(page, () => !document.querySelector('[data-testid=tutorial]')), 'tutorial-skip closes it');

    section('all levels: wrong circuits fail, reference solutions pass');
    let failShot = false;
    const starsBy = {};
    for (const L of levels) {
      if (L.id === 'mos-1') continue;
      await dbg(page, id => SPICE.UI.debug.gotoLevel(id), L.id);
      await page.waitForSelector('[data-testid=level-screen]');
      check((await state(page)).level === L.id, L.id + ': gotoLevel', (await state(page)).level);
      if (L.id === 'can-1') check(await starsInRows(page, '.an-goals .st', 2), 'each analog star group stays in its own goal row');
      for (const t of L.palette) {
        if (!(await page.$('[data-testid=palette-' + t + ']'))) check(false, L.id + ': palette-' + t + ' button exists');
      }
      // wrong circuits
      for (let w = 0; w < L.wrong.length; w++) {
        await dbg(page, c => SPICE.UI.debug.setCircuit(c), L.wrong[w].circuit);
        await page.click('[data-testid=run]');
        const shown = await waitFor(page, () => {
          const f = document.querySelector('[data-testid=fail-message]');
          return f && !f.hidden && !SPICE.UI.debug.state().running;
        });
        const s2 = await state(page);
        check(shown && await failVisible(page) && !(await page.$('[data-testid=result-pass]')) && s2.lastResult && !s2.lastResult.passed,
          L.id + ' wrong #' + (w + 1) + ' (' + L.wrong[w].why + ') shows fail-message', s2.lastResult);
        if (!failShot && L.id === 'mos-2') {
          await sleep(250);
          await shot(page, 'fail');
          failShot = true;
        }
      }
      // reference solution through the debug hook, real click on run
      await dbg(page, c => SPICE.UI.debug.setCircuit(c), L.solution);
      check(!(await failVisible(page)), L.id + ': editing hides the old fail-message');
      if (L.id === 'mos-5') { // switch-mode screenshot with live values
        await page.click('[data-testid=truth-row-1]');
        await sleep(400);
        await shot(page, 'switch-level');
      }
      if (L.id === 'gate-5') {
        await page.click('[data-testid=truth-row-2]');
        await sleep(400);
        await shot(page, 'gate-level');
        const panel = await page.$('[data-testid=netlist]');
        await panel.screenshot({ path: path.join(SHOTS, 'e2e-netlist.png') });
        console.log('  shot shots/e2e-netlist.png');
      }
      await page.click('[data-testid=run]');
      const ok = await page.waitForSelector('[data-testid=result-pass]', { timeout: 10000 }).then(() => true, () => false);
      const s3 = await state(page);
      const stars = ok ? await litStars(page) : 0;
      starsBy[L.id] = stars;
      check(ok && s3.lastResult && s3.lastResult.passed && stars >= 1 && stars === s3.lastResult.stars,
        L.id + ': reference solution passes (★' + stars + ')', s3.lastResult);
      if (L.id === 'add-3') { await sleep(1500); await shot(page, 'result-add3'); }
    }
    const not3 = Object.keys(starsBy).filter(k => starsBy[k] !== 3);
    check(not3.length === 0, 'every reference solution earns ★★★', not3);

    section('gate mode with the real mouse: gate-1 NAND as NOT');
    await dbg(page, id => SPICE.UI.debug.gotoLevel(id), 'gate-1');
    await page.click('[data-testid=clear]');
    check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'clear empties the circuit');
    await page.click('[data-testid=hint]');
    check((await state(page)).hintsShown === 0 && await page.isVisible('[data-testid=hint-card]'), 'hint button opens the card and reveals nothing');
    await page.click('[data-testid=hint-next]');
    check((await state(page)).hintsShown === 1, '看第 1 条提示 reveals hint 1');
    await page.click('[data-testid=hint]');   // close it: the card must not cover the canvas below
    await page.click('[data-testid=palette-NAND]');
    let c = await dbg(page, () => SPICE.UI.debug.getCircuit());
    check(c.comps.length === 1 && c.comps[0].type === 'NAND' && c.comps[0].id === 'X1', 'palette click places X1 NAND', c.comps);
    // select it on the canvas and delete it with the toolbar button, then place it again
    await page.mouse.click(1, 1); // deselect (click outside the canvas)
    const body = center(await edRect(page, 'comp:X1'));
    await page.mouse.click(body.x, body.y);
    await page.click('[data-testid=delete]');
    check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'click part + delete button removes it');
    await page.click('[data-testid=palette-NAND]');
    c = await dbg(page, () => SPICE.UI.debug.getCircuit());
    check(c.comps.length === 1 && c.comps[0].id === 'X1', 'placed X1 NAND again', c.comps);
    await mouseDrag(page, center(await edRect(page, 'pin:IN:A.P')), center(await edRect(page, 'pin:X1.A')));
    await mouseDrag(page, center(await edRect(page, 'pin:X1.B')), center(await edRect(page, 'pin:IN:A.P')));
    await mouseDrag(page, center(await edRect(page, 'pin:X1.Y')), center(await edRect(page, 'pin:OUT:Y.P')));
    c = await dbg(page, () => SPICE.UI.debug.getCircuit());
    check(c.wires.length === 3, 'three wires drawn by mouse', c.wires.length);
    check(await waitFor(page, () => (SPICE.UI.debug.state().outputs || {}).Y === 1), 'live sim: A=0 → Y=1');
    await page.click('[data-testid=run]');
    check(await page.waitForSelector('[data-testid=result-pass]', { timeout: 10000 }).then(() => true, () => false), 'gate-1 hand-wired circuit passes');

    section('netlist typing (two-way sync) on gate-2');
    await dbg(page, id => SPICE.UI.debug.gotoLevel(id), 'gate-2');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    const ta = '[data-testid=netlist-input]';
    await page.click(ta);
    await page.keyboard.press('Control+A');
    await page.keyboard.type('X1 A B N1 NAND\nX2 N1 Y FOO');
    check(await waitFor(page, () => /第\s*2\s*行/.test(document.querySelector('[data-testid=netlist-status]').textContent), null, 3000),
      'bad netlist line reports "第 2 行"', await page.textContent('[data-testid=netlist-status]'));
    check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'canvas untouched while the netlist has errors');
    await page.keyboard.press('Control+A');
    await page.keyboard.type('X1 A B N1 NAND\nX2 N1 Y NOT');
    check(await waitFor(page, () => /已同步/.test(document.querySelector('[data-testid=netlist-status]').textContent), null, 3000),
      'good netlist syncs to the canvas', await page.textContent('[data-testid=netlist-status]'));
    c = await dbg(page, () => SPICE.UI.debug.getCircuit());
    check(c.comps.length === 2 && c.wires.length >= 2, 'typed netlist built 2 parts + wires', c);
    await page.click('[data-testid=run]');
    check(await page.waitForSelector('[data-testid=result-pass]', { timeout: 10000 }).then(() => true, () => false), 'typed gate-2 netlist passes');

    section('reload: progress persists');
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]');
    const startTxt = await page.textContent('[data-testid=start]');
    check(/继续/.test(startTxt), 'start button says 继续游戏 after progress', startTxt);
    st = await state(page);
    const done = Object.keys(st.save.done || {});
    check(done.length === levels.length, 'save has every level done (' + levels.length + ')', done.length);
    check(done.every(id => st.save.done[id].stars >= 1), 'every saved level has ≥1 star');
    await page.click('[data-testid=open-levels]');
    await page.waitForSelector('[data-testid=level-select]');
    const locked = await page.$$eval('[data-testid^=level-]', els => els.filter(e => e.tagName === 'BUTTON' && e.disabled).length);
    check(locked === 0, 'all levels unlocked after reload', locked);
    const total = await page.textContent('.sel-head .total').catch(() => '');
    check(total.replace(/\s+/g, '').includes(MAIN_COUNT * 3 + '/' + MAIN_COUNT * 3), 'level select shows ★ ' + MAIN_COUNT * 3 + ' / ' + MAIN_COUNT * 3, total);
    await shot(page, 'level-select-done');
    await page.click('[data-testid=level-gate-5]');
    await page.waitForSelector('[data-testid=level-screen]');
    await skipDialogues(page);
    c = await dbg(page, () => SPICE.UI.debug.getCircuit());
    const ref5 = levels.find(l => l.id === 'gate-5').solution;
    check(c.comps.length === ref5.comps.length && c.wires.length === ref5.wires.length, 'gate-5 saved circuit restored after reload', { comps: c.comps.length, wires: c.wires.length });

    section('reset progress');
    await dbg(page, () => SPICE.UI.debug.showTitle());
    await page.click('[data-testid=reset-progress]');
    st = await state(page);
    check(Object.keys(st.save.done).length === 0 && st.unlocked.length === 1, 'reset-progress clears the save', { done: Object.keys(st.save.done).length, unlocked: st.unlocked });
    check(/开始/.test(await page.textContent('[data-testid=start]')), 'start button back to 开始游戏');
  } catch (e) {
    check(false, 'desktop flow threw', String(e && e.stack || e));
    await shot(page, 'desktop-crash').catch(() => {});
  }
  problems.forEach(p => check(false, p));
  check(problems.length === 0, 'desktop: no console errors / page errors / network requests');
  await ctx.close();
}

// Follow a level's tutorial with taps (two-tap wiring), then add whatever the reference solution
// still needs by hand, run, and expect a pass. Catches tutorial targets that don't resolve and
// touch hit-test problems (e.g. the ✕ badge stealing a tap meant for a pin).
async function tutorialByTouch(page, L, name) {
  const tapPt = pt => page.touchscreen.tap(pt.x, pt.y);
  // v1.1 round 4 (B-3): on a phone held upright the board shows a close-up after a part is placed, so a pin
  // can be out of view to the side. The player then presses 「适配」 (or pans); so does this helper.
  const inView = r => dbg(page, c => { const b = document.querySelector('[data-testid=canvas]').getBoundingClientRect(); return c.x >= b.left && c.x <= b.right && c.y >= b.top && c.y <= b.bottom; }, center(r));
  const tapPin = async key => {
    let r = await edRect(page, 'pin:' + key);
    if (!r) return false;
    if (!(await inView(r))) { await page.tap('button[aria-label="适配视图"]'); await sleep(140); r = await edRect(page, 'pin:' + key); }
    await tapPt(center(r)); await sleep(140);
    return true;
  };
  const wire = async (a, b) => {
    if (!(await tapPin(a)) || !(await tapPin(b))) return check(false, name + ' ' + L.id + ': pin rect for ' + a + ' / ' + b);
    return true;
  };
  // the middle of the part itself: on a board in volts the box of 'comp:R1' also holds the words beside the part
  const select = async id => {
    await tapPt(await dbg(page, id => { const c = SPICE.UI.debug.getCircuit().comps.find(x => x.id === id); return SPICE.UI.debug.editor().worldToClient(c.x, c.y); }, id));
    await sleep(140);
  };
  await dbg(page, id => SPICE.UI.debug.gotoLevel(id, { tutorial: true }), L.id);
  await page.waitForSelector('[data-testid=tutorial]', { timeout: 5000 });
  const steps = [];
  let stuck = false;
  for (let k = 0; k < 14; k++) {
    await sleep(300); // the bubble slides for 200 ms after each step
    const t = (await state(page)).tutorial;
    if (!t) break;
    if (steps.length && steps[steps.length - 1] === t.index + ':' + t.until) { stuck = true; break; }
    steps.push(t.index + ':' + t.until);
    if (t.until === 'next') await page.tap('[data-testid=tutorial-next]');
    else if (t.until.startsWith('placed:')) await page.tap('[data-testid=palette-' + t.until.slice(7) + ']');
    else if (t.until.startsWith('wire:')) { const sp = t.until.slice(5), i = sp.indexOf('-', sp.indexOf('.')); await wire(sp.slice(0, i), sp.slice(i + 1)); }
    else if (t.until === 'toggled') await tapPt(center(await edRect(page, t.target)));
    else if (t.until.startsWith('value:')) { await select(t.until.slice(6)); await page.tap('[data-testid=value-up]'); } // v1.6: another value for the part
    else if (t.until === 'scanned') await page.tap('[data-testid=scan]'); // v1.6: a tap in the middle of the scan bar
    else if (t.until === 'ran') break;
    else { check(false, name + ' ' + L.id + ': unhandled tutorial step ' + t.until); break; }
  }
  check(!stuck, name + ' ' + L.id + ': every tutorial step advanced', steps);
  // finish by hand from the reference solution (same ids as the tutorial's)
  const cur = await dbg(page, () => SPICE.UI.debug.getCircuit());
  for (const c of L.solution.comps) {
    if (!cur.comps.find(x => x.id === c.id)) { await page.tap('[data-testid=palette-' + c.type + ']'); await sleep(200); }
  }
  const after = await dbg(page, () => SPICE.UI.debug.getCircuit());
  check(L.solution.comps.every(c => after.comps.find(x => x.id === c.id && x.type === c.type)), name + ' ' + L.id + ': parts placed with the reference ids', after.comps.map(c => c.id));
  const key = w => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('|');
  const have = new Set(after.wires.map(key));
  for (const w of L.solution.wires) if (!have.has(key(w))) await wire(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin);
  for (const c of L.solution.comps.filter(x => x.value != null && L.mode === 'analog')) { // v1.6: the reference's values, step by step with − and ＋
    const now = () => dbg(page, id => SPICE.UI.debug.getCircuit().comps.find(x => x.id === id).value, c.id);
    let v = await now();
    if (v !== c.value) await select(c.id);
    for (let k = 0; k < 14 && v !== c.value; k++) { await page.tap('[data-testid=value-' + (v < c.value ? 'up' : 'down') + ']'); await sleep(60); v = await now(); }
    check(v === c.value, name + ' ' + L.id + ': − and ＋ lead ' + c.id + ' to the value of the reference', { want: c.value, got: v });
  }
  // final verification: following the tutorial must not leave a wire running through a part's body
  // (add-1: the AND used to be auto-placed on the wire from the XOR to lamp S)
  const through = await dbg(page, () => {
    const lvl = SPICE.LEVELS.find(l => l.id === SPICE.UI.debug.state().level);
    const full = SPICE.fullCircuit(lvl, SPICE.UI.debug.getCircuit());
    const at = {}; full.comps.forEach(c => { at[c.id] = c; });
    const pin = e => { const c = at[e.comp], p = SPICE.partGeom(c.type).pins[e.pin]; return [c.x + p[0], c.y + p[1]]; };
    const bad = [];
    full.wires.forEach(w => {
      const a = pin(w.a), b = pin(w.b);
      full.comps.forEach(c => {
        if (c.id === w.a.comp || c.id === w.b.comp) return;
        const r = SPICE.partGeom(c.type).box, box = [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]];
        for (let k = 0; k <= 40; k++) { // sample the straight line between the two pins
          const x = a[0] + (b[0] - a[0]) * k / 40, y = a[1] + (b[1] - a[1]) * k / 40;
          if (x > box[0] && x < box[2] && y > box[1] && y < box[3]) { bad.push(w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin + ' through ' + c.id); break; }
        }
      });
    });
    return bad;
  });
  // only where the tutorial itself places every part (add-1). On gate-6 / gate-7 the tutorial is an
  // introduction and the parts are then placed in one go, in a row: there a wire may pass a part until the
  // player moves it (known limit of auto-placement, docs/NOTES-verify.md).
  if (L.id === 'add-1') check(through.length === 0, name + ' ' + L.id + ': no wire runs through a part after the tutorial', through);
  const t = (await state(page)).tutorial;
  if (t && t.until === 'ran') check(t.target === 'run', name + ' ' + L.id + ': last step points at run');
  await page.tap('[data-testid=run]');
  const ok = await page.waitForSelector('[data-testid=result-pass]', { timeout: 8000 }).then(() => true, () => false);
  const st = await state(page);
  check(ok && st.lastResult && st.lastResult.passed && !st.tutorial, name + ' ' + L.id + ': tutorial + tap wiring passes', { last: st.lastResult, steps });
}

// ---------------------------------------------------------------- touch: mos-1 with taps
async function touch(browser, vp, name) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: vp.width < 600 });
  const page = await ctx.newPage();
  const problems = watch(page, name);
  try {
    section(name + ' ' + vp.width + '×' + vp.height + ' (touch): mos-1 with taps');
    await page.goto(PAGE_URL);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    if (name === 'phone') { await sleep(700); await shot(page, 'phone-title'); }
    await page.tap('[data-testid=start]');
    await page.waitForSelector('[data-testid=dialogue]', { timeout: 5000 });
    if (name === 'phone') { await sleep(400); await shot(page, 'phone-dialogue'); }
    await page.tap('[data-testid=dialogue-skip]');
    check(await waitFor(page, () => !document.querySelector('[data-testid=dialogue]')), name + ': dialogue skipped by tap');
    await page.waitForSelector('[data-testid=tutorial]', { timeout: 5000 });
    // tap the input switch
    const inA = await edRect(page, 'input:A');
    await page.touchscreen.tap(center(inA).x, center(inA).y);
    check(await waitFor(page, () => SPICE.UI.debug.state().inputs.A === 1), name + ': tap toggles A');
    await page.tap('[data-testid=tutorial-next]');
    // two-tap wiring: A's pin, then Y's pin
    const pA = center(await edRect(page, 'pin:IN:A.P'));
    await page.touchscreen.tap(pA.x, pA.y);
    await sleep(150);
    const pY = center(await edRect(page, 'pin:OUT:Y.P'));
    await page.touchscreen.tap(pY.x, pY.y);
    check(await hasWire(page, 'IN:A.P', 'OUT:Y.P'), name + ': two-tap wiring IN:A.P–OUT:Y.P');
    check(await waitFor(page, () => (SPICE.UI.debug.state().outputs || {}).Y === 1), name + ': lamp Y lit');
    await sleep(300);
    await shot(page, name === 'phone' ? 'phone' : 'tablet');
    // walk the rest of the tutorial by tapping 下一步 / 跳过这一步, then run
    for (let k = 0; k < 8; k++) {
      const t = (await state(page)).tutorial;
      if (!t || t.target === 'run') break;
      await page.tap('[data-testid=tutorial-next]');
      await sleep(120);
    }
    await page.tap('[data-testid=run]');
    const ok = await page.waitForSelector('[data-testid=result-pass]', { timeout: 10000 }).then(() => true, () => false);
    const st = await state(page);
    check(ok && st.lastResult && st.lastResult.passed, name + ': mos-1 passes after tap wiring', st.lastResult);
    // buttons are touch-sized (≥ 40 px tall)
    const btnH = await page.$$eval('[data-testid=result-pass] [data-testid=next], [data-testid=result-pass] [data-testid=retry]',
      els => els.map(e => Math.round(e.getBoundingClientRect().height)));
    check(btnH.length === 2 && btnH.every(h => h >= 40), name + ': result buttons ≥ 40 px tall', btnH);
    if (name === 'phone') {
      await sleep(1500); await shot(page, 'phone-result');
      // close the result and look at the other two tabs
      await page.tap('[data-testid=retry]');
      check(await waitFor(page, () => !document.querySelector('[data-testid=result-pass]')), name + ': retry closes the result');
      for (const t of ['net', 'info']) {
        await page.tap('.lv-tabs .tab-' + t); await sleep(250);
        await shot(page, 'phone-' + (t === 'net' ? 'netlist' : 'info'));
      }
      check(await page.isVisible('[data-testid=netlist-input]') === false, name + ': netlist hidden on the 任务 tab');
      await page.tap('.lv-tabs .tab-main');
    }

    // This driver uses component and pin taps. Bus and stage controls have dedicated touch suites (e2e-cpu through e2e-mod).
    section(name + ': circuit tutorials played with taps (finish by hand from the reference, run)');
    const tutLevels = await dbg(page, () => SPICE.LEVELS.filter(l => !l.bus && l.mode !== 'stage' && l.tutorial.length && l.id !== 'mos-1').map(l => ({ id: l.id, mode: l.mode, solution: l.solution })));
    for (const L of tutLevels) await tutorialByTouch(page, L, name);
  } catch (e) {
    check(false, name + ' flow threw', String(e && e.stack || e));
    await shot(page, name + '-crash').catch(() => {});
  }
  problems.forEach(p => check(false, p));
  check(problems.length === 0, name + ': no console errors / page errors / network requests');
  await ctx.close();
}

// ---------------------------------------------------------------- layout + review regressions
async function openCtx(browser, w, h, touchy, label) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touchy, isMobile: !!touchy && w < 900 });
  const page = await ctx.newPage();
  const problems = watch(page, label || (w + 'x' + h));
  await page.goto(PAGE_URL + '&unlockall=1');
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  return { ctx, page, problems };
}
const domRect = (page, sel) => dbg(page, s => {
  const e = document.querySelector(s);
  if (!e || !e.getClientRects().length) return null; // (not offsetParent: toasts are position:fixed)
  const r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}, sel);
const onTop = (page, sel, r) => dbg(page, ([s, r]) => {
  const e = document.elementFromPoint(r.x + r.w / 2, r.y + r.h / 2);
  return !!(e && e.closest(s));
}, [sel, r]);
const overlaps = (a, b) => !!(a && b) && Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y);

async function regressions(browser) {
  section('layout: 运行测试 fully visible and on top, canvas usable (tablets, small laptops, phones on their side)');
  for (const [w, h, touchy] of [[820, 1180, 1], [768, 1024, 1], [900, 700, 0], [1200, 800, 0], [844, 390, 1], [667, 375, 1]]) {
    const { ctx, page, problems } = await openCtx(browser, w, h, touchy);
    try {
      for (const id of ['mos-1', 'add-3']) {
        await dbg(page, id => SPICE.UI.debug.gotoLevel(id), id);
        await sleep(250);
        const run = await domRect(page, '[data-testid=run]'), cv = await domRect(page, '[data-testid=canvas]');
        const pm = await domRect(page, '.p-main'); // the panel clips its content (overflow:hidden)
        const inside = (r, b) => r.x >= b.x - 0.5 && r.y >= b.y - 0.5 && r.x + r.w <= b.x + b.w + 0.5 && r.y + r.h <= b.y + b.h + 0.5;
        const inView = run && pm && run.w >= 40 && run.h >= 40 && inside(run, { x: 0, y: 0, w, h }) && inside(run, pm);
        check(inView && await onTop(page, '[data-testid=run]', run), w + 'x' + h + ' ' + id + ': run button fully visible and clickable', { run, pm });
        check(cv && cv.w >= 300 && cv.h >= 200, w + 'x' + h + ' ' + id + ': canvas has room', cv);
      }
      if (h < 500) { // phones on their side: tapping the middle of switch A flips it (it used to start a wire)
        await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-1'));
        await sleep(200);
        const a = await edRect(page, 'input:A');
        await page.touchscreen.tap(center(a).x, center(a).y);
        check(await waitFor(page, () => SPICE.UI.debug.state().inputs.A === 1), w + 'x' + h + ': tap on switch A flips it');
      }
    } catch (e) { check(false, w + 'x' + h + ' layout threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('phone 390×844: tutorial keeps the tabs usable; ✕ badge never steals a pin tap');
  {
    const { ctx, page, problems } = await openCtx(browser, 390, 844, 1, 'phone2');
    try {
      await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-2', { tutorial: true }));
      await page.waitForSelector('[data-testid=tutorial]', { timeout: 5000 });
      await sleep(300);
      check(!overlaps(await domRect(page, '[data-testid=tutorial]'), await domRect(page, '.lv-tabs')), 'phone: tutorial bubble is not over the tab bar');
      await page.tap('.lv-tabs .tab-net');
      await sleep(250);
      let t = (await state(page)).tutorial;
      check(await page.isVisible('[data-testid=netlist-input]') && t && t.view === 'hidden', 'phone: 网表 tab opens during a canvas step; bubble says where the step is', t);
      check(!overlaps(await domRect(page, '[data-testid=tutorial]'), await domRect(page, '.lv-tabs')), 'phone: docked bubble leaves the tab bar free');
      await page.tap('[data-testid=tutorial-goto]');
      await sleep(250);
      t = (await state(page)).tutorial;
      check(t && t.view === 'ok' && await page.isVisible('[data-testid=canvas]'), 'phone: tutorial-goto brings the canvas back', t);
      // place M1 (selected, tutorial points at its G): taps up to 22 px off G never delete it
      await page.tap('[data-testid=palette-NMOS]');
      await sleep(300);
      const g = center(await edRect(page, 'pin:M1.G'));
      let deleted = 0;
      for (const [dx, dy] of [[12, -12], [0, -14], [-14, 0], [0, 14], [10, 10], [16, -16]]) {
        const m = await edRect(page, 'comp:M1');
        if (!m) break;
        await page.touchscreen.tap(m.x + m.w / 2, m.y + m.h / 2); // (re)select M1
        await sleep(120);
        await page.touchscreen.tap(g.x + dx, g.y + dy);
        await sleep(120);
        if (!(await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.some(c => c.id === 'M1')) deleted++;
        const bd = await edRect(page, 'board'); // a tap on empty board cancels a half-made two-tap wire
        await page.touchscreen.tap(bd.x + bd.w - 16, bd.y + bd.h - 16);
        await sleep(80);
      }
      check(deleted === 0, 'phone: taps near M1.G never delete M1', deleted);
    } catch (e) { check(false, 'phone2 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('desktop 1280×800: tutorial resumes, hints, broken netlist, toasts, mute, result card');
  {
    const { ctx, page, problems } = await openCtx(browser, 1280, 800, 0, 'desktop2');
    try {
      // tutorial resumes where the restored circuit is (M1 placed + G wired → step 3), and steps back
      await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-2'));
      await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [{ id: 'M1', type: 'NMOS', x: 500, y: 300 }], wires: [{ id: 'w1', a: { comp: 'M1', pin: 'G' }, b: { comp: 'IN:A', pin: 'P' } }] }));
      await dbg(page, () => SPICE.UI.debug.showSelect());
      await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-2', { tutorial: true }));
      await page.waitForSelector('[data-testid=tutorial]', { timeout: 5000 });
      let t = (await state(page)).tutorial;
      check(t && t.index === 2, 'mos-2 tutorial resumes at step 3 with M1 placed and G wired', t);
      await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
      check(await waitFor(page, () => (SPICE.UI.debug.state().tutorial || {}).index === 0), 'tutorial steps back to 放 NMOS when M1 is gone');
      await page.click('[data-testid=tutorial-skip]');
      // every hint revealed: no stray "null"
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-3'));
      const nh = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'gate-3').hints.length);
      await page.click('[data-testid=hint]');
      for (let i = 0; i < nh; i++) await page.click('[data-testid=hint-next]');
      const card = await page.textContent('.hint-card');
      check(!/null/.test(card), 'hint card with every hint shown has no "null"', card.slice(-30));
      // run with a broken netlist: refused, says why; 放弃网表改动 restores it
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-2'));
      await dbg(page, () => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-2').solution));
      await page.click('[data-testid=netlist-input]');
      await page.keyboard.press('Control+A');
      await page.keyboard.type('X1 A B N1 NAND\nX2 N1 Y FOO');
      await page.click('[data-testid=run]');
      await sleep(200);
      let st = await state(page);
      check(!st.result && !st.lastResult && /网表有错/.test(await page.textContent('[data-testid=fail-message]')), 'run with a broken netlist is refused with a message', st.lastResult);
      await page.click('[data-testid=fail-message] .act');
      check(!(await state(page)).netlistDirty && !/FOO/.test(await page.inputValue('[data-testid=netlist-input]')), '放弃网表改动 restores the canvas netlist');
      // delete → undo toast; the toast never covers 运行测试 and is gone after leaving the level
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-1'));
      await dbg(page, () => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-1').solution));
      const x1 = center(await edRect(page, 'comp:X1'));
      await page.mouse.click(x1.x, x1.y);
      await page.keyboard.press('Delete');
      const toastR = await domRect(page, '.toast'), runR = await domRect(page, '[data-testid=run]');
      check(toastR && !overlaps(toastR, runR) && /撤销/.test(await page.textContent('.toast')), 'delete shows an undo toast that does not cover run', { toastR, runR });
      await page.click('.toast button');
      check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 1, 'undo brings the deleted part back');
      await page.click('[data-testid=clear]');
      await dbg(page, () => SPICE.UI.debug.showSelect());
      check(!(await page.$('.toast')), 'toast does not follow the player to the level select');
      // mute is reachable during a dialogue
      await dbg(page, () => { SPICE.UI.debug.gotoLevel('mos-3', { story: true }); }); // (its promise waits for the dialogue)
      await page.waitForSelector('[data-testid=dialogue]', { timeout: 5000 });
      const mute = await domRect(page, '[data-testid=mute]');
      check(await onTop(page, '[data-testid=mute]', mute), 'mute button is clickable during a dialogue');
      await skipDialogues(page);
    } catch (e) { check(false, 'desktop2 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('result card: 下一关 visible without scrolling on short screens');
  for (const [w, h] of [[360, 640], [844, 390]]) {
    const { ctx, page, problems } = await openCtx(browser, w, h, 1);
    try {
      await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-3'));
      await dbg(page, () => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'mos-3').solution));
      await dbg(page, () => SPICE.UI.debug.run());
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 8000 });
      await sleep(700);
      const n = await domRect(page, '[data-testid=result-pass] [data-testid=next]');
      check(n && n.y >= 0 && n.y + n.h <= h && await onTop(page, '[data-testid=next]', n), w + 'x' + h + ': 下一关 on screen and tappable', n);
    } catch (e) { check(false, w + 'x' + h + ' result threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// ---------------------------------------------------------------- round 2 (playtest findings)
// a long third hint: on a phone the full hint list is taller than the room above the fail card
const LONG_HINTS = [
  '先把 A0 和 B0 送进第一只半加器 X1：它的 S 是这一位的和，C 是进位。这一位没有进位输入，所以用半加器就够了，不需要全加器。',
  '第二位要把三个数相加：A1、B1，还有低位送上来的进位。全加器 FA 正好有 A、B、CIN 三个输入；把 X1 的 C 接到 FA 的 CIN。',
  '答案：A0→X1.A，B0→X1.B，X1.S→S0；A1→X2.A，B1→X2.B，X1.C→X2.CIN，X2.S→S1，X2.COUT 接 S2。全部接好以后按「运行测试」，八行都应该通过。',
];
const circuitSummary = page => dbg(page, () => {
  const c = SPICE.UI.debug.getCircuit();
  return { comps: c.comps.map(x => x.id + ':' + x.type).sort().join(' '), wires: c.wires.length };
});
// visual lines of an element's text: [{ text }] (one entry per rendered row)
const textLines = (page, sel) => dbg(page, s => {
  const el = document.querySelector(s);
  if (!el || !el.firstChild) return null;
  const n = el.firstChild, r = document.createRange(), lines = [];
  let cur = '', y = null;
  for (let i = 0; i < n.length; i++) {
    r.setStart(n, i); r.setEnd(n, i + 1);
    const b = r.getBoundingClientRect();
    if (y !== null && Math.abs(b.top - y) > 6) { lines.push(cur); cur = ''; }
    y = b.top; cur += n.data[i];
  }
  lines.push(cur);
  return lines;
}, sel);

async function round2(browser) {
  section('round 2, phone 390×844 at normal speed: the undo toast never sits over (or acts behind) the result card');
  {
    // no ?fast: the run takes its real time, which is when the 5 s toast used to outlive it
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
    const page = await ctx.newPage();
    const problems = watch(page, 'phone-slow');
    try {
      await page.goto(pathToFileURL(DIST).href + '?unlockall=1&nostory=1');
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      await dbg(page, () => { SPICE.UI.debug.gotoLevel('gate-2'); });
      await page.waitForSelector('[data-testid=level-screen]');
      await dbg(page, () => {
        const c = JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'gate-2').solution));
        c.comps.push({ id: 'X3', type: 'NOT', x: 520, y: 480 }); // a stray part the player now removes
        SPICE.UI.debug.setCircuit(c);
      });
      await sleep(150);
      const x3 = center(await edRect(page, 'comp:X3'));
      await page.touchscreen.tap(x3.x, x3.y);
      await page.tap('[data-testid=delete]');
      const tr = await domRect(page, '.toast');
      check(tr && /已删除 X3/.test(await page.textContent('.toast')) && !!(await page.$('.toast button')), 'deleting a part by touch offers 撤销', tr);
      await page.tap('[data-testid=run]');
      check(!(await page.$('.toast')), 'the undo offer is withdrawn when the run starts');
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 10000 });
      await sleep(300);
      check(!(await page.$('.toast')), 'no toast over the result card');
      for (const id of ['next', 'retry']) {
        const r = await domRect(page, '[data-testid=' + id + ']');
        check(r && await onTop(page, '[data-testid=' + id + ']', r), 'result button ' + id + ' is the top element at its centre', r);
        // the spot where the toast's 撤销 used to be (the toast rect measured above)
        if (tr && r && overlaps(tr, r)) {
          const px = Math.max(tr.x, r.x) + 4, py = Math.max(tr.y, r.y) + 4;
          check(await dbg(page, ([s, x, y]) => { const e = document.elementFromPoint(x, y); return !!(e && e.closest(s)); }, ['[data-testid=' + id + ']', px, py]), id + ' is reachable where the toast was');
        }
      }
      await page.tap('[data-testid=retry]');
      const st = await state(page);
      const c = await circuitSummary(page);
      check(!st.result && st.simStatus === 'ok' && c.comps === 'X1:NAND X2:NOT' && c.wires === 4, '再优化一次 closes the card and the circuit is the one that passed', { c, sim: st.simStatus });
      check((st.save.circuits['gate-2'] || { comps: [] }).comps.length === 2, 'the saved circuit is the one that passed');
      // a toast is also gone when the manual opens
      await page.touchscreen.tap(x3.x, x3.y); // empty spot now: nothing selected
      await page.tap('[data-testid=clear]');
      check(!!(await page.$('.toast button')), '清空 offers 撤销');
      await page.tap('[data-testid=open-manual]');
      await page.waitForSelector('[data-testid=manual]');
      check(!(await page.$('.toast')), 'no toast over the manual');
      await page.tap('[data-testid=manual-close]');
    } catch (e) { check(false, 'phone-slow threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('round 2, desktop 1440×900: 撤销 restores exactly what was deleted and keeps later edits');
  {
    const { ctx, page, problems } = await openCtx(browser, 1440, 900, 0, 'desktop3');
    try {
      await dbg(page, () => SPICE.UI.debug.gotoLevel('add-2'));
      const sol = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'add-2').solution);
      const types = sol.comps.map(c => c.id + ':' + c.type).sort().join(' ');
      const pk = e => e.comp + '.' + e.pin;
      // 1) delete a wire (real click on it + Delete), place a part, then 撤销
      await dbg(page, c => SPICE.UI.debug.setCircuit(c), sol);
      const w = sol.wires[sol.wires.length - 1];
      const pa = center(await edRect(page, 'pin:' + pk(w.a))), pb = center(await edRect(page, 'pin:' + pk(w.b)));
      await page.mouse.click((pa.x + pb.x) / 2, (pa.y + pb.y) / 2);
      await page.keyboard.press('Delete');
      check(!(await hasWire(page, pk(w.a), pk(w.b))) && /已删除一根导线/.test((await page.textContent('.toast').catch(() => '')) || ''), 'a wire is deleted with the mouse and Delete', await circuitSummary(page));
      await page.click('[data-testid=palette-NOT]');
      check(!!(await page.$('.toast button')), 'the undo offer survives placing a part');
      await page.click('.toast button');
      let c = await circuitSummary(page);
      check(await hasWire(page, pk(w.a), pk(w.b)), '撤销 puts the deleted wire back');
      check(/:NOT/.test(c.comps) && c.wires === sol.wires.length, '撤销 keeps the part placed after the deletion', c);
      check(!(await page.$('.toast')), 'the toast is gone after 撤销');
      // 2) delete a part (its wires go with it), place a new part that reuses the id, wire it, then 撤销
      await dbg(page, c => SPICE.UI.debug.setCircuit(c), sol);
      const last = sol.comps[sol.comps.length - 1];
      const lr = await edRect(page, 'comp:' + last.id);
      await page.mouse.click(lr.x + lr.w / 2, lr.y + lr.h / 2);
      await page.keyboard.press('Delete');
      const lost = sol.wires.filter(x => x.a.comp === last.id || x.b.comp === last.id).length;
      c = await circuitSummary(page);
      check(c.wires === sol.wires.length - lost && lost > 0, 'deleting a part takes its wires', c);
      await page.click('[data-testid=palette-NOT]');
      const reused = await dbg(page, () => SPICE.UI.debug.getCircuit().comps.slice(-1)[0]);
      const na = center(await edRect(page, 'pin:' + reused.id + '.A')), ia = center(await edRect(page, 'pin:IN:A.P'));
      await mouseDrag(page, ia, na);
      check(await hasWire(page, 'IN:A.P', reused.id + '.A'), 'a wire is drawn after the deletion');
      check(!!(await page.$('.toast button')), 'the undo offer survives placing and wiring');
      await page.click('.toast button');
      c = await circuitSummary(page);
      const after = await dbg(page, () => SPICE.UI.debug.getCircuit());
      check(after.comps.length === sol.comps.length + 1 && after.comps.filter(x => x.type === last.type).length === sol.comps.filter(x => x.type === last.type).length
        && after.comps.some(x => x.id === reused.id && x.type === 'NOT'), '撤销 brings the part back next to the new one (ids stay unique)', c);
      check(new Set(after.comps.map(x => x.id)).size === after.comps.length && new Set(after.wires.map(x => x.id)).size === after.wires.length, 'no duplicate ids after 撤销', c);
      check(after.wires.length === sol.wires.length + 1 && await hasWire(page, 'IN:A.P', reused.id + '.A'), '撤销 restores the part\'s wires and keeps the new wire', c);
      const back = after.comps.find(x => x.type === last.type && !sol.comps.some(s => s.id === x.id && s.id !== last.id && s.type === x.type));
      check(back && lost === after.wires.filter(x => x.a.comp === back.id || x.b.comp === back.id).length, 'the restored wires are attached to the restored part', back);
      // 2b) final verification: the new part took the deleted part's spot (auto-placement reuses a freed
      //     spot); 撤销 must not put the old part exactly on top of it
      const spots = cc => cc.comps.map(x => x.x + ',' + x.y);
      check(new Set(spots(after)).size === after.comps.length, 'no two parts share a spot after 撤销', spots(after));
      await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
      await page.click('[data-testid=palette-NAND]');
      await page.click('[data-testid=palette-NOT]');
      const first = await dbg(page, () => SPICE.UI.debug.getCircuit().comps[0]);
      const fr = await edRect(page, 'comp:' + first.id);
      await page.mouse.click(fr.x + fr.w / 2, fr.y + fr.h / 2);
      await page.keyboard.press('Delete');
      await page.click('[data-testid=palette-NOT]');
      const mid = await dbg(page, () => SPICE.UI.debug.getCircuit());
      check(mid.comps.some(x => x.x === first.x && x.y === first.y), 'the next part takes the freed spot', spots(mid));
      await page.click('.toast button');
      const un = await dbg(page, () => SPICE.UI.debug.getCircuit());
      const gapOf = (a, b) => { // clear space between two footprints (world units)
        const g = k => dbg(page, k => { const r = SPICE.partGeom(k.type).rect; return [k.x + r[0], k.y + r[1], k.x + r[2], k.y + r[3]]; }, k);
        return Promise.all([g(a), g(b)]).then(([p, q]) => Math.max(Math.max(p[0] - q[2], q[0] - p[2]), Math.max(p[1] - q[3], q[1] - p[3])));
      };
      let minGap = Infinity;
      for (let i = 0; i < un.comps.length; i++) for (let j = i + 1; j < un.comps.length; j++) minGap = Math.min(minGap, await gapOf(un.comps[i], un.comps[j]));
      check(un.comps.length === 3 && un.comps.filter(x => x.type === 'NAND').length === 1 && minGap >= 0, '撤销 gives the restored part a free spot when its own was taken', { spots: spots(un), minGap });
      // 3) 清空, place a part, 撤销: everything is back and the new part stays
      await dbg(page, c => SPICE.UI.debug.setCircuit(c), sol);
      await page.click('[data-testid=clear]');
      await page.click('[data-testid=palette-NOT]');
      await page.click('.toast button');
      c = await circuitSummary(page);
      check(c.wires === sol.wires.length && c.comps.split(' ').length === sol.comps.length + 1, '撤销 after 清空 restores the circuit and keeps the later part', c);
      // 4) the offer is withdrawn when the netlist rewrites the circuit
      await dbg(page, c => SPICE.UI.debug.setCircuit(c), sol);
      await page.mouse.click(lr.x + lr.w / 2, lr.y + lr.h / 2);
      await page.keyboard.press('Delete');
      check(!!(await page.$('.toast button')), 'undo offered again');
      await page.click('[data-testid=netlist-input]');
      await page.keyboard.press('Control+A');
      await page.keyboard.type('X1 A B N1 N2 HA');
      check(await waitFor(page, () => !document.querySelector('.toast')), 'the undo offer is withdrawn when the netlist rewrites the circuit');
      await dbg(page, () => document.activeElement && document.activeElement.blur());

      // result rows: a row without a star never says 还能更好
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-8'));
      const res = await dbg(page, () => {
        const c = JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'gate-8').solution));
        const and = c.comps.find(x => x.type === 'AND');
        if (!and) return null;
        and.type = 'NAND';                                     // AND → NAND + NOT: same cost and delay, one part more
        c.wires.forEach(w => ['a', 'b'].forEach(e => { if (w[e].comp === and.id && w[e].pin === 'Y') w[e] = { comp: 'X9', pin: 'Y' }; }));
        c.comps.push({ id: 'X9', type: 'NOT', x: and.x + 140, y: and.y + 60 });
        c.wires.push({ id: 'w98', a: { comp: and.id, pin: 'Y' }, b: { comp: 'X9', pin: 'A' } });
        SPICE.UI.debug.setCircuit(c);
        return SPICE.UI.debug.run().then(r => ({ stars: r.stars, parts: r.metrics.parts, par: r.par.parts }));
      });
      const rowsTxt = await page.$$eval('[data-testid=result-pass] .res-tbl tbody tr', trs => trs.map(t => t.textContent));
      check(res && res.stars === 3 && res.parts > res.par, 'gate-8 with NAND+NOT for the AND: 3 stars with one part over the standard', res);
      check(rowsTxt.length === 3 && /^零件数/.test(rowsTxt[0]) && !/还能更好/.test(rowsTxt.join('|')), 'a 3-star result has no 还能更好 row (零件数 carries no star)', rowsTxt);
      await page.click('[data-testid=retry]');
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-6'));
      const g6 = await dbg(page, () => {
        SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'XOR', x: 400, y: 300 }, { id: 'X2', type: 'NOT', x: 640, y: 300 }], wires: [
          { id: 'w1', a: { comp: 'IN:A', pin: 'P' }, b: { comp: 'X1', pin: 'A' } }, { id: 'w2', a: { comp: 'IN:B', pin: 'P' }, b: { comp: 'X1', pin: 'B' } },
          { id: 'w3', a: { comp: 'X1', pin: 'Y' }, b: { comp: 'X2', pin: 'A' } }, { id: 'w4', a: { comp: 'X2', pin: 'Y' }, b: { comp: 'OUT:Y', pin: 'P' } }] });
        return SPICE.UI.debug.run().then(r => r.stars);
      });
      const g6rows = await page.$$eval('[data-testid=result-pass] .res-tbl tbody tr', trs => trs.map(t => t.textContent));
      check(g6 === 2 && /还能更好/.test(g6rows[2]) && !/还能更好/.test(g6rows[0] + g6rows[1]), 'a star row over the standard still says 还能更好 (gate-6 XOR+NOT, delay)', g6rows);
      await page.click('[data-testid=retry]');

      // clients that are not characters: no "?" portrait
      await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-2'));
      const face = await dbg(page, () => { const f = document.querySelector('.brief .face'); const art = f.querySelector('.ap-art'), im = f.querySelector('img.ap-img'); return { svg: !!f.querySelector('svg[data-portrait]'), pic: art ? art.getAttribute('data-art') : null, shown: !!im && im.complete && im.naturalWidth > 0, q: /\?/.test(f.textContent), client: SPICE.LEVELS.find(l => l.id === 'mos-2').client }; });
      // v1.2: the icon is the built-in picture art/order.webp (the drawn icon only when that picture fails)
      check((face.svg || (face.pic === 'order' && face.shown)) && !face.q, 'a client that is not a character (' + face.client + ') has an icon without "?"', face);
      await shot(page, 'r2-desktop-info');
    } catch (e) { check(false, 'desktop3 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('round 2: hint card and fail card stay readable (phone, landscape phone, desktop)');
  for (const [w, h, touchy] of [[390, 844, 1], [844, 390, 1], [1440, 900, 0]]) {
    const tag = w + 'x' + h;
    const { ctx, page, problems } = await openCtx(browser, w, h, touchy, 'cards-' + tag);
    const press = sel => (touchy ? page.tap(sel) : page.click(sel));
    try {
      await dbg(page, hints => { SPICE.LEVELS.find(l => l.id === 'add-3').hints = hints; }, LONG_HINTS);
      await dbg(page, () => SPICE.UI.debug.gotoLevel('add-3'));
      await press('[data-testid=run]');          // empty circuit: fails
      check(await failVisible(page), tag + ': the empty circuit fails');
      await press('[data-testid=hint]');
      for (let i = 0; i < LONG_HINTS.length; i++) { await press('[data-testid=hint-next]'); await sleep(60); }
      await sleep(450); // the newest hint fades in
      const m = () => dbg(page, () => {
        const q = s => document.querySelector(s), R = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, b: b.bottom }; };
        const hc = q('.hint-card'), f = q('[data-testid=fail-message]');
        const at = el => { const b = el.getBoundingClientRect(); const e = document.elementFromPoint(b.left + Math.min(30, b.width / 2), b.bottom - 5); return e && e.closest('.hint-card') ? 'hint' : e && e.closest('.fail-msg') ? 'fail' : 'other'; };
        const lis = hc.querySelectorAll('li');
        return { wrap: R(q('.canvas-wrap')), hint: R(hc), fail: f.hidden ? null : R(f), first: R(lis[0]), last: R(lis[lis.length - 1]), lastTop: at(lis[lis.length - 1]), firstTop: at(lis[0]),
          close: R(hc.querySelector('.x')), closeTop: !!(document.elementFromPoint(R(hc.querySelector('.x')).x + 20, R(hc.querySelector('.x')).y + 20) || document.body).closest('.hint-card .x'),
          // f6 G1: touches pass through the fail card (elementFromPoint never returns it), so what is on top is read
          // from the stacking order the game sets (data-front on .canvas-wrap), unless the two cards do not meet
          failTop: f.hidden ? 'none' : (R(hc).x < R(f).x + R(f).w && R(hc).x + R(hc).w > R(f).x && R(hc).y < R(f).b && R(hc).b > R(f).y) ? q('.canvas-wrap').getAttribute('data-front') : 'fail',
          scroll: [hc.scrollTop, hc.scrollHeight, hc.clientHeight] };
      });
      let c = await m();
      check(c.hint.y >= c.wrap.y - 0.5 && c.hint.b <= c.wrap.b + 0.5, tag + ': the hint card stays inside the canvas area', c);
      check(c.last.b <= c.hint.b + 0.5 && c.lastTop === 'hint', tag + ': the end of the last hint is visible, not under the fail card', c);
      check(c.closeTop && c.close.y >= c.hint.y - 0.5, tag + ': the hint card\'s close button is reachable', c.close);
      if (c.scroll[1] > c.scroll[2] + 1) {
        await dbg(page, () => { document.querySelector('.hint-card').scrollTop = 0; });
        c = await m();
        check(c.first.y >= c.hint.y && c.firstTop === 'hint', tag + ': the hint card scrolls back to the first hint', c);
      } else check(c.first.y >= c.hint.y, tag + ': every hint fits without scrolling');
      if (c.fail && overlaps(c.hint, c.fail)) {
        // no room for both: the one opened or touched last is on top. Probe a point both cards cover.
        const ix = Math.max(c.hint.x, c.fail.x) + 12, iy = Math.max(c.hint.y, c.fail.y) + 12;
        // (f6 G1: read from data-front and the z-index it gives; the fail card lets touches through)
        const topAt = () => dbg(page, () => { const hc = document.querySelector('.hint-card'), f = document.querySelector('.fail-msg'); const zh = +getComputedStyle(hc).zIndex || 0, zf = +getComputedStyle(f).zIndex || 0; return zf > zh ? 'fail' : zh > zf ? 'hint' : 'other'; });
        check(await topAt() === 'hint', tag + ': the hint card (opened last) is on top of the fail card');
        const px = c.fail.x + 30, py = c.fail.y + 14; // the fail card's left end, clear of the hint card
        if (touchy) await page.touchscreen.tap(px, py); else await page.mouse.click(px, py);
        check(await topAt() === 'fail', tag + ': touching the fail card brings it to the front');
      } else check(c.fail && c.failTop === 'fail', tag + ': the fail card is not covered by the hints', c.failTop);
      await shot(page, 'r2-cards-' + tag);
    } catch (e) { check(false, tag + ' cards threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('round 2, phone 390×844: truth-table cue, tutorial bubble without a target, last-line orphans');
  {
    const { ctx, page, problems } = await openCtx(browser, 390, 844, 1, 'phone-r2');
    try {
      // truth table: a visible line says that a row can be tapped; tapping does it
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-7'));
      await page.tap('.tab-info');
      await sleep(120);
      const tip = await domRect(page, '[data-testid=truth-tip]');
      const tbl = await domRect(page, '[data-testid=truth] .tt');
      check(tip && tip.h > 0 && tbl && tip.y >= tbl.y + tbl.h - 1 && /点/.test(await page.textContent('[data-testid=truth-tip]')), 'the truth table shows a visible "tap a row" cue', tip);
      await dbg(page, () => document.querySelector('[data-testid=truth-row-5]').scrollIntoView({ block: 'center' }));
      await page.tap('[data-testid=truth-row-5]');
      const ins = (await state(page)).inputs;
      const want = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'gate-7').tests[5].inputs);
      check(JSON.stringify(ins) === JSON.stringify(want), 'tapping a truth row sets the inputs to that row', { ins, want });
      await shot(page, 'r2-phone-truth');

      // tutorial step whose canvas target does not exist (the player skipped the step that places it)
      await dbg(page, () => {
        SPICE.LEVELS.find(l => l.id === 'mos-4').tutorial = [
          { text: '先放一只 PMOS。', target: 'palette:PMOS', until: 'placed:PMOS' },
          { text: '再放一只 NMOS。', target: 'palette:NMOS', until: 'placed:NMOS' },
          { text: '把下面这只 NMOS 的栅极 G 也接到输入 A。两只管子共用同一个输入。', target: 'comp:M2', until: 'next' }];
        SPICE.UI.debug.gotoLevel('mos-4', { tutorial: true });
      });
      await page.waitForSelector('[data-testid=tutorial]');
      await page.tap('[data-testid=palette-PMOS]');
      await waitFor(page, () => (SPICE.UI.debug.state().tutorial || {}).index === 1);
      await page.tap('[data-testid=tutorial-next]'); // 跳过这一步: M2 never gets placed
      await waitFor(page, () => (SPICE.UI.debug.state().tutorial || {}).index === 2);
      await sleep(350);
      for (const id of ['palette-NMOS', 'palette-PMOS', 'run', 'hint']) {
        const r = await domRect(page, '[data-testid=' + id + ']');
        check(r && await onTop(page, '[data-testid=' + id + ']', r), 'tutorial bubble with a missing target does not cover ' + id, r);
      }
      await page.tap('[data-testid=tutorial-skip]');

      // result card: the part description does not strand a lone "1。" on its last row
      await dbg(page, () => SPICE.UI.debug.gotoLevel('gate-3'));
      await dbg(page, () => { SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-3').solution); return SPICE.UI.debug.run(); });
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 8000 });
      const lines = await textLines(page, '[data-testid=result-pass] .res-unlock p');
      check(lines && lines.length >= 1 && (lines.length === 1 || lines[lines.length - 1].trim().length > 2), 'the unlocked part\'s description has no orphan last line', lines);
      await shot(page, 'r2-phone-result-gate-3');
    } catch (e) { check(false, 'phone-r2 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// ---------------------------------------------------------------- v1.1 review fixes (fix-board)
async function fixBoard(browser) {
  section('fix-board CR-7: 清除进度, mute, 撤销: the sound button matches the save');
  {
    const { ctx, page, problems } = await openCtx(browser, 1280, 800, 0, 'cr7');
    try {
      await dbg(page, () => localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, done: { 'mos-1': { stars: 2, metrics: {} } }, circuits: {}, seen: {}, settings: { sound: true, textSpeed: 'fast' } })));
      await page.reload();
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      const pressed = () => page.getAttribute('[data-testid=mute]', 'aria-pressed');
      check((await pressed()) !== 'true' && (await state(page)).save.settings.sound === true, 'sound starts on');
      await page.click('[data-testid=reset-progress]');
      await page.click('[data-testid=mute]');
      let st = await state(page);
      check((await pressed()) === 'true' && st.save.settings.sound === false && Object.keys(st.save.done).length === 0, 'after 清除进度 and the sound button: muted, progress gone');
      await page.click('.toast button');
      st = await state(page);
      check(st.save.done['mos-1'] && st.save.done['mos-1'].stars === 2, '撤销 brings the progress back', st.save.done);
      check(st.save.settings.textSpeed === 'fast', '撤销 keeps the text speed');
      check(((await pressed()) === 'true') === (st.save.settings.sound === false), 'after 撤销 the sound button shows what the save says', { pressed: await pressed(), sound: st.save.settings.sound });
      check(st.save.settings.sound === false, 'the mute pressed after 清除进度 is kept (the settings are not rolled back)');
      await page.reload();
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      check((await pressed()) === 'true' && (await state(page)).save.settings.sound === false, 'and the same after a reload');
    } catch (e) { check(false, 'cr7 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('fix-board ROB-4: a damaged save cannot show more than 3 stars a level, or unlock by a non-record');
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const problems = watch(page, 'rob4');
    try {
      await page.goto(PAGE_URL);   // no ?unlockall
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      await dbg(page, () => localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1,
        done: { 'mos-1': true, 'mos-2': 'yes', 'mos-3': [3], 'mos-4': { stars: 99, metrics: null }, 'gate-1': { stars: -5 }, 'gate-2': { stars: 2.9, metrics: 'x' }, 'gate-3': { stars: 'abc' }, 'gate-4': null },
        circuits: {}, seen: {} })));
      await page.reload();
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      const st = await state(page);
      const d = st.save.done;
      check(Object.keys(d).sort().join(',') === 'gate-1,gate-2,gate-3,mos-4', 'only the record objects are kept as done', Object.keys(d));
      check(d['mos-4'].stars === 3 && d['gate-1'].stars === 0 && d['gate-2'].stars === 2 && d['gate-3'].stars === 0, 'stars are whole numbers from 0 to 3', d);
      check(st.unlocked.indexOf('mos-2') < 0 && st.unlocked.indexOf('mos-3') < 0 && st.unlocked.indexOf('mos-4') < 0, 'true / a string / an array do not count as a finished level', st.unlocked);
      check(st.unlocked.indexOf('mos-5') >= 0, 'mos-4 (a record) still unlocks mos-5', st.unlocked);
      await page.click('[data-testid=open-levels]');
      await page.waitForSelector('[data-testid=level-mos-1]', { timeout: 5000 });
      const txt = await dbg(page, () => ({ total: (document.querySelector('.total') || {}).textContent, tiers: Array.from(document.querySelectorAll('.tier-stars')).map(e => e.textContent) }));
      check(txt.total === '★ 5 / ' + MAIN_COUNT * 3, 'the level select total reads ★ 5 / ' + MAIN_COUNT * 3 + ' (was ★ 99 / 48 and more)', txt);
      const over = [txt.total].concat(txt.tiers).filter(t => { const m = /★ (-?\d+) \/ (\d+)/.exec(t || ''); return !m || +m[1] > +m[2] || +m[1] < 0; });
      check(txt.tiers.length >= 3 && over.length === 0, 'no star count is above its maximum', txt);
      // the game still plays and saves over it
      await dbg(page, () => { SPICE.UI.debug.gotoLevel('mos-1'); SPICE.UI.debug.setCircuit(SPICE.LEVELS[0].solution); return SPICE.UI.debug.run(); });
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 8000 });
      check((await state(page)).save.done['mos-1'].stars === 3, 'mos-1 can be solved and saved on top of the repaired save');
    } catch (e) { check(false, 'rob4 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('fix-board phone-play-5: the result card stays clear of the HUD buttons on short screens');
  for (const [w, h, touchy] of [[844, 390, 1], [667, 375, 1], [932, 430, 1], [568, 320, 1], [1100, 480, 0], [1440, 900, 0]]) {
    const { ctx, page, problems } = await openCtx(browser, w, h, touchy, 'pp5-' + w);
    try {
      await dbg(page, () => { SPICE.UI.debug.gotoLevel('gate-1'); SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-1').solution); return SPICE.UI.debug.run(); });
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 8000 });
      await sleep(500);
      const card = await domRect(page, '.res-card');
      const hud = [];
      for (const id of ['open-manual', 'open-settings', 'mute']) hud.push({ id, r: await domRect(page, '[data-testid=' + id + ']') });
      check(card && hud.every(b => b.r), w + 'x' + h + ': the result card and the HUD buttons are on screen');
      check(hud.every(b => !overlaps(card, b.r)), w + 'x' + h + ': no HUD button sits on the result card', { card, hit: hud.filter(b => overlaps(card, b.r)) });
      check(card.x >= 0 && card.x + card.w <= w && card.w >= Math.min(400, w - 170), w + 'x' + h + ': the card keeps a useful width', card);
      if (w === 1440) check(Math.abs(card.x + card.w / 2 - w / 2) <= 1, 'desktop: the card is still centred', card);
      const n = await domRect(page, '[data-testid=result-pass] [data-testid=next]');
      check(n && n.y + n.h <= h && await onTop(page, '[data-testid=next]', n), w + 'x' + h + ': 下一关 on screen and on top', n);
      if (w === 844) await shot(page, 'fix-board-result-844x390');
    } catch (e) { check(false, 'pp5 ' + w + 'x' + h + ' threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('fix-board ROB-3: no run starts while the level transition plays');
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const problems = watch(page, 'rob3');
    try {
      await page.goto(pathToFileURL(DIST).href + '?unlockall=1&nostory=1');   // no ?fast: the transition plays
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      await dbg(page, () => { SPICE.UI.debug.gotoLevel('gate-2'); SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-2').solution); });
      await page.click('[data-testid=run]');
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 8000 });
      await page.click('[data-testid=next]');
      const active = await waitFor(page, () => SPICE.Transition.active() && SPICE.UI.debug.state().level === 'gate-3', null, 4000);
      check(active, 'the transition to gate-3 is playing');
      const r = await dbg(page, async () => {
        const res = await SPICE.UI.debug.run();
        return { res: res === null, active: SPICE.Transition.active(), st: SPICE.UI.debug.state() };
      });
      check(r.active, 'the transition was still playing when the run was asked for');
      check(r.res && !r.st.running && r.st.lastResult === null, 'doRun() does nothing during the transition', { res: r.res, running: r.st.running, last: r.st.lastResult });
      await page.keyboard.press('Control+Enter');
      await sleep(150);
      await waitFor(page, () => !SPICE.Transition.active(), null, 5000);
      await sleep(300);
      const st = await state(page);
      check(st.level === 'gate-3' && st.lastResult === null && !st.running, 'after the transition gate-3 has not been tested', { level: st.level, last: st.lastResult });
      check(!(await failVisible(page)), 'no fail panel on the untouched board');
      check(await dbg(page, () => !document.querySelector('.tt tr.fail')), 'no red truth-table row');
      // and afterwards the run works as before
      const res = await dbg(page, () => SPICE.UI.debug.run().then(r => r && { passed: r.passed }));
      check(res && res.passed === false && await failVisible(page), 'once the transition is over, 运行测试 runs again (an empty board fails)', res);
    } catch (e) { check(false, 'rob3 threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// the level with `circuit` (or its reference circuit) on the board, run to its verdict
const runWith = (page, id, circuit) => dbg(page, ([id, c]) => {
  SPICE.UI.debug.gotoLevel(id);
  const l = SPICE.LEVELS.find(level => level.id === id);
  SPICE.UI.debug.setCircuit(c || (l.mode === 'stage' ? SPICE.Stage.circuitOf(l.solution) : l.solution));
  return SPICE.UI.debug.run().then(r => ({ passed: r.passed, stars: r.stars, m: r.metrics, par: r.par }));
}, [id, circuit]);

// ---------------------------------------------------------------- round 4: result card, ending, footers
async function round4(browser) {
  const W = (i, a, b) => { const q = t => { const k = t.lastIndexOf('.'); return { comp: t.slice(0, k), pin: t.slice(k + 1) }; }; return { id: 'w' + i, a: q(a), b: q(b) }; };
  const mk = (comps, wires) => ({ comps: comps.map((c, i) => ({ id: c[0], type: c[1], x: 300 + i * 140, y: c[2] })), wires: wires.map((t, i) => W(i, ...t.split(' '))) });
  const SIZES = [[1440, 900, 0, 'desktop'], [390, 844, 1, 'phone'], [844, 390, 1, 'phone-land']];
  const press = (page, touchy, sel) => touchy ? page.tap(sel) : page.click(sel);
  const inView = (r, vp) => !!r && r.x >= -0.5 && r.y >= -0.5 && r.x + r.w <= vp[0] + 0.5 && r.y + r.h <= vp[1] + 0.5;

  section('r4 R-3: a ★★★ row never shows a green ✓ while ★★ is missed (every combination of the star rules)');
  {
    const { ctx, page, problems } = await openCtx(browser, 1440, 900, 0, 'r4-ticks');
    try {
      const A2 = await dbg(page, () => JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'add-2').solution)));
      const slow = JSON.parse(JSON.stringify(A2)); // two NOTs in the carry path: cost and delay both over
      slow.wires = slow.wires.filter(w => !(w.b.comp === 'OUT:COUT' || w.a.comp === 'OUT:COUT'));
      slow.comps.push({ id: 'N1', type: 'NOT', x: 860, y: 520 }, { id: 'N2', type: 'NOT', x: 980, y: 520 });
      slow.wires.push(W(20, 'X3.Y', 'N1.A'), W(21, 'N1.Y', 'N2.A'), W(22, 'N2.Y', 'OUT:COUT.P'));
      const xxm = mk([['X1', 'XOR', 220], ['X2', 'XOR', 240], ['X3', 'MAJ', 440]],
        ['IN:A.P X1.A', 'IN:B.P X1.B', 'X1.Y X2.A', 'IN:CIN.P X2.B', 'X2.Y OUT:S.P', 'IN:A.P X3.A', 'IN:B.P X3.B', 'IN:CIN.P X3.C', 'X3.Y OUT:COUT.P']);
      const g6 = mk([['X1', 'XOR', 300], ['N1', 'NOT', 300]], ['IN:A.P X1.A', 'IN:B.P X1.B', 'X1.Y N1.A', 'N1.Y OUT:Y.P']);
      const rp = await dbg(page, () => SPICE.LIB.R.pins.map(p => p.name));
      const P = ['M1.S VDD.P', 'M1.G IN:A.P', 'M1.D OUT:Y.P'], N = ['M2.D OUT:Y.P', 'M2.G IN:A.P', 'M2.S GND.P'], N3 = ['M3.D OUT:Y.P', 'M3.G IN:A.P', 'M3.S GND.P'];
      const RW = ['R1.' + rp[0] + ' VDD.P', 'R1.' + rp[1] + ' OUT:Y.P'];
      // [label, level, circuit, ★★ within, ★★★ within]
      const cases = [
        ['gate: ★★ within, ★★★ within', 'add-2', null, true, true],
        ['gate: ★★ within, ★★★ over (gate-6 XOR+NOT)', 'gate-6', g6, true, false],
        ['gate: ★★ over, ★★★ within (add-2 XOR, XOR, MAJ: desktop F4)', 'add-2', xxm, false, true],
        ['gate: ★★ over, ★★★ over', 'add-2', slow, false, false],
        ['switch: ★★ within, ★★★ within', 'mos-4', null, true, true],
        ['switch: ★★ within, ★★★ over (resistor pull-up)', 'mos-4', mk([['R1', 'R', 190], ['M2', 'NMOS', 410]], RW.concat(N)), true, false],
        ['switch: ★★ over, ★★★ within (a spare transistor)', 'mos-4', mk([['M1', 'PMOS', 190], ['M2', 'NMOS', 410], ['M3', 'NMOS', 410]], P.concat(N, N3)), false, true],
        ['switch: ★★ over, ★★★ over', 'mos-4', mk([['R1', 'R', 190], ['M2', 'NMOS', 410], ['M3', 'NMOS', 410]], RW.concat(N, N3)), false, false],
      ];
      for (const [label, id, circuit, two, three] of cases) {
        const res = await runWith(page, id, circuit);
        const want = !two ? 1 : !three ? 2 : 3;
        const rows = await page.$$eval('[data-testid=result-pass] .res-tbl tbody tr', trs => trs.map(t => {
          const c = t.lastElementChild, lab = t.firstElementChild.textContent;
          return { star: /★★★/.test(lab) ? 3 : /★★/.test(lab) ? 2 : 0, cls: c.className, text: c.textContent, color: getComputedStyle(c).color };
        }));
        const r2 = rows.find(r => r.star === 2), r3 = rows.find(r => r.star === 3);
        const green = rows.filter(r => r.star && /\bok\b/.test(r.cls)).length;
        check(res.passed && res.stars === want, label + ': ' + want + ' star(s)', res);
        check(await litStars(page) === want, label + ': the card lights ' + want + ' star(s)');
        check(green === want - 1, label + ': green ✓ on star rows = stars won beyond the first (' + (want - 1) + ')', rows);
        check(/\bok\b/.test(r2.cls) === two && (two || /还能更好/.test(r2.text)), label + ': the ★★ row says ' + (two ? '✓' : '还能更好'), r2);
        if (!three) check(/\bno\b/.test(r3.cls) && /还能更好/.test(r3.text), label + ': the ★★★ row says 还能更好', r3);
        else if (two) check(/\bok\b/.test(r3.cls) && r3.text === '✓', label + ': the ★★★ row has its green ✓', r3);
        else {
          const muted = await dbg(page, () => { const e = document.createElement('span'); e.className = 'muted'; document.body.appendChild(e); const c = getComputedStyle(e).color; e.remove(); return c; });
          check(/\bwait\b/.test(r3.cls) && !/\bok\b/.test(r3.cls) && /✓/.test(r3.text) && /先达成 ★★/.test(r3.text) && r3.color === muted,
            label + ': the ★★★ row shows a grey ✓ with 「先达成 ★★」', r3);
          if (id === 'add-2') { await sleep(450); await shot(page, 'r4-ticks-add2-xor-xor-maj'); }
        }
      }
      // the same row on a phone: the reason fits the card
      await page.setViewportSize({ width: 390, height: 844 });
      await runWith(page, 'add-2', xxm);
      const cell = await domRect(page, '[data-testid=result-pass] .res-tbl td.wait');
      const cardR = await domRect(page, '[data-testid=result-pass] .res-card');
      check(cell && cardR && cell.x >= cardR.x && cell.x + cell.w <= cardR.x + cardR.w + 0.5 && await dbg(page, () => { const c = document.querySelector('.res-card'); return c.scrollWidth <= c.clientWidth + 1; }),
        '390×844: the grey ✓ and its reason stay inside the card (no sideways scroll)', { cell, cardR });
      await sleep(450);
      await shot(page, 'r4-ticks-add2-phone');
    } catch (e) { check(false, 'r4 ticks threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('r4 R-4: a result card taller than its screen says what is further down (新零件、历史档案)');
  for (const [w, hh, touchy, name] of SIZES) {
    const { ctx, page, problems } = await openCtx(browser, w, hh, touchy, 'r4-more-' + name);
    try {
      await runWith(page, 'add-1');
      await sleep(450); // the card's entrance (0.35 s) is over: nothing moves under the taps below
      const geo = () => dbg(page, () => {
        const card = document.querySelector('[data-testid=result-pass] .res-card'), more = card.querySelector('[data-testid=result-more]');
        const rc = e => { if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
        return { scrolls: card.scrollHeight - card.clientHeight - card.scrollTop > 8, more: rc(more), text: more ? more.textContent : '', acts: rc(card.querySelector('.res-actions')),
          retry: rc(card.querySelector('[data-testid=retry]')), next: rc(card.querySelector('[data-testid=next]')), unlock: rc(card.querySelector('.res-unlock')), fact: rc(card.querySelector('.res-fact')), card: rc(card) };
      });
      let g = await geo();
      const seen = b => !!b && b.y >= g.card.y - 1 && b.y + b.h <= g.acts.y + 14; // above the sticky row of buttons (its top 14 px are a fade)
      check(!!g.unlock && !!g.fact, name + ': the add-1 card has 新零件入库 and 历史档案', g);
      check(g.scrolls ? !!g.more : (!g.more && seen(g.unlock) && seen(g.fact)),
        name + ': ' + (g.scrolls ? 'the card scrolls, and the cue is shown' : 'the whole card fits, and there is no cue'), g);
      if (name === 'phone-land') check(g.scrolls, 'phone-land (844×390): the add-1 card does not fit (the case of phone F4)', g);
      if (g.more) {
        // (with side levels under add-1 the cue has room for two names: 「还有：新零件、支线练习等」)
        check(/新零件/.test(g.text) && (/历史档案/.test(g.text) || /支线练习等/.test(g.text)), name + ': the cue names 新零件 and 历史档案 (or 新零件、支线练习等 when add-1 has side levels)', g.text);
        check(inView(g.more, [w, hh]) && g.more.h >= 40 && !overlaps(g.more, g.retry) && !overlaps(g.more, g.next) && await onTop(page, '[data-testid=result-more]', g.more),
          name + ': the cue is in view, on top, at least 40 px tall and clear of both buttons', g);
        check(inView(g.retry, [w, hh]) && inView(g.next, [w, hh]), name + ': 再优化一次 and 下一关 are still in view', g);
        await shot(page, 'r4-more-' + name + '-cue');
        await press(page, touchy, '[data-testid=result-more]');
        await sleep(250);
        g = await geo();
        check(g.unlock.y >= g.card.y - 1 && g.unlock.y < g.acts.y - 40, name + ': pressing the cue scrolls to the new part', g);
        await dbg(page, () => { const c = document.querySelector('.res-card'); c.scrollTop = c.scrollHeight; });
        await sleep(150);
        g = await geo();
        check(!g.more && seen(g.fact), name + ': at the end of the card the cue is gone and 历史档案 is in view', g);
        check(inView(g.retry, [w, hh]) && inView(g.next, [w, hh]), name + ': the buttons stay in view at the end', g);
        await shot(page, 'r4-more-' + name + '-end');
        await dbg(page, () => { document.querySelector('.res-card').scrollTop = 0; });
        await sleep(150);
        check(!!(await geo()).more, name + ': back at the top of the card the cue returns');
      }
    } catch (e) { check(false, 'r4 more ' + name + ' threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('r4 R-5 / R-6: the end card after the ending, and a level-select footer that follows the stars');
  for (const [w, hh, touchy, name] of SIZES) {
    const { ctx, page, problems } = await openCtx(browser, w, hh, touchy, 'r4-end-' + name);
    try {
      // every level passed with ★★★ but the last one (★ so far); every scene seen but the last level's and the ending
      await dbg(page, () => {
        const s = { version: 1, done: {}, circuits: {}, seen: { prologue: true }, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
        const L = SPICE.LEVELS, last = SPICE.MAIN_LEVELS[SPICE.MAIN_LEVELS.length - 1]; // every level passed, side levels too
        SPICE.TIERS.forEach(t => { s.seen['tier:' + t.id + ':intro'] = true; if (t.id !== last.tier) s.seen['tier:' + t.id + ':outro'] = true; });
        L.forEach(l => { s.done[l.id] = { stars: l === last ? 1 : 3, metrics: {} }; s.seen['lvl:' + l.id + ':before'] = true; if (l !== last) s.seen['lvl:' + l.id + ':after'] = true; s.seen['tut:' + l.id] = true; });
        localStorage.setItem('spice.save.v1', JSON.stringify(s));
      });
      await page.reload();
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      await press(page, touchy, '[data-testid=open-levels]');
      const total = await dbg(page, () => SPICE.MAIN_LEVELS.length * 3); // the end card and the footer count the main path
      check(!(await page.$('.ending-note')), name + ': before the ending the level list has no closing note');
      const res = await runWith(page, LAST_MAIN);
      check(res.passed && res.stars === 3, name + ': ' + LAST_MAIN + ' passes with ★★★', res);
      check(/完成/.test(await page.textContent('[data-testid=next]')), name + ': the last result card offers 完成');
      await press(page, touchy, '[data-testid=next]');
      await page.waitForSelector('[data-testid=dialogue]', { timeout: 5000 });
      check(!(await page.$('[data-testid=end-card]')), name + ': no end card while the ending is playing');
      // read the ending to its last line and press 好 / 继续 there
      for (let k = 0; k < 80 && await page.$('[data-testid=dialogue]'); k++) { await press(page, touchy, '[data-testid=dialogue-next]').catch(() => {}); await sleep(15); }
      const up = await page.waitForSelector('[data-testid=end-card]', { timeout: 3000 }).then(() => true, () => false);
      check(up, name + ': after the last line of the ending the end card shows');
      let st = await state(page);
      check(st.screen === 'select' && st.save.seen.epilogue === true, name + ': it is over the level list, with the ending marked seen', { screen: st.screen });
      const info = await dbg(page, () => {
        const el = document.querySelector('[data-testid=end-card]'), card = el.querySelector('.res-card');
        const rc = e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
        return { text: card.textContent, total: el.querySelector('[data-testid=end-total]').textContent.replace(/\s+/g, ''), card: rc(card), log: rc(el.querySelector('[data-testid=end-story-log]')), ok: rc(el.querySelector('[data-testid=end-levels]')),
          fits: card.scrollHeight <= card.clientHeight + 1 && card.scrollWidth <= card.clientWidth + 1, focus: (document.activeElement || {}).getAttribute && document.activeElement.getAttribute('data-testid'),
          role: card.getAttribute('role'), label: card.getAttribute('aria-label') };
      });
      check(/主线到此结束/.test(info.text) && info.total === total + '/' + total, name + ': it says 主线到此结束 and ★ ' + total + ' / ' + total, info);
      check(/搭出了一台计算机/.test(info.text) && /v2\.0(?!\d)/.test(info.text), name + ': the closing line and the version', info.text);
      check(inView(info.card, [w, hh]) && info.fits && inView(info.log, [w, hh]) && inView(info.ok, [w, hh]) && info.log.h >= 40 && info.ok.h >= 40 && !overlaps(info.log, info.ok),
        name + ': the card fits the screen without scrolling; 剧情回顾 and 选择关卡 are in view, 40 px or taller', info);
      check(await starsInRows(page, '[data-testid=end-total] .st', 1), name + ': the star stays in the total row');
      check(info.focus === 'end-levels' && info.role === 'dialog' && !!info.label, name + ': a dialog with the focus on 选择关卡', info);
      const hud = await domRect(page, '[data-testid=mute]');
      check(!hud || !overlaps(hud, info.card), name + ': the card is clear of the HUD buttons', { hud, card: info.card });
      await sleep(400);
      await shot(page, 'r4-end-' + name);
      // keyboard: Tab stays inside the card, Esc closes it
      const stops = [];
      for (let k = 0; k < 4; k++) { await page.keyboard.press('Tab'); stops.push(await dbg(page, () => (document.activeElement.getAttribute('data-testid') || document.activeElement.tagName))); }
      check(stops.every(t => t === 'end-levels' || t === 'end-story-log') && stops.includes('end-story-log') && stops.includes('end-levels'), name + ': Tab moves between the two buttons only', stops);
      await page.keyboard.press('Escape');
      await sleep(80);
      st = await state(page);
      check(!(await page.$('[data-testid=end-card]')) && st.screen === 'select' && !st.result, name + ': Esc closes it; the level list is underneath', { screen: st.screen, result: st.result });
      // R-6: the footer follows the stars (every level has ★★★ here)
      const note = await page.textContent('[data-testid=ending-note] span');
      check(/十二个层级走完了/.test(note), name + ': the footer keeps 「十二个层级走完了」', note);
      check(!/拿满三星/.test(note) && new RegExp('全部 ' + total + ' 颗星').test(note), name + ': at ★ ' + total + '/' + total + ' the footer congratulates, and no longer asks for three stars everywhere', note);
      // the card opens again from the footer; a click beside it closes it; 剧情回顾 opens the log
      await press(page, touchy, '[data-testid=open-end-card]');
      check(!!(await page.$('[data-testid=end-card]')), name + ': 「通关小结」 in the footer opens the end card again');
      if (touchy) await page.touchscreen.tap(4, hh - 4); else await page.mouse.click(4, hh - 4);
      await sleep(80);
      check(!(await page.$('[data-testid=end-card]')), name + ': a press beside the card closes it');
      // repair N-2: Esc closes the card wherever the focus is, and only when the card is the overlay on top
      await press(page, touchy, '[data-testid=open-end-card]');
      await press(page, touchy, '[data-testid=end-card] .end-line');   // a press on the card's text: the focus leaves the buttons
      const foc = await dbg(page, () => { const a = document.activeElement; return !!a && !!a.closest('[data-testid=end-card]'); });
      await page.keyboard.press('Escape');
      await sleep(60);
      check(!foc && !(await page.$('[data-testid=end-card]')), name + ': Esc closes the end card with the focus outside it (after a press on its text)', { focusInside: foc });
      await press(page, touchy, '[data-testid=open-end-card]');
      await dbg(page, () => document.querySelector('[data-testid=open-settings]').click());   // 设置 over the card
      const setUp = await page.waitForSelector('[data-testid=settings]', { timeout: 2000 }).then(() => true, () => false);
      await page.keyboard.press('Escape');
      await sleep(60);
      check(setUp && !(await page.$('[data-testid=settings]')) && !!(await page.$('[data-testid=end-card]')), name + ': with 设置 open over the end card, Esc closes 设置 only', { setUp });
      await page.keyboard.press('Escape');
      await sleep(60);
      check(!(await page.$('[data-testid=end-card]')) && (await state(page)).screen === 'select', name + ': the next Esc closes the end card (the focus is on a HUD button by then)');
      await page.keyboard.press('Escape');
      check((await state(page)).screen === 'select' && !(await state(page)).result, name + ': a further Esc does nothing');
      await press(page, touchy, '[data-testid=open-end-card]');
      await press(page, touchy, '[data-testid=end-story-log]');
      await sleep(80);
      check(!(await page.$('[data-testid=end-card]')) && !!(await page.$('[data-testid=story-log]')) && !!(await page.$('[data-testid="story-scene-epilogue"]')), name + ': 剧情回顾 on the card opens the story log (尾声 listed)');
      // a replay of 尾声 returns to the log, with no end card
      await press(page, touchy, '[data-testid="story-scene-epilogue"] .slog-head');
      await press(page, touchy, '[data-testid="story-replay-epilogue"]');
      await page.waitForSelector('[data-testid=dialogue]', { timeout: 3000 });
      await press(page, touchy, '[data-testid=dialogue-skip]');
      await sleep(150);
      check(!(await page.$('[data-testid=end-card]')) && await page.isVisible('[data-testid=story-log]'), name + ': after 重播 of 尾声 the log is back and no end card shows');
      await press(page, touchy, '[data-testid=story-log-close]');
      // passing the last level again: the ending has been seen, so 完成 goes straight to the list
      await runWith(page, LAST_MAIN);
      await press(page, touchy, '[data-testid=next]');
      await sleep(250);
      st = await state(page);
      check(st.screen === 'select' && !st.dialogue && !(await page.$('[data-testid=end-card]')), name + ': 完成 a second time goes to the level list (no ending, no end card)', { screen: st.screen });
      // fewer stars: the footer says how many are missing
      await dbg(page, () => { const s = JSON.parse(localStorage.getItem('spice.save.v1')); s.done['mos-2'].stars = 1; s.done['gate-1'].stars = 2; localStorage.setItem('spice.save.v1', JSON.stringify(s)); });
      await page.reload();
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      await press(page, touchy, '[data-testid=open-levels]');
      const note2 = await page.textContent('[data-testid=ending-note] span');
      check(/还差 3 颗星/.test(note2) && /拿满三星/.test(note2) && /十二个层级走完了/.test(note2), name + ': at ★ ' + (total - 3) + '/' + total + ' the footer says 3 stars are missing', note2);
      await press(page, touchy, '[data-testid=open-end-card]');
      const t2 = await dbg(page, () => ({ total: document.querySelector('[data-testid=end-total]').textContent.replace(/\s+/g, ''), text: document.querySelector('[data-testid=end-card] .res-card').textContent }));
      check(t2.total === (total - 3) + '/' + total && /还有 3 颗星没拿到/.test(t2.text), name + ': and the end card counts ★ ' + (total - 3) + ' / ' + total, t2);
      await sleep(450);
      await shot(page, 'r4-end-' + name + '-' + (total - 3));
      // leaving the screen closes the card
      await dbg(page, () => SPICE.UI.debug.showTitle());
      check(!(await page.$('[data-testid=end-card]')) && !(await state(page)).result, name + ': going to the title closes the end card');
    } catch (e) { check(false, 'r4 end ' + name + ' threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('r4 repair N-4 / N-5: small phones (320×568, 568×320, 360×640): no block cut without a cue; cue and buttons on one row');
  for (const [w, hh] of [[320, 568], [568, 320], [360, 640]]) {
    const name = w + '×' + hh;
    const { ctx, page, problems } = await openCtx(browser, w, hh, 1, 'r4-small-' + name);
    try {
      const ids = await dbg(page, () => SPICE.LEVELS.map(l => l.id));
      const bad = { cut: [], rows: [], small: [], wide: [] }; let cues = 0;
      for (const id of ids) {
        await runWith(page, id);
        await sleep(420); // the card's entrance (0.35 s) is over
        const m = await dbg(page, () => {
          const c = document.querySelector('[data-testid=result-pass] .res-card'), a = c.querySelector('.res-actions'), cue = c.querySelector('[data-testid=result-more]');
          const btns = [].filter.call(a.querySelectorAll('button'), x => !x.hidden).map(x => x.getBoundingClientRect());
          const blocks = c.querySelectorAll('.res-block'), last = blocks[blocks.length - 1];
          const retry = c.querySelector('[data-testid=retry]').getBoundingClientRect();
          return { cue: !!cue && !cue.hidden, rows: new Set(btns.map(r => Math.round(r.top + r.height / 2))).size,
            cut: last ? Math.round(last.getBoundingClientRect().bottom - retry.top) : -99, left: c.scrollHeight - c.clientHeight - c.scrollTop,
            minH: Math.min.apply(null, btns.map(r => r.height)), sx: c.scrollWidth - c.clientWidth, out: btns.some(r => r.right > innerWidth + 0.5 || r.left < -0.5) };
        });
        if (m.cue) cues++;
        if (!m.cue && m.cut > 0) bad.cut.push([id, m]);
        if (m.rows > 1) bad.rows.push([id, m]);
        if (m.minH < 39.9) bad.small.push([id, m]);
        if (m.sx > 0 || m.out) bad.wide.push([id, m]);
      }
      check(!bad.cut.length, name + ': on no level is the last block under the buttons without a cue (' + cues + ' of ' + ids.length + ' cards show the cue)', bad.cut);
      check(!bad.rows.length, name + ': the cue and both buttons share one row on every level', bad.rows);
      check(!bad.small.length && !bad.wide.length, name + ': every button of the row is at least 40 px tall and inside the card', { small: bad.small, wide: bad.wide });
      // the cue's press leads to the end of the card, however many presses that takes (at most 3)
      await runWith(page, 'add-1');
      await sleep(450);
      const had = await page.isVisible('[data-testid=result-more]');
      let n = 0;
      while (n < 3 && await page.isVisible('[data-testid=result-more]')) { await page.tap('[data-testid=result-more]'); await sleep(120); n++; }
      const end = await dbg(page, () => { const c = document.querySelector('[data-testid=result-pass] .res-card'); return { left: c.scrollHeight - c.clientHeight - c.scrollTop, cue: !c.querySelector('[data-testid=result-more]').hidden }; });
      check((had ? n >= 1 : n === 0) && !end.cue && end.left <= 8, name + ': add-1: ' + (had ? 'pressing the cue (' + n + '×) ends at the end of the card, where the cue is gone' : 'the card fits, and there is no cue'), end);
      if (w !== 360) check(had, name + ': the add-1 card does not fit, so the cue shows');
      if (had && w === 320) { await dbg(page, () => { document.querySelector('.res-card').scrollTop = 0; }); await sleep(120); await shot(page, 'r4-small-320x568-add1-cue'); }
    } catch (e) { check(false, 'r4 small ' + name + ' threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('r4 repair N-6: the end card counts the passed levels (?unlockall=1 with one level passed)');
  {
    const { ctx, page, problems } = await openCtx(browser, 390, 844, 1, 'r4-end-unlockall');
    try {
      await dbg(page, () => { const s = JSON.parse(localStorage.getItem('spice.save.v1') || '{}'); s.settings = Object.assign({}, s.settings, { sound: false, textSpeed: 'instant' }); localStorage.setItem('spice.save.v1', JSON.stringify(s)); });
      await page.reload();
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      const res = await runWith(page, LAST_MAIN);
      await page.tap('[data-testid=next]');
      await page.waitForSelector('[data-testid=dialogue]', { timeout: 5000 });
      for (let k = 0; k < 120 && !(await page.$('[data-testid=end-card]')); k++) { await page.tap('[data-testid=dialogue-next]', { timeout: 500 }).catch(() => {}); await sleep(15); }
      const up = await page.waitForSelector('[data-testid=end-card]', { timeout: 3000 }).then(() => true, () => false);
      const t = up ? await dbg(page, () => ({ total: document.querySelector('[data-testid=end-total]').textContent.replace(/\s+/g, ''), line: document.querySelector('[data-testid=end-card] .end-line').textContent, n: SPICE.MAIN_LEVELS.length })) : {};
      check(up && res.passed && t.total === res.stars + '/' + t.n * 3, 'unlockall, only ' + LAST_MAIN + ' passed: the end card shows ★ ' + res.stars + ' / ' + (t.n * 3), t);
      check(up && !/全部通过/.test(t.line) && new RegExp('已通过 1 / ' + t.n + ' 关').test(t.line), 'and says 「已通过 1 / ' + t.n + ' 关」, not 「全部通过」', t.line);
      const fit = up ? await dbg(page, () => { const c = document.querySelector('[data-testid=end-card] .res-card'); return c.scrollHeight <= c.clientHeight + 1 && c.scrollWidth <= c.clientWidth + 1; }) : false;
      check(fit, 'the longer line still fits the card at 390×844 without scrolling');
    } catch (e) { check(false, 'r4 end unlockall threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }

  section('r4 R-7 / R-8: 清除进度 only with progress; the version on the title screen');
  {
    const { ctx, page, problems } = await openCtx(browser, 390, 844, 1, 'r4-title');
    try {
      check(!(await page.$('[data-testid=reset-progress]')), 'a fresh title has no 清除进度 button');
      check(/开始游戏/.test(await page.textContent('[data-testid=start]')), 'and offers 开始游戏');
      const foot = await page.textContent('[data-testid=title-foot]');
      check(/v2\.0(?!\d)/.test(foot) && /试玩版/.test(foot) && /从晶体管到\s*现代计算机/.test(foot) && foot.includes('主线 ' + MAIN_COUNT + ' 关'), 'the title footer says v2.0, names the tiers that have levels and counts the main levels', foot);
      check(await dbg(page, () => SPICE.UI.version) === '2.0.0', "SPICE.UI.version is '2.0.0'");
      const fr = await domRect(page, '[data-testid=title-foot]');
      check(fr && fr.x >= 0 && fr.x + fr.w <= 390.5 && fr.y + fr.h <= await dbg(page, () => Math.max(window.innerHeight, document.documentElement.scrollHeight)), 'the footer stays inside the page at 390×844', fr);
      await shot(page, 'r4-title-fresh');
      // a board saved on an open level counts as progress (nothing passed, nothing seen)
      await dbg(page, () => { SPICE.UI.debug.gotoLevel('mos-2'); SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'mos-2').solution); });
      await sleep(700);
      await dbg(page, () => SPICE.UI.debug.showTitle());
      let st = await state(page);
      check(Object.keys(st.save.done).length === 0 && !!st.save.circuits['mos-2'] && await page.isVisible('[data-testid=reset-progress]'), 'with only a saved board the button is there', { circuits: Object.keys(st.save.circuits) });
      await runWith(page, 'mos-1');
      await dbg(page, () => SPICE.UI.debug.showTitle());
      check(await page.isVisible('[data-testid=reset-progress]'), 'after a passed level the button is there');
      await shot(page, 'r4-title-progress');
      await page.tap('[data-testid=reset-progress]');
      st = await state(page);
      check(Object.keys(st.save.done).length === 0 && Object.keys(st.save.circuits).length === 0, '清除进度 clears the save');
      check(!(await page.$('[data-testid=reset-progress]')), 'and the button is gone again');
      check(/撤销/.test(await page.textContent('.toast')), 'the 撤销 toast is offered');
      await page.tap('.toast button');
      st = await state(page);
      check(!!st.save.done['mos-1'] && await page.isVisible('[data-testid=reset-progress]'), '撤销 brings the progress and the button back', Object.keys(st.save.done));
    } catch (e) { check(false, 'r4 title threw', String(e && e.stack || e)); }
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// ---------------------------------------------------------------- the row of the result card
// f5 RV-1 / RV-2 / N-5 / RV-3: the row of the result card (cue, 再优化一次, 下一关) is laid out from the card's own
// width; the cue is decided after it and can never make the row shorter. Before, on a 360 px phone a cue that
// showed put the buttons on one row, the card fitted again, the cue hid, the buttons wrapped, and so on, every frame.
// Every level at every size, 30 frames each: thousands of frames. --only=rows runs the five widths, --only=row360 (345,
// 350, 667, 330) one of them, so that they can run side by side.
const ROW_SIZES = [[360, 1, [740, 760, 780, 800], 'RV-1'], [345, 1, [600, 660], 'RV-2'], [350, 1, [600, 640], 'RV-2'], [667, 1, [375], 'N-5'], [330, 0, [500], 'RV-3']];
async function resultRows(browser, sizes) {
  section('f5 RV-1 / RV-2 / N-5 / RV-3: the result card holds still: the cue never changes the row it sits in');
  {
    // over 30 frames: the cue's state, the row's height and the card's classes; then the row as it is
    const watchRow = (page, frames) => dbg(page, frames => new Promise(done => {
      const c = document.querySelector('[data-testid=result-pass] .res-card'), a = c.querySelector('.res-actions'), cue = c.querySelector('[data-testid=result-more]');
      // (a card with no block under the table has no cue at all: a side level without a fact, v1.2)
      let n = 0, flips = 0, last = cue ? cue.hidden : true; const hs = new Set(), cls = new Set();
      const tick = () => {
        if (cue && cue.hidden !== last) { flips++; last = cue.hidden; }
        hs.add(Math.round(a.getBoundingClientRect().height)); cls.add(c.className);
        if (++n < frames) return requestAnimationFrame(tick);
        const btns = [].filter.call(a.querySelectorAll('button'), x => !x.hidden).map(x => { const r = x.getBoundingClientRect(); return { id: x.dataset.testid, x: r.left, y: r.top, w: r.width, h: r.height, clip: x.scrollWidth - x.clientWidth }; });
        const blocks = c.querySelectorAll('.res-block'), lastB = blocks[blocks.length - 1], retry = c.querySelector('[data-testid=retry]').getBoundingClientRect();
        done({ flips, rowH: [...hs], classes: cls.size, cue: !!cue && !cue.hidden, left: Math.round(c.scrollHeight - c.clientHeight - c.scrollTop), cut: lastB ? Math.round(lastB.getBoundingClientRect().bottom - retry.top) : -99,
          rows: new Set(btns.map(r => Math.round(r.y + r.h / 2))).size, btns, cardW: c.offsetWidth, sx: c.scrollWidth - c.clientWidth });
      };
      requestAnimationFrame(tick);
    }), frames || 30);
    // the property itself: with the cue forced on, the row is at least as tall as with the cue forced off
    const rowWithAndWithout = page => dbg(page, () => {
      const c = document.querySelector('[data-testid=result-pass] .res-card'), a = c.querySelector('.res-actions'), cue = c.querySelector('[data-testid=result-more]');
      if (!cue) return { on: 0, off: 0, sOn: 0, sOff: 0 };
      const was = cue.hidden, cls = c.classList.contains('has-more');
      cue.hidden = false; c.classList.add('has-more'); const on = a.getBoundingClientRect().height, sOn = c.scrollHeight;
      cue.hidden = true; c.classList.remove('has-more'); const off = a.getBoundingClientRect().height, sOff = c.scrollHeight;
      cue.hidden = was; c.classList.toggle('has-more', cls);
      return { on, off, sOn, sOff };
    });
    const settle = page => dbg(page, () => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 40)))));
    for (const [w, touchy, hs, what] of sizes) {
      const { ctx, page, problems } = await openCtx(browser, w, hs[0], touchy, 'f5-row-' + w);
      try {
        const ids = await dbg(page, () => SPICE.LEVELS.map(l => l.id));
        const bad = { flip: [], cue: [], rows: [], shrink: [], end: [], btn: [], wide: [] }; let n = 0, cues = 0;
        for (const id of ids) {
          await page.setViewportSize({ width: w, height: hs[0] });
          await runWith(page, id);
          for (const hh of hs) {
            await page.setViewportSize({ width: w, height: hh });
            await dbg(page, () => { document.querySelector('[data-testid=result-pass] .res-card').scrollTop = 0; });
            await settle(page);
            const tag = id + ' ' + w + '×' + hh; n++;
            const m = await watchRow(page);
            if (m.cue) cues++;
            if (m.flips || m.rowH.length !== 1 || m.classes !== 1) bad.flip.push([tag, m]);
            if (m.cue !== (m.left > 8) || (!m.cue && m.cut > 3)) bad.cue.push([tag, m]);
            if (m.cardW >= 280 && m.rows !== 1) bad.rows.push([tag, m]);
            const two = m.btns.filter(b => b.id !== 'result-more');
            if (two.length !== 2 || two.some(b => b.w < 44 || b.h < 40 || b.clip > 0 || b.x < -0.5 || b.x + b.w > w + 0.5 || b.y + b.h > hh + 0.5) || m.btns.some((b, i) => m.btns.some((o, j) => j > i && overlaps(b, o)))) bad.btn.push([tag, m]);
            if (m.sx > 0) bad.wide.push([tag, m]);
            const r = await rowWithAndWithout(page);
            if (r.on < r.off - 0.5 || r.sOn < r.sOff) bad.shrink.push([tag, r]);
            if (m.cue) { // RV-2: the cue's presses end at the end of the card, with nothing cut and nothing moving
              // (a cue that never holds still cannot be pressed: 2 s, not Playwright's 30. On a busy machine the card can
              // still be sliding to its end when the next press starts; the cue is then gone, which is no miss)
              let k = 0, stuck = false;
              while (k < 4 && !stuck && await page.isVisible('[data-testid=result-more]')) {
                await (touchy ? page.tap('[data-testid=result-more]', { timeout: 2000 }) : page.click('[data-testid=result-more]', { timeout: 2000 })).catch(async () => { stuck = await page.isVisible('[data-testid=result-more]'); });
                await sleep(60); k++;
              }
              await settle(page);
              const e = await watchRow(page, 12);
              if (stuck || e.cue || e.left > 8 || e.cut > 3 || e.flips || e.rowH.length !== 1 || e.rowH[0] > m.rowH[0]) bad.end.push([tag, k, stuck ? 'the cue could not be pressed' : '', e]);
            }
          }
        }
        const at = w + ' px wide, ' + hs.join(' / ') + ' px tall' + (touchy ? '' : ', no touch') + ' (' + n + ' cards, ' + cues + ' with the cue)';
        check(!bad.flip.length, what + ' ' + at + ': over 30 frames the cue does not show and hide and the row keeps its height', bad.flip.slice(0, 3));
        check(!bad.shrink.length, what + ' ' + at + ': the row is never shorter with the cue than without it', bad.shrink.slice(0, 3));
        check(!bad.cue.length, what + ' ' + at + ': the cue shows exactly when part of the card is cut', bad.cue.slice(0, 3));
        check(!bad.end.length, what + ' ' + at + ': pressing the cue ends at the end of the card: no cue, nothing cut, the row no taller', bad.end.slice(0, 3));
        check(!bad.rows.length, what + ' ' + at + ': the cue and both buttons share one row' + (w === 330 ? ' (or wrap, when the card is under 280 px wide)' : ''), bad.rows.slice(0, 3));
        check(!bad.btn.length && !bad.wide.length, what + ' ' + at + ': both buttons are at least 44 px wide and 40 px tall, their labels whole, nothing overlaps, no sideways scroll', { btn: bad.btn.slice(0, 3), wide: bad.wide.slice(0, 3) });
        if (w === 667) check(cues >= 14, 'N-5 667×375 (a small phone on its side): the cards do not fit, so the cue shows (' + cues + ' of ' + n + ')');
        if (w === 330) {
          const g = await dbg(page, () => { const c = document.querySelector('[data-testid=result-pass] .res-card'); return { w: c.offsetWidth, tiny: c.classList.contains('is-tiny') }; });
          check(g.w < 280 && g.tiny, 'RV-3 330×500 without touch: the card is under 280 px wide, so its buttons wrap', g);
          await dbg(page, () => { document.querySelector('.res-card').scrollTop = 0; }); await sleep(120); await shot(page, 'f5-row-330x500-mouse');
        }
        if (w === 667) { await dbg(page, () => { document.querySelector('.res-card').scrollTop = 0; }); await sleep(120); await shot(page, 'f5-row-667x375'); }
        if (w === 360) { // RV-1: Playwright could not tap 下一关 (it never held still)
          await page.setViewportSize({ width: 360, height: 740 });
          await runWith(page, 'gate-1');
          await settle(page);
          await shot(page, 'f5-row-360x740-gate1');
          const tapped = await page.tap('[data-testid=next]', { timeout: 3000 }).then(() => true, () => false);
          await sleep(150);
          check(tapped && !(await page.$('[data-testid=result-pass]')), 'RV-1 360×740 gate-1: 下一关 takes a tap and the card closes');
        }
      } catch (e) { check(false, 'f5 row ' + w + ' threw', String(e && e.stack || e)); }
      problems.forEach(p => check(false, p));
      await ctx.close();
    }
  }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run `node build.js` first'); process.exit(2); }
  const PARTS = ['desktop', 'touch', 'regressions', 'round2', 'fixboard', 'round4', 'rows'].concat(ROW_SIZES.map(z => 'row' + z[0]));
  if (ONLY && !PARTS.includes(ONLY)) { console.error('unknown part --only=' + ONLY + ' (one of ' + PARTS.join(', ') + ')'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const t0 = Date.now();
  const browser = await chromium.launch();
  try {
    const want = n => !ONLY || ONLY === n;
    const rows = ROW_SIZES.filter(z => want('rows') || want('row' + z[0]));
    if (want('desktop')) await desktop(browser);
    if (want('touch')) await touch(browser, { width: 390, height: 844 }, 'phone');
    if (want('touch')) await touch(browser, { width: 1024, height: 768 }, 'tablet');
    if (want('regressions')) await regressions(browser);
    if (want('round2')) await round2(browser);
    if (want('fixboard')) await fixBoard(browser);
    if (want('round4')) await round4(browser);
    if (rows.length) await resultRows(browser, rows);
  } finally {
    await browser.close();
  }
  console.log('\n' + (failed ? 'FAILED' : 'PASSED') + ': ' + passed + ' checks passed, ' + failed + ' failed (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
