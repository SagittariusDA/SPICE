/* SPICE — mc-1s1 · 两把打票钳 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-1s1', tier: 'mc', num: 1.1, parent: 'mc-1', side: 1,
    title: '两把打票钳',
    goal: '八条指令在 12 拍内完成。两路都只留低三位，先报第一张票加一的结果，再报第二张减一的结果。',
    mode: 'stage', stage: 'lanes',
    machine: 'pipe',
    pipe: {
      lines: ['IN R0', 'ADD R0,#1', 'IN R2', 'SUB R2,#1', 'AND R2,#7', 'AND R0,#7', 'OUT R0', 'OUT R2'],
      board: [0, 0, 1, 1, 1, 0, 0, 1],
      old: [11, 2, 13, 5],
      limit: 12,
      before: 32
    },
    tests: [{ tape: [4, 3], report: [5, 2] }, { tape: [7, 12], report: [0, 3] }, { tape: [15, 0], report: [0, 7] }],
    start: { cut: [0, 0, 0], by: [0, 0], order: [0, 1, 2, 3, 4, 5, 6, 7] },
    par: { size: 4, speed: 11 },
    solution: { cut: [1, 1, 1], by: [0, 1], order: [0, 2, 1, 3, 5, 4, 6, 7] },
    wrong: [
      { why: '读到刚才的旧值', work: { cut: [1, 1, 1], by: [0, 0], order: [0, 2, 1, 3, 5, 4, 6, 7] } },
      { why: '两张票互换了', work: { cut: [1, 1, 1], by: [1, 1], order: [2, 0, 3, 1, 4, 5, 7, 6] } },
      { why: '全程串着走', work: { cut: [0, 0, 0], by: [0, 0], order: [0, 1, 2, 3, 4, 5, 6, 7] } }
    ],
    hints: [
      '给每把钳子的四行做个记号。各自的先后理清楚，再看两组之间谁在等谁。',
      '一条指令刚写的数，下一条马上要读，读到的可能还是昨天的数。',
      '顺着报错的那一拍往回看。穿插另一张票的工作后，还差几站才等得到新数？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
