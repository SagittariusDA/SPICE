/* SPICE：静电纪元 — side level alu-3s2 (支线练习, CONTRACT §13): CMP4 against a constant.
 * The B group is the fixed 6 = 0110 from VDD (the 0 bits open or on GND); “不低于 6” is 非 LT (GT alone misses 6).
 * Its text is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'];
  const io = A.map(function (n) { return 'IN:' + n + '.P-X1.' + n; });
  const parts = [comp('X1', 'CMP4', 480, 300), comp('X2', 'NOT', 700, 340)];

  SPICE._levelDefs.push(level({
    id: 'alu-3s2', tier: 'alu', num: 3.2, side: 2, parent: 'alu-3',
    title: '及格线',
    goal: '分数 A 是一个四位数（0 到 15）。只要 A 不低于 6 分，OK 灯就亮起来。',
    mode: 'gate',
    rails: true,
    inputs: A, outputs: ['OK'],
    groups: [{ name: 'A', bits: A }],
    palette: ['CMP4', 'NOT'],
    layout: Object.assign(ioLayout(A, [140, 180, 220, 260], ['OK'], [300]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(A, ['OK'], function (v) { return { OK: num(v, A) >= 6 ? 1 : 0 }; }),
    solution: circuit(parts, io.concat(['VDD.P-X1.B2', 'VDD.P-X1.B1', 'X1.LT-X2.A', 'X2.Y-OUT:OK.P'])),
    wrong: [
      { why: 'OK 接了 GT：正好 6 分没亮', circuit: circuit(parts.slice(0, 1), io.concat(['VDD.P-X1.B2', 'VDD.P-X1.B1', 'X1.GT-OUT:OK.P'])) },
      { why: '及格线接成了 0011（3 分）', circuit: circuit(parts, io.concat(['VDD.P-X1.B1', 'VDD.P-X1.B0', 'X1.LT-X2.A', 'X2.Y-OUT:OK.P'])) }
    ],
    unlocks: null,
    hints: [
      '拿 A 和 6 比一比：给 B 那一组不要接开关，直接接成固定的 6。6 写成四位二进制就是 0110。',
      '是 1 的那几位接电源 VDD，是 0 的那几位接地 GND 或者空着不接。这样 CMP4 就会告诉你 A 比 6 大、相等还是小。',
      '「不低于 6」也包括正好 6 分的情况，只看 GT 是不够的。那想一想，哪一个输出亮起来就说明没及格呢？2 个零件就能拿三颗星。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
