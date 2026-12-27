/* SPICE — spi-4s1 · 绿灯慢一步 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 0.000005, stop: 0.0002, hmax: 0.000001 };
  const parts = [comp('R1', 'R', 280, 160, 10000), comp('C1', 'C', 280, 430, 1e-8), comp('X1', 'INV', 510, 280), comp('X2', 'INV', 730, 280)];
  const wires = ['VDD.P-R1.1', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-4s1', tier: 'spi', num: 4.1, parent: 'spi-4', side: 1,
    title: '绿灯慢一步',
    goal: '通电后 OUT 先保持低电平，到 40 µs 时仍不超过 0.5 V。从 90 µs 起，OUT 不低于 4.5 V。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['OUT'], palette: ['R', 'C', 'INV'],
    sources: {  }, analysis: an,
    loads: [{ type: 'C', id: 'CPROBE', a: 'OUT', b: '0', value: 2e-12 }],
    plot: { min: 0, max: 5 },
    layout: ioLayout([], [], ['OUT'], [300]),
    values: { R: [1000, 2200, 3300, 4700, 6800, 10000, 15000, 22000, 33000, 47000, 68000, 100000], C: [1e-10, 2.2e-10, 4.7e-10, 1e-9, 2.2e-9, 4.7e-9, 1e-8, 2.2e-8, 4.7e-8, 1e-7] }, defaults: { R: 4700, C: 2.2e-9 },
    tests: wave(an, 'OUT', t => t <= 40.01e-6 ? [-0.1, 0.5] : t >= 89.99e-6 ? [4.5, 5.1] : null),
    solution: circuit(parts, wires),
    par: { parts: 4, power: 0.0018 },
    wrong: [
      { why: '放行时间过早', circuit: circuit([comp('R1', 'R', 280, 160, 2200), comp('C1', 'C', 280, 430, 1e-8), comp('X1', 'INV', 510, 280), comp('X2', 'INV', 730, 280)], wires) },
      { why: '极性颠倒', circuit: circuit([comp('R1', 'R', 280, 160, 10000), comp('C1', 'C', 280, 430, 1e-8), comp('X1', 'INV', 510, 280)], ['VDD.P-R1.1', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-OUT:OUT.P']) }
    ],
    hints: [
      '先搭一个能慢慢爬升起来的电压。你要的放行绿灯，变化方向和这个电压是相同的。',
      '一只反相器能帮你干脆地跨过中间那段电压，不过它的亮灭方向符合你的要求吗？',
      '把翻转时间估在 40 µs 和 90 µs 两条界线之间，算一算电容充电到供电电压的一半要花多久。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
