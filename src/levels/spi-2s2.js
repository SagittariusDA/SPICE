/* SPICE — spi-2s2 · 秤砣在抖 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 7.5e-7, stop: 0.00003, hmax: 5e-8 };
  const parts = [comp('R1', 'R', 360, 250, 4700), comp('C1', 'C', 600, 410, 1e-9)];
  const wires = ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-2s2', tier: 'spi', num: 2.2, parent: 'spi-2', side: 2,
    title: '秤砣在抖',
    goal: 'IN 围绕 2.5 V 上下摆动 2 V，每 2 µs 一圈。从 20 µs 起，OUT 应稳在 2.3 到 2.7 V 之间。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN'], outputs: ['OUT'], palette: ['R', 'C'],
    sources: { IN: { sin: [2.5, 2, 500000] } }, analysis: an,
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: [1000, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000], C: [1e-10, 2.2e-10, 4.7e-10, 1e-9, 2.2e-9, 4.7e-9, 1e-8, 2.2e-8, 4.7e-8, 1e-7] }, defaults: { R: 4700, C: 2.2e-9 },
    tests: wave(an, 'OUT', t => t >= 19.99e-6 ? [2.3, 2.7] : null),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.00076 },
    wrong: [
      { why: '读数追着抖动跑', circuit: circuit([comp('R1', 'R', 360, 250, 1000), comp('C1', 'C', 600, 410, 1e-9)], wires) },
      { why: '还没读到秤的中心值', circuit: circuit([comp('R1', 'R', 360, 250, 47000), comp('C1', 'C', 600, 410, 1e-9)], wires) }
    ],
    hints: [
      '抖动的中心点才是真正的秤读数。如果只用整流把一边削掉，读数也会跟着偏离中心。',
      '挑好参数，让电容慢到来不及追上每一次快速抖动，但又要快到赶得上队伍过秤。',
      '如果曲线末尾还在来回抖动，就把 R × C 调大一点。要是整条线都还没爬进目标带里，就朝相反的方向试试。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
