/* SPICE：静电纪元 — level add-2: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['add-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-2', tier: 'adder', num: 2,
    title: '全加器',
    goal: '把 A + B + CIN 的和写成两位二进制数 COUT S：COUT 是进位，S 是本位。例如 1 + 1 + 1 = 11。',
    mode: 'gate',
    inputs: ['A', 'B', 'CIN'], outputs: ['S', 'COUT'],
    palette: GATES_ALL.concat(['HA']),
    // COUT sits low, next to the OR, so the reference wires never run under a part.
    layout: ioLayout(['A', 'B', 'CIN'], [150, 300, 450], ['S', 'COUT'], [220, 440]),
    tests: truthTable(['A', 'B', 'CIN'], ['S', 'COUT'], function (v) {
      const s = v.A + v.B + v.CIN;
      return { S: s & 1, COUT: s >> 1 };
    }),
    solution: circuit([comp('X1', 'HA', 260, 220), comp('X2', 'HA', 580, 240), comp('X3', 'OR', 740, 440)], [
      'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-X2.A', 'IN:CIN.P-X2.B',
      'X2.S-OUT:S.P', 'X2.C-X3.A', 'X1.C-X3.B', 'X3.Y-OUT:COUT.P'
    ]),
    wrong: [
      { why: '只用了第二个半加器的进位：A、B 都是 1 时进位丢了',
        circuit: circuit([comp('X1', 'HA', 260, 220), comp('X2', 'HA', 580, 240)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-X2.A', 'IN:CIN.P-X2.B', 'X2.S-OUT:S.P', 'X2.C-OUT:COUT.P'
        ]) },
      { why: '两个进位直接接到 COUT：两个输出不能接在同一个节点上，要先用门合起来',
        circuit: circuit([comp('X1', 'HA', 260, 220), comp('X2', 'HA', 580, 240)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-X2.A', 'IN:CIN.P-X2.B', 'X2.S-OUT:S.P',
          'X1.C-OUT:COUT.P', 'X2.C-OUT:COUT.P'
        ]) },
      { why: '进位只算了 A 且 B，忘了 CIN 也能凑出进位',
        circuit: circuit([comp('X1', 'XOR', 220, 140), comp('X2', 'XOR', 580, 240), comp('X3', 'AND', 240, 500)], [
          'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:CIN.P-X2.B', 'X2.Y-OUT:S.P',
          'IN:A.P-X3.A', 'IN:B.P-X3.B', 'X3.Y-OUT:COUT.P'
        ]) },
      { why: '只用一个半加器，CIN 被晾在一边',
        circuit: circuit([comp('X1', 'HA', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:S.P', 'X1.C-OUT:COUT.P']) }
    ],
    unlocks: 'FA',
    hints: [
      '可以把三个数相加拆成两次加法：先算 A + B，再把结果和 CIN 加起来。零件栏里的半加器 HA 正好能把两个数相加。',
      '让第一个 HA 算 A + B，再把它的本位 S 和 CIN 一起送进第二个 HA，第二个 HA 的 S 接到灯 S。不过两个 HA 各自都会输出一个进位 C，COUT 该怎么接？',
      '两个 HA 的进位 C 不能直接连到同一个 COUT 上，因为两个输出不能接在同一个节点。再加一个门把它们合起来，3 个零件就能拿三颗星。先看 1+1+0 和 0+1+1 分别是哪个 HA 出了进位？',
      '先把开关拨成 110 试试，再拨成 011 试试，留意这两次的进位分别来自哪一块 HA。这两种情况都应该让 COUT 亮起来。',
      '只要两块 HA 里有一块产生了进位，COUT 就必须是 1。试一下 111 这一行，注意别把第一块 HA 的进位错接到第二块 HA 的本位输入上。',
      '第一块 HA 相加 A 和 B，把它的本位送进第二块 HA 去加 CIN；第二块 HA 的本位直接接 S，两块 HA 的进位再用一个或门合并后接到 COUT。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
