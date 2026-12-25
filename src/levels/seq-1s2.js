/* SPICE — seq-1s2 · 烟没散 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps } = SPICE._lv;
  const ins = ['S', 'R'], outs = ['AL'];
  const parts = [comp('X1', 'SR', 700, 250), comp('X2', 'NOT', 290, 170), comp('X3', 'AND', 480, 390)];
  const wires = ['IN:S.P-X1.S', 'IN:S.P-X2.A', 'X2.Y-X3.A', 'IN:R.P-X3.B', 'X3.Y-X1.R', 'X1.Q-OUT:AL.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => v.S ? 1 : v.R ? 0 : q,
    out: (q, v) => ({ AL: q })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-1s2', tier: 'seq', num: 1.2, parent: 'seq-1', side: 2,
    title: '烟没散',
    goal: '烟感 S 为 1 时 AL 一定亮。S 为 0 才准用 R 熄灯。两者都是 0 时保持。',
    mode: 'gate', sequence: true, clocks: [], rails: false,
    inputs: ins, outputs: outs, palette: ['SR', 'NOT', 'AND'],
    layout: ioLayout(ins, [230, 370], outs, [300]),
    tests: steps(ins, outs, [{  }, { R: 1 }, { S: 1 }, { R: 0 }, { R: 1 }, { S: 0 }, { R: 0 }, { S: 1 }, { S: 0 }, { R: 1 }, { R: 0 }, { S: 1, R: 1 }, { R: 0 }, { S: 0 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '按键直通，遇到烟感两路同时为高', circuit: circuit(parts, ['IN:S.P-X1.S', 'IN:S.P-X2.A', 'X2.Y-X3.A', 'IN:R.P-X3.B', 'X1.Q-OUT:AL.P', 'IN:R.P-X1.R']) },
      { why: '只在有烟时允许复位', circuit: circuit(parts, ['IN:S.P-X1.S', 'IN:S.P-X2.A', 'IN:R.P-X3.B', 'X3.Y-X1.R', 'X1.Q-OUT:AL.P', 'IN:S.P-X3.A']) }
    ],
    hints: [
      '先盯住两个开关一起拨到 1 的那一行。烟感和复位，谁说了算？',
      'SR 有一种输入组合会让状态变成未知。别把互相打架的请求一起送进去。',
      '可以把静音键当成一份申请。列出哪几行准许申请通过，再挑门来管它。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
