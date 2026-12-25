/* SPICE — vhdl-3s2 · 信号又回来了 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-3s2', tier: 'vhdl', num: 3.2, parent: 'vhdl-3', side: 2,
    title: '信号又回来了',
    goal: '这批六块板另有两处毛病。分别检查重新联网后的计数、短拍后紧跟正常暗号时的门。跑满一万拍，抓错一块好板也不算。',
    mode: 'stage', stage: 'vhdl',
    task: 'bench',
    seed: 69,
    spec: ['掉电复位后，下一拍 CNT 和 DOOR 都是 0。', '离线时 CNT 每拍多 1，只要求计到 12。联网后下一拍归 0。', '收到 A5，下一拍门开。收到畸形暗号，下一拍门关。没有喊话时不检查门。'],
    tests: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }, { n: 5 }, { n: 6 }],
    batch: 'return',
    start: { acts: [{ f: 'outage', n: 2 }, { f: 'online', n: 1 }], laws: [{ f: 'law', on: 'off', must: 'up' }] },
    par: { size: 6, speed: 8 },
    solution: {
      acts: [{ f: 'outage', n: 4 }, { f: 'online', n: 1 }, { f: 'jitter', n: 1 }, { f: 'goodcode' }],
      laws: [{ f: 'law', on: 'on', must: 'zero' }, { f: 'law', on: 'good', must: 'open' }]
    },
    wrong: [
      {
        why: '太快重连',
        work: {
          acts: [{ f: 'outage', n: 3 }, { f: 'online', n: 1 }, { f: 'jitter', n: 1 }, { f: 'goodcode' }],
          laws: [{ f: 'law', on: 'on', must: 'zero' }, { f: 'law', on: 'good', must: 'open' }]
        }
      },
      {
        why: '抖动后空等了一拍',
        work: {
          acts: [{ f: 'outage', n: 4 }, { f: 'online', n: 1 }, { f: 'jitter', n: 1 }, { f: 'online', n: 1 }, { f: 'goodcode' }],
          laws: [{ f: 'law', on: 'on', must: 'zero' }, { f: 'law', on: 'good', must: 'open' }]
        }
      }
    ],
    hints: [
      '两张故障单可以用不同的激励片段重现，再接在一起循环。',
      '先让失联维持够久，再看网络恢复那一拍之后的数。离线时数得对，可不能证明重连后归零。',
      '找出时钟抖动和下一声招呼之间有没有别的动作。断言要查的是招呼过后那扇门。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
