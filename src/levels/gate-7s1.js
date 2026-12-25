/* SPICE：静电纪元 — side level gate-7s1 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // Meet MUX (unlocked by gate-7) as a switchable route: one switch S swaps two lines. Y is a plain MUX;
  // Z is a second MUX whose data inputs are swapped (B on the input marked 0, A on 1): 2 parts, cost 8,
  // delay 3. A NOT on S for the second MUX also passes, but costs one more (★). The swap is a routing
  // trick only: no majority, no adder bit.
  SPICE._levelDefs.push(level({
    id: 'gate-7s1', tier: 'gate', num: 7.1, side: 1, parent: 'gate-7',
    title: '换道',
    goal: 'S=0 时 Y=A、Z=B；S=1 时两路对调：Y=B、Z=A。',
    mode: 'gate',
    inputs: ['A', 'B', 'S'], outputs: ['Y', 'Z'],
    palette: ['MUX', 'NOT'],
    layout: ioLayout(['A', 'B', 'S'], [150, 300, 450], ['Y', 'Z'], [200, 420]),
    tests: truthTable(['A', 'B', 'S'], ['Y', 'Z'], function (v) {
      return { Y: v.S ? v.B : v.A, Z: v.S ? v.A : v.B };
    }),
    solution: circuit([comp('X1', 'MUX', 480, 200), comp('X2', 'MUX', 480, 420)], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P',
      'IN:B.P-X2.A', 'IN:A.P-X2.B', 'IN:S.P-X2.S', 'X2.Y-OUT:Z.P'
    ]),
    wrong: [
      { why: '两个选择器接得一模一样：Z 和 Y 总是同一路',
        circuit: circuit([comp('X1', 'MUX', 480, 200), comp('X2', 'MUX', 480, 420)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P',
          'IN:A.P-X2.A', 'IN:B.P-X2.B', 'IN:S.P-X2.S', 'X2.Y-OUT:Z.P'
        ]) },
      { why: '直接接线，没有选择器：S 拨了也不换道',
        circuit: circuit([], ['IN:A.P-OUT:Y.P', 'IN:B.P-OUT:Z.P']) },
      { why: '只接了 Y：灯 Z 悬空',
        circuit: circuit([comp('X1', 'MUX', 480, 200)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '先只管 Y：S=0 时 Y=A，S=1 时 Y=B，正是选择器干的事。Z 和 Y 正好反过来。',
      'Y 用一个 MUX：A 接标着 0 的输入，B 接标着 1 的输入，S 接选择端。Z 也用一个 MUX。',
      'Z 那个 MUX 加一个非门把 S 反过来，也能过关，可只有一颗星。2 个零件就能拿三颗星：S 照旧接选择端，Z 的 MUX 还能在别处动什么手脚？',
      '两块 MUX 共用 S。接 Y 的那块按 A、B 的顺序接，接 Z 的那块反过来，A 脚接 B，B 脚接 A。'
    ],
    tutorial: [
      { text: '新零件选择器 MUX：两个输入分别标着 0 和 1，选择端 S=0 时送出 0 号输入，S=1 时送出 1 号输入。', target: 'palette:MUX', until: 'placed:MUX' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
