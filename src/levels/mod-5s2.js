/* SPICE — mod-5s2 · 先交回印章 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'mod-5s2', tier: 'mod', num: 5.2, parent: 'mod-5', side: 2,
    title: '先交回印章',
    goal: '限压和降级都要在 20 秒内完成，40 秒内接急诊，60 秒内收尾。核对新依赖，收回越界门牌，保留供电所本职权限。',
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
      clamp: { d: 2, by: 4 },
      hosp: { d: 2, by: 8, need: ['bank', 'sum', 'clamp'] },
      unlock: { d: 2, need: ['sw', 'clock'] },
      books: { d: 1, need: ['vote'] },
      bank: { d: 2, need: ['count', 'books'] },
      inv: { d: 2, need: ['patch'] },
      patch: { d: 2, by: 4, need: ['books'] }
    },
    start: {
      order: ['sw', 'vote', 'count', 'sum', 'clock', 'clamp', 'hosp', 'unlock', 'books', 'bank', 'inv', 'patch'],
      right: { gen: 'w', send: 'r', total: 'w', homes: '-', hours: '-', screen: 'r' }
    },
    par: { size: 0, speed: 60 },
    solution: {
      order: ['vote', 'count', 'books', 'sum', 'patch', 'clamp', 'bank', 'inv', 'hosp', 'sw', 'clock', 'unlock'],
      right: { gen: 'w', send: 'w', total: 'r', homes: '-', hours: '-', screen: '-' }
    },
    wrong: [
      {
        why: '依赖没就绪，错过了时限',
        work: {
          order: ['clamp', 'count', 'sum', 'vote', 'books', 'bank', 'hosp', 'patch', 'clock', 'inv', 'sw', 'unlock'],
          right: { gen: 'w', send: 'w', total: 'r', homes: '-', hours: '-', screen: '-' }
        }
      },
      {
        why: '多留了住户的开关',
        work: {
          order: ['vote', 'count', 'books', 'sum', 'patch', 'clamp', 'bank', 'inv', 'hosp', 'sw', 'clock', 'unlock'],
          right: { gen: 'w', send: 'w', total: 'r', homes: 'r', hours: '-', screen: '-' }
        }
      },
      {
        why: '连供电的活也做不了',
        work: {
          order: ['vote', 'count', 'books', 'sum', 'patch', 'clamp', 'bank', 'inv', 'hosp', 'sw', 'clock', 'unlock'],
          right: { gen: 'w', send: 'r', total: 'r', homes: '-', hours: '-', screen: '-' }
        }
      }
    ],
    hints: [
      '清单上有两件活在同一个时刻到期。分别从终点往前倒着找一找，看看其中哪一件还欠着别人的工序。',
      '清理每隔 10 秒就会来一次。排短活时要留意它的前提是不是已经满足，否则空出来的那一路就会跳去做别的长活。',
      '收尾之前，还有哪些活得等着别人交工？把等待的时间和干活的时间分开算，再查一查供电所还能不能看见住户的作息。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
