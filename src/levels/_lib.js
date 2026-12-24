/* SPICE：静电纪元 — shared helpers for the level files in src/levels/ (one file per level).
 * Data only: no DOM access, safe under Node. Browser load order: logic.js, levels/_lib.js,
 * levels/<id>.js (any order), story.js, levels.js (the assembler). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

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

  function comp(id, type, x, y) { return { id: id, type: type, x: x, y: y }; }
  function circuit(comps, wireSpecs) { return { comps: comps, wires: wireList('w', wireSpecs || []) }; }

  // Fixed IO layout: inputs at x=70, outputs at x=930, with explicit y values.
  function ioLayout(inputs, inYs, outputs, outYs) {
    const lay = {};
    inputs.forEach(function (n, i) { lay['IN:' + n] = { x: 70, y: inYs[i] }; });
    outputs.forEach(function (n, i) { lay['OUT:' + n] = { x: 930, y: outYs[i] }; });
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
    }, def);
  }

  const not1 = function (v) { return { Y: v.A ? 0 : 1 }; };

  const GATES_ALL = ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ'];

  SPICE._lv = { truthTable: truthTable, pinRef: pinRef, wireList: wireList, comp: comp, circuit: circuit, ioLayout: ioLayout, level: level, not1: not1, GATES_ALL: GATES_ALL };
  SPICE._levelDefs = SPICE._levelDefs || [];

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
