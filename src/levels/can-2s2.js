/* SPICE — can-2s2 · 一排夜灯 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'LOAD', from: 0, to: 0.001, step: 0.00005 };
  const parts = [comp('R1', 'R', 470, 180, 330), comp('R2', 'R', 470, 410, 330)];
  const wires = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'can-2s2', tier: 'can', num: 2.2, parent: 'can-2', side: 2,
    title: '一排夜灯',
    goal: 'BAT 固定 6 V。用电从 0 增到 1 mA，OUT 都要留在 2.8 到 3.1 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
    sources: { BAT: { dc: 6 }, LOAD: { i: 'OUT', dc: 0 } }, analysis: an, sweepLabel: '负载电流',
    loads: [{ type: 'I', id: 'ILOAD', a: 'OUT', b: '0', src: 'LOAD' }, { type: 'D', id: 'DLOAD', a: '0', b: 'OUT' }], loadName: '夜灯',
    plot: { min: 0, max: 5 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000] }, defaults: { R: 1000 },
    tests: curve(an, 'OUT', x => [2.8, 3.1]),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.058 },
    wrong: [
      { why: '空载合适，点灯就掉压', circuit: circuit([comp('R1', 'R', 470, 180, 1000), comp('R2', 'R', 470, 410, 1000)], wires) },
      { why: '分压起点偏低', circuit: circuit([comp('R1', 'R', 470, 180, 470), comp('R2', 'R', 470, 410, 330)], wires) }
    ],
    hints: [
      '先在没人开灯时调好起点。再把负载慢慢往大了调，别只看起点。',
      '曲线起点对了，斜得太厉害，说明电压太容易被负载拖下来。',
      '想保持起点，试试让两只电阻按同一比例变化。留意改动前后，线尾和耗电各怎么变。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
