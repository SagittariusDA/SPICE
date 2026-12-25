/* SPICE：静电纪元 — side level gate-6s1 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // Meet XNOR (unlocked by gate-6) as what it is for: an equality check whose answer opens a gate.
  // XNOR(A, B) says whether the codes match; an AND lets the message M through only then
  // (cost 7, delay 6). The XOR is the distractor (the opposite answer). This is the "且" that gate-7's
  // hint 2 prints (“B 通过” = B 且 S), never gate-7's step (inverting S for the A path).
  SPICE._levelDefs.push(level({
    id: 'gate-6s1', tier: 'gate', num: 6.1, side: 1, parent: 'gate-6',
    title: '信使进门',
    goal: 'A 和 B 一样时 Y = M；不一样时 Y=0。',
    mode: 'gate',
    inputs: ['A', 'B', 'M'], outputs: ['Y'],
    palette: ['XNOR', 'AND', 'XOR'],
    layout: ioLayout(['A', 'B', 'M'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'M'], ['Y'], function (v) { return { Y: v.A === v.B ? v.M : 0 }; }),
    solution: circuit([comp('X1', 'XNOR', 360, 225), comp('X2', 'AND', 660, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:M.P-X2.B', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: '只比了暗号，没管消息：暗号对上时 Y 一直是 1',
        circuit: circuit([comp('X1', 'XNOR', 360, 225)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '用了异或门：暗号对不上时反而放行',
        circuit: circuit([comp('X1', 'XOR', 360, 225), comp('X2', 'AND', 660, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:M.P-X2.B', 'X2.Y-OUT:Y.P']) },
      { why: '消息直接接到 Y：暗号对不上也送进去了',
        circuit: circuit([], ['IN:M.P-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '分两件事看：先问 A 和 B 一样不一样，得到一个信号；再看这个信号怎么和 M 一起决定 Y 的值。',
      '同或门 XNOR 正好回答第一件事：A、B 一样时输出 1，不一样时输出 0。再用一个门，把它和 M 合成 Y。',
      '2 个零件就能拿三颗星。按 XNOR 的输出把真值表分成两半：输出 0 的那几行，Y 全是 0；输出 1 的那几行，Y 跟着谁走？哪个门正好这样？',
      'A、B 进 XNOR，输出和 M 一起进 AND，最后接 Y。两边暗号相同，M 才能通过。'
    ],
    tutorial: [
      { text: '新零件同或门 XNOR：两个输入一样时输出 1，不一样时输出 0。', target: 'palette:XNOR', until: 'placed:XNOR' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
