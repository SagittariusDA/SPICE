/* SPICE：静电纪元 — level spi-5: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['spi-5']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §3.5. The tier's boss: the ring of spi-3 slowed down by a charge that is pushed
 * over and pulled back. It needs R × C (spi-1), the threshold (spi-4) and the loop (spi-3). Par 4 parts / 1.1
 * mW: 47 k, 100 p and two inverters (913 µW, 11.7 µs). It unlocks CLKGEN, the clock of the processor tier: 12 µs, 240
 * gate delays of 50 ns. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, wave, series, E6 } = SPICE._lv;

  const an = { type: 'tran', step: 1.25e-6, stop: 50e-6, hmax: 0.25e-6 };
  const P = (r, c) => [comp('X1', 'INV', 340, 220), comp('X2', 'INV', 640, 220), comp('R1', 'R', 300, 430, r), comp('C1', 'C', 560, 430, c)];
  const ref = ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-X2.Y'];
  const PROBE = [{ type: 'C', id: 'CPROBE', a: 'CLK', b: '0', value: 2e-12 }];

  SPICE._levelDefs.push(level({
    id: 'spi-5', tier: 'spi', num: 5,
    title: '自己的时钟',
    goal: '造一个时钟：CLK 自己翻，一拍 12 µs（11–13 µs），高到 4.5 V 以上，低到 0.5 V 以下。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['CLK'], palette: ['INV', 'R', 'C'],
    sources: {}, analysis: an, loads: PROBE,
    layout: ioLayout([], [], ['CLK'], [220]),
    values: { R: series(E6, 10e3, 1e6), C: series(E6, 22e-12, 10e-9) }, defaults: { R: 10e3, C: 100e-12 },
    tests: wave(an, 'CLK', () => null).concat([
      { measure: 'period', of: 'CLK', expected: [11e-6, 13e-6] }, { measure: 'high', of: 'CLK', expected: [4.5, 5.2] }, { measure: 'low', of: 'CLK', expected: [-0.2, 0.5] }]),
    solution: circuit(P(47e3, 100e-12), ref),
    par: { parts: 4, power: 1.1e-3 },
    wrong: [
      { why: '只用一只反相器，电阻接回输入：停在 2.5 V', circuit: circuit([comp('X1', 'INV', 340, 220), comp('R1', 'R', 300, 430, 47e3), comp('C1', 'C', 560, 430, 100e-12)], ['X1.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-GND.P']) },
      { why: '电阻和电容换了位置：锁住不动', circuit: circuit(P(47e3, 100e-12), ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'C1.1-X1.A', 'C1.2-X1.Y', 'R1.1-X1.A', 'R1.2-X2.Y']) },
      { why: '电容另一头接了 GND：没人推那一把，停在 2.5 V', circuit: circuit(P(47e3, 100e-12), ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-GND.P']) },
      { why: 'R × C 小了一档：太快', circuit: circuit(P(33e3, 100e-12), ref) },
      { why: 'R × C 大了一档：太慢', circuit: circuit(P(68e3, 100e-12), ref) },
    ],
    unlocks: 'CLKGEN',
    listing: true,                        // passed: the printer's last page, listing.js
    hints: [
      '「停不下来的圈」加上电阻和接地的电容，要么太快，要么停住。电容刚过 2.5 V，圈一翻又把它放掉。试试把两只反相器排成一串：第二只的输出就是 CLK，总和第一只的输入同相。',
      '电容从 CLK 接回第一只反相器的输入：CLK 一翻，就把输入狠狠推过去一把，于是翻得干脆，不会停在半路。',
      '推过去以后，得有一个电阻把输入慢慢拉回来，等着翻下一次。它的另一头接哪里，才总是往反方向拉？一拍大约是 2.5 × R × C。',
      '沿着两只反相器看过去。第一只的输出和它自己的输入总想往相反方向走，适合隔着电阻把输入慢慢拉回来。',
      '先选 100 pF 的电容。把 12 µs 除以 2.5，再除以这个电容值。看看哪一档电阻离 48 kΩ 最近。',
      '两只 INV 串联，第二只输出接 CLK。第一只输入和输出之间接 47 kΩ，第一只输入和 CLK 之间接 100 pF。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
