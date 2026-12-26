/* SPICE：静电纪元 — level gate-6: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-6']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  // The speed level. XOR is in the palette (gate-5 unlocks it), so XOR + NOT passes at once with ★★
  // (cost 5, delay 4). The puzzle is the third star: two NAND "detectors" (one fires on both-1, one on
  // both-0) and a NAND that collects them, delay 3. gate-7 and gate-8 reuse exactly this pattern, so
  // the goal names the speed challenge, the one-step tutorial says what delay counts, and the hints
  // teach the detector idea. NAND(NAND(A,B), OR(A,B)) is the same idea with OR as the both-0 detector.
  SPICE._levelDefs.push(level({
    id: 'gate-6', tier: 'gate', num: 6,
    title: '同或门',
    goal: 'Y = A 同或 B：A 和 B 一样时 Y=1。（高手挑战：延迟不超过 3 级。）',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A === v.B ? 1 : 0 }; }),
    // Par is the fast NAND-NAND form (cost 5, delay 3). Layout: NOT A above A's row, NAND(A,B) between the
    // rows, NOT B below B's row, so nothing crosses at the inputs; the one crossing this circuit cannot
    // avoid (NOT A's output going down to the both-0 detector) is in open space, far from any pin.
    solution: circuit([
      comp('X1', 'NOT', 300, 130), comp('X2', 'NOT', 300, 470),
      comp('X3', 'NAND', 260, 300), comp('X4', 'NAND', 560, 420), comp('X5', 'NAND', 760, 300)
    ], [
      'IN:A.P-X1.A', 'IN:B.P-X2.A', 'IN:A.P-X3.A', 'IN:B.P-X3.B',
      'X1.Y-X4.A', 'X2.Y-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X5.Y-OUT:Y.P'
    ]),
    wrong: [
      { why: '只有异或门：暗号对上时反而不开门，正好反了',
        circuit: circuit([comp('X1', 'XOR', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '用了或非门：两边暗号都是 1 时，门没开',
        circuit: circuit([comp('X1', 'NOR', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '用了与门：两边暗号都是 0 时，门没开',
        circuit: circuit([comp('X1', 'AND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '最后用与门汇总两个探测器：暗号对上时反而不开门，正好反了',
        circuit: circuit([
          comp('X1', 'NOT', 300, 130), comp('X2', 'NOT', 300, 470),
          comp('X3', 'NAND', 260, 300), comp('X4', 'NAND', 560, 420), comp('X5', 'AND', 760, 300)
        ], [
          'IN:A.P-X1.A', 'IN:B.P-X2.A', 'IN:A.P-X3.A', 'IN:B.P-X3.B',
          'X1.Y-X4.A', 'X2.Y-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X5.Y-OUT:Y.P'
        ]) }
    ],
    unlocks: 'XNOR',
    hints: [
      '用异或门再加一个非门就能过关，但信号会多等一级门。想更快的话换个思路：两位数“一样”只有两种情况，那就是都是 1，或者都是 0。',
      '用与非门当“探测器”：与非(A, B) 只在 A 和 B 都是 1 时输出 0。给“都是 0”也配一个探测器，最后用一个与非门汇总，只要有一个探测器输出 0，Y 就会是 1。',
      '最后汇总用的与非门算 1 级，所以两个探测器都必须控制在 2 级以内。与非(A, B) 只要 1 级；而“都是 0”的探测器只要在 A=0、B=0 时输出 0，2 级以内该怎么搭？',
      '先把开关 A 和 B 都拨到 00，你要找的那一路信号这时候必须是 0。然后再试着拨动其中任意一个开关，它就得马上变成 1。',
      '试着给 A 和 B 各自先接一个非门，再送进同一块与非门里。因为两个非门是同时工作的，等待时间只算作一级。',
      '一路直接把 A 和 B 接进与非门，另一路先把 A 和 B 各自取反后再接进与非门，最后把这两路交给第三个与非门输出到 Y。这样最长路径刚好三级。'
    ],
    tutorial: [
      { text: '速度达标就能多拿一颗星。延迟是信号从输入到输出最多穿过几级门：与非门和非门各算 1 级，与门和或门各 2 级，异或门 3 级。', target: null, until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
