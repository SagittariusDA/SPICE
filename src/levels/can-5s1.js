/* SPICE — can-5s1 · 跟班 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'IN', from: 1, to: 5, step: 0.25 };
  const parts = [comp('Q1', 'NPN', 520, 270)];
  const wires = ['IN:IN.P-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-5s1', tier: 'can', num: 5.1, parent: 'can-5', side: 1,
    title: '跟班',
    goal: '旋钮 IN 从 1 到 5 V，电源 BAT 固定 9 V，负载为 1 kΩ「表头」。OUT 要跟着 IN，低 0.5 到 0.9 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN', 'BAT'], outputs: ['OUT'], palette: ['NPN'],
    sources: { IN: { dc: 3 }, BAT: { dc: 9 } }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], loadName: '表头',
    plot: { min: 0, max: 5 },
    layout: ioLayout(['IN', 'BAT'], [160, 430], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: curve(an, 'OUT', x => [x - 0.9, x - 0.5]),
    solution: circuit(parts, wires),
    par: { parts: 1, power: 0.025 },
    wrong: [
      { why: '表头接到旋钮', circuit: circuit(parts, ['IN:IN.P-Q1.B', 'IN:BAT.P-Q1.C', 'IN:IN.P-OUT:OUT.P']) },
      { why: '把电池和旋钮的职责调反', circuit: circuit(parts, ['IN:IN.P-Q1.C', 'IN:BAT.P-Q1.B', 'Q1.E-OUT:OUT.P']) }
    ],
    hints: [
      '先认清楚这两根输入线：哪一根负责报音量，哪一根负责给电路供电？',
      '想让输出电压跟着旋钮一起往上升，就去找三极管里电压会随基极一起变化的那一只引脚。',
      '让「表头」落在有电流流回地的那条路上。拿 3 V 输入试一试，「表头」读数应该比 3 V 少一小截。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
