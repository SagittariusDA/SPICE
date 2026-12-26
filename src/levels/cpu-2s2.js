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
    goal: '补好 PC。RST 优先回第 0 行，踩下踏板使 RUN 变为 0 时每拍仍在原行。松开后每拍前进一行，CLK 不能停。',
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
      'PC 不装新地址时会自动加一。试想怎么让它下一拍还报出原来的数。',
      '装载口可以装别处来的地址，也可以装机器刚刚报过的地址。',
      '在行号不为 0 时同时踩下踏板并按住 RST。要是回不去，检查复位用的脚。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
