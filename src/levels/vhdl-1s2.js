/* SPICE — vhdl-1s2 · 只报错车 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const port = [
    { f: 'port', n: 'RST', m: 'in', w: 1, b1: 'RST', b2: 'CLR', b3: 'RESET' },
    { f: 'port', n: 'CODE', m: 'in', w: 4, b1: 'CODE', b2: 'TRAM', b3: 'ARR' },
    { f: 'port', n: 'KEY', m: 'in', w: 4, b1: 'KEY', b2: 'BERTH', b3: 'LOCAL' },
    { f: 'port', n: 'GO', m: 'out', w: 1, b1: 'GO', b2: 'ERR', b3: 'WARN' }
  ];
  const body = [
    { f: 'when', y: 'S2', x: "'0'", a: 'code', c: '=', b: 'key', z: "'1'" },
    { f: 'when', y: 'S1', x: "'0'", a: 'code', c: '=', b: '"0000"', z: 'S2' },
    { f: 'when', y: 'go', x: "'0'", a: 'rst', c: '=', b: "'1'", z: 'S1' }
  ];
  SPICE._levelDefs.push(level({
    id: 'vhdl-1s2', tier: 'vhdl', num: 1.2, parent: 'vhdl-1', side: 2,
    title: '只报错车',
    goal: '三块板的 GO 都改作警示灯。CODE 为 0 表示空站，只有收到非零的错误车号才亮；复位时必须灭。',
    mode: 'stage', stage: 'vhdl',
    task: 'socket',
    lamp: 'warn',
    names: ['RST', 'CODE', 'KEY', 'GO', 'CLR', 'ID'],
    boards: [
      {
        id: 'SHOP',
        name: '东线',
        key: 2,
        pins: [
          { n: 'RST', io: 'in', w: 1, r: 'rst', what: '复位按钮' },
          { n: 'CODE', io: 'in', w: 4, r: 'code', what: '接收的编号' },
          { n: 'KEY', io: 'in', w: 4, r: 'key', what: '本地拨码' },
          { n: 'GO', io: 'out', w: 1, r: 'go', what: '警示灯' }
        ]
      },
      {
        id: 'CLUB',
        name: '西线',
        key: 7,
        pins: [
          { n: 'BERTH', io: 'in', w: 4, r: 'key', what: '本地拨码' },
          { n: 'ERR', io: 'out', w: 1, r: 'go', what: '警示灯' },
          { n: 'CLR', io: 'in', w: 1, r: 'rst', what: '复位按钮' },
          { n: 'TRAM', io: 'in', w: 4, r: 'code', what: '接收的编号' }
        ]
      },
      {
        id: 'STORE',
        name: '站库',
        key: 12,
        pins: [
          { n: 'ARR', io: 'in', w: 4, r: 'code', what: '接收的编号' },
          { n: 'RESET', io: 'in', w: 1, r: 'rst', what: '复位按钮' },
          { n: 'WARN', io: 'out', w: 1, r: 'go', what: '警示灯' },
          { n: 'LOCAL', io: 'in', w: 4, r: 'key', what: '本地拨码' }
        ]
      }
    ],
    tests: [
      { board: 0, rst: 0, code: 0 },
      { board: 0, rst: 0, code: 2 },
      { board: 0, rst: 0, code: 15 },
      { board: 0, rst: 0, code: 1 },
      { board: 0, rst: 1, code: 6 },
      { board: 1, rst: 0, code: 0 },
      { board: 1, rst: 0, code: 7 },
      { board: 1, rst: 0, code: 15 },
      { board: 1, rst: 0, code: 4 },
      { board: 1, rst: 1, code: 6 },
      { board: 2, rst: 0, code: 0 },
      { board: 2, rst: 0, code: 12 },
      { board: 2, rst: 0, code: 15 },
      { board: 2, rst: 0, code: 15 },
      { board: 2, rst: 1, code: 6 }
    ],
    start: {
      port: [
        { f: 'port', n: 'RST', m: 'in', w: 1, b1: 'RST', b2: null, b3: 'RESET' },
        { f: 'port', n: 'CODE', m: 'in', w: 4, b1: 'CODE', b2: null, b3: null },
        { f: 'port', n: 'KEY', m: 'in', w: 4, b1: 'KEY', b2: null, b3: null },
        { f: 'port', n: 'GO', m: 'out', w: 1, b1: 'GO', b2: null, b3: 'WARN' }
      ],
      body: [{ f: 'when', y: 'S1', x: "'0'", a: 'code', c: '=', b: 'key', z: "'1'" }]
    },
    par: { size: 3, speed: 13 },
    solution: { port: port, body: body },
    wrong: [
      { why: '接收和拨码的两排线在第三块板上反了', work: { port: port.map((p, i) => i === 1 || i === 2 ? { ...p, b3: port[3 - i].b3 } : p), body: body } },
      {
        why: '漏掉复位的作用',
        work: {
          port: port,
          body: [
            { f: 'when', y: 'S2', x: "'0'", a: 'code', c: '=', b: 'key', z: "'1'" },
            { f: 'when', y: 'S1', x: "'0'", a: 'code', c: '=', b: '"0000"', z: 'S2' },
            { f: 'when', y: 'go', x: 'S1', a: 'rst', c: '=', b: "'1'", z: 'S1' }
          ]
        }
      }
    ],
    hints: [
      '先想象这盏红灯已经亮起来了。对照条件看一看，现在有哪几件事可以让它熄灭？',
      '车号和站号的线宽一模一样，就算不小心接反了，判断相等那一步也照样能过。不过空站那一项检查还能过吗？',
      '你可以把判断条件拆开来写。先留住相等比较的结果，再让空站和复位各自有机会把红灯压灭。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
