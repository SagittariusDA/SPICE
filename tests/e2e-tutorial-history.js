// Build first. Only touches temporary browser profiles.
'use strict';
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const url = require('node:url').pathToFileURL(process.env.SPICE_DIST || require('node:path').resolve(__dirname, '../dist/SPICE-MVP.html')).href;
const elem = (p, id) => p.getByTestId(id);
const state = p => p.evaluate(() => SPICE.UI.debug.state());
const board = p => p.evaluate(() => SPICE.UI.debug.getCircuit());
const go = (p, id) => p.evaluate(id => SPICE.UI.debug.gotoLevel(id, { tutorial: true }), id);
const step = async (p, index, reason) => {
  const match = i => {
    const t = SPICE.UI.debug.state().tutorial;
    return i === null ? !t : t && t.index === i;
  };
  try { await p.waitForFunction(match, index, { timeout: 2000 }); }
  catch (e) {
    const s = await state(p);
    throw Error(s.level + ' ' + reason + ' expected step index ' + index + ', got ' + JSON.stringify(s.tutorial));
  }
  assert.equal((await state(p)).tutorial?.index ?? null, index, reason);
  assert.equal(await elem(p, 'tutorial').count(), index === null ? 0 : 1, reason);
};
const key = async (p, combo, i) => { await p.keyboard.press(combo); await step(p, i, combo); };
const press = async (p, button, i) => { await elem(p, button).click(); await step(p, i, button); };
const undoToast = async (p, i) => { await p.locator('.toast button').click(); await step(p, i, 'undo toast'); };

async function everyLesson(p) {
  const counts = await p.evaluate(async () => {
    const dbg = SPICE.UI.debug, get = id => document.querySelector('[data-testid="' + id + '"]');
    const frame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    const read = () => {
      const t = dbg.state().tutorial;
      return t && JSON.stringify([t.index, t.until, t.target]);
    };
    const counts = { lessons: 0, finished: 0 };
    for (const l of SPICE.LEVELS.filter(l => l.tutorial && l.tutorial.length)) {
      await dbg.gotoLevel(l.id, { tutorial: true });
      const check = (expected, where) => {
        const actual = read(), seen = !!dbg.state().save.seen['tut:' + l.id];
        if (actual !== expected || seen !== !expected) throw Error(l.id + ' ' + where + ' got ' + actual + ' seen=' + seen + ', expected ' + expected);
      };
      await frame();
      const start = read(), empty = JSON.stringify(dbg.getCircuit());
      if (!start || dbg.state().tutorial.index !== 0) throw Error(l.id + ' wrong first step ' + start);
      // Some introductions have no board edits, others end after just one step.
      get('tutorial-next').click();
      await frame();
      const before = read();
      if (before === start) throw Error(l.id + ' could not advance');
      if (!before) counts.finished++;
      get('clear').click();
      await frame();
      check(start, 'blank clear');
      document.querySelector('.toast button').click();
      await frame();
      check(before, 'restore blank');
      get('clear').click();
      await frame();
      check(start, 'second clear');
      dbg.setCircuit(l.mode === 'stage' ? SPICE.Stage.circuitOf(l.solution) : l.solution);
      await frame();
      const edited = read(), solved = JSON.stringify(dbg.getCircuit());
      get('clear').click();
      await frame();
      check(start, 'clear work');
      if (empty !== solved) {
        if (JSON.stringify(dbg.getCircuit()) === solved) throw Error(l.id + ' did not clear work');
        document.querySelector('.toast button').click();
        await frame();
        check(edited, 'restore work');
      }
      counts.lessons++;
    }
    return counts;
  });
  assert.ok(counts.lessons && counts.finished);
  console.log(counts.lessons + ' first-visit lessons: clear and undo on intros and edited boards, including ' + counts.finished + ' short guides.');
}

async function wiring(p) {
  const at = name => p.evaluate(name => {
    const r = SPICE.UI.debug.editor().getScreenRect('pin:' + name);
    return [r.x + r.w / 2, r.y + r.h / 2];
  }, name);
  await go(p, 'mos-2');
  await press(p, 'palette-NMOS', 1);
  const [a, g] = await Promise.all([at('IN:A.P'), at('M1.G')]);
  await p.mouse.move(...a);
  await p.mouse.down();
  await p.mouse.move(...g, { steps: 12 });
  await p.mouse.up();
  await step(p, 2, 'wired');
  const wired = await board(p);
  assert.equal(wired.wires.length, 1);
  await key(p, 'Control+z', 1);
  assert.equal((await board(p)).wires.length, 0);
  await key(p, 'Control+y', 2);
  assert.deepEqual(await board(p), wired);
  await p.evaluate(() => SPICE.UI.debug.editor().selectWire(SPICE.UI.debug.getCircuit().wires[0].id));
  await press(p, 'delete', 1);
  await undoToast(p, 2);
  await press(p, 'clear', 0);
  await undoToast(p, 2);
  assert.deepEqual(await board(p), wired);
  await press(p, 'clear', 0);
  await key(p, 'Control+z', 2);
  await key(p, 'Control+Shift+z', 0);
  await key(p, 'Control+z', 2);
  await press(p, 'tutorial-skip', null);
  await key(p, 'Control+z', null);
  await press(p, 'clear', null);
  await go(p, 'gate-1');
  await go(p, 'mos-2');
  await step(p, null, 'closed guide must stay closed');
  console.log('Wiring, keyboard undo/redo, delete/clear undo, explicit dismissal and re-entry OK');
}

async function intro(p) {
  await go(p, 'mos-1');
  await step(p, 0, 'first click');
  const xy = await p.evaluate(() => {
    const d = SPICE.UI.debug, r = d.targetRect(d.state().tutorial.target);
    return [r.x + r.w / 2, r.y + r.h / 2];
  });
  await p.touchscreen.tap(...xy);
  await step(p, 1, 'toggle input');
  await elem(p, 'tutorial-next').tap();
  await step(p, 2, 'explanation');
  assert.equal((await state(p)).inputs.A, 1);
  await elem(p, 'clear').tap();
  await step(p, 0, 'empty clear');
  assert.equal((await state(p)).inputs.A, 0);
  await p.locator('.toast button').tap();
  await step(p, 2, 'restore switch and explanation');
  assert.equal((await state(p)).inputs.A, 1);
  await go(p, 'gate-1');
  await elem(p, 'tutorial-next').tap();
  await step(p, 1, 'introduction');
  await elem(p, 'palette-NAND').tap();
  await step(p, 2, 'NAND placed');
  await elem(p, 'clear').tap();
  await step(p, 0, 'back to first explanation');
  await p.locator('.toast button').tap();
  await step(p, 2, 'restore placement');
  console.log('Phone: initial switch, intro, placement and toast undo OK');
}

async function shortGuide(p) {
  await go(p, 'gate-2s1');
  await press(p, 'palette-AND', null);
  assert.ok((await state(p)).save.seen['tut:gate-2s1']);
  await key(p, 'Control+z', 0);
  assert.ok(!(await state(p)).save.seen['tut:gate-2s1']);
  await key(p, 'Control+y', null);
  assert.ok((await state(p)).save.seen['tut:gate-2s1']);
  await p.evaluate(() => SPICE.UI.debug.editor().select({ kind: 'comp', id: 'X1' }));
  await press(p, 'delete', 0);
  await undoToast(p, null);
  await press(p, 'clear', 0);
  await key(p, 'Control+z', null);
  await go(p, 'gate-1');
  await go(p, 'gate-2s1');
  await press(p, 'clear', null);
  console.log('One-step guide reopens on undo in the same visit, stays closed on later visits');
}

async function stage(p) {
  await go(p, 'mod-1');
  await press(p, 'tutorial-next', 1);
  const start = await board(p);
  await p.evaluate(() => {
    const ed = SPICE.UI.debug.editor(), w = ed.api.get();
    w.pt.ad[0] = '4w'; ed.api.set(w);
  });
  await step(p, 2, 'work:ad0');
  const placed = await board(p);
  assert.notDeepEqual(placed, start);
  await press(p, 'undo', 1);
  assert.deepEqual(await board(p), start);
  await press(p, 'redo', 2);
  await press(p, 'clear', 0);
  assert.deepEqual(await board(p), start);
  await undoToast(p, 2);
  assert.deepEqual(await board(p), placed);
  await press(p, 'redo', 0);
  await press(p, 'undo', 2);
  console.log('Stage editor buttons, work checks, skipped step and clear undo OK');
}

async function program(p) {
  await go(p, 'cpu-2');
  await p.evaluate(() => {
    const c = structuredClone(SPICE.LEVELS.find(l => l.id === 'cpu-2').solution);
    delete c.data;
    SPICE.UI.debug.setCircuit(c);
  });
  // CPU-2 now teaches LINE and CLK separately. All four wires are already in this fixture.
  await step(p, 4, 'counter, address, line and clock');
  for (const bit of [0, 3, 10]) await press(p, 'rom-bit-' + bit, 4);
  const partial = await board(p);
  await press(p, 'rom-bit-11', 5);
  await key(p, 'Control+z', 4);
  assert.deepEqual(await board(p), partial);
  await key(p, 'Control+y', 5);
  await press(p, 'clear', 0);
  await key(p, 'Control+z', 5);
  console.log('Data-dependent ROM guide and editor history OK');
}

async function analog(p) {
  await p.evaluate(() => {
    const c = structuredClone(SPICE.LEVELS.find(l => l.id === 'can-1').solution);
    c.comps[0].value = 10000;
    localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, circuits: { 'can-1': c } }));
  });
  await p.reload();
  await go(p, 'can-1');
  await step(p, 8, 'restored resistor circuit');
  const start = await board(p);
  const xy = await p.evaluate(() => {
    const r = SPICE.UI.debug.editor().getScreenRect('comp:R1');
    return [r.x + r.w / 2, r.y + r.h / 2];
  });
  await p.mouse.click(...xy);
  await press(p, 'value-up', 9);
  await key(p, 'Control+z', 8);
  assert.deepEqual(await board(p), start);
  await p.mouse.click(...xy);
  const slider = await elem(p, 'value-slider').boundingBox(), y = slider.y + slider.height / 2;
  const beforeDrag = await board(p);
  await p.mouse.move(slider.x + slider.width * 0.35, y);
  await p.mouse.down();
  await p.mouse.move(slider.x + slider.width * 0.85, y, { steps: 12 });
  await p.mouse.up();
  const afterDrag = await board(p);
  assert.notDeepEqual(afterDrag, beforeDrag);
  await step(p, 9, 'dragged slider');
  await key(p, 'Control+z', 8);
  assert.deepEqual(await board(p), beforeDrag, 'one undo for the entire gesture');
  await key(p, 'Control+y', 9);
  assert.deepEqual(await board(p), afterDrag);
  await press(p, 'clear', 0);
  await undoToast(p, 9);
  console.log('Analog values, entire slider gestures and restoration of the scan step OK');
}

async function quickEdits(p) {
  // No fast flag. Both edits arrive before the automatic 450 ms step transition.
  await go(p, 'mos-2');
  await p.evaluate(() => {
    document.querySelector('[data-testid=palette-NMOS]').click();
    document.querySelector('[data-testid=clear]').click();
  });
  await p.waitForTimeout(550);
  await step(p, 0, 'stale advance callback');
  await key(p, 'Control+z', 1);
  await key(p, 'Control+z', 0);
  await key(p, 'Control+y', 1);
  await key(p, 'Control+y', 0);
  console.log('Real-time rapid clear, two undos and redos OK');
}

async function nativeHistory(p) {
  await go(p, 'mos-1');
  const switchXY = await p.evaluate(() => {
    const d = SPICE.UI.debug, r = d.targetRect(d.state().tutorial.target);
    return [r.x + r.w / 2, r.y + r.h / 2];
  });
  await p.mouse.click(...switchXY);
  await step(p, 1, 'first toggle');
  await key(p, 'Control+z', 0);
  assert.equal((await state(p)).inputs.A, 0);
  await key(p, 'Control+y', 1);
  assert.equal((await state(p)).inputs.A, 1);
  await press(p, 'clear', 0);
  await press(p, 'tutorial-skip', null);
  assert.equal(await p.locator('.toast button').count(), 0, 'no undo of a dismissed guide');
  await key(p, 'Control+z', null);
  assert.match(await p.locator('.toast').textContent(), /没有可以撤销/);
  await go(p, 'cpu-5');
  await press(p, 'tutorial-next', 1);
  const text = elem(p, 'netlist-input');
  const initial = await text.inputValue();
  await text.click();
  await p.keyboard.press('Control+a');
  await p.keyboard.insertText('MOV R2,#3');
  await step(p, 3, 'two steps in one line');
  await key(p, 'Control+z', 1);
  assert.equal(await text.inputValue(), initial);
  await key(p, 'Control+y', 3);
  assert.equal(await text.inputValue(), 'MOV R2,#3');
  await press(p, 'undo', 1);
  assert.equal(await text.inputValue(), initial);
  await press(p, 'redo', 3);
  console.log('First switch, native text undo/redo and stage buttons share the right guide step');
}

async function pendingText(p) {
  await go(p, 'cpu-5');
  await press(p, 'tutorial-next', 1);
  const before = await board(p);
  const editAndClick = button => p.evaluate(button => {
    const get = id => document.querySelector('[data-testid="' + id + '"]');
    const input = get('netlist-input');
    input.focus();
    input.value = 'MOV R2,#3';
    input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText' }));
    input.blur();
    get(button).click();
  }, button);
  await editAndClick('clear');
  await p.waitForTimeout(500);
  await step(p, 0, 'clear beats pending text');
  assert.deepEqual(await board(p), before);
  await undoToast(p, 3);
  assert.equal((await board(p)).work.rom.length, 1);
  await press(p, 'undo', 1);
  await editAndClick('undo');
  await p.waitForTimeout(500);
  await step(p, 1, 'undo beats pending text');
  assert.deepEqual(await board(p), before);
  await press(p, 'redo', 3);
  assert.equal((await board(p)).work.rom.length, 1);
  console.log('Immediate clear / undo cannot be overwritten by pending text');
}

(async function () {
  const browser = await chromium.launch({ headless: true });
  const errors = [];
  async function run(fn, options = {}) {
    const p = await browser.newPage(options.mobile
      ? { locale: 'zh-CN', viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
      : { locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
    p.on('pageerror', error => errors.push(error.message));
    p.setDefaultTimeout(4000);
    try {
      await p.goto(url + '?unlockall=1' + (options.slow ? '' : '&fast=1'));
      await fn(p);
    } catch (e) { errors.push(fn.name + ' ' + e.stack); }
    finally { await p.close(); }
  }
  try {
    await run(pendingText);
    await run(nativeHistory);
    await run(wiring);
    await run(intro, { mobile: true });
    await run(shortGuide);
    await run(stage);
    await run(program);
    await run(analog);
    await run(quickEdits, { slow: true });
    await run(everyLesson);
  } finally { await browser.close(); }
  if (errors.length) throw Error(errors.join('\n'));
  console.log('PASSED');
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
