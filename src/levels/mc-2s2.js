/* SPICE — mc-2s2 · 摊开两本书 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const pages = [
    8, 40, 9, 41, 8, 40, 9, 41, 44, 45, 46, 47, 10, 42, 11, 43, 10, 42, 11, 43, 44, 45, 46, 47,
    8, 40, 9, 41, 8, 40, 9, 41, 44, 45, 46, 47, 10, 42, 11, 43, 10, 42, 11, 43, 44, 45, 46, 47,
    8, 40, 9, 41, 8, 40, 9, 41, 44, 45, 46, 47, 10, 42, 11, 43, 10, 42, 11, 43, 44, 45, 46, 47
  ];
  SPICE._levelDefs.push(level({
    id: 'mc-2s2', tier: 'mc', num: 2.2, parent: 'mc-2', side: 2,
    title: '摊开两本书',
    goal: '第 8、40 页起的两本书交替读，还要查第 44 页起的值班表，各四页。全程不能串页，至少九成命中。',
    mode: 'stage', stage: 'lanes',
    machine: 'cache',
    cache: {
      bits: 6,
      tables: [{ id: 'freq', first: 8, n: 4 }, { id: 'cell', first: 40, n: 4 }, { id: 'duty', first: 44, n: 4 }],
      near: [{ id: 'L1', cells: 4, beats: 1 }, { id: 'L2', cells: 16, beats: 4 }],
      far: 20,
      need: 0.9
    },
    tests: pages.map(page => ({ page })),
    start: { L1: { roles: '------', ways: 1 }, L2: { roles: '------', ways: 1 } },
    par: { size: 6, speed: 192 },
    solution: { L1: { roles: 'itttto', ways: 1 }, L2: { roles: 'ittioo', ways: 1 } },
    wrong: [
      { why: '两层都只能留一页', work: { L1: { roles: 'tttttt', ways: 1 }, L2: { roles: 'tttttt', ways: 1 } } },
      { why: '对错了暗号', work: { L1: { roles: '-----o', ways: 1 }, L2: { roles: '---too', ways: 1 } } },
      { why: '超过近处的容量', work: { L1: { roles: 'tttooo', ways: 1 }, L2: { roles: 'ttoooo', ways: 1 } } }
    ],
    hints: [
      '先把最常来回交替的那两页单独拿出来写。你会发现，它们的页码之间其实只有一位不一样。',
      '手边这一级缓存装不下两本完整的书。要不要一趟少取几页回来，给另一本书留出一个位置？',
      '别只盯着手边这一级。柜台那一级拿到值班表以后，必须分得清它和第二本手册。看看这两个起点差的是哪一位。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
