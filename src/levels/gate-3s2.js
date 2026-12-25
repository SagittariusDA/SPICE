/* SPICE：静电纪元 — side level gate-3s2 (支线练习, CONTRACT §13): OR and AND together. An alarm that rings when
 * door A or window B is open, but only while the arm switch E is on. Read row by row it comes out as
 * (A 且 E) 或 (B 且 E): three parts, ★. Merging door and window first lets E guard once: OR then one AND, two parts,
 * ★★★ (the step hint 3 leaves). The goal says it in words, not as a formula, so it does not print that step.
 * Story text is in the text pack, levels['gate-3s2']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-3s2', tier: 'gate', num: 3.2, side: 2, parent: 'gate-3',
    title: '布防',
    goal: 'E=1 时，A、B 至少一个为 1，Y 就是 1；E=0 时 Y 总是 0。',
    mode: 'gate',
    inputs: ['A', 'B', 'E'], outputs: ['Y'],
    palette: ['OR', 'AND', 'NOT'],
    layout: ioLayout(['A', 'B', 'E'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'E'], ['Y'], function (v) { return { Y: (v.A | v.B) & v.E }; }),
    // par: 2 parts, cost 5, delay 4. Two ANDs and an OR: cost 7, delay 4, ★.
    solution: circuit([comp('X1', 'OR', 400, 220), comp('X2', 'AND', 680, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: '没管布防开关：E=0 时开门也响',
        circuit: circuit([comp('X1', 'OR', 400, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '只管了门：窗开着时不响',
        circuit: circuit([comp('X2', 'AND', 680, 300)], ['IN:A.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Y.P']) },
      { why: '三路全“或”在一起：只要打开布防开关，门窗关着也响',
        circuit: circuit([comp('X1', 'OR', 400, 220), comp('X2', 'OR', 680, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '把真值表分成两半看：E=0 的四行，Y 全是 0；E=1 的四行，Y 只看门 A 和窗 B。',
      '“E=1 且门开着”用一个与门，“E=1 且窗开着”再用一个，两路用或门合起来，就能过关。',
      '这样要 3 个零件，能拿两颗星；三星只要 2 个。两个与门都在等同一个 E：能不能只让 E 把一次关？',
      '把 A、B 接进 OR，输出和布防开关 E 一起接进 AND，最后接 Y。E 关着时，两个探头都点不亮灯。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
