/* SPICE：静电纪元 — level spi-1: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['spi-1']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §3.1. The first level of the tier: the lines of the 打印纸 are moments now, one
 * every 2 µs from the moment the power comes on (every capacitor is empty then). A guided tutorial, like can-1.
 * New part: C. New idea: a voltage takes time, R × C. Par 2 parts / 200 µW: 47 k and 330 p (191 µW); the step hint 3
 * leaves is the size of R × C. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, wave, series, E6 } = SPICE._lv;

  const an = { type: 'tran', step: 2e-6, stop: 40e-6, hmax: 0.4e-6 };
  const P = (r, c) => [comp('R1', 'R', 400, 200, r), comp('C1', 'C', 620, 410, c)];
  const ref = ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P'];
  const half = (t, h) => 5 * (1 - Math.pow(2, -t / h));       // charging from 0 to 5 V, half-way after h

  SPICE._levelDefs.push(level({
    id: 'spi-1', tier: 'spi', num: 1,
    title: '充电要时间',
    goal: '0 时刻 IN 从 0 跳到 5 V。OUT 要慢慢爬上去，大约 10 µs 时过一半（2.5 V）。',
    mode: 'analog', rails: 'gnd',
    inputs: ['IN'], outputs: ['OUT'], palette: ['R', 'C'], plot: { min: 0, max: 5, also: ['IN'] },
    sources: { IN: { pulse: [0, 5, 0, 10e-9] } }, analysis: an,
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { R: series(E6, 1e3, 100e3), C: series(E6, 100e-12, 100e-9) }, defaults: { R: 10e3, C: 10e-9 }, fresh: 'C',
    tests: wave(an, 'OUT', (t) => (t === 0 ? [-0.05, 0.05] : [half(t, 12e-6), Math.min(5.05, half(t, 8.5e-6))])),
    solution: circuit(P(47e3, 330e-12), ref),
    par: { parts: 2, power: 200e-6 },
    wrong: [
      { why: '没有电容：OUT 立刻跟着跳到 5 V', circuit: circuit(P(10e3, 1e-9).slice(0, 1), ref.slice(0, 2)) },
      { why: '电容大了十倍：40 µs 过去还没爬到一半', circuit: circuit(P(10e3, 15e-9), ref) },
      { why: 'R 和 C 换了位置：OUT 先跳到 5 V，再往下掉', circuit: circuit([comp('C1', 'C', 400, 200, 1.5e-9), comp('R1', 'R', 620, 410, 10e3)], ['IN:IN.P-C1.1', 'C1.2-OUT:OUT.P', 'C1.2-R1.1', 'R1.2-GND.P']) },
      { why: 'R × C 小了一档（10 µs）：爬得太快', circuit: circuit(P(10e3, 1e-9), ref) },
    ],
    hints: [
      '电容像一只水桶：灌进电流，电压才慢慢升上来。电阻像水管，越大流得越慢。',
      'IN 经过电阻通到 OUT，电容从 OUT 接到 GND。充到一半大约要 0.7 × R × C 这么久，电阻和电容谁大一倍，时间就长一倍。',
      '10 kΩ 配 1 nF，0.7 × R × C 是 7 µs，还不够 10 µs。R × C 该是多少？凑得出来的搭配有好几对，电容越小，充一次电越省。',
      'IN 经过 47 kΩ 的电阻接到 OUT，再从 OUT 接一只 330 pF 的电容到地。看波形爬到 2.5 V 的位置，约在 10.8 µs。',
    ],
    tutorial: [
      { text: '这一层级，打印纸上往后走的是时间：从通电那一刻起，一行比一行晚。', target: 'truth', until: 'next' },
      { text: '放一个电阻，让电流慢慢流。', target: 'palette:R', until: 'placed:R' },
      { text: 'IN 接到它圈出的引脚。', target: 'pin:R1.1', until: 'wire:IN:IN.P-R1.1' },
      { text: '另一头接 OUT。现在 OUT 立刻跟着 IN 跳。', target: 'pin:R1.2', until: 'wire:R1.2-OUT:OUT.P' },
      { text: '新零件：电容。灌进电流，它的电压才慢慢升。', target: 'palette:C', until: 'placed:C' },
      { text: '一头接电阻和 OUT 相连的地方。', target: 'pin:C1.1', until: 'wire:R1.2-C1.1' },
      { text: '另一头接地 GND。', target: 'pin:C1.2', until: 'wire:C1.2-GND.P' },
      { text: '点一下电容，换几档容量，看铅笔线变陡还是变平。', target: 'comp:C1', until: 'value:C1' },
      { text: '按播放：时间慢慢走，看电流怎么灌进电容。', target: 'scan', until: 'scanned' },
      { text: '铅笔线全进了带子，就点「运行测试」。', target: 'run', until: 'ran' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
