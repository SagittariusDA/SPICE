/* SPICE：静电纪元 — side level gate-5s3 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // The "detector" of gate-5's three-star circuit, practised on its own: a NAND outputs 0 on exactly one row,
  // the row where both its inputs are 1. To catch the row A=1, B=0, B goes through a NOT first:
  // Y = 与非(A, 非B), cost 2, delay 2 (NAND(A, NAND(B, B)) is the same cost and delay). gate-6, gate-7 and
  // gate-8 build their three-star circuits from such detectors; this level practises one detector and prints
  // none of their steps: no both-0 detector (gate-6), no select switch S (gate-7), no collector of three (gate-8).
  // XOR, gate-5's unlock, is not on offer: the practice is the home's three-star idea, not the part.
  SPICE._levelDefs.push(level({
    id: 'gate-5s3', tier: 'gate', num: 5.3, side: 3, parent: 'gate-5',
    title: '只认一行',
    goal: '只有 A=1、B=0 那一行，灯 Y 灭；其余三行，灯 Y 都亮着。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND', 'NOT'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A && !v.B ? 0 : 1 }; }),
    solution: circuit([comp('X1', 'NOT', 330, 380), comp('X2', 'NAND', 600, 300)],
      ['IN:B.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: 'A、B 直接进与非门：灭的是 A=1、B=1 那一行',
        circuit: circuit([comp('X2', 'NAND', 600, 300)], ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Y.P']) },
      { why: '非门接在了 A 上：灭的是 A=0、B=1 那一行',
        circuit: circuit([comp('X1', 'NOT', 330, 220), comp('X2', 'NAND', 600, 300)],
          ['IN:A.P-X1.A', 'X1.Y-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Y.P']) },
      { why: '非门接在与非门后面：只有 A=1、B=1 那一行亮',
        circuit: circuit([comp('X1', 'NOT', 760, 300), comp('X2', 'NAND', 600, 300)],
          ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-X1.A', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '与非门只在两个输入都是 1 时输出 0，其余三行都输出 1。只在一行输出 0 的与非门，就是一个“探测器”：Y 正好要这样一个。',
      'A、B 直接接进与非门，它守的是 A=1、B=1 那一行，不是你要的那一行。要换一行，得先改一改送进去的信号。',
      '2 个零件就能拿三颗星。A=1、B=0 那一行，与非门的两个输入都得是 1：A 已经是 1 了，哪个开关不够格？零件栏里还剩什么能帮它？',
      '先用 NOT 把 B 翻过来，再和 A 一起接进 NAND，输出接 Y。只有 A 为 1、B 为 0 时，灯才会灭。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
