#!/usr/bin/env node
// SPICE — story progression, old saves and empty slots. Run after node build.js.
// The release walkthrough uses the actual level order with no unlockall, jumps or story overrides.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const DIST = process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html');
const URL = pathToFileURL(DIST).href;
const { levels, tiers, epilogue } = require('../text/story.zh-CN.json');
const ids = Object.keys(levels).slice(22);
const errors = [];
const T = id => '[data-testid="' + id + '"]';
const state = p => p.evaluate(() => SPICE.UI.debug.state());

function saveUpTo({ id, ...opts }) {
  const M = SPICE.MAIN_LEVELS, at = M.findIndex(l => l.id === id), st = SPICE.STORY;
  const s = { version: 1, done: {}, circuits: {}, seen: { prologue: true }, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
  const has = a => Array.isArray(a) && a.length > 0;
  const n = at + (opts.through ? 1 : 0);
  M.slice(0, n).forEach((l, i) => {
    s.done[l.id] = { stars: 3, metrics: {} };
    s.seen['tut:' + l.id] = true;
    if (has(st.tierIntro[l.tier])) s.seen['tier:' + l.tier + ':intro'] = true;
    if (has(l.dialogueBefore)) s.seen['lvl:' + l.id + ':before'] = true;
    if (l.listing) s.seen['listing:' + l.id] = true;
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
  // Skip tutorial popups so they cannot intercept the task tab.
  for (const l of M) s.seen['tut:' + l.id] = true;
  localStorage.setItem('spice.save.v1', JSON.stringify(s));
}

async function open(browser, save, phone = false, fixture) {
  const p = await browser.newPage({ locale: 'zh-CN',
    viewport: phone ? { width: 390, height: 844 } : { width: 1440, height: 900 },
    isMobile: phone, hasTouch: phone, reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(8000);
  p.on('pageerror', e => errors.push(e.message));
  if (fixture) await p.addInitScript(fixture);
  await p.goto(URL);
  await p.waitForSelector(T('title-screen'));
  await p.evaluate(saveUpTo, save);
  await p.reload();
  await p.waitForSelector(T('start'));
  return p;
}

// Read the visible lines of exactly one dialogue. A second one may follow immediately.
async function read(p, expected, tag) {
  await p.waitForSelector(T('dialogue-next'));
  const lines = await p.evaluate(() => {
    const result = [];
    const { total } = SPICE.UI.debug.state().dialogue;
    for (let i = 0; i < total; i++) {
      const d = SPICE.UI.debug.state().dialogue;
      if (!d || d.index !== i) throw new Error('Unexpected dialogue index ' + i);
      result.push({ who: d.who, text: document.querySelector('.dlg-text').textContent });
      document.querySelector('[data-testid=dialogue-next]').click();
    }
    return result;
  });
  assert.deepEqual(lines, expected, tag + ' dialogue');
}

const films = { 'alu-7': '01-second-clock', 'spi-5': '02-tape-04', 'fpga-4': '03-one-machine' };
async function skipFilm(p, id) {
  if (!films[id]) return;
  await p.waitForSelector(T('interlude'));
  assert.equal((await state(p)).film, films[id]);
  assert.ok(await p.locator(T('film-video')).evaluate(v => v.paused), 'reduced motion waits for Play');
  await p.click(T('film-skip'));
  await p.waitForSelector(T('interlude'), { state: 'detached' });
  assert.equal((await state(p)).save.seen['film:' + films[id]], true);
}

async function board(p, id) {
  await p.waitForFunction(id => {
    const s = SPICE.UI.debug.state();
    return s.screen === 'level' && s.level === id && !s.dialogue && !s.result && !s.film && !SPICE.Transition.active();
  }, id);
}

async function advance(p, id, phone = false) {
  const result = await p.evaluate(async id => {
    const { debug } = SPICE.UI;
    const level = SPICE.MAIN_LEVELS.find(l => l.id === id);
    debug.setCircuit(level.mode === 'stage' ? SPICE.Stage.circuitOf(level.solution) : level.solution);
    const r = await debug.run();
    return [r.passed, r.stars];
  }, id);
  assert.deepEqual(result, [true, 3], id + ' solution');
  await p.waitForSelector(T('result-pass'));
  assert.equal(await p.textContent('.res-fact p'), levels[id].fact, id + ' history');
  if (phone) await p.tap(T('next')); else await p.click(T('next'));
  if (id === 'spi-5') await listing(p);
}

async function listing(p) {
  await p.waitForSelector(T('listing'));
  await p.click(T('listing-go'));
  await p.waitForSelector(T('listing'), { state: 'detached' });
}

async function walkthrough(browser, phone) {
  const p = await open(browser, { id: 'alu-7' }, phone);
  assert.deepEqual(await p.evaluate(() => SPICE.MAIN_LEVELS.slice(22).map(l => l.id)), ids);
  assert.equal(ids.length, 43);
  await p.click(T('start'));
  for (const [i, id] of ids.entries()) {
    const tier = id.split('-')[0], last = !ids[i + 1];
    const intro = id.endsWith('-1') ? tiers[tier].intro : [];
    const outro = last || ids[i + 1].split('-')[0] !== tier ? (tiers[tier].outro || []) : [];
    if (i) await read(p, [...intro, ...levels[id].before], id + ' before');
    await board(p, id);
    if (phone) await p.tap('.lv-tabs .tab-info');
    assert.equal(await p.textContent('.brief p'), levels[id].brief, id + ' brief');
    assert.ok((await p.textContent(T('crumb-client'))).includes(levels[id].client), id + ' client');
    assert.ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await advance(p, id, phone);
    const end = id === 'alu-7' ? outro.slice(0, outro.findIndex(l => l.who === 'rewop')) : outro;
    await read(p, [...levels[id].after, ...end], id + ' after');
    if (last) await read(p, epilogue, 'rooftop epilogue');
    await skipFilm(p, id);
  }
  await p.waitForSelector(T('end-card'));
  assert.match(await p.innerText(T('end-card')), /主线到此结束/);
  await p.click(T('end-levels'));
  assert.match(await p.innerText(T('ending-note')), /十二个层级/);
  assert.equal(await p.locator('.select-screen .tier').count(), 12);
  await p.click(T('open-story-log'));
  await p.waitForSelector(T('story-log'));
  const seen = await p.evaluate(() => Array.from(document.querySelectorAll('.slog-item'), e => e.dataset.key));
  for (const id of ids.slice(1)) {
    for (const phase of ['before', 'after']) assert.equal(seen.filter(k => k === 'lvl:' + id + ':' + phase).length, 1, id);
  }
  assert.deepEqual(seen.filter(s => s.startsWith('film:')), Object.values(films).map(id => 'film:' + id));
  assert.equal(seen.at(-1), 'epilogue');
  const s = (await state(p)).save;
  assert.ok(s.seen.epilogue && s.seen['listing:spi-5'] && ids.every(id => s.done[id]?.stars === 3));
  await p.reload();
  await p.click(T('start'));
  await p.waitForSelector(T('level-select'));
  assert.equal((await state(p)).dialogue, null);
  assert.equal(await p.locator(T('end-card')).count(), 0);
  await p.close();
  console.log(phone ? 'phone' : 'desktop', 'alu-7 to mod-5, 43 three-star solutions, all scenes and cards, no repeats');
}

async function oldSaves(browser) {
  for (const [id, next] of [['alu-7', 'seq'], ['seq-7', 'can'], ['can-6', 'spi'], ['spi-5', 'cpu'], ['cpu-7', 'vhdl']]) {
    const p = await open(browser, { id, through: true, epilogue: true });
    const s = (await state(p)).save;
    assert.ok(s.done[id] && !s.seen.epilogue, id + ' keeps progress and clears the former teaser');
    await p.click(T('start'));
    await skipFilm(p, id);
    await read(p, [...tiers[next].intro, ...levels[next + '-1'].before], id + ' continued');
    await board(p, next + '-1');
    const saved = await p.evaluate(() => JSON.parse(localStorage.getItem('spice.save.v1')));
    assert.ok(saved.seen['tier:' + next + ':intro'] && !saved.seen.epilogue);
    await p.close();
  }
  // A save from before the processor got two more puzzles should land on the first of them.
  const cpu = await open(browser, { id: 'cpu-5', through: true, epilogue: true });
  await cpu.click(T('start'));
  await read(cpu, levels['cpu-6'].before, 'continue to cpu-6');
  await board(cpu, 'cpu-6');
  await cpu.close();
  // Closed on the old last result card, before the printer page or any closing dialogue.
  const p = await open(browser, { id: 'spi-5' });
  await p.evaluate(() => {
    const s = JSON.parse(localStorage.getItem('spice.save.v1'));
    s.done['spi-5'] = { stars: 3, metrics: {} };
    localStorage.setItem('spice.save.v1', JSON.stringify(s));
  });
  await p.reload();
  await p.click(T('start'));
  await listing(p);
  await read(p, [...levels['spi-5'].after, ...tiers.spi.outro], 'missed closing after listing');
  await skipFilm(p, 'spi-5');
  await read(p, [...tiers.cpu.intro, ...levels['cpu-1'].before], 'first processor level');
  await board(p, 'cpu-1');
  assert.ok((await state(p)).save.seen['listing:spi-5']);
  await p.close();
  console.log('v1.4 through v1.8 saves continued, missed listing recovered');
}

// These slots are filled in the shipped game. Simulate unfinished levels to exercise
// the fallback UI and skip rules without leaving holes in the actual plot.
async function unfinished(browser) {
  const p = await open(browser, { id: 'seq-5' }, false, () => {
    const S = window.SPICE = {};
    Object.defineProperty(S, 'STORY_TEXT', { configurable: true, set(value) {
      for (const id of ['seq-6', 'seq-7', 'can-2', 'can-4']) {
        Object.assign(value.levels[id], { client: '', brief: '', before: [], after: [] });
      }
      Object.defineProperty(S, 'STORY_TEXT', { value, configurable: true, writable: true });
    } });
  });
  await p.click(T('start'));
  for (const id of ['seq-5', 'seq-6', 'seq-7', 'can-1', 'can-2']) {
    if (id === 'can-1') await read(p, [...tiers.can.intro, ...levels[id].before], id);
    await board(p, id);
    if (['seq-6', 'seq-7', 'can-2'].includes(id)) {
      assert.equal(await p.locator('.brief, .crumb-client').count(), 0);
      assert.ok(await p.evaluate(() => document.querySelector('.p-info .scroll').firstElementChild.classList.contains('goal')));
    }
    await advance(p, id);
    if (id === 'seq-5' || id === 'can-1') await read(p, levels[id].after, id);
    if (id === 'seq-7') await read(p, tiers.seq.outro, id);
  }
  await read(p, levels['can-3'].before, 'can-3');
  const s = (await state(p)).save;
  assert.ok(!Object.keys(s.seen).some(k => /^lvl:(seq-6|seq-7|can-2):/.test(k)));
  await p.close();
  console.log('empty sequential and analog slots skip cleanly');
}

(async () => {
  const browser = await chromium.launch();
  try {
    await walkthrough(browser, false);
    await walkthrough(browser, true);
    await oldSaves(browser);
    await unfinished(browser);
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
