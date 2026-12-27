// Browser checks for the game's languages (docs/CONTRACT.md §14, src/i18n.js).
//  1. the shipped language packs on mobile, and a separate build with only Chinese;
//  2. a build with the sample of tests/fixtures/i18n/ (29 English strings): the list of 设置 by native names, a
//     switch without a reload on every kind of screen, Chinese for what the sample lacks, the choice after a
//     reload, the browser's language at the first start, <html lang>, ?lang=;
//  3. the pseudo language (?lang=xx-pseudo) on every screen at 1440×900, 390×844 and 844×390: no Chinese left
//     on screen, no text cut off or outside the window.
// Standalone Playwright script like tests/e2e.js:
//   node build.js && node tests/e2e-i18n.js [-v]
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const DIST_ZH = path.join(ROOT, 'dist', 'SPICE-i18n-zh-test.html');
const DIST_EN = path.join(ROOT, 'dist', 'SPICE-i18n-test.html');
const FIX_DIR = path.join(__dirname, 'fixtures', 'i18n');
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
const EN = JSON.parse(fs.readFileSync(path.join(FIX_DIR, 'en.json'), 'utf8')).strings;
const HAN = /[\u3400-\u9fff]/;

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
async function shot(page, name) {
  const p = path.join(SHOTS, 'i18n-' + name + '.png');
  await page.screenshot({ path: p });
  if (VERBOSE) console.log('  shot ' + path.relative(ROOT, p));
}
function watch(page, label) {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error' || (m.type() === 'warning' && /SPICE\.I18N/.test(m.text()))) problems.push(label + ' console: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) problems.push(label + ' network request: ' + r.url()); });
  return problems;
}
const T = id => '[data-testid=' + id + ']';
const url = (dist, q) => pathToFileURL(dist).href + (q ? '?' + q : '');
const ready = page => page.waitForFunction(() => window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.I18N && document.querySelector('[data-testid]'));
const text = (page, sel) => page.evaluate((s) => { const n = document.querySelector(s); return n ? n.textContent.trim() : null; }, sel);
const state = page => page.evaluate(() => SPICE.UI.debug.state());
const htmlLang = page => page.evaluate(() => document.documentElement.lang);
const stored = page => page.evaluate(() => localStorage.getItem('spice.lang.v1'));
async function open(page, dist, q, opts) {
  await page.goto(url(dist, q));
  if (opts && (opts.clear || opts.save !== undefined || opts.lang !== undefined)) {
    await page.evaluate((o) => {
      if (o.clear) localStorage.clear();
      if (o.save !== undefined) { if (o.save) localStorage.setItem('spice.save.v1', JSON.stringify(o.save)); else localStorage.removeItem('spice.save.v1'); }
      if (o.lang !== undefined) { if (o.lang) localStorage.setItem('spice.lang.v1', o.lang); else localStorage.removeItem('spice.lang.v1'); }
    }, opts);
    await page.goto(url(dist, q));
  }
  await ready(page);
  await sleep(150);
}
function fullSave(levels) {
  const save = { version: 1, done: {}, circuits: {}, seen: {}, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
  levels.forEach(id => { save.done[id] = { stars: 3, metrics: {} }; save.seen['lvl:' + id + ':before'] = true; save.seen['lvl:' + id + ':after'] = true; save.seen['tut:' + id] = true; });
  ['mos', 'gate', 'adder'].forEach(t => { save.seen['tier:' + t + ':intro'] = true; save.seen['tier:' + t + ':outro'] = true; });
  save.seen.prologue = true; save.seen.epilogue = true;
  return save;
}

async function bundled(browser) {
  section('the shipped languages in the offline file');
  const game = require('../build.js').assemble();
  const { packs } = require('../tools/i18n.js').loadPacks(game);
  const ids = ['zh-CN', ...Object.keys(packs)];
  const translated = (id, k) => packs[id]?.strings[k] || game.I18N.zh(k);
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, locale: 'es-MX', offline: true });
  const page = await ctx.newPage();
  const problems = watch(page, 'bundled');
  try {
    await open(page, DIST, 'fast=1&nostory=1&unlockall=1');
    check(await htmlLang(page) === 'es' && await stored(page) === null, 'es-MX selects Spanish without storing a choice');
    check(await text(page, T('start')) === translated('es', 'ui.title.start'), 'the Spanish title screen uses the shipped translation');
    await page.click(T('open-settings'));
    const select = page.locator(T('settings-lang'));
    const opts = await select.evaluate(s => Array.from(s.options, o => [o.value, o.lang, o.text]));
    check(opts.length === ids.length && opts[0][0] === 'zh-CN' && ids.every(id =>
      opts.some(([v, lang, label]) => id === v && lang === v && label === (packs[v]?.name || '简体中文'))),
      'the picker offers all and only the shipped languages under their own names', opts);
    await page.click(T('settings-close'));

    await page.evaluate(async () => {
      const d = SPICE.UI.debug;
      await d.gotoLevel('gate-3');
      d.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-3').wrong[0].circuit);
    });
    await page.waitForSelector(T('level-screen'));
    const board = () => page.evaluate(() => JSON.stringify(SPICE.UI.debug.getCircuit()));
    const before = await board();
    await page.click(T('open-settings'));
    for (const id of ids) {
      await select.selectOption(id);
      const st = await state(page);
      check(st.settings && st.lang === id && await htmlLang(page) === id && await select.inputValue() === id,
        id + ' is applied with settings still open');
      check(await text(page, T('settings') + ' h2') === translated(id, 'ui.settings.title') &&
        await text(page, T('settings-lang-sec') + ' p') === translated(id, 'ui.settings.langDesc'), id + ' settings use the right translations');
      check(st.level === 'gate-3' && (await text(page, T('level-screen') + ' h1')).includes(translated(id, 'level.gate-3.title')) &&
        await page.getAttribute(T('run'), 'aria-label') === translated(id, 'ui.tool.run'), id + ' updates both level and controls');
      check(await board() === before && await stored(page) === id, id + ' is remembered and preserves the circuit');
      const width = await select.evaluate(el => {
        const cs = getComputedStyle(el), ctx = document.createElement('canvas').getContext('2d');
        ctx.font = cs.font;
        return { need: ctx.measureText(el.selectedOptions[0].text).width,
          have: el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight) };
      });
      check(width.need <= width.have + 1, id + ' fits the mobile language picker', width);
    }
    // The Turkish and Thai packs first shipped with adder and gate exercises only.
    // Check a new pack, both expansions and the original translated chapters.
    await page.click(T('settings-close'));
    await page.evaluate(() => SPICE.UI.debug.gotoLevel('add-1'));
    await page.click(T('open-settings'));
    const adder = await board();
    for (const id of ['id', 'th', 'tr', 'vi', 'it', 'hi']) {
      await select.selectOption(id);
      const title = packs[id].strings['level.add-1.title'];
      check(title && (await text(page, T('level-screen') + ' h1')).includes(title) &&
        await page.evaluate(() => SPICE.LEVELS.find(l => l.id === 'add-1').goal) === packs[id].strings['level.add-1.goal'],
        id + ' displays the translated adder title and goal');
      check(await board() === adder, id + ' keeps the adder on screen');
    }
    for (const id of ['hi', 'tr', 'th']) {
      await select.selectOption(id);
      const goal = await page.evaluate(() => SPICE.LEVELS.find(l => l.id === 'mod-5').goal);
      check(goal && goal === packs[id].strings['level.mod-5.goal'], id + ' translates the final task');
    }
    await select.selectOption('pt-BR');
    await page.reload();
    await ready(page);
    check(await htmlLang(page) === 'pt-BR' && await stored(page) === 'pt-BR', 'a saved regional language wins over the browser locale after reload');
    // The ROM editor and the cache timeline leave only a few lines for
    // their instructions. Check the actual targets after the bubble settles.
    await page.setViewportSize({ width: 375, height: 553 });
    for (const lang of ['fr', 'hi', 'th', 'tr']) {
      // Closing a tutorial marks that level as seen. Start each language
      // with a fresh test save so every guide runs on its first visit.
      await open(page, DIST, 'fast=1&nostory=1&unlockall=1&lang=' + lang, { save: null });
      check(await htmlLang(page) === lang, lang + ' is active for the tutorial');
      for (const [level, step] of [['cpu-2', 5], ['mc-2', 4]]) {
        await page.evaluate(id => SPICE.UI.debug.gotoLevel(id, { tutorial: true }), level);
        for (let n = 1; n < step; n++) await page.click(T('tutorial-next'));
        await sleep(400);
        const guide = await page.evaluate(async () => {
          const bubble = document.querySelector('[data-testid=tutorial]');
          const b = bubble.getBoundingClientRect(), txt = bubble.querySelector('.txt');
          const covered = ['[data-testid=goal-chip]', '.tut-ring', '.toolbar'].filter(s => {
            const r = document.querySelector(s)?.getBoundingClientRect();
            return r?.width && r.height && b.left < r.right - 1 && b.right > r.left + 1 && b.top < r.bottom - 1 && b.bottom > r.top + 1;
          });
          txt.scrollTop = txt.scrollHeight;
          await new Promise(resolve => setTimeout(resolve, 300));
          return { step: SPICE.UI.debug.state().tutorial.index + 1, covered,
            visible: !!txt.clientHeight && txt.scrollHeight - txt.clientHeight - txt.scrollTop <= 1 };
        });
        check(guide.step === step && guide.visible && !guide.covered.length,
          lang + ' ' + level + ' keeps the target clear and the last line of the instruction reachable', guide);
        await page.click(T('tutorial-skip'));
      }
    }
    // A long brief and a five-line instruction used to make the guide
    // cover the goal when the last truth-table row was near the scroll limit.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      SPICE.UI.debug.setLanguage('ru');
      SPICE.UI.debug.gotoLevel('gate-7', { tutorial: true });
    });
    await sleep(450);
    const truth = await page.evaluate(() => {
      const rect = s => document.querySelector(s).getBoundingClientRect();
      const b = rect('.tut-bubble'), info = rect('.p-info .scroll');
      const rows = Array.from(document.querySelectorAll('.truth .tt tbody tr'), e => e.getBoundingClientRect());
      return { clear: ['.brief', '.goal'].every(s => rect(s).bottom <= b.top + 1),
        visible: rows.filter(r => r.top >= info.top - 1 && r.bottom <= Math.min(info.bottom, b.top) + 1).length };
    });
    check(truth.clear && truth.visible === 8, 'Russian instructions leave the goal and all eight truth rows clear', truth);
    check(problems.length === 0, 'no errors, language warnings or network requests with the shipped packs', problems);
  } finally { await ctx.close(); }
}

// A build with no extra languages.
async function chineseOnly(browser) {
  section('Chinese-only build');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'en-US' });
  const page = await ctx.newPage();
  const problems = watch(page, 'zh');
  try {
    await open(page, DIST_ZH, 'fast=1', { clear: true });
    const langs = await page.evaluate(() => SPICE.I18N.languages());
    const only = langs.length === 1;
    check(langs[0].id === 'zh-CN' && langs[0].name === '简体中文', 'Chinese is the first language of the build', langs);
    check(only, 'the standalone Chinese fixture has no extra packs');
    if (only) {
      check((await state(page)).lang === 'zh-CN', 'an English browser gets Chinese when the build has nothing else');
      check(await htmlLang(page) === 'zh-CN', '<html lang> is zh-CN', await htmlLang(page));
      check(await page.title() === 'SPICE', 'the page title is SPICE', await page.title());
      check(await text(page, T('start')) === '开始游戏', 'the title screen is Chinese', await text(page, T('start')));
      check(await stored(page) === null, 'nothing is stored about the language');
      await page.click(T('open-settings'));
      await page.waitForSelector(T('settings'));
      const sec = await page.evaluate(() => {
        const s = document.querySelector('[data-testid=settings-lang-sec]'), sel = document.querySelector('[data-testid=settings-lang]');
        return s && sel ? { first: s === s.parentElement.firstElementChild, text: s.textContent, opts: [...sel.options].map(o => o.value + '=' + o.textContent), value: sel.value } : null;
      });
      check(sec && sec.first, '设置 has the 语言 section, first', sec);
      check(sec && sec.opts.join() === 'zh-CN=简体中文' && sec.value === 'zh-CN', 'its list holds 简体中文 alone', sec && sec.opts);
      check(sec && /语言/.test(sec.text) && /Language/.test(sec.text), 'the section is named 语言 and Language', sec && sec.text);
      check(sec && /现在只有简体中文/.test(sec.text), 'it shows the language currently available', sec && sec.text);
      await shot(page, 'zh-settings');
      await page.click(T('settings-close'));
      await page.click(T('open-manual'));
      await page.waitForSelector(T('manual'));
      check(await page.$(T('manual-lang')) === null, '游戏说明 does not mention languages while there is one');
      await page.click(T('manual-close'));
      // ?lang= of a language the build lacks is Chinese
      await open(page, DIST_ZH, 'fast=1&lang=en');
      check((await state(page)).lang === 'zh-CN', '?lang=en without an English file is Chinese');
      // a stored choice of a language the build no longer has is Chinese too (and stays stored for a later build)
      await open(page, DIST_ZH, 'fast=1', { lang: 'en' });
      check((await state(page)).lang === 'zh-CN' && await text(page, T('start')) === '开始游戏', 'a stored language the build lacks is Chinese');
    }
    check(problems.length === 0, 'no console errors, no I18N warnings, no network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------------------------------------- 2. the sample
async function firstStart(browser) {
  section('the first start follows the browser\'s language');
  const cases = [
    ['en-US', 'en', 'an English browser gets English'],
    ['en-GB', 'en', 'en-GB gets English'],
    ['zh-CN', 'zh-CN', 'a Chinese browser gets Chinese'],
    ['zh-TW', 'zh-CN', 'a Traditional Chinese browser gets Chinese (no 繁體 file), not English'],
    ['fr-FR', 'zh-CN', 'a French browser gets Chinese (no French file)'],
  ];
  for (const [locale, want, msg] of cases) {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale });
    const page = await ctx.newPage();
    try {
      await open(page, DIST_EN, 'fast=1', { clear: true });
      const st = await state(page);
      check(st.lang === want, msg, st.lang);
      check(await htmlLang(page) === want, locale + ': <html lang> is ' + want, await htmlLang(page));
      check(await stored(page) === null, locale + ': the automatic choice is not stored');
    } finally { await ctx.close(); }
  }
  // the order of navigator.languages counts
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'de-DE' });
  await ctx.addInitScript(() => { Object.defineProperty(navigator, 'languages', { get: () => ['de-DE', 'de', 'en-US', 'zh-CN'] }); });
  const page = await ctx.newPage();
  try {
    await open(page, DIST_EN, 'fast=1', { clear: true });
    check((await state(page)).lang === 'en', 'de, en, zh in the browser: the first one the build has (English)', (await state(page)).lang);
  } finally { await ctx.close(); }
}

async function sample(browser) {
  section('the sample language: list, switch without a reload, fallback, persistence');
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, locale: 'zh-CN' });
  const page = await ctx.newPage();
  const problems = watch(page, 'en');
  try {
    await open(page, DIST_EN, 'fast=1&unlockall=1', { clear: true });
    const levels = await page.evaluate(() => SPICE.LEVELS.map(l => l.id));
    check((await state(page)).lang === 'zh-CN', 'starts in Chinese (Chinese browser)');
    const zhStart = await text(page, T('start'));

    // --- the list
    await page.click(T('open-settings'));
    await page.waitForSelector(T('settings'));
    const opts = await page.evaluate(() => [...document.querySelector('[data-testid=settings-lang]').options].map(o => ({ v: o.value, t: o.textContent, lang: o.lang, sel: o.selected })));
    check(opts.map(o => o.v + '=' + o.t).join() === 'zh-CN=简体中文,en=English', 'the list: 简体中文, English — each in its own language', opts);
    check(opts.every(o => o.lang === o.v), 'each name carries its lang attribute', opts);
    check(opts[0].sel, 'the current language is selected');
    check(!opts.some(o => /pseudo/i.test(o.v + o.t)), 'the test language is not in the list');
    check(/立即切换/.test(await text(page, T('settings-lang-sec'))), 'the section explains what the choice does');
    check(await page.evaluate(() => !document.querySelector('[data-testid=settings] input[type=file], [data-testid=settings] textarea, [data-testid=settings] [contenteditable]')), '设置 has no way to type or load a text');

    // --- switch: at once, 设置 stays open, in English where the sample has it
    const saveBefore = await page.evaluate(() => localStorage.getItem('spice.save.v1'));
    await page.selectOption(T('settings-lang'), 'en');
    await sleep(200);
    let st = await state(page);
    check(st.lang === 'en', 'picking English sets the language', st.lang);
    check(st.settings, '设置 is still open after the switch');
    check(await text(page, T('settings') + ' h2') === EN['ui.settings.title'], 'its title is now “Settings”', await text(page, T('settings') + ' h2'));
    check(await page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-testid')) === 'settings-lang', 'the keyboard focus is back on the list');
    check(await page.evaluate(() => document.querySelector('[data-testid=settings-lang]').value) === 'en', 'the list shows English');
    const secText = await text(page, T('settings-lang-sec'));
    check(/^Language/.test(secText) && !/Language\s*Language/.test(secText), 'the section is named “Language” once', secText);
    check(/文字速度|Text speed/.test(await text(page, T('settings'))), 'the rest of 设置 is there');
    check(await text(page, T('settings') + ' .set-sec:has([data-testid=text-speed-normal]) h3') === EN['ui.settings.speed'], '“Text speed” is English');
    check(HAN.test(await text(page, T('settings') + ' .set-sec:has([data-testid=text-speed-normal]) .set-desc')), 'what the sample lacks is Chinese (the description under it)');
    check(await htmlLang(page) === 'en', '<html lang> is en', await htmlLang(page));
    check(await page.title() === 'SPICE', 'switching languages preserves the title SPICE', await page.title());
    check(await stored(page) === 'en', 'the choice is stored as spice.lang.v1');
    check(await page.evaluate(() => localStorage.getItem('spice.save.v1')) === saveBefore, 'the save is not touched');
    await shot(page, 'en-settings');
    await page.click(T('settings-close'));
    check(await text(page, T('start')) === EN['ui.title.start'], 'the title screen behind is English: “Start game”', await text(page, T('start')));
    check(!await page.$('.subtitle') && await page.getAttribute('.logo', 'aria-label') === 'SPICE', 'the game logo stands alone in every language');
    check(/^Start from a single transistor/.test(await text(page, '.tagline b')), 'the bold half of the tagline is bold and English', await text(page, '.tagline b'));
    check(HAN.test(await text(page, '.tagline')), 'the other half of the tagline (not in the sample) is Chinese');
    check(await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--font-ui').indexOf('system-ui') === 0 || /^\s*system-ui/.test(getComputedStyle(document.documentElement).getPropertyValue('--font-ui'))), 'the font stack is the one for Latin text');
    await shot(page, 'en-title');

    // --- after a reload, and with a browser in another language
    await open(page, DIST_EN, 'fast=1&unlockall=1');
    check((await state(page)).lang === 'en' && await text(page, T('start')) === EN['ui.title.start'], 'after a reload the game is still English');
    // ?lang= wins over the stored choice and stores nothing
    await open(page, DIST_EN, 'fast=1&unlockall=1&lang=zh-CN');
    check((await state(page)).lang === 'zh-CN' && await text(page, T('start')) === zhStart, '?lang=zh-CN shows Chinese');
    check(await stored(page) === 'en', '?lang= does not change the stored choice');
    await open(page, DIST_EN, 'fast=1&unlockall=1&lang=nope');
    check((await state(page)).lang === 'en', '?lang= of an unknown language is ignored');

    // --- the level list
    await page.click(T('open-levels'));
    await page.waitForSelector(T('level-select'));
    check(await text(page, '.sel-head h1, ' + T('level-select') + ' h1') === EN['ui.select.title'], 'level list: the heading is “Levels”', await text(page, T('level-select') + ' h1'));
    check(await text(page, T('level-mos-1') + ' .name') === EN['level.mos-1.title'], 'level list: mos-1 is “Switch on”', await text(page, T('level-mos-1') + ' .name'));
    check(HAN.test(await text(page, T('level-mos-2') + ' .name')), 'level list: mos-2 (not in the sample) is Chinese');
    check(/Transistors/.test(await text(page, T('level-select') + ' .tier h2')), 'level list: the tier is “Transistors”', await text(page, T('level-select') + ' .tier h2'));
    const side = await page.evaluate(() => { const b = document.querySelector('.side-btn .tag'); return b ? b.textContent : null; });
    if (side !== null) check(/^Side \d+$/.test(side), 'level list: a side level is tagged “Side 1”', side);
    const boss = await page.evaluate(() => { const b = document.querySelector('.lvl-btn.boss .num'); return b ? getComputedStyle(b, '::after').content : null; });
    check(boss === '"Boss"', 'level list: the last level of a tier is marked “Boss”', boss);

    // --- a level: switch while a circuit is on the board, a hint card is open, a switch is set
    await page.evaluate(() => { SPICE.UI.debug.setLanguage('zh-CN'); });
    await page.evaluate(() => SPICE.UI.debug.gotoLevel('gate-3'));
    await page.waitForSelector(T('level-screen'));
    await sleep(300);
    await page.evaluate(() => { const l = SPICE.LEVELS.find(x => x.id === 'gate-3'); SPICE.UI.debug.setCircuit(l.wrong[0].circuit); });
    await page.click(T('hint'));
    await page.click(T('hint-next'));
    await sleep(300);
    await page.click(T('truth-row-2')).catch(() => {});
    const before = await page.evaluate(() => ({ c: JSON.stringify(SPICE.UI.debug.getCircuit()), s: SPICE.UI.debug.state(), nl: document.querySelector('[data-testid=netlist-input]').value, hint: !document.querySelector('.hint-card, [data-testid=hint-card]').hidden, head: document.querySelector('[data-testid=level-screen] h1').textContent }));
    check(HAN.test(before.head), 'gate-3 opens in Chinese', before.head);
    await page.evaluate(() => { SPICE.UI.debug.setLanguage('en'); });
    await sleep(400);
    const after = await page.evaluate(() => ({ c: JSON.stringify(SPICE.UI.debug.getCircuit()), s: SPICE.UI.debug.state(), nl: document.querySelector('[data-testid=netlist-input]').value, hintEl: !!document.querySelector('.hint-card, [data-testid=hint-card]'), hint: (document.querySelector('.hint-card, [data-testid=hint-card]') || {}).hidden === false, run: document.querySelector('[data-testid=run]').textContent.trim(), hintBtn: document.querySelector('[data-testid=hint]').textContent.trim(), hintHead: (document.querySelector('.hint-card .hc-title, .hint-card h3, [data-testid=hint-card] .t') || {}).textContent }));
    check(after.s.screen === 'level' && after.s.level === 'gate-3', 'the switch keeps the level on screen', after.s.screen + ' ' + after.s.level);
    check(after.c === before.c, 'the circuit on the board is the same');
    check(JSON.stringify(after.s.inputs) === JSON.stringify(before.s.inputs), 'the switches stand as they stood', [before.s.inputs, after.s.inputs]);
    check(after.s.hintsShown === before.s.hintsShown && after.s.hintsShown === 1, 'the hints already shown stay shown', after.s.hintsShown);
    check(after.hint, 'the hint card is still open');
    check(after.run === EN['ui.tool.run'], 'the run button says “Run tests”', after.run);
    check(/^Hint/.test(after.hintBtn), 'the hint button says “Hint”', after.hintBtn);
    const code = s => s.split('\n').filter(l => l.trim() && !/^\s*\*/.test(l)).join('\n');
    check(code(after.nl) === code(before.nl) && code(after.nl).length > 0, 'the netlist\'s code lines are the same in both languages', code(after.nl));
    check(await page.evaluate(() => [...document.querySelectorAll('.pal-btn')].map(b => b.getAttribute('data-testid')).join()) === await page.evaluate(() => SPICE.LEVELS.find(l => l.id === 'gate-3').palette.map(p => 'palette-' + p).join()), 'the palette holds the same parts');
    check(/NAND/.test(await text(page, T('palette-NAND'))), 'a part keeps its type name (NAND)');
    await shot(page, 'en-level');
    // run it: the level still judges the circuit, the message has the English count in the Chinese sentence
    await page.click(T('hint-close')).catch(() => {});
    await page.evaluate(() => { const l = SPICE.LEVELS.find(x => x.id === 'gate-3'); SPICE.UI.debug.setCircuit(l.solution); });
    await page.click(T('run'));
    await page.waitForSelector(T('result-pass'));
    check(await text(page, T('result-pass') + ' h2') === EN['ui.result.title'], 'the result card says “Circuit passed”', await text(page, T('result-pass') + ' h2'));
    check(await text(page, T('next')) === EN['ui.result.next'], 'its button says “Next level”', await text(page, T('next')));
    // switch back with the card open: the card stays, in Chinese
    await page.evaluate(() => { SPICE.UI.debug.setLanguage('zh-CN'); });
    await sleep(400);
    check((await state(page)).result && await text(page, T('result-pass') + ' h2') === '电路通过', 'a switch with the result card open keeps the card, now Chinese', await text(page, T('result-pass') + ' h2'));
    await page.evaluate(() => { SPICE.UI.debug.setLanguage('en'); SPICE.UI.debug.closeOverlays(); });

    // --- mos-1 with its tutorial: the step stays
    await open(page, DIST_EN, 'fast=1&unlockall=1&lang=zh-CN', { save: null });
    await page.evaluate(() => SPICE.UI.debug.gotoLevel('mos-1', { tutorial: true }));
    await page.waitForSelector('.tut-bubble');
    const tut0 = (await state(page)).tutorial;
    await page.evaluate(() => { SPICE.UI.debug.setLanguage('en'); });
    await sleep(400);
    const tut1 = (await state(page)).tutorial;
    check(tut0 && tut1 && tut1.index === tut0.index && tut1.total === tut0.total, 'a tutorial keeps its step through a switch', [tut0, tut1]);
    check(await page.$('.tut-bubble') !== null, 'the tutorial bubble is on screen');
    check(await text(page, T('level-screen') + ' h1') === EN['level.mos-1.title'], 'mos-1 is “Switch on”', await text(page, T('level-screen') + ' h1'));
    check(/^Y = A: the lamp is on/.test(await text(page, '.goal .txt')), 'its goal is English', await text(page, '.goal .txt'));

    // --- a dialogue: goes on at its line, in the new language
    await open(page, DIST_EN, 'unlockall=1&lang=zh-CN', { save: { version: 1, done: {}, circuits: {}, seen: {}, hints: {}, settings: { sound: false, textSpeed: 'instant' } } });
    await page.click(T('start'));
    await page.waitForSelector(T('dialogue'));
    const zhLine = await text(page, '.dlg-text');
    check(HAN.test(zhLine), 'the prologue starts in Chinese', zhLine);
    await page.evaluate(() => { SPICE.UI.debug.setLanguage('en'); });
    await sleep(300);
    let d = (await state(page)).dialogue;
    check(d && d.index === 0, 'a switch during a dialogue keeps the line', d);
    check(/^The air always carries/.test(await text(page, '.dlg-text')), 'the line is now English', await text(page, '.dlg-text'));
    check(await text(page, T('dialogue-next')) === EN['ui.dlg.next'] && await text(page, T('dialogue-skip')) === EN['ui.dlg.skip'], 'its buttons are “Next” and “Skip”');
    await page.click(T('dialogue-next'));
    await sleep(200);
    d = (await state(page)).dialogue;
    check(d && d.index === 1 && HAN.test(await text(page, '.dlg-text')), 'the next line (not in the sample) is Chinese', await text(page, '.dlg-text'));
    await shot(page, 'en-dialogue');
    await page.click(T('dialogue-skip'));
    await sleep(400);

    // --- 游戏说明 mentions the languages now; 清除进度 keeps the language
    await open(page, DIST_EN, 'fast=1', { save: fullSave(levels), lang: 'en' });
    await page.click(T('open-manual'));
    await page.waitForSelector(T('manual'));
    check(await page.$(T('manual-lang')) !== null, '游戏说明 says where the language is changed');
    await page.click(T('manual-close'));
    await page.click(T('title-settings'));
    const reset = await page.$(T('reset-progress'));
    if (check(!!reset, 'title settings offer 清除进度 with a save')) {
      await reset.click();
      await page.click(T('reset-confirm'));
      await sleep(300);
      const cleared = await page.evaluate(() => Object.keys(JSON.parse(localStorage.getItem('spice.save.v1')).done).length);
      check(cleared === 0, '清除进度 clears the progress', cleared);
      check(await stored(page) === 'en' && (await state(page)).lang === 'en' && await text(page, T('start')) === EN['ui.title.start'], '清除进度 keeps the language', await stored(page));
    }
    check(problems.length === 0, 'no console errors, no I18N warnings, no network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------------------------------------- 3. pseudo language
// what is wrong on the screen as it is now: Chinese text, text cut off, text outside the window
const AUDIT = () => {
  const out = [];
  const han = /[\u3400-\u9fff]/;
  const vis = el => { if (!el || !el.getClientRects().length) return false; const cs = getComputedStyle(el); return cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity !== 0; };
  const pathOf = el => { const p = []; for (let e = el; e && e !== document.body && p.length < 4; e = e.parentElement) p.unshift(e.tagName.toLowerCase() + (e.getAttribute('data-testid') ? '[' + e.getAttribute('data-testid') + ']' : e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : '')); return p.join('>'); };
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (tw.nextNode()) { const n = tw.currentNode, el = n.parentElement; if (!han.test(n.nodeValue) || !el || /^(SCRIPT|STYLE|NOSCRIPT|OPTION)$/.test(el.tagName)) continue; out.push({ kind: 'han', where: pathOf(el), text: n.nodeValue.trim().slice(0, 50) }); }
  document.querySelectorAll('[aria-label],[title],[placeholder],[alt]').forEach(el => ['aria-label', 'title', 'placeholder', 'alt'].forEach(a => { const v = el.getAttribute(a); if (v && han.test(v)) out.push({ kind: 'han', where: pathOf(el) + '@' + a, text: v.slice(0, 50) }); }));
  document.querySelectorAll('textarea,input').forEach(el => { if (han.test(el.value || '')) out.push({ kind: 'han', where: pathOf(el) + '@value', text: (el.value.match(/[^\n]*[\u3400-\u9fff][^\n]*/) || [''])[0].slice(0, 50) }); });
  if (han.test(document.title)) out.push({ kind: 'han', where: 'title', text: document.title });
  const boss = document.querySelector('.lvl-btn.boss .num');
  if (boss && han.test(getComputedStyle(boss, '::after').content)) out.push({ kind: 'han', where: '.lvl-btn.boss .num::after', text: getComputedStyle(boss, '::after').content });
  const vw = window.innerWidth;
  const scroller = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (/(auto|scroll)/.test(cs.overflowX)) return e; } return null; };
  document.querySelectorAll('#app *').forEach(el => {
    if (!vis(el) || el.closest('svg') || el.tagName === 'CANVAS' || el.tagName === 'OPTION' || el.classList.contains('dlg-live')) return;
    const hasText = [].some.call(el.childNodes, n => n.nodeType === 3 && n.nodeValue.trim());
    if (!hasText && el.tagName !== 'BUTTON') return;
    const cs = getComputedStyle(el), r = el.getBoundingClientRect();
    const label = (el.textContent || '').trim().slice(0, 40);
    // cut off without an ellipsis (an ellipsis is a decision: crumbs, one-line summaries)
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 2 && /(hidden|clip)/.test(cs.overflowX) && cs.textOverflow !== 'ellipsis') out.push({ kind: 'cut', where: pathOf(el), text: label, w: el.clientWidth, sw: el.scrollWidth });
    if (el.clientHeight > 0 && el.scrollHeight > el.clientHeight + 3 && /(hidden|clip)/.test(cs.overflowY) && !cs.webkitLineClamp.match(/\d/)) out.push({ kind: 'cut', where: pathOf(el), text: label, h: el.clientHeight, sh: el.scrollHeight });
    // a button's label wider than the button
    if (el.tagName === 'BUTTON' && cs.overflowX === 'visible' && !el.classList.contains('lvl-btn')) {
      const range = document.createRange(); range.selectNodeContents(el);
      const rr = range.getBoundingClientRect();
      if (rr.width > 0 && (rr.left < r.left - 2 || rr.right > r.right + 2)) out.push({ kind: 'spill', where: pathOf(el), text: label, w: Math.round(r.width), sw: Math.round(rr.width) });
    }
    if (hasText && r.width > 0 && (r.right > vw + 2 || r.left < -2) && !scroller(el.parentElement)) out.push({ kind: 'outside', where: pathOf(el), text: label, x: Math.round(r.left), r: Math.round(r.right) });
  });
  if (document.documentElement.scrollWidth > vw + 2) out.push({ kind: 'outside', where: 'page', text: 'the page scrolls sideways', sw: document.documentElement.scrollWidth });
  return out;
};

async function pseudo(browser) {
  const SIZES = [['desk', 1440, 900], ['phone', 390, 844], ['land', 844, 390]];
  for (const [sname, w, h] of SIZES) {
    section('the pseudo language on every screen, ' + w + '×' + h);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: sname !== 'desk', isMobile: sname !== 'desk', locale: 'zh-CN' });
    const page = await ctx.newPage();
    const problems = watch(page, sname);
    const seen = {};
    let screens = 0;
    const look = async (name) => {
      await sleep(200);
      await shot(page, 'pseudo-' + sname + '-' + name);
      const found = (await page.evaluate(AUDIT)).filter(f => { const k = f.kind + '|' + f.where + '|' + f.text; if (seen[k]) return false; seen[k] = true; return true; });
      screens++;
      const han = found.filter(f => f.kind === 'han'), cut = found.filter(f => f.kind !== 'han');
      check(han.length === 0, sname + ' ' + name + ': no Chinese text is left', han.slice(0, 6));
      check(cut.length === 0, sname + ' ' + name + ': no text is cut off or outside the window', cut.slice(0, 6));
    };
    const go = (q, save) => open(page, DIST, 'lang=xx-pseudo&fast=1' + (q || ''), { save: save === undefined ? null : save, lang: null });
    try {
      await go('');
      const levels = await page.evaluate(() => SPICE.LEVELS.map(l => l.id));
      const full = fullSave(levels);
      check((await state(page)).lang === 'xx-pseudo' && await htmlLang(page) === 'en', '?lang=xx-pseudo is the test language (<html lang="en">)');
      check(await stored(page) === null, 'the test language is never stored');
      await look('title');
      // the prologue, 回看, the Esc note, then mos-1 with its tutorial
      await page.click(T('start'));
      await page.waitForSelector(T('dialogue'));
      await look('prologue-1');
      for (let i = 0; i < 5; i++) await page.click(T('dialogue-next'));
      await look('prologue-6');
      await page.click(T('dialogue-log')); await look('prologue-log');
      await page.click(T('dialogue-log-close'));
      await page.keyboard.press('Escape'); await look('prologue-esc');
      await page.click(T('dialogue-skip'));
      await page.waitForSelector(T('level-screen'));
      await sleep(300);
      await look('mos1-tutorial');
      // title with a save, the level list (top, middle, end), the end card, 剧情回顾, 设置, 游戏说明
      await go('', full);
      await look('title-progress');
      await page.click(T('open-levels')); await page.waitForSelector(T('level-select'));
      await look('select-top');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2)); await look('select-mid');
      await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await look('select-end');
      const ec = await page.$(T('open-end-card'));
      if (check(!!ec, sname + ': the finished game offers its summary')) { await ec.click(); await page.waitForSelector(T('end-card')); await look('end-card'); await page.click(T('end-levels')); }
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.click(T('open-story-log')); await page.waitForSelector(T('story-log'));
      await look('story-log');
      await page.click(T('story-scene-prologue') + ' .slog-head'); await look('story-log-open');
      await page.click(T('story-log-close'));
      await page.click(T('open-settings')); await page.waitForSelector(T('settings'));
      await look('settings');
      check(await page.evaluate(() => [...document.querySelector('[data-testid=settings-lang]').options].map(o => o.value).join() ===
        ['xx-pseudo', ...SPICE.I18N.languages().map(l => l.id)].join()), sname + ': the test language appears before every bundled language');
      await page.click(T('settings-close'));
      await page.click(T('open-manual')); await page.waitForSelector(T('manual'));
      await look('manual-play');
      await page.evaluate(() => { const b = document.querySelector('.man-body'); b.scrollTop = b.scrollHeight; }); await look('manual-play-end');
      const tabs = await page.$$('.man-tabs .tab');
      await tabs[1].click(); await look('manual-parts');
      await page.evaluate(() => { const b = document.querySelector('.man-body'); b.scrollTop = b.scrollHeight; }); await look('manual-parts-end');
      await tabs[2].click(); await look('manual-spice');
      await page.evaluate(() => { const b = document.querySelector('.man-body'); b.scrollTop = b.scrollHeight; }); await look('manual-spice-end');
      await page.click(T('manual-close'));
      // a level with tutorial bubbles
      await go('&unlockall=1');
      await page.evaluate(() => SPICE.UI.debug.gotoLevel('mos-2', { tutorial: true }));
      await page.waitForSelector('.tut-bubble'); await sleep(300);
      await look('mos2-tut-1');
      for (let k = 2; k <= 3; k++) { const nb = await page.$(T('tutorial-next')); if (!nb) break; await nb.click(); await sleep(350); await look('mos2-tut-' + k); }
      // a gate level: panels, hint card, tooltip, fail banner, netlist errors, result card
      await go('&unlockall=1');
      await page.evaluate(() => SPICE.UI.debug.gotoLevel('gate-3'));
      await page.waitForSelector(T('level-screen')); await sleep(400);
      await look('gate3');
      const tabbed = await page.evaluate(() => { const t = document.querySelector('.lv-tabs'); return !!t && t.getClientRects().length > 0 && getComputedStyle(t).display !== 'none'; });
      const lvTabs = await page.$$('.lv-tabs .tab');
      if (tabbed) {
        await lvTabs[0].click(); await look('gate3-task');
        await page.evaluate(() => { const s = document.querySelector('.p-info .scroll'); if (s) s.scrollTop = s.scrollHeight; }); await look('gate3-task-end');
        await lvTabs[2].click(); await look('gate3-netlist');
        await lvTabs[1].click();
      }
      await page.click(T('hint')); await look('hint-card');
      for (let k = 0; k < 3; k++) { await page.click(T('hint-next')); await sleep(400); }
      await look('hint-card-all');
      await page.click(T('hint-close'));
      if (sname === 'desk') { await page.hover(T('palette-NAND')); await sleep(500); await look('tooltip'); await page.mouse.move(5, 5); }
      else { await page.focus(T('palette-NAND')); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab'); await sleep(400); await look('tooltip'); await page.evaluate(() => document.activeElement && document.activeElement.blur()); }
      await page.click(T('run')); await page.waitForSelector(T('fail-message') + ':not([hidden])'); await look('fail-empty');
      await page.evaluate(() => { const l = SPICE.LEVELS.find(x => x.id === 'gate-3'); SPICE.UI.debug.setCircuit(l.wrong[0].circuit); });
      await page.click(T('run')); await sleep(900); await look('fail-row');
      if (tabbed) await lvTabs[2].click();
      await page.fill(T('netlist-input'), 'X1 A B N1 NANDX\nM1 Y A 0 0 NMOS\nX2 A B');
      await sleep(900); await look('netlist-errors');
      await page.fill(T('netlist-input'), 'X1 A B Y NAND\nX2 A B Y NAND');
      await sleep(900); await look('netlist-conflict');
      // Correct the invalid draft in the editor before running the example.
      const solution = await page.evaluate(() => {
        const level = SPICE.LEVELS.find(x => x.id === 'gate-3');
        return SPICE.toNetlist(level, level.solution).body;
      });
      await page.fill(T('netlist-input'), solution);
      if (tabbed) await lvTabs[1].click();
      await page.click(T('run')); await page.waitForSelector(T('result-pass')); await sleep(500);
      await look('result');
      await page.evaluate(() => { const c = document.querySelector('.res-card'); if (c) c.scrollTop = c.scrollHeight; }); await look('result-end');
      // a transistor level (other panels, other metrics), a side level, the biggest truth table, a level in volts (v1.6)
      for (const id of ['mos-4', levels.find(x => /s\d+$/.test(x)) || 'mos-3', 'add-3', 'can-2']) {
        await go('&unlockall=1', full);
        await page.evaluate((lid) => SPICE.UI.debug.gotoLevel(lid), id);
        await page.waitForSelector(T('level-screen')); await sleep(300);
        await look('level-' + id);
        if (tabbed) { const t = await page.$$('.lv-tabs .tab'); await t[0].click(); await look('level-' + id + '-task'); await t[1].click(); }
        if (id === 'can-2') { // the words of the value strip with a part selected, and the red card with a line of the 打印纸
          await page.evaluate((lid) => { const l = SPICE.LEVELS.find(x => x.id === lid); SPICE.UI.debug.setCircuit(l.wrong[0].circuit); }, id);
          await sleep(200);
          const at = await page.evaluate(() => { const c = SPICE.UI.debug.getCircuit().comps.find(x => x.id === 'R1'); return SPICE.UI.debug.editor().worldToClient(c.x, c.y); }); // (its box also holds the words beside it)
          if (sname === 'desk') await page.mouse.click(at.x, at.y); else await page.touchscreen.tap(at.x, at.y);
          await look('strip-' + id);
          await page.click(T('run')); await page.waitForSelector(T('fail-message') + ':not([hidden])'); await look('fail-' + id);
        }
        await page.evaluate((lid) => { const l = SPICE.LEVELS.find(x => x.id === lid); SPICE.UI.debug.setCircuit(l.solution); }, id);
        await page.click(T('run')); await page.waitForSelector(T('result-pass'), { timeout: 20000 }); await sleep(400);
        await look('result-' + id);
      }
      check(screens >= 36, sname + ': ' + screens + ' screens looked at', screens);
      check(problems.length === 0, sname + ': no console errors, no I18N warnings (a key without a string), no network requests', problems.slice(0, 5));
    } finally { await ctx.close(); }
  }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run node build.js first'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  // Keep both fixtures separate from the game's own build.
  const log = console.log;
  try {
    console.log = () => {};
    const { build } = require('../build.js');
    build({ i18nDir: path.join(FIX_DIR, 'empty'), out: DIST_ZH });
    build({ i18nDir: FIX_DIR, out: DIST_EN });
  } finally { console.log = log; }
  const t0 = Date.now();
  const browser = await chromium.launch();
  try {
    for (const part of [bundled, chineseOnly, firstStart, sample, pseudo]) {
      try { await part(browser); } catch (e) { check(false, part.name + ' threw', String(e && e.stack || e).slice(0, 700)); }
    }
  } finally {
    await browser.close();
  }
  console.log('\n' + (failed ? 'FAILED' : 'PASSED') + ': ' + passed + ' checks passed, ' + failed + ' failed (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
