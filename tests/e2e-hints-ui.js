// v1.1 hints-ui: browser checks for the hint card, the part info tooltip and the run pacing.
// Run: node build.js && node tests/e2e-hints-ui.js   (exit code 0 = everything passed; -v prints every check;
//      --only=hints|formulas|tips|pacing runs one part)
//   1. hint card: the 提示 button only opens / closes it; 「看第 k 条提示」 (hint-next) reveals; re-reading
//      does not reveal anything; ✕, Esc and 「运行测试」 close it
//   2. part info tooltip (part-tip): mouse hover on 零件栏 buttons and on placed parts; long-press on a
//      phone (places nothing); touch select of a placed part
//   3. run pacing: on a 16-row and an 8-row table the result card is fully shown (opacity 1) within 2.0 s of
//      the press and its last star is fully lit within 1.75 s (best of up to 3 runs on a busy machine), a 2-row
//      table still steps visibly, and a run that falls behind catches up
// Screenshots (deviceScaleFactor 1): shots/hints-ui-*.png
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
// no ?fast=1: the real hover delay and the real run pacing are what is being checked
const PAGE_URL = pathToFileURL(DIST).href + '?unlockall=1&nostory=1';
const SHOTS = path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
const ONLY = (process.argv.find(a => a.indexOf('--only=') === 0) || '').slice(7);   // hints | formulas | tips | pacing

let passed = 0, failed = 0;
const failures = [];
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  failed++;
  const line = msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '');
  failures.push(line);
  console.log('  FAIL ' + line);
  return false;
}
function section(name) { console.log('\n# ' + name); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const center = r => ({ x: r.x + r.w / 2, y: r.y + r.h / 2 });
async function shot(page, name) {
  await sleep(220); // the tooltip and the newest hint fade in
  const p = path.join(SHOTS, 'hints-ui-' + name + '.png');
  await page.screenshot({ path: p });
  console.log('  shot ' + path.relative(ROOT, p));
}
function watch(page, label) {
  const problems = [];
  page.on('console', m => {
    const t = m.text();
    if (m.type() === 'error') problems.push(label + ' console.error: ' + t);
    else if (m.type() === 'warning' && /\[SPICE\.UI\]/.test(t)) problems.push(label + ' ui warning: ' + t);
  });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) problems.push(label + ' network request: ' + r.url()); });
  return problems;
}
const dbg = (page, fn, arg) => page.evaluate(fn, arg);
const state = page => dbg(page, () => SPICE.UI.debug.state());
const edRect = (page, target) => dbg(page, t => { const ed = SPICE.UI.debug.editor(); return ed ? ed.getScreenRect(t) : null; }, target);
const goto = (page, id) => dbg(page, id => SPICE.UI.debug.gotoLevel(id), id);
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
async function openCtx(browser, w, h, touchy, label) {
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: !!touchy, isMobile: !!touchy && w < 900 });
  const page = await ctx.newPage();
  const problems = watch(page, label);
  await page.goto(PAGE_URL);
  await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
  return { ctx, page, problems };
}
const domRect = (page, sel) => dbg(page, s => {
  const e = document.querySelector(s);
  if (!e || e.hidden || !e.getClientRects().length) return null;
  const r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
}, sel);
const overlaps = (a, b) => !!(a && b) && Math.min(a.x + a.w, b.x + b.w) > Math.max(a.x, b.x) + 0.5 && Math.min(a.y + a.h, b.y + b.h) > Math.max(a.y, b.y) + 0.5;
const inside = (r, w, h) => !!r && r.x >= 0 && r.y >= 0 && r.x + r.w <= w + 0.5 && r.y + r.h <= h + 0.5;
const TIP = '[data-testid=part-tip]';
// the tooltip: its text, or null while it is hidden
const tip = page => dbg(page, s => { const e = document.querySelector(s); return e && !e.hidden && e.getClientRects().length ? e.textContent : null; }, TIP);
const tipShown = (page, timeout) => waitFor(page, s => { const e = document.querySelector(s); return !!e && !e.hidden; }, TIP, timeout || 1500);
const tipGone = (page, timeout) => waitFor(page, s => { const e = document.querySelector(s); return !e || e.hidden; }, TIP, timeout || 1500);
// round 4 (K-2a): what has the keyboard focus
const focusTid = page => page.evaluate(() => { const a = document.activeElement; return a && a !== document.body ? a.getAttribute('data-testid') : 'BODY'; });
const hintCard = page => dbg(page, () => {
  const c = document.querySelector('[data-testid=hint-card]');
  if (!c || c.hidden) return null;
  const next = c.querySelector('[data-testid=hint-next]');
  return {
    head: c.querySelector('.hh').textContent.trim(), items: Array.from(c.querySelectorAll('ol li')).map(li => li.textContent),
    fresh: Array.from(c.querySelectorAll('ol li')).map(li => li.classList.contains('new')),
    next: next ? next.textContent : null, text: c.textContent,
    btn: document.querySelector('[data-testid=hint] .cnt').textContent,
  };
});

// ---------------------------------------------------------------- 1. hint card
async function hints(browser) {
  section('hint card (desktop 1440×900): the button opens and closes, 「看第 k 条提示」 reveals');
  const { ctx, page, problems } = await openCtx(browser, 1440, 900, false, 'hints');
  try {
    await goto(page, 'gate-1');
    const all = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'gate-1').hints);
    check(all.length === 4, 'gate-1 has three clues and a reference answer', all.length);
    const title = await page.getAttribute('[data-testid=hint]', 'title');
    check(title && !/一次给一条/.test(title), 'the hint button\'s title no longer says 一次给一条', title);

    await page.click('[data-testid=hint]');
    let c = await hintCard(page);
    check(!!c && (await state(page)).hintsShown === 0, 'the hint button opens the card with 0 hints revealed', c);
    check(c && c.items.length === 0 && c.head === '提示 0/4' && c.btn === '0/4', 'header and button counter say 0/4', c);
    check(c && c.text.indexOf('提示一共有 4 条，从浅到深。可以先自己想想，卡住了再点开看。') >= 0, 'with nothing revealed the card says how many hints there are', c && c.text);
    check(c && c.next === '看第 1 条提示', 'the reveal button reads 看第 1 条提示', c && c.next);
    check(await focusTid(page) === 'hint-card', 'focus (K-2a, repair): a mouse click on 「提示」 puts the focus on the card, not on the reveal button', await focusTid(page));
    await shot(page, 'hint-0');
    // repair N-1: keys right after a mouse click reveal nothing (Space and Enter have nothing to press on the card)
    await page.keyboard.press(' ');
    await page.keyboard.press('Enter');
    check((await state(page)).hintsShown === 0 && await hintCard(page) !== null, 'N-1: a mouse click on 「提示」, then Space and Enter: nothing is revealed', (await state(page)).hintsShown);
    await page.keyboard.press('Tab');
    await page.keyboard.press('Tab');
    check(await focusTid(page) === 'hint-next', 'focus: from the card, Tab goes to ✕ and then to 「看第 1 条提示」', await focusTid(page));
    await page.click('[data-testid=hint]');
    check(await hintCard(page) === null && (await state(page)).hintsShown === 0, 'pressing the hint button again closes the card, still 0 revealed');
    // repair N-1: a doubled or held key on 「提示」 must not reach the reveal button
    const savedHints = () => page.evaluate(() => { try { return (JSON.parse(localStorage.getItem('spice.save.v1')) || {}).hints || {}; } catch (e) { return 'bad'; } });
    for (const k of ['Enter', ' ']) {
      const name = k === ' ' ? 'Space' : k;
      await page.focus('[data-testid=hint]');
      await page.keyboard.press(k);
      await sleep(150);
      await page.keyboard.press(k);
      await sleep(100);
      check((await state(page)).hintsShown === 0 && await hintCard(page) !== null && await focusTid(page) === 'hint-next', 'N-1: ' + name + ' twice, 150 ms apart, on 「提示」 opens the card and reveals nothing', { shown: (await state(page)).hintsShown, focus: await focusTid(page) });
      await page.keyboard.press(k);
      await sleep(60);
      await page.keyboard.press(k);
      await sleep(60);
      check((await state(page)).hintsShown === 0, 'N-1: two more ' + name + ' presses inside the 400 ms guard reveal nothing', (await state(page)).hintsShown);
      await page.keyboard.press('Escape');
      check(await hintCard(page) === null && await focusTid(page) === 'hint', '(Esc closes the card, focus on 「提示」)', await focusTid(page));
    }
    for (const k of ['Enter', ' ']) {
      const name = k === ' ' ? 'Space' : k;
      await page.focus('[data-testid=hint]');
      await page.keyboard.down(k);
      for (let i = 0; i < 12; i++) { await sleep(35); await page.keyboard.down(k); } // key repeat: keydown with repeat = true
      await sleep(500);                                                              // held past the guard
      for (let i = 0; i < 6; i++) { await sleep(35); await page.keyboard.down(k); }
      await page.keyboard.up(k);
      await sleep(100);
      check((await state(page)).hintsShown === 0, 'N-1: holding ' + name + ' down on 「提示」 (key repeat, about 1.1 s) reveals nothing', (await state(page)).hintsShown);
      if (await hintCard(page) !== null) await page.keyboard.press('Escape');
      await page.focus('[data-testid=hint]');
    }
    check(JSON.stringify(await savedHints()) === '{}', 'N-1: and nothing was saved as revealed', await savedHints());
    // holding the key down on the reveal button itself shows one hint, not all of them: checked on a second
    // level so that this level's count stays 0 for the checks below
    await goto(page, 'mos-4');
    await page.focus('[data-testid=hint]');
    await page.keyboard.press('Enter');
    await sleep(450);
    await page.keyboard.down('Enter');
    for (let i = 0; i < 12; i++) { await sleep(35); await page.keyboard.down('Enter'); }
    await sleep(500);
    for (let i = 0; i < 6; i++) { await sleep(35); await page.keyboard.down('Enter'); }
    await page.keyboard.up('Enter');
    check((await state(page)).hintsShown === 1 && await focusTid(page) === 'hint-next', 'N-1: after the guard, Enter on 「看第 1 条提示」 reveals hint 1; holding it down reveals no more', (await state(page)).hintsShown);
    await sleep(450);
    await page.keyboard.press(' ');
    check((await state(page)).hintsShown === 2, 'after the guard, Space reveals hint 2', (await state(page)).hintsShown);
    await page.keyboard.press('Enter');
    await sleep(60);
    await page.keyboard.press(' ');
    await sleep(60);
    check((await state(page)).hintsShown === 2, 'N-1: Enter and Space right after a reveal (inside the guard) do not reveal the next one', (await state(page)).hintsShown);
    await goto(page, 'gate-1');
    check((await state(page)).hintsShown === 0, '(back on gate-1 with 0 hints revealed)', (await state(page)).hintsShown);
    // focus (K-2a), keyboard only: Enter on 提示, Esc, and the card's ✕
    await page.focus('[data-testid=hint]');
    await page.keyboard.press('Enter');
    check(await hintCard(page) !== null && await focusTid(page) === 'hint-next', 'focus: Enter on 「提示」 opens the card with the focus on 「看第 1 条提示」', await focusTid(page));
    await page.keyboard.press('Escape');
    check(await hintCard(page) === null && await focusTid(page) === 'hint', 'focus: Esc closes the card and the focus returns to 「提示」', await focusTid(page));
    await page.keyboard.press('Enter');
    await page.keyboard.press('Shift+Tab');
    check(await focusTid(page) === 'hint-close', 'focus: Shift+Tab from the reveal button is the card\'s ✕', await focusTid(page));
    await page.keyboard.press('Enter');
    check(await hintCard(page) === null && await focusTid(page) === 'hint' && (await state(page)).hintsShown === 0, 'focus: Enter on ✕ closes the card, the focus returns to 「提示」, nothing was revealed', await focusTid(page));
    for (let i = 0; i < 3; i++) { await page.click('[data-testid=hint]'); await page.click('[data-testid=hint]'); }
    check((await state(page)).hintsShown === 0, 'opening and closing many times reveals nothing');

    await page.click('[data-testid=hint]');
    for (let k = 1; k <= all.length; k++) {
      await page.click('[data-testid=hint-next]');
      c = await hintCard(page);
      const st = await state(page);
      check(st.hintsShown === k && c.items.length === k && c.head === '提示 ' + k + '/' + all.length && c.btn === k + '/' + all.length, 'hint-next reveals hint ' + k, { shown: st.hintsShown, head: c.head, btn: c.btn });
      check(await focusTid(page) === 'hint-card', 'focus: after a mouse click revealed hint ' + k + ' it is on the card itself', await focusTid(page));
      check(c.items.every((t, i) => t === all[i]), 'the card lists hints 1…' + k + ' in order');
      check(c.fresh.lastIndexOf(true) === k - 1 && c.fresh.filter(Boolean).length === 1, 'only the newest hint (' + k + ') is highlighted', c.fresh);
      const vis = await dbg(page, () => {
        const card = document.querySelector('[data-testid=hint-card]'), li = card.querySelector('li.new');
        const a = card.getBoundingClientRect(), b = li.getBoundingClientRect();
        return b.top >= a.top - 0.5 && b.top < a.bottom;
      });
      check(vis, 'the new hint ' + k + ' is scrolled into view');
      if (k < 3) check(c.next === '看第 ' + (k + 1) + ' 条提示', 'the reveal button now reads 看第 ' + (k + 1) + ' 条提示', c.next);
      if (k === 3) {
        check(c.next === '第 4 条 · 查看正确答案' && !await page.isVisible('[data-testid=hint-answer]'), 'the fourth entry requires an explicit reveal');
      }
      if (k === 1) {
        // re-reading: close and reopen, by the button and by ✕
        await page.click('[data-testid=hint]');
        check(await hintCard(page) === null, 'the button closes the card after 1 hint');
        await page.click('[data-testid=hint]');
        c = await hintCard(page);
        check((await state(page)).hintsShown === 1 && c.items.length === 1 && c.items[0] === all[0], 'reopening shows the same single hint; nothing new revealed', c);
        check(c.fresh.every(f => !f), 'a re-read hint is not marked new');
        await page.click('[data-testid=hint-close]');
        check(await hintCard(page) === null, '✕ closes the card');
        await page.click('[data-testid=hint]');
        check((await state(page)).hintsShown === 1, 'still 1 after ✕ and reopening');
        await shot(page, 'hint-1');
      }
    }
    c = await hintCard(page);
    check(c.next === null && await page.isVisible('[data-testid=hint-answer]'), 'only the final reveal opens the reference solution', c.text.slice(-40));
    check(!/null|undefined/.test(c.text), 'no stray null / undefined in the card');
    await shot(page, 'hint-4');
    await page.keyboard.press('Escape');
    check(await hintCard(page) === null, 'Esc closes the card');
    await page.click('[data-testid=hint]');
    c = await hintCard(page);
    check((await state(page)).hintsShown === 4 && c.items.length === 4 && c.items.every((t, i) => t === all[i]), 'reopening the four entries preserves the answer and count');
    await page.click('[data-testid=hint]');
    await page.click('[data-testid=hint]');
    check((await state(page)).hintsShown === 4, 'hintsShown never grows past the number of hints');
    // The docked page does not cover the circuit and can stay on screen during a test.
    await page.click('[data-testid=run]');
    check(await page.isVisible('.p-net [data-testid=hint-card]'), '运行测试 keeps the docked page available');
    await waitFor(page, () => !SPICE.UI.debug.state().running, null, 6000);
    // a new level starts from 0 again
    await goto(page, 'gate-2');
    check((await state(page)).hintsShown === 0, 'another level starts at 0 revealed');
    // CR-3 / DP-4 / HR-11: the revealed hints are kept per level, in the save
    await page.click('[data-testid=hint]');
    await page.click('[data-testid=hint-next]');
    await page.click('[data-testid=hint-next]');
    let st2 = await state(page);
    check(st2.hintsShown === 2 && st2.save.hints && st2.save.hints['gate-2'] === 2 && st2.save.hints['gate-1'] === 4, 'the save keeps the revealed count per level', st2.save.hints);
    await page.click('[data-testid=back]');
    await page.waitForSelector('[data-testid=level-gate-2]', { timeout: 5000 });
    await page.click('[data-testid=level-gate-2]');
    await page.waitForSelector('[data-testid=level-screen]', { timeout: 5000 });
    const g2 = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'gate-2').hints);
    check((await state(page)).hintsShown === 2 && (await hintCard(page)) === null, 'back to the level select and in again: still 2 revealed, the card closed');
    check(await page.textContent('[data-testid=hint] .cnt') === '2/4', 'the 提示 button reads 2/4 on return');
    await page.click('[data-testid=hint]');
    c = await hintCard(page);
    check(c && c.items.length === 2 && c.items[0] === g2[0] && c.items[1] === g2[1] && c.fresh.every(f => !f) && c.next === '看第 3 条提示', 'the card lists the same 2 hints (none marked new) and offers the 3rd', c);
    await goto(page, 'gate-1');
    check((await state(page)).hintsShown === 4, 'gate-1 still has its answer');
    await goto(page, 'gate-3');
    check((await state(page)).hintsShown === 0, 'a level with nothing revealed still starts at 0');
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    await goto(page, 'gate-2');
    await page.click('[data-testid=hint]');
    c = await hintCard(page);
    check((await state(page)).hintsShown === 2 && c && c.items.length === 2 && c.head === '提示 2/4', 'after a reload the 2 hints of gate-2 are still on the card', c);
    // a save from before this field (no hints key) loads as none revealed; a damaged count is cut to the level's hints
    await dbg(page, () => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1'));
      delete s.hints; localStorage.setItem('spice.save.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    st2 = await state(page);
    check(st2.save.hints && typeof st2.save.hints === 'object' && Object.keys(st2.save.hints).length === 0, 'an older save without hints loads with hints = {}', st2.save.hints);
    await goto(page, 'gate-2');
    check((await state(page)).hintsShown === 0, 'and gate-2 starts at 0 again');
    await dbg(page, () => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1'));
      s.hints = { 'gate-2': 99, 'gate-3': -4, 'gate-4': 'x', 'gate-5': 1 }; localStorage.setItem('spice.save.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    const cnt = {};
    for (const id of ['gate-2', 'gate-3', 'gate-4', 'gate-5']) { await goto(page, id); cnt[id] = (await state(page)).hintsShown; }
    check(cnt['gate-2'] === 3 && cnt['gate-3'] === 0 && cnt['gate-4'] === 0 && cnt['gate-5'] === 1, 'damaged counts never reveal an unrequested answer', cnt);
    // VB-3: only a finite number is a count; true, [2], '2', null and an object read as 0 (not coerced by Number())
    await dbg(page, () => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1'));
      s.hints = { 'gate-1': true, 'gate-2': [2], 'gate-3': '2', 'gate-4': null, 'gate-5': 2.9, 'gate-6': { n: 2 }, 'gate-7': 1e400, 'gate-8': 2 };
      localStorage.setItem('spice.save.v1', JSON.stringify(s));
    });
    await page.reload();
    await page.waitForSelector('[data-testid=title-screen]', { timeout: 10000 });
    const odd = {};
    for (const id of ['gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5', 'gate-6', 'gate-7', 'gate-8']) { await goto(page, id); odd[id] = (await state(page)).hintsShown; }
    check(odd['gate-1'] === 0 && odd['gate-2'] === 0 && odd['gate-3'] === 0 && odd['gate-4'] === 0 && odd['gate-6'] === 0 && odd['gate-7'] === 0,
      'save.hints values that are not finite numbers (true, [2], \'2\', null, {…}, 1e400) read as 0 revealed hints', odd);
    check(odd['gate-5'] === 2 && odd['gate-8'] === 2, 'a finite number still counts (2.9 → 2, 2 → 2)', odd);
    const kept = (await state(page)).save.hints;
    check(JSON.stringify(kept) === JSON.stringify({ 'gate-5': 2, 'gate-8': 2 }), 'the loaded save keeps only the real counts', kept);
    await page.click('[data-testid=hint]');
    c = await hintCard(page);
    check(c && c.items.length === 2 && c.head === '提示 2/6', 'and the hint card of gate-8 shows its 2 hints', c);
    await page.click('[data-testid=hint]');
    // 清除进度 forgets them, 撤销 brings them back
    await dbg(page, () => SPICE.UI.debug.showTitle());
    await page.click('[data-testid=title-settings]');
    await page.click('[data-testid=reset-progress]');
    await page.click('[data-testid=reset-confirm]');
    check(Object.keys((await state(page)).save.hints).length === 0, '清除进度 clears the revealed hints');
    await page.click('.toast button');
    check((await state(page)).save.hints['gate-5'] === 2, '撤销 brings them back');
    await page.click('[data-testid=title-settings]');
    await page.click('[data-testid=reset-progress]');
    await page.click('[data-testid=reset-confirm]');
    await goto(page, 'gate-2');
    check((await state(page)).hintsShown === 0, 'after 清除进度 gate-2 starts at 0');
    // manual sentence
    await page.click('[data-testid=open-manual]');
    const man = await page.textContent('[data-testid=manual]');
    check(/随时可以再看/.test(man) && /「看第 1 条提示」/.test(man) && !/看下一条提示/.test(man) && !/几乎就是答案/.test(man), 'the manual explains re-reading and names the button as it reads, 「看第 1 条提示」 (round 4, K-3)', (man.match(/卡住了[^。]*。[^。]*。/) || [''])[0]);
    check(problems.length === 0, 'hints: no console errors', problems);
  } finally { await ctx.close(); }

  section('hint card on a phone (390×844, touch)');
  const P = await openCtx(browser, 390, 844, true, 'hints-phone');
  try {
    const page = P.page;
    await goto(page, 'gate-3');
    await page.tap('[data-testid=hint]');
    check((await state(page)).hintsShown === 0 && !!(await hintCard(page)), 'phone: a tap on 提示 opens the card, 0 revealed');
    const nb = await domRect(page, '[data-testid=hint-next]');
    check(nb && nb.h >= 40, 'phone: the reveal button is at least 40 px tall', nb);
    await page.tap('[data-testid=hint-next]');
    await page.tap('[data-testid=hint-next]');
    check((await state(page)).hintsShown === 2, 'phone: two taps on hint-next reveal 2');
    const hc = await domRect(page, '[data-testid=hint-card]'), wr = await domRect(page, '.p-net');
    check(hc && wr && hc.y >= wr.y - 0.5 && hc.y + hc.h <= wr.y + wr.h + 0.5, 'phone: the card stays inside the shared sidebar', { hc, wr });
    await sleep(400);
    await shot(page, 'phone-hint-2');
    await page.tap('[data-testid=hint-close]');
    await page.tap('[data-testid=hint]');
    check((await state(page)).hintsShown === 2 && (await hintCard(page)).items.length === 2, 'phone: close + reopen keeps the 2 hints');
    check(P.problems.length === 0, 'hints-phone: no console errors', P.problems);
  } finally { await P.ctx.close(); }
}

async function formulas(browser) {
  // HR-13: a formula run such as 与非(A, B) or 非(非A 且 非B) stays on one line; the hint text is unchanged
  for (const [w, h, touchy] of [[390, 844, true], [360, 780, true], [1440, 900, false]]) {
    section('hint card ' + w + '×' + h + ': formulas do not break across lines (every level)');
    const F = await openCtx(browser, w, h, touchy, 'formulas-' + w);
    try {
      const page = F.page;
      const ids = await dbg(page, () => SPICE.LEVELS.map(l => l.id));
      let runs = 0;
      const seen = {};
      for (const id of ids) {
        await goto(page, id);
        await dbg(page, () => { const t = document.querySelector('[data-testid=tutorial-skip]'); if (t) t.click(); });
        await sleep(60);
        // through the page's own handlers; on a phone the 提示 button may sit on another tab
        const r = await dbg(page, id => {
          const L = SPICE.LEVELS.find(l => l.id === id);
          const card = document.querySelector('[data-testid=hint-card]');
          if (card.hidden) document.querySelector('[data-testid=hint]').click();
          for (let i = 0; i < L.hints.length; i++) { const n = card.querySelector('[data-testid=hint-next]'); if (n) n.click(); }
          const c = card.getBoundingClientRect();
          const lis = Array.from(card.querySelectorAll('ol li'));
          const spans = Array.from(card.querySelectorAll('ol li .nobr')).map(sp => {
            const rects = Array.from(sp.getClientRects()), b = sp.getBoundingClientRect();
            const tops = new Set(rects.map(q => Math.round(q.top)));
            return { t: sp.textContent, lines: tops.size, inside: b.left >= c.left - 0.5 && b.right <= c.left + card.clientWidth + 0.5 };
          });
          return { same: lis.length === L.hints.length && lis.every((li, i) => li.textContent === L.hints[i]), spans,
            kids: lis.every(li => Array.from(li.children).every(e => e.className === 'nobr')), scrollX: card.scrollWidth > card.clientWidth + 1 };
        }, id);
        check(r.same, id + ': each li.textContent is exactly the hint text', r);
        check(r.kids, id + ': the only elements inside a hint are the nowrap spans');
        check(r.spans.every(x => x.lines === 1), id + ': every formula run sits on one line', r.spans.filter(x => x.lines !== 1));
        check(r.spans.every(x => x.inside) && !r.scrollX, id + ': no run sticks out of the card', r.spans.filter(x => !x.inside));
        runs += r.spans.length;
        r.spans.forEach(x => { seen[x.t] = 1; });
      }
      check(runs >= 6, w + '×' + h + ': formula runs were found and wrapped', runs);
      check(['与非(A, B)', '非(非A 且 非B)'].every(t => seen[t]) || w !== 390, 'runs such as 与非(A, B) and 非(非A 且 非B) are among them', Object.keys(seen));
      if (VERBOSE) console.log('  runs: ' + Object.keys(seen).join(' | '));
      await goto(page, 'gate-5');
      await dbg(page, () => { const b = document.querySelector('[data-testid=hint]'); if (document.querySelector('[data-testid=hint-card]').hidden) b.click(); });
      await shot(page, 'formulas-gate-5-' + w);
      check(F.problems.length === 0, 'formulas ' + w + ': no console errors', F.problems);
    } finally { await F.ctx.close(); }
  }
}

// ---------------------------------------------------------------- 2. part info tooltip
async function partTips(browser) {
  section('part info tooltip, mouse (desktop 1440×900)');
  const { ctx, page, problems } = await openCtx(browser, 1440, 900, false, 'tips');
  try {
    await goto(page, 'gate-1');
    await page.click('[data-testid=clear]').catch(() => {});
    const attrs = await dbg(page, () => Array.from(document.querySelectorAll('.pal-btn')).map(b => ({ title: b.getAttribute('title'), aria: b.getAttribute('aria-label') })));
    check(attrs.length > 0 && attrs.every(a => a.title === null && /^放置 /.test(a.aria || '')), '零件栏 buttons have no title attribute and keep their aria-label', attrs);

    const nand = await domRect(page, '[data-testid=palette-NAND]');
    await page.mouse.move(700, 500);
    await page.mouse.move(center(nand).x, center(nand).y, { steps: 3 });
    await sleep(90);
    check(await tip(page) === null, 'the tooltip does not pop up at once (about 250 ms of hover)');
    check(await tipShown(page), 'hovering the NAND button shows the tooltip');
    let t = await tip(page);
    check(t && t.indexOf('NAND 当量 1 · 延迟 1 级') >= 0, 'NAND: 「NAND 当量 1 · 延迟 1 级」', t);
    check(t && t.indexOf('与非门') >= 0 && t.indexOf('NAND') >= 0, 'NAND: Chinese name and type', t);
    const desc = await dbg(page, () => SPICE.LIB.NAND.desc);
    check(t && desc && t.indexOf(desc) >= 0, 'NAND: the one-line description', t);
    let tr = await domRect(page, TIP);
    check(inside(tr, 1440, 900) && !overlaps(tr, nand), 'the tooltip is inside the window and does not cover the button', { tr, nand });
    check(await dbg(page, s => getComputedStyle(document.querySelector(s)).pointerEvents, TIP) === 'none', 'the tooltip has pointer-events: none');
    await shot(page, 'tip-palette-nand');
    await page.mouse.move(700, 500, { steps: 3 });
    check(await tipGone(page), 'leaving the button hides the tooltip');
    // a quick pass over the button shows nothing
    await page.mouse.move(center(nand).x, center(nand).y);
    await sleep(60);
    await page.mouse.move(700, 500);
    await sleep(400);
    check(await tip(page) === null, 'a quick pass over a button shows no tooltip');
    // an overlay opening hides it
    await page.mouse.move(center(nand).x, center(nand).y, { steps: 2 });
    check(await tipShown(page), 'tooltip up again');
    await dbg(page, () => document.querySelector('[data-testid=open-manual]').click());
    check(await tipGone(page), 'opening the manual hides the tooltip');
    await dbg(page, () => document.querySelector('[data-testid=manual-close]').click());
    await page.mouse.move(700, 500);

    // XOR: cost 4, delay 3
    await goto(page, 'gate-6');
    check(await page.isVisible('[data-testid=palette-XOR]'), 'gate-6 has XOR in the 零件栏');
    const xor = await domRect(page, '[data-testid=palette-XOR]');
    await page.mouse.move(center(xor).x, center(xor).y, { steps: 3 });
    check(await tipShown(page), 'hovering the XOR button shows the tooltip');
    t = await tip(page);
    const lx = await dbg(page, () => ({ cost: SPICE.LIB.XOR.cost, delay: SPICE.LIB.XOR.delay }));
    check(lx.cost === 4 && lx.delay === 3 && t && t.indexOf('NAND 当量 4 · 延迟 3 级') >= 0, 'XOR: 「NAND 当量 4 · 延迟 3 级」', t);
    await shot(page, 'tip-palette-xor');
    // every gate button of gate-7 agrees with SPICE.LIB
    await goto(page, 'gate-7');
    const pal = await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'gate-7').palette.map(k => ({ k, cost: SPICE.LIB[k].cost, delay: SPICE.LIB[k].delay, name: SPICE.LIB[k].name })));
    for (const p of pal) {
      const r = await domRect(page, '[data-testid=palette-' + p.k + ']');
      await page.mouse.move(700, 600);
      await tipGone(page);
      await page.mouse.move(center(r).x, center(r).y, { steps: 2 });
      await tipShown(page);
      t = await tip(page);
      check(t && t.indexOf(p.name) >= 0 && t.indexOf('NAND 当量 ' + p.cost + ' · 延迟 ' + p.delay + ' 级') >= 0, 'gate-7 ' + p.k + ': cost ' + p.cost + ', delay ' + p.delay, t);
    }
    // switch-mode parts: no cost line
    await goto(page, 'mos-3');
    for (const k of await dbg(page, () => SPICE.LEVELS.find(l => l.id === 'mos-3').palette)) {
      const r = await domRect(page, '[data-testid=palette-' + k + ']');
      await page.mouse.move(700, 600);
      await tipGone(page);
      await page.mouse.move(center(r).x, center(r).y, { steps: 2 });
      await tipShown(page);
      t = await tip(page);
      const L = await dbg(page, k => ({ name: SPICE.LIB[k].name, desc: SPICE.LIB[k].desc }), k);
      check(t && t.indexOf(L.name) >= 0 && t.indexOf(L.desc) >= 0 && !/当量|延迟/.test(t), 'mos-3 ' + k + ': name and description, no cost line', t);
      const r2 = await domRect(page, TIP);
      check(inside(r2, 1440, 900) && !overlaps(r2, r), 'mos-3 ' + k + ': tooltip inside the window, clear of the button', r2);
    }
    await shot(page, 'tip-palette-mos');

    section('part info tooltip for keyboard players: focus on a 零件栏 button (B-X5)');
    await goto(page, 'gate-7');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.mouse.move(700, 600);
    await tipGone(page);
    {
      const order = await dbg(page, () => Array.from(document.querySelectorAll('[data-testid^=palette-]')).filter(b => b.getClientRects().length).map(b => b.getAttribute('data-testid').slice(8)));
      check(order.length >= 3, 'gate-7 has several 零件栏 buttons', order);
      const focusId = () => dbg(page, () => { const a = document.activeElement; return a ? a.getAttribute('data-testid') : null; });
      let got = false;
      for (let i = 0; i < 40 && !got; i++) { await page.keyboard.press('Tab'); got = (await focusId()) === 'palette-' + order[0]; }
      check(got, 'Tab reaches the first 零件栏 button', await focusId());
      check(await tipShown(page, 800), 'keyboard focus on a 零件栏 button shows its tooltip');
      for (let i = 0; i < 3; i++) {
        const k = order[i];
        const L = await dbg(page, k => ({ name: SPICE.LIB[k].name, cost: SPICE.LIB[k].cost, delay: SPICE.LIB[k].delay }), k);
        t = await tip(page);
        check(t && t.indexOf(L.name) >= 0 && t.indexOf('NAND 当量 ' + L.cost + ' · 延迟 ' + L.delay + ' 级') >= 0, 'focused ' + k + ': name, cost ' + L.cost + ', delay ' + L.delay, t);
        const br = await domRect(page, '[data-testid=palette-' + k + ']'), r2 = await domRect(page, TIP);
        check(inside(r2, 1440, 900) && !overlaps(r2, br), 'focused ' + k + ': tooltip inside the window, clear of the button', { r2, br });
        if (i === 0) await shot(page, 'tip-keyboard-focus');
        if (i < 2) { await page.keyboard.press('Tab'); await sleep(80); check((await focusId()) === 'palette-' + order[i + 1], 'Tab moves to ' + order[i + 1]); }
      }
      // Enter places the focused part: the key press hides the tip, as any key does
      await page.keyboard.press('Enter');
      await sleep(120);
      check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 1 && (await dbg(page, () => SPICE.UI.debug.getCircuit())).comps[0].type === order[2], 'Enter places the focused part', await dbg(page, () => SPICE.UI.debug.getCircuit().comps));
      // blur hides it
      await page.keyboard.press('Shift+Tab');
      check(await tipShown(page, 800), 'Shift+Tab back: the tooltip of the previous button');
      await dbg(page, () => document.activeElement.blur());
      check(await tipGone(page, 500), 'blur hides the tooltip');
      // a mouse click on a button gives it the focus, but that is not keyboard focus: no tooltip stays behind
      await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
      await page.click('[data-testid=palette-' + order[0] + ']');
      await page.mouse.move(40, 880);
      await sleep(400);
      check(await tip(page) === null, 'a mouse click on the button leaves no tooltip');
    }

    section('part info tooltip on a placed part (mouse)');
    await goto(page, 'gate-1');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    await page.click('[data-testid=palette-NAND]');
    await page.mouse.move(40, 880);
    await sleep(350);
    check(await tip(page) === null, 'no tooltip right after placing with a click (mouse has left)');
    const x1 = await edRect(page, 'comp:X1');
    check(!!x1, 'X1 is on the canvas', x1);
    const cx = center(x1);
    await page.mouse.move(cx.x - 200, cx.y + 120);
    await page.mouse.move(cx.x, cx.y, { steps: 4 });
    check(await tipShown(page), 'hovering the placed NAND shows the tooltip');
    t = await tip(page);
    check(t && t.indexOf('与非门') >= 0 && t.indexOf('NAND 当量 1 · 延迟 1 级') >= 0, 'placed NAND: name, 「NAND 当量 1 · 延迟 1 级」', t);
    tr = await domRect(page, TIP);
    check(inside(tr, 1440, 900) && !overlaps(tr, x1), 'the tooltip does not cover the hovered part', { tr, x1 });
    check(!(cx.x >= tr.x && cx.x <= tr.x + tr.w && cx.y >= tr.y && cx.y <= tr.y + tr.h), 'the tooltip does not cover the cursor');
    await shot(page, 'tip-canvas-nand');
    // moving inside the same part keeps it; leaving hides it
    await page.mouse.move(cx.x + 4, cx.y + 3);
    await sleep(120);
    check(await tip(page) !== null, 'moving within the part keeps the tooltip');
    await page.mouse.move(cx.x, cx.y + 160, { steps: 4 });
    check(await tipGone(page), 'leaving the part hides the tooltip');
    // CR-6: a key press hides it; the next mouse move over the same part brings it back
    await page.mouse.move(cx.x, cx.y, { steps: 3 });
    await tipShown(page);
    await page.keyboard.press('Shift');
    check(await tipGone(page, 500), 'a key press (Shift) hides the tooltip');
    await page.mouse.move(cx.x + 3, cx.y + 2);
    check(await tipShown(page), 'moving a few pixels on the same part shows it again');
    t = await tip(page);
    check(t && t.indexOf('NAND 当量 1 · 延迟 1 级') >= 0, 'and it is the same NAND tooltip', t);
    await page.mouse.move(cx.x, cx.y + 160, { steps: 4 });
    await tipGone(page);
    // a drag hides it and it stays hidden while dragging
    await page.mouse.move(cx.x, cx.y, { steps: 3 });
    await tipShown(page);
    await page.mouse.down();
    check(await tipGone(page, 500), 'pressing the part hides the tooltip');
    await page.mouse.move(cx.x + 60, cx.y + 40, { steps: 5 });
    await sleep(350);
    check(await tip(page) === null, 'no tooltip while dragging the part');
    await page.mouse.up();
    check(await tipShown(page), 'after the drop the tooltip comes back (still hovering the part)');
    const moved = await edRect(page, 'comp:X1');
    tr = await domRect(page, TIP);
    check(!overlaps(tr, moved), 'and it sits next to the part\'s new place', { tr, moved });
    // wheel zoom hides it
    await page.mouse.wheel(0, -120);
    check(await tipGone(page, 500), 'zooming with the wheel hides the tooltip');
    await dbg(page, () => SPICE.UI.debug.editor().fit());
    // wiring from a pin: nothing while the rubber band is out
    const pin = center(await edRect(page, 'pin:X1.Y')), out = center(await edRect(page, 'pin:OUT:Y.P'));
    await page.mouse.move(pin.x, pin.y, { steps: 3 });
    await page.mouse.down();
    await page.mouse.move((pin.x + out.x) / 2, (pin.y + out.y) / 2, { steps: 5 });
    await sleep(350);
    check(await tip(page) === null, 'no tooltip while pulling a wire');
    await page.mouse.move(out.x, out.y, { steps: 3 });
    await page.mouse.up();
    // the level's own switch and lamp: no tooltip
    const inA = center(await edRect(page, 'comp:IN:A'));
    await page.mouse.move(inA.x, inA.y, { steps: 3 });
    await sleep(450);
    check(await tip(page) === null, 'the input switch has no tooltip');
    // deleting the hovered part removes its tooltip
    const now = center(await edRect(page, 'comp:X1'));
    await page.mouse.move(now.x, now.y, { steps: 3 });
    await tipShown(page);
    await page.mouse.click(now.x, now.y);
    await tipShown(page);
    await page.keyboard.press('Delete');
    await sleep(100);
    check(await tip(page) === null && (await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'deleting the hovered part hides its tooltip');
    // 运行测试 with a tooltip up
    check(problems.length === 0, 'tips: no console errors', problems);
  } finally { await ctx.close(); }

  section('part info tooltip, touch (phone 390×844)');
  const P = await openCtx(browser, 390, 844, true, 'tips-phone');
  try {
    const page = P.page;
    await goto(page, 'gate-1');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    const cdp = await P.ctx.newCDPSession(page);
    const nand = await domRect(page, '[data-testid=palette-NAND]');
    const pt = center(nand);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
    // long-press
    await touch('touchStart', [{ x: pt.x, y: pt.y, id: 1 }]);
    await sleep(250);
    check(await tip(page) === null, 'phone: nothing yet after 250 ms of pressing');
    check(await tipShown(page, 1200), 'phone: a long-press on the NAND button shows the tooltip');
    let t = await tip(page);
    check(t && t.indexOf('与非门') >= 0 && t.indexOf('NAND 当量 1 · 延迟 1 级') >= 0, 'phone: the tooltip says 「NAND 当量 1 · 延迟 1 级」', t);
    const tr = await domRect(page, TIP);
    check(inside(tr, 390, 844) && !overlaps(tr, nand), 'phone: the tooltip is inside the screen and clear of the button', { tr, nand });
    await shot(page, 'phone-tip-longpress');
    await touch('touchEnd', []);
    await sleep(250);
    check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'phone: releasing the long-press places nothing');
    check(await tip(page) !== null, 'phone: the tooltip stays readable after the release');
    check(await tipGone(page, 4500), 'phone: it goes away by itself after about 3 s');
    // phone-play-3: the 3 s count from the release, not from when the tooltip appeared
    await touch('touchStart', [{ x: pt.x, y: pt.y, id: 1 }]);
    await sleep(4200);
    check(await tip(page) !== null, 'phone: after holding for 4.2 s the tooltip is still up');
    await touch('touchEnd', []);
    const rel = Date.now();
    await sleep(2000);
    check(await tip(page) !== null, 'phone: 2 s after that release it is still readable');
    check(await tipGone(page, 2500), 'phone: and it goes away about 3 s after the release', Date.now() - rel);
    check(Date.now() - rel >= 2600, 'phone: not earlier than that', Date.now() - rel);
    check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'phone: the long hold placed nothing');
    // a long-press that the browser ends with a plain click (no contextmenu): the click is swallowed once
    await dbg(page, async sel => {
      const b = document.querySelector(sel), r = b.getBoundingClientRect();
      const o = { bubbles: true, cancelable: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: r.left + r.width / 2, clientY: r.top + r.height / 2 };
      b.dispatchEvent(new PointerEvent('pointerdown', o));
      await new Promise(res => setTimeout(res, 600));
      b.dispatchEvent(new PointerEvent('pointerup', o));
      b.click();
    }, '[data-testid=palette-NAND]');
    check(await tip(page) !== null && (await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 0, 'phone: the click that ends a long-press does not place the part');
    // a normal tap still places
    await page.tap('[data-testid=palette-NAND]');
    let c = await dbg(page, () => SPICE.UI.debug.getCircuit());
    check(c.comps.length === 1 && c.comps[0].type === 'NAND', 'phone: a short tap still places the part', c.comps);
    check(await tip(page) === null, 'phone: a short tap shows no tooltip');
    // press, slide away (scrolling the 零件栏), no tooltip and no part
    await touch('touchStart', [{ x: pt.x, y: pt.y, id: 1 }]);
    await sleep(100);
    await touch('touchMove', [{ x: pt.x + 40, y: pt.y + 4, id: 1 }]);
    await sleep(600);
    check(await tip(page) === null, 'phone: sliding the finger off cancels the long-press');
    await touch('touchEnd', []);
    // selecting a placed part shows the same info
    const x1 = await edRect(page, 'comp:X1');
    await page.touchscreen.tap(center(x1).x, center(x1).y);
    check(await tipShown(page, 800), 'phone: tapping a placed part shows its info');
    t = await tip(page);
    const tr2 = await domRect(page, TIP);
    check(t && t.indexOf('NAND 当量 1 · 延迟 1 级') >= 0 && inside(tr2, 390, 844) && !overlaps(tr2, x1), 'phone: placed NAND: cost and delay, next to the part', { t, tr2, x1 });
    await shot(page, 'phone-tip-selected');
    // deselect: a tap on empty board
    const wr = await domRect(page, '[data-testid=canvas]');
    await page.touchscreen.tap(wr.x + wr.w - 30, wr.y + wr.h - 90);
    check(await tipGone(page, 800), 'phone: deselecting hides it');
    await page.touchscreen.tap(center(x1).x, center(x1).y);
    await tipShown(page, 800);
    check(await tipGone(page, 4500), 'phone: or it goes away after about 3 s');
    check((await dbg(page, () => SPICE.UI.debug.getCircuit())).comps.length === 1, 'phone: none of this added or removed parts');
    check(P.problems.length === 0, 'tips-phone: no console errors', P.problems);
  } finally { await P.ctx.close(); }
}

// ---------------------------------------------------------------- 3. run pacing
// Presses 运行测试 with the mouse and records, inside the page, when each row started, when the result
// card was added (done) and when its entrance was over (full: computed opacity 1, read every frame).
// opts.stall = { atRow, ms }: blocks the page for ms when row atRow starts, the way a slow device would.
// opts.css: a style sheet for this run only. opts.lateMs: the click is handled that long after it happened.
async function timedRun(page, id, opts) {
  await goto(page, id);
  await dbg(page, id => SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === id).solution), id);
  await dbg(page, stall => {
    const T = window.__run = { t0: 0, rows: [], done: 0, full: 0, stars: 0, starAt: [], stallEnd: 0, rise: '', marks: 0 };
    const chip = document.querySelector('.run-chip');
    const seen = new Set();
    const mo = new MutationObserver(() => {
      const now = performance.now();
      const m = /(?:测试|第) (\d+) \/ (\d+)/.exec(chip.textContent || '');
      if (m && !seen.has(m[1])) {
        seen.add(m[1]); T.rows.push(now);
        if (stall && +m[1] === stall.atRow) { const end = performance.now() + stall.ms; while (performance.now() < end) { /* busy */ } T.stallEnd = performance.now(); }
      }
      const res = document.querySelector('[data-testid=result-pass]');
      if (res && !T.done && res.getClientRects().length) {
        T.done = now; mo.disconnect();
        T.rise = res.querySelector('.res-card').style.animationDuration || '';
        T.anim0 = getComputedStyle(res.querySelector('.res-card')).animationName;
        T.marks = document.querySelectorAll('.tt tr.pass').length;
        // f5 RV-4: the stars' schedule, read from their animations when the card is added (ui.js lightStars pins
        // them to the document's clock): when each pop starts and ends, on paper. The order of the stars is
        // checked on this, not on the frames in which they were seen: on a busy machine two stars can first be
        // seen done in the same frame.
        T.starPlan = Array.from(res.querySelectorAll('.res-stars svg')).map(s => {
          const a = (s.getAnimations ? s.getAnimations() : [])[0];
          if (!a) return null;
          const tm = a.effect.getComputedTiming(), st = a.startTime == null ? document.timeline.currentTime : a.startTime;
          return { start: st + tm.delay, end: st + tm.endTime };
        });
        const tick = () => {
          const c = document.querySelector('[data-testid=result-pass] .res-card');
          if (!c) return;
          if (+getComputedStyle(c).opacity >= 0.999) { T.full = performance.now(); return; }
          T.rise = c.style.animationDuration || '';
          requestAnimationFrame(tick);
        };
        tick();
        // r4 R-1: the verdict is over when the last star is: every star carries its class (lit / dim) and has
        // reached that class's look (lit: opacity 1 at scale 1; dim: opacity .35 at scale .9), read every frame
        const starDone = s => {
          const lit = s.classList.contains('lit'), dim = s.classList.contains('dim');
          if (!lit && !dim) return false;
          const cs = getComputedStyle(s);
          const m = /matrix\(([-\d.e]+)/.exec(cs.transform || '');
          const sc = m ? +m[1] : 1;
          return Math.abs(+cs.opacity - (lit ? 1 : 0.35)) < 0.002 && Math.abs(sc - (lit ? 1 : 0.9)) < 0.002;
        };
        const tickStars = () => {
          const ss = Array.from(document.querySelectorAll('[data-testid=result-pass] .res-stars svg'));
          if (ss.length !== 3) return;
          const t = performance.now();
          ss.forEach((s, i) => { if (!T.starAt[i] && starDone(s)) T.starAt[i] = t; });
          if (ss.every(starDone)) { T.stars = t; T.lit = ss.filter(s => s.classList.contains('lit')).length; return; }
          T.starAt = T.starAt.map((v, i) => starDone(ss[i]) ? v : 0); // a pop passes through scale 1 on its way up
          requestAnimationFrame(tickStars);
        };
        tickStars();
      }
    });
    mo.observe(document.body, { childList: true, subtree: true, characterData: true });
    document.querySelector('[data-testid=run]').addEventListener('pointerdown', () => { if (!T.t0) T.t0 = performance.now(); }, true);
  }, (opts && opts.stall) || null);
  if (opts && opts.css) await page.addStyleTag({ content: opts.css });
  if (opts && opts.lateMs) {
    // a busy page: the click is handled lateMs after it happened (its time stamp is the press)
    await dbg(page, ms => {
      const ev = new MouseEvent('click', { bubbles: true, cancelable: true });
      window.__run.t0 = ev.timeStamp;
      const end = performance.now() + ms; while (performance.now() < end) { /* busy */ }
      document.querySelector('[data-testid=run]').dispatchEvent(ev);
    }, opts.lateMs);
  } else await page.click('[data-testid=run]');
  const ok = await waitFor(page, () => window.__run.full > 0 && window.__run.stars > 0, null, 8000);
  if (opts && opts.css) await dbg(page, () => { const st = document.head.querySelectorAll('style'); st[st.length - 1].remove(); });
  const T = await dbg(page, () => window.__run);
  const gaps = T.rows.slice(1).map((t, i) => Math.round(t - T.rows[i]));
  return { ok, total: Math.round(T.done - T.t0), full: Math.round(T.full - T.t0), rows: T.rows.length, gaps, min: gaps.length ? Math.min(...gaps) : null, max: gaps.length ? Math.max(...gaps) : null,
    stallEnd: T.stallEnd ? Math.round(T.stallEnd - T.t0) : 0, rise: T.rise, marks: T.marks, anim: T.anim0, wait: Math.round(T.full - T.done),
    // stars: the last star fully lit (ms after the press); starAt: each star; starWait: from the card being added
    stars: Math.round(T.stars - T.t0), starAt: (T.starAt || []).map(t => Math.round(t - T.t0)), starWait: Math.round(T.stars - T.done), lit: T.lit,
    // starPlan: each star's scheduled pop, ms after the card was added (null: no animation)
    starPlan: (T.starPlan || []).map(p => p && { start: Math.round(p.start - T.done), end: Math.round(p.end - T.done) }) };
}
const loadavg = () => { try { return fs.readFileSync('/proc/loadavg', 'utf8').split(' ')[0]; } catch (e) { return '?'; } };
// a timing run, repeated up to 3 times when the machine is busy: the best one counts
async function bestRun(page, id, good) {
  let best = null;
  for (let k = 0; k < 3; k++) {
    const r = await timedRun(page, id);
    if (!best || (r.ok && Math.max(r.full, r.stars) < Math.max(best.full, best.stars)) || !best.ok) best = r;
    console.log('  ' + id + ': result card added after ' + r.total + ' ms, fully shown after ' + r.full + ' ms, last star lit after ' + r.stars + ' ms; ' + r.rows + ' rows, ' + r.min + '–' + r.max + ' ms apart (load ' + loadavg() + ')');
    if (good(r)) return r;
    await sleep(400);
  }
  return best;
}
async function pacing(browser) {
  section('run pacing (no ?fast): result card fully shown within 2 s for any truth table, small tables still step');
  const { ctx, page, problems } = await openCtx(browser, 1440, 900, false, 'pacing');
  try {
    // v1.4 (E3): a table of more than 32 rows with level.showRows lists only those rows and a summary row, and the
    // run steps through the listed rows (runLevel still checks all of them): `shown` is the number of rows stepped
    // Stage editors play their own animation, without a truth table or a row counter.
    const sizes = await dbg(page, () => SPICE.LEVELS.filter(l => l.mode !== 'stage' && Array.isArray(l.tests) && l.tests.length).map(l => ({ id: l.id, rows: l.tests.length,
      shown: l.tests.length > 32 && Array.isArray(l.showRows) && l.showRows.length ? l.showRows.length : l.tests.length })));
    const big = sizes.filter(s => s.rows >= 8);
    check(sizes.find(s => s.id === 'add-3').rows === 16, 'add-3 has 16 rows');
    // CONTRACT §11 (f6 G9 timing; the numbers of this section were 1300 / 1450 / 1700 / 1850 / 1950 before it): rows
    // take min(300, 1200 / rows) ms each, the card is aimed at 1250 ms, its entrance ends by 1500 ms and its last
    // star is fully lit by 1650 ms (r4 R-1: the stars are part of the verdict). STARS = the limit checked here:
    // 1.75 s after the press (the build before f6 lit the last star at 1.80–1.89 s).
    const STARS = 1750;
    check(sizes.every(s => Math.min(300, 1200 / s.rows) * s.rows <= 1200 + 0.5), 'every level: the rows take 1.2 s or less on paper');
    const fine = r => r.ok && r.total <= 1500 && r.full <= 2000 && r.stars <= STARS;
    let r = await bestRun(page, 'add-3', fine);
    check(r.ok && r.rows === 16, 'add-3: all 16 rows stepped and the result card showed', r);
    check(r.total <= 1500, 'add-3 (16 rows): the result card is added about 1.25 s after pressing 运行测试', r.total);
    check(r.full <= 2000, 'add-3 (16 rows): the card is fully shown (opacity 1) within 2.0 s', r.full);
    check(r.stars <= STARS && r.lit === 3, 'add-3 (16 rows): the third star is fully lit within 1.75 s of the press', { stars: r.stars, starAt: r.starAt, lit: r.lit });
    // the order comes from the schedule (the animations' start and end times), not from frame times; the spread is
    // 2 gaps: 0.22 s each with time to spare, about 0.12 s each when the card is added at 1.25 s, less when it is late
    const plan = r.starPlan || [];
    check(plan.length === 3 && plan.every(Boolean) && plan[0].start < plan[1].start && plan[1].start < plan[2].start && plan[0].end < plan[1].end && plan[1].end < plan[2].end
      && (plan[2].end - plan[0].end >= 120 || r.total > 1360), 'add-3: the stars still light one after the other (scheduled in order, first to last at least 0.12 s)', { plan, total: r.total, starAt: r.starAt });
    check(r.total >= 1200, 'add-3: and not rushed either (rows 1.2 s, then the card)', r.total);
    check(r.min >= 40 && r.max <= 160, 'add-3: rows about 75 ms apart', r.gaps);
    await sleep(300);
    await shot(page, 'pacing-add-3-result');
    r = await bestRun(page, 'gate-7', fine);
    check(r.ok && r.rows === 8, 'gate-7: all 8 rows stepped and the result card showed', r);
    check(r.total <= 1500 && r.full <= 2000, 'gate-7 (8 rows): the card is fully shown (opacity 1) within 2.0 s', r);
    check(r.stars <= STARS && r.lit === 3, 'gate-7 (8 rows): the third star is fully lit within 1.75 s of the press', { stars: r.stars, starAt: r.starAt });
    check(r.min >= 100 && r.max <= 250, 'gate-7: rows about 150 ms apart', r.gaps);
    for (const s of big.filter(s => s.id !== 'add-3' && s.id !== 'gate-7')) {
      // (a run on a busy machine that fell behind the clock marks an overdue row without stepping it: run again)
      r = await bestRun(page, s.id, q => fine(q) && q.rows === s.shown);
      check(r.ok && r.rows === s.shown && r.total <= 1500 && r.full <= 2000, s.id + ' (' + s.rows + ' rows' + (s.shown !== s.rows ? ', ' + s.shown + ' shown' : '') + '): every shown row stepped, the card is fully shown within 2.0 s', r);
      check(r.stars <= STARS, s.id + ' (' + s.rows + ' rows): the last star is fully lit within 1.75 s', { stars: r.stars, starAt: r.starAt });
    }
    r = await timedRun(page, 'gate-1');
    console.log('  gate-1: result after ' + r.total + ' ms, fully shown after ' + r.full + ' ms, last star lit after ' + r.stars + ' ms; ' + r.rows + ' rows, ' + r.min + '–' + r.max + ' ms apart');
    check(r.ok && r.rows === 2 && r.min >= 250, 'gate-1 (2 rows) still steps visibly: each row at least 250 ms', r);
    check(r.total >= 2 * 250 + 300 && r.total <= 1500, 'gate-1: rows, then the short pause, then the result', r.total);
    check(r.rise === '' && r.anim === 'rise', 'gate-1: with time to spare the card keeps its plain 0.35 s entrance', { rise: r.rise, anim: r.anim });
    check(r.stars <= STARS && r.starWait >= 600 && r.starAt[2] - r.starAt[0] >= 350, 'gate-1: with time to spare the stars keep their unhurried rhythm (0.22 s apart) and are still over within 1.75 s', { stars: r.stars, starAt: r.starAt, wait: r.starWait });
    r = await bestRun(page, 'gate-2', q => q.ok && q.full <= 2000 && q.stars <= STARS);
    check(r.ok && r.rows === 4 && r.min >= 250 && r.total >= 1200 && r.full <= 2000, 'gate-2 (4 rows): 300 ms rows, a short pause, the card fully shown within 2 s', r);
    check(r.stars <= STARS, 'gate-2 (4 rows): the last star is fully lit within 1.75 s', { stars: r.stars, starAt: r.starAt });
    // mos-1 (2 rows, a switch level)
    r = await bestRun(page, 'mos-1', q => q.ok && q.full <= 2000 && q.stars <= STARS);
    check(r.ok && r.rows === 2 && r.min >= 250 && r.stars <= STARS, 'mos-1 (2 rows): 300 ms rows, and the last star is fully lit within 1.75 s', r);
    // ROB-1 / phone-play-1: a slow device catches up. The page is blocked for 1.7 s when row 2 of add-3 starts:
    // the overdue rows are marked without a repaint each, no closing pause is added. VB-1: the card comes after
    // 1.7 s, too late for an entrance that ends by 1.5 s, so it has none and is fully shown the moment it is added.
    r = await timedRun(page, 'add-3', { stall: { atRow: 2, ms: 1700 } });
    console.log('  add-3 with a 1.7 s stall at row 2: stall over at ' + r.stallEnd + ' ms, card added at ' + r.total + ' ms, fully shown at ' + r.full + ' ms; ' + r.rows + ' rows repainted, entrance animation: ' + r.anim);
    check(r.ok && r.stallEnd >= 1700, 'stalled add-3 run: the page was blocked past 1.7 s and the run still ended', r);
    check(r.rows <= 4, 'stalled run: the overdue rows are not repainted one by one (at most 4 of 16 row repaints)', r.rows);
    check(r.marks === 16, 'stalled run: all 16 rows end up marked as passed', r.marks);
    check(r.total - r.stallEnd <= 110, 'stalled run: the card comes right after the stall, with no fixed pause on top (was 120 ms + 14 row repaints)', r.total - r.stallEnd);
    check(r.anim === 'none' && r.wait <= 5, 'stalled run: the card is added too late for an entrance, so it is shown at once (no animation, opacity 1 when added)', { anim: r.anim, wait: r.wait, rise: r.rise });
    check(r.full <= 2000, 'stalled run: the card is fully shown within 2.0 s all the same', r.full);
    check(r.stars <= 2000 && r.starWait <= 120, 'stalled run: too late for the stars to pop one by one, so they are lit with the card, within 2.0 s', { stars: r.stars, wait: r.starWait });
    // a shorter stall (1.0 s; 1.2 s before f6 G9): the card is on time for a shortened entrance, which still ends by 1.5 s
    for (let k = 0; k < 3; k++) { // a timing run: repeated when the machine is busy
      r = await timedRun(page, 'add-3', { stall: { atRow: 2, ms: 1000 } });
      if (r.ok && r.full <= 2000 && r.anim === 'rise') break;
      console.log('  (1.0 s stall: card added at ' + r.total + ' ms, fully shown at ' + r.full + ' ms, load ' + loadavg() + '; again)');
      await sleep(400);
    }
    console.log('  add-3 with a 1.0 s stall at row 2: card added at ' + r.total + ' ms, fully shown at ' + r.full + ' ms, entrance ' + r.anim + ' ' + r.rise);
    check(r.ok && r.anim === 'rise' && /^\d+ms$/.test(r.rise) && parseInt(r.rise, 10) >= 120 && parseInt(r.rise, 10) < 350, 'a card that is only a little late keeps a shortened entrance (0.12 s or more)', { anim: r.anim, rise: r.rise, total: r.total });
    check(r.full <= 2000, 'and is fully shown within 2.0 s', r.full);
    check(r.stars <= STARS, 'and its last star is fully lit within 1.75 s', { stars: r.stars, starAt: r.starAt });
    // VB-1: an entrance that starts late or runs long (a slow device paints the card's first frame late) is ended
    // 1.5 s after the press. Here the style sheet stretches every entrance to 5 s.
    for (let k = 0; k < 3; k++) {
      r = await timedRun(page, 'add-3', { css: '.res-card { animation-duration:5s !important; }' });
      if (r.ok && r.full <= 2000) break;
      console.log('  (5 s entrance: fully shown at ' + r.full + ' ms, load ' + loadavg() + '; again)');
      await sleep(400);
    }
    console.log('  add-3 with a 5 s entrance animation: card added at ' + r.total + ' ms, fully shown at ' + r.full + ' ms');
    check(r.ok && r.anim === 'rise' && r.full >= 1400 && r.full <= 1800, 'an entrance that would run past 1.5 s is ended there: the card is fully shown within 1.8 s', { anim: r.anim, total: r.total, full: r.full });
    // VB-1: the clock starts at the press, not when the page gets round to handling it (300 ms later here)
    for (let k = 0; k < 3; k++) {
      r = await timedRun(page, 'add-3', { lateMs: 300 });
      if (r.ok && r.total <= 1400 && r.full <= 2000 && r.stars <= STARS) break;
      console.log('  (late click: card added at ' + r.total + ' ms, fully shown at ' + r.full + ' ms, load ' + loadavg() + '; again)');
      await sleep(400);
    }
    console.log('  add-3, click handled 300 ms late: card added ' + r.total + ' ms after the press, fully shown after ' + r.full + ' ms; ' + r.rows + ' row repaints');
    check(r.ok && r.marks === 16 && r.total >= 1200 && r.total <= 1400, 'a click handled 300 ms late: the card is still added about 1.25 s after the press itself', r.total);
    check(r.full <= 2000, 'and is fully shown within 2.0 s of the press', r.full);
    check(r.stars <= STARS, 'and its last star is fully lit within 1.75 s of the press', { stars: r.stars, starAt: r.starAt });
    // a failing 16-row run stops at the failing row with the fail card, quickly
    await goto(page, 'add-3');
    await dbg(page, () => SPICE.UI.debug.setCircuit({ comps: [], wires: [] }));
    const t0 = Date.now();
    await page.click('[data-testid=run]');
    const failed = await waitFor(page, () => { const f = document.querySelector('[data-testid=fail-message]'); return f && !f.hidden; }, null, 4000);
    check(failed && Date.now() - t0 <= 2000, 'add-3 with an empty board: the fail card shows within 2 s', Date.now() - t0);
    check(problems.length === 0, 'pacing: no console errors', problems);
  } finally { await ctx.close(); }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' (run: node build.js)'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  try {
    const want = n => !ONLY || ONLY === n;
    if (want('hints')) await hints(browser);
    if (want('formulas')) await formulas(browser);
    if (want('tips')) await partTips(browser);
    if (want('pacing')) await pacing(browser);
  } catch (e) {
    failed++; failures.push('exception: ' + (e && e.stack || e));
    console.log('  FAIL exception: ' + (e && e.stack || e));
  } finally { await browser.close(); }
  console.log('\n' + (failed ? 'FAILED' : 'PASSED') + ': ' + passed + ' checks passed, ' + failed + ' failed');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})();
