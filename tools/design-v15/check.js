/* Design v1.5 feasibility check: every proposed main level of tier 5 (时序与存储器, seq-1 … seq-7) in the
 * sequential engine of docs/DESIGN-v15-seq.md §3 (engine.js, which follows the spec), with the real LIB.
 *   node tools/design-v15/check.js           (exit code 1 when a check fails)
 * Engine: a few circuits whose behaviour the spec fixes (power-on X, oscillation, a clock and data changing at the
 * same instant, the hold rule for pulses, S = R = 1, order independence).
 * Parts: LIB numbers = the NAND build (nand.js) under the delay rule; the build passes the level that unlocks the
 * part; the part alone (one chip wired to the switches and lamps) passes that level; the alternative builds the
 * design names pass.
 * Levels: the steps agree with an independent spec; at most 32 steps; the clock rule; the reference passes (three
 * stars) in three element orders with identical outputs; every wrong circuit fails; the extra builds earn the stars
 * the design promises; palette, groups, tutorial wires; the parts fit on the 1000 × 600 board; the netlist round
 * trip keeps the circuit passing; hints and goal follow CONTRACT §6; time of a whole run. */
'use strict';
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'src');
require(path.join(SRC, 'logic.js'));
require(path.join(SRC, 'levels.js'));
const SPICE = globalThis.SPICE;
const { MAIN } = require('./levels-v15.js')(SPICE);
const E = require('./engine.js')(SPICE);
const { B } = require('./nand.js')(SPICE);
const { PARTS } = require('./parts.js');
const { comp, circuit } = SPICE._lv;

let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };
const ok = (cond, msg) => { if (!cond) fail(msg); return cond; };
const LIB = SPICE.LIB;

/* ---------------------------------------------------------------- independent specs of the steps */
const val = (v, names) => names.reduce((s, n) => s * 2 + v[n], 0);
const D4 = ['D3', 'D2', 'D1', 'D0'], Q4 = ['Q3', 'Q2', 'Q1', 'Q0'], B4 = ['B3', 'B2', 'B1', 'B0'];
const DI = ['DI3', 'DI2', 'DI1', 'DI0'], DO = ['DO3', 'DO2', 'DO1', 'DO0'];
const word = (names, x) => { const r = {}; names.forEach((n, i) => { r[n] = x == null ? null : (x >> (names.length - 1 - i)) & 1; }); return r; };
// each spec: (steps of inputs) -> expected outputs per step; null = not known yet
const SPEC = {
  'seq-1': (S) => { let q = null; return S.map((v) => { if (v.S) q = 1; else if (v.R) q = 0; return { Q: q, QN: q == null ? null : 1 - q }; }); },
  'seq-2': (S) => { let q = null; return S.map((v) => { if (v.E) q = v.D; return { Q: q }; }); },
  'seq-3': (S) => { let q = null; return S.map((v, k) => { if (k && S[k - 1].CLK === 0 && v.CLK === 1) q = v.D; return { Q: q }; }); },
  'seq-4': (S) => { let q = null; return S.map((v, k) => { if (k && !S[k - 1].CLK && v.CLK && v.LD) q = val(v, D4); return word(Q4, q); }); },
  'seq-5': (S) => {
    let q = null;
    return S.map((v, k) => { if (k && !S[k - 1].CLK && v.CLK) q = v.LD ? val(v, D4) : q == null ? null : (q + 1) % 16; return word(Q4, q); });
  },
  'seq-6': (S) => {
    const m = [null, null];
    return S.map((v, k) => { if (k && !S[k - 1].CLK && v.CLK && v.WE) m[v.A] = val(v, DI); return word(DO, m[v.A]); });
  },
  'seq-7': (S) => {
    let q = null;
    return S.map((v, k) => {
      if (k && !S[k - 1].CLK && v.CLK) {
        const b = val(v, B4), f = v.F1 * 2 + v.F0;
        if (v.LD) q = b;
        else if (v.EN && q != null) q = f === 0 ? q & b : f === 1 ? q | b : f === 2 ? (q + b) % 16 : (q - b + 16) % 16;
      }
      return Object.assign(word(Q4, q), { Z: q == null ? null : +(q === 0) });
    });
  },
};

/* ---------------------------------------------------------------- board geometry (CONTRACT §2, §7), as v1.4 */
const W = 1000, H = 600;
const rectAt = (c) => { const r = SPICE.partGeom(c.type).rect; return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]]; };
const gap = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
function layoutCheck(lv, circ) {
  const fixed = SPICE.levelFixedComps(lv).map(rectAt);
  const mine = circ.comps.map((c) => ({ id: c.id, r: rectAt(c) }));
  let minPart = Infinity, minIo = Infinity;
  for (const p of mine) {
    ok(p.r[0] >= 20 && p.r[1] >= 20 && p.r[2] <= W - 20 && p.r[3] <= H - 20, lv.id + ': ' + p.id + ' leaves the board (' + p.r + ')');
    for (const f of fixed) minIo = Math.min(minIo, gap(p.r, f));
    for (const q of mine) if (q !== p) minPart = Math.min(minPart, gap(p.r, q.r));
  }
  ok(minIo >= 20, lv.id + ': a part is ' + minIo + ' units from a switch, lamp or rail (editor keeps 20)');
  ok(minPart >= 20, lv.id + ': two parts are ' + minPart + ' units apart (editor keeps 20)');
  const ins = SPICE.levelFixedComps(lv).filter((c) => c.type === 'IN').map((c) => c.y).sort((a, b) => a - b);
  const outs = SPICE.levelFixedComps(lv).filter((c) => c.type === 'OUT').map((c) => c.y).sort((a, b) => a - b);
  const step = (ys) => ys.slice(1).reduce((m, y, i) => Math.min(m, y - ys[i]), Infinity);
  ok(step(ins) >= 40, lv.id + ': switches closer than 40 units');
  ok(step(outs) >= 42, lv.id + ': lamps closer than 42 units (they would touch)');
  return { minPart, minIo, inStep: step(ins), outStep: step(outs) };
}

/* ---------------------------------------------------------------- text rules (CONTRACT §6), as v1.4 */
const POS = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
function textCheck(lv) {
  ok(Array.isArray(lv.hints) && lv.hints.length === 3, lv.id + ': 3 hints');
  for (const [i, h] of (lv.hints || []).entries()) {
    ok([...h].length <= 100, lv.id + ' hint ' + (i + 1) + ' has ' + [...h].length + ' characters (max 100)');
    ok(!/答案/.test(h), lv.id + ' hint ' + (i + 1) + ': 答案');
    ok(!POS.test(h), lv.id + ' hint ' + (i + 1) + ': a screen-position word');
  }
  for (const s of [lv.goal].concat(lv.hints || [])) ok(!/(\S=\s)|(\s=\S)/.test(s.replace(/\u00A0/g, ' ')), lv.id + ': “=” with a space on one side only: ' + s);
  ok(!/[?:]/.test(lv.goal), lv.id + ': ASCII ? or : in the goal');
  ok(!POS.test(lv.goal), lv.id + ': a screen-position word in the goal');
  ok([...lv.goal].length <= 80, lv.id + ': goal longer than 80 characters');
  for (const t of lv.tutorial || []) ok([...t.text].length <= 60 && !POS.test(t.text), lv.id + ': tutorial bubble too long or with a position word: ' + t.text);
  ok(typeof lv.fact === 'string' && [...lv.fact].length <= 120, lv.id + ': fact missing or longer than 120 characters');
}

/* ---------------------------------------------------------------- helpers */
const outsOf = (r) => JSON.stringify(r.rows.map((x) => x.actual));
const starsOf = (m, par) => { const le = (a, b) => b == null || (a != null && a <= b); return 1 + Number(le(m.cost, par.cost)) + Number(le(m.delay, par.delay)); };
const pinsOf = (t) => ({ ins: LIB[t].pins.filter((p) => p.dir === 'in').map((p) => p.name), outs: LIB[t].pins.filter((p) => p.dir === 'out').map((p) => p.name) });
const adhoc = (base, tests, extra) => Object.assign({}, base, { id: base.id + '~t', palette: null, tests }, extra || {});
const ms = (f) => { const t = []; for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); f(); t.push(Number(process.hrtime.bigint() - t0) / 1e6); } return t.sort((a, b) => a - b)[1]; };

/* ---------------------------------------------------------------- engine behaviour the spec fixes */
console.log('Engine: behaviour fixed by §3');
{
  const s3 = MAIN.find((l) => l.id === 'seq-3');
  const s1 = MAIN.find((l) => l.id === 'seq-1');
  // 1. power-on: a latch with S = R = 0 is X (the SR part and the two-NOR build)
  {
    const lv = adhoc(s1, [{ inputs: { S: 0, R: 0 }, expected: { Q: null, QN: null } }]);
    const a = E.runSteps(lv, s1.solution).rows[0].actual;
    const b = E.runSteps(lv, circuit([comp('X1', 'SR', 500, 300)], ['IN:S.P-X1.S', 'IN:R.P-X1.R', 'X1.Q-OUT:Q.P', 'X1.QN-OUT:QN.P'])).rows[0].actual;
    ok(a.Q === 'X' && a.QN === 'X' && b.Q === 'X' && b.QN === 'X', 'power-on latch is not X: ' + JSON.stringify([a, b]));
    console.log('  power-on: two-NOR latch Q=' + a.Q + ' QN=' + a.QN + ', SR part Q=' + b.Q + ' QN=' + b.QN);
  }
  // 2. a loop that never gets a value stays X (a NOT feeding itself: X is a fixed point, no warning); a NAND
  //    feeding itself oscillates once D = 1: X and the warning after the time limit, and it recovers when D = 0
  {
    const lv = adhoc(s3, [0, 1, 0].map((d) => ({ inputs: { D: d, CLK: 0 }, expected: { Q: null } })));
    const self = circuit([comp('X1', 'NOT', 300, 300)], ['X1.Y-X1.A', 'X1.Y-OUT:Q.P']);
    const r0 = E.runSteps(lv, self);
    ok(r0.rows.every((x) => x.actual.Q === 'X' && x.warnings.length === 0), 'NOT loop: ' + JSON.stringify(r0.rows.map((x) => x.actual)));
    const ring = circuit([comp('X1', 'NAND', 300, 300)], ['IN:D.P-X1.A', 'X1.Y-X1.B', 'X1.Y-OUT:Q.P']);
    const r = E.runSteps(lv, ring);
    const q = r.rows.map((x) => x.actual.Q);
    ok(q[0] === 1 && q[1] === 'X' && q[2] === 1 && r.rows[1].warnings.includes('oscillation'), 'NAND ring: ' + JSON.stringify(q));
    console.log('  NOT feeding itself: Q=' + r0.rows[0].actual.Q + ' (no warning); NAND(D, itself): D=0 -> ' + q[0] + ', D=1 -> ' + q[1] + ' [' + r.rows[1].warnings.join(', ') + '], D=0 -> ' + q[2]);
  }
  // 3. D and CLK on the same switch: the flip-flop samples data that changes at the edge itself -> X
  {
    const lv = adhoc(s3, [{ inputs: { D: 0, CLK: 0 }, expected: { Q: null } }, { inputs: { D: 0, CLK: 1 }, expected: { Q: null } }]);
    const race = circuit([comp('X1', 'DFF', 500, 300)], ['IN:CLK.P-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P']);
    const r = E.runSteps(lv, race);
    ok(r.rows[1].actual.Q === 'X', 'same-instant race: Q = ' + r.rows[1].actual.Q);
    // the same with one NOT of delay before D: D changes 1 later than CLK -> the old value (0 -> NOT = 1, sampled 1)
    const late = circuit([comp('X1', 'DFF', 500, 300), comp('X2', 'NOT', 300, 200)], ['IN:CLK.P-X2.A', 'X2.Y-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P']);
    const r2 = E.runSteps(lv, late);
    ok(r2.rows[1].actual.Q === 1, 'data one delay late: Q = ' + r2.rows[1].actual.Q);
    console.log('  D wired to CLK: Q=' + r.rows[1].actual.Q + '; through a NOT (one delay later): Q=' + r2.rows[1].actual.Q);
  }
  // 4. transport delay and the hold rule: CLK AND 非CLK makes a pulse one NOT-delay wide; a DFF clocked by it does
  //    not hold the clock for its delay (6): X and a warning. Seven NOT make the pulse 7 wide: the DFF takes D.
  {
    const lv = adhoc(s3, [{ inputs: { D: 1, CLK: 0 }, expected: { Q: null } }, { inputs: { D: 1, CLK: 1 }, expected: { Q: 1 } }]);
    const pulse = (n) => {
      const comps = [comp('X1', 'DFF', 760, 300), comp('X2', 'AND', 600, 300)];
      const wires = ['IN:CLK.P-X2.A', 'X2.Y-X1.CLK', 'IN:D.P-X1.D', 'X1.Q-OUT:Q.P'];
      let src = 'IN:CLK.P';
      for (let i = 0; i < n; i++) { const id = 'X' + (3 + i); comps.push(comp(id, 'NOT', 200 + 50 * i, 450)); wires.push(src + '-' + id + '.A'); src = id + '.Y'; }
      wires.push(src + '-X2.B');
      return circuit(comps, wires);
    };
    const r1 = E.runSteps(lv, pulse(1)), r7 = E.runSteps(lv, pulse(7));
    ok(r1.rows[1].actual.Q === 'X' && r1.rows[1].warnings.some((w) => /too short/.test(w)), 'short clock pulse: Q = ' + r1.rows[1].actual.Q);
    ok(r7.rows[1].actual.Q === 1, 'long clock pulse: Q = ' + r7.rows[1].actual.Q);
    console.log('  CLK AND 非CLK as a clock: a pulse 1 wide gives Q=' + r1.rows[1].actual.Q + ' [' + r1.rows[1].warnings.join(', ') + '], 7 wide Q=' + r7.rows[1].actual.Q);
  }
  // also a D latch: E pulse 1 wide (CLK AND 非CLK) -> X; and an S pulse 1 wide on an SR -> X
  {
    const s2 = MAIN.find((l) => l.id === 'seq-2');
    const lv = adhoc(s2, [{ inputs: { D: 1, E: 0 }, expected: { Q: null } }, { inputs: { D: 1, E: 1 }, expected: { Q: null } }]);
    const c = circuit([comp('X1', 'DLATCH', 700, 300), comp('X2', 'AND', 520, 300), comp('X3', 'NOT', 300, 450)],
      ['IN:E.P-X2.A', 'IN:E.P-X3.A', 'X3.Y-X2.B', 'X2.Y-X1.E', 'IN:D.P-X1.D', 'X1.Q-OUT:Q.P']);
    const q = E.runSteps(lv, c).rows[1].actual.Q;
    ok(q === 'X', 'latch with a 1-wide E pulse: Q = ' + q);
    console.log('  D latch opened by a pulse 1 wide: Q=' + q);
  }
  // 5. level parts: S and R both 1 -> X; a D latch whose D changes at the same instant as E falls -> X, and one
  //    delay later -> the old D
  {
    const s2 = MAIN.find((l) => l.id === 'seq-2');
    const lv = adhoc(s1, [{ inputs: { S: 1, R: 0 }, expected: { Q: null, QN: null } }, { inputs: { S: 1, R: 1 }, expected: { Q: null, QN: null } }]);
    const sr = circuit([comp('X1', 'SR', 500, 300)], ['IN:S.P-X1.S', 'IN:R.P-X1.R', 'X1.Q-OUT:Q.P', 'X1.QN-OUT:QN.P']);
    const a = E.runSteps(lv, sr).rows.map((x) => x.actual);
    ok(a[0].Q === 1 && a[1].Q === 'X' && a[1].QN === 'X', 'SR with S = R = 1: ' + JSON.stringify(a));
    const lv2 = adhoc(s2, [{ inputs: { D: 1, E: 1 }, expected: { Q: null } }, { inputs: { D: 0, E: 0 }, expected: { Q: null } }]);
    const same = circuit([comp('X1', 'DLATCH', 500, 300)], ['IN:E.P-X1.D', 'IN:E.P-X1.E', 'X1.Q-OUT:Q.P']);
    const late = circuit([comp('X1', 'DLATCH', 500, 300), comp('X2', 'AND', 300, 200)], ['IN:E.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X1.D', 'IN:E.P-X1.E', 'X1.Q-OUT:Q.P']);
    const q1 = E.runSteps(lv2, same).rows.map((x) => x.actual.Q), q2 = E.runSteps(lv2, late).rows.map((x) => x.actual.Q);
    ok(q1[0] === 1 && q1[1] === 'X' && q2[1] === 1, 'D latch race: ' + JSON.stringify([q1, q2]));
    console.log('  SR with S = R = 1: Q=' + a[1].Q + ' QN=' + a[1].QN + '; D latch, D falls with E: Q=' + q1[1] + ', D falls 2 later: Q=' + q2[1]);
  }
}

/* ---------------------------------------------------------------- parts */
console.log('\nParts: LIB numbers vs NAND builds; each build and each part alone passes the level that unlocks it');
for (const t of Object.keys(PARTS)) {
  const L = LIB[t];
  const home = MAIN.find((l) => l.unlocks === t);
  const lv = Object.assign({}, home, { palette: null, id: home.id + '~' + t });
  const build = B[t]();
  const rb = E.runSeq(lv, build);
  const d = E.seqDelay(lv, build, L.clocked ? { from: [L.clock], outsOnly: true } : {}).delay;
  const cd = L.comb ? E.seqDelay(lv, build, { from: L.comb.pins, outsOnly: true }).delay : null;
  ok(rb.passed, t + ': its NAND build fails ' + home.id + ' at step ' + rb.firstFail);
  ok(rb.metrics.cost === L.cost && d === L.delay, t + ': LIB ' + L.cost + '/' + L.delay + ' vs build ' + rb.metrics.cost + '/' + d);
  if (L.comb) ok(cd === L.comb.delay, t + ': comb delay ' + L.comb.delay + ' vs build ' + cd);
  // non-NAND parts in the build: only NAND, NOT, AND and the chips of earlier levels
  ok(build.comps.every((c) => ['NAND', 'NOT', 'AND', 'DFF'].includes(c.type)), t + ': build uses ' + [...new Set(build.comps.map((c) => c.type))]);
  const { ins, outs } = pinsOf(t);
  ok(JSON.stringify(ins) === JSON.stringify(home.inputs) && JSON.stringify(outs) === JSON.stringify(home.outputs), t + ': pins are not the IO of ' + home.id);
  const alone = circuit([comp('X1', t, 500, 300)], ins.map((p) => 'IN:' + p + '.P-X1.' + p).concat(outs.map((p) => 'X1.' + p + '-OUT:' + p + '.P')));
  const ra = E.runSeq(lv, alone);
  ok(ra.passed, t + ': the part alone fails ' + home.id + ' at step ' + ra.firstFail);
  const g = SPICE.partGeom(t).rect;
  console.log('  ' + t.padEnd(6) + ' cost ' + String(L.cost).padStart(3) + ', delay ' + String(L.delay).padStart(2) + (L.comb ? ' (A->DO ' + L.comb.delay + ')' : '') +
    '  = build ' + rb.metrics.cost + '/' + d + ', build passes ' + rb.passed + ', part alone passes ' + ra.passed + ', ' + (g[2] - g[0]) + ' x ' + (g[3] - g[1]) + ' units, = ' + home.id);
}
// the alternative builds the design names
for (const [t, flag, name, cost] of [['DLATCH', true, 'five-NAND gated latch (r = NAND(非D, E))', 5], ['DFF', true, 'master-slave of two five-NAND latches', 10]]) {
  const home = MAIN.find((l) => l.unlocks === t);
  const lv = Object.assign({}, home, { palette: null, id: home.id + '~alt' });
  const r = E.runSeq(lv, B[t](flag));
  ok(r.passed && r.metrics.cost === cost, t + ' ' + name + ': passes ' + r.passed + ', cost ' + r.metrics.cost);
  console.log('  ' + t + ' alternative, ' + name + ': passes ' + r.passed + ', cost ' + r.metrics.cost);
}

/* ---------------------------------------------------------------- levels */
const table = [];
for (const lv of MAIN) {
  console.log('\n' + lv.id + ' ' + lv.title + '  (' + lv.inputs.length + ' in, ' + lv.outputs.length + ' out, ' + lv.tests.length + ' steps)');
  // steps: spec, length, clock rule, a change per step
  const S = lv.tests.map((t) => t.inputs);
  const spec = SPEC[lv.id](S);
  const bad = lv.tests.filter((t, k) => JSON.stringify(lv.outputs.map((o) => t.expected[o])) !== JSON.stringify(lv.outputs.map((o) => spec[k][o])));
  ok(bad.length === 0, lv.id + ': ' + bad.length + ' steps disagree with the independent spec');
  ok(lv.tests.length <= 32, lv.id + ': more than 32 steps');
  ok(lv.sequence === true, lv.id + ': not a sequence level');
  for (let k = 0; k < S.length; k++) {
    ok(lv.inputs.every((n) => S[k][n] === 0 || S[k][n] === 1), lv.id + ' step ' + k + ': an input is not 0/1');
    if (k === 0) { ok(lv.clocks.every((c) => S[0][c] === 0), lv.id + ': a clock is 1 at power-on'); continue; }
    const changed = lv.inputs.filter((n) => S[k][n] !== S[k - 1][n]);
    ok(changed.length >= 1, lv.id + ' step ' + k + ': nothing changes');
    if (changed.some((n) => lv.clocks.includes(n))) ok(changed.length === 1, lv.id + ' step ' + k + ': a clock changes together with ' + changed.join(' '));
  }
  const nulls = lv.tests.reduce((a, t) => a + Object.values(t.expected).filter((x) => x == null).length, 0);
  const rises = S.filter((v, k) => k && lv.clocks.some((c) => !S[k - 1][c] && v[c])).length;
  // reference, three orders
  const res = E.runSeq(lv, lv.solution);
  const m = res.metrics;
  ok(res.passed, lv.id + ': the reference fails at step ' + res.firstFail + ' ' + res.errors.join('; ') + (res.firstFail >= 0 ? ' ' + JSON.stringify(res.rows[res.firstFail].actual) : ''));
  ok(m.delay != null, lv.id + ': the reference has no delay');
  const warn = new Set(); res.rows.forEach((r) => r.warnings.forEach((w) => warn.add(w)));
  ok(warn.size === 0, lv.id + ': the reference runs with warnings: ' + [...warn].join(' | '));
  const base = outsOf(res);
  const orders = ['reverse', 7, 20251225];
  const same = orders.every((o) => outsOf(E.runSteps(lv, lv.solution, { order: o })) === base);
  ok(same, lv.id + ': the reference depends on the order of the parts');
  console.log('  steps: ' + lv.tests.length + ' (' + rises + ' rising clock edges, ' + nulls + ' outputs not checked), spec agrees: ' + (bad.length === 0));
  console.log('  reference: passes ' + res.passed + ', parts ' + m.parts + ', cost ' + m.cost + ', delay ' + m.delay + ', wires ' + lv.solution.wires.length + '; same outputs in 3 other part orders: ' + same);
  // wrongs: fail, in every order
  for (const w of lv.wrong) {
    const r = E.runSeq(lv, w.circuit);
    const r2 = E.runSteps(lv, w.circuit, { order: 'reverse' });
    ok(!r.passed, lv.id + ': wrong circuit passes: ' + w.why);
    ok(outsOf(r2) === outsOf(r), lv.id + ': wrong circuit depends on the part order: ' + w.why);
    const st = r.rows[r.firstFail];
    const shown = st ? st.bad.map((o) => o + '=' + st.actual[o] + '≠' + st.expected[o]).join(' ') : r.errors.join('; ');
    console.log('    wrong “' + w.why + '”: fails at step ' + r.firstFail + ' (' + shown + ')' + (st && st.warnings.length ? ' [' + st.warnings.join(', ') + ']' : ''));
  }
  // extras
  for (const x of lv.extras || []) {
    const r = E.runSeq(lv, x.circuit);
    ok(r.passed, lv.id + ': extra build “' + x.name + '” fails at step ' + r.firstFail);
    const stars = r.passed ? starsOf(r.metrics, m) : 0;
    if (x.stars != null) ok(stars === x.stars, lv.id + ': “' + x.name + '” should earn ' + x.stars + ' star(s), earns ' + stars);
    console.log('    extra “' + x.name + '”: passes ' + r.passed + ', parts ' + r.metrics.parts + ', cost ' + r.metrics.cost + ', delay ' + r.metrics.delay + ' -> ' + stars + ' star(s)');
  }
  // palette, groups, unlocks, tutorial
  for (const c of lv.solution.comps) ok(lv.palette.includes(c.type), lv.id + ': reference uses ' + c.type + ' outside the palette');
  const owned = new Set(['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'MUX', 'HA', 'FA', 'ADD4', 'SUB4', 'MUL2', 'ALU1', 'ALU4', 'CMP4'].concat(MAIN.filter((p) => p.num < lv.num).map((p) => p.unlocks)));
  for (const t of lv.palette) ok(owned.has(t) && LIB[t], lv.id + ': palette has ' + t + ', not owned yet');
  for (const g of lv.groups || []) for (const b of g.bits) ok(lv.inputs.includes(b) || lv.outputs.includes(b), lv.id + ': group ' + g.name + ' names ' + b);
  for (const c of lv.clocks) ok(lv.inputs.includes(c), lv.id + ': clock ' + c + ' is not an input');
  ok(LIB[lv.unlocks] && LIB[lv.unlocks]._v15, lv.id + ': unlocks ' + lv.unlocks);
  const wstr = lv.solution.wires.map((w) => w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin);
  for (const t of lv.tutorial || []) if (/^wire:/.test(t.until)) ok(wstr.includes(t.until.slice(5)), lv.id + ': tutorial asks for a wire the reference does not have: ' + t.until);
  // layout, netlist
  const Lc = layoutCheck(lv, lv.solution);
  for (const x of (lv.extras || []).concat(lv.wrong)) layoutCheck(lv, x.circuit);
  console.log('  board: parts >= ' + Lc.minPart + ' apart, >= ' + Lc.minIo + ' from switches/lamps; switch pitch ' + Lc.inStep + ', lamp pitch ' + Lc.outStep);
  const nl = SPICE.toNetlist(lv, lv.solution);
  const p = SPICE.parseNetlist(lv, nl.body, lv.solution);
  ok(p.errors.length === 0, lv.id + ': netlist parse errors ' + JSON.stringify(p.errors));
  const rt = p.circuit ? E.runSeq(lv, p.circuit) : null;
  ok(rt && rt.passed && rt.metrics.cost === m.cost && rt.metrics.delay === m.delay, lv.id + ': the netlist round trip fails or changes the metrics');
  const longest = Math.max(...nl.body.split('\n').map((s) => s.length));
  console.log('  netlist: ' + nl.body.split('\n').length + ' lines, longest ' + longest + ' characters; round trip passes ' + !!(rt && rt.passed));
  textCheck(lv);
  const t = ms(() => E.runSeq(lv, lv.solution));
  ok(t < 250, lv.id + ': a run takes ' + t.toFixed(0) + ' ms');
  console.log('  one run (all steps + metrics): ' + t.toFixed(1) + ' ms');
  table.push({ id: lv.id, title: lv.title, ins: lv.inputs.length, outs: lv.outputs.length, n: lv.tests.length, parts: m.parts, cost: m.cost, delay: m.delay, wires: lv.solution.wires.length, unlocks: lv.unlocks, t });
}

console.log('\nSummary');
console.log('id      in out steps parts cost delay wires unlocks   run');
for (const r of table) console.log(r.id.padEnd(7), String(r.ins).padStart(2), String(r.outs).padStart(3), String(r.n).padStart(5), String(r.parts).padStart(5), String(r.cost).padStart(4), String(r.delay).padStart(5), String(r.wires).padStart(5), ' ' + r.unlocks.padEnd(7), (r.t.toFixed(1) + ' ms').padStart(8), ' ' + r.title);
console.log(failures ? '\n' + failures + ' check(s) failed' : '\nall checks passed');
process.exit(failures ? 1 : 0);
