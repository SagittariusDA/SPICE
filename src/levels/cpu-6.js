/* SPICE — level cpu-6: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-6']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. One idea: a loop that computes, with input, and a second round.
 * Par 9 lines / 169 beats. The step hint 3 leaves: b = 0 needs no test, 16 a leaves nothing in four bits. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level, asm, tapes, pairs } = SPICE._lv;

  const mul = (a, b) => (a * b) & 15;
  SPICE._levelDefs.push(level({
    id: 'cpu-6', tier: 'cpu', num: 6, title: '用加法做乘法', mode: 'stage', stage: 'asm',
    goal: '每次接收两个数 a 和 b，报出它们的乘积 a × b，然后再收下一组。运算器没有乘法，只能一次次相加，而且 b 为 0 时也必须算对。',
    pair: { say: '{a} × {b}' },
    palette: ['MOV', 'ADD', 'SUB', 'IN', 'OUT', 'JZ', 'JMP'],
    // counting down the first or the second number of a pair takes the same number of rounds over all tapes (37)
    tapes: tapes([[3, 5, 4, 2], [5, 0, 0, 6], [7, 2, 2, 6]], mul, ['两组平常的', '有一个是 0', '再来两组']),
    every: { what: '乘积不超过 15 的每一对数', tapes: pairs(0, 15, mul, (a, b) => a * b < 16) },
    par: { size: 9, speed: 169 },
    solution: asm('start: IN R0\nIN R1\nMOV R2,#0\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\ndone: OUT R2\nJMP start'),
    wrong: [
      { why: '第二组没有从 0 攒起：MOV 放到了圈外面', work: asm('MOV R2,#0\nstart: IN R0\nIN R1\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\ndone: OUT R2\nJMP start') },
      { why: '忘了清零：R2 里是什么谁也不知道', work: asm('start: IN R0\nIN R1\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\ndone: OUT R2\nJMP start') },
      { why: '先减再加：少加了一次', work: asm('start: IN R0\nIN R1\nMOV R2,#0\nagain: SUB R1,#1\nJZ done\nADD R2,R0\nJMP again\ndone: OUT R2\nJMP start') },
      { why: '跳回了清零那一行：永远攒不起来', work: asm('start: IN R0\nIN R1\nclear: MOV R2,#0\nADD R2,R0\nSUB R1,#1\nJZ done\nJMP clear\ndone: OUT R2\nJMP start') },
      { why: '报完没有回头：第二组没人收，一直报同一个数', work: asm('IN R0\nIN R1\nMOV R2,#0\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\ndone: OUT R2\nJMP done') },
      { why: '从 a 攒起：多加了一次', work: asm('start: IN R0\nIN R1\nMOV R2,R0\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\ndone: OUT R2\nJMP start') },
    ],
    hints: [
      'a × b 其实就是把 a 连续加上 b 次。三个寄存器就够用了：一个放 a，一个放 b，另一个从 0 开始一点点攒结果。',
      '「游泳馆的秘密客人」里的循环可以直接搬过来用：把循环里的 OUT 换成加 a，记次数的寄存器换成 b。报完结果别忘了跳回开头读下一组。',
      '如果 b 是 0，减 1 就会绕回 15，循环会一口气转十六次。四位数只留得下 16 以内的零头，想想把 a 连加十六次，最后留下的是几？',
      '拿 3 乘 2 走一遍试试：R0 放 3，R1 放 2，R2 从 0 开始。每轮 R2 多 3、R1 少 1。跑完两轮以后，哪个寄存器该送出去报结果？',
      '算 3 乘 2 时，最后一轮 R2 是 6，R1 才是 0，所以要让 JZ 紧跟在给 R1 减 1 的指令后面。而且每次收到下一组数，记得先把 R2 清零。',
      '用 R2 反复累加 R0，同时每轮把 R1 减 1，减到 0 就输出 R2。当乘数为 0 时循环会转满十六次，四位结果刚好绕回 0，不会算错。'
    ],
    tutorial: [
      { text: '新卡片 IN 从纸带收一个数，装进你选的寄存器。纸带空了，它就停下来等。', target: 'card:IN', until: 'next' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
