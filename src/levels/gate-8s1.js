/* SPICE：静电纪元 — side level gate-8s1 (支线练习, CONTRACT §13): puzzle data only.
 * Its text (client, brief, fact) is in text/side-gate-b.json. Helpers come from src/levels/_lib.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, comp, circuit, ioLayout, level } = SPICE._lv;

  // Meet MAJ (unlocked by gate-8) from a new side: with A and B on two inputs, the third input sets the
  // mode. S=0 makes it “both” (an AND), S=1 makes it “either” (an OR). One MAJ (cost 6, delay 4). The OR
  // is the distractor. Nothing here adds bits: no XOR, no carry, so add-2's full adder stays the
  // player's (see docs/NOTES-v12-side-gate-b.md).
  SPICE._levelDefs.push(level({
    id: 'gate-8s1', tier: 'gate', num: 8.1, side: 1, parent: 'gate-8',
    title: '宽严开关',
    goal: 'S=0 时，A、B 都是 1 才 Y=1；S=1 时，A、B 有一个是 1 就 Y=1。',
    mode: 'gate',
    inputs: ['A', 'B', 'S'], outputs: ['Y'],
    palette: ['MAJ', 'OR'],
    layout: ioLayout(['A', 'B', 'S'], [150, 300, 450], ['Y'], [300]),
    tests: truthTable(['A', 'B', 'S'], ['Y'], function (v) { return { Y: v.S ? (v.A | v.B) : (v.A & v.B) }; }),
    solution: circuit([comp('X1', 'MAJ', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.C', 'X1.Y-OUT:Y.P']),
    wrong: [
      { why: '只用了或门：夜里一个人按也开了门',
        circuit: circuit([comp('X1', 'OR', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '表决器的第三个输入空着：白天也要两个人都按',
        circuit: circuit([comp('X1', 'MAJ', 480, 300)], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']) },
      { why: '表决器的三个输入接了 A、S、S：只听 S 的',
        circuit: circuit([comp('X1', 'MAJ', 480, 300)], ['IN:A.P-X1.A', 'IN:S.P-X1.B', 'IN:S.P-X1.C', 'X1.Y-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '“都是 1 才行”是“且”，“有一个就行”是“或”。这一关要让同一个零件两样都会，S 说用哪样，它就用哪样。',
      'MAJ 要三个输入里至少两个是 1。A、B 先接上它的两个输入：A、B 都是 1 时它一定输出 1，都是 0 时一定输出 0。',
      'A、B 一个 1、一个 0 时，表决打成平手，由第三个输入说了算。1 个零件就能拿三颗星：这个输入该接谁？',
      '把 A、B、S 分别接到 MAJ 的 A、B、C，输出接 Y。S 为 1，等于先投了一票赞成。'
    ],
    tutorial: [
      { text: '新零件三人表决器 MAJ：三个输入里至少两个是 1，输出就是 1。', target: 'palette:MAJ', until: 'placed:MAJ' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
