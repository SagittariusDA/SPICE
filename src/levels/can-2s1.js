/* SPICE — can-2s1 · 插头里的电阻 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'BAT', from: 0, to: 9, step: 0.5 };
  const parts = [comp('R1', 'R', 500, 300, 2000)];
  const wires = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-2s1', tier: 'can', num: 2.1, parent: 'can-2', side: 1,
    title: '插头里的电阻',
    goal: 'BAT 从 0 到 9 V，耳机两端的 OUT 要跟着变到三分之一，误差不超过 0.12 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
    sources: { BAT: { dc: 9 } }, analysis: an,
    loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], loadName: '耳机',
    plot: { min: 0, max: 5 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: [330, 680, 1000, 1500, 2000, 2200, 3300, 4700, 10000] }, defaults: { R: 1000 },
    tests: curve(an, 'OUT', x => [x / 3 - 0.12, x / 3 + 0.12]),
    solution: circuit(parts, wires),
    par: { parts: 1, power: 0.011 },
    wrong: [
      { why: '对半分了', circuit: circuit([comp('R1', 'R', 500, 300, 1000)], wires) },
      { why: '差了一个档位', circuit: circuit([comp('R1', 'R', 500, 300, 2200)], wires) }
    ],
    hints: [
      '先把插头里那只看不见的电阻画在纸上。',
      '带着耳机测时，分压的回路已经有一部分了。想想还差哪一段。',
      '到 9 V 时，耳机分走 3 V。流过它的电流也流过你补的那一段，那一段还要分去几伏？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
