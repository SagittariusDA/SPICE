/* SPICE：静电纪元 — level mos-2: puzzle data (parts, layout, tests, solutions, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,
 * SPICE.LEVEL_STORY['mos-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { truthTable, pinRef, wireList, comp, circuit, ioLayout, level, not1, GATES_ALL } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mos-2', tier: 'mos', num: 2,
    title: 'N 管下拉',
    goal: 'Y = 非 A：门口有人（A=1）时灯 Y 灭，没人（A=0）时灯 Y 亮。',
    mode: 'switch', rails: true,
    inputs: ['A'], outputs: ['Y'],
    palette: ['NMOS'],
    layout: ioLayout(['A'], [300], ['Y'], [300]),
    locked: [{ id: 'R0', type: 'R', x: 720, y: 170, value: 10000, locked: true }],
    lockedWires: wireList('lw', ['VDD.P-R0.1', 'R0.2-OUT:Y.P']),
    tests: truthTable(['A'], ['Y'], not1),
    solution: circuit([comp('M1', 'NMOS', 600, 420)], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P']),
    wrong: [
      { why: '还没放 NMOS：灯一直被电阻拉成 1，有人来了也不灭', circuit: circuit([], []) },
      { why: 'D 接了 VDD 而不是 Y：A=1 时电源和地被直接接通（短路）',
        circuit: circuit([comp('M1', 'NMOS', 600, 420)], ['M1.G-IN:A.P', 'M1.D-VDD.P', 'M1.S-GND.P']) },
      { why: 'S 接了 VDD 而不是 GND：A=1 时 Y 被拽到 1，灯不灭',
        circuit: circuit([comp('M1', 'NMOS', 600, 420)], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-VDD.P']) }
    ],
    unlocks: 'PMOS',
    hints: [
      '可以把 NMOS 当成一道闸门：栅极 G=1 时，D 和 S 之间导通；G=0 时就断开。那只电阻的力量不大，只能轻轻把 Y 拉向 1。',
      '让 NMOS 守在 Y 和 GND 之间，也就是 D 接 Y、S 接 GND。只要它导通，就能抢过电阻把 Y 拽到 0。那你觉得它该在什么时候导通呢？',
      '门口有人（A=1）时灯要灭，所以 NMOS 得导通；没人（A=0）时灯要亮，它得断开。照这个条件，栅极 G 接哪个信号，两行结果才都对？',
      '放一只 NMOS，把 G 接到 A，D 接到灯 Y，S 接到地 GND。这样 A 拨到 1 时管子导通，直接把 Y 拉成 0，灯就灭了。'
    ],
    tutorial: [
      { text: '零件栏里新添了 NMOS（N 管）。点一下它，放一只到画布上。', target: 'palette:NMOS', until: 'placed:NMOS' },
      { text: 'NMOS 有三个引脚，分别是 G、D、S。栅极 G 就像开关的把手，G=1 时管子导通。先把 G 连到开关 A。', target: 'pin:M1.G', until: 'wire:M1.G-IN:A.P' },
      { text: '再把漏极 D 连到灯 Y。灯上已经接好了一只电阻，它平时一直把 Y 轻轻拉向 1。', target: 'pin:M1.D', until: 'wire:M1.D-OUT:Y.P' },
      { text: '最后把源极 S 连到地 GND。这样管子一旦导通，就能把 Y 接到地上，拽成 0。', target: 'pin:M1.S', until: 'wire:M1.S-GND.P' },
      { text: '拨一下开关 A 试试看：A=1 时管子导通，灯会被拽灭；A=0 时管子断开，电阻又会把灯拉亮。', target: 'input:A', until: 'toggled' },
      { text: '网表里多了一行 M1，后面按顺序写着 D、G、S、衬底各自连着的节点，以及晶体管型号。其中节点 0 就是地 GND。', target: 'netlist', until: 'next' },
      { text: '现在点「运行测试」，让游戏逐行检查真值表里的每种情况。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
