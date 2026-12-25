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
      '灯 Y 没反应？看看开关 A 和灯之间有没有导线。线没接好，开关的 1 和 0 就送不过去，灯会显示悬空（Z）。',
      '开关和灯上各有一个小圆点，叫「引脚」。按住开关的引脚，拖到灯的引脚上再松手。',
      '也可以先点一下开关的引脚，再点灯的引脚。拨动开关 A，灯 Y 跟着亮灭就接通了。最后点「运行测试」。',
      '把 A 的小圆点和 Y 的小圆点连起来。一根线就够了。再拨一下 A，灯跟着变，就可以运行测试了。'
    ],
    tutorial: [
      { text: '这是输入开关 A。点一下，把它拨到 1。', target: 'input:A', until: 'toggled' },
      { text: '灯 Y 怎么没亮？它和开关之间还缺一根线，收不到信号。这叫「悬空」，记作 Z。', target: 'output:Y', until: 'next' },
      { text: '开关 A 上的小圆点叫「引脚」。从这里拖一根线到灯 Y 的引脚上。也可以先点这个圆点，再点灯上的圆点。', target: 'pin:IN:A.P', until: 'wire:IN:A.P-OUT:Y.P' },
      { text: '接通了！再拨一下开关 A，看看灯 Y 会怎样。', target: 'input:A', until: 'toggled' },
      { text: '刚接的那根线，在 SPICE 网表里就是这一行字。熟悉以后，也可以直接改网表。', target: 'netlist', until: 'next' },
      { text: '再看真值表。每种输入占一行。「期望」是灯应该怎么亮，「实际」是它现在的样子。', target: 'truth', until: 'next' },
      { text: '点「运行测试」。它会挨行检查「实际」和「期望」。每一行都对上，就过关了。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
