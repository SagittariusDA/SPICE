#!/usr/bin/env node
// SPICE：静电纪元 — v1.7 browser checks for the milestone of the tier SPICE (docs/DESIGN-v16-analog.md §5.10): the last page
// 「作业结束」 (src/listing.js) and 「复制整份网表」.
//   node build.js && node tests/e2e-v17-listing.js      (-v lists every check; --shots DIR writes pictures)
// The copied deck is run by ngspice where one is installed: the same period as the game's.
// Standalone Playwright script like tests/e2e.js: exits non-zero when any check fails.
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { spawnSync } = require('child_process');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const VERBOSE = process.argv.includes('-v');
const SHOTS = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : null;
let passed = 0, failed = 0;
function check(cond, msg, extra) {
  if (cond) { passed++; if (VERBOSE) console.log('  ok   ' + msg); return true; }
  failed++;
  console.log('  FAIL ' + msg + (extra !== undefined ? '  → ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : ''));
  return false;
}
const section = (name) => console.log('\n# ' + name);
const T = (id) => '[data-testid="' + id + '"]';
const problems = [];
const shot = async (page, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await page.screenshot({ path: path.join(SHOTS, name + '.png') }); } };

// a save with every main level passed up to `last` (left out itself), the reference circuits on the boards, every scene seen
function makeSave(last) {
  const M = SPICE.MAIN_LEVELS, at = M.findIndex((l) => l.id === last), s = { version: 1, done: {}, circuits: {}, seen: {}, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
  M.forEach((l, i) => {
    if (i <= at) s.circuits[l.id] = l.solution;
    if (i < at) { const r = SPICE.runLevel(l, l.solution); s.done[l.id] = { stars: r.stars, metrics: r.metrics }; }
    s.seen['tut:' + l.id] = true; s.seen['lvl:' + l.id + ':before'] = true; s.seen['lvl:' + l.id + ':after'] = true;
  });
  s.seen.prologue = true;
  delete s.seen['lvl:' + last + ':after'];
  SPICE.TIERS.forEach((t) => { s.seen['tier:' + t.id + ':intro'] = true; s.seen['tier:' + t.id + ':outro'] = true; });
  delete s.seen['tier:spi:outro'];
  return s;
}
async function open(browser, size, opts) {
  opts = opts || {};
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: size.w, height: size.h }, deviceScaleFactor: SHOTS ? 2 : 1, hasTouch: !!size.touch, isMobile: !!size.touch, reducedMotion: opts.still ? 'reduce' : 'no-preference', permissions: opts.noClipboard ? [] : ['clipboard-read', 'clipboard-write'] });
  const page = await ctx.newPage(), label = size.w + 'x' + size.h;
  page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && /\[SPICE\.UI\]/.test(m.text()))) problems.push(label + ': ' + m.text()); });
  page.on('pageerror', (e) => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', (r) => { if (!/^(file|data|blob):/.test(r.url())) problems.push(label + ' network request: ' + r.url()); });
  await page.goto(pathToFileURL(DIST).href + (opts.query || ''));
  await page.waitForSelector(T('title-screen'));
  const save = await page.evaluate(makeSave, 'spi-5');
  if (opts.done) { save.done['spi-5'] = { stars: 3, metrics: { parts: 4, power: 0.000913 } }; }
  await page.evaluate((s) => localStorage.setItem('spice.save.v1', JSON.stringify(s)), save);
  await page.reload();
  await page.waitForSelector(T('title-screen'));
  return { ctx, page };
}
const enter = async (page) => {
  await page.evaluate(() => SPICE.UI.debug.gotoLevel('spi-5'));
  await page.waitForSelector(T('run'));
};
const pass = async (page) => {
  await page.click(T('run'));
  await page.waitForSelector(T('result-pass'), { timeout: 5000 });
};
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('spice.save.v1')));
const lines = (page) => page.$$eval(T('listing') + ' .lst-line', (els) => els.map((e) => ({ kind: e.className.split(' ')[1], shown: !e.hidden && e.offsetHeight > 0, text: e.innerText.replace(/\s+/g, ' ').trim() })));

async function listing(browser, size, name) {
  section('作业结束 · ' + name);
  const { ctx, page } = await open(browser, size);
  await enter(page); await pass(page);
  // timed in the page: from the press to the last line
  await page.evaluate(() => {
    const t0 = performance.now(), look = () => { const el = document.querySelector('[data-testid="listing"].is-done'); if (el) window.printedMs = Math.round(performance.now() - t0); else requestAnimationFrame(look); };
    look();
  });
  await page.click(T('next'));
  await page.waitForSelector(T('listing'), { timeout: 3000 });
  const early = await lines(page);
  check(early.filter((l) => l.shown).length < early.length, 'the page is printed line by line', early.filter((l) => l.shown).length + ' of ' + early.length + ' at once');
  check((await page.innerText(T('listing-go'))).trim() === '点一下跳过', 'while it prints: 点一下跳过');
  await page.waitForTimeout(700); await shot(page, name + '-1-printing');
  await page.waitForFunction(() => document.querySelector('[data-testid="listing"]').classList.contains('is-done'), null, { timeout: 5000 });
  const ms = await (await page.waitForFunction(() => window.printedMs, null, { timeout: 3000 })).jsonValue();
  check(ms >= 1500 && ms < (SHOTS ? 4000 : 2600), 'printed in about 2 s', ms + ' ms');      // taking a picture stops the page for a moment
  await page.waitForTimeout(450); await shot(page, name + '-2-done');
  const all = await lines(page);
  check(all.every((l) => l.shown), 'every line is there');
  const jobs = all.filter((l) => l.kind === 'job');
  check(jobs.length === 11 && jobs[0].text === 'CANCER 01 分压器 925 µW' && jobs[10].text === 'SPICE 05 自己的时钟 913 µW', 'eleven levels with their power', jobs.map((j) => j.text));
  check(all[0].text === '作业结束' && all[all.length - 2].text === 'JOB CONCLUDED' && /^TOTAL JOB TIME \d+\.\d\d s$/.test(all[all.length - 1].text), 'title, JOB CONCLUDED and TOTAL JOB TIME', [all[0].text, all[all.length - 2].text, all[all.length - 1].text]);
  const box = await page.evaluate(() => {
    const q = (s) => document.querySelector('[data-testid="listing"] ' + s).getBoundingClientRect(), p = q('.lst-paper'), first = q('.lst-line'), last = q('.lst-line.time'), out = q('.lst-out');
    const cut = [...document.querySelectorAll('.lst-line')].filter((l) => l.scrollWidth > l.clientWidth + 1 || [...l.children].some((c) => c.scrollWidth > c.clientWidth + 1)).map((l) => l.innerText);
    return { w: innerWidth, h: innerHeight, left: p.left, right: p.right, top: first.top, bottom: last.bottom, out: out.top, cut };
  });
  check(box.left >= 0 && box.right <= box.w && box.bottom <= box.out + 1, 'the paper stands inside the screen, above the button', box);
  if (size.h >= 360) check(box.top >= 0, 'all lines fit on the screen', box);
  check(!box.cut.length, 'no line is cut', box.cut);
  const hud = await page.evaluate(() => {
    const p = document.querySelector('.lst-paper').getBoundingClientRect();
    return [...document.querySelectorAll('.hud button')].filter((b) => { const r = b.getBoundingClientRect(); return b.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && r.left < p.right && r.right > p.left && r.top < p.bottom && r.bottom > p.top; }).length;
  });
  check(hud === 0, 'no button of the HUD stands on the paper', hud);
  check((await page.innerText(T('listing-go'))).trim() === '点一下继续', 'afterwards: 点一下继续');
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.testid) === 'listing-go', 'the button has the focus');
  await page.mouse.click(size.w / 2, size.h / 3);                       // anywhere on the page
  await page.waitForSelector(T('listing'), { state: 'detached' });
  await page.waitForSelector(T('dialogue'), { timeout: 3000 });
  check(await page.textContent('.dlg-text') === await page.evaluate(() => SPICE.LEVEL_STORY['spi-5'].dialogueAfter[0].text), 'the closing scene follows the page');
  check((await saved(page)).seen['listing:spi-5'] === true, 'the save knows that it was shown');
  while (await page.$(T('dialogue'))) { await page.click(T('dialogue-next')); await page.waitForTimeout(60); }
  await page.waitForFunction(() => SPICE.UI.debug.state().level === 'cpu-1' && !SPICE.Transition.active(), null, { timeout: 5000 });
  check(!await page.$(T('end-card')), 'the processor follows SPICE, without an end card');
  await enter(page); await pass(page);
  await page.click(T('next'));
  await page.waitForTimeout(400);
  check(!(await page.$(T('listing'))), 'the second time it is not shown');
  await ctx.close();
}

async function skipping(browser) {
  section('作业结束 · tap, keys, no motion, closed page');
  let { ctx, page } = await open(browser, { w: 1440, h: 900 });
  await enter(page); await pass(page); await page.click(T('next'));
  await page.waitForSelector(T('listing'));
  await page.mouse.click(300, 300);
  let all = await lines(page);
  check(all.every((l) => l.shown) && !!(await page.$(T('listing'))), 'the first tap prints the rest at once, the page stays');
  await page.keyboard.press('Tab');
  check(await page.evaluate(() => document.activeElement && document.activeElement.dataset.testid) === 'listing-go', 'Tab stays inside the page');
  await page.keyboard.press('Enter');
  await page.waitForSelector(T('listing'), { state: 'detached', timeout: 2000 });
  check(true, 'Enter goes on');
  await ctx.close();

  ({ ctx, page } = await open(browser, { w: 1440, h: 900 }));
  await enter(page); await pass(page); await page.click(T('next'));
  await page.waitForSelector(T('listing'));
  await page.keyboard.press('Escape');
  await page.waitForSelector(T('listing'), { state: 'detached', timeout: 2000 });
  check(true, 'Esc leaves it out');
  await ctx.close();

  ({ ctx, page } = await open(browser, { w: 1440, h: 900 }, { still: true }));
  await enter(page); await pass(page); await page.click(T('next'));
  await page.waitForSelector(T('listing'));
  all = await lines(page);
  check(all.every((l) => l.shown), 'prefers-reduced-motion: the whole page at once');
  await ctx.close();

  // the page was closed on the result card of the last analog level: 「继续游戏」 plays what was missed
  ({ ctx, page } = await open(browser, { w: 1440, h: 900 }, { done: true }));
  await page.click(T('start'));
  await page.waitForSelector(T('listing'), { timeout: 4000 });
  check(true, '「继续游戏」 after a closed page shows it');
  await ctx.close();

  for (const q of ['?nostory=1', '?fast=1']) {
    ({ ctx, page } = await open(browser, { w: 1440, h: 900 }, { query: q }));
    await enter(page); await pass(page); await page.click(T('next'));
    await page.waitForTimeout(400);
    check(!(await page.$(T('listing'))), q + ': no page');
    await ctx.close();
  }
}

function ngspice(deck) {
  if (spawnSync('which', ['ngspice']).status !== 0) return null;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-deck-')), f = path.join(dir, 'deck.cir');
  fs.writeFileSync(f, deck);
  const r = spawnSync('ngspice', ['-b', f], { encoding: 'utf8', timeout: 60000 });
  fs.rmSync(dir, { recursive: true, force: true });
  return r.stdout + r.stderr;
}
async function copying(browser) {
  section('复制整份网表');
  for (const [noClipboard, size] of [[false, { w: 1440, h: 900 }], [true, { w: 1440, h: 900 }], [false, { w: 390, h: 844, touch: true }]]) {
    const name = size.w + (noClipboard ? ', no clipboard API' : '');
    const { ctx, page } = await open(browser, size, { query: '?nostory=1' });
    if (noClipboard) await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      window.copied = null;
      document.addEventListener('copy', () => { window.copied = document.activeElement.value; });
    });
    await enter(page);
    if (size.touch) await page.click('.tab-net');
    await page.click(T('copy-deck'));
    await page.waitForSelector(T('netlist-status') + '.ok', { timeout: 2000 });
    check((await page.innerText(T('netlist-status'))).trim() === '已经复制好了。存成 .cir 文件，真正的 SPICE 也能运行。', name + ': the status line says so', await page.innerText(T('netlist-status')));
    await shot(page, 'copy-' + size.w + (noClipboard ? '-old' : ''));
    const text = noClipboard ? await page.evaluate(() => window.copied) : await page.evaluate(() => navigator.clipboard.readText());
    const want = await page.evaluate(() => { const l = SPICE.LEVELS.find((x) => x.id === 'spi-5'), n = SPICE.toNetlist(l, l.solution); return [n.header, n.body, n.footer].join('\n') + '\n'; });
    check(text.replace(/\r\n/g, '\n') === want, name + ': the clipboard holds the whole deck', { got: String(text).slice(0, 80), want: want.slice(0, 80) });
    if (!noClipboard && !size.touch) {
      const out = ngspice(text);
      if (out == null) console.log('  (no ngspice on this machine: the deck was not run)');
      else {
        const m = /period\s*=\s*([\d.e+-]+)/i.exec(out), mine = await page.evaluate(() => { const l = SPICE.LEVELS.find((x) => x.id === 'spi-5'); return SPICE.runLevel(l, l.solution).measures.CLK.period; });
        check(!!m && Math.abs(Number(m[1]) / mine - 1) < 0.01, 'a real SPICE runs it and measures the same period', { ngspice: m && m[1], game: mine, tail: m ? '' : out.slice(-300) });
      }
    }
    await ctx.close();
  }
  // no button on a level of ones and zeros: its netlist needs the chips' insides
  const { ctx, page } = await open(browser, { w: 1440, h: 900 }, { query: '?nostory=1' });
  await page.evaluate(() => SPICE.UI.debug.gotoLevel('gate-1'));
  await page.waitForSelector(T('run'));
  check(!(await page.$(T('copy-deck'))), 'gate-1 has no such button');
  await ctx.close();
}

(async () => {
  const browser = await chromium.launch();
  try {
    await Promise.all([
      listing(browser, { w: 1440, h: 900 }, 'desktop'),
      listing(browser, { w: 390, h: 844, touch: true }, 'phone'),
      listing(browser, { w: 844, h: 390, touch: true }, 'phone on its side'),
    ]);
    await skipping(browser);
    await copying(browser);
  } finally { await browser.close(); }
  problems.forEach((p) => check(false, p));
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
