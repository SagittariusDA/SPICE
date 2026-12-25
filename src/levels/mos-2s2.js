/* SPICE：静电纪元 — side level mos-2s2 (支线练习关 under mos-2, CONTRACT §13): NMOS practice, the source S
 * does not have to sit on GND. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js.
 * Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, wireList, comp, circuit, ioLayout, level } = SPICE._lv;

  // mos-2's door lamp with a password switch B: when someone is at the door (A=1) the lamp follows B.
  // Reference: one NMOS, G on A, D on Y, S on switch B (a switch at 0 pulls as hard as GND). With S on GND
  // (mos-2's circuit) the row A=1, B=1 fails. The only one-NMOS answer (scratch search, docs/NOTES-v12-side-mos.md).
  SPICE._levelDefs.push(level({
    id: 'mos-2s2', tier: 'mos', num: 2.2, side: 2, parent: 'mos-2',
    title: '暗号',
    goal: '门口没人（A=0）时灯 Y 亮；有人（A=1）时，灯 Y 跟着暗号开关 B 一起亮灭。',
    mode: 'switch', rails: true,
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['NMOS'],
    layout: ioLayout(['A', 'B'], [220, 380], ['Y'], [300]),
    locked: [{ id: 'R0', type: 'R', x: 720, y: 170, value: 10000, locked: true }],
    lockedWires: wireList('lw', ['VDD.P-R0.1', 'R0.2-OUT:Y.P']),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A ? v.B : 1 }; }),
    solution: circuit([comp('M1', 'NMOS', 520, 330)], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-IN:B.P']),
    wrong: [
      { why: '照搬「N 管下拉」那一关，S 接了 GND：暗号对了（A=1、B=1），灯也灭',
        circuit: circuit([comp('M1', 'NMOS', 520, 330)], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P']) },
      { why: 'G 接了 B、S 接了 A：门口没人、B=1 时灯反而灭了',
        circuit: circuit([comp('M1', 'NMOS', 520, 330)], ['M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M1.S-IN:A.P']) },
      { why: '还没放 NMOS：灯一直亮，有人来了也不灭', circuit: circuit([], []) }
    ],
    unlocks: null,
    hints: [
      '先看 A=0 的两行：门口没人，电阻把灯拉亮就行。要动脑筋的是 A=1 的两行：B=0 时灯灭，B=1 时灯亮。',
      'NMOS 导通时，D 和 S 连成同一个节点。像「N 管下拉」那一关，让 A 管着栅极、D 接 Y：A=1 时，Y 就跟着 S 那头走。S 要是接 GND，Y 就是 0。',
      '照「N 管下拉」那一关把 S 接 GND，A=1、B=1 那行灯也灭了，可暗号对了，灯得亮着。A=1 时 Y 要和 B 一样：S 那头该接一个什么样的节点？',
      'NMOS 的 G 接 A，D 接 Y，S 接暗号开关 B。有人时管子才导通，灯就跟着 B 走。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
