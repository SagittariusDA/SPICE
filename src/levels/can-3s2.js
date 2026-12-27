/* SPICE — can-3s2 · 别敲穿表针 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'IN', from: 0, to: 7, step: 0.25 };
  const parts = [comp('R1', 'R', 360, 180, 1000), comp('D1', 'D', 610, 410)];
  const wires = ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.A', 'D1.K-IN:REF.P'];
  SPICE._levelDefs.push(level({
    id: 'can-3s2', tier: 'can', num: 3.2, parent: 'can-3', side: 2,
    title: '别敲穿表针',
    goal: 'IN 从 0 升到 7 V，REF 为 3 V。OUT 先跟着 IN 升，再停在 3.7 V 左右，全程误差不超过 0.2 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN', 'REF'], outputs: ['OUT'], palette: ['R', 'D'],
    sources: { IN: { dc: 7 }, REF: { dc: 3 } }, analysis: an,
    plot: { min: 0, max: 5 },
    layout: ioLayout(['IN', 'REF'], [160, 430], ['OUT'], [300]),
    values: { R: [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000] }, defaults: { R: 1000 },
    tests: curve(an, 'OUT', x => [Math.min(x, 3.7) - 0.2, Math.min(x, 3.7) + 0.2]),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.003 },
    wrong: [
      { why: '只剩串联电阻', circuit: circuit([comp('R1', 'R', 360, 180, 1000)], ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P']) },
      { why: '二极管反了', circuit: circuit(parts, ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.K', 'D1.A-IN:REF.P']) }
    ],
    hints: [
      '先算清楚一件事：什么时候 OUT 会比 REF 高出正好一个二极管的正向压降？',
      '输入电压比较低的时候，通向 REF 的那条路应该断开；等到电压太高的时候，才需要它出来把电流分走。',
      '二极管导通以后，两个电压源之间还需要放进一个能替它们分担压差的零件。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
