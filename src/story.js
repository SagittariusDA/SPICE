/* SPICE — story adapter. All narrative text lives in text/story.zh-CN.json (format: docs/CONTRACT.md §10);
 * this file only turns that text pack into the shapes the game uses:
 *   SPICE.TIERS       [{ id, name, era, mode, blurb }]          (tier order and modes are code, kept here)
 *   SPICE.CHARACTERS  { key: { name, title, color } }            (colors are code, kept here)
 *   SPICE.LEVEL_STORY { [levelId]: { client, brief, dialogueBefore, dialogueAfter, fact } }   (side levels: no dialogue)
 *   SPICE.STORY       { title, prologue, tierIntro, tierOutro, epilogue }
 * src/levels.js merges LEVEL_STORY into SPICE.LEVELS.
 * Where the text comes from: the browser build inlines the JSON as SPICE.STORY_TEXT (build.js) before this file;
 * under Node this file requires it. That file is the only text the game shows: nothing stored in the browser
 * and nothing in the game can replace it (v1.2).
 * Data only: no DOM access, safe under Node. Writers' notes (running threads, words the level files quote):
 * text/README.md. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  // ---------------------------------------------------------------- code data (not text)
  const TIER_MODES = [['mos', 'switch'], ['gate', 'gate'], ['adder', 'gate'], ['alu', 'gate'], ['seq', 'gate'], ['can', 'analog'], ['spi', 'analog'],
    ['cpu', 'gate'], ['vhdl', 'stage'], ['fpga', 'stage'], ['mc', 'stage'], ['mod', 'stage']];
  const COLORS = { delta: '#ffb627', xiaofu: '#39e6ff', rewop: '#ff4fd8', latot: '#3dff9a', narrator: '#8b97bd' };

  // ---------------------------------------------------------------- the text pack
  let TP = SPICE.TextPack;
  if (!TP && typeof module !== 'undefined' && module.exports && typeof require === 'function') {
    TP = require('./textpack.js').TextPack;
  }
  // Both Node and the browser can supply STORY_TEXT before this script runs.
  const pack = SPICE.STORY_TEXT || (TP && TP.loadBuiltin());
  if (!pack || typeof pack !== 'object' || !pack.levels) {
    throw new Error('story text missing: text/story.zh-CN.json was not loaded before src/story.js');
  }
  // Optional text for later tiers. The puzzle definitions own their simulation mode.
  // An offline story check can read a whole act before any of its puzzles exist.
  for (const id of (TP && TP.NEXT_TIERS) || []) {
    if (!pack.tiers || !pack.tiers[id]) continue;
    const level = (SPICE._levelDefs || []).find(l => l.tier === id);
    TIER_MODES.push([id, level ? level.mode : null]);
  }

  const lines = (arr) => (Array.isArray(arr) ? arr : []).map((l) => ({ who: String(l.who), text: String(l.text) }));
  const str = (v) => (v == null ? '' : String(v));

  // ---------------------------------------------------------------- tiers
  SPICE.TIERS = TIER_MODES.map(function (tm) {
    const t = (pack.tiers && pack.tiers[tm[0]]) || {};
    return { id: tm[0], name: str(t.name), era: str(t.era), mode: tm[1], blurb: str(t.blurb) };
  });

  // ---------------------------------------------------------------- characters
  SPICE.CHARACTERS = {};
  Object.keys(COLORS).forEach(function (k) {
    const c = (pack.characters && pack.characters[k]) || {};
    SPICE.CHARACTERS[k] = { name: str(c.name), title: str(c.title), color: COLORS[k] };
  });

  // ---------------------------------------------------------------- per-level story
  SPICE.LEVEL_STORY = {};
  Object.keys(pack.levels || {}).forEach(function (id) {
    if (id.charAt(0) === '_') return;
    const L = pack.levels[id] || {};
    // a side level (支线练习关, id <main id>s<n>) plays no dialogue scenes: whatever a pack holds there is not used
    const side = /s\d+$/.test(id);
    SPICE.LEVEL_STORY[id] = {
      client: str(L.client), brief: str(L.brief),
      dialogueBefore: side ? [] : lines(L.before), dialogueAfter: side ? [] : lines(L.after),
      fact: str(L.fact),
    };
  });

  // ---------------------------------------------------------------- prologue, tier intros/outros, epilogue
  const tierIntro = {}, tierOutro = {};
  TIER_MODES.forEach(function (tm) {
    const t = (pack.tiers && pack.tiers[tm[0]]) || {};
    tierIntro[tm[0]] = lines(t.intro);
    tierOutro[tm[0]] = lines(t.outro);
  });
  // The ending is the end of the last tier. While its levels are not in the game, the last scene is one line that names the
  // tier to come (level files stand before this file; without any, as in a check of the text alone, the text is as it is).
  const have = {};
  (SPICE._levelDefs || []).forEach(function (l) { have[l.tier] = true; });
  const toCome = Object.keys(have).length ? TIER_MODES.map(function (tm) { return tm[0]; }).filter(function (id) { return !have[id]; }) : [];
  const open = toCome.indexOf(TIER_MODES[TIER_MODES.length - 1][0]) >= 0;
  SPICE.STORY = {
    nextTier: open ? toCome[0] : null,
    title: 'SPICE',
    prologue: lines(pack.prologue),
    tierIntro: tierIntro,
    tierOutro: tierOutro,
    epilogue: open ? [{ who: 'narrator', text: '未完待续 · 下一层级：' + ((pack.tiers[toCome[0]] || {}).name || toCome[0]) }] : lines(pack.epilogue),
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
