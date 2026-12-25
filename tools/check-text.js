#!/usr/bin/env node
// Check (and assemble) the story text without the game. No dependencies.
//   node tools/check-text.js [file.json]              check one file (default: text/story.zh-CN.json)
//   node tools/check-text.js --merge a.json [b.json…] check each part, merge them over the built-in text and
//                                                     write the result to text/story.zh-CN.json
//   … --out other.json                                write the merged result elsewhere
// A file other than the built-in one may be partial and may be a model's raw answer (```json fences and prose
// around the JSON are skipped; several JSON parts in one file are combined). Files must be UTF-8. Exit code 1
// when there are errors. The story slots the built-in text leaves empty (v1.5: client, brief, before, after of a
// main level, a tier's intro and outro) are counted as 「待补」 and listed per level; they do not change the exit code. Rules: docs/CONTRACT.md §10; the validator is src/textpack.js, the build's own.
// The built-in text is text/story.zh-CN.json together with the side levels' text, text/side-*.json (partial
// packs, CONTRACT §13): the default check reads them as the build does and wants text for every level file.
// --merge writes a changed side level back to the side-*.json file that holds it.
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const BUILTIN = path.join(ROOT, 'text', 'story.zh-CN.json');
const TextPack = require(path.join(ROOT, 'src', 'textpack.js')).TextPack;

function usage(code) {
  console.log([
    '用法：',
    '  node tools/check-text.js [文件.json]                 检查一份文本（默认 text/story.zh-CN.json 连同 text/side-*.json）',
    '  node tools/check-text.js --merge 甲.json [乙.json …]  逐份检查，合并进内置文本，写回 text/story.zh-CN.json（支线关写回它的 side-*.json）',
    '  加 --out 别的文件.json                               合并结果写到别处，不动内置文本',
  ].join('\n'));
  process.exit(code);
}
const rel = (f) => path.relative(process.cwd(), f) || f;
function read(file) {
  let bytes;
  try { bytes = fs.readFileSync(file); } catch (e) { console.error('读不了文件 ' + rel(file) + '：' + e.message); process.exit(1); }
  // strict decoding: a file that is not UTF-8 is refused, never guessed at
  const dec = TextPack.decodeBytes(bytes);
  if (dec.error) { console.error('读不了文件 ' + rel(file) + '：' + dec.error); process.exit(1); }
  return dec.text;
}
function show(kind, list) {
  list.forEach((i) => console.log('  ' + kind + '  ' + (i.path ? i.path + '：' : '') + i.message));
}
// → { pack, errors, warnings } (pack is null when the file cannot be read as JSON). Against the built-in text
// `base`, the warnings include the parts that hold more copied lines than the rewrite prompt allows.
function check(file, base) {
  const parsed = TextPack.parseLoose(read(file));
  if (parsed.error) return { pack: null, errors: [{ path: '', message: parsed.error }], warnings: [] };
  // Scenes of tiers the game does not have yet have a separate id list. Never apply their ending to the game's text.
  if (base && !base.tiers.mod && parsed.pack.tiers?.mod) {
    const result = require('./story-from-markdown.js').check(parsed.pack, base);
    return { ...result, expanded: true };
  }
  const res = TextPack.validate(parsed.pack, base || undefined);
  const copies = base && !res.errors.length ? TextPack.copyWarnings(TextPack.summarize(base, parsed.pack)) : [];
  return { pack: parsed.pack, errors: res.errors, warnings: res.warnings.concat(copies) };
}
// what changed, and how much of the pack's own dialogue is copied: two sentences
function changes(base, pack) {
  const s = TextPack.summarize(base, pack), copy = TextPack.copyText(s);
  return TextPack.summaryText(s) + (copy ? '；' + copy : '');
}
function report(file, res, extra) {
  const todo = res.todo || [];
  console.log((path.isAbsolute(file) ? rel(file) : file) + '：' + res.errors.length + ' 处错误，' + res.warnings.length + ' 条提醒' +
    (todo.length ? '，' + todo.length + ' 处待补' : '') + (extra ? '；' + extra : ''));
  show('错误', res.errors);
  show('提醒', res.warnings);
  // the story slots that are still empty (v1.5), one line per tier or level: 待补 is neither an error nor a warning
  TextPack.todoGroups(todo).forEach((g) => console.log('  待补  ' + g.id + (g.fields.length ? '：' + g.fields.join('、') : '')));
}

const args = process.argv.slice(2);
if (args.includes('-h') || args.includes('--help')) usage(0);
let merge = false, out = null;
const files = [];
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--merge') merge = true;
  else if (args[i] === '--out') { out = args[++i]; if (!out) usage(1); }
  else if (args[i].startsWith('--')) { console.error('不认识的选项 ' + args[i]); usage(1); }
  else files.push(path.resolve(args[i]));
}
if (out && !merge) { console.error('--out 要和 --merge 一起用。'); usage(1); }
if (merge && !files.length) { console.error('--merge 后面要跟至少一个文件。'); usage(1); }
if (!merge && files.length > 1) { console.error('一次只检查一个文件；要合并几份文本请用 --merge。'); usage(1); }

// the built-in text: the reference every other file is checked against (story.zh-CN.json + side-*.json, and
// text for every level file in src/levels/)
const builtinRes = (() => {
  let pack;
  try { pack = TextPack.loadBuiltin(); } catch (e) { return { pack: null, errors: [{ path: '', message: e.message }], warnings: [] }; }
  // the level files say which levels need text (without src/levels/, the text is checked against itself)
  let levelIds;
  try { levelIds = TextPack.levelFileIds(); } catch (e) { return { pack: pack, errors: [{ path: '', message: '读不了关卡文件 src/levels/：' + e.message }], warnings: [] }; }
  const res = TextPack.validate(pack, null, levelIds ? { levelIds: levelIds } : undefined);
  return { pack: pack, errors: res.errors, warnings: res.warnings, todo: res.todo };
})();
const sideFiles = (() => { try { return TextPack.sideFiles(); } catch (e) { return []; } })();
const builtinName = rel(BUILTIN) + (sideFiles.length ? '（连同 ' + sideFiles.length + ' 份支线文本 text/side-*.json）' : '');
const isBuiltin = (f) => path.relative(BUILTIN, f) === '';
const isSideFile = (f) => path.relative(path.dirname(BUILTIN), path.dirname(f)) === '' && /^side-.*\.json$/i.test(path.basename(f));

if (!merge) {
  const file = files[0] || BUILTIN;
  if (isBuiltin(file)) {
    report(builtinName, builtinRes, '完整文本');
    process.exit(builtinRes.errors.length ? 1 : 0);
  }
  if (builtinRes.errors.length) console.log('注意：内置文本 ' + rel(BUILTIN) + ' 自身有错误，下面的检查只看格式。');
  const base = builtinRes.errors.length ? null : builtinRes.pack;
  const res = base ? check(file, base) : (() => {
    // without a sound reference, check the format only (as a partial pack against an empty reference)
    const parsed = TextPack.parseLoose(read(file));
    if (parsed.error) return { pack: null, errors: [{ path: '', message: parsed.error }], warnings: [] };
    return Object.assign({ pack: parsed.pack }, TextPack.validate(parsed.pack, {}));
  })();
  report(file, res, res.expanded ? '四幕剧情校验' : res.pack && base ? changes(base, res.pack) : '');
  process.exit(res.errors.length ? 1 : 0);
}

// ---- --merge
if (builtinRes.errors.length) {
  report(BUILTIN, builtinRes);
  console.error('内置文本自身有错误，没法合并。请先改好它（或用 git 恢复）。');
  process.exit(1);
}
const base = builtinRes.pack;
let merged = base, bad = 0;
for (const file of files) {
  const res = check(file, base);
  if (res.expanded) {
    report(file, res, '四幕剧情校验');
    if (res.errors.length) process.exit(1);
    if (files.length !== 1 || !out || isBuiltin(out) || isSideFile(out)) {
      console.error('第 5–12 层尚未开放。合并这份剧情时，请单独指定它并用 --out 写到独立文件。');
      process.exit(1);
    }
    fs.writeFileSync(out, TextPack.stringify(res.pack));
    console.log('已写入 ' + rel(out));
    process.exit(0);
  }
  report(file, res, res.pack ? changes(base, res.pack) : '');
  if (res.errors.length) { bad++; continue; }
  merged = TextPack.merge(merged, res.pack);
}
if (bad) { console.error('有 ' + bad + ' 份文本有错误，没有写入任何文件。'); process.exit(1); }
const finalRes = TextPack.validate(merged, base);
const target = out ? path.resolve(out) : BUILTIN;
if (finalRes.errors.length) { report(target, finalRes); console.error('合并后的文本有错误，没有写入。'); process.exit(1); }
if (finalRes.warnings.length) { console.log('合并结果：' + finalRes.warnings.length + ' 条提醒'); show('提醒', finalRes.warnings); }
if (out) fs.writeFileSync(target, TextPack.stringify(merged));
else {
  // a side level's text lives in its text/side-*.json file: write it back there, and the rest to story.zh-CN.json
  const main = JSON.parse(JSON.stringify(merged));
  sideFiles.forEach((file) => {
    const part = JSON.parse(read(file));
    Object.keys((part && part.levels) || {}).forEach((id) => {
      if (id.charAt(0) === '_' || !merged.levels[id]) return;
      part.levels[id] = merged.levels[id];
      delete main.levels[id];
    });
    fs.writeFileSync(file, TextPack.stringify(part));
  });
  fs.writeFileSync(target, TextPack.stringify(main));
}
console.log('已写入 ' + rel(target) + '：相对合并前的内置文本，' + TextPack.summaryText(TextPack.summarize(base, merged)) + '。' +
  (out ? '' : '运行 node build.js 重新生成游戏。'));
// what is still empty after the merge (the count goes down as the slots are filled)
const left = TextPack.validate(merged, null, { levelIds: TextPack.levelIds(merged) }).todo;
if (left.length || builtinRes.todo.length) console.log(left.length ? '还有 ' + left.length + ' 处待补（合并前 ' + builtinRes.todo.length + ' 处）。' : '待补的空位都填上了。');
