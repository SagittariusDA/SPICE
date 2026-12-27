/* SPICE — can-5s2 · 有人就熄灯 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 0.2 };
  const parts = [comp('Q1', 'NPN', 580, 390), comp('R1', 'R', 290, 370, 10000), comp('R2', 'R', 590, 140, 4700)];
  const wires = ['IN:IN.P-R1.1', 'R1.2-Q1.B', 'Q1.E-GND.P', 'VDD.P-R2.1', 'R2.2-Q1.C', 'Q1.C-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-5s2', tier: 'can', num: 5.2, parent: 'can-5', side: 2,
    title: '有人就熄灯',
    goal: '供电 5 V。IN 不超过 0.4 V 时 OUT 要高于 4.5 V；IN 达到 1.2 V 后 OUT 要低于 0.5 V。',
    mode: 'analog', rails: true,
    inputs: ['IN'], outputs: ['OUT'], palette: ['NPN', 'R'],
    sources: { IN: { dc: 0 } }, analysis: an,
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: [100, 220, 470, 1000, 2200, 4700, 10000, 22000, 47000, 100000] }, defaults: { R: 4700 },
    tests: curve(an, 'OUT', x => x < 0.41 ? [4.5, 5.1] : x > 1.19 ? [-0.1, 0.5] : null),
    solution: circuit(parts, wires),
    par: { parts: 3, power: 0.0062 },
    wrong: [
      { why: '拉高过强', circuit: circuit([comp('Q1', 'NPN', 580, 390), comp('R1', 'R', 290, 370, 100000), comp('R2', 'R', 590, 140, 100)], wires) },
      { why: '缺少上拉支路', circuit: circuit([comp('Q1', 'NPN', 580, 390), comp('R1', 'R', 290, 370, 10000)], ['IN:IN.P-R1.1', 'R1.2-Q1.B', 'Q1.E-GND.P', 'Q1.C-OUT:OUT.P']) }
    ],
    hints: [
      '这是一个开关电路。放映机没开时，三极管没有导通，那这时候由谁来替试片灯把电压拉高？',
      '试着找一个节点：当三极管关断时它通向电源，三极管导通时又能被拉到低电平。',
      '三极管的控制端同样需要电阻来限制电流。看清楚每一只电阻管的到底是基极电流，还是试片灯那一路的电流。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
