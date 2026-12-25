/* SPICE：静电纪元 — side level gate-6s2 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // XNOR on three switches: all three the same. Comparing all three pairs and joining them passes with ★
  // (3 XNOR + 2 AND, cost 19). ★★★ is two comparisons that share B (A=B and B=C already force A=C)
  // and one AND (cost 12, delay 6); NOR(XOR(A,B), XOR(B,C)) ties it but needs NOR, not in this 零件栏.
  // First 8-row table of the gate tier (it eases gate-7). Unanimity is not majority: gate-8 still needs
  // all three pairs, and nothing here builds a three-input NAND.
  SPICE._levelDefs.push(level({
    id: 'gate-6s2', tier: 'gate', num: 6.2, side: 2, parent: 'gate-6',
    title: '三台对表',
    goal: 'A、B、C 三个读数全都一样时 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['Y'],
    palette: ['XNOR', 'AND', 'OR'],
    layout: ioLayout(['A', 'B', 'C'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C'], ['Y'], function (v) { return { Y: v.A === v.B && v.B === v.C ? 1 : 0 }; }),
    solution: circuit([
      comp('X1', 'XNOR', 380, 210), comp('X2', 'XNOR', 380, 390), comp('X3', 'AND', 680, 300)
    ], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:B.P-X2.A', 'IN:C.P-X2.B',
      'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '只比了 A 和 B：C 不一样也亮',
        circuit: circuit([comp('X1', 'XNOR', 380, 210)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '两次比较用或门合起来：只要有一对一样就亮了',
        circuit: circuit([comp('X1', 'XNOR', 380, 210), comp('X2', 'XNOR', 380, 390), comp('X3', 'OR', 680, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:B.P-X2.A', 'IN:C.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
        ]) },
      { why: '把 A 和 B 的比较结果再和 C 比：A、B 都是 0、C 是 1 时也亮了',
        circuit: circuit([comp('X1', 'XNOR', 380, 210), comp('X2', 'XNOR', 640, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P'
        ]) }
    ],
    unlocks: null,
    hints: [
      '“三个都一样”可以拆成两两比较：同或门一次只能比两个读数，一样时输出 1。',
      '三对都比：A 和 B、A 和 C、B 和 C 各用一个 XNOR，再用与门把结果合起来，三个都是 1 时 Y 才是 1。这样就能过关。',
      '三对都比要 5 个零件，只有一颗星；3 个零件就能拿三颗星。这三对里面，真的每一对都非比不可吗？',
      '用两块 XNOR，一块比 A 和 B，另一块比 B 和 C。把两个结果接进 AND，再接 Y。B 已经替你把三台串起来了。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
