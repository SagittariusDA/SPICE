/* SPICE — mc-4s2 · 赶在熄灯前 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-4s2', tier: 'mc', num: 4.2, parent: 'mc-4', side: 2,
    title: '赶在熄灯前',
    goal: '二十格的新耗时都印在图上了。每处最多 6 格，拼图必须少于 35 秒。请重新调整分区和总线轮候顺序。',
    mode: 'stage', stage: 'lanes',
    machine: 'crew',
    crew: {
      w: 5,
      h: 4,
      secs: [9, 3, 2, 5, 7, 9, 2, 2, 8, 4, 7, 8, 3, 4, 7, 5, 3, 8, 3, 9],
      homes: [0, 4, 11, 15, 13, 19],
      talk: 2,
      join: 1,
      cap: 6,
      limit: 35
    },
    tests: [{ limit: 35 }],
    start: { map: [0, 0, 0, 1, 1, 0, 0, 2, 1, 1, 2, 2, 2, 4, 4, 3, 3, 3, 5, 5], ask: [0, 1, 2, 3, 4, 5], turn: false },
    par: { size: 15, speed: 33 },
    solution: { map: [0, 0, 1, 1, 1, 0, 0, 2, 1, 1, 3, 2, 2, 4, 5, 3, 3, 5, 5, 5], ask: [5, 3, 4, 1, 2, 0], turn: true },
    wrong: [
      { why: '沿用旧分区', work: { map: [0, 0, 0, 1, 1, 0, 0, 2, 1, 1, 2, 2, 2, 4, 4, 3, 3, 3, 5, 5], ask: [0, 1, 2, 3, 4, 5], turn: false } },
      { why: '都交给一家，抄本装不下', work: { map: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 2, 0, 4, 0, 3, 0, 0, 0, 5], ask: [0, 1, 2, 3, 4, 5], turn: false } },
      { why: '慢了一秒的排队次序', work: { map: [0, 0, 1, 1, 1, 0, 0, 2, 1, 1, 3, 2, 2, 4, 5, 3, 3, 5, 5, 5], ask: [5, 4, 3, 2, 1, 0], turn: false } }
    ],
    hints: [
      '不要按格数去平均分配。每个格子里印的数字就是要花的秒数，先算一算最忙的那一家手里压了多少秒。',
      '有的格子自己明明很快就算完了，可隔壁却一直在等它通报。顺着时间条去找一找最后发出的那几声。',
      '地盘先不动，也可以试试看两种不同的总线轮候顺序。记下哪一家是最后收齐消息的，再决定要不要让它的邻居先报。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
