/* Design v1.6/v1.7: searches behind the pars of docs/DESIGN-v16-analog.md §8.
 *   node tools/design-v16/search.js            fewer parts than par: every circuit, every value            (all levels)
 *   node tools/design-v16/search.js --par      exactly par parts: what else passes, and at what power
 *   node tools/design-v16/search.js --grid     the reference's wiring with every pair of values: how many pass, how many
 *                                              earn ★★★, the best power, how close the passing ones come to the band
 *   … can-5 spi-4                         only these levels;  --sets: one line for every set of parts as it is done
 *
 * Space. k parts of the palette (as a multiset); every pin on any net: a source, GND, VDD, OUT, or an inner net. Inner
 * nets are numbered by first use and identical parts kept in order, which leaves at least one circuit of every shape.
 * Left out, because a circuit with fewer parts does the same: a two-pin part with both pins on one net or both on
 * fixed nets; an inner net with a single pin (a loose C or E of an NPN stays in: it makes a diode); a transistor or
 * inverter whose gate hangs loose (0 V, the same as GND); a part that no path of free nets joins to OUT. OUT wired straight
 * to a source or GND is tried once with no parts (nothing else on the board can change it).
 * Values: the whole list of the level for every part. In a transient the first pass runs a coarse grid (every second
 * value, steps up to four times as long) against a much wider goal, and only wirings that come near are run with every
 * value. Where the goal is a period, sets of parts without an inverter are not run: resistors and capacitors on constant
 * supplies give sums of k real decaying exponentials (k = nets), and such a sum passes a level at most k times, never
 * the five times that two whole periods take.
 */
'use strict';
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'src');
require(path.join(SRC, 'logic.js')); require(path.join(SRC, 'levels.js'));
const SPICE = globalThis.SPICE;
const A = require('./analog.js')(SPICE), E = A.E;
const { MAIN } = require('./levels-v16.js')(SPICE);

const PINS = { R: 2, C: 2, D: 2, DZ: 2, NPN: 3, NMOS: 3, PMOS: 3, INV: 2 };
const SYM = { R: true, C: true };
const TOL = 1e-6;

/* ---------------------------------------------------------------- a level as numbers */
function board(lv) {
  const fixed = lv.inputs.map((n) => ({ name: n, src: n })).concat([{ name: '0', volt: 0 }], lv.rails === true ? [{ name: 'vdd', volt: A.VDD }] : []);
  return { fixed, F: fixed.length, out: fixed.length, gnd: lv.inputs.length, vdd: lv.rails === true ? lv.inputs.length + 1 : -1 };
}
/** all ways to wire the parts `types` (sorted): arrays of net numbers per part; nets 0 … F−1 are fixed, F is OUT, then inner ones */
function* wirings(types, b) {
  const pins = types.reduce((a, t) => a + PINS[t], 0), maxNet = b.F + Math.floor((pins + 2) / 2);
  const w = types.map((t) => new Array(PINS[t]).fill(0));
  function* pin(i, p, next) {
    if (i === types.length) { if (good()) yield w.map((x) => x.slice()); return; }
    if (p === PINS[types[i]]) {
      if (i && types[i] === types[i - 1] && less(w[i], w[i - 1])) return;
      if (useless(types[i], w[i])) return;
      yield* pin(i + 1, 0, next); return;
    }
    const lo = SYM[types[i]] && p === 1 ? w[i][0] : 0;
    for (let n = lo; n <= Math.min(next, maxNet); n++) { w[i][p] = n; yield* pin(i, p + 1, n === next ? next + 1 : next); }
  }
  const less = (a, c) => { for (let k = 0; k < a.length; k++) if (a[k] !== c[k]) return a[k] < c[k]; return false; };
  const isF = (n) => n < b.F;
  function useless(t, x) {
    if (PINS[t] === 2 && t !== 'INV') return x[0] === x[1] || (isF(x[0]) && isF(x[1]));
    if (t === 'INV') return isF(x[1]);
    if (t === 'NPN') return (x[0] === x[1] && x[1] === x[2]) || x.every(isF);
    return x[0] === x[2] || (isF(x[0]) && isF(x[2]));            // MOS: D and S on one net, or both on fixed nets
  }
  function good() {
    const count = new Map(), soft = new Map();
    types.forEach((t, i) => w[i].forEach((n, p) => { count.set(n, (count.get(n) || 0) + 1); if (t === 'NPN' && p !== 1) soft.set(n, true); }));
    if (!count.has(b.out)) return false;
    for (const [n, c] of count) if (n > b.out && c < 2 && !soft.has(n)) return false;
    const seen = new Set([b.out]), part = new Array(types.length).fill(false);
    for (let more = true; more;) { more = false; types.forEach((t, i) => { if (!part[i] && w[i].some((n) => !isF(n) && seen.has(n))) { part[i] = more = true; w[i].forEach((n) => { if (!isF(n)) seen.add(n); }); } }); }
    return part.every(Boolean);
  }
  yield* pin(0, 0, b.F + 1);
}
/** the solver's net for a wiring; set(values) changes the values in place */
function netFor(lv, b, types, wires) {
  const tran = lv.analysis.type === 'tran';
  let nets = b.F + 1; wires.forEach((x) => x.forEach((n) => { nets = Math.max(nets, n + 1); }));
  const el = [], tune = [], M = A.MODELS;
  const mos = (id, t, d, g, s, w) => { const m = M[t].p, e = { k: 'M', id, d, g, s, b: t === 'NMOS' ? b.gnd : b.vdd, p: t === 'NMOS' ? 1 : -1, beta: m.KP * w / A.L_MOS, vto: m.VTO, lambda: m.LAMBDA, bulk: BULK }; el.push(e); return e; };
  types.forEach((t, i) => {
    const x = wires[i], id = t + (i + 1);
    if (t === 'R') { const e = { k: 'R', id, a: x[0], b: x[1], g: 0 }; el.push(e); tune.push((v) => { e.g = 1 / v; }); }
    else if (t === 'C') { const e = { k: 'C', id, a: x[0], b: x[1], c: 0 }; el.push(e); tune.push((v) => { e.c = v; }); }
    else if (t === 'D' || t === 'DZ') { el.push({ k: 'D', id, a: x[0], b: x[1], m: M[t].p }); tune.push(null); }
    else if (t === 'NPN') { el.push({ k: 'Q', id, c: x[0], b: x[1], e: x[2], m: M.NPN.p }); tune.push(null); }
    else if (t === 'INV') {
      mos(id + '.MP', 'PMOS', x[1], x[0], b.vdd, A.INV.wp); mos(id + '.MN', 'NMOS', x[1], x[0], b.gnd, A.INV.wn);
      el.push({ k: 'C', id: id + '.CA', a: x[0], b: b.gnd, c: A.INV.ca }, { k: 'C', id: id + '.CY', a: x[1], b: b.gnd, c: A.INV.cy }); tune.push(null);
    } else { const e = mos(id, t, x[0], x[1], x[2], 1); tune.push((v) => { e.beta = M[t].p.KP * v / A.L_MOS; }); }
  });
  const at = (n) => (n === '0' ? b.gnd : n === 'vdd' ? b.vdd : b.out);
  for (const l of lv.loads || []) {
    const a = at(l.a), c = at(l.b);
    el.push(l.type === 'R' ? { k: 'R', id: l.id, a, b: c, g: 1 / l.value } : l.type === 'C' ? { k: 'C', id: l.id, a, b: c, c: l.value } : l.type === 'I' ? { k: 'I', id: l.id, a, b: c, src: l.src } : { k: 'D', id: l.id, a, b: c, m: M.D.p });
  }
  const freeNets = []; for (let n = b.F; n < nets; n++) freeNets.push(n);
  const free = new Int32Array(nets).fill(-1); freeNets.forEach((n, i) => { free[n] = i; });
  if (tran) for (const n of freeNets) el.push({ k: 'C', id: '~' + n, a: n, b: b.gnd, c: 0.1e-12 });
  const fixed = b.fixed.map((f, i) => ({ net: i, volt: f.volt, src: f.volt == null ? f.src : null }));
  return { net: { n: freeNets.length, nets, free, freeNets, fixed, el }, set: (vals) => vals.forEach((v, i) => { if (tune[i]) tune[i](v); }) };
}
const BULK = (() => { const c = A.compile(MAIN.find((l) => l.id === 'can-6'), MAIN.find((l) => l.id === 'can-6').solution); return c.el.find((e) => e.k === 'M').bulk; })();

/* ---------------------------------------------------------------- verdicts */
/** does the DC level pass? -> average power, or null at the first failing row */
function dcPass(lv, b, net) {
  const s = new E.Solver(net), base = A.constants(lv), T = lv.tests, n = T.length;
  const src = Object.assign({}, base);
  const order = [0, n - 1, n >> 1]; for (let k = 0; k < n; k++) if (!order.includes(k)) order.push(k);
  let p = 0;
  for (const k of order) {
    Object.assign(src, T[k].inputs);
    if (!s.dc(src)) return null;
    const band = T[k].expected.OUT, v = s.v[b.out];
    if (band && (v < band[0] - TOL || v > band[1] + TOL)) return null;
    const cur = s.currents(src, null); for (const i of cur) for (const x of i) if (Math.abs(x) > 10) return null;
    p += s.power(src, null) / n;
  }
  return p;
}
/** a transient: rows of a wave, or the measured period; wide: a much wider goal for the coarse pass */
function tranPass(lv, b, net, wide) {
  const an = lv.analysis, names = Object.keys(lv.sources || {}), src = {};
  const srcAt = (t) => { for (const n of names) src[n] = A.waveAt(lv.sources[n], t); return src; };
  const corners = [].concat(...Object.values(lv.sources || {}).map((s) => (s.pulse ? [s.pulse[2], s.pulse[2] + s.pulse[3]] : [])));
  const o = lv.outputs[0], rows = lv.tests.filter((t) => t.t != null), meas = lv.tests.filter((t) => t.measure);
  let k = 0, bad = false;
  const opts = { hmax: wide ? 4 * an.hmax : an.hmax, corners, stops: rows.map((r) => r.t) };
  if (!meas.length) {
    // stop at the first row that is out; wide: the row may miss the band by 0.8 V
    const slack = wide ? 0.8 : TOL;
    opts.watch = (t, v) => {
      while (k < rows.length && rows[k].t <= t * (1 + 1e-12)) {
        const e = rows[k].expected[o];
        if (e && (v[b.out] < e[0] - slack || v[b.out] > e[1] + slack)) { bad = true; return true; }
        k++;
      }
      return false;
    };
  }
  const res = E.tran(net, srcAt, an.stop, opts);
  if (!meas.length) return res.ok && !bad ? res.power : null;
  if (!res.ok && res.why !== 'steps') return null;
  const m = A.measure(res, b.out, res.t[res.t.length - 1]);
  if (!m) return null;
  const per = meas.find((r) => r.measure === 'period').expected;
  if (wide) return m.period > per[0] / 4 && m.period < per[1] * 4 ? 1 : null;
  for (const r of meas) if (m[r.measure] < r.expected[0] - TOL * 1e-6 || m[r.measure] > r.expected[1] + 1e-12) return null;
  return res.ok ? res.power : null;
}

/* ---------------------------------------------------------------- the search */
function* multisets(types, k, from) { if (k === 0) { yield []; return; } for (let i = from || 0; i < types.length; i++) for (const r of multisets(types, k - 1, i)) yield [types[i]].concat(r); }
function* values(lists) { if (!lists.length) { yield []; return; } for (const v of lists[0]) for (const r of values(lists.slice(1))) yield [v].concat(r); }
const second = (l) => l.filter((_, i) => i % 2 === 0 || i === l.length - 1);
const say = (types, wires, vals, b) => types.map((t, i) => t + (vals[i] != null ? ' ' + A.num(vals[i], 3) : '') + '(' + wires[i].map((n) => (n < b.F ? b.fixed[n].name : n === b.out ? 'OUT' : 'N' + (n - b.out))).join(' ') + ')').join('  ');

function search(lv, k, told) {
  const b = board(lv), dc = lv.analysis.type === 'dc', beats = lv.tests.some((t) => t.measure), hits = [];
  let shapes = 0, runs = 0, near = 0; const t0 = Date.now();
  if (k === 0) return { shapes: b.F + 1, runs: b.F + 1, hits: straight(lv), ms: 0 };
  for (const types of multisets(lv.palette, k)) {
    if (beats && !types.includes('INV')) continue;               // cannot keep turning (see the top of the file)
    const full = types.map((t) => (lv.values[t] ? lv.values[t] : [null])), coarse = full.map((l) => (l.length > 3 ? second(l) : l));
    const s0 = shapes, r0 = runs, n0 = near, h0 = hits.length, t1 = Date.now();
    for (const w of wirings(types, b)) {
      shapes++;
      const c = netFor(lv, b, types, w);
      if (dc) { for (const v of values(full)) { runs++; c.set(v); const p = dcPass(lv, b, c.net); if (p != null) hits.push({ types, w, v, p }); } continue; }
      let any = full.every((l) => l.length === 1);
      if (!any) for (const v of values(coarse)) { runs++; c.set(v); if (tranPass(lv, b, c.net, true) != null) { any = true; break; } }
      if (!any) continue;
      near++;
      for (const v of values(full)) { runs++; c.set(v); const p = tranPass(lv, b, c.net, false); if (p != null) hits.push({ types, w, v, p }); }
    }
    if (told) told(types.join(' ') + ': ' + (shapes - s0) + ' wirings, ' + (runs - r0) + ' runs, ' + (dc ? '' : (near - n0) + ' came near, ') + (hits.length - h0) + ' pass  (' + ((Date.now() - t1) / 1000).toFixed(1) + ' s)');
  }
  return { shapes, runs, near, hits: hits.map((h) => Object.assign(h, { text: say(h.types, h.w, h.v, b) })), ms: Date.now() - t0 };
}
/** no parts: OUT loose, or wired straight to each source, GND or VDD */
function straight(lv) {
  const r = [], c = SPICE._lv.circuit, o = 'OUT:' + lv.outputs[0] + '.P';
  const to = lv.inputs.map((n) => 'IN:' + n + '.P').concat(['GND.P'], lv.rails === true ? ['VDD.P'] : []);
  for (const w of [[]].concat(to.map((t) => [t + '-' + o]))) if (A.runLevel(lv, c([], w)).passed) r.push({ text: w.join(' ') || 'nothing', p: 0 });
  return r;
}

/* ---------------------------------------------------------------- the grid of the reference's values */
function grid(lv) {
  const parts = lv.solution.comps.map((c) => c.type), at = lv.solution.comps.map((c, i) => (lv.values[c.type] ? i : -1)).filter((i) => i >= 0);
  let n = 0, pass = 0, three = 0, best = null, close = Infinity, closeAt = '', refClose = null; const three3 = [];
  for (const v of values(at.map((i) => lv.values[parts[i]]))) {
    const circ = { comps: lv.solution.comps.map((c) => Object.assign({}, c)), wires: lv.solution.wires };
    at.forEach((i, j) => { circ.comps[i].value = v[j]; });
    const r = A.runLevel(lv, circ); n++;
    // how far inside (or, for a failing pair, outside) the band the worst row is, in parts of the band's width; an edge
    // at or beyond a rail (0 V, 5 V) is no edge: nothing can come near it
    let m = Infinity;
    if (r.rows.length) for (const x of r.rows) {
      const list = x.measure ? [[x.actual, x.expected]] : lv.outputs.map((o) => [x.actual[o], x.expected[o]]);
      const volts = x.measure !== 'period', top = lv.rails === true || lv.id === 'spi-1' ? A.VDD : Infinity;
      for (const [a, e] of list) if (e) { const w = e[1] - e[0]; m = a == null ? -Infinity : Math.min(m, volts && e[0] <= 0 ? Infinity : (a - e[0]) / w, volts && e[1] >= top ? Infinity : (e[1] - a) / w); }
    } else m = -Infinity;
    const name = at.map((i, j) => A.num(v[j], 3)).join('/'), isRef = at.every((i, j) => v[j] === lv.solution.comps[i].value);
    if (isRef) refClose = m;
    if (Math.abs(m) < close) { close = Math.abs(m); closeAt = name + (r.passed ? ' (in)' : ' (out)'); }
    if (!r.passed) continue;
    pass++; if (!best || r.metrics.power < best.p) best = { p: r.metrics.power, name };
    if (r.stars === 3) { three++; three3.push(name + ' ' + A.show(r.metrics.power, 'W')); }
  }
  return { n, pass, three, three3, best, close, closeAt, refClose };
}

module.exports = { board, wirings, netFor, dcPass, tranPass, multisets, values, search, straight, grid };
if (require.main === module) {
  const args = process.argv.slice(2), only = args.filter((a) => a[0] !== '-');
  for (const lv of MAIN) {
    if (only.length && !only.includes(lv.id)) continue;
    if (args.includes('--grid')) {
      const g = grid(lv), pc = (x) => (100 * x).toFixed(1) + ' %';
      console.log(lv.id.padEnd(9) + 'values ' + g.n + ', pass ' + g.pass + ', three stars ' + g.three + (g.three < 12 ? ' (' + g.three3.join('; ') + ')' : '') + ', least power ' + A.show(g.best.p, 'W') + ' at ' + g.best.name + ', par ' + A.show(lv.par.power, 'W') +
        '\n         reference is ' + pc(g.refClose) + ' of the band inside; closest call ' + pc(g.close) + ' at ' + g.closeAt);
      continue;
    }
    const par = args.includes('--par');
    for (let k = par ? lv.par.parts : 0; k <= (par ? lv.par.parts : lv.par.parts - 1); k++) {
      const r = search(lv, k, args.includes('--sets') ? (line) => console.log('           ' + line) : null);
      r.hits.sort((x, y) => x.p - y.p);
      const three = r.hits.filter((h) => h.p <= lv.par.power * (1 + 1e-9)).length;
      console.log(lv.id.padEnd(9) + k + ' part(s): ' + r.shapes + ' wirings, ' + r.runs + ' runs, ' + (r.near != null ? r.near + ' came near, ' : '') + r.hits.length + ' pass' + (r.hits.length ? ', ' + three + ' within par power ' + A.show(lv.par.power, 'W') : '') + '  (' + (r.ms / 1000).toFixed(1) + ' s)');
      for (const h of r.hits.slice(0, 12)) console.log('           ' + A.show(h.p, 'W').padEnd(10) + h.text);
    }
  }
}
