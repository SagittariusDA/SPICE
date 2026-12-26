'use strict';
// v1.5 engine work (docs/DESIGN-v15-seq.md §3): E1 the sequential engine and runLevel for sequence levels,
// E2 the seven parts with memory, E3 seqDelay, E4 the netlist header. The design's own simulator
// (tools/design-v15/engine.js) is the reference: the shipped engine must give the same nets and states.
// Run: node --test tests/engine-v15.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { MAIN } = require('../tools/design-v15/levels-v15.js')(SPICE);
const REF = require('../tools/design-v15/engine.js')(SPICE);
const { B } = require('../tools/design-v15/nand.js')(SPICE);
const { PARTS } = require('../tools/design-v15/parts.js');
const { comp, circuit } = SPICE._lv;
const Q = SPICE.seq;
const LIB = SPICE.LIB;
const lvOf = (id) => MAIN.find((l) => l.id === id);
const adhoc = (base, tests, extra) => Object.assign({}, base, { id: base.id + '~t', palette: null, solution: null, tests }, extra || {});
const outs = (r) => r.rows.map((x) => x.actual);
const kinds = (row) => row.state.notes.map((n) => n.kind);
const snap = (st) => JSON.stringify([st.v, st.s, st.clk]);
const circuitsOf = (lv) => [['reference', lv.solution]]
  .concat(lv.wrong.map((w) => ['wrong: ' + w.why, w.circuit]), (lv.extras || []).map((x) => ['extra: ' + x.name, x.circuit]));
// the design's table (§0): parts / cost / delay of every reference
const PAR = { 'seq-1': [2, 8, 6], 'seq-2': [4, 9, 6], 'seq-3': [3, 9, 9], 'seq-4': [8, 48, 9], 'seq-5': [9, 76, 18], 'seq-6': [9, 111, 9], 'seq-7': [10, 178, 31] };
const best = (f, n) => { let m = Infinity; for (let k = 0; k < (n || 9); k++) { const t0 = process.hrtime.bigint(); f(); m = Math.min(m, Number(process.hrtime.bigint() - t0) / 1e6); } return m; };

/* ---------------------------------------------------------------------------
 * E1: behaviour the spec fixes (the engine section of tools/design-v15/check.js, through SPICE.runLevel)
 * ------------------------------------------------------------------------- */
describe('E1: behaviour fixed by the spec (§3.2)', () => {
  const s1 = lvOf('seq-1'), s2 = lvOf('seq-2'), s3 = lvOf('seq-3');
  const srAlone = circuit([comp('X1', 'SR', 500, 300)], ['IN:S.P-X1.S', 'IN:R.P-X1.R', 'X1.Q-OUT:Q.P', 'X1.QN-OUT:QN.P']);

  it('power-on: a latch with S = R = 0 is X (the two-NOR build and the SR part)', () => {
    const lv = adhoc(s1, [{ inputs: { S: 0, R: 0 }, expected: { Q: null, QN: null } }]);
    assert.deepEqual(SPICE.runLevel(lv, s1.solution).rows[0].actual, { Q: 'X', QN: 'X' });
    assert.deepEqual(SPICE.runLevel(lv, srAlone).rows[0].actual, { Q: 'X', QN: 'X' });
  });

  it('a NOT feeding itself is X without a warning; NAND(D, itself) oscillates at D = 1 and recovers at D = 0', () => {
    const lv = adhoc(s3, [0, 1, 0].map((d) => ({ inputs: { D: d, CLK: 0 }, expected: { Q: null } })));
    const self = circuit([comp('X1', 'NOT', 300, 300)], ['X1.Y-X1.A', 'X1.Y-OUT:Q.P']);
    const r0 = SPICE.runLevel(lv, self);
    assert.ok(r0.rows.every((x) => x.actual.Q === 'X' && x.state.warnings.length === 0 && !x.state.oscillated));
    const ring = circuit([comp('X1', 'NAND', 300, 300)], ['IN:D.P-X1.A', 'X1.Y-X1.B', 'X1.Y-OUT:Q.P']);
    const r = SPICE.runLevel(lv, ring);
    assert.deepEqual(outs(r).map((a) => a.Q), [1, 'X', 1]);
    assert.deepEqual(r.rows.map((x) => x.state.oscillated), [false, true, false]);
    assert.deepEqual(kinds(r.rows[1]), ['osc']);
    assert.deepEqual(r.rows[1].state.warnings, ['电路在振荡：Q 的值一直在变，停不下来，先按未知处理。']);
    assert.deepEqual(r.rows[1].sim.warnings, r.rows[1].state.warnings);
    assert.equal(r.rows[1].sim.oscillated, true);
    assert.equal(r.rows[1].sim.ok, true, 'an oscillating step is judged by its lamps, like any other');
  });

  it('D wired to CLK reads X; one NOT later it is the old value', () => {
    const lv = adhoc(s3, [{ inputs: { D: 0, CLK: 0 }, expected: { Q: null } }, { inputs: { D: 0, CLK: 1 }, expected: { Q: null } }]);
    const race = circuit([comp('X1', 'DFF', 500, 300)], ['IN:CLK.P-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P']);
    assert.equal(SPICE.runLevel(lv, race).rows[1].actual.Q, 'X');
    const late = circuit([comp('X1', 'DFF', 500, 300), comp('X2', 'NOT', 300, 200)], ['IN:CLK.P-X2.A', 'X2.Y-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P']);
    assert.equal(SPICE.runLevel(lv, late).rows[1].actual.Q, 1);
  });

  it('hold rule: a clock pulse 1 wide gives X and a warning, 7 wide is taken', () => {
    const lv = adhoc(s3, [{ inputs: { D: 1, CLK: 0 }, expected: { Q: null } }, { inputs: { D: 1, CLK: 1 }, expected: { Q: 1 } }]);
    const pulse = (n) => {
      const comps = [comp('X1', 'DFF', 760, 300), comp('X2', 'AND', 600, 300)];
      const wires = ['IN:CLK.P-X2.A', 'X2.Y-X1.CLK', 'IN:D.P-X1.D', 'X1.Q-OUT:Q.P'];
      let src = 'IN:CLK.P';
      for (let i = 0; i < n; i++) { const id = 'X' + (3 + i); comps.push(comp(id, 'NOT', 200 + 50 * i, 450)); wires.push(src + '-' + id + '.A'); src = id + '.Y'; }
      wires.push(src + '-X2.B');
      return circuit(comps, wires);
    };
    const r1 = SPICE.runLevel(lv, pulse(1)), r7 = SPICE.runLevel(lv, pulse(7));
    assert.equal(r1.rows[1].actual.Q, 'X');
    assert.deepEqual(r1.rows[1].state.notes, [{ kind: 'narrow', id: 'X1' }]);
    assert.deepEqual(r1.rows[1].state.warnings, ['X1 的时钟脉冲太短，数据来不及存进去，所以结果未知。']);
    assert.equal(r1.rows[1].message, '第 1 步：Q 应为 1，实际是 ?（未知）');
    assert.equal(r7.rows[1].actual.Q, 1);
    assert.deepEqual(r7.rows[1].state.warnings, []);
    assert.equal(r7.passed, true);
  });

  it('a D latch opened by a pulse 1 wide is X, and says that its inputs did not hold', () => {
    const lv = adhoc(s2, [{ inputs: { D: 1, E: 0 }, expected: { Q: null } }, { inputs: { D: 1, E: 1 }, expected: { Q: null } }]);
    const c = circuit([comp('X1', 'DLATCH', 700, 300), comp('X2', 'AND', 520, 300), comp('X3', 'NOT', 300, 450)],
      ['IN:E.P-X2.A', 'IN:E.P-X3.A', 'X3.Y-X2.B', 'X2.Y-X1.E', 'IN:D.P-X1.D', 'X1.Q-OUT:Q.P']);
    const r = SPICE.runLevel(lv, c);
    assert.equal(r.rows[1].actual.Q, 'X');
    // the latch was X before, so nothing was lost: no warning in the power-on step, none here either
    assert.deepEqual(r.rows[0].state.warnings, []);
    // … but once it holds a value, the same pulse loses it and says so
    const lv2 = adhoc(s2, [{ D: 0, E: 0 }, { D: 0, E: 1 }, { D: 0, E: 0 }, { D: 1, E: 0 }, { D: 1, E: 1 }].map((i) => ({ inputs: i, expected: { Q: null } })));
    const direct = circuit([comp('X1', 'DLATCH', 700, 300), comp('X2', 'AND', 520, 300), comp('X3', 'NOT', 300, 450), comp('X4', 'OR', 520, 450), comp('X5', 'NOT', 300, 200), comp('X6', 'AND', 400, 100)],
      // E reaches the latch through X4 = (E 且 非D) 或 (E 且 非E): wide while D = 0, a 1-wide pulse while D = 1
      ['IN:D.P-X5.A', 'IN:E.P-X6.A', 'X5.Y-X6.B', 'IN:E.P-X2.A', 'IN:E.P-X3.A', 'X3.Y-X2.B', 'X6.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X1.E', 'IN:D.P-X1.D', 'X1.Q-OUT:Q.P']);
    const r2 = SPICE.runLevel(lv2, direct);
    assert.deepEqual(outs(r2).map((a) => a.Q), ['X', 0, 0, 0, 'X']);
    assert.deepEqual(r2.rows[4].state.warnings, ['X1 的输入还没稳定就又变了，电路来不及看清，所以结果未知。']);
  });

  it('SR with S = R = 1 is X; a D latch whose D falls with E is X, two later it holds the old D', () => {
    const lv = adhoc(s1, [{ inputs: { S: 1, R: 0 }, expected: { Q: null, QN: null } }, { inputs: { S: 1, R: 1 }, expected: { Q: null, QN: null } }]);
    const a = outs(SPICE.runLevel(lv, srAlone));
    assert.deepEqual(a, [{ Q: 1, QN: 0 }, { Q: 'X', QN: 'X' }]);
    const lv2 = adhoc(s2, [{ inputs: { D: 1, E: 1 }, expected: { Q: null } }, { inputs: { D: 0, E: 0 }, expected: { Q: null } }]);
    const same = circuit([comp('X1', 'DLATCH', 500, 300)], ['IN:E.P-X1.D', 'IN:E.P-X1.E', 'X1.Q-OUT:Q.P']);
    const late = circuit([comp('X1', 'DLATCH', 500, 300), comp('X2', 'AND', 300, 200)], ['IN:E.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X1.D', 'IN:E.P-X1.E', 'X1.Q-OUT:Q.P']);
    assert.deepEqual(outs(SPICE.runLevel(lv2, same)).map((x) => x.Q), [1, 'X']);
    assert.deepEqual(outs(SPICE.runLevel(lv2, late)).map((x) => x.Q), [1, 1]);
  });

  it('S rising as R falls gives Q = 1; S and R let go together give X', () => {
    const lv = adhoc(s1, [{ S: 0, R: 1 }, { S: 1, R: 0 }, { S: 1, R: 1 }, { S: 0, R: 0 }].map((i) => ({ inputs: i, expected: { Q: null, QN: null } })));
    assert.deepEqual(outs(SPICE.runLevel(lv, srAlone)).map((x) => x.Q), [0, 1, 'X', 'X']);
  });

  it('an uncertain clock edge (X -> 1) on a part that holds a number: X and a warning', () => {
    // CLK2 = the output of an SR that goes X (S = R = 1) and then 1 (R let go)
    const lv = adhoc(lvOf('seq-3'), [{ D: 0, CLK: 0, S: 0, R: 1 }, { D: 0, CLK: 1, S: 0, R: 1 }, { D: 1, CLK: 0, S: 0, R: 1 }, { D: 1, CLK: 0, S: 1, R: 1 }, { D: 1, CLK: 0, S: 1, R: 0 }]
      .map((i) => ({ inputs: i, expected: { Q: null } })), { inputs: ['D', 'CLK', 'S', 'R'] });
    const c = circuit([comp('X1', 'DFF', 700, 300), comp('X2', 'SR', 400, 450), comp('X3', 'OR', 560, 380)],
      ['IN:D.P-X1.D', 'IN:S.P-X2.S', 'IN:R.P-X2.R', 'IN:CLK.P-X3.A', 'X2.Q-X3.B', 'X3.Y-X1.CLK', 'X1.Q-OUT:Q.P']);
    const r = SPICE.runLevel(lv, c);
    assert.deepEqual(outs(r).map((x) => x.Q), ['X', 0, 0, 'X', 'X']);
    assert.deepEqual(r.rows[3].state.warnings, ['X1 的时钟信号现在不确定（?），存进去的数先按未知处理。']);
  });

  it('two outputs on one net: every step fails with the conflict message, and the board still gets a view', () => {
    const lv = adhoc(s2, [{ inputs: { D: 1, E: 1 }, expected: { Q: 1 } }]);
    const c = circuit([comp('X1', 'NOT', 400, 200), comp('X2', 'NOT', 400, 400)], ['IN:D.P-X1.A', 'IN:E.P-X2.A', 'X1.Y-OUT:Q.P', 'X2.Y-OUT:Q.P']);
    const r = SPICE.runLevel(lv, c);
    assert.equal(r.passed, false);
    assert.match(r.rows[0].message, /两个输出接在了一起.*都接到了节点/);
    assert.equal(r.rows[0].sim.ok, false);
    assert.equal(r.rows[0].sim.status, 'conflict');
    assert.equal(r.rows[0].actual.Q, 'X');
  });
});

/* ---------------------------------------------------------------------------
 * E2: the parts
 * ------------------------------------------------------------------------- */
describe('E2: the seven parts with memory', () => {
  it('pins, kind, cost, delay, name and desc are exactly the design\'s (tools/design-v15/parts.js)', () => {
    assert.deepEqual(Object.keys(PARTS), ['SR', 'DLATCH', 'DFF', 'REG4', 'CNT4', 'RAM2', 'ACC']);
    for (const [t, p] of Object.entries(PARTS)) {
      const L = LIB[t];
      assert.ok(L, t);
      assert.equal(L.mode, 'gate');
      assert.deepEqual(L.pins, p.ins.map((n) => ({ name: n, dir: 'in' })).concat(p.outs.map((n) => ({ name: n, dir: 'out' }))), t);
      assert.deepEqual([L.name, L.short, L.desc, L.cost, L.delay, L.state], [p.name, t, p.desc, p.cost, p.delay, p.state], t);
      assert.equal(!!L.level, p.kind === 'level', t);
      assert.equal(!!L.clocked, p.kind === 'clocked', t);
      assert.equal(L.clock, p.clock, t);
      assert.deepEqual(L.comb, p.comb || null, t);
      assert.deepEqual(L.eval(p.ins.map(() => 1)), p.outs.map(() => 0), t + ': the combinational engine sees 0');
    }
  });

  it('next and out agree with the design on every 0/1 state and input', () => {
    for (const [t, p] of Object.entries(PARTS)) {
      const L = LIB[t];
      const data = p.ins.filter((n) => n !== p.clock);
      const n = p.state + data.length;
      for (let m = 0; m < (1 << n); m++) {
        const s = Array.from({ length: p.state }, (_, i) => (m >> i) & 1);
        const v = {}; data.forEach((d, i) => { v[d] = (m >> (p.state + i)) & 1; });
        assert.deepEqual(L.next(s.slice(), Object.assign({}, v)), p.next(s.slice(), Object.assign({}, v)), t + ' next ' + m);
        assert.deepEqual(L.out(s.slice(), Object.assign({}, v)), p.out(s.slice(), Object.assign({}, v)), t + ' out ' + m);
      }
    }
  });

  for (const t of Object.keys(PARTS)) {
    it(t + ': the part alone passes its home level; its NAND build passes it at the LIB cost and delay', () => {
      const L = LIB[t];
      const home = MAIN.find((l) => l.unlocks === t);
      const lv = Object.assign({}, home, { palette: null, id: home.id + '~' + t });
      const ins = L.pins.filter((p) => p.dir === 'in').map((p) => p.name), os = L.pins.filter((p) => p.dir === 'out').map((p) => p.name);
      assert.deepEqual([ins, os], [home.inputs, home.outputs]);
      const alone = circuit([comp('X1', t, 500, 300)], ins.map((p) => 'IN:' + p + '.P-X1.' + p).concat(os.map((p) => 'X1.' + p + '-OUT:' + p + '.P')));
      const ra = SPICE.runLevel(lv, alone);
      assert.equal(ra.passed, true, 'alone: step ' + ra.firstFail);
      assert.ok(ra.rows.every((r) => r.state.warnings.length === 0));
      assert.equal(ra.metrics.cost, L.cost);
      const build = B[t]();
      const rb = SPICE.runLevel(lv, build);
      assert.equal(rb.passed, true, 'build: step ' + rb.firstFail);
      assert.equal(rb.metrics.cost, L.cost);
      assert.equal(SPICE._logic.seqDelay(lv, build, L.clocked ? { from: [L.clock], outsOnly: true } : {}).delay, L.delay);
      if (L.comb) assert.equal(SPICE._logic.seqDelay(lv, build, { from: L.comb.pins, outsOnly: true }).delay, L.comb.delay);
    });
  }

  it('the alternative builds of the design pass too (five-NAND latch, master-slave of two)', () => {
    for (const [t, cost] of [['DLATCH', 5], ['DFF', 10]]) {
      const home = MAIN.find((l) => l.unlocks === t);
      const r = SPICE.runLevel(Object.assign({}, home, { palette: null, id: home.id + '~alt' }), B[t](true));
      assert.equal(r.passed, true, t);
      assert.equal(r.metrics.cost, cost, t);
    }
  });

  it('chip sizes fit the board (§3.4), and the editor draws them as chips with the same pins', () => {
    require('../src/editor.js');
    const size = (t) => { const r = SPICE.partGeom(t).rect; return [r[2] - r[0], r[3] - r[1]]; };
    assert.deepEqual(['SR', 'DLATCH', 'DFF', 'REG4', 'CNT4', 'RAM2', 'ACC'].map(size), [[120, 80], [120, 80], [120, 80], [120, 240], [120, 240], [120, 280], [120, 360]]);
    for (const t of Object.keys(PARTS)) assert.equal(SPICE.Editor.geom(t).drawAs, 'CHIP', t);
  });

  it('on a combinational level the old engine is untouched by the new LIB fields (a DFF there reads 0)', () => {
    const lv = { id: 't-c', tier: 'gate', mode: 'gate', inputs: ['A', 'B'], outputs: ['Y'], palette: null, locked: [], lockedWires: [], tests: [{ inputs: { A: 1, B: 1 }, expected: { Y: 0 } }] };
    const c = circuit([comp('X1', 'DFF', 500, 300)], ['IN:A.P-X1.D', 'IN:B.P-X1.CLK', 'X1.Q-OUT:Y.P']);
    const r = SPICE.runLevel(lv, c);
    assert.equal(r.passed, true);
    assert.equal(r.rows[0].step, undefined);
    assert.equal(r.rows[0].state, undefined);
    assert.equal(SPICE.simulate(lv, c, { A: 1, B: 1 }).sequence, undefined);
  });
});

/* ---------------------------------------------------------------------------
 * E1 + E3: every level of the design through the real runLevel
 * ------------------------------------------------------------------------- */
describe('E1/E3: the levels of the design (tools/design-v15/levels-v15.js) in SPICE.runLevel', () => {
  for (const lv of MAIN) {
    it(lv.id + ': the reference passes with three stars at the design\'s par, without warnings', () => {
      const r = SPICE.runLevel(lv, lv.solution);
      assert.equal(r.passed, true, 'fails at step ' + r.firstFail + ': ' + (r.rows[r.firstFail] || {}).message);
      assert.deepEqual(r.errors, []);
      assert.equal(r.firstFail, -1);
      assert.equal(r.stars, 3);
      assert.deepEqual([r.metrics.parts, r.metrics.cost, r.metrics.delay], PAR[lv.id]);
      assert.deepEqual([r.par.parts, r.par.cost, r.par.delay], PAR[lv.id]);
      assert.equal(r.rows.length, lv.tests.length);
      r.rows.forEach((row, k) => {
        assert.equal(row.step, k);
        assert.equal(row.passed, true);
        assert.equal(row.message, '');
        assert.deepEqual(row.state.warnings, [], 'step ' + k);
        assert.deepEqual(row.inputs, lv.tests[k].inputs);
        assert.deepEqual(row.expected, lv.tests[k].expected);
        for (const o of lv.outputs) if (lv.tests[k].expected[o] != null) assert.equal(row.actual[o], lv.tests[k].expected[o]);
      });
    });

    it(lv.id + ': every wrong circuit fails; the extra builds earn the stars the design promises', () => {
      for (const w of lv.wrong) {
        const r = SPICE.runLevel(lv, w.circuit);
        assert.equal(r.passed, false, w.why);
        assert.equal(r.stars, 0);
        assert.ok(r.firstFail >= 0 || r.errors.length > 0, w.why);
        if (r.firstFail >= 0) assert.match(r.rows[r.firstFail].message, new RegExp('^第 ' + r.firstFail + ' 步：\\S+ 应为 [01]，实际(是 |悬空)'), w.why);
      }
      for (const x of lv.extras || []) {
        const r = SPICE.runLevel(lv, x.circuit);
        assert.equal(r.passed, true, x.name);
        if (x.stars != null) assert.equal(r.stars, x.stars, x.name);
      }
    });

    it(lv.id + ': nets, states and metrics equal the design\'s simulator for every circuit, in every part order', () => {
      for (const [name, c] of circuitsOf(lv)) {
        const a = REF.runSeq(lv, c), b = SPICE.runLevel(lv, c);
        assert.equal(b.passed, a.passed, name);
        assert.equal(b.firstFail, a.firstFail, name);
        assert.deepEqual([b.metrics.parts, b.metrics.cost, b.metrics.delay], [a.metrics.parts, a.metrics.cost, a.metrics.delay], name);
        a.rows.forEach((ra, k) => {
          const rb = b.rows[k];
          assert.deepEqual(rb.actual, ra.actual, name + ', step ' + k);
          assert.equal(snap(rb.state), snap(ra.state), name + ', step ' + k);
          assert.equal(rb.state.oscillated, ra.state.oscillated, name + ', step ' + k);
          // every warning of the reference is one here (this engine adds the hold-rule warning of level parts
          // and leaves out the ones of a power-on that lost nothing)
          if (ra.warnings.some((w) => /too short/.test(w)) && k > 0) assert.ok(kinds(rb).includes('narrow'), name + ', step ' + k);
          if (ra.warnings.includes('oscillation')) assert.ok(kinds(rb).includes('osc'), name + ', step ' + k);
        });
        for (const order of ['reverse', 7, 20251225]) {
          const M = SPICE._logic.seqCompile(lv, c, { order });
          let st = null;
          lv.tests.forEach((t, k) => {
            st = k === 0 ? Q.powerOn(M, t.inputs) : Q.step(M, st, t.inputs);
            assert.deepEqual(Q.outputs(M, st), b.rows[k].actual, name + ', order ' + order + ', step ' + k);
            assert.deepEqual(st.v, b.rows[k].state.v, name + ', order ' + order + ', step ' + k);
          });
        }
      }
    });

    it(lv.id + ': the netlist round trip keeps the reference passing at the same cost and delay', () => {
      const nl = SPICE.toNetlist(lv, lv.solution);
      const p = SPICE.parseNetlist(lv, nl.body, lv.solution);
      assert.deepEqual(p.errors, []);
      const r = SPICE.runLevel(lv, p.circuit);
      assert.equal(r.passed, true);
      assert.deepEqual([r.metrics.cost, r.metrics.delay], PAR[lv.id].slice(1));
      assert.equal(SPICE.toNetlist(lv, p.circuit).body, nl.body);
      // … and from nothing (every part placed by the netlist reader)
      const p0 = SPICE.parseNetlist(lv, nl.body, SPICE.emptyCircuit());
      assert.deepEqual(p0.errors, []);
      assert.equal(SPICE.runLevel(lv, p0.circuit).passed, true);
    });
  }

  it('an empty board fails at the first checked step, with the step message', () => {
    const lv = lvOf('seq-1');
    const r = SPICE.runLevel(lv, SPICE.emptyCircuit());
    assert.equal(r.passed, false);
    assert.equal(r.firstFail, 1);
    assert.equal(r.rows[0].passed, true, 'step 0 checks nothing (expected null)');
    assert.equal(r.rows[1].message, '第 1 步：Q 应为 1，实际悬空；QN 应为 0，实际悬空');
  });

  it('a part outside the palette is a structural error: not passed even when every step passes', () => {
    const lv = lvOf('seq-1');
    const c = circuit([comp('X1', 'SR', 500, 300)], ['IN:S.P-X1.S', 'IN:R.P-X1.R', 'X1.Q-OUT:Q.P', 'X1.QN-OUT:QN.P']);
    const r = SPICE.runLevel(lv, c);
    assert.equal(r.firstFail, -1);
    assert.equal(r.passed, false);
    assert.equal(r.errors.length, 1);
    assert.equal(r.stars, 0);
  });
});

/* ---------------------------------------------------------------------------
 * The row shape and the live-board API (CONTRACT §4b, §5)
 * ------------------------------------------------------------------------- */
describe('SPICE.seq: the live board API', () => {
  const lv = lvOf('seq-4');
  const num = (o) => ['Q3', 'Q2', 'Q1', 'Q0'].map((n) => o[n]).join('');
  const IN0 = { D3: 0, D2: 0, D1: 0, D0: 0, LD: 0, CLK: 0 };
  const inp = (o) => Object.assign({}, IN0, o);

  it('compile / powerOn / step / outputs: load 1001 into the register, by hand', () => {
    const M = Q.compile(lv, lv.solution);
    assert.deepEqual(M.parts.map((p) => p.type), ['DFF', 'DFF', 'DFF', 'DFF']);
    let st = Q.powerOn(M, IN0);
    assert.equal(num(Q.outputs(M, st)), 'XXXX');
    assert.deepEqual(st.inputs, IN0);
    st = Q.step(M, st, inp({ D3: 1, D0: 1, LD: 1 }));
    assert.equal(num(Q.outputs(M, st)), 'XXXX');
    const before = snap(st);
    const up = Q.step(M, st, inp({ D3: 1, D0: 1, LD: 1, CLK: 1 }));
    assert.equal(snap(st), before, 'step does not change the state it starts from');
    assert.equal(num(Q.outputs(M, up)), '1001');
    assert.ok(up.tEnd > 0);
    const down = Q.step(M, up, inp({ D3: 1, D0: 1, LD: 1, CLK: 0 }));
    assert.equal(num(Q.outputs(M, down)), '1001');
    const held = Q.step(M, Q.step(M, down, inp({ D3: 0, D0: 0, LD: 0 })), inp({ CLK: 1 }));
    assert.equal(num(Q.outputs(M, held)), '1001', 'LD = 0: the edge keeps the number');
    // a step with the same inputs changes nothing
    assert.equal(snap(Q.step(M, held, held.inputs)), snap(held));
    assert.deepEqual(Object.keys(Q.partStates(M, held)), ['X1', 'X2', 'X3', 'X4']);
    assert.deepEqual(Q.partStates(M, held).X1, { type: 'DFF', bits: [1] });
  });

  it('a state of another circuit is refused', () => {
    const M = Q.compile(lv, lv.solution), M2 = Q.compile(lv, SPICE.emptyCircuit());
    assert.throws(() => Q.step(M2, Q.powerOn(M, IN0), IN0), /another circuit/);
  });

  it('replay(M, tests, k) = the state of row k of runLevel; a row\'s state goes on with step', () => {
    for (const l of MAIN) {
      const r = SPICE.runLevel(l, l.solution);
      const M = Q.compile(l, l.solution);
      for (const k of [0, 1, 5, l.tests.length - 1]) assert.equal(snap(Q.replay(M, l.tests, k)), snap(r.rows[k].state), l.id + ' step ' + k);
      assert.equal(snap(Q.replay(M, l.tests)), snap(r.rows[l.tests.length - 1].state));
      assert.equal(snap(Q.replay(M, l.tests.map((t) => t.inputs), 3)), snap(r.rows[3].state), 'plain input objects');
      assert.equal(snap(Q.step(M, r.rows[4].state, l.tests[5].inputs)), snap(r.rows[5].state));
    }
  });

  it('view(M, state) has the shape of SPICE.simulate, and row.sim is that view', () => {
    const l = lvOf('seq-7');
    const r = SPICE.runLevel(l, l.solution);
    const M = Q.compile(l, l.solution);
    const row = r.rows[9];
    const view = Q.view(M, row.state);
    const old = SPICE.simulate(Object.assign({}, l, { sequence: false }), l.solution, row.inputs);
    assert.deepEqual(Object.keys(view).sort(), Object.keys(old).concat(['sequence', 'oscillated']).sort());
    assert.deepEqual(row.sim, view);
    assert.equal(row.sim, row.sim, 'built once');
    assert.deepEqual(view.outputs, row.actual);
    assert.deepEqual(Object.keys(view.pinValues), Object.keys(old.pinValues));
    assert.deepEqual(view.netOfPin, old.netOfPin);
    assert.deepEqual(view.nets.map((n) => [n.name, n.pins]), old.nets.map((n) => [n.name, n.pins]));
    assert.deepEqual(view.current, old.current);
    assert.equal(view.ok, true);
    assert.equal(view.status, 'ok');
    assert.equal(view.pinValues['OUT:Z.P'], row.actual.Z);
    for (const k of Object.keys(view.pinValues)) assert.ok([0, 1, 'X', 'Z'].includes(view.pinValues[k]), k);
    assert.ok(Object.keys(r.rows[0]).includes('sim'));
  });

  it('the static warnings of the circuit (an open input) come before the state\'s', () => {
    const l = lvOf('seq-3');
    const c = circuit([comp('X1', 'DFF', 500, 300)], ['IN:D.P-X1.D', 'X1.Q-OUT:Q.P']);
    const M = Q.compile(l, c);
    assert.deepEqual(Q.view(M, Q.powerOn(M, { D: 1, CLK: 0 })).warnings, ['X1 的输入引脚 CLK 没接导线，先按 0 来算']);
  });

  it('SPICE.simulate on a sequence level = the board just after power-on with those switches', () => {
    const l = lvOf('seq-2');
    const M = Q.compile(l, l.solution);
    assert.deepEqual(SPICE.simulate(l, l.solution, { D: 1, E: 1 }), Q.view(M, Q.powerOn(M, { D: 1, E: 1 })));
    assert.equal(SPICE.simulate(l, l.solution, { D: 1, E: 1 }).outputs.Q, 1);
    assert.equal(SPICE.simulate(l, l.solution, { D: 1, E: 0 }).outputs.Q, 'X');
  });

  describe('keep: the state survives an edit (§3.6)', () => {
    const loaded = (M) => {
      let st = Q.powerOn(M, IN0);
      for (const i of [inp({ D3: 1, D0: 1, LD: 1 }), inp({ D3: 1, D0: 1, LD: 1, CLK: 1 }), inp({ D3: 1, D0: 1, LD: 1 }), IN0]) st = Q.step(M, st, i);
      return st;
    };

    it('the same circuit compiled again: nothing changes, nothing even moves', () => {
      for (const l of MAIN) {
        const M = Q.compile(l, l.solution);
        for (const k of [2, 9, l.tests.length - 1]) {
          const st = Q.replay(M, l.tests, k);
          const again = Q.powerOn(Q.compile(l, l.solution), l.tests[k].inputs, Q.keep(M, st));
          assert.equal(snap(again), snap(st), l.id + ' step ' + k);
          assert.equal(again.tEnd, 0);
          assert.deepEqual(again.warnings, []);
        }
      }
    });

    it('seq-4: a part added, a wire moved, a part renumbered: the register keeps 1001 where its parts are still there', () => {
      const M = Q.compile(lv, lv.solution);
      const st = loaded(M);
      assert.equal(num(Q.outputs(M, st)), '1001');
      const keep = Q.keep(M, st);
      assert.deepEqual(JSON.parse(JSON.stringify(keep)), keep, 'plain data');
      // a new part: it starts X, the rest stays
      const c2 = SPICE.cloneCircuit(lv.solution);
      c2.comps.push(comp('X20', 'DFF', 500, 560));
      const M2 = Q.compile(lv, c2);
      const st2 = Q.powerOn(M2, IN0, keep);
      assert.equal(num(Q.outputs(M2, st2)), '1001');
      assert.deepEqual(Q.partStates(M2, st2).X20, { type: 'DFF', bits: ['X'] });
      // a part of the register replaced by another type under the same id: that bit is gone, the others stay
      const c3 = SPICE.cloneCircuit(lv.solution);
      const x1 = c3.comps.find((c) => c.type === 'DFF');
      const qWire = c3.wires.filter((w) => w.a.comp === x1.id || w.b.comp === x1.id);
      x1.type = 'DLATCH';
      for (const w of qWire) for (const e of [w.a, w.b]) if (e.comp === x1.id && e.pin === 'CLK') e.pin = 'E';
      const M3 = Q.compile(lv, c3);
      const st3 = Q.powerOn(M3, IN0, keep);
      assert.equal(Q.partStates(M3, st3)[x1.id].type, 'DLATCH');
      assert.equal(num(Q.outputs(M3, st3)).replace(/[01]/g, '.').length, 4);
      assert.equal([...num(Q.outputs(M3, st3))].filter((b) => b === 'X').length, 1, 'only the replaced bit is unknown');
      // the switches may differ from the kept ones: it is a step from there (LD = 1 and a clock edge loads 0110)
      let st4 = Q.powerOn(Q.compile(lv, lv.solution), inp({ D2: 1, D1: 1, LD: 1 }), keep);
      assert.equal(num(Q.outputs(M, st4)), '1001');
      st4 = Q.step(M, st4, inp({ D2: 1, D1: 1, LD: 1, CLK: 1 }));
      assert.equal(num(Q.outputs(M, st4)), '0110');
    });

    it('a clock that is 1 after the edit is not an edge', () => {
      const M = Q.compile(lv, lv.solution);
      const st = loaded(M);
      const again = Q.powerOn(Q.compile(lv, lv.solution), inp({ D3: 0, D2: 1, LD: 1, CLK: 0 }), Q.keep(M, st));
      assert.equal(num(Q.outputs(M, again)), '1001');
      // CLK held down while a wire is added: the kept clock is 1, so no edge either
      const high = Q.step(M, st, inp({ CLK: 1 }));
      const again2 = Q.powerOn(Q.compile(lv, lv.solution), inp({ D2: 1, LD: 1, CLK: 1 }), Q.keep(M, high));
      assert.equal(num(Q.outputs(M, again2)), '1001');
    });

    it('seq-1: the two-NOR latch (no part with memory at all) keeps its bit through an edit, by its nets', () => {
      const l = lvOf('seq-1');
      const M = Q.compile(l, l.solution);
      let st = Q.powerOn(M, { S: 0, R: 0 });
      st = Q.step(M, Q.step(M, st, { S: 1, R: 0 }), { S: 0, R: 0 });
      assert.deepEqual(Q.outputs(M, st), { Q: 1, QN: 0 });
      const c2 = SPICE.cloneCircuit(l.solution);
      c2.comps.push(comp('X9', 'NOT', 700, 500));
      const M2 = Q.compile(l, c2);
      assert.deepEqual(Q.outputs(M2, Q.powerOn(M2, { S: 0, R: 0 }, Q.keep(M, st))), { Q: 1, QN: 0 });
      assert.deepEqual(Q.outputs(M2, Q.powerOn(M2, { S: 0, R: 0 })), { Q: 'X', QN: 'X' }, '重新上电: no keep');
    });

    it('keep.parts alone (no nets): the parts hold still while the gates settle from X', () => {
      for (const l of MAIN.filter((x) => x.id !== 'seq-1')) {
        const M = Q.compile(l, l.solution);
        const k = l.tests.length - 1;
        const st = Q.replay(M, l.tests, k);
        const again = Q.powerOn(Q.compile(l, l.solution), l.tests[k].inputs, { parts: Q.partStates(M, st) });
        assert.deepEqual(Q.outputs(M, again), Q.outputs(M, st), l.id);
        assert.equal(snap(again), snap(st), l.id);
      }
    });

    it('a wire cut on the live board acts like a step: the latch that lost its S line keeps its bit', () => {
      const l = lvOf('seq-2');
      const M = Q.compile(l, l.solution);
      const st = Q.replay(M, [{ D: 1, E: 0 }, { D: 1, E: 1 }, { D: 1, E: 0 }]);
      assert.equal(Q.outputs(M, st).Q, 1);
      const c2 = SPICE.cloneCircuit(l.solution);
      c2.wires = c2.wires.filter((w) => !(w.a.pin === 'S' || w.b.pin === 'S'));
      const M2 = Q.compile(l, c2);
      const st2 = Q.powerOn(M2, { D: 1, E: 0 }, Q.keep(M, st));
      assert.equal(Q.outputs(M2, st2).Q, 1);
      assert.deepEqual(st2.warnings, []);
    });
  });
});

/* ---------------------------------------------------------------------------
 * E3: seqDelay
 * ------------------------------------------------------------------------- */
describe('E3: seqDelay (§3.5)', () => {
  const D = (lv, c, o) => SPICE._logic.seqDelay(lv, c, o).delay;

  it('without loops and clocked parts it is gateDelay: every shipped gate-mode reference', () => {
    let n = 0;
    for (const lv of SPICE.LEVELS.filter((l) => l.mode !== 'switch' && l.solution && !l.sequence)) {
      const an = SPICE._logic.analyse(lv, SPICE.fullCircuit(lv, lv.solution));
      assert.equal(D(lv, lv.solution), SPICE._logic.gateDelay(an), lv.id);
      n++;
    }
    assert.ok(n >= 40, n + ' levels');
  });

  it('the shipped levels still get gateDelay (computeMetrics is guarded on level.sequence)', () => {
    const lv = SPICE.LEVELS.find((l) => l.id === 'gate-1');
    const loop = circuit([comp('X1', 'NOT', 400, 300), comp('X2', 'NOT', 600, 300)], ['IN:A.P-X1.A', 'X1.Y-X2.A', 'X2.Y-X1.A', 'X2.Y-OUT:Y.P']);
    assert.equal(SPICE._logic.computeMetrics(lv, loop, []).delay, null, 'a loop has no delay on a combinational level');
    assert.equal(SPICE._logic.computeMetrics(Object.assign({}, lv, { sequence: true }), loop, []).delay, 2, 'walked once round on a sequence level');
  });

  it('a clocked part: clock -> output through the clock pin, a data pin ends the path', () => {
    const lv = lvOf('seq-3');
    const dff = (extra, wires) => circuit([comp('X1', 'DFF', 600, 300)].concat(extra || []), wires);
    assert.equal(D(lv, dff([], ['IN:D.P-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P'])), 6);
    // D through two NOT (2) ends at the data pin; CLK -> Q is 6
    assert.equal(D(lv, dff([comp('X2', 'NOT', 300, 200), comp('X3', 'NOT', 400, 200)], ['IN:D.P-X2.A', 'X2.Y-X3.A', 'X3.Y-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P'])), 6);
    // seven NOT in front of D: 7 > 6
    const nots = Array.from({ length: 7 }, (_, i) => comp('X' + (2 + i), 'NOT', 200 + 40 * i, 200));
    const chain = nots.map((c, i) => (i ? 'X' + (1 + i) + '.Y' : 'IN:D.P') + '-' + c.id + '.A');
    assert.equal(D(lv, dff(nots, chain.concat(['X8.Y-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P']))), 7);
    // a flip-flop that reaches no lamp: its data pin counts nothing
    assert.equal(D(lv, dff(nots, chain.concat(['X8.Y-X1.D', 'IN:CLK.P-X1.CLK', 'IN:D.P-OUT:Q.P']))), 0);
    // nothing reaches a lamp
    assert.equal(D(lv, dff([], ['IN:D.P-X1.D', 'IN:CLK.P-X1.CLK'])), null);
    // a register feeding itself through logic: CLK -> Q (6) + NOT (1) back to its own D = the clock period
    assert.equal(D(lv, dff([comp('X2', 'NOT', 300, 200)], ['X1.Q-X2.A', 'X2.Y-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:Q.P'])), 7);
  });

  it('RAM2: A -> DO is comb.delay, CLK -> DO is delay', () => {
    const lv = lvOf('seq-6');
    const ins = lv.inputs, os = lv.outputs;
    const alone = circuit([comp('X1', 'RAM2', 500, 300)], ins.map((p) => 'IN:' + p + '.P-X1.' + p).concat(os.map((p) => 'X1.' + p + '-OUT:' + p + '.P')));
    assert.equal(D(lv, alone), 8);
    assert.equal(D(lv, alone, { from: ['A'] }), 3);
    assert.equal(D(lv, alone, { from: ['WE'] }), 0);
    assert.equal(D(lv, alone, { from: ['WE'], outsOnly: true }), null);
  });

  it('the delays of the design: references and extra builds', () => {
    assert.equal(D(lvOf('seq-7'), lvOf('seq-7').solution), 31);
    assert.equal(D(lvOf('seq-4'), lvOf('seq-4').extras[0].circuit), 11);
    assert.equal(D(lvOf('seq-5'), lvOf('seq-5').extras[0].circuit), 21);
    assert.equal(D(lvOf('seq-5'), lvOf('seq-5').extras[1].circuit), 18);
  });
});

/* ---------------------------------------------------------------------------
 * E4: the netlist header
 * ------------------------------------------------------------------------- */
describe('E4: the netlist header of sequence levels', () => {
  const header = (lv, c) => SPICE.toNetlist(lv, c).header.split('\n');

  it('every clocked part in use names its pins and its clock; the level\'s clock inputs are named', () => {
    const lv = lvOf('seq-4');
    const h = header(lv, lv.solution);
    assert.deepEqual(h.slice(1), [
      '* 门级网表：每个 X 实例调用一个已造好的子电路',
      '* DFF: D CLK → Q（CLK 上升沿存）',
      '* CLK：时钟（按钮）',
      '.SUBCKT SEQ4 D3 D2 D1 D0 LD CLK Q3 Q2 Q1 Q0',
    ]);
    const h7 = header(lvOf('seq-7'), lvOf('seq-7').solution);
    assert.ok(h7.includes('* REG4: D3 D2 D1 D0 LD CLK → Q3 Q2 Q1 Q0（CLK 上升沿存）'));
    assert.ok(h7.includes('* ALU4: F1 F0 A3 A2 A1 A0 B3 B2 B1 B0 → C Y3 Y2 Y1 Y0 Z'));
    assert.ok(h7.includes('* CLK：时钟（按钮）'));
  });

  it('each clocked type, alone', () => {
    const lv = lvOf('seq-3');
    const want = {
      DFF: '* DFF: D CLK → Q（CLK 上升沿存）',
      REG4: '* REG4: D3 D2 D1 D0 LD CLK → Q3 Q2 Q1 Q0（CLK 上升沿存）',
      CNT4: '* CNT4: D3 D2 D1 D0 LD CLK → Q3 Q2 Q1 Q0（CLK 上升沿存）',
      RAM2: '* RAM2: A DI3 DI2 DI1 DI0 WE CLK → DO3 DO2 DO1 DO0（CLK 上升沿存）',
      ACC: '* ACC: F1 F0 B3 B2 B1 B0 LD EN CLK → Q3 Q2 Q1 Q0 Z（CLK 上升沿存）',
    };
    for (const t of Object.keys(want)) {
      const h = header(lv, circuit([comp('X1', t, 500, 300), comp('X2', t, 700, 300)], []));
      assert.deepEqual(h.filter((s) => s.startsWith('* ' + t + ':')), [want[t]], t);
    }
  });

  it('level parts (SR, DLATCH) have at most three inputs and no clock: no comment; seq-1 and seq-2 have no clock line', () => {
    for (const id of ['seq-1', 'seq-2']) {
      const lv = lvOf(id);
      assert.deepEqual(header(lv, lv.solution).slice(1, -1), ['* 门级网表：每个 X 实例调用一个已造好的子电路'], id);
    }
    const lv = lvOf('seq-2');
    assert.ok(!header(lv, circuit([comp('X1', 'SR', 500, 300), comp('X2', 'DLATCH', 700, 300)], [])).some((s) => /→/.test(s)));
  });

  it('the X lines are the usual ones (§3.8)', () => {
    const lv = lvOf('seq-3');
    assert.match(SPICE.toNetlist(lv, lv.solution).body, /^X\d+ \S+ \S+ \S+ DLATCH$/m);
    const l7 = lvOf('seq-7');
    assert.match(SPICE.toNetlist(l7, l7.solution).body, /^X\d+( \S+){4} \S+ CLK Q3 Q2 Q1 Q0 REG4$/m);
  });

  it('the headers of the shipped levels do not change: no clock line, no clocked part', () => {
    for (const lv of SPICE.LEVELS.filter((l) => !l.sequence)) {
      const h = SPICE.toNetlist(lv, lv.solution).header.split('\n').slice(1).join('\n');   // (the first line is the level's title: 自己的时钟, v1.7)
      assert.ok(!/时钟|上升沿/.test(h), lv.id);
    }
  });
});

/* ---------------------------------------------------------------------------
 * Guards: the combinational levels, and speed
 * ------------------------------------------------------------------------- */
describe('guards', () => {
  it('no shipped combinational level reaches the sequential engine: rows have no step / state, sim is a plain value', () => {
    let n = 0;
    const plain = SPICE.LEVELS.filter((l) => !l.sequence && l.mode !== 'stage'); // (v1.8: a stage is not a board of parts)
    for (const lv of plain) {
      const r = SPICE.runLevel(lv, lv.solution);
      assert.equal(r.passed, true, lv.id);
      assert.equal(r.stars, 3, lv.id);
      for (const row of r.rows) {
        assert.ok(!('step' in row) && !('state' in row), lv.id);
        // (a line of a level in volts, v1.6, holds numbers and no simulation of a board: tests/engine-v16.test.js)
        if (lv.mode === 'analog') { assert.ok(!('sim' in row), lv.id); continue; }
        assert.equal(Object.getOwnPropertyDescriptor(row, 'sim').get, undefined, lv.id);
        assert.equal(row.sim.sequence, undefined, lv.id);
      }
      n++;
    }
    assert.equal(n, plain.length, n + ' levels');
  });

  it('speed: every reference runs in under 1 ms, a live step and a view in under 1 ms (best of several)', () => {
    for (const lv of MAIN) {
      SPICE.runLevel(lv, lv.solution); // warm
      const run = best(() => SPICE.runLevel(lv, lv.solution));
      assert.ok(run < 1, lv.id + ': a run takes ' + run.toFixed(2) + ' ms');
      const M = Q.compile(lv, lv.solution);
      let st = Q.replay(M, lv.tests);
      let k = 0;
      const step = best(() => { st = Q.step(M, st, lv.tests[k++ % lv.tests.length].inputs); Q.view(M, st); }, 64);
      assert.ok(step < 1, lv.id + ': a live step takes ' + step.toFixed(3) + ' ms');
      const edit = best(() => { const M2 = Q.compile(lv, lv.solution); Q.view(M2, Q.powerOn(M2, st.inputs, Q.keep(M, st))); });
      assert.ok(edit < 2, lv.id + ': an edit (compile + keep + view) takes ' + edit.toFixed(3) + ' ms');
    }
  });

  it('a wrong circuit that oscillates on every step still answers quickly (seq-2\'s gate loop, a ring of NOT)', () => {
    const lv = lvOf('seq-2');
    const w = lv.wrong.find((x) => SPICE.runLevel(lv, x.circuit).rows.some((r) => r.state.oscillated));
    assert.ok(w, 'the AND/OR loop of seq-2 oscillates');
    SPICE.runLevel(lv, w.circuit);
    assert.ok(best(() => SPICE.runLevel(lv, w.circuit)) < 20);
    const ring = circuit([comp('X1', 'NOT', 300, 300), comp('X2', 'NOT', 400, 300), comp('X3', 'NAND', 500, 300)], ['X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-X1.A', 'IN:E.P-X3.B', 'X3.Y-OUT:Q.P']);
    const r = SPICE.runLevel(lv, ring);
    assert.ok(r.rows.some((x) => x.state.oscillated));
    assert.ok(best(() => SPICE.runLevel(lv, ring)) < 20);
  });

  it('the strings the engine prints are in the i18n table', () => {
    for (const k of ['run.step', 'run.stepPin', 'run.stepOpen', 'run.step.x', 'run.step.z', 'run.step.none', 'sim.warn.seqOsc', 'sim.warn.seqNarrow', 'sim.warn.seqUnstable', 'sim.warn.seqUncertain', 'netlist.chipClocked', 'netlist.clock']) {
      assert.equal(typeof SPICE.I18N_ZH[k], 'string', k);
    }
    assert.equal(SPICE.I18N_ZH['sim.warn.seqOsc'], '电路在振荡：{list} 的值一直在变，停不下来，先按未知处理。');
    assert.equal(SPICE.I18N_ZH['sim.warn.seqNarrow'], '{id} 的时钟脉冲太短，数据来不及存进去，所以结果未知。');
    assert.equal(SPICE.I18N_ZH['sim.warn.seqUnstable'], '{id} 的输入还没稳定就又变了，电路来不及看清，所以结果未知。');
    assert.equal(SPICE.I18N_ZH['sim.warn.seqUncertain'], '{id} 的时钟信号现在不确定（?），存进去的数先按未知处理。');
    assert.equal(SPICE.I18N_ZH['run.step'].replace('{list}', SPICE.I18N_ZH['run.stepPin']), '第 {k} 步：{pin} 应为 {exp}，实际是 {act}');
  });
});
