/* SPICE — cpu-5s1 · 六秒开门 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'cpu-5s1', tier: 'cpu', num: 5.1, parent: 'cpu-5', side: 1,
    title: '六秒开门',
    goal: '让倒数牌按顺序报出 6、5、4、3、2、1、0，并用寄存器记住当前的数。',
    mode: 'stage', stage: 'asm',
    palette: ['MOV', 'ADD', 'SUB', 'OUT', 'JZ', 'JMP'],
    tapes: [{ name: '门口倒数牌', tape: [], expect: [6, 5, 4, 3, 2, 1, 0] }],
    par: { size: 6, speed: 25 },
    solution: asm("MOV R0,#6\nloop: OUT R0\nSUB R0,#1\nJZ done\nJMP loop\ndone: OUT #0"),
    wrong: [
      { why: '第一声已经是 5', work: asm("MOV R0,#5\nloop: OUT R0\nSUB R0,#1\nJZ done\nJMP loop\ndone: OUT #0") },
      { why: '最后喊成了 1', work: asm("MOV R0,#6\nloop: OUT R0\nSUB R0,#1\nJZ done\nJMP loop\ndone: OUT #1") }
    ],
    hints: [
      '同一个寄存器里的数，既可以拿来显示在屏幕上，也可以用来告诉你还剩下几次。',
      '写下头两拍准备要报出来的数。先报数再减一，和先减一再报数，开头第一个数会差多少？',
      '数值刚刚减到 0 的那一刻，打印机是不是已经把这个 0 报出来了？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
