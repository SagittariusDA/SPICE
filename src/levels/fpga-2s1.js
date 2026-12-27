/* SPICE — fpga-2s1 · 台阶亮两下 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;

  SPICE._levelDefs.push(level({
    id: 'fpga-2s1', tier: 'fpga', num: 2.1, parent: 'fpga-2', side: 1,
    title: '台阶亮两下',
    goal: '白天只在天暗且有人时亮第 1、3 拍。夜里灯灭，无人时 TX = RX 异或 T0，其余输出为 0。五秒内换完。',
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
      '四拍从 0 开始数。试着把第 1 拍和第 3 拍对应的两位拍号并排放在一起看看。',
      '先调好白天的配置，记得拿“有人经过、但天还是亮着”的情况测一次。到了夜里，只要有人一来就得停下发射。',
      '用不上的小片不一定非要清空。看看换图清单，连改动出口算在一起，五秒钟时间最多够你重写几片？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
