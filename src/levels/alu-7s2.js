/* SPICE：静电纪元 — side level alu-7s2 (支线练习, CONTRACT §13): ALU4 makes negatives.
 * N = 0 − A in 减 mode: the A group of the chip open (0), the switches on its B group; two's complement four bits.
 * Its text is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], N = ['N3', 'N2', 'N1', 'N0'];
  const chip = [comp('X1', 'ALU4', 560, 320)];
  const lamps = ['X1.Y3-OUT:N3.P', 'X1.Y2-OUT:N2.P', 'X1.Y1-OUT:N1.P', 'X1.Y0-OUT:N0.P'];
  const toB = A.map(function (n) { return 'IN:' + n + '.P-X1.B' + n.slice(1); });

  SPICE._levelDefs.push(level({
    id: 'alu-7s2', tier: 'alu', num: 7.2, side: 2, parent: 'alu-7',
    title: '相反数',
    goal: 'N = −A：A 是四位数，N 是 0 − A 的四位补码。例：A=1 时 N=1111，A=0 时 N=0000。',
    mode: 'gate',
    rails: true,
    inputs: A, outputs: N,
    // N is a table of negatives: 按数 reads it as two's complement (1111 is −1), so the default view shows the point
    groups: [{ name: 'A', bits: A }, { name: 'N', bits: N, signed: true }],
    palette: ['ALU4', 'AND'],
    layout: Object.assign(ioLayout(A, [260, 300, 340, 380], N, [220, 300, 380, 460]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(A, N, function (v) { return bitsOf(N, (16 - num(v, A)) % 16); }),
    solution: circuit(chip, ['VDD.P-X1.F1', 'VDD.P-X1.F0'].concat(toB, lamps)),
    wrong: [
      { why: 'A 接在了 A 那一组：算的是 A − 0',
        circuit: circuit(chip, ['VDD.P-X1.F1', 'VDD.P-X1.F0'].concat(A.map(function (n) { return 'IN:' + n + '.P-X1.' + n; }), lamps)) },
      { why: 'F0 空着：算的是 0 + A', circuit: circuit(chip, ['VDD.P-X1.F1'].concat(toB, lamps)) }
    ],
    unlocks: null,
    hints: [
      '−A 就是 0 − A。ALU4 会做减法：F1F0 = 11，两个选择引脚都接电源 VDD。',
      '被减数是 0：那一组输入全空着，或者都接地 GND。Y 的四位接 N 的四位。',
      'ALU4 算的是 A − B：0 该放在哪一组，开关 A 又该接哪一组？1 个零件就能拿三颗星：A=1 时 N 是不是 1111？',
      'ALU4 的 F1、F0 都接 VDD，A 端全留空，开关 A 的四位接到 B 端。这样算的就是 0 减 A。把 Y 的四位依次接到 N。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
