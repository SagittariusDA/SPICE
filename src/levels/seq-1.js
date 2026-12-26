/* SPICE：静电纪元 — level seq-1: puzzle data (parts, layout, steps, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['seq-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.1. The first sequence level (CONTRACT §6: tests are steps in order, the state
 * carries over) and a guided tutorial, like alu-1. New idea: feedback = memory, and nobody knows a latch's value at
 * power-on. Par 2 / 8 / 6: two cross-coupled NOR; the step hint 3 leaves is which of them takes R. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, steps } = SPICE._lv;

  const ins = ['S', 'R'], outs = ['Q', 'QN'];
  // the rule of the goal, step by step: q is the stored bit (null: not known yet). S and R are never both 1
  const latch = {
    init: function () { return null; },
    step: function (q, prev, cur) { return cur.S ? 1 : cur.R ? 0 : q; },
    out: function (q) { return { Q: q, QN: q === null ? null : 1 - q }; }
  };
  const nor = [comp('X1', 'NOR', 480, 180), comp('X2', 'NOR', 480, 400)];
  const ok = ['IN:R.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:S.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:QN.P'];

  SPICE._levelDefs.push(level({
    id: 'seq-1', tier: 'seq', num: 1,
    title: '记住一位',
    goal: 'S=1 时把 Q 点亮（置位），R=1 时把 Q 熄灭（复位），S 和 R 都是 0 时 Q 保持不变。QN 的值始终和 Q 相反。',
    mode: 'gate',
    sequence: true, clocks: [],
    inputs: ins, outputs: outs,
    palette: ['NOR', 'OR', 'NOT'],
    layout: ioLayout(ins, [180, 400], outs, [180, 400]),
    // set, hold, reset, hold; then each twice in a row: a second S (or R) changes nothing
    tests: steps(ins, outs, [{}, { S: 1 }, { S: 0 }, { R: 1 }, { R: 0 }, { S: 1 }, { S: 0 }, { S: 1 }, { S: 0 },
      { R: 1 }, { R: 0 }, { R: 1 }, { R: 0 }], latch),
    solution: circuit(nor, ok),
    wrong: [
      { why: '没有回路：Q 直接接 S，S 一拨回去就忘了',
        circuit: circuit([comp('X1', 'NOT', 480, 400)], ['IN:S.P-OUT:Q.P', 'IN:S.P-X1.A', 'X1.Y-OUT:QN.P']) },
      { why: 'S 和 R 接反了：S 一拨，Q 反而灭',
        circuit: circuit(nor, ['IN:S.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:R.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:QN.P']) },
      { why: '只接了一半回路：QN 不看 Q',
        circuit: circuit(nor, ['IN:R.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:S.P-X2.A', 'IN:R.P-X2.B', 'X2.Y-OUT:QN.P']) },
      { why: 'QN 没接灯', circuit: circuit(nor, ok.filter(function (s) { return s !== 'X2.Y-OUT:QN.P'; })) }
    ],
    unlocks: 'SR',
    hints: [
      '想让电路记住状态，输出就得绕回来接到输入上，让回路咬住自己的尾巴。记住或非门的规律：只要有一个输入是 1，它的输出就一定是 0。',
      '用两个或非门：一个输出 Q，一个输出 QN，把各自的输出接到对方的一个输入上，围成一个圈。剩下的两个输入引脚，一个接 S，一个接 R。',
      '圈围好了，可是把 S 拨到 1 时灯 Q 反而灭了？因为或非门只要有一个输入变成 1，自己的输出就会被压成 0。想想 R=1 的时候，应该被压灭的是哪一盏灯？',
      '用两块 NOR。第一块接 R、输出接 Q，第二块接 S、输出接 QN，再把每一块的输出接回另一块空着的输入脚。这样松开开关以后，信号还能在圈里继续保持下去。'
    ],
    // guided (CONTRACT §6, like alu-1): the bubbles place both NOR and ask for every wire of the reference, then the
    // player sees it remember: S on, S back off (each flip is a 'toggled'), and the last bubble says what happened.
    // QN goes to the first gate before Q goes to the second: so the live board closes the loop with Q out, and the
    // flip of S is seen to light it (the other way round Q would be lit before anybody touched S)
    tutorial: [
      { text: '这一层级的电路会记住之前的状态，所以表里一行代表一步：从上往下按顺序执行，上一步留下的状态会带进下一步。', target: 'truth', until: 'next' },
      { text: '表里的「?」表示未知，刚上电时谁也不知道 Q 是 0 还是 1；「–」表示不检查，那一步输出是几都可以。', target: 'truth', until: 'next' },
      { text: '先从零件栏放一个或非门到画布上，它的输出就是红灯 Q。', target: 'palette:NOR', until: 'placed:NOR' },
      { text: '把开关 R 接到这个或非门上圈出来的输入引脚上。', target: 'pin:X1.A', until: 'wire:IN:R.P-X1.A' },
      { text: '把这个或非门的输出接到灯 Q 上。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:Q.P' },
      { text: '再放第二个或非门到画布上，它的输出用来接绿灯 QN。', target: 'palette:NOR', until: 'placed:NOR' },
      { text: '把开关 S 接到第二个或非门上圈出来的输入引脚上。', target: 'pin:X2.A', until: 'wire:IN:S.P-X2.A' },
      { text: '把第二个或非门的输出接到灯 QN 上。', target: 'pin:X2.Y', until: 'wire:X2.Y-OUT:QN.P' },
      { text: '把灯 QN 那一路的输出接回第一个或非门空着的输入引脚上。', target: 'pin:X1.B', until: 'wire:X2.Y-X1.B' },
      { text: '再把灯 Q 那一路的输出接回第二个或非门空着的输入引脚上，这样整个回路就闭上了。', target: 'pin:X2.B', until: 'wire:X1.Y-X2.B' },
      { text: '现在拨一下开关 S，你会看到灯 Q 亮起来了。', target: 'input:S', until: 'toggled' },
      { text: '再把开关 S 拨回 0，看看灯 Q 会不会灭掉。', target: 'input:S', until: 'toggled' },
      { text: '灯 Q 还一直亮着，说明它记住刚才的报警了！点「运行测试」，一步一步检查整张表。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
