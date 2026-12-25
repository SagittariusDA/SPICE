/* SPICE — i18n.js: the game's languages (v1.3, docs/CONTRACT.md §14).
 *
 * Chinese is the source. It stays where it is written: the interface strings in src/i18n/zh-CN.js (a keyed
 * table), the level texts in src/levels/<id>.js, the story in text/story.zh-CN.json and text/side-*.json, the
 * part names in logic.js. Another language is a keyed overlay, text/i18n/<lang>.json, that build.js inlines as
 * SPICE.I18N_PACKS = { <lang>: { name, strings: { key: text } } }: it holds only the keys it translates, and
 * every key it does not hold shows the Chinese text.
 *
 *   SPICE.I18N.t(key, params)   a keyed interface string in the current language ({name} placeholders filled in)
 *   SPICE.I18N.lang             the current language ('zh-CN' unless a pack is chosen)
 *   SPICE.I18N.languages()      [{ id, name }]: zh-CN first, then the packs of the build, by their native names
 *   SPICE.I18N.setLang(id)      choose a language (saved in localStorage['spice.lang.v1']) and localize the data
 *   SPICE.I18N.localize()       write the current language into SPICE.LEVELS / TIERS / CHARACTERS / STORY / LIB
 *   SPICE.I18N.entries(SPICE)   every translatable string of the game: [{ key, zh, kind, ... }] (the export tool)
 *
 * Keys: ui.* manual.* logic.* net.* sim.* run.* netlist.* list.* (the table), char.<who>.* tier.<id>.*
 * part.<TYPE>.name|tip, level.<id>.title|goal|client|brief|fact|hints.<n>|tutorial.<n>,
 * story.<scene>.<n> (scene: prologue, epilogue, tier.<id>.intro|outro, <level id>.before|after; n counts from 1).
 *
 * No DOM access at load; safe under Node (where the language is always Chinese). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (!SPICE.I18N_ZH && typeof module !== 'undefined' && module.exports && typeof require === 'function') {
    require('./i18n/zh-CN.js');
    const fs = require('fs'), dir = require('path').join(__dirname, 'i18n', 'zh-CN');   // v1.8: the strings of the tiers
    if (fs.existsSync(dir)) fs.readdirSync(dir).filter(function (f) { return /\.js$/.test(f); }).sort().forEach(function (f) { require(require('path').join(dir, f)); });
  }

  const ZH = 'zh-CN';
  const PSEUDO = 'xx-pseudo';           // a test language made from the Chinese text (?lang=xx-pseudo); never in the picker
  const STORE_KEY = 'spice.lang.v1';    // the player's choice; its own key, not part of the save
  // The languages the game is prepared for, by their own names (fonts and line breaking: src/styles/i18n.css).
  // A pack for another language must carry its own "name".
  const NAMES = {
    'zh-CN': '简体中文', 'zh-TW': '繁體中文', en: 'English', ja: '日本語', ko: '한국어', es: 'Español', fr: 'Français',
    de: 'Deutsch', 'pt-BR': 'Português (Brasil)', ru: 'Русский', it: 'Italiano', id: 'Bahasa Indonesia',
    vi: 'Tiếng Việt', th: 'ไทย', tr: 'Türkçe', hi: 'हिन्दी',
  };
  const ORDER = Object.keys(NAMES);
  const table = SPICE.I18N_ZH || {};    // key → Chinese, the interface strings
  const packs = {};                     // lang → { name, strings }
  const source = {};                    // key → Chinese, the data strings (levels, story, parts), filled by capture()
  let setters = null;                   // key → function (text): writes a data string into the game's data
  let lang = ZH;
  let missing = {};

  function addPacks(p) {
    Object.keys(p || {}).forEach(function (id) {
      if (id === ZH || id === PSEUDO || !p[id] || typeof p[id] !== 'object') return;
      packs[id] = { name: String(p[id].name || NAMES[id] || id), strings: p[id].strings || {} };
    });
  }
  addPacks(SPICE.I18N_PACKS);

  // ------------------------------------------------------------------ placeholders
  // {name} is replaced by params.name. {n?one:…|other:…} picks a form by the number params.n with the
  // language's plural rule (Intl.PluralRules; "other" is the fallback, # in a form is the number).
  const PH = /\{([A-Za-z_][A-Za-z0-9_]*)(\?[^{}]*)?\}/g;
  function format(str, params, lng) {
    if (!params || str.indexOf('{') < 0) return str;
    return str.replace(PH, function (m, name, forms) {
      if (!Object.prototype.hasOwnProperty.call(params, name)) return m;
      let v = params[name];
      // {cn} is a count in Chinese words (两); a language that is not Chinese gets the digit, 繁體 gets 兩
      if (name === 'cn' && lng !== ZH) v = lng === 'zh-TW' ? String(v).replace('两', '兩') : (Object.prototype.hasOwnProperty.call(params, 'n') ? params.n : v);
      if (!forms) return String(v);
      const map = {};
      forms.slice(1).split('|').forEach(function (f) { const i = f.indexOf(':'); if (i > 0) map[f.slice(0, i).trim()] = f.slice(i + 1); });
      let cat = 'other';
      try { cat = new Intl.PluralRules(lng === PSEUDO ? 'en' : lng).select(Number(v)); } catch (e) { cat = 'other'; }
      const out = Object.prototype.hasOwnProperty.call(map, cat) ? map[cat] : (map.other != null ? map.other : '');
      return out.replace(/#/g, String(v));
    });
  }

  // ------------------------------------------------------------------ the pseudo language (tests)
  // Every Chinese character becomes three accented Latin letters, in words of one or two characters, so a
  // string is about 1.5 times as wide as the Chinese one; Chinese punctuation becomes its Latin form;
  // placeholders, Latin words, digits and signs stay. Text that still shows Chinese was not keyed.
  const PS_LETTERS = 'áàâäãåāéèêëēíìîïīóòôöõōúùûüūçñšžýđğłřťůőűćńśźż';
  const PS_PUNCT = { '，': ', ', '。': '. ', '！': '! ', '？': '? ', '：': ': ', '；': '; ', '、': ', ', '（': ' (', '）': ') ', '「': '“', '」': '”', '『': '‘', '』': '’', '《': '«', '》': '»', '…': '…', '—': '—', '～': '~', '·': '·' };
  const isHan = function (ch) { return /[\u3400-\u9fff\uf900-\ufaff]/.test(ch); };
  // Short labels grow the most in translation (删除 → Удалить, 中 → Normal): five letters a character for one
  // or two characters, four for up to five, three (1.5 times the width) for running text.
  function pseudoLetters(str) {
    let n = 0;
    for (const ch of String(str)) if (isHan(ch)) n++;
    return n <= 2 ? 5 : n <= 5 ? 4 : 3;
  }
  function pseudo(str) {
    str = String(str == null ? '' : str);
    if (!str) return str;
    const per = pseudoLetters(str);
    let out = '', run = 0;
    const parts = str.split(/(\{[^{}]*\}|<\/?b>|\[[A-Za-z0-9+ ]+\])/); // placeholders and marks stay whole
    parts.forEach(function (part, pi) {
      if (pi % 2) { out += part; run = 0; return; }
      for (const ch of part) {
        if (isHan(ch)) {
          const c = ch.codePointAt(0);
          if (run >= 2 || (run === 1 && c % 3 === 0)) { out += ' '; run = 0; }
          else if (!run && out && /[A-Za-z0-9}\]]$/.test(out)) out += ' ';
          for (let k = 0; k < per; k++) out += PS_LETTERS[(c >> (k * 3)) % PS_LETTERS.length];
          run++;
        } else if (Object.prototype.hasOwnProperty.call(PS_PUNCT, ch)) { out = out.replace(/ $/, ch === '（' || ch === '「' ? ' ' : '') + PS_PUNCT[ch]; run = 0; }
        else {
          if (run && /[A-Za-z0-9]/.test(ch)) out += ' ';
          out += ch; run = 0;
        }
      }
    });
    out = out.replace(/ {2,}/g, ' ').replace(/ +([,.!?;:)”’»])/g, '$1').replace(/([(“‘«]) +/g, '$1').replace(/ +$/, '').replace(/^ +/, '');
    return out;
  }

  // ------------------------------------------------------------------ lookup
  function zhOf(key) {
    if (Object.prototype.hasOwnProperty.call(table, key)) return table[key];
    if (Object.prototype.hasOwnProperty.call(source, key)) return source[key];
    return null;
  }
  function lookup(key, lng) {
    lng = lng || lang;
    if (lng !== ZH && lng !== PSEUDO) {
      const p = packs[lng];
      if (p && Object.prototype.hasOwnProperty.call(p.strings, key) && typeof p.strings[key] === 'string') return p.strings[key];
    }
    const zh = zhOf(key);
    if (zh == null) return null;
    return lng === PSEUDO ? pseudo(zh) : zh;
  }
  function t(key, params) {
    const s = lookup(key);
    if (s == null) {
      if (!missing[key]) { missing[key] = true; try { console.warn('[SPICE.I18N] no string for key ' + key); } catch (e) { /* ignore */ } }
      return key;
    }
    // a string that fell back to Chinese is formatted as Chinese (plural rules, {cn})
    const own = lang === ZH || lang === PSEUDO || (packs[lang] && Object.prototype.hasOwnProperty.call(packs[lang].strings, key) && typeof packs[lang].strings[key] === 'string');
    return format(s, params, own ? lang : ZH);
  }

  // ------------------------------------------------------------------ the data strings
  // Every text the game reads from its data, with the function that writes a text back into that data.
  // S: the game's SPICE (LEVELS, TIERS, CHARACTERS, STORY, LIB). Called once, while the data still is Chinese.
  function dataEntries(S) {
    const out = [];
    const add = function (key, obj, prop, extra) {
      if (!obj || typeof obj[prop] !== 'string') return;
      const e = Object.assign({ key: key, zh: obj[prop], set: function (v) { obj[prop] = v; } }, extra || {});
      out.push(e);
    };
    const st = S.STORY || {};
    Object.keys(S.CHARACTERS || {}).forEach(function (k) {
      add('char.' + k + '.name', S.CHARACTERS[k], 'name', { kind: 'char', who: k });
      add('char.' + k + '.title', S.CHARACTERS[k], 'title', { kind: 'char', who: k });
    });
    (S.TIERS || []).forEach(function (tr) {
      ['name', 'era', 'blurb'].forEach(function (p) { add('tier.' + tr.id + '.' + p, tr, p, { kind: 'tier', tier: tr.id, field: p }); });
    });
    const LIB = S.LIB || {};
    Object.keys(LIB).forEach(function (type) {
      add('part.' + type + '.name', LIB[type], 'name', { kind: 'part', type: type, field: 'name' });
      add('part.' + type + '.tip', LIB[type], 'desc', { kind: 'part', type: type, field: 'tip' });
      // v1.6: what the part says in a level in volts, where it says something else (R, NMOS, PMOS)
      if (LIB[type].analog) add('part.' + type + '.tipAnalog', LIB[type].analog, 'desc', { kind: 'part', type: type, field: 'tipAnalog' });
    });
    const scene = function (name, lines, extra) {
      (Array.isArray(lines) ? lines : []).forEach(function (ln, i) {
        if (ln && typeof ln === 'object') add('story.' + name + '.' + (i + 1), ln, 'text', Object.assign({ kind: 'story', scene: name, who: ln.who, index: i + 1, of: lines.length }, extra || {}));
      });
    };
    scene('prologue', st.prologue);
    (S.TIERS || []).forEach(function (tr) {
      scene('tier.' + tr.id + '.intro', (st.tierIntro || {})[tr.id], { tier: tr.id });
      (S.LEVELS || []).filter(function (l) { return l.tier === tr.id; }).forEach(function (l) {
        const x = { kind: 'level', level: l.id, tier: tr.id, side: l.side != null };
        ['title', 'client', 'brief', 'goal'].concat(l.mode === 'analog' ? ['loadName', 'sweepLabel'] : []).forEach(function (p) { add('level.' + l.id + '.' + p, l, p, Object.assign({ field: p }, x)); });
        (l.tutorial || []).forEach(function (step, i) { add('level.' + l.id + '.tutorial.' + (i + 1), step, 'text', Object.assign({ field: 'tutorial', index: i + 1, of: l.tutorial.length }, x)); });
        (l.hints || []).forEach(function (hint, i) {
          if (typeof hint === 'string') out.push(Object.assign({ key: 'level.' + l.id + '.hints.' + (i + 1), zh: hint, set: function (v) { l.hints[i] = v; }, field: 'hints', index: i + 1, of: l.hints.length }, x));
        });
        scene(l.id + '.before', l.dialogueBefore, { level: l.id, tier: tr.id });
        scene(l.id + '.after', l.dialogueAfter, { level: l.id, tier: tr.id });
        add('level.' + l.id + '.fact', l, 'fact', Object.assign({ field: 'fact' }, x));
      });
      scene('tier.' + tr.id + '.outro', (st.tierOutro || {})[tr.id], { tier: tr.id });
    });
    scene('epilogue', st.epilogue);
    return out.filter(function (e) { return e.zh !== ''; }); // an empty text (a narrator's name, a side level without a fact) is not a string
  }
  function capture() {
    if (setters) return;
    setters = {};
    dataEntries(SPICE).forEach(function (e) { source[e.key] = e.zh; setters[e.key] = e.set; });
  }
  // the current language into the game's data, in place: the screens read SPICE.LEVELS and the others as before
  function localize() {
    capture();
    Object.keys(setters).forEach(function (key) { setters[key](lookup(key)); });
  }
  // every translatable string of a game (the export tool, the checker, tests): the table, then the data
  function entries(S) {
    S = S || SPICE;
    const out = Object.keys(table).map(function (key) { return { key: key, zh: table[key], kind: 'ui' }; });
    const data = S === SPICE && setters ? dataEntries(S).map(function (e) { return Object.assign(e, { zh: source[e.key] != null ? source[e.key] : e.zh }); }) : dataEntries(S);
    data.forEach(function (e) { const c = Object.assign({}, e); delete c.set; out.push(c); });
    return out;
  }

  // ------------------------------------------------------------------ the language
  function available(id) { return id === ZH || Object.prototype.hasOwnProperty.call(packs, id); }
  function languages() {
    const ids = Object.keys(packs).sort(function (a, b) {
      const ia = ORDER.indexOf(a), ib = ORDER.indexOf(b);
      return (ia < 0 ? 999 : ia) - (ib < 0 ? 999 : ib) || (a < b ? -1 : a > b ? 1 : 0);
    });
    return [{ id: ZH, name: NAMES[ZH] }].concat(ids.map(function (id) { return { id: id, name: packs[id].name }; }));
  }
  // the first of the browser's languages (navigator.languages) that the build has; Chinese when none
  function pick(wanted) {
    const have = languages().map(function (l) { return l.id; });
    const lower = have.map(function (x) { return x.toLowerCase(); });
    const list = (Array.isArray(wanted) ? wanted : [wanted]).filter(Boolean).map(String);
    for (let i = 0; i < list.length; i++) {
      const w = list[i].toLowerCase().replace(/_/g, '-');
      let k = lower.indexOf(w);
      if (k >= 0) return have[k];
      const base = w.split('-')[0];
      if (base === 'zh') {
        // Traditional Chinese (zh-TW, zh-HK, zh-MO, zh-Hant…) reads the Traditional pack when there is one; any Chinese reads Chinese
        const trad = /-(tw|hk|mo|hant)\b/.test(w);
        k = trad ? lower.indexOf('zh-tw') : -1;
        return k >= 0 ? have[k] : ZH;
      }
      k = lower.indexOf(base);
      if (k < 0) k = lower.findIndex(function (x) { return x.split('-')[0] === base; });
      if (k >= 0) return have[k];
    }
    return ZH;
  }
  function stored() { try { return root.localStorage ? root.localStorage.getItem(STORE_KEY) : null; } catch (e) { return null; } }
  // opts.save: remember the choice (the picker); without it the choice lasts for this page (the first start, ?lang=)
  function setLang(id, opts) {
    id = id === PSEUDO || available(id) ? id : ZH;
    lang = id;
    missing = {};
    if (opts && opts.save && id !== PSEUDO) { try { root.localStorage.setItem(STORE_KEY, id); } catch (e) { /* private mode */ } }
    localize();
    return lang;
  }
  // The language of this page: ?lang=<id> (tests; xx-pseudo is the test language), else the player's saved
  // choice, else the first of the browser's languages that the build has, else Chinese.
  function init(opts) {
    opts = opts || {};
    let id = null;
    const q = opts.query;
    if (q && (q === PSEUDO || available(q))) id = q;
    if (!id) { const s = stored(); if (s && available(s)) id = s; }
    if (!id) id = pick(opts.languages || []);
    return setLang(id);
  }

  SPICE.I18N = {
    ZH: ZH, PSEUDO: PSEUDO, STORE_KEY: STORE_KEY, NAMES: NAMES,
    get lang() { return lang; },
    t: t, format: format, has: function (key) { return zhOf(key) != null; }, zh: function (key) { capture(); return zhOf(key); },
    languages: languages, available: available, pick: pick, setLang: setLang, init: init, localize: localize,
    entries: entries, pseudo: pseudo, addPacks: addPacks,
    // scripts written without spaces between words: the last-row rule of the dialogue text applies to these
    unspaced: function () { return /^(zh|ja)\b/.test(lang); },
    // one character carries about a syllable or a word (the typewriter's pace)
    dense: function () { return /^(zh|ja|ko)\b/.test(lang); },
    // the value for <html lang>: the pseudo language is Latin text
    htmlLang: function () { return lang === PSEUDO ? 'en' : lang; },
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
