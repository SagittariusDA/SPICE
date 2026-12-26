/* SPICE：静电纪元 — level seq-3: puzzle data (parts, layout, steps, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['seq-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v15-seq.md §2.3. The first clock (a push button: held = 1). One idea: two latches that are never
 * open together turn "while E = 1" into "at the moment CLK rises". Par 3 / 9 / 9: master DLATCH on 非CLK, slave on
 * CLK (which of the two takes the NOT is the step hint 3 leaves). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, steps, rise } = SPICE._lv;

  const ins = ['D', 'CLK'], outs = ['Q'];
  // the rule of the goal, step by step: q is the stored bit (null: not known yet)
  const flipflop = {
    init: function () { return null; },
    step: function (q, prev, cur) { return rise(prev, cur, 'CLK') ? cur.D : q; },
    out: function (q) { return { Q: q }; }
  };
  const parts = [comp('X1', 'NOT', 260, 360), comp('X2', 'DLATCH', 460, 260), comp('X3', 'DLATCH', 680, 260)];
  // master: the latch that takes D, slave: the one that shows Q; enM, enS: what opens each of them
  function pair(enM, enS) {
    return ['IN:CLK.P-X1.A', 'IN:D.P-X2.D', enM + '-X2.E', 'X2.Q-X3.D', enS + '-X3.E', 'X3.Q-OUT:Q.P'];
  }

  SPICE._levelDefs.push(level({
    id: 'seq-3', tier: 'seq', num: 3,
    title: '主从触发器',
    goal: 'Q 只在 CLK 从 0 变到 1 的那一瞬取 D 的值；其余时间不管 D 怎么变化，Q 都保持不变。',
    mode: 'gate',
    sequence: true, clocks: ['CLK'],
    inputs: ins, outputs: outs,
    palette: ['DLATCH', 'SR', 'NOT', 'AND', 'OR', 'NOR'],
    layout: ioLayout(ins, [240, 440], outs, [260]),
    // D moves while CLK is 1 and while it is 0; four rising edges take 1, 0, 1, 0
    tests: steps(ins, outs, [{}, { D: 1 }, { CLK: 1 }, { D: 0 }, { CLK: 0 }, { D: 1 }, { D: 0 }, { CLK: 1 }, { CLK: 0 },
      { D: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { D: 1 }, { CLK: 0 }], flipflop),
    solution: circuit(parts, pair('X1.Y', 'IN:CLK.P')),
    wrong: [
      { why: '只有一个锁存器：CLK=1 时 D 一变 Q 就跟着变',
        circuit: circuit([parts[1]], ['IN:D.P-X2.D', 'IN:CLK.P-X2.E', 'X2.Q-OUT:Q.P']) },
      { why: '主从两级都接 CLK：一起开，一起关',
        circuit: circuit([parts[1], parts[2]], pair('IN:CLK.P', 'IN:CLK.P').slice(1)) },
      { why: '非门接反了一级：成了下降沿取值', circuit: circuit(parts, pair('IN:CLK.P', 'X1.Y')) },
      // the cheapest circuit a search finds below par (cost 7): it fails on the hold rule (CONTRACT §5)
      { why: '用 CLK 与 非CLK 造一个窄脉冲去开锁存器：脉冲比锁存器的延迟还短，存不稳（X）',
        circuit: circuit([comp('X1', 'DLATCH', 680, 260), comp('X2', 'NOT', 260, 360), comp('X3', 'AND', 460, 400)],
          ['IN:D.P-X1.D', 'X3.Y-X1.E', 'IN:CLK.P-X2.A', 'IN:CLK.P-X3.A', 'X2.Y-X3.B', 'X1.Q-OUT:Q.P']) }
    ],
    unlocks: 'DFF',
    hints: [
      '一个 D 锁存器在 E=1 期间一直是敞开的，D 一变 Q 就跟着变。如果想只在“那一下”取值，得把两个锁存器排成一队，像船闸的两道门那样轮流开合。',
      '前面一个叫主锁存器，接输入 D；后面一个叫从锁存器，接主的 Q，从的 Q 再接到灯。两道门不能同时打开，所以一个的 E 直接接 CLK，另一个的 E 要先过一个非门。',
      '哪一个直接接 CLK，哪一个先接非门呢？在 CLK=1 时灯 Q 会跟着主走，这时候主的门必须关上，新的 D 才进不来。3 个零件就能拿三颗星。',
      '试着把 CLK 停在 0，然后来回拨动 D。这时候第一个锁存器应该跟着 D 变化，第二个必须稳稳守住原来的值不动。',
      '把 CLK 拨到 1 时，两个锁存器就要互换职责了。也就是说，两只 E 引脚需要接上一对正好相反的信号。',
      '第一个 DLATCH 的 D 接输入 D，E 接取反后的 CLK，再把它的 Q 接到第二个 DLATCH 的 D。第二个的 E 直接接 CLK，Q 接到输出灯，这样就能只在上升沿锁存数据。'
    ],
    // the first clock: what ↑ and ↓ mean, and that CLK is a button to hold (its tip needs a mouse, a phone has none)
    tutorial: [
      { text: 'CLK 是英文 Clock 的缩写，指的是时钟信号。它从 0 变到 1 叫上升沿 ↑，从 1 变回 0 叫下降沿 ↓。', target: 'truth', until: 'next' },
      { text: '平时时钟由振荡器自动打拍子，这一关先用按钮代替它：按住就是 1，松开就是 0。你按一下 CLK 试试。', target: 'input:CLK', until: 'toggled' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
