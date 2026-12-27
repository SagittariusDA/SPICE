/* SPICE — cpu-3s2 · 两个寄存柜 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board } = SPICE._lv;
  const bins = [0, 0];
  const beats = [[0, 0, 1, 6], [1, 1, 1, 13], [0, 1, 0, 15], [1, 0, 0, 2], [0, 1, 1, 9],
    [1, 0, 1, 3], [0, 1, 0, 8], [1, 0, 0, 4], [0, 0, 1, 11], [1, 1, 0, 1], [0, 0, 0, 1]]
    .map(([S, D, W, N]) => {
      if (W) bins[D] = N;
      return { in: { S, D, W, N }, after: { BUS: bins[S] }, say: (W ? '存入 R' + D + '，' : '') + '读 R' + S };
    });
  const parts = [comp('X1', 'NOT', 290, 80), comp('X2', 'NOT', 260, 200), comp('X3', 'AND', 435, 250), comp('X4', 'AND', 435, 405)];
  const wires = ['IN:S.P-X1.A', 'X1.Y-XR0.EN', 'IN:S.P-XR1.EN', 'IN:D.P-X2.A', 'X2.Y-X3.A', 'IN:W.P-X3.B', 'X3.Y-XR0.LD', 'IN:D.P-X4.A', 'IN:W.P-X4.B', 'X4.Y-XR1.LD'];
  SPICE._levelDefs.push(level({
    id: 'cpu-3s2', tier: 'cpu', num: 3.2, parent: 'cpu-3', side: 2,
    title: '两个寄存柜',
    goal: 'W 为 1 时把 N 存进 D 选中的柜子；S 选哪只柜子往 BUS 送数。W 为 0 时两只都不能改，读写互不影响。',
    mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    inputs: ['S', 'D', 'W', ...four('N'), 'CLK'], outputs: [...four('BUS')],
    groups: [bus('N'), bus('BUS')],
    palette: ['NOT', 'AND', 'DEC24'],
    layout: ioLayout(['S', 'D', 'W', 'N', 'CLK'], [75, 170, 280, 420, 525], ['BUS'], [300]),
    locked: [comp('XR0', 'TREG4', 665, 170), comp('XR1', 'TREG4', 665, 415)], lockedWires: locked(['IN:N.P-XR0.D', 'IN:N.P-XR1.D', 'IN:CLK.P-XR0.CLK', 'IN:CLK.P-XR1.CLK', 'XR0.Q-OUT:BUS.P', 'XR1.Q-OUT:BUS.P']),
    beats: beats,
    par: { cost: 6, delay: 8 },
    solution: board(parts, wires),
    wrong: [
      { why: '只看柜号不看写使能', circuit: board([comp('X1', 'NOT', 290, 80), comp('X2', 'NOT', 260, 200)], ['IN:S.P-X1.A', 'X1.Y-XR0.EN', 'IN:S.P-XR1.EN', 'IN:D.P-X2.A', 'X2.Y-XR0.LD', 'IN:D.P-XR1.LD']) },
      { why: '读写都由目的柜决定', circuit: board(parts, ['IN:D.P-X1.A', 'X1.Y-XR0.EN', 'IN:D.P-XR1.EN', 'IN:D.P-X2.A', 'X2.Y-X3.A', 'IN:W.P-X3.B', 'X3.Y-XR0.LD', 'IN:D.P-X4.A', 'IN:W.P-X4.B', 'X4.Y-XR1.LD']) }
    ],
    hints: [
      '把这件事拆成两部分来看：哪一只柜子负责往外送数，哪一只柜子负责往里存数。读写选中的不一定是同一只。',
      '两根使能脚 EN 只听 S 的指挥。再列出 W 和 D 的四种组合，看看有几种情况要把数写进 0 号柜。',
      '拿先读后写的那一拍来试一试。两只柜子共用同一个时钟，不过关掉写入时，哪一只柜子也不能装下新数。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
