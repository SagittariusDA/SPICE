'use strict';
// v1.6 engine (docs/CONTRACT.md §4c, docs/DESIGN-v16-analog.md §4, §6): the solver (src/solver.js) and everything between
// an analog level and the solver (src/analog.js). The checks of tools/design-v16/check.js on the shipped code, picked so
// that the file runs in a few seconds, and what the board and the panels ask of SPICE.analog.
// Levels: the six CANCER levels of the game, and the five waveform levels of tier 7 (v1.7, not in the game yet) as fixtures
// from tools/design-v16/levels-v16.js: they must keep working.
// Run: node --test tests/engine-v16.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const A = SPICE.analog, K = SPICE._analog, E = SPICE._solver, LIB = SPICE.LIB;
const { circuit, pinRef } = SPICE._lv;
const T = (key, params) => SPICE.I18N.t(key, params);

const CANCER = SPICE.LEVELS.filter((l) => l.tier === 'can');
const WAVES = require('../tools/design-v16/levels-v16.js')(SPICE).MAIN.filter((l) => l.tier === 'spi');
const DESIGN = CANCER.filter(l => !l.parent).concat(WAVES); // the original eleven ngspice decks
const LEVELS = CANCER.concat(WAVES, SPICE.LEVELS.filter(l => l.tier === 'spi' && l.parent));
const lvOf = (id) => LEVELS.find((l) => l.id === id);
const EXTRA = require('./fixtures/v16-can.js')(SPICE);
const extrasOf = (lv) => EXTRA[lv.id] || lv.extras || [];
// every circuit the level files know: the reference, the other builds, the mistakes
const circuitsOf = (lv) => [{ name: 'reference', circuit: lv.solution }].concat(extrasOf(lv), lv.wrong.map((w) => ({ name: w.why, circuit: w.circuit })));
const isDc = (lv) => lv.analysis.type === 'dc';
/** A circuit typed as a netlist body on the level, any part and any value allowed. */
function typed(lv, lines) {
  const p = A.parse(Object.assign({}, lv, { palette: null, values: {} }), lines, null);
  assert.deepEqual(p.errors, [], lines);
  return p.circuit;
}
const pinOf = (e) => e.comp + '.' + e.pin;
const near = (a, b, tol, what) => assert.ok(Math.abs(a - b) <= tol, what + ': ' + a + ' instead of ' + b + ' (allowed ' + tol + ')');
const anyPart = (lv) => Object.assign({}, lv, { palette: null, values: {} });
/** The run of a netlist body on a level, any part and any value allowed. */
const ran = (id, lines) => A.run(anyPart(lvOf(id)), typed(lvOf(id), lines));
// a run as text, down to the last bit of every number: two runs are the same or they are not
const face = (r) => JSON.stringify([r.passed, r.message, r.named, r.stars, r.metrics, r.rows.map((x) => x.actual)]);
// seeded: every run of this file draws the same circuits
let seed = 20251225;
const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
/** The same circuit with its parts and wires in another order and some of the wires drawn from the other end. */
const mixed = (c) => ({ comps: shuffle(c.comps), wires: shuffle(c.wires).map((w) => (rnd() < 0.5 ? w : { id: w.id, a: w.b, b: w.a })) });
/** A circuit nobody would draw: up to n parts of these types, every pin on some net or on none. */
function randomCircuit(lv, types, n, values) {
  const comps = [], wires = [], count = {}, hub = {}, parts = 1 + Math.floor(rnd() * n), more = 1 + Math.floor(rnd() * parts);
  const nets = lv.inputs.map((x) => 'IN:' + x + '.P').concat(lv.outputs.map((x) => 'OUT:' + x + '.P'), 'GND.P', lv.rails === true ? ['VDD.P'] : []);
  for (let i = 0; i < parts; i++) {
    const type = pick(types), l = K.PARTS[type].letter, c = { id: l + (count[l] = (count[l] || 0) + 1), type, x: 0, y: 0 };
    if (values[type]) c.value = pick(values[type]);
    comps.push(c);
    for (const p of LIB[type].pins) {
      if (rnd() < 0.04) continue;
      const k = Math.floor(rnd() * (nets.length + more)), pin = c.id + '.' + p.name;
      if (k < nets.length) wires.push([nets[k], pin]); else if (hub[k]) wires.push([hub[k], pin]); else hub[k] = pin;
    }
  }
  return { comps, wires: wires.map(([a, b], i) => ({ id: 'w' + (i + 1), a: pinRef(a), b: pinRef(b) })) };
}

/* ---------------------------------------------------------------------------
 * The solver (src/solver.js) against the formula of the circuit
 * ------------------------------------------------------------------------- */
describe('solver: circuits whose answer is a formula', () => {
  const VT = E.VT, IS = 1e-14, gnd = { rails: 'gnd' };
  const LAB = { id: 'lab', tier: 'can', num: 0, title: 'lab', mode: 'analog', rails: true, inputs: ['IN'], outputs: ['OUT'], palette: null, sources: { IN: { dc: 0 } },
    loads: [], analysis: { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 1 }, plot: { min: 0, max: 5 }, tests: [] };
  /** The voltage of OUT in a netlist body, with these values of the sources. */
  function out(lines, src, o) {
    const lv = Object.assign({}, LAB, o), net = K.compile(lv, typed(lv, lines)), r = E.op(net, Object.assign(K.constants(lv), src));
    assert.ok(r.ok, lines);
    return r.v[net.net('OUT:OUT', 'P')];
  }
  // w + ln w = l: Lambert's W of e^l without the overflow
  const lambert = (l) => { let w = l > 1 ? l - Math.log(l) : Math.exp(l); for (let k = 0; k < 60; k++) w -= (w + Math.log(w) - l) / (1 + 1 / w); return w; };
  const root = (f, a, b) => { const s = f(a) < 0; for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if ((f(m) < 0) === s) a = m; else b = m; } return (a + b) / 2; };

  it('two resistors: Uout = Uin · R2 / (R1 + R2), less the load current through both in parallel', () => {
    for (const [a, b] of [[20e3, 10e3], [100e3, 50e3], [1e3, 100e3]]) for (const v of [0.5, 4.5, 9]) near(out(`R1 IN OUT ${a}\nR2 OUT 0 ${b}`, { IN: v }, gnd), v * b / (a + b), 2e-7, a + ' : ' + b);
    const lv = lvOf('can-2'), net = K.compile(lv, lv.solution);
    for (const i of [0, 0.3e-3, 1.2e-3]) near(E.op(net, { BAT: 9, LOAD: i }).v[net.net('OUT:OUT', 'P')], 9 * 330 / 1010 - i * 680 * 330 / 1010, 1e-6, i + ' A');
  });
  it('a diode behind a resistor: Lambert’s W', () => {
    for (const R of [10, 1e3, 100e3, 10e6]) for (const v of [0.3, 0.7, 5, 9]) {
      const i = VT / R * lambert(Math.log(IS * R / VT) + (v + IS * R) / VT) - IS;
      near(out(`R1 IN OUT ${R}\nD1 OUT 0 D`, { IN: v }, gnd), v - i * R, 2e-5, R + ' Ω at ' + v + ' V');
    }
  });
  it('a zener behind a resistor: 5 mA at 5.1 V, e times as much every 26 mV further', () => {
    for (const R of [47, 150, 1e3]) for (const v of [6, 7.5, 9]) near(out(`R1 IN OUT ${R}\nD1 0 OUT DZ`, { IN: v }, gnd), v - lambert(Math.log(5e-3 * R / VT) + (v - 5.1) / VT) * VT, 2e-6, R + ' Ω at ' + v + ' V');
  });
  it('an emitter follower: one junction below its base, and the base takes a hundredth of the current', () => {
    const o = { sources: { IN: { dc: 0 }, LOAD: { i: 'OUT', dc: 0 } }, loads: [{ type: 'I', id: 'ILOAD', a: 'OUT', b: '0', src: 'LOAD' }] };
    for (const i of [5e-3, 20e-3, 50e-3]) near(out('Q1 vdd IN OUT NPN', { IN: 4.1, LOAD: i }, o), 4.1 - VT * Math.log(1 + i / (IS * 1.01)), 2e-6, i + ' A');
    const lv = Object.assign({}, LAB, o), c = typed(lv, 'Q1 vdd IN OUT NPN'), q = A.view(lv, c, { inputs: { IN: 4.1, LOAD: 20e-3 }, state: null }).parts.Q1;
    near(q.i / q.ib, 100, 1e-4, 'BF');
  });
  it('an NMOS with a resistor: saturated and in its linear region', () => {
    const R = 47e3, beta = 50e-6, lam = 0.02, half = beta / 2 * 0.8 * 0.8, lines = 'M1 OUT IN 0 0 NMOS W=10u L=10u\nR1 vdd OUT 47k';
    const sat = (5 - R * half) / (1 + R * half * lam), lin = root((v) => beta * v * (4.3 - v / 2) * (1 + lam * v) - (5 - v) / R, 0, 4.3);
    assert.ok(sat > 0.8 && lin < 4.3, 'the two cases are in the regions they claim');
    near(out(lines, { IN: 1.5 }), sat, 1e-6, 'saturated');
    near(out(lines, { IN: 5 }), lin, 1e-6, 'linear');
  });
  it('an inverter tied to itself stands where both channels are saturated and carry the same current', () => {
    for (const [p, n] of [[25, 10], [10, 10], [100, 10]]) {
      const v = root((x) => 25e-6 * n * (x - 0.7) ** 2 * (1 + 0.02 * x) - 10e-6 * p * (4.3 - x) ** 2 * (1 + 0.02 * (5 - x)), 0.8, 4.2);
      near(out(`M1 OUT OUT vdd vdd PMOS W=${p}u L=10u\nM2 OUT OUT 0 0 NMOS W=${n}u L=10u`), v, 1e-6, p + ' : ' + n);
      if (p === 25) near(v, 2.5, 1e-9, '25 : 10 switches at half the supply');
    }
  });
  it('R and C after a step: the curve and the energy it costs (with the 0.1 pF every net has)', () => {
    for (const [r, c] of [[47e3, 330e-12], [10e3, 1.5e-9], [1e3, 100e-12]]) {
      const lv = lvOf('spi-1'), res = ran('spi-1', `R1 IN OUT ${r}\nC1 OUT 0 ${c}`), C = c + 0.1e-12, tau = r * C, tr = lv.sources.IN.pulse[3], q = Math.exp(-tr / tau);
      const v = (t) => (t <= 0 ? 0 : 5 * (1 - tau / tr * (1 / q - 1) * Math.exp(-t / tau)));       // the step rises within tr
      for (const x of res.rows) near(x.actual.OUT, v(x.t), 5e-3, r + ' Ω, ' + c + ' F at ' + x.t);
      const energy = 25 * C / tr / tr * (tr * tr / 2 - tau * tau + tau * (tr + tau) * q) + 5 * C * (v(40e-6) - v(tr));
      near(res.metrics.power * 40e-6 / energy, 1, 2e-3, 'energy');
    }
  });
  it('R and C on a sine from rest: the wave that stays and the one that dies out', () => {
    const lv = Object.assign(anyPart(lvOf('spi-2')), { loads: [] }), om = 2 * Math.PI * 1e5;
    for (const [r, c] of [[1e3, 1.5e-9], [10e3, 1e-9]]) {
      const tau = r * (c + 0.1e-12), d = 1 + om * om * tau * tau;
      for (const x of A.run(lv, typed(lv, `R1 AC OUT ${r}\nC1 OUT 0 ${c}`)).rows) near(x.actual.OUT, 9 / d * (Math.sin(om * x.t) - om * tau * Math.cos(om * x.t) + om * tau * Math.exp(-x.t / tau)), 2e-2, r + ' Ω at ' + x.t);
    }
  });
  it('the period of a ring and of the clock is the one that much finer steps give', () => {
    for (const [id, o, stop] of [['spi-3', 'OUT', 2e-6], ['spi-5', 'CLK', 45e-6]]) {
      const lv = lvOf(id), net = K.compile(lv, lv.solution), n = net.net('OUT:' + o, 'P');
      const fine = E.tran(net, () => ({}), stop, { hmax: lv.analysis.hmax / 4, tol: 1e-4, maxSteps: 1e6, maxIters: 1e7, maxWork: Infinity });
      near(A.run(lv, lv.solution).measures[o].period / K.measure(fine, n, stop).period, 1, 3e-3, id);
    }
  });
});

/* ---------------------------------------------------------------------------
 * The solver: currents, ways to a solution, limits
 * ------------------------------------------------------------------------- */
/** What flows from each net into the elements on it, A (Kirchhoff: zero at every net that no source holds), and the largest current. */
function balance(net, v, capI, src) {
  const S = new E.Solver(net); S.v.set(v);
  const sum = new Float64Array(net.nets), cur = S.currents(src, capI);
  net.el.forEach((e, k) => { const i = cur[k]; (e.k === 'Q' ? [e.c, e.b, e.e] : e.k === 'M' ? [e.d, e.g, e.s, e.b] : [e.a, e.b]).forEach((n, j) => { sum[n] += e.k === 'Q' || e.k === 'M' ? i[j] : j ? -i[0] : i[0]; }); });
  return { sum, most: Math.max(0, ...cur.map((i) => Math.max(...i.map(Math.abs)))), power: S.power(src, capI) };
}
/** Every point the solver reached for a circuit: [{ v, capI, src }], for a waveform a few of its steps. */
function pointsOf(lv, c) {
  const r = A.run(lv, c), xs = A.lines(lv);
  if (r.curve) return r.curve.points.map((p, k) => (p.ok ? { v: p.v, capI: null, src: K.sourcesAt(lv, xs[k]) } : null)).filter(Boolean);
  const w = r.wave;
  return w ? [0, 0.05, 0.2, 0.37, 0.6, 0.9].map((f) => Math.floor(f * (w.t.length - 1))).map((k) => ({ v: w.v[k], capI: w.ic[k], src: K.sourcesAt(lv, w.t[k]) })) : [];
}
describe('solver: currents, ways to a solution, limits', () => {
  it('at every point that was solved the currents of a net add up to zero, and the supplies deliver what the parts take', () => {
    let points = 0;
    // beside the circuits of the level files: a transistor whose body carries the current (the load pulls its source below GND)
    const body = { name: 'body', circuit: typed(lvOf('can-5'), 'M1 BAT 0 OUT 0 NMOS W=25u') };
    for (const lv of LEVELS) for (const { name, circuit: c } of circuitsOf(lv).concat(lv.id === 'can-5' ? body : [])) {
      const net = K.compile(lv, c);
      if (net.problems.length) continue;
      for (const p of pointsOf(lv, c)) {
        const b = balance(net, p.v, p.capI, p.src), what = lv.id + ' “' + name + '”';
        for (const n of net.freeNets) near(b.sum[n], 0, 1e-10 + 1e-4 * b.most, what + ' at ' + net.an.nets[n].name);
        // Tellegen: volts times amperes of the supplies = the same over all parts and loads
        near(net.fixed.reduce((a, f) => a + p.v[f.net] * b.sum[f.net], 0), b.power, 1e-9 + 1e-4 * 9 * b.most, what + ': power');
        points++;
      }
    }
    assert.ok(points > 900, points + ' points');
  });
  it('a bad start does not matter: from wild voltages the solution that a start at zero finds', () => {
    for (const lv of CANCER) {
      const net = K.compile(lv, lv.solution), xs = A.lines(lv);
      for (const x of [xs[0], xs[xs.length >> 1], xs[xs.length - 1]]) {
        const src = K.sourcesAt(lv, x), good = E.op(net, src);
        for (let k = 0; k < 10; k++) {
          const S = new E.Solver(net);
          for (const n of net.freeNets) S.v[n] = 60 * rnd() - 30;
          for (let j = 0; j < S.st.length; j++) S.st[j] = 10 * rnd() - 5;
          assert.ok(S.dc(src), lv.id + ' at ' + x);
          for (const n of net.freeNets) near(S.v[n], good.v[n], 1e-4, lv.id + ' at ' + x + ', ' + net.an.nets[n].name);
        }
      }
    }
  });
  it('where Newton’s method alone does not settle, a leak (gmin) or the supplies (source) are turned step by step', () => {
    for (const [id, x, how, lines] of [
      ['can-3', 9, 'gmin', 'D1 N1 OUT DZ\nQ1 N1 GRID BAT NPN'],
      ['can-5', 27.5e-3, 'source', 'D1 N1 OUT D\nQ1 N2 N1 OUT NPN'],
    ]) {
      const lv = lvOf(id), net = K.compile(lv, typed(lv, lines)), src = K.sourcesAt(lv, x), r = E.op(net, src), b = balance(net, r.v, null, src);
      assert.equal(r.how, how, lines);
      for (const n of net.freeNets) near(b.sum[n], 0, 1e-10 + 1e-4 * b.most, lines);
    }
  });
  it('the equations have no jump where one case ends and the next begins', () => {
    const o = [0, 0, 0], at = (vgs, vds) => E.level1(vgs, vds, 50e-6, 0.7, 0.02, o) || o.slice();
    const a = at(2.7, 2 - 1e-9), b = at(2.7, 2 + 1e-9);
    a.forEach((x, k) => near(x, b[k], 1e-12, 'linear to saturated, ' + ['id', 'gm', 'gds'][k]));
    assert.deepEqual(at(0.7, 3), [0, 0, 0], 'off up to the threshold');
    // the exponential goes on as a straight line: a short stays a number
    for (const m of [K.MODELS.D.p, K.MODELS.DZ.p]) for (const v of [-1000, -20, -5.1, 0, 0.7, 2, 3, 1000]) {
      const c = [0, 0], d = [0, 0]; E.junction(v, m, c); E.junction(v + 1e-7, m, d);
      assert.ok(Number.isFinite(c[0]) && c[1] > 0, 'finite, and rising, at ' + v);
      near((d[0] - c[0]) / 1e-7, c[1], 1e-3 * c[1] + 1e-6, 'slope at ' + v + ' V');
    }
  });
  it('limits are counted, not timed: a ring far too fast for its level ends at the same step every time', () => {
    const ring = (o, n) => Array.from({ length: n }, (_, k) => `X${k + 1} ${k ? 'N' + k : o} ${k === n - 1 ? o : 'N' + (k + 1)} INV`).join('\n');
    for (const [id, o] of [['spi-4', 'RST'], ['spi-3', 'OUT'], ['spi-5', 'CLK']]) for (const n of [3, 9, 21]) {
      const r = ran(id, ring(o, n)), w = r.wave, el = K.compile(lvOf(id), typed(lvOf(id), ring(o, n))).el.length;
      assert.ok(!r.passed && /周期应在|翻转得太快|没有翻满两个来回/.test(r.message), id + ', ring of ' + n + ': ' + r.message);
      assert.ok(w.steps <= 1101 && w.iters <= 6000 + 160 && w.iters * el <= 250000 + 160 * el, id + ', ring of ' + n + ': ' + w.steps + ' steps, ' + w.iters + ' iterations');
      const again = ran(id, ring(o, n)).wave;
      assert.deepEqual([again.steps, again.iters, again.t.length], [w.steps, w.iters, w.t.length]);
    }
    // the ninth rise of an output through half the supply ends the run: its period is known by then
    const r = ran('spi-5', ring('CLK', 3));
    assert.deepEqual([r.wave.why, r.measures.CLK.edges, r.metrics.power], ['watch', 9, null]);
  });
  it('time starts with the power off: every capacitor empty at 0, and every printed line is hit exactly', () => {
    for (const lv of WAVES) {
      const w = A.run(lv, lv.solution).wave, net = K.compile(lv, lv.solution);
      assert.equal(w.t[0], 0);
      // (the first picture is one step old, a millionth of the run: 0.4 ns at most)
      for (const e of net.el) if (e.k === 'C' && !e.stray) near(w.v[0][e.a] - w.v[0][e.b], 0, 0.1, lv.id + ' ' + e.id);
      for (const t of A.lines(lv)) assert.ok(w.t.includes(t), lv.id + ' at ' + t);
      assert.ok(w.t.every((t, k) => !k || t > w.t[k - 1]) && w.steps < 500, lv.id + ': ' + w.steps + ' steps');
    }
    // and after a corner of a source the steps start small again: a jump in between is not smeared over a long one
    const lv = lvOf('spi-1'), late = Object.assign(anyPart(lv), { sources: { IN: { pulse: [0, 5, 13e-6, 10e-9] } } }), w = A.run(late, typed(lv, 'R1 IN OUT 10k\nC1 OUT 0 1n')).wave;
    for (const corner of [13e-6, 13e-6 + 10e-9]) { const k = w.t.indexOf(corner); assert.ok(k > 0 && w.t[k + 1] - corner <= 1.001 * 40e-6 * 1e-6, 'after ' + corner); }
    const net = K.compile(late, typed(lv, 'R1 IN OUT 10k\nC1 OUT 0 1n')), tau = 10e3 * 1.0001e-9;
    near(E.at(w, net.net('OUT:OUT', 'P'), 24e-6), 5 * (1 - tau / 10e-9 * (Math.exp(10e-9 / tau) - 1) * Math.exp(-11e-6 / tau)), 5e-3, 'the late step');
  });
});

/* ---------------------------------------------------------------------------
 * A real SPICE on the same decks
 * ------------------------------------------------------------------------- */
describe('a real SPICE (ngspice) computes the same from the decks of the game', () => {
  // recorded by tests/fixtures/ngspice-v16.js; the tolerances of the design (§8.2): 20 mV on a curve, 50 mV and 1 % in time
  const REC = require('./fixtures/ngspice-v16.json'), { CASES, cards } = require('./fixtures/ngspice-v16.js');
  const cases = CASES.map(([id, name, body], k) => ({ lv: lvOf(id), what: id + ' “' + name + '”', circuit: body == null ? lvOf(id).solution : typed(lvOf(id), body), rec: REC.decks[k], name }));
  it('the record is of today’s decks (else: node tests/fixtures/ngspice-v16.js, and look at the diff)', () => {
    assert.equal(REC.decks.length, CASES.length);
    for (const c of cases) assert.deepEqual([c.lv.id, c.name, cards(SPICE, c.lv, c.circuit)], [c.rec.level, c.rec.name, c.rec.deck], c.what);
    assert.deepEqual(DESIGN.filter((l) => !cases.some((c) => c.lv === l && c.name === 'reference')), [], 'every reference is in it');
  });
  it('curves: every line within 20 mV, also where the circuit has two stable states', () => {
    for (const c of cases.filter((x) => isDc(x.lv))) {
      const r = A.run(anyPart(c.lv), c.circuit), xs = A.lines(c.lv);
      assert.deepEqual(r.errors, [], c.what);
      assert.deepEqual(c.rec.rows.map((q) => q[0]), xs.map((x) => Number(x.toPrecision(9))), c.what);
      c.rec.rows.forEach(([x, v], k) => near(r.rows[k].actual.OUT, v, 0.02, c.what + ' at ' + x));
    }
  });
  it('waveforms: every line within 50 mV, every period within 1 %', () => {
    for (const c of cases.filter((x) => !isDc(x.lv))) {
      const r = A.run(anyPart(c.lv), c.circuit), o = c.lv.outputs[0], net = K.compile(c.lv, c.circuit), n = net.net('OUT:' + o, 'P');
      if (c.rec.period) near(r.measures[o].period / c.rec.period, 1, 0.01, c.what);
      else for (const [t, v] of c.rec.rows) near(E.at(r.wave, n, t), v, 0.05, c.what + ' at ' + t);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Numbers as people and as SPICE cards write them
 * ------------------------------------------------------------------------- */
describe('numbers', () => {
  it('show(): three digits, a prefix, a space, a real minus sign', () => {
    for (const [v, unit, text] of [[4700, 'Ω', '4.7 kΩ'], [1e6, 'Ω', '1 MΩ'], [0.0123, 'A', '12.3 mA'], [68e-9, 'F', '68 nF'], [25e-6, 'm', '25 µm'], [-8.243, 'V', '−8.24 V'], [0, 'V', '0 V'], [999.7, 'Ω', '1 kΩ'], [0.9996, 'V', '1 V'], [1e-15, 'A', '0 A']]) assert.equal(A.show(v, unit), text);
    assert.equal(A.show(1.23456, 'V', 5), '1.2346 V');
  });
  it('card() and read(): the way a SPICE card says it, there and back', () => {
    for (const [v, text] of [[4700, '4.7k'], [1.5e-9, '1.5n'], [1e6, '1meg'], [25e-6, '25u'], [100e-15, '100f'], [0, '0'], [-9, '-9'], [2.5e-3, '2.5m'], [330, '330']]) { assert.equal(A.card(v), text); near(A.read(text), v, 1e-9 * Math.abs(v), text); }
    // any case, µ, a unit behind it, an exponent; M is milli, a million is MEG
    for (const [text, v] of [['4.7K', 4700], ['1MEG', 1e6], ['1M', 1e-3], ['10nF', 10e-9], ['4.7kohm', 4700], ['47Ω', 47], ['25µ', 25e-6], ['25μm', 25e-6], ['1e3', 1000], ['2.2E-6', 2.2e-6], ['.5', 0.5], ['5.', 5], ['1T', 1e12], ['100kHz', 1e5]]) near(A.read(text), v, 1e-9 * v, text);
    for (const text of ['', 'abc', '4k7', '10 k', '1.2.3', 'k', '--5', '5kk', 'NaN', 'Infinity']) assert.ok(Number.isNaN(A.read(text)), text + ' is no number');
    for (const lv of LEVELS) for (const t of Object.keys(lv.values || {})) for (const v of lv.values[t]) near(A.read(A.card(v)), v, 1e-9 * v, lv.id + ' ' + t);
  });
  it('a band and a value outside it, in as few digits as show that it is outside', () => {
    const band = (key, lo, hi, unit) => T('run.analog.' + key, { lo, hi, unit: unit || 'V' });
    for (const [b, v, top, words, got] of [
      [[2.85, 3.15], 4.5, 9, band('in', '2.85', '3.15'), '4.5'],
      [[2.6, 3.4], 2.5996, 9, band('in', '2.6', '3.4'), '2.5996'],           // 2.60 would read as inside
      [[2.6, 3.4], 3.4000004, 9, band('in', '2.6', '3.4'), '3.4'],           // five digits are the most
      [[4, 5.05], 2.1, 5, band('over', '4', '5.05'), '2.1'],                 // the band ends beyond the supply: only its lower edge counts
      [[-0.05, 1], 4.98, 5, band('under', '−0.05', '1'), '4.98'],            // and only its upper one when it begins below 0
      [[-0.05, 1], -0.3, 5, band('in', '−0.05', '1'), '−0.3'],               // unless the value is below
      [[4, 5.05], 5.3, 5, band('in', '4', '5.05'), '5.3'],
      [[0.45, 0.55], 0.2926, Infinity, band('in', '0.45', '0.55', 'µs'), '0.29'],
    ]) assert.deepEqual(K.sayBand(b, v, /µs/.test(words) ? 'µs' : 'V', top), [words, got]);
  });
  it('one unit for a whole axis', () => {
    assert.deepEqual([K.axisUnit(1.2e-3, 'A').unit, K.axisUnit(9, 'V').unit, K.axisUnit(40e-6, 's').unit, K.axisUnit(0, 'V').unit], ['mA', 'V', 'µs', 'V']);
    assert.deepEqual(DESIGN.map((l) => K.xAxis(l).unit), ['V', 'mA', 'V', 'V', 'mA', 'V', 'µs', 'µs', 'µs', 'µs', 'µs']);
    const ma = K.axisUnit(1.2e-3, 'A');
    assert.deepEqual([0, 0.1e-3, 0.3e-3, 1.2e-3].map((x) => K.inUnit(x, ma)), ['0 mA', '0.1 mA', '0.3 mA', '1.2 mA']);
  });
});

/* ---------------------------------------------------------------------------
 * run(): rows, message, power, stars
 * ------------------------------------------------------------------------- */
describe('run()', () => {
  it('answers in the shape of runLevel, for a pass, a miss and a board that cannot be computed', () => {
    const kind = (x) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x), mos4 = SPICE.LEVELS.find((l) => l.id === 'mos-4'), like = SPICE.runLevel(mos4, mos4.solution);
    for (const lv of LEVELS) for (const c of [SPICE.emptyCircuit(), lv.solution, lv.wrong[0].circuit]) {
      const r = A.run(lv, c), what = lv.id + ': ' + r.message;
      for (const k of Object.keys(like)) assert.equal(kind(r[k]), kind(like[k]), what + ': ' + k);
      assert.deepEqual(r.par, lv.par);
      assert.notEqual(r.par, lv.par, 'a copy');
      if (r.errors.length) assert.deepEqual([r.rows, r.firstFail, r.passed, r.stars, r.message, r.named], [[], -1, false, 0, r.errors[0], -1], what);
      else {
        assert.deepEqual([r.rows.length, r.firstFail, r.passed], [lv.tests.length, r.rows.findIndex((x) => !x.passed), r.rows.every((x) => x.passed)], what);
        r.rows.forEach((x, k) => { assert.equal(x.expected, lv.tests[k].expected); assert.equal(x.passed, x.message === '', what); });
        assert.equal(r.message, r.passed ? '' : r.rows[r.named].message);
      }
    }
  });
  it('runLevel and simulate hand an analog level over; parts that are not allowed come before everything else', () => {
    const lv = lvOf('can-1');
    assert.equal(face(SPICE.runLevel(lv, lv.solution)), face(A.run(lv, lv.solution)));
    assert.deepEqual(SPICE.simulate(lv, lv.solution, { BAT: 6 }).volts, A.picture(lv, lv.solution, { BAT: 6 }).volts);
    const r = SPICE.runLevel(lv, typed(lv, 'D1 BAT OUT D\nR1 OUT 0 1k'));
    assert.deepEqual([r.errors, r.rows, r.message], [[T('logic.notAllowed', { type: 'D' })], [], T('logic.notAllowed', { type: 'D' })]);
    const many = { comps: Array.from({ length: 25 }, (_, k) => ({ id: 'R' + (k + 1), type: 'R', x: 0, y: 0, value: 1e3 })), wires: [] };
    assert.deepEqual(SPICE.runLevel(lv, many).errors, [T('run.err.tooMany', { max: 24, n: 25 })]);
  });
  it('a curve is one sweep, and each of its lines solved alone gives the same', () => {
    for (const lv of CANCER) for (const { name, circuit: c } of circuitsOf(lv)) {
      const r = A.run(lv, c);
      if (r.errors.length) continue;
      A.lines(lv).forEach((x, k) => {
        const alone = A.view(lv, c, A.at(lv, null, x)).volts['OUT:OUT.P'];
        if (r.rows[k].actual.OUT == null) assert.equal(alone, null); else near(alone, r.rows[k].actual.OUT, 1e-4, lv.id + ' “' + name + '” at ' + x);
      });
    }
  });
  it('power: the mean over the lines of the curve, and over the time of the waveform', () => {
    for (const [id, watt] of [['can-1', 925e-6], ['can-2', 82e-3], ['can-3', 39.2e-3], ['can-4', 125e-3], ['can-5', 253e-3], ['can-6', 101e-6],
      ['spi-1', 191e-6], ['spi-2', 122e-3], ['spi-4', 610e-6], ['spi-3', 6.09e-3], ['spi-5', 913e-6]]) near(A.run(lvOf(id), lvOf(id).solution).metrics.power / watt, 1, 0.005, id);
    const c1 = A.run(lvOf('can-1'), lvOf('can-1').solution);
    near(c1.metrics.power, c1.curve.points.reduce((a, p) => a + p.power, 0) / 19, 1e-15, 'mean');
    near(c1.curve.points[18].power, 81 / 30e3, 1e-9, '9 V over 30 kΩ');
  });
  it('stars: independent parts and power; a hair above the par still counts as the par', () => {
    const lv = lvOf('can-1'), at = (par) => A.run(Object.assign({}, lv, { par }), lv.solution).stars, p = A.run(lv, lv.solution).metrics.power;
    assert.deepEqual([at({ parts: 2, power: p }), at({ parts: 2, power: p * (1 - 1e-6) }), at({ parts: 1, power: 1 }), at({ parts: 9, power: 0 })], [3, 2, 2, 2]);
  });
  it('rounding never decides: a value on the edge of its band passes, a microvolt further does not', () => {
    const lv = lvOf('can-1'), v = A.run(lv, lv.solution).rows[18].actual.OUT;
    const at = (lo) => A.run(Object.assign({}, lv, { tests: [{ inputs: { BAT: 9 }, expected: { OUT: [lo, 9] } }] }), lv.solution).passed;
    assert.deepEqual([at(v), at(v + 0.5e-6), at(v + 3e-6)], [true, true, false]);
  });
  it('the message names the line farthest outside its band, not the first one that fails', () => {
    const lv = lvOf('can-1'), r = A.run(lv, lv.wrong[2].circuit);          // two equal resistors: half instead of a third
    assert.ok(r.firstFail > 0 && r.firstFail < r.named, 'the first miss is a small one');
    const out = (x) => { const [lo, hi] = x.expected.OUT, v = x.actual.OUT; return Math.max(lo - v, v - hi) / (hi - lo); };
    assert.equal(r.named, r.rows.map(out).reduce((k, x, i, a) => (x > a[k] + 1e-9 ? i : k), 0));
    assert.equal(r.message, T('run.analog.dcRow', { x: 'BAT', at: '9 V', out: 'OUT', band: T('run.analog.in', { lo: '2.85', hi: '3.15', unit: 'V' }), v: '4.5' }));
  });
});

/* ---------------------------------------------------------------------------
 * What a player reads when something is wrong (design §4.6)
 * ------------------------------------------------------------------------- */
describe('messages', () => {
  const floating = (out) => T('run.analog.floating', { out }), burn = (id) => T('sim.analog.burn', { id });
  it('the board itself: shorts, a loose output, more than 10 A', () => {
    for (const [id, lines, want] of [
      ['can-1', '', floating('OUT')],
      ['can-1', 'R1 BAT N1 1k\nR2 N1 0 1k', floating('OUT')],
      ['can-1', 'R1 OUT N1 1k', floating('OUT')],                                       // a resistor from OUT to nowhere
      ['spi-1', '', floating('OUT')],
      ['spi-5', '', floating('CLK')],
      ['can-1', 'V1 BAT 0 DC 0\nR1 BAT OUT 1k', T('sim.analog.shortGnd', { a: 'BAT' })],
      ['can-3', 'V1 GRID BAT DC 0', T('sim.analog.shortTwo', { a: 'GRID', b: 'BAT' })],
      ['can-6', 'V1 IN vdd DC 0', T('sim.analog.shortTwo', { a: 'IN', b: 'VDD' })],
      ['can-6', 'V1 vdd 0 DC 0', T('sim.analog.shortGnd', { a: 'VDD' })],
      ['can-4', 'D1 0 BAT DZ\nR1 BAT OUT 100', burn('D1')],                             // a zener straight across the battery
      ['can-3', 'D1 BAT 0 D\nD2 GRID OUT D', burn('D1')],
      ['can-5', 'Q1 OUT BAT 0 NPN', burn('Q1')],                                        // the battery on a base
      ['spi-2', 'C1 OUT 0 10n\nD1 AC 0 D\nR1 AC OUT 1k', burn('D1')],                    // in time: the part with the largest current is named
    ]) {
      const r = ran(id, lines);
      assert.equal(r.message, want, id + ': ' + lines);
      assert.equal(A.trouble(lvOf(id), r), want, 'and it is trouble of the board, not a missed band');
      assert.ok(!r.passed && r.stars === 0);
    }
  });
  it('a circuit without a solution says so, and its row is the one that was not reached', () => {
    const none = T('sim.analog.noConv'), real = E.sweep, lv = lvOf('can-1');
    assert.equal(ran('can-5', 'Q1 BAT N1 N2 NPN\nQ2 N2 BAT 0 NPN').message, none);     // (one of the few that the solver gives up on)
    try {
      E.sweep = (net, rows) => { const s = real(net, rows); s.points.length = 6; s.points[5] = { ok: false, why: 'noconv' }; s.ok = false; return s; };
      const r = A.run(lv, lv.solution);
      assert.deepEqual([r.message, r.named, r.firstFail, r.rows.length, r.rows[4].passed, r.metrics.power, A.trouble(lv, r)], [none, 5, 5, 19, true, null, none]);
    } finally { E.sweep = real; }
  });
  it('waveforms: a line, a period, a circuit at rest, a slow one, one far too fast', () => {
    const band = (lo, hi, unit) => T('run.analog.in', { lo, hi, unit });
    const period = (out, lo, hi, v) => T('run.analog.measured', { out, name: T('run.analog.period'), band: band(lo, hi, 'µs'), v: v + ' µs' }), still = (out, v) => T('run.analog.still', { out, v });
    const row = (at, out, b, v) => T('run.analog.timeRow', { at: at + ' µs', out, band: b, v }), over = (lo, hi) => T('run.analog.over', { lo, hi, unit: 'V' }), under = (lo, hi) => T('run.analog.under', { lo, hi, unit: 'V' });
    const MESSAGES = {                                                       // docs/DESIGN-v16-analog.md §3, the tables of the mistakes
      'spi-1': [row('2', 'OUT', band('0.55', '0.75', 'V'), '5'), row('40', 'OUT', band('4.5', '4.81', 'V'), '1.17'), row('2', 'OUT', band('0.55', '0.75', 'V'), '4.38'), row('2', 'OUT', band('0.55', '0.75', 'V'), '0.9')],
      'spi-2': [row('5', 'OUT', band('7', '8.5', 'V'), '0'), row('8', 'OUT', band('7', '8.5', 'V'), '−8.24'), row('10', 'OUT', band('7', '8.5', 'V'), '3.99'), row('5', 'OUT', band('7', '8.5', 'V'), '0'), row('40', 'OUT', band('7', '8.5', 'V'), '−1.97')],
      'spi-4': [row('60', 'RST', over('4.5', '5.05'), '2.74'), row('10', 'RST', over('4.5', '5.05'), '0'), row('20', 'RST', over('4.5', '5.05'), '0'), row('250', 'RST', under('−0.05', '0.5'), '4.5'), row('10', 'RST', over('4.5', '5.05'), '0')],
      'spi-3': [still('OUT', '2.5'), still('OUT', '0'), still('OUT', '0'), period('OUT', '0.45', '0.55', '0.29'), period('OUT', '0.45', '0.55', '0.69')],
      'spi-5': [still('CLK', '2.5'), still('CLK', '0'), still('CLK', '2.5'), period('CLK', '11', '13', '8.49'), period('CLK', '11', '13', '16.55')],
    };
    for (const lv of WAVES) assert.deepEqual(lv.wrong.map((w) => A.run(lv, w.circuit).message), MESSAGES[lv.id], lv.id);
    assert.equal(ran('spi-4', 'X1 RST N1 INV\nX2 N1 N2 INV\nX3 N2 RST INV').message, T('sim.analog.tooFast'));
    assert.equal(ran('spi-5', 'C1 N1 CLK 10n\nR1 N1 N2 1meg\nX1 N1 N2 INV\nX2 N2 CLK INV').message, T('run.analog.slow', { out: 'CLK', span: '50 µs' }));
    // the period is right, the highest voltage is not: the measured line is named, not the first one
    const lv = lvOf('spi-3'), high = Object.assign({}, lv, { tests: lv.tests.map((t) => (t.measure === 'high' ? Object.assign({}, t, { expected: [5.1, 5.4] }) : t)) });
    assert.equal(A.run(high, lv.solution).message, T('run.analog.measured', { out: 'OUT', name: T('run.analog.high'), band: over('5.1', '5.4'), v: '4.99 V' }));
  });
  it('a missed band is no trouble of the board, and neither is a circuit that passes', () => {
    for (const lv of LEVELS) for (const { circuit: c } of circuitsOf(lv)) {
      const r = A.run(lv, c), t = A.trouble(lv, r);
      if (r.passed) assert.equal(t, null); else assert.ok(t === null || (t === r.message && !/应/.test(t)), lv.id + ': ' + t);
      if (!r.errors.length && r.rows.every((x) => x.measure || Object.values(x.actual).every((v) => v != null)) && !/悬空/.test(r.message)) assert.equal(t, null, lv.id + ': ' + r.message);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Circuits nobody would draw
 * ------------------------------------------------------------------------- */
describe('random circuits', () => {
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2], decades = (from, to) => [].concat(...Array.from({ length: to - from }, (_, k) => E12.map((x) => x * 10 ** (from + k))));
  const WILD = { R: decades(0, 7), C: decades(-12, -5), NMOS: [1e-6, 10e-6, 100e-6, 1e-3], PMOS: [1e-6, 10e-6, 100e-6, 1e-3] };
  const typesOf = (lv) => ['R', 'D', 'DZ', 'NPN', 'NMOS'].concat(lv.rails === true ? ['PMOS', 'INV'] : [], isDc(lv) ? [] : ['C']);
  it('every one gets numbers or a sentence, and the same ones whatever the order of its parts and wires', () => {
    const none = T('sim.analog.noConv'), gave = { up: 0, of: 0 };
    for (const [levels, own, parts, count] of [[CANCER, true, 8, 700], [CANCER, false, 12, 400], [WAVES, true, 7, 60], [WAVES, false, 10, 25]]) for (let k = 0; k < count; k++) {
      const base = pick(levels), lv = Object.assign({}, base, { palette: null }), c = randomCircuit(lv, own ? base.palette : typesOf(base), parts, own ? base.values || {} : WILD);
      const r = A.run(lv, c), what = lv.id + ': ' + A.deck(lv, c).body.replace(/\n/g, ' | ');
      for (const x of r.rows) for (const v of x.measure ? [x.actual] : Object.values(x.actual)) assert.ok(v == null || Number.isFinite(v), what);
      assert.ok(r.metrics.power == null || Number.isFinite(r.metrics.power), what);
      assert.ok(r.passed ? r.message === '' : /[一-鿿]/.test(r.message) && !/NaN|undefined|Infinity|\{/.test(r.message), what + ' → ' + r.message);
      assert.equal(face(A.run(lv, mixed(c))), face(r), what + ' depends on the order');
      const v = A.view(lv, c, A.at(lv, r, A.opening(lv)));
      assert.ok(v.ok ? Object.values(v.volts).every((x) => x === null || Number.isFinite(x)) && Object.values(v.wires).every(Number.isFinite) : v.message, what);
      gave.of++; if (r.message === none) gave.up++;
    }
    assert.ok(gave.up <= 0.005 * gave.of, gave.up + ' of ' + gave.of + ' have no solution');
  });
  it('the circuits of the level files too', () => {
    for (const lv of LEVELS) for (const { name, circuit: c } of circuitsOf(lv)) { const a = face(A.run(lv, c)); for (let k = 0; k < 2; k++) assert.equal(face(A.run(lv, mixed(c))), a, lv.id + ' “' + name + '”'); }
  });
});

/* ---------------------------------------------------------------------------
 * The picture of the board: nets and sparks
 * ------------------------------------------------------------------------- */
describe('view(): what is wired to what, and where it sparks', () => {
  // the tutorial asks the board whether two pins are joined, by whatever wires (ui.js pinsConnected); SPICE.simulate gives
  // the other modes' boards netOfPin and nets, so the analog board has them too
  it('netOfPin and nets: the pins that wires join are one net, whatever wires join them', () => {
    const lv = lvOf('can-1');
    // R2.1 on the lamp instead of on R1.2: the same net
    const c = circuit([{ id: 'R1', type: 'R', x: 500, y: 190, value: 20e3 }, { id: 'R2', type: 'R', x: 500, y: 410, value: 10e3 }],
      ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'OUT:OUT.P-R2.1', 'R2.2-GND.P']);
    const v = A.view(lv, c, A.at(lv, null, 9));
    assert.equal(v.netOfPin['R1.2'], v.netOfPin['R2.1']);
    assert.notEqual(v.netOfPin['R1.1'], v.netOfPin['R1.2']);
    assert.deepEqual(v.nets[v.netOfPin['R1.2']].pins.slice().sort(), ['OUT:OUT.P', 'R1.2', 'R2.1']);
    assert.deepEqual(v.nets.map((n) => n.name), v.nets.map((n) => A.deck(lv, c).netNames[n.pins[0]]), 'the names the netlist gives');
    assert.ok(v.nets.every((n) => !('value' in n)), 'volts are in `volts`, a net has no 0 or 1');
    assert.deepEqual(A.picture(lv, c, { BAT: 9 }).netOfPin, v.netOfPin);
  });
  it('the same nets when nothing can be computed: a board with a short is still wired', () => {
    const lv = lvOf('can-1'), c = circuit([{ id: 'R1', type: 'R', x: 500, y: 190, value: 20e3 }], ['IN:BAT.P-GND.P', 'IN:BAT.P-R1.1']);
    const v = A.view(lv, c, A.at(lv, null, 9));
    assert.equal(v.ok, false);
    assert.equal(v.netOfPin['R1.1'], v.netOfPin['GND.P']);
    assert.ok(v.nets[v.netOfPin['R1.1']].pins.length === 3);
  });
  it('short: the pins of the net two supplies share, the pins of a part over 10 A, else nothing', () => {
    const at = (id, c, x) => A.view(lvOf(id), c, A.at(lvOf(id), null, x));
    const bat = at('can-1', typed(lvOf('can-1'), 'V1 BAT 0 DC 0\nR1 BAT OUT 1k'), 9);
    assert.deepEqual([bat.ok, bat.short.slice().sort()], [false, ['GND.P', 'IN:BAT.P', 'R1.1']]);
    const two = at('can-3', typed(lvOf('can-3'), 'V1 GRID BAT DC 0'), 0);
    assert.deepEqual(two.short.slice().sort(), ['IN:BAT.P', 'IN:GRID.P']);
    const burn = at('can-4', typed(lvOf('can-4'), 'D1 0 BAT DZ\nR1 BAT OUT 100'), 9);
    assert.deepEqual([burn.ok, burn.burnt, burn.short.slice().sort()], [true, 'D1', ['D1.A', 'D1.K']]);
    assert.deepEqual(at('can-1', lvOf('can-1').solution, 9).short, []);
    assert.deepEqual(at('can-1', SPICE.emptyCircuit(), 9).short, [], 'a loose output is no short');
    assert.deepEqual(A.picture(lvOf('can-4'), typed(lvOf('can-4'), 'D1 0 BAT DZ'), { BAT: 9 }).short.slice().sort(), ['D1.A', 'D1.K']);
  });
});

/* ---------------------------------------------------------------------------
 * The picture of the board: volts, amperes, watts
 * ------------------------------------------------------------------------- */
describe('view(): volts at the pins, amperes in parts and wires', () => {
  /** The current each pin of a part takes from its net, from the numbers of its card. */
  function takes(c, p) {
    if (c.type === 'NPN') return { C: p.i, B: p.ib, E: -p.i - p.ib };
    if (/MOS/.test(c.type)) return { D: p.i, S: -p.i, G: 0 };
    if (c.type === 'INV') return { A: 0, Y: -p.i };
    const [a, b] = LIB[c.type].pins.map((x) => x.name);
    return { [a]: p.i, [b]: -p.i };
  }
  const pictures = (f) => {                                    // every circuit of the level files, at a few places of its sheet
    for (const lv of LEVELS) for (const { name, circuit: c } of circuitsOf(lv)) {
      const r = A.run(lv, c), xs = A.lines(lv);
      for (const x of [xs[0], xs[xs.length >> 1], xs[xs.length - 1]].concat(isDc(lv) ? [] : [xs[3]])) {
        const place = A.at(lv, r, x), v = A.view(lv, c, place);
        if (v.ok) f(lv, c, Object.assign(v, { amps: place.inputs.LOAD }), lv.id + ' “' + name + '” at ' + x, x, r);
      }
    }
  };
  it('the wires bring to every pin what its part takes', () => {
    let pins = 0;
    pictures((lv, c, v, what, x, r) => {
      const arrives = {}, most = Math.max(1e-9, ...Object.values(v.parts).map((p) => Math.abs(p.i)));
      // in time the 0.1 pF of a net takes a share that no wire shows
      const net = K.compile(lv, c), at = A.at(lv, r, x).state, stray = {};
      if (at && at.capI) net.el.forEach((e, k) => { if (e.stray) stray[e.a] = Math.abs(at.capI[k]); });
      for (const w of c.wires) { arrives[pinOf(w.a)] = (arrives[pinOf(w.a)] || 0) - v.wires[w.id]; arrives[pinOf(w.b)] = (arrives[pinOf(w.b)] || 0) + v.wires[w.id]; }
      for (const p of c.comps) {
        if (p.type === 'INV' && !isDc(lv)) continue;           // in time its own capacitors take a share
        for (const [pin, i] of Object.entries(takes(p, v.parts[p.id]))) { near(arrives[p.id + '.' + pin] || 0, i, 1e-9 + 1e-4 * most + (stray[net.net(p.id, pin)] || 0), what + ', ' + p.id + '.' + pin); pins++; }
      }
    });
    assert.ok(pins > 1000, pins + ' pins');
  });
  it('the board shows the volts of the sheet, to the last bit, and never solves a line again', () => {
    pictures((lv, c, v, what, x, r) => {
      const row = r.rows.find((q) => (isDc(lv) ? q.inputs && q.inputs[lv.analysis.sweep] === x : q.t === x));
      if (row) for (const o of lv.outputs) assert.equal(v.volts['OUT:' + o + '.P'], row.actual[o], what);
    });
    // a latch: at 2.5 V the sweep has left it at 0; solved from scratch it stands in its middle
    const lv = anyPart(lvOf('can-6')), c = typed(lv, require('./fixtures/ngspice-v16.js').CASES.find((x) => /latch/.test(x[1]))[2]), r = A.run(lv, c), at = A.at(lv, r, 2.5);
    assert.ok(r.rows[10].actual.OUT < 0.1 && A.view(lv, c, { inputs: { IN: 2.5 }, state: null }).volts['OUT:OUT.P'] > 1);
    assert.equal(A.view(lv, c, at).volts['OUT:OUT.P'], r.rows[10].actual.OUT);
  });
  it('the power of the board is that of its parts and loads', () => {
    let boards = 0;
    pictures((lv, c, v, what) => {
      const u = v.volts['OUT:OUT.P'] || 0, amps = lv.sources && lv.sources.LOAD ? v.amps : 0;
      if (v.burnt || !isDc(lv) || u < 0) return;                  // (below 0 V the diode of the level's current source carries something too)
      const parts = c.comps.reduce((a, p) => a + v.parts[p.id].p + (p.type === 'NPN' ? v.parts[p.id].ib * (v.volts[p.id + '.B'] - v.volts[p.id + '.E']) : 0), 0);
      const loads = (lv.loads || []).reduce((a, l) => a + (l.type === 'R' ? u * u / l.value : l.type === 'I' ? u * amps : 0), 0);
      near(parts + loads, v.power, 1e-9 + 1e-6 * v.power, what);
      boards++;
    });
    assert.ok(boards > 80, boards + ' boards');
  });
  it('a loose net has no volts, a wire that closes a loop carries nothing, one that ends nowhere neither', () => {
    const lv = lvOf('can-1'), c = circuit([{ id: 'R1', type: 'R', x: 500, y: 190, value: 20e3 }, { id: 'R2', type: 'R', x: 500, y: 410, value: 10e3 }, { id: 'R3', type: 'R', x: 800, y: 410, value: 1e3 }],
      ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'OUT:OUT.P-R2.1', 'R1.2-R2.1', 'R2.2-GND.P', 'R3.1-R2.1']);
    const v = A.view(lv, c, A.at(lv, null, 9)), i = c.wires.map((w) => Math.abs(v.wires[w.id]));
    near(i[0], 0.3e-3, 1e-9, 'battery'); near(i[4], 0.3e-3, 1e-9, 'to GND');
    near(i[1] + i[3], 0.3e-3, 1e-9, 'two ways from R1 to R2'); assert.equal(Math.min(i[1] + i[2], i[3] + i[2], i[1], i[3]), 0);
    near(i[5], 0, 1e-11, 'the wire to a resistor with a loose end');
    near(v.volts['R3.2'], v.volts['R3.1'], 1e-6, 'no current, no drop');
    const loose = A.view(lv, typed(lv, 'R1 BAT N1 1k\nR2 OUT N2 1k'), A.at(lv, null, 9)).volts;
    assert.deepEqual([loose['OUT:OUT.P'], loose['R2.1'], loose['R2.2'], loose['GND.P'], loose['R1.1']], [null, null, null, 0, 9]);
    near(loose['R1.2'], 9, 1e-6, 'behind R1');
  });
  it('a part over 10 A: named, on the board and on the sheet; no power then', () => {
    const lv = lvOf('can-4'), c = typed(lv, 'D1 0 BAT DZ\nR1 BAT OUT 100'), v = A.view(lv, c, A.at(lv, A.run(lv, c), 9));
    assert.deepEqual([v.ok, v.burnt, v.message, v.power], [true, 'D1', T('sim.analog.burn', { id: 'D1' }), null]);
    assert.ok(Math.abs(v.parts.D1.i) > K.BURN);
  });
  it('picture() is what simulate() gives: volts at rest; a supply left out has its own value', () => {
    const lv = lvOf('can-3'), p = A.picture(lv, lv.solution, { GRID: 0 });
    assert.deepEqual([p.analog, p.ok, p.warnings, p.volts['IN:BAT.P'], p.volts['IN:GRID.P']], [true, true, [], 6, 0]);
    assert.equal(p.outputs.OUT, p.volts['OUT:OUT.P']);
    near(p.outputs.OUT, 5.3, 0.05, 'one diode below the battery');
    near(A.picture(lv, lv.solution).outputs.OUT, 8.29, 0.02, 'GRID at its own 9 V');
    const none = A.picture(lvOf('can-3'), typed(lvOf('can-3'), 'V1 GRID BAT DC 0'), {});
    assert.deepEqual([none.ok, none.outputs.OUT, none.message], [false, null, T('sim.analog.shortTwo', { a: 'GRID', b: 'BAT' })]);
  });
});

/* ---------------------------------------------------------------------------
 * The numbers of a part card
 * ------------------------------------------------------------------------- */
describe('numbers() and range(): what a part card says', () => {
  it('its own number first, then what flows now, without a sign that depends on which end is pin 1', () => {
    const live = (key, p) => T('logic.card.' + key, p);
    const card = (c, now) => A.numbers(Object.assign({ id: 'X' }, c), now)[1];
    for (const [c, now, second] of [
      [{ type: 'R', value: 20e3 }, { v: 6, i: 0.3e-3, p: 1.8e-3 }, live('live', { v: '6 V', i: '300 µA', p: '1.8 mW' })],
      [{ type: 'D' }, { v: 0.698, i: 5.3e-3, p: 3.7e-3 }, live('live', { v: '698 mV', i: '5.3 mA', p: '3.7 mW' })],
      [{ type: 'D' }, { v: -8.3, i: -1.8e-12, p: 1.5e-11 }, live('liveBack', { v: '8.3 V', i: '0 A', p: '0 W' })],
      [{ type: 'DZ' }, { v: -5.14, i: -20.6e-3, p: 106e-3 }, live('liveBack', { v: '5.14 V', i: '20.6 mA', p: '106 mW' })],
      [{ type: 'D' }, { v: 0.93, i: 45, p: 42 }, live('liveBurn', { v: '930 mV' })],
      [{ type: 'NPN' }, { v: 4.72, i: 49.5e-3, ib: 0.495e-3, p: 234e-3 }, live('liveFrom', { from: 'C', to: 'E', v: '4.72 V', i: '49.5 mA', p: '234 mW' })],
      [{ type: 'NPN' }, { v: -4.6, i: -0.5e-3, ib: 0.5e-3, p: 2.3e-3 }, live('liveFrom', { from: 'E', to: 'C', v: '4.6 V', i: '500 µA', p: '2.3 mW' })],
      [{ type: 'NMOS', value: 10e-6 }, { v: 4.23, i: 65.1e-6, p: 276e-6 }, live('liveFrom', { from: 'D', to: 'S', v: '4.23 V', i: '65.1 µA', p: '276 µW' })],
      [{ type: 'PMOS', value: 25e-6 }, { v: -0.771, i: -65.1e-6, p: 50.2e-6 }, live('liveFrom', { from: 'S', to: 'D', v: '771 mV', i: '65.1 µA', p: '50.2 µW' })],
      [{ type: 'C', value: 330e-12 }, { v: 1.42, i: -76.1e-6, p: -108e-6 }, live('liveC', { v: '1.42 V', i: '76.1 µA' })],
      [{ type: 'INV' }, { a: 4.16, v: 0.128, i: 1e-6, p: 21.3e-6 }, live('liveINV', { a: '4.16 V', y: '128 mV', p: '21.3 µW' })],
      [{ type: 'INV' }, { a: 0.0001, v: -0.0002, i: 0, p: 0 }, live('liveINV', { a: '0 V', y: '0 V', p: '0 W' })],
    ]) assert.equal(card(c, now), second);
    for (const [type, v] of [['R', 6], ['C', 3], ['R', 1e-3]]) assert.equal(card({ type, value: 1 }, { v, i: v / 1e3, p: v * v / 1e3 }), card({ type, value: 1 }, { v: -v, i: -v / 1e3, p: v * v / 1e3 }), type + ' turned round');
    assert.deepEqual([['R', 4700], ['C', 68e-9], ['D'], ['DZ'], ['NPN'], ['NMOS', 10e-6], ['PMOS', 25e-6], ['INV']].map(([type, value]) => A.numbers({ id: 'X', type, value })),
      [[live('R', { v: '4.7 kΩ' })], [live('C', { v: '68 nF' })], [live('D')], [live('DZ')], [live('NPN', { n: 100 })], [live('NMOS', { v: '10 µm' })], [live('PMOS', { v: '25 µm' })], [live('INV')]]);
  });
  it('for every part of every circuit of the level files: whole sentences', () => {
    for (const lv of LEVELS) for (const { circuit: c } of circuitsOf(lv)) {
      const v = A.view(lv, c, A.at(lv, A.run(lv, c), A.opening(lv)));
      if (v.ok) for (const p of c.comps) { const [own, now] = A.numbers(p, v.parts[p.id]); assert.ok(own && now && !/undefined|NaN|\{/.test(own + now) && (p.type === 'INV' || !now.includes('−')), lv.id + ' ' + p.id + ': ' + own + ' ' + now); }
    }
  });
  it('range(): the ends of the value list and its length, or the part’s own number', () => {
    assert.equal(A.range(lvOf('can-1'), 'R'), T('logic.card.steps', { from: '1 kΩ', to: '100 kΩ', n: 7 }));
    assert.equal(A.range(lvOf('can-6'), 'PMOS'), T('logic.card.steps', { from: '10 µm', to: '100 µm', n: 6 }));
    assert.equal(A.range(lvOf('can-5'), 'NPN'), T('logic.card.NPN', { n: 100 }));
  });
});

/* ---------------------------------------------------------------------------
 * The deck
 * ------------------------------------------------------------------------- */
describe('deck()', () => {
  it('a file that SPICE takes: the first line is the title, a comment; then sources, models, the level’s own parts, the board, the analysis', () => {
    const d = A.deck(lvOf('can-5'), lvOf('can-5').solution);
    assert.equal(d.header, ['* ' + T('netlist.title', { tier: 'CANCER', num: '05', title: '小电流管大电流' }), 'VBAT BAT 0 DC 9', 'ILOAD OUT 0 DC 0', '.MODEL D D(IS=1e-14)', '.MODEL DZ D(IS=1e-14 BV=5.1 IBV=5m)', '.MODEL NPN NPN(IS=1e-14 BF=100 BR=1)', 'DLOAD 0 OUT D ; ' + T('netlist.locked')].join('\n'));
    assert.equal(d.body, 'D1 0 N1 DZ\nQ1 BAT N1 OUT NPN\nR1 BAT N1 4.7k');
    assert.equal(d.footer, '.DC ILOAD 5m 50m 2.5m\n.PLOT DC V(OUT)\n.END');
    assert.deepEqual(d.netNames, { 'D1.A': '0', 'D1.K': 'N1', 'GND.P': '0', 'IN:BAT.P': 'BAT', 'OUT:OUT.P': 'OUT', 'Q1.C': 'BAT', 'Q1.B': 'N1', 'Q1.E': 'OUT', 'R1.1': 'BAT', 'R1.2': 'N1' });
  });
  it('in time: the inverter as a sub-circuit, the period as a .MEAS card, the 0.1 pF of every net as an option', () => {
    const d = A.deck(lvOf('spi-5'), lvOf('spi-5').solution), h = d.header.split('\n');
    assert.deepEqual(h.slice(1), ['VDD vdd 0 DC 5', '.GLOBAL vdd', '.MODEL NMOS NMOS(VTO=0.7 KP=50u LAMBDA=0.02)', '.MODEL PMOS PMOS(VTO=-0.7 KP=20u LAMBDA=0.02)', '.SUBCKT INV A Y', 'MP Y A vdd vdd PMOS W=100u L=10u', 'MN Y A 0 0 NMOS W=40u L=10u', 'CA A 0 4p', 'CY Y 0 16p', '.ENDS', 'CPROBE CLK 0 2p ; ' + T('netlist.locked')]);
    assert.equal(d.body, 'C1 N1 CLK 100p\nR1 N1 N2 47k\nX1 N1 N2 INV\nX2 N2 CLK INV');
    assert.equal(d.footer, '.TRAN 1.25u 50u 0 250n UIC\n.PLOT TRAN V(CLK)\n.MEAS TRAN PERIOD TRIG V(CLK) VAL=2.5 RISE=2\n+ TARG V(CLK) VAL=2.5 RISE=3\n.OPTIONS RELTOL=1e-5 CSHUNT=100f\n.END');
    assert.deepEqual(['spi-1', 'spi-2'].map((id) => A.deck(lvOf(id), null).header.split('\n')[1]), ['VIN IN 0 PULSE(0 5 0 10n)', 'VAC AC 0 SIN(0 9 100k)']);
  });
  it('every circuit of the level files: a title, no card longer than the panel is wide, a name for every pin', () => {
    for (const lv of LEVELS) for (const { name, circuit: c } of circuitsOf(lv).concat({ name: 'empty', circuit: SPICE.emptyCircuit() })) {
      const d = A.deck(lv, c), all = [d.header, d.body, d.footer].join('\n').split('\n'), what = lv.id + ' “' + name + '”';
      assert.ok(all[0].startsWith('* ') && all[0].endsWith(' · ' + lv.title), what + ': ' + all[0]);
      assert.ok(all.slice(1).every((s) => [...s].length <= 45 && !/undefined|NaN/.test(s)), what + ': ' + all.find((s, k) => k && [...s].length > 45));
      assert.equal(all[all.length - 1], '.END');
      const pins = c.comps.reduce((a, p) => a + LIB[p.type].pins.length, 0) + lv.inputs.length + lv.outputs.length + (lv.rails === true ? 2 : 1);
      assert.equal(Object.keys(d.netNames).length, pins, what);
      assert.ok(Object.values(d.netNames).every((x) => /^(0|vdd|[A-Z]+\d*)$/.test(x)) && d.netNames['GND.P'] === '0', what);
    }
  });
});

/* ---------------------------------------------------------------------------
 * The netlist typed back (design §6.3)
 * ------------------------------------------------------------------------- */
describe('parse()', () => {
  it('every circuit of the level files reads back: as shown, in lower case, with long blanks and comments', () => {
    for (const lv of LEVELS) for (const { name, circuit: c } of circuitsOf(lv)) {
      const body = A.deck(lv, c).body, want = face(A.run(lv, c));
      // (some mistakes and other builds use values between two steps of the level's list: here the list is the circuit's own values)
      const on = Object.assign({}, lv, { values: {} });
      for (const p of c.comps) if (p.value != null) on.values[p.type] = (on.values[p.type] || []).concat(p.value).sort((a, b) => a - b);
      for (const text of [body, body.toLowerCase(), body.split('\n').map((s) => '  ' + s.replace(/ /g, '   ') + ' ; 注释').join('\r\n') + '\n* 注释\n']) {
        const p = A.parse(on, text, c);
        assert.deepEqual([p.errors, p.warnings], [[], []], lv.id + ' “' + name + '”');
        assert.equal(face(A.run(lv, p.circuit)), want, lv.id + ' “' + name + '”');
      }
      const same = A.parse(on, body, c).circuit;                 // nothing changed: parts stay where they are, wires as they were drawn
      const places = (x) => x.comps.map((k) => [k.id, k.type, k.x, k.y, k.value]).sort(), wires = (x) => x.wires.map((w) => [pinOf(w.a), pinOf(w.b)].sort().join('-')).sort();
      assert.deepEqual([places(same), wires(same)], [places(c), wires(c)], lv.id + ' “' + name + '”');
    }
  });
  const read = (id, text) => A.parse(lvOf(id), text, null);
  it('what is put right, with a note', () => {
    const note = (key, p) => T('net.warn.' + key, p);
    for (const [id, text, value, notes] of [
      ['can-5', 'R1 BAT OUT 5k', 4700, [note('step', { name: 'R1', value: '5 kΩ', used: '4.7 kΩ' })]],
      ['can-5', 'R1 BAT OUT 1meg', 10e3, [note('step', { name: 'R1', value: '1 MΩ', used: '10 kΩ' })]],
      ['can-5', 'R1 BAT OUT', 1000, []],                                                // the value a new part has
      ['can-5', 'Ｒ１　ＢＡＴ　ＯＵＴ　４．７ｋ；电阻', 4700, []],
      ['can-5', '.DC VBAT 0 9 1\nR1 BAT OUT 1k', 1000, [note('directive', { word: '.DC' })]],
      ['can-5', 'R1 vdd OUT 1k', 1000, [note('noRailVdd')]],
      ['can-5', 'R1 BAT OUT 1k\nV1 OUT OUT DC 0', 1000, [note('wireSame', { name: 'V1' })]],
      ['can-6', 'M1 OUT IN 0 vdd NMOS W = 16u L=10u', 16e-6, [note('bulk', { name: 'M1', node: '0' })]],
      ['can-6', 'M1 OUT IN vdd 0 PMOS W=16u', 16e-6, [note('bulk', { name: 'M1', node: 'vdd' })]],
      ['can-6', 'M1 OUT IN 0 NMOS', 25e-6, []],
      ['can-6', 'M1 OUT IN 0 NMOS L=5u', 25e-6, [note('length', { name: 'M1' })]],
      ['can-6', 'M1 OUT IN 0 NMOS AD=1p AS=2p', 25e-6, [note('paramsAnalog', { params: 'AD=1p AS=2p' })]],
      ['can-6', 'M1 OUT IN 0 NMOS W=30u', 25e-6, [note('step', { name: 'M1', value: '30 µm', used: '25 µm' })]],
      ['spi-1', 'C1 OUT 0', 10e-9, []],
      ['spi-1', 'C1 OUT 0 5n', 4.7e-9, [note('step', { name: 'C1', value: '5 nF', used: '4.7 nF' })]],
    ]) {
      const p = read(id, text);
      assert.deepEqual([p.errors, p.warnings.map((w) => w.message)], [[], notes], text);
      near(p.circuit.comps[0].value / value, 1, 1e-9, text);
    }
  });
  it('what is not understood: the line, and what to write instead', () => {
    const letters = (...l) => l.map((x) => T('net.letter', { letter: x, name: T('net.letter.' + x) })).join(T('list.sep')), wire = T('net.usage.wire', { name: 'V1' });
    for (const [id, text, key, p, line] of [
      ['can-5', 'R1 BAT', 'net.err.resNodes', { name: 'R1' }],
      ['can-5', 'R1 BAT OUT N1 1k', 'net.err.resNodes', { name: 'R1' }],
      ['can-5', 'R1 BAT OUT abc', 'net.err.resValue', { name: 'R1', word: 'abc' }],
      ['can-5', 'R1 BAT OUT 0', 'net.err.resPositive', { name: 'R1' }],
      ['can-5', 'R1 BAT OUT -1k', 'net.err.resPositive', { name: 'R1' }],
      ['can-5', 'R1 BAT OUT\n+ 1k', 'net.err.continuation', {}, 2],
      ['can-5', 'L1 BAT OUT 1m', 'net.err.letterAnalog', { name: 'L1', list: letters('R', 'D', 'Q') }],
      ['can-1', '1R BAT OUT 1k', 'net.err.letterAnalog', { name: '1R', list: letters('R') }],
      ['spi-5', 'L1 N1 CLK 1m', 'net.err.letterAnalog', { name: 'L1', list: letters('R', 'C', 'X') }],
      ['can-5', 'R-1 BAT OUT 1k', 'net.err.nameChars', { name: 'R-1' }],
      ['can-5', 'R1 BAT OUT 1k\nr1 OUT 0 1k', 'net.err.nameTwice', { name: 'R1', line: 1 }, 2],
      ['can-5', 'D1 0 OUT', 'net.err.diodeNodes', { name: 'D1' }],
      ['can-5', 'D1 0 OUT ZZ', 'net.err.diodeModel', { name: 'D1', word: 'ZZ' }],
      ['can-5', 'Q1 BAT N1 NPN', 'net.err.bjtNodes', { name: 'Q1' }],
      ['can-5', 'Q1 BAT N1 OUT PNP', 'net.err.bjtModel', { name: 'Q1', word: 'PNP' }],
      ['can-5', 'C1 OUT 0 1n', 'logic.notAllowed', { type: 'C' }],
      ['can-3', 'DZ1 0 OUT DZ', 'logic.notAllowed', { type: 'DZ' }],
      ['can-5', 'M1 OUT N1 0 NMOS', 'logic.notAllowed', { type: 'NMOS' }],
      ['can-5', 'DLOAD 0 OUT D', 'net.err.nameLocked', { name: 'DLOAD' }],
      ['can-5', 'VBAT BAT 0 DC 9', 'net.err.nameInput', { name: 'VBAT', input: 'BAT' }],
      ['can-6', 'VDD vdd 0 DC 5', 'net.err.nameVdd', {}],
      ['can-5', 'V1 BAT OUT DC 5', 'net.err.wireZero', { name: 'V1' }],
      ['can-5', 'V1 BAT OUT DC', 'net.err.wireNoValue', { name: 'V1', usage: wire }],
      ['can-6', 'M1 OUT IN NMOS', 'net.err.fetNodes', { name: 'M1' }],
      ['can-6', 'M1 OUT IN 0 CMOS', 'net.err.fetModel', { name: 'M1', word: 'CMOS' }],
      ['can-6', 'M1 OUT IN 0 NMOS W=x', 'net.err.width', { name: 'M1', word: 'x' }],
      ['spi-1', 'C1 OUT', 'net.err.capNodes', { name: 'C1' }],
      ['spi-1', 'C1 OUT 0 abc', 'net.err.capValue', { name: 'C1', word: 'abc' }],
      ['spi-1', 'C1 OUT 0 0', 'net.err.capPositive', { name: 'C1' }],
      ['spi-4', 'X1', 'net.err.gateType', { name: 'X1' }],
      ['spi-4', 'X1 N1 RST NAND', 'net.err.unknownGateList', { word: 'NAND', list: 'INV' }],
      ['spi-4', 'X1 N1 N2 RST INV', 'net.err.gateNodes', { name: 'X1', type: 'INV', want: 2, pins: 'A Y', got: 3 }],
      ['can-1', Array.from({ length: 25 }, (_, k) => `R${k + 1} BAT OUT 1k`).join('\n'), 'net.err.tooMany', { max: 24, n: 25 }, null],
    ]) {
      const r = read(id, text);
      assert.deepEqual(r.errors.map((e) => e.message), [T(key, p)], id + ': ' + text);
      if (line !== null) assert.equal(r.errors[0].line, line || 1, text);
      assert.ok(!r.circuit, 'no circuit from a text with an error');
    }
  });
});

/* ---------------------------------------------------------------------------
 * Values of the parts, the sheet, the scan bar
 * ------------------------------------------------------------------------- */
describe('values', () => {
  const lv = lvOf('can-2');
  it('initial(): the level’s default, else the first of its list, else the part’s own; none for a part without a value', () => {
    assert.equal(A.initial(lvOf('can-6'), 'PMOS'), 25e-6);
    assert.equal(A.initial(Object.assign({}, lv, { defaults: {} }), 'R'), 100);
    assert.equal(A.initial({ mode: 'analog' }, 'C'), 1e-9);
    assert.deepEqual(['D', 'DZ', 'NPN', 'INV', 'NAND', 'nothing'].map((t) => A.initial(lv, t)), Array(6).fill(undefined));
  });
  it('step(): the neighbour on the list, the same one at its ends', () => {
    const l = A.steps(lv, 'R'), at = (value, dir) => A.step(lv, { type: 'R', value }, dir);
    l.forEach((v, k) => assert.deepEqual([at(v, 1), at(v, -1)], [l[Math.min(k + 1, l.length - 1)], l[Math.max(k - 1, 0)]]));
    assert.equal(at(1.6e3, 1), 2200, 'from a value between two steps: from the nearer one, 1.5 kΩ');
    assert.equal(A.step(lv, { type: 'R' }, 1), 15e3 > l[l.length - 1] ? l[l.length - 1] : 15e3, 'without a value: from the default');
    assert.deepEqual([A.steps(lv, 'D'), A.step(lv, { type: 'D' }, 1)], [null, undefined]);
  });
  it('tidy(): a saved board on today’s lists; the board it was given stays as it is', () => {
    const c = { comps: [{ id: 'R1', type: 'R', x: 1, y: 2, value: 5e3 }, { id: 'R2', type: 'R', x: 3, y: 4 }, { id: 'R3', type: 'R', x: 3, y: 4, value: 1e9 }, { id: 'R4', type: 'R', x: 3, y: 4, value: 'x' }, { id: 'D1', type: 'D', x: 5, y: 6, value: 7 }], wires: [] }, was = JSON.stringify(c);
    assert.deepEqual(A.tidy(lvOf('can-5'), c).comps.map((p) => p.value), [4700, 1000, 10e3, 1000, undefined]);
    assert.ok(!('value' in A.tidy(lvOf('can-5'), c).comps[4]));
    assert.equal(JSON.stringify(c), was);
    for (const l of CANCER) assert.deepEqual(A.tidy(l, l.solution), l.solution, l.id);
  });
});

describe('the sheet and the scan bar', () => {
  it('lines(): the points of the analysis, rising', () => {
    for (const lv of LEVELS) {
      const a = lv.analysis, xs = A.lines(lv), from = isDc(lv) ? a.from : 0, to = isDc(lv) ? a.to : a.stop;
      assert.equal(xs.length, Math.round((to - from) / a.step) + 1, lv.id);
      xs.forEach((x, k) => near(x, from + k * a.step, 1e-9 * to, lv.id + ' line ' + k));
    }
  });
  it('opening(): the line at the supply’s own value, a quarter of the time', () => {
    assert.deepEqual(DESIGN.map((l) => A.opening(l)), [9, 0, 9, 9, 5e-3, 0, 10e-6, 10e-6, 100e-6, 0.5e-6, 12.5e-6]);
    for (const lv of CANCER) assert.ok(A.lines(lv).includes(A.opening(lv)), lv.id);
  });
  it('place(): what the scan bar says; supplies() and loads(): how inputs and loads are drawn, and which one is swept', () => {
    const say = (id, x) => { const p = A.place(lvOf(id), x); return p.name + ' = ' + p.value; };
    assert.deepEqual([say('can-1', 4.5), say('can-2', 0.3e-3), say('can-5', 27.5e-3), say('spi-3', 0.5e-6), say('spi-2', 3e-6)], ['BAT = 4.5 V', '负载电流 = 0.3 mA', '负载电流 = 27.5 mA', 't = 0.5 µs', 't = 3 µs']);
    assert.deepEqual(DESIGN.map((l) => A.supplies(l).map((s) => s.name + ' ' + s.kind + (s.swept ? ' *' : '')).join(', ')), ['BAT battery *', 'BAT battery', 'GRID battery *, BAT battery', 'BAT battery *', 'BAT battery', 'IN battery *', 'IN step', 'AC sine', '', '', '']);
    assert.deepEqual(DESIGN.map((l) => A.loads(l).map((s) => s.id + ' ' + s.name + (s.swept ? ' *' : '')).join(', ')), ['', 'OUT:OUT 灯 *', 'OUT:OUT 收音机', 'OUT:OUT 调谐板', 'OUT:OUT 放大板 *', '', '', 'OUT:OUT 备份板', '', '', '']);
    assert.equal(A.supplies(lvOf('can-3'))[1].id, 'IN:BAT');
  });
  it('at(): the nearest line that was solved, the nearest step that was taken; without a result only its place', () => {
    const lv = lvOf('can-3'), r = A.run(lv, lv.solution), p = A.at(lv, r, 4.4);
    assert.deepEqual([p.x, p.line, p.inputs, p.state.v === r.curve.points[9].v, p.state.capI], [4.5, 9, { GRID: 4.5, BAT: 6 }, true, null]);
    assert.deepEqual(A.at(lv, null, 100), { x: 9, line: 18, inputs: { GRID: 9, BAT: 6 }, state: null });
    const s = lvOf('spi-2'), w = A.run(s, s.solution), q = A.at(s, w, 7.2345e-6), k = w.wave.t.indexOf(q.x);
    assert.ok(k > 0 && w.wave.t.every((t) => Math.abs(t - 7.2345e-6) >= Math.abs(q.x - 7.2345e-6) - 1e-18) && q.state.v === w.wave.v[k] && q.state.capI === w.wave.ic[k]);
    near(q.inputs.AC, 9 * Math.sin(2 * Math.PI * 1e5 * q.x), 1e-9, 'the sine at that moment');
    assert.equal(q.line, 7);
    assert.deepEqual(A.at(s, null, 5e-6), { x: 5e-6, line: 5, inputs: { AC: K.waveAt(s.sources.AC, 5e-6) }, state: null });
  });
  it('waveAt(): a constant, a step with a slope, a sine', () => {
    assert.deepEqual([0, 5].map((t) => K.waveAt({ dc: 6 }, t)), [6, 6]);
    assert.deepEqual([0, 1, 1.5, 2, 9].map((t) => K.waveAt({ pulse: [1, 5, 1, 1] }, t)), [1, 1, 3, 5, 5]);
    [0, 0.25, 0.5, 0.75].forEach((t, k) => near(K.waveAt({ sin: [1, 9, 1] }, t), [1, 10, 1, -8][k], 1e-9, 'sine at ' + t));
  });
  it('curves(): the pencil line runs through the printed points, four steps a line; the faint ones are the supplies', () => {
    for (const lv of CANCER) for (const { name, circuit: c } of circuitsOf(lv)) {
      const r = A.run(lv, c), g = A.curves(lv, c, r), xs = A.lines(lv), what = lv.id + ' “' + name + '”';
      assert.deepEqual(Object.keys(g.also), lv.plot.also || [], what);
      for (const [n, q] of Object.entries(g.also)) q.x.forEach((x, k) => assert.equal(q.y[k], n === lv.analysis.sweep ? x : lv.sources[n].dc));
      if (!r.rows.length || r.rows[0].actual.OUT == null) { if (!/10 A/.test(r.message)) assert.equal(g.pencil, null, what); continue; }
      assert.equal(g.pencil.x.length, 4 * (xs.length - 1) + 1, what);
      xs.forEach((x, k) => { near(g.pencil.x[4 * k], x, 1e-9 * xs[xs.length - 1], what); near(g.pencil.y[4 * k], r.rows[k].actual.OUT, 1e-4, what + ' at ' + x); });
    }
    const s = lvOf('spi-1'), r = A.run(s, s.solution), g = A.curves(s, s.solution, r);
    assert.equal(g.pencil.x, r.wave.t);
    assert.deepEqual([A.curves(s, s.solution, null).pencil, A.curves(s, SPICE.emptyCircuit(), A.run(s, SPICE.emptyCircuit())).pencil], [null, null], 'nothing computed, nothing drawn');
  });
  it('measure(): between the second and the third rise through 2.5 V; nothing when it has stopped', () => {
    const wave = (f, end, n) => ({ t: Array.from({ length: n + 1 }, (_, k) => end * k / n), v: Array.from({ length: n + 1 }, (_, k) => [f(end * k / n)]) }), sine = (t) => 2.5 - 2 * Math.cos(2 * Math.PI * t);
    const m = K.measure(wave(sine, 4, 4000), 0, 4);
    [['period', 1], ['duty', 0.5], ['high', 4.5], ['low', 0.5], ['edges', 4]].forEach(([k, v]) => near(m[k], v, 1e-3, k));
    assert.equal(K.measure(wave(sine, 2.2, 2200), 0, 2.2), null, 'two rises are no period yet');
    assert.equal(K.measure(wave((t) => (t < 3.5 ? sine(t) : 4.5), 8, 8000), 0, 8), null, 'it stopped');
  });
});
