#!/usr/bin/env node
// SPICE — tier 8 「微处理器（汇编）」 (cpu-1 … cpu-7) played by hand in the built game (docs/CONTRACT.md §16).
//   node build.js && NODE_PATH=$(npm root -g) node tests/e2e-cpu.js [cpu-1 cpu-5 …] [--size=desktop,laptop,phone,phone664,phone553] [--shots=<folder>] [-v]
// Every press is a real pointer: the mouse at 1440×900 and 1366×650, one finger at 390×844, 390×664 and 375×553
// (tests/fixtures/board-driver.js). For each level:
//   its guide followed as the bubbles say; a run of what stands there then, or of an empty board: the red card says why;
//   from 清空 to the result card with ★★★ by hand; the verdict within 2 s; no errors in the console.
'use strict';
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { sleep, dbg, waitFor, pointer, hands, build } = require('./fixtures/board-driver.js');
const SPICE = require('../src/logic.js'); require('../src/levels.js');

const BASE = pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlockall=1&nostory=1';
const ARG = process.argv.slice(2), VERBOSE = ARG.includes('-v'), opt = (n) => (ARG.find((a) => a.startsWith('--' + n + '=')) || '').split('=')[1];
const ONLY = ARG.filter((a) => /^cpu-/.test(a)), SHOTS = opt('shots');
const LEVELS = SPICE.LEVELS.filter((l) => l.tier === 'cpu' && (!ONLY.length || ONLY.includes(l.id)));
const SIZES = require('./fixtures/stage-sizes.js').sizes
  .filter((s) => !opt('size') || opt('size').split(',').includes(s.tag));
const T = (id) => '[data-testid="' + id + '"]', I = SPICE.isa;

let passed = 0; const failures = [];
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  const line = msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 600) : '');
  failures.push(line); console.log('  FAIL ' + line);
  return false;
}
const state = (page) => dbg(page, () => { const s = SPICE.UI.debug.state(); return { tutorial: s.tutorial, running: s.running, last: s.lastResult, result: s.result }; });
async function shot(o, name) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await o.page.screenshot({ path: path.join(SHOTS, name + '-' + o.size.tag + '.png') }); } }
/** The middle of an element pressed by the finger or the mouse; it has to be in view and on top. */
async function press(o, sel) {
  const loc = o.page.locator(sel);
  try { await loc.scrollIntoViewIfNeeded({ timeout: 4000 }); } catch (e) { throw new Error(sel + ' is not on the screen'); }
  const b = await loc.boundingBox(), p = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const free = await dbg(o.page, ([sel, p]) => { const e = document.querySelector(sel), t = document.elementFromPoint(p.x, p.y); return !!t && (e.contains(t) || t.contains(e)); }, [sel, p]);
  if (!free) throw new Error(sel + ' is covered');
  if (o.size.touch && sel !== T('fail-close') && (b.height < 38 || b.width < 26)) o.small.add(sel.replace(/\d+/g, 'n') + ' ' + Math.round(b.width) + '×' + Math.round(b.height));
  await o.P.tap(p);
  await sleep(40);
}
async function runTests(o) {
  const t0 = Date.now();
  await press(o, T('run'));
  const came = await waitFor(o.page, () => { const s = SPICE.UI.debug.state(), f = document.querySelector('[data-testid=fail-message]'); return !s.running && !!s.lastResult && (s.result || (f && !f.hidden)); }, null, 15000);
  const last = came ? (await state(o.page)).last : null;
  return { last, ms: Date.now() - t0, words: await dbg(o.page, () => { const f = document.querySelector('[data-testid=fail-message]'); return f && !f.hidden ? f.textContent : ''; }) };
}
const pin = (s) => { const i = s.lastIndexOf('.'); return { comp: s.slice(0, i), pin: s.slice(i + 1) }; };
const visible = (page, sel) => page.locator(sel).first().isVisible();

// ---------------------------------------------------------------- the program levels: a word put into the list, card by card
/** Whatever half of the phone's view the button stands in, first that half. */
async function half(o, which) { const b = T('asm-mode-' + which); if (await visible(o.page, b) && (await o.page.locator(b).getAttribute('aria-pressed')) !== 'true') await press(o, b); }
async function count(o, to) {   // the number box: − or ＋, whichever is nearer
  const now = async () => +(await o.page.locator(T('asm-number')).textContent()).replace('#', '');
  let v = await now();
  if (v === to && !(await o.page.locator(T('asm-number')).getAttribute('class')).includes('on')) await press(o, T('asm-number'));
  for (let i = 0; i < 16 && v !== to; i++) { await press(o, T(((to - v + 16) % 16) <= 8 ? 'asm-more' : 'asm-less')); v = await now(); }
}
/** The operands of the line just put in: a jump waits for its line, a line that is on the list already gets a tap, a later one ＋. */
async function dress(o, k, w) {
  const x = I.split(w), args = I.BY_NAME.get(x.name).args;
  if (I.isJump(w)) { if (x.n <= k + 1) await press(o, T('asm-line-' + x.n)); else await count(o, x.n); return; }
  if (args[0] === 'd') await press(o, T('asm-d-R' + x.d));
  if (/x/.test(args)) { if (x.num) await count(o, x.n); else await press(o, T('asm-s-R' + x.s)); }
}
async function program(o, words) {
  await half(o, 'edit');
  for (let k = 0; k < words.length; k++) { await press(o, T('asm-card-' + I.split(words[k]).name)); await dress(o, k, words[k]); }
}

// ---------------------------------------------------------------- the guide: what each bubble asks for
const WIRES = { 'cpu-1': [['IN:OP2.P', 'X1.A'], ['X1.Y', 'XALU.F1']], 'cpu-2': [['X1.Q', 'OUT:LINE.P'], ['IN:CLK.P', 'X1.CLK']] };
async function bits(o, id, line) {   // the twelve switches of the program store; on a phone they may be folded to their caption
  if (await visible(o.page, T('rom-fold')) && (await o.page.locator(T('rom-fold')).getAttribute('aria-expanded')) === 'false') await press(o, T('rom-fold'));
  const lv = LEVELS.find((l) => l.id === id), want = lv.solution.data.XROM[line];
  const now = await dbg(o.page, (k) => SPICE.UI.debug.getCircuit().data?.XROM?.[k], line) ?? lv.data.XROM[line];
  for (let b = 0; b < 12; b++) if (((want ^ now) >> (11 - b)) & 1) await press(o, T('rom-bit-' + b));
}
async function follow(o, lv) {
  const { page } = o, H = hands(page, o.P), n = lv.tutorial.length;
  for (let i = 0; i < n; i++) {
    const step = lv.tutorial[i], at = lv.id + ' ' + o.size.tag + ' bubble ' + (i + 1) + ' 「' + step.text.slice(0, 10) + '…」';
    if (!check(await waitFor(page, (i) => { const t = SPICE.UI.debug.state().tutorial; return !!t && t.index === i; }, i, 6000), at + ' comes', (await state(page)).tutorial)) return;
    await sleep(700);
    const f = await dbg(page, (t) => { const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(); return { r: t && SPICE.UI.debug.targetRect(t), b: [b.left, b.top, b.right, b.bottom], w: innerWidth, h: innerHeight }; }, step.target);
    check(!step.target || (f.r && f.r.w > 0 && f.r.x >= -1 && f.r.y >= -1 && f.r.x + f.r.w <= f.w + 1), at + ': its target ' + step.target + ' is on the screen', f.r);
    check(f.b[0] >= -0.5 && f.b[1] >= -0.5 && f.b[2] <= f.w + 0.5 && f.b[3] <= f.h + 0.5, at + ': the bubble is whole', f.b);
    await shot(o, lv.id + '-guide-' + (i + 1));
    const m = /^(\w+):?(.*)$/.exec(step.until);
    if (m[1] === 'next') await press(o, T('tutorial-next'));
    else if (m[1] === 'placed') await press(o, T('palette-' + m[2]));
    else if (m[1] === 'wire') { const e = /^(.+)-([^-]+)$/.exec(m[2]); await H.wire(pin(e[1]), pin(e[2])); }
    else if (m[1] === 'wired') for (const [a, b] of WIRES[lv.id]) { await H.wire(pin(a), pin(b)); await sleep(500); }
    else if (m[1] === 'data') await bits(o, lv.id, +m[2].split('.')[1]);
    else if (m[1] === 'ran') { o.first = await runTests(o); }
    else if (m[1] === 'stepped') for (let k = 0; k < +m[2]; k++) { await press(o, T('beat-step')); await sleep(120); }
    else if (step.until === 'work:line:0:MOV') await press(o, T('asm-card-MOV'));
    else if (step.until === 'work:word:0:MOV R2,#3') { await press(o, T('asm-d-R2')); await count(o, 3); }
    else if (step.until === 'work:word:1:OUT #5') { await press(o, T('asm-card-OUT')); await count(o, 5); }
    else if (step.until === 'work:word:2:SUB R2,#1') { await press(o, T('asm-card-SUB')); await press(o, T('asm-d-R2')); await count(o, 1); }
    else if (step.until === 'work:word:3:JZ 5') { await press(o, T('asm-card-JZ')); await count(o, 5); }
    else if (step.until === 'work:word:4:JMP 1') {
      await press(o, T('asm-card-JMP'));
      const ready = await waitFor(page, () => {
        const line = document.querySelector('[data-testid=asm-line-1]'), r = line.getBoundingClientRect();
        return SPICE.UI.debug.state().tutorial?.target === 'line:1' && line.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
      }, null, 2000);
      check(ready, at + ': the guide points at row 1, visible without scrolling');
      await shot(o, lv.id + '-jump');
      await press(o, T('asm-line-1'));
    }
    else check(false, at + ': unknown kind of step', step.until);
  }
  check(await waitFor(page, () => !document.querySelector('[data-testid=tutorial]')), lv.id + ' ' + o.size.tag + ': the guide is gone after its last bubble');
  check(!H.misses.length, lv.id + ' ' + o.size.tag + ': every wire of the guide landed', H.misses);
}

(async () => {
  const browser = await chromium.launch();
  for (const size of SIZES) for (const lv of LEVELS) {
    const name = lv.id + ' ' + size.tag, t0 = Date.now(); console.log('# ' + name + ' 「' + lv.title + '」');
    const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.touch && SHOTS ? 2 : 1 }, size.touch ? { hasTouch: true, isMobile: true } : {}));
    const page = await ctx.newPage(), bad = [], o = { page, size, small: new Set() };
    page.on('pageerror', (e) => bad.push(String(e && e.stack || e).slice(0, 300)));
    page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text().slice(0, 300)); });
    try {
      await page.goto(BASE); await page.waitForSelector(T('title-screen'), { timeout: 20000 });
      o.P = await pointer(page, !!size.touch);
      const guide = lv.tutorial.length > 0;
      await dbg(page, ([id, g]) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: g }); }, [lv.id, guide]);
      await page.waitForSelector(T('level-screen')); await sleep(400);
      if (guide) { await page.waitForSelector(T('tutorial'), { timeout: 5000 }); await follow(o, lv); }
      // what stands there does not do yet: the red card says why
      const first = o.first || await runTests(o);
      check(first.last && !first.last.passed && first.words.length > 12, name + ': a run that fails says why: ' + first.words.slice(0, 80), first);
      await sleep(250); await shot(o, lv.id + '-red');
      if (await visible(page, T('fail-close'))) await press(o, T('fail-close'));
      // from nothing to ★★★
      if (await page.locator(T('clear')).isVisible()) { await press(o, T('clear')); await sleep(200); }
      if (await visible(page, T('tutorial-skip'))) {
        await press(o, T('tutorial-skip'));
        check(!(await state(page)).tutorial, name + ': the restarted guide can be dismissed');
      }
      if (await visible(page, '.lv-tabs .tab-main') && !await visible(page, T('run'))) await press(o, '.lv-tabs .tab-main');
      if (lv.mode === 'stage') {
        await program(o, lv.solution.rom);
        const got = await dbg(page, () => SPICE.UI.debug.getCircuit().work.rom);
        check(JSON.stringify(got) === JSON.stringify(lv.solution.rom), name + ': the program made by hand is the one meant', got.map((w) => I.show(w)).join(' / '));
        const text = await page.locator(T('netlist-input')).inputValue();
        check(text.trim() === SPICE.Stage.toText(lv, SPICE.Stage.circuitOf(lv.solution)).body.trim(), name + ': the text beside it says the same', text);
      } else {
        const r = await build(page, o.P);
        check(!r.misses.length, name + ': ' + r.parts + ' parts and ' + r.wires + ' wires by hand, each where it was meant', r.misses.slice(0, 4));
        if (lv.open) await bits(o, lv.id, lv.open.XROM[0]);
      }
      await shot(o, lv.id + '-built');
      const v = await runTests(o);
      check(v.last && v.last.passed && v.last.stars === 3, name + ': 「运行测试」 gives ★★★', [v.last, v.words]);
      check(v.ms <= 2600, name + ': the verdict in ' + v.ms + ' ms');
      check(await page.locator(T('result-pass')).isVisible(), name + ': the result card stands');
      await sleep(900); await shot(o, lv.id + '-result');
      check(!o.small.size, name + ': every button is big enough for a finger', [...o.small]);
      check(!bad.length, name + ': no errors in the console', bad.slice(0, 3));
    } catch (e) { check(false, name + ' threw: ' + String(e && e.stack || e).slice(0, 700)); await shot(o, lv.id + '-threw'); }
    await ctx.close();
    console.log('  ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  await browser.close();
  console.log('e2e-cpu: ' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) { console.log(failures.map((f) => '  - ' + f).join('\n')); process.exit(1); }
})();
