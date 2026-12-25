/* SPICE：静电纪元 — side level gate-2s1 (支线练习, CONTRACT §13): meet the AND gate that gate-2 unlocks, used as a
 * gate in the plain sense: a permission switch E lets two signals through (E=1) or holds them at 0 (E=0).
 * Each lamp takes one AND; the one switch E feeds both (the step hint 3 leaves). Only E=1 lets a signal through:
 * a NOT on E (pass when E=0) would be gate-7's step, so neither the level nor its text goes there.
 * Story text is in the text pack, levels['gate-2s1']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-2s1', tier: 'gate', num: 2.1, side: 1, parent: 'gate-2',
    title: '放行',
    goal: 'Y = A 且 E，Z = B 且 E。E=0 时 Y、Z 都是 0；E=1 时 Y=A，Z=B。',
    mode: 'gate',
    inputs: ['A', 'B', 'E'], outputs: ['Y', 'Z'],
    palette: ['AND', 'NOT'],
    layout: ioLayout(['A', 'B', 'E'], [150, 300, 450], ['Y', 'Z'], [200, 400]),
    tests: truthTable(['A', 'B', 'E'], ['Y', 'Z'], function (v) { return { Y: v.A & v.E, Z: v.B & v.E }; }),
    // par: 2 parts, cost 4, delay 2.
    solution: circuit([comp('X1', 'AND', 480, 200), comp('X2', 'AND', 480, 400)],
      ['IN:A.P-X1.A', 'IN:E.P-X1.B', 'X1.Y-OUT:Y.P', 'IN:B.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Z.P']),
    wrong: [
      { why: 'A 直接接灯 Y：E=0 时 Y 也跟着 A',
        circuit: circuit([comp('X2', 'AND', 480, 400)],
          ['IN:A.P-OUT:Y.P', 'IN:B.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Z.P']) },
      { why: '第二个与门没接 E：空着的引脚按 0 算，Z 一直灭',
        circuit: circuit([comp('X1', 'AND', 480, 200), comp('X2', 'AND', 480, 400)],
          ['IN:A.P-X1.A', 'IN:E.P-X1.B', 'X1.Y-OUT:Y.P', 'IN:B.P-X2.A', 'X2.Y-OUT:Z.P']) },
      { why: 'A、B 进了同一个与门：Y 要等 A、B 都是 1 才亮，E 没管上',
        circuit: circuit([comp('X1', 'AND', 480, 200), comp('X2', 'AND', 480, 400)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'IN:B.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Z.P']) }
    ],
    unlocks: null,
    hints: [
      '与门 AND：两个输入都是 1 才输出 1。所以一个输入是 0 时它输出 0；是 1 时，它的输出和另一个输入一样。',
      '灯 Y 用一个与门：一个输入接开关 A，输出接灯 Y。灯 Z 也照样用一个与门，接开关 B。',
      '两个与门还各空着一个输入引脚，可放行开关 E 只有一个。两个与门都要听 E 的：怎么接？',
      '放两块 AND。第一块接 A 和 E，输出接 Y。第二块接 B 和 E，输出接 Z。把 E 一关，两盏灯就都灭了。'
    ],
    tutorial: [
      { text: '与门 AND：两个输入都是 1，才输出 1。E 是放行开关。先从零件栏放一个与门。', target: 'palette:AND', until: 'placed:AND' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
