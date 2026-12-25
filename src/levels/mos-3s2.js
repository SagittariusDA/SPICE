/* SPICE：静电纪元 — side level mos-3s2 (支线练习关 under mos-3, CONTRACT §13): resistor practice, a pull-up
 * and a pull-down. Its text (client, brief, fact) is in text/side-mos.json. Helpers: src/levels/_lib.js.
 * Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, wireList, comp, circuit, ioLayout, level } = SPICE._lv;

  // The transistors are locked: an NMOS pulls lamp Y to 0 when A=1, a PMOS pushes lamp Z to 1 when B=0.
  // The player only places resistors: Y's goes to VDD (pull-up), Z's to GND (pull-down).
  // The 零件栏 holds R only. With an NMOS or a PMOS in it, one transistor more would make lamp Z (or Y) a CMOS
  // inverter, mos-4's answer. The two lamps take different switches, so joining Y and Z shorts VDD to GND
  // (A=1, B=0) instead of making one CMOS inverter out of the two locked transistors.
  // Y's NMOS and Z's PMOS sit so that the player's resistors need no crossing; the locked wires cross twice
  // (each lamp needs both rails, so some wires must cross).
  // v1.3: played second under mos-3 (was mos-3s3): the resistor practice is the easier one, and the charging
  // lamp (now mos-3s3) leads straight into mos-4s1, which rebuilds it without the resistor.
  SPICE._levelDefs.push(level({
    id: 'mos-3s2', tier: 'mos', num: 3.2, side: 2, parent: 'mos-3',
    title: '往哪边拉',
    goal: 'Y = 非 A，Z = 非 B。管子已经焊好，给两盏灯各配一只电阻。',
    mode: 'switch', rails: true,
    inputs: ['A', 'B'], outputs: ['Y', 'Z'],
    palette: ['R'],
    layout: ioLayout(['A', 'B'], [180, 420], ['Y', 'Z'], [180, 420]),
    locked: [
      { id: 'MY', type: 'NMOS', x: 640, y: 250, locked: true },
      { id: 'MZ', type: 'PMOS', x: 360, y: 350, locked: true }
    ],
    lockedWires: wireList('lw', ['IN:A.P-MY.G', 'MY.D-OUT:Y.P', 'MY.S-GND.P', 'IN:B.P-MZ.G', 'MZ.S-VDD.P', 'MZ.D-OUT:Z.P']),
    tests: truthTable(['A', 'B'], ['Y', 'Z'], function (v) { return { Y: v.A ? 0 : 1, Z: v.B ? 0 : 1 }; }),
    solution: circuit([comp('R1', 'R', 780, 100), comp('R2', 'R', 780, 490)],
      ['R1.1-VDD.P', 'R1.2-OUT:Y.P', 'R2.1-OUT:Z.P', 'R2.2-GND.P']),
    wrong: [
      { why: '还没放电阻：A=0 时 Y 悬空，B=1 时 Z 悬空', circuit: circuit([], []) },
      { why: '两只电阻都接了 VDD：B=1 时 Z 还是 1',
        circuit: circuit([comp('R1', 'R', 780, 100), comp('R2', 'R', 780, 490)],
          ['R1.1-VDD.P', 'R1.2-OUT:Y.P', 'R2.1-OUT:Z.P', 'R2.2-VDD.P']) },
      { why: '两只电阻都接了 GND：A=0 时 Y 还是 0',
        circuit: circuit([comp('R1', 'R', 780, 100), comp('R2', 'R', 780, 490)],
          ['R1.1-GND.P', 'R1.2-OUT:Y.P', 'R2.1-OUT:Z.P', 'R2.2-GND.P']) },
      { why: '方向全反了：Y 的电阻接 GND，Z 的接 VDD',
        circuit: circuit([comp('R1', 'R', 780, 100), comp('R2', 'R', 780, 490)],
          ['R1.1-GND.P', 'R1.2-OUT:Y.P', 'R2.1-OUT:Z.P', 'R2.2-VDD.P']) }
    ],
    unlocks: null,
    hints: [
      '管子断开时，没有谁管灯，灯就「悬空」了。电阻给灯一个默认值；管子一导通，就把这个默认值盖过去。',
      '电阻一头接灯，另一头接一条电源轨：接 VDD，默认就是 1；接 GND，默认就是 0。',
      'Y 只有 N 管往 0 拽，Z 只有 P 管往 1 推。管子断开的那几行，每盏灯要亮还是灭？两只电阻的另一头，各该接哪条轨？',
      '给 Y 接一只上拉电阻，另一头接 VDD。给 Z 接一只下拉电阻，另一头接地。两只管子关着时，灯的亮灭就由电阻决定。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
