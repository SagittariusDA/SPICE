/* SPICE：静电纪元 — side level alu-2s2 (支线练习, CONTRACT §13): SUB4's C as an enable.
 * A − B, or 0 when it would borrow: each bit of the difference AND C (the COUT gate of alu-6). The palette has no
 * inverter, so it cannot build alu-3's comparator. Its text is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['Y1', 'Y0'];
  const io = ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0'];
  const gated = function (gate) {
    return circuit([comp('X1', 'SUB4', 400, 300), comp('X2', gate, 680, 260), comp('X3', gate, 680, 400)],
      io.concat(['X1.D1-X2.A', 'X1.C-X2.B', 'X1.D0-X3.A', 'X1.C-X3.B', 'X2.Y-OUT:Y1.P', 'X3.Y-OUT:Y0.P']));
  };

  SPICE._levelDefs.push(level({
    id: 'alu-2s2', tier: 'alu', num: 2.2, side: 2, parent: 'alu-2',
    title: '不赊账',
    goal: 'Y = A − B，不够减就记 0。A1A0、B1B0 都是两位数。例：3 − 1 得 2；1 − 3 得 0。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'Y', bits: outs }],
    palette: ['SUB4', 'AND', 'OR'],
    layout: ioLayout(ins, [180, 220, 340, 380], outs, [260, 400]),
    tests: truthTable(ins, outs, function (v) { return bitsOf(outs, Math.max(0, num(v, ['A1', 'A0']) - num(v, ['B1', 'B0']))); }),
    solution: gated('AND'),
    wrong: [
      { why: '只接了差：1 − 3 显示了 2（借位后的差）',
        circuit: circuit([comp('X1', 'SUB4', 400, 300)], io.concat(['X1.D1-OUT:Y1.P', 'X1.D0-OUT:Y0.P'])) },
      { why: '用或门合上 C：够减时全亮', circuit: gated('OR') }
    ],
    unlocks: null,
    hints: [
      '先用 SUB4 算 A − B。够减时差就是结果；不够减时差是借过位的数，要把它压成 0。',
      'SUB4 的 C 说明够不够减：够减是 1，不够减是 0。差的每一位都要听 C 的。',
      '让一位差“C 是 1 才放行，C 是 0 就出 0”：哪个门能这样做？两位各用一个，3 个零件就能拿三颗星。',
      '把 A、B 的低两位接进 SUB4。用两个 AND 分别把 D1、D0 和 C 相与，输出接 Y1、Y0。不够减时 C 为 0，两位都清零。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
