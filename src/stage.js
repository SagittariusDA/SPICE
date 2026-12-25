/* SPICE — stage.js: the levels that are not a board of parts (v1.8, tiers 9 to 12; docs/CONTRACT.md §15).
 *
 * A level with mode 'stage' names its kind (level.stage). Each kind has one engine, pure data and rules, and one view:
 *   SPICE.Stage.engine('<kind>', { empty(level), judge(level, work), text(level, work), parse(level, text), stars(level), reached(level, work, name) })
 *   SPICE.Stage.view('<kind>', { mount(host, level, api), sheet(host, level, api) })          (page only, src/ui-stage.js uses it)
 * What the player made is `work`, plain JSON. The rest of the game keeps circuits: here a circuit is { comps: [], wires: [], work }.
 * logic.js hands runLevel, toNetlist and parseNetlist of such a level to this file. No DOM; safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const engines = {}, views = {};
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  function engine(kind, def) { if (def) engines[kind] = def; return engines[kind] || null; }
  function view(kind, def) { if (def) views[kind] = def; return views[kind] || null; }
  const is = (level) => !!(level && level.mode === 'stage');
  function engineOf(level) {
    const e = engines[level.stage];
    if (!e) throw new Error('level ' + level.id + ': no engine for the stage ' + level.stage);
    return e;
  }
  /** The player's work in a circuit; without any: what the level starts with. */
  function workOf(level, circuit) { return circuit && circuit.work != null ? circuit.work : engineOf(level).empty(level); }
  const circuitOf = (work) => ({ comps: [], wires: [], work: clone(work) });

  const parCache = new Map();
  function parOf(level) {
    if (level.par) return Object.assign({}, level.par);
    if (level.solution == null) return null;
    if (!parCache.has(level)) parCache.set(level, Object.assign({}, engineOf(level).judge(level, clone(level.solution)).metrics));
    return Object.assign({}, parCache.get(level));
  }
  /** runLevel: the engine's verdict in the shape of the other levels' results. */
  function run(level, circuit) {
    const r = engineOf(level).judge(level, clone(workOf(level, circuit))) || {};
    const rows = (r.rows || []).map((x) => Object.assign({ passed: !!x.ok }, x));
    const passed = !!r.passed;
    return {
      passed, errors: [], rows, firstFail: rows.findIndex((x) => !x.passed), metrics: Object.assign({}, r.metrics), par: parOf(level),
      stars: passed ? Math.max(1, r.stars | 0) : 0, message: r.message || '', at: r.at == null ? null : r.at, stage: r,
    };
  }
  function toText(level, circuit) { return { header: '', body: String(engineOf(level).text(level, workOf(level, circuit)) || ''), footer: '' }; }
  function parse(level, text) {
    const e = engineOf(level);
    const r = e.parse ? e.parse(level, text) : { work: null, errors: [{ line: null, message: '' }] };
    const errors = r.errors || [];
    return { circuit: errors.length || r.work == null ? null : circuitOf(r.work), errors, warnings: r.warnings || [] };
  }
  /** Is the thing a tutorial step 'work:<name>' waits for done? */
  function reached(level, circuit, name) { const e = engineOf(level); return !!(e.reached && e.reached(level, workOf(level, circuit), name)); }

  SPICE.Stage = { engine, view, is, engineOf, workOf, circuitOf, parOf, run, toText, parse, reached };

  // Under Node one require of logic.js gives the engines too; the page and the tests' assemble() load the files one by one.
  if (typeof module !== 'undefined' && module.exports) {
    if (typeof require === 'function') {
      if (!SPICE.Stars) require('./logic.js');
      const fs = require('fs'), path = require('path'), dir = path.join(__dirname, 'stages');
      if (fs.existsSync(dir)) fs.readdirSync(dir).filter((f) => /-engine\.js$/.test(f)).sort().forEach((f) => require(path.join(dir, f)));
    }
    module.exports = SPICE;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
