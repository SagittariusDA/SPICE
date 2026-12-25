/* SPICE — seq-6s1 · 两张便签 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise, bitsOf } = SPICE._lv;
  const ins = ['A', 'D1', 'D0', 'WE', 'CLK'], outs = ['Y1', 'Y0'];
  const parts = [comp('X1', 'RAM2', 500, 300)];
  const wires = ['IN:A.P-X1.A', 'IN:D1.P-X1.DI1', 'IN:D0.P-X1.DI0', 'IN:WE.P-X1.WE', 'IN:CLK.P-X1.CLK', 'X1.DO1-OUT:Y1.P', 'X1.DO0-OUT:Y0.P'];
  const model = {
    init: () => [null, null],
    step: (q, prev, v) => rise(prev, v, 'CLK') && v.WE ? q.map((x, i) => i === v.A ? 2 * v.D1 + v.D0 : x) : q,
    out: (q, v) => bitsOf(outs, q[v.A])
  };
  SPICE._levelDefs.push(level({
    id: 'seq-6s1', tier: 'seq', num: 6.1, parent: 'seq-6', side: 1,
    title: '两张便签',
    goal: 'A 选床号，Y 显示那张床的两位档位。WE 为 1 时，CLK 上升沿才把 D 写到这张床。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['RAM2'],
    layout: ioLayout(ins, [100, 200, 300, 400, 500], outs, [230, 370]),
    groups: [{ name: 'D', bits: ['D1', 'D0'] }, { name: 'Y', bits: ['Y1', 'Y0'] }],
    tests: steps(ins, outs, [{  }, { WE: 1, D: 1 }, { CLK: 1 }, { CLK: 0 }, { A: 1, D: 2 }, { CLK: 1 }, { CLK: 0 }, { WE: 0, D: 0 }, { A: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 1 }, { A: 0, WE: 1, D: 3 }, { CLK: 1 }, { CLK: 0 }, { A: 1 }, { WE: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 0 }, { D: 1 }, { A: 1, WE: 1, D: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 0 }, { A: 1 }], model, { D: ['D1', 'D0'] }),
    solution: circuit(parts, wires),
    wrong: [
      { why: '两床共用一格', circuit: circuit(parts, ['IN:D1.P-X1.DI1', 'IN:D0.P-X1.DI0', 'IN:WE.P-X1.WE', 'IN:CLK.P-X1.CLK', 'X1.DO1-OUT:Y1.P', 'X1.DO0-OUT:Y0.P']) },
      { why: '写入位序反了', circuit: circuit(parts, ['IN:A.P-X1.A', 'IN:WE.P-X1.WE', 'IN:CLK.P-X1.CLK', 'X1.DO1-OUT:Y1.P', 'X1.DO0-OUT:Y0.P', 'IN:D1.P-X1.DI0', 'IN:D0.P-X1.DI1']) }
    ],
    hints: [
      '把两张床各写一次，别用同一个数。先填 1，再填 2。',
      '只切换床号就该换显示，换档才要等时钟。哪个脚管选床？',
      '芯片能存四位，这里只用两位。记下你把每一位送进的地方，读出时别串了。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
