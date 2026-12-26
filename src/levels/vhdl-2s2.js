/* SPICE — vhdl-2s2 · 第四下再亮 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-2s2', tier: 'vhdl', num: 2.2, parent: 'vhdl-2', side: 2,
    title: '第四下再亮',
    goal: '底数从 2 起。巡逻机在，下一拍底数直接归零。否则每逢航标闪亮，下一拍加 1，最多到 2。航标按 0、0、0、1 循环，耗电为二者之和。',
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
      '先做不受巡逻机影响的那台。亮一下之前，要完整走过几拍暗的？',
      '记底数的机器可以看另一台当前停在哪个状态，不用自己再数一遍。',
      '航标闪的同时巡逻机来了，哪条条件应该先问？试试第三条记录。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
