'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { TextPack: TP } = require('../src/textpack.js');
const { assemble } = require('../build.js');
const { ACTS, convert, check, OUTPUT, FULL } = require('../tools/story-from-markdown.js');
const text = path.join(__dirname, '..', 'text');
const read = file => fs.readFileSync(path.join(text, file), 'utf8');
const base = TP.loadBuiltin();
const part = JSON.parse(read(OUTPUT));
const full = JSON.parse(read(FULL));
const raw = ACTS.map(([file]) => read(file)).join('\n');
const copy = x => JSON.parse(JSON.stringify(x)); // build.assemble returns objects from a VM
const clean = str => str.replace(/`|\*\*/g, '').trim();

test('both story packs are reproducible, validated and have the same playable text after a merge', () => {
  assert.equal(TP.stringify(convert()), read(OUTPUT));
  const built = check(part, base);
  assert.deepEqual(built.errors, []);
  assert.equal(TP.stringify(built.pack), read(FULL));
  assert.deepEqual(TP.validate(part, base).errors, []);
  assert.deepEqual(TP.validate(full).errors, []);
  assert.deepEqual(check(full, base).errors, []);
  assert.deepEqual(Object.keys(part.tiers), ['seq', 'can', 'spi', 'cpu', 'vhdl', 'fpga', 'mc', 'mod']);
  assert.equal(Object.keys(part.levels).length, 36);
  assert.equal(Object.keys(full.levels).filter(TP.isSideId).length, 42);
  assert.equal(Object.keys(full.levels).filter(k => !TP.isSideId(k)).length, 59);
  assert.equal(TP.summarize(base, part).levels, 36);
  assert.deepEqual(full.game, { title: 'SPICE' });
  assert.doesNotMatch(read(FULL), /静电纪元|未完待续|\*\*|`|\uFFFD/);
  const merged = TP.merge(base, part);
  assert.deepEqual(TP.merge(merged, part), merged, 'adding a second copy must not repeat the bridge');
  const fromPart = assemble({ text: merged }), fromFile = assemble({ text: full });
  for (const field of ['TIERS', 'CHARACTERS', 'LEVEL_STORY', 'STORY']) {
    assert.deepEqual(copy(fromPart[field]), copy(fromFile[field]));
  }
});

test('Node can preload the complete pack directly into the story adapter', () => {
  const result = spawnSync(process.execPath, ['-e', `
    global.SPICE = { STORY_TEXT: require('./text/story.full.zh-CN.json') };
    const g = require('./src/story.js');
    console.log(JSON.stringify([g.TIERS.map(t => t.id), g.STORY.tierIntro.seq, g.STORY.epilogue]));
  `], { cwd: path.join(__dirname, '..'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(JSON.parse(result.stdout), [Object.keys(full.tiers), part.tiers.seq.intro, part.epilogue]);
});

// Read the manuscript as a flat sequence of speaker/text pairs independently
// of the heading parser, then reconstruct the game's actual play order.
test('all manuscript beats, headings and task fields survive in order and without Markdown', () => {
  const speakers = { delta: 'Δ', xiaofu: '小伏', narrator: '旁白', rewop: 'Rewop', latot: 'Latot（磁带）' };
  const rows = [...raw.matchAll(/^ *- \*\*([^*]+)\*\*：([^\r\n]*)/gm)].map(m => [m[1], clean(m[2])]);
  const values = label => rows.filter(r => r[0] === label).map(r => r[1]);
  const original = rows.filter(r => Object.values(speakers).includes(r[0]));
  assert.equal(original.length, 428);
  original[original.length - 1][1] = original.at(-1)[1].replace('静电纪元', 'SPICE');
  const g = assemble({ text: full });
  const lines = [], tasks = [];
  for (const tier of g.TIERS.slice(4)) {
    lines.push(...g.STORY.tierIntro[tier.id]);
    for (const id of Object.keys(part.levels).filter(id => id.startsWith(tier.id + '-'))) {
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
    assert.deepEqual(Object.values(part.tiers).map(t => t[field]), values(label));
  }
  const titles = [...raw.matchAll(/^### `([a-z]+-\d+)` · (.+)$/gm)].map(m => [m[1], clean(m[2])]);
  assert.deepEqual(Object.entries(part.levels).map(([id, l]) => [id, l._title]), titles);
});

test('the demo is unchanged and its five closing beats lead into act II just once', () => {
  const g = assemble();
  assert.equal(g.TIERS.length, 4);
  assert.equal(g.MAIN_LEVELS.length, 23);
  assert.equal(g.LEVELS.length, 65);
  assert.equal(g.LEVEL_STORY['seq-1'], undefined);
  assert.equal(g.STORY.epilogue.at(-1).text, TP.LAST_EPILOGUE_LINE);
  assert.deepEqual(base, TP.loadBuiltin());
  assert.deepEqual(full.characters, base.characters);
  assert.deepEqual(full.prologue, base.prologue);
  for (const [id, l] of Object.entries(base.levels)) assert.deepEqual(full.levels[id], l);
  assert.deepEqual(full.tiers.alu.outro, base.tiers.alu.outro.concat(base.epilogue.slice(0, -1)));
  assert.ok(TP.validate(full, null, { levelIds: TP.levelFileIds() }).errors.some(e => e.path === 'tiers.seq'));
});

test('real level assembly can bind all 36 IDs without shipping any placeholder puzzles', t => {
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
  assert.deepEqual(Array.from(game.MAIN_LEVELS.slice(23), l => l.id), Object.keys(part.levels));
  for (const level of game.MAIN_LEVELS.slice(23)) {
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
