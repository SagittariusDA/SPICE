/* SPICE：静电纪元 — side level gate-7s2 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // MUX plus an enable: S picks A or B, and E must be 1 for anything to reach Y. Gating both data lines
  // before the MUX passes with ★ (two ANDs, cost 8); ★★★ gates once, after the MUX (cost 6, delay 5).
  // The MUX's select is always the switch S: no computed select (gate-8's MUX pass is MUX(A, C, A⊕B)),
  // no majority, no three-input gate built from two-input parts (gate-8's step).
  SPICE._levelDefs.push(level({
    id: 'gate-7s2', tier: 'gate', num: 7.2, side: 2, parent: 'gate-7',
    title: '发射开关',
    goal: 'S=0 时送出 A，S=1 时送出 B；但只有 E=1 时才送得到 Y，E=0 时 Y=0。',
    mode: 'gate',
    inputs: ['A', 'B', 'S', 'E'], outputs: ['Y'],
    palette: ['MUX', 'AND', 'OR'],
    layout: ioLayout(['A', 'B', 'S', 'E'], [120, 240, 360, 480], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'S', 'E'], ['Y'], function (v) { return { Y: v.E ? (v.S ? v.B : v.A) : 0 }; }),
    solution: circuit([comp('X1', 'MUX', 400, 230), comp('X2', 'AND', 700, 300)], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '只接了选择器：发射开关 E 关着也照样发',
        circuit: circuit([comp('X1', 'MUX', 400, 230)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P']) },
      { why: '最后用了或门：E=1 时一直在发',
        circuit: circuit([comp('X1', 'MUX', 400, 230), comp('X2', 'OR', 700, 300)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Y.P'
        ]) },
      { why: '只管住了 A 那一路：S=1 时 E 关着也在发 B',
        circuit: circuit([comp('X1', 'AND', 260, 160), comp('X2', 'MUX', 520, 280)], [
          'IN:A.P-X1.A', 'IN:E.P-X1.B', 'X1.Y-X2.A', 'IN:B.P-X2.B', 'IN:S.P-X2.S', 'X2.Y-OUT:Y.P'
        ]) }
    ],
    unlocks: null,
    hints: [
      '先不管 E：S 选 A 还是 B，一个 MUX 就够。再看 E：E=0 时，不管别的开关怎么拨，Y 都必须是 0。',
      '让 E 管住信号要一个“且”：E=1 并且信号是 1，Y 才是 1。A、B 两路各用一个与门管住，再送进 MUX，就能过关。',
      '两个与门能过关，延迟达标，能拿两颗星；2 个零件就能拿三颗星。E=0 时，不管 S 选中了谁，送出去的都得是 0：一个与门守在哪里就够了？',
      'MUX 的 A、B、S 分别接同名开关。把选出的那一路和 E 接进 AND，输出接 Y。E 关着，哪一路也发不出去。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
