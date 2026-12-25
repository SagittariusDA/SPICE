/* SPICE — level cpu-3: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. One idea: many parts share one bus because all but one hold
 * their tongues. Par 30 / 9: a two-to-four decoder for who speaks, six gates for who listens, a three-state buffer
 * for N. The step hint 3 leaves: NUM also goes to OFF of the decoder of the speakers. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, ioLayout, level, four, bus, locked, board } = SPICE._lv;

  // ten moves, as the script says. The first six fill three registers and swap R0 and R1 by way of R3. Found by a search: one
  // wrong entry anywhere in "who listens" (D → LD) or "who speaks" (S, NUM → EN) shows on the bus. Third entry: S beside a number
  const mv = [['R0', 6, 1], ['R1', 13, 0], ['R2', 3, 3], ['R3', 'R1'], ['R1', 'R0'], ['R0', 'R3'], ['R3', 10, 2], ['R0', 'R2'], ['R2', 'R1'], ['R1', 'R3']];
  const reg = { R0: null, R1: null, R2: null, R3: null }, beats = [];
  for (const [d, s, junk] of mv) {
    const num = typeof s === 'number', v = num ? s : reg[s], S = num ? junk : +s[1], D = +d[1]; reg[d] = v;
    beats.push({ in: { NUM: num ? 1 : 0, S1: S >> 1, S0: S & 1, D1: D >> 1, D0: D & 1, N: num ? s : 8 + ((v + 5) & 7) }, before: { BUS: v }, say: 'MOV ' + d + ',' + (num ? '#' + s : s) });
  }
  const speak = ['IN:S1.P-X2.A1', 'IN:S0.P-X2.A0', 'X2.Y0-XR0.EN', 'X2.Y1-XR1.EN', 'X2.Y2-XR2.EN', 'X2.Y3-XR3.EN'], off = ['IN:NUM.P-X2.OFF'];
  const hear = ['IN:D1.P-X3.A1', 'IN:D0.P-X3.A0', 'X3.Y0-XR0.LD', 'X3.Y1-XR1.LD', 'X3.Y2-XR2.LD', 'X3.Y3-XR3.LD'], nIn = ['IN:N.P-X1.A', 'IN:NUM.P-X1.EN', 'X1.Y-OUT:BUS.P'];
  const parts = [comp('X1', 'BUF4', 240, 500), comp('X2', 'DEC24', 240, 120), comp('X3', 'DEC24', 240, 340)];
  // the listening decoder needs no OFF: six gates do
  const gates = [comp('X3', 'NOT', 240, 260), comp('X4', 'NOT', 240, 360), comp('X5', 'AND', 400, 220), comp('X6', 'AND', 400, 300), comp('X7', 'AND', 400, 380), comp('X8', 'AND', 400, 460)];
  const hearG = ['IN:D1.P-X3.A', 'IN:D0.P-X4.A', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X3.Y-X6.A', 'IN:D0.P-X6.B', 'IN:D1.P-X7.A', 'X4.Y-X7.B', 'IN:D1.P-X8.A', 'IN:D0.P-X8.B', 'X5.Y-XR0.LD', 'X6.Y-XR1.LD', 'X7.Y-XR2.LD', 'X8.Y-XR3.LD'];
  const swap = (l, a, b) => l.map((x) => x.replace(a, '§').replace(b, a).replace('§', b));
  SPICE._levelDefs.push(level({
    id: 'cpu-3', tier: 'cpu', num: 3, title: '数据搬家公司', mode: 'gate', bus: true, sequence: true, clocks: ['CLK'],
    goal: '四个寄存器共用一条总线：S 指的那个说话，D 指的那个收下。NUM = 1 时寄存器都闭嘴，让 N 来说。',
    inputs: ['S1', 'S0', 'NUM', 'D1', 'D0'].concat(four('N'), ['CLK']), outputs: four('BUS'),
    groups: [{ name: 'S', bits: ['S1', 'S0'], split: true, labels: { 0: 'R0', 1: 'R1', 2: 'R2', 3: 'R3' } }, { name: 'D', bits: ['D1', 'D0'], split: true, labels: { 0: 'R0', 1: 'R1', 2: 'R2', 3: 'R3' } }, bus('N'), bus('BUS')],
    palette: ['BUF4', 'DEC24', 'NOT', 'NAND', 'AND', 'OR', 'NOR'],
    layout: ioLayout(['S1', 'S0', 'NUM', 'D1', 'D0', 'N', 'CLK'], [60, 120, 200, 280, 340, 440, 540], ['BUS'], [300]),
    locked: [comp('XR0', 'TREG4', 560, 140), comp('XR1', 'TREG4', 760, 140), comp('XR2', 'TREG4', 560, 440), comp('XR3', 'TREG4', 760, 440)],
    lockedWires: locked([0, 1, 2, 3].flatMap((k) => ['XR' + k + '.Q-OUT:BUS.P', 'OUT:BUS.P-XR' + k + '.D', 'IN:CLK.P-XR' + k + '.CLK'])),
    beats, par: { cost: 30, delay: 9 }, unlocks: 'RF',
    solution: board(parts.slice(0, 2).concat(gates), nIn.concat(speak, off, hearG)),
    wrong: [
      { why: 'NUM = 1 时寄存器没闭嘴：两家一起往外倒，撞车', circuit: board(parts, nIn.concat(speak, hear)) },
      { why: 'N 没过三态门，直接接上总线：它一直在说', circuit: board(parts.slice(1), ['IN:N.P-OUT:BUS.P'].concat(speak, off, hear)) },
      { why: '说和听接反了：D 管 EN，S 管 LD', circuit: board(parts, nIn.concat(off, ['IN:D1.P-X2.A1', 'IN:D0.P-X2.A0', 'IN:S1.P-X3.A1', 'IN:S0.P-X3.A0'], speak.slice(2), hear.slice(2))) },
      { why: '译码器的两位接反了：1 号和 2 号对调', circuit: board(parts, nIn.concat(off, swap(speak, 'X2.A1', 'X2.A0'), hear)) },
      { why: '四个 LD 都接 Y0：搬一次，四个一起收', circuit: board(parts, nIn.concat(speak, off, ['IN:D1.P-X3.A1', 'IN:D0.P-X3.A0'], [0, 1, 2, 3].map((k) => 'X3.Y0-XR' + k + '.LD'))) },
      { why: 'N 没有接上来：该 N 说话时总线上没有人', circuit: board(parts.slice(1), speak.concat(off, hear)) },
    ],
    hints: [
      '总线上一次只许一个说话。“谁说”和“谁听”是两件事，各要一个二四译码器。',
      'S1S0 是几，第几个寄存器的 EN 就要是 1；D1D0 是几，第几个的 LD 就要是 1。译码器的四根 Y 里总是只有一根是 1，正好一根管一个。',
      'N 上总线也要过一道三态门，它的 EN 接 NUM。可这时候寄存器还在说：管 S 的那个译码器上，还有一只脚空着。',
      '把 NUM 拨成 1。BUF4 得开，四个寄存器的 EN 则必须全关。译码器上有个 OFF，正好能让四个输出一起归零。',
      'D 选谁写入，跟 NUM 无关。把 D1、D0 各取反一次，原信号和反信号两两搭配，就能分出四种地址。',
      'N 经 BUF4 上总线。NUM 同时接 BUF4 的 EN 和读译码器的 OFF。写端用两个非门、四个与门译出四根 LD。'
    ],
    tutorial: [
      { text: '这四个是三态寄存器：LD = 1 就收，EN = 1 就说。它们的出口都接在同一条总线上。', target: 'comp:XR0', until: 'next' },
      { text: '两家一起说，就撞车：总线变红，谁的数都听不清。自己排好谁先说。', target: 'output:BUS', until: 'next' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
