/* SPICE — vhdl-4s2 · 两边都响就另记 */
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
    { f: 'gate', a: 'alm', b: 'who', op: 'xor', y: 'S1' },
    { f: 'log', we: 'S1' },
    { f: 'when', y: 'red', x: "'1'", a: 'mine', c: '/=', b: 'other', z: 'S4' },
    { f: 'gate', y: 'S2', a: 'k1', op: 'nand', b: 'k2' },
    { f: 'gate', y: 'S3', a: 'red', op: 'and', b: 'S2' },
    { f: 'reg', y: 'S4', d: 'S3' }
  ];
  SPICE._levelDefs.push(level({
    id: 'vhdl-4s2', tier: 'vhdl', num: 4.2, parent: 'vhdl-4', side: 2,
    title: '两边都响就另记',
    goal: 'ALM、WHO 恰有一个为 1 才记账。两账有差异就亮红灯并保持，只在双钥匙同时到位的那一拍才清灯。',
    mode: 'stage', stage: 'vhdl',
    task: 'books',
    record: 'single',
    tests: [
      { name: '钥匙轮流来', note: '两把钥匙不在同一拍，灯还得亮。', day: 'a3 w9 .7 1:0^3 w2 a5 a1 a8 k1 k2 .1 kk .3' },
      { name: '倒回原页', note: '第二本账改了一页，下一拍又改回去。', day: 'w4 a6 .5 2:1^5 .0 2:back .1 k2 k1 kk .8' },
      { name: '两种事撞上了', note: '同拍有告警和身份操作，随后检查三页。', day: 'a1 w3 b8 .7 w2 a4 .6' },
      { name: '老账翻完', note: '新页盖过了被改的那一页，仍须等双钥匙。', day: 'w2 a3 .8 2:2^8 a5 a8 a7 .1 k2 kk .8' }
    ],
    start: {
      port: port,
      body: [
        { f: 'gate', a: 'alm', b: 'who', op: 'or', y: 'S1' },
        { f: 'log', we: 'S1' },
        { f: 'when', y: 'red', x: "'1'", a: 'mine', c: '/=', b: 'other', z: "'0'" }
      ]
    },
    par: { size: 6, speed: 0 },
    solution: { port: port, body: body },
    wrong: [
      { why: '两样同来仍记账', work: { port: port, body: [{ ...body[0], op: 'or' }, ...body.slice(1)] } },
      { why: '没有锁住红灯', work: { port: port, body: [...body.slice(0, 2), { ...body[2], z: "'0'" }] } }
    ],
    hints: [
      '先给记账许可列一张四行的真值表。两种信号同一拍都来的那一行，是最容易填错的地方。',
      '比较的结果只管得着当前这一拍，但红灯必须记得以前发生过的事。找一处地方，把这一拍的信息留给下一拍。',
      '分别试一试单把钥匙、两把钥匙轮流来，以及两把钥匙同时来。在这三种情况下，送到下一拍的灯应该一样吗？'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
