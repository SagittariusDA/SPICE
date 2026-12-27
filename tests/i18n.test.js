// Languages (docs/CONTRACT.md §14): SPICE.I18N (src/i18n.js), the export tool and the checker (tools/i18n.js),
// the build's part (build.js i18nPacks).
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const B = require('../build.js');
const I = require('../tools/i18n.js');
const CTX = require('../tools/i18n-context.js');
const FIX_DIR = path.join(__dirname, 'fixtures', 'i18n');
const ENV = Object.assign({}, process.env, { NODE_OPTIONS: '' });

const SRC = I.sourceOf(B.assemble());                 // the game's Chinese strings
const key = (k) => k + '#' + SRC.byKey[k].mark;
const pack = (strings, more) => Object.assign({ format: 'spice-i18n', version: 1, lang: 'en', name: 'English', strings: strings }, more || {});
const check = (strings, more) => I.checkPack(pack(strings, more), SRC, {});
const msgs = (list) => list.map((i) => (i.key ? i.key + ': ' : '') + i.message).join('\n');
const has = (list, k, re) => list.some((i) => (k == null || i.key === k) && (!re || re.test(i.message)));
// a game in which SPICE.I18N has the given language files
const gameWith = (packs) => B.assemble({ i18n: packs });
const EN = { en: { name: 'English', strings: JSON.parse(fs.readFileSync(path.join(FIX_DIR, 'en.json'), 'utf8')).strings } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'spice-i18n-'));

// ------------------------------------------------------------------------------------------ the runtime
test('I18N: Chinese is the language without a file, and every key of the table resolves', () => {
  const G = gameWith();
  assert.equal(G.I18N.lang, 'zh-CN');
  assert.deepEqual(JSON.parse(JSON.stringify(G.I18N.languages())), [{ id: 'zh-CN', name: '简体中文' }]);
  assert.equal(G.I18N.t('ui.title.start'), '开始游戏');
  assert.equal(G.I18N.t('ui.hint.head', { k: 2, n: 3 }), '提示 2/3');
  assert.equal(G.I18N.t('no.such.key'), 'no.such.key');
  assert.equal(G.I18N.htmlLang(), 'zh-CN');
  assert.ok(G.I18N.unspaced() && G.I18N.dense());
});

test('I18N: a language file translates its keys; every other key falls back to Chinese, one key at a time', () => {
  const G = gameWith(EN);
  assert.equal(G.I18N.languages().map((l) => l.id + '=' + l.name).join(' '), 'zh-CN=简体中文 en=English');
  assert.equal(G.I18N.setLang('en'), 'en');
  assert.equal(G.I18N.t('ui.title.start'), 'Start game');
  assert.equal(G.I18N.t('ui.hint.head', { k: 2, n: 3 }), 'Hint 2/3');
  assert.equal(G.I18N.t('ui.title.reset'), '清除进度');                 // not in the sample
  assert.equal(G.I18N.htmlLang(), 'en');
  assert.ok(!G.I18N.unspaced() && !G.I18N.dense());
  // the game's data is written in the language, in place; what the file lacks stays Chinese
  const mos1 = G.LEVELS.find((l) => l.id === 'mos-1');
  assert.equal(mos1.title, 'Switch on');
  assert.equal(mos1.client, '小伏');
  assert.equal(G.TIERS.find((t) => t.id === 'mos').name, 'Transistors');
  assert.equal(G.LIB.NMOS.name, 'N-type transistor');
  assert.equal(G.CHARACTERS.delta.title, 'Former general');
  assert.match(G.STORY.prologue[0].text, /^The air always carries/);
  assert.match(G.STORY.prologue[1].text, /Latot la Noitcif 发明了量子无线充电/);
  // and back: the Chinese text is the one the game started with
  G.I18N.setLang('zh-CN');
  assert.equal(mos1.title, '接通');
  assert.equal(G.STORY.prologue[0].text, SRC.byKey['story.prologue.1'].zh);
  assert.equal(G.LIB.NMOS.name, 'N 型晶体管');
  // a language the build does not have is Chinese
  assert.equal(G.I18N.setLang('fr'), 'zh-CN');
});

test('I18N: the messages of the logic follow the language (and are Chinese without one)', () => {
  const G = gameWith(EN);
  const lv = G.LEVELS.find((l) => l.id === 'gate-3');
  const zh = G.parseNetlist(lv, 'X1 A B Y NAND\nX2 A B Y NAND').errors.map((e) => e.message).join('|');
  assert.match(zh, /两个/);
  G.I18N.setLang('en');
  const en = G.parseNetlist(lv, 'X1 A B Y NAND\nX2 A B Y NAND').errors.map((e) => e.message).join('|');
  // the sentence is not in the sample (Chinese), the count in it is: 「{cn}个{noun}」 → "{n} {noun}"
  assert.match(en, /2 /);
  assert.doesNotMatch(en, /两个/);
});

test('I18N.format: placeholders, plural forms, {cn}', () => {
  const G = gameWith();
  const f = G.I18N.format;
  assert.equal(f('a {x} b {y}', { x: 1, y: 'z' }, 'en'), 'a 1 b z');
  assert.equal(f('a {x} b {nope}', { x: 1 }, 'en'), 'a 1 b {nope}');
  assert.equal(f('{n?one:# star|other:# stars}', { n: 1 }, 'en'), '1 star');
  assert.equal(f('{n?one:# star|other:# stars}', { n: 3 }, 'en'), '3 stars');
  assert.equal(f('{n?one:# звезда|few:# звезды|many:# звёзд|other:# звезды}', { n: 5 }, 'ru'), '5 звёзд');
  assert.equal(f('{n?one:# звезда|few:# звезды|many:# звёзд|other:# звезды}', { n: 2 }, 'ru'), '2 звезды');
  assert.equal(f('{n?other:#つ}', { n: 1 }, 'ja'), '1つ');
  assert.equal(f('{cn}个{noun}', { cn: '两', n: 2, noun: '输出' }, 'zh-CN'), '两个输出');
  assert.equal(f('{cn}個{noun}', { cn: '两', n: 2, noun: '輸出' }, 'zh-TW'), '兩個輸出');
  assert.equal(f('{cn} {noun}', { cn: '两', n: 2, noun: 'outputs' }, 'en'), '2 outputs');
});

test('I18N.pick: the first of the browser\'s languages the build has', () => {
  const G = gameWith({ en: { name: 'English', strings: {} }, ja: { name: '日本語', strings: {} }, 'pt-BR': { name: 'Português (Brasil)', strings: {} }, 'zh-TW': { name: '繁體中文', strings: {} } });
  const p = G.I18N.pick;
  assert.equal(p(['ja-JP', 'en-US']), 'ja');
  assert.equal(p(['fr-FR', 'en-GB']), 'en');
  assert.equal(p(['pt-PT']), 'pt-BR');
  assert.equal(p(['pt']), 'pt-BR');
  assert.equal(p(['zh-HK', 'en']), 'zh-TW');
  assert.equal(p(['zh-Hant-TW']), 'zh-TW');
  assert.equal(p(['zh-SG', 'en']), 'zh-CN');
  assert.equal(p(['zh']), 'zh-CN');
  assert.equal(p(['fr', 'de']), 'zh-CN');
  assert.equal(p([]), 'zh-CN');
  assert.equal(p('en_US'), 'en');
  // without a Traditional file, Traditional readers get Chinese, not the next language
  assert.equal(gameWith(EN).I18N.pick(['zh-TW', 'en']), 'zh-CN');
  // the order of the list of 设置: Chinese first, then the preset order
  assert.equal(G.I18N.languages().map((l) => l.id).join(' '), ['zh-CN', 'en', 'ja', 'zh-TW', 'pt-BR'].sort((a, b) => Object.keys(G.I18N.NAMES).indexOf(a) - Object.keys(G.I18N.NAMES).indexOf(b)).join(' '));
  assert.equal(G.I18N.languages()[0].id, 'zh-CN');
});

test('I18N.init: ?lang= first, then the saved choice, then the browser, then Chinese', () => {
  const G = gameWith(EN);
  assert.equal(G.I18N.init({ query: 'en', languages: ['zh-CN'] }), 'en');
  assert.equal(G.I18N.init({ query: 'de', languages: ['en-US'] }), 'en');
  assert.equal(G.I18N.init({ query: null, languages: ['de'] }), 'zh-CN');
  assert.equal(G.I18N.init({ query: 'xx-pseudo' }), 'xx-pseudo');
  assert.equal(G.I18N.htmlLang(), 'en');
  assert.equal(G.I18N.init({}), 'zh-CN');
});

test('the pseudo language: no Chinese character is left, placeholders and marks and technical words stay', () => {
  const G = gameWith();
  const ps = G.I18N.pseudo;
  const han = /[\u3400-\u9fff]/;
  SRC.list.forEach((e) => {
    const out = ps(e.zh);
    assert.ok(!han.test(out), e.key + ' → ' + out);
    assert.deepEqual(I.placeholders(out).map((p) => p.name).sort(), I.placeholders(e.zh).map((p) => p.name).sort(), e.key);
    (e.zh.match(/<\/?b>|\[[A-Za-z0-9+]+\]/g) || []).forEach((m) => assert.ok(out.includes(m), e.key + ' keeps ' + m));
  });
  assert.ok(ps('删除').length >= 8, 'a short label grows the most');
  assert.match(ps('把 NAND 的输出接到 Y'), /NAND.*Y$/);
  G.I18N.setLang('xx-pseudo');
  assert.ok(!han.test(G.LEVELS[0].title + G.LEVELS[0].brief + G.STORY.prologue[0].text + G.I18N.t('ui.title.start')));
  assert.ok(!G.I18N.languages().some((l) => l.id === 'xx-pseudo'), 'not a language of the list');
});

test('keys: unique, well formed, and the table has no key the data also has', () => {
  const seen = {};
  SRC.list.forEach((e) => {
    assert.match(e.key, /^[a-z]+\.[A-Za-z0-9_.-]+$/, e.key);
    assert.ok(!seen[e.key], 'twice: ' + e.key);
    seen[e.key] = true;
    assert.equal(typeof e.zh, 'string');
    assert.ok(e.zh.length > 0, e.key);
  });
  assert.ok(SRC.list.length > 900);
  // every key the code asks for exists (t('…') / tx('…') / T('…') with a literal key)
  const table = B.assemble().I18N_ZH;
  // (v1.6: analog.js; paper.js asks for only a few)
  ['ui.js', 'logic.js', 'editor.js', 'analog.js', 'ui-analog.js'].forEach((f) => {
    const code = fs.readFileSync(path.join(ROOT, 'src', f), 'utf8');
    const re = /\b(?:tx|T|txList|cmt|I18N\.t)\(\s*'([a-z]+\.[A-Za-z0-9_.-]+)'/g;
    let m, n = 0;
    while ((m = re.exec(code))) { n++; if (!/\.$/.test(m[1])) assert.ok(Object.prototype.hasOwnProperty.call(table, m[1]) || Object.keys(table).some((k) => k.indexOf(m[1] + '.') === 0), f + ' asks for ' + m[1]); }
    assert.ok(n > 5, f);
  });
});

test('the source files hold no Chinese outside the table: ui.js, editor.js and (v1.6) the files of the analog levels', () => {
  const han = /[\u3400-\u9fff]/;
  const strip = (code) => code.replace(/\/\*[\s\S]*?\*\//g, '').split('\n').map((l) => l.replace(/(^|[^:'"`\\])\/\/.*$/, '$1')).join('\n');
  // nothing but the regular expressions that read Chinese text
  ['ui.js', 'editor.js', 'solver.js', 'analog.js', 'paper.js', 'ui-analog.js'].forEach((f) => {
    const bad = strip(fs.readFileSync(path.join(ROOT, 'src', f), 'utf8')).split('\n')
      .filter((l) => han.test(l) && !/_RE\s*=|\.replace\(\/|\.test\(|\.match\(\/|\.split\(\//.test(l));
    assert.deepEqual(bad.map((l) => l.trim().slice(0, 100)), [], f);
  });
});

// ------------------------------------------------------------------------------------------ the checker
test('check: the sample of the tests is clean', () => {
  const { report } = I.checkFiles([path.join(FIX_DIR, 'en.json')], SRC, { fileLang: 'en' });
  assert.equal(msgs(report.errors), '');
  assert.equal(msgs(report.warnings), '');
  assert.equal(report.used, Object.keys(EN.en.strings).length);
  assert.equal(report.missing, SRC.list.length - report.used);
  assert.match(I.reportText('en.json', report), /0 处错误，0 条提醒/);
});

test('check: shape — format, lang, name, strings, values', () => {
  assert.ok(has(check({}, { format: 'spice-i18n-source' }).errors, '', /format/));
  assert.ok(has(check({}, { lang: 'zh-CN' }).errors, '', /zh-CN/));
  assert.ok(has(check({}, { lang: 'English' }).errors, '', /语言代码/));
  assert.ok(has(I.checkPack({ format: 'spice-i18n', lang: 'en' }, SRC, {}).errors, '', /strings/));
  assert.ok(has(I.checkPack(pack({}, { lang: 'pl', name: undefined }), SRC, {}).errors, '', /name/));
  assert.equal(I.checkPack(pack({}, { lang: 'pl', name: 'Polski' }), SRC, {}).errors.length, 0);
  assert.ok(has(I.checkPack(pack({}), SRC, { lang: 'ja' }).errors, '', /一致/));
  const r = check({ [key('ui.title.start')]: 5, [key('ui.title.levels')]: null });
  assert.ok(has(r.errors, 'ui.title.start', /一段文字/));
  assert.ok(has(r.errors, 'ui.title.levels', /一段文字/));
});

test('check: unknown keys are ignored with a warning; an empty text is not a translation', () => {
  const r = check({ 'ui.title.nope': 'x', [key('ui.title.start')]: 'Start', [key('ui.title.levels')]: '   ' });
  assert.equal(r.errors.length, 0, msgs(r.errors));
  assert.equal(r.unknown, 1);
  assert.ok(r.warnings.some((w) => /ui\.title\.nope|不认识/.test(w.key + w.message)));
  assert.deepEqual(Object.keys(r.strings), ['ui.title.start']);
});

test('check: a translation of another Chinese text is out of date — not used, reported, kept', () => {
  const r = check({ 'ui.title.start#000000': 'Old start', [key('ui.title.levels')]: 'Levels' });
  assert.equal(r.errors.length, 0, msgs(r.errors));
  assert.equal(r.stale, 1);
  assert.deepEqual(r.staleKeys, ['ui.title.start']);
  assert.deepEqual(Object.keys(r.strings), ['ui.title.levels']);
  assert.match(I.reportText('x', r), /原文改过/);
  // a key without a mark is trusted
  assert.equal(check({ 'ui.title.start': 'Start' }).strings['ui.title.start'], 'Start');
  // the file the tool writes keeps the old translation under its old mark, so the next export can show it
  const doc = I.packDoc('en', 'English', {}, r.strings, SRC, r.staleItems);
  assert.equal(doc.strings['ui.title.start#000000'], 'Old start');
});

test('check: a line of a list that moved is found by its mark (a line was inserted before it)', () => {
  const e2 = SRC.byKey['story.prologue.2'], e3 = SRC.byKey['story.prologue.3'];
  // the file numbers the lines one too high: what it calls .3 is the game's .2
  const r = check({ ['story.prologue.3#' + e2.mark]: 'Second line.', ['story.prologue.4#' + e3.mark]: 'Third line.' });
  assert.equal(r.errors.length, 0, msgs(r.errors));
  assert.equal(r.strings['story.prologue.2'], 'Second line.');
  assert.equal(r.strings['story.prologue.3'], 'Third line.');
  assert.equal(r.moved, 2);
});

test('check: placeholders — missing, unknown, renamed are errors', () => {
  const k = key('ui.hint.head');                    // 「提示 {k}/{n}」
  assert.equal(check({ [k]: 'Hint {k}/{n}' }).errors.length, 0);
  assert.equal(check({ [k]: 'Hint {k} of {n}' }).errors.length, 0);
  assert.ok(has(check({ [k]: 'Hint {k}' }).errors, 'ui.hint.head', /\{n\}/));
  assert.ok(has(check({ [k]: 'Hint {k}/{n} {x}' }).errors, 'ui.hint.head', /\{x\}/));
  assert.ok(has(check({ [k]: 'Hint {K}/{n}' }).errors, 'ui.hint.head'));
  assert.ok(has(check({ [k]: 'Hint ｛k｝/{n}' }).errors, 'ui.hint.head'));
  // plural forms: the name must be a placeholder of the string, "other" must be there
  assert.equal(check({ [key('ui.hint.intro')]: '{n?one:# hint|other:# hints}, from light to deep.' }).errors.length, 0);
  assert.ok(has(check({ [key('ui.hint.intro')]: '{n?one:# hint}, from light to deep.' }).errors, 'ui.hint.intro', /other/));
  // {cn} may become {n}
  assert.equal(check({ [key('logic.counted')]: '{n} {noun}' }).errors.length, 0);
  assert.ok(has(check({ [key('logic.counted')]: '{n}' }).errors, 'logic.counted', /noun/));
});

test('check: technical words — part types, pin and signal names must stay in goals, hints, messages', () => {
  const g = SRC.byKey['level.mos-1.goal'];          // 「Y = A：…」
  assert.equal(check({ [key('level.mos-1.goal')]: 'Y = A: lamp on at 1, off at 0.' }).errors.length, 0);
  const r = check({ [key('level.mos-1.goal')]: 'The lamp follows the switch: on at 1, off at 0.' });
  assert.ok(has(r.errors, 'level.mos-1.goal', /Y|A/), msgs(r.errors) + ' / ' + g.zh);
  // a part's tip keeps its pin names
  const tip = check({ [key('part.NMOS.tip')]: 'When the gate is 1 it conducts between drain and source.' });
  assert.ok(has(tip.errors, 'part.NMOS.tip', /G|D|S/), msgs(tip.errors));
  const p = 'level.mos-3s3.hints.3';
  const withName = SRC.byKey[p].zh.replace(/P 管/g, 'PMOS');
  assert.deepEqual(check({ [key(p)]: withName }).errors, []);
  assert.ok(has(check({ [key(p)]: withName.replace(/PMOS/g, 'NMOS') }).errors, p, /记号 P/));
  // a story line may lose a Latin word: a warning, not an error
  const st = SRC.list.find((e) => e.kind === 'story' && /Rewop/.test(e.zh));
  const sr = check({ [st.key + '#' + st.mark]: 'He said nothing at all about it.' });
  assert.equal(sr.errors.length, 0, msgs(sr.errors));
  assert.ok(has(sr.warnings, st.key, /Rewop/), msgs(sr.warnings));
});

test('check: marks, line breaks, markdown, Chinese left over, length — warnings a person can act on', () => {
  // <b>…</b> lost
  assert.ok(has(check({ [key('ui.title.tagline2')]: 'Start from one transistor and build a computer.' }).warnings, 'ui.title.tagline2', /<b>/));
  // a key cap lost
  const cap = SRC.list.find((e) => /\[[A-Za-z]+\]/.test(e.zh));
  assert.ok(cap, 'a string with a key cap');
  assert.ok(check({ [cap.key + '#' + cap.mark]: 'Press the key.' + I.placeholders(cap.zh).map((p) => ' {' + p.name + '}').join('') }).warnings.some((w) => w.key === cap.key));
  // markdown and a line break that the Chinese does not have
  const w = check({ [key('ui.title.tagline1')]: '**Static** fills the air,\nand the grid sees every chip.' }).warnings;
  assert.ok(has(w, 'ui.title.tagline1', /\*\*/), msgs(w));
  assert.ok(has(w, 'ui.title.tagline1', /换行/), msgs(w));
  // Chinese left in an English text
  assert.ok(has(check({ [key('ui.title.start')]: 'Start 游戏' }).warnings, 'ui.title.start', /中文|汉字/));
  assert.equal(I.checkPack(pack({ [key('ui.title.start')]: 'ゲーム開始' }, { lang: 'ja' }), SRC, {}).warnings.length, 0);
  // a label much longer than its box
  const tight = SRC.list.find((e) => CTX.describe(e, SRC.G).max);
  assert.ok(tight, 'a string with a length limit');
  const long = check({ [tight.key + '#' + tight.mark]: 'An extraordinarily long label that will never fit in the box it was written for' + I.placeholders(tight.zh).map((p) => ' {' + p.name + '}').join('') });
  assert.ok(has(long.warnings, tight.key, /长|宽/), msgs(long.warnings));
  // 「」 names a button: the name in the sentence should be the one the button has in this file
  const ref = SRC.list.find((e) => /「设置」/.test(e.zh));
  assert.ok(ref, 'a string that names 「设置」');
  const body = (name) => check({ [key('ui.settings.title')]: 'Settings', [ref.key + '#' + ref.mark]: 'It is under "' + name + '".' + I.placeholders(ref.zh).map((p) => ' {' + p.name + '}').join('') }).warnings;
  assert.ok(!has(body('Settings'), ref.key, /设置|Settings/), msgs(body('Settings')));
  assert.ok(has(body('Options'), ref.key, /Settings/), msgs(body('Options')));
});

test('check: a quoted control belongs to the current exercise', () => {
  const cases = [
    ['level.cpu-5.tutorial.3', 'ui.prog.hear', 'To', 'asm.IN', 'Read', 'R2 + 3'],
    ['level.mc-3.hints.1', 'mc.share.say.inv', 'Invalidate', 'mod.f.b.inv', 'Revoke', ''],
    ['level.mod-3.hints.2', 'mod.b.op.copy', 'Copy', 'asm.MOV', 'Move', '']
  ];
  for (const [field, actual, label, other, unrelated, suffix] of cases) {
    const warnings = text => check({
      [key(field)]: text + ' ' + suffix, [key(actual)]: label, [key(other)]: unrelated
    }).warnings.filter(w => w.key === field && w.message.includes('原文引用'));
    assert.deepEqual(warnings(label), [], field);
    assert.ok(warnings(unrelated).some(w => w.message.includes(actual)), field);
  }
  const pins = check({ [key('fpga.slice.io')]: 'Pins', [key('level.mos-1.tutorial.3')]: 'Connect pin A to pin Y.' });
  assert.ok(!has(pins.warnings, 'level.mos-1.tutorial.3', /fpga\.slice\.io/));
  const inv = check({ [key('mc.share.say.inv')]: '喊作廢', [key('level.mc-3.hints.1')]: '改數的時候要喊「作廢」。' }, { lang: 'zh-TW' });
  assert.ok(!has(inv.warnings, 'level.mc-3.hints.1', /mc\.share\.say\.inv/));
});

test('check: an answer as a model gives it — code fences, several parts, text around the JSON', () => {
  const a = '好的，这是第 1 部分：\n```json\n' + JSON.stringify(pack({ [key('ui.title.start')]: 'Start' })) + '\n```\n';
  const b = '```json\n' + JSON.stringify(pack({ [key('ui.title.levels')]: 'Levels' }, { glossary: { 关卡: 'level' } })) + '\n```\n继续吗？';
  const ra = I.readAnswer(a + '\n' + b);
  assert.equal(ra.parts.length, 2);
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'a.txt'), a);
  fs.writeFileSync(path.join(dir, 'b.txt'), b);
  const { report } = I.checkFiles([path.join(dir, 'a.txt'), path.join(dir, 'b.txt')], SRC, {});
  assert.equal(msgs(report.errors), '');
  assert.deepEqual(Object.keys(report.strings).sort(), ['ui.title.levels', 'ui.title.start']);
  assert.deepEqual(report.glossary, { 关卡: 'level' });
  // not JSON at all, and a cut-off answer: an error that says what to do
  fs.writeFileSync(path.join(dir, 'c.txt'), '{ "format": "spice-i18n", "lang": "en", "strings": { "ui.title.start": "Sta');
  const bad = I.checkFiles([path.join(dir, 'c.txt')], SRC, {}).report;
  assert.ok(bad.errors.length > 0);
  assert.match(msgs(bad.errors), /JSON|截断|不完整/);
});

// ------------------------------------------------------------------------------------------ export
test('export: text/i18n/source.zh-CN.json and its parts are what the tool writes now (run: node tools/i18n.js export)', () => {
  const files = I.exportSource(SRC, {});
  Object.keys(files).forEach((name) => {
    const p = path.join(I.DIR, name);
    assert.ok(fs.existsSync(p), name + ' is missing: node tools/i18n.js export');
    assert.equal(fs.readFileSync(p, 'utf8'), files[name], name + ' is out of date: node tools/i18n.js export');
  });
  const onDisk = fs.readdirSync(path.join(I.DIR, 'parts')).filter((f) => /\.json$/.test(f)).map((f) => 'parts/' + f).sort();
  assert.deepEqual(onDisk, Object.keys(files).filter((f) => /^parts\//.test(f)).sort());
});

test('export: every string once, with where it shows; the parts cover the file and keep scenes whole', () => {
  const files = I.exportSource(SRC, {});
  const doc = JSON.parse(files[I.SOURCE_NAME]);
  assert.equal(doc.format, 'spice-i18n-source');
  assert.equal(doc.lang, 'zh-CN');
  assert.deepEqual(Object.keys(doc.strings), Array.from(SRC.list, (e) => e.key + '#' + e.mark));
  Object.keys(doc.strings).forEach((k) => {
    const e = doc.strings[k];
    assert.equal(typeof e.zh, 'string');
    assert.ok(e.where && typeof e.where === 'string', k + ' says where it shows');
  });
  const story = Object.keys(doc.strings).filter((k) => /^story\./.test(k));
  assert.ok(story.every((k) => doc.strings[k].who), 'every story line names its speaker');
  const parts = Object.keys(files).filter((f) => /^parts\//.test(f)).map((f) => JSON.parse(files[f]));
  assert.ok(parts.length >= 2);
  assert.deepEqual([].concat(...parts.map((p) => Object.keys(p.strings))), Object.keys(doc.strings));
  parts.forEach((p, i) => assert.equal(p.part, (i + 1) + '/' + parts.length));
  // a scene (and a level's own strings) is never cut in two
  const unit = (k) => (k.match(/^story\.(.+)\.\d+#/) || k.match(/^level\.([^.]+)\./) || [])[1];
  for (let i = 1; i < parts.length; i++) {
    const last = Object.keys(parts[i - 1].strings).pop(), first = Object.keys(parts[i].strings)[0];
    if (unit(last) && unit(first)) assert.notEqual(unit(last), unit(first), 'part ' + i + ' ends inside ' + unit(last));
  }
  // --parts N
  assert.equal(Object.keys(I.exportSource(SRC, { parts: 3 })).filter((f) => /^parts\//.test(f)).length, 3);
});

test('export --lang: what a language still lacks; nothing when it is whole', () => {
  const dir = tmp();
  fs.copyFileSync(path.join(FIX_DIR, 'en.json'), path.join(dir, 'en.json'));
  const todo = I.exportTodo('en', SRC, { dir });
  assert.equal(todo.count, SRC.list.length - Object.keys(EN.en.strings).length);
  const first = JSON.parse(todo.files[Object.keys(todo.files)[0]]);
  assert.equal(first.for, 'en');
  assert.ok(first.glossary_so_far && first.glossary_so_far['晶体管'] === 'transistor', 'the glossary so far goes with the rest');
  assert.ok(!Object.keys(first.strings).some((k) => /^ui\.title\.start#/.test(k)));
  // a new language: everything
  assert.equal(I.exportTodo('ja', SRC, { dir }).count, SRC.list.length);
});

test('round trip: export → an answer for every key → check → merge → build → every key resolves in the game', () => {
  const dir = tmp();
  // the "translation": the Chinese text itself, marked, as an answer in two parts (a Traditional Chinese file,
  // so that Chinese characters are no leftover)
  const files = I.exportSource(SRC, { parts: 2 });
  const answers = Object.keys(files).filter((f) => /^parts\//.test(f)).map((f, i) => {
    const part = JSON.parse(files[f]);
    const strings = {};
    Object.keys(part.strings).forEach((k) => { strings[k] = '〔' + part.strings[k].zh + '〕'; });
    const p = path.join(dir, 'answer-' + (i + 1) + '.txt');
    fs.writeFileSync(p, '```json\n' + JSON.stringify({ format: 'spice-i18n', version: 1, lang: 'zh-TW', name: '繁體中文', glossary: i ? {} : { 晶体管: '電晶體' }, strings }, null, 1) + '\n```\n');
    return p;
  });
  // check: no error
  const chk = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'i18n.js'), 'check', ...answers], { encoding: 'utf8', env: ENV });
  assert.equal(chk.status, 0, chk.stdout + chk.stderr);
  assert.match(chk.stdout, /0 处错误/);
  // merge into <dir>/zh-TW.json
  const mg = spawnSync(process.execPath, [path.join(ROOT, 'tools', 'i18n.js'), 'merge', ...answers, '--dir', dir], { encoding: 'utf8', env: ENV });
  assert.equal(mg.status, 0, mg.stdout + mg.stderr);
  const merged = JSON.parse(fs.readFileSync(path.join(dir, 'zh-TW.json'), 'utf8'));
  assert.equal(Object.keys(merged.strings).length, SRC.list.length);
  assert.deepEqual(merged.glossary, { 晶体管: '電晶體' });
  // nothing left to translate
  assert.equal(I.exportTodo('zh-TW', SRC, { dir }).count, 0);
  // build with that folder
  const out = path.join(dir, 'game.html');
  const log = console.log; const lines = [];
  console.log = (...a) => lines.push(a.join(' '));
  try { B.build({ i18nDir: dir, out }); } finally { console.log = log; }
  assert.match(lines.join('\n'), /zh-TW/);
  const html = fs.readFileSync(out, 'utf8');
  assert.ok(html.includes('SPICE.I18N_PACKS'));
  assert.ok(html.includes('繁體中文'));
  // in the game every key resolves to its translation, the data included
  const G = gameWith(I.loadPacks(B.assemble(), { dir }).packs);
  assert.equal(G.I18N.setLang('zh-TW'), 'zh-TW');
  const warn = console.warn; const warned = [];
  console.warn = (...a) => warned.push(a.join(' '));
  try { SRC.list.forEach((e) => assert.equal(G.I18N.format(G.I18N.t(e.key), {}), '〔' + e.zh + '〕', e.key)); } finally { console.warn = warn; }
  assert.deepEqual(warned, []);
  assert.equal(G.LEVELS[0].title, '〔' + SRC.byKey['level.' + G.LEVELS[0].id + '.title'].zh + '〕');
  assert.equal(G.STORY.epilogue[G.STORY.epilogue.length - 1].text, '〔' + SRC.byKey['story.epilogue.' + G.STORY.epilogue.length].zh + '〕');
  // the levels still pass with their solutions: a translation changes no circuit
  G.LEVELS.slice(0, 6).forEach((l) => assert.ok(G.runLevel(l, l.solution).passed, l.id));
});

// ------------------------------------------------------------------------------------------ the build
test('build: without a language file the game has Chinese alone', () => {
  assert.deepEqual(B.i18nPacks(B.assemble(), { quiet: true, i18nDir: tmp() }), {});
});

test('i18n: display and audio settings are exported for language packs', () => {
  const keys = ['master', 'music', 'effects', 'resolution', 'auto', 'resolutionDesc'].map(k => 'ui.settings.' + k);
  keys.forEach(k => assert.ok(SRC.byKey[k] && SRC.byKey[k].zh, k));
});

test('build: a file with errors stops the build and says which file; warnings do not', () => {
  const dir = tmp();
  fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify(pack({ [key('ui.hint.head')]: 'Hint {k}' })));
  const log = console.log; console.log = () => {};
  try {
    assert.throws(() => B.i18nPacks(B.assemble(), { i18nDir: dir }), (e) => /en\.json/.test(e.message) && /tools\/i18n\.js check/.test(e.message));
    fs.writeFileSync(path.join(dir, 'en.json'), JSON.stringify(pack({ [key('ui.hint.head')]: 'Hint {k}/{n}', 'ui.nope': 'x', 'ui.title.start#000000': 'Old' })));
    const packs = B.i18nPacks(B.assemble(), { i18nDir: dir });
    assert.deepEqual(Object.keys(packs), ['en']);
    assert.deepEqual(packs.en.strings, { 'ui.hint.head': 'Hint {k}/{n}' });
    assert.equal(packs.en.name, 'English');
    // files that are not a language are left alone: the exported source, notes, a todo folder
    fs.writeFileSync(path.join(dir, 'source.zh-CN.json'), '{}');
    fs.writeFileSync(path.join(dir, 'zh-CN.json'), '{}');
    fs.writeFileSync(path.join(dir, 'notes.txt'), 'x');
    assert.deepEqual(Object.keys(B.i18nPacks(B.assemble(), { i18nDir: dir })), ['en']);
  } finally { console.log = log; }
});

test('the prompt for the translator prints the glossary as it is, every language of the list, and what is true of the game now', () => {
  const prompt = fs.readFileSync(path.join(I.DIR, 'PROMPT-translate.md'), 'utf8').replace(/\r\n/g, '\n');
  CTX.GLOSSARY.forEach((g) => assert.ok(prompt.includes('\n| ' + g.zh + ' | ' + g.note + ' |\n'), 'the glossary of the prompt lacks, or tells otherwise: ' + g.zh));
  assert.equal(new Set(CTX.GLOSSARY.map((g) => g.zh)).size, CTX.GLOSSARY.length, 'no term twice');
  const G = B.assemble();
  Object.keys(G.I18N.NAMES).filter((id) => id !== 'zh-CN').forEach((id) => assert.ok(prompt.includes('`' + id + '`'), 'the prompt has no note for ' + id));
  assert.ok(prompt.includes('spice-i18n'));
  assert.doesNotMatch(prompt, /\{\{|TODO/);
  // a term that no text has would only cost the translator time
  const zh = SRC.list.map((e) => e.zh).join('\n');
  CTX.GLOSSARY.forEach((g) => assert.ok(zh.includes(g.zh), 'no text of the game has the term ' + g.zh));
  // the number of levels, the names of the tiers, the last line of the story
  const note = (term) => CTX.GLOSSARY.find((g) => g.zh === term).note;
  assert.ok(note('主线').startsWith(G.LEVELS.filter((l) => l.side == null).length + ' 关'), note('主线'));
  G.TIERS.forEach((t) => assert.ok(note('层级').includes(t.name), '层级: ' + t.name));
  assert.ok(prompt.includes('“' + G.STORY.epilogue[G.STORY.epilogue.length - 1].text + '”'), 'the ending line');
  // the board and the 打印纸 write their numbers in one way in every language: the prompt gives it as the engine does
  const A = G.analog;
  [A.show(4700, 'Ω'), A.show(1.2e-3, 'A'), A.show(25e-6, 'm'), A.show(913e-6, 'W')].forEach((v) => assert.ok(prompt.includes('`' + v + '`'), 'numbers with units: ' + v));
});
