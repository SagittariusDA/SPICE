#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the v1.5 board work (docs/DESIGN-v15-seq.md §3.6, item E5).
//   node tests/e2e-v15-board.js [--shots=<folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. It builds its own page
// (dist/SPICE-v15-board.html, tests/fixtures/v15-seq.js): the game with its seven sequence levels, and one test level
// whose 零件栏 holds the seven parts with memory.
//   o  the levels before tier 5: switches are toggles, no 「重新上电」, Space on the board does nothing
//   k  the clock button on a DFF (seq-4) and a REG4 (seq-5) reference: press = 1, release = 0, the value is stored
//      and survives a moved part, a moved wire and a new part; 「重新上电」 → ?; Space / Enter; the tooltip
//   t  「重新上电」 in the toolbar: 390×844, 844×390, 667×375, 1440×900
//   b  seq-3 built by hand (零件栏 + wires by pointer) and played through its steps on the live board
//   l  the seven references on the live board: every step of the level by switch and button, then 运行测试
//   f  a wrong circuit: after 运行测试 the board is in the failing step; seqShowStep / seqShowState
//   p  the seven new parts in the 零件栏: icon inside its box, the card with NAND 当量 and 延迟
// 390×844 (touch) and 1440×900 (mouse).
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const FIXT = require('./fixtures/v15-seq.js');
const CHIPS = ['SR', 'DLATCH', 'DFF', 'REG4', 'CNT4', 'RAM2', 'ACC'];
const FIX = FIXT.build({
  out: path.join(path.dirname(FIXT.OUT), 'SPICE-v15-board.html'),
  extra: (levels) => {
    const lv = levels.find(l => l.id === 'seq-7');
    return [Object.assign(lv, { id: 'seqt-parts', title: '零件', palette: CHIPS.slice(), unlocks: null })];
  },
});
const LEVELS = FIXT.gameLevels();
const IDS = FIXT.IDS;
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
const dbg = (page, fn, arg) => page.evaluate(fn, arg);
const PHONE = { w: 390, h: 844, touch: true }, DESK = { w: 1440, h: 900 };
const SIZES = [[DESK, 'desktop'], [PHONE, 'phone']];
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
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await sleep(300);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
const state = page => dbg(page, () => { const s = SPICE.UI.debug.state(); return { inputs: s.inputs, outputs: s.outputs, running: s.running, result: s.result, last: s.lastResult }; });
const setCircuit = (page, c) => dbg(page, c => SPICE.UI.debug.setCircuit(c), JSON.parse(JSON.stringify(c)));
const fit = page => dbg(page, () => { SPICE.UI.debug.editor().fit(); });
const centre = async (page, target) => {
  const r = await dbg(page, t => SPICE.UI.debug.editor().getScreenRect(t), target);
  if (!r) throw new Error('no rect for ' + target);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 };
};
const chipText = page => dbg(page, () => (document.querySelector('.live-chip') || {}).textContent || '');
const outsOf = (st, names) => names.map(n => String(st.outputs[n])).join('');
// one pointer, by finger (CDP touch → pointer events of type 'touch') or by mouse
async function pointer(page, touch) {
  if (touch) {
    const cdp = await page.context().newCDPSession(page);
    const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: 0 })) });
    // a second finger while the first one holds (a clock button): both points are named in every event
    const pts = (h, q) => [{ x: Math.round(h.x), y: Math.round(h.y), id: 0 }].concat(q ? [{ x: Math.round(q.x), y: Math.round(q.y), id: 1 }] : []);
    const raw = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });
    let hold = null;
    return {
      touch: true,
      async down(p) { await send('touchStart', [p]); hold = p; },
      async move(p) { await send('touchMove', [p]); hold = p; },
      async up() { await send('touchEnd', []); hold = null; },
      async tap(p) {
        if (hold) { await raw('touchStart', pts(hold, p)); await sleep(30); await raw('touchEnd', [{ x: Math.round(p.x), y: Math.round(p.y), id: 1 }]); return; }   // touchEnd names the finger that leaves
        await send('touchStart', [p]); await sleep(30); await send('touchEnd', []);
      },
      async drag(a, b) {
        await send('touchStart', [a]);
        for (let i = 1; i <= 8; i++) { await send('touchMove', [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }]); await sleep(16); }
        await sleep(30);
        await send('touchEnd', []);
      },
    };
  }
  return {
    touch: false,
    async down(p) { await page.mouse.move(p.x, p.y); await page.mouse.down(); },
    async move(p) { await page.mouse.move(p.x, p.y, { steps: 4 }); },
    async up() { await page.mouse.up(); },
    async tap(p) { await page.mouse.click(p.x, p.y); },
    // one mouse cannot hold the button and flip a switch: the clock is held with Space, the mouse clicks
    keys: true,
    async drag(a, b) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 8 }); await sleep(30); await page.mouse.up(); },
  };
}
// the switches and buttons brought to `want` by pointer: a switch is tapped, a clock is pressed or let go
async function drive(page, P, level, want, held) {
  const cur = (await state(page)).inputs;
  for (const n of level.inputs) {
    if ((cur[n] ? 1 : 0) === (want[n] ? 1 : 0)) continue;
    if ((level.clocks || []).includes(n)) {
      if (P.keys && held.keys) {   // mouse: Space holds the clock (so a switch can be clicked meanwhile)
        await page.focus('canvas.spice-editor-canvas');
        if (want[n]) await page.keyboard.down('Space'); else await page.keyboard.up('Space');
        held.name = want[n] ? n : null;
      } else if (want[n]) { await P.down(await centre(page, 'input:' + n)); held.name = n; } else { await P.up(); held.name = null; }
    } else await P.tap(await centre(page, 'input:' + n));
    await sleep(25);
  }
}

// ---------------------------------------------------------------- o: the levels before tier 5
async function o(browser) {
  section('o  the levels before tier 5 are as they were');
  for (const [size, tag] of SIZES) {
    const { ctx, page, problems } = await open(browser, size);
    try {
      const P = await pointer(page, size.touch);
      for (const id of ['gate-1', 'alu-1']) {
        await goto(page, id);
        await fit(page); await sleep(150);
        const info = await dbg(page, () => ({ repower: !!document.querySelector('[data-testid=repower]'), cls: document.querySelector('.toolbar').className, ins: SPICE.UI.debug.editor().level.inputs,
          seq: SPICE.UI.debug.seq.board(), unk: !!SPICE.UI.debug.editor()._unk, n: document.querySelectorAll('.toolbar button').length }));
        check(!info.repower && info.n === 5 && !/has-repower/.test(info.cls), tag + ' ' + id + ': the toolbar has its five buttons, no 「重新上电」', info);
        check(info.seq === null && !info.unk, tag + ' ' + id + ': no sequential state on this board', info);
        const name = info.ins[0];
        const p = await centre(page, 'input:' + name);
        await P.down(p); await sleep(80);
        const mid = await state(page);
        const held = await dbg(page, () => SPICE.UI.debug.editor().heldClock());
        await P.up(); await sleep(80);
        const after = await state(page);
        check(mid.inputs[name] === 0 && held === null && after.inputs[name] === 1, tag + ' ' + id + ': switch ' + name + ' is a toggle (nothing on the press, 1 after the release)', { mid: mid.inputs, after: after.inputs, held });
        await P.tap(p); await sleep(60);
        check((await state(page)).inputs[name] === 0, tag + ' ' + id + ': a second tap turns it off');
        await page.focus('canvas.spice-editor-canvas');
        await page.keyboard.down('Space'); await sleep(40);
        const sp = await state(page);
        await page.keyboard.up('Space');
        await page.keyboard.press('Enter'); await sleep(40);
        check(Object.values(sp.inputs).every(v => v === 0) && Object.values((await state(page)).inputs).every(v => v === 0), tag + ' ' + id + ': Space and Enter on the board change no switch');
      }
      check(!problems.length, tag + ' o: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, tag + ' o threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- k: the clock button
async function k(browser) {
  section('k  the clock button, the stored value, edits, 重新上电, keys');
  const Q = ['Q3', 'Q2', 'Q1', 'Q0'];
  for (const [size, tag] of SIZES) {
    for (const id of ['seq-4', 'seq-5']) {
      const { ctx, page, problems } = await open(browser, size);
      const T = tag + ' ' + id + ': ';
      try {
        const P = await pointer(page, size.touch);
        const lv = LEVELS.find(l => l.id === id);
        await goto(page, id);
        await setCircuit(page, lv.solution);
        await dbg(page, () => SPICE.UI.debug.seq.powerOn());
        await fit(page); await sleep(200);
        let st = await state(page);
        check(outsOf(st, Q) === 'XXXX', T + 'the board opens at power-on: every lamp unknown', st.outputs);
        const chip0 = await chipText(page);
        check(/Q=\?/.test(chip0) && !/X/.test(chip0.split('→')[1] || 'X'), T + 'the status line reads Q=? (never X)', chip0);
        check(await dbg(page, () => SPICE.UI.debug.editor()._unk === true), T + 'the editor draws unknown values as 「?」 (not as a fault)');
        // D = 0101, LD = 1
        for (const n of ['D2', 'D0', 'LD']) { await P.tap(await centre(page, 'input:' + n)); await sleep(30); }
        st = await state(page);
        check(st.inputs.D2 === 1 && st.inputs.D0 === 1 && st.inputs.LD === 1 && outsOf(st, Q) === 'XXXX', T + 'the switches are toggles; nothing is stored before the clock', st);
        // press and hold
        const ck = await centre(page, 'input:CLK');
        const view0 = await dbg(page, () => SPICE.UI.debug.editor().getView());
        await P.down(ck); await sleep(120);
        st = await state(page);
        check(st.inputs.CLK === 1 && outsOf(st, Q) === '0101', T + 'CLK pressed: CLK = 1 and the register holds 0101', st);
        check(await dbg(page, () => SPICE.UI.debug.editor().heldClock()) === 'CLK', T + 'the button stays down while the pointer is held');
        await P.move({ x: ck.x + 46, y: ck.y + 30 }); await sleep(80);
        st = await state(page);
        const view1 = await dbg(page, () => SPICE.UI.debug.editor().getView());
        check(st.inputs.CLK === 1 && same(view0, view1), T + 'moving the held pointer neither lets go nor pans the board', { st: st.inputs, view0, view1 });
        await shot(page, 'v15-board-' + id + '-held-' + tag);
        if (size.touch) {   // a second finger flips a switch while the first holds the button (no pinch, no release)
          const d1 = await centre(page, 'input:D1');
          await P.tap(d1); await sleep(60);
          const two = await state(page);
          const view2 = await dbg(page, () => SPICE.UI.debug.editor().getView());
          await P.tap(d1); await sleep(60);
          st = await state(page);
          check(two.inputs.D1 === 1 && two.inputs.CLK === 1 && st.inputs.D1 === 0 && st.inputs.CLK === 1 && same(view0, view2) && outsOf(st, Q) === '0101',
            T + 'a second finger flips D1 and back while CLK is held: the button stays down, the view stays, 0101 stays', { two: two.inputs, st });
        }
        await P.up(); await sleep(80);
        st = await state(page);
        check(st.inputs.CLK === 0 && outsOf(st, Q) === '0101', T + 'released: CLK = 0, the value stays', st);
        // the value outlives the switches
        await P.tap(await centre(page, 'input:LD')); await sleep(30);
        await P.tap(await centre(page, 'input:D3')); await sleep(30);
        await P.tap(ck); await sleep(60);
        st = await state(page);
        check(st.inputs.LD === 0 && st.inputs.D3 === 1 && st.inputs.CLK === 0, T + 'a tap on the button is a whole pulse (down and up)', st.inputs);
        if (id === 'seq-4') check(outsOf(st, Q) === '0101', T + 'LD = 0: a clock pulse keeps 0101', st.outputs);
        else check(outsOf(st, Q) === '0110', T + 'LD = 0: a clock pulse counts 0101 → 0110', st.outputs);
        const held = outsOf(st, Q);
        // edits keep the state: a part moved by pointer
        const c0 = await dbg(page, () => SPICE.UI.debug.getCircuit());
        const part = c0.comps[0];
        const pa = await centre(page, 'comp:' + part.id);
        await P.drag(pa, { x: pa.x + 4, y: pa.y - (size.touch ? 34 : 60) }); await sleep(150);
        const c1 = await dbg(page, () => SPICE.UI.debug.getCircuit());
        st = await state(page);
        const moved = c1.comps.find(c => c.id === part.id);
        check((moved.x !== part.x || moved.y !== part.y) && outsOf(st, Q) === held, T + 'a part dragged elsewhere: the stored number stays', { from: [part.x, part.y], to: [moved.x, moved.y], out: st.outputs });
        // a wire taken away and drawn again by pointer (from a switch to the part it fed)
        const w = c1.wires.find(w => /^IN:D3$/.test(w.a.comp) || /^IN:D3$/.test(w.b.comp));
        await setCircuit(page, { comps: c1.comps, wires: c1.wires.filter(x => x !== w) });
        await sleep(80);
        st = await state(page);
        check(outsOf(st, Q) === held, T + 'a wire removed: the stored number stays', st.outputs);
        const ka = w.a.comp + '.' + w.a.pin, kb = w.b.comp + '.' + w.b.pin;
        await P.drag(await centre(page, 'pin:' + ka), await centre(page, 'pin:' + kb)); await sleep(150);
        const c2 = await dbg(page, () => SPICE.UI.debug.getCircuit());
        st = await state(page);
        const back = c2.wires.some(x => { const a = x.a.comp + '.' + x.a.pin, b = x.b.comp + '.' + x.b.pin; return (a === ka && b === kb) || (a === kb && b === ka); });
        check(back && c2.wires.length === c1.wires.length && outsOf(st, Q) === held, T + 'the wire drawn again by pointer: the stored number stays', { back, n: c2.wires.length, out: st.outputs });
        // a new part from the 零件栏 (it starts unknown, the rest keeps its bits), then taken away again
        await dbg(page, () => { document.querySelector('[data-testid=palette-NOT]').click(); });
        await sleep(150);
        st = await state(page);
        const c3 = await dbg(page, () => SPICE.UI.debug.getCircuit());
        check(c3.comps.length === c2.comps.length + 1 && outsOf(st, Q) === held, T + 'a part added from the 零件栏: the stored number stays', st.outputs);
        await setCircuit(page, c2); await sleep(80);
        // a part with memory taken out and put back: only its own bits are lost
        if (id === 'seq-4') {
          const x1 = c2.comps.find(c => c.id === 'X1');
          await setCircuit(page, { comps: c2.comps.filter(c => c !== x1), wires: c2.wires.filter(x => x.a.comp !== 'X1' && x.b.comp !== 'X1') });
          await sleep(60);
          const gone = await state(page);
          await setCircuit(page, c2); await sleep(60);
          st = await state(page);
          check(gone.outputs.Q3 === 'Z' && outsOf(gone, Q).slice(1) === held.slice(1), T + 'X1 (the DFF of Q3) removed: Q3 has no driver, the other three keep their bits', gone.outputs);
          check(st.outputs.Q3 === 'X' && outsOf(st, Q).slice(1) === held.slice(1), T + 'X1 put back: a new part starts unknown, the others still hold', st.outputs);
        }
        // 重新上电
        const before = (await state(page)).inputs;
        await fit(page); await sleep(100);
        await P.tap(await dbg(page, () => { const r = document.querySelector('[data-testid=repower]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
        await sleep(100);
        st = await state(page);
        check(outsOf(st, Q) === 'XXXX' && same(st.inputs, before), T + '「重新上电」: every lamp back to unknown, the switches as they were', st);
        check(/Q=\?/.test(await chipText(page)), T + 'the status line reads Q=? again', await chipText(page));
        await shot(page, 'v15-board-' + id + '-poweron-' + tag);
        // keys: Space and Enter press and release the button
        await P.tap(await centre(page, 'input:D3')); await sleep(30);          // D back to 0101
        await P.tap(await centre(page, 'input:LD')); await sleep(30);
        await page.focus('canvas.spice-editor-canvas');
        await page.keyboard.down('Space'); await sleep(80);
        st = await state(page);
        check(st.inputs.CLK === 1 && outsOf(st, Q) === '0101', T + 'Space down on the board: CLK = 1, the value is stored', st);
        await page.keyboard.down('Space'); await sleep(40);   // key repeat
        check((await state(page)).inputs.CLK === 1, T + 'a held Space stays one press');
        {   // with Space held, the pointer flips a switch (a mouse cannot do both)
          const d1 = await centre(page, 'input:D1');
          await P.tap(d1); await sleep(60);
          const two = await state(page);
          await P.tap(d1); await sleep(60);
          st = await state(page);
          check(two.inputs.D1 === 1 && two.inputs.CLK === 1 && st.inputs.D1 === 0 && st.inputs.CLK === 1 && outsOf(st, Q) === '0101', T + 'Space held and D1 flipped by pointer: CLK stays 1, 0101 stays', { two: two.inputs, st });
        }
        await shot(page, 'v15-board-' + id + '-key-' + tag);
        await page.keyboard.up('Space'); await sleep(60);
        st = await state(page);
        check(st.inputs.CLK === 0 && outsOf(st, Q) === '0101', T + 'Space up: CLK = 0, the value stays', st);
        await P.tap(await centre(page, 'input:D1')); await sleep(30);          // 0111
        await page.focus('canvas.spice-editor-canvas');
        await page.keyboard.down('Enter'); await sleep(60);
        const en = await state(page);
        await page.keyboard.up('Enter'); await sleep(60);
        st = await state(page);
        check(en.inputs.CLK === 1 && outsOf(en, Q) === '0111' && st.inputs.CLK === 0 && outsOf(st, Q) === '0111', T + 'Enter does the same (0111 stored)', { en, st });
        // focus lost while the key is down: the button comes up
        await page.keyboard.down('Space'); await sleep(40);
        const dn = (await state(page)).inputs.CLK;
        await dbg(page, () => { document.querySelector('canvas.spice-editor-canvas').blur(); });
        await sleep(60);
        check(dn === 1 && (await state(page)).inputs.CLK === 0, T + 'the board loses the focus while Space is down: the button comes up');
        await page.keyboard.up('Space');
        // Ctrl+Enter is still 运行测试, not a clock press
        await page.focus('canvas.spice-editor-canvas');
        await page.keyboard.press('Control+Enter');
        await page.waitForSelector('[data-testid=result-pass]', { timeout: 5000 });
        st = await state(page);
        check(st.last && st.last.passed && st.last.stars === 3, T + 'Ctrl+Enter on the board runs the test: the reference passes with three stars', st.last);
        await dbg(page, () => SPICE.UI.debug.closeOverlays());
        // the tooltip (mouse)
        if (!size.touch) {
          await sleep(200);
          const c = await centre(page, 'input:CLK');
          await page.mouse.move(c.x - 60, c.y + 90); await sleep(60);
          await page.mouse.move(c.x, c.y, { steps: 5 }); await sleep(500);
          const tip = await dbg(page, () => { const t = document.querySelector('[data-testid=part-tip]'); return t && !t.hidden ? t.textContent : null; });
          check(tip && tip.indexOf('按住是 1，松开是 0') >= 0 && tip.indexOf('CLK') === 0, T + 'the mouse over the button: the tip 「按住是 1，松开是 0」', tip);
          await shot(page, 'v15-board-' + id + '-tip');
          await page.mouse.down(); await sleep(60); await page.mouse.up(); await sleep(450);
          const tip2 = await dbg(page, () => { const t = document.querySelector('[data-testid=part-tip]'); return t && !t.hidden ? t.textContent : null; });
          check(tip2 === null, T + 'after a press the tip stays away until the mouse leaves the button', tip2);
          const d = await centre(page, 'input:D3');
          await page.mouse.move(d.x, d.y, { steps: 5 }); await sleep(450);
          const tip3 = await dbg(page, () => { const t = document.querySelector('[data-testid=part-tip]'); return t && !t.hidden ? t.textContent : null; });
          check(tip3 === null, T + 'a plain switch has no tip', tip3);
        }
        check(!problems.length, T + 'no console errors / warnings / network requests', problems);
      } catch (e) { check(false, T + 'threw: ' + (e && e.stack || e)); }
      await ctx.close();
    }
  }
}

// ---------------------------------------------------------------- t: the toolbar
async function t(browser) {
  section('t  「重新上电」 in the toolbar');
  const sizes = [[{ w: 1440, h: 900 }, 'desktop'], [PHONE, 'phone'], [{ w: 844, h: 390, touch: true }, 'phone on its side'], [{ w: 667, h: 375, touch: true }, 'small phone on its side'], [{ w: 360, h: 640, touch: true }, 'small phone']];
  for (const [size, tag] of sizes) {
    const { ctx, page, problems } = await open(browser, size);
    try {
      for (const id of ['seq-3', 'seq-7']) {
        await goto(page, id);
        const m = await dbg(page, () => {
          const tb = document.querySelector('.toolbar'), r = tb.getBoundingClientRect();
          const bs = [...tb.querySelectorAll('button')].map(b => { const q = b.getBoundingClientRect(); return { id: b.dataset.testid || 'fit', l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height, vis: getComputedStyle(b).display !== 'none' && q.width > 0 }; });
          const rp = tb.querySelector('[data-testid=repower]');
          return { tb: { l: r.left, t: r.top, r: r.right, b: r.bottom }, over: [tb.scrollWidth - tb.clientWidth, tb.scrollHeight - tb.clientHeight], bs, vw: innerWidth, vh: innerHeight,
            order: bs.map(b => b.id), label: rp && rp.getAttribute('aria-label'), title: rp && rp.title, lbl: rp && getComputedStyle(rp.querySelector('.lbl')).display,
            runLbl: (() => { const l = tb.querySelector('[data-testid=run] .lbl'), q = l.getBoundingClientRect(), b = tb.querySelector('[data-testid=run]').getBoundingClientRect(); return { in: q.left >= b.left - 0.5 && q.right <= b.right + 0.5 && q.top >= b.top - 0.5 && q.bottom <= b.bottom + 0.5, lines: Math.round(q.height / parseFloat(getComputedStyle(l).lineHeight || 16)) }; })() };
        });
        const T = tag + ' ' + size.w + '×' + size.h + ' ' + id + ': ';
        const rp = m.bs.find(b => b.id === 'repower');
        check(!!rp && m.label === '重新上电' && /重新上电/.test(m.title), T + 'the button is there, named 重新上电', m.label);
        check(same(m.order.slice(-3), ['hint', 'repower', 'run']), T + 'it stands next to 运行测试', m.order);
        check(m.over[0] <= 1 && m.over[1] <= 1, T + 'the toolbar does not overflow', m.over);
        check(m.bs.every(b => b.vis && b.l >= m.tb.l - 0.5 && b.r <= m.tb.r + 0.5 && b.t >= m.tb.t - 0.5 && b.b <= m.tb.b + 0.5 && b.r <= m.vw && b.b <= m.vh), T + 'every button is inside the toolbar and the window', m.bs);
        const clash = m.bs.some((a, i) => m.bs.some((b, j) => j > i && a.l < b.r - 0.5 && b.l < a.r - 0.5 && a.t < b.b - 0.5 && b.t < a.b - 0.5));
        check(!clash, T + 'no two buttons overlap', m.bs);
        if (rp) check(rp.w >= 44 - 0.5 && rp.h >= 44 - 0.5, T + '重新上电 is at least 44 × 44 px (' + Math.round(rp.w) + ' × ' + Math.round(rp.h) + ')', rp);
        check(m.runLbl.in, T + 'the words 运行测试 are inside their button', m.runLbl);
        if (size.w >= 1200) check(m.lbl !== 'none', T + 'on a desktop the button shows its name');
        await shot(page, 'v15-board-toolbar-' + size.w + 'x' + size.h + '-' + id);
      }
      check(!problems.length, tag + ' t: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, tag + ' t threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- b: seq-3 built by hand
async function b(browser) {
  section('b  seq-3 built by pointer and played on the live board');
  const lv = LEVELS.find(l => l.id === 'seq-3');
  for (const [size, tag] of SIZES) {
    const { ctx, page, problems } = await open(browser, size);
    const T = tag + ' seq-3: ';
    try {
      const P = await pointer(page, size.touch);
      await goto(page, 'seq-3');
      await setCircuit(page, { comps: [], wires: [] });
      // the reference's parts in id order from the 零件栏 (they get the ids X1, X2, X3), then to the reference's places
      const order = lv.solution.comps.slice().sort((a, b) => a.id.localeCompare(b.id, 'en', { numeric: true }));
      for (const c of order) {
        await P.tap(await dbg(page, (tp) => { const r = document.querySelector('[data-testid=palette-' + tp + ']').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, c.type));
        await sleep(160);
      }
      let cc = await dbg(page, () => SPICE.UI.debug.getCircuit());
      check(same(cc.comps.map(c => c.id + ':' + c.type), order.map(c => c.id + ':' + c.type)), T + 'three parts placed from the 零件栏', cc.comps);
      await fit(page); await sleep(200);
      for (const w of lv.solution.wires) {
        await P.drag(await centre(page, 'pin:' + w.a.comp + '.' + w.a.pin), await centre(page, 'pin:' + w.b.comp + '.' + w.b.pin));
        await sleep(120);
      }
      cc = await dbg(page, () => SPICE.UI.debug.getCircuit());
      const key = x => [x.a.comp + '.' + x.a.pin, x.b.comp + '.' + x.b.pin].sort().join('>');
      check(same(cc.wires.map(key).sort(), lv.solution.wires.map(key).sort()), T + 'the reference\'s ' + lv.solution.wires.length + ' wires drawn by pointer', cc.wires.map(key));
      await P.tap(await dbg(page, () => { const r = document.querySelector('[data-testid=repower]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }));
      await sleep(80);
      const held = { name: null, keys: true };
      let bad = [];
      for (let i = 0; i < lv.tests.length; i++) {
        await drive(page, P, lv, lv.tests[i].inputs, held);
        const st = await state(page);
        for (const n of lv.outputs) if (lv.tests[i].expected[n] != null && st.outputs[n] !== lv.tests[i].expected[n]) bad.push({ step: i, n, got: st.outputs[n] });
        if (!same(st.inputs, lv.tests[i].inputs)) bad.push({ step: i, inputs: st.inputs });
      }
      if (held.name) { if (held.keys && P.keys) await page.keyboard.up('Space'); else await P.up(); }
      check(!bad.length, T + 'played by hand: every one of the ' + lv.tests.length + ' steps shows the expected lamp', bad);
      await shot(page, 'v15-board-seq3-built-' + tag);
      await dbg(page, () => { document.querySelector('[data-testid=run]').click(); });
      await page.waitForSelector('[data-testid=result-pass]', { timeout: 5000 });
      const st = await state(page);
      check(st.last && st.last.passed && st.last.stars === 3, T + '运行测试 on the hand-built circuit: 通过, three stars', st.last);
      check(!problems.length, T + 'no console errors / warnings / network requests', problems);
    } catch (e) { check(false, T + 'threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- l: the seven references on the live board
async function l(browser) {
  section('l  the seven references, step by step on the live board, then 运行测试');
  for (const [size, tag] of SIZES) {
    const { ctx, page, problems } = await open(browser, size);
    try {
      const P = await pointer(page, size.touch);
      for (const id of IDS) {
        const lv = LEVELS.find(x => x.id === id), T = tag + ' ' + id + ': ';
        await goto(page, id);
        await setCircuit(page, lv.solution);
        await dbg(page, () => SPICE.UI.debug.seq.powerOn());
        await fit(page); await sleep(200);
        const info = await dbg(page, () => ({ repower: !!document.querySelector('[data-testid=repower]'), board: !!SPICE.UI.debug.seq.board() }));
        check(info.repower && info.board, T + 'a sequence level: 「重新上电」 and a live state', info);
        const held = { name: null, keys: true }, bad = [];
        for (let i = 0; i < lv.tests.length; i++) {
          await drive(page, P, lv, lv.tests[i].inputs, held);
          const st = await state(page);
          for (const n of lv.outputs) if (lv.tests[i].expected[n] != null && st.outputs[n] !== lv.tests[i].expected[n]) bad.push({ step: i, n, got: st.outputs[n], want: lv.tests[i].expected[n] });
          if (!same(st.inputs, lv.tests[i].inputs)) bad.push({ step: i, inputs: st.inputs, want: lv.tests[i].inputs });
        }
        if (held.name) { if (held.keys && P.keys) await page.keyboard.up('Space'); else await P.up(); await sleep(30); }
        check(!bad.length, T + 'the level\'s ' + lv.tests.length + ' steps by switch and button: the lamps are right in every step', bad.slice(0, 4));
        // the same end state as the engine's own run
        const cmp = await dbg(page, () => {
          const D = SPICE.UI.debug, lv = SPICE.LEVELS.find(l => l.id === D.state().level);
          const run = SPICE.runLevel(lv, D.getCircuit()), q = D.seq.board();
          return { live: SPICE.seq.outputs(q.M, q.state), run: run.rows[run.rows.length - 1].actual, parts: JSON.stringify(SPICE.seq.partStates(q.M, q.state)) === JSON.stringify(SPICE.seq.partStates(q.M, run.rows[run.rows.length - 1].state)) };
        });
        check(same(cmp.live, cmp.run) && cmp.parts, T + 'the live board ends where SPICE.runLevel ends (lamps and part states)', cmp);
        // 运行测试
        await dbg(page, () => SPICE.UI.debug.seq.powerOn());
        const t0 = Date.now();
        await dbg(page, () => { document.querySelector('[data-testid=run]').click(); });
        await page.waitForSelector('[data-testid=result-pass]', { timeout: 5000 });
        const ms = Date.now() - t0;
        const st = await state(page);
        check(st.last && st.last.passed && st.last.stars === 3 && ms < 2000, T + '运行测试: 通过, three stars (' + ms + ' ms)', st.last);
        const end = await dbg(page, () => {
          const D = SPICE.UI.debug, lv = SPICE.LEVELS.find(l => l.id === D.state().level), q = D.seq.board();
          const run = SPICE.runLevel(lv, D.getCircuit()), last = run.rows[run.rows.length - 1];
          return { live: SPICE.seq.outputs(q.M, q.state), want: last.actual, ins: D.state().inputs, wantIns: lv.tests[lv.tests.length - 1].inputs, shown: D.state().outputs,
            parts: JSON.stringify(SPICE.seq.partStates(q.M, q.state)) === JSON.stringify(SPICE.seq.partStates(q.M, last.state)) };
        });
        check(same(end.live, end.want) && same(end.shown, end.want) && same(end.ins, end.wantIns) && end.parts, T + 'after the run the board holds the state of the last step', end);
        await dbg(page, () => SPICE.UI.debug.closeOverlays());
        await sleep(60);
        // and goes on from it
        if ((lv.clocks || []).length) {
          const n = lv.clocks[0];
          const want = await dbg(page, (n) => {
            const D = SPICE.UI.debug, q = D.seq.board(), i1 = Object.assign({}, D.state().inputs, { [n]: 1 });
            // a press while the clock is still 1 lets it go first: every press is an edge
            const s0 = D.state().inputs[n] === 1 ? SPICE.seq.step(q.M, q.state, Object.assign({}, i1, { [n]: 0 })) : q.state;
            const s1 = SPICE.seq.step(q.M, s0, i1);
            return { up: SPICE.seq.outputs(q.M, s1), down: SPICE.seq.outputs(q.M, SPICE.seq.step(q.M, s1, Object.assign({}, i1, { [n]: 0 }))) };
          }, n);
          const c = await centre(page, 'input:' + n);
          await P.down(c); await sleep(60);
          const up = await state(page);
          await P.up(); await sleep(60);
          const down = await state(page);
          check(up.inputs[n] === 1 && same(up.outputs, want.up) && down.inputs[n] === 0 && same(down.outputs, want.down), T + 'a press of ' + n + ' after the run steps on from that state', { up: up.outputs, want });
        }
      }
      check(!problems.length, tag + ' l: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, tag + ' l threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- f: a failing run; the functions for the 步骤表
async function f(browser) {
  section('f  a wrong circuit: the board in the failing step; seqShowStep and seqShowState');
  for (const [size, tag] of SIZES) {
    const { ctx, page, problems } = await open(browser, size);
    try {
      for (const id of ['seq-3', 'seq-4', 'seq-7']) {
        const lv = LEVELS.find(x => x.id === id), T = tag + ' ' + id + ': ';
        for (let wi = 0; wi < lv.wrong.length; wi++) {
          await goto(page, id);
          await setCircuit(page, lv.wrong[wi].circuit);
          await sleep(60);
          const res = await dbg(page, () => SPICE.UI.debug.run().then(r => r && ({ passed: r.passed, firstFail: r.firstFail, errors: r.errors, n: r.rows.length })));
          if (!res || res.passed || (res.errors || []).length || res.firstFail < 0) { check(res && !res.passed, T + 'wrong circuit ' + wi + ' fails', res); continue; }
          await sleep(60);
          const at = await dbg(page, () => {
            const D = SPICE.UI.debug, lv = SPICE.LEVELS.find(l => l.id === D.state().level), q = D.seq.board();
            const run = SPICE.runLevel(lv, D.getCircuit()), row = run.rows[run.firstFail];
            return { k: run.firstFail, live: SPICE.seq.outputs(q.M, q.state), shown: D.state().outputs, want: row.actual, ins: D.state().inputs, wantIns: row.inputs,
              fail: !document.querySelector('[data-testid=fail-message]').hidden, repower: document.querySelector('[data-testid=repower]').disabled };
          });
          check(at.fail && same(at.live, at.want) && same(at.shown, at.want) && same(at.ins, at.wantIns), T + 'wrong circuit ' + wi + ': after the run the board is in the failing step ' + at.k + ' (switches, lamps, state)', at);
          check(at.repower === false, T + 'wrong circuit ' + wi + ': 「重新上电」 can be pressed again after the run');
        }
        // the functions the 步骤表 calls, on the reference
        await goto(page, id);
        await setCircuit(page, lv.solution);
        const r = await dbg(page, () => {
          const D = SPICE.UI.debug, lv = SPICE.LEVELS.find(l => l.id === D.state().level);
          const run = SPICE.runLevel(lv, D.getCircuit()), bad = [];
          const ks = [lv.tests.length - 1, 0, 5, 2, lv.tests.length - 2];
          ks.forEach(k => {
            const ok = D.seq.showStep(k), s = D.state(), q = D.seq.board();
            if (!ok || JSON.stringify(s.outputs) !== JSON.stringify(run.rows[k].actual) || JSON.stringify(s.inputs) !== JSON.stringify(lv.tests[k].inputs) ||
              JSON.stringify(SPICE.seq.outputs(q.M, q.state)) !== JSON.stringify(run.rows[k].actual) ||
              JSON.stringify(D.editor().sim.outputs) !== JSON.stringify(run.rows[k].actual)) bad.push({ k, ok, out: s.outputs, want: run.rows[k].actual });
          });
          // a row's own state
          const ok2 = D.seq.showState(run.rows[7].state), s2 = D.state();
          // going on from it: the next row
          const q = D.seq.board(), nx = SPICE.seq.outputs(q.M, SPICE.seq.step(q.M, q.state, lv.tests[8].inputs));
          // refused: out of range, no state, a state of another circuit
          const before = JSON.stringify(D.state());
          const other = SPICE.seq.powerOn(SPICE.seq.compile(lv, { comps: [], wires: [] }), {});
          const refused = [D.seq.showStep(-1), D.seq.showStep(lv.tests.length), D.seq.showState(null), D.seq.showState(other)];
          return { bad, ok2, out2: s2.outputs, want2: run.rows[7].actual, ins2: s2.inputs, wantIns2: lv.tests[7].inputs, nx, wantNx: run.rows[8].actual, refused, unchanged: before === JSON.stringify(D.state()) };
        });
        check(!r.bad.length, T + 'seqShowStep(k): the board replays to step k (switches, lamps, state), in any order', r.bad);
        check(r.ok2 && same(r.out2, r.want2) && same(r.ins2, r.wantIns2) && same(r.nx, r.wantNx), T + 'seqShowState(rows[7].state): shown, and a step from it gives row 8', r);
        check(r.refused.every(x => x === false) && r.unchanged, T + 'a step out of range, no state, a state of another circuit: refused, nothing changes', r.refused);
        // an edit after a replay keeps what the board shows
        const e = await dbg(page, () => {
          const D = SPICE.UI.debug; D.seq.showStep(6);
          const a = D.state().outputs, c = D.getCircuit();
          c.comps[0].x += 20; D.setCircuit(c);
          return { a, b: D.state().outputs };
        });
        check(same(e.a, e.b), T + 'a part moved after seqShowStep(6): the board still shows step 6', e);
      }
      // seqShowState and friends are no-ops on an old level
      await goto(page, 'gate-1');
      const old = await dbg(page, () => { const D = SPICE.UI.debug; return [D.seq.board(), D.seq.showStep(0), D.seq.showState({ inputs: {} })]; });
      check(old[0] === null && old[1] === false && old[2] === false, tag + ' gate-1: the sequence functions do nothing on a level that is not one', old);
      check(!problems.length, tag + ' f: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, tag + ' f threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------- p: the 零件栏
async function p(browser) {
  section('p  the seven parts with memory in the 零件栏: icon and card');
  for (const [size, tag] of SIZES) {
    const { ctx, page, problems } = await open(browser, size);
    try {
      const P = await pointer(page, size.touch);
      await goto(page, 'seqt-parts');
      const LIBS = await dbg(page, (ts) => ts.map(t => ({ t, name: SPICE.LIB[t].name, cost: SPICE.LIB[t].cost, delay: SPICE.LIB[t].delay, desc: SPICE.LIB[t].desc, clock: SPICE.LIB[t].clock || null })), CHIPS);
      for (const L of LIBS) {
        const T = tag + ' ' + L.t + ': ';
        await dbg(page, (t) => { document.querySelector('[data-testid=palette-' + t + ']').scrollIntoView({ block: 'nearest', inline: 'center' }); }, L.t);
        await sleep(80);
        const m = await dbg(page, (t) => {
          const b = document.querySelector('[data-testid=palette-' + t + ']'), svg = b.querySelector('svg'), tx = svg.querySelector('text'), rc = svg.querySelector('rect');
          const R = x => { const q = x.getBoundingClientRect(); return { l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height }; };
          return { btn: R(b), svg: R(svg), text: R(tx), rect: R(rc), label: tx.textContent, paths: [...svg.querySelectorAll('path')].map(R), scale: svg.getBoundingClientRect().width / 40 };
        }, L.t);
        const s = m.scale;
        check(m.label === L.t, T + 'the icon carries the part\'s name', m.label);
        check(m.text.l >= m.rect.l + 1.2 * s && m.text.r <= m.rect.r - 1.2 * s && m.text.t >= m.rect.t && m.text.b <= m.rect.b,
          T + 'the name is inside the chip\'s box (' + (m.text.l - m.rect.l).toFixed(1) + ' px left, ' + (m.rect.r - m.text.r).toFixed(1) + ' px right)', { text: m.text, rect: m.rect });
        check(m.text.h >= 5.5, T + 'the name is not tiny (' + m.text.h.toFixed(1) + ' px tall)', m.text);
        check(m.paths.every(q => q.l >= m.svg.l - 0.5 && q.r <= m.svg.r + 0.5 && q.t >= m.svg.t - 0.5 && q.b <= m.svg.b + 0.5), T + 'every pin line is inside the picture', m.paths);
        check(m.svg.l >= m.btn.l && m.svg.r <= m.btn.r && m.svg.t >= m.btn.t && m.svg.b <= m.btn.b, T + 'the picture is inside its button', { svg: m.svg, btn: m.btn });
        // the card
        const c = { x: m.btn.l + m.btn.w / 2, y: m.btn.t + m.btn.h / 2 };
        if (size.touch) { await P.down(c); await sleep(650); } else { await page.mouse.move(c.x, c.y - 200); await page.mouse.move(c.x, c.y, { steps: 4 }); await sleep(450); }
        const tip = await dbg(page, () => { const t = document.querySelector('[data-testid=part-tip]'); if (!t || t.hidden) return null; const q = t.getBoundingClientRect(); return { text: t.textContent, in: q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight, wide: t.scrollWidth - t.clientWidth }; });
        const stat = 'NAND 当量 ' + L.cost + ' · 延迟 ' + L.delay + ' 级';
        check(tip && tip.text.indexOf(L.name) === 0 && tip.text.indexOf(stat) >= 0 && tip.text.indexOf(L.desc) >= 0, T + 'the card: name, 「' + stat + '」, what it does', tip);
        check(tip && tip.in && tip.wide <= 1, T + 'the card is inside the window', tip);
        if (L.t === 'ACC' || L.t === 'DLATCH') await shot(page, 'v15-board-palette-' + L.t + '-' + tag);
        if (size.touch) { await P.up(); await sleep(60); await dbg(page, () => { document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); }); } else await page.mouse.move(c.x, c.y - 200);
        await sleep(80);
      }
      const placed = await dbg(page, () => SPICE.UI.debug.getCircuit().comps.length);
      check(placed === 0, tag + ': reading the cards placed no part', placed);
      // each chip on the board: its triangle is where the clock pin is; a press of CLK reaches it
      check(!problems.length, tag + ' p: no console errors / warnings / network requests', problems);
    } catch (e) { check(false, tag + ' p threw: ' + (e && e.stack || e)); }
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try { await o(browser); await k(browser); await t(browser); await b(browser); await l(browser); await f(browser); await p(browser); } finally { await browser.close(); }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})();
