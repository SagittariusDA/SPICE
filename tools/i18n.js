#!/usr/bin/env node
// The game's other languages (docs/CONTRACT.md §14; the owner's steps: text/i18n/README.md).
//
//   node tools/i18n.js export                       write text/i18n/source.zh-CN.json (every string, with notes for the
//                                                   translator) and the same text in parts, text/i18n/parts/
//   node tools/i18n.js export --lang ja             write text/i18n/todo/ja.json: only what text/i18n/ja.json does not
//                                                   translate yet, or translated from a Chinese text that has changed
//                                                   (--missing is accepted and means the same; --all exports everything)
//   node tools/i18n.js check <file> [<file> …]      check a translation: one file, or the parts of one answer
//   node tools/i18n.js merge <file> [<file> …]      check, then write the answer into text/i18n/<lang>.json
//                                                   (what the file already holds is kept; --lang ja names the language
//                                                   when the answer does not)
//   node tools/i18n.js status                       one line per language of text/i18n/
//
// Options: --parts N (split an export into N parts), --max-chars N (the size of a part, default 8000 Chinese
// characters), --out <file> (merge: write somewhere else).
//
// A translation file: { "format": "spice-i18n", "version": 1, "lang": "ja", "name": "日本語", "glossary": { … },
// "strings": { "<key>#<mark>": "<translation>", … } }. The mark is six hex digits of the Chinese text the
// translation was made from: when that text changes, the mark no longer fits, the string counts as out of date
// and the game shows Chinese there until it is translated again. A key without a mark is taken as it is.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const CTX = require('./i18n-context.js');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'text', 'i18n');
const SOURCE_NAME = 'source.zh-CN.json';
const FORMAT = 'spice-i18n', SOURCE_FORMAT = 'spice-i18n-source';
const LANG_RE = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/;
const PART_CHARS = 8000;

const mark = (zh) => crypto.createHash('sha1').update(String(zh), 'utf8').digest('hex').slice(0, 6);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/') || p;
// display width in columns: a Chinese / Japanese / Korean / full-width character counts 2, a combining mark 0
function width(s) {
  let w = 0;
  for (const ch of String(s)) {
    const c = ch.codePointAt(0);
    if (/\p{M}/u.test(ch) || c === 0x200b || c === 0x200d) continue;
    w += (c >= 0x1100 && c <= 0x115f) || (c >= 0x2e80 && c <= 0xa4cf) || (c >= 0xac00 && c <= 0xd7a3) || (c >= 0xf900 && c <= 0xfaff) || (c >= 0xfe30 && c <= 0xfe4f) || (c >= 0xff00 && c <= 0xff60) || (c >= 0xffe0 && c <= 0xffe6) || c >= 0x20000 ? 2 : 1;
  }
  return w;
}
const hasHan = (s) => /[\u3400-\u9fff]/.test(s);
const halfWidth = (s) => String(s).replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));

// ---------------------------------------------------------------------------------------------- the source
let gameCache = null;
// the game's data, assembled as the build does (Chinese)
function game() { return gameCache || (gameCache = require('../build.js').assemble()); }
// → { list: [{ key, zh, mark, kind, … }], byKey: { key: entry }, G: the assembled SPICE }
function sourceOf(G) {
  G = G || game();
  const list = G.I18N.entries(G).map((e) => Object.assign({}, e, { mark: mark(e.zh) }));
  const byKey = {};
  list.forEach((e) => { byKey[e.key] = e; });
  return { list, byKey, G };
}
// the technical words a translation must keep as they are: part types, pin names, the level's signal names
function techTokens(G) {
  const set = new Set(['VDD', 'GND', 'NMOS', 'PMOS', 'CMOS', 'SPICE', 'DC', 'Z', 'X']);
  Object.keys(G.LIB || {}).forEach((t) => { set.add(t); (G.LIB[t].pins || []).forEach((p) => { if (/^[A-Z]/.test(p.name)) set.add(p.name); }); });
  (G.LEVELS || []).forEach((l) => (l.inputs || []).concat(l.outputs || []).forEach((n) => set.add(n)));
  return set;
}

// ---------------------------------------------------------------------------------------------- reading an answer
// A model's answer may be a file of JSON, or JSON inside ``` fences with a few words around it, or several such
// pieces (an answer in parts). → { parts: [object], error? }
function readAnswer(text) {
  text = String(text).replace(/^\uFEFF/, '');
  const fffd = text.indexOf('\uFFFD');
  if (fffd >= 0) {
    const before = text.slice(0, fffd).split('\n');
    return { parts: [], error: '文本里有读不出来的字符「\uFFFD」（第 ' + before.length + ' 行第 ' + (before[before.length - 1].length + 1) + ' 列）：原来的文件不是 UTF-8 编码，请另存为 UTF-8 再试。' };
  }
  try { const v = JSON.parse(text); return v && typeof v === 'object' && !Array.isArray(v) ? { parts: [v] } : { parts: [], error: '不是一个 JSON 对象：翻译文件必须是从 { 到 } 的一段。' }; } catch (e) { /* look for objects in the text */ }
  const parts = [];
  let firstError = null;
  for (let i = 0; i < text.length; i++) {
    if (text[i] !== '{') continue;
    // scan to the matching brace, strings respected
    let depth = 0, inStr = false, j = i;
    for (; j < text.length; j++) {
      const ch = text[j];
      if (inStr) { if (ch === '\\') j++; else if (ch === '"') inStr = false; continue; }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (!depth) break; }
    }
    const piece = text.slice(i, j + 1);
    const looksLikePack = /"strings"\s*:|"[a-z]+\.[A-Za-z0-9_.-]+(#[0-9a-f]{6})?"\s*:/.test(piece.slice(0, 4000));
    const lineOf = (pos) => text.slice(0, pos).split('\n').length;
    if (j >= text.length) {
      if (looksLikePack && !firstError) firstError = '第 ' + lineOf(i) + ' 行开始的这段 JSON 没有写完（最后少了 }）：多半是模型的回答被截断了。请让它从这一部分的开头重新输出。';
      break;
    }
    try {
      const v = JSON.parse(piece);
      if (v && typeof v === 'object' && !Array.isArray(v) && looksLikePack) parts.push(v);
      i = j;
    } catch (e) {
      if (looksLikePack && !firstError) {
        const m = /position (\d+)/.exec(e.message);
        const pos = i + (m ? Number(m[1]) : 0);
        const before = text.slice(0, pos).split('\n');
        firstError = '读不出 JSON（第 ' + before.length + ' 行第 ' + (before[before.length - 1].length + 1) + ' 列附近）：' + e.message + '。常见原因：译文里用了没转义的英文双引号 "、多了或少了逗号。';
      }
      if (looksLikePack) i = j;
    }
  }
  if (firstError) return { parts: parts, error: firstError };
  if (!parts.length) return { parts: [], error: '没有找到翻译：文本里没有带 "strings" 的 JSON。' };
  return { parts: parts };
}
function readFile(file) {
  let bytes;
  try { bytes = fs.readFileSync(file); } catch (e) { return { parts: [], error: '读不到文件 ' + file }; }
  let text;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch (e) { return { parts: [], error: '文件不是 UTF-8 编码，请另存为 UTF-8 再试。' }; }
  return readAnswer(text);
}

// ---------------------------------------------------------------------------------------------- checking
const PH_RE = /\{([A-Za-z_][A-Za-z0-9_]*)(\?[^{}]*)?\}/g;
const placeholders = (s) => { const out = []; String(s).replace(PH_RE, (m, name, forms) => { out.push({ name, forms: forms || null, raw: m }); return m; }); return out; };
const KEYCAP_RE = /\[[A-Za-z0-9+]+\]/g;
// Latin words and numbers of a text, placeholders and key caps left out
function tokens(s) {
  const t = halfWidth(String(s)).replace(PH_RE, ' ').replace(/<\/?b>/g, ' ');
  return t.match(/[A-Za-z][A-Za-z0-9_]*|[0-9]+(?:\.[0-9]+)?[A-Za-z]*/g) || [];
}
const PLURAL_CATS = ['zero', 'one', 'two', 'few', 'many', 'other'];
// keys where a lost technical word makes the game wrong, not only less clear
const STRICT_TOKEN_KEYS = /^(level\.[^.]+\.(goal|hints|tutorial)\b|part\.[^.]+\.tip$|net\.|sim\.|run\.|logic\.|netlist\.|manual\.spice\.)/;

// Some chapters use the same Chinese word for different controls.
function quotedKeys(entry, label, quoted) {
  if (entry.level === 'cpu-5' && label === '收') return ['ui.prog.hear'];
  if (entry.level === 'mc-3' && label === '作废') return ['mc.share.say.inv'];
  if (entry.level === 'mod-3' && label === '搬') return ['mod.b.op.copy'];
  const keys = quoted[label] || [];
  // The first exercise defines a pin. The FPGA panel title may be plural.
  if (entry.level === 'mos-1' && label === '引脚') return keys.filter((k) => k !== 'fpga.slice.io');
  if (/第 \d+ 条提示/.test(label)) return keys.concat(quoted['看第 {n} 条提示'] || []);
  return keys;
}

// one pack (the parts of an answer, merged) against the source → a report
// packObj: { lang, name, glossary, strings }; opts.lang: the language the file name gives
function checkPack(packObj, src, opts) {
  opts = opts || {};
  const errors = [], warnings = [], notes = [];
  const used = {};      // key → { text, raw }: the translations that fit the game's present Chinese text
  const stale = [], unknown = [], moved = [];
  let gl = null;
  const err = (key, message) => errors.push({ key, message });
  const warn = (key, message) => warnings.push({ key, message });
  const tech = techTokens(src.G);
  const lang = packObj.lang;
  if (packObj.format != null && packObj.format !== FORMAT) err('', '"format" 应该是 "' + FORMAT + '"，这里是 ' + JSON.stringify(packObj.format) + (packObj.format === SOURCE_FORMAT ? '：这是导出的中文原文，不是翻译。' : '。'));
  if (packObj.version != null && packObj.version !== 1) err('', '"version" 应该是数字 1。');
  if (lang == null) err('', '缺少 "lang"：写上语言代码，例如 "lang": "ja"。');
  else if (typeof lang !== 'string' || !LANG_RE.test(lang)) err('', '"lang" 不是一个语言代码：' + JSON.stringify(lang) + '（应写成 en、ja、zh-TW、pt-BR 这样）。');
  else if (lang === 'zh-CN') err('', '"lang" 是 zh-CN：简体中文是原文，不用翻译文件。');
  else if (opts.lang && opts.lang !== lang) err('', '文件名说是 ' + opts.lang + '，文件里的 "lang" 却是 ' + lang + '：两处要一致。');
  const NAMES = src.G.I18N.NAMES;
  const name = typeof packObj.name === 'string' && packObj.name.trim() ? packObj.name.trim() : (NAMES[lang] || null);
  if (lang && LANG_RE.test(String(lang)) && !name) err('', '缺少 "name"：' + lang + ' 不在预设的语言里，要写上这门语言自己的名字（显示在语言列表里），例如 "name": "Polski"。');
  const strings = packObj.strings;
  if (!strings || typeof strings !== 'object' || Array.isArray(strings)) {
    err('', '缺少 "strings"：翻译要写在 "strings": { "键": "译文", … } 里。');
    return finish();
  }

  // ---- which source string each entry belongs to
  const items = Object.keys(strings).map((raw) => {
    const m = /^(.*?)(?:#([0-9a-fA-F]{6}))?$/.exec(raw);
    return { raw, key: m[1].trim(), mark: m[2] ? m[2].toLowerCase() : null, value: strings[raw] };
  });
  const later = [];
  items.forEach((it) => {
    let v = it.value;
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      // a model that echoed the source's shape: { "zh": …, "<lang>" | "t" | "text" | "translation": … }
      const k = ['t', 'text', 'translation', 'tr', lang].find((x) => typeof v[x] === 'string');
      if (k) { v = v[k]; warn(it.key, '译文写成了 { … }，应该直接是一段文字；这次按其中的 "' + k + '" 读了。'); }
    }
    if (typeof v !== 'string') { err(it.key, '译文应该是一段文字（带引号的字符串），这里是 ' + (v === null ? 'null' : Array.isArray(v) ? '数组' : typeof v) + '。'); return; }
    it.text = v;
    const e = src.byKey[it.key];
    if (e && (!it.mark || it.mark === e.mark)) {
      if (used[it.key] && used[it.key].text !== v) warn(it.key, '这个键出现了两次，译文不一样：用的是后一个。');
      used[it.key] = { text: v, raw: it.raw, unmarked: !it.mark };
    } else later.push(it);
  });
  // a line of a list (story.<scene>.<n>, level.<id>.hints.<n> …) whose Chinese text has moved to another place of the
  // same list (a line was added or taken out before it) follows its text there
  later.forEach((it) => {
    const m = /^(.*)\.(\d+)$/.exec(it.key);
    if (m && it.mark) {
      const at = Number(m[2]);
      const cands = src.list.filter((e) => e.mark === it.mark && !used[e.key] && e.key.indexOf(m[1] + '.') === 0 && /^\d+$/.test(e.key.slice(m[1].length + 1)));
      if (cands.length) {
        cands.sort((a, b) => Math.abs(Number(a.key.slice(m[1].length + 1)) - at) - Math.abs(Number(b.key.slice(m[1].length + 1)) - at));
        used[cands[0].key] = { text: it.text, raw: it.raw, movedFrom: it.key };
        moved.push({ from: it.key, to: cands[0].key });
        return;
      }
    }
    if (src.byKey[it.key]) stale.push(it); else unknown.push(it);
  });
  unknown.forEach((it) => warn(it.key, '不认识这个键（已忽略）：游戏里没有它。多半是抄错了，或者这段原文已经删掉了。'));
  if (stale.length) warn('', '有 ' + stale.length + ' 条的中文原文在翻译之后改过（键后面的校验码对不上），这些译文不会用，游戏里先显示中文：' + stale.slice(0, 6).map((it) => it.key).join('、') + (stale.length > 6 ? ' 等' : '') + '。运行 node tools/i18n.js export --lang ' + (lang || '<语言>') + ' 导出这些条目，重新翻译。');
  if (moved.length) notes.push('有 ' + moved.length + ' 句的原文挪了位置（前面加了或删了句子），译文已经跟着挪过去。');

  // ---- each translation against its Chinese text
  // the translated names of the buttons and panels that other texts quote in 「」
  const quoted = {}; // Chinese label → [keys]
  src.list.forEach((e) => {
    if (!(e.kind === 'ui' || (e.kind === 'level' && e.field === 'title'))) return;
    if ([...e.zh].length > 14 || /[{}]/.test(e.zh) && !/^ui\.hint\.next$/.test(e.key)) return;
    (quoted[e.zh] = quoted[e.zh] || []).push(e.key);
  });
  const norm = (s) => halfWidth(String(s)).toLowerCase().replace(/[\s\u00a0]+/g, ' ').trim();
  let same = 0;
  const cjkTarget = /^(zh|ja)\b/.test(String(lang));
  Object.keys(used).forEach((key) => {
    const e = src.byKey[key], tr = used[key].text, zh = e.zh;
    if (!tr.trim()) { delete used[key]; warn(key, '译文是空的：当作没翻译，游戏里显示中文。'); return; }
    if (tr.indexOf('\uFFFD') >= 0) { err(key, '译文里有读不出来的字符「\uFFFD」：文件的编码坏了，请另存为 UTF-8。'); return; }
    // placeholders
    const want = placeholders(zh), got = placeholders(tr);
    const wantNames = new Set(want.map((p) => p.name));
    const okNames = new Set(wantNames);
    if (wantNames.has('cn')) okNames.add('n');
    if (wantNames.has('n')) okNames.add('n');
    const gotNames = new Set(got.map((p) => p.name));
    wantNames.forEach((n) => {
      if (gotNames.has(n)) return;
      if (n === 'cn' && gotNames.has('n')) return;
      err(key, '少了占位符 {' + n + '}：原文是「' + zh + '」，译文里要原样保留 {' + n + '}（游戏会把它换成具体的内容）。');
    });
    got.forEach((p) => {
      if (!okNames.has(p.name)) err(key, '多了原文没有的占位符 ' + p.raw + '：只能用原文里的 ' + ([...wantNames].map((n) => '{' + n + '}').join(' ') || '（原文没有占位符）') + '，大括号里的名字不能翻译。');
      if (p.forms) {
        const cats = p.forms.slice(1).split('|').map((f) => f.slice(0, Math.max(0, f.indexOf(':'))).trim());
        if (cats.some((c) => !PLURAL_CATS.includes(c))) err(key, '复数写法 ' + p.raw + ' 不对：应写成 {' + p.name + '?one:…|other:…}，冒号前只能是 ' + PLURAL_CATS.join(' / ') + '。');
        else if (!cats.includes('other')) err(key, '复数写法 ' + p.raw + ' 里少了 other 这一项。');
      }
    });
    if (/\{[^{}]*[^\x00-\x7f][^{}]*\}/.test(tr.replace(PH_RE, ''))) warn(key, '大括号里有非英文字符：占位符的名字是不是被翻译了？应保持原文的 {名字}。');
    // key caps, bold marks, line breaks
    const caps = (s) => (s.match(KEYCAP_RE) || []).slice().sort().join(' ');
    if (/^manual\./.test(key) && caps(zh) !== caps(tr)) warn(key, '键帽标记对不上：原文有 ' + (caps(zh) || '（无）') + '，译文有 ' + (caps(tr) || '（无）') + '。[Tab] 这样的方括号要原样保留。');
    if ((zh.match(/<b>/g) || []).length !== (tr.match(/<b>/g) || []).length || (zh.match(/<\/b>/g) || []).length !== (tr.match(/<\/b>/g) || []).length) warn(key, '加粗标记 <b>…</b> 对不上：原文有几对，译文也要有几对。');
    else if (/<(?!\/?b>)[a-zA-Z/]/.test(tr) && !/<(?!\/?b>)[a-zA-Z/]/.test(zh)) warn(key, '译文里有 HTML 标记：游戏会把它原样显示出来，请删掉。');
    if ((zh.match(/\n/g) || []).length !== (tr.match(/\n/g) || []).length) warn(key, '换行的数目和原文不一样（原文 ' + (zh.match(/\n/g) || []).length + ' 处，译文 ' + (tr.match(/\n/g) || []).length + ' 处）。');
    if (/^\s/.test(zh) && !/^\s/.test(tr)) warn(key, '原文开头有空格（它接在另一句后面），译文开头也要留空格。');
    if (/\*\*|`|^#+ /m.test(tr) && !/\*\*|`/.test(zh)) warn(key, '译文里有 Markdown 记号（**、反引号或行首的 #）：游戏会原样显示出来。');
    // technical words and other Latin words, numbers
    const trTok = new Set(tokens(tr)), trLower = new Set(tokens(tr).map((x) => x.toLowerCase()));
    const lost = [], lostTech = [], lostNum = [];
    new Set(tokens(zh)).forEach((tk) => {
      if (trTok.has(tk)) return;
      // P 管 and N 管 are names for the transistors. A separate pin named P or N still needs its own token.
      if ((tk === 'P' || tk === 'N') && trTok.has(tk + 'MOS') &&
          !tokens(zh.replace(/\b[PN]\s*管/g, '')).includes(tk)) return;
      if (/^[0-9]/.test(tk)) { if (!trLower.has(tk.toLowerCase())) lostNum.push(tk); return; }
      if (tech.has(tk)) { lostTech.push(tk); return; }
      if (!trLower.has(tk.toLowerCase())) lost.push(tk);
    });
    if (lostTech.length) {
      const msg = '少了技术记号 ' + lostTech.join('、') + '：原文是「' + zh + '」。零件代号、引脚名和信号名（NAND、VDD、A、B、Y、CIN…）不翻译，原样保留。';
      if (STRICT_TOKEN_KEYS.test(key)) err(key, msg); else warn(key, msg);
    }
    if (lost.length) warn(key, '原文里的拉丁字母词 ' + lost.join('、') + ' 在译文里没有了：名字、键名、型号一般原样保留，请看一眼是不是有意改的。');
    if (lostNum.length) warn(key, '原文里的数字 ' + lostNum.join('、') + ' 在译文里没有了：数字请保留阿拉伯数字。');
    // the names of buttons and panels quoted in 「」
    (zh.match(/「[^「」]{1,14}」/g) || []).forEach((q) => {
      const label = q.slice(1, -1);
      const keys = quotedKeys(e, label, quoted).filter((k) => k !== key && used[k]);
      if (!keys.length) return;
      const ok = keys.some((k) => {
        let t = used[k].text;
        if (k === 'mc.share.say.inv') t = t.replace(/^喊(?=作[廢废]$)/, ''); // 喊「作廢」
        if (k === 'ui.hint.next') { const num = /\d+/.exec(label); t = t.replace(/\{n(\?[^{}]*)?\}/, num ? num[0] : ''); }
        return norm(tr).indexOf(norm(t).replace(/[…。.:：]+$/, '')) >= 0;
      });
      if (!ok) warn(key, '原文引用了界面上的「' + label + '」，译文里应该出现它在界面上的译名「' + used[keys[0]].text + '」（键 ' + keys[0] + '），一字不差。');
    });
    // length, and text that was not translated
    const ctx = CTX.describe(e, src.G);
    const w = width(tr);
    if (ctx.max && w > ctx.max) warn(key, '有点长：这里最好不超过 ' + ctx.max + ' 格（汉字算 2 格，字母算 1 格），译文有 ' + w + ' 格「' + tr + '」。在手机上可能放不下，请缩短，或到游戏里看一眼。');
    else if (!ctx.max && width(zh) >= 12 && w > width(zh) * 3) warn(key, '比原文长了很多（原文 ' + width(zh) + ' 格，译文 ' + w + ' 格）：是不是多写了解释？');
    if (e.kind === 'story' && w > 170) warn(key, '这句台词有 ' + w + ' 格，对话框里要占好几行：最好缩短到 170 格以内。');
    if (!cjkTarget && hasHan(tr)) warn(key, '译文里还有汉字「' + (tr.match(/[\u3400-\u9fff]+/g) || []).slice(0, 3).join('、') + '」：是不是漏翻了？');
    if (tr === zh && hasHan(zh) && String(lang) !== 'zh-TW') same++;
  });
  if (same > 0 && !cjkTarget) warn('', '有 ' + same + ' 条译文和中文原文一模一样。');
  if (same > 20 && cjkTarget && String(lang).indexOf('ja') === 0) warn('', '有 ' + same + ' 条译文和中文原文一模一样：是不是没有翻译？');

  // ---- the glossary: the same term, the same word (a note, never an error)
  gl = packObj.glossary && typeof packObj.glossary === 'object' && !Array.isArray(packObj.glossary) ? packObj.glossary : null;
  if (packObj.glossary != null && !gl) warn('', '"glossary" 应该是 { "中文术语": "译名", … }；这次没有读它。');
  if (gl) {
    const stem = (s) => { s = norm(s); return /^[\x00-\u024f\u0400-\u04ff ]+$/.test(s) && s.length > 6 ? s.slice(0, Math.max(4, Math.ceil(s.length * 0.7))) : s; };
    Object.keys(gl).forEach((term) => {
      const t = gl[term];
      if (typeof t !== 'string' || !t.trim() || !term.trim()) return;
      const need = stem(t);
      let total = 0; const miss = [];
      Object.keys(used).forEach((key) => {
        const e = src.byKey[key];
        if (e.zh.indexOf(term) < 0) return;
        // a longer glossary term that holds this one (零件栏 holds 零件) is another word
        if (Object.keys(gl).some((o) => o !== term && o.indexOf(term) >= 0 && e.zh.indexOf(o) >= 0 && e.zh.split(o).join('').indexOf(term) < 0)) return;
        total++;
        if (norm(used[key].text).indexOf(need) < 0) miss.push(key);
      });
      if (total >= 4 && miss.length >= 3 && miss.length > total * 0.5) warn('', '术语「' + term + '」在术语表里译作「' + t + '」，可原文有它的 ' + total + ' 条里，' + miss.length + ' 条的译文没用这个译名（如 ' + miss.slice(0, 3).join('、') + '）。同一个术语请用同一个译名；如果只是词形变化，可以不管。');
    });
  }
  return finish();

  function finish() {
    const total = src.list.length;
    const out = {};
    src.list.forEach((e) => { if (used[e.key] && used[e.key].text.trim()) out[e.key] = used[e.key].text; });
    const n = Object.keys(out).length;
    // out of date: a translation of another Chinese text, where nothing newer translates the key
    const old = stale.filter((it) => !Object.prototype.hasOwnProperty.call(out, it.key));
    const oldKeys = [...new Set(old.map((it) => it.key))];
    return {
      lang: typeof lang === 'string' ? lang : null, name: name || null, errors, warnings, notes,
      total, used: n, missing: Math.max(0, total - n - oldKeys.length), stale: oldKeys.length, staleKeys: oldKeys,
      unknown: unknown.length, moved: moved.length, unmarked: Object.keys(out).filter((k) => used[k].unmarked).length,
      strings: out, staleItems: old, glossary: gl || {},
    };
  }
}
// several parts of one answer → one pack (later parts win)
function combine(parts) {
  const out = { strings: {} };
  parts.forEach((p) => {
    ['format', 'version', 'lang', 'name'].forEach((k) => { if (p[k] != null && out[k] == null) out[k] = p[k]; });
    if (p.lang != null && out.lang != null && p.lang !== out.lang) out.langClash = [out.lang, p.lang];
    if (p.glossary && typeof p.glossary === 'object' && !Array.isArray(p.glossary)) out.glossary = Object.assign(out.glossary || {}, p.glossary);
    else if (p.glossary != null && out.glossary == null) out.glossary = p.glossary;
    let s = p.strings;
    // an answer that left out the "strings" wrapper: its keys are the strings
    if (s == null && Object.keys(p).some((k) => /^[a-z]+\.[A-Za-z0-9_.-]+(#[0-9a-f]{6})?$/.test(k))) { s = {}; Object.keys(p).forEach((k) => { if (/^[a-z]+\.[A-Za-z0-9_.-]+(#[0-9a-f]{6})?$/.test(k)) s[k] = p[k]; }); }
    if (s && typeof s === 'object' && !Array.isArray(s)) Object.assign(out.strings, s);
    else if (s != null) out.badStrings = true;
  });
  return out;
}
// files (one answer, in one or more files) → { report, pack }
function checkFiles(files, src, opts) {
  opts = opts || {};
  const parts = [];
  const errors = [];
  files.forEach((f) => {
    const r = readFile(f);
    if (r.error) errors.push({ key: '', message: (files.length > 1 ? rel(path.resolve(f)) + '：' : '') + r.error });
    r.parts.forEach((p) => parts.push(p));
  });
  const pack = combine(parts);
  if (pack.lang == null && opts.lang) pack.lang = opts.lang;
  if (!parts.length) return { report: { lang: null, name: null, errors, warnings: [], notes: [], total: src.list.length, used: 0, missing: src.list.length, stale: 0, staleKeys: [], unknown: 0, moved: 0, unmarked: 0, strings: {}, staleItems: [], glossary: {} }, pack };
  const report = checkPack(pack, src, { lang: opts.fileLang });
  if (pack.langClash) report.errors.unshift({ key: '', message: '几个部分的 "lang" 不一样（' + pack.langClash.join('、') + '）：一次只能检查一门语言。' });
  if (pack.badStrings) report.errors.unshift({ key: '', message: '"strings" 应该是 { "键": "译文", … }。' });
  report.errors = errors.concat(report.errors);
  return { report, pack };
}
function reportText(label, r) {
  const lines = [];
  lines.push(label + '：' + r.errors.length + ' 处错误，' + r.warnings.length + ' 条提醒；' + (r.lang ? r.lang + (r.name ? '（' + r.name + '）' : '') + '，' : '') +
    r.total + ' 条里译了 ' + r.used + ' 条' + (r.missing ? '，还有 ' + r.missing + ' 条没译（游戏里显示中文）' : '') + (r.stale ? '，' + r.stale + ' 条的原文改过（显示中文）' : '') +
    (r.unknown ? '，' + r.unknown + ' 条不认识的键（已忽略）' : '') + '。');
  r.notes.forEach((n) => lines.push('  · ' + n));
  if (r.errors.length) { lines.push('错误（不改好不能用，打包也会停下）：'); r.errors.forEach((i) => lines.push('  ✗ ' + (i.key ? i.key + '：' : '') + i.message)); }
  if (r.warnings.length) { lines.push('提醒（能用，最好看一眼）：'); r.warnings.forEach((i) => lines.push('  ! ' + (i.key ? i.key + '：' : '') + i.message)); }
  return lines.join('\n');
}

// ---------------------------------------------------------------------------------------------- the build
// every text/i18n/<lang>.json → { packs: { lang: { name, strings } }, reports: [{ file, lang, name, errors, warnings, … }] }
function langFiles(dir) {
  dir = dir || DIR;
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) return [];
  return fs.readdirSync(dir).sort().filter((f) => /\.json$/.test(f) && LANG_RE.test(f.slice(0, -5)) && f.slice(0, -5) !== 'zh-CN').map((f) => path.join(dir, f));
}
function loadPacks(G, opts) {
  opts = opts || {};
  const src = sourceOf(G);
  const packs = {}, reports = [];
  langFiles(opts.dir).forEach((file) => {
    const fileLang = path.basename(file, '.json');
    const { report } = checkFiles([file], src, { fileLang });
    report.file = rel(file);
    report.lang = report.lang || fileLang;
    report.name = report.name || fileLang;
    reports.push(report);
    if (!report.errors.length) packs[fileLang] = { name: report.name, strings: report.strings };
  });
  return { packs, reports };
}

// ---------------------------------------------------------------------------------------------- export
const README_SOURCE = '《SPICE》要翻译的全部文字。"strings" 里每一条：键（# 后面是校验码，连同键原样抄回）→ { "zh": 中文原文, "where": 显示在哪, "who": 谁说的, "max": 建议的最大宽度（汉字算 2 格，字母算 1 格）, "note": 给译者的话 }。翻译方法见 text/i18n/PROMPT-translate.md；交回的格式：{ "format": "spice-i18n", "version": 1, "lang": "…", "strings": { "键#校验码": "译文" } }。';
function sourceEntry(e, src) {
  const c = CTX.describe(e, src.G);
  const o = { zh: e.zh };
  if (c.where) o.where = c.where;
  if (c.who) o.who = c.who;
  if (c.max) o.max = c.max;
  if (c.note) o.note = c.note;
  return o;
}
// the entries that belong together (a section of the interface, a level with its scenes) are never split
function unitOf(e) {
  if (e.kind === 'ui') return 'ui:' + e.key.split('.').slice(0, 2).join('.');
  if (e.kind === 'level') return 'level:' + e.level.replace(/s\d+$/, '');
  if (e.kind === 'story') return e.level ? 'level:' + e.level.replace(/s\d+$/, '') : 'scene:' + e.scene;
  return e.kind;
}
function splitParts(list, opts) {
  opts = opts || {};
  const cost = (e) => [...e.zh].length + 12;
  const total = list.reduce((a, e) => a + cost(e), 0);
  const n = opts.parts ? Math.max(1, opts.parts | 0) : Math.max(1, Math.ceil(total / ((opts.maxChars || PART_CHARS) * 1.25)));
  if (n === 1) return [list];
  const target = total / n;
  const parts = [[]];
  let acc = 0, done = 0, unit = null;
  list.forEach((e) => {
    const u = unitOf(e);
    // a new part starts between two units, once this part has its share
    if (u !== unit && parts.length < n && acc >= target * 0.92 && parts[parts.length - 1].length) { done += acc; acc = 0; parts.push([]); }
    unit = u;
    parts[parts.length - 1].push(e);
    acc += cost(e);
  });
  return parts;
}
function sourceDoc(list, src, extra) {
  const strings = {};
  list.forEach((e) => { strings[e.key + '#' + e.mark] = sourceEntry(e, src); });
  return Object.assign({ _readme: README_SOURCE, format: SOURCE_FORMAT, version: 1, lang: 'zh-CN' }, extra || {}, { strings });
}
// compact enough to read and to paste: one string per line
function stringifySource(doc) {
  const head = Object.keys(doc).filter((k) => k !== 'strings');
  const lines = ['{'];
  head.forEach((k) => lines.push('  ' + JSON.stringify(k) + ': ' + (doc[k] && typeof doc[k] === 'object' && !Array.isArray(doc[k]) ? stringifyFlat(doc[k], '  ') : JSON.stringify(doc[k])) + ','));
  lines.push('  "strings": {');
  const keys = Object.keys(doc.strings);
  keys.forEach((k, i) => {
    const v = doc.strings[k];
    const body = typeof v === 'string' ? JSON.stringify(v) : '{ ' + Object.keys(v).map((f) => JSON.stringify(f) + ': ' + JSON.stringify(v[f])).join(', ') + ' }';
    lines.push('    ' + JSON.stringify(k) + ': ' + body + (i < keys.length - 1 ? ',' : ''));
  });
  lines.push('  }', '}');
  return lines.join('\n') + '\n';
}
function stringifyFlat(obj, indent) {
  const keys = Object.keys(obj);
  if (!keys.length) return '{}';
  return '{\n' + keys.map((k) => indent + '  ' + JSON.stringify(k) + ': ' + JSON.stringify(obj[k])).join(',\n') + '\n' + indent + '}';
}
// the full source and its parts, as { <file name relative to text/i18n>: text }
function exportSource(src, opts) {
  opts = opts || {};
  const files = {};
  files[SOURCE_NAME] = stringifySource(sourceDoc(src.list, src));
  const parts = splitParts(src.list, opts);
  if (parts.length > 1) parts.forEach((p, i) => { files['parts/source.zh-CN.part-' + (i + 1) + 'of' + parts.length + '.json'] = stringifySource(sourceDoc(p, src, { part: (i + 1) + '/' + parts.length })); });
  return files;
}
// what a language still needs: the strings its file does not translate, or translated from another Chinese text
function exportTodo(lang, src, opts) {
  opts = opts || {};
  const file = path.join(opts.dir || DIR, lang + '.json');
  let have = {}, glossary = {}, name = src.G.I18N.NAMES[lang] || undefined;
  if (fs.existsSync(file)) {
    const { report } = checkFiles([file], src, { fileLang: lang });
    have = report.strings; glossary = report.glossary || {}; name = report.name || name;
  }
  const list = opts.all ? src.list : src.list.filter((e) => !Object.prototype.hasOwnProperty.call(have, e.key));
  const extra = { for: lang };
  if (name) extra.name = name;
  if (Object.keys(glossary).length) extra.glossary_so_far = glossary;
  const files = {};
  if (!list.length) return { files, count: 0 };
  const parts = splitParts(list, opts);
  if (parts.length === 1) files['todo/' + lang + '.json'] = stringifySource(sourceDoc(list, src, extra));
  else parts.forEach((p, i) => { files['todo/' + lang + '.part-' + (i + 1) + 'of' + parts.length + '.json'] = stringifySource(sourceDoc(p, src, Object.assign({}, extra, { part: (i + 1) + '/' + parts.length }))); });
  return { files, count: list.length };
}
// a translation file as the tool writes it: the strings in the game's order, each key with its mark
function packDoc(lang, name, glossary, strings, src, staleItems) {
  const out = { format: FORMAT, version: 1, lang: lang };
  if (name) out.name = name;
  if (glossary && Object.keys(glossary).length) out.glossary = glossary;
  out.strings = {};
  src.list.forEach((e) => { if (Object.prototype.hasOwnProperty.call(strings, e.key)) out.strings[e.key + '#' + e.mark] = strings[e.key]; });
  // translations of a Chinese text that has changed stay in the file (with their old mark) until they are redone
  (staleItems || []).forEach((it) => { if (!Object.prototype.hasOwnProperty.call(strings, it.key) && typeof it.text === 'string') out.strings[it.raw] = it.text; });
  return out;
}
function stringifyPack(doc) { return stringifySource(doc); }

// ---------------------------------------------------------------------------------------------- command line
function writeFiles(dir, files, clean) {
  (clean || []).forEach((sub) => {
    const d = path.join(dir, sub.dir);
    if (!fs.existsSync(d)) return;
    fs.readdirSync(d).filter((f) => sub.re.test(f)).forEach((f) => fs.unlinkSync(path.join(d, f)));
  });
  Object.keys(files).forEach((name) => {
    const p = path.join(dir, name);
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.writeFileSync(p, files[name]);
  });
}
function main(argv) {
  const cmd = argv[0];
  const args = argv.slice(1);
  const opt = {}; const files = [];
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--lang' || a === '--parts' || a === '--max-chars' || a === '--out' || a === '--dir') { opt[a.slice(2)] = args[++i]; if (opt[a.slice(2)] == null) { console.error(a + ' 后面要跟一个值'); return 1; } }
    else if (a === '--missing' || a === '--all') opt[a.slice(2)] = true;
    else if (a.slice(0, 2) === '--') { console.error('不认识的选项 ' + a); return 1; }
    else files.push(a);
  }
  const dir = opt.dir ? path.resolve(opt.dir) : DIR;
  const split = { parts: opt.parts ? Number(opt.parts) : 0, maxChars: opt['max-chars'] ? Number(opt['max-chars']) : 0 };
  if (cmd === 'export') {
    const src = sourceOf();
    if (opt.lang) {
      if (!LANG_RE.test(opt.lang) || opt.lang === 'zh-CN') { console.error('--lang 后面要跟语言代码（en、ja、zh-TW、pt-BR…）'); return 1; }
      const res = exportTodo(opt.lang, src, Object.assign({ dir, all: !!opt.all }, split));
      const esc = opt.lang.replace(/[-]/g, '\\-');
      writeFiles(dir, res.files, [{ dir: 'todo', re: new RegExp('^' + esc + '(\\.part-\\d+of\\d+)?\\.json$') }]);
      if (!res.count) { console.log(opt.lang + '：没有要翻译的了（text/i18n/' + opt.lang + '.json 是全的）。'); return 0; }
      console.log(opt.lang + '：还要翻译 ' + res.count + ' 条，写在：');
      Object.keys(res.files).forEach((f) => console.log('  ' + rel(path.join(dir, f))));
      console.log('把 text/i18n/PROMPT-translate.md 和上面的文件交给模型；回答存成文件后：node tools/i18n.js merge <回答.json>');
      return 0;
    }
    const out = exportSource(src, split);
    writeFiles(dir, out, [{ dir: 'parts', re: /^source\.zh-CN\.part-\d+of\d+\.json$/ }]);
    const chars = src.list.reduce((a, e) => a + [...e.zh].length, 0);
    console.log('导出了 ' + src.list.length + ' 条、' + chars + ' 个字：');
    Object.keys(out).forEach((f) => console.log('  ' + rel(path.join(dir, f)) + '（' + Object.keys(JSON.parse(out[f]).strings).length + ' 条）'));
    return 0;
  }
  if (cmd === 'check') {
    if (!files.length) { console.error('用法：node tools/i18n.js check <文件> [<文件> …]'); return 1; }
    const src = sourceOf();
    const single = files.length === 1 && path.resolve(path.dirname(files[0])) === dir && LANG_RE.test(path.basename(files[0], '.json'));
    const { report } = checkFiles(files, src, { fileLang: single ? path.basename(files[0], '.json') : null, lang: opt.lang });
    console.log(reportText(files.map((f) => rel(path.resolve(f))).join(' + '), report));
    return report.errors.length ? 1 : 0;
  }
  if (cmd === 'merge') {
    if (!files.length) { console.error('用法：node tools/i18n.js merge <回答.json> [<第二部分.json> …] [--lang ja]'); return 1; }
    const src = sourceOf();
    const { report } = checkFiles(files, src, { lang: opt.lang });
    console.log(reportText(files.map((f) => rel(path.resolve(f))).join(' + '), report));
    if (report.errors.length || !report.lang) { console.log('有错误：什么都没有写。'); return 1; }
    const lang = report.lang;
    const target = opt.out ? path.resolve(opt.out) : path.join(dir, lang + '.json');
    // what the language's file already holds stays; the answer goes over it
    let strings = {}, glossary = {}, staleItems = [], name = report.name;
    const existing = path.join(dir, lang + '.json');
    if (fs.existsSync(existing)) {
      const old = checkFiles([existing], src, { fileLang: lang }).report;
      if (old.errors.length) { console.log(rel(existing) + ' 本身有错误（node tools/i18n.js check ' + rel(existing) + '）：先改好它，什么都没有写。'); return 1; }
      strings = old.strings; glossary = old.glossary || {}; name = report.name || old.name;
      staleItems = old.staleItems.filter((it) => !Object.prototype.hasOwnProperty.call(report.strings, it.key));
    }
    Object.assign(strings, report.strings);
    Object.assign(glossary, report.glossary || {});
    staleItems = staleItems.concat(report.staleItems.filter((it) => !Object.prototype.hasOwnProperty.call(strings, it.key)));
    const doc = packDoc(lang, name === src.G.I18N.NAMES[lang] ? name : name, glossary, strings, src, staleItems);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, stringifyPack(doc));
    const n = Object.keys(strings).length;
    console.log('写好了 ' + rel(target) + '：' + src.list.length + ' 条里有 ' + n + ' 条译文' + (n < src.list.length ? '，其余 ' + (src.list.length - n) + ' 条显示中文' : '') + '。接下来：node build.js');
    return 0;
  }
  if (cmd === 'status') {
    const src = sourceOf();
    const list = langFiles(dir);
    console.log('简体中文（原文）：' + src.list.length + ' 条');
    if (!list.length) console.log('text/i18n/ 里还没有别的语言。');
    list.forEach((f) => { const r = checkFiles([f], src, { fileLang: path.basename(f, '.json') }).report; console.log(reportText(rel(f), Object.assign({}, r, { errors: r.errors, warnings: [], notes: [] })).split('\n')[0].replace('0 条提醒', r.warnings.length + ' 条提醒')); });
    return 0;
  }
  console.error('用法：node tools/i18n.js export [--lang ja] | check <文件…> | merge <文件…> | status   （说明：text/i18n/README.md）');
  return 1;
}

if (require.main === module) process.exit(main(process.argv.slice(2)));
module.exports = {
  DIR, SOURCE_NAME, FORMAT, SOURCE_FORMAT, LANG_RE, mark, width, tokens, placeholders, sourceOf, techTokens, readAnswer, readFile, combine,
  checkPack, checkFiles, reportText, langFiles, loadPacks, exportSource, exportTodo, splitParts, sourceDoc, stringifySource, packDoc, stringifyPack, main,
};
