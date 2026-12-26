/* SPICE：静电纪元 — side level mos-3s1 (支线练习关 under mos-3, CONTRACT §13): PMOS practice, one transistor
 * pushes two lamps up. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js.
 * Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, wireList, comp, circuit, ioLayout, level } = SPICE._lv;

  // mos-2s1 turned over: two lamps, each with its own locked pull-down. One PMOS whose D sits on the node
  // of both lamps is the reference (1 part); one PMOS per lamp also passes, with one star.
  // Y's resistor hangs to the left of Z's, so the locked wires do not cross; the reference wires D to Y and
  // Y to Z (lamp to lamp), which crosses nothing either.
  SPICE._levelDefs.push(level({
    id: 'mos-3s1', tier: 'mos', num: 3.1, side: 1, parent: 'mos-3',
    title: '两盏警示灯',
    goal: 'Y = 非 A，Z = 非 A：电量不足（A=0）时，Y 和 Z 两盏灯要一起亮起来。',
    mode: 'switch', rails: true,
    inputs: ['A'], outputs: ['Y', 'Z'],
    palette: ['PMOS'],
    layout: ioLayout(['A'], [300], ['Y', 'Z'], [200, 400]),
    locked: [
      { id: 'RY', type: 'R', x: 640, y: 350, value: 10000, locked: true },
      { id: 'RZ', type: 'R', x: 780, y: 490, value: 10000, locked: true }
    ],
    lockedWires: wireList('lw', ['OUT:Y.P-RY.1', 'RY.2-GND.P', 'OUT:Z.P-RZ.1', 'RZ.2-GND.P']),
    tests: truthTable(['A'], ['Y', 'Z'], function (v) { return { Y: v.A ? 0 : 1, Z: v.A ? 0 : 1 }; }),
    solution: circuit([comp('M1', 'PMOS', 560, 180)],
      ['M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'OUT:Y.P-OUT:Z.P']),
    wrong: [
      { why: '还没放 PMOS：两盏灯一直被电阻拉成 0', circuit: circuit([], []) },
      { why: 'D 只接了 Z：电量不足时 Y 不亮',
        circuit: circuit([comp('M1', 'PMOS', 560, 180)], ['M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-OUT:Z.P']) },
      { why: 'S 接了 GND 而不是 VDD：PMOS 导通时把灯接到 0，两盏灯永远不亮',
        circuit: circuit([comp('M1', 'PMOS', 560, 180)], ['M1.S-GND.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.D-OUT:Z.P']) }
    ],
    unlocks: null,
    hints: [
      'PMOS 在栅极 G=0 时导通，会把漏极 D 所在的节点接上 VDD，电阻拉不过它。电量不足（A=0）时，两盏灯都要被推到 1。',
      '给每盏灯各配一只 PMOS 也能过关，但多用了一个零件，只能拿两颗星。其实只用一只 PMOS 就能拿三颗星。',
      '一只 PMOS 导通的时候，只能把漏极 D 所在的那个节点推到 1。如果想让 Y 和 Z 两盏灯一起亮，导线应该怎么连？'
    ],
    tutorial: [
      { text: '两盏灯 Y 和 Z 各挂着一只电阻，平时都被拉成 0。先从零件栏放一只 PMOS 到画布上。', target: 'palette:PMOS', until: 'placed:PMOS' },
      { text: '把 PMOS 的源极 S 连到电源 VDD 上，这样管子导通以后才能把灯拉到 1。', target: 'pin:M1.S', until: 'wire:M1.S-VDD.P' },
      { text: '把栅极 G 连到开关 A 上，这样在 A=0 时 PMOS 就会导通。', target: 'pin:M1.G', until: 'wire:M1.G-IN:A.P' },
      { text: '剩下的漏极 D 交给你来接，目标是 A=0 时让两盏灯一起亮。接好以后点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
