/* SPICE — can-1s2 · 两支温度计 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'WIN', from: 0, to: 8, step: 0.5 };
  const parts = [comp('R1', 'R', 400, 160, 30000), comp('R2', 'R', 400, 430, 10000)];
  const wires = ['IN:WIN.P-R1.1', 'R1.2-OUT:OUT.P', 'IN:ROOM.P-R2.1', 'R2.2-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'can-1s2', tier: 'can', num: 1.2, parent: 'can-1', side: 2,
    title: '两支温度计',
    goal: '窗边 WIN 从 0 扫到 8 V，屋内 ROOM 固定 4 V。窗边算一份、屋里算三份，OUT 取四份的平均值，偏差不超过 0.1 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['WIN', 'ROOM'], outputs: ['OUT'], palette: ['R'],
    sources: { WIN: { dc: 8 }, ROOM: { dc: 4 } }, analysis: an,
    plot: { min: 0, max: 5 },
    layout: ioLayout(['WIN', 'ROOM'], [160, 430], ['OUT'], [300]),
    values: { R: [1000, 3000, 5000, 10000, 15000, 30000, 50000] }, defaults: { R: 10000 },
    tests: curve(an, 'OUT', x => [(x + 12) / 4 - 0.1, (x + 12) / 4 + 0.1]),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.00018 },
    wrong: [
      { why: '两支同权', circuit: circuit([comp('R1', 'R', 400, 160, 10000), comp('R2', 'R', 400, 430, 10000)], wires) },
      { why: '窗边占了三份', circuit: circuit([comp('R1', 'R', 400, 160, 10000), comp('R2', 'R', 400, 430, 30000)], wires) }
    ],
    hints: [
      '试着把窗边探头 WIN 从 0 调到 8 V。屋里的温度没有动，想一想这时候合成出来的读数应该挪动多少伏？',
      '这一回分压电路的两端都接着电压。记住，千万别把两只探头的输出直接短接在一起。',
      '哪一支探头对最后读数的影响更大，从它连到测量点的那条路就应该让电流更好走才对。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
