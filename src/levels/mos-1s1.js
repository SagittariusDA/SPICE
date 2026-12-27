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
    goal: '开关 A 拨到 1 时，楼梯灯 L1 和箱子边的灯 L2 都要亮；拨回 0 时，两盏灯都要灭。',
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
      '先随便挑一盏灯，照着「接通」那一关的做法接上线试一试。拨一下开关 A，看看这盏灯能不能跟着亮灭？',
      '要是另一盏灯还显示 Z，说明它现在悬空着，没有收到任何信号。看看画布上，已经有哪些小圆点能收到信号了？',
      '一个引脚接过一根导线之后，还能不能再多接一根？留着刚才接好的第一根导线，自己动手试一下。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
