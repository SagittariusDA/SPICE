/* SPICE — cpu-6s1 · 双程票 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, asm, tapes, pairs } = SPICE._lv;
  const compute = (a, b) => (2 * a + b) & 15;
  SPICE._levelDefs.push(level({
    id: 'cpu-6s1', tier: 'cpu', num: 6.1, parent: 'cpu-6', side: 1,
    title: '双程票',
    goal: '每次读入单程车费 a 和押金 b，报出 2 × a + b 的低四位，接着算下一张。两项都在 0 到 15 内。',
    mode: 'stage', stage: 'asm',
    palette: ['MOV', 'ADD', 'SUB', 'IN', 'OUT', 'JZ', 'JMP'],
    pair: { say: '2 × {a} + {b}' },
    tapes: tapes([[3, 5, 4, 2], [0, 6, 8, 0], [7, 8, 15, 15]], compute, ['去一趟，回一趟', '免票和免押金', '转过一圈']),
    every: { what: '车费和押金的全部四位组合', tapes: pairs(0, 15, compute) },
    par: { size: 6, speed: 33 },
    solution: asm("start: IN R0\nIN R1\nADD R0,R0\nADD R0,R1\nOUT R0\nJMP start"),
    wrong: [
      { why: '只收一趟', work: asm("start: IN R0\nIN R1\nADD R0,R1\nOUT R0\nJMP start") },
      { why: '押金翻倍', work: asm("start: IN R0\nIN R1\nADD R1,R1\nADD R0,R1\nOUT R0\nJMP start") }
    ],
    hints: [
      '要是押金为 0，票价就剩下哪几部分？',
      '一个寄存器可以同时给加法的两端提供同一个数。',
      '拿车费 3、押金 5 连算两次，第二张票上不能还记着第一张的车费。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
