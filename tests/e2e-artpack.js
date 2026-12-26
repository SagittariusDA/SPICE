// Browser checks for the built-in pictures (docs/CONTRACT.md §12, src/artpack.js). Since v1.2 the pictures come
// only from art/<slot>.<ext>, inlined by the build; the game has no way to change them. Checked here: the six
// shipped pictures where they show (dialogue box, 任务 face, title), the mirror from art/mirror.txt, the drawn
// figure that stands in when a built-in picture cannot be decoded, a build with no art files, a record a v1.1
// game stored (ignored, removed at start, the save untouched), and that 设置 has no 立绘 section.
// Standalone Playwright script like tests/e2e.js:
//   node build.js && node tests/e2e-artpack.js [-v] [--only=desktop|stored|fallback|noArt|phone|reduced]
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const DIST = process.env.SPICE_DIST || path.join(ROOT, 'dist', 'SPICE-MVP.html');
const URL_OF = file => pathToFileURL(file).href + '?fast=1&unlockall=1';
const PAGE_URL = URL_OF(DIST);
const SHOTS = process.env.SPICE_SHOTS || path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-artpack-'));
const KEY = 'spice.art.v1';
const ART = path.join(ROOT, 'art');
const SLOTS = ['delta', 'xiaofu', 'rewop', 'latot', 'title', 'order'];
const MIRROR = 'matrix(-1, 0, 0, 1, 0, 0)';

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
  fs.mkdirSync(SHOTS, { recursive: true });
  const p = path.join(SHOTS, 'artpack-' + name + '.png');
  await page.screenshot(Object.assign({ path: p }, opts || {}));
  console.log('  shot ' + path.relative(ROOT, p));
}
function watch(page, label) {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(label + ' console.error: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { if (!/^(file|data|blob):/.test(r.url())) problems.push(label + ' network request: ' + r.url()); });
  page.on('dialog', d => { problems.push(label + ' dialog: ' + d.message()); d.dismiss().catch(() => {}); });
  return problems;
}
const T = id => '[data-testid=' + id + ']';
const ready = page => page.waitForFunction(() => window.SPICE && SPICE.UI && SPICE.UI.debug && SPICE.ArtPack);
const text = (page, id) => page.evaluate(s => { const n = document.querySelector(s); return n ? n.textContent : null; }, T(id));
const visible = (page, sel) => page.evaluate(s => { const n = document.querySelector(s); if (!n) return false; const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden'; }, sel);
const store = page => page.evaluate(k => { const r = localStorage.getItem(k); return r ? JSON.parse(r) : null; }, KEY);
const toastText = page => page.evaluate(() => { const t = document.querySelector('.toast span'); return t ? t.textContent : null; });
const box = (page, sel) => page.evaluate(s => { const n = document.querySelector(s); if (!n) return null; const r = n.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }, sel);
const sideScroll = page => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
const broken = page => page.evaluate(() => Array.from(document.querySelectorAll('img')).filter(i => i.complete && !i.naturalWidth).length);
async function openSettings(page) { await page.click(T('open-settings')); await page.waitForSelector(T('settings')); }

async function speaker(page, level, who) {
  // a scene plays once per save: start from a clean one (清除进度 keeps the art; a save with nothing to clear has no
  // 清除进度 button, and is clean already)
  await freshTitle(page);
  page.evaluate((id) => { SPICE.UI.debug.gotoLevel(id, { story: true }); }, level).catch(() => {});
  try { await page.waitForSelector(T('dialogue'), { timeout: 5000 }); } catch (e) { return false; }
  for (let k = 0; k < 40; k++) {
    const d = await page.evaluate(() => SPICE.UI.debug.state().dialogue);
    if (!d) return false;
    if (d.who === who) return true;
    await page.click(T('dialogue-next'));
    await sleep(30);
  }
  return false;
}
const endDialogue = async (page) => { for (let k = 0; k < 60 && await visible(page, T('dialogue')); k++) { await page.click(T('dialogue-skip')).catch(() => {}); await sleep(40); } };
// what the portrait box shows now
const portraitInfo = page => page.evaluate(() => {
  const b = document.querySelector('.dlg-portrait');
  if (!b) return null;
  const art = b.querySelector('.ap-art'), img = b.querySelector('.ap-img'), r = b.getBoundingClientRect();
  const cs = img ? getComputedStyle(img) : null, pic = b.querySelector('.ap-pic');
  const ir = img ? img.getBoundingClientRect() : null;
  return {
    w: Math.round(r.width), h: Math.round(r.height), svg: !!b.querySelector('svg[data-portrait]'), art: art ? art.getAttribute('data-art') : null,
    src: art ? art.getAttribute('data-art-src') : null, kind: img ? (/^data:image\/([a-z+]+)/.exec(img.src) || [])[1] : null,
    loaded: img ? img.complete && img.naturalWidth > 0 : false, nw: img ? img.naturalWidth : 0, nh: img ? img.naturalHeight : 0,
    fit: cs ? cs.objectFit : null, pos: cs ? cs.objectPosition : null, iw: ir ? Math.round(ir.width) : 0, ih: ir ? Math.round(ir.height) : 0,
    flip: pic ? getComputedStyle(pic).transform : null, lines: !!b.querySelector('.ap-lines'), hud: !!b.querySelector('.ap-hud'), rec: !!b.querySelector('.ap-rec.pt-rec'),
    holo: !!b.querySelector('.ap-pic.pt-holo'), inlineSvgInArt: art ? art.querySelectorAll('svg').length : 0,
  };
});
const faceInfo = page => page.evaluate(() => {
  const f = document.querySelector('.brief .face');
  if (!f) return null;
  const art = f.querySelector('.ap-art'), r = f.getBoundingClientRect(), img = f.querySelector('.ap-img');
  return { w: Math.round(r.width), h: Math.round(r.height), art: art ? art.getAttribute('data-art') : null, svg: !!f.querySelector('svg[data-portrait]'), same: img ? img.src : null };
});
const titleInfo = page => page.evaluate(() => {
  const t = document.querySelector('.title-art');
  const cv = document.querySelector('.panorama .cityscape');
  const panorama = cv && { w: cv.clientWidth, h: cv.clientHeight,
    painted: cv.getContext('2d').getImageData(Math.floor(cv.width / 2), Math.floor(cv.height / 2), 1, 1).data[3] > 0 };
  if (!t) return null;
  const w = t.querySelector('.ap-title'), img = t.querySelector('.ap-title .ap-img'), back = t.querySelector('.ap-title > svg');
  const r = w ? w.getBoundingClientRect() : null, cs = img ? getComputedStyle(img) : null;
  return {
    panorama, builtin: !!t.querySelector('svg[data-portrait=title]'), pack: !!w, w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
    backdrop: back ? back.getAttribute('data-portrait') : null, bolts: back ? back.querySelectorAll('.bolt').length : 0, figureInBackdrop: back ? !!back.querySelector('.delta-idle') : null,
    loaded: img ? img.complete && img.naturalWidth > 0 : false, nw: img ? img.naturalWidth : 0, nh: img ? img.naturalHeight : 0, fit: cs ? cs.objectFit : null, pos: cs ? cs.objectPosition : null,
    flip: cs ? cs.transform : null, breathing: !!t.querySelector('.ap-title-fig.delta-idle'),
  };
});
const BAD_PNG = 'data:image/png;base64,AAAA';
// what the open dialogue shows on its current line, once every picture has settled
async function lineInfo(page) {
  for (let j = 0; j < 40; j++) {
    const d = await page.evaluate(() => SPICE.UI.debug.state().dialogue);
    if (!d) return null;
    if (!d.typing) break;
    await page.click(T('dialogue-next'));
    await sleep(30);
  }
  await page.waitForFunction(() => Array.from(document.querySelectorAll('img.ap-img')).every(i => i.complete), null, { timeout: 5000 }).catch(() => {});
  await sleep(120); // the error event of a picture that just failed, and the redraw that follows it
  return page.evaluate(() => {
    const d = SPICE.UI.debug.state().dialogue, b = document.querySelector('.dlg-portrait');
    if (!d || !b) return null;
    const imgs = Array.from(b.querySelectorAll('img')), art = b.querySelector('[data-art]'), pic = b.querySelector('.ap-pic');
    const svg = b.querySelector('svg[data-portrait]');
    return {
      i: d.index, total: d.total, who: d.who, hidden: b.hidden, svg: svg ? svg.getAttribute('data-portrait') : null,
      art: art ? art.getAttribute('data-art') : null, src: art ? art.getAttribute('data-art-src') : null,
      imgs: imgs.length, loaded: imgs.filter(i => i.complete && i.naturalWidth > 0).length,
      flip: pic ? getComputedStyle(pic).transform : null,
      brokenAnywhere: Array.from(document.querySelectorAll('img')).filter(i => i.complete && !i.naturalWidth).length,
      want: SPICE.ArtPack.resolve(d.who).source,
    };
  });
}
// step through the open dialogue to its end → one lineInfo per line; each(info) may act on a line before it is left
async function walkLines(page, each) {
  const out = [];
  for (let k = 0; k < 120; k++) {
    const info = await lineInfo(page);
    if (!info) break;
    out.push(info);
    if (each) await each(info, out);
    if (!(await visible(page, T('dialogue')))) break;
    await page.click(T('dialogue-next'));
    await sleep(40);
  }
  return out;
}
async function freshTitle(page) {
  await page.evaluate(() => { SPICE.UI.debug.closeOverlays(); SPICE.UI.debug.showTitle(); });
  await page.click(T('title-settings'));
  if (await page.$(T('reset-progress'))) {
    await page.click(T('reset-progress'));
    await page.click(T('reset-confirm'));
  } else await page.click(T('settings-close'));
}
async function startStory(page, level) {
  await freshTitle(page);
  page.evaluate((id) => { SPICE.UI.debug.gotoLevel(id, { story: true }); }, level).catch(() => {});
  return page.waitForSelector(T('dialogue'), { timeout: 5000 }).then(() => true, () => false);
}
const brief = l => l.i + ':' + l.who + '[' + (l.hidden ? 'hidden' : (l.svg ? 'svg ' + l.svg : 'img ' + l.src + ' ' + l.loaded + '/' + l.imgs)) + (l.brokenAnywhere ? ' BROKEN' : '') + ']';
// the lines of `who`: how many, and how many of them come back after somebody else spoke
function returns(lines, who) {
  let n = 0, back = 0, seen = false, away = false;
  lines.forEach((l) => { if (l.who === who) { n++; if (seen && away) back++; seen = true; away = false; } else if (seen) away = true; });
  return { n: n, back: back };
}

// ---------------------------------------------------------------- the shipped build, desktop
async function desktop(browser) {
  section('desktop 1440×900: the six shipped pictures, where they show, the mirror, no 立绘 section');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = watch(page, 'desktop');
  try {
    await page.goto(PAGE_URL);
    await ready(page);
    const onDiskSlots = SLOTS.filter(s => fs.readdirSync(ART).some(f => f.replace(/\.[^.]+$/, '') === s));
    check(onDiskSlots.length === 6, 'art/ holds a picture for each of the six slots', fs.readdirSync(ART));
    const src = await page.evaluate(() => SPICE.ArtPack.SLOTS.map(s => { const r = SPICE.ArtPack.resolve(s); return s + ':' + r.source + (r.flip ? ':flip' : ''); }));
    check(JSON.stringify(src) === JSON.stringify(['delta:build:flip', 'xiaofu:build', 'rewop:build', 'latot:build', 'title:build', 'order:build']), 'every slot comes from the build; Δ is mirrored by art/mirror.txt', src);
    const same = await page.evaluate(() => SPICE.ArtPack.SLOTS.map(s => SPICE.ArtPack.resolve(s).url.length));
    const want = SLOTS.map(s => { const f = fs.readdirSync(ART).find(n => n.replace(/\.[^.]+$/, '') === s); const ext = path.extname(f).slice(1); return ('data:image/' + (ext === 'jpg' ? 'jpeg' : ext === 'svg' ? 'svg+xml' : ext) + ';base64,').length + fs.readFileSync(path.join(ART, f)).toString('base64').length; });
    check(JSON.stringify(same) === JSON.stringify(want), 'each picture in the page is the file in art/, byte for byte in length', { same, want });
    const gone = await page.evaluate(() => ['set', 'setMany', 'setFlip', 'clear', 'clearAll', 'mountSettings', 'promptText', 'referenceZip', 'importFiles'].filter(k => k in SPICE.ArtPack));
    check(gone.length === 0, 'SPICE.ArtPack has nothing that changes a picture', gone);

    // ---- title
    await page.waitForFunction(() => { const i = document.querySelector('.title-art .ap-title .ap-img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
    const ti = await titleInfo(page);
    check(ti.pack && ti.loaded && ti.nw === 1024 && ti.nh === 1280 && !ti.builtin, 'title: art/title.webp as it is (1024×1280), not the drawn figure', ti);
    check(ti.backdrop === 'title-backdrop' && ti.bolts === 2 && ti.figureInBackdrop === false, 'in front of the drawn backdrop: the Δ of traces and both arcs, no drawn figure', ti);
    check(ti.panorama && ti.panorama.painted && ti.panorama.w === 1440 && ti.panorama.h === 900 && ti.w === 0 && ti.h === 0,
      'the full canvas replaces the fallback title figure at 1440×900', ti);
    check(ti.fit === 'contain' && /100%$/.test(ti.pos), 'the fallback fits the whole figure and anchors it to the bottom', ti);
    check(ti.breathing && ti.flip === 'none', 'the figure breathes (.delta-idle) and is not mirrored', ti.flip);
    await shot(page, 'desktop-1-title');

    // ---- dialogue: each speaker
    for (const [level, who] of [['mos-1', 'xiaofu'], ['mos-1', 'delta'], ['add-2', 'rewop'], ['mos-5', 'latot']]) {
      check(await speaker(page, level, who), level + ' reaches ' + who);
      await page.waitForFunction(() => { const i = document.querySelector('.dlg-portrait .ap-img'); return i && i.complete; });
      const pi = await portraitInfo(page);
      check(pi.art === who && pi.src === 'build' && pi.kind === 'webp' && pi.loaded && pi.nw === 1024 && pi.nh === 1024, who + ': the dialogue box shows art/' + who + '.webp', pi);
      check(pi.w === 432 && pi.h === pi.w && pi.fit === 'contain' && /100%$/.test(pi.pos) && pi.iw === pi.w && pi.ih === pi.h, who + ': at 900 px tall the portrait fits its 48vh square, bottom-anchored', pi);
      check(!pi.svg && pi.inlineSvgInArt === 0, who + ': no drawn figure under or over the picture', pi);
      check(who === 'delta' ? pi.flip === MIRROR : pi.flip === 'none', who + (who === 'delta' ? ': mirrored (art/mirror.txt), so the figure faces the text' : ': not mirrored'), pi.flip);
      check(pi.lines === (who === 'rewop' || who === 'latot') && pi.hud === (who === 'rewop') && pi.rec === (who === 'rewop') && pi.holo === (who === 'latot'), who + ': ' + (who === 'rewop' ? 'scan lines, corner marks and the REC dot' : who === 'latot' ? 'scan lines and the hologram tint' : 'no broadcast or hologram effect'), pi);
      check((await broken(page)) === 0, who + ': no broken image');
      await shot(page, 'desktop-2-dialogue-' + who);
      await endDialogue(page);
    }

    // ---- 任务 face
    for (const [level, slot] of [['mos-1', 'xiaofu'], ['mos-5', 'latot'], ['mos-2', 'order']]) {
      await page.evaluate((id) => { SPICE.UI.debug.gotoLevel(id); }, level);
      await sleep(250);
      const fi = await faceInfo(page);
      const lv = await page.evaluate(() => { const i = document.querySelector('.brief .face .ap-img'); return !!i && i.complete && i.naturalWidth > 0; });
      check(!!fi && fi.art === slot && fi.w === 56 && fi.h === 56 && !fi.svg && lv, level + ': the 任务 face is art/' + slot + '.webp, 56×56', fi);
      await shot(page, 'desktop-3-face-' + slot, { clip: { x: 0, y: 0, width: 520, height: 320 } });
    }

    // ---- 设置 has no 立绘 or 剧情文本 section, and nothing takes a file
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    await openSettings(page);
    const set = await page.evaluate(() => {
      const s = document.querySelector('[data-testid=settings]');
      return { heads: Array.from(s.querySelectorAll('h3')).map(h => h.textContent), files: document.querySelectorAll('input[type=file]').length, areas: s.querySelectorAll('textarea').length,
        ids: Array.from(document.querySelectorAll('[data-testid^="art-"], [data-testid^="tp-"], [data-testid=settings-art], [data-testid=settings-text]')).map(n => n.getAttribute('data-testid')),
        words: /立绘|剧情文本|导入|导出|镜像|提示词/.test(s.textContent) };
    });
    check(!set.heads.some(h => /立绘|剧情文本/.test(h)) && set.heads.includes('文字速度') && set.heads.includes('声音'), '设置 shows 文字速度 and 声音, no 立绘 or 剧情文本', set.heads);
    check(set.files === 0 && set.areas === 0 && set.ids.length === 0 && !set.words, '设置 has no file input, text box, import, export or mirror control', set);
    await shot(page, 'desktop-4-settings');
    await page.click(T('settings-close'));
    await page.click(T('open-manual')).catch(() => {});
    const man = await page.evaluate(() => { const m = document.querySelector('[data-testid=manual]') || document.querySelector('.overlay[role=dialog]'); return m ? /导入图片|立绘|导入文本/.test(m.textContent) : null; });
    check(man === false, '说明 does not send the player to import pictures or text', man);
    check((await store(page)) === null, 'nothing is written under spice.art.v1');
    check(problems.length === 0, 'desktop: no console errors, dialogs or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- what a v1.1 game stored
async function stored(browser) {
  section('a v1.1 record under spice.art.v1: ignored, removed at start, the save untouched');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = watch(page, 'stored');
  try {
    await page.goto(PAGE_URL);
    await ready(page);
    // a save with progress in it, then what v1.1 left behind: imported pictures (one that cannot be decoded), a mirror
    await page.evaluate(() => SPICE.UI.debug.gotoLevel('mos-1'));
    const red = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#f00'; g.fillRect(0, 0, 64, 64); return c.toDataURL('image/png'); });
    const save = await page.evaluate((a) => {
      const s = JSON.parse(localStorage.getItem('spice.save.v1') || '{}');
      s.marker = 'kept-by-test';
      localStorage.setItem('spice.save.v1', JSON.stringify(s));
      localStorage.setItem(a.k, JSON.stringify({ version: 1, slots: { delta: { url: a.red, name: 'red.png', flip: false }, xiaofu: { url: a.bad, name: 'x.png' }, title: { url: a.red, flip: true }, rewop: { flip: true } } }));
      localStorage.setItem('spice.art.probe', '1');
      return localStorage.getItem('spice.save.v1');
    }, { k: KEY, red: red, bad: BAD_PNG });
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    const after = await page.evaluate(() => ({ art: localStorage.getItem('spice.art.v1'), probe: localStorage.getItem('spice.art.probe'), save: localStorage.getItem('spice.save.v1'), keys: Object.keys(localStorage).sort(),
      src: SPICE.ArtPack.SLOTS.map(s => { const r = SPICE.ArtPack.resolve(s); return s + ':' + r.source + (r.flip ? ':flip' : ''); }), dead: SPICE.ArtPack.deadSlots() }));
    check(after.art === null && after.probe === null, 'spice.art.v1 is removed at start', after.keys);
    check(JSON.parse(after.save).marker === 'kept-by-test' && Object.keys(JSON.parse(after.save)).length === Object.keys(JSON.parse(save)).length, 'spice.save.v1 is untouched', after.save.slice(0, 200));
    check(JSON.stringify(after.src) === JSON.stringify(['delta:build:flip', 'xiaofu:build', 'rewop:build', 'latot:build', 'title:build', 'order:build']) && after.dead.length === 0, 'the game shows the built-in pictures; the stored mirror on Rewop and the title is not applied', after);
    const toast = await toastText(page);
    check(toast === null, 'quietly: no toast', toast);
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    await page.waitForFunction(() => { const i = document.querySelector('.title-art .ap-title .ap-img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
    const ti = await titleInfo(page);
    check(ti.pack && ti.nw === 1024 && ti.nh === 1280 && ti.flip === 'none', 'title: art/title.webp, not the stored red square, not mirrored', ti);
    check(await speaker(page, 'mos-1', 'delta'), 'mos-1 reaches Δ');
    const pi = await portraitInfo(page);
    check(pi.art === 'delta' && pi.src === 'build' && pi.nw === 1024 && pi.flip === MIRROR, 'dialogue: art/delta.webp, not the stored red square', pi);
    await endDialogue(page);
    check(await speaker(page, 'mos-1', 'xiaofu'), 'mos-1 reaches 小伏');
    const px = await portraitInfo(page);
    check(px.art === 'xiaofu' && px.loaded && px.nw === 1024 && (await broken(page)) === 0, 'dialogue: art/xiaofu.webp, not the stored picture that cannot be decoded', px);
    await endDialogue(page);
    // a record that is not JSON at all
    await page.evaluate((k) => localStorage.setItem(k, '{not json'), KEY);
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    check((await page.evaluate((k) => localStorage.getItem(k), KEY)) === null && (await toastText(page)) === null, 'a damaged record is removed the same way, quietly');
    check(problems.length === 0, 'stored record: no console errors, dialogs or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- a built-in picture that cannot be decoded
async function fallback(browser) {
  section('fallback: a picture in art/ that no browser can decode → the drawn figure, for the whole scene');
  const artDir = path.join(TMP, 'art-dead');
  fs.mkdirSync(path.join(artDir, 'reference'), { recursive: true });
  fs.copyFileSync(path.join(ART, 'delta.webp'), path.join(artDir, 'delta.webp'));
  fs.copyFileSync(path.join(ART, 'latot.webp'), path.join(artDir, 'latot.webp'));
  // a PNG by its first bytes that no browser can decode: the build cannot know
  const dead = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('not a picture at all')]);
  fs.writeFileSync(path.join(artDir, 'xiaofu.png'), dead);
  fs.writeFileSync(path.join(artDir, 'title.png'), dead);
  fs.writeFileSync(path.join(artDir, 'README.md'), '# art\n');
  fs.writeFileSync(path.join(artDir, 'mirror.txt'), '# test\nlatot xiaofu\n');
  fs.copyFileSync(path.join(ART, 'rewop.webp'), path.join(artDir, 'reference', 'rewop.webp'));
  const dist = path.join(TMP, 'dead-art.html');
  require(path.join(ROOT, 'build.js')).build({ out: dist, artDir: artDir, quiet: true });
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = watch(page, 'fallback');
  try {
    await page.goto(URL_OF(dist));
    await ready(page);
    const src0 = await page.evaluate(() => Object.keys(SPICE.ART).sort().join() + ' flip=' + Object.keys(SPICE.ART_FLIP).sort().join());
    check(src0 === 'delta,latot,title,xiaofu flip=latot,xiaofu', 'the build inlines the four slot files and the mirror list; README.md, mirror.txt and art/reference are not pictures', src0);
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    await page.waitForFunction(() => !!document.querySelector('.title-art svg[data-portrait=title]'), null, { timeout: 10000 }).catch(() => {});
    const ti = await titleInfo(page);
    check(ti.builtin && !ti.pack && (await broken(page)) === 0, 'title: art/title.png cannot be decoded, the drawn title figure stands in', ti);
    check(await page.waitForFunction(() => !!document.querySelector('.title-art .bolt.on'), null, { timeout: 20000 }).then(() => true, () => false), 'the arcs flash');
    await shot(page, 'fallback-1-title');
    check(await startStory(page, 'mos-1'), 'mos-1 opens');
    const lines = await walkLines(page);
    console.log('  ' + lines.map(brief).join(' '));
    const dl = lines.filter(l => l.who === 'delta'), xl = lines.filter(l => l.who === 'xiaofu');
    check(returns(lines, 'delta').back >= 1 && dl.every(l => l.art === 'delta' && l.src === 'build' && l.loaded === 1 && !l.svg), 'every line of Δ shows art/delta.webp (' + dl.length + ' lines)', dl.map(brief));
    check(dl.every(l => l.flip === 'none'), 'Δ is not in this mirror.txt: not mirrored', dl.map(l => l.flip));
    check(xl.length >= 2 && returns(lines, 'xiaofu').back >= 1 && xl.every(l => l.svg === 'xiaofu' && !l.art), 'every line of 小伏 shows the drawn figure, also when 小伏 speaks again (' + xl.length + ' lines)', xl.map(brief));
    check(lines.every(l => l.brokenAnywhere === 0), 'no broken image on any line', lines.filter(l => l.brokenAnywhere).map(brief));
    await endDialogue(page);
    const fi = await faceInfo(page);
    check(!!fi && fi.svg && !fi.art, '任务 face (小伏): the drawn figure', fi);
    await shot(page, 'fallback-2-face', { clip: { x: 0, y: 0, width: 520, height: 320 } });
    const res = await page.evaluate(() => ['delta', 'xiaofu', 'latot', 'title', 'rewop'].map(s => { const r = SPICE.ArtPack.resolve(s); return s + ':' + r.source + ':' + r.flip; }).join(' ') + ' dead=' + SPICE.ArtPack.deadSlots().sort().join());
    check(res === 'delta:build:false xiaofu:builtin:false latot:build:true title:builtin:false rewop:builtin:false dead=title,xiaofu', 'resolve(): the dead slots are drawn (and a drawn figure is never mirrored); Latot mirrored by mirror.txt', res);
    check(await speaker(page, 'mos-5', 'latot'), 'mos-5 reaches Latot');
    const pl = await portraitInfo(page);
    check(pl.art === 'latot' && pl.loaded && pl.flip === MIRROR && pl.holo, 'Latot: the picture, mirrored, with the hologram tint', pl);
    await endDialogue(page);
    check(await speaker(page, 'add-2', 'rewop'), 'add-2 reaches Rewop');
    const pr = await portraitInfo(page);
    check(pr.svg && !pr.art, 'Rewop has no file in this folder: the drawn figure', pr);
    await endDialogue(page);
    // the fallback is for this visit only: nothing is stored about it
    check((await store(page)) === null, 'nothing about the failed pictures is stored');
    await page.reload({ waitUntil: 'load' });
    await ready(page);
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    await page.waitForFunction(() => !!document.querySelector('.title-art svg[data-portrait=title]'), null, { timeout: 10000 }).catch(() => {});
    check((await titleInfo(page)).builtin && (await broken(page)) === 0, 'after a reload the title falls back again, no broken image');
    check(problems.length === 0, 'fallback: no console errors, dialogs or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- a build without art files
async function noArt(browser) {
  section('a build with an empty art folder: the drawn figures everywhere');
  const artDir = path.join(TMP, 'art-none');
  fs.mkdirSync(artDir, { recursive: true });
  const dist = path.join(TMP, 'no-art.html');
  require(path.join(ROOT, 'build.js')).build({ out: dist, artDir: artDir, quiet: true });
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 } });
  const page = await ctx.newPage();
  const problems = watch(page, 'no-art');
  try {
    await page.goto(URL_OF(dist));
    await ready(page);
    const src = await page.evaluate(() => SPICE.ArtPack.SLOTS.map(s => SPICE.ArtPack.resolve(s).source).join());
    check(src === 'builtin,builtin,builtin,builtin,builtin,builtin', 'every slot is the drawn figure', src);
    const ti = await titleInfo(page);
    check(ti.builtin && !ti.pack, 'title: the drawn figure', ti);
    for (const [level, who] of [['mos-1', 'delta'], ['add-2', 'rewop'], ['mos-5', 'latot']]) {
      check(await speaker(page, level, who), level + ' reaches ' + who);
      const pi = await portraitInfo(page);
      check(pi.svg && !pi.art && pi.w === 168, who + ': the drawn portrait, 168 px', pi);
      await endDialogue(page);
    }
    check((await page.evaluate(() => document.querySelectorAll('img.ap-img').length)) === 0, 'no picture element anywhere');
    const compressedBytes = SLOTS.reduce((n, slot) => n + fs.statSync(path.join(ART, slot + '.webp')).size, 0);
    check(fs.statSync(DIST).size - fs.statSync(dist).size >= compressedBytes * 4 / 3,
      'the no-art build omits all base64 image bytes even when it still includes music');
    check(problems.length === 0, 'no art: no console errors, dialogs or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- phone
async function phone(browser) {
  section('phone 390×844 (touch): title, dialogue, face; landscape 844×390');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const problems = watch(page, 'phone');
  try {
    await page.goto(PAGE_URL);
    await ready(page);
    await page.waitForFunction(() => { const i = document.querySelector('.title-art .ap-title .ap-img'); return !!i && i.complete && i.naturalWidth > 0; }, null, { timeout: 10000 }).catch(() => {});
    const ti = await titleInfo(page);
    check(ti.pack && ti.loaded && ti.w === 0 && ti.panorama && ti.panorama.painted && ti.panorama.w === 390 && ti.panorama.h >= 390, 'a full-width portrait crop replaces the title figure on the phone', ti);
    check(!(await sideScroll(page)), 'the title has no sideways scrolling');
    await shot(page, 'phone-1-title');
    for (const [level, who] of [['mos-1', 'xiaofu'], ['mos-1', 'delta'], ['add-2', 'rewop'], ['mos-5', 'latot']]) {
      check(await speaker(page, level, who), level + ' reaches ' + who);
      await page.waitForFunction(() => { const i = document.querySelector('.dlg-portrait .ap-img'); return i && i.complete; });
      const pi = await portraitInfo(page);
      const b = await box(page, '.dlg-portrait'), card = await box(page, '.dlg-card');
      check(pi.art === who && pi.src === 'build' && pi.w === 304 && pi.h === pi.w && pi.loaded, who + ': the portrait uses 78vw on the phone', pi);
      check(b.y < card.y && b.y + b.h <= card.y + 20 && b.x >= 0 && b.x + b.w <= 390, who + ': the portrait sits above the dialogue card, not under it', { b, cardY: card.y });
      await shot(page, 'phone-2-dialogue-' + who);
      await endDialogue(page);
    }
    for (const [level, slot] of [['mos-5', 'latot'], ['mos-2', 'order'], ['mos-1', 'xiaofu']]) {
      await page.evaluate((id) => { SPICE.UI.debug.gotoLevel(id); }, level);
      await sleep(300);
      const tab = await page.evaluate(() => { const t = Array.from(document.querySelectorAll('.lv-tabs button')).find(b => /任务/.test(b.textContent)); if (t) t.click(); return !!t; });
      await sleep(200);
      const fi = await faceInfo(page);
      check(tab && fi && fi.art === slot && fi.w === 56 && fi.h === 56, level + ': the 任务 face on the phone is art/' + slot + '.webp, 56×56', fi);
      await shot(page, 'phone-3-face-' + slot);
    }

    // landscape
    await page.setViewportSize({ width: 844, height: 390 });
    await sleep(200);
    for (const [level, who] of [['add-2', 'rewop'], ['mos-1', 'delta']]) {
      check(await speaker(page, level, who), 'landscape: ' + level + ' reaches ' + who);
      await page.waitForFunction(() => { const i = document.querySelector('.dlg-portrait .ap-img'); return i && i.complete; });
      const pl = await portraitInfo(page);
      const bl = await box(page, '.dlg-portrait');
      check(pl.art === who && pl.loaded && pl.w === pl.h && pl.w >= 56 && bl.x >= 0 && bl.y >= 0 && bl.x + bl.w <= 844 && bl.y + bl.h <= 390, 'landscape 844×390, ' + who + ': the portrait is square and on screen', { pl: [pl.w, pl.h], bl });
      await shot(page, 'phone-4-landscape-dialogue-' + who);
      await endDialogue(page);
    }
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    await sleep(200);
    const tl = await titleInfo(page);
    check(tl.pack && tl.loaded && tl.panorama && tl.panorama.painted && tl.panorama.w === 780 && tl.panorama.h === 390,
      'landscape: the painting uses the full height and up to 2:1 width', tl);
    check(!(await sideScroll(page)), 'landscape: the title has no sideways scrolling');
    await shot(page, 'phone-5-landscape-title');
    check(problems.length === 0, 'phone: no console errors or network requests', problems);
  } finally { await ctx.close(); }
}

// ---------------------------------------------------------------- reduced motion
async function reduced(browser) {
  section('reduced motion');
  const ctx = await browser.newContext({ locale: 'zh-CN', viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' });
  const page = await ctx.newPage();
  try {
    await page.goto(pathToFileURL(DIST).href + '?unlockall=1');
    await ready(page);
    await page.evaluate(() => SPICE.UI.debug.showTitle());
    const anim = await page.evaluate(() => {
      const d = document.createElement('div'); d.className = 'dlg-portrait talk'; d.innerHTML = SPICE.ArtPack.portraitHtml('rewop') + SPICE.ArtPack.portraitHtml('latot'); document.body.appendChild(d);
      const all = Array.from(document.querySelectorAll('.ap-art, .ap-pic, .ap-rec, .ap-title-fig, .ap-img'));
      const run = all.filter((n) => { const c = getComputedStyle(n); return c.animationName !== 'none' && (parseFloat(c.animationDuration) > 0.01 || c.animationIterationCount === 'infinite'); }).map(n => n.className);
      d.remove(); return { n: all.length, run: run };
    });
    check(anim.n >= 6 && anim.run.length === 0, 'with reduced motion no picture animation keeps running (bob, REC blink, flicker, breathing)', anim);
  } finally { await ctx.close(); }
}

(async () => {
  if (!fs.existsSync(DIST)) { console.error('missing ' + DIST + ' — run node build.js first'); process.exit(2); }
  const browser = await chromium.launch();
  const only = (process.argv.find(a => /^--only=/.test(a)) || '').slice(7);
  const parts = { desktop, stored, fallback, noArt, phone, reduced };
  try {
    for (const k of Object.keys(parts)) {
      if (only && only !== k) continue;
      try { await parts[k](browser); } catch (e) { check(false, k + ' threw', String(e && e.stack || e).slice(0, 600)); }
    }
  } finally {
    await browser.close();
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* leave it */ }
  }
  console.log('\n' + (failed ? 'FAILED' : 'OK') + ': ' + passed + ' passed, ' + failed + ' failed');
  if (failed) { failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})();
