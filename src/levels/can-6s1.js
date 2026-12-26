/* SPICE — can-6s1 · 回到原样 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 0.25 };
  const parts = [comp('X1', 'INV', 330, 300), comp('X2', 'INV', 670, 300)];
  const wires = ['IN:IN.P-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-6s1', tier: 'can', num: 6.1, parent: 'can-6', side: 1,
    title: '回到原样',
    goal: 'IN 在 0 到 2 V 之间时，OUT 不高于 0.3 V。IN 在 3 到 5 V 之间时，OUT 至少有 4.7 V。',
    mode: 'analog', rails: true,
    inputs: ['IN'], outputs: ['OUT'], palette: ['INV'],
    sources: { IN: { dc: 0 } }, analysis: an,
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: curve(an, 'OUT', x => x <= 2 ? [-0.05, 0.3] : x >= 3 ? [4.7, 5.05] : null),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.0006 },
    wrong: [
      { why: '只反一次', circuit: circuit([comp('X1', 'INV', 330, 300)], ['IN:IN.P-X1.A', 'X1.Y-OUT:OUT.P']) },
      { why: '一根线直通', circuit: circuit([], ['IN:IN.P-OUT:OUT.P']) }
    ],
    hints: [
      '直接接过去的话，输入 2 V 时会落进合格区吗？',
      'INV 替你把中间电压推向两端，但它也顺便换了高低。',
      '先别接成环。逐级数一数，信号的意思什么时候才变回原样？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
