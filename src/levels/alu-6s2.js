/* SPICE：静电纪元 — side level alu-6s2 (支线练习, CONTRACT §13): chain two ALU1 slices.
 * 加 on both slices (F1 = 1 from VDD, F0 open or on GND), the low slice's COUT into the high slice's CIN. Only 加:
 * alu-7's step (the first CIN follows the operation) stays untold. Its text is in text/side-alu.json. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['C', 'S1', 'S0'];
  const slices = [comp('X1', 'ALU1', 340, 400), comp('X2', 'ALU1', 600, 220)];
  const data = ['IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'IN:A1.P-X2.A', 'IN:B1.P-X2.B'];
  const lamps = ['X1.Y-OUT:S0.P', 'X2.Y-OUT:S1.P', 'X2.COUT-OUT:C.P'];

  SPICE._levelDefs.push(level({
    id: 'alu-6s2', tier: 'alu', num: 6.2, side: 2, parent: 'alu-6',
    title: '两片拼一起',
    goal: '用 ALU1 搭出两位加法：A1A0 + B1B0 = C S1 S0（C 是进位）。',
    mode: 'gate',
    rails: true,
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'S', bits: outs }],
    palette: ['ALU1', 'OR'],
    layout: Object.assign(ioLayout(ins, [180, 220, 340, 380], outs, [160, 240, 420]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(ins, outs, function (v) { return bitsOf(outs, num(v, ['A1', 'A0']) + num(v, ['B1', 'B0'])); }),
    solution: circuit(slices, ['VDD.P-X1.F1', 'VDD.P-X2.F1'].concat(data, ['X1.COUT-X2.CIN'], lamps)),
    wrong: [
      { why: 'F1 空着：算的是“与”', circuit: circuit(slices, data.concat(['X1.COUT-X2.CIN'], lamps)) },
      { why: '进位没有传给高位那一片', circuit: circuit(slices, ['VDD.P-X1.F1', 'VDD.P-X2.F1'].concat(data, lamps)) }
    ],
    unlocks: null,
    hints: [
      '一片 ALU1 负责一位：低位放一片，高位放一片。两片都要做加法运算，所以它们的 F1F0 应该都设成 10。',
      '让 F1 一直保持为 1，就接到电源 VDD 上；让 F0 一直保持为 0，就接到地 GND 或者空着不接。',
      '低位那一片的 COUT 必须送到哪里，高位那一片才能算对呢？只用 2 个零件就能拿三颗星。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
