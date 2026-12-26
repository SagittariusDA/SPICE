/* SPICE：静电纪元 — side level mos-5s1 (支线练习关 under mos-5, CONTRACT §13): meet the NAND chip in gate
 * mode. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // The chip that mos-5 unlocks, on its own: switches A and B into its two inputs, its output to lamp Y.
  // The tutorial places the chip and asks for every wire (a guided level, like mos-2), so the hints are a how-to
  // for a player who skipped the bubbles: nothing is left to choose (tests/steps/mos.js lists it as an exception).
  // It does not show gate-1's experiment (one input left open) or tie the two inputs together.
  SPICE._levelDefs.push(level({
    id: 'mos-5s1', tier: 'mos', num: 5.1, side: 1, parent: 'mos-5',
    title: '验货',
    goal: 'Y = 非(A 且 B)：只有在 A=1 且 B=1 时 Y=0。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NAND'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A && v.B ? 0 : 1 }; }),
    solution: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']),
    wrong: [
      { why: '什么都没连：灯 Y 悬空', circuit: circuit([], []) },
      { why: '芯片的输出没接到灯上：灯 Y 悬空',
        circuit: circuit([comp('X1', 'NAND', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B']) },
      { why: '开关 A 直接接到了灯上：没经过芯片', circuit: circuit([], ['IN:A.P-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '这块芯片里面装着的就是「CMOS 与非门」里的那 4 只管子，只是已经封好了壳：对外只留两个输入和一个输出，电源和地都不用你再自己接了。',
      '这块芯片的两个输入引脚完全一样，换一下顺序也没关系。想想看，开关和灯，哪一个负责送出信号，哪一个等着接收芯片算出来的结果？',
      '三根导线接好以后，先挨个拨动开关，看看真值表里「实际」这一列和「期望」是不是一致，最后再点「运行测试」。'
    ],
    tutorial: [
      { text: '刚才做好的与非门已经封进了芯片里，所以零件栏里多了 NAND。点一下它，放一块到画布上。', target: 'palette:NAND', until: 'placed:NAND' },
      { text: '把开关 A 连到芯片上圈出来的那个输入引脚上。', target: 'pin:X1.A', until: 'wire:IN:A.P-X1.A' },
      { text: '再把开关 B 连到芯片的另一个输入引脚上。', target: 'pin:X1.B', until: 'wire:IN:B.P-X1.B' },
      { text: '把芯片的输出引脚 Y 连到灯 Y 上。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:Y.P' },
      { text: '挨个拨一拨 A 和 B 试试看：只有两个输入都是 1 时灯才灭，和「CMOS 与非门」里那 4 只管子的效果一模一样。', target: 'input:A', until: 'toggled' },
      { text: '最后点「运行测试」，把真值表的四行都检验一遍。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
