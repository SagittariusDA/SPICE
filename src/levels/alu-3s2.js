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
    goal: '分数 A 是四位数（0 到 15）。A 不低于 6 分时，OK 灯就亮。',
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
      '拿 A 和 6 比：B 那一组不接开关，接成固定的 6。6 写成四位二进制是 0110。',
      '是 1 的位接电源 VDD，是 0 的位接地 GND 或者空着。CMP4 会告诉你 A 比 6 大、一样还是小。',
      '「不低于 6」包括正好 6 分，单看 GT 不够。哪一个输出亮，就说明没及格？2 个零件就能拿三颗星。',
      '把分数接进 CMP4 的 A 端。B2 和 B1 接 VDD，其余留空，门槛就是 0110。把 LT 取反接 OK，正好 6 分也算过。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
