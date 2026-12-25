/* SPICE：静电纪元 — side level gate-2s2 (支线练习, CONTRACT §13): four keys, three ANDs, and the first look at
 * delay. A chain of three ANDs passes with cost 6 but delay 6 (★★); the same three ANDs as a tree (two pairs, then
 * one more) have delay 4 (★★★): the step hint 3 leaves. This is the star rule gate-6 then leans on.
 * Story text is in the text pack, levels['gate-2s2']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-2s2', tier: 'gate', num: 2.2, side: 2, parent: 'gate-2',
    title: '四把钥匙',
    goal: 'Y = A 且 B 且 C 且 D：四把钥匙都插上（都为 1）时 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B', 'C', 'D'], outputs: ['Y'],
    palette: ['AND', 'NOT'],
    layout: ioLayout(['A', 'B', 'C', 'D'], [120, 240, 360, 480], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'C', 'D'], ['Y'], function (v) { return { Y: v.A & v.B & v.C & v.D }; }),
    // par: 3 parts, cost 6, delay 4 (a tree). The chain: cost 6, delay 6, ★★.
    solution: circuit([comp('X1', 'AND', 400, 180), comp('X2', 'AND', 400, 420), comp('X3', 'AND', 680, 300)],
      ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']),
    wrong: [
      { why: '只管了三把钥匙：D 没插，门也开了',
        circuit: circuit([comp('X1', 'AND', 400, 180), comp('X3', 'AND', 680, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X3.A', 'IN:C.P-X3.B', 'X3.Y-OUT:Y.P']) },
      { why: '两个与门的输出直接接到 Y：两路信号打架',
        circuit: circuit([comp('X1', 'AND', 400, 180), comp('X2', 'AND', 400, 420)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-OUT:Y.P', 'X2.Y-OUT:Y.P']) },
      { why: '最后一个与门少接了一路：空着的引脚按 0 算，门永远不开',
        circuit: circuit([comp('X1', 'AND', 400, 180), comp('X2', 'AND', 400, 420), comp('X3', 'AND', 680, 300)],
          ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-X3.A', 'X3.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '与门只有两个输入，四把钥匙却要合成一路。每块与门把两路合成一路：一共要几块？',
      '三块与门排成一串：A 且 B，再且 C，再且 D，就能过关。可钥匙 A 的信号要穿过三块与门，延迟 6，只有两颗星。',
      '三星要求延迟 4：每把钥匙最多穿过两块与门。块数不变，只换排法：别让四把钥匙全排成一长串。',
      '用两个 AND 分别检查 A、B 和 C、D。把它们的输出接到第三个 AND，输出接 Y。四把钥匙只要查两轮。'
    ],
    tutorial: [
      { text: '四个开关，真值表有 16 行。点表里任意一行，四个开关就会拨成那一行。', target: 'truth', until: 'next' },
      { text: '这一关还要比速度。延迟 = 信号从开关走到灯，最多要穿过几级门：与门算 2 级。', target: null, until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
