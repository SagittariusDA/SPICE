/* SPICE：静电纪元 — side level add-2s2 (支线练习, CONTRACT §13): read the FA's outputs as a count.
 * Three votes: T (at least two) is the FA's COUT; Q (all three, the count 11) is S 且 COUT, one AND.
 * Its text (client, brief, fact) is in the text pack, levels['add-2s2']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-2s2', tier: 'adder', num: 2.2, side: 2, parent: 'add-2',
    title: '全票',
    goal: 'A、B、C 三票，赞成记 1。全票灯 Q 要三票都赞成才亮；通过灯 T 至少两票赞成就亮。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['Q', 'T'],
    // FA and AND are what the practice needs; HA is the one distractor. No MAJ and no OR: with them the FA is not needed.
    palette: ['FA', 'AND', 'HA'],
    // Q (from the AND) sits above T (from COUT): the FA's S and COUT both run up to the AND without a crossing.
    layout: ioLayout(['A', 'B', 'C'], [150, 300, 450], ['Q', 'T'], [200, 420]),
    tests: truthTable(['A', 'B', 'C'], ['Q', 'T'], function (v) { const n = v.A + v.B + v.C; return { Q: n === 3 ? 1 : 0, T: n >= 2 ? 1 : 0 }; }),
    solution: circuit([comp('X1', 'FA', 400, 330), comp('X2', 'AND', 680, 200)], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'X1.S-X2.A', 'X1.COUT-X2.B', 'X2.Y-OUT:Q.P', 'X1.COUT-OUT:T.P'
    ]),
    wrong: [
      { why: 'Q 只接了 COUT：两票赞成时全票灯也亮了',
        circuit: circuit([comp('X1', 'FA', 400, 330)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'X1.COUT-OUT:Q.P', 'X1.COUT-OUT:T.P']) },
      { why: 'T 接了本位 S：S 只在单数票时亮，不是“至少两票”',
        circuit: circuit([comp('X1', 'FA', 400, 330), comp('X2', 'AND', 680, 200)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'X1.S-X2.A', 'X1.COUT-X2.B', 'X2.Y-OUT:Q.P', 'X1.S-OUT:T.P']) },
      { why: 'Q 只看了 A、B 两票，C 反对时也亮',
        circuit: circuit([comp('X1', 'FA', 400, 330), comp('X2', 'AND', 680, 200)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Q.P', 'X1.COUT-OUT:T.P']) }
    ],
    unlocks: null,
    hints: [
      '先用 FA 把三票加起来：COUT S 这两位就是赞成的票数，比如 2 票是 10，1 票是 01。',
      'T 要至少两票，就是票数为 10 或 11 的时候：这时 COUT 都是 1，T 直接接 COUT 就行。Q 只在 3 票时亮。',
      'Q 用三个开关自己算也能过关，延迟达标，能拿两颗星。票数 FA 已经算好了，读出来就行：再加一个门，2 个零件就能拿三颗星。',
      'A、B、C 分别接 FA 的 A、B、CIN。进位 COUT 直接接 T。再把 COUT 和本位 S 送进 AND，输出接全票灯 Q。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
