/* SPICE — cpu-7s2 · 装不满一盒 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm, tapes, pairs } = SPICE._lv;
  const compute = (a, b) => a % b;
  SPICE._levelDefs.push(level({
    id: 'cpu-7s2', tier: 'cpu', num: 7.2, parent: 'cpu-7', side: 2,
    title: '装不满一盒',
    goal: '读零件数 a 和每盒容量 b。a 在 0 到 7 之间，b 在 1 到 7 之间。报出装完整盒后剩下几颗，接着收下一单。',
    mode: 'stage', stage: 'asm',
    palette: ['MOV', 'ADD', 'SUB', 'AND', 'OR', 'IN', 'OUT', 'JZ', 'JMP'],
    pair: { say: '{a} 颗，每盒 {b} 颗' },
    tapes: tapes([[7, 3, 6, 2], [0, 5, 2, 6], [7, 1, 5, 3]], compute, ['整盒和零头', '装不满一盒', '一颗一盒']),
    every: { what: '所有合法的零件数和非零盒容量', tapes: pairs(0, 7, compute, (a, b) => b > 0) },
    par: { size: 9, speed: 103 },
    solution: asm("start: IN R0\nIN R1\nagain: SUB R0,R1\nMOV R2,R0\nAND R2,#8\nJZ again\nADD R0,R1\nOUT R0\nJMP start"),
    wrong: [
      { why: '多减了一次', work: asm("start: IN R0\nIN R1\nagain: SUB R0,R1\nMOV R2,R0\nAND R2,#8\nJZ again\nOUT R0\nJMP start") },
      { why: '拿走的数不够', work: asm("start: IN R0\nIN R1\nagain: SUB R0,#1\nMOV R2,R0\nAND R2,#8\nJZ again\nADD R0,R1\nOUT R0\nJMP start") }
    ],
    hints: [
      '从一堆零件里一次拿走一盒。只有拿不出完整一盒时才该停。',
      '拿 7 颗装每盒 3 颗试试。最后那次试拿之后，四位数看着反倒变大了。',
      '越过零点说明刚试的那盒不算数。怎样才能还原试拿前的抽屉？恰好装完也要能报 0。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
