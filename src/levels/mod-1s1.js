/* SPICE — mod-1s1 · 广告也得让路 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-1s1', tier: 'mod', num: 1.1, parent: 'mod-1', side: 1,
    title: '广告也得让路',
    goal: '呼吸机写「让路灯」，座椅和广告机都只读这盏灯。三本私账分开，字库可共用，且只有呼吸机能操作氧气阀。',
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
      '先找出是谁在负责写「让路灯」。再看那两个只读这盏灯的程序，它们各自用的屋号跟它有关系吗？',
      '屏幕上写着同一个门号，并不一定真的进了同一间屋子。去检查一下那扇门背后真正指向的地方。',
      '要是正常运行时一切顺利，一遇上乱写测试却出了问题，就看看哪一个本来只需要看灯的程序还能动笔修改。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
