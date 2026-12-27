/* SPICE：静电纪元 — level mod-5: puzzle data (stage 'kernel', machine 'patch'), the last level of the main line. Story text:
 * text/story.zh-CN.json, levels['mod-5']. Design: docs/DESIGN-v22-mod.md §3.5. Twelve jobs, one from each tier, one list of priorities, two
 * voted lanes, and a dispatcher that wipes whatever is unfinished every ten seconds (Apollo 11 came down through five such restarts).
 * Then its own page table: the tier's first lesson. d: beats of 5 seconds; by: the beat it must be done; need: what it waits for.
 * Par: nothing wiped / 50 seconds. Twenty beats of work on two lanes cannot be done in less; 50 means that no half window stays empty. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;
  const right = { gen: 'w', send: 'w', total: 'r', homes: '-', hours: '-', screen: '-' }, all = { gen: 'w', send: 'w', total: 'w', homes: 'w', hours: 'w', screen: 'w' };
  const w = (s, r) => ({ order: s.split(' '), right: Object.assign({}, right, r) });
  const best = 'vote count books sum clamp bank hosp patch inv clock sw unlock';

  SPICE._levelDefs.push(level({
    id: 'mod-5', tier: 'mod', num: 5,
    title: '终战：把总开关还给全城',
    goal: '排好十二件活的先后顺序，再收好总调度机的门牌：确保急诊不断电，并在 60 秒内把它降级成普通供电所。',
    mode: 'stage', stage: 'kernel', machine: 'patch',
    inputs: [], outputs: [], palette: [], tests: [],
    jobs: {                                                // one from every tier, 1 to 12
      sw: { tier: 'mos', d: 2, need: ['inv'] }, vote: { tier: 'gate', d: 1 }, count: { tier: 'adder', d: 1 }, sum: { tier: 'alu', d: 1, need: ['count'] }, clock: { tier: 'seq', d: 2 }, clamp: { tier: 'can', d: 2, by: 4 },
      hosp: { tier: 'spi', d: 2, by: 6, need: ['bank', 'sum', 'clamp'] }, unlock: { tier: 'cpu', d: 2, need: ['inv', 'clock'] }, books: { tier: 'vhdl', d: 1, need: ['vote'] },
      bank: { tier: 'fpga', d: 2, need: ['count'] }, inv: { tier: 'mc', d: 2, need: ['patch'] }, patch: { tier: 'mod', d: 2, by: 8, need: ['books'] }
    },
    start: w('sw vote count sum clock clamp hosp unlock books bank inv patch', all),
    solution: w(best),
    par: { size: 0, speed: 50 },
    wrong: [
      { why: '照层级先后排：急诊没赶上', fail: 'late.hosp', work: w('sw vote count sum clock clamp hosp unlock books bank inv patch', all) },
      { why: '先想着降级，限压排到了后头', fail: 'late.clamp', work: w('vote books patch count sum bank clamp hosp inv clock sw unlock') },
      { why: '活都赶上了，门牌没收', fail: 'more.total', work: w(best, all) },
      { why: '还让它看作息记录', fail: 'more.hours', work: w(best, { hours: 'r' }) },
      { why: '收得太狠：连送电也不许', fail: 'less', work: w(best, { send: '-' }) }
    ],
    unlocks: null,
    tutorial: [
      { text: '名单上十二件活，一层学来一件，现在照层级排着。先运行一次。', target: 'run', until: 'ran' },
      { text: '哪路空了，就从名单头上找第一件能做的。每到红线，没做完的活从头再来。', target: 'box:lane:1', until: 'next' },
      { text: '点中一件活，看它在等谁，再用「往前」「往后」挪它。', target: 'job:hosp', until: 'next' },
      { text: '门牌点一下换一档，不许进、只读、读写。它干活要用的才留。', target: 'right:total', until: 'next' },
    ],
    hints: [
      '每逢整十秒，没做完的活都要被迫从头再来。所以 10 秒的活必须刚好在整十秒开工，5 秒的活要两件凑满一格，不要留半格空着浪费时间。',
      '先做完四件 5 秒的短活，因为别的活都在等它们。限压最迟要在第 20 秒完成，「接急诊」最迟要在第 30 秒完成，而急诊又在等电池并网。门牌只留供电所干活用得着的。',
      '前 30 秒排好以后，降级也可以跟着接急诊一起做。最后还剩四件：作废旧令、自己的钟、物理开关和解锁程序。谁在等谁，哪两件必须先上？',
      '物理开关必须等作废旧令做完，解锁程序还要等自己的钟做好。如果让作废旧令和自己的钟在同一轮开始，下一轮这两件事就都能开工了。',
      '把前四件短活配成两对来做，让限压和电池并网一起做，让接急诊和降级一起做。门牌只留发电、送电和总用电量，想想其中哪一项只让它看就够了。',
      '按时间表排好十二件活，两路并行，刚好 50 秒就能收工。门牌权限里，发电和送电设为读写，总用电量设为只读，各家开关、作息记录和屏幕权限全部收回。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
