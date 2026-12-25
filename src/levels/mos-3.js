/* SPICE：静电纪元 — level mos-3: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['mos-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-3', tier: 'mos', num: 3,
    title: 'P 管上拉',
    goal: 'Y = 非 A：电量不足（A=0）灯亮，电量正常（A=1）灯灭。',
    mode: 'switch', rails: true,
    inputs: ['A'], outputs: ['Y'],
    palette: ['PMOS'],
    layout: ioLayout(['A'], [300], ['Y'], [300]),
    locked: [{ id: 'R0', type: 'R', x: 720, y: 430, value: 10000, locked: true }],
    lockedWires: wireList('lw', ['OUT:Y.P-R0.1', 'R0.2-GND.P']),
    tests: truthTable(['A'], ['Y'], not1),
    solution: circuit([comp('M1', 'PMOS', 600, 180)], ['M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P']),
    wrong: [
      { why: '还没放 PMOS：灯一直被电阻拉成 0，电量不足也不亮', circuit: circuit([], []) },
      { why: 'D 接了 GND 而不是 Y：A=0 时电源和地被直接接通（短路）',
        circuit: circuit([comp('M1', 'PMOS', 600, 180)], ['M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-GND.P']) },
      { why: 'G 接了 VDD 而不是 A：PMOS 一直断开，灯永远不亮',
        circuit: circuit([comp('M1', 'PMOS', 600, 180)], ['M1.S-VDD.P', 'M1.G-VDD.P', 'M1.D-OUT:Y.P']) }
    ],
    unlocks: 'R',
    hints: [
      'PMOS 和 NMOS 正好相反：栅极 G=0 时导通，G=1 时断开。符号上栅极前的小圆圈，意思就是反过来。',
      '这回电阻把 Y 往 0 拉，要让 PMOS 守在 VDD 和 Y 之间：S 接 VDD，D 接 Y。它一导通，Y 就接上 VDD，灯亮。那它该在什么时候导通？',
      '电量不足（A=0）时灯要亮，PMOS 得导通；电量正常（A=1）时灯要灭，它得断开。照 PMOS 的导通条件，栅极 G 接哪个信号，两行才都对？',
      'PMOS 的 S 接 VDD，G 接 A，D 接灯 Y。把 A 拨到 0 试试，电源到灯的路就通了。'
    ],
    tutorial: [
      { text: '零件栏里换成了 PMOS（P 管）。它的栅极前多了个小圆圈：G=0 时导通，和 NMOS 正好相反。放一只。', target: 'palette:PMOS', until: 'placed:PMOS' },
      { text: '找到 PMOS 上标着 S 的引脚，这是源极。把它连到电源 VDD。', target: 'pin:M1.S', until: 'wire:M1.S-VDD.P' },
      { text: '剩下两根导线交给你：要让 A=0 时 PMOS 导通，把 Y 接上 VDD。接好了，点「运行测试」试试。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
