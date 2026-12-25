/* Design v1.6/v1.7 feasibility check: tier 6 (CANCER) and tier 7 (SPICE) in the analog engine of
 * docs/DESIGN-v16-analog.md §4.
 *   node tools/design-v16/check.js             (exit code 1 when a check fails; about 15 s)
 * Engine: closed forms (divider, loaded divider, diode + resistor and zener + resistor against Lambert's W, emitter
 *   follower, level-1 MOS in saturation and in the linear region, the switching point of an inverter, RC with a ramp and
 *   with a sine, the charge a capacitor takes); Kirchhoff's sums at every pin of the live view, in DC and inside a
 *   transient; order independence, bit by bit; circuits that must give a certain message; thousands of random circuits; a real
 *   SPICE (ngspice), when one is installed, on every deck exactly as the netlist panel shows it.
 * Levels: the bands agree with an independent spec; at most 41 rows; the reference passes with three stars inside its
 *   par; every wrong circuit fails with a message that names the point; the extra builds earn the stars the design
 *   promises; the values of the reference leave a margin; palette and unlock chain; layout on the 1000 × 600 board;
 *   the guided tutorials step by step; netlist typed back; texts (CONTRACT §6), the claims of the hints, the step hint 3
 *   leaves; time of a run. The interface (api.js): every call, its answers shaped as the game's own runLevel shapes them.
 *   The print-out: drawn into a recorder, every mark on the right side of the band's edge. */
'use strict';
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'src');
require(path.join(SRC, 'logic.js'));
require(path.join(SRC, 'levels.js'));
const SPICE = globalThis.SPICE;
const A = require('./analog.js')(SPICE), E = A.E;
const { MAIN, series, E6, E12 } = require('./levels-v16.js')(SPICE);
const S = require('./search.js');
const NG = require('./ngspice.js');

let failures = 0, count = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };
const ok = (cond, msg) => { count++; if (!cond) fail(msg); return cond; };
const near = (a, b, tol, msg) => ok(Math.abs(a - b) <= tol, msg + ': ' + a + ' instead of ' + b + ' (allowed ' + tol + ')');
const L = (id) => MAIN.find((l) => l.id === id);
let seed = 20251225;
const rnd = () => { seed = (seed + 0x6D2B79F5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const e1 = (x) => x.toExponential(1);

/* ---------------------------------------------------------------- closed forms */
// a level made up for one circuit; lines: the netlist body
function lab(lines, o) {
  const lv = Object.assign({ id: 'lab', tier: 'can', num: 0, title: 'lab', mode: 'analog', rails: true, inputs: ['IN'], outputs: ['OUT'], palette: null, sources: { IN: { dc: 0 } }, loads: [], analysis: { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 1 }, tests: [], par: { parts: 9, power: 9 } }, o || {});
  const p = A.parseDeck(lv, lines, null);
  if (p.errors.length) throw new Error(JSON.stringify(p.errors));
  return { lv, circ: p.circuit, net: A.compile(lv, p.circuit) };
}
function opOf(lines, src, o) { const x = lab(lines, o), r = E.op(x.net, Object.assign(A.constants(x.lv), src)); return { r, V: (name) => { const n = x.net.info.findIndex((i) => i.name === name); return r.v[n]; } }; }
// w + ln w = l: Lambert's W of e^l without the overflow
const lambertLog = (l) => { let w = l > 1 ? l - Math.log(l) : Math.exp(l); for (let k = 0; k < 60; k++) w -= (w + Math.log(w) - l) / (1 + 1 / w); return w; };
const bisect = (f, a, b) => { const s = f(a) < 0; for (let k = 0; k < 200; k++) { const m = (a + b) / 2; if ((f(m) < 0) === s) a = m; else b = m; } return (a + b) / 2; };

console.log('Engine: closed forms (worst difference)');
{
  const VT = E.VT, IS = 1e-14, gnd = { rails: 'gnd' };
  // 1. dividers, alone and loaded (Thévenin)
  let w = 0;
  for (const [a, b] of [[20e3, 10e3], [100e3, 50e3], [1e3, 100e3]]) for (const v of [0.5, 4.5, 9]) w = Math.max(w, Math.abs(opOf('R1 IN OUT ' + a + '\nR2 OUT 0 ' + b, { IN: v }, gnd).V('OUT') - v * b / (a + b)));
  ok(w < 2e-7, 'divider: ' + w);
  let w2 = 0;
  for (const i of [0, 0.3e-3, 1.2e-3]) {
    const lv = L('can-2'), n = A.compile(lv, lv.solution), r = E.op(n, { BAT: 9, LOAD: i });
    w2 = Math.max(w2, Math.abs(r.v[n.netOfPin['OUT:OUT.P']] - (9 * 330 / 1010 - i * 680 * 330 / 1010)));
  }
  ok(w2 < 1e-6, 'loaded divider: ' + w2);
  // 2. diode + resistor: I = (VT/R)·W((IS·R/VT)·e^((V + IS·R)/VT)) − IS
  let w3 = 0;
  for (const R of [10, 1e3, 100e3, 10e6]) for (const v of [0.3, 0.7, 5, 9]) {
    const i = VT / R * lambertLog(Math.log(IS * R / VT) + (v + IS * R) / VT) - IS;
    w3 = Math.max(w3, Math.abs(opOf('R1 IN OUT ' + R + '\nD1 OUT 0 D', { IN: v }, gnd).V('OUT') - (v - i * R)));
  }
  ok(w3 < 2e-5, 'diode + resistor against Lambert W: ' + w3);
  // 3. the zener as a regulator: IBV·e^((Vz − BV)/VT) = (V − Vz)/R
  let w4 = 0;
  for (const R of [47, 150, 1e3]) for (const v of [6, 7.5, 9]) {
    const f = lambertLog(Math.log(5e-3 * R / VT) + (v - 5.1) / VT) * VT / R;
    w4 = Math.max(w4, Math.abs(opOf('R1 IN OUT ' + R + '\nD1 0 OUT DZ', { IN: v }, gnd).V('OUT') - (v - f * R)));
  }
  ok(w4 < 2e-6, 'zener + resistor: ' + w4);
  // 4. emitter follower, base held at 5.1 V: VBE = VT·ln(1 + I/(IS(1 + 1/BF)))
  let w5 = 0;
  for (const i of [5e-3, 20e-3, 50e-3]) {
    const x = opOf('Q1 vdd IN OUT NPN', { IN: 4.1, LOAD: i }, { sources: { IN: { dc: 0 }, LOAD: { i: 'OUT', dc: 0 } }, loads: [{ type: 'I', id: 'IL', a: 'OUT', b: '0', src: 'LOAD' }] });
    w5 = Math.max(w5, Math.abs(x.V('OUT') - (4.1 - VT * Math.log(1 + i / (IS * 1.01)))));
  }
  ok(w5 < 2e-6, 'emitter follower: ' + w5);
  // 5. a level-1 NMOS with a resistor: saturation (linear equation), linear region (bisection on the cubic)
  const R = 47e3, beta = 50e-6, lam = 0.02, K = beta / 2 * 0.8 * 0.8;
  const sat = opOf('M1 OUT IN 0 0 NMOS W=10u L=10u\nR1 vdd OUT 47k', { IN: 1.5 }).V('OUT'), sat0 = (5 - R * K) / (1 + R * K * lam);
  const lin = opOf('M1 OUT IN 0 0 NMOS W=10u L=10u\nR1 vdd OUT 47k', { IN: 5 }).V('OUT'), lin0 = bisect((v) => beta * v * (4.3 - v / 2) * (1 + lam * v) - (5 - v) / R, 0, 4.3);
  ok(sat0 > 0.8 && lin0 < 4.3, 'the two MOS cases are in the regions they claim');
  near(sat, sat0, 1e-6, 'NMOS, saturation'); near(lin, lin0, 1e-6, 'NMOS, linear region');
  // 6. the switching point of an inverter tied to itself: both saturated, equal currents
  let w6 = 0;
  for (const [p, n] of [[25, 10], [10, 10], [100, 10]]) {
    const vm = opOf('M1 OUT OUT vdd vdd PMOS W=' + p + 'u L=10u\nM2 OUT OUT 0 0 NMOS W=' + n + 'u L=10u', {}).V('OUT');
    const vm0 = bisect((v) => 25e-6 * n * (v - 0.7) ** 2 * (1 + lam * v) - 10e-6 * p * (4.3 - v) ** 2 * (1 + lam * (5 - v)), 0.8, 4.2);
    w6 = Math.max(w6, Math.abs(vm - vm0));
    if (p === 25) near(vm, 2.5, 1e-6, 'a 25 : 10 inverter switches at VDD/2');
  }
  ok(w6 < 1e-6, 'inverter switching points: ' + w6);
  console.log('  DC: divider ' + e1(w) + ' V, loaded divider ' + e1(w2) + ' V, diode + R against Lambert W ' + e1(w3) + ' V, zener + R ' + e1(w4) + ' V, emitter follower ' + e1(w5) + ' V, NMOS ' + e1(Math.max(Math.abs(sat - sat0), Math.abs(lin - lin0))) + ' V, inverter threshold ' + e1(w6) + ' V');

  // 7. RC after a ramp of 10 ns, with the 0.1 pF every net has; and the energy the source gave
  const wave = (id, lines, vals) => { const lv = L(id), p = A.parseDeck(Object.assign({}, lv, { palette: null, values: vals || {} }), lines, null); const r = A.runLevel(lv, p.circuit); return { r, o: lv.outputs[0] }; };
  let w7 = 0, w8 = 0;
  for (const [r, c] of [[47e3, 330e-12], [10e3, 1.5e-9], [1e3, 100e-12]]) {
    const tau = r * (c + 0.1e-12), tr = 10e-9, x = wave('spi-1', 'R1 IN OUT ' + r + '\nC1 OUT 0 ' + c);
    const v = (t) => (t <= 0 ? 0 : 5 * (1 - tau / tr * (Math.exp(tr / tau) - 1) * Math.exp(-t / tau)));
    for (const q of x.r.rows) w7 = Math.max(w7, Math.abs(q.actual.OUT - v(q.t)));
    // energy: 25·C/tr²·(tr²/2 − τ² + τ(tr + τ)e^(−tr/τ)) while the ramp lasts, then 5 V times the charge
    const q = Math.exp(-tr / tau), p = (25 * (c + 0.1e-12) / tr / tr * (tr * tr / 2 - tau * tau + tau * (tr + tau) * q) + 5 * (c + 0.1e-12) * (v(40e-6) - v(tr))) / 40e-6;
    w8 = Math.max(w8, Math.abs(x.r.metrics.power / p - 1));
  }
  ok(w7 < 5e-3, 'RC step response: ' + w7); ok(w8 < 2e-3, 'RC energy: ' + w8);
  // 8. RC driven by the 100 kHz sine from rest (R into C, no load)
  let w9 = 0;
  for (const [r, c] of [[1e3, 1.5e-9], [10e3, 1e-9]]) {
    const lv = Object.assign({}, L('spi-2'), { loads: [], palette: null, values: {} }), p = A.parseDeck(lv, 'R1 AC OUT ' + r + '\nC1 OUT 0 ' + c, null), res = A.runLevel(lv, p.circuit);
    const om = 2 * Math.PI * 1e5, tau = r * (c + 0.1e-12), d = 1 + om * om * tau * tau;
    for (const q of res.rows) w9 = Math.max(w9, Math.abs(q.actual.OUT - 9 / d * (Math.sin(om * q.t) - om * tau * Math.cos(om * q.t) + om * tau * Math.exp(-q.t / tau))));
  }
  ok(w9 < 2e-2, 'RC with a sine: ' + w9);
  // 9. the periods against the same run with steps eight times finer
  let w10 = 0;
  for (const [id, o] of [['spi-3', 'OUT'], ['spi-5', 'CLK']]) {
    const lv = L(id), a = A.runLevel(lv, lv.solution).measures[o].period;
    const b = A.runLevel(Object.assign({}, lv, { analysis: Object.assign({}, lv.analysis, { hmax: lv.analysis.hmax / 8 }) }), lv.solution, { tran: { tol: 1e-5, maxSteps: 1e6, maxIters: 1e7, maxWork: Infinity } }).measures[o].period;
    w10 = Math.max(w10, Math.abs(a / b - 1));
  }
  ok(w10 < 3e-3, 'periods against a much finer run: ' + w10);
  console.log('  time: RC step ' + e1(w7) + ' V, energy of the charge ' + (100 * w8).toFixed(2) + ' %, RC with a sine ' + e1(w9) + ' V, periods of ring and clock against steps 8 × finer ' + (100 * w10).toFixed(2) + ' %');
}

/* ---------------------------------------------------------------- the live view obeys Kirchhoff */
const allOf = (lv) => [{ name: 'reference', circuit: lv.solution }].concat(lv.extras, lv.wrong.map((x) => ({ name: x.why, circuit: x.circuit })));
function kirchhoff(circ, v) {
  // at every pin: what the wires bring in = what the part takes; and a net's stray capacitance is part of its sum
  const at = {}; let most = 0;
  for (const w of circ.wires) { const a = w.a.comp + '.' + w.a.pin, b = w.b.comp + '.' + w.b.pin; at[a] = (at[a] || 0) - v.wires[w.id]; at[b] = (at[b] || 0) + v.wires[w.id]; most = Math.max(most, Math.abs(v.wires[w.id])); }
  const net = {}; for (const k of new Set(Object.keys(at).concat(Object.keys(v.into)))) { const n = v.net.netOfPin[k]; net[n] = (net[n] || 0) + (at[k] || 0) - (v.into[k] || 0); }
  let worst = 0; for (const n of Object.keys(net)) { const free = v.net.free[n] >= 0; worst = Math.max(worst, Math.abs(net[n] - (free ? v.stray[n] || 0 : 0))); }
  return { worst, most };
}
console.log('\nThe live board: Kirchhoff’s sums at every net of every circuit in the level files');
{
  let n = 0, worst = 0, pins = 0;
  for (const lv of MAIN) for (const x of allOf(lv)) {
    const base = A.constants(lv);
    if (lv.analysis.type === 'dc') {
      for (const t of [lv.tests[0], lv.tests[lv.tests.length >> 1], lv.tests[lv.tests.length - 1]]) {
        const v = A.view(lv, x.circuit, t.inputs); if (!v.ok) { ok(/短路|打架/.test(v.message), lv.id + ' ' + x.name + ': no view and no reason'); continue; }
        const k = kirchhoff(x.circuit, v); n++; worst = Math.max(worst, k.worst / Math.max(k.most, 1e-6)); pins += Object.keys(v.volts).length;
        ok(Object.values(v.volts).every((q) => q === null || Number.isFinite(q)), lv.id + ' ' + x.name + ': a voltage is not a number');
      }
    } else {
      const r = A.runLevel(lv, x.circuit); if (!r.wave || !r.wave.t.length) continue;
      for (const f of [0, 0.1, 0.37, 0.9]) {
        const st = A.stepAt(r.wave, f * lv.analysis.stop), src = {}; for (const m of Object.keys(lv.sources || {})) src[m] = A.waveAt(lv.sources[m], st.t);
        const v = A.view(lv, x.circuit, src, st), k = kirchhoff(x.circuit, v); n++; worst = Math.max(worst, k.worst / Math.max(k.most, 1e-6)); pins += Object.keys(v.volts).length;
      }
    }
    void base;
  }
  ok(worst < 2e-3, 'Kirchhoff: a net is off by ' + (100 * worst).toFixed(3) + ' % of its largest current');
  console.log('  ' + n + ' pictures, ' + pins + ' pins: a net is never off by more than ' + e1(worst) + ' of the largest current on the board');
}

/* ---------------------------------------------------------------- random circuits */
const WILD = { R: series(E12, 1, 1e7), C: series(E6, 1e-12, 1e-5), NMOS: [1e-6, 10e-6, 100e-6, 1e-3], PMOS: [1e-6, 10e-6, 100e-6, 1e-3] };
function randomCircuit(lv, types, nmax, V) {
  const n = 1 + Math.floor(rnd() * nmax), comps = [], cnt = {}, wires = [], nets = lv.inputs.map((x) => 'IN:' + x + '.P').concat(lv.outputs.map((x) => 'OUT:' + x + '.P'), 'GND.P', lv.rails === true ? ['VDD.P'] : []);
  const extra = 1 + Math.floor(rnd() * n), hub = {};
  for (let i = 0; i < n; i++) {
    const t = pick(types), l = A.PARTS[t].letter; cnt[l] = (cnt[l] || 0) + 1;
    const c = { id: l + cnt[l], type: t, x: 0, y: 0 }; if (V[t]) c.value = pick(V[t]); comps.push(c);
    for (const p of A.PARTS[t].pins) { if (rnd() < 0.04) continue; const k = Math.floor(rnd() * (nets.length + extra)), key = c.id + '.' + p; if (k < nets.length) wires.push([nets[k], key]); else if (hub[k]) wires.push([hub[k], key]); else hub[k] = key; }
  }
  return { comps, wires: wires.map(([a, b], i) => ({ id: 'w' + (i + 1), a: SPICE._lv.pinRef(a), b: SPICE._lv.pinRef(b) })) };
}
const shuffle = (a) => { const r = a.slice(); for (let i = r.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [r[i], r[j]] = [r[j], r[i]]; } return r; };
const mixed = (c) => ({ comps: shuffle(c.comps), wires: shuffle(c.wires).map((w) => (rnd() < 0.5 ? w : { id: w.id, a: w.b, b: w.a })) });
const face = (r) => JSON.stringify([r.passed, r.message, r.metrics, r.rows.map((x) => x.actual)]);

console.log('\nOrder of parts and wires, direction of wires: the same numbers, bit by bit');
{
  let n = 0;
  for (const lv of MAIN) for (const x of allOf(lv)) { const a = face(A.runLevel(lv, x.circuit)); for (let k = 0; k < 3; k++) { n++; ok(face(A.runLevel(lv, mixed(x.circuit))) === a, lv.id + ' “' + x.name + '” depends on the order of its parts'); } }
  let m = 0; for (let k = 0; k < 400; k++) { const lv = Object.assign({}, pick(MAIN), { palette: null }), c = randomCircuit(lv, ['R', 'D', 'DZ', 'NPN', 'NMOS'].concat(lv.rails === true ? ['PMOS', 'INV'] : [], lv.analysis.type === 'tran' ? ['C'] : []), 8, WILD); m++; ok(face(A.runLevel(lv, c)) === face(A.runLevel(lv, mixed(c))), 'a random circuit depends on the order of its parts: ' + A.deck(lv, c).body.replace(/\n/g, ' | ')); }
  console.log('  ' + n + ' shuffles of the circuits in the level files, ' + m + ' of random circuits');
}

console.log('\nCircuits that must get a clear message');
{
  const T = A.T, floating = T('run.analog.floating', { out: 'OUT' }), two = (a, b) => T('sim.analog.shortTwo', { a, b }), burn = T('sim.analog.burn', { id: 'D1' }), cases = [
    ['can-1', '', floating, 'an empty board'],
    ['can-1', 'V1 BAT 0 DC 0\nR1 BAT OUT 1k', T('sim.analog.shortGnd', { a: 'BAT' }), 'the battery wired to GND'],
    ['can-3', 'V1 GRID BAT DC 0', two('GRID', 'BAT'), 'two supplies wired together'],
    ['can-6', 'V1 IN vdd DC 0', two('IN', 'VDD'), 'the input wired to VDD'],
    ['can-1', 'R1 BAT N1 1k\nR2 N1 0 1k', floating, 'OUT not connected'],
    ['can-1', 'R1 OUT N1 1k', floating, 'a resistor from OUT to nowhere'],
    ['can-4', 'D1 0 BAT DZ\nR1 BAT OUT 100', burn, 'a zener straight across the battery'],
    ['can-3', 'D1 BAT 0 D\nD2 GRID OUT D', burn, 'a diode straight across a battery'],
    ['spi-4', 'X1 RST N1 INV\nX2 N1 N2 INV\nX3 N2 RST INV', T('sim.analog.tooFast'), 'a ring where the paper is far too slow for it'],
    ['spi-3', 'X1 OUT OUT INV', T('run.analog.still', { out: 'OUT', v: '2.5' }), 'an inverter fed by itself'],
    ['spi-5', 'X1 N1 N2 INV\nX2 N2 CLK INV\nR1 N1 N2 1meg\nC1 N1 CLK 10n', T('run.analog.slow', { out: 'CLK', span: '50 µs' }), 'a clock two hundred times too slow'],
    ['spi-2', 'C1 AC OUT 1u\nC2 OUT 0 1u\nC3 AC 0 1u', null, 'a loop of capacitors on an ideal source'],
    ['spi-1', 'C1 IN OUT 10n\nC2 OUT N1 10n\nC3 N1 0 10n', null, 'nets held only by capacitors'],
    ['can-3', 'D1 OUT N1 D\nD2 N1 N2 D\nD3 N2 OUT D', null, 'a loop of diodes'],
    ['can-5', 'Q1 OUT N1 N2 NPN\nQ2 N1 N2 OUT NPN', null, 'two transistors that nothing feeds'],
  ];
  for (const [id, lines, want, name] of cases) {
    const lv = L(id), p = A.parseDeck(Object.assign({}, lv, { palette: null, values: {} }), lines, null); ok(!p.errors.length, name + ': ' + JSON.stringify(p.errors));
    const r = A.runLevel(lv, p.circuit); ok(!r.passed, name + ' passes ' + id);
    if (want) ok(r.message === want, name + ': “' + r.message + '” instead of “' + want + '”');
    ok(typeof r.message === 'string' && /[一-鿿]/.test(r.message) && !/NaN|undefined|Infinity/.test(r.message), name + ': unclear message “' + r.message + '”');
    console.log('  ' + name + ' → ' + r.message);
  }
}

console.log('\nRandom circuits (seeded): no exception, no NaN, every verdict in words, no hang');
{
  const groups = [['DC, a level’s own parts and values', 5000, 'dc', true, 8], ['DC, any part, any value (1 Ω – 10 MΩ), up to 12 parts', 2500, 'dc', false, 12], ['time, a level’s own parts and values', 900, 'tran', true, 7], ['time, any part, any value, up to 10 parts', 300, 'tran', false, 10]];
  for (const [name, N, kind, own, nmax] of groups) {
    const lvs = MAIN.filter((l) => l.analysis.type === kind), stat = { solved: 0, noconv: 0, short: 0, burn: 0, steps: 0 }; let worst = 0; const t0 = Date.now();
    for (let k = 0; k < N; k++) {
      const base = pick(lvs), lv = Object.assign({}, base, { palette: null }), types = own ? base.palette : ['R', 'D', 'DZ', 'NPN', 'NMOS'].concat(base.rails === true ? ['PMOS', 'INV'] : [], kind === 'tran' ? ['C'] : []);
      const c = randomCircuit(lv, types, nmax, own ? base.values : WILD); let r;
      const t = process.hrtime.bigint();
      try { r = A.runLevel(lv, c); } catch (e) { fail(name + ': exception ' + e.message + ' in ' + JSON.stringify(c)); continue; }
      worst = Math.max(worst, Number(process.hrtime.bigint() - t) / 1e6);
      const nums = [].concat(...r.rows.map((x) => (x.measure ? [x.actual] : Object.values(x.actual))), r.metrics.power);
      if (!nums.every((x) => x == null || Number.isFinite(x))) fail(name + ': not a number: ' + A.deck(lv, c).body);
      if (!r.passed && !(typeof r.message === 'string' && r.message)) fail(name + ': no message: ' + A.deck(lv, c).body);
      const m = r.message || ''; stat[m === A.T('sim.analog.noConv') ? 'noconv' : m === A.T('sim.analog.tooFast') ? 'steps' : /10 A/.test(m) ? 'burn' : /短路/.test(m) ? 'short' : 'solved']++;
    }
    count += N;
    ok(stat.noconv <= N * (own ? 0.001 : 0.004), name + ': ' + stat.noconv + ' of ' + N + ' do not converge');
    ok(worst < 400, name + ': one circuit took ' + worst.toFixed(0) + ' ms');
    console.log('  ' + name + ': ' + N + ' circuits, ' + stat.solved + ' solved, ' + stat.short + ' shorts, ' + stat.burn + ' over 10 A, ' + stat.steps + ' too fast for the paper, ' + stat.noconv + ' not solved (they say so); slowest ' + worst.toFixed(1) + ' ms, all ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  }
}

/* ---------------------------------------------------------------- a real SPICE */
{
  const v = NG.available();
  console.log('\nA real SPICE: ' + (v ? v + ', every deck exactly as the netlist panel shows it (.PLOT read as .PRINT)' : 'none installed, skipped'));
  if (v) {
    let n = 0, wDC = 0, wT = 0, wP = 0;
    for (const lv of MAIN) for (const x of allOf(lv)) {
      const r = A.runLevel(lv, x.circuit); if (r.errors.length) continue;
      const d = A.deck(lv, x.circuit), dc = lv.analysis.type === 'dc', t = NG.table((d.header + '\n' + d.body + '\n' + d.footer).replace('.PLOT ', '.PRINT ')), o = lv.outputs[0], col = 'v(' + o.toLowerCase() + ')';
      const meas = lv.tests.some((q) => q.measure); n++;
      // a .MEAS that finds no third edge is an error line in ngspice, and the right answer for a circuit that stands still
      ok(t.rows.length > 10 && (t.ok || (meas && !r.measures[o])), lv.id + ' “' + x.name + '”: ngspice refuses the deck: ' + t.log.split('\n').filter((s) => /error/i.test(s)).slice(0, 2).join(' '));
      if (dc) { ok(t.rows.length === lv.tests.length, lv.id + ': ngspice prints ' + t.rows.length + ' rows'); t.rows.forEach((q, k) => { const a = r.rows[k].actual[o]; if (a != null) wDC = Math.max(wDC, Math.abs(q[col] - a)); }); }
      else if (meas) { const m = r.measures[o];
        const end = t.rows.slice(-Math.ceil(t.rows.length / 3)).map((q) => q[col]), flat = Math.max(...end) - Math.min(...end) < 0.02;   // stands still in the last third (a ripple while it settles may still have three edges)
        if (m && t.meas.period && !flat) wP = Math.max(wP, Math.abs(t.meas.period / m.period - 1)); else ok(!m && flat, lv.id + ' “' + x.name + '”: only one of the two oscillates'); }
      else { const net = A.compile(lv, x.circuit), k = net.netOfPin['OUT:' + o + '.P']; for (const q of t.rows) { const row = r.rows.find((z) => Math.abs(z.t - q.x) < 1e-6 * lv.analysis.stop); if (row) wT = Math.max(wT, Math.abs(q[col] - E.at(r.wave, k, q.x))); } }
    }
    ok(wDC < 0.02, 'DC: ' + wDC + ' V from ngspice'); ok(wT < 0.05, 'time: ' + wT + ' V from ngspice'); ok(wP < 0.01, 'periods: ' + wP + ' from ngspice');
    console.log('  ' + n + ' decks: DC rows differ by at most ' + (1000 * wDC).toFixed(1) + ' mV, waveforms by ' + (1000 * wT).toFixed(1) + ' mV, periods by ' + (100 * wP).toFixed(2) + ' %');
    // the deck without any change, .PLOT and all: SPICE prints its own sheet, line for line the game's (the numbers of an
    // oscillator are compared by its period above: its edges are too steep; at 0 s SPICE prints the state before the first step)
    let lines = 0, w = 0;
    for (const lv of MAIN) {
      const r = A.runLevel(lv, lv.solution), d = A.deck(lv, lv.solution), t = NG.table(d.header + '\n' + d.body + '\n' + d.footer), o = lv.outputs[0], rows = r.rows.filter((q) => !q.measure);
      if (!ok(t.ok && t.plot.length === rows.length, lv.id + ': ngspice plots ' + t.plot.length + ' lines, the paper has ' + rows.length)) continue;
      t.plot.forEach(([x, v], i) => { const q = rows[i], at = q.t == null ? q.inputs[lv.analysis.sweep] : q.t; ok(Math.abs(x - at) <= 6e-4 * Math.max(Math.abs(at), 1e-12), lv.id + ': line ' + i + ' of the plot is ' + x); if (q.t !== 0 && !lv.tests.some((z) => z.measure)) w = Math.max(w, Math.abs(v - q.actual[o])); lines++; });
    }
    ok(w < 0.03, 'the sheet of ngspice differs by ' + w + ' V');
    console.log('  the ' + MAIN.length + ' reference decks without any change: SPICE prints its own .PLOT, the same ' + lines + ' lines, at most ' + (1000 * w).toFixed(0) + ' mV apart');
  }
}

/* ---------------------------------------------------------------- independent specs of the bands */
const u = 1e-6, m = 1e-3;
const between = (a, b) => () => [a, b];
const SPEC = {
  'can-1': { xs: [0, 9, 0.5], f: (x) => [x / 3 - (0.05 + x / 90), x / 3 + (0.05 + x / 90)] },        // a third, ± 50 mV ± 1.1 % of the battery
  'can-2': { xs: [0, 1.2 * m, 0.1 * m], f: between(2.6, 3.4) },
  'can-3': { xs: [0, 9, 0.5], f: (x) => [(x > 6 ? x : 6) - 0.9, (x > 6 ? x : 6) - 0.5] },
  'can-4': { xs: [6, 9, 0.25], f: between(4.95, 5.25) },
  'can-5': { xs: [5 * m, 50 * m, 2.5 * m], f: between(4.2, 4.7) },
  'can-6': { xs: [0, 5, 0.25], f: (x) => (x <= 2.25 ? [4, 5.05] : x >= 2.75 ? [-0.05, 1] : null) },
  'spi-1': { xs: [0, 40 * u, 2 * u], f: (t) => (t === 0 ? [-0.05, 0.05] : [5 - 5 * Math.exp(-Math.LN2 * t / (12 * u)), Math.min(5.05, 5 - 5 * Math.exp(-Math.LN2 * t / (8.5 * u)))]) },
  'spi-2': { xs: [0, 40 * u, 1 * u], f: (t) => (t > 2.5 * u ? [7, 8.5] : null) },
  'spi-4': { xs: [0, 400 * u, 10 * u], f: (t) => (t === 0 ? null : t < 65 * u ? [4.5, 5.05] : t > 245 * u ? [-0.05, 0.5] : null) },
  'spi-3': { xs: [0, 2 * u, 0.05 * u], f: () => null, meas: { period: [0.45 * u, 0.55 * u], high: [4.5, 5.2], low: [-0.2, 0.5] } },
  'spi-5': { xs: [0, 50 * u, 1.25 * u], f: () => null, meas: { period: [11 * u, 13 * u], high: [4.5, 5.2], low: [-0.2, 0.5] } },
};

/* ---------------------------------------------------------------- layout */
const W = 1000, H = 600;
const rectOf = (c) => { const r = A.FIXED_RECT[c.type] || A.PARTS[c.type].rect; return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]]; };
const gap = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
function layoutCheck(lv, circ, name) {
  const fixed = A.fixedComps(lv).map(rectOf), mine = circ.comps.map((c) => ({ id: c.id, r: rectOf(c), c })); let part = Infinity, io = Infinity;
  for (const p of mine) {
    ok(p.r[0] >= 20 && p.r[1] >= 20 && p.r[2] <= W - 20 && p.r[3] <= H - 20, lv.id + ' ' + name + ': ' + p.id + ' leaves the board');
    for (const f of fixed) io = Math.min(io, gap(p.r, f));
    for (const q of mine) if (q !== p) part = Math.min(part, gap(p.r, q.r));
  }
  ok(part >= 20, lv.id + ' ' + name + ': two parts are ' + part + ' units apart'); ok(io >= 20, lv.id + ' ' + name + ': a part is ' + io + ' units from an input, output or rail');
  return { part, io };
}

/* ---------------------------------------------------------------- texts */
const POS = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
function textCheck(lv, prev) {
  const len = (s) => [...s].length;
  ok(Array.isArray(lv.hints) && lv.hints.length === 3, lv.id + ': 3 hints');
  lv.hints.forEach((h, i) => { ok(len(h) <= 100, lv.id + ' hint ' + (i + 1) + ' has ' + len(h) + ' characters (max 100)'); ok(!/答案|上一关|前一关/.test(h), lv.id + ' hint ' + (i + 1) + ': 答案 or 上一关'); ok(!POS.test(h), lv.id + ' hint ' + (i + 1) + ': a screen-position word'); });
  for (const s of [lv.goal].concat(lv.hints)) ok(!/(\S=\s)|(\s=\S)/.test(s.replace(/\u00A0/g, ' ')), lv.id + ': “=” with a space on one side only: ' + s);
  ok(!/[?:]/.test(lv.goal) && !POS.test(lv.goal) && len(lv.goal) <= 80, lv.id + ': goal (' + len(lv.goal) + ' characters)');
  for (const t of lv.tutorial) ok(len(t.text) <= 60 && !POS.test(t.text), lv.id + ': bubble too long or with a position word: ' + t.text);
  ok(typeof lv.fact === 'string' && len(lv.fact) <= 120, lv.id + ': fact missing or too long');
  // earlier levels are named by title, in 「」, and exist
  const titles = SPICE.LEVELS.map((l) => l.title).concat(MAIN.map((l) => l.title), ['记住一位']);
  for (const h of lv.hints) for (const q of h.match(/「[^」]+」/g) || []) ok(titles.includes(q.slice(1, -1)), lv.id + ': hint names ' + q + ', no such level');
  // the step hint 3 leaves is printed nowhere the player reads before solving the level
  const shown = [lv.goal].concat(lv.hints, lv.palette.map((t) => A.PARTS[t].desc), prev ? [prev.fact] : [], prev && prev.unlocks && A.PARTS[prev.unlocks] ? [A.PARTS[prev.unlocks].desc] : []);
  for (const g of lv.give) for (const s of shown) ok(!g.test(s), lv.id + ': the step left by hint 3 is printed (' + g + '): ' + s);
  ok(typeof lv.leaves === 'string' && lv.give.length, lv.id + ': the step hint 3 leaves is not named');
}

/* ---------------------------------------------------------------- the guided tutorials, bubble by bubble */
function tutorialCheck(lv) {
  const key = (w) => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('-'), ref = new Set(lv.solution.wires.map(key)), comps = [], wires = [], cnt = {}, seen = {};
  const run = () => A.runLevel(lv, { comps: comps.map((c) => Object.assign({}, c)), wires: wires.slice() });
  for (const [i, t] of lv.tutorial.entries()) {
    const w = lv.id + ' bubble ' + (i + 1), a = t.until;
    ok(/^(next|scanned|ran|passed|placed:\w+|wire:.+|value:\w+)$/.test(a), w + ': unknown until ' + a);
    const tg = /^(pin|comp|palette|input|output):(.+)$/.exec(t.target || '');
    if (tg && tg[1] === 'pin') ok(comps.some((c) => c.id === tg[2].split('.')[0] && A.PARTS[c.type].pins.includes(tg[2].split('.')[1])), w + ': points at ' + t.target + ' before it is there');
    if (tg && tg[1] === 'comp') ok(comps.some((c) => c.id === tg[2]), w + ': points at ' + t.target);
    if (tg && tg[1] === 'palette') ok(lv.palette.includes(tg[2]), w + ': no ' + tg[2] + ' in the 零件栏');
    if (/^placed:/.test(a)) { const y = a.slice(7), l = A.PARTS[y].letter; cnt[l] = (cnt[l] || 0) + 1; comps.push({ id: l + cnt[l], type: y, x: 0, y: 0, value: lv.defaults[y] }); }
    if (/^wire:/.test(a)) { const [p, q] = a.slice(5).split('-').map(SPICE._lv.pinRef), x = { id: 'w' + (wires.length + 1), a: p, b: q }; ok(ref.has(key(x)), w + ': asks for a wire the reference does not have: ' + a); wires.push(x); }
    if (/^value:/.test(a)) seen.before = run();
    if (/OUT 和电池一样高/.test(t.text)) { const r = seen.first = run2(); ok(Math.abs(r - 9) < 1e-6, w + ': OUT is not as high as the battery'); }
    if (/OUT 立刻跟着 IN 跳/.test(t.text)) { const r = run(); ok(r.rows[1].actual.OUT > 4.99, w + ': OUT does not jump with IN'); }
  }
  function run2() { return run().rows[lv.tests.length - 1].actual.OUT; }
  ok(wires.length === lv.solution.wires.length && comps.length === lv.solution.comps.length, lv.id + ': the tutorial does not build the reference’s wiring');
  ok(!seen.before.passed, lv.id + ': the default values already pass, nothing to set');
  // one part's stepper alone gets there from the default values
  const m = /^value:(\w+)$/.exec(lv.tutorial.find((t) => /^value:/.test(t.until)).until)[1], c = comps.find((x) => x.id === m), from = c.value; let hit = null;
  for (const v of lv.values[c.type]) { c.value = v; if (run().passed) hit = hit == null || Math.abs(lv.values[c.type].indexOf(v) - lv.values[c.type].indexOf(from)) < Math.abs(lv.values[c.type].indexOf(hit) - lv.values[c.type].indexOf(from)) ? v : hit; }
  ok(hit != null, lv.id + ': no value of ' + m + ' passes with the other parts at their defaults');
  const taps = Math.abs(lv.values[c.type].indexOf(hit) - lv.values[c.type].indexOf(from));
  console.log('  tutorial: ' + lv.tutorial.length + ' bubbles build the reference’s wiring from default values; ' + m + ' from ' + A.num(from) + ' to ' + A.num(hit) + ' (' + taps + ' tap' + (taps > 1 ? 's' : '') + ') passes');
}

/* ---------------------------------------------------------------- netlist */
function netlistCheck(lv) {
  let lines = 0, longest = 0;
  for (const x of allOf(lv)) {
    const d = A.deck(lv, x.circuit), a = A.runLevel(lv, x.circuit);
    for (const [how, text] of [['as shown', d.body], ['in lower case', d.body.toLowerCase()], ['with long blanks and a comment', d.body.split('\n').map((s) => '  ' + s.replace(/ /g, '   ') + ' ; 注释').join('\n')]]) {
      const p = A.parseDeck(lv, text, x.circuit); if (!ok(p.errors.length === 0 && p.warnings.length === 0, lv.id + ' “' + x.name + '” typed back ' + how + ': ' + JSON.stringify(p.errors.concat(p.warnings)))) continue;
      ok(face(A.runLevel(lv, p.circuit)) === face(a), lv.id + ' “' + x.name + '” typed back ' + how + ' gives other numbers');
    }
    for (const s of (d.header + '\n' + d.body + '\n' + d.footer).split('\n')) longest = Math.max(longest, [...s].length);
    lines = Math.max(lines, (d.header + '\n' + d.body + '\n' + d.footer).split('\n').length);
  }
  return { lines, longest };
}
const ms = (f, n) => { const t = []; for (let k = 0; k < (n || 9); k++) { const t0 = process.hrtime.bigint(); f(); t.push(Number(process.hrtime.bigint() - t0) / 1e6); } return t.sort((a, b) => a - b)[t.length >> 1]; };

/* ---------------------------------------------------------------- levels */
const table = [], owned = new Set(['R', 'NMOS', 'PMOS']);
for (const [i, lv] of MAIN.entries()) {
  const dc = lv.analysis.type === 'dc', an = lv.analysis;
  console.log('\n' + lv.id + ' ' + lv.title + '  (' + lv.tests.length + ' rows, 零件栏 ' + lv.palette.join(' ') + ')');
  // rows and bands
  const sp = SPEC[lv.id], xs = lv.tests.filter((t) => !t.measure).map((t) => (dc ? t.inputs[an.sweep] : t.t)), n = Math.round((sp.xs[1] - sp.xs[0]) / sp.xs[2]);
  ok(xs.length === n + 1 && xs.every((x, k) => Math.abs(x - (sp.xs[0] + k * sp.xs[2])) < 1e-9 * Math.max(...sp.xs.map(Math.abs))), lv.id + ': the rows are not where the spec has them');
  ok(xs.length <= 41, lv.id + ': more than 41 rows');
  const same = (a, b) => Math.abs(a - b) <= 1e-12 * Math.abs(b);
  ok(dc ? same(an.from, sp.xs[0]) && same(an.to, sp.xs[1]) && same(an.step, sp.xs[2]) : same(an.stop, sp.xs[1]) && same(an.step, sp.xs[2]), lv.id + ': the .DC/.TRAN card and the rows disagree');
  for (const [k, t] of lv.tests.filter((q) => !q.measure).entries()) { const a = t.expected[lv.outputs[0]], b = sp.f(xs[k]); ok(a == null ? b == null : b != null && Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9, lv.id + ' row ' + k + ': band ' + a + ' against ' + b); }
  for (const t of lv.tests.filter((q) => q.measure)) ok(sp.meas && Math.abs(sp.meas[t.measure][0] - t.expected[0]) < 1e-12 && Math.abs(sp.meas[t.measure][1] - t.expected[1]) < 1e-12, lv.id + ': measured ' + t.measure);
  // reference
  const r = A.runLevel(lv, lv.solution);
  ok(r.passed, lv.id + ': the reference fails: ' + r.message); ok(r.stars === 3, lv.id + ': the reference earns ' + r.stars + ' stars');
  ok(r.metrics.parts === lv.par.parts, lv.id + ': the reference has ' + r.metrics.parts + ' parts, par ' + lv.par.parts);
  ok(r.metrics.power <= lv.par.power && r.metrics.power > 0.5 * lv.par.power, lv.id + ': par ' + lv.par.power + ' W for a reference that takes ' + r.metrics.power);
  if (dc) ok(r.stats.hard === 0, lv.id + ': the reference needs gmin or source stepping');
  console.log('  reference: ' + r.metrics.parts + ' parts, ' + A.show(r.metrics.power, 'W') + ' (par ' + lv.par.parts + ', ' + A.show(lv.par.power, 'W') + '), three stars ' + (r.stars === 3) + (r.measures && r.measures[lv.outputs[0]] ? ', period ' + A.show(r.measures[lv.outputs[0]].period, 's', 4) : ''));
  // wrong circuits
  ok(lv.wrong.length >= 3, lv.id + ': fewer than 3 wrong circuits');
  for (const w of lv.wrong) {
    const q = A.runLevel(lv, w.circuit); ok(!q.passed && q.stars === 0, lv.id + ': a wrong circuit passes: ' + w.why);
    ok(typeof q.message === 'string' && /[一-鿿]/.test(q.message) && !/NaN|undefined|null/.test(q.message) && (q.errors.length || (q.named >= q.firstFail && !q.rows[q.named].passed)), lv.id + ': message ' + q.message);
    for (const c of w.circuit.comps) ok(lv.palette.includes(c.type) && (!lv.values[c.type] || lv.values[c.type].includes(c.value)), lv.id + ': a wrong circuit uses ' + c.type + ' ' + c.value + ', which the player cannot place');
    console.log('    wrong “' + w.why + '” → ' + q.message);
  }
  for (const x of lv.extras) { const q = A.runLevel(lv, x.circuit); ok(q.passed && q.stars === x.stars, lv.id + ': “' + x.name + '” should earn ' + x.stars + ', earns ' + q.stars + ' ' + (q.message || '')); console.log('    also “' + x.name + '”: ' + q.metrics.parts + ' parts, ' + A.show(q.metrics.power, 'W') + ' → ' + '★'.repeat(q.stars)); }
  // values: how many pass, how many earn three stars, how close to the edge
  const g = S.grid(lv); ok(g.pass >= 1 && g.three >= 1, lv.id + ': grid'); ok(g.refClose >= 0.08, lv.id + ': the reference is only ' + (100 * g.refClose).toFixed(1) + ' % of the band inside'); ok(g.close >= 0.04, lv.id + ': knife edge at ' + g.closeAt);
  console.log('  values: ' + g.pass + ' of ' + g.n + ' pass, ' + g.three + ' with ★★★; the reference stays ' + (100 * g.refClose).toFixed(0) + ' % of the band inside, the closest call is ' + (100 * g.close).toFixed(0) + ' % at ' + (g.closeAt || '-'));
  // palette, unlocks, values
  if (lv.id === 'spi-1') owned.add('C');                      // new with the tier, like NMOS in mos-1: its first bubble introduces it
  for (const t of lv.palette) { ok(owned.has(t), lv.id + ': 零件栏 has ' + t + ', not owned yet'); if (A.PARTS[t].unit) ok(lv.values[t] && lv.values[t].includes(lv.defaults[t]) && lv.values[t].length <= 19, lv.id + ': values of ' + t); }
  for (const c of lv.solution.comps) ok(lv.palette.includes(c.type) && (!lv.values[c.type] || lv.values[c.type].includes(c.value)), lv.id + ': the reference uses ' + c.type + ' ' + c.value);
  if (lv.unlocks) owned.add(lv.unlocks);
  ok(!!lv.loadName === lv.loads.some((x) => x.id !== 'CPROBE'), lv.id + ': a load has a name, a probe has none'); ok(!!lv.sweepLabel === (dc && !lv.inputs.includes(lv.analysis.sweep)), lv.id + ': a name for the sweep where no pin has it');
  // board, netlist, texts, tutorial, time
  const G = layoutCheck(lv, lv.solution, 'reference'); for (const x of lv.extras.concat(lv.wrong)) layoutCheck(lv, x.circuit, x.name || x.why);
  const nl = netlistCheck(lv); ok(nl.longest <= 48, lv.id + ': a card of ' + nl.longest + ' characters');
  textCheck(lv, MAIN[i - 1]);
  if (lv.tutorial.length) tutorialCheck(lv);
  const t = ms(() => A.runLevel(lv, lv.solution)), live = dc ? ms(() => A.view(lv, lv.solution, lv.tests[0].inputs), 25) : null;
  ok(t < 60, lv.id + ': a run takes ' + t.toFixed(0) + ' ms');
  console.log('  board: parts ≥ ' + G.part + ' apart, ≥ ' + G.io + ' from the fixed ones; deck: ≤ ' + nl.lines + ' cards, longest ' + nl.longest + ' characters; typed back in 3 ways: the same numbers; a run ' + t.toFixed(2) + ' ms' + (live != null ? ', the board’s picture ' + live.toFixed(2) + ' ms' : ''));
  table.push({ lv, r, g, t });
}

/* ---------------------------------------------------------------- what the hints say, computed */
console.log('\nHints: every number they give');
{
  const says = (id, k, ...re) => { for (const x of re) ok(x.test(L(id).hints[k - 1]), id + ' hint ' + k + ' no longer says ' + x + ': prove it again'); };
  const val = (id, set) => { const lv = L(id), c = JSON.parse(JSON.stringify(lv.solution)); for (const k of Object.keys(set)) c.comps.find((x) => x.id === k).value = set[k]; return A.runLevel(lv, c); };
  says('can-1', 3, /三分之一/);
  says('can-3', 1, /0\.7 V/); { const d = A.runLevel(L('can-3'), L('can-3').solution).rows.map((q) => Math.max(q.inputs.GRID, 6) - q.actual.OUT); ok(Math.min(...d) > 0.66 && Math.max(...d) < 0.74, 'can-3: the drop is ' + Math.min(...d) + ' … ' + Math.max(...d)); console.log('  can-3 “约 0.7 V”: ' + Math.min(...d).toFixed(3) + ' … ' + Math.max(...d).toFixed(3) + ' V'); }
  says('can-4', 3, /只有 0\.9 V/, /5 mA/); { ok(val('can-4', { R1: 150 }).passed && !val('can-4', { R1: 220 }).passed, 'can-4: 150 passes, 220 does not'); const i = 5.1 / 1000; console.log('  can-4: 0.9 V ÷ ' + (1000 * i).toFixed(1) + ' mA = ' + (0.9 / i).toFixed(0) + ' Ω: 150 passes, 220 fails'); }
  says('can-5', 1, /一百份/); says('can-5', 3, /0\.7 V/); { const d = A.runLevel(L('can-5'), L('can-5').solution); const v = d.rows.map((q) => q.actual.OUT); console.log('  can-5: OUT ' + Math.min(...v).toFixed(2) + ' … ' + Math.max(...v).toFixed(2) + ' V with the base at 5.1 V'); }
  says('can-6', 2, /五分之二/); near(A.MODELS.PMOS.p.KP / A.MODELS.NMOS.p.KP, 0.4, 1e-12, 'PMOS strength'); says('can-6', 1, /翻得太早/);
  says('spi-1', 2, /0\.7 × R × C/); near(Math.LN2, 0.7, 0.01, 'half-time'); says('spi-1', 3, /7 µs/, /10 µs/);
  says('spi-2', 3, /8 mA/, /10 µs/, /1\.2 V/); { const c = 8e-3 * 10e-6 / 1.2; ok(val('spi-2', { C1: 68e-9 }).passed && !val('spi-2', { C1: 47e-9 }).passed, 'spi-2: 68n passes, 47n does not'); console.log('  spi-2: 8 mA × 10 µs ÷ 1.2 V = ' + (c * 1e9).toFixed(0) + ' nF: 68 nF passes, 47 nF fails'); }
  says('spi-4', 3, /0\.7 × R × C/, /60 和 250 µs/); { const lv = L('spi-4'), r = A.runLevel(lv, lv.solution), k = A.compile(lv, lv.solution).netOfPin['OUT:RST.P'], e = A.edgesOf(r.wave, k, 2.5).down[0]; ok(e > 140e-6 && e < 170e-6, 'spi-4: RST falls at ' + e); console.log('  spi-4: RST falls through 2.5 V at ' + A.show(e, 's') + ', 0.7 × R × C = ' + A.show(0.7 * 220e-6, 's')); }
  says('spi-3', 3, /大约耽误 50 ns/, /0\.5 µs/); { const T = A.runLevel(L('spi-3'), L('spi-3').solution).measures.OUT.period; near(T / 10, 50e-9, 3e-9, 'delay of an inverter in a ring of five'); console.log('  spi-3: a ring of five turns in ' + A.show(T, 's') + ', ' + (T / 10 * 1e9).toFixed(1) + ' ns per inverter'); }
  says('spi-5', 3, /2\.5 × R × C/); { let lo = 9, hi = 0; for (const [r, c] of [[33e3, 150e-12], [47e3, 100e-12], [68e3, 68e-12], [100e3, 47e-12], [15e3, 330e-12], [22e3, 220e-12]]) { const T = val('spi-5', { R1: r, C1: c }).measures.CLK.period / (r * c); lo = Math.min(lo, T); hi = Math.max(hi, T); } ok(lo > 2.2 && hi < 2.75, 'spi-5: T/RC is ' + lo + ' … ' + hi); console.log('  spi-5: a beat is ' + lo.toFixed(2) + ' … ' + hi.toFixed(2) + ' × R × C over six passing pairs'); }
}

/* ---------------------------------------------------------------- typing: values, names, mistakes */
console.log('\nTyping cards');
{
  const lv = L('can-5'), one = (text, l) => A.parseDeck(l || lv, text, null), v = (text, l) => { const p = one(text, l); return p.circuit && p.circuit.comps[0].value; };
  for (const [t, x] of [['4.7k', 4700], ['4700', 4700], ['4.7K', 4700], ['4.7kohm', 4700], ['0.0047MEG', 4700], ['4.7e3', 4700], ['1k', 1000], ['1000ohm', 1000]]) ok(v('R1 BAT OUT ' + t) === x, 'R value ' + t + ' reads as ' + v('R1 BAT OUT ' + t));
  for (const [t, x] of [['330p', 330e-12], ['330PF', 330e-12], ['0.33n', 330e-12], ['1u', null], ['10nF', 10e-9]]) { const q = v('C1 OUT 0 ' + t, L('spi-1')); if (x != null) ok(Math.abs(q / x - 1) < 1e-9, 'C value ' + t + ' reads as ' + q); }
  // put right, with a note
  const said = (t, p) => { const m = p.errors[0] || p.warnings[0]; console.log('  ' + t.replace(/\n/g, ' | ') + ' → ' + (m ? (m.line ? '第 ' + m.line + ' 行：' : '') + m.message + (p.errors.length ? '' : ' (read)') : 'read')); };
  for (const [t, value, note, l] of [['R1 BAT OUT 5k', 4700, /没有 5 kΩ 这一档，改用最近的 4\.7 kΩ/], ['R1 BAT OUT', 1000, null], ['Ｒ１　ＢＡＴ　ＯＵＴ　４．７ｋ；电阻', 4700, null], ['.DC VBAT 0 9 1\nR1 BAT OUT 1k', 1000, /已忽略指令 \.DC/], ['M1 OUT IN 0 vdd NMOS W = 16u L=10u', 16e-6, /衬底固定接 0/, L('can-6')], ['M1 OUT IN 0 NMOS L=5u AD=1p', 25e-6, /已忽略参数 AD=1p/, L('can-6')], ['C1 OUT 0', 10e-9, null, L('spi-1')], ['R1 vdd OUT 1k', 1000, /没有电源轨/]]) {
    const p = one(t, l), got = p.circuit && p.circuit.comps[0].value; said(t, p);
    ok(!p.errors.length && Math.abs(got / value - 1) < 1e-9 && (note ? p.warnings.some((w) => note.test(w.message)) : !p.warnings.length), 'typed “' + t + '”: ' + got + ' ' + JSON.stringify(p));
  }
  // not understood: the line, and what to write instead
  for (const [t, re, l] of [['R1 BAT', /节点数不对/], ['R1 BAT OUT abc', /看不懂/], ['R1 BAT OUT 0', /必须大于 0/], ['+ OUT 0 1k', /续行/], ['L1 BAT OUT 1m', /只能写 R（电阻）、D（二极管）、Q（三极管）或 V/], ['D1 0 OUT', /节点数不对/], ['D1 0 OUT ZZ', /型号 D 或 DZ/], ['Q1 BAT N1 OUT PNP', /型号 NPN/], ['Q1 BAT N1 NPN', /三个节点/], ['R1 BAT OUT 1k\nR1 OUT 0 1k', /重复了：第 1 行/], ['C1 OUT 0 1n', /本关不能使用 C/], ['DLOAD 0 OUT D', /关卡自带/], ['VBAT BAT 0 DC 9', /已被输入 BAT 的电压源占用/], ['V1 BAT OUT DC 5', /必须是 0/], ['V1 BAT OUT DC', /少了电压值/], ['X1 N1 RST NAND', /本关可用的有 INV/, L('spi-4')], ['X1 N1 N2 RST INV', /需要 2 个节点（A Y），这里写了 3 个/, L('spi-4')], ['M1 OUT IN 0 NMOS W=x', /宽度 “x” 看不懂/, L('can-6')], ['DZ1 0 OUT DZ', /本关不能使用 DZ/, L('can-3')]]) {
    const p = one(t, l); said(t, p); ok(p.errors.length === 1 && !p.circuit && re.test(p.errors[0].message), 'typed “' + t.replace('\n', ' | ') + '”: ' + JSON.stringify(p.errors));
  }
}

/* ---------------------------------------------------------------- the part card: what it says while the board is alive */
console.log('\nPart cards');
{
  let n = 0; const seen = new Map();
  for (const lv of MAIN) for (const circ of [lv.solution].concat(lv.extras.map((x) => x.circuit), lv.wrong.map((x) => x.circuit))) {
    const r = A.runLevel(lv, circ), dc = lv.analysis.type === 'dc';
    for (const at of [0.2, 0.5, 0.9]) {
      let state = null, src = {};
      if (dc) { const q = lv.tests[Math.round(at * (lv.tests.length - 1))].inputs; src = q; }
      else { if (!r.wave) continue; state = A.stepAt(r.wave, at * lv.analysis.stop); for (const k of Object.keys(lv.sources)) src[k] = A.waveAt(lv.sources[k], state.t); }
      const w = A.view(lv, circ, src, state); if (!w.ok) continue;
      // the total power is shown for a line of a curve only: for a moment, a capacitor may push power back into its source
      ok((w.power == null) === !!w.burnt && (w.burnt ? w.message === A.T('sim.analog.burn', { id: w.burnt }) : Number.isFinite(w.power) && (!dc || (w.power > -1e-12 && w.power < 100))), lv.id + ': total power ' + w.power + ' ' + w.message);
      for (const c of circ.comps) {
        const [own, live] = A.cardNumbers(c, w.parts[c.id]); n++;
        ok(own && live && !/undefined|NaN|\{|−(?!0\.7)/.test(own) && !/undefined|NaN|\{/.test(live) && (c.type === 'INV' || !live.includes('−')), lv.id + ': the card of ' + c.id + ' says “' + own + ' ' + live + '”');
        const key = c.type + live.replace(/[\d.]+ ?[kmµnp]?/g, '#'); if (!seen.has(key)) seen.set(key, lv.id + ' ' + c.id + ': ' + own + '  ' + live);
      }
    }
  }
  for (const t of [...seen.values()].sort()) console.log('  ' + t);
  console.log('  ' + n + ' cards read');
}

/* ---------------------------------------------------------------- the interface of §4.7 (api.js): every call, every circuit */
{
  const api = require('./api.js')(SPICE); let circuits = 0, places = 0;
  // a run answers in the shape of the game's own runLevel (taken from a level of tier 1, passed and failed): every field
  // it has, of the same kind; a row without a mistake has the message ''. No rows when the board cannot be computed
  const kind = (x) => (Array.isArray(x) ? 'array' : x === null ? 'null' : typeof x), today = SPICE.LEVELS.find((l) => l.id === 'mos-4');
  const shapes = [today.solution, { comps: [], wires: [] }].map((c) => SPICE.runLevel(today, c)), fields = Object.keys(shapes[0]), rowFields = ['expected', 'actual', 'passed', 'message'];
  ok(shapes[0].passed && !shapes[1].passed && rowFields.every((k) => k in shapes[0].rows[0]) && shapes[0].rows[0].message === '', 'the game’s own runLevel is not what this check takes it for');
  const paper = SPICE.toNetlist(today, today.solution), typed = SPICE.parseNetlist(today, paper.body, today.solution);
  const shaped = (lv, r) => {
    ok(fields.every((k) => kind(r[k]) === kind(shapes[0][k])), lv.id + ': a run without ' + fields.filter((k) => kind(r[k]) !== kind(shapes[0][k])).join(', ')); ok(r.par.parts === lv.par.parts && r.par.power === lv.par.power, lv.id + ': par');
    ok(r.errors.length ? !r.rows.length && r.firstFail === -1 && !r.passed && r.stars === 0 && r.errors[0] === r.message : r.rows.length === lv.tests.length && r.firstFail === r.rows.findIndex((x) => !x.passed) && r.passed === (r.firstFail < 0), lv.id + ': rows and errors');
    r.rows.forEach((x, k) => ok(rowFields.every((f) => f in x) && typeof x.message === 'string' && x.passed === (x.message === '') && x.expected === lv.tests[k].expected, lv.id + ' row ' + k + ': ' + JSON.stringify(x.message)));
  };
  for (const lv of MAIN) {
    const an = lv.analysis, dc = an.type === 'dc', xs = api.lines(lv), first = api.opening(lv);
    ok(xs.length === lv.tests.filter((t) => !t.measure).length && xs.every((x, k) => !k || x > xs[k - 1]), lv.id + ': lines'); ok(dc ? xs.includes(first) : first === an.stop / 4, lv.id + ': opens at ' + first);
    ok(api.supplies(lv).length === lv.inputs.length && api.supplies(lv).filter((x) => x.swept).length + api.loads(lv).filter((x) => x.swept).length === (dc ? 1 : 0), lv.id + ': one thing is swept');
    ok(/^\S+$/.test(api.place(lv, first).name) && /^\S+ \S+$/.test(api.place(lv, first).value), lv.id + ': ' + JSON.stringify(api.place(lv, first)));
    for (const t of lv.palette) ok(api.range(lv, t).length > 4 && !/undefined|\{/.test(api.range(lv, t)), lv.id + ' ' + t + ': ' + api.range(lv, t));
    for (const circ of [{ comps: [], wires: [] }, lv.solution].concat(lv.extras.map((x) => x.circuit), lv.wrong.map((x) => x.circuit))) {
      const r = api.run(lv, circ), c = api.curves(lv, circ, r), bad = api.trouble(lv, r); circuits++; shaped(lv, r);
      ok(Array.isArray(r.rows) && (r.passed ? bad === null : typeof r.message === 'string'), lv.id + ': run'); ok(bad === null || (bad === r.message && !/应/.test(bad)), lv.id + ': trouble “' + bad + '”');
      ok(c.pencil === null || (c.pencil.x.length === c.pencil.y.length && c.pencil.y.every(Number.isFinite)), lv.id + ': pencil line'); ok(JSON.stringify(Object.keys(c.also)) === JSON.stringify(lv.plot.also || []), lv.id + ': second curves');
      for (const x of xs) {
        const here = api.at(lv, r, x), v = api.view(lv, circ, here), row = r.rows.find((q) => !q.measure && (dc ? q.inputs[an.sweep] === x : q.t === x)); places++;
        ok(xs[here.line] === x && (here.state === null || here.x === x), lv.id + ': at ' + x + ' gives ' + here.x);
        ok(v.ok ? (v.message === null) === (v.burnt === null) && Object.keys(v.parts).length === circ.comps.length && Object.keys(v.wires).length === circ.wires.length : typeof v.message === 'string', lv.id + ': view at ' + x);
        if (row && here.state && v.ok) for (const o of lv.outputs) ok(row.actual[o] === v.volts['OUT:' + o + '.P'], lv.id + ': the board shows ' + v.volts['OUT:' + o + '.P'] + ' V where the sheet has ' + row.actual[o]);
      }
      for (const k of circ.comps) {
        const l = api.steps(lv, k.type); if (!l) { ok(api.step(lv, k, 1) === k.value, lv.id + ': a part without values has no step'); continue; }
        const i = l.indexOf(k.value); if (i < 0) continue;                              // some mistakes and other builds use values off the list
        ok(api.step(lv, k, 1) === l[Math.min(i + 1, l.length - 1)] && api.step(lv, k, -1) === l[Math.max(i - 1, 0)], lv.id + ': steps from ' + k.value); ok(Math.abs(api.read(api.card(k.value)) / k.value - 1) < 1e-9, lv.id + ': ' + api.card(k.value) + ' reads back');
      }
      const d = api.deck(lv, circ), back = api.parse(lv, d.body, circ); ok(!back.errors.length && back.circuit.comps.length === circ.comps.length, lv.id + ': the deck reads back');
      ok(Object.keys(paper).every((k) => kind(d[k]) === kind(paper[k])) && Object.keys(typed).every((k) => kind(back[k]) === kind(typed[k])), lv.id + ': deck and parse answer as toNetlist and parseNetlist do');
      const pins = circ.comps.reduce((a, c) => a + A.PARTS[c.type].pins.length, 0) + lv.inputs.length + lv.outputs.length + (lv.rails === true ? 2 : 1), names = d.netNames;
      ok(Object.keys(names).length === pins && Object.values(names).every((x) => /^(0|vdd|[A-Z]+\d*)$/.test(x)) && lv.outputs.every((o) => names['OUT:' + o + '.P']) && names['GND.P'] === '0', lv.id + ': netNames ' + JSON.stringify(names));
    }
  }
  console.log('\nThe interface of §4.7 (api.js): every call for ' + circuits + ' circuits, the board against the sheet at ' + places + ' places');
}

/* ---------------------------------------------------------------- the new strings */
{
  const fs = require('fs'), S = A.S, src = ['analog.js', 'paper.js'].map((f) => fs.readFileSync(require('path').join(__dirname, f), 'utf8')).join('\n'), I = SPICE.I18N;
  const used = new Set([...src.matchAll(/'((?:sim|run|net|netlist|logic|ui|list)\.[A-Za-z0-9.]+)'/g)].map((m) => m[1]));
  for (const k of used) ok(S[k] != null || I.has(k) || Object.keys(S).concat(Object.keys(SPICE.I18N_ZH)).some((x) => x.startsWith(k)), 'no text for the key ' + k);   // (or for what begins with it: 'net.err.res' + 'Nodes')
  const replaced = ['manual.stars.2', 'manual.stars.3'];
  for (const [k, v] of Object.entries(S)) {
    ok(I.has(k) === replaced.includes(k), k + (I.has(k) ? ' is in the game already' : ' does not replace anything'));
    ok(typeof v === 'string' && v && !/["\u200b]|\.\.\.|[，。：；]\s|\s[，。：；]/.test(v), k + ' reads badly: ' + v);
    ok(!/[\u{1F300}-\u{1FAFF}]/u.test(v), k + ' has a picture character');
    ok((v.match(/\{/g) || []).length === (v.match(/\{[A-Za-z]+\}/g) || []).length, k + ': a broken placeholder');
  }
  console.log('\nNew strings (strings.js): ' + Object.keys(S).length + ' keys, ' + [...used].filter((k) => S[k] == null && I.has(k)).length + ' of the game’s own used again');
}

/* ---------------------------------------------------------------- the design document quotes this data, word for word */
{
  const fs = require('fs'), file = require('path').join(__dirname, '..', '..', 'docs', 'DESIGN-v16-analog.md');
  if (fs.existsSync(file)) {
    const doc = fs.readFileSync(file, 'utf8'), has = (id, what, text) => ok(doc.includes(text), 'the document does not have ' + id + '’s ' + what + ': ' + text);
    for (const lv of MAIN) {
      has(lv.id, 'title', '| ' + lv.id + ' | ' + lv.title); has(lv.id, 'goal', lv.goal); has(lv.id, '历史档案', lv.fact); has(lv.id, 'open step', lv.leaves);
      lv.hints.forEach((h, i) => has(lv.id, 'hint ' + (i + 1), h)); lv.tutorial.forEach((t, i) => has(lv.id, 'bubble ' + (i + 1), t.text));
      lv.wrong.forEach((w) => { has(lv.id, 'mistake', w.why); has(lv.id, 'message', A.runLevel(lv, w.circuit).message); });
      has(lv.id, 'par', '**Par ' + lv.par.parts + ' / ' + A.show(lv.par.power, 'W') + '.**'); has(lv.id, 'reference', '`' + A.deck(lv, lv.solution).body.split('\n').join('` `') + '`');
    }
    for (const t of Object.values(A.PARTS)) has(t.name, 'text', t.desc);
    console.log('\nThe document quotes every title, goal, hint, bubble, 历史档案, mistake, message, reference and part text of this data');
  }
}

/* ---------------------------------------------------------------- the worst a run can cost */
{
  const ring = (o, n) => { let t = ''; for (let k = 1; k <= n; k++) t += 'X' + k + ' ' + (k === 1 ? o : 'N' + (k - 1)) + ' ' + (k === n ? o : 'N' + k) + ' INV\n'; return t; };
  let worst = 0, at = '';
  for (const [id, o] of [['spi-4', 'RST'], ['spi-3', 'OUT'], ['spi-5', 'CLK']]) for (const n of [3, 7, 9, 11, 15, 21]) {
    const lv = Object.assign({}, L(id), { palette: null }), c = A.parseDeck(lv, ring(o, n), null).circuit, r = A.runLevel(lv, c), t = ms(() => A.runLevel(lv, c), 5);
    ok(!r.passed && /周期应在|翻得太快|没翻满两个来回/.test(r.message), 'a ring of ' + n + ' in ' + id + ': ' + r.message); if (t > worst) { worst = t; at = n + ' inverters in ' + id + ': ' + r.message; }
  }
  ok(worst < 200, 'the dearest run takes ' + worst + ' ms');
  console.log('\nThe dearest runs (rings of 3 … 21 inverters, ended by the beat limit or the work limit): at most ' + worst.toFixed(1) + ' ms (' + at + ')');
  // the fullest boards: 24 parts of the level, every pin on one of about 24 nets
  const P = require('./paper.js')(A), said = [];
  for (const lv of MAIN) {
    ok(lv.maxParts === 24, lv.id + ' has no limit of 24 parts'); let run = 0, live = 0;
    for (let q = 0; q < 12; q++) {
      const names = ['0'].concat(lv.rails === true ? ['vdd'] : [], lv.inputs, lv.outputs, Array.from({ length: 21 }, (_, k) => 'N' + (k + 1))), n = {}, lines = [];
      for (let i = 0; i < 24; i++) {
        const t = pick(lv.palette), p = A.PARTS[t], id = p.letter + (n[p.letter] = (n[p.letter] || 0) + 1), v = (lv.values || {})[t], to = p.pins.map(() => pick(names)).join(' ');
        lines.push(id + ' ' + to + ' ' + (p.letter === 'R' || p.letter === 'C' ? A.num(pick(v)) : p.letter === 'M' ? t + ' W=' + A.num(pick(v)) : t));
      }
      const p = A.parseDeck(lv, lines.join('\n'), null); if (!ok(!p.errors.length, lv.id + ': ' + JSON.stringify(p.errors))) continue;
      let r = null; const a = ms(() => { r = A.runLevel(lv, p.circuit); }, 3), b = lv.analysis.type === 'dc' ? ms(() => P.curves(lv, p.circuit, r), 3) : 0;
      ok(r.rows.every((x) => (x.measure ? [x.actual] : Object.values(x.actual)).every((v) => v == null || Number.isFinite(v))) && (r.passed || r.message), lv.id + ': a full board without a verdict');
      run = Math.max(run, a); live = Math.max(live, a + b);
    }
    ok(run < 200, lv.id + ': a board of 24 parts takes ' + run + ' ms'); said.push(lv.id + ' ' + run.toFixed(1) + (live > run ? ' (' + live.toFixed(1) + ' with the live curve)' : ''));
  }
  console.log('Full boards, 24 random parts of the level (the limit), 12 each, dearest run in ms: ' + said.join(', '));
}

/* ---------------------------------------------------------------- the print-out */
{
  const P = require('./paper.js')(A); let n = 0, marks = 0, low = Infinity, high = 0;
  // a 2D context that only writes down what it is told
  const recorder = () => { const calls = [], t = {}; return { calls, ctx: new Proxy(t, { get: (o, k) => (k in o ? o[k] : (...a) => { calls.push([k, a]); }), set: (o, k, v) => { o[k] = v; return true; } }) }; };
  for (const lv of MAIN) {
    low = Math.min(low, P.height(lv, 13)); high = Math.max(high, P.height(lv, 12));
    for (const x of allOf(lv)) {
      const res = A.runLevel(lv, x.circuit), cv = P.curves(lv, x.circuit, res), o = lv.outputs[0], rows = res.rows.filter((q) => !q.measure && q.actual[o] != null), { min, max } = lv.plot;
      for (const [w, h, compact] of [[270, P.height(lv, 13), false], [270, P.height(lv, 11), false], [376, 195, true]]) {
        const { ctx, calls } = recorder(), an = lv.analysis, where = lv.id + ' “' + x.name + '” on paper: ', scan = an.type === 'dc' ? (an.from + an.to) / 2 : an.stop / 3;
        const g = P.draw(ctx, { x: 0, y: 0, w, h }, lv, { pencil: cv.pencil, also: cv.also, printed: res.rows, scan, compact }); n++;
        ok(calls.every(([, a]) => a.every((v) => typeof v !== 'number' || Number.isFinite(v))), where + 'a number is not finite');
        ok(calls.filter(([k]) => k === 'fillText').every(([, a]) => typeof a[0] === 'string' && !/NaN|undefined/.test(a[0]) && a[1] >= 0 && a[1] <= w && a[2] >= 0 && a[2] <= h), where + 'a text leaves the paper');
        const m = calls.filter(([k, a]) => k === 'fillText' && /^[*X<>]$/.test(a[0])).map(([, a]) => a), X = (v) => g.strip[0] + (g.strip[1] - g.strip[0]) * (v - min) / (max - min);
        ok(m.length === rows.length, where + m.length + ' marks for ' + rows.length + ' rows'); marks += m.length;
        // a passing row is a * inside the green, a failing one an X (or < >) outside it
        rows.forEach((q, k) => { const b = q.expected[o], c = m[k]; if (!c) return; ok(q.passed ? !/X/.test(c[0]) : c[0] !== '*', where + 'the mark of row ' + k + ' is ' + c[0]); if (b && /[*X]/.test(c[0])) ok((c[1] >= X(b[0]) - 1e-6 && c[1] <= X(b[1]) + 1e-6) === q.passed, where + 'the mark of row ' + k + ' stands on the wrong side of the edge'); });
      }
    }
  }
  console.log('\nThe print-out (paper.js): ' + n + ' sheets, ' + marks + ' marks, each inside the green exactly when its row passes; sheets ' + low + '–' + high + ' px tall at 13 and 12 px a line');
}

console.log('\nSummary');
console.log('id        rows parts power      par          ★★★/pass/values  wrong   run      unlocks  title');
for (const { lv, r, g, t } of table) console.log(lv.id.padEnd(10) + String(lv.tests.length).padStart(3) + String(r.metrics.parts).padStart(6) + '  ' + A.show(r.metrics.power, 'W').padEnd(10) + (lv.par.parts + ' / ' + A.show(lv.par.power, 'W')).padEnd(14) + (g.three + ' / ' + g.pass + ' / ' + g.n).padEnd(16) + ' ' + String(lv.wrong.length).padStart(4) + (t.toFixed(2) + ' ms').padStart(10) + '   ' + String(lv.unlocks || '-').padEnd(8) + ' ' + lv.title);
console.log(failures ? '\n' + failures + ' of ' + count + ' check(s) failed' : '\nall checks passed (' + count + ')');
process.exit(failures ? 1 : 0);
