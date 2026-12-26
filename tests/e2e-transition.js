#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the level transition (v1.1, src/transition.js).
//   node build.js && node tests/e2e-transition.js
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const BASE = pathToFileURL(DIST).href;
const VERBOSE = process.argv.includes('-v');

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
const T = '[data-testid="transition"]';
// A newly earned part can first be used much later, e.g. RAM2 during a practice level.
const STORED = [
  ['gate-3', 'gate-4', 'OR'], ['alu-3', 'alu-4', 'CMP4'], ['alu-7', 'seq-1', 'ALU4'],
  ['seq-5', 'seq-6', 'CNT4'], ['seq-6', 'seq-7', 'RAM2'], ['seq-7', 'can-1', 'ACC'],
  ['can-6', 'spi-1', 'INV'], ['spi-4', 'spi-5', 'POR'], ['spi-5', 'cpu-1', 'CLKGEN'],
  ['cpu-1', 'cpu-2', 'DEC'], ['cpu-2', 'cpu-3', 'PC'], ['cpu-3', 'cpu-4', 'RF'], ['cpu-4', 'cpu-5', 'CTL'],
];
const has = (page, sel) => page.evaluate(s => !!document.querySelector(s), sel);
const state = page => page.evaluate(() => SPICE.UI.debug.state());
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
// counts every transition overlay that is ever added to the page (window.__trSeen)
const spy = page => page.evaluate(() => {
  window.__trSeen = 0;
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType === 1 && (n.matches('[data-testid="transition"]') || n.querySelector('[data-testid="transition"]'))) window.__trSeen++;
  }))).observe(document.documentElement, { childList: true, subtree: true });
});
const seen = page => page.evaluate(() => window.__trSeen);
// solve `id` with its reference solution and stop at the result card
async function solve(page, id) {
  await page.evaluate(async lv => {
    const D = SPICE.UI.debug;
    D.gotoLevel(lv);
    const level = SPICE.LEVELS.find(l => l.id === lv);
    D.setCircuit(SPICE.Stage.is(level) ? SPICE.Stage.circuitOf(level.solution) : level.solution);
    await D.run();
  }, id);
  return waitFor(page, () => !!document.querySelector('[data-testid="result-pass"]'));
}
const clickNext = page => page.evaluate(() => document.querySelector('[data-testid="next"]').click());
async function skipDialogue(page, timeout) {
  if (!await waitFor(page, () => !!document.querySelector('[data-testid="dialogue"]'), null, timeout || 1500)) return false;
  await page.evaluate(() => document.querySelector('[data-testid="dialogue-skip"]').click());
  return true;
}
async function open(browser, query, ctxOpts) {
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, ctxOpts || {}));
  const page = await ctx.newPage();
  const problems = watch(page, query || 'page');
  await page.goto(BASE + (query || ''));
  await waitFor(page, () => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && document.querySelector('[data-testid="title-screen"]')));
  await spy(page);
  return { ctx, page, problems };
}

(async () => {
  const browser = await chromium.launch();

  // ------------------------------------------------------------------ 1. the full flow, with story
  section('gate-1 → gate-2: the board lands on 「新 NOT」');
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1');
    check(await solve(page, 'gate-1'), 'gate-1: the reference solution passes');
    check(await seen(page) === 0, 'no overlay while playing or on the result card');
    await clickNext(page);
    check(await skipDialogue(page), 'the after-dialogue of gate-1 plays first');
    const t0 = Date.now();
    const appeared = await waitFor(page, s => !!document.querySelector(s), T, 1500);
    check(appeared, 'the transition overlay appears when gate-2 is mounted');
    const st = await state(page);
    check(st.level === 'gate-2' && !st.dialogue, 'gate-2 is on screen under it, its dialogue has not started', { level: st.level, dialogue: st.dialogue });
    const info = await page.evaluate(s => {
      const el = document.querySelector(s), b = document.querySelector('[data-testid="palette-NOT"]');
      const cv = el && el.querySelector('canvas');
      return { fixed: el ? getComputedStyle(el).position : null, canvas: !!cv, await: !!b && b.classList.contains('tr-await'), fresh: !!b && b.classList.contains('fresh'), active: SPICE.Transition.active() };
    }, T);
    check(info.fixed === 'fixed' && info.canvas && info.active, 'the overlay is one fixed layer with a canvas', info);
    check(info.fresh && info.await, 'the 「新 NOT」 button waits empty for its part', info);
    const gone = await waitFor(page, s => !document.querySelector(s), T, 2000);
    const took = Date.now() - t0;
    check(gone && took <= 2000, 'the overlay is gone within 2 s', took + ' ms');
    check(await page.evaluate(() => !SPICE.Transition.active() && !document.querySelector('.tr-await')), 'nothing is left waiting');
    check(await page.evaluate(() => { const b = document.querySelector('[data-testid="palette-NOT"]'); return /新/.test(b.textContent) && getComputedStyle(b.querySelector('svg')).opacity === '1'; }), 'the button shows 「新 NOT」 again');
    check(await skipDialogue(page), 'the before-dialogue of gate-2 follows the transition');
    await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
    const n0 = await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length);
    await page.click('[data-testid="palette-NAND"]');
    const n1 = await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length);
    check(n1 === n0 + 1, 'gate-2 is interactive: a 零件栏 click places a part', { n0, n1 });
    check(await seen(page) === 1, 'exactly one overlay was shown', await seen(page));
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 2. ?fast=1
  section('?fast=1: never an overlay');
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&fast=1');
    check(await solve(page, 'gate-1'), 'gate-1 passes');
    await clickNext(page);
    await skipDialogue(page);
    check(await waitFor(page, () => SPICE.UI.debug.state().level === 'gate-2'), 'gate-2 opens');
    await sleep(400);
    check(await seen(page) === 0 && !(await has(page, T)), 'no overlay was ever added', await seen(page));
    check(await page.evaluate(() => SPICE.Transition.capture(SPICE.UI.debug.editor()) === null), 'Transition.capture gives nothing with ?fast=1');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 3. skipping and leaving
  section('never in the way: tap to skip, back, level select');
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1');
    // a click anywhere skips to the end
    await solve(page, 'gate-1');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'overlay appears (no story)');
    await page.mouse.click(700, 500);
    check(!(await has(page, T)), 'a click anywhere removes the overlay at once');
    check((await state(page)).level === 'gate-2', 'and the player is in gate-2');
    await page.click('[data-testid="palette-NAND"]');
    check(await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length === 1), 'the next click already reaches the game');

    // back during the animation
    await solve(page, 'gate-2');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'overlay appears again (gate-2 → gate-3)');
    const r = await page.evaluate(() => { const b = document.querySelector('[data-testid="back"]').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; });
    await page.mouse.click(r.x, r.y);
    check(!(await has(page, T)), 'pressing back during the animation leaves no overlay');
    check(await waitFor(page, () => SPICE.UI.debug.state().screen === 'select', null, 1000), 'and it goes back to the level select');
    await sleep(1600);
    check(!(await has(page, T)) && await page.evaluate(() => !SPICE.Transition.active()), 'still none 1.6 s later');

    // leaving by code (anything that tears the level down) removes it on the next frame
    await solve(page, 'gate-3');
    await clickNext(page);
    await waitFor(page, s => !!document.querySelector(s), T, 1500);
    await page.evaluate(() => SPICE.UI.debug.showSelect());
    check(await waitFor(page, s => !document.querySelector(s), T, 300), 'leaving the level removes the overlay');

    // entering a level from the level select: nothing
    const before = await seen(page);
    await page.click('[data-testid="level-gate-2"]');
    await sleep(500);
    check(await seen(page) === before && !(await has(page, T)), 'entering a level from the level select shows no transition');

    // replaying a solved level and pressing 下一关: the same scene
    await solve(page, 'gate-1');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'replaying a solved level: 下一关 plays the transition too');
    check(await waitFor(page, s => !document.querySelector(s), T, 2000), 'and it ends by itself');

    // Esc skips
    await solve(page, 'mos-1');
    await clickNext(page);
    await waitFor(page, s => !!document.querySelector(s), T, 1500);
    await page.keyboard.press('Escape');
    check(!(await has(page, T)) && (await state(page)).level === 'mos-2', 'Esc skips to the end (mos-1 → mos-2)');

    // no unlock (mos-4 → mos-5) and the last level
    await solve(page, 'mos-4');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'mos-4 → mos-5 (no new part): overlay appears');
    check(await page.evaluate(() => !document.querySelector('.tr-await')), 'no button is waiting for a part');
    check(await waitFor(page, s => !document.querySelector(s), T, 2000), 'and fades away within 2 s');
    const last = await page.evaluate(() => SPICE.MAIN_LEVELS[SPICE.MAIN_LEVELS.length - 1].id);
    const n = await seen(page);
    check(await solve(page, last), 'the final workbench reaches its result card');
    await clickNext(page);
    await sleep(500);
    check(await seen(page) === n, 'the last level (' + last + '): no transition');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 4. reduced motion, phone
  section('reduced motion and phone');
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1', { reducedMotion: 'reduce' });
    await solve(page, 'gate-1');
    await clickNext(page);
    const ok = await waitFor(page, s => { const el = document.querySelector(s); return !!el && el.classList.contains('reduced'); }, T, 1500);
    const t0 = Date.now();
    check(ok, 'prefers-reduced-motion: a plain fade (overlay class reduced)');
    check(await waitFor(page, s => !document.querySelector(s), T, 1000) && Date.now() - t0 < 800, 'which is over in about 250 ms', (Date.now() - t0) + ' ms');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
    await solve(page, 'gate-1');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'phone 390×844: overlay appears');
    const fit = await page.evaluate(s => { const c = document.querySelector(s + ' canvas').getBoundingClientRect(); return { w: c.width, h: c.height, sw: document.documentElement.scrollWidth }; }, T);
    check(fit.w === 390 && fit.h === 844 && fit.sw <= 390, 'it covers the screen and adds no scrolling', fit);
    await page.touchscreen.tap(195, 500);
    check(await waitFor(page, s => !document.querySelector(s), T, 400), 'a tap skips it');
    await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
    await page.tap('[data-testid="palette-NOT"]');
    check(await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.some(c => c.type === 'NOT')), 'and the new NOT button places a part');
    // target hidden: the player presses 下一关 … and the next level opens on a tab without the 零件栏? (tabs reset to 电路,
    // so force it: hide the palette button and play the scene by hand)
    const res = await page.evaluate(async () => {
      const ed = SPICE.UI.debug.editor(), snap = SPICE.Transition.capture(ed);
      const b = document.querySelector('[data-testid="palette-NOT"]'); b.style.display = 'none';
      const t0 = performance.now();
      const p = SPICE.Transition.play(snap, { target: b, palette: document.querySelector('.palette'), board: document.querySelector('[data-testid="canvas"]') });
      const shown = !!document.querySelector('[data-testid="transition"]'), waiting = !!document.querySelector('.tr-await');
      await p; b.style.display = '';
      return { snap: !!snap, shown, waiting, ms: performance.now() - t0, left: !!document.querySelector('[data-testid="transition"]') };
    });
    check(res.snap && res.shown && !res.waiting && !res.left && res.ms <= 1600, 'hidden target: shrinks toward the 零件栏 and ends within 1.5 s', res);
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 5. keys during the scene (review DP-1, CR-1, ROB-3)
  section('keys: Esc ends only the scene; Ctrl+Enter does nothing while it plays');
  for (const [from, to] of [['mos-1', 'mos-2'], ['gate-2', 'gate-3']]) {
    const { ctx, page, problems } = await open(browser, '?unlockall=1');
    await solve(page, from);
    await clickNext(page);
    await skipDialogue(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), from + ' → ' + to + ': the overlay is on screen');
    const before = await page.evaluate(id => ({ seen: !!SPICE.UI.debug.state().save.seen['lvl:' + id + ':before'], dlg: !!SPICE.UI.debug.state().dialogue }), to);
    await sleep(250);
    await page.keyboard.press('Escape'); // a real key press: microtasks run between its listeners
    check(await waitFor(page, s => !document.querySelector(s), T, 300), 'Esc ends the transition');
    await sleep(400);
    const after = await page.evaluate(id => { const st = SPICE.UI.debug.state(); return { level: st.level, dlg: st.dialogue, el: !!document.querySelector('[data-testid="dialogue"]'), seen: !!st.save.seen['lvl:' + id + ':before'] }; }, to);
    check(!before.seen && !before.dlg && after.level === to && after.el && after.dlg && after.dlg.index === 0 && !after.seen,
      'and the opening dialogue of ' + to + ' is on screen, on its first line, not marked seen', { before, after });
    // (round 4, K-1: Esc on a dialogue arms the skip; a second Esc within 2 s skips)
    await page.keyboard.press('Escape');
    check(!!(await page.$('[data-testid="dialogue"]')), 'one more Esc only arms the skip of that dialogue');
    await page.keyboard.press('Escape');
    check(await waitFor(page, () => !document.querySelector('[data-testid="dialogue"]'), null, 1000), 'and the Esc after it closes the dialogue');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1');
    await solve(page, 'gate-2');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'gate-2 → gate-3: the overlay is on screen');
    await page.keyboard.press('Control+Enter');
    const during = await page.evaluate(() => { const st = SPICE.UI.debug.state(); return { active: SPICE.Transition.active(), level: st.level, running: st.running, lastResult: st.lastResult }; });
    check(during.active && during.level === 'gate-3' && !during.running && !during.lastResult, 'Ctrl+Enter during the transition starts no run', during);
    await waitFor(page, s => !document.querySelector(s), T, 2000);
    await sleep(300);
    const later = await page.evaluate(() => { const st = SPICE.UI.debug.state(); const f = document.querySelector('[data-testid="fail-message"]'); return { running: st.running, lastResult: st.lastResult, fail: !!f && !f.hidden }; });
    check(!later.running && !later.lastResult && !later.fail, 'and the new level starts clean (no failure panel on the empty board)', later);
    await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
    await page.keyboard.press('Control+Enter');
    check(await waitFor(page, () => !!SPICE.UI.debug.state().lastResult, null, 4000), 'after the scene Ctrl+Enter runs the tests again');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 5b. the new part is not in the next 零件栏 (round 4, O-5)
  section('gate-3 → gate-4: OR is not offered in gate-4, so it lands on an 「已入库」 badge');
  const B = '[data-testid="transition-badge"]';
  const badgeInfo = page => page.evaluate(sel => {
    const b = document.querySelector(sel), l = document.querySelector('[data-testid="transition"]');
    if (!b) return { badge: false, layer: !!l, await: !!document.querySelector('.tr-await'), level: SPICE.UI.debug.state().level, orButton: !!document.querySelector('[data-testid="palette-OR"]') };
    const r = b.getBoundingClientRect();
    const hit = e => { const q = e.getBoundingClientRect(); return q.width > 0 && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top; };
    return {
      badge: true, layer: !!l, inLayer: !!l && l.contains(b), text: b.textContent, await: !!document.querySelector('.tr-await'),
      rect: [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)],
      inView: r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
      onButton: [...document.querySelectorAll('.pal-btn')].some(hit),
      onNav: [...document.querySelectorAll('.lv-head, .lv-tabs')].some(e => getComputedStyle(e).display !== 'none' && hit(e)),
      orButton: !!document.querySelector('[data-testid="palette-OR"]'), level: SPICE.UI.debug.state().level,
    };
  }, B);
  for (const [name, ctxOpts] of [['desktop 1440×900', {}], ['phone 390×844', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['phone 844×390', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }]]) {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1', ctxOpts);
    // when the overlay came and went, and the badge's opacity on the way (page clock)
    await page.evaluate(() => {
      window.__tr = { on: 0, off: 0, maxOpacity: 0, landed: false };
      const tick = () => {
        const l = document.querySelector('[data-testid="transition"]'), b = document.querySelector('[data-testid="transition-badge"]');
        if (l && !window.__tr.on) window.__tr.on = performance.now();
        if (!l && window.__tr.on && !window.__tr.off) window.__tr.off = performance.now();
        if (b) { window.__tr.maxOpacity = Math.max(window.__tr.maxOpacity, parseFloat(getComputedStyle(b).opacity) || 0); if (b.classList.contains('landed')) window.__tr.landed = true; }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    check(await solve(page, 'gate-3'), name + ': gate-3 passes');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), 'the transition overlay appears');
    const i = await badgeInfo(page);
    check(i.level === 'gate-4' && !i.orButton, 'gate-4 has no OR button', i);
    check(i.badge && i.inLayer && i.text === 'OR 已入库', 'the overlay carries a badge 「OR 已入库」', i);
    check(i.inView && !i.onButton && !i.onNav, 'the badge is on screen, on no 零件栏 button, not on the header or tabs', i);
    check(!i.await, 'no 零件栏 button waits for the part', i);
    check(await waitFor(page, s => !document.querySelector(s), T, 2500), 'the overlay ends by itself');
    await waitFor(page, () => window.__tr.off > 0, null, 1000);
    const tr = await page.evaluate(() => window.__tr);
    check(tr.on > 0 && tr.off > tr.on && tr.off - tr.on <= 1550, 'within 1.5 s (' + Math.round(tr.off - tr.on) + ' ms)', tr);
    check(tr.maxOpacity > 0.95 && tr.landed, 'the badge was fully shown and the part landed on it', tr);
    check(!(await has(page, B)) && await page.evaluate(() => !SPICE.Transition.active() && !document.querySelector('.tr-await')), 'badge and overlay are gone, nothing is left waiting');
    await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
    await page.evaluate(() => document.querySelector('[data-testid="palette-NAND"]').click());
    check(await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length) === 1, 'gate-4 is interactive afterwards');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }
  {
    // same skip behaviour: a click, and Esc
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1');
    await solve(page, 'gate-3');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), B, 1500), 'the badge is on screen');
    await sleep(200);
    await page.mouse.click(700, 500);
    check(await waitFor(page, s => !document.querySelector(s), T, 300) && !(await has(page, B)), 'a click skips the scene, badge included');
    await solve(page, 'gate-3');
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), B, 1500), 'again: the badge is on screen');
    await page.keyboard.press('Escape');
    check(await waitFor(page, s => !document.querySelector(s), T, 300) && !(await has(page, B)), 'Esc skips it too');
    check((await state(page)).level === 'gate-4', 'and gate-4 stays open');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1', { reducedMotion: 'reduce' });
    await solve(page, 'gate-3');
    await clickNext(page);
    const ok = await waitFor(page, s => { const el = document.querySelector(s); return !!el && el.classList.contains('reduced'); }, T, 1500);
    check(ok && !(await has(page, B)), 'prefers-reduced-motion: the plain fade, no flight and no badge');
    check(await waitFor(page, s => !document.querySelector(s), T, 1000), 'which ends by itself');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }
  // v1.4 review P3-10: on a phone the 目标 chip lies across the top of the board, where the badge lands when the
  // 零件栏 has no room for it; after alu-3 「CMP4 已入库」 covered half of alu-4's goal
  section('the 「已入库」 badge keeps clear of the next level\'s 目标 chip');
  for (const [name, ctxOpts] of [['desktop 1440×900', {}], ['phone 390×844', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }], ['phone 844×390', { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true }], ['small phone 360×640', { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }]]) {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1', ctxOpts);
    for (const [from, to, part] of STORED) {
      const okSolve = await solve(page, from);
      await clickNext(page);
      const up = await waitFor(page, s => !!document.querySelector(s), B, 1500);
      const i = await page.evaluate(sel => {
        const b = document.querySelector(sel), g = document.querySelector('.goal-chip');
        if (!b || !g) return { badge: !!b, goal: !!g };
        const r = b.getBoundingClientRect(), q = g.getBoundingClientRect();
        const shown = q.width > 0 && q.height > 0 && getComputedStyle(g).visibility !== 'hidden';
        return { badge: true, goal: shown, level: SPICE.UI.debug.state().level, text: b.textContent,
          rect: [r.left, r.top, r.right, r.bottom].map(Math.round), goalRect: [q.left, q.top, q.right, q.bottom].map(Math.round),
          inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight,
          onGoal: shown && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top,
          onButton: [...document.querySelectorAll('.pal-btn, .asm-cards button, .asm-modes button')].some(e => { const k = e.getBoundingClientRect(); return k.width > 0 && r.left < k.right && r.right > k.left && r.top < k.bottom && r.bottom > k.top; }) };
      }, B);
      check(okSolve && up && i.badge && i.level === to && i.text === part + ' 已入库', name + ': ' + from + ' → ' + to + ' shows 「' + part + ' 已入库」', i);
      check(i.badge && i.inView && !i.onButton && !i.onGoal, name + ': the badge is on screen, clear of the 零件栏, program controls and 目标 chip', i);
      await page.mouse.click(5, 5);
      await waitFor(page, s => !document.querySelector(s), T, 800);
      await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
    }
    check(problems.length === 0, name + ': no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  section('every level pair: a button that waits, a badge, or (nothing unlocked) neither');
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1');
    const pairs = await page.evaluate(() => SPICE.MAIN_LEVELS.slice(0, -1).map((l, i) => ({ from: l.id, to: SPICE.MAIN_LEVELS[i + 1].id, unlocks: l.unlocks || null, offered: !!l.unlocks && (SPICE.MAIN_LEVELS[i + 1].palette || []).indexOf(l.unlocks) >= 0 })));
    check(pairs.length === 64, '64 level pairs (the main path: the transition never starts or ends in a side level)', pairs.length);
    const lacking = pairs.filter(p => p.unlocks && !p.offered).map(p => p.from + '→' + p.to + ' ' + p.unlocks);
    check(lacking.join() === STORED.map(([from, to, part]) => from + '→' + to + ' ' + part).join(),
      'all thirteen parts absent from the next palette are accounted for', lacking);
    for (const p of pairs) {
      const okSolve = await solve(page, p.from);
      await clickNext(page);
      const up = await waitFor(page, s => !!document.querySelector(s), T, 1500);
      const i = await badgeInfo(page);
      const want = p.unlocks ? (p.offered ? 'button' : 'badge') : 'none';
      const got = i.badge ? (i.await ? 'both' : 'badge') : i.await ? 'button' : 'none';
      check(okSolve && up && i.level === p.to && got === want, p.from + ' → ' + p.to + ' (' + (p.unlocks || 'nothing new') + '): ' + want, { okSolve, up, got, i });
      if (i.badge) check(i.text === p.unlocks + ' 已入库' && i.inView && !i.onButton, 'its badge names the part and covers no button', i);
      await page.mouse.click(700, 500);
      await waitFor(page, s => !document.querySelector(s), T, 500);
      await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
    }
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ 6. cost per frame (K-X4)
  section('N5: an error while the scene is set up leaves no overlay behind');
  {
    const { ctx, page, problems } = await open(browser, '?unlockall=1&nostory=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-4'); });
    await sleep(300);
    const r = await page.evaluate(async () => {
      const pal = document.querySelector('.palette');
      pal.querySelectorAll = () => { throw new Error('test: broken 零件栏'); };   // hit while the badge is placed
      const c = document.createElement('canvas'); c.width = 200; c.height = 120;
      const t0 = performance.now();
      const done = await Promise.race([
        SPICE.Transition.play({ canvas: c, rect: { x: 300, y: 200, w: 400, h: 240 }, vw: innerWidth, vh: innerHeight }, { badge: 'OR 已入库', palette: pal }).then(() => 'resolved', e => 'rejected ' + e),
        new Promise(res => setTimeout(() => res('pending'), 2500)),
      ]);
      delete pal.querySelectorAll;
      return { done, ms: Math.round(performance.now() - t0), layers: document.querySelectorAll('.tr-layer').length, active: SPICE.Transition.active() };
    });
    check(r.done === 'resolved' && r.ms < 300, 'play() resolves at once when setting up the scene throws', r);
    check(r.layers === 0 && !r.active, 'no .tr-layer is left on the page and no transition counts as running', r);
    await page.click('[data-testid="palette-NOT"]', { timeout: 2000 }).catch(() => {});   // a stuck overlay would take the click
    check(await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length) === 1, 'the level takes clicks afterwards');
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  section('cost: backing store of about 2 MP at most, no shadowBlur while the scene plays');
  for (const [name, ctxOpts] of [['phone 390×844 @3', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }], ['desktop 1440×900 @2', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }]]) {
    const ctx = await browser.newContext({ locale: 'zh-CN', ...ctxOpts });
    const page = await ctx.newPage();
    const problems = watch(page, name);
    // count every shadowBlur > 0 that is set on a canvas context: on the overlay's canvas, and on canvases that are
    // not in the page (the glow sprites, blurred once)
    await page.addInitScript(() => {
      const d = Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype, 'shadowBlur');
      window.__blur = { overlay: 0, sprite: 0 };
      Object.defineProperty(CanvasRenderingContext2D.prototype, 'shadowBlur', {
        configurable: true, get() { return d.get.call(this); },
        set(v) {
          if (v > 0) { if (this.canvas.closest && this.canvas.closest('[data-testid="transition"]')) window.__blur.overlay++; else if (!this.canvas.isConnected) window.__blur.sprite++; }
          d.set.call(this, v);
        },
      });
    });
    await page.goto(BASE + '?unlockall=1&nostory=1');
    await waitFor(page, () => !!(window.SPICE && SPICE.UI && SPICE.UI.debug && document.querySelector('[data-testid="title-screen"]')));
    await solve(page, 'gate-1');
    await page.evaluate(() => { window.__blur.overlay = 0; window.__blur.sprite = 0; window.__frames = 0; });
    await clickNext(page);
    check(await waitFor(page, s => !!document.querySelector(s), T, 1500), name + ': the overlay appears');
    const cv = await page.evaluate(s => { const c = document.querySelector(s + ' canvas'); const r = c.getBoundingClientRect(); return { w: c.width, h: c.height, cssW: r.width, cssH: r.height, dpr: devicePixelRatio }; }, T);
    check(cv.w * cv.h <= 2.05e6 && cv.w * cv.h >= 1.2e6 && cv.cssW === ctxOpts.viewport.width && cv.cssH === ctxOpts.viewport.height,
      'the canvas covers the screen with ' + (cv.w * cv.h / 1e6).toFixed(2) + ' MP (2 MP at most, not below the CSS size)', cv);
    // the middle of the scene: the chip is on screen, its glow is there (pixels around the chip are lit)
    await sleep(500);
    const lit = await page.evaluate(s => { const c = document.querySelector(s + ' canvas'); if (!c) return -1; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 8 && d[i] < 200) n++; return n; }, T);
    check(lit > 2000, 'half-transparent glow pixels are drawn around the chip', lit);
    await waitFor(page, s => !document.querySelector(s), T, 2500);
    const blur = await page.evaluate(() => window.__blur);
    check(blur.overlay === 0, 'no frame sets shadowBlur on the overlay canvas', blur);
    check(blur.sprite >= 2 && blur.sprite <= 12, 'the glows are blurred once, as off-screen sprites (' + blur.sprite + ' sprites)', blur);
    check(problems.length === 0, 'no console errors / warnings / network', problems.slice(0, 3));
    await ctx.close();
  }

  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
