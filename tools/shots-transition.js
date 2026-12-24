#!/usr/bin/env node
// Frames of the level transition (docs/NOTES-v11-transition.md): node build.js && node tools/shots-transition.js
// Writes shots/tr-<size>-<from>-<ms>.png for gate-1 → gate-2, mos-1 → mos-2 and mos-4 → mos-5.
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '..');
const URL0 = pathToFileURL(path.join(ROOT, 'dist', 'SPICE-MVP.html')).href + '?unlockall=1&nostory=1';
const SHOTS = path.join(ROOT, 'shots');
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ONLY = process.argv[2] || '';

(async () => {
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const sizes = [['desktop', { viewport: { width: 1440, height: 900 } }], ['phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }]];
  for (const [name, o] of sizes) {
    for (const from of ['gate-1', 'mos-1', 'mos-4']) {
      if (ONLY && ONLY !== from && ONLY !== name) continue;
      const ctx = await browser.newContext(Object.assign({ deviceScaleFactor: 1 }, o));
      const page = await ctx.newPage();
      page.on('pageerror', e => console.log('pageerror', e.message));
      page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log(m.type(), m.text()); });
      await page.goto(URL0);
      await page.evaluate(async id => {
        const D = SPICE.UI.debug; D.gotoLevel(id);
        D.setCircuit(SPICE.LEVELS.find(l => l.id === id).solution);
        await D.run();
      }, from);
      await page.waitForSelector('[data-testid="result-pass"]');
      await sleep(300);
      // slow the scene down 4× so that each screenshot is one clean frame
      await page.evaluate(() => { const r = window.requestAnimationFrame.bind(window); let t0 = 0; window.requestAnimationFrame = cb => r(t => { if (!t0) t0 = t; cb(t0 + (t - t0) / 4); }); const st = window.setTimeout.bind(window); window.setTimeout = (f, d, ...a) => st(f, (d || 0) * 4, ...a); });
      await page.evaluate(() => document.querySelector('[data-testid="next"]').click());
      const t0 = Date.now();
      for (const ms of [0, 200, 500, 700, 900, 1100]) {
        const wait = ms * 4 - (Date.now() - t0); if (wait > 0) await sleep(wait);
        await page.screenshot({ path: path.join(SHOTS, 'tr-' + name + '-' + from + '-' + String(ms).padStart(4, '0') + '.png') });
      }
      await sleep(1600);
      await page.screenshot({ path: path.join(SHOTS, 'tr-' + name + '-' + from + '-after.png') });
      console.log(name, from, 'overlay left:', await page.evaluate(() => !!document.querySelector('[data-testid="transition"]')));
      await ctx.close();
    }
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
