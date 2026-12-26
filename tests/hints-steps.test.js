// Regression checks for v1.1 player request 5 (「最终的hint也不要直接给出最优答案」): fix-hints items HR-1 … HR-6
// and HR-10 (gate-2, gate-4, gate-5, gate-7, add-2, add-3, mos-4), then r4-hints H-1 … H-3 (mos-2, mos-3, mos-5,
// gate-1, gate-3, gate-6, gate-8, add-1). The last hint of every level but mos-1 leaves the player one real step that
// nothing the player reads prints (the hints, the goal, the tutorial, the client, brief and before-dialogue, the tier
// intro, the palette tooltips, the previous level's pass card), and every claim the hints make still holds in the
// simulator, so a player who follows the three hints reaches ★★★. On the guided tutorial levels (mos-2, gate-1,
// add-1, v1.4 alu-1, v1.5 seq-1, v1.6 can-1, v1.7 spi-1) the tutorial bubbles dictate the wiring by design and are left out of that check
// (CONTRACT §6). mos-1 is the one exception: the first level, with an empty 零件栏 and a one-wire answer that its brief and Δ's line before it
// already say (中间缺一根导线), so its hints teach how to wire. (v1.6: on a level in volts the step is often a value, not a wire.)
// Run: node --test tests/hints-steps.test.js   (node --test tests/ loads it through tests/index.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const L = id => SPICE.LEVELS.find(l => l.id === id);
const run = (id, c) => SPICE.runLevel(L(id), c);
// The claims tests below check sentences of the hints. Each first asserts that its hint still says them (r4-hints),
// so a reworded hint fails here, and its new claims get proven before the test is changed.
const says = (id, n, ...res) => { for (const re of res) assert.match(L(id).hints[n - 1], re, id + ' hint ' + n + ' no longer says ' + re + ': prove its claims again'); };
// circuit from short specs: parts [['X1', 'NAND'], …] and wires ['IN:A.P-X1.A', …]
const circ = (parts, wires) => circuit(parts.map(([id, type], i) => comp(id, type, 260 + 110 * i, 150 + 70 * (i % 5))), wires);

// Everything the player can read for a level before or while playing it, besides the hints themselves: the goal,
// the tutorial bubbles, the client and brief, the dialogue before the level, the tier intro, the tooltips of
// the parts in the level's palette, and the previous level's pass card (its 历史档案 fact, the new part's
// tooltip and the dialogue after it), which the player reads one screen before this level.
// withTutorial false leaves the tutorial bubbles out (the guided tutorial levels, CONTRACT §6).
function shownText(id, withTutorial = true) {
  const lv = L(id);
  const story = (SPICE.LEVEL_STORY && SPICE.LEVEL_STORY[id]) || {};
  const intro = ((SPICE.STORY && SPICE.STORY.tierIntro) || {})[lv.tier] || [];
  // the pass card read one screen before: the main level before this one; for a side level (v1.2), its home's
  // (never by position in SPICE.LEVELS: add-2's previous card is add-1's, not add-1s2's). A side level's player has
  // also read the pass cards of the side levels before it under the same home (their facts).
  const prev = lv.parent ? L(lv.parent) : SPICE.MAIN_LEVELS[SPICE.MAIN_LEVELS.indexOf(lv) - 1];
  const prevStory = (prev && SPICE.LEVEL_STORY && SPICE.LEVEL_STORY[prev.id]) || {};
  // (SPICE.partDesc: R, NMOS and PMOS have a second text for the levels in volts, v1.6)
  const prevUnlock = prev && prev.unlocks && SPICE.LIB[prev.unlocks] ? [SPICE.partDesc(prev.unlocks, prev.mode)] : [];
  const siblings = lv.parent ? SPICE.sideLevelsOf(lv.parent).filter(s => s.side < lv.side).map(s => ((SPICE.LEVEL_STORY || {})[s.id] || {}).fact || '') : [];
  return siblings.concat([lv.goal]).concat(withTutorial ? (lv.tutorial || []).map(t => t.text) : [], [story.client || '', story.brief || ''],
    (story.dialogueBefore || []).map(d => d.text), intro.map(d => d.text), (lv.palette || []).map(t => SPICE.partDesc(t, lv.mode)),
    [prevStory.fact || ''], prevUnlock, (prevStory.dialogueAfter || []).map(d => d.text));
}

// The guided tutorial levels: the tutorial places every part of the reference and asks for every one of its
// wires (tests/levels.test.js R2). Their hints serve a player who skipped the bubbles or comes back later, so the
// bubbles are left out of the "printed" check; the step must still not be printed anywhere else.
const wireKey = (a, b) => [a, b].sort().join('|');
const GUIDED = SPICE.LEVELS.filter(lv => {
  if (lv.mode === 'stage') return false; // stage solutions use cards, not components and wires
  const tw = new Set(), placed = [];
  for (const st of lv.tutorial || []) {
    const m = /^wire:([^-]+)-([^-]+)$/.exec(st.until), p = /^placed:(.+)$/.exec(st.until);
    if (m) tw.add(wireKey(m[1], m[2]));
    if (p) placed.push(p[1]);
  }
  const sw = lv.solution.wires.map(w => wireKey(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin));
  return sw.length > 0 && sw.every(k => tw.has(k)) && placed.sort().join() === lv.solution.comps.map(c => c.type).sort().join();
}).map(lv => lv.id);

// Levels outside the last-hint standard, and why. mos-1's answer is one wire from switch A to lamp Y, with an empty
// 零件栏: its goal (Y = A) leaves nothing to choose, and its brief and Δ's line before it say the wire is missing (its
// goal does not: r4-hints repair NP-2), so no step can be left: its hints teach how to wire.
const EXCEPTIONS = { 'mos-1': 'nothing to choose (no parts, goal Y = A), and the brief and dialogue already say the answer: one wire from A to Y' };

// The step each last hint leaves, and phrasings that would hand it over. The first patterns of each
// list are the v1.1 texts the hint review flagged (HR-*); the rest catch rewordings of the same step.
// `hintsOnly` patterns are broad, so they are checked against the three hints, not the goal or brief.
const STEPS = {
  'gate-2': {
    step: 'where the NOT goes: after the NAND, between it and Y (it flips all four rows back)',
    give: [/经过哪个零件/, /(与非门|\bNAND\b)\s*的?\s*输出[^。？]{0,8}(非门|\bNOT\b)/,
      /(非门|\bNOT\b)[^。？]{0,4}(接|放|加)在[^。？]{0,8}(输出|后面|后头)/]
  },
  'gate-4': {
    step: 'which two connected parts of NOT, NOT, NAND, NOT make one palette chip (NAND then NOT = AND)',
    give: [/\bNAND\b\s*后面跟一个\s*\bNOT\b/, /各接一个非门/, /哪个门只在两个输入都是 1 时输出 1/,
      /合起来[^。？]{0,6}(\bAND\b|与门)/, /换(成|上)[^。？]{0,4}(\bAND\b|与门)/, /(\bAND\b|与门)[^。？]{0,6}(代替|换掉|顶替)/,
      // De Morgan's second form is gate-4's three-star circuit; gate-3's fact printed it until v1.1 (RVH-1)
      /非\s*\(?\s*A\s*或\s*B\s*\)?\s*=\s*非\s*A\s*且\s*非\s*B/, /非\s*A\s*且\s*非\s*B\s*=\s*非\s*\(\s*A\s*或\s*B\s*\)/]
  },
  'gate-5': {
    step: 'one shared 与非(A, B) does the work of both NOTs in the two detectors (4 NANDs)',
    give: [/与非\(\s*[AB]\s*,\s*与非\(A, B\)\s*\)/, /与非\(\s*与非\(A, B\)\s*,\s*[AB]\s*\)/, /分别和\s*A、B\s*做与非/,
      /第四块与非门怎么接/, /与非\(A, B\)[^。？]{0,8}(代替|换掉|替换|顶替)/, /(代替|换掉|替换|顶替)[^。？]{0,8}非[AB]/],
    hintsOnly: [/共用|共享|合用|只算一次/]
  },
  'gate-7': {
    step: 'the extra part inverts S for the “A 通过” detector',
    give: [/非\s?S(?![A-Za-z0-9])/, /S\s*取反|把\s*S\s*(反|取反|翻)/, /\bNOT\b\s*S\b/, /S\s*(先)?(接|经过)[^。？]{0,4}(非门|\bNOT\b)/]
  },
  'add-2': {
    step: 'COUT is 1 when either HA carries, so the merging gate is an OR',
    give: [/任一个?\s*C\s*是\s*1/],
    hintsOnly: [/或门|\bOR\b|“或”|任一|任何一个|只要有一个|至少一个/]
  },
  'add-3': {
    step: 'the lowest column adds only two numbers (its FA’s CIN is idle), so it takes an HA whose C feeds the FA’s CIN',
    give: [/\bC\s*接\s*FA\s*的\s*CIN/, /最低位[^。？]{0,12}(两个数|2 个数)/, /最低位[^。？]{0,8}(\bHA\b|半加器)/,
      // the first fix-hints text pointed at the part and its idle pin, and asked the count (HR-3, repair round)
      /CIN\s*接了什么/, /要加几个数/, /最低位[^。？]{0,4}(那个|那块|的)\s*FA/,
      /CIN[^。？]{0,6}(空着|没接|闲着|悬空|用不上|没用)/, /(空着|没接|闲着|悬空)[^。？]{0,6}CIN/,
      /最低位[^。？]{0,10}(不用|用不着|不需要|不必)[^。？]{0,4}FA/, /最低位[^。？]{0,12}没有[^。？]{0,6}进位/],
    hintsOnly: [/\bHA\b|半加器/]
  },
  'mos-4': {
    step: 'per row, which transistor must conduct; from their conduction conditions both gates G go to A',
    give: [/同一个信号|同一根/, /总和\s*A\s*相反/, /(栅极|\bG\b)[^。？，；：、]{0,6}接(到|在|上)?\s*A(?![0-9A-Za-z=])/,
      /都接\s*A(?![0-9A-Za-z=])/]
  },
  // r4-hints H-1: mos-3, mos-5, gate-3, gate-6, gate-8; H-2: the guided tutorial levels mos-2, gate-1, add-1
  'mos-2': {
    step: 'G goes to A: the NMOS must conduct when A=1 and be off when A=0, and it conducts when G=1',
    give: [/栅极\s*G\s*要在[^。？]{0,12}是\s*[01][^。？]{0,10}是\s*[01]/,
      /(栅极|\bG\b)[^。？，；：、]{0,6}(接|连)(到|在|上)?\s*(开关\s*)?A(?![0-9A-Za-z=])/,
      /(栅极|\bG\b)[^。？]{0,4}(跟着|随着|和|与)\s*A\s*(一起变|一样|同步|相同)/, /\bG\s*=\s*A(?![0-9A-Za-z])/,
      /(有人|A\s*=\s*1)[^。？]{0,8}(栅极|\bG\b)\s*(要|得|该|就|也)?\s*(是|为|=)\s*1/,
      /(没人|A\s*=\s*0)[^。？]{0,8}(栅极|\bG\b)\s*(要|得|该|就|也)?\s*(是|为|=)\s*0/]
  },
  'mos-3': {
    step: 'G goes to A: the PMOS must conduct when A=0 and be off when A=1, and it conducts when G=0',
    give: [/栅极\s*G\s*要在[^。？]{0,12}是\s*[01][^。？]{0,10}是\s*[01]/,
      /(栅极|\bG\b)[^。？，；：、]{0,6}(接|连)(到|在|上)?\s*(开关\s*)?A(?![0-9A-Za-z=])/,
      /(栅极|\bG\b)[^。？]{0,4}(跟着|随着|和|与)\s*A\s*(一起变|一样|同步|相同)/, /\bG\s*=\s*A(?![0-9A-Za-z])/,
      /(电量不足|A\s*=\s*0)[^。？]{0,8}(栅极|\bG\b)\s*(要|得|该|就|也)?\s*(是|为|=)\s*0/,
      /(电量正常|A\s*=\s*1)[^。？]{0,8}(栅极|\bG\b)\s*(要|得|该|就|也)?\s*(是|为|=)\s*1/]
  },
  'mos-5': {
    step: 'the path to GND is the series pair (纵队), the path to VDD the parallel pair (并肩): at A=1, B=0 one '
      + 'transistor of each path conducts, and Y must reach VDD but not GND',
    give: [/(GND|地)[^。？]{0,12}(纵队|串联)/, /VDD[^。？]{0,12}(并肩|并联)/, /(NMOS|N 管)[^。？]{0,10}(纵队|串联)/,
      /(PMOS|P 管)[^。？]{0,10}(并肩|并联)/, /(纵队|串联)[^。？]{0,10}(GND|NMOS|N 管)/, /(并肩|并联)[^。？]{0,10}(VDD|PMOS|P 管)/,
      /一只\s*NMOS\s*的\s*S\s*接另一只/]
  },
  'gate-1': {
    step: 'the second NAND input goes to switch A too (one pin feeds several wires), so the two inputs are always the same',
    give: [/开关\s*A\s*正好是\s*1/, /两个输入[^。？]{0,10}(都|一起|同时)\s*(接|连)[^。？]{0,4}(开关\s*)?A(?![0-9A-Za-z=])/,
      /(另一个|第二个)[^。？]{0,8}(也|都)\s*(接|连)[^。？]{0,4}(开关\s*)?A(?![0-9A-Za-z=])/, /输入[^。？]{0,4}(接|连|并)在一起/],
    hintsOnly: [/好几根导线|多根导线|连出[^。？]{0,4}导线/]
  },
  'gate-3': {
    // r4-hints repair NP-3: the first r4-hints text said that two connected parts fit in one palette chip; finding
    // that merge is now part of the step, so the patterns also catch the merge idea itself
    step: 'how to save one of NOT, NOT, AND, NOT: two connected parts merge into one palette chip (AND then NOT = NAND)',
    give: [/(\bAND\b|与门)[^。？]{0,6}(后面|后头|之后|再接|接上?)[^。？]{0,4}(\bNOT\b|非门)/, /合起来[^。？]{0,6}(\bNAND\b|与非门)/,
      /换(成|上)[^。？]{0,4}(\bNAND\b|与非门)/, /(\bNAND\b|与非门)[^。？]{0,6}(代替|换掉|顶替)/, /与非\s*\(\s*非A\s*,\s*非B\s*\)/,
      /(两个|2 个)相连的/, /(换成|换上|顶替|代替)[^。？]{0,10}(一块|一个)(芯片|零件)/, /(合起来|合成|并成|拼成)[^。？]{0,6}(一块|一个)/,
      /(一块|一个)(芯片|零件|门)[^。？]{0,8}(顶|抵|代替|换掉)[^。？]{0,4}(两|2)/],
    hintsOnly: [/\bNAND\b|与非/]
  },
  'gate-6': {
    step: 'the both-0 detector within 2 levels: OR(A, B), or a NAND of 非A and 非B',
    give: [/各自取反|都取反|分别取反|先(把\s*A、\s*B\s*)?取反/, /“?都是 0”?就(成|变)(了|成)?“?都是 1/, /零件栏里也有一个门/,
      /或\s*\(\s*A\s*,\s*B\s*\)/, /与非\s*\(\s*非A\s*,\s*非B\s*\)/, /(\bOR\b|或门)[^。？]{0,8}(探测器|只在)/],
    hintsOnly: [/\bOR\b|(?<![异同])或门|“或”|取反|非A|非B|\bNOR\b|或非/]
  },
  'gate-8': {
    step: 'the three-input NAND from two parts: the last NAND takes one detector and an AND of the other two',
    give: [/其中两个都是\s*1/, /第三个也是\s*1/, /先用哪个门/, /一个输入接[^。？]{0,8}探测器[^。？]{0,12}另一个/,
      /(另外|其余|剩下)的?\s*(两个|2 个)探测器/, /(两个|2 个)探测器[^。？]{0,8}都(是|输出)\s*1/],
    hintsOnly: [/\bAND\b|与门|“与”/]
  },
  'add-1': {
    step: 'S is 1 exactly when A and B differ: the XOR gate (gate-5)',
    give: [/S[^。？]{0,14}(不一样|不同)/, /一个\s*0、?\s*一个\s*1/, /S[^。？]{0,10}(就是|正是|是)[^。？]{0,4}(异或|\bXOR\b)/],
    hintsOnly: [/\bXOR\b|异或/]
  }
};

// The texts that gave each step away (or would), to prove the patterns catch them: the v1.1 texts (before fix-hints), and for
// add-3 also the first fix-hints text, which pointed at the lowest FA's idle CIN (the verifier's HR-3 "partly").
const OLD = {
  'gate-2': ['两把钥匙 A、B 都接进与非门。看真值表里 A=1、B=1 那一行：Y 要是 1，与非门却输出 0。它的输出要先经过哪个零件，才能接到 Y？'],
  'gate-4': ['先造“或”再取反，要 NOT、NOT、NAND、NOT 四个零件，超了。可 NAND 后面跟一个 NOT，合起来就是一个 AND。'],
  'gate-5': ['两块与非门当“探测器”：与非(A, 与非(A, B)) 只在 A=1、B=0 时输出 0，与非(B, 与非(A, B)) 只在 A=0、B=1 时输出 0。Y 正好在这两行为 1：第四块与非门怎么接？'],
  'gate-7': ['“A 通过”= A 且 非S，“B 通过”= B 且 S，两路再“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器，再用与非门汇总。'],
  'add-2': ['两个 HA 的进位 C 不能直接接到 COUT：两个输出不能接在同一个节点上。再加一个门把它们合起来，3 个零件就能拿三颗星。任一个 C 是 1，COUT 就是 1：用哪个门？'],
  'add-3': ['一个 HA 加一个 FA，2 个零件就能拿三颗星。关键的一根导线：HA 的进位 C 接 FA 的 CIN。三盏灯各接哪个输出？别忘了 S2 也是一个进位。',
    '两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。看看最低位那个 FA：它的 CIN 接了什么？那一列其实要加几个数？'],
  'mos-4': ['两个栅极 G 接在同一个信号上：它是 0 时 PMOS 导通、Y=1；它是 1 时 NMOS 导通、Y=0。两只总有一只关着，不漏电。要让 Y 总和 A 相反，这个信号该是谁？'],
  // r4-hints: the v1.1 texts the round-3 playtests called a lookup (H-1) or the tutorial-level answer (H-2)
  'mos-2': ['门口有人（A=1）时 NMOS 要导通，没人（A=0）时要断开。G=1 才导通，所以栅极 G 要在有人时是 1、没人时是 0：哪个信号正好这样？'],
  'mos-3': ['电量不足（A=0）时 PMOS 要导通，电量正常（A=1）时要断开。G=0 才导通，所以栅极 G 要在电量不足时是 0、正常时是 1：哪个信号正好这样？'],
  'mos-5': ['接 GND 的一路排纵队，接 VDD 的一路并肩站，4 只管子就能拿三颗星。排纵队，就是让一只 NMOS 的 S 接另一只的 D。每一路的两个栅极 G，怎么分给 A 和 B？'],
  'gate-1': ['看真值表里 A=1 那一行：Y 要是 0，与非门的两个输入就必须都是 1——这时开关 A 正好是 1。一个引脚可以连出好几根导线；空着的输入引脚按 0 算。'],
  'gate-3': ['照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件；三星解法只要三个。AND 后面跟一个 NOT，合起来是哪一块芯片？',
    // the first r4-hints text: it handed over the merge idea and left only which pair (verifier NP-3, a shallow step)
    '照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件，只有一颗星。三星解法只要三个：其中有两个相连的零件，能换成零件栏里的一块芯片。是哪两个零件，又该换成哪一块？'],
  'gate-6': ['“都是 0”的探测器只该在 A=0、B=0 时输出 0。像造或非门时那样，先把 A、B 各自取反，“都是 0”就成了“都是 1”。（零件栏里也有一个门只在都是 0 时输出 0。）'],
  'gate-8': ['三输入的与非门：三个输入都是 1 才输出 0。“三个都是 1”，就是“其中两个都是 1”且“第三个也是 1”。先用哪个门算出“两个都是 1”？一共 5 个零件就够。'],
  'add-1': ['看 S 那一列：只有 A、B 不一样时才是 1，这是哪个门？C 那一列：两个都是 1 才为 1，又是哪个门？',
    'S 那一列就是异或门 XOR；C 那一列也是一个你造过的门。两个门都要接 A 和 B：一个开关的引脚可以连出好几根导线。2 个零件就能拿三颗星。'],
  // v1.5: no hint of the 时序与存储器 tier ever said these; they are here so that the patterns of tests/steps/seq.js
  // are proven to catch a rewording that would
  'seq-1': ['圈围好了，开关 R 接到出 Q 的那个或非门，S 给另一个。', 'S 一拨，Q 反而灭了？那是 S 和 R 接反了。'],
  'seq-2': ['E=1 时，D=0 要变成 R=1：D 先过一个非门，再用一个与门和 E 合起来接 R。', 'R = 非D 且 E。'],
  'seq-3': ['主的 E 先过一个非门，从的 E 直接接 CLK。', 'CLK=0 时主透明，CLK=1 时从透明。'],
  'seq-4': ['LD=0 时让 DFF 取自己的 Q：把 Q 接回 MUX 的另一个输入。'],
  'seq-5': ['最低位的进位就是 Q0：把它也接到 Q1 那个 HA。', 'Q0=1 的时候才进位。'],
  'seq-6': ['第 0 格要在 WE=1 且 A=0 时写：A 先过一个非门。', 'LD0 = WE 且 非A。'],
  'seq-7': ['装入要收，算也要收：LD 和 EN 用或门合起来，接 REG4 的 LD。', 'LD=1 或 EN=1 时都得收。'],
  // v1.6: the same for the CANCER tier (tests/steps/can.js)
  'can-1': ['接 BAT 的电阻是接 GND 那个的两倍。', '20 kΩ 配 10 kΩ 就对了。'],
  'can-2': ['680 Ω 配 330 Ω，正好压着带子的下边。', '470 Ω 配 220 Ω 也行。'],
  'can-3': ['让电池也经过一只二极管再到 OUT。', '再放一只二极管，挡在 OUT 前面。'],
  'can-4': ['0.9 V ÷ 5.1 mA = 176 Ω，往下最近的一档是多少？', '150 Ω 正好。'],
  'can-5': ['基极 B 接到那个 5.1 V 的点。', '电阻和稳压管相连的那个点，接三极管的基极。'],
  'can-6': ['PMOS 要做成 NMOS 的 2.5 倍宽。', 'PMOS 用 25 µm，NMOS 用 10 µm。'],
  // v1.7: the same for the SPICE tier (tests/steps/spi.js)
  'spi-1': ['10 µs ÷ 0.7 就是 15 µs：R × C 凑成它。', '47 kΩ 配 330 pF 就对了。'],
  'spi-2': ['8 mA × 10 µs ÷ 1.2 V = 67 nF，往上最近的一档是多少？', '68 nF 正好。'],
  'spi-4': ['电阻接 VDD，电容接 GND。', 'R 接 VDD，C 接地，输入就先低后高。'],
  'spi-3': ['圈里放五只就对了。', '一个来回要 10 次翻转：5 只反相器。'],
  'spi-5': ['电阻的另一头接第一只反相器的输出。', '第一只的输出总和输入相反，电阻就接它。']
};

// v1.2: the side levels' steps and exceptions live in tests/steps/<group>.js, one module per group of side levels,
// each exporting { STEPS, EXCEPTIONS } in the format above. They are merged into this file's own lists here, so
// every test below covers them too. An id may be listed once only.
const STEP_DIR = path.join(__dirname, 'steps');
// (SPICE._extraStepDirs: the fixture side levels' steps, set by tests/fixtures/side-preload.js)
const STEP_FILES = [].concat(...[STEP_DIR].concat(SPICE._extraStepDirs || []).map(d => (require('fs').existsSync(d) ? require('fs').readdirSync(d).filter(f => /\.js$/.test(f)).sort().map(f => path.join(d, f)) : [])));
const STEP_PROBLEMS = [];
for (const file of STEP_FILES) {
  const mod = require(file) || {}, f = path.basename(file);
  for (const [name, own] of [['STEPS', STEPS], ['EXCEPTIONS', EXCEPTIONS]]) {
    for (const [id, v] of Object.entries(mod[name] || {})) {
      if (id in STEPS || id in EXCEPTIONS) { STEP_PROBLEMS.push('tests/steps/' + f + ': ' + id + ' is listed twice (STEPS / EXCEPTIONS of this or another file)'); continue; }
      if (!L(id)) { STEP_PROBLEMS.push('tests/steps/' + f + ': ' + name + ' names ' + id + ', which is not a level'); continue; }
      own[id] = v;
    }
  }
}
test('hint steps: tests/steps/*.js modules are well formed (v1.2 side levels)', () => {
  assert.deepEqual(STEP_PROBLEMS, []);
  for (const [id, s] of Object.entries(STEPS)) {
    assert.ok(s && typeof s.step === 'string' && s.step.trim(), id + ': STEPS entry needs a step (what hint 3 leaves to the player)');
    assert.ok(Array.isArray(s.give) && s.give.length > 0 && s.give.every(re => re instanceof RegExp), id + ': STEPS entry needs give: [RegExp, …]');
    assert.ok(!s.hintsOnly || (Array.isArray(s.hintsOnly) && s.hintsOnly.every(re => re instanceof RegExp)), id + ': hintsOnly must be [RegExp, …]');
  }
  for (const [id, why] of Object.entries(EXCEPTIONS)) assert.ok(typeof why === 'string' && why.trim().length >= 10, id + ': an exception needs its reason');
});

test('hint steps: the patterns catch the texts that gave the step away', () => {
  for (const [id, olds] of Object.entries(OLD)) {
    for (const old of olds) assert.ok(STEPS[id].give.some(re => re.test(old)), id + ': no pattern matches the old give-away text ' + old);
  }
});

test('hint steps: the old texts also hand over the step when the broad hint-only patterns are counted', () => {
  for (const [id, olds] of Object.entries(OLD)) {
    for (const old of olds) assert.ok(STEPS[id].give.concat(STEPS[id].hintsOnly || []).some(re => re.test(old)), id + ': ' + old);
  }
});

test('hint steps: every level is under the last-hint standard or a listed exception (r4-hints H-3)', () => {
  const isMain = id => SPICE.MAIN_LEVELS.includes(L(id));
  assert.deepEqual(GUIDED.filter(isMain), ['mos-1', 'mos-2', 'gate-1', 'add-1', 'alu-1', 'seq-1', 'can-1', 'spi-1'], 'the guided tutorial levels of the main path');
  for (const lv of SPICE.LEVELS) {
    assert.ok((lv.id in STEPS) !== (lv.id in EXCEPTIONS), lv.id + ' is in STEPS or in EXCEPTIONS (one of them, not both)' + (lv.side ? ': add it to tests/steps/<group>.js' : ''));
  }
  assert.deepEqual(Object.keys(EXCEPTIONS).filter(isMain), ['mos-1'], 'mos-1 is the only exception on the main path');
  // a side level may be an exception only as the first one of its home (s1, "meet the part": nothing left to choose)
  for (const id of Object.keys(EXCEPTIONS).filter(id => !isMain(id))) {
    assert.equal(SPICE.sideLevelsOf(L(id).parent)[0], L(id), id + ': only the first side level of a home (s1) may be an exception (CONTRACT §13)');
  }
  // the reason holds: nothing to choose (no parts), the reference is one wire, the goal is Y = A and the brief (not the
  // goal: r4-hints repair NP-2) says one wire is missing. The 说明 wording proposed for ui.js (CONTRACT §6) rests on
  // level data only, which a story text pack cannot change: 「第一关「接通」…那一关只要接一根导线」.
  const m1 = L('mos-1');
  assert.equal(SPICE.LEVELS[0], m1, 'mos-1 is the first level');
  assert.equal(m1.title, '接通', 'mos-1 is titled 接通');
  assert.deepEqual(m1.palette, [], 'mos-1 has an empty 零件栏');
  assert.equal(m1.solution.comps.length, 0, 'the mos-1 reference has no parts');
  assert.deepEqual(m1.solution.wires.map(w => wireKey(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin)), [wireKey('IN:A.P', 'OUT:Y.P')]);
  assert.match(m1.goal, /^Y = A：/, 'the goal says Y = A');
  assert.match(SPICE.LEVEL_STORY['mos-1'].brief, /缺了一根导线/, 'the brief says one wire is missing');
  assert.match(m1.hints[2], /「运行测试」/, 'mos-1 hint 3 stays a how-to that ends on 「运行测试」');
});

// r4-hints repair NP-2: the 说明 says that the last hint only points the way, which is untrue for the exceptions unless
// The first three clues still leave a real step. Advanced hints and answers are opt-in.
test('hint steps: the manual distinguishes wiring lessons and the fourth and sixth answers', () => {
  const zh = require(path.join(__dirname, '..', 'src', 'i18n', 'zh-CN.js')).I18N_ZH || globalThis.SPICE.I18N_ZH;
  const manual = zh['manual.hints'];
  assert.match(manual, /前三条.*思路/);
  assert.match(manual, /「接通」和「验货」.*接线/);
  assert.match(manual, /支线只有三条提示，不提供参考答案/);
  assert.match(manual, /主线.*第四条.*第六条.*完整解法/);
  assert.match(zh['ui.hint.reveal'], /\{n\}.*正确答案/);
  for (const id of Object.keys(EXCEPTIONS)) assert.ok(id === 'mos-1' || L(id).side === 1, id);
});

for (const [id, s] of Object.entries(STEPS)) {
  test('hint steps: ' + id + ' leaves the player the step (' + s.step + ')', () => {
    const hints = L(id).hints.slice(0, 3);
    assert.equal(hints.length, 3, id + ' has three opening clues');
    hints.forEach((h, i) => {
      for (const re of s.give.concat(s.hintsOnly || [])) assert.ok(!re.test(h), id + ' hint ' + (i + 1) + ' prints the step (' + re + '): ' + h);
    });
    for (const t of shownText(id, !GUIDED.includes(id))) {
      for (const re of s.give) assert.ok(!re.test(t), id + ': text the player reads besides the hints prints the step (' + re + '): ' + t);
    }
  });
}

// ---------------------------------------------------------------- the hints' claims, in the simulator
test('hint steps: gate-2 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-2', 2, /再做一次“非”就能把上一次抵消掉，两次“非”等于没有“非”，就像数学里的负负得正。零件栏里刚好有一个非门（NOT）。/);
  says('gate-2', 3, /把两把钥匙 A 和 B 都接进与非门，再直接接到 Y，真值表四行结果全都反了。那这个非门应该接在什么位置，才能把四行一起扳回来？/);
  const nandY = run('gate-2', circ([['X1', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.ok(nandY.rows.every(r => r.actual.Y === 1 - r.expected.Y), 'H3: NAND straight to Y gets all four rows reversed');
  const outNot = run('gate-2', circ([['X1', 'NAND'], ['X2', 'NOT']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'X2.Y-OUT:Y.P']));
  assert.equal(outNot.stars, 3, 'the NOT after the NAND: ★★★');
  const inNot = run('gate-2', circ([['X1', 'NAND'], ['X2', 'NOT'], ['X3', 'NOT']],
    ['IN:A.P-X2.A', 'IN:B.P-X3.A', 'X2.Y-X1.A', 'X3.Y-X1.B', 'X1.Y-OUT:Y.P']));
  assert.equal(inNot.passed, false, 'NOTs on the inputs instead do not flip the four rows back');
  assert.ok(L('gate-2').palette.includes('NOT'), 'H2: the palette has a NOT');
});

test('hint steps: gate-4 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-4', 2, /可以先照着「或门」那一关，用 NOT、NOT、NAND 搭出“或”，再接一个 NOT 取反。这样四个零件就能算出 Y，但控制盒只放得下 3 块，所以得省掉一块。/);
  says('gate-4', 3, /在 NOT、NOT、NAND、NOT 这四个零件里，有两个连在一起的零件合起来正好就是零件栏里的另一块芯片。到底是哪两个？换掉它就是三星解法。/);
  const lv = L('gate-4');
  const four = run('gate-4', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NAND'], ['X4', 'NOT']],
    ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-X4.A', 'X4.Y-OUT:Y.P']));
  assert.ok(four.rows.every(r => r.passed), 'H2: NOT, NOT, NAND, NOT computes Y on every row');
  assert.ok(!four.passed && four.errors.some(e => /零件放太多/.test(e)), 'H2: … but four parts do not fit (maxParts 3)');
  // H3: of the connected pairs in that chain, only NAND → NOT is one palette chip (AND)
  const table = f => [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => f(a, b)).join('');
  const NAND = (a, b) => SPICE.LIB.NAND.eval([a, b])[0], NOT = a => SPICE.LIB.NOT.eval([a])[0];
  const chips = lv.palette.filter(t => SPICE.LIB[t].pins.filter(p => p.dir === 'in').length === 2)
    .map(t => [t, table((a, b) => SPICE.LIB[t].eval([a, b])[0])]);
  const same = f => chips.filter(([, tt]) => tt === table(f)).map(([t]) => t);
  assert.deepEqual(same((a, b) => NOT(NAND(a, b))), ['AND'], 'NAND then NOT is the AND chip');
  assert.deepEqual(same((a, b) => NAND(NOT(a), b)), [], 'a NOT into one NAND input is no chip');
  const nna = run('gate-4', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.equal(nna.stars, 3, 'H3: with that pair swapped for one AND: ★★★');
});

test('hint steps: gate-5 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-5', 2, /用 3 个零件搭出 Y = \(A 或 B\) 且 与非\(A, B\) 就能过关。想拿三星？与非\(A, 非B\) 只在 A=1、B=0 时输出 0。给 A=0、B=1 也配一个，最后用与非门汇总。/);
  says('gate-5', 3, /用两个探测器需要加两个非门，一共 5 个零件。只用 4 块与非门的关键在于：当 A=1 时，与非\(A, B\) 的结果和 非B 一样吗？那当 B=1 时，它又和谁一样？/);
  const pass = run('gate-5', circ([['X1', 'OR'], ['X2', 'NAND'], ['X3', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.ok(pass.passed && pass.metrics.parts === 3, 'H2: (A 或 B) 且 与非(A, B) passes with 3 parts');
  const det = run('gate-5', circ([['X1', 'NOT'], ['X2', 'NAND']], ['IN:B.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(det.rows.every(r => (r.actual.Y === 0) === (r.inputs.A === 1 && r.inputs.B === 0)), 'H2: 与非(A, 非B) is 0 only at A=1, B=0');
  const five = run('gate-5', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NAND'], ['X4', 'NAND'], ['X5', 'NAND']],
    ['IN:B.P-X1.A', 'IN:A.P-X2.A', 'IN:A.P-X3.A', 'X1.Y-X3.B', 'X2.Y-X4.A', 'IN:B.P-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X5.Y-OUT:Y.P']));
  assert.ok(five.passed && five.metrics.parts === 5 && five.stars === 2, 'H3: two detectors on NOTs + a collector: 5 parts, ★★');
  const nand = run('gate-5', circ([['X1', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P'])).rows;
  assert.ok(nand.filter(r => r.inputs.A === 1).every(r => r.actual.Y === 1 - r.inputs.B), 'H3: at A=1, 与非(A, B) = 非B');
  assert.ok(nand.filter(r => r.inputs.B === 1).every(r => r.actual.Y === 1 - r.inputs.A), 'H3: at B=1, 与非(A, B) = 非A');
  const shared = run('gate-5', circ([['X1', 'NAND'], ['X2', 'NAND'], ['X3', 'NAND'], ['X4', 'NAND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'X1.Y-X3.A', 'IN:B.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P']));
  assert.equal(shared.stars, 3, 'one shared 与非(A, B) in place of both NOTs: 4 NANDs, ★★★');
});

// Every circuit of at most maxParts palette parts with total cost <= costCap, built from the level's inputs
// (an input pin may be left open: it reads 0), using the simulator's own part functions (SPICE.LIB[t].eval).
// Returns the circuits with a signal equal to output `out` on every test row.
function circuitsFor(id, out, maxParts, costCap) {
  const lv = L(id), LIB = SPICE.LIB, rows = lv.tests;
  const start = lv.inputs.map(n => rows.map(t => (t.inputs[n] ? 1 : 0))).concat([rows.map(() => 0)]);
  const want = rows.map(t => t.expected[out]).join('');
  const types = lv.palette.filter(t => LIB[t].mode === 'gate');
  const hits = [];
  (function rec(sigs, parts, cost) {
    if (parts.length === maxParts) return;
    for (const t of types) {
      if (cost + LIB[t].cost > costCap) continue;
      const nIn = LIB[t].pins.filter(p => p.dir === 'in').length;
      (function pick(chosen) {
        if (chosen.length < nIn) { for (let i = 0; i < sigs.length; i++) pick(chosen.concat([i])); return; }
        const outs = rows.map((_, r) => LIB[t].eval(chosen.map(i => sigs[i][r])));
        const added = outs[0].map((_, o) => outs.map(v => v[o]));
        const desc = parts.concat([t + '(' + chosen.join(',') + ')']);
        if (added.some(col => col.join('') === want)) hits.push(desc.join(' '));
        rec(sigs.concat(added), desc, cost + LIB[t].cost);
      })([]);
    }
  })(start, [], 0);
  return hits;
}

test('hint steps: gate-7 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-7', 2, /可以想成两路开关：“B 通过”是 B 且 S，“A 通过”也是一个“且”，把这两路“或”起来就能过关。想更省更快的话，就和「同或门」一样用与非门当探测器来汇总。/);
  says('gate-7', 3, /三星解法刚好用 4 个零件：两个探测器、一个汇总，还多出一个。“A 通过”的探测器要在 S=0、A=1 时输出 0，可是与非门要两个输入都是 1 才出 0，多出的零件怎么用？/);
  const lv = L('gate-7');
  const pass = run('gate-7', circ([['X1', 'NOT'], ['X2', 'AND'], ['X3', 'AND'], ['X4', 'OR']],
    ['IN:S.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:B.P-X3.A', 'IN:S.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P']));
  assert.ok(pass.passed, 'H2: two “且” paths and an “或” pass');
  const noInv = run('gate-7', circ([['X2', 'AND'], ['X3', 'AND'], ['X4', 'OR']],
    ['IN:A.P-X2.A', 'IN:S.P-X2.B', 'IN:B.P-X3.A', 'IN:S.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P']));
  assert.equal(noInv.passed, false, '“A 通过” needs S inverted: without it the level fails');
  const dA = run('gate-7', circ([['X1', 'NAND']], ['IN:A.P-X1.A', 'IN:S.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.ok(!dA.rows.every(r => (r.actual.Y === 0) === (r.inputs.S === 0 && r.inputs.A === 1)), 'H3: 与非(A, S) is not the A detector');
  // H3 「三星解法正好 4 个零件」: ★★★ needs cost <= par cost, every part costs >= 1, and no circuit of 3 parts or fewer
  // within that cost computes Y, so every ★★★ circuit has exactly 4 parts.
  const P = SPICE.runLevel(lv, { comps: [], wires: [] }).par;
  assert.equal(P.cost, 4, 'gate-7 par cost is 4');
  assert.ok(lv.palette.every(t => SPICE.LIB[t].cost >= 1), 'every part costs at least 1');
  assert.deepEqual(circuitsFor('gate-7', 'Y', 3, P.cost), [], 'no circuit of 3 parts or fewer with cost <= 4 computes Y');
  const full = run('gate-7', circ([['X1', 'NOT'], ['X2', 'NAND'], ['X3', 'NAND'], ['X4', 'NAND']],
    ['IN:S.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:S.P-X3.A', 'IN:B.P-X3.B', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Y.P']));
  assert.ok(full.stars === 3 && full.metrics.parts === 4, 'NOT on S, two detectors, a NAND collector: 4 parts, ★★★');
});

test('hint steps: add-2 claims hold and the hinted circuit gets ★★★', () => {
  says('add-2', 3, /两个 HA 的进位 C 不能直接连到同一个 COUT 上，因为两个输出不能接在同一个节点。再加一个门把它们合起来，3 个零件就能拿三颗星。先看 1\+1\+0 和 0\+1\+1 分别是哪个 HA 出了进位？/);
  const base = ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-X2.A', 'IN:CIN.P-X2.B', 'X2.S-OUT:S.P'];
  const both = run('add-2', circ([['X1', 'HA'], ['X2', 'HA']], base.concat(['X1.C-OUT:COUT.P', 'X2.C-OUT:COUT.P'])));
  const msg = both.errors.join(' ') + ' ' + both.rows.map(r => r.message || '').join(' ');
  assert.ok(!both.passed && /接在了一起|同一个节点/.test(msg), 'H3: both carries straight on COUT is refused');
  const carry = (A, B, CIN, pin) => SPICE.simulate(L('add-2'), circ([['X1', 'HA'], ['X2', 'HA']], base.concat([pin + '-OUT:COUT.P'])), { A, B, CIN }).outputs.COUT;
  assert.deepEqual([carry(1, 1, 0, 'X1.C'), carry(1, 1, 0, 'X2.C')], [1, 0], 'H3: 1+1+0 carries from the first HA');
  assert.deepEqual([carry(0, 1, 1, 'X1.C'), carry(0, 1, 1, 'X2.C')], [0, 1], 'H3: 0+1+1 carries from the second HA');
  const withOr = run('add-2', circ([['X1', 'HA'], ['X2', 'HA'], ['X3', 'OR']], base.concat(['X1.C-X3.A', 'X2.C-X3.B', 'X3.Y-OUT:COUT.P'])));
  assert.ok(withOr.stars === 3 && withOr.metrics.parts === 3, 'H3: one more gate (OR) on the two carries: 3 parts, ★★★');
});

test('hint steps: add-3 claims hold and the hinted circuit gets ★★★', () => {
  says('add-3', 2, /每一列各用一个加法零件：高一列要加 A1、B1 和低位送来的进位，所以用 FA，进位接进它的 CIN。最低位也放一个 FA 的话就能过关。/);
  says('add-3', 3, /用两个 FA 虽然能过关，但只能拿一颗星；其实 2 个零件就能拿三颗星。比较一下这两列，它们真正需要相加的数是一样多的吗？/);
  const twoFA = run('add-3', circ([['X1', 'FA'], ['X2', 'FA']], ['IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
    'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.COUT-X2.CIN', 'X2.S-OUT:S1.P', 'X2.COUT-OUT:S2.P']));
  assert.ok(twoFA.passed && twoFA.stars === 1, 'H2/H3: two FAs (lowest CIN open) pass with one star');
  // H3 「每一列真正要加的数一样多吗？」: no. The lowest column adds only A0 and B0: its FA, with CIN open (reads 0),
  // gives the same S and carry as a part that adds two numbers (the HA) on every row …
  const FA = (a, b, c) => SPICE.LIB.FA.eval([a, b, c]), HA = (a, b) => SPICE.LIB.HA.eval([a, b]);
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) assert.deepEqual(FA(a, b, 0), HA(a, b), 'an FA with CIN = 0 adds like an HA: ' + a + '+' + b);
  // … while the higher column adds three numbers: an HA there has no input for the carry, so swapping that FA fails
  const haHigh = run('add-3', circ([['X1', 'FA'], ['X2', 'HA']], ['IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
    'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X2.S-OUT:S1.P', 'X2.C-OUT:S2.P']));
  assert.equal(haHigh.passed, false, 'an HA in the higher column (no carry in) fails');
  const haFA = run('add-3', circ([['X1', 'HA'], ['X2', 'FA']], ['IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.S-OUT:S0.P',
    'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.C-X2.CIN', 'X2.S-OUT:S1.P', 'X2.COUT-OUT:S2.P']));
  assert.ok(haFA.stars === 3 && haFA.metrics.parts === 2, 'H3: 2 parts get ★★★ (an HA for the lowest column, its C into the FA’s CIN)');
  assert.ok(L('add-3').palette.includes('HA'), 'the HA is in the add-3 palette');
});

test('hint steps: mos-4 claims hold and the hinted circuit gets ★★★', () => {
  says('mos-4', 2, /PMOS 的 S 接 VDD、D 接 Y；NMOS 的 D 接 Y、S 接 GND/);
  says('mos-4', 3, /A=0 时 Y=1，A=1 时 Y=0。每种情况下只能有一只管子导通，两只都通就会短路。那么 A=0 时该哪只导通，A=1 时又是哪只？照它们的导通条件，两个栅极 G 各该接哪里？/);
  const ds = ['M1.S-VDD.P', 'M1.D-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.S-GND.P']; // H2's wiring
  const sig = { A: 'IN:A.P', VDD: 'VDD.P', GND: 'GND.P', Y: 'OUT:Y.P' };
  const passing = [];
  for (const gp of Object.keys(sig)) for (const gn of Object.keys(sig)) {
    const r = run('mos-4', circ([['M1', 'PMOS'], ['M2', 'NMOS']], ds.concat([sig[gp] + '-M1.G', sig[gn] + '-M2.G'])));
    if (r.passed) passing.push(gp + '/' + gn + ' ' + r.stars);
  }
  assert.deepEqual(passing, ['A/A 3'], 'with H2’s D/S wires only both gates on A pass, with ★★★');
  const bothOn = run('mos-4', circ([['M1', 'PMOS'], ['M2', 'NMOS']], ds.concat(['GND.P-M1.G', 'VDD.P-M2.G'])));
  assert.ok(!bothOn.passed && bothOn.rows.some(r => /短路/.test(r.message || '')), 'H3: both conducting is a short');
});

// ---------------------------------------------------------------- r4-hints: the claims of the rewritten hints
// mos-2 / mos-3: H1 gives the conduction condition, H2 the D/S wires, H3 which state each row needs. With H2's
// wires only the gate on A passes both rows, with ★★★; on, the transistor beats the resistor, off, the resistor wins.
function gateChoices(id, type, ds) {
  const sig = { A: 'IN:A.P', VDD: 'VDD.P', GND: 'GND.P', Y: 'OUT:Y.P', open: null };
  const res = {};
  for (const [k, s] of Object.entries(sig)) res[k] = run(id, circ([['M1', type]], ds.concat(s ? [s + '-M1.G'] : [])));
  return res;
}

test('hint steps: mos-2 claims hold and the hinted circuit gets ★★★', () => {
  says('mos-2', 2, /让 NMOS 守在 Y 和 GND 之间，也就是 D 接 Y、S 接 GND。只要它导通，就能抢过电阻把 Y 拽到 0。那你觉得它该在什么时候导通呢？/);
  says('mos-2', 3, /门口有人（A=1）时灯要灭，所以 NMOS 得导通；没人（A=0）时灯要亮，它得断开。照这个条件，栅极 G 接哪个信号，两行结果才都对？/);
  const lv = L('mos-2');
  assert.deepEqual(lv.tests.map(t => [t.inputs.A, t.expected.Y]), [[0, 1], [1, 0]], 'H3: 有人 (A=1) the lamp is off, 没人 (A=0) on');
  const r = gateChoices('mos-2', 'NMOS', ['M1.D-OUT:Y.P', 'M1.S-GND.P']);
  assert.deepEqual(r.VDD.rows.map(x => x.actual.Y), [0, 0], 'H2/H3: a conducting NMOS (G=1) pulls Y to 0 against the resistor');
  assert.deepEqual(r.GND.rows.map(x => x.actual.Y), [1, 1], 'H3: an NMOS that is off (G=0) leaves Y to the resistor: 1');
  assert.deepEqual(Object.keys(r).filter(k => r[k].passed), ['A'], 'with H2’s wires only the gate on A passes');
  assert.equal(r.A.stars, 3, 'G on A: ★★★');
});

test('hint steps: mos-3 claims hold and the hinted circuit gets ★★★', () => {
  says('mos-3', 2, /这次电阻把 Y 往 0 拉，所以要让 PMOS 接在 VDD 和 Y 之间：S 接 VDD，D 接 Y。只要它一导通，Y 就会连上 VDD，灯就亮。那它该在什么时候导通？/);
  says('mos-3', 3, /电量不足（A=0）时灯要亮，PMOS 得导通；电量正常（A=1）时灯要灭，它得断开。照它的导通条件，栅极 G 接哪个信号，两行结果才都对？/);
  const lv = L('mos-3');
  assert.deepEqual(lv.tests.map(t => [t.inputs.A, t.expected.Y]), [[0, 1], [1, 0]], 'H3: 电量不足 (A=0) the lamp is on, 正常 (A=1) off');
  const r = gateChoices('mos-3', 'PMOS', ['M1.S-VDD.P', 'M1.D-OUT:Y.P']);
  assert.deepEqual(r.GND.rows.map(x => x.actual.Y), [1, 1], 'H2/H3: a conducting PMOS (G=0) pushes Y to 1 against the resistor');
  assert.deepEqual(r.VDD.rows.map(x => x.actual.Y), [0, 0], 'H3: a PMOS that is off (G=1) leaves Y to the resistor: 0');
  assert.deepEqual(Object.keys(r).filter(k => r[k].passed), ['A'], 'with H2’s wires only the gate on A passes');
  assert.equal(r.A.stars, 3, 'G on A: ★★★');
});

test('hint steps: mos-5 claims hold and the hinted circuit gets ★★★', () => {
  says('mos-5', 1, /只有一行要把 Y 接到 GND/, /其余三行要把 Y 接到 VDD/);
  says('mos-5', 2, /两只管子排成纵队、首尾相接叫串联，两只都导通整条路才通，效果像“且”。两只并肩站、两头分别接在一起叫并联，任一只导通就通，效果像“或”。接 GND 和接 VDD 各该用哪种？/);
  says('mos-5', 3, /只用 4 只管子就能拿三颗星：每路各两只，栅极一只接 A、一只接 B。A=1、B=0 时两路各有一只通、一只断，但这时 Y 必须接到 VDD 不能接到 GND。那么哪一路排纵队，哪一路并肩站？/);
  const lv = L('mos-5');
  // two NMOS N1 (gate A), N2 (gate B) between Y and GND; two PMOS P1 (gate A), P2 (gate B) between VDD and Y
  const gnd = { series: ['OUT:Y.P-N1.D', 'N1.S-N2.D', 'N2.S-GND.P'], parallel: ['OUT:Y.P-N1.D', 'OUT:Y.P-N2.D', 'N1.S-GND.P', 'N2.S-GND.P'] };
  const vdd = { series: ['VDD.P-P1.S', 'P1.D-P2.S', 'P2.D-OUT:Y.P'], parallel: ['VDD.P-P1.S', 'VDD.P-P2.S', 'P1.D-OUT:Y.P', 'P2.D-OUT:Y.P'] };
  const nG = ['IN:A.P-N1.G', 'IN:B.P-N2.G'], pG = ['IN:A.P-P1.G', 'IN:B.P-P2.G'];
  const N = [['N1', 'NMOS'], ['N2', 'NMOS']], P = [['P1', 'PMOS'], ['P2', 'PMOS']];
  const rows = [[0, 0], [0, 1], [1, 0], [1, 1]];
  const alone = (parts, wires) => rows.map(([A, B]) => SPICE.simulate(lv, circ(parts, wires), { A, B }).outputs.Y).join('');
  // H2: a series pair connects only when both conduct, a parallel pair when either does
  assert.equal(alone(N, gnd.series.concat(nG)), 'ZZZ0', 'NMOS in series reach GND only at A=1, B=1');
  assert.equal(alone(N, gnd.parallel.concat(nG)), 'Z000', 'NMOS in parallel reach GND when either conducts');
  assert.equal(alone(P, vdd.series.concat(pG)), '1ZZZ', 'PMOS in series reach VDD only at A=0, B=0');
  assert.equal(alone(P, vdd.parallel.concat(pG)), '111Z', 'PMOS in parallel reach VDD when either conducts');
  // H1: Y goes to GND on one row only, to VDD on the other three
  assert.deepEqual(lv.tests.map(t => t.expected.Y), [1, 1, 1, 0], 'H1: one row 0, three rows 1');
  // H3: at A=1, B=0 each path has one transistor on and one off, and Y must be 1; that row tells the four shapes apart
  const at = lv.tests.findIndex(t => t.inputs.A === 1 && t.inputs.B === 0);
  assert.equal(lv.tests[at].expected.Y, 1, 'H3: at A=1, B=0 Y must reach VDD, not GND');
  const passing = [];
  for (const [g, gw] of Object.entries(gnd)) for (const [v, vw] of Object.entries(vdd)) {
    const r = run('mos-5', circ(N.concat(P), gw.concat(vw, nG, pG)));
    if (r.passed) passing.push(g + '/' + v + ' ' + r.stars + ' ' + r.metrics.parts);
    else assert.equal(r.rows[at].passed, false, g + ' to GND, ' + v + ' to VDD fails at A=1, B=0');
  }
  assert.deepEqual(passing, ['series/parallel 3 4'], 'H3: only 纵队 to GND and 并肩 to VDD pass: 4 parts, ★★★');
});

test('hint steps: gate-1 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-1', 2, /两个输入相同时，1 与非 1 等于 0，0 与非 0 等于 1，输出总是和输入相反，正好是“非”。所以关键是让两个输入永远一样。/);
  says('gate-1', 3, /如果只把开关 A 接到一个输入引脚上，另一个空着会按 0 算，结果与非门一直输出 1，灯一直亮着。想让两个输入永远一样，空着的那个脚该接到哪里？/);
  for (const pin of ['A', 'B']) {
    const one = run('gate-1', circ([['X1', 'NAND']], ['IN:A.P-X1.' + pin, 'X1.Y-OUT:Y.P']));
    assert.deepEqual(one.rows.map(r => r.actual.Y), [1, 1], 'H3: A on input ' + pin + ' only, the other open (0): the NAND always gives 1, the lamp stays on');
  }
  const NAND = (a, b) => SPICE.LIB.NAND.eval([a, b])[0];
  assert.deepEqual([NAND(1, 1), NAND(0, 0)], [0, 1], 'H2: 1 与非 1 = 0, 0 与非 0 = 1');
  const both = run('gate-1', circ([['X1', 'NAND']], ['IN:A.P-X1.A', 'IN:A.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.equal(both.stars, 3, 'both inputs on A: ★★★');
});

test('hint steps: gate-3 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-3', 2, /集合铃不响就是 非A 且 非B，反过来铃响就是 非\(非A 且 非B\)，这就是德·摩根定律。先照着这个式子搭出来，就可以过关了。/);
  says('gate-3', 3, /如果照着 非\(非A 且 非B\) 直接搭，需要 NOT、NOT、AND、NOT 一共四个零件，只能拿一颗星。三星解法只要三个零件，想想怎么省掉一块？/);
  const lv = L('gate-3');
  const four = run('gate-3', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'AND'], ['X4', 'NOT']],
    ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-X4.A', 'X4.Y-OUT:Y.P']));
  assert.ok(four.passed && four.metrics.parts === 4 && four.stars === 1, 'H2/H3: 非(非A 且 非B) built as NOT, NOT, AND, NOT passes with ★');
  // the step H3 leaves (how to save one part): of the connected pairs in that chain, only AND → NOT is one palette chip (NAND)
  const table = f => [[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => f(a, b)).join('');
  const AND = (a, b) => SPICE.LIB.AND.eval([a, b])[0], NOT = a => SPICE.LIB.NOT.eval([a])[0];
  const chips = lv.palette.filter(t => SPICE.LIB[t].pins.filter(p => p.dir === 'in').length === 2)
    .map(t => [t, table((a, b) => SPICE.LIB[t].eval([a, b])[0])]);
  const same = f => chips.filter(([, tt]) => tt === table(f)).map(([t]) => t);
  assert.deepEqual(same((a, b) => NOT(AND(a, b))), ['NAND'], 'AND then NOT is the NAND chip');
  assert.deepEqual(same((a, b) => AND(NOT(a), b)), [], 'a NOT into one AND input is no chip');
  const three = run('gate-3', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.ok(three.stars === 3 && three.metrics.parts === 3, 'the step: with that pair swapped for one NAND: 3 parts, ★★★');
  // 「得省掉一块」: no part of the four can simply go; dropping the last NOT (AND straight to Y) is the NOR, and dropping
  // the two NOTs in front (AND then NOT on A and B) is the NAND: so the part has to be saved by a merge
  const noLast = run('gate-3', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  const noFront = run('gate-3', circ([['X3', 'AND'], ['X4', 'NOT']], ['IN:A.P-X3.A', 'IN:B.P-X3.B', 'X3.Y-X4.A', 'X4.Y-OUT:Y.P']));
  assert.ok(!noLast.passed && !noFront.passed, 'dropping the last NOT, or the NOTs in front, fails');
  // 「三星解法只要三个」: ★★★ needs cost <= 3 and no circuit of 2 parts or fewer within that cost computes Y
  const P = SPICE.runLevel(lv, { comps: [], wires: [] }).par;
  assert.equal(P.cost, 3, 'gate-3 par cost is 3');
  assert.deepEqual(circuitsFor('gate-3', 'Y', 2, P.cost), [], 'no circuit of 2 parts or fewer with cost <= 3 computes Y');
});

test('hint steps: gate-6 claims hold and the hinted circuits get ★★★', () => {
  says('gate-6', 1, /用异或门再加一个非门就能过关，但信号会多等一级门。想更快的话换个思路：两位数“一样”只有两种情况，那就是都是 1，或者都是 0。/);
  says('gate-6', 2, /用与非门当“探测器”：与非\(A, B\) 只在 A 和 B 都是 1 时输出 0。给“都是 0”也配一个探测器，最后用一个与非门汇总，只要有一个探测器输出 0，Y 就会是 1。/);
  says('gate-6', 3, /最后汇总用的与非门算 1 级，所以两个探测器都必须控制在 2 级以内。与非\(A, B\) 只要 1 级；而“都是 0”的探测器只要在 A=0、B=0 时输出 0，2 级以内该怎么搭？/);
  const lv = L('gate-6');
  const P = SPICE.runLevel(lv, { comps: [], wires: [] }).par;
  const xorNot = run('gate-6', circ([['X1', 'XOR'], ['X2', 'NOT']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'X2.Y-OUT:Y.P']));
  assert.ok(xorNot.passed && xorNot.metrics.delay === P.delay + 1, 'H1: XOR + NOT passes, one level slower than the challenge');
  // H3: the collecting NAND is 1 level, so each detector has 2 levels; 与非(A, B) is 1 level
  assert.equal(P.delay, 3, 'the challenge: delay 3');
  assert.equal(SPICE.LIB.NAND.delay, 1, 'a NAND is 1 level');
  const det = run('gate-6', circ([['X1', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.ok(det.rows.every(r => (r.actual.Y === 0) === (r.inputs.A === 1 && r.inputs.B === 1)), 'H2: 与非(A, B) is 0 only when both are 1');
  // the both-0 detector, 0 only at A=0, B=0, in 2 levels: OR, or NOT, NOT and a NAND; both routes get ★★★
  const withDet = (parts, wires) => run('gate-6', circ([['X1', 'NAND'], ['X9', 'NAND']].concat(parts),
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X9.A', 'X9.Y-OUT:Y.P'].concat(wires)));
  const orDet = withDet([['X2', 'OR']], ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-X9.B']);
  const nnDet = withDet([['X2', 'NOT'], ['X3', 'NOT'], ['X4', 'NAND']], ['IN:A.P-X2.A', 'IN:B.P-X3.A', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-X9.B']);
  assert.equal(orDet.stars, 3, 'OR as the both-0 detector: ★★★');
  assert.equal(nnDet.stars, 3, 'NOT, NOT and a NAND as the both-0 detector: ★★★');
  const orAlone = run('gate-6', circ([['X2', 'OR']], ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(orAlone.rows.every(r => (r.actual.Y === 0) === (r.inputs.A === 0 && r.inputs.B === 0)), 'that detector is 0 only at A=0, B=0');
  const norDet = withDet([['X2', 'NOR']], ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-X9.B']);
  assert.equal(norDet.passed, false, 'a NOR there (1 at A=0, B=0) fails');
  const xorDet = withDet([['X2', 'XOR']], ['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-X9.B']);
  assert.ok(xorDet.passed && xorDet.metrics.delay > P.delay, 'an XOR there (3 levels) is too slow for ★★★');
});

test('hint steps: gate-8 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-8', 2, /每一对用一个与非门当探测器，那一对都赞成时它就输出 0。只要三个探测器里有一个输出 0，Y 就是 1。这需要一块三输入与非门，可零件栏里只有两输入与非门。/);
  says('gate-8', 3, /三输入与非门可以用两块零件拼出来：最后一块是两输入与非门，只在两个输入都是 1 时出 0。要让它只在三个探测器都是 1 时才出 0，两个输入各接什么？一共 5 个零件就够。/);
  const lv = L('gate-8');
  assert.deepEqual(SPICE.LIB.NAND.pins.filter(p => p.dir === 'in').length, 2, 'H2: the palette NAND has two inputs');
  // H3: two parts make a three-input NAND, the last one a two-input NAND: NAND(x, AND(y, z))
  const NAND = (a, b) => SPICE.LIB.NAND.eval([a, b])[0], AND = (a, b) => SPICE.LIB.AND.eval([a, b])[0];
  for (let m = 0; m < 8; m++) {
    const x = m >> 2 & 1, y = m >> 1 & 1, z = m & 1;
    assert.equal(NAND(x, AND(y, z)), x && y && z ? 0 : 1, 'NAND(x, AND(y, z)) is 0 only when x, y, z are all 1: ' + x + y + z);
  }
  // H2/H3: Y is 0 exactly when all three pair detectors give 1
  const NAND3 = (a, b, c) => [NAND(a, b), NAND(a, c), NAND(b, c)];
  for (const t of lv.tests) {
    const d = NAND3(t.inputs.A, t.inputs.B, t.inputs.C);
    assert.equal(t.expected.Y === 0, d.every(v => v === 1), 'Y = 0 exactly when every detector gives 1: ' + JSON.stringify(t.inputs));
  }
  const ref = run('gate-8', circ([['X1', 'NAND'], ['X2', 'NAND'], ['X3', 'NAND'], ['X4', 'AND'], ['X5', 'NAND']], [
    'IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B', 'IN:B.P-X3.A', 'IN:C.P-X3.B',
    'X1.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P']));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 5, 'three detectors, one detector and an AND of the other two into a NAND: 5 parts, ★★★');
});

test('hint steps: add-1 claims hold and the hinted circuit gets ★★★', () => {
  says('add-1', 2, /S 和 C 这两列各自正好是一个逻辑门的输出。C 那一列只在 1\+1 那一行是 1，两个都是 1 才为 1，正是你搭过的与门 AND。那 S 那一列又是哪个门？/);
  says('add-1', 3, /S 那一列按顺序是 0、1、1、0，也就是 A 和 B 怎样的时候它才是 1？这个门你在门电路层级搭过。两个门都要接 A 和 B，只用 2 个零件就能拿三颗星。/);
  const lv = L('add-1');
  assert.deepEqual(lv.tests.map(t => '' + t.inputs.A + t.inputs.B), ['00', '01', '10', '11'], 'the rows run 0+0, 0+1, 1+0, 1+1');
  assert.deepEqual(lv.tests.map(t => t.expected.C), [0, 0, 0, 1], 'H2: C is 1 only on the 1+1 row');
  assert.deepEqual(lv.tests.map(t => t.expected.S), [0, 1, 1, 0], 'H3: the S column reads 0、1、1、0');
  const AND = (a, b) => SPICE.LIB.AND.eval([a, b])[0], XOR = (a, b) => SPICE.LIB.XOR.eval([a, b])[0];
  assert.ok(lv.tests.every(t => AND(t.inputs.A, t.inputs.B) === t.expected.C), 'H2: the C column is the AND gate');
  assert.ok(lv.tests.every(t => XOR(t.inputs.A, t.inputs.B) === t.expected.S), 'the S column is the XOR gate');
  const g5 = L('gate-5');
  assert.ok(g5.tier === 'gate' && /^Y = A 异或 B/.test(g5.goal) && g5.unlocks === 'XOR', 'H3: the player built that gate in the gate tier (gate-5: Y = A 异或 B)');
  const two = run('add-1', circ([['X1', 'XOR'], ['X2', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:S.P', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:C.P']));
  assert.ok(two.stars === 3 && two.metrics.parts === 2, 'H3: both gates on A and B, 2 parts: ★★★');
});

// ---------------------------------------------------------------- v1.4: the 运算器 tier (tests/steps/alu.js)
const rowAt = (lv, vals) => lv.tests.findIndex(t => Object.entries(vals).every(([k, v]) => t.inputs[k] === v));
const wiresEach = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();

test('hint steps: alu-1 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-1', 2, /每一位都要加三个数，所以用 FA。最低位的 FA 接 A0、B0 和开关 CIN，本位 S 接灯 S0；后面三位照样各放一个 FA。/);
  says('alu-1', 3, /四个 FA 就能拿三颗星，不过接完之后它们还在各算各的。把开关拨成 7 \+ 1 试试：最低位产生的那个进位 1，应该一路送到哪里去？/);
  const fas = [['X1', 'FA'], ['X2', 'FA'], ['X3', 'FA'], ['X4', 'FA']];
  const cols = wiresEach(4, i => ['IN:A' + i + '.P-X' + (i + 1) + '.A', 'IN:B' + i + '.P-X' + (i + 1) + '.B', 'X' + (i + 1) + '.S-OUT:S' + i + '.P']);
  // H2 as it reads: four FAs, one per column, the lowest on CIN; the others' CIN open and no COUT wired: each adds alone
  const alone = run('alu-1', circ(fas, cols.concat(['IN:CIN.P-X1.CIN'])));
  assert.equal(alone.passed, false, 'H3: four FAs that each add their own column do not pass');
  const lv = L('alu-1'), k = rowAt(lv, { A3: 0, A2: 1, A1: 1, A0: 1, B3: 0, B2: 0, B1: 0, B0: 1, CIN: 0 });
  assert.ok(k >= 0 && !alone.rows[k].passed, 'H3: the row 7 + 1 fails without the carry chain');
  const chain = run('alu-1', circ(fas, cols.concat(['IN:CIN.P-X1.CIN', 'X1.COUT-X2.CIN', 'X2.COUT-X3.CIN', 'X3.COUT-X4.CIN', 'X4.COUT-OUT:COUT.P'])));
  assert.ok(chain.stars === 3 && chain.metrics.parts === 4, 'H3: four FAs with the carry passed on get ★★★');
});

test('hint steps: alu-2 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-2', 1, /1111 \+ 1 = 10000/);
  says('alu-2', 2, /把 B 的四位各自取反（用 4 个 NOT），再和 A 一起送进 ADD4，输出 S 接 D，COUT 接 C。接好后拨成 5 − 3 试试看，D 算出来是几？/);
  says('alu-2', 3, /是不是刚好差了 1？把每一位取反得到的其实是 −B − 1，还得再补上一个 1。这个 1 该从哪里来，又从 ADD4 的哪个引脚进去呢？5 个零件就能拿三颗星。/);
  assert.equal((0b1111 + 1) % 16, 0, 'H1: 1111 + 1 = 10000 has 0 in its low four bits');
  const parts = [['X1', 'ADD4'], ['X2', 'NOT'], ['X3', 'NOT'], ['X4', 'NOT'], ['X5', 'NOT']];
  const ws = wiresEach(4, i => ['IN:A' + i + '.P-X1.A' + i, 'IN:B' + i + '.P-X' + (i + 2) + '.A', 'X' + (i + 2) + '.Y-X1.B' + i, 'X1.S' + i + '-OUT:D' + i + '.P'])
    .concat(['X1.COUT-OUT:C.P']);
  const lv = L('alu-2'), h2 = run('alu-2', circ(parts, ws));
  assert.equal(h2.passed, false, 'H2 alone (no +1) fails');
  const k = rowAt(lv, { A3: 0, A2: 1, A1: 0, A0: 1, B3: 0, B2: 0, B1: 1, B0: 1 });
  const D = ['D3', 'D2', 'D1', 'D0'].reduce((s, n) => s * 2 + h2.rows[k].actual[n], 0);
  assert.equal(D, 1, 'H2/H3: at 5 − 3 the circuit shows 1, one short of 2');
  const plus1 = run('alu-2', circ(parts, ws.concat(['VDD.P-X1.CIN'])));
  assert.ok(plus1.stars === 3 && plus1.metrics.parts === 5, 'H3: the 1 from VDD into CIN: 5 parts, ★★★');
});

test('hint steps: alu-3 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-3', 2, /不够减就说明 A 比 B 小，所以 LT 就是 C 取反。差的四位里只要有一个是 1，差就不是 0：可以用或门把 D3、D2、D1、D0 合起来得到这个信号。/);
  says('alu-3', 3, /“差不是 0”取反就是 EQ/, /7 个零件就能拿三颗星/);
  const sub = wiresEach(4, i => ['IN:A' + i + '.P-X1.A' + i, 'IN:B' + i + '.P-X1.B' + i]);
  const base = [['X1', 'SUB4'], ['X2', 'NOT'], ['X3', 'OR'], ['X4', 'OR'], ['X5', 'OR'], ['X6', 'NOT']];
  const ws = sub.concat(['X1.C-X2.A', 'X2.Y-OUT:LT.P', 'X1.D3-X3.A', 'X1.D2-X3.B', 'X1.D1-X4.A', 'X1.D0-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B',
    'X5.Y-X6.A', 'X6.Y-OUT:EQ.P']);
  const cOnly = run('alu-3', circ(base, ws.concat(['X1.C-OUT:GT.P'])));
  assert.equal(cOnly.passed, false, 'H3: GT is not C alone (C is 1 when A = B too)');
  const both = run('alu-3', circ(base.concat([['X7', 'AND']]), ws.concat(['X1.C-X7.A', 'X5.Y-X7.B', 'X7.Y-OUT:GT.P'])));
  assert.ok(both.stars === 3 && both.metrics.parts === 7, 'H3: C 且 “差不是 0” through one AND: 7 parts, ★★★');
});

test('hint steps: alu-4 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-4', 2, /用 4 个与门算出 A0B0、A1B0、A0B1、A1B1。最低位 P0 直接就是 A0B0；中间那一列是 A1B0 \+ A0B1，用一个 HA 相加，本位接 P1，进位送去高一列。/);
  says('alu-4', 3, /在高一列再用一个 HA 把刚才的进位加上 A1B1 也能过关，延迟达标，能拿两颗星。想拿三颗星可以看看：P3 只在哪一行是 1？那一行里第一个 HA 的进位是几？/);
  const ands = [['X1', 'AND'], ['X2', 'AND'], ['X3', 'AND'], ['X4', 'AND'], ['X5', 'HA']];
  const ws = ['IN:A1.P-X1.A', 'IN:B1.P-X1.B', 'IN:A1.P-X2.A', 'IN:B0.P-X2.B', 'IN:A0.P-X3.A', 'IN:B1.P-X3.B', 'IN:A0.P-X4.A', 'IN:B0.P-X4.B',
    'X4.Y-OUT:P0.P', 'X2.Y-X5.A', 'X3.Y-X5.B', 'X5.S-OUT:P1.P'];
  const twoHA = run('alu-4', circ(ands.concat([['X6', 'HA']]), ws.concat(['X1.Y-X6.A', 'X5.C-X6.B', 'X6.S-OUT:P2.P', 'X6.C-OUT:P3.P'])));
  assert.ok(twoHA.passed && twoHA.stars === 2, 'H3: a second HA for the high column passes with two stars');
  // H3: P3 is 1 on one row only (3 × 3), and the first HA's carry is 1 there and nowhere else
  const lv = L('alu-4');
  const p3 = lv.tests.filter(t => t.expected.P3 === 1);
  assert.deepEqual(p3.map(t => [t.inputs.A1, t.inputs.A0, t.inputs.B1, t.inputs.B0]), [[1, 1, 1, 1]], 'P3 is 1 only at 3 × 3');
  const AND = (a, b) => a & b;
  for (const t of lv.tests) {
    const c = AND(AND(t.inputs.A1, t.inputs.B0), AND(t.inputs.A0, t.inputs.B1));
    assert.equal(c, t.expected.P3, 'the first HA’s carry is P3 on every row');
  }
  const xor = run('alu-4', circ(ands.concat([['X6', 'XOR']]), ws.concat(['X1.Y-X6.A', 'X5.C-X6.B', 'X6.Y-OUT:P2.P', 'X5.C-OUT:P3.P'])));
  assert.ok(xor.stars === 3 && xor.metrics.parts === 6, 'the carry on P3 and one XOR for P2: 6 parts, ★★★');
});

test('hint steps: alu-5 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-5', 1, /依然可以像列竖式那样算：A × B0 写一行，A × B1 往左错开一位写下一行，然后两行对齐相加。每个部分积用一个与门，一共需要 8 个与门。/);
  says('alu-5', 3, /两行部分积塞进一个 ADD4 也能过关，延迟达标，能拿两颗星/);
  const parts = wiresEach(8, i => [['X' + (i + 1), 'AND']]);
  // X1..X4 = A0..A3 × B0, X5..X8 = A0..A3 × B1
  const pp = wiresEach(4, i => ['IN:A' + i + '.P-X' + (i + 1) + '.A', 'IN:B0.P-X' + (i + 1) + '.B', 'IN:A' + i + '.P-X' + (i + 5) + '.A', 'IN:B1.P-X' + (i + 5) + '.B']);
  const add4 = run('alu-5', circ(parts.concat([['X9', 'ADD4']]), pp.concat(['X1.Y-OUT:P0.P',
    'X2.Y-X9.A0', 'X3.Y-X9.A1', 'X4.Y-X9.A2', 'X5.Y-X9.B0', 'X6.Y-X9.B1', 'X7.Y-X9.B2', 'X8.Y-X9.B3',
    'X9.S0-OUT:P1.P', 'X9.S1-OUT:P2.P', 'X9.S2-OUT:P3.P', 'X9.S3-OUT:P4.P', 'X9.COUT-OUT:P5.P'])));
  assert.ok(add4.passed && add4.stars === 2, 'H3: the two rows into one ADD4 pass with two stars');
  // H3: the columns P1 and P4 add two numbers, P2 and P3 three (two partial products and the carry)
  const cols = [0, 1, 2, 3, 4].map(c => [0, 1, 2, 3].filter(i => i === c).length + [0, 1, 2, 3].filter(i => i + 1 === c).length);
  assert.deepEqual(cols, [1, 2, 2, 2, 1], 'partial products per column P0 … P4');
  const ref = run('alu-5', circ(parts.concat([['X9', 'HA'], ['X10', 'FA'], ['X11', 'FA'], ['X12', 'HA']]), pp.concat(['X1.Y-OUT:P0.P',
    'X2.Y-X9.A', 'X5.Y-X9.B', 'X9.S-OUT:P1.P', 'X3.Y-X10.A', 'X6.Y-X10.B', 'X9.C-X10.CIN', 'X10.S-OUT:P2.P',
    'X4.Y-X11.A', 'X7.Y-X11.B', 'X10.COUT-X11.CIN', 'X11.S-OUT:P3.P', 'X8.Y-X12.A', 'X11.COUT-X12.B', 'X12.S-OUT:P4.P', 'X12.C-OUT:P5.P'])));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 12, 'an HA for each column of two numbers, an FA for each of three: ★★★');
});

test('hint steps: alu-6 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-6', 1, /可以分成两半来做：F1=1 是算术运算，交给 FA 处理；F1=0 是逻辑运算，算出“与”和“或”。最后再用一个 MUX 按 F1 的值挑出 Y。/);
  says('alu-6', 2, /减法需要把 B 取反，而且只在 F0=1 的时候才取反，异或门正好能充当这样的“取反开关”。逻辑那两档要求 COUT 必须是 0，F1 正好能管住它。/);
  says('alu-6', 3, /逻辑那一半用与门、或门再加一个按 F0 选择的 MUX 也能过关，延迟达标，能拿两颗星。想拿三颗星可以看看：有个三输入零件，把第三个输入接 F0 就能一个顶三个。/);
  const arith = ['IN:B.P-X1.A', 'IN:F0.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:CIN.P-X2.CIN', 'X2.S-X4.B', 'IN:F1.P-X4.S', 'X4.Y-OUT:Y.P',
    'X2.COUT-X5.A', 'IN:F1.P-X5.B', 'X5.Y-OUT:COUT.P'];
  const half = [['X1', 'XOR'], ['X2', 'FA'], ['X4', 'MUX'], ['X5', 'AND']];
  const slow = run('alu-6', circ(half.concat([['X6', 'AND'], ['X7', 'OR'], ['X3', 'MUX']]), arith.concat([
    'IN:A.P-X6.A', 'IN:B.P-X6.B', 'IN:A.P-X7.A', 'IN:B.P-X7.B', 'X6.Y-X3.A', 'X7.Y-X3.B', 'IN:F0.P-X3.S', 'X3.Y-X4.A'])));
  assert.ok(slow.passed && slow.stars === 2, 'H3: AND, OR and a MUX for the logic half pass with two stars');
  const MAJ = (a, b, c) => SPICE.LIB.MAJ.eval([a, b, c])[0];
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) {
    assert.equal(MAJ(a, b, 0), a & b, 'MAJ(A, B, 0) = A 且 B');
    assert.equal(MAJ(a, b, 1), a | b, 'MAJ(A, B, 1) = A 或 B');
  }
  const maj = run('alu-6', circ(half.concat([['X3', 'MAJ']]), arith.concat(['IN:A.P-X3.A', 'IN:B.P-X3.B', 'IN:F0.P-X3.C', 'X3.Y-X4.A'])));
  assert.ok(maj.stars === 3 && maj.metrics.parts === 5, 'H3: one MAJ with F0 for the logic half: 5 parts, ★★★');
});

test('hint steps: alu-7 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-7', 2, /A − B = A \+ 非B \+ 1/, /用或门合起来再取反/);
  says('alu-7', 3, /如果最低位的 CIN 空着没接，做减法的每一行就都会少 1。它必须在减法时为 1、加法时为 0：对照一下四种算法的 F1F0，开关里其实有现成的。/);
  const slices = wiresEach(4, i => [['X' + (i + 1), 'ALU1']]).concat([['X5', 'OR'], ['X6', 'OR'], ['X7', 'NOR']]);
  const ws = wiresEach(4, i => ['IN:F1.P-X' + (i + 1) + '.F1', 'IN:F0.P-X' + (i + 1) + '.F0', 'IN:A' + i + '.P-X' + (i + 1) + '.A',
    'IN:B' + i + '.P-X' + (i + 1) + '.B', 'X' + (i + 1) + '.Y-OUT:Y' + i + '.P'])
    .concat(['X1.COUT-X2.CIN', 'X2.COUT-X3.CIN', 'X3.COUT-X4.CIN', 'X4.COUT-OUT:C.P', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X2.Y-X6.A', 'X1.Y-X6.B',
      'X5.Y-X7.A', 'X6.Y-X7.B', 'X7.Y-OUT:Z.P']);
  const lv = L('alu-7'), open = run('alu-7', circ(slices, ws));
  assert.equal(open.passed, false, 'H3: the lowest CIN open fails');
  const Y = r => ['Y3', 'Y2', 'Y1', 'Y0'].reduce((s, n) => s * 2 + r.actual[n], 0);
  const want = t => ['Y3', 'Y2', 'Y1', 'Y0'].reduce((s, n) => s * 2 + t.expected[n], 0);
  lv.tests.forEach((t, k) => {
    if (t.inputs.F1 === 1 && t.inputs.F0 === 1) assert.equal(Y(open.rows[k]), (want(t) + 15) % 16, 'H3: with CIN open every subtraction is one short');
    else assert.equal(Y(open.rows[k]), want(t), 'H3: the other three ops are right with CIN open');
  });
  const f0 = run('alu-7', circ(slices, ws.concat(['IN:F0.P-X1.CIN'])));
  assert.ok(f0.stars === 3 && f0.metrics.parts === 7, 'H3: switch F0 on the lowest CIN (1 for 减, 0 for 加): 7 parts, ★★★');
});

// ---------------------------------------------------------------- v1.5: the 时序与存储器 tier (sequence levels)
// what the lamps show in step k: the number of the named lamps, or 'X' while one of them is unknown
const lampsAt = (r, k, names) => names.reduce((s, n) => (s === 'X' || r.rows[k].actual[n] === 'X' ? 'X' : s * 2 + r.rows[k].actual[n]), 0);
const stepWhere = (id, f) => L(id).tests.findIndex((t, k) => k > 0 && f(t.inputs, L(id).tests[k - 1].inputs, t.expected));
const Q4 = ['Q3', 'Q2', 'Q1', 'Q0'];

test('hint steps: seq-1 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-1', 1, /想让电路记住状态，输出就得绕回来接到输入上，让回路咬住自己的尾巴。记住或非门的规律：只要有一个输入是 1，它的输出就一定是 0。/);
  says('seq-1', 2, /用两个或非门：一个输出 Q，一个输出 QN，把各自的输出接到对方的一个输入上，围成一个圈。剩下的两个输入引脚，一个接 S，一个接 R。/);
  says('seq-1', 3, /圈围好了，可是把 S 拨到 1 时灯 Q 反而灭了？因为或非门只要有一个输入变成 1，自己的输出就会被压成 0。想想 R=1 的时候，应该被压灭的是哪一盏灯？/);
  for (const [a, b] of [[0, 1], [1, 0], [1, 1]]) assert.equal(SPICE.LIB.NOR.eval([a, b])[0], 0, 'H1: NOR(' + a + ', ' + b + ') = 0');
  const ring = (forQ, forQN) => run('seq-1', circ([['X1', 'NOR'], ['X2', 'NOR']],
    ['X1.Y-OUT:Q.P', 'X2.Y-OUT:QN.P', 'X1.Y-X2.B', 'X2.Y-X1.B', 'IN:' + forQ + '.P-X1.A', 'IN:' + forQN + '.P-X2.A']));
  const other = ring('S', 'R'), set = stepWhere('seq-1', i => i.S === 1);
  assert.deepEqual([other.passed, other.rows[set].actual.Q, other.rows[set].actual.QN], [false, 0, 1], 'H3: with S on the gate of Q, S = 1 puts Q out');
  const right = ring('R', 'S');
  assert.ok(right.stars === 3 && right.metrics.parts === 2, 'H3: R on the gate of Q: 2 parts, ★★★');
});

test('hint steps: seq-2 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-2', 1, /「记住一位」里造好的 SR 锁存器正好能用上：S=1 时存下 1，R=1 时存下 0。在 E=0 的时候，必须让 S 和 R 全都是 0，它才会保持原来的值不变。/);
  says('seq-2', 2, /在 E=1 时，D=1 要变成 S=1，所以可以用一个与门把 D 和 E 合起来接到 S。至于 R 那一边，同样也得受开关 E 的控制。/);
  says('seq-2', 3, /如果只接好了 S，那 D 从 1 拨到 0 时 Q 还会一直亮着，因为没人给它复位。在 E=1 的时候，R 应该在 D 是几的时候变成 1 呢？4 个零件就能拿三颗星。/);
  assert.equal(L('seq-1').unlocks, 'SR', 'H1: 「记住一位」 makes the SR');
  // H1: the SR part does what the first level asks: 1 on S, 0 on R, and it keeps the bit while both are 0
  assert.equal(SPICE.runLevel(Object.assign({}, L('seq-1'), { palette: ['SR'] }), circ([['X1', 'SR']], ['IN:S.P-X1.S', 'IN:R.P-X1.R', 'X1.Q-OUT:Q.P', 'X1.QN-OUT:QN.P'])).passed, true);
  const set = ['IN:D.P-X1.A', 'IN:E.P-X1.B', 'X1.Y-X2.S', 'X2.Q-OUT:Q.P'];
  const half = run('seq-2', circ([['X1', 'AND'], ['X2', 'SR']], set));
  const drop = stepWhere('seq-2', (i, p, e) => p.D === 1 && i.D === 0 && i.E === 1);
  assert.deepEqual([half.passed, half.rows[drop].actual.Q, L('seq-2').tests[drop].expected.Q], [false, 1, 0], 'H3: with only S wired, Q stays lit when D goes to 0');
  const ref = run('seq-2', circ([['X1', 'AND'], ['X2', 'SR'], ['X3', 'NOT'], ['X4', 'AND']], set.concat(['IN:D.P-X3.A', 'X3.Y-X4.A', 'IN:E.P-X4.B', 'X4.Y-X2.R'])));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 4, 'H3: R = 非D 且 E: 4 parts, ★★★');
});

test('hint steps: seq-3 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-3', 1, /一个 D 锁存器在 E=1 期间一直是敞开的，D 一变 Q 就跟着变。如果想只在“那一下”取值，得把两个锁存器排成一队，像船闸的两道门那样轮流开合。/);
  says('seq-3', 2, /前面一个叫主锁存器，接输入 D；后面一个叫从锁存器，接主的 Q，从的 Q 再接到灯。两道门不能同时打开，所以一个的 E 直接接 CLK，另一个的 E 要先过一个非门。/);
  says('seq-3', 3, /哪一个直接接 CLK，哪一个先接非门呢？在 CLK=1 时灯 Q 会跟着主走，这时候主的门必须关上，新的 D 才进不来。3 个零件就能拿三颗星。/);
  const one = run('seq-3', circ([['X1', 'DLATCH']], ['IN:D.P-X1.D', 'IN:CLK.P-X1.E', 'X1.Q-OUT:Q.P']));
  const moves = stepWhere('seq-3', (i, p) => i.CLK === 1 && p.CLK === 1 && i.D !== p.D);
  assert.deepEqual([one.passed, one.rows[moves].actual.Q], [false, L('seq-3').tests[moves].inputs.D], 'H1: one latch lets D through while CLK = 1');
  const line = (master, slave) => run('seq-3', circ([['X1', 'NOT'], ['X2', 'DLATCH'], ['X3', 'DLATCH']],
    ['IN:CLK.P-X1.A', 'IN:D.P-X2.D', 'X2.Q-X3.D', 'X3.Q-OUT:Q.P', master + '-X2.E', slave + '-X3.E']));
  assert.equal(line('IN:CLK.P', 'X1.Y').passed, false, 'H3: the NOT on the slave takes D on the falling edge');
  const right = line('X1.Y', 'IN:CLK.P');
  assert.ok(right.stars === 3 && right.metrics.parts === 3, 'H3: the NOT on the master: 3 parts, ★★★');
});

test('hint steps: seq-4 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-4', 1, /四个 DFF 各自存一位数据，时钟 CLK 接到每一个 DFF 上。难点在于 LD=0 时要保持旧数，因为 DFF 每个上升沿都会取一次 D，躲不开。/);
  says('seq-4', 2, /不要去挡住时钟线：如果用与门把 CLK 和 LD 合起来，在 CLK=1 时 LD 一变就会多出一个假上升沿。应该让 DFF 每一拍都取值，只是把要取的数先挑好。/);
  says('seq-4', 3, /LD=1 时 DFF 该取新来的开关 D；那 LD=0 时它该取什么，存着的数才算没变？给每一位配一个 MUX 来挑选，8 个零件就能拿三颗星。/);
  const dff = wiresEach(4, b => [['X' + (b + 1), 'DFF']]), lamps = wiresEach(4, b => ['X' + (b + 1) + '.Q-OUT:Q' + b + '.P']);
  const straight = wiresEach(4, b => ['IN:D' + b + '.P-X' + (b + 1) + '.D']), clk = from => wiresEach(4, b => [from + '-X' + (b + 1) + '.CLK']);
  const bare = run('seq-4', circ(dff, straight.concat(lamps, clk('IN:CLK.P'))));
  const keep = stepWhere('seq-4', (i, p) => i.CLK === 1 && p.CLK === 0 && i.LD === 0);
  assert.equal(bare.firstFail, keep, 'H1: DFF alone fail at the first rising edge with LD = 0');
  const gated = run('seq-4', circ(dff.concat([['X5', 'AND']]), straight.concat(lamps, clk('X5.Y'), ['IN:CLK.P-X5.A', 'IN:LD.P-X5.B'])));
  const extra = stepWhere('seq-4', (i, p) => i.CLK === 1 && p.CLK === 1 && i.LD === 1 && p.LD === 0);
  assert.ok(extra > 0 && !gated.passed && gated.firstFail === extra, 'H2: with the clock gated, LD going to 1 while CLK = 1 is one more rising edge');
  const ref = run('seq-4', circ(dff.concat(wiresEach(4, b => [['X' + (b + 5), 'MUX']])), lamps.concat(clk('IN:CLK.P'),
    wiresEach(4, b => ['X' + (b + 1) + '.Q-X' + (b + 5) + '.A', 'IN:D' + b + '.P-X' + (b + 5) + '.B', 'IN:LD.P-X' + (b + 5) + '.S', 'X' + (b + 5) + '.Y-X' + (b + 1) + '.D']))));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 8, 'H3: LD = 0 picks the DFF\'s own Q: 8 parts, ★★★');
});

test('hint steps: seq-5 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-5', 1, /计数其实就是每一拍把“当前的数加 1”存回寄存器：从 REG4 的 Q 算出 Q \+ 1，再接回它的 D。REG4 每一拍都要收新数，所以它的 LD 直接接 VDD。/);
  says('seq-5', 2, /在「装入 D」和“加 1”之间二选一，可以给每一位放一个 MUX：LD=0 选 Q \+ 1，LD=1 选开关 D。用 ADD4 来算 Q \+ 1 也能过关，只是只有一颗星。/);
  says('seq-5', 3, /其实加 1 用不着 ADD4：Q0 取反，Q1 和 Q2 各用一个 HA 加上低位的进位，最高位 Q3 只要一个 XOR。NOT 没有进位引脚，Q0 是几的时候才会进位？9 个零件就能拿三颗星。/);
  assert.deepEqual(SPICE.LIB.NOT.pins.map(p => p.name), ['A', 'Y'], 'H3: the NOT has no carry pin');
  // X1 REG4, X2 … X5 the MUX of bit 0 … 3
  const frame = [['X1', 'REG4']].concat(wiresEach(4, b => [['X' + (b + 2), 'MUX']]));
  const load = ['VDD.P-X1.LD', 'IN:CLK.P-X1.CLK'].concat(wiresEach(4, b => ['IN:D' + b + '.P-X' + (b + 2) + '.B', 'IN:LD.P-X' + (b + 2) + '.S', 'X' + (b + 2) + '.Y-X1.D' + b, 'X1.Q' + b + '-OUT:Q' + b + '.P']));
  const add4 = run('seq-5', circ(frame.concat([['X6', 'ADD4']]), load.concat(['VDD.P-X6.CIN'], wiresEach(4, b => ['X1.Q' + b + '-X6.A' + b, 'X6.S' + b + '-X' + (b + 2) + '.A']))));
  assert.ok(add4.passed && add4.stars === 1, 'H2: ADD4 passes with one star');
  // H3: only Q0 = 1 makes a carry when 1 is added to it, so the carry is Q0 itself
  const plus1 = (bit3, s3) => run('seq-5', circ(frame.concat([['X6', 'NOT'], ['X7', 'HA'], ['X8', 'HA'], ['X9', bit3]]), load.concat(['X1.Q0-X6.A', 'X6.Y-X2.A',
    'X1.Q1-X7.A', 'X1.Q0-X7.B', 'X7.S-X3.A', 'X1.Q2-X8.A', 'X7.C-X8.B', 'X8.S-X4.A', 'X1.Q3-X9.A', 'X8.C-X9.B', s3 + '-X5.A'])));
  const ref = plus1('XOR', 'X9.Y');
  assert.ok(ref.stars === 3 && ref.metrics.parts === 9, 'H3: NOT, HA, HA, XOR with Q0 as the first carry: 9 parts, ★★★');
  assert.equal(plus1('HA', 'X9.S').stars, 2, 'H3: a third HA in place of the XOR costs one more: two stars, so the hint names the XOR');
});

test('hint steps: seq-6 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-6', 1, /每一格就是一个 REG4，两格一共放两个，把 DI 同时接到两个的 D 上。读出的时候按 A 挑出一格送到 DO，每一位各用一个 MUX 就行。/);
  says('seq-6', 2, /写入时只能改写第 A 格，所以两个 REG4 的 LD 不能直接都接 WE。不过时钟 CLK 两个都要接上，不要去挡住时钟线。/);
  says('seq-6', 3, /第 1 格的 LD 应该在 WE=1 且 A=1 的时候才是 1。那么第 0 格的 LD 又该在什么时候为 1 呢？9 个零件就能拿三颗星。/);
  const frame = [['X1', 'REG4'], ['X2', 'REG4']].concat(wiresEach(4, b => [['X' + (b + 3), 'MUX']]));   // word 0, word 1, read
  const common = ['IN:CLK.P-X1.CLK', 'IN:CLK.P-X2.CLK'].concat(wiresEach(4, b => ['IN:DI' + b + '.P-X1.D' + b, 'IN:DI' + b + '.P-X2.D' + b,
    'X1.Q' + b + '-X' + (b + 3) + '.A', 'X2.Q' + b + '-X' + (b + 3) + '.B', 'IN:A.P-X' + (b + 3) + '.S', 'X' + (b + 3) + '.Y-OUT:DO' + b + '.P']));
  assert.equal(run('seq-6', circ(frame, common.concat(['IN:WE.P-X1.LD', 'IN:WE.P-X2.LD']))).passed, false, 'H2: WE on both LD writes both words');
  const ref = run('seq-6', circ(frame.concat([['X7', 'NOT'], ['X8', 'AND'], ['X9', 'AND']]), common.concat(
    ['IN:WE.P-X9.A', 'IN:A.P-X9.B', 'X9.Y-X2.LD', 'IN:A.P-X7.A', 'X7.Y-X8.A', 'IN:WE.P-X8.B', 'X8.Y-X1.LD'])));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 9, 'H3: LD0 = WE 且 非A: 9 parts, ★★★');
});

test('hint steps: seq-7 claims hold and the hinted circuit gets ★★★', () => {
  says('seq-7', 1, /让 ALU4 负责算，让 REG4 负责记：把 REG4 的输出 Q 接回 ALU4 的 A 输入，再把 ALU4 的结果 Y 存回 REG4 的 D。B 和 F 直接接开关就行。/);
  says('seq-7', 2, /装入的时候 REG4 要收的是 B 而不是 Y，所以每一位放一个 MUX 按 LD 来挑。灯 Z 看的是存着的数：照「四位运算器」那一关的办法，先用或门合起来再取反。/);
  says('seq-7', 3, /如果 REG4 的 LD 只接开关 EN，装入的时候它就不会收数；如果只接开关 LD，做运算的时候又不会收。它到底在哪几种情况下都得收数？10 个零件就能拿三颗星。/);
  assert.equal(L('alu-7').title, '四位运算器');
  assert.match(L('alu-7').hints[1], /用或门合起来再取反/, 'H2: that level\'s hint puts the zero detector the same way');
  // X1 ALU4, X2 REG4, X3 … X6 the MUX of bit 0 … 3, X7 OR, X8 OR, X9 NOR for Z
  const parts = [['X1', 'ALU4'], ['X2', 'REG4']].concat(wiresEach(4, b => [['X' + (b + 3), 'MUX']]), [['X7', 'OR'], ['X8', 'OR'], ['X9', 'NOR']]);
  const ws = ['IN:F1.P-X1.F1', 'IN:F0.P-X1.F0', 'IN:CLK.P-X2.CLK'].concat(wiresEach(4, b => ['X2.Q' + b + '-X1.A' + b, 'IN:B' + b + '.P-X1.B' + b,
    'X1.Y' + b + '-X' + (b + 3) + '.A', 'IN:B' + b + '.P-X' + (b + 3) + '.B', 'IN:LD.P-X' + (b + 3) + '.S', 'X' + (b + 3) + '.Y-X2.D' + b, 'X2.Q' + b + '-OUT:Q' + b + '.P']),
    ['X2.Q3-X7.A', 'X2.Q2-X7.B', 'X2.Q1-X8.A', 'X2.Q0-X8.B', 'X7.Y-X9.A', 'X8.Y-X9.B', 'X9.Y-OUT:Z.P']);
  const loads = stepWhere('seq-7', (i, p) => i.CLK === 1 && p.CLK === 0 && i.LD === 1 && i.EN === 0);
  const computes = stepWhere('seq-7', (i, p) => i.CLK === 1 && p.CLK === 0 && i.LD === 0 && i.EN === 1);
  const onEN = run('seq-7', circ(parts, ws.concat(['IN:EN.P-X2.LD']))), onLD = run('seq-7', circ(parts, ws.concat(['IN:LD.P-X2.LD'])));
  assert.deepEqual([onEN.firstFail, lampsAt(onEN, loads, Q4)], [loads, 'X'], 'H3: LD of the REG4 on EN: nothing is loaded');
  assert.deepEqual([onLD.firstFail, lampsAt(onLD, computes, Q4)], [computes, lampsAt(onLD, computes - 1, Q4)], 'H3: … on LD: the result is not stored');
  const ref = run('seq-7', circ(parts.concat([['X10', 'OR']]), ws.concat(['IN:LD.P-X10.A', 'IN:EN.P-X10.B', 'X10.Y-X2.LD'])));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 10, 'H3: LD 或 EN: 10 parts, ★★★');
});

// ---------------------------------------------------------------- v1.6: the CANCER tier (levels in volts)
// the reference with other values: { R1: 1e3, … }; what the board shows at one point of the sweep
const valued = (id, set) => { const c = SPICE.cloneCircuit(L(id).solution); for (const k of Object.keys(set)) c.comps.find(x => x.id === k).value = set[k]; return c; };
const board = (id, c, x) => SPICE.analog.view(L(id), c, SPICE.analog.at(L(id), null, x));
const volt = (id, parts, wires, values) => { const c = circ(parts, wires); for (const x of c.comps) if (values && values[x.id]) x.value = values[x.id]; return c; };
const outAt = (r, name, x) => r.rows.find(q => Math.abs(q.inputs[name] - x) < 1e-9).actual.OUT;
// every pair of steps of the 档 that passes, with its stars
const pairsOf = (id, a, b, la, lb) => [].concat(...la.map(x => lb.map(y => [x, y, run(id, valued(id, { [a]: x, [b]: y }))]))).filter(q => q[2].passed).map(q => [q[0], q[1], q[2].stars]);

test('hint steps: can-1 claims hold and the hinted circuit gets ★★★', () => {
  says('can-1', 1, /两只电阻从 BAT 串联到 GND，流过它们的电流是一样的。阻值更大的那一只，两端的电压也更大，也就是说电压会按阻值大小分家。/);
  says('can-1', 2, /OUT 接在两只电阻相连的地方，量到的是接 GND 那只电阻两端的电压。你可以点一下电阻换个阻值，观察铅笔线怎么移动。/);
  says('can-1', 3, /OUT 只要三分之一，剩下的电压都归接 BAT 的那只电阻。那它应该是另一只的几倍呢？比例调对了再看功耗：电阻越大，白白流过的电流就越小。/);
  const steps = L('can-1').values.R;
  for (const [a, b] of [[20e3, 10e3], [10e3, 50e3], [1e3, 1e3]]) {
    const v = board('can-1', valued('can-1', { R1: a, R2: b }), 9);
    assert.ok(Math.abs(v.parts.R1.i - v.parts.R2.i) < 1e-9, 'H1: one current through both');
    assert.ok(Math.abs(v.parts.R1.v / v.parts.R2.v - a / b) < 1e-4, 'H1: the voltages divide as the resistors do');
    assert.ok(Math.abs(v.volts['OUT:OUT.P'] - v.parts.R2.v) < 1e-9, 'H2: OUT is the voltage of the resistor on GND');
  }
  // H3: the step left is the ratio. The two of the 零件栏 as they come fail; every pair that passes has 2 : 1
  assert.equal(run('can-1', valued('can-1', { R1: 10e3, R2: 10e3 })).passed, false, 'as placed: one value for both');
  const pairs = pairsOf('can-1', 'R1', 'R2', steps, steps);
  assert.deepEqual(pairs, [[2e3, 1e3, 2], [10e3, 5e3, 2], [20e3, 10e3, 3], [100e3, 50e3, 3]], 'H3: twice, and the larger pairs get ★★★');
});

test('hint steps: can-2 claims hold and the hinted circuit gets ★★★', () => {
  says('can-2', 1, /灯要从 OUT 取走电流，这股电流也得先流过接 BAT 的那只电阻。流过的电流变大了，那只电阻两端分走的电压也跟着变大，OUT 就会往下掉。/);
  says('can-2', 2, /两只电阻的阻值越小，灯电流造成的压降就越少。保持和「分压器」相同的比例，把两只电阻一起往小调，打印纸上的铅笔线就会慢慢变平。/);
  says('can-2', 3, /不过电阻越小，从电池直接白白流向 GND 的电流也就越大。铅笔线不用完全放平，试着从最小的阻值往回调，调到哪一档还稳稳留在绿色带子里呢？/);
  // two to one on the E6 steps, from the smallest up
  const pairs = [[220, 100], [330, 150], [470, 220], [680, 330], [1000, 470], [2200, 1000]];
  const rs = pairs.map(([a, b]) => run('can-2', valued('can-2', { R1: a, R2: b })));
  const sag = rs.map(r => outAt(r, 'LOAD', 0) - outAt(r, 'LOAD', 1.2e-3));
  pairs.forEach(([a, b], k) => {
    const v = board('can-2', valued('can-2', { R1: a, R2: b }), 1.2e-3);
    assert.ok(Math.abs(v.parts.R1.i - v.parts.R2.i - 1.2e-3) < 1e-9, 'H1: the current of the lamps comes through R1 too');
    if (k) assert.ok(sag[k] > sag[k - 1] && rs[k].metrics.power < rs[k - 1].metrics.power, 'H2, H3: larger resistors sag more and waste less');
  });
  // H3: the step left is which pair: coming from the smallest, the last that stays in the band
  assert.deepEqual(rs.map(r => r.stars), [2, 2, 3, 3, 0, 0], 'the smallest pairs pass too hot, 680 / 330 is the last');
  assert.deepEqual(pairsOf('can-2', 'R1', 'R2', L('can-2').values.R, L('can-2').values.R).map(p => p.slice(0, 2)), pairs.slice(0, 4), 'no other pair of steps passes');
});

test('hint steps: can-3 claims hold and the hinted circuit gets ★★★', () => {
  says('can-3', 1, /二极管就像一条单行道：A 端比 K 端高出约 0\.7 V 时电流才过得去，反过来就会堵死。如果把两个电源直接连到一起，它们会互相顶着造成短路。/);
  says('can-3', 2, /先让 GRID 经过一只二极管连到 OUT，这样电网电压高的时候就对了。等电网掉到 0 时，这只二极管会自动堵住，OUT 的电也不会倒流回电网里。/);
  says('can-3', 3, /电网停电时 OUT 跟着掉到 0，这时该由电池接班了。可要是把电池直接接在 OUT 上，就算电网再高，OUT 也会被电池按死在 6 V。电池和 OUT 之间缺了什么？/);
  const tied = run('can-3', circ([], ['IN:GRID.P-IN:BAT.P', 'IN:GRID.P-OUT:OUT.P']));
  assert.match(tied.message, /短路/, 'H1: two supplies on one wire');
  const one = ['IN:GRID.P-D1.A', 'D1.K-OUT:OUT.P'];
  const half = run('can-3', circ([['D1', 'D']], one));
  assert.equal(half.passed, false);
  half.rows.forEach(r => assert.equal(r.passed, r.inputs.GRID >= 6, 'H2: with one diode the lines where the grid is the higher one are right, no other: GRID = ' + r.inputs.GRID));
  assert.ok(Math.abs(outAt(half, 'GRID', 0)) < 1e-3, 'H3: without the grid OUT is 0');
  const tie = run('can-3', circ([['D1', 'D']], one.concat(['IN:BAT.P-OUT:OUT.P'])));
  tie.rows.forEach(r => assert.ok(Math.abs(r.actual.OUT - 6) < 1e-6, 'H3: the battery straight on OUT holds it at 6 V'));
  assert.equal(tie.passed, false);
  // H3: the step left: the battery's own diode
  const two = circ([['D1', 'D'], ['D2', 'D']], one.concat(['IN:BAT.P-D2.A', 'D2.K-OUT:OUT.P'])), ref = run('can-3', two);
  assert.ok(ref.stars === 3 && ref.metrics.parts === 2, 'a diode each: 2 parts, ★★★');
  ref.rows.forEach(r => { const d = Math.max(r.inputs.GRID, 6) - r.actual.OUT; assert.ok(d > 0.66 && d < 0.75, 'H1: about 0.7 V below the higher one: ' + d); });
  assert.ok(Math.abs(board('can-3', two, 0).parts.D1.i) < 1e-9, 'H2: nothing flows back into the grid');
});

test('hint steps: can-4 claims hold and the hinted circuit gets ★★★', () => {
  says('can-4', 1, /稳压管要反过来接才能稳压：K 端接电压高的一头，A 端接地 GND。只要电压超过 5\.1 V，它就会放一部分电流流过去，把多出来的电压牢牢压住。/);
  says('can-4', 2, /不能把稳压管直接跨接在电池两端，前面必须串一只电阻，让电池多出来的电压都落在电阻上。输出 OUT 就接在电阻和稳压管相连的那个节点上。/);
  says('can-4', 3, /最吃紧的情况是电池只剩 6 V 的时候：这时电阻两端只有 0\.9 V 可用，而调谐板照样要吃掉 5 mA 电流。算算这只电阻最大能取多少？再大的话稳压管就没电可压了。/);
  const frame = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P'], at = (v, zener) => run('can-4', volt('can-4', [['R1', 'R'], ['D1', 'DZ']], frame.concat(zener), { R1: v }));
  const good = ['D1.K-OUT:OUT.P', 'D1.A-GND.P'];
  assert.equal(at(150, ['D1.A-OUT:OUT.P', 'D1.K-GND.P']).passed, false, 'H1: the other way round it is a plain diode');
  assert.match(run('can-4', circ([['D1', 'DZ']], ['IN:BAT.P-D1.K', 'D1.A-GND.P', 'IN:BAT.P-OUT:OUT.P'])).message, /D1 里的电流超过了 10 A，相当于短路/, 'H2: straight across the battery it is a short');
  // H3: 0.9 V and 5 mA: at most 176 Ω, so the step left is the largest one of the 档 below that
  const low = outAt(at(150, good), 'BAT', 6);
  assert.ok(Math.abs(6 - 5.1 - 0.9) < 1e-9 && Math.abs(low / 1000 - 5e-3) < 1e-4, 'the radio (1 kΩ) takes about 5 mA');
  assert.deepEqual(L('can-4').values.R.filter(v => at(v, good).passed), L('can-4').values.R.filter(v => v <= 0.9 / 5.1e-3), 'every step up to 176 Ω passes, none above');
  assert.deepEqual([at(100, good).stars, at(150, good).stars, at(220, good).stars], [2, 3, 0], 'the largest one that passes gets ★★★');
  assert.ok(Math.abs(board('can-4', valued('can-4', { R1: 220 }), 6).parts.D1.i) < 3e-4, 'at 220 Ω nothing much is left for the zener');
});

test('hint steps: can-5 claims hold and the hinted circuit gets ★★★', () => {
  says('can-5', 1, /放大板要吃 50 mA，全靠一只电阻硬喂太费电。三极管可以放大电流：从基极 B 进去一份小电流，集电极 C 就能放过一百份大电流，然后一起从发射极 E 流出去。/);
  says('can-5', 2, /先用一只电阻和稳压管稳出一个 5\.1 V 的参考点，但它只能出很少的电流，千万别直接接给放大板。大电流要走另一条路：集电极 C 接电池，发射极 E 接 OUT。/);
  says('can-5', 3, /三极管导通时，发射极 E 的电压总比基极 B 低 0\.7 V 左右。既然 OUT 要在 4\.2–4\.7 V，那基极 B 该待在几伏？接好后可以把电阻往大调，基极只需要那一小份电流。/);
  const ref = ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P'], parts = [['R1', 'R'], ['D1', 'DZ'], ['Q1', 'NPN']];
  // H1: no resistor alone, no pair of resistors holds the band inside the par
  const values = L('can-5').values.R;
  assert.ok(values.every(a => run('can-5', volt('can-5', [['R1', 'R']], ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P'], { R1: a })).passed === false));
  assert.ok(values.every(a => values.every(b => run('can-5', volt('can-5', [['R1', 'R'], ['R2', 'R']], ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R2.1-OUT:OUT.P', 'R2.2-GND.P'], { R1: a, R2: b })).stars < 2)));
  const direct = run('can-5', volt('can-5', [['R1', 'R'], ['D1', 'DZ']], ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-OUT:OUT.P'], { R1: 1e3 }));
  assert.equal(direct.passed, false, 'H2: the 5.1 V point alone cannot feed the radio');
  const point = run('can-5', volt('can-5', parts, ref, { R1: 1e3 }));
  assert.equal(point.passed, false, 'H2 done, B still open: not there yet, one wire is left');
  // H3: the step left: B on the 5.1 V point
  const at = v => volt('can-5', parts, ref.concat(['R1.2-Q1.B']), { R1: v }), v = board('can-5', at(4700), 0.05);
  assert.ok(Math.abs(v.volts['Q1.B'] - v.volts['Q1.E'] - 0.7) < 0.08, 'H3: E is about 0.7 V below B');
  assert.ok(Math.abs(v.parts.Q1.i / v.parts.Q1.ib - 100) < 1 && Math.abs(v.parts.Q1.i + v.parts.Q1.ib - 0.05) < 1e-6, 'H1: one part in, a hundred through, all out of E');
  assert.deepEqual([1000, 1500, 2200, 3300, 4700, 6800, 10e3].map(x => run('can-5', at(x)).stars), [2, 2, 3, 3, 3, 3, 0], 'H3: as placed (1 kΩ) it passes, larger ones get ★★★, 10 kΩ starves the base');
});

test('hint steps: can-6 claims hold and the hinted circuit gets ★★★', () => {
  says('can-6', 1, /IN 往上升的时候，NMOS 拉低的力气越来越大，PMOS 拉高的力气越来越小，两边势均力敌的那一刻输出 OUT 就翻转了。如果两只管子一样宽，翻转点就会偏早。/);
  says('can-6', 2, /晶体管越宽，电流力气就越大。在同样的宽度下，PMOS 的力气只有 NMOS 的五分之二：它天生吃点亏，需要靠做得更宽来补回来。/);
  says('can-6', 3, /想让两只管子在 2\.5 V 势均力敌，PMOS 该做到 NMOS 的几倍宽呢？比例对的组合有好几对；翻转瞬间两只管子会同时导通，管子越窄漏掉的电就越少。/);
  const { M1, M2 } = Object.fromEntries(L('can-6').solution.comps.map(c => [c.id, c.type]));
  assert.deepEqual([M1, M2], ['PMOS', 'NMOS']);
  const u = 1e-6, w = L('can-6').values.PMOS;
  for (const x of w) {
    const same = run('can-6', valued('can-6', { M1: x, M2: x }));
    assert.ok(!same.passed && outAt(same, 'IN', 2.25) < 2.5, 'H1: as wide as each other, it has turned before 2.5 V');
  }
  const KP = SPICE._analog.MODELS;
  assert.ok(Math.abs(KP.PMOS.p.KP / KP.NMOS.p.KP - 0.4) < 1e-12, 'H2: two fifths');
  const even = board('can-6', valued('can-6', { M1: 25 * u, M2: 10 * u }), 2.5);
  assert.ok(Math.abs(even.volts['OUT:OUT.P'] - 2.5) < 1e-3, 'H3: 2.5 times as wide, both pull alike at 2.5 V');
  // H3: the step left is the ratio; every pair that passes has it, and the narrow ones get ★★★
  const pairs = pairsOf('can-6', 'M1', 'M2', w, L('can-6').values.NMOS);
  assert.ok(pairs.every(p => Math.abs(p[0] / p[1] - 2.5) < 0.03), JSON.stringify(pairs));
  assert.deepEqual(pairs.map(p => [Math.round(p[0] / u), Math.round(p[1] / u), p[2]]), [[25, 10, 3], [40, 16, 3], [63, 25, 2], [100, 40, 2]]);
});

// ---------------------------------------------------------------- v1.7: the SPICE tier (levels in time)
// the moment OUT comes through half of the supply for the first time, from the waveform of a run
const halfTime = (r, name) => {
  const k = r.rows.findIndex(q => 't' in q && q.t > 0 && q.actual[name] >= 2.5), a = r.rows[k - 1], b = r.rows[k];
  return a.t + (b.t - a.t) * (2.5 - a.actual[name]) / (b.actual[name] - a.actual[name]);
};
const near = (x, want, share, msg) => assert.ok(Math.abs(x / want - 1) <= share, msg + ': ' + x + ' against ' + want);

test('hint steps: spi-1 claims hold and the hinted circuit gets ★★★', () => {
  says('spi-1', 1, /可以把电容想象成一只水桶：电流灌进去，电压才会慢慢升上来。电阻则像水管，阻值越大，流得就越慢。/);
  says('spi-1', 2, /让 IN 经过电阻通到 OUT，电容从 OUT 接到 GND。充到一半电压大约需要 0\.7 × R × C 这么久，电阻和电容里随便哪一个大一倍，时间就长一倍。/);
  says('spi-1', 3, /10 kΩ 配 1 nF 时，0\.7 × R × C 是 7 µs，还不到 10 µs。算算 R × C 该是多少？能凑出来的搭配有好几对，电容越小，充一次电越省。/);
  const at = (r, c) => run('spi-1', valued('spi-1', { R1: r, C1: c }));
  near(halfTime(at(10e3, 1e-9), 'OUT'), 0.7 * 10e3 * 1e-9, 0.03, 'H2, H3: 10 kΩ and 1 nF are half full after 7 µs');
  assert.equal(at(10e3, 1e-9).passed, false, 'H3: … which is too early');
  near(halfTime(at(20e3, 1e-9), 'OUT'), 2 * halfTime(at(10e3, 1e-9), 'OUT'), 0.03, 'H2: twice the resistor, twice the time');
  near(halfTime(at(10e3, 2e-9), 'OUT'), 2 * halfTime(at(10e3, 1e-9), 'OUT'), 0.03, 'H2: twice the capacitor, twice the time');
  // H3: the step left is R × C; every pair that passes has it, and the smaller the capacitor, the less power
  const { R, C } = L('spi-1').values, pairs = pairsOf('spi-1', 'R1', 'C1', R, C);
  assert.equal(pairs.length, 13);
  pairs.forEach(([r, c]) => near(r * c, 15e-6, 0.04, 'R × C of a pair that passes'));
  const power = pairs.map(([r, c]) => at(r, c).metrics.power);
  power.forEach((p, k) => assert.ok(!k || p < power[k - 1], 'H3: ' + pairs[k][1] + ' F takes less than ' + (k && pairs[k - 1][1])));
  assert.deepEqual(pairs.filter(p => p[2] === 3).map(p => p.slice(0, 2)), [[47e3, 330e-12], [68e3, 220e-12], [100e3, 150e-12]], '★★★ needs the small ones');
});

test('hint steps: spi-2 claims hold and the hinted circuit gets ★★★', () => {
  says('spi-2', 1, /线圈电压一会儿正、一会儿负。先用一只二极管，只放正的那一半过来。不过两个波峰之间没人供电，OUT 又会掉回 0。/);
  says('spi-2', 2, /波峰过去以后，得有人接着给备份板供电：电容在波峰时把电存下来，到低谷时再放出来。它应该接在二极管后面，跨接在 OUT 和 GND 之间。/);
  says('spi-2', 3, /电容掉下去的电压等于 电流 × 时间 ÷ C。备份板大概要吃 8 mA，两个波峰间隔 10 µs，OUT 最多只能掉 1\.2 V，那么 C 至少要多大？太大了也会更费电。/);
  const outs = r => r.rows.filter(q => q.t > 3e-6).map(q => q.actual.OUT), low = r => Math.min(...outs(r)), high = r => Math.max(...outs(r));
  const bare = run('spi-2', circ([['D1', 'D']], ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P']));
  assert.ok(!bare.passed && Math.abs(low(bare)) < 0.01 && high(bare) > 7, 'H1: with the diode alone OUT is 0 between two peaks');
  const at = c => run('spi-2', valued('spi-2', { C1: c })), { C } = L('spi-2').values;
  // H3: the radio is 1 kΩ, OUT comes up to 8.2 V and has to stay above 7 V: 8 mA × 10 µs ÷ 1.2 V = 67 nF
  near(high(at(68e-9)), 8.2, 0.02, 'H3: the peak'); near(8.2 - 1.2, 7, 1e-9, 'H3: 1.2 V to the lower edge');
  const need = 8e-3 * 10e-6 / 1.2;
  assert.deepEqual(C.filter(c => at(c).passed), C.filter(c => c >= need), 'every step from 67 nF up passes, none below');
  const ok = C.filter(c => c >= need).map(at);
  ok.forEach((r, k) => assert.ok(!k || r.metrics.power > ok[k - 1].metrics.power, 'H3: too large wastes power'));
  assert.deepEqual(ok.map(r => r.stars), [3, 3, 2, 2, 2, 2, 2, 2], '68 nF and 100 nF get ★★★');
});

test('hint steps: spi-4 claims hold and the hinted circuit gets ★★★', () => {
  says('spi-4', 1, /刚通电的时候电容是空的，两端电压为 0 V，得过一会儿才能充满。「充电要时间」那一关里的这段充电时间差，正好可以拿来计时。/);
  says('spi-4', 2, /电容上的电压是慢慢爬升的，可是 RST 需要切换得干脆利落。让电容去推一只反相器：输入爬过 2\.5 V 的时候，输出就会一下子翻到底。/);
  says('spi-4', 3, /既然通电时 RST 要高，反相器的输入就得先低后高，想想 R 和 C 谁接 VDD、谁接 GND？再按 0\.7 × R × C 算一下，让翻转落在 60 和 250 µs 正中间最稳妥。/);
  assert.equal(L('spi-1').title, '充电要时间');
  const at = (r, c) => run('spi-4', valued('spi-4', { R1: r, C1: c })), { R, C } = L('spi-4').values;
  // H2: without the inverter RST creeps, whichever way round R and C are
  for (const w of [['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P'], ['R1.1-VDD.P', 'R1.2-C1.1', 'C1.2-GND.P']]) {
    const mid = w[0] === 'C1.1-VDD.P' ? 'C1.2' : 'R1.2';
    assert.equal(run('spi-4', volt('spi-4', [['R1', 'R'], ['C1', 'C']], w.concat([mid + '-OUT:RST.P']), { R1: 100e3, C1: 2.2e-9 })).passed, false, 'H2: RST straight off the capacitor');
  }
  // H3: the step left is which of the two goes to VDD: the other way round RST starts low
  const swapped = run('spi-4', volt('spi-4', [['R1', 'R'], ['C1', 'C'], ['X1', 'INV']], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-X1.A', 'X1.Y-OUT:RST.P'], { R1: 100e3, C1: 2.2e-9 }));
  assert.ok(!swapped.passed && swapped.rows.find(q => q.t > 20e-6).actual.RST < 0.5, 'H3: C to VDD: the wrong way round');
  // … and 0.7 × R × C says when it turns: every pair well inside 60 … 250 µs passes, none outside
  const pairs = pairsOf('spi-4', 'R1', 'C1', R, C);
  assert.ok(pairs.length >= 20 && pairs.every(([r, c]) => 0.7 * r * c > 60e-6 && 0.7 * r * c < 250e-6));
  for (const r of R) for (const c of C) if (0.7 * r * c > 90e-6 && 0.7 * r * c < 160e-6) assert.ok(pairs.some(p => p[0] === r && p[1] === c), 'H3: ' + r + ' Ω and ' + c + ' F turn in the middle');
  near(0.7 * 100e3 * 2.2e-9, (60e-6 + 250e-6) / 2, 0.01, 'H3: the middle');
  assert.equal(at(100e3, 2.2e-9).stars, 3, 'H3: … gets ★★★');
});

test('hint steps: spi-3 claims hold and the hinted circuit gets ★★★', () => {
  says('spi-3', 1, /在「记住一位」那一关里，两只门围成圈会咬住自己的尾巴，稳定停在 0 或 1。想让回路停不下来，就得让信号绕一圈回来时，总是和原来相反。/);
  says('spi-3', 2, /一只反相器会取一次反。如果圈里有偶数只，绕一圈又变回原样，电路就安定了；如果有奇数只，绕一圈正好相反，电路就永远安定不下来。/);
  says('spi-3', 3, /每一只反相器大约耽误 50 ns。OUT 从高变低信号要绕一圈，从低变高又要绕一圈。整个来回周期要 0\.5 µs，圈里应该放几只？/);
  assert.equal(L('seq-1').title, '记住一位');
  const ring = n => run('spi-3', circ(Array.from({ length: n }, (_, i) => ['X' + (i + 1), 'INV']),
    Array.from({ length: n }, (_, i) => 'X' + (i + 1) + '.Y-X' + ((i + 1) % n + 1) + '.A').concat(['X' + n + '.Y-OUT:OUT.P'])));
  for (const n of [2, 4, 6]) { const m = ring(n).measures.OUT; assert.ok(!m || !m.period, 'H2: ' + n + ' inverters settle'); }
  const T = [3, 5, 7].map(n => [n, ring(n).measures.OUT.period]);
  T.forEach(([n, p]) => near(p, 2 * n * 50e-9, 0.05, 'H3: ' + n + ' inverters: two trips round of 50 ns each'));
  // H3: the step left is the number
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].filter(n => ring(n).passed), [5]);
  assert.equal(ring(5).stars, 3);
});

test('hint steps: spi-5 claims hold and the hinted circuit gets ★★★', () => {
  says('spi-5', 1, /「停不下来的圈」太快了。只用电阻和接地的电容来拖慢它，电容刚过 2\.5 V，圈一翻又把它放掉了。试试把两只反相器排成一串，第二只的输出 CLK 和第一只的输入同相。/);
  says('spi-5', 2, /把一只电容从 CLK 接回第一只反相器的输入。这样 CLK 每次翻转，都会顺带把输入狠狠推过去一把，让翻转变得干脆，不会卡在半路。/);
  says('spi-5', 3, /输进来的电平被推过去以后，还得有一只电阻把它慢慢拉回来，等着下一次翻转。电阻另一头该接哪里，才能总是往反方向拉？一拍大约是 2\.5 × R × C。/);
  assert.equal(L('spi-3').title, '停不下来的圈');
  const chain = ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'C1.1-X2.Y', 'C1.2-X1.A', 'R1.1-X1.A'], parts = [['X1', 'INV'], ['X2', 'INV'], ['R1', 'R'], ['C1', 'C']];
  const at = (end, r, c) => run('spi-5', volt('spi-5', parts, chain.concat(end ? ['R1.2-' + end] : []), { R1: r, C1: c }));
  // H3: the step left is the resistor's other end: of all the places on the board only the first inverter's output works
  assert.deepEqual([null, 'X2.Y', 'VDD.P', 'GND.P', 'X1.Y'].filter(end => at(end, 47e3, 100e-12).passed), ['X1.Y']);
  assert.equal(at('X1.Y', 47e3, 100e-12).stars, 3);
  const { R, C } = L('spi-5').values, pairs = pairsOf('spi-5', 'R1', 'C1', R, C);
  // Reuse the three-inverter ring of spi-3, with one RC section at its input. None of the offered pairs meets the clock spec.
  const ring = parts.concat([['X3', 'INV']]), loop = ['X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-OUT:CLK.P', 'X3.Y-R1.1', 'R1.2-X1.A', 'X1.A-C1.1', 'C1.2-GND.P'];
  for (const r of R) for (const c of C) {
    const trial = run('spi-5', volt('spi-5', ring, loop, { R1: r, C1: c }));
    assert.ok(!trial.passed && trial.wave, 'H1: the ring with R=' + r + ', C=' + c + ' runs but misses the spec');
  }
  assert.ok(pairs.length >= 8);
  pairs.forEach(([r, c]) => near(at('X1.Y', r, c).measures.CLK.period, 2.5 * r * c, 0.05, 'H3: the period of ' + r + ' Ω and ' + c + ' F'));
  // H1, H2: CLK is high exactly while the input of the first inverter is, and each turn pushes that input past the supply
  const ref = at('X1.Y', 47e3, 100e-12), lv = L('spi-5'), c = volt('spi-5', parts, chain.concat(['R1.2-X1.Y']), { R1: 47e3, C1: 100e-12 });
  const seen = ref.wave.t.filter(t => t > 5e-6).map(t => [t, SPICE.analog.view(lv, c, SPICE.analog.at(lv, ref, t)).volts]).map(([t, v]) => [v['X1.A'], v['X2.Y'], t]);
  const apart = seen.reduce((sum, [a, clk, t], k) => sum + (k && (a > 2.5) !== (clk > 2.5) ? t - seen[k - 1][2] : 0), 0);   // the turns themselves, some 60 ns each
  assert.ok(apart > 0 && apart < 0.06 * (seen[seen.length - 1][2] - seen[0][2]), 'H1: in phase, but for ' + apart + ' s');
  assert.ok(Math.max(...seen.map(q => q[0])) > 6.5 && Math.min(...seen.map(q => q[0])) < -1.5, 'H2: pushed past 5 V and below 0');
});
