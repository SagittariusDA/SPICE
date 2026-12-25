// Run after node build.js with Playwright. The extra story lives only inside fresh test contexts.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const file = process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html');
const url = pathToFileURL(file).href + '?fast=1&unlockall=1';
const game = require('../text/story.zh-CN.json');
const upcoming = require('../text/story.t8-t12.zh-CN.json');
const act2 = {
  tiers: Object.fromEntries(Object.entries(game.tiers).filter(([key]) => ['seq', 'can', 'spi'].includes(key))),
  levels: Object.fromEntries(Object.entries(game.levels).filter(([id]) => /^(seq|can|spi)-\d+$/.test(id))),
  epilogue: game.epilogue,
};
const full = require('../text/story.full.zh-CN.json');

async function replay(browser, width, height, part) {
  const touch = width < 500;
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  try {
    const scenes = {};
    for (const [tier, t] of Object.entries(part.tiers)) {
      scenes['tier:' + tier + ':intro'] = t.intro;
      for (const [id, l] of Object.entries(part.levels)) if (id.startsWith(tier + '-')) {
        scenes['lvl:' + id + ':before'] = l.before;
        scenes['lvl:' + id + ':after'] = l.after;
      }
      if (t.outro) scenes['tier:' + tier + ':outro'] = t.outro;
    }
    scenes.epilogue = part.epilogue;
    // Borrow one solved puzzle for the pass cards while the later levels are in development.
    // This changes only this test context. Real level definitions always take priority.
    await page.addInitScript(({ full, ids, keys }) => {
      // Act II runs on the unmodified release. Only the future acts use a test pack.
      if (full) Object.defineProperty(window.SPICE = {}, 'STORY_TEXT', { configurable: true, set() {
        const S = window.SPICE;
        Object.defineProperty(S, 'STORY_TEXT', { value: full, configurable: true, writable: true });
        const sample = S._levelDefs.find(l => l.id === 'gate-1');
        for (const id of ids) {
          if (S._levelDefs.some(l => l.id === id)) continue;
          const [tier, n] = id.split('-');
          S._levelDefs.push({ ...sample, id, tier, num: +n, title: full.levels[id]._title, unlocks: null });
        }
      } });
      const seen = Object.fromEntries(keys.map(k => [k, true]));
      localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, seen, settings: { sound: false } }));
    }, { full: part === upcoming ? full : null, ids: Object.keys(part.levels), keys: Object.keys(scenes) });
    await page.goto(url);
    await page.waitForSelector('[data-testid="title-screen"]', { timeout: 7000 });
    await page.evaluate(() => SPICE.UI.debug.showSelect());
    await page.locator('[data-testid="open-story-log"]').click({ timeout: 5000 });
    const result = await page.evaluate(async () => {
      const keys = [], lines = [], overflow = [];
      const items = document.querySelectorAll('.slog-item');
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
          if (lines.length > 500) throw new Error('Repeated scene');
        }
        await Promise.resolve();
        head.click();
      }
      return { keys, lines, overflow };
    });
    assert.deepEqual(errors, []);
    assert.deepEqual(result.keys, Object.keys(scenes));
    assert.deepEqual(result.lines, Object.values(scenes).flat());
    assert.deepEqual(result.overflow, []);
    const notes = await page.evaluate(async ({ ids, released }) => {
      const debug = SPICE.UI.debug, shown = {};
      for (const id of ids) {
        debug.closeOverlays();
        debug.gotoLevel(id);
        // Unreleased manuscript headings are working titles on a borrowed test board.
        if (released) for (const selector of ['.lv-title h1', '.crumb-client']) {
          const label = document.querySelector(selector);
          if (!label || label.scrollWidth > label.clientWidth + 1) throw new Error(id + ' clipped ' + selector + ' at ' + innerWidth);
        }
        debug.setCircuit(SPICE.LEVELS.find(l => l.id === id).solution);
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
    }, { ids: Object.keys(part.levels), released: part === act2 });
    assert.deepEqual(errors, []);
    assert.deepEqual(notes, Object.fromEntries(Object.entries(part.levels).map(([id, l]) => [id, l.fact])));
    console.log(width + 'x' + height, result.keys.length, 'scenes', result.lines.length, 'lines,',
      Object.keys(notes).length, 'history notes, no overflow');
  } finally { await page.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try {
    assert.equal(Object.keys(act2.levels).length, 18);
    for (const part of [act2, upcoming]) {
      await replay(browser, 390, 844, part);
      await replay(browser, 320, 568, part);
      await replay(browser, 1440, 900, part);
    }
  } finally { await browser.close(); }
})().catch(err => { console.error(err.stack); process.exitCode = 1; });
