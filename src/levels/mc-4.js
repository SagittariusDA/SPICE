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
    goal: '把二十个街区分给六处节点同时计算，排好总线问话的先后顺序。拼出全图必须少于 40 秒。',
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
      { why: '开局原样：谁近谁算', work: as(NEAREST), says: '地下室分到了 7 格，可是小抄本只装得下 6 格' },
      { why: '谁近谁算，只把超出的一格让给修理铺', work: as('AAABB ACCEB CCCEE DDCEF'), says: '没赶在 40 秒之前' },
      { why: '电池铺算得太久：正好 40 秒，不算不到 40 秒', work: as('AABBB AAABB AACEB DEEEF'), says: '最后拼完的是电池铺，光自己算就算到了第 34 秒' },
      { why: '地盘切得太碎，喊个没完', work: as('ABCDB EACEB FCAED DBEFF'), says: '全图用了 46 秒' },
    ],
    unlocks: null,
    hints: [
      '每处挨着别家的街区都要在总线上喊一声，一次 2 秒，而且同一时间只能有一处喊。所以把各家的地盘连成一团，需要喊话的次数就会变少。',
      '街区不用平均分配：要是碰上特别耗时的格子，就少拿几格，甚至只算自己那一格也行。每一格最后还要花 1 秒来拼装，一处最多只能拿 6 格。',
      '看看最后拼完的那一处：它自己的活儿早就算完了，是在干等哪一处喊数呢？总得有一处排在最后喊，想想让谁排最后才最不耽误大家？',
      '可以试着让修理铺和俱乐部各自只守住自己那一格。让仓库拿满六格，让电池铺拿五格，先把这四家的地盘连妥当。',
      '把耗时 9 秒的那个街区交给地下室，再分给它相邻的两格，剩下的四格归急诊间。排列总线顺序时，试着让俱乐部排在急诊间前面报数。',
      '按照规划分好街区，并固定依次询问电池铺、仓库、地下室、修理铺、俱乐部和急诊间。这样在第 35 秒就能拼出完整的调度图。'
    ],
    tutorial: [
      { text: '一格代表一个街区，数字表示要算几秒。写着名字的街区不能让给别人。挨着别家的会带个圆点，算完得排队上总线喊一声。', target: 'map', until: 'next' },
      { text: '先选一处据点，再点一个没写名字的街区，就归它算。试着换一家来算这一格。', target: 'block:2', until: 'work:give', keep: ['strip'] },
      { text: '在总线上喊一声要 2 秒。大家听齐了，才能把各自负责的街区拼起来，拼一格要 1 秒。', target: 'chart', until: 'next' },
      { text: '几处同时要喊时，总线就按这个顺序轮流问。点一下名字会往前挪一位，点头一个名字会排到最后。', target: 'ask', until: 'next' },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
