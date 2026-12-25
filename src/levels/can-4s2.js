/* SPICE — can-4s2 · 差一小格 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'BAT', from: 8, to: 11, step: 0.25 };
  const parts = [comp('R1', 'R', 300, 200, 220), comp('D1', 'DZ', 560, 200), comp('D2', 'D', 560, 420)];
  const wires = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.K', 'D1.A-D2.A', 'D2.K-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'can-4s2', tier: 'can', num: 4.2, parent: 'can-4', side: 2,
    title: '差一小格',
    goal: 'BAT 从 8 到 11 V，打孔钟相当于 1 kΩ。OUT 要保持在 5.6 到 6.0 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R', 'DZ', 'D'],
    sources: { BAT: { dc: 11 } }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], loadName: '打孔钟',
    plot: { min: 4, max: 7 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000] }, defaults: { R: 1000 },
    tests: curve(an, 'OUT', x => [5.6, 6.0]),
    solution: circuit(parts, wires),
    par: { parts: 3, power: 0.19 },
    wrong: [
      { why: '限流太狠', circuit: circuit([comp('R1', 'R', 300, 200, 1000), comp('D1', 'DZ', 560, 200), comp('D2', 'D', 560, 420)], wires) },
      { why: '少了普通管的压降', circuit: circuit([comp('R1', 'R', 300, 200, 220), comp('D1', 'DZ', 560, 200)], ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.K', 'D1.A-GND.P']) }
    ],
    hints: [
      '先估一估，稳压管自己还差多少。',
      '能不能让同一股电流经过两种不同的管子，让两段压降加起来？',
      '别忘了电池电压会变。最高时多出的那几伏也得有去处。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
