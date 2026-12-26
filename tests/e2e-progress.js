// SPICE — edits, errors, resume, reset and comparison. Run after node build.js.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(process.env.SPICE_DIST || path.resolve(__dirname, '../dist/SPICE-MVP.html')).href;
const get = (p, name) => p.getByTestId(name);
const state = p => p.evaluate(() => SPICE.UI.debug.state());
const board = p => p.evaluate(() => SPICE.UI.debug.getCircuit());
const enter = (p, id) => p.evaluate(id => SPICE.UI.debug.gotoLevel(id), id);
const errors = [];
async function open(browser, width, height, unlock = true) {
  const phone = width < 800;
  const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone });
  page.setDefaultTimeout(8000);
  page.on('pageerror', e => errors.push(e.message));
  await page.goto(url + '?fast=1&nostory=1&lang=zh-CN' + (unlock ? '&unlockall=1' : ''));
  return page;
}
const text = (p, name) => get(p, name).innerText();
async function press(p, name) {
  if (p.viewportSize().width < 800) await get(p, name).tap();
  else await get(p, name).click();
}
const input = (p, value) => p.evaluate(value => {
  const ta = document.querySelector('[data-testid=netlist-input]');
  ta.value = value;
  ta.dispatchEvent(new Event('input', { bubbles: true }));
}, value);

const cpuLong = 'MOV R1,#5\nback: OUT #5\nOUT #5\nOUT #5\nOUT #5\nSUB R1,#1\nJZ end\nJMP back\nend: OUT #9';
const cpuShort = 'MOV R3,#10\nback: OUT #5\nOUT #5\nSUB R3,#1\nJZ end\nJMP back\nend: OUT #9';
const high = 'R1 BAT OUT 2k\nR2 OUT 0 1k', low = 'R1 BAT OUT 20k\nR2 OUT 0 10k';
async function edits(p) {
  for (const [id, value, match] of [['can-1', low, /20k/], ['cpu-5', cpuLong, /MOV R1,#5/], ['mos-1', 'V1 A Y DC 0', /A Y DC 0/]]) {
    await enter(p, id);
    if (p.viewportSize().width < 800) await p.tap('.tab-net');
    await get(p, 'netlist-input').fill(value);
    await press(p, 'back');
    await enter(p, id);
    assert.match(await get(p, 'netlist-input').inputValue(), match, id + ' quick return');
  }
  await enter(p, 'can-1');
  // Synchronous input + pagehide in one turn, independent of machine speed.
  await input(p, high);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await p.reload();
  await enter(p, 'can-1');
  assert.match(await get(p, 'netlist-input').inputValue(), /OUT 2k/);
  const valid = await board(p);
  const unfinished = high + '\nR3 OUT';
  await input(p, unfinished);
  await p.reload();
  await enter(p, 'can-1');
  assert.equal(await get(p, 'netlist-input').inputValue(), unfinished);
  assert.equal((await state(p)).netlistDirty, true);
  assert.deepEqual(await board(p), valid);
  // An invalid draft cannot run the separate, working circuit.
  if (p.viewportSize().width < 800) await p.tap('.tab-main');
  await press(p, 'run');
  await get(p, 'fail-message').waitFor();
  if (await p.locator('.fail-msg.compact').isVisible()) await press(p, 'fail-toggle');
  await p.locator('.fail-msg .act').click();
  await enter(p, 'can-1');
  assert.equal((await state(p)).netlistDirty, false);
  assert.deepEqual(await board(p), valid);
  await input(p, unfinished);
  await enter(p, 'can-1');
  await input(p, low);
  await enter(p, 'can-1');
  assert.match(await get(p, 'netlist-input').inputValue(), /20k/);
  assert.equal((await state(p)).save.drafts['can-1'], undefined);
}
async function pass(p, value, stars) {
  if (p.viewportSize().width < 800) await p.tap('.tab-net');
  await get(p, 'netlist-input').fill(value);
  if (p.viewportSize().width < 800) await p.tap('.tab-main');
  await press(p, 'run');
  await get(p, 'result-pass').waitFor();
  assert.equal((await state(p)).lastResult.stars, stars);
}
async function compare(p) {
  const delta = k => p.locator('[data-metric="' + k + '"] .compare-delta').innerText();
  const values = async k => (await p.locator('[data-metric="' + k + '"] .compare-values').innerText()).replace(/\s+/g, ' ');
  await enter(p, 'cpu-5');
  await pass(p, cpuLong, 2);
  assert.equal(await get(p, 'result-comparison').count(), 0);
  await press(p, 'retry');
  await pass(p, cpuShort, 3);
  assert.equal(await values('size'), '9 → 7');
  assert.equal(await delta('size'), '−2');
  assert.equal(await delta('speed'), '+15');
  await press(p, 'retry');
  await pass(p, cpuLong, 2);
  assert.equal(await delta('size'), '+2');
  await p.reload();
  await enter(p, 'cpu-5');
  assert.equal((await state(p)).save.done['cpu-5'].stars, 3);
  await input(p, 'OUT #9');
  await press(p, 'run');
  await get(p, 'fail-close').waitFor();
  await press(p, 'fail-close');
  await pass(p, cpuShort, 3);
  assert.equal(await values('speed'), '36 → 51', 'use last win, not the best or a failed run');
  await press(p, 'retry');
  await pass(p, cpuShort, 3);
  assert.equal(await delta('size'), '持平');
  await enter(p, 'can-1');
  await pass(p, high, 2);
  assert.equal(await get(p, 'result-comparison').count(), 0);
  await press(p, 'retry');
  await pass(p, low, 3);
  assert.equal(await values('power'), '9.25 mW → 0.925 mW');
  assert.equal((await delta('power')).replace(/\s+/g, ' '), '−8.325 mW');
  assert.equal(await delta('parts'), '持平');
  assert.ok(await p.locator('.res-card').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
}
// Each level can choose its own score columns. A repeat of the same solution
// must report every numeric column as unchanged, including on the smallest phone.
async function compareEveryLevel(p) {
  const report = await p.evaluate(async () => {
    const ui = SPICE.UI.debug, issues = [];
    let count = 0;
    for (const l of SPICE.LEVELS) {
      await ui.gotoLevel(l.id);
      ui.setCircuit(SPICE.Stage.is(l) ? SPICE.Stage.circuitOf(l.solution) : l.solution);
      const first = await ui.run();
      if (!first?.passed || !document.querySelector('.res-card') || document.querySelector('.res-compare')) {
        issues.push(l.id + ' first win');
        continue;
      }
      const keys = [...document.querySelectorAll('.res-tbl [data-row]')].map(el => el.dataset.row)
        .filter(k => Number.isFinite(first.metrics[k]));
      ui.closeOverlays();
      const second = await ui.run();
      await new Promise(resolve => requestAnimationFrame(resolve));
      const box = document.querySelector('.res-compare');
      const rows = [...document.querySelectorAll('.compare-row')];
      if (!second?.passed || !box || !keys.length || keys.join() !== rows.map(el => el.dataset.metric).join() ||
          rows.some(el => !el.querySelector('.compare-delta.same') || el.scrollWidth > el.clientWidth + 1) ||
          box.scrollWidth > box.clientWidth + 1) issues.push(l.id + ' repeated win');
      count += rows.length;
    }
    return { issues, count, levels: SPICE.LEVELS.length };
  });
  assert.deepEqual(report.issues, []);
  console.log(report.levels, 'levels,', report.count, 'comparison rows on a narrow phone passed');
}

async function safeFailure(p) {
  const phone = p.viewportSize().width < 800;
  const ids = phone ? ['cpu-5', 'fpga-3', 'mod-5'] : ['mod-5'];
  for (const id of ids) {
    await enter(p, id);
    if (id === 'cpu-5') {
      const edit = p.getByText('改程序', { exact: true });
      if (await edit.isVisible()) await edit.click();
    }
    await press(p, 'run');
    const f = get(p, 'fail-message');
    await f.waitFor();
    await f.evaluate(e => e.getAnimations().forEach(a => a.finish()));
    const before = await board(p);
    const pt = await f.locator('.d').evaluate(e => {
      const r = e.getBoundingClientRect();
      const x = r.x + Math.min(70, r.width / 2), y = r.y + Math.min(10, r.height / 2);
      return { x, y, inside: e.closest('.fail-msg').contains(document.elementFromPoint(x, y)) };
    });
    assert(pt.inside, id + ' message must receive the press');
    if (phone) await p.touchscreen.tap(pt.x, pt.y);
    else await p.mouse.click(pt.x, pt.y);
    assert.deepEqual(await board(p), before, 'message text edited ' + id);
    assert(await f.evaluate(e => e.classList.contains('compact') || e.classList.contains('scrolls')));
    await press(p, 'fail-close');
    assert.deepEqual(await board(p), before);
  }
}
async function longError(p) {
  await enter(p, 'gate-3');
  await p.tap('.tab-net');
  const bad = 'X1 A B Y ' + 'N'.repeat(560);
  await get(p, 'netlist-input').fill(bad);
  await p.tap('.tab-main');
  await press(p, 'run');
  const f = get(p, 'fail-message');
  await f.waitFor();
  assert(await f.evaluate(el => el.classList.contains('scrolls') && el.clientWidth >= el.scrollWidth));
  await f.locator('.t').tap();
  await f.evaluate(el => { el.scrollTop = el.scrollHeight; });
  assert(await f.evaluate(el => el.scrollTop > 0 && !el.classList.contains('compact')));
  assert(await get(p, 'fail-close').evaluate(b => {
    const r = b.getBoundingClientRect();
    return b.contains(document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2));
  }));
  await press(p, 'fail-close');
  assert.equal((await state(p)).save.drafts['gate-3'], bad);
}
async function resumeAndReset(p) {
  await press(p, 'title-settings');
  assert.equal(await get(p, 'reset-progress').count(), 0);
  await press(p, 'settings-close');
  await enter(p, 'mos-1');
  await pass(p, 'V1 A Y DC 0', 3);
  await press(p, 'practice');
  await p.waitForFunction(() => SPICE.UI.debug.state().level === 'mos-1s1');
  for (const pin of ['pin:IN:A.P', 'pin:OUT:L1.P']) {
    const pt = await p.evaluate(pin => {
      const r = SPICE.UI.debug.editor().getScreenRect(pin);
      return [r.x + r.w / 2, r.y + r.h / 2];
    }, pin);
    await p.touchscreen.tap(...pt);
  }
  assert.equal((await board(p)).wires.length, 1);
  await p.reload();
  assert.match(await text(p, 'start'), /最后一级台阶/);
  await press(p, 'open-levels');
  assert.match(await text(p, 'level-mos-1s1'), /上次玩到/);
  await p.reload();
  await press(p, 'start');
  assert.equal((await state(p)).level, 'mos-1s1');
  assert.equal((await board(p)).wires.length, 1);
  await p.reload();
  await press(p, 'continue-main');
  assert.equal((await state(p)).level, 'mos-2');
  await p.reload();
  assert.equal(await get(p, 'continue-main').count(), 0);
  await press(p, 'open-levels');
  assert.match(await text(p, 'level-mos-1s1'), /草稿/);
  await press(p, 'level-mos-1s1');
  await p.reload();

  const before = (await state(p)).save;
  await press(p, 'title-settings');
  await press(p, 'reset-progress');
  assert(await get(p, 'reset-cancel').evaluate(b => document.activeElement === b));
  await p.keyboard.press('Enter');
  assert.deepEqual((await state(p)).save, before);
  await press(p, 'reset-progress');
  await p.keyboard.press('Escape');
  assert.deepEqual((await state(p)).save, before);
  await press(p, 'reset-progress');
  await press(p, 'reset-confirm');
  const cleared = (await state(p)).save;
  for (const k of ['circuits', 'done', 'hints', 'drafts', 'seen']) assert.deepEqual(cleared[k], {});
  assert.equal(cleared.resumeSide, null);
  assert.deepEqual(cleared.settings, before.settings);
  await press(p, 'start');
  await press(p, 'reset-undo');
  assert.deepEqual((await state(p)).save, before);
  await press(p, 'start');
  assert.equal((await state(p)).level, 'mos-1s1');
  assert.equal((await board(p)).wires.length, 1);
  await pass(p, 'V1 A L1 DC 0\nV2 A L2 DC 0', 3);
  await p.reload();
  await press(p, 'start');
  assert.equal((await state(p)).level, 'mos-2', 'a completed practice no longer overrides Continue');
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const [w, h] of [[1366, 650], [375, 553]]) {
      const p = await open(browser, w, h);
      await safeFailure(p);
      if (w < 800) await longError(p);
      await edits(p);
      await compare(p);
      console.log(w, 'edits, drafts, scores and failure messages passed');
      await p.close();
    }
    const narrow = await open(browser, 320, 568);
    await compareEveryLevel(narrow);
    await narrow.close();
    const p = await open(browser, 390, 844, false);
    await resumeAndReset(p);
    console.log('Resume, alternate main path, reset safeguards and undo passed');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
