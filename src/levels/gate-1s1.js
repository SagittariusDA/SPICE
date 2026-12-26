/* SPICE：静电纪元 — side level gate-1s1 (支线练习, CONTRACT §13): meet the NOT gate that gate-1 unlocks.
 * One switch, two lamps: Y follows A, Z is the opposite. The new NOT drives Z; Y needs no part at all, only a
 * second wire from switch A (the step hint 3 leaves). Story text (client, brief, fact) is in the text pack,
 * levels['gate-1s1'] (text/side-gate-a.json). Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-1s1', tier: 'gate', num: 1.1, side: 1, parent: 'gate-1',
    title: '一亮一灭',
    goal: 'Y = A，Z = 非 A：拨动开关 A，两盏灯总是一盏亮、一盏灭。',
    mode: 'gate',
    inputs: ['A'], outputs: ['Y', 'Z'],
    // NAND is the one distractor: tied as in gate-1 it also makes 非 A at the same cost and delay (★★★ too).
    palette: ['NOT', 'NAND'],
    layout: ioLayout(['A'], [300], ['Y', 'Z'], [200, 400]),
    tests: truthTable(['A'], ['Y', 'Z'], function (v) { return { Y: v.A, Z: 1 - v.A }; }),
    // par: 1 part, cost 1, delay 1. Y on two NOTs in a row also passes: cost 3, ★.
    solution: circuit([comp('X1', 'NOT', 480, 400)], ['IN:A.P-X1.A', 'X1.Y-OUT:Z.P', 'IN:A.P-OUT:Y.P']),
    wrong: [
      { why: '只接了灯 Z：灯 Y 悬空',
        circuit: circuit([comp('X1', 'NOT', 480, 400)], ['IN:A.P-X1.A', 'X1.Y-OUT:Z.P']) },
      { why: '两盏灯接反了：A=1 时亮的是 Z',
        circuit: circuit([comp('X1', 'NOT', 480, 200)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P', 'IN:A.P-OUT:Z.P']) },
      { why: '两盏灯都接在非门后面：一起亮，一起灭',
        circuit: circuit([comp('X1', 'NOT', 480, 300)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P', 'X1.Y-OUT:Z.P']) }
    ],
    unlocks: null,
    hints: [
      '非门 NOT 只有一个输入，输出总是和输入相反。这一关要求灯 Z 和 A 相反，而灯 Y 和 A 一样。',
      '灯 Z 可以交给非门：把开关 A 接到非门的输入引脚，再把非门的输出接到灯 Z 上。',
      '如果给 Y 也接上两个非门（A 经过两次取反又变回 A），虽然能过关，但只能拿一颗星。三星解法只用一个零件，灯 Y 真的需要零件吗？'
    ],
    // Guides the NOT and lamp Z only; lamp Y is left to the player (not a guided tutorial level).
    tutorial: [
      { text: '非门 NOT 只有一个输入，输出总是和输入相反。先从零件栏里放一个非门到画布上。', target: 'palette:NOT', until: 'placed:NOT' },
      { text: '把开关 A 连到非门的输入引脚上。', target: 'pin:X1.A', until: 'wire:IN:A.P-X1.A' },
      { text: '再把非门的输出接到灯 Z 上，让 Z 跟着 A 反着亮灭。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:Z.P' },
      { text: '拨几下 A 试试，灯 Z 总是和 A 相反。灯 Y 要和 A 一样，怎么接交给你。接好了就点「运行测试」。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
