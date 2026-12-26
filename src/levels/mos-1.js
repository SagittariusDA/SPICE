/* SPICE — level mos-1: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['mos-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-1', tier: 'mos', num: 1,
    title: '接通',
    goal: 'Y = A：把开关 A 拨到 1 时灯 Y 亮，拨到 0 时灯 Y 灭。',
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
      '灯 Y 还是没反应？看看开关 A 和灯之间有没有接上导线。没有导线，开关的 1 和 0 就传不过去，灯会显示悬空（Z）。',
      '开关 A 和灯 Y 上各有一个小圆点，叫作「引脚」。你可以按住开关的引脚不放，一直拖到灯的引脚上再松手。',
      '除了拖动，也可以先点一下开关的引脚，再点一下灯的引脚。接好后拨动开关 A，确认灯 Y 会跟着亮灭，最后点「运行测试」。',
      '把开关 A 的引脚和灯 Y 的引脚用一根导线连起来就行。接好后再拨一下 A，确认灯 Y 会跟着亮灭，然后点「运行测试」。'
    ],
    tutorial: [
      { text: '这是输入开关 A。点一下它，就可以把它拨到 1，看看信号会变成什么。', target: 'input:A', until: 'toggled' },
      { text: '灯 Y 为什么没亮？因为它和开关 A 之间没有导线，收不到信号。这种状态叫「悬空」，记作 Z。', target: 'output:Y', until: 'next' },
      { text: '开关 A 上的小圆点叫「引脚」。从这里拖一根导线到灯 Y 的引脚上，也可以先点开关的圆点，再点灯的圆点。', target: 'pin:IN:A.P', until: 'wire:IN:A.P-OUT:Y.P' },
      { text: '接通了！现在再拨一下开关 A，看看灯 Y 会跟着怎么变化。', target: 'input:A', until: 'toggled' },
      { text: '你刚才接的那根线，在 SPICE 网表里就是这一行文字。以后熟悉了，也可以直接修改网表来接线。', target: 'netlist', until: 'next' },
      { text: '再看看真值表，每一种输入情况占一行。「期望」写的是灯应该怎么亮，「实际」写的是它现在的样子。', target: 'truth', until: 'next' },
      { text: '现在点「运行测试」。它会一行一行核对「实际」和「期望」，每一行都对上就过关了。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
