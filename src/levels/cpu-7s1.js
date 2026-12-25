/* SPICE — cpu-7s1 · 两头一样长 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm, tapes, pairs } = SPICE._lv;
  const compute = (a, b) => Math.abs(a - b);
  SPICE._levelDefs.push(level({
    id: 'cpu-7s1', tier: 'cpu', num: 7.1, parent: 'cpu-7', side: 1,
    title: '两头一样长',
    goal: '每次读两段长度 a 和 b，都在 1 到 8 之间。报出两段相差多少，只报非负数。算完接着读下一对。',
    mode: 'stage', stage: 'asm',
    palette: ['MOV', 'ADD', 'SUB', 'AND', 'OR', 'IN', 'OUT', 'JZ', 'JMP'],
    pair: { say: '{a} 和 {b} 相差多少' },
    tapes: tapes([[3, 6, 6, 3], [8, 1, 1, 8], [5, 5, 8, 3]], compute, ['换个顺序', '一长一短', '一样长']),
    every: { what: '两段各长 1 到 8 的每一对数', tapes: pairs(1, 8, compute) },
    par: { size: 11, speed: 51 },
    solution: asm("start: IN R0\nIN R1\nSUB R0,R1\nMOV R2,R0\nAND R2,#8\nJZ done\nMOV R1,#0\nSUB R1,R0\nMOV R0,R1\ndone: OUT R0\nJMP start"),
    wrong: [
      { why: '原样报出负差', work: asm("start: IN R0\nIN R1\nSUB R0,R1\nMOV R2,R0\nAND R2,#8\nJZ done\nMOV R1,#0\nSUB R1,R0\ndone: OUT R0\nJMP start") },
      { why: '只查了奇偶', work: asm("start: IN R0\nIN R1\nSUB R0,R1\nMOV R2,R0\nAND R2,#1\nJZ done\nMOV R1,#0\nSUB R1,R0\nMOV R0,R1\ndone: OUT R0\nJMP start") }
    ],
    hints: [
      '试试把 3 减 6 和 6 减 3 写成四位数。哪一位能告诉你相减的方向错了？',
      '差只可能在 −7 到 7 之间。用掩码试符号之前，别把原来的差抹掉。',
      '要把一个负差变成正差，可以想想它与哪个正数相加刚好回到 0。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
