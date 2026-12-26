/* SPICE — level cpu-2: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. One idea: a program is numbers in a store, and a counter turns
 * the pages. The player also fills line 3 bit by bit (open), twelve switches. Par 60 / 15: CNT4 alone. The step hint
 * 3 leaves: the number 3 = 0011 behind 1001 0000. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, ioLayout, level, four, bus, locked, board, program } = SPICE._lv;

  const lines = ['MOV R0,#9', 'ADD R0,#4', 'SUB R0,#6', 'ADD R0,#3', 'AND R0,#12', 'OR R0,#1', 'SUB R0,#9', 'MOV R0,#15'], after = [9, 13, 7, 10, 8, 9, 0, 15];
  const full = program(lines.join('\n')), mine = full[3], given = full.map((w, k) => (k === 3 ? 0 : w));   // line 3 is the player's
  const words = (w) => given.map((x, k) => (k === 3 ? w : 0));
  const beats = [{ in: { RST: 1 }, after: { LINE: 0 }, say: 'RST' }]
    .concat(after.map((v, k) => ({ in: {}, before: { LINE: k }, after: { LINE: k + 1, R0: v }, say: lines[k], line: k })))
    .concat([{ in: { RST: 1 }, after: { LINE: 0 }, say: 'RST' }, { in: {}, before: { LINE: 0 }, after: { LINE: 1, R0: after[0] }, say: lines[0], line: 0 }]);
  const cnt = [comp('X1', 'CNT4', 240, 240)], w = ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q-XROM.A', 'X1.Q-OUT:LINE.P'];
  SPICE._levelDefs.push(level({
    id: 'cpu-2', tier: 'cpu', num: 2, title: '自己翻页的书', mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    goal: '接好取指电路：RST 让机器回到第 0 行开始念，每来一次 CLK 往下念一行。把第 3 行的 ADD R0,#3 拨成十二位。',
    inputs: ['RST', 'CLK'], outputs: four('LINE').concat(four('Q')), groups: [bus('LINE'), bus('R0', four('Q'))],
    palette: ['CNT4', 'REG4', 'NOT', 'AND', 'OR'],
    layout: ioLayout(['RST', 'CLK'], [240, 320], ['LINE', 'R0'], [120, 340]),
    locked: [comp('XROM', 'ROM', 420, 240), comp('XDEC', 'DEC', 600, 200), comp('XACC', 'ACC', 780, 320)],
    lockedWires: locked(['XROM.OP3-XDEC.OP3', 'XROM.OP2-XDEC.OP2', 'XROM.OP1-XDEC.OP1', 'XROM.OP0-XDEC.OP0', 'XDEC.F1-XACC.F1', 'XDEC.F0-XACC.F0', 'XROM.N-XACC.B', 'XDEC.MV-XACC.LD', 'XROM.OP3-XACC.EN', 'IN:CLK.P-XACC.CLK', 'XACC.Q-OUT:R0.P']),
    data: { XROM: given }, open: { XROM: [3] }, regs: 1,
    beats, par: { cost: 60, delay: 15 }, unlocks: 'PC',
    solution: board(cnt, w, words(mine)),
    wrong: [
      { why: '没接 RST：上电以后停在哪一行谁也不知道', circuit: board(cnt, [w[0], w[2], w[3]], words(mine)) },
      { why: '第 3 行没填', circuit: board(cnt, w, words(0)) },
      { why: '第 3 行写成 0001 0000 0011：忘了把最前面一位改成 1，机器没用后面的数', circuit: board(cnt, w, words(0x103)) },
      { why: '第 3 行写成减', circuit: board(cnt, w, words(0xA03)) },
      { why: '第 3 行写成 ADD R1,#3：数是对的，可是这块板上没有 R1', circuit: board(cnt, w, words(0x943)) },
      { why: 'RST 和 CLK 接反了', circuit: board(cnt, ['IN:RST.P-X1.CLK', 'IN:CLK.P-X1.LD', w[2], w[3]], words(mine)) },
      { why: 'Q 又接回 D：RST 时装进去的还是那个未知数', circuit: board(cnt, w.concat(['X1.Q-X1.D']), words(mine)) },
      { why: '用寄存器代替计数器：行号不会加 1', circuit: board([comp('X1', 'REG4', 240, 240)], w, words(mine)) },
    ],
    hints: [
      '刚通电的时候，计数器停在哪一行是说不准的。得先让 RST 把它拉回第 0 行，再谈往下逐行读取。',
      '计数器的输出 Q 就是当前的行号：用一根总线把它送到程序存储器的 A，再送到 LINE 灯。D 端空着不接，读出来就是 0000。',
      '把 RST 接到 LD。第 3 行前四位是操作码：ADD 是 0001，要是想用这一行自带的数字，就把最前面一位改成 1。中间四位是 R0 全为 0，后四位呢？',
      'CNT4 的 CLK 接时钟，LD 接 RST，D 端留空；Q 同时接 LINE 和程序存储器的 A。第 3 行拨成 1001 0000 0011，这就是 ADD R0,#3。',
    ],
    tutorial: [
      { text: '机器的后半截已经接好了，只要给它一行指令，它就照着做一次。现在缺一只自动翻页的手，放一个 CNT4。', target: 'palette:CNT4', until: 'placed:CNT4' },
      { text: '把 CNT4 的输出 Q 拖到程序存储器的 A 上。粗线总线一次就能接好四根线。', target: 'pin:XROM.A', until: 'wire:X1.Q-XROM.A' },
      { text: '把 LINE 灯也接上 Q，这样就能看见现在读到第几行了。', target: 'output:LINE', until: 'wire:X1.Q-OUT:LINE.P' },
      { text: '把 CLK 接到时钟。这样每来一次 CLK 脉冲，行号就会自动加 1。', target: 'input:CLK', until: 'wire:IN:CLK.P-X1.CLK' },
      { text: '第 3 行要写 ADD R0,#3。ADD 是 0001，要用本行的数，最前面一位就拨成 1。后四位是这个数。', target: 'rom:XROM.3', until: 'data:XROM.3' },
      { text: '刚上电时停在哪一行谁也不知道。RST = 1 时必须回到第 0 行，想想 RST 该接哪只脚？接好按「运行测试」。', target: 'input:RST', until: 'ran' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
