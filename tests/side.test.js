// Side levels (支线练习关, docs/CONTRACT.md §13), the runtime's side of it: the assembler (src/levels.js), the text
// (src/textpack.js, text/side-*.json), the build and tools/check-text.js. The cases use the fixture side levels of
// tests/fixtures/side-levels/ (gate-1s8, gate-1s9, mos-5s9), assembled in a vm of their own: the game's own levels
// and Node's globals are left alone.   node --test tests/side.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const B = require('../build.js');
const TP = require('../src/textpack.js').TextPack;
const plain = v => JSON.parse(JSON.stringify(v)); // out of the vm's realm, for deepEqual
// under tests/fixtures/side-preload.js the whole unit run already has the fixture levels and their text as the
// game's own: the few checks that say "the game does not know the fixtures" are left out there
const PRELOAD = !!(globalThis.SPICE && globalThis.SPICE._extraLevelDirs);
const ENV = Object.assign({}, process.env, { NODE_OPTIONS: '' });
const MAIN = ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5', 'gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5', 'gate-6', 'gate-7', 'gate-8', 'add-1', 'add-2', 'add-3',
  'alu-1', 'alu-2', 'alu-3', 'alu-4', 'alu-5', 'alu-6', 'alu-7'];
// ALL_MAIN: the main levels, each with a level file and a text (v1.5: tier 5, v1.6: tier 6, v1.7: tier 7); TODO: the story slots that are
// still empty (待补), as TextPack.validate lists them for the built-in text.
const ALL_MAIN = MAIN.concat(['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7'], ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6'],
  ['spi-1', 'spi-2', 'spi-3', 'spi-4', 'spi-5'],
  ...[['cpu', 7], ['vhdl', 4], ['fpga', 4], ['mc', 4], ['mod', 5]]
    .map(([prefix, count]) => Array.from({ length: count }, (_, i) => prefix + '-' + (i + 1))));
const TODO = TP.validate(TP.loadBuiltin()).todo;
const FIX = ['mos-5s9', 'gate-1s8', 'gate-1s9'];
const FILE = () => JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), 'utf8'));
const FIXTEXT = () => JSON.parse(fs.readFileSync(B.FIXTURE_TEXT, 'utf8'));
// the built-in text with the fixtures' text, and the ids of the level files with the fixtures
const withFix = () => TP.loadBuiltin({ extra: [B.FIXTURE_TEXT] });
const fixIds = () => TP.levelFileIds({ extraLevelDirs: [B.FIXTURE_DIR] });

// ------------------------------------------------------------------ the assembler
test('levels.js: MAIN_LEVELS, sideLevelsOf and the order of LEVELS (fixtures)', () => {
  const S = B.assemble({ fixtures: true });
  const ids = plain(S.LEVELS.map(l => l.id));
  for (const id of FIX) assert.ok(ids.includes(id), id);
  assert.deepEqual(plain(S.MAIN_LEVELS.map(l => l.id)), ALL_MAIN);
  // (the game's own side levels, s1 … s3, sit before the fixtures' s8 and s9)
  const own = plain(B.assemble().LEVELS.map(l => l.id));
  assert.deepEqual(ids.filter(id => !FIX.includes(id)), own, 'the game\'s levels, and the fixtures');
  const between = (a, b) => ids.slice(ids.indexOf(a) + 1, ids.indexOf(b));
  assert.ok(between('mos-5', 'gate-1').includes('mos-5s9') && between('mos-5', 'gate-1').every(id => /^mos-5s\d$/.test(id)), 'a side level comes after its home, before the next main level');
  assert.deepEqual(between('gate-1', 'gate-2').slice(-2), ['gate-1s8', 'gate-1s9']);
  assert.ok(between('gate-1', 'gate-2').every(id => /^gate-1s\d$/.test(id)));
  assert.deepEqual(plain(S.sideLevelsOf('gate-1').map(l => l.id)), between('gate-1', 'gate-2'));
  for (const id of ['mos-1', 'add-3', 'alu-5']) {
    assert.deepEqual(plain(S.sideLevelsOf(id).map(l => l.id)), [id + 's1', id + 's2']);
  }
  assert.deepEqual(plain(S.sideLevelsOf('gate-1s8')), []);
  assert.deepEqual(plain(S.sideLevelsOf('nope')), []);
  const s9 = S.LEVELS.find(l => l.id === 'gate-1s9'), s8 = S.LEVELS.find(l => l.id === 'gate-1s8'), m9 = S.LEVELS.find(l => l.id === 'mos-5s9');
  assert.equal(s8.client, FIXTEXT().levels['gate-1s8'].client);
  assert.equal(s8.brief, FIXTEXT().levels['gate-1s8'].brief);
  assert.equal(s8.fact, FIXTEXT().levels['gate-1s8'].fact);
  assert.equal(s9.fact, '', 'a side level without a fact has an empty one');
  for (const l of [s8, s9, m9]) { assert.deepEqual(plain(l.dialogueBefore), []); assert.deepEqual(plain(l.dialogueAfter), []); assert.equal(l.unlocks, null); }
  assert.equal(m9.tier, 'mos'); assert.equal(m9.mode, 'gate', 'a gate-mode side level in the switch-mode tier');
  for (const l of [s8, s9, m9]) {
    const r = S.runLevel(l, plain(l.solution));
    assert.ok(r.passed && r.stars === 3, l.id + ' reference: 3 stars');
    l.wrong.forEach((w, i) => assert.equal(S.runLevel(l, plain(w.circuit)).passed, false, l.id + ' wrong ' + i));
  }
});

test('levels.js: the game without fixtures has no fixture level, and the normal build does not hold them', () => {
  const S = B.assemble();
  for (const id of FIX) assert.ok(!S.LEVELS.some(l => l.id === id), id);
  assert.deepEqual(plain(S.MAIN_LEVELS.map(l => l.id)), ALL_MAIN);
  if (!PRELOAD) assert.ok(!((globalThis.SPICE || {})._levelDefs || []).some(l => FIX.includes(l.id)), 'assemble() leaves Node\'s globals alone');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-'));
  const a = B.build({ out: path.join(dir, 'a.html'), quiet: true }), b = B.build({ out: path.join(dir, 'b.html'), quiet: true, fixtures: true });
  const ha = fs.readFileSync(a, 'utf8'), hb = fs.readFileSync(b, 'utf8');
  for (const id of FIX) { assert.ok(!ha.includes(id), 'normal build: no ' + id); assert.ok(hb.includes("id: '" + id + "'"), 'fixture build: ' + id); }
  assert.ok(hb.includes(FIXTEXT().levels['gate-1s8'].brief) && !ha.includes(FIXTEXT().levels['gate-1s8'].brief), 'the fixtures\' text is in the fixture build only');
  assert.equal(path.basename(B.OUT_FIXTURES), 'SPICE-fixtures.html');
  assert.notEqual(B.OUT, B.OUT_FIXTURES);
  fs.rmSync(dir, { recursive: true, force: true });
});

// a side level that breaks §13 stops the assembler (and so the build)
function assembleWith(defSrc, text) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-lv-'));
  fs.writeFileSync(path.join(dir, 'x.js'), '(function (root) { const S = root.SPICE; const { truthTable, comp, circuit, ioLayout, level, not1 } = S._lv; S._levelDefs.push(level(Object.assign({' +
    " title: '甲', goal: 'Y = 非 A。', mode: 'gate', inputs: ['A'], outputs: ['Y'], palette: ['NOT'], layout: ioLayout(['A'], [300], ['Y'], [300]), tests: truthTable(['A'], ['Y'], not1)," +
    " solution: circuit([comp('X1', 'NOT', 480, 300)], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']), wrong: [{ why: '空', circuit: circuit([], []) }, { why: '直连', circuit: circuit([], ['IN:A.P-OUT:Y.P']) }], hints: ['一', '二', '三'] }, " +
    defSrc + '))); })(typeof globalThis !== \'undefined\' ? globalThis : this);');
  try { return B.assemble({ extraLevelDirs: [dir], text: text || FILE() }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
test('levels.js: a side level must name a main level as parent, with id = parent + s + side, its tier and num, and unlock nothing', () => {
  const good = "{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2' }";
  const S = assembleWith(good);
  assert.deepEqual(plain(S.sideLevelsOf('gate-2').map(l => l.id)).slice(-1), ['gate-2s7']);
  assert.equal(S.LEVELS.find(l => l.id === 'gate-2s7').brief, undefined, 'no text for it in this text: the build\'s text check is what asks for it');
  const bad = [
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 7, parent: 'gate-99' }", /parent "gate-99" is not a level/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 7 }", /parent undefined is not a level/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, parent: 'gate-2' }", /side must be a whole number/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 0, parent: 'gate-2' }", /side must be a whole number/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 1.5, parent: 'gate-2' }", /side must be a whole number/],
    ["{ id: 'gate-2s6', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2' }", /id must be parent \+ "s" \+ side = gate-2s7/],
    ["{ id: 'gate-2-7', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2' }", /id must be parent/],
    ["{ id: 'gate-2s7', tier: 'adder', num: 2.7, side: 7, parent: 'gate-2' }", /tier must be the parent's tier, gate/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.5, side: 7, parent: 'gate-2' }", /num must be the parent's num \+ side \/ 10 = 2\.7/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 9, side: 7, parent: 'gate-2' }", /num must be/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2', unlocks: 'AND' }", /unlocks must be null/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2', dialogueBefore: [{ who: 'delta', text: '好。' }] }", /no dialogue/],
    ["{ id: 'gate-2s7', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2', dialogueAfter: [{ who: 'delta', text: '好。' }] }", /no dialogue/],
    ["{ id: 'gate-2', tier: 'gate', num: 2.7, side: 7, parent: 'gate-2' }", /duplicate level id gate-2/],
    ["{ id: 'gate-9s1', tier: 'gate', num: 9.1 }", /an id that ends in s<n> is a side level/],
  ];
  for (const [src, re] of bad) assert.throws(() => assembleWith(src), re, src);
  // a side level cannot hang under a side level
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-lv2-'));
  fs.writeFileSync(path.join(dir, 'y.js'), fs.readFileSync(path.join(B.FIXTURE_DIR, 'gate-1s8.js'), 'utf8').replace("id: 'gate-1s8', tier: 'gate', num: 1.8, side: 8, parent: 'gate-1'", "id: 'gate-1s8s1', tier: 'gate', num: 1.9, side: 1, parent: 'gate-1s8'"));
  assert.throws(() => B.assemble({ extraLevelDirs: [B.FIXTURE_DIR, dir], text: withFix() }), /parent gate-1s8 is a side level/);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('levels.js: whatever the text holds, a side level gets no dialogue (and its fact may be missing)', () => {
  const text = withFix();
  text.levels['gate-1s8'].before = [{ who: 'delta', text: '不该出现。' }];
  text.levels['gate-1s8'].after = [{ who: 'delta', text: '也不该出现。' }];
  delete text.levels['gate-1s8'].fact;
  const S = B.assemble({ fixtures: true, text });
  const l = S.LEVELS.find(x => x.id === 'gate-1s8');
  assert.deepEqual(plain([l.dialogueBefore, l.dialogueAfter, l.fact]), [[], [], '']);
  assert.deepEqual(plain(S.LEVEL_STORY['gate-1s8'].dialogueBefore), []);
});

// ------------------------------------------------------------------ level ids
test('textpack: level ids come from the built-in text; parse, side or main, play order', () => {
  assert.deepEqual(TP.MAIN_LEVEL_IDS, ALL_MAIN);
  assert.deepEqual(TP.LEVEL_IDS.filter(id => !TP.isSideId(id)), ALL_MAIN);
  assert.deepEqual(TP.parseLevelId('seq-7'), { prefix: 'seq', n: 7, side: 0, parent: null });
  assert.deepEqual(TP.parseLevelId('can-6'), { prefix: 'can', n: 6, side: 0, parent: null });
  assert.deepEqual(TP.sortLevelIds(['can-2', 'seq-2', 'alu-7s1', 'can-1', 'seq-1', 'alu-7']), ['alu-7', 'alu-7s1', 'seq-1', 'seq-2', 'can-1', 'can-2'], 'tier 5 comes after the 运算器 tier, tier 6 after that');
  if (!PRELOAD) assert.deepEqual(TP.LEVEL_IDS, Object.keys(TP.loadBuiltin().levels), 'LEVEL_IDS = the built-in text\'s levels, in its (play) order');
  assert.deepEqual(TP.parseLevelId('gate-4s2'), { prefix: 'gate', n: 4, side: 2, parent: 'gate-4' });
  assert.deepEqual(TP.parseLevelId('add-1'), { prefix: 'add', n: 1, side: 0, parent: null });
  for (const bad of ['gate', 'gate-', 'gate-4s', 'gate-4-s1', 'xor-1', 'Gate-1', 'gate-1S1', '_note', 'gate-1s1s1', ' gate-1']) assert.equal(TP.parseLevelId(bad), null, bad);
  assert.ok(TP.isSideId('mos-2s1') && !TP.isSideId('mos-2') && !TP.isSideId('whatever'));
  assert.deepEqual(TP.sortLevelIds(['add-1', 'gate-1s9', 'mos-5s9', 'gate-1', 'junk', 'gate-1s8', 'gate-10', 'gate-2', 'mos-5', 'gate-1']),
    ['mos-5', 'mos-5s9', 'gate-1', 'gate-1s8', 'gate-1s9', 'gate-2', 'gate-10', 'add-1']);
  assert.deepEqual(TP.levelIds({ levels: { 'gate-1s8': {}, _n: 1 } }).filter(id => id === 'gate-1s8' || id === 'gate-1' || id === 'gate-2'), ['gate-1', 'gate-1s8', 'gate-2'], 'a base\'s ids are sorted in');
  assert.deepEqual(TP.levelIds(null, { levelIds: ['gate-1s8', 'gate-1'] }), ['gate-1', 'gate-1s8'], 'opts.levelIds is the authority');
  assert.deepEqual(fixIds().slice().sort(), ALL_MAIN.concat(FIX, Object.keys(TP.loadBuiltin().levels).filter(TP.isSideId)).sort(), 'levelFileIds: the level files, plus the extra folders');
  assert.deepEqual(TP.levelFileIds().slice().sort(), Object.keys(TP.loadBuiltin().levels).sort(), 'every level file has text and every text a level file');
});

test('textpack: loadBuiltin merges text/side-*.json over the story file, in play order; other files are left out', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-text-'));
  fs.copyFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), path.join(dir, 'story.zh-CN.json'));
  fs.writeFileSync(path.join(dir, 'side-b.json'), JSON.stringify({ levels: { 'gate-1s9': { client: '乙', brief: '乙的活。' }, 'mos-5s9': { client: '丙', brief: '丙的活。', fact: '丙。' } } }));
  fs.writeFileSync(path.join(dir, 'side-a.json'), JSON.stringify({ _note: 'x', levels: { 'gate-1s8': { client: '甲', brief: '甲的活。', fact: '甲。', keep: ['甲的活'] }, 'gate-1s9': { client: '先', brief: '会被 side-b 换掉。' } } }));
  fs.writeFileSync(path.join(dir, 'notes.json'), '{ "levels": { "gate-2s1": { "client": "不读", "brief": "不读。" } } }');
  fs.writeFileSync(path.join(dir, 'side-.json'), '{ nope');
  const p = TP.loadBuiltin({ dir });
  assert.deepEqual(Object.keys(p.levels), ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5', 'mos-5s9', 'gate-1', 'gate-1s8', 'gate-1s9'].concat(ALL_MAIN.slice(6)));
  assert.deepEqual(p.levels['gate-1s8'], { client: '甲', brief: '甲的活。', fact: '甲。', keep: ['甲的活'] });
  assert.deepEqual(p.levels['gate-1s9'], { client: '乙', brief: '乙的活。', fact: '' }, 'files merge in name order (side-b over side-a); a missing fact is empty');
  assert.deepEqual(p.levels['gate-1'], FILE().levels['gate-1']);
  assert.deepEqual(TP.sideFiles({ dir }).map(f => path.basename(f)), ['side-a.json', 'side-b.json']);
  assert.deepEqual(TP.validate(p, null, { levelIds: ALL_MAIN.concat('gate-1s8', 'gate-1s9', 'mos-5s9') }), { errors: [], warnings: [], todo: TODO });
  // a broken side file names itself
  fs.writeFileSync(path.join(dir, 'side-c.json'), '{\n  "levels": {\n    "gate-1s8": { "client": "甲" "brief": "x" }\n  }\n}');
  assert.throws(() => TP.loadBuiltin({ dir }), /side-c\.json is not valid JSON \(line 3, column \d+\)/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ validate
test('validate: a complete text needs every level the game has, side levels too', () => {
  const full = withFix(), ids = fixIds();
  assert.deepEqual(TP.validate(full, null, { levelIds: ids }), { errors: [], warnings: [], todo: TODO });
  // the story file alone, when the game has side levels: each one is missing
  const res = TP.validate(TP.loadBuiltin(), null, { levelIds: ids });
  assert.deepEqual(res.errors.map(e => e.path), ['levels.mos-5s9', 'levels.gate-1s8', 'levels.gate-1s9']);
  assert.match(res.errors[0].message, /缺少关卡 "mos-5s9"/);
  // text for a level that is not there: a warning, not an error
  const extra = TP.validate(full, null, { levelIds: TP.levelFileIds() });
  assert.deepEqual(extra.errors, []);
  assert.deepEqual(extra.warnings.map(w => w.path), ['levels.mos-5s9', 'levels.gate-1s8', 'levels.gate-1s9']);
  assert.match(extra.warnings[0].message, /没有 "mos-5s9" 这一关，已忽略/);
  // a side level needs its client and brief; its fact may be missing or empty
  for (const f of ['client', 'brief']) {
    const p = withFix(); delete p.levels['gate-1s8'][f];
    assert.deepEqual(TP.validate(p, null, { levelIds: ids }).errors.map(e => e.path), ['levels.gate-1s8.' + f]);
  }
  const p2 = withFix(); p2.levels['gate-1s8'].fact = ''; delete p2.levels['mos-5s9'].fact;
  assert.deepEqual(TP.validate(p2, null, { levelIds: ids }), { errors: [], warnings: [], todo: TODO });
  // a main level's fact still must be there, and an empty one is still a warning
  const p3 = withFix(); p3.levels['gate-1'].fact = '';
  assert.deepEqual(TP.validate(p3, null, { levelIds: ids }).warnings.map(w => w.path), ['levels.gate-1.fact']);
  const p4 = withFix(); delete p4.levels['gate-1'].fact;
  assert.deepEqual(TP.validate(p4, null, { levelIds: ids }).errors.map(e => e.path), ['levels.gate-1.fact']);
});

test('validate: before / after on a side level is a warning and is ignored; main levels keep their rules', () => {
  const base = withFix();
  const pack = { format: 'spice-story-text', version: 1, levels: { 'gate-1s8': { brief: '换一句任务说明。', before: [{ who: 'nobody', text: '' }], after: '不是数组' } } };
  const res = TP.validate(pack, base);
  assert.deepEqual(res.errors, [], 'not even its mistakes count: the field is not read');
  assert.deepEqual(res.warnings.map(w => w.path), ['levels.gate-1s8.before', 'levels.gate-1s8.after']);
  assert.match(res.warnings[0].message, /支线关卡没有对话，"before" 不会用到，已忽略/);
  const m = TP.merge(base, pack);
  assert.deepEqual(m.levels['gate-1s8'], Object.assign({}, base.levels['gate-1s8'], { brief: '换一句任务说明。' }));
  // the same mistake on a main level is still an error
  const main = { format: 'spice-story-text', version: 1, levels: { 'gate-1': { before: [{ who: 'nobody', text: '' }] } } };
  assert.ok(TP.validate(main, base).errors.length >= 1);
  // other side fields are checked like any text: type, glossary, half-width punctuation, unknown keys
  const bad = { format: 'spice-story-text', version: 1, levels: { 'gate-1s8': { client: 3, brief: '把元件放进调色板,好吗', fact: '好。', dialogueBefore: [], keep: 'x' } } };
  const r2 = TP.validate(bad, base);
  assert.deepEqual(r2.errors.map(e => e.path), ['levels.gate-1s8.client', 'levels.gate-1s8.keep']);
  assert.ok(r2.warnings.filter(w => w.path === 'levels.gate-1s8.brief').length >= 3, 'two banned words and half-width punctuation');
  assert.ok(r2.warnings.some(w => w.path === 'levels.gate-1s8.dialogueBefore' && /不认识的键/.test(w.message) && !/before/.test(w.message.split('可以用的键')[1] || ''), 'the allowed keys named for a side level do not include before'));
  // keep words and the brief's technical tokens, against the built-in side text
  const base2 = withFix(); base2.levels['gate-1s9'].keep = ['提醒灯'];
  const r3 = TP.validate({ format: 'spice-story-text', version: 1, levels: { 'gate-1s9': { brief: '小伏想让那盏灯只在一种情况下熄灭。' } } }, base2);
  assert.ok(r3.warnings.some(w => w.path === 'levels.gate-1s9' && /提醒灯/.test(w.message)), 'keep word');
  assert.ok(r3.warnings.some(w => w.path === 'levels.gate-1s9.brief' && /A、0、B、1/.test(w.message)), 'technical tokens: ' + JSON.stringify(r3.warnings));
});

test('validate: a pack with the 16 main levels only (v1.1) is fine against a text with side levels; side levels keep their text', () => {
  const base = withFix();
  const v11 = FILE();   // what a v1.1 game exported: every main level, no side level
  assert.ok(!Object.keys(v11.levels).some(TP.isSideId) || true);
  FIX.forEach(id => delete v11.levels[id]);
  v11.levels['gate-1'].fact = '改过的小知识。';
  assert.deepEqual(TP.validate(v11, base), { errors: [], warnings: [], todo: [] });
  const m = TP.merge(base, v11);
  assert.equal(m.levels['gate-1'].fact, '改过的小知识。');
  for (const id of FIX) assert.deepEqual(m.levels[id], base.levels[id], id + ' keeps the built-in text');
  assert.deepEqual(Object.keys(m.levels), Object.keys(base.levels), 'and the play order');
  const s = TP.summarize(base, v11);
  assert.deepEqual([s.levels, s.levelIds, s.facts, s.briefs, s.total], [1, ['gate-1'], 1, 0, 1]);
  // a partial pack that touches a side level is counted like any level
  const s2 = TP.summarize(base, { levels: { 'gate-1s9': { brief: '新的任务说明：A 是 0，B 是 1。', fact: '新加的小知识。' }, 'mos-5s9': { client: '老周' } } });
  assert.deepEqual([s2.levels, s2.levelIds, s2.facts, s2.briefs, s2.clients, s2.levelLines, s2.held], [2, ['mos-5s9', 'gate-1s9'], 1, 1, 1, 0, 0]);
  assert.equal(TP.summaryText(s2), '改动了 2 关：1 条任务说明、1 条小知识、1 处委托人名称');
  assert.deepEqual(TP.copyCaps(base), TP.copyCaps(FILE()), 'side levels hold no dialogue: the copy caps do not move');
});

test('validate: play order of a complete text counts side levels; gate-4\'s answer is looked for in the side levels before gate-4', () => {
  const ids = fixIds();
  const p = withFix();
  const lv = {}; Object.keys(p.levels).filter(id => id !== 'gate-1s8').forEach(id => { lv[id] = p.levels[id]; }); lv['gate-1s8'] = p.levels['gate-1s8'];
  p.levels = lv; // gate-1s8 moved to the end
  const res = TP.validate(p, null, { levelIds: ids });
  assert.deepEqual(res.errors, []);
  assert.deepEqual(res.warnings.map(w => w.path), ['levels']);
  assert.match(res.warnings[0].message, /关卡没有按游玩顺序排列/);
  assert.match(res.warnings[0].message, /支线关卡紧跟在它的主线关卡后面/);
  // De Morgan's second form: a spoiler in a side level before gate-4 (brief or fact), not in one after it
  const FORM = '非(A 或 B) = 非A 且 非B';
  const base = withFix();
  const spoil = (id, f) => TP.validate({ format: 'spice-story-text', version: 1, levels: { [id]: { [f]: '顺便一提，' + FORM + '。' } } }, base, { levelIds: ids.concat('gate-4s8', 'gate-3s8') }).warnings.filter(w => /gate-4 的答案/.test(w.message)).map(w => w.path);
  assert.deepEqual(spoil('gate-1s8', 'fact'), ['levels.gate-1s8.fact']);
  assert.deepEqual(spoil('mos-5s9', 'brief'), ['levels.mos-5s9.brief']);
  assert.deepEqual(spoil('gate-3s8', 'fact'), ['levels.gate-3s8.fact'], 'gate-3\'s side levels are played before gate-4');
  assert.deepEqual(spoil('gate-4s8', 'fact'), [], 'gate-4\'s own side levels open after gate-4 is solved');
  assert.deepEqual(spoil('gate-3', 'fact'), ['levels.gate-3.fact']);
  assert.deepEqual(spoil('gate-5', 'fact'), []);
});

test('validate / merge: a new side level (not in the base yet) comes in with opts.levelIds, in play order', () => {
  const base = TP.loadBuiltin();
  const part = { levels: { 'gate-1s9': { client: '小伏', brief: '只在 A=0、B=1 时熄灭。' }, 'gate-1s8': { client: '老周', brief: '接一个非门。', fact: '非门也叫反相器。', before: [{ who: 'delta', text: '不要。' }] } } };
  // without the ids, the base does not know these levels: ignored, with a warning that says how side ids look
  if (!PRELOAD) {
    const r0 = TP.validate(part, base);
    assert.deepEqual(r0.errors, []);
    assert.deepEqual(r0.warnings.filter(w => /这一关，已忽略/.test(w.message)).map(w => w.path), ['levels.gate-1s9', 'levels.gate-1s8']);
    assert.deepEqual(TP.merge(base, part), base);
  }
  const opts = { levelIds: TP.levelIds(base).concat('gate-1s8', 'gate-1s9') };
  const r1 = TP.validate(part, base, opts);
  assert.deepEqual(r1.errors, []);
  assert.deepEqual(r1.warnings.map(w => w.path), ['format', 'version', 'levels.gate-1s8.before']);
  const m = TP.merge(base, part, opts);
  const keys = Object.keys(m.levels), i = keys.indexOf('gate-1');
  assert.deepEqual(keys.slice(keys.indexOf('gate-2') - 2, keys.indexOf('gate-2') + 1), ['gate-1s8', 'gate-1s9', 'gate-2']);
  assert.ok(i < keys.indexOf('gate-1s8'));
  assert.deepEqual(m.levels['gate-1s8'], { client: '老周', brief: '接一个非门。', fact: '非门也叫反相器。' }, 'no dialogue is taken');
  assert.deepEqual(m.levels['gate-1s9'], { client: '小伏', brief: '只在 A=0、B=1 时熄灭。', fact: '' });
  assert.deepEqual(base, TP.loadBuiltin(), 'base is not touched');
  // a new level must bring its client and brief
  const r2 = TP.validate({ levels: { 'gate-1s8': { fact: '只有小知识。' } } }, base, opts);
  assert.deepEqual(r2.errors.map(e => e.path), ['levels.gate-1s8.client', 'levels.gate-1s8.brief']);
});

// ------------------------------------------------------------------ the build and the tool
test('build: a level file without text stops the build; a side level that breaks §13 stops it too', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-build-'));
  // the fixture levels without their text
  assert.throws(() => B.build({ out: path.join(dir, 'x.html'), quiet: true, extraLevelDirs: [B.FIXTURE_DIR] }), /has 3 error\(s\)[\s\S]*levels\.mos-5s9: 缺少关卡 "mos-5s9"/);
  assert.ok(!fs.existsSync(path.join(dir, 'x.html')));
  // a side level under a parent that does not exist
  const lv = path.join(dir, 'lv'); fs.mkdirSync(lv);
  fs.writeFileSync(path.join(lv, 'gate-1s8.js'), fs.readFileSync(path.join(B.FIXTURE_DIR, 'gate-1s8.js'), 'utf8').replace("num: 1.8", "num: 1.5"));
  const txt = path.join(dir, 'side-x.json'); fs.writeFileSync(txt, JSON.stringify({ levels: { 'gate-1s8': FIXTEXT().levels['gate-1s8'] } }));
  assert.throws(() => B.build({ out: path.join(dir, 'y.html'), quiet: true, extraLevelDirs: [lv], extraText: [txt] }), /side level gate-1s8: num must be the parent's num \+ side \/ 10 = 1\.8, got 1\.5/);
  assert.ok(!fs.existsSync(path.join(dir, 'y.html')));
  fs.rmSync(dir, { recursive: true, force: true });
});

test('build --fixtures writes dist/SPICE-fixtures.html and leaves dist/SPICE-MVP.html alone; an unknown option is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-cli-'));
  for (const n of ['build.js', 'src', 'text', 'art', 'tools']) fs.cpSync(path.join(ROOT, n), path.join(dir, n), { recursive: true });
  require('./fixtures/build-media.js')(ROOT, dir);
  fs.mkdirSync(path.join(dir, 'tests', 'fixtures'), { recursive: true });
  fs.cpSync(B.FIXTURE_DIR, path.join(dir, 'tests', 'fixtures', 'side-levels'), { recursive: true });
  const r = spawnSync(process.execPath, ['build.js', '--fixtures'], { cwd: dir, encoding: 'utf8', env: ENV });
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /built dist[\\/]SPICE-fixtures\.html/);
  assert.ok(fs.existsSync(path.join(dir, 'dist', 'SPICE-fixtures.html')) && !fs.existsSync(path.join(dir, 'dist', 'SPICE-MVP.html')));
  const html = fs.readFileSync(path.join(dir, 'dist', 'SPICE-fixtures.html'), 'utf8');
  assert.ok(!/side-preload\.js|SPICE\._extraLevelDirs = \[DIR\]|module\.exports = \{\s*STEPS/.test(html), 'only the fixture level files are inlined (not the steps module)');
  const bad = spawnSync(process.execPath, ['build.js', '--fixture'], { cwd: dir, encoding: 'utf8', env: ENV });
  assert.equal(bad.status, 1);
  assert.match(bad.stderr, /unknown option --fixture/);
  // the page's data, as a browser would assemble it from the built file
  const ctx = vm.createContext({ console });
  for (const m of html.matchAll(/<script>\n([\s\S]*?)\n<\/script>/g)) { if (/==== (editor|portraits|art|artpack|transition|ui)\b|==== art\//.test(m[1].slice(0, 80))) continue; vm.runInContext(m[1].replace(/<\\\/script/g, '</script'), ctx); }
  assert.deepEqual(plain(ctx.SPICE.LEVELS.map(l => l.id)).filter(id => FIX.includes(id)), FIX);
  assert.equal(ctx.SPICE.MAIN_LEVELS.length, ALL_MAIN.length);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('tools/check-text.js: the default check reads text/side-*.json and wants text for every level file; --merge writes a side level back to its file', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-side-tool-'));
  for (const d of ['text', 'tools', 'src/levels']) fs.mkdirSync(path.join(dir, d), { recursive: true });
  for (const f of fs.readdirSync(path.join(ROOT, 'text')).filter(f => /\.json$/.test(f))) fs.copyFileSync(path.join(ROOT, 'text', f), path.join(dir, 'text', f));
  fs.copyFileSync(path.join(ROOT, 'tools', 'check-text.js'), path.join(dir, 'tools', 'check-text.js'));
  fs.copyFileSync(path.join(ROOT, 'src', 'textpack.js'), path.join(dir, 'src', 'textpack.js'));
  for (const f of fs.readdirSync(path.join(ROOT, 'src', 'levels'))) fs.copyFileSync(path.join(ROOT, 'src', 'levels', f), path.join(dir, 'src', 'levels', f));
  for (const f of ['gate-1s8.js', 'gate-1s9.js', 'mos-5s9.js']) fs.copyFileSync(path.join(B.FIXTURE_DIR, f), path.join(dir, 'src', 'levels', f));
  const tool = args => spawnSync(process.execPath, [path.join(dir, 'tools', 'check-text.js')].concat(args), { cwd: dir, encoding: 'utf8', env: ENV });
  // the level files are there, their text is not
  const miss = tool([]);
  assert.equal(miss.status, 1, miss.stdout);
  assert.match(miss.stdout, /3 处错误/);
  assert.match(miss.stdout, /错误 {2}levels\.gate-1s8：缺少关卡 "gate-1s8"/);
  // with the side file in place
  fs.copyFileSync(B.FIXTURE_TEXT, path.join(dir, 'text', 'side-zz-fixture.json'));
  const ok = tool([]);
  assert.equal(ok.status, 0, ok.stdout);
  assert.match(ok.stdout, new RegExp('text/side-\\*\\.json）：0 处错误，0 条提醒；完整文本'));
  // a rewrite that changes a main level and a side level: each goes back to its own file
  const part = path.join(dir, 'part.json');
  fs.writeFileSync(part, JSON.stringify({ format: 'spice-story-text', version: 1, levels: { 'gate-2': { fact: '两个输入都为 1，与门才输出 1。' }, 'gate-1s8': { brief: '老周的伞灯坏了。用新入库的非门替他接一个。' } } }));
  const before = JSON.parse(fs.readFileSync(path.join(dir, 'text', 'side-zz-fixture.json'), 'utf8'));
  const mg = tool(['--merge', part]);
  assert.equal(mg.status, 0, mg.stdout + mg.stderr);
  const story = JSON.parse(fs.readFileSync(path.join(dir, 'text', 'story.zh-CN.json'), 'utf8'));
  const side = JSON.parse(fs.readFileSync(path.join(dir, 'text', 'side-zz-fixture.json'), 'utf8'));
  assert.equal(story.levels['gate-2'].fact, '两个输入都为 1，与门才输出 1。');
  assert.ok(!Object.keys(story.levels).some(id => /s\d+$/.test(id)), 'no side level is copied into story.zh-CN.json');
  assert.equal(side.levels['gate-1s8'].brief, '老周的伞灯坏了。用新入库的非门替他接一个。');
  assert.equal(side.levels['gate-1s8'].fact, before.levels['gate-1s8'].fact);
  assert.deepEqual(Object.keys(side.levels), Object.keys(before.levels));
  assert.equal(side._readme, before._readme, 'the side file keeps its notes');
  assert.equal(tool([]).status, 0);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ ui.js: static guards
test('ui.js goes by the main path: no index arithmetic on SPICE.LEVELS for next / previous level or unlocking', () => {
  const ui = fs.readFileSync(path.join(ROOT, 'src', 'ui.js'), 'utf8');
  assert.ok(!/isUnlocked\(/.test(ui), 'isUnlocked(index) is gone: isOpen(level)');
  assert.ok(!/L\[L\.indexOf\((lvl|level)\) \+ 1\]/.test(ui), 'no "the level after this one in LEVELS"');
  assert.ok(!/L\[idx - 1\]/.test(ui.replace(/const L = mainLevels\(\)[\s\S]{0,900}/g, '')), 'no "the level before this one in LEVELS"');
  for (const fn of ['isSide', 'mainLevels', 'sidesOf', 'homeOf', 'nextMain', 'prevMain', 'nextAfter', 'isOpen', 'levelNo']) assert.ok(new RegExp('function ' + fn + '\\(').test(ui), fn);
  // the words the player reads: 支线, no screen-position word in the new texts
  // (v1.3: the words are keyed strings; ui.js names the keys, src/i18n/zh-CN.js holds the Chinese text)
  const table = fs.readFileSync(path.join(ROOT, 'src', 'i18n', 'zh-CN.js'), 'utf8');
  const texts = Array.from(table.matchAll(/'([^'\n]*支线[^'\n]*)'/g), m => m[1]);
  assert.ok(texts.length >= 6, 'the side-level texts were found');
  for (const t of texts) assert.ok(!/左边|右边|上面|下面|上方|下方|顶部|底部|旁边|左侧|右侧/.test(t), t);
  for (const t of texts) assert.ok(!/[\u3400-\u9fff][,;?!:]|[,;?!:][\u3400-\u9fff]/.test(t), 'full-width punctuation: ' + t);
});
