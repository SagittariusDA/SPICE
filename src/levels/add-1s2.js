/* SPICE：静电纪元 — side level add-1s2 (支线练习, CONTRACT §13): the HA in a small new combination.
 * A − B for one binary digit (a half subtractor): the difference D is the HA's S, and the borrow BO
 * (only 0 − 1) is S 且 B, one AND. The HA's S feeds a lamp and a gate at once.
 * Its text (client, brief, fact) is in the text pack, levels['add-1s2']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-1s2', tier: 'adder', num: 1.2, side: 2, parent: 'add-1',
    title: '不够减',
    goal: 'A − B：D 是差，BO 是借位。不够减（0 − 1）时向高位借 1，BO=1，这时 D=1。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['D', 'BO'],
    // HA and AND are what the practice needs; OR is the one distractor. No NOT and no XOR: with them the HA is not needed.
    palette: ['HA', 'AND', 'OR'],
    layout: ioLayout(['A', 'B'], [220, 380], ['D', 'BO'], [220, 380]),
    tests: truthTable(['A', 'B'], ['D', 'BO'], function (v) { return { D: v.A ^ v.B, BO: (1 - v.A) & v.B }; }),
    solution: circuit([comp('X1', 'HA', 400, 260), comp('X2', 'AND', 660, 400)], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P', 'X1.S-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:BO.P'
    ]),
    wrong: [
      { why: 'BO 接了 HA 的进位 C：C 亮在 1 − 1 那一行，不是 0 − 1',
        circuit: circuit([comp('X1', 'HA', 400, 260)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P', 'X1.C-OUT:BO.P']) },
      { why: 'S 和开关 A 进了与门：挑出的是 1 − 0 那一行',
        circuit: circuit([comp('X1', 'HA', 400, 260), comp('X2', 'AND', 660, 400)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P', 'X1.S-X2.A', 'IN:A.P-X2.B', 'X2.Y-OUT:BO.P']) },
      { why: 'S 和开关 B 进了或门：1 − 1 那一行也借了位',
        circuit: circuit([comp('X1', 'HA', 400, 260), comp('X2', 'OR', 660, 400)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P', 'X1.S-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:BO.P']) },
      { why: '只接了差 D，借位 BO 一直悬空',
        circuit: circuit([comp('X1', 'HA', 400, 260)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P']) }
    ],
    unlocks: null,
    hints: [
      '列出四种情况：0 − 0 = 0，1 − 0 = 1，1 − 1 = 0；0 − 1 不够减，借 1 来算 10 − 1 = 1，所以 D=1，BO=1。',
      'D 那一列依次是 0、1、1、0，和 HA 的本位 S 一样。BO 只在 A=0、B=1 那一行是 1，可零件栏里没有非门。',
      'S 在 0 − 1 和 1 − 0 两行都是 1，BO 只要 0 − 1 那一行。拿一个开关和 S 一起送进一个门，把它挑出来：2 个零件就能拿三颗星。',
      '把 A、B 接到 HA，本位 S 接 D。再让 S 和 B 进 AND，输出接 BO。两数不同而 B 为 1 时，才需要借位。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
