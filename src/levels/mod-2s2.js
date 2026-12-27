/* SPICE — mod-2s2 · 摇头就算了 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-2s2', tier: 'mod', num: 2.2, parent: 'mod-2', side: 2,
    title: '摇头就算了',
    goal: '没人点头就直接退回，两本账都不能留记录。点头时照常记双账、复核同意后关灯。铃最多等 6 拍，电网仍可记甲账。',
    mode: 'stage', stage: 'kernel',
    machine: 'gate',
    inputs: [],
    outputs: [],
    tests: [],
    receipt: 'private',
    start: { lock: { logA: 0, logB: 0, cli: 0, sw: 1, mode: 1 }, gate: ['logB', 'logA', 'nod', 'sw', 'ret'] },
    par: { size: 8, speed: 4 },
    solution: { lock: { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 }, gate: ['nod', 'logA', 'logB', 'cli', 'cmp', 'nod', 'sw', 'ret'] },
    wrong: [
      { why: '拒绝也留记录', work: { lock: { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 }, gate: ['logA', 'logB', 'cli', 'cmp', 'nod', 'sw', 'ret'] } },
      { why: '只在一开始询问', work: { lock: { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 }, gate: ['nod', 'logB', 'logA', 'cli', 'cmp', 'sw', 'ret'] } }
    ],
    hints: [
      '把拒绝关灯的那条路单独拿出来跑一遍。在第一笔记录落下去的时候，屋里人有没有机会先摇头拒绝？',
      '“点头”这个状态是会随时变化的。早些时候问到的那一声同意，隔了好几张指令卡之后，未必还算数。',
      '同一张指令卡其实可以用不止一次。顺着回放找一找，哪一次确认保护住了回执，哪一次确认保护住了灯？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
