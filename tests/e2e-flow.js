#!/usr/bin/env node
// SPICE：静电纪元 — v1.1 f6 "flow" fixes (docs/NOTES-v11-f6-flow.md): one section per item.
//   node build.js && node tests/e2e-flow.js      (-v lists every check; --only=g1,g3 runs some sections)
//   G1   the fail card never blocks the board (844×390, 667×375, 390×844, 1440×900)
//   G10  Esc on the pass card = 再优化一次; one press closes one thing
//   G8   no HUD button over the pass card's title on a narrow phone (360×740, 320×568)
//   G9   the verdict (third star lit) is over about 1.7 s after the press
//   G3   a missed after-scene plays before the next level's own scene, once
//   G7   tutorial: steps done through the 网表, bubbles on target, the 任务 tab under the dock, no ring in a run
//   S    small things: part tooltip after a wire, no Ctrl+Enter on touch, the title footer's last line
// Standalone Playwright script like tests/e2e.js: exits non-zero when any check fails. Every section fails on the
// build before these fixes (ab2729b); SPICE_DIST=<path to that build's SPICE-MVP.html> shows it.
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const BASE = pathToFileURL(DIST).href;
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
const ONLY = ((process.argv.find(a => a.startsWith('--only=')) || '').slice(7) || '').split(',').filter(Boolean);
const want = id => !ONLY.length || ONLY.includes(id);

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
const T = id => '[data-testid="' + id + '"]';
const loadavg = () => { try { return fs.readFileSync('/proc/loadavg', 'utf8').split(' ')[0]; } catch (e) { return '?'; } };
async function shot(page, name) {
  const p = path.join(SHOTS, 'flow-' + name + '.png');
  await page.screenshot({ path: p });
  console.log('  shot ' + path.relative(ROOT, p));
}
const allProblems = [];
function watch(page, label) {
  const problems = [];
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error') problems.push(label + ' console.error: ' + t);
    else if (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t)) problems.push(label + ' ui warning: ' + t);
  });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  allProblems.push(problems);
  return problems;
}
const state = page => page.evaluate(() => SPICE.UI.debug.state());
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
// a page on the title screen. flags: the URL's query; touch: a phone (touch, no mouse)
async function open(browser, w, h, touch, flags, label) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch });
  const page = await ctx.newPage();
  watch(page, label || (w + 'x' + h));
  await page.goto(BASE + (flags ? '?' + flags : ''));
  await page.waitForSelector(T('start'));
  return { ctx, page };
}
const goto = async (page, id, opts) => { await page.evaluate(([id, o]) => SPICE.UI.debug.gotoLevel(id, o || undefined), [id, opts || null]); await sleep(350); };
const setSolution = (page, id) => page.evaluate(id => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === id).solution), id);
const failShown = page => page.evaluate(() => { const f = document.querySelector('[data-testid=fail-message]'); return !!f && !f.hidden; });

// ---------------------------------------------------------------------------------------------- G1
// Everything on the board that takes a press (switches, lamps, parts, every pin of them) and is inside the canvas:
// what the page gives at its centre. `blocked` lists those where it is not the canvas.
function boardProbe(page) {
  return page.evaluate(() => {
    const st = SPICE.UI.debug.state(), L = SPICE.LEVELS.find(l => l.id === st.level), ed = SPICE.UI.debug.editor();
    const host = document.querySelector('[data-testid=canvas]'), cr = host.getBoundingClientRect();
    const c = SPICE.UI.debug.getCircuit();
    const names = [];
    (L.inputs || []).forEach(n => names.push('input:' + n, 'pin:IN:' + n + '.P'));
    (L.outputs || []).forEach(n => names.push('output:' + n, 'pin:OUT:' + n + '.P'));
    (L.locked || []).concat(c.comps).forEach(k => names.push('comp:' + k.id));
    c.wires.forEach(w => [w.a, w.b].forEach(e => names.push('pin:' + e.comp + '.' + e.pin)));
    const blocked = [], seen = [];
    Array.from(new Set(names)).forEach(n => {
      const q = ed.getScreenRect(n);
      if (!q) return;
      const x = q.x + q.w / 2, y = q.y + q.h / 2;
      if (x < cr.left + 1 || x > cr.right - 1 || y < cr.top + 1 || y > cr.bottom - 1) return;   // out of the canvas
      seen.push(n);
      const e = document.elementFromPoint(x, y);
      if (!(e && (e === host || host.contains(e)))) blocked.push(n + ' under ' + (e ? (e.getAttribute('data-testid') || e.className || e.tagName) : 'nothing'));
    });
    const f = document.querySelector('[data-testid=fail-message]'), fb = f.getBoundingClientRect();
    const d = f.querySelector('.d'), t = f.querySelector('.t');
    return { blocked, n: seen.length, compact: f.classList.contains('compact'), fail: [fb.left, fb.top, fb.width, fb.height].map(Math.round), canvas: [cr.left, cr.top, cr.width, cr.height].map(Math.round),
      lines: Math.round(fb.height), cut: !!((d && d.scrollWidth > d.clientWidth + 1) || (t && t.scrollWidth > t.clientWidth + 1)), text: f.innerText };
  });
}
async function g1(browser) {
  section('G1: the fail card never blocks the board');
  for (const [w, h] of [[844, 390], [667, 375]]) {
    const tag = w + 'x' + h;
    const { ctx, page } = await open(browser, w, h, true, 'fast=1&unlockall=1&nostory=1', 'g1-' + tag);
    try {
      // the playtester's case first: add-2 with both HA carries tied to COUT
      const cases = [['add-2', 1]].concat(await page.evaluate(() => SPICE.LEVELS.filter(l => (l.wrong || []).length).map(l => [l.id, 0])));
      let worst = null, shown = 0, parts = 0;
      for (const [id, wi] of cases) {
        await goto(page, id);
        await page.evaluate(([id, wi]) => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === id).wrong[wi].circuit), [id, wi]);
        await sleep(60);
        await page.tap(T('run'));
        await waitFor(page, () => { const f = document.querySelector('[data-testid=fail-message]'); return !!f && !f.hidden; }, null, 3000);
        if (!(await failShown(page))) { check(false, tag + ' ' + id + ': the wrong circuit shows the fail card'); continue; }
        shown++;
        const p = await boardProbe(page);
        parts += p.n;
        if (p.blocked.length && !worst) worst = { id, wi, blocked: p.blocked, fail: p.fail };
        if (id === 'add-2' && wi === 1) {
          check(p.blocked.length === 0, tag + ' add-2 (both carries on COUT): no switch, lamp, part or pin lies under the fail card', p);
          check(p.compact && p.fail[3] <= 52, tag + ' add-2: the card is one line (at most 52 px tall; it was 95)', p.fail);
          check(/第 1 行没通过/.test(p.text), tag + ' add-2: and still says which row failed', p.text);
          await shot(page, 'g1-' + tag + '-add-2');
          // a tap on CIN (it was under the card) toggles it, and a tap on the board does not need × first
          const at = await page.evaluate(() => { const q = SPICE.UI.debug.editor().getScreenRect('input:CIN'); return [q.x + q.w / 2, q.y + q.h / 2]; });
          await page.touchscreen.tap(at[0], at[1]);
          await sleep(120);
          check((await state(page)).inputs.CIN === 1, tag + ' add-2: a tap on the switch CIN goes through (it toggles)', (await state(page)).inputs);
          check(await failShown(page), tag + ' add-2: toggling a switch does not close the message');
          // 展开 shows the whole text; a press on the board folds it again; × closes it
          const tg = await page.evaluate(() => { const b = document.querySelector('[data-testid=fail-toggle]'); return b && !b.hidden ? b.getAttribute('aria-expanded') : null; });
          check(tg === 'false', tag + ' add-2: the cut line offers 「展开」', tg);
          await page.tap(T('fail-toggle'));
          await sleep(80);
          let q = await boardProbe(page);
          check(!q.compact && !q.cut && /都接到了节点 COUT/.test(q.text), tag + ' add-2: 展开 shows the whole message', q);
          const free = await page.evaluate(() => { const b = SPICE.UI.debug.editor().getScreenRect('board'), f = document.querySelector('[data-testid=fail-message]').getBoundingClientRect(); return [b.x + b.w / 2, f.top + f.height / 2]; });
          await page.touchscreen.tap(free[0], free[1]);   // on the open card's text: the board is under it
          await sleep(120);
          q = await boardProbe(page);
          check(q.compact && await failShown(page), tag + ' add-2: a press on the board (through the card\'s text) folds it into the line again', q.fail);
          await page.tap(T('fail-close'));
          await sleep(60);
          check(!(await failShown(page)), tag + ' add-2: × closes it');
        }
      }
      check(shown === cases.length && !worst, tag + ': on all ' + cases.length + ' failed runs (' + (cases.length - 1) + ' levels) nothing that takes a press lies under the fail card (' + parts + ' places probed)', worst);
      // the refused run (broken 网表): the action is behind 展开
      await goto(page, 'gate-2');
      await page.tap('.tab-net');
      await page.tap(T('netlist-input'));
      await page.keyboard.type('X1 A B Y FOO');
      await page.tap('.tab-main');
      await page.tap(T('run'));
      await sleep(150);
      const r = await page.evaluate(() => { const f = document.querySelector('[data-testid=fail-message]'), a = f.querySelector('.act'), b = f.querySelector('[data-testid=fail-toggle]'); return { shown: !f.hidden, compact: f.classList.contains('compact'), act: !!a && a.getClientRects().length > 0, tg: !!b && !b.hidden, text: f.innerText }; });
      check(r.shown && r.compact && !r.act && r.tg && /网表有错/.test(r.text), tag + ': a refused run (broken 网表) is one line too, with 展开', r);
      await page.tap(T('fail-toggle'));
      await sleep(80);
      await page.tap('[data-testid=fail-message] .act');
      await sleep(120);
      check(!(await state(page)).netlistDirty && !(await failShown(page)), tag + ': 展开 → 「放弃网表改动」 works');
    } catch (e) { check(false, tag + ' G1 threw', String(e && e.stack || e)); }
    await ctx.close();
  }
  // upright phone and desktop: the whole text from the start, and still no touch is swallowed
  for (const [w, h, touch] of [[390, 844, 1], [1440, 900, 0]]) {
    const tag = w + 'x' + h;
    const { ctx, page } = await open(browser, w, h, touch, 'fast=1&unlockall=1&nostory=1', 'g1-' + tag);
    try {
      await goto(page, 'add-2');
      await page.evaluate(() => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'add-2').wrong[1].circuit));
      await sleep(60);
      if (touch) await page.tap(T('run')); else await page.click(T('run'));
      await sleep(250);
      let p = await boardProbe(page);
      check(!p.compact && !p.cut && /第 1 行没通过/.test(p.text) && /都接到了节点 COUT/.test(p.text), tag + ': the fail card shows its whole text (not the one-line strip)', p);
      await shot(page, 'g1-' + tag + '-add-2');
      // a press on the card's text reaches the board and folds the card
      const at = await page.evaluate(() => { const f = document.querySelector('[data-testid=fail-message] .t').getBoundingClientRect(); const e = document.elementFromPoint(f.left + 20, f.top + f.height / 2); return { x: f.left + 20, y: f.top + f.height / 2, canvas: !!(e && e.closest('[data-testid=canvas]')) }; });
      check(at.canvas, tag + ': the point under the card\'s text belongs to the board (touches pass through)', at);
      if (touch) await page.touchscreen.tap(at.x, at.y); else await page.mouse.click(at.x, at.y);
      await sleep(150);
      p = await boardProbe(page);
      check(p.compact && p.fail[3] <= 52 && await failShown(page), tag + ': the first press on the board folds the card into one line', p.fail);
      check(p.blocked.length === 0, tag + ': folded, nothing that takes a press lies under it', p.blocked);
      if (touch) await page.tap(T('fail-toggle')); else await page.click(T('fail-toggle'));
      await sleep(80);
      p = await boardProbe(page);
      check(!p.compact, tag + ': 展开 brings the whole text back');
      if (touch) await page.tap(T('fail-close')); else await page.click(T('fail-close'));
      check(!(await failShown(page)), tag + ': × closes it');
    } catch (e) { check(false, tag + ' G1 threw', String(e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------------------------------------- G10
async function g10(browser) {
  section('G10: Esc on the pass card closes it like 再优化一次 (keyboard only)');
  const { ctx, page } = await open(browser, 1440, 900, false, 'fast=1&unlockall=1&nostory=1', 'g10');
  const focus = () => page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? a.getAttribute('data-testid') || a.tagName : 'BODY'; });
  try {
    await goto(page, 'gate-2');
    await setSolution(page, 'gate-2');
    await page.keyboard.press('Control+Enter');
    check(await waitFor(page, () => SPICE.UI.debug.state().result), 'Ctrl+Enter passes gate-2: the result card is up');
    check(await focus() === 'next', 'the focus is on 下一关', await focus());
    await page.keyboard.press('Escape');
    await sleep(80);
    let st = await state(page);
    check(!st.result && st.screen === 'level' && st.level === 'gate-2', 'Esc closes the card and the level stays (as 再优化一次 does)', { result: st.result, level: st.level });
    check(await focus() === 'run', 'the focus is on 「运行测试」', await focus());
    check(!!st.save.done['gate-2'], 'the pass is saved all the same');
    // one press closes one thing: 设置 over the card
    await page.keyboard.press('Control+Enter');
    await waitFor(page, () => SPICE.UI.debug.state().result);
    await page.click(T('open-settings'));
    await waitFor(page, () => SPICE.UI.debug.state().settings);
    await page.keyboard.press('Escape');
    await sleep(60);
    st = await state(page);
    check(!st.settings && st.result, 'with 设置 open over the card, Esc closes 设置 and the card stays', { settings: st.settings, result: st.result });
    await page.keyboard.press('Escape');   // the second half of a double press, right after
    await sleep(60);
    check((await state(page)).result, 'a second Esc right after (a double press meant for 设置) still leaves the card');
    // a held key is one press
    await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, repeat: true })));
    check((await state(page)).result, 'a held Esc (key repeat) does not close the card');
    await sleep(450);
    await page.keyboard.press('Escape');
    await sleep(60);
    check(!(await state(page)).result, 'Esc after that closes the card');
    // 说明 says so
    await page.click(T('open-manual'));
    await sleep(150);
    const man = await page.evaluate(() => { const m = document.querySelector('.overlay.man'); return m ? m.innerText : ''; });
    check(/Esc/.test(man), '说明 is open', man.slice(0, 40));
    const tabs = await page.$$('.overlay.man [role=tab]');
    let found = false;
    for (const t of tabs) { await t.click(); await sleep(60); if (/Esc[^\n]*过关[^\n]*再优化一次/.test(await page.evaluate(() => document.querySelector('.overlay.man').innerText))) { found = true; break; } }
    check(found, '说明 says what Esc does on the 过关卡片');
    await page.keyboard.press('Escape');
    // the end card keeps its own Esc
    await page.evaluate(() => { SPICE.UI.debug.showSelect(); });
    await sleep(100);
  } catch (e) { check(false, 'G10 threw', String(e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------------------------------------- G8
async function g8(browser) {
  section('G8: no HUD button lies over the pass card\'s title on a narrow phone');
  for (const [w, h, ids] of [[360, 740, ['gate-4', 'add-3']], [320, 568, ['gate-4', 'mos-1']], [380, 700, ['gate-4']]]) {
    const tag = w + 'x' + h;
    const { ctx, page } = await open(browser, w, h, true, 'fast=1&unlockall=1&nostory=1', 'g8-' + tag);
    try {
      for (const id of ids) {
        await goto(page, id);
        await setSolution(page, id);
        await page.tap(T('run'));
        await waitFor(page, () => SPICE.UI.debug.state().result);
        await sleep(450);
        const m = await page.evaluate(() => {
          const R = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
          const k = document.querySelector('[data-testid=result-pass] .res-top .k'), card = document.querySelector('[data-testid=result-pass] .res-card');
          const hud = Array.from(document.querySelectorAll('.hud .icon-btn')).filter(b => getComputedStyle(b).visibility !== 'hidden' && b.getClientRects().length).map(R);
          const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
          // the title's text itself (the element is as wide as the card)
          const rg = document.createRange(); rg.selectNodeContents(k);
          const tr = Array.from(rg.getClientRects()).map(b => ({ x: b.left, y: b.top, w: b.width, h: b.height }));
          return { title: k.textContent, overTitle: hud.filter(b => tr.some(t => hit(b, t))).length, overCard: hud.filter(b => hit(b, R(card))).length, hud: hud.length, card: R(card),
            top: (() => { const e = document.elementFromPoint(tr[0].x + tr[0].w - 3, tr[0].y + tr[0].h / 2); return e ? (e.closest('.hud') ? 'hud' : e.closest('.res-card') ? 'card' : 'other') : 'none'; })() };
        });
        check(m.overTitle === 0 && m.top === 'card', tag + ' ' + id + ': no HUD button over the level name 「' + m.title + '」', m);
        check(m.overCard === 0, tag + ' ' + id + ': no HUD button over the card at all', m);
        if (id === ids[0]) await shot(page, 'g8-' + tag + '-' + id);
        await page.tap(T('retry'));
        await sleep(80);
        const back = await page.evaluate(() => Array.from(document.querySelectorAll('.hud .icon-btn')).filter(b => getComputedStyle(b).visibility !== 'hidden').length);
        check(back === 3, tag + ' ' + id + ': the three HUD buttons are back when the card closes', back);
      }
    } catch (e) { check(false, tag + ' G8 threw', String(e && e.stack || e)); }
    await ctx.close();
  }
  // a wide window: the card is clear of the HUD, which stays
  const { ctx, page } = await open(browser, 1440, 900, false, 'fast=1&unlockall=1&nostory=1', 'g8-desktop');
  try {
    await goto(page, 'gate-4'); await setSolution(page, 'gate-4');
    await page.click(T('run'));
    await waitFor(page, () => SPICE.UI.debug.state().result);
    await sleep(200);
    const n = await page.evaluate(() => Array.from(document.querySelectorAll('.hud .icon-btn')).filter(b => getComputedStyle(b).visibility !== 'hidden').length);
    check(n === 3, '1440x900: the HUD stays while the card is open (the card does not reach it)', n);
  } catch (e) { check(false, 'G8 desktop threw', String(e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------------------------------------- G9
// from the press on 「运行测试」 until every star's animation is over (best of 3 on a busy machine)
async function litTime(page, id, touch) {
  await page.evaluate(() => SPICE.UI.debug.closeOverlays());
  await goto(page, id);
  await setSolution(page, id);
  await sleep(250);
  await page.evaluate(() => {
    const T = window.__lit = { t0: 0, card: 0, lit: 0, rows: 0, order: [] };
    document.querySelector('[data-testid=run]').addEventListener('pointerdown', () => { T.t0 = performance.now(); }, { once: true, capture: true });
    let last = '';
    const tick = () => {
      const chip = document.querySelector('.run-chip'), txt = chip && !chip.hidden ? chip.textContent : '';
      if (/^测试 \d+/.test(txt) && txt !== last) { last = txt; T.rows++; }
      const c = document.querySelector('[data-testid=result-pass]');
      if (c) {
        if (!T.card) {
          T.card = performance.now();
          T.order = Array.from(c.querySelectorAll('.res-stars svg')).map(s => { const a = s.getAnimations()[0]; if (!a) return null; const tm = a.effect.getComputedTiming(); return Math.round((a.startTime == null ? 0 : a.startTime) + tm.delay); });
        }
        const an = c.getAnimations({ subtree: true }).filter(a => !(a.effect && a.effect.getTiming().iterations === Infinity));
        const stars = Array.from(c.querySelectorAll('.res-stars svg'));
        const done = stars.length === 3 && stars.every(s => { const cs = getComputedStyle(s); return s.classList.contains('lit') ? Math.abs(+cs.opacity - 1) < 0.002 : true; });
        if (an.every(a => a.playState === 'finished' || a.playState === 'idle') && done) { T.lit = performance.now(); return; }
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  if (touch) await page.tap(T('run')); else await page.click(T('run'));
  await waitFor(page, () => window.__lit.lit > 0, null, 6000);
  return page.evaluate(() => { const T = window.__lit; return { card: Math.round(T.card - T.t0), lit: Math.round(T.lit - T.t0), rows: T.rows, order: T.order }; });
}
async function g9(browser) {
  section('G9: the fully lit result card comes about 1.7 s after the press (no ?fast)');
  const LIMIT = 1750;   // the build before f6: 1.80–1.89 s
  for (const [w, h, touch] of [[1440, 900, 0], [390, 844, 1]]) {
    const { ctx, page } = await open(browser, w, h, touch, 'unlockall=1&nostory=1', 'g9-' + w);
    try {
      for (const id of ['add-3', 'gate-7', 'gate-2']) {
        let best = null;
        for (let k = 0; k < 3; k++) {
          const r = await litTime(page, id, touch);
          console.log('  ' + w + 'x' + h + ' ' + id + ': card at ' + r.card + ' ms, last star lit at ' + r.lit + ' ms, ' + r.rows + ' rows seen (load ' + loadavg() + ')');
          if (!best || r.lit < best.lit) best = r;
          if (r.lit <= LIMIT) break;
        }
        check(best.lit > 0 && best.lit <= LIMIT, w + 'x' + h + ' ' + id + ': the last star is lit within 1.75 s of the press', best);
        check(best.card >= 1150, w + 'x' + h + ' ' + id + ': the rows are not rushed (the card comes 1.2 s after the press or later)', best.card);
        check(best.rows >= (id === 'add-3' ? 10 : id === 'gate-7' ? 6 : 4), w + 'x' + h + ' ' + id + ': the rows still step one by one on screen', best.rows);
        check(best.order.length === 3 && best.order.every(v => v != null) && best.order[0] < best.order[1] && best.order[1] < best.order[2], w + 'x' + h + ' ' + id + ': the stars light in order', best.order);
      }
    } catch (e) { check(false, 'G9 threw', String(e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------------------------------------- G3
// read a dialogue to its end; returns the lines shown
async function readDialogue(page) {
  const lines = [];
  for (let i = 0; i < 80; i++) {
    const cur = await page.evaluate(() => { const d = SPICE.UI.debug.state().dialogue; const el = document.querySelector('[data-testid=dialogue] .dlg-live'); return d ? { i: d.index, text: el ? el.textContent : '' } : null; });
    if (!cur) break;
    if (!lines.length || lines[lines.length - 1] !== cur.text) lines.push(cur.text);
    await page.click(T('dialogue-next'));
    await sleep(40);
  }
  return lines;
}
async function g3(browser) {
  section('G3: an after-scene missed through 再优化一次 plays before the next level\'s own scene');
  const { ctx, page } = await open(browser, 1440, 900, false, 'fast=1', 'g3');
  try {
    const story = await page.evaluate(() => { const L = id => SPICE.LEVELS.find(l => l.id === id); const tx = a => (a || []).map(x => typeof x === 'string' ? x : x.text); return { after1: tx(L('mos-1').dialogueAfter), before2: tx(L('mos-2').dialogueBefore), before1: tx(L('mos-1').dialogueBefore) }; });
    check(story.after1.length > 0 && story.before2.length > 0, 'mos-1 has an after-scene and mos-2 a before-scene');
    await page.click(T('start'));
    await waitFor(page, () => !!SPICE.UI.debug.state().dialogue);
    await readDialogue(page);
    let st = await state(page);
    check(st.level === 'mos-1' && st.save.seen['lvl:mos-1:before'], 'fresh save: the opening scenes are read, mos-1 is open');
    await page.evaluate(() => SPICE.UI.debug.closeOverlays());   // the tutorial
    await setSolution(page, 'mos-1');
    await page.click(T('run'));
    await waitFor(page, () => SPICE.UI.debug.state().result);
    await page.click(T('retry'));
    await sleep(80);
    st = await state(page);
    check(!st.result && !st.dialogue && !st.save.seen['lvl:mos-1:after'], 'mos-1 passed, then 再优化一次: its after-scene has not played');
    await page.click(T('back'));
    await page.waitForSelector(T('level-select'));
    // 剧情回顾 does not list it yet
    await page.click(T('open-story-log'));
    await sleep(120);
    check(!(await page.$(T('story-scene-lvl:mos-1:after'))), '剧情回顾 does not list the scene before it was seen');
    await page.keyboard.press('Escape');
    await page.click(T('level-mos-2'));
    check(await waitFor(page, () => !!SPICE.UI.debug.state().dialogue), 'opening mos-2 from the level list starts a dialogue');
    const lines = await readDialogue(page);
    const iA = lines.indexOf(story.after1[0]), iAend = lines.indexOf(story.after1[story.after1.length - 1]), iB = lines.indexOf(story.before2[0]);
    check(iA === 0, 'it starts with the first line of mos-1\'s after-scene', { first: lines[0], want: story.after1[0] });
    check(iAend >= 0 && iB > iAend, 'mos-2\'s own before-scene follows after the whole after-scene', { iA, iAend, iB, n: lines.length });
    st = await state(page);
    check(st.level === 'mos-2' && st.save.seen['lvl:mos-1:after'] === true && st.save.seen['lvl:mos-2:before'] === true, 'both scenes are marked as seen, and mos-2 is open', st.level);
    // not twice
    await page.evaluate(() => SPICE.UI.debug.closeOverlays());
    await page.click(T('back'));
    await page.waitForSelector(T('level-select'));
    await page.click(T('level-mos-2'));
    await sleep(300);
    check(!(await state(page)).dialogue, 'opening mos-2 again plays nothing: the scene is not shown twice');
    await page.evaluate(() => SPICE.UI.debug.closeOverlays());
    await page.click(T('back'));
    await page.waitForSelector(T('level-select'));
    await page.click(T('open-story-log'));
    await sleep(120);
    const n = await page.evaluate(() => document.querySelectorAll('[data-testid="story-scene-lvl:mos-1:after"]').length);
    check(n === 1, '剧情回顾 lists mos-1\'s after-scene, once', n);
    await page.keyboard.press('Escape');
    // a reload in the middle of the scene: it is not lost either
    await page.click(T('level-mos-2'));
    await sleep(200);
    await page.evaluate(() => SPICE.UI.debug.closeOverlays());
    await setSolution(page, 'mos-2');
    await page.click(T('run'));
    await waitFor(page, () => SPICE.UI.debug.state().result);
    await page.click(T('next'));
    await waitFor(page, () => !!SPICE.UI.debug.state().dialogue);
    await page.click(T('dialogue-next'));   // somewhere inside mos-2's after-scene
    await page.reload();
    await page.waitForSelector(T('start'));
    st = await state(page);
    check(!!st.save.done['mos-2'] && !st.save.seen['lvl:mos-2:after'], 'reloaded in the middle of mos-2\'s after-scene: passed, scene not seen');
    await page.evaluate(() => SPICE.UI.debug.showSelect());
    await page.waitForSelector(T('level-select'));
    await page.click(T('level-mos-3'));
    await waitFor(page, () => !!SPICE.UI.debug.state().dialogue);
    const after2 = await page.evaluate(() => { const a = SPICE.LEVELS.find(l => l.id === 'mos-2').dialogueAfter; return (a || []).map(x => typeof x === 'string' ? x : x.text); });
    const l3 = await readDialogue(page);
    check(l3[0] === after2[0], 'opening mos-3 from the level list plays mos-2\'s after-scene first', { first: l3[0], want: after2[0] });
    // a level whose previous level is not passed (?unlockall would allow it): nothing extra. Here: mos-1 again
    await page.evaluate(() => SPICE.UI.debug.closeOverlays());
    await page.click(T('back'));
    await page.waitForSelector(T('level-select'));
    await page.click(T('level-mos-1'));
    await sleep(300);
    check(!(await state(page)).dialogue, 'opening mos-1 again (every scene around it seen) plays nothing');
  } catch (e) { check(false, 'G3 threw', String(e && e.stack || e)); }
  await ctx.close();
}

// ---------------------------------------------------------------------------------------------- G7
const tut = page => page.evaluate(() => {
  const t = SPICE.UI.debug.state().tutorial; if (!t) return null;
  const R = e => { if (!e || e.hidden) return null; const q = e.getBoundingClientRect(); return q.width ? { x: q.left, y: q.top, w: q.width, h: q.height } : null; };
  const ar = document.querySelector('.tut-arrow'), tr = SPICE.UI.debug.targetRect(t.target);
  return { i: t.index, until: t.until, target: t.target, bubble: R(document.querySelector('.tut-bubble')), arrow: ar && !ar.classList.contains('hidden') ? R(ar) : null, tr: tr || null };
});
// go to tutorial step `want` of a level, doing every step on the way the short way
async function tutTo(page, want, touch) {
  for (let k = 0; k < 20; k++) {
    await sleep(160);
    const s = await tut(page);
    if (!s || s.i >= want) return s;
    const u = s.until;
    if (u.indexOf('placed:') === 0) { const sel = T('palette-' + u.slice(7)); if (touch) await page.tap(sel); else await page.click(sel); }
    else if (u.indexOf('wire:') === 0) {
      await page.evaluate(u => { const spec = u.slice(5), d = spec.indexOf('-', spec.indexOf('.')); const P = k => { const i = k.lastIndexOf('.'); return { comp: k.slice(0, i), pin: k.slice(i + 1) }; }; const c = SPICE.UI.debug.getCircuit(); c.wires.push({ a: P(spec.slice(0, d)), b: P(spec.slice(d + 1)) }); SPICE.UI.debug.setCircuit(c); }, u);
    } else if (touch) await page.tap(T('tutorial-next')); else await page.click(T('tutorial-next'));
  }
  return tut(page);
}
async function g7(browser) {
  section('G7a: tutorial steps done through the 网表 are passed at once (add-1, keyboard, no ?fast)');
  {
    const { ctx, page } = await open(browser, 1440, 900, false, 'unlockall=1&nostory=1', 'g7a');
    try {
      await goto(page, 'add-1', { tutorial: true });
      await tutTo(page, 2);
      await page.focus(T('palette-XOR'));
      await page.keyboard.press('Enter');
      await waitFor(page, () => (SPICE.UI.debug.state().tutorial || {}).index === 3, null, 3000);
      check((await tut(page)).i === 3, 'an XOR placed by keyboard: the tutorial is on step 4 (wire A)', await tut(page));
      await page.focus(T('netlist-input'));
      await page.keyboard.press('Control+A');
      await page.keyboard.type('X1 A B S XOR', { delay: 15 });
      await waitFor(page, () => !SPICE.UI.debug.state().netlistDirty, null, 3000);
      const wires = (await page.evaluate(() => SPICE.UI.debug.getCircuit().wires)).length;
      await sleep(750);   // one step's pause (0.45 s) and some air; one by one the three steps took 1.35 s
      let s = await tut(page);
      check(wires === 3 && s && s.i === 6 && s.until === 'placed:AND', 'the line 「X1 A B S XOR」 does steps 4, 5 and 6: 0.75 s after the 网表 is in sync the tutorial asks for the AND (step 7)', { wires, step: s && s.i + 1, until: s && s.until, load: loadavg() });
      await page.keyboard.type('\nX2 A B C AND', { delay: 15 });
      await waitFor(page, () => !SPICE.UI.debug.state().netlistDirty, null, 3000);
      await sleep(750);
      s = await tut(page);
      check(s && s.i === 10 && s.until === 'ran', 'the line 「X2 A B C AND」 does steps 7 to 10: the tutorial is on 「运行测试」', { step: s && s.i + 1, until: s && s.until });
      // undoing a step in the 网表 steps back
      await page.keyboard.press('Control+A');
      await page.keyboard.type('X1 A B S XOR', { delay: 15 });
      await waitFor(page, () => !SPICE.UI.debug.state().netlistDirty, null, 3000);
      await sleep(300);
      s = await tut(page);
      check(s && s.i === 6, 'deleting the AND line in the 网表 steps the tutorial back to 「放一个 AND」', s && s.i);
    } catch (e) { check(false, 'G7a threw', String(e && e.stack || e)); }
    await ctx.close();
  }

  section('G7b: desktop bubbles sit by their target and the arrow points at it (1440×900)');
  {
    const { ctx, page } = await open(browser, 1440, 900, false, 'fast=1&unlockall=1&nostory=1', 'g7b');
    const within = (a, r, pad) => a && r && a.x + a.w / 2 >= r.x - pad && a.x + a.w / 2 <= r.x + r.w + pad;
    try {
      await goto(page, 'mos-1', { tutorial: true });
      // step 1 is a press on the switch
      const s0 = await tut(page);
      await page.mouse.click(s0.tr.x + s0.tr.w / 2, s0.tr.y + s0.tr.h / 2);
      let s = await tutTo(page, 6);
      await sleep(300);
      s = await tut(page);
      check(s && s.i === 6 && s.target === 'run', 'mos-1 is on step 7 (「运行测试」)', s && s.i);
      check(s.arrow && within(s.arrow, s.tr, 0) && s.bubble.y + s.bubble.h <= s.tr.y, 'mos-1 step 7: the bubble is above 「运行测试」 and its arrow points into the button (it pointed at 提示)', s);
      const hint = await page.evaluate(() => { const b = document.querySelector('[data-testid=hint]').getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; });
      check(s.arrow && !within(s.arrow, hint, 0), 'mos-1 step 7: the arrow is not over 提示', { arrow: s.arrow, hint });
      await shot(page, 'g7b-mos-1-step7');
      await goto(page, 'mos-2', { tutorial: true });
      s = await tut(page);
      check(s && s.target === 'palette:NMOS' && s.bubble.y - (s.tr.y + s.tr.h) <= 60 && s.bubble.y >= s.tr.y + s.tr.h, 'mos-2 step 1: the bubble is right under the NMOS button (at most 60 px; it was 187 px)', s && { gap: s.bubble.y - (s.tr.y + s.tr.h), s });
      check(s.arrow && within(s.arrow, s.tr, 0), 'mos-2 step 1: the arrow points into the button', s);
      await shot(page, 'g7b-mos-2-step1');
      await goto(page, 'mos-4', { tutorial: true });
      s = await tutTo(page, 2);
      await sleep(300);
      s = await tut(page);
      const part = await page.evaluate(() => { const q = SPICE.UI.debug.editor().getScreenRect('comp:M1'); return { x: q.x, y: q.y, w: q.w, h: q.h }; });
      const gapX = Math.max(part.x - (s.bubble.x + s.bubble.w), s.bubble.x - (part.x + part.w)), gapY = Math.max(part.y - (s.bubble.y + s.bubble.h), s.bubble.y - (part.y + part.h));
      check(s && s.i === 2 && s.target === 'comp:M1' && Math.max(gapX, gapY) >= 24, 'mos-4 step 3: the bubble keeps 24 px or more from the PMOS (its pins stick out of its box; it was 16 px)', { gapX, gapY, bubble: s.bubble, part });
      await shot(page, 'g7b-mos-4-step3');
      // every tutorial at 1440×900: an arrow that is shown points into its target
      const ids = await page.evaluate(() => SPICE.LEVELS.filter(l => (l.tutorial || []).length).map(l => l.id));
      const bad = [];
      let shownArrows = 0, steps = 0;
      for (const id of ids) {
        await goto(page, id, { tutorial: true });
        for (let k = 0; k < 16; k++) {
          await sleep(120);
          const q = await tut(page);
          if (!q) break;
          steps++;
          if (q.arrow && q.tr) {
            shownArrows++;
            const cx = q.arrow.x + q.arrow.w / 2, cy = q.arrow.y + q.arrow.h / 2, P = 8;
            const okX = cx >= q.tr.x - P && cx <= q.tr.x + q.tr.w + P, okY = cy >= q.tr.y - P && cy <= q.tr.y + q.tr.h + P;
            const dock = await page.evaluate(() => document.querySelector('.tut-bubble').classList.contains('dock'));
            if (!okX && !okY && !dock) bad.push(id + ' step ' + (q.i + 1) + ' (' + q.target + ')');
          }
          if (q.until === 'ran') break;
          if (q.until === 'toggled') await page.mouse.click(q.tr.x + q.tr.w / 2, q.tr.y + q.tr.h / 2);
          else if (q.until.indexOf('placed:') === 0) await page.click(T('palette-' + q.until.slice(7)));
          else await page.click(T('tutorial-next'));   // 下一步, or 跳过这一步 on a wiring step
        }
      }
      check(steps >= 30 && shownArrows >= 20 && bad.length === 0, 'all ' + ids.length + ' tutorials (' + steps + ' steps, ' + shownArrows + ' arrows): every arrow lines up with its target', bad);
    } catch (e) { check(false, 'G7b threw', String(e && e.stack || e)); }
    await ctx.close();
  }

  section('G7c: phone 390×844: the 星级 rows of the 任务 tab can be scrolled clear of the tutorial bubble');
  {
    const { ctx, page } = await open(browser, 390, 844, true, 'fast=1&unlockall=1&nostory=1', 'g7c');
    const probe = () => page.evaluate(() => {
      const box = document.querySelector('.p-info .scroll'), bub = document.querySelector('.tut-bubble').getBoundingClientRect();
      box.scrollTop = box.scrollHeight;
      const rows = Array.from(box.lastElementChild.querySelectorAll('.stars-goal .row'));
      const last = (rows.length ? rows[rows.length - 1] : box.lastElementChild).getBoundingClientRect();
      const sec = box.lastElementChild.getBoundingClientRect();
      const e = document.elementFromPoint(last.left + 30, last.bottom - 4);
      return { bubbleTop: Math.round(bub.top), bubbleBottom: Math.round(bub.bottom), lastBottom: Math.round(last.bottom), secTop: Math.round(sec.top), rows: rows.length, top: e ? (e.closest('.tut-bubble') ? 'bubble' : e.closest('.p-info') ? 'panel' : 'other') : 'none', box: [Math.round(box.getBoundingClientRect().top), Math.round(box.getBoundingClientRect().bottom)] };
    });
    try {
      await goto(page, 'mos-1', { tutorial: true });
      const s0 = await tut(page);
      await page.touchscreen.tap(s0.tr.x + s0.tr.w / 2, s0.tr.y + s0.tr.h / 2);
      await tutTo(page, 3, true);
      const s3 = await tut(page);
      await page.touchscreen.tap(s3.tr.x + s3.tr.w / 2, s3.tr.y + s3.tr.h / 2);
      await tutTo(page, 5, true);
      await sleep(400);
      let s = await tut(page);
      check(s && s.i === 5 && s.target === 'truth' && await page.evaluate(() => document.querySelector('.lv').getAttribute('data-tab')) === 'info', 'mos-1 step 6 (真值表) is on the 任务 tab', s && s.i);
      let p = await probe();
      await sleep(200);
      p = await probe();
      check(p.top === 'panel' && (p.lastBottom <= p.bubbleTop || p.secTop >= p.bubbleBottom), 'mos-1 step 6: scrolled to its end, the last 星级 row is clear of the bubble', p);
      await shot(page, 'g7c-mos-1-step6');
      // step 7 (「运行测试」, on the 电路 tab): the player looks at the 任务 tab; the bubble waits at the bottom
      await tutTo(page, 6, true);
      await page.tap('.tab-info');
      await sleep(400);
      p = await probe();
      await sleep(200);
      p = await probe();
      check(p.top === 'panel' && (p.lastBottom <= p.bubbleTop || p.secTop >= p.bubbleBottom), 'mos-1 step 7 seen from the 任务 tab: the last 星级 row can be scrolled clear of the bubble', p);
      await shot(page, 'g7c-mos-1-step7-task-tab');
      await goto(page, 'mos-2', { tutorial: true });
      await page.tap('.tab-info');
      await sleep(400);
      p = await probe();
      await sleep(200);
      p = await probe();
      check(p.top === 'panel' && (p.lastBottom <= p.bubbleTop || p.secTop >= p.bubbleBottom), 'mos-2 step 1 seen from the 任务 tab: the same', p);
      // without a tutorial the panel has no extra room
      await page.evaluate(() => SPICE.UI.debug.closeOverlays());
      await sleep(200);
      const pad = await page.evaluate(() => getComputedStyle(document.querySelector('.p-info .scroll')).paddingBottom);
      check(pad === '14px', 'with the tutorial closed the panel has its usual padding again', pad);
    } catch (e) { check(false, 'G7c threw', String(e && e.stack || e)); }
    await ctx.close();
  }

  section('G7d: a run on a long 真值表 does not scroll the 任务 panel; no tutorial ring during a run');
  for (const [w, h] of [[1440, 900], [1280, 720]]) {
    const tag = w + 'x' + h;
    const { ctx, page } = await open(browser, w, h, false, 'unlockall=1&nostory=1', 'g7d-' + tag);
    try {
      for (const id of ['add-3', 'gate-7']) {
        await goto(page, id);
        await setSolution(page, id);
        await sleep(200);
        // fits: the table's last row is in view before the run (then nothing has to scroll at all)
        const fits = await page.evaluate(() => { const b = document.querySelector('.p-info .scroll'), rows = b.querySelectorAll('.tt tbody tr'), a = rows[rows.length - 1].getBoundingClientRect(), c = b.getBoundingClientRect(); return a.bottom <= c.bottom + 1; });
        await page.evaluate(() => {
          const box = document.querySelector('.p-info .scroll'), W = window.__scr = { max: 0, rowsSeen: 0, rowsOut: 0, ownScroll: 0, done: false };
          const tick = () => {
            W.max = Math.max(W.max, box.scrollTop);
            const wrap = box.querySelector('.tt-wrap'), cur = box.querySelector('.tt tbody tr.run, .tt tbody tr.running') || Array.from(box.querySelectorAll('.tt tbody tr')).find(tr => /▸/.test(tr.textContent));
            if (wrap) W.ownScroll = Math.max(W.ownScroll, wrap.scrollTop);
            if (cur) { W.rowsSeen++; const a = cur.getBoundingClientRect(), b = box.getBoundingClientRect(), c = wrap.getBoundingClientRect(); if (a.bottom > Math.min(b.bottom, c.bottom) + 1 || a.top < Math.max(b.top, c.top) - 1) W.rowsOut++; }
            if (!W.done) requestAnimationFrame(tick);
          };
          requestAnimationFrame(tick);
        });
        await page.click(T('run'));
        await waitFor(page, () => SPICE.UI.debug.state().result, null, 5000);
        const r = await page.evaluate(() => { const W = window.__scr; W.done = true; const wrap = document.querySelector('.p-info .tt-wrap'); return Object.assign({ after: document.querySelector('.p-info .scroll').scrollTop, cls: wrap.className, mh: wrap.style.maxHeight }, W); });
        check(r.max === 0 && r.after === 0, tag + ' ' + id + ': the 任务 panel stays where it was during the run (scrollTop 0)' + (fits ? ' [the table fits here anyway]' : ''), r);
        check(r.rowsSeen > 0 && r.rowsOut === 0, tag + ' ' + id + ': every row that is being tested is in view', r);
        check(!/tt-run/.test(r.cls) && !r.mh, tag + ' ' + id + ': after the run the table is as long as before', r);
        if (!fits) check(r.ownScroll > 0, tag + ' ' + id + ': the table scrolled inside itself', r.ownScroll);
        await page.evaluate(() => SPICE.UI.debug.closeOverlays());
      }
      // a failing row out of view is still brought into view when the run stops there
      await goto(page, 'add-3');
      await page.evaluate(() => { const L = SPICE.LEVELS.find(l => l.id === 'add-3'); const w = (L.wrong || []).map(x => x.circuit); window.__w = w; });
      const lateFail = await page.evaluate(() => { const L = SPICE.LEVELS.find(l => l.id === 'add-3'); let best = null; (L.wrong || []).forEach((x, i) => { const r = SPICE.runLevel(L, x.circuit); if (r.firstFail >= 0 && (!best || r.firstFail > best.row)) best = { i, row: r.firstFail }; }); return best; });
      if (lateFail && lateFail.row >= 6) {
        await page.evaluate(i => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'add-3').wrong[i].circuit), lateFail.i);
        await sleep(150);
        await page.click(T('run'));
        await waitFor(page, () => { const f = document.querySelector('[data-testid=fail-message]'); return !!f && !f.hidden; }, null, 5000);
        await sleep(120);
        const v = await page.evaluate(row => { const box = document.querySelector('.p-info .scroll'), tr = box.querySelectorAll('.tt tbody tr')[row]; const a = tr.getBoundingClientRect(), b = box.getBoundingClientRect(); return { in: a.top >= b.top - 1 && a.bottom <= b.bottom + 1, cls: box.querySelector('.tt-wrap').className }; }, lateFail.row);
        check(v.in && !/tt-run/.test(v.cls), tag + ' add-3: a run that fails on row ' + (lateFail.row + 1) + ' ends with that row in view', v);
      }
    } catch (e) { check(false, tag + ' G7d threw', String(e && e.stack || e)); }
    await ctx.close();
  }
  {
    const { ctx, page } = await open(browser, 1440, 900, false, 'unlockall=1&nostory=1', 'g7d-ring');
    try {
      await goto(page, 'gate-7', { tutorial: true });
      await sleep(300);
      // a step whose target is on the board
      let s = null;
      for (let k = 0; k < 8; k++) { s = await tut(page); if (!s || /^(input|output|pin|comp):/.test(s.target || '')) break; await page.click(T('tutorial-next')); await sleep(200); }
      check(s && /^(input|output|pin|comp):/.test(s.target || ''), 'gate-7 tutorial: a step that rings something on the board', s && s.target);
      const hl0 = await page.evaluate(() => SPICE.UI.debug.editor().highlight || null);
      check(hl0 === s.target, 'the editor rings that target before the run', hl0);
      await setSolution(page, 'gate-7');
      await sleep(600);
      s = await tut(page);
      const boardStep = s && /^(input|output|pin|comp):/.test(s.target || '');
      const hlBefore = await page.evaluate(() => SPICE.UI.debug.editor().highlight || null);
      await page.evaluate(() => { window.__hl = []; const t = () => { const st = SPICE.UI.debug.state(); if (st.running) window.__hl.push(SPICE.UI.debug.editor().highlight || null); if (!st.result) requestAnimationFrame(t); }; requestAnimationFrame(t); });
      await page.click(T('run'));
      await sleep(500);
      const mid = await page.evaluate(() => ({ running: SPICE.UI.debug.state().running, hl: SPICE.UI.debug.editor().highlight || null, layer: getComputedStyle(document.querySelector('.tut-layer')).visibility }));
      check(boardStep && hlBefore && mid.running && mid.hl === null && mid.layer === 'hidden', 'during the run neither the bubble nor the ring on the board is shown', { boardStep, hlBefore, mid });
      await shot(page, 'g7d-gate-7-run');
    } catch (e) { check(false, 'G7d ring threw', String(e && e.stack || e)); }
    await ctx.close();
  }
}

// ---------------------------------------------------------------------------------------------- small
async function small(browser) {
  section('S-a: the part tooltip does not come up when a wire ends on a part');
  {
    const { ctx, page } = await open(browser, 1440, 900, false, 'fast=1&unlockall=1&nostory=1', 'small-tip');
    const tip = () => page.evaluate(() => { const e = document.querySelector('[data-testid=part-tip]'); return !!e && !e.hidden; });
    try {
      await goto(page, 'add-3');
      await page.evaluate(() => SPICE.UI.debug.setCircuit({ comps: [{ id: 'X1', type: 'FA', x: 480, y: 300 }], wires: [] }));
      await sleep(200);
      const at = await page.evaluate(() => { const ed = SPICE.UI.debug.editor(), c = n => { const q = ed.getScreenRect(n); return [q.x + q.w / 2, q.y + q.h / 2]; }; const L = SPICE.LEVELS.find(l => l.id === 'add-3'); return { a: c('pin:IN:' + L.inputs[0] + '.P'), b: c('pin:X1.A'), part: c('comp:X1'), board: c('board') }; });
      await page.mouse.move(at.a[0], at.a[1]);
      await page.mouse.down();
      await page.mouse.move((at.a[0] + at.b[0]) / 2, (at.a[1] + at.b[1]) / 2, { steps: 4 });
      await page.mouse.move(at.b[0], at.b[1], { steps: 6 });
      await page.mouse.up();
      await sleep(700);
      check((await page.evaluate(() => SPICE.UI.debug.getCircuit().wires)).length === 1, 'a wire dragged from the switch to the FA\'s pin A is made');
      check(!(await tip()), '0.7 s after the release, with the mouse still on the FA, no part tooltip is up');
      await shot(page, 'small-tip-after-wire');
      // the tooltip still works: leave the part, come back
      await page.mouse.move(at.board[0], at.board[1] + 200, { steps: 3 });
      await sleep(100);
      await page.mouse.move(at.part[0], at.part[1], { steps: 4 });
      await sleep(600);
      check(await tip() && /NAND 当量 \d+ · 延迟 \d+ 级/.test(await page.textContent(T('part-tip'))), 'moving off the part and back shows the tooltip (NAND 当量 · 延迟) as before');
      // a part put down after a drag still gets its tooltip back (tests/e2e-hints-ui.js checks that too)
      await page.mouse.down();
      await page.mouse.move(at.part[0] + 60, at.part[1] + 40, { steps: 5 });
      await page.mouse.up();
      await sleep(700);
      check(await tip(), 'after dragging the part itself and letting go, the tooltip comes back as before');
      await page.mouse.move(at.board[0], at.board[1] + 200, { steps: 3 });
      await sleep(80);
      // the 零件栏 tooltip is as before
      await page.hover(T('palette-NAND'));
      await sleep(500);
      check(await tip(), 'hovering NAND in the 零件栏 still shows its tooltip');
    } catch (e) { check(false, 'S-a threw', String(e && e.stack || e)); }
    await ctx.close();
  }

  section('S-b: no keyboard shortcut in the run button\'s title on a touch device');
  for (const [w, h, touch] of [[390, 844, 1], [844, 390, 1], [1440, 900, 0]]) {
    const { ctx, page } = await open(browser, w, h, touch, 'fast=1&unlockall=1&nostory=1', 'small-title-' + w);
    try {
      await goto(page, 'gate-1');
      const b = await page.evaluate(() => { const r = document.querySelector('[data-testid=run]'); return { title: r.title, label: r.getAttribute('aria-label'), text: r.textContent }; });
      if (touch) check(!/Ctrl|Enter/.test(b.title + b.label + b.text) && /运行测试/.test(b.title), w + 'x' + h + ' touch: the run button names no shortcut', b);
      else check(/Ctrl\+Enter/.test(b.title), w + 'x' + h + ' mouse: the run button\'s title still names Ctrl+Enter', b);
    } catch (e) { check(false, 'S-b threw', String(e && e.stack || e)); }
    await ctx.close();
  }

  section('S-c: the title footer leaves no lone 「玩。」 on its last line');
  for (const [w, h] of [[390, 844], [360, 740], [320, 568], [414, 896]]) {
    const { ctx, page } = await open(browser, w, h, true, '', 'small-foot-' + w);
    try {
      const m = await page.evaluate(() => {
        const el = document.querySelector('[data-testid=title-foot]'), node = el.firstChild, text = node.textContent, rows = [];
        const rg = document.createRange();
        for (let i = 0; i < text.length; i++) { rg.setStart(node, i); rg.setEnd(node, i + 1); const r = rg.getClientRects()[0]; if (!r) continue; const y = Math.round(r.top); if (!rows.length || Math.abs(rows[rows.length - 1].y - y) > 3) rows.push({ y, n: 0, s: '' }); rows[rows.length - 1].n++; rows[rows.length - 1].s += text[i]; }
        const b = el.getBoundingClientRect();
        return { rows: rows.map(r => r.s), last: rows[rows.length - 1].n, in: b.left >= 0 && b.right <= window.innerWidth + 0.5 };
      });
      check(m.rows.length === 1 || m.last >= 5, w + 'x' + h + ': the footer\'s last line has 5 characters or more (' + m.rows.length + ' lines)', m.rows);
      check(m.in, w + 'x' + h + ': the footer is inside the screen\'s width');
      if (w === 390) await shot(page, 'small-title-foot-390');
    } catch (e) { check(false, 'S-c threw', String(e && e.stack || e)); }
    await ctx.close();
  }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run node build.js first'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  try {
    if (want('g1')) await g1(browser);
    if (want('g10')) await g10(browser);
    if (want('g8')) await g8(browser);
    if (want('g9')) await g9(browser);
    if (want('g3')) await g3(browser);
    if (want('g7')) await g7(browser);
    if (want('small')) await small(browser);
    section('console, page errors, network');
    const probs = [].concat.apply([], allProblems);
    check(probs.length === 0, 'no console error, UI warning, page error or network request in any page', probs.slice(0, 6));
  } finally { await browser.close(); }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log('\nFailures:'); failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
