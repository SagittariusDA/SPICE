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
    goal: 'Y = 非(A 且 B)：只有 A=1 且 B=1 时 Y=0。',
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
      '芯片里就是上一关的 4 只管子，只是封了起来：两个输入、一个输出，电源和地都不用自己再接了。',
      '每个输入引脚接一个开关，输出引脚接灯。芯片的两个输入引脚一模一样，哪个开关接哪个引脚都行。',
      '三根导线接好后，挨个拨开关，看真值表的「实际」一列是不是和「期望」一样，再点「运行测试」。',
      '把 A、B 分别接到 NAND 的两个输入，再把它的输出接到 Y。试试把两个开关都拨到 1，灯就灭了。'
    ],
    tutorial: [
      { text: '与非门封进了芯片：零件栏里多了 NAND。点它，放一块到画布上。', target: 'palette:NAND', until: 'placed:NAND' },
      { text: '把开关 A 连到芯片圈出的输入引脚。', target: 'pin:X1.A', until: 'wire:IN:A.P-X1.A' },
      { text: '把开关 B 连到另一个输入引脚。', target: 'pin:X1.B', until: 'wire:IN:B.P-X1.B' },
      { text: '芯片的输出 Y 连到灯 Y。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:Y.P' },
      { text: '拨一拨 A 和 B：只有两个都是 1 时，灯才灭。和上一关的 4 只管子一模一样。', target: 'input:A', until: 'toggled' },
      { text: '点「运行测试」，把四行都验一遍。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
