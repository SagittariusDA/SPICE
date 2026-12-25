/* SPICE：静电纪元 — side level gate-4s2 (支线练习, CONTRACT §13): a three-input NOR (nobody at any of three probes)
 * in a box of three parts. The NOR takes two probes; the third has to join through an AND, and the AND wants a 1
 * for "quiet", so C goes through a NOT first (the step hint 3 leaves): gate-4's own idea, used once more.
 * Without the limit, NOT, NOT, NOT, AND, AND would also score cost 7 / delay 5 and skip the NOR.
 * Story text is in the text pack, levels['gate-4s2']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-4s2', tier: 'gate', num: 4.2, side: 2, parent: 'gate-4',
    title: '三个探头',
    goal: 'Y = 非(A 或 B 或 C)：三个探头都是 0 时 Y=1。最多 3 个零件。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['Y'],
    palette: ['NOR', 'NOT', 'AND'],
    maxParts: 3,
    layout: ioLayout(['A', 'B', 'C'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C'], ['Y'], function (v) { return { Y: (v.A | v.B | v.C) ? 0 : 1 }; }),
    // par: 3 parts, cost 7, delay 5. NOR, NOT, NOR (an OR, then NOR with C): cost 9, delay 7, ★.
    solution: circuit([comp('X1', 'NOR', 380, 220), comp('X2', 'NOT', 380, 450), comp('X3', 'AND', 680, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']),
    wrong: [
      { why: '楼梯口的探头 C 没接：楼梯口发现无人机时，绿灯照样亮',
        circuit: circuit([comp('X1', 'NOR', 380, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: 'C 直接进了与门：楼梯口有动静时绿灯才亮，正好反了',
        circuit: circuit([comp('X1', 'NOR', 380, 220), comp('X3', 'AND', 680, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X3.A', 'IN:C.P-X3.B', 'X3.Y-OUT:Y.P']) },
      { why: '两个或非门直接串起来：中间多了一个“非”',
        circuit: circuit([comp('X1', 'NOR', 380, 220), comp('X3', 'NOR', 680, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X3.A', 'IN:C.P-X3.B', 'X3.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '三个探头都是 0，Y 才是 1。一块或非门一次能管两个探头。',
      '先让或非门管 A 和 B：它输出 1，说明这两个探头都没动静。还剩楼梯口的探头 C，和两块零件的位置。',
      '最后用一块与门汇总：两个输入都是 1，它才输出 1。三个探头都没动静的那一行，与门的两个输入该是几？它们各从哪儿来？',
      'A、B 进 NOR，C 进 NOT。两路输出接进 AND，再接 Y。这样三块芯片就能确认三个探头全是 0。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
