// Regression checks for v1.1 player request 5 (「最终的hint也不要直接给出最优答案」): fix-hints items HR-1 … HR-6
// and HR-10 (gate-2, gate-4, gate-5, gate-7, add-2, add-3, mos-4), then r4-hints H-1 … H-3 (mos-2, mos-3, mos-5,
// gate-1, gate-3, gate-6, gate-8, add-1). The last hint of every level but mos-1 leaves the player one real step that
// nothing the player reads prints (the hints, the goal, the tutorial, the client, brief and before-dialogue, the tier
// intro, the palette tooltips, the previous level's pass card), and every claim the hints make still holds in the
// simulator, so a player who follows the three hints reaches ★★★. On the guided tutorial levels (mos-2, gate-1,
// add-1, v1.4 alu-1) the tutorial bubbles dictate the wiring by design and are left out of that check (CONTRACT §6). mos-1 is
// the one exception: the first level, with an empty 零件栏 and a one-wire answer that its brief and Δ's line before it
// already say (中间缺一根导线), so its hints teach how to wire.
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
  const prevUnlock = prev && prev.unlocks && SPICE.LIB[prev.unlocks] ? [SPICE.LIB[prev.unlocks].desc] : [];
  const siblings = lv.parent ? SPICE.sideLevelsOf(lv.parent).filter(s => s.side < lv.side).map(s => ((SPICE.LEVEL_STORY || {})[s.id] || {}).fact || '') : [];
  return siblings.concat([lv.goal]).concat(withTutorial ? (lv.tutorial || []).map(t => t.text) : [], [story.client || '', story.brief || ''],
    (story.dialogueBefore || []).map(d => d.text), intro.map(d => d.text), lv.palette.map(t => SPICE.LIB[t].desc),
    [prevStory.fact || ''], prevUnlock, (prevStory.dialogueAfter || []).map(d => d.text));
}

// The guided tutorial levels: the tutorial places every part of the reference and asks for every one of its
// wires (tests/levels.test.js R2). Their hints serve a player who skipped the bubbles or comes back later, so the
// bubbles are left out of the "printed" check; the step must still not be printed anywhere else.
const wireKey = (a, b) => [a, b].sort().join('|');
const GUIDED = SPICE.LEVELS.filter(lv => {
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
    hintsOnly: [/\bOR\b|或门|“或”|取反|非A|非B|\bNOR\b|或非/]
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

// The texts that gave each step away, to prove the patterns catch them: the v1.1 texts (before fix-hints), and for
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
    'S 那一列就是异或门 XOR；C 那一列也是一个你造过的门。两个门都要接 A 和 B：一个开关的引脚可以连出好几根导线。2 个零件就能拿三颗星。']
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
  assert.deepEqual(GUIDED.filter(isMain), ['mos-1', 'mos-2', 'gate-1', 'add-1', 'alu-1'], 'the guided tutorial levels of the main path');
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
  assert.match(SPICE.LEVEL_STORY['mos-1'].brief, /缺一根导线/, 'the brief says one wire is missing');
  assert.match(m1.hints[2], /「运行测试」/, 'mos-1 hint 3 stays a how-to that ends on 「运行测试」');
});

// r4-hints repair NP-2: the 说明 says that the last hint only points the way, which is untrue for the exceptions unless
// it names them; it takes CONTRACT §6's sentence. From v1.3 the sentence is the string manual.hints of
// src/i18n/zh-CN.js; v1.3 fix-content: it names mos-1 and the side levels that meet a new part (s1 exceptions),
// with examples. Every level it names is an exception, and every exception is mos-1 or an s1 side level.
test('hint steps: the 说明 names the exceptions (the CONTRACT §6 sentence)', () => {
  const zh = require(path.join(__dirname, '..', 'src', 'i18n', 'zh-CN.js')).I18N_ZH || globalThis.SPICE.I18N_ZH;
  const ui = require('fs').readFileSync(path.join(__dirname, '..', 'src', 'ui.js'), 'utf8');
  assert.ok(!/最后一条只指方向/.test(ui), 'ui.js holds no Chinese: the sentence lives in src/i18n/zh-CN.js');
  const text = zh['manual.hints'];
  const claim = text.match(/最后一条只指方向[^。]*。([^。]*。)?/);
  assert.ok(claim, 'manual.hints still says how the hints climb');
  assert.match(claim[1] || '', /例外是第一关「接通」和几关认识新零件的支线/, 'the sentence names mos-1 and the meet-the-part side levels: ' + text);
  const named = [...claim[1].matchAll(/「([^」]+)」/g)].map(m => m[1]);
  for (const t of named) {
    const lv = SPICE.LEVELS.find(l => l.title === t);
    assert.ok(lv && lv.id in EXCEPTIONS, '「' + t + '」 named by the 说明 is an exception');
  }
  for (const id of Object.keys(EXCEPTIONS)) assert.ok(id === 'mos-1' || L(id).side === 1, id + ' is covered by the sentence (mos-1 or a side level that meets a part)');
});

for (const [id, s] of Object.entries(STEPS)) {
  test('hint steps: ' + id + ' leaves the player the step (' + s.step + ')', () => {
    const hints = L(id).hints;
    assert.equal(hints.length, 3, id + ' has 3 hints');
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
  says('gate-2', 2, /零件栏里正好有非门（NOT）/);
  says('gate-2', 3, /再把它的输出直接接到 Y：真值表四行全都反了/);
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
  says('gate-4', 2, /先照「或门」那一关，用 NOT、NOT、NAND 搭出“或”，再接一个 NOT 取反：四个零件就能算出 Y，可控制盒只塞得下 3 块/);
  says('gate-4', 3, /有两个相连的合起来，正好是零件栏里的一块芯片/, /换上它就是三星解法/);
  const lv = L('gate-4');
  const four = run('gate-4', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NAND'], ['X4', 'NOT']],
    ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-X4.A', 'X4.Y-OUT:Y.P']));
  assert.ok(four.rows.every(r => r.passed), 'H2: NOT, NOT, NAND, NOT computes Y on every row');
  assert.ok(!four.passed && four.errors.some(e => /零件太多/.test(e)), 'H2: … but four parts do not fit (maxParts 3)');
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
  says('gate-5', 2, /Y = \(A 或 B\) 且 与非\(A, B\)：3 个零件就能过关/, /与非\(A, 非B\) 只在 A=1、B=0 时输出 0/);
  says('gate-5', 3, /探测器要用两个非门，一共 5 个零件/, /A=1 时，与非\(A, B\) 和 非B 一样吗？B=1 时，它又和谁一样？/);
  const pass = run('gate-5', circ([['X1', 'OR'], ['X2', 'NAND'], ['X3', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.ok(pass.passed && pass.metrics.parts === 3, 'H2: (A 或 B) 且 与非(A, B) passes with 3 parts');
  const det = run('gate-5', circ([['X1', 'NOT'], ['X2', 'NAND']], ['IN:B.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(det.rows.every(r => (r.actual.Y === 0) === (r.inputs.A === 1 && r.inputs.B === 0)), 'H2: 与非(A, 非B) is 0 only at A=1, B=0');
  const five = run('gate-5', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NAND'], ['X4', 'NAND'], ['X5', 'NAND']],
    ['IN:B.P-X1.A', 'IN:A.P-X2.A', 'IN:A.P-X3.A', 'X1.Y-X3.B', 'X2.Y-X4.A', 'IN:B.P-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X5.Y-OUT:Y.P']));
  assert.ok(five.passed && five.metrics.parts === 5 && five.stars === 1, 'H3: two detectors on NOTs + a collector: 5 parts, ★');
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
  says('gate-7', 2, /“B 通过” = B 且 S，“A 通过”也是一个“且”，两路“或”起来就能过关/);
  says('gate-7', 3, /三星解法正好 4 个零件/, /可与非门要两个输入都是 1 才输出 0/);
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
  says('add-2', 3, /两个 HA 的进位 C 不能直接接到 COUT/, /再加一个门把它们合起来，3 个零件就能拿三颗星/, /1\+1\+0 和 0\+1\+1 各是哪个 HA 出的进位/);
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
  says('add-3', 2, /最低位也放一个 FA，就能过关/);
  says('add-3', 3, /两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星/);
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
  says('mos-4', 3, /都通就短路/);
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
  says('mos-2', 2, /D 接 Y，S 接 GND。它一导通，就把 Y 狠狠拽到 0，电阻拗不过它/);
  says('mos-2', 3, /门口有人（A=1）时灯要灭，NMOS 得导通；没人（A=0）时灯要亮，它得断开/, /两行才都对/);
  const lv = L('mos-2');
  assert.deepEqual(lv.tests.map(t => [t.inputs.A, t.expected.Y]), [[0, 1], [1, 0]], 'H3: 有人 (A=1) the lamp is off, 没人 (A=0) on');
  const r = gateChoices('mos-2', 'NMOS', ['M1.D-OUT:Y.P', 'M1.S-GND.P']);
  assert.deepEqual(r.VDD.rows.map(x => x.actual.Y), [0, 0], 'H2/H3: a conducting NMOS (G=1) pulls Y to 0 against the resistor');
  assert.deepEqual(r.GND.rows.map(x => x.actual.Y), [1, 1], 'H3: an NMOS that is off (G=0) leaves Y to the resistor: 1');
  assert.deepEqual(Object.keys(r).filter(k => r[k].passed), ['A'], 'with H2’s wires only the gate on A passes');
  assert.equal(r.A.stars, 3, 'G on A: ★★★');
});

test('hint steps: mos-3 claims hold and the hinted circuit gets ★★★', () => {
  says('mos-3', 2, /S 接 VDD，D 接 Y。它一导通，Y 就接上 VDD，灯亮/);
  says('mos-3', 3, /电量不足（A=0）时灯要亮，PMOS 得导通；电量正常（A=1）时灯要灭，它得断开/, /两行才都对/);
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
  says('mos-5', 2, /两只都导通才接通/, /任一只导通就接通/);
  says('mos-5', 3, /4 只管子就够三颗星：每一路两只，栅极一只接 A、一只接 B/,
    /A=1、B=0 时，每一路都是一只导通、一只断开，可 Y 得接到 VDD、不能接到 GND/);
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
  says('gate-1', 2, /1 与非 1 = 0，0 与非 0 = 1/);
  says('gate-1', 3, /只把开关 A 接到一个输入引脚时，另一个空着，按 0 算：与非门一直输出 1，灯一直亮/);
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
  says('gate-3', 2, /照着它搭，就能过关/);
  says('gate-3', 3, /要 NOT、NOT、AND、NOT 四个零件，只有一颗星；三星解法只要三个/, /得省掉一块：怎么省？/);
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
  says('gate-6', 1, /异或加非门就能过关，可信号要多等一级/);
  says('gate-6', 2, /与非\(A, B\) 只在 A、B 都是 1 时输出 0/);
  says('gate-6', 3, /汇总的与非门算 1 级，两个探测器就都得在 2 级以内/, /与非\(A, B\) 只要 1 级/, /只该在 A=0、B=0 时输出 0/);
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
  says('gate-8', 2, /零件栏里的与非门只有两个输入/);
  says('gate-8', 3, /三输入的与非门可以用两块零件拼：最后一块是两输入的与非门/, /一共 5 个零件就够/);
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
  says('add-1', 2, /C 那一列只有 1\+1 那行是 1：两个都是 1 才为 1，正是你造过的与门 AND/);
  says('add-1', 3, /S 那一列依次是 0、1、1、0/, /这样的门，你在门电路层级造过/, /2 个零件就能拿三颗星/);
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
  says('alu-1', 2, /每一位要加三个数，用 FA/, /最低位的 FA 接 A0、B0 和开关 CIN，本位 S 接灯 S0/);
  says('alu-1', 3, /四个 FA 就能拿三颗星，可这样它们各算各的/, /拨 7 \+ 1 试试/);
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
  says('alu-2', 2, /把 B 的每一位取反（4 个 NOT），和 A 一起送进 ADD4，S 接 D，COUT 接 C/);
  says('alu-2', 3, /差了 1 吧？/, /5 个零件就能拿三颗星/);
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
  says('alu-3', 2, /LT 是 C 取反/, /用或门把 D3、D2、D1、D0 合成一个信号/);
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
  says('alu-4', 2, /4 个与门算出 A0B0、A1B0、A0B1、A1B1/, /中间一列 A1B0 \+ A0B1 用 HA，本位是 P1/);
  says('alu-4', 3, /高一列再用一个 HA 加上 A1B1 能过关，只有一颗星/);
  const ands = [['X1', 'AND'], ['X2', 'AND'], ['X3', 'AND'], ['X4', 'AND'], ['X5', 'HA']];
  const ws = ['IN:A1.P-X1.A', 'IN:B1.P-X1.B', 'IN:A1.P-X2.A', 'IN:B0.P-X2.B', 'IN:A0.P-X3.A', 'IN:B1.P-X3.B', 'IN:A0.P-X4.A', 'IN:B0.P-X4.B',
    'X4.Y-OUT:P0.P', 'X2.Y-X5.A', 'X3.Y-X5.B', 'X5.S-OUT:P1.P'];
  const twoHA = run('alu-4', circ(ands.concat([['X6', 'HA']]), ws.concat(['X1.Y-X6.A', 'X5.C-X6.B', 'X6.S-OUT:P2.P', 'X6.C-OUT:P3.P'])));
  assert.ok(twoHA.passed && twoHA.stars === 1, 'H3: a second HA for the high column passes with one star');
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
  says('alu-5', 1, /每个部分积用一个与门，一共 8 个/);
  says('alu-5', 3, /两行部分积塞进一个 ADD4 也能过关，只有一颗星/);
  const parts = wiresEach(8, i => [['X' + (i + 1), 'AND']]);
  // X1..X4 = A0..A3 × B0, X5..X8 = A0..A3 × B1
  const pp = wiresEach(4, i => ['IN:A' + i + '.P-X' + (i + 1) + '.A', 'IN:B0.P-X' + (i + 1) + '.B', 'IN:A' + i + '.P-X' + (i + 5) + '.A', 'IN:B1.P-X' + (i + 5) + '.B']);
  const add4 = run('alu-5', circ(parts.concat([['X9', 'ADD4']]), pp.concat(['X1.Y-OUT:P0.P',
    'X2.Y-X9.A0', 'X3.Y-X9.A1', 'X4.Y-X9.A2', 'X5.Y-X9.B0', 'X6.Y-X9.B1', 'X7.Y-X9.B2', 'X8.Y-X9.B3',
    'X9.S0-OUT:P1.P', 'X9.S1-OUT:P2.P', 'X9.S2-OUT:P3.P', 'X9.S3-OUT:P4.P', 'X9.COUT-OUT:P5.P'])));
  assert.ok(add4.passed && add4.stars === 1, 'H3: the two rows into one ADD4 pass with one star');
  // H3: the columns P1 and P4 add two numbers, P2 and P3 three (two partial products and the carry)
  const cols = [0, 1, 2, 3, 4].map(c => [0, 1, 2, 3].filter(i => i === c).length + [0, 1, 2, 3].filter(i => i + 1 === c).length);
  assert.deepEqual(cols, [1, 2, 2, 2, 1], 'partial products per column P0 … P4');
  const ref = run('alu-5', circ(parts.concat([['X9', 'HA'], ['X10', 'FA'], ['X11', 'FA'], ['X12', 'HA']]), pp.concat(['X1.Y-OUT:P0.P',
    'X2.Y-X9.A', 'X5.Y-X9.B', 'X9.S-OUT:P1.P', 'X3.Y-X10.A', 'X6.Y-X10.B', 'X9.C-X10.CIN', 'X10.S-OUT:P2.P',
    'X4.Y-X11.A', 'X7.Y-X11.B', 'X10.COUT-X11.CIN', 'X11.S-OUT:P3.P', 'X8.Y-X12.A', 'X11.COUT-X12.B', 'X12.S-OUT:P4.P', 'X12.C-OUT:P5.P'])));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 12, 'an HA for each column of two numbers, an FA for each of three: ★★★');
});

test('hint steps: alu-6 claims hold and the hinted circuit gets ★★★', () => {
  says('alu-6', 1, /最后用一个 MUX 按 F1 挑出 Y/);
  says('alu-6', 2, /异或门就能当这样一个“取反开关”/, /F1 管得住它/);
  says('alu-6', 3, /与门、或门再加一个按 F0 挑的 MUX，能过关，只有一颗星/, /有一个三输入的零件，第三个输入接 F0，就能一个顶三个/);
  const arith = ['IN:B.P-X1.A', 'IN:F0.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:CIN.P-X2.CIN', 'X2.S-X4.B', 'IN:F1.P-X4.S', 'X4.Y-OUT:Y.P',
    'X2.COUT-X5.A', 'IN:F1.P-X5.B', 'X5.Y-OUT:COUT.P'];
  const half = [['X1', 'XOR'], ['X2', 'FA'], ['X4', 'MUX'], ['X5', 'AND']];
  const slow = run('alu-6', circ(half.concat([['X6', 'AND'], ['X7', 'OR'], ['X3', 'MUX']]), arith.concat([
    'IN:A.P-X6.A', 'IN:B.P-X6.B', 'IN:A.P-X7.A', 'IN:B.P-X7.B', 'X6.Y-X3.A', 'X7.Y-X3.B', 'IN:F0.P-X3.S', 'X3.Y-X4.A'])));
  assert.ok(slow.passed && slow.stars === 1, 'H3: AND, OR and a MUX for the logic half pass with one star');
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
  says('alu-7', 3, /最低位的 CIN 空着，减法每一行都少 1/);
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
