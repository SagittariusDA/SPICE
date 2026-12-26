/* SPICE：静电纪元 — level vhdl-1: puzzle data (stage 'vhdl', task 'socket'; docs/DESIGN-v19-vhdl.md §5.1).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: the entity (names, directions, widths) is fixed first, then the inside; one module, three boards, three port maps.
 * Par 2 / 10: "nobody speaks" is a slow comparison (4 wires), "codes equal" a slower one: the slower one goes last. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // a board's pins as its owner named them: n the name in VHDL, t what is written on the board, r what it really is
  const pin = (n, io, w, r, what, t) => ({ n, io, w, r, what, t });
  const boards = [
    { id: 'SHOP', name: '修理铺', key: 10, pins: [pin('RST', 'in', 1, 'rst', '按钮'), pin('CODE', 'in', 4, 'code', '天线'), pin('KEY', 'in', 4, 'key', '拨码开关'), pin('GO', 'out', 1, 'go', '灯')] },
    { id: 'CLUB', name: '接地会', key: 6, pins: [pin('RX', 'in', 4, 'code', '天线'), pin('CLR', 'in', 1, 'rst', '按钮'), pin('OK', 'out', 1, 'go', '灯'), pin('ID', 'in', 4, 'key', '拨码开关')] },
    { id: 'STORE', name: '电池铺', key: 3, pins: [pin('P1', 'out', 1, 'go', '灯', '绿灯'), pin('P2', 'in', 1, 'rst', '按钮', '重来'), pin('P3', 'in', 4, 'key', '拨码开关', '自家'), pin('P4', 'in', 4, 'code', '天线', '喊话')] },
  ];
  const port = (n, m, w, b1, b2, b3) => ({ f: 'port', n, m, w, b1, b2, b3 });
  const when = (y, x, a, c, b, z) => ({ f: 'when', y, x, a, c, b, z });
  const gate = (y, a, op, b) => ({ f: 'gate', y, a, op, b });
  const socket = () => [port('RST', 'in', 1, 'RST', 'CLR', 'P2'), port('CODE', 'in', 4, 'CODE', 'RX', 'P4'), port('KEY', 'in', 4, 'KEY', 'ID', 'P3'), port('GO', 'out', 1, 'GO', 'OK', 'P1')];
  const body = [when('S1', "'1'", 'code', '=', '"0000"', 'rst'), when('go', "'1'", 'code', '=', 'key', 'S1')];
  const with1 = (row, change) => { const p = socket(); Object.assign(p[row], change); return p; };

  SPICE._levelDefs.push(level({
    id: 'vhdl-1', tier: 'vhdl', num: 1,
    title: '先把接口说死',
    goal: '给三块板子统一插口：没人喊话（CODE = 0）、CODE = KEY 或正在复位时 GO = 1，否则 GO = 0。',
    mode: 'stage', stage: 'vhdl', task: 'socket',
    names: ['RST', 'CLR', '重来'],
    boards,
    // five rows on every board: reset, nobody speaks, the own code, two codes of others (one a single bit away)
    tests: [
      { board: 0, rst: 1, code: 5 }, { board: 0, rst: 0, code: 0 }, { board: 0, rst: 0, code: 10 }, { board: 0, rst: 0, code: 5 }, { board: 0, rst: 0, code: 11 },
      { board: 1, rst: 1, code: 9 }, { board: 1, rst: 0, code: 0 }, { board: 1, rst: 0, code: 6 }, { board: 1, rst: 0, code: 9 }, { board: 1, rst: 0, code: 7 },
      { board: 2, rst: 1, code: 12 }, { board: 2, rst: 0, code: 0 }, { board: 2, rst: 0, code: 3 }, { board: 2, rst: 0, code: 12 }, { board: 2, rst: 0, code: 2 }],
    start: { port: [port(null, 'in', 1, 'RST', null, null), port('CODE', 'in', 1, 'CODE', null, null), port('KEY', 'in', 1, 'KEY', null, null), port('GO', 'in', 1, 'GO', null, null)], body: [] },
    solution: { port: socket(), body },
    par: { size: 2, speed: 10 },
    wrong: [
      { why: '开局原样就跑', work: { port: [port(null, 'in', 1, 'RST', null, null), port('CODE', 'in', 1, 'CODE', null, null), port('KEY', 'in', 1, 'KEY', null, null), port('GO', 'in', 1, 'GO', null, null)], body: [] }, says: '还没起名字' },
      { why: '用了电池铺老板的名字', work: { port: with1(0, { n: '重来' }), body }, says: '不能用来当名字' },
      { why: 'GO 还是 in', work: { port: with1(3, { m: 'in' }), body }, says: '也在等' },
      { why: 'CODE 只有一根线', work: { port: with1(1, { w: 1 }), body }, says: '线数对不上接不了' },
      { why: '接地会的板子还空着一只脚', work: { port: with1(2, { b2: null }), body }, says: '还没接' },
      { why: '电池铺的“喊话”和“自家”接反了', work: { port: socket().map((p) => (p.n === 'CODE' ? Object.assign(p, { b3: 'P3' }) : p.n === 'KEY' ? Object.assign(p, { b3: 'P4' }) : p)), body }, says: '电池铺第 2 行' },
      { why: '里面还没写', work: { port: socket(), body: [] }, says: '一句都没有' },
      { why: '只认自家暗号', work: { port: socket(), body: [when('go', "'1'", 'code', '=', 'key', "'0'")] }, says: '修理铺第 1 行' },
      { why: '忘了复位', work: { port: socket(), body: [when('S1', "'1'", 'code', '=', '"0000"', "'0'"), when('go', "'1'", 'code', '=', 'key', 'S1')] }, says: '修理铺第 1 行' },
      { why: '里面读了 GO', work: { port: socket(), body: [when('S1', "'1'", 'code', '=', 'key', 'rst'), gate('go', 'S1', 'or', 'go')] }, says: '读不到它' },
      { why: '两句都写 GO', work: { port: socket(), body: [when('go', "'1'", 'code', '=', 'key', 'rst'), when('go', "'1'", 'code', '=', '"0000"', 'rst')] }, says: '撞在一起冲突了' },
      { why: '读了没人写的 S2', work: { port: socket(), body: [when('go', "'1'", 'code', '=', 'key', 'S2')] }, says: 'U（未知）' },
    ],
    hints: [
      '先看插口：四只引脚里哪一只往外送，哪两只要四根线？三个据点的名字虽然不同，看看它接的是按钮、天线还是灯，就能对上哪一行。',
      '让 GO 变成 1 的理由有三个：没人喊话（CODE 是 0000）、暗号对上，或者按着复位。一张卡只问一件事，“否则”后面可以写另一个信号，让它接着问。',
      '两句就够了：一句写进内部信号 S1，另一句写进 GO，“否则”接 S1。复位不用专门写条件，因为它本身就是 1。想把延迟降下来，算得慢的那一句该先算还是最后算？',
      'RST 设为一位输入，CODE 和 KEY 设为四位输入，GO 设为一位输出。CODE 全为 0 时 S1 置 1，否则跟着 RST。CODE 等于 KEY 时 GO 置 1，否则跟着 S1。',
    ],
    tutorial: [
      { text: '三块板子归三个老板管，同一只复位脚却起了三个名字。我们先把对外的插口统一说死。', target: 'block:port', until: 'next' },
      { text: '先给复位脚定一个统一名字，只能用英文字母。点这里，然后挑一个名字填上去。', target: 'cell:port.0.n', until: 'work:named' },
      { text: 'GO 接的是外面的灯，信号往板子外面送，所以把它的方向改成 out。', target: 'cell:port.3.m', until: 'work:out' },
      { text: '暗号是四位二进制数，所以把 CODE 和 KEY 的线数都改成 4 根线。', target: 'cell:port.1.w', until: 'work:wide' },
      { text: '在接地会的板子上，复位按钮叫做 CLR。把它对上填进来。', target: 'cell:port.0.b2', until: 'work:club0' },
      { text: '其余引脚也照着对应接好：天线 RX 接听来的暗号，拨码开关 ID 是自家的暗号。', target: 'cell:port.1.b2', until: 'work:club' },
      { text: '电池铺的板子上写着“重来”“喊话”“自家”“绿灯”，也照样一对一接上。', target: 'cell:port.0.b3', until: 'work:store' },
      { text: '对外插口说死了，现在开始写里面。加一张「当…否则」语句卡片。', target: 'add:body.when', until: 'work:card' },
      { text: '每一句就是一块电路：条件成立时送出前一个值，不成立时送出“否则”后面的值。', target: 'row:body.0', until: 'next' },
      { text: '“否则”后面也能填信号名，接到另一句的结果上。写好以后点「运行测试」。', target: 'cards', until: 'ran' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
