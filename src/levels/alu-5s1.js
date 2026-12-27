/* SPICE — alu-5s1 · 每包多送一节 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;
  const a = ['A1', 'A0'], ins = a.concat('E'), outs = ['P3', 'P2', 'P1', 'P0'];
  const parts = [comp('X1', 'AND', 500, 340), comp('X2', 'AND', 500, 480)];
  const packs = ['IN:A1.P-OUT:P3.P', 'IN:A0.P-OUT:P2.P'];
  const extra = ['IN:A1.P-X1.A', 'IN:E.P-X1.B', 'X1.Y-OUT:P1.P',
    'IN:A0.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:P0.P'];

  SPICE._levelDefs.push(level({
    id: 'alu-5s1', tier: 'alu', num: 5.1, parent: 'alu-5', side: 1,
    title: '每包多送一节',
    goal: '电池每包 4 节，E 为 1 表示搞活动，每包多送 1 节。A1A0 是包数，用 P3P2P1P0 显示一共拿多少节。',
    mode: 'gate', palette: ['AND', 'HA'],
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: a }, { name: 'P', bits: outs }],
    layout: ioLayout(ins, [150, 240, 410], outs, [150, 240, 340, 480]),
    tests: truthTable(ins, outs, v => bitsOf(outs, num(v, a) * (4 + v.E))),
    solution: circuit(parts, packs.concat(extra)),
    wrong: [
      // E + 0 always gives one gift during the promotion, even for an empty basket.
      { why: '不管拿几包，全单只送一节', circuit: circuit([comp('X1', 'HA', 500, 410)],
        packs.concat(['IN:E.P-X1.A', 'X1.C-OUT:P1.P', 'X1.S-OUT:P0.P'])) },
      { why: '每天都送，没看今天的开关', circuit: circuit([], packs.concat(['IN:A1.P-OUT:P1.P', 'IN:A0.P-OUT:P0.P'])) },
      { why: '赠品的两位写反了', circuit: circuit(parts, packs.concat(extra.map(w =>
        w.replace('X1.Y-OUT:P1', 'X1.Y-OUT:P0').replace('X2.Y-OUT:P0', 'X2.Y-OUT:P1')))) }
    ],
    hints: [
      '先把活动开关 E 关掉，分别把一包、两包、三包的电池节数写成四位二进制。看看每一行的末尾都空出了几位？',
      '参加活动的时候，最多也就三包，所以多拿的赠品最多有几节？用刚才末尾空出来的那几位，装得下这些赠品吗？',
      '把包数固定住，只来回拨动开关 E。对照前后两次的读数，找出哪些位一直没有动过，哪些位要跟着 E 的变化而变化。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
