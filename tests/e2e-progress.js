// SPICE — edits, errors, resume, reset and comparison. Run after node build.js.
'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const url = pathToFileURL(process.env.SPICE_DIST || path.resolve(__dirname, '../dist/index.html')).href;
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
// Dispatch input and the next control in a single task. This hits the 400 ms
// window even when the test runner is slow, without hiding the timer afterwards.
async function editThen(p, value, id) {
  await p.evaluate(([value, id]) => {
    const ta = document.querySelector('[data-testid=netlist-input]');
    ta.value = value;
    ta.dispatchEvent(new Event('input', { bubbles: true }));
    document.querySelector('[data-testid="' + id + '"]').click();
  }, [value, id]);
}
async function quickEdits(p) {
  await enter(p, 'can-1');
  const ta = get(p, 'netlist-input');
  await editThen(p, low, 'palette-R');
  await p.waitForTimeout(460);
  const withPart = await ta.inputValue();
  assert.match(withPart, /20k[\s\S]*10k[\s\S]*R3 /);
  assert.equal((await board(p)).comps.length, 3);
  await press(p, 'delete');
  assert.equal((await ta.inputValue()).trim(), low, 'delete targets the newly added resistor');
  await p.keyboard.press('Control+z');
  assert.equal(await ta.inputValue(), withPart);
  await enter(p, 'cpu-5');
  await get(p, 'asm-card-ADD').waitFor();
  await editThen(p, 'MOV R0,#2\nOUT R0', 'asm-card-ADD');
  await p.waitForTimeout(460);
  assert.match(await ta.inputValue(), /MOV R0,#2\s+OUT R0\s+ADD /);
  await press(p, 'undo');
  assert.equal((await board(p)).work.rom.length, 2, 'undo the card, keep the program');
  await press(p, 'redo');
  await enter(p, 'can-1');
  assert.equal(await ta.inputValue(), withPart);
  await enter(p, 'cpu-5');
  assert.equal((await board(p)).work.rom.length, 3);
}
async function copyCurrent(p) {
  await enter(p, 'can-1');
  if (p.viewportSize().width < 800) await p.tap('.tab-net');
  await p.evaluate(() => {
    // Never touch the machine's clipboard.
    window.copies = [];
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: {
      writeText: str => { copies.push(str); return new Promise(done => { window.finishCopy = done; }); },
    } });
  });
  await input(p, high);
  await p.waitForFunction(() => !SPICE.UI.debug.state().netlistDirty);
  const button = get(p, 'copy-deck');
  const before = await button.boundingBox();
  await editThen(p, low, 'copy-deck');
  const copies = await p.evaluate(() => window.copies);
  assert.equal(copies.length, 1);
  assert.ok(copies[0].includes(low) && copies[0].trim().endsWith('.END'));
  const bad = low + '\nR3 OUT';
  await editThen(p, bad, 'copy-deck');
  await p.evaluate(() => window.finishCopy());
  const after = await button.boundingBox();
  assert.ok(Math.abs(before.y - after.y) <= 1 && after.y + after.height <= p.viewportSize().height,
    'error text cannot move the copy target out from under the pointer');
  await press(p, 'copy-deck');
  assert.deepEqual(await p.evaluate(() => window.copies), copies, 'invalid draft never copies the older board');
  assert.match(await text(p, 'netlist-status'), /没有复制[\s\S]*第 3 行/);
  assert.equal(await get(p, 'netlist-input').inputValue(), bad);
  assert.equal((await state(p)).save.drafts['can-1'], bad);
  await p.evaluate(() => { delete navigator.clipboard; });
}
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

const disk = p => p.evaluate(() => JSON.parse(localStorage.getItem('spice.save.v1')));
const flush = p => p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
// Playwright can scroll a clipped control into view before a tap. Check the actual
// touch targets first, including the workbench behind a save warning.
async function checkWorkbench(p, where, warning = false) {
  const issues = await p.evaluate(warning => {
    const q = sel => document.querySelector(sel), bad = [];
    const canvas = q('.canvas-host'), tools = q('.toolbar').getBoundingClientRect();
    if (canvas.clientWidth < 100 || canvas.clientHeight < 80) bad.push('canvas collapsed');
    if (!q('.lv-title').clientWidth) bad.push('title collapsed');
    const check = (el, box) => {
      const b = el.getBoundingClientRect();
      const hit = document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2);
      if (!hit || !el.contains(hit) || b.left < 0 || b.top < 0 || b.right > innerWidth + .5 || b.bottom > innerHeight + .5 ||
          (box && (b.left < box.left - .5 || b.top < box.top - .5 || b.right > box.right + .5 || b.bottom > box.bottom + .5))) {
        bad.push(el.dataset.testid || el.dataset.tab || el.title);
      }
    };
    document.querySelectorAll('.toolbar button').forEach(el => check(el, tools));
    document.querySelectorAll('.lv-tabs .tab').forEach(el => check(el));
    if (warning) check(q('[data-testid=save-retry]'));
    return bad;
  }, warning);
  assert.deepEqual(issues, [], where);
}

// On a small landscape screen an unobscured centre is not enough: the
// right side of the hint tab used to fall under the manual button.
async function compactLabels(browser) {
  const p = await open(browser, 448, 300);
  const session = await p.context().newCDPSession(p);
  for (const [width, lang, right] of [[414, 'fr', 0], [448, 'zh-CN', 0], [480, 'ru', 0],
    [448, 'zh-CN', 44], [507, 'fr', 59], [540, 'ru', 59]]) {
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets: { right } });
    await p.setViewportSize({ width, height: 300 });
    await p.evaluate(id => SPICE.UI.debug.setLanguage(id), lang);
    await enter(p, 'can-1');
    const hint = get(p, 'hint-tab-hint'), a = await hint.boundingBox();
    const b = await p.locator('.hud button').first().boundingBox();
    assert.ok(a && b && (a.x + a.width <= b.x || a.y >= b.y + b.height), lang + ' hint clear of manual');
    assert.ok(await p.locator('.lv-title h1').evaluate(el => el.clientWidth >= 32), 'keep space for the title');
    await p.touchscreen.tap(Math.floor(a.x + a.width / 2), Math.floor(a.y + a.height / 2));
    assert.equal(await get(p, 'level-screen').getAttribute('data-tab'), 'hint');
    assert.equal(await get(p, 'manual').count(), 0);
  }
  await session.send('Emulation.setSafeAreaInsetsOverride', { insets: {} });
  await session.detach();

  for (const lang of ['fr', 'es', 'ru']) {
    await p.evaluate(id => SPICE.UI.debug.setLanguage(id), lang);
    await enter(p, 'can-1');
    for (const width of [540, 448, 390]) {
      await p.setViewportSize({ width, height: 300 });
      const fits = await p.locator('.vs-none').evaluate(el => {
        const r = document.createRange();
        r.selectNodeContents(el.querySelector('span'));
        const text = r.getBoundingClientRect(), strip = el.getBoundingClientRect();
        return text.height > 0 && text.top >= strip.top - 1 && text.bottom <= strip.bottom + 1 &&
          text.left >= strip.left - 1 && text.right <= strip.right + 1;
      });
      assert.ok(fits, lang + ' value instruction at ' + width);
    }
  }
  await p.setViewportSize({ width: 667, height: 375 });
  for (const lang of ['de', 'ru', 'id']) {
    await p.evaluate(id => SPICE.UI.debug.setLanguage(id), lang);
    await enter(p, 'spi-4s2');
    await press(p, 'palette-R');
    const before = await board(p);
    await press(p, 'delete');
    const undo = p.locator('.toast-delete button');
    assert.ok(await undo.evaluate(el => el.scrollWidth <= el.clientWidth + 1 &&
      el.scrollHeight <= el.clientHeight + 1), lang + ' translated undo fits');
    await undo.tap();
    assert.deepEqual(await board(p), before, lang + ' undo restores the part');
  }
  await p.close();
}

async function compactTools(browser) {
  const p = await open(browser, 568, 320);
  for (const [lang, level] of [['zh-CN', 'seq-1'], ['en', 'seq-1'], ['ru', 'cpu-5s1'], ['pt-BR', 'mc-1s1']]) {
    await p.evaluate(id => SPICE.UI.debug.setLanguage(id), lang);
    await enter(p, level);
    await checkWorkbench(p, lang + ' ' + level);
  }
  await p.setViewportSize({ width: 768, height: 1024 });
  await p.evaluate(() => SPICE.UI.debug.setLanguage('ru'));
  await enter(p, 'seq-1');
  await checkWorkbench(p, 'tablet with six translated controls');

  await p.setViewportSize({ width: 320, height: 568 });
  await p.evaluate(() => SPICE.UI.debug.setLanguage('fr'));
  await enter(p, 'spi-4s2');
  await blockSaves(p);
  await press(p, 'palette-R');
  await get(p, 'save-alert').waitFor();
  await checkWorkbench(p, 'French quota warning', true);
  await p.setViewportSize({ width: 568, height: 320 });
  await checkWorkbench(p, 'rotate with a pending circuit', true);
  await p.setViewportSize({ width: 540, height: 300 });
  await checkWorkbench(p, 'short landscape with warning', true);
  await p.setViewportSize({ width: 568, height: 280 });
  await press(p, 'delete');
  const toast = await p.locator('.toast-delete').boundingBox(), run = await get(p, 'run').boundingBox();
  assert.ok(toast && toast.y + toast.height <= run.y, 'undo leaves Run free even with a save warning');
  await p.locator('.toast-delete button').tap();
  await p.evaluate(() => { window.freeSpace = true; });
  await press(p, 'save-retry');
  assert.equal(await get(p, 'save-alert').count(), 0);
  assert.equal((await disk(p)).circuits['spi-4s2'].comps.length, 1);
  await p.close();
}

async function sharedSave(browser) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  context.setDefaultTimeout(8000);
  const a = await context.newPage(), b = await context.newPage();
  for (const p of [a, b]) {
    p.on('pageerror', e => errors.push(e.message));
    await p.goto(url + '?fast=1&nostory=1&lang=zh-CN&unlockall=1');
  }
  await press(b, 'title-settings'); // keep an old settings overlay open across the win
  await enter(a, 'mos-1');
  await pass(a, 'V1 A Y DC 0', 3);
  await enter(a, 'can-1');
  await input(a, low + '\nR3 OUT');
  await flush(a);
  const won = await disk(a);
  assert.equal(won.done['mos-1'].stars, 3);
  assert.ok(won.drafts['can-1']);
  await press(b, 'settings-sound');
  await get(b, 'volume-music').fill('23');
  await press(b, 'text-speed-fast');
  await get(b, 'resolution').selectOption('720');
  assert.deepEqual(await disk(a), won, 'settings never write the progress record');
  await press(b, 'settings-close');
  assert.match(await text(b, 'start'), /继续游戏/);
  await enter(b, 'can-1'); // this board must survive in memory, not replace the reset
  await a.reload();
  assert.deepEqual((await state(a)).save.settings, { ...won.settings, sound: false, music: 23, textSpeed: 'fast', resolution: '720' });
  await press(a, 'title-settings');
  await press(a, 'reset-progress');
  await press(a, 'reset-confirm');
  const empty = await disk(a);
  assert.deepEqual(empty.done, {});
  await press(b, 'mute');
  assert.deepEqual(await disk(b), empty, 'a stale board cannot resurrect cleared progress');
  await input(b, low);
  await flush(b);
  assert.match(await text(b, 'save-alert'), /另一页/);
  await b.setViewportSize({ width: 390, height: 844 });
  await b.evaluate(() => SPICE.UI.debug.setLanguage('fr'));
  await b.locator('.tab-main').click(); // the edited netlist is still the active tab
  await checkWorkbench(b, 'French conflict warning on a stale tab', true);
  await b.setViewportSize({ width: 1366, height: 768 });
  await b.locator('.lv-head [data-testid=save-retry]').waitFor();
  await b.evaluate(() => SPICE.UI.debug.setLanguage('zh-CN'));
  assert.deepEqual(await disk(a), empty, 'the stale autosave is held for the player');
  assert.equal((await board(b)).comps.length, 2);
  b.once('dialog', d => d.dismiss());
  await press(b, 'save-retry');
  assert.equal((await board(b)).comps.length, 2);
  b.once('dialog', d => d.accept());
  await press(b, 'save-retry');
  await get(b, 'start').waitFor();
  assert.deepEqual((await state(b)).save.done, {});
  await enter(a, 'mos-1');
  await pass(a, 'V1 A Y DC 0', 3);
  assert.equal((await disk(a)).settings.sound, true, 'new progress preserves the other tab’s setting');
  await b.waitForFunction(() => SPICE.UI.debug.state().save.done['mos-1']?.stars === 3);
  await context.close();
}
async function blockSaves(p) {
  await p.evaluate(() => {
    const write = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, data) {
      if (key === 'spice.save.v1' && !window.freeSpace) throw new DOMException('full', 'QuotaExceededError');
      return write.call(this, key, data);
    };
  });
}
async function saveRetry(browser) {
  const p = await open(browser, 375, 667);
  await enter(p, 'mos-1');
  await blockSaves(p);
  await press(p, 'mute');
  await pass(p, 'V1 A Y DC 0', 3);
  await flush(p);
  assert.equal((await disk(p))?.done?.['mos-1'], undefined);
  assert.match(await text(p, 'save-alert'), /空间不足/);
  assert.ok(await get(p, 'result-pass').getByTestId('save-alert').isVisible());
  await press(p, 'save-retry');
  assert.ok(await get(p, 'save-alert').isVisible(), 'a failed retry keeps the warning');
  await p.evaluate(() => { window.freeSpace = true; });
  await press(p, 'save-retry');
  assert.equal(await get(p, 'save-alert').count(), 0);
  await p.reload();
  const save = (await state(p)).save;
  assert.equal(save.done['mos-1'].stars, 3);
  assert.equal(save.circuits['mos-1'].wires.length, 1);
  assert.equal(save.settings.sound, false);
  await p.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await compactLabels(browser);
    await compactTools(browser);
    console.log('Compact toolbars, long level names and quota recovery after rotation passed');
    await sharedSave(browser);
    await saveRetry(browser);
    console.log('Shared save, reset, conflicting autosave and quota recovery passed');
    for (const [w, h] of [[1366, 650], [375, 553]]) {
      const p = await open(browser, w, h);
      if (w >= 800) await quickEdits(p);
      await copyCurrent(p);
      await safeFailure(p);
      if (w < 800) await longError(p);
      await edits(p);
      await compare(p);
      console.log(w, 'edits, drafts, scores and failure messages passed');
      await p.close();
    }
    const landscape = await open(browser, 568, 320);
    await copyCurrent(landscape);
    await landscape.close();
    const narrow = await open(browser, 320, 568);
    await compareEveryLevel(narrow);
    await narrow.close();
    const p = await open(browser, 390, 844, false);
    await resumeAndReset(p);
    console.log('Resume, alternate main path, reset safeguards and undo passed');
    assert.deepEqual(errors, []);
  } finally { await browser.close(); }
})().catch(err => { console.error(err); process.exitCode = 1; });
