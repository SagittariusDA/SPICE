/* SPICE：静电纪元 — side level alu-4s1 (支线练习, CONTRACT §13): meet the MUL2 unlocked by alu-4.
 * A squared: one switch feeds two pins (A1 to MUL2's A1 and B1, A0 to A0 and B0). Its text (client, brief, fact)
 * is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const ins = ['A1', 'A0'], outs = ['P3', 'P2', 'P1', 'P0'];
  const chip = [comp('X1', 'MUL2', 500, 300)];
  const lamps = ['X1.P3-OUT:P3.P', 'X1.P2-OUT:P2.P', 'X1.P1-OUT:P1.P', 'X1.P0-OUT:P0.P'];

  SPICE._levelDefs.push(level({
    id: 'alu-4s1', tier: 'alu', num: 4.1, side: 1, parent: 'alu-4',
    title: '平方',
    goal: 'P = A × A：A1A0 是两位数，平方 P3P2P1P0 有四位。例：3 × 3 = 9，写成 1001。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ins }, { name: 'P', bits: outs }],
    palette: ['MUL2', 'HA'],
    layout: ioLayout(ins, [240, 360], outs, [180, 260, 340, 420]),
    tests: truthTable(ins, outs, function (v) { const a = num(v, ins); return bitsOf(outs, a * a); }),
    solution: circuit(chip, ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:A1.P-X1.B1', 'IN:A0.P-X1.B0'].concat(lamps)),
    wrong: [
      { why: 'B 那一组空着：乘了 0', circuit: circuit(chip, ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0'].concat(lamps)) },
      { why: 'B1、B0 交叉接了：3 × 3 对，2 × 2 错', circuit: circuit(chip, ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:A1.P-X1.B0', 'IN:A0.P-X1.B1'].concat(lamps)) }
    ],
    unlocks: null,
    hints: [
      'MUL2 把两个两位数相乘。平方就是自己乘自己：两组输入接的是同一个数。',
      '一个开关可以拉好几根导线：A1 既接 MUL2 的 A1，也接 B1。A0 也一样。',
      '四个输出接同名的灯。1 个零件就能拿三颗星：拨到 A=3，看灯是不是 1001。',
      '给 MUL2 的两组输入送同一个数。A1 同时接 A1 和 B1，A0 同时接 A0 和 B0。P3 到 P0 分别接同名的灯。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 MUL2：「两位乘法器」那一关的电路，装进了一块芯片。放一个 MUL2。', target: 'palette:MUL2', until: 'placed:MUL2' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
