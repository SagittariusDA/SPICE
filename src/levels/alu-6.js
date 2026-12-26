/* SPICE：静电纪元 — level alu-6: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-6']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2. A 32-row table full of ideas on a small board. Par 5 / 25 / 12:
 * B' = XOR(B, F0) (the controlled inverter), FA(A, B', CIN); the logic half is MAJ(A, B, F0) (F0 = 0: 与,
 * 1: 或; the step hint 3 leaves); Y = MUX(logic, S, F1); COUT = AND(FA.COUT, F1). The plain logic half (AND + OR
 * + MUX, cost 28) earns one star. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, GATES_ALL } = SPICE._lv;

  const ins = ['F1', 'F0', 'A', 'B', 'CIN'], outs = ['Y', 'COUT'];
  const parts = [comp('X1', 'XOR', 300, 340), comp('X2', 'FA', 480, 400), comp('X3', 'MAJ', 300, 185), comp('X4', 'MUX', 680, 220), comp('X5', 'AND', 680, 440)];
  const wires = ['IN:B.P-X1.A', 'IN:F0.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:CIN.P-X2.CIN',
    'IN:A.P-X3.A', 'IN:B.P-X3.B', 'IN:F0.P-X3.C', 'X3.Y-X4.A', 'X2.S-X4.B', 'IN:F1.P-X4.S', 'X4.Y-OUT:Y.P',
    'X2.COUT-X5.A', 'IN:F1.P-X5.B', 'X5.Y-OUT:COUT.P'];
  const without = function (re) { return wires.filter(function (s) { return !re.test(s); }); };

  SPICE._levelDefs.push(level({
    id: 'alu-6', tier: 'alu', num: 6,
    title: '一位运算单元',
    goal: 'F1F0 选算法：00 A 且 B，01 A 或 B（COUT=0）；10 A+B+CIN，11 A+非B+CIN；Y 为本位，COUT 为进位。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    // the two select switches read as one number, named by the operation it picks
    groups: [{ name: 'F', bits: ['F1', 'F0'], labels: { 0: '与', 1: '或', 2: '加', 3: '加非B' } }],
    palette: GATES_ALL.concat(['HA', 'FA']),
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1)
    // lamps at x = 900: at 930 the name COUT (the ALU1 pin it becomes) reached the board's right edge
    layout: ioLayout(ins, [140, 200, 290, 370, 470], outs, [220, 440], 900),
    tests: truthTable(ins, outs, function (v) {
      if (!v.F1) return { Y: v.F0 ? (v.A | v.B) : (v.A & v.B), COUT: 0 };
      const s = v.A + (v.F0 ? 1 - v.B : v.B) + v.CIN;
      return { Y: s % 2, COUT: s >= 2 ? 1 : 0 };
    }),
    solution: circuit(parts, wires),
    wrong: [
      { why: 'COUT 直接接了 FA 的进位：与、或两种算法也冒出了进位',
        circuit: circuit(parts.slice(0, 4), without(/X5/).concat(['X2.COUT-OUT:COUT.P'])) },
      { why: 'B 没有经过异或：11 算成了加法',
        circuit: circuit(parts.slice(1), without(/X1\./).concat(['IN:B.P-X2.B'])) },
      { why: '选择器的两个输入接反了：F1=0 时出的是和',
        circuit: circuit(parts, wires.map(function (s) { return s === 'X3.Y-X4.A' ? 'X3.Y-X4.B' : s === 'X2.S-X4.B' ? 'X2.S-X4.A' : s; })) }
    ],
    unlocks: 'ALU1',
    hints: [
      '可以分成两半来做：F1=1 是算术运算，交给 FA 处理；F1=0 是逻辑运算，算出“与”和“或”。最后再用一个 MUX 按 F1 的值挑出 Y。',
      '减法需要把 B 取反，而且只在 F0=1 的时候才取反，异或门正好能充当这样的“取反开关”。逻辑那两档要求 COUT 必须是 0，F1 正好能管住它。',
      '逻辑那一半用与门、或门再加一个按 F0 选择的 MUX 也能过关，延迟达标，能拿两颗星。想拿三颗星可以看看：有个三输入零件，把第三个输入接 F0 就能一个顶三个。',
      '找一块多数表决门试试。把它的第三票固定成 0，A 和 B 必须都赞成才能输出 1；要是把第三票改成 1，结果会变成什么呢？',
      '让 F0 来投这第三票。算术那边也用 F0 控制 B 要不要翻转。两条路各自算完以后，最后再看 F1 来挑选输出。',
      '把 A、B 和 F0 接进多数门；再把 B 和 F0 的异或结果送进 FA，和 A、CIN 相加。用 F1 的 MUX 挑选逻辑或算术结果接到 Y，最后把 F1 和 FA 的进位取与接到 COUT。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
