/* SPICE — can-3s1 · 只许进 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'IN', from: -4, to: 5, step: 0.5 };
  const parts = [comp('D1', 'D', 480, 300)];
  const wires = ['IN:IN.P-D1.A', 'D1.K-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-3s1', tier: 'can', num: 3.1, parent: 'can-3', side: 1,
    title: '只许进',
    goal: 'IN 从 −4 V 扫到 5 V。负半段 OUT 接近 0 V，正半段导通后比 IN 低约 0.7 V。负载为 1 kΩ。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN'], outputs: ['OUT'], palette: ['D'],
    sources: { IN: { dc: 5 } }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], loadName: '指示表',
    plot: { min: 0, max: 5 },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: curve(an, 'OUT', x => [Math.max(0, x - 0.85) - 0.02, Math.max(0, x - 0.5) + 0.02]),
    solution: circuit(parts, wires),
    par: { parts: 1, power: 0.005 },
    wrong: [
      { why: '方向反了', circuit: circuit(parts, ['IN:IN.P-D1.K', 'D1.A-OUT:OUT.P']) },
      { why: '旁路短接', circuit: circuit(parts, ['IN:IN.P-D1.A', 'IN:IN.P-OUT:OUT.P']) }
    ],
    hints: [
      '先在负电压那一段找漏过去的电流。',
      '二极管上两只脚的方向不同。想象电流要从维修端走到指示表。',
      '把件调个头再看一次曲线。你要保留的是哪半边？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
