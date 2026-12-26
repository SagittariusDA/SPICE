/* SPICE：静电纪元 — side level mos-5s2 (支线练习关 under mos-5, CONTRACT §13): two NAND chips, one feeding
 * the other. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // Y = 0 only when someone is at the door (C=1) and the two-part password (A, B) is incomplete:
  // Y = 与非(与非(A, B), C). Two chips, cost 2, delay 2. No input pair is tied together and nothing is inverted
  // on its way into a NAND, so it builds neither NOT (gate-1), AND (gate-2), OR (gate-3) nor NOR (gate-4), and
  // the function (A 且 B, or C=0) is no main level's. A third, idle chip still passes, with one star.
  SPICE._levelDefs.push(level({
    id: 'mos-5s2', tier: 'mos', num: 5.2, side: 2, parent: 'mos-5',
    title: '暗号不全',
    goal: '只有门口有人（C=1）且暗号不全（A、B 不都是 1）时 Y=0，其余时候 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['Y'],
    palette: ['NAND'],
    layout: ioLayout(['A', 'B', 'C'], [160, 300, 440], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C'], ['Y'], function (v) { return { Y: v.C && !(v.A && v.B) ? 0 : 1 }; }),
    solution: circuit([comp('X1', 'NAND', 360, 230), comp('X2', 'NAND', 640, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: '一块与非门接了 A、B，没管门口的 C：没人时灯也灭',
        circuit: circuit([comp('X1', 'NAND', 480, 230)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '第二块接了开关 A 和 C，第一块悬在一边：B=1 时暗号还是不全，灯却亮着',
        circuit: circuit([comp('X1', 'NAND', 360, 230), comp('X2', 'NAND', 640, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P']) },
      { why: '先算 与非(B, C)，再和 A 与非：A=1、B=1、C=1 时灯灭了',
        circuit: circuit([comp('X1', 'NAND', 360, 370), comp('X2', 'NAND', 640, 300)],
          ['IN:B.P-X1.A', 'IN:C.P-X1.B', 'X1.Y-X2.B', 'IN:A.P-X2.A', 'X2.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '先把真值表里 Y=0 的三行挑出来看看，它们的 C 都是 1，而 A 和 B 都不是全 1。这样看来，Y 本身也像一块与非门：得有两个条件同时成立，它才输出 0。',
      '只用两块与非门就够拿三颗星。输出 Y 那一块与非门的一个输入直接接 C；另一个输入则必须在暗号不全时为 1，在暗号全对时为 0。',
      '开关 A 和 B 单独接上去都不符合要求，因为我们需要的这个中间信号在电路里还不存在。你想一想，它应该从哪儿产生出来呢？'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
