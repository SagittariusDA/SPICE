/* SPICE — cpu-2s1 · 缺了一排孔 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, ioLayout, four, bus, locked, board, program } = SPICE._lv;
  const lines = ['MOV R0,#13', 'AND R0,#7', 'ADD R0,#2', 'SUB R0,#1'];
  const full = program(lines.join('\n')), given = full.map((w, i) => i === 1 ? 0 : w);
  const words = w => given.map((x, i) => i === 1 ? w : 0);
  const beats = [{ in: { RST: 1 }, after: { LINE: 0 }, say: 'RST' }].concat(
    [13, 5, 7, 6].map((R0, line) => ({ in: {}, before: { LINE: line }, after: { LINE: line + 1, R0 }, say: lines[line], line }))
  );
  const parts = [comp('X1', 'CNT4', 235, 210)];
  const wires = ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q-XROM.A', 'X1.Q-OUT:LINE.P'];
  SPICE._levelDefs.push(level({
    id: 'cpu-2s1', tier: 'cpu', num: 2.1, parent: 'cpu-2', side: 1,
    title: '缺了一排孔',
    goal: 'RST 清零行号，每拍前进一行并送给 ROM 和 LINE。把第 1 行补成 AND R0,#7，使 R0 依次为 13、5、7、6。行号从 0 数。',
    mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    inputs: ['RST', 'CLK'], outputs: [...four('LINE'), ...four('Q')],
    groups: [bus('LINE'), bus('R0', four('Q'))],
    palette: ['CNT4', 'REG4'],
    layout: ioLayout(['RST', 'CLK'], [270, 380], ['LINE', 'R0'], [100, 360]),
    locked: [comp('XROM', 'ROM', 405, 270), comp('XDEC', 'DEC', 590, 190), comp('XACC', 'ACC', 765, 325)], lockedWires: locked(['XROM.OP3-XDEC.OP3', 'XROM.OP2-XDEC.OP2', 'XROM.OP1-XDEC.OP1', 'XROM.OP0-XDEC.OP0', 'XDEC.F1-XACC.F1', 'XDEC.F0-XACC.F0', 'XROM.N-XACC.B', 'XDEC.MV-XACC.LD', 'XROM.OP3-XACC.EN', 'IN:CLK.P-XACC.CLK', 'XACC.Q-OUT:R0.P']),
    data: { XROM: given }, open: { XROM: [1] }, regs: 1,
    beats: beats,
    par: { cost: 60, delay: 15 },
    solution: board(parts, wires, words(full[1])),
    wrong: [
      { why: '地址没送到存储器', circuit: board(parts, ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q-OUT:LINE.P'], words(full[1])) },
      { why: '漏掉常数标志', circuit: board(parts, wires, words(0x507)) },
      { why: '掩码少一个孔', circuit: board(parts, wires, words(0xD03)) }
    ],
    hints: [
      '先让行号每一拍自己加一。算出来的行号除了要显示给你看，还得送到哪一个零件里去取指令？',
      '把十二个孔分成三组，每组四个孔。先看最前面那组操作码，别忘了这一关里用的是常数指令。',
      '中间那组孔用来选寄存器。把末尾四位当成一个掩码，看清楚 13 里的哪一位应该被它挡掉。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
