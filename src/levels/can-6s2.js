/* SPICE — can-6s2 · 弱光先报警 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 0.25 };
  const parts = [comp('M1', 'NMOS', 510, 420, 0.00004), comp('R1', 'R', 510, 160, 47000)];
  const wires = ['IN:IN.P-M1.G', 'M1.S-GND.P', 'M1.D-OUT:OUT.P', 'M1.D-R1.2', 'R1.1-VDD.P'];
  SPICE._levelDefs.push(level({
    id: 'can-6s2', tier: 'can', num: 6.2, parent: 'can-6', side: 2,
    title: '弱光先报警',
    goal: 'IN 不超过 1 V 时 OUT 高于 4.5 V。到 2 V 时就得低于 0.5 V，并保持到 5 V。',
    mode: 'analog', rails: true,
    inputs: ['IN'], outputs: ['OUT'], palette: ['NMOS', 'R'],
    sources: { IN: { dc: 0 } }, analysis: an,
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: [100, 220, 470, 1000, 2200, 4700, 10000, 22000, 47000, 100000], NMOS: [0.00001, 0.000016, 0.000025, 0.00004, 0.000063, 0.0001] }, defaults: { R: 4700, NMOS: 0.00004 },
    tests: curve(an, 'OUT', x => x <= 1 ? [4.5, 5.05] : x >= 2 ? [-0.05, 0.5] : null),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.00045 },
    wrong: [
      { why: '上拉太强', circuit: circuit([comp('M1', 'NMOS', 510, 420, 0.00001), comp('R1', 'R', 510, 160, 100)], wires) },
      { why: '没有下拉管', circuit: circuit([comp('R1', 'R', 510, 160, 47000)], ['R1.2-OUT:OUT.P', 'R1.1-VDD.P']) }
    ],
    hints: [
      '这次的翻转点比主线低。先找一条能把输出往地拉的路。',
      '一只电阻也能让输出回到高电平。它和管子的力气可不能一样大。',
      '看 2 V 那一格。要是电压还高，想想该加强下拉，还是让上拉更费劲。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
