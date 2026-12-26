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
    goal: '给二十台座椅各报一个 5（正在游泳馆放松），再报一个 9（开门）。寄存器最大只能装 15，想想怎么凑出二十次。',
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
      '先写一个圈：报一次，把记次数的寄存器减 1，减到 0 就出去，不然跳回去再报。',
      'JZ 看的是刚才那次减法。结果是 0，就跳到报 9 的那一行；不是 0，就接着念下一行，用 JMP 跳回圈的开头。',
      '一个寄存器装不下 20。圈里放两张 OUT #5，每圈就报两台，那么开头要装几？',
      '先把计数器装成 10。让它只在两次报 5 都做完之后减 1。要是放在两次输出之间，最后一台就容易漏掉。',
      '紧跟着减法放 JZ，让数到 0 的那一圈直接去开门。平时则用 JMP 回到第一张 OUT，别跳回初始化。',
      'R2 从 10 开始倒数。每轮输出两个 5，再减 1。归零就输出 9，否则回到第一张 OUT。'
    ],
    tutorial: [
      { text: '译码器、程序计数器、寄存器堆、总线，全在这块板上了。这回不接线，写程序：十二位不用自己拨，用助记符。', target: 'comp:XCTL', until: 'next' },
      { text: '点 MOV，放到第 0 行。用它给寄存器装个起始值。', target: 'card:MOV', until: 'work:line:0:MOV' },
      { text: '把这张卡的「收」改成 R2，再点 ＋ 把数调到 3。', target: 'operands', until: 'work:word:0:MOV R2,#3' },
      { text: '放一张 OUT，点 ＋ 把要报的数调到 5。', target: 'card:OUT', until: 'work:word:1:OUT #5' },
      { text: '放一张 SUB，把「收」也改成 R2。每报一台，R2 就减 1。', target: 'card:SUB', until: 'work:word:2:SUB R2,#1' },
      { text: '放 JZ：刚才减出 0，它就跳。让它跳到第 5 行，点 ＋ 改行号。', target: 'card:JZ', until: 'work:word:3:JZ 5' },
      { text: '放 JMP，再点第 1 行：还没减到 0，就跳回去接着报。', target: 'card:JMP', jumpTo: 1, until: 'work:word:4:JMP 1' },
      { text: '按「走一拍」：亮起来的线，就是这一条指令走的路。', target: 'step', until: 'stepped:4' },
      { text: '这个圈现在只转三次，只报三台。怎么凑满二十台，剩下的交给你。', target: null, until: 'next' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
