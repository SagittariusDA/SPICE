// SPICE — build the wiring, carry, shift and tiers 5–7 exercises using only the canvas controls.
// node build.js && node tests/e2e-side-board.js [--phone|--desktop] [seq-1s1 ...]
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const { pointer, hands, sleep } = require('./fixtures/board-driver.js');
const url = pathToFileURL(process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'SPICE-MVP.html')).href;
const args = process.argv.slice(2), only = args.filter(x => !x.startsWith('--'));

async function build(page, input, id) {
  await page.evaluate(id => SPICE.UI.debug.gotoLevel(id, { tutorial: false }), id);
  await page.getByTestId('level-screen').waitFor();
  await sleep(250);
  const ref = await page.evaluate(id => SPICE.LEVELS.find(l => l.id === id).solution, id);
  const hand = hands(page, input), ids = {};
  const press = async name => {
    const button = page.getByTestId(name);
    if (input.touch) await button.tap(); else await button.click();
  };
  for (const part of ref.comps) {
    ids[part.id] = await hand.place(part);
    if (!(part.value > 0)) continue;
    const steps = await page.evaluate(([id, type]) => SPICE.analog.steps(SPICE.LEVELS.find(l => l.id === id), type), [id, part.type]);
    const target = steps.indexOf(part.value);
    assert.ok(target >= 0, id + ' ' + part.type + ': unreachable value ' + part.value);
    const slider = page.getByTestId('value-slider');
    const current = Number(await slider.inputValue());
    for (let j = 0; j < Math.abs(target - current); j++) await press(target > current ? 'value-up' : 'value-down');
    assert.equal(Number(await slider.inputValue()), target, id + ' ' + part.id);
    // On a short phone the waveform occupies the board briefly after a value change.
    await page.locator('.an-mid.peek').waitFor({ state: 'detached', timeout: 3000 });
  }
  const pin = p => ({ comp: ids[p.comp] || p.comp, pin: p.pin });
  for (const w of ref.wires) await hand.wire(pin(w.a), pin(w.b));
  await press('run');
  await page.waitForFunction(() => {
    const s = SPICE.UI.debug.state();
    return !s.running && !!s.lastResult;
  });
  const r = await page.evaluate(() => ({ stars: SPICE.UI.debug.state().lastResult.stars,
    reason: document.querySelector('[data-testid=fail-message]')?.textContent }));
  assert.equal(r.stars, 3, id + ' ' + r.reason);
  await page.getByTestId('result-pass').waitFor();
  return hand.misses;
}

(async () => {
  const browser = await chromium.launch();
  let played = 0;
  try {
    for (const { tag: name, w: width, h: height, touch = false } of require('./fixtures/stage-sizes.js').sizes) {
      if (args.includes(touch ? '--desktop' : '--phone')) continue;
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: touch, isMobile: touch });
      page.setDefaultTimeout(5500);
      page.on('pageerror', e => { console.error(name, e.message); process.exitCode = 1; });
      await page.goto(url + '?unlockall=1&nostory=1&fast=1');
      const input = await pointer(page, touch);
      const ids = await page.evaluate(() => SPICE.LEVELS.filter(l => l.parent &&
        (['mos-1', 'add-3', 'alu-5'].includes(l.parent) || ['seq', 'can', 'spi'].includes(l.tier))).map(l => l.id));
      if (!only.length) assert.equal(ids.length, 42);
      for (const id of only.length ? only : ids) {
        assert.ok(ids.includes(id), id);
        try {
          const misses = await build(page, input, id);
          console.log(name, id, '3 stars', misses.length ? JSON.stringify(misses.slice(0, 2)) : '');
          played++;
        } catch (e) {
          console.error('FAIL', name, id, e.message.slice(0, 280));
          process.exitCode = 1;
          if (process.env.SPICE_SHOTS) await page.screenshot({ path: path.join(process.env.SPICE_SHOTS, name + '-' + id + '.png') });
        }
      }
      await page.close();
    }
    console.log(played + ' exercise boards built and passed');
  } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
