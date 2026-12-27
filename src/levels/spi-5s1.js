/* SPICE — spi-5s1 · 差半格 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 4.5e-8, stop: 0.0000018, hmax: 8e-9 };
  const parts = [comp('X1', 'INV', 250, 200), comp('X2', 'INV', 500, 200), comp('X3', 'INV', 710, 390), comp('C1', 'C', 270, 430, 3.3e-11)];
  const wires = ['X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-X1.A', 'X3.Y-OUT:OUT.P', 'X1.Y-C1.1', 'C1.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-5s1', tier: 'spi', num: 5.1, parent: 'spi-5', side: 1,
    title: '差半格',
    goal: '只用反相器和电容。让 OUT 自振，周期 0.39 到 0.44 µs，最高不低于 4.5 V，最低不超过 0.5 V。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['OUT'], palette: ['INV', 'C'],
    sources: {  }, analysis: an,
    loads: [{ type: 'C', id: 'CPROBE', a: 'OUT', b: '0', value: 2e-12 }],
    plot: { min: 0, max: 5 },
    layout: ioLayout([], [], ['OUT'], [300]),
    values: { C: [1e-12, 2.2e-12, 4.7e-12, 1e-11, 2.2e-11, 3.3e-11, 4.7e-11, 6.8e-11, 1e-10] }, defaults: { C: 2.2e-11 },
    tests: wave(an, 'OUT', t => null).concat([{ measure: 'period', of: 'OUT', expected: [3.9e-7, 4.4e-7] }, { measure: 'high', of: 'OUT', expected: [4.5, 5.3] }, { measure: 'low', of: 'OUT', expected: [-0.3, 0.5] }]),
    solution: circuit(parts, wires),
    par: { parts: 4, power: 0.0065 },
    wrong: [
      { why: '没有附加负载', circuit: circuit([comp('X1', 'INV', 250, 200), comp('X2', 'INV', 500, 200), comp('X3', 'INV', 710, 390)], ['X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-X1.A', 'X3.Y-OUT:OUT.P']) },
      { why: '取样点被电容拖住', circuit: circuit(parts, ['X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-X1.A', 'X3.Y-OUT:OUT.P', 'X3.Y-C1.1', 'C1.2-GND.P']) }
    ],
    hints: [
      '先搭一个比目标频率略快一点的环，跑一遍看看现在差了多少时间。',
      '让环里的某一个位置多背一点电容，这样每次翻转的时候，这一级都得多搬运一点电荷。',
      '被拖慢的那一级，电压可能来不及走到最高或最低两端。试试看，从环上不同位置读出来的波形有什么区别？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
