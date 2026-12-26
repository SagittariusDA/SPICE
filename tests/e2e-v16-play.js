#!/usr/bin/env node
// SPICE — playing the analog levels (tier CANCER, v1.6) in the built game: the value strip, the scan bar, every
// screen size, the 任务 panel, the guide of can-1, the part card, and all six levels by hand
// (docs/DESIGN-v16-analog.md §5, docs/CONTRACT.md §8 'The analog board').
//   node build.js && node tests/e2e-v16-play.js [--only <part>[,<part>…]] [--shots <folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails, 2 when a part does not exist. Every press is
// a real pointer: the mouse at 1440×900, one finger on the phones (tests/fixtures/board-driver.js). Each part takes less
// than two minutes by itself:
//   layout    sixteen screen sizes, six levels: nothing overlaps, nothing is cut, the board as large as it can be, the
//             goal beside the parts, fingers find their buttons
//   task      the 任务 panel: goal, star lines with 「现在」, the sheet; the built-in brief and its fallback; the dot on its tab
//   strip     the value strip: a new part, − and ＋, held down, the slider, keys, sound; parts without a value; the sheet
//             that a short phone lays over the board
//   scan      the scan bar: one place a line, opening value, ▶ and ⏸, its words, a supply tapped on the board
//   waves     the same bar over time: the five waveform levels of v1.7 (tests/fixtures/v16-play.js), and the guide of spi-1
//   guide     can-1 with its 11 bubbles, followed to the word on a desk and on a phone
//   guide-small   … on a short phone and on three phones on their side
//   detours   the same guide for a player who does things in another order, elsewhere or the other way round
//   away      … who leaves and comes back, closes it, types the circuit, or presses 「运行测试」 early
//   can-1 … can-6   a level by hand, with the mouse and with a finger: parts dragged, wired pin to pin, values from
//             the strip: the reference, every other build that passes (tests/fixtures/v16-can.js), every wrong circuit
//             of the level file; the 网表 and the red card say what the engine says
//   card      the card of a part: in the 零件栏 its range, on the board its own numbers and what flows now
//   typed     the 网表: what is typed there comes to the board and the strip; what cannot be read is said and changes nothing
//   keep      「撤销」, back to the level list and in again, reloading, another language, the hints, the next level
//   turn      a phone that is turned: with a part selected, while ▶ runs, in the guide; ▶ for who wants no motion
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const { sleep, dbg, waitFor, pointer, hands } = require('./fixtures/board-driver.js');

const arg = (name) => { const i = process.argv.findIndex((a) => a === '--' + name || a.indexOf('--' + name + '=') === 0); return i < 0 ? '' : process.argv[i].includes('=') ? process.argv[i].slice(name.length + 3) : process.argv[i + 1] || ''; };
const DIST = process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html');
const VERBOSE = process.argv.includes('-v'), SHOTS = arg('shots');
const T = (id) => '[data-testid="' + id + '"]';
const DESK = { name: 'desk', tag: '1440×900, mouse', w: 1440, h: 900 };
const PHONE = { name: 'phone', tag: '390×844, touch', w: 390, h: 844, touch: true };
const SHORT = { name: 'short', tag: '360×640, touch', w: 360, h: 640, touch: true };
const SIDE = { name: 'side', tag: '844×390, touch', w: 844, h: 390, touch: true };
const SIDE667 = { name: 'side667', tag: '667×375, touch', w: 667, h: 375, touch: true }, SIDE640 = { name: 'side640', tag: '640×360, touch', w: 640, h: 360, touch: true };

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
const section = (name) => console.log('\n# ' + name);

let browser = null;
/** A level on a screen: { page, P: the pointer, H: hands on the board, touch, problems, … }. opt: { flags, tutorial, dist, slow } */
async function open(size, level, opt) {
  opt = opt || {};
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1, reducedMotion: opt.reduced ? 'reduce' : 'no-preference' }, size.touch ? { hasTouch: true, isMobile: true } : {}));
  const page = await ctx.newPage(), problems = [], label = level + ' ' + size.name;
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error') problems.push(label + ' console.error: ' + t); else if (m.type() === 'warning' && /\[SPICE/.test(t)) problems.push(label + ' warning: ' + t); });
  page.on('pageerror', (e) => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push(label + ' network request: ' + r.url()); });
  await page.goto(pathToFileURL(opt.dist || DIST).href + '?unlockall=1&nostory=1&level=' + level + (opt.flags || ''));
  await page.waitForSelector(T('scan-bar'), { state: 'attached', timeout: 15000 });
  await sleep(250);
  if (!opt.tutorial && await page.locator(T('tutorial-skip')).count()) { await page.locator(T('tutorial-skip')).click(); await sleep(80); }
  const P = await pointer(page, !!size.touch), o = { ctx, page, P, H: hands(page, P), touch: !!size.touch, size, level, label, problems };
  if (size.touch) { const cdp = await ctx.newCDPSession(page); o.touches = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: Math.round(p.x), y: Math.round(p.y), id: 0 }] : [] }); }
  return o;
}
async function close(o) { check(!o.problems.length, o.label + ': no console errors, warnings or network requests', o.problems); await o.ctx.close(); }
/** Runs fn(o) on a level; what it throws is a failure of its own. */
async function on(size, level, opt, fn) {
  if (typeof opt === 'function') { fn = opt; opt = {}; }
  const o = await open(size, level, opt);
  try { await fn(o); } catch (e) { check(false, o.label + ' threw: ' + (e && e.stack || e)); await shot(o, 'threw'); }
  await close(o);
}
async function shot(o, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await o.page.screenshot({ path: path.join(SHOTS, o.level + '-' + o.size.name + '-' + name + '.png') });
}

// ---- what the page says
const analog = (o) => dbg(o.page, () => SPICE.UI.debug.analog());
const comps = (o) => dbg(o.page, () => SPICE.UI.debug.getCircuit().comps);
const text = (o, sel) => dbg(o.page, (s) => { const e = document.querySelector(s); return e ? e.innerText.replace(/\u00a0/g, ' ').trim() : null; }, sel);
const box = (o, sel) => dbg(o.page, (s) => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height, r: b.right, b: b.bottom, cx: b.x + b.width / 2, cy: b.y + b.height / 2 }; }, sel);
/** Puts a circuit on the board: 'solution', a number (that wrong circuit) or an object. */
const put = async (o, c) => { await dbg(o.page, ([id, c]) => { const L = SPICE.LEVELS.find((l) => l.id === id); SPICE.UI.debug.setCircuit(c === 'solution' ? L.solution : typeof c === 'number' ? L.wrong[c].circuit : c); }, [o.level, c]); await sleep(80); };
const data = (o) => dbg(o.page, (id) => { const L = SPICE.LEVELS.find((l) => l.id === id), A = SPICE.analog; return { dc: L.analysis.type === 'dc', lines: A.lines(L), opening: A.opening(L), out: L.outputs[0], at: A.lines(L).map((x) => A.place(L, x)), stop: L.analysis.stop, words: ['ui.scan.play', 'ui.scan.pause'].map((k) => SPICE.I18N.t(k)) }; }, o.level);

/** The rows of the texts of an element as they stand on the screen: [[row, row, …], …], a list for each block of text in it. */
const rows = (o, sel) => dbg(o.page, (s) => {
  const e = document.querySelector(s), g = document.createRange(), blocks = new Map();
  if (!e || !e.getClientRects().length) return [];
  const walk = document.createTreeWalker(e, NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    let b = n.parentElement;
    while (b !== e && /^inline/.test(getComputedStyle(b).display)) b = b.parentElement;
    const list = blocks.get(b) || blocks.set(b, []).get(b);
    for (let i = 0; i < n.length; i++) {
      g.setStart(n, i); g.setEnd(n, i + 1);
      const c = g.getClientRects()[0], l = list[list.length - 1];
      if (!c || !c.width) continue;
      if (l && Math.abs(l.y - c.top) < 7) l.t += n.data[i]; else list.push({ y: c.top, t: n.data[i] });
    }
  }
  return Array.from(blocks.values()).filter((l) => l.length).map((l) => l.map((r) => r.t.replace(/\u00a0/g, ' ').trim()));
}, sel);
const alone = (rows) => rows.length > 1 && rows[rows.length - 1].replace(/[\s，。、：；！？「」（）]/g, '').length <= 2;

// ---- what the player does
const mid = (b) => ({ x: b.cx, y: b.cy });
async function press(o, sel) { await o.P.tap(mid(await box(o, sel))); await sleep(40); }
async function tapPart(o, id) { const p = await dbg(o.page, (t) => { const r = SPICE.UI.debug.targetRect(t); return r && { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }, 'comp:' + id); await o.P.tap(p); await sleep(90); }
/** A slider's thumb pulled from place a to place b (0 … 1), then let go; each: called while the finger is down, once a move. */
async function pull(o, id, a, b, opt) {
  const n = (opt && opt.steps) || 24, ms = (opt && opt.ms) || 14, B = await box(o, T(id)), flat = B.h > 48;
  const pt = (k) => ({ x: B.x + 12 + (B.w - 24) * k, y: B.y + (flat ? 36 : B.h / 2) });
  const down = (p) => (o.touch ? o.touches('touchStart', p) : o.page.mouse.move(p.x, p.y).then(() => o.page.mouse.down())), move = (p) => (o.touch ? o.touches('touchMove', p) : o.page.mouse.move(p.x, p.y));
  await down(pt(a));
  for (let i = 1; i <= n; i++) { await move(pt(a + (b - a) * i / n)); await sleep(ms); if (opt && opt.each) await opt.each(i / n); }
  if (opt && opt.held) await opt.held();
  await (o.touch ? o.touches('touchEnd') : o.page.mouse.up());
  await sleep(60);
}
/** Every frame for ms: what fn (a function of the page, no arguments) gives there. */
const film = (o, fn, ms) => dbg(o.page, ([src, ms]) => new Promise((done) => {
  const f = eval('(' + src + ')'), out = [], t0 = performance.now();
  const step = () => { out.push(Object.assign({ t: performance.now() - t0 }, f())); if (performance.now() - t0 < ms) requestAnimationFrame(step); else done(out); };
  step();
}), [fn.toString(), ms]);

// ================================================================ layout: what stands where
// what is wrong with the picture on the screen: a list of sentences (a function of the page)
const flaws = (touch) => {
  const bad = [], q = (s) => document.querySelector(s), D = SPICE.UI.debug, st = (e) => getComputedStyle(e);
  const seen = (e) => !!e && e.getClientRects().length > 0 && st(e).visibility !== 'hidden' && Number(st(e).opacity) > 0 && !(e.closest('.live-chip') && st(e.closest('.live-chip')).clipPath !== 'none');   // the status line may be for a screen reader only
  const R = (b) => ({ x: b.left, y: b.top, r: b.right, b: b.bottom, w: b.width, h: b.height }), r = (e) => R(e.getBoundingClientRect()), t = (x) => { const a = D.targetRect(x); return a && { x: a.x, y: a.y, r: a.x + a.w, b: a.y + a.h, w: a.w, h: a.h }; };
  const cut = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.y, b.y)), px = (a) => [a.x, a.y, a.r, a.b].map(Math.round).join(' ');
  const W = innerWidth, H = innerHeight, inside = (a, b, e) => a.x >= b.x - e && a.y >= b.y - e && a.r <= b.r + e && a.b <= b.b + e, all = { x: 0, y: 0, r: W, b: H };
  if (document.scrollingElement.scrollHeight > H + 1 || document.scrollingElement.scrollWidth > W + 1) bad.push('the page scrolls');
  // the blocks of the screen: inside it, beside each other
  const blocks = ['.lv-head', '.lv-tabs', '.palette', '.canvas-wrap', '.an-strip', '.an-scan', '.an-small', '.toolbar', '.p-info', '.p-net'].map((s) => [s, q(s)]).filter(([, e]) => seen(e)).map(([s, e]) => [s, r(e)]);
  blocks.forEach(([s, a], i) => {
    if (!inside(a, all, 0.6)) bad.push(s + ' sticks out of the screen: ' + px(a));
    if (a.w < 40 || a.h < 30) bad.push(s + ' has no room: ' + px(a));
    blocks.slice(i + 1).forEach(([z, b]) => { if (cut(a, b) > 1) bad.push(s + ' lies on ' + z); });
  });
  // every text: not cut by a box around it, not on another text, and no 1–2 characters alone on its last row
  const g = document.createRange(), texts = [], blockOf = new Map();
  const walk = document.createTreeWalker(q('.lv'), NodeFilter.SHOW_TEXT);
  for (let n; (n = walk.nextNode());) {
    const e = n.parentElement;
    if (!n.data.trim() || !seen(e) || e.closest('.p-net, .sc-w > i, [aria-hidden="true"]')) continue;
    g.selectNodeContents(n);
    const list = Array.from(g.getClientRects()).filter((c) => c.width > 0.5).map(R);
    if (!list.length) continue;
    const a = { x: Math.min(...list.map((c) => c.x)), y: Math.min(...list.map((c) => c.y)), r: Math.max(...list.map((c) => c.r)), b: Math.max(...list.map((c) => c.b)) };
    let gone = false;
    for (let p = e; p && p !== document.body; p = p.parentElement) {
      const s = st(p);
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const b = r(p), scrolls = /auto|scroll/.test(s.overflowY);
      if (p.matches('.vs-now, .vs-live') && a.y >= b.b - 3) { gone = true; break; }                      // a piece that has no room is not there at all
      if (p.matches('.gc-t') && p.closest('.cut')) { gone = true; break; }                              // the goal opens at a tap: it says so
      if (a.x < b.x - 1 || a.r > b.r + 1 || (!scrolls && (a.y < b.y - 2 || a.b > b.b + 2))) bad.push('「' + n.data.trim().slice(0, 14) + '」 is cut by its box: ' + px(a) + ' in ' + px(b));
      if (scrolls) break;
    }
    if (gone) continue;
    if (!e.closest('.scroll') && !inside(a, all, 0.6)) bad.push('「' + n.data.trim().slice(0, 14) + '」 sticks out of the screen');
    texts.push({ e, n, list });
    let b = e; while (b.parentElement && /^inline/.test(st(b).display)) b = b.parentElement;
    (blockOf.get(b) || blockOf.set(b, []).get(b)).push({ n, ys: list.map((c) => c.y) });
  }
  texts.forEach((x, i) => texts.slice(i + 1).forEach((y) => { if (x.e !== y.e && !x.e.contains(y.e) && !y.e.contains(x.e) && !x.e.closest('.scroll, .lv-head') && x.list.some((a) => y.list.some((b) => cut(a, b) > 6))) bad.push('「' + x.n.data.trim().slice(0, 10) + '」 lies on 「' + y.n.data.trim().slice(0, 10) + '」'); }));
  blockOf.forEach((nodes) => {
    const ys = [].concat(...nodes.map((x) => x.ys)), rows = [];
    if (Math.max(...ys) - Math.min(...ys) < 7) return;                                                 // one row
    for (const { n } of nodes) for (let i = 0; i < n.length; i++) { g.setStart(n, i); g.setEnd(n, i + 1); const c = g.getClientRects()[0], l = rows[rows.length - 1]; if (!c || !c.width) continue; if (l && Math.abs(l.y - c.top) < 7) l.t += n.data[i]; else rows.push({ y: c.top, t: n.data[i] }); }
    const last = rows[rows.length - 1]; if (rows.length > 1 && last.t.replace(/[\s，。、：；！？「」（）]/g, '').length <= 2) bad.push('alone on its last row: 「' + rows.map((x) => x.t).join(' | ') + '」');
  });
  // the sliders: their words beside them or above them, never on the thumb's way
  for (const s of ['.an-strip', '.an-scan']) {
    const box = q(s + ' .an-r'), words = q(s === '.an-strip' ? '.vs-t' : '.sc-t');
    if (!seen(box) || !seen(words)) continue;
    const b = r(box), mid = (b.y + parseFloat(st(box).getPropertyValue('--rt') || 0) + b.b) / 2, way = { x: b.x, r: b.r, y: mid - 12, b: mid + 12 };
    if (cut(way, r(words)) > 1) bad.push('the words of ' + s + ' are in the way of the thumb');
    if (b.w < 90) bad.push(s + ' has a slider of ' + Math.round(b.w) + ' px only');
  }
  if (seen(q('.sc-at')) && r(q('.sc-at')).r > r(q('.sc-out')).x + 0.5 && Math.abs(r(q('.sc-at')).y - r(q('.sc-out')).y) < 8) bad.push('the two numbers of the bar touch');
  // fingers
  if (touch) for (const e of document.querySelectorAll('.an-mid button, .an-mid input, .toolbar button, .palette button, .lv-tabs button, .lv-head button')) {
    if (!seen(e) || e.closest('.hint-card, .toast, .fail-msg')) continue;
    const a = r(e), min = e.matches('.vs-b') ? [48, 44] : e.closest('.an-mid, .palette') ? [44, 44] : [40, 40];
    if (a.w < min[0] - 0.5 || a.h < min[1] - 0.5) bad.push((e.dataset.testid || e.textContent) + ' is ' + Math.round(a.w) + ' × ' + Math.round(a.h) + ' px, too small for a finger');
  }
  // the board: as large as its place allows; everything on it in view; the goal and the messages beside it, not on it
  const wrap = q('.canvas-wrap');
  let size = 0;
  if (seen(wrap)) {
    const E = D.editor(), b0 = E.worldToClient(0, 0), b1 = E.worldToClient(1000, 600), c = r(wrap), b = { w: b1.x - b0.x, h: b1.y - b0.y }, goal = q('.goal-chip'), L = SPICE.LEVELS.find((l) => l.id === D.state().level);
    const chips = ['.goal-chip', '.live-chip'].map((s) => [s, q(s)]).filter(([, e]) => seen(e) && e.textContent.trim()).map(([s, e]) => [s, r(e)]);
    const things = (L.inputs || []).map((x) => 'input:' + x).concat(L.outputs.map((x) => 'output:' + x), ['pin:GND.P'], D.getCircuit().comps.map((x) => 'comp:' + x.id)).map((x) => [x, t(x)]).filter(([, a]) => a);
    const top = seen(goal) && !goal.classList.contains('pill') ? r(goal).h + 6 : 0;
    size = b.w;
    if (b.w < 0.96 * Math.min(c.w, (c.h - top) / 0.6) - 24) bad.push('the board is ' + Math.round(b.w) + ' px wide where ' + Math.round(Math.min(c.w, (c.h - top) / 0.6)) + ' px are free');
    things.forEach(([x, a]) => { if (!inside(a, c, 1)) bad.push(x + ' is not in view'); chips.forEach(([s, k]) => { if (cut(a, k) > 1) bad.push(s + ' lies on ' + x); }); });
  }
  return { bad: Array.from(new Set(bad)), board: Math.round(size), sheet: ['paper-strip', 'paper'].map((x) => q('[data-testid=' + x + ']')).filter(seen).map((e) => r(e).h).map(Math.round)[0] || 0 };
};
const SIZES = [DESK, { name: 'laptop', w: 1280, h: 720 }, { name: 'laptop650', w: 1366, h: 650 }, { name: 'xga', w: 1024, h: 768 }, { name: 'split1100', w: 1100, h: 800 }, { name: 'split', w: 900, h: 700 }, PHONE, { name: 'phone664', w: 390, h: 664, touch: true }, { name: 'small', w: 375, h: 667, touch: true }, { name: 'phone553', w: 375, h: 553, touch: true }, SHORT,
  { name: 'tall', w: 412, h: 915, touch: true }, SIDE, SIDE667, { name: 'tablet', w: 768, h: 1024, touch: true }, { name: 'pad', w: 1024, h: 1366, touch: true }];
// the least width of the board at each size, and of the sheet beside or under it (0: it comes over the board when it is wanted)
const ROOM = { desk: [725, 200], laptop: [565, 200], laptop650: [495, 200], xga: [588, 200], split1100: [640, 200], split: [490, 200], phone: [362, 110], phone664: [362, 0], phone553: [310, 0], small: [347, 0], short: [332, 0], tall: [384, 200], side: [428, 240], side667: [330, 230], tablet: [722, 140], pad: [978, 300] };

async function layout() {
  section('layout  what stands where, on ' + SIZES.length + ' screens');
  const odd = {};                                          // for each level the mistakes with a message of their own
  for (const size of SIZES) await on(size, 'can-1', { flags: '&fast=1' }, async (o) => {
    const bad = [], least = [Infinity, Infinity], tag = size.w + '×' + size.h;
    const tab = async (t) => { const b = await dbg(o.page, (t) => { const e = Array.from(document.querySelectorAll('.lv-tabs button')).find((b) => b.dataset.tab === t); if (!e || !e.getClientRects().length) return false; e.click(); return true; }, t); await sleep(60); return b; };
    for (const id of ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6']) {
      await dbg(o.page, (id) => SPICE.UI.debug.gotoLevel(id), id); o.level = id; await sleep(140);
      const see = async (what, count) => { const f = await dbg(o.page, ([src, touch]) => eval('(' + src + ')')(touch), [flaws.toString(), !!size.touch]); f.bad.forEach((x) => bad.push(id + ' ' + what + ': ' + x)); if (count) { least[0] = Math.min(least[0], f.board); least[1] = Math.min(least[1], f.sheet); } await shot(o, 'layout-' + what); };
      await see('opening', true);
      await put(o, 'solution');
      const list = await comps(o);
      for (const type of new Set(list.map((c) => c.type))) { await dbg(o.page, (id) => SPICE.UI.debug.editor().select({ kind: 'comp', id }), list.find((c) => c.type === type).id); await sleep(30); await see(type); }
      // a wire missing at OUT, and a supply on GND: the messages
      await dbg(o.page, () => { const c = SPICE.UI.debug.getCircuit(); c.wires = c.wires.filter((w) => w.a.comp.slice(0, 4) !== 'OUT:' && w.b.comp.slice(0, 4) !== 'OUT:'); SPICE.UI.debug.setCircuit(c); }); await sleep(80); await see('floating');
      await dbg(o.page, () => { const c = SPICE.UI.debug.getCircuit(), L = SPICE.LEVELS.find((l) => l.id === SPICE.UI.debug.state().level); c.wires.push({ id: 'wx', a: { comp: 'IN:' + L.inputs[0], pin: 'P' }, b: { comp: 'GND', pin: 'P' } }); SPICE.UI.debug.setCircuit(c); }); await sleep(80); await see('short');
      // the other messages of the level's mistakes, each once
      odd[id] = odd[id] || await dbg(o.page, (id) => { const D = SPICE.UI.debug, said = new Set([D.analog().message, null, '']); return SPICE.LEVELS.find((l) => l.id === id).wrong.map((w, k) => { D.setCircuit(w.circuit); const m = D.analog().message; return said.has(m) ? -1 : (said.add(m), k); }).filter((k) => k >= 0); }, id);
      for (const k of odd[id]) { await put(o, k); await see('mistake ' + k); }
      if (await tab('info')) { await see('任务'); await tab('main'); }
    }
    check(!bad.length, tag + ': nothing overlaps, nothing is cut, no row of 1–2 characters', bad.slice(0, 6).concat(bad.length > 6 ? ['… ' + (bad.length - 6) + ' more'] : []));
    check(least[0] >= ROOM[size.name][0] && least[1] >= ROOM[size.name][1], tag + ': the board is ' + least[0] + ' px wide, the sheet ' + (least[1] ? least[1] + ' px high' : 'comes over it when it is wanted'), [least, ROOM[size.name]]);
  });
}

// ================================================================ task: the 任务 panel
async function task() {
  const panel = (o) => dbg(o.page, () => {
    const say = (e) => (e ? e.textContent.replace(/\u00a0/g, ' ') : null), D = SPICE.UI.debug, L = SPICE.LEVELS.find((l) => l.id === D.state().level), A = SPICE.analog, I = SPICE.I18N, m = A.run(L, D.getCircuit()).metrics, p = document.querySelector('.p-info .scroll');
    return { kids: Array.from(p.children).map((e) => e.className.split(' ')[0]), goal: say(p.querySelector('.goal .txt')), level: L.goal, stars: Array.from(p.querySelectorAll('.an-goals .st')).map((e) => e.children.length), words: Array.from(p.querySelectorAll('.an-goals .w')).map(say),
      par: [L.par.parts ? I.t('ui.goal.parts', { n: L.par.parts }) : I.t('ui.goal.noParts'), I.t('ui.goal.power', { p: A.show(L.par.power, 'W') })], now: Array.from(p.querySelectorAll('.an-goals .now')).map(say), over: Array.from(p.querySelectorAll('.an-goals .now')).map((e) => e.classList.contains('over')),
      want: [I.t('ui.goal.now', { v: String(m.parts) }), m.power == null ? '' : I.t('ui.goal.now', { v: A.show(m.power, 'W') })], rows: say(p.querySelector('.an-sheet .note')), n: I.t('ui.paper.rows', { n: A.lines(L).length }), brief: say(p.querySelector('.brief p')),
      client: say(p.querySelector('.brief .who b')), wantClient: L.client, wantBrief: L.brief };
  });
  for (const size of [DESK, PHONE]) {
    section('task  the 任务 panel (' + size.tag + ')');
    await on(size, 'can-1', { flags: '&fast=1' }, async (o) => {
      for (const id of ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6']) {
        await dbg(o.page, (id) => SPICE.UI.debug.gotoLevel(id), id); o.level = id; await sleep(80);
        const a = await panel(o); await put(o, 'solution'); const b = await panel(o);
        check(a.kids.join() === 'brief,goal,an-goals,truth' && a.goal === a.level && a.rows === a.n, id + ' ' + size.name + ': brief, goal, star lines and sheet in order', a);
        check(a.client && a.client === a.wantClient && a.brief && a.brief === a.wantBrief, id + ' ' + size.name + ': the client and brief match the level', a);
        check(a.stars.join() === '1,1' && a.words.join() === a.par.join() && a.now.join() === a.want.join(), id + ' ' + size.name + ': 「★ ' + a.words[0] + '」 「★ ' + a.words[1] + '」, now ' + a.now[0], a);
        check(b.now.join() === b.want.join() && !b.over.includes(true), id + ' ' + size.name + ': with the reference 「' + b.now.join('」 「') + '」, both green', b);
      }
      // 「现在」 follows every edit
      const part = (await comps(o)).find((c) => c.value > 0 && c.type !== 'R') || (await comps(o)).find((c) => c.value > 0), was = await panel(o);
      await tapPart(o, part.id); await press(o, T('value-up'));
      let p = await panel(o);
      check(p.now[1] !== was.now[1] && p.now.join() === p.want.join(), o.label + ': one step at ' + part.id + ': 「' + was.now[1] + '」 → 「' + p.now[1] + '」', p);
      await press(o, T('palette-R')); p = await panel(o);
      check(p.over[0] && p.now.join() === p.want.join(), o.label + ': one part more than the standard: 「' + p.now[0] + '」 in the colour of a warning', p);
      // a failure while the panel is behind its tab: a dot on the tab, until it is opened; the marks are on the sheet there
      const tab = () => dbg(o.page, () => { const e = document.querySelector('.lv-tabs .tab-info'); return e && e.getClientRects().length ? { dot: e.querySelector('.dot').getClientRects().length > 0, on: e.getAttribute('aria-selected') } : null; });
      await put(o, 0); await press(o, T('run')); await verdict(o, Date.now());
      const t = await tab();
      check(size === DESK ? !t : t && t.dot && t.on === 'false', o.label + ': after a failure ' + (size === DESK ? 'there are no tabs to mark' : 'the tab 任务 has a dot'), t);
      if (t) { await o.P.tap(mid(await box(o, '.lv-tabs .tab-info'))); await sleep(120); const u = await tab(); check(!u.dot && u.on === 'true' && !!await box(o, T('paper')), o.label + ': opened, the dot is gone and the sheet is there', u); await shot(o, 'task'); }
      // A level without either field must still omit the empty block.
      await dbg(o.page, () => { const L = SPICE.LEVELS.find((l) => l.id === 'can-2'); L.client = ''; L.brief = ''; return SPICE.UI.debug.gotoLevel('can-2'); }); await sleep(80);
      p = await panel(o);
      check(p.kids.join() === 'goal,an-goals,truth' && p.brief === null, o.label + ': no empty brief when both fields are absent', [p.kids, p.brief]);
    });
  }
}

// ================================================================ strip: the value of a part
const stripNow = () => {
  const q = (s) => document.querySelector(s), t = (e) => (e && e.getClientRects().length ? e.innerText.replace(/\u00a0/g, ' ').replace(/\n/g, '').trim() : ''), b = (s) => { const r = q(s).getBoundingClientRect(); return [r.top, r.height].map((x) => Math.round(x * 2) / 2).join('+'); };
  const S = q('[data-testid=value-strip]'), sl = q('[data-testid=value-slider]'), D = SPICE.UI.debug, id = t(q('.vs-t b')), c = D.getCircuit().comps.find((c) => c.id === id), m = q('.an-mid'), small = q('.an-small');
  // a piece of the numbers (「电流 840 µA，」) is on the strip as a whole or not at all
  const cut = Array.from(document.querySelectorAll('.vs-now, .vs-live')).filter((e) => e.getClientRects().length).some((e) => { const B = e.getBoundingClientRect(); return Array.from(e.children).some((x) => { const r = x.getBoundingClientRect(); return r.top < B.bottom - 2 && (r.right > B.right + 0.6 || r.bottom > B.bottom + 0.6); }); });
  const paper = [q('[data-testid=paper-strip]'), q('[data-testid=paper]')].find((c) => c && c.getClientRects().length), ink = paper ? paper.toDataURL().split('').reduce((h, x) => (h * 31 + x.charCodeAt(0)) | 0, 7) : 0;
  return { kind: S.dataset.kind, where: b('.an-strip') + ' ' + b('.an-scan') + ' ' + b('.canvas-wrap'), id, name: t(q('.vs-n')), value: t(q('.vs-v')), now: t(q('.vs-now')), live: t(q('.vs-live')), none: t(q('.vs-none')), cut,
    k: Number(sl.value), n: Number(sl.max) + 1, said: (sl.getAttribute('aria-valuetext') || '').replace(/\u00a0/g, ' '), down: !q('[data-testid=value-down]').disabled, up: !q('[data-testid=value-up]').disabled, slider: !sl.disabled,
    part: c ? c.value : null, net: q('[data-testid=netlist-input]').value, board: c && D.editor().sim && D.editor().sim.parts ? SPICE.analog.numbers(c, D.editor().sim.parts[id]) : null, ink,
    over: m.classList.contains('peek') && !m.classList.contains('leave') && !!small.getClientRects().length };
};
const strip1 = async (o) => (await film(o, stripNow, 0))[0];
const listOf = (o, type) => dbg(o.page, ([id, type]) => { const A = SPICE.analog, L = SPICE.LEVELS.find((l) => l.id === id), u = SPICE._analog.PARTS[type].unit; return A.steps(L, type).map((v) => ({ v, say: A.show(v, u), card: A.card(v) })); }, [o.level, type]);
/** Counts the soft ticks from now on: their times. */
const ticks = (o) => dbg(o.page, () => { if (!window.__ticks) { window.__ticks = []; const f = AudioParam.prototype.setValueAtTime; AudioParam.prototype.setValueAtTime = function (v, t) { if (v === 1320) window.__ticks.push(performance.now()); return f.call(this, v, t); }; } window.__ticks.length = 0; });
const ticked = (o) => dbg(o.page, () => window.__ticks.slice());

async function strip() {
  for (const size of [DESK, PHONE]) {
    section('strip  a value under the finger (' + size.tag + ')');
    await on(size, 'can-2', async (o) => {
      const list = await listOf(o, 'R'), n = list.length, at = (k) => list[k].say + '，第 ' + (k + 1) + ' 档，共 ' + n + ' 档';
      const first = await strip1(o);
      check(first.kind === 'none' && first.none === await dbg(o.page, () => SPICE.I18N.t('ui.value.empty')), o.label + ': an empty board invites: 「' + first.none + '」', first);
      // a part out of the 零件栏 has the strip at once
      await press(o, T('palette-R')); await sleep(60);
      let s = await strip1(o);
      check(s.kind === 'value' && s.id === 'R1' && s.value === '10 kΩ' && s.k === n - 1 && s.n === n && s.where === first.where && !s.cut, o.label + ': a new part is selected already: 「' + [s.id, s.name, s.value, s.now].join(' ') + '」, and nothing has moved', s);
      check(s.said === at(n - 1) && s.down && !s.up, o.label + ': 「' + s.said + '」, no ＋ above the last one', s);
      if (o.touch) { const b = [await box(o, T('value-down')), await box(o, T('value-up'))]; check(b.every((x) => x.w >= 48 && x.h >= 44), o.label + ': − and ＋ are 48 × 44 px at least', b); }
      // the whole circuit, then steps: part, netlist, pencil line and sound go along at every press
      await put(o, 'solution'); await tapPart(o, 'R1'); await ticks(o);
      s = await strip1(o);
      const k0 = s.k, inks = new Set([s.ink]), bad = [];
      for (let i = 1; i <= 3; i++) { await press(o, T('value-up')); await sleep(90); s = await strip1(o); inks.add(s.ink); if (s.k !== k0 + i || s.part !== list[k0 + i].v || s.value !== list[k0 + i].say || !s.net.includes('R1 BAT OUT ' + list[k0 + i].card) || !s.now || !s.board[1].startsWith(s.now)) bad.push(s); }
      check(!bad.length && inks.size === 4, o.label + ': three times ＋: part, netlist, what flows and the pencil line follow every step (' + list[k0].say + ' → ' + s.value + ')', [bad, inks.size]);
      check((await ticked(o)).length === 3, o.label + ': a soft tick for each', (await ticked(o)).length);
      // held down it goes on by itself, to the end and no further
      const B = mid(await box(o, T('value-down')));
      await (o.touch ? o.touches('touchStart', B) : o.page.mouse.move(B.x, B.y).then(() => o.page.mouse.down()));
      await sleep(60); const one = (await strip1(o)).k; await sleep(250); const two = (await strip1(o)).k; await sleep(690);
      await (o.touch ? o.touches('touchEnd') : o.page.mouse.up()); const let1 = (await strip1(o)).k; await sleep(400); s = await strip1(o);
      check(one === k0 + 2 && two === one, o.label + ': − held down: one step at once, the next ones only after a while', [k0 + 3, one, two]);
      check(one - let1 >= 3 && one - let1 <= 6 && s.k === let1, o.label + ': then on by itself, ' + (one - let1) + ' steps in half a second, until the finger leaves', [one, let1, s.k]);
      await (o.touch ? o.touches('touchStart', B) : o.page.mouse.down());
      await waitFor(o.page, () => document.querySelector('[data-testid=value-slider]').value === '0', null, 4000); await sleep(300);
      await (o.touch ? o.touches('touchEnd') : o.page.mouse.up()); await sleep(60);
      s = await strip1(o);
      check(s.k === 0 && !s.down && s.up && s.value === '100 Ω', o.label + ': it stops at the smallest value, − is off then', s);
      await press(o, T('value-up')); check((await strip1(o)).k === 1, o.label + ': ＋ leads back');
      // the slider, from end to end in half a second
      await ticks(o);
      const seen = [], t0 = Date.now();
      await pull(o, 'value-slider', 1 / (n - 1), 1, { steps: 36, ms: 12, each: async () => { seen.push(await strip1(o)); } });
      const ks = [...new Set(seen.map((x) => x.k))], ms = Date.now() - t0;
      check(ks.length >= n - 3 && ks.every((k, i) => !i || k > ks[i - 1]) && ks[ks.length - 1] === n - 1, o.label + ': the slider stops at every step on its way (a busy machine may miss two)', ks);
      check(seen.every((x) => x.part === list[x.k].v && x.value === list[x.k].say && x.net.includes('R1 BAT OUT ' + list[x.k].card) && x.where === first.where && !x.cut), o.label + ': part, netlist and words are at the same step in every picture, and nothing moves', seen.find((x) => x.part !== list[x.k].v || x.where !== first.where));
      check(new Set(seen.map((x) => x.k + ' ' + x.ink)).size >= ks.length && new Set(seen.map((x) => x.ink)).size >= ks.length - 1, o.label + ': the pencil line moves while the finger is still down', [ks.length, new Set(seen.map((x) => x.ink)).size]);
      const tk = await ticked(o);
      check(tk.length >= 2 && tk.length <= Math.ceil(ms / 65) + 1 && tk.every((t, i) => !i || t - tk[i - 1] >= 60), o.label + ': no machine-gun: ' + tk.length + ' ticks for ' + (n - 2) + ' steps', tk.map(Math.round));
      // keys
      await dbg(o.page, () => document.querySelector('[data-testid=value-slider]').focus());
      const key = async (k) => { await o.page.keyboard.press(k); return (await strip1(o)).k; }, keys = [await key('Home'), await key('ArrowRight'), await key('ArrowRight'), await key('ArrowLeft'), await key('End')];
      check(keys.join() === [0, 1, 2, 1, n - 1].join() && (await strip1(o)).said === at(n - 1), o.label + ': Home, →, →, ←, End on the slider', keys);
      await dbg(o.page, () => document.querySelector('[data-testid=value-down]').focus()); await o.page.keyboard.press('Enter'); await o.page.keyboard.press(' ');
      check((await strip1(o)).k === n - 3, o.label + ': Enter and Space on −', (await strip1(o)).k);
      // a wire, the empty board, a part taken away: the invitation again, at the same height
      const kinds = [];
      await dbg(o.page, () => { const e = SPICE.UI.debug.editor(); e.select({ kind: 'wire', id: SPICE.UI.debug.getCircuit().wires[0].id }); }); kinds.push(await strip1(o));
      await tapPart(o, 'R2'); kinds.push(await strip1(o)); await press(o, T('delete')); await sleep(60); kinds.push(await strip1(o));
      check(kinds.map((x) => x.kind).join() === 'none,value,none' && kinds.every((x) => x.where === first.where), o.label + ': a wire, R2, R2 deleted: strip, bar and board stay where they are', kinds.map((x) => [x.kind, x.where]));
      // while a run prints nothing can be changed
      await put(o, 'solution'); await tapPart(o, 'R1'); await press(o, T('run')); await waitFor(o.page, () => SPICE.UI.debug.state().running); await sleep(120);
      s = await strip1(o); check(!s.down && !s.up && !s.slider && s.id === 'R1', o.label + ': while a run prints, the value waits', s);
      await waitFor(o.page, () => !SPICE.UI.debug.state().running, null, 5000);
      await shot(o, 'strip');
    });
  }
  // what a step costs: the time of the page's own thread, so that other programs on the machine do not count
  await on(PHONE, 'can-6', async (o) => {
    await put(o, 'solution'); await tapPart(o, 'M1'); await sleep(200);
    const cdp = await o.ctx.newCDPSession(o.page); await cdp.send('Performance.enable', { timeDomain: 'threadTicks' });
    const cpu = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'ScriptDuration').value * 1000;
    for (const id of ['value-slider', 'scan']) {
      const n = 60, a = await cpu();
      await dbg(o.page, async ([id, n]) => { const e = document.querySelector('[data-testid=' + id + ']'), max = Number(e.max); for (let i = 0; i < n; i++) { e.value = i % (max + 1); e.dispatchEvent(new Event('input', { bubbles: true })); await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0))); } }, [id, n]);
      const ms = (await cpu() - a) / n;
      check(ms < 5, o.label + ': a step of ' + id + ' takes ' + ms.toFixed(1) + ' ms of work, so a phone four times slower still goes along with the finger', ms);
    }
  });
  // every part of the tier at every line of its sheet: words are whole or not there
  section('strip  the words of every part');
  for (const size of [DESK, PHONE, { name: 'small', w: 375, h: 667, touch: true }, SHORT, SIDE, SIDE667, { name: 'split', w: 900, h: 700 }]) {
    const all = [];
    for (const id of ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6']) {
      const o = await open(size, id, { flags: '&fast=1' });
      all.push(...await dbg(o.page, ([src, id]) => {
        const now = eval('(' + src + ')'), L = SPICE.LEVELS.find((l) => l.id === id), D = SPICE.UI.debug, bad = [], sl = document.querySelector('[data-testid=scan]');
        let where = '', least = Infinity;
        for (const c of [L.solution].concat(L.wrong.map((w) => w.circuit))) {
          D.setCircuit(c);
          for (const p of c.comps) {
            D.editor().select({ kind: 'comp', id: p.id });
            for (let k = 0; k <= Number(sl.max); k++) {
              sl.value = k; sl.dispatchEvent(new Event('input', { bubbles: true }));
              const s = now(), said = (s.now + s.live).length;
              where = where || s.where; least = Math.min(least, s.now.length + s.live.length);
              if (s.id !== p.id || s.cut || s.where !== where || (s.kind === 'fixed' && (!s.now || !s.live)) || !(s.kind === 'fixed' || s.value)) { if (bad.length < 3) bad.push([id, p.id, k, s.kind, s.value, s.now, s.live, s.cut, s.where]); }
            }
          }
        }
        return bad;
      }, [stripNow.toString(), id]));
      await close(o);
    }
    check(!all.length, size.w + '×' + size.h + ': every part at every line: nothing cut in the middle, nothing moves', all.slice(0, 3));
  }
  // a short phone has no room for a sheet: it lies over the board while a finger is on the slider
  section('strip  the sheet over the board of a short phone (' + SHORT.tag + ')');
  await on(SHORT, 'can-1', async (o) => {
    await put(o, 'solution'); await tapPart(o, 'R1');
    check(!await box(o, '.an-small') && await box(o, '.vs-v') && !(await strip1(o)).over, o.label + ': at rest there is no sheet, and the value stands above the slider');
    const f = film(o, () => { const m = document.querySelector('.an-mid'), e = document.querySelector('.an-small'), r = e.getBoundingClientRect(), s = document.querySelector('.an-strip').getBoundingClientRect(); return { over: !!e.getClientRects().length, op: Number(getComputedStyle(e).opacity), free: r.bottom <= s.top + 0.5, held: !!window.__held }; }, 2600);
    await sleep(80);
    await dbg(o.page, () => { addEventListener('pointerdown', () => { window.__held = true; }, true); addEventListener('pointerup', () => { window.__held = false; }, true); });
    await pull(o, 'value-slider', 4 / 6, 0.2, { steps: 24, ms: 16, held: async () => { const s = await strip1(o); check(s.over && s.ink, o.label + ': while the finger is on the slider the sheet lies over the board', s.over); await shot(o, 'over'); } });
    const g = await f, down = g.find((x) => x.held), up = g.find((x) => x.t > down.t && !x.held), came = g.find((x) => x.over), gone = g.find((x) => x.t > up.t && !x.over);
    check(!g[0].over && came && came.t - down.t < 60 && g.every((x) => !x.over || x.free), o.label + ': it comes at the press and leaves strip and bar free', [down.t, came && came.t]);
    check(gone && gone.t - up.t > 450 && gone.t - up.t < 1000, o.label + ': it leaves half a second after the finger (' + (gone ? Math.round(gone.t - up.t) : '—') + ' ms)', gone);
    await press(o, T('value-up')); await sleep(300);
    check((await strip1(o)).over, o.label + ': after a tap on ＋ it stays long enough for the next one');
    await press(o, T('value-up')); await sleep(1700);
    check(!(await strip1(o)).over && (await comps(o)).find((c) => c.id === 'R1').value > 0, o.label + ': then it leaves');
    await press(o, T('scan-play')); await sleep(200);
    check(!(await strip1(o)).over, o.label + ': the scan bar is about the board, no sheet comes for it');
  });
}

// ================================================================ scan: the scan bar
// one frame of it: the line, the words, where they stand, and whether what the board draws says the same
const barNow = () => {
  const q = (s) => document.querySelector(s), r = (e) => { const b = e.getBoundingClientRect(); return Math.round(b.left * 2) / 2 + '…' + Math.round(b.right * 2) / 2; };
  const s = SPICE.UI.debug.analog(), ed = SPICE.UI.debug.editor(), say = (e) => e.textContent.replace(/\u00a0/g, ' '), v = (ed.sim && ed.sim.outputs) || {}, k = Object.keys(v)[0];
  return { x: s.scan.x, line: s.scan.line, value: Number(q('[data-testid=scan]').value), at: say(q('.sc-at > span')), out: say(q('.sc-out > span')), power: say(q('.sc-p > span')),
    where: [q('.an-scan .an-r'), q('.sc-at'), q('.sc-out')].map(r).join(' '), playing: q('[data-testid=scan-play]').getAttribute('aria-label'),
    board: k ? k + ' ' + (v[k] == null ? '' : SPICE.analog.show(Math.abs(v[k]) < 5e-4 ? 0 : v[k], 'V')) : '' };
};
const same = (list) => new Set(list).size === 1;

async function scan() {
  for (const size of [DESK, PHONE]) {
    section('scan  the scan bar (' + size.tag + ')');
    for (const id of ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6']) await on(size, id, { flags: '&fast=1' }, async (o) => {
      const D = await data(o), s = await film(o, barNow, 0), b = await dbg(o.page, () => { const e = document.querySelector('[data-testid=scan]'); return { min: Number(e.min), max: Number(e.max), step: Number(e.step), label: e.getAttribute('aria-label'), said: e.getAttribute('aria-valuetext') }; });
      check(b.min === 0 && b.max === D.lines.length - 1 && b.step === 1, o.label + ': one place for each of the ' + D.lines.length + ' lines', b);
      const at = D.at[D.lines.indexOf(D.opening)], said = at.name + ' = ' + at.value;
      check(s[0].x === D.opening && s[0].at === said && b.said.replace(/\u00a0/g, ' ') === said && b.label.includes(at.name), o.label + ': opens at 「' + said + '」', [s[0], b]);
    });
    await on(size, 'can-1', async (o) => {
      const D = await data(o), n = D.lines.length;
      await put(o, 'solution');
      const line = (v) => 'BAT = ' + v + ' V', words = await dbg(o.page, () => SPICE.UI.debug.analog().volts['OUT:OUT.P']);
      check(Math.abs(words - 3) < 1e-6 && (await film(o, barNow, 0))[0].out === 'OUT 3 V', o.label + ': 「OUT 3 V」 beside 「BAT = 9 V」', words);
      // a finger pulls it through all lines, and the board goes along
      const seen = [];
      await pull(o, 'scan', 1, 0, { steps: 54, ms: 16, each: async () => { seen.push((await film(o, barNow, 0))[0]); } });
      const lines = [...new Set(seen.map((s) => s.line))];
      check(lines.length >= n - 2 && lines[0] === n - 1 && lines[lines.length - 1] === 0 && lines.every((l, i) => !i || l < lines[i - 1]), o.label + ': pulled from one end to the other it stops line by line (a busy machine may miss two of the ' + n + ')', lines);
      check(seen.every((s) => s.at === line(D.lines[s.line])), o.label + ': the words follow', seen.filter((s) => s.at !== line(D.lines[s.line])).slice(0, 3));
      check(same(seen.map((s) => s.where)), o.label + ': slider and words stay where they are while it moves', [...new Set(seen.map((s) => s.where))]);
      let now = (await film(o, barNow, 60)).pop();
      check(now.line === 0 && now.at === line(0) && now.out === 'OUT 0 V' && now.board === now.out && now.power === '总功率 0 W', o.label + ': at 0 V everything reads 0', now);
      // ▶ from the end starts at the first line and takes 3 s; ⏸ stops it; ▶ goes on from there
      await pull(o, 'scan', 0, 1, { steps: 10 });
      let f = film(o, barNow, 3700);
      await sleep(60); await press(o, T('scan-play'));
      f = await f;
      const run = f.filter((s) => s.playing === D.words[1]), took = run.length ? run[run.length - 1].t - run[0].t : 0, went = [...new Set(run.slice(1).concat(f[f.length - 1]).map((s) => s.line))];   // the first picture is still that of the press
      check(took > 2700 && took < 3400, o.label + ': ▶ takes 3 s (' + Math.round(took) + ' ms)', took);
      check(went.length === n && went.every((l, i) => l === i), o.label + ': ▶ goes through all lines from the first to the last', went);
      check(same(f.map((s) => s.where)), o.label + ': nothing in the bar moves but the thumb', [...new Set(f.map((s) => s.where))]);
      now = f[f.length - 1];
      check(now.line === n - 1 && now.playing === D.words[0] && now.at === line(9) && now.out === 'OUT 3 V' && now.board === now.out, o.label + ': at the end it stays, and the button says ▶ again', now);
      f = film(o, barNow, 1500);
      await sleep(40); await press(o, T('scan-play')); await sleep(900); await press(o, T('scan-play'));
      f = await f;
      now = f[f.length - 1];
      const still = f.slice(-10);
      check(now.playing === D.words[0] && now.line > 2 && now.line < 9 && same(still.map((s) => s.x)) && now.board === now.out && now.at === line(D.lines[now.line]), o.label + ': ⏸ stops it where it is, and the bar and the board say the same', now);
      await press(o, T('scan-play')); await sleep(150);
      check((await analog(o)).scan.line >= now.line, o.label + ': ▶ goes on from there', [(await analog(o)).scan.line, now.line]);
      await pull(o, 'scan', 0.5, 0.25, { steps: 6 });
      now = (await film(o, barNow, 60)).pop();
      check(now.playing === D.words[0] && Math.abs(now.line - 4.5) < 1, o.label + ': a finger on the slider ends ▶', now);
      // a supply on the board has no switch: the bar lights up
      const flash = film(o, () => ({ on: document.querySelector('.an-scan').classList.contains('flash') }), 900);
      await sleep(60); await o.P.tap(await dbg(o.page, () => { const r = SPICE.UI.debug.targetRect('input:BAT'); return { x: r.x + r.w / 2, y: r.y + r.h / 2 }; }));
      const lit = await flash, first = lit.find((s) => s.on);
      check(first && !lit[0].on && !lit[lit.length - 1].on, o.label + ': BAT tapped on the board makes the scan bar flash once', lit.filter((s) => s.on).length);
      // the sheet moves it too: press and pull on it
      const id = size.touch ? 'paper-strip' : 'paper', B = await box(o, T(id));
      await o.P.drag({ x: B.cx, y: B.b - 4 }, { x: B.cx, y: B.y + B.h * 0.55 }, { steps: 12 });
      now = (await film(o, barNow, 60)).pop();
      check(Math.abs(now.line - n * 0.5) < 2.5 && now.value === now.line, o.label + ': pulled on the 打印纸 the bar goes along', now);
      // keys
      await dbg(o.page, () => document.querySelector('[data-testid=scan]').focus());
      const key = async (k) => { await o.page.keyboard.press(k); return (await analog(o)).scan.line; };
      const keys = [await key('Home'), await key('ArrowRight'), await key('ArrowRight'), await key('ArrowLeft'), await key('End')];
      check(keys.join() === [0, 1, 2, 1, n - 1].join(), o.label + ': Home, →, →, ←, End', keys);
      // a run has the board for itself
      await press(o, T('run'));
      await waitFor(o.page, () => SPICE.UI.debug.analog().printed > 2, null, 3000);
      check(await dbg(o.page, () => ['scan', 'scan-play', 'value-slider'].every((id) => document.querySelector('[data-testid=' + id + ']').disabled)), o.label + ': while a run prints, the bar waits');
      await waitFor(o.page, () => !SPICE.UI.debug.state().running, null, 4000);
      await shot(o, 'scan');
    });
  }
}

// ================================================================ waves: the same bar over time
async function waves() {
  const dist = require('./fixtures/v16-play.js').build();
  for (const size of [PHONE, DESK]) {
    section('waves  the waveform levels of v1.7 (' + size.tag + ')');
    for (const id of ['spi-1', 'spi-2', 'spi-4', 'spi-3', 'spi-5']) await on(size, id, { dist }, async (o) => {
      const D = await data(o);
      await put(o, 'solution');
      let now = (await film(o, barNow, 80)).pop();
      check(Math.abs(now.x - D.stop / 4) < D.stop * 0.02 && /^t = /.test(now.at) && now.out.indexOf(D.out + ' ') === 0, o.label + ': opens at a quarter of the time, 「' + now.at + '」 「' + now.out + '」', now);
      // ▶ from the start: 4 s, smooth; checked on two levels to its end
      await pull(o, 'scan', 0.25, 0, { steps: 8 });
      const all = id === 'spi-1' || id === 'spi-5', cut = all ? 4700 : 1200;
      let f = film(o, barNow, cut);
      await sleep(50); await press(o, T('scan-play'));
      f = await f;
      const run = f.filter((s) => s.playing === D.words[1]), xs = [...new Set(run.map((s) => s.x))];
      check(xs.length > (all ? 30 : 6) && xs.every((x, i) => !i || x > xs[i - 1]), o.label + ': ▶ moves smoothly through the time (' + xs.length + ' pictures)', xs.length);
      check(same(f.map((s) => s.where)), o.label + ': nothing in the bar moves but the thumb', [...new Set(f.map((s) => s.where))]);
      if (all) {
        const took = run[run.length - 1].t - run[0].t;
        check(took > 3700 && took < 4500, o.label + ': ▶ takes 4 s (' + Math.round(took) + ' ms)', took);
      } else await press(o, T('scan-play'));
      now = (await film(o, barNow, 80)).pop();
      check(now.playing === D.words[0] && now.board === now.out && (!all || Math.abs(now.x - D.stop) < 1e-12), o.label + ': when it stops the bar and the board say the same, 「' + now.out + '」', now);
      // a value: the curve goes along
      const part = (await comps(o)).find((c) => c.value > 0);
      if (part) {
        await tapPart(o, part.id);
        const before = await text(o, '.vs-v');
        await press(o, T('value-down')); await sleep(260);
        check(await text(o, '.vs-v') !== before && (await comps(o)).find((c) => c.id === part.id).value < part.value, o.label + ': ' + part.id + ' one step smaller: 「' + before + '」 → 「' + await text(o, '.vs-v') + '」');
      }
      await shot(o, 'wave');
    });
    await on(size, 'spi-1', { tutorial: true, dist }, async (o) => {
      const steps = await guideOf(o), r = await follow(o, steps);
      check(r && typeof r.passed === 'boolean', o.label + ': its ' + steps.length + ' bubbles lead to 「运行测试」', r);
    });
  }
}

// ================================================================ guide: every bubble, as it says
const tut = (o) => dbg(o.page, () => SPICE.UI.debug.state().tutorial);
/** Waits until bubble i (from 0) is up and has come to its place. */
async function bubble(o, i, ms) {
  const ok = await waitFor(o.page, (i) => { const t = SPICE.UI.debug.state().tutorial; return !!t && t.index === i && !SPICE.UI.debug.state().running; }, i, ms || 6000);
  await sleep(450);
  return ok;
}
const pinOf = (s) => ({ comp: s.slice(0, s.lastIndexOf('.')), pin: s.slice(s.lastIndexOf('.') + 1) });
/** What the bubble on show asks for, done with the pointer. */
async function obey(o) {
  const t = await tut(o), kind = t.until.split(':')[0], rest = t.until.slice(kind.length + 1);
  if (kind === 'next') await press(o, T('tutorial-next'));
  else if (kind === 'placed') await press(o, T('palette-' + rest));
  else if (kind === 'wire') { const m = /^(.+)-([^-]+)$/.exec(rest); await o.H.wire(pinOf(m[1]), pinOf(m[2])); }
  else if (kind === 'value') { if (t.target !== 'strip') await tapPart(o, rest); await press(o, T('value-up')); }
  else if (kind === 'scanned') await pull(o, 'scan', (await box(o, T('scan'))) && await dbg(o.page, () => { const e = document.querySelector('[data-testid=scan]'); return e.value / e.max; }), 0.35, { steps: 14 });
  else if (kind === 'ran') await press(o, T('run'));
  await sleep(60);
  return t;
}
/** The verdict of a run that has been started: { passed, stars, ms }. */
async function verdict(o, t0) {
  await waitFor(o.page, () => { const s = SPICE.UI.debug.state(), f = document.querySelector('[data-testid=fail-message]'); return !s.running && !!s.lastResult && (s.result || (f && !f.hidden)); }, null, 8000);
  const ms = Date.now() - t0, last = await dbg(o.page, () => SPICE.UI.debug.state().lastResult);
  return Object.assign({ ms }, last);
}
// where the bubble stands and what it covers; and its text's rows
const bubbleNow = async (o) => Object.assign({ rows: (await rows(o, T('tutorial') + ' .txt'))[0] || [] }, await dbg(o.page, () => {
  const r = (e) => { if (!e || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, r: b.right, b: b.bottom }; };
  const q = (s) => document.querySelector(s), D = SPICE.UI.debug, s = D.state(), t = D.targetRect(s.tutorial.target), B = r(q('[data-testid=tutorial]')), txt = q('[data-testid=tutorial] .txt');
  const cut = (a, w) => (!a || !w ? 0 : Math.max(0, Math.min(a.r, w.r) - Math.max(a.x, w.x)) * Math.max(0, Math.min(a.b, w.b) - Math.max(a.y, w.y)));
  const part = (x) => { const p = D.targetRect(x); return p && { x: p.x, y: p.y, r: p.x + p.w, b: p.y + p.h }; };
  return { text: txt.textContent, view: s.tutorial.view, box: B, vw: innerWidth, vh: innerHeight,
    on: { target: cut(B, t && { x: t.x, y: t.y, r: t.x + t.w, b: t.y + t.h }), strip: cut(B, r(q('.an-strip'))), bar: cut(B, r(q('.an-scan'))), small: cut(B, r(q('.an-small'))), sheet: cut(B, r(q('[data-testid=paper]'))), run: cut(B, r(q('[data-testid=run]'))),
      parts: D.getCircuit().comps.reduce((a, c) => a + cut(B, part('comp:' + c.id)), 0), ends: SPICE.LEVELS.filter((l) => l.id === s.level).reduce((a, L) => a.concat(L.inputs.map((n) => 'input:' + n), L.outputs.map((n) => 'output:' + n)), []).reduce((a, x) => a + cut(B, part(x)), 0) },
    sheetSeen: [q('[data-testid=paper]'), q('[data-testid=paper-strip]')].some((c) => { const b = r(c); if (!b) return false; const e = document.elementFromPoint((b.x + b.r) / 2, (b.y + b.b) / 2); return e === c; }) };
}));

async function follow(o, steps) {
  for (let i = 0; i < steps.length; i++) {
    const at = o.label + ' bubble ' + (i + 1);
    if (!check(await bubble(o, i), at + ' of ' + steps.length + ' comes', await tut(o))) return false;
    const f = await bubbleNow(o), kind = (steps[i].until || 'next').split(':')[0];
    check(f.text === steps[i].text && f.view === 'ok', at + ': 「' + steps[i].text.slice(0, 14) + '…」, what it points at is in view', [f.text, f.view]);
    check(f.box.x >= 0 && f.box.y >= 0 && f.box.r <= f.vw && f.box.b <= f.vh && f.on.target === 0 && f.on.run === 0, at + ': stands on the screen, not on what it points at nor on 「运行测试」', [f.box, f.on]);
    check(!alone(f.rows), at + ': no 1–2 characters alone on its last row', f.rows);
    if (steps[i].target === 'truth') check(f.sheetSeen, at + ': the 打印纸 is on the screen');
    if (kind === 'value') {
      const id = (await tut(o)).until.slice(6);
      check(f.on.strip === 0 && f.on.small === 0 && f.on.sheet === 0, at + ': keeps off the value strip and the pencil line', f.on);
      check((await tut(o)).target === 'comp:' + id && await dbg(o.page, () => document.querySelector('.an-strip').dataset.kind) === 'none', at + ': nothing is selected yet, the ring is round the part', await tut(o));
      // the middle of the ring, twice: selected, and still selected
      for (const n of [1, 2]) { await tapPart(o, id); await sleep(200); check(await text(o, '.vs-t b') === id && (await tut(o)).target === 'strip', at + ': tap ' + n + ' on ' + id + ': the value strip has it, and the ring', await tut(o)); }
      const g = await bubbleNow(o);
      check(g.on.strip === 0 && g.on.small === 0 && g.on.sheet === 0, at + ': still off the value strip and the pencil line', g.on);
      await shot(o, 'guide-' + String(i + 1).padStart(2, '0') + 'b');
      // three quick steps: the next bubble waits until the finger rests
      await press(o, T('value-up')); await sleep(350); await press(o, T('value-up')); await sleep(350); await press(o, T('value-down')); await sleep(300);
      check((await tut(o)).index === i, at + ': does not run away while the player is still stepping through the values', await tut(o));
      continue;
    }
    if (kind === 'scanned') check(f.on.bar === 0 && f.on.ends === 0 && (o.size.w < 700 && o.size.w > o.size.h || f.on.parts === 0), at + ': the bar, BAT and OUT are free, and the parts too where there is room', f.on);
    if (kind === 'ran') check(f.on.strip === 0 && f.on.small === 0 && f.on.sheet === 0, at + ': value strip and pencil line are free: the player may still be choosing values', f.on);
    await shot(o, 'guide-' + String(i + 1).padStart(2, '0'));
    if (kind === 'ran') { const t0 = Date.now(); await obey(o); return verdict(o, t0); }
    await obey(o);
  }
}
const guideOf = (o) => dbg(o.page, (id) => SPICE.LEVELS.find((l) => l.id === id).tutorial, o.level);

async function guide(sizes) {
  for (const size of sizes) {
    section('guide  can-1 as its bubbles say (' + size.tag + ')');
    await on(size, 'can-1', { tutorial: true }, async (o) => {
      const r = await follow(o, await guideOf(o));
      check(r && r.passed && r.stars === 3 && r.ms <= 2000, o.label + ': 「运行测试」 passes with ★★★ within 2 s', r);
      check(!o.H.misses.length && !o.H.stats.pans, o.label + ': every wire landed where the bubble says, without moving the view', [o.H.misses, o.H.stats]);
      await sleep(900);
      check(!await tut(o), o.label + ': the guide is over');
      await shot(o, 'guide-over');
    });
  }
}

// ================================================================ detours: the guide and a player with a mind of his own
const wires = (o) => dbg(o.page, () => SPICE.UI.debug.getCircuit().wires.map((w) => w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin));
const wire = (o, a, b) => o.H.wire(pinOf(a), pinOf(b));
/** Bubble i (from 1) must be up, pointing at this. */
async function at(o, i, target, why) { const ok = await bubble(o, i - 1), t = await tut(o); return check(ok && (!target || t.target === target), o.label + ': ' + why + ' → bubble ' + i + (target ? ', at ' + target : ''), t); }
/** Does what the bubbles say until the guide is over; → the verdict of its run. */
async function finish(o) {
  let t0 = 0;
  for (let n = 0; n < 16; n++) {
    const t = await tut(o);
    if (!t) break;
    await bubble(o, t.index);
    const f = await bubbleNow(o);
    if (f.on.target > 0) check(false, o.label + ': bubble ' + (t.index + 1) + ' lies on what it points at', f.on);
    t0 = Date.now();
    const did = await obey(o);
    if (did.until === 'ran') return verdict(o, t0);
    if (!await waitFor(o.page, (i) => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index !== i; }, t.index, 5000)) { check(false, o.label + ': stuck at bubble ' + (t.index + 1), did); return null; }
  }
  return null;
}
/** The first two bubbles read; then bubble 3, or the one that the parts on the board are at. */
const start = async (o, i) => { for (let i = 0; i < 2; i++) { await bubble(o, i); await press(o, T('tutorial-next')); } await bubble(o, i || 2); };
const TWO = { comps: [{ id: 'R1', type: 'R', x: 500, y: 190, value: 10e3 }, { id: 'R2', type: 'R', x: 500, y: 410, value: 10e3 }], wires: [] };
const DIVIDER = [['IN:BAT.P', 'R1.1'], ['R1.2', 'OUT:OUT.P'], ['R1.2', 'R2.1'], ['R2.2', 'GND.P']];
const passes = (o, r) => check(r && r.passed && r.stars === 3, o.label + ': and it ends with ★★★', r);

async function detours() {
  section('detours  the guide of can-1 in other orders');
  // a resistor has no front: BAT at its lower end, OUT at its upper one; the second one wired to OUT instead of to the first
  await on(PHONE, 'can-1', { tutorial: true }, async (o) => {
    await start(o);
    await press(o, T('palette-R')); await at(o, 4, 'pin:R1.1', 'the first resistor');
    await wire(o, 'IN:BAT.P', 'R1.2'); await at(o, 5, 'pin:R1.1', 'BAT at its other end is as good');
    await wire(o, 'OUT:OUT.P', 'R1.1'); await at(o, 6, 'palette:R', 'OUT at the end that is left');
    await press(o, T('palette-R')); await at(o, 7, 'pin:R2.1', 'the second resistor');
    await wire(o, 'R2.2', 'OUT:OUT.P'); await at(o, 8, 'pin:R2.1', 'wired to OUT, which is the same point');
    passes(o, await finish(o));
    check((await wires(o)).length === 4, o.label + ': four wires were enough', await wires(o));
  });
  // both resistors at once, and the second one takes the place of the first
  await on(DESK, 'can-1', { tutorial: true }, async (o) => {
    await start(o);
    await press(o, T('palette-R')); await press(o, T('palette-R')); await at(o, 4, 'pin:R1.1', 'two resistors at once');
    await wire(o, 'IN:BAT.P', 'R2.1'); await at(o, 5, 'pin:R2.2', 'BAT at the second one: now that is the first');
    await wire(o, 'R2.2', 'OUT:OUT.P'); await at(o, 7, 'pin:R1.1', 'the other resistor is on the board already');
    await wire(o, 'R1.2', 'GND.P'); await sleep(700); await at(o, 7, 'pin:R1.1', 'GND first is right too');
    await wire(o, 'R1.1', 'R2.2'); await at(o, 9, 'comp:R2', 'all four wires are there');
    passes(o, await finish(o));
  });
  // a part goes when the guide is nearly done
  await on(PHONE, 'can-1', { tutorial: true }, async (o) => {
    await put(o, TWO); await start(o, 3);
    for (const [a, b] of DIVIDER) await wire(o, a, b);
    await at(o, 9, 'comp:R1', 'everything wired');
    await tapPart(o, 'R1'); await press(o, T('delete')); await at(o, 3, 'palette:R', 'the first resistor deleted');
    await press(o, T('palette-R')); await at(o, 4, 'pin:R1.1', 'a new one');
    passes(o, await finish(o));
  });
  // the parts somewhere else, in the corners of the board
  await on(SHORT, 'can-1', { tutorial: true }, async (o) => {
    await start(o);
    await o.H.place({ id: 'R1', type: 'R', x: 760, y: 480 }); await at(o, 4, 'pin:R1.1', 'the resistor dragged to the lower right');
    const f = await bubbleNow(o); check(f.on.parts === 0, o.label + ': the bubble leaves that corner to it', f.on);
    await wire(o, 'IN:BAT.P', 'R1.1'); await bubble(o, 4); await wire(o, 'R1.2', 'OUT:OUT.P'); await bubble(o, 5);
    await o.H.place({ id: 'R2', type: 'R', x: 160, y: 120 }); await at(o, 7, 'pin:R2.1', 'the second one dragged to the upper left');
    const g = await bubbleNow(o); check(g.on.parts === 0, o.label + ': the bubble leaves both corners to them', g.on);
    passes(o, await finish(o));
    check((await comps(o)).every((c) => (c.x > 700 && c.y > 400) || (c.x < 240 && c.y < 200)), o.label + ': the parts are where the player put them', await comps(o));
  });
  // the value first: the strip is there as soon as the part is
  await on(DESK, 'can-1', { tutorial: true }, async (o) => {
    await start(o);
    await press(o, T('palette-R')); await press(o, T('value-up')); await at(o, 4, 'pin:R1.1', 'a value chosen at once');
    for (const i of [4, 5]) { await obey(o); await bubble(o, i); }
    await obey(o); await bubble(o, 6); await obey(o); await bubble(o, 7); await obey(o);
    await at(o, 10, 'scan', 'the value was changed long ago: that bubble is left out');
    passes(o, await finish(o));
  });
}
async function away() {
  section('away  the guide of can-1 left, closed, typed past, run past');
  // away and back: the guide goes on where the board is
  await on(PHONE, 'can-1', { tutorial: true }, async (o) => {
    const back = async (i, why) => { await sleep(450); await o.page.reload(); await o.page.waitForSelector(T('scan-bar'), { state: 'attached' }); await sleep(300); await at(o, i, null, 'reloaded ' + why); };
    await back(1, 'before the first part');
    await start(o); await press(o, T('palette-R')); await bubble(o, 3); await back(4, 'with one resistor');
    await obey(o); await bubble(o, 4); await obey(o); await bubble(o, 5); await back(6, 'with two wires');
    for (const i of [6, 7, 8]) { await obey(o); await bubble(o, i); }
    await back(9, 'with the whole circuit'); await obey(o); await bubble(o, 9); await back(10, 'with another value');
    passes(o, await finish(o));
    await press(o, T('retry')); await sleep(400); check(!await tut(o), o.label + ': after the pass there is no bubble left');
  });
  // closed: it stays closed, and the level goes on without it
  await on(SIDE, 'can-1', { tutorial: true }, async (o) => {
    await start(o); await press(o, T('palette-R')); await bubble(o, 3); await press(o, T('tutorial-skip')); await sleep(200);
    check(!await tut(o), o.label + ': 「关闭教程」 closes it');
    await sleep(400); await o.page.reload(); await o.page.waitForSelector(T('scan-bar'), { state: 'attached' }); await sleep(500);
    check(!await tut(o) && (await comps(o)).length === 1, o.label + ': it stays closed after a reload, the board is kept');
    await press(o, T('palette-R')); await sleep(200);
    for (const [a, b] of DIVIDER) await wire(o, a, b);
    await tapPart(o, 'R1'); await press(o, T('value-up'));
    const t0 = Date.now(); await press(o, T('run')); passes(o, await verdict(o, t0));
  });
  // typed: two lines are the whole circuit
  await on(DESK, 'can-1', { tutorial: true }, async (o) => {
    await start(o);
    await o.page.locator(T('netlist-input')).fill('R1 BAT OUT 20k\nR2 OUT 0 10k'); await sleep(900);
    await at(o, 10, 'scan', 'both resistors typed into the 网表, with their values');
    passes(o, await finish(o));
  });
  // 「运行测试」 before its bubble: a failure changes nothing, a pass ends the guide
  await on(DESK, 'can-1', { tutorial: true }, async (o) => {
    await put(o, TWO); await start(o, 3);
    for (const [a, b] of DIVIDER) await wire(o, a, b);
    await bubble(o, 8);
    let t0 = Date.now(); await press(o, T('run'));
    const r = await verdict(o, t0); check(r && !r.passed, o.label + ': run with two equal resistors: fails', r);
    await at(o, 9, 'comp:R1', 'after the failure');
    await tapPart(o, 'R1'); await press(o, T('value-up'));
    t0 = Date.now(); await press(o, T('run')); passes(o, await verdict(o, t0));
    await sleep(500); await press(o, T('retry')); await sleep(500);
    check(!await tut(o), o.label + ': who has passed needs no more bubbles', await tut(o));
  });
}

// ================================================================ can-1 … can-6: the circuits of the tier, by hand
/** What the engine says of a circuit, and its netlist (worked out in the page, from the data of the level). */
const truthOf = (o, c) => dbg(o.page, ([id, c]) => {
  const L = SPICE.LEVELS.find((l) => l.id === id), A = SPICE.analog, r = A.run(L, c), list = (c) => c.comps.map((x) => x.type + ' ' + (x.value || '')).sort().join('; ');
  return { passed: r.passed, stars: r.stars, message: r.errors[0] || r.message, blocked: r.errors.length > 0 || !!A.trouble(L, r), deck: A.deck(L, c).body, list: list(c) };
}, [o.level, c]);
/** Drags the parts of a circuit out of the 零件栏, chooses their values at the strip and draws the wires. → the ids they got. */
async function assemble(o, c) {
  const idOf = {};
  for (const [i, part] of c.comps.entries()) {
    idOf[part.id] = await o.H.place(part);
    if (!(part.value > 0)) continue;
    const list = await listOf(o, part.type), k = list.reduce((b, x, j) => (Math.abs(Math.log(x.v / part.value)) < Math.abs(Math.log(list[b].v / part.value)) ? j : b), 0), from = (await strip1(o)).k, n = list.length - 1;
    if (i % 2) for (let j = from; j !== k; j += Math.sign(k - from)) await press(o, T(k > from ? 'value-up' : 'value-down'));
    else if (k !== from) await pull(o, 'value-slider', from / n, k / n, { steps: 6, ms: 8 });
  }
  const pin = (e) => ({ comp: idOf[e.comp] || e.comp, pin: e.pin });
  for (const w of c.wires) await o.H.wire(pin(w.a), pin(w.b));
  return idOf;
}
/** Presses 「运行测试」 and reads the card that comes: { passed, stars, title, text }. */
async function runIt(o) {
  const t0 = Date.now(); await press(o, T('run'));
  const r = await verdict(o, t0);
  return Object.assign(r, r.passed ? {} : { title: await text(o, '.fail-msg .t'), text: (await text(o, '.fail-msg .d') || '').replace(/\s*\n\s*/g, ' ') });
}
async function byHand(id) {
  require('../src/logic.js'); require('../src/levels.js');
  const others = require('./fixtures/v16-can.js')(globalThis.SPICE)[id] || [], L = globalThis.SPICE.LEVELS.find((l) => l.id === id);
  const list = [['the reference', L.solution]].concat(others.map((b) => [b.name, b.circuit]), L.wrong.map((w) => [w.why.split('：')[0], w.circuit]));
  for (const size of [DESK, PHONE]) {
    section(id + '  「' + L.title + '」 by hand (' + size.tag + ')');
    await on(size, id, { flags: '&fast=1' }, async (o) => {
      for (const [name, c] of list) {
        const want = await truthOf(o, c), at = o.label + ', ' + name;
        if ((await comps(o)).length || (await wires(o)).length) await press(o, T('clear'));
        await assemble(o, c);
        const got = await truthOf(o, await dbg(o.page, () => SPICE.UI.debug.getCircuit())), net = await dbg(o.page, () => document.querySelector('[data-testid=netlist-input]').value.trim());
        check(got.list === want.list && got.message === want.message && net === got.deck.trim(), at + ': built with ' + (size.touch ? 'one finger' : 'the mouse') + ', and the 网表 has it', [got.list, want.list, net, got.deck]);
        const r = await runIt(o);
        if (want.passed) check(r.passed && r.stars === want.stars, at + ': passes with ' + '★'.repeat(want.stars), r);
        else check(!r.passed && r.text === want.message && r.title.length > 3, at + ': 「' + r.title + '」 「' + r.text + '」', [r, want.message]);
        await press(o, T(want.passed ? 'retry' : 'fail-close')); await sleep(50);
      }
      check(!o.H.misses.length, o.label + ': every part and every wire landed where it was aimed', o.H.misses.slice(0, 3));
      await shot(o, 'by-hand');
    });
  }
}
const LEVELS = {};
for (let k = 1; k <= 6; k++) LEVELS['can-' + k] = () => byHand('can-' + k);

// ================================================================ typed: the 网表 and the board say the same
async function typed() {
  // the 网表 has a tab of its own on a phone
  const tab = async (o, t) => { const b = await box(o, '.lv-tabs .tab-' + t); if (b) { await o.P.tap(mid(b)); await sleep(80); } };
  /** Types a 网表 and waits until it is read: { status, lines marked, parts, strip }. */
  const type = async (o, src) => {
    await tab(o, 'net'); await o.page.locator(T('netlist-input')).fill(src);
    await waitFor(o.page, () => !document.querySelector('[data-testid=netlist-status]').classList.contains('busy')); await sleep(40);
    return said(o);
  };
  const said = (o) => dbg(o.page, () => { const e = document.querySelector('[data-testid=netlist-status]'), b = document.querySelector('.vs-t b'); return { ok: e.classList.contains('ok'), err: e.classList.contains('err'), status: e.innerText.replace(/\u00a0/g, ' ').split('\n').map((x) => x.trim()).filter(Boolean), marks: Array.from(document.querySelectorAll('.nl-gutter .err')).map((x) => x.textContent).join(),
    parts: SPICE.UI.debug.getCircuit().comps.map((c) => c.id + ' ' + c.type + (c.value ? ' ' + SPICE.analog.card(c.value) : '')).join(', '), wires: SPICE.UI.debug.getCircuit().wires.length, strip: document.querySelector('.an-strip').dataset.kind === 'none' ? '' : b.textContent + ' ' + document.querySelector('.vs-v').textContent.replace(/\u00a0/g, ' '), k: Number(document.querySelector('[data-testid=value-slider]').value) }; });
  for (const size of [DESK, PHONE]) {
    section('typed  a value from the 网表 (' + size.tag + ')');
    await on(size, 'can-2', { flags: '&fast=1' }, async (o) => {
      const words = (k, p) => dbg(o.page, ([k, p]) => SPICE.I18N.t(k, p).replace(/\u00a0/g, ' '), [k, p || {}]), list = await listOf(o, 'R'), k = (v) => list.findIndex((x) => x.v === v), ok = await words('ui.net.synced');
      await put(o, 'solution'); await tapPart(o, 'R1');
      const out = (await strip1(o)).ink;
      let s = await type(o, 'R1 BAT OUT 1k\nR2 OUT 0 330');
      check(s.ok && s.status.join() === ok && s.parts === 'R1 R 1k, R2 R 330' && s.wires === 4 && s.strip === 'R1 1 kΩ' && s.k === k(1000), o.label + ': 「R1 BAT OUT 1k」: the part has it, and the strip, where R1 is still selected', s);
      await tab(o, 'main'); await sleep(80);
      const t = await strip1(o); check(t.ink !== out && t.board[1].startsWith(t.now) && t.now.length > 3, o.label + ': the pencil line and what flows go along: 「' + t.now + '」', t);
      // a value between two steps: the next one, and the 网表 says so
      s = await type(o, 'R1 BAT OUT 460\nR2 OUT 0 330');
      check(s.ok && s.status.length === 2 && /R1.*460 Ω.*470 Ω/.test(s.status[1]) && s.parts === 'R1 R 470, R2 R 330' && s.strip === 'R1 470 Ω' && s.k === k(470), o.label + ': 「460」 is not on the list: 「' + s.status[1] + '」', s);
      s = await type(o, 'R1 BAT OUT 47meg\nR2 OUT 0 330');
      check(s.ok && s.parts === 'R1 R 10k, R2 R 330' && s.k === list.length - 1, o.label + ': 「47meg」: the largest there is', s);
      s = await type(o, 'r1 bat out 4.7K\nR2 OUT GND 330');
      check(s.ok && s.status.length === 1 && s.parts === 'R1 R 4.7k, R2 R 330' && s.wires === 4, o.label + ': small letters, 「GND」 for 0', s);
      s = await type(o, 'R1 BAT OUT\nR2 OUT 0 330');
      check(s.ok && s.parts === 'R1 R 10k, R2 R 330', o.label + ': without a value: the one a new part has', s);
      // what cannot be read changes nothing, says which line and why, and marks it
      const was = [s.parts, s.wires, s.strip].join();
      for (const [src, line, why] of [['R1 BAT OUT xyz\nR2 OUT 0 330', 1, /R1.*“xyz”/], ['R1 BAT OUT 680\nR2 OUT 0 0', 2, /R2.*大于 0/], ['R1 BAT OUT -5k\nR2 OUT 0 330', 1, /R1.*大于 0/], ['R1 BAT OUT 680\nR1 OUT 0 330', 2, /R1 重复/], ['R1 BAT OUT 680\nD1 OUT 0 D', 2, /这一关不能用 D/], ['R1 BAT\nR2 OUT 0 330', 1, /R1.*两个节点/], ['R1 BAT OUT 4k7\nR2 OUT 0 330', 1, /“4k7”.*4\.7k/]]) {
        const e = await type(o, src);
        check(e.err && e.marks === String(line) && e.status[0].startsWith(await words('ui.net.line', { n: line, msg: '' })) && why.test(e.status[0]) && [e.parts, e.wires, e.strip].join() === was, o.label + ': 「' + src.split('\n')[line - 1] + '」: 「' + e.status[0] + '」, and the board stays', e);
      }
      // 「运行测试」 does not test another circuit than the one that is written there; a button brings the board's 网表 back
      await tab(o, 'main'); await press(o, T('run')); await sleep(120);
      const title = await text(o, '.fail-msg .t');
      check(title === await words('ui.fail.netTitle') && !(await dbg(o.page, () => SPICE.UI.debug.state().running)), o.label + ': 「运行测试」 waits: 「' + title + '」', title);
      await shot(o, 'typed-wrong');
      await dbg(o.page, (t) => { const b = Array.from(document.querySelectorAll('.fail-msg button')).find((b) => b.textContent.includes(t)); b.setAttribute('data-testid', 'net-drop'); }, await words('ui.fail.netDrop'));
      await press(o, T('net-drop')); await sleep(80); s = await said(o);
      check(!s.err && !s.marks && (await strip1(o)).net === 'R1 BAT OUT 10k\nR2 OUT 0 330', o.label + ': its button brings back what is on the board', s);
      // Changing the board must keep an unreadable draft and its line marker.
      await type(o, 'R1 BAT OUT xyz\nR2 OUT 0 330'); await tab(o, 'main');
      await press(o, T('value-down')); await sleep(80); s = await said(o);
      check(s.err && s.marks === '1' && (await strip1(o)).net === 'R1 BAT OUT xyz\nR2 OUT 0 330' &&
        s.k === list.length - 2 && s.parts === 'R1 R ' + list[s.k].card + ', R2 R 330',
        o.label + ': − changes R1 on the board and keeps the pending 网表 error', s);
      // who types and presses at once loses nothing: what is written is read first
      if (size === DESK) {
        await o.page.locator(T('netlist-input')).fill('R1 BAT OUT 1.5k\nR2 OUT 0 330'); await press(o, T('value-down')); await sleep(60); s = await said(o);
        check(s.parts === 'R1 R 1k, R2 R 330' && (await strip1(o)).net === 'R1 BAT OUT 1k\nR2 OUT 0 330', o.label + ': 「1.5k」 typed and − pressed at once: 1 kΩ', s);
        await o.page.locator(T('netlist-input')).fill('R1 BAT OUT 1.5k\nR2 OUT 0 zz'); await pull(o, 'scan', 0, 0.5, { steps: 6 }); s = await said(o);
        check(s.err && s.marks === '2' && s.parts === 'R1 R 1k, R2 R 330' && (await analog(o)).scan.line > 3 && (await strip1(o)).net.endsWith('zz'), o.label + ': the scan bar moves and leaves a line that is still wrong as it is', s);
      }
    });
    // the other kinds: where the list is coarse, a width, and a length that cannot be chosen
    await on(size, 'can-1', { flags: '&fast=1' }, async (o) => {
      const s = await type(o, 'R1 BAT OUT 4.7k\nR2 OUT 0 5k');
      check(s.ok && /4\.7 kΩ.*5 kΩ/.test(s.status[1]) && s.parts === 'R1 R 5k, R2 R 5k', o.label + ': 「4.7k」 where there are only 1, 2, 5, 10 …: 「' + s.status[1] + '」', s);
    });
    await on(size, 'can-6', { flags: '&fast=1' }, async (o) => {
      let s = await type(o, 'M1 OUT IN vdd vdd PMOS W=25u L=10u\nM2 OUT IN 0 0 NMOS W=10u L=10u');
      check(s.ok && s.status.length === 1 && s.parts === 'M1 PMOS 25u, M2 NMOS 10u' && s.wires === 6, o.label + ': two transistors with their widths', s);
      await tab(o, 'main'); await tapPart(o, 'M1'); await tab(o, 'net');
      s = await type(o, 'M1 OUT IN vdd vdd PMOS W=30u L=10u\nM2 OUT IN 0 0 NMOS W=10u L=5u');
      check(s.ok && s.status.length === 3 && /M1.*30 µm.*25 µm/.test(s.status[1]) && /M2.*10 µm/.test(s.status[2]) && s.strip === 'M1 25 µm', o.label + ': 「' + s.status.slice(1).join('」 「') + '」', s);
      await shot(o, 'typed');
    });
    await on(size, 'can-5', { flags: '&fast=1' }, async (o) => {
      const s = await type(o, 'R1 BAT N1 4.7k\nD1 0 N1 DZ\nQ1 BAT N1 OUT NPN');
      check(s.ok && s.parts === 'R1 R 4.7k, D1 DZ, Q1 NPN' && s.wires === 6, o.label + ': a zener and an NPN', s);
      await tab(o, 'main'); const r = await runIt(o); check(r.passed, o.label + ': and the typed circuit passes', r);
    });
  }
}

// ================================================================ keep: undo, leaving and coming back, another language, the next level
const boardOf = (o) => dbg(o.page, () => { const D = SPICE.UI.debug, c = D.getCircuit(), end = (e) => e.comp + '.' + e.pin, a = D.analog();
  return { parts: c.comps.map((x) => x.id + ' ' + x.type + ' ' + (x.value ? SPICE.analog.card(x.value) : '-') + ' @' + x.x + ',' + x.y).sort().join('; '), wires: c.wires.map((w) => [end(w.a), end(w.b)].sort().join('-')).sort().join('; '), net: document.querySelector('[data-testid=netlist-input]').value, line: a.scan.line, strip: document.querySelector('.an-strip').dataset.kind === 'none' ? '' : document.querySelector('.vs-t b').textContent + ' ' + document.querySelector('.vs-v').textContent.replace(/\u00a0/g, ' ') }; });
const boardOnly = (b) => b.parts + ' | ' + b.wires + ' | ' + b.net;
const setBar = (o, k) => dbg(o.page, (k) => { const e = document.querySelector('[data-testid=scan]'); e.value = k; e.dispatchEvent(new Event('input', { bubbles: true })); }, k);
async function keep() {
  for (const size of [DESK, PHONE]) {
    section('keep  undo, leave and come back (' + size.tag + ')');
    await on(size, 'can-2', { flags: '&fast=1' }, async (o) => {
      const undo = async () => { const b = await box(o, '.toast button'); if (!check(!!b, o.label + ': the toast offers 「撤销」')) return; await o.P.tap(mid(b)); await sleep(80); };
      await put(o, 'solution'); await tapPart(o, 'R2'); await press(o, T('value-up'));
      const was = await boardOf(o);
      await press(o, T('clear')); let b = await boardOf(o);
      check(!b.parts && !b.wires && !b.net && !b.strip, o.label + ': 清空 leaves nothing, on the strip neither', b);
      await undo(); b = await boardOf(o);
      check(boardOnly(b) === boardOnly(was) && /R2 OUT 0 470/.test(b.net), o.label + ': 「撤销」 brings back parts, wires and values', [was, b]);
      await tapPart(o, 'R2'); await press(o, T('delete')); b = await boardOf(o);
      check(!/R2/.test(b.parts) && !b.strip, o.label + ': R2 deleted, the strip is empty', b);
      await tapPart(o, 'R1'); await press(o, T('value-up')); await undo(); b = await boardOf(o);
      check(b.net === 'R1 BAT OUT 1k\nR2 OUT 0 470' && b.wires === was.wires && b.strip === 'R1 1 kΩ', o.label + ': another value chosen, then 「撤销」: R2 is back with its value, and the new one stays', b);
      await tapPart(o, 'R1'); await press(o, T('delete')); await press(o, T('palette-R')); await undo(); b = await boardOf(o);
      check(/R1 NC\d NC\d 10k/.test(b.net) && /R3 BAT OUT 1k/.test(b.net), o.label + ': a new R1 has come meanwhile: the old one gets another name and keeps its value', b);
      await shot(o, 'keep-undo');
    });
    await on(size, 'can-4', { flags: '&fast=1' }, async (o) => {
      await put(o, 'solution'); await tapPart(o, 'R1'); await press(o, T('value-down')); await setBar(o, 3); await sleep(60);
      const was = await boardOf(o);
      await press(o, T('back')); await o.page.waitForSelector(T('level-select')); await sleep(200);
      await o.page.locator(T('level-can-4')).click(); await o.page.waitForSelector(T('scan-bar'), { state: 'attached' }); await sleep(250);
      let b = await boardOf(o); const D = await data(o);
      check(boardOnly(b) === boardOnly(was), o.label + ': back to the level list and in again: the same board', [was, b]);
      check(!b.strip && D.lines[b.line] === D.opening, o.label + ': nothing is selected, the bar stands where the level opens', b);
      await tapPart(o, 'R1'); await press(o, T('value-up')); await press(o, T('value-up')); await sleep(700);
      const now = await boardOf(o); await o.page.reload(); await o.page.waitForSelector(T('scan-bar'), { state: 'attached' }); await sleep(300); b = await boardOf(o);
      check(boardOnly(b) === boardOnly(now) && boardOnly(b) !== boardOnly(was), o.label + ': reloaded: the board with its last values', [now.net, b.net]);
      // a save of a later version, with a value that is not on the list
      await o.page.evaluate(() => { for (const k in localStorage) { const v = localStorage.getItem(k); if (v && v.includes('"can-4"') && v.includes('"value":')) localStorage.setItem(k, v.replace(/"value":[\d.e+-]+/, '"value":155')); } });
      await o.page.reload(); await o.page.waitForSelector(T('scan-bar'), { state: 'attached' }); await sleep(300); b = await boardOf(o); await tapPart(o, 'R1');
      check(/R1 BAT OUT 150/.test(b.net) && (await strip1(o)).value === '150 Ω', o.label + ': a saved 155 Ω, which is not on the list: 150 Ω', b.net);
    });
    section('keep  another language (' + size.tag + ')');
    await on(size, 'can-5', async (o) => {
      const lang = async (id) => { await dbg(o.page, (id) => SPICE.UI.debug.setLanguage(id), id); await sleep(120); }, HAN = /[\u4e00-\u9fff]/;
      const words = () => dbg(o.page, () => ['.an-strip', '.an-scan', '.an-goals', '.goal-chip'].map((s) => { const e = document.querySelector(s); return e ? e.textContent : ''; }).join(' '));
      await put(o, 'solution'); await tapPart(o, 'R1'); await setBar(o, 5);
      const was = await boardOf(o);
      await lang('xx-pseudo'); let b = await boardOf(o);
      check(boardOnly(b) === boardOnly(was) && b.line === 5 && !HAN.test(await words()), o.label + ': the board and the bar stay, every word changes', [b, await words()]);
      // longer words: they get a row of their own, no number is cut
      await tapPart(o, 'R1'); await sleep(80);
      const whole = async () => dbg(o.page, () => { const bad = []; document.querySelectorAll('.an-goals .now, .vs-v, .vs-t b, .sc-out > span, .an-goals .w').forEach((e) => { if (!e.getClientRects().length || !e.textContent) return; const g = document.createRange(); g.selectNodeContents(e); const a = g.getBoundingClientRect(), p = e.closest('.scroll, .an-strip, .an-scan').getBoundingClientRect(); if (a.left < p.left || a.right > p.right + 0.5) bad.push(e.textContent); }); const s = document.querySelector('.an-scan .an-r'); if (s.getClientRects().length && s.clientWidth < 100) bad.push('slider ' + s.clientWidth); return bad; });
      const cut = await whole();
      if (o.touch) { await o.P.tap(mid(await box(o, '.lv-tabs .tab-info'))); await sleep(120); cut.push(...await whole()); await o.P.tap(mid(await box(o, '.lv-tabs .tab-main'))); await sleep(120); }
      check(!cut.length, o.label + ': with longer words no number is cut, and the bar keeps its length', cut);
      await shot(o, 'keep-language');
      // changed while ▶ runs: it runs on
      await press(o, T('scan-play')); await sleep(500); await lang('zh-CN');
      const a = (await analog(o)).scan.line; await sleep(700); const c = (await analog(o)).scan.line;
      check(c > a && a > 5 && HAN.test(await words()), o.label + ': ▶ goes on through the change (line ' + a + ' → ' + c + ')', [a, c]);
      await waitFor(o.page, () => document.querySelector('[data-testid=scan]').value === document.querySelector('[data-testid=scan]').max, null, 5000); await sleep(80);
      b = await film(o, barNow, 0); check(b[0].board === b[0].out && boardOnly(await boardOf(o)) === boardOnly(was), o.label + ': at its end the bar and the board say the same', b);
    });
    section('keep  the hints, and the next level (' + size.tag + ')');
    await on(size, 'can-2', async (o) => {
      const hints = () => dbg(o.page, () => { const c = document.querySelector('.hint-card'), r = (s) => { const e = document.querySelector(s), b = e && e.getClientRects().length ? e.getBoundingClientRect() : null; return b && { x: b.left, y: b.top, r: b.right, b: b.bottom }; }; return { open: !!c && !c.hidden, n: SPICE.UI.debug.state().hintsShown, text: c ? c.textContent : '', card: r('.hint-card'), strip: r('.an-strip'), bar: r('.an-scan') }; });
      const L = await dbg(o.page, () => SPICE.LEVELS.find((l) => l.id === 'can-2').hints), over = (a, b) => a && b && a.x < b.r && b.x < a.r && a.y < b.b - 0.5 && b.y < a.b - 0.5;
      await press(o, T('hint')); await sleep(350); let h = await hints();
      check(h.open && h.n === 0 && !L.some((t) => h.text.includes(t.slice(0, 12))), o.label + ': 「提示」 opens the card and gives nothing away yet', h.text);
      for (let k = 1; k <= 3; k++) {
        await press(o, T('hint-next')); await sleep(400); h = await hints();
        check(h.n === k && h.text.replace(/\u00a0/g, ' ').includes(L[k - 1].slice(0, 12)) && !over(h.card, h.strip) && !over(h.card, h.bar), o.label + ': hint ' + k + ', the value strip and the scan bar stay free', h);
      }
      // the circuit of the hints: two resistors with the proportion of 「分压器」, small ones, as large as the band allows
      await press(o, T('hint-close')); await sleep(200);
      await assemble(o, await dbg(o.page, () => { const s = SPICE.LEVELS.find((l) => l.id === 'can-2').solution; return Object.assign({}, s, { comps: s.comps.map((c) => Object.assign({}, c, { value: c.id === 'R1' ? 220 : 100 })) }); }));
      const inside = () => dbg(o.page, () => { const D = SPICE.UI.debug, r = SPICE.runLevel(SPICE.LEVELS.find((l) => l.id === 'can-2'), D.getCircuit()); return { passed: r.passed, stars: r.stars }; });
      const way = [Object.assign(await inside(), { at: '220/100' })];
      for (let k = 0; k < 4; k++) { for (const id of ['R1', 'R2']) { await tapPart(o, id); await press(o, T('value-up')); } way.push(Object.assign(await inside(), { at: (await comps(o)).map((c) => c.value).join('/') })); }
      check(way[0].passed && way[0].stars === 2 && way.some((w) => w.passed && w.stars === 3) && !way[way.length - 1].passed, o.label + ': upwards from the smallest: ' + way.map((w) => w.at + (w.passed ? ' ' + '★'.repeat(w.stars) : ' ✗')).join(', '), way);
      await put(o, 'solution');
      const t0 = Date.now(); await press(o, T('run')); const r = await verdict(o, t0);
      check(r.passed && r.stars === 3 && r.ms <= 2000, o.label + ': the verdict is there after ' + r.ms + ' ms', r);
      await o.page.waitForSelector(T('next')); await sleep(900); await shot(o, 'keep-result');
      const t1 = Date.now(); await press(o, T('next'));
      const seen = await film(o, () => { const s = SPICE.UI.debug.state(), b = document.querySelector('[data-testid=palette-D]'); return { level: s.level, moving: !!(SPICE.Transition && SPICE.Transition.active()), d: !!b && b.getClientRects().length > 0 && Number(getComputedStyle(b).opacity) > 0.9 }; }, 2600);
      check(seen.some((x) => x.level === 'can-3' && x.moving), o.label + ': 「下一关」: the solved board flies into the next level', seen.filter((x) => x.moving).length);
      await waitFor(o.page, () => !SPICE.Transition.active(), null, 4000); await sleep(150);
      const p = await dbg(o.page, () => { const b = document.querySelector('[data-testid=palette-D]'); return { text: b.innerText.replace(/\s+/g, ' ').trim(), others: Array.from(document.querySelectorAll('.pal-btn')).filter((x) => x !== b).map((x) => x.innerText.replace(/\s+/g, ' ').trim()), level: SPICE.UI.debug.state().level, line: SPICE.UI.debug.analog().scan }; });
      check(p.level === 'can-3' && /新/.test(p.text) && !p.others.some((x) => /新/.test(x)), o.label + ': 「' + p.text + '」 is the new part in the 零件栏', [p, Date.now() - t1]);
      o.level = 'can-3'; await press(o, T('palette-D')); await sleep(80); const s = await strip1(o);
      check(s.kind === 'fixed' && s.id === 'D1' && s.now, o.label + ': it goes on the board at once: 「' + [s.id, s.name, s.now, s.live].join(' ') + '」', s);
      await shot(o, 'keep-next');
    });
  }
}

// ================================================================ turn: a phone that is turned
async function turn() {
  const see = async (o) => { const f = await dbg(o.page, ([src, touch]) => eval('(' + src + ')')(touch), [flaws.toString(), true]); return f.bad; };
  const to = async (o, w, h) => { await o.page.setViewportSize({ width: w, height: h }); await sleep(350); };
  section('turn  a phone that is turned');
  await on(PHONE, 'can-5', async (o) => {
    await put(o, 'solution'); await tapPart(o, 'R1');
    const was = await boardOf(o), bad = [], where = async () => JSON.stringify([await box(o, '.canvas-wrap'), await box(o, '.an-strip'), await box(o, '.an-scan'), await box(o, '.an-small')]), first = await where();
    for (const [w, h] of [[844, 390], [390, 844], [360, 640], [640, 360], [768, 1024], [1024, 768], [390, 844]]) {
      await to(o, w, h); const b = await boardOf(o);
      if (JSON.stringify(b) !== JSON.stringify(was)) bad.push(w + '×' + h + ': the board has changed');
      (await see(o)).forEach((x) => bad.push(w + '×' + h + ': ' + x)); await shot(o, 'turn-' + w);
    }
    check(!bad.length, o.label + ': seven times to another size, a part selected: nothing lost, nothing on top of each other', bad);
    check(await where() === first, o.label + ': back where it was, everything stands as before', [first, await where()]);
    await setBar(o, 0); await press(o, T('scan-play')); await sleep(300); await to(o, 844, 390); const a = (await analog(o)).scan.line; await sleep(500);
    check((await analog(o)).scan.line > a, o.label + ': ▶ goes on while it is turned');
  });
  await on(SHORT, 'can-1', { tutorial: true }, async (o) => {
    await bubble(o, 0); await press(o, T('tutorial-next')); await bubble(o, 1);
    const bad = [];
    for (const [w, h] of [[640, 360], [360, 640], [390, 844], [844, 390], [360, 640]]) { await to(o, w, h); await sleep(300); const f = await bubbleNow(o); if (f.on.target > 0 || !f.sheetSeen || f.box.x < 0 || f.box.r > w || f.box.b > h) bad.push([w + '×' + h, f.box, f.on, f.sheetSeen]); await shot(o, 'turn-guide-' + w); }
    check(!bad.length && (await tut(o)).index === 1, o.label + ': the guide goes along: its bubble about the 打印纸 beside the sheet, wherever that is', bad);
    await press(o, T('tutorial-next')); await bubble(o, 2); check(!(await strip1(o)).over, o.label + ': and the sheet leaves the board when the bubble is read');
  });
  // who wants no motion still gets ▶, which is what was asked for
  await on(PHONE, 'can-2', { reduced: true }, async (o) => {
    await put(o, 'solution'); const f = film(o, barNow, 1500); await sleep(60); await press(o, T('scan-play')); const lines = [...new Set((await f).map((x) => x.line))];
    check(lines.length >= 4, o.label + ', reduced motion: ▶ still goes through the lines', lines);
  });
}

// ================================================================ card: what a part is, and what it does now
const cardNow = async (o) => {
  const f = await dbg(o.page, () => { const e = document.querySelector('[data-testid=part-tip]'); if (!e || e.hidden) return null; const b = e.getBoundingClientRect(), t = (s) => { const x = e.querySelector(s); return x ? x.textContent.replace(/\u00a0/g, ' ') : ''; }; return { name: t('.pt-h b'), type: t('.pt-h .mono'), stat: t('.pt-stat'), desc: t('.pt-desc'), box: { x: b.left, y: b.top, r: b.right, b: b.bottom }, on: b.left >= 0 && b.top >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; });
  return f && Object.assign(f, { rows: await rows(o, T('part-tip')) });
};
/** The middle of a part's body (the ring of the guide goes round its words too), and the height of all that belongs to it. */
const body = (o, id) => dbg(o.page, (id) => { const c = SPICE.UI.debug.getCircuit().comps.find((c) => c.id === id), p = SPICE.UI.debug.editor().worldToClient(c.x, c.y); return { x: p.x, y: p.y, h: SPICE.UI.debug.targetRect('comp:' + id).h }; }, id);
/** Brings up the card at p: the mouse rests there, or a finger is held down; look() sees it, then the pointer goes. */
async function ask(o, p, look) {
  if (o.touch) await o.touches('touchStart', p); else { await o.page.mouse.move(p.x - 40, p.y + 50); await o.page.mouse.move(p.x, p.y, { steps: 3 }); }
  await waitFor(o.page, () => { const e = document.querySelector('[data-testid=part-tip]'); return e && !e.hidden; }, null, 2500);
  await sleep(60);
  const c = await cardNow(o), r = look ? await look(c) : c;
  if (o.touch) await o.touches('touchEnd'); else await o.page.mouse.move(2, 2);
  return r;
}
async function card() {
  for (const size of [DESK, PHONE, SHORT]) {
    section('card  the card of a part (' + size.tag + ')');
    for (const id of ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6']) await on(size, id, { flags: '&fast=1' }, async (o) => {
      await put(o, 'solution');
      const want = await dbg(o.page, (id) => {
        const L = SPICE.LEVELS.find((l) => l.id === id), A = SPICE.analog, out = {}, sim = SPICE.UI.debug.editor().sim, info = (type, stat) => ({ name: SPICE.LIB[type].name, stat, desc: SPICE.partDesc(type, 'analog') });
        L.palette.forEach((t) => { out['palette-' + t] = info(t, A.range(L, t)); });
        SPICE.UI.debug.getCircuit().comps.forEach((c) => { if (!Object.values(out).some((x) => x.id && x.type === c.type)) out[c.id] = Object.assign(info(c.type, A.numbers(c, sim.parts[c.id]).join('\n')), { id: c.id, type: c.type }); });
        return out;
      }, id);
      const bad = [];
      for (const key in want) {
        const w = want[key], p = w.id ? await body(o, w.id) : mid(await box(o, T(key)));
        const c = await ask(o, p), said = c && [c.name, c.type, c.stat, c.desc].join(' / ');
        if (!c) { bad.push(key + ': no card'); continue; }
        if (said !== [w.name, w.id || key.slice(8), w.stat, w.desc].join(' / ')) bad.push(key + ': says 「' + said + '」');
        if (/NAND/.test(c.stat)) bad.push(key + ': a NAND count');
        if (!c.on || (c.box.x < p.x && c.box.r > p.x && c.box.y < p.y && c.box.b > p.y)) bad.push(key + ': off the screen or on what it is about');
        const st = c.rows[c.rows.length - 2], ds = c.rows[c.rows.length - 1];   // under the name: the numbers, the text
        if (st.length !== w.stat.split('\n').length) bad.push(key + ': its numbers need ' + st.length + ' rows: ' + st.join(' | '));
        if (ds.length > 2 || alone(ds)) bad.push(key + ': its text stands badly: ' + ds.join(' | '));
        if (o.touch && w.id) { const s = await dbg(o.page, () => SPICE.UI.debug.editor().selection); if (!s || s.id !== w.id) bad.push(key + ': not selected after the long press'); }
        await sleep(40);
      }
      check(!bad.length, o.label + ': ' + Object.keys(want).length + ' cards, each with its numbers in rows of their own and rows that end between clauses', bad);
      await shot(o, 'card');
    });
    if (size === SHORT) continue;
    await on(size, 'can-1', async (o) => {
      await put(o, 'solution');
      const p = await body(o, 'R1'), pending = () => dbg(o.page, () => !!SPICE.UI.debug.editor().pending), before = (await comps(o)).find((c) => c.id === 'R1');
      if (o.touch) {
        // a tap selects and shows no card; a finger held down does; the card stays a while after it
        await o.P.tap(p); await sleep(700);
        check(!await cardNow(o) && await text(o, '.vs-t b') === 'R1', o.label + ': a tap on R1 selects it for the value strip, without a card');
        await o.P.tap({ x: p.x - 60, y: p.y - 30 }); await sleep(80);
        await o.touches('touchStart', p); await sleep(300);
        check(!await cardNow(o), o.label + ': no card before 450 ms');
        await sleep(400);
        check(!!await cardNow(o) && await text(o, '.vs-t b') === 'R1', o.label + ': then it comes, with the finger still down, and R1 is selected');
        await o.touches('touchEnd'); await sleep(1500);
        check(!!await cardNow(o), o.label + ': it stays when the finger has gone');
        await sleep(1900);
        check(!await cardNow(o), o.label + ': and leaves by itself');
        // near a pin a long press is still no wire
        await o.touches('touchStart', { x: p.x, y: p.y - p.h / 2 + 4 }); await sleep(620); await o.touches('touchEnd'); await sleep(120);
        check(!await pending() && await text(o, '.vs-t b') === 'R1' && (await wires(o)).length === 4, o.label + ': held near its pin: the card, no wire');
        // moved on after the card is up: the part goes along, the card leaves
        await o.touches('touchStart', p); await sleep(620);
        for (let i = 1; i <= 6; i++) { await o.touches('touchMove', { x: p.x + 6 * i, y: p.y - 3 * i }); await sleep(20); }
        const gone = !await cardNow(o); await o.touches('touchEnd'); await sleep(100);
        const now = (await comps(o)).find((c) => c.id === 'R1');
        check(gone && (now.x !== before.x || now.y !== before.y), o.label + ': dragged on, the part moves and the card leaves', [gone, now]);
      } else {
        // the numbers on the card go with the board
        await ask(o, p, async (c) => {
          const at9 = c.stat; await dbg(o.page, () => document.querySelector('[data-testid=scan]').focus());
          await dbg(o.page, () => { const e = document.querySelector('[data-testid=scan]'); e.value = 9; e.dispatchEvent(new Event('input', { bubbles: true })); });
          await sleep(80);
          const c2 = await cardNow(o);
          check(c2 && c2.stat !== at9 && /两端 3 V/.test(c2.stat) && c2.box.x === c.box.x && c2.box.r >= c.box.r - 0.5, o.label + ': the scan bar at 4.5 V: the card says so, where it is', [at9, c2 && c2.stat]);
        });
        await sleep(80);
        check(!await cardNow(o), o.label + ': the mouse goes, the card goes');
      }
    });
  }
}

// ================================================================
const PARTS = Object.assign({ layout, task, strip, scan, waves, guide: () => guide([DESK, PHONE]), 'guide-small': () => guide([SHORT, SIDE, SIDE667, SIDE640]), detours, away, card, typed, keep, turn }, LEVELS);
(async () => {
  const want = arg('only') ? arg('only').split(',') : Object.keys(PARTS), odd = want.filter((p) => !PARTS[p]);
  if (odd.length) { console.error('no such part: ' + odd.join(', ') + ' (parts: ' + Object.keys(PARTS).join(', ') + ')'); process.exit(2); }
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' (run node build.js first)'); process.exit(2); }
  browser = await chromium.launch();
  const t0 = Date.now();
  for (const p of want) { const t = Date.now(); await PARTS[p](); console.log('  (' + p + ': ' + ((Date.now() - t) / 1000).toFixed(0) + ' s)'); }
  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  if (failed) { console.log('\nFailures:'); failures.forEach((f) => console.log('  - ' + f)); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
