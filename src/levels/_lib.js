/* SPICE：静电纪元 — shared helpers for the level files in src/levels/ (one file per level).
 * Data only: no DOM access, safe under Node. Browser load order: logic.js, levels/_lib.js,
 * levels/<id>.js (any order), story.js, levels.js (the assembler). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  // The level files of tier 8 use the instruction set and the bus: the build loads both before this file. Where they are not
  // there (textpack.js runs the level files for their ids alone), programs and tests stay empty
  if (!SPICE.bus && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('../logic.js');

  // ---------------------------------------------------------------- helpers

  // Local truth-table helper (same output shape as SPICE.truthTable in the contract):
  // all 2^n rows in binary order, first input = most significant bit.
  function truthTable(inputNames, outputNames, fn) {
    const n = inputNames.length;
    const rows = [];
    for (let k = 0; k < (1 << n); k++) {
      const inputs = {};
      inputNames.forEach(function (name, i) { inputs[name] = (k >> (n - 1 - i)) & 1; });
      const out = fn(Object.assign({}, inputs)) || {};
      const expected = {};
      outputNames.forEach(function (o) { expected[o] = out[o] ? 1 : 0; });
      rows.push({ inputs: inputs, expected: expected });
    }
    return rows;
  }

  // 'X1.Y' -> {comp:'X1', pin:'Y'};  'IN:A.P' -> {comp:'IN:A', pin:'P'}
  function pinRef(key) {
    const i = key.lastIndexOf('.');
    return { comp: key.slice(0, i), pin: key.slice(i + 1) };
  }

  // wireList('w', ['IN:A.P-OUT:Y.P', ...]) -> [{id:'w1', a:{…}, b:{…}}, …]
  function wireList(prefix, specs) {
    return specs.map(function (s, i) {
      const parts = s.split('-');
      return { id: prefix + (i + 1), a: pinRef(parts[0]), b: pinRef(parts[1]) };
    });
  }

  // (v1.6: value, for the parts of an analog level: ohms, farads, metres of channel width)
  function comp(id, type, x, y, value) {
    const c = { id: id, type: type, x: x, y: y };
    if (value != null) c.value = value;
    return c;
  }
  function circuit(comps, wireSpecs) { return { comps: comps, wires: wireList('w', wireSpecs || []) }; }

  // Fixed IO layout: inputs at x=70, outputs at x=930 (or outX), with explicit y values.
  function ioLayout(inputs, inYs, outputs, outYs, outX, inX) {
    const lay = {};
    inputs.forEach(function (n, i) { lay['IN:' + n] = { x: inX || 70, y: inYs[i] }; });
    outputs.forEach(function (n, i) { lay['OUT:' + n] = { x: outX || 930, y: outYs[i] }; });
    return lay;
  }

  function level(def) {
    return Object.assign({
      rails: false,
      maxParts: null,
      layout: undefined,
      locked: [],
      lockedWires: [],
      unlocks: null,
      tutorial: [],
      dialogueBefore: [],
      dialogueAfter: []
    }, def.mode === 'analog' ? ANALOG : {}, def.bus ? { tests: SPICE.bus ? SPICE.bus.testsOf(def) : [] } : {}, def);
  }
  // v1.6 (tier CANCER on, CONTRACT §6): a level in volts. maxParts is about five times the largest par: it bounds what
  // a run can cost. plot is the voltage axis of the 打印纸
  const ANALOG = { maxParts: 24, loads: [], plot: { min: 0, max: 5 } };

  const not1 = function (v) { return { Y: v.A ? 0 : 1 }; };

  // v1.4 (tier 运算器): switches and lamps read as one binary number, first name = most significant bit.
  // num(v, ['A3', 'A2', 'A1', 'A0']) reads a row's switches as a number; bitsOf(['COUT', 'S3', …], x) writes x
  // into those names (a row's expected outputs). x = null (v1.5: a number not known yet) writes null into each.
  function num(v, names) { return names.reduce(function (s, n) { return s * 2 + (v[n] ? 1 : 0); }, 0); }
  function bitsOf(names, x) {
    const r = {};
    names.forEach(function (n, i) { r[n] = x === null ? null : Math.floor(x / Math.pow(2, names.length - 1 - i)) % 2; });
    return r;
  }

  // v1.5 (tier 时序与存储器): the tests of a sequence level are steps in order, and what the circuit remembers carries
  // from one step to the next (CONTRACT §6). steps(ins, outs, script, model, groups) writes them out:
  //   script  one entry per step, the inputs that change in it: { S: 1 }, or a whole group as a number, { D: 9 }
  //           (groups: { D: ['D3', 'D2', 'D1', 'D0'] }). The first entry is power-on: inputs it does not name are 0
  //   model   the rule the goal states, read one step at a time:
  //           init() → what is remembered at power-on (null: nobody knows yet)
  //           step(state, prev, cur) → what is remembered after the step (prev: the inputs before it, null at power-on)
  //           out(state, cur) → { output: 0, 1 or null }; null = not known, the step does not check it (「–」)
  function steps(ins, outs, script, model, groups) {
    const tests = [];
    let prev = null, state = model.init();
    script.forEach(function (change, k) {
      const cur = {};
      ins.forEach(function (n) { cur[n] = prev ? prev[n] : 0; });
      Object.keys(change).forEach(function (name) {
        const bits = groups && groups[name];
        if (!bits && !ins.includes(name)) throw new Error('step ' + k + ': no input or group ' + name);
        Object.assign(cur, bits ? bitsOf(bits, change[name]) : { [name]: change[name] });
      });
      state = model.step(state, prev, cur);
      const out = model.out(state, cur), expected = {};
      outs.forEach(function (o) { expected[o] = out[o]; });
      tests.push({ inputs: cur, expected: expected });
      prev = cur;
    });
    return tests;
  }
  // did `clock` go from 0 to 1 in this step (its rising edge)?
  function rise(prev, cur, clock) { return !!prev && prev[clock] === 0 && cur[clock] === 1; }

  // v1.6 (tier CANCER on): the lines of the 打印纸 and the value lists of an analog level (CONTRACT §6).
  //   curve(analysis, out, band)  one line per point of a .DC analysis; band(x) → [lo, hi], or null: not checked
  //   wave(analysis, out, band)   one line per printed moment of a .TRAN analysis; band(t), t in seconds
  //   series(E6, from, to)        the preferred values between two values, both included (E6 = 1 1.5 2.2 3.3 4.7 6.8)
  const E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];
  function series(mantissas, from, to) {
    const r = [];
    for (let d = -13; d < 9; d++) {
      mantissas.forEach(function (m) {
        const v = Number((m * Math.pow(10, d)).toPrecision(2));
        if (v >= from * 0.999 && v <= to * 1.001) r.push(v);
      });
    }
    return r;
  }
  function points(from, to, step) {
    const r = [], n = Math.round((to - from) / step);
    for (let k = 0; k <= n; k++) r.push(Number((from + k * step).toPrecision(9)));
    return r;
  }
  function curve(an, out, band) {
    return points(an.from, an.to, an.step).map(function (x) { return { inputs: { [an.sweep]: x }, expected: { [out]: band(x) } }; });
  }
  function wave(an, out, band) {
    return points(0, an.stop, an.step).map(function (t) { return { t: t, expected: { [out]: band(t) } }; });
  }

  // v1.8 (tier 微处理器): boards with bus wires (bus.js, CONTRACT §16).
  //   four('OP') → ['OP3', 'OP2', 'OP1', 'OP0'];  bus('OP', bits?, more?) → an entry of level.groups
  //   locked(['XPC.Q-XROM.A', …]) → the wires that come with the board
  //   board(comps, wires, rom?) → a circuit; rom: the lines of the program store that the player filled in, 16 words
  //   program(text) → 16 words out of assembly text
  function four(n) { return [3, 2, 1, 0].map(function (k) { return n + k; }); }
  function bus(name, bits, more) { return Object.assign({ name: name, bits: bits || four(name) }, more || {}); }
  function locked(list) { return wireList('L', list); }
  function board(comps, wires, rom) { return Object.assign(circuit(comps, wires), rom ? { data: { XROM: rom } } : {}); }
  function program(text) { const w = SPICE.isa ? SPICE.isa.asm(text) : []; while (w.length < 16) w.push(0); return w; }
  // … and the levels with instruction cards (mode 'stage', stage 'asm': src/stages/asm-engine.js):
  //   asm(text) → the player's work out of assembly text
  //   tapes([[3, 5, 4, 2], …], f, names) → tapes of pairs, with f(a, b) to be reported for each pair
  //   pairs(lo, hi, f, ok?) → one short tape for every pair from lo to hi (that ok allows)
  function asm(text) { return { rom: SPICE.isa ? SPICE.isa.asm(text) : [] }; }
  function tapes(list, f, names) {
    return list.map(function (tape, i) {
      const expect = [];
      for (let k = 0; k + 1 < tape.length; k += 2) expect.push(f(tape[k], tape[k + 1]));
      return { name: names[i], tape: tape, expect: expect };
    });
  }
  function pairs(lo, hi, f, ok) {
    const r = [];
    for (let a = lo; a <= hi; a++) for (let b = lo; b <= hi; b++) if (!ok || ok(a, b)) r.push({ tape: [a, b], expect: [f(a, b)] });
    return r;
  }

  const GATES_ALL = ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ'];

  SPICE._lv = { truthTable: truthTable, pinRef: pinRef, wireList: wireList, comp: comp, circuit: circuit, ioLayout: ioLayout, level: level, not1: not1, GATES_ALL: GATES_ALL, num: num, bitsOf: bitsOf, steps: steps, rise: rise,
    E6: E6, series: series, curve: curve, wave: wave,
    four: four, bus: bus, locked: locked, board: board, program: program, asm: asm, tapes: tapes, pairs: pairs };
  SPICE._levelDefs = SPICE._levelDefs || [];

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
