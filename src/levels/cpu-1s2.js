/* SPICE — cpu-1s2 · 原封退回 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  const ops = [
    ['0000', 'NOP', '空拍', 'Y = A', a => a],
    ['0100', 'MOV', '搬', 'Y = B', (a, b) => b],
    ['0101', 'AND', '与', 'Y = A 与 B', (a, b) => a & b],
    ['0110', 'OR', '或', 'Y = A 或 B', (a, b) => a | b]
  ];
  const parts = [comp('X1', 'NOR', 265, 205)];
  const wires = ['IN:OP1.P-XALU.F0', 'IN:OP0.P-X1.A', 'IN:OP1.P-X1.B', 'X1.Y-XSEL.S', 'IN:OP2.P-XRET.S'];
  SPICE._levelDefs.push(level({
    id: 'cpu-1s2', tier: 'cpu', num: 1.2, parent: 'cpu-1', side: 2,
    title: '原封退回',
    goal: '只看表上的四种情况：空拍保留 A，MOV 取 B，AND 和 OR 取运算结果。接好两只选择器和 F0。',
    mode: 'gate', bus: true,
    inputs: ['OP3', 'OP2', 'OP1', 'OP0', ...four('A'), ...four('B')], outputs: [...four('Y')],
    groups: [bus('OP', four('OP'), { split: true, labels: Object.fromEntries(ops.map(([code, name]) => [parseInt(code, 2), name])) }), bus('A'), bus('B'), bus('Y')],
    palette: ['NOR', 'OR'],
    layout: ioLayout(['OP3', 'OP2', 'OP1', 'OP0', 'A', 'B'], [70, 130, 190, 250, 410, 500], ['Y'], [300]),
    locked: [comp('XALU', 'ALU4', 410, 410), comp('XSEL', 'SEL4', 590, 300), comp('XRET', 'SEL4', 780, 220)], lockedWires: locked(['IN:A.P-XALU.A', 'IN:B.P-XALU.B', 'IN:OP3.P-XALU.F1', 'XALU.Y-XSEL.A', 'IN:B.P-XSEL.B', 'IN:A.P-XRET.A', 'XSEL.Y-XRET.B', 'XRET.Y-OUT:Y.P']),
    codes: ops.map(row => row.slice(0, 4)),
    rows: ops.flatMap(([code, name, , , f]) => [[9, 5], [12, 10], [3, 13], [0, 15]].map(([A, B]) => ({ in: { OP: parseInt(code, 2), A, B }, out: { Y: f(A, B) & 15 }, say: name }))),
    par: { cost: 4, delay: 28 },
    solution: board(parts, wires),
    wrong: [
      { why: '漏了搬运', circuit: board([], ['IN:OP1.P-XALU.F0', 'IN:OP2.P-XRET.S']) },
      { why: '只肯放过或运算', circuit: board(parts, ['IN:OP1.P-XALU.F0', 'IN:OP0.P-X1.A', 'IN:OP1.P-X1.B', 'X1.Y-XSEL.S', 'IN:OP1.P-XRET.S']) }
    ],
    hints: [
      '顺着那组粗线往回看，哪一只选择器有本事直接把 A 退回去？先把空拍这一种情况单独挑出来。',
      '剩下的三种情况里，有两种需要运算，还有一种直接照抄。给它们的操作码低两位分别做个记号看看。',
      '同一个控制开关在不同情况下可能派不上用场。比如已经选了退回 A 时，另一只选择器选什么都无所谓。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
