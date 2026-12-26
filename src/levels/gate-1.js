/* SPICE：静电纪元 — level gate-1: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['gate-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-1', tier: 'gate', num: 1,
    title: '非门',
    goal: 'Y = 非 A，只使用与非门（NAND）。',
    mode: 'gate',
    inputs: ['A'], outputs: ['Y'],
    palette: ['NAND'],
    layout: ioLayout(['A'], [300], ['Y'], [300]),
    tests: truthTable(['A'], ['Y'], not1),
    solution: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'IN:A.P-X1.B', 'X1.Y-OUT:Y.P']),
    wrong: [
      { why: '什么都没连：灯 Y 悬空', circuit: circuit([], []) },
      { why: '只接了一个输入引脚：空着的引脚按 0 算，与非门永远输出 1，灯一直亮',
        circuit: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']) },
      { why: 'A 直接连到 Y：没有取反', circuit: circuit([], ['IN:A.P-OUT:Y.P']) }
    ],
    unlocks: 'NOT',
    hints: [
      '与非门只有在两个输入都是 1 的时候才输出 0。你想一想，如果强行让它的两个输入永远保持一样，会发生什么？',
      '两个输入相同时，1 与非 1 等于 0，0 与非 0 等于 1，输出总是和输入相反，正好是“非”。所以关键是让两个输入永远一样。',
      '如果只把开关 A 接到一个输入引脚上，另一个空着会按 0 算，结果与非门一直输出 1，灯一直亮着。想让两个输入永远一样，空着的那个脚该接到哪里？',
      '从开关 A 拉两根导线，分别接到同一个 NAND 的 A 脚和 B 脚，再把输出脚接到 Y。这样两只输入脚的值永远相同，就能把输入信号翻过来。'
    ],
    // The tutorial is a small experiment: wire only input A first and let the player see that the
    // lamp never goes out (an unconnected input reads 0, and anything NAND 0 is 1). Then the second
    // wire turns the NAND into a NOT, and the player flips A again to watch the lamp follow.
    tutorial: [
      { text: '欢迎来到门电路层级！这一层我们只用整块芯片来搭电路。与非门 NAND 的规则是：两个输入都是 1 时，才输出 0。', target: null, until: 'next' },
      { text: '先从零件栏里放一个与非门 NAND 到画布上。', target: 'palette:NAND', until: 'placed:NAND' },
      { text: '把开关 A 连到与非门上圈出来的输入引脚 A 上。', target: 'pin:X1.A', until: 'wire:IN:A.P-X1.A' },
      { text: '再把与非门的输出引脚 Y 连到灯 Y 上。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:Y.P' },
      { text: '现在拨一下开关 A，盯着灯 Y 看会发生什么。', target: 'input:A', until: 'toggled' },
      { text: '灯一直亮着，因为另一个输入引脚空着时会按 0 来算，只要有一个 0，与非门就会输出 1。把开关 A 也连到引脚 B 上。', target: 'pin:X1.B', until: 'wire:IN:A.P-X1.B' },
      { text: '再拨几下开关 A：灯总是和开关相反，电荷不足（A=0）时灯就亮。把两个输入接在一起，与非门就成了非门。', target: 'input:A', until: 'toggled' },
      { text: '看看网表里的这一行：X1 A A Y NAND。它按引脚顺序列出节点，两个输入都在节点 A 上，输出在节点 Y 上。', target: 'netlist', until: 'next' },
      { text: '现在点「运行测试」，对照真值表检验一下小伏的提醒灯吧。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
