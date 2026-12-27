/* SPICE — seq-6s2 · 别碰原稿 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise } = SPICE._lv;
  const ins = ['A', 'D', 'REC', 'KEY', 'CLK'], outs = ['Y'];
  const parts = [comp('X1', 'RAM2', 710, 290), comp('X2', 'NOT', 240, 120), comp('X3', 'OR', 370, 280), comp('X4', 'AND', 520, 420)];
  const wires = ['IN:A.P-X1.A', 'IN:D.P-X1.DI0', 'IN:CLK.P-X1.CLK', 'X1.DO0-OUT:Y.P', 'IN:A.P-X2.A', 'X2.Y-X3.A', 'IN:KEY.P-X3.B', 'IN:REC.P-X4.A', 'X3.Y-X4.B', 'X4.Y-X1.WE'];
  const model = {
    init: () => [null, null],
    step: (q, prev, v) => rise(prev, v, 'CLK') && v.REC && (!v.A || v.KEY) ? q.map((x, i) => i === v.A ? v.D : x) : q,
    out: (q, v) => ({ Y: q[v.A] })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-6s2', tier: 'seq', num: 6.2, parent: 'seq-6', side: 2,
    title: '别碰原稿',
    goal: 'A 选带，Y 随时显示记录。CLK 上升沿且 REC 为 1 才能录入 D；如果写的是 1 号带，还得 KEY 为 1。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['RAM2', 'NOT', 'OR', 'AND'],
    layout: ioLayout(ins, [100, 200, 300, 400, 500], outs, [300]),
    tests: steps(ins, outs, [{  }, { REC: 1, D: 1 }, { CLK: 1 }, { CLK: 0 }, { A: 1, KEY: 1, D: 0 }, { CLK: 1 }, { CLK: 0 }, { D: 1, KEY: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 0 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 1, D: 1, KEY: 1 }, { CLK: 1 }, { CLK: 0 }, { REC: 0, D: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 0 }, { A: 1 }, { A: 0, REC: 1, D: 1, KEY: 0 }, { CLK: 1 }, { CLK: 0 }, { A: 1 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '不查钥匙', circuit: circuit(parts, ['IN:A.P-X1.A', 'IN:D.P-X1.DI0', 'IN:CLK.P-X1.CLK', 'X1.DO0-OUT:Y.P', 'IN:A.P-X2.A', 'X2.Y-X3.A', 'IN:KEY.P-X3.B', 'IN:REC.P-X4.A', 'X3.Y-X4.B', 'IN:REC.P-X1.WE']) },
      { why: '只查钥匙，没按录音也会写', circuit: circuit(parts, ['IN:A.P-X1.A', 'IN:D.P-X1.DI0', 'IN:CLK.P-X1.CLK', 'X1.DO0-OUT:Y.P', 'IN:A.P-X2.A', 'X2.Y-X3.A', 'IN:KEY.P-X3.B', 'IN:REC.P-X4.A', 'X3.Y-X4.B', 'IN:KEY.P-X1.WE']) }
    ],
    hints: [
      '就算没有钥匙，也照样可以在 0 号带上录音。先把所有“不该拦住”的情况老老实实写出来。',
      '这里要保护的是写入动作，而不是读取动作。要是把读出的导线拔掉了，连平时听原稿都会出问题。',
      '在确实按下了录音键 REC 的前提下，地址和钥匙的四种组合里，其实只有哪一种情况必须拒绝写入？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
