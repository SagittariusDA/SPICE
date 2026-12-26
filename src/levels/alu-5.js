/* SPICE：静电纪元 — level alu-5: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-5']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2. Combines alu-4 (partial products) with add-3's lesson (a column of two numbers
 * takes an HA, not an FA). Par 12 / 44 / 20: 8 AND, then per column HA, FA, FA, HA (the step hint 3 leaves: which
 * columns need only an HA). The obvious build, both rows into one ADD4 with two inputs left open, passes with one
 * star (cost 52). Unlocks nothing (like add-3): a 4 × 2 multiplier has no later use. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, GATES_ALL, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'];
  const ins = A.concat(['B1', 'B0']), outs = ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'];
  // partial products: X1…X4 = A_i B0 (i = 0…3), X5…X8 = A_i B1; adders X9 HA, X10 FA, X11 FA, X12 HA
  const ands = [0, 1, 2, 3].map(function (i) { return comp('X' + (i + 1), 'AND', 270, [530, 450, 370, 290][i]); })
    .concat([0, 1, 2, 3].map(function (i) { return comp('X' + (i + 5), 'AND', 430, [450, 370, 290, 210][i]); }));
  const parts = ands.concat([comp('X9', 'HA', 600, 470), comp('X10', 'FA', 600, 330), comp('X11', 'FA', 600, 185), comp('X12', 'HA', 760, 170)]);
  const pp = [];
  for (let i = 0; i < 4; i++) {
    pp.push('IN:A' + i + '.P-X' + (i + 1) + '.A', 'IN:B0.P-X' + (i + 1) + '.B', 'IN:A' + i + '.P-X' + (i + 5) + '.A', 'IN:B1.P-X' + (i + 5) + '.B');
  }
  const add = ['X1.Y-OUT:P0.P', 'X2.Y-X9.A', 'X5.Y-X9.B', 'X9.S-OUT:P1.P', 'X3.Y-X10.A', 'X6.Y-X10.B', 'X9.C-X10.CIN', 'X10.S-OUT:P2.P',
    'X4.Y-X11.A', 'X7.Y-X11.B', 'X10.COUT-X11.CIN', 'X11.S-OUT:P3.P', 'X8.Y-X12.A', 'X11.COUT-X12.B', 'X12.S-OUT:P4.P', 'X12.C-OUT:P5.P'];

  SPICE._levelDefs.push(level({
    id: 'alu-5', tier: 'alu', num: 5,
    title: '移位相加',
    goal: '计算 P = A × B：A 是四位数（0 到 15），B 是两位数（0 到 3），积 P 有六位，例如 15 × 3 = 45 写成 101101。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: A }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'P', bits: outs }],
    palette: GATES_ALL.concat(['HA', 'FA', 'ADD4', 'MUL2']),
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1)
    layout: ioLayout(ins, [140, 190, 240, 290, 400, 460], outs, [150, 210, 270, 340, 470, 540]),
    tests: truthTable(ins, outs, function (v) { return bitsOf(outs, num(v, A) * num(v, ['B1', 'B0'])); }),
    // 64 rows: the table shows these 16 (A, B)
    showRows: [[0, 0], [1, 1], [3, 1], [5, 2], [7, 3], [15, 1], [15, 2], [15, 3], [9, 3], [6, 2], [11, 3], [12, 1], [13, 2], [10, 3], [8, 3], [4, 0]]
      .map(function (r) { return r[0] * 4 + r[1]; }),
    solution: circuit(parts, pp.concat(add)),
    wrong: [
      { why: '第二行部分积没有错位：A1B0 和 A1B1 加在了一起',
        circuit: circuit(parts, pp.concat(add.map(function (s) { return s.replace('X5.Y-X9.B', 'X6.Y-X9.B').replace('X6.Y-X10.B', 'X5.Y-X10.B'); }))) },
      { why: '最高位只接了 A3B1，忘了下面传上来的进位',
        circuit: circuit(parts.slice(0, 11), pp.concat(add.filter(function (s) { return !/X12/.test(s); }), ['X8.Y-OUT:P4.P', 'X11.COUT-OUT:P5.P'])) },
      { why: '只算了 A × B0：B1 那一行没加',
        circuit: circuit(parts.slice(0, 4), pp.filter(function (s) { return /X[1-4]\./.test(s); }).concat(['X1.Y-OUT:P0.P', 'X2.Y-OUT:P1.P', 'X3.Y-OUT:P2.P', 'X4.Y-OUT:P3.P'])) }
    ],
    unlocks: null,
    hints: [
      '依然可以像列竖式那样算：A × B0 写一行，A × B1 往左错开一位写下一行，然后两行对齐相加。每个部分积用一个与门，一共需要 8 个与门。',
      '最低位 P0 只有 A0B0 一个数。剩下每一列，都要把这一列的部分积和低一列送来的进位加起来，产生的进位再往高一列送。',
      '把两行部分积塞进一个 ADD4 也能过关，延迟达标，能拿两颗星。试着数一数每一列到底要加几个数：两个数用什么，三个数又该用什么？',
      '先分别算出 A 的四位和 B0 的积，再算出 A 的四位和 B1 的积。第二行从 P1 这一列开始对齐，所以 P0 那一列不需要做加法。',
      '按从 P1 到 P4 的顺序数清每一列需要相加的个数，注意别漏掉前一列送来的进位。它们依次是 2、3、3、2 个。',
      '先用八个与门算出两行部分积。沿着 P1 到 P4 的顺序依次放置 HA、FA、FA、HA，一列一列传递进位，最后多出来的进位就是 P5。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
