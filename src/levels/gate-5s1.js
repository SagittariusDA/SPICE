/* SPICE：静电纪元 — side level gate-5s1 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // Meet XOR (unlocked by gate-5): its other face, a controlled inverter. One input carries the signal,
  // the other says whether to flip it. One XOR, three wires (cost 4, delay 3). The NOT is the distractor:
  // it flips all the time and never looks at S. Spoils nothing later: the function is XOR itself.
  SPICE._levelDefs.push(level({
    id: 'gate-5s1', tier: 'gate', num: 5.1, side: 1, parent: 'gate-5',
    title: '翻转开关',
    goal: 'S=0 时 Y=A；S=1 时 Y 和 A 相反。',
    mode: 'gate',
    inputs: ['A', 'S'], outputs: ['Y'],
    palette: ['XOR', 'NOT'],
    layout: ioLayout(['A', 'S'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'S'], ['Y'], function (v) { return { Y: v.S ? 1 - v.A : v.A }; }),
    solution: circuit([comp('X1', 'XOR', 480, 300)], ['IN:A.P-X1.A', 'IN:S.P-X1.B', 'X1.Y-OUT:Y.P']),
    wrong: [
      { why: '只用了非门：S=0 时也把 A 翻了过来',
        circuit: circuit([comp('X1', 'NOT', 480, 300)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']) },
      { why: 'A 直接接到 Y：S=1 时没有翻',
        circuit: circuit([], ['IN:A.P-OUT:Y.P']) },
      { why: '异或门的两个输入都接了 A：Y 一直是 0',
        circuit: circuit([comp('X1', 'XOR', 480, 300)], ['IN:A.P-X1.A', 'IN:A.P-X1.B', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '按 S 把真值表分成两半看：S=0 的两行，Y 照抄 A；S=1 的两行，Y 和 A 相反。非门只会一直翻，它不看 S。',
      '用异或门：它比的是两个输入一样不一样。1 个零件、3 根导线就够了。',
      '异或门的一个输入是 0 时，输出总和另一个输入一样吗？是 1 时呢？想好了，再决定它的两个输入各接谁。',
      '把 A、S 分别接到 XOR 的两个输入，输出接 Y。S 为 0 时照原样送出 A，S 为 1 时就把 A 翻过来。'
    ],
    tutorial: [
      { text: '新零件异或门 XOR：两个输入不一样时输出 1。这一关用它做一个翻转开关。', target: 'palette:XOR', until: 'placed:XOR' },
      { text: '接好后拨一拨 S，看灯 Y 怎么跟着 A 变，再点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
