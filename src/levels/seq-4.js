/* SPICE：静电纪元 — level seq-4: puzzle data (parts, layout, steps, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['seq-4']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.4. One idea: a flip-flop takes D at every edge, so "keep" means "store the old
 * value again" (Q back into its own MUX: the step hint 3 leaves), not "stop the clock". Par 8 / 48 / 9: per bit a MUX
 * picks LD ? D : Q into a DFF, CLK straight to all four. A clock gated with AND or OR makes extra edges and fails; a
 * proper clock gate (a latch holds LD while CLK = 1) passes at 38 / 11: cheaper but slower, ★★. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, num, bitsOf, steps, rise } = SPICE._lv;

  const D = ['D3', 'D2', 'D1', 'D0'], Q = ['Q3', 'Q2', 'Q1', 'Q0'];
  const ins = D.concat(['LD', 'CLK']), outs = Q;
  // the rule of the goal, step by step: q is the stored number (null: not known yet)
  const register = {
    init: function () { return null; },
    step: function (q, prev, cur) { return rise(prev, cur, 'CLK') && cur.LD ? num(cur, D) : q; },
    out: function (q) { return bitsOf(Q, q); }
  };
  const tick = [{ CLK: 1 }, { CLK: 0 }];   // one clock pulse is two steps
  // one row per bit, bit 3 first: DFF X1 … X4, MUX X5 … X8. 140 units a row, the lamps too: a MUX is 108 tall and a
  // part dropped on the board keeps 20 units from the others, so with tighter rows the fourth one jumps away. (The
  // first MUX 8 units lower: clear of the goal in a 1024×600 window; dropped there it lands on the grid, at 100)
  const rows = [100, 240, 380, 520], muxRows = [108, 240, 380, 520];
  const dff = rows.map(function (y, i) { return comp('X' + (i + 1), 'DFF', 640, y); });
  const mux = muxRows.map(function (y, i) { return comp('X' + (i + 5), 'MUX', 420, y); });
  // keep, take: the MUX inputs for Q and D (A is picked by LD = 0, B by LD = 1); without them the DFF take D straight
  function wires(keep, take) {
    const w = [];
    for (let i = 0; i < 4; i++) {
      const b = 3 - i, d = 'X' + (i + 1), m = 'X' + (i + 5);
      if (keep) w.push(d + '.Q-' + m + '.' + keep, 'IN:D' + b + '.P-' + m + '.' + take, 'IN:LD.P-' + m + '.S', m + '.Y-' + d + '.D');
      else w.push('IN:D' + b + '.P-' + d + '.D');
      w.push(d + '.Q-OUT:Q' + b + '.P');
    }
    return w;
  }
  const clock = function (from) { return dff.map(function (c) { return from + '-' + c.id + '.CLK'; }); };
  const ok = wires('A', 'B').concat(clock('IN:CLK.P'));

  SPICE._levelDefs.push(level({
    id: 'seq-4', tier: 'seq', num: 4,
    title: '四位寄存器',
    goal: 'CLK 从 0 变 1 时，如果 LD=1 就把 D 存进来，如果 LD=0 就保持原来的数不变。Q 输出当前存着的数。',
    mode: 'gate',
    sequence: true, clocks: ['CLK'],
    inputs: ins, outputs: outs,
    groups: [{ name: 'D', bits: D }, { name: 'Q', bits: Q }],
    palette: ['DFF', 'MUX', 'AND', 'OR', 'NOT'],
    layout: ioLayout(ins, [130, 170, 210, 250, 370, 480], outs, rows),
    // Store 11 (1011) while the next question brings 5. Change D and LD while CLK is high: no extra edge.
    // Store 5, then 13, then 4. The held and loaded values distinguish the four data wires.
    tests: steps(ins, outs, [{}, { D: 11, LD: 1 }].concat(tick, { D: 5 }, { LD: 0 }, tick,
      { LD: 1 }, { CLK: 1 }, { D: 10 }, { LD: 0 }, { CLK: 0 }, { D: 13 }, { CLK: 1 }, { LD: 1 }, { CLK: 0 }, tick,
      { D: 2, LD: 0 }, tick, { D: 4, LD: 1 }, tick), register, { D: D }),
    solution: circuit(dff.concat(mux), ok),
    wrong: [
      { why: '没有 MUX：每个上升沿都存，LD 不起作用', circuit: circuit(dff, wires().concat(clock('IN:CLK.P'))) },
      { why: '用与门挡时钟：CLK=1 时 LD 一变，就多出一个上升沿',
        circuit: circuit(dff.concat([comp('X5', 'AND', 420, 440)]), wires().concat(['IN:CLK.P-X5.A', 'IN:LD.P-X5.B'], clock('X5.Y'))) },
      { why: 'MUX 的两个输入接反了：LD=0 时反而存', circuit: circuit(dff.concat(mux), wires('B', 'A').concat(clock('IN:CLK.P'))) },
      { why: '第 1 位忘了接回 Q：保持的那一拍它变成 0',
        circuit: circuit(dff.concat(mux), ok.filter(function (s) { return s !== 'X3.Q-X7.A'; })) },
      { why: '用窄脉冲当时钟（CLK 与 非CLK，再与 LD）：脉冲比 DFF 的延迟还短，存不稳（X）',
        circuit: circuit(dff.concat([comp('X5', 'NOT', 260, 540), comp('X6', 'AND', 420, 520), comp('X7', 'AND', 420, 420)]),
          wires().concat(['IN:CLK.P-X5.A', 'IN:CLK.P-X6.A', 'X5.Y-X6.B', 'X6.Y-X7.A', 'IN:LD.P-X7.B'], clock('X7.Y'))) },
      { why: '用或门挡时钟：LD 从 1 变 0 时多出一个上升沿',
        circuit: circuit(dff.concat([comp('X5', 'OR', 420, 440), comp('X6', 'NOT', 260, 520)]),
          wires().concat(['IN:CLK.P-X5.A', 'IN:LD.P-X6.A', 'X6.Y-X5.B'], clock('X5.Y'))) }
    ],
    unlocks: 'REG4',
    hints: [
      '四个 DFF 各自存一位数据，时钟 CLK 接到每一个 DFF 上。难点在于 LD=0 时要保持旧数，因为 DFF 每个上升沿都会取一次 D，躲不开。',
      '不要去挡住时钟线：如果用与门把 CLK 和 LD 合起来，在 CLK=1 时 LD 一变就会多出一个假上升沿。应该让 DFF 每一拍都取值，只是把要取的数先挑好。',
      'LD=1 时 DFF 该取新来的开关 D；那 LD=0 时它该取什么，存着的数才算没变？给每一位配一个 MUX 来挑选，8 个零件就能拿三颗星。',
      '先试着只搭第 0 位。从 DFF 的输出 Q 拉一根线，送回 MUX 的其中一个输入。只要重写一次旧值，就相当于保持原样。',
      '把 LD 接到选择端上：LD=0 时选送回来的旧值 Q，LD=1 时选新的输入 D0。接好后先装入一个 1，再试着把开关拨回 0 看看。',
      '给每一位都放一个 MUX 和一个 DFF，MUX 的输出给 DFF 的 D。MUX 的 A 接本位 Q、B 接本位 D、S 接 LD；四只 DFF 共用同一个时钟 CLK。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
