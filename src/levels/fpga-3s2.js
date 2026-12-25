/* SPICE — fpga-3s2 · 雷头比尾巴重 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-3s2', tier: 'fpga', num: 3.2, parent: 'fpga-3', side: 2,
    title: '雷头比尾巴重',
    goal: '排四路开关，用同一张时序表接住十种前重后轻的波形。每只最多装 32，交接重叠不超过 1 ns，空开不超过 2 ns。',
    mode: 'stage', stage: 'storm',
    storm: {
      type: 'gates',
      beats: 6,
      ns: 4,
      delays: 4,
      lag: 1,
      idle: 2,
      both: 1,
      cap: 32,
      pins: [{ id: 'G1', line: 0 }, { id: 'G2', line: 2 }, { id: 'G3', line: 1 }, { id: 'G4', line: 1 }]
    },
    tests: [
      { name: 'far', at: 5, wave: [10, 10, 8, 10, 10, 10, 10, 10, 10, 4, 4, 4, 4, 4, 4, 4] },
      { name: 'far', at: 6, wave: [10, 10, 8, 10, 10, 10, 10, 10, 4, 4, 4, 4, 4, 4, 4] },
      { name: 'mid', at: 5, wave: [10, 10, 10, 10, 8, 10, 10, 10, 10, 4, 4, 4, 4, 4, 4] },
      { name: 'mid', at: 5, wave: [10, 10, 10, 10, 10, 8, 10, 10, 10, 4, 4, 4, 4, 4, 4, 4] },
      { name: 'near', at: 6, wave: [10, 10, 10, 10, 10, 8, 10, 10, 4, 4, 4, 4, 4, 4, 4] },
      { name: 'near', at: 5, wave: [10, 10, 10, 10, 10, 10, 10, 8, 10, 4, 4, 4, 4, 4, 4] },
      { name: 'long', at: 5, wave: [10, 10, 10, 10, 10, 10, 10, 10, 8, 4, 4, 4, 4, 4, 4, 4] },
      { name: 'long', at: 6, wave: [10, 10, 10, 10, 10, 10, 10, 10, 2, 4, 4, 4, 4, 4, 4] },
      { name: 'twice', at: 5, wave: [10, 10, 10, 10, 10, 10, 10, 10, 10, 4, 2, 4, 4, 4, 4] },
      { name: 'twice', at: 5, wave: [10, 10, 10, 10, 10, 10, 10, 10, 10, 4, 4, 2, 4, 4, 4, 4] }
    ],
    start: { pins: [{ on: '010000', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }] },
    par: { size: 2, speed: 30 },
    solution: { pins: [{ on: '010000', delay: 0 }, { on: '010000', delay: 1 }, { on: '001000', delay: 1 }, { on: '000110', delay: 0 }] },
    wrong: [
      {
        why: '只按四纳秒整数拍排',
        work: { pins: [{ on: '010000', delay: 0 }, { on: '010000', delay: 0 }, { on: '001000', delay: 0 }, { on: '000110', delay: 0 }] }
      },
      { why: '末路关早了一拍', work: { pins: [{ on: '010000', delay: 0 }, { on: '010000', delay: 1 }, { on: '001000', delay: 1 }, { on: '000100', delay: 0 }] } }
    ],
    hints: [
      '盯住开头最陡的那一阵。每小格有 10，一只空电容能独自扛几格？',
      '接棒的时刻要算进线长和接通时间。整拍挪过去太晚，就试着提前下命令再调细延迟。',
      '尾段的电小，同一路可以接得更久。别忘了连着两拍都开，第二拍不会重新等接通。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
