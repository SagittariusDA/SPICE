/* SPICE — spi-2s1 · 背面那一针 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 5e-7, stop: 0.00002, hmax: 5e-8 };
  const parts = [comp('D1', 'D', 510, 300)];
  const wires = ['IN:AC.P-D1.K', 'D1.A-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-2s1', tier: 'spi', num: 2.1, parent: 'spi-2', side: 1,
    title: '背面那一针',
    goal: 'AC 每 10 µs 在 ±9 V 之间摆动，负载为 1 kΩ「验钞笔」。OUT 只保留负半周，导通时电压的绝对值比输入小约 0.7 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['AC'], outputs: ['OUT'], palette: ['D'],
    sources: { AC: { sin: [0, 9, 100000] } }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], loadName: '验钞笔',
    plot: { min: -10, max: 10, also: ['AC'] },
    layout: ioLayout(['AC'], [300], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: wave(an, 'OUT', t => [Math.min(0, 9 * Math.sin(2 * Math.PI * 1e5 * t) + 0.5) - 0.05, Math.min(0, 9 * Math.sin(2 * Math.PI * 1e5 * t) + 0.9) + 0.05]),
    solution: circuit(parts, wires),
    par: { parts: 1, power: 0.022 },
    wrong: [
      { why: '保留了正半周', circuit: circuit(parts, ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P']) },
      { why: '两半全留', circuit: circuit([], ['IN:AC.P-OUT:OUT.P']) }
    ],
    hints: [
      '先顺着零伏那条基准线看一遍。在哪些时刻，你希望「验钞笔」的表针安安静静停在零伏？',
      '当线圈输出变成负电压时，电流可以从地出发，经过负载流回到线圈里去。',
      '要是「验钞笔」的表针一直往正方向动，检查一下二极管允许电流流过的方向是不是接反了。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
