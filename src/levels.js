/* SPICE：静电纪元 — level assembler.
 * Puzzle data: src/levels/<id>.js (one file per level; shared helpers in src/levels/_lib.js).
 * Narrative text: src/story.js (tiers, characters, per-level client/brief/dialogue/fact, story beats).
 * In the browser, build.js inlines those files before this one; in Node, this file requires them.
 * Result: SPICE.LEVELS, ordered by tier (SPICE.TIERS order) and then by num: main levels and, right after
 * each, its side levels (支线练习关, CONTRACT §13; num = the parent's num + side / 10). SPICE.MAIN_LEVELS is
 * the main path alone; SPICE.sideLevelsOf(id) gives a main level's side levels.
 * Under Node, SPICE._extraLevelDirs (an array of folders, set before this file is required) adds level files
 * from other folders: the test fixtures in tests/fixtures/side-levels/. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  if (!SPICE._lv && typeof module !== 'undefined' && module.exports && typeof require === 'function') {
    const fs = require('fs');
    const path = require('path');
    const dir = path.join(__dirname, 'levels');
    require(path.join(dir, '_lib.js'));
    [dir].concat(SPICE._extraLevelDirs || []).forEach(function (d) {
      fs.readdirSync(d).filter(function (f) { return /\.js$/.test(f) && f !== '_lib.js'; }).sort()
        .forEach(function (f) { require(path.join(d, f)); });
    });
    require(path.join(__dirname, 'story.js'));
  }

  const tierIndex = {};
  (SPICE.TIERS || []).forEach(function (t, i) { tierIndex[t.id] = i; });
  const story = SPICE.LEVEL_STORY || {};
  const byId = {};
  const levels = (SPICE._levelDefs || []).slice();
  const isSide = function (lv) { return lv.side != null || lv.parent != null; };
  levels.forEach(function (lv) {
    if (!(lv.tier in tierIndex)) throw new Error('level ' + lv.id + ': unknown tier ' + lv.tier);
    if (byId[lv.id]) throw new Error('duplicate level id ' + lv.id);
    byId[lv.id] = lv;
  });
  levels.forEach(function (lv) {
    const st = story[lv.id];
    if (!isSide(lv)) {
      // a main level's id never looks like a side level's (the text pack tells them apart by the id alone)
      if (/s\d+$/.test(lv.id)) throw new Error('level ' + lv.id + ': an id that ends in s<n> is a side level; it needs side and parent');
      if (st) Object.keys(st).forEach(function (k) { lv[k] = st[k]; });
      return;
    }
    // ---- a side level (支线练习关, CONTRACT §13)
    const bad = function (msg) { throw new Error('side level ' + lv.id + ': ' + msg); };
    const home = byId[lv.parent];
    if (!home) bad('parent ' + JSON.stringify(lv.parent) + ' is not a level');
    if (isSide(home)) bad('parent ' + lv.parent + ' is a side level; the parent must be a main level');
    if (!(Number.isInteger(lv.side) && lv.side >= 1 && lv.side <= 9)) bad('side must be a whole number from 1 to 9, got ' + JSON.stringify(lv.side));
    if (lv.id !== lv.parent + 's' + lv.side) bad('id must be parent + "s" + side = ' + lv.parent + 's' + lv.side);
    if (lv.tier !== home.tier) bad('tier must be the parent\'s tier, ' + home.tier);
    if (!(Math.abs(lv.num - (home.num + lv.side / 10)) < 1e-9)) bad('num must be the parent\'s num + side / 10 = ' + (home.num + lv.side / 10) + ', got ' + lv.num);
    if (lv.unlocks != null) bad('unlocks must be null (a side level unlocks nothing)');
    if ((lv.dialogueBefore || []).length || (lv.dialogueAfter || []).length) bad('a side level has no dialogue (dialogueBefore / dialogueAfter)');
    // text: client, brief and fact; no dialogue scenes, whatever the text pack holds
    if (st) { lv.client = st.client; lv.brief = st.brief; lv.fact = st.fact; }
    lv.fact = lv.fact == null ? '' : lv.fact;
    lv.dialogueBefore = []; lv.dialogueAfter = [];
  });
  levels.sort(function (a, b) { return (tierIndex[a.tier] - tierIndex[b.tier]) || (a.num - b.num); });
  SPICE.LEVELS = levels;
  // The main path: every notion of next level, progress and unlocking uses this list (side levels hang under
  // their parent and never block it).
  SPICE.MAIN_LEVELS = levels.filter(function (lv) { return !isSide(lv); });
  // sideLevelsOf('mos-2') → that level's side levels, in order ([] for a level without any, and for a side level)
  SPICE.sideLevelsOf = function (id) {
    return levels.filter(function (lv) { return isSide(lv) && lv.parent === id; }).sort(function (a, b) { return a.side - b.side; });
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
