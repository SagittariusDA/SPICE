/* SPICE：静电纪元 — level gate-7: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-7']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  // The first main level with three inputs (8 truth-table rows; side levels before it have three and four) and the
  // first "control" input. The two-step tutorial only shows the 8-row table (a row tap sets all three switches) and
  // what S is for; the puzzle is still the player's. Pass: AND/AND/OR with a NOT on S (★). ★★★: the gate-6 detector
  // pattern again, NAND(NAND(A,¬S), NAND(S,B)).
  SPICE._levelDefs.push(level({
    id: 'gate-7', tier: 'gate', num: 7,
    title: '选择器',
    goal: 'S=0 时 Y=A，S=1 时 Y=B。',
    mode: 'gate',
    inputs: ['A', 'B', 'S'], outputs: ['Y'],
    palette: ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR'],
    // S sits between A and B on the canvas so the select wires never cross.
    layout: ioLayout(['A', 'B', 'S'], [150, 450, 300], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'S'], ['Y'], function (v) { return { Y: v.S ? v.B : v.A }; }),
    // NOT S sits above S's row (between A and S), so the wire from S down to X3 does not run under it.
    solution: circuit([
      comp('X1', 'NOT', 260, 230), comp('X2', 'NAND', 480, 200),
      comp('X3', 'NAND', 480, 400), comp('X4', 'NAND', 720, 300)
    ], [
      'IN:S.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:S.P-X3.A',
      'IN:B.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '忘了取反：两路都在 S=1 时打开，S=0 时真实信号 A 送不出去',
        circuit: circuit([comp('X1', 'AND', 440, 200), comp('X2', 'AND', 440, 400), comp('X3', 'OR', 700, 300)], [
          'IN:A.P-X1.A', 'IN:S.P-X1.B', 'IN:S.P-X2.A', 'IN:B.P-X2.B',
          'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'
        ]) },
      { why: 'S 和 非S 接反了：S=0 时送出了诱饵',
        circuit: circuit([
          comp('X1', 'NOT', 260, 230), comp('X2', 'NAND', 480, 200),
          comp('X3', 'NAND', 480, 400), comp('X4', 'NAND', 720, 300)
        ], [
          'IN:S.P-X1.A', 'IN:A.P-X2.A', 'IN:S.P-X2.B', 'X1.Y-X3.A',
          'IN:B.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P'
        ]) },
      { why: '把 A 和 B 直接“或”在一起：根本没看开关 S',
        circuit: circuit([comp('X1', 'OR', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '只接了诱饵那一路：S=0 时真实信号丢了',
        circuit: circuit([comp('X1', 'AND', 480, 400)], ['IN:S.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: 'MUX',
    hints: [
      '把真值表的 8 行分成两半来看：在 S=0 的那四行里，Y 的值总是等于 A；而在 S=1 的那四行里，Y 的值总是等于 B。',
      '可以想成两路开关：“B 通过”是 B 且 S，“A 通过”也是一个“且”，把这两路“或”起来就能过关。想更省更快的话，就和「同或门」一样用与非门当探测器来汇总。',
      '三星解法刚好用 4 个零件：两个探测器、一个汇总，还多出一个。“A 通过”的探测器要在 S=0、A=1 时输出 0，可是与非门要两个输入都是 1 才出 0，多出的零件怎么用？',
      '先把 A 和 B 都拨成 1，然后来回切换开关 S，这时灯 Y 应该一直亮着。如果只有一边亮着，就先去检查没亮的那一路。',
      '只需把开关 S 取反一次。一路用原来的 S 和 B，另一路用取反后的 S 和 A，两路都送进与非门里处理。',
      '先用非门把 S 取反，和 A 一起送进第一个与非门；再把原来的 S 和 B 送进第二个与非门；最后用一个与非门把两路的输出合在一起接到 Y。'
    ],
    tutorial: [
      { text: '这一关有三个输入，所以真值表一共有 8 行。点表里的任意一行，三个开关就会自动拨成那一行对应的状态，方便你一行一行慢慢检查。', target: 'truth', until: 'next' },
      { text: 'S 是选择开关，在画布上排在 A 和 B 之间。它不负责传送数据，只决定 Y 该听 A 还是听 B 的。你拨一下 S 试试看。', target: 'input:S', until: 'toggled' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
