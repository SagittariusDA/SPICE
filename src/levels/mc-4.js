/* SPICE：静电纪元 — level mc-4: puzzle data (stage 'lanes', machine 'crew'; docs/DESIGN-v21-mc.md §4.4).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * The boss: twenty blocks for six nodes and one bus. It needs the tier: work that overlaps (mc-1), a small store at hand
 * (mc-2), calling out what the others need (mc-3), and an arbiter.
 * Par 15 / 35: fifteen calls keep the bus busy for 30 s, the best known is 33 s. The start (every block to the nearest node)
 * takes 48 s. Compact areas give ★★; hint 3 leaves who should be the last one to call. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // A battery shop, B warehouse, C basement, D repair shop, E clinic, F club; four rows of five blocks
  const nums = (s) => Array.from(s.replace(/ /g, '')).map((c) => 'ABCDEF'.indexOf(c));
  const as = (map, ask, turn) => ({ map: nums(map), ask: nums(ask || 'ABCDEF'), turn: !!turn });
  const NEAREST = 'AAABB ACCEB CCCEE DCCEF';

  SPICE._levelDefs.push(level({
    id: 'mc-4', tier: 'mc', num: 4,
    title: '全城点亮',
    goal: '把二十个街区分给六处一起算，排好总线先问谁，不到 40 秒吐出全图。',
    mode: 'stage', stage: 'lanes', machine: 'crew',
    crew: {
      w: 5, h: 4,
      secs: [4, 8, 3, 3, 2, 5, 3, 6, 5, 4, 8, 4, 9, 3, 8, 2, 3, 8, 7, 3],      // seconds to count a block; the 9 is the control centre
      homes: [0, 4, 11, 15, 13, 19],                                          // each node's own block
      talk: 2, join: 1, cap: 6, limit: 40,                                    // seconds of one call, seconds to join one block, blocks a small note holds
    },
    start: as(NEAREST),
    tests: [{ limit: 40 }],
    solution: as('AABBB AACBB ACCEB DEEEF', 'ABCDFE'),
    par: { size: 15, speed: 35 },
    wrong: [
      { why: '开局原样：谁近谁算', work: as(NEAREST), says: '地下室分到 7 格，小抄本只装得下 6 格' },
      { why: '谁近谁算，只把超出的一格让给修理铺', work: as('AAABB ACCEB CCCEE DDCEF'), says: '没赶在 40 秒之前' },
      { why: '电池铺算得太久：正好 40 秒，不算不到 40 秒', work: as('AABBB AAABB AACEB DEEEF'), says: '最后拼完的是电池铺，光自己算就算到第 34 秒' },
      { why: '地盘切得太碎，喊个没完', work: as('ABCDB EACEB FCAED DBEFF'), says: '全图要 46 秒' },
    ],
    unlocks: null,
    hints: [
      '挨着别家的街区都得在总线上喊一声，一声 2 秒，一次只能一处喊。各处的地盘连成一团，要喊的就少。',
      '街区不必平分：碰上要算很久的，就少拿几格，只算自己那一格也行。每格最后还要拼 1 秒，一处最多 6 格。',
      '看最后拼完的那一处：自己的早就算完了，它在干等谁喊数？总有一处要最后喊，让谁最后喊才最不耽误大家？',
      '试试让修理铺和俱乐部各守自己的那一格。仓库拿满六格，电池铺拿五格。先把这四处的地盘连好。',
      '把要算 9 秒的街区交给地下室，再分给它相邻的两格。剩下四格归急诊间。排总线时，试试让俱乐部先于急诊间报数。',
      '按下表分区，固定依次询问电池铺、仓库、地下室、修理铺、俱乐部、急诊间。这样第 35 秒就能拼完整张图。'
    ],
    tutorial: [
      { text: '一格是一个街区，数字是要算几秒。有名字的不能让给别人。挨着别家的会带个圆点，算完得排队上总线喊一声。', target: 'map', until: 'next' },
      { text: '选一家，再点没有名字的街区，就归它算。试着换一家来算这一格。', target: 'block:2', until: 'work:give', keep: ['strip'] },
      { text: '总线上一声 2 秒。听齐再拼，每格 1 秒。', target: 'chart', until: 'next' },
      { text: '几处同时要喊，总线就按这个先后问。点一下名字，它往前挪一位；点头一个，它排到最后。', target: 'ask', until: 'next' },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
