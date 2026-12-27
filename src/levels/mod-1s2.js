/* SPICE — mod-1s2 · 退掉备用钥匙 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-1s2', tier: 'mod', num: 1.2, parent: 'mod-1', side: 2,
    title: '退掉备用钥匙',
    goal: '三家各读写私账、只读字库。呼吸机写氧气阀和「让路灯」，座椅只读灯，广告两样都不碰。每扇门只留必需权限。',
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
      '正常运行的时候没有出错，并不能证明手里那些钥匙都该留着。照着每一家现在的差事，逐个再检查一遍。',
      '能看见不该看的东西，其实也算是权限给多了。要把「只读」和「不许进」这两种情况分开来想。',
      '要是觉得屋子不够用了，先比一比三家看到的内容是不是一模一样。既然没人需要改它，分开存好几份还有用吗？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
