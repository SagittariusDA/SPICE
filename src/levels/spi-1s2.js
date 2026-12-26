/* SPICE — spi-1s2 · 敲一下就够了 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 0.000001, stop: 0.00003, hmax: 1e-7 };
  const parts = [comp('C1', 'C', 340, 240, 1e-9), comp('R1', 'R', 620, 420, 4700)];
  const wires = ['IN:IN.P-C1.1', 'C1.2-OUT:OUT.P', 'C1.2-R1.1', 'R1.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-1s2', tier: 'spi', num: 1.2, parent: 'spi-1', side: 2,
    title: '敲一下就够了',
    goal: 'IN 在 5 µs 从 0 跳到 5 V 并一直按住。OUT 在 6 µs 要有 3.8 V 以上，10 µs 时降到 1.4 到 2.1 V，20 µs 时不超过 0.3 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN'], outputs: ['OUT'], palette: ['C', 'R'],
    sources: { IN: { pulse: [0, 5, 0.000005, 1e-8] } }, analysis: an,
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: [1000, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000], C: [1e-10, 2.2e-10, 4.7e-10, 1e-9, 2.2e-9, 4.7e-9, 1e-8, 2.2e-8, 4.7e-8, 1e-7] }, defaults: { R: 4700, C: 2.2e-9 },
    tests: wave(an, 'OUT', t => t < 5.01e-6 || t >= 19.99e-6 ? [-0.05, 0.3] : t < 6.01e-6 ? [3.8, 5.1] : Math.abs(t - 10e-6) < 1e-9 ? [1.4, 2.1] : null),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.001 },
    wrong: [
      { why: '一闪就过去', circuit: circuit([comp('C1', 'C', 340, 240, 1e-9), comp('R1', 'R', 620, 420, 1000)], wires) },
      { why: '铃响太久', circuit: circuit([comp('C1', 'C', 340, 240, 1e-8), comp('R1', 'R', 620, 420, 4700)], wires) }
    ],
    hints: [
      '这回要保留下来的是按下的那一刻。按住不放时，直流要能被挡住。',
      '电容两端的压差不能突变。如果一端突然抬高，另一端会跟着怎样动？',
      '门铃响过还得回到零。给输出找一条慢慢回到地的路，看看它用了多久。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
