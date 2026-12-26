/* SPICE：静电纪元 — level gate-5: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-5']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  // Two ways through this level:
  //   pass (★):  "OR, minus the both-1 row" = AND(OR(A,B), NAND(A,B))  (cost 6, delay 4)
  //   ★★★:       the classic 4-NAND XOR (cost 4, delay 3). Its two middle NANDs are the first
  //              "detectors" of the tier (each outputs 0 for exactly one input row); gate-6, gate-7 and
  //              gate-8 reuse that idea, so hint 2 teaches it (two detectors on NOTs plus a NAND
  //              collector: 5 parts, ★). Hint 3 leaves the last step to the player: one shared
  //              NAND(A, B) does the work of both NOTs.
  SPICE._levelDefs.push(level({
    id: 'gate-5', tier: 'gate', num: 5,
    title: '异或门',
    goal: 'Y = A 异或 B：A 和 B 不一样时 Y=1。（高手挑战：只使用 4 个与非门。）',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND', 'NOT', 'AND', 'OR', 'NOR'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A ^ v.B }; }),
    // X1 feeds the upper input of X3 and B the lower one, so no wire crosses another.
    solution: circuit([
      comp('X1', 'NAND', 300, 300), comp('X2', 'NAND', 520, 200),
      comp('X3', 'NAND', 520, 400), comp('X4', 'NAND', 740, 300)
    ], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B',
      'X1.Y-X3.A', 'IN:B.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '用了或门：A、B 都是 1 时也报警',
        circuit: circuit([comp('X1', 'OR', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '只有一个与非门：A、B 都是 0 时也报警',
        circuit: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '四个与非门，可中间两个都接了 A：B 那一路丢了',
        circuit: circuit([
          comp('X1', 'NAND', 300, 300), comp('X2', 'NAND', 520, 200),
          comp('X3', 'NAND', 520, 400), comp('X4', 'NAND', 740, 300)
        ], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B',
          'X1.Y-X3.A', 'IN:A.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P'
        ]) },
      { why: '最后一个用了与门：一样时报警、不一样时反而安静，正好反了',
        circuit: circuit([
          comp('X1', 'NAND', 300, 300), comp('X2', 'NAND', 520, 200),
          comp('X3', 'NAND', 520, 400), comp('X4', 'AND', 740, 300)
        ], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B',
          'X1.Y-X3.A', 'IN:B.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P'
        ]) }
    ],
    unlocks: 'XOR',
    hints: [
      '对照真值表你会发现，Y 的结果和“或”几乎一模一样，只差了最后一行：A 和 B 都是 1 的时候，Y 必须是 0。',
      '用 3 个零件搭出 Y = (A 或 B) 且 与非(A, B) 就能过关。想拿三星？与非(A, 非B) 只在 A=1、B=0 时输出 0。给 A=0、B=1 也配一个，最后用与非门汇总。',
      '用两个探测器需要加两个非门，一共 5 个零件。只用 4 块与非门的关键在于：当 A=1 时，与非(A, B) 的结果和 非B 一样吗？那当 B=1 时，它又和谁一样？',
      '先别急着去给输入取反。试着把 A 和 B 都送进第一块与非门，给它的输出起个名字叫 N1。只有输入为 11 那一行，N1 才会是 0。',
      '接着再放两块与非门，让它们都接上 N1，另一只输入脚分别接 A 和 B。你可以试试 10 和 01 这两种情况，每次应该刚好只有一块输出 0。',
      '最后再放一个与非门收下刚才那两路输出，接到灯 Y。这样两路都是 1 的时候灯灭，只要有一路变成了 0，灯就会亮起来。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
