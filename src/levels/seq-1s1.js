/* SPICE — seq-1s1 · 等一声回话 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level, comp, circuit, ioLayout, steps } = SPICE._lv;
  const ins = ['BELL', 'OK'], outs = ['WAIT'];
  const parts = [comp('X1', 'SR', 500, 300)];
  const wires = ['IN:BELL.P-X1.S', 'IN:OK.P-X1.R', 'X1.Q-OUT:WAIT.P'];
  const model = {
    init: () => null,
    step: (q, prev, v) => v.BELL ? 1 : v.OK ? 0 : q,
    out: (q, v) => ({ WAIT: q })
  };
  SPICE._levelDefs.push(level({
    id: 'seq-1s1', tier: 'seq', num: 1.1, parent: 'seq-1', side: 1,
    title: '等一声回话',
    goal: '按过 BELL，WAIT 就亮。按过 OK 才灭。两键都松开时保持原状，不会同时按。',
    mode: 'gate', sequence: true, clocks: [], rails: false,
    inputs: ins, outputs: outs, palette: ['SR'],
    layout: ioLayout(ins, [230, 370], outs, [300]),
    tests: steps(ins, outs, [{  }, { BELL: 1 }, { BELL: 0 }, { BELL: 1 }, { BELL: 0 }, { OK: 1 }, { OK: 0 }, { OK: 1 }, { OK: 0 }, { BELL: 1 }, { BELL: 0 }, { OK: 1 }, { OK: 0 }], model),
    solution: circuit(parts, wires),
    wrong: [
      { why: '把门铃当灯，手一松就灭', circuit: circuit(parts, ['IN:BELL.P-X1.S', 'IN:OK.P-X1.R', 'IN:BELL.P-OUT:WAIT.P']) },
      { why: '灯的意思反了', circuit: circuit(parts, ['IN:BELL.P-X1.S', 'IN:OK.P-X1.R', 'X1.QN-OUT:WAIT.P']) }
    ],
    tutorial: [{ text: '把刚拿到的 SR 放上画布。它会记住你上一次叫它做什么。', target: 'palette:SR', until: 'placed:SR' }],
    hints: [
      '试试第一个客人按完铃就走的那一步。手已经松了，灯还得亮。',
      '零件栏里有一块专门记住一次请求的芯片。看一眼它的两个输入各管什么。',
      '分清“这儿有人等”和“这儿没人等”。第一次按铃后，你要看的那只脚应该是 1。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
