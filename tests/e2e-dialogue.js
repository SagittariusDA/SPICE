#!/usr/bin/env node
// SPICE：静电纪元 — v1.1 browser checks: settings (文字速度 / 声音), 回看 in the dialogue, 剧情回顾 (story log).
//   node build.js && node tests/e2e-dialogue.js      (-v lists every check)
// Standalone Playwright script like tests/e2e.js: exits non-zero when any check fails. The typing checks need the
// real typewriter, so most pages are opened WITHOUT ?fast=1.
// Screenshots (deviceScaleFactor 1): shots/dialogue-*.png
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'index.html');
const BASE = pathToFileURL(DIST).href;
const SHOTS = path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');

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
  const p = path.join(SHOTS, 'dialogue-' + name + '.png');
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
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  return problems;
}
const T = id => '[data-testid="' + id + '"]';
const state = page => page.evaluate(() => SPICE.UI.debug.state());
async function waitFor(page, fn, arg, timeout) {
  try { await page.waitForFunction(fn, arg, { timeout: timeout || 5000 }); return true; } catch (e) { return false; }
}
const gone = (page, id) => waitFor(page, s => !document.querySelector(s), T(id));
const visible = (page, id) => page.$eval(T(id), el => !el.hidden && el.getClientRects().length > 0).catch(() => false);
const pressed = (page, id) => page.$eval(T(id), el => el.getAttribute('aria-pressed'));
// the dialogue line as the player sees it: the characters typed so far (the rest is in the box, not visible)
const shownText = page => page.$eval('.dlg-text', el => [].filter.call(el.querySelectorAll(':scope > span'), sp => getComputedStyle(sp).visibility !== 'hidden').map(sp => sp.textContent).join(''));
const caretShown = page => page.$eval('.dlg-text', el => { const c = el.querySelector('.caret'); return !!c && c.getClientRects().length > 0; });
const focusId = page => page.evaluate(() => document.activeElement && document.activeElement.getAttribute('data-testid'));
// the scene the game plays when a fresh save enters mos-1: prologue, the tier's opening, the level's opening
const openingScene = page => page.evaluate(() => {
  const st = SPICE.STORY, l = SPICE.LEVELS[0];
  const segs = [['prologue', st.prologue], ['tier:' + l.tier + ':intro', (st.tierIntro || {})[l.tier]], ['lvl:' + l.id + ':before', l.dialogueBefore]]
    .filter(s => Array.isArray(s[1]) && s[1].length);
  return { keys: segs.map(s => s[0]), lines: [].concat.apply([], segs.map(s => s[1])).map(x => ({ who: x.who, text: x.text })) };
});
// start mos-1's opening dialogue on a fresh save (the promise of gotoLevel waits for the dialogue: do not await it)
async function startOpening(page) {
  await page.evaluate(() => { SPICE.UI.debug.gotoLevel('mos-1', { story: true, tutorial: false }); });
  await page.waitForSelector(T('dialogue'), { timeout: 5000 });
}
// ms until the line on screen has finished typing (polled in the page)
const typingTime = page => page.evaluate(() => new Promise(res => {
  const t0 = performance.now();
  const iv = setInterval(() => {
    const d = SPICE.UI.debug.state().dialogue;
    if (!d || !d.typing) { clearInterval(iv); res(performance.now() - t0); }
  }, 4);
}));
async function setSpeed(page, k, how) {
  await page[how || 'click'](T('open-settings'));
  await page.waitForSelector(T('settings'));
  await page[how || 'click'](T('text-speed-' + k));
  await page[how || 'click'](T('settings-close'));
  await gone(page, 'settings');
}
async function freshPage(ctx, url, label, problemsOut) {
  const page = await ctx.newPage();
  problemsOut.push(watch(page, label));
  await page.goto(url);
  await page.waitForSelector(T('title-screen'));
  return page;
}
// (polled: the cards slide in for a moment)
const inViewport = (page, sel) => waitFor(page, sel => {
  const el = document.querySelector(sel); if (!el) return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5;
}, sel, 1500);
const noHScroll = page => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1);

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run node build.js first'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const browser = await chromium.launch();
  const allProblems = [];
  try {
    // ================================================================= desktop
    {
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await freshPage(ctx, BASE, 'desktop', allProblems);

      section('settings: opens and closes (✕, Esc, backdrop)');
      check(await page.$eval(T('open-settings'), el => el.getAttribute('aria-label')) === '设置', 'gear button open-settings is labelled 设置');
      const hudOrder = await page.$$eval('.hud > button', bs => bs.map(b => b.getAttribute('data-testid')));
      check(['open-manual', 'open-settings', 'mute'].every(id => hudOrder.includes(id)), 'HUD holds 说明, 设置 and 声音', hudOrder);
      await page.click(T('open-settings'));
      check(await visible(page, 'settings'), 'the gear opens the settings overlay');
      check(await page.$eval(T('settings'), el => el.getAttribute('role')) === 'dialog', 'settings has role dialog');
      check((await state(page)).settings === true, 'debug.state().settings is true');
      const secs = await page.$$eval(T('settings') + ' h3', hs => hs.filter(h => h.closest('section') && !h.closest('section').hidden).map(h => h.textContent));
      check(secs.includes('文字速度') && secs.includes('声音'), 'sections 文字速度 and 声音 are shown', secs);
      // v1.2: text and portraits come from files only; 设置 has no 剧情文本 or 立绘 section
      const allHeads = await page.$$eval(T('settings') + ' h3', hs => hs.map(h => h.textContent));
      check(!allHeads.some(h => /剧情文本|立绘/.test(h)) && !(await page.$(T('settings-text'))) && !(await page.$(T('settings-art'))), '设置 has no 剧情文本 or 立绘 section', allHeads);
      for (const k of ['slow', 'normal', 'fast', 'instant']) check(!!(await page.$(T('text-speed-' + k))), 'button text-speed-' + k);
      check(await page.$$eval(T('settings') + ' .seg-btn', bs => bs.map(b => b.textContent).join('/')) === '慢/中/快/立即', 'the four speeds read 慢 / 中 / 快 / 立即');
      check(await pressed(page, 'text-speed-normal') === 'true' && await pressed(page, 'text-speed-fast') === 'false', "default speed is 'normal' (aria-pressed)");
      check((await state(page)).save.settings.textSpeed === 'normal', "save.settings.textSpeed defaults to 'normal'");
      await sleep(900);
      await shot(page, 'desktop-settings');
      await page.click(T('settings-close'));
      check(await gone(page, 'settings'), '✕ closes the settings');
      check(await focusId(page) === 'open-settings', 'focus returns to the gear');
      await page.click(T('open-settings'));
      await page.keyboard.press('Escape');
      check(await gone(page, 'settings'), 'Esc closes the settings');
      check(await focusId(page) === 'open-settings', 'focus returns to the gear after Esc');
      await page.click(T('open-settings'));
      await page.mouse.click(12, 400);
      check(await gone(page, 'settings'), 'a click on the backdrop closes the settings');

      section('settings: text speed preview, persistence, sound switch');
      await page.click(T('open-settings'));
      await page.click(T('text-speed-slow'));
      const full = await page.evaluate(() => new Promise(res => {
        const el = document.querySelector('[data-testid="text-speed-preview"] .said');
        const first = el.textContent; let longest = first;
        const t0 = performance.now();
        const iv = setInterval(() => {
          const t = el.textContent;
          if (t.length > longest.length) longest = t;
          if (!el.querySelector('.caret') || performance.now() - t0 > 6000) { clearInterval(iv); res({ first, end: el.textContent, ms: performance.now() - t0 }); }
        }, 10);
      }));
      check(full.first.length < full.end.length && full.ms > 150, 'the preview line re-types when the speed changes', full);
      const whoColor = await page.$eval(T('text-speed-preview') + ' .who', el => ({ name: el.textContent, color: getComputedStyle(el).color }));
      const deltaC = await page.evaluate(() => { const c = SPICE.CHARACTERS.delta; const s = document.createElement('span'); s.style.color = c.color; document.body.appendChild(s); const v = getComputedStyle(s).color; s.remove(); return { name: c.name, color: v }; });
      check(whoColor.name === deltaC.name && whoColor.color === deltaC.color, "the preview uses Δ's name and colour", whoColor);
      const inStory = await page.evaluate(t => JSON.stringify(SPICE.STORY).indexOf(t) >= 0, full.end);
      check(inStory, 'the preview is a real line of the story', full.end);
      await page.click(T('text-speed-instant'));
      const inst = await page.$eval(T('text-speed-preview') + ' .said', el => ({ t: el.textContent, caret: !!el.querySelector('.caret') }));
      check(inst.t === full.end && !inst.caret, "at 立即 the preview shows the whole line at once", inst);
      await page.click(T('text-speed-fast'));
      check(await pressed(page, 'text-speed-fast') === 'true' && await pressed(page, 'text-speed-instant') === 'false', 'aria-pressed follows the choice');
      check((await state(page)).save.settings.textSpeed === 'fast', "save.settings.textSpeed = 'fast'");
      // sound switch mirrors the HUD mute button
      check(await page.$eval(T('settings-sound'), el => el.getAttribute('aria-checked')) === 'true', 'sound switch starts on');
      await page.click(T('settings-sound'));
      check(await page.$eval(T('settings-sound'), el => el.getAttribute('aria-checked')) === 'false' && await pressed(page, 'mute') === 'true' && (await state(page)).save.settings.sound === false,
        'the switch turns the sound off and the HUD button shows it');
      await page.click(T('settings-close'));
      await page.click(T('mute'));
      await page.click(T('open-settings'));
      check(await page.$eval(T('settings-sound'), el => el.getAttribute('aria-checked')) === 'true' && (await state(page)).save.settings.sound === true,
        'the HUD button turns it back on and the switch shows it');
      await page.click(T('settings-close'));
      await page.reload();
      await page.waitForSelector(T('title-screen'));
      check((await state(page)).save.settings.textSpeed === 'fast', 'textSpeed persists across a reload');
      await page.click(T('open-settings'));
      check(await pressed(page, 'text-speed-fast') === 'true', 'the settings show the stored speed after the reload');
      await page.click(T('settings-close'));
      // 清除进度 keeps the settings (the button is there only with progress: a seen prologue here)
      await page.evaluate(() => {
        // A settings-only visit doesn't create progress.
        const s = SPICE.UI.debug.state().save;
        s.seen.prologue = true;
        localStorage.setItem('spice.save.v1', JSON.stringify(s));
      });
      await page.reload();
      await page.waitForSelector(T('title-screen'));
      await page.click(T('title-settings'));
      await page.click(T('reset-progress'));
      await page.click(T('reset-confirm'));
      await sleep(100);
      check((await state(page)).save.settings.textSpeed === 'fast', '清除进度 keeps textSpeed');
      // a broken value falls back to normal
      await page.evaluate(() => {
        localStorage.removeItem('spice.settings.v1.textSpeed');
        const s = JSON.parse(localStorage.getItem('spice.save.v1'));
        s.settings.textSpeed = 'warp';
        localStorage.setItem('spice.save.v1', JSON.stringify(s));
      });
      await page.reload();
      await page.waitForSelector(T('title-screen'));
      check((await state(page)).save.settings.textSpeed === 'normal', "an unknown stored speed falls back to 'normal'");

      section('dialogue: typing speed (慢 / 快 / 立即), click completes the line');
      const scene = await openingScene(page);
      const times = {};
      for (const k of ['slow', 'fast']) {
        await page.evaluate(() => { localStorage.removeItem('spice.save.v1'); });
        await page.reload();
        await page.waitForSelector(T('title-screen'));
        await setSpeed(page, k);
        await startOpening(page);
        times[k] = await typingTime(page);
        const shown = await shownText(page);
        check(shown === scene.lines[0].text, k + ': the first line is typed out in full', shown);
        await page.click(T('dialogue-skip'));
        await gone(page, 'dialogue');
      }
      console.log('  typing the first line (' + scene.lines[0].text.length + ' characters): 慢 ' + Math.round(times.slow) + ' ms, 快 ' + Math.round(times.fast) + ' ms');
      check(times.slow > times.fast * 2 && times.slow - times.fast > 300, 'a line takes measurably longer at 慢 than at 快', times);
      // click while typing completes the line (slow)
      await page.evaluate(() => { localStorage.removeItem('spice.save.v1'); });
      await page.reload();
      await page.waitForSelector(T('title-screen'));
      await setSpeed(page, 'slow');
      await startOpening(page);
      const dTyping = (await state(page)).dialogue;
      await page.click(T('dialogue-next'));
      const dDone = (await state(page)).dialogue;
      check(dTyping.typing && !dDone.typing && dDone.index === dTyping.index && await shownText(page) === scene.lines[0].text,
        'a click while typing completes the line without advancing', { dTyping, dDone });
      // switching to 立即 in the settings while a line is typing completes it
      await page.click(T('dialogue-next'));
      check((await state(page)).dialogue.typing, 'the next line is typing (slow)');
      check(await page.evaluate(() => { const g = document.querySelector('[data-testid="open-settings"]'); const r = g.getBoundingClientRect(); return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2).closest('button') === g; }),
        'the gear is reachable during a dialogue');
      await page.click(T('open-settings'));
      check(!(await page.$(T('settings-story-log'))), '剧情回顾 is not offered in the settings while a dialogue is on screen');
      await page.click(T('text-speed-instant'));
      await page.keyboard.press('Escape');
      const afterEsc = (await state(page)).dialogue;
      check(afterEsc && afterEsc.index === 1 && !(await state(page)).settings, 'Esc closes only the settings, the dialogue stays on its line', afterEsc);
      check(await waitFor(page, () => !SPICE.UI.debug.state().dialogue.typing, null, 1500), 'choosing 立即 completes the line that was typing');
      await page.click(T('dialogue-next'));
      const d2 = (await state(page)).dialogue;
      check(d2.index === 2 && !d2.typing && await shownText(page) === scene.lines[2].text && !(await caretShown(page)),
        "'instant' shows the whole line immediately", d2);

      section('回看: lists the lines so far, closing keeps the line');
      check(await page.$eval(T('dialogue-log'), el => el.textContent.trim()) === '回看', 'button 回看 (dialogue-log) sits in the dialogue');
      await page.click(T('dialogue-log'));
      check(await visible(page, 'dialogue-log-panel'), '回看 opens the panel');
      const listed = await page.$$eval(T('dialogue-log-panel') + ' .log-line', els => els.map(el => ({
        narr: el.classList.contains('narr'), who: el.querySelector('.who') ? el.querySelector('.who').textContent : '',
        color: el.querySelector('.who') ? el.querySelector('.who').style.color : '',
        text: el.querySelector('.said') ? el.querySelector('.said').textContent : el.textContent })));
      check(listed.length === 3 && listed.every((l, i) => l.text === scene.lines[i].text), 'the panel lists exactly the 3 lines shown so far', listed.map(l => l.text));
      const chars = await page.evaluate(() => SPICE.CHARACTERS);
      check(listed.every((l, i) => { const w = scene.lines[i].who; return w === 'narrator' ? l.narr && !l.who : (l.who === chars[w].name && !!l.color); }),
        'speaker names in their colours, narrator lines in the narrator style', listed);
      check(await page.evaluate(() => { const b = document.querySelector('.log-body'), last = b.querySelector('.log-line:last-child'); const rb = b.getBoundingClientRect(), rl = last.getBoundingClientRect(); return rl.bottom <= rb.bottom + 1 && rl.top >= rb.top - 1; }),
        'the newest line is at the bottom and in view');
      await sleep(350);
      await shot(page, 'desktop-review');
      await page.click('.log-card .log-body');
      check((await state(page)).dialogue.index === 2 && await visible(page, 'dialogue-log-panel'), 'a click inside the panel neither advances nor closes');
      await page.click(T('dialogue-log-close'));
      check(await gone(page, 'dialogue-log-panel') && (await state(page)).dialogue.index === 2, '✕ closes the panel, same line');
      await page.click(T('dialogue-log'));
      await page.keyboard.press('Escape');
      check(await gone(page, 'dialogue-log-panel') && !!(await page.$(T('dialogue'))) && (await state(page)).dialogue.index === 2, 'Esc closes only the panel, same line');
      await page.click(T('dialogue-log'));
      await page.focus('.log-card .log-body'); // (on the ✕, Enter would close the panel)
      await page.keyboard.press('Enter'); await page.keyboard.press(' ');
      check((await state(page)).dialogue.index === 2 && await visible(page, 'dialogue-log-panel'), 'Enter / Space do not advance behind the panel');
      await page.mouse.click(300, 30);
      check(await gone(page, 'dialogue-log-panel') && (await state(page)).dialogue.index === 2, 'a click outside the panel closes it, same line');
      check(await shownText(page) === scene.lines[2].text, 'the dialogue box still shows the same line');
      await page.click(T('dialogue-next'));
      check((await state(page)).dialogue.index === 3, '继续 advances again afterwards');
      // 回看 while a line is typing: the line is completed and listed in full
      await page.click(T('dialogue-skip'));
      await gone(page, 'dialogue');
      await ctx.close();
    }

    // ================================================================= story log (desktop)
    {
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await freshPage(ctx, BASE, 'storylog', allProblems);
      section('剧情回顾: empty state, lists the seen scenes, 重播');
      await page.click(T('open-levels'));
      await page.waitForSelector(T('level-select'));
      check(await page.$eval(T('open-story-log'), el => el.textContent.trim()) === '剧情回顾', 'the level select has 「剧情回顾」 (open-story-log)');
      await page.click(T('open-story-log'));
      check(await visible(page, 'story-log') && await visible(page, 'story-log-empty'), 'with nothing seen the story log shows an empty state');
      check((await page.$$(T('story-log') + ' .slog-item')).length === 0, 'no scene is listed (no spoilers)');
      await shot(page, 'desktop-story-log-empty');
      await page.keyboard.press('Escape');
      check(await gone(page, 'story-log') && await focusId(page) === 'open-story-log', 'Esc closes it and focus returns to the button');

      // 回看 while typing (normal speed), then play the prologue + mos-1 opening to the end
      const scene = await openingScene(page);
      await page.click(T('level-mos-1'));
      await page.waitForSelector(T('dialogue'));
      check((await state(page)).dialogue.typing, 'the opening line is typing (中)');
      await page.click(T('dialogue-log'));
      const one = await page.$$eval(T('dialogue-log-panel') + ' .log-line', els => els.map(el => (el.querySelector('.said') || el).textContent));
      check(one.length === 1 && one[0] === scene.lines[0].text && !(await state(page)).dialogue.typing, '回看 during typing lists the current line in full', one);
      await page.click(T('dialogue-log-close'));
      await setSpeed(page, 'instant');
      for (let i = 0; i < scene.lines.length + 2 && await page.$(T('dialogue')); i++) await page.click(T('dialogue-next'));
      check(await gone(page, 'dialogue'), 'the opening dialogue was read to the end');
      const seen = Object.keys((await state(page)).save.seen).filter(k => !/^tut:/.test(k));
      check(scene.keys.every(k => seen.includes(k)) && seen.length === scene.keys.length, 'seen = prologue + the tier opening + mos-1 opening', seen);

      await page.evaluate(() => SPICE.UI.debug.showSelect());
      await page.waitForSelector(T('level-select'));
      const before = await state(page);
      await page.click(T('open-story-log'));
      const items = await page.$$eval(T('story-log') + ' .slog-item', els => els.map(el => ({ key: el.getAttribute('data-key'), label: el.querySelector('.lbl').textContent, open: !el.querySelector('.slog-panel').hidden })));
      check(JSON.stringify(items.map(i => i.key)) === JSON.stringify(scene.keys), 'the story log lists exactly those scenes, in story order', items);
      const lv = await page.evaluate(() => { const l = SPICE.LEVELS[0], t = SPICE.TIERS.find(t => t.id === l.tier); return { tier: t.name, num: String(l.num).padStart(2, '0'), title: l.title }; });
      check(items[0].label === '序章' && items[items.length - 1].label === lv.tier + ' ' + lv.num + ' · ' + lv.title + ' · 开场', 'labels: 序章 … 「' + lv.tier + ' ' + lv.num + ' · ' + lv.title + ' · 开场」', items.map(i => i.label));
      check(items.every(i => !i.open), 'scenes start collapsed');
      const key = 'lvl:mos-1:before';
      await page.click(T('story-scene-' + key) + ' .slog-head');
      const lines = await page.$$eval(T('story-scene-' + key) + ' .log-line', els => els.map(el => (el.querySelector('.said') || el).textContent));
      const want = await page.evaluate(() => SPICE.LEVELS[0].dialogueBefore.map(l => l.text));
      check(JSON.stringify(lines) === JSON.stringify(want), 'an expanded scene shows its lines', lines);
      await page.click(T('story-scene-prologue') + ' .slog-head');
      await shot(page, 'desktop-story-log');
      await page.click(T('story-replay-' + key));
      await page.waitForSelector(T('dialogue'));
      const rp = await state(page);
      check(rp.dialogue && rp.dialogue.total === want.length && rp.dialogue.index === 0, '重播 plays that scene in the dialogue player', rp.dialogue);
      check(rp.screen === 'select' && rp.level === null && !rp.storyLog, 'no level starts; the log steps aside while it plays', { screen: rp.screen, level: rp.level, storyLog: rp.storyLog });
      check(await shownText(page) === want[0], 'the replay shows the first line');
      await page.click(T('dialogue-next'));
      check((await state(page)).dialogue.index === 1, 'the replay advances');
      await page.click(T('dialogue-log'));
      check((await page.$$(T('dialogue-log-panel') + ' .log-line')).length === 2, '回看 works in a replay');
      await page.keyboard.press('Escape');
      await page.click(T('dialogue-skip'));
      check(await gone(page, 'dialogue') && await visible(page, 'story-log'), 'after the replay the story log is back');
      check(await focusId(page) === 'story-replay-' + key, 'focus is back on 重播');
      const after = await state(page);
      check(JSON.stringify(after.save) === JSON.stringify(before.save) && JSON.stringify(after.unlocked) === JSON.stringify(before.unlocked) && after.screen === 'select',
        'the replay changed neither the progress nor the seen flags');
      await page.click(T('story-log-close'));
      check(await gone(page, 'story-log'), '✕ closes the story log');
      await page.click(T('open-story-log'));
      await page.mouse.click(10, 450);
      check(await gone(page, 'story-log'), 'a click on the backdrop closes the story log');
      // from the settings
      await page.click(T('open-settings'));
      await page.click(T('settings-story-log'));
      check(await gone(page, 'settings') && await visible(page, 'story-log'), 'the settings also open 剧情回顾');
      await page.keyboard.press('Escape');
      check(await gone(page, 'story-log') && (await state(page)).screen === 'select', 'Esc closes it; still on the level select');

      // every scene of a finished save is listed, in story order
      await page.evaluate(() => {
        const s = JSON.parse(localStorage.getItem('spice.save.v1'));
        ['prologue', 'epilogue'].forEach(k => { s.seen[k] = true; });
        SPICE.TIERS.forEach(t => { s.seen['tier:' + t.id + ':intro'] = true; s.seen['tier:' + t.id + ':outro'] = true; });
        SPICE.LEVELS.forEach(l => { s.seen['lvl:' + l.id + ':before'] = true; s.seen['lvl:' + l.id + ':after'] = true; });
        // A finished save can also predate the movies. The crossed boundaries unlock their replays.
        SPICE.MAIN_LEVELS.forEach(l => { s.done[l.id] = s.done[l.id] || { stars: 1, metrics: null }; });
        localStorage.setItem('spice.save.v1', JSON.stringify(s));
      });
      await page.goto(BASE + '?fast=1&nostory=1');
      await page.waitForSelector(T('title-screen'));
      await page.click(T('open-levels'));
      await page.click(T('open-story-log'));
      const all = await page.$$eval(T('story-log') + ' .slog-item', els => els.map(el => ({ key: el.getAttribute('data-key'), label: el.querySelector('.lbl').textContent })));
      const expectAll = await page.evaluate(() => {
        const st = SPICE.STORY, out = [], has = a => Array.isArray(a) && a.length;
        if (has(st.prologue)) out.push('prologue');
        SPICE.TIERS.forEach(t => {
          if (has(st.tierIntro[t.id])) out.push('tier:' + t.id + ':intro');
          SPICE.LEVELS.filter(l => l.tier === t.id).forEach(l => { if (has(l.dialogueBefore)) out.push('lvl:' + l.id + ':before'); if (has(l.dialogueAfter)) out.push('lvl:' + l.id + ':after'); });
          if (has(st.tierOutro[t.id])) out.push('tier:' + t.id + ':outro');
          for (const film of SPICE.CUTS) {
            const ends = SPICE.MAIN_LEVELS.filter(l => l.tier === t.id).at(-1);
            if (film.after === t.id + '.outro' || (ends && film.after === ends.id)) out.push('film:' + film.id);
          }
        });
        if (has(st.epilogue)) out.push('epilogue');
        return out;
      });
      check(JSON.stringify(all.map(i => i.key)) === JSON.stringify(expectAll) && all.filter(i => i.key.startsWith('film:')).length === 3, 'a finished save lists every scene in story order (' + all.length + ')', all.map(i => i.key));
      check(all[all.length - 1].label === '尾声' && all.some(i => /^门电路 03 · .+ · 开场$/.test(i.label)) && all.some(i => / · 过关$/.test(i.label)) && all.some(i => / · 收尾$/.test(i.label)),
        'labels like 「门电路 03 · 或门 · 开场」, 过关, 收尾, 尾声');
      check(!all.some(i => /网络|undefined|null/.test(i.label)), 'labels are clean');
      check(await page.$eval('.slog-body', el => el.scrollHeight > el.clientHeight + 20), 'the list scrolls');
      await page.click(T('story-scene-epilogue') + ' .slog-head');
      await page.click(T('story-replay-epilogue'));
      check(!!(await page.waitForSelector(T('dialogue'), { timeout: 3000 }).catch(() => null)), '重播 works with ?nostory=1 as well (it was asked for)');
      await page.click(T('dialogue-skip'));
      check(await visible(page, 'story-log') && (await state(page)).screen === 'select', 'back in the story log');
      await ctx.close();
    }

    // ================================================================= phone, portrait and landscape (touch)
    for (const vp of [{ name: 'phone', width: 390, height: 844 }, { name: 'phone-landscape', width: 844, height: 390 }]) {
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
      const page = await freshPage(ctx, BASE, vp.name, allProblems);
      section(vp.name + ' ' + vp.width + '×' + vp.height + ': settings, 回看, 剧情回顾 with taps');
      const hud = await page.$$eval('.hud > button', bs => bs.map(b => { const r = b.getBoundingClientRect(); return { w: r.width, h: r.height, r: r.right }; }));
      check(hud.length === 3 && hud.every(b => b.w >= 40 && b.h >= 40 && b.r <= vp.width), 'three HUD buttons, each ≥ 40 px, on screen', hud);
      await page.tap(T('open-settings'));
      await page.waitForSelector(T('settings'));
      check(await inViewport(page, '.set-card') && await noHScroll(page), 'the settings card fits the screen');
      check(await page.$$eval('.seg-btn', bs => bs.every(b => b.getBoundingClientRect().height >= 40)), 'speed buttons are ≥ 40 px tall');
      await page.tap(T('text-speed-fast'));
      check(await pressed(page, 'text-speed-fast') === 'true', 'a tap picks 快');
      await sleep(700);
      await shot(page, vp.name + '-settings');
      await page.tap(T('text-speed-instant'));
      await page.touchscreen.tap(6, vp.height - 6);
      check(await gone(page, 'settings'), 'a tap on the backdrop closes the settings');

      const scene = await openingScene(page);
      await startOpening(page);
      await page.tap(T('dialogue-next')); await page.tap(T('dialogue-next')); await page.tap(T('dialogue-next'));
      const acts = await page.$$eval('.dlg-actions button', bs => bs.map(b => { const r = b.getBoundingClientRect(); return { id: b.getAttribute('data-testid'), l: r.left, r: r.right, h: r.height }; }));
      check(acts.length === 3 && acts.every(b => b.h >= 40 && b.l >= 0 && b.r <= vp.width) && acts[0].r <= acts[1].l && acts[1].r <= acts[2].l, '回看 / 跳过 / 继续 sit side by side, ≥ 40 px tall', acts);
      await page.tap(T('dialogue-log'));
      await page.waitForSelector(T('dialogue-log-panel'));
      check((await page.$$(T('dialogue-log-panel') + ' .log-line')).length === 4, '回看 lists the 4 lines so far');
      check(await inViewport(page, '.log-card') && await noHScroll(page), 'the 回看 panel fits the screen');
      check(await page.evaluate(() => { const c = document.querySelector('[data-testid="dialogue-log-close"]').getBoundingClientRect(); return [].every.call(document.querySelectorAll('.hud > button'), b => { const r = b.getBoundingClientRect(); return r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom; }); }),
        'the HUD does not cover the panel’s ✕');
      await sleep(350);
      await shot(page, vp.name + '-review');
      await page.tap(T('dialogue-log-close'));
      check(await gone(page, 'dialogue-log-panel') && (await state(page)).dialogue.index === 3, 'closing 回看 keeps the same line');
      await page.tap(T('dialogue-log'));
      await page.touchscreen.tap(8, 20);
      check(await gone(page, 'dialogue-log-panel') && (await state(page)).dialogue.index === 3, 'a tap outside closes 回看, same line');
      for (let i = 0; i < scene.lines.length + 2 && await page.$(T('dialogue')); i++) await page.tap(T('dialogue-next'));
      await gone(page, 'dialogue');
      await shot(page, vp.name + '-level-header');

      await page.evaluate(() => SPICE.UI.debug.showSelect());
      await page.waitForSelector(T('level-select'));
      await page.evaluate(() => document.querySelector('[data-testid=open-story-log]').scrollIntoView({ block: 'nearest' })); // the list opens at the level played last
      check(await inViewport(page, T('open-story-log')) && await noHScroll(page), '「剧情回顾」 is on screen on the level select');
      check(await page.evaluate(() => { const c = document.querySelector('[data-testid="open-story-log"]').getBoundingClientRect(); return c.height >= 40 && [].every.call(document.querySelectorAll('.hud > button'), b => { const r = b.getBoundingClientRect(); return r.right <= c.left || r.left >= c.right || r.bottom <= c.top || r.top >= c.bottom; }); }),
        'it is ≥ 40 px tall and clear of the HUD');
      await shot(page, vp.name + '-select');
      await page.tap(T('open-story-log'));
      await page.waitForSelector(T('story-log'));
      check((await page.$$(T('story-log') + ' .slog-item')).length === scene.keys.length, 'the story log lists the ' + scene.keys.length + ' seen scenes');
      await page.tap(T('story-scene-prologue') + ' .slog-head');
      check(await inViewport(page, '.slog-card') && await noHScroll(page), 'the story log fits the screen');
      check(await page.$$eval('.slog-head', bs => bs.every(b => b.getBoundingClientRect().height >= 40)), 'scene rows are ≥ 40 px tall');
      await sleep(250);
      await shot(page, vp.name + '-story-log');
      await page.tap(T('story-replay-prologue'));
      check(!!(await page.waitForSelector(T('dialogue'), { timeout: 3000 }).catch(() => null)) && (await state(page)).screen === 'select', 'a tap on 重播 plays the scene; no level starts');
      await page.tap(T('dialogue-skip'));
      check(await visible(page, 'story-log'), 'the story log is back after the replay');
      await page.tap(T('story-log-close'));
      check(await gone(page, 'story-log'), '✕ closes the story log');
      await ctx.close();
    }

    // ================================================================= review fixes: keys and focus
    {
      let ctx = null;
      const fresh = async (url, label) => { // a new context: an empty save
        if (ctx) await ctx.close();
        ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
        return freshPage(ctx, url, label, allProblems);
      };
      // ---- CR-1: Ctrl+Enter behind 设置 / 剧情回顾
      section('Ctrl+Enter: no run behind 设置 or 剧情回顾 (CR-1)');
      let page = await fresh(BASE + '?unlockall=1&nostory=1', 'ctrl-enter');
      await page.evaluate(() => { const D = SPICE.UI.debug; D.gotoLevel('gate-1'); D.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-1').solution); });
      await page.click(T('open-settings'));
      await page.waitForSelector(T('settings'));
      await page.keyboard.press('Control+Enter');
      let st = await state(page);
      check(st.settings && !st.running, 'with 设置 open, Ctrl+Enter starts no run', { settings: st.settings, running: st.running });
      await page.click(T('settings-story-log'));
      await page.waitForSelector(T('story-log'));
      await page.keyboard.press('Control+Enter');
      st = await state(page);
      check(st.storyLog && !st.running, 'with 剧情回顾 open, Ctrl+Enter starts no run', { storyLog: st.storyLog, running: st.running });
      await sleep(2600);
      st = await state(page);
      check(!st.result && !st.lastResult, 'and no result card turns up behind the panel later', { result: st.result, lastResult: st.lastResult });
      await page.keyboard.press('Escape');
      await gone(page, 'story-log');
      await page.keyboard.press('Control+Enter');
      check(await waitFor(page, () => SPICE.UI.debug.state().result, null, 6000), 'with nothing open, Ctrl+Enter runs the tests (result card)');

      // ---- CR-2: the keyboard carries on with the dialogue after a panel was closed with the mouse
      section('Space / Enter after closing 回看 or 设置 with the mouse (CR-2)');
      page = await fresh(BASE, 'cr2');
      await setSpeed(page, 'instant');
      await startOpening(page);
      await page.click(T('dialogue-log'));
      await page.click(T('dialogue-log-close'));
      await gone(page, 'dialogue-log-panel');
      check(await focusId(page) === 'dialogue-next', 'closing 回看 puts the focus on 「继续」', await focusId(page));
      await page.keyboard.press(' ');
      let d = (await state(page)).dialogue;
      check(d && d.index === 1 && !d.log, 'Space then advances the dialogue (回看 does not open again)', d);
      await page.click(T('open-settings'));
      await page.waitForSelector(T('settings'));
      await page.click(T('settings-close'));
      await gone(page, 'settings');
      check(await focusId(page) === 'dialogue-next', 'closing 设置 over a dialogue puts the focus on 「继续」', await focusId(page));
      await page.keyboard.press(' ');
      st = await state(page);
      check(st.dialogue && st.dialogue.index === 2 && !st.settings, 'Space then advances the dialogue (设置 does not open again)', { d: st.dialogue, settings: st.settings });
      await page.click(T('open-settings'));
      await page.click(T('settings-close'));
      await page.keyboard.press('Enter');
      check((await state(page)).dialogue.index === 3, 'and so does Enter');
      await page.click(T('dialogue-skip'));
      await gone(page, 'dialogue');
      await page.click(T('open-settings'));
      await page.click(T('settings-close'));
      check(await focusId(page) === 'open-settings', 'with no dialogue, closing 设置 gives the focus back to the gear', await focusId(page));

      // (CR-5, Esc in the 粘贴文本 box, went with that box in v1.2: 设置 has no text field, one Esc closes it — checked above)

      // ---- K-X1: Tab stays inside the overlay on top
      section('Tab / Shift+Tab stay inside the overlay on top and wrap around (K-X1)');
      page = await fresh(BASE + '?unlockall=1', 'focus-trap');
      // presses Tab (or Shift+Tab) `n` times; returns where the focus was after each press
      const tabWalk = async (rootSel, key, n) => {
        const out = [];
        for (let i = 0; i < n; i++) {
          await page.keyboard.press(key);
          out.push(await page.evaluate(sel => {
            const root = document.querySelector(sel), a = document.activeElement;
            const all = [].filter.call(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]'), el => !el.disabled && el.tabIndex >= 0 && el.getClientRects().length > 0);
            return { inside: !!a && root.contains(a) && a !== document.body, i: all.indexOf(a), n: all.length };
          }, rootSel));
        }
        return out;
      };
      const trapped = async (name, rootSel) => {
        const n = (await tabWalk(rootSel, 'Tab', 1))[0].n;
        const fwd = await tabWalk(rootSel, 'Tab', n + 2), back = await tabWalk(rootSel, 'Shift+Tab', n + 2);
        const seenAll = new Set(fwd.map(x => x.i)).size === n && new Set(back.map(x => x.i)).size === n;
        const order = fwd.every((x, k) => k === 0 || x.i === (fwd[k - 1].i + 1) % n) && back.every((x, k) => k === 0 || x.i === (back[k - 1].i - 1 + n) % n);
        check(n >= 1 && fwd.concat(back).every(x => x.inside && x.i >= 0), name + ': the focus never leaves it (' + n + ' stops)', fwd.concat(back).filter(x => !x.inside || x.i < 0).slice(0, 3));
        check(seenAll && order, name + ': Tab and Shift+Tab reach every stop in order and wrap around', { fwd: fwd.map(x => x.i), back: back.map(x => x.i) });
      };
      await setSpeed(page, 'instant');
      await startOpening(page);
      // the dialogue: its own buttons, then the HUD, which stays on screen above it (round 4, K-2d); nothing behind
      {
        const RING = ['dialogue-log', 'dialogue-skip', 'dialogue-next', 'open-manual', 'open-settings', 'mute'];
        const walk = async k => { const out = []; for (let i = 0; i < RING.length + 2; i++) { await page.keyboard.press(k); out.push(await focusId(page)); } return out; };
        const fwd = await walk('Tab'), back = await walk('Shift+Tab');
        const inOrder = (seq, step) => seq.every((id, k) => RING.indexOf(id) >= 0 && (k === 0 || RING.indexOf(id) === (RING.indexOf(seq[k - 1]) + step + RING.length) % RING.length));
        check(inOrder(fwd, 1) && inOrder(back, -1) && new Set(fwd).size === RING.length,
          'dialogue: Tab and Shift+Tab go round 回看 / 跳过 / 继续 and the HUD buttons (说明 · 设置 · 声音), in order, and reach nothing behind', { fwd, back });
        const onTop = await page.evaluate(() => ['open-manual', 'open-settings', 'mute'].map(id => { const el = document.querySelector('[data-testid="' + id + '"]'), r = el.getBoundingClientRect(); const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return !!hit && el.contains(hit); }));
        check(onTop.every(Boolean), 'those HUD buttons are on top of the dialogue overlay (they can be clicked too)', onTop);
      }
      await page.click(T('dialogue-log'));
      await trapped('回看', T('dialogue-log-panel'));
      await page.click(T('open-settings'));
      await page.waitForSelector(T('settings'));
      await trapped('设置 (over 回看 and the dialogue)', T('settings'));
      await page.click(T('settings-close'));
      await gone(page, 'settings');
      await page.keyboard.press('Escape');
      await gone(page, 'dialogue-log-panel');
      await page.click(T('dialogue-skip'));
      await gone(page, 'dialogue');
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.click(T('open-manual'));
      await page.waitForSelector(T('manual'));
      await page.evaluate(() => document.activeElement.blur()); // from nowhere (the page body), Tab goes into the card
      await trapped('说明', T('manual'));
      await page.keyboard.press('Escape');
      await page.evaluate(async () => { const D = SPICE.UI.debug; D.setCircuit(SPICE.LEVELS[0].solution); await D.run(); });
      await page.waitForSelector(T('result-pass'));
      await trapped('result card', T('result-pass'));
      await page.click(T('retry'));
      await page.click(T('back'));
      await page.waitForSelector(T('level-select'));
      await page.click(T('open-story-log'));
      await page.waitForSelector(T('story-log'));
      await page.click('.slog-head');
      await trapped('剧情回顾 (one scene open)', T('story-log'));
      await page.keyboard.press('Escape');
      await gone(page, 'story-log');
      await page.keyboard.press('Tab');
      check(await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body), 'with no overlay open, Tab moves as usual');

      // ---- K-X3: one portrait per speaker
      section('portraits are built once per speaker; the talk animation still runs (K-X3)');
      page = await fresh(BASE, 'portrait-once');
      await setSpeed(page, 'slow');
      // v1.2: a speaker's portrait is the picture of the build (SPICE.ArtPack.portraitHtml, an <img> in .ap-art) or, without
      // one, the drawing (SPICE.Portraits.portrait, an <svg>); a build is counted once whichever of the two made it
      await page.evaluate(() => {
        const P = SPICE.Portraits, f = P.portrait, A = SPICE.ArtPack, g = A.portraitHtml; window.__built = [];
        let inPack = false;
        A.portraitHtml = function (who) { inPack = true; let out; try { out = g.apply(this, arguments); } finally { inPack = false; } if (out) window.__built.push(who); return out; };
        P.portrait = function (who) { if (!inPack) window.__built.push(who); return f.apply(this, arguments); };
      });
      await startOpening(page);
      await page.evaluate(() => { window.__built = []; }); // (the level screen has drawn its client's face already)
      const scene = await openingScene(page);
      const speakers = Array.from(new Set(scene.lines.map(l => l.who).filter(w => w !== 'narrator')));
      const firstTalk = scene.lines.findIndex(l => l.who !== 'narrator');
      let talked = null, sameNode = true, lastWho = null;
      for (let i = 0; i < scene.lines.length; i++) {
        if (i === firstTalk) talked = await page.evaluate(() => { const b = document.querySelector('.dlg-portrait'); return { talk: b.classList.contains('talk'), anim: getComputedStyle(b.querySelector('.ap-art') || b.querySelector('svg')).animationName, typing: SPICE.UI.debug.state().dialogue.typing }; });
        const who = scene.lines[i].who;
        if (who !== 'narrator') {
          const same = await page.evaluate(w => { const svg = document.querySelector('.dlg-portrait .ap-art') || document.querySelector('.dlg-portrait svg'); const m = window.__faces = window.__faces || {}; if (!m[w]) { m[w] = svg; return true; } return m[w] === svg; }, who);
          if (!same) sameNode = false;
          lastWho = who;
        }
        await page.click(T('dialogue-next')); // completes the line
        if (i === firstTalk) check(await page.evaluate(() => !document.querySelector('.dlg-portrait').classList.contains('talk')), 'the portrait stops talking when the line is complete');
        if (i < scene.lines.length - 1) await page.click(T('dialogue-next'));
      }
      const built = await page.evaluate(() => window.__built);
      check(speakers.length >= 2 && built.length === speakers.length && speakers.every(w => built.filter(b => b === w).length === 1),
        'the opening scene (' + scene.lines.length + ' lines, ' + speakers.length + ' speakers) builds each portrait once', built);
      check(sameNode && !!lastWho, 'a speaker who talks again gets the same portrait back (not a rebuilt one)');
      check(talked && talked.talk && talked.typing && talked.anim === 'talk', 'while a line is typed the portrait has the talk animation', talked);
      await page.click(T('dialogue-skip')).catch(() => {});
      await page.close();
      await ctx.close();
    }

    // ================================================================= DP-5: 继续游戏 after closing the page on the result card
    {
      section('继续游戏 plays the after-scene that a reload on the result card skipped (DP-5)');
      const mk = async (save, label) => {
        const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
        const page = await freshPage(ctx, BASE, label, allProblems);
        await page.evaluate(sv => { localStorage.setItem('spice.save.v1', sv); }, JSON.stringify(save));
        await page.reload();
        await page.waitForSelector(T('title-screen'));
        return { ctx, page };
      };
      const sceneOf = (page, fn) => page.evaluate(fn);
      // mos-1 passed, its after-scene never played (the page was closed on the result card)
      let { ctx, page } = await mk({ version: 1, done: { 'mos-1': { stars: 3, metrics: {} } }, circuits: {}, seen: { prologue: true, 'tier:mos:intro': true, 'lvl:mos-1:before': true, 'tut:mos-1': true }, settings: { sound: false, textSpeed: 'instant' } }, 'dp5');
      // The practice levels after mos-1 have no part in the scene on the main path.
      const want = await sceneOf(page, () => ({
        after: SPICE.MAIN_LEVELS.find(l => l.id === 'mos-1').dialogueAfter.map(l => l.text),
        before: SPICE.MAIN_LEVELS.find(l => l.id === 'mos-2').dialogueBefore.map(l => l.text),
      }));
      await page.click(T('start'));
      await page.waitForSelector(T('dialogue'));
      let st = await state(page);
      check(st.level === 'mos-2' && st.dialogue.total === want.after.length + want.before.length && await shownText(page) === want.after[0],
        'the scene starts with the after-dialogue of mos-1, then the opening of mos-2', { level: st.level, d: st.dialogue, first: await shownText(page) });
      for (let i = 0; i < want.after.length; i++) await page.click(T('dialogue-next'));
      check(await shownText(page) === want.before[0], 'the opening of mos-2 follows');
      await page.click(T('dialogue-skip'));
      await gone(page, 'dialogue');
      st = await state(page);
      check(st.save.seen['lvl:mos-1:after'] === true && st.save.seen['lvl:mos-2:before'] === true, 'both scenes are marked seen');
      await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); });
      await page.click(T('open-settings'));
      await page.click(T('settings-story-log'));
      check(!!(await page.$(T('story-scene-lvl:mos-1:after'))), '剧情回顾 lists the after-scene of mos-1');
      await ctx.close();
      // v1.4 (review P3-12): the last level of a tier passed, its after-scene and the tier's closing scene never
      // played. 继续游戏 plays them as one dialogue, and the next tier's opening with the level's before-scene as a
      // second one (as 「下一关」 does with the transition between them), not as one block
      ({ ctx, page } = await mk(await (async () => {
        const c0 = await browser.newContext({ locale: 'zh-CN' }); const p0 = await c0.newPage(); await p0.goto(BASE); await p0.waitForSelector(T('title-screen'));
        const sv = await p0.evaluate(() => {
          const s = { version: 1, done: {}, circuits: {}, seen: { prologue: true }, settings: { sound: false, textSpeed: 'instant' } };
          const M = SPICE.MAIN_LEVELS, first = M.find(l => l.tier === 'alu'), prev = M[M.indexOf(first) - 1];
          for (const l of M.slice(0, M.indexOf(first))) { s.done[l.id] = { stars: 1, metrics: {} }; s.seen['lvl:' + l.id + ':before'] = true; s.seen['lvl:' + l.id + ':after'] = true; s.seen['tut:' + l.id] = true; }
          SPICE.TIERS.filter(t => t.id !== 'alu').forEach(t => { s.seen['tier:' + t.id + ':intro'] = true; s.seen['tier:' + t.id + ':outro'] = true; });
          delete s.seen['lvl:' + prev.id + ':after']; delete s.seen['tier:' + prev.tier + ':outro'];
          return s;
        });
        await c0.close(); return sv;
      })(), 'dp5-tier'));
      const tw = await sceneOf(page, () => {
        const M = SPICE.MAIN_LEVELS, first = M.find(l => l.tier === 'alu'), prev = M[M.indexOf(first) - 1], st = SPICE.STORY;
        return { level: first.id, closing: prev.dialogueAfter.length + st.tierOutro[prev.tier].length, firstClosing: prev.dialogueAfter[0].text,
          opening: st.tierIntro.alu.length + first.dialogueBefore.length, firstOpening: st.tierIntro.alu[0].text };
      });
      await page.click(T('start'));
      await page.waitForSelector(T('dialogue'));
      st = await state(page);
      check(st.level === tw.level && st.dialogue.total === tw.closing && await shownText(page) === tw.firstClosing,
        '继续游戏 after the last level of a tier: first the after-scene and the tier\'s closing scene (' + tw.closing + ' lines)', { level: st.level, d: st.dialogue, want: tw });
      for (let i = 0; i < tw.closing; i++) await page.click(T('dialogue-next'));
      await page.waitForFunction(n => { const d = SPICE.UI.debug.state().dialogue; return d && d.total === n; }, tw.opening, { timeout: 5000 }).catch(() => {});
      st = await state(page);
      check(st.dialogue && st.dialogue.total === tw.opening && await shownText(page) === tw.firstOpening,
        'then, as a dialogue of its own, the new tier\'s opening and the level\'s before-scene (' + tw.opening + ' lines)', { d: st.dialogue, text: await shownText(page), want: tw });
      await page.click(T('dialogue-skip'));
      await gone(page, 'dialogue');
      st = await state(page);
      check(st.save.seen['tier:adder:outro'] === true && st.save.seen['tier:alu:intro'] === true && st.save.seen['lvl:' + tw.level + ':before'] === true, 'all three scenes are marked seen', st.save.seen);
      await ctx.close();
      // every level passed, the ending never played
      ({ ctx, page } = await mk(await (async () => {
        const c0 = await browser.newContext({ locale: 'zh-CN' }); const p0 = await c0.newPage(); await p0.goto(BASE); await p0.waitForSelector(T('title-screen'));
        const sv = await p0.evaluate(() => { const s = { version: 1, done: {}, circuits: {}, seen: { prologue: true }, settings: { sound: false, textSpeed: 'instant' } };
          SPICE.TIERS.forEach(t => { s.seen['tier:' + t.id + ':intro'] = true; s.seen['tier:' + t.id + ':outro'] = true; });
          SPICE.LEVELS.forEach(l => { s.done[l.id] = { stars: 1, metrics: {} }; s.seen['lvl:' + l.id + ':before'] = true; s.seen['lvl:' + l.id + ':after'] = true; });
          const last = SPICE.MAIN_LEVELS[SPICE.MAIN_LEVELS.length - 1]; delete s.seen['lvl:' + last.id + ':after']; delete s.seen['tier:' + last.tier + ':outro'];
          return s; });
        await c0.close(); return sv;
      })(), 'dp5-end'));
      // Resume the actual finale after the last board, including the full epilogue.
      const end = await sceneOf(page, () => { const L = SPICE.MAIN_LEVELS, last = L[L.length - 1], st = SPICE.STORY, all = last.dialogueAfter.concat((st.tierOutro || {})[last.tier] || []); return { n: all.length, first: all[0].text, epilogue: st.epilogue[0].text, count: st.epilogue.length }; });
      await page.click(T('start'));
      await page.waitForSelector(T('dialogue'));
      st = await state(page);
      check(st.screen === 'select' && st.dialogue.total === end.n && await shownText(page) === end.first, 'with every level passed, 继续游戏 plays the missed ending over the level list', { screen: st.screen, d: st.dialogue, want: end.n });
      await page.click(T('dialogue-skip'));
      await page.waitForFunction((n) => SPICE.UI.debug.state().dialogue?.total === n, end.count);
      check(await shownText(page) === end.epilogue && !(await state(page)).save.seen.epilogue, 'skipping the victory dialogue starts the unseen epilogue');
      await page.waitForSelector('.illustrated .scene-art[data-artwork=skyline]');
      await page.click(T('dialogue-skip'));
      await gone(page, 'dialogue');
      check((await state(page)).save.seen.epilogue === true, 'and marks the epilogue seen');
      await page.reload();
      await page.waitForSelector(T('title-screen'));
      await page.click(T('start'));
      await page.waitForSelector(T('level-select'));
      await sleep(200);
      check(!(await page.$(T('dialogue'))), 'the next 继续游戏 goes to the level list with no dialogue', await page.evaluate(() => { const st = SPICE.UI.debug.state(); return { d: st.dialogue, seen: Object.keys(st.save.seen).length, text: (document.querySelector('.dlg-text') || {}).textContent }; }));
      await ctx.close();
    }

    // ================================================================= dialogue text layout (K-X2), long names (phone-play-4)
    {
      // a story whose prologue holds every line length from 14 to 60 characters: at any box width some of them
      // would end with one or two characters alone on the last row
      const pack = JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), 'utf8'));
      const filler = '静电纪元的空气里永远带着电所以人人都顶着一头蓬蓬的爆炸头走在街上谁也不觉得奇怪'.repeat(2);
      pack.prologue = [];
      for (let n = 14; n <= 60; n++) pack.prologue.push({ who: n % 3 === 0 ? 'narrator' : n % 3 === 1 ? 'delta' : 'latot', text: filler.slice(0, n - 1) + '。' });
      const ORPHANS = () => {
        const P = /[，。！？：；、…—“”‘’（）()\s,.!?:;"']/;
        const rowsOf = el => { // the text of el, row by row
          const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), r = document.createRange(), rows = [];
          while (tw.nextNode()) { const node = tw.currentNode; let off = 0; for (const c of Array.from(node.nodeValue)) { r.setStart(node, off); r.setEnd(node, off + c.length); off += c.length; const rc = r.getClientRects()[0]; if (!rc || !rc.width) continue; const y = rc.top + rc.height / 2; let row = rows.find(x => Math.abs(x.y - y) < 8); if (!row) { row = { y, s: '' }; rows.push(row); } row.s += c; } }
          return rows.sort((a, b) => a.y - b.y).map(x => x.s);
        };
        window.__rows = rowsOf;
        window.__orphan = el => { const rows = rowsOf(el); if (rows.length < 2) return null; const last = rows[rows.length - 1]; return Array.from(last).filter(c => !P.test(c)).length <= 2 ? last : null; };
      };
      for (const vp of [{ name: 'phone 390×844', width: 390, height: 844, phone: true }, { name: 'phone 360×780', width: 360, height: 780, phone: true }, { name: 'desktop 1440×900', width: 1440, height: 900 }, { name: 'desktop 900×700', width: 900, height: 700 }]) {
        section(vp.name + ': no 1–2 characters alone on a last row, no reflow while typing (K-X2)');
        const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 }, vp.phone ? { hasTouch: true, isMobile: true } : {}));
        await ctx.addInitScript(p => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('spice.save.v1', JSON.stringify({ version: 1, done: {}, circuits: {}, seen: {}, settings: { sound: false, textSpeed: 'slow' } })); } });
        await ctx.addInitScript(ORPHANS);
        const page = await freshPage(ctx, BASE, 'kx2-' + vp.width, allProblems);
        // v1.2: no text can be stored in the browser any more; the test prologue is put into the loaded story, which is
        // what another text/story.zh-CN.json would have built in
        await page.evaluate(p => { SPICE.STORY.prologue = p; }, pack.prologue);
        check(await page.evaluate(() => SPICE.STORY.prologue.length) === pack.prologue.length, 'the test prologue is in use');
        await startOpening(page);
        // line 1 is being typed: the whole line is in the box, part of it visible, and aria-live has the line
        const typing = await page.evaluate(() => { const t = document.querySelector('.dlg-text'), live = document.querySelector('.dlg-card [aria-live]'); const lr = live.getBoundingClientRect();
          return { typing: SPICE.UI.debug.state().dialogue.typing, all: t.textContent, hidden: t.querySelectorAll(':scope > span.off').length, live: live.textContent, polite: live.getAttribute('aria-live'), liveSize: lr.width * lr.height, caretW: (() => { const c = t.querySelector('.caret'); return getComputedStyle(c).position; })() }; });
        check(typing.typing && typing.all === pack.prologue[0].text && typing.hidden > 0, 'while a line is typed the whole line is laid out, the rest not visible', typing);
        check(typing.live === pack.prologue[0].text && typing.polite === 'polite' && typing.liveSize <= 4, 'the aria-live text reads the whole line (off screen, once per line)', typing);
        check(typing.caretW === 'absolute', 'the caret is out of the flow (takes no width)');
        const res = await page.evaluate(async n => {
          const out = { orphans: [], moved: [], narrowed: 0, wouldOrphan: 0, shownGrows: true, lines: 0 };
          const t = document.querySelector('.dlg-text');
          // where every character is, inside the text box (the box itself slides in when a dialogue opens)
          const pos = () => { const b = t.getBoundingClientRect(); return [].map.call(t.querySelectorAll(':scope > span'), sp => { const r = sp.getBoundingClientRect(); return Math.round((r.left - b.left) * 10) + ',' + Math.round((r.top - b.top) * 10); }).join(' '); };
          for (let i = 0; i < n; i++) {
            const start = pos(), shown0 = t.querySelectorAll(':scope > span:not(.off)').length;
            if (i < 6) { // let a few characters appear
              await new Promise(r => setTimeout(r, 130));
              const mid = t.querySelectorAll(':scope > span:not(.off)').length;
              if (!(mid > shown0)) out.shownGrows = false;
              if (pos() !== start) out.moved.push(t.textContent + ' (typing)');
            }
            if (SPICE.UI.debug.state().dialogue.typing) document.querySelector('[data-testid="dialogue-next"]').click(); // completes the line
            else if (i >= 6) out.moved.push('was not typing: ' + t.textContent);
            if (pos() !== start) out.moved.push(t.textContent);
            if (t.querySelector(':scope > span.off')) out.moved.push('not complete: ' + t.textContent);
            out.lines++;
            const o = window.__orphan(t);
            if (o) out.orphans.push(t.textContent + ' [' + o + ']');
            if (t.style.getPropertyValue('--orph')) { out.narrowed++; const keep = t.style.getPropertyValue('--orph'); t.style.removeProperty('--orph'); if (window.__orphan(t)) out.wouldOrphan++; t.style.setProperty('--orph', keep); }
            if (i < n - 1) document.querySelector('[data-testid="dialogue-next"]').click();
          }
          return out;
        }, pack.prologue.length);
        check(res.lines === pack.prologue.length && res.orphans.length === 0, 'dialogue box: none of the ' + res.lines + ' lines ends with 1–2 characters alone on a row', res.orphans.slice(0, 4));
        check(res.moved.length === 0 && res.shownGrows, 'no character changes place between the first typed character and the complete line', res.moved.slice(0, 3));
        check(res.narrowed >= 1 && res.wouldOrphan >= 1, 'the fallback was needed and used here (' + res.narrowed + ' lines narrowed by whole characters)', res);
        // 回看 lists the same lines
        await page.evaluate(() => document.querySelector('[data-testid="dialogue-log"]').click());
        const log = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-testid="dialogue-log-panel"] .log-line'), p => { const t = p.querySelector('.said') || p, who = p.querySelector('.who'); return { o: window.__orphan(t), cut: !!who && who.scrollWidth > who.clientWidth + 1, text: t.textContent }; }));
        check(log.length === pack.prologue.length && log.every(l => !l.o), '回看: none of the ' + log.length + ' lines ends with 1–2 characters alone on a row', log.filter(l => l.o).slice(0, 4));
        check(log.every(l => !l.cut), '回看: no speaker name is cut (「Latot la Noitcif」 included)', log.filter(l => l.cut).length);
        if (vp.width === 1440) {
          const nameRow = await page.evaluate(() => { const p = [].find.call(document.querySelectorAll('.log-line'), x => /Latot/.test((x.querySelector('.who') || {}).textContent || '')); const w = p.querySelector('.who').getBoundingClientRect(), s = p.querySelector('.said').getBoundingClientRect(); const other = [].find.call(document.querySelectorAll('.log-line:not(.narr):not(.wide-who)'), () => true).querySelector('.said').getBoundingClientRect(); return { above: w.bottom <= s.top + 1, name: p.querySelector('.who').textContent, saidLeft: Math.round(s.left), otherLeft: Math.round(other.left) }; });
          check(nameRow.above && nameRow.name === 'Latot la Noitcif' && nameRow.saidLeft === nameRow.otherLeft, 'the long name has a row of its own; its text lines up with the other lines', nameRow);
          await sleep(300);
          await shot(page, 'desktop-review-long-name');
        }
        // a narrower window: the lines are fitted again
        if (!vp.phone) {
          await page.setViewportSize({ width: vp.width - 173, height: vp.height });
          await sleep(350);
          const again = await page.evaluate(() => ({ log: [].filter.call(document.querySelectorAll('[data-testid="dialogue-log-panel"] .log-line'), p => window.__orphan(p.querySelector('.said') || p)).length, dlg: window.__orphan(document.querySelector('.dlg-text')) }));
          check(again.log === 0 && !again.dlg, 'after a resize there is still no such row (回看 and the dialogue box)', again);
        }
        await page.evaluate(() => { document.querySelector('[data-testid="dialogue-log-close"]').click(); document.querySelector('[data-testid="dialogue-skip"]').click(); });
        await gone(page, 'dialogue');
        // 剧情回顾 shows the same scene
        await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); document.querySelector('[data-testid="open-settings"]').click(); document.querySelector('[data-testid="settings-story-log"]').click(); document.querySelector('[data-testid="story-scene-prologue"] .slog-head').click(); });
        const slog = await page.evaluate(() => [].map.call(document.querySelectorAll('[data-testid="story-scene-prologue"] .log-line'), p => { const t = p.querySelector('.said') || p, who = p.querySelector('.who'); return { o: window.__orphan(t), cut: !!who && who.scrollWidth > who.clientWidth + 1 }; }));
        check(slog.length === pack.prologue.length && slog.every(l => !l.o && !l.cut), '剧情回顾: no such row and no cut name in the ' + slog.length + ' lines', slog.filter(l => l.o || l.cut).slice(0, 4));
        await ctx.close();
      }
    }

    // ================================================================= N1: a renamed character's name is measured, not estimated
    {
      // every transcript line under sel: is the name cut, does it have a row of its own, where does its text start
      const NAMES = sel => [].map.call(document.querySelectorAll(sel + ' .log-line'), p => {
        const w = p.querySelector('.who'), s = p.querySelector('.said') || p;
        if (!w) return { narr: true };
        const cs = getComputedStyle(w), wr = w.getBoundingClientRect(), sr = s.getBoundingClientRect(), r = document.createRange();
        r.selectNodeContents(w);
        const tr = r.getBoundingClientRect(), card = p.closest('.log-lines').getBoundingClientRect();
        return { who: w.textContent, wide: p.classList.contains('wide-who'), inline: cs.display === 'inline',
          cut: cs.display !== 'inline' && cs.overflow !== 'visible' && (w.scrollWidth > w.clientWidth || tr.width > wr.width + 0.05),
          out: tr.right > card.right + 0.5, above: wr.bottom <= sr.top + 1, saidLeft: Math.round(sr.left) };
      });
      const SAVE = { version: 1, done: {}, circuits: {}, seen: {}, hints: {}, settings: { sound: false, textSpeed: 'instant' } };
      for (const name of ['OMEGA-7', 'Mmmmmm']) {
        section('desktop 1440×900: 小伏 renamed 「' + name + '」 is not cut in 回看 and 剧情回顾 (N1)');
        const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
        await ctx.addInitScript(sv => { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); localStorage.setItem('spice.save.v1', JSON.stringify(sv)); } }, SAVE);
        const page = await freshPage(ctx, BASE, 'n1-' + name, allProblems);
        await page.evaluate(n => { SPICE.CHARACTERS.xiaofu.name = n; }, name); // what a text pack's characters.xiaofu.name does
        await startOpening(page);
        await page.evaluate(() => { const n = SPICE.UI.debug.state().dialogue.total; for (let i = 0; i < n - 1; i++) document.querySelector('[data-testid="dialogue-next"]').click(); document.querySelector('[data-testid="dialogue-log"]').click(); });
        await page.waitForSelector(T('dialogue-log-panel'));
        let ls = (await page.evaluate(NAMES, T('dialogue-log-panel'))).filter(l => !l.narr);
        let mine = ls.filter(l => l.who === name), others = ls.filter(l => l.who !== name && !l.wide);
        check(mine.length >= 2 && others.length >= 2, '回看 holds lines of 「' + name + '」 and of other speakers', { mine: mine.length, others: others.length });
        check(ls.every(l => !l.cut && !l.out), '回看: no speaker name is cut or runs out of the card', ls.filter(l => l.cut || l.out).slice(0, 3));
        check(mine.every(l => l.wide && l.above && l.saidLeft === others[0].saidLeft), '「' + name + '」 has a row of its own and its text lines up with the other lines', mine[0]);
        check(ls.filter(l => l.who === 'Δ').every(l => !l.wide && !l.above), 'a name that fits (Δ) stays in the name column', ls.find(l => l.who === 'Δ'));
        if (name === 'OMEGA-7') { await sleep(300); await shot(page, 'desktop-review-renamed'); }
        // a narrow window puts the name in front of the text; wide again, it is measured again
        await page.setViewportSize({ width: 800, height: 900 });
        await sleep(300);
        ls = (await page.evaluate(NAMES, T('dialogue-log-panel'))).filter(l => !l.narr);
        check(ls.every(l => l.inline && !l.cut && !l.wide), '800 px wide: every name runs in before its text, none is cut', ls.filter(l => !l.inline || l.cut || l.wide).slice(0, 3));
        await page.setViewportSize({ width: 1440, height: 900 });
        await sleep(300);
        ls = (await page.evaluate(NAMES, T('dialogue-log-panel'))).filter(l => !l.narr);
        check(ls.every(l => !l.cut) && ls.filter(l => l.who === name).every(l => l.wide && l.above), 'back at 1440 px: 「' + name + '」 has its own row again, nothing is cut', ls.filter(l => l.cut || (l.who === name && !l.wide)).slice(0, 3));
        await page.evaluate(() => { document.querySelector('[data-testid="dialogue-log-close"]').click(); document.querySelector('[data-testid="dialogue-skip"]').click(); });
        await gone(page, 'dialogue');
        // 剧情回顾, opened in a narrow window and then widened: its card keeps its width, the name must still get its row
        await page.setViewportSize({ width: 800, height: 900 });
        await page.evaluate(() => { const b = document.querySelector('[data-testid="tutorial-skip"]'); if (b) b.click(); document.querySelector('[data-testid="open-settings"]').click(); document.querySelector('[data-testid="settings-story-log"]').click(); document.querySelector('[data-testid="story-scene-prologue"] .slog-head').click(); });
        await sleep(200);
        ls = (await page.evaluate(NAMES, T('story-scene-prologue'))).filter(l => !l.narr);
        check(ls.some(l => l.who === name) && ls.every(l => l.inline && !l.cut), '剧情回顾 at 800 px: names run in before the text, none is cut', ls.filter(l => !l.inline || l.cut).slice(0, 3));
        await page.setViewportSize({ width: 1440, height: 900 });
        await sleep(300);
        ls = (await page.evaluate(NAMES, T('story-scene-prologue'))).filter(l => !l.narr);
        mine = ls.filter(l => l.who === name); others = ls.filter(l => l.who !== name && !l.wide);
        check(mine.length >= 1 && ls.every(l => !l.cut && !l.out), '剧情回顾 widened to 1440 px: no speaker name is cut', ls.filter(l => l.cut || l.out).slice(0, 3));
        check(mine.every(l => l.wide && l.above && l.saidLeft === others[0].saidLeft) && others.every(l => !l.above), '剧情回顾: 「' + name + '」 has a row of its own, the names that fit keep the name column', mine[0]);
        await ctx.close();
      }
    }

    // ================================================================= round 4: Esc on a dialogue (K-1)
    {
      section('desktop 1440×900: Esc on a dialogue arms the skip, and is ignored right after a panel closed (K-1)');
      const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const page = await freshPage(ctx, BASE, 'k1', allProblems);
      const skipText = () => page.$eval(T('dialogue-skip'), b => b.textContent).catch(() => null);
      page.setDefaultTimeout(4000);
      try { // (a build without the fix loses the dialogue at the first double Esc: the later blocks still run)
      const snap = async () => { const st = await state(page); return { d: st.dialogue && st.dialogue.index, seen: Object.keys(st.save.seen), level: st.level }; };
      await page.click(T('start'));
      await page.waitForSelector(T('dialogue'));
      // to line 3 of the opening (two clicks a line: finish the typing, go on)
      for (let i = 0; i < 12 && (await state(page)).dialogue.index < 2; i++) await page.click(T('dialogue-next'));
      const d0 = (await state(page)).dialogue;
      check(d0.index === 2 && d0.total >= 10, 'fresh save, 开始游戏: the opening is on line 3 of ' + d0.total, d0);
      // the reported case: 回看, Esc, Esc 150 ms later
      await page.click(T('dialogue-log'));
      await page.waitForSelector(T('dialogue-log-panel'));
      await page.keyboard.press('Escape');
      await sleep(150);
      await page.keyboard.press('Escape');
      await sleep(100);
      let sn = await snap();
      check(sn.d === 2 && sn.seen.length === 0 && !!(await page.$(T('dialogue'))) && !(await page.$(T('dialogue-log-panel'))),
        '回看, Esc, Esc 150 ms later: only 回看 closes; the dialogue stays on line 3 and save.seen is unchanged', sn);
      check(await skipText() === '跳过', 'that second Esc did not even arm the skip', await skipText());
      // the desktop player's case: Space on ✕ closes 回看, then Esc
      await page.click(T('dialogue-log'));
      await page.waitForSelector(T('dialogue-log-panel'));
      await page.keyboard.press(' ');
      await page.keyboard.press('Escape');
      sn = await snap();
      check(sn.d === 2 && sn.seen.length === 0 && !(await page.$(T('dialogue-log-panel'))), 'Space on ✕ closes 回看, an Esc right after it skips nothing', sn);
      // the same after 设置 and after 说明
      for (const [name, open, id] of [['设置', 'open-settings', 'settings'], ['说明', 'open-manual', 'manual']]) {
        await sleep(450);
        await page.click(T(open));
        await page.waitForSelector(T(id));
        await page.keyboard.press('Escape');
        await sleep(150);
        await page.keyboard.press('Escape');
        await sleep(100);
        sn = await snap();
        check(sn.d === 2 && sn.seen.length === 0 && !(await page.$(T(id))) && await skipText() === '跳过', name + ', Esc, Esc 150 ms later: only ' + name + ' closes, the dialogue stays', sn);
        check(await focusId(page) === 'dialogue-next', 'the focus is on 「继续」 after ' + name + ' closed', await focusId(page));
      }
      // one Esc, then 3 s of waiting: nothing changes
      await sleep(450);
      await page.keyboard.press('Escape');
      check(await skipText() === '再按一次 Esc 跳过', 'outside the guard, one Esc arms the skip: the button reads 「再按一次 Esc 跳过」', await skipText());
      check(await page.$eval(T('dialogue') + ' [role="status"]', e => e.textContent) === '再按一次 Esc 跳过', 'and a status line says so to screen readers');
      const fits = await page.evaluate(() => { const b = document.querySelector('[data-testid="dialogue-skip"]').getBoundingClientRect(), c = document.querySelector('.dlg-card').getBoundingClientRect(), n = document.querySelector('[data-testid="dialogue-next"]').getBoundingClientRect(); return b.left >= c.left && b.right <= n.left + 0.5 && b.height < 60; });
      check(fits, 'the longer label fits in the row of buttons, on one line');
      await shot(page, 'desktop-skip-armed');
      sn = await snap();
      check(sn.d === 2 && sn.seen.length === 0, 'the dialogue is still on line 3', sn);
      await sleep(3000);
      sn = await snap();
      check(sn.d === 2 && sn.seen.length === 0 && await skipText() === '跳过', 'one Esc and 3 s of waiting: nothing changed, the button reads 「跳过」 again', { sn, text: await skipText() });
      await page.keyboard.press('Escape');
      sn = await snap();
      check(sn.d === 2 && await skipText() === '再按一次 Esc 跳过', 'an Esc after those 3 s only arms again', sn);
      // going on with the dialogue takes the arming back
      await page.keyboard.press('Enter');
      sn = await snap();
      check(sn.d === 3 && await skipText() === '跳过', 'Enter goes to the next line and disarms', { sn, text: await skipText() });
      await page.keyboard.press('Escape');
      await sleep(2300);
      check((await snap()).d === 3 && await skipText() === '跳过', 'armed again, and it runs out again after 2 s');
      // a held key repeats: that is one press
      await page.keyboard.down('Escape');
      await page.keyboard.down('Escape');
      await page.keyboard.down('Escape');
      await page.keyboard.up('Escape');
      sn = await snap();
      check(sn.d === 3 && sn.seen.length === 0 && await skipText() === '再按一次 Esc 跳过', 'holding Esc down (key repeat) only arms', sn);
      // two Escs within 2 s skip
      await sleep(600);
      await page.keyboard.press('Escape');
      check(await gone(page, 'dialogue'), 'a second Esc within 2 s skips the scene');
      sn = await snap();
      check(sn.level === 'mos-1' && ['prologue', 'tier:mos:intro', 'lvl:mos-1:before'].every(k => sn.seen.includes(k)), 'the level starts and the three scenes are marked seen', sn);
      } catch (e) { check(false, 'the Esc checks ran to their end', String(e && e.message || e).split('\n')[0]); }
      await ctx.close();

      // 「跳过」 itself stays one click, armed or not
      const ctx2 = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      const p2 = await freshPage(ctx2, BASE, 'k1-click', allProblems);
      await startOpening(p2);
      await p2.click(T('dialogue-skip'));
      check(await gone(p2, 'dialogue') && (await state(p2)).save.seen.prologue === true, 'one click on 「跳过」 still skips at once');
      await p2.evaluate(() => { localStorage.removeItem('spice.save.v1'); });
      await p2.reload();
      await p2.waitForSelector(T('title-screen'));
      await startOpening(p2);
      await sleep(450);
      await p2.keyboard.press('Escape');
      const armedNow = await p2.$eval(T('dialogue-skip'), b => b.textContent).catch(() => null);
      check(armedNow === '再按一次 Esc 跳过', '(armed by one Esc)', armedNow);
      if (armedNow !== null) await p2.click(T('dialogue-skip'));
      check(await gone(p2, 'dialogue'), 'one click on the armed button skips too');
      await ctx2.close();

      // repair N-2: the armed label fits on narrow phones (a hardware keyboard on a 320 px wide screen)
      for (const vp of [{ width: 320, height: 568 }, { width: 360, height: 640 }, { width: 390, height: 844 }]) {
        const ctx3 = await browser.newContext({ locale: 'zh-CN', viewport: vp, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
        const p3 = await freshPage(ctx3, BASE, 'k1-narrow-' + vp.width, allProblems);
        try {
          await startOpening(p3);
          await sleep(450);
          await p3.keyboard.press('Escape');
          const g = await p3.evaluate(() => {
            const q = s => document.querySelector(s), r = e => e.getBoundingClientRect();
            const card = q('.dlg-card'), row = q('.dlg-actions'), cnt = q('.dlg-actions .count');
            const bs = ['dialogue-log', 'dialogue-skip', 'dialogue-next'].map(t => r(q('[data-testid="' + t + '"]')));
            const lh = parseFloat(getComputedStyle(cnt).lineHeight) || 18;
            return { text: q('[data-testid="dialogue-skip"]').textContent, cardOverflow: card.scrollWidth - card.clientWidth, rowRight: Math.round(r(row).right), nextRight: Math.round(bs[2].right),
              tops: bs.map(b => Math.round(b.top)), heights: bs.map(b => Math.round(b.height)), overlap: bs[0].right > bs[1].left + 0.5 || bs[1].right > bs[2].left + 0.5,
              count: cnt.getClientRects().length ? { h: Math.round(r(cnt).height), lines: Math.round(r(cnt).height / lh) } : null };
          });
          check(g.text === '再按一次 Esc 跳过' && g.cardOverflow <= 0 && g.nextRight <= g.rowRight + 0.5 && !g.overlap && g.heights[1] < 60 && Math.max(...g.tops) - Math.min(...g.tops) <= 2 && (!g.count || g.count.lines <= 1),
            vp.width + '×' + vp.height + ': the armed 「再按一次 Esc 跳过」 fits in the row of buttons, nothing overflows or wraps (N-2)', g);
          await shot(p3, 'narrow-' + vp.width + '-skip-armed');
          await sleep(2300);
          const back = await p3.evaluate(() => { const c = document.querySelector('.dlg-actions .count'); return { text: document.querySelector('[data-testid="dialogue-skip"]').textContent, count: c.getClientRects().length > 0 && c.textContent }; });
          check(back.text === '跳过' && !!back.count, vp.width + '×' + vp.height + ': after 2 s the button reads 「跳过」 and the line counter is shown again', back);
        } catch (e) { check(false, 'the narrow armed checks ran to their end at ' + vp.width, String(e && e.message || e).split('\n')[0]); }
        await ctx3.close();
      }
    }

    // ================================================================= round 4: 回看 is opaque (K-6)
    {
      for (const vp of [{ width: 390, height: 844, phone: true }, { width: 1440, height: 900 }]) {
        section((vp.phone ? 'phone' : 'desktop') + ' ' + vp.width + '×' + vp.height + ': the dialogue line does not show through 回看 (K-6)');
        const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: 1 }, vp.phone ? { hasTouch: true, isMobile: true } : {}));
        const page = await freshPage(ctx, BASE, 'k6-' + vp.width, allProblems);
        await startOpening(page);
        await page.evaluate(() => { for (let i = 0; i < 9; i++) document.querySelector('[data-testid="dialogue-next"]').click(); document.querySelector('[data-testid="dialogue-log"]').click(); });
        await page.waitForSelector(T('dialogue-log-panel'));
        await sleep(500);
        const geo = await page.evaluate(() => {
          const c = document.querySelector('.log-card').getBoundingClientRect(), t = document.querySelector('.dlg-text').getBoundingClientRect();
          const bg = getComputedStyle(document.querySelector('.log-card')).backgroundColor;
          return { card: { x: Math.ceil(c.left) + 4, y: Math.ceil(c.top) + 6, width: Math.floor(c.width) - 8, height: Math.floor(c.height) - 10 }, under: t.bottom > c.top && t.top < c.bottom && t.right > c.left && t.left < c.right, bg };
        });
        check(geo.under, 'the dialogue line lies under the 回看 card (the case of phone F8)', geo);
        const m = /rgba?\(([^)]+)\)/.exec(geo.bg), parts = m ? m[1].split(',').map(Number) : [];
        check(parts.length === 3 || parts[3] >= 0.999, 'the card\'s background is opaque', geo.bg);
        // pixels: the card looks the same with and without the dialogue text behind it
        const a = await page.screenshot({ clip: geo.card });
        await page.evaluate(() => { document.querySelector('.dlg-box').style.visibility = 'hidden'; });
        const b = await page.screenshot({ clip: geo.card });
        await page.evaluate(() => { document.querySelector('.dlg-box').style.visibility = ''; });
        const a2 = await page.screenshot({ clip: geo.card });
        check(a.equals(a2), '(the screenshot of the card is stable)');
        check(a.equals(b), 'pixel for pixel, the card is the same with and without the dialogue box behind it');
        await shot(page, (vp.phone ? 'phone' : 'desktop') + '-review-opaque');
        await ctx.close();
      }
    }

    // (round 4 K-5, the armed 「恢复内置文本」 button, went with the 剧情文本 section in v1.2)

    section('console / network');
    const problems = [].concat.apply([], allProblems);
    check(problems.length === 0, 'no console errors, page errors, UI warnings or network requests', problems.slice(0, 5));
  } finally {
    await browser.close();
  }
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
