/* SPICE：静电纪元 — level gate-3: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-3', tier: 'gate', num: 3,
    title: '或门',
    goal: 'Y = A 或 B：A 和 B 至少有一个为 1 时 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND', 'NOT', 'AND'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A | v.B }; }),
    solution: circuit([comp('X1', 'NOT', 320, 220), comp('X2', 'NOT', 320, 380), comp('X3', 'NAND', 620, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']),
    wrong: [
      { why: '只用了与非门：A、B 都是 0 时铃也响',
        circuit: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '用了与门：要两边同时看到闪电才响',
        circuit: circuit([comp('X1', 'AND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '取反后用了与门：这是或非门，结果全反了',
        circuit: circuit([comp('X1', 'NOT', 320, 220), comp('X2', 'NOT', 320, 380), comp('X3', 'AND', 620, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']) }
    ],
    unlocks: 'OR',
    // Hint 1 only turns the question round (when does the bell stay silent?). Hint 2 names De Morgan;
    // building it literally (NOT, NOT, AND, then NOT) already passes with one star. Hint 3 (r4-hints, deepened
    // in its repair round, NP-3) says three parts are enough for three stars and asks how to save one: the
    // player finds that the AND and the NOT after it are one NAND (the 3-star circuit). It no longer says that
    // two connected parts fit in one chip: finding that is the step (gate-4's hint 3 then names it).
    hints: [
      '直接去想“什么时候该响”，要考虑好几种情况，有点乱。不如反过来想：集合铃在什么情况下不会响？你会发现只有一种。',
      '集合铃不响就是 非A 且 非B，反过来铃响就是 非(非A 且 非B)，这就是德·摩根定律。先照着这个式子搭出来，就可以过关了。',
      '如果照着 非(非A 且 非B) 直接搭，需要 NOT、NOT、AND、NOT 一共四个零件，只能拿一颗星。三星解法只要三个零件，想想怎么省掉一块？',
      '让 A 和 B 各自先经过一个 NOT，再把这两路输出接进同一个 NAND，最后输出到 Y。这样只有 A 和 B 都是 0 的时候，NAND 才会收到两个 1。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
