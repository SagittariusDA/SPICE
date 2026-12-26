/* SPICE — fpga-2s1 · 台阶亮两下 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-2s1', tier: 'fpga', num: 2.1, parent: 'fpga-2', side: 1,
    title: '台阶亮两下',
    goal: '白天模式只在天暗且有人时亮第 1、3 拍。夜里灯灭，没人时 TX = RX 异或 T0。其余输出为 0。五秒内换完。',
    mode: 'stage', stage: 'fabric',
    chip: {
      type: 'slices',
      inputs: ['DARK', 'MOVE', 'RX'],
      beat: ['T1', 'T0'],
      cells: ['K1', 'K2', 'K3', 'K4', 'K5'],
      pins: ['LAMP', 'TX'],
      slice: 1.4,
      limit: 5,
      job: 'steps'
    },
    tests: [
      { pic: 'day', in: { DARK: 0, MOVE: 0 }, free: ['RX'], out: { LAMP: '0000' } },
      { pic: 'day', in: { DARK: 0, MOVE: 1 }, free: ['RX'], out: { LAMP: '0000' } },
      { pic: 'day', in: { DARK: 1, MOVE: 0 }, free: ['RX'], out: { LAMP: '0000' } },
      { pic: 'day', in: { DARK: 1, MOVE: 1 }, free: ['RX'], out: { LAMP: '0101' } },
      { load: true },
      { pic: 'night', in: { MOVE: 0, RX: 0 }, free: ['DARK'], out: { TX: '0101' } },
      { pic: 'night', in: { MOVE: 0, RX: 1 }, free: ['DARK'], out: { TX: '1010' } },
      { pic: 'night', in: { MOVE: 1, RX: 0 }, free: ['DARK'], out: { TX: '0000' } },
      { pic: 'night', in: { MOVE: 1, RX: 1 }, free: ['DARK'], out: { TX: '0000' } }
    ],
    start: {
      day: {
        cells: [
          { in: ['MOVE', 'T0'], t: '0111' },
          { in: ['DARK', 'K1'], t: '0001' },
          { in: ['T1', 'T0'], t: '0000' },
          { in: ['T1', 'T0'], t: '0000' },
          { in: ['T1', 'T0'], t: '0000' }
        ],
        pins: { LAMP: 'K2', TX: '' }
      },
      night: { cells: [null, null, null, null, null], pins: null }
    },
    par: { size: 9, speed: 5 },
    solution: {
      day: {
        cells: [
          { in: ['MOVE', 'T0'], t: '0001' },
          { in: ['DARK', 'K1'], t: '0001' },
          { in: ['T1', 'T0'], t: '0000' },
          { in: ['T1', 'T0'], t: '0000' },
          { in: ['T1', 'T0'], t: '0000' }
        ],
        pins: { LAMP: 'K2', TX: '' }
      },
      night: { cells: [{ in: ['RX', 'T0'], t: '0110' }, { in: ['MOVE', 'K1'], t: '0100' }, null, null, null], pins: { LAMP: '', TX: 'K2' } }
    },
    wrong: [
      {
        why: '夜里没换图',
        work: {
          day: {
            cells: [
              { in: ['MOVE', 'T0'], t: '0001' },
              { in: ['DARK', 'K1'], t: '0001' },
              { in: ['T1', 'T0'], t: '0000' },
              { in: ['T1', 'T0'], t: '0000' },
              { in: ['T1', 'T0'], t: '0000' }
            ],
            pins: { LAMP: 'K2', TX: '' }
          },
          night: { cells: [null, null, null, null, null], pins: null }
        }
      },
      {
        why: '只把灯线拨到发射口',
        work: {
          day: {
            cells: [
              { in: ['MOVE', 'T0'], t: '0001' },
              { in: ['DARK', 'K1'], t: '0001' },
              { in: ['T1', 'T0'], t: '0000' },
              { in: ['T1', 'T0'], t: '0000' },
              { in: ['T1', 'T0'], t: '0000' }
            ],
            pins: { LAMP: 'K2', TX: '' }
          },
          night: { cells: [null, null, null, null, null], pins: { LAMP: '', TX: 'K2' } }
        }
      }
    ],
    hints: [
      '四拍从 0 数。把第 1 和第 3 拍的两位拍号并排看。',
      '先调好白天，拿有人但天亮的情形查一次。夜里则要让人一来，发射就停。',
      '没用过的小片不一定要清空。看看换图清单，连出口算在内，五秒够你重写几片？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
