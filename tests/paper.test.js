'use strict';
// v1.6: the 打印纸 of the analog levels (src/paper.js, docs/DESIGN-v16-analog.md §5.2) on a 2D context that writes down what
// it is told. The picture itself is looked at in the browser (tests/e2e-v16-paper.js and by eye); here are the things that
// must hold on every sheet: a mark stands in the green exactly when its row passes, what lies on top of what, nothing
// leaves the paper, and the sizes ui-analog.js counts with.
// Levels: the six CANCER levels of the game and the five waveform levels of tier 7 (v1.7) as fixtures: the measured lines,
// the time axis and a run that had to stop early are drawn by the same code.
// Run: node --test tests/paper.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
require(path.join(__dirname, '..', 'src', 'paper.js'));
const A = SPICE.analog, P = SPICE.Paper, C = P.COLORS;
const T = (key, params) => SPICE.I18N.t(key, params);

const CANCER = SPICE.LEVELS.filter((l) => l.tier === 'can');
const WAVES = require('../tools/design-v16/levels-v16.js')(SPICE).MAIN.filter((l) => l.tier === 'spi');
const LEVELS = CANCER.concat(WAVES, SPICE.LEVELS.filter(l => l.tier === 'spi' && l.parent));
const lvOf = (id) => LEVELS.find((l) => l.id === id);
const EXTRA = require('./fixtures/v16-can.js')(SPICE);
const circuitsOf = (lv) => [{ name: 'reference', circuit: lv.solution }, { name: 'empty board', circuit: SPICE.emptyCircuit() }]
  .concat(EXTRA[lv.id] || lv.extras || [], lv.wrong.map((w) => ({ name: w.why, circuit: w.circuit })));

// the sizes the sheet is drawn at: [w, h, small sheet?, device pixels in a px]
const W = 270;                                                    // the 任务 panel at 1440 × 900
const SMALL = [[364, 195, true, 2], [320, 110, true, 2], [240, 262, true, 2], [798, 280, true, 1]];   // phone, short phone, on its side, tablet
const sizesOf = (lv) => [[W, P.height(lv, 13), false, 1], [W, P.height(lv, 10.5), false, 1.25], [342, P.height(lv, 11.7), false, 3]].concat(SMALL);

/** How wide a text is: the mono font of the game has 0.6 of its size for every character, a Chinese character is square. */
const widthOf = (s, font) => { const size = parseFloat(font), mono = /JetBrains/.test(font); return [...String(s)].reduce((w, c) => w + size * (/[\u2e80-\uffef]/.test(c) ? 1 : mono ? 0.6 : 0.56), 0); };

/** A 2D context that keeps a list of what was drawn: { op, color, … } with `box` = [left, top, right, bottom] of what it covers. */
function recorder() {
  const calls = [], stack = [];
  let dash = [], shape = [], clip = null;
  const grown = (pts, by) => [Math.min(...pts.map((p) => p[0])) - by, Math.min(...pts.map((p) => p[1])) - by, Math.max(...pts.map((p) => p[0])) + by, Math.max(...pts.map((p) => p[1])) + by];
  const cut = (b) => (clip ? [Math.max(b[0], clip[0]), Math.max(b[1], clip[1]), Math.min(b[2], clip[2]), Math.min(b[3], clip[3])] : b);
  const put = (op, color, box, more) => calls.push(Object.assign({ op, color, box: cut(box), alpha: ctx.globalAlpha, i: calls.length }, more));
  const all = () => [].concat(...shape);
  const ctx = {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '10px sans-serif', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter',
    save() { const s = {}; for (const k of Object.keys(ctx)) if (typeof ctx[k] !== 'function') s[k] = ctx[k]; stack.push([s, dash, clip]); },
    restore() { const [s, d, c] = stack.pop(); Object.assign(ctx, s); dash = d; clip = c; },
    setLineDash(d) { dash = d.slice(); },
    beginPath() { shape = []; }, closePath() {},
    moveTo(x, y) { shape.push([[x, y]]); }, lineTo(x, y) { shape[shape.length - 1].push([x, y]); },
    arc(x, y, r) { shape.push([[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]); },
    rect(x, y, w, h) { shape.push([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]); },
    clip() { clip = grown(all(), 0); },
    fill() { put('fill', ctx.fillStyle, grown(all(), 0), { shape }); },
    stroke() {                                                    // a straight line with a butt cap ends where it ends
      const p = all(), b = grown(p, ctx.lineWidth / 2), flat = grown(p, 0), butt = p.length === 2 && ctx.lineCap === 'butt';
      if (butt && p[0][0] === p[1][0]) { b[1] = flat[1]; b[3] = flat[3]; } else if (butt && p[0][1] === p[1][1]) { b[0] = flat[0]; b[2] = flat[2]; }
      put('stroke', ctx.strokeStyle, b, { shape, w: ctx.lineWidth, dash, cap: ctx.lineCap });
    },
    fillRect(x, y, w, h) { put('rect', ctx.fillStyle, [x, y, x + w, y + h]); },
    strokeRect(x, y, w, h) { put('frame', ctx.strokeStyle, [x - ctx.lineWidth / 2, y - ctx.lineWidth / 2, x + w + ctx.lineWidth / 2, y + h + ctx.lineWidth / 2]); },
    measureText(s) { return { width: widthOf(s, ctx.font) }; },
    fillText(s, x, y, most) {
      const size = parseFloat(ctx.font), w = Math.min(widthOf(s, ctx.font), most || Infinity), left = ctx.textAlign === 'right' ? x - w : ctx.textAlign === 'center' ? x - w / 2 : x;
      put('text', ctx.fillStyle, [left, y - size * 0.76, left + w, y + (/[\u2e80-\uffef]/.test(s) ? size * 0.12 : 0)], { s, x, y, size, most });
    },
    createLinearGradient() { return { addColorStop() {} }; },
  };
  return { ctx, calls, open: () => stack.length };
}

const known = new Map();                                          // every circuit is computed once
const computed = (lv, circuit) => {
  const key = lv.id + JSON.stringify(circuit);
  if (!known.has(key)) { const res = A.run(lv, circuit); known.set(key, { res, cv: A.curves(lv, circuit, res), message: A.trouble(lv, res) }); }
  return known.get(key);
};
/** Draws a circuit on a level's sheet as ui-analog.js does. more: what differs (printed, named, scan, head, …). */
function sheet(lv, circuit, [w, h, compact, dpr], more) {
  const { res, cv, message } = computed(lv, circuit), R = recorder();
  const box = { x: 0, y: 0, w, h };
  const st = Object.assign({ pencil: cv.pencil, also: cv.also, live: res.rows, scan: A.opening(lv), message, grave: res.errors.length > 0, compact, dpr }, more && more(res, message));
  const g = P.draw(R.ctx, box, lv, st);
  assert.equal(R.open(), 0, 'save and restore go in pairs');
  return { g, res, st, message, calls: R.calls, box };
}
/** The whole run on the paper, as after 运行测试 (nothing when the board is broken). */
const run = (res, message) => (message ? {} : { printed: res.rows, named: res.named });

/** From where to where the green goes at height y: [left, right], or null. The shapes are read off the drawing. */
function greenAt(calls, y) {
  for (const c of calls.filter((q) => q.op === 'fill' && q.color === C.band)) {
    const p = c.shape[0], xs = [];
    p.forEach(([x0, y0], i) => { const [x1, y1] = p[(i + 1) % p.length]; if (y0 !== y1 && (y0 - y) * (y1 - y) <= 0) xs.push(x0 + (x1 - x0) * (y - y0) / (y1 - y0)); });
    if (xs.length) return [Math.min(...xs), Math.max(...xs)];
  }
  return null;
}
const isMark = (c) => c.op === 'stroke' && c.cap === 'round';
const texts = (calls) => calls.filter((c) => c.op === 'text');
const minus = (s) => String(s).replace('-', '−');

describe('打印纸: the marks', () => {
  for (const lv of LEVELS) {
    it(lv.id + ': a mark stands in the green exactly when its row passes, whatever the circuit and the size of the sheet', () => {
      let inside = 0, outside = 0;
      for (const c of circuitsOf(lv)) {
        for (const size of sizesOf(lv)) {
          const { g, res, message, calls } = sheet(lv, c.circuit, size, run), o = lv.outputs[0], where = lv.id + ' “' + c.name + '” ' + size.slice(0, 2).join('×') + ', line ';
          if (message) { assert.equal(g.marks.length, 0, where + 'a broken board prints nothing'); continue; }
          const rows = res.rows.filter((r) => !r.measure && r.actual[o] != null);
          assert.equal(g.marks.length, rows.length, where + 'one mark a line');
          for (const m of g.marks) {
            const row = res.rows[m.row], b = row.expected[o], green = greenAt(calls, m.y), v = row.actual[o];
            assert.equal(!!b, !!green, where + m.row + ': a target is a piece of green, and no target none');
            assert.equal(m.passed, row.passed);
            assert.equal(m.kind, v < lv.plot.min - 0.01 * (lv.plot.max - lv.plot.min) ? '<' : v > lv.plot.max + 0.01 * (lv.plot.max - lv.plot.min) ? '>' : row.passed ? '*' : 'X', where + m.row);
            if (!b) continue;
            const is = /[<>]/.test(m.kind) ? false : m.x >= green[0] - 1e-4 && m.x <= green[1] + 1e-4;
            assert.equal(is, row.passed, where + m.row + ': ' + v + ' V, band ' + b);
            if (is) inside++; else outside++;
          }
        }
      }
      assert.ok(inside > 0 && outside > 0 || lv.tests.every((t) => t.measure || !t.expected[lv.outputs[0]]), 'both kinds were seen');
    });
  }

  it('every mark is drawn at its place, with a rim of paper under it, and white when it passes, red when not', () => {
    for (const lv of LEVELS) {
      for (const c of circuitsOf(lv).slice(0, 5)) {
        const { g, message, calls } = sheet(lv, c.circuit, [W, P.height(lv, 13), false, 1], run);
        if (message) continue;
        const drawn = calls.filter(isMark), mid = (q) => [(q.box[0] + q.box[2]) / 2, (q.box[1] + q.box[3]) / 2], measured = drawn.length - 2 * g.marks.length;
        assert.equal(measured, lv.tests.filter((t) => t.measure).length, lv.id + ': a rim and a mark a line, and one mark for every measured line');
        g.marks.forEach((m, k) => {
          for (const q of [drawn[k], drawn[g.marks.length + k]]) { const [x, y] = mid(q); assert.ok(Math.abs(x - m.x) < 1e-6 && Math.abs(y - m.y) < 1e-6, lv.id + ' line ' + m.row + ': drawn at ' + x + ', ' + y); }
          assert.equal(drawn[g.marks.length + k].color, m.passed ? C.ok : C.bad);
          assert.ok(drawn[k].w > drawn[g.marks.length + k].w, 'the rim is the wider stroke');
        });
      }
    }
  });

  it('dots lead from the green to every mark that missed it, and stop at a mark and at a name', () => {
    let through = 0;
    for (const lv of LEVELS) for (const c of circuitsOf(lv)) for (const size of sizesOf(lv)) {
      const { g, calls, message } = sheet(lv, c.circuit, size, run), where = lv.id + ' “' + c.name + '” ' + size.slice(0, 2).join('×') + ', line ';
      if (message) continue;
      const names = texts(calls).filter((q) => q.color === C.also), dots = calls.filter((q) => q.op === 'stroke' && q.color === C.miss);
      const on = (q, y) => Math.abs((q.box[1] + q.box[3]) / 2 - y) <= 1;
      for (const m of g.marks) {
        const b = greenAt(calls, m.y), d = dots.filter((q) => on(q, m.y)), at = where + m.row + ': ', gap = !b || m.passed ? 0 : Math.max(m.x - b[1], b[0] - m.x);
        if (gap < 6) { assert.equal(d.length, 0, at + 'no dots without room for them'); continue; }
        const within = (more) => names.filter((n) => n.box[1] < m.y + more && n.box[3] > m.y - more && n.box[0] < Math.max(m.x, b[0]) && n.box[2] > Math.min(m.x, b[1])), held = within(1);
        if (gap > 12 && !within(3).length) { assert.equal(d.length, 1, at + 'one row of dots'); assert.ok(d[0].box[2] - d[0].box[0] > gap - 9, at + 'from the green to the mark'); }
        for (const q of d) {
          assert.ok(m.x > q.box[2] + 1 || m.x < q.box[0] - 1, at + 'dots through the mark');
          assert.ok(b[0] >= q.box[2] || b[1] <= q.box[0], at + 'dots in the green');
          assert.ok(held.every((n) => q.box[2] <= n.box[0] || q.box[0] >= n.box[2]), at + 'dots through ' + held.map((n) => n.s));
        }
        through += held.length;
      }
    }
    assert.ok(through > 0, 'a name did stand in the way of some');
  });
});

describe('打印纸: numbers and words', () => {
  it('every printed line has its x and its value, two decimals, a real minus sign; a value that is not there is –', () => {
    for (const lv of LEVELS) {
      const o = lv.outputs[0], ax = SPICE._analog.xAxis(lv);
      for (const c of circuitsOf(lv)) {
        const { g, res, message, calls } = sheet(lv, c.circuit, [W, P.height(lv, 13), false, 1], run);
        if (message) continue;
        const said = texts(calls).map((q) => q.s), rows = res.rows.filter((r) => !r.measure);
        const first = texts(calls).filter((q) => q.box[2] > 45.9 && q.box[2] < 46.1 && q.y > g.y0).map((q) => q.s);
        assert.deepEqual(first, rows.map((r) => minus(Number(((r.t != null ? r.t : r.inputs[lv.analysis.sweep]) * ax.scale).toPrecision(4)))), lv.id + ': the first column');
        const second = texts(calls).filter((q) => q.box[2] > 85.9 && q.box[2] < 86.1 && q.y > g.y0 && q.y < g.y0 + g.rows * g.rowH).map((q) => q.s);
        assert.deepEqual(second, rows.map((r) => { const v = r.actual[o]; return v == null ? '–' : minus((Math.abs(v) < 0.005 ? 0 : v).toFixed(2)); }), lv.id + ': the second column');
        assert.ok(!said.some((s) => /NaN|undefined|null|-/.test(s)), lv.id + ': ' + said.filter((s) => /NaN|undefined|null|-/.test(s)));
      }
    }
  });

  it('before a run the second column has one number: the line the board stands at', () => {
    const lv = lvOf('can-6'), at = (more) => { const { g, calls } = sheet(lv, lv.solution, [W, P.height(lv, 13), false, 1], () => Object.assign({ scan: 3 }, more)); return texts(calls).filter((q) => Math.abs(q.box[2] - 86) < 0.1 && q.y > g.y0); };
    const one = at();
    assert.equal(one.length, 1); assert.match(one[0].s, /^0\.\d\d$/); assert.equal(one[0].color, C.pencil);
    assert.equal(at({ stale: true }).length, 0, 'a line that is still being computed has no number');
  });

  it('two texts never lie on each other', () => {
    for (const lv of LEVELS) for (const c of circuitsOf(lv)) for (const size of sizesOf(lv)) for (const more of [null, run]) {
      const { calls, message } = sheet(lv, c.circuit, size, more), all = texts(calls).filter((q) => !message || q.size !== 12.5);
      all.forEach((a, i) => all.slice(i + 1).forEach((b) => {
        const x = Math.min(a.box[2], b.box[2]) - Math.max(a.box[0], b.box[0]), y = Math.min(a.box[3], b.box[3]) - Math.max(a.box[1], b.box[1]);
        assert.ok(x <= 0.5 || y <= 0.5, lv.id + ' “' + c.name + '” ' + size.slice(0, 2).join('×') + ': 「' + a.s + '」 on 「' + b.s + '」');
      }));
    }
  });

  it('the small sheet has no values, only round numbers in the first column, and the unit at both axes', () => {
    for (const lv of LEVELS) for (const size of SMALL) {
      const { g, calls } = sheet(lv, lv.solution, size, run), t = texts(calls), scan = t.filter((q) => q.color === C.scan);
      assert.equal(scan.length, 1, lv.id + ': the scan line has its own number'); assert.ok(scan[0].box[2] <= g.x0);
      assert.equal(t.filter((q) => q.s === 'V').length, SPICE._analog.xAxis(lv).unit === 'V' ? 2 : 1);
      const left = t.filter((q) => q.y > g.y0 && q.box[2] < g.x0), ys = left.map((q) => q.y).sort((a, b) => a - b);
      assert.ok(left.length >= 3, lv.id + ' ' + size + ': ' + left.map((q) => q.s)); assert.ok(ys.every((y, i) => !i || y - ys[i - 1] >= 9.5), lv.id + ' ' + size + ': ' + ys);
    }
  });

  it('the name of every faint curve stands beside it once, clear of the green, and of the pencil line where there is room', () => {
    for (const lv of LEVELS.filter((l) => (l.plot.also || []).length)) for (const c of circuitsOf(lv)) for (const size of sizesOf(lv)) {
      const { g, calls, st, message } = sheet(lv, c.circuit, size, run), names = texts(calls).filter((q) => q.color === C.also);
      const where = lv.id + ' “' + c.name + '” ' + size.slice(0, 2).join('×') + ': ';
      assert.deepEqual(names.map((q) => q.s).sort(), Object.keys(st.also).sort(), where);
      for (const n of names) {
        assert.ok(n.box[0] >= g.x0 && n.box[2] <= g.x1, where + n.s + ' stays in the strip');
        for (let y = n.box[1]; y <= n.box[3]; y++) { const b = greenAt(calls, y); assert.ok(!b || b[1] <= n.box[0] || b[0] >= n.box[2], where + n.s + ' lies on the green'); }
        if (!message) assert.ok(g.marks.every((m) => m.x + 3 < n.box[0] || m.x - 3 > n.box[2] || m.y + 3 < n.box[1] || m.y - 3 > n.box[3]), where + n.s + ' lies under a mark');
      }
    }
  });
});

describe('打印纸: what lies on top of what', () => {
  const lv = lvOf('can-6'), wrong = lv.wrong[1].circuit, size = [W, P.height(lv, 13), false, 1];
  const first = (calls, f, name) => { const c = calls.find(f); assert.ok(c, name + ' is drawn'); return c.i; };
  const last = (calls, f, name) => { const c = calls.filter(f).pop(); assert.ok(c, name + ' is drawn'); return c.i; };
  const isPencil = (c) => c.op === 'stroke' && c.w === 1.6 && (c.color === C.pencil || c.color === C.bad), isScan = (c) => c.op === 'stroke' && c.color === C.scan && c.w === 1;

  it('paper, green, the red ground of the named line, faint curves, pencil, scan line, marks', () => {
    for (const s of [size, SMALL[0]]) {
      const { calls } = sheet(lv, wrong, s, (res) => ({ printed: res.rows, named: res.named, scan: A.lines(lv)[res.named] }));
      assert.equal(calls[0].op, 'rect'); assert.equal(calls[0].color, C.paper); assert.deepEqual(calls[0].box, [0, 0, s[0], s[1]]);
      const order = [
        last(calls, (c) => c.color === C.bar, 'the last bar'), first(calls, (c) => c.color === C.band, 'the green'), last(calls, (c) => c.color === C.bandEdge, 'its edge'),
        first(calls, (c) => c.color === C.named, 'the named line'), first(calls, (c) => c.op === 'stroke' && c.color === C.also, 'the faint curve'), first(calls, isPencil, 'the pencil line'), last(calls, isPencil, 'the pencil line'),
        first(calls, isScan, 'the scan line'), first(calls, isMark, 'a rim'), last(calls, isMark, 'a mark'),
      ];
      order.reduce((a, b) => { assert.ok(a <= b, order.join(' ')); return b; });
    }
  });

  it('the pencil line is red along the lines that fail and cyan along the others', () => {
    const { g, res, calls } = sheet(lv, wrong, size), parts = calls.filter(isPencil);
    for (const p of parts) {
      const rows = res.rows.filter((r, k) => g.y0 + (k + 0.5) * g.rowH > p.box[1] && g.y0 + (k + 0.5) * g.rowH < p.box[3]);
      assert.ok(rows.length && rows.every((r) => r.passed === (p.color === C.pencil)));
    }
    assert.deepEqual([...new Set(parts.map((p) => p.color))].sort(), [C.bad, C.pencil].sort());
    const pale = sheet(lv, wrong, size, () => ({ stale: true })).calls.filter(isPencil);
    assert.ok(pale.every((p) => p.alpha < 0.5), 'and pale while a slow circuit is being computed');
  });

  it('where the board stands: one line, one handle, a ring on the pencil line, but never a ring on a mark', () => {
    const ring = (c) => c.op === 'stroke' && c.color === C.scan && c.w === 1.6;
    const before = sheet(lv, lv.solution, size, () => ({ scan: 2 })), after = sheet(lv, lv.solution, size, (res) => ({ scan: 2, printed: res.rows }));
    for (const s of [before, after]) {
      const y = s.g.yOf(2), l = s.calls.filter(isScan);
      assert.equal(l.length, 1); assert.ok(Math.abs((l[0].box[1] + l[0].box[3]) / 2 - y) <= 0.5);
      assert.equal(s.calls.filter((c) => c.op === 'fill' && c.color === C.scan).length, 1);
    }
    assert.equal(before.calls.filter(ring).length, 1); assert.equal(after.calls.filter(ring).length, 0);
    assert.equal(sheet(lv, lv.solution, size, () => ({ scan: 2, pencil: null })).calls.filter(ring).length, 0);
  });

  it('while it prints: the lines so far, the print bar under them, no scan line', () => {
    for (const n of [1, 8, 21]) for (const s of [size, SMALL[0]]) {
      const { g, calls } = sheet(lv, wrong, s, (res) => ({ printed: res.rows.slice(0, n), head: true }));
      assert.equal(g.marks.length, n);
      assert.equal(calls.filter(isScan).length, 0);
      const bar = calls.filter((c) => c.op === 'rect' && c.color === C.head && c.box[2] - c.box[0] > 100);
      assert.equal(bar.length, 1); assert.ok(Math.abs(bar[0].box[1] - (g.y0 + n * g.rowH)) <= 0.51, 'under line ' + n);
      assert.ok(g.marks.every((m) => m.y < bar[0].box[1]));
      assert.ok(bar[0].i > last(calls, isMark, 'a mark'));
    }
  });

  it('the same arguments give the same picture', () => {
    const a = sheet(lv, wrong, size, run).calls, b = sheet(lv, wrong, size, run).calls;
    assert.deepEqual(a, b);
  });
});

describe('打印纸: sizes', () => {
  it('nothing leaves the paper, no number is missing: every level, circuit and size, before, during and after a run', () => {
    let n = 0;
    for (const lv of LEVELS) for (const c of circuitsOf(lv)) for (const size of sizesOf(lv)) {
      const ways = [null, run, (res, message) => (message ? {} : { printed: res.rows.slice(0, 7), head: true }), (res) => ({ scan: A.lines(lv)[lv.tests.filter((t) => !t.measure).length - 2], printed: [] })];
      for (const way of ways) {
        const { calls } = sheet(lv, c.circuit, size, way), where = lv.id + ' “' + c.name + '” ' + size.join(' ') + ' way ' + ways.indexOf(way) + ': '; n++;
        for (const q of calls) {
          assert.ok(q.box.every(Number.isFinite), where + q.op + ' ' + (q.s || q.color) + ' ' + q.box);
          const over = Math.max(-q.box[0], -q.box[1], q.box[2] - size[0], q.box[3] - size[1]);
          if (over > 0.01) assert.fail(where + q.op + ' ' + (q.s || q.color) + ' leaves the paper by ' + over.toFixed(2) + ' px: ' + q.box.map((v) => v.toFixed(1)));
        }
      }
    }
    assert.ok(n > 1000, n + ' sheets');
  });

  it('rows and straight lines lie on whole device pixels, at every pixel ratio', () => {
    const lv = lvOf('can-6'), whole = (v, d) => Math.abs(v * d - Math.round(v * d)) < 1e-6;
    for (const [w, h, compact] of [[W, 313, false], [W, 299, false], [364, 195, true]]) for (const d of [1, 1.25, 1.5, 2, 3]) {
      const { calls } = sheet(lv, lv.solution, [w, h, compact, d], run);
      for (const q of calls.filter((c) => c.color === C.bar || (c.op === 'stroke' && c.w === 1 && (c.color === C.bandEdge || c.color === C.scan) && c.shape[0].length === 2))) {
        const ends = q.op === 'rect' ? [q.box[1], q.box[3]] : q.box[3] - q.box[1] < 1.01 ? [q.box[1]] : [q.box[0]];
        // a line of one px is a whole number of device pixels wide only where the ratio is whole
        if (q.op === 'rect' || Number.isInteger(d)) assert.ok(ends.every((v) => whole(v, d)), w + '×' + h + ' at ' + d + ': ' + q.op + ' ' + q.color + ' ' + q.box);
      }
    }
  });

  it('lines of 10.5 to 13 px, and the sheet as high as they need: 209 px (can-4) to 313 px (can-6)', () => {
    assert.equal(P.height(lvOf('can-4'), 13), 209); assert.equal(P.height(lvOf('can-6'), 13), 313);
    for (const lv of LEVELS) {
      const n = P.rowsOf(lv).length;
      assert.equal(P.lineHeight(lv, 5000), 13); assert.equal(P.lineHeight(lv, 0), 10.5);
      for (let free = P.height(lv, 10.5) + 1; free < P.height(lv, 13); free += 7) {
        const l = P.lineHeight(lv, free), hh = P.height(lv, l);
        assert.ok(l >= 10.5 && l <= 13 && hh <= free + 0.5 && hh > free - 1.5, lv.id + ': ' + free + ' px free, a sheet of ' + hh);
        assert.ok(Math.abs(P.layout({ x: 0, y: 0, w: W, h: hh }, lv, false).rowH - l) < 0.5 / n + 1e-9);
      }
    }
    // the 41-line sheets of v1.7 beside a three-line goal at 1440 × 900 (593 px left): the smallest lines, still under 10 % over
    assert.deepEqual(WAVES.map((lv) => P.rowsOf(lv).length), [21, 41, 41, 41, 41]);
    assert.deepEqual(LEVELS.filter(lv => !lv.parent).map((lv) => lv.tests.length - P.rowsOf(lv).length), [0, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3]);
  });

  it('a place on the paper and a value are each other’s answer', () => {
    for (const lv of LEVELS) for (const size of [sizesOf(lv)[0], SMALL[0]]) {
      const { g } = sheet(lv, lv.solution, size), xs = A.lines(lv);
      xs.forEach((x, k) => {
        assert.equal(g.rowAt(g.yOf(x)), k); assert.ok(Math.abs(g.xAt(g.yOf(x)) - x) < 1e-9 * Math.max(1, Math.abs(x)));
        assert.equal(g.rowAt(g.y0 + (k + 0.02) * g.rowH), k); assert.equal(g.rowAt(g.y0 + (k + 0.98) * g.rowH), k);
      });
      assert.equal(g.rowAt(-50), 0); assert.equal(g.rowAt(5000), xs.length - 1);
      assert.equal(g.xAt(-50), xs[0]); assert.ok(Math.abs(g.xAt(5000) - xs[xs.length - 1]) < 1e-12 + 1e-9 * xs[xs.length - 1]);
      assert.equal(g.xOf(lv.plot.min), g.x0); assert.equal(g.xOf(lv.plot.max), g.x1);
    }
  });
});

describe('打印纸: what is wrong stands on the paper', () => {
  const say = [
    T('sim.analog.shortGnd', { a: 'BAT' }), T('sim.analog.shortTwo', { a: 'GRID', b: 'BAT' }), T('sim.analog.burn', { id: 'D1' }), T('sim.analog.noConv'), T('sim.analog.tooFast'),
    T('run.analog.floating', { out: 'OUT' }), T('ui.paper.cut'), T('run.analog.slow', { out: 'CLK', span: '50 µs' }),
  ];
  const nb = (s) => s.replace(/(\d) (?=[A-Za-zµΩ])/g, '$1\u00a0'), measure = (s) => widthOf(s, '12.5px sans');

  it('wrap: rows that fit, no word broken, no row that begins with ，。：, never 1–2 characters alone at the end', () => {
    for (const s of say.concat(say.map(nb), 'OUT', '短路', 'Two supplies push against each other: a short circuit', '')) {
      for (let w = 90; w <= 340; w += 6) {
        const rows = P.wrap(s, w, measure), where = '「' + rows.join('／') + '」 in ' + w + ' px';
        assert.equal(rows.join('').replace(/ /g, ''), s.replace(/ /g, ''), 'nothing is lost: ' + where);
        assert.ok(rows.every((r) => measure(r) <= w || !/[ \u2e80-\uffef]/.test(r)), 'too wide: ' + where);
        assert.ok(rows.every((r) => !/^[，。：；、！？）」]/.test(r)), 'punctuation at the start: ' + where);
        assert.ok(rows.length < 2 || rows[rows.length - 1].length > 2, 'alone at the end: ' + where);
        rows.slice(0, -1).forEach((r, i) => assert.ok(!(/[A-Za-z0-9µ\u00a0]$/.test(r) && /^[A-Za-z0-9µ\u00a0]/.test(rows[i + 1])) || s.includes(r + ' ' + rows[i + 1].slice(0, 3)), 'a word is broken: ' + where));
      }
    }
  });

  it('every message of every level: on the strip under the axis, over everything else, and no pencil line behind it', () => {
    let n = 0;
    for (const lv of LEVELS) for (const size of sizesOf(lv)) for (const message of say) for (const grave of [false, true]) {
      const { g, calls } = sheet(lv, lv.solution, size, () => ({ message, grave })), m = g.message, slip = calls.findIndex((c) => c.color === C.slip), where = lv.id + ' ' + size.slice(0, 2).join('×') + ' 「' + message + '」: ';
      assert.ok(m, where); n++;
      assert.ok(m.y >= g.y0 && m.y + m.h <= g.y0 + g.rows * g.rowH && m.x >= g.x0 && m.x + m.w <= g.x1, where + JSON.stringify(m));
      assert.ok(calls.slice(slip).every((c) => ['rect', 'frame', 'text'].includes(c.op)), where + 'the slip lies on top');
      assert.deepEqual(texts(calls.slice(slip)).map((c) => c.s), m.lines); assert.ok(texts(calls.slice(slip)).every((c) => c.box[0] >= m.x && c.box[2] <= m.x + m.w && c.box[1] >= m.y && c.box[3] <= m.y + m.h), where);
      assert.equal(calls.filter((c) => c.op === 'stroke' && (c.w === 1.6 && c.color === C.pencil)).length, 0, where + 'no pencil line');
      assert.equal(calls[slip + 1].color, grave ? C.bad : C.edge);
      if (message.split(/(?<=[，：；。])/).every((c) => widthOf(c, '12.5px sans') <= g.x1 - g.x0 - 20)) {   // room for every clause: no row ends inside one
        assert.ok(m.lines.slice(0, -1).every((l) => /[，：；。]$/.test(l) || message.includes(l + ' ')), where + m.lines.join('／'));
      }
    }
    assert.ok(n > 500);
  });

  it('keeps the whole warning legible on short landscape plots', () => {
    const level = lvOf('can-1');
    const messages = [T('run.analog.floating', { out: 'OUT' }), T('sim.analog.shortGnd', { a: 'BAT' }),
      'La sortie OUT est flottante : aucun chemin conducteur de courant ne lui est relié',
      'Выход OUT в плавающем состоянии: к нему нет ни одного пути для прохождения тока'];
    for (const [w, h] of [[123, 153], [189, 113], [145, 153], [100, 99]]) for (const message of messages) {
      const { g, calls } = sheet(level, SPICE.emptyCircuit(), [w, h, true, 2], () => ({ message }));
      const m = g.message, ink = texts(calls.slice(calls.findIndex(c => c.color === C.slip)));
      const where = [w, h, message].join(' ');
      assert.ok(m.x >= 0 && m.y >= 0 && m.x + m.w <= w && m.y + m.h <= h, where);
      assert.equal(ink.map(c => c.s).join('').replace(/\s/g, ''), message.replace(/\s/g, ''), where);
      ink.forEach((c, i) => {
        assert.ok(c.size >= 11 && c.box[0] >= m.x && c.box[1] >= m.y &&
          c.box[2] <= m.x + m.w && c.box[3] <= m.y + m.h, where);
        if (i) assert.ok(c.box[1] >= ink[i - 1].box[3], where);
      });
    }
  });
  it('a slip that has room beside the green does not lie on it', () => {
    const lv = lvOf('can-1'), { g, calls, message } = sheet(lv, SPICE.emptyCircuit(), [W, P.height(lv, 13), false, 1]), m = g.message;
    assert.equal(message, T('run.analog.floating', { out: 'OUT' }));
    for (let y = m.y; y <= m.y + m.h; y++) { const b = greenAt(calls, y); assert.ok(b[1] <= m.x || b[0] >= m.x + m.w, 'at ' + y + ': ' + b + ' under ' + JSON.stringify(m)); }
  });
});

describe('打印纸: the lines of v1.7', () => {
  const clock = lvOf('spi-5'), quick = JSON.parse(JSON.stringify(clock.solution));
  quick.comps.filter((c) => c.type === 'R').forEach((c, i) => { if (!i) c.value = 10e3; });

  it('a run that had to stop early prints the lines it has, says so under them, and nothing below that', () => {
    const res = A.run(clock, quick), had = res.rows.filter((r) => !r.measure && r.actual.CLK != null).length;
    assert.ok(!res.errors.length && had > 5 && had < 40, 'the fixture stops early: ' + had + ' of 41 lines');
    for (const size of sizesOf(clock)) {
      const { g, calls } = sheet(clock, quick, size, () => ({ printed: res.rows, cut: had, named: -1 }));
      const line = calls.filter((c) => c.op === 'stroke' && c.color === C.dim && c.dash.length), y = g.y0 + had * g.rowH;
      assert.equal(g.marks.length, had); assert.ok(g.marks.every((m) => m.y < y));
      assert.equal(line.length, 1); assert.ok(Math.abs(line[0].box[1] - y) <= 1);
      assert.equal(texts(calls).filter((c) => c.size === 12.5).map((c) => c.s).join(''), T('ui.paper.cut'));
      assert.ok(!texts(calls).some((c) => c.s === '–'));
    }
    const { calls } = sheet(clock, quick, sizesOf(clock)[0], () => ({ printed: res.rows.slice(0, 5), cut: had, head: true }));
    assert.ok(!texts(calls).some((c) => c.s === T('ui.paper.cut')), 'not before the printer is there');
  });

  it('the measured lines stand under the strip: empty before a run, then value, mark and target', () => {
    const size = [W, P.height(clock, 13), false, 1], names = ['period', 'high', 'low'].map((k) => T('run.analog.' + k));
    const under = (more) => { const s = sheet(clock, clock.solution, size, more), y = s.g.y0 + s.g.rows * s.g.rowH; return { all: texts(s.calls).filter((c) => c.box[1] > y).map((c) => c.s), marks: s.calls.filter((c) => isMark(c) && c.box[1] > y) }; };
    const before = under(), after = under(run), half = under((res) => ({ printed: res.rows.slice(0, 42), head: true }));
    assert.deepEqual(names.map((n) => before.all.includes(n)), [true, true, true]); assert.equal(before.all.filter((s) => s === '…').length, 3); assert.equal(before.marks.length, 0);
    assert.equal(after.all.filter((s) => s === '…').length, 0); assert.equal(after.marks.length, 3); assert.ok(after.marks.every((m) => m.color === C.ok));
    assert.ok(after.all.some((s) => /^11–13 µs$/.test(s)) && after.all.some((s) => /^1[12]\.?\d* µs$/.test(s)), after.all.join(' | '));
    assert.equal(half.marks.length, 1, 'printed one after the other');
    const bad = sheet(clock, clock.wrong[0].circuit, size, run), res = A.run(clock, clock.wrong[0].circuit);
    if (!A.trouble(clock, res)) assert.equal(bad.calls.filter((c) => isMark(c) && c.color === C.bad).length, res.rows.filter((r) => !r.passed).length);
    assert.ok(texts(sheet(clock, clock.solution, SMALL[0], run).calls).every((c) => !names.includes(c.s)), 'the small sheet has none');
  });
});
