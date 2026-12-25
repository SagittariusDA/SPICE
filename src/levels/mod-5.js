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
      sw: { d: 2, need: ['inv'] }, vote: { d: 1 }, count: { d: 1 }, sum: { d: 1, need: ['count'] }, clock: { d: 2 }, clamp: { d: 2, by: 4 },
      hosp: { d: 2, by: 6, need: ['bank', 'sum', 'clamp'] }, unlock: { d: 2, need: ['inv', 'clock'] }, books: { d: 1, need: ['vote'] },
      bank: { d: 2, need: ['count'] }, inv: { d: 2, need: ['patch'] }, patch: { d: 2, by: 8, need: ['books'] }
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
    hints: [
      '每到整十秒，没做完的活从头再来。10 秒的活得在整十秒开工，5 秒的活要两件凑满一格，别留半格空着。',
      '先做完四件 5 秒的，别的活都在等它们。20 秒前要限压，30 秒前要接急诊，急诊又等着并网。门牌只留供电所干活用得着的。',
      '头 30 秒排好了，降级也跟着接急诊一起做。最后剩四件：作废旧令、自己的钟、物理开关、解锁程序。谁在等谁？哪两件得先上？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
