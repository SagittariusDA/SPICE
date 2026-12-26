'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { TextPack: TP } = require('../src/textpack.js');
const { assemble } = require('../build.js');
const { ACTS, IN_GAME, convert, upcoming, check, drift, hook, OUTPUT, FULL } = require('../tools/story-from-markdown.js');
const text = path.join(__dirname, '..', 'text');
const read = file => fs.readFileSync(path.join(text, file), 'utf8').replace(/\r\n/g, '\n');
const base = TP.loadBuiltin();
const part = JSON.parse(read(OUTPUT));
const full = JSON.parse(read(FULL));
const whole = convert();   // all three manuscripts; `part`: the separate Acts III–IV extract
const mains = o => Object.keys(o.levels).filter(id => !TP.isSideId(id));
const LATE_LEVELS = Object.keys(part.levels);
const raw = ACTS.map(([file]) => read(file)).join('\n');
const copy = x => JSON.parse(JSON.stringify(x)); // build.assemble returns objects from a VM
const clean = str => str.replace(/`|\*\*/g, '').trim();

test('all story packs are reproducible, validated and have the same playable text after a merge', () => {
  assert.equal(TP.stringify(whole), read('story.t5-t12.zh-CN.json'));
  assert.equal(TP.stringify(upcoming(whole)), read(OUTPUT));
  const built = check(whole, base);
  assert.deepEqual(check(part, base).errors, []);
  assert.deepEqual(built.errors, []);
  assert.equal(TP.stringify(built.pack), read(FULL));
  assert.deepEqual(TP.validate(part, base).errors, []);
  assert.deepEqual(TP.validate(full).errors, []);
  assert.deepEqual(check(full, base).errors, []);
  assert.deepEqual(check(whole, base).errors, []);
  const missing = copy(whole);
  delete missing.levels['seq-6'];
  assert.ok(check(missing, base).errors.some(e => e.path === 'levels'), 'missing manuscript data cannot hide behind the live text');
  assert.deepEqual(Object.keys(whole.tiers), ['seq', 'can', 'spi', 'cpu', 'vhdl', 'fpga', 'mc', 'mod']);
  assert.equal(Object.keys(whole.levels).length, 42);
  assert.deepEqual(IN_GAME, Object.keys(whole.tiers));
  assert.deepEqual(Object.keys(part.tiers), ['cpu', 'vhdl', 'fpga', 'mc', 'mod']);
  assert.deepEqual(TP.NEXT_TIERS, []);
  assert.equal(LATE_LEVELS.length, 24);
  assert.equal(Object.keys(full.levels).filter(TP.isSideId).length, 132);
  assert.equal(mains(full).length, 65, 'all 65 main levels are playable');
  assert.equal(TP.summarize(base, part).total, 0, 'the game already holds all 24 levels of Acts III and IV');
  assert.deepEqual(full.game, { title: 'SPICE' });
  assert.doesNotMatch(read(FULL), /静电纪元|未完待续|\*\*|`|\uFFFD/);
  const merged = TP.merge(base, part);
  assert.deepEqual(TP.merge(merged, part), merged, 'adding a second copy changes nothing');
  const fromPart = assemble({ text: merged }), fromFile = assemble({ text: full });
  for (const field of ['TIERS', 'CHARACTERS', 'LEVEL_STORY', 'STORY']) {
    assert.deepEqual(copy(fromPart[field]), copy(fromFile[field]));
  }
});

test('Node can preload the complete pack directly into the story adapter', () => {
  const result = spawnSync(process.execPath, ['-e', `
    global.SPICE = { STORY_TEXT: require('./text/story.full.zh-CN.json') };
    const g = require('./src/story.js');
    console.log(JSON.stringify([g.TIERS.map(t => t.id), g.STORY.tierIntro.cpu, g.STORY.epilogue]));
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [Object.keys(full.tiers), part.tiers.cpu.intro, part.epilogue]);
});

// Read the manuscript as a flat sequence of speaker/text pairs independently
// of the heading parser, then reconstruct the game's actual play order. The text is the game's own with all three
// manuscripts over it: a tier that is in the game may differ from its manuscript (see the drift test).
test('all manuscript beats, headings and task fields survive in order and without Markdown', () => {
  const speakers = { delta: 'Δ', xiaofu: '小伏', narrator: '旁白', rewop: 'Rewop', latot: 'Latot（磁带）' };
  const rows = [...raw.matchAll(/^ *- \*\*([^*]+)\*\*：([^\r\n]*)/gm)].map(m => [m[1], clean(m[2])]);
  const values = label => rows.filter(r => r[0] === label).map(r => r[1]);
  const original = rows.filter(r => Object.values(speakers).includes(r[0]));
  assert.equal(original.length, 482);
  const g = assemble({ text: TP.merge(full, whole) });
  const lines = [], tasks = [];
  for (const tier of g.TIERS.slice(4)) {
    lines.push(...g.STORY.tierIntro[tier.id]);
    for (const id of Object.keys(whole.levels).filter(id => id.startsWith(tier.id + '-'))) {
      const task = g.LEVEL_STORY[id];
      tasks.push(task);
      lines.push(...task.dialogueBefore, ...task.dialogueAfter);
    }
    lines.push(...g.STORY.tierOutro[tier.id]);
  }
  lines.push(...g.STORY.epilogue);
  assert.deepEqual(lines.map(l => [speakers[l.who], l.text]), original);
  assert.ok(lines.every(l => l.text.trim() && [...l.text].length <= TP.MAX_LINE_CHARS));
  assert.equal(lines.filter(l => l.who === 'latot').length, 34);
  assert.equal(g.STORY.tierOutro.mod.length, 0);
  assert.equal(g.STORY.epilogue.length, 23);
  assert.deepEqual(tasks.map(l => l.client), values('委托人'));
  assert.deepEqual(tasks.map(l => l.brief), values('题面概要'));
  assert.deepEqual(tasks.map(l => l.fact), values('历史档案'));
  assert.equal(new Set(tasks.map(l => l.fact)).size, 42);
  for (const [id, level] of Object.entries(full.levels)) {
    if (!TP.isSideId(id)) assert.ok(level.fact.trim(), id + ' needs a history note');
  }
  for (const [field, label] of [['era', '时代'], ['_time', '游戏内时间'], ['blurb', '简介']]) {
    assert.deepEqual(Object.values(whole.tiers).map(t => t[field]), values(label));
  }
  const titles = [...raw.matchAll(/^### `([a-z]+-\d+)` · (.+)$/gm)].map(m => [m[1], clean(m[2])]);
  assert.deepEqual(Object.entries(whole.levels).map(([id, l]) => [id, l._title]), titles);
});

test('the built-in release reaches the real finale without a teaser or duplicate outro', () => {
  const g = assemble();
  assert.deepEqual([g.TIERS.length, g.MAIN_LEVELS.length, g.LEVELS.length], [12, 65, 197]);
  assert.equal(g.STORY.nextTier, null);
  assert.equal(assemble({ text: full }).STORY.nextTier, null);
  assert.deepEqual(copy(g.STORY.epilogue), whole.epilogue);
  assert.equal(g.STORY.epilogue.at(-1).text, TP.LAST_EPILOGUE_LINE);
  assert.deepEqual(base, TP.loadBuiltin());
  assert.deepEqual(full.characters, base.characters);
  assert.deepEqual(full.prologue, base.prologue);
  // Dates and expanded headings are manuscript metadata. The game sees exactly the same text.
  assert.deepEqual(TP.merge(base, full), base);
  assert.deepEqual(TP.validate(full, null, { levelIds: TP.levelFileIds() }).errors, []);
  assert.equal(full.tiers.alu.outro.filter(l => l.text.startsWith('（广播）各位市民听见了吗')).length, 1);
  for (const id of LATE_LEVELS) {
    const l = g.LEVEL_STORY[id];
    assert.ok(l.client && l.brief && l.dialogueBefore.length && l.dialogueAfter.length && l.fact, id);
    assert.ok(l.dialogueBefore.concat(l.dialogueAfter).every(x => x.who !== 'delta'), id + ': no new speech after shutdown');
  }
});

test('the 24 late boards use their real puzzles, and the standalone extract is safe to merge', t => {
  const g = assemble(), late = g.MAIN_LEVELS.slice(41);
  assert.deepEqual(Array.from(late, l => l.id), LATE_LEVELS);
  for (const level of late) {
    assert.ok(level.solution && (level.bus || level.mode === 'stage'), level.id);
    const l = part.levels[level.id];
    assert.deepEqual(copy(level.dialogueBefore), l.before);
    assert.deepEqual(copy(level.dialogueAfter), l.after);
    assert.equal(level.client, l.client);
    assert.equal(level.brief, l.brief);
    assert.equal(level.fact, l.fact);
  }
  const board = late.find(l => l.id === 'fpga-1');
  assert.deepEqual(copy(board.chip.stuck), { 12: 0, 14: 1 });
  assert.match(board.brief, /这块老板子有两格烧坏了。$/);
  assert.equal(board.brief.split('两格烧坏了').length, 2);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-story-'));
  const file = path.join(dir, 'full.json');
  t.after(() => { fs.rmSync(file, { force: true }); fs.rmdirSync(dir); });
  const args = [path.join(__dirname, '..', 'tools', 'check-text.js'), '--merge', path.join(text, OUTPUT), '--out', file];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), base);
});

test('incomplete or mislabelled manuscripts and invalid staged packs fail loudly', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-markdown-'));
  const name = ACTS[0][0];
  t.after(() => {
    fs.rmSync(path.join(dir, name), { force: true });
    fs.rmdirSync(dir);
  });
  for (const [from, to, pattern] of [
    ['**Δ**', '**未知人物**', /未知字段、说话人/],
    ['**旁白**：', '**旁白**：' + '长'.repeat(61), /台词须为/],
    ['### `seq-2`', '### `seq-1`', /重复字段/],
    ['seq.intro', 'mos.intro', /场景标识/],
    [/^- \*\*历史档案\*\*：.*$/m, '', /关卡缺少历史档案/],
  ]) {
    fs.writeFileSync(path.join(dir, name), read(name).replace(from, to));
    assert.throws(() => convert(dir), pattern);
  }
  const partial = copy(part);
  delete partial.levels['cpu-3'];
  partial.levels['cpu-5'].after = [];
  partial.epilogue[4].who = 'unknown';
  partial.levels['mod-5'].fact = '  ';
  assert.deepEqual(new Set(check(partial).errors.map(e => e.path)),
    new Set(['levels.cpu-3', 'levels.cpu-5.after', 'levels.mod-5.fact', 'epilogue[4]', 'levels']));
});

// A tier whose levels are in the game has its text in text/story.zh-CN.json, like tiers 1–4 (CONTRACT §10).
test('--hook puts the scenes of a tier into the game\'s text, keeps a written 题面, and can run again', () => {
  const game = JSON.parse(read(TP.FILE_NAME));
  // a tier as it starts: every slot empty, the 题面 of one level already written to fit the board
  const empty = copy(game);
  Object.assign(empty.tiers.seq, { intro: [], outro: [] });
  for (const id of mains(whole).filter(id => id.startsWith('seq-'))) Object.assign(empty.levels[id], { client: '', brief: '', before: [], after: [] });
  empty.levels['seq-5'].brief = '照电路写好的题面。';
  const now = hook('seq', whole, empty), again = hook('seq', whole, now);
  assert.deepEqual(again, now, 'nothing changes the second time');
  assert.deepEqual([now.tiers.seq.intro, now.tiers.seq.outro], [whole.tiers.seq.intro, whole.tiers.seq.outro]);
  assert.deepEqual([now.tiers.seq.name, now.tiers.seq.era, now.tiers.seq.blurb], [whole.tiers.seq.name, whole.tiers.seq.era, whole.tiers.seq.blurb]);
  for (const id of ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7']) {
    const a = now.levels[id], b = whole.levels[id];
    assert.deepEqual([a.client, a.before, a.after], [b.client, b.before, b.after], id);
    assert.equal(a.brief, id === 'seq-5' ? '照电路写好的题面。' : b.brief, id + ': an empty 题面 gets the summary, a written one stays');
    assert.equal(a.fact, b.fact || game.levels[id].fact, id + ': the script\'s 历史档案, or the one the game has');
    assert.equal(a._title, undefined, 'the script\'s titles stay in the pack');
  }
  assert.deepEqual([now.prologue, now.epilogue, now.tiers.alu, now.levels['alu-7']], [game.prologue, game.epilogue, game.tiers.alu, game.levels['alu-7']]);
  assert.deepEqual(TP.validate(now, null, { levelIds: Object.keys(now.levels) }).errors, []);
  assert.throws(() => hook('cpus', whole, game), /「cpus」还没有关卡/);
  const older = copy(game);
  older.epilogue = [{ who: 'narrator', text: '旧预告' }];
  assert.deepEqual(drift(whole, older), ['epilogue']);
  assert.deepEqual(hook('mod', whole, older), game);
});

test('all 42 Act II–IV board titles, tasks, dialogues and history notes bind to the same manuscript id', () => {
  const game = JSON.parse(read(TP.FILE_NAME));
  const boards = assemble().MAIN_LEVELS.slice(23);
  assert.equal(boards.length, 42);
  for (const key of IN_GAME) {
    const empty = copy(game);
    empty.tiers[key].intro = [];
    if (key === 'mod') empty.epilogue = [];
    else empty.tiers[key].outro = [];
    for (const { id } of boards.filter(l => l.tier === key)) {
      Object.assign(empty.levels[id], { client: '', brief: '', before: [], after: [], fact: '' });
    }
    const now = hook(key, whole, empty);
    assert.deepEqual(hook(key, whole, now), now);
    assert.deepEqual(now, game);
  }
  for (const board of boards) {
    const { id, title, client, brief, dialogueBefore, dialogueAfter, fact } = board;
    const { _title, ...fields } = whole.levels[id];
    assert.equal(title, _title.split('（')[0], id);
    assert.deepEqual(copy({ client, brief, before: dialogueBefore, after: dialogueAfter, fact }), fields, id);
  }
  // A place that is no level of the game stops the tool
  const without = copy(game); delete without.levels['can-5'];
  assert.throws(() => hook('can', whole, without), /没有 levels\.can-5/);
});

test('drift: the game\'s text of a tier it has is the script\'s, word for word; a changed line is named', () => {
  const game = JSON.parse(read(TP.FILE_NAME));
  assert.deepEqual(drift(whole, game), []);
  const other = copy(game);
  other.levels['seq-2'].before[0].text = '换了一句。';
  other.tiers.seq.blurb = '换了。';
  other.levels['seq-2'].brief = '题面不算。';
  assert.deepEqual(drift(whole, other), ['tiers.seq.blurb', 'levels.seq-2.before']);
  // the name of the place is the game's, not the script's
  const six = copy(game); six.levels['can-5'].client = '某人';
  assert.deepEqual(drift(whole, six), ['levels.can-5.client']);
});
