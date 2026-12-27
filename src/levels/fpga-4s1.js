/* SPICE — fpga-4s1 · 半满的一车 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-4s1', tier: 'fpga', num: 4.1, parent: 'fpga-4', side: 1,
    title: '半满的一车',
    goal: '六节各充到 10 格，缓冲最多 4 格，三号板首拍不能用。八拍内保护闸最多跳 8 下，同板换挡也要留出余量。',
    mode: 'stage', stage: 'storm',
    storm: {
      type: 'boards',
      beats: 8,
      wide: 4,
      gap: 1,
      cap: 4,
      clicks: 8,
      boards: [{ id: 'P1', from: 0, cells: ['B1', 'B2'] }, { id: 'P2', from: 0, cells: ['B3', 'B4'] }, { id: 'P3', from: 1, cells: ['B5', 'B6'] }],
      cells: [
        { id: 'B1', size: 10, has: 6 },
        { id: 'B2', size: 10, has: 6 },
        { id: 'B3', size: 10, has: 8 },
        { id: 'B4', size: 10, has: 6 },
        { id: 'B5', size: 10, has: 6 },
        { id: 'B6', size: 10, has: 8 }
      ]
    },
    tests: [{ come: 5 }, { come: 2 }, { come: 2 }, { come: 2 }, { come: 3 }, { come: 2 }, { come: 3 }, { come: 1 }],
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
    par: { size: 6, speed: 3 },
    solution: {
      cells: [
        [4, 0, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 4, 0, 0, 0, 0],
        [0, 2, 0, 0, 0, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 4, 0],
        [0, 0, 0, 0, 4, 0, 0, 0],
        [0, 0, 0, 0, 0, 0, 0, 2]
      ]
    },
    wrong: [
      {
        why: '早到的电无处放',
        work: {
          cells: [
            [0, 0, 0, 0, 0, 4, 0, 0],
            [0, 0, 0, 4, 0, 0, 0, 0],
            [0, 2, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 4, 0],
            [0, 0, 0, 0, 4, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 2]
          ]
        }
      },
      {
        why: '同一块板过载',
        work: {
          cells: [
            [4, 0, 0, 0, 0, 0, 0, 0],
            [4, 0, 0, 0, 0, 0, 0, 0],
            [0, 2, 0, 0, 0, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 4, 0],
            [0, 0, 0, 0, 4, 0, 0, 0],
            [0, 0, 0, 0, 0, 0, 0, 2]
          ]
        }
      }
    ],
    hints: [
      '先写下每一节电池还差几格电。对照单拍能充的上限看一看，有哪些电池可以一口气充完？',
      '可以先排好几笔 4 格的大单，再拿小单去填剩下的空缝。哪一拍来电少了，就往前找一找有没有存下的电。',
      '从第一拍开始逐行算清楚缓冲余额。要是哪一行超过了 4，就把后面那一笔往前挪，别只凭最后的总数来判断。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
