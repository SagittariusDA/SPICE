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
    goal: '前门开关 A 管 L2，后门开关 B 管 L1 和 L3。哪个开关拨到 1 对应的灯就亮，拨到 0 就灭，两边互不影响。',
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
      '先别同时打开两扇门的开关，只把前门开关 A 拨到 1。想一想，这时候三盏灯里应该有几盏亮起来？',
      '两根导线交叉时，画着小弯的地方只是跨过去，并没有接在一起。要想看清它们到底通不通，顺着线找一找两头连着哪两个引脚。',
      '把开关 A 和 B 拨成相反的值，再互换过来试一次。看看哪一盏灯跟错了门？要是画面上提示冲突，就检查一下两只开关之间是不是被导线连通了。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
