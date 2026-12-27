/* SPICE — add-3s2 · 四张凳子 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { truthTable, comp, circuit, ioLayout, level, bitsOf } = SPICE._lv;
  const ins = ['A', 'B', 'C', 'D'], outs = ['N2', 'N1', 'N0'];
  const parts = [comp('X1', 'FA', 300, 240), comp('X2', 'HA', 520, 420), comp('X3', 'HA', 720, 220)];
  const first = ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN'];
  const units = ['X1.S-X2.A', 'IN:D.P-X2.B', 'X2.S-OUT:N0.P'];
  const twos = ['X1.COUT-X3.A', 'X2.C-X3.B', 'X3.S-OUT:N1.P', 'X3.C-OUT:N2.P'];

  SPICE._levelDefs.push(level({
    id: 'add-3s2', tier: 'adder', num: 3.2, parent: 'add-3', side: 2,
    title: '四张凳子',
    goal: 'A、B、C、D 各管一张凳子，有人坐就报 1。用 N2N1N0 显示一共坐了几个人，四张坐满时显示 100。',
    mode: 'gate', palette: ['HA', 'FA'],
    inputs: ins, outputs: outs,
    layout: ioLayout(ins, [120, 230, 340, 470], outs, [160, 280, 430]),
    tests: truthTable(ins, outs, v => bitsOf(outs, v.A + v.B + v.C + v.D)),
    solution: circuit(parts, first.concat(units, twos)),
    wrong: [
      { why: '只数了前三张凳子', circuit: circuit(parts, first.concat([units[0], units[2]], twos)) },
      { why: '漏掉先数三人时的进位', circuit: circuit(parts, first.concat(units, twos.slice(1))) },
      { why: '把后一次进位直接当成四人', circuit: circuit(parts.slice(0, 2),
        first.concat(units, ['X1.COUT-OUT:N1.P', 'X2.C-OUT:N2.P'])) }
    ],
    hints: [
      '先让凳子 D 空着不坐人。想一想，前三张凳子最多能坐几个人，用几位二进制数就能写得下？',
      '现在让第四个人坐到凳子 D 上。新加进来的这个 1，和刚才已经算出来的结果里哪一位的分量是相同的？',
      '两个客人坐 A、B 和坐 A、D，报数牌显示的数必须一模一样。分别追一遍两次进位的去向，看看它们各自代表几个人？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
