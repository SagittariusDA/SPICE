#!/usr/bin/env node
// Polishing the game's Chinese text with another model (the owner's steps: text/polish/README.md).
//
//   node tools/polish.js export                 write the text in parts, text/polish/todo/NN-<tier>.txt, and
//                                               text/polish/manifest.json (which text each tag was made from)
//   node tools/polish.js check <file|folder> …  check an answer, change nothing
//   node tools/polish.js merge <file|folder> …  check, write the answer into the game's sources, then read the game
//                                               again: exactly the polished texts may have changed, or all is put back
//
//   --kit=DIR selects a separate set of parts and manifest for a particular build. Export creates a new directory.
// Options: --force (merge texts whose source changed after the export, too), --verbose (check: list every note).
//
// A part is plain text a person can read. 〔tag〕 names a text (「mos-1 题面」, 「mos-1 提示 2」, 「net.err.fetNodes」) or a
// scene (「mos-1 过关前」, one 「说话人：台词」 per line). Lines that start with 参考 or ==== are for the reader and are skipped.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const DIR = path.join(ROOT, 'text', 'polish');
const I18N = require('./i18n.js');
const TextPack = require('../src/textpack.js').TextPack;

const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/') || p;
const size = (s) => [...String(s)].length;
const mark = (s) => crypto.createHash('sha1').update(s, 'utf8').digest('hex').slice(0, 8);
// a sum that must not break over two rows holds no-break spaces in the source; a model sees and returns plain ones
const plain = (s) => String(s).replace(/\u00a0/g, ' ');
const unbroken = (s, raw) => (raw.includes('\u00a0') ? s.replace(/(\d) ([+=]) (?=\d)/g, '$1\u00a0$2\u00a0') : s);

// ---------------------------------------------------------------------------------------------- the texts
const WHO = { narrator: '旁白', xiaofu: '小伏', delta: 'Δ', rewop: 'Rewop', latot: 'Latot' };
const WHO_KEY = Object.assign({ 德尔塔: 'delta', delta: 'delta', 'Latot la Noitcif': 'latot' }, Object.fromEntries(Object.entries(WHO).map(([k, v]) => [v, k])));
const NUM = '一二三四五六七八九十'.split('');
const nth = (n) => (n <= 10 ? NUM[n - 1] : '十' + NUM[n - 11]);

// The longest text that still fits where it shows (measured from 360×640 to 1440×900), per kind of text.
const LIMIT = { line: 60, 题面: 150, 目标: 80, 教程: 70, 提示: 100, 答案: 100, 历史档案: 120, 简介: 90 };

// words that must stay, what a level's own words mean, the words on its workbench, what each scene is about: the 参考 lines
const { KEEP, LEVEL, SCREEN, ABOUT } = require('./polish-notes.js');

// interface text worth polishing: sentences. Names, labels, units and words for screen readers stay as they are.
const SKIP = /(Aria|\.aria|AriaDone|AriaLocked|AriaList)$|^(list|char|stage|netlist|cpu)\.|^ui\.(film|title|scene|storyLog\.replay|settings\.motto|level|part|scan|goal|value\.at|beat\.say|step)\b|^tier\.|\.(title|tab|star|job\.\w+)\b|^logic\.(counted|drv|card)|^(fpga|mc|mod|vhdl)\.(formula|text|say|gate|block)\b|^net\.(letter|bus)$|^manual\.(parts\.(cost|desc)|spice\.form)$|\.text\.(head|gate|list)$|^mod\.g\.(d|r)\.|^mod\.g\.cards$|^mc\.(crew\.(map|ask)|share\.chart)$|^ui\.beat\.strayLost$/;
const han = (s) => (String(s).match(/[\u3400-\u9fff]/g) || []).length;
const isSentence = (e) => !SKIP.test(e.key) && (han(e.zh) >= 14 || (han(e.zh) >= 9 && /[，。；：？！]/.test(e.zh)));

// → { files: [{ name, title, sections: [{ head, notes, units }] }], units: Map tag → unit }
// unit: { tag, field, key, zh } or { tag, scene, lines: [{ who, text }] }
function collect(G) {
  const src = I18N.sourceOf(G);
  G = src.G;
  const units = new Map(), files = [];
  const text = (tag, field, key, level) => {
    const e = src.byKey[key];
    if (!e) return null;
    const u = { tag, field, key, zh: plain(e.zh), raw: e.zh, level: level || null };
    units.set(tag, u);
    return u;
  };
  const scene = (tag, name, lines, level) => {
    if (!Array.isArray(lines) || !lines.length) return null;
    const u = { tag, scene: name, lines: lines.map((l) => ({ who: l.who, text: l.text })), level: level || null };
    units.set(tag, u);
    return u;
  };
  const S = G.STORY;
  const sentences = (re) => src.list.filter((e) => e.kind === 'ui' && re.test(e.key) && isSentence(e)).map((e) => text(e.key, '界面', e.key));
  const levelSection = (l) => {
    const id = l.id, side = l.side != null, notes = [];
    const sig = [];
    if ((l.inputs || []).length) sig.push('输入 ' + l.inputs.join('、'));
    if ((l.outputs || []).length) sig.push('输出 ' + l.outputs.join('、'));
    if ((l.palette || []).length) sig.push('零件栏 ' + l.palette.join('、'));
    notes.push('委托人 ' + l.client + (sig.length ? '；' + sig.join('；') : '') + '。');
    const keep = (G.LEVEL_STORY && G.LEVEL_STORY[id] && G.LEVEL_STORY[id].keep) || l.keep || [];
    if (keep.length) notes.push('这一关必须出现的词：' + keep.join('、') + '。');
    if (LEVEL[id]) notes.push(LEVEL[id]);
    if (SCREEN[id]) notes.push('画面上印着这些词，说到它们的时候要用一样的叫法：' + SCREEN[id].join('、') + '。');
    const parent = side && G.LEVELS.find((x) => x.id === l.parent);
    return {
      head: id + '　' + l.title + (side ? '（支线，排在「' + (parent ? parent.title : l.parent) + '」后面，没有对白）' : ''),
      notes,
      units: [
        scene(id + ' 过关前', id + '.before', l.dialogueBefore, id),
        text(id + ' 题面', '题面', 'level.' + id + '.brief', id),
        text(id + ' 目标', '目标', 'level.' + id + '.goal', id),
      ].concat((l.tutorial || []).map((s, i) => text(id + ' 教程 ' + (i + 1), '教程', 'level.' + id + '.tutorial.' + (i + 1), id)),
        (l.hints || []).map((h, i) => (l.hints.length > 3 && i === l.hints.length - 1 // the last one is the solution, as in src/ui.js (hasAnswer)
          ? text(id + ' 答案', '答案', 'level.' + id + '.hints.' + (i + 1), id)
          : text(id + ' 提示 ' + (i + 1), '提示', 'level.' + id + '.hints.' + (i + 1), id))),
        [scene(id + ' 过关后', id + '.after', l.dialogueAfter, id), text(id + ' 历史档案', '历史档案', 'level.' + id + '.fact', id)]).filter(Boolean),
    };
  };
  // the sentences of a tier's own workbench go with the tier: they need its story and its words
  const BENCH = { cpu: /^(asm|run\.cpu|manual\.(bus|asm))\./, vhdl: /^vhdl\./, fpga: /^fpga\./, mc: /^mc\./, mod: /^mod\./ };
  const benchKeys = new RegExp(Object.values(BENCH).map((r) => r.source).join('|'));
  G.TIERS.forEach((t, i) => {
    const no = String(i + 1).padStart(2, '0'), levels = G.LEVELS.filter((l) => l.tier === t.id), sections = [];
    if (!i) sections.push({ head: '序章', notes: ['游戏一开始播放，玩家对这个世界还一无所知。'], units: [scene('序章', 'prologue', S.prologue)] });
    sections.push({ head: '第' + nth(i + 1) + '层　' + t.name, notes: [], units: [text(t.id + ' 简介', '简介', 'tier.' + t.id + '.blurb'), scene(t.id + ' 开场', 'tier.' + t.id + '.intro', S.tierIntro[t.id])].filter(Boolean) });
    levels.filter((l) => l.side == null).forEach((l) => sections.push(levelSection(l)));
    const outro = scene(t.id + ' 收尾', 'tier.' + t.id + '.outro', (S.tierOutro || {})[t.id]);
    if (outro) sections.push({ head: '第' + nth(i + 1) + '层收尾', notes: [], units: [outro] });
    if (i === G.TIERS.length - 1) sections.push({ head: '尾声', notes: ['最后一句原样保留。'], units: [scene('尾声', 'epilogue', S.epilogue)] });
    if (BENCH[t.id]) sections.push({ head: '这一层的说明和报错', notes: ['花括号里的内容由游戏填进去，例如 {n} 会换成一个数。'], units: sentences(BENCH[t.id]) });
    files.push({ name: no + '-' + t.id + '.txt', title: '第' + nth(i + 1) + '层　' + t.name, sections });
    const sides = levels.filter((l) => l.side != null);
    if (sides.length) files.push({ name: no + '-' + t.id + '-side.txt', title: '第' + nth(i + 1) + '层　' + t.name + '：支线练习关', sections: sides.map(levelSection) });
  });
  const ph = '花括号里的内容由游戏填进去，例如 {name} 会换成零件的名字。';
  files.push({ name: '13-manual.txt', title: '游戏说明和零件介绍', sections: [
    { head: '游戏说明（玩家随时可以打开看）', notes: ['方括号里是键盘按键，例如 [Tab]。', ph], units: sentences(/^manual\.(?!bus|asm)/) },
    { head: '零件介绍（把鼠标停在零件上时显示）', notes: [], units: src.list.filter((e) => e.kind === 'part' && e.field !== 'name').map((e) => text(e.key, '零件', e.key)) },
  ] });
  files.push({ name: '14-messages.txt', title: '报错和界面提示语', sections: [
    { head: '运行测试没通过时的说明', notes: [ph], units: sentences(new RegExp('^(run|sim)\\.(?!cpu\\.)')) },
    { head: '在网表里写电路时的报错', notes: [ph, 'M、R、V、X 这些字母和「例如」后面的代码不能改。'], units: sentences(/^(net|logic)\./) },
    { head: '界面上的句子', notes: [ph], units: sentences(/^(ui|editor)\./) },
  ] });
  files.forEach((f) => { f.sections.forEach((s) => { s.units = s.units.filter(Boolean); }); f.sections = f.sections.filter((s) => s.units.length); });
  // (a key may match two groups: the first keeps it)
  const seen = new Set();
  files.forEach((f) => f.sections.forEach((s) => { s.units = s.units.filter((u) => !seen.has(u.tag) && seen.add(u.tag)); }));
  if (benchKeys) units.forEach((u, tag) => { if (!seen.has(tag)) units.delete(tag); });
  return { files, units, G, src };
}
const keepWords = (tag) => KEEP[tag] || [];
const sourceText = (u) => (u.lines ? u.lines.map((l) => l.who + ':' + l.text).join('\n') : u.zh);

// ---------------------------------------------------------------------------------------------- export
function partText(f) {
  const out = ['《SPICE》待润色的文字　' + f.name.replace(/\.txt$/, '') + '　' + f.title, '（〔〕是标签，要原样留着。「参考」和「====」开头的行是给你看的，不用改，也不用交回来。）'];
  f.sections.forEach((s) => {
    out.push('', '', '==== ' + s.head + ' ====');
    s.notes.forEach((n) => out.push('参考：' + n));
    s.units.forEach((u) => {
      out.push('');
      if (ABOUT[u.tag]) out.push('参考：' + ABOUT[u.tag]);
      if (keepWords(u.tag).length) out.push('参考：这些字后面还会被引用，要一字不差地留着：' + keepWords(u.tag).map((w) => '“' + w + '”').join('、') + '。');
      out.push('〔' + u.tag + '〕');
      if (u.lines) u.lines.forEach((l) => out.push(WHO[l.who] + '：' + l.text));
      else out.push(u.zh);
    });
  });
  return out.join('\n') + '\n';
}
function exportAll(kit) {
  const c = collect();
  const TODO = path.join(kit || DIR, 'todo'), MANIFEST = path.join(kit || DIR, 'manifest.json');
  // A second export must not replace files that someone may already be editing.
  if (kit) {
    fs.mkdirSync(kit);
    fs.mkdirSync(path.join(kit, 'done'));
  }
  fs.mkdirSync(TODO, { recursive: true });
  if (!kit) fs.readdirSync(TODO).filter((n) => /^\d\d-.*\.txt$/.test(n)).forEach((n) => fs.unlinkSync(path.join(TODO, n)));
  const files = {}, marks = {};
  c.files.forEach((f) => {
    fs.writeFileSync(path.join(TODO, f.name), partText(f));
    files[f.name] = [];
    f.sections.forEach((s) => s.units.forEach((u) => { files[f.name].push(u.tag); marks[u.tag] = mark(sourceText(u)); }));
  });
  fs.writeFileSync(MANIFEST, JSON.stringify({ _readme: '由 node tools/polish.js export 生成。记着每个标签导出时的原文，放回游戏时用来发现原文后来又改过的地方。', files, marks }, null, 1) + '\n');
  c.files.forEach((f) => {
    let n = 0, k = 0;
    f.sections.forEach((s) => s.units.forEach((u) => { n += u.lines ? u.lines.reduce((a, l) => a + size(l.text), 0) : size(u.zh); k++; }));
    console.log(rel(path.join(TODO, f.name)) + '：' + k + ' 段，' + n + ' 字');
  });
  return 0;
}

// ---------------------------------------------------------------------------------------------- reading an answer
const wide = (s) => s.replace(/[\uFF10-\uFF19\uFF21-\uFF3A\uFF41-\uFF5A]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0));
const tagOf = (s, known) => {
  const t = wide(s).replace(/[\s\u3000]+/g, ' ').trim();
  if (known.has(t)) return t;
  const u = t.replace(/ ?(过关前|过关后|题面|目标|教程|提示|答案|历史档案|简介|开场|收尾) ?(\d*)$/, (m, f, n) => ' ' + f + (n ? ' ' + n : ''));
  return known.has(u) ? u : null;
};
// small slips of a keyboard or a model that have one right reading
const HAN = '[\\u3400-\\u9fff」”）』]';
function tidy(s) {
  const FULL = { ',': '，', ';': '；', ':': '：', '?': '？', '!': '！' };
  return s.replace(/\*\*/g, '').replace(/"([^"]*)"/g, '“$1”')
    .replace(new RegExp('(' + HAN + ')([,;:?!])\\s?', 'g'), (m, a, b) => a + FULL[b])
    .replace(new RegExp('(' + HAN + ')\\.(?=$|[”」）])', 'g'), '$1。')
    .replace(/(^|[^.])\.{3,6}(?!\.)/g, '$1……').replace(/\s+$/, '').trim();
}
const SPEAKER = /^[*\s]*(旁白|小伏|Δ|德尔塔|delta|Rewop|Latot la Noitcif|Latot)[*\s]*((?:（[^（）]*）|\([^()]*\))?)[*\s]*[：:][*\s]*(.+)$/;
// → { texts: Map tag → string | [{ who, text }], problems: [string], notes: string }
function parse(body, units) {
  const texts = new Map(), problems = [], notes = [];
  let tag = null, inNotes = false;
  const lines = String(body).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((raw, i) => {
    const s = raw.replace(/[\u200b\ufeff]/g, '').trim(), at = '第 ' + (i + 1) + ' 行';
    if (!s || /^`{3}/.test(s)) return;
    if (/^[#>*\s]*={3,}/.test(s)) { tag = null; inNotes = false; return; }
    const m = /^[#>*\s]*([〔【\[])([^〔〕【】\[\]]+)[〕】\]][*\s]*[：:]?\s*(.*)$/.exec(s);
    const t = m && tagOf(m[2], units);
    if (t) {
      tag = t; inNotes = false;
      if (texts.has(t)) { problems.push(at + '：标签〔' + t + '〕出现了两次，用后面这一次的。'); texts.delete(t); }
      if (m[3]) add(m[3], at);
      return;
    }
    if (m && /^备注/.test(m[2].trim())) { inNotes = true; tag = null; if (m[3]) notes.push(m[3]); return; }
    if (inNotes) { notes.push(s); return; }
    if (m && m[1] !== '[') { problems.push(at + '：不认识的标签〔' + m[2].trim() + '〕，它下面的文字没有读。'); tag = null; return; }
    if (/^(参考|《SPICE》待润色|（〔〕是标签)/.test(s) || !tag) return;
    add(s, at);
  });
  function add(s, at) {
    if (/^参考[：:]/.test(s)) return;
    const u = units.get(tag);
    if (!u.lines) { texts.set(tag, (texts.has(tag) ? texts.get(tag) : '') + tidy(s)); return; }
    if (!texts.has(tag)) texts.set(tag, []);
    const m = SPEAKER.exec(s);
    if (!m) { problems.push(at + '：〔' + tag + '〕里这一句没写是谁说的：' + s.slice(0, 30)); return; }
    texts.get(tag).push({ who: WHO_KEY[m[1]], text: tidy(m[2].replace('(', '（').replace(')', '）') + m[3]) });
  }
  return { texts, problems, notes: notes.join('\n') };
}

// ---------------------------------------------------------------------------------------------- checking
const names = (s) => [...String(s).matchAll(/「([^」]*)」/g)].map((m) => m[1]);
const holes = (s) => (String(s).match(/\{[^{}]*\}|<\/?b>|\[[A-Za-z0-9+]+\]/g) || []).sort().join(' ');
// Where a thing stands on the screen differs between a phone and a computer. What teaches the player to build may not say it; a
// scene or a brief may say where something stands in a room, as long as it does not talk about the screen.
const POSITION = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
const ON_SCREEN = /零件栏|画布|网表|真值表|步骤表|打印纸|按钮|面板|屏幕|运行测试|对话框/;
const TEACHES = ['目标', '教程', '提示', '答案'];
const tokens = (s) => new Set(I18N.tokens(s));
// → { errors: [], warnings: [] } for one text
function checkText(u, now, ctx) {
  const errors = [], warnings = [];
  const err = (m) => errors.push('〔' + u.tag + '〕' + m), warn = (m) => warnings.push('〔' + u.tag + '〕' + m);
  const old = u.lines ? u.lines.map((l) => l.text).join('\n') : u.zh, text = u.lines ? now.map((l) => l.text).join('\n') : now;
  if (!text.trim()) { err('是空的。'); return { errors, warnings }; }
  if (/\uFFFD/.test(text)) err('有读不出来的字符，文件要存成 UTF-8。');
  if (holes(old) !== holes(text)) err('花括号、按键或加粗标记和原文不一样。原文有 ' + (holes(old) || '无') + '，现在是 ' + (holes(text) || '无') + '。');
  if (/`|\*\*|(^|\n)(#+|[-*]) /.test(text) && !/`|\*\*|(^|\n)(#+|[-*]) /.test(old)) warn('里有 Markdown 记号。');
  keepWords(u.tag).filter((w) => !text.includes(w)).forEach((w) => err('里少了“' + w + '”，后面的剧情会引用它。'));
  if (u.lines) {
    const had = new Set(u.lines.map((l) => l.who));
    now.forEach((l) => { if (!had.has(l.who)) (l.who === 'delta' && ctx.silent(u) ? err : warn)('原来这场戏里没有「' + WHO[l.who] + '」说话' + (l.who === 'delta' && ctx.silent(u) ? '。第八层起 Δ 已经不会说话了。' : '。')); });
    now.forEach((l) => { if (size(l.text) > LIMIT.line) warn('有一句 ' + size(l.text) + ' 字，超过 ' + LIMIT.line + ' 字，要拆成两句：' + l.text.slice(0, 24) + '……'); });
    const card = /^第.{1,3}层级 · [^：]+：/.exec(u.lines[0].text);
    if (card && now[0].text.indexOf(card[0]) !== 0) err('第一句应该以“' + card[0] + '”开头。');
  } else {
    const max = LIMIT[u.field];
    if (max && size(text) > max) {
      // The last answer is stored in hints too. Match the level check before writing a draft.
      if (u.field === '提示' || u.field === '答案') err('有 ' + size(text) + ' 字，超过关卡提示的 ' + max + ' 字上限。');
      else warn('有 ' + size(text) + ' 字，超过 ' + max + ' 字，画面上放不下。');
    }
    const a = tokens(old), b = tokens(text);
    const lost = [...a].filter((t) => !b.has(t)), more = [...b].filter((t) => !a.has(t) && !ctx.tokensOf(u).has(t));
    if (lost.length) (u.field === '题面' ? err : warn)('少了这些数字或名字：' + lost.join('、') + '。');
    if (more.length) warn('多了原文没有的数字或名字：' + more.join('、') + '。');
    const lostNames = names(old).filter((n) => !names(text).includes(n)), newNames = names(text).filter((n) => !names(old).includes(n) && !ctx.names.has(n));
    if (lostNames.length) warn('少了 ' + lostNames.map((n) => '「' + n + '」').join('') + '。');
    if (newNames.length) warn('多了界面上没有的名字 ' + newNames.map((n) => '「' + n + '」').join('') + '。');
    const label = (SCREEN[u.level] || []).filter((w) => size(w) > 1 && old.includes(w) && !text.includes(w));
    if (label.length) warn('少了画面上的叫法“' + label.join('”“') + '”，玩家会对不上。');
    if (u.field === '提示' && /答案/.test(text)) warn('提示里不要说“答案”。');
    if (TEACHES.includes(u.field) && /上一关|前一关/.test(text) && !/上一关|前一关/.test(old)) warn('写了“上一关”。玩家打关的顺序不一定一样，要写关卡的名字。');
    if (u.field === '提示' && size(old) >= 30 && size(text) > size(old) * 2) warn('比原来长了一倍多，看看有没有多说出一步。');
  }
  if (POSITION.test(text) && !POSITION.test(old) && (TEACHES.includes(u.field) || ON_SCREEN.test(text))) warn('用了方位词“' + POSITION.exec(text)[0] + '”，手机和电脑的排法不一样，玩家会找错地方。');
  if (size(old) >= 20 && size(text) < size(old) * 0.85) warn('比原来短了（' + size(old) + ' 字变成 ' + size(text) + ' 字）。');
  return { errors, warnings };
}
function context(c) {
  const uiNames = new Set(c.src.list.filter((e) => e.kind === 'ui' && size(e.zh) <= 12).map((e) => e.zh).concat(c.G.LEVELS.map((l) => l.title), c.G.TIERS.map((t) => t.name)));
  c.units.forEach((u) => { if (!u.lines) names(u.zh).forEach((n) => uiNames.add(n)); });
  const byLevel = {};
  return {
    names: uiNames,
    // Δ pulls his own supply at the end of tier 7
    silent: (u) => /^(tier\.)?(cpu|vhdl|fpga|mc|mod)\b|^epilogue$/.test(u.scene),
    // a number or a pin that the level already names somewhere may move from one text to another
    tokensOf: (u) => {
      if (!u.level) return new Set();
      return byLevel[u.level] || (byLevel[u.level] = new Set([...c.units.values()].filter((x) => x.level === u.level).flatMap((x) => [...tokens(x.lines ? x.lines.map((l) => l.text).join('\n') : x.zh)])));
    },
  };
}
const same = (u, now) => (u.lines ? sourceText(u) === now.map((l) => l.who + ':' + l.text).join('\n') : u.zh === now);

function listFiles(args) {
  const out = [];
  args.forEach((a) => {
    const p = path.resolve(a);
    if (!fs.existsSync(p)) throw new Error('找不到 ' + a);
    if (fs.statSync(p).isDirectory()) fs.readdirSync(p).filter((n) => /\.(txt|md)$/i.test(n) && !/^README|^PROMPT/i.test(n)).sort().forEach((n) => out.push(path.join(p, n)));
    else out.push(p);
  });
  if (!out.length) throw new Error('没有找到要检查的 .txt 文件。');
  return out;
}
// read and check every file → { c, texts: Map, errors, warnings, stale }
function review(args, quiet, kit) {
  const source = path.join(kit || DIR, 'manifest.json');
  const manifest = kit || fs.existsSync(source) ? JSON.parse(fs.readFileSync(source, 'utf8')) : { files: {}, marks: {} };
  if (!manifest.files || !manifest.marks) throw new Error('原文清单不完整，请检查 ' + source);
  const c = collect(), ctx = context(c);
  const all = new Map(), errors = [], warnings = [], stale = [];
  listFiles(args).forEach((file) => {
    let body;
    try { body = new TextDecoder('utf-8', { fatal: true }).decode(fs.readFileSync(file)); } catch (e) { errors.push(rel(file) + '：不是 UTF-8 编码，请另存为 UTF-8。'); return; }
    const r = parse(body, c.units), e = r.problems.filter((p) => /没写是谁说的|不认识的标签/.test(p)), w = r.problems.filter((p) => !e.includes(p));
    // which part is this answer? The one most of its tags belong to.
    const score = Object.entries(manifest.files).map(([name, tags]) => [name, tags.filter((t) => r.texts.has(t)).length]).sort((a, b) => b[1] - a[1])[0];
    const part = score && score[1] ? score[0] : null;
    if (!r.texts.size) e.push('没有读到任何标签〔〕，这份不是按格式交回来的文字。');
    const missing = part ? manifest.files[part].filter((t) => !r.texts.has(t) && c.units.has(t)) : [];
    if (missing.length) w.push('少了 ' + missing.length + ' 段，游戏里会保留原来的文字：' + missing.slice(0, 12).map((t) => '〔' + t + '〕').join('') + (missing.length > 12 ? '……' : ''));
    let changed = 0, a = 0, b = 0;
    r.texts.forEach((now, tag) => {
      const u = c.units.get(tag);
      if (same(u, now)) { if (!all.has(tag)) all.set(tag, now); return; }
      changed++;
      a += size(u.lines ? u.lines.map((l) => l.text).join('') : u.zh);
      b += size(u.lines ? now.map((l) => l.text).join('') : now);
      const k = checkText(u, now, ctx);
      e.push(...k.errors); w.push(...k.warnings);
      if (manifest.marks[tag] && manifest.marks[tag] !== mark(sourceText(u))) stale.push(tag);
      all.set(tag, now);
    });
    if (!quiet) {
      console.log('\n' + path.basename(file) + (part && part !== path.basename(file) ? '（对应 ' + part + '）' : '') + '：读到 ' + r.texts.size + ' 段，改了 ' + changed + ' 段' + (a ? '，改过的部分从 ' + a + ' 字变成 ' + b + ' 字（' + Math.round(b / a * 100) + '%）' : '') + '。');
      e.forEach((m) => console.log('  错误  ' + m));
      w.forEach((m) => console.log('  提醒  ' + m));
      if (r.notes) console.log('  它的备注：\n    ' + r.notes.split('\n').join('\n    '));
    }
    errors.push(...e); warnings.push(...w);
  });
  // what the story checker of the game says about the same text
  const pack = storyPack(c, all);
  if (Object.keys(pack.levels).length || pack.tiers || pack.prologue || pack.epilogue) {
    const base = TextPack.loadBuiltin(), res = TextPack.validate(pack, base), before = new Set(TextPack.validate(base, null).warnings.map((i) => i.path + i.message));
    const said = (list) => list.filter((i) => !before.has(i.path + i.message) && !/超过 \d+ 个字|少了这些技术标记|方位/.test(i.message)).map((i) => i.path + '：' + i.message);
    const e = said(res.errors), w = said(res.warnings);
    if (!quiet && (e.length || w.length)) { console.log('\n剧情检查：'); e.forEach((m) => console.log('  错误  ' + m)); w.forEach((m) => console.log('  提醒  ' + m)); }
    errors.push(...e); warnings.push(...w);
  }
  if (!quiet) {
    if (stale.length) console.log('\n下面 ' + stale.length + ' 段的原文在导出以后又改过，放回游戏时会跳过（要强行覆盖就加 --force）：\n  ' + stale.map((t) => '〔' + t + '〕').join(''));
    console.log('\n合计：' + errors.length + ' 处错误，' + warnings.length + ' 条提醒。' + (errors.length ? '有错误的地方要先改好。' : '可以放进游戏。'));
  }
  return { c, texts: all, errors, warnings, stale };
}

// ---------------------------------------------------------------------------------------------- writing back
// the changed story texts as a partial text pack (docs/CONTRACT.md §10)
function storyPack(c, texts) {
  const pack = { format: 'spice-story-text', version: 1, lang: 'zh-CN', levels: {} };
  const level = (id) => pack.levels[id] || (pack.levels[id] = {});
  const tier = (id) => { pack.tiers = pack.tiers || {}; return pack.tiers[id] || (pack.tiers[id] = {}); };
  texts.forEach((now, tag) => {
    const u = c.units.get(tag);
    if (same(u, now)) return;
    if (u.lines) {
      const m = /^tier\.(\w+)\.(intro|outro)$/.exec(u.scene), n = /^([a-z]+-\d+)\.(before|after)$/.exec(u.scene);
      if (m) tier(m[1])[m[2]] = now; else if (n) level(n[1])[n[2]] = now; else pack[u.scene] = now;
    } else if (u.field === '题面' || u.field === '历史档案') level(u.level)[u.field === '题面' ? 'brief' : 'fact'] = now;
    else if (u.field === '简介') tier(u.key.split('.')[1]).blurb = now;
  });
  return pack;
}
const inStory = (u) => !!u.lines || ['题面', '历史档案', '简介'].includes(u.field);
const quote = (s, q) => q + s.replace(/\\/g, '\\\\').split(q).join('\\' + q).replace(/\n/g, '\\n').replace(/\u00a0/g, '\\u00A0') + q;
const walk = (dir) => fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : /\.js$/.test(d.name) ? [path.join(dir, d.name)] : []));
// replace one string literal in the sources; → an error message, or null
function patch(files, u, now) {
  const own = u.level ? [path.join(ROOT, 'src', 'levels', u.level + '.js')] : u.field === '零件' ? walk(path.join(ROOT, 'src')).filter((f) => !/[\\/](levels|i18n|stages)[\\/]/.test(f)) : walk(path.join(ROOT, 'src', 'i18n')).filter((f) => !/i18n\.js$/.test(f));
  for (const q of ["'", '"', '`']) {
    const lit = quote(u.raw, q), hits = [];
    own.forEach((f) => {
      if (!files.has(f)) files.set(f, { old: fs.readFileSync(f, 'utf8') });
      const F = files.get(f), body = F.now || F.old;
      for (let i = body.indexOf(lit); i >= 0; i = body.indexOf(lit, i + 1)) hits.push([f, i]);
    });
    // the same sentence may stand under two keys: take the one behind this key
    const mine = hits.length > 1 && u.field === '界面' ? hits.filter(([f, i]) => { const F = files.get(f), b = F.now || F.old; return new RegExp('[\'"]' + u.key.replace(/[.]/g, '\\.') + '[\'"]\\s*:\\s*$').test(b.slice(Math.max(0, i - 120), i)); }) : hits;
    if (mine.length === 1) {
      const [f, i] = mine[0], F = files.get(f), body = F.now || F.old;
      F.now = body.slice(0, i) + quote(now, q) + body.slice(i + lit.length);
      return null;
    }
    if (mine.length > 1) return '〔' + u.tag + '〕在源文件里出现了 ' + mine.length + ' 次，没法确定改哪一处：' + u.zh.slice(0, 24);
  }
  return '〔' + u.tag + '〕在源文件里找不到原句，要手工改：' + u.zh.slice(0, 24);
}
// the game's texts, read by a new process from the files as they are now
function readGame() {
  const code = 'const p=require(' + JSON.stringify(__filename) + ');const c=p.collect();const all={};c.src.list.forEach(e=>{if(e.kind!=="story")all[e.key]=e.zh;});const sc={};c.units.forEach(u=>{if(u.lines)sc[u.tag]=u.lines.map(l=>l.who+":"+l.text).join("\\n");});process.stdout.write(JSON.stringify({all,sc}));';
  const r = spawnSync(process.execPath, ['-e', code], { cwd: ROOT, encoding: 'utf8', maxBuffer: 1 << 26 });
  if (r.status) throw new Error('改完以后游戏读不起来了：' + (r.stderr || '').split('\n').slice(0, 6).join('\n'));
  return JSON.parse(r.stdout);
}
function merge(args, opts) {
  const r = review(args, false, opts.kit);
  if (r.errors.length) { console.error('\n没有写入任何文件。'); return 1; }
  const c = r.c, skip = new Set(opts.force ? [] : r.stale), todo = new Map();
  r.texts.forEach((now, tag) => { const u = c.units.get(tag); if (!skip.has(tag) && !same(u, now)) todo.set(tag, u.lines ? now : unbroken(now, u.raw)); });
  if (!todo.size) { console.log('\n没有需要写入的改动。'); return 0; }
  const before = readGame(), files = new Map(), failed = [];
  // the story and the side levels' texts, through the game's own validator
  const pack = storyPack(c, todo), base = TextPack.loadBuiltin(), merged = TextPack.merge(base, pack);
  const main = path.join(ROOT, 'text', 'story.zh-CN.json'), rest = JSON.parse(JSON.stringify(merged));
  TextPack.sideFiles().forEach((file) => {
    const old = fs.readFileSync(file, 'utf8'), part = JSON.parse(old);
    Object.keys(part.levels || {}).forEach((id) => { if (merged.levels[id]) { part.levels[id] = merged.levels[id]; delete rest.levels[id]; } });
    if (Object.keys(pack.levels).some((id) => part.levels[id])) files.set(file, { old, now: TextPack.stringify(part) });
  });
  if (Object.keys(pack).some((k) => ['prologue', 'epilogue', 'tiers'].includes(k)) || Object.keys(pack.levels).some((id) => rest.levels[id])) files.set(main, { old: fs.readFileSync(main, 'utf8'), now: TextPack.stringify(rest) });
  // the rest are string literals in the sources
  todo.forEach((now, tag) => { const u = c.units.get(tag); if (!inStory(u)) { const e = patch(files, u, now); if (e) failed.push(e); } });
  if (failed.length) { failed.forEach((m) => console.error('  错误  ' + m)); console.error('\n没有写入任何文件。'); return 1; }
  const changed = [...files].filter(([, F]) => F.now != null && F.now !== F.old);
  const back = () => changed.forEach(([f, F]) => fs.writeFileSync(f, F.old));
  changed.forEach(([f, F]) => fs.writeFileSync(f, F.now));
  let after;
  try { after = readGame(); } catch (e) { back(); console.error('\n' + e.message + '\n已经恢复原样。'); return 1; }
  // exactly the polished texts may differ
  const want = { all: Object.assign({}, before.all), sc: Object.assign({}, before.sc) }, wrong = [];
  todo.forEach((now, tag) => { const u = c.units.get(tag); if (u.lines) want.sc[tag] = now.map((l) => l.who + ':' + l.text).join('\n'); else want.all[u.key] = now; });
  ['all', 'sc'].forEach((k) => new Set(Object.keys(want[k]).concat(Object.keys(after[k]))).forEach((x) => { if (want[k][x] !== after[k][x]) wrong.push(x); }));
  if (wrong.length) { back(); console.error('\n写进去以后，游戏里读到的文字和预期不一样：' + wrong.slice(0, 10).join('、') + '。已经恢复原样。'); return 1; }
  console.log('\n已写入 ' + todo.size + ' 段，改了 ' + changed.length + ' 个文件，游戏里读到的文字和交回来的一致。' + (skip.size ? '跳过了 ' + skip.size + ' 段（原文后来改过）。' : ''));
  console.log('接着运行：\n  node --test tests/          有些测试写死了旧句子或旧字数，见 text/polish/README.md\n  node tools/i18n.js export   更新给翻译用的原文\n  node build.js               重新生成游戏');
  return 0;
}

function main(argv) {
  const opts = { force: argv.includes('--force') }, args = argv.filter((a) => !a.startsWith('--')), cmd = args.shift();
  const kits = argv.filter(a => a === '--kit' || a.startsWith('--kit='));
  if (kits.length) {
    const dir = kits[0].slice('--kit='.length);
    if (kits.length !== 1 || !dir.trim()) { console.error('请用 --kit=文件夹 指定一份润色包。'); return 1; }
    opts.kit = path.resolve(dir);
  }
  try {
    if (cmd === 'export') return exportAll(opts.kit);
    if (cmd === 'check' && args.length) return review(args, false, opts.kit).errors.length ? 1 : 0;
    if (cmd === 'merge' && args.length) return merge(args, opts);
  } catch (e) {
    if (cmd === 'export' && opts.kit && e.code === 'EEXIST') console.error('这个文件夹已经存在，请换一个新名字。');
    else console.error(e.message);
    return 1;
  }
  console.log(['用法：', '  node tools/polish.js export                 导出待润色的文字到 text/polish/todo/',
    '  node tools/polish.js check <文件或文件夹>   检查交回来的文字，不改游戏', '  node tools/polish.js merge <文件或文件夹>   检查，然后写进游戏的源文件',
    '  三条命令均可加 --kit=文件夹 选择单独的润色包，导出时用新文件夹。'].join('\n'));
  return cmd ? 1 : 0;
}
module.exports = { collect, partText, parse, tidy, checkText, context, review, LIMIT, isSentence, main };
if (require.main === module) process.exitCode = main(process.argv.slice(2));
