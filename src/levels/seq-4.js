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
    goal: 'CLK 从 0 变 1 时：LD=1 就把 D 存进来，LD=0 就保持原来的数。Q 是存着的数。',
    mode: 'gate',
    sequence: true, clocks: ['CLK'],
    inputs: ins, outputs: outs,
    groups: [{ name: 'D', bits: D }, { name: 'Q', bits: Q }],
    palette: ['DFF', 'MUX', 'AND', 'OR', 'NOT'],
    layout: ioLayout(ins, [130, 170, 210, 250, 370, 480], outs, rows),
    // store 5, keep it (D says 9); store 9, and while CLK is still 1 change D and LD (nothing may happen: a gated
    // clock would make an edge); keep 9 (D says 10), LD back to 1 while CLK is 1 (again no edge); store 10, keep it,
    // store 5. The numbers held and stored tell every two bits apart and flip each bit both ways, so a crossed or
    // forgotten wire always shows (tests/seq-steps.test.js)
    tests: steps(ins, outs, [{}, { D: 5, LD: 1 }].concat(tick, { D: 9 }, { LD: 0 }, tick,
      { LD: 1 }, { CLK: 1 }, { D: 14 }, { LD: 0 }, { CLK: 0 }, { D: 10 }, { CLK: 1 }, { LD: 1 }, { CLK: 0 }, tick,
      { D: 9, LD: 0 }, tick, { D: 5, LD: 1 }, tick), register, { D: D }),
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
      '四个 DFF 各存一位，CLK 接到每一个。难在 LD=0 时要保持：DFF 每个上升沿都会取 D，躲不开。',
      '别去挡时钟：要是用与门把 CLK 和 LD 合起来，CLK=1 时 LD 一变，就会多出一个上升沿。让 DFF 每一拍都取，只是取的东西要挑。',
      'LD=1 时 DFF 该取开关 D；LD=0 时它取什么，存的数才算没变？每一位用一个 MUX 来挑。8 个零件就能拿三颗星。',
      '只搭第 0 位。把一根线从 DFF 的 Q 拉回 MUX 的一个输入。重写一次旧值，就相当于保持。',
      'LD 放在选择端。它为 0 时选回送的 Q，为 1 时选 D0。先装入一个 1，再试着把开关拨回 0。',
      '每一位都用一个 MUX 向一个 DFF 供数。A 接本位 Q，B 接本位 D，S 接 LD。四只 DFF 共用 CLK。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
