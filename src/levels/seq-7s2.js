/* SPICE — seq-7s2 · 空箱别再扣 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise, bitsOf } = SPICE._lv;
  const ins = ['LD', 'OUT', 'CLK'], outs = ['Q3', 'Q2', 'Q1', 'Q0', 'Z'];
  const parts = [comp('X1', 'ACC', 480, 280), comp('X2', 'NAND', 700, 470)];
  const wires = ['VDD.P-X1.F1', 'IN:LD.P-X1.LD', 'IN:CLK.P-X1.CLK', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Z-OUT:Z.P', 'IN:OUT.P-X1.F0', 'VDD.P-X1.B0', 'X1.Z-X2.A', 'IN:OUT.P-X2.B', 'X2.Y-X1.EN'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') ? (v.LD ? 1 : v.OUT ? Math.max(0, q - 1) : (q + 1) % 16) : q,
    out: (q, v) => ({ ...bitsOf(outs.slice(0, 4), q), Z: q == null ? null : +(q === 0) })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-7s2', tier: 'seq', num: 7.2, parent: 'seq-7', side: 2,
    title: '空箱别再扣',
    goal: 'CLK 上升沿，LD 为 1 就装入 1；否则 OUT 为 0 加一，为 1 减一，零时禁止再减。Q 存四位，Z 报零。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: true,
    inputs: ins, outputs: outs, palette: ['ACC', 'NAND'],
    layout: ioLayout(ins, [160, 300, 440], outs, [100, 200, 300, 400, 500]),
    groups: [{ name: 'Q', bits: ['Q3', 'Q2', 'Q1', 'Q0'] }],
    tests: steps(ins, outs, [{  }, { LD: 1 }, { CLK: 1 }, { CLK: 0 }, { LD: 0, OUT: 1 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { OUT: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { OUT: 1 }, { CLK: 1 }, { CLK: 0 }, { LD: 1 }, { CLK: 1 }, { CLK: 0 }, { LD: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { OUT: 0 }, { CLK: 1 }, { CLK: 0 }], model, {  }),
    solution: circuit(parts, wires),
    wrong: [
      { why: '放行所有请求', circuit: circuit(parts, ['VDD.P-X1.F1', 'IN:LD.P-X1.LD', 'IN:CLK.P-X1.CLK', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Z-OUT:Z.P', 'IN:OUT.P-X1.F0', 'VDD.P-X1.B0', 'X1.Z-X2.A', 'IN:OUT.P-X2.B', 'VDD.P-X1.EN']) },
      { why: '进出方向没切换', circuit: circuit(parts, ['VDD.P-X1.F1', 'IN:LD.P-X1.LD', 'IN:CLK.P-X1.CLK', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Z-OUT:Z.P', 'VDD.P-X1.B0', 'X1.Z-X2.A', 'IN:OUT.P-X2.B', 'X2.Y-X1.EN']) }
    ],
    hints: [
      '先确保平时能正常加一和减一，然后再专门测试空箱时按出库。想一想，哪两根信号同时亮起来的时候，才应该让它停手？',
      '不用再另外搭一套计数器来记空箱。累加器 ACC 自己就已经知道箱子是不是空的了。',
      '留意 EN 和 LD 这两个引脚的区别。想要拦下这一次扣减，得把原来的数 0 好好留住，不能把起始库存 1 又重新装一遍。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
