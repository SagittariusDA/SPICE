/* SPICE — seq-4s1 · 留一张票根 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise, num, bitsOf } = SPICE._lv;
  const ins = ['D3', 'D2', 'D1', 'D0', 'STAMP', 'CLK'], outs = ['Q3', 'Q2', 'Q1', 'Q0'];
  const parts = [comp('X1', 'REG4', 500, 300)];
  const wires = ['IN:D3.P-X1.D3', 'X1.Q3-OUT:Q3.P', 'IN:D2.P-X1.D2', 'X1.Q2-OUT:Q2.P', 'IN:D1.P-X1.D1', 'X1.Q1-OUT:Q1.P', 'IN:D0.P-X1.D0', 'X1.Q0-OUT:Q0.P', 'IN:STAMP.P-X1.LD', 'IN:CLK.P-X1.CLK'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') && v.STAMP ? num(v, ins.slice(0, 4)) : q,
    out: (q, v) => bitsOf(outs, q)
  };
  SPICE._levelDefs.push(level({
    id: 'seq-4s1', tier: 'seq', num: 4.1, parent: 'seq-4', side: 1,
    title: '留一张票根',
    goal: 'CLK 上升沿且 STAMP 为 1 时，把四位号码 D 印到 Q 上；没盖章就继续留着旧号码。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['REG4'],
    layout: ioLayout(ins, [100, 180, 260, 340, 420, 500], outs, [90, 230, 370, 510]),
    groups: [{ name: 'D', bits: ['D3', 'D2', 'D1', 'D0'] }, { name: 'Q', bits: ['Q3', 'Q2', 'Q1', 'Q0'] }],
    tests: steps(ins, outs, [{  }, { D: 9, STAMP: 1 }, { CLK: 1 }, { CLK: 0 }, { STAMP: 0, D: 6 }, { CLK: 1 }, { CLK: 0 }, { STAMP: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 2 }, { CLK: 1 }, { CLK: 0 }, { D: 4 }, { CLK: 1 }, { CLK: 0 }, { D: 8 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }], model, { D: ['D3', 'D2', 'D1', 'D0'] }),
    solution: circuit(parts, wires),
    wrong: [
      { why: '两位号码对调', circuit: circuit(parts, ['IN:D3.P-X1.D3', 'X1.Q3-OUT:Q3.P', 'X1.Q2-OUT:Q2.P', 'X1.Q1-OUT:Q1.P', 'IN:D0.P-X1.D0', 'X1.Q0-OUT:Q0.P', 'IN:STAMP.P-X1.LD', 'IN:CLK.P-X1.CLK', 'IN:D1.P-X1.D2', 'IN:D2.P-X1.D1']) },
      { why: '只接了高三位', circuit: circuit(parts, ['IN:D3.P-X1.D3', 'X1.Q3-OUT:Q3.P', 'IN:D2.P-X1.D2', 'X1.Q2-OUT:Q2.P', 'IN:D1.P-X1.D1', 'X1.Q1-OUT:Q1.P', 'X1.Q0-OUT:Q0.P', 'IN:STAMP.P-X1.LD', 'IN:CLK.P-X1.CLK']) }
    ],
    hints: [
      '这四盏灯需要同时更新，没必要给每一位数字各自单独装一个开关去管。',
      '去零件栏挑一块刚好能装下一张四位车票的芯片。盖章决定这一次要不要收下新票，时钟决定在什么时候收。',
      '试着先盖章记下数字 9，再把章抬起来，改送入数字 6。下一拍到来的时候，四盏灯里哪几盏该跟着变？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
