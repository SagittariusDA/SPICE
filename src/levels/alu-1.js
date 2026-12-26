/* SPICE：静电纪元 — level alu-1: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['alu-1']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v14-alu.md §2 (tools/design-v14/levels-v14.js). The first level of the tier is a guided
 * tutorial, like add-1: nothing is new in logic (add-3 already chained an adder), so the player meets what is
 * new (switches in banks of four, numbers in the 真值表, a table of 512 rows) on an idea they know. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, GATES_ALL, num, bitsOf } = SPICE._lv;

  const A = ['A3', 'A2', 'A1', 'A0'], B = ['B3', 'B2', 'B1', 'B0'];
  const ins = A.concat(B, ['CIN']), outs = ['COUT', 'S3', 'S2', 'S1', 'S0'];
  // four FA, the lowest bit bottom-left, each one a step up and to the right: the carry climbs X1 → X4
  const fa = [comp('X1', 'FA', 260, 470), comp('X2', 'FA', 400, 370), comp('X3', 'FA', 540, 270), comp('X4', 'FA', 680, 170)];
  // the wires of a four-bit chain: per bit A_i and B_i into X(i+1), its sumPin to the lamp S_i, its carryPin into
  // the next FA's CIN; cin: the wire into X1.CIN (or none); the last carryPin to the lamp COUT
  function chain(cin, sumPin, carryPin) {
    const w = [];
    for (let i = 0; i < 4; i++) {
      const x = 'X' + (i + 1);
      w.push('IN:A' + i + '.P-' + x + '.A', 'IN:B' + i + '.P-' + x + '.B', x + '.' + sumPin + '-OUT:S' + i + '.P');
      if (i < 3) w.push(x + '.' + carryPin + '-X' + (i + 2) + '.CIN');
    }
    if (cin) w.push(cin);
    w.push('X4.' + carryPin + '-OUT:COUT.P');
    return w;
  }
  const ok = chain('IN:CIN.P-X1.CIN', 'S', 'COUT');

  SPICE._levelDefs.push(level({
    id: 'alu-1', tier: 'alu', num: 1,
    title: '四位加法器',
    goal: '计算 A + B + CIN = S：A 和 B 都是四位数（0 到 15），结果 S 有五位，COUT 是最高位进位。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    // numbers on the board and in the 真值表 (CONTRACT §6, v1.4): S is read with COUT as its fifth bit
    groups: [{ name: 'A', bits: A }, { name: 'B', bits: B }, { name: 'S', bits: outs }],
    palette: GATES_ALL.concat(['HA', 'FA']),
    // switches in two banks at the 40-unit pitch of the chip pins, CIN apart; lamps in table order
    // nothing near the top edge: the goal chip covers the board's top rows at 1024×600 (e2e-hints-gate), and on a
    // landscape phone the fail card's buttons need the top right corner free (e2e-flow G1)
    // the lamps stand at x = 900, not 930: lamp COUT (named like the ADD4 pin it becomes) reached the board's right
    // edge at 930, and the S bracket had to break around it
    layout: ioLayout(ins, [100, 140, 180, 220, 300, 340, 380, 420, 500], outs, [150, 215, 290, 380, 470], 900),
    tests: truthTable(ins, outs, function (v) { return bitsOf(outs, num(v, A) + num(v, B) + v.CIN); }),
    // 512 rows: the table shows these 16 (A, B, CIN: carries that ripple all the way, none at all, 15 + 15 + 1)
    showRows: [[0, 0, 0], [1, 1, 0], [2, 3, 0], [5, 3, 0], [7, 1, 0], [9, 6, 0], [8, 8, 0], [15, 1, 0],
      [0, 0, 1], [6, 6, 1], [4, 11, 1], [10, 5, 1], [12, 4, 0], [15, 0, 1], [13, 2, 1], [15, 15, 1]]
      .map(function (r) { return (r[0] * 16 + r[1]) * 2 + r[2]; }),
    solution: circuit(fa, ok),
    wrong: [
      { why: '最低位用了 HA：CIN 没算进去',
        circuit: circuit([comp('X1', 'HA', 260, 470)].concat(fa.slice(1)),
          chain(null, 'S', 'COUT').map(function (s) { return s === 'X1.COUT-X2.CIN' ? 'X1.C-X2.CIN' : s; })) },
      { why: '进位没有往上传：每一位各加各的',
        circuit: circuit(fa, ok.filter(function (s) { return !/-X[234]\.CIN$/.test(s); })) },
      { why: 'S 和 COUT 接反了：本位当进位传了上去',
        circuit: circuit(fa, chain('IN:CIN.P-X1.CIN', 'COUT', 'S')) },
      { why: '最高位的 S3 和 COUT 两盏灯接反了',
        circuit: circuit(fa, ok.map(function (s) { return s === 'X4.S-OUT:S3.P' ? 'X4.S-OUT:COUT.P' : s === 'X4.COUT-OUT:COUT.P' ? 'X4.COUT-OUT:S3.P' : s; })) }
    ],
    unlocks: 'ADD4',
    hints: [
      '像平时列竖式一样，从最低位开始算起：每一位把 A、B 和低一位送来的进位相加，写下本位，再把新的进位交给高一位。',
      '每一位都要加三个数，所以用 FA。最低位的 FA 接 A0、B0 和开关 CIN，本位 S 接灯 S0；后面三位照样各放一个 FA。',
      '四个 FA 就能拿三颗星，不过接完之后它们还在各算各的。把开关拨成 7 + 1 试试：最低位产生的那个进位 1，应该一路送到哪里去？',
      '从第 0 位到第 3 位放四块 FA，各接同一位的 A、B，S 接对应的灯。第 0 块的 CIN 接开关 CIN，其余各接前一块的 COUT，最高位的 COUT 接到 COUT 灯。'
    ],
    // guided (CONTRACT §6, like add-1): the bubbles place every FA and ask for every wire of the reference
    tutorial: [
      { text: '这一关的开关四个分成一组，A3A2A1A0 合起来是一个四位数 A，B 也一样；CIN 是从更低位送来的进位。', target: null, until: 'next' },
      { text: '真值表把每组开关读成一个数。完整真值表有 512 行，这里列出 16 行；点「运行测试」会把 512 行全部检查一遍，点一行就能拨成那一行。', target: 'truth', until: 'next' },
      { text: '先在最低位放一个全加器 FA。', target: 'palette:FA', until: 'placed:FA' },
      { text: '把开关 A0 连到这个 FA 上圈出来的引脚 A。', target: 'pin:X1.A', until: 'wire:IN:A0.P-X1.A' },
      { text: '再把开关 B0 连到它的引脚 B 上。', target: 'pin:X1.B', until: 'wire:IN:B0.P-X1.B' },
      { text: '把开关 CIN 连到它的引脚 CIN 上。', target: 'pin:X1.CIN', until: 'wire:IN:CIN.P-X1.CIN' },
      { text: '把 FA 的本位输出 S 接到灯 S0 上。', target: 'pin:X1.S', until: 'wire:X1.S-OUT:S0.P' },
      { text: '再放第二个 FA，用来处理第二位 A1 和 B1。', target: 'palette:FA', until: 'placed:FA' },
      { text: '把开关 A1 连到这个新 FA 的引脚 A 上。', target: 'pin:X2.A', until: 'wire:IN:A1.P-X2.A' },
      { text: '把开关 B1 连到它的引脚 B 上。', target: 'pin:X2.B', until: 'wire:IN:B1.P-X2.B' },
      { text: '把低位那个 FA 的 COUT 接到这个 FA 的 CIN 上，让进位往高位传递。', target: 'pin:X1.COUT', until: 'wire:X1.COUT-X2.CIN' },
      { text: '把这个 FA 的输出 S 接到灯 S1 上。', target: 'pin:X2.S', until: 'wire:X2.S-OUT:S1.P' },
      { text: '第三位照着同样的方法来做，再放第三个 FA。', target: 'palette:FA', until: 'placed:FA' },
      { text: '把开关 A2 连到第三个 FA 的引脚 A 上。', target: 'pin:X3.A', until: 'wire:IN:A2.P-X3.A' },
      { text: '把开关 B2 连到它的引脚 B 上。', target: 'pin:X3.B', until: 'wire:IN:B2.P-X3.B' },
      { text: '把第二个 FA 的 COUT 接到第三个 FA 的 CIN 上。', target: 'pin:X2.COUT', until: 'wire:X2.COUT-X3.CIN' },
      { text: '把第三个 FA 的输出 S 接到灯 S2 上。', target: 'pin:X3.S', until: 'wire:X3.S-OUT:S2.P' },
      { text: '最后是最高位，再放第四个 FA。', target: 'palette:FA', until: 'placed:FA' },
      { text: '把开关 A3 连到第四个 FA 的引脚 A 上。', target: 'pin:X4.A', until: 'wire:IN:A3.P-X4.A' },
      { text: '把开关 B3 连到它的引脚 B 上。', target: 'pin:X4.B', until: 'wire:IN:B3.P-X4.B' },
      { text: '把第三个 FA 的 COUT 接到第四个 FA 的 CIN 上。', target: 'pin:X3.COUT', until: 'wire:X3.COUT-X4.CIN' },
      { text: '把第四个 FA 的输出 S 接到灯 S3 上。', target: 'pin:X4.S', until: 'wire:X4.S-OUT:S3.P' },
      { text: '把最高位 FA 的 COUT 接到灯 COUT 上，这就是五位和的最高位。', target: 'pin:X4.COUT', until: 'wire:X4.COUT-OUT:COUT.P' },
      { text: '现在点「运行测试」，系统会把 512 行全部核对一遍，一行也不会漏。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
