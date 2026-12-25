/* SPICE：静电纪元 — side level add-2s1 (支线练习, CONTRACT §13): meet the FA unlocked by add-2.
 * Count how many of three switches are 1 as N1 N0: one FA, with the third switch on CIN (its three inputs add alike).
 * Its text (client, brief, fact) is in the text pack, levels['add-2s1']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-2s1', tier: 'adder', num: 2.1, side: 1, parent: 'add-2',
    title: '数到三',
    goal: '数一数 A、B、C 三个开关有几个是 1，写成两位二进制数 N1 N0。例：三个都是 1，就是 11。',
    mode: 'gate',
    inputs: ['A', 'B', 'C'], outputs: ['N1', 'N0'],
    // FA is the part to meet; HA is the one distractor (it takes only two inputs).
    palette: ['FA', 'HA'],
    // N1 (COUT) sits above N0 like the digits of the number, so the COUT wire crosses the S wire once.
    layout: ioLayout(['A', 'B', 'C'], [150, 300, 450], ['N1', 'N0'], [220, 380]),
    tests: truthTable(['A', 'B', 'C'], ['N1', 'N0'], function (v) { const n = v.A + v.B + v.C; return { N1: n >> 1, N0: n & 1 }; }),
    solution: circuit([comp('X1', 'FA', 500, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'X1.COUT-OUT:N1.P', 'X1.S-OUT:N0.P']),
    wrong: [
      { why: '用了 HA：它只有两个输入，C 没算进去',
        circuit: circuit([comp('X1', 'HA', 500, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.C-OUT:N1.P', 'X1.S-OUT:N0.P']) },
      { why: 'S 和 COUT 接反了：两个是 1 时，灯显示 01',
        circuit: circuit([comp('X1', 'FA', 500, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'X1.S-OUT:N1.P', 'X1.COUT-OUT:N0.P']) },
      { why: '开关 B 接了两个输入，C 没接：B 被数了两遍',
        circuit: circuit([comp('X1', 'FA', 500, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:B.P-X1.CIN', 'X1.COUT-OUT:N1.P', 'X1.S-OUT:N0.P']) }
    ],
    unlocks: null,
    hints: [
      '三个开关最多 3 个是 1，3 写成二进制是 11，两位就够：N1 是高位，N0 是低位。',
      'FA 能把三个一位数相加：A、B、CIN 三个输入地位一样，三个开关各接一个。S 是本位，COUT 是进位。',
      '看 A、B 是 1、C 是 0 那一行：N1 N0 应该是 10，这时 FA 的 S、COUT 各是几？对上了，1 个零件就能拿三颗星。',
      '把 A、B、C 分别接到全加器 FA 的 A、B、CIN。把 S 接 N0，COUT 接 N1，就能数到三。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 FA：上一关的全加器，现在装进了一块芯片。放一个 FA。', target: 'palette:FA', until: 'placed:FA' },
      { text: 'CIN 平时接低位送来的进位。这里它就是第三个输入：把开关 C 接到 CIN。', target: 'pin:X1.CIN', until: 'wire:IN:C.P-X1.CIN' },
      { text: '再接好 A、B 和两盏灯，点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
