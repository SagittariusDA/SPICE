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
    goal: '排好十二件活的先后，收好总调度的门牌：急诊不断电，60 秒内把它降级成供电所。',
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
      '每到整十秒，没做完的活从头再来。10 秒的活得在整十秒开工，5 秒的活要两件凑满一格，别留半格空着。',
      '先做完四件 5 秒的，别的活都在等它们。20 秒前要限压，30 秒前要接急诊，急诊又等着并网。门牌只留供电所干活用得着的。',
      '头 30 秒排好了，降级也跟着接急诊一起做。最后剩四件：作废旧令、自己的钟、物理开关、解锁程序。谁在等谁？哪两件得先上？',
      '物理开关得等旧令作废。解锁还要等自己的钟。让旧令和时钟在同一轮开始，下一轮两件事就都能开工。',
      '把前四件短活配成两对。限压和并网一起做，接急诊和降级一起做。门牌只留发电、送电和总用电量，想想哪一项只要能看。',
      '按表排好十二件活，两路并行，50 秒收工。发电、送电可读写，总用电量只读。各家开关、作息记录和屏幕全部收回。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
