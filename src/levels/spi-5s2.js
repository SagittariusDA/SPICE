/* SPICE — spi-5s2 · 换班快一倍 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 6.25e-7, stop: 0.000025, hmax: 1e-7 };
  const parts = [comp('X1', 'INV', 330, 200), comp('X2', 'INV', 650, 200), comp('R1', 'R', 330, 440, 22000), comp('C1', 'C', 650, 440, 1e-10)];
  const wires = ['X1.Y-X2.A', 'X2.Y-OUT:OUT.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-X2.Y'];
  SPICE._levelDefs.push(level({
    id: 'spi-5s2', tier: 'spi', num: 5.2, parent: 'spi-5', side: 2,
    title: '换班快一倍',
    goal: '计数表相当于 OUT 到地的 22 kΩ 电阻。让 OUT 自振，周期 5.5 到 6.5 µs，最高不低于 4.5 V，最低不超过 0.5 V。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['OUT'], palette: ['INV', 'R', 'C'],
    sources: {  }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 22000 }], loadName: '计数表',
    plot: { min: 0, max: 5 },
    layout: ioLayout([], [], ['OUT'], [300]),
    values: { R: [10000, 15000, 22000, 33000, 47000, 68000, 100000], C: [2.2e-11, 3.3e-11, 4.7e-11, 6.8e-11, 1e-10, 1.5e-10, 2.2e-10, 3.3e-10] }, defaults: { R: 33000, C: 1e-10 },
    tests: wave(an, 'OUT', t => null).concat([{ measure: 'period', of: 'OUT', expected: [0.0000055, 0.0000065] }, { measure: 'high', of: 'OUT', expected: [4.5, 5.3] }, { measure: 'low', of: 'OUT', expected: [-0.3, 0.5] }]),
    solution: circuit(parts, wires),
    par: { parts: 4, power: 0.002 },
    wrong: [
      { why: '留着原来的一拍', circuit: circuit([comp('X1', 'INV', 330, 200), comp('X2', 'INV', 650, 200), comp('R1', 'R', 330, 440, 47000), comp('C1', 'C', 650, 440, 1e-10)], wires) },
      { why: '电容接地，失去触发', circuit: circuit(parts, ['X1.Y-X2.A', 'X2.Y-OUT:OUT.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-GND.P']) }
    ],
    hints: [
      '主线里时钟的周期由哪两个零件决定？先估一估翻倍以后，它们的乘积该往哪边变。',
      '两路反馈各有各的事做。一路慢慢把电压拉回，另一路在翻转时推它一把。',
      '有了表头，先看高电平还够不够，再看周期。一次只换一个档，记下纸带上差了多少。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
