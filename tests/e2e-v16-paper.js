#!/usr/bin/env node
// SPICE：静电纪元 — v1.6 browser checks for the 打印纸 of the analog levels (tier CANCER; docs/DESIGN-v16-analog.md §5.2,
// §5.5, §5.11): the box of the sheet at every window size, dragging on it with the mouse and with a finger, its keys and its
// label, 运行测试 as a printer (the timetable, a run that is called off), the marks, the message on the paper, the cards.
//   node tests/e2e-v16-paper.js [-v] [part …]     parts: sizes scan finger timing slow stop marks reduced cards end
// Plain node script like tests/e2e.js: exits non-zero when any check fails. A timing failure on a busy machine: run that
// part again alone.
// It runs on a fixture build that it makes itself (dist/SPICE-v16-paper.html): the game plus the five waveform levels of
// v1.7 (tools/design-v16/levels-v16.js): 41 lines, a time axis, measured lines. SPICE_DIST=<file> tests another build; it
// must have those levels.
// What stands on the paper is read from the canvas calls themselves (an init script notes every text of a sheet).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'dist', 'SPICE-v16-paper.html');
const ARGS = process.argv.slice(2).filter((a) => a !== '-v'), VERBOSE = process.argv.includes('-v');
const T = (id) => '[data-testid="' + id + '"]';
const CANCER = ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6'], WAVES = ['spi-1', 'spi-2', 'spi-4', 'spi-3', 'spi-5'];

let passed = 0, failed = 0;
const failures = [], allProblems = [];
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  failed++;
  const line = msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '');
  failures.push(line);
  console.log('  FAIL ' + line);
  return false;
}
const t00 = Date.now();
function section(name) { console.log('\n# ' + name + '  (' + ((Date.now() - t00) / 1000).toFixed(0) + ' s, load ' + os.loadavg()[0].toFixed(1) + ')'); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The built game with the waveform levels of v1.7 in it (another tier, as they will come). */
function build() {
  const B = require(path.join(ROOT, 'build.js'));
  const waves = require(path.join(ROOT, 'tools', 'design-v16', 'levels-v16.js'))(B.assemble({ quiet: true })).MAIN.filter((l) => WAVES.includes(l.id));
  B.build({ quiet: true, out: OUT });
  const parts = fs.readFileSync(OUT, 'utf8').split('<script>\n/* ==== ui.js ==== */');
  if (parts.length !== 2) throw new Error('ui.js was not found in the built page');
  fs.writeFileSync(OUT, parts[0] + '<script>\nSPICE.TIERS.push({ id: "spice", name: "SPICE", era: "1973", mode: "analog", blurb: "" });\nSPICE.LEVELS.push(...' +
    JSON.stringify(waves).replace(/</g, '\\u003c') + ');\n</script>\n<script>\n/* ==== ui.js ==== */' + parts[1]);
  return OUT;
}
let BASE = '';

// The init script: every sheet's texts and the number of its drawings, and every tick of the printer's sound.
function hook() {
  const C = CanvasRenderingContext2D.prototype, D = window.__draw = { paper: { n: 0, texts: [] }, 'paper-strip': { n: 0, texts: [] } };
  const of = (c) => (c.canvas && c.canvas.dataset ? D[c.canvas.dataset.testid] : null), rect = C.fillRect, text = C.fillText;
  C.fillRect = function (x, y) { const d = of(this); if (d && x === 0 && y === 0 && this.fillStyle === '#0d1a2b') { d.n++; d.texts = []; } return rect.apply(this, arguments); };
  C.fillText = function (s, x, y) { const d = of(this); if (d) d.texts.push({ s, x, y, color: this.fillStyle, size: parseFloat(this.font), align: this.textAlign, w: this.measureText(s).width }); return text.apply(this, arguments); };
  // an emulated pixel ratio changes window.devicePixelRatio, but this browser sends no 'change' of the query: the test sends it
  const ask = window.matchMedia; window.__mq = [];
  window.matchMedia = function (q) { const l = ask.call(window, q); if (/resolution/.test(q)) window.__mq.push(l); return l; };
  window.__ticks = [];
  const AC = window.AudioContext && window.AudioContext.prototype, make = window.BaseAudioContext && BaseAudioContext.prototype.createOscillator;
  if (AC && make) BaseAudioContext.prototype.createOscillator = function () { const o = make.apply(this, arguments), set = o.frequency.setValueAtTime; o.frequency.setValueAtTime = function (f) { if (f === 1320) window.__ticks.push(performance.now()); return set.apply(o.frequency, arguments); }; return o; };
}
async function open(browser, w, h, touch, more, flags) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: w, height: h }, deviceScaleFactor: touch ? 2 : 1, hasTouch: !!touch, isMobile: !!touch }, more));
  const page = await ctx.newPage(), problems = [], label = w + 'x' + h;
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.push(label + ' console: ' + m.text()); });
  page.on('pageerror', (e) => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', (r) => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  allProblems.push(problems);
  await page.addInitScript(hook);
  await page.goto(BASE + '?' + (flags || 'unlockall=1&nostory=1'));
  await page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS));
  return { ctx, page, touch: !!touch, w, h };
}
const ev = (P, f, a) => P.page.evaluate(f, a);
const press = (P, sel) => (P.touch ? P.page.tap(sel) : P.page.click(sel));
async function go(P, id, k) {
  await ev(P, (id) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: false }); }, id);
  await P.page.waitForSelector(T('paper'), { state: 'attached' });
  if (k !== undefined) await put(P, k);
  await sleep(40); await drawn(P);
}
/** Waits until what was asked for is drawn (two frames), however busy the machine is. */
const drawn = (P) => ev(P, () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 20)))));
/** Puts a circuit on the board: 'ref', 'empty', the index of a wrong one, or a circuit. */
const put = async (P, k) => {
  await ev(P, (k) => {
    const L = SPICE.LEVELS.find((l) => l.id === SPICE.UI.debug.state().level);
    SPICE.UI.debug.setCircuit(k === 'ref' ? L.solution : k === 'empty' ? SPICE.emptyCircuit() : typeof k === 'number' ? L.wrong[k].circuit : k);
  }, k);
  await drawn(P);
};
async function tab(P, name) { const el = P.page.locator('[data-tab="' + name + '"].tab'); if (await el.isVisible()) { await press(P, '[data-tab="' + name + '"].tab'); await sleep(200); } }
const board = async (P) => { await drawn(P); return ev(P, () => SPICE.UI.debug.analog()); };
const state = (P) => ev(P, () => { const s = SPICE.UI.debug.state(); return { running: s.running, result: s.result, stars: s.save.done[s.level] ? s.save.done[s.level].stars : 0 }; });
/** The sheet with this test id: its box on the screen, where its lines are, its texts, its label. */
const sheet = async (P, id) => { await drawn(P); return ev(P, (id) => {
  const c = document.querySelector('[data-testid="' + id + '"]'), b = c && c.getBoundingClientRect();
  if (!b || !b.width) return null;
  const L = SPICE.LEVELS.find((l) => l.id === SPICE.UI.debug.state().level), g = SPICE.Paper.layout({ x: 0, y: 0, w: c.clientWidth, h: c.clientHeight }, L, id === 'paper-strip');
  return { x: b.left, y: b.top, w: b.width, h: b.height, cw: c.clientWidth, ch: c.clientHeight, pw: c.width, ph: c.height, rows: g.rows, rowH: g.rowH, y0: g.y0, x0: g.x0, x1: g.x1, texts: window.__draw[id].texts, n: window.__draw[id].n, label: c.getAttribute('aria-label') };
}, id); };
/** The place of line k (0 …) on the screen. */
const at = (s, k, f) => ({ x: s.x + s.x0 + (s.x1 - s.x0) * (f || 0.5), y: s.y + s.y0 + (k + 0.5) * s.rowH });
/** The amber number in the first column: the line the sheet marks as the board's. */
const amber = (s) => { const t = s.texts.filter((q) => q.color === '#ffb52e' && q.y > s.y0); return t.length === 1 ? { s: t[0].s, y: t[0].y } : null; };

/** One run from the press to its verdict. → { steps: [[ms, printed lines, line of the board]], all, card, stars, fail, chips } in ms after the press */
async function run(P, press1) {
  await ev(P, () => {
    const R = window.__run = { t0: 0, steps: [], all: 0, card: 0, stars: 0, fail: 0, end: 0 }, total = SPICE.UI.debug.analog().rows;
    window.__ticks.length = 0;
    document.querySelector('[data-testid=run]').addEventListener('click', (e) => { R.t0 = e.timeStamp || performance.now(); }, { once: true, capture: true });
    const tick = () => {
      const t = performance.now();
      if (R.t0) {
        const a = SPICE.UI.debug.analog(), last = R.steps[R.steps.length - 1];
        if (!last || last[1] !== a.printed) R.steps.push([Math.round(t - R.t0), a.printed, a.scan.line]);
        if (!R.all && a.printed >= total) R.all = Math.round(t - R.t0);
        const f = document.querySelector('[data-testid=fail-message]'), c = document.querySelector('[data-testid=result-pass]');
        if (f && !f.hidden) { R.fail = Math.round(t - R.t0); R.end = 1; return; }
        if (c) {
          if (!R.card) R.card = Math.round(t - R.t0);
          const s = [...c.querySelectorAll('.res-stars svg')], moving = c.getAnimations({ subtree: true }).some((q) => q.playState === 'running' && !(q.effect && q.effect.getTiming().iterations === Infinity));
          if (!moving && s.every((q) => !q.classList.contains('lit') || Math.abs(+getComputedStyle(q).opacity - 1) < 0.002) && s.some((q) => q.classList.contains('lit'))) { R.stars = Math.round(t - R.t0); R.end = 1; return; }
        }
      }
      if (!R.stop) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await (press1 ? press1() : press(P, T('run')));
  await P.page.waitForFunction(() => window.__run.end, null, { timeout: 8000 }).catch(() => {});
  return ev(P, () => Object.assign({ ticks: window.__ticks.map((t) => Math.round(t - window.__run.t0)) }, window.__run));
}
/** The rows of a text on the screen, for the last-row rule (tests/e2e-lastrow.js). */
const textRows = (P, sel) => ev(P, (sel) => {
  const e = document.querySelector(sel);
  if (!e || !e.getClientRects().length) return null;
  const rows = [], w = document.createTreeWalker(e, NodeFilter.SHOW_TEXT), r = document.createRange();
  for (let n = w.nextNode(); n; n = w.nextNode()) for (let k = 0; k < n.data.length; k++) {
    r.setStart(n, k); r.setEnd(n, k + 1);
    const b = r.getClientRects()[0];
    if (!b || !b.width) continue;
    const mid = b.top + b.height / 2;
    let row = rows.find((x) => Math.abs(x.mid - mid) < b.height / 2);
    if (!row) rows.push(row = { mid, s: '' });
    row.s += n.data[k];
  }
  return rows.sort((a, b) => a.mid - b.mid).map((x) => x.s.trim());
}, sel);
const chars = (row) => [...row.replace(/[\s。，、；：？！（）「」“”…—=]/g, '')].length;
const plain = (s) => String(s).replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim();
async function lastRow(P, what, sel) {
  const rows = await textRows(P, sel);
  check(!!rows && rows.length > 0 && (rows.length === 1 || chars(rows[rows.length - 1]) >= 3) && rows.every((r) => !/^[，。；：）」]/.test(r)), what + ': no 1–2 characters alone on the last row, no row that begins with a comma', rows);
  return rows;
}
const lineOfMessage = (P) => ev(P, () => document.querySelector('[data-testid=fail-message] .d').textContent);

/* ------------------------------------------------------------------------------------------------ the parts */
const PARTS = {
  // the 任务 panel: the sheet as high as there is room for, nothing scrolls, legend and tip where they fit
  async sizes(browser) {
    section('sizes: the box of the sheet at 1440×900, 1280×720, 1024×768, 1920×1080');
    const P = await open(browser, 1440, 900);
    const panel = () => ev(P, () => {
      const c = document.querySelector('[data-testid=paper]'), s = c.closest('.scroll'), p = s.closest('.panel').getBoundingClientRect(), r = c.getBoundingClientRect(), seen = (q) => { const e = document.querySelector('.an-sheet ' + q); return !!e && e.getClientRects().length > 0 && e.getBoundingClientRect().bottom <= p.bottom; };
      return { over: s.scrollHeight - s.clientHeight, side: s.scrollWidth - s.clientWidth, inside: r.left >= p.left && r.right <= p.right && r.top >= p.top && r.bottom <= p.bottom + 0.5, legend: seen('.an-legend'), tip: seen('.tt-tip') };
    });
    const big = {};
    for (const id of CANCER.concat(WAVES)) {
      await go(P, id, 'ref');
      const s = await sheet(P, 'paper'), p = await panel();
      big[id] = s.ch;
      check(p.over <= 0 && p.side <= 0 && p.inside, '1440×900 ' + id + ': the whole sheet (' + s.rows + ' lines of ' + s.rowH.toFixed(1) + ' px) stands in the panel, nothing scrolls', [p, s.ch]);
      check(s.rowH >= 10.45 && s.rowH <= 13.01 && (s.rows > 21 || s.rowH > 12.9), '1440×900 ' + id + ': lines of 10.5–13 px, 13 where there is room', s.rowH);
      check(s.rows > 21 ? !p.legend && !p.tip : p.legend && p.tip, '1440×900 ' + id + ': legend and tip ' + (s.rows > 21 ? 'leave the room to the lines' : 'stand under it'), p);
      check(s.pw === s.cw && s.ph === s.ch, id + ': one pixel of the canvas for one of the screen', [s.pw, s.cw]);
      if (s.rows <= 21) { await lastRow(P, id + ' legend', '.an-legend'); await lastRow(P, id + ' tip', '.an-sheet .tt-tip span'); }
    }
    for (const [w, h] of [[1280, 720], [1024, 768], [1920, 1080]]) {
      await P.page.setViewportSize({ width: w, height: h });
      for (const id of ['can-1', 'can-4', 'can-6']) {
        await go(P, id, 'ref');
        const s = await sheet(P, 'paper'), p = await panel();
        check(p.over <= 0 && p.side <= 0 && p.inside && s.ch === big[id], w + '×' + h + ' ' + id + ': the whole sheet, nothing scrolls', [p, s.ch]);
      }
    }
    // a window that shrinks and grows again: lines, legend and tip follow, and the canvas is drawn anew at its new size
    await go(P, 'spi-2', 'ref');
    const wide = await sheet(P, 'paper');
    await P.page.setViewportSize({ width: 1280, height: 800 }); await sleep(250);
    const less = await sheet(P, 'paper'), pl = await panel();
    check(wide.ch - less.ch > 60 && less.n > wide.n && less.pw === less.cw && less.ph === less.ch && Math.abs(less.rowH - 10.5) < 0.05 && pl.side <= 0, 'a smaller window: a lower sheet, 10.5 px a line at least', [wide.ch, less.ch, pl]);
    await go(P, 'can-6', 'ref');
    await P.page.setViewportSize({ width: 1280, height: 640 }); await sleep(250);
    const few = await panel(), low = await sheet(P, 'paper');
    await P.page.setViewportSize({ width: 1440, height: 900 }); await sleep(250);
    const back = await panel(), high = await sheet(P, 'paper');
    check(!few.legend && !few.tip && low.ch < 313 && back.legend && back.tip && high.ch === 313 && back.over <= 0, 'legend and tip go when the window is low, and come back', [few, low.ch, back, high.ch]);
    // another pixel ratio (the window moves to a finer screen), another language
    const cdp = await P.ctx.newCDPSession(P.page), n0 = high.n;
    const ratio = async (d) => { await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: d, mobile: false }); await sleep(120); await ev(P, () => window.__mq[window.__mq.length - 1].dispatchEvent(new Event('change'))); await sleep(120); return sheet(P, 'paper'); };
    const fine = await ratio(2), again = await ratio(1);
    check(fine.pw === fine.cw * 2 && fine.ph === fine.ch * 2 && fine.n > n0 && again.pw === again.cw && again.ph === again.ch, 'a screen of another pixel ratio, twice: the sheet is drawn again at its pixels', [fine.pw, fine.cw, again.pw]);
    await put(P, 'empty');
    const zh = await sheet(P, 'paper');
    await ev(P, () => SPICE.UI.debug.setLanguage('xx-pseudo')); await sleep(400);
    const xx = await sheet(P, 'paper'), words = (s) => s.texts.filter((t) => t.size === 12.5).map((t) => t.s).join('');
    check(xx && words(zh).includes('悬空') && words(xx) && !/[\u4e00-\u9fff]/.test(words(xx)) && !/[\u4e00-\u9fff]/.test(xx.label), 'another language: message and label are written again', [words(zh), xx && words(xx), xx && xx.label]);
    await ev(P, () => SPICE.UI.debug.setLanguage('zh-CN')); await sleep(300);
    // nothing changes: nothing is drawn
    const still = (await sheet(P, 'paper')).n; await sleep(900);
    check((await sheet(P, 'paper')).n === still, 'no drawing while nothing changes');
    await P.ctx.close();
  },

  // mouse and keys on the sheet, and the label
  async scan(browser) {
    section('scan: the mouse and the keys on the sheet, 1440×900');
    const P = await open(browser, 1440, 900), m = P.page.mouse;
    await go(P, 'can-6', 'ref'); await sleep(400);
    const s = await sheet(P, 'paper'), line = async () => (await board(P)).scan.line, to = async (p, o) => { await m.move(p.x, p.y, o); await sleep(40); };
    await ev(P, () => { window.__said = 0; new MutationObserver((l) => { window.__said += l.length; }).observe(document.querySelector('[data-testid=paper]'), { attributeFilter: ['aria-label'] }); });
    check(await line() === 0, 'the board opens at the first line');
    await to(at(s, 5)); check(await line() === 0, 'a mouse that only moves over the sheet changes nothing');
    await m.down(); await sleep(40); check(await line() === 5, 'a press takes the board to that line', await line());
    await to(at(s, 12), { steps: 6 }); check(await line() === 12, 'a drag takes it along', await line());
    const mid = await sheet(P, 'paper');
    check(amber(mid) && amber(mid).s === '3' && Math.abs(amber(mid).y - (s.y0 + 12.5 * s.rowH)) < 5, 'the sheet marks that line', amber(mid));
    await to({ x: s.x + s.w + 400, y: at(s, 15).y }); check(await line() === 15, 'also when the mouse leaves the sheet sideways', await line());
    await to({ x: s.x + 50, y: s.y - 120 }); check(await line() === 0, 'above the sheet: the first line', await line());
    await to({ x: s.x + 50, y: s.y + s.h + 90 }); check(await line() === 20, 'below it: the last line', await line());
    await m.up(); await to(at(s, 3)); check(await line() === 20, 'after the release the mouse moves alone', await line());
    await m.down({ button: 'right' }); await sleep(30); await m.up({ button: 'right' }); check(await line() === 20, 'the right button does nothing');
    await P.page.keyboard.press('Escape');
    const scanBar = () => ev(P, () => Number(document.querySelector('[data-testid=scan]').value));
    check(await scanBar() === 20, 'the scan bar went along', await scanBar());
    await P.page.focus(T('paper'));
    for (const [key, want] of [['ArrowUp', 19], ['ArrowUp', 18], ['PageUp', 13], ['Home', 0], ['ArrowUp', 0], ['ArrowDown', 1], ['PageDown', 6], ['End', 20], ['ArrowDown', 20]]) {
      await P.page.keyboard.press(key); await sleep(30);
      check(await line() === want, 'key ' + key + ': line ' + want, await line());
    }
    check(await ev(P, () => document.activeElement.dataset.testid === 'paper' && window.scrollY === 0), 'the sheet keeps the focus, the page does not scroll');
    await sleep(500);
    check(await ev(P, () => window.__said) === 0, 'moving the scan line says nothing to a screen reader', await ev(P, () => window.__said));
    check((await sheet(P, 'paper')).label === '打印纸：21 行里有 21 行在带子里', 'the label counts the lines in the green', (await sheet(P, 'paper')).label);
    // values that change quickly (the slider): one label, when they rest
    for (const k of [0, 1, 2, 3, 1]) { await put(P, k); await sleep(70); }
    const early = await ev(P, () => window.__said); await sleep(600);
    check(early === 0 && await ev(P, () => window.__said) === 1 && /^打印纸：21 行里有 18 行在带子里$/.test((await sheet(P, 'paper')).label), 'quick edits: the label speaks once, when they rest', [early, await ev(P, () => window.__said), (await sheet(P, 'paper')).label]);
    // a waveform: any moment between two lines
    await go(P, 'spi-1', 'ref');
    const w = await sheet(P, 'paper'), p = at(w, 7);
    await m.move(p.x, p.y + w.rowH * 0.3); await m.down(); await sleep(40); await m.up();
    const x = (await board(P)).scan.x;
    check(Math.abs(x - 14.6e-6) < 0.35e-6 && Math.abs(x - 14e-6) > 0.1e-6, 'on a waveform the place is a time between two lines', x);
    await P.ctx.close();
  },

  // a finger: the small sheet under the board, the full sheet in 任务
  async finger(browser) {
    section('finger: 390×844 and 360×640');
    const P = await open(browser, 390, 844, true), cdp = await P.ctx.newCDPSession(P.page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: Math.round(p.x), y: Math.round(p.y), id: p.id == null ? i : p.id })) });
    const line = async () => (await board(P)).scan.line;
    const drag = async (a, b, n) => { await touch('touchStart', [a]); for (let i = 1; i <= (n || 8); i++) { await touch('touchMove', [{ x: a.x + (b.x - a.x) * i / (n || 8), y: a.y + (b.y - a.y) * i / (n || 8) }]); await sleep(20); } await sleep(40); };
    await go(P, 'can-6', 'ref');
    const s = await sheet(P, 'paper-strip');
    if (check(!!s && s.ch >= 110 && s.w > 300, 'the small sheet stands under the board', s && [s.w, s.ch])) {
      check(s.pw === s.cw * 2, 'drawn at the screen’s pixels', [s.pw, s.cw]);
      await drag(at(s, 3), at(s, 16)); check(await line() === 16, 'the finger takes the line along', await line());
      await touch('touchMove', [Object.assign(at(s, 9), { id: 0 })]); await sleep(40); check(await line() === 9, 'and back', await line());
      await touch('touchStart', [Object.assign(at(s, 9), { id: 0 }), Object.assign(at(s, 1, 0.8), { id: 1 })]); await sleep(40);
      check(await line() === 9, 'a second finger changes nothing', await line());
      await touch('touchEnd', []); await sleep(40);
      check(await ev(P, () => window.scrollY === 0 && document.scrollingElement.scrollTop === 0), 'the page did not move');
      const small = await sheet(P, 'paper-strip');
      check(amber(small) && amber(small).s === '2.25' && !small.texts.some((t) => /^\d\.\d\d$/.test(t.s) && t.color !== '#ffb52e' && t.x > small.x0), 'its number is the only one that is not round, and there are no values', small.texts.map((t) => t.s).join(' '));
    }
    await P.page.setViewportSize({ width: 360, height: 640 }); await sleep(250);
    await tab(P, 'info'); await sleep(150);
    const top = () => ev(P, () => document.querySelector('.p-info .scroll').scrollTop), f = await sheet(P, 'paper'), t0 = await top();
    await drag(at(f, 2), at(f, 11)); await touch('touchEnd', []); await sleep(60);
    check(await line() === 11 && await top() === t0, '任务 on 360×640: a drag on the sheet moves the line, the panel stays', [await line(), t0, await top()]);
    const over = await ev(P, () => { const b = document.querySelector('.p-info .scroll'); return b.scrollHeight - b.clientHeight; }), goal = await ev(P, () => { const b = document.querySelector('.p-info .goal').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.bottom - 8 }; });
    if (over > 20) { await drag(goal, { x: goal.x, y: goal.y - 90 }, 6); await touch('touchEnd', []); await sleep(300); check(await top() > t0 + 10, 'a drag beside it scrolls the panel (' + over + ' px do not fit)', await top()); }
    const l = await ev(P, () => [...document.querySelectorAll('.an-legend, .an-sheet .tt-tip')].map((e) => e.getClientRects().length));
    check(l.length === 2 && l.every(Boolean), 'legend and tip always stand under the full sheet of a phone', l);
    await P.ctx.close();
  },

  // the timetable (DESIGN §5.5) on both screens; the best of a few runs is measured, since other programs share the machine
  async timing(browser) {
    section('timing: a passing and a failing run, 1440×900 and 390×844');
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const P = await open(browser, w, h, touch), name = w + '×' + h, id = touch ? 'paper-strip' : 'paper';
      await go(P, 'can-6', 'ref');
      await ev(P, () => document.querySelector('[data-testid=scan]').focus());
      let best = null, worst = 0;
      const missed = (r) => [r.all > 1210, !r.card || r.card > 1330, !r.stars || r.stars > 1700].filter(Boolean).length;
      for (let n = 0; n < 3; n++) {                              // one run that keeps all limits; on a busy machine up to three tries
        const r = await run(P); worst = Math.max(worst, r.stars || 9999);
        if (!best || missed(r) < missed(best)) best = r;
        check(r.steps.every((q, i) => !i || q[1] > r.steps[i - 1][1] || (i === 1 && r.steps[0][1] >= 21)) && r.steps[r.steps.length - 1][1] === 21, name + ' pass: the lines come one after the other, all 21', r.steps);
        await ev(P, () => SPICE.UI.debug.closeOverlays()); await sleep(120);
        if (!missed(best)) break;
      }
      check(best.all <= 1210, name + ' pass: all lines within 1.2 s', best.all);
      check(best.card > 0 && best.card <= 1330, name + ' pass: the card at 1.25 s', best.card);
      check(best.stars > 0 && best.stars <= 1700, name + ' pass: the last star at 1.65 s', best.stars);
      check(worst <= 2000, name + ' pass: never later than 2 s', worst);
      check(best.steps.length >= 12, name + ' pass: it is seen to print (' + best.steps.length + ' steps)', best.steps.map((q) => q[1]));
      const gaps = best.ticks.slice(1).map((t, i) => t - best.ticks[i]), most = Math.max(...best.ticks.map((t) => best.ticks.filter((q) => q >= t && q < t + 1000).length));
      check(best.ticks.length >= 8 && best.ticks.length <= 21 && most <= 20 && Math.min(...gaps) >= 25, name + ': a tick a line, 20 in a second at most, never two at once', [best.ticks.length, most, Math.min(...gaps)]);
      const b0 = await board(P);
      check(b0.printed === 21 && b0.scan.line === 0, name + ' pass: the board is back where it was, the marks stay', b0.scan);

      await go(P, 'can-6', 1);
      const f = await run(P), a = await board(P), sh = await sheet(P, id), said = plain(await lineOfMessage(P));
      check(f.fail > 0 && f.steps[f.steps.length - 1][1] === 21 && f.fail <= 1400, name + ' fail: printed to its end, then the red card (' + f.fail + ' ms)', f.steps.slice(-3));
      check(f.steps.some((q, i) => i && i < f.steps.length - 1 && q[2] === q[1] - 1), name + ' fail: the board goes with the print head', f.steps.slice(0, 6));
      check(a.scan.line === a.result.named && a.result.named === 9 && amber(sh) && amber(sh).s === '2.25', name + ' fail: sheet and board stand at the named line', [a.scan, amber(sh)]);
      check(said === 'IN = 2.25 V 时 OUT 应高于 4 V，实际 0.26 V' && plain(await ev(P, () => document.querySelector('[data-testid=fail-message] .t').textContent)) === '3 行没进带子', name + ' fail: one message, that line', said);
      check(await ev(P, () => Number(document.querySelector('[data-testid=scan]').value)) === 9, name + ' fail: so does the scan bar');
      await lastRow(P, name + ' red card', '[data-testid=fail-message] .d');
      const card = await ev(P, () => { const b = document.querySelector('[data-testid=fail-message]').getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom]; }), y = sh.y + amber(sh).y - 4;
      check(card[2] < sh.x || card[0] > sh.x + sh.w || card[3] < y - 4 || card[1] > y + 4, name + ' fail: the card does not lie on that line', [card, y]);
      const badge = () => ev(P, () => { const c = document.querySelector('.run-chip'); return !c.hidden && getComputedStyle(c).visibility === 'visible' ? c.textContent : ''; }), under = await badge();
      await P.page.click('[data-testid=fail-message] [data-testid=fail-close]'); await drawn(P);
      check(under === '' && await badge() === '3 行没进带子', name + ' fail: the badge of the run says it when the card is closed, not twice', under);
      await P.ctx.close();
    }
  },

  // a slow phone: the time holds, not the number of frames
  async slow(browser) {
    section('slow: 390×844 with the CPU slowed down four times');
    const P = await open(browser, 390, 844, true), cdp = await P.ctx.newCDPSession(P.page);
    await go(P, 'can-6', 'ref');
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    let best = null;
    for (let n = 0; n < 3; n++) { const r = await run(P); if (!best || r.stars < best.stars) best = r; await ev(P, () => SPICE.UI.debug.closeOverlays()); await sleep(300); if (best.stars && best.stars <= 1800) break; }
    check(best.all > 0 && best.all <= 1300 && best.steps[best.steps.length - 1][1] === 21, 'all lines within 1.2 s (and a frame)', [best.all, best.steps.length + ' steps']);
    check(best.stars > 0 && best.stars <= 2000, 'the whole verdict within 2 s', [best.card, best.stars]);
    await put(P, 1); await sleep(400);
    const f = await run(P);
    check(f.fail > 0 && f.fail <= 1600 && f.steps[f.steps.length - 1][1] === 21, 'a failing run too', [f.fail, f.steps.length + ' steps']);
    console.log('  steps ' + best.steps.length + ', card ' + best.card + ', last star ' + best.stars + ', red card ' + f.fail + ' ms');
    await P.ctx.close();
  },

  // a run that is called off leaves nothing behind: no marks, no card, the board where it was, the next run whole
  async stop(browser) {
    section('stop: a run that is called off');
    const P = await open(browser, 1440, 900);
    const ways = {
      '清空': () => P.page.click(T('clear')),
      'an edit': () => put(P, 2),
      'a part that is moved': async (r) => { const m = P.page.mouse; await m.move(r.x + r.w / 2, r.y + r.h / 2); await m.down(); await m.move(r.x + r.w / 2 + 40, r.y + r.h / 2); await m.up(); },
      '说明': () => P.page.click(T('open-manual')),
      '设置': () => P.page.click(T('open-settings')),
      'the level list': () => P.page.click(T('back')),
      'another level': () => ev(P, () => { SPICE.UI.debug.gotoLevel('can-1', { tutorial: false }); }),
    };
    for (const [k, name] of Object.keys(ways).entries()) {
      const pass = k % 2 === 0;
      let t0, took, mid, at, on, early, btn;
      for (let n = 0; n < 4; n++) {                              // on a busy machine the way may come after the run: then once more
        await go(P, 'can-6', pass ? 'ref' : 1);
        await ev(P, () => {
          const s = document.querySelector('[data-testid=scan]'); s.value = 4; s.dispatchEvent(new Event('input', { bubbles: true }));
          window.__cards = 0; if (window.__mo) window.__mo.disconnect();
          window.__mo = new MutationObserver(() => { const f = document.querySelector('[data-testid=fail-message]'); if (document.querySelector('[data-testid=result-pass]') || (f && !f.hidden)) window.__cards++; });
          window.__mo.observe(document.body, { subtree: true, childList: true, attributes: true });
        });
        at = await ev(P, () => SPICE.UI.debug.editor().getScreenRect('comp:' + SPICE.UI.debug.getCircuit().comps[0].id));
        t0 = Date.now(); await P.page.click(T('run'));
        await P.page.waitForFunction(() => { const a = SPICE.UI.debug.analog(); return a && a.printed >= 4; }, null, { timeout: 3000 });
        mid = await board(P);
        await ways[name](at); took = Date.now() - t0;
        if (took < 1100) break;
        await sleep(1000); await ev(P, () => SPICE.UI.debug.closeOverlays());
      }
      await sleep(120);
      on = await ev(P, () => SPICE.UI.debug.state().level); early = await board(P);
      btn = await ev(P, () => { const b = document.querySelector('[data-testid=run]'), c = document.querySelector('.run-chip'); return b ? { off: b.disabled, text: b.textContent.trim(), chip: !!c && !c.hidden } : null; });
      check(mid.printed >= 4 && mid.printed < 21 && (!early || early.printed === 0), name + ' in the middle of a run: the marks go', [mid.printed, early && early.printed, took + ' ms']);
      if (btn && on === 'can-6') check(!btn.off && /运行测试/.test(btn.text) && !btn.chip && early.scan.line === 4, name + ': the button is back, and the board where it was', [btn, early.scan]);
      await sleep(Math.max(300, 1700 - (Date.now() - t0)));      // the card of that run would have come 1.25 s after the press
      check(await ev(P, () => window.__cards) === 0 && !(await state(P)).running, name + ': no late card');
      await ev(P, () => SPICE.UI.debug.closeOverlays());
    }
    // the last pause before the card (can-4 has 13 lines: 0.2 s): an edit there, and a panel there
    for (const [name, f] of [['an edit', () => { SPICE.UI.debug.setCircuit(SPICE.emptyCircuit()); }], ['说明', () => { document.querySelector('[data-testid=open-manual]').click(); }]]) {
      await go(P, 'can-4', 'ref');
      await P.page.click(T('run'));
      const hit = await ev(P, (src) => new Promise((done) => { const f = (0, eval)('(' + src + ')'), t = performance.now(), look = () => { const s = SPICE.UI.debug.state(); if (s.result || performance.now() - t > 2500) return done(false); if (!s.running && SPICE.UI.debug.analog().printed === 13) { f(); return done(true); } setTimeout(look, 5); }; look(); }), f.toString());
      await sleep(700);
      check(hit && !(await state(P)).result, name + ' in the pause before the card: no card', hit);
      await ev(P, () => SPICE.UI.debug.closeOverlays());
    }
    // pressed again while it prints: one run, one card; pressed again after a failure: the sheet starts anew
    await go(P, 'can-6', 1);
    await P.page.click(T('run')); await sleep(300);
    await ev(P, () => { SPICE.UI.debug.run(); SPICE.UI.debug.run(); });
    await P.page.waitForSelector(T('fail-message') + ':not([hidden])', { timeout: 3000 });
    check((await board(P)).printed === 21, 'pressed again while it prints: the same run goes on');
    const r2 = await run(P);
    check(r2.steps[0][1] < 21 && r2.fail > 600 && r2.steps[r2.steps.length - 1][1] === 21, 'pressed again after a failure: a new print from the first line', r2.steps.slice(0, 3));
    await P.ctx.close();
  },

  // what wipes the marks, and the message that stands on the paper
  async marks(browser) {
    section('marks: an edit wipes them, a move does not; the message on the paper');
    const P = await open(browser, 1440, 900);
    await go(P, 'can-1', 0); await run(P); await sleep(150);
    const s = await sheet(P, 'paper'), n = s.texts.filter((t) => /^\d\.\d\d$/.test(t.s)).length;
    check((await board(P)).printed === 19 && n === 19, 'after a run every line has its value', n);
    const r = await ev(P, () => SPICE.UI.debug.editor().getScreenRect('comp:R1')), x = r.x + r.w / 2, y = r.y + r.h / 2;
    await P.page.mouse.move(x, y); await P.page.mouse.down(); await P.page.mouse.move(x + 60, y + 20, { steps: 6 }); await P.page.mouse.up(); await sleep(150);
    const moved = await ev(P, () => SPICE.UI.debug.getCircuit().comps.find((c) => c.id === 'R1').x);
    check(moved !== 500 && (await board(P)).printed === 19, 'a part that is moved: the marks stay', [moved, (await board(P)).printed]);
    await P.page.mouse.click(x + 60, y + 20); await sleep(100);
    if (await ev(P, () => !document.querySelector('[data-testid=value-up]').disabled)) await P.page.click(T('value-up')); else await P.page.click(T('value-down'));
    await sleep(150);
    const wiped = await sheet(P, 'paper');
    check((await board(P)).printed === 0 && wiped.texts.filter((t) => /^\d\.\d\d$/.test(t.s)).length === 1, 'another value: they go, and one number is left, where the board stands', (await board(P)).printed);
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const Q = touch ? await open(browser, w, h, true) : P, id = touch ? 'paper-strip' : 'paper';
      for (const [lv, c, grave] of [['can-1', 'empty', false], ['can-3', 0, true], ['can-4', 0, true]]) {
        await go(Q, lv, c);
        await Q.page.waitForFunction(([id, said]) => document.querySelector('[data-testid="' + id + '"]').getAttribute('aria-label').replace(/\u00a0/g, ' ').endsWith(said), [id, plain((await board(Q)).message)], { timeout: 3000 }).catch(() => {});
        const q = await sheet(Q, id), b = await board(Q), words = q.texts.filter((t) => t.size === 12.5), rows = words.map((t) => t.s), said = rows.join('');
        const name = w + '×' + h + ' ' + lv + ': ';
        check(!!b.message && said.replace(/\s/g, '') === b.message.replace(/\s/g, ''), name + 'the message stands on the paper (' + rows.join('／') + ')', [b.message, said]);
        check(words.every((t) => t.x >= q.x0 && t.x + t.w <= q.x1 && t.y > q.y0 && t.y < q.ch), name + 'inside the strip, under the axis', words.map((t) => [t.x, t.w, t.y]));
        check(rows.length === 1 || (chars(rows[rows.length - 1]) >= 3 && rows.every((t) => !/^[，。；：]/.test(t))), name + 'no 1–2 characters alone', rows);
        check(words.every((t) => t.color === (grave ? '#ffb1a7' : '#d3dff4')) && plain(q.label).endsWith('；' + plain(b.message)), name + 'its colour, and the same words in the label', [words[0].color, q.label]);
      }
      // a run of such a board: nothing is printed, the red card says the same
      const bad = await run(Q), said = plain(await lineOfMessage(Q));
      check(bad.fail > 0 && bad.fail < 900 && (await board(Q)).printed === 0 && said === plain((await board(Q)).message), w + '×' + h + ': 运行测试 on a broken board prints nothing and says why', [bad.fail, said]);
      await lastRow(Q, w + '×' + h + ' red card', '[data-testid=fail-message] .d');
      if (touch) await Q.ctx.close();
    }
    await P.ctx.close();
  },

  async reduced(browser) {
    section('reduced: prefers-reduced-motion');
    const P = await open(browser, 1440, 900, false, { reducedMotion: 'reduce' });
    await go(P, 'can-6', 1);
    const f = await run(P), said = plain(await lineOfMessage(P));
    check(f.steps.every((q) => q[1] === 0 || q[1] === 21) && f.steps[f.steps.length - 1][1] === 21 && f.fail < 700, 'the sheet prints at once', [f.steps, f.fail]);
    check(said === 'IN = 2.25 V 时 OUT 应高于 4 V，实际 0.26 V' && (await board(P)).scan.line === 9, 'the red card with the same words, the same line', said);
    await go(P, 'can-6', 'ref');
    const p = await run(P);
    check(p.steps.every((q) => q[1] === 0 || q[1] === 21) && p.card > 0 && p.stars < 1200, 'a pass too', [p.card, p.stars]);
    await P.ctx.close();
  },

  // the result card: rows with units, the rule, the best result, a new part; a record that is still there after a reload
  async cards(browser) {
    section('cards: 1440×900 and 390×844');
    require(path.join(ROOT, 'src', 'logic.js')); require(path.join(ROOT, 'src', 'levels.js'));
    const extra = require('./fixtures/v16-can.js')(globalThis.SPICE)['can-1'], of = (n) => extra.find((q) => q.stars === n).circuit;
    for (const [w, h, touch] of [[1440, 900, false], [390, 844, true]]) {
      const P = await open(browser, w, h, touch, null, 'unlockall=1&nostory=1&fast=1'), name = w + '×' + h + ' ';   // words, not times
      const card = () => ev(P, () => {
        const c = document.querySelector('[data-testid=result-pass] .res-card') || document.querySelector('.res-card'), say = (e) => (e ? e.textContent.replace(/\u00a0/g, ' ').replace(/\s+/g, ' ').trim() : null);
        return { stars: c.querySelectorAll('.res-stars svg.lit').length, rows: [...c.querySelectorAll('.res-tbl tbody tr')].map((r) => [...r.children].map(say)), note: say(c.querySelector('.res-note')), part: say(c.querySelector('.res-unlock')), next: say(c.querySelector('[data-testid=next]')), over: c.scrollWidth - c.clientWidth };
      });
      const pass = async (id, c) => { await go(P, id, c); await run(P); return card(); };
      const RULE = '★★ 零件数不超过标准；★★★ 平均功率也不超过标准。';
      const one = await pass('can-1', of(1));
      check(one.stars === 1 && JSON.stringify(one.rows.map((r) => r.slice(0, 3))) === '[["零件数★★","3","2"],["平均功率★★★","925 µW","1 mW"]]' && one.rows[0][3] === '还能更好' && one.rows[1][3] === '✓（先达成 ★★）', name + '1 star: the rows, their units, what is missing', one);
      check(one.note === RULE && one.over <= 0, name + '1 star: the rule', one.note);
      const three = await pass('can-1', 'ref');
      check(three.stars === 3 && three.rows.every((r) => r[3] === '✓') && three.rows[1][1] === '925 µW' && three.note === RULE, name + '3 stars', three);
      await lastRow(P, name + 'rule', '.res-note'); await lastRow(P, name + 'fact', '.res-fact p');
      const two = await pass('can-1', of(2));
      check(two.stars === 2 && two.rows[0][3] === '✓' && two.rows[1][3] === '还能更好' && two.rows[1][1] === '9.25 mW' && two.note === RULE + ' 你的最佳成绩是 3 星。', name + '2 stars after 3: the best result stands beside the rule', two);
      await lastRow(P, name + 'rule and best', '.res-note');
      const part = await pass('can-2', 'ref');
      check(part.part && /^新零件入库：二极管（D）单行道：A 比 K 高出约 0\.7 V 才导通/.test(part.part.replace(/\s+单/, '单')) && part.over <= 0, name + 'a new part, in the words of the volts', part.part);
      await lastRow(P, name + 'new part', '.res-unlock p');
      if (!touch) {
        await P.page.waitForTimeout(700);                       // the save is written with a delay
        await P.page.reload(); await P.page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug));
        const kept = await ev(P, () => SPICE.UI.debug.state().save.done);
        check(kept['can-1'] && kept['can-1'].stars === 3 && Math.abs(kept['can-1'].metrics.power - 925e-6) < 1e-6 && kept['can-2'].stars === 3, name + 'after a reload the records are there', kept);
        await ev(P, () => SPICE.UI.debug.showSelect()); await sleep(200);
        check(await ev(P, () => document.querySelector('[data-testid=level-can-1]').querySelectorAll('.stars .on, .stars svg.on').length || /3 星|3/.test(document.querySelector('[data-testid=level-can-1]').getAttribute('aria-label'))), name + 'and in the level list');
        const again = await pass('can-1', of(2)); check(again.note.endsWith('你的最佳成绩是 3 星。'), name + 'and on the next card', again.note);
        // the cards of the earlier tiers: not a character has changed
        for (const [id, rule] of [['mos-2', '★★ 零件数不超过标准；★★★ 漏电的测试行也不比标准答案多。（这一关自带的电阻免不了漏电，标准答案也一样。）'], ['gate-2', '★★ 成本不超过标准；★★★ 延迟也不超过标准。']]) {
          await ev(P, (id) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: false }); SPICE.UI.debug.setCircuit(SPICE.LEVELS.find((l) => l.id === id).solution); }, id); await sleep(200);
          await P.page.click(T('run')); await P.page.waitForSelector(T('result-pass'), { timeout: 4000 });
          const old = await ev(P, () => { const n = document.querySelector('.res-note'); return [n.className, n.textContent]; });
          check(old[0] === 'res-note' && old[1] === rule, id + ': the card of an earlier tier is as it was', old);
        }
      }
      await P.ctx.close();
    }
  },

  // the last level of the tier: 完成, the end line, the note in the level list
  async end(browser) {
    section('end: 翻转点, the last level of the tier, with the story on');
    const P = await open(browser, 1440, 900, false, null, 'v=1');
    await ev(P, () => { SPICE.UI.debug.gotoLevel('mos-1', { tutorial: false }); SPICE.UI.debug.setCircuit(SPICE.LEVELS.find((l) => l.id === 'mos-1').solution); }); await sleep(900);
    await ev(P, () => { const k = 'spice.save.v1', s = JSON.parse(localStorage.getItem(k)); SPICE.MAIN_LEVELS.forEach((l) => { if (l.id !== 'can-6' && !/^spice-/.test(l.id)) s.done[l.id] = { stars: 3, metrics: {} }; }); localStorage.setItem(k, JSON.stringify(s)); });
    await P.page.reload(); await P.page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug));
    await go(P, 'can-6', 'ref'); await run(P);
    check(plain(await P.page.textContent(T('next'))) === '完成', 'the button says 完成', await P.page.textContent(T('next')));
    await P.page.click(T('next'));
    await P.page.waitForSelector(T('dialogue'), { timeout: 5000 }).catch(() => {});
    await sleep(700);
    const words = plain(await ev(P, () => { const d = document.querySelector('[data-testid=dialogue]'); return d ? d.textContent : ''; }));
    check(words.includes('未完待续 · 下一层级：SPICE'), 'the end line', words.slice(0, 80));
    for (let n = 0; n < 6 && await P.page.$(T('dialogue')); n++) { await P.page.click(T('dialogue-next')).catch(() => {}); await sleep(250); }
    await P.page.waitForSelector(T('end-card'), { timeout: 3000 }).catch(() => {});
    check(!!(await P.page.$(T('end-card'))), 'then the end card');
    await ev(P, () => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.showSelect(); }); await sleep(200);
    const note = await ev(P, () => { const n = document.querySelector('[data-testid=ending-note]'); return n ? n.textContent : ''; });
    check(note.startsWith('未完待续。下一层级：SPICE。'), 'and the note under the level list', note);
    await P.ctx.close();
  },
};

(async () => {
  const names = ARGS.length ? ARGS : Object.keys(PARTS);
  for (const n of names) if (!PARTS[n]) { console.error('unknown part ' + n + ' (' + Object.keys(PARTS).join(' ') + ')'); process.exit(2); }
  BASE = pathToFileURL(path.resolve(process.env.SPICE_DIST || build())).href;
  const browser = await chromium.launch();
  for (const n of names) { try { await PARTS[n](browser); } catch (e) { check(false, n + ' threw: ' + (e && e.stack || e)); } }
  section('no console errors, page errors or network requests');
  const all = [].concat(...allProblems);
  check(!all.length, 'none', all.slice(0, 5));
  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed in ' + ((Date.now() - t00) / 1000).toFixed(0) + ' s');
  if (failed) { console.log(failures.map((f) => '  - ' + f).join('\n')); process.exit(1); }
})().catch((e) => { console.error(e); process.exit(1); });
