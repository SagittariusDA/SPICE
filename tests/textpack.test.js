// Story text packs (docs/CONTRACT.md §10): SPICE.TextPack (src/textpack.js) and tools/check-text.js.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const SRC = path.join(ROOT, 'src');
const TEXT_FILE = path.join(ROOT, 'text', 'story.zh-CN.json');
const TP = require('../src/textpack.js').TextPack;
const RAW = fs.readFileSync(TEXT_FILE, 'utf8');
// the built-in text: the file, with the side levels' text (text/side-*.json, v1.2) merged in as the build does
// (and the fixtures' text under tests/fixtures/side-preload.js)
const BASE = clone0((globalThis.SPICE && globalThis.SPICE.STORY_TEXT) || TP.loadBuiltin());
function clone0(v) { return JSON.parse(JSON.stringify(v)); }
const FILE = JSON.parse(RAW);            // text/story.zh-CN.json alone
const FILE_BASE = TP.loadBuiltin();      // the built-in text as tools/check-text.js reads it from the disk
const ENV = Object.assign({}, process.env, { NODE_OPTIONS: '' }); // the tools run without a test preload
const clone = v => JSON.parse(JSON.stringify(v));
const line = (who, text) => ({ who, text });
const paths = list => list.map(i => i.path);
const find = (list, p) => list.filter(i => i.path === p);
const errs = pack => TP.validate(pack, BASE).errors;
const warns = pack => TP.validate(pack, BASE).warnings;
const HEAD = { format: 'spice-story-text', version: 1 };
const part = o => Object.assign({}, HEAD, o);
// v1.5 – v1.7: the story slots the built-in text leaves empty (待补), as validate lists them for the complete text
const TODO = TP.validate(FILE_BASE).todo;
const SEQ = ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7'];
const CAN = ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6'];
const FILE_IDS = TP.levelFileIds();       // the levels that have a level file
// a clean partial pack: no errors, no warnings
const NEW_LINE = '灯不亮？那就先找找哪根导线没接上。';
const mos1 = () => part({ levels: { 'mos-1': { before: BASE.levels['mos-1'].before.map((l, i) => (i === 0 ? line(l.who, NEW_LINE) : l)) } } });

// ------------------------------------------------------------------ the built-in file
test('the built-in text validates with 0 errors and 0 warnings (as a full file, and against itself)', () => {
  assert.deepEqual(TP.validate(BASE), { errors: [], warnings: [], todo: TODO });
  assert.deepEqual(TP.validate(BASE, BASE), { errors: [], warnings: [], todo: [] }, 'against itself it is a pack: no 待补 list, and an empty slot that is empty in the base too is nothing');
  assert.deepEqual(Object.keys(BASE.levels), TP.LEVEL_IDS);
  assert.deepEqual(Object.keys(BASE.characters), TP.CHARACTER_KEYS);
  assert.deepEqual(Object.keys(BASE.tiers), TP.TIER_KEYS);
});

test('stringify: same output as tools/story-text-json.js; the built-in file is already in that form', () => {
  const ref = require('../tools/story-text-json.js');
  assert.equal(TP.stringify(BASE), ref.stringify(BASE));
  assert.equal(TP.stringify(FILE), RAW.replace(/^\uFEFF/, ''));
  assert.deepEqual(JSON.parse(TP.stringify(BASE)), BASE);
  const odd = { a: [], b: {}, c: [line('delta', '“引号” 和 \\ 反斜杠')], keep: ['甲', '乙'], n: 1, t: true, z: null };
  assert.equal(TP.stringify(odd), ref.stringify(odd));
  assert.deepEqual(JSON.parse(TP.stringify(odd)), odd);
});

test('a full file must be complete: every missing piece is an error', () => {
  const p = clone(BASE);
  delete p.levels['gate-4']; delete p.levels['mos-1'].fact; delete p.levels['mos-2'].after;
  delete p.tiers.adder; delete p.tiers.mos.blurb; delete p.tiers.gate.outro;
  delete p.characters.latot; delete p.characters.delta.title; delete p.prologue; delete p.game.title;
  const e = paths(TP.validate(p).errors);
  for (const want of ['levels.gate-4', 'levels.mos-1.fact', 'levels.mos-2.after', 'tiers.adder', 'tiers.mos.blurb',
    'tiers.gate.outro', 'characters.latot', 'characters.delta.title', 'prologue', 'game.title']) {
    assert.ok(e.includes(want), 'missing ' + want + ' is reported: ' + e.join(' | '));
  }
  // the same holes are fine in a partial pack
  assert.deepEqual(errs(p), []);
  // a full file out of play order: a warning
  const q = clone(BASE); const first = q.levels['mos-1']; delete q.levels['mos-1']; q.levels['mos-1'] = first;
  assert.deepEqual(paths(TP.validate(q).warnings), ['levels']);
  // and its own keep list is checked
  const k = clone(BASE); k.levels['gate-2'].keep = ['两把钥匙', '不存在的词'];
  assert.match(find(TP.validate(k).warnings, 'levels.gate-2')[0].message, /不存在的词/);
});

// ------------------------------------------------------------------ merge
test('merge: a partial pack replaces only what it holds and never mutates base', () => {
  const before = JSON.stringify(BASE);
  const m = TP.merge(BASE, mos1());
  assert.equal(JSON.stringify(BASE), before, 'base untouched');
  assert.equal(m.levels['mos-1'].before[0].text, NEW_LINE);
  assert.deepEqual(m.levels['mos-1'].before.slice(1), BASE.levels['mos-1'].before.slice(1));
  assert.deepEqual(m.levels['mos-1'].after, BASE.levels['mos-1'].after);
  assert.equal(m.levels['mos-1'].brief, BASE.levels['mos-1'].brief);
  const rest = clone(m); rest.levels['mos-1'] = BASE.levels['mos-1'];
  assert.deepEqual(rest, BASE, 'nothing else changed');
  assert.deepEqual(Object.keys(m), Object.keys(BASE), 'key order kept');
  assert.deepEqual(Object.keys(m.levels), TP.LEVEL_IDS);
  assert.deepEqual(TP.merge(BASE, {}), BASE);
  assert.deepEqual(TP.merge(BASE, null), BASE);
  assert.notEqual(TP.merge(BASE, {}), BASE, 'a copy');
});

test('merge: only the prologue / only one tier / names; arrays replace whole arrays; keys in any order', () => {
  const pro = TP.merge(BASE, { prologue: [line('narrator', '很久以后。')] });
  assert.deepEqual(pro.prologue, [line('narrator', '很久以后。')]);
  assert.deepEqual(pro.epilogue, BASE.epilogue);
  const tier = TP.merge(BASE, { tiers: { gate: { outro: [line('delta', '门，齐了。')], blurb: '只用一种砖。' } } });
  assert.deepEqual(tier.tiers.gate.outro, [line('delta', '门，齐了。')]);
  assert.equal(tier.tiers.gate.blurb, '只用一种砖。');
  assert.deepEqual(tier.tiers.gate.intro, BASE.tiers.gate.intro);
  assert.equal(tier.tiers.gate.name, BASE.tiers.gate.name);
  assert.deepEqual(tier.tiers.mos, BASE.tiers.mos);
  const names = TP.merge(BASE, { characters: { xiaofu: { title: '追闪电的人' } }, game: { subtitle: '静电年代' } });
  assert.equal(names.characters.xiaofu.title, '追闪电的人');
  assert.equal(names.characters.xiaofu.name, '小伏');
  assert.equal(names.game.subtitle, '静电年代');
  assert.equal(names.game.title, 'SPICE');
  // key order of the input does not matter; extra keys on a line are dropped
  const shuffled = { epilogue: BASE.epilogue, levels: { 'add-3': { fact: '新知识。' }, 'mos-1': { after: [{ text: '亮了。', mood: 'happy', who: 'xiaofu' }] } }, version: 1 };
  const s = TP.merge(BASE, shuffled);
  assert.deepEqual(Object.keys(s.levels), TP.LEVEL_IDS);
  assert.deepEqual(s.levels['mos-1'].after, [line('xiaofu', '亮了。')]);
  assert.equal(s.levels['add-3'].fact, '新知识。');
});

test('merge: format/version/lang, _notes and keep lists stay the built-in ones; bad fields are skipped', () => {
  const m = TP.merge(BASE, {
    format: 'other', version: 9, lang: 'en', _readme: 'mine', _note: 'x', extra: 1,
    levels: { 'gate-3': { keep: ['别的'], brief: 42, before: [], after: 'x', fact: '新的小知识。', _n: 1 }, 'zzz-1': { brief: 'x' } },
    tiers: { mos: 'x', nope: { name: 'x' } }, characters: { delta: { name: 5 }, hacker: { name: 'x' } }, prologue: [{ who: 'delta' }],
  });
  assert.equal(m.format, BASE.format); assert.equal(m.version, 1); assert.equal(m.lang, 'zh-CN'); assert.equal(m._readme, BASE._readme);
  assert.ok(!('_note' in m) && !('extra' in m));
  assert.deepEqual(m.levels['gate-3'].keep, BASE.levels['gate-3'].keep);
  assert.equal(m.levels['gate-3'].brief, BASE.levels['gate-3'].brief);
  assert.deepEqual(m.levels['gate-3'].before, BASE.levels['gate-3'].before);
  assert.deepEqual(m.levels['gate-3'].after, BASE.levels['gate-3'].after);
  assert.equal(m.levels['gate-3'].fact, '新的小知识。');
  assert.ok(!('zzz-1' in m.levels) && !('nope' in m.tiers) && !('hacker' in m.characters));
  assert.deepEqual(m.tiers.mos, BASE.tiers.mos);
  assert.equal(m.characters.delta.name, 'Δ');
  assert.deepEqual(m.prologue, BASE.prologue);
});

test('combine: several partial packs make one partial pack (later parts win)', () => {
  const a = part({ levels: { 'mos-1': { fact: '甲' }, 'mos-2': { fact: '乙' } }, prologue: [line('narrator', '一')] });
  const b = { levels: { 'mos-2': { fact: '丙', brief: '丁' } }, prologue: [line('narrator', '二'), line('delta', '三')] };
  const c = TP.combine(a, b);
  assert.deepEqual(c.levels, { 'mos-1': { fact: '甲' }, 'mos-2': { fact: '丙', brief: '丁' } });
  assert.deepEqual(c.prologue, b.prologue);
  assert.equal(c.format, 'spice-story-text');
  assert.equal(a.levels['mos-2'].fact, '乙', 'inputs untouched');
});

// ------------------------------------------------------------------ parseLoose
test('parseLoose: plain JSON, a BOM, ```json fences, prose around the JSON', () => {
  const pack = mos1();
  const json = JSON.stringify(pack, null, 2);
  assert.deepEqual(TP.parseLoose(json).pack, pack);
  assert.deepEqual(TP.parseLoose('\uFEFF' + json).pack, pack);
  assert.deepEqual(TP.parseLoose('\uFEFF' + RAW).pack, FILE);
  assert.deepEqual(TP.parseLoose('```json\n' + json + '\n```').pack, pack);
  assert.deepEqual(TP.parseLoose('```\n' + json + '\n```\n').pack, pack);
  assert.deepEqual(TP.parseLoose('好的，下面是改写后的文本：\n\n```json\n' + json + '\n```\n\n需要我继续改写下一关吗？').pack, pack);
  assert.deepEqual(TP.parseLoose('改写如下（保持了 {who, text} 的结构不变）。\n' + json + '\n以上。').pack, pack, 'a { in the prose before the JSON');
  // … but a broken pack is never "rescued" by reading one of its inner objects
  assert.ok(TP.parseLoose('{ "prologue": [ { "who": "delta", "text": "好。" } ], "levels": { "mos-1": { "fact": "x" } }, }').error);
  assert.deepEqual(TP.parseLoose('改写如下：\n' + json + '\n以上就是全部内容，祝游戏顺利！').pack, pack);
  assert.deepEqual(TP.parseLoose('\r\n  ' + json.replace(/\n/g, '\r\n') + '  \r\n').pack, pack);
});

test('parseLoose: several fenced blocks (a rewrite in parts) are combined', () => {
  const a = part({ levels: { 'mos-1': { fact: '甲。' } } }), b = part({ levels: { 'mos-2': { fact: '乙。' } }, prologue: [line('narrator', '序。')] });
  const text = '第一部分：\n```json\n' + JSON.stringify(a) + '\n```\n第二部分：\n```json\n' + JSON.stringify(b, null, 2) + '\n```\n完。';
  assert.deepEqual(TP.parseLoose(text).pack, TP.combine(a, b));
  const broken = '```json\n' + JSON.stringify(a) + '\n```\n\n```json\n{ "prologue": [ }\n```';
  const r = TP.parseLoose(broken);
  assert.match(r.error, /第 2 个代码块/);
  assert.match(r.error, /第 6 行第 17 列/);
});

test('parseLoose: errors say 第 N 行第 M 列 in the text as given, and why', () => {
  const cases = [
    ['{\n  "a": 1,\n}', /第 3 行第 1 列.*多了一个逗号/],
    ['{\n  "prologue": [\n    { "who": "delta", "text": "他说"别碰"。" }\n  ]\n}', /第 3 行第 35 列.*英文引号/],
    ['{ "a": [1, 2', /第 1 行第 13 列.*截断/],
    ['{ "a": "没写完', /第 1 行第 8 列.*截断/],
    ['{ “a”: 1 }', /第 1 行第 3 列.*英文双引号/],
    ['{ "a": 1 // 注释\n}', /第 1 行第 10 列/],
    ['{ "a": 1 "b": 2 }', /第 1 行第 10 列.*逗号/],
    ['{ "a": [1, 2,] }', /第 1 行第 14 列.*多了一个逗号/],
    ['{ "a": tru }', /第 1 行第 8 列/],
    ['{ "a": "x\\q" }', /第 1 行第 10 列.*转义/],
    ['说明文字\n\n```json\n{\n  "a": 1,,\n}\n```', /第 5 行第 10 列/],
    ['\uFEFF{\n"a" 1}', /第 2 行第 5 列.*冒号/],
  ];
  for (const [text, re] of cases) {
    const r = TP.parseLoose(text);
    assert.ok(r.error && !r.pack, 'error for ' + JSON.stringify(text));
    assert.match(r.error, re, JSON.stringify(text));
    assert.match(r.error, /第 \d+ 行第 \d+ 列/);
  }
  assert.match(TP.parseLoose('').error, /空的/);
  assert.match(TP.parseLoose('  \n ').error, /空的/);
  assert.match(TP.parseLoose('抱歉，我不能完成这个请求。').error, /没有找到 JSON/);
  assert.match(TP.parseLoose('[1, 2]').error, /JSON 对象/);
  assert.match(TP.parseLoose('"text"').error, /JSON 对象/);
  assert.ok(TP.parseLoose(undefined).error);
});

// ------------------------------------------------------------------ validate: robustness
test('validate: partial packs are valid; _keys are ignored; key order is free', () => {
  assert.deepEqual(TP.validate(mos1(), BASE), { errors: [], warnings: [], todo: [] });
  assert.deepEqual(TP.validate(part({ prologue: BASE.prologue }), BASE), { errors: [], warnings: [], todo: [] });
  assert.deepEqual(TP.validate(part({ tiers: { adder: BASE.tiers.adder } }), BASE), { errors: [], warnings: [], todo: [] });
  assert.deepEqual(TP.validate(part({ tiers: { gate: { blurb: '只用一种砖。' } } }), BASE), { errors: [], warnings: [], todo: [] });
  assert.deepEqual(TP.validate(part({}), BASE), { errors: [], warnings: [], todo: [] });
  const notes = part({ _comment: '改写说明', levels: { _note: 'x', 'mos-1': { _why: '更口语', fact: BASE.levels['mos-1'].fact } },
    tiers: { _n: 1 }, characters: { _n: 1, delta: { _n: 1, title: '前将军' } }, prologue: [{ who: 'narrator', text: '静电纪元。', _alt: '备选' }] });
  assert.deepEqual(TP.validate(notes, BASE), { errors: [], warnings: [], todo: [] });
  const reversed = {};
  Object.keys(BASE).reverse().forEach(k => { reversed[k] = BASE[k]; });
  reversed.levels = {}; Object.keys(BASE.levels).reverse().forEach(k => { reversed.levels[k] = BASE.levels[k]; });
  assert.deepEqual(TP.validate(reversed, BASE), { errors: [], warnings: [], todo: [] });
  assert.deepEqual(TP.merge(BASE, reversed), BASE);
});

// ------------------------------------------------------------------ validate: every error rule
test('error: not an object', () => {
  for (const v of [null, undefined, 'x', 3, [], [BASE]]) {
    const r = TP.validate(v, BASE);
    assert.equal(r.errors.length, 1); assert.equal(r.errors[0].path, ''); assert.match(r.errors[0].message, /JSON 对象/);
  }
});

test('error: format present but wrong; version present but not 1', () => {
  assert.deepEqual(paths(errs({ format: 'story', version: 1 })), ['format']);
  assert.deepEqual(paths(errs({ format: 'spice-story-text', version: 2 })), ['version']);
  assert.deepEqual(paths(errs({ format: 'spice-story-text', version: '1' })), ['version']);
  assert.deepEqual(paths(errs({ format: 'spice-story-text', version: 1, lang: 5 })), ['lang']);
});

test('error: a field of the wrong type', () => {
  const cases = [
    [{ game: 'SPICE' }, 'game'], [{ game: { title: 1 } }, 'game.title'],
    [{ characters: [] }, 'characters'], [{ characters: { delta: 'Δ' } }, 'characters.delta'], [{ characters: { delta: { name: 1 } } }, 'characters.delta.name'],
    [{ tiers: 'x' }, 'tiers'], [{ tiers: { mos: [] } }, 'tiers.mos'], [{ tiers: { mos: { name: null } } }, 'tiers.mos.name'],
    [{ tiers: { mos: { intro: 'x' } } }, 'tiers.mos.intro'], [{ tiers: { gate: { outro: {} } } }, 'tiers.gate.outro'],
    [{ prologue: 'x' }, 'prologue'], [{ epilogue: { who: 'delta', text: 'x' } }, 'epilogue'],
    [{ levels: [] }, 'levels'], [{ levels: { 'mos-1': 'x' } }, 'levels.mos-1'], [{ levels: { 'mos-1': { brief: ['x'] } } }, 'levels.mos-1.brief'],
    [{ levels: { 'mos-1': { client: 1 } } }, 'levels.mos-1.client'], [{ levels: { 'mos-1': { fact: null } } }, 'levels.mos-1.fact'],
    [{ levels: { 'mos-1': { before: 'x' } } }, 'levels.mos-1.before'], [{ levels: { 'mos-1': { after: { who: 'delta', text: 'x' } } } }, 'levels.mos-1.after'],
    [{ levels: { 'mos-5': { keep: '纵队' } } }, 'levels.mos-5.keep'], [{ levels: { 'mos-5': { keep: [1] } } }, 'levels.mos-5.keep'],
    [{ prologue: ['一句话'] }, 'prologue[0]'], [{ prologue: [line('delta', 'x'), null] }, 'prologue[1]'],
    [{ prologue: [{ who: 'delta', text: 5 }] }, 'prologue[0]'],
  ];
  for (const [o, p] of cases) {
    const e = errs(part(o));
    assert.deepEqual(paths(e), [p], JSON.stringify(o));
    assert.match(e[0].message, /[\u4e00-\u9fff]/, 'message in Chinese');
  }
});

test('error: an empty prologue or epilogue (v1.5: a tier\'s or a level\'s scene is a story slot, see the 待补 tests)', () => {
  for (const [o, p] of [[{ prologue: [] }, 'prologue'], [{ epilogue: [] }, 'epilogue']]) {
    const e = errs(part(o));
    assert.deepEqual(paths(e), [p]);
    assert.match(e[0].message, /空数组/);
    assert.deepEqual(paths(TP.validate(Object.assign(clone(BASE), o)).errors), [p], 'in a complete text too');
  }
});

// ------------------------------------------------------------------ v1.5: story slots (待补), DESIGN-v15 §6
test('all 18 Act II levels ship with complete story text and a short history note', () => {
  assert.deepEqual(TP.validate(FILE_BASE, null, { levelIds: FILE_IDS }), { errors: [], warnings: [], todo: [] });
  assert.deepEqual(TODO, []);
  const ids = SEQ.concat(CAN, ['spi-1', 'spi-2', 'spi-3', 'spi-4', 'spi-5']);
  for (const id of ids) {
    const story = FILE.levels[id];
    assert.deepEqual(Object.keys(story), ['client', 'brief', 'before', 'after', 'fact'], id);
    assert.ok(story.client && story.brief && story.before.length && story.after.length, id);
    assert.ok(story.fact.length > 10 && Array.from(story.fact).length <= 120, id + ' fact');
  }
  for (const t of ['seq', 'can', 'spi']) {
    const tier = FILE.tiers[t];
    assert.deepEqual(Object.keys(tier), ['name', 'era', 'blurb', 'intro', 'outro']);
    assert.ok(tier.intro.length && tier.outro.length && tier.blurb, t);
  }
});

// Emulate the former holes only in the validation fixtures.
const UNWRITTEN = ['seq-6', 'seq-7', 'can-2', 'can-4'];
function withSlots(pack) {
  const sample = clone(pack);
  for (const id of UNWRITTEN) Object.assign(sample.levels[id], { client: '', brief: '', before: [], after: [] });
  return sample;
}
const SLOT_BASE = withSlots(BASE), SLOT_FILE = withSlots(FILE_BASE), SLOT_TODO = TP.validate(SLOT_FILE).todo;
test('待补: a partial script lists its 16 empty story slots as todo, not as errors or warnings', () => {
  const want = UNWRITTEN.flatMap(id => ['client', 'brief', 'before', 'after'].map(f => 'levels.' + id + '.' + f));
  assert.deepEqual(SLOT_TODO, want.map(p => ({ path: p, message: '待补' })));
  assert.equal(SLOT_TODO.length, 16, '4 levels × (client, brief, before, after)');
  assert.equal(TP.TODO, '待补');
  // the same list whether the level files are there or not: without them the slots are reserved
  const without = FILE_IDS.filter(id => !UNWRITTEN.includes(id));
  assert.deepEqual(TP.validate(SLOT_FILE, null, { levelIds: without }), { errors: [], warnings: [], todo: SLOT_TODO });
  assert.deepEqual(TP.validate(SLOT_FILE, null, { levelIds: without.concat(UNWRITTEN) }), { errors: [], warnings: [], todo: SLOT_TODO });
  // grouped the way tools/check-text.js prints it
  assert.deepEqual(TP.todoGroups(SLOT_TODO).map(g => g.id + '：' + g.fields.join('、')), UNWRITTEN.map(id => id + '：client、brief、before、after'));
  // a tier's opening and closing scene are slots too; they come before the levels
  const tier = clone(SLOT_FILE); tier.tiers.seq.intro = []; tier.tiers.seq.outro = [];
  const rt = TP.validate(tier, null, { levelIds: FILE_IDS });
  assert.deepEqual([rt.errors, rt.warnings, paths(rt.todo)], [[], [], ['tiers.seq.intro', 'tiers.seq.outro'].concat(paths(SLOT_TODO))]);
  assert.deepEqual([TP.todoGroups(rt.todo)[0].id, TP.todoGroups(rt.todo)[0].fields], ['tiers.seq', ['intro', 'outro']]);
  assert.deepEqual(TP.todoGroups([]), []);
});

test('待补: a slot is empty or filled; a filled one keeps every rule; the key itself must stay', () => {
  // filling one slot takes it off the list, and nothing else changes
  const one = clone(SLOT_BASE);
  one.levels['seq-6'].client = '小伏';
  one.levels['seq-6'].before = [line('xiaofu', '一个本子不够记！'), line('delta', '那就两格。先说清楚写哪一格。'), line('xiaofu', '像抽屉！')];
  const r = TP.validate(one);
  assert.deepEqual([r.errors, r.warnings], [[], []]);
  assert.deepEqual(paths(r.todo), paths(SLOT_TODO).filter(p => p !== 'levels.seq-6.client' && p !== 'levels.seq-6.before'));
  // whitespace is empty
  const blank = clone(SLOT_BASE); blank.levels['seq-6'].brief = '  ';
  assert.deepEqual(TP.validate(blank), { errors: [], warnings: [], todo: SLOT_TODO });
  // a filled slot is checked like any text: speaker, length, glossary
  const bad = clone(SLOT_BASE);
  bad.tiers.seq.intro = [line('旁白', '第五层级 · 时序与存储器。'), line('delta', '电'.repeat(61))];
  bad.levels['seq-6'].brief = '把元件接好。';
  const rb = TP.validate(bad);
  assert.deepEqual(paths(rb.errors), ['tiers.seq.intro[0]']);
  assert.deepEqual(paths(rb.warnings), ['tiers.seq.intro[1]', 'levels.seq-6.brief']);
  assert.equal(rb.todo.length, SLOT_TODO.length - 1);
  // the keys must stay: a missing key is an error, as for every level
  const gone = clone(SLOT_FILE); delete gone.levels['seq-6'].before; delete gone.tiers.seq.outro; delete gone.levels['seq-7'];
  assert.deepEqual(paths(TP.validate(gone, null, { levelIds: FILE_IDS }).errors), ['tiers.seq.outro', 'levels.seq-6.before', 'levels.seq-7']);
  // wrong types are still errors
  const typed = clone(SLOT_BASE); typed.levels['seq-6'].before = ''; typed.levels['seq-6'].client = [];
  assert.deepEqual(paths(TP.validate(typed).errors).sort(), ['levels.seq-6.before', 'levels.seq-6.client']);
  // only story slots may be empty: a level's fact, a tier's name, the prologue are not slots
  // (from act II on a main level may have no 历史档案: the script has none for 21 of its levels, CONTRACT §10)
  const not = clone(SLOT_BASE); not.levels['alu-7'].fact = ''; not.tiers.seq.name = ''; not.levels['seq-6'].fact = '';
  assert.deepEqual(paths(TP.validate(not).warnings), ['tiers.seq.name', 'levels.alu-7.fact', 'levels.seq-6.fact']);
  // a side level's client and brief are not slots either (CONTRACT §13): empty is still a warning there
  const sideId = Object.keys(BASE.levels).find(TP.isSideId);
  const side = clone(SLOT_BASE); side.levels[sideId].client = '';
  assert.deepEqual(TP.validate(side), { errors: [], warnings: [{ path: 'levels.' + sideId + '.client', message: '委托人是空的。' }], todo: SLOT_TODO });
});

test('待补: text for a level that has no level file is reserved only while all its slots are empty', () => {
  const ids = FILE_IDS.filter(id => !UNWRITTEN.includes(id));
  // one slot of seq-6 filled, no level file: the old warning (a typo in an id must not pass as a reserved level)
  const p = clone(SLOT_FILE); p.levels['seq-6'].client = '小伏';
  const r = TP.validate(p, null, { levelIds: ids });
  assert.deepEqual(paths(r.warnings), ['levels.seq-6']);
  assert.match(r.warnings[0].message, /没有 "seq-6" 这一关，已忽略/);
  assert.equal(r.todo.length, SLOT_TODO.length - 4);
  // with its level file the same text is fine
  assert.deepEqual(TP.validate(p, null, { levelIds: ids.concat(UNWRITTEN) }).warnings, []);
  // a made-up id with text is still unknown
  const q = clone(SLOT_FILE); q.levels['seq-9'] = clone(FILE_BASE.levels['alu-7']);
  assert.deepEqual(paths(TP.validate(q, null, { levelIds: ids }).warnings), ['levels.seq-9']);
});

test('待补: a pack that fills a slot is valid and merges; a pack that empties a filled slot gets a warning', () => {
  // (a tier whose two scenes are empty as well: that is how the next tiers start)
  const slots = clone(SLOT_BASE); slots.tiers.seq.intro = []; slots.tiers.seq.outro = [];
  const fill = part({ tiers: { seq: { intro: [line('narrator', '第五层级 · 时序与存储器：记得住的那一半。'), line('delta', '先教它记一位。')] } },
    levels: { 'seq-6': { client: '小伏', brief: '小伏要一本两格的账：DO 显示第 A 格存的数；CLK 从 0 变 1 时，WE=1 就把 DI 写进这一格，WE=0 不动。',
      before: [line('xiaofu', '一个本子不够记！'), line('delta', '那就两格。'), line('xiaofu', '像抽屉！')], after: [line('xiaofu', '两格都还在！'), line('delta', '别写错格。')] } } });
  assert.deepEqual(TP.validate(fill, slots), { errors: [], warnings: [], todo: [] });
  const m = TP.merge(slots, fill);
  assert.deepEqual(m.levels['seq-6'].before, fill.levels['seq-6'].before);
  assert.equal(m.levels['seq-6'].fact, BASE.levels['seq-6'].fact, 'the 历史档案 stays');
  assert.deepEqual(Object.keys(m.levels), Object.keys(BASE.levels), 'in the same order');
  assert.deepEqual(m.tiers.seq.outro, []);
  assert.equal(TP.validate(m).todo.length, SLOT_TODO.length + 2 - 5, 'five slots fewer: the count goes down');
  assert.deepEqual([TP.validate(m).errors, TP.validate(m).warnings], [[], []]);
  // the summary counts the new lines like any other change
  const s = TP.summarize(slots, fill);
  assert.deepEqual([s.levels, s.levelIds, s.levelLines, s.briefs, s.clients, s.tierLines], [1, ['seq-6'], 5, 1, 1, 2]);
  // nothing of it is a copy (the built-in scene is empty), and there is no cap to break
  assert.deepEqual([s.held, s.copied, TP.copyWarnings(s)], [0, 0, []]);
  // a pack that leaves a slot empty which is empty in the built-in text too: nothing to say
  assert.deepEqual(TP.validate(part({ tiers: { seq: { intro: [], outro: [] } }, levels: { 'seq-6': { client: '', brief: '', before: [], after: [] } } }), slots), { errors: [], warnings: [], todo: [] });
  // emptying what the built-in text has: a warning each (never an error), and merge keeps a scene it is not given lines for
  const empty = part({ tiers: { mos: { intro: [] } }, levels: { 'mos-1': { client: '', brief: ' ', before: [], after: [] } } });
  const re = TP.validate(empty, BASE);
  assert.deepEqual(re.errors, []);
  assert.deepEqual(paths(re.warnings), ['tiers.mos.intro', 'levels.mos-1.client', 'levels.mos-1.brief', 'levels.mos-1.before', 'levels.mos-1.after']);
  assert.match(find(re.warnings, 'levels.mos-1.client')[0].message, /^这里原来有文字，留空会让游戏跳过它。$/);
  assert.match(find(re.warnings, 'levels.mos-1.before')[0].message, /这里原来有台词，留空不会删掉它们/);
  const me = TP.merge(BASE, empty);
  assert.deepEqual(me.levels['mos-1'].before, BASE.levels['mos-1'].before);
  assert.deepEqual(me.tiers.mos.intro, BASE.tiers.mos.intro);
  assert.equal(me.levels['mos-1'].client, '', 'an empty string replaces the client, as before v1.5 (hence the warning)');
});

test('error: who is not a character key; obvious variants name the right key', () => {
  const variants = { Delta: 'delta', DELTA: 'delta', 'Δ': 'delta', '小伏': 'xiaofu', XiaoFu: 'xiaofu', 'Xiao Fu': 'xiaofu', Rewop: 'rewop',
    Latot: 'latot', 'Latot la Noitcif': 'latot', '旁白': 'narrator', Narrator: 'narrator', '': 'narrator', ' narrator ': 'narrator', '追电少女': 'xiaofu' };
  for (const [w, key] of Object.entries(variants)) {
    const e = errs(part({ levels: { 'gate-4': { before: [line('delta', '好。'), line('xiaofu', '好。'), line(w, '好。')] } } }));
    assert.deepEqual(paths(e), ['levels.gate-4.before[2]'], w);
    assert.ok(e[0].message.includes('应写作 "' + key + '"'), w + ' → ' + key + ': ' + e[0].message);
  }
  const unknown = errs(part({ prologue: [line('robot', '哔。')] }));
  assert.deepEqual(paths(unknown), ['prologue[0]']);
  assert.match(unknown[0].message, /不是角色键/);
  assert.match(unknown[0].message, /delta、xiaofu、rewop、latot、narrator/);
  assert.match(errs(part({ prologue: [{ text: '哔。' }] }))[0].message, /缺少 "who"/);
  assert.equal(errs(part({ prologue: [{ who: 3, text: '哔。' }] })).length, 1);
});

test('error: a line with empty text', () => {
  for (const t of ['', '   ', '\n']) {
    const e = errs(part({ tiers: { adder: { outro: [line('delta', t)] } } }));
    assert.deepEqual(paths(e), ['tiers.adder.outro[0]']);
    assert.match(e[0].message, /空的/);
  }
  assert.match(errs(part({ epilogue: [{ who: 'delta' }] }))[0].message, /"text"/);
});

test('error: a characters / tiers key that does not exist', () => {
  const c = errs(part({ characters: { Delta: { name: 'Δ', title: '前将军' }, boss: { name: 'x', title: 'y' } } }));
  assert.deepEqual(paths(c), ['characters.Delta', 'characters.boss']);
  assert.ok(c[0].message.includes('应写作 "delta"'));
  assert.match(c[1].message, /delta、xiaofu、rewop、latot、narrator/);
  const t = errs(part({ tiers: { cpu: { name: '处理器' } } }));
  assert.deepEqual(paths(t), ['tiers.cpu']);
  assert.match(t[0].message, /mos、gate、adder/);
});

// ------------------------------------------------------------------ validate: every warning rule
const onlyWarn = (o, p, re) => {
  const r = TP.validate(part(o), BASE);
  assert.deepEqual(r.errors, [], JSON.stringify(o));
  assert.deepEqual(paths(r.warnings), [p], JSON.stringify(o) + ' → ' + JSON.stringify(r.warnings));
  if (re) assert.match(r.warnings[0].message, re);
};

test('warning: a dialogue line longer than 60 characters (code points)', () => {
  const s60 = '电'.repeat(60), s61 = '电'.repeat(61);
  assert.deepEqual(warns(part({ prologue: [line('narrator', s60)] })), []);
  onlyWarn({ prologue: [line('narrator', s61)] }, 'prologue[0]', /61 个字/);
  // astral characters count once
  assert.deepEqual(warns(part({ prologue: [line('narrator', '😀'.repeat(60))] })), []);
  onlyWarn({ levels: { 'add-1': { after: BASE.levels['add-1'].after.concat([line('delta', '😀'.repeat(61))]) } } }, 'levels.add-1.after[' + BASE.levels['add-1'].after.length + ']', /61 个字/);
  // briefs and facts have no length rule
  assert.deepEqual(warns(part({ levels: { 'mos-1': { fact: '长'.repeat(200) } } })), []);
});

test('warning: a keep word missing from its level (the built-in list is the authority)', () => {
  // a level's text without one of its keep words
  const without = (id, w) => {
    const lv = clone(BASE.levels[id]); delete lv.keep;
    const strip = s => s.split(w).join('…');
    lv.client = strip(lv.client); lv.brief = strip(lv.brief); lv.fact = strip(lv.fact);
    (lv.before || []).forEach(l => { l.text = strip(l.text); }); (lv.after || []).forEach(l => { l.text = strip(l.text); }); // (a side level has neither)
    return lv;
  };
  assert.deepEqual(BASE.levels['gate-2'].keep, ['两把钥匙']);
  onlyWarn({ levels: { 'gate-2': without('gate-2', '两把钥匙') } }, 'levels.gate-2', /两把钥匙/);
  // still somewhere in the level after the rewrite (here: a new dialogue line): fine
  const moved = without('gate-2', '两把钥匙');
  moved.after.push(line('xiaofu', '两把钥匙，一把都不能少。'));
  assert.deepEqual(TP.validate(part({ levels: { 'gate-2': moved } }), BASE), { errors: [], warnings: [], todo: [] });
  // a partial level is judged together with the built-in fields it does not replace
  assert.deepEqual(warns(part({ levels: { 'gate-2': { fact: '与门：两个输入都是 1，输出才是 1。' } } })), []);
  // the pack's own keep list is ignored
  onlyWarn({ levels: { 'gate-2': Object.assign(without('gate-2', '两把钥匙'), { keep: [] }) } }, 'levels.gate-2', /两把钥匙/);
  assert.deepEqual(warns(part({ levels: { 'mos-1': { keep: ['没有的词'], fact: BASE.levels['mos-1'].fact } } })), []);
  // every keep word of every level is checked
  for (const id of TP.LEVEL_IDS) {
    for (const w of BASE.levels[id].keep || []) {
      const lv = without(id, w);
      const hits = find(warns(part({ levels: { [id]: lv } })), 'levels.' + id).filter(x => x.message.includes('「' + w + '」'));
      assert.equal(hits.length, 1, id + ' keep ' + w);
    }
  }
});

test('warning: a technical token of the built-in brief missing from the new brief', () => {
  assert.deepEqual(TP.techTokens('A、B 都是两位二进制数（A1A0、B1B0）。算出三位的结果 S2S1S0，CIN/COUT，用 NMOS；Latot 的 LEG 有 3 块。'),
    ['A', 'B', 'A1', 'A0', 'B1', 'B0', 'S2', 'S1', 'S0', 'CIN', 'COUT', 'NMOS', '3']);
  onlyWarn({ levels: { 'gate-4': { brief: BASE.levels['gate-4'].brief.replace('3 块芯片', '三块芯片') } } }, 'levels.gate-4.brief', /少了这些技术标记：3/);
  onlyWarn({ levels: { 'add-2': { brief: BASE.levels['add-2'].brief.replace('CIN', '低位进位').replace('COUT', '高位进位') } } }, 'levels.add-2.brief', /CIN、COUT/);
  onlyWarn({ levels: { 'gate-3': { brief: '今晚有雷暴！东、西屋顶各有一个哨兵，任何一边看到闪电，集合铃都要响。可仓库里一块或门也没有。' } } }, 'levels.gate-3.brief', /A、B、Y/);
  // same tokens, new words, another order, pins written apart: fine
  assert.deepEqual(warns(part({ levels: { 'add-3': { brief: '信标每晚换频率。偏移码 B（B1、B0）加上基准码 A（A1、A0），得到 S2、S1、S0 三位。' } } })), []);
  assert.deepEqual(warns(part({ levels: { 'gate-3': { brief: '雷暴夜。集合铃 Y 要在 A 或 B 看到闪电时响。' } } })), []);
  // every level's built-in brief has tokens to protect, except none is required
  for (const id of TP.LEVEL_IDS) assert.ok(Array.isArray(TP.techTokens(BASE.levels[id].brief)));
});

test('warning: the last epilogue line changed', () => {
  const ep = clone(BASE.epilogue);
  assert.equal(ep[ep.length - 1].text, TP.LAST_EPILOGUE_LINE);
  assert.deepEqual(warns(part({ epilogue: ep })), []);
  assert.equal(TP.LAST_EPILOGUE_LINE, '未完待续 · 下一层级：微处理器');
  assert.deepEqual(BASE.epilogue, [line('narrator', TP.LAST_EPILOGUE_LINE)], 'v1.5: the ending is this one line (the v1.4 ending closes the 运算器 tier)');
  ep[ep.length - 1].text = '未完待续';
  onlyWarn({ epilogue: ep }, 'epilogue[' + (ep.length - 1) + ']', /未完待续 · 下一层级：微处理器/);
  // the ending of v1.5, in an answer written from its text, gets the same note
  ep[ep.length - 1].text = '未完待续 · 下一层级：CANCER';
  onlyWarn({ epilogue: ep }, 'epilogue[' + (ep.length - 1) + ']', /应保持为「未完待续 · 下一层级：微处理器」（下一层级的预告），现在是「未完待续 · 下一层级：CANCER」/);
  // lines before it are free
  const ep2 = clone(BASE.epilogue); ep2.unshift(line('narrator', '（收音机里一阵杂音）'));
  assert.deepEqual(warns(part({ epilogue: ep2 })), []);
});

test('warning: glossary and banned words', () => {
  onlyWarn({ prologue: [line('delta', '去调色板里拿一个晶体管。')] }, 'prologue[0]', /零件栏/);
  onlyWarn({ levels: { 'mos-1': { fact: '晶体管是最小的元件。' } } }, 'levels.mos-1.fact', /零件/);
  onlyWarn({ tiers: { mos: { intro: [line('delta', '接好了就按「运行」。')] } } }, 'tiers.mos.intro[0]', /运行测试/);
  assert.deepEqual(warns(part({ tiers: { mos: { intro: [line('delta', '接好了就按「运行测试」。')] } } })), []);
  onlyWarn({ prologue: [line('narrator', '泡泡座、路灯、牙刷，全都隔空取电。')] }, 'prologue[0]', /泡泡座椅/);
  assert.deepEqual(warns(part({ prologue: [line('narrator', '泡泡座椅、路灯、牙刷，全都隔空取电。')] })), []);
  onlyWarn({ tiers: { gate: { blurb: '把网络连起来。' } } }, 'tiers.gate.blurb', /节点/);
  assert.deepEqual(warns(part({ tiers: { gate: { blurb: '全知电网在看。' } } })), []);
});

test('warning: screen-position words in dialogue (not in briefs or facts)', () => {
  for (const w of ['旁边', '右边', '左边', '上方', '下方']) {
    onlyWarn({ prologue: [line('delta', '看' + w + '的那个面板。')] }, 'prologue[0]', new RegExp(w));
  }
  assert.deepEqual(warns(part({ levels: { 'mos-1': { fact: '电池的上方是正极。' } } })), []);
  assert.deepEqual(warns(part({ tiers: { mos: { blurb: '左边是输入。' } } })), []);
});

test('warning: Markdown and half-width punctuation', () => {
  onlyWarn({ prologue: [line('delta', '这是**重点**。')] }, 'prologue[0]', /\*\*/);
  onlyWarn({ levels: { 'mos-1': { fact: '用 `NMOS` 做开关。' } } }, 'levels.mos-1.fact', /反引号/);
  onlyWarn({ tiers: { mos: { blurb: '# 晶体管' } } }, 'tiers.mos.blurb', /标题/);
  assert.deepEqual(warns(part({ prologue: [line('xiaofu', '我排第 #1！')] })), [], 'a # in the middle of a line is not a heading');
  onlyWarn({ prologue: [line('xiaofu', '灯亮了!太好了。')] }, 'prologue[0]', /全角/);
  onlyWarn({ prologue: [line('xiaofu', '灯亮了,太好了。')] }, 'prologue[0]', /全角/);
  assert.deepEqual(warns(part({ prologue: [line('xiaofu', '1+1=10，对吗？A, B 都是 1。')] })), []);
});

test('warning: unknown level id, unknown keys (with a hint for common slips), missing format/version, empty text', () => {
  onlyWarn({ levels: { 'mos-9': { brief: 'x' } } }, 'levels.mos-9', /已忽略/);
  onlyWarn({ chapters: [] }, 'chapters', /不认识的键/);
  onlyWarn({ levels: { 'mos-1': { dialogueBefore: BASE.levels['mos-1'].before } } }, 'levels.mos-1.dialogueBefore', /是不是想写 "before"/);
  onlyWarn({ levels: { 'mos-1': { dialogueAfter: [] } } }, 'levels.mos-1.dialogueAfter', /是不是想写 "after"/);
  onlyWarn({ tiers: { mos: { title: '晶体管' } } }, 'tiers.mos.title', /name、era、blurb、intro、outro/);
  onlyWarn({ characters: { delta: { color: '#fff' } } }, 'characters.delta.color');
  onlyWarn({ game: { tagline: 'x' } }, 'game.tagline');
  onlyWarn({ prologue: [{ who: 'delta', text: '好。', speaker: 'Δ' }] }, 'prologue[0]', /是不是想写 "who"/);
  assert.deepEqual(paths(warns({ prologue: BASE.prologue })), ['format', 'version']);
  assert.deepEqual(errs({ prologue: BASE.prologue }), []);
  assert.deepEqual(paths(warns({ version: 1 })), ['format']);
  onlyWarn({ levels: { 'mos-1': { fact: '' } } }, 'levels.mos-1.fact', /空的/);   // (v1.5: an empty client or brief is a story slot: the 待补 tests)
  onlyWarn({ tiers: { mos: { era: ' ' } } }, 'tiers.mos.era', /空的/);
  assert.deepEqual(warns(part({ characters: { narrator: { name: '' } } })), [], 'the narrator has no name');
});

// ------------------------------------------------------------------ summarize
test('summarize: counts levels, dialogue lines, briefs and facts that differ from the built-in text', () => {
  const zero = TP.summarize(BASE, BASE);
  assert.deepEqual([zero.levels, zero.lines, zero.briefs, zero.facts, zero.others, zero.total], [0, 0, 0, 0, 0, 0]);
  assert.equal(TP.summarize(BASE, {}).total, 0);
  const one = TP.summarize(BASE, mos1());
  assert.deepEqual([one.levels, one.lines, one.briefs, one.facts, one.total], [1, 1, 0, 0, 1]);
  assert.deepEqual(one.levelIds, ['mos-1']);
  const more = TP.summarize(BASE, {
    levels: { 'mos-1': { brief: '新的任务说明 A Y。', fact: '新的小知识。', client: '新委托人' },
      'gate-2': { after: BASE.levels['gate-2'].after.concat([line('delta', '加一句。'), line('xiaofu', '再加一句。')]) },
      'add-3': { fact: BASE.levels['add-3'].fact } },
    prologue: BASE.prologue.slice(1), tiers: { mos: { name: '开关' } }, characters: { delta: { title: '老兵' } },
  });
  assert.equal(more.levels, 2);
  assert.deepEqual(more.levelIds, ['mos-1', 'gate-2']);
  assert.equal(more.briefs, 1); assert.equal(more.facts, 1); assert.equal(more.others, 3);
  assert.ok(more.lines >= 3, 'two added lines and the shifted prologue');
  assert.equal(more.total, more.lines + more.briefs + more.facts + more.others);
  assert.match(TP.summaryText(more), /改动了 2 关/);
  assert.match(TP.summaryText(zero), /没有区别/);
});

// ------------------------------------------------------------------ story.js and the v1.1 stored text (browser-like sandbox)
function fakeStorage(init) {
  const m = new Map(Object.entries(init || {}));
  return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { m.set(k, String(v)); }, removeItem: k => { m.delete(k); }, _map: m };
}
// load text → textpack.js → story.js (→ levels) as plain scripts in a fresh global, as the built page does
function boot(storage, withLevels) {
  const sandbox = {};
  if (storage) sandbox.localStorage = storage;
  vm.createContext(sandbox);
  vm.runInContext('(globalThis.SPICE = globalThis.SPICE || {}).STORY_TEXT = ' + JSON.stringify(BASE) + ';', sandbox);
  const files = ['textpack.js', 'story.js'];
  if (withLevels) {
    files.unshift('levels/_lib.js', ...fs.readdirSync(path.join(SRC, 'levels')).filter(f => /\.js$/.test(f) && f !== '_lib.js').sort().map(f => 'levels/' + f));
    files.push('levels.js');
  }
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(SRC, f), 'utf8'), sandbox, { filename: f });
  return sandbox.SPICE;
}
const plain = v => JSON.parse(JSON.stringify(v));

test('v1.2: the game shows the built-in text whatever the browser stored; loading touches no storage', () => {
  const none = boot(null);
  assert.equal(none.LEVEL_STORY['mos-1'].dialogueBefore[0].text, BASE.levels['mos-1'].before[0].text);
  const badPack = part({ levels: { 'mos-1': { before: [line('Delta', NEW_LINE)] } } });
  const wide = part({ tiers: { gate: { name: '逻辑门', intro: [line('delta', '开工。')] } }, characters: { xiaofu: { title: '追闪电的人' } },
    prologue: [line('narrator', '静电纪元，又一个早晨。')], game: { subtitle: '静电年代' } });
  // what v1.1 could leave in localStorage['spice.text.v1']: a good import, a wide one, broken ones
  const cases = {
    'a valid v1.1 import': JSON.stringify({ pack: mos1(), name: 'mine.json', importedAt: '2026-12-23T08:00:00.000Z' }),
    'a wide v1.1 import': JSON.stringify({ pack: wide, name: 'w', importedAt: '' }),
    'validation error': JSON.stringify({ pack: badPack, name: 'bad.json', importedAt: '2026-12-23T08:00:00.000Z' }),
    'not JSON': '{ "pack": ',
    'a string': '"hello"',
  };
  for (const [label, raw] of Object.entries(cases)) {
    const store = fakeStorage({ 'spice.text.v1': raw });
    const S = boot(store, true);
    assert.equal(S.MAIN_LEVELS.length, FILE_IDS.filter(id => !TP.isSideId(id)).length, label);
    assert.equal(S.MAIN_LEVELS.length, 41, label + ': 41 main levels in seven tiers');
    assert.equal(S.LEVEL_STORY['mos-1'].dialogueBefore[0].text, BASE.levels['mos-1'].before[0].text, label);
    assert.equal(S.LEVELS.find(l => l.id === 'mos-1').dialogueBefore[0].text, BASE.levels['mos-1'].before[0].text, label);
    assert.equal(S.TIERS[1].name, BASE.tiers.gate.name, label);
    assert.deepEqual(plain(S.STORY.tierIntro.gate), BASE.tiers.gate.intro, label);
    assert.equal(S.CHARACTERS.xiaofu.title, BASE.characters.xiaofu.title, label);
    assert.deepEqual(plain(S.STORY.prologue), BASE.prologue, label);
    assert.equal(S.STORY.subtitle, BASE.game.subtitle, label);
    assert.equal(store.getItem('spice.text.v1'), raw, label + ': loading the scripts reads and writes nothing (ui.js start() drops the record)');
  }
  // a localStorage that throws (privacy mode) is survived
  const hostile = { getItem() { throw new Error('denied'); }, setItem() { throw new Error('denied'); }, removeItem() { throw new Error('denied'); } };
  const h = boot(hostile);
  assert.deepEqual(plain(h.STORY.prologue), BASE.prologue);
  assert.equal(h.TextPack.dropStored(), false);
});

test('v1.2: dropStored removes the v1.1 text and its notice, and nothing else', () => {
  const store = fakeStorage({ 'spice.text.v1': JSON.stringify({ pack: mos1(), name: 'mine.json', importedAt: '' }), 'spice.save.v1': '{"version":1,"levels":{"mos-1":{"stars":3}}}', other: 'x' });
  const session = fakeStorage({ 'spice.text.notice': '已换用剧情文本「甲」。', keep: 'y' });
  const sandbox = { localStorage: store, sessionStorage: session };
  vm.createContext(sandbox);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'textpack.js'), 'utf8'), sandbox, { filename: 'textpack.js' });
  const T = sandbox.SPICE.TextPack;
  assert.equal(T.STORE_KEY, 'spice.text.v1');
  assert.equal(T.dropStored(), true);
  assert.deepEqual([...store._map.keys()].sort(), ['other', 'spice.save.v1'], 'the save and other keys stay');
  assert.equal(store.getItem('spice.save.v1'), '{"version":1,"levels":{"mos-1":{"stars":3}}}');
  assert.deepEqual([...session._map.keys()], ['keep']);
  assert.equal(T.dropStored(), true, 'again, with nothing stored: no error');
  // no storage at all, or under Node
  const bare = {}; vm.createContext(bare);
  vm.runInContext(fs.readFileSync(path.join(SRC, 'textpack.js'), 'utf8'), bare, { filename: 'textpack.js' });
  assert.equal(bare.SPICE.TextPack.dropStored(), false);
  assert.equal(TP.dropStored(), false);
  // src/ui.js calls it when the game starts, and shows no message about it
  const ui = fs.readFileSync(path.join(SRC, 'ui.js'), 'utf8');
  assert.match(ui, /SPICE\.TextPack\.dropStored\(\); SPICE\.ArtPack\.dropStored\(\);/);
  assert.doesNotMatch(ui, /takeNotice|mountSettings|剧情文本|导入|导出/);
});

test('v1.2: nothing in the game can change the text: the import, export and storage API is gone', () => {
  for (const k of ['current', 'base', 'hasOverride', 'overrideInfo', 'setOverride', 'clearOverride', 'exportText', 'promptText', 'setNotice', 'takeNotice', 'lastProblem', 'mountSettings', 'PROMPT_FILE_NAME']) {
    assert.equal(TP[k], undefined, 'SPICE.TextPack.' + k);
  }
  const S = boot(fakeStorage(), false);
  assert.equal(S.resolveStoryText, undefined);
  assert.equal(S.STORY_TEXT_ACTIVE, undefined);
  assert.equal(S.STORY_PROMPT, undefined);
  const src = fs.readFileSync(path.join(SRC, 'textpack.js'), 'utf8');
  assert.doesNotMatch(src, /setItem|getItem|createElement|FileReader|clipboard/);
  assert.ok(!fs.existsSync(path.join(SRC, 'styles', 'textpack.css')), 'the section\'s stylesheet is gone');
});

test('textpack.js is a plain script: the contract wrapper, no DOM or storage access while loading', () => {
  const src = fs.readFileSync(path.join(SRC, 'textpack.js'), 'utf8');
  assert.match(src, /^\(function \(root\) \{\s*'use strict';\s*const SPICE = root\.SPICE = root\.SPICE \|\| \{\};/m);
  // loading it in a global whose document/localStorage/window throw on any access must not throw
  const trap = new Proxy({}, { get() { throw new Error('touched while loading'); } });
  const sandbox = { document: trap, window: trap, navigator: trap };
  Object.defineProperty(sandbox, 'localStorage', { get() { throw new Error('localStorage touched while loading'); } });
  vm.createContext(sandbox);
  vm.runInContext(src, sandbox, { filename: 'textpack.js' });
  assert.equal(typeof sandbox.SPICE.TextPack.validate, 'function');
  for (const k of ['validate', 'merge', 'combine', 'stringify', 'parseLoose', 'summarize', 'summaryText', 'copyCaps', 'copyCount', 'copyText', 'copyWarnings', 'decodeBytes', 'dropStored']) {
    assert.equal(typeof TP[k], 'function', 'SPICE.TextPack.' + k);
  }
});

test('build.js loads textpack.js right after the story text and before story.js', () => {
  const src = fs.readFileSync(path.join(ROOT, 'build.js'), 'utf8');
  assert.match(src, /'@story-text', 'textpack\.js', 'story\.js'/);
});

// ------------------------------------------------------------------ tools/check-text.js
const TOOL = path.join(ROOT, 'tools', 'check-text.js');
const run = (args, cwd) => spawnSync(process.execPath, [TOOL].concat(args), { encoding: 'utf8', cwd: cwd || ROOT, env: ENV });
function tmp() { return fs.mkdtempSync(path.join(os.tmpdir(), 'spice-text-')); }

test('tools/check-text.js: the built-in file passes; a file with errors exits 1 and lists them in Chinese with paths', () => {
  const ok = run([]);
  assert.equal(ok.status, 0, ok.stdout + ok.stderr);
  assert.match(ok.stdout, /0 处错误，0 条提醒/);
  const dir = tmp();
  const good = path.join(dir, 'good.json');
  fs.writeFileSync(good, '好的，改写如下：\n```json\n' + JSON.stringify(mos1(), null, 2) + '\n```\n');
  const g = run([good]);
  assert.equal(g.status, 0, g.stdout + g.stderr);
  assert.match(g.stdout, /0 处错误，0 条提醒；改动了 1 关：1 句对话/);
  const bad = path.join(dir, 'bad.json');
  fs.writeFileSync(bad, JSON.stringify(part({ prologue: [line('旁白', '静电纪元。'), line('narrator', '电'.repeat(70))], tiers: { cpu: {} } })));
  const b = run([bad]);
  assert.equal(b.status, 1);
  assert.match(b.stdout, /2 处错误，1 条提醒/);
  assert.match(b.stdout, /错误 {2}prologue\[0\]：.*应写作 "narrator"/);
  assert.match(b.stdout, /错误 {2}tiers\.cpu：/);
  assert.match(b.stdout, /提醒 {2}prologue\[1\]：.*70 个字/);
  const broken = path.join(dir, 'broken.json');
  fs.writeFileSync(broken, '{\n  "prologue": [\n}');
  const k = run([broken]);
  assert.equal(k.status, 1);
  assert.match(k.stdout, /第 3 行第 1 列/);
  assert.equal(run([path.join(dir, 'nope.json')]).status, 1);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('tools/check-text.js --merge: validates each part and writes the merged, pretty-printed text', () => {
  const dir = tmp();
  const p1 = path.join(dir, 'part1.json'), p2 = path.join(dir, 'part2.json'), out = path.join(dir, 'merged.json');
  const second = part({ levels: { 'gate-2': { fact: '两个输入都为 1，与门才输出 1。' } }, prologue: BASE.prologue.slice(0, 3) });
  fs.writeFileSync(p1, JSON.stringify(mos1()));
  fs.writeFileSync(p2, '```json\n' + JSON.stringify(second, null, 2) + '\n```');
  const before = fs.readFileSync(TEXT_FILE, 'utf8');
  const r = run(['--merge', p1, p2, '--out', out]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.equal(fs.readFileSync(TEXT_FILE, 'utf8'), before, '--out leaves the built-in file alone');
  const text = fs.readFileSync(out, 'utf8');
  const want = TP.merge(TP.merge(FILE_BASE, mos1()), second);
  assert.deepEqual(JSON.parse(text), want);
  assert.equal(text, TP.stringify(want), 'pretty-printed');
  assert.deepEqual(TP.validate(JSON.parse(text), null, { levelIds: TP.levelFileIds() }), { errors: [], warnings: [], todo: TODO }, 'the merged file is a complete, valid text');
  assert.match(r.stdout, /已写入/);
  // one bad part: nothing is written
  const bad = path.join(dir, 'bad.json'), out2 = path.join(dir, 'merged2.json');
  fs.writeFileSync(bad, JSON.stringify(part({ epilogue: [] })));
  const b = run(['--merge', p1, bad, '--out', out2]);
  assert.equal(b.status, 1);
  assert.ok(!fs.existsSync(out2));
  assert.match(b.stdout, /错误 {2}epilogue：/);
  assert.equal(run(['--merge']).status, 1);
  assert.equal(run(['--out', out2, p1]).status, 1);

  // without --out the result replaces text/story.zh-CN.json: tried on a copy of the project's text + tool + validator
  const proj = path.join(dir, 'proj');
  for (const d of ['text', 'tools', 'src']) fs.mkdirSync(path.join(proj, d), { recursive: true });
  fs.copyFileSync(TEXT_FILE, path.join(proj, 'text', 'story.zh-CN.json'));
  for (const f of TP.sideFiles()) fs.copyFileSync(f, path.join(proj, 'text', path.basename(f))); // the side levels' text (v1.2)
  fs.copyFileSync(TOOL, path.join(proj, 'tools', 'check-text.js'));
  fs.copyFileSync(path.join(SRC, 'textpack.js'), path.join(proj, 'src', 'textpack.js'));
  const inPlace = spawnSync(process.execPath, [path.join(proj, 'tools', 'check-text.js'), '--merge', p1, p2], { encoding: 'utf8', cwd: proj, env: ENV });
  assert.equal(inPlace.status, 0, inPlace.stdout + inPlace.stderr);
  // the main levels go to story.zh-CN.json, a side level's text back to its side-*.json: together, the merged text
  assert.deepEqual(TP.loadBuiltin({ dir: path.join(proj, 'text') }), want);
  const mainOnly = clone(want);
  for (const f of TP.sideFiles()) for (const id of Object.keys(JSON.parse(fs.readFileSync(f, 'utf8')).levels || {})) delete mainOnly.levels[id];
  assert.equal(fs.readFileSync(path.join(proj, 'text', 'story.zh-CN.json'), 'utf8'), TP.stringify(mainOnly));
  const again = spawnSync(process.execPath, [path.join(proj, 'tools', 'check-text.js')], { encoding: 'utf8', cwd: proj, env: ENV });
  assert.equal(again.status, 0, again.stdout);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ v1.1 review fixes: parseLoose (F2, F3, F4, CR-4, DP-7)
// The real answers of three models to the prompt (3 parts each), copied from the prompt tests.
const FIX = path.join(__dirname, 'fixtures', 'textpack');
const ANSWER_SETS = ['first', 'model-a', 'model-b'].map(d => ({
  name: d, parts: [1, 2, 3].map(n => fs.readFileSync(path.join(FIX, d, 'answer-' + n + '.json'), 'utf8')),
}));
const ANSWER_3 = ANSWER_SETS[0].parts[2], ANSWER_2 = ANSWER_SETS[0].parts[1];
// The built-in text of v1.1: the text these answers (and those of prompt test 3) were written from. What was
// measured on them by hand and by the prompt tests' measure.js (lines changed, lines copied) is measured against
// it; v1.2's built-in text is a different rewrite, against which the same answers copy almost nothing.
const V11 = JSON.parse(fs.readFileSync(path.join(FIX, 'story-v1.1.zh-CN.json'), 'utf8'));
const isTruncated = (r, what) => {
  assert.ok(r.error && !r.pack, what + ': an error, no pack');
  assert.equal(r.truncated, true, what + ': reported as cut off: ' + r.error);
  assert.match(r.error, /第 \d+ 行第 \d+ 列/, what);
  assert.match(r.error, /截断/, what);
  assert.ok(r.line >= 1 && r.column >= 1, what);
};

test('F2: several unfenced JSON objects in one text are combined, like fenced blocks; none is dropped', () => {
  const a = part({ prologue: [line('narrator', '第一段改的序章。')] }), b = part({ levels: { 'gate-4': { fact: '第二段改的小知识。' } } });
  // case A: two short objects separated by a blank line
  const r = TP.parseLoose(JSON.stringify(a) + '\n\n' + JSON.stringify(b));
  assert.deepEqual(r.pack, TP.combine(a, b));
  assert.equal(r.pack.prologue[0].text, '第一段改的序章。', 'the first object is kept');
  assert.equal(r.pack.levels['gate-4'].fact, '第二段改的小知识。');
  assert.deepEqual(TP.parseLoose(JSON.stringify(a) + JSON.stringify(b)).pack, TP.combine(a, b), 'with nothing between them');
  assert.deepEqual(TP.parseLoose('第一段：\n' + JSON.stringify(a, null, 2) + '\n第二段：\n' + JSON.stringify(b, null, 2) + '\n完。').pack, TP.combine(a, b), 'with prose between them');
  // later parts win, in order
  const c = part({ levels: { 'gate-4': { fact: '第三段又改了一次。' } } });
  assert.equal(TP.parseLoose([a, b, c].map(x => JSON.stringify(x)).join('\n')).pack.levels['gate-4'].fact, '第三段又改了一次。');
  // one fenced, one not
  assert.deepEqual(TP.parseLoose('```json\n' + JSON.stringify(a) + '\n```\n' + JSON.stringify(b)).pack, TP.combine(a, b));
  // case B: the real three-part answers, unfenced and fenced, give the same pack
  for (const set of ANSWER_SETS) {
    const want = set.parts.map(t => JSON.parse(t)).reduce((x, y) => TP.combine(x, y));
    assert.deepEqual(TP.parseLoose(set.parts.join('\n\n')).pack, want, set.name + ' unfenced');
    assert.deepEqual(TP.parseLoose(set.parts.map(t => '```json\n' + t + '\n```').join('\n\n')).pack, want, set.name + ' fenced');
    assert.deepEqual(TP.parseLoose(set.parts.map((t, i) => '第 ' + (i + 1) + ' 部分：\n' + t).join('\n')).pack, want, set.name + ' with headings');
    assert.equal(TP.validate(TP.parseLoose(set.parts.join('\n\n')).pack, BASE).errors.length, 0, set.name);
    set.parts.forEach((t, i) => assert.deepEqual(TP.parseLoose(t).pack, JSON.parse(t), set.name + ' part ' + (i + 1)));
  }
  // a broken part is an error even when the other parts are fine: nothing is dropped silently
  const broken = TP.parseLoose(JSON.stringify(a) + '\n\n{ "levels": { "gate-4": { "fact": "少了引号 } } }\n');
  assert.ok(broken.error && !broken.pack);
  assert.match(broken.error, /第 2 段 JSON/);
  assert.match(broken.error, /第 3 行第 \d+ 列/);
  const brokenFirst = TP.parseLoose('{ "prologue": [ { "who": "narrator" "text": "漏了逗号。" } ] }\n\n' + JSON.stringify(b));
  assert.ok(brokenFirst.error && !brokenFirst.pack, 'a broken first part is not skipped');
  assert.match(brokenFirst.error, /第 1 行第 \d+ 列.*逗号/);
});

test('F3 / CR-4: prose around the JSON is skipped, braces in it included', () => {
  const a3 = JSON.parse(ANSWER_3);
  // F3: the real answer followed by prose with braces
  assert.deepEqual(TP.parseLoose(ANSWER_3 + '\n说明：每句都是 {who, text}。').pack, a3);
  assert.deepEqual(TP.parseLoose(ANSWER_3 + '说明：每句都是 {who, text}。\n').pack, a3);
  assert.deepEqual(TP.parseLoose('说明：每句都是 {who, text}。\n' + ANSWER_3 + '\n说明：每句都是 {who, text}，共 {3} 处 }{。').pack, a3);
  // CR-4 (a)
  const small = { levels: { 'mos-1': { fact: '新的小知识。' } } };
  assert.deepEqual(TP.parseLoose(JSON.stringify(small) + '\n说明：每句保持 {who, text} 的结构。').pack, small);
  assert.deepEqual(TP.parseLoose(JSON.stringify(small) + '\n\n说明：每句保持 { "who": …, "text": … } 的结构。').pack, small, 'a broken quoted example after the pack');
  assert.deepEqual(TP.parseLoose('每句像 {"who":"delta","text":"好。"} 这样。\n' + JSON.stringify(small) + '\n以上。').pack, small, 'a complete object that is not a pack is ignored');
  // CR-4 (b): a fenced format example, then the real pack in a second block
  const example = '格式示例：\n```json\n{ "who": …, "text": … }\n```\n正文：\n```json\n' + JSON.stringify(small, null, 2) + '\n```\n';
  assert.deepEqual(TP.parseLoose(example).pack, small);
  assert.deepEqual(TP.parseLoose('```json\n{ "who": "delta", "text": "一句示例。" }\n```\n```json\n' + JSON.stringify(small) + '\n```').pack, small, 'a valid example block is not merged into the pack');
  assert.deepEqual(TP.parseLoose('```\n{ 这里不是 JSON }\n```\n```json\n' + JSON.stringify(small) + '\n```\n```\n{ 也不是 }\n```').pack, small);
  // braces inside strings never count
  const tricky = part({ levels: { 'mos-1': { fact: '花括号 } 和 { 还有 \\" 引号 "}{" 都只是文字。'.replace(/"/g, '”') } } });
  assert.deepEqual(TP.parseLoose('前言 {x}\n' + JSON.stringify(tricky) + '\n后记 }').pack, tricky);
  const esc = '{"levels":{"mos-1":{"fact":"引号 \\" 之后还有 } 和 {"}}}';
  assert.deepEqual(TP.parseLoose('看：' + esc + ' 完 }').pack, JSON.parse(esc));
  // when no block is a pack, the report is an error, never a pass
  assert.match(TP.parseLoose('示例：{"who":"delta","text":"好。"} 就这样。').error, /没有找到剧情文本/);
  assert.match(TP.parseLoose('格式示例：\n```json\n{ "who": …, "text": … }\n```\n').error, /第 3 行第 10 列/);
  assert.match(TP.parseLoose('保持 {who, text} 的结构。').error, /第 1 行第 5 列/);
});

// NP-1 / NP-2 (repair round): a part that is broken before the colon of its first key
const BROKEN_HEADS = [
  ['a // comment after {', t => t.replace(/^\{/, '{ // 第 3 段'), /注释/],
  ['a /* */ comment after {', t => t.replace(/^\{/, '{ /* 第 3 段 */'), /注释/],
  ['the first key in “ ”', t => t.replace('"format"', '“format”'), /英文双引号/],
  ["the first key in ' '", t => t.replace('"format"', "'format'"), /英文双引号/],
  ['the first key in 「 」', t => t.replace('"format"', '「format」'), /英文双引号/],
  ['an unquoted first key', t => t.replace('"format"', 'format'), /英文双引号/],
  ['no colon after the first key', t => t.replace(/"format"\s*:/, '"format" '), /冒号/],
  ['a full-width colon after the first key', t => t.replace(/"format"\s*:/, '"format"：'), /冒号/],
];
test('NP-1: a part broken before its first key\'s colon is an error next to complete parts, never dropped', () => {
  const a1 = ANSWER_SETS[0].parts[0];
  for (const set of ANSWER_SETS) {
    for (const [name, breakIt, why] of BROKEN_HEADS) {
      const bad = breakIt(set.parts[2]);
      assert.notEqual(bad, set.parts[2], name + ': the fixture is really changed');
      for (const [layout, text, where] of [
        ['second', set.parts[0] + '\n\n' + bad, /第 2 段 JSON/],
        ['first', bad + '\n\n' + set.parts[0], /JSON 格式有误：/],
        ['middle', set.parts[0] + '\n' + bad + '\n' + set.parts[1], /第 2 段 JSON/],
        ['fenced', '```json\n' + set.parts[0] + '\n```\n\n```json\n' + bad + '\n```', /第 2 个代码块/],
      ]) {
        const r = TP.parseLoose(text), what = set.name + ', ' + name + ', ' + layout;
        assert.ok(r.error && !r.pack, what + ': an error, no pack');
        assert.match(r.error, where, what);
        assert.match(r.error, /第 \d+ 行第 \d+ 列/, what);
        assert.match(r.error, why, what);
        assert.ok(!r.truncated, what);
      }
    }
  }
  assert.ok(a1);
  // the short form from the review: the second object's key has no colon
  const a = part({ prologue: [line('narrator', '第一段改的序章。')] });
  const short = TP.parseLoose(JSON.stringify(a) + '\n\n{"levels" {"gate-4":{"fact":"第二段改的小知识。"}}}');
  assert.ok(short.error && !short.pack);
  assert.match(short.error, /第 2 段 JSON.*第 3 行第 11 列.*冒号/);
  // a later top-level key that is the pack key, after an unknown first key
  for (const bad of ['{"note":"x", "levels" {"gate-4":{"fact":"新。"}}}', '{"note":"x", “levels”: {"gate-4":{"fact":"新。"}}}',
    '{"note":"x", levels: {"gate-4":{"fact":"新。"}}}', '{"note":"x", "levels": {"gate-4":{"fact":"新。"}} "x"}', '{levels: {"gate-4":{"fact":"新。"}}}']) {
    const r = TP.parseLoose(JSON.stringify(a) + '\n' + bad);
    assert.ok(r.error && !r.pack, bad);
    assert.match(r.error, /第 2 段 JSON.*第 2 行第 \d+ 列/, bad);
  }
  // a broken object with a pack key at any depth before its break is a broken pack (RV-2 c): an error
  const small = { levels: { 'mos-1': { fact: '新的小知识。' } } };
  const deep = TP.parseLoose('例子：{"who": "delta", "text": {"levels":{"mos-1":{"fact":"例子里的。"}}} 坏了}\n' + JSON.stringify(small));
  assert.ok(deep.error && !deep.pack, 'a pack key one level down in a broken object');
  // a pack in a second pair of braces is read (RV-2 a): the "{" at the break is a candidate of its own
  assert.equal(TP.parseLoose('{{"levels":{"mos-1":{"fact":"包了两层。"}}}}').pack.levels['mos-1'].fact, '包了两层。');
  assert.equal(TP.parseLoose(JSON.stringify(small) + '\n{{"levels":{"mos-1":{"fact":"包了两层。"}}}}').pack.levels['mos-1'].fact, '包了两层。', 'the wrapped part is not dropped');
  // prose is still prose: bare words without a colon, and words that are not pack keys
  assert.deepEqual(TP.parseLoose('只改了 {levels} 和 {prologue, epilogue}，格式是 {who: 说话人, text: 台词}。\n' + JSON.stringify(small)).pack, small);
});

// ---- round 3 (RV-1, RV-2, RV-3)
// a small seeded generator (mulberry32): the fuzz below is the same on every run
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const timed = (text) => { const t0 = process.hrtime.bigint(); const r = TP.parseLoose(text); return [Number(process.hrtime.bigint() - t0) / 1e6, r]; };
// the best of 3 runs when the first is slow: the machine is shared
const quick = (text, what, limit) => {
  let best = Infinity, r;
  for (let k = 0; k < 3 && best >= limit; k++) { const x = timed(text); best = Math.min(best, x[0]); r = x[1]; }
  assert.ok(best < limit, what + ': parseLoose took ' + best.toFixed(1) + ' ms (limit ' + limit + ' ms)');
  return r;
};

test('RV-1: comments after a "{" never make the parser backtrack; hostile text is read in linear time', () => {
  const a1 = ANSWER_SETS[0].parts[0];
  const cases = [
    ['200 slashes', '{\n  ' + '/'.repeat(200) + ' 第 3 段\n'],
    ['40 slashes', '{\n  ' + '/'.repeat(40) + ' 第 3 段\n'],
    ['200 block comments', '{' + ' /* a */'.repeat(200) + '\n'],
    ['50 lines of // a // b', '{\n' + '// a // b\n'.repeat(50)],
    ['a /* that never closes */ twice', '{ /* a /* b */ /* c\n'],
    ['200 slashes on the first line', '{ ' + '/'.repeat(200) + '\n'],
  ];
  for (const [name, head] of cases) {
    const bad = ANSWER_3.replace(/^\{/, head);
    for (const [layout, text, where] of [['alone', bad, /^JSON 格式有误：/], ['second', a1 + '\n\n' + bad, /第 2 段 JSON/]]) {
      const r = quick(text, name + ', ' + layout, 100);
      assert.ok(r.error && !r.pack, name + ', ' + layout + ': an error');
      assert.match(r.error, where, name);
      assert.match(r.error, /第 \d+ 行第 \d+ 列.*注释/, name);
    }
    // the same head on something that is not a pack, after a complete pack: skipped, quickly
    const small = { levels: { 'mos-1': { fact: '新的小知识。' } } };
    const prose = quick(JSON.stringify(small) + '\n' + head + ' 这只是说明 }', name + ', prose', 100);
    // (a comment that is never closed runs to the end of the text: that one reads as an answer cut off)
    if (/never closes/.test(name)) assert.ok(prose.error && prose.truncated, name); else assert.deepEqual(prose.pack, small, name);
  }
  // text made of many broken starts: linear, or given up on with an error, never a long wait
  const p2 = '{"levels":{"gate-4":{"fact":"新知识。"}}}';
  for (const [name, text] of [['{// x 60,000', '{//'.repeat(60000) + '\n' + p2], ['{/* x 60,000', '{/*'.repeat(60000) + '\n' + p2],
    ["{' x 60,000", "{'".repeat(60000) + '\n' + p2], ['{" x 60,000', '{"'.repeat(60000) + '\n' + p2], ['{ x 60,000', '{ '.repeat(60000) + p2],
    ['200,000 spaces inside', p2 + ' '.repeat(200000) + 'x'], ['{ + 200,000 spaces', '{' + ' '.repeat(200000) + 'x }\n' + p2]]) {
    const r = quick(text, name, 1500);
    assert.ok(r.pack ? r.pack.levels['gate-4'].fact === '新知识。' : /太多|格式有误/.test(r.error), name + ': the pack or an error');
  }
  // validate: a text field made of newlines (the Markdown heading check used to rescan it from every line)
  const t0 = Date.now();
  TP.validate({ levels: { 'mos-1': { fact: '\n'.repeat(100000) + ' 完' } } }, BASE);
  assert.ok(Date.now() - t0 < 1500, 'validate on 100,000 newlines');
  assert.ok(warns({ levels: { 'mos-1': { fact: '第一行\n  ## 标题' } } }).some(w => /标题记号/.test(w.message)), 'the heading check still works');
});

test('RV-1: seeded fuzz over / * { } " \' : , newline, space and letters: every call finishes quickly', () => {
  const rand = rng(20261223);
  const ALPHA = ['/', '*', '{', '}', '"', "'", ':', ',', '\n', ' ', 'a', 'b', 'levels', 'who', '//', '/*', '*/', '“', '”', '：', '[', ']', '\\'];
  const pick = (weights) => { const n = weights.length; return weights[Math.floor(rand() * n)]; };
  let worst = 0, worstText = '';
  const p2 = '{"levels":{"gate-4":{"fact":"新知识。"}}}';
  for (let k = 0; k < 3000; k++) {
    // a few symbols dominate each string, so that long runs of one construct turn up
    const fav = [pick(ALPHA), pick(ALPHA), pick(ALPHA)];
    const len = k % 10 === 0 ? 5000 : 1 + Math.floor(rand() * 600);
    let text = '';
    while (text.length < len) text += rand() < 0.6 ? pick(fav) : pick(ALPHA);
    text = text.slice(0, len);
    if (k % 3 === 0) text = p2 + '\n' + text; else if (k % 3 === 1) text += '\n' + p2;
    let [ms, r] = timed(text);
    if (ms >= 100) { for (let again = 0; again < 2 && ms >= 100; again++) ms = Math.min(ms, timed(text)[0]); }
    if (ms > worst) { worst = ms; worstText = text; }
    assert.ok(ms < 100, 'string ' + k + ' took ' + ms.toFixed(1) + ' ms: ' + JSON.stringify(text.slice(0, 200)));
    assert.ok((r.pack && typeof r.pack === 'object') || (typeof r.error === 'string' && r.error), 'string ' + k + ': a pack or an error');
  }
  assert.ok(worst < 100, 'worst ' + worst.toFixed(1) + ' ms on ' + JSON.stringify(worstText.slice(0, 80)));
});

test('RV-2: a complete part is never dropped: the "{" at a break is scanned as a candidate of its own', () => {
  const p1 = '{"prologue":[{"who":"narrator","text":"一"}]}', p2 = '{"levels":{"gate-4":{"fact":"新知识。"}}}';
  const both = TP.combine(JSON.parse(p1), JSON.parse(p2));
  // (a) the second part in a second pair of braces
  assert.deepEqual(TP.parseLoose(p1 + '\n{' + p2 + '}').pack, both, '(a)');
  assert.deepEqual(TP.parseLoose('{' + p1 + '}\n' + p2).pack, both, '(a), the first part wrapped');
  // (b) an example that lost its "}" right before the part, with and without a trailing comma, in both places
  for (const ex of ['格式提醒：{"who": "阿澈", "text": "台词"\n', '格式提醒：{"who": "阿澈", "text": "台词",\n', '格式提醒：{"who": "阿澈", "text": "台词" ']) {
    assert.deepEqual(TP.parseLoose(p1 + ex + p2).pack, both, '(b) ' + ex);
    assert.deepEqual(TP.parseLoose(ex + p2).pack, JSON.parse(p2), '(b) alone ' + ex);
    assert.deepEqual(TP.parseLoose(ex + p1 + '\n' + p2).pack, both, '(b) first ' + ex);
  }
  // (c) a broken wrapper with the pack key one level down: an error with part, line and column
  const c = TP.parseLoose(p1 + '\n{"data": {"levels": {"gate-4":{"fact":"新知识。"}},,}}');
  assert.ok(c.error && !c.pack, '(c)');
  assert.match(c.error, /第 2 段 JSON.*第 2 行第 48 列/);
  assert.deepEqual([c.line, c.column], [2, 48]);
  // the same wrapper when it is sound JSON: the pack inside would be lost, so it is an error too
  for (const text of [p1 + '\n{"data": ' + p2 + '}', p1 + '\n{"parts": [' + p2 + ']}']) {
    const w = TP.parseLoose(text);
    assert.ok(w.error && !w.pack, text);
    assert.match(w.error, /第 2 段 JSON.*第 2 行第 1 列.*包在了 "(data|parts)" 里面/);
  }
  assert.match(TP.parseLoose('{"data": ' + p2 + '}').error, /第 1 行第 1 列.*包在了 "data" 里面/, 'alone, as one JSON value');
  assert.match(TP.parseLoose(p1 + '\n{"a": {"b": ' + p2 + '}}').error, /第 2 段 JSON.*包在了 "a" 里面/, 'two levels down');
  // a pack key after an unknown first key and a break: what is left of the pack is not skipped
  for (const bad of ['{"foo": 1,, "levels": {"gate-4":{"fact":"新知识。"}}}', '{"foo": 1,, "prologue": [{"who":"narrator","text":"二"}]}',
    '{"foo": 1 "x", "tiers": {"mos": {"blurb": "新的简介。"}}}']) {
    const r = TP.parseLoose(p1 + '\n' + bad);
    assert.ok(r.error && !r.pack, bad);
    assert.match(r.error, /第 2 段 JSON.*第 2 行第 1[01] 列/, bad);
  }
  // a piece of a pack with no "{" before it
  const frag = TP.parseLoose(p1 + '\n我改了 "levels": {"gate-4":{"fact":"新知识。"}}');
  assert.match(frag.error, /第 2 段 JSON.*第 2 行第 5 列.*"levels" 这一段不在一个完整的 \{ \} 里面/);
  // but a sentence that only names the shape is prose
  assert.deepEqual(TP.parseLoose(p1 + '\n' + p2 + '\n说明：我只动了 "levels": {...} 和 "prologue": [ {…} ] 两处。').pack, both);
  // a complete pack under a heading that ends in a colon is still a pack
  assert.deepEqual(TP.parseLoose('第 1 段 prologue：' + p1 + '\n第 2 段 levels: ' + p2).pack, both);
  // the real answers: every layout above with real parts
  for (const set of ANSWER_SETS) {
    const want = set.parts.map(t => JSON.parse(t)).reduce((x, y) => TP.combine(x, y));
    assert.deepEqual(TP.parseLoose(set.parts[0] + '\n{' + set.parts[1] + '}\n' + set.parts[2]).pack, want, set.name + ' (a)');
    assert.deepEqual(TP.parseLoose(set.parts[0] + '\n每句写成 {"who": "delta", "text": "台词"\n' + set.parts[1] + '\n' + set.parts[2]).pack, want, set.name + ' (b)');
  }
});

test('repair round, NP-B and NP-C: an example or a quotation that only names a pack key does not block the import', () => {
  const p2 = '{"levels":{"gate-4":{"fact":"新知识。"}}}', want = JSON.parse(p2);
  // NP-B: a sound example with a pack-key name somewhere inside is an example, not a wrapper
  for (const ex of ['{"who":"x","text":"y","meta":{"levels":3}}', '{"who":"x","text":"y","meta":{"version":2}}', '{"info":{"lang":"zh-CN"}}', '{"a":[{"format":"x"}]}',
    '{"meta":{"prologue":"序章"}}', '{"meta":{"levels":["mos-1","mos-2"]}}', '{"meta":{"game":"SPICE"}}']) {
    assert.deepEqual(TP.parseLoose(ex + '\n' + p2).pack, want, ex);
    assert.deepEqual(TP.parseLoose(p2 + '\n' + ex).pack, want, 'after: ' + ex);
    assert.match(TP.parseLoose('例子：' + ex).error, /没有找到剧情文本/, 'alone: ' + ex);
  }
  // a wrapper is still an error: a content key with a value of its type, or two pack keys, at any depth
  for (const wr of ['{"data":{"levels":{}}}', '{"data":{"prologue":[]}}', '{"data":{"tiers":{"mos":{"blurb":"新"}}}}', '{"data":{"format":"spice-story-text","version":1}}',
    '{"a":{"b":[{"epilogue":[{"who":"narrator","text":"完"}]}]}}', '{"data":{"characters":{}}}', '{"data":{"game":{"title":"新"}}}']) {
    for (const text of [wr, p2 + '\n' + wr, wr + '\n' + p2]) {
      const r = TP.parseLoose(text);
      assert.ok(r.error && !r.pack, text);
      assert.match(r.error, /包在了 "(data|a)" 里面/, text);
    }
  }
  // NP-C: a short, complete value quoted in a sentence that goes on after it is prose
  for (const prose of ['每句写成 "prologue": [ {"who":"delta","text":"好"} ] 。', '我保留了 "tiers": {"mos": {"name": "x"}} 没动。', '像 {who, text} 这样；格式是 "levels": {"gate-4": {"fact": "…"}} 这种。',
    '“levels”: {"mos-1": {}} 是例子', '例如 levels: {"mos-1": {}}（只是例子）']) {
    assert.deepEqual(TP.parseLoose(prose + '\n' + p2).pack, want, prose);
    assert.deepEqual(TP.parseLoose(p2 + '\n' + prose).pack, want, 'after: ' + prose);
  }
  // but a piece of JSON is not: at the end of its line, before a comma or a bracket, over several lines,
  // long, or after a broken "{" that a key was read in
  const long = JSON.stringify({ 'gate-5': { fact: '很长的小知识。'.repeat(40) } });
  for (const bad of ['我改了 "levels": {"gate-5":{"fact":"新知识。"}}', '"tiers": {"mos": {"blurb": "新的简介。"}}, "prologue": []}', '"tiers": {"mos": {"blurb": "新的简介。"}}}',
    '"prologue": [ {"who":"delta","text":"好"},\n {"who":"delta","text":"好"} ] 。', '"prologue": [ {"who":"delta","text":"好"}, {"who":"delta","text":"好"} ] 。',
    '"levels": {\n"gate-5":{"fact":"新知识。"}} 没动。', '"levels": ' + long + ' 没动。', '{"foo": 1,, "tiers": {"mos": {"blurb": "新的简介。"}} 没动}']) {
    const r = TP.parseLoose(p2 + '\n' + bad);
    assert.ok(r.error && !r.pack, bad);
    assert.match(r.error, /第 2 段 JSON.*第 \d+ 行第 \d+ 列/, bad);
  }
});

// ------------------------------------------------------------------ round 4, T-1 (NV-1)
test('round 4, T-1 (NV-1): a damaged part with prose after it is an error, not a quotation', () => {
  const p2 = '{"levels":{"gate-4":{"fact":"新知识。"}}}', want = JSON.parse(p2);
  const G1 = '"levels": {"gate-1": {"fact": "新知识。"}}';
  const both = (t) => [p2 + '\n' + t, t + '\n' + p2, p2 + ' ' + t];
  const fails = (t, re) => both(t).concat(t).forEach((text) => { const r = TP.parseLoose(text); assert.ok(r.error && !r.pack, 'should not pass: ' + text); if (re) assert.match(r.error, re, text); });
  const passes = (t) => both(t).forEach((text) => assert.deepEqual(TP.parseLoose(text).pack, want, text));
  // the re-verifier's texts: what is left of a pack that lost its "{", with a sentence after it
  for (const t of ['"levels": {"gate-5":{"fact":"新知识。"}} 这是第二段', '"levels": {"gate-5":{"fact":"新知识。"}} 这是第二段。', G1 + ' 没动。', G1 + '（其余不变）',
    '"tiers": {"mos": {"blurb": "新的简介。"}} 好', '"prologue": [ {"who":"delta","text":"新的一句。"} ] 。']) fails(t, /"(levels|tiers|prologue)" 这一段不在一个完整的 \{ \} 里面/);
  assert.match(TP.parseLoose(p2 + '\n"levels": {"gate-5":{"fact":"新知识。"}} 这是第二段').error, /^JSON 格式有误（第 2 段 JSON）：第 2 行第 1 列，"levels" 这一段不在一个完整的 \{ \} 里面/);
  // after a "{" whose first key cannot be read (no key is read in it), closed or not, on the same line
  for (const t of ['{"version: 1, ' + G1 + ' 没动。', '{"version: 1, ' + G1 + '} 没动。', '{"tiers: {"mos": {"name": "新"}}, ' + G1 + ' 好', '{"tiers: {"mos": {"name": "新"}}, ' + G1 + '} 好',
    '{"prologue: [{"who": "delta", "text": "好"}], ' + G1 + '（其余不变）', '{ 说明 ' + G1 + ' 没动。', '{x ' + G1 + ' 没动。', '{xlevels": {"gate-2": {"fact": "新知识。"}}, "tiers": {"mos": {"name": ""}} 好', '{ {who, text} 说明 ' + G1 + ' 没动。']) fails(t, /第 \d+ 行第 \d+ 列/);
  // a "{" left open on an earlier line: the sentence form does not help
  for (const t of ['{\n  说明 ' + G1 + ' 说明\n}', '{\n  我保留了 ' + G1 + ' 没动。']) fails(t, /第 \d+ 行第 \d+ 列/);
  // no sentence before it on its line, or one letter, or JSON before it; no sentence after it
  for (const t of ['x ' + G1 + ' 没动。', '1' + G1 + ' 没动。', '。' + G1 + ' 没动。', '"version": 1, ' + G1 + ' 没动。', ': 1, ' + G1 + ' 没动。',
    '我改了 ' + G1 + ' "x"', '我改了 ' + G1 + ' 1', '我改了 ' + G1 + ' {', '我改了 ' + G1 + 'x', '"levels": {}"gate-1": {"fact": "新知识。"}} 好', '"levels":{"a":1} {"gate-1": {"fact": "新知识。"}}} 好',
    '"tiers": {}mos": {"name": "新"}} 好', '"levels": {"gat-1": {"fact": "新知识。"}} 没动。', '"levels": {"gate-1": {"fct": "新知识。"}} 没动。',
    '像 {who, text} 这样；我改了 "levels": {"gate-5": {"fact": "小知识"}} 这种。']) fails(t);
  // NP-C still holds. A sentence that starts before the quotation, with nothing of JSON before it on the line:
  for (const t of ['我保留了 "tiers": {"mos": {"name": "x"}} 没动。', '每句写成 "prologue": [ {"who":"delta","text":"好"} ] 。', '例如 "levels": {"gate-1": {"fact": "小知识"}} 这种。',
    '我保留了 "tiers": {"mos": {"name": "x"}} 没动。 每句写成 "prologue": [ {"who":"delta","text":"好"} ] 。', '格式是这样的：我保留了 "tiers": {"mos": {"name": "x"}}，别的也没动。']) passes(t);
  // or a value that loses nothing when skipped: a complete pack of the text holds the same text at the same
  // place, or it holds no words
  for (const t of ['"levels": {"gate-4": {"fact": "新知识。"}} 没动。', '像 {who, text} 这样；格式是 "levels": {"gate-4": {"fact": "新知识。"}} 这种。', '“levels”: {"gate-5": {"fact": "…"}} 是例子',
    '"levels": {"mos-1": {}} 是例子', '"prologue": [ {"who":"delta","text":"……"} ] 。', '例如 levels: {"mos-1": {}}（只是例子）', '- "levels": {"gate-4": {"fact": "新知识。"}}（没动）']) passes(t);
  // the pack that holds the text may come later
  assert.deepEqual(TP.parseLoose('"levels": {"gate-5": {"fact": "新的。"}} 没动。\n' + p2 + '\n{"levels":{"gate-5":{"fact":"新的。"}}}').pack, { levels: { 'gate-4': { fact: '新知识。' }, 'gate-5': { fact: '新的。' } } });
  // repair round, NEW-1: another text at a place a pack fills is not covered by it: without the damage it
  // would have replaced the pack's text
  for (const t of ['"levels": {"gate-4":{"fact":"完全不同的另一条知识。"}} 这是第二段', '"levels": {"gate-4": {"fact": "更正后的知识。"}} 请用这一条', '"levels": {"gate-4": {"fact": "旧知识。"}} 没动。',
    '- "levels": {"gate-4": {"fact": "新知识"}} 好']) fails(t, /"levels" 这一段不在一个完整的 \{ \} 里面/);
  assert.ok(TP.parseLoose('{"prologue":[{"who":"delta","text":"一"}]}\n"prologue": [{"who":"delta","text":"一"},{"who":"delta","text":"全新的第二句"}] 好').error, 'a longer array at the same place');
  assert.deepEqual(TP.parseLoose('{"prologue":[{"who":"delta","text":"一"}]}\n"prologue": [{"who":"delta","text":"一"}] 好').pack, { prologue: [{ who: 'delta', text: '一' }] });
  assert.ok(TP.parseLoose('"levels": {"gate-5": {"fact": "旧"}} 没动。\n' + p2 + '\n{"levels":{"gate-5":{"fact":"新的。"}}}').error, 'the later pack holds another text');
  // a covered value is still an error when the rest of a damaged piece of JSON stands around it on its line
  for (const t of ['"_part": "2/3", "levels": {"gate-4": {"fact": "新知识。"}} 没动。', '{"prologuho": "delta", "text": "新的一句"}, "levels": {"gate-4": {"fact": "新知识。"}} 没动。',
    '"levels": {"gate-4": {"fact": "新知识。"}}：} 没动。', '我改了 "levels": {"gate-4": {"fact": "新知识。"}}改了 }（其余不变）', '我改了 "levels": {"gate-1": {"fact": "新知识。"}} 没动 ] 。']) fails(t);
  // repair round, NEW-2: the usual ways to quote JSON in a sentence are prose: inline code, bold, an ASCII
  // colon or comma in the sentence, a word in Chinese quotes
  const NPC = '"tiers": {"mos": {"name": "x"}}';
  for (const t of ['我保留了 `' + NPC + '` 没动。', '我保留了 **' + NPC + '** 没动。', '说明: 我保留了 ' + NPC + ' 没动。', 'OK, 我保留了 ' + NPC + ' 没动。', '我把“名称”保留为 ' + NPC + ' 没动。',
    '我把「名称」保留为 ' + NPC + ' 没动。', '**注意**：我保留了 ' + NPC + ' 没动。', '- 我保留了 ' + NPC + ' 没动，像 {who, text} 那样。']) passes(t);
  // … but not what is left of JSON: a key in Chinese quotes, a colon or comma that a value follows
  for (const t of ['“version”: 1, ' + NPC + ' 没动。', 'ersion: 1, ' + NPC + ' 没动。', '说明: ' + NPC + ' 没动。', '改了“名称”: ' + NPC + ' 没动。', 'note: abc, ' + NPC + ' 没动。']) fails(t);
  // a "{" inside a text of the pack before it on the line is not an open "{"
  assert.deepEqual(TP.parseLoose('{"levels":{"gate-4":{"fact":"用 { 开头。"}}} 我保留了 ' + NPC + ' 没动。').pack, { levels: { 'gate-4': { fact: '用 { 开头。' } } });
  // one field of the quoted value is in no pack: an error, though the other one is
  fails('"levels": {"gate-4": {"fact": "旧知识。", "brief": "新题面。"}} 没动。');
  // (the other field's text equals the pack's here)
  fails('"levels": {"gate-4": {"fact": "新知识。", "brief": "新题面。"}} 没动。');
  assert.deepEqual(TP.contentPaths({ levels: { 'gate-1': { fact: '好', brief: '…', keep: ['x'], before: [{ who: 'delta', text: '好' }], after: [{ who: 'delta', text: '……' }] } }, prologue: [], tiers: { mos: { name: 'x' } } }),
    ['levels.gate-1.fact', 'levels.gate-1.before', 'tiers.mos.name']);
});

test('round 4, T-1 (NV-1): seeded property check: a damaged part that still holds its "levels" value is never dropped silently', () => {
  // the re-verifier's differential fuzz (mut2.js) without the old build: 1 to 3 damages to a small pack next to a good one
  const rand = rng(4242);
  const pick = a => a[Math.floor(rand() * a.length)];
  const Q = '{"levels":{"gate-4":{"fact":"新知识。"}}}';
  const PS = ['{"version": 1, "levels": {"gate-1": {"fact": "新知识。"}}}', '{"levels": {"gate-1": {"fact": "新知识。"}}}', '{"levels": {"gate-1": {"fact": "新知识。"}}, "tiers": {"mos": {"name": "新"}}}',
    '{"tiers": {"mos": {"name": "新"}}, "levels": {"gate-1": {"fact": "新知识。"}}}', '{"prologue": [{"who": "delta", "text": "好"}], "levels": {"gate-1": {"fact": "新知识。"}}}',
    '{"levels": {"gate-1": {"fact": "新知识。"}}, "prologue": [{"who": "delta", "text": "好"}]}', '{\n  "levels": {"gate-1": {"fact": "新知识。"}}\n}',
    '{\n  "version": 1,\n  "levels": {"gate-1": {"fact": "新知识。"}},\n  "tiers": {"mos": {"name": "新"}}\n}', '{\n  "version": 1,\n  "tiers": {"mos": {"name": "新"}},\n  "levels": {"gate-1": {"fact": "新知识。"}}\n}'];
  const INS = ['{', '}', ',', '"', ':', '[', ']', ' ', '\n', '，', '：', '“', '//', '/*', 'x', '{"a":1}', '。', ' 说明 ', '...', '…', '{,', '{ x ', '1'];
  const TAIL = ['', '\n', ' 没动。', '\n说明：改了一关。', ' 好', '（其余不变）', ' "x"', ' 1', ' {'];
  // delete the first "{" and the last "}" in half of the texts: the damage NV-1 needs
  const mutate = (p) => {
    if (rand() < 0.5) { p = p.replace('{', pick(['', '', ' ', 'x', '{"', '{"x'])); if (rand() < 0.7) p = p.slice(0, p.lastIndexOf('}')) + p.slice(p.lastIndexOf('}') + 1); }
    for (let k = Math.floor(rand() * 3); k > 0; k--) {
      const i = Math.floor(rand() * (p.length + 1)), m = rand();
      if (m < 0.35) p = p.slice(0, i) + p.slice(i + 1);
      else if (m < 0.7) p = p.slice(0, i) + pick(INS) + p.slice(i);
      else if (m < 0.85) p = p.slice(0, i) + pick(INS) + p.slice(i + 1);
      else p = p.slice(0, i) + p.slice(i + Math.floor(rand() * 12));
    }
    return p;
  };
  const INTACT = /"levels"\s*:\s*\{"gate-1"\s*:\s*\{"fact"\s*:\s*"新知识。"\}\}/;
  // the one form that stays prose: words, then the value, then words, with nothing of JSON before it on its line
  const SENTENCE = /(?:^|\n|\})[^{}[\]"'“”‘’「」:,\n]*[\p{L}\p{N}][^{}[\]"'“”‘’「」:,\n]*[\p{L}\p{N}][^{}[\]"'“”‘’「」:,\nA-Za-z0-9_]*"levels"\s*:\s*\{"gate-1"\s*:\s*\{"fact"\s*:\s*"新知识。"\}\}[ \t]*[\p{L}。，、；：！？…（—]/u;
  let passes = 0, errors = 0, intact = 0, prose = 0;
  for (let k = 0; k < 40000; k++) {
    const m = mutate(pick(PS));
    const text = rand() < 0.5 ? Q + '\n' + m + pick(TAIL) : pick(['', '说明：\n']) + m + pick(TAIL) + '\n' + Q;
    const r = TP.parseLoose(text);
    if (r.error) { errors++; continue; }
    passes++;
    if (!INTACT.test(m)) continue;
    intact++;
    if (r.pack.levels && r.pack.levels['gate-1']) continue;
    assert.match(text, SENTENCE, 'gate-1 was dropped without an error from ' + JSON.stringify(text));
    prose++;
  }
  assert.ok(passes > 2000 && errors > 20000 && intact > 500, 'both outcomes are exercised: ' + passes + ' passes (' + intact + ' with the value intact), ' + errors + ' errors');
  assert.ok(prose <= 5, prose + ' texts passed as a sentence');
});

test('repair round, NEW-1: seeded property check: a damaged part next to a pack that fills the same place is not dropped silently', () => {
  // the verifier's fuzz: other keys, sentence leads and tails, and a good pack that may fill the place of the
  // damaged part with another text. MARK is the text of the damaged part.
  const rand = rng(20261223);
  const pick = a => a[Math.floor(rand() * a.length)];
  const GOOD = ['{"levels":{"gate-4":{"fact":"旧知识。"}}}', '{"tiers":{"gate":{"intro":"旧"}}}', '{"prologue":[{"who":"delta","text":"旧"}]}', '{"levels":{"gate-2":{"fact":"旧知识。"}},"tiers":{"mos":{"name":"旧"}}}'];
  const SRC = ['{"levels": {"gate-2": {"fact": "MARK。"}}}', '{"version": 1, "levels": {"mos-3": {"brief": "MARK"}}}', '{"_part": "2/3", "tiers": {"mos": {"name": "MARK"}}}', '{"epilogue": [{"who": "delta", "text": "MARK"}]}',
    '{"prologue": [{"who": "delta", "text": "MARK"}], "tiers": {"gate": {"intro": "旧"}}}', '{"tiers": {"gate": {"intro": "旧"}}, "levels": {"gate-4": {"fact": "MARK"}}}',
    '{"characters": {"delta": {"name": "MARK"}}, "levels": {"gate-2": {"fact": "MARK"}}}', '{"levels": {"gate-2": {"pre": [{"who": "delta", "text": "MARK"}], "fact": "MARK"}}}'];
  const INS = ['{', '}', ',', '"', ':', '[', ']', ' ', '\n', '\r\n', '\t', '，', '：', '“', '”', '//', 'x', '。', ' 说明 ', '第二段 ', '改了 ', '...', '…', '- ', '2. ', '```', '`', '(', '（', '好的', 'ok '];
  const TAIL = ['', '\n', ' 没动。', ' 好', '（其余不变）', '。', ' 这是第二段', '，其余照旧', ' unchanged', ' …', '；', '\r\n以上。', ' -- 完', ' 等等'];
  const HEAD = ['', '说明：\n', '第二段 ', '我改了 ', '如下 ', '- ', '```json\n', '注 '];
  const mutate = (p) => {
    for (let k = 1 + Math.floor(rand() * 3); k > 0; k--) {
      const i = Math.floor(rand() * (p.length + 1)), m = rand();
      if (m < 0.4) p = p.slice(0, i) + p.slice(i + 1);
      else if (m < 0.75) p = p.slice(0, i) + pick(INS) + p.slice(i);
      else if (m < 0.88) p = p.slice(0, i) + pick(INS) + p.slice(i + 1);
      else p = p.slice(0, i) + p.slice(i + Math.floor(rand() * 14));
    }
    return p;
  };
  // (the key and its value are whole: a damage to the key itself was prose before NP-C as well)
  const INTACT = ['"levels": {"gate-2": {"fact": "MARK。"}}', '"levels": {"mos-3": {"brief": "MARK"}}', '"tiers": {"mos": {"name": "MARK"}}', '"epilogue": [{"who": "delta", "text": "MARK"}]',
    '"prologue": [{"who": "delta", "text": "MARK"}]', '"levels": {"gate-4": {"fact": "MARK"}}', '"levels": {"gate-2": {"fact": "MARK"}}', '"levels": {"gate-2": {"pre": [{"who": "delta", "text": "MARK"}], "fact": "MARK"}}'];
  // the one form that stays prose: a line that starts with two letters or more and no quote, bracket or
  // brace, then the key, its complete value with MARK in it, and the sentence goes on
  const SENTENCE = /(?:^|\n)[^{}[\]"'“”‘’「」\n]*[\p{L}\p{N}][^{}[\]"'“”‘’「」\n]*[\p{L}\p{N}][^{}[\]"'“”‘’「」\n]*"(?:levels|tiers|prologue|epilogue|characters)"\s*:[^\n]*MARK[^\n]*[}\]][ \t`*]*[\p{L}。，、；：！？…（—]/u;
  let passes = 0, errors = 0, held = 0, prose = 0;
  for (let k = 0; k < 40000; k++) {
    const src = pick(SRC), m = mutate(src);
    if (m === src) continue;
    const g = pick(GOOD), part = (rand() < 0.35 ? pick(HEAD) : '') + m + pick(TAIL);
    const text = rand() < 0.5 ? g + '\n' + part : part + '\n' + g;
    const r = TP.parseLoose(text);
    if (r.error) { errors++; continue; }
    passes++;
    if (!INTACT.some((v) => m.indexOf(v) >= 0)) continue;
    held++;
    if (JSON.stringify(r.pack).indexOf('MARK') >= 0) continue;
    // (a part that is still a complete pack is imported; the pack after it may replace its text)
    const own = TP.parseLoose(m).pack;
    if (own && JSON.stringify(own).indexOf('MARK') >= 0) continue;
    assert.match(text, SENTENCE, 'the text of a damaged part was dropped without an error from ' + JSON.stringify(text));
    prose++;
  }
  assert.ok(passes > 1000 && errors > 20000 && held > 500, 'both outcomes are exercised: ' + passes + ' passes (' + held + ' with the key and its value whole), ' + errors + ' errors');
  assert.ok(prose <= 5, prose + ' texts passed as a sentence');
});

test('RV-2: seeded property check: when a text passes, every complete pack in it is in the result', () => {
  const rand = rng(7);
  const pick = a => a[Math.floor(rand() * a.length)];
  const ids = ['mos-1', 'mos-2', 'mos-3', 'gate-1', 'gate-2', 'gate-4', 'add-1', 'add-2'];
  // what stands before, between and after the packs: braces, broken and whole examples, wrappers, quotes, fences
  const NOISE = ['{', '}', '{ ', '{"who": "阿澈", "text": "台词"', '{"who": "阿澈", "text": "台词",', '{who, text}', '说明：', '\n', '\n\n', ' ', '```json\n', '\n```\n',
    '{"levels"}', '{"note": 1', '{"a": {', '[', ']', ',', '{"example": {"x": 1}}', '{"who":"delta","text":"好。"}', '// 注\n', '/* 注 */', '我只改了 {"levels"} 这一部分。',
    '{ "who": …, "text": … }', '{"data":', '"x":', '：', '{"foo": 1,,', '"', "'", '{"a": "', '\\', '“', '{{', '}}', '{"levels": 1,, ', ':', '{"x":[', '"levels"'];
  let passes = 0, errors = 0;
  for (let k = 0; k < 12000; k++) {
    const used = [], segs = [];
    for (let i = 1 + Math.floor(rand() * 3); i > 0; i--) {
      for (let j = Math.floor(rand() * 3); j > 0; j--) segs.push(pick(NOISE));
      const id = pick(ids.filter(x => !used.includes(x)));
      used.push(id);
      segs.push(JSON.stringify({ levels: { [id]: { fact: '新' + id } } }));
    }
    for (let j = Math.floor(rand() * 3); j > 0; j--) segs.push(pick(NOISE));
    const text = segs.join(''), r = TP.parseLoose(text);
    if (r.error) { errors++; assert.ok(!r.pack, text); continue; }
    passes++;
    const missing = used.filter(id => !(r.pack.levels && r.pack.levels[id] && r.pack.levels[id].fact === '新' + id));
    assert.deepEqual(missing, [], 'a pack was dropped from ' + JSON.stringify(text));
  }
  assert.ok(passes > 4000 && errors > 1000, 'both outcomes are exercised: ' + passes + ' passes, ' + errors + ' errors');
});

test('RV-3: a quoted pack key in a sentence is prose; a part that breaks in its first line says what to do', () => {
  const p2 = '{"levels":{"gate-4":{"fact":"新知识。"}}}', want = JSON.parse(p2);
  for (const prose of ['说明：我只改了 {"levels"} 这一部分。', '我只改了 {"levels"} 和 {"prologue"}，别的没动。', '例子：{"who": “levels”}', '只动了 { "levels" } 。',
    '格式 {“levels”} 不变', "键是 {'levels'}。", '只改了 {levels} 和 {who, text}、{ "who", "text" }']) {
    assert.deepEqual(TP.parseLoose(p2 + '\n' + prose).pack, want, prose);
    assert.deepEqual(TP.parseLoose(prose + '\n' + p2).pack, want, 'before: ' + prose);
  }
  // a quoted name followed by a colon (half or full width), a {, a [ or a quote is still a broken pack
  for (const bad of ['{"levels" {"gate-4":{"fact":"新。"}}}', '{"levels"： {"gate-4":{"fact":"新。"}}}', '{“levels”: {"gate-4":{"fact":"新。"}}}', '{"prologue" [{"who":"narrator","text":"新。"}]}',
    '{"format" "spice-story-text"}', "{'levels': 1}", '{「levels」：1}', '{levels: 只改了一关}', '{"note":"x", "levels" {"gate-4":{"fact":"新。"}}}']) {
    const r = TP.parseLoose(p2 + '\n' + bad);
    assert.ok(r.error && !r.pack, bad);
    assert.match(r.error, /第 2 段 JSON.*第 2 行第 \d+ 列/, bad);
    assert.ok(r.error.endsWith('如果这只是说明文字，请删掉它再检查。'), bad + ': ' + r.error);
  }
  // text that ends in the start of a part is cut off, and gets the same sentence
  for (const end of ['{“台词', '{ // 完', '{ "lev']) {
    const r = TP.parseLoose(p2 + '\n' + end);
    assert.ok(r.error && r.truncated, end);
    assert.ok(r.error.endsWith('如果这只是说明文字，请删掉它再检查。'), end);
  }
  // a part that breaks further down does not get it
  const far = TP.parseLoose(ANSWER_SETS[0].parts[0] + '\n' + ANSWER_3.replace('"format"', '“format”'));
  assert.ok(far.error && !/说明文字/.test(far.error), far.error);
  assert.ok(!/说明文字/.test(TP.parseLoose(ANSWER_3.slice(0, 3000)).error), 'a long cut-off part');
  // repair round, NP-E: a part that is a pack for certain does not get it either, even when it breaks in its
  // first line: a compact pack on one line, a pack with a comment before its first key, a part cut off
  // right after a pack key
  for (const [bad, what] of [['{"levels":{"gate-4":{"fact":"新。",}}}', /\} 前面多了一个逗号。$/], ['{"levels":{"gate-4":{"fact":"新。"}},}', /\} 前面多了一个逗号。$/],
    ['{"prologue":[{"who":"narrator","text":"新。"},]}', /\] 前面多了一个逗号。$/], ['{"levels":{"gate-4":{"fact":"新。"} "x":1}}', /漏了逗号.*）。$/],
    ['{ // 第 2 段\n  "levels": {"gate-4":{"fact":"新。"}}}', /注释.*请删掉。$/], ['{ /* 第 2 段 */ "levels": {"gate-4":{"fact":"新。"}}}', /注释.*请删掉。$/],
    ['{"levels"', /重新输出」。$/], ['{"levels": {"gate-4": {"fact": "新', /重新输出」。$/], ['{"levels":', /重新输出」。$/]]) {
    for (const text of [bad, p2.replace('gate-4', 'gate-5') + '\n' + bad]) {
      const r = TP.parseLoose(text);
      assert.ok(r.error && !r.pack, text);
      assert.match(r.error, what, text);
      assert.ok(!/说明文字/.test(r.error), text + ': ' + r.error);
    }
  }
});

test('NP-2: one pack broken before its first key\'s colon reports the line and column, not 没有找到剧情文本', () => {
  for (const set of ANSWER_SETS) {
    for (const [name, breakIt, why] of BROKEN_HEADS) {
      const r = TP.parseLoose(breakIt(set.parts[2])), what = set.name + ', ' + name;
      assert.ok(r.error && !r.pack, what);
      assert.match(r.error, /^JSON 格式有误：第 [12] 行第 \d+ 列/, what + ': ' + r.error);
      assert.match(r.error, why, what);
      assert.ok(r.line >= 1 && r.column >= 1, what);
    }
  }
  const lead = TP.parseLoose(ANSWER_3.replace('"format"', '“format”'));
  assert.equal(lead.error, 'JSON 格式有误：第 2 行第 3 列，这里应该是一个用英文双引号 " 括起来的键，却是「“」。', 'the same message as before the rewrite');
  // an object that is not a pack and broken at its first key, with complete objects inside: still a position
  assert.match(TP.parseLoose('{ // 例子\n "who": "delta", "more": {"a": 1} }').error, /^JSON 格式有误：第 1 行第 3 列.*注释/);
  // a broken head must not turn a cut-off answer into anything but an error either
  for (const [name, breakIt] of BROKEN_HEADS) {
    const bad = breakIt(ANSWER_3);
    // (an unquoted key cut before its colon, "{ form", reads like prose such as "{who": the one cut left out)
    const cuts = []; for (let n = 1; n < bad.length; n += n < 40 ? 1 : 7) cuts.push(n);
    for (const n of cuts) {
      if (/^\{\s*[A-Za-z]+\s*$/.test(bad.slice(0, n))) continue;
      assert.ok(TP.parseLoose(ANSWER_SETS[0].parts[0] + '\n' + bad.slice(0, n)).error, name + ' cut at ' + n);
    }
  }
});

test('F4 / DP-7: a cut-off answer is reported as cut off, never read from one of its inner objects', () => {
  // F4: the first 3000 characters of a real answer
  const r = TP.parseLoose(ANSWER_2.slice(0, 3000));
  isTruncated(r, 'answer-2 cut at 3000');
  assert.equal(r.line, ANSWER_2.slice(0, 3000).split('\n').length, 'the error points at the last line');
  assert.match(r.error, /请从这一段的开头重新输出/);
  // DP-7: only the outer closing brace is missing
  const dp7 = TP.parseLoose('{ "levels": { "mos-1": { "before": [ { "who": "delta", "text": "少了个括号" } ] } }');
  isTruncated(dp7, 'DP-7');
  assert.match(dp7.error, /第 1 行第 79 列.*缺少 \}/);
  // … also with prose in front, in a fence, and when a complete part comes first
  isTruncated(TP.parseLoose('好的：\n```json\n{ "levels": { "mos-1": { "fact": "没写完'), 'fenced and cut');
  isTruncated(TP.parseLoose('保持 {who, text} 的结构。\n{ "prologue": [ { "who": "narrator", "text": "好。" }'), 'prose, then cut');
  const two = TP.parseLoose(JSON.stringify(mos1()) + '\n\n{ "levels": { "mos-2": { "fact": "第二段没写');
  isTruncated(two, 'second part cut');
  assert.match(two.error, /第 2 段 JSON/);
  // every way the text can end inside a value
  for (const cut of ['{', '{ ', '{ "', '{ "lev', '{ "levels"', '{ "levels":', '{ "levels": {', '{ "version": 1', '{ "version": 1,', '{ "version": -',
    '{ "version": 1.', '{ "version": 1e', '{ "a": tr', '{ "a": fals', '{ "a": nul', '{ "a": "x\\', '{ "a": "x\\u00', '{ "a": [', '{ "a": [1,', '{ "a": [{']) {
    isTruncated(TP.parseLoose(cut), JSON.stringify(cut));
    isTruncated(TP.parseLoose('说明\n' + cut), 'prose + ' + JSON.stringify(cut));
  }
  // a complete word followed by something else is an ordinary error, not a cut
  assert.equal(TP.parseLoose('{ "a": tru }').truncated, undefined);
  assert.equal(TP.parseLoose('{ "a": 1,\n}').truncated, undefined);
  // very deep nesting is an error, not a crash
  assert.ok(TP.parseLoose('{"a":'.repeat(5000) + '1' + '}'.repeat(4999)).error);
  assert.ok(TP.parseLoose('前言 ' + '{"a":['.repeat(3000) + ' x').error);
});

test('real answers cut every 7 characters (alone, concatenated, fenced): a cut answer never passes', () => {
  let cuts = 0;
  // text: the whole text; done: [from, to] ranges of cut lengths at which the text is a whole number of parts
  // begin: where the first part's { is (before it the text holds no JSON at all, only prose)
  // from, by: the first cut and the step. (v1.6: the three concatenated kinds hold the same parts, so each is cut every 21
  // characters, 7 further on in the parts than the one before: together about every 7 again, in a third of the time.)
  const sweep = (name, text, done, wantAt, begin, from, by) => {
    for (let c = from; c < text.length; c += by) {
      const cutText = text.slice(0, c);
      const r = TP.parseLoose(cutText);
      const k = done.findIndex(d => c >= d[0] && c <= d[1]);
      cuts++;
      if (k >= 0) {
        // whole parts, perhaps followed by prose: they are read. The one exception is prose that ends in a bare
        // "{": that could be the start of the next part, so it is reported as cut off rather than guessed at.
        if (/\{\s*$/.test(cutText)) assert.equal(r.truncated, true, name + ' cut at ' + c + ' ends in {');
        else assert.deepEqual(r.pack, wantAt[k], name + ' cut at ' + c + ': ' + (k + 1) + ' whole part(s)');
        continue;
      }
      if (c <= begin) { assert.ok(r.error && !r.pack, name + ' cut at ' + c + ': no JSON yet'); continue; }
      if (!r.error || r.pack || r.truncated !== true || !/第 \d+ 行第 \d+ 列/.test(r.error)) {
        assert.fail(name + ' cut at ' + c + ' must be reported as cut off, got ' + JSON.stringify(r).slice(0, 300));
      }
      const last = cutText.replace(/\s+$/, '').split('\n').length;
      if (r.line > last) assert.fail(name + ' cut at ' + c + ': line ' + r.line + ' is past the end (' + last + ')');
    }
  };
  for (const set of ANSWER_SETS) {
    const packs = set.parts.map(t => JSON.parse(t));
    const upTo = packs.map((_, i) => packs.slice(0, i + 1).reduce((x, y) => TP.combine(x, y)));
    set.parts.forEach((t, i) => sweep(set.name + '/answer-' + (i + 1), t, [[t.replace(/\s+$/, '').length, t.length]], [packs[i]], 0, 1, 7));
    // concatenated: a cut between two parts leaves whole parts, which are a valid (shorter) answer
    [['plain', '', '\n\n'], ['fenced', '```json\n', '\n```\n\n'], ['prose', '下一部分（每句是 {who, text}）：\n', '\n以上。\n']].forEach(([kind, open, close], k) => {
      let text = '';
      const ends = [], starts = [];
      set.parts.forEach((t) => { text += open; starts.push(text.length); text += t.replace(/\s+$/, ''); ends.push(text.length); text += close; });
      const done = ends.map((e, i) => [e, i + 1 < starts.length ? starts[i + 1] : text.length]);
      assert.deepEqual(TP.parseLoose(text).pack, upTo[2], set.name + ' ' + kind + ' whole');
      sweep(set.name + '/' + kind, text, done, upTo, starts[0], 1 + (starts[0] + 7 * k) % 21, 21);
    });
  }
  assert.ok(cuts > 15000, cuts + ' cuts tried');
});

// ------------------------------------------------------------------ F5: files that are not UTF-8
test('F5: U+FFFD is an error everywhere; decodeBytes refuses a file that is not UTF-8', () => {
  const good = JSON.stringify(part({ prologue: [line('narrator', '灯亮了，别碰那箱电池。')] }), null, 2);
  // what the browser used to hand over for a GBK file: replacement characters
  const garbled = good.replace('灯亮了，别碰那箱电池。', '\uFFFD\uFFFD\uFFFD\uFFFD\uFFFDˣ\uFFFD\uFFFD\uFFFD\uFFFD');
  const r = TP.parseLoose(garbled);
  assert.ok(r.error && !r.pack);
  // NP-3: the wording fits pasted text too (it does not open with 「文件不是…」), and still says what to do
  assert.match(r.error, /^文本里有读不出来的字符「\uFFFD」（第 7 行第 16 列）：原来的文件不是 UTF-8 编码，请另存为 UTF-8 再试。$/);
  assert.match(TP.parseLoose('前言 \uFFFD\n' + good).error, /UTF-8/, 'anywhere in the text, prose included');
  // validate (a pack that did not come through parseLoose, e.g. a stored one)
  const e = errs(part({ prologue: [line('narrator', '\uFFFD\uFFFD了')], levels: { 'mos-1': { fact: '小知识\uFFFD。', brief: BASE.levels['mos-1'].brief } }, characters: { delta: { title: '\uFFFD' } } }));
  assert.deepEqual(paths(e).sort(), ['characters.delta.title', 'levels.mos-1.fact', 'prologue[0]']);
  e.forEach(i => assert.match(i.message, /UTF-8/));
  // decodeBytes: UTF-8 (with or without a BOM) is read; GBK, UTF-16 and a broken UTF-8 file are refused
  const utf8 = Buffer.from(good, 'utf8');
  assert.equal(TP.decodeBytes(utf8).text, good);
  assert.equal(TP.decodeBytes(new Uint8Array(utf8)).text, good);
  assert.equal(TP.decodeBytes(utf8.buffer.slice(utf8.byteOffset, utf8.byteOffset + utf8.length)).text, good, 'an ArrayBuffer (FileReader)');
  assert.equal(TP.decodeBytes(Buffer.concat([Buffer.from([0xEF, 0xBB, 0xBF]), utf8])).text, good, 'BOM dropped');
  // 「灯亮了」 in GBK: B5 C6 C1 C1 C1 CB
  const gbk = Buffer.concat([Buffer.from('{ "prologue": [ { "who": "narrator", "text": "'), Buffer.from([0xB5, 0xC6, 0xC1, 0xC1, 0xC1, 0xCB]), Buffer.from('" } ] }')]);
  for (const [name, bytes] of [['GBK', gbk], ['UTF-16LE', Buffer.concat([Buffer.from([0xFF, 0xFE]), Buffer.from(good, 'utf16le')])], ['cut UTF-8', utf8.subarray(0, utf8.indexOf(Buffer.from('灯')) + 1)]]) {
    const d = TP.decodeBytes(bytes);
    assert.equal(d.text, undefined, name);
    assert.equal(d.error, '文件不是 UTF-8 编码，请另存为 UTF-8 再试。', name);
  }
  // tools/check-text.js reads files the same way
  const dir = tmp();
  const f = path.join(dir, 'notepad-ansi.json');
  fs.writeFileSync(f, gbk);
  const out = run([f]);
  assert.equal(out.status, 1);
  assert.match(out.stdout + out.stderr, /文件不是 UTF-8 编码，请另存为 UTF-8 再试/);
  const merged = path.join(dir, 'm.json');
  assert.equal(run(['--merge', f, '--out', merged]).status, 1);
  assert.ok(!fs.existsSync(merged));
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ F1: the summary says where the lines are
test('F1: summarize counts lines in levels and outside them apart; summaryText says both', () => {
  // the real answer-3: 3 lines in add-2 / add-3, 1 tier line, 2 epilogue lines (it used to read 「2 关：6 句对话」)
  const s3 = TP.summarize(V11, JSON.parse(ANSWER_3));
  assert.deepEqual([s3.levels, s3.levelLines, s3.otherLines, s3.prologueLines, s3.tierLines, s3.epilogueLines, s3.lines, s3.total], [2, 3, 3, 0, 1, 2, 6, 6]);
  assert.equal(TP.summaryText(s3), '改动了 2 关：3 句对话；另有关卡之外的 3 句对话（层级 1 句、尾声 2 句）');
  const s1 = TP.summarize(V11, JSON.parse(ANSWER_SETS[0].parts[0]));
  assert.deepEqual([s1.levels, s1.levelLines, s1.prologueLines, s1.tierLines, s1.briefs], [5, 18, 6, 2, 1]);
  assert.equal(TP.summaryText(s1), '改动了 5 关：18 句对话、1 条任务说明；另有关卡之外的 8 句对话（序章 6 句、层级 2 句）');
  // five prologue lines and one fact (it used to read 「改动了 1 关：5 句对话、1 条小知识」)
  const five = part({ prologue: BASE.prologue.map((l, i) => (i < 5 ? line(l.who, l.text + '嗯。') : l)), levels: { 'mos-1': { fact: '新的小知识。' } } });
  const s5 = TP.summarize(BASE, five);
  assert.deepEqual([s5.levels, s5.levelLines, s5.facts, s5.prologueLines, s5.otherLines], [1, 0, 1, 5, 5]);
  assert.equal(TP.summaryText(s5), '改动了 1 关：1 条小知识；另有关卡之外的 5 句对话（序章 5 句）');
  // only outside the levels
  const out = TP.summarize(BASE, part({ epilogue: BASE.epilogue.map((l, i) => (i === 0 ? line(l.who, '换一句。') : l)), characters: { delta: { title: '老兵' } } }));
  assert.deepEqual([out.levels, out.lines, out.names, out.others, out.total], [0, 1, 1, 1, 2]);
  assert.equal(TP.summaryText(out), '改动了关卡之外的 1 句对话（尾声 1 句）、1 处名称等其他文字');
  assert.equal(TP.summaryText(TP.summarize(BASE, part({ game: { subtitle: '静电年代' } }))), '改动了关卡之外的 1 处名称等其他文字');
  // only in levels: the wording is the old one
  assert.equal(TP.summaryText(TP.summarize(BASE, mos1())), '改动了 1 关：1 句对话');
  const cl = TP.summarize(BASE, part({ levels: { 'mos-1': { client: '新委托人' } } }));
  assert.deepEqual([cl.levels, cl.clients, cl.others, cl.total], [1, 1, 1, 1]);
  assert.equal(TP.summaryText(cl), '改动了 1 关：1 处委托人名称');
  // the sums of the contract hold for every real answer
  for (const set of ANSWER_SETS) for (const t of set.parts) {
    const s = TP.summarize(BASE, JSON.parse(t));
    assert.equal(s.lines, s.levelLines + s.otherLines);
    assert.equal(s.otherLines, s.prologueLines + s.tierLines + s.epilogueLines);
    assert.equal(s.others, s.clients + s.names);
    assert.equal(s.total, s.lines + s.briefs + s.facts + s.others);
  }
  // tools/check-text.js prints the same sentence
  const dir = tmp();
  const f = path.join(dir, 'answer-3.json');
  fs.writeFileSync(f, ANSWER_3);
  const r = run([f]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // (the tool compares with today's built-in text, another rewrite than the one this answer started from: nearly
  // every line differs, and only 3 are the same; v1.4: the old epilogue now closes the adder tier's outro and a new
  // epilogue follows the 运算器 tier, so 1 is the same)
  const now = TP.summarize(BASE, JSON.parse(ANSWER_3));
  assert.equal(TP.summaryText(now) + '；' + TP.copyText(now), '改动了 3 关：21 句对话；另有关卡之外的 32 句对话（层级 20 句、尾声 12 句）；43 句对话里，照抄或只改了一两个字的有 1 句（第 3 段 1 句）');
  // (v1.4: the answer's last epilogue line is v1.1's 「…加/乘法器与运算器」, so the tool now notes that line; v1.5: the
  // ending is one line, the old one closes the 运算器 tier: the counts stay, 12 = the answer's 12 lines against 1)
  assert.ok(r.stdout.includes('0 处错误，1 条提醒；' + TP.summaryText(now) + '；' + TP.copyText(now) + '\n'), r.stdout);
  assert.match(r.stdout, /提醒 {2}epilogue\[\d+\]：尾声的最后一句应保持为「未完待续 · 下一层级：微处理器」/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ F6 / DP-3: the prompt is inlined by the build
test('F6 / DP-3: build.js writes data as safe literals; v1.2: the prompts are not in the page', () => {
  const B = require('../build.js'); // requiring it must not build
  assert.equal(typeof B.build, 'function');
  const nasty = [
    '# 提示词 `code` ``` ```json', '</script><script>globalThis.HACKED = 1</script>', '</SCRIPT >', '<!-- <script> -->', '${1 + 1} $& $1 $` $\' $$',
    '"双引号" \'单引号\' `反引号` \\ 反斜杠 \\n \\u0041', '行分隔符\u2028段分隔符\u2029结束', 'CRLF\r\n制表\t', '𝄞 emoji 😀', '*/ // /* ', '',
  ].join('\n');
  const lit = B.jsLiteral(nasty);
  assert.ok(!/</.test(lit), 'no < at all in the literal, so no </script>, <script or <!--');
  assert.ok(!/[\u2028\u2029]/.test(lit));
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(B.dataScript('ANY', { text: nasty }), sandbox);
  assert.equal(sandbox.SPICE.ANY.text, nasty, 'the text survives unchanged');
  assert.equal(sandbox.HACKED, undefined);
  // the built page: the story text is there, the two prompts (files for the owner) are not
  const dir = tmp();
  const out = path.join(dir, 'out.html');
  B.build({ out: out, quiet: true });
  const html = fs.readFileSync(out, 'utf8');
  const blocks = html.split(/<script>/).slice(1).map(b => b.slice(0, b.search(/<\/script/i)));
  assert.equal(blocks.length, (html.match(/<\/script>/g) || []).length, 'no stray </script>');
  const text = blocks.filter(b => b.indexOf('STORY_TEXT = ') >= 0 && b.indexOf('==== text/story.zh-CN.json') >= 0);
  assert.equal(text.length, 1);
  const sb2 = {};
  vm.createContext(sb2);
  vm.runInContext(text[0], sb2);
  assert.deepEqual(plain(sb2.SPICE.STORY_TEXT), BASE);
  assert.doesNotMatch(html, /STORY_PROMPT|ART_PROMPT/);
  for (const f of [path.join(ROOT, 'text', 'PROMPT-rewrite-story.md'), path.join(ROOT, 'art', 'PROMPT-portraits.md')]) {
    const title = fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '').split('\n')[0].replace(/^#\s*/, '');
    assert.ok(title.length >= 8, 'the prompt has a title line: ' + title);
    assert.ok(!html.includes(title) && !html.includes(B.jsLiteral(title).slice(1, -1)), path.basename(f) + ' is not inlined');
  }
  assert.equal(B.storyPromptScript, undefined);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ round 3: the copy count and the spoiler warning
// the answers of prompt test 3 (v3 prompt), three parts per model; measure.js counted 80 and 16 copied lines
const TEST3 = ['model-a', 'model-b'].map(m => ({
  name: m,
  parts: [1, 2, 3].map(i => fs.readFileSync(path.join(FIX, 'test3-' + m, 'answer-' + i + '.json'), 'utf8')),
}));
const TEST3_COPIED = { 'model-a': [20, 35, 25], 'model-b': [4, 5, 7] };
const COPY_REPLY = '按自检再数一遍照抄的句子，重写超出的部分';

test('NEW-1: summarize counts the copied lines of a pack per part, the way the rewrite prompt defines them', () => {
  assert.deepEqual(TP.copyCaps(BASE), [21, 27, 37, 31, 53], 'one third of each part, including CANCER and SPICE together');
  assert.deepEqual(TP.copyCaps(V11), [20, 28, 14, 0, 0], 'v1.1: a third of 62, 84 and 43 lines');
  {
    const BASE = V11; // the answers of prompt test 3 were written from the v1.1 text: measure.js counted against it
  for (const set of TEST3) {
    const want = TEST3_COPIED[set.name], packs = set.parts.map(t => JSON.parse(t));
    const merged = packs.reduce((x, y) => TP.combine(x, y));
    const s = TP.summarize(BASE, merged);
    assert.deepEqual(s.copiedParts, want.concat(0, 0), set.name + ' merged');
    assert.equal(s.copied, want[0] + want[1] + want[2]);
    assert.deepEqual(s.copyCaps, [20, 28, 14, 0, 0]);
    assert.equal(s.held, s.heldParts[0] + s.heldParts[1] + s.heldParts[2]);
    // the same from a full file (the parts merged over the built-in text), and from each part alone
    assert.deepEqual(TP.summarize(BASE, TP.merge(BASE, merged)).copiedParts, want.concat(0, 0), set.name + ' as a full file');
    packs.forEach((p, i) => {
      const one = TP.summarize(BASE, p);
      assert.deepEqual(one.copiedParts, want.concat(0, 0).map((n, k) => (k === i ? n : 0)), set.name + ' part ' + (i + 1));
      assert.deepEqual(one.heldParts.map(n => n > 0), [0, 1, 2, 3, 4].map(k => k === i), 'a part holds lines of its own part only');
    });
    // through the parser, all three in one text
    assert.deepEqual(TP.summarize(BASE, TP.parseLoose(set.parts.join('\n\n')).pack).copiedParts, want.concat(0, 0));
  }
  // the sentence and the warnings
  const modelA = TP.summarize(BASE, TEST3[0].parts.map(t => JSON.parse(t)).reduce((x, y) => TP.combine(x, y)));
  assert.equal(TP.copyText(modelA), '204 句对话里，照抄或只改了一两个字的有 80 句（第 1 段 20 句、第 2 段 35 句、第 3 段 25 句）');
  const hw = TP.copyWarnings(modelA);
  assert.deepEqual(hw.map(w => w.message.slice(0, 16)), ['第 2 段（门电路层级）有 35', '第 3 段（半加器、运算器层级和'], 'part 1 is at its cap, not over it');
  // repair round, NP-D: 「第 N 段」 here is the prompt's part, so the warning says what the part holds
  assert.match(hw[0].message, /^第 2 段（门电路层级）有 35 句是照抄的（.*上限 28 句/);
  assert.match(TP.copyWarnings(Object.assign({}, modelA, { copiedParts: [21, 0, 0, 0, 0] }))[0].message, /^第 1 段（序章和晶体管层级）有 21 句是照抄的/);
  // v1.6: every part has its name
  const names = [1, 2, 3, 4, 5].map(n => (TP.copyWarnings(Object.assign({}, modelA, { copiedParts: [1, 2, 3, 4, 5].map(k => (k === n ? 99 : 0)) })).map(w => /^第 (\d) 段（(.*?)）/.exec(w.message).slice(1).join(' ')).join()));
  assert.deepEqual(names, ['1 序章和晶体管层级', '2 门电路层级', '3 半加器、运算器层级和尾声', '4 时序与存储器层级', '5 CANCER 与 SPICE 层级']);
  assert.match(hw[1].message, /上限 14 句/);
  hw.forEach(w => assert.ok(w.message.includes('回复它「' + COPY_REPLY + '」'), w.message));
  const modelB = TP.summarize(BASE, TEST3[1].parts.map(t => JSON.parse(t)).reduce((x, y) => TP.combine(x, y)));
  assert.equal(TP.copyText(modelB), '203 句对话里，照抄或只改了一两个字的有 16 句（第 1 段 4 句、第 2 段 5 句、第 3 段 7 句）');
  assert.deepEqual(TP.copyWarnings(modelB), []);
  assert.equal(TP.copyText(TP.summarize(BASE, JSON.parse(TEST3[1].parts[1]))), '91 句对话里，照抄或只改了一两个字的有 5 句（第 2 段 5 句）');
  }
  // the built-in text against itself changes nothing: no sentence, no warning; never a validator error
  const self = TP.summarize(BASE, BASE);
  assert.deepEqual([self.total, TP.copyText(self), TP.copyWarnings(self)], [0, '', []]);
  assert.deepEqual(TP.validate(TP.merge(BASE, JSON.parse(TEST3[0].parts[2])), BASE).errors, []);
});

test('NEW-1: what counts as a copied line', () => {
  const scene = BASE.levels['gate-2'].before;   // 4 lines
  const copied = (lines) => TP.summarize(BASE, { levels: { 'gate-2': { before: lines } } });
  const orig = scene[3].text;                    // 少一把都不开。架上那批芯片，够替他撑这一晚。
  assert.equal(orig, '少一把都不开。架上那批芯片，够替他撑这一晚。');
  const cases = [
    [orig, 1, 'identical'],
    ['少一把都不开……架上那批芯片、 够替他撑这一晚！', 1, 'punctuation, spaces and …… only'],
    ['少一把都不开。架上这批芯片，够替他撑这一晚。', 1, 'one character changed'],
    ['少一把也不开。架上这批芯片，够替他撑这一晚。', 1, 'two characters changed'],
    ['少一把也不开。架上这批芯片，够帮他撑这一晚。', 0, 'three characters changed'],
    ['两把钥匙，一起插。锁才认。', 0, 'rewritten'],
  ];
  for (const [text, n, what] of cases) {
    const s = copied([line('xiaofu', '全新的一句，原文里没有。'), line('delta', text)]);
    assert.deepEqual([s.held, s.copied, s.copiedParts[1]], [2, n, n], what);
  }
  // a copy keeps being one under another speaker and at another place in the scene; a line of another scene is not
  assert.equal(copied([line('xiaofu', orig), line('delta', '新的一句话在这里。')]).copied, 1, 'another speaker, another place');
  assert.equal(copied([line('delta', BASE.levels['gate-3'].before[1].text)]).copied, 0, 'a line of another scene');
  // two characters make a new line when the line is short (the difference stays within a quarter of the line)
  const short = TP.summarize(BASE, { levels: { 'gate-3': { after: [line('delta', '……全拿了？'), line('delta', '……全送了！')] } } });
  assert.deepEqual([short.held, short.copied], [2, 1], '「全拿了」 is new, 「全送了！」 is the original');
  // lines the prompt tells the model to keep are not copies: tier title cards, the last line of the epilogue
  const cards = TP.summarize(BASE, { tiers: { gate: { intro: [BASE.tiers.gate.intro[0], line('delta', '新的开场白，一共两句。')] } },
    epilogue: [line('narrator', '尾声换了一句新的。'), BASE.epilogue[BASE.epilogue.length - 1]] });
  assert.match(BASE.tiers.gate.intro[0].text, /^第.层级 · /);
  assert.deepEqual([cards.held, cards.copied, cards.heldParts], [4, 0, [0, 2, 2, 0, 0]]);
  assert.equal(TP.summarize(BASE, { epilogue: [BASE.epilogue[BASE.epilogue.length - 1], line('narrator', '完。')] }).copied, 1, 'the last line anywhere but last is a copy');
  // lines the pack does not hold are not counted, whatever else it changes
  const fact = TP.summarize(BASE, { levels: { 'gate-4': { fact: '新的小知识。' } } });
  assert.deepEqual([fact.held, fact.copied, TP.copyText(fact), TP.copyWarnings(fact)], [0, 0, '', []]);
  const none = copied([line('delta', '第一句是新的。'), line('xiaofu', '第二句也是新的！')]);
  assert.equal(TP.copyText(none), '2 句对话里，没有照抄的句子');
  // a scene of the wrong type is not counted (validate reports it), and nothing throws
  assert.equal(TP.summarize(BASE, { prologue: '一段文字', levels: { 'mos-1': { before: [{ who: 'delta' }] } } }).held, 0);
  // a full file edited by hand in one place: every other line is the built-in one, so it is over the caps;
  // that is a warning only, and it says it is meant for a model's rewrite
  const hand = clone(BASE); hand.prologue[0].text = '手改的第一句。';
  const hs = TP.summarize(BASE, hand);
  assert.equal(hs.held, 512);
  assert.equal(hs.copied, 512 - 1 - 8, 'all but the changed line, the 7 title cards and the last line');
  assert.equal(TP.copyWarnings(hs).length, 5);
  TP.copyWarnings(hs).forEach(w => assert.match(w.message, /如果这是模型重写的/));
  assert.deepEqual(TP.validate(hand, BASE), { errors: [], warnings: [], todo: [] }, 'the validator itself stays silent');
});

// A rewrite of the built-in text that copies most of it, built from the text itself (the answers in the fixtures
// were written from the v1.1 text and copy almost nothing of today's). Part 1 keeps the built-in lines until it
// holds exactly `cap1` copies and is new from there on; in parts 2 and 3 only the last line of each scene is new
// (the epilogue is its one fixed line, v1.5, and stays). Part 4 (the 时序与存储器 tier) is left out, as the prompt says.
// → { pack, held: [n1, n2, n3, n4], copied: [n1, n2, n3, n4] }
function lazyRewrite(cap1) {
  const pack = part({ prologue: [], tiers: {}, levels: {}, epilogue: [] });
  const held = [0, 0, 0, 0, 0], copied = [0, 0, 0, 0, 0];
  let n = 0;
  const fresh = () => line('xiaofu', '这是新写的第 ' + (++n) + ' 句，内置文本里没有它。');
  const tierOf = id => (id.startsWith('add-') ? 'adder' : id.split('-')[0]);
  const PART = { mos: 0, gate: 1, adder: 2, alu: 2 };   // v1.4: the 运算器 tier is in part 3 with the adder tier
  const scene = (lines, p, path) => lines.map((l, i) => {
    held[p]++;
    const fixed = (/^tiers\.\w+\.intro$/.test(path) && i === 0) || (path === 'epilogue' && i === lines.length - 1);
    const makeNew = p === 0 ? (!fixed && copied[0] >= cap1) : (path === 'epilogue' ? i === 0 && lines.length > 1 : i === lines.length - 1);
    if (makeNew) return fresh();
    if (!fixed) copied[p]++;
    return l;
  });
  pack.prologue = scene(BASE.prologue, 0, 'prologue');
  ['mos', 'gate', 'adder', 'alu'].forEach((k) => {
    const p = PART[k];
    pack.tiers[k] = { intro: scene(BASE.tiers[k].intro, p, 'tiers.' + k + '.intro') };
    TP.MAIN_LEVEL_IDS.filter(id => tierOf(id) === k).forEach((id) => { // (a side level has no scenes)
      pack.levels[id] = { before: scene(BASE.levels[id].before, p, id + '.before') };
      pack.levels[id].after = scene(BASE.levels[id].after, p, id + '.after');
    });
    pack.tiers[k].outro = scene(BASE.tiers[k].outro, p, 'tiers.' + k + '.outro');
  });
  pack.epilogue = scene(BASE.epilogue, 2, 'epilogue');
  return { pack, held, copied };
}

test('NEW-1: tools/check-text.js prints the copy count and the over-the-cap warnings; exit code 0', () => {
  const dir = tmp();
  // over the cap in parts 2 and 3, exactly at the cap in part 1
  const lazy = lazyRewrite(21);
  assert.deepEqual([lazy.held, lazy.copied], [[63, 83, 111, 0, 0], [21, 64, 84, 0, 0]], 'counted while building it: 83 - 18 scenes - 1 title card; 111 - 24 scenes - 2 title cards - the last line (the 25th scene, the ending, is that line alone)');
  assert.deepEqual(TP.summarize(BASE, lazy.pack).copiedParts, lazy.copied, 'the game\'s count agrees');
  const f = path.join(dir, 'lazy.json');
  fs.writeFileSync(f, JSON.stringify(lazy.pack));
  const r = run([f]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /；257 句对话里，照抄或只改了一两个字的有 169 句（第 1 段 21 句、第 2 段 64 句、第 3 段 84 句）\n/);
  assert.match(r.stdout, / {2}提醒 {2}第 2 段（门电路层级）有 64 句是照抄的.*上限 27 句.*按自检再数一遍照抄的句子，重写超出的部分/);
  assert.match(r.stdout, / {2}提醒 {2}第 3 段（半加器、运算器层级和尾声）有 84 句是照抄的.*上限 37 句/);
  assert.doesNotMatch(r.stdout, /第 1 段（[^）]*）有 21 句是照抄的/, 'part 1 is at its cap, not over it');
  // a real answer (prompt test 3, written from the v1.1 text): far under the caps of today's text, no such warning
  const g = path.join(dir, 'model-b.json');
  fs.writeFileSync(g, TEST3[1].parts.join('\n\n'));
  const r2 = run([g]);
  assert.equal(r2.status, 0);
  const modelB = TP.summarize(BASE, TP.parseLoose(TEST3[1].parts.join('\n\n')).pack);
  assert.deepEqual([modelB.held, modelB.copiedParts.every((c, i) => c <= modelB.copyCaps[i])], [203, true]);
  assert.ok(r2.stdout.includes('；' + TP.copyText(modelB) + '\n'), r2.stdout);
  assert.match(TP.copyText(modelB), /^203 句对话里，照抄或只改了一两个字的有 \d+ 句（第 1 段 \d+ 句、第 2 段 \d+ 句、第 3 段 \d+ 句）$/);
  assert.doesNotMatch(r2.stdout, /是照抄的/);
  // --merge: each part is reported with its own count; the merged result is written as before
  const three = [['prologue', 'mos'], ['gate'], ['adder', 'alu', 'epilogue']].map((keys, i) => {
    const one = part({ tiers: {}, levels: {} });
    keys.forEach((k) => { if (k === 'prologue' || k === 'epilogue') one[k] = lazy.pack[k]; else one.tiers[k] = lazy.pack.tiers[k]; });
    Object.keys(lazy.pack.levels).filter(id => keys.includes(id.startsWith('add-') ? 'adder' : id.split('-')[0])).forEach((id) => { one.levels[id] = lazy.pack.levels[id]; });
    const file = path.join(dir, 'p' + (i + 1) + '.json');
    fs.writeFileSync(file, JSON.stringify(one));
    return file;
  });
  const out = path.join(dir, 'out.json');
  const r3 = run(['--merge', ...three, '--out', out]);
  assert.equal(r3.status, 0, r3.stdout + r3.stderr);
  assert.match(r3.stdout, /p3\.json：0 处错误，\d+ 条提醒；.*111 句对话里，照抄或只改了一两个字的有 84 句（第 3 段 84 句）/);
  assert.ok(fs.existsSync(out));
  assert.deepEqual(JSON.parse(fs.readFileSync(out, 'utf8')).epilogue, lazy.pack.epilogue);
  fs.rmSync(dir, { recursive: true, force: true });
});

test('NEW-2: gate-4\'s answer (the second form of De Morgan\'s law) before gate-4 is solved is a warning', () => {
  const spoils = pack => warns(pack).filter(w => /gate-4 的答案/.test(w.message));
  const F = '非(A 或 B) = 非A 且 非B';
  // the built-in text and the answers of prompt test 3 raise none
  assert.deepEqual(spoils(BASE), []);
  assert.deepEqual(TP.validate(BASE).warnings, []);
  for (const set of TEST3) assert.deepEqual(spoils(set.parts.map(t => JSON.parse(t)).reduce((x, y) => TP.combine(x, y))), [], set.name);
  for (const set of ANSWER_SETS) assert.deepEqual(spoils(set.parts.map(t => JSON.parse(t)).reduce((x, y) => TP.combine(x, y))).filter(w => w.path !== 'levels.gate-3.fact'), [], set.name);
  // gate-3's fact as it was before the answer was taken out of it (71c530e)
  const old = '德·摩根定律有两种写法：非(A 且 B) = 非A 或 非B；非(A 或 B) = 非A 且 非B。它以 19 世纪英国数学家奥古斯都·德·摩根命名。';
  const w = spoils({ levels: { 'gate-3': { fact: old } } });
  assert.equal(w.length, 1);
  assert.equal(w[0].path, 'levels.gate-3.fact');
  assert.equal(w[0].message, '这里写出了「非(A 或 B) = 非A 且 非B」：这是 gate-4 的答案，玩家在解开 gate-4 之前就会读到。建议删掉这句。');
  assert.deepEqual(errs({ levels: { 'gate-3': { fact: old } } }), [], 'a warning, not an error');
  // common spellings
  for (const s of ['非(A 或 B) = 非A 且 非B', '非A 且 非B = 非(A 或 B)', '非（A 或 B）＝非A 且 非B', '非(A或B)=非A且非B', '非 (X 或 Y) 等于 非X 与 非Y',
    'NOT(A OR B) = NOT A AND NOT B', 'not (a or b) == (not a) and (not b)', '¬(A ∨ B) = ¬A ∧ ¬B', '¬A∧¬B ≡ ¬(A∨B)', '非(东 或 西) = 非东 且 非西',
    '非(甲或乙)就是非甲且非乙', '!(A || B) = !A && !B', '非(A+B)=非A·非B', '或非 = 非A 且 非B', '或非门就是 非A 且 非B', 'A 或非 B = 非A 且 非B',
    '非A 且 非B 就是或非', 'NOR = NOT A AND NOT B', '非(A 或 B) = 非B 且 非A', '非 A 或 B = 非A 且 非B', '非(A 或 B) 相当于 (非A) 和 (非B)']) {
    assert.equal(spoils({ levels: { 'gate-3': { fact: '前言。' + s + '。后记。' } } }).length, 1, s);
  }
  // the first form, and other sentences about the same gates, are fine
  for (const s of ['非(A 且 B) = 非A 或 非B', '非A 或 非B = 非(A 且 B)', BASE.levels['gate-3'].fact, BASE.levels['gate-3'].after[1].text, 'NOT(A AND B) = NOT A OR NOT B',
    '¬(A ∧ B) = ¬A ∨ ¬B', '或非门也是“功能完备”的', '非A 且 非B', '非(A 或 B)', 'A 或 B = B 或 A', '与非(A, B) = 非(A 且 B)', '非(A 或 B) = 非C 且 非D']) {
    assert.deepEqual(spoils({ levels: { 'gate-3': { fact: s } } }), [], s);
  }
  // where it counts: everything read before gate-4 is solved, and nothing after
  const L = () => [line('delta', F)];
  const everywhere = { prologue: L(), epilogue: L(),
    tiers: { mos: { intro: L(), outro: L() }, gate: { intro: L(), outro: L() }, adder: { intro: L(), outro: L() } },
    levels: { 'mos-1': { client: F, brief: F, before: L(), after: L(), fact: F }, 'gate-3': { before: L(), after: L(), fact: F },
      'gate-4': { brief: F, before: L(), after: L(), fact: F }, 'gate-5': { brief: F, before: L(), after: L(), fact: F }, 'add-1': { before: L() } } };
  assert.deepEqual(paths(spoils(everywhere)).sort(), ['prologue[0]', 'tiers.mos.intro[0]', 'tiers.mos.outro[0]', 'tiers.gate.intro[0]',
    'levels.mos-1.client', 'levels.mos-1.brief', 'levels.mos-1.before[0]', 'levels.mos-1.after[0]', 'levels.mos-1.fact',
    'levels.gate-3.before[0]', 'levels.gate-3.after[0]', 'levels.gate-3.fact', 'levels.gate-4.brief', 'levels.gate-4.before[0]'].sort());
  // a long hostile field does not slow the check down
  const t0 = Date.now();
  TP.validate({ levels: { 'gate-3': { fact: '非(A 或 '.repeat(20000) + ' '.repeat(50000) + '=' } } }, BASE);
  assert.ok(Date.now() - t0 < 1500);
  // repair round, NP-A: whatever joins the two sides, the postfix spelling, and the formula over two lines
  const at3 = t => spoils(part({ levels: { 'gate-3': { fact: t } } })).length;
  for (const t of ['非(A 或 B) 就等于 非A 且 非B', '非(A 或 B)，也就是 非A 且 非B', '非(A 或 B)：非A 且 非B', '非(A 或 B) → 非A 且 非B', '非(A 或 B) 其实就是 非A 且 非B',
    '非(A 或 B) 可以写成 非A 且 非B', '非(A 或 B) 和 非A 且 非B 是一回事', '非A 且 非B，其实就是 非(B 或 A)', "(A+B)' = A'B'", "A'·B' = (A+B)'", '（A + B）′ 等于 B′A′',
    '或非：非A 且 非B', '或非门 → 非甲 且 非乙', '非A 且 非B 写成 或非门']) assert.equal(at3(t), 1, t);
  for (const t of ['非(A 且 B) 就等于 非A 或 非B', '非(A 且 B)，也就是 非A 或 非B', "(AB)' = A'+B'", "(A+B)' = C'D'", '非(A 或 B)。另一句：非A 且 非B', '非(A 或 B) 的真值表只有一行是 1。' + '字'.repeat(12) + '非A 且 非B',
    '或非门不难，非常简单且非常好用', "It's (A+B) and it's fine", '非(A 或 B)？非A 且 非C']) assert.equal(at3(t), 0, t);
  const two = (a, b) => spoils(part({ levels: { 'gate-3': { before: [{ who: 'delta', text: a }, { who: 'xiaofu', text: b }, { who: 'delta', text: '好。' }] } } }));
  const split = two('所以 非(A 或 B)……', '就是 非A 且 非B。');
  assert.equal(split.length, 1, 'the formula over two lines');
  assert.equal(split[0].path, 'levels.gate-3.before[0]');
  assert.match(split[0].message, /^这一句和下一句连起来写出了「非\(A 或 B\)…… 就是 非A 且 非B」：这是 gate-4 的答案/);
  assert.equal(two('非(A 或 B) = 非A 且 非B。', '就是 非A 且 非B。').length, 1, 'a line that holds it whole is reported once');
  assert.equal(two('非(A 且 B)……', '就是 非A 或 非B。').length, 0, 'the first form over two lines');
  assert.equal(two('非(A 或 B) 等于什么？', '非A 且 非B。').length, 1, 'question and answer');
  assert.equal(two('非(A 或 B) 是或非。记住了。', '非A 且 非B 呢？').length, 0, 'a sentence ends between them');
  assert.equal(spoils(part({ levels: { 'gate-4': { after: [{ who: 'delta', text: '非(A 或 B)……' }, { who: 'xiaofu', text: '就是 非A 且 非B。' }] } } })).length, 0, 'after gate-4');
  const t1 = Date.now();
  for (const h of ['非A 且 '.repeat(60000), "(A+B)'".repeat(50000), '非(A 或 B) '.repeat(30000), "A'".repeat(100000), '非甲乙丙丁 且 '.repeat(40000)]) at3(h);
  assert.ok(Date.now() - t1 < 3000, 'hostile fields: ' + (Date.now() - t1) + ' ms');
  // tools/check-text.js lists it like any other warning
  const dir = tmp(), f = path.join(dir, 'old.json');
  fs.writeFileSync(f, JSON.stringify(part({ levels: { 'gate-3': { fact: old } } })));
  const r = run([f]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /0 处错误，1 条提醒/);
  assert.match(r.stdout, / {2}提醒 {2}levels\.gate-3\.fact：这里写出了「非\(A 或 B\) = 非A 且 非B」：这是 gate-4 的答案/);
  fs.rmSync(dir, { recursive: true, force: true });
});

// ------------------------------------------------------------------ round 4, T-2 and T-3 (text/README.md, CONTRACT §10)
test('round 4, T-2: the report line in text/README.md is the real line of a real answer', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'text', 'README.md'), 'utf8');
  const answer = path.join(__dirname, 'fixtures', 'textpack', 'test3-model-b', 'answer-2.json');
  const r = TP.parseLoose(fs.readFileSync(answer, 'utf8'));
  assert.ok(r.pack, r.error);
  const res = TP.validate(r.pack, BASE), sum = TP.summarize(BASE, r.pack);
  const warnings = res.warnings.concat(TP.copyWarnings(sum));
  assert.equal(res.errors.length, 0);
  // v1.2: the report is the first line tools/check-text.js prints (the in-game overlay that printed 「检查通过。…」 is gone)
  const head = 'part2.json：' + res.errors.length + ' 处错误，' + warnings.length + ' 条提醒；' + TP.summaryText(sum) + '；' + TP.copyText(sum);
  assert.equal(head, 'part2.json：0 处错误，0 条提醒；改动了 8 关：83 句对话；另有关卡之外的 8 句对话（层级 8 句）；91 句对话里，照抄或只改了一两个字的有 5 句（第 2 段 5 句）');
  assert.ok(readme.includes('「' + head + '」'), 'README step 3 quotes the line as the tool prints it');
  const dir = tmp(), f = path.join(dir, 'part2.json');
  fs.copyFileSync(answer, f);
  const out = run(['part2.json'], dir);
  assert.equal(out.status, 0, out.stdout + out.stderr);
  assert.equal(out.stdout.split('\n')[0], head, 'the tool prints exactly that line');
  fs.rmSync(dir, { recursive: true, force: true });
  // every such example in the README can happen: the lines that were not changed are copies, so
  // copies >= lines - changed lines
  const examples = readme.match(/改动了 \d+ 关：(\d+) 句对话[^。；]*?(?:；另有关卡之外的 (\d+) 句对话[^。；]*)?；(\d+) 句对话里，照抄或只改了一两个字的有 (\d+) 句/g) || [];
  assert.ok(examples.length >= 1);
  for (const ex of examples) {
    const m = /：(\d+) 句对话[^。；]*?(?:；另有关卡之外的 (\d+) 句对话[^。；]*)?；(\d+) 句对话里，照抄或只改了一两个字的有 (\d+) 句/.exec(ex);
    assert.ok(+m[4] >= +m[3] - (+m[1] + (+m[2] || 0)), 'impossible example: ' + ex);
  }
  // the copy sentence quoted in 小技巧 is the real one of a rewrite that copies most of the text (lazyRewrite)
  const lazy = TP.summarize(BASE, lazyRewrite(21).pack);
  assert.ok(readme.includes('「' + TP.copyText(lazy) + '」'), TP.copyText(lazy));
  // and the caps it states are the tool's
  const caps = TP.copyCaps(BASE);
  assert.ok(readme.includes('第 1 段 ' + caps[0] + ' 句，第 2 段 ' + caps[1] + ' 句，第 3 段 ' + caps[2] + ' 句'));
  assert.ok(readme.includes('第 1 段，序章和晶体管层级，' + caps[0] + ' 句；第 2 段，门电路层级，' + caps[1] + ' 句；第 3 段，半加器、运算器层级和尾声，' + caps[2] + ' 句'));
  // step 2 and step 3 agree about prose with braces in it
  assert.match(readme, /说明文字里有 `\{` `\}` 也没关系（长得像 JSON 的除外，见下一步）/);
  assert.match(readme, /说明文字要是长得像 JSON/);
});

test('round 4, T-3 (NV-2): the gate-4 warning reads spellings, not meaning: kept, and the documents say so', () => {
  const denial = TP.validate(part({ levels: { 'gate-3': { fact: '非(A 或 B) 不是 非A 且 非B。' } } }), BASE);
  assert.deepEqual(denial.errors, []);
  assert.deepEqual(paths(denial.warnings.filter(w => /gate-4 的答案/.test(w.message))), ['levels.gate-3.fact']);
  const two = TP.validate(part({ levels: { 'gate-3': { before: [line('delta', '非(A 或 B) 我懂。'), line('xiaofu', '那 非A 且 非B 呢？')] } } }), BASE);
  assert.deepEqual(two.errors, []);
  const w = two.warnings.filter(x => /gate-4 的答案/.test(x.message));
  assert.deepEqual(paths(w), ['levels.gate-3.before[0]']);
  assert.match(w[0].message, /这一句和下一句连起来写出了/);
  const readme = fs.readFileSync(path.join(ROOT, 'text', 'README.md'), 'utf8');
  const entry = readme.split('\n').find(l => l.startsWith('- 「这是 gate-4 的答案」'));
  assert.match(entry, /否定的说法（「非\(A 或 B\) 不是 非A 且 非B」）/);
  assert.match(entry, /前后两句台词各提一边/);
  assert.match(entry, /只是提醒，不算错误/);
  const contract = fs.readFileSync(path.join(ROOT, 'docs', 'CONTRACT.md'), 'utf8');
  assert.match(contract, /a denial \(「非\(A 或 B\) 不是\s+非A 且 非B」/);
  assert.match(contract, /two lines that only mention one side each/);
});
