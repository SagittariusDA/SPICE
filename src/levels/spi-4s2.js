/* SPICE — spi-4s2 · 拔掉钥匙以后 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 0.000005, stop: 0.0002, hmax: 0.000001 };
  const parts = [comp('R1', 'R', 310, 250, 33000), comp('C1', 'C', 470, 440, 1e-9), comp('X1', 'INV', 680, 270)];
  const wires = ['IN:IN.P-R1.1', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-4s2', tier: 'spi', num: 4.2, parent: 'spi-4', side: 2,
    title: '拔掉钥匙以后',
    goal: 'IN 起初为 5 V，80 µs 时降到 0。OUT 在 30 到 90 µs 之间不超过 0.5 V，从 130 µs 起不低于 4.5 V。',
    mode: 'analog', rails: true,
    inputs: ['IN'], outputs: ['OUT'], palette: ['R', 'C', 'INV'],
    sources: { IN: { pulse: [5, 0, 0.00008, 1e-8] } }, analysis: an,
    loads: [{ type: 'C', id: 'CPROBE', a: 'OUT', b: '0', value: 2e-12 }],
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: [1000, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000], C: [1e-10, 2.2e-10, 4.7e-10, 1e-9, 2.2e-9, 4.7e-9, 1e-8, 2.2e-8, 4.7e-8, 1e-7] }, defaults: { R: 4700, C: 2.2e-9 },
    tests: wave(an, 'OUT', t => t >= 29.99e-6 && t <= 90.01e-6 ? [-0.1, 0.5] : t >= 129.99e-6 ? [4.5, 5.1] : null),
    solution: circuit(parts, wires),
    par: { parts: 3, power: 0.0005 },
    wrong: [
      { why: '落锁太快', circuit: circuit([comp('R1', 'R', 310, 250, 10000), comp('C1', 'C', 470, 440, 1e-9), comp('X1', 'INV', 680, 270)], wires) },
      { why: '钥匙拔走前就没准备好', circuit: circuit([comp('R1', 'R', 310, 250, 33000), comp('C1', 'C', 470, 440, 1e-8), comp('X1', 'INV', 680, 270)], wires) }
    ],
    hints: [
      '这一关别从刚通电那一刻开始算延迟，得等钥匙被拔出去的时候才开始发生变化。',
      '试着找一只电容：插着钥匙时先把它充足电，等钥匙一拔掉，再让它慢慢把电放掉。',
      '想清楚锁舌在电压跌过翻转门限前后各该做什么。要是开头 30 µs 就不合格，得回头查查最初充电需要多久。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
