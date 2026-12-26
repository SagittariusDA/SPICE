/* SPICE：静电纪元 — level mos-4: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['mos-4']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-4', tier: 'mos', num: 4,
    title: 'CMOS 反相器',
    goal: 'Y = 非 A。如果想拿到三颗星，就不要使用电阻，也不要出现漏电。',
    mode: 'switch', rails: true,
    inputs: ['A'], outputs: ['Y'],
    palette: ['NMOS', 'PMOS', 'R'],
    layout: ioLayout(['A'], [300], ['Y'], [300]),
    tests: truthTable(['A'], ['Y'], not1),
    solution: circuit([comp('M1', 'PMOS', 520, 190), comp('M2', 'NMOS', 520, 410)],
      ['M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-GND.P']),
    wrong: [
      { why: '用了两只 NMOS：A=0 时两只都断开，Y 悬空；A=1 时两只都导通，短路',
        circuit: circuit([comp('M1', 'NMOS', 520, 190), comp('M2', 'NMOS', 520, 410)],
          ['M1.D-VDD.P', 'M1.G-IN:A.P', 'M1.S-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-GND.P']) },
      { why: 'PMOS 和 NMOS 放反了：A=0 时 Y 被接到 GND，Y 跟着 A 走，没有取反',
        circuit: circuit([comp('M1', 'PMOS', 520, 410), comp('M2', 'NMOS', 520, 190)],
          ['M1.S-GND.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M2.D-VDD.P', 'M2.G-IN:A.P', 'M2.S-OUT:Y.P']) },
      { why: '电阻和 PMOS 都在往上拉，没有谁往下拉：A=1 时 Y 还是 1',
        circuit: circuit([comp('R1', 'R', 720, 170), comp('M1', 'PMOS', 520, 190)],
          ['R1.1-VDD.P', 'R1.2-OUT:Y.P', 'M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P']) }
    ],
    unlocks: null,
    hints: [
      '用电阻会一直漏电，最多只能拿两颗星。想拿三颗星就要换成一对管子：PMOS 在 G=0 时导通，负责把 Y 接到 VDD；NMOS 在 G=1 时导通，负责把 Y 接到 GND。',
      '照「N 管下拉」和「P 管上拉」两关的接法各放一只：PMOS 的 S 接 VDD、D 接 Y；NMOS 的 D 接 Y、S 接 GND。那两只管子的栅极 G 又该接谁呢？',
      'A=0 时 Y=1，A=1 时 Y=0。每种情况下只能有一只管子导通，两只都通就会短路。那么 A=0 时该哪只导通，A=1 时又是哪只？照它们的导通条件，两个栅极 G 各该接哪里？',
      '把 PMOS 的 S 接到 VDD，NMOS 的 S 接到地 GND，两个 G 都接到 A，两个 D 都接到 Y。这样拨动 A 时，两只管子会轮流导通，不会同时通电，所以不会漏电。'
    ],
    tutorial: [
      { text: '电阻也能用，但会漏电，最多拿两颗星。想拿三颗星，就让 PMOS 拉高、NMOS 拉低。先放一只 PMOS。', target: 'palette:PMOS', until: 'placed:PMOS' },
      { text: '再放一只 NMOS 到画布上，和刚才那只 PMOS 搭配起来用。', target: 'palette:NMOS', until: 'placed:NMOS' },
      { text: '零件的位置也能调整，按住零件本体（不要按引脚）就能拖动。接着再想想，哪只接 VDD，哪只接 GND，两只的栅极各该接谁？', target: 'comp:M1', until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
