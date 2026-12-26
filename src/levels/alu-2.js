/* SPICE：静电纪元 — level alu-2: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2. One idea: two's complement, A − B = A + 非B + 1. The +1 is the step hint 3
 * leaves: it comes from the power rail VDD (gate mode with rails: VDD = 常量 1, GND = 常量 0) into ADD4's CIN. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, GATES_ALL, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], B = ['B3', 'B2', 'B1', 'B0'], D = ['D3', 'D2', 'D1', 'D0'];
  const ins = A.concat(B), outs = ['C'].concat(D);
  const parts = [comp('X1', 'ADD4', 640, 300), comp('X2', 'NOT', 380, 250), comp('X3', 'NOT', 380, 330), comp('X4', 'NOT', 380, 410), comp('X5', 'NOT', 380, 490)];
  // invertB: B through the four NOTs (else straight in); plusOne: VDD into CIN; cFromCout: COUT to the lamp C
  function wires(invertB, plusOne, cFromCout) {
    const s = [];
    for (let i = 0; i < 4; i++) {
      const b = 3 - i;
      s.push('IN:A' + b + '.P-X1.A' + b);
      if (invertB) s.push('IN:B' + b + '.P-X' + (i + 2) + '.A', 'X' + (i + 2) + '.Y-X1.B' + b);
      else s.push('IN:B' + b + '.P-X1.B' + b);
      s.push('X1.S' + b + '-OUT:D' + b + '.P');
    }
    if (plusOne) s.push('VDD.P-X1.CIN');
    if (cFromCout) s.push('X1.COUT-OUT:C.P');
    return s;
  }

  SPICE._levelDefs.push(level({
    id: 'alu-2', tier: 'alu', num: 2,
    title: '减法器',
    goal: '计算 D = A − B。够减时 C 亮；不够减时 C 灭，D 显示借了 16 之后的差，例如 3 − 5 得到 14。',
    mode: 'gate',
    rails: true,
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: A }, { name: 'B', bits: B }, { name: 'D', bits: D }],
    palette: GATES_ALL.concat(['HA', 'FA', 'ADD4']),
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1)
    layout: Object.assign(ioLayout(ins, [100, 140, 180, 220, 320, 360, 400, 440], outs, [180, 240, 300, 360, 420]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(ins, outs, function (v) {
      const a = num(v, A), b = num(v, B);
      return Object.assign({ C: a >= b ? 1 : 0 }, bitsOf(D, (a - b + 16) % 16));
    }),
    // 256 rows: these 16 (A, B) are shown: equal numbers, borrows, 0 − 15, 15 − 1
    showRows: [[5, 3], [9, 9], [15, 1], [8, 1], [12, 4], [7, 0], [10, 6], [15, 15], [3, 5], [0, 1], [1, 2], [0, 15], [6, 7], [4, 12], [2, 9], [0, 0]]
      .map(function (r) { return r[0] * 16 + r[1]; }),
    solution: circuit(parts, wires(true, true, true)),
    wrong: [
      { why: '忘了 +1：每一行都少了 1', circuit: circuit(parts, wires(true, false, true)) },
      { why: 'B 没有取反：算成了加法', circuit: circuit(parts.slice(0, 1), wires(false, true, true)) },
      { why: 'C 接成了取反后的 COUT：够减时反而灭',
        circuit: circuit(parts.concat([comp('X6', 'NOT', 780, 180)]), wires(true, true, false).concat(['X1.COUT-X6.A', 'X6.Y-OUT:C.P'])) }
    ],
    unlocks: 'SUB4',
    hints: [
      '减去 B，其实就相当于加上 B 的“相反数”。在四位数里只看低四位的话，−1 写成 1111，因为 1111 + 1 = 10000，低四位正好是 0。',
      '把 B 的四位各自取反（用 4 个 NOT），再和 A 一起送进 ADD4，输出 S 接 D，COUT 接 C。接好后拨成 5 − 3 试试看，D 算出来是几？',
      '是不是刚好差了 1？把每一位取反得到的其实是 −B − 1，还得再补上一个 1。这个 1 该从哪里来，又从 ADD4 的哪个引脚进去呢？5 个零件就能拿三颗星。',
      '把 A 的四位照常接到 ADD4，B 的每一位先经过一个 NOT 再接进去。再把 ADD4 的 CIN 接到 VDD，补上差的那 1。四个 S 按位接 D，COUT 接 C。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
