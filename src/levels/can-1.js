/* SPICE：静电纪元 — level can-1: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['can-1']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §2.1. The first level in volts (mode 'analog', CONTRACT §6): the tests are the lines
 * of the 打印纸, one per voltage of the battery, each with the band OUT has to stay in. A guided tutorial, like seq-1.
 * New idea: one current through two resistors, the voltage divides like the resistances. Par 2 parts / 1 mW: 20 k over
 * 10 k (925 µW); the step hint 3 leaves is the ratio. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, curve } = SPICE._lv;

  const an = { type: 'dc', sweep: 'BAT', from: 0, to: 9, step: 0.5 };
  const R = (a, b) => [comp('R1', 'R', 500, 190, a), comp('R2', 'R', 500, 410, b)];
  const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];

  SPICE._levelDefs.push(level({
    id: 'can-1', tier: 'can', num: 1,
    title: '分压器',
    goal: '电池 BAT 从 0 升到 9 V，OUT 始终是它的三分之一：9 V 时正好给 3 V 的灯用。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
    sources: { BAT: { dc: 9 } }, analysis: an,
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: [1e3, 2e3, 5e3, 10e3, 20e3, 50e3, 100e3] }, defaults: { R: 10e3 },
    tests: curve(an, 'OUT', (x) => [x / 3 - 0.05 - x / 90, x / 3 + 0.05 + x / 90]),
    solution: circuit(R(20e3, 10e3), ref),
    par: { parts: 2, power: 1e-3 },
    wrong: [
      { why: '只串了一个电阻：没有电流，就没有压降，OUT 和电池一样高', circuit: circuit(R(20e3, 10e3).slice(0, 1), ref.slice(0, 2)) },
      { why: '两个电阻放反了：OUT 拿到三分之二', circuit: circuit(R(10e3, 20e3), ref) },
      { why: '两个电阻一样大：OUT 拿到一半', circuit: circuit(R(10e3, 10e3), ref) },
      { why: '比例差了一档（5 : 2）：线从带子的下沿漏出去', circuit: circuit(R(5e3, 2e3), ref) },
      { why: '电池没接上：OUT 被电阻拉到 0 V', circuit: circuit(R(20e3, 10e3), ref.slice(1)) },
    ],
    hints: [
      '两个电阻从 BAT 串到 GND，流过它们的是同一股电流。电阻大的那个，两端的电压也大：电压按电阻分家。',
      'OUT 接在两个电阻相连的地方，量到的是接 GND 那个电阻两端的电压。点一下电阻，换一档数值，看铅笔线怎么动。',
      'OUT 只拿三分之一，剩下的电压都归接 BAT 的那个电阻。它该是另一个的几倍？比例对了，再看功率：电阻越大，电流越小。',
      'BAT 和 OUT 之间接 20 kΩ，OUT 和地之间接 10 kΩ。总共 30 kΩ，10 kΩ 那只分到三分之一的电压。电池到 9 V，灯上正好是 3 V。',
    ],
    tutorial: [
      { text: '这一层级不再只有 0 和 1：线上是真实的电压，几伏都行。', target: 'input:BAT', until: 'next' },
      { text: '打印纸上，一行是电池的一个电压。绿色的那一段是带子，OUT 要落在里面。', target: 'truth', until: 'next' },
      { text: '放一个电阻，让电流从电池流过来。', target: 'palette:R', until: 'placed:R' },
      { text: '电池 BAT 接到它圈出的引脚。', target: 'pin:R1.1', until: 'wire:IN:BAT.P-R1.1' },
      { text: '另一头接 OUT。电流没有去处，所以 OUT 和电池一样高。', target: 'pin:R1.2', until: 'wire:R1.2-OUT:OUT.P' },
      { text: '再放一个电阻，给电流一条回家的路。', target: 'palette:R', until: 'placed:R' },
      { text: '一头接第一个电阻和 OUT 相连的地方。', target: 'pin:R2.1', until: 'wire:R1.2-R2.1' },
      { text: '另一头接地 GND。', target: 'pin:R2.2', until: 'wire:R2.2-GND.P' },
      { text: '点一下圈出的电阻，换一档数值，看铅笔线往哪边走。', target: 'comp:R1', until: 'value:R1' },
      { text: '拖动扫描条，电池从 0 升到 9 V，板上的电压跟着变。', target: 'scan', until: 'scanned' },
      { text: '铅笔线全进了带子，就点「运行测试」。', target: 'run', until: 'ran' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
