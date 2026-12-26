/* SPICE — seq-2s1 · 冻住车牌 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps } = SPICE._lv;
  const ins = ['D', 'HOLD'], outs = ['Q'];
  const parts = [comp('X1', 'DLATCH', 630, 300), comp('X2', 'NOT', 310, 390)];
  const wires = ['IN:D.P-X1.D', 'IN:HOLD.P-X2.A', 'X2.Y-X1.E', 'X1.Q-OUT:Q.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => v.HOLD ? q : v.D,
    out: (q, v) => ({ Q: q })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-2s1', tier: 'seq', num: 2.1, parent: 'seq-2', side: 1,
    title: '冻住车牌',
    goal: 'HOLD 为 0 时灯 Q 随 D 变化，HOLD 为 1 时保留扣住前的那一位。',
    mode: 'gate', sequence: true, clocks: [], rails: false,
    inputs: ins, outputs: outs, palette: ['DLATCH', 'NOT'],
    layout: ioLayout(ins, [230, 370], outs, [300]),
    tests: steps(ins, outs, [{  }, { D: 1 }, { HOLD: 1 }, { D: 0 }, { D: 1 }, { D: 0 }, { HOLD: 0 }, { HOLD: 1 }, { D: 1 }, { HOLD: 0 }, { D: 0 }, { D: 1 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '把扣住当成放行', circuit: circuit(parts, ['IN:D.P-X1.D', 'IN:HOLD.P-X2.A', 'X1.Q-OUT:Q.P', 'IN:HOLD.P-X1.E']) },
      { why: '直接显示实时数据', circuit: circuit(parts, ['IN:D.P-X1.D', 'IN:HOLD.P-X2.A', 'X2.Y-X1.E', 'IN:D.P-OUT:Q.P']) }
    ],
    tutorial: [{ text: '这回用一只 DLATCH 试试。先看它什么时候肯改口。', target: 'palette:DLATCH', until: 'placed:DLATCH' }],
    hints: [
      '把 HOLD 来回拨一次，看看哪一段需要把窗口打开。',
      'DLATCH 的使能脚管的是“准写”。夹子管的是“不准写”。',
      '把两种说法各列一栏，哪一栏和 E 的意思一致？数据那根线不用跟着改。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
