/* SPICE — mc-2s1 · 按本取书 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const pages = [
    0, 1, 2, 3, 8, 9, 10, 11, 24, 25, 26, 27,
    0, 1, 2, 3, 8, 9, 10, 11, 24, 25, 26, 27,
    0, 1, 2, 3, 8, 9, 10, 11, 24, 25, 26, 27,
    0, 1, 2, 3, 8, 9, 10, 11, 24, 25, 26, 27
  ];
  SPICE._levelDefs.push(level({
    id: 'mc-2s1', tier: 'mc', num: 2.1, parent: 'mc-2', side: 1,
    title: '按本取书',
    goal: '三本手册各四页，分别从第 0、8、24 页开始。分配页码位，读对全部页面，且至少九成不用跑仓库。',
    mode: 'stage', stage: 'lanes',
    machine: 'cache',
    cache: {
      bits: 6,
      tables: [{ id: 'freq', first: 0, n: 4 }, { id: 'cell', first: 8, n: 4 }, { id: 'duty', first: 24, n: 4 }],
      near: [{ id: 'L1', cells: 4, beats: 1 }, { id: 'L2', cells: 16, beats: 4 }],
      far: 20,
      need: 0.9
    },
    tests: pages.map(page => ({ page })),
    start: { L1: { roles: '------', ways: 1 }, L2: { roles: '------', ways: 1 } },
    par: { size: 6, speed: 132 },
    solution: { L1: { roles: 'ttttoo', ways: 1 }, L2: { roles: 'tiitoo', ways: 1 } },
    wrong: [
      { why: '两层都只能留一页', work: { L1: { roles: 'tttttt', ways: 1 }, L2: { roles: 'tttttt', ways: 1 } } },
      { why: '对错了暗号', work: { L1: { roles: '-----o', ways: 1 }, L2: { roles: '---too', ways: 1 } } },
      { why: '超过近处的容量', work: { L1: { roles: 'tttooo', ways: 1 }, L2: { roles: 'ttoooo', ways: 1 } } }
    ],
    hints: [
      '把第一页和紧挨着它的后三页都写成二进制。看一看，同一本书里变来变去的是哪几位？',
      '如果一趟就把相邻的几页一起取回来，下一次翻页就会近很多。再看看第二本来的时候，第一本被挤到了哪里？',
      '这三本书的起始页码并不是每一位都不一样。柜台缓存用来挑行的那几位，必须能把这三个起点区分开。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
