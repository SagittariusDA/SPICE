/* SPICE：静电纪元 — level add-3: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['add-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-3', tier: 'adder', num: 3,
    title: '两位加法器',
    // The example sum keeps no-break spaces (\u00A0) so that no screen breaks it inside 11 + 01 = 100 or 3 + 1 = 4.
    goal: 'A1 A0 + B1 B0 = S2 S1 S0。例：11\u00A0+\u00A001\u00A0=\u00A0100（3\u00A0+\u00A01\u00A0=\u00A04）。开关按位分组。S2 是进位。',
    mode: 'gate',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['S2', 'S1', 'S0'],
    palette: GATES_ALL.concat(['HA', 'FA']),
    // Canvas groups the inputs by bit (A1,B1 feed the FA; A0,B0 feed the HA); truth-table order stays A1 A0 B1 B0.
    // Switches in table order would add a crossing (A0's wire to the HA over B1's to the FA), so the goal says
    // the switches are grouped by bit instead (r4-hints H-6, desktop playtest F13). It took 最高位的 out of the S2
    // sentence to stay one line in the canvas goal chip at 1024 px, as before. The r4-hints repair (NP-4) put the
    // example right after the sum and the two short notes last: the 任务 panel then breaks after a full sentence
    // at 1024 px instead of leaving 「分组。」 alone, and on phones the chip keeps the example whole.
    layout: ioLayout(['A1', 'A0', 'B1', 'B0'], [120, 370, 230, 480], ['S2', 'S1', 'S0'], [150, 270, 430]),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['S2', 'S1', 'S0'], function (v) {
      const s = 2 * v.A1 + v.A0 + 2 * v.B1 + v.B0;
      return { S2: (s >> 2) & 1, S1: (s >> 1) & 1, S0: s & 1 };
    }),
    // Low bit bottom-left, high bit top-right: the carry climbs from the HA to the FA's CIN. The two
    // crossings (carry × S0 wire, FA's S × COUT) are inherent to these pinouts; both sit 50+ units from any pin.
    solution: circuit([comp('X1', 'HA', 300, 450), comp('X2', 'FA', 600, 210)], [
      'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
      'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.C-X2.CIN', 'X2.S-OUT:S1.P', 'X2.COUT-OUT:S2.P'
    ]),
    wrong: [
      { why: '两位各算各的：低位的进位没有传上去',
        circuit: circuit([comp('X1', 'HA', 300, 450), comp('X2', 'HA', 600, 210)], [
          'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
          'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X2.S-OUT:S1.P', 'X2.C-OUT:S2.P'
        ]) },
      { why: '把低位的本位 S 当成进位送给了高位',
        circuit: circuit([comp('X1', 'HA', 300, 450), comp('X2', 'FA', 600, 210)], [
          'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
          'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.S-X2.CIN', 'X2.S-OUT:S1.P', 'X2.COUT-OUT:S2.P'
        ]) },
      { why: 'FA 的 S 和 COUT 接反了：最上面的 S2 要接进位 COUT',
        circuit: circuit([comp('X1', 'HA', 300, 450), comp('X2', 'FA', 600, 210)], [
          'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
          'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.C-X2.CIN', 'X2.S-OUT:S2.P', 'X2.COUT-OUT:S1.P'
        ]) },
      { why: '忘了接最高位 S2',
        circuit: circuit([comp('X1', 'HA', 300, 450), comp('X2', 'FA', 600, 210)], [
          'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
          'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.C-X2.CIN', 'X2.S-OUT:S1.P'
        ]) }
    ],
    unlocks: null,
    hints: [
      '像列竖式那样从最低位算起：每一列写下本位，进位交给高一列。例：11 + 01，最低位 1+1=10，写 0 进 1。',
      '每一列用一个加法零件：高一位要加 A1、B1 和低位送来的进位，用 FA，进位接进它的 CIN。最低位也放一个 FA，就能过关。',
      '两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。比一比两列：每一列真正要加的数一样多吗？',
      '在纸上写 01 加 01。个位只收到两个 1，却要向高位送一个 1。高位本来还有两个输入。',
      '低位不用接收进位，可以换成 HA。它算出的 S 留在这一列，C 才往下一列走。',
      'HA 加 A0 和 B0，本位接 S0，进位接 FA 的 CIN。FA 加 A1、B1 和进位，本位接 S1，进位接 S2。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
