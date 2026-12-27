/* SPICE — seq-3s2 · 晚一班车 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise } = SPICE._lv;
  const ins = ['D', 'CLK'], outs = ['NOW', 'OLD'];
  const parts = [comp('X1', 'DFF', 330, 180), comp('X2', 'DFF', 660, 400)];
  const wires = ['IN:D.P-X1.D', 'IN:CLK.P-X1.CLK', 'IN:CLK.P-X2.CLK', 'X1.Q-OUT:NOW.P', 'X1.Q-X2.D', 'X2.Q-OUT:OLD.P'];
  const model = {
    init: () => [null, null],
    step: (q, prev, v) => rise(prev, v, 'CLK') ? [v.D, q[0]] : q,
    out: (q, v) => ({ NOW: q[0], OLD: q[1] })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-3s2', tier: 'seq', num: 3.2, parent: 'seq-3', side: 2,
    title: '晚一班车',
    goal: 'CLK 上升沿把 D 记到 NOW，同时把原来的 NOW 移到 OLD。第一拍以前的记录未知。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['DFF'],
    layout: ioLayout(ins, [230, 370], outs, [230, 370]),
    tests: steps(ins, outs, [{  }, { D: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { D: 1 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '两站都在读新数据', circuit: circuit(parts, ['IN:D.P-X1.D', 'IN:CLK.P-X1.CLK', 'IN:CLK.P-X2.CLK', 'X1.Q-OUT:NOW.P', 'X2.Q-OUT:OLD.P', 'IN:D.P-X2.D']) },
      { why: '后站没听见时钟', circuit: circuit(parts, ['IN:D.P-X1.D', 'IN:CLK.P-X1.CLK', 'X1.Q-OUT:NOW.P', 'X1.Q-X2.D', 'X2.Q-OUT:OLD.P']) }
    ],
    hints: [
      '把连续三次到站的记录分别写在三格纸上，对着看一看。NOW 和 OLD 这两盏灯之间，总是隔着几格？',
      '既然要同时保留这一次和上一次的记录，只用一位存储够不够装？',
      '在同一个上升沿那一拍里，触发器读到的是彼此更新之前的旧值。想一想，第二份记录的数据应该从哪里取过来？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
