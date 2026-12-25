/* SPICE — mc-3s1 · 价签换了 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-3s1', tier: 'mc', num: 3.1, parent: 'mc-3', side: 1,
    title: '价签换了',
    goal: '补好规矩表。六处的旧抄本都不能再读出来，今天的两轮改价和询价在 82 拍内办完。',
    mode: 'stage', stage: 'lanes',
    machine: 'share',
    share: { nodes: 6, first: 5, sizes: [2, 3, 6], numbers: [2, 8, 4, 9, 1, 7, 6, 0], cost: { own: 1, get: 4, wb: 4, inv: 1 }, limit: 82 },
    tests: [
      { node: 0 },
      { node: 1 },
      { node: 2 },
      { node: 0 },
      { node: 1 },
      { node: 0, write: 7 },
      { node: 1 },
      { node: 2 },
      { node: 3 },
      { node: 1 },
      { node: 3 },
      { node: 4, write: 3 },
      { node: 2 },
      { node: 3 },
      { node: 0 },
      { node: 5 },
      { node: 5 },
      { node: 3 }
    ],
    start: {
      I: { read: { say: 'get', to: 'S' }, write: { say: 'wb', to: 'S' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
      S: { read: { say: '', to: 'S' }, write: { say: 'wb', to: 'S' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
      M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'M' }, inv: { say: '', to: 'M' } }
    },
    par: { size: 4, speed: 68 },
    solution: {
      I: { read: { say: 'get', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
      S: { read: { say: '', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
      M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'M' }, inv: { say: '', to: 'M' } }
    },
    wrong: [
      {
        why: '只更新总账',
        work: {
          I: { read: { say: 'get', to: 'S' }, write: { say: 'wb', to: 'S' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
          S: { read: { say: '', to: 'S' }, write: { say: 'wb', to: 'S' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
          M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'M' }, inv: { say: '', to: 'M' } }
        }
      },
      {
        why: '别人喊过了还照旧读',
        work: {
          I: { read: { say: 'get', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
          S: { read: { say: '', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'S' } },
          M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'M' }, inv: { say: '', to: 'M' } }
        }
      }
    ],
    hints: [
      '先让两处都抄到一个价。第一处改完总账，第二处手里的纸自动变了吗？',
      '有人改价时，要让别处知道旧纸已经不能用了。听见消息的人也要改掉自己的状态。',
      '检查没抄过价的那家直接改价的情况。它手里没旧纸，别家也都没有吗？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
