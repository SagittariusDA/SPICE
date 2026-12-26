/* SPICE — fpga-2s2 · 夜班接力 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-2s2', tier: 'fpga', num: 2.2, parent: 'fpga-2', side: 2,
    title: '夜班接力',
    goal: '天暗时无人亮第 1、2 拍，有人亮第 0、3 拍。夜里灯灭，只在有人时发 RX 异或 T1 异或 T0。其余输出为 0，五秒内换完。',
    mode: 'stage', stage: 'fabric',
    chip: {
      type: 'slices',
      inputs: ['DARK', 'MOVE', 'RX'],
      beat: ['T1', 'T0'],
      cells: ['K1', 'K2', 'K3', 'K4', 'K5'],
      pins: ['LAMP', 'TX'],
      slice: 1.4,
      limit: 5,
      job: 'relay'
    },
    tests: [
      { pic: 'day', in: { DARK: 0, MOVE: 0 }, free: ['RX'], out: { LAMP: '0000' } },
      { pic: 'day', in: { DARK: 0, MOVE: 1 }, free: ['RX'], out: { LAMP: '0000' } },
      { pic: 'day', in: { DARK: 1, MOVE: 0 }, free: ['RX'], out: { LAMP: '0110' } },
      { pic: 'day', in: { DARK: 1, MOVE: 1 }, free: ['RX'], out: { LAMP: '1001' } },
      { load: true },
      { pic: 'night', in: { MOVE: 0, RX: 0 }, free: ['DARK'], out: { TX: '0000' } },
      { pic: 'night', in: { MOVE: 0, RX: 1 }, free: ['DARK'], out: { TX: '0000' } },
      { pic: 'night', in: { MOVE: 1, RX: 0 }, free: ['DARK'], out: { TX: '0110' } },
      { pic: 'night', in: { MOVE: 1, RX: 1 }, free: ['DARK'], out: { TX: '1001' } }
    ],
    start: {
      day: {
        cells: [
          { in: ['T1', 'T0'], t: '0001' },
          { in: ['MOVE', 'K1'], t: '0111' },
          { in: ['DARK', 'K2'], t: '0001' },
          { in: ['T1', 'T0'], t: '0000' },
          { in: ['T1', 'T0'], t: '0000' }
        ],
        pins: { LAMP: 'K3', TX: '' }
      },
      night: { cells: [null, null, null, null, null], pins: null }
    },
    par: { size: 4, speed: 0 },
    solution: {
      day: {
        cells: [
          { in: ['T1', 'T0'], t: '0110' },
          { in: ['MOVE', 'K1'], t: '0110' },
          { in: ['DARK', 'K2'], t: '0001' },
          { in: ['T1', 'T0'], t: '0000' },
          { in: ['T1', 'T0'], t: '0000' }
        ],
        pins: { LAMP: 'K3', TX: '' }
      },
      night: { cells: [null, { in: ['RX', 'K1'], t: '0110' }, { in: ['MOVE', 'K2'], t: '0001' }, null, null], pins: { LAMP: '', TX: 'K3' } }
    },
    wrong: [
      {
        why: '夜里没换图',
        work: {
          day: {
            cells: [
              { in: ['T1', 'T0'], t: '0110' },
              { in: ['MOVE', 'K1'], t: '0110' },
              { in: ['DARK', 'K2'], t: '0001' },
              { in: ['T1', 'T0'], t: '0000' },
              { in: ['T1', 'T0'], t: '0000' }
            ],
            pins: { LAMP: 'K3', TX: '' }
          },
          night: { cells: [null, null, null, null, null], pins: null }
        }
      },
      {
        why: '只把灯线拨到发射口',
        work: {
          day: {
            cells: [
              { in: ['T1', 'T0'], t: '0110' },
              { in: ['MOVE', 'K1'], t: '0110' },
              { in: ['DARK', 'K2'], t: '0001' },
              { in: ['T1', 'T0'], t: '0000' },
              { in: ['T1', 'T0'], t: '0000' }
            ],
            pins: { LAMP: 'K3', TX: '' }
          },
          night: { cells: [null, null, null, null, null], pins: { LAMP: '', TX: 'K3' } }
        }
      }
    ],
    hints: [
      '拿无人时的四拍和 T1、T0 的变化对照。哪个结果恰好在中间两拍亮？',
      '托住白天那串节拍。有人和没人时，哪几拍的值发生了变化？',
      '两张图都用得上的片，夜里可以不用重写。还要给改动出口留一份时间。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
