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
    goal: '电池 BAT 从 0 升到 9 V 时，OUT 始终保持在它的三分之一，这样不接灯时，9 V 就能分出 3 V。',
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
      '两只电阻从 BAT 串联到 GND，流过它们的电流是一样的。阻值更大的那一只，两端的电压也更大，也就是说电压会按阻值大小分家。',
      'OUT 接在两只电阻相连的地方，量到的是接 GND 那只电阻两端的电压。你可以点一下电阻换个阻值，观察铅笔线怎么移动。',
      'OUT 只要三分之一，剩下的电压都归接 BAT 的那只电阻。那它应该是另一只的几倍呢？比例调对了再看功耗：电阻越大，白白流过的电流就越小。',
      '在 BAT 和 OUT 之间接一只 20 kΩ 电阻，在 OUT 和地之间接一只 10 kΩ 电阻。总阻值是 30 kΩ，10 kΩ 那只正好分到三分之一电压，电池到 9 V 时灯上刚好是 3 V。',
    ],
    tutorial: [
      { text: '到了这一层级，电路里不再只有 0 和 1：每根导线上的都是真实电压，几伏都可能出现。', target: 'input:BAT', until: 'next' },
      { text: '打印纸上的每一行代表一个电池电压。绿色那一段是合格带子，OUT 算出来必须落在里面。', target: 'truth', until: 'next' },
      { text: '先从零件栏放一个电阻到画布上，让电流从电池流过来。', target: 'palette:R', until: 'placed:R' },
      { text: '把电池 BAT 接到这个电阻圈出来的引脚上。', target: 'pin:R1.1', until: 'wire:IN:BAT.P-R1.1' },
      { text: '再把电阻的另一头接到 OUT 上。现在电流没有去处，所以 OUT 和电池电压一样高。', target: 'pin:R1.2', until: 'wire:R1.2-OUT:OUT.P' },
      { text: '再放第二个电阻到画布上，给电流留一条流回地线的路。', target: 'palette:R', until: 'placed:R' },
      { text: '把它的一头接到第一个电阻和 OUT 相连的那个节点上。', target: 'pin:R2.1', until: 'wire:R1.2-R2.1' },
      { text: '再把它的另一头接到地 GND 上。', target: 'pin:R2.2', until: 'wire:R2.2-GND.P' },
      { text: '点一下圈出来的电阻，换一档阻值看看，观察打印纸上的铅笔线往哪边移动。', target: 'comp:R1', until: 'value:R1' },
      { text: '拖动扫描条让电池从 0 升到 9 V，画板上的电压数值就会跟着一起变化。', target: 'scan', until: 'scanned' },
      { text: '只要铅笔线整条都落进了绿色带子里，就可以点「运行测试」了。', target: 'run', until: 'ran' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
