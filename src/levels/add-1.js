/* SPICE：静电纪元 — level add-1: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['add-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'add-1', tier: 'adder', num: 1,
    title: '一加一等于十',
    goal: '把 A + B 的和写成两位二进制数 C S：C 是进位，S 是本位。例如 1 + 1 = 10，也就是 C=1、S=0。',
    mode: 'gate',
    inputs: ['A', 'B'], outputs: ['S', 'C'],
    palette: GATES_ALL.slice(),
    layout: ioLayout(['A', 'B'], [220, 380], ['S', 'C'], [220, 380]),
    tests: truthTable(['A', 'B'], ['S', 'C'], function (v) { return { S: v.A ^ v.B, C: v.A & v.B }; }),
    solution: circuit([comp('X1', 'XOR', 500, 220), comp('X2', 'AND', 500, 380)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:S.P', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:C.P']),
    wrong: [
      { why: '本位用了或门：1+1 的本位应该是 0',
        circuit: circuit([comp('X1', 'OR', 500, 220), comp('X2', 'AND', 500, 380)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:S.P', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:C.P']) },
      { why: 'S 和 C 接反了',
        circuit: circuit([comp('X1', 'XOR', 500, 220), comp('X2', 'AND', 500, 380)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:C.P', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:S.P']) },
      { why: '忘了进位 C：它一直悬空',
        circuit: circuit([comp('X1', 'XOR', 500, 220)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:S.P']) }
    ],
    unlocks: 'HA',
    hints: [
      '把四种情况都列出来：0+0=00，0+1=01，1+0=01，1+1=10。每个结果都是两位数，比如 10 就是进位 C=1、本位 S=0。',
      'S 和 C 这两列各自正好是一个逻辑门的输出。C 那一列只在 1+1 那一行是 1，两个都是 1 才为 1，正是你搭过的与门 AND。那 S 那一列又是哪个门？',
      'S 那一列按顺序是 0、1、1、0，也就是 A 和 B 怎样的时候它才是 1？这个门你在门电路层级搭过。两个门都要接 A 和 B，只用 2 个零件就能拿三颗星。',
      '把开关 A 和 B 同时接到 XOR 和 AND 上，让 XOR 的输出接本位 S，让 AND 的输出接进位 C。这样两个 1 相加时就会显示 10。'
    ],
    tutorial: [
      { text: '二进制里只有 0 和 1，所以 1+1 在一位里放不下了，要向高位进 1 写成 10，也就是进位 C=1、本位 S=0。', target: null, until: 'next' },
      { text: '真值表先列本位 S，再列进位 C，其中 1+1 那一行是 S=0、C=1。你看哪一列像以前认识的门？', target: 'truth', until: 'next' },
      { text: '本位 S 在 A 和 B 不一样时为 1，也就是一个 0 一个 1，这正是异或的规律。放一个异或门 XOR。', target: 'palette:XOR', until: 'placed:XOR' },
      { text: '把开关 A 连到 XOR 上圈出来的输入引脚上。', target: 'pin:X1.A', until: 'wire:IN:A.P-X1.A' },
      { text: '把开关 B 连到 XOR 的另一个输入引脚上。', target: 'pin:X1.B', until: 'wire:IN:B.P-X1.B' },
      { text: '把 XOR 的输出引脚接到灯 S 上。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:S.P' },
      { text: '进位 C 只有在 A 和 B 都是 1 时才是 1，这正是与门的规律。再放一个与门 AND。', target: 'palette:AND', until: 'placed:AND' },
      { text: '从开关 A 再拉一根导线，接到 AND 上圈出来的输入引脚上。', target: 'pin:X2.A', until: 'wire:IN:A.P-X2.A' },
      { text: '从开关 B 也照样再拉一根导线，接到 AND 的另一个输入引脚上。', target: 'pin:X2.B', until: 'wire:IN:B.P-X2.B' },
      { text: '把 AND 的输出引脚接到灯 C 上。', target: 'pin:X2.Y', until: 'wire:X2.Y-OUT:C.P' },
      { text: '最后点「运行测试」，检查一下 1+1 是不是真的等于 10。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
