/* SPICE — seq-5s2 · 三张一捆 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise, bitsOf } = SPICE._lv;
  const ins = ['RST', 'CLK'], outs = ['Q1', 'Q0'];
  const parts = [comp('X1', 'CNT4', 580, 300), comp('X2', 'OR', 270, 180)];
  const wires = ['IN:CLK.P-X1.CLK', 'IN:RST.P-X2.A', 'X1.Q1-X2.B', 'X2.Y-X1.LD', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') ? (v.RST ? 0 : (q + 1) % 3) : q,
    out: (q, v) => bitsOf(outs, q)
  };
  SPICE._levelDefs.push(level({
    id: 'seq-5s2', tier: 'seq', num: 5.2, parent: 'seq-5', side: 2,
    title: '三张一捆',
    goal: 'CLK 每个上升沿进一张，Q 按 0、1、2 循环。只要 RST 为 1，上升沿到来时就无条件回到 0。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['CNT4', 'OR'],
    layout: ioLayout(ins, [230, 370], outs, [230, 370]),
    groups: [{ name: 'Q', bits: ['Q1', 'Q0'] }],
    tests: steps(ins, outs, [{  }, { RST: 1 }, { CLK: 1 }, { CLK: 0 }, { RST: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { RST: 1 }, { CLK: 1 }, { CLK: 0 }, { RST: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }], model, {  }),
    solution: circuit(parts, wires),
    wrong: [
      { why: '计到三后才回零', circuit: circuit(parts, ['IN:CLK.P-X1.CLK', 'IN:RST.P-X2.A', 'X2.Y-X1.LD', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P']) },
      { why: '每两张就回零', circuit: circuit(parts, ['IN:CLK.P-X1.CLK', 'IN:RST.P-X2.A', 'X2.Y-X1.LD', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Q0-X2.B']) }
    ],
    hints: [
      '先老老实实数一捆票：0、1、2。在第三张票进来之前，计数器的窗口上写着几？',
      '计数器里“装入数据”和“加一”在同一拍只能选一个。想想怎么利用装入功能，让计数器自己乖乖回到起点。',
      '只检查这个循环里真的会出现的三个数。它们当中有没有哪一位，只在该准备回零的那一刻才亮？另外别忘了让 RST 也能插手清零。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
