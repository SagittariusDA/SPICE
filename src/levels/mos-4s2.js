/* SPICE：静电纪元 — side level mos-4s2 (支线练习关 under mos-4, CONTRACT §13): two NMOS, each from the lamp to
 * GND, under one locked pull-up. Its text (client, brief, fact) is in text/side-mos.json. Helpers:
 * src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, wireList, ioLayout, level } = SPICE._lv;

  // The bridge from mos-4 to mos-5: two transistors on one lamp. Y must go dark when A=1 or when B=1, so each
  // switch gets its own NMOS, and each NMOS has its own path from Y to GND (side by side): whichever conducts
  // pulls Y to 0. The pull-up is locked (soldered into the lamp holder, as in mos-2), so every correct circuit
  // leaks in the three dark rows: par parts 2, transistors 2, staticRows 3. PMOS is the one distractor.
  // Function: 非(A 或 B), gate-4's function, built in switch mode. gate-4's step (gate mode: NAND then NOT is one
  // AND, i.e. 非A 且 非B) is not printed; mos-5's step (which network is series, which parallel) is not printed
  // either: no text here names series or parallel, and the two NMOS are never put in a row.
  SPICE._levelDefs.push(level({
    id: 'mos-4s2', tier: 'mos', num: 4.2, side: 2, parent: 'mos-4',
    title: '谁来都灭',
    goal: '门口 A 和楼梯口 B 只要有一处有人（值为 1），灯 Y 就灭；只有两处都没人时，Y 才亮。',
    mode: 'switch', rails: true,
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NMOS', 'PMOS'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    locked: [{ id: 'R0', type: 'R', x: 720, y: 170, value: 10000, locked: true }],
    lockedWires: wireList('lw', ['VDD.P-R0.1', 'R0.2-OUT:Y.P']),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A || v.B ? 0 : 1 }; }),
    solution: circuit([comp('M1', 'NMOS', 460, 430), comp('M2', 'NMOS', 640, 430)],
      ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P', 'M2.G-IN:B.P', 'M2.D-OUT:Y.P', 'M2.S-GND.P']),
    wrong: [
      { why: '只给 A 配了一只 N 管：楼梯口有人（A=0、B=1）时灯还亮着',
        circuit: circuit([comp('M1', 'NMOS', 460, 430)], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P']) },
      { why: '两只 N 管首尾相接排成一串：要两处都有人，灯才灭',
        circuit: circuit([comp('M1', 'NMOS', 460, 430), comp('M2', 'NMOS', 640, 430)],
          ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-M2.D', 'M2.G-IN:B.P', 'M2.S-GND.P']) },
      { why: 'B 那只 N 管的 S 接了开关 A：两处都有人时，A 的 1 和 GND 被接通（短路）',
        circuit: circuit([comp('M1', 'NMOS', 460, 430), comp('M2', 'NMOS', 640, 430)],
          ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P', 'M2.G-IN:B.P', 'M2.D-OUT:Y.P', 'M2.S-IN:A.P']) }
    ],
    unlocks: null,
    hints: [
      '那只电阻一直在把灯 Y 往 1 拉。先挑出要求 Y=0 的三行：包括 A=1 的两行，还有 A=0、B=1 的那一行。也就是说，A 和 B 里不管是哪一个为 1，都得能把灯拽灭。',
      '一只 N 管只能听自己栅极上的那一个开关。照着「N 管下拉」的接法放一只、栅极接 A，这样 A=1 的两行就对了；可 A=0、B=1 那一行灯还亮着，所以 B 也得有自己的一只管子。',
      '只用 2 个零件就能拿三颗星，因为电阻焊死了，灯灭的那三行谁也避不开那点漏电。负责 B 的那只管子导通时，不管 A 那只通不通，都得把 Y 拽到 0：那它的 D 和 S 各该接在哪个节点上？'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
