/* SPICE — cpu-3s1 · 两支话筒 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  const beats = [[0, 9, 6], [1, 9, 6], [1, 3, 12], [0, 15, 0], [0, 0, 7], [1, 12, 1]]
    .map(([SEL, A, B]) => ({ in: { SEL, A, B }, before: { BUS: SEL ? B : A }, say: SEL ? '调度' : '站长', clk: false }));
  const parts = [comp('X1', 'NOT', 315, 125)];
  const wires = ['IN:SEL.P-X1.A', 'X1.Y-XA.EN', 'IN:SEL.P-XB.EN', 'XA.Y-OUT:BUS.P', 'XB.Y-OUT:BUS.P'];
  SPICE._levelDefs.push(level({
    id: 'cpu-3s1', tier: 'cpu', num: 3.1, parent: 'cpu-3', side: 1,
    title: '两支话筒',
    goal: '把两只 BUF4 接到共用的 BUS。SEL 为 0 送 A，SEL 为 1 送 B。两路不能同时驱动总线。',
    mode: 'gate', bus: true, sequence: true, clocks: [],
    inputs: ['SEL', ...four('A'), ...four('B')], outputs: [...four('BUS')],
    groups: [bus('A'), bus('B'), bus('BUS')],
    palette: ['AND', 'NOT'],
    layout: ioLayout(['SEL', 'A', 'B'], [110, 240, 380], ['BUS'], [300]),
    locked: [comp('XA', 'BUF4', 610, 180), comp('XB', 'BUF4', 610, 405)], lockedWires: locked(['IN:A.P-XA.A', 'IN:B.P-XB.A']),
    beats: beats,
    par: { cost: 1, delay: 3 },
    solution: board(parts, wires),
    wrong: [
      { why: '同时开关', circuit: board([], ['IN:SEL.P-XA.EN', 'IN:SEL.P-XB.EN', 'XA.Y-OUT:BUS.P', 'XB.Y-OUT:BUS.P']) },
      { why: '留下一支没接通', circuit: board(parts, ['IN:SEL.P-X1.A', 'X1.Y-XA.EN', 'IN:SEL.P-XB.EN', 'XA.Y-OUT:BUS.P']) }
    ],
    hints: [
      '粗线送来四位数，细线只管这只门现在能不能说话。',
      'EN 为 0 时输出会松手。只有一只门得到了许可信号，另一只应该是什么状态？',
      '把两个输入拨成互不相同的数来试。若有冲突，先查是谁忘记松手。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
