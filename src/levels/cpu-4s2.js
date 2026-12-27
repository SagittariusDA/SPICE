/* SPICE — cpu-4s2 · 记得上次没装满 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  let flag = 0, line = 0;
  const beats = [{ in: { RST: 1 }, after: { LINE: 0 }, say: 'RST' }];
  for (const [op, Z, N] of [['CAL', 0, 5], ['', 0, 3], ['', 1, 3], ['JNZ', 1, 9], ['CAL', 1, 0], ['', 1, 12], ['', 0, 14],
    ['JNZ', 0, 1], ['GO', 1, 6], ['CAL', 0, 1], ['GO', 0, 2], ['', 1, 5], ['JNZ', 0, 7], ['CAL', 1, 10], ['JNZ', 1, 0]]) {
    const CAL = +(op === 'CAL'), JNZ = +(op === 'JNZ'), GO = +(op === 'GO');
    if (CAL) flag = Z;
    line = GO || (JNZ && !flag) ? N : (line + 1) & 15;
    beats.push({ in: { CAL, JNZ, GO, Z, N }, after: { LINE: line }, say: op || '贴标' });
  }
  const parts = [comp('X1', 'DLATCH', 255, 150), comp('X2', 'NOT', 410, 140), comp('X3', 'AND', 415, 265), comp('X4', 'OR', 555, 320)];
  const wires = ['IN:Z.P-X1.D', 'IN:CAL.P-X1.E', 'X1.Q-X2.A', 'X2.Y-X3.A', 'IN:JNZ.P-X3.B', 'X3.Y-X4.A', 'IN:GO.P-X4.B', 'X4.Y-XPC.LD'];
  SPICE._levelDefs.push(level({
    id: 'cpu-4s2', tier: 'cpu', num: 4.2, parent: 'cpu-4', side: 2,
    title: '记得上次没装满',
    goal: 'CAL 为 1 时记下 Z；JNZ 为 1 且上次记下 0 时跳到 N；GO 为 1 无条件跳。其余前进一行，RST 回 0。',
    mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    inputs: ['RST', 'CAL', 'Z', 'JNZ', 'GO', ...four('N'), 'CLK'], outputs: [...four('LINE')],
    groups: [bus('N'), bus('LINE')],
    palette: ['DLATCH', 'NOT', 'AND', 'OR', 'NOR'],
    layout: ioLayout(['RST', 'CAL', 'Z', 'JNZ', 'GO', 'N', 'CLK'], [55, 125, 200, 270, 345, 425, 510], ['LINE'], [300]),
    locked: [comp('XPC', 'PC', 720, 285)], lockedWires: locked(['IN:CLK.P-XPC.CLK', 'IN:RST.P-XPC.R', 'XPC.Q-OUT:LINE.P', 'IN:N.P-XPC.D']),
    beats: beats,
    par: { cost: 10, delay: 9 },
    solution: board(parts, wires),
    wrong: [
      { why: '只看眼前的零', circuit: board([comp('X2', 'NOT', 410, 140), comp('X3', 'AND', 415, 265), comp('X4', 'OR', 555, 320)], ['IN:Z.P-X2.A', 'X2.Y-X3.A', 'IN:JNZ.P-X3.B', 'X3.Y-X4.A', 'IN:GO.P-X4.B', 'X4.Y-XPC.LD']) },
      { why: '漏掉强制跳转', circuit: board(parts, ['IN:Z.P-X1.D', 'IN:CAL.P-X1.E', 'X1.Q-X2.A', 'X2.Y-X3.A', 'IN:JNZ.P-X3.B', 'X3.Y-X4.A', 'X4.Y-XPC.LD']) }
    ],
    hints: [
      '在纸上给每一拍多画一个格子，填上最近一次 CAL 有效时的 Z 值。贴标那一拍可别去改动它。',
      '跟随数据的锁存窗口得在算完之后立刻关上。试着改掉后面几拍的 Z，看看跳转判断还会不会跟着变？',
      'JNZ 用的是存下来的零标志的反面。另外别忘了核对一遍，GO 为 1 时不管标志是什么都必须能跳。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
