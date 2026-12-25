/* SPICE：静电纪元 — side level gate-1s2 (支线练习, CONTRACT §13): two NOTs in a row, and one output feeding two
 * places. Lamp Y hangs on a locked NOT (X0, 关卡自带), so Y = A needs 非A at X0's input: the player's NOT makes it.
 * Lamp Z wants the same 非A: the three-star circuit takes it from that NOT's output (the step hint 3 leaves) instead
 * of a second NOT. Story text is in the text pack, levels['gate-1s2']. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, wireList, comp, circuit, ioLayout, level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'gate-1s2', tier: 'gate', num: 1.2, side: 2, parent: 'gate-1',
    title: '焊死的非门',
    goal: 'Y = A，Z = 非 A。灯 Y 焊死在一个非门的输出上，拆不掉。',
    mode: 'gate',
    inputs: ['A'], outputs: ['Y', 'Z'],
    palette: ['NOT', 'NAND'],
    layout: ioLayout(['A'], [300], ['Y', 'Z'], [200, 420]),
    locked: [{ id: 'X0', type: 'NOT', x: 720, y: 200, locked: true }],
    lockedWires: wireList('lw', ['X0.Y-OUT:Y.P']),
    nodes: { 'X0.A': 'X0_A' }, // editable connection to the fixed inverter, even on an empty board
    tests: truthTable(['A'], ['Y', 'Z'], function (v) { return { Y: v.A, Z: 1 - v.A }; }),
    // par: 1 part, cost 1, delay 2 (A → X1 → X0 → Y). A second NOT for Z: cost 2, ★.
    solution: circuit([comp('X1', 'NOT', 420, 300)], ['IN:A.P-X1.A', 'X1.Y-X0.A', 'X1.Y-OUT:Z.P']),
    wrong: [
      { why: 'A 直接接焊死的非门：灯 Y 和 A 正好相反',
        circuit: circuit([comp('X1', 'NOT', 420, 420)], ['IN:A.P-X0.A', 'IN:A.P-X1.A', 'X1.Y-OUT:Z.P']) },
      { why: 'A 直接接灯 Y：焊死的非门也接在 Y 上，两路信号打架',
        circuit: circuit([comp('X1', 'NOT', 420, 420)], ['IN:A.P-OUT:Y.P', 'IN:A.P-X1.A', 'X1.Y-OUT:Z.P']) },
      { why: '只接了灯 Z：焊死的非门输入空着，按 0 算，灯 Y 一直亮',
        circuit: circuit([comp('X1', 'NOT', 420, 420)], ['IN:A.P-X1.A', 'X1.Y-OUT:Z.P']) }
    ],
    unlocks: null,
    hints: [
      '灯 Y 焊死在一个非门的输出上：Y 总是和这个非门的输入相反。',
      '要 Y = A，焊死的非门的输入就得是 非 A。再放一个非门，把 A 变成 非 A，送进焊死的那个非门。',
      '给灯 Z 再放一个非门也能过关，延迟达标，能拿两颗星；三星只用一个零件。Z 要的 非 A，电路里是不是已经有了？',
      '放一个 NOT，把 A 接进去。它的输出分两路，一路接 Z，一路接焊好的 X0 的输入。到灯 Y 时，信号刚好翻了两次。'
    ],
    tutorial: [
      { text: '带小锁的 X0 是关卡自带的非门：能拖动，不能删除，它连到灯 Y 的导线也拆不掉。', target: 'comp:X0', until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
