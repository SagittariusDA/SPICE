// Run after node build.js with Playwright. Verify the real release text and solutions in fresh test contexts.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const file = process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html');
const url = pathToFileURL(file).href + '?fast=1&unlockall=1';
const game = require('../text/story.zh-CN.json');
const boards = require('../text/story.full.zh-CN.json').levels;
async function replay(browser, width, height, part) {
  const touch = width < 500;
  const page = await browser.newPage({ locale: 'zh-CN', viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    const scenes = { prologue: part.prologue };
    for (const [tier, t] of Object.entries(part.tiers)) {
      scenes['tier:' + tier + ':intro'] = t.intro;
      for (const [id, l] of Object.entries(part.levels)) if (id.startsWith((tier === 'adder' ? 'add' : tier) + '-')) {
        scenes['lvl:' + id + ':before'] = l.before;
        scenes['lvl:' + id + ':after'] = l.after;
      }
      if (t.outro) scenes['tier:' + tier + ':outro'] = t.outro;
    }
    scenes.epilogue = part.epilogue;
    assert.equal(Object.keys(scenes).length, 155, 'prologue, 12 intros, 130 level scenes, 11 outros and epilogue');
    // Unlock the log only. No replacement story or puzzle data.
    await page.addInitScript(keys => {
      const seen = Object.fromEntries(keys.map(k => [k, true]));
      localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, seen, settings: { sound: false } }));
    }, Object.keys(scenes));
    await page.goto(url);
    await page.waitForSelector('[data-testid="title-screen"]', { timeout: 7000 });
    await page.evaluate(() => SPICE.UI.debug.showSelect());
    await page.locator('[data-testid="open-story-log"]').click({ timeout: 5000 });
    const result = await page.evaluate(async lineCount => {
      const keys = [], lines = [], overflow = [];
      // Film entries have their own replay controls. They must keep their act boundaries
      // and must not be counted as level dialogues when all the exercises are installed.
      const films = [...document.querySelectorAll('.slog-film')].map(e => [e.dataset.key, e.nextElementSibling?.dataset.key]);
      const items = document.querySelectorAll('.slog-item:not(.slog-film)');
      for (const scene of items) {
        keys.push(scene.dataset.key);
        const head = scene.querySelector('.slog-head');
        head.click();
        scene.querySelector('.slog-acts button').click();
        let d;
        while ((d = SPICE.UI.debug.state().dialogue)) {
          const label = document.querySelector('.dlg-text');
          const next = document.querySelector('[data-testid=dialogue-next]');
          const r = label.getBoundingClientRect(), btn = next.getBoundingClientRect();
          if (!d.typing) {
            lines.push({ who: d.who, text: label.textContent });
            const outside = box => box.left < -1 || box.right > innerWidth + 1 || box.top < -1 || box.bottom > innerHeight + 1;
            if (label.scrollWidth > label.clientWidth + 1 || label.scrollHeight > label.clientHeight + 1 || outside(r) || outside(btn)) {
              overflow.push([scene.dataset.key, d.index, label.clientWidth, label.scrollWidth, label.clientHeight, label.scrollHeight]);
            }
          }
          next.click();
          if (lines.length > lineCount) throw new Error('Repeated scene');
        }
        await Promise.resolve();
        head.click();
      }
      return { keys, lines, overflow, films };
    }, Object.values(scenes).flat().length);
    assert.deepEqual(errors, []);
    assert.deepEqual(result.films, [
      ['film:01-second-clock', 'tier:seq:intro'],
      ['film:02-tape-04', 'tier:cpu:intro'],
      ['film:03-one-machine', 'tier:mc:intro']
    ]);
    assert.deepEqual(result.keys, Object.keys(scenes));
    assert.deepEqual(result.lines, Object.values(scenes).flat());
    assert.deepEqual(result.overflow, []);
    const notes = await page.evaluate(async ids => {
      const debug = SPICE.UI.debug, shown = {};
      for (const id of ids) {
        debug.closeOverlays();
        debug.gotoLevel(id);
        for (const selector of ['.lv-title h1', '.crumb-client']) {
          const label = document.querySelector(selector);
          if (!label || label.scrollWidth > label.clientWidth + 1) throw new Error(id + ' clipped ' + selector + ' at ' + innerWidth);
        }
        const level = SPICE.LEVELS.find(l => l.id === id);
        debug.setCircuit(level.mode === 'stage' ? SPICE.Stage.circuitOf(level.solution) : level.solution);
        await debug.run();
        const card = document.querySelector('.res-card'), note = card?.querySelector('.res-fact p');
        if (!note) throw new Error(id + ' has no history note on the pass card');
        // A short screen can scroll the card, with the buttons pinned above its lower edge.
        card.scrollTop = card.scrollHeight;
        const r = note.getBoundingClientRect(), bottom = card.querySelector('.res-actions').getBoundingClientRect().top;
        if (!r.height || r.left < -1 || r.right > innerWidth + 1 || r.top < card.getBoundingClientRect().top - 1
            || r.bottom > bottom + 1 || note.scrollWidth > note.clientWidth + 1 || note.scrollHeight > note.clientHeight + 1) {
          throw new Error(id + ' history note clipped at ' + innerWidth + 'x' + innerHeight);
        }
        shown[id] = note.textContent;
      }
      return shown;
    }, Object.keys(boards));
    assert.deepEqual(errors, []);
    assert.deepEqual(notes, Object.fromEntries(Object.entries(boards).map(([id, l]) => [id, l.fact])));
    console.log(width + 'x' + height, result.keys.length, 'scenes', result.lines.length, 'lines,',
      Object.keys(notes).length, 'history notes, no overflow');
  } finally { await page.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try {
    assert.equal(Object.keys(game.levels).length, 65);
    assert.equal(Object.keys(boards).length, 197);
    for (const [width, height] of [[390, 844], [320, 568], [1440, 900]]) {
      await replay(browser, width, height, game);
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err.stack); process.exitCode = 1; });
