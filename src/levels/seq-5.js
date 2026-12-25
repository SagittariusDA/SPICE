/* SPICE：静电纪元 — level seq-5: puzzle data (parts, layout, steps, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['seq-5']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.5. One idea: the next number is computed from the stored one and stored again at
 * every edge. Par 9 / 76 / 18: REG4 (LD on VDD), + 1 made of NOT, HA, HA, XOR (bit 0 … 3), a load MUX per bit. ADD4
 * for the + 1 passes with ★. The step hint 3 leaves: the carry out of bit 0 is Q0 itself. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, num, bitsOf, steps, rise } = SPICE._lv;

  const D = ['D3', 'D2', 'D1', 'D0'], Q = ['Q3', 'Q2', 'Q1', 'Q0'];
  const ins = D.concat(['LD', 'CLK']), outs = Q;
  // the rule of the goal, step by step: q is the stored number (null: not known yet, and + 1 does not help)
  const counter = {
    init: function () { return null; },
    step: function (q, prev, cur) { return !rise(prev, cur, 'CLK') ? q : cur.LD ? num(cur, D) : q === null ? null : (q + 1) % 16; },
    out: function (q) { return bitsOf(Q, q); }
  };
  const tick = [{ CLK: 1 }, { CLK: 0 }];   // one clock pulse is two steps
  // one row per bit, bit 3 first: XOR X5, HA X4, HA X3, NOT X2 make Q + 1, MUX X6 … X9 pick it or D, REG4 X1 stores
  // (the MUX 140 units a row, as in seq-4: tighter, and the fourth has no room where the other three are)
  const rows = [108, 240, 380, 520];
  const reg = comp('X1', 'REG4', 700, 320);
  const plus1 = [comp('X2', 'NOT', 260, 500), comp('X3', 'HA', 260, 380), comp('X4', 'HA', 260, 240), comp('X5', 'XOR', 260, 100)];
  const mux = rows.map(function (y, i) { return comp('X' + (i + 6), 'MUX', 460, y); });
  const add4 = comp('X2', 'ADD4', 260, 320);
  // inc: the MUX input for Q + 1 (A is picked by LD = 0); ld: what drives REG4.LD
  function frame(inc, ld) {
    const load = inc === 'A' ? 'B' : 'A', w = [ld + '-X1.LD', 'IN:CLK.P-X1.CLK'];
    Q.forEach(function (q) { w.push('X1.' + q + '-OUT:' + q + '.P'); });
    for (let i = 0; i < 4; i++) w.push('X' + (6 + i) + '.Y-X1.D' + (3 - i), 'IN:D' + (3 - i) + '.P-X' + (6 + i) + '.' + load, 'IN:LD.P-X' + (6 + i) + '.S');
    return w;
  }
  function chain(inc) {   // NOT, HA, HA, XOR: Q0 is also the carry into bit 1
    return ['X1.Q0-X2.A', 'X1.Q1-X3.A', 'X1.Q0-X3.B', 'X1.Q2-X4.A', 'X3.C-X4.B', 'X1.Q3-X5.A', 'X4.C-X5.B',
      'X5.Y-X6.' + inc, 'X4.S-X7.' + inc, 'X3.S-X8.' + inc, 'X2.Y-X9.' + inc];
  }
  function adder(cin) {   // ADD4: Q + 0, plus the carry input
    const w = cin ? [cin + '-X2.CIN'] : [];
    for (let b = 3; b >= 0; b--) w.push('X1.Q' + b + '-X2.A' + b, 'X2.S' + b + '-X' + (9 - b) + '.A');
    return w;
  }
  const ok = frame('A', 'VDD.P').concat(chain('A'));

  SPICE._levelDefs.push(level({
    id: 'seq-5', tier: 'seq', num: 5,
    title: '四位计数器',
    goal: 'CLK 从 0 变 1 时：LD=1 装入 D，LD=0 加 1（15 再加 1 回到 0）。刚上电时 Q 未知，得先装入一个数。',
    mode: 'gate',
    sequence: true, clocks: ['CLK'],
    rails: true,
    inputs: ins, outputs: outs,
    groups: [{ name: 'D', bits: D }, { name: 'Q', bits: Q }],
    palette: ['REG4', 'ADD4', 'HA', 'XOR', 'NOT', 'AND', 'OR', 'MUX'],
    layout: Object.assign(ioLayout(ins, [130, 170, 210, 250, 370, 480], outs, [170, 270, 370, 470]), { VDD: { x: 700, y: 60 }, GND: { x: 880, y: 560 } }),
    // load 0 and count 1, 2, 3, 4 (D already says 6 at the last one: it must not matter), load 6 and count 7, 8 (the
    // long carry), load 3, load 15 and count over to 0, 1. The loads tell every two bits apart (tests/seq-steps.test.js)
    tests: steps(ins, outs, [{}, { LD: 1 }].concat(tick, { LD: 0 }, tick, tick, tick, { D: 6 }, tick, { LD: 1 }, tick,
      { LD: 0 }, tick, tick, { LD: 1, D: 3 }, tick, { D: 15 }, tick, { LD: 0 }, tick, { CLK: 1 }), counter, { D: D }),
    solution: circuit([reg].concat(plus1, mux), ok),
    wrong: [
      { why: '最高位没接进位：7 加 1 得不到 8',
        circuit: circuit([reg].concat(plus1, mux), ok.filter(function (s) { return s !== 'X4.C-X5.B'; })) },
      { why: 'MUX 的两个输入接反了：LD=0 时装入，LD=1 时加 1',
        circuit: circuit([reg].concat(plus1, mux), frame('B', 'VDD.P').concat(chain('B'))) },
      { why: 'REG4 的 LD 接了开关 LD：不装入的时候也不计数',
        circuit: circuit([reg].concat(plus1, mux), frame('A', 'IN:LD.P').concat(chain('A'))) },
      { why: 'ADD4 的 CIN 空着：加的是 0，数不动', circuit: circuit([reg, add4].concat(mux), frame('A', 'VDD.P').concat(adder())) },
      { why: '装入时 D3 和 D0 接反了：装 6 看不出来，装 3 就错了',
        circuit: circuit([reg].concat(plus1, mux), ok.map(function (s) { return s === 'IN:D3.P-X6.B' ? 'IN:D0.P-X6.B' : s === 'IN:D0.P-X9.B' ? 'IN:D3.P-X9.B' : s; })) }
    ],
    unlocks: 'CNT4',
    hints: [
      '计数就是每一拍把“现在的数 + 1”存回寄存器：从 REG4 的 Q 算出 Q + 1，再接回它的 D。REG4 每一拍都要收数，LD 接 VDD。',
      '装入和加 1 二选一：每一位一个 MUX，LD=0 选 Q + 1，LD=1 选开关 D。用 ADD4 算 Q + 1 能过关，只有一颗星。',
      '加 1 用不着 ADD4：Q0 取反，Q1、Q2 各用一个 HA 加上低位的进位，Q3 只要一个 XOR。NOT 没有进位引脚，Q0 是几的时候才进位？9 个零件就能拿三颗星。',
      '列出 0 加 1 和 1 加 1。最低位每次都翻转，但只有原本是 1 才会进位。把原来的 Q0 分一根线出来。',
      '把 Q0 送去和 Q1 相加，接着把进位交给 Q2。最高位只管结果，不必再算溢出。用 0111 跳到 1000 检查。',
      'Q0 取反，接着用两块 HA 和一块 XOR 算出其余三位。四块 MUX 按 LD 选择自增值或 D，REG4 的 LD 接 VDD。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
