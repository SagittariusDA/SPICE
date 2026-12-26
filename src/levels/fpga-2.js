/* SPICE：静电纪元 — level fpga-2: puzzle data (the chip, start, tests, solution, hints, tutorial).
 * Its story text is in text/story.zh-CN.json, levels['fpga-2']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v20-fpga.md §4.2. A stage level (CONTRACT §15), stage 'fabric', chip.type 'slices'. New idea: a circuit
 * that has to turn into another one while it runs; only what differs is written, 1.4 s for a slice. The lamp that is in the chip
 * at the start is right, but of all lamps of five tables it is the one that no night in time can grow from (tools/design-v20/
 * search.js tries all). The insight: K2 may be T1 XOR T0 instead of T1 OR T0, and that is the key of the night. Every plan in
 * time writes exactly 3 slices = 4.2 s. Par: a patch of 8 (one table written anew at night) / no cell of a table in it: day and
 * night differ in wires alone. Hint 3 leaves the two slices of the day that are stored the other way round. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  const cell = (a, b, t) => ({ in: [a, b], t });                                 // t: the cells 00, 01, 10, 11
  // the official lamp: beat 3 always (K1); else, when somebody is there, the beats that are not 0, when nobody is, beat 0
  const LAMP = [cell('T1', 'T0', '0001'), cell('T1', 'T0', '0111'), cell('MOVE', 'K2', '1001'), cell('K1', 'K3', '0111'), cell('DARK', 'K4', '0001')];
  const put = (cells, change) => cells.map((c, k) => change[k + 1] || c);        // { 2: … } = K2
  const day = (cells) => ({ cells, pins: { LAMP: 'K5', TX: '' } });
  const night = (change, pins) => ({ cells: [1, 2, 3, 4, 5].map((k) => change[k] || null), pins });
  const TX = (from) => ({ LAMP: '', TX: from });
  const KEY = cell('T1', 'T0', '0110'), EASY = put(LAMP, { 2: KEY }), RELAY = { 3: cell('RX', 'K2', '0110'), 4: cell('MOVE', 'K3', '0100') };

  // a row = four beats of the counter (T1 T0 = 00, 01, 10, 11). free: inputs that may be anything; an output that is not named has to be 0
  const DAY = [[0, 0, '0000'], [0, 1, '0000'], [1, 0, '1001'], [1, 1, '0111']], NIGHT = [[0, 0, '0110'], [0, 1, '1001'], [1, 0, '0000'], [1, 1, '0000']];

  SPICE._levelDefs.push(level({
    id: 'fpga-2', tier: 'fpga', num: 2,
    title: '白天合规，夜里变身',
    goal: '白天当节能灯，光线暗才亮，有人亮三拍、没人亮两拍。夜里灯灭，没人时 TX = RX 异或 T1 异或 T0。五秒内换完。',
    mode: 'stage', stage: 'fabric',
    chip: {
      type: 'slices', inputs: ['DARK', 'MOVE', 'RX'], beat: ['T1', 'T0'], cells: ['K1', 'K2', 'K3', 'K4', 'K5'], pins: ['LAMP', 'TX'],
      slice: 1.4, limit: 5         // seconds to write one slice anew; seconds until the patrol is back
    },
    start: { day: day(LAMP), night: night({}, null) },
    tests: DAY.map(([dark, move, y]) => ({ pic: 'day', in: { DARK: dark, MOVE: move }, free: ['RX'], out: { LAMP: y } }))
      .concat([{ load: true }], NIGHT.map(([move, rx, y]) => ({ pic: 'night', in: { MOVE: move, RX: rx }, free: ['DARK'], out: { TX: y } }))),
    solution: {
      day: day(put(LAMP, { 2: KEY, 4: cell('K1', 'K3', '1000'), 5: cell('DARK', 'K4', '0010') })),
      night: night({ 3: cell('RX', 'K2', '1001'), 4: cell('MOVE', 'K3', '1000') }, TX('K4'))
    },
    par: { size: 8, speed: 0 },    // everything the reload changes: pickers, cells, pins; of that the cells of tables
    also: [
      { why: '只把 K2 的“或”换成“异或”，夜里重写 K3、K4 和引脚：换得完，补丁大一些', stars: 1, work: { day: day(EASY), night: night(RELAY, TX('K4')) } },
      { why: '同一盏灯，夜里 K3 只换一根线，K4 换成“或非”：补丁 8 处，动了四个格子', stars: 2,
        work: { day: day(EASY), night: night({ 3: cell('RX', 'K2', '1001'), 4: cell('MOVE', 'K3', '1000') }, TX('K4')) } },
      { why: '夜里让 K1 照抄 MOVE，K3 改听 RX：补丁 5 处，还动了一个格子', stars: 2,
        work: { day: day(put(LAMP, { 2: KEY, 3: cell('MOVE', 'K2', '0110'), 4: cell('K1', 'K3', '0100'), 5: cell('DARK', 'K4', '0010') })), night: night({ 1: cell('MOVE', 'T0', '0011'), 3: cell('RX', 'K2', '0110') }, TX('K4')) } }
    ],
    wrong: [
      { why: '什么都没动：夜里还是那盏灯', work: { day: day(LAMP), night: night({}, null) }, says: 'slices.quiet.LAMP' },
      { why: '灯没改，夜里另写三片：连引脚四片，5.6 秒', work: { day: day(LAMP), night: night(Object.assign({ 2: KEY }, RELAY), TX('K4')) }, says: 'slices.late' },
      { why: '夜里没关灯', work: { day: day(EASY), night: night(RELAY, { LAMP: 'K5', TX: 'K4' }) }, says: 'slices.quiet.LAMP' },
      { why: '有人时也在发', work: { day: day(EASY), night: night({ 3: RELAY[3] }, TX('K3')) }, says: 'slices.wrong' },
      { why: '白天就把 TX 接上了', work: { day: { cells: EASY, pins: { LAMP: 'K5', TX: 'K4' } }, night: night(RELAY, TX('K4')) }, says: 'slices.quiet.TX' },
      { why: '有人时四拍全亮', work: { day: day(put(LAMP, { 3: cell('MOVE', 'K2', '1011') })), night: night({}, null) }, says: 'slices.wrong' },
      { why: '两片互相等', work: { day: day(put(LAMP, { 2: cell('T1', 'K3', '0111') })), night: night({}, null) }, says: 'slices.loop' }
    ],
    hints: [
      '先把白天和夜里两张图各自做对，再数一数需要重写几片。变黄的就是两张图不一样的片，管引脚的那一片也算。白天的图可以改，不算时间。',
      '如果官方的灯照原样留着，夜里至少要重写四片，时间来不及。K2 现在算的是“T1 或 T0”，但两根都是 1 时有 K1 管着。能不能让 K2 白天就算出夜里的钥匙？',
      '夜里的钥匙是 T1 和 T0 相异。想拿三颗星，夜里就只换线：K3 改听 RX，K4 改听 MOVE。这时 K4 的输出和 TX 正好相反，白天哪两片一起反过来写，灯还能照样亮？',
      '先把白天 K2 的 11 那格改成 0，这样就从或变成了异或。验证一下白天的灯。到了夜里，让 K3 判断 RX 和 K2 是否相同，再让 K4 拦住有人经过的那几拍。',
      '白天把 K4 的四格全翻过来，再让 K5 按反过来的 K4 来算。这样白天的灯不变，夜里也不用重填格子了。',
      '白天按 00、01、10、11 的顺序填：K2 填 0110，K4 填 1000，K5 填 0010。夜里把 K3、K4 的第一根线换成 RX、MOVE，LAMP 不接，TX 接 K4。'
    ],
    // the target 'pins' goes ahead of the player: the tab 「夜里」, the slice of the pins, the picker of LAMP, the open list
    tutorial: [
      { text: '芯片里已经接好了官方的节能灯。每一片 K 是一张小表，听两根线、填四个格子，点一片就能修改。', target: 'strip', until: 'next' },
      { text: '白天这张图也可以改，只要灯照样亮就行。改白天的图不占夜里换班的时间。', target: 'pic:day', until: 'next' },
      { text: '打开「夜里」，点写着 LAMP 的那一片，把 LAMP 换成「不接」。和白天不一样的片会变黄，重写一片需要 1.4 秒。', target: 'pins', until: 'work:differs' },
      { text: '重写的时候，没有动过的片一拍也不会停。计数器全程都在跑，所以它不能动。', target: 'counter', until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
