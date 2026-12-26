// Follow a fresh offline save through the main path, including printout, films and ending.
// node build.js && node tests/e2e-campaign.js
// Install each reference circuit, but use the game's own navigation, timing and unlocks.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const { views } = require('./fixtures/stage-sizes.js');
const cuts = require('../cinematics/cuts.js');
const url = pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href;

async function play(browser, view) {
  const context = await browser.newContext({ locale: 'zh-CN', ...views[view], offline: true });
  const page = await context.newPage(), errors = [], films = [];
  page.setDefaultTimeout(10000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) errors.push(r.url().slice(0, 100)); });
  const test = id => page.getByTestId(id);
  const press = el => views[view].hasTouch ? el.tap() : el.click();

  // Leave film playback alone. Skip dialogue and guided steps with their own controls.
  // The title, level and result can still be mounted underneath these overlays.
  async function arrive(goal) {
    for (let i = 0; i < 16; i++) {
      const action = await page.waitForFunction(id => {
        const s = SPICE.UI.debug.state();
        const visible = name => !!document.querySelector('[data-testid="' + name + '"]')?.offsetWidth;
        if (s.film) return 'film';
        if (s.dialogue) return 'dialogue-skip';
        if (visible('listing-go')) return 'listing-go';
        if (SPICE.Transition.active()) return false;
        if (s.tutorial) return visible('tutorial-skip') && 'tutorial-skip';
        if (!id) return visible('end-card') && 'arrived';
        if (s.screen !== 'level' || s.level !== id || s.result) return false;
        if (visible('run')) return 'arrived';
        return !!document.querySelector('.lv-tabs .tab-main')?.offsetWidth && 'board';
      }, goal, { polling: 120 });
      const step = await action.jsonValue();
      await action.dispose();
      if (step === 'arrived') return;
      if (step === 'film') {
        films.push(await page.evaluate(() => SPICE.UI.debug.state().film));
        await page.waitForFunction(() => !SPICE.UI.debug.state().film, null, { timeout: 60000, polling: 250 });
      } else if (step === 'board') await press(page.locator('.lv-tabs .tab-main'));
      else await press(test(step));
    }
    throw new Error('Repeated overlays before ' + (goal || 'the ending'));
  }

  let current = 'title';
  try {
    await page.goto(url);
    await test('start').waitFor();
    const { main, side, fast, unlockAll } = await page.evaluate(() => {
      const s = SPICE.UI.debug.state();
      return { main: SPICE.MAIN_LEVELS.map(l => l.id), fast: s.fast, unlockAll: s.unlockAll,
        side: SPICE.LEVELS.filter(l => l.parent).map(l => [l.id, l.parent]) };
    });
    assert.equal(fast, false);
    assert.equal(unlockAll, false);
    async function checkProgress(count) {
      const progress = await page.evaluate(() => {
        const s = SPICE.UI.debug.state();
        return { open: s.unlocked.sort(), stars: Object.fromEntries(Object.entries(s.save.done).map(([k, v]) => [k, v.stars])) };
      });
      const passed = main.slice(0, count);
      const practices = side.filter(([, parent]) => passed.includes(parent)).map(([id]) => id);
      assert.deepEqual(progress.open, main.slice(0, count + 1).concat(practices).sort());
      assert.deepEqual(progress.stars, Object.fromEntries(passed.map(id => [id, 3])));
    }
    await checkProgress(0);
    await press(test('start'));
    for (const [i, id] of main.entries()) {
      current = id;
      await arrive(id);
      await page.evaluate(id => {
        const level = SPICE.MAIN_LEVELS.find(l => l.id === id);
        SPICE.UI.debug.setCircuit(SPICE.Stage.is(level) ? SPICE.Stage.circuitOf(level.solution) : level.solution);
      }, id);
      await press(test('run'));
      await test('result-pass').waitFor();
      await checkProgress(i + 1);
      await press(test('next'));
    }
    current = 'ending';
    await arrive(null);
    assert.deepEqual(films, cuts.map(c => c.id));
    assert.ok(await page.evaluate(() => SPICE.UI.debug.state().save.seen.epilogue));
    const score = () => test('end-total').getAttribute('aria-label');
    const total = main.length * 3;
    assert.equal(await score(), '一共 ' + total + ' 颗星，满分 ' + total + ' 颗');
    assert.ok((await test('end-side').innerText()).includes('0 / ' + side.length));
    await press(test('end-levels'));
    current = 'restart';
    await page.reload();
    await test('start').waitFor();
    await checkProgress(main.length);
    await press(test('open-levels'));
    await press(test('open-end-card'));
    assert.equal(await score(), '一共 ' + total + ' 颗星，满分 ' + total + ' 颗');
    assert.deepEqual(errors, []);
    console.log(view, main.length, 'main levels,', side.length, 'practice unlocks,', films.length, 'films, ending and reload passed');
  } catch (error) {
    console.error(view, current, errors);
    throw error;
  } finally { await context.close(); }
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const view of ['desk', 'phone553']) await play(browser, view);
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
