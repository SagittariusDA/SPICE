/* SPICE — cpu-7s2 · 装不满一盒 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm, tapes, pairs } = SPICE._lv;
  const compute = (a, b) => a % b;
  SPICE._levelDefs.push(level({
    id: 'cpu-7s2', tier: 'cpu', num: 7.2, parent: 'cpu-7', side: 2,
    title: '装不满一盒',
    goal: '读零件数 a（0 到 7）和每盒容量 b（1 到 7）。报出装完整盒后剩下几颗，算完接着收下一单。',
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
      '想象面前有一堆零件，每次从中拿走刚好一盒。什么时候该停下来？只有剩下的已经拿不出完整一盒时。',
      '拿 7 颗零件去装每盒 3 颗的盒子试试。最后那次试着拿走一盒之后，四位数看起来反倒变大了。',
      '减到越过零点，说明刚才试拿的那一盒并不算数。怎么才能把抽屉还原回试拿之前？另外，恰好装完时也要能报出 0。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
