#!/usr/bin/env node
// SPICE — tier 11 「多核与存储层次」 (mc-1 … mc-4, the stage 「lanes」) played by hand in the built game (docs/DESIGN-v21-mc.md).
//   node build.js && NODE_PATH=$(npm root -g) node tests/e2e-mc.js [mc-1 mc-3 …] [--size=phone|desktop|low] [--shots=<folder>] [-v]
// Every press is a real pointer: the mouse at 1440×900, one finger at 390×844; --size=low: a phone with the bars of its browser,
// 390×664, where the stage scrolls under its strip. For each level:
//   its guide followed as the bubbles say; a run of what stands there then, and of the start: the red card says why;
//   from 重来 by taps alone to the result card with ★★★; the text beside it; the verdict within 2 s;
//   every word whole, 12 px or more and in its box, every button 44 px high on the phone; no errors in the console.
'use strict';
const fs = require('fs'), path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { sleep, dbg, waitFor, pointer } = require('./fixtures/board-driver.js');
const SPICE = require('../src/logic.js'); require('../src/levels.js');

const BASE = pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href + '?unlock=all&nostory=1';
const ARG = process.argv.slice(2), VERBOSE = ARG.includes('-v'), opt = (n) => (ARG.find((a) => a.startsWith('--' + n + '=')) || '').split('=')[1];
const ONLY = ARG.filter((a) => /^mc-/.test(a)), SHOTS = opt('shots');
const LEVELS = SPICE.LEVELS.filter((l) => l.tier === 'mc' && (!ONLY.length || ONLY.includes(l.id)));
const SIZES = require('./fixtures/stage-sizes.js').sizes.filter(s => !opt('size') || opt('size').replace('low', 'phone664').split(',').includes(s.tag));
const T = (id) => '[data-testid="' + id + '"]', D = (id) => '.lanes [data-id="' + id + '"]';

// The taps from the start to ★★★ (design document §6), and what the guide asks for on the way
const TAPS = {
  'mc-1s1': 'cut:0 cut:1 cut:2 by:1 row:2 up row:5 up',
  'mc-1s2': 'cut:0 cut:1 cut:2 by:1 row:2 up row:5 up up row:6 up',
  'mc-2s1': 'brush:t bit:L1:5 bit:L1:4 bit:L1:3 bit:L1:2 bit:L2:5 bit:L2:2 brush:i bit:L2:4 bit:L2:3 brush:o bit:L1:1 bit:L1:0 bit:L2:1 bit:L2:0',
  'mc-2s2': 'brush:i bit:L1:5 bit:L2:5 bit:L2:2 brush:t bit:L1:4 bit:L1:3 bit:L1:2 bit:L1:1 bit:L2:4 bit:L2:3 brush:o bit:L1:0 bit:L2:1 bit:L2:0',
  'mc-3s1': 'cell:I.write say:inv+wb cell:S.write say:inv+wb',
  'mc-3s2': 'cell:I.write say:inv to:M cell:S.write say:inv to:M cell:M.get say:wb to:S cell:M.inv to:I',
  'mc-4s1': 'brush:0 block:6 block:10 brush:1 block:8 block:14 brush:2 block:18 ask:0 ask:2 ask:2 ask:5 ask:5 ask:5',
  'mc-4s2': 'brush:1 block:2 brush:3 block:10 brush:5 block:14 block:17 ask:0 ask:3 ask:3 ask:4 ask:4 ask:5 ask:5 ask:5 ask:5 turn',
  'mc-1': 'cut:0 cut:1 cut:2 by:1 row:4 up up up row:5 up up row:6 up',
  'mc-2': 'brush:i bit:L1:5 bit:L2:5 bit:L2:4 brush:t bit:L1:4 bit:L1:3 bit:L1:2 bit:L1:1 bit:L2:3 bit:L2:2 brush:o bit:L1:0 bit:L2:1',
  'mc-3': 'cell:I.write say:inv to:M cell:S.write say:inv to:M cell:S.inv to:I cell:M.get say:wb to:S cell:M.inv to:I',
  'mc-4': 'brush:0 block:6 block:10 brush:1 block:2 block:8 block:14 brush:4 block:16 block:17 ask:5',
};
const GUIDE = {
  'mc-1': { 1: 'cut:0', 2: 'cut:1 cut:2', 4: 'by:0', 5: 'row:2' },
  'mc-2': { 1: 'brush:o bit:L1:1', 2: 'brush:t bit:L1:5 bit:L1:4 bit:L1:3 bit:L1:2', 3: 'chart' },
  'mc-3': { 1: 'chart' },
  'mc-4': { 1: 'brush:1 block:2' },
};
const AFTER = {
  'mc-1s1': '花了 32 拍', 'mc-1s2': '花了 32 拍', 'mc-2s1': '频率第 1 页', 'mc-2s2': '电池第 40 页',
  'mc-3s1': '电池铺改成了 2', 'mc-3s2': '跑了 99 拍', 'mc-4s1': '分到了 8 格', 'mc-4s2': '全图用了 38 秒',
  'mc-1': 'ADD R1,R0 需要的 R0 还没存进寄存器', 'mc-2': '第 2 次要电池第 36 页', 'mc-3': '电池铺改成了 0，可是仓库念自己的小抄本，念到的还是 3', 'mc-4': '地下室分到了 7 格' };

let passed = 0; const failures = [];
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  const line = msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)).slice(0, 700) : '');
  failures.push(line); console.log('  FAIL ' + line);
  return false;
}
const state = (page) => dbg(page, () => { const s = SPICE.UI.debug.state(); return { tutorial: s.tutorial, running: s.running, last: s.lastResult, result: s.result }; });
const workNow = (page) => dbg(page, () => SPICE.UI.debug.getCircuit().work);
async function shot(o, name) { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await o.page.screenshot({ path: path.join(SHOTS, name + '-' + o.size.tag + '.png') }); } }
/** The middle of an element (a lane: its name) pressed by the finger or the mouse; it has to be on the screen and on top. */
async function press(o, sel) {
  const loc = o.page.locator(sel);
  await dbg(o.page, (sel) => { const e = document.querySelector(sel), x = document.querySelector('.lanes[data-low]'), s = document.querySelector('.ln-strip'); if (!e || !x || !x.contains(e) || s.contains(e)) return; const r = e.getBoundingClientRect(), top = x.getBoundingClientRect().top + 4, low = s.getBoundingClientRect().top - 4; if (r.bottom > low) x.scrollTop += r.bottom - low; else if (r.top < top) x.scrollTop -= top - r.top; }, sel);      // what a finger does first there
  const b = await loc.boundingBox({ timeout: 4000 }).catch(() => null);
  if (!b) throw new Error(sel + ' is not on the screen');
  const lane = /"row:/.test(sel), p = { x: b.x + (lane ? 40 : b.width / 2), y: b.y + b.height / 2 };
  const free = await dbg(o.page, ([sel, p]) => { const e = document.querySelector(sel), t = document.elementFromPoint(p.x, p.y); return !!t && (e.contains(t) || t.contains(e) || t === e.closest('.ln-plot') || !!(e.closest('.ln-plot') && e.closest('.ln-plot').contains(t))); }, [sel, p]);
  if (!free) throw new Error(sel + ' is covered');
  if (o.size.touch && !lane && !/fail-close|tutorial-next/.test(sel) && (b.height < 43.5 || b.width < 38)) o.small.add(sel.replace(/\d+/g, 'n') + ' ' + Math.round(b.width) + '×' + Math.round(b.height));
  await o.P.tap(p);
  await sleep(45);
}
async function taps(o, list) {
  for (const id of list.split(' ')) {
    await press(o, D(id));
    // A changed bus order slides across the other targets before a player can tap the next one.
    if (id.startsWith('ask:')) await o.page.locator('.lanes').evaluate(el =>
      Promise.allSettled(el.getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === 1).map(a => a.finished)));
  }
}
async function runTests(o, name) {
  const t0 = Date.now();
  await press(o, T('run'));
  if (name) { await sleep(620); await shot(o, name); }
  const came = await waitFor(o.page, () => { const s = SPICE.UI.debug.state(), f = document.querySelector('[data-testid=fail-message]'); return !s.running && !!s.lastResult && (s.result || (f && !f.hidden)); }, null, 15000);
  const last = came ? (await state(o.page)).last : null;
  return { last, ms: Date.now() - t0, words: await dbg(o.page, () => { const f = document.querySelector('[data-testid=fail-message]'); return f && !f.hidden ? f.textContent : ''; }) };
}
/** Every word of the stage: 12 px or more, whole, inside its box and on the screen. */
const words = (page) => dbg(page, () => {
  const box = document.querySelector('.lanes'), host = box.getBoundingClientRect(), bad = [], plot = box.querySelector('.ln-plot').getBoundingClientRect(), lead = parseFloat(getComputedStyle(box).getPropertyValue('--lead'));
  const walk = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const s = n.nodeValue.trim(), e = n.parentElement; if (!s || !e.getClientRects().length) continue;
    const r = document.createRange(); r.selectNodeContents(n); const q = r.getBoundingClientRect(), px = parseFloat(getComputedStyle(e).fontSize);
    const lane = e.closest('.ln-lane'), room = lane ? { left: plot.left, right: plot.left + lead + 1, top: lane.getBoundingClientRect().top, bottom: lane.getBoundingClientRect().bottom } : (e.closest('.ln-chip, .ln-opt, .ln-lead, .ln-bar, .ln-strip, .ln-plot, .ln-head') || box).getBoundingClientRect();
    if (px < 12) bad.push(s + ' is ' + px + ' px');
    if (box.hasAttribute('data-low') && (q.top < host.top || q.bottom > host.bottom)) {
      if (q.top + box.scrollTop < host.top - 1 || q.bottom + box.scrollTop > host.top + box.scrollHeight + 1) bad.push(s + ' cannot be scrolled into view');
      continue;
    }
    if (q.left < room.left - 0.6 || q.right > room.right + 0.6 || q.top < room.top - 1.5 || q.bottom > room.bottom + 1.5) bad.push(s + ' leaves its box by ' + [room.left - q.left, q.right - room.right, room.top - q.top, q.bottom - room.bottom].map((x) => x.toFixed(1)));
    if (q.left < host.left || q.right > host.right || q.bottom > host.bottom + 0.5) bad.push(s + ' leaves the stage');
  }
  const strip = box.querySelector('.ln-strip').getBoundingClientRect(); if (strip.bottom > host.bottom + 0.5) bad.push('the strip leaves the stage by ' + (strip.bottom - host.bottom));
  if (plot.height < 90) bad.push('the chart is ' + Math.round(plot.height) + ' px high');
  return bad;
});
async function lookAt(o, what) { const bad = await words(o.page); check(!bad.length, what + ': every word is whole and 12 px or more', bad.slice(0, 5)); }

/** The guide, bubble by bubble: its target is on the screen, the bubble is whole and beside it, and what it asks for takes it on. */
async function follow(o, lv) {
  const { page } = o, n = lv.tutorial.length, does = GUIDE[lv.id] || {};
  for (let i = 0; i < n; i++) {
    const step = lv.tutorial[i], at = lv.id + ' ' + o.size.tag + ' bubble ' + (i + 1) + ' 「' + step.text.slice(0, 10) + '…」';
    if (!check(await waitFor(page, (i) => { const t = SPICE.UI.debug.state().tutorial; return !!t && t.index === i; }, i, 6000), at + ' comes', (await state(page)).tutorial)) return;
    await sleep(650);
    const f = await dbg(page, (t) => { const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(); return { r: t && SPICE.UI.debug.targetRect(t), b: [b.left, b.top, b.right, b.bottom], w: innerWidth, h: innerHeight }; }, step.target || null);
    check(!step.target || (f.r && f.r.w > 0 && f.r.x >= -1 && f.r.y >= -1 && f.r.x + f.r.w <= f.w + 1 && f.r.y + f.r.h <= f.h + 1), at + ': its target ' + step.target + ' is on the screen', f.r);
    check(f.b[0] >= -0.5 && f.b[1] >= -0.5 && f.b[2] <= f.w + 0.5 && f.b[3] <= f.h + 0.5, at + ': the bubble is whole', f.b);
    check(!f.r || f.b[2] <= f.r.x + 1 || f.b[0] >= f.r.x + f.r.w - 1 || f.b[3] <= f.r.y + 1 || f.b[1] >= f.r.y + f.r.h - 1, at + ': the bubble keeps off its target', f);
    const hid = await dbg(page, (names) => { const b = document.querySelector('[data-testid=tutorial]').getBoundingClientRect(); return names.filter((k) => { const r = document.querySelector('.lanes [data-id="' + k + '"]').getBoundingClientRect(); return r.left < b.right && b.left < r.right && r.top < b.bottom && b.top < r.bottom; }); }, step.keep || []);
    check(!hid.length, at + ': the bubble leaves free what the step needs', hid);
    await shot(o, lv.id + '-guide-' + (i + 1));
    if (does[i]) await taps(o, does[i]);
    if (does[i] && step.until === 'next') await shot(o, lv.id + '-guide-' + (i + 1) + 'b');
    if (step.until === 'next') await press(o, T('tutorial-next'));
    else if (step.until === 'ran') { o.first = await runTests(o, lv.id + '-guide-run'); }
  }
  check(await waitFor(page, () => !document.querySelector('[data-testid=tutorial]')), lv.id + ' ' + o.size.tag + ': the guide is gone after its last bubble');
}

(async () => {
  const browser = await chromium.launch();
  for (const size of SIZES) for (const lv of LEVELS) {
    const name = lv.id + ' ' + size.tag, t0 = Date.now(); console.log('# ' + name + ' 「' + lv.title + '」');
    const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: size.touch && SHOTS ? 2 : 1 }, size.touch ? { hasTouch: true, isMobile: true } : {}));
    const page = await ctx.newPage(), bad = [], o = { page, size, small: new Set(), first: null };
    page.on('pageerror', (e) => bad.push(String(e && e.stack || e).slice(0, 300)));
    page.on('console', (m) => { if (/error|warning/.test(m.type())) bad.push(m.text().slice(0, 300)); });
    try {
      await page.goto(BASE); await page.waitForSelector(T('title-screen'), { timeout: 20000 });
      o.P = await pointer(page, !!size.touch);
      await dbg(page, (id) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: true }); }, lv.id);
      await page.waitForSelector(T('stage')); await sleep(400);
      await lookAt(o, name + ' at the start');
      if (lv.tutorial.length) { await page.waitForSelector(T('tutorial'), { timeout: 5000 }); await follow(o, lv); }
      // what stands there after the guide does not do yet: the red card says why, the chart shows where
      const first = o.first || await runTests(o, lv.id + '-guide-run');
      check(first.last && !first.last.passed && first.words.includes(AFTER[lv.id]), name + ': after the guide the run says why it fails: ' + first.words, first);
      await sleep(300); await shot(o, lv.id + '-red');
      await press(o, T('fail-close')); await lookAt(o, name + ' after a run that failed'); await shot(o, lv.id + '-red-closed');
      if (lv.id === 'mc-2' || lv.id === 'mc-3') {
        const readColumn = () => page.locator('.ln-num').textContent().then(Number);
        const initial = await readColumn();
        // The first bad read is the final column of the invalidation trace.
        check(initial > 1, name + ': the failure has a numbered column', initial);
        await press(o, D('back'));
        check(await readColumn() === initial - 1, name + ': ‹ goes back one column', initial);
        await press(o, D('on'));
        check(await readColumn() === initial, name + ': › returns to the error', initial);
      }
      // from the start to ★★★ by taps alone
      await press(o, T('clear')); await sleep(200);
      check(JSON.stringify(await workNow(page)) === JSON.stringify(SPICE.Stage.engineOf(lv).empty(lv)), name + ': 重来 gives the start', await workNow(page));
      // A restart after guided edits restores the guide with them. Dismiss it for the unassisted route.
      if (lv.tutorial.length) {
        const undoBox = await page.locator('.toast button').boundingBox({ timeout: 1000 }).catch(() => null);
        const stageBox = await page.locator(T('stage')).boundingBox();
        check(undoBox && (!stageBox || undoBox.y >= stageBox.y + stageBox.height || undoBox.x >= stageBox.x + stageBox.width),
          name + ': restart leaves the work surface clear and undo within reach', { undoBox, stageBox });
      } else {
        check(await page.locator('.toast button').count() === 0, name + ': no phantom undo when already at the start');
      }
      const guide = (await state(page)).tutorial;
      if (guide) {
        check(guide.index === 0, name + ': 重来 also rewinds the guide', guide);
        await press(o, T('tutorial-skip'));
        check(!(await state(page)).tutorial, name + ': a dismissed guide stays closed');
      }
      await taps(o, TAPS[lv.id]);
      check(JSON.stringify(await workNow(page)) === JSON.stringify(lv.solution), name + ': ' + TAPS[lv.id].split(' ').length + ' taps make the reference', await workNow(page));
      const text = await page.locator(T('netlist-input')).inputValue();
      check(text.trim() === SPICE.Stage.toText(lv, SPICE.Stage.circuitOf(lv.solution)).body.trim(), name + ': the text beside it says the same', text);
      await sleep(250); await lookAt(o, name + ' with the reference'); await shot(o, lv.id + '-built');
      const v = await runTests(o, lv.id + '-running');
      check(v.last && v.last.passed && v.last.stars === 3, name + ': 「运行测试」 gives ★★★', [v.last, v.words]);
      check(v.ms <= 2600, name + ': the verdict in ' + v.ms + ' ms');
      check(await page.locator(T('result-pass')).isVisible(), name + ': the result card stands');
      const nums = await page.locator('.res-tbl').textContent();
      check(nums.includes(String(lv.par.size)) && nums.includes(String(lv.par.speed)), name + ': its numbers: ' + nums);
      await sleep(900); await shot(o, lv.id + '-result');
      check(!o.small.size, name + ': every button is big enough for a finger', [...o.small]);
      check(!bad.length, name + ': no errors in the console', bad.slice(0, 3));
    } catch (e) { check(false, name + ' threw: ' + String(e && e.stack || e).slice(0, 700)); await shot(o, lv.id + '-threw'); }
    await ctx.close();
    console.log('  ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s');
  }
  await browser.close();
  console.log('e2e-mc: ' + passed + ' passed, ' + failures.length + ' failed');
  if (failures.length) { console.log(failures.map((f) => '  - ' + f).join('\n')); process.exit(1); }
})();
