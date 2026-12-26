/* SPICE：静电纪元 — level alu-7 (the tier's last level): puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-7']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2. Combines alu-1 (the chain), alu-2 (+1 at CIN for 减), alu-3 (the zero flag) and
 * alu-6. Par 7 / 110 / 49: four ALU1 chained, the first CIN = switch F0 (0 for 加, 1 for 减, harmless for 与 / 或:
 * the step hint 3 leaves), Z = NOR(OR(Y3, Y2), OR(Y1, Y0)). The 零件栏 has no adders or MUX: the bit-slice build is
 * the point (with ADD4 + XOR + MAJ + MUX a 104-cost build exists, the ALU4 chip's cost). 1024 rows. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], B = ['B3', 'B2', 'B1', 'B0'], Y = ['Y3', 'Y2', 'Y1', 'Y0'];
  const ins = ['F1', 'F0'].concat(A, B), outs = ['C'].concat(Y, ['Z']);
  const parts = [comp('X1', 'ALU1', 300, 420), comp('X2', 'ALU1', 300, 195), comp('X3', 'ALU1', 520, 420), comp('X4', 'ALU1', 520, 195),
    comp('X5', 'OR', 730, 330), comp('X6', 'OR', 730, 440), comp('X7', 'NOR', 730, 530)];
  // slice X(i+1) computes bit i; cin0: the wire end into X1.CIN (or none)
  function wires(cin0) {
    const w = [];
    for (let i = 0; i < 4; i++) {
      const x = 'X' + (i + 1);
      w.push('IN:F1.P-' + x + '.F1', 'IN:F0.P-' + x + '.F0', 'IN:A' + i + '.P-' + x + '.A', 'IN:B' + i + '.P-' + x + '.B', x + '.Y-OUT:Y' + i + '.P');
      if (i < 3) w.push(x + '.COUT-X' + (i + 2) + '.CIN');
    }
    if (cin0) w.push(cin0 + '-X1.CIN');
    return w.concat(['X4.COUT-OUT:C.P', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X2.Y-X6.A', 'X1.Y-X6.B', 'X5.Y-X7.A', 'X6.Y-X7.B', 'X7.Y-OUT:Z.P']);
  }
  const ok = wires('IN:F0.P');

  SPICE._levelDefs.push(level({
    id: 'alu-7', tier: 'alu', num: 7,
    title: '四位运算器',
    goal: 'F1F0 选择算法：00 与，01 或，10 加，11 减（A − B）。C 是进位，减法时 C=1 表示够减；结果是 0 时，Z 灯会亮。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'F', bits: ['F1', 'F0'], labels: { 0: '与', 1: '或', 2: '加', 3: '减' } },
      { name: 'A', bits: A }, { name: 'B', bits: B }, { name: 'Y', bits: Y }],
    palette: ['ALU1', 'NOT', 'NAND', 'AND', 'OR', 'NOR'],
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1). The banks F, A, B keep
    // 80 units between them (docs/DESIGN-v14-alu.md §3 decision 2): the label of a bank goes in that gap, above
    // its top switch, clear of the name of the switch above (with 40 the label 「A n」 sat on F0)
    layout: ioLayout(ins, [120, 160, 240, 280, 320, 360, 440, 480, 520, 560], outs, [120, 190, 260, 340, 420, 520]),
    tests: truthTable(ins, outs, function (v) {
      const op = v.F1 * 2 + v.F0, a = num(v, A), b = num(v, B);
      let y, c = 0;
      if (op === 0) y = a & b;
      else if (op === 1) y = a | b;
      else if (op === 2) { y = (a + b) % 16; c = a + b > 15 ? 1 : 0; }
      else { y = (a - b + 16) % 16; c = a >= b ? 1 : 0; }
      return Object.assign({ C: c }, bitsOf(Y, y), { Z: y === 0 ? 1 : 0 });
    }),
    // 1024 rows: these 16 (F1, F0, A, B) are shown: one pair under all four operations, borrows, zero results
    showRows: [[0, 0, 12, 10], [0, 1, 12, 10], [1, 0, 12, 10], [1, 1, 12, 10], [1, 0, 9, 7], [1, 1, 9, 7], [1, 1, 7, 9], [1, 1, 6, 6],
      [1, 0, 15, 1], [0, 0, 5, 10], [0, 1, 5, 10], [1, 1, 0, 1], [1, 0, 0, 0], [0, 1, 0, 0], [1, 1, 15, 15], [0, 0, 15, 15]]
      .map(function (r) { return ((r[0] * 2 + r[1]) * 16 + r[2]) * 16 + r[3]; }),
    solution: circuit(parts, ok),
    wrong: [
      { why: '最低位的 CIN 空着：减法少加了 1', circuit: circuit(parts, wires(null)) },
      { why: '最低位的 CIN 接了 F1：加法多加了 1', circuit: circuit(parts, wires('IN:F1.P')) },
      { why: 'Z 少看了一位：只要 Y3、Y2、Y1 是 0 就亮', circuit: circuit(parts, ok.filter(function (s) { return s !== 'X1.Y-X6.B'; })) },
      { why: '进位链断了：每一片都从 F0 拿 CIN',
        circuit: circuit(parts, ok.filter(function (s) { return !/COUT-X[234]/.test(s); }).concat(['IN:F0.P-X2.CIN', 'IN:F0.P-X3.CIN', 'IN:F0.P-X4.CIN'])) }
    ],
    unlocks: 'ALU4',
    hints: [
      '把四片 ALU1 并排摆好，一片负责一位，做法和四位加法器里的四个 FA 一样：每一片都接同一组 F1、F0，进位一片片往高位传。',
      '做加法时最低位的 CIN 必须是 0，做减法时必须是 1，因为 A − B = A + 非B + 1。灯 Z 要在四位 Y 全是 0 时亮，可以先用或门合起来再取反。',
      '如果最低位的 CIN 空着没接，做减法的每一行就都会少 1。它必须在减法时为 1、加法时为 0：对照一下四种算法的 F1F0，开关里其实有现成的。',
      '四片都要接同一对 F1 和 F0。先试着拨成 7 加 1，算出来应该只有 Y3 亮。要是没亮，就顺着进位线往回找断点。',
      '把最低位的 CIN 接到 F0 上。再把四盏 Y 灯两两分成两组，只要任何一组里有灯亮着，灯 Z 就必须灭掉。',
      '从低位到高位串联四片 ALU1，最高位的进位接到灯 C。再把 Y3、Y2 取或，Y1、Y0 取或，最后把这两路输出送进一个或非门去点亮灯 Z。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
