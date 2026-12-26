/* SPICE — level cpu-1: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. One idea: an operation code is a pattern of bits, and a decoder
 * is the gates that turn it into control lines. Par 5 / 26: NOT for F1, NOR for MV. The first board with bus wires
 * (bus: true, CONTRACT §16). The step hint 3 leaves: MV = NOR(OP1, OP0). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, ioLayout, level, four, bus, locked, board } = SPICE._lv;

  const OPS = [['ADD', 1, (a, b) => a + b], ['SUB', 2, (a, b) => a - b], ['MOV', 4, (a, b) => b], ['AND', 5, (a, b) => a & b], ['OR', 6, (a, b) => a | b]];
  const fixed = [comp('XALU', 'ALU4', 600, 300), comp('XSEL', 'SEL4', 780, 340)];
  const base = ['IN:OP1.P-XALU.F0', 'IN:OP2.P-X1.A', 'X1.Y-XALU.F1'];
  SPICE._levelDefs.push(level({
    id: 'cpu-1', tier: 'cpu', num: 1, title: '给操作码起外号', mode: 'gate', bus: true,
    goal: '读取操作码 OP，输出 F1、F0 和 MV，让 Y 等于这条指令的结果。MV = 1 时做搬运，Y = B。只考察表里的五个操作码。',
    codes: [['0001', 'ADD', '加', 'Y = A + B'], ['0010', 'SUB', '减', 'Y = A − B'], ['0100', 'MOV', '搬', 'Y = B'], ['0101', 'AND', '与', '同一位都是 1 才得 1'], ['0110', 'OR', '或', '同一位有 1 就得 1']],
    inputs: four('OP').concat(four('A'), four('B')), outputs: four('Y'),
    groups: [Object.assign(bus('OP'), { split: true, labels: { 1: 'ADD', 2: 'SUB', 4: 'MOV', 5: 'AND', 6: 'OR' } }), bus('A'), bus('B'), bus('Y')],
    palette: ['NOT', 'NAND', 'AND', 'OR', 'NOR', 'XOR'],
    layout: ioLayout(['OP3', 'OP2', 'OP1', 'OP0', 'A', 'B'], [60, 120, 180, 240, 400, 480], ['Y'], [340]),
    locked: fixed, lockedWires: locked(['IN:A.P-XALU.A', 'IN:B.P-XALU.B', 'IN:B.P-XSEL.B', 'XALU.Y-XSEL.A', 'XSEL.Y-OUT:Y.P']), nodes: { 'XSEL.S': 'MV' },
    rows: OPS.flatMap(([say, op, f]) => [[9, 5], [12, 10], [3, 13]].map(([a, b]) => ({ in: { OP: op, A: a, B: b }, out: { Y: f(a, b) & 15 }, say }))),
    par: { cost: 5, delay: 26 }, unlocks: 'DEC',
    solution: board([comp('X1', 'NOT', 280, 120), comp('X2', 'NOR', 320, 220)], base.concat(['IN:OP1.P-X2.A', 'IN:OP0.P-X2.B', 'X2.Y-XSEL.S'])),
    wrong: [
      { why: 'F0 看错了一位（接了 OP0）：ADD 变成减', circuit: board([comp('X1', 'NOT', 280, 120), comp('X2', 'NOR', 320, 220)], ['IN:OP0.P-XALU.F0', 'IN:OP2.P-X1.A', 'X1.Y-XALU.F1', 'IN:OP1.P-X2.A', 'IN:OP0.P-X2.B', 'X2.Y-XSEL.S']) },
      { why: 'F1 少了 NOT：加减和与或对调了', circuit: board([comp('X2', 'NOR', 320, 220)], ['IN:OP1.P-XALU.F0', 'IN:OP2.P-XALU.F1', 'IN:OP1.P-X2.A', 'IN:OP0.P-X2.B', 'X2.Y-XSEL.S']) },
      { why: '看到 OP2 是 1 就当搬运：与和或也变成搬运', circuit: board([comp('X1', 'NOT', 280, 120)], base.concat(['IN:OP2.P-XSEL.S'])) },
      { why: 'MV 空着：MOV 搬不过来', circuit: board([comp('X1', 'NOT', 280, 120)], base) },
      { why: '后两位里有 0 就当搬运（NAND）：加减也变成搬运', circuit: board([comp('X1', 'NOT', 280, 120), comp('X2', 'NAND', 320, 220)], base.concat(['IN:OP1.P-X2.A', 'IN:OP0.P-X2.B', 'X2.Y-XSEL.S'])) },
    ],
    hints: [
      '把五个操作码竖着排在一起，一列一列地找规律。最前面那一位 OP3 在这五行里全都是 0，先不用管它。',
      '加和减两行的 OP2 是 0，与和或两行是 1；减和或两行的 OP1 都是 1。对照运算器的 F1F0：00 与、01 或、10 加、11 减。',
      '所以 F0 就是 OP1，F1 是 OP2 取反。现在只剩下 MV 了：五行里只有 MOV 要求它是 1，把它的后两位和另外四行比一比？',
      '把 OP2 经过一个 NOT 接到 F1，把 OP1 直接接到 F0。再把 OP1 和 OP0 接进一个 NOR，输出接到 MV。这样低两位都是 0 时就会搬运 B。',
    ],
    tutorial: [
      { text: '以前要靠你手动拨 F1F0 来换算法，现在机器只拿到一个四位操作码。先看表：0001 是 ADD，0010 是 SUB。', target: 'codes', until: 'next' },
      { text: '画面上的粗线是总线，一根就能顶四根，像 A、B、Y 这样的四位数都走总线。细线还是一根只管一位。', target: 'comp:XALU', until: 'next' },
      { text: '减法和或运算都要求 F0 = 1，而它们操作码里的 OP1 也刚好都是 1。所以直接把 OP1 接到 F0。', target: 'input:OP1', until: 'wire:IN:OP1.P-XALU.F0' },
      { text: '再看 F1，它和 OP2 正好相反。从零件栏放一个非门 NOT 到画布上。', target: 'palette:NOT', until: 'placed:NOT' },
      { text: '把 OP2 接进这个 NOT，再把 NOT 的输出接到 F1 上。', target: 'pin:XALU.F1', until: 'wire:X1.Y-XALU.F1' },
      { text: '现在还差控制线 MV，它控制选择器的 S：为 1 就直接搬运 B。哪些行应该为 1？接好后点「运行测试」。', target: 'pin:XSEL.S', until: 'ran' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
