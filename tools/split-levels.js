#!/usr/bin/env node
// Split a monolithic src/levels.js into:
//   src/levels/_lib.js      shared helpers (SPICE._lv) + SPICE._levelDefs
//   src/levels/<id>.js      one file per level: puzzle data only
//   src/story.js            TIERS, CHARACTERS, LEVEL_STORY (client/brief/dialogue/fact per level), STORY
//   src/levels.js           assembler: builds SPICE.LEVELS from the above
// Usage: node split-levels.js <in levels.js> <out src dir>
'use strict';
const fs = require('fs');
const path = require('path');

const [inFile, outDir] = process.argv.slice(2);
if (!inFile || !outDir) { console.error('usage: split-levels.js <levels.js> <outSrcDir>'); process.exit(2); }
const s = fs.readFileSync(inFile, 'utf8');

const STORY_FIELDS = ['client', 'brief', 'dialogueBefore', 'dialogueAfter', 'fact'];

// ------------------------------------------------------------ tiny JS scanner
function skipString(i) {
  const q = s[i]; i++;
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') { i += 2; continue; }
    if (c === q) return i + 1;
    if (q === '`' && c === '$' && s[i + 1] === '{') { i = matchBracket(i + 1) + 1; continue; }
    i++;
  }
  throw new Error('unterminated string');
}
function isCommentStart(i) { return s[i] === '/' && (s[i + 1] === '/' || s[i + 1] === '*'); }
function skipComment(i) {
  if (s[i + 1] === '/') { const j = s.indexOf('\n', i); return j < 0 ? s.length : j; }
  const j = s.indexOf('*/', i + 2);
  if (j < 0) throw new Error('unterminated comment');
  return j + 2;
}
function matchBracket(i) {
  const stack = [s[i]]; i++;
  while (i < s.length) {
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') { i = skipString(i); continue; }
    if (isCommentStart(i)) { i = skipComment(i); continue; }
    if (c === '(' || c === '[' || c === '{') stack.push(c);
    else if (c === ')' || c === ']' || c === '}') { stack.pop(); if (!stack.length) return i; }
    i++;
  }
  throw new Error('unbalanced bracket');
}
// Top-level properties of the object literal whose '{' is at ob.
function listProps(ob) {
  const cb = matchBracket(ob);
  const props = [];
  let i = ob + 1;
  while (i < cb) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    if (isCommentStart(i)) { i = skipComment(i); continue; }
    const keyStart = i;
    let key;
    if (c === '"' || c === "'") { const e = skipString(i); key = s.slice(i + 1, e - 1); i = e; }
    else {
      const m = /^[A-Za-z_$][\w$]*/.exec(s.slice(i, i + 80));
      if (!m) throw new Error('bad key at ' + i + ': ' + JSON.stringify(s.slice(i, i + 40)));
      key = m[0]; i += key.length;
    }
    while (/\s/.test(s[i])) i++;
    if (s[i] !== ':') throw new Error('expected ":" after key ' + key + ' at ' + i);
    i++;
    let valueEnd = i;
    while (i < cb) {
      const d = s[i];
      if (d === '"' || d === "'" || d === '`') { i = skipString(i); valueEnd = i; continue; }
      if (isCommentStart(i)) { i = skipComment(i); continue; }
      if (d === '(' || d === '[' || d === '{') { i = matchBracket(i) + 1; valueEnd = i; continue; }
      if (d === ',') break;
      if (!/\s/.test(d)) valueEnd = i + 1;
      i++;
    }
    const comma = (i < cb && s[i] === ',') ? i : -1;
    props.push({ key, keyStart, valueEnd, comma });
    if (comma >= 0) i = comma + 1;
  }
  return { props, cb };
}
function lineStart(i) { return s.lastIndexOf('\n', i - 1) + 1; }
function must(i, what) { if (i < 0) throw new Error('marker not found: ' + what); return i; }

// ------------------------------------------------------------ regions
const BAN = '// ---------------------------------------------------------------- ';
const iHelpers = must(s.indexOf(BAN + 'helpers'), 'helpers');
const iTiers = must(s.indexOf(BAN + 'tiers'), 'tiers');
const iChars = must(s.indexOf(BAN + 'characters'), 'characters');
const iLevels = must(s.indexOf(BAN + 'levels'), 'levels');
const iL = must(s.indexOf('\n  const L = [];'), 'const L');
const iAssign = must(s.indexOf('\n  SPICE.LEVELS = L;'), 'SPICE.LEVELS = L');
const iStory = must(s.indexOf(BAN + 'story'), 'story');
const iExport = must(s.lastIndexOf('\n  if (typeof module'), 'export');
const order = [iHelpers, iTiers, iChars, iLevels, iL, iAssign, iStory, iExport];
for (let k = 1; k < order.length; k++) if (!(order[k - 1] < order[k])) throw new Error('regions out of order at ' + k);

const helpersText = s.slice(lineStart(iHelpers), lineStart(iTiers)).replace(/\s+$/, '') + '\n';
const tiersText = s.slice(lineStart(iTiers), lineStart(iChars)).replace(/\s+$/, '') + '\n';
const charsText = s.slice(lineStart(iChars), lineStart(iLevels)).replace(/\s+$/, '') + '\n';
const storyText = s.slice(lineStart(iStory), iExport).replace(/\s+$/, '') + '\n';

const helperNames = [];
for (const m of helpersText.matchAll(/^ {2}function (\w+)\s*\(/gm)) helperNames.push(m[1]);
for (const m of helpersText.matchAll(/^ {2}(?:const|let|var) (\w+)\s*=/gm)) helperNames.push(m[1]);
if (!helperNames.includes('level')) throw new Error('helper level() not found');

// ------------------------------------------------------------ levels
const PUSH = 'L.push(level(';
const levels = [];
let cursor = s.indexOf('\n', iL + 1) + 1;
for (let p = s.indexOf(PUSH, cursor); p >= 0 && p < iAssign; p = s.indexOf(PUSH, cursor)) {
  const ls = lineStart(p);
  const preamble = s.slice(cursor, ls).split('\n')
    .filter(ln => /^\s*\/\//.test(ln) && !/^\s*\/\/ =====/.test(ln)).join('\n');
  const ob = p + PUSH.length;
  if (s[ob] !== '{') throw new Error('expected { after L.push(level( at ' + ob);
  const { props, cb } = listProps(ob);
  if (s.slice(cb + 1, cb + 4) !== '));') throw new Error('expected })); at ' + cb);
  const blockEnd = cb + 4;
  const idProp = props.find(q => q.key === 'id');
  const id = /'([^']+)'/.exec(s.slice(idProp.keyStart, idProp.valueEnd))[1];

  // removal ranges for story props, relative to s
  const ranges = [];
  const storyParts = [];
  props.forEach((q, k) => {
    if (!STORY_FIELDS.includes(q.key)) return;
    storyParts.push(s.slice(q.keyStart, q.valueEnd));
    const start = k === 0 ? ob + 1 : props[k - 1].comma + 1;
    const end = q.comma >= 0 ? q.comma + 1 : q.valueEnd;
    ranges.push([start, end]);
  });
  // apply removals inside the block
  let block = '';
  let at = ls;
  for (const [a, b] of ranges.sort((x, y) => x[0] - y[0])) {
    if (a < at) { at = Math.max(at, b); continue; }
    block += s.slice(at, a); at = b;
  }
  block += s.slice(at, blockEnd);
  block = block.replace(/,(\s*)\}\)\);$/, '$1}));')            // no trailing comma before the close
    .replace(/^( *)L\.push\(level\(/, '$1SPICE._levelDefs.push(level(');
  levels.push({ id, preamble, block, storyParts });
  cursor = s.indexOf('\n', blockEnd) + 1;
}
if (levels.length === 0) throw new Error('no levels found');

// ------------------------------------------------------------ write files
const UMD_END = "\n  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;\n" +
  "})(typeof globalThis !== 'undefined' ? globalThis : this);\n";
const UMD_START = "(function (root) {\n  'use strict';\n  const SPICE = root.SPICE = root.SPICE || {};\n";

fs.mkdirSync(path.join(outDir, 'levels'), { recursive: true });
for (const f of fs.readdirSync(path.join(outDir, 'levels'))) if (/\.js$/.test(f)) fs.unlinkSync(path.join(outDir, 'levels', f));

fs.writeFileSync(path.join(outDir, 'levels', '_lib.js'),
  '/* SPICE：静电纪元 — shared helpers for the level files in src/levels/ (one file per level).\n' +
  ' * Data only: no DOM access, safe under Node. Browser load order: logic.js, levels/_lib.js,\n' +
  ' * levels/<id>.js (any order), story.js, levels.js (the assembler). */\n' +
  UMD_START + '\n' + helpersText + '\n' +
  '  SPICE._lv = { ' + helperNames.map(n => n + ': ' + n).join(', ') + ' };\n' +
  '  SPICE._levelDefs = SPICE._levelDefs || [];\n' + UMD_END);

for (const lv of levels) {
  fs.writeFileSync(path.join(outDir, 'levels', lv.id + '.js'),
    '/* SPICE：静电纪元 — level ' + lv.id + ': puzzle data (parts, layout, tests, solutions, hints, tutorial).\n' +
    ' * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in src/story.js,\n' +
    " * SPICE.LEVEL_STORY['" + lv.id + "']. Helpers come from src/levels/_lib.js. Data only, safe under Node. */\n" +
    UMD_START + '  const { ' + helperNames.join(', ') + ' } = SPICE._lv;\n\n' +
    (lv.preamble ? lv.preamble + '\n' : '') + lv.block + '\n' + UMD_END);
}

const reindent = raw => raw.split('\n').map((ln, k) => (k === 0 ? '      ' + ln : (ln.length ? '  ' + ln : ln))).join('\n');
const levelStory = levels.map(lv => "    '" + lv.id + "': {\n" + lv.storyParts.map(reindent).join(',\n') + '\n    }').join(',\n\n');

fs.writeFileSync(path.join(outDir, 'story.js'),
  '/* SPICE：静电纪元 — all narrative text: tiers, characters, per-level story, prologue, interludes, epilogue.\n' +
  ' * Data only: no DOM access, safe under Node.\n' +
  ' * SPICE.LEVEL_STORY[id] gives each level its client, brief, dialogueBefore, dialogueAfter and fact;\n' +
  ' * src/levels.js merges them into SPICE.LEVELS. Keep tier ids and modes as they are: the level files rely on them. */\n' +
  UMD_START + '\n' + tiersText + '\n' + charsText + '\n' +
  '  // ---------------------------------------------------------------- per-level story\n\n' +
  '  SPICE.LEVEL_STORY = {\n' + levelStory + '\n  };\n\n' + storyText + UMD_END);

fs.writeFileSync(path.join(outDir, 'levels.js'),
`/* SPICE：静电纪元 — level assembler.
 * Puzzle data: src/levels/<id>.js (one file per level; shared helpers in src/levels/_lib.js).
 * Narrative text: src/story.js (tiers, characters, per-level client/brief/dialogue/fact, story beats).
 * In the browser, build.js inlines those files before this one; in Node, this file requires them.
 * Result: SPICE.LEVELS, ordered by tier (SPICE.TIERS order) and then by num. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  if (!SPICE._lv && typeof module !== 'undefined' && module.exports && typeof require === 'function') {
    const fs = require('fs');
    const path = require('path');
    const dir = path.join(__dirname, 'levels');
    require(path.join(dir, '_lib.js'));
    fs.readdirSync(dir).filter(function (f) { return /\\.js$/.test(f) && f !== '_lib.js'; }).sort()
      .forEach(function (f) { require(path.join(dir, f)); });
    require(path.join(__dirname, 'story.js'));
  }

  const tierIndex = {};
  (SPICE.TIERS || []).forEach(function (t, i) { tierIndex[t.id] = i; });
  const story = SPICE.LEVEL_STORY || {};
  const seen = {};
  const levels = (SPICE._levelDefs || []).slice();
  levels.forEach(function (lv) {
    if (!(lv.tier in tierIndex)) throw new Error('level ' + lv.id + ': unknown tier ' + lv.tier);
    if (seen[lv.id]) throw new Error('duplicate level id ' + lv.id);
    seen[lv.id] = true;
    const st = story[lv.id];
    if (st) Object.keys(st).forEach(function (k) { lv[k] = st[k]; });
  });
  levels.sort(function (a, b) { return (tierIndex[a.tier] - tierIndex[b.tier]) || (a.num - b.num); });
  SPICE.LEVELS = levels;
${UMD_END}`);

console.log('split ' + levels.length + ' levels: ' + levels.map(l => l.id).join(' '));
console.log('helpers: ' + helperNames.join(', '));
