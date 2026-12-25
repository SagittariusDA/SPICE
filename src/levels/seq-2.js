/* SPICE：静电纪元 — level seq-2: puzzle data (parts, layout, steps, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['seq-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.2. One idea: a memory with a door: S and R only get through while E = 1. Par
 * 4 / 9 / 6: S = D 且 E, R = 非D 且 E (the step hint 3 leaves), SR. A MUX loop of plain gates is cheaper but fails:
 * when E falls, both AND are 0 for a moment and the stored 1 is lost (a hazard, not a bug of the player's logic). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, steps } = SPICE._lv;

  const ins = ['D', 'E'], outs = ['Q'];
  // the rule of the goal, step by step: q is the stored bit (null: not known yet)
  const latch = {
    init: function () { return null; },
    step: function (q, prev, cur) { return cur.E ? cur.D : q; },
    out: function (q) { return { Q: q }; }
  };
  const parts = [comp('X1', 'NOT', 260, 380), comp('X2', 'AND', 460, 200), comp('X3', 'AND', 460, 400), comp('X4', 'SR', 680, 300)];
  const ok = ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'IN:D.P-X1.A', 'X1.Y-X3.A', 'IN:E.P-X3.B', 'X2.Y-X4.S', 'X3.Y-X4.R', 'X4.Q-OUT:Q.P'];

  SPICE._levelDefs.push(level({
    id: 'seq-2', tier: 'seq', num: 2,
    title: '门控锁存器',
    goal: 'E=1 时 Q 跟着 D 走；E=0 时 Q 就锁住，不管 D 怎么变。',
    mode: 'gate',
    sequence: true, clocks: [],
    inputs: ins, outputs: outs,
    palette: ['SR', 'AND', 'OR', 'NOT', 'NOR'],
    layout: ioLayout(ins, [180, 440], outs, [280]),
    // open: Q follows D; shut with a 1 inside, shut with a 0 inside, and D moves both times; open again on a 1
    tests: steps(ins, outs, [{}, { D: 1 }, { E: 1 }, { D: 0 }, { D: 1 }, { E: 0 }, { D: 0 }, { D: 1 }, { D: 0 },
      { E: 1 }, { E: 0 }, { D: 1 }, { D: 0 }, { D: 1 }, { E: 1 }, { E: 0 }], latch),
    solution: circuit(parts, ok),
    wrong: [
      { why: '没有锁存：Q 直接接 D', circuit: circuit([], ['IN:D.P-OUT:Q.P']) },
      { why: 'R 没受 E 管：E=0 时 D 一变 0 就复位了',
        circuit: circuit([parts[0], parts[1], parts[3]], ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'IN:D.P-X1.A', 'X1.Y-X4.R', 'X2.Y-X4.S', 'X4.Q-OUT:Q.P']) },
      { why: 'R 空着：存进去的 1 再也清不掉',
        circuit: circuit([parts[1], parts[3]], ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X4.S', 'X4.Q-OUT:Q.P']) },
      { why: 'R 是 S 取反：E=0 时 S=0，R 就成了 1，一关门就清零',
        circuit: circuit([parts[0], parts[1], parts[3]], ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X1.A', 'X1.Y-X4.R', 'X2.Y-X4.S', 'X4.Q-OUT:Q.P']) },
      { why: '用与门、或门自己搭的选择器回路：E 变的一瞬间会闪一下，存的值丢了（X）',
        circuit: circuit([comp('X1', 'NOT', 260, 380), comp('X2', 'AND', 460, 200), comp('X3', 'AND', 460, 400), comp('X4', 'OR', 680, 300)],
          ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'IN:E.P-X1.A', 'X1.Y-X3.B', 'X4.Y-X3.A', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Q.P']) }
    ],
    unlocks: 'DLATCH',
    hints: [
      '「记住一位」里造好的 SR 正好用得上：S=1 存 1，R=1 存 0。E=0 的时候，S 和 R 都得是 0，它才会保持不变。',
      'E=1 时，D=1 要变成 S=1：用一个与门把 D 和 E 合起来接 S。R 那边也得受 E 管。',
      '只接好 S，D 从 1 拨到 0 时 Q 还亮着：没人复位它。E=1 时，R 该在 D 是几的时候为 1？4 个零件就能拿三颗星。',
      '把 D 和 E 送进一个 AND，输出接 SR 的 S。再把 D 取反，和 E 进另一个 AND，输出接 R。Q 接灯。E 为 0 时两路都不动。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
