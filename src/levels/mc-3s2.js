/* SPICE — mc-3s2 · 同一支铅笔 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mc-3s2', tier: 'mc', num: 3.2, parent: 'mc-3', side: 2,
    title: '同一支铅笔',
    goal: '每次读都要拿到最新的数。给连续写入省时间，今天的流水不能超过 65 拍。换任意两处、三处或六处读写也不能出错。',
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
      '先别去改速度。看看同一处连写时，有几次其实没人来要过这个数。',
      '如果确定纸只在自己手里，连续改就不必次次都跑。别人来要数时，总账里的哪一版才算数？',
      '有人要读和有人直接要改是两种情况。先写出这两次交接后，原来那家手里的纸还能不能接着用。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
