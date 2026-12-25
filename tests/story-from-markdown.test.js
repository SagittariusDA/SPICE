'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { TextPack: TP } = require('../src/textpack.js');
const { assemble } = require('../build.js');
const { ACTS, IN_GAME, PLACE, convert, upcoming, check, drift, hook, OUTPUT, FULL } = require('../tools/story-from-markdown.js');
const text = path.join(__dirname, '..', 'text');
const read = file => fs.readFileSync(path.join(text, file), 'utf8');
const base = TP.loadBuiltin();
const part = JSON.parse(read(OUTPUT));
const full = JSON.parse(read(FULL));
const whole = convert();   // all three manuscripts; `part`: only the tiers that have no levels in the game yet
const mains = o => Object.keys(o.levels).filter(id => !TP.isSideId(id));
const NEXT_LEVELS = Object.keys(part.levels);
const raw = ACTS.map(([file]) => read(file)).join('\n');
const copy = x => JSON.parse(JSON.stringify(x)); // build.assemble returns objects from a VM
const clean = str => str.replace(/`|\*\*/g, '').trim();

test('both story packs are reproducible, validated and have the same playable text after a merge', () => {
  assert.equal(TP.stringify(upcoming(whole)), read(OUTPUT));
  const built = check(part, base);
  assert.deepEqual(built.errors, []);
  assert.equal(TP.stringify(built.pack), read(FULL));
  assert.deepEqual(TP.validate(part, base).errors, []);
  assert.deepEqual(TP.validate(full).errors, []);
  assert.deepEqual(check(full, base).errors, []);
  assert.deepEqual(Object.keys(whole.tiers), ['seq', 'can', 'spi', 'cpu', 'vhdl', 'fpga', 'mc', 'mod']);
  assert.equal(Object.keys(whole.levels).length, 36);
  assert.deepEqual([IN_GAME, Object.keys(part.tiers)], [['seq', 'can'], TP.NEXT_TIERS]);
  assert.equal(NEXT_LEVELS.length, 27);
  assert.equal(Object.keys(full.levels).filter(TP.isSideId).length, 42);
  assert.equal(mains(full).length, 63, 'the 36 of the game (two more than the script has for tier 5, and two for tier 6) and the 27 to come');
  assert.equal(TP.summarize(base, part).levels, 27);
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
    console.log(JSON.stringify([g.TIERS.map(t => t.id), g.STORY.tierIntro.spi, g.STORY.epilogue]));
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [Object.keys(full.tiers), part.tiers.spi.intro, part.epilogue]);
});

// Read the manuscript as a flat sequence of speaker/text pairs independently
// of the heading parser, then reconstruct the game's actual play order. The text is the game's own with all three
// manuscripts over it: a tier that is in the game may differ from its manuscript (see the drift test).
test('all manuscript beats, headings and task fields survive in order and without Markdown', () => {
  const speakers = { delta: 'Δ', xiaofu: '小伏', narrator: '旁白', rewop: 'Rewop', latot: 'Latot（磁带）' };
  const rows = [...raw.matchAll(/^ *- \*\*([^*]+)\*\*：([^\r\n]*)/gm)].map(m => [m[1], clean(m[2])]);
  const values = label => rows.filter(r => r[0] === label).map(r => r[1]);
  const original = rows.filter(r => Object.values(speakers).includes(r[0]));
  assert.equal(original.length, 428);
  original[original.length - 1][1] = original.at(-1)[1].replace('静电纪元', 'SPICE');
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
  assert.equal(new Set(tasks.map(l => l.fact)).size, 36);
  for (const [id, level] of Object.entries(full.levels)) {
    if (!TP.isSideId(id)) assert.ok(level.fact.trim(), id + ' needs a history note');
  }
  for (const [field, label] of [['era', '时代'], ['_time', '游戏内时间'], ['blurb', '简介']]) {
    assert.deepEqual(Object.values(whole.tiers).map(t => t[field]), values(label));
  }
  const titles = [...raw.matchAll(/^### `([a-z]+-\d+)` · (.+)$/gm)].map(m => [m[1], clean(m[2])]);
  assert.deepEqual(Object.entries(whole.levels).map(([id, l]) => [id, l._title]), titles);
});

test('the game itself holds no tier to come, and its one closing line gives way to the finale', () => {
  const g = assemble();
  assert.equal(g.TIERS.length, 6);
  assert.equal(g.MAIN_LEVELS.length, 36);
  assert.equal(g.LEVELS.length, 78);
  assert.equal(g.LEVEL_STORY['spi-1'], undefined);
  assert.equal(g.STORY.epilogue.at(-1).text, TP.LAST_EPILOGUE_LINE);
  assert.deepEqual(base, TP.loadBuiltin());
  assert.deepEqual(full.characters, base.characters);
  assert.deepEqual(full.prologue, base.prologue);
  for (const [id, l] of Object.entries(base.levels)) assert.deepEqual(full.levels[id], l);
  for (const id of TP.TIER_KEYS) assert.deepEqual(full.tiers[id], base.tiers[id]);
  assert.deepEqual([base.epilogue.length, full.epilogue], [1, whole.epilogue]);
  assert.ok(TP.validate(full, null, { levelIds: TP.levelFileIds() }).errors.some(e => e.path === 'tiers.spi'));
  // the five radio lines of the v1.4 ending close tier 4: they are there once
  assert.equal(full.tiers.alu.outro.filter(l => l.text.startsWith('（广播）各位听见了吗')).length, 1);
});

test('real level assembly can bind all 27 IDs to come without shipping any placeholder puzzles', t => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-story-'));
  t.after(() => {
    fs.rmSync(path.join(dir, 'ids.js'), { force: true });
    fs.rmSync(path.join(dir, 'full.json'), { force: true });
    fs.rmdirSync(dir);
  });
  // Metadata stubs exercise only the level assembler, never the simulator or the distribution.
  const refs = Object.keys(part.levels).map(id => {
    const [tier, n] = id.split('-');
    return { id, tier, num: Number(n), mode: 'gate', title: part.levels[id]._title };
  });
  fs.writeFileSync(path.join(dir, 'ids.js'), 'SPICE._levelDefs.push(...' + JSON.stringify(refs.reverse()) + ');');
  const game = assemble({ text: full, extraLevelDirs: [dir] });
  assert.deepEqual(Array.from(game.MAIN_LEVELS.slice(36), l => l.id), NEXT_LEVELS);
  for (const level of game.MAIN_LEVELS.slice(36)) {
    const l = part.levels[level.id];
    assert.deepEqual(copy(level.dialogueBefore), l.before);
    assert.deepEqual(copy(level.dialogueAfter), l.after);
    assert.equal(level.client, l.client);
    assert.equal(level.brief, l.brief);
    assert.equal(level.fact, l.fact);
  }
  const file = path.join(dir, 'full.json');
  const args = [path.join(__dirname, '..', 'tools', 'check-text.js'), '--merge', path.join(text, OUTPUT), '--out', file];
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(fs.readFileSync(file, 'utf8'), read(FULL));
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
  partial.levels['spi-5'].after = [];
  partial.epilogue[4].who = 'unknown';
  partial.levels['mod-5'].fact = '  ';
  assert.deepEqual(new Set(check(partial).errors.map(e => e.path)),
    new Set(['levels.cpu-3', 'levels.spi-5.after', 'levels.mod-5.fact', 'epilogue[4]', 'levels']));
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
  for (const id of ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5']) {
    const a = now.levels[id], b = whole.levels[id];
    assert.deepEqual([a.client, a.before, a.after], [b.client, b.before, b.after], id);
    assert.equal(a.brief, id === 'seq-5' ? '照电路写好的题面。' : b.brief, id + ': an empty 题面 gets the summary, a written one stays');
    assert.equal(a.fact, b.fact || game.levels[id].fact, id + ': the script\'s 历史档案, or the one the game has');
    assert.equal(a._title, undefined, 'the script\'s titles stay in the pack');
  }
  for (const id of ['seq-6', 'seq-7']) assert.deepEqual(now.levels[id], game.levels[id], id + ' is not in the script');
  assert.deepEqual([now.prologue, now.epilogue, now.tiers.alu, now.levels['alu-7']], [game.prologue, game.epilogue, game.tiers.alu, game.levels['alu-7']]);
  assert.deepEqual(TP.validate(now, null, { levelIds: Object.keys(now.levels) }).errors, []);
  assert.throws(() => hook('spi', whole, game), /「spi」还没有关卡/);
});

// Tier 6 has six levels and four scenes: PLACE says at which level a scene stands (the script's own number stays in the pack).
test('--hook puts the four scenes of tier 6 at the levels that do what they talk about; the two between keep empty slots', () => {
  const game = JSON.parse(read(TP.FILE_NAME));
  assert.deepEqual(PLACE, { can: { 'can-2': 'can-3', 'can-3': 'can-5', 'can-4': 'can-6' } });
  const at = { 'can-1': 'can-1', 'can-3': 'can-2', 'can-5': 'can-3', 'can-6': 'can-4' };   // the level → the scene
  const empty = copy(game), ids = Object.keys(game.levels).filter(id => id.startsWith('can-'));
  assert.equal(ids.length, 6);
  Object.assign(empty.tiers.can, { intro: [], outro: [] });
  for (const id of ids) Object.assign(empty.levels[id], { client: '', brief: '', before: [], after: [] });
  const now = hook('can', whole, empty);
  assert.deepEqual(hook('can', whole, now), now, 'nothing changes the second time');
  assert.deepEqual([now.tiers.can.intro, now.tiers.can.outro], [whole.tiers.can.intro, whole.tiers.can.outro]);
  for (const id of ids) {
    const a = now.levels[id], b = whole.levels[at[id]];
    if (!b) { assert.deepEqual([a, game.levels[id]], [empty.levels[id], empty.levels[id]], id + ' has no scene: its slots stay empty'); continue; }
    assert.deepEqual([a.client, a.brief, a.before, a.after], [b.client, b.brief, b.before, b.after], id);
    assert.equal(a.fact, b.fact || game.levels[id].fact, id + ': the script\'s 历史档案, or the one the game has');
  }
  // a place that is no level of the game stops the tool
  const without = copy(game); delete without.levels['can-5'];
  assert.throws(() => hook('can', whole, without), /没有 levels\.can-5/);
});

test('drift: the game\'s text of a tier it has is the script\'s, word for word; a changed line is named', () => {
  const game = JSON.parse(read(TP.FILE_NAME));
  assert.deepEqual(drift(whole, game), [], 'when the owner rewrites tier 5 in the game\'s text, list the places here');
  const other = copy(game);
  other.levels['seq-2'].before[0].text = '换了一句。';
  other.tiers.seq.blurb = '换了。';
  other.levels['seq-2'].brief = '题面不算。';
  assert.deepEqual(drift(whole, other), ['tiers.seq.blurb', 'levels.seq-2.before']);
  // the name of the place is the game's, not the script's
  const six = copy(game); six.levels['can-5'].client = '某人';
  assert.deepEqual(drift(whole, six), ['levels.can-5.client']);
});
