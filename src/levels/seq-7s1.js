/* SPICE — seq-7s1 · 找零盘 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise, bitsOf } = SPICE._lv;
  const ins = ['B1', 'B0', 'LD', 'PAY', 'CLK'], outs = ['Q3', 'Q2', 'Q1', 'Q0', 'Z'];
  const parts = [comp('X1', 'ACC', 500, 300)];
  const wires = ['VDD.P-X1.F1', 'IN:LD.P-X1.LD', 'IN:CLK.P-X1.CLK', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Z-OUT:Z.P', 'IN:B0.P-X1.B0', 'IN:B1.P-X1.B1', 'IN:PAY.P-X1.EN'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') ? (v.LD ? 2*v.B1 + v.B0 : (q + v.PAY * (2*v.B1 + v.B0)) % 16) : q,
    out: (q, v) => ({ ...bitsOf(outs.slice(0, 4), q), Z: q == null ? null : +(q === 0) })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-7s1', tier: 'seq', num: 7.1, parent: 'seq-7', side: 1,
    title: '找零盘',
    goal: 'CLK 上升沿，LD 优先把两位 B 装入 Q，否则 PAY 为 1 就加上 B。满 16 归零重数，Q 为 0 时 Z 亮。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: true,
    inputs: ins, outputs: outs, palette: ['ACC'],
    layout: ioLayout(ins, [100, 200, 300, 400, 500], outs, [100, 200, 300, 400, 500]),
    groups: [{ name: 'Q', bits: ['Q3', 'Q2', 'Q1', 'Q0'] }, { name: 'B', bits: ['B1', 'B0'] }],
    tests: steps(ins, outs, [{  }, { LD: 1, B: 2 }, { CLK: 1 }, { CLK: 0 }, { LD: 0, PAY: 1, B: 3 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { PAY: 0 }, { CLK: 1 }, { CLK: 0 }, { PAY: 1 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { B: 2 }, { CLK: 1 }, { CLK: 0 }, { B: 1 }, { CLK: 1 }, { CLK: 0 }, { LD: 1, B: 0 }, { CLK: 1 }, { CLK: 0 }, { B: 3 }, { CLK: 1 }, { CLK: 0 }], model, { B: ['B1', 'B0'] }),
    solution: circuit(parts, wires),
    wrong: [
      { why: '把加法选成减法', circuit: circuit(parts, ['IN:LD.P-X1.LD', 'IN:CLK.P-X1.CLK', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Z-OUT:Z.P', 'IN:B0.P-X1.B0', 'IN:B1.P-X1.B1', 'IN:PAY.P-X1.EN', 'VDD.P-X1.F1', 'VDD.P-X1.F0']) },
      { why: '漏掉收款许可', circuit: circuit(parts, ['VDD.P-X1.F1', 'IN:LD.P-X1.LD', 'IN:CLK.P-X1.CLK', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'X1.Z-OUT:Z.P', 'IN:B0.P-X1.B0', 'IN:B1.P-X1.B1', 'VDD.P-X1.EN']) }
    ],
    hints: [
      '第一桌的钱也许在开摊前就放进盘里了。装入时别把昨天的数加进来。',
      '先不收钱，试试 LD 和 PAY 同时按。再看哪种运算能让两个 3 变成 6。',
      '芯片有一只脚专管报零。剩下两只功能脚，先在零件说明里找到加法那一行。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
