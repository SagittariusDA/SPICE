/* SPICE — story text packs (docs/CONTRACT.md §10).
 * SPICE.TextPack: validate / merge / stringify / parseLoose / summarize a text pack (the format of
 * text/story.zh-CN.json). The game shows only the built-in text (build.js inlines the file); these functions
 * serve the build and tools/check-text.js, which check a text, read a model's raw answer and merge a partial
 * answer into the file. Nothing here changes the text from inside the game.
 * The v1.1 game kept a text a player imported in localStorage['spice.text.v1']: that record is no longer read;
 * dropStored() removes it (src/ui.js calls it when the game starts).
 * One validator for the build, tools/check-text.js and the tests. Node-safe: no DOM; the storage is only
 * touched inside dropStored(). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  // ---------------------------------------------------------------- fixed keys (CONTRACT §10)
  const STORE_KEY = 'spice.text.v1';
  const FORMAT = 'spice-story-text';
  const VERSION = 1;
  const FILE_NAME = 'story.zh-CN.json';
  const CHARACTER_KEYS = ['delta', 'xiaofu', 'rewop', 'latot', 'narrator'];
  const TIER_KEYS = ['mos', 'gate', 'adder', 'alu', 'seq', 'can', 'spi', 'cpu', 'vhdl', 'fpga', 'mc', 'mod'];
  // Level ids are not listed here: they are the ids of the built-in text (v1.2; levelIds below). An id is
  // <tier prefix>-<n> for a main level and <main id>s<n> for a side level (支线练习关, CONTRACT §13).
  // The tiers of the story that have no levels yet. Their texts (text/story.t7-t12.zh-CN.json, made from the
  // manuscripts by tools/story-from-markdown.js) are checked against their own level list. An ordinary rewrite of the
  // game's text still cannot introduce a tier or a level by misspelling a key. A tier that gets its levels moves from
  // here to TIER_KEYS.
  const NEXT_TIERS = []; // every tier of the story has its levels now
  const LEVEL_PREFIXES = ['mos', 'gate', 'add', 'alu', 'seq', 'can', 'spi', 'cpu', 'vhdl', 'fpga', 'mc', 'mod'].concat(NEXT_TIERS); // id prefix per tier, in tier order
  const tierKeysFor = (ids) => TIER_KEYS.concat(NEXT_TIERS.filter((k) => ids.some((id) => id.startsWith(k + '-'))));
  const LEVEL_ID_RE = /^([a-z]+)-(\d+)(?:s(\d+))?$/;
  const TOP_KEYS = ['format', 'version', 'lang', 'game', 'characters', 'tiers', 'prologue', 'levels', 'epilogue'];
  const GAME_FIELDS = ['title', 'subtitle'];
  const CHARACTER_FIELDS = ['name', 'title'];
  const TIER_TEXT_FIELDS = ['name', 'era', 'blurb'];
  const TIER_LINE_FIELDS = ['intro', 'outro'];
  const LEVEL_TEXT_FIELDS = ['client', 'brief', 'fact'];
  const LEVEL_LINE_FIELDS = ['before', 'after'];
  const NO_LINE_FIELDS = []; // a side level has no dialogue scenes
  const MAX_LINE_CHARS = 60;
  const LAST_EPILOGUE_LINE = '未完待续 · 下一层级：微处理器';
  // Story slots (v1.5): a tier's intro / outro and a main level's client, brief, before and after may be EMPTY in the
  // built-in text ("" or []): the text is written later. The game skips an empty scene, shows the goal for an
  // empty brief and no client line for an empty client; validate lists the empty slots as `todo`, not as errors.
  const TODO = '待补';
  const EMPTIED = '这里原来有文字，留空会让游戏跳过它';
  const LEVEL_SLOT_TEXT = ['client', 'brief'];
  const NOTICE_KEY = 'spice.text.notice'; // sessionStorage, v1.1: removed with the stored text (dropStored)
  const NOT_UTF8 = '文件不是 UTF-8 编码，请另存为 UTF-8 再试';
  const SIDE_FILE_RE = /^side-[\w-]+\.json$/; // text/side-<group>.json: the side levels' text (CONTRACT §13)

  // what another model tends to write instead of a character key
  const WHO_ALIASES = {
    delta: ['delta', 'Δ', 'δ', '德尔塔', '将军', '前将军', 'Δ叔', 'Δ 叔'],
    xiaofu: ['xiaofu', 'xiao fu', 'xiao_fu', 'xiao-fu', '小伏', '追电少女'],
    rewop: ['rewop', '全知电网总管', '总管'],
    latot: ['latot', 'latot la noitcif', 'latot_la_noitcif', '量子无线充电之父'],
    narrator: ['narrator', 'narration', 'narrater', '旁白', '叙述', '叙述者', '画外音', ''],
  };
  // a key another model tends to invent → the key the format uses
  const KEY_ALIASES = {
    dialogueBefore: 'before', dialogue_before: 'before', dialogBefore: 'before', pre: 'before',
    dialogueAfter: 'after', dialogue_after: 'after', dialogAfter: 'after', post: 'after',
    facts: 'fact', trivia: 'fact', description: 'brief', desc: 'brief', task: 'brief', customer: 'client',
    intros: 'intro', outros: 'outro', level: 'levels', tier: 'tiers', character: 'characters',
    prolog: 'prologue', epilog: 'epilogue', speaker: 'who', role: 'who', name: 'who', line: 'text', content: 'text',
  };
  // glossary and banned words (the same list tests/levels.test.js enforces on the built-in text)
  const BANNED = [
    [/调色板/, '「调色板」应写作「零件栏」'],
    [/元件/, '「元件」应写作「零件」'],
    [/「运行」|“运行”|"运行"/, '按钮的名字是「运行测试」'],
    [/泡泡座(?!椅)/, '「泡泡座」应写作「泡泡座椅」'],
    [/网络/, '「网络」应写作「节点」（电路里的连接点）；“全知电网”等专有名词请写「电网」'],
  ];
  const POSITION_WORDS = /旁边|右边|左边|上方|下方/;
  const MARKDOWN = [
    [/\*\*/, '含有 Markdown 粗体记号 **，游戏里会原样显示出来'],
    [/`/, '含有 Markdown 反引号 `，游戏里会原样显示出来'],
    [/(^|\n)[^\S\n]*#{1,6}[^\S\n]*\S/, '含有 Markdown 标题记号 #，游戏里会原样显示出来'],
  ];
  const HALF_WIDTH = /[\u3400-\u9fff][,;?!:]|[,;?!:][\u3400-\u9fff]/;
  // gate-4's answer (CONTRACT §6): the second form of De Morgan's law, 非(A 或 B) = 非A 且 非B. The built-in
  // text prints only the first form before gate-4 is solved; a rewrite must not bring the second one back.
  // SPOILERS match it in the common spellings: either side first; half- or full-width brackets, or none;
  // other letters or short words in place of A and B (the same two on both sides); 非 / NOT / ¬ / ! / ~,
  // 或 / OR / ∨ / + / |, 且 / 与 / 和 / AND / ∧ / & / ·; and 「或非 = 非A 且 非B」. Whatever joins the two sides
  // counts (=, 等于, 就等于, 也就是, a colon, an arrow, 可以写成, 「和 … 是一回事」): up to JOIN characters that do
  // not end a sentence. The postfix spelling (A+B)' = A'B' is matched too. Every quantifier is bounded, so no
  // text can make these backtrack for long.
  const SPOILERS = (function () {
    const S = '\\s{0,3}';
    const NOT = '(?:非|¬|[!~]|\\bNOT\\b)';
    const OR = '(?:或者?|∨|\\|{1,2}|\\+|\\bOR\\b)';
    const AND = '(?:并且|且|与|和|∧|&{1,2}|·|\\*|\\bAND\\b)';
    const X = '([A-Za-z][A-Za-z0-9]{0,7}|(?:(?![非或且与和并者])[\\u4e00-\\u9fff]){1,4}?)';
    const X0 = X.replace('(', '(?:');
    const OPEN = '[(（\\[]?', CLOSE = '[)）\\]]?';
    const EQ = '(?:={1,2}|＝|≡|⇔|<=>|等于|等价于|等同于|相当于|也?就是|即|是)';
    const neg = (x) => OPEN + NOT + S + x + CLOSE;
    const nor = (a, b) => NOT + S + OPEN + S + a + S + OR + S + b + S + CLOSE;          // 非(A 或 B)
    const both = (a, b) => neg(a) + S + AND + S + neg(b);                                 // 非A 且 非B
    const NOR = '(?:或非|\\bNOR\\b)门?';
    // between the two sides of the formula: anything short that does not end a sentence (the operands are
    // the same on both sides, so a loose join cannot make two unrelated formulas match)
    const JOIN = '[^。！？?；;\\n]{0,10}?';
    // 「或非」 names no operands, so there the join must say "is": an equals word, a colon, an arrow
    const IS = '(?:' + EQ + '|[:：→⇒]|->|=>|写成|写作|叫做?)';
    const PRIME = "['′’]";
    const A1 = '([A-Za-z])';
    const primed = (a, b) => OPEN + a + PRIME + S + '(?:' + AND + S + ')?' + b + PRIME + CLOSE;   // A'B'
    const sumPrimed = (a, b) => '[(（\\[]' + S + a + S + OR + S + b + S + '[)）\\]]' + PRIME;   // (A+B)'
    return [
      nor(X, X) + JOIN + '(?:' + both('\\1', '\\2') + '|' + both('\\2', '\\1') + ')',
      both(X, X) + JOIN + '(?:' + nor('\\1', '\\2') + '|' + nor('\\2', '\\1') + ')',
      NOR + '[^=＝。；！？\\n]{0,12}?' + IS + S + both(X0, X0),
      both(X0, X0) + S + IS + S + NOR,
      sumPrimed(A1, A1) + JOIN + '(?:' + primed('\\1', '\\2') + '|' + primed('\\2', '\\1') + ')',
      primed(A1, A1) + JOIN + '(?:' + sumPrimed('\\1', '\\2') + '|' + sumPrimed('\\2', '\\1') + ')',
    ].map((src) => new RegExp(src, 'i'));
  })();
  // what of gate-4 itself is read before it is solved (the levels played before it: validate, from the level ids)
  const GATE4_EARLY = ['client', 'brief', 'before'];

  // ---------------------------------------------------------------- small helpers
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const chars = (s) => Array.from(s).length;
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const typeName = (v) => (v === null ? 'null' : Array.isArray(v) ? '数组' : ({ string: '字符串', number: '数字', boolean: '布尔值', object: '对象', undefined: '空' })[typeof v] || typeof v);
  const clip = (s, n) => { const a = Array.from(String(s)); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); };
  const noteKey = (k) => k.charAt(0) === '_';

  // ---------------------------------------------------------------- level ids (v1.2: no fixed list)
  // 'gate-4s2' → { prefix: 'gate', n: 4, side: 2, parent: 'gate-4' }; 'gate-4' → { …, side: 0, parent: null }
  function parseLevelId(id) {
    const m = LEVEL_ID_RE.exec(String(id));
    if (!m || LEVEL_PREFIXES.indexOf(m[1]) < 0) return null;
    return { prefix: m[1], n: +m[2], side: m[3] ? +m[3] : 0, parent: m[3] ? m[1] + '-' + m[2] : null };
  }
  const isSideId = (id) => { const p = parseLevelId(id); return !!p && p.side > 0; };
  // play order (the order of SPICE.LEVELS): tier, the main level's number, then the main level before its side levels
  function sortLevelIds(ids) {
    const key = (id) => { const p = parseLevelId(id); return [LEVEL_PREFIXES.indexOf(p.prefix), p.n, p.side]; };
    return ids.filter((id, i) => parseLevelId(id) && ids.indexOf(id) === i).sort((a, b) => {
      const x = key(a), y = key(b);
      return (x[0] - y[0]) || (x[1] - y[1]) || (x[2] - y[2]);
    });
  }
  const idsIn = (pack) => (isObj(pack) && isObj(pack.levels) ? Object.keys(pack.levels).filter((id) => !noteKey(id) && parseLevelId(id)) : []);
  // the built-in text: the page's (build.js inlines it as SPICE.STORY_TEXT), or under Node the
  // files in text/ (loadBuiltin). null when there is none.
  let nodeBuiltin;
  function builtinText() {
    if (isObj(SPICE.STORY_TEXT)) return SPICE.STORY_TEXT;
    if (nodeBuiltin === undefined) { try { nodeBuiltin = loadBuiltin(); } catch (e) { nodeBuiltin = null; } }
    return nodeBuiltin;
  }
  // levelIds(base?, opts?): every level the game has, in play order. opts.levelIds (an array) is the authority when
  // given (build.js and tools/check-text.js pass the ids of the level files); otherwise the ids of `base` together
  // with those of the built-in text.
  function levelIds(base, opts) {
    if (opts && Array.isArray(opts.levelIds)) return sortLevelIds(opts.levelIds.slice());
    return sortLevelIds(idsIn(base).concat(idsIn(builtinText())));
  }
  // A complete set of the tiers to come can be checked and merged offline before their puzzles exist.
  // The build supplies the real ids, which always take priority.
  function storyIds(base, pack, opts) {
    const ids = levelIds(base, opts);
    if ((opts && Array.isArray(opts.levelIds)) || !isObj(pack) || !isObj(pack.tiers)
        || !NEXT_TIERS.every(k => has(pack.tiers, k))) return ids;
    return sortLevelIds(ids.concat(idsIn(pack).filter(id => NEXT_TIERS.includes(parseLevelId(id).prefix))));
  }
  // Node only: the built-in text as the build makes it: text/story.zh-CN.json with every text/side-*.json (the side
  // levels' text, one partial pack per group) merged over it in name order. opts: { dir, extra: [files] }.
  // Throws when a file cannot be read as JSON; the caller validates the result.
  function loadBuiltin(opts) {
    if (typeof require !== 'function' || typeof module === 'undefined') return null;
    const fs = require('fs'), path = require('path');
    opts = opts || {};
    const dir = opts.dir || path.join(__dirname, '..', 'text');
    const readJson = (file) => {
      const raw = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
      try { return JSON.parse(raw); } catch (e) {
        const m = /position (\d+)/.exec(e.message);
        let where = '';
        if (m) { const before = raw.slice(0, +m[1]); where = ' (line ' + (before.split('\n').length) + ', column ' + (before.length - before.lastIndexOf('\n')) + ')'; }
        const err = new Error(path.relative(path.join(dir, '..'), file) + ' is not valid JSON' + where + ': ' + e.message);
        err.file = file;
        throw err;
      }
    };
    let pack = readJson(path.join(dir, FILE_NAME));
    sideFiles(opts).forEach((file) => {
      const part = readJson(file);
      pack = merge(pack, part, { levelIds: idsIn(pack).concat(idsIn(part).filter(isSideId)) });
    });
    return pack;
  }
  // Node only: the ids of the level files (src/levels/*.js, then those of opts.extraLevelDirs), read by running
  // the files in a vm context of their own; null when there is no src/levels/ next to this file. The build and
  // tools/check-text.js use them to ask for text for every level.
  function levelFileIds(opts) {
    if (typeof require !== 'function' || typeof module === 'undefined') return null;
    const fs = require('fs'), path = require('path'), vm = require('vm');
    const dir = path.join(__dirname, 'levels');
    if (!fs.existsSync(path.join(dir, '_lib.js'))) return null;
    const ctx = vm.createContext({});
    const run = (file) => vm.runInContext(fs.readFileSync(file, 'utf8'), ctx, { filename: file });
    run(path.join(dir, '_lib.js'));
    [dir].concat((opts && opts.extraLevelDirs) || []).forEach((d) => {
      fs.readdirSync(d).filter((f) => /\.js$/.test(f) && f !== '_lib.js').sort().forEach((f) => run(path.join(d, f)));
    });
    return Array.from(ctx.SPICE._levelDefs, (l) => String(l.id)); // (an array of this realm, not the vm's)
  }
  // The side-level text files of the built-in text, in the order loadBuiltin merges them (Node only).
  function sideFiles(opts) {
    const fs = require('fs'), path = require('path');
    opts = opts || {};
    const dir = opts.dir || path.join(__dirname, '..', 'text');
    return fs.readdirSync(dir).filter((f) => SIDE_FILE_RE.test(f)).sort().map((f) => path.join(dir, f)).concat(opts.extra || []);
  }

  function guessWho(who, base) {
    const w = String(who == null ? '' : who).trim().toLowerCase();
    for (const key of CHARACTER_KEYS) {
      if (WHO_ALIASES[key].some((a) => a.toLowerCase() === w)) return key;
      const c = base && base.characters && base.characters[key];
      if (c && w && ((typeof c.name === 'string' && c.name.toLowerCase() === w) || (typeof c.title === 'string' && c.title.toLowerCase() === w))) return key;
    }
    return null;
  }

  // Technical tokens of a brief: pin names (A, B, Y, S0, CIN, COUT; "A1A0" counts as A1 and A0), the transistor
  // family names, and numbers. Everything else (names, places) is free text.
  function techTokens(text) {
    const out = [];
    const re = /[A-Za-z0-9]+/g;
    let m;
    while ((m = re.exec(String(text)))) {
      const w = m[0];
      if (/^\d+$/.test(w) || /^[NPC]MOS$/.test(w)) { if (out.indexOf(w) < 0) out.push(w); continue; }
      if (/^(?:CIN|COUT|[ABCSY][0-9]?)+$/.test(w)) {
        (w.match(/CIN|COUT|[ABCSY][0-9]?/g) || []).forEach((p) => { if (out.indexOf(p) < 0) out.push(p); });
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- validate
  // validate(pack, base): pack may be partial (an import, or one part of a rewrite) and is checked against the
  // built-in text `base`. validate(pack) with no base checks a complete file (the built-in one): every key must
  // be there. Returns { errors: [{ path, message }], warnings: [{ path, message }], todo: [{ path, message: '待补' }] }.
  // todo (v1.5): the story slots a complete text leaves empty (a tier's intro / outro, a main level's client, brief,
  // before, after): they are neither errors nor warnings. A partial pack has no todo list of its own (always []):
  // a slot it leaves empty is a warning when the built-in text has text there (it cannot be emptied), and nothing
  // when the built-in slot is empty too.
  // A complete text may hold the story slots of a main level that has no level file yet (opts.levelIds does not
  // name it), as long as all four are empty: the slots are reserved, and counted as todo.
  // opts.levelIds: the ids of the levels the game has (default: levelIds(base)). With it, a level that `base` does
  // not have yet (a new side level's text) must bring its client and brief.
  function validate(pack, base, opts) {
    const errors = [], warnings = [], todo = [];
    let LEVEL_IDS = storyIds(base, pack, opts);
    if (!LEVEL_IDS.length) LEVEL_IDS = sortLevelIds(idsIn(pack)); // no reference at all (a sandbox): the pack's own ids
    let MAIN_IDS = LEVEL_IDS.filter((id) => !isSideId(id));
    const strictNew = !!(opts && Array.isArray(opts.levelIds));
    const err = (path, message) => errors.push({ path: path, message: message });
    const warn = (path, message) => warnings.push({ path: path, message: message });
    const full = !base;
    if (!isObj(pack)) {
      err('', '文本包必须是一个 JSON 对象（以 { 开头、以 } 结尾），现在是' + typeName(pack) + '。');
      return { errors: errors, warnings: warnings, todo: todo };
    }
    // reserved slots: a main level of the text with no level file yet, every story slot empty
    if (full && isObj(pack.levels)) {
      const blank = (v) => v === undefined || (typeof v === 'string' && !v.trim()) || (Array.isArray(v) && !v.length);
      const reserved = idsIn(pack).filter((id) => LEVEL_IDS.indexOf(id) < 0 && !isSideId(id) && isObj(pack.levels[id]) &&
        LEVEL_SLOT_TEXT.concat(LEVEL_LINE_FIELDS).every((f) => blank(pack.levels[id][f])));
      if (reserved.length) { LEVEL_IDS = sortLevelIds(LEVEL_IDS.concat(reserved)); MAIN_IDS = LEVEL_IDS.filter((id) => !isSideId(id)); }
    }
    const tierKeys = tierKeysFor(MAIN_IDS);
    const finale = TIER_KEYS.includes('mod'); // the text holds the end of the story: no teaser, and mod-5 runs into the epilogue
    // an empty story slot at `path`; filled: what the built-in text has there (undefined when it has no such key)
    const slot = (path, filled) => {
      if (full) todo.push({ path: path, message: TODO });
      else if (typeof filled === 'string' && filled.trim()) warn(path, EMPTIED + '。');
      else if (Array.isArray(filled) && filled.length) warn(path, '这里原来有台词，留空不会删掉它们：合并时保留原来的这一场。');
    };
    const baseAt = (a, b, c) => { const o = base && isObj(base[a]) && isObj(base[a][b]) ? base[a][b] : null; return o ? o[c] : undefined; };

    const unknownKey = (path, k, allowed) => {
      if (noteKey(k)) return;
      const alias = KEY_ALIASES[k];
      warn(path, '不认识的键 "' + k + '"，已忽略。' + (alias && allowed.indexOf(alias) >= 0 ? '是不是想写 "' + alias + '"？' : '这里可以用的键：' + allowed.join('、') + '。'));
    };
    const missing = (path, what) => { if (full) err(path, '缺少' + what + '。'); };

    // prose checks shared by every text field
    const checkProse = (path, s, isDialogue) => {
      if (s.indexOf('\uFFFD') >= 0) err(path, '这里有读不出来的字符「\uFFFD」：' + NOT_UTF8 + '。原文：「' + clip(s, 30) + '」');
      BANNED.forEach((b) => { if (b[0].test(s)) warn(path, '用词：' + b[1] + '。原文：「' + clip(s, 30) + '」'); });
      MARKDOWN.forEach((b) => { if (b[0].test(s)) warn(path, b[1] + '。原文：「' + clip(s, 30) + '」'); });
      if (HALF_WIDTH.test(s)) warn(path, '中文里夹着半角标点（, ; ? ! :），应使用全角标点（，；？！：）。原文：「' + clip(s, 30) + '」');
      if (isDialogue && POSITION_WORDS.test(s)) {
        warn(path, '对话里出现了屏幕方位词「' + POSITION_WORDS.exec(s)[0] + '」；手机和电脑上的布局不同，请不要用方位指代界面。原文：「' + clip(s, 30) + '」');
      }
    };
    // isSlot: a story slot (may be empty: slot()); given as the built-in value's holder { filled }
    const checkText = (path, v, label, allowEmpty, isSlot) => {
      if (typeof v !== 'string') { err(path, label + '必须是字符串，现在是' + typeName(v) + '。'); return false; }
      if (!v.trim()) { if (isSlot) slot(path, isSlot.filled); else if (!allowEmpty) warn(path, label + '是空的。'); return true; }
      checkProse(path, v, false);
      return true;
    };
    const checkLines = (path, v, label, isSlot) => {
      if (!Array.isArray(v)) { err(path, label + '必须是数组（每一项是 { "who": …, "text": … }），现在是' + typeName(v) + '。'); return false; }
      if (!v.length) {
        if (isSlot) { slot(path, isSlot.filled); return true; }
        err(path, label + '是空数组：至少要有一句台词。'); return false;
      }
      let ok = true;
      v.forEach((ln, i) => {
        const p = path + '[' + i + ']';
        if (!isObj(ln)) { err(p, '每句台词必须写成 { "who": …, "text": … }，现在是' + typeName(ln) + '。'); ok = false; return; }
        if (typeof ln.who !== 'string' || CHARACTER_KEYS.indexOf(ln.who) < 0) {
          ok = false;
          if (!has(ln, 'who')) err(p, '这句台词缺少 "who"（说话人）。可用：' + CHARACTER_KEYS.join('、') + '。');
          else {
            const g = guessWho(ln.who, base || pack);
            err(p, '说话人 "who" 写成了 ' + JSON.stringify(ln.who) + '，' + (g ? '应写作 "' + g + '"' : '它不是角色键') + '。可用：' + CHARACTER_KEYS.join('、') + '。');
          }
        }
        if (typeof ln.text !== 'string') { err(p, '这句台词的 "text" 必须是字符串，现在是' + typeName(ln.text) + '。'); ok = false; }
        else if (!ln.text.trim()) { err(p, '这句台词的 "text" 是空的。'); ok = false; }
        else {
          const n = chars(ln.text);
          if (n > MAX_LINE_CHARS) warn(p, '这句台词有 ' + n + ' 个字，超过 ' + MAX_LINE_CHARS + ' 个字：对话框里会太挤，请拆成两句。原文：「' + clip(ln.text, 24) + '」');
          checkProse(p, ln.text, true);
        }
        Object.keys(ln).forEach((k) => { if (k !== 'who' && k !== 'text') unknownKey(p, k, ['who', 'text']); });
      });
      return ok;
    };

    // ---- top level
    Object.keys(pack).forEach((k) => { if (TOP_KEYS.indexOf(k) < 0) unknownKey(k, k, TOP_KEYS); });
    if (!has(pack, 'format')) warn('format', '缺少 "format": "' + FORMAT + '"（仍可使用）。');
    else if (pack.format !== FORMAT) err('format', '"format" 必须是 "' + FORMAT + '"，现在是 ' + JSON.stringify(pack.format) + '。');
    if (!has(pack, 'version')) warn('version', '缺少 "version": ' + VERSION + '（仍可使用）。');
    else if (pack.version !== VERSION) err('version', '"version" 必须是数字 ' + VERSION + '，现在是 ' + JSON.stringify(pack.version) + '。');
    if (has(pack, 'lang') && typeof pack.lang !== 'string') err('lang', '"lang" 必须是字符串。');
    else if (full && !has(pack, 'lang')) err('lang', '缺少 "lang"。');

    // ---- game
    if (has(pack, 'game')) {
      if (!isObj(pack.game)) err('game', '"game" 必须是对象，现在是' + typeName(pack.game) + '。');
      else {
        Object.keys(pack.game).forEach((k) => { if (GAME_FIELDS.indexOf(k) < 0) unknownKey('game.' + k, k, GAME_FIELDS); });
        GAME_FIELDS.forEach((f) => {
          if (has(pack.game, f)) checkText('game.' + f, pack.game[f], '游戏' + (f === 'title' ? '标题' : '副标题'));
          // Old packs may still contain a subtitle. It is no longer required or displayed.
          else if (f === 'title') missing('game.title', '游戏标题');
        });
      }
    } else missing('game', ' "game"');

    // ---- characters
    if (has(pack, 'characters')) {
      if (!isObj(pack.characters)) err('characters', '"characters" 必须是对象，现在是' + typeName(pack.characters) + '。');
      else {
        Object.keys(pack.characters).forEach((k) => {
          if (noteKey(k)) return;
          const p = 'characters.' + k, c = pack.characters[k];
          if (CHARACTER_KEYS.indexOf(k) < 0) {
            const g = guessWho(k, base || pack);
            err(p, '没有 "' + k + '" 这个角色' + (g ? '，应写作 "' + g + '"' : '') + '。角色键固定为：' + CHARACTER_KEYS.join('、') + '。');
            return;
          }
          if (!isObj(c)) { err(p, '角色必须是对象 { "name": …, "title": … }，现在是' + typeName(c) + '。'); return; }
          Object.keys(c).forEach((f) => { if (CHARACTER_FIELDS.indexOf(f) < 0) unknownKey(p + '.' + f, f, CHARACTER_FIELDS); });
          CHARACTER_FIELDS.forEach((f) => {
            // the narrator has no name on purpose
            if (has(c, f)) checkText(p + '.' + f, c[f], f === 'name' ? '角色名字' : '角色头衔', f === 'name');
            else missing(p + '.' + f, f === 'name' ? '角色名字 "name"' : '角色头衔 "title"');
          });
        });
        CHARACTER_KEYS.forEach((k) => { if (!has(pack.characters, k)) missing('characters.' + k, '角色 "' + k + '"'); });
      }
    } else missing('characters', ' "characters"');

    // ---- tiers
    if (has(pack, 'tiers')) {
      if (!isObj(pack.tiers)) err('tiers', '"tiers" 必须是对象，现在是' + typeName(pack.tiers) + '。');
      else {
        Object.keys(pack.tiers).forEach((k) => {
          if (noteKey(k)) return;
          const p = 'tiers.' + k, t = pack.tiers[k];
          if (tierKeys.indexOf(k) < 0) { err(p, '没有 "' + k + '" 这个层级。层级键固定为：' + tierKeys.join('、') + '。'); return; }
          if (!isObj(t)) { err(p, '层级必须是对象，现在是' + typeName(t) + '。'); return; }
          const allowed = TIER_TEXT_FIELDS.concat(TIER_LINE_FIELDS);
          Object.keys(t).forEach((f) => { if (allowed.indexOf(f) < 0) unknownKey(p + '.' + f, f, allowed); });
          TIER_TEXT_FIELDS.forEach((f) => {
            const label = { name: '层级名称', era: '层级年代', blurb: '层级简介' }[f];
            if (has(t, f)) checkText(p + '.' + f, t[f], label); else missing(p + '.' + f, label + ' "' + f + '"');
          });
          TIER_LINE_FIELDS.forEach((f) => {
            // The final puzzle goes straight into the epilogue. Do not repeat it as an outro.
            if (finale && k === 'mod' && f === 'outro' && !has(t, f)) return;
            const label = f === 'intro' ? '层级开场对话' : '层级收尾对话';
            if (has(t, f)) checkLines(p + '.' + f, t[f], label, { filled: baseAt('tiers', k, f) }); else missing(p + '.' + f, label + ' "' + f + '"');
          });
        });
        tierKeys.forEach((k) => { if (!has(pack.tiers, k)) missing('tiers.' + k, '层级 "' + k + '"'); });
      }
    } else missing('tiers', ' "tiers"');

    // ---- prologue / epilogue
    if (has(pack, 'prologue')) checkLines('prologue', pack.prologue, '序章'); else missing('prologue', '序章 "prologue"');
    if (has(pack, 'epilogue')) {
      checkLines('epilogue', pack.epilogue, '尾声');
      if (Array.isArray(pack.epilogue) && pack.epilogue.length) {
        const last = pack.epilogue[pack.epilogue.length - 1];
        if (!finale && isObj(last) && typeof last.text === 'string' && last.text !== LAST_EPILOGUE_LINE) {
          warn('epilogue[' + (pack.epilogue.length - 1) + ']', '尾声的最后一句应保持为「' + LAST_EPILOGUE_LINE + '」（下一层级的预告），现在是「' + clip(last.text, 30) + '」。');
        }
      }
    } else missing('epilogue', '尾声 "epilogue"');

    // ---- levels
    if (has(pack, 'levels')) {
      if (!isObj(pack.levels)) err('levels', '"levels" 必须是对象（键是关卡编号，如 "mos-1"），现在是' + typeName(pack.levels) + '。');
      else {
        Object.keys(pack.levels).forEach((id) => {
          if (noteKey(id)) return;
          const p = 'levels.' + id, lv = pack.levels[id];
          if (LEVEL_IDS.indexOf(id) < 0) {
            const sides = LEVEL_IDS.length - MAIN_IDS.length;
            warn(p, '没有 "' + id + '" 这一关，已忽略。关卡编号：' + MAIN_IDS.join('、') + (sides ? '；支线关卡在主线编号后面加 s 和序号，如 ' + LEVEL_IDS.filter(isSideId)[0] : '') + '。');
            return;
          }
          if (!isObj(lv)) { err(p, '关卡必须是对象，现在是' + typeName(lv) + '。'); return; }
          // a side level (支线练习关) has client, brief and fact only: it plays no dialogue, and its fact may be empty
          const side = isSideId(id);
          const lineFields = side ? NO_LINE_FIELDS : LEVEL_LINE_FIELDS;
          const allowed = LEVEL_TEXT_FIELDS.concat(lineFields, ['keep']);
          const ref = (base && isObj(base.levels) && isObj(base.levels[id])) ? base.levels[id] : null;
          const needed = (path, what) => { if (full || (strictNew && !ref)) err(path, '缺少' + what + '。'); };
          Object.keys(lv).forEach((f) => {
            if (side && LEVEL_LINE_FIELDS.indexOf(f) >= 0) { warn(p + '.' + f, '支线关卡没有对话，"' + f + '" 不会用到，已忽略。'); return; }
            if (allowed.indexOf(f) < 0) unknownKey(p + '.' + f, f, allowed);
          });
          let sound = true;
          LEVEL_TEXT_FIELDS.forEach((f) => {
            const label = { client: '委托人', brief: '任务说明', fact: '小知识' }[f];
            const optional = side && f === 'fact';
            const isSlot = !side && LEVEL_SLOT_TEXT.indexOf(f) >= 0 ? { filled: ref ? ref[f] : undefined } : null;
            if (has(lv, f)) sound = checkText(p + '.' + f, lv[f], label, optional, isSlot) && sound; else if (!optional) needed(p + '.' + f, label + ' "' + f + '"');
          });
          lineFields.forEach((f) => {
            const label = f === 'before' ? '关前对话' : '过关对话';
            if (has(lv, f)) sound = checkLines(p + '.' + f, lv[f], label, { filled: ref ? ref[f] : undefined }) && sound; else missing(p + '.' + f, label + ' "' + f + '"');
          });
          if (has(lv, 'keep') && !(Array.isArray(lv.keep) && lv.keep.every((w) => typeof w === 'string'))) {
            err(p + '.keep', '"keep" 必须是字符串数组。');
            sound = false;
          }
          if (!sound) return;

          // the level as the game would show it: this pack's fields over the built-in ones
          const pick = (f) => (has(lv, f) ? lv[f] : ref ? ref[f] : undefined);
          const touched = LEVEL_TEXT_FIELDS.concat(lineFields).some((f) => has(lv, f));
          const keep = ref ? ref.keep : lv.keep; // the built-in list is the authority
          if (touched && Array.isArray(keep)) {
            const all = LEVEL_TEXT_FIELDS.map((f) => (typeof pick(f) === 'string' ? pick(f) : ''))
              .concat(...lineFields.map((f) => (Array.isArray(pick(f)) ? pick(f).map((l) => (l && l.text) || '') : []))).join('\n');
            keep.forEach((w) => {
              if (typeof w === 'string' && all.indexOf(w) < 0) warn(p, '这一关的文本里必须保留「' + w + '」：本关的教程和提示引用了这个词。');
            });
          }
          if (ref && has(lv, 'brief') && typeof ref.brief === 'string' && lv.brief.trim()) {   // (an emptied brief has its own warning)
            const now = techTokens(lv.brief);
            const lost = techTokens(ref.brief).filter((t) => now.indexOf(t) < 0);
            if (lost.length) warn(p + '.brief', '任务说明里少了这些技术标记：' + lost.join('、') + '（引脚名和数字要和电路一致，请照原样保留）。');
          }
        });
        LEVEL_IDS.forEach((id) => { if (!has(pack.levels, id)) missing('levels.' + id, '关卡 "' + id + '"'); });
        if (full && !errors.length) {
          const ids = Object.keys(pack.levels).filter((id) => LEVEL_IDS.indexOf(id) >= 0);
          if (ids.join(',') !== LEVEL_IDS.join(',')) warn('levels', '关卡没有按游玩顺序排列：' + MAIN_IDS.join('、') + (MAIN_IDS.length < LEVEL_IDS.length ? '（支线关卡紧跟在它的主线关卡后面，按序号排）' : '') + '。');
        }
      }
    } else missing('levels', ' "levels"');

    // ---- gate-4's answer in a text the player reads before solving gate-4
    const spoiler = (v) => (typeof v === 'string' ? SPOILERS.map((re) => re.exec(v)).filter(Boolean)[0] : null);
    const spoil = (path, v) => {
      const m = spoiler(v);
      if (m) warn(path, '这里写出了「' + clip(m[0], 40) + '」：这是 gate-4 的答案，玩家在解开 gate-4 之前就会读到。建议删掉这句。');
      return !!m;
    };
    // a scene's lines one by one; then the formula split over two lines that follow each other
    // (「非(A 或 B)……」 / 「就是 非A 且 非B。」), reported at the first of the two
    const spoilLines = (path, v) => {
      if (!Array.isArray(v)) return;
      const hit = v.map((ln, i) => isObj(ln) && spoil(path + '[' + i + ']', ln.text));
      for (let i = 0; i + 1 < v.length; i++) {
        if (hit[i] || hit[i + 1] || !isObj(v[i]) || !isObj(v[i + 1]) || typeof v[i].text !== 'string' || typeof v[i + 1].text !== 'string') continue;
        const m = spoiler(v[i].text.slice(-60).replace(/[。！？?；;\s]+$/, '') + ' ' + v[i + 1].text.slice(0, 60));
        if (m) { warn(path + '[' + i + ']', '这一句和下一句连起来写出了「' + clip(m[0], 40) + '」：这是 gate-4 的答案，玩家在解开 gate-4 之前就会读到。建议删掉这两句里的式子。'); hit[i + 1] = true; }
      }
    };
    spoilLines('prologue', pack.prologue);
    if (isObj(pack.tiers)) {
      tierKeys.forEach((k) => {
        const tr = pack.tiers[k];
        if (!isObj(tr)) return;
        TIER_TEXT_FIELDS.forEach((f) => spoil('tiers.' + k + '.' + f, tr[f]));   // on the level select from the start
        if (k === 'mos' || k === 'gate') spoilLines('tiers.' + k + '.intro', tr.intro);   // (the later tiers start after gate-4)
        if (k === 'mos') spoilLines('tiers.' + k + '.outro', tr.outro);
      });
    }
    if (isObj(pack.levels)) {
      // the levels played before gate-4 (the side levels of mos-2 … gate-3 too), then gate-4's own early texts
      const g4 = LEVEL_IDS.indexOf('gate-4');
      (g4 < 0 ? [] : LEVEL_IDS.slice(0, g4 + 1)).forEach((id) => {
        const lv = pack.levels[id];
        if (!isObj(lv)) return;
        const early = id === 'gate-4';
        LEVEL_TEXT_FIELDS.forEach((f) => { if (!early || GATE4_EARLY.indexOf(f) >= 0) spoil('levels.' + id + '.' + f, lv[f]); });
        (isSideId(id) ? NO_LINE_FIELDS : LEVEL_LINE_FIELDS).forEach((f) => { if (!early || GATE4_EARLY.indexOf(f) >= 0) spoilLines('levels.' + id + '.' + f, lv[f]); });
      });
    }

    return { errors: errors, warnings: warnings, todo: todo };
  }
  // todoGroups(todo): the 待补 list grouped the way tools/check-text.js prints it, one entry per tier or level, in
  // the order of the list: [{ id: 'tiers.seq', fields: ['intro', 'outro'] }, { id: 'seq-1', fields: ['client', …] }]
  function todoGroups(todo) {
    const out = [];
    (todo || []).forEach((t) => {
      const m = /^(tiers\.[^.]+|levels\.[^.]+)\.(.+)$/.exec(t.path);
      const id = m ? m[1].replace(/^levels\./, '') : t.path, field = m ? m[2] : '';
      let g = out[out.length - 1];
      if (!g || g.id !== id) out.push(g = { id: id, fields: [] });
      if (field) g.fields.push(field);
    });
    return out;
  }

  // ---------------------------------------------------------------- merge
  const cleanLines = (arr) => arr.filter((l) => isObj(l) && typeof l.who === 'string' && typeof l.text === 'string')
    .map((l) => ({ who: l.who, text: l.text }));
  const usableLines = (v) => Array.isArray(v) && v.length > 0 && v.every((l) => isObj(l) && typeof l.who === 'string' && typeof l.text === 'string');

  // merge(base, partial): the full pack the game uses. Each field the partial has replaces the built-in one
  // (an array replaces the whole array). Never mutates base; keys keep base's order; format/version/lang,
  // _notes and keep lists stay base's. Fields of the wrong type are skipped (validate reports them).
  // Levels: those of base and of the built-in text (or opts.levelIds). A level base does not have is added, and
  // the levels are then put in play order (a side level after its main level). A side level takes no dialogue.
  function merge(base, partial, opts) {
    const out = clone(base);
    if (!isObj(out) || !isObj(partial)) return out;
    const ids = storyIds(base, partial, opts);
    const text = (dst, src, fields) => fields.forEach((f) => { if (has(src, f) && typeof src[f] === 'string') dst[f] = src[f]; });
    const lines = (dst, src, fields) => fields.forEach((f) => { if (has(src, f) && usableLines(src[f])) dst[f] = cleanLines(src[f]); });
    if (isObj(partial.game)) { out.game = isObj(out.game) ? out.game : {}; text(out.game, partial.game, GAME_FIELDS); }
    if (isObj(partial.characters)) {
      out.characters = isObj(out.characters) ? out.characters : {};
      CHARACTER_KEYS.forEach((k) => {
        if (!isObj(partial.characters[k])) return;
        out.characters[k] = isObj(out.characters[k]) ? out.characters[k] : {};
        text(out.characters[k], partial.characters[k], CHARACTER_FIELDS);
      });
    }
    if (isObj(partial.tiers)) {
      out.tiers = isObj(out.tiers) ? out.tiers : {};
      tierKeysFor(ids).forEach((k) => {
        if (!isObj(partial.tiers[k])) return;
        out.tiers[k] = isObj(out.tiers[k]) ? out.tiers[k] : {};
        text(out.tiers[k], partial.tiers[k], TIER_TEXT_FIELDS);
        lines(out.tiers[k], partial.tiers[k], TIER_LINE_FIELDS);
      });
    }
    lines(out, partial, ['prologue']);
    if (isObj(partial.levels)) {
      out.levels = isObj(out.levels) ? out.levels : {};
      let added = false;
      ids.forEach((id) => {
        if (!isObj(partial.levels[id])) return;
        const had = isObj(out.levels[id]);
        const lv = had ? out.levels[id] : {};
        text(lv, partial.levels[id], LEVEL_TEXT_FIELDS);
        lines(lv, partial.levels[id], isSideId(id) ? NO_LINE_FIELDS : LEVEL_LINE_FIELDS);
        // keep: base's list is the authority; a level base does not have (no base list) may bring its own
        if (!had && Array.isArray(partial.levels[id].keep)) lv.keep = partial.levels[id].keep.filter((w) => typeof w === 'string');
        // text fields first, then dialogue, fact, keep: the order of the built-in file
        if (!had) {
          const ordered = {};
          ['client', 'brief', 'before', 'after', 'fact', 'keep'].forEach((f) => { if (has(lv, f)) ordered[f] = lv[f]; });
          if (isSideId(id) && !has(ordered, 'fact')) ordered.fact = '';
          out.levels[id] = ordered;
          added = true;
        }
      });
      if (added) {
        // play order; notes (_keys) and anything that is not a level id stay in front, in their own order
        const old = out.levels, keys = Object.keys(old), sorted = sortLevelIds(keys.slice());
        out.levels = {};
        keys.filter((k) => sorted.indexOf(k) < 0).concat(sorted).forEach((k) => { out.levels[k] = old[k]; });
      }
    }
    lines(out, partial, ['epilogue']);
    return out;
  }

  // combine(a, b): two partial packs → one partial pack (b's fields win; arrays replace). Used when a rewrite
  // arrives in several parts.
  function combine(a, b) {
    if (!isObj(a)) return clone(b);
    if (!isObj(b)) return clone(a);
    const out = clone(a);
    Object.keys(b).forEach((k) => { out[k] = (isObj(out[k]) && isObj(b[k])) ? combine(out[k], b[k]) : clone(b[k]); });
    return out;
  }

  // ---------------------------------------------------------------- stringify (same output as tools/story-text-json.js)
  function isLine(v) {
    return isObj(v) && Object.keys(v).length === 2 && typeof v.who === 'string' && typeof v.text === 'string';
  }
  function pretty(value, indent) {
    const next = indent + '  ';
    if (isLine(value)) return '{ "who": ' + JSON.stringify(value.who) + ', "text": ' + JSON.stringify(value.text) + ' }';
    if (Array.isArray(value)) {
      if (!value.length) return '[]';
      if (value.every((v) => typeof v === 'string') && value.join('').length <= 60) {
        return '[' + value.map((v) => JSON.stringify(v)).join(', ') + ']';
      }
      return '[\n' + value.map((v) => next + pretty(v, next)).join(',\n') + '\n' + indent + ']';
    }
    if (value && typeof value === 'object') {
      const keys = Object.keys(value);
      if (!keys.length) return '{}';
      return '{\n' + keys.map((k) => next + JSON.stringify(k) + ': ' + pretty(value[k], next)).join(',\n') + '\n' + indent + '}';
    }
    return JSON.stringify(value === undefined ? null : value);
  }
  function stringify(pack) { return pretty(pack, '') + '\n'; }

  // ---------------------------------------------------------------- parseLoose
  // scanObject(s, start): scan the JSON value that starts at s[start] with a small strict, string-aware JSON
  // scanner (JSON.parse's own messages differ between engines and do not always carry a position).
  // → { end, read } (end: the index right after the value) or { pos, message, eof, keys, read, nested } (where and why
  // it is broken, in Chinese; eof: the text ran out before the value was complete, i.e. the answer was cut
  // off; keys: the keys read before the break, at any depth, each one followed by its colon or by something
  // only a key is followed by: a full-width colon, a {, a [ or a quote). read: how far the scanner got.
  // nested: it broke inside an inner object or array, or after one was read whole.
  const CUT = '（可能是模型的输出被截断了）';
  const MAX_DEPTH = 64;
  function scanObject(s, start) {
    let i = start || 0, depth = 0, closed = 0;   // closed: the inner objects and arrays read whole
    const keys = [];   // the keys read so far, at any depth (also when the value turns out broken)
    const AFTER_KEY = '：{["\'“”‘’「';
    // (a plain object, not an Error: no stack is captured, and a text may hold many broken "{")
    const fail = (pos, message, eof) => { throw { scan: true, pos: pos, message: message, eof: !!eof }; };
    const ws = () => { while (i < s.length && /[\u0020\t\r\n]/.test(s[i])) i++; };
    const shown = (ch) => (ch === '\n' ? '换行' : '「' + ch + '」');
    function string() {
      const begin = i;
      i++;
      for (;;) {
        if (i >= s.length) fail(begin, '这个字符串没有结束的引号 "（如果文本很长，可能是模型的输出被截断了）', true);
        const ch = s[i];
        if (ch === '"') { i++; return; }
        if (ch === '\n' || ch === '\r') fail(begin, '这个字符串没有在同一行结束：缺少结束的引号 "，或者台词里有没转义的英文引号 "（台词里的引号请用中文引号 “ ”）');
        if (ch === '\\') {
          const n = s[i + 1];
          if (n === undefined) fail(begin, '文本到这里就结束了，这个字符串没有写完' + CUT, true);
          if (n === 'u') {
            const hex = s.substr(i + 2, 4);
            if (i + 6 > s.length && /^[0-9a-fA-F]*$/.test(hex)) fail(begin, '文本到这里就结束了，这个字符串没有写完' + CUT, true);
            if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail(i, '\\u 后面必须是 4 位十六进制数');
            i += 6; continue;
          }
          if ('"\\/bfnrt'.indexOf(n) < 0) fail(i, '不认识的转义 \\' + n);
          i += 2; continue;
        }
        if (ch < ' ') fail(i, '字符串里有不能直接出现的控制字符（比如制表符），请删掉');
        i++;
      }
    }
    function value() {
      ws();
      if (i >= s.length) fail(i, '文本到这里就结束了，JSON 不完整' + CUT, true);
      const ch = s[i];
      if (ch === '{' || ch === '[') {
        if (++depth > MAX_DEPTH) fail(i, '括号嵌套了 ' + MAX_DEPTH + ' 层以上，不像是剧情文本');
        if (ch === '{') object(); else array();
        depth--; closed++;
        return;
      }
      if (ch === '"') { string(); return; }
      const rest = s.slice(i, i + 40);
      const m = /^(?:-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null)/.exec(rest);
      // a number or a word that the end of the text cut in half ("tru", "-", "1.", "1e")
      if (i + rest.length >= s.length && (!m || m[0].length < rest.length) &&
        /^(?:t(?:r(?:ue?)?)?|f(?:a(?:l(?:se?)?)?)?|n(?:u(?:ll?)?)?|-?\d*(?:\.\d*)?(?:[eE][+-]?\d*)?)$/.test(rest)) {
        fail(i, '文本到这里就结束了，JSON 不完整' + CUT, true);
      }
      if (m) { i += m[0].length; return; }
      if (ch === '“' || ch === '”' || ch === '「' || ch === "'") fail(i, '键和字符串必须用英文双引号 " 括起来，这里却是' + shown(ch));
      if (ch === '/') fail(i, 'JSON 里不能写注释（// 或 /* */），请删掉');
      fail(i, '这里不应该出现' + shown(ch));
    }
    function object() {
      i++; ws();
      if (s[i] === '}') { i++; return; }
      for (;;) {
        ws();
        if (i >= s.length) fail(i, '文本到这里就结束了，缺少 }' + CUT, true);
        if (s[i] === '}') fail(i, '} 前面多了一个逗号');
        if (s[i] === '/' && (s[i + 1] === '/' || s[i + 1] === '*')) fail(i, 'JSON 里不能写注释（// 或 /* */），请删掉');
        if (s[i] !== '"') fail(i, '这里应该是一个用英文双引号 " 括起来的键，却是' + shown(s[i]));
        const k0 = i;
        string();
        const k1 = i;
        ws();
        if (i >= s.length) fail(i, '文本到这里就结束了，JSON 不完整' + CUT, true);
        // a quoted name is a key when its colon follows, or what stands for one; {"levels"} is prose
        if ((s[i] === ':' || AFTER_KEY.indexOf(s[i]) >= 0) && k1 - k0 <= 90) { try { keys.push(JSON.parse(s.slice(k0, k1))); } catch (e) { /* not a readable key */ } }
        if (s[i] !== ':') fail(i, '键后面应该是英文冒号 :，却是' + shown(s[i]) + '（如果前一个字符串里有英文引号 "，请改成中文引号 “ ”）');
        i++;
        value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === '}') { i++; return; }
        if (i >= s.length) fail(i, '文本到这里就结束了，缺少 }' + CUT, true);
        fail(i, '这里应该是英文逗号 , 或 }，却是' + shown(s[i]) + '（上一项后面可能漏了逗号，或者台词里有没转义的英文引号 "）');
      }
    }
    function array() {
      i++; ws();
      if (s[i] === ']') { i++; return; }
      for (;;) {
        ws();
        if (s[i] === ']') fail(i, '] 前面多了一个逗号');
        value(); ws();
        if (s[i] === ',') { i++; continue; }
        if (s[i] === ']') { i++; return; }
        if (i >= s.length) fail(i, '文本到这里就结束了，缺少 ]' + CUT, true);
        fail(i, '这里应该是英文逗号 , 或 ]，却是' + shown(s[i]) + '（上一项后面可能漏了逗号，或者台词里有没转义的英文引号 "）');
      }
    }
    try {
      value();
      return { end: i, read: i };
    } catch (e) {
      if (e && e.scan === true) return { pos: e.pos, message: e.message, eof: !!e.eof, keys: keys, read: Math.max(i, e.pos), nested: depth >= 2 || closed > 0 };
      throw e;
    }
  }
  function lineCol(text, pos) {
    const before = text.slice(0, pos);
    return { line: before.split('\n').length, column: Array.from(before.slice(before.lastIndexOf('\n') + 1)).length + 1 };
  }

  // parseLoose(text): read a pack from a file or from a model's chat answer.
  // A text that is one JSON value is taken as it is. Otherwise the text is searched, from every "{" that is not
  // inside an object already read, for complete top-level JSON objects (scanObject: braces inside strings do not
  // count). ``` fences and prose before, between and after the objects are skipped, braces in the prose included.
  //  · An object is a pack when it has at least one known top-level key (TOP_KEYS). Other complete objects, such
  //    as a { "who", "text" } format example, are ignored. A complete object that holds a pack further down
  //    ({"data": {"levels": …}}) is an error: the pack would be lost.
  //  · Several packs, fenced or not, are combined in the order they appear (a rewrite done in parts).
  //  · A "{" that does not start valid JSON is prose, or a broken example, and is skipped as long as the text
  //    holds a pack. The search goes on at the place where it broke. A "{" that stands exactly there is
  //    scanned as a candidate of its own, so a pack that starts at the break (after an example that lost its
  //    "}", or inside a second pair of braces) is read like any other.
  //  · But a broken object that looks like a pack is a broken pack: that is an error even when other packs in
  //    the text are complete, so that no part is dropped silently. It looks like a pack when one of the keys
  //    read before the break, at any depth, is a pack key, or when a pack key stands right after the "{" or
  //    at the break in any spelling (after comments; in " ", ' ', “ ” or 「 」 quotes, or bare and followed by
  //    a colon). A quoted name counts as a key only when a colon (: or ：), a {, a [, a quote or the end of
  //    the text follows it: {"levels"} in a sentence is prose.
  //  · An object outside every pack that is the value of a pack key ("levels": {…} with nothing sound around
  //    it) is what is left of a broken pack: an error too, unless it is broken before its first key
  //    ("levels": {...} in a sentence), or it is complete and a quotation in a sentence that cannot be story
  //    text the import would lose (see `leftover` below).
  //  · A "{" whose JSON runs into the end of the text is an answer that was cut off: always an error, with
  //    truncated: true. So is a "{" followed only by a comment or the start of a key up to the end of the
  //    text. An inner object of a cut-off pack is never taken for the pack.
  // Returns { pack } or { error }. A JSON error says 第 N 行第 M 列 (counted in the text as given) and carries
  // line and column; U+FFFD anywhere in the text is an error (the file was not UTF-8).
  // No pattern here can backtrack: whitespace and comments are skipped by a loop (skipGap), every regex is
  // tested at one index (sticky) or on a short slice, and the search stops after a fixed amount of work.
  const isPackKey = (k) => TOP_KEYS.indexOf(k) >= 0;
  const packLike = (k) => isPackKey(k) || noteKey(k);
  const LOOK = 2000;           // how far past a "{" a key is looked for
  const QUOTED = 200;          // the longest piece of JSON that can be a quotation in a sentence, or a sentence itself
  const SPACE = /\s/;
  const QUOTES = '"\'“”‘’「';
  let steps = 0;               // characters read by the search of one parseLoose call (its work budget)
  // skipGap(s, p): the index of the first character at or after p that is neither whitespace nor inside a
  // comment. A // comment runs to the end of its line, a /* comment to the first */ (to the end of the text
  // when it is never closed: then s.length is returned). -1 when nothing else turns up within LOOK characters.
  function skipGap(s, p) {
    const end = Math.min(s.length, p + LOOK);
    let q = p;
    while (q < end) {
      const c = s[q];
      if (SPACE.test(c)) q++;
      else if (c === '/' && s[q + 1] === '/') { q += 2; while (q < end && s[q] !== '\n') q++; }
      else if (c === '/' && s[q + 1] === '*') {
        q += 2;
        while (q < end && !(s[q] === '*' && s[q + 1] === '/')) q++;
        if (q < end) q += 2;
      } else break;
    }
    steps += q - p + 1;
    return q < end ? q : end >= s.length ? s.length : -1;
  }
  // looseKey(s, p): the name written where a key should stand at s[p], however it is spelled: after
  // whitespace and // or /* */ comments, a name in " ", ' ', “ ”, ‘ ’ or 「 」 quotes that is followed by a
  // colon, a {, a [, a quote or the end of the text, or a bare word followed by a colon ({levels: …}; a bare
  // word without a colon, as in {who, text}, is prose, and so is {"levels"}). '' when there is none.
  const LOOSE_KEY = /(?:"([^"\n]{0,80})"|'([^'\n]{0,80})'|[“”]([^“”\n]{0,80})[“”]|[‘’]([^‘’\n]{0,80})[‘’]|「([^」\n]{0,80})」)(?=\s{0,80}(?:[:：{["'“”‘’「]|$))|([A-Za-z_][\w-]{0,80})\s{0,80}[:：]/y;
  function looseKey(s, p) {
    const q = skipGap(s, p);
    if (q < 0 || q >= s.length) return '';
    LOOSE_KEY.lastIndex = q;
    const m = LOOSE_KEY.exec(s);
    return m ? (m[1] || m[2] || m[3] || m[4] || m[5] || m[6] || '') : '';
  }
  // cutAfterBrace(s, a): nothing but whitespace, comments, a lone "/" or the start of a quoted key (in any
  // quotes) between the "{" at s[a] and the end of the text: an answer cut off right after its "{".
  const NO_QUOTE_END = /[^"'“”‘’」\n]*/y;
  function cutAfterBrace(s, a) {
    const q = skipGap(s, a + 1);
    if (q < 0) return false;
    if (q >= s.length) return true;
    if (s[q] === '/') return q === s.length - 1;
    if (QUOTES.indexOf(s[q]) < 0 || s.length - q > LOOK) return false;
    NO_QUOTE_END.lastIndex = q + 1;
    NO_QUOTE_END.exec(s);
    steps += NO_QUOTE_END.lastIndex - q;
    return NO_QUOTE_END.lastIndex === s.length;
  }
  // keyBefore(s, a): the pack key whose value starts at s[a] ("levels": { or "prologue": [ { in any spelling),
  // as { key, pos }, or null.
  const KEY_BEFORE = /(?:["'“”‘’「]([A-Za-z_]{1,20})["'“”‘’」]|(?:^|[^A-Za-z0-9_"'“”‘’「])([A-Za-z_]{1,20}))\s{0,20}[:：]\s{0,20}(?:\[\s{0,20})?$/;
  function keyBefore(s, a) {
    // (most "{" have no colon before them: look for it by hand before the pattern is tried)
    let j = a - 1;
    while (j >= 0 && a - j < 30 && SPACE.test(s[j])) j--;
    if (s[j] === '[') { j--; while (j >= 0 && a - j < 60 && SPACE.test(s[j])) j--; }
    if (s[j] !== ':' && s[j] !== '：') return null;
    const from = Math.max(0, a - 100);
    const m = KEY_BEFORE.exec(s.slice(from, a));
    if (!m || !isPackKey(m[1] || m[2])) return null;
    return { key: m[1] || m[2], pos: from + m.index + (m[1] ? 0 : m[0].indexOf(m[2])) };
  }
  // wrapperKey(v): the key under which a complete object that is not a pack holds one, at any depth
  // ({"data": {"levels": …}}, {"parts": [{…}, {…}]}, {"a": {"b": {"levels": …}}}), or null. An inner object
  // is a pack when one of the content keys has a value of its type ("levels": {…}, "prologue": […]) or when it
  // has two or more pack keys; {"meta": {"levels": 3}} or {"info": {"version": 2}} in an example is no pack.
  const PACK_ARRAYS = ['prologue', 'epilogue'], PACK_OBJECTS = ['levels', 'tiers', 'characters', 'game'];
  function innerPack(x) {
    const ks = Object.keys(x).filter(isPackKey);
    return ks.length >= 2 || ks.some((k) => (PACK_ARRAYS.indexOf(k) >= 0 && Array.isArray(x[k])) || (PACK_OBJECTS.indexOf(k) >= 0 && isObj(x[k])));
  }
  function wrapperKey(v) {
    const holds = (x) => (Array.isArray(x) ? x.some(holds) : isObj(x) && (innerPack(x) || Object.keys(x).some((k) => holds(x[k]))));
    const k = Object.keys(v).filter((key) => holds(v[key]))[0];
    return k === undefined ? null : k;
  }
  // contentTexts(v): the texts with words in them that a piece of a pack holds, by place ('levels.gate-1.fact',
  // 'tiers.mos.intro', 'prologue': an array counts as one place, and its text is the whole array). Text
  // without a letter or a digit ("…") is a placeholder, and "who" and "keep" are not story text.
  // contentPaths(v): the places alone.
  const WORD = /[\p{L}\p{N}]/u;
  const worded = (x) => (typeof x === 'string' ? WORD.test(x) : Array.isArray(x) ? x.some(worded)
    : isObj(x) && Object.keys(x).some((k) => k !== 'who' && k !== 'keep' && worded(x[k])));
  function contentTexts(v) {
    const out = Object.create(null);
    const walk = (x, path) => {
      if (typeof x === 'string') return WORD.test(x) && (out[path] = x, true);
      if (Array.isArray(x)) return x.some(worded) && (out[path] = JSON.stringify(x), true);
      return isObj(x) && Object.keys(x).map((k) => k !== 'who' && k !== 'keep' && walk(x[k], path ? path + '.' + k : k)).some(Boolean);
    };
    walk(v, '');
    return out;
  }
  const contentPaths = (v) => Object.keys(contentTexts(v));
  // a quotation in a sentence: what may stand before it on its line (words, no JSON; at
  // most PREFIX characters), and what follows it
  const PREFIX = 300;
  const NOT_PROSE = /[{}[\]"'“”‘’「」:,]/;
  const JSON_BEFORE = /["'“”‘’「」[\]]/;
  const LEAD = /[\p{L}\p{N}][^\p{L}\p{N}]*[\p{L}\p{N}]/u;   // two letters at least: one is no sentence
  const TAIL = /[\p{L}。，、；：！？…（—]/u;
  // (what a sentence may hold before the quotation though it is in NOT_PROSE: 「说明: 我…」 and 「OK, 我…」, an
  // ASCII colon or comma with a blank and a letter after it, and a word in Chinese quotes that is no key)
  const LEAD_MARKS = /[:,][ \t]+(?=\p{L})|“[^“”"'{}[\]:：,\n]{1,30}”(?![ \t]*[:：])|「[^「」"'{}[\]:：,\n]{1,30}」(?![ \t]*[:：])/gu;
  const wrapperProblem = (pos, k) => ({ pos: pos, message: '这个 { } 把剧情文本包在了 ' + JSON.stringify(clip(k, 20)) + ' 里面，游戏读不到：prologue、levels 这些键要直接写在最外层的 { } 里，请去掉外面这一层' });
  function parseLoose(text) {
    if (typeof text !== 'string') return { error: '没有可以读取的文本。' };
    const src = text.replace(/^\uFEFF/, '');
    if (!src.trim()) return { error: '文件是空的。里面要有一份 JSON 文本。' };
    const lost = src.indexOf('\uFFFD');
    if (lost >= 0) {
      const lc = lineCol(src, lost);
      return { error: '文本里有读不出来的字符「\uFFFD」（第 ' + lc.line + ' 行第 ' + lc.column + ' 列）：原来的文件不是 UTF-8 编码，请另存为 UTF-8 再试。', line: lc.line, column: lc.column, encoding: true };
    }
    try {
      const v = JSON.parse(src);
      if (!isObj(v)) return { error: '文本包必须是一个 JSON 对象（以 { 开头、以 } 结尾），现在是' + typeName(v) + '。' };
      const w = Object.keys(v).some(isPackKey) ? null : wrapperKey(v);
      return w == null ? { pack: v } : jsonError(src, src.indexOf('{'), wrapperProblem(src.indexOf('{'), w), 0, true);
    } catch (e) { /* not one bare JSON value: search the text */ }
    const s = src.trimEnd();
    const first = s.indexOf('{');
    if (first < 0) return { error: '没有找到 JSON：文本里没有 {。请把模型回答里从 { 到 } 的整段内容存进文件。' };
    const packs = [];
    let others = 0;        // complete objects that are not packs
    let keyed = null;      // the first broken object that starts with a key in any spelling: [start, problem]
    let furthest = null;   // the broken "{" that read the furthest before failing: [start, problem]
    let broken = null;     // the last broken "{" since the last complete pack: [start, problem]
    // a text made to be read again and again (every "{" of it up to the same far end) is given up on
    const budget = 2000000 + 20 * s.length;
    steps = 0;
    // an object that is the value of a pack key but lies outside every pack: the rest of a broken pack.
    // (end: the object at a is complete and ends there. A complete value short enough to sit in a sentence,
    // on one line, with the sentence going on after it, may be a quotation in the prose:
    // 「每句写成 "prologue": [ {"who": "delta", "text": "好"} ] 。」 Never when a comma, a bracket or the end of the
    // line follows, after a broken "{" that a key was read in, after a "{" on its line that no "}" has closed,
    // before a "}" or "]" on its line that nothing opened, or with a quote or a square bracket before it on
    // its line: that is a piece of JSON. Otherwise it is a quotation in two cases only:
    //  · the sentence starts before it (lead: two letters at least, nothing of JSON), or
    //  · skipping it loses nothing: every text in it is, word for word, the text that the complete packs of
    //    the text hold at the same place, or has no words ("…"). That is known only when the whole text has
    //    been read, so the value is kept in `quotes` and judged at the end (lostQuote).
    //  The first case does not look at the value: 「我保留了 "tiers": {"mos": {"name": "x"}} 没动。」 must import
    //  whatever the pack holds, so a damaged part that has this exact form is skipped too.)
    const quotes = [];     // [the key (keyBefore), its value, packs before it, the broken "{" before it]
    let packEnd = 0;       // where the last complete pack ended
    let done = 0;          // where the last complete object ended: a sentence may start right after it
    // (where the line of s[pos] starts, or the object before it on that line ends; PREFIX characters back at most)
    const lineFrom = (pos) => { let i = pos; while (i > done && pos - i < PREFIX && s[i - 1] !== '\n') i--; return i; };
    // what stands before the key on its line (LEAD_MARKS taken out) and whether it starts a sentence; null
    // when a quote or a square bracket stands there, or a comma or a colon right before the key: the rest of
    // a damaged piece of JSON
    const lead = (kb) => {
      const from = lineFrom(kb.pos);
      const pre = s.slice(from, kb.pos);
      const rest = pre.replace(LEAD_MARKS, ' ');
      if (JSON_BEFORE.test(rest) || /[,:][ \t]*$/.test(pre)) return null;
      // (words: [the lead, a sentence may start with it])
      return [rest, (from === done || s[from - 1] === '\n') && !/[A-Za-z0-9_]$/.test(pre) && !NOT_PROSE.test(rest) && LEAD.test(rest)];
    };
    // (counted from the start of the line or the end of the last complete pack on it, not from the last
    // complete object: {xlevels": {…}, "tiers": {…}} 好)
    const openBrace = (kb) => {
      let from = kb.pos, open = 0;
      while (from > packEnd && kb.pos - from < PREFIX && s[from - 1] !== '\n') from--;
      for (let i = from; i < kb.pos; i++) { if (s[i] === '{') open++; else if (s[i] === '}' && open > 0) open--; }
      return open > 0;
    };
    // (a "}" or "]" later on the line that nothing after the value opened: the end of a damaged piece of JSON)
    const strayClose = (from) => {
      for (let i = from, open = 0; i < s.length && i - from < PREFIX && s[i] !== '\n'; i++) {
        if (s[i] === '{' || s[i] === '[') open++;
        else if (s[i] === '}' || s[i] === ']') { if (open === 0) return true; open--; }
      }
      return false;
    };
    // (the first "}" after the broken "{": found once for each, however many values follow it)
    const closedBefore = (b, pos) => { if (b[3] === undefined) b[3] = s.indexOf('}', b[0]); return b[3] >= 0 && b[3] < pos; };
    const leftoverError = (kb, b, n) => (b ? jsonError(s, b[0], b[1], n)
      : jsonError(s, kb.pos, { pos: kb.pos, message: '"' + kb.key + '" 这一段不在一个完整的 { } 里面：它前面的 { 丢了，或者这段 JSON 只贴了一半' }, n));
    const leftover = (a, end) => {
      const kb = keyBefore(s, a);
      if (!kb) return null;
      if (end != null && !(broken && broken[2]) && !openBrace(kb)) {
        const blanks = (e) => { while (e < s.length && e - end < 40 && (s[e] === ' ' || s[e] === '\t')) e++; return e; };
        let e = end, from = a;
        if (s.slice(kb.pos, a).indexOf('[') >= 0) { from = s.indexOf('[', kb.pos); e = blanks(e); e = s[e] === ']' ? e + 1 : -1; }
        if (e >= 0 && e - kb.pos <= QUOTED && s.slice(kb.pos, e).indexOf('\n') < 0) {
          // (the end of inline code or bold after the value: `"tiers": {…}` 没动。)
          let t = e;
          while (t - e < 3 && (s[t] === '`' || s[t] === '*')) t++;
          const c = s[blanks(t)];
          // (the sentence goes on: a word or Chinese punctuation, and no Latin letter stuck to the value)
          if (c !== undefined && TAIL.test(c) && !(blanks(t) === t && /[A-Za-z]/.test(c)) && !strayClose(t)) {
            const pre = lead(kb);
            if (pre != null && !(broken && !closedBefore(broken, kb.pos))) {
              if (pre[1]) return null;
              let v;
              try { v = JSON.parse(s.slice(from, e)); } catch (err) { v = undefined; }
              if (v !== undefined) { quotes.push([kb, v, packs.length, broken]); return null; }
            }
          }
        }
      }
      return leftoverError(kb, broken, packs.length);
    };
    // the first quoted value that holds story text the import would lose (a text that the complete packs of
    // the text do not hold at the same place, word for word): its error, or null
    const lostQuote = (pack) => {
      const have = pack ? contentTexts(pack) : {};
      for (let i = 0; i < quotes.length; i++) {
        const q = quotes[i], part = {};
        part[q[0].key] = q[1];
        const mine = contentTexts(part);
        if (Object.keys(mine).some((p) => have[p] !== mine[p])) return leftoverError(q[0], q[3], q[2]);
      }
      return null;
    };
    for (let a = first; a >= 0; a = s.indexOf('{', a)) {
      if (steps > budget) return { error: '文本里读不通的 { 太多，没法检查。请只留下模型回答里从 { 到 } 的 JSON，再试一次。' };
      const r = scanObject(s, a);
      steps += r.read - a + 1;
      if (r.end != null) {
        let v = null;
        try { v = JSON.parse(s.slice(a, r.end)); } catch (e) { v = null; }
        if (!isObj(v)) { a++; continue; }
        if (Object.keys(v).some(isPackKey)) { packs.push(v); broken = null; a = done = packEnd = r.end; continue; }
        const w = wrapperKey(v);
        if (w != null) return jsonError(s, a, wrapperProblem(a, w), packs.length, true);
        const left = leftover(a, r.end);
        if (left) return left;
        others++;
        a = done = r.end;
        continue;
      }
      if (r.eof) return jsonError(s, a, r, packs.length, r.nested || packLike(looseKey(s, a + 1)));
      // an answer cut off right after its "{", like a bare "{" at the end ("{who" at the end is prose)
      if (cutAfterBrace(s, a)) return jsonError(s, a, { pos: s.length, message: '文本到这里就结束了，JSON 不完整' + CUT, eof: true }, packs.length);
      const names = r.keys.concat(looseKey(s, a + 1), r.pos > a ? looseKey(s, r.pos) : '').filter(Boolean);
      // (a pack for certain, not a sentence: an inner value was begun, or its first key stands after a comment)
      if (names.some(packLike)) return jsonError(s, a, r, packs.length, r.nested || (/注释/.test(r.message) && packLike(looseKey(s, a + 1))));
      // ("levels": {...} with nothing a key can be read from is a sentence about the format, not a piece of a pack)
      const left = r.keys.length ? leftover(a) : null;
      if (left) return left;
      if (names.length && !keyed) keyed = [a, r];
      if (!furthest || r.pos - a > furthest[1].pos - furthest[0]) furthest = [a, r];
      broken = [a, r, names.length > 0];   // [2]: a key was read in it, so it may be what is left of a pack
      // go on at the break, never past it: a "{" that stands there is the next candidate
      a = Math.max(a + 1, r.pos);
    }
    const pack = packs.reduce((acc, v) => (acc ? combine(acc, v) : v), null);
    const gone = quotes.length ? lostQuote(pack) : null;
    if (gone) return gone;
    if (packs.length) return { pack: pack };
    if (keyed) return jsonError(s, keyed[0], keyed[1], 0);
    if (others) return { error: '没有找到剧情文本：文本里的 JSON 没有 prologue、levels、epilogue 这些键。请把模型回答里从 { 到 } 的整段内容存进文件。' };
    return jsonError(s, furthest[0], furthest[1], 0);
  }
  // The error for the JSON object that starts at src[at] and is broken as `prob` says (from scanObject).
  // packsBefore: how many complete packs the text holds before it. A part that breaks within its first line
  // may be a sentence of the answer, not JSON at all: the message says what to do then. Not when the caller
  // knows it is a pack (noProse: a wrapper, a part that broke in or after an inner value, a part with a
  // comment before its first key, a part cut off after a pack key).
  const PROSE_HINT = '如果这只是说明文字，请删掉它再检查。';
  function jsonError(src, at, prob, packsBefore, noProse) {
    const lc = lineCol(src, prob.pos);
    // which part: "第 k 个代码块" when the text has several ``` blocks, "第 k 段 JSON" when packs came before
    const marks = src.split('```').length - 1, before = src.slice(0, at).split('```').length - 1;
    const where = marks >= 3 && before % 2 === 1 ? '第 ' + ((before + 1) / 2) + ' 个代码块' : packsBefore ? '第 ' + (packsBefore + 1) + ' 段 JSON' : '';
    const firstLine = !noProse && prob.pos >= at && prob.pos - at <= QUOTED && src.slice(at, prob.pos).indexOf('\n') < 0;
    const out = {
      error: 'JSON 格式有误' + (where ? '（' + where + '）' : '') + '：第 ' + lc.line + ' 行第 ' + lc.column + ' 列，' + prob.message + '。' +
        (prob.eof ? '这段文本不完整，不能使用。如果是模型没写完，可以对它说「刚才那段没写完，请从这一段的开头重新输出」。' : '') +
        (firstLine ? PROSE_HINT : ''),
      line: lc.line, column: lc.column,
    };
    if (prob.eof) out.truncated = true;
    return out;
  }
  // decodeBytes(bytes): the text of a file (an ArrayBuffer, a Uint8Array or a Node Buffer). Story text is
  // UTF-8 only: a file in another encoding (GBK from Notepad's ANSI, UTF-16) is refused, not guessed at, so it
  // can never reach the game as 「\uFFFD」. A UTF-8 BOM is dropped. → { text } | { error }
  function decodeBytes(bytes) {
    const TD = root.TextDecoder || (typeof TextDecoder !== 'undefined' ? TextDecoder : null);
    if (!TD) return { error: '这个环境读不了文件（没有 TextDecoder）。' };
    let text;
    try { text = new TD('utf-8', { fatal: true }).decode(bytes); } catch (e) { return { error: NOT_UTF8 + '。', encoding: true }; }
    if (text.indexOf('\uFFFD') >= 0) return { error: NOT_UTF8 + '。', encoding: true };
    return { text: text };
  }

  // ---------------------------------------------------------------- summarize
  const sameLines = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  function lineDiff(a, b) {
    a = Array.isArray(a) ? a : []; b = Array.isArray(b) ? b : [];
    let n = Math.abs(a.length - b.length);
    for (let i = 0; i < Math.min(a.length, b.length); i++) {
      if (!a[i] || !b[i] || a[i].who !== b[i].who || a[i].text !== b[i].text) n++;
    }
    return n;
  }
  // ---- copied lines (the rewrite prompt's 照抄, text/PROMPT-rewrite-story.md 交付前自检)
  // The prompt hands a rewrite over in parts: 1 = the prologue and the mos tier, 2 = the gate tier,
  // 3 = the adder and alu tiers and the epilogue. scenesOf(pack): every dialogue scene the pack holds, as
  // { path, part, lines }, in play order (pack may be partial; a scene of the wrong type is left out).
  // v1.4: the 运算器 tier joins part 3. v1.5: the 时序与存储器 tier is part 4, a hand-over of its own (it comes from the
  // owner's script, and the prompt leaves it alone unless the owner asks for it). v1.6: CANCER is part 5 (the SPICE
  // tier of v1.7 joins it: one hand-over for both).
  const PART_OF_TIER = { mos: 1, gate: 2, adder: 3, alu: 3, seq: 4, can: 5, spi: 6, cpu: 7, vhdl: 8, fpga: 9, mc: 10, mod: 11 };
  const PARTS = 5;
  const perPart = () => Array.from({ length: PARTS }, () => 0);
  const partIdx = Array.from({ length: PARTS }, (x, i) => i);
  const tierOfLevel = (id) => (id.indexOf('add-') === 0 ? 'adder' : id.slice(0, id.indexOf('-')));
  function scenesOf(pack) {
    const out = [];
    if (!isObj(pack)) return out;
    const add = (path, part, v) => { if (usableLines(v)) out.push({ path: path, part: part, lines: v }); };
    const tier = (k, f) => { if (isObj(pack.tiers) && isObj(pack.tiers[k])) add('tiers.' + k + '.' + f, PART_OF_TIER[k], pack.tiers[k][f]); };
    add('prologue', 1, pack.prologue);
    TIER_KEYS.forEach((k) => {
      tier(k, 'intro');
      levelIds(pack).forEach((id) => {
        if (tierOfLevel(id) !== k || isSideId(id)) return;
        const lv = isObj(pack.levels) ? pack.levels[id] : null;
        if (isObj(lv)) LEVEL_LINE_FIELDS.forEach((f) => add('levels.' + id + '.' + f, PART_OF_TIER[k], lv[f]));
      });
      tier(k, 'outro');
    });
    add('epilogue', 3, pack.epilogue);
    return out;
  }
  // copyCaps(base): how many copied lines the prompt allows in each part: a third of the part's lines in the
  // built-in text, rounded down ([21, 27, 37, 27, 0]; tests/prompt.test.js holds the prompt to the same sum).
  function copyCaps(base) {
    const n = perPart();
    scenesOf(base).forEach((sc) => { n[sc.part - 1] += sc.lines.length; });
    return n.map((x) => Math.floor(x / 3));
  }
  // what does not count when two lines are compared: punctuation, spaces and 「……」
  const stripLine = (text) => String(text).replace(/[，。！？：；、…—“”‘’（）()\s,.!?:;"'·]/g, '');
  // editDistance(a, b, max): the Levenshtein distance of two arrays of characters, or max + 1 when it is more
  function editDistance(a, b, max) {
    if (Math.abs(a.length - b.length) > max) return max + 1;
    let prev = [];
    for (let j = 0; j <= b.length; j++) prev[j] = j;
    for (let i = 1; i <= a.length; i++) {
      const cur = [i];
      let low = i;
      for (let j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (cur[j] < low) low = cur[j];
      }
      if (low > max) return max + 1;
      prev = cur;
    }
    return prev[b.length];
  }
  // isCopy(line, scene): is `line` a copy of a line of the built-in scene (an array of lines)? The prompt's
  // definition: identical, or the same up to punctuation, spaces, 「……」 and at most two other characters.
  // Two characters are a rewrite in a very short line, so the difference must also stay within a quarter of
  // the longer line (as in the prompt tests' measure.js, whose counts this reproduces).
  function isCopy(line, scene) {
    const s = Array.from(stripLine(line.text));
    return scene.some((o) => {
      if (o.text === line.text) return true;
      const t = Array.from(stripLine(o.text));
      const d = editDistance(t, s, 2);
      return d <= 2 && d <= Math.max(t.length, s.length) / 4;
    });
  }
  // A line the prompt tells the model to leave alone is not a copy: a tier's title card (the first line of
  // its intro, 「第一层级 · …」) and the last line of the epilogue, when they are as in the built-in text.
  function isFixedLine(path, line, i, lines, scene) {
    const same = scene.some((o) => o.who === line.who && o.text === line.text);
    if (/^tiers\.\w+\.intro$/.test(path)) return same && i === 0 && /^第.层级 · /.test(line.text);
    return path === 'epilogue' && same && i === lines.length - 1;
  }
  // copyCount(base, pack) → { held: [n1, …, n5], copied: [n1, …, n5] }: per part, the dialogue lines the
  // pack itself holds and how many of them are copies of the same scene of the built-in text. Lines the pack
  // does not hold are the built-in ones and are not counted.
  function copyCount(base, pack) {
    const ref = {};
    scenesOf(base).forEach((sc) => { ref[sc.path] = sc.lines; });
    const held = perPart(), copied = perPart();
    scenesOf(pack).forEach((sc) => {
      const scene = ref[sc.path];
      if (!scene) return;
      sc.lines.forEach((ln, i) => {
        held[sc.part - 1]++;
        if (!isFixedLine(sc.path, ln, i, sc.lines, scene) && isCopy(ln, scene)) copied[sc.part - 1]++;
      });
    });
    return { held: held, copied: copied };
  }

  // summarize(base, pack): what the game would show differently from the built-in text if `pack` (full or
  // partial) were used. Dialogue lines inside levels and outside them are counted apart:
  //   levels, levelIds          the levels with any change
  //   levelLines                dialogue lines changed in those levels (before / after)
  //   briefs, facts, clients    the other level fields
  //   prologueLines, tierLines, epilogueLines, otherLines (their sum): dialogue lines outside the levels
  //   names                     names and titles outside the levels (game, characters, tiers)
  //   lines = levelLines + otherLines, others = clients + names, total = lines + briefs + facts + others
  // A count by position cannot tell a rewrite from a copy (a line added at the top of a scene "changes" all
  // of it), so the copied lines are counted too, the way the rewrite prompt defines them (copyCount):
  //   held, heldParts [5]       the dialogue lines the pack itself holds, in all and per part of the prompt
  //   copied, copiedParts [5]   how many of them are copies of the same scene of the built-in text
  //   copyCaps [5]              the most copies the prompt allows per part
  function summarize(base, pack) {
    const a = base || {}, b = merge(a, pack);
    const s = { levels: 0, levelIds: [], levelLines: 0, briefs: 0, facts: 0, clients: 0,
      prologueLines: 0, tierLines: 0, epilogueLines: 0, otherLines: 0, names: 0, lines: 0, others: 0, total: 0 };
    const al = a.levels || {}, bl = b.levels || {};
    const str = (v) => (typeof v === 'string' ? v : '');
    levelIds(b).forEach((id) => {
      const x = al[id] || {}, y = bl[id] || {};
      let changed = false;
      (isSideId(id) ? NO_LINE_FIELDS : LEVEL_LINE_FIELDS).forEach((f) => { const n = lineDiff(x[f], y[f]); if (n) { s.levelLines += n; changed = true; } });
      if (str(x.brief) !== str(y.brief)) { s.briefs++; changed = true; }
      if (str(x.fact) !== str(y.fact)) { s.facts++; changed = true; }
      if (str(x.client) !== str(y.client)) { s.clients++; changed = true; }
      if (changed) { s.levels++; s.levelIds.push(id); }
    });
    s.prologueLines = lineDiff(a.prologue, b.prologue);
    s.epilogueLines = lineDiff(a.epilogue, b.epilogue);
    tierKeysFor(levelIds(b)).forEach((k) => {
      const x = (a.tiers || {})[k] || {}, y = (b.tiers || {})[k] || {};
      TIER_LINE_FIELDS.forEach((f) => { s.tierLines += lineDiff(x[f], y[f]); });
      TIER_TEXT_FIELDS.forEach((f) => { if (x[f] !== y[f]) s.names++; });
    });
    CHARACTER_KEYS.forEach((k) => {
      const x = (a.characters || {})[k] || {}, y = (b.characters || {})[k] || {};
      CHARACTER_FIELDS.forEach((f) => { if (x[f] !== y[f]) s.names++; });
    });
    GAME_FIELDS.forEach((f) => { if (((a.game || {})[f]) !== ((b.game || {})[f])) s.names++; });
    s.otherLines = s.prologueLines + s.tierLines + s.epilogueLines;
    s.lines = s.levelLines + s.otherLines;
    s.others = s.clients + s.names;
    s.total = s.lines + s.briefs + s.facts + s.others;
    const cc = copyCount(a, pack);
    s.heldParts = cc.held;
    s.copiedParts = cc.copied;
    s.held = cc.held.reduce((a, b) => a + b, 0);
    s.copied = cc.copied.reduce((a, b) => a + b, 0);
    s.copyCaps = copyCaps(a);
    return s;
  }
  // One sentence (no full stop) for the check report, the status line and tools/check-text.js. What changed in
  // the levels and what changed outside them are said apart:
  //   改动了 2 关：3 句对话、1 条小知识；另有关卡之外的 3 句对话（层级 1 句、尾声 2 句）
  function summaryText(s) {
    if (!s || !s.total) return '和内置文本没有区别';
    const inside = [], outside = [];
    if (s.levelLines) inside.push(s.levelLines + ' 句对话');
    if (s.briefs) inside.push(s.briefs + ' 条任务说明');
    if (s.facts) inside.push(s.facts + ' 条小知识');
    if (s.clients) inside.push(s.clients + ' 处委托人名称');
    if (s.otherLines) {
      const where = [];
      if (s.prologueLines) where.push('序章 ' + s.prologueLines + ' 句');
      if (s.tierLines) where.push('层级 ' + s.tierLines + ' 句');
      if (s.epilogueLines) where.push('尾声 ' + s.epilogueLines + ' 句');
      outside.push(s.otherLines + ' 句对话（' + where.join('、') + '）');
    }
    if (s.names) outside.push(s.names + ' 处名称等其他文字');
    if (!s.levels) return '改动了关卡之外的 ' + outside.join('、');
    return '改动了 ' + s.levels + ' 关：' + inside.join('、') + (outside.length ? '；另有关卡之外的 ' + outside.join('、') : '');
  }

  // The copy count as one sentence (no full stop), for the same three places; '' when the pack holds no
  // dialogue or changes nothing:
  //   204 句对话里，照抄或只改了一两个字的有 80 句（第 1 段 20 句、第 2 段 35 句、第 3 段 25 句）
  function copiedText(s) {
    if (!s || !s.total || !s.held) return '';
    if (!s.copied) return s.held + ' 句对话里，没有照抄的句子';
    const parts = partIdx.filter((i) => s.heldParts[i]).map((i) => '第 ' + (i + 1) + ' 段 ' + s.copiedParts[i] + ' 句');
    return s.held + ' 句对话里，照抄或只改了一两个字的有 ' + s.copied + ' 句（' + parts.join('、') + '）';
  }
  // The 提醒 for every part that holds more copies than the prompt allows: [{ path, message }]. A warning,
  // never an error: a text the player edited by hand is full of built-in lines, and that is fine.
  // (「第 N 段」 is the prompt's part, not the Nth piece of JSON in the pasted text: the warning says what it holds)
  const PART_NAMES = ['序章和晶体管层级', '门电路层级', '半加器、运算器层级和尾声', '时序与存储器层级', 'CANCER 层级', 'SPICE 层级', '微处理器层级', 'VHDL 层级', 'FPGA 层级', '多核与存储层次层级', '现代计算机层级'];
  const COPY_REPLY = '按自检再数一遍照抄的句子，重写超出的部分';
  function copyWarnings(s) {
    if (!s || !s.total || !s.held) return [];
    return partIdx.filter((i) => s.copiedParts[i] > s.copyCaps[i]).map((i) => ({
      path: '',
      message: '第 ' + (i + 1) + ' 段（' + PART_NAMES[i] + '）有 ' + s.copiedParts[i] + ' 句是照抄的（和内置文本一样，或只改了标点和一两个字），超过了改写提示词的上限 ' +
        s.copyCaps[i] + ' 句。如果这是模型重写的，可以回复它「' + COPY_REPLY + '」。',
    }));
  }

  // ---------------------------------------------------------------- the v1.1 stored text
  // v1.1 let a player import a text in the game and kept it in localStorage['spice.text.v1'] (and a one-shot
  // message in sessionStorage). Neither is read any more: dropStored() removes both, quietly. The save
  // (localStorage['spice.save.v1']) is another key and is not touched.
  const isNode = typeof process !== 'undefined' && !!(process.versions && process.versions.node) && typeof root.document === 'undefined';
  function dropStored() {
    if (isNode) return false; // nothing is stored under Node
    let done = false;
    try { const st = root.localStorage; if (st) { st.removeItem(STORE_KEY); done = true; } } catch (e) { /* no storage */ }
    try { const ss = root.sessionStorage; if (ss) ss.removeItem(NOTICE_KEY); } catch (e) { /* no storage */ }
    return done;
  }

  // ---------------------------------------------------------------- exports
  SPICE.TextPack = {
    STORE_KEY: STORE_KEY, FILE_NAME: FILE_NAME, CHARACTER_KEYS: CHARACTER_KEYS, TIER_KEYS: TIER_KEYS, NEXT_TIERS: NEXT_TIERS,
    // the ids of the built-in text, in play order (v1.2: read from the text, side levels included)
    get LEVEL_IDS() { return levelIds(null); },
    get MAIN_LEVEL_IDS() { return levelIds(null).filter((id) => !isSideId(id)); },
    levelIds: levelIds, parseLevelId: parseLevelId, isSideId: isSideId, sortLevelIds: sortLevelIds, loadBuiltin: loadBuiltin, sideFiles: sideFiles, levelFileIds: levelFileIds,
    MAX_LINE_CHARS: MAX_LINE_CHARS, LAST_EPILOGUE_LINE: LAST_EPILOGUE_LINE, TODO: TODO,
    validate: validate, todoGroups: todoGroups, merge: merge, combine: combine, stringify: stringify, parseLoose: parseLoose, contentPaths: contentPaths, decodeBytes: decodeBytes,
    summarize: summarize, summaryText: summaryText, techTokens: techTokens,
    copyCaps: copyCaps, copyCount: copyCount, copyText: copiedText, copyWarnings: copyWarnings,
    dropStored: dropStored,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
