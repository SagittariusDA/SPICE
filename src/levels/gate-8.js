/* SPICE：静电纪元 — level gate-8: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-8']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  // Tier boss. Pass: the three pairs AND-ed and OR-ed together (★, cost 12), or the MUX trick
  // MUX(A, C, A⊕B) (★, cost 8). ★★★: the gate-6 detector pattern with three detectors; the step up
  // is that the collector needs three inputs, so hint 2 stops there and leaves AND + NAND to the player.
  // Two wire crossings at the inputs are unavoidable with all three pair detectors in one column
  // (A, B and C each feed two of them); everything else is crossing-free.
  SPICE._levelDefs.push(level({
    id: 'gate-8', tier: 'gate', num: 8,
    title: '三人表决',
    goal: 'Y = 多数(A, B, C)：至少两个为 1 时 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['Y'],
    palette: ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX'],
    layout: ioLayout(['A', 'B', 'C'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C'], ['Y'], function (v) { return { Y: v.A + v.B + v.C >= 2 ? 1 : 0 }; }),
    solution: circuit([
      comp('X1', 'NAND', 300, 150), comp('X2', 'NAND', 300, 300), comp('X3', 'NAND', 300, 450),
      comp('X4', 'AND', 520, 220), comp('X5', 'NAND', 740, 300)
    ], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B', 'IN:B.P-X3.A', 'IN:C.P-X3.B',
      'X1.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '只看了 A 和 B 两组的意见',
        circuit: circuit([comp('X1', 'AND', 480, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '用了或门：一票赞成就出发了',
        circuit: circuit([comp('X1', 'OR', 480, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '漏掉了 A、C 这一对：A 和 C 同意时没有出发',
        circuit: circuit([comp('X1', 'NAND', 300, 150), comp('X3', 'NAND', 300, 450), comp('X5', 'NAND', 740, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:B.P-X3.A', 'IN:C.P-X3.B', 'X1.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P']) },
      { why: '三个探测器最后用与门汇总：要三对都没同意才出发，结果正好反了',
        circuit: circuit([
          comp('X1', 'NAND', 300, 150), comp('X2', 'NAND', 300, 300), comp('X3', 'NAND', 300, 450),
          comp('X4', 'AND', 520, 220), comp('X5', 'AND', 740, 300)
        ], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B', 'IN:B.P-X3.A', 'IN:C.P-X3.B',
          'X1.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P'
        ]) }
    ],
    unlocks: 'MAJ',
    hints: [
      '“至少两票赞成”就是：至少有一对都投了赞成。三组只能凑成三对：A 和 B、A 和 C、B 和 C。',
      '每一对用一个与非门当探测器：那一对都赞成时，它输出 0。三个探测器里有一个输出 0，Y 就是 1——这要一个三输入的与非门，可零件栏里的与非门只有两个输入。',
      '三输入的与非门可以用两块零件拼：最后一块是两输入的与非门，只在两个输入都是 1 时输出 0。要它只在三个探测器都输出 1 时输出 0，它的两个输入各接什么？算上探测器，一共 5 个零件就够。',
      '先看只收到一票的情况。三个探测器全是 1，最后那块与非门的两只脚也都得是 1。',
      '让其中一个探测器直接进最后那块与非门。剩下两个探测器得同时为 1，才给它另一只脚送 1。',
      '先分别取 AB、AC、BC 的与非。前两路用与门合并，再和第三路取与非，接到 Y。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
