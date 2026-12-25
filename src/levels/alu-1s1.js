/* SPICE：静电纪元 — side level alu-1s1 (支线练习, CONTRACT §13): meet the ADD4 unlocked by alu-1.
 * Two-bit numbers through the four-bit chip: the inputs left open read 0, and the third bit of the sum comes out of
 * S2 (COUT stays 0). Its text (client, brief, fact) is in text/side-alu.json. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level, num, bitsOf } = SPICE._lv;

  const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['S2', 'S1', 'S0'];
  const chip = [comp('X1', 'ADD4', 500, 300)];
  const io = function (a1, a0, b1, b0, s2) {
    return ['IN:A1.P-X1.' + a1, 'IN:A0.P-X1.' + a0, 'IN:B1.P-X1.' + b1, 'IN:B0.P-X1.' + b0, 'X1.' + s2 + '-OUT:S2.P', 'X1.S1-OUT:S1.P', 'X1.S0-OUT:S0.P'];
  };

  SPICE._levelDefs.push(level({
    id: 'alu-1s1', tier: 'alu', num: 1.1, side: 1, parent: 'alu-1',
    title: '大材小用',
    goal: '用 ADD4 算两位数相加：A1A0 + B1B0 = S2S1S0。没接线的输入都按 0 算。',
    mode: 'gate',
    inputs: ins, outputs: outs,
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'S', bits: outs }],
    // ADD4 is the part to meet; NOT is the one distractor
    palette: ['ADD4', 'NOT'],
    layout: ioLayout(ins, [180, 220, 340, 380], outs, [260, 340, 420]),
    tests: truthTable(ins, outs, function (v) { return bitsOf(outs, num(v, ['A1', 'A0']) + num(v, ['B1', 'B0'])); }),
    solution: circuit(chip, io('A1', 'A0', 'B1', 'B0', 'S2')),
    wrong: [
      { why: 'S2 接了 COUT：两位数相加，进位出在 S2，COUT 一直是 0', circuit: circuit(chip, io('A1', 'A0', 'B1', 'B0', 'COUT')) },
      { why: '开关接到了高位引脚 A3A2：和变成了 4 倍', circuit: circuit(chip, io('A3', 'A2', 'B3', 'B2', 'S2')) }
    ],
    unlocks: null,
    hints: [
      'ADD4 一口气能加两个四位数。两位数也能交给它：只用它的低两位，高位空着就当 0。',
      'A1、A0 接 ADD4 的 A1、A0，B1、B0 接 B1、B0。S1、S0 直接接同名的灯。',
      '两位数相加，最大是 3 + 3 = 6，写成 110：第三位从 ADD4 的哪个引脚出来？1 个零件就能拿三颗星。',
      'A、B 的低两位接到 ADD4 的同名脚，其他输入留空。把 S0、S1、S2 都接出来。两位数相加的进位在 S2 上。'
    ],
    tutorial: [
      { text: '零件栏里多了一块 ADD4：「四位加法器」那一关的电路，装进了一块芯片。放一个 ADD4。', target: 'palette:ADD4', until: 'placed:ADD4' },
      { text: '用不上的引脚空着就行，按 0 算。接好后点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
