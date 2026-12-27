/* SPICE — cpu-4s1 · 拐还是不拐 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  let line = 0;
  const beats = [{ in: { RST: 1 }, after: { LINE: 0 }, say: 'RST' }];
  for (const [TRY, REV, Z, N] of [[0, 0, 1, 8], [1, 0, 1, 9], [1, 0, 0, 3], [1, 1, 0, 15],
    [1, 1, 1, 7], [0, 1, 0, 8], [0, 1, 1, 0], [0, 0, 0, 1], [1, 0, 1, 2]]) {
    const take = TRY && REV !== Z;
    line = take ? N : (line + 1) & 15;
    beats.push({ in: { TRY, REV, Z, N }, after: { LINE: line }, say: TRY ? (REV ? '非零跳' : '为零跳') : '顺行' });
  }
  const parts = [comp('X1', 'XOR', 295, 290), comp('X2', 'AND', 480, 205)];
  const wires = ['IN:Z.P-X1.A', 'IN:REV.P-X1.B', 'X1.Y-X2.A', 'IN:TRY.P-X2.B', 'X2.Y-XPC.LD'];
  SPICE._levelDefs.push(level({
    id: 'cpu-4s1', tier: 'cpu', num: 4.1, parent: 'cpu-4', side: 1,
    title: '拐还是不拐',
    goal: 'TRY 为 1 才考虑跳到 N。REV 为 0 时见 Z = 1 就跳，为 1 时见 Z = 0 才跳。其余前进一行，RST 回 0。',
    mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    inputs: ['RST', 'TRY', 'REV', 'Z', ...four('N'), 'CLK'], outputs: [...four('LINE')],
    groups: [bus('N'), bus('LINE')],
    palette: ['AND', 'XOR', 'NOT'],
    layout: ioLayout(['RST', 'TRY', 'REV', 'Z', 'N', 'CLK'], [65, 140, 220, 310, 410, 505], ['LINE'], [300]),
    locked: [comp('XPC', 'PC', 720, 285)], lockedWires: locked(['IN:CLK.P-XPC.CLK', 'IN:RST.P-XPC.R', 'XPC.Q-OUT:LINE.P', 'IN:N.P-XPC.D']),
    beats: beats,
    par: { cost: 6, delay: 6 },
    solution: board(parts, wires),
    wrong: [
      { why: '忘了反向条件', circuit: board(parts, ['IN:Z.P-X1.A', 'X1.Y-X2.A', 'IN:TRY.P-X2.B', 'X2.Y-XPC.LD']) },
      { why: '普通指令也拐弯', circuit: board([comp('X1', 'XOR', 295, 290)], ['IN:Z.P-X1.A', 'IN:REV.P-X1.B', 'X1.Y-XPC.LD']) }
    ],
    hints: [
      '先让开关 TRY 一直保持在 1，把 Z 和 REV 的四种组合老老实实写在纸上。',
      '只挑出应该发生跳转的那两行。对比一下，这两行的 Z 和 REV 有什么共同点？',
      '最后再用一拍 TRY 为 0 的情况检查一下。就算跳转条件正好满足，这时候 PC 也必须接着往前数。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
