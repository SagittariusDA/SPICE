/* SPICE — mod-1s1 · 广告也得让路 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-1s1', tier: 'mod', num: 1.1, parent: 'mod-1', side: 1,
    title: '广告也得让路',
    goal: '呼吸机写让路灯，座椅和广告机都读这盏灯。三本私账分开，字库可以共用。只有呼吸机能操作氧气阀。',
    mode: 'stage', stage: 'kernel',
    machine: 'pages',
    inputs: [],
    outputs: [],
    tests: [],
    sign: true,
    start: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2w', '-', '6w'], vent: ['5w', '2r', '7w', '3w'] } },
    par: { size: 6, speed: 15 },
    solution: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '3r'], vent: ['5w', '2r', '7w', '3w'] } },
    wrong: [
      { why: '广告看的是空屋', work: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '6r'], vent: ['5w', '2r', '7w', '3w'] } } },
      { why: '连灯也能自己改', work: { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '3w'], vent: ['5w', '2r', '7w', '3w'] } } }
    ],
    hints: [
      '先找出是谁在写让路灯。读这盏灯的两个程序，屋号跟它有关系吗？',
      '屏幕上用同一个门号，不一定进了同一间屋。检查门后真正指向的地方。',
      '要是正常运行能过，乱写时却受影响，看看哪一个只需看的程序还能动笔。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
