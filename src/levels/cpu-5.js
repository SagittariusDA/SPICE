/* SPICE — level cpu-5: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-5']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. One idea: a loop with a count in a register, on the machine of
 * the four levels before. Par 7 lines / 51 beats. The step hint 3 leaves: the count 10. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level, asm } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'cpu-5', tier: 'cpu', num: 5, title: '游泳馆的秘密客人', mode: 'stage', stage: 'asm',
    goal: '给二十台座椅各报一个 5（表示在游泳馆放松），再报一个 9（表示开门）。寄存器最大只装得下 15，想想怎么凑出二十次。',
    codesOut: { 5: '游泳馆', 9: '开门' },
    palette: ['MOV', 'ADD', 'SUB', 'OUT', 'JZ', 'JMP'],
    tapes: [{ name: '二十台座椅', tape: [], expect: new Array(20).fill(5).concat([9]) }],
    par: { size: 7, speed: 51 },
    solution: asm('MOV R2,#10\nagain: OUT #5\nOUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9'),
    wrong: [
      { why: '每圈只报一次：报了 10 台就开门', work: asm('MOV R2,#10\nagain: OUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9') },
      { why: '跳回了第 0 行：次数又被装回去，永远报不完', work: asm('again: MOV R2,#10\nOUT #5\nOUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9') },
      { why: '先减再报：最后一圈没报就出去了', work: asm('MOV R2,#10\nagain: SUB R2,#1\nJZ door\nOUT #5\nOUT #5\nJMP again\ndoor: OUT #9') },
      { why: '少了 JMP：报两台就开门', work: asm('MOV R2,#10\nagain: OUT #5\nOUT #5\nSUB R2,#1\nJZ door\ndoor: OUT #9') },
      { why: '没装次数就开始减：R2 里是什么谁也不知道', work: asm('again: OUT #5\nOUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9') },
      { why: '装了 4：二十台只报了八台', work: asm('MOV R2,#4\nagain: OUT #5\nOUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9') },
    ],
    hints: [
      '先搭一个基本的循环：每转一圈报一次 5，把记次数的寄存器减 1，减到 0 就跳出循环，不然就跳回去继续报。',
      'JZ 看的是刚才那次减法的结果：如果是 0，就跳到报 9 开门的那一行；不是 0，就顺着念下一行，用 JMP 跳回循环的开头。',
      '一个四位寄存器最多装到 15，装不下 20。如果在循环里放两张 OUT #5，每转一圈就会报两台，那开头该装几呢？',
      '先把计数器装成 10。记住要等两次报 5 都执行完以后再减 1，要是放在两次输出中间，最后一台就容易被漏掉。',
      '把 JZ 紧跟在减法指令后面，让数到 0 的那一圈直接跳去开门。平时则用 JMP 跳回第一张 OUT，千万别跳回开头初始化那一行。',
      '让 R2 从 10 开始倒数，每轮循环输出两个 5，再给 R2 减 1。归零就用 JZ 跳去输出 9 开门，否则用 JMP 跳回第一张 OUT。'
    ],
    tutorial: [
      { text: '译码器、程序计数器、寄存器堆和总线全在这块板上了。这回不用接线，而是写程序：不用自己拨十二位二进制，改用助记符来写。', target: 'comp:XCTL', until: 'next' },
      { text: '点一下卡片 MOV，把它放到第 0 行。它用来把循环次数装进寄存器 R2 里。', target: 'card:MOV', until: 'work:line:0:MOV' },
      { text: '点一下刚放好的卡片，把「收」改成 R2，再点 ＋ 把数字调到 3。', target: 'operands', until: 'work:word:0:MOV R2,#3' },
      { text: '接着放一张 OUT 卡片，点 ＋ 把要报的数调到 5。', target: 'card:OUT', until: 'work:word:1:OUT #5' },
      { text: '再放一张 SUB 卡片，把「收」也改成 R2。这样每报一台，R2 就减 1。', target: 'card:SUB', until: 'work:word:2:SUB R2,#1' },
      { text: '再放一张 JZ 卡片：要是刚才减出 0，它就会跳走。点 ＋ 号改行号，让它跳到第 5 行。', target: 'card:JZ', until: 'work:word:3:JZ 5' },
      { text: '最后放一张 JMP 卡片，再点第 1 行：只要还没减到 0，就跳回第 1 行接着报。', target: 'card:JMP', jumpTo: 1, until: 'work:word:4:JMP 1' },
      { text: '现在按一下「走一拍」，电路板上亮起来的导线，就是当前这一条指令走过的路径。', target: 'step', until: 'stepped:4' },
      { text: '现在这个循环只会转三次，也就只报三台。怎么改动才能凑满二十台，剩下的交给你。', target: null, until: 'next' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
