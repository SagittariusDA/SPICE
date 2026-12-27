/* SPICE — cpu-5s2 · 一蓝一白 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'cpu-5s2', tier: 'cpu', num: 5.2, parent: 'cpu-5', side: 2,
    title: '一蓝一白',
    goal: '依次报出 2、11，把这一对数重复 12 次，最后只报一次 7。程序最多 16 行。',
    mode: 'stage', stage: 'asm',
    palette: ['MOV', 'ADD', 'SUB', 'OUT', 'JZ', 'JMP'],
    tapes: [{ name: '十二套工服', tape: [], expect: [2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 2, 11, 7] }],
    par: { size: 7, speed: 61 },
    solution: asm("MOV R1,#12\nscan: OUT #2\nOUT #11\nSUB R1,#1\nJZ done\nJMP scan\ndone: OUT #7"),
    wrong: [
      { why: '多扫了一套', work: asm("MOV R1,#13\nscan: OUT #2\nOUT #11\nSUB R1,#1\nJZ done\nJMP scan\ndone: OUT #7") },
      { why: '回头只扫白章', work: asm("MOV R1,#12\nOUT #2\nscan: OUT #11\nSUB R1,#1\nJZ done\nJMP scan\ndone: OUT #7") }
    ],
    hints: [
      '算下来一共要亮二十四次，可是四位寄存器装不下这么大的数。试着换一种计数单位来数。',
      '先拿一套工服完整走一遍流程。看看从哪一行跳回去，能让下一套工服又从蓝章开始扫？',
      '把“报收工”那一步单独写在纸上。只有当最后一套工服离开时，程序才应该走到那一行。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
