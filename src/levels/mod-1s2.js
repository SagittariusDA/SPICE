/* SPICE — mod-1s2 · 退掉备用钥匙 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-1s2', tier: 'mod', num: 1.2, parent: 'mod-1', side: 2,
    title: '退掉备用钥匙',
    goal: '三家各读写自己的本子，只读字库。呼吸机写氧气阀和让路灯，座椅只读灯，广告两样都不碰。每扇门只给办事必需的权限。',
    mode: 'stage', stage: 'kernel',
    machine: 'pages',
    inputs: [],
    outputs: [],
    tests: [],
    strict: true,
    start: { pt: { seat: ['4w', '6r', '7r', '5w'], ad: ['1w', '3r', '7r', '5r'], vent: ['2w', '6w', '7w', '5w'] } },
    par: { size: 6, speed: 14 },
    solution: { pt: { seat: ['4w', '6r', '-', '5r'], ad: ['1w', '6r', '-', '-'], vent: ['2w', '6r', '7w', '5w'] } },
    wrong: [
      { why: '广告仍能看灯', work: { pt: { seat: ['4w', '6r', '-', '5r'], ad: ['1w', '6r', '-', '5r'], vent: ['2w', '6r', '7w', '5w'] } } },
      { why: '还留着读氧气阀的钥匙', work: { pt: { seat: ['4w', '6r', '7r', '5r'], ad: ['1w', '6r', '-', '-'], vent: ['2w', '6r', '7w', '5w'] } } }
    ],
    hints: [
      '正常使用时没出错，不能证明手里的钥匙都该留着。再按每家的差事过一遍。',
      '能看见不该看的东西也算多给。把只读和不许进分开想。',
      '屋子不够用时，先找三家看到的内容是否一模一样。若没人要改它，分开存几份有用吗？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
