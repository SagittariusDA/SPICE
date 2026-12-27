/* SPICE — seq-5s1 · 隔两拍换班 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps, rise } = SPICE._lv;
  const ins = ['RST', 'CLK'], outs = ['WEST'];
  const parts = [comp('X1', 'CNT4', 500, 300)];
  const wires = ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q1-OUT:WEST.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => rise(prev, v, 'CLK') ? (v.RST ? 0 : (q + 1) % 4) : q,
    out: (q, v) => ({ WEST: q == null ? null : q >> 1 })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-5s1', tier: 'seq', num: 5.1, parent: 'seq-5', side: 1,
    title: '隔两拍换班',
    goal: 'CLK 上升沿计数，RST 为 1 时清零。灯 WEST 从清零起依次显示 0、0、1、1，循环不停。',
    mode: 'gate', sequence: true, clocks: ['CLK'], rails: false,
    inputs: ins, outputs: outs, palette: ['CNT4'],
    layout: ioLayout(ins, [230, 370], outs, [300]),
    tests: steps(ins, outs, [{  }, { RST: 1 }, { CLK: 1 }, { CLK: 0 }, { RST: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { RST: 1 }, { CLK: 1 }, { CLK: 0 }, { RST: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }, { CLK: 1 }, { CLK: 0 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '换班太快', circuit: circuit(parts, ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q0-OUT:WEST.P']) },
      { why: '换班太慢', circuit: circuit(parts, ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q2-OUT:WEST.P']) }
    ],
    hints: [
      '先把头八拍的二进制计数顺序一行行写下来，其中清零的那一拍写 0000。',
      '计数器输出里的每一位都在闪烁，但快慢并不一样。对照刚才写下的序列，哪一位的节奏正好跟道岔换班一样？',
      '这一关里没接线的数据输入都按 0 计算。把复位开关 RST 按住两拍，看看它是不是老老实实停在起点不动。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
