/* SPICE：静电纪元 — level seq-6: puzzle data (parts, layout, steps, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['seq-6']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.6. One idea: an address picks the word, once for reading (a MUX per bit, at once)
 * and once for writing (which REG4 gets LD). Par 9 / 111 / 9: two REG4, NOT and two AND for LD0 = WE 且 非A (the step
 * hint 3 leaves) and LD1 = WE 且 A, four MUX. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, num, bitsOf, steps, rise } = SPICE._lv;

  const DI = ['DI3', 'DI2', 'DI1', 'DI0'], DO = ['DO3', 'DO2', 'DO1', 'DO0'];
  const ins = ['A'].concat(DI, ['WE', 'CLK']), outs = DO;
  // the rule of the goal, step by step: w is the two stored numbers (null: not known yet)
  const memory = {
    init: function () { return [null, null]; },
    step: function (w, prev, cur) {
      const next = w.slice();
      if (rise(prev, cur, 'CLK') && cur.WE) next[cur.A] = num(cur, DI);
      return next;
    },
    out: function (w, cur) { return bitsOf(DO, w[cur.A]); }
  };
  const tick = [{ CLK: 1 }, { CLK: 0 }];   // one clock pulse is two steps
  // word 0 X1, word 1 X2; which word to write: NOT X3, AND X4 (word 0), AND X5 (word 1); read MUX X6 … X9 (bit 3 … 0)
  // (the MUX and their lamps 140 units a row, as in seq-4: tighter, and the fourth MUX has no room where the others are)
  const words = [comp('X1', 'REG4', 460, 180), comp('X2', 'REG4', 460, 460)];
  const pick = [comp('X3', 'NOT', 240, 160), comp('X4', 'AND', 240, 280), comp('X5', 'AND', 240, 440)];
  const rows = [100, 240, 380, 520], muxRows = [108, 240, 380, 520];
  const mux = muxRows.map(function (y, i) { return comp('X' + (i + 6), 'MUX', 720, y); });
  // w0, w1: the MUX inputs for word 0 and word 1 (A is picked by address 0)
  function read(w0, w1) {
    const w = [];
    for (let i = 0; i < 4; i++) {
      const b = 3 - i, m = 'X' + (6 + i);
      w.push('X1.Q' + b + '-' + m + '.' + w0, 'X2.Q' + b + '-' + m + '.' + w1, 'IN:A.P-' + m + '.S', m + '.Y-OUT:DO' + b + '.P');
    }
    return w;
  }
  const store = ['IN:CLK.P-X1.CLK', 'IN:CLK.P-X2.CLK'];
  ['X1', 'X2'].forEach(function (r) { for (let b = 3; b >= 0; b--) store.push('IN:DI' + b + '.P-' + r + '.D' + b); });
  // ld0, ld1: the REG4 that takes "WE 且 非A" and the one that takes "WE 且 A"
  function write(ld0, ld1) {
    return ['IN:A.P-X3.A', 'X3.Y-X4.A', 'IN:WE.P-X4.B', 'IN:A.P-X5.A', 'IN:WE.P-X5.B', 'X4.Y-' + ld0 + '.LD', 'X5.Y-' + ld1 + '.LD'];
  }
  const ok = store.concat(read('A', 'B'), write('X1', 'X2'));

  SPICE._levelDefs.push(level({
    id: 'seq-6', tier: 'seq', num: 6,
    title: '两格存储器',
    goal: 'DO 输出第 A 格里存的数。CLK 从 0 变 1 时：WE=1 就把 DI 写进第 A 格，另一格不变；WE=0 时两格都不变。',
    mode: 'gate',
    sequence: true, clocks: ['CLK'],
    inputs: ins, outputs: outs,
    groups: [{ name: 'DI', bits: DI }, { name: 'DO', bits: DO }],
    palette: ['REG4', 'MUX', 'AND', 'OR', 'NOT', 'NOR'],
    // the switches 10 units further in than elsewhere: the bracket of DI needs that room beside names of three letters
    layout: ioLayout(ins, [100, 200, 240, 280, 320, 420, 510], outs, rows, 0, 80),
    // Day shift 2, night shift 4. Neither WE nor A changing while CLK is high may cause a write.
    // The later writes distinguish each bit of each word, including cross-wires between the two banks.
    tests: steps(ins, outs, [{}, { DI: 2, WE: 1 }].concat(tick, { A: 1, DI: 4 }, tick, { A: 0, WE: 0 }, { DI: 9 }, { CLK: 1 }, { WE: 1 }, { CLK: 0 },
      { CLK: 1 }, { A: 1 }, { CLK: 0 }, { DI: 10 }, tick, { A: 0, DI: 7 }, tick, { A: 1, DI: 3 }, tick, { DI: 8 }, tick,
      { WE: 0, DI: 1 }, tick, { A: 0 }), memory, { DI: DI }),
    solution: circuit(words.concat(pick, mux), ok),
    wrong: [
      { why: '两格的 LD 都接 WE：一写就两格一起写',
        circuit: circuit(words.concat(mux), store.concat(read('A', 'B'), ['IN:WE.P-X1.LD', 'IN:WE.P-X2.LD'])) },
      { why: '读的 MUX 接反了：A=0 读出第 1 格', circuit: circuit(words.concat(pick, mux), store.concat(read('B', 'A'), write('X1', 'X2'))) },
      { why: '写的地址接反了：A=0 写进了第 1 格', circuit: circuit(words.concat(pick, mux), store.concat(read('A', 'B'), write('X2', 'X1'))) },
      { why: 'DO 只接了第 0 格',
        circuit: circuit(words.concat(pick), store.concat(write('X1', 'X2'), [3, 2, 1, 0].map(function (b) { return 'X1.Q' + b + '-OUT:DO' + b + '.P'; }))) },
      { why: '第 0 格的 LD 只看 A：WE=0 也写',
        circuit: circuit(words.concat([pick[0], pick[2]], mux), ok.filter(function (s) { return !/X4\./.test(s); }).concat(['X3.Y-X1.LD'])) },
      { why: '用 A 去挡时钟：CLK=1 时 A 一变，就多写了一次',
        circuit: circuit(words.concat(pick, mux), store.slice(2).concat(read('A', 'B'), ['IN:WE.P-X1.LD', 'IN:WE.P-X2.LD',
          'IN:A.P-X3.A', 'X3.Y-X4.A', 'IN:CLK.P-X4.B', 'IN:A.P-X5.A', 'IN:CLK.P-X5.B', 'X4.Y-X1.CLK', 'X5.Y-X2.CLK'])) }
    ],
    unlocks: 'RAM2',
    hints: [
      '每一格就是一个 REG4，两格一共放两个，把 DI 同时接到两个的 D 上。读出的时候按 A 挑出一格送到 DO，每一位各用一个 MUX 就行。',
      '写入时只能改写第 A 格，所以两个 REG4 的 LD 不能直接都接 WE。不过时钟 CLK 两个都要接上，不要去挡住时钟线。',
      '第 1 格的 LD 应该在 WE=1 且 A=1 的时候才是 1。那么第 0 格的 LD 又该在什么时候为 1 呢？9 个零件就能拿三颗星。',
      '先把读和写分开考虑。两个格子其实可以同时看见 DI 和 CLK，只要没有被选中的那一格收不到装入信号，它里面的数就不会被改写。',
      '第 0 格只有在 WE 有效且 A 为 0 的时候才允许写入。而读出数据不需要等下一拍，只要切换开关 A，输出就应该立刻显示另一格。',
      '两格 REG4 共用 DI 和 CLK。把 WE 和取反的 A 接进与门，控制第 0 格的 LD。WE 和 A 接进另一个与门，控制第 1 格的 LD。用四块 MUX 按 A 选出四位送到 DO。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
