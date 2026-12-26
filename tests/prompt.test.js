// The rewrite prompt (text/PROMPT-rewrite-story.md, player request 8) against the story file it is handed with.
// The prompt quotes the story and states counts the model is told to check itself against, so a story edit can
// leave it wrong without anyone noticing: in v1.1 gate-3's fact stopped printing 非(A 或 B) = 非A 且 非B (gate-4's
// three-star circuit, CONTRACT §6), and the prompt still quoted it. These checks keep the two files in step.
// Run: node --test tests/prompt.test.js   (node --test tests/ loads it through tests/index.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const P = fs.readFileSync(path.join(ROOT, 'text', 'PROMPT-rewrite-story.md'), 'utf8');
const S = JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), 'utf8'));
const CONTRACT = fs.readFileSync(path.join(ROOT, 'docs', 'CONTRACT.md'), 'utf8');
const TP = require('../src/textpack.js').TextPack;

// ---------------------------------------------------------------- the story, as the prompt counts it
// After Act I there is one batch per tier. The finale follows the last puzzle.
const SEQ_KEYS = ['seq.intro', 'seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7', 'seq.outro'];
const CAN_KEYS = ['can.intro', 'can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6', 'can.outro'];
const PARTS = [ // the prompt's parts (输出), in play order
  ['prologue', 'mos.intro', 'mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5', 'mos.outro'],
  ['gate.intro', 'gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5', 'gate-6', 'gate-7', 'gate-8', 'gate.outro'],
  ['adder.intro', 'add-1', 'add-2', 'add-3', 'adder.outro',
    'alu.intro', 'alu-1', 'alu-2', 'alu-3', 'alu-4', 'alu-5', 'alu-6', 'alu-7', 'alu.outro'],   // v1.4: the 运算器 tier is in part 3
  SEQ_KEYS,
  CAN_KEYS,
  ['spi.intro', 'spi-1', 'spi-2', 'spi-3', 'spi-4', 'spi-5', 'spi.outro'],
  ...[['cpu', 7], ['vhdl', 4], ['fpga', 4], ['mc', 4], ['mod', 5]].map(([id, n]) => [
    id + '.intro', ...Array.from({ length: n }, (_, i) => id + '-' + (i + 1)), id === 'mod' ? 'epilogue' : id + '.outro',
  ]),
].map(keys => keys.flatMap(k => (/^[a-z]+-\d+$/.test(k) ? [k + '.before', k + '.after'] : [k])))
  .map(keys => keys.filter(k => sceneLines(k).length > 0));
function sceneLines(key) {
  if (key === 'prologue' || key === 'epilogue') return S[key];
  const [a, b] = key.split('.');
  return S.tiers[a] ? S.tiers[a][b] : S.levels[a][b];
}
const WRITTEN = PARTS.slice(0, 3);   // the parts a rewrite works on
const linesOf = (parts) => parts.flat().flatMap(k => sceneLines(k).map(l => ({ k, who: l.who, text: l.text })));
const lines = linesOf(WRITTEN);
const dialogue = lines.map(l => l.text).join('\n');
const storyText = linesOf(PARTS).map(l => l.text).join('\n') + '\n' + Object.values(S.levels).map(l => [l.client, l.brief, l.fact].join('\n')).join('\n') +
  '\n' + Object.values(S.tiers).map(t => [t.name, t.era, t.blurb].join('\n')).join('\n');
const count = (re, s) => (s.match(re) || []).length;

// ---------------------------------------------------------------- the prompt
const section = (name) => {
  const a = P.indexOf('\n## ' + name);
  assert.ok(a >= 0, 'the prompt has a section 「' + name + '」');
  const b = P.indexOf('\n## ', a + 4);
  return P.slice(a, b < 0 ? undefined : b);
};
const rule = (sec, n) => {
  const m = sec.match(new RegExp('\\n' + n + '\\. ([^\\n]+)'));
  assert.ok(m, 'rule ' + n + ' found');
  return m[1];
};
const quotes = (s) => [...s.matchAll(/「([^「」]+)」/g)].map(m => m[1]);
const nums = (re, where) => {
  const m = P.match(re);
  assert.ok(m, 'the prompt states ' + where + ' (' + re + ')');
  return m.slice(1).map(Number);
};
const DEMO_START = P.indexOf('改法示范（');
const DEMO_END = P.indexOf('\n## 输出');
// The lines of the first version that the prompt names so that they are not written back (去 AI 味, rules 3 and 8):
// from v1.2 the built-in text is a rewrite that no longer holds them. [start, end) ranges in P.
const GONE = [/\n3\. 最早那一版有下面这些金句[^\n]*/, /最早那一版的 after 里有下面这些讲课的句子[^\n]*?去掉电路名/].map((re) => {
  const m = re.exec(P);
  assert.ok(m, 'the prompt has the list ' + re);
  return [m.index, m.index + m[0].length];
});
const inGone = (i) => GONE.some(([a, b]) => i >= a && i < b);
// quotes that are not story text: section names, what the characters never say, patterns, banned words, instructions
const NOT_STORY = new Set(['任务', '硬性格式', '去 AI 味', '必须保留', '不要写', '我很担心你', '我们一定能赢', '眼神里闪过一丝',
  '嘴角微微上扬', '没再说话', '沉默了', '看了很久', '（门外：“有人吗？”……脚步声走远了。）', 'A 为真', '运行测试', '运行',
  'A、B 不同时', 'X 就是 Y', '会 A，才 B', '少一个 A，就少一个 B', '少一处破绽', '不是……而是……', '不在……在于……', '某种意义上',
  '仿佛', '继续', '只做第 2 段', '只改序章和 gate-4',
  // v1.2: the rewritten text no longer holds these; the prompt still names them as a word Rewop never says and as
  // two marks to use sparingly
  '监控', '——', '记住',
  // v1.5: the 待补的空位 section: its name, two things the owner may say, and two names of parts of the prompt; and what
  // the owner says to have part 4 or 5 rewritten
  '待补的空位', '补空位', '写 seq-6 的剧情', '题面', '角色', '改第 4 段', '改第 5 段']);
// De Morgan's second form: gate-4's three-star circuit (same patterns as tests/hints-steps.test.js, gate-4)
const DE_MORGAN_2 = [/非\s*\(?\s*A\s*或\s*B\s*\)?\s*=\s*非\s*A\s*且\s*非\s*B/, /非\s*A\s*且\s*非\s*B\s*=\s*非\s*\(\s*A\s*或\s*B\s*\)/];

// ---------------------------------------------------------------- quotes
test('prompt: every quote is story text, an invented example (改法示范), or a known non-story word', () => {
  assert.ok(DEMO_START > 0 && DEMO_END > DEMO_START, 'the 改法示范 block is found');
  const stale = [];
  for (const m of P.matchAll(/「([^「」]+)」/g)) {
    const q = m[1];
    if (storyText.includes(q) || NOT_STORY.has(q) || (m.index > DEMO_START && m.index < DEMO_END) || inGone(m.index)) continue;
    stale.push('「' + q + '」');
  }
  assert.deepEqual(stale, [], 'quoted as if from the story, but not in text/story.zh-CN.json: update the prompt');
});

test('prompt: the invented examples (改法示范) are not in the story, and the lines it lets the model keep are whole lines', () => {
  const demo = P.slice(DEMO_START, DEMO_END);
  for (const q of quotes(demo).filter(q => Array.from(q).length >= 4)) {
    assert.ok(!dialogue.includes(q), '改法示范 「' + q + '」 is in the story: the model would take it for the answer');
  }
  const keepable = section('任务').match(/下面这几句本来就好笑[^\n]*/);
  assert.ok(keepable, '任务 lists the lines that are funny as they are');
  const whole = new Set(lines.map(l => l.text));
  for (const q of quotes(keepable[0])) assert.ok(whole.has(q), '「' + q + '」 is a whole line of the story');
});

test('prompt: the old lines it names so that they stay out (去 AI 味 3 and 8) are not in the story', () => {
  const gone = [...P.matchAll(/「([^「」]+)」/g)].filter(m => inGone(m.index)).map(m => m[1]).filter(q => Array.from(q).length >= 4);
  assert.ok(gone.length >= 20, 'both lists are read: ' + gone.length + ' lines');
  for (const q of gone) assert.ok(!storyText.includes(q), '「' + q + '」 is named as a line that is gone, but it is in the story');
});

test('prompt: rule 2\'s keep-word examples are keep words of their level', () => {
  const r2 = rule(section('必须保留'), 2);
  const ex = [...r2.matchAll(/((?:mos|gate|add)-\d) 的「([^」]+)」/g)].map(m => [m[1], m[2]]);
  assert.ok(ex.length >= 2, 'rule 2 gives examples: ' + r2);
  for (const [id, word] of ex) assert.ok((S.levels[id].keep || []).includes(word), id + ' keep ' + JSON.stringify(S.levels[id].keep) + ' has 「' + word + '」');
  assert.deepEqual(quotes(r2).filter(q => !ex.some(([, w]) => w === q)), [], 'rule 2 quotes nothing else (the old gate-3 formula was here)');
});

test('prompt: De Morgan\'s second form (gate-4\'s answer) is printed nowhere, and rule 8 keeps it out of the rewrite', () => {
  for (const re of DE_MORGAN_2) assert.ok(!re.test(P), 'the prompt prints De Morgan\'s second form ' + re);
  assert.ok(!/非\(A 或 B\)|两种写法/.test(P), 'the prompt still mentions the old gate-3 fact');
  for (const re of DE_MORGAN_2) assert.ok(!re.test(S.levels['gate-3'].fact), 'gate-3\'s fact prints the second form again: update rule 8');
  assert.match(S.levels['gate-3'].fact, /另一种写法/, 'gate-3\'s fact says a second form exists');
  const r8 = rule(section('必须保留'), 8);
  // rule 8 names the one form that may be written: the one gate-3's fact gives, so a model fed an older file (whose
  // gate-3 fact gave both forms) still knows which one to drop
  const first = r8.match(/德·摩根定律只写「([^」]+)」这一种写法/);
  assert.ok(first, 'rule 8 names the form of De Morgan\'s law that may be written');
  assert.ok(S.levels['gate-3'].fact.includes(first[1]), 'gate-3\'s fact gives 「' + first[1] + '」');
  assert.match(r8, /gate-4 过关以前哪里都不写，gate-3 的 fact 里也不写/);
  // the levels whose last hint leaves the player a step (CONTRACT §6, tests/hints-steps.test.js)
  const std = CONTRACT.match(/last-hint standard applies to ([^*]+?)\*\*/);
  assert.ok(std, 'CONTRACT §6 names the levels of the last-hint standard');
  const want = std[1].replace(/\s+/g, ' ').split(/,| and /).map(s => s.trim()).filter(Boolean).sort();
  const got = (r8.split(/这[一二三四五六七八九十]+关/)[0].match(/(?:mos|gate|add|alu|seq|can|spi)-\d/g) || []).sort();
  assert.deepEqual(got, want, 'rule 8 names the levels of CONTRACT §6');
  assert.equal(got.length, 40, 'every main level but mos-1');
  assert.match(r8, /这四十关（也就是除了 mos-1 的每一关）/);
  assert.match(section('交付前自检'), /「必须保留」第 8 条那四十关/);
  for (const q of quotes(r8)) assert.ok(storyText.includes(q), 'rule 8 quotes 「' + q + '」 from the story');
  assert.match(section('交付前自检'), /「必须保留」第 8 条/, 'the self-check repeats rule 8');
});

test('prompt: the notation examples in 硬性格式 are written as in the story', () => {
  const m = section('硬性格式').match(/公式和记号照原样写：([^\n]+?)。中文/);
  assert.ok(m, '硬性格式 gives notation examples');
  for (const f of m[1].split('、')) assert.ok(storyText.includes(f), '「' + f + '」 is in the story');
});

test('prompt: no phone-row character counting (the game keeps a last row from holding one or two characters)', () => {
  assert.doesNotMatch(P, /18–19 个字|16–18 个字|19–22|17–22|逐句数字数|两个算一个/);
  assert.match(section('硬性格式'), /每句最多 60 字/);
});

// ---------------------------------------------------------------- counts
test('prompt: per-part scene and line counts, caps and the opening match the story', () => {
  const all = WRITTEN.flat();
  assert.equal(new Set(all).size, 55, '55 Act I scenes, each in one part');
  assert.equal(new Set(PARTS.flat()).size, 155);
  const n = WRITTEN.map(keys => keys.reduce((a, k) => a + sceneLines(k).length, 0));
  const caps = n.map(x => Math.floor(x * 1.1));
  WRITTEN.forEach((keys, i) => {
    assert.deepEqual(nums(new RegExp('第 ' + (i + 1) + ' 段：[^\\n]*（(\\d+) 场戏，原文 (\\d+) 句台词，改完不超过 (\\d+) 句）'), 'part ' + (i + 1) + ' in 输出'),
      [keys.length, n[i], caps[i]], 'part ' + (i + 1) + ': scenes, original lines, +10% cap');
  });
  assert.deepEqual(nums(/第 1 段不超过 (\d+) 句，第 2 段不超过 (\d+) 句，第 3 段不超过 (\d+) 句/, 'the caps in 任务'), caps);
  assert.deepEqual(nums(/总句数：第 1 段最多 (\d+) 句，第 2 段最多 (\d+) 句，第 3 段最多 (\d+) 句/, 'the caps in 自检'), caps);
  assert.deepEqual(nums(/第 1 段最多 (\d+) 句，第 2 段最多 (\d+) 句，第 3 段最多 (\d+) 句；没有一场戏原样照抄/, 'the copy limits'), n.map(x => Math.floor(x / 3)));
  const opening = ['prologue', 'mos.intro', 'mos-1.before'].reduce((a, k) => a + sceneLines(k).length, 0);
  const [cap, orig] = nums(/这三场加起来不超过 (\d+) 句（原文 (\d+) 句）/, 'the opening');
  assert.equal(orig, opening, 'prologue + mos intro + mos-1 before');
  assert.ok(cap >= orig);
});

test('prompt: scene endings, narrator lines, 「……」 and the scene ranges match the story', () => {
  const last = (k) => { const a = sceneLines(k); return a[a.length - 1]; };
  const deltaEnds = WRITTEN.map(keys => keys.filter(k => last(k).who === 'delta').length);
  const all = deltaEnds.reduce((a, b) => a + b, 0);
  assert.deepEqual(nums(/原文 (\d+) 场戏有 (\d+) 场是 Δ 收尾/, 'the Δ endings'), [55, all]);
  const under = WRITTEN.map(keys => Math.floor((keys.length - 1) / 2));
  assert.deepEqual(nums(/第 1 段 (\d+) 场里最多 (\d+) 场，第 2 段 (\d+) 场里最多 (\d+) 场，第 3 段 (\d+) 场里最多 (\d+) 场/, 'the Δ-ending caps'),
    WRITTEN.flatMap((keys, i) => [keys.length, under[i]]));
  assert.deepEqual(nums(/Δ 说最后一句的戏：第 1 段最多 (\d+) 场，第 2 段最多 (\d+) 场，第 3 段最多 (\d+) 场/, 'the Δ-ending caps in 自检'), under);
  // narrator endings: at most a third of the scenes; the 新零件 line and the fixed last line do not count
  const third = WRITTEN.map(keys => Math.floor(keys.length / 3));
  const narrEnds = WRITTEN.map(keys => keys.filter(k => k !== 'epilogue' && last(k).who === 'narrator' && !/^新零件/.test(last(k).text)).length);
  assert.deepEqual(nums(/每段不超过三分之一：第 1 段最多 (\d+) 场，第 2 段最多 (\d+) 场，第 3 段最多 (\d+) 场/, 'the narrator-ending caps'), third);
  assert.deepEqual(nums(/旁白收尾的戏：第 1 段最多 (\d+) 场，第 2 段最多 (\d+) 场，第 3 段最多 (\d+) 场/, 'the narrator-ending caps in 自检'), third);
  narrEnds.forEach((x, i) => assert.ok(x <= third[i], 'the story itself keeps the narrator-ending cap in part ' + (i + 1)));
  // narrator lines
  const narr = WRITTEN.map(keys => lines.filter(l => keys.includes(l.k) && l.who === 'narrator').length);
  const nl = nums(/全篇不超过 (\d+) 句：第 1 段最多 (\d+) 句，第 2 段最多 (\d+) 句，第 3 段最多 (\d+) 句（原文 (\d+)、(\d+)、(\d+) 句/, 'the narrator caps');
  assert.deepEqual(nl.slice(4), narr, 'the original narrator lines per part');
  assert.equal(nl[1] + nl[2] + nl[3], nl[0]);
  nl.slice(1, 4).forEach((c, i) => assert.ok(c >= narr[i], 'narrator cap of part ' + (i + 1) + ' holds for the story'));
  assert.deepEqual(nums(/旁白：第 1 段最多 (\d+) 句，第 2 段最多 (\d+) 句，第 3 段最多 (\d+) 句/, 'the narrator caps in 自检'), nl.slice(1, 4));
  // 「……」
  assert.deepEqual(nums(/全篇留 (\d+)–(\d+) 个（原文 (\d+) 个），每段 (\d+)–(\d+) 个/, 'the 「……」 rule'), [6, 12, count(/……/g, dialogue), 2, 4]);
  // 小伏's ！ in the story: about half, so the 60% cap holds for it
  const xf = lines.filter(l => l.who === 'xiaofu');
  assert.ok(xf.filter(l => /！$/.test(l.text)).length / xf.length <= 0.6, '小伏 ends at most 60% of her lines with ！');
  // per-scene ranges hold for the story
  const [b0, b1, a0, a1] = nums(/每关 before (\d+)–(\d+) 句，after (\d+)–(\d+) 句/, 'the scene ranges');
  for (const [id, lv] of Object.entries(S.levels).filter(([id]) => /^(mos|gate|add|alu)-/.test(id))) {   // Act I has its own pacing limits
    assert.ok(lv.before.length >= b0 && lv.before.length <= b1, id + ' before has ' + lv.before.length + ' lines');
    assert.ok(lv.after.length >= a0 && lv.after.length <= a1, id + ' after has ' + lv.after.length + ' lines');
  }
  // Compare every manuscript batch with its independently computed range and limits.
  const rows = P.split('\n').filter(line => /^\| \d+ \| [a-z]+ \|/.test(line)).map(line => line.split('|').slice(1, -1).map(x => x.trim()));
  assert.equal(rows.length, 8);
  for (const [index, row] of rows.entries()) {
    const n = index + 4, keys = PARTS[n - 1], sum = keys.reduce((a, k) => a + sceneLines(k).length, 0);
    const ids = [...new Set(keys.map(k => k.split('.')[0]).filter(k => /-/.test(k)))];
    assert.equal(Number(row[0]), n);
    assert.equal(row[1], keys[0].split('.')[0]);
    assert.equal(row[2], ids[0] + ' 到 ' + ids.at(-1) + (n === 11 ? '，含 epilogue' : ''));
    assert.deepEqual(row.slice(3).map(Number), [keys.length, sum, Math.floor(sum * 1.1), Math.floor(sum / 3)], 'part ' + n);
    assert.equal(TP.copyCaps(S)[n - 1], Number(row.at(-1)));
  }
  assert.ok(linesOf(PARTS).every(l => Array.from(l.text).length <= TP.MAX_LINE_CHARS));
  const limit = nums(/每句最多 (\d+) 字，这是硬上限/, 'dialogue limit')[0];
  assert.ok(Math.max(...lines.map(l => Array.from(l.text).length)) <= limit, 'the opening act respects the writing guide');
});

// ---------------------------------------------------------------- CONTRACT §10
test('prompt: its format rules match CONTRACT §10 and SPICE.TextPack', () => {
  const fmt = section('硬性格式');
  assert.match(fmt, new RegExp('who 只用 ' + TP.CHARACTER_KEYS.join('、')));
  assert.match(fmt, new RegExp('每句最多 ' + TP.MAX_LINE_CHARS + ' 字'));
  assert.deepEqual(quotes(rule(section('必须保留'), 5)), [TP.LAST_EPILOGUE_LINE]);
  assert.equal(S.epilogue[S.epilogue.length - 1].text, TP.LAST_EPILOGUE_LINE);
  const order = section('任务').split('关卡对照')[1];
  assert.deepEqual(order.match(/[a-z]+-\d+/g), TP.MAIN_LEVEL_IDS, '关卡对照 lists the 65 main levels in play order');
  // every word the validator warns about is on the prompt's 不要写 list, and the position and Markdown marks in 硬性格式
  const warns = (text) => TP.validate({ format: 'spice-story-text', version: 1, levels: { 'mos-1': { before: [{ who: 'delta', text }] } } }, S).warnings.length;
  const dont = rule(section('必须保留'), 7).split('不要写：')[1];
  for (const w of ['调色板', '元件', '网络', '「运行」', '泡泡座']) {
    assert.ok(dont.includes(w), '不要写 lists ' + w);
    assert.ok(warns('写了' + w + '。') > 0, 'TextPack warns about ' + w);
  }
  for (const w of ['旁边', '左边', '右边', '上方', '下方']) assert.ok(fmt.includes(w) && warns('在' + w + '的面板。') > 0, w);
  for (const [mark, text] of [['**', '加**粗**'], ['`', '反`引号'], ['#', '# 标题']]) assert.ok(fmt.includes(mark) && warns(text) > 0, mark);
  // the shape of part 2 (输出) is a valid partial pack once its placeholders are filled with the story's text
  const ex = JSON.parse(section('输出').match(/第 2 段的样子：(\{[^\n]+\})/)[1].replace(/\{…\}/g, '{}').replace(/, …,/g, ','));
  assert.deepEqual([ex.format, ex.version, ex.lang, ex._part, Object.keys(ex.tiers), Object.keys(ex.levels)],
    ['spice-story-text', 1, S.lang, '2/3', ['gate'], ['gate-1', 'gate-8']]);
  const part2 = { format: ex.format, version: ex.version, lang: ex.lang, _part: ex._part, tiers: { gate: S.tiers.gate }, levels: {} };
  TP.MAIN_LEVEL_IDS.filter(id => id.startsWith('gate-')).forEach(id => { part2.levels[id] = S.levels[id]; });
  assert.deepEqual(TP.validate(part2, S), { errors: [], warnings: [], todo: [] });
});

// ---------------------------------------------------------------- story slots (v1.5, DESIGN-v15 §6; v1.6, v1.7, DESIGN-v16 §10)
test('both writing guides identify the complete story and the prompt names all 42 boards in Acts II–IV', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'text', 'README.md'), 'utf8');
  assert.deepEqual(TP.validate(S).todo, []);
  for (const guide of [section('待补的空位'), readme]) assert.match(guide, /现有 65 关主线均已写完/);
  const boards = require('../build.js').assemble().MAIN_LEVELS.slice(23);
  assert.equal(boards.length, 42);
  for (const board of boards) {
    assert.ok(section('任务').includes(board.id + ' ' + board.title), board.id);
    assert.equal(S.levels[board.id].brief, board.brief);
    assert.equal(S.levels[board.id].fact, board.fact);
  }
  for (const key of ['seq.outro', 'can-6.after', 'spi-5.before', 'cpu.intro', 'epilogue']) {
    assert.ok(sceneLines(key).some(l => l.who === 'latot'), key);
    assert.ok(section('待补的空位').includes(key));
  }
});

test('prompt: the 支线练习关 section counts the side levels and names their files as they are', () => {
  const side = section('支线练习关');
  const all = TP.loadBuiltin();
  const sideIds = Object.keys(all.levels).filter(TP.isSideId);
  assert.ok(sideIds.length > 0, 'the game has side levels');
  assert.match(section('任务'), new RegExp(TP.MAIN_LEVEL_IDS.length + ' 关主线 levels'));
  assert.match(side, new RegExp(TP.MAIN_LEVEL_IDS.length + ' 关主线之外，游戏还有 ' + sideIds.length + ' 道支线练习'));
  // each side file, with the number of levels it holds
  const files = TP.sideFiles().map(f => [path.basename(f), Object.keys(JSON.parse(fs.readFileSync(f, 'utf8')).levels).length]);
  assert.equal(files.reduce((a, f) => a + f[1], 0), sideIds.length);
  for (const [name, n] of files) assert.ok(side.includes(name + '（' + n + ' 关）'), 'the prompt names ' + name + ' with its ' + n + ' levels');
  assert.deepEqual(side.match(/side-[\w-]+\.json/g).filter(n => n !== 'side-*.json').sort(), files.map(f => f[0]).sort(), 'and no other side file');
  // the answer it asks for is a valid partial pack: format, version, lang and the levels of one file, no scenes
  const first = JSON.parse(fs.readFileSync(TP.sideFiles()[0], 'utf8'));
  const answer = Object.assign({ format: 'spice-story-text', version: 1, lang: S.lang }, { levels: first.levels });
  assert.deepEqual(TP.validate(answer, all), { errors: [], warnings: [], todo: [] });
  assert.match(side, /\{"format": "spice-story-text", "version": 1, "lang": "zh-CN", "levels": \{"mos-2s1"/);
  assert.ok(TP.validate(Object.assign({}, answer, { levels: { 'mos-2s1': Object.assign({ before: [{ who: 'delta', text: '开工。' }] }, first.levels['mos-2s1']) } }), all).warnings.length > 0,
    'a scene on a side level is a warning, as the prompt says (不要写 before、after)');
  // every side entry has only the fields the prompt lists
  for (const id of sideIds) for (const k of Object.keys(all.levels[id])) assert.ok(['client', 'brief', 'fact', 'keep'].includes(k), id + '.' + k);
  // text/README.md tells the owner where the side text lives
  const readme = fs.readFileSync(path.join(__dirname, '..', 'text', 'README.md'), 'utf8');
  for (const [name, n] of files) assert.ok(readme.includes('`' + name + '`'), 'text/README.md names ' + name);
  assert.match(readme, new RegExp(sideIds.length + ' 道支线练习'));
});

// ---------------------------------------------------------------- the game's copy count (src/textpack.js)
test('prompt: the copy limits printed in 自检 are the caps the game\'s import report uses', () => {
  // TextPack.copyCaps computes them from the built-in story: a third of each part's lines, rounded down
  // The limits for the last eight parts are in the table in 输出.
  const caps = TP.copyCaps(S);
  assert.equal(caps.length, 11);
  assert.deepEqual(nums(/第 1 段最多 (\d+) 句，第 2 段最多 (\d+) 句，第 3 段最多 (\d+) 句；没有一场戏原样照抄/, 'the copy limits'), caps.slice(0, 3));
  assert.deepEqual(TP.summarize(S, { prologue: S.prologue }).copyCaps, caps);
  // the game splits the scenes into the prompt's parts
  const held = TP.summarize(S, Object.assign({}, S, { game: { title: '改' } })).heldParts;
  assert.deepEqual(held, PARTS.map(keys => keys.reduce((a, k) => a + sceneLines(k).length, 0)));
  // and its definition is the one the prompt gives: 只改标点、删个「……」、换一两个字，都算照抄
  assert.match(P, /只改标点、删个「……」、换一两个字，都算照抄/);
  const first = S.prologue[0];
  const s = TP.summarize(S, { prologue: [{ who: first.who, text: first.text.replace(/[，。]/g, '！') }, { who: 'narrator', text: '这一句是新写的，原文里没有。' }] });
  assert.deepEqual([s.held, s.copied], [2, 1]);
});
