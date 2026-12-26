/* SPICE：静电纪元 — side level alu-3s1 (支线练习, CONTRACT §13): meet the CMP4 unlocked by alu-3.
 * Two-bit numbers on the four-bit chip: the high pins open read 0 on both sides, so it compares the low two bits.
 * Its text (client, brief, fact) is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['GT', 'EQ', 'LT'];
  const chip = [comp('X1', 'CMP4', 500, 300)];
  const lamps = ['X1.GT-OUT:GT.P', 'X1.EQ-OUT:EQ.P', 'X1.LT-OUT:LT.P'];
  const io = function (a1, a0, b1, b0) { return ['IN:A1.P-X1.' + a1, 'IN:A0.P-X1.' + a0, 'IN:B1.P-X1.' + b1, 'IN:B0.P-X1.' + b0].concat(lamps); };

  SPICE._levelDefs.push(level({
    id: 'alu-3s1', tier: 'alu', num: 3.1, side: 1, parent: 'alu-3',
    title: '比身高',
    goal: '比较两个两位数 A1A0 和 B1B0：A 大时 GT 亮，一样大时 EQ 亮，A 小时 LT 亮。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }],
    palette: ['CMP4', 'ADD4'],
    layout: ioLayout(ins, [180, 220, 340, 380], outs, [220, 300, 380]),
    tests: truthTable(ins, outs, function (v) {
      const a = num(v, ['A1', 'A0']), b = num(v, ['B1', 'B0']);
      return { GT: a > b ? 1 : 0, EQ: a === b ? 1 : 0, LT: a < b ? 1 : 0 };
    }),
    solution: circuit(chip, io('A1', 'A0', 'B1', 'B0')),
    wrong: [
      { why: 'B 接到了 A 的引脚上：GT 和 LT 反了', circuit: circuit(chip, io('B1', 'B0', 'A1', 'A0')) },
      { why: '两位接反了：A1 接到了低位', circuit: circuit(chip, io('A0', 'A1', 'B1', 'B0')) }
    ],
    unlocks: null,
    hints: [
      'CMP4 比较的是两个四位数，不过两位数也能交给它来比：只要接低两位，高位空着不接就会按 0 算。',
      '把 A1、A0 接到 CMP4 的 A1、A0，把 B1、B0 接到 B1、B0，再把三个输出接到同名的灯上。',
      '高位全部空着时两边都会按 0 算，实际比较的就是低两位。只用 1 个零件就能拿三颗星，接好后拨几行开关仔细核对一下。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 CMP4，就是「比较器」那一关的电路，现在装进了一块芯片。放一个 CMP4 到画布上。', target: 'palette:CMP4', until: 'placed:CMP4' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
