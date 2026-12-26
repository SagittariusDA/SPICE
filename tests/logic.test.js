'use strict';
// Unit tests for src/logic.js — run: node --test tests/logic.test.js
// Uses small hand-made level objects only (no dependency on src/levels.js).
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const SPICE = require('../src/logic.js');

/* ---------------------------------------------------------------------------
 * Helpers
 * ------------------------------------------------------------------------- */

function split(key) {
  const i = key.lastIndexOf('.');
  return { comp: key.slice(0, i), pin: key.slice(i + 1) };
}
/** circuit([{id,type,x,y}], [['M1.S','VDD.P'], ...]) */
function circuit(comps, pairs) {
  return {
    comps: comps.map((c, i) => Object.assign({ x: 300 + 100 * (i % 5), y: 150 + 100 * Math.floor(i / 5) }, c)),
    wires: (pairs || []).map(([a, b], i) => ({ id: 'w' + (i + 1), a: split(a), b: split(b) })),
  };
}
/** Canonical net partition of the full circuit: sorted list of "pin,pin,..." strings. */
function netPartition(level, c) {
  const an = SPICE._logic.analyse(level, SPICE.fullCircuit(level, c));
  return an.nets.map((n) => n.pins.slice().sort().join(',')).sort();
}
function compsSig(c) {
  return c.comps.map((x) => [x.id, x.type, x.value == null ? '' : x.value, x.x, x.y].join('|')).sort();
}
function rowsOf(level, c) {
  return level.tests.map((t) => SPICE.simulate(level, c, t.inputs).outputs);
}
function mkLevel(o) {
  return Object.assign({
    id: 't-1', tier: 'gate', num: 1, title: '测试', mode: 'gate', rails: false,
    inputs: ['A', 'B'], outputs: ['Y'], palette: [], maxParts: null, locked: [], lockedWires: [],
    tests: [], solution: null,
  }, o);
}
const lineWithComment = (code, comment) => code.padEnd(23) + '; ' + comment;

/* ---------------------------------------------------------------------------
 * Hand-made levels
 * ------------------------------------------------------------------------- */

const notTT = (ins) => ({ Y: ins.A ? 0 : 1 });

// mos-4 like: CMOS inverter
const CMOS_INV = circuit(
  [{ id: 'M1', type: 'PMOS', x: 500, y: 200 }, { id: 'M2', type: 'NMOS', x: 500, y: 400 }],
  [['M1.S', 'VDD.P'], ['M1.G', 'IN:A.P'], ['M1.D', 'OUT:Y.P'], ['M2.D', 'OUT:Y.P'], ['M2.G', 'IN:A.P'], ['M2.S', 'GND.P']]);
const LV_INV = mkLevel({
  id: 'mos-4', tier: 'mos', num: 4, title: 'CMOS 反相器', mode: 'switch', rails: true,
  inputs: ['A'], outputs: ['Y'], palette: ['NMOS', 'PMOS', 'R'],
  tests: SPICE.truthTable(['A'], ['Y'], notTT), solution: CMOS_INV,
});

// mos-5 like: CMOS NAND
const CMOS_NAND = circuit(
  [{ id: 'M1', type: 'PMOS' }, { id: 'M2', type: 'PMOS' }, { id: 'M3', type: 'NMOS' }, { id: 'M4', type: 'NMOS' }],
  [['M1.S', 'VDD.P'], ['M2.S', 'VDD.P'], ['M1.D', 'OUT:Y.P'], ['M2.D', 'OUT:Y.P'], ['M1.G', 'IN:A.P'], ['M2.G', 'IN:B.P'],
    ['M3.D', 'OUT:Y.P'], ['M3.G', 'IN:A.P'], ['M3.S', 'M4.D'], ['M4.G', 'IN:B.P'], ['M4.S', 'GND.P']]);
const LV_NAND = mkLevel({
  id: 'mos-5', tier: 'mos', num: 5, title: 'CMOS 与非门', mode: 'switch', rails: true,
  palette: ['NMOS', 'PMOS'], maxParts: 8,
  tests: SPICE.truthTable(['A', 'B'], ['Y'], ({ A, B }) => ({ Y: A && B ? 0 : 1 })), solution: CMOS_NAND,
});

// mos-2 like: locked pull-up R0 + player NMOS
const LV_PULL = mkLevel({
  id: 'mos-2', tier: 'mos', num: 2, title: 'N 管下拉', mode: 'switch', rails: true,
  inputs: ['A'], outputs: ['Y'], palette: ['NMOS'],
  locked: [{ id: 'R0', type: 'R', x: 700, y: 160, value: 10000 }],
  lockedWires: [
    { id: 'L1', a: { comp: 'VDD', pin: 'P' }, b: { comp: 'R0', pin: '1' } },
    { id: 'L2', a: { comp: 'R0', pin: '2' }, b: { comp: 'OUT:Y', pin: 'P' } },
  ],
  tests: SPICE.truthTable(['A'], ['Y'], notTT),
});
const PULL_NMOS = circuit([{ id: 'M1', type: 'NMOS', x: 700, y: 400 }],
  [['M1.D', 'OUT:Y.P'], ['M1.G', 'IN:A.P'], ['M1.S', 'GND.P']]);
LV_PULL.solution = PULL_NMOS;

// mos-1 like: no rails, just a wire
const LV_WIRE = mkLevel({
  id: 'mos-1', tier: 'mos', num: 1, title: '接通', mode: 'switch', rails: false,
  inputs: ['A'], outputs: ['Y'], palette: [],
  tests: SPICE.truthTable(['A'], ['Y'], ({ A }) => ({ Y: A })),
});
const WIRE_AY = circuit([], [['IN:A.P', 'OUT:Y.P']]);
LV_WIRE.solution = WIRE_AY;

// gate-5 like: XOR from 4 NANDs
const XOR4 = circuit(
  [{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'NAND' }, { id: 'X3', type: 'NAND' }, { id: 'X4', type: 'NAND' }],
  [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['IN:A.P', 'X2.A'], ['X1.Y', 'X2.B'], ['IN:B.P', 'X3.A'], ['X1.Y', 'X3.B'],
    ['X2.Y', 'X4.A'], ['X3.Y', 'X4.B'], ['X4.Y', 'OUT:Y.P']]);
const LV_XOR = mkLevel({
  id: 'gate-5', tier: 'gate', num: 5, title: '异或门', palette: ['NAND', 'NOT', 'AND', 'OR', 'NOR'],
  tests: SPICE.truthTable(['A', 'B'], ['Y'], ({ A, B }) => ({ Y: A ^ B })), solution: XOR4,
});

// a gate level that allows everything (for misc gate tests)
const ALL_GATES = ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ', 'HA', 'FA'];
const LV_G = mkLevel({ id: 'g-any', palette: ALL_GATES, inputs: ['A', 'B', 'C'], outputs: ['Y', 'Z'] });

/* ---------------------------------------------------------------------------
 * 1. Library
 * ------------------------------------------------------------------------- */

describe('SPICE.LIB', () => {
  const table = {
    IN: ['io', 'P:out'], OUT: ['io', 'P:in'], VDD: ['io', 'P:out'], GND: ['io', 'P:out'],
    NMOS: ['switch', 'D:io G:in S:io'], PMOS: ['switch', 'D:io G:in S:io'], R: ['switch', '1:io 2:io'],
    NAND: ['gate', 'A:in B:in Y:out', 1, 1], NOT: ['gate', 'A:in Y:out', 1, 1], AND: ['gate', 'A:in B:in Y:out', 2, 2],
    OR: ['gate', 'A:in B:in Y:out', 3, 2], NOR: ['gate', 'A:in B:in Y:out', 4, 3], XOR: ['gate', 'A:in B:in Y:out', 4, 3],
    XNOR: ['gate', 'A:in B:in Y:out', 5, 4], MUX: ['gate', 'A:in B:in S:in Y:out', 4, 3],
    MAJ: ['gate', 'A:in B:in C:in Y:out', 6, 4], HA: ['gate', 'A:in B:in S:out C:out', 5, 3],
    FA: ['gate', 'A:in B:in CIN:in S:out COUT:out', 9, 6],
    ADD4: ['gate', 'A3:in A2:in A1:in A0:in B3:in B2:in B1:in B0:in CIN:in COUT:out S3:out S2:out S1:out S0:out', 36, 12],
    SUB4: ['gate', 'A3:in A2:in A1:in A0:in B3:in B2:in B1:in B0:in C:out D3:out D2:out D1:out D0:out', 40, 13],
    CMP4: ['gate', 'A3:in A2:in A1:in A0:in B3:in B2:in B1:in B0:in GT:out EQ:out LT:out', 44, 14],
    MUL2: ['gate', 'A1:in A0:in B1:in B0:in P3:out P2:out P1:out P0:out', 14, 4],
    ALU1: ['gate', 'F1:in F0:in A:in B:in CIN:in Y:out COUT:out', 25, 11],
    ALU4: ['gate', 'F1:in F0:in A3:in A2:in A1:in A0:in B3:in B2:in B1:in B0:in C:out Y3:out Y2:out Y1:out Y0:out Z:out', 104, 22],
  };

  it('has every required type with mode, pins (SPICE order), cost and delay from the contract', () => {
    for (const [type, [mode, pins, cost, delay]] of Object.entries(table)) {
      const e = SPICE.LIB[type];
      assert.ok(e, type + ' missing');
      assert.equal(e.type, type);
      assert.equal(e.mode, mode, type);
      assert.equal(e.pins.map((p) => p.name + ':' + p.dir).join(' '), pins, type);
      assert.equal(typeof e.name, 'string');
      assert.ok(/[\u4e00-\u9fff]/.test(e.name), type + ' name should be Chinese');
      assert.ok(/[\u4e00-\u9fff]/.test(e.desc), type + ' desc should be Chinese');
      assert.equal(typeof e.short, 'string');
      if (mode === 'gate') {
        assert.equal(e.cost, cost, type + ' cost');
        assert.equal(e.delay, delay, type + ' delay');
        assert.equal(typeof e.eval, 'function');
      }
    }
    assert.equal(SPICE.LIB.NMOS.spice, 'M');
    assert.equal(SPICE.LIB.PMOS.spice, 'M');
    assert.equal(SPICE.LIB.R.spice, 'R');
    assert.equal(SPICE.LIB.R.defaultValue, 10000);
  });

  const ref = {
    NAND: (a, b) => [1 - (a & b)],
    NOT: (a) => [1 - a],
    AND: (a, b) => [a & b],
    OR: (a, b) => [a | b],
    NOR: (a, b) => [1 - (a | b)],
    XOR: (a, b) => [a ^ b],
    XNOR: (a, b) => [1 - (a ^ b)],
    MUX: (a, b, s) => [s ? b : a],
    MAJ: (a, b, c) => [a + b + c >= 2 ? 1 : 0],
    HA: (a, b) => [a ^ b, a & b],
    FA: (a, b, c) => [(a + b + c) & 1, (a + b + c) >> 1],
    ...(() => {
      // independent arithmetic spec of the tier-4 chips (MSB-first pins)
      const P = require('../tools/design-v14/parts.js').PARTS;
      const o = {};
      for (const t of ['ADD4', 'SUB4', 'CMP4', 'MUL2', 'ALU1', 'ALU4']) o[t] = (...v) => P[t].fn(v);
      return o;
    })(),
  };
  for (const [type, fn] of Object.entries(ref)) {
    it(type + ' truth table', () => {
      const lib = SPICE.LIB[type];
      const nIn = lib.pins.filter((p) => p.dir === 'in').length;
      for (let m = 0; m < (1 << nIn); m++) {
        const ins = [];
        for (let i = 0; i < nIn; i++) ins.push((m >> (nIn - 1 - i)) & 1);
        assert.deepEqual(lib.eval(ins), fn(...ins), type + '(' + ins.join(',') + ')');
      }
    });
  }

  it('loads as a plain browser script: no module, no DOM', () => {
    const vm = require('node:vm');
    const fs = require('node:fs');
    const path = require('node:path');
    const ctx = vm.createContext({});
    // (v1.3: its messages are keyed strings, so the string table and i18n.js come first, as in the build)
    for (const f of ['i18n/zh-CN.js', 'i18n.js', 'logic.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8'), ctx);
    const S = vm.runInContext('SPICE', ctx);
    assert.equal(typeof S.simulate, 'function');
    assert.equal(S.runLevel(LV_XOR, XOR4).passed, true);
    // by itself it still runs; a message is then only its key
    const alone = vm.createContext({});
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'src', 'logic.js'), 'utf8'), alone);
    assert.equal(vm.runInContext('SPICE', alone).runLevel(LV_XOR, XOR4).passed, true);
  });

  it('pinKey joins component id and pin name', () => {
    assert.equal(SPICE.pinKey('X1', 'Y'), 'X1.Y');
    assert.equal(SPICE.pinKey('IN:A', 'P'), 'IN:A.P');
  });
});

/* ---------------------------------------------------------------------------
 * 2. Circuit model helpers
 * ------------------------------------------------------------------------- */

describe('circuit model helpers', () => {
  it('levelFixedComps: default layout, rails only when level.rails === true', () => {
    const f = SPICE.levelFixedComps(LV_INV);
    assert.deepEqual(f.map((c) => [c.id, c.type, c.name, c.x, c.y]), [
      ['IN:A', 'IN', 'A', 70, 300], ['OUT:Y', 'OUT', 'Y', 930, 300], ['VDD', 'VDD', 'VDD', 500, 40], ['GND', 'GND', 'GND', 500, 560],
    ]);
    const g = SPICE.levelFixedComps(mkLevel({ inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['S2', 'S1', 'S0'] }));
    assert.deepEqual(g.map((c) => [c.id, c.x, c.y]), [
      ['IN:A1', 70, 120], ['IN:A0', 70, 240], ['IN:B1', 70, 360], ['IN:B0', 70, 480],
      ['OUT:S2', 930, 120], ['OUT:S1', 930, 300], ['OUT:S0', 930, 480],
    ]);
    for (const c of g) assert.ok(c.y >= 120 && c.y <= 480);
  });

  it('levelFixedComps: level.layout overrides positions', () => {
    const f = SPICE.levelFixedComps(mkLevel({ layout: { 'IN:B': { x: 100, y: 500 }, GND: { x: 1, y: 2 } }, rails: true }));
    const b = f.find((c) => c.id === 'IN:B');
    assert.deepEqual([b.x, b.y], [100, 500]);
    const gnd = f.find((c) => c.id === 'GND');
    assert.deepEqual([gnd.x, gnd.y], [1, 2]);
  });

  it('fullCircuit = fixed + locked + player comps, locked wires + player wires (inputs untouched)', () => {
    const before = JSON.stringify(PULL_NMOS);
    const full = SPICE.fullCircuit(LV_PULL, PULL_NMOS);
    assert.deepEqual(full.comps.map((c) => c.id), ['IN:A', 'OUT:Y', 'VDD', 'GND', 'R0', 'M1']);
    assert.equal(full.comps.find((c) => c.id === 'R0').locked, true);
    assert.deepEqual(full.wires.map((w) => w.id), ['L1', 'L2', 'w1', 'w2', 'w3']);
    assert.equal(JSON.stringify(PULL_NMOS), before);
    // a player comp that reuses a reserved id is ignored
    const bad = SPICE.fullCircuit(LV_PULL, { comps: [{ id: 'R0', type: 'R', x: 0, y: 0 }], wires: [] });
    assert.equal(bad.comps.filter((c) => c.id === 'R0').length, 1);
    assert.equal(bad.comps.find((c) => c.id === 'R0').locked, true);
  });

  it('nextId: smallest free id per prefix, never a locked id', () => {
    assert.equal(SPICE.nextId(LV_INV, SPICE.emptyCircuit(), 'NMOS'), 'M1');
    assert.equal(SPICE.nextId(LV_INV, CMOS_INV, 'PMOS'), 'M3');
    assert.equal(SPICE.nextId(LV_INV, { comps: [{ id: 'M1' }, { id: 'M3' }], wires: [] }, 'NMOS'), 'M2');
    assert.equal(SPICE.nextId(LV_INV, CMOS_INV, 'R'), 'R1');
    assert.equal(SPICE.nextId(LV_XOR, XOR4, 'NAND'), 'X5');
    assert.equal(SPICE.nextId(LV_XOR, { comps: [{ id: 'x1' }], wires: [] }, 'NOT'), 'X2');
    const lv = mkLevel({ mode: 'switch', locked: [{ id: 'M1', type: 'NMOS', x: 0, y: 0 }, { id: 'R1', type: 'R', x: 0, y: 0 }] });
    assert.equal(SPICE.nextId(lv, SPICE.emptyCircuit(), 'PMOS'), 'M2');
    assert.equal(SPICE.nextId(lv, SPICE.emptyCircuit(), 'R'), 'R2');
  });

  it('nextWireId: smallest free w<n> (also avoiding locked wire ids when the level is given)', () => {
    assert.equal(SPICE.nextWireId(SPICE.emptyCircuit()), 'w1');
    assert.equal(SPICE.nextWireId(CMOS_INV), 'w7');
    assert.equal(SPICE.nextWireId({ comps: [], wires: [{ id: 'w1' }, { id: 'w3' }] }), 'w2');
    assert.equal(SPICE.nextWireId(SPICE.emptyCircuit(), { lockedWires: [{ id: 'w1' }] }), 'w2');
  });

  it('autoPlace: on the 20-grid, deterministic, never throws on a full board', () => {
    const c = SPICE.emptyCircuit();
    const first = SPICE.autoPlace(LV_INV, c, 'NMOS');
    assert.deepEqual(first, SPICE.autoPlace(LV_INV, c, 'NMOS'));
    assert.equal(first.x % 20, 0); assert.equal(first.y % 20, 0);
    // a completely full board still returns a grid spot on the board
    const crowd = { comps: [], wires: [] };
    for (let x = 200; x <= 800; x += 40) for (let y = 100; y <= 500; y += 40) crowd.comps.push({ id: 'X' + crowd.comps.length, type: 'NOT', x, y });
    const p = SPICE.autoPlace(LV_XOR, crowd, 'NOT');
    assert.ok(p.x >= 80 && p.x <= 920 && p.y >= 40 && p.y <= 560, JSON.stringify(p));
    assert.equal(p.x % 20, 0); assert.equal(p.y % 20, 0);
    assert.deepEqual(p, SPICE.autoPlace(LV_XOR, crowd, 'NOT'));
    // odd input never throws
    assert.ok(SPICE.autoPlace(LV_XOR, null, 'NOPE'));
    assert.ok(SPICE.autoPlace(mkLevel({ inputs: [], outputs: [] }), SPICE.emptyCircuit(), 'NAND'));
  });

  it('cloneCircuit is deep; emptyCircuit is empty', () => {
    const c = SPICE.cloneCircuit(CMOS_INV);
    assert.deepEqual(c, CMOS_INV);
    c.comps[0].x = 1; c.wires[0].a.pin = 'Q';
    assert.notEqual(CMOS_INV.comps[0].x, 1);
    assert.notEqual(CMOS_INV.wires[0].a.pin, 'Q');
    assert.deepEqual(SPICE.emptyCircuit(), { comps: [], wires: [] });
    assert.deepEqual(SPICE.cloneCircuit(null), { comps: [], wires: [] });
  });
});

/* ---------------------------------------------------------------------------
 * 4. Simulation — switch mode
 * ------------------------------------------------------------------------- */

describe('simulate: switch mode', () => {
  it('CMOS inverter: strong outputs, transistor states, no warnings', () => {
    const r0 = SPICE.simulate(LV_INV, CMOS_INV, { A: 0 });
    assert.equal(r0.ok, true); assert.equal(r0.status, 'ok');
    assert.deepEqual(r0.outputs, { Y: 1 });
    assert.deepEqual(r0.transistors, { M1: true, M2: false });
    assert.equal(r0.nets[r0.netOfPin['OUT:Y.P']].strength, 'strong');
    assert.equal(r0.nets[r0.netOfPin['OUT:Y.P']].name, 'Y');
    assert.deepEqual(r0.warnings, []);
    assert.equal(r0.pinValues['M2.D'], 1);
    assert.equal(r0.pinValues['GND.P'], 0);
    const r1 = SPICE.simulate(LV_INV, CMOS_INV, { A: 1 });
    assert.deepEqual(r1.outputs, { Y: 0 });
    assert.deepEqual(r1.transistors, { M1: false, M2: true });
    // every pin of the full circuit has a value and a net
    for (const c of SPICE.fullCircuit(LV_INV, CMOS_INV).comps) {
      for (const p of SPICE.LIB[c.type].pins) {
        const k = SPICE.pinKey(c.id, p.name);
        assert.ok(k in r1.pinValues, k);
        assert.ok(r1.nets[r1.netOfPin[k]].pins.includes(k));
      }
    }
  });

  it('CMOS NAND: all four rows', () => {
    assert.deepEqual(rowsOf(LV_NAND, CMOS_NAND), [{ Y: 1 }, { Y: 1 }, { Y: 1 }, { Y: 0 }]);
    const r = SPICE.simulate(LV_NAND, CMOS_NAND, { A: 1, B: 1 });
    assert.equal(r.nets[r.netOfPin['M3.S']].value, 0); // the series node is pulled down too
    assert.equal(r.nets[r.netOfPin['OUT:Y.P']].strength, 'strong');
  });

  it('resistor pull-up + NMOS: weak 1 / strong 0', () => {
    const r0 = SPICE.simulate(LV_PULL, PULL_NMOS, { A: 0 });
    assert.equal(r0.outputs.Y, 1);
    assert.equal(r0.nets[r0.netOfPin['OUT:Y.P']].strength, 'weak');
    const r1 = SPICE.simulate(LV_PULL, PULL_NMOS, { A: 1 });
    assert.equal(r1.ok, true);
    assert.equal(r1.outputs.Y, 0);
    assert.equal(r1.nets[r1.netOfPin['OUT:Y.P']].strength, 'strong');
  });

  it('current hints orient every wire away from where its level comes from', () => {
    const flow = (sim, a, b) => (sim.current.some((c) => c.from === a && c.to === b) ? 1
      : sim.current.some((c) => c.from === b && c.to === a) ? -1 : 0);
    // A = 0: Y is pulled up through the locked resistor
    const r0 = SPICE.simulate(LV_PULL, PULL_NMOS, { A: 0 });
    assert.equal(flow(r0, 'VDD.P', 'R0.1'), 1);
    assert.equal(flow(r0, 'R0.2', 'OUT:Y.P'), 1);
    assert.equal(flow(r0, 'OUT:Y.P', 'M1.D'), 1);
    assert.equal(flow(r0, 'IN:A.P', 'M1.G'), 1);
    // A = 1: the NMOS drives Y strongly, so the Y wires now start at M1.D
    const r1 = SPICE.simulate(LV_PULL, PULL_NMOS, { A: 1 });
    assert.equal(flow(r1, 'M1.D', 'OUT:Y.P'), 1);
    assert.equal(flow(r1, 'OUT:Y.P', 'R0.2'), 1);
    assert.equal(r1.current.length, 5); // one hint per wire
    // gate mode: from the driver, also along a chain of input pins
    const g = SPICE.simulate(LV_XOR, XOR4, { A: 1, B: 0 });
    assert.equal(flow(g, 'X1.Y', 'X2.B'), 1);
    assert.equal(flow(g, 'IN:A.P', 'X1.A'), 1);
    assert.equal(flow(g, 'X4.Y', 'OUT:Y.P'), 1);
    const chain = SPICE.simulate(LV_G, circuit([{ id: 'X1', type: 'NOT' }, { id: 'X2', type: 'NOT' }], [['X2.A', 'X1.A'], ['X1.A', 'IN:A.P']]), {});
    assert.equal(flow(chain, 'IN:A.P', 'X1.A'), 1);
    assert.equal(flow(chain, 'X1.A', 'X2.A'), 1);
    // undriven nets get no hint
    const z = SPICE.simulate(LV_G, circuit([{ id: 'X1', type: 'NOT' }], [['X1.A', 'OUT:Z.P']]), {});
    assert.equal(flow(z, 'X1.A', 'OUT:Z.P'), 0);
  });

  it('resistors: chains pass weak values, a divider gives weak X, nothing gives Z', () => {
    const lv = mkLevel({ mode: 'switch', rails: true, inputs: ['A'], outputs: ['Y'], palette: ['R'] });
    const chain = circuit([{ id: 'R1', type: 'R' }, { id: 'R2', type: 'R' }], [['VDD.P', 'R1.1'], ['R1.2', 'R2.1'], ['R2.2', 'OUT:Y.P']]);
    let r = SPICE.simulate(lv, chain, {});
    assert.equal(r.outputs.Y, 1); assert.equal(r.nets[r.netOfPin['OUT:Y.P']].strength, 'weak');
    const divider = circuit([{ id: 'R1', type: 'R' }, { id: 'R2', type: 'R' }], [['VDD.P', 'R1.1'], ['R1.2', 'OUT:Y.P'], ['OUT:Y.P', 'R2.1'], ['R2.2', 'GND.P']]);
    r = SPICE.simulate(lv, divider, {});
    assert.equal(r.outputs.Y, 'X'); assert.equal(r.nets[r.netOfPin['OUT:Y.P']].strength, 'weak');
    assert.equal(r.ok, true); // a divider wastes current but is not a short
    const fl = circuit([{ id: 'R1', type: 'R' }], [['R1.1', 'OUT:Y.P']]);
    r = SPICE.simulate(lv, fl, {});
    assert.equal(r.outputs.Y, 'Z'); assert.equal(r.nets[r.netOfPin['OUT:Y.P']].strength, null);
  });

  it('short circuit: NMOS straight from VDD to GND', () => {
    const c = circuit([{ id: 'M1', type: 'NMOS' }], [['M1.D', 'VDD.P'], ['M1.G', 'IN:A.P'], ['M1.S', 'GND.P'], ['M1.D', 'OUT:Y.P']]);
    const off = SPICE.simulate(LV_INV, c, { A: 0 });
    assert.equal(off.ok, true); assert.deepEqual(off.shortNets, []);
    const r = SPICE.simulate(LV_INV, c, { A: 1 });
    assert.equal(r.ok, false);
    assert.equal(r.status, 'short');
    assert.equal(r.message, '短路！电源和地被直接接通');
    assert.equal(r.outputs.Y, 'X');
    assert.ok(r.shortNets.includes(r.netOfPin['VDD.P']));
    assert.ok(r.shortNets.includes(r.netOfPin['GND.P']));
    assert.equal(r.nets[r.netOfPin['GND.P']].value, 'X');
    assert.equal(r.transistors.M1, true);
  });

  it('short circuit: an input switch wired straight to ground names the input', () => {
    const c = circuit([], [['IN:A.P', 'GND.P']]);
    const r = SPICE.simulate(LV_INV, c, { A: 1 });
    assert.equal(r.status, 'short');
    assert.match(r.message, /^短路！输入 A（1）和地被直接接通$/);
    assert.equal(SPICE.simulate(LV_INV, c, { A: 0 }).ok, true);
  });

  it('floating gate: warning, transistor state null, output Z', () => {
    const c = circuit([{ id: 'M1', type: 'NMOS' }, { id: 'M2', type: 'PMOS' }],
      [['M1.D', 'OUT:Y.P'], ['M1.S', 'GND.P'], ['M2.S', 'VDD.P'], ['M2.D', 'OUT:Y.P'], ['M2.G', 'IN:A.P']]);
    const r = SPICE.simulate(LV_INV, c, { A: 1 });
    assert.ok(r.warnings.includes('M1 的栅极悬空'), r.warnings.join());
    assert.equal(r.transistors.M1, null);
    assert.equal(r.transistors.M2, false);
    assert.equal(r.outputs.Y, 'Z');
    assert.equal(r.ok, true);
  });

  it('gate on the middle of a short: "栅极电平冲突" warning', () => {
    const c = circuit([{ id: 'M1', type: 'NMOS' }, { id: 'M3', type: 'NMOS' }, { id: 'M2', type: 'NMOS' }],
      [['M1.D', 'VDD.P'], ['M1.G', 'IN:A.P'], ['M1.S', 'M3.D'], ['M3.G', 'IN:A.P'], ['M3.S', 'GND.P'], ['M2.G', 'M1.S'], ['M2.D', 'OUT:Y.P']]);
    const r = SPICE.simulate(LV_INV, c, { A: 1 });
    assert.equal(r.status, 'short');
    assert.ok(r.warnings.includes('M2 的栅极电平冲突'), r.warnings.join());
    assert.equal(r.transistors.M2, null);
  });

  it('during a short, gates tied straight to a rail still see the rail level', () => {
    // PMOS always on (gate on GND) + NMOS on when A = 1: a short, not an oscillation
    const c = circuit([{ id: 'M1', type: 'PMOS' }, { id: 'M2', type: 'NMOS' }],
      [['M1.S', 'VDD.P'], ['M1.D', 'OUT:Y.P'], ['M1.G', 'GND.P'], ['M2.D', 'OUT:Y.P'], ['M2.G', 'IN:A.P'], ['M2.S', 'GND.P']]);
    const r = SPICE.simulate(LV_INV, c, { A: 1 });
    assert.equal(r.status, 'short');
    assert.deepEqual(r.transistors, { M1: true, M2: true });
    assert.deepEqual(r.warnings, []);
    assert.equal(r.nets[r.netOfPin['GND.P']].value, 'X'); // the whole shorted group reads X (contract §4.3)
    assert.equal(SPICE.simulate(LV_INV, c, { A: 0 }).outputs.Y, 1);
  });

  it('floating output: an unconnected OUT reads Z', () => {
    const r = SPICE.simulate(LV_INV, SPICE.emptyCircuit(), { A: 1 });
    assert.deepEqual(r.outputs, { Y: 'Z' });
    assert.equal(r.ok, true);
  });

  it('feedback that never settles: PMOS gate tied to its own drain with a pull-down', () => {
    const lv = mkLevel({
      mode: 'switch', rails: true, inputs: ['A'], outputs: ['Y'], palette: ['PMOS'],
      locked: [{ id: 'R0', type: 'R', x: 0, y: 0 }],
      lockedWires: [{ id: 'L1', a: { comp: 'OUT:Y', pin: 'P' }, b: { comp: 'R0', pin: '1' } }, { id: 'L2', a: { comp: 'R0', pin: '2' }, b: { comp: 'GND', pin: 'P' } }],
    });
    const c = circuit([{ id: 'M1', type: 'PMOS' }], [['M1.S', 'VDD.P'], ['M1.D', 'OUT:Y.P'], ['M1.G', 'OUT:Y.P']]);
    const r = SPICE.simulate(lv, c, { A: 0 });
    assert.equal(r.ok, false);
    assert.equal(r.status, 'oscillation');
    assert.match(r.message, /^电路在振荡，停不下来/);
  });

  it('no rails (mos-1): input wired straight to output', () => {
    assert.deepEqual(rowsOf(LV_WIRE, WIRE_AY), [{ Y: 0 }, { Y: 1 }]);
    const r = SPICE.simulate(LV_WIRE, WIRE_AY, { A: 1 });
    assert.equal(r.nets.length, 1);
    assert.equal(r.nets[0].strength, 'strong');
  });

  it('missing inputs default to 0', () => {
    assert.deepEqual(SPICE.simulate(LV_INV, CMOS_INV).outputs, { Y: 1 });
  });

  it('gate components in a switch level are ignored with a warning; bad wires are ignored', () => {
    const c = SPICE.cloneCircuit(CMOS_INV);
    c.comps.push({ id: 'X1', type: 'NAND', x: 0, y: 0 });
    c.wires.push({ id: 'w90', a: { comp: 'X1', pin: 'Y' }, b: { comp: 'OUT:Y', pin: 'P' } });
    c.wires.push({ id: 'w91', a: { comp: 'NOPE', pin: 'Q' }, b: { comp: 'OUT:Y', pin: 'P' } });
    c.wires.push({ id: 'w92', a: { comp: 'M1', pin: 'G' }, b: { comp: 'M1', pin: 'G' } });
    const r = SPICE.simulate(LV_INV, c, { A: 1 });
    assert.equal(r.outputs.Y, 0);
    assert.ok(r.warnings.some((w) => w.startsWith('X1（与非门）不能用在晶体管关卡')));
  });
});

/* ---------------------------------------------------------------------------
 * 4. Simulation — gate mode
 * ------------------------------------------------------------------------- */

describe('simulate: gate mode', () => {
  it('4-NAND XOR', () => {
    assert.deepEqual(rowsOf(LV_XOR, XOR4), [{ Y: 0 }, { Y: 1 }, { Y: 1 }, { Y: 0 }]);
    const r = SPICE.simulate(LV_XOR, XOR4, { A: 1, B: 0 });
    assert.equal(r.ok, true);
    assert.deepEqual(r.transistors, {});
    assert.deepEqual(r.shortNets, []);
    assert.equal(r.nets[r.netOfPin['X1.Y']].name, 'N1');
    assert.equal(r.nets[r.netOfPin['X1.Y']].strength, 'strong');
    assert.equal(r.pinValues['X1.Y'], 1);
  });

  it('every LIB gate evaluates through simulate (single-gate circuits)', () => {
    for (const type of ALL_GATES) {
      const lib = SPICE.LIB[type];
      const ins = lib.pins.filter((p) => p.dir === 'in');
      const outs = lib.pins.filter((p) => p.dir === 'out');
      const names = ['A', 'B', 'C'].slice(0, ins.length);
      const lv = mkLevel({ id: 'one-' + type, palette: [type], inputs: names, outputs: ['Y', 'Z'].slice(0, outs.length) });
      const pairs = ins.map((p, i) => ['IN:' + names[i] + '.P', 'X1.' + p.name])
        .concat(outs.map((p, i) => ['X1.' + p.name, 'OUT:' + ['Y', 'Z'][i] + '.P']));
      const c = circuit([{ id: 'X1', type }], pairs);
      for (let m = 0; m < (1 << ins.length); m++) {
        const bits = names.map((_, i) => (m >> (names.length - 1 - i)) & 1);
        const inputs = {}; names.forEach((n, i) => { inputs[n] = bits[i]; });
        const r = SPICE.simulate(lv, c, inputs);
        assert.equal(r.ok, true);
        assert.deepEqual(outs.map((_, i) => r.outputs[['Y', 'Z'][i]]), lib.eval(bits), type + ' ' + bits.join(''));
      }
    }
  });

  it('two drivers on one net = conflict', () => {
    const c = circuit([{ id: 'X1', type: 'NOT' }, { id: 'X2', type: 'NOT' }],
      [['IN:A.P', 'X1.A'], ['IN:B.P', 'X2.A'], ['X1.Y', 'OUT:Y.P'], ['X2.Y', 'OUT:Y.P']]);
    const r = SPICE.simulate(LV_G, c, { A: 0, B: 1 });
    assert.equal(r.ok, false);
    assert.equal(r.status, 'conflict');
    assert.match(r.message, /^两个输出接在了一起/);
    assert.match(r.message, /X1 的输出 Y/);
    assert.equal(r.outputs.Y, 'X');
    // input wired onto a gate output is a conflict too
    const c2 = circuit([{ id: 'X1', type: 'NOT' }], [['IN:A.P', 'X1.A'], ['X1.Y', 'IN:B.P'], ['X1.Y', 'OUT:Y.P']]);
    const r2 = SPICE.simulate(LV_G, c2, {});
    assert.equal(r2.status, 'conflict');
    assert.match(r2.message, /输入 B/);
  });

  it('X from a conflict only spreads where it matters (ternary evaluation)', () => {
    const c = circuit([{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'NAND' }],
      [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.A'], ['IN:C.P', 'X1.B'], ['X1.Y', 'OUT:Y.P'], ['IN:A.P', 'X2.A'], ['X2.Y', 'OUT:Z.P']]);
    const r0 = SPICE.simulate(LV_G, c, { A: 0, B: 1, C: 0 });
    assert.equal(r0.outputs.Y, 1); // NAND(X, 0) = 1
    const r1 = SPICE.simulate(LV_G, c, { A: 0, B: 1, C: 1 });
    assert.equal(r1.outputs.Y, 'X'); // NAND(X, 1) = X
  });

  it('NOT gate wired to itself oscillates', () => {
    const c = circuit([{ id: 'X1', type: 'NOT' }], [['X1.Y', 'X1.A'], ['X1.Y', 'OUT:Y.P']]);
    const r = SPICE.simulate(LV_G, c, {});
    assert.equal(r.ok, false);
    assert.equal(r.status, 'oscillation');
    assert.match(r.message, /^电路在振荡，停不下来/);
    assert.equal(r.outputs.Y, 'X');
  });

  it('a NAND latch: set/reset settle; "hold" is not decided by the inputs, so its outputs read X', () => {
    const c = circuit([{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'NAND' }],
      [['IN:A.P', 'X1.A'], ['X2.Y', 'X1.B'], ['IN:B.P', 'X2.B'], ['X1.Y', 'X2.A'], ['X1.Y', 'OUT:Y.P'], ['X2.Y', 'OUT:Z.P']]);
    const set = SPICE.simulate(LV_G, c, { A: 0, B: 1 });
    assert.equal(set.ok, true);
    assert.deepEqual(set.outputs, { Y: 1, Z: 0 });
    assert.deepEqual(SPICE.simulate(LV_G, c, { A: 1, B: 0 }).outputs, { Y: 0, Z: 1 });
    // A=B=1 keeps whatever state the latch had: a memoryless simulation cannot know it (review R8)
    const hold = SPICE.simulate(LV_G, c, { A: 1, B: 1 });
    assert.equal(hold.ok, true);
    assert.equal(hold.status, 'ok');
    assert.deepEqual(hold.outputs, { Y: 'X', Z: 'X' });
    assert.ok(hold.warnings.some((w) => /记住/.test(w)), hold.warnings.join());
  });

  it('a result that depends on a latch state fails however the parts are numbered (review R8)', () => {
    const lv = mkLevel({ id: 'g-not', inputs: ['A'], outputs: ['Y'], palette: ['NAND'], tests: SPICE.truthTable(['A'], ['Y'], notTT) });
    // Y = NAND(A, Q); Q comes from a NAND latch whose set/reset sit at a constant 1 (X4 has floating inputs)
    const latch = (q, other) => circuit(['X1', 'X2', 'X3', 'X4'].map((id) => ({ id, type: 'NAND' })),
      [['IN:A.P', 'X1.A'], [q + '.Y', 'X1.B'], ['X1.Y', 'OUT:Y.P'], ['X4.Y', other + '.A'], [q + '.Y', other + '.B'], ['X4.Y', q + '.A'], [other + '.Y', q + '.B']]);
    for (const [q, other] of [['X3', 'X2'], ['X2', 'X3']]) {
      const r = SPICE.runLevel(lv, latch(q, other));
      assert.equal(r.passed, false, 'Q = ' + q);
      assert.equal(r.rows[0].passed, true, 'A=0 gives 1 whatever Q is');
      assert.equal(r.rows[1].actual.Y, 'X');
      assert.match(r.rows[1].message, /^输出 Y 的值不确定：/);
    }
  });

  it('feedback whose outputs the inputs do decide is fine (no false alarm)', () => {
    // Y = NAND(A, NAND(A, A)) has no loop; Z = NAND(C, Z) is a loop that C = 0 cuts open
    const c = circuit([{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'NAND' }, { id: 'X3', type: 'NAND' }],
      [['IN:A.P', 'X1.A'], ['IN:A.P', 'X1.B'], ['IN:A.P', 'X2.A'], ['X1.Y', 'X2.B'], ['X2.Y', 'OUT:Y.P'],
        ['IN:C.P', 'X3.A'], ['X3.Y', 'X3.B'], ['X3.Y', 'OUT:Z.P']]);
    const r = SPICE.simulate(LV_G, c, { A: 1, C: 0 });
    assert.equal(r.ok, true);
    assert.deepEqual(r.outputs, { Y: 1, Z: 1 }); // NAND(0, loop) = 1 whatever the loop holds
    assert.ok(!r.warnings.some((w) => /记住/.test(w)));
  });

  it('unconnected gate input reads 0 with a warning; floating output = Z', () => {
    const c = circuit([{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'NOT' }], [['IN:A.P', 'X1.A'], ['X1.Y', 'OUT:Y.P']]);
    const r = SPICE.simulate(LV_G, c, { A: 1 });
    assert.equal(r.outputs.Y, 1); // NAND(1, 0)
    assert.ok(r.warnings.includes('X1 的输入引脚 B 没接导线，先按 0 来算'), r.warnings.join());
    assert.ok(r.warnings.includes('X2 的输入引脚 A 没接导线，先按 0 来算'));
    assert.equal(r.outputs.Z, 'Z');
    assert.equal(r.nets[r.netOfPin['OUT:Z.P']].strength, null);
    assert.equal(r.pinValues['X1.B'], 'Z');
    assert.equal(r.ok, true);
  });

  it('a gate input wired only to an output lamp also reads 0', () => {
    const c = circuit([{ id: 'X1', type: 'NOT' }], [['X1.A', 'OUT:Z.P'], ['X1.Y', 'OUT:Y.P']]);
    const r = SPICE.simulate(LV_G, c, {});
    assert.equal(r.outputs.Y, 1);
    assert.equal(r.outputs.Z, 'Z');
    assert.ok(r.warnings.some((w) => w.startsWith('X1 的输入引脚 A')));
  });
});

/* ---------------------------------------------------------------------------
 * 5. Level runner
 * ------------------------------------------------------------------------- */

describe('runLevel', () => {
  it('passing switch level: rows, metrics, par, 3 stars', () => {
    const res = SPICE.runLevel(LV_INV, CMOS_INV);
    assert.equal(res.passed, true);
    assert.deepEqual(res.errors, []);
    assert.equal(res.firstFail, -1);
    assert.equal(res.rows.length, 2);
    assert.deepEqual(res.rows[0].inputs, { A: 0 });
    assert.deepEqual(res.rows[0].expected, { Y: 1 });
    assert.deepEqual(res.rows[0].actual, { Y: 1 });
    assert.equal(res.rows[0].message, '');
    assert.equal(res.rows[0].sim.status, 'ok');
    assert.deepEqual(res.metrics, { parts: 2, cost: null, delay: null, transistors: 2, staticRows: 0 });
    assert.deepEqual(res.par, res.metrics);
    assert.equal(res.stars, 3);
  });

  it('switch stars: leakage and extra parts each cost one star', () => {
    const resistorInv = circuit([{ id: 'M1', type: 'NMOS' }, { id: 'R1', type: 'R', value: 10000 }],
      [['VDD.P', 'R1.1'], ['R1.2', 'OUT:Y.P'], ['M1.D', 'OUT:Y.P'], ['M1.G', 'IN:A.P'], ['M1.S', 'GND.P']]);
    const a = SPICE.runLevel(LV_INV, resistorInv);
    assert.equal(a.passed, true);
    assert.equal(a.metrics.staticRows, 1);
    assert.equal(a.metrics.transistors, 1);
    assert.equal(a.stars, 2);
    const extra = SPICE.cloneCircuit(CMOS_INV);
    extra.comps.push({ id: 'M3', type: 'NMOS', x: 700, y: 300 });
    const b = SPICE.runLevel(LV_INV, extra);
    assert.equal(b.passed, true);
    assert.equal(b.metrics.parts, 3);
    assert.equal(b.metrics.staticRows, 0);
    assert.equal(b.stars, 2);
  });

  it('staticRows counts locked resistors too (mos-2 like level)', () => {
    const res = SPICE.runLevel(LV_PULL, PULL_NMOS);
    assert.equal(res.passed, true);
    assert.equal(res.metrics.staticRows, 1);
    assert.equal(res.metrics.parts, 1);
    assert.equal(res.par.staticRows, 1);
    assert.equal(res.stars, 3);
  });

  it('gate level: cost, delay (4-NAND XOR = 3), par from solution, stars', () => {
    const res = SPICE.runLevel(LV_XOR, XOR4);
    assert.equal(res.passed, true);
    assert.deepEqual(res.metrics, { parts: 4, cost: 4, delay: 3, transistors: null, staticRows: null });
    assert.deepEqual(res.par, { parts: 4, cost: 4, delay: 3, transistors: null, staticRows: null });
    assert.equal(res.stars, 3);
    // (A OR B) AND NAND(A,B): correct but cost 6 > 4 -> 1 star
    const big = circuit([{ id: 'X1', type: 'OR' }, { id: 'X2', type: 'NAND' }, { id: 'X3', type: 'AND' }],
      [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['IN:A.P', 'X2.A'], ['IN:B.P', 'X2.B'], ['X1.Y', 'X3.A'], ['X2.Y', 'X3.B'], ['X3.Y', 'OUT:Y.P']]);
    const r2 = SPICE.runLevel(LV_XOR, big);
    assert.equal(r2.passed, true);
    assert.equal(r2.metrics.cost, 6);
    assert.equal(r2.metrics.delay, 4);
    assert.equal(r2.stars, 1);
  });

  it('gate stars: cost ok but slower than par = 2 stars', () => {
    // par: one NOT on the path + three unused NOTs (cost 4, delay 1)
    const sol = circuit([{ id: 'X1', type: 'NOT' }, { id: 'X2', type: 'NOT' }, { id: 'X3', type: 'NOT' }, { id: 'X4', type: 'NOT' }],
      [['IN:A.P', 'X1.A'], ['X1.Y', 'OUT:Y.P']]);
    const lv = mkLevel({ id: 'g-not3', inputs: ['A'], palette: ['NOT', 'NAND'], tests: SPICE.truthTable(['A'], ['Y'], notTT), solution: sol });
    const chain = circuit([{ id: 'X1', type: 'NOT' }, { id: 'X2', type: 'NOT' }, { id: 'X3', type: 'NOT' }],
      [['IN:A.P', 'X1.A'], ['X1.Y', 'X2.A'], ['X2.Y', 'X3.A'], ['X3.Y', 'OUT:Y.P']]);
    const res = SPICE.runLevel(lv, chain);
    assert.equal(res.passed, true);
    assert.equal(res.par.cost, 4); assert.equal(res.par.delay, 1);
    assert.equal(res.metrics.cost, 3); assert.equal(res.metrics.delay, 3);
    assert.equal(res.stars, 2);
  });

  it('par is memoised per level and refreshed when the solution changes', () => {
    const lv = Object.assign({}, LV_XOR, { id: 'memo-xor' });
    const p1 = SPICE.runLevel(lv, XOR4).par;
    const p2 = SPICE.runLevel(lv, SPICE.emptyCircuit()).par;
    assert.deepEqual(p1, p2);
    lv.solution = circuit([{ id: 'X1', type: 'NAND' }], [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['X1.Y', 'OUT:Y.P']]);
    assert.equal(SPICE.runLevel(lv, XOR4).par.cost, 1);
    assert.equal(SPICE.runLevel(Object.assign({}, lv, { solution: null }), XOR4).par, null);
  });

  it('row messages for wrong value, floating output, short, conflict and oscillation', () => {
    // wrong value: Y = A instead of NOT A
    let res = SPICE.runLevel(LV_INV, circuit([], [['IN:A.P', 'OUT:Y.P']]));
    assert.equal(res.passed, false);
    assert.equal(res.stars, 0);
    assert.equal(res.firstFail, 0);
    assert.equal(res.rows[0].message, '输出 Y 应为 1，实际为 0');
    // floating
    res = SPICE.runLevel(LV_INV, SPICE.emptyCircuit());
    assert.equal(res.rows[0].message, '输出 Y 悬空了，没有接到任何信号，检查有没有漏接');
    // short when A = 1 (second row)
    const shorty = circuit([{ id: 'M1', type: 'PMOS' }, { id: 'M2', type: 'NMOS' }],
      [['M1.S', 'VDD.P'], ['M1.D', 'OUT:Y.P'], ['M1.G', 'GND.P'], ['M2.D', 'OUT:Y.P'], ['M2.G', 'IN:A.P'], ['M2.S', 'GND.P']]);
    res = SPICE.runLevel(LV_INV, shorty);
    assert.equal(res.rows[0].passed, true);
    assert.equal(res.firstFail, 1);
    assert.equal(res.rows[1].message, '短路！电源和地被直接接通');
    // conflict
    const lvY = Object.assign({}, LV_XOR, { id: 'xor-conflict' });
    res = SPICE.runLevel(lvY, circuit([{ id: 'X1', type: 'NAND' }], [['IN:A.P', 'OUT:Y.P'], ['X1.Y', 'OUT:Y.P']]));
    assert.match(res.rows[0].message, /^两个信号源接在了一起：输入 A、X1 的输出 Y/); // an input and a gate output
    // oscillation
    res = SPICE.runLevel(lvY, circuit([{ id: 'X1', type: 'NOT' }], [['X1.Y', 'X1.A'], ['X1.Y', 'OUT:Y.P']]));
    assert.match(res.rows[0].message, /^电路在振荡，停不下来/);
    // weak X
    const lvR = mkLevel({ id: 'r-x', mode: 'switch', rails: true, inputs: ['A'], outputs: ['Y'], palette: ['R'], tests: SPICE.truthTable(['A'], ['Y'], notTT) });
    res = SPICE.runLevel(lvR, circuit([{ id: 'R1', type: 'R' }, { id: 'R2', type: 'R' }], [['VDD.P', 'R1.1'], ['R1.2', 'OUT:Y.P'], ['OUT:Y.P', 'R2.1'], ['R2.2', 'GND.P']]));
    assert.match(res.rows[0].message, /^输出 Y 是不确定值 X/);
  });

  it('structural errors: type not in palette, too many parts', () => {
    const withXor = circuit([{ id: 'X1', type: 'XOR' }], [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['X1.Y', 'OUT:Y.P']]);
    let res = SPICE.runLevel(LV_XOR, withXor);
    assert.equal(res.firstFail, -1); // every row is right ...
    assert.equal(res.passed, false); // ... but XOR is not allowed here
    assert.deepEqual(res.errors, ['这一关不能用 XOR，可能是还没解锁，也可能是本关限制使用']);
    assert.equal(res.stars, 0);
    const lv = Object.assign({}, LV_NAND, { id: 'nand-max', maxParts: 3 });
    res = SPICE.runLevel(lv, CMOS_NAND);
    assert.equal(res.passed, false);
    assert.deepEqual(res.errors, ['零件放太多了：本关最多只能用 3 个，现在用了 4 个']);
    res = SPICE.runLevel(LV_XOR, { comps: [{ id: 'X1', type: 'BLOB', x: 0, y: 0 }, { id: 'IN:A', type: 'IN', x: 0, y: 0 }], wires: [] });
    assert.deepEqual(res.errors, ['不认识的零件类型 BLOB', '零件编号 IN:A 和关卡自带的零件重名了，请换一个编号']);
  });

  it('delay metric: direct wire = 0, no path = null, loop on the path = null', () => {
    const an = (lv, c) => SPICE._logic.analyse(lv, SPICE.fullCircuit(lv, c));
    assert.equal(SPICE._logic.gateDelay(an(LV_G, circuit([], [['IN:A.P', 'OUT:Y.P']]))), 0);
    assert.equal(SPICE._logic.gateDelay(an(LV_G, circuit([{ id: 'X1', type: 'NOT' }], [['IN:A.P', 'X1.A']]))), null);
    const loop = circuit([{ id: 'X1', type: 'NAND' }, { id: 'X2', type: 'NAND' }],
      [['IN:A.P', 'X1.A'], ['X2.Y', 'X1.B'], ['IN:B.P', 'X2.B'], ['X1.Y', 'X2.A'], ['X1.Y', 'OUT:Y.P']]);
    assert.equal(SPICE._logic.gateDelay(an(LV_G, loop)), null);
    // HA then FA: 3 + 6
    const add = circuit([{ id: 'X1', type: 'HA' }, { id: 'X2', type: 'FA' }],
      [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['X1.S', 'OUT:Y.P'], ['X1.C', 'X2.CIN'], ['IN:C.P', 'X2.A'], ['X2.COUT', 'OUT:Z.P']]);
    assert.equal(SPICE._logic.gateDelay(an(LV_G, add)), 9);
  });
});

describe('truthTable', () => {
  it('2^n rows in binary order, first input is the MSB, booleans become 0/1', () => {
    const t = SPICE.truthTable(['A', 'B'], ['Y', 'C'], ({ A, B }) => ({ Y: A !== B, C: A && B }));
    assert.deepEqual(t, [
      { inputs: { A: 0, B: 0 }, expected: { Y: 0, C: 0 } },
      { inputs: { A: 0, B: 1 }, expected: { Y: 1, C: 0 } },
      { inputs: { A: 1, B: 0 }, expected: { Y: 1, C: 0 } },
      { inputs: { A: 1, B: 1 }, expected: { Y: 0, C: 1 } },
    ]);
    assert.equal(SPICE.truthTable(['A1', 'A0', 'B1', 'B0'], ['S'], () => ({ S: 0 })).length, 16);
  });
});

/* ---------------------------------------------------------------------------
 * 3. Netlist printing
 * ------------------------------------------------------------------------- */

describe('toNetlist', () => {
  it('switch mode matches the contract example (mos-4)', () => {
    const n = SPICE.toNetlist(LV_INV, CMOS_INV);
    assert.equal(n.header, [
      '* SPICE —— 晶体管 04 · CMOS 反相器',
      '* 晶体管级网表（开关模型），由画布自动生成',
      'VDD vdd 0 DC 5',
      'VA A 0 DC 0            ; 输入 A：测试时在 0V / 5V 之间切换',
      '.MODEL NMOS NMOS (VTO=0.7)',
      '.MODEL PMOS PMOS (VTO=-0.7)',
    ].join('\n'));
    assert.equal(n.body, 'M1 Y A vdd vdd PMOS\nM2 Y A 0 0 NMOS');
    assert.equal(n.footer, '.PRINT DC V(Y)\n.END');
  });

  it('gate mode matches the contract example (gate-5)', () => {
    const n = SPICE.toNetlist(LV_XOR, XOR4);
    assert.equal(n.header, [
      '* SPICE —— 门电路 05 · 异或门',
      '* 门级网表：每个 X 实例调用一个已造好的子电路',
      '.SUBCKT GATE5 A B Y',
    ].join('\n'));
    assert.equal(n.body, 'X1 A B N1 NAND\nX2 A N1 N2 NAND\nX3 B N1 N3 NAND\nX4 N2 N3 Y NAND');
    assert.equal(n.footer, '.ENDS');
  });

  it('netNames covers every pin of the full circuit', () => {
    const n = SPICE.toNetlist(LV_XOR, XOR4);
    const full = SPICE.fullCircuit(LV_XOR, XOR4);
    let count = 0;
    for (const c of full.comps) for (const p of SPICE.LIB[c.type].pins) { count++; assert.ok(SPICE.pinKey(c.id, p.name) in n.netNames); }
    assert.equal(Object.keys(n.netNames).length, count);
    assert.equal(n.netNames['X1.Y'], 'N1');
    assert.equal(n.netNames['X2.B'], 'N1');
    assert.equal(n.netNames['IN:A.P'], 'A');
    assert.equal(n.netNames['X4.Y'], 'Y');
  });

  it('locked components are printed in the header, not the body', () => {
    const n = SPICE.toNetlist(LV_PULL, PULL_NMOS);
    const lines = n.header.split('\n');
    assert.equal(lines[lines.length - 1], lineWithComment('R0 vdd Y 10k', '关卡自带'));
    assert.equal(n.body, 'M1 Y A 0 0 NMOS');
    assert.equal(n.netNames['R0.1'], 'vdd');
  });

  it('zero-volt V lines when IO pins share a net', () => {
    // mos-1: input straight to output, no rails -> no VDD line in the header
    const n = SPICE.toNetlist(LV_WIRE, WIRE_AY);
    assert.equal(n.body, 'V1 A Y DC 0            ; 导线');
    assert.ok(!n.header.includes('VDD vdd 0'));
    assert.equal(n.netNames['OUT:Y.P'], 'A');
    // gate mode
    const g = SPICE.toNetlist(LV_XOR, circuit([], [['IN:A.P', 'OUT:Y.P']]));
    assert.equal(g.body, lineWithComment('V1 A Y DC 0', '导线'));
    // VDD straight to an output, and two inputs + output on one net
    assert.equal(SPICE.toNetlist(LV_INV, circuit([], [['VDD.P', 'OUT:Y.P']])).body, lineWithComment('V1 vdd Y DC 0', '导线'));
    assert.equal(SPICE.toNetlist(LV_INV, circuit([], [['GND.P', 'VDD.P']])).body, lineWithComment('V1 0 vdd DC 0', '导线'));
    const two = SPICE.toNetlist(LV_XOR, circuit([], [['IN:B.P', 'OUT:Y.P'], ['IN:A.P', 'IN:B.P']]));
    assert.equal(two.body, [lineWithComment('V1 A B DC 0', '导线'), lineWithComment('V2 A Y DC 0', '导线')].join('\n'));
  });

  it('net naming: NC<k> for single pins (switch), 0 for undriven gate inputs, natural id order', () => {
    const sw = SPICE.toNetlist(LV_INV, circuit([{ id: 'M1', type: 'NMOS' }, { id: 'M2', type: 'PMOS' }], [['M1.D', 'M2.D']]));
    assert.equal(sw.body, 'M1 N1 NC1 NC2 0 NMOS\nM2 N1 NC3 NC4 vdd PMOS');
    const comps = [];
    for (let i = 1; i <= 10; i++) comps.push({ id: 'X' + i, type: 'NOT' });
    const pairs = [['IN:A.P', 'X1.A']];
    for (let i = 1; i < 10; i++) pairs.push(['X' + i + '.Y', 'X' + (i + 1) + '.A']);
    pairs.push(['X10.Y', 'OUT:Y.P']);
    const g = SPICE.toNetlist(LV_XOR, circuit(comps, pairs));
    const lines = g.body.split('\n');
    assert.equal(lines[0], 'X1 A N1 NOT');
    assert.equal(lines[1], 'X2 N1 N2 NOT');
    assert.equal(lines[9], 'X10 N9 Y NOT');
    const lone = SPICE.toNetlist(LV_XOR, circuit([{ id: 'X1', type: 'NAND' }], [['IN:A.P', 'X1.A']]));
    assert.equal(lone.body, 'X1 A 0 N1 NAND');
  });

  it('resistor values, multi-output footer and subckt ports', () => {
    const lv = mkLevel({ id: 'r-v', tier: 'mos', mode: 'switch', rails: true, inputs: ['A'], outputs: ['Y', 'Z'], palette: ['R'] });
    const c = circuit([{ id: 'R1', type: 'R', value: 4700 }, { id: 'R2', type: 'R', value: 1e6 }, { id: 'R3', type: 'R' }],
      [['VDD.P', 'R1.1'], ['R1.2', 'OUT:Y.P'], ['R2.1', 'OUT:Y.P'], ['R2.2', 'GND.P'], ['R3.1', 'OUT:Z.P']]);
    const n = SPICE.toNetlist(lv, c);
    assert.equal(n.body, 'R1 vdd Y 4.7k\nR2 Y 0 1meg\nR3 Z NC1 10k');
    assert.equal(n.footer, '.PRINT DC V(Y) V(Z)\n.END');
    const ha = mkLevel({ id: 'add-1', tier: 'adder', num: 1, title: '一加一等于十', outputs: ['S', 'C'], palette: ['HA'] });
    const h = SPICE.toNetlist(ha, circuit([{ id: 'X1', type: 'HA' }], [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['X1.S', 'OUT:S.P'], ['X1.C', 'OUT:C.P']]));
    assert.equal(h.header.split('\n')[0], '* SPICE —— 半加器 01 · 一加一等于十');
    assert.equal(h.header.split('\n')[2], '.SUBCKT ADD1 A B S C');
    // v1.3 U4: a side level's number reads like its header (「02 · 支线 1」), never 2.1; the .SUBCKT name stays an identifier
    const side = mkLevel({ id: 'gate-7s1', tier: 'gate', num: 7.1, side: 1, parent: 'gate-7', title: '换道', palette: ['MUX'] });
    const sh = SPICE.toNetlist(side, circuit([], [])).header.split('\n');
    assert.equal(sh[0], '* SPICE —— 门电路 07 · 支线 1 · 换道');
    assert.equal(sh[2].split(' ').slice(0, 2).join(' '), '.SUBCKT GATE7S1');
    const side3 = mkLevel({ id: 'mos-3s3', tier: 'mos', num: 3.3, side: 3, parent: 'mos-3', title: '往哪边拉' });
    assert.equal(SPICE.toNetlist(side3, circuit([], [])).header.split('\n')[0], '* SPICE —— 晶体管 03 · 支线 3 · 往哪边拉');
    assert.equal(h.body, 'X1 A B S C HA');
  });

  it('empty circuit gives an empty body', () => {
    assert.equal(SPICE.toNetlist(LV_INV, SPICE.emptyCircuit()).body, '');
    assert.equal(SPICE.toNetlist(LV_XOR, null).body, '');
  });
});

/* ---------------------------------------------------------------------------
 * 3. Netlist parsing
 * ------------------------------------------------------------------------- */

describe('parseNetlist', () => {
  const errOf = (lv, text, prev) => {
    const r = SPICE.parseNetlist(lv, text, prev || SPICE.emptyCircuit());
    assert.equal(r.circuit, null, 'expected errors for: ' + text);
    return r.errors;
  };
  const one = (lv, text) => {
    const errs = errOf(lv, text);
    assert.equal(errs.length, 1, JSON.stringify(errs));
    return errs[0];
  };

  it('accepts a CMOS inverter written by hand (case-insensitive, gnd/0, comments, blanks)', () => {
    const text = [
      '* my inverter',
      '',
      'm1 y a VDD Vdd pmos   ; pull-up',
      'M2 Y A gnd 0 NMOS',
    ].join('\n');
    const r = SPICE.parseNetlist(LV_INV, text, null);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.warnings, []);
    assert.deepEqual(r.circuit.comps.map((c) => c.id + ':' + c.type), ['M1:PMOS', 'M2:NMOS']);
    assert.deepEqual(netPartition(LV_INV, r.circuit), netPartition(LV_INV, CMOS_INV));
    assert.deepEqual(rowsOf(LV_INV, r.circuit), [{ Y: 1 }, { Y: 0 }]);
  });

  it('directives and parameters are ignored with warnings', () => {
    const r = SPICE.parseNetlist(LV_INV, '.MODEL FOO NMOS\nM1 Y A 0 0 NMOS W=1u L=1u\n.end', null);
    assert.deepEqual(r.errors, []);
    assert.equal(r.warnings.length, 3);
    assert.equal(r.warnings[0].line, 1);
    assert.match(r.warnings[0].message, /^已忽略指令 \.MODEL/);
    assert.equal(r.warnings[1].line, 2);
    assert.match(r.warnings[1].message, /^已忽略参数 W=1u L=1u/);
    assert.equal(r.warnings[2].line, 3);
    assert.equal(r.circuit.comps.length, 1);
  });

  it('error: unknown element letter (with line number)', () => {
    const e = one(LV_INV, 'M1 Y A 0 0 NMOS\nQ1 Y A 0 NPN');
    assert.equal(e.line, 2);
    assert.match(e.message, /Q1/);
    assert.match(e.message, /M（晶体管）/);
    const g = one(LV_XOR, '\n\nC1 A B 1u');
    assert.equal(g.line, 3);
    assert.match(g.message, /X（门电路实例）/);
  });

  it('error: element in the wrong mode', () => {
    let e = one(LV_INV, '* x\nX1 A A Y NAND');
    assert.equal(e.line, 2);
    assert.match(e.message, /^这一关是晶体管关卡/);
    e = one(LV_XOR, 'M1 Y A 0 0 NMOS');
    assert.equal(e.line, 1);
    assert.match(e.message, /^这一关是门电路关卡/);
    e = one(LV_XOR, 'R1 A Y 10k');
    assert.match(e.message, /不能放电阻/);
  });

  it('error: wrong number of nodes', () => {
    assert.equal(one(LV_INV, 'M1 Y A NMOS').line, 1);
    assert.match(one(LV_INV, 'M1 Y A NMOS').message, /M1 的节点数不对/);
    assert.match(one(LV_INV, 'M1 Y A 0 0 0 NMOS').message, /M1 的节点数不对/);
    assert.match(one(LV_INV, 'R1 Y').message, /R1 的节点数不对/);
    const x = one(LV_XOR, 'X1 A B NAND\nX2 A B Y NAND');
    assert.equal(x.line, 1);
    assert.equal(x.message, 'X1 是 NAND，需要 3 个节点（A B Y），可这里写了 2 个');
    assert.match(one(LV_XOR, 'X1').message, /少了门的类型/);
    assert.match(one(LV_XOR, 'V1 A').message, /V1 的写法不对/);
    assert.match(one(LV_XOR, 'V1 A Y AC 0').message, /V1 的写法不对/);
  });

  it('error: unknown model / gate type', () => {
    assert.match(one(LV_INV, 'M1 Y A 0 0 FET').message, /型号 NMOS 或 PMOS.*FET/);
    const e = one(LV_XOR, 'X1 A B Y FOO');
    assert.match(e.message, /^不认识门类型“FOO”/);
    assert.match(e.message, /NAND/);
    assert.match(one(LV_XOR, 'X1 A B Y NMOS').message, /NMOS 不是门/);
  });

  it('error: type not in level.palette', () => {
    const e = one(LV_XOR, 'X1 A B Y NAND\nX2 A B Y2 XOR');
    assert.equal(e.line, 2);
    assert.equal(e.message, '这一关不能用 XOR，可能是还没解锁，也可能是本关限制使用');
    assert.equal(one(LV_PULL, 'M1 Y A vdd vdd PMOS').message, '这一关不能用 PMOS，可能是还没解锁，也可能是本关限制使用');
    assert.equal(one(LV_PULL, 'R1 vdd Y 10k').message, '这一关不能用 R，可能是还没解锁，也可能是本关限制使用');
  });

  it('error: duplicate names (case-insensitive)', () => {
    const e = one(LV_XOR, 'X1 A B N1 NAND\n\nx1 N1 N1 Y NAND');
    assert.equal(e.line, 3);
    assert.match(e.message, /X1 重复了：第 1 行/);
  });

  it('error: names reserved by the level (locked comps, header sources)', () => {
    const e = one(LV_PULL, 'M1 Y A 0 0 NMOS\nR0 vdd Y 1k');
    assert.equal(e.line, 2);
    assert.match(e.message, /R0 已被关卡自带的零件占用/);
    assert.match(one(LV_INV, 'VA A Y DC 0').message, /VA 已被输入 A 的电压源占用/);
    assert.match(one(LV_INV, 'VDD A Y DC 0').message, /VDD 这个名字已经被电源占用了/);
  });

  it('error: V sources must be 0 V', () => {
    const e = one(LV_WIRE, '* wire\nV1 A Y DC 5');
    assert.equal(e.line, 2);
    assert.match(e.message, /^V1 的电压必须是 0/);
    assert.match(one(LV_WIRE, 'V1 A Y 1m').message, /^V1 的电压必须是 0/);
    for (const ok of ['V1 A Y DC 0', 'V1 A Y 0', 'v1 a y dc 0v', 'V1 A Y']) {
      const r = SPICE.parseNetlist(LV_WIRE, ok, null);
      assert.deepEqual(r.errors, [], ok);
      assert.deepEqual(netPartition(LV_WIRE, r.circuit), netPartition(LV_WIRE, WIRE_AY), ok);
    }
  });

  it('error: bad resistor values; good ones are read with k / meg / m', () => {
    const lv = mkLevel({ mode: 'switch', rails: true, inputs: ['A'], outputs: ['Y'], palette: ['R'] });
    assert.match(one(lv, 'R1 vdd Y abc').message, /看不懂电阻 R1 的阻值“abc”/);
    assert.match(one(lv, 'R1 vdd Y 0').message, /必须大于 0/);
    const r = SPICE.parseNetlist(lv, 'R1 vdd Y 4.7k\nR2 Y 0 1MEG\nR3 Y NC 470\nR4 Y NC2\nR5 Y NC3 10K', null);
    assert.deepEqual(r.errors, []);
    assert.deepEqual(r.circuit.comps.map((c) => c.value), [4700, 1e6, 470, 10000, 10000]);
  });

  it('error: two drivers on one net (gate mode)', () => {
    const e = one(LV_XOR, 'X1 A B N1 NAND\nX2 A B N1 NAND\nX3 N1 N1 Y NAND');
    assert.equal(e.line, 2);
    assert.match(e.message, /^节点 N1 被两个输出同时驱动/);
    const e2 = one(LV_XOR, 'X1 A B A NAND');
    assert.equal(e2.line, 1);
    assert.match(e2.message, /^节点 A 被两个信号源同时驱动（输入 A、X1 的输出 Y）/);
    const e3 = one(LV_XOR, 'V1 A B DC 0');
    assert.equal(e3.line, 1);
    assert.match(e3.message, /^V1 把节点 A 和 B 接在了一起，结果两个输入同时在驱动它们/);
  });

  it('error: more components than level.maxParts', () => {
    const lv = Object.assign({}, LV_NAND, { maxParts: 2 });
    const e = one(lv, 'M1 Y A vdd vdd PMOS\nM2 Y B vdd vdd PMOS\nM3 Y A n1 0 NMOS');
    assert.equal(e.line, null);
    assert.equal(e.message, '零件太多了：本关最多允许 2 个，现在网表里有 3 个');
  });

  it('collects several errors at once', () => {
    const errs = errOf(LV_XOR, 'X1 A B Y XOR\nQ2 A\nX3 A Y NAND');
    assert.deepEqual(errs.map((e) => e.line), [1, 2, 3]);
  });

  it('keeps positions of comps whose id and type match, auto-places the rest', () => {
    const prev = SPICE.cloneCircuit(CMOS_INV);
    prev.comps[0].x = 520; prev.comps[0].y = 180; prev.comps[0].flip = true;
    const r = SPICE.parseNetlist(LV_INV, 'M1 Y A vdd vdd PMOS\nM2 Y A 0 0 PMOS\nM3 Y A 0 0 NMOS', prev);
    assert.deepEqual(r.errors, []);
    const [m1, m2, m3] = r.circuit.comps;
    assert.deepEqual([m1.x, m1.y, m1.flip], [520, 180, true]);
    assert.notDeepEqual([m2.x, m2.y], [500, 400]); // M2 changed type -> new spot
    for (const c of [m2, m3]) {
      assert.ok(c.x >= 200 && c.x <= 800 && c.y >= 100 && c.y <= 500);
      for (const o of SPICE.fullCircuit(LV_INV, r.circuit).comps) if (o !== c && o.id !== c.id) assert.ok(Math.hypot(o.x - c.x, o.y - c.y) >= 90);
    }
  });

  it('keeps the existing wires (same ids) when the nets did not change', () => {
    const n = SPICE.toNetlist(LV_XOR, XOR4);
    const r = SPICE.parseNetlist(LV_XOR, n.body + '\n* just a comment', XOR4);
    assert.deepEqual(r.circuit.wires, XOR4.wires);
  });

  it('builds star wires from the driver; gate-mode net 0 means not connected', () => {
    const r = SPICE.parseNetlist(LV_XOR, 'X1 A 0 Y NAND\nX2 gnd N5 NOT\nX3 A N6 NOT', null);
    assert.deepEqual(r.errors, []);
    for (const w of r.circuit.wires) assert.ok(w.a.comp === 'IN:A' || w.a.comp === 'X1', JSON.stringify(w));
    const an = SPICE._logic.analyse(LV_XOR, SPICE.fullCircuit(LV_XOR, r.circuit));
    assert.equal(an.nets[an.netOfPin['X1.B']].pins.length, 1);
    assert.equal(r.circuit.wires.length, 3); // A->X1.A, A->X2.A, X1.Y->Y
    // no duplicate wires, no self-wires
    const keys = r.circuit.wires.map((w) => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('-'));
    assert.equal(new Set(keys).size, keys.length);
  });

  it('warns when rail names are used in a level without rails', () => {
    const r = SPICE.parseNetlist(LV_XOR, 'X1 vdd B Y NAND', null);
    assert.deepEqual(r.errors, []);
    assert.equal(r.warnings.length, 1);
    assert.match(r.warnings[0].message, /没有电源轨/);
  });

  it('round trip keeps the same comps and the same nets', () => {
    const lvNand = Object.assign({}, LV_NAND, { maxParts: null });
    const lvOpen = mkLevel({ mode: 'switch', rails: true, inputs: ['A', 'B'], outputs: ['Y', 'Z'], palette: ['NMOS', 'PMOS', 'R'] });
    const cases = [
      ['CMOS inverter', LV_INV, CMOS_INV],
      ['CMOS NAND', lvNand, CMOS_NAND],
      ['locked pull-up', LV_PULL, PULL_NMOS],
      ['mos-1 wire', LV_WIRE, WIRE_AY],
      ['4-NAND XOR', LV_XOR, XOR4],
      ['empty switch', LV_INV, SPICE.emptyCircuit()],
      ['half-wired switch with R values and dangling pins', lvOpen, circuit(
        [{ id: 'M1', type: 'NMOS' }, { id: 'R1', type: 'R', value: 4700 }, { id: 'R2', type: 'R', value: 2e6 }, { id: 'M7', type: 'PMOS' }],
        [['M1.D', 'R1.2'], ['R1.1', 'VDD.P'], ['M1.G', 'IN:B.P'], ['R2.1', 'OUT:Z.P'], ['M7.S', 'VDD.P'], ['M7.D', 'OUT:Z.P']])],
      ['IO shorts: VDD->Y, A->B->Z', lvOpen, circuit([{ id: 'M1', type: 'NMOS' }],
        [['VDD.P', 'OUT:Y.P'], ['IN:A.P', 'IN:B.P'], ['IN:B.P', 'OUT:Z.P'], ['M1.G', 'IN:A.P'], ['M1.D', 'OUT:Y.P']])],
      ['gate: HA + FA + direct wire', LV_G, circuit([{ id: 'X1', type: 'HA' }, { id: 'X2', type: 'FA' }, { id: 'X3', type: 'MUX' }],
        [['IN:A.P', 'X1.A'], ['IN:B.P', 'X1.B'], ['X1.C', 'X2.CIN'], ['IN:C.P', 'X2.A'], ['IN:C.P', 'X2.B'], ['X2.COUT', 'OUT:Z.P'],
          ['X1.S', 'X3.S'], ['IN:A.P', 'X3.A'], ['IN:B.P', 'X3.B']])],
      ['gate: input straight to output + dangling output', LV_G, circuit([{ id: 'X1', type: 'NOT' }], [['IN:A.P', 'OUT:Y.P'], ['IN:A.P', 'X1.A']])],
    ];
    for (const [label, lv, c] of cases) {
      const n = SPICE.toNetlist(lv, c);
      const r = SPICE.parseNetlist(lv, n.body, c);
      assert.deepEqual(r.errors, [], label + ': ' + JSON.stringify(r.errors));
      assert.deepEqual(compsSig(r.circuit), compsSig(c), label + ' comps');
      assert.deepEqual(netPartition(lv, r.circuit), netPartition(lv, c), label + ' nets');
      // and the regenerated netlist is identical
      assert.equal(SPICE.toNetlist(lv, r.circuit).body, n.body, label + ' body');
      // parsing without a previous circuit gives the same nets too
      const fresh = SPICE.parseNetlist(lv, n.body, null);
      assert.deepEqual(netPartition(lv, fresh.circuit), netPartition(lv, c), label + ' nets (no prev)');
    }
  });

  it('round trip from scratch: a circuit built only from text simulates correctly', () => {
    const text = 'X1 A B N1 NAND\nX2 A N1 N2 NAND\nX3 B N1 N3 NAND\nX4 N2 N3 Y NAND';
    const r = SPICE.parseNetlist(LV_XOR, text, SPICE.emptyCircuit());
    assert.deepEqual(r.errors, []);
    assert.equal(SPICE.runLevel(LV_XOR, r.circuit).stars, 3);
    assert.equal(SPICE.toNetlist(LV_XOR, r.circuit).body, text);
  });

  it('player text can wire into locked parts by their header net names', () => {
    // a gate level with a locked NOT whose output (net N1 in the header) the player must use
    const lv = mkLevel({
      id: 'lock-g', palette: ['NAND'],
      locked: [{ id: 'X0', type: 'NOT', x: 300, y: 300 }],
      lockedWires: [{ id: 'L1', a: { comp: 'IN:A', pin: 'P' }, b: { comp: 'X0', pin: 'A' } }],
    });
    const n = SPICE.toNetlist(lv, SPICE.emptyCircuit());
    assert.ok(n.header.split('\n').includes(lineWithComment('X0 A N1 NOT', '关卡自带')), n.header);
    const r = SPICE.parseNetlist(lv, 'X1 N1 B Y NAND', SPICE.emptyCircuit());
    assert.deepEqual(r.errors, []);
    const sim = SPICE.simulate(lv, r.circuit, { A: 0, B: 1 });
    assert.equal(sim.outputs.Y, 0); // NAND(NOT 0, 1)
  });

  it('error: odd element names and continuation lines', () => {
    const e = one(LV_INV, 'M1.2 Y A 0 0 NMOS');
    assert.match(e.message, /只能有字母、数字和下划线/);
    const errs = errOf(LV_INV, 'M1 Y A 0\n+ 0 NMOS');
    assert.deepEqual(errs.map((x) => x.line), [1, 2]);
    assert.match(errs[1].message, /续行/);
  });

  it('does not mutate the previous circuit', () => {
    const prev = SPICE.cloneCircuit(XOR4);
    const before = JSON.stringify(prev);
    SPICE.parseNetlist(LV_XOR, 'X1 A B Y NAND', prev);
    assert.equal(JSON.stringify(prev), before);
  });
});

/* ---------------------------------------------------------------------------
 * 3b. Netlist parsing with locked parts (review finding R1)
 * A locked pin that a locked wire ties to a fixed IO pin always sits on that IO
 * pin's node. Merges the player made (shown as V lines) must stay editable.
 * ------------------------------------------------------------------------- */

describe('parseNetlist: locked parts tied to IO pins', () => {
  // mos-3 like: locked pull-down R0 (OUT:Y - R0.1, R0.2 - GND) + player PMOS
  const LV_PULLDN = mkLevel({
    id: 'mos-3', tier: 'mos', num: 3, title: 'P 管上拉', mode: 'switch', rails: true,
    inputs: ['A'], outputs: ['Y'], palette: ['PMOS'],
    locked: [{ id: 'R0', type: 'R', x: 720, y: 430, value: 10000 }],
    lockedWires: [
      { id: 'L1', a: { comp: 'OUT:Y', pin: 'P' }, b: { comp: 'R0', pin: '1' } },
      { id: 'L2', a: { comp: 'R0', pin: '2' }, b: { comp: 'GND', pin: 'P' } },
    ],
    tests: SPICE.truthTable(['A'], ['Y'], notTT),
  });
  const PULL_PMOS = circuit([{ id: 'M1', type: 'PMOS', x: 600, y: 180 }],
    [['M1.S', 'VDD.P'], ['M1.G', 'IN:A.P'], ['M1.D', 'OUT:Y.P']]);
  LV_PULLDN.solution = PULL_PMOS;
  const withWire = (c, a, b) => {
    const x = SPICE.cloneCircuit(c);
    x.wires.push({ id: 'w99', a: split(a), b: split(b) });
    return x;
  };
  const parsed = (lv, text, prev) => {
    const r = SPICE.parseNetlist(lv, text, prev);
    assert.deepEqual(r.errors, [], text + ': ' + JSON.stringify(r.errors));
    return r.circuit;
  };

  it('a stray canvas wire that merged Y with A can be undone by typing the right body (mos-2)', () => {
    const prev = withWire(PULL_NMOS, 'IN:A.P', 'OUT:Y.P');
    const n = SPICE.toNetlist(LV_PULL, prev);
    assert.match(n.body, /^V1 A Y DC 0/m); // the merge is shown in the body ...
    const c = parsed(LV_PULL, 'M1 Y A 0 0 NMOS', prev); // ... and deleting it separates the nets again
    assert.deepEqual(netPartition(LV_PULL, c), netPartition(LV_PULL, PULL_NMOS));
    assert.equal(SPICE.runLevel(LV_PULL, c).passed, true);
    assert.ok(!c.wires.some((w) => [w.a.comp, w.b.comp].includes('R0')), 'no wire to the locked R0 is invented');
    assert.equal(SPICE.toNetlist(LV_PULL, c).body, 'M1 Y A 0 0 NMOS');
    // the unchanged body still round-trips to the merged circuit
    assert.deepEqual(netPartition(LV_PULL, parsed(LV_PULL, n.body, prev)), netPartition(LV_PULL, prev));
  });

  it('text only: adding and then deleting a V line restores the circuit (mos-2: V1 A Y, V1 vdd 0)', () => {
    for (const extra of ['V1 A Y', 'V1 vdd 0', 'V1 Y 0']) {
      const c1 = parsed(LV_PULL, 'M1 Y A 0 0 NMOS', SPICE.emptyCircuit());
      assert.equal(SPICE.runLevel(LV_PULL, c1).passed, true);
      const c2 = parsed(LV_PULL, 'M1 Y A 0 0 NMOS\n' + extra, c1);
      assert.notDeepEqual(netPartition(LV_PULL, c2), netPartition(LV_PULL, c1), extra + ' merges two nets');
      const c3 = parsed(LV_PULL, 'M1 Y A 0 0 NMOS', c2);
      assert.deepEqual(netPartition(LV_PULL, c3), netPartition(LV_PULL, c1), extra + ' deleted again');
      assert.equal(SPICE.runLevel(LV_PULL, c3).passed, true, extra);
    }
  });

  it('the same holds for a locked pull-down (mos-3: V1 Y 0, V1 A Y, canvas wire Y-GND)', () => {
    for (const extra of ['V1 Y 0', 'V1 A Y', 'V1 vdd Y']) {
      const c1 = parsed(LV_PULLDN, 'M1 Y A vdd vdd PMOS', SPICE.emptyCircuit());
      const c2 = parsed(LV_PULLDN, 'M1 Y A vdd vdd PMOS\n' + extra, c1);
      const c3 = parsed(LV_PULLDN, 'M1 Y A vdd vdd PMOS', c2);
      assert.deepEqual(netPartition(LV_PULLDN, c3), netPartition(LV_PULLDN, PULL_PMOS), extra);
      assert.equal(SPICE.runLevel(LV_PULLDN, c3).passed, true, extra);
    }
    const prev = withWire(PULL_PMOS, 'OUT:Y.P', 'GND.P');
    assert.match(SPICE.toNetlist(LV_PULLDN, prev).header, /^R0 0 0 10k/m);
    const c = parsed(LV_PULLDN, 'M1 Y A vdd vdd PMOS', prev);
    assert.deepEqual(netPartition(LV_PULLDN, c), netPartition(LV_PULLDN, PULL_PMOS));
    assert.equal(SPICE.runLevel(LV_PULLDN, c).stars, 3);
  });

  it('a canvas wire straight onto a locked pin still round-trips', () => {
    // M1.D wired to R0.2 instead of OUT:Y (same net through the locked wire)
    const c0 = circuit([{ id: 'M1', type: 'NMOS', x: 700, y: 400 }], [['M1.D', 'R0.2'], ['M1.G', 'IN:A.P'], ['M1.S', 'GND.P']]);
    const n = SPICE.toNetlist(LV_PULL, c0);
    assert.equal(n.body, 'M1 Y A 0 0 NMOS');
    const c = parsed(LV_PULL, n.body, c0);
    assert.deepEqual(netPartition(LV_PULL, c), netPartition(LV_PULL, c0));
    assert.deepEqual(c.wires, c0.wires); // nothing changed, so the canvas wires are kept as they were
  });
});

/* ---------------------------------------------------------------------------
 * 3c. Parser messages and gate-mode node 0 (review findings R3-R6, R9)
 * ------------------------------------------------------------------------- */

describe('parseNetlist: messages', () => {
  const LV_N = mkLevel({ id: 'gate-1', inputs: ['A'], outputs: ['Y'], palette: ['NAND'],
    tests: SPICE.truthTable(['A'], ['Y'], notTT) });
  const ok = (lv, text) => {
    const r = SPICE.parseNetlist(lv, text, SPICE.emptyCircuit());
    assert.deepEqual(r.errors, [], text + ': ' + JSON.stringify(r.errors));
    return r;
  };
  const errs = (lv, text) => {
    const r = SPICE.parseNetlist(lv, text, SPICE.emptyCircuit());
    assert.equal(r.circuit, null, 'expected errors for: ' + text);
    return r.errors;
  };
  const wireKeys = (c) => c.wires.map((w) => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('-')).sort();

  it('R3: full-width ；＊ and other full-width ASCII typed by a Chinese IME read as half-width', () => {
    for (const text of ['X1 A A Y NAND ；注释', '＊注释\nX1 A A Y NAND', 'Ｘ１　Ａ　Ａ　Ｙ　ｎａｎｄ', 'X1 A A Y NAND；']) {
      const r = ok(LV_N, text);
      assert.deepEqual(r.warnings, [], text);
      assert.equal(SPICE.runLevel(LV_N, r.circuit).passed, true, text);
    }
  });

  it('R4: in gate mode a V line to node 0 is ignored with a warning (node 0 = not connected)', () => {
    const r = ok(LV_N, 'X1 A A Y NAND\nV1 A 0');
    assert.deepEqual(wireKeys(r.circuit), ['IN:A.P-X1.A', 'IN:A.P-X1.B', 'OUT:Y.P-X1.Y']);
    assert.equal(r.warnings.length, 1);
    assert.equal(r.warnings[0].line, 2);
    assert.match(r.warnings[0].message, /^V1 .*节点 0.*不连接.*已经忽略/);
    assert.equal(SPICE.runLevel(LV_N, r.circuit).passed, true);
  });

  it('R4: a gate output written on node 0 warns that it connects to nothing', () => {
    const r = ok(LV_XOR, 'X1 A B 0 NAND\nX2 0 0 Y NAND');
    assert.deepEqual(wireKeys(r.circuit), ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'OUT:Y.P-X2.Y']);
    assert.equal(r.warnings.length, 1);
    assert.equal(r.warnings[0].line, 1);
    assert.match(r.warnings[0].message, /^X1 的输出 Y .*节点 0.*不连接/);
    // inputs on 0 are the normal "unconnected" spelling (toNetlist prints it): no warning
    assert.deepEqual(ok(LV_XOR, 'X1 A 0 Y NAND').warnings, []);
  });

  it('R5: a type the level forbids is reported before a wrong node count', () => {
    assert.deepEqual(errs(LV_N, 'X1 A A Y NOT').map((e) => e.message), ['这一关不能用 NOT，可能是还没解锁，也可能是本关限制使用']);
    assert.deepEqual(errs(LV_N, 'X1 A Y NOT').map((e) => e.message), ['这一关不能用 NOT，可能是还没解锁，也可能是本关限制使用']);
    assert.deepEqual(errs(LV_PULL, 'M1 Y A PMOS').map((e) => e.message), ['这一关不能用 PMOS，可能是还没解锁，也可能是本关限制使用']);
    assert.deepEqual(errs(LV_PULL, 'R1 Y').map((e) => e.message), ['这一关不能用 R，可能是还没解锁，也可能是本关限制使用']);
    // allowed type, wrong count: still the node-count message
    assert.match(errs(LV_N, 'X1 A Y NAND')[0].message, /^X1 是 NAND，需要 3 个节点/);
  });

  it('R5: V with DC but no value, or an unreadable value, says so', () => {
    const e = errs(LV_WIRE, 'V1 A Y DC');
    assert.equal(e.length, 1);
    assert.match(e[0].message, /^V1 少了电压值/);
    assert.match(errs(LV_WIRE, 'V1 A Y abc')[0].message, /^V1 的电压 “abc” 看不懂/);
    assert.match(errs(LV_WIRE, 'V1 A Y DC 5')[0].message, /^V1 的电压必须是 0/);
  });

  it('R6: a conflict caused by a V line is reported on the V line', () => {
    const e = errs(LV_N, 'X1 A A Y NAND\nV1 Y A');
    assert.equal(e.length, 1);
    assert.equal(e[0].line, 2);
    assert.equal(e[0].message, 'V1 把节点 Y 和 A 接在了一起，结果两个信号源同时在驱动它们（输入 A、X1 的输出 Y）');
    // a chain of V lines: the one that closes the gap is blamed
    const c = errs(LV_XOR, 'X1 A B N1 NAND\nV1 N1 N2\nV2 N2 Y\nX2 A B Y NAND');
    assert.equal(c.length, 1);
    assert.equal(c[0].line, 3);
    assert.match(c[0].message, /^V2 把节点 N2 和 Y 接在了一起，结果两个输出同时在驱动它们/);
    // drivers written on the same node: the later driver's line, as before
    const d = errs(LV_XOR, 'X1 A B N1 NAND\nV9 A A\nX2 A B N1 NAND');
    assert.equal(d[0].line, 3);
    assert.match(d[0].message, /^节点 N1 被两个输出同时驱动/);
  });

  it('R9: conflict wording names inputs as inputs and spells counts in Chinese', () => {
    assert.match(errs(LV_XOR, 'V1 A B')[0].message, /两个输入同时在驱动它们（输入 A、输入 B）/);
    const three = errs(LV_XOR, 'X1 A B N1 NAND\nX2 A B N1 NAND\nX3 A B N1 NAND\nX4 N1 N1 Y NAND');
    assert.match(three[0].message, /^节点 N1 被三个输出同时驱动/);
    const sim = SPICE.simulate(LV_G, circuit([], [['IN:A.P', 'IN:B.P']]), { A: 1 });
    assert.equal(sim.status, 'conflict');
    assert.equal(sim.message, '两个输入接在了一起：输入 A、输入 B 都接到了节点 A，它们会互相冲突');
    const mixed = SPICE.simulate(LV_G, circuit([{ id: 'X1', type: 'NOT' }], [['IN:A.P', 'X1.Y']]), {});
    assert.match(mixed.message, /^两个信号源接在了一起：输入 A、X1 的输出 Y/);
    const many = SPICE.simulate(LV_G, circuit([], [['IN:A.P', 'IN:B.P'], ['IN:B.P', 'IN:C.P']]), {});
    assert.match(many.message, /^三个输入接在了一起/);
  });
});

/* ---------------------------------------------------------------------------
 * 4b. Switch mode: feedback loops whose gates all float (review finding R7)
 * ------------------------------------------------------------------------- */

describe('simulate: switch-mode loops that never got started', () => {
  // three CMOS inverters in a ring, not connected to anything else: n1 -> n2 -> n3 -> n1
  const ring = (start) => {
    const comps = [], pairs = [];
    for (let k = 0; k < 3; k++) {
      const p = 'M' + (start + 2 * k), n = 'M' + (start + 2 * k + 1);
      comps.push({ id: p, type: 'PMOS' }, { id: n, type: 'NMOS' });
      const inp = 'M' + (start + 2 * ((k + 2) % 3)) + '.D'; // previous stage's output (its PMOS drain)
      pairs.push([p + '.S', 'VDD.P'], [n + '.S', 'GND.P'], [p + '.D', n + '.D'], [p + '.G', inp], [n + '.G', inp]);
    }
    return { comps, pairs };
  };
  const withInverter = (extra) => {
    const c = circuit(
      [{ id: 'M1', type: 'PMOS' }, { id: 'M2', type: 'NMOS' }].concat(extra.comps),
      [['M1.S', 'VDD.P'], ['M1.G', 'IN:A.P'], ['M1.D', 'OUT:Y.P'], ['M2.D', 'OUT:Y.P'], ['M2.G', 'IN:A.P'], ['M2.S', 'GND.P']].concat(extra.pairs));
    return c;
  };

  it('a dangling ring oscillator oscillates (as the same ring of NOT gates does in a gate level)', () => {
    const c = withInverter(ring(3));
    for (const A of [0, 1]) {
      const r = SPICE.simulate(LV_INV, c, { A });
      assert.equal(r.ok, false);
      assert.equal(r.status, 'oscillation');
      assert.match(r.message, /^电路在振荡，停不下来/);
    }
    assert.equal(SPICE.runLevel(LV_INV, c).passed, false);
    // the gate-mode twin
    const g = circuit([{ id: 'X1', type: 'NOT' }, { id: 'X2', type: 'NOT' }, { id: 'X3', type: 'NOT' }],
      [['X1.Y', 'X2.A'], ['X2.Y', 'X3.A'], ['X3.Y', 'X1.A']]);
    assert.equal(SPICE.simulate(LV_G, g, {}).status, 'oscillation');
  });

  it('an inverter fed by its own output oscillates', () => {
    const c = withInverter({ comps: [{ id: 'M3', type: 'PMOS' }, { id: 'M4', type: 'NMOS' }],
      pairs: [['M3.S', 'VDD.P'], ['M4.S', 'GND.P'], ['M3.D', 'M4.D'], ['M3.G', 'M3.D'], ['M4.G', 'M3.D']] });
    assert.equal(SPICE.simulate(LV_INV, c, { A: 0 }).status, 'oscillation');
  });

  it('a dangling two-inverter latch is stable either way: no oscillation, contract result kept', () => {
    const c = withInverter({ comps: [{ id: 'M3', type: 'PMOS' }, { id: 'M4', type: 'NMOS' }, { id: 'M5', type: 'PMOS' }, { id: 'M6', type: 'NMOS' }],
      pairs: [['M3.S', 'VDD.P'], ['M4.S', 'GND.P'], ['M3.D', 'M4.D'], ['M5.S', 'VDD.P'], ['M6.S', 'GND.P'], ['M5.D', 'M6.D'],
        ['M3.G', 'M5.D'], ['M4.G', 'M5.D'], ['M5.G', 'M3.D'], ['M6.G', 'M3.D']] });
    for (const A of [0, 1]) {
      const r = SPICE.simulate(LV_INV, c, { A });
      assert.equal(r.status, 'ok');
      assert.equal(r.outputs.Y, 1 - A);
      assert.equal(r.transistors.M3, null); // the start state (all off, gates floating) is what is reported
    }
  });

  it('a gate that nothing can ever drive is just floating (unchanged)', () => {
    const c = withInverter({ comps: [{ id: 'M3', type: 'NMOS' }], pairs: [['M3.D', 'OUT:Y.P'], ['M3.S', 'GND.P']] });
    const r = SPICE.simulate(LV_INV, c, { A: 0 });
    assert.equal(r.status, 'ok');
    assert.equal(r.transistors.M3, null);
    assert.ok(r.warnings.includes('M3 的栅极悬空'));
    assert.equal(SPICE.runLevel(LV_INV, c).passed, true);
  });
});

/* ---------------------------------------------------------------------------
 * Auto-placement (round 2: design-gate-a B1, design-gate-b B1, design-adder ADD-B2, design-mos B1)
 * ------------------------------------------------------------------------- */

describe('partGeom: logic.js and the editor use the same symbol sizes', () => {
  it('body box and pin offsets match SPICE.Editor.geom for every LIB type', () => {
    require('../src/editor.js'); // loads under Node (no DOM access at load time)
    const geom = globalThis.SPICE.Editor.geom;
    for (const type of Object.keys(SPICE.LIB)) {
      const mine = SPICE.partGeom(type), ed = geom(type);
      assert.deepEqual(mine.box, ed.box.slice(0, 4), type + ' body box');
      assert.deepEqual(Object.keys(mine.pins).sort(), ed.pinList.slice().sort(), type + ' pin names');
      for (const n of ed.pinList) assert.deepEqual(mine.pins[n], ed.pins[n].slice(0, 2), type + '.' + n + ' pin offset');
      assert.deepEqual(Object.keys(mine.pins).sort(), SPICE.LIB[type].pins.map((q) => q.name).sort(), type + ' has every LIB pin');
    }
  });
  it('rect holds the body and every pin', () => {
    assert.deepEqual(SPICE.partGeom('NAND').rect, [-60, -30, 60, 30]);
    assert.deepEqual(SPICE.partGeom('FA').rect, [-60, -60, 60, 60]);
    assert.deepEqual(SPICE.partGeom('HA').rect, [-60, -40, 60, 40]);
    assert.deepEqual(SPICE.partGeom('NMOS').rect, [-40, -40, 26, 40]);
    assert.deepEqual(SPICE.partGeom('MUX').rect, [-60, -48, 60, 60]);
  });
});

describe('autoPlace: footprint-aware, reading order', () => {
  const LV_GATES = mkLevel({ id: 'g', inputs: ['A', 'B'], outputs: ['Y'], palette: Object.keys(SPICE.LIB) });
  const LV_ADD = mkLevel({ id: 'a', inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['S2', 'S1', 'S0'] });
  const LV_NAND2 = mkLevel({ id: 'm', mode: 'switch', rails: true, inputs: ['A', 'B'], outputs: ['Y'] });
  const LV_LOCKED = mkLevel({ id: 'l', mode: 'switch', rails: true, inputs: ['A'], outputs: ['Y'],
    locked: [{ id: 'R0', type: 'R', x: 320, y: 400, value: 10000, locked: true }] });

  const rectAt = (c) => { const r = SPICE.partGeom(c.type).rect; return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]]; };
  const bodyAt = (c) => { const r = SPICE.partGeom(c.type).box; return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]]; };
  const gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
  const pinsAt = (c) => Object.values(SPICE.partGeom(c.type).pins).map(([x, y]) => [c.x + x, c.y + y]);
  /** Adds the parts one by one, as palette clicks do. */
  function place(level, types) {
    const c = SPICE.emptyCircuit();
    for (const t of types) {
      const p = SPICE.autoPlace(level, c, t);
      c.comps.push({ id: SPICE.nextId(level, c, t), type: t, x: p.x, y: p.y });
    }
    return c;
  }
  /** Smallest clear space between any player part and any other part (fixed and locked ones too). */
  function clearance(level, c) {
    const all = SPICE.fullCircuit(level, c).comps;
    const mine = new Set(c.comps.map((x) => x.id));
    let foot = Infinity, body = Infinity, pin = Infinity;
    all.forEach((a, i) => all.forEach((b, j) => {
      if (j <= i || (!mine.has(a.id) && !mine.has(b.id))) return;
      foot = Math.min(foot, gap(rectAt(a), rectAt(b)));
      body = Math.min(body, gap(bodyAt(a), bodyAt(b)));
      for (const p of pinsAt(a)) for (const q of pinsAt(b)) pin = Math.min(pin, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }));
    return { foot, body, pin };
  }
  const xy = (c) => c.comps.map((x) => [x.x, x.y]);

  it('gate-a B1: a chain placed in order runs left to right, toward the outputs', () => {
    const c = place(LV_GATES, ['NOT', 'NOT', 'NAND']);
    assert.deepEqual(xy(c), [[320, 300], [500, 300], [680, 300]]);
    // generally: within a row, a later part is never left of an earlier one
    for (const types of [['NAND', 'NOT', 'XOR', 'AND', 'OR', 'NOR', 'NAND', 'NAND', 'NOT'], ['FA', 'HA', 'FA', 'MAJ', 'FA'], ['MUX', 'NOT', 'MUX', 'NAND', 'MUX']]) {
      const d = place(LV_GATES, types);
      d.comps.forEach((b, j) => d.comps.slice(0, j).forEach((a) => {
        if (a.y === b.y) assert.ok(b.x > a.x, `${b.id} (${b.x},${b.y}) is left of the earlier ${a.id} (${a.x},${a.y})`);
      }));
    }
  });

  it('gate-b B1: pins of neighbouring parts do not interleave (60 units of clear space, whatever the types)', () => {
    const three = place(LV_GATES, ['NAND', 'NAND', 'NAND']);
    assert.ok(clearance(LV_GATES, three).pin >= 60, JSON.stringify(xy(three)));
    const seqs = [
      [LV_GATES, ['NAND', 'NAND', 'NAND', 'NAND', 'NAND', 'NAND', 'NAND', 'NAND', 'NAND']],
      [LV_GATES, ['NOT', 'XOR', 'MUX', 'NAND', 'MUX', 'NOT', 'OR', 'AND']],
      [LV_ADD, ['FA', 'FA', 'HA', 'HA', 'XOR', 'AND']],
      [LV_ADD, ['HA', 'FA', 'MAJ', 'XOR', 'MAJ', 'FA']],
      [LV_NAND2, ['PMOS', 'PMOS', 'NMOS', 'NMOS', 'R', 'R', 'NMOS', 'PMOS']],
      [LV_NAND2, ['NMOS', 'NMOS', 'NMOS', 'NMOS', 'PMOS', 'PMOS', 'PMOS', 'PMOS']],
      [LV_INV, ['R', 'NMOS', 'PMOS', 'R']],
      [LV_LOCKED, ['NMOS', 'PMOS', 'NMOS', 'R']],
    ];
    for (const [lv, types] of seqs) {
      const c = place(lv, types);
      const cl = clearance(lv, c);
      const where = lv.id + ' ' + c.comps.map((x) => `${x.type}@${x.x},${x.y}`).join(' ');
      assert.ok(cl.foot >= 60, `footprints ${cl.foot} apart: ${where}`);
      assert.ok(cl.body >= 60 && cl.pin >= 60, `bodies ${cl.body}, pins ${cl.pin} apart: ${where}`);
      for (const p of c.comps) { // on the grid, on the board, between the IO columns
        assert.equal(p.x % 20, 0); assert.equal(p.y % 20, 0);
        const r = rectAt(p);
        assert.ok(r[0] >= 130 + 60 && r[2] <= 870 - 60 && r[1] >= 20 && r[3] <= 580, 'off the board or in the IO column: ' + where);
      }
    }
  });

  it('adder ADD-B2: tall chips (FA, MAJ are 120 units tall) never overlap or touch', () => {
    for (const types of [['FA', 'FA'], ['MAJ', 'MAJ'], ['HA', 'FA'], ['FA', 'FA', 'FA', 'FA', 'FA', 'FA']]) {
      const c = place(LV_ADD, types);
      const cl = clearance(LV_ADD, c);
      assert.ok(cl.body >= 60 && cl.pin >= 60, types.join('+') + ' ' + JSON.stringify(xy(c)) + ' ' + JSON.stringify(cl));
    }
    assert.deepEqual(xy(place(LV_ADD, ['FA', 'FA'])), [[320, 300], [500, 300]]);
  });

  it('mos B1: PMOS lands on the VDD side, NMOS on the GND side, facing pins well apart', () => {
    const c = place(LV_INV, ['PMOS', 'NMOS']);
    assert.deepEqual(xy(c), [[320, 200], [320, 400]]);
    const drainP = pinsAt(c.comps[0])[2], drainN = pinsAt(c.comps[1])[0]; // PMOS pins S G D, NMOS pins D G S
    assert.deepEqual([drainP, drainN], [[340, 240], [340, 360]]);
    assert.deepEqual(xy(place(LV_INV, ['NMOS', 'PMOS'])), [[320, 400], [320, 200]], 'the order of the clicks does not matter');
    // CMOS NAND, four parts: pull-up row over pull-down row, each row left to right
    const n = place(LV_NAND2, ['PMOS', 'PMOS', 'NMOS', 'NMOS']);
    assert.deepEqual(xy(n), [[320, 200], [460, 200], [320, 400], [460, 400]]);
    assert.ok(clearance(LV_NAND2, n).pin >= 60);
    // every part stays in the band between the rails
    for (const p of place(LV_NAND2, ['NMOS', 'NMOS', 'NMOS', 'NMOS', 'NMOS', 'NMOS', 'NMOS', 'NMOS']).comps) {
      const r = rectAt(p);
      assert.ok(r[1] >= 64 + 60 && r[3] <= 536 - 60, JSON.stringify(p));
    }
  });

  it('keeps clear of locked parts, at the level position or where the editor says they are now', () => {
    // R0 is locked at (320,400), the NMOS home spot
    const p = SPICE.autoPlace(LV_LOCKED, SPICE.emptyCircuit(), 'NMOS');
    assert.deepEqual(p, { x: 440, y: 400 });
    // the player dragged R0 away: the editor passes the live parts
    const live = SPICE.levelFixedComps(LV_LOCKED).concat([{ id: 'R0', type: 'R', x: 700, y: 300 }]);
    assert.deepEqual(SPICE.autoPlace(LV_LOCKED, SPICE.emptyCircuit(), 'NMOS', live), { x: 320, y: 400 });
    // parts the player dragged somewhere are respected as well
    const moved = { comps: [{ id: 'X1', type: 'NAND', x: 340, y: 320 }], wires: [] };
    const q = SPICE.autoPlace(LV_GATES, moved, 'NAND');
    assert.ok(gap(rectAt({ type: 'NAND', x: q.x, y: q.y }), rectAt(moved.comps[0])) >= 60, JSON.stringify(q));
  });

  it('a crowded board degrades step by step: tighter spacing before any overlap', () => {
    const c = place(LV_GATES, new Array(22).fill('NAND'));
    const cl = clearance(LV_GATES, c);
    assert.ok(cl.foot >= 20, 'footprints ' + cl.foot + ' apart');
    assert.equal(new Set(c.comps.map((p) => p.x + ',' + p.y)).size, 22);
    // even past that (nothing fits any more) every part gets its own spot on the board
    const full = place(LV_GATES, new Array(40).fill('NAND'));
    assert.equal(new Set(full.comps.map((p) => p.x + ',' + p.y)).size, 40);
    for (const p of full.comps) { const r = rectAt(p); assert.ok(r[0] >= 20 && r[2] <= 980 && r[1] >= 20 && r[3] <= 580, JSON.stringify(p)); }
    // the first 15 gates (3 columns × 5 rows) keep the full clear space
    assert.ok(clearance(LV_GATES, { comps: c.comps.slice(0, 15), wires: [] }).foot >= 60);
  });

  it('parseNetlist places new parts with the same rule', () => {
    const r = SPICE.parseNetlist(LV_XOR, 'X1 A B N1 NAND\nX2 A N1 N2 NAND\nX3 N1 B N3 NAND\nX4 N2 N3 Y NAND', SPICE.emptyCircuit());
    assert.deepEqual(r.errors, []);
    assert.ok(clearance(LV_XOR, r.circuit).foot >= 60, JSON.stringify(xy(r.circuit)));
  });
});

describe('autoPlace order (review finding R10, updated in round 2)', () => {
  it('the second part never lands above or left of the first: it goes to its right', () => {
    const one = { comps: [{ id: 'X1', type: 'XOR', x: 320, y: 300 }], wires: [] };
    assert.deepEqual(SPICE.autoPlace(LV_XOR, SPICE.emptyCircuit(), 'XOR'), { x: 320, y: 300 });
    assert.deepEqual(SPICE.autoPlace(LV_XOR, one, 'AND'), { x: 500, y: 300 });
  });

  // final verification, round 2: in add-1 the tutorial wires the XOR's output to lamp S before the AND is
  // placed. The AND landed at (500,300), on that wire. A spot that sits on a drawn wire is not taken: the
  // part is stacked under its neighbour instead (rule 6).
  it('a part is not placed on a wire that is already drawn: it goes under the first part', () => {
    const LV2 = mkLevel({ id: 'ha', inputs: ['A', 'B'], outputs: ['S', 'C'], palette: ['XOR', 'AND'] });
    const w = (id, a, b) => ({ id, a: { comp: a.split('.')[0], pin: a.split('.')[1] }, b: { comp: b.split('.')[0], pin: b.split('.')[1] } });
    const c = { comps: [{ id: 'X1', type: 'XOR', x: 320, y: 300 }], wires: [w('w1', 'IN:A.P', 'X1.A'), w('w2', 'IN:B.P', 'X1.B')] };
    assert.deepEqual(SPICE.autoPlace(LV2, c, 'AND'), { x: 500, y: 300 }, 'input wires do not block the row');
    c.wires.push(w('w3', 'X1.Y', 'OUT:S.P'));
    const p = SPICE.autoPlace(LV2, c, 'AND');
    assert.deepEqual(p, { x: 320, y: 420 });
    // the editor's live list (with ids) gives the same answer; without ids the wires are unknown
    const live = SPICE.fullCircuit(LV2, c).comps.map((k) => ({ id: k.id, type: k.type, x: k.x, y: k.y }));
    assert.deepEqual(SPICE.autoPlace(LV2, c, 'AND', live), { x: 320, y: 420 });
    assert.deepEqual(SPICE.autoPlace(LV2, c, 'AND', live.map((k) => ({ type: k.type, x: k.x, y: k.y }))), { x: 500, y: 300 });
    // the stacked part keeps the full clear space from the first one
    const r1 = SPICE.partGeom('XOR').rect, r2 = SPICE.partGeom('AND').rect;
    assert.ok((p.y + r2[1]) - (300 + r1[3]) >= 60);
  });
});
