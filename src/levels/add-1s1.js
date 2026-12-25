/* SPICE：静电纪元 — side level add-1s1 (支线练习, CONTRACT §13): meet the HA unlocked by add-1.
 * Count how many of two switches are 1 as a two-digit binary number N1 N0: one HA, its carry C is the high digit.
 * Its text (client, brief, fact) is in the text pack, levels['add-1s1']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-1s1', tier: 'adder', num: 1.1, side: 1, parent: 'add-1',
    title: '数到二',
    goal: '数一数 A、B 两个开关有几个是 1，写成两位二进制数 N1 N0。例：两个都是 1，就是 10。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['N1', 'N0'],
    // HA is the part to meet; OR is the one distractor (the slip add-1 warns about: 1+1 has 本位 0).
    palette: ['HA', 'OR'],
    // N1 (the carry) sits above N0 like the digits of the number, so the C wire crosses the S wire once.
    layout: ioLayout(['A', 'B'], [220, 380], ['N1', 'N0'], [220, 380]),
    tests: truthTable(['A', 'B'], ['N1', 'N0'], function (v) { const n = v.A + v.B; return { N1: n >> 1, N0: n & 1 }; }),
    solution: circuit([comp('X1', 'HA', 500, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.C-OUT:N1.P', 'X1.S-OUT:N0.P']),
    wrong: [
      { why: 'S 和 C 接反了：两个都是 1 时，灯显示 01',
        circuit: circuit([comp('X1', 'HA', 500, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:N1.P', 'X1.C-OUT:N0.P']) },
      { why: '低位用了或门：两个都是 1 时 N0 也亮了',
        circuit: circuit([comp('X1', 'HA', 500, 300), comp('X2', 'OR', 700, 440)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.C-OUT:N1.P', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:N0.P']) },
      { why: '只接了开关 A：B 没算进去',
        circuit: circuit([comp('X1', 'HA', 500, 300)], ['IN:A.P-X1.A', 'X1.C-OUT:N1.P', 'X1.S-OUT:N0.P']) }
    ],
    unlocks: null,
    hints: [
      '两个开关最多 2 个是 1，2 写成二进制是 10，所以要两盏灯：N1 是高位，N0 是低位。',
      '一块 HA 就能把 A、B 相加：开关 A、B 接它的两个输入，S 是本位，C 是进位。',
      '看 1+1 那一行：N1 N0 应该是 10，这时 HA 的 S、C 各是几？对上了，只用 1 个零件就能拿三颗星。',
      '把 A、B 接给半加器 HA，本位 S 接 N0，进位 C 接 N1。两个开关都拨到 1，读出来就是二进制的 10。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 HA：上一关你用两个门搭的电路，现在装进了一块芯片。放一个 HA。', target: 'palette:HA', until: 'placed:HA' },
      { text: 'HA 的两个输入接开关 A、B。两个输出：S 是本位，C 是进位。', target: 'comp:X1', until: 'next' },
      { text: 'N1 是高位，N0 是低位。两个输出各接哪盏灯？接好后点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
