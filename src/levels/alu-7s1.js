/* SPICE：静电纪元 — side level alu-7s1 (支线练习, CONTRACT §13): ALU4's Z flag.
 * Two numbers are equal when their difference is 0: F1F0 = 11 (both on VDD), the switches on the low pins, EQ = Z.
 * Its text is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'];
  const chip = [comp('X1', 'ALU4', 520, 320)];
  const data = ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0'];

  SPICE._levelDefs.push(level({
    id: 'alu-7s1', tier: 'alu', num: 7.1, side: 1, parent: 'alu-7',
    title: '对暗号',
    goal: '当两位暗号 A1A0 和 B1B0 一样时，EQ 灯亮。',
    mode: 'gate',
    rails: true,
    inputs: ins, outputs: ['EQ'],
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }],
    palette: ['ALU4', 'OR'],
    layout: Object.assign(ioLayout(ins, [200, 240, 360, 400], ['EQ'], [300]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(ins, ['EQ'], function (v) { return { EQ: v.A1 === v.B1 && v.A0 === v.B0 ? 1 : 0 }; }),
    solution: circuit(chip, ['VDD.P-X1.F1', 'VDD.P-X1.F0'].concat(data, ['X1.Z-OUT:EQ.P'])),
    wrong: [
      { why: '算的是加法：只有两个都是 00 时才亮', circuit: circuit(chip, ['VDD.P-X1.F1'].concat(data, ['X1.Z-OUT:EQ.P'])) },
      { why: 'EQ 接了 C：够减就亮', circuit: circuit(chip, ['VDD.P-X1.F1', 'VDD.P-X1.F0'].concat(data, ['X1.C-OUT:EQ.P'])) }
    ],
    unlocks: null,
    hints: [
      '两个数如果一样，它们的差就一定是 0。ALU4 正好会做减法，对应的是 F1F0 = 11。',
      '把 F1 和 F0 两个选择引脚都接电源 VDD，把两人的暗号分别接进 ALU4 的 A 和 B 的低两位，高位空着不接。',
      '减法算好了，ALU4 的哪一个输出正好能说明“差等于 0”呢？只用 1 个零件就能拿三颗星。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
