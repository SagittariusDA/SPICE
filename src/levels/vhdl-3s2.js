/* SPICE — vhdl-3s2 · 信号又回来了 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-3s2', tier: 'vhdl', num: 3.2, parent: 'vhdl-3', side: 2,
    title: '信号又回来了',
    goal: '六块板里另有两处故障：重连后的计数、短拍后紧跟正常暗号时的门。跑满一万拍，误判一块好板也不算。',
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
      '这两张故障单可以用两段不同的激励片段分别重现出来，再把它们接在一起循环运行。',
      '让板子多离线几拍，再看看重新连上之后的计数。离线期间数得对，不代表重新连上以后就一定会归零，对吧？',
      '先找找看，时钟抖动和下一声招呼之间有没有夹着别的动作。断言要检查的是招呼过后那扇门的状态。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
