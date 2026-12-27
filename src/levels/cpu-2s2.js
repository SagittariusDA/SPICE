/* SPICE — cpu-2s2 · 等一等再翻页 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  let line = 0;
  const beats = ['R', '', '', 'H', 'H', '', 'RH', 'H', '', 'H', '', 'R', ''].map(keys => {
    const RST = +keys.includes('R'), HOLD = +keys.includes('H');
    line = RST ? 0 : HOLD ? line : line + 1;
    return { in: { RST, RUN: 1 - HOLD }, after: { LINE: line }, say: RST ? '回到开头' : HOLD ? '按住' : '翻页' };
  });
  const parts = [comp('X1', 'NOT', 330, 260)];
  const wires = ['IN:RST.P-XPC.R', 'IN:RUN.P-X1.A', 'X1.Y-XPC.LD', 'XPC.Q-XPC.D'];
  SPICE._levelDefs.push(level({
    id: 'cpu-2s2', tier: 'cpu', num: 2.2, parent: 'cpu-2', side: 2,
    title: '等一等再翻页',
    goal: '补好 PC：RST 优先回第 0 行；踩下踏板让 RUN 变为 0 时停在原行；松开后每拍加一，CLK 不能停。',
    mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    inputs: ['RST', 'RUN', 'CLK'], outputs: [...four('LINE')],
    groups: [bus('LINE')],
    palette: ['AND', 'NOT'],
    layout: ioLayout(['RST', 'RUN', 'CLK'], [160, 285, 410], ['LINE'], [300]),
    locked: [comp('XPC', 'PC', 610, 285)], lockedWires: locked(['IN:CLK.P-XPC.CLK', 'XPC.Q-OUT:LINE.P']),
    beats: beats,
    par: { cost: 1, delay: 6 },
    solution: board(parts, wires),
    wrong: [
      { why: '保持成了清零', circuit: board(parts, ['IN:RST.P-XPC.R', 'IN:RUN.P-X1.A', 'X1.Y-XPC.LD']) },
      { why: '没有复位', circuit: board(parts, ['IN:RUN.P-X1.A', 'X1.Y-XPC.LD', 'XPC.Q-XPC.D']) }
    ],
    hints: [
      '程序计数器 PC 在不装入新地址的时候会自动加一。想想看，怎么让它下一拍还是报出原来的行号？',
      'PC 的装载口既能装进别处送来的新地址，其实也能装进机器刚刚自己报出去的那个地址。',
      '在行号不是 0 的时候，同时踩下踏板并按住 RST 试试。要是回不到第 0 行，检查一下复位用的引脚。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
