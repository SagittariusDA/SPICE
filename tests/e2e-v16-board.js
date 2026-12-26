#!/usr/bin/env node
// SPICE：静电纪元 — browser checks for the v1.6 board (docs/DESIGN-v16-analog.md §5.4 and §5.6, CONTRACT §7).
//   node tests/e2e-v16-board.js [--only=v,l,…] [--shots=<folder>] [-v]
// Plain node script like tests/e2e.js: exits non-zero when any check fails. One board alone on a page
// (tests/fixtures/v16-board.js → dist/SPICE-v16-board.html): src/editor.js, the engine and all levels, without the UI;
// the waveform levels of v1.7 are in it too. 745×452 is the board of a 1440×900 window, 371×226 that of a 390×844 phone.
//   v  volts: the ramp at −, 0, 5 and 9 V, brighter = higher; every wire, pin and lead of the references has the colour
//      of its voltage; a floating net is dashed; a board without a solution is dead
//   l  words: one voltage for every net without a supply, a gauge or a rail; ids and values as the netlist writes them;
//      large enough on a phone; clear of parts, pins and each other on every shipped circuit
//   a  amperes: the dots run with the current, faster by its logarithm, none below 0.1 µA; both sides of a part agree
//   p  power: the glow follows the share of the watts; sparks at a burnt part and at a short
//   s  symbols of the parts that are new, and of R, NMOS, PMOS, at their pins; supplies: battery, step, sine
//   g  the gauge: needle, scale, band, 悬空, the load with its name
//   i  hands: mouse and touch on supplies, parts, words, pins, wires, the gauge; keys; the ✕ badge; the UI's events
//   e  setValue: event, selection, view and drag stay; values survive move, load, snapshot; cheap
//   h  tutorial targets: getScreenRect and the ring, at both sizes
//   d  other sizes, pixel ratios 1 to 3, reduced motion, the goal chip of a phone, a level entered on another canvas
//   o  the levels before v1.6: none of all this
//   t  what a frame costs
'use strict';
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');

const FIX = require('./fixtures/v16-board.js');
const FILE = FIX.build();
const VERBOSE = process.argv.includes('-v');
const arg = (n) => (process.argv.find(a => a.indexOf('--' + n + '=') === 0) || '').slice(n.length + 3);
const SHOTS = arg('shots'), ONLY = arg('only').split(',').filter(Boolean);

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
const none = (list, msg) => check(!list.length, msg, list.slice(0, 6));
function section(name) { console.log('\n# ' + name); }
const sleep = ms => new Promise(r => setTimeout(r, ms));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const DESK = { tag: 'desktop', w: 745, h: 452 }, PHONE = { tag: 'phone', w: 371, h: 226, touch: true };
const SIZES = [DESK, PHONE];
const CANCER = ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6'], WAVES = ['spi-1', 'spi-2', 'spi-4', 'spi-3', 'spi-5'];

// ---------- half-built boards no level file holds ----------
const P = s => { const i = s.lastIndexOf('.'); return { comp: s.slice(0, i), pin: s.slice(i + 1) }; };
const W = (...ws) => ws.map((w, i) => { const [a, b] = w.split('-'); return { id: 'w' + (i + 1), a: P(a), b: P(b) }; });
const C = (id, type, x, y, value) => (value == null ? { id, type, x, y } : { id, type, x, y, value });
const HALF = {
  // can-1: R1 hangs on the battery alone, R2 and R3 are joined and hang on nothing, OUT is free
  loose: { comps: [C('R1', 'R', 380, 190, 20e3), C('R2', 'R', 560, 200, 10e3), C('R3', 'R', 560, 420, 50e3)], wires: W('IN:BAT.P-R1.1', 'R2.2-R3.1') },
  // can-1: three in a row
  three: { comps: [C('R1', 'R', 400, 140, 20e3), C('R2', 'R', 400, 300, 10e3), C('R3', 'R', 400, 460, 50e3)], wires: W('IN:BAT.P-R1.1', 'R1.2-R2.1', 'R2.2-R3.1', 'R3.2-GND.P', 'R2.2-OUT:OUT.P') },
  // can-1: the battery straight on GND
  shorted: { comps: [C('R1', 'R', 500, 200, 20e3)], wires: W('IN:BAT.P-GND.P', 'IN:BAT.P-R1.1') },
  // can-6: the gates wired, the drains joined, nothing at S of M2 and at OUT
  half: { comps: [C('M1', 'PMOS', 520, 190, 25e-6), C('M2', 'NMOS', 520, 410, 10e-6)], wires: W('IN:IN.P-M1.G', 'IN:IN.P-M2.G', 'VDD.P-M1.S', 'M1.D-M2.D') },
  // can-4: five parts, two nets of their own
  five: { comps: [C('R1', 'R', 300, 160, 150), C('D1', 'D', 480, 240), C('D2', 'DZ', 620, 400), C('R2', 'R', 740, 180, 1e3)], wires: W('IN:BAT.P-R1.1', 'R1.2-D1.A', 'D1.K-D2.K', 'D2.A-GND.P', 'D1.K-R2.1', 'R2.2-OUT:OUT.P') },
};
// every kind of part once, nothing wired
const ZOO = { comps: [C('R1', 'R', 200, 140, 4700), C('C1', 'C', 340, 140, 68e-9), C('D1', 'D', 480, 140), C('D2', 'DZ', 620, 140), C('Q1', 'NPN', 200, 420), C('M1', 'NMOS', 340, 420, 25e-6), C('M2', 'PMOS', 640, 420, 10e-6), C('X1', 'INV', 780, 420)], wires: [] };

function watch(page, label) {
  const problems = [];
  page.on('console', m => { if (m.type() === 'error') problems.push(label + ' console.error: ' + m.text()); });
  page.on('pageerror', e => problems.push(label + ' pageerror: ' + (e && e.message)));
  page.on('request', r => { const u = r.url(); if (!/^(file|data|blob):/.test(u)) problems.push(label + ' network request: ' + u); });
  return problems;
}

// ---------- in the page ----------
function inPage() {
  const H = window.H = {};
  H.rgb = (s) => (Array.isArray(s) ? s : (/^#/.test(s) ? [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)) : s.match(/[\d.]+/g).slice(0, 3).map(Number)));
  H.far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));     // the largest difference of a channel
  H.volt = (v) => H.rgb(SPICE.Editor.voltColor(v));
  H.still = (on) => { B.ed.reducedMotion = on !== false; };          // no dots: a wire shows nothing but its volts
  H.curve = (id) => { const w = B.ed.wires.find((q) => q.id === id); return B.ed._curveFor(w.a, w.b); };
  H.boxes = () => {
    const ed = B.ed, out = ed.getPartLabels().map((p) => p.world).concat(ed.getNetLabels().map((n) => n.world));
    for (const c of ed.comps) { const b = ed._wholeBox(c); out.push([c.x + b[0], c.y + b[1], c.x + b[2], c.y + b[3]]); }
    return out.map((b) => [b[0] - 6, b[1] - 6, b[2] + 6, b[3] + 6]);
  };
  // places of a wire that nothing lies on: [x, y, how far along it]
  H.free = (id) => {
    const ed = B.ed, cv = H.curve(id), boxes = H.boxes(), pins = [], out = [];
    for (const c of ed.comps) { const g = SPICE.Editor.geom(c.type); for (const n of g.pinList) pins.push([c.x + g.pins[n][0], c.y + g.pins[n][1]]); }
    const others = ed.wires.filter((w) => w.id !== id).map((w) => ed._curveFor(w.a, w.b));
    for (let d = 6; d < cv.len - 6; d += 7) {
      const p = cv.at(d);
      if (boxes.some((b) => p[0] > b[0] && p[0] < b[2] && p[1] > b[1] && p[1] < b[3])) continue;
      if (pins.some((q) => Math.hypot(q[0] - p[0], q[1] - p[1]) < 11)) continue;
      if (others.some((o) => o.dist2(p[0], p[1]) < 15 * 15)) continue;
      out.push([p[0], p[1], d]);
    }
    return out;
  };
  // the pixel of a wire's middle line (the brightest within 1.6 units: the line is not on the pixel grid)
  H.wire = (id) => H.free(id).map((p) => B.max(p[0], p[1], 1.6));
  // is there a pixel like that within r units?
  H.has = (x, y, r, like) => {
    const s = B.ed.worldToScreen(x, y), d = B.ed.dpr, k = Math.max(1, Math.round(r * B.ed.scale * d)), n = 2 * k + 1;
    const q = B.ed.ctx.getImageData(Math.floor(s[0] * d) - k, Math.floor(s[1] * d) - k, n, n).data;
    for (let i = 0; i < q.length; i += 4) if (like([q[i], q[i + 1], q[i + 2]])) return true;
    return false;
  };
  H.amber = (c) => c[0] > 195 && c[1] > 110 && c[1] < 215 && c[2] < 125;
  // how often a line goes on and off: the pixels along [x, y] points
  H.dashes = (pts) => { const on = pts.map((p) => B.lum(B.px(p[0], p[1])) > 0.045); let n = 0; for (let i = 1; i < on.length; i++) if (on[i] !== on[i - 1]) n++; return n; };
  H.mid = (list) => { const s = list.slice().sort((a, b) => B.lum(a) - B.lum(b)); return s[s.length >> 1]; };
  H.warm = (c) => c[0] - c[2];                                        // amber on this dark blue board
  H.board = (id, c, x) => { const s = B.show(id, c, x); H.still(); B.draw(); return s; };
  // every word of one frame: { text, px: the size of its letters on the screen, box: [x0, y0, x1, y1] on the board }
  H.written = () => {
    const ed = B.ed, ctx = ed.ctx, out = [];
    ctx.fillText = function (text, x, y) {
      const m = ctx.getTransform(), k = m.a / ed.dpr, w = ctx.measureText(text).width, size = parseFloat(/([\d.]+)px/.exec(ctx.font)[1]);
      const x0 = x - (ctx.textAlign === 'center' ? w / 2 : ctx.textAlign === 'right' ? w : 0), a = ed.screenToWorld((m.a * x0 + m.e) / ed.dpr, (m.d * (y - size / 2) + m.f) / ed.dpr), b = ed.screenToWorld((m.a * (x0 + w) + m.e) / ed.dpr, (m.d * (y + size / 2) + m.f) / ed.dpr);
      out.push({ text, px: size * k, box: [a[0], a[1], b[0], b[1]] });
      return CanvasRenderingContext2D.prototype.fillText.call(ctx, text, x, y);
    };
    B.draw();
    delete ctx.fillText;
    return out;
  };
  // how bright it is close beside a wire: the middle one of all its bare places
  H.beside = (id) => {
    const cv = H.curve(id), all = [];
    for (const [, , d] of H.free(id)) { const p = cv.at(d - 1), q = cv.at(d + 1), n = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, m = cv.at(d); for (const s of [-4.4, 4.4]) all.push(B.lum(B.px(m[0] - (q[1] - p[1]) / n * s, m[1] + (q[0] - p[0]) / n * s))); }
    return all.sort((a, b) => a - b)[all.length >> 1];
  };
}
async function open(browser, size, dpr, opt) {
  const ctx = await browser.newContext(Object.assign({ locale: 'zh-CN', viewport: { width: Math.max(size.w + 40, 400), height: size.h + 60 }, deviceScaleFactor: dpr || 2 }, size.touch ? { hasTouch: true, isMobile: true } : {}, opt));
  const page = await ctx.newPage();
  const problems = watch(page, size.tag);
  await page.goto(pathToFileURL(FILE).href);
  await page.evaluate(inPage);
  await page.evaluate(([w, h]) => B.open(w, h, { x: 10, y: 20 }), [size.w, size.h]);
  return { ctx, page, problems, T: size.tag + ': ' };
}
async function shot(page, name) {
  if (!SHOTS) return;
  fs.mkdirSync(SHOTS, { recursive: true });
  await sleep(120);
  await page.screenshot({ path: path.join(SHOTS, name + '.png') });
}
// each section on a board of its own, at both sizes
async function both(browser, name, run, sizes) {
  for (const size of sizes || SIZES) {
    const o = await open(browser, size);
    try { await run(o.page, o.T, size); check(!o.problems.length, o.T + name + ': no console errors, no network requests', o.problems); } catch (e) { check(false, o.T + name + ' threw: ' + (e && e.stack || e)); }
    await o.ctx.close();
  }
}
async function pointer(page, touch) {
  if (!touch) return {
    async tap(p) { await page.mouse.click(p.x, p.y); },
    async drag(a, b, hold) { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 4 }); await page.mouse.move(b.x, b.y, { steps: 4 }); if (hold) await hold(); await page.mouse.up(); },
  };
  const cdp = await page.context().newCDPSession(page);
  const send = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: Math.round(p.x), y: Math.round(p.y), id: 0 })) });
  return {
    async tap(p) { await send('touchStart', [p]); await sleep(20); await send('touchEnd', []); },
    async drag(a, b, hold) { await send('touchStart', [a]); for (let i = 1; i <= 8; i++) { await send('touchMove', [{ x: a.x + (b.x - a.x) * i / 8, y: a.y + (b.y - a.y) * i / 8 }]); await sleep(8); } if (hold) await hold(); await send('touchEnd', []); },
    // lifted while it still moves, by its own clock: a move every 8 ms however long the page takes for one
    async flick(a, b) {
      const t0 = Date.now() / 1000, at = (type, p, k) => cdp.send('Input.dispatchTouchEvent', { type, timestamp: t0 + k * 0.008, touchPoints: p ? [{ x: Math.round(p.x), y: Math.round(p.y), id: 0 }] : [] });
      await at('touchStart', a, 0);
      for (let i = 1; i <= 12; i++) await at('touchMove', { x: a.x + (b.x - a.x) * i / 12, y: a.y + (b.y - a.y) * i / 12 }, i);
      await at('touchEnd', null, 13);
    },
  };
}

// ---------------------------------------------------------------- v: volts
async function v(browser) {
  section('v  the colour of a wire is its voltage');
  await both(browser, 'v', async (page, T, size) => {
    const ramp = await page.evaluate(() => {
      const L = (v) => B.lum(H.volt(v)), up = [], down = [];
      for (let v = 0; v < 9; v += 0.25) if (!(L(v + 0.25) > L(v))) up.push(v);
      for (let v = -0.5; v >= -9; v -= 0.5) { const c = H.volt(v); if (!(c[0] > c[1] + 20 && c[2] > c[1] + 20 && L(v) < L(0) + 0.02)) down.push([v, c]); }
      const css = (n) => H.rgb(getComputedStyle(document.documentElement).getPropertyValue(n).trim());
      const base = css('--wire0'), muted = css('--muted');
      const slate = base.map((v, i) => Math.round(v * 0.48 + muted[i] * 0.52));
      return { slate, zero: H.volt(0), five: H.volt(5), nine: H.volt(9), minus: H.volt(-5), cyan: css('--cyan'), up, down, low: L(0), l5: L(5), l9: L(9) };
    });
    check(H_far(ramp.five, ramp.cyan) <= 2, T + '5 V is the cyan of the game', ramp);
    check(same(ramp.nine, [255, 255, 255]), T + '9 V is white', ramp.nine);
    check(same(ramp.zero, ramp.slate) && ramp.low < ramp.l5 / 3, T + '0 V matches a digital low wire and stays dark beside 5 V', ramp);
    none(ramp.up, T + 'from 0 to 9 V a higher voltage is brighter, step by step (reads without colour vision)');
    none(ramp.down, T + 'below 0 V it is magenta, and darker than 0 V');
    // the same wire at 0, 5 and 9 V
    const three = await page.evaluate(() => [0, 5, 9].map((x) => { H.board('can-1', 'solution', x); return { x, got: H.mid(H.wire('w1')), want: H.volt(x) }; }));
    three.forEach(q => check(H_far(q.got, q.want) <= 14, T + 'the wire at BAT at ' + q.x + ' V has the colour of ' + q.x + ' V', q));
    const halo = await page.evaluate(() => [0, 1, 5, 9].map((x) => { H.board('can-1', 'solution', x); return H.beside('w1'); }));
    check(halo[1] > halo[0] && halo[2] > halo[1] * 1.5 && halo[3] > halo[2], T + 'and it shines on the board beside it the more the higher it is', halo);
    // every wire and every pin of the references (and of a circuit that goes below 0)
    const all = await page.evaluate((ids) => {
      const bad = [], ed = B.ed; let wires = 0, pins = 0, seen = 0;
      for (const [id, c] of ids.map((i) => [i, 'solution']).concat([['can-5', 4], ['can-1', 2], ['can-3', 1]])) {
        const s = H.board(id, c);
        for (const w of ed.wires) {
          wires++;
          const u = s.volts[w.a.comp + '.' + w.a.pin], got = H.wire(w.id);
          if (!got.length) continue;
          seen++;
          if (H.far(H.mid(got), H.volt(u)) > 16) bad.push([id, w.id, u, H.mid(got), H.volt(u)]);
        }
        for (const k in s.volts) {
          const q = ed._pinPosByKey(k);
          if (!q || !(ed._pinWireCount.get(k) > 0)) continue;
          pins++;
          if (H.far(B.px(q.x, q.y), H.volt(s.volts[k])) > 8) bad.push([id, k, s.volts[k], B.px(q.x, q.y), H.volt(s.volts[k])]);
        }
      }
      return { bad, wires, pins, seen };
    }, CANCER.concat(WAVES));
    none(all.bad, T + all.wires + ' wires and ' + all.pins + ' pins of 14 boards: the colour of their voltage');
    check(all.seen >= all.wires * 0.75, T + 'most of these wires could be looked at', all);
    const neg = await page.evaluate(() => { const s = H.board('can-5', 4), c = H.mid(H.wire('w6')); return { u: s.volts['OUT:OUT.P'], c }; });
    check(neg.u < -0.3 && neg.c[0] > neg.c[1] + 40 && neg.c[2] > neg.c[1] + 40, T + 'a net below 0 V is magenta on the board', neg);
    // a resistor carries the ramp from one end to the other
    const res = await page.evaluate(() => { const s = H.board('can-1', 'solution', 9), r = B.ed.compById.get('R1'); return { a: B.max(r.x, r.y - 24, 1.5), b: B.max(r.x, r.y + 24, 1.5), va: H.volt(s.volts['R1.1']), vb: H.volt(s.volts['R1.2']) }; });
    check(H_far(res.a, res.va) <= 40 && H_far(res.b, res.vb) <= 30 && H_far(res.a, res.b) > 60, T + 'R1 goes from the colour of 9 V to the colour of 3 V', res);
    // floating
    const fl = await page.evaluate((c) => {
      const s = H.board('can-1', c), q = B.ed._pinPosByKey('R2.2'), ends = H.free('w2').map((p) => p[2]), cv = H.curve('w2'), pts = [];
      for (let d = Math.min.apply(null, ends); d < Math.min.apply(null, ends) + 45; d++) pts.push(cv.at(d));
      const cv1 = H.curve('w1'), solid = []; for (let d = 100; d < 145; d++) solid.push(cv1.at(d));
      return { u: s.volts['R2.2'], turns: H.dashes(pts), solid: H.dashes(solid), max: H.wire('w2').sort((a, b) => B.lum(b) - B.lum(a))[0], pin: B.px(q.x, q.y), l9: B.lum(H.mid(H.wire('w1'))) };
    }, HALF.loose);
    check(fl.u === null && fl.turns >= 3 && fl.solid === 0, T + 'a floating net is dashed, a net with a voltage is not', fl);
    check(Math.abs(fl.max[0] - fl.max[2]) < 90 && B_lum(fl.max) < 0.3 && fl.l9 > 0.8, T + '… and grey: neither cyan nor magenta, next to a wire at 9 V', fl);
    await shot(page, 'v-loose-' + size.tag);
    // no solution: dead
    const dead = await page.evaluate((c) => {
      const s = H.board('can-1', c), ed = B.ed, r1 = ed.compById.get('R1');
      return { ok: s.ok, short: s.short, red: H.mid(H.wire('w1')), pins: ['IN:BAT.P', 'GND.P', 'R1.1'].map((k) => { const q = ed._pinPosByKey(k); return B.px(q.x, q.y); }), labels: ed.getNetLabels(), flow: ed.getFlow(), text: ed.getGauge('OUT').text, warm: H.warm(B.px(r1.x - 24, r1.y)), glow: ed._av.share.size };
    }, HALF.shorted);
    check(dead.ok === false && same([dead.labels, dead.flow, dead.glow], [[], {}, 0]) && dead.text === '\u2013', T + 'a board without a solution shows no volts, no dots, no glow; the gauge says 「–」', dead);
    check([dead.red].concat(dead.pins).every(c => c[0] > c[1] + 60 && c[0] > c[2] + 40), T + '… and the short is red, the wire and its pins', dead);
    await shot(page, 'v-shorted-' + size.tag);
    const wait = await page.evaluate(() => { B.ed.load(B.level('can-2'), B.circuit(B.level('can-2'), 'solution')); B.draw(); return { labels: B.ed.getNetLabels().length, parts: B.ed.getPartLabels().length, c: H.mid(H.wire('w1')) }; });
    check(wait.labels === 0 && wait.parts === 2 && B_lum(wait.c) < 0.25, T + 'a board that waits for its first result draws its wires grey', wait);
  });
}
const H_far = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]), Math.abs(a[2] - b[2]));
const B_lum = c => { const f = q => { q /= 255; return q <= 0.03928 ? q / 12.92 : Math.pow((q + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };

// ---------------------------------------------------------------- l: the words
async function l(browser) {
  section('l  one voltage per net, a value at every part');
  await both(browser, 'l', async (page, T, size) => {
    const r = await page.evaluate(([ids, half, touch]) => {
      const ed = B.ed, A = SPICE.analog, bad = [], sum = { circuits: 0, parts: 0, nets: 0, letters: 0 };
      let smallest = 99, netPx = 99;
      const meet = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const one = (id, c, tag) => {
        const L = B.level(id), s = B.show(id, c), say = (m) => bad.push(tag + ': ' + m);
        const parts = ed.getPartLabels(), nets = ed.getNetLabels();
        sum.circuits++; sum.parts += parts.length; sum.nets += nets.length;
        // the parts stand where the circuit has them: none is in the way of a supply, a gauge or a rail
        for (const q of B.circuit0.comps) { const at = ed.compById.get(q.id); if (at.x !== q.x || at.y !== q.y) say(q.id + ' was moved from ' + [q.x, q.y] + ' to ' + [at.x, at.y]); }
        // one label for every net that no supply, gauge or rail stands on
        const nameless = s.ok ? s.nets.filter((n) => n.pins.length > 1 && !n.pins.some((k) => ed.kindOf.get(k.slice(0, k.lastIndexOf('.'))) === 'fixed')) : [];
        const key = (n) => n.pins.slice().sort().join(' ');
        if (nameless.map(key).sort().join('|') !== nets.map(key).sort().join('|')) say('nets ' + JSON.stringify([nameless.map(key), nets.map(key)]));
        for (const n of nets) {
          const u = s.volts[n.pins[0]], text = u === null ? '悬空' : (u < 0 && +Math.abs(u).toFixed(2) > 0 ? '\u2212' : '') + Math.abs(u).toFixed(2) + ' V';
          if (n.text !== text) say('says ' + n.text + ' at ' + u);
          const len = (q) => H.curve(q).len, mine = ed.wires.filter((w) => n.pins.indexOf(w.a.comp + '.' + w.a.pin) >= 0);
          if (mine.some((w) => len(w.id) > len(n.wire) + 0.01)) say(n.text + ' is not named after its longest wire');
          netPx = Math.min(netPx, n.rect.h / 1.42);
        }
        for (const p of parts) {
          const comp = ed.compById.get(p.id);
          if (p.value !== (comp.value == null ? null : A.card(comp.value))) say(p.id + ' says ' + p.value);
          if (p.value) smallest = Math.min(smallest, p.px);
        }
        const words = parts.map((p) => [p.id, p.world]).concat(nets.map((n) => [n.text + ' on ' + n.wire, n.world]));
        words.forEach(([n, q], i) => {
          for (let j = i + 1; j < words.length; j++) if (meet(q, words[j][1]) > 0) say(n + ' lies on ' + words[j][0]);
          if (q[0] < 0 || q[1] < 0 || q[2] > 1000 || q[3] > 600) say(n + ' leaves the board');
          for (const o of ed.comps) {
            const b = ed.kindOf.get(o.id) === 'fixed' ? ed._wholeBox(o) : ed._boxOf(o), g = SPICE.Editor.geom(o.type);
            // (a corner of 10 × 12 units on the empty corner of a triangle's box is no overlap: spi-3 on a phone)
            if (o.id !== n && meet(q, [o.x + b[0], o.y + b[1], o.x + b[2], o.y + b[3]]) > 160) say(n + ' lies on ' + o.id);
            for (const k of g.pinList) { const z = g.pins[k]; if (meet(q, [o.x + z[0] - 4, o.y + z[1] - 4, o.x + z[0] + 4, o.y + z[1] + 4]) > 0) say(n + ' lies on the pin ' + o.id + '.' + k); }
          }
        });
        const over = (r) => ed._plan().curves.some((cv) => { for (let d = 0; d <= cv.len; d += 2) { const q = cv.at(d); if (q[0] > r[0] + 1 && q[0] < r[2] - 1 && q[1] > r[1] + 1 && q[1] < r[3] - 1) return true; } return false; });
        ed._plan().parts.forEach((p) => {
          if (p.over) say('a wire runs behind ' + p.id);
          p.letters.forEach((q) => { sum.letters++; if (over(q.r)) say('a wire runs over the letter ' + q.n + ' of ' + p.id); });
        });
      };
      for (const id of ids) { one(id, 'solution', id); (B.level(id).wrong || []).forEach((q, i) => one(id, i, id + ' wrong ' + i)); }
      one('can-1', half.loose, 'loose'); one('can-1', half.three, 'three'); one('can-6', half.half, 'half'); one('can-4', half.five, 'five');
      return { bad, sum, smallest, netPx };
    }, [CANCER.concat(WAVES), HALF, !!size.touch]);
    none(r.bad, T + r.sum.circuits + ' circuits (every reference and wrong one, four half-built): ' + r.sum.parts + ' parts with id and value, ' + r.sum.nets + ' nets with one voltage, clear of parts, pins, wires and each other; no wire runs over one of the ' + r.sum.letters + ' letters of pins');
    check(r.smallest >= 10.4 && r.netPx >= 9.9, T + 'the values stand in ' + r.smallest.toFixed(1) + ' px, the voltages in ' + r.netPx.toFixed(1) + ' px', r);
    // everything that is written on a board, and nothing else
    const all = await page.evaluate(([ids, half]) => {
      const bad = [], letters = { R: [], C: [], D: ['A', 'K'], DZ: ['A', 'K'], NPN: ['B', 'C', 'E'], NMOS: ['D', 'G', 'S'], PMOS: ['D', 'G', 'S'], INV: [] };
      let words = 0, least = 99;
      for (const [id, c, x] of ids.map((i) => [i, 'solution']).concat([['can-1', half.loose, 9], ['can-1', half.shorted], ['can-3', 0], ['can-5', 4], ['can-6', half.half, 1]])) {
        const L = B.level(id), A = SPICE.analog, s = H.board(id, c, x), ed = B.ed, want = [], out = s.outputs[L.outputs[0]];
        const volts = (u) => (u === null ? '悬空' : (u < 0 && +Math.abs(u).toFixed(2) > 0 ? '\u2212' : '') + Math.abs(u).toFixed(2) + ' V');
        for (const q of ed.comps) {
          if (ed.kindOf.get(q.id) === 'fixed') continue;
          want.push(q.id, ...letters[q.type]);
          if (q.value != null) want.push(A.card(q.value));
          if (q.type === 'INV' && 12 * ed.scale >= 8) want.push('INV');
        }
        for (const p of A.supplies(L)) want.push(p.name, p.swept ? A.place(L, s.place.x).value : p.kind === 'battery' ? A.show(s.place.inputs[p.name], 'V') : volts(s.place.inputs[p.name]));
        want.push('GND', SPICE.I18N.t('editor.bench')); if (L.rails === true) want.push('VDD', '5 V');
        want.push(L.outputs[0], s.ok ? volts(out) : '\u2013');
        for (const q of A.loads(L)) { want.push(q.name); if (q.swept) want.push(A.place(L, s.place.x).value); }
        if (s.ok) for (const n of s.nets) if (n.pins.length > 1 && !n.pins.some((k) => ed.kindOf.get(k.slice(0, k.lastIndexOf('.'))) === 'fixed')) want.push(volts(s.volts[n.pins[0]]));
        const got = H.written(), a = got.map((w) => w.text).sort(), b = want.sort();
        words += got.length; got.forEach((w) => { if (w.text !== SPICE.I18N.t('editor.bench')) least = Math.min(least, w.px); });   // (that mark is on every board)
        if (JSON.stringify(a) !== JSON.stringify(b)) bad.push([id, 'too many', a.filter((t, i) => a.indexOf(t) === i && a.filter((q) => q === t).length > b.filter((q) => q === t).length), 'missing', b.filter((t, i) => b.indexOf(t) === i && b.filter((q) => q === t).length > a.filter((q) => q === t).length)]);
        got.forEach((w) => { if (w.box[0] < 0 || w.box[1] < 0 || w.box[2] > 1000 || w.box[3] > 600) bad.push([id, w.text, 'leaves the board', w.box]); });
        // … each in the box that the rest of the class keeps free for it
        const boxes = ed.getPartLabels().map((p) => [p.world, [p.id, p.value]]).concat(ed.getNetLabels().map((n) => [n.world, [n.text]]));
        for (const [r, texts] of boxes) for (const t of texts) if (t && !got.some((w) => w.text === t && w.box[0] >= r[0] - 1 && w.box[2] <= r[2] + 1 && w.box[1] >= r[1] - 3 && w.box[3] <= r[3] + 3)) bad.push([id, t, 'is not in its box']);
        for (const q of ed.comps) if (ed.kindOf.get(q.id) === 'fixed') {
          const r = ed._wholeBox(q), w = got.find((z) => z.text === q.name && Math.abs(z.box[0] - q.x) < 190 && Math.abs(z.box[1] - q.y) < 90);
          if (!w || w.box[0] < q.x + r[0] - 2 || w.box[2] > q.x + r[2] + 2 || w.box[1] < q.y + r[1] - 2 || w.box[3] > q.y + r[3] + 2) bad.push([id, q.id, 'its name is not in its box', w && w.box, r]);
        }
      }
      return { bad, words, least };
    }, [CANCER.concat(WAVES), HALF]);
    none(all.bad, T + all.words + ' words on 16 boards: names, values, voltages, readings, loads, the letters of the pins, each once and in its place, and nothing else');
    check(all.least >= 7.95, T + 'the smallest letters (the pins\') are ' + all.least.toFixed(1) + ' px', all.least);
    // the words are drawn where they say they are
    const seen = await page.evaluate(() => {
      B.show('can-5'); H.still(); B.draw();
      const ed = B.ed, dark = [];
      const lit = (w) => { let n = 0; for (let x = w[0] + 2; x < w[2] - 1; x += 1.5) for (let y = w[1] + 2; y < w[3] - 1; y += 1.5) if (B.lum(B.px(x, y)) > 0.35) n++; return n; };
      for (const p of ed.getPartLabels()) if (lit(p.world) < 12) dark.push([p.id, lit(p.world)]);
      for (const n of ed.getNetLabels()) if (lit(n.world) < 25) dark.push([n.text, lit(n.world)]);
      const before = ed.getNetLabels()[0];
      return { dark, before };
    });
    none(seen.dark, T + 'there are letters in every one of these boxes (can-5)');
    // the labels keep still while the scan bar moves, and follow a part
    const still = await page.evaluate(() => {
      const at = () => JSON.stringify([B.ed.getNetLabels().map((n) => n.world), B.ed.getPartLabels().map((p) => p.world)]);
      const xs = SPICE.analog.lines(B.level('can-5')), a = at(), texts = new Set(); let moved = 0;
      xs.forEach((x) => { B.scan(x); if (at() !== a) moved++; texts.add(B.ed.getGauge('OUT').text); });
      const r1 = B.ed.compById.get('R1'), p0 = B.ed.getPartLabels().find((p) => p.id === 'R1').world;
      const list = SPICE.analog.steps(B.level('can-5'), 'R'); let jumps = 0;
      B.ed.setValue('R1', 5000); B.ed._lay = null; const b0 = JSON.stringify(B.ed.getPartLabels().map((p) => p.world)), wide = [];
      list.forEach((v) => {
        B.ed.setValue('R1', v); if (JSON.stringify(B.ed.getPartLabels().map((p) => p.world)) !== b0) jumps++;
        const w = B.ed.getPartLabels().find((p) => p.id === 'R1'), t = H.written().find((q) => q.text === w.value); if (!t || t.box[2] > w.world[2] + 0.5) wide.push(w.value);
      });
      r1.x += 40;
      const p1 = B.ed.getPartLabels().find((p) => p.id === 'R1').world;
      return { moved, texts: texts.size, jumps, wide, n: list.length, by: p1[0] - p0[0] };
    });
    check(still.moved === 0 && still.texts > 5, T + 'the words keep their places while the scan bar moves', still);
    check(still.jumps === 0 && !still.wide.length, T + '… and while a slider goes through all ' + still.n + ' values, each of which has room there', still);
    check(still.by === 40, T + '… and go with a part that is moved', still);
  });
}

// ---------------------------------------------------------------- a: amperes
async function a(browser) {
  section('a  the dots are the current');
  await both(browser, 'a', async (page, T, size) => {
    const r = await page.evaluate((ids) => {
      const ed = B.ed, bad = []; let withDots = 0, without = 0;
      for (const [id, c] of ids.map((i) => [i, 'solution']).concat([['can-1', 0], ['can-3', 1], ['can-5', 2], ['can-6', 3]])) {
        const s = B.show(id, c), flow = ed.getFlow();
        for (const w of ed.wires) {
          const i = s.wires[w.id] || 0, f = flow[w.id];
          if (Math.abs(i) < 1e-7) { without++; if (f !== undefined) bad.push([id, w.id, i, f]); continue; }
          withDots++;
          const want = Math.sign(i) * (14 + 23 * Math.log10(Math.min(Math.abs(i), 0.1) / 1e-7));
          if (Math.abs(f - want) > 0.01) bad.push([id, w.id, i, f, want]);
        }
      }
      return { bad, withDots, without };
    }, CANCER.concat(WAVES));
    none(r.bad, T + r.withDots + ' wires with dots go the way of the current, 23 units/s faster for every ten times as much; ' + r.without + ' below 0.1 µA have none');
    check(r.without > 5 && r.withDots > 40, T + 'both kinds were there', r);
    // the dots on the canvas: where they are drawn, and where they are a moment later
    const px = await page.evaluate((ids) => {
      const ed = B.ed, out = [], isDot = (cv, d) => { const p = cv.at(d); return H.far(B.max(p[0], p[1], 1.2), [215, 250, 255]) < 45; };
      // the first wire with a current from a to b, and the first with one from b to a: long enough, bare, and not as white as a dot
      for (const want of [1, -1]) for (const id of ids) {
        const s = B.show(id); H.still(false);
        const gap = ed._flowGap(), flow = ed.getFlow();
        const w = ed.wires.find((q) => {
          const u = s.volts[q.a.comp + '.' + q.a.pin], free = H.free(q.id).map((z) => z[2]);
          return flow[q.id] && Math.sign(flow[q.id]) === want && u < 5.5 && H.curve(q.id).len > 4 * gap && [0.75, 1, 1.25, 1.5].every((k) => free.some((d) => Math.abs(d - k * gap) < 6));
        });
        if (!w || out.some((q) => Math.sign(q.f) === want)) continue;
        const cv = H.curve(w.id), f = flow[w.id];
        ed._phase.set(w.id, 0); B.draw();
        const at0 = isDot(cv, gap), mid0 = isDot(cv, gap * 1.5);
        ed._stepFlow(gap / 4 / Math.abs(f)); B.draw();
        out.push({ id, wid: w.id, i: s.wires[w.id], f, at0, mid0, gone: !isDot(cv, gap), there: isDot(cv, gap + want * gap / 4), wrongWay: isDot(cv, gap - want * gap / 4) });
      }
      // no dots: the OUT wire of a divider that nothing hangs on
      B.show('can-1', 'solution', 4.5); H.still(false);
      const quiet = B.ed.wires.find((w) => w.a.comp === 'OUT:OUT' || w.b.comp === 'OUT:OUT').id;
      B.draw();
      const c = H.wire(quiet), u = H.volt(1.5);
      return { out, quiet: c.filter((q) => H.far(q, u) > 24).length, n: c.length };
    }, CANCER.concat(WAVES));
    check(px.out.length === 2, T + 'a wire of each direction was there', px.out);
    px.out.forEach(q => check(q.at0 && !q.mid0 && q.gone && q.there && !q.wrongWay, T + q.id + ' ' + q.wid + ': a dot moved ' + (q.f > 0 ? 'from end a to end b' : 'from end b to end a') + ', as the current runs', q));
    check(px.n > 5 && px.quiet === 0, T + 'the wire to an OUT that draws nothing has no dot', px);
    // both sides of a part, and the lead of a load
    const sides = await page.evaluate((ids) => {
      const ed = B.ed, bad = [];
      for (const id of ids) {
        B.show(id);
        const flow = ed.getFlow();
        for (const c of ed.comps) {
          if (c.type !== 'R' && c.type !== 'D' && c.type !== 'DZ') continue;
          // what runs into the part at a pin: + in, − out, summed over the wires there (as currents)
          const into = (pin) => ed.wires.reduce((sum, w) => sum + (w.b.comp === c.id && w.b.pin === pin ? 1 : w.a.comp === c.id && w.a.pin === pin ? -1 : 0) * ((ed.sim.wires[w.id]) || 0), 0);
          const [p, q] = SPICE.Editor.geom(c.type).pinList.map(into);
          if (Math.abs(p + q) > 1e-6 * Math.max(Math.abs(p), 1e-6)) bad.push([id, c.id, p, q]);
        }
      }
      B.show('can-5');
      const w = ed.wires.find((q) => q.b.comp === 'OUT:OUT' || q.a.comp === 'OUT:OUT');
      return { bad, load: ed.getFlow()['OUT:OUT'], wire: ed.getFlow()[w.id] * (w.b.comp === 'OUT:OUT' ? 1 : -1) };
    }, CANCER);
    none(sides.bad, T + 'what runs into a part at one side comes out at the other');
    check(sides.load > 0 && Math.abs(sides.load - sides.wire) < 0.01, T + 'the lead of the load has the dots of its wire', sides);
    // they go on from where they are; they stop with nothing to show; reduced motion has none
    const run = await page.evaluate(async () => {
      const ed = B.ed, tick = (ms) => new Promise((r) => setTimeout(r, ms));
      B.show('can-2'); H.still(false); ed.requestDraw();
      const wid = 'w1', p0 = ed._phase.get(wid) || 0; await tick(260);
      const p1 = ed._phase.get(wid), anim = ed._needsAnim();
      B.scan(); const p2 = ed._phase.get(wid);
      B.show('can-1', 'solution', 0); await tick(80);
      const idle = ed._needsAnim(), dots0 = Object.keys(ed.getFlow()).length;
      return { p0, p1, p2, anim, idle, dots0 };
    });
    check(run.p1 > 0 && run.p1 !== run.p0 && run.anim, T + 'the dots run by themselves', run);
    check(run.p2 === run.p1, T + 'a new result lets them go on from where they are', run);
    check(run.dots0 === 0 && !run.idle, T + 'at 0 V nothing moves and the board stops drawing', run);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const calm = await page.evaluate(async () => {
      B.show('can-2'); await new Promise((r) => setTimeout(r, 60)); B.draw();
      const u = H.volt(9), c = H.wire('w1');
      return { on: B.ed.reducedMotion, off: c.filter((q) => H.far(q, u) > 20).length, n: c.length, anim: B.ed._needsAnim() };
    });
    check(calm.on && calm.n > 10 && calm.off === 0 && !calm.anim, T + 'with reduced motion there are no dots, and the colours stay', calm);
    await page.emulateMedia({ reducedMotion: 'no-preference' });
  });
}

// ---------------------------------------------------------------- p: power and sparks
async function p(browser) {
  section('p  a part glows with its share of the watts');
  await both(browser, 'p', async (page, T, size) => {
    const r = await page.evaluate(() => {
      const ed = B.ed, spot = (id) => { const c = ed.compById.get(id); return H.warm(B.px(c.x - 17, c.y + 27)); };
      const dark = (id) => { const s = ed.sim; ed.setSimResult(null); B.draw(); const w = spot(id); ed.setSimResult(s); B.draw(); return w; };
      const s = H.board('can-2');
      const a = { r1: spot('R1'), r2: spot('R2'), off: dark('R1'), p1: s.parts.R1.p, p2: s.parts.R2.p, sum: s.power, s1: ed._av.share.get('R1'), s2: ed._av.share.get('R2') };
      H.board('can-5', 'solution', 0.05);
      const five = { q1: ed._av.share.get('Q1'), r1: ed._av.share.get('R1') || 0, load: ed._av.share.get('OUT:OUT'), q: spot('Q1') };
      H.board('can-1', 'solution', 0);
      return { a, five, none: ed._av.share.size, zero: spot('R1') };
    });
    check(r.a.p1 > r.a.p2 * 1.5 && r.a.r1 > r.a.r2 + 8 && r.a.r2 > r.a.off + 8, T + 'can-2: R1 burns more than R2 and glows more, both are warmer than a dead board', r.a);
    check(Math.abs(r.a.s1 - r.a.p1 / Math.max(r.a.sum, r.a.p1 + r.a.p2)) < 0.02, T + 'the glow is the share of the whole power', r.a);
    check(r.five.q1 > r.five.r1 && r.five.load > 0.2 && r.five.q > r.a.off + 15, T + 'can-5 at 50 mA: the transistor and the radio glow', r.five);
    check(r.none === 0 && r.zero <= r.a.off + 2, T + 'at 0 V nothing glows', r);
    const fire = await page.evaluate(async () => {
      const tick = (ms) => new Promise((q) => setTimeout(q, ms)), ed = B.ed;
      const s = B.show('can-3', 4); H.still(false); ed.requestDraw();
      let most = 0; for (let i = 0; i < 6; i++) { await tick(50); most = Math.max(most, ed.sparks.length); }
      const near = ed.sparks.every((q) => ['D1', 'D2'].some((id) => { const c = ed.compById.get(id); return Math.hypot(c.x - q.x, c.y - q.y) < 160; }));
      const out = { burnt: s.burnt, short: s.short, keys: ed._shortKeys.slice(), most, near, volts: ed.getNetLabels().length >= 0 && ed._av.live };
      B.show('can-3', 'solution'); await tick(700);
      out.after = ed.sparks.length + ed.arcs.length;
      const t = B.show('can-3', 0); await tick(60);
      out.two = { ok: t.ok, short: t.short, sparks: ed.sparks.length };
      // a load that burns (the radio's own diode against the wrong diode): it sparks at the gauge
      ed.setSimResult(Object.assign({}, B.sim(B.level('can-5'), B.circuit(B.level('can-5'))), { burnt: 'DLOAD', short: [] }));
      out.load = ed._shortKeys.slice();
      return out;
    });
    check(fire.burnt === 'D1' && fire.keys.length > 0 && fire.keys.every(k => /^D1\./.test(k)) && fire.most > 5 && fire.near && fire.volts, T + 'can-3, a diode the wrong way: over 10 A it sparks at D1, and the volts are there', fire);
    check(fire.after === 0, T + 'the sparks end with the next result', fire.after);
    check(!fire.two.ok && fire.two.sparks > 0 && fire.two.short.indexOf('IN:GRID.P') >= 0 && fire.two.short.indexOf('IN:BAT.P') >= 0, T + 'two supplies on one net: sparks at both', fire.two);
    check(same(fire.load, ['OUT:OUT.P']), T + 'a load that burns sparks at its gauge', fire.load);
    await page.evaluate(() => { B.show('can-3', 4); });
    await sleep(250);
    await shot(page, 'p-burnt-' + size.tag);
  });
}

// ---------------------------------------------------------------- s: symbols
async function s(browser) {
  section('s  the symbols');
  await both(browser, 's', async (page, T, size) => {
    const r = await page.evaluate((zoo) => {
      const ed = B.ed, L = JSON.parse(JSON.stringify(B.level('can-5')));
      ed.load(L, zoo); ed.setSimResult(null); H.still(); B.draw();
      const bg = B.lum(B.px(500, 470));
      const lit = (c, x, y) => B.lum(B.max(c.x + x, c.y + y, 2)) > bg + 0.05, dark = (c, x, y) => B.lum(B.px(c.x + x, c.y + y)) < bg + 0.03;
      // [x, y] of the lines every symbol must have, and of places that must stay empty
      const lines = {
        R: { on: [[0, -31], [0, 31], [9, -16.5], [-9, -11], [9, 5.5]], off: [[-18, 3], [18, -14]] },
        C: { on: [[0, -24], [0, 24], [-12, -6], [12, -6], [-12, 6], [12, 6]], off: [[5, 0], [-22, 3], [22, -3]] },
        D: { on: [[-26, 0], [26, 0], [-12, -9], [-12, 9], [12, -12], [12, 12], [0, -6.6]], off: [[0, -14], [0, 14], [20, 10], [-20, 10]] },
        DZ: { on: [[0, -26], [0, 26], [0, -12], [-9, 12], [9, 12], [-15, -8.4], [15, -15.6]], off: [[-15, -16], [15, -8], [14, 6]] },
        NPN: { on: [[-24, 0], [-8, -12], [-8, 12], [6, -13], [20, -30], [20, 30], [6, 13], [15, 17], [30, 0]], off: [[10, 0], [-30, -27], [9, -17], [10, -8]], full: [[8.3, 16.6], [10.2, 11.7]] },
        NMOS: { on: [[-28, 0], [-14, -14], [-14, 14], [-6, 0], [6, -16], [6, 16], [20, -28], [20, 28]], off: [[-22, 10], [-10, 9]] },
        PMOS: { on: [[-32, 0], [-14, -14], [-14, 14], [-6, 0], [6, -16], [6, 16], [20, -28], [20, 28], [-20, -5]], off: [[-20, 0], [-10, 9]] },
        INV: { on: [[-44, 0], [45, 0], [-26, -12], [-26, 12], [0, -13.6], [0, 13.6], [25, -5], [25, 5]], off: [[25, 0], [8, -20], [8, 20]] },
      };
      const bad = [];
      for (const c of ed.comps) {
        const w = lines[c.type];
        if (!w) continue;
        for (const [x, y] of w.on) if (!lit(c, x, y)) bad.push([c.type, 'no line at', x, y, B.max(c.x + x, c.y + y, 2)]);
        for (const [x, y] of w.off) if (!dark(c, x, y)) bad.push([c.type, 'a line at', x, y, B.px(c.x + x, c.y + y)]);
        for (const [x, y] of w.full || []) if (B.lum(B.px(c.x + x, c.y + y)) < 0.2) bad.push([c.type, 'no arrow at', x, y, B.px(c.x + x, c.y + y)]);   // (at E, away from the base)
        for (const n of SPICE.Editor.geom(c.type).pinList) { const q = SPICE.Editor.geom(c.type).pins[n]; if (!H.has(c.x + q[0], c.y + q[1], ed._lw(3.6, 2.6) + 1, (z) => B.lum(z) > 0.2)) bad.push([c.type, 'no pin', n]); }
      }
      return { bad, values: ed.getPartLabels().map((p) => p.id + ' ' + p.value), kinds: ed.comps.filter((c) => lines[c.type]).length };
    }, ZOO);
    none(r.bad, T + r.kinds + ' symbols: C with two plates, D and DZ with triangle and bar, NPN with bar and arrow, INV with triangle and ring, R, NMOS, PMOS');
    check(same(r.values, ['R1 4.7k', 'C1 68n', 'D1 null', 'D2 null', 'Q1 null', 'M1 25u', 'M2 10u', 'X1 null']), T + 'their values as the netlist writes them', r.values);
    await shot(page, 's-parts-' + size.tag);
    // supplies
    const sup = await page.evaluate(() => {
      const ed = B.ed, out = {}, one = (id, x) => { B.show(id, 'solution', x); H.still(); B.draw(); };
      const amber = (c, x, y) => H.has(c.x + x, c.y + y, 1.5, H.amber);
      one('can-3', 4.5);
      const g = ed.compById.get('IN:GRID'), b = ed.compById.get('IN:BAT');
      out.grid = { arrow: amber(g, 0, 0) && amber(g, 12, -12), says: ed._supplySays(g), place: SPICE.analog.place(B.level('can-3'), 4.5).value, left: B.lum(B.px(g.x - 22, g.y - 8)), right: B.lum(B.px(g.x + 17, g.y - 8)) };
      out.bat = { arrow: amber(b, 0, 0) || amber(b, 12, -12), says: ed._supplySays(b), body: B.px(b.x + 1, b.y - 8), five: H.volt(6) };
      one('can-3', 9); out.full = { says: ed._supplySays(g), right: B.lum(B.px(g.x + 17, g.y - 8)) };
      one('spi-1'); const s1 = ed.compById.get('IN:IN'); out.step = { up: B.lum(B.max(s1.x + 8, s1.y - 7, 2)), low: B.lum(B.max(s1.x - 10, s1.y + 7, 2)), no: B.lum(B.px(s1.x + 10, s1.y + 8)), kind: ed._supply.get('IN:IN').kind, says: ed._supplySays(s1) };
      one('spi-2'); const s2 = ed.compById.get('IN:AC'); out.sine = { hill: B.lum(B.max(s2.x - 9, s2.y - 10, 2)), dale: B.lum(B.max(s2.x + 9, s2.y + 10, 2)), no: B.lum(B.px(s2.x + 9, s2.y - 9)), kind: ed._supply.get('IN:AC').kind };
      one('can-6', 2.5); out.vdd = B.px(500, 64); out.rail = ed._volt('VDD.P');
      return out;
    });
    check(sup.grid.arrow && sup.grid.says === sup.grid.place && sup.grid.says === '4.5 V', T + 'the swept battery has an amber arrow and says its present value', sup.grid);
    check(sup.grid.left > sup.grid.right + 0.2 && sup.full.right > sup.grid.right + 0.2 && sup.full.says === '9 V', T + '… and is as full as its voltage: half at 4.5 V, full at 9 V', sup);
    check(!sup.bat.arrow && sup.bat.says === '6 V' && H_far(sup.bat.body, sup.bat.five) < 110, T + 'the other battery has none and says 6 V', sup.bat);
    check(sup.step.kind === 'step' && sup.step.up > 0.15 && sup.step.low > 0.15 && sup.step.no < 0.03 && sup.step.says === '5.00 V', T + 'spi-1: a step supply shows its step', sup.step);
    check(sup.sine.kind === 'sine' && sup.sine.hill > 0.12 && sup.sine.dale > 0.12 && sup.sine.no < 0.03, T + 'spi-2: a sine supply shows its wave', sup.sine);
    check(sup.rail === 5 && H_far(sup.vdd, [56, 232, 255]) < 60, T + 'VDD is a rail at 5 V', sup);
  });
}

// ---------------------------------------------------------------- g: the gauge
async function g(browser) {
  section('g  OUT is a gauge');
  await both(browser, 'g', async (page, T, size) => {
    const r = await page.evaluate(() => {
      const ed = B.ed, bad = [], o = () => ed.compById.get('OUT:OUT');
      const spot = (deg, r) => { const c = o(), a = deg * Math.PI / 180; return [c.x + Math.sin(a) * r, c.y - Math.cos(a) * r]; };
      const at = (deg, r) => { const q = spot(deg, r); return B.max(q[0], q[1], 1.6); };
      let green = 0, plain = 0;
      for (const [id, c, xs] of [['can-1', 'solution', [1, 4.5, 9]], ['can-1', 1, [9]], ['can-2', 'solution', [0, 1.2e-3]], ['can-3', 'solution', [2, 9]], ['can-4', 'solution', [6, 9]], ['can-5', 'solution', [0.005, 0.05]], ['can-6', 'solution', [0, 2.5, 5]]]) {
        for (const x of xs) {
          const s = B.show(id, c, x), G = ed.getGauge('OUT'), plot = B.level(id).plot, tag = id + (c === 'solution' ? '' : ' wrong ' + c) + ' at ' + x;
          H.still(); B.draw();
          const v = s.outputs.OUT, band = s.expected.OUT || null;
          if (G.text !== v.toFixed(2) + ' V' || JSON.stringify(G.scale) !== JSON.stringify([plot.min, plot.max]) || JSON.stringify(G.band) !== JSON.stringify(band)) bad.push([tag, 'says', G, v]);
          const inside = !!band && v >= band[0] && v <= band[1];
          if (G.inside !== inside) bad.push([tag, 'inside', G.inside]);
          if (inside) green++; else plain++;
          const turn = (q) => ((q - plot.min) / (plot.max - plot.min) * 250 - 125), nd = Math.max(-129, Math.min(129, turn(v)));
          if (B.lum(at(nd, 20)) < 0.3) bad.push([tag, 'no needle at ' + nd.toFixed(0) + '°', at(nd, 20)]);
          if (B.lum(at(nd > 0 ? nd - 70 : nd + 70, 20)) > 0.05) bad.push([tag, 'something else at the needle\'s place']);
          if (band) {
            const m = turn((Math.max(band[0], plot.min) + Math.min(band[1], plot.max)) / 2), g1 = at(Math.abs(m - nd) < 6 ? (m > nd ? nd + 5 : nd - 5) : m, 38);
            if (!(g1[1] > g1[0] + 25 && g1[1] > g1[2])) bad.push([tag, 'the band is not green', g1]);
          }
          const c0 = o(), rim = B.max(c0.x, c0.y - 46, 1.6);
          if (inside !== (rim[1] > rim[0] + 60)) bad.push([tag, 'the rim ' + (inside ? 'is not' : 'is') + ' green', rim]);
        }
      }
      return { bad, green, plain };
    });
    none(r.bad, T + (r.green + r.plain) + ' readings: number, scale of the sheet, band of the line, needle at its place; the rim is green exactly when OUT is in its band');
    check(r.green > 8 && r.plain >= 2, T + 'readings inside and outside', r);
    const f = await page.evaluate((c) => {
      const s = H.board('can-1', c), G = B.ed.getGauge('OUT'), o = B.ed.compById.get('OUT:OUT'), rim = [];
      for (let d = 0; d <= 110; d++) rim.push([o.x + Math.sin(d * Math.PI / 180) * 46, o.y - Math.cos(d * Math.PI / 180) * 46]);
      const turns = H.dashes(rim);
      H.board('can-1');
      return { G, v: s.outputs.OUT, turns, solid: H.dashes(rim) };
    }, HALF.loose);
    check(f.v === null && f.G.text === '悬空' && f.G.volts === null && !f.G.inside, T + 'a loose OUT says 「悬空」', f);
    check(f.turns >= 6 && f.solid === 0, T + '… and its rim is dashed', f);
    const loads = await page.evaluate((ids) => ids.map((id) => {
      const L = B.level(id), s = H.board(id), ed = B.ed, c = ed.compById.get('OUT:OUT') || ed.comps.find((q) => q.type === 'OUT'), name = c.name, G = ed.getGauge(name), want = SPICE.analog.loads(L)[0] || null;
      if (!want) return { id, load: G.load, want };
      const b = ed._loadBox(c), edge = B.max(c.x + b.x + b.w / 2, c.y + b.y - b.h * 0.2, 1.6), lead = B.px(c.x - 53, c.y + 26);
      const said = H.written().find((t) => t.text === G.text && Math.abs(t.box[1] - c.y) < 80 && t.box[2] > c.x);
      return { id, load: G.load, want: { name: want.name, swept: !!want.swept }, edge, lead, clear: said ? said.box[0] - (c.x - 53) : null, volt: H.volt(s.outputs[name]), box: [c.x + b.x - b.w / 2, c.y + b.y - b.h / 2, c.x + b.x + b.w / 2, c.y + b.y + b.h / 2] };
    }), CANCER.concat(WAVES));
    const withLoad = loads.filter(q => q.want);
    check(same(withLoad.map(q => q.id), ['can-2', 'can-3', 'can-4', 'can-5', 'spi-2']) && loads.every(q => q.want ? q.load.name === q.want.name && !!q.load.swept === q.want.swept : q.load === null), T + 'five levels have a load beside OUT, with its name: ' + withLoad.map(q => q.load.name).join('、'), loads);
    none(withLoad.filter(q => (q.want.swept) !== (q.edge[0] > 180 && q.edge[2] < 110)), T + 'the box of a load the scan bar moves is amber, the others are not');
    none(withLoad.filter(q => H_far(q.lead, q.volt) > 30 || q.box[0] < 860 || q.box[2] > 1000 || q.box[3] > 480), T + 'it hangs on a lead with the voltage of OUT, below the gauge, on the board');
    none(withLoad.filter(q => !(q.clear > 3)), T + '… which does not run through the reading');
    await page.evaluate(() => { B.show('can-5'); });
    await shot(page, 'g-load-' + size.tag);
  });
}

// ---------------------------------------------------------------- i: hands
async function i(browser) {
  section('i  by mouse and by finger');
  await both(browser, 'i', async (page, T, size) => {
    const Pn = await pointer(page, size.touch);
    const at = (x, y) => page.evaluate(([x, y]) => { const c = B.ed.worldToClient(x, y); return { x: c.x, y: c.y }; }, [x, y]);
    const mid = async t => { const r = await page.evaluate(t => { const m = /^(\w+):(.*)$/.exec(t), id = m[1] === 'input' ? 'IN:' + m[2] : m[1] === 'output' ? 'OUT:' + m[2] : m[2], c = B.ed.compById.get(id); return [c.x, c.y]; }, t); return at(r[0], r[1]); };
    const pin = async k => { const q = await page.evaluate(k => { const p = B.ed._pinPosByKey(k); return [p.x, p.y]; }, k); return at(q[0], q[1]); };
    const log = () => page.evaluate(() => { const l = B.log.filter(e => e[0] !== 'hover'); B.log = []; return l; });
    const wires = () => page.evaluate(() => B.ed.getCircuit().wires.map(w => w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin));
    const sel = () => page.evaluate(() => B.ed.getSelection());
    await page.evaluate(() => { B.onEvent = (t) => { if (t === 'change') B.scan(); }; B.show('can-1', { comps: [{ id: 'R1', type: 'R', x: 440, y: 200, value: 20000 }, { id: 'R2', type: 'R', x: 700, y: 440, value: 10000 }], wires: [] }, 9); });
    const view = () => page.evaluate(() => JSON.stringify(B.ed.getView()));
    const v0 = await view();
    // a supply: a tap tells the UI its name, a drag draws a wire out of it
    await Pn.tap(await mid('input:BAT'));
    let L = await log();
    check(same(L, [['toggleInput', { name: 'BAT' }]]) && (await sel()) === null && !(await page.evaluate(() => B.ed.pending)), T + 'a tap on the battery emits toggleInput { name: BAT } and nothing else', L);
    await Pn.drag(await mid('input:BAT'), await pin('R1.1'), size.touch ? null : async () => { await shot(page, 'i-drag-' + size.tag); });
    L = await log();
    check(same(await wires(), ['IN:BAT.P-R1.1']) && L.some(e => e[0] === 'wired' && e[1].a === 'IN:BAT.P' && e[1].b === 'R1.1'), T + 'a drag from the battery to R1 wires them', { L, w: await wires() });
    // onto the gauge, wherever it is let go
    const o = await page.evaluate(() => { const c = B.ed.compById.get('OUT:OUT'); return [c.x + 20, c.y + 14]; });
    await Pn.drag(await pin('R1.2'), await at(o[0], o[1]));
    check(same((await wires())[1], 'R1.2-OUT:OUT.P'), T + 'a wire let go on the dial ends at the pin of OUT', await wires());
    await log();
    // the load is a part of the gauge: a wire let go on it, and a press on its box, are at OUT
    const onLoad = await page.evaluate(() => {
      const keep = B.ed.getCircuit(), f = B.onEvent; B.onEvent = null; B.show('can-2', { comps: [], wires: [] });
      const ed = B.ed, c = ed.compById.get('OUT:OUT'), b = ed._loadBox(c), hit = (x, y) => { const s = ed.worldToScreen(c.x + x, c.y + y), h = ed._hitTest(s[0], s[1], 'mouse'); return h.pin ? h.pin.comp + '.' + h.pin.pin : h.kind; };
      const out = [hit(b.x, b.y), hit(b.x + b.w / 2 - 4, b.y + b.h / 2 - 3), hit(30, -30), hit(b.x + b.w / 2 + 60, b.y + 60)];
      B.show('can-1', keep, 9); B.onEvent = f; B.log = [];
      return out;
    });
    check(same(onLoad.slice(0, 3), ['OUT:OUT.P', 'OUT:OUT.P', 'OUT:OUT.P']) && onLoad[3] !== 'OUT:OUT.P', T + 'the load below the dial and the dial to its rim are the pin of OUT', onLoad);
    // two taps
    await Pn.tap(await pin('R1.2')); await Pn.tap(await pin('R2.1'));
    check(same((await wires())[2], 'R1.2-R2.1'), T + 'two taps, pin and pin, make a wire', await wires());
    await Pn.tap(await pin('R2.2')); await Pn.tap(await mid('comp:GND'));
    check(same((await wires())[3], 'R2.2-GND.P'), T + 'a pin and the ground symbol make a wire', await wires());
    await page.evaluate(() => { const w = B.ed.getCircuit(); w.wires = w.wires.slice(1); B.show('can-1', w, 9); });
    await Pn.tap(await pin('R1.1')); await Pn.tap(await mid('input:BAT'));
    L = await log();
    check((await wires()).length === 4 && !L.some(e => e[0] === 'toggleInput'), T + 'a pin and then the battery make a wire too (no toggleInput)', { L, w: await wires() });
    const read = await page.evaluate(() => B.ed.getGauge('OUT').text);
    check(read === '3.00 V', T + 'the board built by hand divides by three', read);
    check(await view() === v0, T + 'the view did not move meanwhile', [v0, await view()]);
    // the guide selects a part, and nothing
    await log();
    const by = await page.evaluate(() => { B.ed.select({ kind: 'comp', id: 'R2' }); const a = B.ed.getSelection(); B.ed.select(null); return [a, B.ed.getSelection(), B.log.map((e) => e[0] + ' ' + (e[1] && e[1].id))]; });
    check(same(by, [{ kind: 'comp', id: 'R2' }, null, ['select R2', 'select null']]), T + 'select() selects a part or nothing and says so', by);
    // select a part by its body and by its words
    await log();
    await Pn.tap(await mid('comp:R1'));
    check(same(await sel(), { kind: 'comp', id: 'R1' }), T + 'a tap on R1 selects it', await sel());
    if (size.touch) {
      await Pn.tap(await at(700 - 34, 440));          // 12 px beside R2, which is 9 px wide here
      check(same(await sel(), { kind: 'comp', id: 'R2' }), T + 'a finger 12 px beside R2 selects R2', await sel());
    }
    for (const id of ['R2', 'R1']) {
      const q = await page.evaluate(id => { const r = B.ed.getPartLabels().find(p => p.id === id).rect; return { x: r.x + r.w * 0.55, y: r.y + r.h * 0.65 }; }, id);
      await Pn.tap(q);
      check(same(await sel(), { kind: 'comp', id }), T + 'a tap on the value beside ' + id + ' selects ' + id, await sel());
    }
    // move it, by its body and by its words
    const from = await page.evaluate(() => { const c = B.ed.compById.get('R1'); return [c.x, c.y]; });
    await Pn.drag(await at(from[0], from[1]), await at(from[0] - 60, from[1] + 40));
    const q1 = await page.evaluate(() => { const c = B.ed.compById.get('R1'); return [c.x, c.y, c.value]; });
    check(same(q1, [from[0] - 60, from[1] + 40, 20000]) && (await wires()).length === 4, T + 'a drag moves R1, with its value and its wires', q1);
    const lab = await page.evaluate(() => { const r = B.ed.getPartLabels().find(p => p.id === 'R1').rect; return { x: r.x + r.w * 0.6, y: r.y + r.h * 0.6 }; });
    const k = await page.evaluate(() => B.ed.scale);
    await Pn.drag(lab, { x: lab.x + 60 * k, y: lab.y - 40 * k });
    const q2 = await page.evaluate(() => { const c = B.ed.compById.get('R1'); return [c.x, c.y]; });
    check(same(q2, from), T + 'a drag by its value moves it back', q2);
    // a wire: select, delete by the badge or the key; the voltage of a net is its wire
    await page.evaluate((c) => { B.show('can-1', c, 9); }, HALF.three);
    const net = await page.evaluate(() => {      // its corner that is farthest from the wire
      const n = B.ed.getNetLabels()[0], cv = H.curve(n.on), [x0, y0, x1, y1] = n.world;
      const far = [[x0 + 5, y0 + 5], [x1 - 5, y0 + 5], [x0 + 5, y1 - 5], [x1 - 5, y1 - 5]].map((q) => [Math.sqrt(cv.dist2(q[0], q[1])) * B.ed.scale, q]).sort((a, b) => b[0] - a[0])[0];
      return { on: n.on, px: far[0], p: B.ed.worldToClient(far[1][0], far[1][1]) };
    });
    if (!size.touch) {   // (on a phone the label stands between two pins that are as near)
      await Pn.tap(net.p);
      check(net.px > 12 && same(await sel(), { kind: 'wire', id: net.on }), T + 'a click on a corner of the voltage of a net, ' + net.px.toFixed(0) + ' px from its wire, selects the wire', { sel: await sel(), net });
    }
    const w5 = await page.evaluate(() => { const f = H.free('w5').sort((a, b) => a[2] - b[2]), p = f[f.length >> 1]; return [p[0], p[1]]; });
    await Pn.tap(await at(w5[0], w5[1]));
    check(same(await sel(), { kind: 'wire', id: 'w5' }), T + 'a tap on a wire selects it', await sel());
    const badge = await page.evaluate(() => { const b = B.ed._badgeWorld(), c = b && B.ed.worldToClient(b.x, b.y); return c && { x: c.x, y: c.y }; });
    if (badge) await Pn.tap(badge); else await page.evaluate(() => B.ed.deleteSelection());
    const wn = await wires();
    check(!wn.some(q => /OUT/.test(q)) && (await page.evaluate(() => B.ed.getGauge('OUT').text)) === '悬空', T + 'the ✕ badge deletes it: OUT floats', wn);
    // the badge of a part keeps off the words, the pins, the other wires and the canvas edge
    const bs = await page.evaluate((ids) => {
      const ed = B.ed, out = []; let n = 0, far = 0;
      for (const id of ids) for (const c of ['solution'].concat((B.level(id).wrong || []).map((q, i) => i))) {
        B.show(id, c);
        for (const p of ed.comps) {
          if (ed.kindOf.get(p.id) !== 'player') continue;
          ed.selection = { kind: 'comp', id: p.id }; n++;
          const b = ed._badgeWorld(), say = (...q) => out.push([id, c, p.id, ...q]), r = 11 / ed.scale;
          if (!b) { say('none'); continue; }
          far = Math.max(far, Math.hypot(b.x - p.x, b.y - p.y) * ed.scale);
          const at = ed.worldToScreen(b.x, b.y), hit = ed._hitTest(at[0], at[1], ed._touchMode ? 'touch' : 'mouse');
          if (hit.kind !== 'badge') say('a press on it is', hit);
          for (const q of ed.getPartLabels().concat(ed.getNetLabels())) { const w = q.world; if (b.x > w[0] - r && b.x < w[2] + r && b.y > w[1] - r && b.y < w[3] + r) say('on', q.id || q.text); }
          for (const w of ed.wires) if (Math.sqrt(H.curve(w.id).dist2(b.x, b.y)) < r) say('on wire', w.id);
        }
        ed.selection = null;
      }
      return { out, n, far, touch: !!ed._touchMode };
    }, CANCER.concat(WAVES));
    check(!bs.out.length && bs.touch === !!size.touch && bs.far < 75, T + bs.n + ' parts have a ✕ badge, at most ' + bs.far.toFixed(0) + ' px away, on no word and on no wire', bs);
    const beside = await page.evaluate((c) => {
      B.show('can-1', c, 9);
      B.ed.selection = { kind: 'comp', id: 'R2' };
      const q = B.ed._badgeWorld(), p = B.ed.compById.get('R2');
      B.ed.selection = null;
      // The supply wire crosses the old badge position, directly beside R2.
      return q && [(q.x - p.x) * B.ed.scale, (q.y - p.y) * B.ed.scale, Math.sqrt(H.curve('w1').dist2(q.x, q.y)) * B.ed.scale];
    }, HALF.three);
    check(beside && Math.abs(beside[1]) <= 17 && beside[0] < 0 && beside[0] > -46 && beside[2] >= 13, T + 'the ✕ of R2 stays beside R2, clear of its words and the supply wire', beside);
    if (!size.touch) {
      await page.evaluate(() => { B.show('can-2'); });
      await Pn.tap(await mid('comp:R2'));
      await page.keyboard.press('ArrowLeft');
      const x = await page.evaluate(() => B.ed.compById.get('R2').x);
      await page.keyboard.press('Delete');
      const left = await page.evaluate(() => B.ed.getCircuit().comps.map(c => c.id));
      check(x === 480 && same(left, ['R1']), T + 'keys: the arrows move the selected part, Delete removes it', { x, left });
      await page.keyboard.press('Space'); await page.keyboard.press('Enter');
      check(!(await log()).some(e => e[0] === 'toggleInput' || e[0] === 'pressInput'), T + 'Space and Enter do nothing here');
      // hover: a part by its words, a supply; the cursor
      await page.evaluate(() => { B.show('can-2'); B.log = []; });
      const wq = await page.evaluate(() => { const r = B.ed.getPartLabels().find(p => p.id === 'R1').rect; return { x: r.x + r.w / 2, y: r.y + r.h * 0.7 }; });
      await page.mouse.move(wq.x, wq.y, { steps: 3 });
      const c1 = await page.evaluate(() => [B.log.filter(e => e[0] === 'hover').map(e => e[1] && e[1].id), B.ed.canvas.style.cursor]);
      const b2 = await mid('input:BAT'); await page.mouse.move(b2.x, b2.y, { steps: 3 });
      const c2 = await page.evaluate(() => B.ed.canvas.style.cursor);
      check(c1[0].indexOf('R1') >= 0 && c1[1] === 'grab' && c2 === 'pointer', T + 'the mouse over the value of R1 is over R1, over the battery it is a hand', [c1, c2]);
      await shot(page, 'i-hover-' + size.tag);
    }
    // a part dropped on the gauge or its load goes to a free place
    const free = await page.evaluate(() => {
      B.onEvent = null; B.show('can-2', { comps: [], wires: [] });
      const ed = B.ed, bad = [];
      // does a part of w × h there come closer than 5 units to what is drawn for a supply, the gauge with its load, a rail?
      const lies = (x, y, w, h) => ed.comps.some((c) => { if (ed.kindOf.get(c.id) !== 'fixed') return false; const b = ed._wholeBox(c), dx = w / 2 + 5, dy = h / 2 + 5; return x - dx < c.x + b[2] && x + dx > c.x + b[0] && y - dy < c.y + b[3] && y + dy > c.y + b[1]; });
      const lay = ed.compById.get('OUT:OUT'), load = ed._loadBox(lay);
      for (const [x, y] of [[930, 300], [930, 400], [70, 300], [890, 380], [500, 560], [lay.x + load.x, lay.y + load.y + load.h / 2], [860, 440], [120, 380]]) {
        const c = ed.addComponent('R', { x, y }), at = ed.compById.get(c.id || c);
        if (lies(at.x, at.y, 26, 80)) bad.push([x, y, at.x, at.y]);
        ed.clear();
      }
      const auto = (id, type, n, w, h) => {
        B.show(id, { comps: [], wires: [] });
        const out = []; for (let i = 0; i < n; i++) { const c = ed.addComponent(type), a = ed.compById.get(c && c.id ? c.id : c); if (a) out.push([a.x, a.y]); }
        return { n: out.length, hit: out.filter((p) => lies(p[0], p[1], w, h)) };
      };
      return { bad, r: auto('can-2', 'R', 6, 26, 80), many: auto('can-5', 'D', 20, 80, 28) };
    });
    none(free.bad, T + 'a resistor dropped on a gauge, its load, a battery or GND lands beside it');
    check(free.r.n === 6 && !free.r.hit.length && free.many.n === 20 && !free.many.hit.length, T + 'six resistors out of the 零件栏 keep clear of them, and so do twenty diodes, more than the middle holds', free);
    // a finger lifted while it still moves: the browser must not make a fling of the drag, it would swallow the next tap
    if (size.touch) {
      const b = await page.evaluate((y) => {
        const e = document.createElement('button'); e.style.cssText = 'position:fixed;left:10px;top:' + y + 'px;width:120px;height:40px';
        e.addEventListener('click', () => B.log.push(['pressed'])); document.body.appendChild(e);
        return { x: 70, y: y + 20 };
      }, size.h + 10);
      const got = [];
      for (let k = 0; k < 4; k++) {
        await page.evaluate(() => { B.show('can-1', { comps: [{ id: 'R1', type: 'R', x: 500, y: 200, value: 20000 }], wires: [] }, 9); });
        await Pn.flick(await pin('R1.2'), await pin('OUT:OUT.P')); await sleep(60);
        await Pn.tap(b); await sleep(40);
        got.push((await log()).filter((e) => e[0] === 'wired' || e[0] === 'pressed').map((e) => e[0]).join(' '));
      }
      check(got.every((q) => q === 'wired pressed'), T + 'four times a wire with a quick finger and at once a button beside the board: every press arrives', got);
    }
  });
}

// ---------------------------------------------------------------- e: setValue
async function e(browser) {
  section('e  another value for a part');
  await both(browser, 'e', async (page, T, size) => {
    const r = await page.evaluate(() => {
      const ed = B.ed, out = {};
      B.show('can-1'); B.log = [];
      ed.selection = { kind: 'comp', id: 'R1' }; ed.zoomBy(1.3);
      const v0 = JSON.stringify(ed.getView()), x0 = ed.compById.get('R1').x;
      out.ok = ed.setValue('R1', 47000);
      out.log = B.log.slice(); out.value = ed.getCircuit().comps.find((c) => c.id === 'R1').value;
      out.same = [JSON.stringify(ed.getView()) === v0, JSON.stringify(ed.selection), ed.compById.get('R1').x === x0];
      out.label = ed.getPartLabels().find((p) => p.id === 'R1').value;
      B.log = [];
      out.no = [ed.setValue('R1', 47000), ed.setValue('R1', '47000'), ed.setValue('R9', 1), ed.setValue('IN:BAT', 5), ed.setValue('R1', 0), ed.setValue('R1', -5), ed.setValue('R1', NaN), ed.setValue('R1', Infinity), ed.setValue('R1', null)];
      out.quiet = B.log.length;
      B.show('can-5'); out.noValue = ed.setValue('Q1', 5);
      B.show('can-6'); out.mos = ed.setValue('M1', 40e-6) && ed.getPartLabels().find((p) => p.id === 'M1').value;
      return out;
    });
    check(r.ok === true && same(r.log, [['change', { reason: 'value', id: 'R1' }]]) && r.value === 47000 && r.label === '47k', T + 'setValue(R1, 47000) → true, change { reason: value, id: R1 }, 「47k」 on the board', r);
    check(same(r.same, [true, '{"kind":"comp","id":"R1"}', true]), T + 'the view, the selection and the place of the part stay', r.same);
    check(r.no.every(q => q === false) && r.quiet === 0 && r.noValue === false, T + 'false and no event: the same value, a part that is not there, a supply, a part without a value, nonsense', r);
    check(r.mos === '40u', T + 'the width of a transistor is a value too', r.mos);
    // while a part is dragged, a wire is drawn, and through everything that copies a board
    const keep = await page.evaluate(() => {
      const ed = B.ed, out = {};
      B.show('can-1');
      ed.gesture = { id: 1, mode: 'move', moved: true, hit: { kind: 'comp', id: 'R2' }, orig: { x: 1, y: 1 }, off: { x: 0, y: 0 }, sx: 0, sy: 0, lx: 0, ly: 0 };
      ed.wireDrag = null; ed.pending = { comp: 'R1', pin: '1' };
      const g = ed.gesture; ed.setValue('R1', 5000);
      out.drag = ed.gesture === g && JSON.stringify(ed.pending) === '{"comp":"R1","pin":"1"}';
      ed.gesture = null; ed.pending = null;
      const before = ed.getCircuit();
      ed.selection = { kind: 'comp', id: 'R1' }; ed.deleteSelection();
      const gone = ed.getCircuit().comps.length;
      ed.load(B.level('can-1'), before);                      // 撤销 in the UI
      out.undo = [gone, ed.compById.get('R1').value];
      const c = ed.compById.get('R1'); c.x += 20;
      out.copy = [ed.getCircuit().comps.find((q) => q.id === 'R1').value, before.comps.find((q) => q.id === 'R1').value];
      const L = B.level('can-1'), n = ed.addComponent('R'), id = n && n.id ? n.id : n;
      out.first = [ed.compById.get(id).value, L.defaults && L.defaults.R];
      B.show('can-5'); H.still(false); ed.selection = { kind: 'comp', id: 'Q1' }; ed.highlight = 'comp:R1';
      B.draw(); const snap = ed.snapshot(), q = snap.canvas.getContext('2d').getImageData(0, 0, snap.canvas.width, snap.canvas.height).data;
      let lit = 0, pink = 0; for (let i = 0; i < q.length; i += 4) { if (q[i + 1] > 200 && q[i + 2] > 200) lit++; if (q[i] > 200 && q[i + 1] < 90 && q[i + 2] > 150) pink++; }
      out.snap = { w: snap.rect.w, scale: snap.canvas.width / snap.rect.w, lit, pink, sel: ed.selection.id, hl: ed.highlight };
      return out;
    });
    check(keep.drag, T + 'a running drag and a waiting wire stay as they are', keep);
    check(same(keep.undo, [1, 5000]) && same(keep.copy, [5000, 5000]), T + 'the value survives a deletion that is undone, a move and getCircuit()', keep);
    check(keep.first[0] === keep.first[1] && keep.first[0] > 0, T + 'a new part has the first value of the level', keep.first);
    check(keep.snap.lit > 300 && keep.snap.pink === 0 && keep.snap.sel === 'Q1' && keep.snap.hl === 'comp:R1', T + 'snapshot(): the live board without selection and ring; both are there again afterwards', keep.snap);
    // cheap: 200 steps of a slider, with everything the board does for them
    const cost = await page.evaluate(() => {
      const ed = B.ed; B.show('can-5');
      const list = SPICE.analog.steps(B.level('can-5'), 'R'), sim = ed.sim;
      const t0 = performance.now();
      for (let k = 0; k < 200; k++) ed.setValue('R1', list[k % list.length]);
      const t1 = performance.now();
      for (let k = 0; k < 200; k++) ed.setSimResult(sim);
      const t2 = performance.now(), p = ed._plan(); B.scan(0.04); ed.setValue('R1', 5000); const once = ed._plan() === p;
      ed.compById.get('R1').x += 20; const anew = ed._plan() !== p;
      return { set: (t1 - t0) / 200, sim: (t2 - t1) / 200, once, anew };
    });
    check(cost.once && cost.anew, T + 'where the words stand is worked out when a part has moved, not for a value or a voltage', cost);
    check(cost.set < 0.2 && cost.sim < 0.4, T + 'cheap: setValue ' + cost.set.toFixed(3) + ' ms, setSimResult ' + cost.sim.toFixed(3) + ' ms', cost);
  });
}

// ---------------------------------------------------------------- h: tutorial targets
async function h(browser) {
  section('h  what the tutorial points at');
  await both(browser, 'h', async (page, T, size) => {
    const r = await page.evaluate(() => {
      const ed = B.ed, bad = [], cr = ed.canvas.getBoundingClientRect();
      const inside = (b, x, y) => { const p = ed.worldToClient(x, y); return p.x >= b.x - 0.5 && p.x <= b.x + b.w + 0.5 && p.y >= b.y - 0.5 && p.y <= b.y + b.h + 0.5; };
      let n = 0;
      for (const [id, targets] of [['can-1', ['input:BAT', 'output:OUT', 'comp:R1', 'comp:R2', 'pin:R1.1', 'pin:R1.2', 'pin:R2.1', 'pin:R2.2', 'comp:GND', 'board']], ['can-4', ['pin:D1.A', 'pin:D1.K', 'output:OUT', 'comp:D1']], ['can-5', ['pin:Q1.B', 'comp:Q1']], ['can-6', ['input:IN', 'comp:M1', 'comp:VDD']]]) {
        B.show(id);
        for (const t of targets) {
          n++;
          const b = ed.getScreenRect(t);
          if (!b || !(b.w > 0 && b.h > 0)) { bad.push([id, t, b]); continue; }
          const c = /^pin:/.test(t) ? null : ed.compById.get(t.replace(/^input:/, 'IN:').replace(/^output:/, 'OUT:').replace(/^comp:/, ''));
          if (c) {
            if (!inside(b, c.x, c.y)) bad.push([id, t, 'its middle is outside', b]);
            const w = ed.getPartLabels().find((p) => p.id === c.id);
            if (w && !(inside(b, w.world[0], w.world[1]) && inside(b, w.world[2], w.world[3]))) bad.push([id, t, 'without its words', b]);
          }
          if (/^pin:/.test(t)) { const p = ed._pinPosByKey(t.slice(4)); if (!inside(b, p.x, p.y) || Math.abs(b.w - 28) > 0.5) bad.push([id, t, b]); }
          if (t !== 'board' && (b.x < cr.left - 6 || b.y < cr.top - 6 || b.x + b.w > cr.right + 6 || b.y + b.h > cr.bottom + 6)) bad.push([id, t, 'leaves the canvas', b]);
        }
      }
      return { bad, n, gone: [ed.getScreenRect('comp:R9'), ed.getScreenRect('pin:Q9.B')] };
    });
    none(r.bad, T + r.n + ' targets have a rectangle: a part with its words, a pin, a supply, a gauge, a rail');
    check(same(r.gone, [null, null]), T + 'a target that is not there has none', r.gone);
    // whoever presses the middle of what is ringed presses the part, also where that is between a symbol and its words
    const mids = await page.evaluate(([ids, how]) => {
      const ed = B.ed, cr = ed.canvas.getBoundingClientRect(), bad = [], words = []; let n = 0, between = 0;
      for (const id of ids) for (const c of ['solution'].concat((B.level(id).wrong || []).map((q, i) => i))) {
        B.show(id, c);
        for (const p of ed.comps) {
          if (ed.kindOf.get(p.id) === 'fixed') continue;
          const q = ed.getScreenRect('comp:' + p.id), x = q.x + q.w / 2, y = q.y + q.h / 2, hit = ed._hitTest(x - cr.left, y - cr.top, how), z = ed.screenToWorld(x - cr.left, y - cr.top), l = ed.getPartLabels().find((k) => k.id === p.id).world, b = ed._boxOf(p);
          n++;
          if (!(z[0] > l[0] && z[0] < l[2] && z[1] > l[1] && z[1] < l[3]) && !(z[0] > p.x + b[0] && z[0] < p.x + b[2] && z[1] > p.y + b[1] && z[1] < p.y + b[3])) between++;
          if (hit.kind !== 'comp' || hit.id !== p.id) bad.push([id, c, p.id, hit]);
          // and its words from edge to edge, however near a pin or a wire is
          const r = ed.getPartLabels().find((k) => k.id === p.id).rect;
          for (let i = 1; i < 10; i++) for (let j = 1; j < 10; j++) {
            const on = ed._hitTest(r.x + r.w * i / 10 - cr.left, r.y + r.h * j / 10 - cr.top, how);
            if (on.kind !== 'comp' || on.id !== p.id) words.push([id, c, p.id, i, j, on]);
          }
        }
      }
      return { bad, words, n, between };
    }, [CANCER.concat(WAVES), size.touch ? 'touch' : 'mouse']);
    none(mids.bad, T + 'the middle of the box of a part is the part (' + mids.n + ' parts, ' + mids.between + ' times between symbol and words)');
    check(mids.between > 5, T + 'both cases were there', mids);
    none(mids.words, T + 'the words of a part are the part from edge to edge, beside pins and wires too');
    const ring = await page.evaluate(() => {
      const ed = B.ed, out = [];
      for (const t of ['input:BAT', 'comp:R1', 'output:OUT', 'pin:R1.1']) {
        B.show('can-1'); H.still(); ed.setHighlight(t); B.draw();
        const b = ed._targetWorldRect(t), pad = 8 / ed.scale;       // still: the ring stands (5 + 4 · 0.6) px outside
        const R = b.w / 2 + pad, q = R * Math.SQRT1_2, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
        const spots = b.round ? [[cx - q, cy - q], [cx + q, cy - q], [cx - q, cy + q], [cx + q, cy + q]] : [[b.x + b.w * 0.35, b.y - pad], [b.x + b.w * 0.35, b.y + b.h + pad], [b.x - pad, cy + 9], [b.x + b.w + pad, cy + 9]];
        const amber = spots.filter(([x, y]) => H.has(x, y, 5, H.amber)).length;
        out.push([t, amber, ed.isFocused()]);
      }
      ed.setHighlight(null); return out;
    });
    none(ring.filter(q => q[1] < 4 || q[2]), T + 'the amber ring stands around the battery, R1 with its value, the gauge and a pin; the whole board stays in view');
    await page.evaluate(() => { B.show('can-1'); B.ed.setHighlight('comp:R1'); });
    await shot(page, 'h-ring-' + size.tag);
  });
}

// ---------------------------------------------------------------- d: sizes, pixel ratios
async function d(browser) {
  section('d  sizes and pixel ratios');
  const sizes = [[{ tag: '758×569', w: 758, h: 569 }, 1], [{ tag: '758×569', w: 758, h: 569 }, 3], [{ tag: '376×286', w: 376, h: 286, touch: true }, 3], [{ tag: '346×277', w: 346, h: 277, touch: true }, 2], [{ tag: '448×269', w: 448, h: 269, touch: true }, 2], [{ tag: '632×387', w: 632, h: 387 }, 1], [{ tag: '508×323', w: 508, h: 323 }, 1]];
  for (const [size, dpr] of sizes) {
    const { ctx, page, problems, T } = await open(browser, size, dpr);
    const T2 = T.replace(': ', ' @' + dpr + 'x: ');
    try {
      const r = await page.evaluate((ids) => {
        const ed = B.ed, bad = [], px = [];
        for (const id of ids) {
          B.show(id); H.still(); B.draw();
          if (ed.isFocused()) bad.push([id, 'not the whole board']);
          for (const c of ed.comps) {                                     // supply, gauge and rails in view, words and all
            if (ed.kindOf.get(c.id) !== 'fixed') continue;
            const b = ed._wholeBox(c), p = ed.worldToScreen(c.x + b[0], c.y + b[1]), q = ed.worldToScreen(c.x + b[2], c.y + b[3]);
            if (p[0] < -1 || p[1] < -1 || q[0] > ed.W + 1 || q[1] > ed.H + 1) bad.push([id, c.id, 'leaves the canvas', p, q]);
          }
          ed.getPartLabels().forEach((p) => { if (p.value) px.push(p.px); });
          const w = ed.wires[0], u = ed.sim.volts[w.a.comp + '.' + w.a.pin], got = H.wire(w.id);
          if (got.length && H.far(H.mid(got), H.volt(u)) > (ed.dpr > 1 ? 16 : 70)) bad.push([id, w.id, u, H.mid(got)]);
        }
        return { bad, dpr: ed.dpr, canvas: ed.canvas.width / ed.W, px: Math.min.apply(null, px), scale: ed.scale };
      }, CANCER);
      none(r.bad, T2 + 'six references: supplies, gauge and rails with their words on the canvas, the colours are right');
      check(Math.abs(r.canvas - dpr) < 0.02 && r.px >= 10, T2 + 'sharp, values in ' + r.px.toFixed(1) + ' px', r);
      check(!problems.length, T2 + 'no console errors', problems);
    } catch (x) { check(false, T2 + 'threw: ' + (x && x.stack || x)); }
    await ctx.close();
  }
  // the 目标 chip of a phone lies on the canvas: the UI hands its height to setInsets
  const { ctx, page } = await open(browser, { tag: 'phone', w: 376, h: 285, touch: true }, 2);
  const chip = await page.evaluate(() => {
    const ed = B.ed;
    B.show('can-6'); ed.setInsets({ top: 54, bottom: 0, side: false });
    const b = ed._wholeBox(ed.compById.get('VDD')), g = ed._wholeBox(ed.compById.get('GND'));
    return { vdd: ed.worldToScreen(500, 40 + b[1])[1], gnd: ed.worldToScreen(500, 560 + g[3])[1], H: ed.H, scale: ed.scale };
  });
  check(chip.vdd >= 54 && chip.gnd <= chip.H && chip.scale > 0.36, 'phone with the 目标 chip on the canvas: the whole board stands below it, as large as before', chip);
  // zoomed in: the tag of a supply or a gauge out of sight says its voltage too
  const tags = await page.evaluate(() => {
    const ed = B.ed, look = (x) => { ed.setInsets({ top: 0, bottom: 0, side: false }); ed.fit(); ed.zoomBy(1.7); ed.view.cx = x; ed._updateScale(); return H.written().map((w) => w.text).filter((t) => /^‹|›$/.test(t)); };
    B.show('can-3', 'solution', 4.5); const out = { left: look(700), right: look(300) };
    B.show('can-1', { comps: [], wires: [] }); out.loose = look(300);
    B.show('can-3', 0); out.dead = look(700);
    B.old('gate-1', 'solution', {}); out.old = look(700); ed.fit();
    return out;
  });
  check(same(tags.left.sort(), ['‹ BAT 6 V', '‹ GRID 4.5 V']) && tags.right.length === 1 && /^OUT \d\.\d\d V ›$/.test(tags.right[0]) && same(tags.loose, ['OUT 悬空 ›']) && same(tags.dead.sort(), ['‹ BAT', '‹ GRID']) && tags.old.length > 0 && tags.old.every(t => /^‹ \w+$/.test(t)),
    'the tags at the edge of a zoomed board: 「‹ BAT 6 V」, 「OUT 5.6 V ›」, 「OUT 悬空 ›」; without a solution and on the older levels the name alone', tags);
  // another level on the same board: nothing of the last one stays
  const swap = await page.evaluate(() => {
    const ed = B.ed; B.show('can-3', 4);
    ed.load(B.level('can-1'), { comps: [], wires: [] });
    const a = { short: ed._shortKeys.length, flow: Object.keys(ed.getFlow()).length, labels: ed.getNetLabels().length, load: ed.getGauge('OUT').load, sup: Array.from(ed._supply.keys()) };
    B.old('gate-1', 'solution', {}); a.old = [ed._an, ed._av, ed.getGauge('OUT')];
    B.show('can-2'); a.back = ed.getGauge('OUT').load.name;
    return a;
  });
  check(same([swap.short, swap.flow, swap.labels, swap.load, swap.sup], [0, 0, 0, null, ['IN:BAT']]) && same(swap.old, [false, null, null]) && swap.back === '灯', 'the next level on the same board starts clean, before v1.6 or not', swap);
  await ctx.close();
}

// ---------------------------------------------------------------- o: the levels before v1.6
async function o(browser) {
  section('o  the levels before v1.6');
  await both(browser, 'o', async (page, T, size) => {
    const Pn = await pointer(page, size.touch);
    const r = await page.evaluate(() => {
      const ed = B.ed, out = [];
      for (const id of ['mos-3', 'gate-5', 'alu-1', 'seq-4']) {
        const L = B.level(id); if (!L) { out.push([id, 'no such level']); continue; }
        const inputs = {}; L.inputs.forEach((n) => { inputs[n] = 1; });
        B.old(id, 'solution', inputs); B.log = [];
        const c = ed.comps.find((q) => ed.kindOf.get(q.id) === 'player');
        const bad = ed._an || ed._av || ed.getNetLabels().length || ed.getPartLabels().length || Object.keys(ed.getFlow()).length || ed.getGauge(L.outputs[0]) || ed.setValue(c.id, 5) || B.log.length;
        if (bad) out.push([id, 'analog state on it']);
        const r1 = ed.getScreenRect('output:' + L.outputs[0]), k = ed.scale;
        if (Math.abs(r1.w - (SPICE.Editor.geom('OUT').box[2] - SPICE.Editor.geom('OUT').box[0] + 8) * k) > 0.01) out.push([id, 'another rectangle for a lamp']);
      }
      B.old('mos-3', { comps: [], wires: [] }, {}); B.ed.fit(); B.log = [];
      return out;
    });
    none(r, T + 'no volts, no words, no gauges, no setValue; the rectangles of old');
    const q = await page.evaluate(() => { const c = B.ed.comps.find((k) => k.type === 'IN'), p = B.ed.worldToClient(c.x, c.y), z = B.ed._pinPosByKey(c.id + '.P'), e = B.ed.worldToClient(z.x, z.y); return { x: p.x, y: p.y, name: c.name, to: [p.x + 60, p.y + 40] }; });
    await Pn.tap(q);
    await Pn.drag(q, { x: q.to[0], y: q.to[1] });
    const L = await page.evaluate(() => ({ log: B.log.filter((e) => e[0] !== 'hover'), n: B.ed.getCircuit().wires.length, d: B.ed.wireDrag }));
    check(same(L.log, [['toggleInput', { name: q.name }]]) && L.n === 0 && !L.d, T + 'a switch is a switch: a tap toggles it, a drag on it draws no wire', L);
    // a wire let go on the far side of a switch ends nowhere
    const w = await page.evaluate(() => {
      B.old('gate-1', { comps: [{ id: 'X1', type: 'NAND', x: 500, y: 300 }], wires: [] }, {}); B.ed.fit(); B.log = [];
      const c = B.ed.comps.find((k) => k.type === 'IN'), z = B.ed._pinPosByKey('X1.A'), at = (x, y) => { const r = B.ed.worldToClient(x, y); return { x: r.x, y: r.y }; };
      return [at(z.x, z.y), at(c.x - 25, c.y)];
    });
    await Pn.drag(w[0], w[1]);
    check(await page.evaluate(() => B.ed.getCircuit().wires.length === 0 && !B.log.some((e) => e[0] === 'wired')), T + 'a wire let go on the body of a switch ends nowhere, as before');
  });
}

// ---------------------------------------------------------------- t: time
async function t(browser) {
  section('t  what a frame costs');
  const { ctx, page } = await open(browser, DESK, 1);
  const r = await page.evaluate(async () => {
    const ed = B.ed, res = {};
    const med = (list) => list.sort((a, b) => a - b)[list.length >> 1];
    for (const id of ['can-5', 'can-6', 'spi-3']) {
      B.show(id); H.still(false);
      const js = [], all = [];
      for (let k = 0; k < 60; k++) { ed._stepFlow(0.016); const t0 = performance.now(); ed._draw(1000 + 16 * k); js.push(performance.now() - t0); ed.ctx.getImageData(0, 0, 1, 1); all.push(performance.now() - t0); }
      res[id] = { js: +med(js).toFixed(2), all: +med(all).toFixed(2) };
    }
    // a part that moves one grid step in every frame: the words are placed anew each time
    B.show('spi-3'); const c = ed.compById.get('X2'), x0 = c.x, move = [];
    for (let k = 0; k < 40; k++) { c.x = x0 + 20 * (k % 5); const t0 = performance.now(); ed._draw(1000 + 16 * k); move.push(performance.now() - t0); ed.ctx.getImageData(0, 0, 1, 1); }
    res.move = +med(move).toFixed(2);
    return res;
  });
  console.log('  745×452 @1x, ms per frame (script / with pixels): ' + Object.keys(r).filter(k => k !== 'move').map(k => k + ' ' + r[k].js + ' / ' + r[k].all).join(', ') + '; a part moving a step per frame ' + r.move);
  check(Object.keys(r).every(k => (k === 'move' ? r.move < 8 : r[k].js < 5 && r[k].all < 16)), 'a frame with dots on fits into 1/60 s', r);
  await ctx.close();
}

// ----------------------------------------------------------------
const SECTIONS = { v, l, a, p, s, g, i, e, h, d, o, t };
(async () => {
  const t0 = Date.now();
  const browser = await chromium.launch();
  for (const k of Object.keys(SECTIONS)) {
    if (ONLY.length && ONLY.indexOf(k) < 0) continue;
    const t1 = Date.now();
    await SECTIONS[k](browser);
    if (VERBOSE) console.log('  (' + ((Date.now() - t1) / 1000).toFixed(1) + ' s)');
  }
  await browser.close();
  console.log('\n' + passed + ' passed, ' + failed + ' failed (' + ((Date.now() - t0) / 1000).toFixed(0) + ' s)');
  if (failed) { console.log('\nFailures:'); failures.forEach(f => console.log('  - ' + f)); process.exit(1); }
})().catch(err => { console.error(err); process.exit(1); });
