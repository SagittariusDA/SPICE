/* SPICE — mos-1s2 · 两扇门 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { truthTable, circuit, ioLayout, level } = SPICE._lv;
  const ins = ['A', 'B'], outs = ['L1', 'L2', 'L3'];
  const front = 'IN:A.P-OUT:L2.P', back = 'IN:B.P-OUT:L1.P', bell = 'IN:B.P-OUT:L3.P';

  SPICE._levelDefs.push(level({
    id: 'mos-1s2', tier: 'mos', num: 1.2, parent: 'mos-1', side: 2,
    title: '两扇门',
    goal: '前门开关 A 管 L2，后门开关 B 管 L1 和 L3。开关拨到 1 就亮，拨到 0 就灭，两边互不影响。',
    mode: 'switch', rails: false, palette: [],
    inputs: ins, outputs: outs,
    layout: ioLayout(ins, [210, 390], outs, [150, 300, 450]),
    tests: truthTable(ins, outs, v => ({ L1: v.B, L2: v.A, L3: v.B })),
    solution: circuit([], [front, back, bell]),
    wrong: [
      { why: '前后门的灯串了号', circuit: circuit([], ['IN:A.P-OUT:L1.P', 'IN:B.P-OUT:L2.P', bell]) },
      { why: '把两只开关接在了一起', circuit: circuit([], [front, back, bell, 'OUT:L1.P-OUT:L2.P']) },
      { why: '少接了一盏后门灯', circuit: circuit([], [front, back]) }
    ],
    hints: [
      '先别把两扇门都打开。只开前门，三盏灯里应该有几盏亮？',
      '两根导线交叉，画了小弯的地方只是跨过去。要看它们通不通，沿着线找两头的引脚。',
      '把 A 和 B 拨成相反的值，再交换一次。哪盏灯跟错了门？要是出了冲突，看看两只开关之间有没有一路连通。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
