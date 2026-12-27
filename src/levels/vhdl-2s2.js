/* SPICE — vhdl-2s2 · 第四下再亮 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-2s2', tier: 'vhdl', num: 2.2, parent: 'vhdl-2', side: 2,
    title: '第四下再亮',
    goal: '底数从 2 起。巡逻机在则下一拍归零，否则航标闪亮时加 1（最多 2）。航标按 0、0、0、1 循环，耗电为二者之和。',
    mode: 'stage', stage: 'vhdl',
    task: 'states',
    patrol: { base: 2, period: 4, immediate: false },
    tests: [
      { name: '一班空岗', near: '0000000000000000' },
      { name: '看一眼就走', near: '0100000000000000' },
      { name: '偏在闪光时来', near: '0001000000010000' },
      { name: '两次折返', near: '1110110001010000' }
    ],
    start: {
      A: [
        { f: 'state', v: 2, c1: null, t1: null, c2: null, t2: null },
        { f: 'state', v: 1, c1: null, t1: null, c2: null, t2: null },
        { f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null }
      ],
      B: [
        { f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null },
        { f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null },
        { f: 'state', v: 1, c1: null, t1: null, c2: null, t2: null }
      ]
    },
    par: { size: 7, speed: 9 },
    solution: {
      A: [
        { f: 'state', v: 2, c1: 'near', t1: 2, c2: null, t2: null },
        { f: 'state', v: 1, c1: 'near', t1: 2, c2: 'B3', t2: 0 },
        { f: 'state', v: 0, c1: 'near', t1: 2, c2: 'B3', t2: 1 }
      ],
      B: [
        { f: 'state', v: 0, c1: 'always', t1: 1, c2: null, t2: null },
        { f: 'state', v: 0, c1: 'always', t1: 2, c2: null, t2: null },
        { f: 'state', v: 0, c1: 'always', t1: 3, c2: null, t2: null },
        { f: 'state', v: 1, c1: 'always', t1: 0, c2: null, t2: null }
      ]
    },
    wrong: [
      {
        why: '巡逻机在的时候也偷偷复亮',
        work: {
          A: [
            { f: 'state', v: 2, c1: 'near', t1: 2, c2: null, t2: null },
            { f: 'state', v: 1, c1: 'near', t1: 2, c2: 'B3', t2: 0 },
            { f: 'state', v: 0, c1: 'B3', t1: 1, c2: 'near', t2: 2 }
          ],
          B: [
            { f: 'state', v: 0, c1: 'always', t1: 1, c2: null, t2: null },
            { f: 'state', v: 0, c1: 'always', t1: 2, c2: null, t2: null },
            { f: 'state', v: 0, c1: 'always', t1: 3, c2: null, t2: null },
            { f: 'state', v: 1, c1: 'always', t1: 0, c2: null, t2: null }
          ]
        }
      },
      {
        why: '时钟快了一拍',
        work: {
          A: [
            { f: 'state', v: 2, c1: 'near', t1: 2, c2: null, t2: null },
            { f: 'state', v: 1, c1: 'near', t1: 2, c2: 'B3', t2: 0 },
            { f: 'state', v: 0, c1: 'near', t1: 2, c2: 'B3', t2: 1 }
          ],
          B: [
            { f: 'state', v: 0, c1: 'always', t1: 1, c2: null, t2: null },
            { f: 'state', v: 0, c1: 'always', t1: 2, c2: null, t2: null },
            { f: 'state', v: 1, c1: 'always', t1: 0, c2: null, t2: null },
            { f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null }
          ]
        }
      }
    ],
    hints: [
      '先做不受巡逻机影响的那一台航标机器。想一想，在它亮一下之前，要完整走过几拍暗着的？',
      '负责记底数的机器，可以直接去看另一台当前停在哪个状态，不用自己再另外数一遍拍子。',
      '如果航标刚好在闪，同时巡逻机也来了，哪一条条件应该先问？可以拿第三条记录来试一试。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
