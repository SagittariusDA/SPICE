/* SPICE：静电纪元 — level seq-7 (the tier's last level): puzzle data (parts, layout, steps, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['seq-7']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.7. Combines alu-7 (ALU4, the zero flag), seq-4 (load) and seq-5 (compute from
 * the stored number and store again): the heart of a computer. Par 10 / 178 / 31: ALU4 → a MUX per bit on LD → REG4 →
 * back to ALU4.A; REG4.LD = LD 或 EN (the step hint 3 leaves); Z = NOR(OR(Q3, Q2), OR(Q1, Q0)). No AND in the
 * 零件栏: masking ALU4's inputs to load would need it, and costs more anyway. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, num, bitsOf, steps, rise } = SPICE._lv;

  const F = ['F1', 'F0'], B = ['B3', 'B2', 'B1', 'B0'], Q = ['Q3', 'Q2', 'Q1', 'Q0'];
  const ins = F.concat(B, ['LD', 'EN', 'CLK']), outs = Q.concat(['Z']);
  const op = [function (a, b) { return a & b; }, function (a, b) { return a | b; }, function (a, b) { return (a + b) % 16; }, function (a, b) { return (a - b + 16) % 16; }];
  // the rule of the goal, step by step: acc is the stored number (null: not known yet)
  const accumulator = {
    init: function () { return null; },
    step: function (acc, prev, cur) {
      if (!rise(prev, cur, 'CLK')) return acc;
      if (cur.LD) return num(cur, B);
      return cur.EN && acc !== null ? op[num(cur, F)](acc, num(cur, B)) : acc;
    },
    out: function (acc) { return Object.assign(bitsOf(Q, acc), { Z: acc === null ? null : acc === 0 ? 1 : 0 }); }
  };
  const tick = [{ CLK: 1 }, { CLK: 0 }];   // one clock pulse is two steps
  // ALU4 X1, REG4 X2, load MUX X3 … X6 (bit 3 … 0), OR X7 (REG4.LD), zero detector OR X8, OR X9, NOR X10
  // (the MUX 140 units a row, as in seq-4: tighter, and the fourth has no room where the other three are)
  const parts = [comp('X1', 'ALU4', 260, 320), comp('X2', 'REG4', 640, 220), comp('X3', 'MUX', 460, 108), comp('X4', 'MUX', 460, 240), comp('X5', 'MUX', 460, 380), comp('X6', 'MUX', 460, 520),
    comp('X7', 'OR', 640, 400), comp('X8', 'OR', 780, 400), comp('X9', 'OR', 780, 500), comp('X10', 'NOR', 640, 520)];
  // y, b: the MUX inputs for ALU4.Y and for B (A is picked by LD = 0); a: what ALU4 computes with (REG4's Q or B)
  function path(y, b, a) {
    const w = ['IN:F1.P-X1.F1', 'IN:F0.P-X1.F0', 'IN:CLK.P-X2.CLK'];
    for (let i = 0; i < 4; i++) {
      const n = 3 - i, m = 'X' + (3 + i);
      w.push((a === 'B' ? 'IN:B' + n + '.P' : 'X2.Q' + n) + '-X1.A' + n, 'IN:B' + n + '.P-X1.B' + n, 'X1.Y' + n + '-' + m + '.' + y, 'IN:B' + n + '.P-' + m + '.' + b,
        'IN:LD.P-' + m + '.S', m + '.Y-X2.D' + n, 'X2.Q' + n + '-OUT:Q' + n + '.P');
    }
    return w;
  }
  const take = ['IN:LD.P-X7.A', 'IN:EN.P-X7.B', 'X7.Y-X2.LD'];
  const zero = ['X2.Q3-X8.A', 'X2.Q2-X8.B', 'X2.Q1-X9.A', 'X2.Q0-X9.B', 'X8.Y-X10.A', 'X9.Y-X10.B', 'X10.Y-OUT:Z.P'];
  const ok = path('A', 'B').concat(take, zero);

  SPICE._levelDefs.push(level({
    id: 'seq-7', tier: 'seq', num: 7,
    title: '累加器',
    goal: 'CLK 从 0 变 1 时：LD=1 装入 B；否则 EN=1 按 F 算 ACC 和 B，结果存回 ACC；LD、EN 都是 0 就不变。ACC 为 0 时 Z 亮。',
    mode: 'gate',
    sequence: true, clocks: ['CLK'],
    inputs: ins, outputs: outs,
    groups: [{ name: 'F', bits: F, labels: { 0: '与', 1: '或', 2: '加', 3: '减' } }, { name: 'B', bits: B }, { name: 'ACC', bits: Q }],
    palette: ['ALU4', 'REG4', 'MUX', 'OR', 'NOR', 'NOT'],
    layout: ioLayout(ins, [110, 150, 230, 270, 310, 350, 410, 460, 510], outs, [130, 210, 290, 370, 500]),
    // load 2, add 3 twice, subtract 8: 0, Z lights; 或 6, 与 13, one edge with LD = EN = 0 (keep); then load with EN
    // still 1 (LD comes first, whatever F says), 1 − 14 borrows, load again. ACC goes through 8, 4 and 1 alone, so each
    // wire of the zero detector counts, and the loads tell every two bits apart (tests/seq-steps.test.js)
    tests: steps(ins, outs, [{}, { LD: 1, B: 2 }].concat(tick, { LD: 0, EN: 1, F: 2, B: 3 }, tick, tick, { F: 3, B: 8 }, tick,
      { F: 1, B: 6 }, tick, { F: 0, B: 13 }, tick, { EN: 0, F: 1, B: 2 }, tick, { LD: 1, EN: 1, F: 2, B: 13 }, tick, { B: 1 }, tick,
      { LD: 0, F: 3, B: 14 }, tick, { LD: 1, F: 2, B: 6 }, { CLK: 1 }), accumulator, { F: F, B: B }),
    solution: circuit(parts, ok),
    wrong: [
      { why: 'REG4 的 LD 只接了 EN：EN=0 时装不进 B',
        circuit: circuit(parts.filter(function (c) { return c.id !== 'X7'; }), path('A', 'B').concat(['IN:EN.P-X2.LD'], zero)) },
      { why: 'Z 接了 ALU4 的 Z：那是下一拍的数是不是 0',
        circuit: circuit(parts.slice(0, 7), path('A', 'B').concat(take, ['X1.Z-OUT:Z.P'])) },
      { why: 'MUX 的两个输入接反了：装入时存的是 Y', circuit: circuit(parts, path('B', 'A').concat(take, zero)) },
      { why: 'ALU4 的 A 接了开关 B：算的是 B 和 B', circuit: circuit(parts, path('A', 'B', 'B').concat(take, zero)) },
      { why: 'MUX 按 EN 挑：LD 和 EN 都是 1 时没有装入，又算了一次',
        circuit: circuit(parts, path('B', 'A').concat(take, zero).map(function (s) { return s.replace(/^IN:LD\.P-(X[3-6]\.S)$/, 'IN:EN.P-$1'); })) },
      { why: 'Z 少看了一位：ACC 是 1 时也亮', circuit: circuit(parts, ok.filter(function (s) { return s !== 'X2.Q0-X9.B'; })) }
    ],
    unlocks: 'ACC',
    hints: [
      'ALU4 算，REG4 记：REG4 的 Q 接回 ALU4 的 A，ALU4 的 Y 存回 REG4 的 D。B 和 F 直接从开关来。',
      '装入时 REG4 要收 B 而不是 Y：每一位一个 MUX，按 LD 挑。Z 看的是存着的数：照「四位运算器」那一关，用或门合起来再取反。',
      'REG4 的 LD 只接开关 EN，装入时它不收数；只接开关 LD，算的时候又不收。它在哪几种情况下都得收数？10 个零件就能拿三颗星。',
      '把 LD、EN 同时拨成 1。装入优先，所以送往寄存器的数得是 B。只有两者都为 0 时，寄存器才该关门。',
      '用一个或门管写入，四个 MUX 管写什么。Z 得看已经存下来的数，否则光是拨动 B，灯就可能跟着变。',
      'REG4 的 Q 回送 ALU4 的 A。LD 选运算结果或 B，LD 与 EN 取或控制写入。Q 两两取或再取或非得到 Z。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
