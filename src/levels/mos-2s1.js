/* SPICE：静电纪元 — side level mos-2s1 (支线练习关 under mos-2, CONTRACT §13): NMOS practice, one transistor
 * pulls two lamps down. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js.
 * Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, wireList, comp, circuit, ioLayout, level } = SPICE._lv;

  // Two lamps, each with its own locked pull-up. One NMOS whose D sits on the node of both lamps is the
  // reference (1 part); one NMOS per lamp also passes, with one star (2 parts > par 1).
  // Z's resistor hangs to the left of Y's, so the locked wires do not cross; the reference wires D to Z and
  // Z to Y (lamp to lamp), which crosses nothing either.
  SPICE._levelDefs.push(level({
    id: 'mos-2s1', tier: 'mos', num: 2.1, side: 1, parent: 'mos-2',
    title: '一管两灯',
    goal: 'Y = 非 A，Z = 非 A：门口有人（A=1）时，两盏灯要一起灭。',
    mode: 'switch', rails: true,
    inputs: ['A'], outputs: ['Y', 'Z'],
    palette: ['NMOS'],
    layout: ioLayout(['A'], [300], ['Y', 'Z'], [200, 400]),
    locked: [
      { id: 'RY', type: 'R', x: 780, y: 110, value: 10000, locked: true },
      { id: 'RZ', type: 'R', x: 640, y: 250, value: 10000, locked: true }
    ],
    lockedWires: wireList('lw', ['VDD.P-RY.1', 'RY.2-OUT:Y.P', 'VDD.P-RZ.1', 'RZ.2-OUT:Z.P']),
    tests: truthTable(['A'], ['Y', 'Z'], function (v) { return { Y: v.A ? 0 : 1, Z: v.A ? 0 : 1 }; }),
    solution: circuit([comp('M1', 'NMOS', 560, 420)],
      ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-OUT:Z.P', 'OUT:Z.P-OUT:Y.P']),
    wrong: [
      { why: '还没放 NMOS：两盏灯一直被电阻拉成 1', circuit: circuit([], []) },
      { why: 'D 只接了 Y：A=1 时 Z 还亮着',
        circuit: circuit([comp('M1', 'NMOS', 560, 420)], ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-OUT:Y.P']) },
      { why: 'D 接了 VDD：A=1 时电源和地被直接接通（短路）',
        circuit: circuit([comp('M1', 'NMOS', 560, 420)], ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-VDD.P', 'M1.D-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      'NMOS 导通时，把 D 所在的节点狠狠拽到 0，电阻拗不过它。这回有两盏灯：门口有人（A=1）时，两盏都要被拽到 0。',
      '每盏灯配一只 NMOS 也能过关，只是零件多了，能拿两颗星。一只 NMOS 就够三颗星。',
      '一只 NMOS 导通时，能拽到 0 的只有 D 所在的那一个节点。要让 Y、Z 两盏灯一起灭，导线该怎么连？',
      '一只 NMOS 就能管两盏灯。G 接 A，S 接地，D 接 Z。再从 Z 拉一根线到 Y，两盏灯就一起亮、一起灭了。'
    ],
    tutorial: [
      { text: '这回有两盏灯 Y、Z，各挂着一只电阻，平时都亮着。先放一只 NMOS。', target: 'palette:NMOS', until: 'placed:NMOS' },
      { text: '栅极 G 是开关把手，连到开关 A。', target: 'pin:M1.G', until: 'wire:M1.G-IN:A.P' },
      { text: '源极 S 连到地 GND。', target: 'pin:M1.S', until: 'wire:M1.S-GND.P' },
      { text: '剩下漏极 D 交给你：A=1 时，两盏灯都得灭。接好后点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
