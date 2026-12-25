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
    goal: '六块板子里藏着两块坏的。写一个测试台，一万拍里把两块都抓出来，好板子一块也不冤枉。',
    mode: 'stage', stage: 'vhdl', task: 'bench',
    seed: 0x2A,   // of the bad codes: the one that board 5 cannot take is number 239 of 254
    spec: ['掉过电（RST = 1），下一拍 CNT = 0，DOOR = 0。', '断着网，CNT 每拍多 1，数到 12 为止都得准，再往后各家随便；连着网，下一拍 CNT = 0。', '来了好暗号 A5，下一拍 DOOR = 1；来了畸形暗号，下一拍 DOOR = 0；没人喊，DOOR 随便。'],
    tests: [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }, { n: 5 }, { n: 6 }],   // the six boards are in the engine, sealed
    start: hand,
    solution: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws },
    par: { size: 7, speed: 2400 },
    wrong: [
      { why: '拨两下开关，灯一亮就喊过关', work: hand, says: '3 号混过去了' },
      { why: '一条规矩也没有', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: [] }, says: '还没有规矩' },
      { why: '什么也不灌', work: { acts: [], laws }, says: '白走' },
      { why: '断网断太久：好板子各走各的也算错', work: { acts: [good, act('outage', 13), act('jitter', 1), bad, glitch], laws }, says: '冤枉了 2 号' },
      { why: '自己加的规矩：没人喊话门就得关', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: laws.concat(law('any', 'shut')) }, says: '冤枉了' },
      { why: '抖动早了一拍', work: { acts: [good, act('outage', 5), act('jitter', 1), act('outage', 1), bad, glitch], laws }, says: '3 号混过去了' },
      { why: '畸形暗号和掉电之间隔了一拍', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, act('outage', 1), glitch], laws }, says: '5 号混过去了' },
      { why: '只查断网数数，不查开门', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: [laws[0]] }, says: '5 号混过去了' },
      { why: '只查复位', work: { acts: [good, act('outage', 6), act('jitter', 1), bad, glitch], laws: [law('rst', 'zero')] }, says: '还有 5 号' },
      { why: '一圈太长，畸形暗号喊不完', work: { acts: [good, act('outage', 7), act('jitter', 1), act('online', 20), act('online', 15), bad, glitch], laws }, says: '还没轮到' },
    ],
    second: [
      { why: '好暗号另占一拍：一圈十一拍', work: { acts: [glitch, act('outage', 7), act('jitter', 1), good, bad], laws }, stars: 2 },
      { why: '先联网歇一拍：八张卡', work: { acts: [act('online', 1), act('outage', 7), act('jitter', 1), good, bad, glitch], laws }, stars: 1 },
    ],
    hints: [
      '先写规矩，再灌倒霉事。规格书里的每一句，都能写成一条“每当……就必须……”。没有规矩，灌什么都查不出来。',
      '两块坏板都怕两件倒霉事凑到一起：3 号怕断网数数的时候时钟抖，5 号怕畸形暗号刚进来就掉电。事后还得来一次好暗号，才看得出门开不开。',
      '规矩两条：断着网就得多 1，来了好暗号就得开门。畸形暗号要紧挨着掉电。3 号怕的是 CNT 从 7 跳到 8 的那一拍正好在抖：从掉电数起，断网该断几拍？',
      '把这一轮的开头接到上一轮的结尾看。掉电之后的好暗号也占一拍。漏数这一拍，抖动就会晚到。',
      '好暗号后再断网六拍，下一拍抖一下。把畸形暗号和掉电排在末尾，让下一轮的好暗号立刻去试门。',
      '循环跑好暗号、断网六拍、抖一拍、畸形暗号、掉电。两条断言分别查断网时计数递增、好暗号之后开门。'
    ],
    tutorial: [
      { text: '规矩每一拍都查。哪块板子破了规矩，测试台就当场报错。', target: 'block:laws', until: 'next' },
      { text: '倒霉事从前往后灌，灌完一圈再来一圈，灌满一万拍。', target: 'block:acts', until: 'next' },
      { text: '规格书没说死的地方，好板子也各走各的，别拿它立规矩。', target: 'pic', until: 'next' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
