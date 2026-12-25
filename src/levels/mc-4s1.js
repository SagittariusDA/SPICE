/* SPICE — mc-4s1 · 一条街交给谁 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-4s1', tier: 'mc', num: 4.1, parent: 'mc-4', side: 1,
    title: '一条街交给谁',
    goal: '二十格分给六处，每处最多 6 格。地盘和总线次序都能改，拼完全图要少于 36 秒。',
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
      '先看每处名下的格数。超出的几格挪给隔壁，比挪去城的另一头少添麻烦。',
      '算完还要拼图。两家相邻的边界越长，挤在总线上的人可能越多。',
      '跑一次再看最后收工的那家。它是在忙自己的活，还是在等隔壁开口？这两种慢法要分开治。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
