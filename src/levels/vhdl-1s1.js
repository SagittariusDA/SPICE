/* SPICE — vhdl-1s1 · 零号也是人 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const port = [
    { f: 'port', n: 'RST', m: 'in', w: 1, b1: 'RST', b2: 'CLR', b3: 'BTN' },
    { f: 'port', n: 'CODE', m: 'in', w: 4, b1: 'CODE', b2: 'RX', b3: 'BUSNO' },
    { f: 'port', n: 'KEY', m: 'in', w: 4, b1: 'KEY', b2: 'ID', b3: 'STOPID' },
    { f: 'port', n: 'GO', m: 'out', w: 1, b1: 'GO', b2: 'OK', b3: 'LAMP' }
  ];
  const body = [
    { f: 'when', y: 'go', x: "'1'", a: 'code', c: '=', b: 'key', z: 'rst' }
  ];
  SPICE._levelDefs.push(level({
    id: 'vhdl-1s1', tier: 'vhdl', num: 1.1, parent: 'vhdl-1', side: 1,
    title: '零号也是人',
    goal: '三块板共用同一个接口。按着复位，或者 CODE 和 KEY 相等时 GO 亮，其余熄灭。0 号和别的编号一样处理。',
    mode: 'stage', stage: 'vhdl',
    task: 'socket',
    lamp: 'badge',
    names: ['RST', 'CODE', 'KEY', 'GO', 'CLR', 'ID'],
    boards: [
      {
        id: 'SHOP',
        name: '雨棚',
        key: 0,
        pins: [
          { n: 'RST', io: 'in', w: 1, r: 'rst', what: '复位按钮' },
          { n: 'CODE', io: 'in', w: 4, r: 'code', what: '接收的编号' },
          { n: 'KEY', io: 'in', w: 4, r: 'key', what: '本地拨码' },
          { n: 'GO', io: 'out', w: 1, r: 'go', what: '对号灯' }
        ]
      },
      {
        id: 'CLUB',
        name: '堤岸',
        key: 6,
        pins: [
          { n: 'RX', io: 'in', w: 4, r: 'code', what: '接收的编号' },
          { n: 'ID', io: 'in', w: 4, r: 'key', what: '本地拨码' },
          { n: 'OK', io: 'out', w: 1, r: 'go', what: '对号灯' },
          { n: 'CLR', io: 'in', w: 1, r: 'rst', what: '复位按钮' }
        ]
      },
      {
        id: 'STORE',
        name: '末站',
        key: 9,
        pins: [
          { n: 'LAMP', io: 'out', w: 1, r: 'go', what: '对号灯' },
          { n: 'STOPID', io: 'in', w: 4, r: 'key', what: '本地拨码' },
          { n: 'BUSNO', io: 'in', w: 4, r: 'code', what: '接收的编号' },
          { n: 'BTN', io: 'in', w: 1, r: 'rst', what: '复位按钮' }
        ]
      }
    ],
    tests: [
      { board: 0, rst: 0, code: 0 },
      { board: 0, rst: 0, code: 0 },
      { board: 0, rst: 0, code: 15 },
      { board: 0, rst: 0, code: 3 },
      { board: 0, rst: 1, code: 6 },
      { board: 1, rst: 0, code: 0 },
      { board: 1, rst: 0, code: 6 },
      { board: 1, rst: 0, code: 15 },
      { board: 1, rst: 0, code: 5 },
      { board: 1, rst: 1, code: 6 },
      { board: 2, rst: 0, code: 0 },
      { board: 2, rst: 0, code: 9 },
      { board: 2, rst: 0, code: 15 },
      { board: 2, rst: 0, code: 10 },
      { board: 2, rst: 1, code: 6 }
    ],
    start: {
      port: [
        { f: 'port', n: 'RST', m: 'in', w: 1, b1: 'RST', b2: 'CLR', b3: null },
        { f: 'port', n: 'CODE', m: 'in', w: 4, b1: 'CODE', b2: 'RX', b3: null },
        { f: 'port', n: 'KEY', m: 'in', w: 4, b1: 'KEY', b2: 'ID', b3: null },
        { f: 'port', n: 'GO', m: 'in', w: 1, b1: 'GO', b2: 'OK', b3: null }
      ],
      body: []
    },
    par: { size: 1, speed: 10 },
    solution: { port: port, body: body },
    wrong: [
      { why: '灯和复位脚装反了', work: { port: port.map((p, i) => i === 0 || i === 3 ? { ...p, b3: port[3 - i].b3 } : p), body: body } },
      { why: '漏掉复位的作用', work: { port: port, body: [{ f: 'when', y: 'go', x: "'1'", a: 'code', c: '=', b: 'key', z: "'0'" }] } }
    ],
    hints: [
      '先从指示灯 GO 往回找。它是板子专门输出给外面看的信号，想一想它的端口方向该朝哪边？',
      '这里有两排信号线看起来一样宽。看各块板的脚注来辨认一下，哪一排负责接收车号，哪一排存着站号。',
      '单独测试一下 0 号车遇到 6 号站的情况。除非正按着复位，否则 GO 不应该亮起来。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
