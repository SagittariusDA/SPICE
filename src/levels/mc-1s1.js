/* SPICE — mc-1s1 · 两把打票钳 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-1s1', tier: 'mc', num: 1.1, parent: 'mc-1', side: 1,
    title: '两把打票钳',
    goal: '八条指令要在 12 拍以内完成。两路都只留低三位，先报第一张票加一的结果，再报第二张票减一的结果。',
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
      '先给每一把钳子各自对应的四行指令做个记号。把各自的先后理清楚，再看看两组之间有没有谁在等谁。',
      '前一条指令刚刚算出来的数，紧跟着的下一条马上就要读。这时候去寄存器里拿，读到的可能还是昨天的旧数。',
      '顺着报错的那一拍往回看。把另一张票的工作穿插进来以后，还差几拍才能等得到新数？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
