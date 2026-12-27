/* SPICE — vhdl-3s1 · 断电重来 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'vhdl-3s1', tier: 'vhdl', num: 3.1, parent: 'vhdl-3', side: 1,
    title: '断电重来',
    goal: '六块板里有两块故障。写激励和断言，在一万拍内查出复位后计数或门状态不对的板，且不能误判好板。',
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
      '刚启动时，计数值和门状态本来就都是零。如果什么都没做就直接断电复位，能看得出毛病吗？',
      '想办法在掉电之前，让计数和门这两个量都先离开初始值零。你不必一直等到计数器彻底装满。',
      '对照规格书想清楚，复位以后要分别检查哪一个数、哪一扇门。只断言其中一个结果，就会把另一块坏板放跑。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
