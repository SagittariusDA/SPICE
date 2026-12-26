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
    goal: '数一数 A、B、C 三个开关里有几个是 1，写成两位二进制数 N1 N0。例如三个都是 1 时，结果就是 11。',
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
      '三个开关里最多有 3 个是 1，而 3 写成二进制是 11，所以用两位就够表示了：N1 是高位，N0 是低位。',
      'FA 刚好能把三个一位数相加，它的 A、B、CIN 三个输入地位是一样的，把三个开关各接一个就行。输出的 S 是本位，COUT 是进位。',
      '看看 A 和 B 是 1、C 是 0 那一行：N1 N0 应该是 10，这时候 FA 的 S 和 COUT 各自是几？接对了的话，只用 1 个零件就能拿三颗星。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 FA，就是你在「全加器」里搭的电路，现在已经装进一块芯片里了。先放一个 FA 到画布上。', target: 'palette:FA', until: 'placed:FA' },
      { text: 'CIN 平时用来接低位送来的进位，但在这里它就是第三个输入，所以把开关 C 接到 CIN 上。', target: 'pin:X1.CIN', until: 'wire:IN:C.P-X1.CIN' },
      { text: '接着再接好开关 A、B 和两盏输出灯，然后点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
