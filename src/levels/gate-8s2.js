/* SPICE：静电纪元 — side level gate-8s2 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // MAJ with a veto: three votes, and a lookout's V that stops everything. MAJ(A, B, C) 且 非V: MAJ, NOT,
  // AND (cost 9, delay 6). NOR(V, 非MAJ) also passes (cost 11, ★). One output, no XOR, no sum bit: the
  // adder tier's functions (S = A⊕B, C = A·B; S = A⊕B⊕CIN, COUT = MAJ) are not built here.
  SPICE._levelDefs.push(level({
    id: 'gate-8s2', tier: 'gate', num: 8.2, side: 2, parent: 'gate-8',
    title: '一票否决',
    goal: 'A、B、C 里至少有两个是 1 时 Y=1；但只要 V=1，Y 无论如何都是 0。',
    mode: 'gate',
    inputs: ['A', 'B', 'C', 'V'], outputs: ['Y'],
    palette: ['MAJ', 'NOT', 'AND', 'NOR'],
    layout: ioLayout(['A', 'B', 'C', 'V'], [120, 240, 360, 480], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C', 'V'], ['Y'], function (v) {
      return { Y: !v.V && v.A + v.B + v.C >= 2 ? 1 : 0 };
    }),
    solution: circuit([
      comp('X1', 'MAJ', 380, 240), comp('X2', 'NOT', 380, 470), comp('X3', 'AND', 680, 300)
    ], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'IN:V.P-X2.A',
      'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '只有表决器：放哨的按了 V 也照样行动',
        circuit: circuit([comp('X1', 'MAJ', 380, 240)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'X1.Y-OUT:Y.P']) },
      { why: 'V 直接进了与门：只有放哨的按下 V 时才行动，正好反了',
        circuit: circuit([comp('X1', 'MAJ', 380, 240), comp('X3', 'AND', 680, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'X1.Y-X3.A', 'IN:V.P-X3.B', 'X3.Y-OUT:Y.P'
        ]) },
      { why: '把 V 当成第四票塞进了表决：三票里两票赞成时，V 拦不住',
        circuit: circuit([comp('X1', 'MAJ', 380, 240), comp('X2', 'NOT', 380, 470), comp('X3', 'MAJ', 680, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'IN:V.P-X2.A',
          'X1.Y-X3.A', 'X2.Y-X3.B', 'IN:C.P-X3.C', 'X3.Y-OUT:Y.P'
        ]) }
    ],
    unlocks: null,
    hints: [
      '可以分成两步来做：先用三人表决器 MAJ 算出三个小组的表决结果，然后再让开关 V 来把关。',
      'V=0 时灯 Y 就等于表决结果；V=1 时灯 Y 一律保持为 0。这又要用到“且”：拿一块与门，把表决结果和 V 那一路信号合起来。',
      '3 个零件就能拿三颗星。与门必须两个输入都是 1 才会输出 1，可是在 V=1 的时候我们恰恰要把它拦住，那么第三块零件该用哪一种，又该放在哪儿？'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
