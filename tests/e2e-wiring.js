// Run after node build.js. Uses real browser pointer events in both input modes.
'use strict';
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const file = process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html');
const url = pathToFileURL(file).href + '?fast=1&unlockall=1&nostory=1';

async function check(browser, width, height, touch) {
  const page = await browser.newPage({ viewport: { width, height }, isMobile: touch, hasTouch: touch,
    reducedMotion: 'reduce', deviceScaleFactor: touch ? 2 : 1 });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) errors.push(r.url().slice(0,100)); });
  const cdp = touch && await page.context().newCDPSession(page);
  const send = (type, p) => cdp.send('Input.dispatchTouchEvent', { type,
    touchPoints: p ? [{ x: Math.round(p.x), y: Math.round(p.y), id: 0 }] : [] });
  const tap = p => touch ? page.touchscreen.tap(p.x, p.y) : page.mouse.click(p.x, p.y);
  async function drag(a, b, hold) {
    if (touch) await send('touchStart', a);
    else { await page.mouse.move(a.x, a.y); await page.mouse.down(); }
    for (let i = 1; i <= 5; i++) {
      const x = a.x + (b.x-a.x)*i/5, y = a.y + (b.y-a.y)*i/5;
      if (touch) await send('touchMove', { x, y });
      else await page.mouse.move(x, y);
    }
    if (hold) await hold();
    if (touch) await send('touchEnd');
    else await page.mouse.up();
  }
  const position = (x, y) => page.evaluate(([x,y]) => SPICE.UI.debug.editor().worldToClient(x,y), [x,y]);
  const circuit = () => page.evaluate(() => SPICE.UI.debug.getCircuit());
  const selection = () => page.evaluate(() => SPICE.UI.debug.editor().getSelection());
  const open = async (id, c) => {
    await page.evaluate(id => SPICE.UI.debug.gotoLevel(id), id);
    await page.waitForSelector('[data-testid=level-screen]');
    await page.evaluate(c => {
      const d = SPICE.UI.debug;
      d.setCircuit(c);
      d.editor().fit();
    }, c);
    await page.waitForFunction(() => SPICE.UI.debug.editor().canvas.clientWidth > 0);
  };
  try {
    await page.goto(url);
    await page.waitForSelector('[data-testid=title-screen]');
    await open('gate-1', { comps: [{ id: 'X1', type: 'NAND', x: 500, y: 300 }], wires: [] });
    const a = await position(440,280), b = await position(440,320);
    // Drag away and return to the start while the adjacent pin is still in snap range.
    await drag(a, { x: a.x - 36, y: a.y }, async () => {
      if (touch) await send('touchMove', a);
      else await page.mouse.move(a.x, a.y);
    });
    assert.equal((await circuit()).wires.length, 0);
    let preview;
    await drag(a,b,async () => {
      await page.waitForFunction(() => SPICE.UI.debug.editor().wireDrag?.target?.pin === 'B');
      preview = await page.evaluate(() => {
        const ed = SPICE.UI.debug.editor(), { from, target } = ed.wireDrag;
        return ed._routes().withWire(from, target).get(from, target).points;
      });
      assert.equal((await circuit()).wires.length, 0);
    });
    assert.equal((await circuit()).wires.length, 1);
    const loop = await page.evaluate(() => {
      const ed = SPICE.UI.debug.editor(), w = ed.wires[0], path = ed._curveFor(w.a, w.b);
      return { points: path.points, centre: ed.worldToClient(...path.at(path.len / 2)) };
    });
    assert.deepEqual(loop.points, preview);
    assert.ok(loop.centre.x < a.x - 10);
    await tap(loop.centre);
    assert.equal((await selection())?.kind, 'wire');
    const del = page.locator('[data-testid=delete]');
    if (touch) await del.tap(); else await del.click();
    assert.equal((await circuit()).wires.length, 0);
    await tap(a); await tap(b);
    assert.equal((await circuit()).wires.length, 1, 'two taps still join pins of one part');

    await open('mos-4', { comps: [
      { id: 'M1', type: 'NMOS', x: 300, y: 160 },
      { id: 'R1', type: 'R', x: 500, y: 160 },
      { id: 'R2', type: 'R', x: 500, y: 440 },
    ], wires: [
      { id: 'h', a: { comp: 'IN:A', pin: 'P' }, b: { comp: 'OUT:Y', pin: 'P' } },
      { id: 'v', a: { comp: 'R1', pin: '2' }, b: { comp: 'R2', pin: '1' } },
    ] });
    const getBridge = () => page.evaluate(() => {
      const ed = SPICE.UI.debug.editor(), w = ed.wires[0], path = ed._curveFor(w.a,w.b);
      const j = path.jumps[0];
      return { centre: ed.worldToClient(j.x,j.y), crest: ed.worldToClient(...path.at((j.from+j.to)/2)),
        points: path.points, jumps: path.jumps.length };
    });
    const bridge = await getBridge();
    assert.equal(bridge.jumps, 1);
    await tap(bridge.crest);
    assert.deepEqual(await selection(), { kind:'wire', id:'h' });
    await page.evaluate(() => SPICE.UI.debug.editor()._setSelection(null));
    await tap(bridge.centre);
    assert.deepEqual(await selection(), { kind:'wire', id:'v' });
    await page.evaluate(() => SPICE.UI.debug.editor()._setSelection(null));
    const old = await circuit();
    await drag(await position(300,160), await position(300,300));
    const moved = await circuit();
    assert.equal(moved.comps.find(c => c.id === 'M1').y, 300);
    assert.deepEqual(moved.wires, old.wires);
    const rerouted = await getBridge();
    assert.notDeepEqual(rerouted.points, bridge.points);
    await page.evaluate(() => SPICE.UI.debug.editor().zoomBy(1.4));
    const zoomed = await getBridge();
    assert.deepEqual(zoomed.points, rerouted.points);
    await tap(zoomed.crest);
    assert.equal((await selection())?.id, 'h');
    assert.deepEqual(errors, []);
    console.log(width + 'x' + height, touch ? 'touch' : 'mouse', 'snap, loop, delete, taps, bridge, obstacle move and zoom passed');
  } finally { await page.close(); }
}

(async () => {
  const browser = await chromium.launch();
  try {
    await check(browser,390,844,true);
    await check(browser,320,568,true);
    await check(browser,1440,900,false);
  } finally { await browser.close(); }
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
