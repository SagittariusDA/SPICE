/* TEST FIXTURE, not part of the game (node build.js --fixtures → dist/SPICE-fixtures.html; tests/e2e-side.js).
 * A side level (支线练习关, docs/CONTRACT.md §13) under gate-1, with an id no real side level uses (s8). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, not1 } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-1s8', tier: 'gate', num: 1.8, side: 8, parent: 'gate-1',
    title: '试用非门',
    goal: 'Y = 非 A，用刚入库的非门（NOT）。',
    mode: 'gate',
    inputs: ['A'], outputs: ['Y'],
    palette: ['NOT', 'NAND'],
    layout: ioLayout(['A'], [300], ['Y'], [300]),
    tests: truthTable(['A'], ['Y'], not1),
    solution: circuit([comp('X1', 'NOT', 480, 300)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']),
    wrong: [
      { why: '什么都没连：灯 Y 悬空', circuit: circuit([], []) },
      { why: 'A 直接连到 Y：没有取反', circuit: circuit([], ['IN:A.P-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '非门只有一个输入引脚：输入是 1 时输出 0，输入是 0 时输出 1。',
      '零件栏里有现成的非门，这一关不用拿与非门把它拼出来。',
      '放一个非门，想一想它的输入引脚和输出引脚各该接到哪里。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
