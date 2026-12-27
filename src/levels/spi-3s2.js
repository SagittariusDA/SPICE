/* SPICE — spi-3s2 · 快一班车 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 3e-8, stop: 0.0000012, hmax: 6e-9 };
  const parts = [comp('X1', 'INV', 250, 200), comp('X2', 'INV', 500, 200), comp('X3', 'INV', 710, 390)];
  const wires = ['X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-X1.A', 'X3.Y-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-3s2', tier: 'spi', num: 3.2, parent: 'spi-3', side: 2,
    title: '快一班车',
    goal: '无外部输入。让 OUT 自己振荡，周期 0.27 到 0.33 µs，最高不低于 4.5 V，最低不超过 0.5 V。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['OUT'], palette: ['INV'],
    sources: {  }, analysis: an,
    loads: [{ type: 'C', id: 'CPROBE', a: 'OUT', b: '0', value: 2e-12 }],
    plot: { min: 0, max: 5 },
    layout: ioLayout([], [], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: wave(an, 'OUT', t => null).concat([{ measure: 'period', of: 'OUT', expected: [2.7e-7, 3.3e-7] }, { measure: 'high', of: 'OUT', expected: [4.5, 5.3] }, { measure: 'low', of: 'OUT', expected: [-0.3, 0.5] }]),
    solution: circuit(parts, wires),
    par: { parts: 3, power: 0.0065 },
    wrong: [
      { why: '首尾相抵，变成锁存器', circuit: circuit([comp('X1', 'INV', 250, 200), comp('X2', 'INV', 500, 200)], ['X1.Y-X2.A', 'X2.Y-X1.A', 'X2.Y-OUT:OUT.P']) },
      { why: '自环到达中间电压', circuit: circuit([comp('X3', 'INV', 710, 390)], ['X3.Y-X3.A', 'X3.Y-OUT:OUT.P']) }
    ],
    hints: [
      '回头看看主线「停不下来的圈」里的那个环，算一算一圈里每一级反相器各分去了多少时间。',
      '只靠一级反相器，它只能把自己卡在中间电压。多串几级上去，信号就有时间一路跑到另一头。',
      '想一想：要是同一个边沿绕完一圈回来，正好能维持原本的值，那整条环就有可能安静下来不动。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
