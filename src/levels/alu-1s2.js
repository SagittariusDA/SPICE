/* SPICE：静电纪元 — side level alu-1s2 (支线练习, CONTRACT §13): ADD4 and the shift.
 * 3 × A = 2 × A + A, and 2 × A costs no part, but in four bits it has no room: P0 = A0 goes straight to its lamp,
 * and the five lamps above it are A + (A without its lowest bit), so A3A2A1 go one pin lower into B2B1B0 and the
 * sum lights P1 … P5 (hints 1 → 2 → 3).
 * The bridge to alu-5 without its function (alu-5 multiplies by a second number). Its text is in
 * text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], outs = ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'];
  const chip = [comp('X1', 'ADD4', 560, 300)];
  const sumToLamps = ['X1.COUT-OUT:P5.P', 'X1.S3-OUT:P4.P', 'X1.S2-OUT:P3.P', 'X1.S1-OUT:P2.P', 'X1.S0-OUT:P1.P'];
  const into = A.map(function (n) { return 'IN:' + n + '.P-X1.' + n; });            // A into the A group
  const shifted = ['IN:A3.P-X1.B2', 'IN:A2.P-X1.B1', 'IN:A1.P-X1.B0'];               // 2 × A into the B group

  SPICE._levelDefs.push(level({
    id: 'alu-1s2', tier: 'alu', num: 1.2, side: 2, parent: 'alu-1',
    title: '乘以三',
    goal: 'P = 3 × A：A 是四位数（0 到 15），积 P 有六位。例：3 × 5 = 15，写成 001111。',
    mode: 'gate',
    inputs: A, outputs: outs,
    groups: [{ name: 'A', bits: A }, { name: 'P', bits: outs }],
    palette: ['ADD4', 'AND'],
    layout: ioLayout(A, [160, 240, 320, 400], outs, [100, 180, 260, 340, 420, 520]),
    tests: truthTable(A, outs, function (v) { return bitsOf(outs, 3 * num(v, A)); }),
    solution: circuit(chip, into.concat(shifted, ['IN:A0.P-OUT:P0.P'], sumToLamps)),
    wrong: [
      { why: 'A 加了自己：算的是 2 × A',
        circuit: circuit(chip, into.concat(A.map(function (n) { return 'IN:' + n + '.P-X1.B' + n.slice(1); }),
          ['X1.COUT-OUT:P4.P', 'X1.S3-OUT:P3.P', 'X1.S2-OUT:P2.P', 'X1.S1-OUT:P1.P', 'X1.S0-OUT:P0.P'])) },
      { why: 'P0 没接：最低位悬空', circuit: circuit(chip, into.concat(shifted, sumToLamps)) }
    ],
    unlocks: null,
    hints: [
      '3 × A = 2 × A + A。二进制里乘 2 就是整体往左挪一位、末尾补 0，像十进制乘 10。',
      '2 × A 不用零件：A 整排往高位挪一位就是。可 ADD4 只有四位，A3 再往上挪就没有引脚了。换个办法：先把最低位单独拿出来。',
      '2 × A 的末位是 0，所以 P0 等于 A0，不必进 ADD4。其余五盏灯合起来，是 A 加上“A 去掉最低位”：这两个数各进 ADD4 的哪一组、哪几位？',
      '把 A0 直接接到 P0。ADD4 的 A 端照常接，B0、B1、B2 依次接 A1、A2、A3。S0 到 S3 顺次接 P1 到 P4，COUT 接 P5。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
