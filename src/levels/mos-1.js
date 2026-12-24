/* SPICE：静电纪元 — level mos-1: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['mos-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-1', tier: 'mos', num: 1,
    title: '接通',
    goal: 'Y = A：开关拨到 1 灯亮，拨到 0 灯灭。',
    mode: 'switch', rails: false,
    inputs: ['A'], outputs: ['Y'],
    palette: [],
    layout: ioLayout(['A'], [300], ['Y'], [300]),
    tests: truthTable(['A'], ['Y'], function (v) { return { Y: v.A }; }),
    solution: circuit([], ['IN:A.P-OUT:Y.P']),
    wrong: [
      { why: '什么都没连：灯 Y 悬空', circuit: circuit([], []) },
      { why: '用了本关没有的晶体管，而且 A=0 时 Y 悬空',
        circuit: circuit([comp('M1', 'NMOS', 500, 300)], ['IN:A.P-M1.D', 'IN:A.P-M1.G', 'M1.S-OUT:Y.P']) }
    ],
    unlocks: 'NMOS',
    hints: [
      '电不会隔空跳过去。开关 A 和灯 Y 之间没有导线时，灯就悬空（Z），收不到任何信号：开关的 1 和 0 得沿着导线走到灯上。',
      '开关和灯上各有一个小圆点，叫「引脚」。导线总是从一个引脚连到另一个引脚：按住一个引脚，拖到另一个引脚上再松手。',
      '拖不出导线？也可以先点一个引脚，再点另一个。连好后拨一下开关 A，灯 Y 跟着亮灭就说明接通了；最后点「运行测试」。'
    ],
    tutorial: [
      { text: '这是输入开关 A。点它一下，拨到 1。', target: 'input:A', until: 'toggled' },
      { text: '灯 Y 还是黑的：它和开关之间没有导线，什么信号也收不到。这叫「悬空」，记作 Z。', target: 'output:Y', until: 'next' },
      { text: '开关 A 上的小圆点叫「引脚」。按住它，拖到灯 Y 的引脚上松手；也可以先点它，再点灯的引脚。', target: 'pin:IN:A.P', until: 'wire:IN:A.P-OUT:Y.P' },
      { text: '接通了！再拨一下开关 A，看灯 Y 跟着它亮、跟着它灭。', target: 'input:A', until: 'toggled' },
      { text: '这是 SPICE 网表：你连的导线在这里变成了一行文字。熟练以后，也可以直接改这里的文字。', target: 'netlist', until: 'next' },
      { text: '真值表列出了每一种输入。「期望」是要求的输出，「实际」是你的电路现在的输出。', target: 'truth', until: 'next' },
      { text: '点「运行测试」，把真值表的每一行都测一遍。全部通过就过关。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
