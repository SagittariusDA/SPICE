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
    goal: '把两只 BUF4 接到共用的总线 BUS。SEL 为 0 时送 A，SEL 为 1 时送 B，两路不能同时往总线上送数。',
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
      '那条粗线送来的是四位数据，细线只负责控制这只三态门现在能不能往总线上送数。',
      '使能脚 EN 为 0 时，三态门的输出就会断开松手。只有一只门拿到许可信号，那另一只应该是什么状态？',
      '把 A 和 B 拨成两个互不相同的数来测试。要是总线提示冲突，就先查一查是哪一只门忘记松手了。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
