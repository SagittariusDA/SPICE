/* SPICE：静电纪元 — level fpga-4: puzzle data (the storm, the boards, the batteries, solution, hints, tutorial).
 * Its story text is in text/story.zh-CN.json, levels['fpga-4']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v20-fpga.md §4.4. The boss: a stage level (CONTRACT §15), stage 'storm', storm.type 'boards'. The table of
 * fpga-1 now holds pulse widths, the third board is still being rewritten from the lamp of fpga-2 in the first beat, one
 * capacitor stands between storm and batteries like in fpga-3. New idea: the pulse width, energy that is counted beat by beat.
 * Par 15 pulses / buffer 2: 15 is the least that fills the six (tools/design-v20/check.js: every plan), the buffer below 2 is
 * impossible. Hint 3 leaves the battery that takes the 3 of the first beat; the rest then falls into place. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  const plan = (...cells) => ({ cells: cells.map((s) => s.split('').map(Number)) });
  const NONE = '00000000';

  SPICE._levelDefs.push(level({
    id: 'fpga-4', tier: 'fpga', num: 4,
    title: '闪电不听谁指挥',
    goal: '八拍雷暴里每拍来电不一样多。安排好每拍给谁充几格：电要够分、缓冲不能爆、六节都正好充满，保护闸最多跳十九下。',
    mode: 'stage', stage: 'storm',
    storm: {
      type: 'boards', beats: 8, wide: 4, gap: 1, cap: 4, clicks: 19,   // widest pulse of a board per beat; what switching over costs; the buffer; what the breaker stands
      boards: [{ id: 'P1', from: 0, cells: ['B1', 'B2'] }, { id: 'P2', from: 0, cells: ['B3', 'B4'] }, { id: 'P3', from: 1, cells: ['B5', 'B6'] }],   // from: the first beat it can charge
      cells: [{ id: 'B1', size: 10, has: 2 }, { id: 'B2', size: 10, has: 3 }, { id: 'B3', size: 10, has: 1 }, { id: 'B4', size: 10, has: 4 }, { id: 'B5', size: 10, has: 2 },
        { id: 'B6', size: 10, has: 0, sips: 2 }]                       // sips: a battery that was never charged takes 1 at most in its first two pulses
    },
    start: plan(NONE, NONE, NONE, NONE, NONE, NONE),
    tests: [3, 6, 10, 12, 4, 8, 5, 2].map((come) => ({ come })),
    solution: plan('04400000', '30040000', '00440010', '00000420', '00004400', '01140040'),
    par: { size: 15, speed: 2 },                                       // pulses; the fullest the buffer gets
    also: [
      { why: '也是十五下，缓冲顶到过 3 格', stars: 2, work: plan('00040400', '00400003', '00440010', '03003000', '04040000', '00101440') },
      { why: '十八下也充得满，缓冲一直顶到 4 格', stars: 1, work: plan('30302000', '02040100', '00003420', '00240000', '04400000', '00011341') }
    ],
    wrong: [
      { why: '第 0 拍就给三号板派活', work: plan('04400000', '30040000', '00440010', '00000420', '10004300', '01140040'), says: 'boards.reload' },
      { why: '设计费电池头一口就给 4 格', work: plan('04400000', '30040000', '00440010', '00000420', '00004400', '04140010'), says: 'boards.sip' },
      { why: '一拍里两节各给 2 格：换挡要歇，放不下', work: plan('02420000', '32020000', '00440010', '00000420', '00004400', '01140040'), says: 'boards.share' },
      { why: '第 0 拍来 3 格，却要 4 格', work: plan('04400000', '40030000', '00440010', '00000420', '00004400', '01140040'), says: 'boards.short' },
      { why: '第 2 拍少开了一块板', work: plan('04400000', '30040000', '00044010', '00000420', '00004400', '01140040'), says: 'boards.burst' },
      { why: '一号电池满了还给', work: plan('04400010', '30040000', '00440010', '00000420', '00004400', '01140040'), says: 'boards.over' },
      { why: '三号电池差 1 格没补', work: plan('04400000', '30040000', '00440000', '00000420', '00004400', '01140040'), says: 'boards.empty' },
      { why: '处处开小口：二十一下，老闸受不了', work: plan('10040210', '00402100', '00142200', '13200000', '03040100', '00001144'), says: 'boards.clicks' }
    ],
    hints: [
      '先算一算每节电池还差几格电，再看看每一拍能来几格。来电特别多的第 2 拍和第 3 拍，缓冲最多只能替你留 4 格，所以三块板都得同时忙起来。',
      '一下最宽能充 4 格，想少跳几次闸，每次就得尽量开宽。一块板一拍只接一节才开得出 4 格。设计费电池头两口只能各喂 1 格，越早喂完这两口，后面就越宽裕。',
      '最少跳十五下：让 B6 在第 1、2、3、6 拍分别充 1、1、4、4；B5 在第 4、5 拍各充 4；第 2、3 拍另外两块板也全开 4 格。第 0 拍只来了 3 格，哪节电池正好用得上一个 3？',
      'B2 一共缺 7 格电。第 0 拍先给它充 3 格，第 3 拍再补 4 格。中间第 1、2 拍刚好留给同一块板上的 B1，各充 4 格。',
      '在第 2 拍和第 3 拍让 B3 各吃 4 格，它就只差 1 格了。第 5 拍先给 B4 充 4 格，剩下的那一点电量可以留到第 6 拍一起补齐。',
      '照排好的时间表从第 0 拍填到第 7 拍，其中第 6 拍给 B3、B4 和 B6 分别补上 1、2、4 格。到了第 7 拍全部关闸，六节电池就会正好全部充满。'
    ],
    tutorial: [
      { text: '先选择脉宽，再点表格里的一拍，那一拍就会给对应的电池充这么多格。用同样的宽度再点一次，就能收回来。', target: 'brush', until: 'work:pulse' },
      { text: '一块板带着两节电池。如果一拍只给一节充，最宽能充 4 格；如果两节都要接，换挡必须歇 1 格。', target: 'board:P1', until: 'next' },
      { text: '当拍没用完的来电会先存进缓冲里，缓冲最多存 4 格。电不够用，电压会塌下来；缓冲存不下，就会撑爆。', target: 'buffer', until: 'next' },
      { text: '设计费电池从没充过电，头两口每口只能给 1 格。', target: 'cell:5:1', until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
