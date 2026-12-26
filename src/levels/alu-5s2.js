/* SPICE — alu-5s2 · 箱子也有分量 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;
  const a = ['A1', 'A0'], b = ['B1', 'B0'], ins = a.concat(b), outs = ['P3', 'P2', 'P1', 'P0'];
  const parts = [comp('X1', 'MUL2', 260, 300), comp('X2', 'HA', 460, 420),
    comp('X3', 'FA', 620, 300), comp('X4', 'HA', 780, 160)];
  const cargo = ins.map(n => 'IN:' + n + '.P-X1.' + n);
  const columns = ['X1.P0-OUT:P0.P',
    'X1.P1-X2.A', 'IN:A0.P-X2.B', 'X2.S-OUT:P1.P',
    'X1.P2-X3.A', 'IN:A1.P-X3.B', 'X2.C-X3.CIN', 'X3.S-OUT:P2.P',
    'X1.P3-X4.A', 'X3.COUT-X4.B', 'X4.S-OUT:P3.P'];

  SPICE._levelDefs.push(level({
    id: 'alu-5s2', tier: 'alu', num: 5.2, parent: 'alu-5', side: 2,
    title: '箱子也有分量',
    goal: '有 A1A0 只箱子，每只空箱重 2 千克，各装 B1B0 千克货。用 P3P2P1P0 报出连箱带货的总重量。',
    mode: 'gate', palette: ['MUL2', 'HA', 'FA', 'ADD4'],
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: a }, { name: 'B', bits: b }, { name: 'P', bits: outs }],
    layout: ioLayout(ins, [150, 240, 340, 430], outs, [150, 270, 400, 500]),
    tests: truthTable(ins, outs, v => bitsOf(outs, num(v, a) * (num(v, b) + 2))),
    solution: circuit(parts, cargo.concat(columns)),
    wrong: [
      { why: '只报货重', circuit: circuit(parts.slice(0, 1), cargo.concat(outs.map(p => 'X1.' + p + '-OUT:' + p + '.P'))) },
      { why: '拿每箱货重当成了箱数', circuit: circuit(parts, cargo.concat(columns.map(w => w.replace('IN:A', 'IN:B')))) },
      { why: '漏掉向最高位的进位', circuit: circuit(parts, cargo.concat(columns.filter(w => w !== 'X3.COUT-X4.B'))) }
    ],
    hints: [
      '先把货卸干净。B 为 0 时磅秤也有读数，拿一只、两只、三只空箱分别试试。',
      '把货重和空箱总重分开列两行。每只箱子都重 2 千克，空箱那行的个位会出现 1 吗？',
      '拿两只箱子，每只装 2 千克。货和箱子各重 4 千克，合起来该是哪盏灯亮？沿着竖式找一找进位。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
