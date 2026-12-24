/* TEST FIXTURE, not part of the game (node build.js --fixtures → dist/SPICE-fixtures.html; tests/e2e-side.js).
 * The second side level under gate-1 (ids no real side level uses: s8, s9). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-1s9', tier: 'gate', num: 1.9, side: 9, parent: 'gate-1',
    title: '先取反再与非',
    goal: 'Y = (非 A) 与非 B：只有 A=0 且 B=1 时 Y=0。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND', 'NOT'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: (!v.A && v.B) ? 0 : 1 }; }),
    solution: circuit([comp('X1', 'NOT', 320, 220), comp('X2', 'NAND', 600, 300)],
      ['IN:A.P-X1.A', 'X1.Y-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: '什么都没连：灯 Y 悬空', circuit: circuit([], []) },
      { why: '少了非门：这是 A 与非 B',
        circuit: circuit([comp('X2', 'NAND', 600, 300)], ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '先看真值表：只有一行的 Y 是 0。与非门也只有一种输入会输出 0。',
      '与非门两个输入都是 1 才输出 0，而这里要的是 A=0、B=1 那一行。',
      '让与非门在 A=0、B=1 时看到两个 1：哪一个输入要先过一道非门？'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
