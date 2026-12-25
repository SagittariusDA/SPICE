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
      '异或加非门就能过关，可信号要多等一级。想更快：“一样”只有两种情况——都是 1，或者都是 0。',
      '用与非门当“探测器”：与非(A, B) 只在 A、B 都是 1 时输出 0。“都是 0”也要一个探测器。最后用一个与非门汇总：有一个探测器输出 0，Y 就是 1。',
      '汇总的与非门算 1 级，两个探测器就都得在 2 级以内。与非(A, B) 只要 1 级；“都是 0”的探测器只该在 A=0、B=0 时输出 0。2 级以内，它怎么搭？',
      '把 A、B 拨到 00。你要找的那路信号此时得是 0。再拨动其中任一个开关，它就得变成 1。',
      '试试给 A 和 B 各接一个非门，再送进同一块与非门。两个非门同时工作，等待时间只算一级。',
      '一路直接取与非，另一路先分别取反再取与非。把这两路交给最后一个与非门，最长路径正好三级。'
    ],
    tutorial: [
      { text: '速度达标就能多拿一颗星。延迟 = 信号从输入走到输出，最多要穿过几级门：与非门、非门各算 1 级，与门、或门各算 2 级，异或门算 3 级。', target: null, until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
