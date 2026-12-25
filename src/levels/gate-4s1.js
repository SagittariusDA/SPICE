/* SPICE：静电纪元 — side level gate-4s1 (支线练习, CONTRACT §13): meet the NOR gate that gate-4 unlocks. A green
 * lamp for "nobody there" (one NOR) and a red one for "somebody there". OR is still away at the club (gate-3's after
 * scene; gate-4 holds it back, and a side level's palette is at most its home's palette plus the home's unlock), so
 * red comes from a NOT on the NOR's output, the same node as green (the step hint 3 leaves).
 * Story text is in the text pack, levels['gate-4s1']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-4s1', tier: 'gate', num: 4.1, side: 1, parent: 'gate-4',
    title: '红灯绿灯',
    goal: 'Y = 非(A 或 B)，Z = A 或 B：两个探头都是 0 时绿灯 Y 亮，否则就换红灯 Z 亮。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y', 'Z'],
    palette: ['NOR', 'NOT'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y', 'Z'], [220, 380]),
    tests: truthTable(['A', 'B'], ['Y', 'Z'], function (v) { return { Y: (v.A | v.B) ? 0 : 1, Z: v.A | v.B }; }),
    // par: 2 parts, cost 5, delay 4. A NOR as an inverter for Z: cost 8, ★.
    solution: circuit([comp('X1', 'NOR', 400, 300), comp('X2', 'NOT', 660, 380)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'X1.Y-X2.A', 'X2.Y-OUT:Z.P']),
    wrong: [
      { why: '只接了绿灯：红灯 Z 悬空',
        circuit: circuit([comp('X1', 'NOR', 400, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '两盏灯接在同一个或非门上：红灯绿灯一起亮灭',
        circuit: circuit([comp('X1', 'NOR', 400, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'X1.Y-OUT:Z.P']) },
      { why: '非门放在探头和或非门之间：这是“且”，两个探头都报警时红灯才亮',
        circuit: circuit([comp('X1', 'NOR', 400, 220), comp('X2', 'NOT', 250, 380), comp('X3', 'NOT', 250, 500),
          comp('X4', 'NOR', 560, 420)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'IN:A.P-X2.A', 'IN:B.P-X3.A', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Z.P']) }
    ],
    unlocks: null,
    hints: [
      '或非门 NOR：两个输入都是 0 才输出 1。绿灯 Y 正好就是一块或非门。',
      '两个探头接进或非门，输出接绿灯 Y。红灯 Z 要的是“或”，可零件栏里没有或门，只剩下非门可用。',
      '2 个零件就能拿三颗星。把非门放在探头和或非门之间，算出来的不是 Z。对照真值表，拿 Z 那一列和电路里已经有的信号比一比：非门该接在哪里？',
      'A、B 接进 NOR，输出直接点亮绿灯 Y。再从这个输出分一路给 NOT，接到红灯 Z。'
    ],
    tutorial: [
      { text: '或非门 NOR：两个输入都是 0，才输出 1。从零件栏放一个试试。', target: 'palette:NOR', until: 'placed:NOR' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
