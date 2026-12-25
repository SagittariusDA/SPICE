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
    goal: 'Y = 非 A。想拿三颗星：别用电阻，别漏电。',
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
      '用电阻会漏电，最多两颗星。想拿三颗星，换成一对管子：PMOS 在 G=0 时导通，负责把 Y 接到 VDD；NMOS 在 G=1 时导通，负责把 Y 接到 GND。',
      '照「N 管下拉」「P 管上拉」两关的接法各放一只：PMOS 的 S 接 VDD、D 接 Y；NMOS 的 D 接 Y、S 接 GND。两只管子的栅极 G 又该接谁？',
      'A=0 时 Y=1，A=1 时 Y=0。每一行只该有一只管子导通，都通就短路：A=0 时是哪一只？A=1 时呢？照它们的导通条件，两个栅极 G 各该接哪里？',
      'PMOS 的 S 接 VDD，NMOS 的 S 接地。两个 G 都接 A，两个 D 都接 Y。拨动 A，两只管子轮流导通。'
    ],
    tutorial: [
      { text: '电阻能用，但会漏电，最多两颗星。想拿三颗星：PMOS 负责拉高，NMOS 负责拉低。先放一只 PMOS。', target: 'palette:PMOS', until: 'placed:PMOS' },
      { text: '再放一只 NMOS。', target: 'palette:NMOS', until: 'placed:NMOS' },
      { text: '零件也能挪：按住零件本身（不是引脚）拖动，想放哪就放哪。再想想：谁接 VDD，谁接 GND，栅极接谁？', target: 'comp:M1', until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
