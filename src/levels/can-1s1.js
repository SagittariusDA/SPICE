/* SPICE — can-1s1 · 半格亮 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, curve } = SPICE._lv;
  const an = { type: 'dc', sweep: 'BAT', from: 0, to: 8, step: 0.5 };
  const parts = [comp('R1', 'R', 480, 170, 10000), comp('R2', 'R', 480, 410, 10000)];
  const wires = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
  SPICE._levelDefs.push(level({
    id: 'can-1s1', tier: 'can', num: 1.1, parent: 'can-1', side: 1,
    title: '半格亮',
    goal: '电池 BAT 从 0 V 升到 8 V 时，输出 OUT 要始终取它的一半，误差不能超过 0.1 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
    sources: { BAT: { dc: 8 } }, analysis: an,
    plot: { min: 0, max: 5 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: [100, 150, 220, 330, 470, 680, 1000, 1500, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000] }, defaults: { R: 1000 },
    tests: curve(an, 'OUT', x => [x / 2 - 0.1, x / 2 + 0.1]),
    solution: circuit(parts, wires),
    par: { parts: 2, power: 0.0013 },
    wrong: [
      { why: '分压点接在电池端', circuit: circuit(parts, ['IN:BAT.P-R1.1', 'IN:BAT.P-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P']) },
      { why: '比例偏了', circuit: circuit([comp('R1', 'R', 480, 170, 10000), comp('R2', 'R', 480, 410, 4700)], wires) }
    ],
    hints: [
      '先把扫描线拖到并停在 8 V 的位置，想一想这时候输出 OUT 应该是多少伏。',
      '电流得有路流回地才行。如果只在电池和灯之间串一只电阻，在没有接负载的开路情况下，它能分走多少电压？',
      '如果两段路上流过的是同样大小的电流，想要让这两段各自正好分走一半的电压，它们的阻值该是什么关系？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
