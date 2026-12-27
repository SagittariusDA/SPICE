/* SPICE — spi-1s1 · 尾灯别急着灭 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 0.000002, stop: 0.00008, hmax: 2e-7 };
  const parts = [comp('R1', 'R', 360, 250, 10000), comp('C1', 'C', 600, 410, 1e-9)];
  const wires = ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-1s1', tier: 'spi', num: 1.1, parent: 'spi-1', side: 1,
    title: '尾灯别急着灭',
    goal: 'IN 先保持 5 V，30 µs 时降为 0。OUT 在 30 µs 时至少为 4.5 V，40 µs 时在 1.5 到 2 V 之间，从 60 µs 起不超过 0.3 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN'], outputs: ['OUT'], palette: ['R', 'C'],
    sources: { IN: { pulse: [5, 0, 0.00003, 1e-8] } }, analysis: an,
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: [1000, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000], C: [1e-10, 2.2e-10, 4.7e-10, 1e-9, 2.2e-9, 4.7e-9, 1e-8, 2.2e-8, 4.7e-8, 1e-7] }, defaults: { R: 2200, C: 1e-9 },
    tests: wave(an, 'OUT', t => Math.abs(t - 30e-6) < 1e-9 ? [4.5, 5.1] : Math.abs(t - 40e-6) < 1e-9 ? [1.5, 2] : t >= 59.99e-6 ? [0, 0.3] : null),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.00035 },
    wrong: [
      { why: '几乎立刻熄灭', circuit: circuit([comp('R1', 'R', 360, 250, 1000), comp('C1', 'C', 600, 410, 1e-9)], wires) },
      { why: '存得太慢也放得太慢', circuit: circuit([comp('R1', 'R', 360, 250, 10000), comp('C1', 'C', 600, 410, 1e-8)], wires) }
    ],
    hints: [
      '在尾灯还亮着的那段时间里，想一想哪个零件能提前存下一点电荷留着用？',
      '断电以后 IN 降到 0 V，原本用来充电的那一条路，其实也可以反过来用来放电。',
      '从断电那一刻开始算。电压掉到原来三分之一多一点所花的时间，大约等于 R × C。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
