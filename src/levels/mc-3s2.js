/* SPICE — mc-3s2 · 同一支铅笔 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-3s2', tier: 'mc', num: 3.2, parent: 'mc-3', side: 2,
    title: '同一支铅笔',
    goal: '每次读取都必须拿到最新数，连续写入要省时间，今天流水不超过 65 拍。任意两、三、六处读写都不能出错。',
    mode: 'stage', stage: 'lanes',
    machine: 'share',
    share: { nodes: 6, first: 5, sizes: [2, 3, 6], numbers: [2, 8, 4, 9, 1, 7, 6, 0], cost: { own: 1, get: 4, wb: 4, inv: 1 }, limit: 65 },
    tests: [
      { node: 0, write: 1 },
      { node: 0, write: 2 },
      { node: 0, write: 3 },
      { node: 0, write: 4 },
      { node: 1 },
      { node: 1 },
      { node: 1, write: 5 },
      { node: 1, write: 6 },
      { node: 1, write: 7 },
      { node: 1, write: 8 },
      { node: 3 },
      { node: 2, write: 5 },
      { node: 2, write: 0 },
      { node: 2, write: 2 },
      { node: 2, write: 9 },
      { node: 0 },
      { node: 0 },
      { node: 4 },
      { node: 5 }
    ],
    start: {
      I: { read: { say: 'get', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
      S: { read: { say: '', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
      M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'M' }, inv: { say: '', to: 'M' } }
    },
    par: { size: 6, speed: 54 },
    solution: {
      I: { read: { say: 'get', to: 'S' }, write: { say: 'inv', to: 'M' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
      S: { read: { say: '', to: 'S' }, write: { say: 'inv', to: 'M' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
      M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: 'wb', to: 'S' }, inv: { say: '', to: 'I' } }
    },
    wrong: [
      {
        why: '每笔都跑回总账',
        work: {
          I: { read: { say: 'get', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
          S: { read: { say: '', to: 'S' }, write: { say: 'inv wb', to: 'S' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
          M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'M' }, inv: { say: '', to: 'M' } }
        }
      },
      {
        why: '独占者没把新数交回去',
        work: {
          I: { read: { say: 'get', to: 'S' }, write: { say: 'inv', to: 'M' }, get: { say: '', to: 'I' }, inv: { say: '', to: 'I' } },
          S: { read: { say: '', to: 'S' }, write: { say: 'inv', to: 'M' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } },
          M: { read: { say: '', to: 'M' }, write: { say: '', to: 'M' }, get: { say: '', to: 'S' }, inv: { say: '', to: 'I' } }
        }
      }
    ],
    hints: [
      '先别急着去调速度。看看同一处连续写入的那几笔里，有几次其实根本没有人来要过这个数。',
      '如果能确定这份抄本只在自己手里，连续修改就不必次次往外跑。等别人来要数时，总账里的哪一版才算数？',
      '“有人来读”和“有人直接要改”是两种不同的情况。先写清楚这两种交接之后，原来那一家手里的纸还能不能接着用。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
