/* TEST FIXTURE, not part of the game (node build.js --fixtures → dist/SPICE-fixtures.html; tests/e2e-side.js).
 * A side level under mos-5, the last level of its tier: a gate-mode level in the switch-mode tier (§13 allows
 * it for the NAND practice), and the level after it on the main path belongs to the next tier. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-5s9', tier: 'mos', num: 5.9, side: 9, parent: 'mos-5',
    title: '试用与非门',
    goal: 'Y = 非(A 且 B)，用刚入库的与非门（NAND）。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A && v.B ? 0 : 1 }; }),
    solution: circuit([comp('X1', 'NAND', 500, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']),
    wrong: [
      { why: '什么都没连：灯 Y 悬空', circuit: circuit([], []) },
      { why: '只接了 A：空着的输入引脚按 0 算，灯一直亮',
        circuit: circuit([comp('X1', 'NAND', 500, 300)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '「CMOS 与非门」里用四只晶体管搭出来的电路，现在是一整块芯片。',
      '与非门有两个输入引脚和一个输出引脚。',
      '放一个与非门，想一想两个开关和灯各该接到它的哪个引脚。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
