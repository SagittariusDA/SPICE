// Build first. Runs in an isolated browser profile, without changing a player's save.
'use strict';
const { chromium } = require('playwright');
const path = require('node:path'), fs = require('node:fs');
const assert = require('node:assert/strict');
const url = require('node:url').pathToFileURL(process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html')).href + '?fast=1&unlockall=1&nostory=1';
const shots = path.resolve(__dirname, '../shots');
const shot = async (p, name) => {
  if (!process.argv.includes('--shots')) return;
  await p.evaluate(() => Promise.all([...document.querySelectorAll('.hint-card li.new')].flatMap(item => item.getAnimations().map(a => a.finished.catch(() => {})))));
  fs.mkdirSync(shots, { recursive: true });
  await p.screenshot({ path: path.join(shots, 'dock-' + name + '.png') });
};
const state = p => p.evaluate(() => SPICE.UI.debug.state());
const enter = async (p, id) => {
  await p.evaluate(id => SPICE.UI.debug.gotoLevel(id), id);
  await p.waitForSelector('.canvas-wrap', { state: 'attached' });
  if (await p.isVisible('.tab-main')) await p.click('.tab-main');
  await p.waitForSelector('.canvas-wrap');
};
const frame = p => p.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const elem = (p, name) => p.getByTestId(name);
const bounds = async (p, sel) => {
  const r = await p.locator(sel).boundingBox();
  assert.ok(r && r.width && r.height, sel + ' should be visible');
  return r;
};
const noOverlap = (a, b) => a.y + a.height <= b.y + 0.6 || b.y + b.height <= a.y + 0.6 || a.x + a.width <= b.x + 0.6 || b.x + b.width <= a.x + 0.6;

async function answers(p) {
  const ids = await p.evaluate(() => SPICE.LEVELS.map(l => l.id));
  assert.ok(ids.length > 0);
  const totals = {}, total = { hints: 0, answers: 0 };
  for (const id of ids) {
    await enter(p, id);
    const result = await p.evaluate(id => {
      const ui = SPICE.UI.debug, l = SPICE.LEVELS.find(l => l.id === id);
      const get = key => document.querySelector('[data-testid="' + key + '"]');
      const before = JSON.stringify(ui.getCircuit());
      get('hint').click();
      const n = l.hints.length, beforeAnswers = ui.state().save.hintStats.total.answers;
      const side = !SPICE.MAIN_LEVELS.some(m => m.id === id);
      const onlyClues = () => !get('hint-answer') && !get('hint-copy') && !get('hint-card').querySelector('.hint-warn, li.answer');
      if (side && n !== 3) throw Error(id + ' must have just three clues');
      for (let i = 0; i < (side ? n : n - 1); i++) {
        if (side && (!onlyClues() || get('hint-next').textContent.includes('答案'))) throw Error(id + ' offered an answer');
        get('hint-next').click();
        if (get('hint-answer') || ui.state().hintsShown !== i + 1) throw Error(id + ' leaked or skipped a clue');
      }
      if (ui.state().save.hintStats.total.answers !== beforeAnswers) throw Error(id + ' counted a spoiler too early');
      let body;
      if (side) {
        if (!onlyClues() || get('hint-next') || !get('hint-card').querySelector('.hint-end')) throw Error(id + ' must end after clue three');
      } else {
        const button = get('hint-next').textContent;
        if (!button.includes('第 ' + n + ' 条') || !button.includes('正确答案') || !document.querySelector('.hint-warn')) throw Error(id + ' must warn before reveal');
        get('hint-next').click();
        body = get('hint-answer').querySelector('pre').textContent;
        const parsed = SPICE.parseNetlist(l, body);
        if (parsed.errors.length) throw Error(id + JSON.stringify(parsed.errors));
        const r = SPICE.runLevel(l, parsed.circuit);
        if (!r.passed || r.stars !== 3) throw Error(id + ' invalid main answer');
      }
      get('hint-tab-net').click();
      get('hint-tab-hint').click();
      get('hint-close').click();
      get('hint').click();
      return { tier: l.tier, count: n, side, same: JSON.stringify(ui.getCircuit()) === before,
        retained: side ? onlyClues() && !!get('hint-card').querySelector('.hint-end') : get('hint-answer').querySelector('pre').textContent === body,
        stats: JSON.parse(localStorage.getItem('spice.save.v1')).hintStats,
        next: !!get('hint-next'), width: get('hint-card').scrollWidth - get('hint-card').clientWidth };
    }, id);
    assert.ok(result.same && result.retained && !result.next, id + ' must retain the last entry without editing the board');
    assert.ok(result.width <= 1, id + ' overflowed the sidebar by ' + result.width);
    const tier = totals[result.tier] ||= { hints: 0, answers: 0 };
    for (const t of [tier, total]) { t.hints += result.count; if (!result.side) t.answers++; }
    assert.deepEqual(result.stats.tiers[result.tier], tier);
    assert.deepEqual(result.stats.total, total);
    if (['cpu-7', 'vhdl-4', 'fpga-1', 'mod-5', 'gate-1s2', 'cpu-2'].includes(id)) await shot(p, id);
  }
  await p.reload();
  await enter(p, 'gate-1s1');
  await elem(p, 'hint').click();
  await p.locator('.hint-end').waitFor();
  assert.equal(await elem(p, 'hint-answer').count(), 0);
  assert.equal(await elem(p, 'hint-copy').count(), 0);
  const saved = (await state(p)).save;
  assert.equal(total.answers, await p.evaluate(() => SPICE.MAIN_LEVELS.length));
  assert.deepEqual(saved.hintStats.total, total);
  assert.deepEqual(saved.hintStats.tiers.gate, totals.gate);
  await elem(p, 'back').click();
  await elem(p, 'level-select').waitFor();
  assert.equal(await p.locator('.hint-stats').count(), Object.keys(saved.hintStats.tiers).length + 1);
  for (const scope of ['total', ...Object.keys(saved.hintStats.tiers)]) {
    const pair = await elem(p, 'hint-stats-' + scope).locator('b').allTextContents();
    const counters = scope === 'total' ? saved.hintStats.total : saved.hintStats.tiers[scope];
    assert.deepEqual(pair, [String(counters.hints), String(counters.answers)]);
  }
  await p.evaluate(() => scrollTo(0, 0));
  await shot(p, 'totals');
  console.log(total.hints + ' hints. ' + (ids.length - total.answers) + ' side levels with clues only. ' + total.answers + ' main answers passed with three stars. No changes to work, no double-count on re-read. Tier, side, total and reload counts match.');
}

async function oldAnswers(p) {
  // Drop only the retired fourth side entry and its counters. Preserve the player's work.
  const work = await p.evaluate(() => SPICE.LEVELS.find(l => l.id === 'gate-1s2').solution);
  await p.evaluate(work => localStorage.setItem('spice.save.v1', JSON.stringify({
    version: 1, hints: { 'gate-1s2': 4, 'gate-1': 3, 'cpu-2': 3, 'gate-5': 6 },
    hintStats: { total: { hints: 16, answers: 2 } },
    done: { 'gate-1s2': { stars: 3 } }, circuits: { 'gate-1s2': work }
  })), work);
  await p.reload();
  const migrated = await p.evaluate(() => JSON.parse(localStorage.getItem('spice.save.v1')));
  assert.deepEqual((await state(p)).save.hintStats.total, { hints: 15, answers: 1 });
  assert.deepEqual(migrated.hintStats.tiers.gate, { hints: 12, answers: 1 });
  assert.equal(migrated.hints['gate-1s2'], 3);
  assert.equal(migrated.done['gate-1s2'].stars, 3);
  assert.deepEqual(migrated.circuits['gate-1s2'], work);
  await enter(p, 'gate-1s2');
  await elem(p, 'hint').click();
  await p.locator('.hint-end').waitFor();
  assert.equal(await p.locator('[data-testid=hint-next], [data-testid=hint-answer], [data-testid=hint-copy], .hint-warn').count(), 0);
  await enter(p, 'gate-5');
  await elem(p, 'hint').click();
  await elem(p, 'hint-answer').waitFor();
  for (const id of ['gate-1', 'cpu-2']) {
    await p.reload();
    await enter(p, id);
    await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
      configurable: true, value: { writeText: async text => { window.copied = text; } }
    }));
    await elem(p, 'hint').click();
    assert.equal(await elem(p, 'hint-answer').count(), 0);
    assert.equal(await elem(p, 'hint-next').textContent(), '第 4 条 · 查看正确答案');
    await elem(p, 'hint-next').click();
    await elem(p, 'hint-copy').click();
    const body = await p.evaluate(() => window.copied);
    assert.equal(body, await elem(p, 'hint-answer').locator('pre').textContent());
    await elem(p, 'hint-tab-net').click();
    await elem(p, 'netlist-input').fill(body);
    await elem(p, 'run').click();
    await p.waitForFunction(() => SPICE.UI.debug.state().result);
    assert.equal((await state(p)).lastResult.stars, 3, id);
  }
  await p.reload();
  assert.deepEqual((await state(p)).save.hintStats.total, { hints: 17, answers: 3 });
  console.log('Retired side answers, preserved saves, main fourth / sixth answers and pasting main references OK');
}

async function savedProgress(p) {
  // Use an isolated browser page and capture text in memory, never in the system clipboard.
  await p.evaluate(() => {
    const save = { version: 1, done: {}, seen: {}, circuits: {}, settings: { sound: false },
      hints: { 'cpu-7': 3, 'gate-1s1': 2, 'not-a-level': 6, 'seq-4': '6' } };
    for (const l of SPICE.LEVELS) {
      const [a, b] = SPICE.Stars.keys(l), par = SPICE.Stars.parOf(l);
      save.done[l.id] = { stars: 1, metrics: { [a]: par[a] + 1, [b]: par[b] } };
    }
    save.done['mos-1'] = { stars: 3, metrics: {} };
    save.done['gate-1'] = { stars: 1, metrics: { delay: 0 } };
    save.done['gate-2'] = { stars: 1, metrics: { delay: 1000, cost: 1000 } };
    save.done['add-2'] = { stars: 1, metrics: { cost: 900, delay: -1 } };
    localStorage.setItem('spice.save.v1', JSON.stringify(save));
  });
  await p.reload();
  const old = (await state(p)).save;
  assert.deepEqual(old.hintStats.total, { hints: 5, answers: 0 });
  assert.deepEqual(old.hintStats.tiers.cpu, { hints: 3, answers: 0 });
  assert.equal(old.settings.sound, false);
  for (const [id, record] of Object.entries(old.done)) {
    const expected = id === 'mos-1' ? 3 : ['gate-1', 'gate-2', 'add-2'].includes(id) ? 1 : 2;
    assert.equal(record.stars, expected, 'restore only provable missed stars in ' + id);
  }
  await p.reload();
  assert.deepEqual((await state(p)).save, old);
  await enter(p, 'cpu-7');
  await p.evaluate(() => Object.defineProperty(navigator, 'clipboard', {
    configurable: true, value: { writeText: async text => { window.copied = text; } }
  }));
  await elem(p, 'hint').click();
  for (let i = 3; i < 6; i++) await elem(p, 'hint-next').click();
  const body = await elem(p, 'hint-answer').locator('pre').textContent();
  const before = await elem(p, 'netlist-input').inputValue();
  for (let i = 0; i < 2; i++) await elem(p, 'hint-copy').click();
  assert.equal(await p.evaluate(() => window.copied), body);
  assert.equal(await elem(p, 'netlist-input').inputValue(), before);
  const counts = { hints: 8, answers: 1 };
  assert.deepEqual((await state(p)).save.hintStats.total, counts);
  await elem(p, 'hint-tab-net').click();
  await elem(p, 'netlist-input').fill(body);
  await elem(p, 'run').click();
  await p.waitForFunction(() => SPICE.UI.debug.state().result);
  assert.equal((await state(p)).lastResult.stars, 3);
  await p.reload();
  assert.deepEqual((await state(p)).save.hintStats.total, counts);
  await elem(p, 'title-settings').click();
  await elem(p, 'reset-progress').click();
  await elem(p, 'reset-confirm').click();
  assert.deepEqual((await state(p)).save.hintStats.total, { hints: 0, answers: 0 });
  await p.locator('.toast button').click();
  await p.reload();
  const restored = (await state(p)).save;
  assert.deepEqual(restored.hintStats.total, counts);
  assert.deepEqual(restored.hintStats.tiers.cpu, { hints: 6, answers: 1 });
  assert.equal(restored.done['cpu-7'].stars, 3);
  console.log('Old saves, score repair, copying into the editor, full test run, clearing and undoing progress OK');
}

async function drag(p, start, end, touch) {
  const points = Array.from({ length: 9 }, (_, i) => ({ x: start.x + (end.x - start.x) * i / 8, y: start.y + (end.y - start.y) * i / 8 }));
  if (touch) {
    const cdp = await p.context().newCDPSession(p);
    for (const [i, pt] of points.entries()) await cdp.send('Input.dispatchTouchEvent', { type: i ? 'touchMove' : 'touchStart', touchPoints: [pt] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await cdp.detach();
  } else {
    await p.mouse.move(start.x, start.y); await p.mouse.down();
    await p.mouse.move(end.x, end.y, { steps: 8 }); await p.mouse.up();
  }
  await frame(p);
}
async function layout(p, w, h, touch) {
  const key = w + 'x' + h, tap = id => touch ? elem(p, id).tap() : elem(p, id).click();
  await enter(p, 'gate-5');
  const compact = await p.isVisible('.lv-tabs'), phone = await p.isVisible('.tab-main');
  const row = compact ? '.lv-tabs' : '.p-net .hint-tabs';
  for (const tab of ['net', 'hint']) {
    assert.ok(await p.isVisible(row + ' [data-testid=hint-tab-' + tab + ']'), key + ' permanent ' + tab + ' button');
  }
  const target = await elem(p, 'hint-tab-hint').boundingBox();
  await tap('hint-tab-net');
  const draft = 'Xunfinished A ?';
  await elem(p, 'netlist-input').fill(draft);
  if (phone) await p.click('.tab-main');
  await tap('hint');
  assert.ok(await p.isVisible('.p-net .hint-card') && !await elem(p, 'netlist-input').isVisible(), key);
  assert.equal((await state(p)).hintsShown, 0);
  assert.deepEqual(await elem(p, 'hint-tab-hint').boundingBox(), target, key + ' tab targets stay in place');
  assert.equal(await p.locator('.hint-stats').count(), 0, key + ' no cumulative stats inside a level');
  const anchor = await bounds(p, '.hint-card');
  const grip = await bounds(p, '.hint-card .hh');
  await drag(p, { x: grip.x + 75, y: grip.y + 20 }, { x: 18, y: h * .72 }, touch);
  assert.deepEqual(await bounds(p, '.hint-card'), anchor, key + ' a drag cannot move the fixed hint page');
  assert.equal(await p.locator('.canvas-wrap .hint-card, .hint-offer, .hint-detach, .hint-pin, .hint-ghost').count(), 0);
  if (!phone) assert.ok(noOverlap(anchor, await bounds(p, '.canvas-wrap')), key + ' leaves board clear');
  await tap('hint-next');
  await tap('hint-tab-net');
  assert.equal(await elem(p, 'netlist-input').inputValue(), draft);
  await tap('hint-tab-hint');
  assert.equal((await state(p)).hintsShown, 1);
  if (!compact) {
    await elem(p, 'hint-tab-hint').press('ArrowLeft');
    assert.ok(await elem(p, 'netlist-input').isVisible());
    await elem(p, 'hint-tab-net').press('ArrowRight');
    assert.ok(await elem(p, 'hint-card').isVisible());
  }
  await tap('hint-next');
  assert.equal((await state(p)).hintsShown, 2);
  await shot(p, 'fixed-' + key);
  for (let i = 2; i < 5; i++) await tap('hint-next');
  assert.ok(await p.isVisible('.hint-warn'));
  assert.equal(await elem(p, 'hint-answer').count(), 0);
  await tap('hint-next');
  assert.ok(await elem(p, 'hint-answer').isVisible());
  assert.equal(await p.locator('.hint-stats').count(), 0, key + ' no cumulative stats below answers');
  await shot(p, 'answer-' + key);
  await tap('hint-close');
  assert.ok(await elem(p, 'hint').isVisible());
  await tap('hint');
  assert.ok(await p.isVisible('.p-net .hint-card') && (await state(p)).hintsShown === 6);
  assert.deepEqual((await state(p)).save.hintStats.total, { hints: 6, answers: 1 });
  await tap('hint-tab-net');
  assert.equal(await elem(p, 'netlist-input').inputValue(), draft);
  await tap('hint-tab-hint');
  await tap('hint-close');
  console.log(key + ' fixed sidebar, keyboard, no dragging, draft and hint progress preserved');
}

async function deletions(p, w, h, touch) {
  const key = w + 'x' + h;
  await enter(p, 'gate-1');
  await p.evaluate(() => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-1').solution));
  await frame(p);
  const original = await p.evaluate(() => SPICE.UI.debug.getCircuit());
  const geometry = () => p.evaluate(() => {
    const rect = el => el.getBoundingClientRect().toJSON();
    const ed = SPICE.UI.debug.editor();
    return { canvas: rect(ed.canvas), board: ed.getScreenRect('board'),
      tools: [...document.querySelectorAll('.toolbar button')].filter(b => !b.closest('.toast')).map(rect) };
  });
  for (const kind of ['component', 'wire']) {
    if (kind === 'component') {
      const at = await p.evaluate(() => SPICE.UI.debug.editor().getScreenRect('comp:X1'));
      await p[touch ? 'touchscreen' : 'mouse'][touch ? 'tap' : 'click'](at.x + at.w / 2, at.y + at.h / 2);
    } else {
      assert.ok(await p.evaluate(() => SPICE.UI.debug.editor().selectWire(SPICE.UI.debug.getCircuit().wires[0].id)));
    }
    if (kind === 'wire' && w === 1024) {
      const { canvas, board } = await geometry();
      await p.mouse.move(canvas.x + canvas.width * .45, canvas.y + canvas.height * .54);
      await p.mouse.wheel(0, -160);
      await p.waitForFunction(old => SPICE.UI.debug.editor().getScreenRect('board').w > old, board.w);
    }
    const before = await geometry();
    await elem(p, 'delete')[touch ? 'tap' : 'click']();
    await frame(p);
    assert.deepEqual(await geometry(), before, key + ' ' + kind + ' delete must not move or scale the board');
    const toast = await bounds(p, '.toast-delete'), board = await bounds(p, '[data-testid=canvas]'), tool = await bounds(p, '.toolbar');
    assert.ok(noOverlap(toast, board) && toast.x >= tool.x && toast.y >= tool.y &&
      toast.x + toast.width <= tool.x + tool.width && toast.y + toast.height <= tool.y + tool.height,
      key + ' undo should float inside the toolbar ' + JSON.stringify({ toast, board, tool }));
    for (const id of ['delete', 'run']) {
      assert.ok(noOverlap(toast, await bounds(p, '[data-testid=' + id + ']')), key + ' unobstructed ' + id);
    }
    if (w === 390 || w === 1024) {
      assert.ok(before.tools.some(b => !noOverlap(toast, b) &&
        (b.left < toast.x || b.right > toast.x + toast.width)), key + ' toolbar stays partly visible behind undo');
    }
    const undo = await bounds(p, '.toast-delete button');
    assert.ok(undo.height >= 40 && undo.width >= 40);
    assert.ok((await p.locator('.toast-delete').textContent()).includes('已删除'));
    if (kind === 'component') await shot(p, 'delete-' + key);
    await p.locator('.toast-delete button')[touch ? 'tap' : 'click']();
    await frame(p);
    assert.deepEqual(await geometry(), before, key + ' ' + kind + ' undo must not move or scale the board');
    const after = await p.evaluate(() => SPICE.UI.debug.getCircuit());
    assert.equal(after.comps.length, original.comps.length);
    assert.equal(after.wires.length, original.wires.length);
    assert.equal(await p.locator('.toast-delete').count(), 0);
  }
  if (w === 390) {
    const before = await geometry();
    await p.evaluate(() => SPICE.UI.debug.editor().selectWire(SPICE.UI.debug.getCircuit().wires[0].id));
    await elem(p, 'delete').tap();
    await p.locator('.toast-delete').waitFor();
    await p.locator('.toast-delete').waitFor({ state: 'detached', timeout: 6500 });
    await frame(p);
    assert.deepEqual(await geometry(), before, key + ' expiry must not move or scale the board');
  }
  console.log(key + ' deletion overlays the toolbar, canvas and zoom unchanged, undo OK');
}

(async function () {
  const b = await chromium.launch({ headless: true });
  const failures = [];
  try {
    const sizes = [[1440, 900], [1024, 720], [390, 844], [667, 375], [320, 568], [568, 320]];
    if (!process.argv.includes('--layout') && !process.argv.includes('--deletions')) sizes.unshift([1366, 768]);
    for (const [w, h] of sizes) {
      const touch = w < 820;
      const p = await b.newPage({ locale: 'zh-CN', viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch });
      p.setDefaultTimeout(3500);
      p.on('pageerror', e => failures.push(w + ': ' + e.message));
      await p.goto(url);
      try {
        if (w === 1366) { await answers(p); await oldAnswers(p); await savedProgress(p); }
        else {
          try { if (!process.argv.includes('--deletions')) await layout(p, w, h, touch); } catch (e) { await shot(p, 'layout-failed-' + w); failures.push(w + ': ' + e.stack); }
          await deletions(p, w, h, touch);
        }
      } catch (e) { await shot(p, 'failed-' + w); failures.push(w + ': ' + e.stack); }
      await p.close();
    }
  } finally { await b.close(); }
  if (failures.length) throw Error(failures.join('\n'));
  console.log('PASSED');
})().catch(e => { console.error(e.stack); process.exitCode = 1; });
