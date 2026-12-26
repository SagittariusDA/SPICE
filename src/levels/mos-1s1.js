/* SPICE — mos-1s1 · 最后一级台阶 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { truthTable, circuit, ioLayout, level } = SPICE._lv;
  const ins = ['A'], outs = ['L1', 'L2'];
  const stair = 'IN:A.P-OUT:L1.P', box = 'IN:A.P-OUT:L2.P';

  SPICE._levelDefs.push(level({
    id: 'mos-1s1', tier: 'mos', num: 1.1, parent: 'mos-1', side: 1,
    title: '最后一级台阶',
    goal: 'A 拨到 1，楼梯灯 L1 和箱边的灯 L2 都亮。拨回 0，两盏都灭。',
    mode: 'switch', rails: false, palette: [],
    inputs: ins, outputs: outs,
    layout: ioLayout(ins, [300], outs, [200, 400]),
    tests: truthTable(ins, outs, v => ({ L1: v.A, L2: v.A })),
    solution: circuit([], [stair, box]),
    wrong: [
      { why: '只照亮了楼梯', circuit: circuit([], [stair]) },
      { why: '两盏灯连在一起，却没有收到开关的信号', circuit: circuit([], ['OUT:L1.P-OUT:L2.P']) }
    ],
    hints: [
      '先挑一盏灯，照刚才那样试一试。拨一下 A，它能跟着亮灭吗？',
      '另一盏要是还显示 Z，说明它没收到信号。画布上哪几个小圆点已经能收到信号了？',
      '一个引脚用过一次，还能再用吗？留着第一根导线，动手试试。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
