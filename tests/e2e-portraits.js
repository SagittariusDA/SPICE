#!/usr/bin/env node
// SPICE：静电纪元 — v1.1 portraits: standalone browser checks (like tests/e2e.js).
//   node tests/e2e-portraits.js [-v]
// v1.2: the game ships pictures in art/ (tests/e2e-artpack.js checks those); the drawings checked here are what
// shows when a picture is missing or cannot be decoded. So this script builds its own page from the current
// sources with an empty art folder, and checks the drawings there. SPICE_DIST names another page to check.
// Checks SPICE.Portraits (src/portraits.js) and the three places its art shows:
//   1. the module: every key gives an SVG (viewBox 0 0 160 160, under 14 KB, fresh ids per call, no <text>),
//      '' for narrator and unknown keys; the title art (viewBox 0 0 320 380, under 24 KB)
//   2. the title screen (1440×900 and 390×844): the art, its .bolt arcs and .delta-idle group, its width
//   3. the dialogue: Δ on the left, the others on the right (.dlg-box.right), 168 px on desktop and 96 px on
//      phones, .talk (the bob) while a line types and not after
//   4. the info panel: the client's portrait (小伏, Latot 档案) or the work-order icon (地下室安保, no "?")
//   5. reduced motion: no .talk, the blink lids stay hidden (eyes open)
//   6. construction (art review fixes, docs/NOTES-v11-fix-art.md): measured on the drawings' own geometry
//      (isPointInFill on the shapes, which some elements expose as ids or data-part="…" hooks) and, for Δ's far brow
//      as drawn (portrait and mirrored title head) and Latot's face and scanlines, on their pixels (the SVG drawn
//      to a canvas)
// Fails on any console error, page error, "[SPICE.UI]" warning or network request that is not file:/data:/blob:.
// Screenshots (deviceScaleFactor 1): shots/e2e-portraits-*.png
'use strict';
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const fs = require('fs');
const os = require('os');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-portraits-'));
const DIST = process.env.SPICE_DIST || (() => {
  const artDir = path.join(TMP, 'art');
  fs.mkdirSync(artDir);
  const out = path.join(TMP, 'SPICE-no-art.html');
  require(path.join(ROOT, 'build.js')).build({ out: out, artDir: artDir, quiet: true });
  return out;
})();
const URL0 = pathToFileURL(DIST).href;
const SHOTS = path.join(ROOT, 'shots');
const VERBOSE = process.argv.includes('-v');
const KEYS = ['delta', 'xiaofu', 'rewop', 'latot', 'order'];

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
  const p = path.join(SHOTS, 'e2e-portraits-' + name + '.png');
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
async function open(browser, label, opts, query) {
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', deviceScaleFactor: 1 }, opts));
  const page = await ctx.newPage();
  const problems = watch(page, label);
  await page.goto(URL0 + query);
  await page.waitForSelector('[data-testid=title-screen]');
  return { ctx, page, problems };
}
// start a level's story (or go on with the dialogue that is open) and stop on the first line said by `name`
// (a click finishes a typing line, the next one advances)
async function lineBy(page, levelId, name) {
  if (!(await page.$('[data-testid=dialogue]'))) {
    await page.evaluate(id => { SPICE.UI.debug.gotoLevel(id, { story: true }); }, levelId);
    await page.waitForSelector('[data-testid=dialogue]');
  }
  for (let i = 0; i < 120; i++) {
    const n = await page.$eval('.dlg-name', el => el.textContent).catch(() => null);
    if (n == null) return false;
    if (n.indexOf(name) === 0) return true;
    await page.click('[data-testid=dialogue-next]');
    await sleep(30);
  }
  return false;
}
const portraitState = page => page.evaluate(() => {
  const box = document.querySelector('.dlg-box'), pb = document.querySelector('.dlg-portrait');
  const svg = pb && pb.querySelector('svg');
  const r = pb && pb.getBoundingClientRect();
  let bb = null;
  try { const b = svg.getBBox(); bb = { w: Math.round(b.width), h: Math.round(b.height) }; } catch (e) { /* none */ }
  return {
    who: svg ? svg.getAttribute('data-portrait') : null, right: box.classList.contains('right'), hidden: pb.hidden,
    w: Math.round(r.width), h: Math.round(r.height), talk: pb.classList.contains('talk'),
    anim: svg ? getComputedStyle(svg).animationName : '', bb,
  };
});
async function clientFace(page, id) {
  await page.evaluate(i => SPICE.UI.debug.gotoLevel(i), id);
  await page.waitForSelector('[data-testid=level-screen]');
  return page.evaluate(i => {
    const f = document.querySelector('.brief .face'), svg = f && f.querySelector('svg');
    return { who: svg ? svg.getAttribute('data-portrait') : null, q: /\?/.test(f ? f.textContent : ''), client: SPICE.LEVELS.find(l => l.id === i).client };
  }, id);
}

async function moduleChecks(page) {
  section('SPICE.Portraits (in the page)');
  const r = await page.evaluate(KEYS => {
    const P = SPICE.Portraits, out = { api: !!(P && typeof P.portrait === 'function' && typeof P.titleArt === 'function'), keys: {} };
    if (!out.api) return out;
    const ids = s => [...s.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]);
    const all = new Set(); let clash = 0;
    for (const k of KEYS) {
      const a = P.portrait(k), b = P.portrait(k);
      const ia = ids(a), ib = ids(b);
      ia.concat(ib).forEach(i => { if (all.has(i)) clash++; all.add(i); });
      out.keys[k] = { svg: /^<svg [^>]*viewBox="0 0 160 160"/.test(a), bytes: a.length, text: /<text/.test(a), who: (a.match(/data-portrait="([^"]+)"/) || [])[1],
        fresh: ia.length > 0 && ia.every(i => ib.indexOf(i) < 0), q: /\?/.test(a.replace(/<[^>]*>/g, '')) };
    }
    const t = P.titleArt();
    out.title = { svg: /^<svg [^>]*viewBox="0 0 320 380"/.test(t), bytes: t.length, bolts: (t.match(/class="bolt /g) || []).length, idle: /class="delta-idle"/.test(t), text: /<text/.test(t) };
    out.none = [P.portrait('narrator'), P.portrait('nobody'), P.portrait()].every(s => s === '');
    out.clash = clash;
    return out;
  }, KEYS);
  check(r.api, 'SPICE.Portraits has portrait() and titleArt()');
  if (!r.api) return;
  for (const k of KEYS) {
    const o = r.keys[k];
    check(o.svg && o.who === k, k + ': an SVG with viewBox 0 0 160 160 and data-portrait="' + k + '"', o);
    check(o.bytes < 14 * 1024, k + ': under 14 KB (' + o.bytes + ' B)');
    check(!o.text && !o.q, k + ': no <text>, no "?"', o);
    check(o.fresh, k + ': fresh gradient/clip/mask ids on every call');
  }
  check(r.clash === 0, 'no id is used twice across all portraits drawn', r.clash);
  check(r.none, "portrait('narrator'), unknown keys and no key give ''");
  check(r.title.svg && r.title.bolts >= 2 && r.title.idle && !r.title.text, 'title art: viewBox 0 0 320 380, two .bolt arcs, a .delta-idle group, no <text>', r.title);
  check(r.title.bytes < 24 * 1024, 'title art: under 24 KB (' + r.title.bytes + ' B)');
}

async function desktop(browser) {
  section('desktop 1440×900: title, dialogue, info panel');
  const { ctx, page, problems } = await open(browser, 'desktop', { viewport: { width: 1440, height: 900 } }, '?unlockall=1');
  try {
    await moduleChecks(page);
    const t = await page.evaluate(() => {
      const a = document.querySelector('.title-art'), svg = a && a.querySelector('svg');
      const r = svg && svg.getBoundingClientRect();
      return { who: svg && svg.getAttribute('data-portrait'), w: r ? Math.round(r.width) : 0, h: r ? Math.round(r.height) : 0,
        bolts: a.querySelectorAll('.bolt').length, idle: !!a.querySelector('.delta-idle') };
    });
    check(t.who === 'title' && t.bolts === 2 && t.idle, 'title screen shows the title art with its .bolt arcs and .delta-idle group', t);
    check(t.w > 300 && t.w <= 440, 'title art is at most 440 px wide on desktop (' + t.w + ')');
    await sleep(800);
    await shot(page, 'title-desktop');

    // dialogue with typing (no ?fast=1): Δ on the left, then 小伏 on the right
    const okD = await lineBy(page, 'mos-1', 'Δ');
    check(okD, 'mos-1 story reaches a line by Δ');
    if (okD) {
      let s = await portraitState(page);
      check(s.who === 'delta' && !s.right && !s.hidden, 'Δ: his portrait, on the left', s);
      check(s.w === 168 && s.h === 168, 'Δ: the portrait box is 168×168 on desktop', s);
      check(s.bb && s.bb.w > 100 && s.bb.h > 100, 'Δ: the drawing fills the box (bbox ' + JSON.stringify(s.bb) + ')');
      check(s.talk && s.anim === 'talk', 'Δ: .talk bobs the portrait while the line types', s);
      await shot(page, 'dlg-desktop-delta');
      await page.click('[data-testid=dialogue-next]'); // finish typing
      s = await portraitState(page);
      check(!s.talk, 'Δ: .talk is off once the line is fully shown', s);
    }
    const okX = await lineBy(page, 'mos-1', '小伏');
    check(okX, 'mos-1 story reaches a line by 小伏');
    if (okX) {
      const s = await portraitState(page);
      check(s.who === 'xiaofu' && s.right && !s.hidden, '小伏: her portrait, on the right (.dlg-box.right)', s);
      await sleep(400);
      await shot(page, 'dlg-desktop-xiaofu');
    }
    await page.click('[data-testid=dialogue-skip]').catch(() => {});

    // Rewop (gate-8) and Latot (mos-5) on the right
    for (const [lvl, name, key] of [['gate-8', 'Rewop', 'rewop'], ['mos-5', 'Latot', 'latot']]) {
      await page.evaluate(() => localStorage.clear());
      await page.goto(URL0 + '?unlockall=1&fast=1');
      await page.waitForSelector('[data-testid=title-screen]');
      const ok = await lineBy(page, lvl, name);
      check(ok, lvl + ' story reaches a line by ' + name);
      if (!ok) continue;
      const s = await portraitState(page);
      check(s.who === key && s.right && s.w === 168, name + ': ' + key + ' portrait, on the right, 168 px', s);
      await sleep(300);
      await shot(page, 'dlg-desktop-' + key);
      await page.click('[data-testid=dialogue-skip]');
    }

    // info panel: the client's face
    await page.goto(URL0 + '?unlockall=1&fast=1&nostory=1');
    await page.waitForSelector('[data-testid=title-screen]');
    for (const [lvl, key] of [['mos-1', 'xiaofu'], ['mos-2', 'order'], ['mos-5', 'latot'], ['gate-2', 'order']]) {
      const f = await clientFace(page, lvl);
      check(f.who === key && !f.q, lvl + ' (' + f.client + '): the info panel shows "' + key + '"', f);
    }
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

async function phone(browser) {
  section('phone 390×844 (touch): title and dialogue');
  const { ctx, page, problems } = await open(browser, 'phone', { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true }, '?unlockall=1&fast=1');
  try {
    const w = await page.evaluate(() => Math.round(document.querySelector('.title-art svg').getBoundingClientRect().width));
    check(w > 150 && w <= 240, 'title art is at most 240 px wide on a phone (' + w + ')');
    await shot(page, 'title-phone');
    for (const [name, key, right] of [['Δ', 'delta', false], ['小伏', 'xiaofu', true]]) {
      const ok = await lineBy(page, 'mos-1', name);
      check(ok, 'phone: mos-1 story reaches a line by ' + name);
      if (!ok) continue;
      const s = await portraitState(page);
      check(s.who === key && s.right === right && s.w === 96 && s.h === 96, 'phone: ' + name + ' portrait is 96×96, ' + (right ? 'right' : 'left'), s);
      await shot(page, 'dlg-phone-' + key);
    }
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

async function reduced(browser) {
  section('reduced motion: no bob, eyes open');
  const { ctx, page, problems } = await open(browser, 'reduced', { viewport: { width: 1440, height: 900 }, reducedMotion: 'reduce' }, '?unlockall=1');
  try {
    const ok = await lineBy(page, 'mos-1', 'Δ');
    check(ok, 'reduced: mos-1 story reaches a line by Δ');
    if (ok) {
      await sleep(300);
      const s = await page.evaluate(() => {
        const pb = document.querySelector('.dlg-portrait'), lids = pb.querySelector('.pt-blink');
        return { talk: pb.classList.contains('talk'), lids: lids ? getComputedStyle(lids).opacity : null };
      });
      check(!s.talk, 'reduced: no .talk bob', s);
      check(s.lids === '0', 'reduced: the blink lids stay hidden', s);
    }
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

// ---------------------------------------------------------------- construction (fix-art)
// In-page helpers: draw a drawing off screen and measure it in its own units (viewBox) with the SVG geometry API.
const GEO = `window.__geo = (function () {
  // the drawings here do not move (no breathing, flicker or blink), so the transforms on the page are the drawing's own
  const st = document.createElement('style');
  st.textContent = '.geo-host, .geo-host * { animation: none !important; transition: none !important; }';
  document.head.appendChild(st);
  function draw(who) {
    const d = document.createElement('div');
    d.className = 'geo-host';
    d.style.cssText = 'position:absolute;left:-4000px;top:0;width:320px;height:380px';
    d.innerHTML = who === 'title' ? SPICE.Portraits.titleArt() : SPICE.Portraits.portrait(who);
    document.body.appendChild(d);
    return d.querySelector('svg');
  }
  // the matrix from a drawn element's own units to its drawing's units (the svg's viewBox), with every transform on
  // the way (the title art's mirrored head, for one)
  const toRoot = el => el.ownerSVGElement.getScreenCTM().inverse().multiply(el.getScreenCTM());
  const inF = (el, x, y) => !!el && el.isPointInFill(new DOMPoint(x, y));
  // points along an outline, every step units
  function outline(el, step) {
    const L = el.getTotalLength(), out = [];
    for (let s = 0; s <= L; s += step) { const p = el.getPointAtLength(s); out.push([p.x, p.y]); }
    return out;
  }
  // points on a grid (step units) inside a shape's fill
  function fill(el, step) {
    const b = el.getBBox(), out = [];
    for (let x = b.x; x <= b.x + b.width; x += step) for (let y = b.y; y <= b.y + b.height; y += step) if (inF(el, x, y)) out.push([x, y]);
    return out;
  }
  // a copy of an svg (already edited) as W × H pixels, on a bg colour or transparent: the RGBA bytes
  async function pixels(c, W, H, bg) {
    const u = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(c)], { type: 'image/svg+xml' }));
    const img = new Image();
    img.src = u;
    await img.decode();
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    const g = cv.getContext('2d');
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, W, H); }
    g.drawImage(img, 0, 0, W, H);
    URL.revokeObjectURL(u);
    return g.getImageData(0, 0, W, H).data;
  }
  // the drawing as pixels: px × px (the 160-unit portraits), on a bg colour or transparent; without(svg) may remove
  // parts of a copy first. Returns { px, k (px per unit), d (the RGBA bytes), at(x, y) → [r, g, b, a] at a point in units }.
  async function raster(svg, px, bg, without) {
    const c = svg.cloneNode(true);
    c.setAttribute('width', px); c.setAttribute('height', px);
    if (without) without(c);
    const d = await pixels(c, px, px, bg), k = px / 160;
    const at = (x, y) => { const i = (Math.floor(y * k) * px + Math.floor(x * k)) * 4; return [d[i], d[i + 1], d[i + 2], d[i + 3]]; };
    return { px, k, d, at };
  }
  // a box of the drawing ([x, y, w, h] in its units, whole numbers) as pixels, k px per unit, transparent around it;
  // pixel (X, Y) shows the point (x + (X + .5) / k, y + (Y + .5) / k). Returns { W, H, d }.
  async function rasterBox(svg, box, k, without) {
    const c = svg.cloneNode(true), W = box[2] * k, H = box[3] * k;
    c.setAttribute('viewBox', box.join(' ')); c.setAttribute('width', W); c.setAttribute('height', H);
    if (without) without(c);
    return { W, H, d: await pixels(c, W, H) };
  }
  const luma = p => 0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2];
  return { draw, toRoot, inF, outline, fill, raster, rasterBox, luma };
})();`;

async function construction(browser) {
  section('construction (art review fixes)');
  const { ctx, page, problems } = await open(browser, 'construction', { viewport: { width: 1440, height: 900 } }, '?nostory=1&fast=1');
  try {
    await page.addScriptTag({ content: GEO });

    // ART-1 小伏: the face was a cut-out polygon (a corner at the temple, a straight back edge with a pale rim that
    // also ran under the jaw) and the ear lobe sat on that edge
    const xf = await page.evaluate(() => {
      const G = __geo, svg = G.draw('xiaofu'), q = s => svg.querySelector(s);
      const face = q('[id$="-f"]'), lock = q('[id$="-k"]'), fringe = q('[id$="-g"]'), ear = q('[data-part="ear"]');
      const pts = G.outline(face, 0.25);
      // the back of the face from the hairline down to the ear
      const back = pts.filter(p => p[0] >= 88 && p[1] >= 66 && p[1] <= 98);
      const bare = back.filter(p => !G.inF(lock, p[0], p[1]) && !G.inF(fringe, p[0], p[1]));
      // a rim light on the face, if there is one: the crescent of the face minus the face moved by the mask's offset;
      // probe just inside the underside of the jaw (the chin to the jaw angle)
      let jaw = 0, lit = 0;
      const off = svg.querySelector('#' + CSS.escape(face.id + 'r') + ' use[transform]');
      if (off && svg.querySelector('[mask="url(#' + face.id + 'r)"]')) {
        const m = /translate\(([-\d.]+)[ ,]+([-\d.]+)\)/.exec(off.getAttribute('transform'));
        const dx = +m[1], dy = +m[2];
        for (let i = 0; i + 1 < pts.length; i++) {
          const a = pts[i], b = pts[i + 1];
          if (a[1] < 103 || a[0] < 62 || a[0] > 92) continue;
          const n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
          let nx = -(b[1] - a[1]) / n, ny = (b[0] - a[0]) / n;
          if (!G.inF(face, a[0] + nx * 0.4, a[1] + ny * 0.4)) { nx = -nx; ny = -ny; }
          const px = a[0] + nx * 0.4, py = a[1] + ny * 0.4;
          if (!G.inF(face, px, py)) continue;
          jaw++;
          if (!G.inF(face, px - dx, py - dy)) lit++;
        }
      }
      const lobe = ear ? G.fill(ear, 0.2) : [];
      const under = lobe.filter(p => G.inF(lock, p[0], p[1])).length;
      return { back: back.length, bare: bare.length, jaw, lit, lobe: lobe.length, underLock: lobe.length ? +(under / lobe.length).toFixed(2) : 0 };
    });
    check(xf.back > 50 && xf.bare === 0, 'ART-1 小伏: the back of her face (temple to ear) ends under her hair, not in a cut edge', xf);
    check(xf.lit === 0, 'ART-1 小伏: no rim light runs along the underside of her jaw', xf);
    check(xf.lobe > 0 && xf.underLock >= 0.1, 'ART-1 小伏: the ear lobe comes out from under her side hair', xf);

    // ART-4 Δ: the far brow and the far crow's feet stuck out past his skull into the background. The portrait and the
    // title art (mirrored) draw the same head, from deltaHead().
    // 1. The shapes, in the head's own units. These are the same in both drawings, so they are measured once.
    const dl = await page.evaluate(() => {
      const G = __geo, svg = G.draw('delta'), head = svg.querySelector('[id$="-h"]');
      const brow = svg.querySelector('[data-part="far-brow"]'), cf = svg.querySelector('[data-part="far-crowsfeet"]');
      const b = brow ? G.fill(brow, 0.2) : [];
      // the crow's feet are a round-capped stroke: its centre line plus half its width must stay inside
      const w = cf ? +cf.getAttribute('stroke-width') / 2 : 0, c = cf ? G.outline(cf, 0.1) : [];
      const off = [[0, 0], [w, 0], [-w, 0], [0, w], [0, -w]];
      return {
        brow: b.length, browOut: b.filter(p => !G.inF(head, p[0], p[1])).length,
        cf: c.length, cfOut: c.filter(p => off.some(o => !G.inF(head, p[0] + o[0], p[1] + o[1]))).length,
      };
    });
    check(dl.brow > 50 && dl.browOut === 0, "ART-4 Δ: the far brow stays inside his skull (its shape, in the head's own units)", dl);
    check(dl.cf > 5 && dl.cfOut === 0, "ART-4 Δ: the far crow's feet stay inside his skull (their shape, in the head's own units)", dl);
    // 2. As drawn, in each drawing. The area around the far temple is drawn at 20 px per unit with and without the
    //    brow and the crow's feet. Every pixel they change is mapped back into the head's units through the transforms
    //    on the page, so the title art is measured with its mirror. It must lie on the head or within half a unit of
    //    its edge (anti-aliasing).
    const dd = await page.evaluate(async () => {
      const G = __geo, out = {}, sel = '[data-part="far-brow"], [data-part="far-crowsfeet"]';
      for (const who of ['delta', 'title']) {
        const svg = G.draw(who), head = svg.querySelector('[id$="-h"]'), parts = [...svg.querySelectorAll(sel)];
        // the head as drawn (not its use in a clip path or a mask)
        const drawn = head && [...svg.querySelectorAll('use')].find(u => u.getAttribute('href') === '#' + head.id && !u.closest('defs, clipPath, mask'));
        if (!drawn || parts.length < 2) { out[who] = { hooks: false }; continue; }
        const toHead = G.toRoot(drawn).inverse();
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const el of parts) {
          const b = el.getBBox(), m = G.toRoot(el);
          for (const [x, y] of [[b.x, b.y], [b.x + b.width, b.y], [b.x, b.y + b.height], [b.x + b.width, b.y + b.height]]) {
            const p = new DOMPoint(x, y).matrixTransform(m);
            x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
          }
        }
        const k = 20, box = [Math.floor(x0) - 2, Math.floor(y0) - 2, Math.ceil(x1) - Math.floor(x0) + 4, Math.ceil(y1) - Math.floor(y0) + 4];
        const a = await G.rasterBox(svg, box, k), b = await G.rasterBox(svg, box, k, c => c.querySelectorAll(sel).forEach(e => e.remove()));
        let changed = 0, outside = 0, far = 0;
        for (let Y = 0; Y < a.H; Y++) for (let X = 0; X < a.W; X++) {
          const i = (Y * a.W + X) * 4;
          let d = 0;
          for (let j = 0; j < 4; j++) d = Math.max(d, Math.abs(a.d[i + j] - b.d[i + j]));
          if (d <= 8) continue;
          changed++;
          const q = new DOMPoint(box[0] + (X + 0.5) / k, box[1] + (Y + 0.5) / k).matrixTransform(toHead);
          if (G.inF(head, q.x, q.y)) continue;
          outside++;
          if (![[0.5, 0], [-0.5, 0], [0, 0.5], [0, -0.5]].some(o => G.inF(head, q.x + o[0], q.y + o[1]))) far++;
        }
        out[who] = { hooks: true, box, changed, outside, far };
      }
      return out;
    });
    check(['delta', 'title'].every(k => dd[k].hooks && dd[k].changed > 1000 && dd[k].far === 0),
      "ART-4 Δ: as drawn, the far brow and crow's feet paint nothing past his skull (the portrait, and the title art's mirrored head)", dd);

    // ART-2 title art: the near sleeve ended in a flat cut in mid-air, the coat's back rim ran across it to a '<' kink
    // at the waist, and the far sleeve stuck out under the coat as a shelf by the belt
    const ta = await page.evaluate(() => {
      const G = __geo, svg = G.draw('title');
      const sleeve = svg.querySelector('[id$="-na"]'), coat = svg.querySelector('[data-part="coat"]');
      const belt = svg.querySelector('[data-part="belt"]'), rim = svg.querySelector('[data-part="back-rim"]');
      if (!sleeve || !coat || !belt || !rim) return { hooks: false };
      const all = [...svg.querySelectorAll('*')], drawn = svg.querySelector('use[href="#' + sleeve.id + '"]') || sleeve;
      const out = (x, y) => !G.inF(coat, x, y) && !G.inF(belt, x, y);
      let low = [0, 0];
      G.outline(sleeve, 0.25).forEach(p => { if (p[1] > low[1]) low = p; });
      const hang = G.fill(sleeve, 0.5).filter(p => p[1] >= 276 && out(p[0], p[1])).length * 0.25;
      const rp = G.outline(rim, 1);
      const over = all.indexOf(rim) > all.indexOf(drawn) ? rp.filter(p => G.inF(sleeve, p[0], p[1])).length : 0;
      let turn = 0;
      for (let i = 2; i < rp.length; i++) {
        const a = Math.atan2(rp[i - 1][1] - rp[i - 2][1], rp[i - 1][0] - rp[i - 2][0]), b = Math.atan2(rp[i][1] - rp[i - 1][1], rp[i][0] - rp[i - 1][0]);
        let t = Math.abs(b - a) * 180 / Math.PI;
        if (t > 180) t = 360 - t;
        turn = Math.max(turn, t);
      }
      // filled shapes drawn behind the coat in his figure: whatever shows past the coat and the belt
      const kids = [...coat.parentNode.children], behind = kids.slice(0, kids.indexOf(coat)).filter(e => e.tagName === 'path');
      const shows = behind.reduce((n, e) => n + G.fill(e, 0.5).filter(p => out(p[0], p[1])).length * 0.25, 0);
      return { hooks: true, lowest: low.map(v => +v.toFixed(1)), lowestInCoat: G.inF(coat, low[0], low[1]), hang, over, turn: +turn.toFixed(1), shows };
    });
    check(ta.hooks && ta.lowestInCoat && ta.hang < 60, 'ART-2 title: the near sleeve turns in behind his back at the waist (no end hanging in the air)', ta);
    check(ta.hooks && ta.over === 0 && ta.turn < 15, "ART-2 title: the coat's cyan back rim does not cross the near sleeve and has no kink", ta);
    check(ta.hooks && ta.shows < 20, 'ART-2 title: nothing drawn behind the coat shows past it (no far-sleeve shelf by the belt)', ta);

    // ART-3 Latot: the moustache was a near-white band with strand strokes on it (teeth) over a dark lower face that
    // jutted out to a chin about 6 units behind the nose tip, so he looked like he was baring his teeth
    const lt = await page.evaluate(async () => {
      const G = __geo, svg = G.draw('latot'), face = svg.querySelector('[id$="-f"]'), mo = svg.querySelector('[data-part="moustache"]');
      if (!face || !mo) return { hooks: false };
      // the moustache's height at its centre
      let tall = 0;
      for (let x = 63; x <= 69; x += 0.5) {
        let n = 0;
        for (let y = 84; y <= 112; y += 0.1) if (G.inF(mo, x, y)) n++;
        tall = Math.max(tall, +(n * 0.1).toFixed(1));
      }
      // strokes that lie on it for most of their length (strands)
      const strands = [...svg.querySelectorAll('path[fill="none"]')].filter(e => {
        const p = G.outline(e, 0.25);
        return p.filter(q => G.inF(mo, q[0], q[1])).length > p.length / 2;
      }).length;
      // the profile: how far the chin (the face below y 106) stays behind the tip of the nose
      const o = G.outline(face, 0.1), nose = Math.min(...o.map(p => p[0])), chin = Math.min(...o.filter(p => p[1] >= 106).map(p => p[0]));
      // 4 px per unit on the page background: the moustache, the lower face under it and the cheek above it
      const r = await G.raster(svg, 640, '#070b18');
      const area = (x0, x1, y0, y1, ok) => { const out = []; for (let x = x0; x <= x1; x += 0.25) for (let y = y0; y <= y1; y += 0.25) if (ok(x, y)) out.push(G.luma(r.at(x, y))); return out; };
      const mean = a => +(a.reduce((s, v) => s + v, 0) / (a.length || 1)).toFixed(1);
      const bare = (x, y) => G.inF(face, x, y) && !G.inF(mo, x, y);
      return { hooks: true, tall, strands, behind: +(chin - nose).toFixed(1),
        moustache: mean(area(60, 72, 88, 100, (x, y) => G.inF(mo, x, y))), lower: mean(area(64, 82, 103, 107, bare)), cheek: mean(area(64, 82, 84, 90, bare)) };
    });
    check(lt.hooks && lt.tall <= 5 && lt.strands === 0, 'ART-3 Latot: the moustache is two thin wings (at most 5 units tall at the centre) with no strand strokes on it', lt);
    check(lt.hooks && lt.moustache <= 2 * lt.lower && lt.lower >= lt.cheek, 'ART-3 Latot: no bright bar over a dark mouth (the moustache at most twice as bright as the face under it, which is as light as his cheek)', lt);
    check(lt.hooks && lt.behind >= 8.5, 'ART-3 Latot: his chin recedes (at least 8.5 units behind the tip of his nose)', lt);

    // ART-6 Latot: his scanlines filled the whole 160-unit frame, a striped square over the UI behind him
    const sc = await page.evaluate(async () => {
      const G = __geo, svg = G.draw('latot'), sel = '[fill$="-sl)"]';
      if (!svg.querySelector(sel)) return { found: false };
      const a = await G.raster(svg, 320), b = await G.raster(svg, 320, null, c => c.querySelector(sel).remove());
      // pixels the scanlines change, and those of them where the drawing without them is empty
      let lines = 0, bare = 0;
      for (let i = 0; i < a.d.length; i += 4) {
        let dd = 0;
        for (let j = 0; j < 4; j++) dd = Math.max(dd, Math.abs(a.d[i + j] - b.d[i + j]));
        if (dd > 2) { lines++; if (b.d[i + 3] === 0) bare++; }
      }
      return { found: true, lines, bare };
    });
    check(sc.found && sc.lines > 1000 && sc.bare < 50, 'ART-6 Latot: his scanlines lie only on the projection, not on the empty frame around him', sc);
    // ...and on all of it. A clip of only his hair, face, coat and beam left the front of the moustache, the outer
    // half of the outlines and the stray hairs without scanlines. At 4 px per unit: what the projection paints (the
    // beam, the image and the noise, which are drawn before the scanlines; no glow), against where the scanlines lie
    // (drawn alone with the stripe pattern made solid; the rest is hidden, not removed, as a clip path or a mask may
    // refer to it). Every pixel painted at 25% or more must get some scanline (19 stray pixels are let through).
    const cv = await page.evaluate(async () => {
      const G = __geo, svg = G.draw('latot'), sel = '[fill$="-sl)"]';
      if (!svg.querySelector(sel)) return { found: false };
      const top = c => { let e = c.querySelector(sel); while (e.parentNode !== c) e = e.parentNode; return e; };
      const paint = await G.raster(svg, 640, null, c => {
        const k = [...c.children];
        k.slice(k.indexOf(top(c))).forEach(e => e.remove());
        c.querySelectorAll('[filter]').forEach(e => e.removeAttribute('filter'));
      });
      const lines = await G.raster(svg, 640, null, c => {
        const s = top(c);
        [...c.children].forEach(e => { if (e !== s && e.tagName !== 'defs') e.setAttribute('opacity', '0'); });
        const r = c.querySelector('pattern[id$="-sl"] rect');
        r.setAttribute('height', '2.4'); r.setAttribute('fill', '#fff'); r.setAttribute('opacity', '1');
      });
      let painted = 0, bare = 0;
      for (let i = 3; i < paint.d.length; i += 4) if (paint.d[i] >= 64) { painted++; if (lines.d[i] === 0) bare++; }
      return { found: true, painted, bare };
    });
    check(cv.found && cv.painted > 10000 && cv.bare < 20, 'ART-6 Latot: his scanlines cover all of the projection (the moustache, the outlines and the stray hairs too)', cv);
  } finally {
    problems.forEach(p => check(false, p));
    await ctx.close();
  }
}

(async () => {
  const browser = await chromium.launch();
  try {
    await desktop(browser);
    await phone(browser);
    await reduced(browser);
    await construction(browser);
  } catch (e) {
    check(false, 'unexpected error: ' + (e && e.stack || e));
  } finally {
    await browser.close();
    try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* leave it */ }
  }
  console.log('\n' + passed + ' passed, ' + failed + ' failed');
  if (failed) { console.log('\nFailures:\n  ' + failures.join('\n  ')); process.exit(1); }
})();
