/* SPICE — seq-3s1 · 冲洗底片 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise } = SPICE._lv;
  const ins = ['D', 'CLK'], outs = ['NEG'];
  const parts = [comp('X1', 'NOT', 320, 210), comp('X2', 'DFF', 630, 310)];
  const wires = ['IN:D.P-X1.A', 'X1.Y-X2.D', 'IN:CLK.P-X2.CLK', 'X2.Q-OUT:NEG.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') ? 1 - v.D : q,
    out: (q, v) => ({ NEG: q })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-3s1', tier: 'seq', num: 3.1, parent: 'seq-3', side: 1,
    title: '冲洗底片',
    goal: '每次 CLK 上升沿，NEG 记下当时 D 的反相。两次曝光之间，D 怎么变都不影响底片。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['NOT', 'DFF'],
    layout: ioLayout(ins, [230, 370], outs, [300]),
    tests: steps(ins, outs, [{  }, { D: 1 }, { CLK: 1 }, { D: 0 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { D: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }, { D: 1 }, { CLK: 1 }, { CLK: 0 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '没有反色', circuit: circuit(parts, ['IN:D.P-X1.A', 'IN:CLK.P-X2.CLK', 'X2.Q-OUT:NEG.P', 'IN:D.P-X2.D']) },
      { why: '光线一变底片就变', circuit: circuit(parts, ['IN:D.P-X1.A', 'X1.Y-X2.D', 'IN:CLK.P-X2.CLK', 'X1.Y-OUT:NEG.P']) }
    ],
    hints: [
      '先找快门按下的瞬间。松开快门算不算又照了一张？',
      '底片和原景的明暗相反。用一个开关试试，明变暗时该看见几？',
      '画两列，分别写下曝光那一刻的 D 和冲洗后的 NEG。别把时钟的方向也弄反了。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
