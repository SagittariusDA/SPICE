/* SPICE：静电纪元 — level alu-4: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-4']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2. A small table on purpose (16 rows), a breather between two 256-row levels.
 * The textbook array (4 AND + 2 HA, cost 18) earns one star; par 6 / 17 / 8 is proved minimal in this palette
 * (tools/design-v14/search.js mul): the first HA's carry is already P3 (only 3 × 3 = 1001 has P3 = 1, and only then
 * are all four partial products 1), so the second HA becomes one XOR. No NAND / NOT in the 零件栏: with them the
 * best known build is 14, the MUL2 chip's cost (the brief's story reason: 小伏's own little tool box). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['P3', 'P2', 'P1', 'P0'];
  // X1 = A1B1, X2 = A1B0, X3 = A0B1, X4 = A0B0; X5 adds the middle column; X6 the top one
  const parts = [comp('X1', 'AND', 280, 110), comp('X2', 'AND', 280, 200), comp('X3', 'AND', 280, 320), comp('X4', 'AND', 280, 470),
    comp('X5', 'HA', 500, 260), comp('X6', 'XOR', 700, 140)];
  const pp = ['IN:A1.P-X1.A', 'IN:B1.P-X1.B', 'IN:A1.P-X2.A', 'IN:B0.P-X2.B', 'IN:A0.P-X3.A', 'IN:B1.P-X3.B', 'IN:A0.P-X4.A', 'IN:B0.P-X4.B'];
  const rest = ['X4.Y-OUT:P0.P', 'X2.Y-X5.A', 'X3.Y-X5.B', 'X5.S-OUT:P1.P', 'X1.Y-X6.A', 'X5.C-X6.B', 'X6.Y-OUT:P2.P', 'X5.C-OUT:P3.P'];
  const except = function (drop, add) { return pp.concat(rest.filter(function (s) { return s !== drop; }), add); };

  SPICE._levelDefs.push(level({
    id: 'alu-4', tier: 'alu', num: 4,
    title: '两位乘法器',
    goal: '计算 P = A × B：A1A0 和 B1B0 都是两位数（0 到 3），积 P3P2P1P0 有四位，例如 3 × 3 = 9 写成 1001。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'P', bits: outs }],
    palette: ['AND', 'OR', 'XOR', 'HA', 'FA'],
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1)
    layout: ioLayout(ins, [100, 220, 340, 460], outs, [150, 220, 300, 470]),
    tests: truthTable(ins, outs, function (v) { return bitsOf(outs, num(v, ['A1', 'A0']) * num(v, ['B1', 'B0'])); }),
    solution: circuit(parts, pp.concat(rest)),
    wrong: [
      { why: '积的第二位只接了一个部分积：A1B0 和 A0B1 要相加', circuit: circuit(parts, except('X5.S-OUT:P1.P', ['X2.Y-OUT:P1.P'])) },
      { why: '进位没有加进 P2：P2 直接接了 A1B1', circuit: circuit(parts, except('X6.Y-OUT:P2.P', ['X1.Y-OUT:P2.P'])) },
      { why: 'P3 接了 A1B1：2 × 2 也亮了', circuit: circuit(parts, except('X5.C-OUT:P3.P', ['X1.Y-OUT:P3.P'])) }
    ],
    unlocks: 'MUL2',
    hints: [
      '像列竖式做乘法一样：先写下 A × B0 这一行，再把 A × B1 往左错开一位写下一行，然后两行相加。一位乘一位只有 1 × 1 = 1，这正好就是与门。',
      '用 4 个与门算出 A0B0、A1B0、A0B1、A1B1。最低位 P0 直接就是 A0B0；中间那一列是 A1B0 + A0B1，用一个 HA 相加，本位接 P1，进位送去高一列。',
      '在高一列再用一个 HA 把刚才的进位加上 A1B1 也能过关，延迟达标，能拿两颗星。想拿三颗星可以看看：P3 只在哪一行是 1？那一行里第一个 HA 的进位是几？',
      '把两个两位数写成竖式：最低位直接是 A0 和 B0 相与；挤在中间第二列的两项，则是 A1 配 B0、A0 配 B1。',
      '第二列的 HA 只有在四个开关全都是 1 时才会产生进位，而这恰好也是乘积最高位 P3 亮起来的唯一情况。',
      '先用四块与门算出四个部分积。把两个交叉项送进 HA，本位接 P1，进位直接接 P3。最后把进位和最高项 A1B1 取异或后接到 P2。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
