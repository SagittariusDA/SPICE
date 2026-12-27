/* SPICE — add-3s1 · 再捎一个 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;
  const seats = ['A1', 'A0'], ins = seats.concat('B'), outs = ['N2', 'N1', 'N0'];
  const parts = [comp('X1', 'HA', 320, 400), comp('X2', 'HA', 600, 200)];
  const wires = ['IN:A0.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:N0.P',
    'IN:A1.P-X2.A', 'X1.C-X2.B', 'X2.S-OUT:N1.P', 'X2.C-OUT:N2.P'];

  SPICE._levelDefs.push(level({
    id: 'add-3s1', tier: 'adder', num: 3.1, parent: 'add-3', side: 1,
    title: '再捎一个',
    goal: '车上原本有 A1A0 人。开关 B 为 1 表示又上了一人，为 0 表示没人上车。用 N2N1N0 报出总人数。',
    mode: 'gate', palette: ['HA', 'FA'],
    inputs: ins, outputs: outs,
    layout: ioLayout(ins, [160, 340, 460], outs, [140, 260, 430]),
    tests: truthTable(ins, outs, v => bitsOf(outs, num(v, seats) + v.B)),
    solution: circuit(parts, wires),
    wrong: [
      { why: '只改了个位，漏了进位', circuit: circuit(parts, wires.filter(w => w !== 'X1.C-X2.B')) },
      { why: '把个位的和送去进位', circuit: circuit(parts, wires.map(w => w === 'X1.C-X2.B' ? 'X1.S-X2.B' : w)) },
      // Feed the high digit through a spare HA with its other input open (0).
      // The display reads 000 at four, instead of failing on a floating lamp on every row.
      { why: '人数到四时掉回零', circuit: circuit(parts.concat(comp('X3', 'HA', 780, 200)),
        wires.slice(0, -2).concat(['X2.S-X3.A', 'X3.S-OUT:N1.P', 'X3.C-OUT:N2.P'])) }
    ],
    hints: [
      '先让开关 B 保持在 0，也就是没人新上车。把车上原有的人数从零依次拨到三，看看报数器有没有多算一个人。',
      '试试车上原本有一人和两人时，各自再添一个人。哪一次只需要改个位就够了？哪一次还得往高一位通知进位？',
      '三个人再上一个人，一共有四个人，写成二进制刚好要用上第三盏灯。自己在纸上画个竖式，数一数这一回进位一共走了几步。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
