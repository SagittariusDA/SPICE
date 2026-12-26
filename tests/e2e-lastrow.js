#!/usr/bin/env node
// SPICE：静电纪元 — v1.3 browser check: no text ends with one or two characters alone on its last row (U7).
//   node build.js && node tests/e2e-lastrow.js            (-v lists every text that was measured)
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
// tests/e2e-hints-gate.js checks the hints and the goals. This suite checks the other long texts of a level, in
// Chinese only (zh-CN: a translation breaks its rows elsewhere), at 390×844 (phone, 任务 tab) and 1440×900:
//   - every step of every tutorial, in its bubble (the steps are walked with 「下一步」 / 「跳过这一步」, so a bubble has
//     the width it has in the game: usual, docked or slim);
//   - every level's brief in the 任务 panel, or the goal of a level whose client and brief are not written yet (story
//     slots may be empty; its panel begins with the goal);
//   - every level's 历史档案 text on its result card (the reference circuit is put on the board and run);
//   - the 支线练习 block of every home level's result card in its three states: none of its side levels passed (fresh),
//     some passed, all passed (once for each state and number of side levels: the words do not depend on the level).
//     The sentence is measured without the link that follows it (去练习 / 接着练习 / 再玩一遍): a sentence that ends
//     with one character and then the link reads as an orphan too;
//   - the end card (通关小结) in three states of the save: main path at three stars and no side level; a few stars
//     missing and some side levels; everything.
// The rule: a text that takes more than one row has at least three characters on its last row; punctuation and
// spaces do not count (the rule of the hint cards, e2e-hints-gate.js).
// Every failure names the size, the level, the text and its last row; the summary at the end lists them all again.
// A failure is fixed by rewording the text (a level's text: text/*.json and src/levels/; the 支线练习 block and the
// end card: src/i18n/zh-CN.js) or by the layout; KNOWN_SHORT below is for texts that are kept (today the two briefs of the owner's story text).
// Line breaks depend on the fonts: like e2e-hints-gate.js the measured text is pinned to the reference fonts
// (SPICE_REF_FONTS, default "Inter,WenQuanYi Zen Hei"); on a machine without them the checks print SKIP.
// Fails on any console error, page error or network request that is not file:/data:/blob:.
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const BASE = pathToFileURL(DIST).href;
const VERBOSE = process.argv.includes('-v');
const SIZES = [[390, 844, true], [1440, 900, false]];
// Texts that may keep a short last row: '<kind> <id> <w>x<h>' (as printed in a failure).
// OWNER_STORY_TEXT: these two briefs are in text/story.zh-CN.json, the owner's story text, which is not reworded for
// a line break: mos-3 ends 「上 1。」 and gate-5 ends 「Y 亮。」 in the 任务 panel at 1440×900.
const OWNER_STORY_TEXT = ['brief mos-3 1440x900', 'brief gate-5 1440x900'];
const KNOWN_SHORT = OWNER_STORY_TEXT.slice();
const [REF_LATIN, REF_CJK] = (process.env.SPICE_REF_FONTS || 'Inter,WenQuanYi Zen Hei').split(',').map(s => s.trim());
const REF_STACK = [REF_LATIN, REF_CJK].map(f => JSON.stringify(f)).join(', ');

let passed = 0, failed = 0, skipped = 0, measured = 0;
const failures = [], shortRows = [];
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
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
const domClick = (page, sel) => dbg(page, s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return false; e.click(); return true; }, sel);

// The rows of text inside an element, top to bottom, from the box of every character; text inside an element that
// matches `skip` is left out (the link after the 支线练习 sentence).
function rowsIn(el, skip) {
  const chars = [], walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n; (n = walker.nextNode());) {
    if (skip && n.parentElement && n.parentElement.closest(skip)) continue;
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
// how many characters a row holds, punctuation and spaces not counted
const rowChars = row => [...row.replace(/[\s。，、；：？！（）「」“”…—]/g, '')].length;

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
const isFont = (fam, ref) => fam === ref || fam.startsWith(ref + ' ');
// Pin the first element matching sel (and what is inside it) to the reference fonts, read its rows, unpin.
// -> { found, ref, fonts, rows, text }
async function pinnedRows(page, sel, skip) {
  const text = await dbg(page, ([sel, stack]) => {
    const e = document.querySelector(sel);
    if (!e || !e.getClientRects().length) return null;
    [e, ...e.querySelectorAll('*')].forEach(x => { x.dataset.pinFont = x.style.fontFamily; x.style.fontFamily = stack; });
    e.getBoundingClientRect();
    return e.textContent;
  }, [sel, REF_STACK]);
  if (text == null) return { found: false };
  await dbg(page, () => new Promise(r => requestAnimationFrame(() => r())));
  try {
    const fonts = await usedFonts(page, sel);
    const ref = fonts.length > 0 && fonts.every(f => isFont(f, REF_LATIN) || isFont(f, REF_CJK))
      && (!/[A-Za-z0-9]/.test(text) || fonts.some(f => isFont(f, REF_LATIN))) && (!/[\u4e00-\u9fff]/.test(text) || fonts.some(f => isFont(f, REF_CJK)));
    const rows = ref ? await dbg(page, ([sel, skip, src]) => eval('(' + src + ')')(document.querySelector(sel), skip), [sel, skip || null, ROWS_SRC]) : [];
    return { found: true, ref, fonts, rows, text };
  } finally {
    await dbg(page, sel => { const e = document.querySelector(sel); if (e) [e, ...e.querySelectorAll('*')].forEach(x => { x.style.fontFamily = x.dataset.pinFont || ''; delete x.dataset.pinFont; }); }, sel);
  }
}

// One text: kind ('tutorial step 2', 'brief', 'fact', 'practice block (fresh)', 'end card (…) line 1'), the level's
// id ('' for the end card), the size tag, the element.
async function lastRow(page, kind, id, size, sel, skip) {
  const name = kind + (id ? ' ' + id : '') + ' ' + size;
  const r = await pinnedRows(page, sel, skip);
  if (!check(r.found, name + ': the text is on screen (' + sel + ')')) return;
  if (!r.ref) { skipped++; console.log('  SKIP ' + name + ': drawn in ' + (r.fonts.join(', ') || 'no font') + ', not in the reference fonts ' + REF_STACK); return; }
  measured++;
  const rows = r.rows, last = rows[rows.length - 1] || '';
  if (!check(rows.length > 0, name + ': the rows were measured', r.text)) return;
  const n = rowChars(last), ok = rows.length < 2 || n >= 3 || KNOWN_SHORT.includes(name);
  const sentence = rows.join('');
  if (!ok) shortRows.push({ size, kind, id, last, n, text: sentence });
  else if (rows.length >= 2 && n < 3) console.log('  note ' + name + ': short last row 「' + last + '」, allowed (KNOWN_SHORT)');
  check(ok, size + ' ' + (id ? id + ' ' : '') + kind + ': no one or two characters alone on the last row',
    '最后一行只有「' + last + '」（' + n + ' 个字，共 ' + rows.length + ' 行）；全文：「' + sentence + '」');
}

async function open(browser, w, h, touch, flags, label, save) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const problems = watch(page, label);
  if (save) await page.addInitScript(s => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.setItem('spice.save.v1', s); } }, JSON.stringify(save));
  await page.goto(BASE + '?' + flags);
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  return { ctx, page, problems };
}

// the reference circuit on the board, run, the result card up
async function pass(page, id, tag) {
  await dbg(page, id => {
    const l = SPICE.LEVELS.find(l => l.id === id);
    SPICE.UI.debug.setCircuit(l.mode === 'stage' ? SPICE.Stage.circuitOf(l.solution) : l.solution);
    SPICE.UI.debug.run();
  }, id);
  const up = await waitFor(page, () => SPICE.UI.debug.state().result && !!document.querySelector('.res-card'), null, 10000);
  await sleep(250);
  return check(up, tag + ': the reference circuit passes and the result card shows');
}
const practiceState = (page, id) => dbg(page, id => {
  const done = SPICE.UI.debug.state().save.done, sides = SPICE.sideLevelsOf(id), n = sides.filter(s => done[s.id]).length;
  return { total: sides.length, passed: n, name: !sides.length ? null : n >= sides.length ? 'all passed' : n ? 'some passed' : 'fresh' };
}, id);

async function walk(browser, w, h, touch) {
  const size = w + 'x' + h;
  section('levels at ' + size + (touch ? ' (phone)' : ''));
  const { ctx, page, problems } = await open(browser, w, h, touch, 'fast=1&unlockall=1&nostory=1&lang=zh-CN', 'walk ' + size);
  try {
    check((await state(page)).lang === 'zh-CN', size + ': the game runs in zh-CN');
    const levels = await dbg(page, () => SPICE.LEVELS.map(l => ({ id: l.id, steps: (l.tutorial || []).length, brief: !!(l.client || l.brief), fact: !!l.fact, parent: l.parent || null, sides: SPICE.sideLevelsOf(l.id).length })));
    // The block's words depend on its state and on how many side levels the home has, not on the level: each such
    // pair is measured once, on the first home that shows it (the failure names that home).
    const seen = { fresh: 0, 'some passed': 0, 'all passed': 0 }, shown = new Set();
    const key = ps => ps.name + '/' + ps.total;
    const isOld = async (id) => shown.has(key(await practiceState(page, id)));
    const practice = async (id) => {
      const ps = await practiceState(page, id);
      if (shown.has(key(ps))) return;
      shown.add(key(ps)); seen[ps.name]++;
      await lastRow(page, 'practice block (' + ps.name + ', ' + ps.passed + ' of ' + ps.total + ' side levels passed)', id, size, '[data-testid=result-practice] p', '.res-link');
    };
    for (const L of levels) {
      const tag = size + ' ' + L.id;
      await dbg(page, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: true }); }, L.id);
      await page.waitForSelector('[data-testid=level-screen]', { timeout: 5000 });
      await waitFor(page, id => SPICE.UI.debug.state().level === id, L.id);
      await sleep(250);
      // ---- tutorial bubbles
      let steps = 0;
      for (let guard = 0; guard < L.steps + 2; guard++) {
        const t = (await state(page)).tutorial;
        if (!t) break;
        await sleep(160);   // the bubble takes its place (and its docked or slim shape)
        await lastRow(page, 'tutorial step ' + (t.index + 1), L.id, size, '[data-testid=tutorial] .txt');
        steps++;
        if (t.index >= t.total - 1) { await domClick(page, '[data-testid=tutorial-skip]'); break; }
        await domClick(page, '[data-testid=tutorial-next]');
        if (!(await waitFor(page, i => { const u = SPICE.UI.debug.state().tutorial; return !u || u.index > i; }, t.index, 4000))) { check(false, tag + ': the tutorial moves on from step ' + (t.index + 1)); break; }
      }
      check(steps === L.steps, tag + ': every tutorial step measured (' + L.steps + ')', steps);
      if ((await state(page)).tutorial) { await domClick(page, '[data-testid=tutorial-skip]'); await sleep(80); }
      // ---- the brief (on a phone: the 任务 tab); a level whose client and brief are both still to be written (tiers 5
      // and 6) has no such block: its panel begins with the goal, and that is measured instead
      if (await domClick(page, '.lv-tabs .tab-info')) await sleep(150);
      if (L.brief) await lastRow(page, 'brief', L.id, size, '.brief p');
      else {
        check(await dbg(page, () => !document.querySelector('.brief') && !!document.querySelector('.goal .txt')), tag + ': no client and no brief yet, so the 任务 panel begins with the goal');
        await lastRow(page, 'goal', L.id, size, '.goal .txt');
      }
      // ---- the result card: 历史档案, 支线练习
      if (await pass(page, L.id, tag)) {
        if (L.fact) await lastRow(page, 'fact', L.id, size, '.res-fact p');
        if (L.sides) await practice(L.id);
      }
      // ---- a side level was passed: its home's 支线练习 block again (some passed, then all passed)
      if (L.parent && !(await isOld(L.parent))) {
        await dbg(page, id => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: false }); }, L.parent);
        await waitFor(page, id => SPICE.UI.debug.state().level === id, L.parent);
        await sleep(200);
        if (await pass(page, L.parent, size + ' ' + L.parent + ' (after ' + L.id + ')')) await practice(L.parent);
      }
    }
    if (levels.some(l => l.sides)) check(seen.fresh > 0 && seen['all passed'] > 0 && (seen['some passed'] > 0 || !levels.some(l => l.sides > 1)),
      size + ': the 支线练习 block was measured fresh, with some and with all side levels passed', seen);
  } catch (e) {
    check(false, 'walk ' + size + ' threw', String(e && e.stack || e));
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

async function endCard(browser, w, h, touch, ids) {
  const size = w + 'x' + h;
  section('end card at ' + size);
  const rec = stars => ({ stars, metrics: null });
  const main = ids.filter(l => !l.parent), side = ids.filter(l => l.parent);
  const saveOf = (mainStars, nSide) => {
    const done = {};
    main.forEach((l, i) => { done[l.id] = rec(mainStars(i)); });
    side.slice(0, nSide).forEach(l => { done[l.id] = rec(3); });
    return { version: 1, done, circuits: {}, seen: { epilogue: true }, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
  };
  const STATES = [
    ['every star, no side level', saveOf(() => 3, 0)],
    ['stars missing, some side levels', saveOf(i => (i % 3 === 0 ? 2 : 3), Math.ceil(side.length / 2))],
    ['every star, every side level', saveOf(() => 3, side.length)],
  ];
  for (const [name, save] of STATES) {
    if (!side.length && /side level/.test(name) && name !== STATES[0][0]) continue;
    const { ctx, page, problems } = await open(browser, w, h, touch, 'fast=1&nostory=1&lang=zh-CN', 'end ' + size + ' ' + name, save);
    try {
      await dbg(page, () => SPICE.UI.debug.showSelect());
      await page.waitForSelector('[data-testid=open-end-card]', { timeout: 5000 });
      await domClick(page, '[data-testid=open-end-card]');
      if (!check(await waitFor(page, () => !!document.querySelector('[data-testid=end-card] .end-card')), size + ' end card (' + name + '): 通关小结 opens it')) continue;
      await sleep(200);
      const n = await dbg(page, () => { const ps = document.querySelectorAll('[data-testid=end-card] .end-card p'); ps.forEach((p, i) => p.setAttribute('data-lastrow', String(i + 1))); return ps.length; });
      check(n >= 2, size + ' end card (' + name + '): its lines are there', n);
      for (let i = 1; i <= n; i++) await lastRow(page, 'end card (' + name + ') line ' + i, '', size, '[data-testid=end-card] p[data-lastrow="' + i + '"]');
    } catch (e) {
      check(false, 'end card ' + size + ' ' + name + ' threw', String(e && e.stack || e));
    } finally {
      problems.forEach(p => check(false, p));
      await ctx.close();
    }
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    const probe = await open(browser, 1440, 900, false, 'fast=1&nostory=1&lang=zh-CN', 'probe');
    const ids = await dbg(probe.page, () => SPICE.LEVELS.map(l => ({ id: l.id, parent: l.parent || null })));
    await probe.ctx.close();
    for (const [w, h, touch] of SIZES) {
      await walk(browser, w, h, touch);
      await endCard(browser, w, h, touch, ids);
    }
  } finally { await browser.close(); }
  console.log('\n' + measured + ' texts measured in the reference fonts (' + REF_STACK + ')' + (skipped ? ', ' + skipped + ' SKIPPED (other fonts)' : ''));
  if (shortRows.length) {
    console.log('\nShort last rows (' + shortRows.length + '): reword the text, or list it in KNOWN_SHORT');
    shortRows.forEach(s => console.log('  ' + s.size + '  ' + (s.id || '-') + '  ' + s.kind + '  「' + s.last + '」'));
  }
  if (!measured && skipped) console.log('NOTE: nothing was checked: this machine does not have the reference fonts.');
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})();
