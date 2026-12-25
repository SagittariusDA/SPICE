/* SPICE：静电纪元 — side level mos-4s1 (支线练习关 under mos-4, CONTRACT §13): a CMOS pair on a new job, two
 * inputs and no resistor. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js.
 * Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // mos-3s3's charging lamp (Y = 1 only when A=1, B=0) without the resistor that leaks while the lamp is lit.
  // mos-3s3's PMOS (S on A, G on B, D on Y) plus a resistor to GND passes with two stars (staticRows 1).
  // The texts stand on their own (v1.3): mos-3s3 is optional, so the goal states the function and hint 1 the leaky lamp.
  // Three stars: an NMOS takes the resistor's place, G on B, between Y and GND (staticRows 0).
  // No series or parallel pair: each path to Y holds one transistor (mos-5 teaches the pairs).
  SPICE._levelDefs.push(level({
    id: 'mos-4s1', tier: 'mos', num: 4.1, side: 1, parent: 'mos-4',
    title: '不漏电的充电灯',
    goal: '只有电池放上充电座（A=1）、还没充满（B=0）时 Y=1。想拿三颗星：别用电阻。',
    mode: 'switch', rails: true,
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NMOS', 'PMOS', 'R'],
    layout: ioLayout(['A', 'B'], [160, 400], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A && !v.B ? 1 : 0 }; }),
    solution: circuit([comp('M1', 'PMOS', 500, 200), comp('M2', 'NMOS', 500, 420)],
      ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.G-IN:B.P', 'M2.S-GND.P']),
    wrong: [
      { why: '照搬反相器，PMOS 的 S 接了 VDD：充电座上没电池时灯也亮',
        circuit: circuit([comp('M1', 'PMOS', 500, 200), comp('M2', 'NMOS', 500, 420)],
          ['M1.S-VDD.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.G-IN:B.P', 'M2.S-GND.P']) },
      { why: 'NMOS 的栅极接了 A：A=0、B=1 时 Y 悬空；A=1、B=0 时 P 管送来的 1 被 N 管直接接到地（短路）',
        circuit: circuit([comp('M1', 'PMOS', 500, 200), comp('M2', 'NMOS', 500, 420)],
          ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-GND.P']) },
      { why: '只有 PMOS，没有谁往下拉：电池充满（B=1）时 Y 悬空',
        circuit: circuit([comp('M1', 'PMOS', 500, 200)], ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '先搭一盏会漏电的：PMOS 的 S 接 A、栅极 G 接 B、D 接 Y，再用一只电阻把 Y 拉向 0。这样能过关，可电阻会漏电，只有两颗星。',
      '电阻在 A=1、B=0 那行漏电：P 管把 1 送到 Y，电阻另一头却是 0。三颗星的办法和反相器一样：换一只管子，让它只在该把 Y 拉低的时候导通。',
      '换上的管子接在 Y 和 GND 之间。哪几行它必须导通？哪一行它要是导通，就会和 P 管一起把 A 接到地？照着这些行，选好管子、接好栅极。',
      '两只管子的 G 都接 B，D 都接 Y。PMOS 的 S 接 A，NMOS 的 S 接地。充满时 B 为 1，灯就灭了。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
