/* SPICE — mod-2s1 · 修理铺先留底 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-2s1', tier: 'mod', num: 2.1, parent: 'mod-2', side: 1,
    title: '修理铺先留底',
    goal: '修理铺的乙账要先于电网甲账落笔。照旧核对两账和点头，给必要指令上锁。铃最多等 6 拍，电网仍能记甲账。',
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
      '从工作台上看看回执是放在哪里的。两本账谁先记下，和限制普通程序修改哪本账，其实是两件不同的事。',
      '先分别检查“点头同意”和“拒绝关灯”两种情况，再看看中途有人插话的时候，之前的检查结果还作不作数。',
      '其实只有很小的一段过程不能让人打断。把这一小段圈出来，想想哪些准备工作可以提前完成？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
