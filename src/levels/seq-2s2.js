/* SPICE — seq-2s2 · 谁动了封条 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps } = SPICE._lv;
  const ins = ['D', 'LEARN'], outs = ['DIFF'];
  const parts = [comp('X1', 'DLATCH', 390, 400), comp('X2', 'XOR', 680, 240)];
  const wires = ['IN:D.P-X1.D', 'IN:LEARN.P-X1.E', 'IN:D.P-X2.A', 'X1.Q-X2.B', 'X2.Y-OUT:DIFF.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => v.LEARN ? v.D : q,
    out: (q, v) => ({ DIFF: q == null ? null : q ^ v.D })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-2s2', tier: 'seq', num: 2.2, parent: 'seq-2', side: 2,
    title: '谁动了封条',
    goal: 'LEARN 为 1 时记住门磁 D，变为 0 后保留。当前读数和记录不同，DIFF 亮，恢复相同就熄。',
    mode: 'gate', sequence: true, clocks: [], rails: false,
    inputs: ins, outputs: outs, palette: ['DLATCH', 'XOR'],
    layout: ioLayout(ins, [230, 370], outs, [300]),
    tests: steps(ins, outs, [{ LEARN: 1 }, { D: 1 }, { D: 0 }, { LEARN: 0 }, { D: 1 }, { D: 0 }, { D: 1 }, { LEARN: 1 }, { LEARN: 0 }, { D: 0 }, { D: 1 }, { LEARN: 1 }, { D: 0 }, { LEARN: 0 }, { D: 1 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '只读记录', circuit: circuit(parts, ['IN:D.P-X1.D', 'IN:LEARN.P-X1.E', 'IN:D.P-X2.A', 'X1.Q-X2.B', 'X1.Q-OUT:DIFF.P']) },
      { why: '两个比较输入都取实时值', circuit: circuit(parts, ['IN:D.P-X1.D', 'IN:LEARN.P-X1.E', 'IN:D.P-X2.A', 'X2.Y-OUT:DIFF.P', 'IN:D.P-X2.B']) }
    ],
    hints: [
      '只有一根门磁线，却有“现在”和“当时”两个读数。',
      '记录放在锁存器里。无论是否正在学习，比较器都要看见最新读数。',
      '试两次，一次先记 0，一次先记 1。总共四种组合，哪两种该亮？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
