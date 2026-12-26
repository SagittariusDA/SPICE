/* SPICE — mod-2s1 · 修理铺先留底 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-2s1', tier: 'mod', num: 2.1, parent: 'mod-2', side: 1,
    title: '修理铺先留底',
    goal: '修理铺的乙账要先于电网甲账落笔。照旧核对两账和点头，给必要的指令上锁。铃最多等 6 拍，电网还能记甲账。',
    mode: 'stage', stage: 'kernel',
    machine: 'gate',
    inputs: [],
    outputs: [],
    tests: [],
    receipt: 'first',
    start: { lock: { logA: 0, logB: 1, cli: 1, sw: 0, mode: 0 }, gate: ['logA', 'logB', 'cmp', 'nod', 'sw', 'ret'] },
    par: { size: 7, speed: 4 },
    solution: { lock: { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 }, gate: ['logB', 'logA', 'cli', 'cmp', 'nod', 'sw', 'ret'] },
    wrong: [
      { why: '甲账先落笔', work: { lock: { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 }, gate: ['logA', 'logB', 'cli', 'cmp', 'nod', 'sw', 'ret'] } },
      { why: '没确认两边都写好', work: { lock: { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 }, gate: ['logB', 'logA', 'cli', 'nod', 'sw', 'ret'] } }
    ],
    hints: [
      '从工作台上看看回执放在哪里。两本账谁先记，和哪本限制普通程序改，是两件事。',
      '先检查点头与拒绝两种情形，再看看有人插话时，之前的检查还作不作数。',
      '只有一小段不能让人打断。把那一段圈出来，想想哪些事能够提前完成。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
