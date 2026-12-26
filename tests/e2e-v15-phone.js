#!/usr/bin/env node
// SPICE — browser checks for what the v1.5 play test on the phone found (tier 5, one finger).
//   node tests/e2e-v15-phone.js [--shots=<folder>] [--only=guide,hits,clock,steps,undo,room] [-v]      SPICE_DIST=<html>
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
//   guide  seq-1: the first wire goes to the lower input of the ring instead of the upper one. The guide goes on, rings the
//          input that is still free, and leads to a circuit that passes; as written it works as before; a switch flipped on
//          a board with an error does not move the guide on
//   hits   seq-6 and seq-7 finished: every wire has a spot where a tap selects it; drags from spots that look empty move the
//          view (or do nothing), and draw a wire in few cases only; a free pin still has its 24 px
//   clock  the clock button takes a finger 40 × 40 px around its middle in the whole-board view; the tag ‹ CLK of a clock out
//          of sight is the clock, ‹ LD is the switch; a clock that stands at 1 after a run gives a rising edge on the next press
//   steps  a run that fails late: the red dot on 任务 leads to the failing row; ‹ 第 15 步 › walks over the steps and goes when
//          the board leaves them; the head of the 步骤表 has 期望 实际 under every output; a lamp without a wire is named
//   undo   a wire that causes an error is selected and has 撤销; 清空 keeps its 撤销 until the board changes again
//   room   no switch or lamp lies under the goal or the status line when a level opens; where they would (low phones), the goal
//          keeps one row, and the 任务 tab has all of it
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
const PHONE = { w: 390, h: 844 };

async function open(browser, size, flags) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const problems = [];
  page.on('console', m => { const t = m.text(); if (m.type() === 'error' || (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t))) problems.push(m.type() + ': ' + t); });
  page.on('pageerror', e => problems.push('pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push('request: ' + u); });
  await page.goto(BASE + '?' + (flags || 'unlockall=1&nostory=1&fast=1'));
  await page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS));
  const P = await D.pointer(page, true);
  return { ctx, page, problems, P, H: D.hands(page, P), async done(tag) { check(!problems.length, tag + ': no errors, warnings or network requests', problems); await ctx.close(); } };
}
const dbg = (o, fn, arg) => o.page.evaluate(fn, arg);
const level = async (o, id) => { await dbg(o, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id); await sleep(350); };
const solution = (o, id) => dbg(o, id => { SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === id).solution))); }, id).then(() => sleep(250));
const tab = async (o, t) => { await o.page.tap('.lv-tabs .tab-' + t); await sleep(250); };
const shot = async (o, name) => { if (!SHOTS) return; fs.mkdirSync(SHOTS, { recursive: true }); await sleep(150); await o.page.screenshot({ path: path.join(SHOTS, 'v15-phone-' + name + '.png') }); };
const wires = o => dbg(o, () => SPICE.UI.debug.getCircuit().wires.map(w => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('-')));
const tut = o => dbg(o, () => SPICE.UI.debug.state().tutorial);
const io = o => dbg(o, () => { const s = SPICE.UI.debug.state(); return { in: s.inputs, out: s.outputs }; });
const pinAt = (o, comp, pin) => dbg(o, ([c, p]) => { const e = SPICE.UI.debug.editor(), w = e._pinWorld(c, p), q = e.worldToClient(w.x, w.y); return { x: q.x, y: q.y }; }, [comp, pin]);
const compAt = (o, id) => dbg(o, id => { const e = SPICE.UI.debug.editor(), c = e.compById.get(id), q = e.worldToClient(c.x, c.y); return { x: q.x, y: q.y }; }, id);
const kind = (o, p) => dbg(o, p => { const e = SPICE.UI.debug.editor(), b = e.canvas.getBoundingClientRect(), h = e._hitTest(p.x - b.left, p.y - b.top, 'touch'); return h.kind + ':' + (h.id || (h.pin && h.pin.comp + '.' + h.pin.pin) || ''); }, p);
const toast = o => dbg(o, () => { const t = document.querySelector('.toast'); return t ? { text: t.querySelector('span').textContent, button: (t.querySelector('button') || {}).textContent || null } : null; });

// ------------------------------------------------------------------ guide
async function guide(browser) {
  section('guide: seq-1, the other input of the ring');
  const walk = async (label, first, second) => {
    const o = await open(browser, PHONE, 'unlockall=1&nostory=1');
    await o.page.tap(T('start')); await sleep(300);
    await dbg(o, () => { SPICE.UI.debug.closeOverlays(); });
    // a level entered by its card starts its guide
    await dbg(o, () => SPICE.UI.debug.showSelect()); await sleep(250);
    await o.page.locator(T('level-seq-1')).scrollIntoViewIfNeeded();
    await o.page.tap(T('level-seq-1')); await sleep(500);
    check(!!(await tut(o)), label + ': the guide is there', await tut(o));
    await o.page.tap(T('tutorial-next')); await sleep(250);
    await o.page.tap(T('tutorial-next')); await sleep(350);
    const step = async (want, act) => {   // the bubble asks for `want`; the player does `act`; the guide goes on
      const at = await tut(o);
      check(at && at.until === want, label + ': the guide asks for ' + want, at);
      await act(at);
      const ok = await D.waitFor(o.page, i => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index > i; }, at ? at.index : 0, 3000);
      check(ok, label + ': ' + want + ' is done, the guide goes on', await tut(o));
      await sleep(250);
    };
    const nor = async () => { await o.page.tap(T('palette-NOR')); };
    const w = (a, b) => async () => { await o.H.wire(a, b); };
    const pin = s => { const i = s.lastIndexOf('.'); return { comp: s.slice(0, i), pin: s.slice(i + 1) }; };
    const other = p => p.replace(/[AB]$/, x => (x === 'A' ? 'B' : 'A'));
    await step('placed:NOR', nor);
    await step('wire:IN:R.P-X1.A', w(pin('IN:R.P'), pin(first)));
    await step('wire:X1.Y-OUT:Q.P', w(pin('X1.Y'), pin('OUT:Q.P')));
    await step('placed:NOR', nor);
    await step('wire:IN:S.P-X2.A', w(pin('IN:S.P'), pin(second)));
    await step('wire:X2.Y-OUT:QN.P', w(pin('X2.Y'), pin('OUT:QN.P')));
    const a9 = await tut(o);
    check(a9 && a9.target === 'pin:' + other(first), label + ': the ring for QN is on the free input ' + other(first), a9);
    await step('wire:X2.Y-X1.B', w(pin('X2.Y'), pin(other(first))));
    const a10 = await tut(o);
    check(a10 && a10.target === 'pin:' + other(second), label + ': the ring for Q is on the free input ' + other(second), a10);
    await step('wire:X1.Y-X2.B', w(pin('X1.Y'), pin(other(second))));
    const flip = async () => { await o.P.tap(await compAt(o, 'IN:S')); };
    await step('toggled', flip);
    check((await io(o)).out.Q === 1, label + ': S lights Q', await io(o));
    await step('toggled', flip);
    check((await io(o)).out.Q === 1, label + ': Q stays lit', await io(o));
    await shot(o, 'guide-' + (first === 'X1.A' ? 'as-written' : 'exchanged'));
    const res = await dbg(o, () => SPICE.runLevel(SPICE.LEVELS.find(l => l.id === 'seq-1'), SPICE.UI.debug.getCircuit()));
    check(res.passed && res.stars === 3, label + ': the circuit of the guide passes with three stars', { passed: res.passed, stars: res.stars });
    await o.done(label);
  };
  await walk('as written', 'X1.A', 'X2.A');
  await walk('both the other way round', 'X1.B', 'X2.B');
  await walk('one the other way round', 'X1.A', 'X2.B');

  // a switch flipped on a board that reports an error
  const o = await open(browser, PHONE, 'unlockall=1&nostory=1');
  await dbg(o, () => SPICE.UI.debug.showSelect()); await sleep(250);
  await o.page.locator(T('level-seq-1')).scrollIntoViewIfNeeded(); await o.page.tap(T('level-seq-1')); await sleep(500);
  await dbg(o, () => { const L = SPICE.LEVELS.find(l => l.id === 'seq-1'), c = JSON.parse(JSON.stringify(L.solution)); c.wires.push({ id: 'zz', a: { comp: 'X1', pin: 'Y' }, b: { comp: 'X2', pin: 'Y' } }); SPICE.UI.debug.setCircuit(c); });
  await sleep(300);
  await o.page.tap(T('tutorial-next')); await sleep(300); await o.page.tap(T('tutorial-next')); await sleep(700);
  const before = await tut(o);
  check(before && before.until === 'toggled', 'with every wire (and one too many) the guide asks for S', before);
  await o.P.tap(await compAt(o, 'IN:S')); await sleep(700);
  const after = await tut(o);
  check(after && after.index === before.index, 'with two outputs on one net a flip of S does not move the guide on', [before, after]);
  await o.done('error');
}

// ------------------------------------------------------------------ hits
async function hits(browser) {
  section('hits: full boards under a finger');
  const o = await open(browser, PHONE);
  for (const id of ['seq-4', 'seq-5', 'seq-6', 'seq-7']) {
    await level(o, id); await solution(o, id);
    for (const view of ['whole', 'as it opens']) {
      if (view === 'whole') await dbg(o, () => SPICE.UI.debug.editor().fit()); else { await level(o, id); }
      await sleep(250);
      const r = await dbg(o, () => {
        const e = SPICE.UI.debug.editor(), cv = e.canvas.getBoundingClientRect(), c = SPICE.UI.debug.getCircuit(), none = [], short = [];
        let seen = 0;
        for (const w of c.wires) {
          const k = e._curveFor(w.a, w.b), p0 = k.at(0), p1 = k.at(k.len); let n = 0, ok = 0;
          for (let i = 0; i <= 160; i++) {
            const q = k.at(k.len * i / 160), s = e.worldToClient(q[0], q[1]);
            if (s.x < cv.left + 2 || s.x > cv.right - 2 || s.y < cv.top + 2 || s.y > cv.bottom - 2) continue;
            const top = document.elementFromPoint(s.x, s.y); if (!top || top.tagName !== 'CANVAS') continue;
            n++; const h = e._hitTest(s.x - cv.left, s.y - cv.top, 'touch'); if (h.kind === 'wire' && h.id === w.id) ok++;
          }
          // pins less than 2 × 15 px apart (seq-6 seen whole: A and the NOT beside it, 26 px): such a wire can be all pin;
          // the close-up is where a finger takes it
          const near = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) * e.scale < 30;
          if (n > 8) { seen++; if (!ok) (near ? short : none).push(w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin); }
        }
        return { seen, none, short };
      });
      check(r.short.length <= (view === 'whole' ? 1 : 0), id + ', ' + view + ': … at most one that is too short in the whole view', r.short);
      check(r.seen > 0 && !r.none.length, id + ', ' + view + ': a tap can select every wire (' + r.seen + ' in view)', r.none);
    }
  }
  // drags from spots that look empty: no pin dot, no part and no line under the finger (16 px round a pin with a wire, 25 px
  // round a free one)
  let moved = 0, drew = 0, nothing = 0;
  for (const id of ['seq-6', 'seq-7']) {
    await level(o, id); await solution(o, id); await level(o, id); await sleep(200);
    const spots = await dbg(o, () => {
      const e = SPICE.UI.debug.editor(), cv = e.canvas.getBoundingClientRect(), s = e.scale, out = [], c = SPICE.UI.debug.getCircuit(), pins = [];
      for (const k of e.comps) for (const { name: q } of SPICE.LIB[k.type].pins) { const r = e._pinWorld(k.id, q), u = e.worldToClient(r.x, r.y); pins.push({ x: u.x, y: u.y, r: c.wires.some(w => [w.a, w.b].some(z => z.comp === k.id && z.pin === q)) ? 16 : 25 }); }
      const a = e.worldToClient(10, 10), b = e.worldToClient(950, 590);
      for (let y = Math.max(cv.top + 30, a.y); y < Math.min(cv.bottom - 30, b.y); y += 7) for (let x = Math.max(cv.left + 40, a.x); x < Math.min(cv.right - 60, b.x); x += 7) {
        const u = document.elementFromPoint(x, y); if (!u || u.tagName !== 'CANVAS') continue;
        if (pins.some(q => Math.hypot(q.x - x, q.y - y) < q.r)) continue;
        const w = e.screenToWorld(x - cv.left, y - cv.top); if (e._compAt(w[0], w[1], 9 / s)) continue;
        if (c.wires.some(k => e._curveFor(k.a, k.b).dist2(w[0], w[1]) < Math.pow(5 / s, 2))) continue;
        out.push({ x, y });
      }
      return out;
    });
    const n = 14, pick = Array.from({ length: n }, (_, i) => spots[Math.floor((i + 0.5) * spots.length / n)]).filter(Boolean);
    check(pick.length === n, id + ': ' + n + ' spots that look empty', pick.length);
    const saved = await dbg(o, () => JSON.stringify(SPICE.UI.debug.getCircuit()));
    for (const q of pick) {
      const v0 = await dbg(o, () => { const e = SPICE.UI.debug.editor(); return { cx: e.view.cx, cy: e.view.cy, w: SPICE.UI.debug.getCircuit().wires.length }; });
      await o.P.drag(q, { x: q.x + (q.x > 200 ? -110 : 110), y: q.y + 10 }, { steps: 8 }); await sleep(90);
      const v1 = await dbg(o, () => { const e = SPICE.UI.debug.editor(); return { cx: e.view.cx, cy: e.view.cy, w: SPICE.UI.debug.getCircuit().wires.length }; });
      if (v1.w > v0.w) drew++; else if (Math.abs(v1.cx - v0.cx) > 15) moved++; else nothing++;
      await dbg(o, ([s, v]) => { SPICE.UI.debug.setCircuit(JSON.parse(s)); const e = SPICE.UI.debug.editor(); e.view.cx = v.cx; e.view.cy = v.cy; e._autoView = false; e.requestDraw(); }, [saved, v0]); await sleep(60);
    }
  }
  check(drew === 0, 'none of 28 such drags draws a wire', { moved, drew, nothing });
  check(moved >= 24, '… and at least 24 move the view', { moved, drew, nothing });

  // a pin without a wire still takes a finger 22 px away, and so does one with a wire from 14 px
  await level(o, 'seq-4');
  await dbg(o, () => { SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'DFF', x: 480, y: 300 }], wires: [] }); SPICE.UI.debug.editor().fit(); }); await sleep(250);
  const q = await pinAt(o, 'X1', 'Q');
  check((await kind(o, { x: q.x + 22, y: q.y })) === 'pin:X1.Q', 'a free pin takes a finger 22 px away', await kind(o, { x: q.x + 22, y: q.y }));
  await dbg(o, () => { SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'DFF', x: 480, y: 300 }], wires: [{ id: 'w1', a: { comp: 'X1', pin: 'Q' }, b: { comp: 'OUT:Q3', pin: 'P' } }] }); }); await sleep(250);
  check((await kind(o, { x: q.x, y: q.y + 14 })) === 'pin:X1.Q', 'a pin with a wire takes a finger 14 px away', await kind(o, { x: q.x, y: q.y + 14 }));
  check(!/^pin/.test(await kind(o, { x: q.x, y: q.y + 19 })), '… and not 19 px away', await kind(o, { x: q.x, y: q.y + 19 }));
  await o.P.tap(q); await sleep(120);
  check((await kind(o, { x: q.x, y: q.y + 19 })) === 'pin:X1.Q', '… but with one end of a wire tapped the second tap has the whole 24 px', await kind(o, { x: q.x, y: q.y + 19 }));
  await o.done('hits');
}

// ------------------------------------------------------------------ clock
async function clock(browser) {
  section('clock: a finger on CLK');
  const o = await open(browser, PHONE);
  for (const id of ['seq-3', 'seq-5', 'seq-7']) {
    await level(o, id); await solution(o, id); await dbg(o, () => SPICE.UI.debug.editor().fit()); await sleep(250);
    const m = await dbg(o, () => { const e = SPICE.UI.debug.editor(), c = e.compById.get('IN:CLK'), q = e.worldToClient(c.x, c.y); return { x: q.x, y: q.y, s: e.scale }; });
    const at = [];
    for (const [dx, dy] of [[0, 0], [0, 9], [0, 11], [-12, 0], [-14, 8], [8, 9]]) at.push([dx, dy, await kind(o, { x: m.x + dx, y: m.y + dy })]);
    check(at.every(a => a[2] === 'comp:IN:CLK'), id + ', whole board (scale ' + m.s.toFixed(2) + '): a finger up to 11 px below and 14 px beside the middle of CLK presses it', at);
    const pin = await pinAt(o, 'IN:CLK', 'P');
    check((await kind(o, pin)) === 'pin:IN:CLK.P', id + ': its pin is still a pin', await kind(o, pin));
  }
  // a clock and a switch that are out of sight: their tags
  await level(o, 'seq-7'); await solution(o, 'seq-7'); await level(o, 'seq-7'); await sleep(250);
  const tags = await dbg(o, () => { const e = SPICE.UI.debug.editor(), b = e.canvas.getBoundingClientRect(); return (e._ioTags || []).map(t => ({ id: t.id, x: b.left + t.x + t.w / 2, y: b.top + t.y + t.h / 2, w: t.w })); });
  const tag = id => tags.find(t => t.id === id);
  const edges = await dbg(o, () => {
    const ed = SPICE.UI.debug.editor(), t = ed._ioTags.find(t => t.id === 'IN:CLK');
    if (!t) return false;
    const y = t.y + t.h / 2;
    return [t.x - 6, t.x + t.w + 6].every(x =>
      !ed._ioTagAt(x, y, false) && Math.abs(ed._ioTagAt(x, y, true)?.off - 6) < 0.01);
  });
  check(edges, 'a translated switch tag keeps the same touch margin on both edges and no extra mouse target');
  check(!!tag('IN:CLK') && !!tag('IN:EN'), 'seq-7 as it opens: CLK and EN have a tag at the edge', tags.map(t => t.id));
  if (tag('IN:EN')) {
    const a = await io(o); await o.P.tap(tag('IN:EN')); await sleep(120); const b = await io(o);
    check(a.in.EN === 0 && b.in.EN === 1, 'a tap on ‹ EN flips EN', [a.in, b.in]);
    await shot(o, 'tag-en');
    await o.P.tap(tag('IN:EN')); await sleep(120);
  }
  if (tag('IN:CLK')) {
    // LD=1, B=5: the press on the tag stores 5
    await dbg(o, () => { const S = SPICE.UI.debug.state(); SPICE.UI.debug.setInputs && SPICE.UI.debug.setInputs({ LD: 1, B2: 1, B0: 1 }); });
    const c = tag('IN:CLK');
    const cdp = await o.page.context().newCDPSession(o.page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: c.x, y: c.y, id: 0 }] }); await sleep(120);
    const down = await io(o);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await sleep(120);
    const up = await io(o);
    check(down.in.CLK === 1 && up.in.CLK === 0, '‹ CLK is 1 while the finger is down, and 0 after it', [down.in.CLK, up.in.CLK]);
  }
  // a run that stopped on a rising step leaves CLK at 1
  await level(o, 'seq-4');
  await dbg(o, () => { const L = SPICE.LEVELS.find(l => l.id === 'seq-4'), c = JSON.parse(JSON.stringify(L.solution)); c.wires = c.wires.filter(w => w.b.comp !== 'OUT:Q0' && w.a.comp !== 'OUT:Q0'); SPICE.UI.debug.setCircuit(c); });
  await sleep(200);
  await o.page.tap(T('run')); await sleep(700);
  const stood = await io(o);
  check(stood.in.CLK === 1, 'seq-4 without the lamp Q0: the run stops on a rising step, CLK stands at 1', stood.in);
  await dbg(o, () => SPICE.UI.debug.editor().fit()); await sleep(200);
  const D3 = await compAt(o, 'IN:D3'); await o.P.tap(D3); await sleep(120);
  const set = await io(o);
  await o.P.tap(await compAt(o, 'IN:CLK')); await sleep(200);
  const got = await io(o);
  check(got.in.CLK === 0 && got.out.Q3 === set.in.D3, 'D3 flipped: the first press on CLK stores it', [set, got]);
  await o.done('clock');
}

// ------------------------------------------------------------------ steps
async function stepsPart(browser) {
  section('steps: a run that fails late');
  const o = await open(browser, PHONE);
  await level(o, 'seq-4');
  const LV = await dbg(o, () => { const L = SPICE.LEVELS.find(l => l.id === 'seq-4'); const w = L.wrong.map((x, i) => ({ i, f: SPICE.runLevel(L, x.circuit).firstFail })); w.sort((a, b) => b.f - a.f); return { late: w[0], n: L.tests.length }; });
  check(LV.late.f >= 10, 'seq-4 has a wrong circuit that fails late (step ' + LV.late.f + ')', LV);
  await dbg(o, i => { const L = SPICE.LEVELS.find(l => l.id === 'seq-4'); SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(L.wrong[i].circuit))); }, LV.late.i); await sleep(200);
  await o.page.tap(T('run')); await sleep(700);
  const chip = () => dbg(o, () => { const c = document.querySelector('[data-testid=step-chip]'); if (!c || c.hidden || !c.getClientRects().length) return null; const r = c.getBoundingClientRect(), b = Array.from(c.querySelectorAll('button')).map(x => { const q = x.getBoundingClientRect(); return { w: Math.round(q.width), h: Math.round(q.height), off: x.disabled }; }); return { text: c.textContent, bad: c.classList.contains('bad'), l: r.left, r: r.right, b }; });
  const c0 = await chip();
  check(c0 && c0.text.replace(/\s/g, '') === '‹第' + LV.late.f + '步›' && c0.bad, 'after the run the board says which step it stands on, in red', c0);
  check(c0 && c0.b.every(x => x.w >= 40 && x.h >= 40), 'its three buttons are 40 px and more', c0 && c0.b);
  check(c0 && c0.r <= 390 && c0.l > 60, '… and it lies at the right end of the status line', c0);
  await shot(o, 'step-chip');
  const st = () => io(o);
  const f = LV.late.f;
  await o.page.tap(T('step-prev')); await sleep(200);
  const c1 = await chip(), s1 = await st();
  const want1 = await dbg(o, k => SPICE.LEVELS.find(l => l.id === 'seq-4').tests[k].inputs, f - 1);
  check(c1 && c1.text.indexOf('第 ' + (f - 1) + ' 步') >= 0 && !c1.bad, '‹ goes to the step before', c1);
  check(Object.keys(want1).every(n => (s1.in[n] || 0) === (want1[n] || 0)), '… with its switches', [s1.in, want1]);
  await o.page.tap(T('step-next')); await sleep(200); await o.page.tap(T('step-next')); await sleep(200);
  const c2 = await chip();
  check(c2 && c2.text.indexOf('第 ' + (f + 1) + ' 步') >= 0, '› goes on past the failing step', c2);
  await o.page.tap(T('step-at')); await sleep(350);
  const inView = k => dbg(o, k => { const tr = document.querySelector('[data-testid=truth-row-' + k + ']'), box = document.querySelector('.p-info .scroll'); if (!tr || !tr.getClientRects().length) return null; const a = tr.getBoundingClientRect(), b = box.getBoundingClientRect(); return { top: a.top, bottom: a.bottom, t: b.top, b: Math.min(b.bottom, innerHeight), ok: a.top >= b.top && a.bottom <= Math.min(b.bottom, innerHeight) }; }, k);
  const v = await inView(f + 1);
  check(v && v.ok, 'a tap on 「第 ' + (f + 1) + ' 步」 opens 任务 with that row in view', v);
  await tab(o, 'main');
  await dbg(o, () => SPICE.UI.debug.editor().fit()); await sleep(150);
  await o.P.tap(await compAt(o, 'IN:LD')); await sleep(200);
  check((await chip()) === null, 'a switch takes the board off the steps: the chip goes', await chip());
  // the red dot
  await dbg(o, () => { document.querySelector('.p-info .scroll').scrollTop = 0; });
  await o.page.tap(T('run')); await sleep(700);
  check(await dbg(o, () => document.querySelector('.lv-tabs .tab-info').classList.contains('alert')), 'a failed run puts the red dot on 任务');
  await tab(o, 'info');
  const vf = await inView(f);
  check(vf && vf.ok, 'the red dot leads to the failing row (step ' + f + ')', vf);
  await shot(o, 'red-row');
  await tab(o, 'main');

  // the head of the table: 期望 实际 under every output, over the two halves of its column
  for (const id of ['seq-1', 'seq-4', 'seq-7']) {
    await level(o, id); await tab(o, 'info');
    const h = await dbg(o, () => {
      const tt = document.querySelector('table.tt-steps'), rows = Array.from(tt.tHead.rows), mid = e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; };
      const names = Array.from(rows[0].querySelectorAll('th.out')), words = Array.from(rows[1].querySelectorAll('th.st-ea')), body = Array.from(tt.tBodies[0].rows[0].querySelectorAll('td.st-out'));
      return { names: names.map(e => e.textContent), words: words.map(e => Array.from(e.children).map(s => s.textContent).join('|')),
        off: words.map((w, i) => Array.from(w.children).map((s, k) => Math.abs(mid(s) - mid(body[i].querySelector(k ? '.a' : '.e')))).concat(Math.abs(mid(names[i]) - mid(w)))),
        cut: Array.from(tt.tHead.querySelectorAll('th')).filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), wide: tt.scrollWidth > tt.parentNode.clientWidth + 1 };
    });
    const outs = await dbg(o, id => { const L = SPICE.LEVELS.find(l => l.id === id), s = []; L.outputs.forEach(n => { const g = (L.groups || []).find(g => g.bits.includes(n)); const x = g ? g.name : n; if (!s.includes(x)) s.push(x); }); return s; }, id);
    check(JSON.stringify(h.names) === JSON.stringify(outs) && h.words.length === outs.length && h.words.every(w => w === '期望|实际'), id + ': the head names ' + outs.join(', ') + ', each over its own 期望 实际', h);
    check(h.off.every(a => a.every(x => x < 1.6)), id + ': every word stands over its values', h.off);
    check(!h.cut.length && !h.wide, id + ': nothing in the head is cut', h);
    await shot(o, 'head-' + id);
    await tab(o, 'main');
  }

  // a lamp of a number without a wire
  await level(o, 'seq-4');
  await dbg(o, () => { const L = SPICE.LEVELS.find(l => l.id === 'seq-4'), c = JSON.parse(JSON.stringify(L.solution)); c.wires = c.wires.filter(w => w.b.comp !== 'OUT:Q0' && w.a.comp !== 'OUT:Q0'); SPICE.UI.debug.setCircuit(c); }); await sleep(200);
  const live = await dbg(o, () => document.querySelector('.live-chip').textContent.replace(/\s+/g, ' '));
  check(/Q=\?/.test(live) && /Q0 没接导线/.test(live), 'seq-4 without the lamp Q0: the status line names it', live);
  await o.page.tap(T('run')); await sleep(500);
  const msg = await dbg(o, () => document.querySelector('[data-testid=fail-message] .d').textContent);
  check(/Q0 应为 [01]，实际悬空/.test(msg) && !/未知/.test(msg), '… and so does the message of the run', msg);
  await level(o, 'seq-7');
  const l7 = await dbg(o, () => { SPICE.UI.debug.setCircuit({ comps: [], wires: [] }); return document.querySelector('.live-chip').textContent.replace(/\s+/g, ' '); });
  check(/ACC=悬空/.test(l7) && /Z=悬空/.test(l7) && !/=Z/.test(l7), 'seq-7, empty board: the status line says 悬空, not Z (a lamp of this level is called Z)', l7);
  await o.done('steps');
}

// ------------------------------------------------------------------ undo
async function undo(browser) {
  section('undo: a wire that breaks the board, and 清空');
  const o = await open(browser, PHONE);
  await level(o, 'seq-7'); await solution(o, 'seq-7');
  const w0 = await wires(o);
  // two outputs joined by hand (on the board: X8.Y and X9.Y are the outputs of two OR gates)
  const two = await dbg(o, () => { const c = SPICE.UI.debug.getCircuit(), g = c.comps.filter(k => /^(OR|NOR|NOT|MUX)$/.test(k.type)); return [g[0].id, g[1].id]; });
  await o.P.tap(await (async () => { await dbg(o, () => SPICE.UI.debug.editor().fit()); await sleep(200); return pinAt(o, two[0], 'Y'); })()); await sleep(120);
  await o.P.tap(await pinAt(o, two[1], 'Y')); await sleep(250);
  const w1 = await wires(o), t1 = await toast(o);
  const sel = await dbg(o, () => { const e = SPICE.UI.debug.editor(); return { sel: e.selection, last: e.wires[e.wires.length - 1].id }; });
  check(w1.length === w0.length + 1, 'two outputs are joined', [w0.length, w1.length]);
  check(sel.sel && sel.sel.kind === 'wire' && sel.sel.id === sel.last, 'the new wire is selected', sel);
  check(t1 && /出错/.test(t1.text) && t1.button === '撤销', '… and a message offers 撤销', t1);
  await shot(o, 'bad-wire');
  await o.page.tap('.toast button'); await sleep(250);
  check(JSON.stringify(await wires(o)) === JSON.stringify(w0), '撤销 takes this wire away and no other', (await wires(o)).length);
  check(await dbg(o, () => SPICE.UI.debug.state().outputs != null && !document.querySelector('.live-chip .bad')), 'the error is gone');
  // the next wire that is fine has no message
  await dbg(o, () => { const c = SPICE.UI.debug.getCircuit(); c.wires.pop(); SPICE.UI.debug.setCircuit(c); }); await sleep(150);
  check((await toast(o)) === null, 'no message without an error', await toast(o));

  await level(o, 'seq-6'); await solution(o, 'seq-6');
  const full = await wires(o);
  await o.page.tap(T('clear')); await sleep(300);
  check((await wires(o)).length === 0, '清空 clears the board', (await wires(o)).length);
  const v = await dbg(o, () => { const e = SPICE.UI.debug.editor(), cv = e.canvas.getBoundingClientRect(); return ['IN:A', 'OUT:DO0'].map(id => { const c = e.compById.get(id), q = e.worldToClient(c.x, c.y); return q.x > cv.left && q.x < cv.right && q.y > cv.top && q.y < cv.bottom; }); });
  check(v.every(Boolean), '… and shows its switches and lamps again', v);
  await sleep(6500);
  const t2 = await toast(o);
  check(t2 && t2.button === '撤销', '撤销 is still there after 6.8 s', t2);
  await o.page.tap('.toast button'); await sleep(300);
  check(JSON.stringify((await wires(o)).slice().sort()) === JSON.stringify(full.slice().sort()), '… and brings all ' + full.length + ' wires back', (await wires(o)).length);
  await o.page.tap(T('clear')); await sleep(300);
  await o.page.tap(T('palette-MUX')); await sleep(300);
  check(!!(await toast(o)), 'after the first change the offer stays a little', await toast(o));
  await sleep(5400);
  check((await toast(o)) === null, '… and goes 5 s after it', await toast(o));
  await o.done('undo');
}

// ------------------------------------------------------------------ room
async function room(browser) {
  section('room: the goal, the status line and the switches when a level opens');
  for (const [size, whole] of [[PHONE, true], [{ w: 390, h: 664 }, false], [{ w: 375, h: 553 }, false], [{ w: 360, h: 640 }, false]]) {
    const at = size.w + 'x' + size.h, o = await open(browser, size);
    const ids = await dbg(o, () => SPICE.LEVELS.filter(l => l.mode !== 'stage' && l.mode !== 'analog').map(l => l.id)), under = [], one = [], short = [];
    for (const id of ids) {
      await dbg(o, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id); await sleep(90);
      const r = await dbg(o, () => {
        const e = SPICE.UI.debug.editor(), box = q => document.querySelector(q).getBoundingClientRect(), g = box('.goal-chip'), c = box('.live-chip');
        // A CPU program shows the current beat in its own row. A hidden live chip has an empty rect at (0,0).
        const hid = e.comps.filter(k => k.type === 'IN' || k.type === 'OUT').map(k => {
          const q = e.worldToClient(k.x, k.y), s = 20 * e.scale;
          const covered = r => r.width && r.height && q.x + s > r.left && q.x - s < r.right
            ? Math.min(q.y + s, r.bottom) - Math.max(q.y - s, r.top) : 0;
          return [k.id, Math.max(covered(g), covered(c))];
        }).filter(k => k[1] > 1);
        return { hid, one: document.querySelector('.goal-chip').matches('.one, [aria-expanded="false"]'), rows: g.height };
      });
      if (r.hid.length) under.push(id + ' ' + JSON.stringify(r.hid));
      if (r.one) { one.push(id); if (r.rows > 40) short.push(id + ' ' + r.rows); }
    }
    check(!under.length, at + ': no switch or lamp under the goal or the status line in ' + ids.length + ' levels', under);
    if (whole) check(!one.length, at + ': every goal is there in full', one);
    else {
      check(one.includes('seq-7') && one.length < ids.length, at + ': long goals use a single expandable row', one);
      check(!short.length, '… and that is one row', short);
      await level(o, 'seq-7');
      const chip = o.page.locator('.goal-chip');
      await chip.tap();
      const open = await dbg(o, () => {
        const e = document.querySelector('.goal-copy'), r = e.getBoundingClientRect();
        return e.parentNode.getAttribute('aria-expanded') === 'true' && e.scrollHeight <= e.clientHeight + 1 &&
          e.contains(document.elementFromPoint(r.x + r.width / 2, r.bottom - 4));
      });
      check(open, at + ': the entire goal is visible after tapping');
      const t = await dbg(o, () => [document.querySelector('.goal-chip').textContent, SPICE.LEVELS.find(l => l.id === 'seq-7').goal]);
      await tab(o, 'info');
      const full = await dbg(o, () => { const e = document.querySelector('.goal .txt'); return e && e.getClientRects().length ? e.textContent : ''; });
      check(full.replace(/\s/g, '') === t[1].replace(/\s/g, ''), '… the 任务 tab has the whole goal of seq-7', [full, t[1]]);
      await shot(o, 'room-' + at);
      await tab(o, 'main');
      check((await chip.getAttribute('aria-expanded')) === 'false', at + ': switching tabs closes the goal');
      await chip.tap();
      await o.page.setViewportSize({ width: 1024, height: 600 }); await sleep(240);
      check(await chip.evaluate(e => e.parentNode.classList.contains('board-bar') &&
        !e.hasAttribute('aria-expanded') && e.getBoundingClientRect().bottom <=
        document.querySelector('.canvas-wrap').getBoundingClientRect().top), at + ': widening returns the goal to the tab row');
      await o.page.setViewportSize({ width: size.w, height: size.h }); await sleep(240);
      check(await chip.evaluate(e => e.parentNode.classList.contains('canvas-wrap') &&
        e.getAttribute('aria-expanded') === 'false'), at + ': shrinking puts the folded goal back on the board');
    }
    await o.done('room ' + at);
  }
}

(async () => {
  const PARTS = { guide, hits, clock, steps: stepsPart, undo, room };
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
