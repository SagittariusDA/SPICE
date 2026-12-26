/* SPICE — vhdl-3s1 · 断电重来 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-3s1', tier: 'vhdl', num: 3.1, parent: 'vhdl-3', side: 1,
    title: '断电重来',
    goal: '六块板里两块有故障。安排激励和断言，在一万拍内查出复位后计数或门状态不对的板，好板不能被误判。',
    mode: 'stage', stage: 'vhdl',
    task: 'bench',
    seed: 51,
    spec: ['掉电复位后，下一拍 CNT 和 DOOR 都是 0。', '离线时 CNT 每拍多 1，只要求计到 12。联网后下一拍归 0。', '收到 A5，下一拍门开。收到畸形暗号，下一拍门关。没有喊话时不检查门。'],
    tests: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }, { n: 5 }, { n: 6 }],
    batch: 'reset',
    start: { acts: [{ f: 'glitch' }], laws: [{ f: 'law', on: 'rst', must: 'zero' }] },
    par: { size: 5, speed: 4 },
    solution: {
      acts: [{ f: 'outage', n: 1 }, { f: 'goodcode' }, { f: 'glitch' }],
      laws: [{ f: 'law', on: 'rst', must: 'zero' }, { f: 'law', on: 'rst', must: 'shut' }]
    },
    wrong: [
      { why: '只测了计数器', work: { acts: [{ f: 'outage', n: 1 }, { f: 'goodcode' }, { f: 'glitch' }], laws: [{ f: 'law', on: 'rst', must: 'zero' }] } },
      {
        why: '复位前从没开门',
        work: { acts: [{ f: 'outage', n: 1 }, { f: 'glitch' }], laws: [{ f: 'law', on: 'rst', must: 'zero' }, { f: 'law', on: 'rst', must: 'shut' }] }
      }
    ],
    hints: [
      '刚开始计数和门都是零。什么都没做就断电，能看出什么？',
      '想办法让两个量在掉电之前都离开初值。不必等到计数器装满。',
      '对照规格书，分别想想复位后要查哪个数、哪扇门。只看一个结果，会放过另一块板。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
