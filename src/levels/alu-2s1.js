/* SPICE：静电纪元 — side level alu-2s1 (支线练习, CONTRACT §13): meet the SUB4 unlocked by alu-2.
 * A fixed operand from the power rail: B = 0001 is VDD on B0 (the other B pins open read 0); 0 − 1 wraps to 15.
 * Its text (client, brief, fact) is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], D = ['D3', 'D2', 'D1', 'D0'], outs = ['C'].concat(D);
  const chip = [comp('X1', 'SUB4', 560, 300)];
  const io = A.map(function (n) { return 'IN:' + n + '.P-X1.' + n; });
  const lamps = ['X1.C-OUT:C.P', 'X1.D3-OUT:D3.P', 'X1.D2-OUT:D2.P', 'X1.D1-OUT:D1.P', 'X1.D0-OUT:D0.P'];

  SPICE._levelDefs.push(level({
    id: 'alu-2s1', tier: 'alu', num: 2.1, side: 1, parent: 'alu-2',
    title: '倒计时',
    goal: 'D = A − 1。A 是四位数；A 为 0 时不够减，C 灭，D 绕回 15（1111）。',
    mode: 'gate',
    rails: true,
    inputs: A, outputs: outs,
    groups: [{ name: 'A', bits: A }, { name: 'D', bits: D }],
    palette: ['SUB4', 'OR'],
    layout: Object.assign(ioLayout(A, [160, 220, 280, 340], outs, [180, 240, 300, 360, 420]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(A, outs, function (v) { const a = num(v, A); return Object.assign({ C: a >= 1 ? 1 : 0 }, bitsOf(D, (a + 15) % 16)); }),
    solution: circuit(chip, io.concat(['VDD.P-X1.B0'], lamps)),
    wrong: [
      { why: '1 接到了 B3：减的是 8', circuit: circuit(chip, io.concat(['VDD.P-X1.B3'], lamps)) },
      { why: 'B 全空着：减的是 0', circuit: circuit(chip, io.concat(lamps)) }
    ],
    unlocks: null,
    hints: [
      'SUB4 算 A − B。这一关的 B 一直是 1，写成四位就是 0001。',
      '一直是 1 的信号从电源 VDD 来，一直是 0 的从地 GND 来；空着的输入也按 0 算。',
      'B 的四个引脚里，只有最低位 B0 该是 1：把它接到 VDD。1 个零件就能拿三颗星。',
      '把 A 的四位送进 SUB4。B 端只给 B0 接 VDD，其他位留空，减掉的数就是 0001。四位差接 D，C 接 C 灯。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 SUB4：「减法器」那一关的电路。放一个 SUB4，再看看电源 VDD 和地 GND。', target: 'palette:SUB4', until: 'placed:SUB4' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
