/* SPICE — mc-3s1 · 价签换了 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-3s1', tier: 'mc', num: 3.1, parent: 'mc-3', side: 1,
    title: '价签换了',
    goal: '补好规矩表，保证六处的旧抄本都不会再被读出来。今天的两轮改价和询价必须在 82 拍以内办完。',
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
      '先让两处据点都抄到同一个价格。第一处改完总账以后，第二处手里的那张纸会自动跟着变吗？',
      '有人改价格的时候，得通知别处知道旧抄本已经不能再用了。而听见消息的那几家，也必须改掉自己手里的状态。',
      '检查一下没抄过价的那一家直接改价的情况。它自己手里虽然没有旧抄本，可别家手里也都没有吗？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
