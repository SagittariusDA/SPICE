/* SPICE：静电纪元 — level mos-5: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['mos-5']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-5', tier: 'mos', num: 5,
    title: 'CMOS 与非门',
    goal: 'Y = 非(A 且 B)：只有在 A=1 且 B=1 时 Y=0。最多使用 8 个零件。',
    mode: 'switch', rails: true,
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NMOS', 'PMOS'],
    maxParts: 8,
    // A feeds the left PMOS and the lower NMOS, B the right PMOS and the upper NMOS. Every gate faces
    // left, so the right PMOS's gate sits inside the loop VDD-M1-Y-M2 and some wire must cross into it.
    // No tidy layout (no wire under a part or over a pin) does with fewer than two crossings; this
    // reference has exactly two, both close to right angles.
    layout: ioLayout(['A', 'B'], [180, 330], ['Y'], [255]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A && v.B ? 0 : 1 }; }),
    solution: circuit([
      comp('M1', 'PMOS', 300, 180), comp('M2', 'PMOS', 560, 180),
      comp('M3', 'NMOS', 560, 330), comp('M4', 'NMOS', 560, 450)
    ], [
      'VDD.P-M1.S', 'VDD.P-M2.S', 'IN:A.P-M1.G', 'IN:A.P-M4.G',
      'M1.D-M2.D', 'M2.D-M3.D', 'M3.D-OUT:Y.P', 'IN:B.P-M3.G',
      'M3.G-M2.G', 'M3.S-M4.D', 'M4.S-GND.P'
    ]),
    wrong: [
      { why: '两只 NMOS 并联了：A、B 一个 0、一个 1 时，导通的 PMOS 和 NMOS 把电源和地接通（短路）',
        circuit: circuit([
          comp('M1', 'PMOS', 300, 180), comp('M2', 'PMOS', 560, 180),
          comp('M3', 'NMOS', 300, 420), comp('M4', 'NMOS', 560, 420)
        ], [
          'VDD.P-M1.S', 'VDD.P-M2.S', 'IN:A.P-M1.G', 'IN:B.P-M2.G', 'M1.D-M2.D', 'M2.D-OUT:Y.P',
          'M3.D-M1.D', 'M4.D-M2.D', 'IN:A.P-M3.G', 'IN:B.P-M4.G', 'M3.S-GND.P', 'M4.S-GND.P'
        ]) },
      { why: 'PMOS 串联、NMOS 并联：这是或非门，A、B 一个 0、一个 1 时 Y 就成了 0',
        circuit: circuit([
          comp('M1', 'PMOS', 560, 140), comp('M2', 'PMOS', 560, 260),
          comp('M3', 'NMOS', 300, 440), comp('M4', 'NMOS', 560, 440)
        ], [
          'M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-M2.S', 'M2.G-IN:B.P', 'M2.D-OUT:Y.P',
          'M3.D-M2.D', 'M4.D-M2.D', 'M3.G-IN:A.P', 'M4.G-IN:B.P', 'M3.S-GND.P', 'M4.S-GND.P'
        ]) },
      { why: '只接了 PMOS，没有 NMOS 往下拉：A、B 都是 1 时 Y 悬空',
        circuit: circuit([comp('M1', 'PMOS', 300, 180), comp('M2', 'PMOS', 560, 180)],
          ['VDD.P-M1.S', 'VDD.P-M2.S', 'IN:A.P-M1.G', 'IN:B.P-M2.G', 'M1.D-M2.D', 'M2.D-OUT:Y.P']) },
      { why: '两只 PMOS 的栅极都接了 A：A=1、B=0 时没有管子把 Y 接到 VDD，Y 悬空',
        circuit: circuit([
          comp('M1', 'PMOS', 300, 180), comp('M2', 'PMOS', 560, 180),
          comp('M3', 'NMOS', 560, 330), comp('M4', 'NMOS', 560, 450)
        ], [
          'VDD.P-M1.S', 'VDD.P-M2.S', 'IN:A.P-M1.G', 'IN:A.P-M4.G',
          'M1.D-M2.D', 'M2.D-M3.D', 'M3.D-OUT:Y.P', 'IN:B.P-M3.G',
          'M1.G-M2.G', 'M3.S-M4.D', 'M4.S-GND.P'
        ]) }
    ],
    unlocks: 'NAND',
    hints: [
      '可以分成上下两半来想：真值表里只有一行要把 Y 接到 GND，那是 NMOS 负责的；其余三行要把 Y 接到 VDD，那是 PMOS 负责的。',
      '两只管子排成纵队、首尾相接叫串联，两只都导通整条路才通，效果像“且”。两只并肩站、两头分别接在一起叫并联，任一只导通就通，效果像“或”。接 GND 和接 VDD 各该用哪种？',
      '只用 4 只管子就能拿三颗星：每路各两只，栅极一只接 A、一只接 B。A=1、B=0 时两路各有一只通、一只断，但这时 Y 必须接到 VDD 不能接到 GND。那么哪一路排纵队，哪一路并肩站？',
      '先只盯着接地的那一路来看。输入拨成 10 时，虽然接 A 的管子导通了，接 B 的管子还是得拦住电流不让它接地。输入换成 01 时也得这样。',
      '把两只 NMOS 串联在 Y 和 GND 之间，这样只有两个都是 1 才会接地。然后再去试 01 和 10，在这两种情况下，都得有一条单独的通路把 Y 拉到 VDD。',
      '两只 PMOS 并联在 VDD 和 Y 之间，两只 NMOS 串联在 Y 和 GND 之间，每组栅极分别接 A、B。N1 是两只 NMOS 之间的节点。只有 A、B 都是 1 时，Y 才接地变成 0。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
