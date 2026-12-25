// Run after node build.js with Playwright. The extra story lives only inside fresh test contexts.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const file = process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html');
const url = pathToFileURL(file).href + '?fast=1&unlockall=1';
const part = require('../text/story.t5-t12.zh-CN.json');
const full = require('../text/story.full.zh-CN.json');

async function replay(browser, width, height) {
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
    // Simulate the level metadata in this browser context only. Use the real adapter,
    // level assembler and replay player. Never put test levels into a release HTML file.
    await page.addInitScript(({ full, ids, keys }) => {
      const S = window.SPICE = {};
      Object.defineProperty(S, 'STORY_TEXT', { configurable: true, set() {
        Object.defineProperty(S, 'STORY_TEXT', { value: full, configurable: true, writable: true });
        for (const id of ids) {
          const [tier, n] = id.split('-');
          S._levelDefs.push({ id, tier, num: +n, mode: 'gate', title: full.levels[id]._title });
        }
      } });
      const seen = Object.fromEntries(keys.map(k => [k, true]));
      localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, seen, settings: { sound: false } }));
    }, { full, ids: Object.keys(part.levels), keys: Object.keys(scenes) });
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
    console.log(width + 'x' + height, result.keys.length, 'scenes', result.lines.length, 'lines, no overflow');
  } finally { await page.close(); }
}
(async () => {
  const browser = await chromium.launch();
  try {
    await replay(browser, 390, 844);
    await replay(browser, 320, 568);
    await replay(browser, 1440, 900);
  } finally { await browser.close(); }
})().catch(err => { console.error(err.stack); process.exitCode = 1; });
