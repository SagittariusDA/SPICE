'use strict';
// v1.4 engine work (docs/DESIGN-v14-alu.md §3): E4 runLevel analyses once, E5 gate-mode rails in the netlist,
// E6 one open-input warning per part, E8 chip pin order in the netlist header.
// Run: node --test tests/engine-v14.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const V14 = require('../tools/design-v14/levels-v14.js')(SPICE);
const V14_LEVELS = V14.MAIN.concat(V14.SIDE);
const v14 = (id) => V14_LEVELS.find((l) => l.id === id);

function split(key) {
  const i = key.lastIndexOf('.');
  return { comp: key.slice(0, i), pin: key.slice(i + 1) };
}
function circuit(comps, pairs) {
  return {
    comps: comps.map((c, i) => Object.assign({ x: 300 + 140 * (i % 4), y: 200 + 160 * Math.floor(i / 4) }, c)),
    wires: (pairs || []).map(([a, b], i) => ({ id: 'w' + (i + 1), a: split(a), b: split(b) })),
  };
}
function netPartition(level, c) {
  const an = SPICE._logic.analyse(level, SPICE.fullCircuit(level, c));
  return an.nets.map((n) => n.pins.slice().sort().join(',')).sort();
}
function mkLevel(o) {
  return Object.assign({
    id: 't-1', tier: 'gate', num: 1, title: '测试', mode: 'gate', rails: false,
    inputs: ['A', 'B'], outputs: ['Y'], palette: null, maxParts: null, locked: [], lockedWires: [],
    tests: [], solution: null,
  }, o);
}

/* ---------------------------------------------------------------------------
 * E4
 * ------------------------------------------------------------------------- */

/** runLevel as it was before E4: every row analyses the circuit again (runRow / simulate without `prepared`). */
function runLevelPerRow(level, pc) {
  const L = SPICE._logic;
  const errors = L.structuralErrors(level, pc);
  const rows = (level.tests || []).map((t) => L.runRow(level, pc, t));
  const firstFail = rows.findIndex((r) => !r.passed);
  return { passed: errors.length === 0 && firstFail === -1, errors, rows, firstFail, metrics: L.computeMetrics(level, pc, rows) };
}
function circuitsOf(lv) {
  const list = [['reference', lv.solution], ['empty board', SPICE.emptyCircuit()]];
  (lv.wrong || []).forEach((w, i) => list.push(['wrong ' + (i + 1) + ' (' + w.why + ')', w.circuit]));
  (lv.extras || []).forEach((x) => { if (!x.palette) list.push(['extra (' + x.name + ')', x.circuit]); });
  return list.filter(([, c]) => c);
}
function sameAsPerRow(lv, which) {
  let n = 0;
  for (const [what, c] of circuitsOf(lv).filter(([name]) => !which || which.test(name))) {
    const now = SPICE.runLevel(lv, c);
    const old = runLevelPerRow(lv, c);
    const where = lv.id + ', ' + what;
    assert.equal(now.passed, old.passed, where);
    assert.equal(now.firstFail, old.firstFail, where);
    assert.deepEqual(now.errors, old.errors, where);
    assert.deepEqual(now.metrics, old.metrics, where);
    assert.equal(now.rows.length, old.rows.length, where);
    for (let i = 0; i < now.rows.length; i++) assert.deepEqual(now.rows[i], old.rows[i], where + ', row ' + i);
    n++;
  }
  return n;
}

describe('E4: runLevel analyses the circuit once', () => {
  it('every shipped level: reference, empty board and wrong circuits give the per-row results', () => {
    // every level with a truth table (a sequence level, v1.5, has steps that build on each other, no rows to run one
    // by one: tests/engine-v15.test.js compares those with the design's reference engine; the lines of a level in volts,
    // v1.6, come from one sweep: tests/engine-v16.test.js solves each of them alone as well)
    // (nor a board with bus wires or a stage, v1.8: tests/cpu.test.js)
    const levels = SPICE.LEVELS.filter((l) => !l.sequence && l.mode !== 'analog' && !l.bus && l.mode !== 'stage');
    assert.ok(levels.length >= 65);
    assert.deepEqual([...new Set(levels.map((l) => l.tier))], ['mos', 'gate', 'adder', 'alu'], 'every level of tiers 1 to 4, and only those');
    assert.ok(!SPICE.LEVELS.some((l) => !levels.includes(l) && ['mos', 'gate', 'adder', 'alu'].includes(l.tier)), 'none of them is left out');
    let n = 0;
    for (const lv of levels) n += sameAsPerRow(lv);
    assert.ok(n >= 3 * levels.length, 'circuits compared: ' + n);
  });

  it('every tier-4 level of tools/design-v14/levels-v14.js: the extra builds too, and every wrong circuit fails', () => {
    assert.equal(V14.MAIN.length, 7);
    assert.equal(V14.SIDE.length, 12);
    // (reference and wrong circuits are the ones in the shipped files, compared above: v1.6)
    const pins = (c) => c.wires.map((w) => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('-')).sort();
    for (const lv of V14_LEVELS) {
      assert.ok(lv.wrong.length >= 2, lv.id);
      const shipped = SPICE.LEVELS.find((l) => l.id === lv.id);
      assert.deepEqual([lv.solution].concat(lv.wrong.map((w) => w.circuit)).map(pins), [shipped.solution].concat(shipped.wrong.map((w) => w.circuit)).map(pins), lv.id);
      sameAsPerRow(lv, /^extra/);
      assert.equal(SPICE.runLevel(lv, lv.solution).passed, true, lv.id);
      for (const w of lv.wrong) assert.equal(SPICE.runLevel(lv, w.circuit).passed, false, lv.id + ': ' + w.why);
    }
  });

  it('rows do not share their result objects', () => {
    const lv = v14('alu-4');
    const r = SPICE.runLevel(lv, lv.solution);
    assert.notEqual(r.rows[0].sim.current, r.rows[1].sim.current);
    assert.notEqual(r.rows[0].sim.warnings, r.rows[1].sim.warnings);
    assert.notEqual(r.rows[0].sim.nets, r.rows[1].sim.nets);
    r.rows[0].sim.warnings.push('x');
    r.rows[0].sim.current.length = 0;
    assert.deepEqual(SPICE.runLevel(lv, lv.solution).rows[1], r.rows[1]);
  });

  it('simulate still analyses the circuit it is given (no state kept between calls)', () => {
    const lv = mkLevel({ inputs: ['A'], outputs: ['Y'] });
    const c = circuit([{ id: 'X1', type: 'NOT' }], [['IN:A.P', 'X1.A'], ['X1.Y', 'OUT:Y.P']]);
    assert.equal(SPICE.simulate(lv, c, { A: 1 }).outputs.Y, 0);
    c.wires.pop();
    assert.equal(SPICE.simulate(lv, c, { A: 1 }).outputs.Y, 'Z');
  });

  it('speed: the reference of alu-7 (1024 rows) runs well under the 150 ms it took per-row', () => {
    const lv = v14('alu-7');
    assert.equal(lv.tests.length, 1024);
    const best = (fn) => {
      let b = Infinity;
      for (let k = 0; k < 5; k++) { const c0 = process.cpuUsage(); fn(); const c = process.cpuUsage(c0); b = Math.min(b, (c.user + c.system) / 1e3); }
      return b;
    };
    SPICE.runLevel(lv, lv.solution); // warm up (par is memoised here)
    const now = best(() => SPICE.runLevel(lv, lv.solution));
    const perRow = best(() => runLevelPerRow(lv, lv.solution));
    // the best of five runs, in processor time: other work on the machine makes a run wait, not work longer
    assert.ok(now < 100, 'runLevel took ' + now.toFixed(1) + ' ms');
    assert.ok(now < 0.6 * perRow, 'runLevel ' + now.toFixed(1) + ' ms, per-row ' + perRow.toFixed(1) + ' ms');
  });
});

/* ---------------------------------------------------------------------------
 * E5
 * ------------------------------------------------------------------------- */

function roundTrip(lv, c) {
  const nl = SPICE.toNetlist(lv, c);
  const p = SPICE.parseNetlist(lv, nl.body, c);
  return { nl, p };
}

describe('E5: gate-mode rails in the netlist', () => {
  const LV_R = mkLevel({ id: 'r-1', rails: true, inputs: ['A', 'B'], outputs: ['Y', 'Z'] });
  const LV_N = mkLevel({ id: 'n-1', rails: false, inputs: ['A', 'B'], outputs: ['Y', 'Z'] });

  for (const id of ['alu-2', 'alu-2s1', 'alu-6s2', 'alu-7s1']) {
    it(id + ': the reference survives a netlist round trip wire for wire', () => {
      const lv = v14(id);
      assert.equal(lv.rails, true);
      const { nl, p } = roundTrip(lv, lv.solution);
      assert.deepEqual(p.errors, []);
      assert.deepEqual(p.warnings, []);
      assert.ok(nl.header.split('\n').includes('* vdd = 常量 1，0 = 常量 0'), nl.header);
      assert.match(nl.body, /\bvdd\b/);
      assert.deepEqual(netPartition(lv, p.circuit), netPartition(lv, lv.solution));
      assert.equal(p.circuit.wires.length, lv.solution.wires.length);
      assert.deepEqual(p.circuit.wires, lv.solution.wires); // same wires, same ids
      assert.equal(SPICE.toNetlist(lv, p.circuit).body, nl.body);
      const r = SPICE.runLevel(lv, p.circuit);
      assert.equal(r.passed, true);
      assert.equal(r.stars, 3);
    });
  }

  it('a GND wire prints as node 0 and parses back to GND', () => {
    const c = circuit([{ id: 'X1', type: 'OR' }, { id: 'X2', type: 'AND' }],
      [['IN:A.P', 'X1.A'], ['GND.P', 'X1.B'], ['X1.Y', 'OUT:Y.P'], ['VDD.P', 'X2.A'], ['GND.P', 'X2.B'], ['X2.Y', 'OUT:Z.P']]);
    const { nl, p } = roundTrip(LV_R, c);
    assert.equal(nl.body, 'X1 A 0 Y OR\nX2 vdd 0 Z AND');
    assert.deepEqual(p.errors, []);
    assert.deepEqual(p.warnings, []);
    assert.deepEqual(netPartition(LV_R, p.circuit), netPartition(LV_R, c));
    assert.equal(p.circuit.wires.filter((w) => w.a.comp === 'GND' || w.b.comp === 'GND').length, 2);
    // typed from nothing, too (gnd is another spelling of 0)
    const q = SPICE.parseNetlist(LV_R, 'X1 A gnd Y OR\nX2 VDD 0 Z AND', SPICE.emptyCircuit());
    assert.deepEqual(q.errors, []);
    assert.deepEqual(netPartition(LV_R, q.circuit), netPartition(LV_R, c));
    assert.equal(SPICE.simulate(LV_R, q.circuit, { A: 1 }).warnings.length, 0);
  });

  it('inputs left open print NC<k>, not 0; two open inputs on one wire stay on one wire', () => {
    const c = circuit([{ id: 'X1', type: 'OR' }, { id: 'X2', type: 'AND' }],
      [['IN:A.P', 'X1.A'], ['X1.Y', 'OUT:Y.P'], ['X2.A', 'X2.B'], ['X2.Y', 'OUT:Z.P']]);
    const { nl, p } = roundTrip(LV_R, c);
    assert.equal(nl.body, 'X1 A NC1 Y OR\nX2 NC2 NC2 Z AND');
    assert.deepEqual(p.errors, []);
    assert.deepEqual(netPartition(LV_R, p.circuit), netPartition(LV_R, c));
    assert.ok(!p.circuit.wires.some((w) => w.a.comp === 'GND' || w.b.comp === 'GND'));
    // a level whose own names take NC1: the generated name steps over it
    const lv = mkLevel({ id: 'r-2', rails: true, inputs: ['NC1'], outputs: ['Y'] });
    assert.equal(SPICE.toNetlist(lv, circuit([{ id: 'X1', type: 'OR' }], [['IN:NC1.P', 'X1.A'], ['X1.Y', 'OUT:Y.P']])).body, 'X1 NC1 NC2 Y OR');
  });

  it('a V line may tie a node to 0, and an output written on 0 fights GND', () => {
    const p = SPICE.parseNetlist(LV_R, 'X1 A N1 Y OR\nV1 N1 0 DC 0', SPICE.emptyCircuit());
    assert.deepEqual(p.errors, []);
    assert.deepEqual(p.warnings, []);
    assert.ok(netPartition(LV_R, p.circuit).includes('GND.P,X1.B'));
    const q = SPICE.parseNetlist(LV_R, 'X1 A B 0 OR', SPICE.emptyCircuit());
    assert.equal(q.circuit, null);
    assert.equal(q.errors.length, 1);
    assert.equal(q.errors[0].line, 1);
    assert.match(q.errors[0].message, /GND|地/);
  });

  it('gate levels without rails keep node 0 = not connected', () => {
    const c = circuit([{ id: 'X1', type: 'OR' }], [['IN:A.P', 'X1.A'], ['X1.Y', 'OUT:Y.P']]);
    const nl = SPICE.toNetlist(LV_N, c);
    assert.equal(nl.body, 'X1 A 0 Y OR');
    assert.ok(!/常量/.test(nl.header));
    const p = SPICE.parseNetlist(LV_N, 'X1 A 0 Y OR\nX2 A B 0 AND\nV1 B 0', c);
    assert.deepEqual(p.errors, []);
    assert.equal(p.warnings.length, 2); // X2's output on 0, V1 to 0
    assert.ok(p.warnings.every((w) => /不连接/.test(w.message)));
  });

  it('switch levels are untouched: 0 is ground, open pins print NC<k>', () => {
    const lv = mkLevel({ id: 's-1', mode: 'switch', tier: 'mos', rails: true, inputs: ['A'], outputs: ['Y'] });
    const c = circuit([{ id: 'M1', type: 'NMOS' }], [['IN:A.P', 'M1.G'], ['GND.P', 'M1.S']]);
    const nl = SPICE.toNetlist(lv, c);
    assert.equal(nl.body, 'M1 NC1 A 0 0 NMOS');
    assert.ok(!/常量/.test(nl.header));
  });
});

describe('E5: autoPlace keeps tall chips on the board and clear of the rails', () => {
  const W = 1000, H = 600;
  const rectAt = (c) => { const r = SPICE.partGeom(c.type).rect; return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]]; };
  const gap = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
  const TALL = ['ADD4', 'SUB4', 'CMP4', 'MUL2', 'ALU1', 'ALU4'];

  it('ALU4 is 400 units tall and still has a row on the board', () => {
    assert.deepEqual(SPICE.partGeom('ALU4').rect, [-60, -200, 60, 200]);
  });

  for (const lv of V14_LEVELS.filter((l) => l.rails)) {
    it(lv.id + ': every big chip lands on the board, 20+ units from the rails, switches, lamps and parts', () => {
      for (const start of [SPICE.emptyCircuit(), lv.solution]) {
        for (const type of TALL) {
          const pt = SPICE.autoPlace(lv, start, type);
          const r = rectAt({ type, x: pt.x, y: pt.y });
          const where = lv.id + ' ' + type + ' at ' + pt.x + ',' + pt.y;
          assert.equal(pt.x % 20, 0, where);
          assert.equal(pt.y % 20, 0, where);
          assert.ok(r[0] >= 20 && r[1] >= 20 && r[2] <= W - 20 && r[3] <= H - 20, where + ' leaves the board');
          for (const f of SPICE.fullCircuit(lv, start).comps) {
            assert.ok(gap(r, rectAt(f)) >= 20, where + ' is ' + gap(r, rectAt(f)) + ' from ' + f.id);
          }
        }
      }
    });
  }

  it('default rails (VDD and GND both in the middle): ALU4 goes beside them, not under VDD', () => {
    const lv = mkLevel({ id: 'r-3', rails: true, inputs: ['A', 'B'], outputs: ['Y'] });
    const pt = SPICE.autoPlace(lv, SPICE.emptyCircuit(), 'ALU4');
    const r = rectAt({ type: 'ALU4', x: pt.x, y: pt.y });
    for (const f of SPICE.fullCircuit(lv, SPICE.emptyCircuit()).comps) assert.ok(gap(r, rectAt(f)) >= 20, f.id + ' ' + JSON.stringify(pt));
    assert.ok(r[1] >= 20 && r[3] <= H - 20);
  });
});

/* ---------------------------------------------------------------------------
 * E6
 * ------------------------------------------------------------------------- */

describe('E6: one open-input warning per part', () => {
  const LV = mkLevel({ id: 'w-1', inputs: ['A', 'B'], outputs: ['Y'], rails: true });

  it('five open inputs of a chip give one warning with the count', () => {
    const c = circuit([{ id: 'X1', type: 'ADD4' }],
      [['IN:A.P', 'X1.A1'], ['IN:A.P', 'X1.A0'], ['IN:B.P', 'X1.B1'], ['IN:B.P', 'X1.B0'], ['X1.S0', 'OUT:Y.P']]);
    const r = SPICE.simulate(LV, c, { A: 1, B: 0 });
    assert.deepEqual(r.warnings, ['X1 有 5 个输入引脚没接导线，先按 0 来算']);
    assert.equal(r.outputs.Y, 1);
    assert.equal(r.ok, true);
  });

  it('one open input is still named; every part gets its own warning; a wired-up part gets none', () => {
    const c = circuit([{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'MUX' }, { id: 'X3', type: 'AND' }, { id: 'X4', type: 'NOT' }],
      [['IN:A.P', 'X1.A'], ['X1.Y', 'OUT:Y.P'], ['IN:A.P', 'X2.S'], ['IN:A.P', 'X3.A'], ['IN:B.P', 'X3.B'], ['X2.A', 'X4.A']]);
    const r = SPICE.simulate(LV, c, { A: 1 });
    assert.deepEqual(r.warnings, [
      'X1 的输入引脚 B 没接导线，先按 0 来算',
      'X2 有 2 个输入引脚没接导线，先按 0 来算',
      'X4 的输入引脚 A 没有接到任何信号源，先按 0 来算',
    ]);
  });

  it('inputs on GND are connected: no warning', () => {
    const c = circuit([{ id: 'X1', type: 'ADD4' }], [['IN:A.P', 'X1.A0'], ['IN:B.P', 'X1.B0'], ['X1.S0', 'OUT:Y.P']]
      .concat(['A3', 'A2', 'A1', 'B3', 'B2', 'B1', 'CIN'].map((p) => ['GND.P', 'X1.' + p])));
    assert.deepEqual(SPICE.simulate(LV, c, { A: 1, B: 1 }).warnings, []);
  });

  it('the side levels that leave inputs open by design warn once per part, on every row', () => {
    const lv = v14('alu-7s1');
    const r = SPICE.runLevel(lv, lv.solution);
    for (const row of r.rows) assert.deepEqual(row.sim.warnings, ['X1 有 4 个输入引脚没接导线，先按 0 来算']);
  });
});

/* ---------------------------------------------------------------------------
 * E8
 * ------------------------------------------------------------------------- */

describe('E8: the netlist header names the pin order of the big chips in use', () => {
  const NOTE = {
    ADD4: '* ADD4: A3 A2 A1 A0 B3 B2 B1 B0 CIN → COUT S3 S2 S1 S0',
    SUB4: '* SUB4: A3 A2 A1 A0 B3 B2 B1 B0 → C D3 D2 D1 D0',
    CMP4: '* CMP4: A3 A2 A1 A0 B3 B2 B1 B0 → GT EQ LT',
    MUL2: '* MUL2: A1 A0 B1 B0 → P3 P2 P1 P0',
    ALU1: '* ALU1: F1 F0 A B CIN → Y COUT',
    ALU4: '* ALU4: F1 F0 A3 A2 A1 A0 B3 B2 B1 B0 → C Y3 Y2 Y1 Y0 Z',
  };
  const notes = (lv, c) => SPICE.toNetlist(lv, c).header.split('\n').filter((s) => /^\* [A-Z0-9]+: /.test(s));

  it('one comment per chip type, in order of first use, before .SUBCKT', () => {
    const lv = mkLevel({ id: 'h-1' });
    const c = circuit([{ id: 'X1', type: 'SUB4' }, { id: 'X2', type: 'ADD4' }, { id: 'X3', type: 'SUB4' }, { id: 'X4', type: 'FA' }, { id: 'X5', type: 'NAND' }], []);
    const header = SPICE.toNetlist(lv, c).header.split('\n');
    assert.deepEqual(header.slice(1), ['* 门级网表：每个 X 实例调用一个已造好的子电路', NOTE.SUB4, NOTE.ADD4, '.SUBCKT H1 A B Y']);
  });

  it('every tier-4 chip has its comment; the comment is the order of the X line', () => {
    const lv = mkLevel({ id: 'h-2' });
    for (const t of Object.keys(NOTE)) {
      assert.deepEqual(notes(lv, circuit([{ id: 'X1', type: t }], [])), [NOTE[t]]);
      const pins = NOTE[t].replace(/^\* \w+: /, '').replace(' →', '').split(' ');
      assert.deepEqual(pins, SPICE.LIB[t].pins.map((p) => p.name));
    }
  });

  it('rule: more than three inputs. Gates, MUX, MAJ, HA and FA get no comment', () => {
    const lv = mkLevel({ id: 'h-3' });
    for (const t of Object.keys(SPICE.LIB)) {
      if (SPICE.LIB[t].mode !== 'gate') continue;
      const ins = SPICE.LIB[t].pins.filter((p) => p.dir === 'in').length;
      // v1.5: a clocked part always gets one (it names the clock pin), tests/engine-v15.test.js
      assert.equal(notes(lv, circuit([{ id: 'X1', type: t }], [])).length, ins > 3 || SPICE.LIB[t].clocked ? 1 : 0, t);
    }
    for (const t of ['NAND', 'MUX', 'MAJ', 'HA', 'FA']) assert.deepEqual(notes(lv, circuit([{ id: 'X1', type: t }], [])), []);
  });

  it('the headers of the shipped tiers (晶体管, 门电路, 半加器) do not change', () => {
    const levels = SPICE.LEVELS.filter((l) => ['mos', 'gate', 'adder'].includes(l.tier));
    assert.ok(levels.length >= 46);
    for (const lv of levels) {
      const h = SPICE.toNetlist(lv, lv.solution).header;
      assert.ok(!/→|常量/.test(h), lv.id + '\n' + h);
    }
  });

  it('the references of tier 4', () => {
    assert.deepEqual(notes(v14('alu-1'), v14('alu-1').solution), []);
    assert.deepEqual(notes(v14('alu-2'), v14('alu-2').solution), [NOTE.ADD4]);
    assert.deepEqual(notes(v14('alu-7'), v14('alu-7').solution), [NOTE.ALU1]);
    assert.deepEqual(notes(v14('alu-7s1'), v14('alu-7s1').solution), [NOTE.ALU4]);
    const h = SPICE.toNetlist(v14('alu-2'), v14('alu-2').solution).header.split('\n');
    assert.deepEqual(h.slice(1), ['* 门级网表：每个 X 实例调用一个已造好的子电路', '* vdd = 常量 1，0 = 常量 0', NOTE.ADD4,
      '.SUBCKT ALU2 A3 A2 A1 A0 B3 B2 B1 B0 C D3 D2 D1 D0']);
  });

  // review P2-6: level alu-1 was `.SUBCKT ALU1` and alu-4 `.SUBCKT ALU4`, the names of two chips
  it('no level\'s .SUBCKT name is a part type; only the two that would be change', () => {
    const name = (lv) => { const m = /^\.SUBCKT (\S+)/m.exec(SPICE.toNetlist(lv, lv.solution).header); return m && m[1]; };
    const seen = new Set();
    for (const lv of SPICE.LEVELS) {
      const n = name(lv);
      if (n === null) continue; // transistor levels have no .SUBCKT
      if (lv.mode === 'analog') { assert.equal(n, 'INV', lv.id + ': the deck of a level in volts holds the definition of the part it calls'); continue; }
      assert.ok(!SPICE.LIB[n], lv.id + ' -> ' + n);
      assert.ok(/^[A-Z][A-Z0-9_]*$/.test(n), n);
      assert.ok(!seen.has(n), 'twice: ' + n); seen.add(n);
      const old = lv.id.replace(/-/g, '').toUpperCase();
      if (!SPICE.LIB[old]) assert.equal(n, old, lv.id);
    }
    assert.equal(name(v14('alu-1')), 'ALU_1');
    assert.equal(name(v14('alu-4')), 'ALU_4');
    assert.equal(name(v14('alu-6')), 'ALU6');
    assert.equal(name(mkLevel({ id: 'add-4' })), 'ADD_4');
    assert.equal(name(mkLevel({ id: 'nand' })), 'NAND_');
  });
});
