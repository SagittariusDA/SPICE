/* SPICE：静电纪元 — side level gate-3s1 (支线练习, CONTRACT §13): meet the OR gate that gate-3 unlocks. Three
 * sentries, one bell: Y = A 或 B 或 C from two ORs. The second OR takes the first OR's output and C (the step
 * hint 3 leaves). Story text is in the text pack, levels['gate-3s1']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-3s1', tier: 'gate', num: 3.1, side: 1, parent: 'gate-3',
    title: '三个哨兵',
    goal: 'Y = A 或 B 或 C：至少一个为 1 时 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['Y'],
    palette: ['OR', 'AND'],
    layout: ioLayout(['A', 'B', 'C'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C'], ['Y'], function (v) { return { Y: v.A | v.B | v.C }; }),
    // par: 2 parts, cost 6, delay 4.
    solution: circuit([comp('X1', 'OR', 400, 220), comp('X2', 'OR', 680, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P']),
    wrong: [
      { why: '北边的哨兵 C 没接上：只有他看到闪电时，铃不响',
        circuit: circuit([comp('X1', 'OR', 400, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '用了与门：要三个哨兵都看到闪电才响',
        circuit: circuit([comp('X1', 'AND', 400, 220), comp('X2', 'AND', 680, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P']) },
      { why: 'C 直接接到铃上：它和或门的输出接在了一起，两路信号打架',
        circuit: circuit([comp('X1', 'OR', 400, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'IN:C.P-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '或门 OR：至少一个输入是 1，就输出 1。可它只有两个输入，哨兵却有三个。',
      '一块或门输出 1，就说明它的两个输入里至少有一个是 1。它的输出也是一个信号，可以再接进别的零件。',
      '两块或门就能拿三颗星。三个哨兵、两块或门，每块只有两个输入引脚：怎么接，才能哪个哨兵看到闪电，铃都会响？',
      '先让 A、B 进第一个 OR。把它的输出和 C 接到第二个 OR，输出接 Y。三个哨兵里有一个报信就够了。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
