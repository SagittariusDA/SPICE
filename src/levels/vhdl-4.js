/* SPICE：静电纪元 — level vhdl-4: puzzle data (stage 'vhdl', task 'books'; docs/DESIGN-v19-vhdl.md §5.4). The boss of the tier.
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: one entity used twice, wired crosswise. It needs the rest of the tier: port maps, "when … else", a register with a
 * state (the lamp that stays on), everything in the same beat.
 * Par 6 / 0: one statement for what is recorded, one for the book, four for the lamp; the lamp in front of its register. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  const port = (u1, u2) => ({ f: 'port', u1, u2 });
  const cross = () => [port('BOOK2', 'BOOK1'), port('BOOK1', 'BOOK2'), port('RED1', 'RED2')];
  const gate = (y, a, op, b) => ({ f: 'gate', y, a, op, b });
  const reg = (y, d) => ({ f: 'reg', y, d });
  const log = (we) => ({ f: 'log', we });
  const when = (y, x, a, c, b, z) => ({ f: 'when', y, x, a, c, b, z });
  const write = [gate('S1', 'alm', 'or', 'who'), log('S1')];
  const lamp = [when('red', "'1'", 'mine', '/=', 'other', 'S4'), gate('S2', 'k1', 'nand', 'k2'), gate('S3', 'red', 'and', 'S2'), reg('S4', 'S3')];

  SPICE._levelDefs.push(level({
    id: 'vhdl-4', tier: 'vhdl', num: 4,
    title: '不能只信一本账',
    goal: '每次告警或身份操作，两本账在同一拍各记一页。只要一方被改，另一方当场亮红灯，一直亮到两把钥匙一起按下。',
    mode: 'stage', stage: 'vhdl', task: 'books',
    // a day, beat by beat: a alarm, w identity, b both, . neither (each with the number to record), k1 k2 kk the keys;
    // 1:0^5 before a beat: in book 1 the newest page is changed by 5; 1:back: it is put right again
    tests: [
      { name: '平常的一天', note: '告警、身份操作各记一页，闲聊不记。没人动账，灯不亮。', day: 'a3 w7 .5 b12 k1 .9 a6 k2 w1 kk .2 w14' },
      { name: '改一号账', note: '一号账被改了一页，二号当场亮灯。那页翻出去了，灯还亮着。', day: 'a3 w7 b12 1:1^9 .5 a6 w2 b8 .4 kk .1 a5' },
      { name: '改二号账', note: '换一边改，这回该一号亮灯。', day: 'w5 a9 2:0^6 .1 a4 .8 w13 b2 kk .7 w3' },
      { name: '改完又改回去', note: '只歪了一拍就改回原样，灯也不能灭。', day: 'a3 w7 1:0^1 .5 1:back .5 .2 a11 .6 kk .3 w9' },
      { name: '一把钥匙，两把钥匙', note: '一个人按钥匙，灯照亮；两个人一起按，灯才灭。', day: 'b10 a4 2:2^3 .6 w8 a1 b15 k1 k2 k1 kk .5 a7' }],
    start: { port: [port(null, null), port(null, null), port(null, null)], body: [] },
    solution: { port: cross(), body: write.concat(lamp) },
    par: { size: 6, speed: 0 },
    wrong: [
      { why: '还没接线', work: { port: [port(null, null), port(null, null), port(null, null)], body: [] }, says: '还没接' },
      { why: '两边都写一号账', work: { port: [port('BOOK2', 'BOOK2'), port('BOOK1', 'BOOK1'), port('RED1', 'RED2')], body: write.concat(lamp) }, says: '冲突撞车了' },
      { why: '自己看自己的账', work: { port: [port('BOOK1', 'BOOK2'), port('BOOK1', 'BOOK2'), port('RED1', 'RED2')], body: write.concat(lamp) }, says: 'OTHER 就是自己的账' },
      { why: '只记告警', work: { port: cross(), body: [log('alm')].concat(lamp) }, says: '一号账应为' },
      { why: '灯不记事：改回去就灭了', work: { port: cross(), body: write.concat(when('red', "'1'", 'mine', '/=', 'other', "'0'")) }, says: '自己灭掉了' },
      { why: '一把钥匙就灭灯', work: { port: cross(), body: write.concat(lamp[0], gate('S2', 'k1', 'nor', 'k2'), lamp[2], lamp[3]) }, says: '自己灭掉了' },
      { why: '没有灭灯的办法', work: { port: cross(), body: write.concat(when('red', "'1'", 'mine', '/=', 'other', 'S4'), reg('S4', 'red')) }, says: '还是亮着' },
      { why: '灯自己等自己，没有寄存器', work: { port: cross(), body: write.concat(when('red', "'1'", 'mine', '/=', 'other', 'S3'), lamp[1], lamp[2]) }, says: '没有寄存器' },
    ],
    second: [{ why: '灯接在寄存器后头：晚一拍', work: { port: cross(), body: write.concat(when('S4', "'1'", 'mine', '/=', 'other', 'S3'), lamp[1], lamp[2], reg('red', 'S4')) }, stars: 2 }],
    hints: [
      '两间账房共用同一个模块，但是接法要交叉起来：各自记自己的账，检查的时候看对方的账。要是一直跟自己对账，那永远都对得上。',
      '记一页那句话需要一个“该不该记”的条件，就是告警或身份操作。红灯有两个理由亮起来：两本账不一样，或者刚才已经亮过；“刚才”得用寄存器记着。',
      '一共六句就够了。寄存器存的是红灯状态，但两把钥匙一起按时要存 0：先用与非门检查两把钥匙，再和红灯合起来。如果想当拍就亮灯，红灯该接在寄存器前面还是后面？',
      '先顺着两根账线检查一遍：一号账房的 MINE 要和二号账房的 OTHER 接同一本账。如果一间账房读的就是自己写的，怎么改都比不出差别。',
      '把“两本账不相等”的结果直接送到红灯，不要先等时钟。两本账相等的时候，再去看上一拍存在寄存器里的灯状态，存下一拍之前记得先检查两把钥匙。',
      '让一号账房和二号账房交叉读账，由告警或身份操作触发记一页。两本账不等时立即亮红灯，相等时沿用寄存器里的记忆位；记忆位在两把钥匙同时按下时清零。'
    ],
    tutorial: [
      { text: '同一个模块用两次，两个账房各放一个。OTHER 是对方的账，MINE 是自己的账，RED 是自己的灯。', target: 'block:port', until: 'next' },
      { text: '账房内部的逻辑只需要写一遍，两边都会照着同一套规矩来做。', target: 'block:body', until: 'next' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
