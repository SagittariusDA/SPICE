/* SPICE — mc-4s1 · 一条街交给谁 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-4s1', tier: 'mc', num: 4.1, parent: 'mc-4', side: 1,
    title: '一条街交给谁',
    goal: '二十个街区分给六处据点，每处最多 6 格。地盘和总线轮候顺序都能改，拼完全图必须少于 36 秒。',
    mode: 'stage', stage: 'lanes',
    machine: 'crew',
    crew: {
      w: 5,
      h: 4,
      secs: [2, 5, 8, 6, 4, 3, 5, 2, 4, 4, 3, 2, 5, 2, 6, 4, 6, 3, 4, 5],
      homes: [0, 4, 11, 15, 13, 19],
      talk: 2,
      join: 1,
      cap: 6,
      limit: 36
    },
    tests: [{ limit: 36 }],
    start: { map: [0, 0, 0, 1, 1, 0, 2, 2, 2, 1, 2, 2, 2, 4, 4, 3, 2, 2, 4, 5], ask: [0, 1, 2, 3, 4, 5], turn: false },
    par: { size: 14, speed: 32 },
    solution: { map: [0, 0, 0, 1, 1, 0, 0, 2, 1, 1, 0, 2, 2, 4, 1, 3, 2, 2, 2, 5], ask: [5, 1, 3, 4, 0, 2], turn: false },
    wrong: [
      { why: '沿用旧分区', work: { map: [0, 0, 0, 1, 1, 0, 2, 2, 2, 1, 2, 2, 2, 4, 4, 3, 2, 2, 4, 5], ask: [0, 1, 2, 3, 4, 5], turn: false } },
      { why: '都交给一家，抄本装不下', work: { map: [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 2, 0, 4, 0, 3, 0, 0, 0, 5], ask: [0, 1, 2, 3, 4, 5], turn: false } }
    ],
    hints: [
      '先数一数每一处名下的格数。把超出的那几格挪给隔壁据点，比起挪到城的另一头要少添不少麻烦。',
      '算完格子还要在总线上拼图。两家相邻的边界越长，算完后挤在总线上排队报数的人可能就越多。',
      '先跑一次，再看看最后收工的那一家。它是在忙自己的计算，还是在干等隔壁开口？这两种慢法得拆开处理。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
