#!/usr/bin/env node
// SPICE：静电纪元 — v1.2 side levels (支线练习关, docs/CONTRACT.md §13) in the browser.
//   node build.js && node tests/e2e-side.js          the game's own side levels; when the build has none, the
//                                                    fixture build (dist/SPICE-fixtures.html, built on the spot)
//   node tests/e2e-side.js --fixtures                the fixture build, whatever the game has
//   SPICE_DIST=<file> node tests/e2e-side.js         another build        (-v lists every check)
// Nothing here names a side level: the script reads SPICE.LEVELS and picks its cases (a home with two side
// levels, a home that ends its tier, a side level with no fact …), so it runs on the fixtures and on the real ones.
//   A  data: LEVELS / MAIN_LEVELS / sideLevelsOf
//   B  level list: side nodes under their home, locked and open, stars, the header's counts; mouse, touch, keyboard;
//      360–1440 px wide, portrait and landscape
//   C  a v1.1 save (16 main levels, no side level in it) loads unchanged; 「继续游戏」 goes to the main path
//   D  the home's result card: the 支线练习 block and its link; two buttons in the row; the card holds still
//   E  a side level: the header, the 任务 panel, no scene; 下一关 → the next side level, then the main path
//   F  the scenes of the main path are not moved by side levels
//   G  the end card (支线 a / b), the 说明 sentence, ?unlockall=1, ?level=<side>
// Standalone Playwright script like tests/e2e.js: exits non-zero when any check fails.
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const NORMAL = path.join(ROOT, 'dist', 'SPICE-MVP.html');
const FIXTURES = path.join(ROOT, 'dist', 'SPICE-fixtures.html');
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
const FORCE_FIXTURES = process.argv.includes('--fixtures');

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
const POSITION = /左边|右边|上面|下面|上方|下方|左侧|右侧|顶部|底部|旁边|左上|右上|左下|右下/;
let BASE = '';
async function shot(page, name) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const p = path.join(SHOTS, 'side-' + name + '.png');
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
// a page on the title screen. save: a spice.save.v1 object put in place before the game loads (first load only)
async function open(browser, w, h, touch, flags, label, save) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touch, isMobile: !!touch });
  const page = await ctx.newPage();
  watch(page, label || (w + 'x' + h));
  if (save) {
    await page.addInitScript(s => { if (!sessionStorage.getItem('__seeded')) { sessionStorage.setItem('__seeded', '1'); localStorage.setItem('spice.save.v1', s); } }, JSON.stringify(save));
  }
  await page.goto(BASE + (flags ? '?' + flags : ''));
  await page.waitForSelector(T('start'));
  return { ctx, page };
}
const press = (page, touch, sel) => (touch ? page.tap(sel) : page.click(sel));
const goto = async (page, id, opts) => { await page.evaluate(([id, o]) => { SPICE.UI.debug.gotoLevel(id, o || undefined); }, [id, opts || null]); await sleep(300); };
// pass the level on screen with its reference circuit, through the 「运行测试」 button; → the result card is up
async function passHere(page, touch) {
  await page.evaluate(() => { const st = SPICE.UI.debug.state(), l = SPICE.LEVELS.find(x => x.id === st.level); SPICE.UI.debug.setCircuit(l.mode === 'stage' ? SPICE.Stage.circuitOf(l.solution) : structuredClone(l.solution)); });
  await sleep(60);
  await press(page, touch, T('run'));
  return waitFor(page, () => !!document.querySelector('[data-testid=result-pass]'), null, 6000);
}
// click through whatever dialogue is up; → how many scenes' worth of lines were shown
async function skipDialogue(page, touch) {
  let n = 0;
  for (let k = 0; k < 12; k++) {
    const d = (await state(page)).dialogue;
    if (!d) { await sleep(250); if (!(await state(page)).dialogue) break; continue; }
    n += d.total;
    await press(page, touch, T('dialogue-skip'));
    await sleep(350);
  }
  return n;
}
// a save: the given levels passed (3 stars), the story seen up to them (so that no scene plays unless asked)
function saveWith(game, ids, extra) {
  const done = {}, seen = { prologue: true };
  ids.forEach(id => { done[id] = { stars: 3, metrics: null }; });
  game.main.forEach(l => { seen['lvl:' + l.id + ':before'] = true; seen['lvl:' + l.id + ':after'] = true; seen['tut:' + l.id] = true; });
  game.all.forEach(l => { seen['tut:' + l.id] = true; });
  game.tiers.forEach(t => { seen['tier:' + t + ':intro'] = true; seen['tier:' + t + ':outro'] = true; });
  return Object.assign({ version: 1, done, circuits: {}, seen, hints: {}, settings: { sound: false, textSpeed: 'instant' } }, extra || {});
}

async function main() {
  // ---- which build
  let dist = process.env.SPICE_DIST || NORMAL;
  const browser = await chromium.launch();
  const readGame = async file => {
    const page = await browser.newPage({ locale: 'zh-CN' });
    await page.goto(pathToFileURL(file).href + '?fast=1&nostory=1');
    await page.waitForFunction(() => window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS);
    const g = await page.evaluate(() => {
      const brief = l => ({ id: l.id, tier: l.tier, num: l.num, side: l.side == null ? null : l.side, parent: l.parent == null ? null : l.parent, title: l.title, unlocks: l.unlocks || null,
        fact: l.fact || '', client: l.client || '', brief: l.brief || '', mode: l.mode, palette: l.palette || [], before: (l.dialogueBefore || []).length, after: (l.dialogueAfter || []).length, tutorial: (l.tutorial || []).length });
      return { all: SPICE.LEVELS.map(brief), main: (SPICE.MAIN_LEVELS || []).map(brief), hasApi: Array.isArray(SPICE.MAIN_LEVELS) && typeof SPICE.sideLevelsOf === 'function',
        sidesOf: Object.fromEntries(SPICE.LEVELS.map(l => [l.id, typeof SPICE.sideLevelsOf === 'function' ? SPICE.sideLevelsOf(l.id).map(x => x.id) : []])),
        tiers: SPICE.TIERS.map(t => t.id), tierNames: Object.fromEntries(SPICE.TIERS.map(t => [t.id, t.name])) };
    });
    await page.close();
    return g;
  };
  if (!process.env.SPICE_DIST) {
    let useFixtures = FORCE_FIXTURES;
    if (!useFixtures) {
      if (!fs.existsSync(NORMAL)) { console.log('dist/SPICE-MVP.html is missing: run node build.js first'); process.exit(1); }
      const g = await readGame(NORMAL);
      if (!g.all.some(l => l.side != null)) { useFixtures = true; console.log('the game has no side levels yet: testing the fixture side levels (tests/fixtures/side-levels/)'); }
    }
    if (useFixtures) { require(path.join(ROOT, 'build.js')).build({ fixtures: true, quiet: true }); dist = FIXTURES; }
  }
  BASE = pathToFileURL(dist).href;
  const game = await readGame(dist);
  const byId = Object.fromEntries(game.all.map(l => [l.id, l]));
  const sides = game.all.filter(l => l.side != null);
  const homes = game.main.filter(l => game.sidesOf[l.id].length);
  console.log('build: ' + path.relative(ROOT, dist) + '  (' + game.main.length + ' main levels, ' + sides.length + ' side levels under ' + homes.length + ' homes; load ' + loadavg() + ')');
  const mainIdx = id => game.main.findIndex(l => l.id === id);
  const mainsThrough = id => game.main.slice(0, mainIdx(id) + 1).map(l => l.id);
  const nextMainOf = id => game.main[mainIdx(id) + 1] || null;
  // the cases
  const H = homes.find(l => game.sidesOf[l.id].length >= 2 && nextMainOf(l.id)) || homes.find(l => nextMainOf(l.id)) || homes[0];
  const HT = homes.find(l => { const n = nextMainOf(l.id); return n && n.tier !== l.tier; }) || null;   // a home that ends its tier
  const noFact = sides.find(l => !l.fact) || null;

  try {
    // ------------------------------------------------------------------------------------------ A
    section('A: data');
    check(game.hasApi, 'SPICE.MAIN_LEVELS and SPICE.sideLevelsOf exist');
    check(sides.length > 0 && !!H, 'the build has side levels (and a home that is not the last main level)', sides.length);
    if (!sides.length || !H) throw new Error('no side levels in this build');
    check(game.main.every(l => l.side == null && l.parent == null) && game.main.length + sides.length === game.all.length, 'MAIN_LEVELS = the levels that are not side levels');
    check(game.main.map(l => l.id).join() === game.all.filter(l => l.side == null).map(l => l.id).join(), 'MAIN_LEVELS keeps the order of LEVELS');
    {
      const bad = sides.filter(l => {
        const p = byId[l.parent];
        return !p || p.side != null || l.id !== l.parent + 's' + l.side || l.tier !== p.tier || Math.abs(l.num - (p.num + l.side / 10)) > 1e-9 || l.unlocks || l.before || l.after;
      });
      check(!bad.length, 'every side level: parent is a main level, id = parent + s + side, the parent\'s tier, num = parent num + side / 10, unlocks nothing, no dialogue', bad.map(l => l.id));
      const order = game.all.map(l => l.id), want = [];
      game.main.forEach(l => { want.push(l.id); game.sidesOf[l.id].forEach(id => want.push(id)); });
      check(order.join() === want.join(), 'LEVELS: every main level is followed by its side levels, in order', order);
      check(sides.every(l => l.client && l.brief), 'every side level has a client and a brief', sides.filter(l => !(l.client && l.brief)).map(l => l.id));
      check(sides.every(l => game.sidesOf[l.id].length === 0), 'sideLevelsOf(a side level) is empty');
    }

    // ------------------------------------------------------------------------------------------ B
    section('B: the level list');
    // fresh save: every side node is there, under its home, locked
    {
      const { ctx, page } = await open(browser, 1440, 900, false, 'fast=1&nostory=1', 'B-fresh');
      await page.click(T('open-levels'));
      await page.waitForSelector(T('level-select'));
      const r = await page.evaluate(() => SPICE.LEVELS.map(l => {
        const b = document.querySelector('[data-testid="level-' + l.id + '"]');
        const cell = b && b.closest('.lvl-cell');
        return { id: l.id, there: !!b, disabled: !!b && b.disabled, side: !!b && b.classList.contains('side-btn'), home: cell ? cell.querySelector('.lvl-btn').getAttribute('data-testid') : null,
          below: cell && b.classList.contains('side-btn') ? b.getBoundingClientRect().top >= cell.querySelector('.lvl-btn').getBoundingClientRect().bottom - 1 : null,
          label: b ? b.getAttribute('aria-label') : '', opacity: b ? +getComputedStyle(b).opacity : 1 };
      }));
      check(r.every(x => x.there), 'one node per level, main and side (level-<id>)', r.filter(x => !x.there).map(x => x.id));
      const sr = r.filter(x => byId[x.id].side != null);
      check(sr.every(x => x.side && x.home === 'level-' + byId[x.id].parent && x.below), 'every side node sits in its home\'s cell, under the home\'s chip', sr.filter(x => !(x.side && x.home === 'level-' + byId[x.id].parent && x.below)));
      check(sr.every(x => x.disabled && x.opacity < 1 && /未解锁/.test(x.label)), 'fresh save: every side node is locked, dim, and says so to a screen reader', sr.filter(x => !(x.disabled && x.opacity < 1)).map(x => x.id));
      check(r.filter(x => !x.disabled).map(x => x.id).join() === game.main[0].id, 'fresh save: only the first main level is open');
      const st = await state(page);
      check(st.unlocked.join() === game.main[0].id, 'debug.state().unlocked agrees', st.unlocked);
      const head = await page.evaluate(() => ({ total: document.querySelector('.sel-head .total').textContent, side: (document.querySelector('[data-testid=side-total]') || {}).textContent || '', intro: document.querySelector('.sel-intro').textContent }));
      check(head.total === '★ 0 / ' + game.main.length * 3, 'the header counts the main path\'s stars: ★ 0 / ' + game.main.length * 3, head.total);
      check(head.side === '支线 ★ 0 / ' + sides.length * 3, 'and the side levels\' stars apart: 支线 ★ 0 / ' + sides.length * 3, head.side);
      check(/支线/.test(head.intro) && !POSITION.test(head.intro), 'the list\'s intro says what 支线 means, with no screen-position word', head.intro);
      await ctx.close();
    }
    // the homes up to H passed, H's first side level passed with 2 stars: open / locked, stars, layout on four screens
    {
      const firstSide = game.sidesOf[H.id][0];
      const save = saveWith(game, mainsThrough(H.id));
      save.done[firstSide] = { stars: 2, metrics: null };
      for (const [w, h, touch] of [[1440, 900, 0], [390, 844, 1], [844, 390, 1], [360, 740, 1]]) {
        const tag = w + '×' + h;
        const { ctx, page } = await open(browser, w, h, touch, 'fast=1&nostory=1', 'B-' + tag, save);
        await press(page, touch, T('open-levels'));
        await page.waitForSelector(T('level-select'));
        await sleep(150);
        const r = await page.evaluate(() => {
          const out = { nodes: [], sx: document.documentElement.scrollWidth - window.innerWidth };
          SPICE.LEVELS.forEach(l => {
            const b = document.querySelector('[data-testid="level-' + l.id + '"]'), q = b.getBoundingClientRect();
            const name = b.querySelector('.name');
            out.nodes.push({ id: l.id, side: l.side != null, disabled: b.disabled, x: q.left, y: q.top + window.scrollY, w: q.width, h: q.height, stars: b.querySelectorAll('.stars .on, .stars .lit, .stars [data-on="1"]').length,
              starsLabel: (b.querySelector('.stars') || { getAttribute: () => null }).getAttribute('aria-label'), tab: b.tabIndex, nameW: name ? name.getBoundingClientRect().width : 0 });
          });
          return out;
        });
        const n = id => r.nodes.find(x => x.id === id);
        const open_ = r.nodes.filter(x => x.side && !x.disabled).map(x => x.id);
        const wantOpen = sides.filter(l => mainIdx(l.parent) <= mainIdx(H.id)).map(l => l.id);
        if (w === 1440) {
          check(open_.join() === wantOpen.join(), 'with the main path passed through ' + H.id + ': exactly the side levels of passed homes are open', { open: open_, want: wantOpen });
          check(n(firstSide).starsLabel === '2 星', 'a passed side level shows its stars (2 星)', n(firstSide).starsLabel);
          const nx = nextMainOf(H.id);
          check(!n(nx.id).disabled, 'the next main level (' + nx.id + ') is open although ' + H.id + '\'s other side levels are not passed');
        }
        const sn = r.nodes.filter(x => x.side);
        check(r.sx <= 0, tag + ': the level list does not scroll sideways', r.sx);
        check(sn.every(x => x.x >= 0 && x.x + x.w <= w + 0.5), tag + ': every side node is inside the screen', sn.filter(x => !(x.x >= 0 && x.x + x.w <= w + 0.5)).map(x => x.id));
        check(sn.every(x => x.h >= 40 && x.w >= 100), tag + ': every side node is at least 40 px tall and 100 px wide (a finger fits)', sn.filter(x => !(x.h >= 40 && x.w >= 100)).map(x => [x.id, x.w, x.h]));
        const overlap = [];
        r.nodes.forEach((a, i) => r.nodes.forEach((b, j) => { if (j > i && a.x < b.x + b.w - 0.5 && b.x < a.x + a.w - 0.5 && a.y < b.y + b.h - 0.5 && b.y < a.y + a.h - 0.5) overlap.push(a.id + '/' + b.id); }));
        check(!overlap.length, tag + ': no two level nodes overlap', overlap.slice(0, 5));
        await page.evaluate(id => document.querySelector('[data-testid="level-' + id + '"]').scrollIntoView({ block: 'center' }), firstSide);
        await sleep(120);
        await shot(page, 'select-' + w + 'x' + h);
        // enter a side level: mouse or touch
        await press(page, touch, T('level-' + firstSide));
        await sleep(350);
        const st = await state(page);
        check(st.screen === 'level' && st.level === firstSide, tag + ': a ' + (touch ? 'tap' : 'click') + ' on an open side node enters that side level', st.level);
        check(!st.dialogue, tag + ': and no dialogue starts');
        if (w === 1440 || w === 390) await shot(page, 'level-' + w + 'x' + h);
        await ctx.close();
      }
      // keyboard: Tab reaches the side nodes right after their home, Enter enters; a locked one is skipped
      const { ctx, page } = await open(browser, 1280, 800, false, 'fast=1&nostory=1', 'B-keys', save);
      await page.click(T('open-levels'));
      await page.waitForSelector(T('level-select'));
      await page.focus(T('level-' + H.id));
      const seq = [];
      for (let k = 0; k < game.sidesOf[H.id].length + 1; k++) { await page.keyboard.press('Tab'); seq.push(await page.evaluate(() => document.activeElement.getAttribute('data-testid'))); }
      const wantSeq = game.sidesOf[H.id].map(id => 'level-' + id).concat('level-' + nextMainOf(H.id).id);
      check(seq.join() === wantSeq.join(), 'keyboard: Tab goes from ' + H.id + ' through its side levels, then to the next main level', seq);
      const ring = await page.evaluate(id => { const b = document.querySelector('[data-testid="level-' + id + '"]'); b.focus(); const cs = getComputedStyle(b); return b.matches(':focus-visible') ? cs.outlineStyle + ' ' + cs.outlineWidth : 'no focus-visible'; }, game.sidesOf[H.id][0]);
      await page.focus(T('level-' + H.id)); await page.keyboard.press('Tab');
      const ring2 = await page.evaluate(() => { const cs = getComputedStyle(document.activeElement); return cs.outlineStyle + ' ' + parseFloat(cs.outlineWidth); });
      check(/solid [1-9]/.test(ring2), 'keyboard: the focused side node shows a focus ring', ring2 + ' / ' + ring);
      await page.keyboard.press('Enter');
      await sleep(350);
      check((await state(page)).level === game.sidesOf[H.id][0], 'keyboard: Enter on a side node enters it', (await state(page)).level);
      // a locked side node takes no click and is not a tab stop
      const lockedSide = sides.find(l => mainIdx(l.parent) > mainIdx(H.id));
      if (lockedSide) {
        await page.evaluate(() => SPICE.UI.debug.showSelect());
        await page.evaluate(id => document.querySelector('[data-testid="level-' + id + '"]').click(), lockedSide.id);
        await sleep(200);
        check((await state(page)).screen === 'select', 'a locked side node (' + lockedSide.id + ') does nothing when pressed');
      } else console.log('  note: no locked side level after ' + H.id + ' in this build: the locked-press check is skipped');
      await ctx.close();
    }

    // ------------------------------------------------------------------------------------------ C
    section('C: a v1.1 save');
    {
      // what v1.1 wrote: main levels only, with metrics, a saved board, revealed hints, the settings of v1.1
      const through = game.main[Math.min(game.main.length - 2, Math.max(1, mainIdx(H.id)))].id;
      const old = { version: 1, done: {}, circuits: {}, seen: { prologue: true }, hints: {}, settings: { sound: false, textSpeed: 'fast' } };
      mainsThrough(through).forEach((id, i) => { old.done[id] = { stars: 1 + (i % 3), metrics: { parts: i, cost: i, delay: 1 } }; old.seen['lvl:' + id + ':before'] = true; old.seen['lvl:' + id + ':after'] = true; });
      game.tiers.forEach(t => { old.seen['tier:' + t + ':intro'] = true; });
      old.circuits[game.main[0].id] = { comps: [], wires: [{ id: 'w1', a: { comp: 'IN:A', pin: 'P' }, b: { comp: 'OUT:Y', pin: 'P' } }] };
      old.hints[game.main[1].id] = 2;
      const { ctx, page } = await open(browser, 1280, 800, false, 'fast=1', 'C-old', old);
      const st = await state(page);
      const hintStats = { total: { hints: 2, answers: 0 }, tiers: {} };
      for (const tier of game.tiers) hintStats.tiers[tier] = { hints: tier === game.main[1].tier ? 2 : 0, answers: 0 };
      const migrated = { ...old, drafts: {}, resumeSide: null, settings: { ...old.settings, master: 85, music: 55, effects: 85, resolution: 'auto' }, hintStats };
      check(require('node:util').isDeepStrictEqual(st.save, migrated), 'v1 progress and preferences survive, new settings default and old hint counts carry over', { got: st.save, want: migrated });
      check(await page.evaluate(() => /继续游戏/.test(document.querySelector('[data-testid=start]').textContent)), 'the title offers 「继续游戏」');
      const wantOpen = game.all.filter(l => (l.side == null ? mainIdx(l.id) <= mainIdx(through) + 1 : mainIdx(l.parent) <= mainIdx(through))).map(l => l.id);
      check(st.unlocked.join() === wantOpen.join(), 'open levels: the main path as before, plus the side levels of the homes already passed', { got: st.unlocked, want: wantOpen });
      await page.click(T('start'));
      await sleep(400);
      await skipDialogue(page, false);
      const s2 = await state(page);
      const nx = nextMainOf(through);
      check(s2.level === nx.id, '「继续游戏」 goes to the next level of the main path (' + nx.id + '), not to a side level', s2.level);
      await ctx.close();
      // all main levels passed, no side level: the title's 继续游戏 still ends on the level list (nothing left on the main path)
      const all = saveWith(game, game.main.map(l => l.id), { seen: Object.assign(saveWith(game, []).seen, { epilogue: true }) });
      const o2 = await open(browser, 1280, 800, false, 'fast=1', 'C-all', all);
      await o2.page.click(T('start'));
      await sleep(400);
      const s3 = await state(o2.page);
      check(s3.screen === 'select', 'every main level passed and no side level: 「继续游戏」 opens the level list (side levels are never "the next level")', s3.screen + ' ' + s3.level);
      const note = await o2.page.evaluate(() => (document.querySelector('[data-testid=ending-note]') || {}).textContent || '');
      check(note.indexOf('全部 ' + game.main.length * 3 + ' 颗星都拿到了') >= 0, 'the list\'s closing note counts the main path only (全部 ' + game.main.length * 3 + ' 颗星)', note);
      await o2.ctx.close();
    }

    // ------------------------------------------------------------------------------------------ D
    section('D: the home\'s result card');
    {
      const nSides = game.sidesOf[H.id].length;
      for (const [w, h, touch] of [[1440, 900, 0], [390, 844, 1], [360, 740, 1], [844, 390, 1]]) {
        const tag = w + '×' + h;
        const { ctx, page } = await open(browser, w, h, touch, 'fast=1&nostory=1', 'D-' + tag, saveWith(game, mainsThrough(H.id).slice(0, -1)));
        await goto(page, H.id);
        check(await passHere(page, touch), tag + ': ' + H.id + ' passes and its result card shows');
        await sleep(250);
        const r = await page.evaluate(() => new Promise(done => {
          const c = document.querySelector('[data-testid=result-pass] .res-card'), a = c.querySelector('.res-actions'), cue = c.querySelector('[data-testid=result-more]');
          const blk = c.querySelector('[data-testid=result-practice]'), link = c.querySelector('[data-testid=practice]');
          let n = 0, flips = 0, last = cue ? cue.hidden : true; const hs = new Set(), cls = new Set();
          const tick = () => {
            if (cue && cue.hidden !== last) { flips++; last = cue.hidden; }
            hs.add(Math.round(a.getBoundingClientRect().height)); cls.add(c.className);
            if (++n < 30) return requestAnimationFrame(tick);
            const btns = [].filter.call(a.querySelectorAll('button'), x => !x.hidden && x !== cue).map(x => x.getAttribute('data-testid'));
            const lr = link ? link.getBoundingClientRect() : null;
            done({ flips, rowH: [...hs], classes: cls.size, btns, block: blk ? blk.textContent : null, link: link ? link.textContent : null, linkBox: lr ? [lr.width, lr.height] : null,
              inRow: !!(link && a.contains(link)), order: [].map.call(c.querySelectorAll('.res-block'), b => b.className.replace('res-block ', '')),
              cue: cue ? cue.textContent : '', sx: c.scrollWidth - c.clientWidth, next: c.querySelector('[data-testid=next]').textContent, focus: document.activeElement.getAttribute('data-testid') });
          };
          requestAnimationFrame(tick);
        }));
        check(r.block != null && r.block.indexOf('支线练习（' + nSides + ' 关）') >= 0, tag + ': the card has a 支线练习 block that says how many (' + nSides + ' 关)', r.block);
        check(r.link === '去练习' && !r.inRow, tag + ': with a link 「去练习」 inside the block, not in the row of buttons', r);
        check(r.btns.join() === 'retry,next', tag + ': the row still has two buttons: 再优化一次, 下一关', r.btns);
        check(r.linkBox && r.linkBox[1] >= 40 && r.linkBox[0] >= 44, tag + ': the link is at least 44 × 40 px', r.linkBox);
        check(r.flips === 0 && r.rowH.length === 1 && r.classes === 1 && r.sx <= 0, tag + ': over 30 frames the card holds still (no cue flip, one row height, no sideways scroll)', { flips: r.flips, rowH: r.rowH, classes: r.classes, sx: r.sx });
        check(r.next === '下一关' && r.focus === 'next', tag + ': 下一关 keeps the focus (Enter goes on along the main path)', r);
        check(!POSITION.test(r.block || ''), tag + ': the block uses no screen-position word', r.block);
        if (H.unlocks) check(r.order.indexOf('res-practice') === r.order.indexOf('res-unlock') + 1, tag + ': the block follows the 新零件 block', r.order);
        if (/更多|还有/.test(r.cue) && w === 844) check(/支线练习/.test(r.cue) || /更多/.test(r.cue), tag + ': the cue names 支线练习 among what is further down', r.cue);
        await page.evaluate(() => { const b = document.querySelector('[data-testid=result-practice]'); b.scrollIntoView({ block: 'center' }); });
        await sleep(150);
        await shot(page, 'result-home-' + w + 'x' + h);
        // the link: on to the home's first side level
        await press(page, touch, T('practice'));
        await sleep(400);
        const st = await state(page);
        check(st.level === game.sidesOf[H.id][0] && !st.result, tag + ': the link opens the first side level (' + game.sidesOf[H.id][0] + ')', st.level);
        if (w === 1440) {
          // keyboard: the link is a tab stop of the card
          await page.evaluate(() => SPICE.UI.debug.showSelect());
          await goto(page, H.id);
          await passHere(page, false);
          await sleep(200);
          const stops = [];
          for (let k = 0; k < 6; k++) { await page.keyboard.press('Tab'); stops.push(await page.evaluate(() => document.activeElement.getAttribute('data-testid'))); }
          check(stops.includes('practice') && stops.every(s => ['practice', 'retry', 'next'].includes(s)), 'keyboard: Tab stays in the card and reaches the link (practice, retry, next)', stops);
          await page.focus(T('practice'));
          await page.keyboard.press('Enter');
          await sleep(400);
          check((await state(page)).level === game.sidesOf[H.id][0], 'keyboard: Enter on the link opens the side level');
          // one side level passed: the link reads 接着练习 and goes to the next one; all passed: 再玩一遍
          await passHere(page, false);
          await page.evaluate(() => SPICE.UI.debug.showSelect());
          await goto(page, H.id);
          await passHere(page, false);
          const l2 = await page.evaluate(() => document.querySelector('[data-testid=practice]').textContent);
          if (nSides >= 2) {
            check(l2 === '接着练习', 'one of ' + nSides + ' side levels passed: the link reads 「接着练习」', l2);
            await page.click(T('practice'));
            await sleep(400);
            check((await state(page)).level === game.sidesOf[H.id][1], 'and opens the first side level not yet passed', (await state(page)).level);
          } else check(l2 === '再玩一遍', 'the only side level passed: the link reads 「再玩一遍」', l2);
        }
        await ctx.close();
      }
      // a main level without side levels has no such block
      const plain = game.main.find(l => !game.sidesOf[l.id].length);
      if (plain) {
        const { ctx, page } = await open(browser, 1280, 800, false, 'fast=1&nostory=1&unlockall=1', 'D-plain');
        await goto(page, plain.id);
        await passHere(page, false);
        check(!(await page.$(T('result-practice'))), 'a main level without side levels (' + plain.id + ') has no 支线练习 block');
        await ctx.close();
      }
    }

    // ------------------------------------------------------------------------------------------ E
    section('E: a side level, and where 下一关 goes');
    {
      const list = game.sidesOf[H.id], nx = nextMainOf(H.id);
      const { ctx, page } = await open(browser, 1280, 800, false, 'fast=1&nostory=1', 'E', saveWith(game, mainsThrough(H.id)));
      await goto(page, list[0]);
      const L0 = byId[list[0]];
      const head = await page.evaluate(() => ({ crumb: document.querySelector('.lv-title .crumb').textContent, title: document.querySelector('.lv-title h1').textContent,
        who: document.querySelector('.p-info .who') ? document.querySelector('.p-info .who').textContent : '', info: document.querySelector('.p-info').textContent,
        pal: [].map.call(document.querySelectorAll('.palette .pal-btn'), b => b.getAttribute('data-testid').slice(8)) }));
      const no = String(H.num).padStart(2, '0') + ' · 支线 ' + L0.side;
      check(head.crumb.indexOf(game.tierNames[L0.tier] + ' ' + no) === 0 && head.crumb.indexOf('委托：' + L0.client) > 0, 'the header reads 「' + game.tierNames[L0.tier] + ' ' + no + '  委托：' + L0.client + '」', head.crumb);
      check(head.title === L0.title, 'with the side level\'s title', head.title);
      check(head.info.indexOf(L0.client) >= 0 && head.info.indexOf(L0.brief) >= 0, 'the 任务 panel shows the client and the brief from the text');
      check(head.pal.join() === L0.palette.join(), 'the 零件栏 holds the side level\'s parts', head.pal);
      // 下一关 along the side levels, then to the main path
      for (let i = 0; i < list.length; i++) {
        const here = byId[list[i]], want = i + 1 < list.length ? list[i + 1] : nx.id;
        check(await passHere(page, false), list[i] + ': passes with its reference, the result card shows');
        await sleep(200);
        const card = await page.evaluate(() => { const c = document.querySelector('[data-testid=result-pass] .res-card'); return { k: c.querySelector('.res-top .k').textContent, next: c.querySelector('[data-testid=next]').textContent,
          blocks: [].map.call(c.querySelectorAll('.res-block'), b => b.className.replace('res-block ', '')), stars: c.querySelector('.res-stars').getAttribute('aria-label'), cue: !!c.querySelector('[data-testid=result-more]') }; });
        check(card.k.indexOf('支线 ' + here.side) > 0 && card.k.indexOf(here.title) > 0, list[i] + ': the card is headed with 支线 ' + here.side + ' and the title', card.k);
        check(card.stars === '3 星', list[i] + ': the reference earns 3 stars', card.stars);
        check(card.next === '下一关', list[i] + ': the button reads 下一关', card.next);
        check(!card.blocks.includes('res-unlock') && !card.blocks.includes('res-practice'), list[i] + ': no 新零件 block and no 支线练习 block on a side level\'s card', card.blocks);
        check(card.blocks.includes('res-fact') === !!here.fact, list[i] + ': the 历史档案 block is there ' + (here.fact ? '(the level has a fact)' : 'only with a fact (this level has none)'), card.blocks);
        if (i === 0) await shot(page, 'result-side');
        await page.click(T('next'));
        await sleep(450);
        const st = await state(page);
        check(st.level === want && !st.result, list[i] + ': 下一关 → ' + want + (i + 1 < list.length ? ' (the next side level of the same home)' : ' (the main level after the home)'), st.level);
      }
      const st = await state(page);
      check(list.every(id => st.save.done[id] && st.save.done[id].stars === 3), 'the side levels\' stars are saved', list.map(id => st.save.done[id]));
      await page.evaluate(() => SPICE.UI.debug.showSelect());
      const tot = await page.evaluate(() => ({ main: document.querySelector('.sel-head .total').textContent, side: document.querySelector('[data-testid=side-total]').textContent }));
      check(tot.main === '★ ' + mainsThrough(H.id).length * 3 + ' / ' + game.main.length * 3 && tot.side === '支线 ★ ' + list.length * 3 + ' / ' + sides.length * 3, 'the list\'s header: side stars are counted apart from the main path\'s', tot);
      await ctx.close();
      if (noFact) {
        const o = await open(browser, 390, 844, true, 'fast=1&nostory=1&unlockall=1', 'E-nofact');
        await goto(o.page, noFact.id);
        await passHere(o.page, true);
        await sleep(200);
        const c = await o.page.evaluate(() => { const c = document.querySelector('[data-testid=result-pass] .res-card'); return { fact: !!c.querySelector('.res-fact'), cue: c.querySelector('[data-testid=result-more]') ? !c.querySelector('[data-testid=result-more]').hidden : false, btns: [].filter.call(c.querySelectorAll('.res-actions button'), b => !b.hidden).length }; });
        check(!c.fact && !c.cue && c.btns === 2, noFact.id + ' (no fact): the card has no 历史档案 block, no cue, and its two buttons', c);
        await o.ctx.close();
      } else console.log('  note: every side level of this build has a fact: the empty-fact card is not checked here');
    }

    // ------------------------------------------------------------------------------------------ F
    section('F: the story goes by the main path');
    {
      // H passed just now, its after-scene not seen. The practice link plays it (the scene belongs to leaving H's card),
      // the side levels play nothing, and the next main level plays only its own scene.
      const nx = nextMainOf(H.id), list = game.sidesOf[H.id];
      const save = saveWith(game, mainsThrough(H.id).slice(0, -1));
      delete save.seen['lvl:' + H.id + ':after']; delete save.seen['lvl:' + nx.id + ':before'];
      if (nx.tier !== H.tier) { delete save.seen['tier:' + H.tier + ':outro']; delete save.seen['tier:' + nx.tier + ':intro']; }
      const { ctx, page } = await open(browser, 1280, 800, false, 'fast=1', 'F-link', save);
      await goto(page, H.id);
      await passHere(page, false);
      await page.click(T('practice'));
      await sleep(350);
      const d = (await state(page)).dialogue;
      if (H.after) {
        check(!!d && d.total >= H.after, 'the 支线练习 link first plays the scene after ' + H.id + ' (' + H.after + ' lines)', d);
        await skipDialogue(page, false);
      } else check(!d, H.id + ' has no scene after it: nothing plays');
      let st = await state(page);
      check(st.level === list[0] && !st.dialogue, 'then the side level opens, with no scene of its own', st.level);
      check(!H.after || st.save.seen['lvl:' + H.id + ':after'] === true, 'the scene after ' + H.id + ' is marked seen');
      check(!st.save.seen['lvl:' + list[0] + ':before'] && !st.save.seen['lvl:' + nx.id + ':before'], 'no scene key of the side level or of the next main level is set', Object.keys(st.save.seen).filter(k => /^lvl:/.test(k) && !/tut/.test(k)).slice(-4));
      // through the side levels to the next main level: its own scene plays there (and the tier's opening when it starts a tier)
      for (let i = 0; i < list.length; i++) {
        await passHere(page, false);
        await page.click(T('next'));
        await sleep(400);
        if (i + 1 < list.length) check(!(await state(page)).dialogue, list[i] + ' → ' + list[i + 1] + ': no scene between side levels');
      }
      st = await state(page);
      const wantLines = nx.before + (nx.tier !== H.tier ? await page.evaluate(t => (SPICE.STORY.tierIntro[t] || []).length, nx.tier) : 0);
      check(st.level === nx.id && !!st.dialogue === wantLines > 0 && (!st.dialogue || st.dialogue.total === wantLines), 'entering ' + nx.id + ' from the last side level plays ' + nx.id + '\'s own opening (' + wantLines + ' lines), nothing twice', st.dialogue);
      await skipDialogue(page, false);
      st = await state(page);
      check(Object.keys(st.save.seen).filter(k => /s\d+:(before|after)$/.test(k)).length === 0, 'the save holds no scene key of a side level');
      await ctx.close();

      // from the level list: a side level opened while the home's after-scene is unseen plays nothing; the next main level then plays it
      const save2 = saveWith(game, mainsThrough(H.id));
      delete save2.seen['lvl:' + H.id + ':after'];
      const o = await open(browser, 1280, 800, false, 'fast=1', 'F-list', save2);
      await o.page.click(T('open-levels'));
      await o.page.click(T('level-' + list[0]));
      await sleep(400);
      st = await state(o.page);
      check(st.level === list[0] && !st.dialogue && !st.save.seen['lvl:' + H.id + ':after'], 'from the list: the side level starts no scene (the home\'s unseen after-scene stays for the main path)', st.dialogue);
      if (H.after) {
        await o.page.evaluate(() => SPICE.UI.debug.showSelect());
        await o.page.click(T('level-' + nx.id));
        await sleep(400);
        st = await state(o.page);
        check(!!st.dialogue, 'the next main level then plays it');
        await skipDialogue(o.page, false);
        check((await state(o.page)).save.seen['lvl:' + H.id + ':after'] === true, 'and it is marked seen there');
      }
      await o.ctx.close();

      // a home that ends its tier: its side level keeps the home's tier and starts neither tier scene
      if (HT) {
        const nt = nextMainOf(HT.id), sl = game.sidesOf[HT.id];
        const save3 = saveWith(game, mainsThrough(HT.id));
        delete save3.seen['tier:' + nt.tier + ':intro']; delete save3.seen['tier:' + HT.tier + ':outro'];
        const o3 = await open(browser, 1280, 800, false, 'fast=1', 'F-tier', save3);
        await o3.page.click(T('open-levels'));
        await o3.page.click(T('level-' + sl[0]));
        await sleep(400);
        st = await state(o3.page);
        check(st.level === sl[0] && !st.dialogue, HT.id + ' ends its tier: its side level ' + sl[0] + ' starts no tier scene');
        const crumb = await o3.page.evaluate(() => document.querySelector('.lv-title .crumb').textContent);
        check(crumb.indexOf(game.tierNames[HT.tier]) === 0, 'and is shown in the home\'s tier (' + game.tierNames[HT.tier] + ')' + (byId[sl[0]].mode !== 'switch' && HT.mode === 'switch' ? ', although it is a gate-mode level' : ''), crumb);
        for (let i = 0; i < sl.length; i++) { await passHere(o3.page, false); await sleep(150); await o3.page.click(T('next')); await sleep(400); if (i + 1 < sl.length) await skipDialogue(o3.page, false); }
        st = await state(o3.page);
        check(st.level === nt.id && !!st.dialogue, 'after its last side level, 下一关 enters ' + nt.id + ' and the tier scenes play there', st.level);
        await skipDialogue(o3.page, false);
        st = await state(o3.page);
        check(st.save.seen['tier:' + HT.tier + ':outro'] === true && st.save.seen['tier:' + nt.tier + ':intro'] === true, 'the old tier\'s closing and the new tier\'s opening are both seen then');
        await o3.ctx.close();
      } else console.log('  note: no home ends a tier in this build: the tier-boundary case is not checked here');
    }

    // ------------------------------------------------------------------------------------------ G
    section('G: the end card, 说明, ?unlockall, ?level');
    {
      const some = sides.slice(0, Math.max(1, Math.floor(sides.length / 2))).map(l => l.id);
      const save = saveWith(game, game.main.map(l => l.id).concat(some));
      save.seen.epilogue = true;
      for (const [w, h, touch] of [[1280, 800, 0], [360, 740, 1]]) {
        const { ctx, page } = await open(browser, w, h, touch, 'fast=1', 'G-end-' + w, save);
        await press(page, touch, T('open-levels'));
        await page.waitForSelector(T('open-end-card'));
        await press(page, touch, T('open-end-card'));
        await page.waitForSelector(T('end-card'));
        const e = await page.evaluate(() => { const c = document.querySelector('[data-testid=end-card] .res-card'); return { side: (c.querySelector('[data-testid=end-side]') || {}).textContent || '', line: c.querySelector('.end-line').textContent,
          total: c.querySelector('[data-testid=end-total]').textContent.replace(/\s+/g, ' '), sx: c.scrollWidth - c.clientWidth, fits: c.getBoundingClientRect().bottom <= window.innerHeight + 0.5 && c.scrollHeight <= c.clientHeight + 1 }; });
        check(e.side.indexOf('支线通过 ' + some.length + ' / ' + sides.length) === 0, w + '×' + h + ': the end card says 「支线 ' + some.length + ' / ' + sides.length + '」', e.side);
        check(e.line.indexOf(game.main.length + ' 关全部通过') === 0 && e.total.indexOf('/ ' + game.main.length * 3) >= 0, w + '×' + h + ': its main line and star total count the ' + game.main.length + ' main levels only', e);
        check(e.sx <= 0 && e.fits && !POSITION.test(e.side), w + '×' + h + ': the card fits the screen with the new line', e);
        await shot(page, 'end-' + w + 'x' + h);
        await ctx.close();
      }
      const allSave = saveWith(game, game.all.map(l => l.id)); allSave.seen.epilogue = true;
      const o = await open(browser, 1280, 800, false, 'fast=1', 'G-end-all', allSave);
      await o.page.click(T('open-levels'));
      await o.page.click(T('open-end-card'));
      const sideAll = await o.page.evaluate(() => document.querySelector('[data-testid=end-side]').textContent);
      check(sideAll.indexOf('支线通过 ' + sides.length + ' / ' + sides.length) === 0 && /练习也全都做完了。/.test(sideAll), 'every side level passed: 「支线 ' + sides.length + ' / ' + sides.length + '」 and a word of praise', sideAll);
      await o.page.keyboard.press('Escape');
      // 说明
      await o.page.click(T('open-manual'));
      await o.page.waitForSelector(T('manual'));
      const man = await o.page.evaluate(() => (document.querySelector('[data-testid=manual-side]') || {}).textContent || '');
      check(/支线/.test(man) && /(通过|过了).*主线/.test(man) && /不影响主线/.test(man) && man.length <= 60 && !POSITION.test(man), '说明 briefly explains unlocking and skipping side levels without screen-position words', man);
      await o.ctx.close();
      // ?unlockall=1 opens side levels too; ?level=<side> starts there when it is open, and not when it is locked
      const u = await open(browser, 1280, 800, false, 'fast=1&nostory=1&unlockall=1', 'G-unlockall');
      const su = await state(u.page);
      check(su.unlocked.length === game.all.length, '?unlockall=1 opens every level, side levels too', su.unlocked.length);
      await u.page.click(T('open-levels'));
      check(await u.page.evaluate(() => [].every.call(document.querySelectorAll('.side-btn'), b => !b.disabled)), '?unlockall=1: every side node on the list is open');
      await u.ctx.close();
      const lockedCtx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 } });
      const lp = await lockedCtx.newPage(); watch(lp, 'G-level-locked');
      await lp.goto(BASE + '?fast=1&nostory=1&level=' + sides[0].id);
      await lp.waitForFunction(() => window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.UI.debug.state().screen);
      check((await state(lp)).screen === 'title', '?level=' + sides[0].id + ' on a fresh save stays on the title (the side level is locked)');
      await lp.goto(BASE + '?fast=1&nostory=1&unlockall=1&level=' + sides[0].id);
      await lp.waitForFunction(() => window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.UI.debug.state().screen === 'level');
      check((await state(lp)).level === sides[0].id, 'with ?unlockall=1 it starts in the side level');
      await lockedCtx.close();
    }

    // ------------------------------------------------------------------------------------------ every side level
    section('every side level: loads, its reference passes through the UI, each wrong circuit fails');
    {
      const { ctx, page } = await open(browser, 1280, 800, false, 'fast=1&nostory=1&unlockall=1', 'all-sides');
      const bad = [];
      for (const l of sides) {
        await goto(page, l.id, { tutorial: false });
        const r = await page.evaluate(async id => {
          const L = SPICE.LEVELS.find(x => x.id === id), D = SPICE.UI.debug, out = { id, wrong: [] };
          for (const w of (L.wrong || [])) { D.setCircuit(L.mode === 'stage' ? SPICE.Stage.circuitOf(w.work) : structuredClone(w.circuit)); const res = await D.run(); out.wrong.push(!!(res && res.passed)); D.closeOverlays(); }
          D.setCircuit(L.mode === 'stage' ? SPICE.Stage.circuitOf(L.solution) : structuredClone(L.solution));
          const res = await D.run();
          out.passed = !!(res && res.passed); out.stars = res && res.stars; out.card = !!document.querySelector('[data-testid=result-pass]');
          out.goal = document.querySelector('.goal-chip').textContent.replace(/\u00a0/g, ' ').includes(L.goal);
          D.closeOverlays();
          return out;
        }, l.id);
        if (!(r.passed && r.stars === 3 && r.card && r.goal && r.wrong.length >= 2 && r.wrong.every(x => !x))) bad.push(r);
      }
      check(!bad.length, 'all ' + sides.length + ' side levels: the reference passes with 3 stars, the card shows, the goal chip shows the goal, and each wrong circuit (at least 2) fails', bad);
      await ctx.close();
    }

    const probs = [].concat(...allProblems);
    check(!probs.length, 'no console error, UI warning, page error or network request in any page', probs.slice(0, 5));
  } catch (e) {
    check(false, 'the script threw', String(e && e.stack || e));
  } finally {
    await browser.close();
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed' + (failed ? '  (load ' + loadavg() + ')' : ''));
  if (failed) { console.log('\nFailures:'); failures.forEach(f => console.log('  - ' + f)); }
  process.exit(failed ? 1 : 0);
}
main();
