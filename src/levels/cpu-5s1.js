/* SPICE — cpu-5s1 · 六秒开门 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'cpu-5s1', tier: 'cpu', num: 5.1, parent: 'cpu-5', side: 1,
    title: '六秒开门',
    goal: '按顺序报出 6、5、4、3、2、1、0。用寄存器记住当前的数。',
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
      '同一个数既可以拿来显示，也可以告诉你还剩几次。',
      '写下头两拍要报的数。先报再减，和先减再报，开头会差几？',
      '刚减到 0 时，打印机已经报过这个 0 了吗？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
