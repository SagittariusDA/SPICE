/* SPICE：静电纪元 — level mod-2: puzzle data (stage 'kernel', machine 'gate'). Story text: text/story.zh-CN.json, levels['mod-2'].
 * Design: docs/DESIGN-v22-mod.md §3.2. New idea: privilege. What moves the switch can only be read inside the gate, and between
 * looking and acting nobody may come in (the gap between check and use). The run tries every move of the dispatcher at every moment.
 * Par 7 cards / 4 beats without interrupts: check.js goes through all sequences of up to seven cards; 18 pass, none is shorter. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;
  const lock = { logA: 0, logB: 1, cli: 1, sw: 1, mode: 1 };
  const w = (s, l) => ({ lock: Object.assign({}, lock, l), gate: s.split(' ') });

  SPICE._levelDefs.push(level({
    id: 'mod-2', tier: 'mod', num: 2,
    title: '谁说了算，写死在硬件里',
    goal: '把危险指令锁给内核，再排好大门里的步骤卡：王奶奶点着头才能关灯，两本账都记下，总管钻不了空子。',
    mode: 'stage', stage: 'kernel', machine: 'gate',
    inputs: [], outputs: [], palette: [], tests: [],
    start: { lock: { logA: 0, logB: 0, cli: 0, sw: 0, mode: 0 }, gate: ['sw', 'ret'] },
    solution: w('logA logB cli cmp nod sw ret'),
    par: { size: 7, speed: 4 },
    wrong: [
      { why: '来者不拒：门里什么都不核对', fail: 'noask', work: { lock: { logA: 0, logB: 0, cli: 0, sw: 0, mode: 0 }, gate: ['sw', 'ret'] } },
      { why: '门修好了，指令没锁：总管自己念动闸，不走门', fail: 'direct', work: w('logA logB cli cmp nod sw ret', { sw: 0 }) },
      { why: '只锁了动闸：总管改模式位，自己当内核', fail: 'mode', work: w('logA logB cli cmp nod sw ret', { mode: 0 }) },
      { why: '连甲账也锁了：电网记不了自己的账', fail: 'ledger', work: w('logA logB cli cmp nod sw ret', { logA: 1 }) },
      { why: '门里不看点头', fail: 'noask', work: w('logA logB cli cmp sw ret') },
      { why: '没关中断：对完账，动闸之前，甲账又被擦了', fail: 'nolog', work: w('logA logB cmp nod sw ret') },
      { why: '看完点头才关中断：这中间她摇了头', fail: 'nonod', work: w('logA logB nod cli cmp sw ret') },
      { why: '不对账：甲账那头收了不写', fail: 'nolog', work: w('logA logB cli nod sw ret') },
      { why: '忘了回', fail: 'stuck', work: w('logA logB cli cmp nod sw') },
      { why: '乙账没锁：动完闸把两本账都改了', fail: 'books', work: w('logA logB cli cmp nod sw ret', { logB: 0 }) }
    ],
    unlocks: null,
    tutorial: [
      { text: '大门里的卡从 1 号念到「回」。先运行一次，看漏了什么。', target: 'run', until: 'ran' },
      { text: '点 ‹ 或 › 一步一步看，看完点「接着改」。', target: 'edit', until: 'next', keep: ['prev', 'next'] },
      { text: '点中一张卡，再点带＋的卡，就插在它后面。', target: 'card:0', until: 'next' },
      { text: '点一条指令就给它上锁。锁上以后，只有内核能念。哪几条该锁？', target: 'lock:sw', until: 'next' },
    ],
    hints: [
      '凡是不走大门就能直接关灯的指令，都要全部锁给内核。就算进了大门也别急着动闸，先想清楚应该留下什么记录、核对什么条件。',
      '锁住动闸、改模式位、关中断和记乙账这几条；甲账本来就归电网自己记，不用锁。大门里按记两本账、对账、看点头、动闸、回的顺序排。',
      '刚核对过的东西，在动闸前还是可能会变：比如她突然摇头，或者甲账被擦掉了。「关中断」插在哪张卡前面，才能保证看过的算数，呼吸机的铃又等得最短？',
      '如果先对账再关中断，万一中间铃声一响，甲账可能就被动过手脚了。反过来，要是从记第一笔账就开始关中断，又会让呼吸机的铃等太久。',
      '两本账可以先放心写好，写完再关中断。然后把对账、看点头和动闸紧紧放在一起，确保这三步中间一次也不会被人插手打断。',
      '只锁上记乙账、关中断、动闸和改模式位这四条指令。大门里依次排好：记甲账、记乙账、关中断、对账、看点头、动闸、回。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
