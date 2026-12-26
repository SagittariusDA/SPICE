// Polishing the Chinese text with another model (tools/polish.js, text/polish/README.md): the parts can be read back without
// loss, slips of a model that have one right reading are mended, and what would break the game or the story is caught.
// Nothing here pins the wording of the game.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../tools/polish.js');
const NOTES = require('../tools/polish-notes.js');

const C = P.collect(), CTX = P.context(C);
const unit = (tag) => { const u = C.units.get(tag); assert.ok(u, 'no text 〔' + tag + '〕'); return u; };
const flat = (u) => (u.lines ? u.lines.map((l) => ({ who: l.who, text: l.text })) : u.zh);
const check = (tag, now) => P.checkText(unit(tag), now, CTX);
const has = (list, re) => list.some((m) => re.test(m));

test('every text stands in one part, and a part reads back exactly', () => {
  const seen = new Set();
  for (const f of C.files) {
    const r = P.parse(P.partText(f), C.units), tags = [...f.sections].flatMap((s) => [...s.units].map((u) => u.tag));
    assert.deepEqual(r.problems, [], f.name);
    assert.deepEqual([...r.texts.keys()], tags, f.name);
    for (const t of tags) {
      assert.ok(!seen.has(t), t + ' stands in two parts');
      seen.add(t);
      assert.deepEqual(r.texts.get(t), flat(unit(t)), t);
      assert.deepEqual(check(t, r.texts.get(t)).errors, [], t);
    }
  }
  assert.equal(seen.size, C.units.size);
  for (const l of C.G.LEVELS) for (const [key, n] of [['提示', l.hints.length > 3 ? l.hints.length - 1 : l.hints.length], ['教程', (l.tutorial || []).length]]) {
    assert.equal([...seen].filter((t) => t.startsWith(l.id + ' ' + key + ' ')).length, n, l.id + ' ' + key);
  }
});

test('the notes name scenes, words and labels that the game has', () => {
  const labels = C.src.list.filter((e) => e.kind === 'ui').map((e) => e.zh).join('\n');
  for (const [tag, list] of Object.entries(NOTES.KEEP)) for (const w of list) assert.ok(unit(tag).lines.some((l) => l.text.includes(w)), tag + ': ' + w);
  for (const tag of Object.keys(NOTES.ABOUT)) assert.ok(unit(tag).lines, tag + ' is a scene');
  for (const id of Object.keys(NOTES.LEVEL).concat(Object.keys(NOTES.SCREEN))) assert.ok(C.G.LEVELS.some((l) => l.id === id), id);
  for (const [id, list] of Object.entries(NOTES.SCREEN)) for (const w of list) assert.ok(labels.includes(w.replace(/^\d /, '').replace(/ \d$/, '')), id + ': ' + w);
});

test('an answer may be wrapped, bold, half-width or without the notes', () => {
  const r = P.parse(['好的，下面是润色后的全文：', '```', '**〔mos-2 题面〕**', '第一行,', '第二行.', '', '【mos-2 过关前】', '**小伏**：你说"好"吗?', 'Δ（小声）: 好...',
    '参考：这一行不算', '==== mos-3 ====', '〔mos-3提示1〕看一看{x}！', '```', '〔备注〕', '有一处拿不准。'].join('\n'), C.units);
  assert.deepEqual(r.problems, []);
  assert.equal(r.texts.get('mos-2 题面'), '第一行，第二行。');
  assert.deepEqual(r.texts.get('mos-2 过关前'), [{ who: 'xiaofu', text: '你说“好”吗？' }, { who: 'delta', text: '（小声）好……' }]);
  assert.equal(r.texts.get('mos-3 提示 1'), '看一看{x}！');
  assert.equal(r.notes, '有一处拿不准。');
  assert.equal(P.tidy('ADD R0,#3 和 {a}, 0.5 V'), 'ADD R0,#3 和 {a}, 0.5 V', 'code stays as it is');
  const bad = P.parse('〔mos-99 题面〕\n新的\n〔mos-2 过关前〕\n没有说话人', C.units);
  assert.equal(bad.texts.has('mos-2 题面'), false);
  assert.ok(has(bad.problems, /不认识的标签/) && has(bad.problems, /没写是谁说的/));
});

test('the check stops what breaks the game or the story, and points at what needs a look', () => {
  const hole = [...C.units.values()].find((u) => !u.lines && /\{n\}/.test(u.zh));
  assert.ok(has(check(hole.tag, hole.zh.replace('{n}', '3')).errors, /花括号/));
  assert.ok(has(check('mos-2 题面', '').errors, /空的/));
  const [keep, words] = Object.entries(NOTES.KEEP)[0];
  assert.ok(has(check(keep, flat(unit(keep)).map((l) => ({ who: l.who, text: l.text.split(words[0]).join('') || '。' }))).errors, /后面的剧情会引用/));
  const late = [...C.units.values()].find((u) => u.lines && /^cpu-1\./.test(u.scene));
  assert.ok(has(check(late.tag, flat(late).concat({ who: 'delta', text: '我来看看。' })).errors, /不会说话/));
  const talk = flat(unit('mos-2 过关前'));
  assert.ok(has(check('mos-2 过关前', [{ who: talk[0].who, text: '字'.repeat(P.LIMIT.line + 1) }].concat(talk.slice(1))).warnings, /拆成两句/));
  assert.equal(check('mos-2 过关前', talk.concat({ who: 'delta', text: '钥匙就在桌子上面，电池旁边。' })).warnings.length, 0, 'a scene may say where a thing stands');
  const hint = [...C.units.values()].find((u) => u.field === '提示' && /\d/.test(u.zh));
  assert.ok(has(check(hint.tag, '看看画布左边的那个零件，它还缺一根线，先把它接上再说。').warnings, /方位词/));
  assert.ok(has(check(hint.tag, '再想一想，这里到底还差什么东西？想清楚了再动手，不用着急。').warnings, /少了这些数字或名字/));
});

test('a separate kit round-trips with its own manifest and never replaces a draft', (t) => {
  const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
  const { spawnSync } = require('node:child_process');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'spice-kit-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const dir = path.join(root, '一份 文字'), todo = path.join(dir, 'todo'), option = '--kit=' + dir;
  const run = (...args) => spawnSync(process.execPath, [require.resolve('../tools/polish.js'), ...args],
    { cwd: root, encoding: 'utf8', windowsHide: true });
  const result = run('export', option);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual(fs.readdirSync(todo).sort(), C.files.map(f => f.name).sort());
  const notes = path.join(dir, 'done', 'draft.txt');
  fs.writeFileSync(notes, '留着这份草稿');
  assert.equal(run('export', option).status, 1);
  assert.equal(fs.readFileSync(notes, 'utf8'), '留着这份草稿');
  const check = run('check', option, todo);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /0 处错误，0 条提醒/);
  const other = '--kit=' + path.join(root, '不存在');
  for (const verb of ['check', 'merge']) assert.equal(run(verb, other, todo).status, 1);
  const manifest = path.join(dir, 'manifest.json');
  const data = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  const tag = Object.keys(data.marks).find(k => k.endsWith('提示 1'));
  data.marks[tag] = 'old';
  fs.writeFileSync(manifest, JSON.stringify(data));
  fs.writeFileSync(notes, '〔' + tag + '〕\n' + unit(tag).zh + '试试。');
  assert.deepEqual(P.review([notes], true, dir).stale, [tag]);
});

test('every hint, including the answer, respects the 100-character level limit', () => {
  for (const field of ['提示', '答案']) {
    const u = [...C.units.values()].find(x => x.field === field);
    const atLimit = u.zh + '。'.repeat(100 - [...u.zh].length);
    assert.deepEqual(check(u.tag, atLimit).errors, []);
    assert.ok(has(check(u.tag, atLimit + '。').errors, /101 字.*100 字/));
  }
});
