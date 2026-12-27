/* SPICE — mod-5s1 · 一开始就来电 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-5s1', tier: 'mod', num: 5.1, parent: 'mod-5', side: 1,
    title: '一开始就来电',
    goal: '两路并行：10 秒内限压，30 秒内接急诊，50 秒内完成降级，60 秒内收尾。总管只留发电、送电和看总量的权限。',
    mode: 'stage', stage: 'kernel',
    machine: 'patch',
    inputs: [],
    outputs: [],
    tests: [],
    jobs: {
      sw: { d: 2, need: ['inv'] },
      vote: { d: 1 },
      count: { d: 1 },
      sum: { d: 1, need: ['count'] },
      clock: { d: 2 },
      clamp: { d: 2, by: 2 },
      hosp: { d: 2, by: 6, need: ['bank', 'sum', 'clamp'] },
      unlock: { d: 2, need: ['inv', 'clock'] },
      books: { d: 1, need: ['vote'] },
      bank: { d: 2, need: ['count'] },
      inv: { d: 2, need: ['patch'] },
      patch: { d: 2, by: 10, need: ['books'] }
    },
    start: {
      order: ['sw', 'vote', 'count', 'sum', 'clock', 'clamp', 'hosp', 'unlock', 'books', 'bank', 'inv', 'patch'],
      right: { gen: 'w', send: 'w', total: 'r', homes: 'w', hours: 'r', screen: '-' }
    },
    par: { size: 0, speed: 50 },
    solution: {
      order: ['clamp', 'count', 'sum', 'vote', 'books', 'bank', 'hosp', 'patch', 'clock', 'inv', 'sw', 'unlock'],
      right: { gen: 'w', send: 'w', total: 'r', homes: '-', hours: '-', screen: '-' }
    },
    wrong: [
      {
        why: '依赖没就绪，错过了时限',
        work: {
          order: ['vote', 'count', 'books', 'sum', 'clamp', 'bank', 'hosp', 'patch', 'inv', 'clock', 'sw', 'unlock'],
          right: { gen: 'w', send: 'w', total: 'r', homes: '-', hours: '-', screen: '-' }
        }
      },
      {
        why: '多留了住户的开关',
        work: {
          order: ['clamp', 'count', 'sum', 'vote', 'books', 'bank', 'hosp', 'patch', 'clock', 'inv', 'sw', 'unlock'],
          right: { gen: 'w', send: 'w', total: 'r', homes: 'r', hours: '-', screen: '-' }
        }
      },
      {
        why: '连供电的活也做不了',
        work: {
          order: ['clamp', 'count', 'sum', 'vote', 'books', 'bank', 'hosp', 'patch', 'clock', 'inv', 'sw', 'unlock'],
          right: { gen: 'w', send: 'r', total: 'r', homes: '-', hours: '-', screen: '-' }
        }
      }
    ],
    hints: [
      '最早到期的那一条期限，和那件工作本身要花的时间一样长。先看看它还能往后拖多久？',
      '另一路执行线没必要闲着。急诊现在还在等着谁？把它们各自的前提条件先写出来看看。',
      '两件短活刚好能填满一个清理间隔。要是任务条老是反复消失，检查一下那件长活是不是从半格开始的。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
