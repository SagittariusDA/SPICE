/* SPICE：静电纪元 — side level gate-5s2 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // XOR as a comparator, twice, and the difference between XOR and OR when two results are merged (v1.3 rework:
  // the v1.2 level, four-bit parity with a chain → tree star, repeated gate-2s2's lesson). Each pair of
  // switches (A, B) and (C, D) goes into an XOR, which is 1 when the pair differs; Y is 1 when either pair
  // differs, also when both do. Merging the two XORs with a third XOR fails exactly there (both 1 → 0, the
  // one row where XOR and OR part, gate-5's hint 1); the OR is right. Par: cost 11, delay 5 (exhaustive
  // search: nothing cheaper). No later main level's function (add-3's columns compared under every renaming).
  SPICE._levelDefs.push(level({
    id: 'gate-5s2', tier: 'gate', num: 5.2, side: 2, parent: 'gate-5',
    title: '回打核对',
    goal: 'A、B 一对，C、D 一对：只要有一对不一样，Y=1；两对都一样时 Y=0。',
    mode: 'gate',
    inputs: ['A', 'B', 'C', 'D'], outputs: ['Y'],
    palette: ['XOR', 'OR'],
    layout: ioLayout(['A', 'B', 'C', 'D'], [120, 240, 360, 480], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C', 'D'], ['Y'], function (v) { return { Y: v.A !== v.B || v.C !== v.D ? 1 : 0 }; }),
    solution: circuit([
      comp('X1', 'XOR', 330, 180), comp('X2', 'XOR', 330, 420), comp('X3', 'OR', 640, 300)
    ], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B',
      'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '两块异或门最后又用异或门合起来：两对都对不上时，灯反而灭了',
        circuit: circuit([comp('X1', 'XOR', 330, 180), comp('X2', 'XOR', 330, 420), comp('X3', 'XOR', 640, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
        ]) },
      { why: '全用或门：只要有一个 1 就亮，两头都是 1、对得上时也亮',
        circuit: circuit([comp('X1', 'OR', 330, 180), comp('X2', 'OR', 330, 420), comp('X3', 'OR', 640, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
        ]) },
      { why: '只比了 A、B 这一对：C、D 对不上时灯不亮',
        circuit: circuit([comp('X1', 'XOR', 330, 180)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '异或门比的正是一对：两个输入不一样时输出 1，一样时输出 0。A、B 一对，C、D 一对，各配一块异或门。',
      '两块异或门各说一句“这一对对不上”。Y 要把两句话合成一路：两块异或门的输出，还得再经过一块门才能接到 Y。',
      '3 个零件就能拿三颗星。合成一路，顺手再拿一块异或门？先看两对都对不上的那几行：Y 该是几，那块门又会给出几？',
      '两个 XOR 各核对一对，第一块接 A、B，第二块接 C、D。把两路输出接进 OR，再接 Y。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
