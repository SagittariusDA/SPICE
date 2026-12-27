/* SPICE — spi-3s1 · 蓝灯数齿 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, wave } = SPICE._lv;
  const an = { type: 'tran', step: 5e-7, stop: 0.00002, hmax: 3e-8 };
  const parts = [comp('X1', 'INV', 500, 300)];
  const wires = ['IN:IN.P-X1.A', 'X1.Y-OUT:OUT.P'];
  SPICE._levelDefs.push(level({
    id: 'spi-3s1', tier: 'spi', num: 3.1, parent: 'spi-3', side: 1,
    title: '蓝灯数齿',
    goal: 'IN 围绕 2.5 V 摆动，周期 10 µs。1 µs 后，IN 低于 1.5 V 时 OUT 至少 4.5 V，高于 3.5 V 时最多 0.5 V。',
    mode: 'analog', rails: true,
    inputs: ['IN'], outputs: ['OUT'], palette: ['INV'],
    sources: { IN: { sin: [2.5, 2.4, 100000] } }, analysis: an,
    loads: [{ type: 'C', id: 'CPROBE', a: 'OUT', b: '0', value: 2e-12 }],
    plot: { min: 0, max: 5, also: ['IN'] },
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: {  }, defaults: {  },
    tests: wave(an, 'OUT', t => t < 0.99e-6 ? null : Math.sin(2 * Math.PI * 1e5 * t) < -1 / 2.4 ? [4.5, 5.1] : Math.sin(2 * Math.PI * 1e5 * t) > 1 / 2.4 ? [-0.1, 0.5] : null),
    solution: circuit(parts, wires),
    par: { parts: 1, power: 0.00038 },
    wrong: [
      { why: '把输入直接拿来计数', circuit: circuit([], ['IN:IN.P-OUT:OUT.P']) },
      { why: '反相器只听自己的回声', circuit: circuit(parts, ['X1.Y-X1.A', 'X1.Y-OUT:OUT.P']) }
    ],
    hints: [
      '先把输入波形的一圈分成高低两段，找清楚蓝灯应该亮起来的那半圈。',
      '反相器在翻转门限附近非常敏感。哪怕输入电压只挪动了一点点，输出可能就已经跳到另一头去了。',
      '这一关外面已经有人在送节拍信号了。想一想，还用不用把末端的输出再绕回去接给开头？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
