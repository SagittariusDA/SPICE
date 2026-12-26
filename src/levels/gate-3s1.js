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
    goal: 'Y = A 或 B 或 C：三个输入里至少有一个为 1 时 Y=1。',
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
      '或门 OR 只要至少有一个输入是 1，就会输出 1。不过它只有两个输入引脚，而我们现在有三个哨兵要看。',
      '一块或门输出 1，说明它的两个输入里至少有一个是 1。别忘了它的输出也是一个信号，同样可以再接进下一个零件的输入里。',
      '只用两块或门就能拿三颗星。三个哨兵、两块或门，每块又只有两个输入引脚：该怎么接，才能让不管哪一个哨兵看到闪电，集合铃都会响？'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
