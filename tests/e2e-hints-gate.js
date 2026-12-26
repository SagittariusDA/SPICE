#!/usr/bin/env node
// SPICE：静电纪元 — v1.1 browser check for the hint cards (hints-gate; every level since r4-hints, which rewrote the
// hints of mos-1/2/3/5, gate-1/3/4/6/7/8 and add-1 and the goals of gate-7 and add-3).
//   node build.js && node tests/e2e-hints-gate.js
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
// For every level, on a phone (390×844, touch taps) and on a desktop (1440×900, mouse clicks):
// open the level through the level select (?unlockall=1&nostory=1&fast=1), reveal every hint, and check that
//   - the hint card lists clues in order, with a complete reference gated behind the last reveal;
//   - the card stays inside its panel, and every hint can be read there: scrolled into view it sits
//     inside the card and nothing (fail card, tutorial bubble) covers it;
//   - on the desktop, the open card leaves the middle of lamp Y in view (LAMP_IN_VIEW_DESKTOP levels), and on all
//     16 levels at 1440×900 and 1024×768 it covers no output lamp at all (lampsClear, fix-board DP-6);
//   - with the reference circuit on the board, the canvas goal chip covers no switch, lamp or part on any level
//     (goalChipClear, r4-hints H-6: add-3's goal grew a sentence; at 1024×600 a second line would cover switch A1).
//   - no hint leaves one or two characters alone on its last row in the card (r4-hints measured such orphans in
//     its own first texts and in master's mos-2 and gate-3 hint 3; SHORT_LAST_ROW_OK lists the older texts that
//     still do, for the owner of the card's wrapping);
//   - on every level the goal, in the 任务 panel and in the canvas goal chip, leaves no one or two characters alone
//     on its last row, and add-3's example sum stays whole (goalRows, r4-hints repair NP-4).
// Line breaks depend on the fonts (r4-hints repair NP-5): the two last-row checks pin the text they measure to the
// reference fonts (REF_FONTS) and ask Chromium which fonts it really drew with; without those fonts they print SKIP.
// It works with the v1.0 card (each 提示 press reveals one more hint) and with the v1.1 card
// (CONTRACT §11: 提示 only opens/closes the card, 「看第 k 条提示」 hint-next reveals the next hint).
// Fails on any console error, page error or network request that is not file:/data:/blob:.
// Screenshots (deviceScaleFactor 1): shots/hints-gate-<id>-<w>x<h>.png
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const PAGE_URL = pathToFileURL(DIST).href + '?fast=1&unlockall=1&nostory=1';
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
// --only=phone|desktop|layout runs one part: the hint cards on a phone, on a desktop, or the all-level layout checks
// (lamps in view, goal chip, goal rows). The parts can run side by side; the full run is the check.
const ONLY = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7);
const PARTS = ['phone', 'desktop', 'layout'];
if (ONLY && !PARTS.includes(ONLY)) { console.error('unknown part --only=' + ONLY + ' (one of ' + PARTS.join(', ') + ')'); process.exit(2); }
const want = n => !ONLY || ONLY === n;
const MAIN_IDS = ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5', 'gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5', 'gate-6', 'gate-7',
  'gate-8', 'add-1', 'add-2', 'add-3', 'alu-1', 'alu-2', 'alu-3', 'alu-4', 'alu-5', 'alu-6', 'alu-7',
  'seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7', 'can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6',
  'spi-1', 'spi-2', 'spi-3', 'spi-4', 'spi-5', 'cpu-1', 'cpu-2', 'cpu-3', 'cpu-4', 'cpu-5', 'cpu-6', 'cpu-7',
  'vhdl-1', 'vhdl-2', 'vhdl-3', 'vhdl-4', 'fpga-1', 'fpga-2', 'fpga-3', 'fpga-4', 'mc-1', 'mc-2', 'mc-3', 'mc-4',
  'mod-1', 'mod-2', 'mod-3', 'mod-4', 'mod-5'];
// v1.2: every level of the build, the side levels (支线练习关) too: read from the page before the first check
// (CONTRACT §13: the per-level checks of hints, goal chips and last rows cover side levels)
const LEVEL_IDS = MAIN_IDS.slice();
// On the 1440×900 desktop the open card, with every hint shown, leaves the middle of lamp Y in view on every gate
// level, so the player can read the hints and watch the lamp at once. fix-hints VH-2: its first gate-5 and gate-7
// texts made those cards one line taller, over lamp Y; the repair round trimmed them back. fix-board DP-6 then moved
// the card left of the lamp column (ui.js placeHintCard), which also cleared gate-6 and gate-8; lampsClear() below
// checks the whole lamp on all 16 levels at 1440×900 and 1024×768, also with the fail panel showing.
const LAMP_IN_VIEW_DESKTOP = LEVEL_IDS;
const LAMP_SIZES = [[1440, 900], [1024, 768]];
// The goal chip sits beside the tabs in split mode (820–1199 px wide) and above the board on portrait phones. In volts
// (mode 'analog'): in the split layout it stays away while the 任务 panel with the goal stands beside the board; on a phone
// it may be folded to the rows there is room for, and a press opens it. Its numbers hold on to their units (9\u00a0V).
const CHIP_SIZES = [[1024, 768, false], [1024, 600, false], [820, 550, false], [390, 844, true], [390, 664, true], [375, 553, true], [360, 740, true]];
// The card's li has text-wrap:pretty, but Chromium still leaves two characters alone on a last row. r4-hints worded
// its new texts so that every last row holds at least three (punctuation not counted) at 390×844 and 1440×900 (the
// card has the same width there). These older hints, outside r4-hints' items, still end on two: mos-5 hint 2 (路呢？),
// gate-3 hint 1 (情况。), gate-8 hint 1 (和 C。), add-2 hint 2 (么接？). They may get fixed; no other hint may be short.
const SHORT_LAST_ROW_OK = { 'mos-5': [2], 'gate-3': [1], 'gate-8': [1], 'add-2': [2] };
// r4-hints repair NP-4: the goal's rows in the 任务 panel (on phones the 任务 tab) and in the canvas goal chip. These
// goals already left two characters alone on master, at one size each, outside r4-hints' items (the card's and the
// chip's wrapping is ui.js's to fix, see the r4-hints notes): mos-1 (灯灭。) and gate-5 (非门。) in the 1440×900
// panel, mos-2 (亮。) in the 390×844 chip, mos-4 (漏电。) in the 360×740 panel.
const GOAL_SIZES = [[1440, 900, false], [1024, 768, false], [1024, 600, false], [390, 844, true], [360, 740, true]];
const GOAL_SHORT_OK = { 'mos-1': ['panel 1440x900'], 'gate-5': ['panel 1440x900'], 'mos-2': ['chip 390x844'], 'mos-4': ['panel 360x740'] };
// r4-hints repair NP-5: where a row breaks depends on the fonts, and players' devices have their own (PingFang SC,
// Microsoft YaHei, Noto Sans SC: the game's --font-ui). The texts were worded against the fonts this game falls back to
// on the Linux test machine, which has none of those: Inter for Latin letters and digits, WenQuanYi Zen Hei for Chinese.
// The last-row checks pin the text they measure to these two fonts, ask Chromium which fonts it really drew with (DevTools
// protocol CSS.getPlatformFontsForNode), and run only when those are the reference fonts; on a machine without them they
// print SKIP and count neither way, instead of failing on a text that did not change. SPICE_REF_FONTS="<latin>,<cjk>"
// names other reference fonts. Short rows on players' devices are the layout's to prevent (ui.js fitLastRow, see notes).
const [REF_LATIN, REF_CJK] = (process.env.SPICE_REF_FONTS || 'Inter,WenQuanYi Zen Hei').split(',').map(s => s.trim());
const REF_STACK = [REF_LATIN, REF_CJK].map(f => JSON.stringify(f)).join(', ');
const refRun = { checked: 0, skipped: 0, fonts: new Set() };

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
const dbg = (page, fn, arg) => page.evaluate(fn, arg);
const state = page => dbg(page, () => SPICE.UI.debug.state());
function watch(page, label) {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(label + ' console.error: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  return problems;
}
const visible = (page, sel) => dbg(page, s => { const e = document.querySelector(s); return !!(e && !e.hidden && e.getClientRects().length); }, sel);
const CARD = '[data-testid=hint-card], .hint-card';

// Reveal hints until `n` are shown, then make sure the card is open.
async function revealAll(page, press, n) {
  for (let guard = 0; guard < 3 * n + 3 && (await state(page)).hintsShown < n; guard++) {
    if (await visible(page, '[data-testid=hint-next]')) await press('[data-testid=hint-next]');
    else await press('[data-testid=hint]');
    await sleep(150);
  }
  if (!(await visible(page, CARD))) { await press('[data-testid=hint]'); await sleep(150); }
  await sleep(400); // the newest hint fades in
}

// The rows of text inside an element, top to bottom, from the box of every character (no-break spaces read as spaces).
function rowsIn(el) {
  const chars = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    for (let i = 0; i < n.data.length; i++) {
      const rg = document.createRange(); rg.setStart(n, i); rg.setEnd(n, i + 1);
      const rc = rg.getClientRects()[0];
      if (rc && rc.width) chars.push([rc.top, n.data[i] === '\u00A0' ? ' ' : n.data[i]]);
    }
  }
  const rows = [];
  for (const [top, ch] of chars) {
    const r = rows.find(r => Math.abs(r.top - top) < 4);
    if (r) r.s += ch; else rows.push({ top, s: ch });
  }
  return rows.sort((a, b) => a.top - b.top).map(r => r.s);
}
const ROWS_SRC = rowsIn.toString();
// the rows of every element that matches sel
const rowsOf = (page, sel) => dbg(page, ([sel, src]) => { const rowsIn = eval('(' + src + ')'); return [...document.querySelectorAll(sel)].map(rowsIn); }, [sel, ROWS_SRC]);
// how many characters a row holds, punctuation and spaces not counted
const rowChars = row => [...row.replace(/[\s。，、；：？！）」”…—]/g, '')].length;

// r4-hints repair NP-5: the platform fonts Chromium drew the text of every element matching sel with.
async function usedFonts(page, sel) {
  const cdp = await page.context().newCDPSession(page);
  try {
    await cdp.send('DOM.enable'); await cdp.send('CSS.enable');
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
    const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: sel });
    const fams = new Set();
    for (const nodeId of nodeIds) for (const f of (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts) fams.add(f.familyName);
    return [...fams].sort();
  } finally { await cdp.detach().catch(() => {}); }
}
const isFont = (fam, ref) => fam === ref || fam.startsWith(ref + ' '); // 'Inter SemiBold' is Inter
// Pin the elements matching sel to the reference fonts, measure their rows, unpin. ref: every font Chromium drew with is a
// reference font, Latin text was drawn in REF_LATIN and Chinese in REF_CJK (a missing font falls back to another one).
async function pinnedRows(page, sel) {
  const text = await dbg(page, ([sel, stack]) => [...document.querySelectorAll(sel)].map(e => {
    e.dataset.pinFont = e.style.fontFamily; e.style.fontFamily = stack;
    e.getBoundingClientRect(); // f5 HN-8: lay the text out in the pinned fonts before Chromium is asked which fonts it drew
    return e.textContent; }).join(''), [sel, REF_STACK]);
  await dbg(page, () => new Promise(r => requestAnimationFrame(() => r()))); // … and let one frame pass
  try {
    const fonts = await usedFonts(page, sel);
    const ref = fonts.length > 0 && fonts.every(f => isFont(f, REF_LATIN) || isFont(f, REF_CJK))
      && (!/[A-Za-z0-9]/.test(text) || fonts.some(f => isFont(f, REF_LATIN))) && (!/[\u4e00-\u9fff]/.test(text) || fonts.some(f => isFont(f, REF_CJK)));
    fonts.forEach(f => refRun.fonts.add(f));
    return { ref, fonts, rows: ref ? await rowsOf(page, sel) : [] };
  } finally {
    await dbg(page, sel => document.querySelectorAll(sel).forEach(e => { e.style.fontFamily = e.dataset.pinFont || ''; delete e.dataset.pinFont; }), sel);
  }
}
function refSkip(tag, fonts) {
  refRun.skipped++;
  console.log('  SKIP ' + tag + ': drawn in ' + (fonts.join(', ') || 'no font') + ', not in the reference fonts ' + REF_STACK);
}

// Where each hint sits once it is scrolled into view inside the card.
const measure = (page, hints) => dbg(page, ([hints, sel]) => {
  const card = document.querySelector(sel);
  if (!card || card.hidden || !card.getClientRects().length) return { open: false };
  const R = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height, b: b.bottom, r: b.right }; };
  const wrap = card.closest('.canvas-wrap') || card.parentNode;
  const all = [...card.querySelectorAll('*')];
  const text = card.textContent;
  const items = hints.map(t => {
    const own = all.filter(e => e.textContent.trim() === t);
    const el = own[own.length - 1]; // the deepest element whose whole text is this hint
    if (!el) return { found: false };
    el.scrollIntoView({ block: 'nearest' });
    const r = R(el), c = R(card);
    const hit = (x, y) => { const e = document.elementFromPoint(x, y); return !!(e && card.contains(e)); };
    return { found: true, rect: r, inside: r.y >= c.y - 0.5 && r.b <= c.b + 0.5 && r.x >= c.x - 0.5 && r.r <= c.r + 0.5,
      onTop: hit(r.x + 6, r.y + 6) && hit(r.x + 6, r.b - 6) && hit(r.r - 6, r.b - 6) };
  });
  card.scrollTop = 0;
  return { open: true, card: R(card), wrap: R(wrap), vw: innerWidth, vh: innerHeight, text, items,
    order: hints.map(t => text.indexOf(t)), scroll: [card.scrollHeight, card.clientHeight] };
}, [hints, CARD]);

async function playLevel(browser, id, w, h, touchy) {
  const tag = id + ' ' + w + 'x' + h;
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touchy, isMobile: !!touchy && w < 900 });
  const page = await ctx.newPage();
  const problems = watch(page, tag);
  const press = sel => (touchy ? page.tap(sel) : page.click(sel));
  try {
    await page.goto(PAGE_URL);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    await press('[data-testid=open-levels]');
    await page.waitForSelector('[data-testid=level-' + id + ']', { timeout: 5000 });
    await press('[data-testid=level-' + id + ']');
    await page.waitForSelector('[data-testid=level-screen]', { timeout: 5000 });
    await sleep(300);
    if (await visible(page, '[data-testid=tutorial]')) { await press('[data-testid=tutorial-skip]'); await sleep(200); }
    // phone tabs: a tutorial step may have left the 任务 tab open; the player taps 电路 to reach 提示
    if (!(await visible(page, '[data-testid=hint]')) && await visible(page, '.lv-tabs .tab-main')) { await press('.lv-tabs .tab-main'); await sleep(200); }
    check((await state(page)).level === id, tag + ': the level opens from the level select');
    const hints = await dbg(page, id => SPICE.LEVELS.find(l => l.id === id).hints, id);
    const side = !MAIN_IDS.includes(id);
    check(side ? hints.length === 3 : [4, 6].includes(hints.length), tag + ': proper hint count', hints.length);
    (side ? hints : hints.slice(0, -1)).forEach((t, i) => check(!/答案/.test(t), tag + ': no answer in clue ' + (i + 1), t));
    check(await page.locator('.hint-stats').count() === 0, tag + ': cumulative hint stats live on level select only');
    await revealAll(page, press, hints.length);
    check((await state(page)).hintsShown === hints.length, tag + ': every hint revealed', (await state(page)).hintsShown);
    check(await visible(page, '[data-testid=hint-answer]') === !side, tag + ': only main levels offer an answer');
    const m = await measure(page, hints);
    if (!check(m.open, tag + ': the hint card is open')) return;
    check(m.items.every(x => x.found), tag + ': the card lists every revealed hint', m.text);
    check(m.order.every((p, i) => p >= 0 && (i === 0 || p > m.order[i - 1])), tag + ': in order', m.order);
    check(!/null|undefined/.test(m.text), tag + ': no stray null/undefined in the card');
    check(m.card.x >= m.wrap.x - 0.5 && m.card.r <= m.wrap.r + 0.5 && m.card.y >= m.wrap.y - 0.5 && m.card.b <= m.wrap.b + 0.5,
      tag + ': the card stays inside its panel', { card: m.card, wrap: m.wrap });
    check(m.card.r <= m.vw + 0.5 && m.card.b <= m.vh + 0.5 && m.card.x >= -0.5 && m.card.y >= -0.5, tag + ': the card is on screen', m.card);
    m.items.forEach((x, i) => {
      if (!x.found) return;
      check(x.inside, tag + ': hint ' + (i + 1) + ' fits inside the card when scrolled to', x.rect);
      check(x.onTop, tag + ': hint ' + (i + 1) + ' is not covered by anything', x.rect);
    });
    const lr = await pinnedRows(page, '.hint-card li');
    if (!lr.ref) refSkip(tag + ': hint last rows', lr.fonts);
    else {
      refRun.checked++;
      check(lr.rows.length === hints.length, tag + ': the last rows of all ' + hints.length + ' hints measured', lr.rows.length);
      lr.rows.forEach((rows, i) => check(rowChars(rows[rows.length - 1] || '') >= 3 || (SHORT_LAST_ROW_OK[id] || []).includes(i + 1),
        tag + ': hint ' + (i + 1) + ' leaves no one or two characters alone on its last row', rows[rows.length - 1]));
    }
    if (!touchy && w === 1440 && LAMP_IN_VIEW_DESKTOP.includes(id)) {
      const board = await page.locator('.canvas-wrap').boundingBox();
      check(board && board.x + board.width <= m.card.x + 0.5, tag + ': the card stays clear of the whole board');
      const lamps = await dbg(page, ([sel, id]) => {
        const c = document.querySelector(sel).getBoundingClientRect(), ed = SPICE.UI.debug.editor();
        const level = SPICE.LEVELS.find(l => l.id === id);
        if (level.mode === 'stage' || level.bus) return [];
        return level.outputs.map(o => {
          const r = ed.getScreenRect('output:' + o);
          if (!r) return { lamp: o, missing: true };
          const x = r.x + r.w / 2, y = r.y + r.h / 2;
          return { lamp: o, covered: x >= c.left && x <= c.right && y >= c.top && y <= c.bottom,
            rect: [r.x, r.y, r.w, r.h].map(Math.round), card: [c.left, c.top, c.right, c.bottom].map(Math.round) };
        });
      }, [CARD, id]);
      lamps.forEach(l => check(!l.missing && !l.covered, tag + ': with every hint open the card leaves the middle of lamp ' + l.lamp + ' in view', l));
    }
    if (VERBOSE) console.log('  ' + tag + ': card ' + Math.round(m.card.w) + '×' + Math.round(m.card.h) + ', content ' + m.scroll[0] + ' / ' + m.scroll[1]);
    fs.mkdirSync(SHOTS, { recursive: true });
    const file = path.join(SHOTS, 'hints-gate-' + id + '-' + w + 'x' + h + '.png');
    await page.screenshot({ path: file });
    if (m.scroll[0] > m.scroll[1] + 1) { // the card scrolls: also show its end
      await dbg(page, sel => { const c = document.querySelector(sel); c.scrollTop = c.scrollHeight; }, CARD);
      await page.screenshot({ path: file.replace(/\.png$/, '-end.png') });
    }
    console.log('  shot ' + path.relative(ROOT, file));
  } catch (e) {
    check(false, tag + ' threw', String(e && e.stack || e));
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// DP-6: on a desktop the open hint card, with every hint shown, covers no part of any output lamp (nor of an
// input switch), on every level, with and without the fail panel. The card stays inside the sidebar.
async function lampsClear(browser, w, h) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const problems = watch(page, 'lamps ' + w + 'x' + h);
  try {
    await page.goto(PAGE_URL);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    const ids = await dbg(page, () => SPICE.LEVELS.map(l => l.id));
    check(ids.join() === LEVEL_IDS.join(), w + 'x' + h + ': every level (' + LEVEL_IDS.length + ')', ids.length);
    for (const id of ids) {
      for (const withFail of [false, true]) {
        const tag = id + ' ' + w + 'x' + h + (withFail ? ' with the fail panel' : '');
        await dbg(page, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id);
        await page.waitForSelector('[data-testid=level-screen]', { timeout: 5000 });
        await sleep(150);
        if (await visible(page, '[data-testid=tutorial]')) { await page.click('[data-testid=tutorial-skip]'); await sleep(100); }
        if (withFail) {
          await dbg(page, () => { SPICE.UI.debug.setCircuit({ comps: [], wires: [] }); return SPICE.UI.debug.run(); });
          await sleep(80);
          check(await visible(page, '[data-testid=fail-message]'), tag + ': an empty board fails');
        }
        const n = await dbg(page, id => SPICE.LEVELS.find(l => l.id === id).hints.length, id);
        await revealAll(page, sel => page.click(sel), n);
        const r = await dbg(page, ([sel, id]) => {
          const L = SPICE.LEVELS.find(l => l.id === id), ed = SPICE.UI.debug.editor();
          const cardEl = document.querySelector(sel);
          if (!cardEl || cardEl.hidden) return { open: false };
          const R = e => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.right, b.bottom].map(Math.round); };
          const c = R(cardEl), wrap = R(cardEl.closest('.canvas-wrap') || cardEl.parentNode);
          if (L.mode === 'stage' || L.bus) {
            const board = R(document.querySelector('.canvas-wrap'));
            return { open: true, shown: SPICE.UI.debug.state().hintsShown, card: c, wrap, board };
          }
          const g = t => { const r = ed.getScreenRect(t); return r ? [r.x, r.y, r.x + r.w, r.y + r.h].map(Math.round) : null; };
          const hit = a => !a || (a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3]);
          const outs = L.outputs.map(o => ({ name: o, rect: g('output:' + o) })), ins = L.inputs.map(o => ({ name: o, rect: g('input:' + o) }));
          return { open: true, shown: SPICE.UI.debug.state().hintsShown, card: c, wrap,
            lamps: outs.filter(o => hit(o.rect)), switches: ins.filter(o => hit(o.rect)), nOut: outs.length };
        }, [CARD, id]);
        if (!check(r.open && r.shown === n, tag + ': the card is open with every hint', r)) continue;
        if (r.board) check(r.board[2] <= r.card[0], tag + ': the hint card is clear of the whole work area', r);
        else {
          check(r.nOut > 0 && r.lamps.length === 0, tag + ': the hint card covers no output lamp', r);
          check(r.switches.length === 0, tag + ': the hint card covers no input switch', r);
        }
        check(r.card[0] >= r.wrap[0] && r.card[2] <= r.wrap[2] && r.card[1] >= r.wrap[1] && r.card[3] <= r.wrap[3], tag + ': the card stays inside its panel', r);
      }
    }
    await dbg(page, () => { SPICE.UI.debug.gotoLevel('add-3'); });
    await sleep(150);
    await page.click('[data-testid=hint]');
    await sleep(300);
    const file = path.join(SHOTS, 'hints-lamps-add-3-' + w + 'x' + h + '.png');
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: file });
    console.log('  shot ' + path.relative(ROOT, file));
  } catch (e) {
    check(false, 'lamps ' + w + 'x' + h + ' threw', String(e && e.stack || e));
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// r4-hints H-6: the canvas goal chip (目标) sits over the top of the board; with the reference circuit on the board it
// must cover no input switch, output lamp or part, on every level, at the sizes where the chip shows.
async function goalChipClear(browser, w, h, touchy) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touchy, isMobile: !!touchy && w < 900 });
  const page = await ctx.newPage();
  const problems = watch(page, 'goal chip ' + w + 'x' + h);
  try {
    await page.goto(PAGE_URL);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    // Only component boards have individual pin geometry. The full work area of other levels is checked above.
    const ids = await dbg(page, () => SPICE.LEVELS.filter(l => l.mode !== 'stage' && !l.bus).map(l => l.id));
    let shown = 0, beside = 0;
    for (const id of ids) {
      const r = await dbg(page, async id => {
        const lv = SPICE.LEVELS.find(l => l.id === id);
        SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id);
        SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(lv.solution)));
        // f5 INT-1: measure what the player sees. The UI tells the editor where the chips are from a ResizeObserver,
        // which runs before the first frame is painted; until then the editor has laid the board out without them.
        await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
        const ed = SPICE.UI.debug.editor(), chip = document.querySelector('.goal-chip');
        if (!chip || !chip.offsetParent || getComputedStyle(chip).display === 'none') {
          const t = document.querySelector('.p-info .goal .txt');
          return { shown: false, beside: lv.mode === 'analog' && !!t && t.getClientRects().length > 0 && t.textContent.replace(/\u00a0/g, ' ') === lv.goal };
        }
        const b = chip.getBoundingClientRect(), c = [b.left, b.top, b.right, b.bottom];
        const g = t => { const q = ed.getScreenRect(t); return q ? [q.x, q.y, q.x + q.w, q.y + q.h] : null; };
        const hit = a => !!a && a[0] < c[2] && c[0] < a[2] && a[1] < c[3] && c[1] < a[3];
        const things = lv.inputs.map(n => 'input:' + n).concat(lv.outputs.map(n => 'output:' + n), lv.solution.comps.map(k => 'comp:' + k.id));
        return { shown: true, text: chip.textContent.replace(/\u00a0/g, ' '), chip: c.map(Math.round), missing: things.filter(t => !g(t)), covered: things.filter(t => hit(g(t))) };
      }, id);
      if (r.beside) beside++;
      if (!r.shown) continue;
      shown++;
      const tag = id + ' ' + w + 'x' + h;
      check(r.text.indexOf(await dbg(page, id => SPICE.LEVELS.find(l => l.id === id).goal.replace(/\u00a0/g, ' '), id)) >= 0, tag + ': the goal chip shows the goal', r.text);
      check(r.missing.length === 0, tag + ': every switch, lamp and part is on the board', r.missing);
      check(r.covered.length === 0, tag + ': the goal chip covers no switch, lamp or part', r);
    }
    check(shown + beside === ids.length, w + 'x' + h + ': the goal chip shows on every level (or, on ' + beside + ' levels in volts, the 任务 panel beside the board shows the goal)', { shown, beside });
    // f5 INT-1: at 1024×600 the canvas is about 270 px tall. The longest goal (add-3) stays on one line there in a wider
    // font than Inter too, and stays clear of the switches (r4-hints NP-7: in DejaVu Sans it wrapped and covered A1 and S2).
    if (w === 1024 && h === 600) {
      await page.addStyleTag({ content: '.goal-chip, .goal-chip b { font-family:"DejaVu Sans","WenQuanYi Zen Hei" !important; }' });
      // f5 repair NP-2: the same up to where the two-line chip is clear of the switches again (1024×641–660 wrapped onto A1)
      for (const hh of [600, 641, 660, 700]) {
      if (hh !== h) { await page.setViewportSize({ width: w, height: hh }); await sleep(150); }
      const r = await dbg(page, () => {
        const lv = SPICE.LEVELS.find(l => l.id === 'add-3');
        SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel('add-3');
        SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(lv.solution)));
        return new Promise(done => setTimeout(() => {
          const ed = SPICE.UI.debug.editor(), chip = document.querySelector('.goal-chip');
          const b = chip.getBoundingClientRect(), c = [b.left, b.top, b.right, b.bottom];
          const hit = t => { const q = ed.getScreenRect(t); return !!q && q.x < c[2] && c[0] < q.x + q.w && q.y < c[3] && c[1] < q.y + q.h; };
          const things = lv.inputs.map(n => 'input:' + n).concat(lv.outputs.map(n => 'output:' + n), lv.solution.comps.map(k => 'comp:' + k.id));
          const rg = document.createRange(); rg.selectNodeContents(chip);
          const tops = [...new Set([...rg.getClientRects()].map(q => Math.round(q.top / 6)))];
          done({ chip: c.map(Math.round), rows: tops.length, covered: things.filter(hit), focused: ed.getView().focused });
        }, 200));
      });
      const fonts = await usedFonts(page, '.goal-chip');
      if (!fonts.some(f => isFont(f, 'DejaVu Sans'))) console.log('  SKIP add-3 1024x' + hh + ' goal chip in DejaVu Sans: drawn in ' + fonts.join(', '));
      else {
        check(r.rows === 1, 'add-3 1024x' + hh + ', DejaVu Sans: the goal chip is one line', r);
        check(r.covered.length === 0, 'add-3 1024x' + hh + ', DejaVu Sans: the goal chip covers no switch, lamp or part', r);
      }
      check(r.focused === false, 'add-3 1024x' + hh + ': the board that arrives with parts is shown whole (no close-up on a short, wide canvas)', r);
      }
      await page.setViewportSize({ width: w, height: h }); await sleep(150);
    }
    await dbg(page, () => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel('add-3'); SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === 'add-3').solution))); });
    await sleep(300);
    const file = path.join(SHOTS, 'hints-goalchip-add-3-' + w + 'x' + h + '.png');
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: file });
    console.log('  shot ' + path.relative(ROOT, file));
  } catch (e) {
    check(false, 'goal chip ' + w + 'x' + h + ' threw', String(e && e.stack || e));
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// r4-hints repair NP-4: the goal in the 任务 panel and in the canvas goal chip, on every level. add-3's example sum stays
// whole on one row (its no-break spaces hold in any font); and, in the reference fonts (NP-5), no goal leaves one or two
// characters alone on its last row: r4-hints' longer add-3 goal had left 「分组。」 alone in the 1024×600 panel and split
// 「例：11 +」 / 「01 = 100」 in the 390×844 chip.
async function goalRows(browser, w, h, touchy) {
  const size = w + 'x' + h;
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touchy, isMobile: !!touchy && w < 900 });
  const page = await ctx.newPage();
  const problems = watch(page, 'goal rows ' + size);
  const press = sel => (touchy ? page.tap(sel) : page.click(sel));
  try {
    await page.goto(PAGE_URL);
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    const ids = await dbg(page, () => SPICE.LEVELS.map(l => l.id));
    let measured = 0;
    for (const id of ids) {
      await dbg(page, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id); }, id);
      await page.waitForSelector('[data-testid=level-screen]', { timeout: 5000 });
      await sleep(120);
      if (await visible(page, '[data-testid=tutorial]')) { await press('[data-testid=tutorial-skip]'); await sleep(120); }
      for (const [where, sel, tab] of [['chip', '.goal-chip', '.lv-tabs .tab-main'], ['panel', '.goal .txt', '.lv-tabs .tab-info']]) {
        if (!(await visible(page, sel)) && await visible(page, tab)) { await press(tab); await sleep(120); }
        if (!(await visible(page, sel))) continue; // the chip shows only in the split layout and on portrait phones
        const tag = id + ' ' + where + ' ' + size;
        measured++;
        const goal = await dbg(page, id => SPICE.LEVELS.find(l => l.id === id).goal, id);
        const folded = where === 'chip' && await dbg(page, sel => { const c = document.querySelector(sel).classList; return c.contains('cut') && !c.contains('open'); }, sel);
        if (folded) { await press(sel); await sleep(80); } // v1.6: opened, it shows every row
        // v1.6: on a level in volts the words of the chip stand in a box of their own, beside what is wrong with the board
        const words = where === 'chip' && await page.$('.goal-chip .gc-t') ? '.goal-chip .gc-t' : sel;
        const rows = (await rowsOf(page, words))[0];
        check(rows.join('').replace(/^目标/, '').replace(/\s/g, '') === goal.replace(/\s/g, ''), tag + ': shows the goal', rows);
        if (id === 'add-3') {
          for (const part of ['11 + 01 = 100', '3 + 1 = 4']) check(rows.some(r => r.includes(part)), tag + ': the example ' + part + ' sits on one row', rows);
        }
        const lr = await pinnedRows(page, words);
        if (!lr.ref) { refSkip(tag, lr.fonts); continue; }
        refRun.checked++;
        const r = lr.rows[0], last = r[r.length - 1] || '';
        check(r.length < 2 || rowChars(last) >= 3 || (GOAL_SHORT_OK[id] || []).includes(where + ' ' + size),
          tag + ': the goal leaves no one or two characters alone on its last row', r);
        if (folded) { await press(sel); await sleep(80); }
      }
    }
    check(measured >= ids.length, size + ': the goal measured on every level', measured);
    await dbg(page, () => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel('add-3'); });
    await sleep(150);
    if (!(await visible(page, '.goal .txt')) && await visible(page, '.lv-tabs .tab-info')) { await press('.lv-tabs .tab-info'); await sleep(150); }
    const file = path.join(SHOTS, 'hints-goal-add-3-' + size + '.png');
    fs.mkdirSync(SHOTS, { recursive: true });
    await page.screenshot({ path: file });
    console.log('  shot ' + path.relative(ROOT, file));
  } catch (e) {
    check(false, 'goal rows ' + size + ' threw', String(e && e.stack || e));
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' (run node build.js first)'); process.exit(2); }
  const t0 = Date.now();
  const browser = await chromium.launch();
  try {
    {
      const page = await browser.newPage({ locale: 'zh-CN' });
      await page.goto(PAGE_URL);
      await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
      const game = await page.evaluate(() => ({ all: SPICE.LEVELS.map(l => l.id), main: (SPICE.MAIN_LEVELS || SPICE.LEVELS).map(l => l.id) }));
      await page.close();
      section('levels');
      check(game.main.join() === MAIN_IDS.join(), 'the main path is the ' + MAIN_IDS.length + ' levels', game.main);
      LEVEL_IDS.length = 0; LEVEL_IDS.push(...game.all);
      console.log('  ' + LEVEL_IDS.length + ' levels (' + (LEVEL_IDS.length - MAIN_IDS.length) + ' side levels)');
    }
    if (want('phone')) {
      section('hints on a phone, 390×844 (touch)');
      for (const id of LEVEL_IDS) await playLevel(browser, id, 390, 844, true);
    }
    if (want('desktop')) {
      section('hints on a desktop, 1440×900 (mouse)');
      for (const id of LEVEL_IDS) await playLevel(browser, id, 1440, 900, false);
    }
    if (want('layout')) {
      section('all levels on a desktop: the open hint card leaves the output lamps in view (DP-6)');
      for (const [w, h] of LAMP_SIZES) await lampsClear(browser, w, h);
      section('all levels: the goal chip leaves the switches, lamps and parts in view (r4-hints H-6)');
      for (const [w, h, touchy] of CHIP_SIZES) await goalChipClear(browser, w, h, touchy);
      section('all levels: the goal\'s rows in the 任务 panel and the goal chip (r4-hints repair NP-4)');
      for (const [w, h, touchy] of GOAL_SIZES) await goalRows(browser, w, h, touchy);
    }
  } finally { await browser.close(); }
  const secs = ((Date.now() - t0) / 1000).toFixed(1);
  console.log('\nlast-row checks in the reference fonts ' + REF_STACK + ': ' + refRun.checked + ' run, ' + refRun.skipped + ' skipped'
    + ' (fonts drawn with: ' + [...refRun.fonts].join(', ') + ')');
  if (failed) {
    console.log('\nFAILED: ' + failed + ' of ' + (passed + failed) + ' checks (' + secs + ' s)');
    failures.forEach(f => console.log('  - ' + f));
    process.exit(1);
  }
  console.log('\nPASSED: ' + passed + ' checks passed, 0 failed (' + secs + ' s)');
})();
