/* SPICE — seq-4s2 · 两把钥匙 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise, bitsOf } = SPICE._lv;
  const ins = ['D1', 'D0', 'A', 'B', 'CLK'], outs = ['Q1', 'Q0'];
  const parts = [comp('X1', 'REG4', 650, 270), comp('X2', 'AND', 330, 380)];
  const wires = ['IN:D1.P-X1.D1', 'IN:D0.P-X1.D0', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'IN:CLK.P-X1.CLK', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-X1.LD'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') && v.A && v.B ? 2 * v.D1 + v.D0 : q,
    out: (q, v) => bitsOf(outs, q)
  };
  SPICE._levelDefs.push(level({
    id: 'seq-4s2', tier: 'seq', num: 4.2, parent: 'seq-4', side: 2,
    title: '两把钥匙',
    goal: 'CLK 上升沿，A、B 都为 1 才把两位 D 写入 Q。其余情况保持。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['REG4', 'AND'],
    layout: ioLayout(ins, [100, 200, 300, 400, 500], outs, [230, 370]),
    groups: [{ name: 'D', bits: ['D1', 'D0'] }, { name: 'Q', bits: ['Q1', 'Q0'] }],
    tests: steps(ins, outs, [{  }, { A: 1, B: 1, D: 2 }, { CLK: 1 }, { CLK: 0 }, { A: 0, D: 1 }, { CLK: 1 }, { CLK: 0 }, { A: 1, B: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 1, B: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 3 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }], model, { D: ['D1', 'D0'] }),
    solution: circuit(parts, wires),
    wrong: [
      { why: '只查 A', circuit: circuit(parts, ['IN:D1.P-X1.D1', 'IN:D0.P-X1.D0', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'IN:CLK.P-X1.CLK', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'IN:A.P-X1.LD']) },
      { why: '只查 B', circuit: circuit(parts, ['IN:D1.P-X1.D1', 'IN:D0.P-X1.D0', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'IN:CLK.P-X1.CLK', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'IN:B.P-X1.LD']) }
    ],
    hints: [
      '先别管数字。四种签字情况里，允许换号的有几种？',
      '寄存器可以只用其中两位。把高、低位对应好，再管签字。',
      '先单独测只有 A、只有 B 的两拍。要拦下这两次，哪个控制脚得保持为 0？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
