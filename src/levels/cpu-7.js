/* SPICE — level cpu-7: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-7']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. The subtraction of the Nine Chapters: a branch on the sign, a
 * copy to look at, a value restored. Par 12 lines / 237 beats. The step hint 3 leaves: b = b − a. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level, asm, tapes, pairs } = SPICE._lv;

  const gcd = (a, b) => (b ? gcd(b, a % b) : a);
  SPICE._levelDefs.push(level({
    id: 'cpu-7', tier: 'cpu', num: 7, title: '更相减损', mode: 'stage', stage: 'asm', boss: true,
    goal: '每次收两个数（1 到 8），报出它们的最大公约数，再收下一组。办法很老：大的减去小的，一直减到两个数相等。',
    pair: { say: '{a} 和 {b}' },
    palette: ['MOV', 'ADD', 'SUB', 'AND', 'OR', 'IN', 'OUT', 'JZ', 'JMP'],
    // the first or the second number in R0 takes the same number of beats over all tapes (237)
    tapes: tapes([[6, 4, 3, 6, 5, 5], [8, 4, 5, 3, 4, 8], [7, 2, 7, 7, 6, 8], [1, 8, 6, 3, 8, 2]], gcd, ['第一条纸带', '第二条纸带', '第三条纸带', '第四条纸带']),
    every: { what: '1 到 8 的每一对数', tapes: pairs(1, 8, gcd) },
    par: { size: 12, speed: 237 },
    solution: asm('start: IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nMOV R2,R0\nAND R2,#8\nJZ again\nADD R0,R1\nSUB R1,R0\nJMP again\ndone: OUT R1\nJMP start'),
    wrong: [
      { why: '不看谁大，一直用 a 减 b', work: asm('start: IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nJMP again\ndone: OUT R1\nJMP start') },
      { why: '直接在 a 上试最高位：AND 把 a 改坏了', work: asm('start: IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nAND R0,#8\nJZ again\nADD R0,R1\nSUB R1,R0\nJMP again\ndone: OUT R1\nJMP start') },
      { why: '减成负数以后没有把 a 恢复回来', work: asm('start: IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nMOV R2,R0\nAND R2,#8\nJZ again\nSUB R1,R0\nJMP again\ndone: OUT R1\nJMP start') },
      { why: '正负看反了：a 大的时候反而去改 b', work: asm('start: IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nMOV R2,R0\nAND R2,#8\nJZ minus\nJMP again\nminus: ADD R0,R1\nSUB R1,R0\nJMP again\ndone: OUT R1\nJMP start') },
      { why: '报了 a：它已经减成 0 了', work: asm('start: IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nMOV R2,R0\nAND R2,#8\nJZ again\nADD R0,R1\nSUB R1,R0\nJMP again\ndone: OUT R0\nJMP start') },
      { why: '照着四条纸带凑出来的：纸带全对，换一对数就错', work: asm('IN R3\nIN R1\nSUB R3,R1\nSUB R1,#4\nJZ first\nmask: AND R3,#3\nNOP\nfirst: OUT R3\nIN R3\nJZ mask\nNOP\nIN R0\nOUT R0') },
    ],
    hints: [
      '先减一次看看：a − b 是 0，两个数就一样了，报出来。不是 0，再看谁大。',
      '两个数都不超过 8，所以 a 比 b 小的时候，a − b 是负数，最高位是 1。AND #8 只留下最高位，再看 Z 就知道正负。',
      'AND 会把数改掉，先用 MOV 抄一份到 R2 再试。差是正的，它就是新的 a，接着减。差是负的，先加上 b，a 就恢复了，然后呢？',
      '拿 3 和 5 试试。第一次减完 R0 里是 14，也就是四位数里的负 2。加回 5 就恢复成 3，接下来该让 5 减 3。',
      '相等时，刚减完的 R0 已经是 0，要报的是 R1。正差直接再减，负差要先恢复 R0，再从 R1 里减掉它。',
      '先减再判零，用副本的最高位判断差的正负。负差分支做一次 ADD 和一次 SUB。两数相等时输出 R1，再读下一对。'
    ],
    tutorial: [
      { text: 'AND 逐位做与运算。想单看哪一位，就让另一个数只有那一位是 1。', target: 'card:AND', until: 'next' },
      { text: 'OR 逐位做或运算。和 AND 一样，结果全是 0 时，Z 才会亮。', target: 'card:OR', until: 'next' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
