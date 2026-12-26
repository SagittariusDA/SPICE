#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the things that float over the level screen (round 4, group overlays):
// tutorial bubble placement (O-1, O-2), the part tooltip next to a bubble (O-3), toasts (O-4).
// The level transition's 「已入库」 badge (O-5) is checked in tests/e2e-transition.js.
//   node build.js && node tests/e2e-overlays.js [-v]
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
  return problems;
}
async function open(browser, w, h, query) {
  const phone = w < 900 && h < 900;
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: phone, isMobile: phone });
  const page = await ctx.newPage();
  const problems = watch(page, w + 'x' + h);
  await page.goto(BASE + query);
  await page.waitForFunction(() => !!(window.SPICE && SPICE.UI && SPICE.UI.debug));
  return { ctx, page, problems, phone };
}
const tut = page => page.evaluate(() => SPICE.UI.debug.state().tutorial);
// everything a check needs about the step on screen
const measure = page => page.evaluate(() => {
  const D = SPICE.UI.debug, st = D.state().tutorial;
  const q = s => document.querySelector(s);
  const R = e => { if (!e || !e.isConnected || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return b.width && b.height ? { x: b.left, y: b.top, w: b.width, h: b.height } : null; };
  const ov = (a, b) => a && b ? Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) : 0;
  const vw = innerWidth, vh = innerHeight;
  const bEl = q('[data-testid="tutorial"]'), bub = R(bEl);
  const sc = R(q('.p-info .scroll'));
  const clip = r => { if (!r || !sc) return r; const y0 = Math.max(r.y, sc.y), y1 = Math.min(r.y + r.h, sc.y + sc.h, vh); return y1 > y0 ? { x: r.x, y: y0, w: r.w, h: y1 - y0 } : null; };
  const tr = st.target ? D.targetRect(st.target) : null;
  const o = { i: st.index + 1, n: st.total, target: st.target, until: st.until, view: st.view, bub, dock: !!bEl && bEl.classList.contains('dock') };
  o.inView = !!bub && bub.x >= 0 && bub.y >= 0 && bub.x + bub.w <= vw + 0.5 && bub.y + bub.h <= vh + 0.5;
  o.nav = Math.round(ov(bub, R(q('.lv-head'))) + ov(bub, getComputedStyle(q('.lv-tabs')).display === 'none' ? null : R(q('.lv-tabs'))));
  o.onTarget = Math.round(ov(bub, tr));
  o.tgtIn = !tr || (tr.x >= -1 && tr.y >= -1 && tr.x + tr.w <= vw + 1 && tr.y + tr.h <= vh + 1);
  o.brief = Math.round(ov(bub, clip(R(q('.p-info .brief')))));
  o.goal = Math.round(ov(bub, clip(R(q('.p-info .goal')))));
  o.truth = Math.round(ov(bub, clip(R(q('[data-testid="truth"]')))));
  o.table = Math.round(ov(bub, clip(R(q('[data-testid="truth"] .tt-wrap')))));
  o.tools = Math.round(ov(bub, R(q('.toolbar'))) + ov(bub, R(q('.palette'))));
  if (st.target === 'truth') {
    const rows = [...document.querySelectorAll('[data-testid^="truth-row-"]')];
    o.rows = rows.length;
    o.rowsSeen = rows.filter(t => { const r = R(t); return r && sc && r.y >= sc.y - 1 && r.y + r.h <= Math.min(vh, sc.y + sc.h) + 1 && ov(bub, r) === 0; }).length;
    const last = R(rows[rows.length - 1]);
    o.lastRowSeen = !!last && !!sc && last.y >= sc.y - 1 && last.y + last.h <= Math.min(vh, sc.y + sc.h) + 1 && ov(bub, last) === 0;
  }
  return o;
});
// do what the step asks for (wires are put in through the debug hook)
async function satisfy(page, st, phone) {
  const u = st.until;
  if (u === 'next') await page.evaluate(() => document.querySelector('[data-testid="tutorial-next"]').click());
  else if (u === 'toggled') { const r = await page.evaluate(t => SPICE.UI.debug.targetRect(t), st.target); const x = r.x + r.w / 2, y = r.y + r.h / 2; if (phone) await page.touchscreen.tap(x, y); else await page.mouse.click(x, y); }
  else if (u.indexOf('placed:') === 0) await page.evaluate(t => document.querySelector('[data-testid="palette-' + t + '"]').click(), u.slice(7));
  else if (u.indexOf('wire:') === 0) await page.evaluate(u => {
    const D = SPICE.UI.debug, spec = u.slice(5), d = spec.indexOf('-', Math.max(0, spec.indexOf('.')));
    const pin = s => { const k = s.lastIndexOf('.'); return { comp: s.slice(0, k), pin: s.slice(k + 1) }; };
    const c = D.getCircuit(); c.wires.push({ id: 'tw' + c.wires.length, a: pin(spec.slice(0, d)), b: pin(spec.slice(d + 1)) }); D.setCircuit(c);
  }, u);
  else return false;
  return true;
}
async function toStep(page, phone, n) { // walk the tutorial until step n (1-based) is on screen
  for (let g = 0; g < 14; g++) {
    const st = await tut(page);
    if (!st || st.index + 1 >= n) return st;
    if (!await satisfy(page, st, phone)) return st;
    await page.waitForFunction(i => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index !== i; }, st.index, { timeout: 2000 }).catch(() => {});
  }
  return tut(page);
}

// wait until the bubble has stood still for three looks (placement poll: 120 ms; a short move slides for 200 ms)
async function settle(page) {
  let last = '', same = 0;
  for (let i = 0; i < 20 && same < 3; i++) {
    await sleep(70);
    const cur = await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial"]'); if (!b) return ''; const r = b.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round).join(','); });
    same = cur === last ? same + 1 : 0; last = cur;
  }
}

const LEVELS = ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'gate-1', 'gate-7', 'add-1'];
// the four sizes of the brief, then (repair round) three more where the first fix left the bubble on the
// toolbar / 零件栏 or on the brief: a small phone on its side, a small phone upright, a laptop
const SIZES = [[844, 390], [390, 844], [1024, 768], [1440, 900], [667, 375], [360, 640], [1280, 720], [390, 664], [375, 553], [1366, 650]];

(async () => {
  const browser = await chromium.launch();

  // ------------------------------------------------------------------ O-1 / O-2: every tutorial step, four window sizes
  for (const [w, h] of SIZES) {
    section('tutorial bubble on every step, ' + w + '×' + h);
    const wide = w >= 1000;
    let steps = 0;
    const bad = { out: [], nav: [], target: [], tgtOff: [], reads: [], rows: [], tools: [] };
    let problemsAll = [];
    for (const id of LEVELS) {
      const { ctx, page, problems, phone } = await open(browser, w, h, '?fast=1&nostory=1&unlockall=1');
      await page.evaluate(lv => { SPICE.UI.debug.gotoLevel(lv, { tutorial: true }); }, id);
      for (let g = 0; g < 14; g++) {
        const st = await tut(page);
        if (!st) break;
        await settle(page); // the first place is found before a tab that has just opened is laid out
        const m = await measure(page);
        const tag = id + ' ' + m.i + '/' + m.n + ' ' + m.target;
        steps++;
        if (!m.inView) bad.out.push(tag);
        if (m.nav) bad.nav.push(tag);
        // the bubble never lies on its target; a panel that fills the whole tab (网表 on a phone) and a docked
        // 真值表 (checked by its rows) are the two cases where it has to share the target's box
        if (m.onTarget && !(m.target === 'netlist' && !wide) && !m.dock) bad.target.push(tag + ' ' + m.onTarget);
        if (!m.tgtIn && m.target !== 'truth') bad.tgtOff.push(tag); // (a 真值表 can be taller than the window: its rows are checked below)
        if (m.tools) bad.tools.push(tag + ' ' + m.tools);
        // O-2: with a 任务 column beside the board, the bubble is over the board, not over brief / goal / 真值表
        // The heading and tip may overlap. In the two-column layout the final row must remain legible.
        if (w === 1024 && id === 'mos-3' && m.target === 'run') check(!m.table, tag + ': all rows visible before Run', m);
        if (wide && (m.brief || m.goal || m.table > 6000)) bad.reads.push(tag + ' ' + JSON.stringify({ brief: m.brief, goal: m.goal, table: m.table }));
        if (m.target === 'truth') {
          // O-1: every row of the table is on screen, clear of the bubble. An 8-row table (gate-7) is taller
          // than a phone on its side: there the bubble becomes one flat bar and the rows get lower for the step.
          if (m.rowsSeen < m.rows) bad.rows.push(tag + ' ' + m.rowsSeen + '/' + m.rows);
          // O-1: on a phone held upright the bubble of a 真值表 step lies under the table, not on brief or goal
          if (h > w && h >= 800 && (m.brief || m.goal)) bad.reads.push(tag + ' ' + JSON.stringify({ brief: m.brief, goal: m.goal }));
          if (id === 'add-1') check(m.lastRowSeen, 'add-1 step 2: the 1+1 row is on screen and clear of the bubble', m);
        }
        if (st.until === 'ran' || !await satisfy(page, st, phone)) break;
        const moved = await page.waitForFunction(i => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index !== i; }, st.index, { timeout: 2000 }).then(() => true, () => false);
        if (!moved) { check(false, 'step advances: ' + tag); break; }
      }
      problemsAll = problemsAll.concat(problems);
      await ctx.close();
    }
    check(steps === 42, 'all 42 tutorial steps of ' + LEVELS.join(', ') + ' were shown', steps);
    check(bad.out.length === 0, 'the bubble is inside the window on every step', bad.out);
    check(bad.nav.length === 0, 'it never covers the header or the tab bar', bad.nav);
    check(bad.target.length === 0, 'it never covers its target', bad.target);
    check(bad.tgtOff.length === 0, 'the target is inside the window on every step', bad.tgtOff);
    check(bad.tools.length === 0, 'it never covers the 零件栏 or the toolbar', bad.tools);
    check(bad.rows.length === 0, '真值表 steps: the rows are on screen and clear of the bubble', bad.rows);
    if (wide) check(bad.reads.length === 0, 'O-2: it never covers the brief or the goal, and no more than a sliver of the 真值表', bad.reads);
    else if (h >= 800) check(bad.reads.length === 0, 'O-1: on the 真值表 steps it covers neither the brief nor the goal', bad.reads);
    check(problemsAll.length === 0, 'no console errors / warnings', problemsAll.slice(0, 3));
  }

  // ------------------------------------------------------------------ O-1: the 任务 tab is scrolled for the step
  section('O-1: 844×390 add-1 step 2 scrolls the 真值表 into view');
  {
    const { ctx, page, problems, phone } = await open(browser, 844, 390, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('add-1', { tutorial: true }); });
    await toStep(page, phone, 2);
    await sleep(250);
    const a = await page.evaluate(() => {
      const sc = document.querySelector('.p-info .scroll'), tb = document.querySelector('[data-testid="tutorial"]').getBoundingClientRect();
      const tt = document.querySelector('[data-testid="truth"] .tt-wrap').getBoundingClientRect();
      return { scrollTop: sc.scrollTop, tab: document.querySelector('[data-testid="level-screen"]').getAttribute('data-tab'), tableTop: tt.top, tableBottom: tt.bottom, bubBottom: tb.bottom, vh: innerHeight };
    });
    check(a.tab === 'info' && a.scrollTop > 40, 'the 任务 tab is open and scrolled down to the table', a);
    check(a.tableTop >= a.bubBottom && a.tableBottom <= a.vh, 'the whole table is between the bubble and the bottom of the screen', a);
    // the player may scroll on: the step does not pull the panel back
    await page.evaluate(() => { document.querySelector('.p-info .scroll').scrollTop = 0; });
    await sleep(400);
    check(await page.evaluate(() => document.querySelector('.p-info .scroll').scrollTop) === 0, 'after that the player scrolls freely (no scroll on every poll)');
    // back from another tab: the target is brought back
    await page.evaluate(() => document.querySelector('.tab-main').click());
    await sleep(250);
    check((await tut(page)).view === 'hidden', 'on the 电路 tab the step says where it is');
    await page.evaluate(() => document.querySelector('[data-testid="tutorial-goto"]').click());
    await sleep(350);
    const m = await measure(page);
    check(m.view === 'ok' && m.rowsSeen === 4, 'back on the 任务 tab all four rows are on screen again', m);
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }
  section('O-1: rotating the phone finds the target again');
  {
    const { ctx, page, problems, phone } = await open(browser, 390, 844, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('add-1', { tutorial: true }); });
    await toStep(page, phone, 2);
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(600);
    const m = await measure(page);
    check(m.inView && m.rowsSeen === 4 && !m.nav, 'after 390×844 → 844×390 the four rows are on screen, clear of the bubble', m);
    await page.setViewportSize({ width: 390, height: 844 });
    await sleep(600);
    const m2 = await measure(page);
    check(m2.inView && m2.rowsSeen === 4 && !m2.table && !m2.brief && !m2.goal, 'and back upright the bubble sits under the table again, off the brief and the goal', m2);
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }
  section('N7: a new window height alone (browser bar, on-screen keyboard) does not pull the panel back');
  {
    const { ctx, page, problems, phone } = await open(browser, 390, 844, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-7', { tutorial: true }); });
    await sleep(400);
    const m = await measure(page);
    check(m.target === 'truth' && m.rowsSeen === 8, 'gate-7 step 1 at 390×844: the 8 rows are on screen', m);
    const top0 = await page.evaluate(() => document.querySelector('.p-info .scroll').scrollTop);
    check(top0 > 20, 'the 任务 panel was scrolled for the step', top0);
    await page.evaluate(() => { document.querySelector('.p-info .scroll').scrollTop = 0; }); // the player reads the brief
    await sleep(300);
    for (const hh of [780, 500, 844]) {
      await page.setViewportSize({ width: 390, height: hh });
      await sleep(450);
      const o = await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial"]').getBoundingClientRect(); return { top: document.querySelector('.p-info .scroll').scrollTop, inView: b.top >= 0 && b.bottom <= innerHeight + 0.5 && b.left >= 0 && b.right <= innerWidth + 0.5 }; });
      check(o.top === 0 && o.inView, 'height ' + hh + ': the panel stays where the player left it and the bubble is inside the window', o);
      // f5 OR-1: the rows follow the height. The usual rows (about 33 px) stay while they fit beside the bubble
      // (780, and 844 again); they are compact (24 to 30 px) only in the window that is too low for them (500).
      const t = await page.evaluate(() => { const e = document.querySelector('[data-testid="truth"]'); return { dense: e.classList.contains('tut-dense'), row: Math.round(document.querySelector('[data-testid="truth-row-0"]').getBoundingClientRect().height) }; });
      check(hh === 500 ? t.dense && t.row >= 24 && t.row <= 31 : !t.dense && t.row >= 32, 'OR-1: height ' + hh + ': ' + (hh === 500 ? 'compact rows, at least 24 px' : 'the usual rows'), t);
    }
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ f5 OR-1, OR-3 (round 4 re-verifier R1, R3)
  section('f5 OR-1: the compact 真值表 follows a new window height (gate-7 step 1, phones on their side)');
  {
    const dense = page => page.evaluate(() => {
      const t = document.querySelector('[data-testid="truth"]'), sc = document.querySelector('.p-info .scroll');
      const rows = [...document.querySelectorAll('[data-testid^="truth-row-"]')].map(r => r.getBoundingClientRect().height);
      return { dense: t.classList.contains('tut-dense'), row: t.style.getPropertyValue('--tut-row'), minRow: Math.min.apply(null, rows), maxRow: Math.max.apply(null, rows), top: sc.scrollTop, more: sc.scrollHeight - sc.clientHeight - sc.scrollTop };
    });
    // [width, height, a lower height at which eight 24 px rows still fit, a height at which they cannot]
    for (const [w, h, h1, h2] of [[844, 390, 360, 340], [667, 375, 360, 325], [740, 360, 358, 310]]) {
      const { ctx, page, problems } = await open(browser, w, h, '?fast=1&nostory=1&unlockall=1');
      await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-7', { tutorial: true }); });
      await settle(page); await sleep(200);
      const tag = w + '×' + h;
      const m0 = await measure(page), d0 = await dense(page);
      check(m0.target === 'truth' && m0.rowsSeen === 8 && d0.dense, tag + ': the 8 rows are on screen in the compact table', [m0.rowsSeen, d0]);
      check(d0.minRow >= 24, 'OR-3: ' + tag + ': every compact row is at least 24 px tall', d0);
      await page.setViewportSize({ width: w, height: h1 }); await sleep(450);
      const m1 = await measure(page), d1 = await dense(page);
      check(m1.rowsSeen === 8 && d1.minRow >= 24, 'OR-1: ' + w + '×' + h1 + ' (a bar took ' + (h - h1) + ' px): still 8 rows on screen, at least 24 px tall', [m1.rowsSeen, d1]);
      check(d1.top === d0.top, 'OR-1: … and the panel was not scrolled', [d0.top, d1.top]);
      check(m1.inView && !m1.nav && !m1.table, '… the bubble is inside the window, off the tab bar and off the table', m1);
      await page.setViewportSize({ width: w, height: h2 }); await sleep(450);
      const m2 = await measure(page), d2 = await dense(page);
      // eight 24 px rows need a window about 358 px tall: under that the rows stay 24 px and the table scrolls in its panel
      check(d2.minRow >= 24 && d2.row === '24px', w + '×' + h2 + ': the rows stop at 24 px', d2);
      check(m2.rowsSeen >= Math.floor((h2 - 7 - 158) / 24.3) && d2.more > 0, w + '×' + h2 + ': as many rows as fit are on screen, the rest is reached by scrolling the panel', [m2.rowsSeen, d2]);
      check(d2.top === d0.top, '… and the panel was not scrolled', [d0.top, d2.top]);
      await page.setViewportSize({ width: w, height: h }); await sleep(450);
      const m3 = await measure(page), d3 = await dense(page);
      check(m3.rowsSeen === 8 && d3.row === d0.row && d3.top === d0.top, 'OR-1: back at ' + tag + ': 8 rows, the row height of the start', [m3.rowsSeen, d0, d3]);
      // the player reads the brief while the bar comes and goes: the panel stays put (N7)
      await page.evaluate(() => { document.querySelector('.p-info .scroll').scrollTop = 0; });
      await sleep(250);
      await page.setViewportSize({ width: w, height: h1 }); await sleep(450);
      check((await dense(page)).top === 0, 'N7: scrolled to the brief, a new height leaves the panel there', await dense(page));
      // a row can be tapped on this step
      await page.setViewportSize({ width: w, height: h }); await sleep(450);
      await page.evaluate(() => { const b = document.querySelector('.p-info .scroll'), t = document.querySelector('[data-testid="truth"] .tt-wrap'); b.scrollTop += t.getBoundingClientRect().top - b.getBoundingClientRect().top - 60; });
      await sleep(250);
      const r5 = await page.evaluate(() => { const r = document.querySelector('[data-testid="truth-row-5"]').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      await page.touchscreen.tap(r5.x, r5.y); await sleep(200);
      check(await page.evaluate(() => { const r = document.querySelector('[data-testid="truth-row-5"]'); return r.classList.contains('live'); }), tag + ': a tap on row 5 of the compact table selects it', await page.evaluate(() => document.querySelector('[data-testid="truth-row-5"]').className));
      check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
      await ctx.close();
    }
  }
  section('f5 OR-3: the bubble\'s buttons are 40 px tall on a small upright phone (360×640)');
  // f5 repair NP-4: at 320×568 the 40 px buttons pushed the bubble onto the toolbar on two steps; the narrowest
  // phones keep the lower buttons, so the bubble stays clear there
  for (const [pw, ph] of [[360, 640], [320, 568]]) {
    let low = [], n = 0, tools = [], onBtn = [];
    for (const id of LEVELS) {
      const { ctx, page, phone } = await open(browser, pw, ph, '?fast=1&nostory=1&unlockall=1');
      await page.evaluate(lv => { SPICE.UI.debug.gotoLevel(lv, { tutorial: true }); }, id);
      for (let g = 0; g < 14; g++) {
        const st = await tut(page);
        if (!st) break;
        await settle(page);
        const hs = await page.evaluate(() => [...document.querySelectorAll('[data-testid="tutorial"] button')].filter(b => b.getClientRects().length).map(b => [b.getAttribute('data-testid'), Math.round(b.getBoundingClientRect().height)]));
        const m = await measure(page);
        n += hs.length;
        hs.forEach(x => { if (x[1] < 40) low.push(id + ' ' + (st.index + 1) + ' ' + x.join(' ')); });
        if (m.tools || m.nav || !m.inView) tools.push(id + ' ' + (st.index + 1));
        if (await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial"]').getBoundingClientRect(); return ['run', 'hint'].some(t => { const e = document.querySelector('[data-testid="' + t + '"]'), q = e && e.getClientRects().length ? e.getBoundingClientRect() : null; return !!q && q.left < b.right - 0.5 && b.left < q.right - 0.5 && q.top < b.bottom - 0.5 && b.top < q.bottom - 0.5; }); })) onBtn.push(id + ' ' + (st.index + 1));
        if (st.until === 'ran' || !await satisfy(page, st, phone)) break;
        await page.waitForFunction(i => { const t = SPICE.UI.debug.state().tutorial; return !t || t.index !== i; }, st.index, { timeout: 2000 }).catch(() => {});
      }
      await ctx.close();
    }
    if (pw >= 350) check(n >= 42 && low.length === 0, 'OR-3: every button of the bubble is at least 40 px tall on all steps (' + n + ' buttons)', low.slice(0, 6));
    if (pw >= 350) check(tools.length === 0, '… and the bubble still lies on neither the 零件栏, the toolbar nor the tab bar', tools);
    // 320×568 has no room to spare (two other steps touch the toolbar's buttons on 0a7a1a5 as well); the 40 px
    // buttons added these two
    else check(n >= 42 && onBtn.indexOf('mos-1 4') < 0 && onBtn.indexOf('mos-2 5') < 0, 'NP-4: at ' + pw + '×' + ph + ' the bubble is not on 「提示」 or 「运行测试」 on mos-1 step 4 and mos-2 step 5 (' + n + ' buttons)', onBtn);
  }

  // ------------------------------------------------------------------ O-2: no bubble during a run
  section('O-2: the bubble hides while a run plays and comes back when the step goes on');
  {
    const { ctx, page, problems } = await open(browser, 1440, 900, '?nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('mos-2', { tutorial: true }); });
    await sleep(300);
    const vis = () => page.evaluate(() => {
      const l = document.querySelector('.tut-layer'), b = document.querySelector('[data-testid="tutorial"]');
      if (!l || !b) return { layer: false };
      const cs = getComputedStyle(l), r = b.getBoundingClientRect();
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { layer: true, visibility: cs.visibility, running: SPICE.UI.debug.state().running, hit: !!top && b.contains(top), step: SPICE.UI.debug.state().tutorial.index };
    });
    const before = await vis();
    check(before.layer && before.visibility === 'visible' && before.hit && before.step === 0, 'step 1 is on screen before the run', before);
    // the empty board passes row 1 and fails row 2: the run takes a few hundred ms and the tutorial goes on afterwards
    await page.evaluate(() => {
      window.__runSamples = [];
      const tick = () => {
        const l = document.querySelector('.tut-layer'), b = document.querySelector('[data-testid="tutorial"]');
        if (l && b) { const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); window.__runSamples.push({ running: SPICE.UI.debug.state().running, hidden: getComputedStyle(l).visibility === 'hidden', hit: !!top && b.contains(top) }); }
        if (window.__runSamples.length < 400) requestAnimationFrame(tick);
      };
      document.querySelector('[data-testid="run"]').click();
      tick();
    });
    await page.waitForFunction(() => window.__runSamples.some(x => x.running) && !SPICE.UI.debug.state().running, null, { timeout: 5000 }).catch(() => {});
    const sm = await page.evaluate(() => { const a = window.__runSamples.filter(x => x.running); window.__runSamples.length = 400; return { n: a.length, hidden: a.filter(x => x.hidden).length, hit: a.filter(x => x.hit).length }; });
    check(sm.n >= 3 && sm.hidden === sm.n && sm.hit === 0, 'while the rows are tested the bubble is hidden and takes no clicks (every frame of the run)', sm);
    await page.waitForFunction(() => !SPICE.UI.debug.state().running, null, { timeout: 5000 });
    await sleep(450);
    const after = await vis();
    check(after.layer && after.visibility === 'visible' && after.hit && after.step === 0, 'after the failed run the same step is back', after);
    // N2: the keyboard focus on a bubble button survives the run
    await page.focus('[data-testid="tutorial-skip"]');
    await page.evaluate(() => { window.__sawRun = false; const t = setInterval(() => { if (SPICE.UI.debug.state().running) { window.__sawRun = true; clearInterval(t); } }, 10); document.querySelector('[data-testid="run"]').click(); });
    await page.waitForFunction(() => window.__sawRun && !SPICE.UI.debug.state().running, null, { timeout: 5000 }).catch(() => {});
    await sleep(450);
    const foc = await page.evaluate(() => ({ saw: window.__sawRun, active: document.activeElement && (document.activeElement.getAttribute('data-testid') || document.activeElement.tagName), visibility: getComputedStyle(document.querySelector('.tut-layer')).visibility }));
    check(foc.saw && foc.visibility === 'visible' && foc.active === 'tutorial-skip', 'N2: 「关闭教程」 had the keyboard focus before a run and has it again afterwards', foc);
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ O-3: tooltip and bubble
  section('O-3: the part tooltip keeps clear of the bubble that points at its button');
  for (const [w, h] of [[1440, 900], [1024, 768]]) {
    const { ctx, page, problems } = await open(browser, w, h, '?fast=1&nostory=1&unlockall=1');
    for (const [id, type] of [['mos-2', 'NMOS'], ['mos-4', 'PMOS'], ['gate-1', null]]) {
      await page.evaluate(lv => { SPICE.UI.debug.gotoLevel(lv, { tutorial: true }); }, id);
      await sleep(250);
      let t = type;
      if (!t) { await page.evaluate(() => document.querySelector('[data-testid="tutorial-next"]').click()); await sleep(250); t = 'NAND'; }
      await page.mouse.move(5, 5);
      await page.hover('[data-testid="palette-' + t + '"]');
      await sleep(500);
      const r = await page.evaluate(ty => {
        const tip = document.querySelector('[data-testid="part-tip"]'), bub = document.querySelector('[data-testid="tutorial"]'), btn = document.querySelector('[data-testid="palette-' + ty + '"]');
        const R = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
        const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
        const shown = !!tip && !tip.hidden;
        const o = { shown, target: SPICE.UI.debug.state().tutorial.target, bub: R(bub), btn: R(btn) };
        if (shown) { o.tip = R(tip); o.onBubble = hit(o.tip, o.bub); o.onButton = hit(o.tip, o.btn); o.inView = o.tip.x >= 0 && o.tip.y >= 0 && o.tip.x + o.tip.w <= innerWidth && o.tip.y + o.tip.h <= innerHeight; o.text = tip.textContent; }
        return o;
      }, t);
      check(r.target === 'palette:' + t, w + '×' + h + ' ' + id + ': the step points at the ' + t + ' button', r.target);
      check(r.shown && !r.onBubble && !r.onButton && r.inView, 'hovering it shows the tooltip beside the button, not on the bubble', r);
      await page.mouse.move(5, 5);
    }
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }

  // N1: on a phone on its side the bubble lies right beside the button it points at; a long-press still shows
  // the part's NAND 当量 and 延迟 (request 1), clear of the bubble and of the button
  for (const [w, h] of [[844, 390], [667, 375], [390, 844]]) {
    const { ctx, page, problems } = await open(browser, w, h, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-1', { tutorial: true }); });
    await sleep(250);
    await page.evaluate(() => document.querySelector('[data-testid="tutorial-next"]').click());
    await sleep(300);
    const b = await page.locator('[data-testid="palette-NAND"]').boundingBox();
    const cdp = await ctx.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
    await sleep(800);
    const r = await page.evaluate(() => {
      const tip = document.querySelector('[data-testid="part-tip"]'), bub = document.querySelector('[data-testid="tutorial"]'), btn = document.querySelector('[data-testid="palette-NAND"]');
      const R = e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
      const hit = (a, b) => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
      const shown = !!tip && !tip.hidden;
      const o = { shown, target: SPICE.UI.debug.state().tutorial.target, bub: R(bub), btn: R(btn) };
      if (shown) { o.tip = R(tip); o.onBubble = hit(o.tip, o.bub); o.onButton = hit(o.tip, o.btn); o.inView = o.tip.x >= 0 && o.tip.y >= 0 && o.tip.x + o.tip.w <= innerWidth && o.tip.y + o.tip.h <= innerHeight; o.text = tip.textContent; }
      return o;
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
    check(r.target === 'palette:NAND', w + '×' + h + ' gate-1 step 2 points at the NAND button', r.target);
    check(r.shown && /NAND 当量 1/.test(r.text || '') && /延迟 1 级/.test(r.text || ''), 'N1: a long-press on it shows the tooltip with NAND 当量 and 延迟', r);
    check(r.shown && !r.onBubble && !r.onButton && r.inView, 'N1: clear of the bubble and of the button, inside the window', r);
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }

  // ------------------------------------------------------------------ O-4: toasts
  section('O-4: a toast keeps clear of the tutorial bubble and of the status chip');
  const toastInfo = page => page.evaluate(() => {
    const t = document.querySelector('.toast'); if (!t) return null;
    const R = e => { if (!e || e.hidden || !e.getClientRects().length) return null; const b = e.getBoundingClientRect(); return { x: Math.round(b.left), y: Math.round(b.top), w: Math.round(b.width), h: Math.round(b.height) }; };
    const hit = (a, b) => !!a && !!b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
    const tr = R(t), wrap = R(document.querySelector('.canvas-wrap'));
    const o = { text: t.textContent, toast: tr, bubble: R(document.querySelector('[data-testid="tutorial"]')), live: R(document.querySelector('.live-chip')), goalChip: R(document.querySelector('.goal-chip')) };
    o.onBubble = hit(tr, o.bubble); o.onLive = hit(tr, o.live); o.onGoal = hit(tr, o.goalChip);
    o.onTools = hit(tr, R(document.querySelector('.toolbar')));
    o.inCanvas = !!wrap && tr.y >= wrap.y && tr.y + tr.h <= wrap.y + wrap.h && tr.x >= 0 && tr.x + tr.w <= innerWidth;
    for (const id of ['tutorial-skip', 'tutorial-next']) {
      const b = document.querySelector('[data-testid="' + id + '"]'); if (!b) continue;
      const r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      o[id] = !!top && (b === top || b.contains(top)) && !hit(tr, R(b));
    }
    return o;
  });
  for (const [w, h] of [[390, 844], [844, 390], [1024, 768], [1440, 900]]) {
    const { ctx, page, problems, phone } = await open(browser, w, h, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('mos-2', { tutorial: true }); });
    const st = await toStep(page, phone, 7);
    check(st && st.index === 6 && st.target === 'run', w + '×' + h + ' mos-2: tutorial step 7/7 (运行测试) is on screen', st);
    await sleep(250);
    // N4: the toast of the report, made the way the player made it: a wire between two pins that are already connected
    const pa = await page.evaluate(() => SPICE.UI.debug.targetRect('pin:IN:A.P')), pb = await page.evaluate(() => SPICE.UI.debug.targetRect('pin:M1.G'));
    const A = [pa.x + pa.w / 2, pa.y + pa.h / 2], B = [pb.x + pb.w / 2, pb.y + pb.h / 2];
    if (phone) { await page.touchscreen.tap(A[0], A[1]); await sleep(250); await page.touchscreen.tap(B[0], B[1]); }
    else { await page.mouse.move(A[0], A[1]); await page.mouse.down(); await page.mouse.move((A[0] + B[0]) / 2, (A[1] + B[1]) / 2, { steps: 5 }); await page.mouse.move(B[0], B[1], { steps: 5 }); await page.mouse.up(); }
    await sleep(200);
    const t = await toastInfo(page);
    check(!!t && /已经连在一起/.test(t.text), 'wiring IN:A to M1.G again is refused with the toast 「这两个引脚已经连在一起了」', t && t.text);
    if (t) {
      check(!t.onBubble && t['tutorial-skip'] && t['tutorial-next'], 'the toast is clear of the bubble; 「关闭教程」 and 「跳过这一步」 stay uncovered', t);
      check(!t.onLive && !t.onGoal && !t.onTools && t.inCanvas, 'and clear of the status chip, the goal chip and the toolbar, inside the canvas area', t);
    }
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }
  for (const [w, h] of [[1440, 900], [390, 844]]) {
    const { ctx, page, problems } = await open(browser, w, h, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('gate-4'); });
    for (let i = 0; i < 4; i++) { await page.evaluate(() => document.querySelector('[data-testid="palette-NOT"]').click()); await sleep(60); }
    await sleep(100);
    const t = await toastInfo(page);
    const n = await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length);
    check(n === 3 && !!t && /3 个零件/.test(t.text), w + '×' + h + ' gate-4: the 4th part is refused with a toast', { n, text: t && t.text });
    if (t) check(!!t.live && t.live.w > 60 && !t.onLive && !t.onTools && t.inCanvas, 'the toast does not cover the status chip (' + JSON.stringify(t.live) + ')', t);
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }
  section('O-4: the undo toast still works and stays off 「运行测试」');
  {
    const { ctx, page, problems } = await open(browser, 390, 844, '?fast=1&nostory=1&unlockall=1');
    await page.evaluate(() => { const D = SPICE.UI.debug; D.gotoLevel('gate-4'); });
    await page.evaluate(() => document.querySelector('[data-testid="palette-NOT"]').click());
    await page.evaluate(() => document.querySelector('[data-testid="clear"]').click());
    await sleep(150);
    const t = await toastInfo(page);
    check(!!t && !t.onLive && !t.onTools && t.inCanvas, '清空 shows its toast clear of the status chip and the toolbar', t);
    await page.click('.toast button');
    check(await page.evaluate(() => SPICE.UI.debug.getCircuit().comps.length) === 1, '撤销 on the toast can be pressed and puts the part back');
    check(problems.length === 0, 'no console errors / warnings', problems.slice(0, 3));
    await ctx.close();
  }

  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log(failures.map(f => '  - ' + f).join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
