/* SPICE — vhdl-4s1 · 只听警铃 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const port = [
    { f: 'port', u1: 'BOOK2', u2: 'BOOK1' },
    { f: 'port', u1: 'BOOK1', u2: 'BOOK2' },
    { f: 'port', u1: 'RED1', u2: 'RED2' }
  ];
  const body = [
    { f: 'log', we: 'alm' },
    { f: 'when', y: 'red', x: "'1'", a: 'mine', c: '/=', b: 'other', z: 'S4' },
    { f: 'gate', y: 'S2', a: 'k1', op: 'nand', b: 'k2' },
    { f: 'gate', y: 'S3', a: 'red', op: 'and', b: 'S2' },
    { f: 'reg', y: 'S4', d: 'S3' }
  ];
  SPICE._levelDefs.push(level({
    id: 'vhdl-4s1', tier: 'vhdl', num: 4.1, parent: 'vhdl-4', side: 1,
    title: '只听警铃',
    goal: '只有 ALM 为 1 时两边都记一页。两账不一致就亮红灯并保持，哪怕改回原样也得等双钥匙同拍才清掉。',
    mode: 'stage', stage: 'vhdl',
    task: 'books',
    record: 'alarm',
    tests: [
      { name: '钥匙轮流来', note: '两把钥匙不在同一拍，灯还得亮。', day: 'a3 w9 .7 1:0^3 w2 a5 a1 a8 k1 k2 .1 kk .3' },
      { name: '倒回原页', note: '第二本账改了一页，下一拍又改回去。', day: 'w4 a6 .5 2:1^5 .0 2:back .1 k2 k1 kk .8' },
      { name: '两种事撞上了', note: '同拍有告警和身份操作，随后检查三页。', day: 'a1 w3 b8 .7 w2 a4 .6' },
      { name: '老账翻完', note: '新页盖过了被改的那一页，仍须等双钥匙。', day: 'w2 a3 .8 2:2^8 a5 a8 a7 .1 k2 kk .8' }
    ],
    start: {
      port: [{ f: 'port', u1: null, u2: null }, { f: 'port', u1: 'BOOK1', u2: 'BOOK2' }, { f: 'port', u1: 'RED1', u2: 'RED2' }],
      body: [
        { f: 'log', we: 'who' },
        { f: 'when', y: 'red', x: "'1'", a: 'mine', c: '/=', b: 'other', z: 'S4' },
        { f: 'gate', y: 'S2', a: 'k1', op: 'nand', b: 'k2' },
        { f: 'gate', y: 'S3', a: 'red', op: 'and', b: 'S2' },
        { f: 'reg', y: 'S4', d: 'S3' }
      ]
    },
    par: { size: 5, speed: 0 },
    solution: { port: port, body: body },
    wrong: [
      { why: '比较的是自己', work: { port: [port[1], port[1], port[2]], body: body } },
      { why: '工牌也记进账里', work: { port: port, body: [{ f: 'gate', a: 'alm', b: 'who', op: 'or', y: 'S1' }, { f: 'log', we: 'S1' }, ...body.slice(1)] } }
    ],
    hints: [
      '先用工牌单独刷一拍。要是页码动了，记账的开关听错了人。',
      '每本账都得能看见另一本。先认清谁在写这条线，再检查谁在读它。',
      '把改过的页恢复，看看红灯是否也跟着灭了。要留下的是上一拍的报警状态。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
