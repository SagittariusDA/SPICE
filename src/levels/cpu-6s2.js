/* SPICE — cpu-6s2 · 楼梯送货 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm, tapes, pairs } = SPICE._lv;
  const compute = (a, b) => (a + b * (b + 1) / 2) & 15;
  SPICE._levelDefs.push(level({
    id: 'cpu-6s2', tier: 'cpu', num: 6.2, parent: 'cpu-6', side: 2,
    title: '楼梯送货',
    goal: '读起步费 a 和楼层 b，报出 a + 1 + … + b 的低四位，b 为 0 只收起步费。每张单算完再收下一张。',
    mode: 'stage', stage: 'asm',
    palette: ['MOV', 'ADD', 'SUB', 'IN', 'OUT', 'JZ', 'JMP'],
    pair: { say: '起步 {a}，上 {b} 层' },
    tapes: tapes([[2, 3, 1, 4], [5, 0, 0, 1], [8, 5, 9, 2]], compute, ['两栋楼', '平地和一层', '四位表盘']),
    every: { what: '起步费和楼层从 0 到 15 的每种搭配', tapes: pairs(0, 15, compute) },
    par: { size: 10, speed: 88 },
    solution: asm("start: IN R0\nIN R1\nSUB R1,#0\nJZ done\nloop: ADD R0,R1\nSUB R1,#1\nJZ done\nJMP loop\ndone: OUT R0\nJMP start"),
    wrong: [
      { why: '平地也要绕一圈', work: asm("start: IN R0\nIN R1\nloop: ADD R0,R1\nSUB R1,#1\nJZ done\nJMP loop\ndone: OUT R0\nJMP start") },
      { why: '每一层只收一枚', work: asm("start: IN R0\nIN R1\nSUB R1,#0\nJZ done\nloop: ADD R0,#1\nSUB R1,#1\nJZ done\nJMP loop\ndone: OUT R0\nJMP start") }
    ],
    hints: [
      '先在纸上列出三层的账目。想一想，如果把那几笔加价倒过来收，最后的总数会不会变？',
      '在「用加法做乘法」那一关里，每一轮加的都是同一个数。这一关每轮少加一，哪个数字也正好每轮减一？',
      '一楼只应该加一次。另外再试试零楼的情况，可别让计数器从 0 往下减直接绕回 15。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
