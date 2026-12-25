/* SPICE：静电纪元 — side level alu-6s1 (支线练习, CONTRACT §13): meet the ALU1 unlocked by alu-6.
 * The four switches on the pins of the same name, CIN open (0): the table is ALU1's own with CIN = 0. Its text
 * (client, brief, fact) is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  const ins = ['F1', 'F0', 'A', 'B'], outs = ['Y', 'COUT'];
  const chip = [comp('X1', 'ALU1', 500, 300)];
  const io = function (f1, f0, a, b) { return ['IN:F1.P-X1.' + f1, 'IN:F0.P-X1.' + f0, 'IN:A.P-X1.' + a, 'IN:B.P-X1.' + b, 'X1.Y-OUT:Y.P', 'X1.COUT-OUT:COUT.P']; };

  SPICE._levelDefs.push(level({
    id: 'alu-6s1', tier: 'alu', num: 6.1, side: 1, parent: 'alu-6',
    title: '四种算法',
    goal: '把 ALU1 接上：F1F0 = 00 与，01 或，10 加，11 加非B。没接的 CIN 按 0 算。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'F', bits: ['F1', 'F0'], labels: { 0: '与', 1: '或', 2: '加', 3: '加非B' } }],
    palette: ['ALU1', 'OR'],
    // lamps at x = 900: at 930 the name COUT reached the board's right edge
    layout: ioLayout(ins, [140, 200, 320, 380], outs, [260, 340], 900),
    tests: truthTable(ins, outs, function (v) {
      if (!v.F1) return { Y: v.F0 ? (v.A | v.B) : (v.A & v.B), COUT: 0 };
      const s = v.A + (v.F0 ? 1 - v.B : v.B);
      return { Y: s % 2, COUT: s >= 2 ? 1 : 0 };
    }),
    solution: circuit(chip, io('F1', 'F0', 'A', 'B')),
    wrong: [
      { why: 'F1、F0 接反了：与、加两种算法换了位置', circuit: circuit(chip, io('F0', 'F1', 'A', 'B')) },
      { why: '开关 B 接到了 CIN', circuit: circuit(chip, io('F1', 'F0', 'A', 'CIN')) }
    ],
    unlocks: null,
    hints: [
      'ALU1 就是「一位运算单元」那一关的电路：F1、F0 选算法，A、B 是两个数，CIN 是低位送来的进位。',
      '四个开关接 ALU1 的同名引脚，CIN 空着。Y、COUT 接同名的灯。',
      '接好后拨 F1F0 = 11、A=0、B=0：0 加上非 0 是 1。1 个零件就能拿三颗星。',
      '把 A、B、F1、F0 接到 ALU1 的同名脚，CIN 留空。Y 接结果灯，COUT 接进位灯。试着拨 F1、F0，就能换算法。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 ALU1：「一位运算单元」那一关的电路。放一个 ALU1，再拨 F1、F0 试试四种算法。', target: 'palette:ALU1', until: 'placed:ALU1' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
