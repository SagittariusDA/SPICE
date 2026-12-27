/* SPICE — can-4s1 · 扣掉底数 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'BAT', from: 5.5, to: 10, step: 0.25 };
  const parts = [comp('D1', 'DZ', 460, 300)];
  const wires = ['IN:BAT.P-D1.K', 'D1.A-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-4s1', tier: 'can', num: 4.1, parent: 'can-4', side: 1,
    title: '扣掉底数',
    goal: 'BAT 从 5.5 升到 10 V，负载为 1 kΩ「指示表」。OUT 要比 BAT 低 5.1 V，允许偏差 0.25 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['DZ'],
    sources: { BAT: { dc: 10 } }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], loadName: '指示表',
    plot: { min: 0, max: 5 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: curve(an, 'OUT', x => [x - 5.35, x - 4.85]),
    solution: circuit(parts, wires),
    par: { parts: 1, power: 0.027 },
    wrong: [
      { why: '当普通二极管用', circuit: circuit(parts, ['IN:BAT.P-D1.A', 'D1.K-OUT:OUT.P']) },
      { why: '表头接到电池上', circuit: circuit(parts, ['IN:BAT.P-D1.K', 'IN:BAT.P-OUT:OUT.P']) }
    ],
    hints: [
      '主线「稳压管」那一关要的是固定不变的输出电压。这一回先想一想，应该让哪两个点之间的压差保持固定？',
      '稳压管正向接和反向接时，两端的压降差很多。看清楚哪一种接法才接近我们要扣掉的那个数。',
      '「指示表」的另一头已经接地了。顺着电池到负载的路线走一遍，看看这个固定的压降到底留在哪里。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
