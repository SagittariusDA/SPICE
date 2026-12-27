/* SPICE — cpu-1s1 · 口袋里的数 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  const ops = [
    ['1001', 'ADD', '加', 'Y = A + B', (a, b) => a + b],
    ['1010', 'SUB', '减', 'Y = A − B', (a, b) => a - b],
    ['1101', 'AND', '与', 'Y = A 与 B', (a, b) => a & b],
    ['1110', 'OR', '或', 'Y = A 或 B', (a, b) => a | b]
  ];
  const parts = [comp('X1', 'NOT', 340, 170)];
  const wires = ['IN:OP2.P-X1.A', 'X1.Y-XALU.F1', 'IN:OP1.P-XALU.F0'];
  SPICE._levelDefs.push(level({
    id: 'cpu-1s1', tier: 'cpu', num: 1.1, parent: 'cpu-1', side: 1,
    title: '口袋里的数',
    goal: '译出四条带常数的指令，其中 A 是原数，B 是票面常数。按表让 ALU4 算出 Y，只保留低四位。',
    mode: 'gate', bus: true,
    inputs: ['OP3', 'OP2', 'OP1', 'OP0', ...four('A'), ...four('B')], outputs: [...four('Y')],
    groups: [bus('OP', four('OP'), { split: true, labels: Object.fromEntries(ops.map(([code, name]) => [parseInt(code, 2), name])) }), bus('A'), bus('B'), bus('Y')],
    palette: ['NOT', 'NOR'],
    layout: ioLayout(['OP3', 'OP2', 'OP1', 'OP0', 'A', 'B'], [70, 130, 190, 250, 410, 500], ['Y'], [300]),
    locked: [comp('XALU', 'ALU4', 650, 300)], lockedWires: locked(['IN:A.P-XALU.A', 'IN:B.P-XALU.B', 'XALU.Y-OUT:Y.P']),
    codes: ops.map(row => row.slice(0, 4)),
    rows: ops.flatMap(([code, name, , , f]) => [[9, 5], [12, 10], [3, 13], [0, 15]].map(([A, B]) => ({ in: { OP: parseInt(code, 2), A, B }, out: { Y: f(A, B) & 15 }, say: name }))),
    par: { cost: 1, delay: 23 },
    solution: board(parts, wires),
    wrong: [
      { why: '把加减和与或换了位置', circuit: board([], ['IN:OP2.P-XALU.F1', 'IN:OP1.P-XALU.F0']) },
      { why: '同组内颠倒了', circuit: board(parts, ['IN:OP2.P-X1.A', 'X1.Y-XALU.F1', 'IN:OP0.P-XALU.F0']) }
    ],
    hints: [
      '这四条指令的操作码第一位全都是 1。想要把这四种运算彼此区分开来，还得去看别的位。',
      '试着把加法和减法分成一组，把与运算和或运算分成另一组。看看哪一列在这两组里各自都不变？',
      '再分别给减法和或运算各画一个圈。对照 ALU4 的控制位 F1F0，留意一下哪一列需要反过来接。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
