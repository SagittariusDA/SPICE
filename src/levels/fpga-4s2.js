/* SPICE — fpga-4s2 · 最后一节是空的 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-4s2', tier: 'fpga', num: 4.2, parent: 'fpga-4', side: 2,
    title: '最后一节是空的',
    goal: '三号板头两拍不能用，B6 前两次各最多充 1 格。八拍后六节都得 10 格，缓冲最多 4 格，保护闸最多跳 16 下。',
    mode: 'stage', stage: 'storm',
    storm: {
      type: 'boards',
      beats: 8,
      wide: 4,
      gap: 1,
      cap: 4,
      clicks: 16,
      boards: [{ id: 'P1', from: 0, cells: ['B1', 'B2'] }, { id: 'P2', from: 0, cells: ['B3', 'B4'] }, { id: 'P3', from: 2, cells: ['B5', 'B6'] }],
      cells: [
        { id: 'B1', size: 10, has: 2 },
        { id: 'B2', size: 10, has: 4 },
        { id: 'B3', size: 10, has: 5 },
        { id: 'B4', size: 10, has: 1 },
        { id: 'B5', size: 10, has: 3 },
        { id: 'B6', size: 10, has: 0, sips: 2 }
      ]
    },
    tests: [{ come: 10 }, { come: 3 }, { come: 9 }, { come: 3 }, { come: 8 }, { come: 5 }, { come: 3 }, { come: 4 }],
    start: {
      cells: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ]
    },
    par: { size: 15, speed: 3 },
    solution: {
      cells: [
        [4, 0, 4, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 4, 0, 2, 0],
        [4, 0, 0, 0, 1, 0, 0, 0],
        [0, 4, 4, 0, 0, 0, 0, 1],
        [0, 0, 0, 4, 0, 0, 3, 0],
        [0, 0, 1, 0, 1, 4, 0, 4]
      ]
    },
    wrong: [
      {
        why: '趁改写时偷充',
        work: {
          cells: [
            [4, 0, 4, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 4, 0, 2, 0],
            [4, 0, 0, 0, 1, 0, 0, 0],
            [0, 4, 4, 0, 0, 0, 0, 1],
            [0, 0, 0, 4, 0, 0, 3, 0],
            [1, 0, 0, 0, 1, 4, 0, 4]
          ]
        }
      },
      {
        why: '第一口就喂两格',
        work: {
          cells: [
            [4, 0, 4, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 4, 0, 2, 0],
            [4, 0, 0, 0, 1, 0, 0, 0],
            [0, 4, 4, 0, 0, 0, 0, 1],
            [0, 0, 0, 4, 0, 0, 3, 0],
            [0, 0, 0, 0, 2, 4, 0, 4]
          ]
        }
      }
    ],
    hints: [
      '先把三号板还不能用的那两拍划掉，再算一算 B6 至少需要占掉几拍才能充满。',
      '同一块板同时充两节电池时要留一格换挡。检查一下三号板还能给 B5 留出多少整拍。',
      '第一拍送来的电，比两块板加起来能吃掉的还要多。把多出来的部分先记进缓冲里，再去配第二、三拍的数。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
