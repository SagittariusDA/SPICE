// Browser checks for the story text (docs/CONTRACT.md §10, src/textpack.js). Since v1.2 the text comes only from
// text/story.zh-CN.json, inlined by the build; the game has no way to change it. Checked here: the lines the player
// reads are the lines of that file (序章, a level's dialogue, 任务 panel, 剧情回顾), an override a v1.1 game stored
// (ignored, removed at start, the save untouched), and that neither 设置 nor the page carries an import, an export
// or the rewrite prompt. Standalone Playwright script like tests/e2e.js:
//   node build.js && node tests/e2e-textpack.js [-v]
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const PAGE_URL = pathToFileURL(DIST).href + '?fast=1&unlockall=1';
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
// the built-in text of the build under test: text/story.zh-CN.json with the side levels' text (text/side-*.json, v1.2)
// merged in, as build.js inlines it; for the fixture build (SPICE_DIST=dist/SPICE-fixtures.html) the fixtures' text too
const BASE = (() => {
  const TP = require(path.join(ROOT, 'src', 'textpack.js')).TextPack, B = require(path.join(ROOT, 'build.js'));
  return JSON.parse(TP.stringify(TP.loadBuiltin(/fixtures/.test(path.basename(DIST)) ? { extra: [B.FIXTURE_TEXT] } : undefined)));
})();
const V11 = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'textpack', 'story-v1.1.zh-CN.json'), 'utf8'));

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
async function shot(page, name, opts) {
  const p = path.join(SHOTS, 'textpack-' + name + '.png');
  await page.screenshot(Object.assign({ path: p }, opts || {}));
  console.log('  shot ' + path.relative(ROOT, p));
}
function watch(page, label) {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(label + ' console.error: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) problems.push(label + ' network request: ' + r.url()); });
  return problems;
}
const T = id => '[data-testid=' + id + ']';

const ready = page => page.waitForFunction(() => window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.LEVELS && SPICE.TextPack);
const toastText = page => page.evaluate(() => { const t = document.querySelector('.toast span'); return t ? t.textContent : null; });
const plain = s => String(s).replace(/\s+/g, '');
// every line of the dialogue that opens when entering `level` on a fresh save: [{ who, text }] as the player reads them
async function scene(page, level) {
  await page.evaluate(() => localStorage.removeItem('spice.save.v1'));
  await page.reload({ waitUntil: 'load' });
  await ready(page);
  page.evaluate((id) => { SPICE.UI.debug.gotoLevel(id, { story: true }); }, level).catch(() => {});
  const seen = [];
  try { await page.waitForSelector(T('dialogue'), { timeout: 5000 }); } catch (e) { return seen; }
  for (let k = 0; k < 120; k++) {
    let d = null;
    for (let j = 0; j < 40; j++) {
      d = await page.evaluate(() => SPICE.UI.debug.state().dialogue);
      if (!d || !d.typing) break;
      await page.click(T('dialogue-next')).catch(() => {});
      await sleep(30);
    }
    if (!d) break;
    const t = await page.evaluate(() => { const n = document.querySelector('[data-testid=dialogue]'); return n ? n.textContent : null; });
    if (t == null) break;
    seen.push({ who: d.who, text: t });
    await page.click(T('dialogue-next')).catch(() => {});
    await sleep(40);
  }
  return seen;
}
// every wanted line is on screen in order, one dialogue step each
function sameLines(seen, want) {
  if (seen.length !== want.length) return 'shown ' + seen.length + ' lines, the file has ' + want.length;
  for (let i = 0; i < want.length; i++) {
    if (!plain(seen[i].text).includes(plain(want[i].text))) return 'line ' + i + ': shown "' + seen[i].text.slice(0, 60) + '", the file has "' + want[i].text.slice(0, 60) + '"';
    if (want[i].who !== 'narrator' && seen[i].who !== want[i].who) return 'line ' + i + ': speaker ' + seen[i].who + ', the file has ' + want[i].who;
  }
  return '';
}
const NEW_FIRST = BASE.levels['mos-1'].before[0].text;
const OLD_FIRST = V11.levels['mos-1'].before[0].text;
const STORED_LINE = '哎哟——谁把电池箱摆在路中间的！';

// ---------------------------------------------------------------- the text of the file is the text of the game
async function desktop(browser) {
  section('desktop 1440×900: the game shows text/story.zh-CN.json');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = watch(page, 'desktop');
  try {
    await page.goto(PAGE_URL);
    await ready(page);
    check(NEW_FIRST !== OLD_FIRST, 'the file is not the v1.1 text any more (first line of mos-1 differs)', NEW_FIRST);
    check(await page.evaluate(b => JSON.stringify(SPICE.STORY_TEXT) === b, JSON.stringify(BASE)), 'SPICE.STORY_TEXT is text/story.zh-CN.json with text/side-*.json merged in');
    const lv = await page.evaluate(() => SPICE.LEVELS.map(l => ({ id: l.id, client: l.client, brief: l.brief, fact: l.fact, before: l.dialogueBefore, after: l.dialogueAfter })));
    // (a side level, v1.2: its text comes from text/side-*.json; it has no scenes, and its fact may be left out)
    const lns = v => JSON.stringify(v || []);
    const off = lv.filter(l => { const t = BASE.levels[l.id]; return !t || l.client !== t.client || l.brief !== t.brief || l.fact !== (t.fact || '') || lns(l.before) !== lns(t.before) || lns(l.after) !== lns(t.after); }).map(l => l.id);
    check(lv.length >= 16 && off.length === 0, 'every level carries the files\' client, brief, fact and both scenes (' + lv.length + ' levels)', off);
    const sideIds = Object.keys(BASE.levels).filter(id => /s\d$/.test(id));
    check(lv.filter(l => /s\d$/.test(l.id)).length === sideIds.length && lv.filter(l => /s\d$/.test(l.id)).every(l => !(l.before || []).length && !(l.after || []).length),
      'the side levels of text/side-*.json are all in the game, with no scene (' + sideIds.length + ')');
    const gone = await page.evaluate(() => ['current', 'base', 'hasOverride', 'overrideInfo', 'setOverride', 'clearOverride', 'exportText', 'promptText', 'mountSettings', 'takeNotice'].filter(k => k in SPICE.TextPack).concat(['resolveStoryText', 'STORY_PROMPT', 'ART_PROMPT', 'STORY_TEXT_ACTIVE', 'STORY_TEXT_BASE'].filter(k => k in SPICE)));
    check(gone.length === 0, 'the page has no override, export or prompt API', gone);
    const html = fs.readFileSync(DIST, 'utf8');
    check(!/导出文本|导入文本|粘贴文本|恢复内置文本|导出改绘提示词|导出参考图/.test(html) && html.indexOf('改写提示：《SPICE') < 0 && html.indexOf('去 AI 味') < 0, 'the built page has no import or export wording and does not carry the rewrite prompt');

    // ---- 序章 + mos-1, as the player reads them
    const seen = await scene(page, 'mos-1');
    const want = BASE.prologue.concat(BASE.tiers.mos.intro, BASE.levels['mos-1'].before);   // 序章, the tier's opening, the level's scene
    check(sameLines(seen, want) === '', '序章, the tier\'s opening and mos-1\'s scene show the file\'s lines, in order (' + want.length + ' lines)', sameLines(seen, want));
    check(!seen.some(l => plain(l.text).includes(plain(OLD_FIRST))), 'the v1.1 line is not shown');
    await page.evaluate(() => { SPICE.UI.debug.gotoLevel('mos-1', { story: true }); }).catch(() => {});
    await sleep(200);
    await page.waitForSelector(T('dialogue'), { timeout: 800 }).then(() => page.click(T('dialogue-skip')), () => {});
    const info = await page.evaluate(() => { const b = document.querySelector('.brief'); return b ? b.textContent : ''; });
    check(plain(info).includes(plain(BASE.levels['mos-1'].client)) && plain(info).includes(plain(BASE.levels['mos-1'].brief.replace(/[`*]/g, '')).slice(0, 12)), '任务 panel: the file\'s client and brief', info.slice(0, 120));
    await shot(page, 'desktop-1-mos1');

    // ---- 剧情回顾 reads the same file
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    await page.click(T('open-settings'));
    await page.waitForSelector(T('settings'));
    const set = await page.evaluate(() => { const s = document.querySelector('[data-testid=settings]'); return { heads: Array.from(s.querySelectorAll('h3')).map(h => h.textContent), areas: s.querySelectorAll('textarea').length, files: document.querySelectorAll('input[type=file]').length, ids: Array.from(document.querySelectorAll('[data-testid^="text-"]:not([data-testid^="text-speed"]), [data-testid=settings-text]')).map(n => n.getAttribute('data-testid')) }; });
    check(!set.heads.some(h => /剧情文本/.test(h)) && set.areas === 0 && set.files === 0 && set.ids.length === 0, '设置 has no 剧情文本 section, no text box and no file input', set);
    await shot(page, 'desktop-2-settings');
    if (await page.$(T('settings-story-log'))) {
      await page.click(T('settings-story-log'));
      await page.waitForSelector(T('story-log'));
      const heads = await page.$$eval('[data-testid=story-log] .slog-head', hs => { hs.forEach(b => b.click()); return hs.length; });   // panels are built on first use
      check(heads === 3, '剧情回顾 lists the three scenes just read', heads);
      const log = plain(await page.evaluate(() => document.querySelector('[data-testid=story-log]').textContent));
      const miss = want.filter(l => !log.includes(plain(l.text))).length;
      check(miss === 0, '剧情回顾 lists the lines just read, from the file (' + want.length + ' lines)', miss + ' lines missing');
      await page.click(T('story-log-close'));
    } else check(false, '剧情回顾 button in 设置');

    // ---- a later scene with other speakers
    for (const id of ['gate-3', 'add-2']) {
      const s2 = await scene(page, id);
      const tail = s2.slice(-BASE.levels[id].before.length);
      check(sameLines(tail, BASE.levels[id].before) === '', id + ': the opening scene shows the file\'s lines (' + BASE.levels[id].before.length + ' lines)', sameLines(tail, BASE.levels[id].before));
      await page.evaluate(() => { const s = document.querySelector('[data-testid=dialogue-skip]'); if (s) s.click(); });
    }

    check(problems.length === 0, 'desktop: no console errors or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- what a v1.1 game stored
async function stored(browser) {
  section('a v1.1 override under spice.text.v1: ignored, removed at start, the save untouched');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const problems = watch(page, 'stored');
  try {
    await page.goto(pathToFileURL(DIST).href);   // no URL flags: the way a player opens the file
    await ready(page);
    const before = await page.evaluate((a) => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1') || '{"version":1}');
      s.marker = 'kept-by-test';
      localStorage.setItem('spice.save.v1', JSON.stringify(s));
      // the two shapes v1.1 wrote: a bare pack, and a record with the pack inside
      localStorage.setItem('spice.text.v1', JSON.stringify({ format: 'spice-story-text', version: 1, savedAt: 1, name: 'my.json', text: a.pack, pack: a.pack, levels: a.pack.levels, prologue: a.pack.prologue }));
      sessionStorage.setItem('spice.text.notice', '已换上新文本。');
      return localStorage.getItem('spice.save.v1');
    }, { pack: { format: 'spice-story-text', version: 1, prologue: [{ who: 'narrator', text: '这是存在浏览器里的旧序章。' }], levels: { 'mos-1': { client: '旧委托人', before: [{ who: 'xiaofu', text: STORED_LINE }] } } } });
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    const after = await page.evaluate(() => ({ text: localStorage.getItem('spice.text.v1'), notice: sessionStorage.getItem('spice.text.notice'), save: localStorage.getItem('spice.save.v1'), first: SPICE.LEVELS[0].dialogueBefore[0].text, client: SPICE.LEVELS[0].client, pro: SPICE.STORY.prologue[0].text }));
    check(after.text === null && after.notice === null, 'spice.text.v1 (and the v1.1 notice) is removed at start', after);
    check(JSON.parse(after.save).marker === 'kept-by-test' && Object.keys(JSON.parse(after.save)).length >= Object.keys(JSON.parse(before)).length, 'spice.save.v1 is untouched', after.save.slice(0, 200));
    check(after.first === NEW_FIRST && after.client === BASE.levels['mos-1'].client && after.pro === BASE.prologue[0].text, 'the game carries the file\'s text, not the stored one', after);
    check((await toastText(page)) === null, 'quietly: no toast, no notice', await toastText(page));
    const dialogs = [];
    page.on('dialog', d => { dialogs.push(d.message()); d.dismiss().catch(() => {}); });
    // set the record again, then read the scene: scene() reloads, which removes it once more
    await page.evaluate((l) => localStorage.setItem('spice.text.v1', JSON.stringify({ format: 'spice-story-text', version: 1, levels: { 'mos-1': { before: [{ who: 'xiaofu', text: l }] } } })), STORED_LINE);
    const marker = await page.evaluate(() => localStorage.getItem('spice.save.v1'));
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    check((await page.evaluate(() => localStorage.getItem('spice.text.v1'))) === null && (await page.evaluate(() => localStorage.getItem('spice.save.v1'))) === marker, 'a bare pack is removed the same way; the save is the same string as before');
    const seen = await scene(page, 'mos-1');
    check(seen.length > 0 && !seen.some(l => l.text.includes(STORED_LINE)) && seen.some(l => plain(l.text).includes(plain(NEW_FIRST))), 'mos-1 shows the file\'s line, not the stored line', seen.slice(0, 3));
    await page.evaluate(() => { const s = document.querySelector('[data-testid=dialogue-skip]'); if (s) s.click(); });
    await page.evaluate(() => localStorage.setItem('spice.text.v1', '{broken'));
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    check((await page.evaluate(() => localStorage.getItem('spice.text.v1'))) === null && (await toastText(page)) === null && dialogs.length === 0, 'a damaged record is removed quietly too', dialogs);
    check(problems.length === 0, 'stored override: no console errors or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- phone
async function phone(browser) {
  section('phone 390×844 (touch): the file\'s text in the dialogue card');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const problems = watch(page, 'phone');
  try {
    await page.goto(PAGE_URL);
    await ready(page);
    await page.evaluate((l) => localStorage.setItem('spice.text.v1', JSON.stringify({ format: 'spice-story-text', version: 1, levels: { 'mos-1': { before: [{ who: 'xiaofu', text: l }] } } })), STORED_LINE);
    const seen = await scene(page, 'mos-1');
    const want = BASE.prologue.concat(BASE.tiers.mos.intro, BASE.levels['mos-1'].before);   // 序章, the tier's opening, the level's scene
    check(sameLines(seen, want) === '', 'phone: 序章 and mos-1 show the file\'s lines (' + want.length + ' lines)', sameLines(seen, want));
    check((await page.evaluate(() => localStorage.getItem('spice.text.v1'))) === null, 'phone: the stored override is gone');
    // the longest line of the file fits the card
    const all = [];
    Object.keys(BASE.levels).forEach(id => ['before', 'after'].forEach(k => (BASE.levels[id][k] || []).forEach(l => all.push({ id, k, text: l.text }))));
    const longest = all.sort((a, b) => b.text.length - a.text.length)[0];
    check(longest.text.length > 20, 'longest line of the file: ' + longest.id + ' ' + longest.k + ', ' + longest.text.length + ' characters');
    await page.evaluate(() => { const s = document.querySelector('[data-testid=dialogue-skip]'); if (s) s.click(); });
    await page.evaluate(() => localStorage.removeItem('spice.save.v1'));
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    page.evaluate((id) => { SPICE.UI.debug.gotoLevel(id, { story: true }); }, longest.id).catch(() => {});
    await page.waitForSelector(T('dialogue'), { timeout: 5000 });
    if (longest.k === 'before') {
      let found = false;
      for (let k = 0; k < 200 && !found; k++) {
        const t = await page.evaluate(() => { const n = document.querySelector('[data-testid=dialogue]'); return n ? n.textContent : null; });
        if (t == null) break;
        if (plain(t).includes(plain(longest.text))) { found = true; break; }
        await page.tap(T('dialogue-next')).catch(() => {});
        await sleep(40);
      }
      check(found, 'phone: the longest line is shown whole');
      const fit = await page.evaluate(() => { const c = document.querySelector('.dlg-card'), r = c.getBoundingClientRect(); return { x: r.x, w: r.width, bottom: r.bottom, sw: c.scrollWidth, cw: c.clientWidth, page: document.documentElement.scrollWidth }; });
      check(fit.x >= 0 && fit.x + fit.w <= 390 && fit.bottom <= 844 && fit.sw <= fit.cw + 1 && fit.page <= 391, 'phone: the card with the longest line fits 390 px', fit);
      await shot(page, 'phone-1-longest-line');
    }
    check(problems.length === 0, 'phone: no console errors or network requests', problems);
  } finally { await ctx.close(); }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run node build.js first'); process.exit(2); }
  fs.mkdirSync(SHOTS, { recursive: true });
  const t0 = Date.now();
  const browser = await chromium.launch();
  try {
    for (const part of [desktop, stored, phone]) {
      try { await part(browser); } catch (e) { check(false, part.name + ' threw', String(e && e.stack || e).slice(0, 600)); }
    }
  } finally {
    await browser.close();
  }
  console.log('\n' + (failed ? 'FAILED' : 'PASSED') + ': ' + passed + ' checks passed, ' + failed + ' failed (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
