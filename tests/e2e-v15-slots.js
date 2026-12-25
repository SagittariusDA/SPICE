#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the story of tiers 5 and 6 (时序与存储器, v1.5, docs/DESIGN-v15-seq.md §6;
// CANCER, v1.6, docs/DESIGN-v16-analog.md §10).
// The owner's script covers the opening and the closing scene of both tiers, seq-1 … seq-5, can-1, can-3, can-5 and can-6;
// seq-6, seq-7, can-2 and can-4 are story slots that are still empty. Checked here: the written scenes play where they
// belong; empty scenes are skipped and block nothing; a level with no client and no brief begins with its goal and shows
// no client line; the ending follows the last level, and a save of an older version that saw the ending of its day sees
// the new one once.
//   node build.js && node tests/e2e-v15-slots.js      (-v lists every check)
// The game is dist/SPICE-MVP.html. The last section plays the same page without the level files of tiers 5 and 6
// (dist/SPICE-four-tiers.html, written here): tiers whose text is in the game and whose levels are not, as the next tier
// will be for a while. It must behave as a game that ends on alu-7.
// Standalone Playwright script like tests/e2e.js: exits non-zero when any check fails.
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const FOUR_TIERS = path.join(path.dirname(DIST), 'SPICE-four-tiers.html');
{
  const html = fs.readFileSync(DIST, 'utf8'), parts = html.split(/<script>\n\/\* ==== levels\/(?:seq|can)-\d\.js ==== \*\/[\s\S]*?<\/script>\n?/);
  if (parts.length !== 14) throw new Error(DIST + ' does not hold the thirteen level files of tiers 5 and 6 (' + (parts.length - 1) + ' found): node build.js first');
  fs.writeFileSync(FOUR_TIERS, parts.join(''));
}
const TEXT = require(path.join(ROOT, 'src', 'textpack.js')).TextPack.loadBuiltin();
const VERBOSE = process.argv.includes('-v');
const LAST_LINE = '未完待续 · 下一层级：SPICE';
const WRITTEN = ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'can-1', 'can-3', 'can-5', 'can-6'], EMPTY = ['seq-6', 'seq-7', 'can-2', 'can-4'];
const SEQ = TEXT.tiers.seq, CAN = TEXT.tiers.can, L = id => TEXT.levels[id];
const texts = lines => (lines || []).map(l => l.text);

let passed = 0, failed = 0;
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  failed++;
  console.log('  FAIL ' + msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''));
  return false;
}
function section(name) { console.log('\n# ' + name); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T = id => '[data-testid="' + id + '"]';
const state = page => page.evaluate(() => SPICE.UI.debug.state());
const allProblems = [];
function watch(page, label) {
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error') allProblems.push(label + ' console.error: ' + t);
    else if (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t)) allProblems.push(label + ' ui warning: ' + t);
  });
  page.on('pageerror', e => allProblems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) allProblems.push(label + ' network request: ' + u); });
}
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 6000 }); return true; } catch (e) { return false; }
}
// a page of `dist` with `save` (an object, or a function run in a first page of the same game that returns one)
async function open(browser, dist, size, save, label) {
  const url = pathToFileURL(dist).href + '?fast=1';
  if (typeof save === 'function') {
    const c0 = await browser.newContext(); const p0 = await c0.newPage();
    await p0.goto(url); await p0.waitForSelector(T('title-screen'));
    save = await p0.evaluate(save);
    await c0.close();
  }
  const ctx = await browser.newContext({ viewport: { width: size.w, height: size.h }, deviceScaleFactor: 1, hasTouch: !!size.touch, isMobile: !!size.touch });
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(url);
  await page.waitForSelector(T('title-screen'), { timeout: 10000 });
  // The save is written into the page, then the page is loaded again. No init script: one that touches localStorage at
  // the start of a document makes Chromium lose what the page before the reload had stored (about 4 reloads in 10).
  if (save) {
    await page.evaluate(sv => { localStorage.setItem('spice.save.v1', JSON.stringify(sv)); }, save);
    await page.reload();
    await page.waitForSelector(T('title-screen'), { timeout: 10000 });
  }
  return { ctx, page };
}
// in the page: a save with every main level before `id` passed and every scene up to there seen (as a player who
// played that far has it); opts.through: `id` itself is passed too; opts.epilogue: the ending is marked seen
function saveUpTo(id, opts) {
  opts = opts || {};
  const M = SPICE.MAIN_LEVELS, at = M.findIndex(l => l.id === id), st = SPICE.STORY;
  const s = { version: 1, done: {}, circuits: {}, seen: { prologue: true }, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
  const has = a => Array.isArray(a) && a.length > 0;
  const n = at + (opts.through ? 1 : 0);
  M.slice(0, n).forEach((l, i) => {
    s.done[l.id] = { stars: 3, metrics: {} };
    s.seen['tut:' + l.id] = true;
    if (has(st.tierIntro[l.tier])) s.seen['tier:' + l.tier + ':intro'] = true;
    if (has(l.dialogueBefore)) s.seen['lvl:' + l.id + ':before'] = true;
    if (has(l.dialogueAfter)) s.seen['lvl:' + l.id + ':after'] = true;
    const next = M[i + 1];
    if ((!next || next.tier !== l.tier) && has(st.tierOutro[l.tier])) s.seen['tier:' + l.tier + ':outro'] = true;
  });
  SPICE.LEVELS.filter(l => l.parent && s.done[l.parent]).forEach(l => { s.done[l.id] = { stars: 3, metrics: {} }; });
  // the level about to be played: its opening scenes are seen (the test starts on its board)
  if (!opts.through && at >= 0) {
    const l = M[at];
    s.seen['tut:' + l.id] = true;
    if (has(st.tierIntro[l.tier])) s.seen['tier:' + l.tier + ':intro'] = true;
    if (has(l.dialogueBefore)) s.seen['lvl:' + l.id + ':before'] = true;
  }
  if (opts.epilogue) s.seen.epilogue = true;
  return s;
}
// pass the level on screen with its reference circuit and press 下一关 / 完成
async function passAndNext(page, id, touch) {
  const r = await page.evaluate(id => {
    SPICE.UI.debug.gotoLevel(id);
    SPICE.UI.debug.setCircuit(JSON.parse(JSON.stringify(SPICE.LEVELS.find(l => l.id === id).solution)));
    return SPICE.UI.debug.run().then(r => ({ passed: r.passed, stars: r.stars }));
  }, id);
  await page.waitForSelector(T('result-pass'), { timeout: 8000 });
  await waitFor(page, s => { const b = document.querySelector(s); return !!b && !b.disabled && b.getClientRects().length > 0; }, T('next'));
  await sleep(150);
  if (touch) await page.tap(T('next')); else await page.click(T('next'));
  return r;
}
// the 任务 panel, the goal box and the header of the level on screen
function panel(page, id) {
  return page.evaluate(id => {
    const plain = e => (e ? e.textContent.replace(/\u00a0/g, ' ') : '');   // (v1.6: a level in volts keeps a number and its unit together with U+00A0)
    const l = SPICE.LEVELS.find(x => x.id === id), b = document.querySelector('.brief'), goal = document.querySelector('.goal .txt');
    const box = document.querySelector('.p-info .scroll');
    return { goal: l.goal, block: !!b, briefText: plain(b), first: !!box && box.firstElementChild.classList.contains('goal') && plain(box).split(l.goal).length === 2,
      crumb: !!document.querySelector('[data-testid=crumb-client]'), no: plain(document.querySelector('.crumb-no')).replace(/\s+/g, ' ').trim(), goalBox: goal ? plain(goal) : null,
      label: /委托/.test((document.querySelector('.lv-head') || {}).textContent || '') || /委托/.test(b ? b.textContent : ''), wide: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  }, id);
}
// click through the dialogue on screen, `most` lines at most (another dialogue may follow at once); → the lines it
// showed, as [who, text]
async function playThrough(page, most) {
  const lines = [];
  for (let i = 0; i < (most || 80); i++) {
    const d = (await state(page)).dialogue;
    if (!d) break;
    lines.push(await page.evaluate(() => { const D = SPICE.UI.debug.state().dialogue; const el = document.querySelector('.dlg-live'); return [D.who, el ? el.textContent : '']; }));
    await page.click(T('dialogue-next'));
    await sleep(40);
    const again = (await state(page)).dialogue;
    if (again && again.index === d.index) { await page.click(T('dialogue-next')); await sleep(40); }   // (the first click finished the typing)
  }
  return lines;
}

// the level list: every tier with its name, years, blurb and number of levels; `id`: is it the next level?
function levelList(page, id) {
  return page.evaluate(id => {
    const tiers = [].map.call(document.querySelectorAll('.select-screen .tier'), t => ({ name: t.querySelector('h2').textContent, era: (t.querySelector('.era') || {}).textContent, blurb: (t.querySelector('.tier-info p') || {}).textContent, n: t.querySelectorAll('.lvl-btn').length, locked: t.classList.contains('locked') }));
    const b = document.querySelector('[data-testid="level-' + id + '"]');
    return { tiers, next: !!b && b.classList.contains('next') && !b.disabled, note: !!document.querySelector('[data-testid=ending-note]'), wide: document.documentElement.scrollWidth <= window.innerWidth + 1 };
  }, id);
}
async function infoTab(p, size) {   // on a phone the 任务 panel is behind its tab
  if (size.touch) { const tab = await p.$('.lv-tabs .tab-info'); if (tab && await tab.isVisible()) await tab.tap(); await sleep(150); }
}
const onLevel = (p, id, total) => waitFor(p, ([id, n]) => { const s = SPICE.UI.debug.state(); return s.screen === 'level' && s.level === id && !s.result && (n ? !!s.dialogue && s.dialogue.total === n : !s.dialogue); }, [id, total || 0], 8000);
const where = p => state(p).then(s => [s.screen, s.level, s.dialogue]);

(async () => {
  const browser = await chromium.launch();
  const SIZES = [{ w: 1440, h: 900, tag: 'desktop' }, { w: 390, h: 844, tag: 'phone', touch: true }];
  try {
    // ================================================================= the text and the tier lists, in the page
    section('the game (' + path.relative(ROOT, DIST) + '): text and tier lists');
    {
      const { ctx, page } = await open(browser, DIST, SIZES[0], null, 'lists');
      const g = await page.evaluate(() => ({
        version: SPICE.UI.version, tiers: SPICE.TIERS.map(t => [t.id, t.name, t.era, t.mode, t.blurb]),
        main: SPICE.MAIN_LEVELS.map(l => l.id), late: SPICE.MAIN_LEVELS.filter(l => l.tier === 'seq' || l.tier === 'can').map(l => ({ id: l.id, client: l.client, brief: l.brief, before: l.dialogueBefore.length, after: l.dialogueAfter.length, fact: l.fact, goal: l.goal })),
        scenes: ['seq', 'can'].map(t => [SPICE.STORY.tierIntro[t].length, SPICE.STORY.tierOutro[t].length]), epilogue: SPICE.STORY.epilogue, aluOutro: SPICE.STORY.tierOutro.alu.map(l => l.who),
        tierKeys: SPICE.TextPack.TIER_KEYS, last: SPICE.TextPack.LAST_EPILOGUE_LINE, foot: (document.querySelector('[data-testid=title-foot]') || {}).textContent,
        todo: SPICE.TextPack.validate(SPICE.STORY_TEXT).todo.length,
      }));
      check(g.version === '1.6.0' && /v1\.6(?!\d)/.test(g.foot || ''), 'SPICE.UI.version is 1.6.0 and the title footer says v1.6', [g.version, g.foot]);
      check(g.tiers.map(t => t[0]).join() === 'mos,gate,adder,alu,seq,can' && g.tierKeys.join() === 'mos,gate,adder,alu,seq,can', 'six tiers, can last', g.tiers.map(t => t[0]));
      const t5 = g.tiers[4], t6 = g.tiers[5];
      check(t5[1] === '时序与存储器' && t5[2] === SEQ.era && SEQ.era === '1940 — 1970 年代' && t5[3] === 'gate' && t5[4] === SEQ.blurb && t5[4].length > 20, 'tier 5: 时序与存储器, 1940 — 1970 年代, gate mode, with its blurb', t5);
      check(t6[1] === 'CANCER' && t6[2] === CAN.era && CAN.era === '1969 — 1971 年' && t6[3] === 'analog' && t6[4] === CAN.blurb && t6[4].length > 20, 'tier 6: CANCER, 1969 — 1971 年, analog mode, with its blurb', t6);
      check(g.main.length === 36 && g.main.slice(23).join() === 'seq-1,seq-2,seq-3,seq-4,seq-5,seq-6,seq-7,can-1,can-2,can-3,can-4,can-5,can-6', '36 main levels: seq-1 … seq-7 and can-1 … can-6 follow alu-7', g.main.slice(20));
      check(/36 关/.test(g.foot || ''), 'the title footer counts 36 main levels', g.foot);
      const told = g.late.filter(l => WRITTEN.includes(l.id)), slots = g.late.filter(l => EMPTY.includes(l.id));
      check(told.length === 9 && told.every(l => l.client === L(l.id).client && l.client.length > 1 && l.brief === L(l.id).brief && l.brief.length > 20 && l.before === L(l.id).before.length && l.before >= 3 && l.after === L(l.id).after.length && l.after >= 4),
        'seq-1 … seq-5, can-1, can-3, can-5 and can-6 have their client, brief, before-scene and after-scene', told.map(l => [l.id, l.client, l.brief.length, l.before, l.after]));
      check(slots.length === 4 && slots.every(l => l.client === '' && l.brief === '' && l.before === 0 && l.after === 0), 'seq-6, seq-7, can-2 and can-4 are empty story slots: no client, no brief, no scenes', slots);
      check(g.late.every(l => l.fact === L(l.id).fact && l.fact.length > 10 && l.goal.length > 5), 'every level has its 历史档案 fact and its goal');
      check(JSON.stringify(g.scenes) === '[[12,13],[9,6]]' && SEQ.intro.length === 12 && SEQ.outro.length === 13 && CAN.intro.length === 9 && CAN.outro.length === 6, 'the opening and the closing scenes: 12 and 13 lines in tier 5, 9 and 6 in tier 6', g.scenes);
      check(g.epilogue.length === 1 && g.epilogue[0].who === 'narrator' && g.epilogue[0].text === LAST_LINE && g.last === LAST_LINE, 'the ending is the one line 「' + LAST_LINE + '」', g.epilogue);
      check(g.aluOutro.join() === 'delta,xiaofu,delta,xiaofu,narrator,rewop,xiaofu,delta,latot', 'the 运算器 closing scene ends with the five lines of the v1.4 ending', g.aluOutro);
      check(g.todo === 16, 'TextPack.validate counts 16 待补 in the page\'s own text: four slots in each of the four levels', g.todo);
      await ctx.close();
    }

    // ================================================================= alu-7 → seq-1 → seq-2: the owner's script
    for (const size of SIZES) {
      section(size.tag + ' ' + size.w + '×' + size.h + ': alu-7 → seq-1 → seq-2 with the scenes of the script');
      const o = await open(browser, DIST, size, new Function('return (' + saveUpTo.toString() + ')("alu-7")'), size.tag + '-flow');
      const p = o.page;
      const want = await p.evaluate(() => { const l = SPICE.LEVELS.find(x => x.id === 'alu-7'), st = SPICE.STORY; return { after: l.dialogueAfter.length, outro: st.tierOutro.alu.length, first: l.dialogueAfter[0].text, last: st.tierOutro.alu[st.tierOutro.alu.length - 1].text }; });
      const r = await passAndNext(p, 'alu-7', size.touch);
      check(r.passed && r.stars === 3, 'alu-7 passes with its reference', r);
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      let st = await state(p);
      check(!!st.dialogue && st.dialogue.total === want.after + want.outro && want.outro === 9, '下一关 after alu-7 plays its after-scene and the tier\'s closing scene: ' + want.after + ' + 9 lines, and no line of tier 5', st.dialogue);
      let said = await playThrough(p, want.after + want.outro);
      check(said.length === want.after + want.outro && said[0][1] === want.first && said[said.length - 1][1] === want.last && /两扇门，交叉接/.test(want.last), 'from 「' + want.first.slice(0, 8) + '…」 to Latot\'s note 「…两扇门，交叉接。」', [said.length, said[said.length - 1]]);
      // the opening of tier 5 and the before-scene of seq-1: one dialogue on the board of seq-1
      const open5 = texts(SEQ.intro).concat(texts(L('seq-1').before));
      check(await onLevel(p, 'seq-1', open5.length), 'then seq-1 opens with the tier\'s opening and its own before-scene: 12 + 7 lines', await where(p));
      said = await playThrough(p, open5.length);
      check(texts(said.map(x => ({ text: x[1] }))).join('\n') === open5.join('\n'), 'every line stands on the screen as the script has it', said.map((x, i) => x[1] === open5[i] ? null : [i, x[1], open5[i]]).filter(Boolean).slice(0, 3));
      await sleep(700);
      st = await state(p);
      check(!st.dialogue && !!st.tutorial && st.tutorial.index === 0 && st.tutorial.target === 'truth', 'the guide starts after it, on the 步骤表', st.tutorial);
      check(['lvl:alu-7:after', 'tier:alu:outro', 'tier:seq:intro', 'lvl:seq-1:before'].every(k => st.save.seen[k] === true) && !('epilogue' in st.save.seen), 'the four scenes that played are marked seen; the ending has not played', Object.keys(st.save.seen).filter(k => /seq|epilogue/.test(k)));
      // the 任务 panel and the header of a level with a client and a brief
      await infoTab(p, size);
      const info = await panel(p, 'seq-1');
      check(info.block === true && !info.first && info.briefText.includes(L('seq-1').brief.slice(0, 12)) && info.briefText.includes(L('seq-1').client), 'the 任务 panel begins with the client and the brief', info);
      check(info.goalBox === info.goal && info.wide, 'the goal stands under them and the page does not scroll sideways', [info.goalBox, info.wide]);
      check(info.no === '时序与存储器 01', 'the header names the tier: 时序与存储器 01', info.no);
      // on to seq-2: the after-scene of seq-1, then the before-scene of seq-2
      const r1 = await passAndNext(p, 'seq-1', size.touch);
      check(r1.passed, 'seq-1 passes with its reference', r1);
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      said = await playThrough(p, L('seq-1').after.length);
      check(said.length === 5 && said[0][1] === L('seq-1').after[0].text, '下一关 after seq-1 plays its after-scene (5 lines)', said.length);
      check(await onLevel(p, 'seq-2', L('seq-2').before.length), 'then seq-2 opens with its before-scene (5 lines)', await where(p));
      said = await playThrough(p, L('seq-2').before.length);
      await sleep(500);
      st = await state(p);
      check(said.length === 5 && !st.dialogue && st.save.done['seq-1'] && st.unlocked.includes('seq-2') && !st.unlocked.includes('seq-3'), 'seq-1 is recorded and seq-2 is open, seq-3 is not', st.unlocked.filter(id => /^seq/.test(id)));
      // the level list: tier 5 with its name, years and blurb; 继续 goes on from seq-2
      await p.evaluate(() => SPICE.UI.debug.showSelect());
      await p.waitForSelector(T('level-select'));
      const sel = await levelList(p, 'seq-2'), s5 = sel.tiers[4] || {};
      check(sel.tiers.length === 6 && s5.name === '时序与存储器' && s5.era === SEQ.era && s5.blurb === SEQ.blurb && s5.n === 7 && !s5.locked, 'the level list shows tier 5: name, years, blurb, 7 levels, open', s5);
      check(sel.tiers[5].name === 'CANCER' && sel.tiers[5].locked, 'and tier 6 after it, locked', sel.tiers[5]);
      check(sel.next && !sel.note && sel.wide, 'seq-2 is the next level; no ending note yet; nothing runs off the screen', sel);
      await o.ctx.close();
    }

    // ================================================================= seq-5 → seq-6 → seq-7: empty scenes block nothing
    for (const size of SIZES) {
      section(size.tag + ' ' + size.w + '×' + size.h + ': seq-5 → seq-6 → seq-7, two levels with empty story slots');
      const o = await open(browser, DIST, size, new Function('return (' + saveUpTo.toString() + ')("seq-5")'), size.tag + '-slots');
      const p = o.page;
      const r = await passAndNext(p, 'seq-5', size.touch);
      check(r.passed, 'seq-5 passes with its reference', r);
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      let st = await state(p);
      check(!!st.dialogue && st.dialogue.total === L('seq-5').after.length, '下一关 after seq-5 plays its after-scene (4 lines)', st.dialogue);
      await playThrough(p, L('seq-5').after.length);
      check(await onLevel(p, 'seq-6'), 'then seq-6 opens', await where(p));
      await sleep(700);
      st = await state(p);
      check(!st.dialogue && !(await p.$(T('dialogue'))), 'with no dialogue: its before-scene is empty and is skipped');
      check(!('lvl:seq-6:before' in st.save.seen) && !('epilogue' in st.save.seen), 'an empty scene is not marked seen, and the ending has not played', Object.keys(st.save.seen).filter(k => /seq-6|epilogue/.test(k)));
      // the 任务 panel of a level whose client and brief are not written yet
      await infoTab(p, size);
      const info = await panel(p, 'seq-6');
      check(info.block === false && info.first && info.goal.length > 5, 'no client and no brief: the 任务 panel begins with the goal, which stands there once', info);
      check(info.crumb === false && !info.label, 'and no client in the header', info);
      check(info.no === '时序与存储器 06', 'the header names the tier: 时序与存储器 06', info.no);
      check(info.goalBox === info.goal && info.wide, 'the goal box is unchanged and the page does not scroll sideways', [info.goalBox, info.wide]);
      // on to seq-7: nothing to play between the two
      const r6 = await passAndNext(p, 'seq-6', size.touch);
      check(r6.passed, 'seq-6 passes with its reference', r6);
      check(await onLevel(p, 'seq-7'), '下一关 after seq-6 goes straight to seq-7 (its after-scene and seq-7\'s before-scene are empty)', await where(p));
      await sleep(500);
      st = await state(p);
      check(!st.dialogue && st.save.done['seq-6'] && st.unlocked.includes('seq-7'), 'no dialogue; seq-6 is recorded and seq-7 is open', st.unlocked.filter(id => /^seq/.test(id)));
      check(!Object.keys(st.save.seen).some(k => /^lvl:seq-[67]/.test(k)), 'no scene key of the two levels is in the save', Object.keys(st.save.seen).filter(k => /seq/.test(k)));
      await o.ctx.close();
    }

    // ================================================================= seq-7 → can-1 → can-2 → can-3: into tier 6
    for (const size of SIZES) {
      section(size.tag + ' ' + size.w + '×' + size.h + ': seq-7 → can-1 → can-2 → can-3, a level without a scene between two with one');
      const o = await open(browser, DIST, size, new Function('return (' + saveUpTo.toString() + ')("seq-7")'), size.tag + '-tier6');
      const p = o.page;
      const r = await passAndNext(p, 'seq-7', size.touch);
      check(r.passed && r.stars === 3, 'seq-7 passes with its reference', r);
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      let st = await state(p);
      check(!!st.dialogue && st.dialogue.total === SEQ.outro.length, '下一关 after seq-7 plays the closing scene of tier 5 (13 lines; the level\'s after-scene is empty)', st.dialogue);
      let said = await playThrough(p, SEQ.outro.length);
      check(said.map(x => x[1]).join('\n') === texts(SEQ.outro).join('\n'), 'the tape plays line by line', said.slice(-2));
      const open6 = texts(CAN.intro).concat(texts(L('can-1').before));
      check(await onLevel(p, 'can-1', open6.length), 'then can-1 opens with the opening of tier 6 and its own before-scene: 9 + 6 lines', await where(p));
      said = await playThrough(p, open6.length);
      check(said.map(x => x[1]).join('\n') === open6.join('\n'), 'every line stands on the screen as the script has it', said.map((x, i) => x[1] === open6[i] ? null : [i, x[1], open6[i]]).filter(Boolean).slice(0, 3));
      await sleep(700);
      st = await state(p);
      check(!st.dialogue && !!st.tutorial && st.tutorial.index === 0 && st.tutorial.target === 'input:BAT', 'the guide starts after it, on the battery', st.tutorial);
      check(['tier:seq:outro', 'tier:can:intro', 'lvl:can-1:before'].every(k => st.save.seen[k] === true) && !('lvl:seq-7:after' in st.save.seen) && !('epilogue' in st.save.seen), 'the three scenes that played are marked seen, the empty one is not; the ending has not played', Object.keys(st.save.seen).filter(k => /seq-7|tier:|can|epilogue/.test(k)));
      await infoTab(p, size);
      let info = await panel(p, 'can-1');
      check(info.block === true && !info.first && info.briefText.includes(L('can-1').brief.slice(0, 12)) && info.briefText.includes(L('can-1').client), 'the 任务 panel begins with the client and the brief', info);
      check(info.goalBox === info.goal && info.wide && info.no === 'CANCER 01', 'the goal stands under them, the header says CANCER 01, and the page does not scroll sideways', [info.goalBox, info.no, info.wide]);
      // can-2 has no scene: straight on to its board, whose 任务 panel begins with the goal
      const r1 = await passAndNext(p, 'can-1', size.touch);
      check(r1.passed, 'can-1 passes with its reference', r1);
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      said = await playThrough(p, L('can-1').after.length);
      check(said.length === 4 && said[0][1] === L('can-1').after[0].text, '下一关 after can-1 plays its after-scene (4 lines)', said.length);
      check(await onLevel(p, 'can-2'), 'then can-2 opens', await where(p));
      await sleep(700);
      st = await state(p);
      check(!st.dialogue && !(await p.$(T('dialogue'))) && !('lvl:can-2:before' in st.save.seen), 'with no dialogue: its before-scene is empty, is skipped and is not marked seen');
      await infoTab(p, size);
      info = await panel(p, 'can-2');
      check(info.block === false && info.first && info.crumb === false && !info.label, 'no client and no brief: the 任务 panel begins with the goal, and there is no client in the header', info);
      check(info.goalBox === info.goal && info.wide && info.no === 'CANCER 02', 'the goal box holds the goal, the header says CANCER 02, and the page does not scroll sideways', [info.goalBox, info.no, info.wide]);
      // the level list: tier 6 with its name, years and blurb; 继续 goes on from can-2
      await p.evaluate(() => SPICE.UI.debug.showSelect());
      await p.waitForSelector(T('level-select'));
      const sel = await levelList(p, 'can-2'), s6 = sel.tiers[5] || {};
      check(sel.tiers.length === 6 && s6.name === 'CANCER' && s6.era === CAN.era && s6.blurb === CAN.blurb && s6.n === 6 && !s6.locked, 'the level list shows tier 6: name, years, blurb, 6 levels, open', s6);
      check(sel.next && !sel.note && sel.wide, 'can-2 is the next level; no ending note yet; nothing runs off the screen', sel);
      // and from can-2 on to can-3, which has a scene again
      const r2 = await passAndNext(p, 'can-2', size.touch);
      check(r2.passed, 'can-2 passes with its reference', r2);
      check(await onLevel(p, 'can-3', L('can-3').before.length), '下一关 after can-2 opens can-3 with its before-scene (4 lines): the after-scene of can-2 is empty', await where(p));
      said = await playThrough(p, L('can-3').before.length);
      check(said.length === 4 && said[0][1] === L('can-3').before[0].text, 'it plays from its first line', said[0]);
      await o.ctx.close();
    }

    // ================================================================= can-6 → the ending
    for (const size of SIZES) {
      section(size.tag + ' ' + size.w + '×' + size.h + ': the last level, the ending and the end card');
      const o = await open(browser, DIST, size, new Function('return (' + saveUpTo.toString() + ')("can-6")'), size.tag + '-end');
      const p = o.page;
      const r = await passAndNext(p, 'can-6', size.touch);
      check(r.passed && r.stars === 3, 'can-6 passes with its reference', r);
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      let st = await state(p);
      const closing = texts(L('can-6').after).concat(texts(CAN.outro), LAST_LINE);
      check(!!st.dialogue && st.dialogue.total === closing.length && closing.length === 23, '完成 after can-6 plays its after-scene, the tier\'s closing scene and the ending: 16 + 6 + 1 lines', st.dialogue);
      const said = await playThrough(p);
      check(said.map(x => x[1]).join('\n') === closing.join('\n') && said[said.length - 1][0] === 'narrator', 'line by line as the script has them, and the last line is the narrator\'s 「' + LAST_LINE + '」', said.slice(-2));
      check(await waitFor(p, () => !!document.querySelector('[data-testid=end-card]') && SPICE.UI.debug.state().screen === 'select', null, 8000), 'then the level list with the end card');
      st = await state(p);
      check(['epilogue', 'tier:can:outro', 'lvl:can-6:after'].every(k => st.save.seen[k] === true), 'the three scenes are marked seen', Object.keys(st.save.seen).filter(k => /can-6|tier:can|epilogue/.test(k)));
      const card = await p.evaluate(() => { const c = document.querySelector('[data-testid=end-card]'); const r = c.querySelector('.res-card').getBoundingClientRect(); return { next: c.querySelector('.end-next').textContent, k: c.querySelector('.k').textContent, line: c.querySelector('.end-line').textContent, in: r.left >= -0.5 && r.right <= window.innerWidth + 0.5 }; });
      check(card.next === '下一层级还在制作中：SPICE。', 'the end card names the next tier: 「下一层级还在制作中：SPICE。」', card.next);
      check(/v1\.6/.test(card.k) && /36 关/.test(card.line) && card.in, 'it says v1.6 and counts 36 levels, inside the screen', card);
      if (size.touch) await p.tap(T('end-levels')); else await p.click(T('end-levels'));
      await sleep(200);
      const note = await p.evaluate(() => { const n = document.querySelector('[data-testid=ending-note]'); return n ? n.firstElementChild.textContent : null; });
      check(!!note && note.indexOf('未完待续。下一层级：SPICE。') === 0, 'the level list ends on 「未完待续。下一层级：SPICE。」 and the stars', note);
      // 剧情回顾: the scenes that exist, none for an empty slot
      if (size.touch) await p.tap(T('open-story-log')); else await p.click(T('open-story-log'));
      await p.waitForSelector(T('story-log'));
      const log = await p.evaluate(() => [].map.call(document.querySelectorAll('[data-testid^="story-scene-"]'), e => e.getAttribute('data-testid').replace('story-scene-', '')));
      const scenes = t => ['tier:' + t + ':intro'].concat(...WRITTEN.filter(id => id.startsWith(t + '-')).map(id => ['lvl:' + id + ':before', 'lvl:' + id + ':after']), 'tier:' + t + ':outro');
      const own = scenes('seq').concat(scenes('can'), 'epilogue');
      check(own.length === 23 && log[log.length - own.length - 1] === 'tier:alu:outro' && log.slice(-own.length).join() === own.join(), '剧情回顾 lists the 12 scenes of tier 5 and the 10 of tier 6 after the 运算器 closing scene, then the ending; an empty slot is no scene', log.slice(-own.length - 1));
      // a reload: 继续游戏 goes to the level list, nothing plays again
      await p.reload();
      await p.waitForSelector(T('title-screen'));
      await p.click(T('start'));
      await p.waitForSelector(T('level-select'));
      await sleep(400);
      st = await state(p);
      check(!st.dialogue && st.save.seen.epilogue === true && !!(await p.$(T('ending-note'))), 'after a reload the ending stays seen: no dialogue, the ending note is there', st.dialogue);
      await o.ctx.close();
    }

    // ================================================================= saves: the migration that drops a stale ending
    section('saves: a v1.4 and a v1.5 save that saw the ending of their day; a v1.6 save');
    {
      // a v1.4 player who finished: all 23 levels, every scene of v1.4 seen, the old ending too
      const o = await open(browser, DIST, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("alu-7", { through: true, epilogue: true })'), 'v14-save');
      const p = o.page;
      let st = await state(p);
      check(st.save.done['alu-7'] && !st.save.done['seq-1'] && !('epilogue' in st.save.seen), 'a v1.4 save (alu-7 passed, the old ending seen): the ending is not seen any more', Object.keys(st.save.seen).filter(k => /epilogue|alu:outro/.test(k)));
      check(st.save.seen['tier:alu:outro'] === true, 'its 运算器 closing scene stays seen: the five lines that moved there do not play twice');
      await p.click(T('start'));
      await sleep(600);
      st = await state(p);
      check(st.screen === 'level' && st.level === 'seq-1' && !!st.dialogue && st.dialogue.total === 19 && !(await p.$(T('end-card'))), '继续游戏 goes on to seq-1 and its opening scenes; it plays no ending and shows no end card', [st.screen, st.level, st.dialogue]);
      check(st.unlocked.includes('seq-1') && !st.unlocked.includes('seq-2'), 'seq-1 is open, seq-2 is not', st.unlocked.filter(id => /^seq/.test(id)));
      await p.evaluate(() => SPICE.UI.debug.showSelect());
      await p.waitForSelector(T('level-select'));
      check(!(await p.$(T('ending-note'))), 'the level list has no ending note until the new last level is passed');
      // the stored save is rewritten on the next write only; reloading gives the same answer (the rule is by value)
      await p.reload(); await p.waitForSelector(T('title-screen'));
      st = await state(p);
      check(!('epilogue' in st.save.seen), 'after a reload: still not seen');
      await o.ctx.close();
      // the same player goes on: the first thing the game stores is a save without the stale flag, before any scene of
      // tier 5 is marked seen; so passing the last level plays the new ending once
      const o2 = await open(browser, DIST, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("alu-7", { through: true, epilogue: true })'), 'v14-save-on');
      const p2 = o2.page;
      await p2.click(T('start'));
      await p2.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      let said = await playThrough(p2, 19);
      check(said.length === 19 && said[0][1] === SEQ.intro[0].text, '继续游戏 opens seq-1 with the opening scene of tier 5', [said.length, said[0]]);
      await waitFor(p2, () => { const s = JSON.parse(localStorage.getItem('spice.save.v1')); return !!s.seen['tier:seq:intro']; });
      const stored = await p2.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('spice.save.v1')).seen).filter(k => /seq|epilogue/.test(k)));
      check(stored.includes('tier:seq:intro') && !stored.includes('epilogue'), 'the stored save now holds that scene and no ending', stored);
      await passAndNext(p2, 'can-6');
      await p2.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      said = await playThrough(p2);
      check(said.length === 23 && said[22][1] === LAST_LINE, 'and passing can-6 plays its scenes and the new ending', [said.length, said[said.length - 1]]);
      await o2.ctx.close();
      // a v1.5 player who finished: the ending named CANCER as the next tier
      const o5 = await open(browser, DIST, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("seq-7", { through: true, epilogue: true })'), 'v15-save');
      const p5 = o5.page;
      st = await state(p5);
      check(st.save.done['seq-7'] && !st.save.done['can-1'] && !('epilogue' in st.save.seen) && st.save.seen['tier:seq:outro'] === true, 'a v1.5 save (seq-7 passed, its ending seen): the ending is not seen any more, the closing scene of tier 5 stays seen', Object.keys(st.save.seen).filter(k => /epilogue|seq:outro/.test(k)));
      await p5.click(T('start'));
      check(await onLevel(p5, 'can-1', CAN.intro.length + L('can-1').before.length) && !(await p5.$(T('end-card'))), '继续游戏 goes on to can-1 and its opening scenes (15 lines)', await where(p5));
      await o5.ctx.close();
      // a v1.6 save that finished the game keeps its ending, load after load
      const o3 = await open(browser, DIST, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("can-6", { through: true, epilogue: true })'), 'v16-save');
      const p3 = o3.page;
      st = await state(p3);
      check(st.save.seen.epilogue === true && st.save.done['can-6'], 'a v1.6 save with every level passed keeps the ending seen');
      await p3.click(T('start'));
      await p3.waitForSelector(T('level-select'));
      await sleep(400);
      st = await state(p3);
      check(!st.dialogue && !!(await p3.$(T('ending-note'))) && !(await p3.$(T('end-card'))), '继续游戏: the level list with its ending note, no dialogue, no end card again', st.dialogue);
      await o3.ctx.close();
      // every level passed, the ending never played (the page was closed on the last result card): 继续游戏 plays it
      const o4 = await open(browser, DIST, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("can-6", { through: true })'), 'v16-missed');
      const p4 = o4.page;
      await p4.click(T('start'));
      await p4.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      const missed = await playThrough(p4);
      check(missed.length === 1 && missed[0][1] === LAST_LINE, 'every level passed but the ending unseen: 继续游戏 plays the one line', missed);
      check(await waitFor(p4, () => !!document.querySelector('[data-testid=end-card]')), 'and then shows the end card');
      await o4.ctx.close();
    }

    // ================================================================= the same page without the level files of tiers 5 and 6
    {
      section('tiers with their text and no levels (' + path.relative(ROOT, FOUR_TIERS) + '): a game that ends on alu-7');
      const o = await open(browser, FOUR_TIERS, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("alu-7")'), 'four-tiers');
      const p = o.page;
      const g = await p.evaluate(() => ({ main: SPICE.MAIN_LEVELS.length, tiers: SPICE.TIERS.map(t => t.id), story: Object.keys(SPICE.LEVEL_STORY).filter(k => /^(seq|can)/.test(k)).length, foot: document.querySelector('[data-testid=title-foot]').textContent }));
      check(g.main === 23 && g.tiers.length === 6 && g.story === 13 && /23 关/.test(g.foot), '23 main levels; tiers 5 and 6 are known and their text is there, with no level to show', g);
      await p.click(T('open-manual'));
      await p.waitForSelector(T('manual'));
      check(!(await p.$(T('manual-steps'))) && !(await p.$(T('manual-analog'))), '说明 has no section about 步骤表 or 电压关 in a game without such levels');
      await p.click(T('manual-close'));
      await passAndNext(p, 'alu-7');
      await p.waitForSelector(T('dialogue'), { timeout: 6000 }).catch(() => {});
      const said = await playThrough(p);
      check(said.length >= 14 && said[said.length - 1][1] === LAST_LINE && /两扇门，交叉接/.test(said[said.length - 2][1]), '完成 after alu-7: its after-scene, the closing scene (with the moved lines) and the ending line', [said.length, said.slice(-2)]);
      check(await waitFor(p, () => !!document.querySelector('[data-testid=end-card]')), 'then the end card');
      await p.click(T('end-levels'));
      await sleep(200);
      const sel = await p.evaluate(() => ({ tiers: [].map.call(document.querySelectorAll('.select-screen .tier h2'), h => h.textContent), note: !!document.querySelector('[data-testid=ending-note]') }));
      check(sel.tiers.length === 4 && !sel.tiers.some(n => n === SEQ.name || n === CAN.name) && sel.note, 'the level list shows the four tiers that have levels, and the ending note', sel);
      const log = await p.evaluate(() => { document.querySelector('[data-testid=open-story-log]').click(); return [].map.call(document.querySelectorAll('[data-testid^="story-scene-"]'), e => e.getAttribute('data-testid')); });
      check(!log.some(k => /seq|can/.test(k)), '剧情回顾 lists nothing of tiers 5 and 6', log.filter(k => /seq|can/.test(k)));
      await o.ctx.close();
      // a v1.4 save that finished keeps its ending here: alu-7 is the last level
      const o2 = await open(browser, FOUR_TIERS, SIZES[0], new Function('return (' + saveUpTo.toString() + ')("alu-7", { through: true, epilogue: true })'), 'four-tiers-v14');
      check((await state(o2.page)).save.seen.epilogue === true, 'a finished v1.4 save keeps its ending while alu-7 is the last level');
      await o2.ctx.close();
    }

    section('console / network');
    check(allProblems.length === 0, 'no console error, page error, UI warning or network request in any page', allProblems.slice(0, 5));
  } finally {
    await browser.close();
  }
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
