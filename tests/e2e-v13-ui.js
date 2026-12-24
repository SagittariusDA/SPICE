#!/usr/bin/env node
// SPICE：静电纪元 — v1.3 browser checks for the layout fixes of the v1.2 playtest (docs/NOTES-v13-fix-ui.md).
//   node build.js && node tests/e2e-v13-ui.js          (-v lists every check; SPICE_DIST=<file> another build)
// Plain node script like tests/e2e.js: exits non-zero when any check fails.
//   U1  a phone on its side (844×390): with the tutorial at its last step, 提示 opens and every 「看第 k 条提示」 can be
//       tapped: the bubble keeps off the hint card or gives way to it, the tutorial stays on its step, and the bubble is
//       back when the card is closed. Also in the long pseudo language, and with room to spare at 1440×900.
//   U2  phone headers: the level's number and its client are both readable on every level (two rows where needed)
//   U3  phones: no tutorial bubble lies on the 目标 chip, on any step of any level; also the first bubble in the
//       pseudo language
//   U4  the netlist's first line reads 「02 · 支线 1」 on a side level, never 2.1
//   U5  phone level list: once the list has moved, a solid strip is behind the three buttons of the corner
//   U6  a part dropped (touch, 44 px above the finger) or placed anywhere on a board with rails never lies on a rail
//       or its name; the lift itself is kept (tests/e2e-board.js B-2)
//   V   the version: v1.3, and the footer counts the levels from the data
// Fails on any console error, page error or network request that is not file:/data:/blob:.
// Screenshots: shots/v13-ui-*.png (SPICE_SHOTS=<dir> elsewhere).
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
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const p = path.join(SHOTS, 'v13-ui-' + name + '.png');
  await page.screenshot({ path: p });
  console.log('  shot ' + path.relative(ROOT, p));
}
async function open(browser, w, h, touch, lang) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch });
  const page = await ctx.newPage();
  const problems = [], label = w + 'x' + h + (lang ? ' ' + lang : '');
  page.on('console', m => { if (m.type() === 'error') problems.push(label + ' console.error: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  await page.goto(BASE + '?fast=1&unlockall=1&nostory=1&lang=' + (lang || 'zh-CN'));
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  const press = (sel, opt) => (touch ? page.tap(sel, opt) : page.click(sel, opt));
  const done = async () => { problems.forEach(p => check(false, p)); await ctx.close(); };
  return { ctx, page, press, done, label };
}
async function goto(page, id, tutorial) {
  await dbg(page, ([id, t]) => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.gotoLevel(id, { tutorial: t }); }, [id, !!tutorial]);
  await page.waitForSelector('[data-testid=level-screen]', { timeout: 5000 });
  await waitFor(page, id => SPICE.UI.debug.state().level === id, id);
  await sleep(250);
}
const domClick = (page, sel) => dbg(page, s => { const e = document.querySelector(s); if (!e || !e.getClientRects().length) return false; e.click(); return true; }, sel);
// walk the tutorial to its last step with 「下一步」 / 「跳过这一步」
async function toLastStep(page) {
  for (let g = 0; g < 14; g++) {
    const t = (await state(page)).tutorial;
    if (!t || t.index >= t.total - 1) return t;
    await domClick(page, '[data-testid=tutorial-next]');
    await waitFor(page, i => { const u = SPICE.UI.debug.state().tutorial; return !u || u.index > i; }, t.index, 4000);
    await sleep(120);
  }
  return (await state(page)).tutorial;
}
// the tutorial bubble: shown (not hidden with its layer), its rect, and whether it lies on the hint card / goal chip
const bubble = page => dbg(page, () => {
  const t = document.querySelector('[data-testid=tutorial]');
  if (!t || !t.getClientRects().length) return null;
  const R = e => e.getBoundingClientRect(), hit = (a, b) => a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
  const b = R(t), card = document.querySelector('[data-testid=hint-card]'), chip = document.querySelector('.goal-chip');
  const shown = getComputedStyle(t).visibility !== 'hidden';
  return { shown, rect: [b.left, b.top, b.right, b.bottom].map(Math.round),
    onCard: !!(card && !card.hidden && card.getClientRects().length && hit(b, R(card))),
    onChip: !!(chip && chip.getClientRects().length && hit(b, R(chip))) };
});

// ---------------------------------------------------------------- U1
async function u1(browser, w, h, touch, lang, ids) {
  for (const id of ids) {
    const o = await open(browser, w, h, touch, lang), page = o.page, tag = 'U1 ' + o.label + ' ' + id;
    try {
      await goto(page, id, true);
      const t0 = await toLastStep(page);
      if (!check(t0 && t0.index === t0.total - 1, tag + ': the tutorial is at its last step', t0)) continue;
      if (!(await dbg(page, () => { const e = document.querySelector('[data-testid=hint]'); return !!(e && e.getClientRects().length); }))) { await domClick(page, '.lv-tabs .tab-main'); await sleep(200); }
      await o.press('[data-testid=hint]', { timeout: 3000 });
      await sleep(300);
      const n = await dbg(page, id => SPICE.LEVELS.find(l => l.id === id).hints.length, id);
      let gaveWay = false;
      for (let k = 1; k <= n; k++) {
        const b = await bubble(page);
        check(!b || !b.shown || !b.onCard, tag + ': before hint ' + k + ' the bubble is not on the hint card', b);
        if (b && !b.shown) gaveWay = true;
        // a real tap or click in the middle of the button: it must reach the button, not a bubble lying over it
        let ok = true;
        try { await o.press('[data-testid=hint-next]', { timeout: 2500 }); } catch (e) { ok = false; }
        await sleep(350);
        const st = await state(page);
        check(ok && st.hintsShown === k, tag + ': 「看第 ' + k + ' 条提示」 can be pressed', { pressed: ok, hintsShown: st.hintsShown });
        check(st.tutorial && st.tutorial.index === t0.index, tag + ': the tutorial stays on its step', st.tutorial);
      }
      const b3 = await bubble(page);
      check(!b3 || !b3.shown || !b3.onCard, tag + ': with every hint shown the bubble is not on the card', b3);
      if (b3 && !b3.shown) gaveWay = true;
      await shot(page, 'u1-' + id + '-' + w + 'x' + h + (lang ? '-' + lang : '') + '-hints');
      if (w >= 1200) check(!gaveWay, tag + ': on a large screen the bubble stays in view beside the card');
      await domClick(page, '[data-testid=hint]');
      await sleep(350);
      const b4 = await bubble(page);
      check(b4 && b4.shown, tag + ': the bubble is in view again when the card is closed', b4);
      check((await state(page)).tutorial, tag + ': and the tutorial is still running');
    } catch (e) { check(false, tag + ' threw', String(e && e.stack || e)); }
    await o.done();
  }
}

// ---------------------------------------------------------------- U2
async function u2(browser, w, h) {
  const o = await open(browser, w, h, true), page = o.page, tag = 'U2 ' + o.label;
  try {
    const ids = await dbg(page, () => SPICE.LEVELS.map(l => l.id));
    const bad = [], two = [];
    for (const id of ids) {
      await dbg(page, id => SPICE.UI.debug.gotoLevel(id), id);
      await sleep(90);
      const m = await dbg(page, id => {
        const L = SPICE.LEVELS.find(l => l.id === id), c = document.querySelector('.lv-title .crumb'), parts = [...c.children];
        const hud = [...document.querySelectorAll('.hud button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
        const client = c.querySelector('[data-testid=crumb-client]');
        return { cut: parts.filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.textContent), client: client ? client.textContent : null, want: L.client,
          rows: new Set(parts.map(e => Math.round(e.getBoundingClientRect().top))).size,
          underHud: parts.some(e => { const r = e.getBoundingClientRect(); return hud.some(q => r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom); }),
          titleCut: (e => e.scrollWidth > e.clientWidth + 1)(document.querySelector('.lv-title h1')) };
      }, id);
      if (m.cut.length || m.underHud || (m.want && (!m.client || m.client.indexOf(m.want) < 0))) bad.push([id, m]);
      if (m.rows > 1) two.push(id);
    }
    check(bad.length === 0, tag + ': on all ' + ids.length + ' levels the number and the client are whole and clear of the corner buttons', bad.slice(0, 6));
    const anySide = await dbg(page, () => SPICE.LEVELS.some(l => l.parent && l.client));
    if (anySide && w <= 390) check(two.length > 0, tag + ': a long header takes two rows (the client under the number)', two.length);
    await dbg(page, () => { const l = SPICE.LEVELS.find(l => l.parent && l.client) || SPICE.LEVELS[1]; SPICE.UI.debug.gotoLevel(l.id); });
    await sleep(200);
    await shot(page, 'u2-header-' + w + 'x' + h);
  } catch (e) { check(false, tag + ' threw', String(e && e.stack || e)); }
  await o.done();
}

// ---------------------------------------------------------------- U3
async function u3(browser, w, h, lang, firstOnly) {
  const o = await open(browser, w, h, true, lang), page = o.page, tag = 'U3 ' + o.label;
  try {
    const ids = await dbg(page, () => SPICE.LEVELS.filter(l => (l.tutorial || []).length).map(l => l.id));
    const bad = [];
    let steps = 0, shotDone = false;
    for (const id of ids) {
      await goto(page, id, true);
      for (let g = 0; g < 14; g++) {
        const t = (await state(page)).tutorial;
        if (!t) break;
        await sleep(160);
        const b = await bubble(page);
        steps++;
        if (b && b.shown && b.onChip) bad.push(id + ' step ' + (t.index + 1));
        if (!shotDone && t.index === 0 && /s1$/.test(id)) { shotDone = true; await shot(page, 'u3-' + id + '-' + w + 'x' + h + (lang ? '-' + lang : '')); }
        if (firstOnly || t.index >= t.total - 1) break;
        await domClick(page, '[data-testid=tutorial-next]');
        if (!(await waitFor(page, i => { const u = SPICE.UI.debug.state().tutorial; return !u || u.index > i; }, t.index, 4000))) break;
      }
    }
    check(steps >= ids.length && bad.length === 0, tag + ': no tutorial bubble lies on the 目标 chip (' + steps + ' steps of ' + ids.length + ' levels)', bad);
  } catch (e) { check(false, tag + ' threw', String(e && e.stack || e)); }
  await o.done();
}

// ---------------------------------------------------------------- U4, V
async function u4(browser) {
  const o = await open(browser, 1440, 900, false), page = o.page;
  try {
    const rows = await dbg(page, () => SPICE.LEVELS.map(l => ({ id: l.id, side: l.side || 0, parent: l.parent || null, num: l.num, title: l.title,
      head: SPICE.toNetlist(l, { comps: [], wires: [] }).header.split('\n') })));
    const sides = rows.filter(r => r.parent);
    const pad = n => String(n).padStart(2, '0');
    const wrong = sides.filter(r => { const home = rows.find(x => x.id === r.parent); return r.head[0].indexOf(' ' + pad(home.num) + ' · 支线 ' + r.side + ' · ' + r.title) < 0 || /\d\.\d/.test(r.head[0]); });
    check(wrong.length === 0, 'U4: the netlist of every side level (' + sides.length + ') starts with 「<层级> 0n · 支线 k · <关名>」', wrong.slice(0, 4).map(r => r.head[0]));
    const mains = rows.filter(r => !r.parent).filter(r => r.head[0].indexOf(' ' + pad(r.num) + ' · ' + r.title) < 0);
    check(mains.length === 0, 'U4: a main level\'s first line is as before (「<层级> 0n · <关名>」)', mains.slice(0, 4).map(r => r.head[0]));
    if (sides.length) {
      await goto(page, sides[0].id, false);
      const shown = await dbg(page, () => document.querySelector('[data-testid=netlist]').textContent);
      const crumb = await dbg(page, () => document.querySelector('.lv-title .crumb-no').textContent);
      const no = crumb.replace(/^\S+\s+/, '');   // 「02 · 支线 1」
      check(shown.indexOf(no + ' · ' + sides[0].title) >= 0, 'U4: the 网表 panel shows the same number as the header (' + no + ')', shown.slice(0, 80));
      await shot(page, 'u4-netlist-' + sides[0].id);
    }
    section('V the version');
    await dbg(page, () => SPICE.UI.debug.showTitle());
    await page.waitForSelector('[data-testid=title-foot]');
    const foot = await page.textContent('[data-testid=title-foot]');
    const n = await dbg(page, () => ({ main: SPICE.MAIN_LEVELS.length, side: SPICE.LEVELS.length - SPICE.MAIN_LEVELS.length, v: SPICE.UI.version }));
    check(n.v === '1.3.0' && /v1\.3(?!\d)/.test(foot), 'V: SPICE.UI.version is 1.3.0 and the title footer says v1.3', [n.v, foot]);
    check(foot.indexOf('共 ' + n.main + ' 关主线') >= 0 && (n.side ? foot.indexOf(n.side + ' 关支线练习') >= 0 : !/支线/.test(foot)), 'V: the footer counts the levels of the build (' + n.main + ' + ' + n.side + ')', foot);
  } catch (e) { check(false, 'U4 / V threw', String(e && e.stack || e)); }
  await o.done();
}

// ---------------------------------------------------------------- U5
async function u5(browser, w, h, lang) {
  const o = await open(browser, w, h, true, lang), page = o.page, tag = 'U5 ' + o.label;
  try {
    await dbg(page, () => SPICE.UI.debug.showSelect());
    await page.waitForSelector('[data-testid=level-select]');
    await dbg(page, () => window.scrollTo(0, 0));
    await sleep(250);
    const strip = () => dbg(page, () => {
      const cs = getComputedStyle(document.querySelector('.select-screen'), '::before');
      const hud = [...document.querySelectorAll('.hud button')].filter(e => e.getClientRects().length).map(e => e.getBoundingClientRect());
      const R = e => e.getBoundingClientRect();
      // what lies under a corner button: text or buttons of the list (not of the page's own head, which keeps clear by its padding)
      const head = document.querySelector('.sel-head');
      const under = [...document.querySelectorAll('.select-screen button, .select-screen h2, .select-screen p, .select-screen .tier-stars')]
        .filter(e => !head.contains(e) && e.getClientRects().length).filter(e => { const r = R(e); return hud.some(q => r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom); }).length;
      const headUnder = [...head.children].filter(e => e.getClientRects().length).some(e => { const r = R(e); return hud.some(q => r.right > q.left && r.left < q.right && r.bottom > q.top && r.top < q.bottom); });
      return { pos: cs.position, opacity: Number(cs.opacity), solidTo: parseFloat(cs.height) * 0.82, bg: cs.backgroundImage, hudBottom: Math.max.apply(null, hud.map(q => q.bottom)), under, headUnder, y: Math.round(window.scrollY) };
    });
    const top = await strip();
    check(top.under === 0 && !top.headUnder, tag + ': at the top of the list nothing lies under the corner buttons', top);
    check(top.opacity === 0, tag + ': and there is no strip yet', top.opacity);
    const max = await dbg(page, () => document.documentElement.scrollHeight - innerHeight);
    let covered = 0, hidden = 0, n = 0;
    for (let y = 60; y <= max; y += 53) {
      await dbg(page, y => window.scrollTo(0, y), y);
      await sleep(170);
      const s = await strip();
      n++;
      if (s.under) covered++;
      if (s.pos === 'fixed' && s.opacity === 1 && s.solidTo >= s.hudBottom && /gradient/.test(s.bg) && !s.headUnder) hidden++;
      if (y === 60 + 53 * 8) await shot(page, 'u5-select-scrolled-' + w + 'x' + h + (lang ? '-' + lang : ''));
    }
    check(covered > 0, tag + ': scrolling, level chips do pass under the corner buttons (' + covered + ' of ' + n + ' positions)');
    check(hidden === n, tag + ': and a solid strip is behind the buttons at every one of them', hidden + ' / ' + n);
    await dbg(page, () => window.scrollTo(0, 0));
    await sleep(250);
    check((await strip()).opacity === 0, tag + ': back at the top the strip is gone');
  } catch (e) { check(false, tag + ' threw', String(e && e.stack || e)); }
  await o.done();
}

// ---------------------------------------------------------------- U6
const RAIL_KEEP = { VDD: [-150, -18, 150, 14], GND: [-24, -8, 64, 18] };   // the bar or symbol and its printed name (editor.js)
async function u6(browser) {
  const o = await open(browser, 390, 844, true), page = o.page;
  try {
    const ids = await dbg(page, () => SPICE.LEVELS.filter(l => l.rails === true).map(l => l.id));
    check(ids.length > 0, 'U6: there are levels with power rails', ids.length);
    let drops = 0;
    const bad = [];
    for (const id of ids) {
      await goto(page, id, false);
      const r = await dbg(page, ([id, KEEP]) => {
        const ed = SPICE.UI.debug.editor(), L = SPICE.LEVELS.find(l => l.id === id);
        const rails = ed.comps.filter(c => KEEP[c.type]).map(c => KEEP[c.type].map((v, i) => v + (i % 2 ? c.y : c.x)));
        const start = JSON.parse(JSON.stringify(SPICE.UI.debug.getCircuit()));
        let n = 0; const bad = [];
        for (const t of L.palette) for (let y = 20; y <= 580; y += 40) for (let x = 20; x <= 980; x += 40) {
          SPICE.UI.debug.setCircuit(start);
          const cid = ed.addComponent(t, { x, y });
          if (!cid) continue;
          const c = ed.comps.find(c => c.id === cid), g = SPICE.partGeom(t).rect, f = [c.x + g[0], c.y + g[1], c.x + g[2], c.y + g[3]];
          n++;
          if (rails.some(q => f[0] < q[2] && q[0] < f[2] && f[1] < q[3] && q[1] < f[3])) bad.push([t, x, y, c.x, c.y]);
        }
        SPICE.UI.debug.setCircuit(start);
        return { n, bad };
      }, [id, RAIL_KEEP]);
      drops += r.n;
      if (r.bad.length) bad.push([id, r.bad.slice(0, 3)]);
    }
    check(bad.length === 0, 'U6: a part dropped anywhere on a board with rails (' + drops + ' drops on ' + ids.length + ' levels) never lies on a rail or its name', bad.slice(0, 4));
    // a real finger: the ghost rides 44 px above it; released with the ghost on the 「VDD」 name
    const id = ids.includes('mos-5') ? 'mos-5' : ids[0];
    await goto(page, id, false);
    const type = await dbg(page, id => { const p = SPICE.LEVELS.find(l => l.id === id).palette; return p.includes('PMOS') ? 'PMOS' : p[0]; }, id);
    const at = await dbg(page, () => { const ed = SPICE.UI.debug.editor(), v = ed.comps.find(c => c.type === 'VDD'); return Object.assign({ wx: v.x - 130, wy: v.y }, ed.worldToClient(v.x - 130, v.y)); });
    const from = await dbg(page, t => { const b = document.querySelector('[data-testid=palette-' + t + ']').getBoundingClientRect(); return { x: b.left + b.width / 2, y: b.top + b.height / 2 }; }, type);
    const cdp = await page.context().newCDPSession(page);
    const send = (kind, pts) => cdp.send('Input.dispatchTouchEvent', { type: kind, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: 0 })) });
    const to = { x: at.x, y: at.y + 44 };
    await send('touchStart', [from]);
    for (let i = 1; i <= 10; i++) { await send('touchMove', [{ x: from.x + (to.x - from.x) * i / 10, y: from.y + (to.y - from.y) * i / 10 }]); await sleep(16); }
    const ghostOk = await waitFor(page, t => { const g = document.querySelector('[data-testid=palette-ghost]'); if (!g) return false; const r = g.getBoundingClientRect(); return Math.abs(r.left + r.width / 2 - t.x) < 3 && Math.abs(r.top + r.height / 2 - t.y) < 3; }, at, 1500);
    check(ghostOk, 'U6 touch: the ghost rides 44 px above the finger, here on the 「VDD」 name');
    await send('touchEnd', []);
    await sleep(250);
    const res = await dbg(page, ([KEEP, t]) => {
      const ed = SPICE.UI.debug.editor(), c = ed.comps.filter(c => c.type === t).pop(), v = ed.comps.find(c => c.type === 'VDD');
      if (!c || !v) return null;
      const g = SPICE.partGeom(t).rect, f = [c.x + g[0], c.y + g[1], c.x + g[2], c.y + g[3]], q = KEEP.VDD.map((k, i) => k + (i % 2 ? v.y : v.x));
      return { x: c.x, y: c.y, on: f[0] < q[2] && q[0] < f[2] && f[1] < q[3] && q[1] < f[3], n: SPICE.UI.debug.getCircuit().comps.length };
    }, [RAIL_KEEP, type]);
    check(res && res.n === 1, 'U6 touch: the drop places one ' + type, res);
    check(res && !res.on, 'U6 touch: it lands beside the rail, not on 「VDD」', res);
    check(res && Math.hypot(res.x - at.wx, res.y - at.wy) <= 160, 'U6 touch: and close to where the ghost was', [res, at]);
    await sleep(400);
    await shot(page, 'u6-' + id + '-drop-on-vdd-name');
  } catch (e) { check(false, 'U6 threw', String(e && e.stack || e)); }
  await o.done();
}

(async () => {
  const browser = await chromium.launch();
  try {
    const probe = await open(browser, 1440, 900, false);
    const has = await dbg(probe.page, () => ({ s1: SPICE.LEVELS.some(l => l.id === 'mos-3s1' && (l.tutorial || []).length), }));
    await probe.ctx.close();
    const u1ids = has.s1 ? ['mos-3s1', 'mos-3'] : ['mos-3', 'mos-2'];
    section('U1 the tutorial bubble and the hint card');
    await u1(browser, 844, 390, true, '', u1ids);
    await u1(browser, 844, 390, true, 'xx-pseudo', u1ids.slice(0, 1));
    await u1(browser, 390, 844, true, '', u1ids.slice(0, 1));
    await u1(browser, 1440, 900, false, '', u1ids.slice(0, 1));
    section('U2 phone headers');
    await u2(browser, 390, 844);
    await u2(browser, 360, 740);
    section('U3 the tutorial bubble and the 目标 chip');
    await u3(browser, 390, 844, '', false);
    await u3(browser, 360, 740, '', true);
    await u3(browser, 390, 844, 'xx-pseudo', true);
    section('U4 the netlist\'s first line');
    await u4(browser);
    section('U5 phone level list');
    await u5(browser, 390, 844, '');
    await u5(browser, 360, 740, 'xx-pseudo');
    section('U6 parts and the power rails');
    await u6(browser);
  } finally { await browser.close(); }
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  if (failed) failures.forEach(f => console.log('  - ' + f));
  process.exit(failed ? 1 : 0);
})();
