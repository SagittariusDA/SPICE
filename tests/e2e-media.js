// Offline release, settings, sound effects, scene art and existing v1 saves.
// node build.js && node tests/e2e-media.js
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const dist = process.env.SPICE_DIST || path.join(__dirname, '..', 'dist', 'index.html');
const url = pathToFileURL(dist).href + '?fast=1&unlockall=1&lang=zh-CN';

async function main() {
  const browser = await chromium.launch();
  const problems = [];
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, locale: 'zh-CN' });
    page.setDefaultTimeout(10000);
    page.on('pageerror', e => problems.push(e.message.slice(0, 250)));
    page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) problems.push(r.url().slice(0, 160)); });
    // Observe the real Web Audio output without exposing state in the finished game.
    await page.addInitScript(() => {
      const probe = window.probe = { gains: [], skyline: null };
      const draw = CanvasRenderingContext2D.prototype.drawImage;
      CanvasRenderingContext2D.prototype.drawImage = function (img, ...args) {
        const result = draw.call(this, img, ...args);
        if (this.canvas.dataset.artwork === 'skyline' && img instanceof HTMLImageElement) {
          probe.skyline = img.naturalWidth < img.naturalHeight ? 'portrait' : 'landscape';
        }
        return result;
      };
      const connect = AudioNode.prototype.connect;
      AudioNode.prototype.connect = function (to, ...args) {
        if (this instanceof GainNode && to instanceof AudioDestinationNode) probe.gains.push(this.gain);
        return connect.call(this, to, ...args);
      };
    });
    const get = id => page.getByTestId(id);
    const state = () => page.evaluate(() => SPICE.UI.debug.state());
    const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('spice.save.v1')));
    const mix = sfx => page.waitForFunction(a => probe.gains.length === 2 && Math.abs(probe.gains[0].value - a) < .002, sfx);
    await page.goto(url);
    await page.waitForSelector('.panorama .cityscape');
    assert.equal(await page.title(), 'SPICE');
    assert.equal(await page.locator('.subtitle').count(), 0);
    assert.equal(await page.evaluate(() => Object.keys(SPICE.Score.tracks).length), 6);
    assert.equal(await page.locator('template[data-mime="video/mp4"]').count(), 3);
    assert.equal(await page.locator('audio, video').count(), 0);
    const menu = await get('start').boundingBox();
    await get('title-settings').click();
    for (const [key, value] of Object.entries({ master: 60, music: 25, effects: 40 })) {
      const slider = get('volume-' + key);
      await slider.fill(String(value));
      assert.equal(await slider.getAttribute('aria-valuetext'), value + '%');
    }
    await mix(.55 * .6 * .4);
    await get('settings-sound').click();
    await mix(0);
    await get('settings-sound').click();
    await mix(.55 * .6 * .4);
    for (const h of [720, 1080, 2160, 1440]) {
      await get('resolution').selectOption(String(h));
      const size = await page.locator('.cityscape').evaluate(cv => [cv.width, cv.height]);
      assert.deepEqual(size, [h * 16 / 9, h]);
      assert.ok((await get('resolution-info').textContent()).includes(size.join(' × ')));
      assert.deepEqual(await get('start').boundingBox(), menu);
    }
    await page.keyboard.press('Escape');
    assert.ok(await get('title-settings').evaluate(b => b === document.activeElement));
    await page.reload();
    await page.waitForSelector('.panorama');
    assert.equal(await page.locator('.cityscape').evaluate(cv => cv.width), 2560);
    const prefs = (await state()).save.settings;
    assert.deepEqual([prefs.master, prefs.music, prefs.effects, prefs.resolution], [60, 25, 40, '1440']);
    console.log('Mix, mute, screen scale, focus return and preferences persisted.');

    await get('start').click();
    await page.waitForSelector('.illustrated .scene-art[data-artwork=skyline]');
    await page.waitForFunction(() => probe.skyline === 'landscape');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForFunction(() => probe.skyline === 'portrait');
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.waitForFunction(() => probe.skyline === 'landscape');
    for (let i = 0; i < 8; i++) await get('dialogue-next').click();
    assert.equal((await state()).dialogue.who, 'xiaofu');
    await page.waitForSelector('.illustrated .scene-art[data-artwork=workshop]');
    await get('dialogue-skip').click();
    const go = id => page.evaluate(k => SPICE.UI.debug.gotoLevel(k), id);
    console.log('Story locations and offline media verified.');

    await go('mos-1');
    const pin = key => page.evaluate(name => {
      const r = SPICE.UI.debug.editor().getScreenRect('pin:' + name);
      return [r.x + r.w / 2, r.y + r.h / 2];
    }, key);
    const from = await pin('IN:A.P');
    await get('open-settings').click();
    await get('resolution').selectOption('1080');
    await get('settings-close').click();
    const start = await pin('IN:A.P'), end = await pin('OUT:Y.P');
    assert.ok(Math.hypot(start[0] - from[0], start[1] - from[1]) < 1);
    await page.mouse.move(...start);
    await page.mouse.down();
    await page.mouse.move(...end, { steps: 15 });
    await page.mouse.up();
    assert.equal(await page.evaluate(() => SPICE.UI.debug.getCircuit().wires.length), 1);
    await page.reload(); // pagehide must save the new wire, even before the normal save timer.
    await get('title-settings').waitFor();
    assert.equal((await saved()).circuits['mos-1'].wires.length, 1);
    await go('mos-1');
    assert.equal(await page.evaluate(() => SPICE.UI.debug.getCircuit().wires.length), 1);
    await page.evaluate(() => SPICE.UI.debug.run());
    assert.equal((await saved()).done['mos-1'].stars, 3);
    await page.reload();
    await get('start').click();
    assert.equal((await state()).level, 'mos-2');
    assert.equal((await state()).save.done['mos-1'].stars, 3);
    console.log('Real pointer wire after a resize, pagehide save, reload and Continue passed.');

    // An existing v1 save has no newly introduced mixer fields.
    await page.evaluate(() => {
      // An older install has no per-control preferences to override the snapshot.
      for (const key of Object.keys(localStorage)) if (key.startsWith('spice.settings.v1.')) localStorage.removeItem(key);
      const old = JSON.parse(localStorage.getItem('spice.save.v1'));
      old.settings = { sound: false, textSpeed: 'instant' };
      localStorage.setItem('spice.save.v1', JSON.stringify(old));
    });
    await page.reload();
    await get('title-settings').click();
    const migrated = (await state()).save;
    assert.equal(migrated.settings.sound, false);
    assert.equal(migrated.settings.textSpeed, 'instant');
    assert.equal(migrated.done['mos-1'].stars, 3);
    assert.equal(migrated.circuits['mos-1'].wires.length, 1);
    await mix(0);
    assert.deepEqual([migrated.settings.master, migrated.settings.music, migrated.settings.effects, migrated.settings.resolution], [85, 55, 85, 'auto']);
    await get('reset-progress').click();
    await get('reset-confirm').click();
    assert.deepEqual((await saved()).settings, migrated.settings);
    assert.deepEqual((await saved()).done, {});
    assert.deepEqual(problems, []);
    console.log('Legacy settings, progress reset, offline operation and error checks passed.');
  } finally {
    await browser.close();
  }
}
main().catch(e => { console.error(e.stack.slice(0, 1400)); process.exitCode = 1; });
