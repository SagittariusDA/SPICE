/* SPICE — can-1s1 · 半格亮 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'BAT', from: 0, to: 8, step: 0.5 };
  const parts = [comp('R1', 'R', 480, 170, 10000), comp('R2', 'R', 480, 410, 10000)];
  const wires = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'can-1s1', tier: 'can', num: 1.1, parent: 'can-1', side: 1,
    title: '半格亮',
    goal: 'BAT 从 0 升到 8 V。OUT 始终取一半，误差不超过 0.1 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
    sources: { BAT: { dc: 8 } }, analysis: an,
    plot: { min: 0, max: 5 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000] }, defaults: { R: 1000 },
    tests: curve(an, 'OUT', x => [x / 2 - 0.1, x / 2 + 0.1]),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.0013 },
    wrong: [
      { why: '分压点接在电池端', circuit: circuit(parts, ['IN:BAT.P-R1.1', 'IN:BAT.P-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P']) },
      { why: '比例偏了', circuit: circuit([comp('R1', 'R', 480, 170, 10000), comp('R2', 'R', 480, 410, 4700)], wires) }
    ],
    hints: [
      '把扫描线停在 8 V，先看输出该是多少。',
      '电流得有路回到地。只在电池和灯之间串一个电阻，开路时能分走多少电压？',
      '两段路流过同样的电流。要让两段分走同样的电压，它们的阻值该是什么关系？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
