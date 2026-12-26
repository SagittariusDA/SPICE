/* SPICE：静电纪元 — level gate-2: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-2', tier: 'gate', num: 2,
    title: '与门',
    goal: 'Y = A 且 B：只有 A=1 且 B=1 时 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND', 'NOT'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A & v.B }; }),
    solution: circuit([comp('X1', 'NAND', 400, 300), comp('X2', 'NOT', 640, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: '只有一个与非门：结果正好反了',
        circuit: circuit([comp('X1', 'NAND', 400, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '先取反再与非：这是或门',
        circuit: circuit([comp('X1', 'NOT', 300, 220), comp('X2', 'NOT', 300, 380), comp('X3', 'NAND', 600, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']) },
      { why: '两个非门的输出接到了同一盏灯上：两路信号打架',
        circuit: circuit([comp('X1', 'NOT', 400, 220), comp('X2', 'NOT', 400, 380)],
          ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-OUT:Y.P', 'X2.Y-OUT:Y.P']) },
      { why: '钥匙 B 没接上：空着的输入按 0 算，两把钥匙都插上门也不开',
        circuit: circuit([comp('X1', 'NAND', 400, 300), comp('X2', 'NOT', 640, 300)],
          ['IN:A.P-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:Y.P']) }
    ],
    unlocks: 'AND',
    hints: [
      '与非其实就是先做一次“与”，再做一次“非”。多出来的那一次“非”，你想想该怎么抵消掉？',
      '再做一次“非”就能把上一次抵消掉，两次“非”等于没有“非”，就像数学里的负负得正。零件栏里刚好有一个非门（NOT）。',
      '把两把钥匙 A 和 B 都接进与非门，再直接接到 Y，真值表四行结果全都反了。那这个非门应该接在什么位置，才能把四行一起扳回来？',
      '先把 A 和 B 接到 NAND 的两个输入上，再把 NAND 的输出接到 NOT 的输入，最后把 NOT 的输出接到 Y。这样只有两个开关都为 1 时，灯才会亮。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
