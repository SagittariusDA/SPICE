/* SPICE：静电纪元 — side level alu-4s2 (支线练习, CONTRACT §13): reading a product's bits.
 * BIG = 面积 ≥ 4 = P3 或 P2; ODD = P0. Its text is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['BIG', 'ODD'];
  const io = ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0'];
  const parts = [comp('X1', 'MUL2', 420, 300), comp('X2', 'OR', 680, 220)];

  SPICE._levelDefs.push(level({
    id: 'alu-4s2', tier: 'alu', num: 4.2, side: 2, parent: 'alu-4',
    title: '报批',
    goal: '地块长 A1A0、宽 B1B0。面积 A × B 不小于 4 时 BIG 亮；面积是单数时 ODD 亮。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }],
    palette: ['MUL2', 'OR'],
    layout: ioLayout(ins, [180, 220, 340, 380], outs, [220, 400]),
    tests: truthTable(ins, outs, function (v) { const p = num(v, ['A1', 'A0']) * num(v, ['B1', 'B0']); return { BIG: p >= 4 ? 1 : 0, ODD: p % 2 }; }),
    solution: circuit(parts, io.concat(['X1.P3-X2.A', 'X1.P2-X2.B', 'X2.Y-OUT:BIG.P', 'X1.P0-OUT:ODD.P'])),
    wrong: [
      { why: 'BIG 只接了 P2：9 = 1001 没亮', circuit: circuit(parts.slice(0, 1), io.concat(['X1.P2-OUT:BIG.P', 'X1.P0-OUT:ODD.P'])) },
      { why: 'ODD 接了 P1', circuit: circuit(parts, io.concat(['X1.P3-X2.A', 'X1.P2-X2.B', 'X2.Y-OUT:BIG.P', 'X1.P1-OUT:ODD.P'])) }
    ],
    unlocks: null,
    hints: [
      '先用 MUL2 算出面积 P3P2P1P0，两盏灯都看这四位。',
      '单数的二进制，最低位是 1。不小于 4 的数呢？把 4、6、9 写成四位二进制看看。',
      'ODD 直接接一个输出就行；BIG 要看两位，再加一个门。2 个零件就能拿三颗星。',
      '把长和宽接进 MUL2。P0 直接接 ODD。P3 和 P2 进 OR，输出接 BIG。高两位只要亮了一位，面积就至少是 4。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
