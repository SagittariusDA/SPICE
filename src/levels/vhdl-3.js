/* SPICE：静电纪元 — level vhdl-3: puzzle data (stage 'vhdl', task 'bench'; docs/DESIGN-v19-vhdl.md §5.3).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: the player writes the tester. Two of six sealed boards are bad, each only when two mishaps meet; a rule that the
 * specification does not contain accuses good boards.
 * Par 7 / 2400: five mishaps and two rules cannot be cut; a round of ten beats (the good code is one of the beats of the outage)
 * brings the one bad code in 254 that board 5 fears before beat 2400. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  const act = (f, n) => (n == null ? { f } : { f, n });
  const law = (on, must) => ({ f: 'law', on, must });
  const good = act('goodcode'), bad = act('badcode'), glitch = act('glitch');
  const hand = { acts: [act('outage', 3), act('online', 1), good], laws: [law('good', 'open')] };   // how 小伏 tested until today
  const laws = [law('off', 'up'), law('good', 'open')];

  SPICE._levelDefs.push(level({
    id: 'vhdl-3', tier: 'vhdl', num: 3,
    title: '拿一万个倒霉情况轰它',
    goal: '六块板子里藏着两块坏的。写好一个测试台，在一万拍内把两块坏板都抓出来，好板子一块也不冤枉。',
    mode: 'stage', stage: 'vhdl', task: 'bench',
    seed: 0x2A,   // of the bad codes: the one that board 5 cannot take is number 239 of 254
    spec: ['掉过电（RST = 1），下一拍 CNT = 0，DOOR = 0。', '断着网，CNT 每拍多 1，数到 12 为止都得准，再往后各家随便；连着网，下一拍 CNT = 0。', '来了好暗号 A5，下一拍 DOOR = 1；来了畸形暗号，下一拍 DOOR = 0；没人喊，DOOR 随便。'],
    tests: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }, { n: 5 }, { n: 6 }],   // the six boards are in the engine, sealed
    start: hand,
    solution: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws },
    par: { size: 7, speed: 2400 },
    wrong: [
      { why: '拨两下开关，灯一亮就喊过关', work: hand, says: '3 号板混过去了' },
      { why: '一条规矩也没有', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: [] }, says: '还没有写规矩' },
      { why: '什么也不灌', work: { acts: [], laws }, says: '白跑' },
      { why: '断网断太久：好板子各走各的也算错', work: { acts: [good, act('outage', 13), act('jitter', 1), bad, glitch], laws }, says: '冤枉了 2 号' },
      { why: '自己加的规矩：没人喊话门就得关', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: laws.concat(law('any', 'shut')) }, says: '冤枉了' },
      { why: '抖动早了一拍', work: { acts: [good, act('outage', 5), act('jitter', 1), act('outage', 1), bad, glitch], laws }, says: '3 号板混过去了' },
      { why: '畸形暗号和掉电之间隔了一拍', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, act('outage', 1), glitch], laws }, says: '5 号板混过去了' },
      { why: '只查断网数数，不查开门', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: [laws[0]] }, says: '5 号板混过去了' },
      { why: '只查复位', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: [law('rst', 'zero')] }, says: '还有 5 号' },
      { why: '一圈太长，畸形暗号喊不完', work: { acts: [good, act('outage', 7), act('jitter', 1), act('online', 20), act('online', 15), bad, glitch], laws }, says: '还没轮到' },
    ],
    second: [
      { why: '好暗号另占一拍：一圈十一拍', work: { acts: [glitch, act('outage', 7), act('jitter', 1), good, bad], laws }, stars: 2 },
      { why: '先联网歇一拍：八张卡', work: { acts: [act('online', 1), act('outage', 7), act('jitter', 1), good, bad, glitch], laws }, stars: 1 },
    ],
    hints: [
      '先立规矩，再灌倒霉事。规格书里的每一句话，都能改写成一条“每当……就必须……”的断言。要是没有规矩，灌再多倒霉事也查不出毛病。',
      '两块坏板都怕两件倒霉事凑到一起：3 号板怕断网数数时时钟抖动，5 号板怕畸形暗号刚进来就掉电。而且事后还得再来一次好暗号，才能看得出门开不开。',
      '规矩只需要两条：连续断网时计数就得多 1，来了好暗号就得开门。畸形暗号要紧挨着掉电放。3 号板怕 CNT 从 7 跳到 8 的那一拍正好抖动，从掉电开始算，连续断网该断几拍？',
      '试着把这一轮的开头接在上一轮的结尾看。掉电之后紧跟的好暗号也占了一拍，要是漏数了这一拍，时钟抖动就会晚到一拍。',
      '好暗号之后再连续断网六拍，下一拍安排一次时钟抖动；再把畸形暗号和掉电毛刺排在末尾，让下一轮开头的好暗号立刻去试门。',
      '循环排列好暗号、连续断网六拍、时钟抖动一拍、畸形暗号和掉电毛刺。两条规矩分别检查断网时计数是否递增，以及好暗号之后门是否打开。'
    ],
    tutorial: [
      { text: '定好的规矩每一拍都会检查一遍，哪块板子破了规矩，测试台就会当场报错。', target: 'block:laws', until: 'next' },
      { text: '你排好的倒霉事会从前往后挨个灌进去，灌完一圈再重新来一圈，一直灌满一万拍。', target: 'block:acts', until: 'next' },
      { text: '规格书里没有写死的地方，好板子也可能各走各的路，所以不要拿那种地方来立规矩。', target: 'pic', until: 'next' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
