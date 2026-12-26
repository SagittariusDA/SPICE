/* SPICE：静电纪元 — level fpga-1: puzzle data (the chip, start, tests, solution, hints, tutorial).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['fpga-1']. Helpers
 * come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v20-fpga.md §4.1. A stage level (CONTRACT §15), stage 'fabric', chip.type 'table'. New idea: a look-up table
 * is sixteen cells and a tree of selectors, and which line drives which layer is the player's choice. Two cells are burnt, so
 * one wiring has to suit both contents. Par 2 lines / 4 ns: one swap, C next to Y; the swap of B and D passes too, but C is
 * then late (6 ns, two stars). Hint 3 leaves the layer that C goes to. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // every input four bits wide, A first; n = the number they spell
  const row = (pic, n, y) => ({ pic, n, in: { A: (n >> 3) & 1, B: (n >> 2) & 1, C: (n >> 1) & 1, D: n & 1 }, out: { Y: y ? 1 : 0 } });
  const all = Array.from({ length: 16 }, (_, n) => n), votes = (n) => [8, 4, 2, 1].filter((b) => n & b).length;
  const tests = all.map((n) => row('vote', n, votes(n) >= 3)).concat(all.map((n) => row('cmp', n, n >= 10)));
  const HOME = ['A', 'B', 'C', 'D'], NONE = '0000000000000000';
  // the sixteen cells of a rule under a wiring (lines[0] = the layer next to Y)
  const fill = (lines, rule) => all.map((i) => { let n = 0; lines.forEach((x, l) => { if ((i >> (3 - l)) & 1) n += 8 >> HOME.indexOf(x); }); return rule(n) ? '1' : '0'; }).join('');
  const plan = (s) => { const lines = s.split(''); return { lines, vote: fill(lines, (n) => votes(n) >= 3), cmp: fill(lines, (n) => n >= 10) }; };

  SPICE._levelDefs.push(level({
    id: 'fpga-1', tier: 'fpga', num: 1,
    title: '万能填空表',
    goal: '同一张表要填两次：先是四票里至少三票赞成才亮，再是 ABCD 拼成的数不小于 10 才亮，两次的接线必须一样。',
    mode: 'stage', stage: 'fabric',
    chip: {
      type: 'table', inputs: HOME, home: HOME, pics: ['vote', 'cmp'],
      late: { C: 3 },              // ns that a line comes later than the others; each selector on its road is 1 ns more
      stuck: { 12: 0, 14: 1 }      // burnt cells: what they read, whatever is written
    },
    start: { lines: HOME, vote: NONE, cmp: NONE },
    tests,
    solution: plan('CBAD'),
    par: { size: 2, speed: 4 },    // lines not at home; ns of the slowest line
    also: [{ why: '对调 B 和 D 也避得开坏格，只是 C 还在第三层，最慢 6 ns', stars: 2, work: plan('ADCB') },
      { why: '四根线全挪也到得了 4 ns，只是挪得多', stars: 2, work: plan('CDAB') }],
    wrong: [
      { why: '接线没动：格 12 要 1，可它烧成了 0', work: plan('ABCD'), says: 'table.burnt' },
      { why: '换错了：格 14 要 0，可它烧成了 1', work: plan('DBCA'), says: 'table.burnt' },
      { why: '表决器填成了“至少两票”', work: Object.assign(plan('CBAD'), { vote: fill(['C', 'B', 'A', 'D'], (n) => votes(n) >= 2) }), says: 'table.wrong.vote' },
      { why: '比较器填成了“大于 10”', work: Object.assign(plan('CBAD'), { cmp: fill(['C', 'B', 'A', 'D'], (n) => n > 10) }), says: 'table.wrong.cmp' },
      { why: '第二张表没填', work: Object.assign(plan('CBAD'), { cmp: NONE }), says: 'table.wrong.cmp' }
    ],
    hints: [
      '四根线各自管一层选择器，合起来就是格子的号码。一旦对调了线的层次，同一个格就轮到另一组输入，坏格碰上的数也会跟着变。',
      '坏掉的两格里，格 12 读出来总是 0，格 14 总是 1。表决器怎么换都没事，只要看比较器：让格 12 等到比 10 小的数，格 14 等到不小于 10 的数。',
      '想拿三颗星，只对调两根线，而且要让最晚到的信号 C 少经过几层选择器。那么 C 应该换到哪一层呢？',
      '12 和 14 写成二进制是 1100 和 1110，只差了第三位。试着把决定大小判断的 A 挪到这一位，看看两格各会遇到哪个数。',
      '让最晚到的 C 去管离 Y 最近的那一层，和 A 交换位置。这样格 12 就会碰到 6，格 14 碰到 14，两个坏格固定读出的值刚好都能用上。',
      '两种用途都按 C、B、A、D 的顺序接 S1 到 S4。按这个顺序逐格填数，表决器得到 0000000100010111，比较器得到 0000001100110011。'
    ],
    // a target 'fill:<picture>' is the tab of the picture until it is open, then its cells
    tutorial: [
      { text: '输出 Y 是几，由四层选择器逐层挑选：一根线管一层，每层筛掉一半，最后剩下一格，格里的数就是 Y。', target: 'tree', until: 'next' },
      { text: '点一点 A、B、C、D 试拨几下，看看亮起来的通路最后走到哪一格。', target: 'probe', until: 'next' },
      { text: '先点「表决器」：格子里标着哪些人投了赞成。把三票及以上的格子点成 1，其余留 0。', target: 'fill:vote', until: 'work:vote' },
      { text: '再点「比较器」：还是这一张表，接线不动，重新填一遍。ABCD 拼成的数不小于 10 的点成 1，坏格也照点。', target: 'fill:cmp', until: 'work:cmp' },
      { text: '第 12 格烧坏了，就算写 1 也只会读出 0。点一层的线，再点另一层的线，两根线就会对调位置。', target: 'line:0', until: 'work:swap' },
      { text: '填好的数会跟着线一起移动。要是没有红叉了就点「运行测试」；如果还有，就再换两根线试试。', target: 'run', until: 'ran' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
