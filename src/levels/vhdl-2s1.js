/* SPICE — vhdl-2s1 · 一明一暗 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-2s1', tier: 'vhdl', num: 2.1, parent: 'vhdl-2', side: 1,
    title: '一明一暗',
    goal: '两盏灯的耗电相加。屋里初始为 1，本拍巡逻机在则下一拍为 0，否则为 1。檐灯从 0 开始，每拍在 0 和 1 之间翻转。',
    mode: 'stage', stage: 'vhdl',
    task: 'states',
    patrol: { base: 1, period: 2, immediate: true },
    tests: [
      { name: '安静一整夜', near: '000000000000' },
      { name: '长时间停留', near: '011111110000' },
      { name: '匆匆经过', near: '001000010000' },
      { name: '反复折返', near: '110001100110' }
    ],
    start: {
      A: [{ f: 'state', v: 1, c1: null, t1: null, c2: null, t2: null }, { f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null }],
      B: [{ f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null }, { f: 'state', v: 1, c1: null, t1: null, c2: null, t2: null }]
    },
    par: { size: 4, speed: 4 },
    solution: {
      A: [{ f: 'state', v: 1, c1: 'near', t1: 1, c2: null, t2: null }, { f: 'state', v: 0, c1: 'away', t1: 0, c2: null, t2: null }],
      B: [{ f: 'state', v: 0, c1: 'always', t1: 1, c2: null, t2: null }, { f: 'state', v: 1, c1: 'always', t1: 0, c2: null, t2: null }]
    },
    wrong: [
      {
        why: '两盏灯都跟着巡逻机',
        work: {
          A: [{ f: 'state', v: 1, c1: 'near', t1: 1, c2: null, t2: null }, { f: 'state', v: 0, c1: 'away', t1: 0, c2: null, t2: null }],
          B: [{ f: 'state', v: 0, c1: 'near', t1: 1, c2: null, t2: null }, { f: 'state', v: 1, c1: 'away', t1: 0, c2: null, t2: null }]
        }
      },
      {
        why: '巡逻机走后没有复亮',
        work: {
          A: [{ f: 'state', v: 1, c1: 'near', t1: 1, c2: null, t2: null }, { f: 'state', v: 0, c1: null, t1: null, c2: null, t2: null }],
          B: [{ f: 'state', v: 0, c1: 'always', t1: 1, c2: null, t2: null }, { f: 'state', v: 1, c1: 'always', t1: 0, c2: null, t2: null }]
        }
      }
    ],
    hints: [
      '先看一直没来的那段。少掉屋里那一份，就能读出檐灯自己的节拍。',
      '一盏灯只看巡逻机，另一盏只看自己上一拍是什么样。',
      '巡逻机刚出现的那拍，屋里的读数还没有变。要走到哪一拍才该把这份电减掉？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
