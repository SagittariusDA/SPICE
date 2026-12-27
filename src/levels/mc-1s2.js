/* SPICE — mc-1s2 · 算完再借 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-1s2', tier: 'mc', num: 1.2, parent: 'mc-1', side: 2,
    title: '算完再借',
    goal: '八条指令要在 12 拍内完成。依次报出两车总重和后车减前车的差，都只留低四位；纸带的两个输入也得按原顺序收。',
    mode: 'stage', stage: 'lanes',
    machine: 'pipe',
    pipe: {
      lines: ['IN R0', 'MOV R1,R0', 'IN R2', 'ADD R1,R2', 'OUT R1', 'MOV R3,R2', 'SUB R3,R0', 'OUT R3'],
      board: [0, 0, 1, 0, 0, 1, 1, 1],
      old: [11, 2, 13, 5],
      limit: 12,
      before: 32
    },
    tests: [{ tape: [4, 3], report: [7, 15] }, { tape: [7, 12], report: [3, 5] }, { tape: [15, 0], report: [15, 1] }],
    start: { cut: [0, 0, 0], by: [0, 0], order: [0, 1, 2, 3, 4, 5, 6, 7] },
    par: { size: 4, speed: 11 },
    solution: { cut: [1, 1, 1], by: [0, 1], order: [0, 2, 1, 5, 3, 6, 4, 7] },
    wrong: [
      { why: '读到刚才的旧值', work: { cut: [1, 1, 1], by: [0, 0], order: [0, 2, 1, 5, 3, 6, 4, 7] } },
      { why: '两张票互换了', work: { cut: [1, 1, 1], by: [1, 1], order: [0, 2, 1, 5, 3, 6, 7, 4] } },
      { why: '全程串着走', work: { cut: [0, 0, 0], by: [0, 0], order: [0, 1, 2, 3, 4, 5, 6, 7] } }
    ],
    hints: [
      '这两项计算都得用到两台车的读数。拿笔圈出来，看看每个原数最后一次被用到是在哪一行？',
      '先看看哪一条指令正等着第二个输入进来。在等待的这一段工夫里，另一条指令能不能提前先做？',
      '要是总重算对了，两车之差却不对，就顺着减法那一条线查过去，看看它拿到的到底是哪一拍的值。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
