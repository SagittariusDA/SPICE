/* SPICE：静电纪元 — side level mos-3s3 (支线练习关 under mos-3, CONTRACT §13): PMOS practice, the source S
 * does not have to sit on VDD. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js.
 * Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, wireList, comp, circuit, ioLayout, level } = SPICE._lv;

  // A charging lamp: on only while a battery sits on the charging stand (A=1) and is not full (B=0).
  // v1.3: played third under mos-3 (was mos-3s2), right before mos-4 and mos-4s1, which rebuilds this lamp.
  // Reference: one PMOS, G on B, D on Y, S on switch A; the locked resistor pulls Y to 0 when B=1.
  // With S on VDD (mos-3's circuit) the row A=0, B=0 fails. mos-4s1 builds the same lamp without the resistor.
  // A (the charger) feeds S and B the gate, so with A above B on the board no wire has to cross another.
  SPICE._levelDefs.push(level({
    id: 'mos-3s3', tier: 'mos', num: 3.3, side: 3, parent: 'mos-3',
    title: '充电指示灯',
    goal: '只有电池放上充电座（A=1）、并且还没充满（B=0）时，灯 Y 才亮。',
    mode: 'switch', rails: true,
    inputs: ['A', 'B'], outputs: ['Y'],
    palette: ['PMOS'],
    layout: ioLayout(['A', 'B'], [160, 400], ['Y'], [300]),
    locked: [{ id: 'R0', type: 'R', x: 720, y: 430, value: 10000, locked: true }],
    lockedWires: wireList('lw', ['OUT:Y.P-R0.1', 'R0.2-GND.P']),
    tests: truthTable(['A', 'B'], ['Y'], function (v) { return { Y: v.A && !v.B ? 1 : 0 }; }),
    solution: circuit([comp('M1', 'PMOS', 500, 240)], ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P']),
    wrong: [
      { why: '照搬「P 管上拉」那一关，S 接了 VDD：充电座上没电池（A=0）时灯也亮',
        circuit: circuit([comp('M1', 'PMOS', 500, 240)], ['M1.S-VDD.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P']) },
      { why: 'G 接了 A、S 接了 B：充电座空着、B=1 时灯反而亮',
        circuit: circuit([comp('M1', 'PMOS', 500, 240)], ['M1.S-IN:B.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P']) },
      { why: '还没放 PMOS：灯一直被电阻拉成 0', circuit: circuit([], []) }
    ],
    unlocks: null,
    hints: [
      '先看真值表里 B=1 的两行：电池已经充满了，灯要灭，靠电阻拉成 0 就行。需要动脑筋的是 B=0 的两行：A=0 时灯要灭，A=1 时灯要亮。',
      'PMOS 导通时，D 和 S 会连成同一个节点。让 B 控制栅极、D 接 Y，这样 B=0 时 Y 就会跟着 S 那头走；如果 S 接的是 VDD，Y 就会变成 1。',
      '如果照着「P 管上拉」那一关把 S 接到 VDD，那 A=0、B=0 那一行灯也会亮，可是充电座上没放电池，灯必须灭着。既然 B=0 时 Y 要和 A 一样，S 那头该接什么样的节点呢？'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
