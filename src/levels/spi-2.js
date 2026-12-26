/* SPICE：静电纪元 — level spi-2: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['spi-2']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §3.2. New idea: alternating current, and a capacitor that carries the load over
 * the gap between two crests. The radio on OUT is a resistor of the level (loads). Par 2 parts / 160 mW: one diode
 * and 68 nF (122 mW); a much larger capacitor also passes, but its first charge costs power. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, wave, series, E6 } = SPICE._lv;

  const an = { type: 'tran', step: 1e-6, stop: 40e-6, hmax: 0.2e-6 };
  const P = (c) => [comp('D1', 'D', 400, 300), comp('C1', 'C', 620, 420, c)];
  const ref = ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P', 'D1.K-C1.1', 'C1.2-GND.P'];

  SPICE._levelDefs.push(level({
    id: 'spi-2', tier: 'spi', num: 2,
    title: '滤掉嗡嗡声',
    goal: '线圈 AC 每 10 µs 在正负 9 V 之间来回一次。从第 3 µs 起，OUT 要稳稳留在 7–8.5 V 之间。',
    mode: 'analog', rails: 'gnd',
    inputs: ['AC'], outputs: ['OUT'], palette: ['R', 'D', 'C'],
    sources: { AC: { sin: [0, 9, 100e3] } }, analysis: an, plot: { min: -10, max: 10, also: ['AC'] },
    loadName: '备份板', loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }],
    layout: ioLayout(['AC'], [300], ['OUT'], [300]),
    values: { R: series(E6, 100, 10e3), C: series(E6, 1e-9, 1e-6) }, defaults: { R: 1e3, C: 10e-9 },
    tests: wave(an, 'OUT', (t) => (t >= 2.9e-6 ? [7, 8.5] : null)),
    solution: circuit(P(68e-9), ref),
    par: { parts: 2, power: 160e-3 },
    wrong: [
      { why: '只有二极管：波谷里没人供电，OUT 掉到 0', circuit: circuit(P(68e-9).slice(0, 1), ref.slice(0, 2)) },
      { why: '二极管放反了：OUT 是负的', circuit: circuit(P(68e-9), ['IN:AC.P-D1.K', 'D1.A-OUT:OUT.P', 'D1.A-C1.1', 'C1.2-GND.P']) },
      { why: '电容太小：两个波峰之间就放空了', circuit: circuit(P(10e-9), ref) },
      { why: '电容接在二极管前面：线圈自己晃，电容帮不上忙', circuit: circuit([comp('D1', 'D', 400, 300), comp('C1', 'C', 240, 420, 68e-9)], ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P', 'IN:AC.P-C1.1', 'C1.2-GND.P']) },
      { why: '用电阻代替二极管：正的负的都过来，平均是 0', circuit: circuit([comp('R1', 'R', 400, 200, 100), comp('C1', 'C', 620, 420, 68e-9)], ['IN:AC.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P']) },
    ],
    hints: [
      '线圈电压一会儿正、一会儿负。先用一只二极管，只放正的那一半过来。不过两个波峰之间没人供电，OUT 又会掉回 0。',
      '波峰过去以后，得有人接着给备份板供电：电容在波峰时把电存下来，到低谷时再放出来。它应该接在二极管后面，跨接在 OUT 和 GND 之间。',
      '电容掉下去的电压等于 电流 × 时间 ÷ C。备份板大概要吃 8 mA，两个波峰间隔 10 µs，OUT 最多只能掉 1.2 V，那么 C 至少要多大？太大了也会更费电。',
      '把二极管的 A 端接 AC，K 端接 OUT；再在 OUT 和地之间接一只 68 nF 的电容。波峰过去之后，电容就会继续给负载供电，电压不会掉到 0。',
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
