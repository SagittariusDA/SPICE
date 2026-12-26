/* SPICE — fpga-3s1 · 隔空两响 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-3s1', tier: 'fpga', num: 3.1, parent: 'fpga-3', side: 1,
    title: '隔空两响',
    goal: '照十条波形接住两阵短雷。中间没雷时别一直开，两阵的电荷也不能全塞进一只容量 32 的电容。',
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
      pins: [{ id: 'G1', line: 0 }, { id: 'G2', line: 0 }, { id: 'G3', line: 1 }, { id: 'G4', line: 2 }]
    },
    tests: [
      { name: 'far', at: 5, wave: [6, 6, 6, 0, 0, 0, 0, 0, 6, 6, 6] },
      { name: 'far', at: 5, wave: [4, 6, 4, 0, 0, 0, 0, 0, 4, 6, 4] },
      { name: 'mid', at: 5, wave: [6, 6, 2, 0, 0, 0, 0, 0, 6, 6, 6] },
      { name: 'mid', at: 5, wave: [6, 6, 6, 0, 0, 0, 0, 0, 2, 6, 6] },
      { name: 'near', at: 5, wave: [6, 6, 4, 0, 0, 0, 0, 0, 6, 2, 6] },
      { name: 'near', at: 5, wave: [6, 6, 6, 0, 0, 0, 0, 0, 4, 6, 2] },
      { name: 'long', at: 5, wave: [4, 4, 4, 0, 0, 0, 0, 0, 6, 6, 6] },
      { name: 'long', at: 5, wave: [6, 4, 6, 0, 0, 0, 0, 0, 4, 6, 6] },
      { name: 'twice', at: 5, wave: [6, 4, 4, 0, 0, 0, 0, 0, 6, 6, 6] },
      { name: 'twice', at: 5, wave: [4, 6, 6, 0, 0, 0, 0, 0, 6, 6, 4] }
    ],
    start: { pins: [{ on: '000000', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }] },
    par: { size: 0, speed: 18 },
    solution: { pins: [{ on: '010000', delay: 0 }, { on: '000100', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }] },
    wrong: [
      { why: '一只电容接两次', work: { pins: [{ on: '010100', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }] } },
      { why: '没雷时一直开', work: { pins: [{ on: '011000', delay: 0 }, { on: '000100', delay: 0 }, { on: '000000', delay: 0 }, { on: '000000', delay: 0 }] } }
    ],
    hints: [
      '先看两阵雷之间的空白。把同一只开关从头开到尾，会多开多久？',
      '每拍命令占 4 ns，开关还要 1 ns 才接通。把真实接通的三小格对准第一阵。',
      '用电荷最多的那张纸核对。就算中途关一次，已经接住的电荷也不会自动消失。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
