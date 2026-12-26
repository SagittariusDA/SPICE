/* SPICE：静电纪元 — level gate-4: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-4']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-4', tier: 'gate', num: 4,
    title: '或非门',
    goal: 'Y = 非(A 或 B)：只有在 A=0 且 B=0 时 Y=1。没有或门，最多使用 3 个零件。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    // OR (unlocked by gate-3) is held back for this one level on purpose: with OR + NOT the level
    // would be "append a NOT" again (see gate-2). Without it NOR has to come from De Morgan's other
    // reading, 非(A 或 B) = 非A 且 非B. gate-3's fact prints only the first reading and says a second one
    // exists (v1.1: printing both gave this level's answer away one screen early). OR is back from gate-5 on.
    palette: ['NAND', 'NOT', 'AND'],
    // Three parts, no more. Without the limit, gate-3's OR (NOT, NOT, NAND) plus a NOT on the end
    // also scores cost 4 / delay 3, the full three stars, so the level was "append a NOT" again.
    // With the limit that detour no longer fits (nor does the 4-NAND NOR): the player has to see
    // that NAND followed by NOT is one AND, i.e. 非(A 或 B) = 非A 且 非B. Every 3-part NOR is
    // two inverters + AND (scratch search: 16 circuits with delay 3, 16 slower ones with delay 4).
    maxParts: 3,
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: (v.A | v.B) ? 0 : 1 }; }),
    solution: circuit([comp('X1', 'NOT', 320, 220), comp('X2', 'NOT', 320, 380), comp('X3', 'AND', 620, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']),
    wrong: [
      { why: '取反后用了与非门：这是或门，结果全反了',
        circuit: circuit([comp('X1', 'NOT', 320, 220), comp('X2', 'NOT', 320, 380), comp('X3', 'NAND', 620, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']) },
      { why: '用了与非门：只有一个探头报警时，绿灯也亮',
        circuit: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '只看了门口的探头，忘了通风口',
        circuit: circuit([comp('X1', 'NOT', 480, 220)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: 'NOR',
    hints: [
      '再仔细读一遍目标里的那句话：「只有在 A=0 且 B=0 时 Y=1」。你会发现这里面其实藏着一个“且”的关系。',
      '可以先照着「或门」那一关，用 NOT、NOT、NAND 搭出“或”，再接一个 NOT 取反。这样四个零件就能算出 Y，但控制盒只放得下 3 块，所以得省掉一块。',
      '在 NOT、NOT、NAND、NOT 这四个零件里，有两个连在一起的零件合起来正好就是零件栏里的另一块芯片。到底是哪两个？换掉它就是三星解法。',
      '给 A 和 B 各自接一个 NOT，再把这两路输出送进一个 AND，最后把输出接到 Y。只有两个探头都没有动静时，AND 才会收到两个 1 并点亮绿灯。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
