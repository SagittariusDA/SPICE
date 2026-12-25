// Inline src/ into a single self-contained HTML file: dist/SPICE-MVP.html
//   node build.js              the game
//   node build.js --fixtures   the game plus the fixture side levels of tests/fixtures/side-levels/, written to
//                              dist/SPICE-fixtures.html (for tests/e2e-side.js; never part of the normal build)
'use strict';
const fs = require('fs');
const path = require('path');

const SRC = path.join(__dirname, 'src');
// All narrative text: an independent JSON file (format: docs/CONTRACT.md §10), inlined as SPICE.STORY_TEXT
// right before story.js, which turns it into SPICE.TIERS / CHARACTERS / LEVEL_STORY / STORY.
const STORY_TEXT = path.join(__dirname, 'text', 'story.zh-CN.json');
// The pictures (docs/CONTRACT.md §12): art/<slot>.<ext> is inlined as SPICE.ART and shown in place of the drawing of
// src/portraits.js. The prompts (text/PROMPT-rewrite-story.md, art/PROMPT-portraits.md) are files for the owner to
// hand to another model: they are not part of the game.
const ART_DIR = path.join(__dirname, 'art');
const ART_MIRROR_NAME = 'mirror.txt'; // slots whose picture the game shows mirrored (one name per line; # starts a comment)
const ART_SKIP = ['README.md', 'PROMPT-portraits.md', ART_MIRROR_NAME]; // in art/ but not slot files (so is every folder, e.g. art/reference/)
const OUT = path.join(__dirname, 'dist', 'SPICE-MVP.html');
const OUT_FIXTURES = path.join(__dirname, 'dist', 'SPICE-fixtures.html');
// the fixture side levels (tests only): level files and their text, in the format of text/side-<group>.json
const FIXTURE_DIR = path.join(__dirname, 'tests', 'fixtures', 'side-levels');
const FIXTURE_TEXT = path.join(FIXTURE_DIR, 'side-fixture.json');
// Load order is part of the contract. Level data is split: shared helpers, one file per level
// (any order: the assembler sorts them), all narrative text, then the assembler levels.js.
// Main and side levels (CONTRACT §13) are all files of src/levels/; opts.extraLevelDirs adds the fixtures.
function levelFiles(opts) {
  const own = fs.readdirSync(path.join(SRC, 'levels'))
    .filter(f => /\.js$/.test(f) && f !== '_lib.js').sort().map(f => 'levels/' + f);
  const extra = [];
  ((opts && opts.extraLevelDirs) || []).forEach(dir => fs.readdirSync(dir).filter(f => /\.js$/.test(f) && f !== '_lib.js').sort()
    .forEach(f => extra.push('@file:' + path.join(dir, f))));
  return own.concat(extra);
}
// v1.8 (tiers 8 to 12): files picked up by their names, so that a tier needs no line here (CONTRACT §15): src/i18n/zh-CN/<tier>.js adds
// strings to SPICE.I18N_ZH, src/stages/<kind>-engine.js and <kind>-view.js are the two halves of a stage.
function filesOf(dir, end) {
  const d = path.join(SRC, dir);
  return fs.existsSync(d) ? fs.readdirSync(d).filter(f => f.endsWith(end)).sort().map(f => dir + '/' + f) : [];
}
const stringFiles = () => ['i18n/zh-CN.js', '../cinematics/cuts.js', ...filesOf('i18n/zh-CN', '.js')];
const ruleFiles = () => ['logic.js', 'solver.js', 'analog.js', 'isa.js', 'bus.js', 'stage.js', ...filesOf('stages', '-engine.js')];
const scripts = (opts) => [...stringFiles(), '@i18n-packs', 'i18n.js', ...ruleFiles(), 'levels/_lib.js', ...levelFiles(opts), '@story-text', 'textpack.js', 'story.js', 'levels.js', '@media', 'media.js', 'score.js', 'music.js', 'interludes.js', 'wire-routing.js', 'editor.js', 'editor-bus.js', 'portraits.js', '@art', 'artpack.js', 'transition.js', 'paper.js', 'ui-analog.js', 'ui-program.js', 'ui-stage.js', ...filesOf('stages', '-view.js'), 'listing.js', 'hint-dock.js', 'ui.js'];

// Keep file:// play fully offline. Only compressed backgrounds go into the release.
function mediaData(opts) {
  const url = (file, mime) => 'data:' + mime + ';base64,' + fs.readFileSync(file).toString('base64');
  const art = opts.artDir || ART_DIR;
  const picture = (file) => {
    const p = path.join(art, file);
    return fs.existsSync(p) ? url(p, 'image/webp') : '';
  };
  return {
    title: picture('posters/SPICE-Title-16x9.webp'),
    skyline: picture('scenes/skyline.webp'),
    skylinePortrait: picture('scenes/skyline-portrait.webp'),
    workshop: picture('scenes/workshop.webp')
  };
}

// Inert templates keep 9 large base64 strings out of the program. Players create
// temporary blob URLs only for the songs and film they are actually playing.
function soundtrack(game) {
  const Score = require('./src/score.js');
  const asset = (id, mime, file) => {
    if (!/^[a-z0-9-]+$/.test(id)) throw new Error('bad media id: ' + id);
    const bytes = fs.readFileSync(path.join(__dirname, file));
    if (!bytes.length) throw new Error('empty game media: ' + file);
    return '<template id="spice-av-' + id + '" data-mime="' + mime + '">' + bytes.toString('base64') + '</template>';
  };
  const audio = Object.entries(Score.tracks).map(([id, track]) => asset(id, 'audio/mpeg', 'music/Masters/' + track.file + '.mp3'));
  const main = game.MAIN_LEVELS;
  const video = game.CUTS.map(c => {
    if (!main.some((l, i) => Score.cutAfter(game.CUTS, l, main[i + 1]) === c)) throw new Error('missing act boundary: ' + c.id);
    return asset(c.id, 'video/mp4', 'cinematics/ingame/' + c.id + '.mp4');
  });
  return audio.concat(video).join('\n');
}

// The built-in story text: text/story.zh-CN.json with the side levels' text (text/side-*.json, partial packs with
// client / brief / fact per side level, CONTRACT §13) merged over it in name order; opts.extraText adds more such
// files (the fixtures). A parse error names the file, the line and the column. Every level file must have its
// text: a level without text is an error, like anything else the validator calls an error.
function storyText(opts) {
  if (!fs.existsSync(STORY_TEXT)) throw new Error('missing text file: text/story.zh-CN.json');
  // one validator for the build and tools/check-text.js (CONTRACT §10): errors stop the build
  const TextPack = require('./src/textpack.js').TextPack;
  const pack = TextPack.loadBuiltin({ extra: (opts && opts.extraText) || [] });
  const res = TextPack.validate(pack, null, { levelIds: require('./src/textpack.js').TextPack.levelFileIds(opts) });
  const show = (list) => list.map(i => '  ' + (i.path ? i.path + ': ' : '') + i.message).join('\n');
  const what = 'the story text (text/story.zh-CN.json + text/side-*.json)';
  if (res.warnings.length && !(opts && opts.quiet)) console.warn(what + ': ' + res.warnings.length + ' warning(s)\n' + show(res.warnings));
  if (res.errors.length) throw new Error(what + ' has ' + res.errors.length + ' error(s) (node tools/check-text.js lists them):\n' + show(res.errors));
  // v1.5: story slots that are still empty (待补) do not stop the build: the game skips them
  if (res.todo.length && !(opts && opts.quiet)) console.log('note: ' + res.todo.length + ' story slot(s) still empty (待补; node tools/check-text.js lists them)');
  return pack;
}

// A value as a JavaScript literal that is safe inside an inline <script>, whatever text it holds. It is JSON,
// so quotes, backslashes, backticks, ${…} and line breaks are plain data; every "<" is written as \u003c, so
// the text can never spell </script>, <script or <!-- (which would end or derail the script element); and
// U+2028 / U+2029, which JSON allows raw but older JavaScript engines do not, are escaped.
function jsLiteral(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
}
// → a script that sets SPICE[name] = value
function dataScript(name, value) {
  return '(function (root) { (root.SPICE = root.SPICE || {}).' + name + ' = ' + jsLiteral(value) + '; })(typeof globalThis !== \'undefined\' ? globalThis : this);';
}
// art/ → { art: { <slot>: data: URL }, flip: { <slot>: true }, notes: [string] }. A folder that is not there gives
// no art. Two files for one slot, a file whose bytes are not what its name says, a slot file that cannot be read, or
// a name in art/mirror.txt that is not a slot stop the build; a file that is not a slot file is only noted
// (readable or not), and so is a slot in art/mirror.txt that has no picture.
function artData(dir) {
  dir = dir || ART_DIR;
  const A = require('./src/artpack.js').ArtPack;
  const out = { art: {}, flip: {}, notes: [] };
  const from = {};
  const stop = (msg) => { const e = new Error(msg); e.artPack = true; return e; };
  const names = fs.existsSync(dir) && fs.statSync(dir).isDirectory() ? fs.readdirSync(dir).sort() : [];
  names.forEach((name) => {
    const file = path.join(dir, name);
    if (name[0] === '.' || ART_SKIP.includes(name)) return;
    // the name decides first: only a slot file can stop the build
    const slot = A.slotOf(name), mime = A.EXT_MIME[A.extOf(name)];
    const isSlotFile = !!(slot && mime);
    let stat = null;
    try { stat = fs.statSync(file); } catch (e) { if (isSlotFile) throw stop('art/' + name + ' cannot be read (a link to a file that is gone?). Remove it or fix it.'); }
    if (stat && stat.isDirectory()) return;
    if (!isSlotFile) {
      out.notes.push('art/' + name + ' is not a slot file and was left out (slot files: ' + A.SLOTS.join(', ') + ' + .png .webp .jpg .jpeg .svg)');
      return;
    }
    if (from[slot]) throw stop('art/ has two files for the slot "' + slot + '": ' + from[slot] + ' and ' + name + '. Keep one.');
    const bytes = fs.readFileSync(file);
    const kind = A.sniff(bytes), want = mime === 'image/svg+xml' ? 'svg' : mime.slice(6);
    if (kind !== want) throw stop('art/' + name + ' is not a ' + want.toUpperCase() + ' file' + (kind ? ' (it looks like ' + kind.toUpperCase() + ')' : '') + '. Fix the file or its extension.');
    if (bytes.length > 1024 * 1024) out.notes.push('art/' + name + ' is ' + (bytes.length / 1048576).toFixed(1) + ' MB and is inlined as it is: a ' + (slot === 'title' ? '1024×1280' : '1024×1024') + ' WebP is usually under 0.3 MB');
    from[slot] = name;
    out.art[slot] = 'data:' + mime + ';base64,' + bytes.toString('base64');
  });
  const mirrorFile = path.join(dir, ART_MIRROR_NAME);
  if (fs.existsSync(mirrorFile) && fs.statSync(mirrorFile).isFile()) {
    let text;
    try { text = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(mirrorFile)); } catch (e) { throw stop('art/' + ART_MIRROR_NAME + ' is not UTF-8. Save it as UTF-8.'); }
    text.replace(/^\uFEFF/, '').split(/\r?\n/).forEach((line, i) => {
      line.replace(/#.*$/, '').split(/[\s,]+/).filter(Boolean).forEach((word) => {
        const slot = word.toLowerCase();
        if (!A.SLOTS.includes(slot)) throw stop('art/' + ART_MIRROR_NAME + ' line ' + (i + 1) + ': "' + word + '" is not a slot (slots: ' + A.SLOTS.join(', ') + ').');
        if (!out.art[slot]) { out.notes.push('art/' + ART_MIRROR_NAME + ' names "' + slot + '", but art/ has no picture for it: nothing is mirrored (the built-in drawing already faces the right way)'); return; }
        out.flip[slot] = true;
      });
    });
  }
  return out;
}

// The other languages: text/i18n/<lang>.json (CONTRACT §14), each a keyed overlay over the Chinese text. One
// checker for the build and for `node tools/i18n.js check` (tools/i18n.js): an error stops the build, warnings
// are counted, and a key that a file does not translate (or whose Chinese text has changed since) shows Chinese.
// → { <lang>: { name, strings: { key: text } } }, what the page gets as SPICE.I18N_PACKS. opts.i18nDir: another
// folder (tests); opts.i18n === false: no language but Chinese.
function i18nPacks(game, opts) {
  opts = opts || {};
  if (opts.i18n === false) return {};
  const I = require('./tools/i18n.js');
  const res = I.loadPacks(game, { dir: opts.i18nDir });
  const bad = res.reports.filter(r => r.errors.length);
  if (!opts.quiet) res.reports.forEach(r => {
    if (r.errors.length) return;
    console.log('language: ' + r.lang + ' (' + r.name + ') from ' + r.file + ': ' + r.used + ' of ' + r.total + ' strings' +
      (r.missing ? ', ' + r.missing + ' not translated (shown in Chinese)' : '') + (r.stale ? ', ' + r.stale + ' out of date (shown in Chinese)' : '') +
      (r.warnings.length ? ', ' + r.warnings.length + ' warning(s): node tools/i18n.js check ' + r.file : ''));
  });
  if (bad.length) {
    const e = new Error(bad.map(r => r.file + ' has ' + r.errors.length + ' error(s) (node tools/i18n.js check ' + r.file + ' lists them):\n' +
      r.errors.slice(0, 8).map(i => '  ' + (i.key ? i.key + ': ' : '') + i.message).join('\n') + (r.errors.length > 8 ? '\n  …' : '')).join('\n'));
    e.artPack = true; // the owner's to fix: one message, no stack trace
    throw e;
  }
  return res.packs;
}

// assemble({ fixtures, extraLevelDirs, text }) → the game's data as the page will have it, without a browser and
// without touching Node's globals: logic.js, solver.js, analog.js, the level files, the story text, textpack.js, story.js and levels.js
// run in a vm context of their own, in the build's order. Returns that context's SPICE (LEVELS, MAIN_LEVELS,
// sideLevelsOf, TIERS, STORY, runLevel, TextPack …). text: the story text to use (default: storyText(opts)).
// fixtures: true adds the fixture side levels. Used by build() and by the tests.
function assemble(opts) {
  opts = Object.assign({}, opts || {});
  if (opts.fixtures) {
    opts.extraLevelDirs = (opts.extraLevelDirs || []).concat(FIXTURE_DIR);
    opts.extraText = (opts.extraText || []).concat(FIXTURE_TEXT);
  }
  const vm = require('vm');
  const ctx = vm.createContext({ console: console });
  const run = (file) => vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
  stringFiles().forEach(n => run(path.join(SRC, n)));
  if (opts.i18n) vm.runInContext(dataScript('I18N_PACKS', opts.i18n), ctx);
  run(path.join(SRC, 'i18n.js'));
  ruleFiles().forEach(n => run(path.join(SRC, n)));
  run(path.join(SRC, 'levels', '_lib.js'));
  levelFiles(opts).forEach(n => run(n.indexOf('@file:') === 0 ? n.slice(6) : path.join(SRC, n)));
  ctx.SPICE.STORY_TEXT = JSON.parse(JSON.stringify(opts.text || storyText(Object.assign({ quiet: true }, opts))));
  ['textpack.js', 'story.js', 'levels.js'].forEach(n => run(path.join(SRC, n)));
  return ctx.SPICE;
}

const GENERATED = { '@art': 'art/<slot>.<ext>', '@story-text': 'text/story.zh-CN.json (+ text/side-*.json)', '@i18n-packs': 'text/i18n/<lang>.json' };
function read(name, opts) {
  if (name === '@media') return dataScript('MEDIA', mediaData(opts));
  if (name.indexOf('@file:') === 0) return fs.readFileSync(name.slice(6), 'utf8'); // a fixture level file
  if (name === '@story-text') return dataScript('STORY_TEXT', opts.text);
  if (name === '@i18n-packs') return dataScript('I18N_PACKS', opts.i18n);
  if (name === '@art') return dataScript('ART', opts.art.art) + '\n' + dataScript('ART_FLIP', opts.art.flip);
  const p = path.join(SRC, name);
  if (!fs.existsSync(p)) throw new Error('missing source file: src/' + name);
  return fs.readFileSync(p, 'utf8');
}

// build({ out, artDir, quiet, fixtures }): write the single-file game. The options are for tests (another output
// file, another art folder, the fixture side levels); `node build.js` uses none.
function build(opts) {
  opts = Object.assign({}, opts || {});
  if (opts.fixtures) {
    opts.extraLevelDirs = (opts.extraLevelDirs || []).concat(FIXTURE_DIR);
    opts.extraText = (opts.extraText || []).concat(FIXTURE_TEXT);
  }
  const out = opts.out || (opts.fixtures ? OUT_FIXTURES : OUT);
  const text = storyText(opts);
  // the level files as the game will assemble them: a side level that breaks §13 (parent, id, num, unlocks …)
  // stops the build here, not the page when it loads
  const game = assemble({ extraLevelDirs: opts.extraLevelDirs, text: text });
  // the other languages (CONTRACT §14): every text/i18n/<lang>.json, checked against the game's Chinese text
  const i18n = i18nPacks(game, opts);
  const SCRIPTS = scripts(opts);
  const art = artData(opts.artDir);
  if (!opts.quiet) art.notes.forEach(n => console.log('note: ' + n));
  const used = Object.keys(art.art);
  if (used.length && !opts.quiet) console.log('art: ' + used.map(k => k + (art.flip[k] ? ' (mirrored)' : '')).join(', ') + ' from art/');
  let html = read('index.html');
  if (!html.includes('<!--@STYLE-->') || !html.includes('<!--@SCRIPTS-->') || !html.includes('<!--@MEDIA-->')) {
    throw new Error('src/index.html must contain <!--@STYLE-->, <!--@SCRIPTS--> and <!--@MEDIA--> placeholders');
  }
  // style.css, then every src/styles/*.css in name order (one file per feature, so parallel work does not collide)
  const dir = path.join(SRC, 'styles');
  const styleFiles = fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => /\.css$/.test(f)).sort().map(f => 'styles/' + f) : [];
  const css = ['style.css', ...styleFiles].map(n => '/* ==== ' + n + ' ==== */\n' + read(n)).join('\n').replace(/<\/style/gi, '<\\/style');
  const label = (n) => GENERATED[n] || (n.indexOf('@file:') === 0 ? path.relative(__dirname, n.slice(6)) : n);
  const js = SCRIPTS.map(n => '/* ==== ' + label(n) + ' ==== */\n' + read(n, Object.assign({}, opts, { art: art, text: text, i18n: i18n })).replace(/<\/script/gi, '<\\/script'))
    .map(code => '<script>\n' + code + '\n</script>').join('\n');
  html = html.replace('<!--@MEDIA-->', () => soundtrack(game))
             .replace('<!--@STYLE-->', () => '<style>\n' + css + '\n</style>')
             .replace('<!--@SCRIPTS-->', () => js);
  fs.mkdirSync(path.dirname(out), { recursive: true });
  html = html.replace(/\r\n/g, '\n');
  fs.writeFileSync(out, html);
  if (!opts.quiet) console.log('built ' + path.relative(__dirname, out) + ' (' + (Buffer.byteLength(html) / 1024).toFixed(1) + ' KiB)');
  return out;
}

// `node build.js` builds; require('./build.js') only gives the functions (tests)
// (a problem in art/ is the owner's to fix: one line, no stack trace)
if (require.main === module) {
  const unknown = process.argv.slice(2).filter(a => a !== '--fixtures');
  if (unknown.length) { console.error('unknown option ' + unknown[0] + ' (usage: node build.js [--fixtures])'); process.exit(1); }
  try { build({ fixtures: process.argv.includes('--fixtures') }); } catch (e) {
    if (!e || !e.artPack) throw e;
    console.error('build stopped: ' + e.message);
    process.exit(1);
  }
}
module.exports = { build, assemble, i18nPacks, jsLiteral, dataScript, artData, storyText, OUT, OUT_FIXTURES, FIXTURE_DIR, FIXTURE_TEXT };
