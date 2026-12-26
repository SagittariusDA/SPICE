/* SPICE：静电纪元 — level alu-3: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2. Reuse of alu-2 (SUB4) plus one new idea, a zero detector (the Z flag of
 * alu-7): LT = 非C, EQ = 非(D3 或 D2 或 D1 或 D0), GT = C 且 “差不是 0” (the step hint 3 leaves). The 零件栏 is
 * narrow on purpose, like gate-4's: with XOR and MUX a ripple comparator of gates costs 44 and the SUB4 idea would
 * earn one star (the brief's story reason: the 接地会 lamp box takes only these chips). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], B = ['B3', 'B2', 'B1', 'B0'];
  const ins = A.concat(B), outs = ['GT', 'EQ', 'LT'];
  // the lamps in table order (GT, EQ, LT, top to bottom); the OR tree in the middle, its NOT beside EQ
  const parts = [comp('X1', 'SUB4', 300, 300), comp('X2', 'NOT', 700, 460), comp('X3', 'OR', 490, 250), comp('X4', 'OR', 490, 370),
    comp('X5', 'OR', 640, 310), comp('X6', 'NOT', 790, 300), comp('X7', 'AND', 700, 160)];
  const base = ins.map(function (n) { return 'IN:' + n + '.P-X1.' + n; });
  const flags = ['X1.C-X2.A', 'X2.Y-OUT:LT.P', 'X1.D3-X3.A', 'X1.D2-X3.B', 'X1.D1-X4.A', 'X1.D0-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B',
    'X5.Y-X6.A', 'X6.Y-OUT:EQ.P', 'X1.C-X7.A', 'X5.Y-X7.B', 'X7.Y-OUT:GT.P'];
  const except = function (drop, add) { return base.concat(flags.filter(function (s) { return s !== drop; }), add); };

  SPICE._levelDefs.push(level({
    id: 'alu-3', tier: 'alu', num: 3,
    title: '比较器',
    goal: '比较四位数 A 和 B：A 比 B 大时 GT 亮，相等时 EQ 亮，A 比 B 小时 LT 亮。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: A }, { name: 'B', bits: B }],
    // no NAND, XOR, XNOR, MUX, MAJ, HA, FA, ADD4 (see the head of this file)
    palette: ['SUB4', 'NOT', 'AND', 'OR', 'NOR'],
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1)
    layout: ioLayout(ins, [80, 120, 160, 200, 300, 340, 380, 420], outs, [160, 300, 460]),
    tests: truthTable(ins, outs, function (v) {
      const a = num(v, A), b = num(v, B);
      return { GT: a > b ? 1 : 0, EQ: a === b ? 1 : 0, LT: a < b ? 1 : 0 };
    }),
    // 256 rows: these 16 (A, B) are shown: equal pairs, neighbours, 0 and 15
    showRows: [[5, 3], [3, 5], [7, 7], [0, 0], [15, 15], [8, 7], [7, 8], [15, 0], [0, 15], [9, 12], [12, 9], [1, 0], [0, 1], [10, 10], [6, 14], [14, 6]]
      .map(function (r) { return r[0] * 16 + r[1]; }),
    solution: circuit(parts, base.concat(flags)),
    wrong: [
      { why: 'GT 直接接了 C：相等时 GT 也亮', circuit: circuit(parts, except('X7.Y-OUT:GT.P', ['X1.C-OUT:GT.P'])) },
      { why: 'EQ 只看了最低位 D0',
        circuit: circuit(parts.concat([comp('X8', 'NOT', 790, 410)]), except('X6.Y-OUT:EQ.P', ['X1.D0-X8.A', 'X8.Y-OUT:EQ.P'])) },
      { why: 'LT 接了没取反的 C：够减时反而亮', circuit: circuit(parts, except('X2.Y-OUT:LT.P', ['X1.C-OUT:LT.P'])) }
    ],
    unlocks: 'CMP4',
    hints: [
      '想比较两个数的大小，可以先做一次减法：看 A − B 够不够减、差是不是 0，就能分出三种情况。SUB4 的 C 已经告诉我们够不够减了。',
      '不够减就说明 A 比 B 小，所以 LT 就是 C 取反。差的四位里只要有一个是 1，差就不是 0：可以用或门把 D3、D2、D1、D0 合起来得到这个信号。',
      '把“差不是 0”取反就是 EQ。而 GT 必须同时满足两个条件：是哪两个条件，又该用什么门把它们合起来？只用 7 个零件就能拿三颗星。',
      '试着拨成 5 减 5 和 6 减 5。这两次都够减，所以 C 灯都是亮的。想把这两种情况区分开，还得看差的那四位里有没有 1。',
      '把四个差位两两取或，再合并到同一个或门里，就得到了“有差”这个信号。这一根线既能用来判断相等，也能用来排除相等的情况。',
      '把 SUB4 的 C 取反接到 LT。把“有差”信号取反接到 EQ，再把“有差”和 C 一起送进一个与门，输出接到 GT。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
