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
    goal: '烟感 S 为 1 时警灯 AL 一定亮；只有 S 为 0 时才允许用静音键 R 熄灯。两者都是 0 时保持原状。',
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
      '先盯住两个开关同时拨到 1 的那一行。烟感报警和静音复位撞在一起时，应该由谁说了算？',
      'SR 锁存器有一种输入组合会让存着的状态变成未知。千万别把互相冲突的两个请求同时送进它的引脚里。',
      '你可以把静音键 R 当成一份申请。先列出来在哪些行里准许这份申请通过，再挑合适的门电路来替它把关。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
