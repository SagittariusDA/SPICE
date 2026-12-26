/* SPICE：静电纪元 — level mc-2: puzzle data (stage 'lanes', machine 'cache'; docs/DESIGN-v21-mc.md §4.2).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: an address is cut into tag, line and cell, and which bits pick the line decides who throws whom out.
 * Par 6 / 167: four cells at hand leave four bits to compare, sixteen at the counter two. With the counter right (hint 2) any sensible near cache passes; hint 3
 * leaves the four cells at hand: two lines by the bit that tells the frequencies from the batteries, two neighbours a line. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // roles from A5 down to A0: t compared, i picks the line, o picks the cell in a line, - not looked at
  const as = (L1, w1, L2, w2) => ({ L1: { roles: L1, ways: w1 }, L2: { roles: L2, ways: w2 } });
  // The day: for every customer the frequency page, the battery page and the frequency page again; after every round two
  // names of the duty list. Four rounds over the same four customers, each round in another order.
  const FREQ = 4, CELL = 36, DUTY = 52, day = [];
  [[0, 1, 2, 3], [1, 0, 3, 2], [2, 3, 0, 1], [3, 2, 1, 0]].forEach((round, k) => {
    round.forEach((c) => day.push(FREQ + c, CELL + c, FREQ + c));
    day.push(DUTY + k % 4, DUTY + (k + 1) % 4);
  });

  SPICE._levelDefs.push(level({
    id: 'mc-2', tier: 'mc', num: 2,
    title: '常用工具放手边',
    goal: '给两级缓存分配好页码的每一位：要求拿到的页全都正确，并且九成以上不用跑去仓库。',
    mode: 'stage', stage: 'lanes', machine: 'cache',
    cache: {
      bits: 6,
      tables: [{ id: 'freq', first: FREQ, n: 4 }, { id: 'cell', first: CELL, n: 4 }, { id: 'duty', first: DUTY, n: 4 }],
      near: [{ id: 'L1', cells: 4, beats: 1 }, { id: 'L2', cells: 16, beats: 4 }], far: 20,      // beats to get a page from the place where it is found
      need: 0.9,
    },
    start: as('------', 1, '------', 1),
    tests: day.map((page) => ({ page })),
    solution: as('itttto', 1, 'iittoo', 1),
    par: { size: 6, speed: 167 },
    wrong: [
      { why: '开局原样：没有一位派了活', work: as('------', 1, '------', 1), says: '第 2 次要电池第 36 页，手边却递来了频率第 4 页' },
      { why: '手边漏了 A5：频率和电池分不出', work: as('-tttto', 1, 'iittoo', 1), says: '手边却递来了频率第 4 页' },
      { why: '柜台漏了 A3，今天碰巧没认错', work: as('itttto', 1, 'ii-too', 1), says: '柜台的 A3 还没派活' },
      { why: '手边分得太细', work: as('iittto', 1, 'iittoo', 1), says: '手边只有 4 格' },
      { why: '柜台放得太多', work: as('itttto', 1, 'iittoo', 2), says: '柜台只有 16 格' },
      { why: '照书上写：最低的几位挑格，接着的几位挑行', work: as('ttttoo', 1, 'ttiioo', 1), says: '只有 28.5 % 不用跑' },
      { why: '柜台改成两路，三张表还是挤一行', work: as('ttttoo', 1, 'tttioo', 2), says: '只有 83.9 % 不用跑' },
    ],
    unlocks: null,
    hints: [
      '页码的每一位都必须派上活儿：不是用来对暗号，就是用来挑行或挑格。如果漏掉了哪一位，只差这一位的两页就会被误认成同一页。',
      '三张表的 A3 和 A2 一模一样，拿它们来挑行，三张表就会全挤进同一行里你进我出。柜台可以用能分开它们的 A5、A4 挑行，用 A1、A0 挑格，剩下的位对暗号。',
      '手边缓存总共只有 4 格。办一位客人常要翻频率、电池、再翻频率，接着又常翻紧挨着的那一页。别让频率和电池挤同一行，这 4 格该分几行、一行几格？',
      '相邻的两页常常会一起用到。把 A0 留出来负责挑格，这样每次搬回一行两页。手边四格分成了两行，还得再挑一位负责挑行。',
      '对比一下频率页和电池页的页码，挑一个刚好能把它们区分开的高位。另外两级缓存都别漏掉剩下的暗号位，不然会认错页。',
      '两级缓存都采用一路。L1 用 A5 挑行、A0 挑格；L2 用 A5 和 A4 挑行、A1 和 A0 挑格。每一级剩下的所有位全用来对暗号。'
    ],
    tutorial: [
      { text: '这三张表的页码都写成六位二进制。先看看哪几位三张表都一样，哪几位能把它们区分开。', target: 'pages', until: 'next' },
      { text: '先选「挑格」，再点手边的 A1。这样 A1、A0 就一起负责挑格，一行能放下挨着的 4 页。', target: 'strip', until: 'work:offset', keep: ['caches'] },
      { text: '手边剩下的四位都用来「对暗号」。这几位和要的页码一样，才算找到了。每一位都要用一个同或门。', target: 'strip', until: 'work:L1', keep: ['caches'] },
      { text: '柜台有 16 格。多一位「挑行」，行数就翻倍。时间图里一列代表一次要页，点开一列，看看那一次是怎么找的。', target: 'chart', until: 'next', keep: ['strip'] },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
