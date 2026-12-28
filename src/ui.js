/* SPICE — ui.js (ui agent)
 * Screens, panels, netlist panel, truth table, tutorial overlay, dialogue, result, manual, saves, sound.
 * Talks to logic.js / levels.js / editor.js only through the contract (docs/CONTRACT.md).
 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || typeof window === 'undefined') return; // Node: nothing to do

  // ------------------------------------------------------------------ params
  const params = new URLSearchParams(location.search);
  const FAST = params.get('fast') === '1';
  const UNLOCKALL = params.get('unlockall') === '1';
  const NOSTORY = params.get('nostory') === '1';
  const START_LEVEL = params.get('level');
  const REDUCED = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  // every word on the screen is a keyed string (CONTRACT §14): tx(key, params) gives it in the game's language
  const I18N = SPICE.I18N;
  const tx = (key, p) => I18N.t(key, p);
  const txList = (arr) => arr.join(tx('list.sep'));

  // ------------------------------------------------------------------ helpers
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      for (const k in attrs) {
        const v = attrs[k];
        if (v == null || v === false) continue;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'html') el.innerHTML = v; // only ever our own static SVG/markup
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'testid') el.setAttribute('data-testid', v);
        else el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, kid) {
    if (kid == null || kid === false) return;
    if (Array.isArray(kid)) { kid.forEach(k => append(el, k)); return; }
    el.appendChild(typeof kid === 'string' || typeof kid === 'number' ? document.createTextNode(String(kid)) : kid);
  }
  // A keyed string with marks → nodes: [Tab] is a key cap, <b>…</b> is bold; everything else is plain text.
  function rich(str) {
    const out = [];
    String(str).split(/(\[[A-Za-z0-9+]+\]|<b>.*?<\/b>)/).forEach((part, i) => {
      if (!part) return;
      if (i % 2 === 0) out.push(part);
      else if (part[0] === '[') out.push(h('span', { class: 'kbd', text: part.slice(1, -1) }));
      else out.push(h('b', { text: part.slice(3, -4) }));
    });
    return out;
  }
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const pad2 = n => String(n).padStart(2, '0');
  const obj = v => (v && typeof v === 'object' && !Array.isArray(v)) ? v : {};
  const clone = v => JSON.parse(JSON.stringify(v));
  function warn() { try { console.warn.apply(console, ['[SPICE.UI]'].concat([].slice.call(arguments))); } catch (e) { /* ignore */ } }
  let uidCounter = 0;
  const uid = p => (p || 'u') + (++uidCounter);
  function fmtVal(v) { return v === 0 ? '0' : v === 1 ? '1' : (v == null ? '?' : String(v)); }
  function valClass(v) { return v === 1 ? 'v1' : v === 0 ? 'v0' : v === 'Z' ? 'vz' : 'vx'; }

  function emptyCircuit() {
    try { if (SPICE.emptyCircuit) return SPICE.emptyCircuit(); } catch (e) { /* fall through */ }
    return { comps: [], wires: [] };
  }
  function validCircuit(c) { return c && Array.isArray(c.comps) && Array.isArray(c.wires); }
  function levels() { return Array.isArray(SPICE.LEVELS) ? SPICE.LEVELS : []; }
  function tiers() { return Array.isArray(SPICE.TIERS) ? SPICE.TIERS : []; }
  function levelById(id) { return levels().find(l => l.id === id) || null; }
  // ---- main path and side levels (支线练习关, CONTRACT §13). Next / previous level, progress, unlocking, the
  // transition, the scenes after a level and the end card all go by the main path; a side level hangs under its
  // parent (its home), opens when the home is passed, and blocks nothing.
  function isSide(l) { return !!l && (l.side != null || l.parent != null); }
  function mainLevels() { return Array.isArray(SPICE.MAIN_LEVELS) ? SPICE.MAIN_LEVELS : levels().filter(l => !isSide(l)); }
  function sideLevels() { return levels().filter(isSide); }
  function sidesOf(l) {
    if (!l || isSide(l)) return [];
    try { if (typeof SPICE.sideLevelsOf === 'function') return SPICE.sideLevelsOf(l.id) || []; } catch (e) { /* fall through */ }
    return levels().filter(x => isSide(x) && x.parent === l.id);
  }
  function homeOf(l) { return isSide(l) ? levelById(l.parent) : l; }
  function nextMain(l) { const M = mainLevels(), i = M.indexOf(homeOf(l)); return i >= 0 ? (M[i + 1] || null) : null; }
  function prevMain(l) { const M = mainLevels(), i = M.indexOf(homeOf(l)); return i > 0 ? M[i - 1] : null; }
  // where 「下一关」 goes: from a side level to the next side level of its home, then to the main level after the
  // home; from a main level to the next main level
  function nextAfter(l) {
    if (!isSide(l)) return nextMain(l);
    const sib = sidesOf(homeOf(l));
    return sib[sib.indexOf(l) + 1] || nextMain(l);
  }
  // 「02」 for a main level, 「02 · 支线 1」 for a side level
  function levelNo(l) { const home = homeOf(l) || l; return isSide(l) ? tx('ui.level.sideNo', { num: pad2(home.num), n: l.side }) : pad2(l.num); }
  function nextTierName() {
    const id = story().nextTier;
    return id === 'cpu' ? tx('ui.next.cpu') : tierById(id).name;
  }
  function tierById(id) { return tiers().find(t => t.id === id) || { id: id, name: id, era: '', blurb: '' }; }
  function story() {
    const st = obj(SPICE.STORY);
    if (!st.nextTier) return st;
    const tier = tierById(st.nextTier).name;
    return { ...st, epilogue: [{ who: 'narrator', text: tx('ui.select.toCome', { tier }) }] };
  }
  function lib(type) { return (SPICE.LIB && SPICE.LIB[type]) || { type: type, name: type, short: type, desc: '', pins: [] }; }

  // ------------------------------------------------------------------ state
  const S = {
    started: false, app: null, host: null, overlays: null, hud: null,
    save: null, screen: null, level: null, levelToken: 0,
    ed: null, circuit: null, inputs: {}, sim: null, par: null,
    running: false, runToken: null, runPromise: null, runMarks: {},
    hintsShown: 0, tut: null, dlg: null, film: null, resultEl: null, manEl: null, setEl: null, logEl: null,
    ref: {}, tab: 'main', side: 'info', selection: null,
    nl: { dirty: false, focused: false, timer: 0, okText: null, errLines: [], errors: [] },
    lastResult: null, saveTimer: 0, toastTimer: 0, titleTimers: [], lastPlaced: null, invalidCount: 0,
  };

  // ------------------------------------------------------------------ save
  const SAVE_KEY = 'spice.save.v1';
  const TEXT_SPEEDS = { slow: 1.8, normal: 1, fast: 0.45, instant: 0 }; // multiplier on the v1.0 typing delays; 0 = whole line at once
  function defaultSave() { return { version: 1, done: {}, circuits: {}, drafts: {}, resumeSide: null, seen: {}, hints: {}, settings: { sound: true, textSpeed: 'normal' } }; }
  function plainObj(v) { return !!v && typeof v === 'object' && !Array.isArray(v); }
  function clampStars(n) { n = Number(n); return n >= 0 ? Math.min(3, Math.floor(n)) : 0; }
  // a count of revealed hints from the save: only a finite number counts (true, '2', [2], null, NaN read as 0)
  function hintCount(v) { return typeof v === 'number' && isFinite(v) && v > 0 ? Math.floor(v) : 0; }
  // Only a progress writer may replace the board, scores or drafts. Keep the
  // original on-disk image separate from S.save, which is edited in place.
  let saveBase = null, progressPending = false, saveProblem = null;
  const pendingSettings = new Set();
  function readRecord(text) {
    let s = null;
    try { s = JSON.parse(text); } catch (e) { /* damaged save */ }
    return plainObj(s) && s.version === 1 ? s : defaultSave();
  }
  function loadSave(text) {
    const s = readRecord(text), d = defaultSave();
    const out = {
      version: 1, done: {}, circuits: obj(s.circuits), seen: obj(s.seen), hints: {},
      drafts: obj(s.drafts), resumeSide: typeof s.resumeSide === 'string' ? s.resumeSide : null,
      settings: Object.assign(d.settings, obj(s.settings)),
    };
    // a damaged or hand-edited save: a level counts as done only with a record object, stars stay 0–3
    const done = obj(s.done);
    Object.keys(done).forEach(id => {
      const r = done[id];
      if (!plainObj(r)) return;
      out.done[id] = { stars: clampStars(r.stars), metrics: plainObj(r.metrics) ? r.metrics : null };
      if (plainObj(r.last) && plainObj(r.last.metrics)) {
        out.done[id].last = { stars: clampStars(r.last.stars), metrics: r.last.metrics };
      }
    });
    // revealed hints per level (since v1.1 fixes; older saves have none)
    const hints = obj(s.hints);
    Object.keys(hints).forEach(id => { const n = hintCount(hints[id]); if (n > 0) out.hints[id] = Math.min(n, 99); });
    if (!Object.prototype.hasOwnProperty.call(TEXT_SPEEDS, out.settings.textSpeed)) out.settings.textSpeed = 'normal';
    // v1.4: the ending (seen key 'epilogue') is the scene after the last main level. A v1.3 save marked it seen
    // after add-3; those lines are now the end of the 半加器 tier's closing scene, whose key that save also holds, so
    // they do not play twice. The new ending has not been seen until the last main level is passed. (A save that
    // has seen the last tier's opening scene is a v1.4 save: no v1.3 save holds that key, so it is left alone.)
    // v1.5: the same holds for a v1.4 save (its ending, seen after the 运算器 tier, is now that tier's closing scene).
    // The last tier's opening scene may be empty (a story slot not written yet): an empty scene is never marked
    // seen, so its key says nothing, and the rule is then only "the ending is not seen before the last main level is
    // passed". The check is by value and idempotent: it finds nothing to drop on the next load.
    const M = mainLevels(), last = M[M.length - 1];
    const lastIntro = last ? obj(story().tierIntro)[last.tier] : null;
    const introSeen = !!last && Array.isArray(lastIntro) && lastIntro.length > 0 && !!out.seen['tier:' + last.tier + ':intro'];
    if (out.seen.epilogue && last && !out.done[last.id] && !introSeen) delete out.seen.epilogue;
    return out;
  }
  function repairSavedProgress() {
    let changed = false;
    for (const level of levels()) {
      // A previous build offered a fourth entry on side levels. Keep only the clues read.
      if (isSide(level) && S.save.hints[level.id] > level.hints.length) {
        S.save.hints[level.id] = level.hints.length;
        changed = true;
      }
      // Recover a missed second bonus only from a recorded win, never from a draft.
      const record = S.save.done[level.id];
      if (!record || record.stars !== 1 || !record.metrics) continue;
      const m = record.metrics, p = SPICE.Stars.parOf(level), keys = SPICE.Stars.keys(level);
      if (!p || !keys.every(k => Number.isFinite(m[k]) && m[k] >= 0 && Number.isFinite(p[k]))) continue;
      const [a, b] = keys;
      if (!SPICE.Stars.meets(a, m[a], p[a]) && SPICE.Stars.meets(b, m[b], p[b])) {
        record.stars = 2;
        changed = true;
      }
    }
    countHints();
    if (changed) persist();
  }
  // Ignore preferences and derived counts when checking for another tab's
  // edits. Comparing the actual record also catches resets and older v1 saves.
  function progressText(record) {
    const { done, circuits, drafts, resumeSide, seen, hints } = record;
    return JSON.stringify([obj(done), obj(circuits), obj(drafts), resumeSide || null, obj(seen), obj(hints)]);
  }
  function changedElsewhere(text) {
    return text !== saveBase && progressText(readRecord(text)) !== progressText(readRecord(saveBase));
  }
  // One key per preference. Even a change in the same millisecond as a
  // different tab's autosave cannot write an older circuit back to SAVE_KEY.
  const PREF_KEY = 'spice.settings.v1.';
  const PREFS = ['sound', 'textSpeed', 'master', 'music', 'effects', 'resolution'];
  function validPreference(key, value) {
    if (key === 'sound') return typeof value === 'boolean';
    if (key === 'textSpeed') return typeof value === 'string' && Object.prototype.hasOwnProperty.call(TEXT_SPEEDS, value);
    if (key === 'resolution') return SPICE.Display.modes.includes(value);
    return Number.isInteger(value) && value >= 0 && value <= 100;
  }
  function latestSettings(fallback) {
    const settings = { ...fallback };
    for (const key of PREFS) {
      const raw = localStorage.getItem(PREF_KEY + key);
      if (raw === null) continue;
      let value;
      try { value = JSON.parse(raw); } catch (e) { continue; }
      if (validPreference(key, value)) settings[key] = value;
    }
    return settings;
  }
  function persistSetting(key) {
    pendingSettings.add(key);
    writePending(true);
  }
  function persist() {
    if (!S.save.hintStats) countHints();
    progressPending = true;
    return writePending();
  }
  function writePending(settingsOnly) {
    try {
      if (!settingsOnly && !progressPending && !pendingSettings.size) localStorage.getItem(SAVE_KEY); // retry a blocked initial read
      if (!settingsOnly && progressPending) {
        // A storage event may still be in flight. Compare before replacing a
        // save, including when leaving the editor or undoing a reset.
        const text = localStorage.getItem(SAVE_KEY);
        if (changedElsewhere(text)) {
          reportSaveProblem('conflict');
          return false;
        }
        // Preserve a v1 snapshot for older builds. The per-key preferences
        // always take precedence when a new tab opens.
        const settings = latestSettings(S.save.settings);
        pendingSettings.forEach(k => { settings[k] = S.save.settings[k]; });
        const next = JSON.stringify({ ...S.save, settings });
        localStorage.setItem(SAVE_KEY, next);
        saveBase = next;
        progressPending = false;
      }
      for (const key of pendingSettings) {
        localStorage.setItem(PREF_KEY + key, JSON.stringify(S.save.settings[key]));
        pendingSettings.delete(key);
      }
      if (!progressPending) reportSaveProblem(null);
    } catch (e) {
      // Keep both the live game and the exact pending preference keys for retry.
      const full = e.name === 'QuotaExceededError';
      reportSaveProblem(full ? (progressPending ? 'full' : 'settingsFull') : 'unavailable');
    }
    return !saveProblem;
  }
  function refreshProgress() {
    if (progressPending) return false;
    let text;
    try { text = localStorage.getItem(SAVE_KEY); } catch (e) { return false; }
    if (text === saveBase) return false;
    const changed = changedElsewhere(text);
    saveBase = text;
    if (!changed) return false;
    // Keep this tab's audio and display controls as they are. Never hot-swap
    // an active editor or keep an undo that predates a different tab's game.
    const settings = S.save.settings;
    S.save = loadSave(text);
    S.save.settings = settings;
    repairSavedProgress();
    const undo = S.overlays.querySelector('.reset-undo');
    if (undo) undo.remove();
    return true;
  }
  function refreshIdleMenu() {
    if (modalOpen() || (S.screen !== 'title' && S.screen !== 'select') || !refreshProgress()) return;
    const el = document.activeElement, id = el && el.getAttribute('data-testid');
    const top = window.scrollY;
    if (S.screen === 'title') showTitle();
    else showSelect();
    window.scrollTo(0, top);
    const back = id && S.app.querySelector('[data-testid="' + id + '"]');
    if (back) back.focus({ preventScroll: true });
  }
  function reportSaveProblem(problem) {
    if (saveProblem === problem) return;
    saveProblem = problem;
    renderSaveProblem();
  }
  function renderSaveProblem() {
    if (!S.host) return; // a migration may write before the UI is mounted
    if (S.saveAlert) S.saveAlert.remove();
    S.saveAlert = null;
    if (!saveProblem) return;
    const conflict = saveProblem === 'conflict', message = tx('ui.save.' + saveProblem);
    const reason = tx(conflict ? 'ui.save.newer' : saveProblem === 'unavailable' ? 'ui.save.blocked' : 'ui.save.noSpace');
    const action = h('button', { class: 'btn btn-sm btn-amber', testid: 'save-retry', 'data-reason': reason, title: message,
      text: tx(conflict ? 'ui.save.load' : 'ui.save.retry'), onclick: () => {
        if (conflict) {
          if (window.confirm(tx('ui.save.confirmLoad'))) window.location.reload();
          return;
        }
        flushCircuitSave();
        if (saveProblem && writePending()) refreshIdleMenu();
      } });
    S.saveAlert = h('div', { class: 'save-alert', testid: 'save-alert', role: 'alert' },
      h('span', { text: message }), action);
    placeSaveAlert();
  }
  function placeSaveAlert() {
    if (!S.saveAlert) return;
    const settings = S.setEl && S.setEl.querySelector('.man-head');
    const stars = S.resultEl && S.resultEl.querySelector('.res-stars');
    const header = S.host.querySelector('.lv-head');
    if (settings) settings.after(S.saveAlert);
    else if (stars) stars.after(S.saveAlert);
    else if (header && !S.dlg) {
      // A translated recovery action can be wider than the whole title on a phone.
      if (isPhone()) header.after(S.saveAlert);
      else header.appendChild(S.saveAlert);
    } else S.app.appendChild(S.saveAlert);
  }
  // a main level is open when it is the first one or the main level before it is passed; a side level when its
  // home is passed. ?unlockall=1 opens everything.
  function isOpen(l) {
    if (!l) return false;
    if (UNLOCKALL) return true;
    if (isSide(l)) return plainObj(S.save.done[l.parent]);
    const prev = prevMain(l);
    return !prev || plainObj(S.save.done[prev.id]);
  }
  function bestStars(id) { const d = S.save.done[id]; return plainObj(d) ? clampStars(d.stars) : 0; }
  // hints the player has revealed on a level: kept in the save, so they are still on the card after
  // leaving the level or reloading (清除进度 starts from none again)
  function savedHints(level) {
    const saved = hintCount(obj(S.save.hints)[level.id]), n = (level.hints || []).length;
    // An out-of-range count in a damaged save is not consent to reveal the solution.
    return saved > n && hasAnswer(level) ? n - 1 : Math.min(saved, n);
  }
  // A reveal is permanent until progress is cleared. Reopening a card, switching tabs
  // and copying the same answer are reads, not additional reveals.
  const hasAnswer = level => !isSide(level) && (level.hints || []).length > 3 && level.solution != null;
  function countHints() {
    const zero = () => ({ hints: 0, answers: 0 });
    const totals = { total: zero(), tiers: {} };
    for (const level of levels()) {
      const tier = totals.tiers[level.tier] || (totals.tiers[level.tier] = zero());
      const n = savedHints(level);
      for (const group of [tier, totals.total]) {
        group.hints += n;
        if (hasAnswer(level) && n === level.hints.length) group.answers++;
      }
    }
    S.save.hintStats = totals;
  }
  function hintStats(tier, scope) {
    const stats = S.save.hintStats, counts = tier ? stats.tiers[tier] : stats.total;
    return h('div', { class: 'hint-stats', testid: 'hint-stats-' + (tier || 'total'), title: tx('ui.hint.countRule') },
      h('span', { class: 'hint-stat' }, h('span', { 'aria-hidden': 'true', html: icon('bulb') }), tx(scope), tx('ui.hint.read'), h('b', { text: counts.hints })),
      h('span', { class: 'hint-stat' }, tx('ui.hint.answers'), h('b', { text: counts.answers })));
  }
  function unfinishedSide() {
    const l = levelById(S.save.resumeSide);
    return isSide(l) && isOpen(l) && !S.save.done[l.id] ? l : null;
  }
  // Story progression and the highlight on the level list always follow the main path.
  function nextPlayable() {
    const L = mainLevels();
    for (let i = 0; i < L.length; i++) if (isOpen(L[i]) && !S.save.done[L[i].id]) return L[i];
    return null;
  }
  // the parts the player has met: what the open levels offer, and what a passed level has handed over (the last parts
  // of a tier stand in no 零件栏 yet)
  function unlockedTypes() {
    const set = new Set();
    levels().forEach(l => {
      if (isOpen(l)) (l.palette || []).forEach(t => set.add(t));
      if (l.unlocks && S.save.done[l.id]) set.add(l.unlocks);
    });
    return set;
  }

  // ------------------------------------------------------------------ sound
  // Select once at the end of a screen/scene change. A dialogue closing and its
  // successor opening should never slip a beat of the underlying board between them.
  let musicFrame = 0, landingToken = null;
  function syncScore() {
    if (musicFrame) return;
    musicFrame = requestAnimationFrame(() => {
      musicFrame = 0;
      // The next board is mounted behind the part animation. Keep the current
      // cue until we know whether a scene or the playable board comes next.
      if (S.film || landingToken === S.levelToken) return;
      const line = S.dlg && S.dlg.queue[S.dlg.i];
      let track, level = .79;
      if (line) {
        track = SPICE.Score.scene(line.scene, line.offset, line.count);
        level = track === 'ending' ? .88 : .61;
      } else if (S.resultEl && S.resultEl.classList.contains('end')) {
        track = 'ending'; level = 1;
      } else if (S.screen === 'level' && S.level) {
        track = SPICE.Score.board(S.level, nextMain(S.level));
        if (S.resultEl) level = .48;
      } else if (S.screen === 'title') {
        track = 'opening'; level = 1;
        const p = S.save.settings;
        // Ask on the very first title frame. A browser can grant playback before
        // any input. Muted saves and zero-volume music remain dormant.
        if (p.sound && p.master && p.music) unlockAudio();
      } else track = 'theme';
      SPICE.Music.set(track, level);
    });
  }

  function unlockAudio() {
    Sound.unlock();
    SPICE.Music.unlock(Sound.ctx);
  }

  const Sound = {
    mix() {
      const p = S.save.settings;
      SPICE.Music.mix(p);
      if (this.master) this.master.gain.setTargetAtTime(p.sound ? .55 * p.master * p.effects / 10000 : 0, this.ctx.currentTime, .012);
    },
    ctx: null, master: null,
    unlock() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended' || this.ctx.state === 'interrupted') this.ctx.resume().catch(() => {});
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        this.ctx = new AC();
        this.master = this.ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(this.ctx.destination);
        this.mix();
      } catch (e) { this.ctx = null; }
    },
    ok() { return S.save && S.save.settings.sound && this.ctx && this.ctx.state === 'running'; },
    tone(freq, dur, o) {
      o = o || {};
      const c = this.ctx, t0 = c.currentTime + (o.at || 0);
      const osc = c.createOscillator(), g = c.createGain();
      osc.type = o.type || 'square';
      osc.frequency.setValueAtTime(freq, t0);
      if (o.to) osc.frequency.exponentialRampToValueAtTime(o.to, t0 + dur);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(o.vol || 0.05, t0 + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(g); g.connect(this.master);
      osc.start(t0); osc.stop(t0 + dur + 0.03);
    },
    noise(dur, vol, at) {
      const c = this.ctx, n = Math.floor(c.sampleRate * dur), buf = c.createBuffer(1, n, c.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n);
      const src = c.createBufferSource(), g = c.createGain(), f = c.createBiquadFilter();
      f.type = 'highpass'; f.frequency.value = 1800;
      g.gain.value = vol || 0.05;
      src.buffer = buf; src.connect(f); f.connect(g); g.connect(this.master);
      src.start(c.currentTime + (at || 0));
    },
    play(name) {
      if (!this.ok()) return;
      try {
        switch (name) {
          case 'place': this.tone(520, 0.05, { vol: 0.04 }); this.tone(820, 0.06, { at: 0.045, vol: 0.04 }); break;
          case 'wire': this.tone(420, 0.1, { type: 'triangle', to: 980, vol: 0.07 }); this.noise(0.04, 0.02); break;
          case 'toggle': this.tone(300, 0.035, { vol: 0.04 }); break;
          case 'click': this.tone(880, 0.025, { type: 'sine', vol: 0.03 }); break;
          case 'delete': this.tone(600, 0.08, { type: 'triangle', to: 180, vol: 0.05 }); break;
          case 'tick': this.tone(1320, 0.03, { type: 'sine', vol: 0.05 }); break;
          case 'tick-soft': this.tone(1320, 0.022, { type: 'sine', vol: 0.022 }); break;   // fast runs (short rows)
          case 'pass':
            [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.18, { type: 'triangle', at: i * 0.085, vol: 0.07 }));
            this.noise(0.25, 0.025, 0.3); break;
          case 'fail': this.tone(220, 0.34, { type: 'sawtooth', to: 70, vol: 0.06 }); this.noise(0.12, 0.04); break;
          case 'error': this.tone(150, 0.12, { vol: 0.04 }); break;
          case 'type': this.tone(620 + Math.random() * 160, 0.018, { vol: 0.012 }); break;
          case 'star': this.tone(1046, 0.12, { type: 'triangle', vol: 0.06 }); this.tone(1568, 0.14, { type: 'sine', at: 0.05, vol: 0.04 }); break;
        }
      } catch (e) { /* audio is best effort */ }
    },
  };

  // ------------------------------------------------------------------ icons
  const IC = {
    grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    monitor: '<rect x="2" y="4" width="20" height="13" rx="2"/><path d="M12 17v3M7 21h10"/>',
    back: '<path d="M15 5l-7 7 7 7"/>',
    play: '<path d="M7 4.5v15l12-7.5z" fill="currentColor" stroke="none"/>',
    textSpeed: '<path d="M3 7V5h14v2m-7-2v14m-4 0h8m2-8 4 3-4 3"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    undo: '<path d="M8 5 3.500 9.500 8 14M4 9.500h10a5.500 5.500 0 0 1 0 11h-3"/>',
    redo: '<path d="M16 5l4.500 4.500L16 14M20 9.500H10a5.500 5.500 0 0 0 0 11h3"/>',
    eraser: '<path d="M4 20h9M9.6 16.4 4.6 11.4a1.6 1.6 0 0 1 0-2.2l5.8-5.8a1.6 1.6 0 0 1 2.2 0l6.8 6.8a1.6 1.6 0 0 1 0 2.2L14 17.8M8 8l7 7"/>',
    fit: '<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',
    bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z"/>',
    book: '<path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19M9 7h6"/>',
    sound: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5M18.5 7a7 7 0 0 1 0 10"/>',
    mute: '<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9.5l5 5M22 9.5l-5 5"/>',
    lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>',
    alert: '<path d="M12 3 2 20h20z"/><path d="M12 10v4M12 17v.5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    close: '<path d="M6 6l12 12M18 6 6 18"/>',
    chev: '<path d="M6 9.5l6 6 6-6"/>',
    globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c2.6 2.7 3.9 5.7 3.9 9s-1.3 6.3-3.9 9c-2.6-2.7-3.9-5.7-3.9-9S9.400 5.700 12 3z"/>',
    gear: '<circle cx="12" cy="12" r="3.2"/><path d="M12 2.8v2.6M12 18.6v2.6M2.8 12h2.6M18.6 12h2.6M5.5 5.5l1.85 1.85M16.65 16.65l1.85 1.85M18.5 5.5l-1.85 1.85M7.35 16.65 5.5 18.5"/><circle cx="12" cy="12" r="6.6"/>',
    scroll: '<path d="M7 4h11a1 1 0 0 1 1 1v15l-3-1.6-3 1.6-3-1.6L7 20V4zM7 4a2 2 0 0 0-2 2v2h2M10.5 9h5.5M10.5 13h5.5"/>',
    tap: '<path d="M9 11.5V5.2a1.7 1.7 0 0 1 3.4 0v5.3l4.3.9a2 2 0 0 1 1.6 2.2l-.6 4.4a2.5 2.5 0 0 1-2.5 2.2h-3.6a3 3 0 0 1-2.3-1.1L5.6 14.8a1.5 1.5 0 0 1 2.2-2z"/><path d="M5.6 6.4a5.2 5.2 0 0 1 1.6-3.6M15.8 6.4a5.2 5.2 0 0 0-1.6-3.6"/>',
    copy: '<rect x="9" y="9" width="11" height="12" rx="1.5"/><path d="M15 9V4.500A1.500 1.500 0 0 0 13.500 3h-9A1.500 1.500 0 0 0 3 4.500v10A1.500 1.500 0 0 0 4.500 16H9"/>',
    power: '<path d="M12 3v8"/><path d="M6.6 6.8a8 8 0 1 0 10.8 0"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7M12 17v.5"/>',
  };
  function icon(name) {
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + IC[name] + '</svg>';
  }
  function iconEl(name) { return h('span', { class: 'ico', html: icon(name), style: { display: 'inline-flex' } }); }
  const STAR_PATH = 'M12 2.6l2.85 5.95 6.55.82-4.8 4.55 1.22 6.5L12 17.25l-5.82 3.17 1.22-6.5-4.8-4.55 6.55-.82z';
  function starSvg(lit) {
    return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + STAR_PATH + '" fill="' + (lit ? '#ffb627' : 'none') +
      '" stroke="' + (lit ? '#ffd166' : '#3a4a7c') + '" stroke-width="1.6" stroke-linejoin="round"/></svg>';
  }
  function starsEl(n, cls) {
    const el = h('span', { class: cls || 'stars', 'aria-label': tx('ui.stars.aria', { n: n }) });
    el.innerHTML = [0, 1, 2].map(i => starSvg(i < n)).join('');
    return el;
  }

  // Small schematic glyphs for the palette, manual and result screen (viewBox 0 0 40 26).
  function partIcon(type) {
    const L = lib(type);
    const S0 = '<svg viewBox="0 0 40 26" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
    const bubble = (x) => '<circle cx="' + x + '" cy="13" r="2.6"/>';
    const in2 = '<path d="M2 8.5H10M2 17.5H10"/>';
    const AND = '<path d="M9 4H18A9 9 0 0 1 18 22H9Z"/>';
    const OR = '<path d="M8 4Q22 4 29 13Q22 22 8 22Q13 13 8 4Z"/>';
    let body;
    switch (type) {
      case 'NAND': body = in2 + AND + bubble(29.6) + '<path d="M32.2 13H38"/>'; break;
      case 'AND': body = in2 + AND + '<path d="M27 13H38"/>'; break;
      case 'NOT': body = '<path d="M2 13H10"/><path d="M10 4L25 13L10 22Z"/>' + bubble(27.6) + '<path d="M30.2 13H38"/>'; break;
      case 'OR': body = in2 + OR + '<path d="M29 13H38"/>'; break;
      case 'NOR': body = in2 + OR + bubble(31.6) + '<path d="M34.2 13H38"/>'; break;
      case 'XOR': body = in2 + OR + '<path d="M4.5 4Q9.5 13 4.5 22"/><path d="M29 13H38"/>'; break;
      case 'XNOR': body = in2 + OR + '<path d="M4.5 4Q9.5 13 4.5 22"/>' + bubble(31.6) + '<path d="M34.2 13H38"/>'; break;
      case 'MUX': body = '<path d="M2 8.5H13M2 17.5H13M20 22V25"/><path d="M13 3L27 8V18L13 23Z"/><path d="M27 13H38"/>'; break;
      case 'NMOS': case 'PMOS': {
        const p = type === 'PMOS';
        body = (p ? '<path d="M2 13H9"/>' + '<circle cx="11.4" cy="13" r="2.4"/>' : '<path d="M2 13H13.6"/>') +
          '<path d="M14 6V20"/><path d="M18 4.5V21.5"/><path d="M18 7.5H28V2M18 18.5H28V24"/>' +
          (p ? '<path d="M24 7.5l-3-2.2v4.4z" fill="currentColor"/>' : '<path d="M21 18.5l3-2.2v4.4z" fill="currentColor"/>');
        break;
      }
      case 'R': body = '<path d="M2 13H8L11 7L15 19L19 7L23 19L27 7L30 13H38"/>'; break;
      case 'C': body = '<path d="M2 13H17M17 5V21M23 5V21M23 13H38"/>'; break;
      case 'D': body = '<path d="M2 13H13M13 5.5V20.5L27 13ZM27 5V21M27 13H38"/>'; break;
      case 'DZ': body = '<path d="M2 13H13M13 5.5V20.5L27 13ZM23.5 4L27 6V20L30.5 22M27 13H38"/>'; break;
      case 'NPN': body = '<path d="M3 13H15"/><path d="M15 5V21" stroke-width="2.4"/><path d="M15 10L27 4.5V1.5M15 16L27 21.5V24.5"/><path d="M25.5 20.9l-4.3.3 2-4z" fill="currentColor"/>'; break;
      case 'INV': body = '<path d="M2 13H10"/><path d="M10 3.5L26 13L10 22.5Z"/>' + bubble(28.6) + '<path d="M31.2 13H38"/><text x="15.3" y="15" text-anchor="middle" font-size="5.5" font-family="monospace" fill="currentColor" stroke="none" font-weight="700">INV</text>'; break;
      // v1.7: the two blocks of the SPICE tier, drawn as what comes out of them
      case 'POR': body = '<rect x="5" y="4" width="25" height="18" rx="2"/><path d="M9 9.5H16.5V16.5H26M30 13H38"/>'; break;
      case 'CLKGEN': body = '<rect x="5" y="4" width="25" height="18" rx="2"/><path d="M8.5 16.5V9.5H13V16.5H17.5V9.5H22V16.5H26.5V9.5M30 13H38"/>'; break;
      case 'IN': body = '<rect x="3" y="7" width="22" height="12" rx="6"/><circle cx="19" cy="13" r="3.6" fill="currentColor"/><path d="M25 13H38"/>'; break;
      case 'OUT': body = '<path d="M2 13H15"/><circle cx="24" cy="13" r="8"/><path d="M20 13h8M24 9v8" opacity=".5"/>'; break;
      case 'VDD': body = '<path d="M8 6H32M20 6V23"/>'; break;
      case 'GND': body = '<path d="M20 2V12M9 12H31M13.5 17H26.5M17.5 22H22.5"/>'; break;
      default: {
        const inPins = (L.pins || []).filter(p => p.dir === 'in');
        const ins = inPins.length || 2;
        const outs = (L.pins || []).filter(p => p.dir === 'out').length || 1;
        const label = String(L.short || type).replace(/[<&>"]/g, '');
        // v1.5 (E5): a name of five letters or more (DLATCH) gets a wider body and is fitted into it
        const wide = label.length > 4, x0 = wide ? 6 : 10, x1 = wide ? 34 : 30;
        const inY = i => (ins === 1 ? 13 : 6 + i * (14 / (ins - 1)));
        let pins = '';
        for (let i = 0; i < ins; i++) pins += '<path d="M2 ' + inY(i) + 'H' + x0 + '"/>';
        // more than two outputs share the body's height like the inputs (8 + 10 i left the picture from the third on)
        for (let i = 0; i < outs; i++) { const y = outs === 1 ? 13 : outs === 2 ? 8 + i * 10 : 6 + i * (14 / (outs - 1)); pins += '<path d="M' + x1 + ' ' + y + 'H38"/>'; }
        // the clock pin of a part that stores on the rising edge: the small triangle the chip on the board has
        const ck = L.clock ? inPins.findIndex(p => p.name === L.clock) : -1;
        if (ck >= 0) { const y = inY(ck); pins += '<path d="M' + x0 + ' ' + (y - 2.2) + 'L' + (x0 + 3) + ' ' + y + 'L' + x0 + ' ' + (y + 2.2) + '" stroke-width="1.1"/>'; }
        body = pins + '<rect x="' + x0 + '" y="2.5" width="' + (x1 - x0) + '" height="21" rx="2"/>' +
          '<text x="20" y="16" text-anchor="middle" font-size="' + (wide ? 6.6 : label.length > 2 ? 7 : 8.5) + '"' +
          (wide ? ' textLength="' + Math.min(22, label.length * 4) + '" lengthAdjust="spacingAndGlyphs"' : '') +
          ' font-family="monospace" fill="currentColor" stroke="none" font-weight="700">' + label + '</text>';
      }
    }
    return S0 + body + '</svg>';
  }

  // ------------------------------------------------------------------ portraits (drawn in portraits.js)
  // portrait(who) → SVG string ('' when there is none: delta xiaofu rewop latot order); deltaArt() → the title art
  // A slot with a picture of the build (art/<slot>.<ext>; CONTRACT §12) shows that picture, as markup around an
  // <img>; otherwise (no file, or the browser cannot show it) the drawing of portraits.js.
  function packArt(fn, who) {
    const A = SPICE.ArtPack;
    try { return A && typeof A[fn] === 'function' ? A[fn](who) || '' : ''; } catch (e) { warn('art pack failed', fn, who, e); return ''; }
  }
  function portrait(who) {
    const P = SPICE.Portraits;
    const art = packArt('portraitHtml', who);
    if (art) return art;
    try { return P && typeof P.portrait === 'function' ? P.portrait(who) || '' : ''; } catch (e) { warn('portrait failed', who, e); return ''; }
  }
  function deltaArt() {
    const P = SPICE.Portraits;
    const art = packArt('titleHtml');
    if (art) return art;
    try { return P && typeof P.titleArt === 'function' ? P.titleArt() || '' : ''; } catch (e) { warn('titleArt failed', e); return ''; }
  }

  // The dialogue keeps each speaker's portrait nodes for the scene (D.faces[who] = { nodes, key }) and puts them
  // back when that speaker talks again. key says which picture the nodes were built from: when the art pack now
  // resolves the slot to something else (a picture that turned out to be unshowable), the nodes
  // are built again, so a kept portrait can never bring a dead picture back.
  function artKey(who) {
    const A = SPICE.ArtPack;
    try { const r = A && typeof A.resolve === 'function' ? A.resolve(who) : null; return r ? r.source + '|' + r.url : ''; } catch (e) { return ''; }
  }
  function faceNodes(who) {
    const key = artKey(who);
    const t = document.createElement('div');
    t.innerHTML = portrait(who);
    const A = SPICE.ArtPack;
    // the art pack hears a failed picture only inside the document; these nodes also wait outside it
    if (A && typeof A.pictureFailed === 'function') t.querySelectorAll('img.ap-img').forEach((img) => {
      img.addEventListener('error', () => { try { A.pictureFailed(img); } catch (e) { warn('art pack failed', 'pictureFailed', who, e); } });
    });
    return { nodes: t.childNodes.length ? Array.from(t.childNodes) : null, key: key };
  }
  // put who's portrait in the dialogue's portrait box → false when there is none
  function showFace(D, who) {
    let f = D.faces[who];
    if (!f || f.key !== artKey(who)) { f = D.faces[who] = faceNodes(who); if (D.faceOf === who) D.faceOf = null; }
    if (!f.nodes) return false;
    if (D.faceOf !== who) { D.portraitBox.replaceChildren.apply(D.portraitBox, f.nodes); D.faceOf = who; }
    return true;
  }
  // a slot's picture turned out to be unshowable (ArtPack.onDead): artpack.js has replaced its copies in the
  // document; drop the dialogue's kept nodes of that slot and redraw whatever still shows it
  function artDied(slot) {
    if (!S.host) return;
    if (slot === 'title' && S.screen === 'title') {
      const box = S.host.querySelector('.title-art');
      if (box) S.titleBolts = box.querySelectorAll('.bolt');
    }
    const D = S.dlg;
    if (D) {
      delete D.faces[slot];
      const ln = D.queue[D.i];
      if (D.faceOf === slot) { D.faceOf = null; if (ln && ln.who === slot && !D.portraitBox.hidden) showFace(D, slot); }
    }
  }

  // ------------------------------------------------------------------ logo: "SPICE" drawn as PCB traces
  const LOGO = [
    { x: 0, d: 'M74 14H30L14 30V46L28 60H58L74 76V92L58 108H10', pads: [[74, 14], [10, 108]], anchors: [[74, 14], [74, 76], [74, 92], [10, 108]] },
    { x: 96, d: 'M16 110V14H58L74 30V46L58 62H16', pads: [[16, 110]], anchors: [[16, 110], [16, 14], [74, 30], [74, 46]] },
    { x: 192, d: 'M22 14V110', pads: [[22, 14], [22, 110]], anchors: [[22, 14], [22, 62], [22, 110]] },
    { x: 240, d: 'M78 14H34L16 32V92L34 110H78', pads: [[78, 14], [78, 110]], anchors: [[16, 32], [16, 92], [78, 14], [78, 110]] },
    { x: 340, d: 'M80 14H18V110H80M18 62H66', pads: [[80, 14], [80, 110], [66, 62]], anchors: [[18, 14], [18, 62], [18, 110]] },
  ];
  function logoSvg() {
    let s = '<svg class="logo" translate="no" viewBox="-8 -4 448 132" role="img" aria-label="SPICE">' +
      '<defs><linearGradient id="traceGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2="124"><stop offset="0" stop-color="#9ff6ff"/><stop offset=".5" stop-color="#39e6ff"/><stop offset="1" stop-color="#1a86c8"/></linearGradient>' +
      '<filter id="logoBlur" filterUnits="userSpaceOnUse" x="-60" y="-60" width="600" height="260"><feGaussianBlur stdDeviation="6"/></filter>' +
      '<filter id="logoGlow" filterUnits="userSpaceOnUse" x="-60" y="-60" width="600" height="260"><feGaussianBlur stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter></defs>';
    LOGO.forEach(L => {
      s += '<g transform="translate(' + L.x + ' 0)">' +
        '<path class="trace-base" d="' + L.d + '"/>' +
        '<path class="trace-glow" d="' + L.d + '"/>' +
        '<path class="trace" d="' + L.d + '"/>' +
        '<path class="trace-core" d="' + L.d + '"/>' +
        '<path class="electrons" d="' + L.d + '"/>' +
        L.pads.map(p => '<circle class="pad-ring" cx="' + p[0] + '" cy="' + p[1] + '" r="8.5"/><circle class="pad-dot" cx="' + p[0] + '" cy="' + p[1] + '" r="2.6"/>').join('') +
        '</g>';
    });
    s += '<polyline class="arc a0" points=""/><polyline class="arc a1" points=""/></svg>';
    return s;
  }
  function startLogoFx(screen) {
    const svg = screen.querySelector('.logo');
    if (!svg) return;
    svg.querySelectorAll('.trace,.trace-core,.trace-glow').forEach(p => {
      try { p.style.setProperty('--len', Math.ceil(p.getTotalLength() + 2)); } catch (e) { /* ignore */ }
    });
    if (!REDUCED) svg.classList.add('draw');
    const t1 = setTimeout(() => fx('flash', 0.45), REDUCED ? 0 : 1350);
    S.titleTimers.push(t1);
    if (REDUCED) return;
    const arcs = svg.querySelectorAll('.arc');
    S.titleBolts = screen.querySelectorAll('.bolt'); // artDied() takes them again when the title picture gives way to the drawing
    let k = 0;
    const zap = () => {
      if (S.screen !== 'title') return;
      const i = Math.floor(Math.random() * (LOGO.length - 1));
      const A = LOGO[i], B = LOGO[i + 1];
      const pa = A.anchors[Math.floor(Math.random() * A.anchors.length)], pb = B.anchors[Math.floor(Math.random() * B.anchors.length)];
      const x0 = A.x + pa[0], y0 = pa[1], x1 = B.x + pb[0], y1 = pb[1];
      const n = 7, pts = [];
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      for (let j = 0; j <= n; j++) {
        const t = j / n, off = (j === 0 || j === n) ? 0 : (Math.random() * 2 - 1) * 11;
        pts.push((x0 + dx * t + nx * off).toFixed(1) + ',' + (y0 + dy * t + ny * off).toFixed(1));
      }
      const arc = arcs[k++ % arcs.length];
      arc.setAttribute('points', pts.join(' '));
      arc.classList.remove('on'); void arc.getBoundingClientRect(); arc.classList.add('on');
      let bolts = S.titleBolts;
      if (bolts && bolts.length && !bolts[0].isConnected) bolts = S.titleBolts = screen.querySelectorAll('.bolt'); // the title art was swapped
      if (Math.random() < 0.35 && bolts && bolts.length) {
        const b = bolts[Math.floor(Math.random() * bolts.length)];
        b.classList.remove('on'); void b.getBoundingClientRect(); b.classList.add('on');
      }
      S.titleTimers.push(setTimeout(zap, 1600 + Math.random() * 2600));
    };
    S.titleTimers.push(setTimeout(zap, 1900));
  }

  // ------------------------------------------------------------------ FX + editor wrappers
  function fx(name) {
    const F = SPICE.FX;
    if (!F || typeof F[name] !== 'function') return;
    try { F[name].apply(F, [].slice.call(arguments, 1)); } catch (e) { warn('FX.' + name + ' failed', e); }
  }
  function edCall(name) {
    const ed = S.ed;
    if (!ed || typeof ed[name] !== 'function') return undefined;
    try { return ed[name].apply(ed, [].slice.call(arguments, 1)); } catch (e) { warn('Editor.' + name + ' failed', e); return undefined; }
  }
  function getCircuit() {
    const c = edCall('getCircuit');
    return validCircuit(c) ? c : (S.circuit ? clone(S.circuit) : emptyCircuit());
  }

  // ------------------------------------------------------------------ mounting
  function mount(el) {
    S.host.replaceChildren(el);
    placeSaveAlert();
    window.scrollTo(0, 0);
  }
  function clearTitleTimers() { S.titleTimers.forEach(t => clearTimeout(t)); S.titleTimers = []; }

  function buildHud() {
    const man = h('button', { class: 'icon-btn', testid: 'open-manual', 'aria-label': tx('ui.hud.manual'), title: tx('ui.hud.manual'), html: icon('book'), onclick: () => { Sound.play('click'); openManual(); } });
    const mute = h('button', { class: 'icon-btn', testid: 'mute', 'aria-label': tx('ui.hud.mute'), title: tx('ui.hud.soundToggle'), onclick: toggleMute });
    const gear = h('button', { class: 'icon-btn', testid: 'open-settings', 'aria-label': tx('ui.settings.title'), title: tx('ui.settings.title'), html: icon('gear'), onclick: () => { Sound.play('click'); openSettings(); } });
    S.ref.mute = mute; S.gearBtn = gear;
    updateMute();
    return h('div', { class: 'hud' }, man, gear, mute);
  }
  function updateMute() {
    const b = S.ref.mute; if (!b) return;
    const on = !!S.save.settings.sound;
    b.innerHTML = icon(on ? 'sound' : 'mute');
    b.setAttribute('aria-pressed', on ? 'false' : 'true');
    b.setAttribute('aria-label', tx(on ? 'ui.hud.mute' : 'ui.hud.unmute'));
    b.title = tx(on ? 'ui.hud.mute' : 'ui.hud.unmute');
    const sw = S.soundSwitch; // the switch in the settings overlay mirrors the HUD button
    if (sw && sw.isConnected) { sw.setAttribute('aria-checked', String(on)); sw.querySelector('.sw-label').textContent = tx(on ? 'ui.switch.on' : 'ui.switch.off'); }
  }
  function toggleMute() {
    S.save.settings.sound = !S.save.settings.sound;
    persistSetting('sound'); updateMute(); Sound.mix();
    Sound.unlock(); Sound.play('click');
  }

  // ------------------------------------------------------------------ title screen
  function canReset() {
    return S.screen === 'title' && (!!S.save.resumeSide ||
      ['done', 'seen', 'circuits', 'drafts', 'hints'].some(k => Object.keys(S.save[k]).length > 0));
  }

  // Use the settings overlay's existing keyboard trap. Esc, the backdrop and the
  // initially focused button all back out without touching the save.
  function confirmReset(opener) {
    if (!canReset() || !S.setEl || S.setEl._cancelReset) return;
    const panel = S.setEl, settings = panel.querySelector('.set-card');
    const cancel = h('button', { class: 'btn', testid: 'reset-cancel', text: tx('ui.reset.cancel'), onclick: () => closeSettings() });
    const confirm = h('button', { class: 'btn btn-danger', testid: 'reset-confirm', text: tx('ui.reset.confirm'),
      onclick: () => {
        if (panel !== S.setEl || !dialog.isConnected || !canReset()) return;
        const before = S.save;
        S.save = defaultSave();
        S.save.settings = before.settings;
        persist();
        Sound.play('delete');
        showTitle();
        offerResetUndo(before);
      } });
    const dialog = h('div', { class: 'set-card reset-card', testid: 'reset-dialog' },
      h('h2', { text: tx('ui.reset.title') }),
      h('p', { id: 'reset-description', text: tx('ui.reset.detail') }),
      h('div', { class: 'reset-actions' }, cancel, confirm));
    settings.hidden = true;
    panel.appendChild(dialog);
    panel.setAttribute('role', 'alertdialog');
    panel.setAttribute('aria-label', tx('ui.reset.title'));
    panel.setAttribute('aria-describedby', 'reset-description');
    panel._cancelReset = () => {
      dialog.remove();
      settings.hidden = false;
      panel.removeAttribute('aria-describedby');
      panel.setAttribute('aria-label', tx('ui.settings.title'));
      panel.setAttribute('role', 'dialog');
      panel._cancelReset = null;
      opener.focus();
    };
    cancel.focus();
  }
  // This one recovery action belongs to the whole game. Level changes and other
  // toasts must not shorten its six seconds or overwrite the restored progress.
  function offerResetUndo(before) {
    const previous = S.overlays.querySelector('.reset-undo');
    if (previous) previous.remove();
    const undo = h('button', { class: 'btn btn-sm btn-amber', testid: 'reset-undo',
      text: tx('ui.undo'), 'aria-label': tx('ui.reset.undo'), onclick: () => {
        if (!message.isConnected) return;
        clearTimeout(timer);
        message.remove();
        showTitle(before);
      } });
    const message = h('div', { class: 'toast reset-undo', role: 'status' },
      h('span', { text: tx('ui.title.resetDone') }), undo);
    S.overlays.appendChild(message);
    const timer = setTimeout(() => message.remove(), 6000);
  }

  function showTitle(restore) {
    teardownLevel(); closeAllOverlays(); clearTitleTimers();
    if (restore) {
      restore.settings = S.save.settings;
      S.save = restore;
      persist(); updateMute();
    } else refreshProgress();
    S.screen = 'title'; syncScore();
    const side = unfinishedSide(), next = nextPlayable();
    const anyProgress = side || Object.keys(S.save.done).length > 0 || S.save.seen.prologue;
    const start = h('button', { class: 'btn btn-primary btn-lg', testid: 'start', onclick: onStart },
      iconEl('play'), h('span', { class: 'start-label' },
        tx(anyProgress ? 'ui.title.continue' : 'ui.title.start'),
        side ? h('small', { text: tx('ui.title.resumeSide', { title: side.title }) }) : null));
    const played = tiers().filter(t => mainLevels().some(l => l.tier === t.id));
    const el = h('section', { class: 'title-screen', testid: 'title-screen' },
      h('div', { class: 'title-left' },
        h('div', { html: logoSvg() }),
        h('p', { class: 'tagline' },
          rich(tx('ui.title.tagline1')), h('br'), rich(tx('ui.title.tagline2'))),
        h('div', { class: 'title-actions' },
          start,
          side ? h('button', { class: 'btn resume-main', testid: 'continue-main', onclick: startMain,
            text: next ? tx('ui.title.resumeMain', { title: next.title }) : tx('ui.title.mainDone') }) : null,
          h('button', { class: 'btn btn-lg', testid: 'open-levels', onclick: () => { Sound.play('click'); showSelect(); } }, iconEl('grid'), tx('ui.title.levels')),
          h('button', { class: 'btn btn-lg', testid: 'title-settings', 'aria-haspopup': 'dialog', onclick: e => { Sound.play('click'); openSettings(e.currentTarget); } }, iconEl('gear'), tx('ui.settings.title')))),
      h('div', { class: 'title-art', 'aria-hidden': 'true', html: deltaArt() }),
      h('button', { class: 'btn btn-sm music-enable', testid: 'music-enable', hidden: true, onclick: unlockAudio },
        iconEl('play'), tx('ui.title.playMusic')),
      h('div', { class: 'title-foot', testid: 'title-foot', text: tx(sideLevels().length ? 'ui.title.footSide' : 'ui.title.foot', { ver: VERSION_LABEL, first: played[0].name, last: played[played.length - 1].name, main: mainLevels().length, side: sideLevels().length })
        .replace(/(\s)·/g, '$1\u2060·') }));   // (a row of the footer never begins with the dot between two parts)
    mount(el);
    fx('setMood', 'calm');
    SPICE.Display.attach(el);
    startLogoFx(el);
  }
  function onStart() {
    const side = unfinishedSide();
    if (!side) { startMain(); return; }
    Sound.play('click');
    enterLevel(side.id);
  }
  function startMain() {
    Sound.play('click');
    const lvl = nextPlayable();
    if (!lvl) { showSelect(); playMissedEnding(); return; }
    enterLevel(lvl.id, { story: true, fromStart: true });
  }

  // ------------------------------------------------------------------ level select
  function showSelect() {
    const left = S.level;   // the level the player comes from, if any
    teardownLevel(); closeAllOverlays(); clearTitleTimers();
    refreshProgress();
    S.screen = 'select'; syncScore();
    const L = mainLevels(), SL = sideLevels();
    const total = L.length * 3;
    const got = L.reduce((a, l) => a + bestStars(l.id), 0);
    const sideGot = SL.reduce((a, l) => a + bestStars(l.id), 0);
    const next = nextPlayable(), resume = unfinishedSide();
    const el = h('section', { class: 'select-screen', testid: 'level-select' },
      h('div', { class: 'sel-head' },
        h('button', { class: 'btn btn-ghost', 'aria-label': tx('ui.select.backAria'), html: icon('back') + '<span>' + esc(tx('ui.select.back')) + '</span>', onclick: () => { Sound.play('click'); showTitle(); } }),
        h('h1', { text: tx('ui.select.title') }),
        h('span', { class: 'total', text: '★ ' + got + ' / ' + total }),
        SL.length ? h('span', { class: 'total side-total', testid: 'side-total', 'aria-label': tx('ui.select.sideTotalAria', { got: sideGot, total: SL.length * 3 }), text: tx('ui.select.sideTotal', { got: sideGot, total: SL.length * 3 }) }) : null,
        h('button', { class: 'btn btn-sm sel-story', testid: 'open-story-log', html: icon('scroll') + '<span>' + esc(tx('ui.storyLog.title')) + '</span>', onclick: e => { Sound.play('click'); openStoryLog(e.currentTarget); } })),
      h('p', { class: 'sel-intro', text: tx('ui.select.intro') + (SL.length ? tx('ui.select.introSide') : '') }),
      hintStats(null, 'ui.hint.total'));
    tiers().forEach((t, index) => {
      const ls = L.filter(l => l.tier === t.id);
      if (!ls.length) return;
      const tierLocked = !isOpen(ls[0]);
      const tg = ls.reduce((a, l) => a + bestStars(l.id), 0);
      const row = h('div', { class: 'lvl-row' });
      ls.forEach((l, j) => {
        const un = isOpen(l);
        const done = !!S.save.done[l.id];
        const b = h('button', {
          class: 'lvl-btn' + (done ? ' done' : '') + (next === l ? ' next' : '') + (j === ls.length - 1 ? ' boss' : ''),
          testid: 'level-' + l.id, disabled: !un,
          'aria-label': tx(un ? (done ? 'ui.select.levelAriaDone' : 'ui.select.levelAria') : 'ui.select.levelAriaLocked', { tier: t.name, num: l.num, title: l.title, stars: bestStars(l.id) }),
        },
        h('span', { class: 'num', text: pad2(l.num) }),
        h('span', { class: 'name', text: l.title }),
        un ? starsEl(bestStars(l.id)) : h('span', { class: 'lock', html: icon('lock') + '<span>' + esc(tx('ui.select.locked')) + '</span>' }));
        if (un) b.addEventListener('click', () => { Sound.play('click'); enterLevel(l.id, { story: true }); });
        // the level's side levels hang under it: small nodes, each a button of its own (Tab reaches them in order)
        const sides = sidesOf(l);
        if (!sides.length) { row.appendChild(b); return; }
        const cell = h('div', { class: 'lvl-cell' + (done ? ' done' : '') + (j === ls.length - 1 ? ' last' : '') }, b);
        const list = h('div', { class: 'side-row', role: 'group', 'aria-label': tx('ui.select.sideGroupAria', { title: l.title }) });
        sides.forEach(sl => {
          const sun = isOpen(sl), sdone = !!S.save.done[sl.id], st = bestStars(sl.id);
          const marker = resume === sl ? tx('ui.select.resume') :
            sun && !sdone && (S.save.circuits[sl.id] || typeof S.save.drafts[sl.id] === 'string') ? tx('ui.select.draft') : '';
          const sb = h('button', {
            class: 'side-btn' + (sdone ? ' done' : '') + (resume === sl ? ' resume' : ''), testid: 'level-' + sl.id, disabled: !sun, title: sl.title,
            'aria-label': tx(sun ? (sdone ? 'ui.select.sideAriaDone' : 'ui.select.sideAria') : 'ui.select.sideAriaLocked', { n: sl.side, title: sl.title, stars: st, home: l.title }) + (marker ? ' · ' + marker : ''),
          },
          h('span', { class: 'tag', text: tx('ui.select.sideTag', { n: sl.side }) }),
          h('span', { class: 'name', text: sl.title }),
          marker ? h('span', { class: 'side-marker', text: marker }) :
            sun ? starsEl(st) : h('span', { class: 'lock', html: icon('lock') }));
          if (sun) sb.addEventListener('click', () => { Sound.play('click'); enterLevel(sl.id, { story: true }); });
          list.appendChild(sb);
        });
        cell.appendChild(list);
        row.appendChild(cell);
      });
      el.appendChild(h('div', { class: 'tier' + (tierLocked ? ' locked' : ''), 'data-tier': t.id },
        h('div', { class: 'tier-info' },
          h('div', { class: 'tier-index', 'aria-hidden': 'true', text: pad2(index + 1) + '  /  ' + t.id.toUpperCase() }),
          h('h2', null, h('span', { class: 'pad' + (tierLocked ? '' : ' amber') }), t.name),
          h('div', { class: 'era', text: t.era || '' }),
          t.blurb ? h('p', { text: t.blurb }) : null,
          h('div', { class: 'tier-stars' }, '★ ' + tg + ' / ' + ls.length * 3,
            h('span', { class: 'tier-meter', 'aria-hidden': 'true' }, h('i', { style: { width: tg / (ls.length * 3) * 100 + '%' } }))),
          hintStats(t.id, 'ui.hint.tier')),
        row));
    });
    if (S.save.seen.epilogue) {
      // The summary uses the same endpoint as the end card.
      const allDone = L.every(l => S.save.done[l.id]);
      el.appendChild(h('div', { class: 'ending-note', testid: 'ending-note' },
        h('span', { text: (story().nextTier ? tx('ui.select.toCome', { tier: nextTierName() }) : tx('ui.select.ending')) + (got >= total ? tx('ui.select.endingAll', { total: total }) : tx('ui.select.endingLeft', { n: total - got })) }),
        allDone ? h('button', { class: 'btn btn-sm btn-ghost', testid: 'open-end-card', text: tx('ui.select.summary'), onclick: e => { Sound.play('click'); showEndCard(e.currentTarget); } }) : null));
    }
    mount(el);
    markRowEnds();
    fx('setMood', 'calm');
    // the list opens where the player is: at the level just left, else at the one that comes next, in the middle of the
    // window (v1.5 play tests: the next card used to stand on the lower edge with its tier's text cut off, and with
    // every level passed the list opened at the very top, 1000 px above the level one had come from)
    const nb = (left && el.querySelector('[data-testid="level-' + left.id + '"]')) || el.querySelector('.lvl-btn.next');
    if (nb && nb.scrollIntoView) { try { nb.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ } }
    selectScrolled();
  }
  // v1.3 U5: on a phone the level list scrolls under the three fixed buttons of the corner. Once the list has moved, a
  // solid strip shows behind the buttons (style.css, .select-screen.scrolled::before); at the top of the list there
  // is nothing under them, and no strip.
  function selectScrolled() {
    const el = S.host && S.host.querySelector('.select-screen');
    if (el) el.classList.toggle('scrolled', (window.scrollY || document.documentElement.scrollTop || 0) > 4);
  }

  // hide the trace connector on the last chip of each wrapped line
  function markRowEnds() {
    if (S.screen !== 'select') return;
    S.host.querySelectorAll('.lvl-row').forEach(row => {
      // a row's items are level chips, or cells that hold a chip and its side levels
      const bs = [].slice.call(row.children);
      bs.forEach((b, i) => {
        const n = bs[i + 1];
        const chip = b.classList.contains('lvl-cell') ? b.querySelector('.lvl-btn') : b;
        if (chip) chip.classList.toggle('eol', !!n && n.offsetTop !== b.offsetTop);
      });
    });
  }

  // ------------------------------------------------------------------ level screen
  function teardownLevel() {
    dismissToast(); // a level's toast (e.g. 已清空。撤销) must not follow the player to another screen
    flushCircuitSave();
    S.runToken = null; S.running = false; S.runPromise = null;
    endTutorial(false);
    clearTimeout(S.nl.timer);
    if (S.ed) { try { if (typeof S.ed.destroy === 'function') S.ed.destroy(); } catch (e) { warn('Editor.destroy failed', e); } }
    PartTip.hide();
    UA.close(); UP.open();
    S.ed = null; S.level = null; S.circuit = null; S.sim = null; S.ref = { mute: S.ref.mute };
    S.levelToken++;
  }

  // ------------------------------------------------------------------ v1.6: the analog levels (CONTRACT §8 'The analog board')
  // A level with mode 'analog' has volts on its wires: a print-out in the place of the 真值表, a value strip and a scan bar
  // under the board. All of it is ui-analog.js (UA); this file asks isAnalog(level) where its own way would not fit.
  const UA = SPICE.UIAnalog.create({
    S, h, tx, esc, icon, starSvg, Sound, sleep, FAST, REDUCED, edCall, tutEvent, redraw: () => simulateLive(), tutPlace: () => placeTutorial(), card: () => PartTip.refresh(),
    insets: () => { edCall('resize'); syncInsets(); },   // the strip, the bar and the sheet have taken their room: the board fits what is left before it is drawn
    reload: (circuit) => { edCall('load', S.level, circuit); onCircuitChanged({ edit: true }); },
    // a press on the strip or the bar while the 网表 is being typed in: what stands there is read first, then the field lets go
    leaveNet: () => {
      const ta = S.ref.nlInput;
      if (!ta || document.activeElement !== ta) return;
      commitPendingNetlist();
      ta.blur();
    },
  });
  const isAnalog = (lvl) => UA.is(lvl);
  // v1.8 (CONTRACT §15): a level that is not a board of parts. S.ed is then the stage of ui-stage.js, S.circuit.work what the player made
  const UST = SPICE.UIStage.create({ h, tx, starSvg, esc, Sound, touchOnly: () => touchOnly(), changed: (opts) => onCircuitChanged(opts), event: (name) => tutEvent(name, {}) });
  const isStage = (lvl) => UST.is(lvl);
  const stageRoom = (step) => (isStage(S.level) && S.ed && S.ed.view && S.ed.view.guideRoom ? S.ed.view.guideRoom(step) : null);   // what the bubble (UA.guideRoom's words) and a toast keep off
  // the words of a stage: src/i18n/zh-CN/<tier>.js may bring its own '<tier>.tab.main', '.tab.net', '.title.net', '.manual.1' …
  const stageKey = (lvl, k) => (SPICE.I18N_ZH[lvl.tier + '.' + k] != null ? lvl.tier + '.' : 'stage.') + k;

  // v1.8 (CONTRACT §16): a board with bus wires (tier 微处理器). Its engine is SPICE.bus, with the names of SPICE.seq; what stands
  // beside and under such a board is ui-program.js (UP). UP.walks: a given program runs on the player's machine (cpu-4)
  const UP = SPICE.UIProgram.create({ S, Sound, redraw: () => simulateLive(), tutEvent });
  const isBus = (lvl) => UP.is(lvl);
  const stepNo = (lvl, k) => (isBus(lvl) ? k + 1 : k);   // there a step is one whole beat, and the first one has the number 1

  async function enterLevel(id, opts) {
    opts = opts || {};
    const level = levelById(id);
    if (!level) { warn('unknown level', id); return; }
    teardownLevel(); closeAllOverlays(); clearTitleTimers();
    const token = S.levelToken;
    S.screen = 'level'; S.level = level; syncScore();
    S.previousPass = null;
    // Only the last open, unfinished exercise takes over Continue. Choosing a main level opts out.
    const resume = isSide(level) && isOpen(level) && !S.save.done[id] ? id : null;
    if (resume !== S.save.resumeSide) { S.save.resumeSide = resume; persist(); }
    S.inputs = {}; (level.inputs || []).forEach(n => { S.inputs[n] = 0; });
    S.hintsShown = savedHints(level); S.runMarks = {}; S.selection = null; S.lastResult = null;
    S.nl = { dirty: false, focused: false, timer: 0, okText: null, errLines: [], errors: [] };
    S.hist = { past: [], next: [], key: null, at: 0 };
    S.tab = 'main'; S.side = 'info';
    try {
      S.par = SPICE.runLevel(level, emptyCircuit()).par || null;
    } catch (e) { S.par = null; warn('runLevel(par) failed', e); }
    UA.open(level);

    mountLevel(level, S.save.circuits[level.id], token);

    // v1.1: the board of the level just solved shrinks into a part and lands in this level's 零件栏
    if (opts.transition) {
      landingToken = token;
      await playTransition(opts.transition, token);
      if (S.levelToken !== token) return;
      landingToken = null;
      syncScore();
    }
    // a side level plays no scene: no dialogue of its own, and none of the main path's is started by it
    if (opts.story !== false && !isSide(level)) {
      const L = mainLevels(), idx = L.indexOf(level), st = story();
      const segs = [];
      if ((idx === 0 || opts.fromStart) && st.prologue) segs.push({ key: 'prologue', lines: st.prologue });
      // The scene that 「下一关」 would have played after the level before this one comes first, when that level is
      // passed and the scene was never seen: the player left its result card through 「再优化一次」, the level list or
      // a reload, or closed the page there (f6 G3; before, only 「继续游戏」 did this). playDialogue leaves out what
      // has been seen, so it plays once, and 剧情回顾 lists it from then on.
      if (idx > 0 && S.save.done[L[idx - 1].id]) passedSegs(L[idx - 1], level).forEach(sg => segs.push(sg));
      // v1.4: when that level closed the tier before (its closing scene is in those segments), the closing scene
      // and the new tier's opening are two scenes: they play as two dialogues, as they do through 「下一关」 (where
      // the transition stands between them), not as one block of 27 lines (review P3-12)
      const before = prevMain(level);
      if (before && before.tier !== level.tier && segs.length) {
        await playDialogue(segs.splice(0));
        if (S.levelToken !== token) return;
      }
      if (st.tierIntro && st.tierIntro[level.tier]) segs.push({ key: 'tier:' + level.tier + ':intro', lines: st.tierIntro[level.tier] });
      segs.push({ key: 'lvl:' + level.id + ':before', lines: level.dialogueBefore });
      await playDialogue(segs);
    }
    if (S.levelToken !== token) return;
    if (opts.tutorial !== false) maybeStartTutorial(level);
  }
  // The level's screen and its editor, with a circuit on the board: built when a level is entered, and built
  // again in place when the language changes (relocalizeLevel).
  function mountLevel(level, circuit, token) {
    const el = buildLevelScreen(level);
    mount(el);
    fx('setMood', 'calm');

    // editor
    const host = S.ref.canvasHost;
    try {
      S.ed = isStage(level) ? UST.editor(host, level, S.ref.truth) : new SPICE.Editor(host, { onEvent: onEditorEvent });
    } catch (e) {
      warn('Editor construction failed', e);
      S.ed = null;
      host.appendChild(h('div', { class: 'chip', style: { left: '50%', top: '50%', transform: 'translate(-50%,-50%)' }, text: tx('ui.level.editorFailed') }));
    }
    if (!validCircuit(circuit)) circuit = emptyCircuit();
    circuit = UA.tidy(level, circuit);   // v1.6: a saved value that is no longer on the level's list
    S.circuit = clone(circuit);
    UA.placed(); UA.mounted();
    if (S.ed) {
      try { S.ed.load(level, clone(circuit)); } catch (e) {
        warn('Editor.load failed on saved circuit, using empty', e);
        S.circuit = emptyCircuit();
        try { S.ed.load(level, emptyCircuit()); } catch (e2) { warn('Editor.load failed', e2); }
      }
    }
    S.circuit = getCircuit();
    if (isBus(level)) edCall('setBits', TRUTH_BITS && !UP.walks(level));   // v1.8: the thick wires read as the table does
    simulateLive();
    refreshNetlist(true);
    const draft = S.save.drafts[level.id];
    if (typeof draft === 'string') {
      S.ref.nlInput.value = draft;
      S.nl.dirty = true;
      parseNetlistNow(true);
      if (S.nl.dirty) setTab('net');
    }
    if (isBus(level)) syncInsets(); // keep clock inputs in view from the very first frame
    requestAnimationFrame(() => { if (S.levelToken === token) edCall('resize'); });
  }

  // ------------------------------------------------------------------ language (CONTRACT §14)
  // <html lang> (fonts and line breaking follow it, src/styles/i18n.css), the page title, and the one word
  // that a style sheet prints (the 关底 mark of the level list)
  function applyDocLang() {
    const de = document.documentElement;
    de.lang = I18N.htmlLang();
    de.setAttribute('data-lang', I18N.lang);
    document.title = 'SPICE';
    de.style.setProperty('--t-boss', JSON.stringify(tx('ui.boss')));
  }
  // The player picked a language in 设置: the game's data is written in that language (I18N.setLang), then
  // everything on screen is built again where it stands. No reload: the level keeps its board, its switches,
  // its hints and its tutorial step; a dialogue goes on from the line it was at.
  function setLanguage(id) {
    if (id === I18N.lang) return;
    flushCircuitSave(); // parse text in the language in which it was typed
    I18N.setLang(id, { save: true });
    applyDocLang();
    renderSaveProblem();
    const settingsOpen = !!S.setEl;
    const fromTitle = settingsOpen && S.setOpener !== S.gearBtn;
    closeSettings(true); closeManual(true); closeStoryLog(true);
    if (S.dlg && S.dlg.logEl) closeDialogueLog();
    dismissToast(); PartTip.hide();
    // the three corner buttons
    const hud = buildHud();
    S.hud.replaceWith(hud); S.hud = hud;
    const card = S.resultEl, endCard = !!(card && card.classList.contains('end')), lvlCard = !!card && !endCard;
    if (S.screen === 'level' && S.level) relocalizeLevel();
    else if (S.screen === 'select') { const D = S.dlg; S.dlg = null; showSelectKeeping(D, endCard); }
    else if (S.screen === 'title') { const D = S.dlg; S.dlg = null; const tut = S.tut; S.tut = null; showTitle(); S.dlg = D; S.tut = tut; }
    if (lvlCard && S.level && S.lastResult) showResult(S.level, S.lastResult);
    // a dialogue that is open: its lines are the story's own objects, now in the new language
    const D = S.dlg;
    if (D) {
      D.queue.forEach(q => { if (q.src && typeof q.src.text === 'string') q.text = q.src.text; });
      D.log.textContent = tx('ui.dlg.log'); D.log.title = tx('ui.dlg.logTitle');
      D.el.setAttribute('aria-label', tx('ui.dlg.aria'));
      disarmSkip(D); D.skip.textContent = tx('ui.dlg.skip');
      D.typing = false; clearTimeout(D.timer);
      showDialogueLine();
    }
    if (settingsOpen) {
      openSettings(fromTitle ? S.host.querySelector('[data-testid="title-settings"]') : null);
      const sel = S.setEl && S.setEl.querySelector('[data-testid="settings-lang"]');
      if (sel) { try { sel.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
  }
  // the level list again, without closing a dialogue that plays over it (the ending) and with its end card back
  function showSelectKeeping(D, endCard) {
    const tut = S.tut; S.tut = null;
    showSelect();
    S.dlg = D; S.tut = tut;
    if (endCard) showEndCard(null);
  }
  // the level screen again, in place: same level, same board, same switch positions, same tab
  function relocalizeLevel() {
    const level = S.level;
    if (S.running) abortRun();
    flushCircuitSave();
    const circuit = getCircuit();
    closeResult();
    clearTimeout(S.nl.timer);
    if (S.ed) { try { if (typeof S.ed.destroy === 'function') S.ed.destroy(); } catch (e) { warn('Editor.destroy failed', e); } }
    S.ed = null; S.runMarks = {}; S.selection = null;
    S.nl = { dirty: false, focused: false, timer: 0, okText: null, errLines: [], errors: [] };
    mountLevel(level, circuit, S.levelToken);
    if (S.tut) showStep();
  }

  // tr = { snap (SPICE.Transition.capture), from (the level just solved) }. Always resolves.
  function playTransition(tr, token) {
    const T = SPICE.Transition;
    if (FAST || !T || typeof T.play !== 'function' || !tr || !tr.snap) return Promise.resolve();
    try {
      const type = (tr.from && tr.from.unlocks) || null;
      const lib1 = type && SPICE.LIB ? SPICE.LIB[type] : null;
      const built = !!lib1 && (lib1.mode === 'gate' || (lib1.mode === 'analog' && lib1.pins.some(p => p.dir === 'out'))); // the player has just built this part (v1.6: INV; a diode is only handed over)
      const btn = (type && S.ref.pal && S.ref.pal[type]) || null;
      // O-5: the next level does not offer the new part (gate-3 unlocks OR, gate-4 forbids it): it lands on
      // a 「已入库」 badge, not in a 零件栏 that will not show it
      const stored = type && !btn && SPICE.LIB && SPICE.LIB[type] ? tx('ui.level.stored', { part: SPICE.LIB[type].short || type }) : null;
      // CTL arrives on the first program screen. Use the list, clear of the cards and the mode buttons.
      const program = stored && S.level.stage === 'asm' && S.ref.canvasHost.querySelector('.asm-scroll');
      return Promise.resolve(T.play(tr.snap, {
        target: btn,
        badge: stored,
        palette: S.ref.root ? S.ref.root.querySelector('.palette') : null,
        board: program || S.ref.canvasHost || null,
        avoid: [S.ref.goalChip, program && program.querySelector('.asm-ln')],
        icon: built ? partIcon(type) : null,
        alive: () => S.levelToken === token && S.screen === 'level',
        onLand: () => Sound.play('place'),
      })).catch(e => { warn('Transition.play failed', e); });
    } catch (e) { warn('Transition.play failed', e); return Promise.resolve(); }
  }

  const tabName = (lvl, t) => tx(t !== 'info' && isStage(lvl) ? stageKey(lvl, 'tab.' + t) : 'ui.tab.' + t);
  function buildLevelScreen(level) {
    UP.open();
    const tier = tierById(level.tier);
    const R = S.ref = { mute: S.ref.mute };
    const back = h('button', { class: 'btn btn-ghost', testid: 'back', 'aria-label': tx('ui.level.backAria'), html: icon('back') + '<span class="back-label">' + esc(tx('ui.level.back')) + '</span>', onclick: () => { Sound.play('click'); showSelect(); } });
    const head = h('header', { class: 'lv-head' },
      back,
      h('div', { class: 'lv-title' },
        // v1.3 U2: two pieces, so that on a narrow header the client takes a row of its own instead of being cut off
        // (a side level's number is long: 「晶体管 02 · 支线 1」)
        h('span', { class: 'crumb' },
          h('span', { class: 'crumb-no', text: tx('ui.level.crumb', { tier: tier.name, no: levelNo(level) }) }),
          level.client ? h('span', { class: 'crumb-client', testid: 'crumb-client', text: tx('ui.level.client', { client: level.client }) }) : null),
        h('h1', { text: level.title })),
      R.best = h('span', { class: 'lv-best', title: tx('ui.level.best') }));
    R.best.appendChild(starsEl(bestStars(level.id), 'stars'));

    // tabs (tablet / phone)
    const tabs = h('div', { class: 'lv-tabs', role: 'tablist' });
    R.tabs = {};
    [['info', tx('ui.tab.info')], ['main', tabName(level, 'main')], ['net', tabName(level, 'net')], ['hint', tx('ui.tool.hint')]].forEach(([t, label]) => {
      const b = h('button', { class: 'tab tab-' + t, role: 'tab', 'data-tab': t, 'aria-selected': 'false', onclick: () => { Sound.play('click'); setTab(t); } },
        label, h('span', { class: 'dot' }));
      R.tabs[t] = b; tabs.appendChild(b);
    });

    const body = h('div', { class: 'lv-body' }, buildInfoPanel(level), buildMainPanel(level), buildNetPanel(level));
    // On short split screens the space next to the tabs is wide enough for the board goal.
    const bar = isStage(level) || isAnalog(level) ? tabs : (R.boardBar = h('div', { class: 'board-bar' }, tabs));
    const el = h('section', { class: 'lv' + (isAnalog(level) ? ' analog' : isStage(level) ? ' stage' : isBus(level) ? ' bus' : ''), testid: 'level-screen', 'data-tab': S.tab, 'data-side': S.side }, head, bar, body);
    R.root = el;
    R.hintDock = SPICE.HintDock.create({ R, h, tx, netName: tabName(level, 'net') });
    updateTabs();
    return el;
  }

  // Who a level's client is goes by the Chinese text (the source), so a translated client keeps its portrait:
  // zhClient(level) is the client as the level's text has it, zhName(k) a character's name there.
  function zhClient(level) { const z = level && level.id ? I18N.zh('level.' + level.id + '.client') : null; return z != null ? z : ((level && level.client) || ''); }
  function zhName(k) { const z = I18N.zh('char.' + k + '.name'); const C = obj(SPICE.CHARACTERS); return z != null ? z : ((C[k] && C[k].name) || ''); }
  function charByClient(level) {
    const C = obj(SPICE.CHARACTERS), client = zhClient(level);
    if (!client) return null;
    if (C[client]) return { key: client, c: C[client] };
    for (const k in C) if (C[k] && zhName(k) === client) return { key: k, c: C[k] };
    return null;
  }
  // the face next to the brief: the character's portrait; "Latot 档案" and the like (a character's name
  // followed by something) keep that character's portrait; any other client (地下室安保, 电池账本, 抵抗小组 …)
  // is not a person and gets a neutral work-order icon
  function clientFace(level) {
    const who = charByClient(level);
    if (who) return portrait(who.key);
    const C = obj(SPICE.CHARACTERS), client = zhClient(level);
    for (const k in C) if (client && C[k] && zhName(k) && k !== 'narrator' && [' ', '（'].some(sep => String(client).startsWith(zhName(k).split(' ')[0] + sep)) && portrait(k)) return portrait(k);
    return portrait('order');
  }

  // ------------------------------------------------------------------ 真值表: numbers and long tables (v1.4, CONTRACT §8)
  // level.groups = [{ name, bits: [MSB … LSB], labels? }]: the signals of a group are read as one binary number and
  // get one column (「按数」: decimal, or the value's label; 「按位」: the bits as one string, MSB first). A column
  // stands where the group's first signal stands in level.inputs / level.outputs; signals in no group are columns
  // of their own, as before. A group that mixes inputs and outputs, names a signal the level does not have or
  // shares a signal with an earlier group is not used. A level without groups gets today's table.
  let TRUTH_BITS = false;   // the player's 按位 / 按数 choice, kept while the page is open
  const TT_COLS = new WeakMap(), TT_SHOWN_OF = new WeakMap();   // per level object: its columns, its shown rows
  function truthCols(level) {
    if (level && TT_COLS.has(level)) return TT_COLS.get(level);
    const ins = (level && level.inputs) || [], outs = (level && level.outputs) || [];
    const of = {};
    let grouped = false;
    ((level && level.groups) || []).forEach(g => {
      const bits = g && Array.isArray(g.bits) ? g.bits : [];
      if (!bits.length || bits.some(b => of[b]) || new Set(bits).size !== bits.length) return;
      if (!(bits.every(b => ins.includes(b)) || bits.every(b => outs.includes(b)))) return;
      const col = { name: String(g.name), bits: bits.slice(), group: true, labels: g.labels || null, signed: g.signed === true };
      bits.forEach(b => { of[b] = col; });
      grouped = true;
    });
    const cols = names => { const out = []; names.forEach(n => { const c = of[n] || { name: n, bits: [n], group: false, labels: null }; if (!out.includes(c)) out.push(c); }); return out; };
    const res = { ins: cols(ins), outs: cols(outs), grouped: grouped };
    if (level) TT_COLS.set(level, res);
    return res;
  }
  // a group's number in a row of values ({ name: 0 | 1 }); null when a bit is not 0 or 1 (open, Z, X)
  function colNum(col, vals) {
    let n = 0;
    for (let k = 0; k < col.bits.length; k++) { const v = (vals || {})[col.bits[k]]; if (v !== 0 && v !== 1) return null; n = n * 2 + v; }
    return n;
  }
  // what a column shows for a row of values → { text, cls }. zero: a missing value counts as 0 (the inputs of a row)
  function colShow(col, vals, zero) {
    const get = n => { const v = (vals || {})[n]; return zero ? (v ? 1 : 0) : v; };
    if (!col.group) { const v = get(col.name); return { text: fmtVal(v), cls: valClass(v) }; }
    if (TRUTH_BITS) return { text: col.bits.map(n => fmtVal(get(n))).join(''), cls: 'bits' };
    const n = colNum(col, zero ? Object.fromEntries(col.bits.map(b => [b, get(b)])) : vals);
    if (n == null) {   // no number: all bits open reads Z, as a single lamp does; anything else is ?
      const vs = col.bits.map(get), same = vs.every(v => v === vs[0]) && vs[0] != null;
      return { text: same ? fmtVal(vs[0]) : '?', cls: 'num ' + (same ? valClass(vs[0]) : 'vx') };
    }
    // (the label, or the number: two's complement for a group with signed: true — SPICE.groupText, logic.js)
    const lab = col.labels && col.labels[n] != null;
    return { text: SPICE.groupText(col, n), cls: lab ? 'num lab' : 'num ' + (n ? 'v1' : 'v0') };
  }
  // The fail message of a row whose outputs are wrong (review P2-5). 按数: a group is reported as the table shows
  // it, one sentence a wrong group: 「输出 D 应为 2，实际为 1」 (with the level's words where the group has labels).
  // A group with every lamp open: 「输出 D 悬空：…」 once. 按位, levels without groups, signals in no group, and a group
  // with some bit that is not 0 or 1 (open, X): the sentences of logic.js, one per bit. Messages about the whole circuit (a short, a loop) are not touched.
  function failDetail(lvl, row) {
    if (isBus(lvl) && row && row.message) return row.message;   // v1.8: its sentences name the step and the values themselves
    if (isSeq(lvl)) return stepFailDetail(lvl, row);   // v1.5: a step of the 步骤表
    const base = (row && (row.message || (row.sim && row.sim.message))) || tx('ui.run.mismatch');
    const C = truthCols(lvl);
    if (!C.grouped || TRUTH_BITS || !row || !row.message || !row.expected || (row.sim && row.sim.ok === false)) return base;
    const exp = row.expected, act = row.actual || {}, msgs = [];
    const bit = o => {
      const a = act[o];
      if (a === 'Z') return tx('run.outFloating', { out: o });
      if (a === 'X') return tx(lvl.mode !== 'switch' ? 'run.outLoop' : 'run.outX', { out: o });
      if (a === undefined) return tx('run.outMissing', { out: o });
      return tx('run.outWrong', { out: o, want: exp[o], got: a });
    };
    C.outs.forEach(c => {
      const bad = c.bits.filter(b => b in exp && act[b] !== exp[b]);
      if (!bad.length) return;
      if (c.group && colNum(c, act) != null && colNum(c, exp) != null) msgs.push(tx('run.outWrong', { out: c.name, want: colShow(c, exp).text, got: colShow(c, act).text }));
      else if (c.group && c.bits.every(b => act[b] === 'Z')) msgs.push(tx('run.outFloating', { out: c.name }));   // nothing wired to the whole group
      else bad.forEach(o => msgs.push(bit(o)));
    });
    return msgs.length ? msgs.join(tx('list.semi')) : base;
  }
  const colSame = (col, a, b) => col.bits.every(n => (a || {})[n] === (b || {})[n]);
  // 「A=9，B=7」: the inputs of a row for the status line and the fail message
  function colsText(cols, vals, zero) { return cols.map(c => c.name + '=' + colShow(c, vals, zero).text); }
  // Long tables (level.showRows, CONTRACT §8): a table of more than TT_LONG rows shows only the rows the level
  // names in showRows (in the level's order) and one summary row. Without showRows a table of up to TT_ALL rows
  // shows every row, as before, and a longer one its first TT_SHOWN rows: the table never has more than
  // TT_ALL rows in the page, whatever the level (alu-7 has 1024 tests).
  const TT_LONG = 32, TT_ALL = 64, TT_SHOWN = 16;
  function truthShown(level) {
    if (level && TT_SHOWN_OF.has(level)) return TT_SHOWN_OF.get(level);
    const n = ((level && level.tests) || []).length;
    let rows = [];
    if (n > TT_LONG) ((level && level.showRows) || []).forEach(i => { if (Number.isInteger(i) && i >= 0 && i < n && !rows.includes(i) && rows.length < TT_LONG) rows.push(i); });
    if (!rows.length) rows = Array.from({ length: n <= TT_ALL ? n : TT_SHOWN }, (_, i) => i);
    if (level) TT_SHOWN_OF.set(level, rows);
    return rows;
  }
  function truthModeSwitch() {
    const R = S.ref;
    const btn = (bits, key) => {
      const b = h('button', { type: 'button', class: 'tt-mode-b', testid: 'truth-mode-' + (bits ? 'bits' : 'num'), 'aria-pressed': String(TRUTH_BITS === bits), text: tx(key) });
      b.addEventListener('click', () => {
        if (TRUTH_BITS === bits) return;
        TRUTH_BITS = bits;
        if (isBus(S.level)) edCall('setBits', bits);   // v1.8: the numbers on the thick wires read the same way
        Sound.play('toggle');
        Array.from(R.ttMode.children).forEach(x => x.setAttribute('aria-pressed', String(x === b)));
        rebuildTruth(); renderLiveChip();
        // the fail message of the last run follows the table's view
        const f = R.fail, d = f && !f.hidden && S.failRow && S.failRow.lvl === S.level ? f.querySelector('.body .d') : null;
        if (d) { d.replaceChildren(...keepTail(failDetail(S.failRow.lvl, S.failRow.row))); placeFail(); }
      });
      return b;
    };
    R.ttMode = h('span', { class: 'tt-mode', role: 'group', 'aria-label': tx(isSeq(S.level) ? 'ui.steps.modeAria' : 'ui.truth.modeAria') }, btn(false, 'ui.truth.byNum'), btn(true, 'ui.truth.byBits'));
    return R.ttMode;
  }
  // the table of the 真值表 for the level: the shown rows, a row added by a run (R.ttExtra: a failing row that the
  // table did not show) and, on a long table, the summary row. Sets R.rows (the rows in the page, each with its
  // index i in level.tests), R.rowAt (by that index) and R.rest (the summary row).
  function buildTruthTable(level) {
    if (isSeq(level)) return stepsBuildTable(level);   // v1.5: the 步骤表
    const R = S.ref;
    const C = truthCols(level), ins = C.ins, outs = C.outs;
    const tests = level.tests || [];
    const tbl = h('table', { class: 'tt' + (C.grouped ? ' tt-num' + (TRUTH_BITS ? ' tt-bits' : '') : '') });
    const thead = h('thead');
    thead.appendChild(h('tr', null,
      h('th', { class: 'grp', colspan: ins.length, text: tx('ui.truth.in') }),
      h('th', { class: 'grp sep', colspan: outs.length, text: tx('ui.truth.want') }),
      h('th', { class: 'grp sep', colspan: outs.length, text: tx('ui.truth.got') }),
      h('th', { class: 'grp' })));
    // 按位: a group's header names its first and last signal (A3…A0), so the order of the bits can be read
    const head = (c, cls) => c.group
      ? h('th', { class: cls, title: c.bits.join(' '), text: TRUTH_BITS && c.bits.length > 1 ? c.bits[0] + '…' + c.bits[c.bits.length - 1] : c.name })
      : h('th', { class: cls, text: c.name });
    thead.appendChild(h('tr', null,
      ins.map(c => head(c, 'in')),
      outs.map((c, j) => head(c, 'exp' + (j === 0 ? ' sep' : ''))),
      outs.map((c, j) => head(c, 'act' + (j === 0 ? ' sep' : ''))),
      h('th', { text: '' })));
    tbl.appendChild(thead);
    const tb = h('tbody');
    R.rows = []; R.rowAt = {}; R.rest = null;
    const addRow = (i) => {
      const t = tests[i]; if (!t || R.rowAt[i]) return;
      const act = outs.map((c, j) => h('td', { class: 'act' + (j === 0 ? ' sep' : ''), text: '·' }));
      const mark = h('td', { class: 'mark', text: '' });
      const tr = h('tr', { testid: 'truth-row-' + i, tabindex: '0', title: tx('ui.truth.rowTitle') },
        ins.map(c => { const s = colShow(c, t.inputs, true); return h('td', { class: s.cls, text: s.text }); }),
        outs.map((c, j) => { const s = colShow(c, t.expected); return h('td', { class: s.cls + (j === 0 ? ' sep' : ''), text: s.text }); }),
        act, mark);
      tr.addEventListener('click', () => setInputsFromRow(i));
      tr.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setInputsFromRow(i); } });
      const row = { i, tr, act, mark };
      R.rows.push(row); R.rowAt[i] = row;
      tb.appendChild(tr);
    };
    truthShown(level).forEach(addRow);
    if (R.ttExtra != null) { addRow(R.ttExtra); if (R.rowAt[R.ttExtra]) R.rowAt[R.ttExtra].tr.classList.add('tt-added'); }
    if (R.rows.length < tests.length) {
      const n = tests.length - R.rows.length;
      const td = h('td', { colspan: ins.length + 2 * outs.length, text: tx('ui.truth.rest', { n: n }) });
      const mark = h('td', { class: 'mark', text: '' });
      const tr = h('tr', { class: 'tt-rest', testid: 'truth-rest', title: tx('ui.truth.restTitle') }, td, mark);
      R.rest = { tr, td, mark, n };
      tb.appendChild(tr);
    }
    tbl.appendChild(tb);
    return tbl;
  }
  // the table again (the 按位 / 按数 switch; a run added or took away its extra row), in the same box
  function rebuildTruth() {
    const R = S.ref;
    if (!R.ttWrap || !S.level) return;
    const top = R.ttWrap.scrollTop;
    R.ttWrap.replaceChildren(buildTruthTable(S.level));
    R.ttWrap.scrollTop = top;
    renderTruth();
  }

  // ------------------------------------------------------------------ 步骤表 (v1.5, CONTRACT §8 'The 步骤表')
  // A level with sequence: true has steps, not combinations: its table is the 步骤表. One row a step, time downward;
  // the columns are those of the 真值表 (truthCols: a group is one column), but an output is ONE column with two
  // halves, 期望 on the left and 实际 on the right, so seq-7's 14 signals are 7 columns. A 1-bit value is drawn as
  // a strip down its column (filled = 1), a clock shows ↑ / ↓ on the step it changes, 「?」 is X, 「–」 not checked.
  // Everything of the 步骤表 is in this section: stepsBuildTable (for buildTruthTable), stepsRender (for
  // renderTruth), stepsHead (for buildInfoPanel), stepFailDetail (for failDetail) and stepsMark (for a run). A click
  // on a row is seqShowStep of the live board (below). The other 65 levels never come here.
  const STEP_X = '?', STEP_NONE = '–', STEP_RISE = '↑', STEP_FALL = '↓';
  // '↑' / '↓' when step k changes the clock input `name`, else ''. Step 0 is the power-on: nothing changes there.
  function stepEdge(level, k, name) {
    if (k < 1 || !(level.clocks || []).includes(name)) return '';
    const T = level.tests || [], a = ((T[k - 1] || {}).inputs || {})[name] ? 1 : 0, b = ((T[k] || {}).inputs || {})[name] ? 1 : 0;
    return a === b ? '' : b ? STEP_RISE : STEP_FALL;
  }
  // what a cell of the 步骤表 shows for a column and a row of values → { text, cls }.
  // kind 'in' (missing = 0; k = the step, for the clock's arrow), 'exp' (null = not checked) or 'act'.
  function stepShow(level, col, vals, kind, k) {
    vals = vals || {};
    if (kind === 'exp' && col.bits.some(b => vals[b] == null)) {
      if (col.bits.every(b => vals[b] == null)) return { text: STEP_NONE, cls: 'sn' };
      return { text: col.bits.map(b => (vals[b] == null ? STEP_NONE : fmtVal(vals[b]))).join(''), cls: 'bits' };   // some lamps of a group: by bit
    }
    if (!col.group) {
      const v = kind === 'in' ? (vals[col.name] ? 1 : 0) : vals[col.name];
      if (v === 1 || v === 0) return { text: (kind === 'in' && stepEdge(level, k, col.name)) || String(v), cls: 'w w' + v };
      return v === 'Z' ? { text: 'Z', cls: 'sz' } : { text: STEP_X, cls: 'sx' };
    }
    if (TRUTH_BITS) {   // 按位: the bits as one string; a lamp that is not known reads ?, not X
      const vs = col.bits.map(b => (kind === 'in' ? (vals[b] ? 1 : 0) : vals[b]));
      const known = vs.every(v => v === 0 || v === 1);
      return { text: vs.map(v => (v === 0 || v === 1 ? String(v) : v === 'Z' ? 'Z' : STEP_X)).join(''), cls: 'bits' + (known ? '' : vs.every(v => v === 'Z') ? ' sz' : ' sx') };
    }
    const s = colShow(col, vals, kind === 'in');
    return /\bv[xz]\b/.test(s.cls) ? { text: s.text === 'Z' ? 'Z' : STEP_X, cls: 'num ' + (s.text === 'Z' ? 'sz' : 'sx') } : s;
  }
  // 「D=5，LD=1，CLK=↑」: the switches of step k, for the fail message
  function stepInsText(level, k) {
    const t = (level.tests || [])[k] || {};
    return truthCols(level).ins.map(c => c.name + '=' + stepShow(level, c, t.inputs, 'in', k).text);
  }
  // The message of a failing step. Levels without groups, 按位, and a circuit that cannot run (two outputs on one
  // net): the engine's message as it is (「第 3 步：Q 应为 1，实际是 0」). 按数 on a level with groups: the same
  // sentence, one a wrong column, with the group's name and its values as the table shows them:
  // 「第 3 步：Q 应为 5，实际是 ?（未知）」 (a group with an unknown lamp is unknown; all lamps open: 悬空).
  function stepFailDetail(lvl, row) { return stepWrong(lvl, row) + stepWhy(lvl, row); }
  // Why a step that fails ends unknown, in words the player knows: 「。E 变成 0 的那一瞬间，圈里的信号乱了，停不下来，值没
  // 存住。」 A selector of AND, OR and NOT whose output goes back to its input is what one tries first in seq-2: right by
  // every truth table, and yet the value is lost as E changes. The card said only 「实际是 ?（未知）」, the status line
  // 「电路在振荡」 while nothing moved (desktop play test). Without a note of the engine for this step: nothing.
  function stepWhy(lvl, row) {
    const st = row && row.state, notes = (st && st.notes) || [];
    const lost = row && row.expected && Object.keys(row.expected).some(o => row.expected[o] != null && (row.actual || {})[o] === 'X');
    if (!lost || !notes.length) return '';
    const at = notes.findIndex(n => n.kind === 'osc');
    if (at < 0) return tx('run.why', { why: (st.warnings || [])[0] || '' });
    const k = row.step || 0, now = ((lvl.tests || [])[k] || {}).inputs || {}, was = k ? ((lvl.tests || [])[k - 1] || {}).inputs || {} : null;
    const ch = was ? (lvl.inputs || []).filter(n => (now[n] ? 1 : 0) !== (was[n] ? 1 : 0)) : [];
    const when = !ch.length ? tx('run.why.on') : ch.length === 1 ? tx('run.why.one', { name: ch[0], v: now[ch[0]] ? 1 : 0 }) : tx('run.why.many', { list: txList(ch) });
    return tx('run.why', { why: tx('run.why.osc', { when }) });
  }
  function stepWrong(lvl, row) {
    const base = (row && (row.message || (row.sim && row.sim.message))) || tx('ui.run.mismatch');
    const C = truthCols(lvl);
    if (!C.grouped || TRUTH_BITS || !row || !row.message || !row.expected || (row.sim && row.sim.ok === false)) return base;
    const exp = row.expected, act = row.actual || {}, list = [];
    const one = v => (v === 0 || v === 1 ? String(v) : v === undefined ? tx('run.step.none') : tx('run.step.x'));
    const said = (pin, want, got) => list.push(got === 'Z' ? tx('run.stepOpen', { pin: pin, exp: want }) : tx('run.stepPin', { pin: pin, exp: want, act: got }));
    C.outs.forEach(c => {
      const bad = c.bits.filter(b => exp[b] != null && act[b] !== exp[b]);
      if (!bad.length) return;
      const open = c.group ? c.bits.filter(b => act[b] === 'Z') : [];
      if (open.length && open.length < c.bits.length) {
        // a lamp of the group has no wire: that lamp is named (「Q0 应为 1，实际悬空」). 「Q 应为 5，实际是 ?」 read as if
        // the register had not stored
        open.forEach(o => said(o, exp[o], 'Z'));
      } else if (c.group && colNum(c, exp) != null) {
        said(c.name, colShow(c, exp).text, colNum(c, act) != null ? colShow(c, act).text : open.length ? 'Z' : tx('run.step.x'));
      } else bad.forEach(o => said(o, exp[o], act[o] === 'Z' ? 'Z' : one(act[o])));
    });
    return list.length ? tx('run.step', { k: row.step != null ? row.step : 0, list: list.join(tx('list.semi')) }) : base;
  }
  // Each step output shares a narrow column. Keep the pair aligned to the
  // two values, with the full words in the legend and accessible names.
  function stepHeaders() {
    const step = tx('ui.steps.col'), want = tx('ui.truth.want'), got = tx('ui.truth.got');
    const short = want.length > 2 || got.length > 2;
    const same = want[0] === got[0];
    const label = (full, text) => full === text ? { text } : { text, title: full, 'aria-label': full };
    return {
      step: label(step, step.length > 1 ? '#' : step),
      want: label(want, short ? (same ? '①' : want[0]) : want),
      got: label(got, short ? (same ? '②' : got[0]) : got)
    };
  }
  // the heading note, the legend and the tip of the 步骤表 (buildInfoPanel)
  function stepsHead(level) {
    const labels = stepHeaders();
    const item = (sym, key) => h('span', { class: 'st-key' }, h('b', { text: sym }), ' ' + tx(key));
    return {
      title: tx('ui.steps.title'),
      note: tx('ui.steps.count', { n: (level.tests || []).length }),
      tip: tx('ui.steps.tip'),
      legend: h('p', { class: 'st-legend', testid: 'steps-legend' }, labels.want.title ? item(labels.want.text, 'ui.truth.want') : null,
        labels.got.title ? item(labels.got.text, 'ui.truth.got') : null,
        item(STEP_X, 'ui.steps.legend.x'), item(STEP_NONE, 'ui.steps.legend.none'),
        (level.clocks || []).length ? item(STEP_RISE, 'ui.steps.legend.rise') : null),
    };
  }
  // the table (buildTruthTable on a sequence level). R.rows / R.rowAt as there; a row has cells = [{ col, e, a }]
  function stepsBuildTable(level) {
    const R = S.ref, labels = stepHeaders();
    // v1.8: on a bus board a step is a whole beat (no column for the clock) and has a name (「MOV R0,#6」)
    const C = truthCols(level), ins = isBus(level) ? C.ins.filter(c => !(level.clocks || []).includes(c.name)) : C.ins, outs = C.outs;
    const tests = level.tests || [], said = tests.some(t => t.say);
    const tbl = h('table', { class: 'tt tt-steps' + (said ? ' tt-said' : '') + (C.grouped ? ' tt-num' + (TRUTH_BITS ? ' tt-bits' : '') : '') });
    tbl.appendChild(h('colgroup', null, h('col', { class: 'c-sn' }), said ? h('col', { class: 'c-say' }) : null, ins.map(() => h('col')), outs.map(() => h('col', { class: said || ins.length + outs.length > 5 ? 'c-out' : '' })), h('col', { class: 'c-mk' })));
    const name = c => (c.group && TRUTH_BITS && c.bits.length > 1 ? c.bits[0] + '…' + c.bits[c.bits.length - 1] : c.name);
    const head = (c, cls) => h('th', Object.assign({ class: cls, text: name(c) }, c.group ? { title: c.bits.join(' ') } : null));
    const thead = h('thead');
    thead.appendChild(h('tr', null,
      h('th', Object.assign({ class: 'st-n', rowspan: 2 }, labels.step)),
      said ? h('th', { class: 'st-say', rowspan: 2, text: tx('ui.codes.does') }) : null,
      h('th', { class: 'grp', colspan: ins.length, text: tx('ui.truth.in') }),
      outs.map((c, j) => head(c, 'grp out ' + (j === 0 ? 'sep' : 'pair'))),
      h('th', { class: 'grp', rowspan: 2 })));
    // under the name of every output its two halves: one 「期望 实际」 over all the outputs read as if Q were the expected
    // and QN the actual value (v1.5 play test)
    thead.appendChild(h('tr', null,
      ins.map(c => head(c, 'in' + ((level.clocks || []).includes(c.name) ? ' clk' : ''))),
      outs.map((c, j) => h('th', { class: 'st-ea ' + (j === 0 ? 'sep' : 'pair') }, h('span', Object.assign({ class: 'e' }, labels.want)), h('span', Object.assign({ class: 'a' }, labels.got))))));
    tbl.appendChild(thead);
    const tb = h('tbody');
    R.rows = []; R.rowAt = {}; R.rest = null;
    tests.forEach((t, i) => {
      const cells = [];
      const tr = h('tr', { testid: 'truth-row-' + i, tabindex: i ? '-1' : '0', title: tx('ui.steps.tip') },
        h('td', { class: 'st-n', text: String(stepNo(level, i)) }),
        said ? h('td', { class: 'st-say', text: t.say || '' }) : null,
        ins.map(c => { const s = stepShow(level, c, t.inputs, 'in', i); return h('td', { class: 'st-in ' + s.cls, text: s.text }); }),
        outs.map((c, j) => {
          const s = stepShow(level, c, t.expected, 'exp', i);
          const e = h('span', { class: 'e ' + s.cls, text: s.text }), a = h('span', { class: 'a', text: '·' });
          cells.push({ col: c, e, a });
          return h('td', { class: 'st-out ' + (j === 0 ? 'sep' : 'pair') }, h('div', { class: 'st-ea' }, e, a));
        }),
        h('td', { class: 'mark', text: '' }));
      tr.addEventListener('click', () => setInputsFromRow(i));
      // the table is one stop of the Tab key (a table of 32 rows used to be 32); ↑ ↓ Home End go from row to row
      tr.addEventListener('focus', () => R.rows.forEach(r => r.tr.setAttribute('tabindex', r.i === i ? '0' : '-1')));
      tr.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setInputsFromRow(i); return; }
        const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: tests.length - 1 }[e.key];
        if (to == null || e.ctrlKey || e.metaKey || e.altKey) return;
        e.preventDefault();
        if (R.rowAt[to]) R.rowAt[to].tr.focus();
      });
      const row = { i, tr, cells, mark: tr.lastChild };
      R.rows.push(row); R.rowAt[i] = row;
      tb.appendChild(tr);
    });
    tbl.appendChild(tb);
    return tbl;
  }
  // the step the board shows, or null: set by seqShowStep and by a run (stepsMark). It holds only while the live board
  // (S.seq) is still in the state of that step: a switch, a clock button, an edit or 重新上电 gives the board another
  // state, and no row is current.
  function stepsCurrent() {
    const c = S.stepAt, q = S.seq;
    return c && c.lvl === S.level && q && q.level === S.level && q.token === S.levelToken && c.state && c.state === q.st ? c : null;
  }
  // step k is on the board, in `state`; actual = the outputs of the steps 0 … k (a click), or null (a run: its marks have them)
  function stepsMark(k, state, actual) { S.stepAt = { lvl: S.level, k: k, state: state, actual: actual || null }; }
  // renderTruth on a sequence level: the marks of a run, the current row, and the 实际 halves. After a click on row
  // k the rows 0 … k show what the replay gave (not judged: no red, no marks); the rows of a run show the run's.
  function stepsRender() {
    const R = S.ref, lvl = S.level;
    if (!R.rows || !lvl) return;
    const cur = stepsCurrent();
    R.rows.forEach(row => {
      const i = row.i, mk = S.runMarks[i], live = !!cur && cur.k === i;
      row.tr.classList.toggle('live', live);
      row.tr.classList.toggle('pass', !!(mk && mk.passed && !mk.running));
      row.tr.classList.toggle('fail', !!(mk && mk.passed === false));
      row.tr.classList.toggle('running', !!(mk && mk.running));
      let vals = null;
      if (mk && mk.actual) vals = mk.actual;
      else if (cur && cur.actual && i <= cur.k) vals = cur.actual[i];
      else if (live && S.sim) vals = S.sim.outputs || {};
      row.tr.classList.toggle('seen', !!vals);
      const exp = (lvl.tests[i] || {}).expected || {};
      row.cells.forEach(cell => {
        const s = vals ? stepShow(lvl, cell.col, vals, 'act', i) : { text: '·', cls: '' };
        cell.a.textContent = s.text;
        cell.a.className = 'a ' + s.cls + (vals && mk && mk.actual && cell.col.bits.some(b => exp[b] != null && vals[b] !== exp[b]) ? ' bad' : '');
      });
      row.mark.textContent = mk ? (mk.running ? '▸' : mk.passed ? '✓' : '✗') : '';
    });
    renderStepChip();
  }
  // ‹ 第 25 步 › at the lower right of the board (v1.5 play test): while the board stands on a step of the 步骤表 (a run
  // stopped there, or a row was clicked), ‹ and › replay the step before and after it, so two steps can be compared
  // without leaving the board (on a phone the table is on another tab), and the number brings the row into view.
  // A switch, the clock, an edit or 重新上电 gives the board another state: the chip goes (stepsCurrent).
  function buildStepChip() {
    const go = d => () => { const cur = stepsCurrent(); if (cur && seqShowStep(cur.k + d)) stepRowIntoView(cur.k + d, false); };
    const b = (d, id, key, ch) => h('button', { class: 'st-go', testid: 'step-' + id, 'aria-label': tx(key), title: tx(key), text: ch, onclick: go(d) });
    const R = S.ref;
    R.stepAt = h('button', { class: 'st-at', testid: 'step-at', title: tx('ui.steps.goRow'), onclick: () => { const cur = stepsCurrent(); if (cur) { Sound.play('click'); stepRowIntoView(cur.k, true); } } });
    R.stepPrev = b(-1, 'prev', 'ui.steps.prev', '‹'); R.stepNext = b(1, 'next', 'ui.steps.next', '›');
    R.stepChip = h('div', { class: 'chip step-chip', testid: 'step-chip', role: 'group', hidden: true }, R.stepPrev, R.stepAt, R.stepNext);
    return R.stepChip;
  }
  function renderStepChip() {
    const R = S.ref, c = R.stepChip; if (!c) return;
    const cur = S.running || (R.runChip && !R.runChip.hidden) ? null : stepsCurrent();
    c.hidden = !cur;
    if (!cur) return;
    const mk = S.runMarks[cur.k], n = ((S.level && S.level.tests) || []).length;
    c.classList.toggle('bad', !!(mk && mk.passed === false));
    R.stepAt.textContent = tx('ui.steps.at', { k: stepNo(S.level, cur.k) });
    R.stepPrev.disabled = cur.k <= 0;
    R.stepNext.disabled = cur.k >= n - 1;
  }
  // row k of the 步骤表 in the middle of its panel. open: bring the 任务 tab up for it (a phone, the split layout)
  function stepRowIntoView(k, open) {
    if (open) showTabFor('truth');
    const R = S.ref, tr = R.rowAt && R.rowAt[k] && R.rowAt[k].tr;
    if (!tr || !tr.offsetParent || !tr.scrollIntoView) return;
    try { if (open || rowOutOfView(tr)) tr.scrollIntoView({ block: open ? 'center' : 'nearest' }); } catch (e) { /* ignore */ }
  }
  // Browsers stop balancing long paragraphs after a few lines. Keep the last
  // three characters of CJK prose together without changing the underlying text.
  function keepTail(text) {
    const chars = Array.from(text), end = chars.length;
    let start = end, count = 0;
    while (start > 0 && count < 3) {
      if (!ROW_SKIP.test(chars[--start])) count++;
    }
    const tail = chars.slice(start).join('');
    if (!start || end - start > 10 || !/[\u3040-\u30ff\u3400-\u9fff]/.test(tail)) return [text];
    return [chars.slice(0, start).join(''), h('span', { class: 'prose-tail', text: tail })];
  }
  function buildInfoPanel(level) {
    const R = S.ref;
    const who = charByClient(level);
    // v1.5 story slots: while neither the client nor the brief of a level is written, the panel begins with the goal.
    // With one of the two written the block is there: no client line without a client (not the default label), the
    // goal in the place of a missing brief
    const brief = !level.client && !level.brief ? null : h('div', { class: 'brief' },
      h('div', { class: 'face', html: clientFace(level) }),
      h('div', null,
        level.client ? h('div', { class: 'who' }, h('b', { text: level.client }), who && who.c.title ? who.c.title : '') : null,
        h('p', null, keepTail(level.brief || level.goal || ''))));
    const goal = h('div', { class: 'goal' }, h('div', { class: 'lbl', text: tx('ui.info.goal') }), h('div', { class: 'txt', text: isAnalog(level) ? UA.nb(level.goal) : level.goal || '' }));
    // v1.6: an analog level: the goal, two short star lines, the 打印纸 (the client and the brief once they are written)
    const infoPanel = (cls, ...kids) => (R.info = h('section', { class: 'panel p-info', 'aria-label': tx('ui.tab.info') },
      h('div', { class: 'panel-h' }, h('span', { class: 'pad amber' }), tx('ui.tab.info'), h('span', { class: 'grow' }), h('span', { class: 'sub', text: tierById(level.tier).era || '' })),
      h('div', { class: 'scroll' + cls }, kids)));
    if (isAnalog(level)) return infoPanel(' analog', level.client || level.brief ? brief : null, goal, UA.goalLines(), R.truth = UA.sheet());

    if (isStage(level)) return infoPanel(' stage', brief, goal, UST.starGoals(level), R.truth = h('div', { class: 'truth stage-sheet' }));

    if (UP.walks(level)) return infoPanel(' bus', brief, goal, R.truth = UP.sheet(level), starLines(level));   // v1.8: tapes and the given program, no table

    // truth table (its rows and cells: buildTruthTable)
    R.ttExtra = null;
    const tbl = buildTruthTable(level);
    const modeSw = truthCols(level).grouped ? truthModeSwitch() : null;
    const seq = isSeq(level) ? stepsHead(level) : null;   // v1.5: the 步骤表 has its own words and a legend
    const truth = h('div', { class: 'truth' + (seq ? ' steps' : ''), testid: 'truth' },
      h('div', { class: 'sec-h' }, h('span', { class: 'pad' }), seq ? seq.title : tx('ui.truth.title'), h('span', { class: 'grow' }), modeSw, h('span', { class: 'note', text: seq ? seq.note : tx('ui.truth.rows', { n: (level.tests || []).length }) })),
      seq && !isBus(level) ? seq.legend : null,
      R.ttWrap = h('div', { class: 'tt-wrap' }, tbl),
      // visible on touch screens too (a title tooltip never shows there)
      h('p', { class: 'tt-tip', testid: 'truth-tip', html: icon('tap') + '<span>' + esc(seq ? seq.tip : tx('ui.truth.tip')) + '</span>' }));
    R.truth = truth;
    return infoPanel(isBus(level) ? ' bus' : '', brief, goal, isBus(level) ? UP.head(level) : null, truth, starLines(level));
  }
  // star goals
  function starLines(level) {
    const P = S.par || {};
    const sw = level.mode === 'switch';
    const g2 = sw ? (P.parts != null ? (P.parts === 0 ? tx('ui.goal.noParts') : tx('ui.goal.parts', { n: P.parts })) : tx('ui.goal.fewerParts')) : (P.cost != null ? tx('ui.goal.cost', { n: P.cost }) : tx('ui.goal.lowerCost'));
    const g3 = sw ? (P.staticRows != null ? (P.staticRows === 0 ? tx('ui.goal.noLeak') : tx('ui.goal.leak', { n: P.staticRows })) : tx('ui.goal.lessPower'))
      : (P.delay != null ? tx('ui.goal.delay', { n: P.delay }) : tx('ui.goal.shorterDelay'));
    return h('div', null,
      h('div', { class: 'sec-h' }, h('span', { class: 'pad amber' }), tx('ui.goal.title')),
      h('div', { class: 'stars-goal' },
        h('div', { class: 'row', html: starSvg(true) + '<span>' + esc(tx('ui.goal.pass')) + '</span>' }),
        h('div', { class: 'row', html: starSvg(true) + '<span>' + esc(g2) + '</span>' }),
        h('div', { class: 'row', html: starSvg(true) + '<span>' + esc(g3) + '</span>' })));
  }
  // What the chips cover at the top and the bottom of the canvas → the editor fits the board between them
  // (Editor.setInsets). The bottom figure does not follow the status line as it wraps and unwraps (the
  // board would jump with every warning): reserve two or three lines on narrow canvases. A phone
  // on its side has no room to give: the board keeps the whole height there, as before.
  function syncInsets() {
    const R = S.ref, wrap = R.canvasWrap;
    if (!S.ed || !wrap || !wrap.isConnected || !wrap.clientHeight) return;
    let top = 0, bottom = 0;
    const rail = !!(window.matchMedia && window.matchMedia('(max-height:500px) and (orientation:landscape)').matches);
    if (isAnalog(S.level)) ({ top, bottom } = UA.insets());   // v1.6: the goal has a place of its own above that board
    else if (!rail) {
      const g = R.goalChip, c = R.liveChip;
      const tight = R.boardBar && getComputedStyle(wrap).getPropertyValue('--board-tight');
      const gap = tight ? 2 : 6;
      const chip = () => { top = g.offsetTop + g.offsetHeight + gap; };
      if (g && g.parentNode === wrap && g.offsetParent) { g.classList.remove('one'); chip(); }
      if (c && R.chipRow && R.chipRow.offsetParent) {
        const cs = getComputedStyle(c);
        const line = parseFloat(cs.lineHeight) || 20;
        const box = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0) + (parseFloat(cs.borderTopWidth) || 0) + (parseFloat(cs.borderBottomWidth) || 0);
        // Bus values and the unconnected-pin warning each take a row (e.g. the clock in cpu-3).
        // Reserve both rows even after the warning clears, so that editing never moves a pin.
        const rows = wrap.clientWidth < 520 && (!tight || (isBus(S.level) && c.offsetParent)) ? (I18N.dense() || tight ? 2 : 3) : 1;
        bottom = (wrap.clientHeight - R.chipRow.offsetTop - R.chipRow.offsetHeight) + rows * line + box + gap;
      }
      // v1.5: at 360 × 640 the goal of seq-7 (three rows) lay on its first switches. Where the switches and lamps do not fit
      // between the chips, the goal keeps one row, with an ellipsis; the whole goal is on the 任务 tab
      // (alu-5 there: three rows of parts, and even that is not enough. Then room is kept for one row of the status line)
      if (top && layoutMode() === 'tabs' && edCall('ioFits', top, bottom) === false) {
        g.classList.add('one'); chip();
        if (!tight && edCall('ioFits', top, bottom) === false && wrap.clientWidth < 520) bottom -= parseFloat(getComputedStyle(c).lineHeight) || 20;
      }
    }
    // side: other panels stand beside the board (the split and the wide layout), so a short canvas there is short
    // because of the window's height, not because it is a phone (the editor's close-up rule; f5 INT-1, repair NP-1)
    edCall('setInsets', { top: top, bottom: bottom, side: !rail && layoutMode() !== 'tabs' });
  }

  function syncChipHeight() {
    const R = S.ref, wrap = R.canvasWrap, row = R.chipRow;
    if (!wrap || !row || !row.offsetHeight) return;
    const height = row.offsetHeight + 'px';
    if (height === wrap.style.getPropertyValue('--chip-h')) return;
    wrap.style.setProperty('--chip-h', height);
    // A second status line shifts the strip up, sometimes onto a pin. Recheck
    // while the strip is on the board, but keep it still once docked in the title.
    const f = R.fail;
    if (f && !f.hidden && f._compact && f.parentNode === wrap && !isStage(S.level)) placeFail();
  }

  // a device with a touch screen and no mouse or trackpad (a phone, a tablet): keyboard shortcuts are not named there
  function touchOnly() {
    try { return !!window.matchMedia && window.matchMedia('(hover: none) and (pointer: coarse)').matches && !window.matchMedia('(any-pointer: fine)').matches; } catch (e) { return false; }
  }
  function esc(s) { return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  function buildMainPanel(level) {
    const R = S.ref;
    const pal = h('div', { class: 'palette', role: 'toolbar', 'aria-label': tx('ui.palette.aria') });
    // the part that is new here: what the main level before this one unlocked (in a side level: what its home did)
    const prev = isSide(level) ? homeOf(level) : prevMain(level);
    // (v1.7: or what the level itself brings along, `fresh`: spi-1's capacitor, which no level has unlocked)
    const palette = level.palette || [];
    const earlier = isSide(level) ? [] : mainLevels().slice(0, mainLevels().indexOf(level));
    const fresh = level.fresh || (prev && palette.includes(prev.unlocks) ? prev.unlocks :
      palette.find(type => earlier.some(l => l.unlocks === type) && !earlier.some(l => (l.palette || []).includes(type))));
    if (!palette.length) pal.appendChild(h('div', { class: 'pal-empty', text: tx('ui.palette.empty') }));
    R.pal = {};
    palette.forEach(type => {
      const L2 = lib(type);
      const b = h('button', {
        class: 'pal-btn' + (type === fresh ? ' fresh' : ''), testid: 'palette-' + type,
        'aria-label': tx('ui.palette.place', { name: L2.name }),
        html: partIcon(type) + '<span class="s">' + esc(type === fresh ? tx('ui.palette.new', { part: L2.short || type }) : (L2.short || type)) + '</span>',
      });
      b.addEventListener('click', () => { if (PalDrag.eatClick(b) || PartTip.eatClick(b)) return; addPart(type); });
      PartTip.bindPalette(b, type);   // hover (mouse) / long-press (touch): part info instead of a title tooltip
      PalDrag.bind(b, type);          // press and drag: the part goes where it is dropped on the board
      R.pal[type] = b;
      pal.appendChild(b);
    });

    const host = h('div', { class: 'canvas-host', testid: 'canvas' });
    R.canvasHost = host;
    R.goalChip = isAnalog(level) ? UA.goalChip() : UST.goalChip(level);
    R.liveChip = h('div', { class: 'chip live-chip', 'aria-live': 'polite' });
    R.runChip = h('div', { class: 'chip run-chip', hidden: true });
    R.fail = h('div', { class: 'fail-msg', testid: 'fail-message', role: 'alert', hidden: true });
    // Wait for a click, not pointerdown: scrolling a long message must not move or dismiss it.
    R.fail.addEventListener('click', e => {
      if (!e.target.closest('button') && !R.fail.classList.contains('scrolls')) setFailCompact(true);
    });
    // the status line and the run badge share one row at the bottom: they can never cover each other
    R.chipRow = h('div', { class: 'chip-row' }, R.liveChip, R.runChip, isSeq(level) ? buildStepChip() : null);
    const wrap = h('div', { class: 'canvas-wrap' }, host, R.goalChip, R.chipRow, R.fail);
    R.canvasWrap = wrap;
    // the board is fitted between the 目标 chip and the status line: measured again whenever the canvas
    // area changes (the 零件栏 wrapped to another row, a tab was shown, the window was resized)
    if (typeof ResizeObserver !== 'undefined') {
      const ro = new ResizeObserver(() => {
        if (S.ref.canvasWrap !== wrap) { ro.disconnect(); return; }
        syncInsets();
        if (!isAnalog(level)) UST.fitGoal(R.goalChip);
        if (isStage(level)) placeFail();
      });
      ro.observe(wrap); ro.observe(R.goalChip);
      // the fail card sits above the status line, however many lines that takes (style.css .fail-msg)
      const rc = new ResizeObserver(() => { if (S.ref.canvasWrap !== wrap) { rc.disconnect(); return; } syncChipHeight(); });
      rc.observe(R.chipRow);
    }
    // v1.1 f6 G1: the press that reaches the board folds the fail card; after a pan or zoom its buttons are placed again
    host.addEventListener('pointerdown', failBoardPress, true);
    host.addEventListener('pointerup', () => { const f = S.ref.fail; if (f && !f.hidden && f._compact) placeFail(); });
    PartTip.bindCanvas(host);

    R.del = h('button', { class: 'btn', testid: 'delete', 'aria-label': tx('ui.tool.deleteAria'), title: tx('ui.tool.deleteTitle'), html: icon('trash') + '<span class="lbl">' + esc(tx('ui.tool.delete')) + '</span>', onclick: onDelete });
    const clearLabel = tx(isStage(level) ? 'stage.again' : 'ui.tool.clear');
    R.clear = h('button', { class: 'btn', testid: 'clear', 'aria-label': isStage(level) ? clearLabel : tx('ui.tool.clearAria'), title: tx(isStage(level) ? 'stage.againTitle' : 'ui.tool.clearTitle'), html: icon('eraser') + '<span class="lbl">' + esc(clearLabel) + '</span>', onclick: onClear });
    R.fit = h('button', { class: 'btn', 'aria-label': tx('ui.tool.fitAria'), title: tx('ui.tool.fitTitle'), html: icon('fit') + '<span class="lbl">' + esc(tx('ui.tool.fit')) + '</span>', onclick: () => { Sound.play('click'); edCall('fit'); } });
    R.hint = h('button', { class: 'btn btn-amber hint', testid: 'hint', 'aria-label': tx('ui.tool.hint'), title: tx('ui.tool.hintTitle'), 'aria-expanded': 'false', onclick: onHint });
    R.run = h('button', { class: 'btn btn-primary run', testid: 'run', 'aria-label': tx('ui.tool.run'), title: tx(touchOnly() ? 'ui.tool.run' : 'ui.tool.runTitleKey'), html: icon('play') + '<span class="lbl">' + esc(tx('ui.tool.run')) + '</span>', onclick: () => { doRun(); } });
    updateHintBtn();
    // v1.5 (E5): 「重新上电」 stands next to 运行测试, on sequence levels only
    R.repower = isSeq(level) && !UP.walks(level) ? h('button', { class: 'btn repower', testid: 'repower', 'aria-label': tx('ui.tool.repower'), title: tx('ui.tool.repowerTitle'), html: icon('power') + '<span class="lbl">' + esc(tx('ui.tool.repower')) + '</span>', onclick: onRepower }) : null;
    if (isStage(level)) {   // no part to delete, no view to fit: 撤销 and 重做 stand there
      R.del = h('button', { class: 'btn', testid: 'undo', 'aria-label': tx('ui.undo'), title: tx('ui.undo'), html: icon('undo') + '<span class="lbl">' + esc(tx('ui.undo')) + '</span>', onclick: () => histGo(true) });
      R.fit = h('button', { class: 'btn', testid: 'redo', 'aria-label': tx('ui.tool.redo'), title: tx('ui.tool.redo'), html: icon('redo') + '<span class="lbl">' + esc(tx('ui.tool.redo')) + '</span>', onclick: () => histGo(false) });
    }
    // The compact toolbar uses these controls as the bounds of the temporary undo offer.
    R.toolGroup = h('div', { class: 'tool-group' }, isStage(level) ? R.fit : R.clear,
      isStage(level) ? R.clear : R.fit, h('span', { class: 'grow' }), R.hint);
    const tb = h('div', { class: 'toolbar' + (R.repower ? ' has-repower' : '') }, R.del, R.toolGroup, R.repower, R.run);

    // v1.6: on an analog level the value strip and the scan bar stand under the board, all in one column
    // v1.8: on a bus board the twelve switches (cpu-2) or the bar that walks the machine (cpu-4)
    const under = isBus(level) ? UP.under(level) : null;
    const mid = isAnalog(level) ? h('div', { class: 'an-mid' }, wrap, UA.tools()) : under ? h('div', { class: 'pg-mid' }, wrap, under) : wrap;
    const panel = h('section', { class: 'panel p-main', 'aria-label': tx('ui.tab.main') }, pal, mid, tb);
    // Apply the typed circuit before the editor takes a drag snapshot or a
    // program card reads its list. Keyboard activation can skip pointerdown.
    panel.addEventListener('pointerdown', commitPendingNetlist, true);
    panel.addEventListener('click', commitPendingNetlist, true);
    R.main = panel;
    return panel;
  }

  function buildNetPanel(level) {
    const R = S.ref;
    R.nlHead = h('pre', { class: 'nl-pre head', 'aria-label': tx('ui.net.headAria') });
    R.nlFoot = h('pre', { class: 'nl-pre foot', 'aria-label': tx('ui.net.footAria') });
    R.nlLines = h('div', { class: 'lines' });
    const gutter = h('div', { class: 'nl-gutter', 'aria-hidden': 'true' }, R.nlLines);
    const ta = h('textarea', {
      class: 'nl-input', testid: 'netlist-input', spellcheck: 'false', autocapitalize: 'off', autocomplete: 'off',
      autocorrect: 'off', wrap: 'off', 'aria-label': tx('ui.net.bodyAria'),
    });
    R.nlInput = ta;
    ta.addEventListener('input', onNetlistInput);
    ta.addEventListener('focus', () => { S.nl.focused = true; });
    ta.addEventListener('blur', () => {
      S.nl.focused = false;
      if (S.nl.timer) commitPendingNetlist();
      else if (!S.nl.dirty && S.level) refreshNetlist(true);
    });
    ta.addEventListener('scroll', () => { R.nlLines.style.transform = 'translateY(' + (-ta.scrollTop) + 'px)'; });
    // Tab is not captured here: Tab and Shift+Tab always leave the box (the parser takes any white space, so a
    // space does the same job as a tab character)
    R.nlStatus = h('div', { class: 'nl-status', testid: 'netlist-status', role: 'status', 'aria-live': 'polite' });
    // The button stays under the pointer when leaving the field expands the
    // error list. On short phones both controls share a single bottom row.
    const footer = isAnalog(level) ? h('div', { class: 'nl-export' }, R.nlStatus,
      h('div', { class: 'nl-copy' }, h('button', { class: 'btn btn-ghost btn-sm', testid: 'copy-deck',
        html: icon('copy') + '<span>' + esc(tx('ui.net.copyAll')) + '</span>', onclick: copyDeck }))) : R.nlStatus;
    R.hintCard = h('div', { class: 'hint-card', testid: 'hint-card', hidden: true });
    const panel = h('section', { class: 'panel p-net', testid: 'netlist', 'aria-label': tx('ui.net.title') },
      h('div', { class: 'panel-h' }, h('span', { class: 'net-name', text: isStage(level) ? tx(stageKey(level, 'title.net')) : tx('ui.net.title') }), h('span', { class: 'sub', text: tx(isStage(level) ? 'stage.live' : isAnalog(level) ? 'ui.net.analog' : level.mode === 'switch' ? 'ui.net.switch' : 'ui.net.gate') }),
        isStage(level) ? null : h('button', { class: 'btn btn-ghost btn-sm nl-help', html: icon('help') + '<span>' + esc(tx('ui.net.syntax')) + '</span>', 'aria-label': tx('ui.net.syntaxAria'), onclick: () => { Sound.play('click'); openManual('spice'); } })),
      h('div', { class: 'nl' }, R.nlHead, h('div', { class: 'nl-code' }, gutter, ta), R.nlFoot, footer), R.hintCard);
    R.net = panel;
    return panel;
  }

  // tabs
  // Which level layout is active: 'wide' (three columns), 'split' (canvas + 任务/网表/提示 side column) or
  // 'tabs' (one column, 任务/电路/网表/提示). style.css decides with media queries; we read the result from the
  // tab bar's computed style so the two can never disagree.
  function layoutMode() {
    const R = S.ref;
    const main = R.tabs && R.tabs.main;
    if (!main || !main.isConnected) {
      const w = window.innerWidth, ht = window.innerHeight;
      if (w < 820 || ht <= 500 || (w < 1200 && ht >= w)) return 'tabs';
      return w < 1200 ? 'split' : 'wide';
    }
    if (getComputedStyle(main.parentNode).display === 'none') return 'wide';
    return getComputedStyle(main).display === 'none' ? 'split' : 'tabs';
  }
  function isPhone() { return layoutMode() === 'tabs'; }
  function setTab(t) {
    if (t !== 'net') commitPendingNetlist();
    if (t !== 'main' && isPhone() && S.ref.fail.parentNode !== S.ref.canvasWrap) S.ref.canvasWrap.appendChild(S.ref.fail);
    UST.closeGoal(S.ref.goalChip);
    if (t === 'info' || t === 'net' || t === 'hint') S.side = t;
    S.tab = t;
    updateTabs();
    const dot = S.ref.tabs && S.ref.tabs[t];
    // the red dot on 任务 (a run failed while another tab was up) leads to the row that failed, not to the top of the
    // table: on a phone row 25 of seq-7 lay 320 px below the screen (v1.5 play test)
    if (dot && dot.classList.contains('alert')) {
      dot.classList.remove('alert');
      const k = t === 'info' ? Object.keys(S.runMarks || {}).find(i => S.runMarks[i] && S.runMarks[i].passed === false) : null;
      const row = k != null && S.ref.rowAt && S.ref.rowAt[k];
      if (row && rowOutOfView(row.tr)) { try { row.tr.scrollIntoView({ block: 'center' }); } catch (e) { /* ignore */ } }
    }
    requestAnimationFrame(() => {
      edCall('resize');
      placeTutorial();
      if (S.ref.fail && !S.ref.fail.hidden && S.ref.fail.offsetParent) placeFail();
    });
  }
  function updateTabs() {
    const R = S.ref;
    if (!R.root) return;
    R.root.setAttribute('data-tab', S.tab);
    R.root.setAttribute('data-side', S.side);
    const mode = layoutMode(), wide = mode === 'wide', showHint = S.side === 'hint';
    // Only move the level's own alert when crossing the tabs/split breakpoint.
    if (S.saveAlert && R.root.contains(S.saveAlert) && (S.saveAlert.parentNode === R.root) !== (mode === 'tabs')) placeSaveAlert();
    if (R.boardBar) {
      const split = mode === 'split', container = split ? R.boardBar : R.canvasWrap;
      if (R.goalChip.parentNode !== container) {
        R.goalChip.classList.remove('one');
        container.insertBefore(R.goalChip, split ? R.tabs.main.parentNode : R.chipRow);
      }
    }
    const active = wide ? (showHint ? 'hint' : 'net') : mode === 'tabs' ? S.tab : S.side;
    for (const t in R.tabs) R.tabs[t].setAttribute('aria-selected', String(t === active));
    if (active !== 'hint') {
      const fresh = R.hintCard.querySelector('li.new');
      if (fresh) fresh.classList.remove('new');
    }
    R.hintDock.sync(wide, showHint);
    if (showHint && !R.hintCard.firstChild) {
      renderHintCard(false);
      scrollHintCard(R.hintCard.querySelector('li.answer'));
    }
    updateHintBtn();
  }
  // the panel (tab) a tutorial target lives in
  // (v1.6: an analog level has its sheet a second time under the board on a phone)
  function tabForTarget(target) { return target === 'netlist' ? 'net' : target === 'codes' || (target === 'truth' && !(isAnalog(S.level) && UA.sheetInMain())) ? 'info' : 'main'; }
  // is that panel on screen in the current layout?
  function tabShown(want) {
    if (want === 'net' && S.side === 'hint') return false;
    const mode = layoutMode();
    if (mode === 'wide') return true;
    if (mode === 'tabs') return S.tab === want;
    return want === 'main' || S.side === want;
  }
  function showTabFor(target) {
    if (target === 'netlist' && S.side === 'hint') setTab('net');
    // make sure a tutorial target / failing truth table is actually on screen on small layouts
    const mode = layoutMode();
    if (mode === 'wide') return;
    const want = tabForTarget(target);
    if (mode === 'tabs') { if (S.tab !== want) setTab(want); }
    else if (want !== 'main' && S.side !== want) setTab(want);
  }

  // ------------------------------------------------------------------ editor events & live sim
  function onEditorEvent(type, p) {
    if (!S.level) return;
    p = p || {};
    switch (type) {
      case 'change': {
        PartTip.hide();
        const before = S.circuit; // the player circuit before this edit
        const wasOk = !(S.sim && S.sim.ok === false);
        const guide = p.reason === 'delete' || p.reason === 'wire' ? tutCheckpoint() : null;
        const merge = p.reason === 'value' ? UA.valueGesture() : p.reason === 'move' ? 'move' : null;
        onCircuitChanged({ edit: true, merge,
          guide: p.reason === 'clear' ? tutCheckpoint(true) : null });
        if (p.reason === 'delete' && before) offerDeleteUndo(before, guide);
        else if (p.reason === 'wire' && p.id && wasOk && S.sim && S.sim.ok === false) offerWireUndo(p.id, guide);
        break;
      }
      case 'toggleInput': toggleInput(p.name); break;
      case 'pressInput': pressInput(p.name, !!p.down, p.by); break;
      case 'select': S.selection = p && p.id ? p : null; updateDeleteBtn(); PartTip.onSelect(S.selection); if (isAnalog(S.level)) UA.render(); break;
      case 'hover': PartTip.onHover(p && p.id ? p : null); break;
      case 'placed': handlePlaced(p); break;
      case 'wired': Sound.play('wire'); PartTip.quiet(); tutEvent('wired', p); break;
      case 'invalid': S.invalidCount++; Sound.play('error'); if (p.message) toast(p.message); break;
    }
  }
  // ---- 撤销 for deletions and 清空
  // The toast remembers WHAT was removed (parts and wires), not a snapshot of the old circuit: 撤销 puts
  // exactly those back into the circuit as it is by then, so parts and wires the player added in the
  // meantime stay. The offer is withdrawn (undoGuard) as soon as it could no longer be honoured cleanly:
  // the circuit was rewritten from the netlist, the restored parts would not fit under maxParts, a run
  // started, or a modal card (result, dialogue, manual) opened.
  const pinKey = e => e.comp + '.' + e.pin;
  const sameWire = (a, b) => (pinKey(a.a) === pinKey(b.a) && pinKey(a.b) === pinKey(b.b)) || (pinKey(a.a) === pinKey(b.b) && pinKey(a.b) === pinKey(b.a));
  function circuitDiff(before, now) {
    const comps = [], wires = [];
    (before.comps || []).forEach((c, i) => { if (!(now.comps || []).some(x => x.id === c.id)) comps.push({ at: i, comp: clone(c) }); });
    (before.wires || []).forEach((w, i) => { if (!(now.wires || []).some(x => x.id === w.id)) wires.push({ at: i, wire: clone(w) }); });
    return { comps, wires, playerIds: (before.comps || []).map(c => c.id) };
  }
  // do the footprints (body plus pins) of two parts overlap?
  function footOf(c) {
    let r = null;
    try { r = SPICE.partGeom(c.type, isBus(S.level)).rect; } catch (e) { r = null; }
    r = r || [-60, -40, 60, 40];
    return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]];
  }
  function footHit(a, b) {
    const p = footOf(a), q = footOf(b);
    return p[0] < q[2] && q[0] < p[2] && p[1] < q[3] && q[1] < p[3];
  }
  function restoreGone(lvl, gone, guide) {
    const cur = getCircuit();
    const rename = {};
    gone.comps.forEach(g => {
      const c = clone(g.comp);
      if (cur.comps.some(x => x.id === c.id)) { // the id was reused by a part placed after the deletion
        let id = null;
        try { id = SPICE.nextId(lvl, cur, c.type); } catch (e) { id = null; }
        for (let n = 1; !id || cur.comps.some(x => x.id === id); n++) id = c.id.replace(/\d+$/, '') + n;
        rename[c.id] = id; c.id = id;
      }
      // its old spot was taken meanwhile (auto-placement reuses a freed spot): it gets a free one, like a
      // new part, instead of landing exactly on top of the other part
      if (cur.comps.some(x => footHit(x, c))) {
        try { const p = SPICE.autoPlace(lvl, cur, c.type); if (p && isFinite(p.x) && isFinite(p.y)) { c.x = p.x; c.y = p.y; } } catch (e) { /* keep its spot */ }
      }
      cur.comps.splice(Math.min(g.at, cur.comps.length), 0, c);
    });
    const wasGone = e => gone.comps.some(g => g.comp.id === e.comp);
    const end = e => (wasGone(e) && rename[e.comp] ? { comp: rename[e.comp], pin: e.pin } : e); // a wire follows its renamed part
    const exists = e => gone.playerIds.indexOf(e.comp) < 0 || cur.comps.some(x => x.id === e.comp);
    gone.wires.forEach(g => {
      const w = clone(g.wire);
      w.a = end(w.a); w.b = end(w.b);
      if (!exists(w.a) || !exists(w.b)) return;            // its part is gone for good
      if (cur.wires.some(x => sameWire(x, w))) return;     // the player already drew it again
      if (cur.wires.some(x => x.id === w.id)) { let n = 1; while (cur.wires.some(x => x.id === 'w' + n)) n++; w.id = 'w' + n; }
      cur.wires.splice(Math.min(g.at, cur.wires.length), 0, w);
    });
    edCall('load', lvl, cur);
    onCircuitChanged({ guide });
  }
  // stay (清空, v1.5: a board has up to 41 wires by now): the offer has no time limit until the player changes the
  // board again; from that change on it has the usual 5 s (undoGuard)
  function offerUndo(msg, before, stay, guide) {
    const lvl = S.level;
    const gone = circuitDiff(before, S.circuit || emptyCircuit());
    if (!gone.comps.length && !gone.wires.length) return;
    const el = toast(msg, {
      action: tx('ui.undo'), toolbar: !stay, ms: stay ? Infinity : UNDO_MS,
      fn: () => { S.undo = null; if (S.level !== lvl || !S.ed || modalOpen()) return; restoreGone(lvl, gone, guide); },
    });
    S.undo = el ? { el, lvl, gone, stay: !!stay } : null;
  }
  const UNDO_MS = 5000;
  // v1.5 play test (phone): the wire that turned a sound board into a broken one (two outputs on one net: half the
  // board goes red) is selected, so it can be seen among thirty others and 删除 takes it away; 撤销 does it at once
  function offerWireUndo(id, guide) {
    const lvl = S.level;
    if (!edCall('selectWire', id)) return;
    const el = toast(tx('ui.toast.badWire'), {
      action: tx('ui.undo'), ms: 8000,
      fn: () => {
        S.undo = null;
        if (S.level !== lvl || !S.ed || modalOpen()) return;
        if (edCall('removeWire', id)) { tutRestore(guide); Sound.play('delete'); }
      },
    });
    S.undo = el ? { el, lvl, gone: { comps: [], wires: [] }, wire: id } : null;
  }
  // ---- v1.5: Ctrl+Z, Ctrl+Y (Ctrl+Shift+Z)
  // The boards the player had in this level since it was opened: 「撤销」 of a toast is gone after some seconds, and one
  // wrong Delete on a board of tier 5 takes 18 of its 41 wires with it (desktop play test). S.hist = { past, next }
  // holds the circuit and the step that was on screen before each edit. Arrow keys and letters in the 网表 that follow each other
  // closely count as one change (`key`). The memory of a sequence level goes on as after any other edit.
  const HIST_MAX = 120, HIST_MERGE_MS = 1000;
  function histEntry(circuit, text, guideOnly) { return { circuit: clone(circuit), guide: tutCheckpoint(), text, guideOnly }; }
  function histNote(was, key, guideOnly) {
    const H = S.hist; if (!H || !was) return;
    if (!guideOnly && JSON.stringify(was) === JSON.stringify(S.circuit)) return;
    const now = Date.now(), last = H.past[H.past.length - 1];
    const same = !!key && key === H.key && (typeof key === 'object' || now - H.at < HIST_MERGE_MS) && last &&
      (!last.guide || last.guide.i === (tutCheckpoint() || {}).i);
    H.key = key || null; H.at = now;
    H.next.length = 0;
    if (same) return;
    H.past.push(histEntry(was, key === 'net', guideOnly));
    if (H.past.length > HIST_MAX) H.past.shift();
  }
  // A textarea owns its Ctrl+Z. A native undo can group several edits. Reuse the matching
  // step only if the browser took us back through text edits to that exact board.
  function histMove(back, parsed) {
    const H = S.hist, from = back ? H.past : H.next, to = back ? H.next : H.past;
    let i = from.length - 1;
    if (parsed) {
      if (!S.tut && !H.finishedGuide) return null;
      const body = c => SPICE.toNetlist(S.level, c).body.trimEnd(), target = body(parsed);
      while (i >= 0 && from[i].text && body(from[i].circuit) !== target) i--;
      if (i < 0 || !from[i].text) return null;
    }
    if (i < 0) return null;
    const entry = from[i];
    to.push(histEntry(S.circuit || emptyCircuit(), entry.text, entry.guideOnly));
    from.length = i;
    H.key = null;
    return entry;
  }
  function histGo(back) {
    if (!S.hist || !S.level || !S.ed) return;
    flushNetlistEdit();
    const entry = histMove(back);
    if (!entry) { toast(tx(back ? 'ui.toast.noUndo' : 'ui.toast.noRedo')); return; }
    if (S.running) abortRun();
    withdrawUndo();
    edCall('load', S.level, entry.circuit);
    onCircuitChanged({ hist: true, guide: entry.guide });
    Sound.play('click');
  }
  function withdrawUndo() {
    const u = S.undo; S.undo = null;
    if (u && u.el === toastEl) dismissToast();
  }
  // after a circuit change: is the pending 撤销 still an honest offer?
  function undoGuard(opts) {
    const u = S.undo; if (!u) return;
    if (u.el !== toastEl) { S.undo = null; return; }       // the toast timed out or was replaced
    if (u.history) { withdrawUndo(); return; }  // a later edit has taken the top history slot
    const max = u.lvl.maxParts, n = ((S.circuit && S.circuit.comps) || []).length;
    if (!opts.edit || u.lvl !== S.level || (max != null && n + u.gone.comps.length > max)) { withdrawUndo(); return; }
    if (u.wire && !((S.circuit && S.circuit.wires) || []).some(w => w.id === u.wire)) { withdrawUndo(); return; }   // it is gone already
    if (u.stay) { u.stay = false; toastFor(UNDO_MS); }   // the first change after 清空: from now on the usual time
  }
  function offerDeleteUndo(before, guide) {
    Sound.play('delete');
    const now = S.circuit || emptyCircuit();
    const gone = (before.comps || []).filter(c => !(now.comps || []).some(x => x.id === c.id));
    offerUndo(gone.length ? tx('ui.toast.deleted', { list: txList(gone.map(c => c.id)) }) : tx('ui.toast.deletedWire'), before, false, guide);
  }
  function handlePlaced(p) {
    const now = Date.now();
    if (S.lastPlaced && S.lastPlaced.id === p.id && now - S.lastPlaced.t < 400) return; // UI + editor both report it
    S.lastPlaced = { id: p.id, t: now };
    Sound.play('place');
    tutEvent('placed', p);
  }
  // a click on a 零件栏 button (the editor finds a free spot), or a drop on the board at world point `at`
  function addPart(type, at) {
    if (!S.level || !S.ed) return;
    if (S.running) abortRun();
    const inv = S.invalidCount;
    at = at || tutSpot(type);
    const id = at ? edCall('addComponent', type, at) : edCall('addComponent', type);
    if (id) {
      handlePlaced({ type: type, id: id });
      onCircuitChanged({ edit: true });
      // small screens: the close-up view, so the new part's 引脚 are large enough to hit (the editor decides;
      // not while the tutorial points at things on the board, which the whole-board view keeps in sight)
      if (!S.tut) edCall('focusParts', id);
    } else if (S.invalidCount === inv) {
      Sound.play('error');
      toast(S.level.maxParts != null ? tx('ui.toast.maxParts', { n: S.level.maxParts }) : tx('ui.toast.noRoom'));
    }
  }
  function onDelete() {
    if (!S.ed) return;
    const inv = S.invalidCount;
    const ok = edCall('deleteSelection');
    if (ok) onCircuitChanged({ edit: true });
    else if (S.invalidCount === inv) { Sound.play('error'); toast(tx('ui.toast.selectFirst')); }
  }
  function onClear() {
    if (!S.ed) return;
    flushNetlistEdit();
    const before = getCircuit(), guide = tutCheckpoint(), stage = isStage(S.level);
    if (stage) edCall('clear');  // stages restore their starting work without emitting a change
    const empty = stage ? JSON.stringify(getCircuit()) === JSON.stringify(before) : !before.comps.length && !before.wires.length;
    if (empty && !(guide && guide.i)) { toast(tx(stage ? 'stage.start' : 'ui.toast.nothingToClear')); return; }
    if (stage || empty) {
      // The introductory pages can be several steps in before the first edit.
      onCircuitChanged({ edit: true, guide: tutCheckpoint(true), guideOnly: empty });
      Sound.play('delete');
      // Restart must leave the work surface free for the next tap, even on a short phone.
      // If the guide took us to the task tab, the toolbar is hidden: use the visible panel instead.
      const el = toast(tx(stage ? 'stage.restarted' : 'ui.toast.cleared'), {
        action: tx('ui.undo'), fn: () => histGo(true), toolbar: stage && S.ref.run.getClientRects().length > 0,
      });
      S.undo = el ? { el, history: true } : null;
      return;
    }
    edCall('clear');  // editor emits 'clear' synchronously, recording the old board and step together
    edCall('fit');
    offerUndo(tx('ui.toast.cleared'), before, true, guide);
  }
  function updateDeleteBtn() {
    const b = S.ref.del; if (!b || isStage(S.level)) return;
    b.style.opacity = S.selection ? '' : '.6';
  }

  function onCircuitChanged(opts) {
    opts = opts || {};
    if (!S.level) return;
    if (S.running) abortRun();
    S.runMarks = {};
    hideFail();
    const was = S.circuit;
    S.circuit = getCircuit();
    if (!opts.hist) histNote(was, opts.merge || (opts.fromNetlist ? 'net' : null), opts.guideOnly);
    simulateLive();
    if (!opts.fromNetlist) refreshNetlist();
    scheduleCircuitSave();
    if (!tutRestore(opts.guide)) tutSync();
    undoGuard(opts);
  }
  function simulateLive() {
    if (!S.level) return;
    if (isStage(S.level)) { S.sim = { ok: true, status: 'ok', outputs: {} }; return; }
    let sim = null;
    try { sim = isSeq(S.level) ? seqLive() : isAnalog(S.level) ? UA.live() : SPICE.simulate(S.level, S.circuit || emptyCircuit(), S.inputs); } catch (e) { warn('simulate failed', e); }
    S.sim = sim;
    edCall('setSimResult', sim);
    renderTruth();
    renderLiveChip();
    if (isBus(S.level)) UP.render();
    fx('setMood', sim && sim.status === 'short' ? 'tense' : 'calm');
  }
  function toggleInput(name) {
    if (isAnalog(S.level)) { UA.onSupply(name); return; }   // v1.6: a supply has no switch
    if (UP.walks(S.level)) { if (!S.running) UP.press(name); return; }   // v1.8: RST and the tape do what the bar under the board does
    const four = isBus(S.level) && !(name in S.inputs) ? (S.level.groups || []).find(g => g.name === name && g.bits.every(b => b in S.inputs)) : null;
    if (four && !S.running) {   // v1.8: four switches in one: the next number
      const n = four.bits.reduce((a, b) => a * 2 + (S.inputs[b] ? 1 : 0), 0) + 1;
      four.bits.forEach((b, i) => { S.inputs[b] = (n >> (four.bits.length - 1 - i)) & 1; });
      Sound.play('toggle'); simulateLive(); tutEvent('toggled', { name: name });
      return;
    }
    if (!S.level || S.running || !(name in S.inputs)) return;
    tutSwitchEdit();
    S.inputs[name] = S.inputs[name] ? 0 : 1;
    Sound.play('toggle');
    simulateLive();
    tutEvent('toggled', { name: name });
  }
  // ------------------------------------------------------------------ v1.5 (E5): the live board of a sequence level
  // CONTRACT §8 'The live board of a sequence level'. On a level with `sequence: true` the board has a memory:
  // S.seq = { level, token, sig, M, st } is the compiled circuit (SPICE.seq.compile) and its state now. Every
  // switch change and every press or release of a clock button is one SPICE.seq.step from that state; an edit
  // compiles again and goes on from the kept state (SPICE.seq.keep: part bits and net values); 「重新上电」 and
  // entering the level start from power-on (everything 「?」). Every other level never comes here.
  function isSeq(lvl) { return !!(lvl && lvl.sequence === true && SPICE.seq); }
  // what the engine's circuit is made of: parts (id, type) and wires (their two pins). Positions do not count.
  function seqSig(c) {
    c = c || {};
    return (c.comps || []).map(x => x.id + ':' + x.type).sort().join(',') + '|' +
      (c.wires || []).map(w => { const a = w.a.comp + '.' + w.a.pin, b = w.b.comp + '.' + w.b.pin; return a < b ? a + '>' + b : b + '>' + a; }).sort().join(',') + (c.data ? '|' + JSON.stringify(c.data) : '');
  }
  // the board's state brought up to S.circuit and S.inputs → the SimResult to draw (called by simulateLive only)
  function seqLive() {
    const lvl = S.level, circuit = S.circuit || emptyCircuit(), E = isBus(lvl) ? SPICE.bus : SPICE.seq;
    const sig = seqSig(circuit);
    if (UP.walks(lvl)) return UP.live(sig);   // v1.8: the machine of cpu-4 stands where its bar has walked to
    let q = S.seq;
    if (!q || q.level !== lvl || q.token !== S.levelToken) {
      const M = E.compile(lvl, circuit);                       // the level opens: power-on
      q = S.seq = { level: lvl, token: S.levelToken, sig: sig, M: M, st: E.powerOn(M, S.inputs) };
    } else if (q.sig !== sig) {
      const keep = E.keep(q.M, q.st);                          // an edit: on from what the board held
      const M = E.compile(lvl, circuit);
      q.st = E.powerOn(M, S.inputs, keep); q.M = M; q.sig = sig;
    } else if ((lvl.inputs || []).some(n => (q.st.inputs[n] ? 1 : 0) !== (S.inputs[n] ? 1 : 0))) {
      q.st = E.step(q.M, q.st, S.inputs);                      // a switch or a clock button
    }
    return E.view(q.M, q.st, { path: !!stepsCurrent() });   // v1.8: on a step of the table, a bus board shows the road of the numbers
  }
  // { M, state } of the live board (null on any other level): for the 步骤表 and the tests. Read only.
  function seqBoard() {
    if (!isSeq(S.level) || UP.walks(S.level)) return null;
    if (!S.seq || S.seq.level !== S.level || S.seq.token !== S.levelToken || S.seq.sig !== seqSig(S.circuit)) { try { seqLive(); } catch (e) { warn('seq failed', e); return null; } }
    return { M: S.seq.M, state: S.seq.st };
  }
  // The board takes over `state` (a SPICE.seq state of the circuit that is on the board: LevelResult.rows[k].state
  // of a run on it, or SPICE.seq.replay): the switches go to state.inputs, lamps and wires show it, and the next
  // click steps on from it. quiet = only take it over, the caller draws (a run that shows row.sim itself).
  // → false when this is no sequence level or the state belongs to another circuit (nothing changes then).
  function seqShowState(state, quiet) {
    const q = seqBoard();
    if (!q || !state || !state.inputs) return false;
    try { SPICE.seq.step(q.M, state, state.inputs); } catch (e) { return false; }   // throws when it does not fit
    (S.level.inputs || []).forEach(n => { S.inputs[n] = state.inputs[n] ? 1 : 0; });
    S.seq.st = state;
    if (!quiet) simulateLive();
    return true;
  }
  // A click on row k of the 步骤表: the board replays the level's steps from power-on through step k on the circuit as
  // it is now, and shows that; the switches go to that row, the rows 0 … k show what the replay gave (stepsMark), and
  // the next click on the board steps on from there. Not during a run.
  function seqShowStep(k) {
    const q = seqBoard(), tests = S.level && S.level.tests || [], E = SPICE.seq;
    if (!q || S.running || !(k >= 0 && k < tests.length)) return false;
    const actual = [];
    let st = null;
    try {
      if (isBus(S.level)) { const r = SPICE.bus.replay(S.level, q.M, k); st = r.state; actual.push(...r.actual); if (!st) return false; } else {
      st = E.powerOn(q.M, tests[0].inputs || {});
      actual.push(E.outputs(q.M, st));
      for (let i = 1; i <= k; i++) { st = E.step(q.M, st, tests[i].inputs || {}); actual.push(E.outputs(q.M, st)); }
      }
    } catch (e) { warn('seq replay failed', e); return false; }
    const changed = (S.level.inputs || []).some(n => (S.inputs[n] ? 1 : 0) !== (st.inputs[n] ? 1 : 0));
    if (!seqShowState(st, true)) return false;
    stepsMark(k, st, actual);
    Sound.play('toggle');
    simulateLive();
    if (changed) tutEvent('toggled', {});
    return true;
  }
  // 「重新上电」: back to power-on with the switches as they stand
  function onRepower() {
    if (!isSeq(S.level) || S.running) return;
    const q = seqBoard(); if (!q) return;
    try { S.seq.st = SPICE.seq.powerOn(q.M, S.inputs); } catch (e) { warn('power-on failed', e); return; }
    S.runMarks = {};
    hideFail();
    Sound.play('toggle');
    simulateLive();
    toast(tx('ui.toast.repowered'));
  }
  // a clock button of the board went down (1) or came up (0): one step each
  function pressInput(name, down, by) {
    if (!S.level || !(name in S.inputs)) return;
    if (UP.walks(S.level)) { if (down && !S.running) UP.press(name); return; }   // v1.8: CLK is 「走一拍」
    if (down && by === 'pointer') PartTip.pressed = 'IN:' + name;
    // during a run the buttons do nothing; the release after it must still bring the clock back to 0
    if (S.running) return;
    const v = down ? 1 : 0;
    if ((S.inputs[name] ? 1 : 0) === v) {
      if (!down) return;
      // the board stands on a step with the clock at 1 (a run that stopped there, a row of the 步骤表): the button goes
      // up first, so that every press is a rising edge. It used to do nothing, and only the second press stored
      S.inputs[name] = 0;
      simulateLive();
    }
    S.inputs[name] = v;
    Sound.play('toggle');
    simulateLive();
    if (down) tutEvent('toggled', { name: name });
  }
  function isClockInput(name) { const l = S.level; return isSeq(l) && Array.isArray(l.clocks) && l.clocks.indexOf(name) >= 0; }

  function setInputsFromRow(i) {
    if (isSeq(S.level)) return seqShowStep(i);   // v1.5: a step is replayed, not just set
    if (!S.level || S.running) return;
    const t = (S.level.tests || [])[i]; if (!t) return;
    const changed = (S.level.inputs || []).some(n => S.inputs[n] !== ((t.inputs || {})[n] ? 1 : 0));
    if (changed) tutSwitchEdit();
    (S.level.inputs || []).forEach(n => { S.inputs[n] = (t.inputs || {})[n] ? 1 : 0; });
    Sound.play('toggle');
    simulateLive();
    if (changed) tutEvent('toggled', {});
  }
  function liveRowIndex() {
    const lvl = S.level; if (!lvl) return -1;
    return (lvl.tests || []).findIndex(t => (lvl.inputs || []).every(n => ((t.inputs || {})[n] ? 1 : 0) === (S.inputs[n] ? 1 : 0)));
  }
  function renderTruth() {
    const R = S.ref, lvl = S.level;
    if (isStage(lvl)) return;
    if (isSeq(lvl)) return stepsRender();   // v1.5: the 步骤表
    if (isAnalog(lvl)) return UA.render();   // v1.6: the 打印纸, the value strip, the scan bar
    if (!R.rows || !lvl) return;
    const live = liveRowIndex(), outs = truthCols(lvl).outs;
    // only the rows in the page (a long table shows a few of its rows: buildTruthTable)
    R.rows.forEach(row => {
      const i = row.i;
      const mk = S.runMarks[i];
      row.tr.classList.toggle('live', i === live);
      row.tr.classList.toggle('pass', !!(mk && mk.passed && !mk.running));
      row.tr.classList.toggle('fail', !!(mk && mk.passed === false));
      row.tr.classList.toggle('running', !!(mk && mk.running));
      let vals = null;
      if (mk && mk.actual) vals = mk.actual;
      else if (i === live && S.sim) vals = S.sim.outputs || {};
      const exp = (lvl.tests[i] || {}).expected || {};
      outs.forEach((c, j) => {
        const td = row.act[j];
        if (vals) {
          td.textContent = colShow(c, vals).text;
          td.classList.toggle('bad', !!mk && !colSame(c, vals, exp));
        } else { td.textContent = '·'; td.classList.remove('bad'); }
      });
      row.mark.textContent = mk ? (mk.running ? '▸' : mk.passed ? '✓' : '✗') : '';
    });
    if (R.rest) {
      const ok = !!S.runMarks.rest;
      R.rest.tr.classList.toggle('pass', ok);
      R.rest.td.textContent = tx(ok ? 'ui.truth.restPassed' : 'ui.truth.rest', { n: R.rest.n });
      R.rest.mark.textContent = ok ? '✓' : '';
    }
  }
  function renderLiveChip() {
    const c = S.ref.liveChip, lvl = S.level;
    if (!c || !lvl) return;
    const sim = S.sim;
    if (isAnalog(lvl)) {   // v1.6: the numbers stand at the scan bar; here only what is wrong with the board, in words
      const st = UA.status();
      c.hidden = !st; c.title = '';
      c.replaceChildren(st ? h('span', { class: st.bad ? 'bad' : 'warn', text: st.text }) : '');
      return;
    }
    // a group (level.groups) is one value: A=9 B=7 → S=16; other signals as before
    const C = truthCols(lvl);
    const seqLvl = isSeq(lvl);   // v1.5 (E5): not known reads 「?」 here as on the lamps
    const word = t => (!seqLvl ? t : t === 'X' ? '?' : t === 'Z' ? tx('run.step.z') : t);   // (a lamp of seq-7 is called Z)
    const piece = (col, vals, zero) => { const s = colShow(col, vals, zero); return '<span class="' + (s.cls.split(' ').includes('v1') ? 'v1' : '') + '">' + esc(col.name) + '=' + esc(word(s.text)) + '</span>'; };
    const ins = C.ins.map(col => piece(col, S.inputs, true)).join(' ');
    const outs = C.outs.map(col => piece(col, sim && sim.outputs ? sim.outputs : {}, false)).join(' ');
    let extra = '';
    const bus = sim && sim.bus, at = bus && isSeq(lvl) && !UP.walks(lvl) ? stepsCurrent() : null;   // v1.8: who shouts on the bus; what the step on the board does
    if (bus && bus.clash.length && !at) extra = '  <span class="bad">' + esc(tx('editor.bus.clash', { list: txList(bus.clash[0].by.map(x => x.replace(/^IN:/, '').replace(/^XR(?=\d$)/, 'R'))) })) + '</span>';
    else if (at && lvl.beats && lvl.outputs.includes('BUS0')) extra = '  <span class="' + (bus.clash.length ? 'bad' : 'v1') + '">' + esc(busStep(lvl, at.k, bus.clash)) + '</span>';
    else if (sim && !sim.ok && sim.message) extra = '  <span class="bad">' + esc(sim.message) + '</span>';
    else if (sim && sim.warnings && sim.warnings.length) extra = '  <span class="warn">' + esc(sim.warnings[0]) + '</span>';
    else if (seqLvl && sim && sim.outputs) {   // some lamps of a number have a wire and others none: the number reads 「?」, so say why
      const open = [].concat.apply([], C.outs.map(c => { const z = c.bits.filter(b => sim.outputs[b] === 'Z'); return c.group && z.length < c.bits.length ? z : []; }));
      if (open.length) extra = '  <span class="warn">' + esc(tx('ui.live.open', { list: txList(open) })) + '</span>';
    }
    // v1.8: a machine that walks has its numbers in the bar under the board, a step of cpu-3 has its sentence: nothing twice
    const lone = isBus(lvl) && (UP.walks(lvl) || (at && extra));
    c.hidden = !!lone && !extra;
    // every value is one unbreakable piece; the line may wrap between them (narrow screens: two lines)
    c.innerHTML = lone ? extra : '<span class="io">' + ins + '</span> <span class="io">→ ' + outs + '</span>' + extra;
    c.title = sim && sim.warnings ? sim.warnings.join('\n') : '';
  }

  // v1.8, cpu-3: 「第 4 步 MOV R3,R1：总线上是 13，R3 要收下它」
  function busStep(lvl, k, clash) {
    const net = (S.sim.nets || []).find(n => n.pins.includes('OUT:BUS.P')), b = lvl.beats[k];
    return SPICE.bus.say.step(k, b.say, net && net.value === 'Z' ? 'Z' : net ? net.num : null, b.in.D1 * 2 + b.in.D0, clash.length ? clash[0].by : []);
  }

  // ------------------------------------------------------------------ persistence of circuits
  function scheduleCircuitSave() {
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(saveCircuitNow, 300);
  }
  function saveCircuitNow() {
    S.saveTimer = 0;
    if (!S.level || !S.circuit) return;
    S.save.circuits[S.level.id] = clone(S.circuit);
    persist();
  }
  // The parser and the board autosave have independent timers. Run them in order
  // before tearing down the editor, switching language, hiding or unloading the page.
  function flushCircuitSave() {
    if (S.level) commitPendingNetlist();
    if (S.saveTimer) { clearTimeout(S.saveTimer); saveCircuitNow(); }
  }

  // ------------------------------------------------------------------ netlist panel
  function refreshNetlist(force) {
    const R = S.ref, lvl = S.level;
    if (!R.nlInput || !lvl) return;
    let nl = null;
    try { nl = SPICE.toNetlist(lvl, S.circuit || emptyCircuit()); } catch (e) { warn('toNetlist failed', e); }
    if (!nl) { setNlStatus('err', tx('ui.net.genFailed')); return; }
    setNlPre(R.nlHead, String(nl.header || '').replace(/\n+$/, ''));
    setNlPre(R.nlFoot, String(nl.footer || '').replace(/\n+$/, ''));
    R.nlHead.hidden = !R.nlHead.textContent;
    R.nlFoot.hidden = !R.nlFoot.textContent;
    if (!force && S.nl.dirty) return; // keep unfinished text apart from the working board
    const body = String(nl.body || '');
    if (R.nlInput.value !== body) R.nlInput.value = body;
    S.nl.dirty = false; S.nl.errLines = []; S.nl.errors = [];
    clearTimeout(S.nl.timer); S.nl.timer = 0;
    renderGutter();
    if (S.nl.okText) { setNlStatus('ok', S.nl.okText); S.nl.okText = null; }
    else setNlStatus('', tx(isStage(lvl) ? 'stage.inSync' : 'ui.net.inSync'));
  }
  // 「复制整份网表」: header, body and footer as one text, which a real SPICE runs without a change (.cir)
  async function copyDeck() {
    commitPendingNetlist();
    if (S.nl.dirty) {
      showNetlistErrors(tx('ui.net.copyInvalid'));
      return;
    }
    const request = {};
    S.nl.copyRequest = request;
    let nl = null;
    try { nl = SPICE.toNetlist(S.level, S.circuit || emptyCircuit()); } catch (e) { warn('toNetlist failed', e); }
    const ok = !!nl && await copyText([nl.header, nl.body, nl.footer].map(s => String(s || '').replace(/\n+$/, '')).filter(Boolean).join('\n') + '\n');
    if (S.nl.copyRequest !== request || !S.level) return; // edited or left while waiting for clipboard access
    Sound.play(ok ? 'click' : 'error');
    // Keep feedback next to the button. The next edit clears it.
    setNlStatus(ok ? 'ok' : 'err', tx(ok ? 'ui.net.copied' : 'ui.net.copyFailed'));
  }
  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* a page opened from a file, or an embedded one: the old way */ }
    const ta = h('textarea', { readonly: '', 'aria-hidden': 'true', tabindex: '-1', style: { position: 'fixed', left: '0', top: '0', opacity: '0' } }), back = document.activeElement;
    ta.value = text;
    document.body.appendChild(ta);
    let ok = false;
    try { ta.select(); ok = document.execCommand('copy'); } catch (e) { ok = false; }
    ta.remove();
    if (back && back.focus) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    return ok;
  }
  // The read-only header and footer: one block per line, so a long line (a comment) wraps inside the panel
  // with its continuation indented (style.css .nl-pre .ln). textContent stays the netlist text, line by line.
  function setNlPre(pre, text) {
    if (pre.__text === text && pre.childNodes.length) return;
    pre.__text = text;
    const lines = text ? text.split('\n') : [];
    pre.replaceChildren.apply(pre, lines.map((ln, i) => h('span', { class: 'ln', text: ln + (i < lines.length - 1 ? '\n' : '') })));
  }
  // Line numbers. On narrow screens the body wraps long lines (style.css: white-space pre-wrap), so a
  // netlist line can take two or three rows: each number gets the height of its line, measured in a hidden
  // copy of the text that has the textarea's width and font.
  function gutterHeights(ta, lines) {
    const R = S.ref;
    let cs = null;
    try { cs = getComputedStyle(ta); } catch (e) { cs = null; }
    // The numbers are measured again whenever the field's width changes. That includes the field getting a width
    // at all: on a phone the 网表 is on a tab of its own, and a text that arrived while another tab was showing
    // could not be measured (v1.4 review P3-11: the long X lines of ADD4 wrapped under numbers one row tall, so
    // every number after them stood a row too high until the field was typed in). Watched from the first call.
    if (ta.__gutterRO !== true && typeof ResizeObserver !== 'undefined') {
      ta.__gutterRO = true;
      let w = ta.clientWidth;
      new ResizeObserver(() => { if (S.ref.nlInput === ta && ta.clientWidth !== w) { w = ta.clientWidth; renderGutter(); } }).observe(ta);
    }
    if (!cs || cs.whiteSpace.indexOf('wrap') < 0 || !ta.clientWidth) return null;   // no wrapping: every line is one row
    let m = R.nlMirror;
    if (!m || !m.isConnected) {
      m = R.nlMirror = h('div', { class: 'nl-mirror', 'aria-hidden': 'true' });
      ta.parentNode.appendChild(m);
    }
    m.style.width = Math.max(0, ta.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)) + 'px';
    m.replaceChildren.apply(m, lines.map(ln => h('div', { text: ln || '\u200b' })));
    return Array.prototype.map.call(m.children, d => d.getBoundingClientRect().height);
  }
  function renderGutter() {
    const R = S.ref; if (!R.nlInput) return;
    const lines = R.nlInput.value.split('\n');
    const n = Math.max(1, lines.length);
    const errs = new Set(S.nl.errLines);
    const hs = gutterHeights(R.nlInput, lines);
    const addresses = S.level.stage === 'asm' && SPICE.asm.lineNumbers(R.nlInput.value);
    let html = '';
    for (let i = 1; i <= n; i++) html += '<span' + (errs.has(i) ? ' class="err"' : '') + (hs && hs[i - 1] ? ' style="height:' + hs[i - 1] + 'px"' : '') + '>' + (addresses ? addresses[i - 1] : i) + '</span>';
    R.nlLines.innerHTML = html;
    R.nlLines.style.transform = 'translateY(' + (-R.nlInput.scrollTop) + 'px)';
  }
  function setNlStatus(kind, content) {
    const st = S.ref.nlStatus; if (!st) return;
    S.nl.copyRequest = null;
    st.className = 'nl-status' + (kind ? ' ' + kind : '');
    st.replaceChildren();
    append(st, content);
    st.scrollTop = 0;
  }
  function onNetlistInput(e) {
    if (!S.level) return;
    if (S.undo && S.undo.history) withdrawUndo();
    S.nl.history = e && (e.inputType === 'historyUndo' || e.inputType === 'historyRedo') ? e.inputType : null;
    S.nl.dirty = true;
    renderGutter();
    setNlStatus('busy', tx('ui.net.editing'));
    tutEvent('netlist', {});
    clearTimeout(S.nl.timer);
    S.nl.timer = setTimeout(parseNetlistNow, 400);
  }
  function commitPendingNetlist() {
    if (S.nl.timer) flushNetlistEdit();
  }
  function showNetlistErrors(message) {
    const errors = h('ul', null, S.nl.errors.map(e => h('li', { class: 'e', text: lineMsg(e) })));
    setNlStatus('err', [message, errors]);
  }
  // A button can beat the 400 ms text timer. Do not let a late parse undo a clear
  // or leave the newest edit out of the history used by the toolbar.
  function flushNetlistEdit() {
    if (!S.nl.dirty) return;
    clearTimeout(S.nl.timer);
    parseNetlistNow();
  }
  // 「第 3 行：…」 for a netlist error or warning that has a line
  function lineMsg(e) {
    const n = e.line != null && S.level.stage === 'asm' && S.ref.nlInput ? SPICE.asm.lineNumbers(S.ref.nlInput.value)[e.line - 1] : e.line;
    return n != null && n !== '' ? tx('ui.net.line', { n, msg: e.message }) : e.message;
  }
  function parseNetlistNow(restoring) {
    S.nl.timer = 0;
    const R = S.ref, lvl = S.level;
    if (!lvl || !R.nlInput) return;
    const text = R.nlInput.value, history = S.nl.history;
    S.nl.history = null;
    let res = null;
    try { res = SPICE.parseNetlist(lvl, text, S.circuit || emptyCircuit()); } catch (e) {
      warn('parseNetlist failed', e);
      res = { circuit: null, errors: [{ line: null, message: tx('ui.net.parseFailedWhy', { why: String(e && e.message ? e.message : e) }) }], warnings: [] };
    }
    const errors = (res && res.errors) || [], warnings = (res && res.warnings) || [];
    if (!res || errors.length || !res.circuit) {
      // An incomplete line must survive leaving the level without replacing the last valid circuit.
      if (S.save.drafts[lvl.id] !== text) {
        S.save.drafts[lvl.id] = text;
        persist();
      }
      S.nl.errors = errors.length ? errors : [{ line: null, message: tx('ui.net.parseFailed') }];
      S.nl.errLines = errors.map(e => e.line).filter(n => n != null);
      renderGutter();
      if (!restoring) Sound.play('error');
      showNetlistErrors();
      return;
    }
    S.nl.errLines = []; S.nl.errors = [];
    renderGutter();
    if (S.running) abortRun();
    const entry = history && histMove(history === 'historyUndo', res.circuit);
    if (S.ed) { try { S.ed.load(lvl, entry ? entry.circuit : res.circuit); } catch (e) { warn('Editor.load failed', e); } }
    S.nl.dirty = false;
    delete S.save.drafts[lvl.id];
    onCircuitChanged({ fromNetlist: !!S.nl.focused, hist: !!entry, guide: entry && entry.guide });
    const items = [h('li', { text: tx('ui.net.synced') })];
    warnings.forEach(w => items.push(h('li', { class: 'w', text: lineMsg(w) })));
    setNlStatus('ok', h('ul', null, items));
  }

  // ------------------------------------------------------------------ dragging a part out of the 零件栏
  // A press on a 零件栏 button that travels more than a few px becomes a drag: a ghost of the part follows
  // the pointer, and a release over the board places the part there (the editor snaps it to the grid and
  // moves it clear of other parts). A release anywhere else places nothing. A press that does not travel
  // stays a click (the part goes to a free spot), and so does a drag released on the button it began on.
  // On touch a long-press still shows the part's info; moving on from there picks the part up. Mouse,
  // touch and pen.
  const PalDrag = {
    SLOP_MOUSE: 5, SLOP_TOUCH: 10, LIFT_TOUCH: 44, cur: null, eat: null,
    bind(b, type) {
      b.addEventListener('pointerdown', e => {
        if (this.cur) { if (this.cur.id !== e.pointerId) this.finish(true); else return; }   // a second finger: no drag
        if ((e.pointerType === 'mouse' && e.button !== 0) || b.disabled) return;
        this.eat = null;
        this.cur = { btn: b, type: type, id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, touch: e.pointerType !== 'mouse', on: false, ghost: null, over: false };
        try { b.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      });
      b.addEventListener('pointermove', e => {
        const d = this.cur;
        if (!d || d.btn !== b || d.id !== e.pointerId) return;
        d.x = e.clientX; d.y = e.clientY;
        if (!d.on) {
          if (Math.hypot(d.x - d.x0, d.y - d.y0) <= (d.touch ? this.SLOP_TOUCH : this.SLOP_MOUSE)) return;
          if (!S.ed || !S.level) { this.cur = null; return; }
          // press, hold, then drag (the tip is up): the tip goes and the part is picked up
          if (PartTip.eat === b) { d.held = true; PartTip.eat = null; }
          this.begin(d);
        }
        this.place(d);
        e.preventDefault();
      });
      b.addEventListener('pointerup', e => { const d = this.cur; if (d && d.btn === b && d.id === e.pointerId) { d.x = e.clientX; d.y = e.clientY; this.finish(false); } });
      b.addEventListener('pointercancel', e => { const d = this.cur; if (d && d.btn === b && d.id === e.pointerId) this.finish(true); });
      b.addEventListener('lostpointercapture', e => { const d = this.cur; if (d && d.btn === b && d.id === e.pointerId && d.on) this.finish(true); });
    },
    // where the part would land: the pointer; under a finger the ghost (and the drop point) sits above it
    point(d) { return { x: d.x, y: d.y - (d.touch ? this.LIFT_TOUCH : 0) }; },
    overBoard(pt) {
      const host = S.ref.canvasHost;
      if (!host || !host.isConnected || !S.ed) return false;
      const r = host.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && pt.x >= r.left && pt.x <= r.right && pt.y >= r.top && pt.y <= r.bottom;
    },
    begin(d) {
      d.on = true;
      PartTip.hide();
      if (PartTip.press && PartTip.press.btn === d.btn) { clearTimeout(PartTip.press.t); PartTip.press = null; }
      // the ghost is as large as the part will be on the board
      let w = 64, hh = 48;
      try {
        const box = SPICE.partGeom(d.type, isBus(S.level)).box, sc = S.ed.getView().scale;
        w = Math.max(30, (box[2] - box[0]) * sc + 8); hh = Math.max(26, (box[3] - box[1]) * sc + 8);
      } catch (e) { /* keep the default size */ }
      const g = d.ghost = h('div', { class: 'pal-ghost', testid: 'palette-ghost', 'aria-hidden': 'true', html: partIcon(d.type) });
      g.style.width = Math.round(w) + 'px'; g.style.height = Math.round(hh) + 'px';
      document.body.appendChild(g);
      d.btn.classList.add('dragging');
      d.onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.finish(true); } };
      document.addEventListener('keydown', d.onKey, true);
    },
    place(d) {
      const pt = this.point(d), g = d.ghost;
      if (!g) return;
      d.over = this.overBoard(pt);
      if (d.over) d.wasOver = true;           // the part was carried over the board (see finish)
      g.style.left = Math.round(pt.x) + 'px'; g.style.top = Math.round(pt.y) + 'px';
      g.classList.toggle('over', d.over);
    },
    finish(cancelled) {
      const d = this.cur;
      if (!d) return;
      this.cur = null;
      try { d.btn.releasePointerCapture(d.id); } catch (e) { /* ignore */ }
      if (!d.on) return;                      // it never became a drag: the click handler places the part
      this.eat = d.btn;                       // the click that may follow this release is not a second part
      setTimeout(() => { if (this.eat === d.btn) this.eat = null; }, 350);
      if (d.onKey) document.removeEventListener('keydown', d.onKey, true);
      d.btn.classList.remove('dragging');
      if (d.ghost) d.ghost.remove();
      if (cancelled || !S.level || !S.ed) return;
      // released on the button it started from: the press only slipped a little, so it is a click
      // (the part goes to a free spot); not after a long-press, whose release never places a part, and not
      // when the ghost had been over the board: carrying the part back to its button cancels (f5 BR-2)
      const br = d.btn.getBoundingClientRect();
      if (d.x >= br.left && d.x <= br.right && d.y >= br.top && d.y <= br.bottom) { if (!d.held && !d.wasOver && !d.btn.disabled) addPart(d.type); return; }
      const pt = this.point(d);
      if (!this.overBoard(pt)) return;        // released off the board: nothing is placed
      const at = S.ed.clientToWorld(pt.x, pt.y);
      addPart(d.type, at);
    },
    eatClick(b) { if (this.eat === b) { this.eat = null; return true; } return false; },
  };

  // ------------------------------------------------------------------ part info tooltip (v1.1, CONTRACT §11)
  // One floating card (testid part-tip, pointer-events:none) for the 零件栏 buttons and the parts on the
  // canvas. Mouse: after HOVER_MS over a palette button or a placed part (editor 'hover' event). Touch:
  // a long-press on a palette button (the release does not place the part), or selecting a placed part
  // (stays until it is deselected or TOUCH_MS pass). Hidden by any press, scroll, wheel, resize, edit,
  // run, or an overlay opening.
  const PartTip = {
    HOVER_MS: 250, PRESS_MS: 450, TOUCH_MS: 3000, FIXED: { IN: 1, OUT: 1, VDD: 1, GND: 1 },
    el: null, timer: 0, hideTimer: 0, press: null, eat: null, key: null, quietUntil: 0,
    // the text lines for a type; null = no tip (the level's own switches, lamps and rails)
    // key: 'pal:R' | 'comp:R1' | 'sel:R1' (v1.6: a part on an analog board shows its own numbers and what flows now)
    info(type, key) {
      if (isAnalog(S.level) && !this.FIXED[type]) return UA.partInfo(type, /^(comp|sel):/.test(key || '') ? key.slice(key.indexOf(':') + 1) : null);
      // v1.5 (E5): a clock button of a sequence level (type 'CLOCK:<input name>')
      if (typeof type === 'string' && type.indexOf('CLOCK:') === 0) return { name: type.slice(6), type: '', stat: '', desc: tx('ui.clock.tip') };
      const L = SPICE.LIB && SPICE.LIB[type];
      if (!L || this.FIXED[type]) return null;
      return {
        name: L.name || type, type: type,
        stat: L.mode === 'gate' && L.cost != null && L.delay != null ? tx('ui.part.stat', { cost: L.cost, delay: L.delay }) : '',
        desc: L.desc || '',
      };
    },
    ensure() {
      if (this.el && this.el.isConnected) return this.el;
      const el = this.el = h('div', { class: 'part-tip', testid: 'part-tip', role: 'tooltip', hidden: true });
      document.body.appendChild(el);
      if (!this.bound) {
        this.bound = true;
        // dismiss, not hide: after a key press, scroll… the mouse may still rest on the same part, and its
        // next move must bring the tip back (the editor reports a hover only when the part changes)
        const hide = () => this.dismiss();
        document.addEventListener('pointerdown', () => { this.eat = null; this.hide(); }, true);
        document.addEventListener('scroll', hide, true);
        document.addEventListener('wheel', hide, { capture: true, passive: true });
        document.addEventListener('keydown', hide, true);
        window.addEventListener('resize', hide);
        window.addEventListener('blur', hide);
        // any overlay (dialogue, result, manual, settings, tutorial…) opening hides the tip
        if (S.overlays && typeof MutationObserver !== 'undefined') {
          new MutationObserver(muts => { if (muts.some(m => Array.prototype.some.call(m.addedNodes || [], n => !(n.classList && n.classList.contains('toast'))))) this.dismiss(); }).observe(S.overlays, { childList: true });
        }
      }
      return el;
    },
    cancel() { clearTimeout(this.timer); this.timer = 0; },
    quiet() { this.quietUntil = performance.now() + 120; this.hide(); },   // a wire was just made (editor 'wired')
    hide() {
      this.cancel(); clearTimeout(this.hideTimer); this.hideTimer = 0;
      this.key = null;
      if (this.el && !this.el.hidden) this.el.hidden = true;
    },
    // hide, and let the editor report the part under the mouse again on its next move
    dismiss() { this.hide(); edCall('resetHover'); },
    // anchor: () => DOMRect-like {left, top, width, height} | null, read when the tip shows;
    // side: 'below' | 'above' (preferred; the tip never covers the anchor); ttl: auto-hide after ms
    later(key, type, anchor, side, ms) {
      this.cancel();
      if (this.key === key && this.el && !this.el.hidden) return;
      if (this.el && !this.el.hidden) this.hide();
      this.timer = setTimeout(() => { this.timer = 0; this.show(key, type, anchor, side); }, ms);
    },
    show(key, type, anchor, side, ttl) {
      this.cancel(); clearTimeout(this.hideTimer); this.hideTimer = 0;
      const I = this.info(type, key), a = anchor();
      if (!I || !a || a.width < 1 || a.height < 1 || S.running) { this.hide(); return; }
      if (S.dlg || S.resultEl || S.manEl) { this.hide(); return; }
      const el = this.ensure();
      el.replaceChildren();
      append(el, [
        h('div', { class: 'pt-h' }, h('b', { text: I.name }), h('span', { class: 'mono', text: I.type })),
        I.stat ? h('div', { class: 'pt-stat', text: I.stat }) : null,
        I.desc ? h('div', { class: 'pt-desc', text: I.desc }) : null]);
      el.classList.toggle('analog', isAnalog(S.level));
      el.hidden = false;
      el.style.left = '0px'; el.style.top = '0px'; el.style.minWidth = '';
      const vw = window.innerWidth, vh = window.innerHeight, M = 6, GAP = 8;
      const w = el.offsetWidth, hh = el.offsetHeight;
      const roomB = vh - (a.top + a.height) - GAP - M, roomA = a.top - GAP - M;
      const roomR = vw - (a.left + a.width) - GAP - M, roomL = a.left - GAP - M;
      const cx = Math.max(M, Math.min(vw - w - M, a.left + a.width / 2 - w / 2));
      const cy = Math.max(M, Math.min(vh - hh - M, a.top + a.height / 2 - hh / 2));
      let x, y;
      // the sides with room, best first; O-3: the first one that keeps clear of the tutorial bubble wins,
      // so the tip never lies on the bubble that tells the player to press this very button
      const spots = [];
      const below = () => spots.push([cx, a.top + a.height + GAP]), above = () => spots.push([cx, a.top - GAP - hh]);
      if (side !== 'above' && roomB >= hh) below();
      if (roomA >= hh) above();
      if (side === 'above' && roomB >= hh) below();
      if (roomR >= w) spots.push([a.left + a.width + GAP, cy]);
      if (roomL >= w) spots.push([a.left - GAP - w, cy]);
      const tb = tutBubbleRect();
      const hits = sp => !!tb && sp[0] < tb.x + tb.w + 4 && sp[0] + w > tb.x - 4 && sp[1] < tb.y + tb.h + 4 && sp[1] + hh > tb.y - 4;
      // along the free side, slide away from the bubble when the centred spot would touch it
      const slid = [];
      if (tb) spots.forEach(sp => {
        if (!hits(sp)) return;
        if (sp[0] === cx) [tb.x - 6 - w, tb.x + tb.w + 6].forEach(nx => { if (nx >= M && nx + w <= vw - M && nx < a.left + a.width && nx + w > a.left) slid.push([nx, sp[1]]); });
        else [tb.y - 6 - hh, tb.y + tb.h + 6].forEach(ny => { if (ny >= M && ny + hh <= vh - M && ny < a.top + a.height && ny + hh > a.top) slid.push([sp[0], ny]); });
      });
      const free = spots.concat(slid).filter(sp => !hits(sp))[0];
      if (free) { x = free[0]; y = free[1]; }
      else if (tb && spots.length) {
        // every side of the anchor meets the bubble (a phone on its side: the bubble lies right beside the
        // button it points at). The tip is never held back, the player must be able to read NAND 当量 and
        // 延迟 on every step: it goes just past the bubble's far edge, on the side nearest to the anchor
        // and not on the anchor itself. Only when even that has no room: the old spot (over the bubble).
        const ax = a.left + a.width / 2, ay = a.top + a.height / 2;
        const onA = sp => sp[0] < a.left + a.width && sp[0] + w > a.left && sp[1] < a.top + a.height && sp[1] + hh > a.top;
        const far = [[cx, tb.y + tb.h + 6], [cx, tb.y - 6 - hh], [tb.x + tb.w + 6, cy], [tb.x - 6 - w, cy],
          [tb.x + tb.w / 2 - w / 2, tb.y + tb.h + 6], [tb.x + tb.w / 2 - w / 2, tb.y - 6 - hh]]
          .filter(sp => sp[0] >= M && sp[1] >= M && sp[0] + w <= vw - M && sp[1] + hh <= vh - M && !hits(sp) && !onA(sp))
          .sort((p, q) => Math.hypot(p[0] + w / 2 - ax, p[1] + hh / 2 - ay) - Math.hypot(q[0] + w / 2 - ax, q[1] + hh / 2 - ay))[0];
        const pick = far || spots[0];
        x = pick[0]; y = pick[1];
      }
      else if (roomB >= roomA) { x = cx; y = Math.max(M, vh - hh - M); }
      else { x = cx; y = M; }
      el.style.left = Math.round(x) + 'px'; el.style.top = Math.round(y) + 'px';
      this.key = key;
      if (ttl) this.hideTimer = setTimeout(() => this.hide(), ttl);
    },
    // ---- 零件栏
    bindPalette(b, type) {
      const key = 'pal:' + type, anchor = () => b.isConnected ? b.getBoundingClientRect() : null;
      const endPress = () => { if (this.press && this.press.btn === b) { clearTimeout(this.press.t); this.press = null; } };
      b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !b.disabled) this.later(key, type, anchor, 'below', this.HOVER_MS); });
      b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') this.hide(); });
      b.addEventListener('pointerdown', e => {
        if (e.pointerType === 'mouse') return;   // a mouse press hides the tip (document listener) and places the part
        this.ensure();
        endPress();
        const pr = this.press = { btn: b, x: e.clientX, y: e.clientY, fired: false, t: 0 };
        pr.t = setTimeout(() => {
          if (this.press !== pr || !b.isConnected || b.disabled) return;
          pr.fired = true;
          this.eat = b;   // the release of this press must not place the part
          this.show(key, type, anchor, 'below');   // no time limit while the finger is down: the TOUCH_MS start at the release
        }, this.PRESS_MS);
      });
      b.addEventListener('pointermove', e => {
        const pr = this.press;
        if (pr && pr.btn === b && !pr.fired && Math.hypot(e.clientX - pr.x, e.clientY - pr.y) > 10) endPress();   // scrolling the 零件栏
      });
      // the release of a long-press: the tip stays TOUCH_MS more, however long the finger was down
      const release = () => {
        const pr = this.press;
        if (pr && pr.btn === b && pr.fired && this.key === key) {
          clearTimeout(this.hideTimer);
          this.hideTimer = setTimeout(() => this.hide(), this.TOUCH_MS);
        }
        endPress();
      };
      b.addEventListener('pointerup', release);
      b.addEventListener('pointercancel', release);
      // keyboard: the tip shows while a 零件栏 button has the keyboard focus (Tab), and goes on blur.
      // The Tab press itself hides any tip first (document keydown), then the focus lands here.
      b.addEventListener('focus', () => {
        let kbd = false;
        try { kbd = b.matches(':focus-visible'); } catch (e) { kbd = false; }
        if (kbd && !b.disabled) this.show(key, type, anchor, 'below');
      });
      b.addEventListener('blur', () => { if (this.key === key) this.hide(); });
      // the browser's own long-press menu would cover the tip
      b.addEventListener('contextmenu', e => { if (this.eat === b || (this.press && this.press.btn === b)) e.preventDefault(); });
    },
    // true = this click ends a long-press that showed the tip: do not place the part
    eatClick(b) { if (this.eat === b) { this.eat = null; return true; } return false; },
    // ---- parts on the canvas
    partAnchor(id) {
      return () => {
        const r = S.ed && typeof S.ed.getScreenRect === 'function' ? S.ed.getScreenRect('comp:' + id) : null;
        if (!r) return null;
        const P = 10;   // clear of the pin dots and the id label around the symbol
        return { left: r.x - P, top: r.y - P, width: r.w + 2 * P, height: r.h + 2 * P };
      };
    },
    bindCanvas(host) {
      // Touch / pen: a tap on a placed part (which selects it, or finds it already selected, as right
      // after placing) shows its info. Checked after the editor handled the release; a drag shows nothing.
      let down = null;
      host.addEventListener('pointerdown', e => { down = e.pointerType === 'mouse' ? null : { id: e.pointerId, x: e.clientX, y: e.clientY }; }, true);
      host.addEventListener('pointercancel', () => { down = null; }, true);
      this.bindHold(host);
      host.addEventListener('pointerup', e => {
        const d = down; down = null;
        if (!d || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > 12) return;
        const x = e.clientX, y = e.clientY;
        setTimeout(() => {
          const sel = S.selection;
          if (!sel || sel.kind !== 'comp' || S.running || isAnalog(S.level)) return;   // v1.6: there the value strip says it all
          const anchor = this.partAnchor(sel.id), a = anchor();
          if (!a || x < a.left || x > a.left + a.width || y < a.top || y > a.top + a.height) return;
          const type = partType(sel.id);
          if (type) this.show('sel:' + sel.id, type, anchor, 'below', this.TOUCH_MS);   // below: the ✕ badge sits above the part
        }, 0);
      }, true);
    },
    // v1.6: on an analog board a tap selects a part, and the value strip says what it is. Its card comes with a long press,
    // as in the 零件栏: up while the finger is down, TOUCH_MS more after it. The part is selected then, whatever the finger
    // was nearest to: a long press never begins a wire.
    bindHold(host) {
      let h = null;                                        // { p: the pointer, id, x, y, t: the timer, on: is the card up? }
      const drop = () => { if (h) { clearTimeout(h.t); if (h.on) this.hide(); h = null; } };
      const pick = id => { edCall('cancelWire'); edCall('select', { kind: 'comp', id: id }); };
      host.addEventListener('pointerdown', e => {
        const two = !!h;
        drop();
        if (two || !e.isPrimary || e.pointerType === 'mouse' || !isAnalog(S.level) || S.running) return;   // a second finger: a pinch
        const at = id => { const r = edCall('getScreenRect', 'comp:' + id); return r && e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h ? Math.hypot(e.clientX - r.x - r.w / 2, e.clientY - r.y - r.h / 2) : Infinity; };
        const near = ((S.circuit && S.circuit.comps) || []).map(c => ({ id: c.id, type: c.type, d: at(c.id) })).sort((a, b) => a.d - b.d)[0];
        if (!near || near.d === Infinity) return;
        const me = h = { p: e.pointerId, id: near.id, x: e.clientX, y: e.clientY, on: false, t: 0 };
        me.t = setTimeout(() => { if (h !== me || S.running) return; me.on = true; pick(me.id); this.show('sel:' + me.id, near.type, this.partAnchor(me.id), 'above'); }, this.PRESS_MS);
      }, true);
      host.addEventListener('pointermove', e => { if (h && h.p === e.pointerId && Math.hypot(e.clientX - h.x, e.clientY - h.y) > 10) drop(); }, true);   // it drags the part, or a wire
      host.addEventListener('pointercancel', drop, true);
      host.addEventListener('pointerup', e => {
        if (!h || h.p !== e.pointerId) return;
        const me = h; h = null;
        clearTimeout(me.t);
        if (!me.on) return;
        this.hideTimer = setTimeout(() => this.hide(), this.TOUCH_MS);
        setTimeout(() => pick(me.id), 0);                  // after the board has heard of the release
      }, true);
    },
    /** v1.6: the numbers on the card of a part on an analog board go with the board (▶ runs, a key moves the scan bar). */
    refresh() {
      const el = this.el, id = /^(comp|sel):/.test(this.key || '') ? this.key.slice(this.key.indexOf(':') + 1) : '';
      if (!id || !el || el.hidden) return;
      const type = partType(id), I = type ? this.info(type, this.key) : null, st = el.querySelector('.pt-stat');
      if (!I || !st) { this.hide(); return; }
      if (st.textContent === I.stat) return;
      el.style.minWidth = el.offsetWidth + 'px';           // it does not breathe with the length of the numbers
      st.textContent = I.stat;
    },
    onHover(p) {   // editor 'hover' event (mouse only)
      // v1.5 (E5): a clock button says how it works; not again right after a press of it (the mouse must leave first)
      const pressed = this.pressed; this.pressed = null;
      if (p && p.kind === 'comp' && p.type === 'IN' && isClockInput(String(p.id).slice(3))) {
        if (pressed === p.id) { this.pressed = pressed; this.hide(); return; }
        this.later('comp:' + p.id, 'CLOCK:' + String(p.id).slice(3), this.partAnchor(p.id), 'above', this.HOVER_MS);
        return;
      }
      if (!p || p.kind !== 'comp' || !this.info(p.type)) { this.hide(); return; }
      // f6: a wire that ends on a part is not a hover of that part. The editor reports the part under the mouse
      // right after the release (the tip came up and stayed); no tip until the mouse leaves the part and comes back.
      // A part that was dragged and put down still gets its tip back, as before.
      if (performance.now() < this.quietUntil) { this.hide(); return; }
      this.later('comp:' + p.id, p.type, this.partAnchor(p.id), 'above', this.HOVER_MS);
    },
    onSelect(sel) {   // editor 'select' event: the touch tip belongs to the selected part
      if (this.key && this.key.indexOf('sel:') === 0 && !(sel && sel.kind === 'comp' && this.key === 'sel:' + sel.id)) this.hide();
    },
  };
  // the type of a part on the board (the player's, or one the level placed)
  function partType(id) {
    const find = list => { const c = (list || []).find(c => c && c.id === id); return c ? c.type : null; };
    let t = null;
    try { t = find((getCircuit() || {}).comps); } catch (e) { /* ignore */ }
    if (!t && S.level) t = find(S.level.locked);
    return t;
  }

  // ------------------------------------------------------------------ hints
  // The 提示 button only opens and closes the card (CONTRACT §11): the revealed hints stay there to be
  // re-read; a new one is revealed only by the card's own 「看第 k 条提示」 button.
  function updateHintBtn() {
    const b = S.ref.hint, lvl = S.level; if (!b || !lvl) return;
    const n = (lvl.hints || []).length;
    b.innerHTML = icon('bulb') + '<span class="lbl">' + esc(tx('ui.tool.hint')) + '</span>' + (n ? '<span class="cnt">' + S.hintsShown + '/' + n + '</span>' : '');
    b.disabled = !n;
    b.setAttribute('aria-expanded', String(hintVisible()));
  }
  function hintVisible() {
    const card = S.ref.hintCard;
    return !!(card && !card.hidden && card.getClientRects().length);
  }
  function closeHintCard() {
    const card = S.ref.hintCard;
    if (!card || card.hidden) return;
    // the focus was in the card (keyboard, or a click on its ✕): it goes back to 「提示」, not to the page body
    const a = document.activeElement, had = !!a && (a === card || card.contains(a));
    S.side = 'net';
    setTab(isPhone() ? 'main' : 'net');
    const b = S.ref.hint;
    if (had && b && b.isConnected && !b.disabled) { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  // Keyboard activation moves focus to the reveal button. Pointer users can scroll
  // the page immediately, with no risk of an incidental Enter revealing the next hint.
  // Revealing a hint cannot be undone, so the key press that brought the focus here must not also press the
  // reveal button (a held or doubled Enter on 「提示」 used to show every hint):
  //  - the focus goes to the reveal button only when the card was opened, or the hint revealed, by keyboard
  //    (click.detail === 0); after a mouse click or a tap it goes to the card itself;
  //  - on the reveal button, for HINT_KEY_GUARD_MS after the focus arrived no Enter or Space counts, and every
  //    press ignored this way starts the wait again: only a press after that long without one reveals (f5 KR-2);
  //  - a repeated keydown (a held key) never reveals by itself. Whether a press counts is decided on its first
  //    keydown, so a Space held past the key-repeat delay still reveals one hint when it is let go (f5 KR-1);
  //    a held key whose press began somewhere else (on 「提示」) reveals nothing (hintNextKey).
  const HINT_KEY_GUARD_MS = 400;
  let hintKeyGuardUntil = 0, hintKeyEaten = false, hintKeyDown = null;
  function focusHintCard(byKey) {
    const card = S.ref.hintCard;
    if (!card || card.hidden) return;
    const to = (byKey && card.querySelector('[data-testid="hint-next"]')) || card;
    if (to !== card) hintKeyGuardUntil = performance.now() + HINT_KEY_GUARD_MS;
    try { to.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function hintNextKey(e) {
    if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
    if (!e.target || !e.target.closest || !e.target.closest('[data-testid="hint-next"]')) return;
    const now = performance.now();
    if (e.type === 'keydown') {
      const enter = e.key === 'Enter';
      if (!e.repeat) {                       // the first keydown of a press decides
        hintKeyDown = e.key;
        hintKeyEaten = now < hintKeyGuardUntil;
        if (hintKeyEaten) { e.preventDefault(); hintKeyGuardUntil = now + HINT_KEY_GUARD_MS; }
        return;
      }
      if (hintKeyDown !== e.key) hintKeyEaten = true;   // the press began before the focus came here
      // a repeated Enter would click each time; Space clicks once, on keyup, if its press counted
      if (enter || hintKeyEaten) e.preventDefault();
      if (hintKeyEaten) hintKeyGuardUntil = now + HINT_KEY_GUARD_MS;
    } else {
      if (hintKeyEaten || hintKeyDown !== e.key) e.preventDefault();   // Space clicks on keyup
      hintKeyEaten = false; hintKeyDown = null;
    }
  }
  const byKeyboard = e => !!e && e.type === 'click' && e.detail === 0;
  function onHint(e) {
    const lvl = S.level; if (!lvl) return;
    const hints = lvl.hints || [];
    if (!hints.length) return;
    Sound.play('click');
    if (hintVisible()) { closeHintCard(); return; }
    setTab('hint');
    focusHintCard(byKeyboard(e));
  }
  function revealHint(e) {
    const lvl = S.level; if (!lvl) return;
    const hints = lvl.hints || [];
    const card = S.ref.hintCard;
    if (!card || S.hintsShown >= hints.length) return;
    S.hintsShown++;
    if (!plainObj(S.save.hints)) S.save.hints = {};
    S.save.hints[lvl.id] = S.hintsShown;
    countHints();
    persist();
    Sound.play('click');
    renderHintCard(true);
    updateHintBtn();
    focusHintCard(byKeyboard(e)); // the button that was pressed is gone (the card was built again)
    scrollHintCard(card.querySelector('li.new'));
  }
  // the end of the list (newest hint + the next button) is what the player wants to see; a new hint taller
  // than the card starts at its first line instead
  function scrollHintCard(li) {
    const card = S.ref.hintCard; if (!card) return;
    card.scrollTop = S.hintsShown ? card.scrollHeight : 0;
    if (!li) return;
    const hh = card.querySelector('.hh');
    const top = li.offsetTop - (hh ? hh.offsetHeight : 0) - 4;
    if (top < card.scrollTop) card.scrollTop = Math.max(0, top);
  }
  // Formula runs in a hint, such as 与非(A, B) or 非(非A 且 非B), must not break across lines: each run
  // goes in a nowrap span. The hint text itself stays plain data (li.textContent is the same string).
  // A run = an optional operator name, then a bracketed group (up to three levels deep), or 非 + a signal name.
  const FORMULA_RE = /(?:[A-Za-z][A-Za-z0-9]*|与非|或非|异或|同或|多数|与|或|非)?\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)|非[A-Za-z][A-Za-z0-9]{0,3}(?![A-Za-z0-9])/g;
  function hintTextNodes(t) {
    t = String(t == null ? '' : t);
    const out = [];
    let last = 0, m;
    FORMULA_RE.lastIndex = 0;
    while ((m = FORMULA_RE.exec(t))) {
      const run = m[0];
      // rough width at 14 px (full-width characters 14 px, others about 8): a run wider than the narrowest
      // card's text column wraps like ordinary text instead of sticking out of the card
      let w = 0;
      for (let i = 0; i < run.length; i++) w += run.charCodeAt(i) > 0x2e7f ? 14 : 8;
      if (w > 230) continue;
      if (m.index > last) out.push(document.createTextNode(t.slice(last, m.index)));
      out.push(h('span', { class: 'nobr', text: run }));
      last = m.index + run.length;
    }
    if (last < t.length) out.push(document.createTextNode(t.slice(last)));
    return out;
  }
  function renderHintCard(fresh) {
    const card = S.ref.hintCard, hints = S.level.hints || [];
    const k = S.hintsShown, n = hints.length, answer = hasAnswer(S.level), beforeAnswer = answer && k === n - 1;
    if (!card.hasAttribute('tabindex')) {
      card.tabIndex = -1; card.setAttribute('aria-label', tx('ui.tool.hint'));
      card.addEventListener('keydown', hintNextKey);
      card.addEventListener('keyup', hintNextKey);
    }
    // through append(): it skips null/false (Element.replaceChildren would print them as "null")
    card.replaceChildren();
    append(card, [
      h('div', { class: 'hh' }, h('span', { html: icon('bulb'), style: { width: '18px', height: '18px', display: 'inline-flex' } }), tx('ui.hint.head', { k: k, n: n }), h('span', { class: 'grow' }),
        h('button', { class: 'x', testid: 'hint-close', 'aria-label': tx('ui.hint.close'), html: icon('close'), onclick: closeHintCard })),
      k === 0 ? h('p', { class: 'hint-intro', text: tx('ui.hint.intro', { n: n }) })
        : h('ol', null, hints.slice(0, k).map((t, i) => h('li', { class: ((fresh && i === k - 1 ? 'new ' : '') + (answer && i === n - 1 ? 'answer' : '')).trim() }, hintTextNodes(t)))),
      beforeAnswer ? h('p', { class: 'hint-warn', text: tx('ui.hint.spoiler') }) : null,
      k < n ? h('button', { class: 'btn btn-amber btn-sm hint-next', testid: 'hint-next',
        text: beforeAnswer ? tx('ui.hint.reveal', { n }) : tx('ui.hint.next', { n: k + 1 }), onclick: revealHint })
        : answer ? answerPanel(S.level) : h('p', { class: 'hint-end', text: tx('ui.hint.end') })]);
  }

  // Serialize the actual three-star reference through the same editor as the player.
  // The answer stays read-only and is only created when the player explicitly reveals the last entry.
  function answerPanel(lvl) {
    const circuit = isStage(lvl) ? SPICE.Stage.circuitOf(lvl.solution) : lvl.solution;
    const body = SPICE.toNetlist(lvl, circuit).body.trimEnd();
    const status = h('span', { class: 'copy-status', role: 'status' });
    const title = tx('ui.hint.solution', { net: tabName(lvl, 'net') });
    return h('section', { class: 'hint-answer', testid: 'hint-answer' },
      h('div', { class: 'answer-heading' }, h('strong', { text: title }),
        h('button', { class: 'btn btn-sm', testid: 'hint-copy', text: tx('ui.hint.copy'),
          onclick: async () => { status.textContent = tx(await copyText(body) ? 'ui.hint.copied' : 'ui.hint.copyFailed'); } })),
      status, h('pre', { tabindex: '0', 'aria-label': title, text: body }),
      h('p', { class: 'note', text: tx('ui.hint.note', { net: tabName(lvl, 'net') }) }));
  }

  // ------------------------------------------------------------------ run
  function hideFail() { const f = S.ref.fail; if (f) f.hidden = true; }
  // The message owns its entire rectangle. A click on the text folds it; a press
  // outside it still reaches the board. Short screens start with the one-line strip.
  const FAIL_SHORT_PX = 430;
  function showFail(title, detail, action, cls) {
    const f = S.ref.fail; if (!f) return;
    S.failRow = null;
    f.classList.toggle('step', cls === 'step');
    const tg = h('button', { class: 'tg', testid: 'fail-toggle', html: icon('chev'), onclick: () => { Sound.play('click'); setFailCompact(!f._compact); } });
    f.replaceChildren(
      h('span', { class: 'ico', html: icon('alert') }),
      h('div', { class: 'body' }, h('div', { class: 't', text: title }), detail ? h('div', { class: 'd' }, keepTail(detail)) : null,
        action ? h('button', { class: 'btn btn-sm btn-danger act', text: action.label, onclick: () => { Sound.play('click'); action.fn(); } }) : null),
      h('div', { class: 'btns' }, h('button', { class: 'x', testid: 'fail-close', 'aria-label': tx('ui.close'), html: icon('close'), onclick: hideFail }), tg));
    f._tg = tg; f._more = !!action;
    f.hidden = false;
    UST.closeGoal(S.ref.goalChip);
    // The workbench needs its controls immediately after a failed run. A
    // long translated verdict opens from the strip. Draft actions stay visible.
    f._compact = window.innerHeight < FAIL_SHORT_PX || (isStage(S.level) && !action);
    f.style.animation = f._compact ? 'none' : '';
    placeFail();
    f.scrollTop = 0;
  }
  function setFailCompact(on) {
    const f = S.ref.fail; if (!f || f.hidden || f._compact === !!on) return;
    f._compact = !!on;
    f.style.animation = 'none'; // folding and unfolding is not a new message: no entrance
    placeFail();
  }
  // A press on the exposed part of the board folds the open card.
  function failBoardPress(e) {
    UST.closeGoal(S.ref.goalChip);
    if (isStage(S.level)) {
      if (!isPhone() && e.target.closest('button, canvas, [role="button"], [tabindex="0"]')) { hideFail(); return; }
    }
    setFailCompact(true);
  }
  // does the open card lie on a lamp that this step got wrong?
  function failHidesLamp(row) {
    const f = S.ref.fail; if (!f || f.hidden || f._compact) return false;
    const r = f.getBoundingClientRect(), exp = row.expected || {}, act = row.actual || {};
    return Object.keys(exp).some(o => {
      if (exp[o] == null || act[o] === exp[o]) return false;
      const q = edCall('getScreenRect', 'output:' + o);
      return !!q && isFinite(q.x) && q.x < r.right && q.x + q.w > r.left && q.y < r.bottom && q.y + q.h > r.top;
    });
  }
  function placeFail() {
    const f = S.ref.fail; if (!f || f.hidden) return;
    const tg = f._tg, c = !!f._compact;
    const wrap = S.ref.canvasWrap;
    if (f.parentNode !== wrap) wrap.appendChild(f);
    f.classList.remove('at-top', 'btn-left', 'scrolls');
    f.classList.toggle('compact', c);
    if (tg) {
      tg.hidden = false;
      tg.setAttribute('aria-expanded', c ? 'false' : 'true');
      tg.setAttribute('aria-label', tx(c ? 'ui.fail.expand' : 'ui.fail.fold'));
      tg.title = tx(c ? 'ui.fail.expand' : 'ui.fail.fold');
    }
    // A scrollable message keeps its full height on taps so the player can read it.
    if (!c && f.scrollHeight > f.clientHeight + 1) { f.classList.add('scrolls'); return; }
    const cut = e => !!e && e.scrollWidth > e.clientWidth + 1;
    if (c && tg) tg.hidden = !(f._more || cut(f.querySelector('.t')) || cut(f.querySelector('.d')));
    // where the buttons go: over no switch, lamp or part (pins stick out a little: 8 px around each). The strip
    // can also move to the top of the canvas; the open card only swaps the side its buttons are on.
    const g = S.ref.goalChip;
    if (isStage(S.level)) {
      f.style.removeProperty('--fail-in');
      if (g && g.offsetParent) wrap.style.setProperty('--stage-goal-h', g.offsetHeight + 'px');
      // A portrait phone has a reserved goal row. On wider layouts the
      // title can host the strip without swallowing a press on a control.
      if (c && (!g || !g.offsetParent) && S.ref.root) {
        const title = S.ref.root.querySelector('.lv-title');
        if (title && title.clientWidth >= 100) {
          title.appendChild(f);
          if (tg) tg.hidden = false;
        }
      }
      return;
    }
    if (wrap && g) wrap.style.setProperty('--fail-top', (g.parentNode === wrap && g.offsetParent ? g.offsetTop + g.offsetHeight + 6 : 6) + 'px');
    else if (wrap) wrap.style.removeProperty('--fail-top');
    const parts = partRects(), M = 8;
    // Rail and component pins can be outside the symbol's own rectangle.
    if (c) {
      const pins = new Set();
      for (const w of S.circuit.wires) for (const end of [w.a, w.b]) pins.add(end.comp + '.' + end.pin);
      for (const pin of pins) {
        const r = edCall('getScreenRect', 'pin:' + pin);
        if (r) parts.push(r);
      }
    }
    const hits = (own, mid) => {   // mid: only what has its middle (where a press goes) under a button
      let n = 0;
      [tg, f.querySelector('.x')].forEach(b => {
        if (!b || b.hidden) return;
        const r = b.getBoundingClientRect();
        parts.forEach(q => {
          const mx = mid ? -q.w / 2 : M, my = mid ? -q.h / 2 : M;
          if (!!q.own === own && q.x - mx < r.right && q.x + q.w + mx > r.left && q.y - my < r.bottom && q.y + q.h + my > r.top) n++;
        });
      });
      return n;
    };
    const covers = own => {
      const r = f.getBoundingClientRect();
      return parts.filter(q => !!q.own === own && q.x < r.right && q.x + q.w > r.left && q.y < r.bottom && q.y + q.h > r.top).length;
    };
    const moveIn = px => { if (px) f.style.setProperty('--fail-in', px + 'px'); else f.style.removeProperty('--fail-in'); };
    let best = null;
    // v1.5: a board can have a switch or a lamp in all four corners (seq-4, seq-6). Then the buttons may touch the edge
    // of one, never lie over its middle: where even that is not to be had, the strip moves in from its edge, 8 px at a
    // time, until its buttons pass between two rows
    for (const px of c ? [0, 8, 16, 24, 32, 40] : [0]) {
      moveIn(px);
      (c ? [[false, false], [false, true], [true, false], [true, true]] : [[false, false], [false, true]]).forEach((cand, i) => {
        f.classList.toggle('at-top', cand[0]); f.classList.toggle('btn-left', cand[1]);
        // the buttons over nothing first; then the strip itself over as few parts as it can be (they stay in sight)
        const score = (hits(false, true) + hits(true, true)) * 1000 + hits(false) * 100 + hits(true) * 10 + (c ? covers(false) * 20 + covers(true) * 2 : 0) + i;
        if (!best || score < best.score) best = { cand, score, px };
      });
      if (best.score < 1000) break;
    }
    moveIn(best.px);
    f.classList.toggle('at-top', best.cand[0]); f.classList.toggle('btn-left', best.cand[1]);
    // A compact message used to let taps through. On a crowded board, borrow
    // the non-interactive title instead of swallowing touches on a part or pin.
    if (c && (window.innerHeight < FAIL_SHORT_PX || covers(false) || covers(true))) {
      const title = S.ref.root.querySelector('.lv-title');
      if (title && title.clientWidth >= 100) {
        f.classList.remove('at-top', 'btn-left');
        title.appendChild(f);
        if (tg) tg.hidden = false;
      }
    }
  }
  function abortRun() {
    S.runToken = null; S.running = false;
    setRunUi(false);
  }
  function setRunUi(on) {
    const R = S.ref;
    if (!on) runShowEnd(null);
    if (R.run) { R.run.disabled = !!on; R.run.querySelector('.lbl') && (R.run.querySelector('.lbl').textContent = tx(on ? 'ui.tool.running' : 'ui.tool.run')); }
    if (R.pal) for (const t in R.pal) R.pal[t].disabled = !!on;
    if (R.repower) R.repower.disabled = !!on;
    if (R.runChip && !on) setTimeout(() => { if (!S.running && R.runChip) { R.runChip.hidden = true; if (S.ref === R) renderStepChip(); } }, FAST ? 0 : 900);
    if (on) renderStepChip();
  }

  function doRun() {
    if (!S.level) return Promise.resolve(null);
    if (S.running && S.runPromise) return S.runPromise;
    if (isStage(S.level)) UST.closeGoal(S.ref.goalChip);
    // the level transition is still playing over the next board: nothing runs behind it
    try { if (SPICE.Transition && typeof SPICE.Transition.active === 'function' && SPICE.Transition.active()) return Promise.resolve(null); } catch (e) { /* ignore */ }
    if (S.nl.dirty) {
      flushNetlistEdit();
      // still dirty = the typed netlist does not parse: testing the canvas instead would pass or fail a
      // circuit the player is not looking at, so refuse and say why
      if (S.nl.dirty) { refuseRunNetlist(); return Promise.resolve(null); }
    }
    S.runPromise = runInner().catch(e => { warn('run failed', e); S.running = false; setRunUi(false); return null; });
    return S.runPromise;
  }
  function refuseRunNetlist() {
    if (S.side === 'hint') setTab('net');
    const e = (S.nl.errors || [])[0];
    hideFail();
    showFail(tx('ui.fail.netTitle'),
      (e ? lineMsg(e) + ' ' : '') + tx('ui.fail.netDetail'),
      { label: tx('ui.fail.netDrop'), fn: () => {
        delete S.save.drafts[S.level.id];
        refreshNetlist(true); hideFail(); persist();
      } });
    Sound.play('fail');
    edCall('flash', 'fail');
  }
  // the time of the press that is being handled (the click or key event's own time stamp): earlier than
  // "now" when the page was busy and the handler started late, as on a slow phone. Without such an event: now.
  function pressTime() {
    const now = performance.now();
    try {
      const ts = window.event && window.event.timeStamp;
      if (typeof ts === 'number' && ts > 0 && ts <= now && now - ts < 1000) return ts;
    } catch (e) { /* ignore */ }
    return now;
  }
  async function runInner() {
    const t0 = pressTime(); // the one clock of the run pacing; taken first, so the simulation's time counts too
    const lvl = S.level, R = S.ref;
    const token = S.runToken = {};
    S.running = true;
    Sound.unlock();
    tutEvent('ran', {});
    withdrawUndo(); // the tested circuit is the one that gets judged and saved: no 撤销 behind the verdict
    hideFail();
    PartTip.hide();
    S.circuit = getCircuit();
    let res;
    try { res = SPICE.runLevel(lvl, S.circuit); } catch (e) {
      warn('runLevel failed', e);
      S.running = false; setRunUi(false);
      showFail(tx('ui.fail.crash'), String(e && e.message || e));
      return null;
    }
    S.lastResult = res;
    S.runMarks = {};
    setRunUi(true);
    const rows = res.rows || [];
    if (isStage(lvl)) return runStage(lvl, res, token, t0);
    // pacing (CONTRACT §11): a row takes min(300, 1200 / rows) ms, so 16 rows take as long as 4 do.
    // Every wait aims at a time on one clock started at the press (t0), so timer lag does not add up over the rows.
    // The result card is aimed at 1.25 s (RESULT_AT), its entrance ends by 1.5 s (RESULT_BY) and its last star
    // is lit by 1.65 s (STARS_BY); a card that comes too late for an entrance or for the stars' pops shows them
    // at once: the whole verdict, third star included, is over about 1.7 s after the press for any table. A slow
    // device catches up: a row whose time has already
    // passed is marked at once, without its own repaint, and the closing pause shrinks to nothing when late.
    // A long table (level.showRows): every row was checked by runLevel above; the rows of the table are played, in
    // the table's order, with the same pacing (16 shown rows: 75 ms each), then the summary row is marked
    // 「其余 n 行全部通过」. When all shown rows pass and another row fails, that row is added to the table and the
    // run stops on it. A row that an earlier run added goes first.
    const shown = truthShown(lvl).filter(i => i < rows.length);
    const long = shown.length < rows.length;
    if (R.ttExtra != null) { R.ttExtra = null; rebuildTruth(); }
    const step = FAST ? 0 : Math.min(RUN_ROW_MS, RUN_ROWS_MS / Math.max(1, shown.length));
    const quick = step < 200;   // short rows: a softer tick on every other row, not a buzz
    const until = ms => sleep(Math.max(0, t0 + ms - performance.now()));
    if (isAnalog(lvl)) return runAnalog(lvl, res, token, t0);
    const errs = res.errors || [];
    if (errs.length) {
      S.running = false; setRunUi(false);
      Sound.play('fail'); edCall('flash', 'fail');
      showFail(tx('ui.fail.cannotRun'), errs.join(tx('list.semi')));
      renderTruth();
      return res;
    }
    if (UP.walks(lvl)) return runTapes(lvl, res, token, t0);
    R.runChip.hidden = false;
    let failedAt = -1;
    const showRow = (i) => {   // the board, the switches and the status line as in row i
      const row = rows[i];
      (lvl.inputs || []).forEach(n => { S.inputs[n] = (row.inputs || {})[n] ? 1 : 0; });
      S.sim = row.sim || S.sim;
      edCall('setSimResult', row.sim || null);
      if (isSeq(lvl) && isBus(lvl) && seqShowState(row.state, true)) edCall('setSimResult', S.sim = SPICE.bus.view(S.seq.M, row.state, { path: true }));
      if (isSeq(lvl)) { if (!isBus(lvl)) seqShowState(row.state, true); stepsMark(i, row.state); }   // v1.5: the live board goes on from the step shown, the current row of the 步骤表
    };
    for (let k = 0; k < shown.length; k++) {
      if (S.runToken !== token) return res;
      const i = shown[k], row = rows[i];
      // behind the clock (slow device): a passing row whose whole slot is over is marked without a
      // repaint or a wait; the next row on time (or the last row) paints all of them at once
      if (step && row.passed && k < shown.length - 1 && performance.now() - t0 >= (k + 1) * step) {
        S.runMarks[i] = { passed: true, actual: row.actual || {} };
        continue;
      }
      S.runMarks[i] = { running: true, actual: null };
      showRow(i);
      // on a long table the count runs over all the rows: they are all being checked
      R.runChip.textContent = isSeq(lvl) ? tx('ui.run.stepProgress', { k: stepNo(lvl, i), n: rows.length - 1 + stepNo(lvl, 0) }) : tx('ui.run.progress', { i: long ? (k === shown.length - 1 ? rows.length : Math.round((k + 1) * rows.length / shown.length)) : k + 1, n: rows.length });
      renderTruth(); renderLiveChip(); if (isBus(lvl)) UP.render();
      const tr = R.rowAt && R.rowAt[i] && R.rowAt[i].tr;
      if (tr && !FAST) runShowRow(tr);
      if (!quick) Sound.play('tick'); else if (k % 2 === 0) Sound.play('tick-soft');
      if (step) await until((k + 0.6) * step);
      if (S.runToken !== token) return res;
      S.runMarks[i] = { passed: !!row.passed, actual: row.actual || {} };
      renderTruth();
      if (!row.passed) { failedAt = i; break; }
      if (step) await until((k + 1) * step);
    }
    if (S.runToken !== token) return res;
    if (long && failedAt < 0) {
      const f = rows.findIndex((r, i) => !r.passed && !shown.includes(i));
      if (f >= 0) {
        // a row the table does not show fails: it joins the table, and the run stops on it
        failedAt = f;
        R.ttExtra = f;
        S.runMarks[f] = { passed: false, actual: rows[f].actual || {} };
        showRow(f);
        rebuildTruth(); renderLiveChip();
      } else if (res.passed) { S.runMarks.rest = true; renderTruth(); }
    }
    if (S.runToken !== token) return res;
    S.running = false; setRunUi(false);
    if (failedAt >= 0 || !res.passed) {
      const i = failedAt >= 0 ? failedAt : (res.firstFail >= 0 ? res.firstFail : 0);
      const row = rows[i] || {};
      const seq = isSeq(lvl);   // v1.5: a step has a number from 0, and its message names the step itself
      const insTxt = (seq && isBus(lvl) ? [] : seq ? stepInsText(lvl, i) : colsText(truthCols(lvl).ins, row.inputs, true)).join(tx('list.comma'));
      R.runChip.textContent = seq ? tx('ui.run.stepFailed', { k: stepNo(lvl, i) }) : tx('ui.run.rowFailed', { n: i + 1 });
      runShowEnd(R.rowAt && R.rowAt[i] && R.rowAt[i].tr);
      if (seq) {
        showFail(insTxt ? tx('ui.run.stepFailedWith', { inputs: insTxt }) : tx('ui.run.stepFailed', { k: stepNo(lvl, i) }), failDetail(lvl, row), null, 'step');
        // the strip says it all (「第 9 步：Z 应为 0，实际是 1」): the card starts as the strip when, open, it would lie on
        // the lamp it speaks of (seq-7 in a window of 1280 × 720). With a reason to read it stays open
        if (!stepWhy(lvl, row) && failHidesLamp(row)) setFailCompact(true);
      }
      else showFail(insTxt ? tx('ui.run.rowFailedWith', { n: i + 1, inputs: insTxt }) : tx('ui.run.rowFailed', { n: i + 1 }), failDetail(lvl, row));
      S.failRow = { lvl: lvl, row: row };
      runFailed();
      return res;
    }
    return runPassed(lvl, res, token, t0);
  }
  // v1.6: the run of an analog level, on the same clock. The printer goes down the 打印纸, to its end also when a line fails,
  // and the board goes with it (ui-analog.js print). An edit, another level, and a panel that opens over the board (说明,
  // 设置) call it off: no mark stays on the paper, and no card comes when nobody waits for it any more.
  async function runAnalog(lvl, res, token, t0) {
    const R = S.ref, at = () => performance.now() - t0;
    const marks = await UA.print(res, {
      until: ms => sleep(Math.max(0, ms - at())), late: ms => at() >= ms, alive: () => S.runToken === token && !modalOpen(),
      progress: (i, n) => { R.runChip.hidden = false; R.runChip.textContent = tx('ui.run.progress', { i: i, n: n }); },
    });
    if (!marks) {
      if (S.runToken === token) abortRun();
      if (S.level === lvl && !S.running) { R.runChip.hidden = true; simulateLive(); }
      return res;
    }
    S.running = false; setRunUi(false);
    simulateLive();
    if (res.passed) return runPassed(lvl, res, token, t0, () => marks() && !modalOpen());
    const f = UA.failed(res);
    R.runChip.hidden = false; R.runChip.textContent = f.title;
    R.fail.classList.add('an-words'); R.fail.classList.toggle('an-high', f.low);
    showFail(f.title, f.text);
    const d = R.fail.querySelector('.d');   // 「2.85–3.15 V」 never parts at its dash
    if (d && /[−\d.]+–[−\d.]+/.test(f.text)) d.replaceChildren(...f.text.split(/([−\d.]+–[−\d.]+)/).map((s, i) => (i % 2 ? h('span', { class: 'an-whole', text: s }) : s)));
    runFailed();
    return res;
  }
  // v1.8: the run of cpu-4: its machine walks every tape on the board, and stands still at the beat that went wrong
  async function runTapes(lvl, res, token, t0) {
    const at = () => performance.now() - t0, alive = () => S.runToken === token && S.level === lvl;
    await UP.play(res, { ms: RUN_ROWS_MS, fast: FAST, now: at, alive, until: ms => sleep(Math.max(0, ms - at())) });
    if (!alive()) return res;
    S.running = false; setRunUi(false);
    if (res.passed) return runPassed(lvl, res, token, t0);
    showFail(tx('stage.fail'), res.message);
    runFailed();
    return res;
  }
  // v1.8: the run of a stage: its view plays the result, on the clock of every run
  async function runStage(lvl, res, token, t0) {
    const R = S.ref;
    const ms = FAST ? 0 : Math.max(0, RUN_ROWS_MS - (performance.now() - t0));
    let stop = 0;   // a view that never says it has finished does not hold the run up
    try { await Promise.race([S.ed.play(res.stage, ms), new Promise(ok => { stop = setTimeout(ok, ms + 400); })]); } catch (e) { warn('Stage.play failed', e); }
    clearTimeout(stop);
    if (S.runToken !== token || S.level !== lvl) return res;
    edCall('verdict', res.stage);
    S.running = false; setRunUi(false);
    if (res.passed) return runPassed(lvl, res, token, t0);
    showFail(tx('stage.fail'), res.message);
    runFailed();
    return res;
  }
  // the red card is up: sound, flash and mood, and the mark on the 任务 tab when it is not on the screen
  function runFailed() {
    Sound.play('fail');
    edCall('flash', 'fail');
    fx('setMood', 'tense');
    setTimeout(() => { if (!S.running && S.sim && S.sim.status !== 'short') fx('setMood', 'calm'); }, 1600);
    if (S.ref.tabs && S.ref.tabs.info && !tabShown('info')) S.ref.tabs.info.classList.add('alert');
  }
  // every row passed; t0: the press, the clock of the whole verdict; wanted (v1.6): is the card still to come after the pause?
  async function runPassed(lvl, res, token, t0, wanted) {
    const R = S.ref;
    R.runChip.textContent = tx('ui.run.allPassed');
    onPassed(lvl, res);
    // the closing pause: up to RUN_PAUSE_MS, ending at RESULT_AT; none when the rows already ran late
    if (!FAST) await sleep(Math.max(0, Math.min(RUN_PAUSE_MS, RESULT_AT - (performance.now() - t0))));
    if (S.level !== lvl || S.runToken !== null && S.runToken !== token || wanted && !wanted()) return res;
    // the card's entrance (0.35 s at most) ends at RESULT_BY: the browser starts it a frame or two after the
    // card is added, and that lag must fit inside the 2 s as well. The duration set is never shorter than
    // 0.12 s (RISE_MIN_MS): a card added too late for that gets no entrance and is shown at once, and an
    // entrance that the browser started late is ended at RESULT_BY. The stars light one after the other from
    // the moment the card is added, and the last one is fully lit by STARS_BY.
    showResult(lvl, res, FAST ? 0 : t0 + RESULT_BY, FAST ? 0 : t0 + STARS_BY);
    return res;
  }
  // the version of this build: SPICE.UI.version, and 「v1.2」 on the title screen and the end card
  const VERSION = '2.1.0', VERSION_LABEL = 'v' + VERSION.split('.').slice(0, 2).join('.');
  // run pacing, ms from the press on 「运行测试」 (CONTRACT §11)
  // f6 G9: the whole verdict used to end 1.80–1.89 s after the press (rows 1.3 s, card at 1.45 s, entrance by 1.7 s,
  // stars by 1.85 s) and went over 2 s on a busy machine. Now: rows 1.2 s, card at 1.25 s, entrance over by 1.5 s,
  // last star lit by 1.65 s. The stars keep the rhythm they had (about 120 ms apart on a long table).
  const RUN_ROW_MS = 300, RUN_ROWS_MS = 1200, RUN_PAUSE_MS = 300, RESULT_AT = 1250, RESULT_BY = 1500, STARS_BY = 1650, RISE_MIN_MS = 120;
  // the stars of the result card: the first one starts STAR_LEAD_MS after the card is added, the next ones
  // STAR_GAP_MS apart, each with a pop of STAR_POP_MS. With less time than that before starsBy the gap and the
  // pop shrink together; with too little for a pop that can be seen (STAR_POP_MIN_MS) the stars are just shown.
  const STAR_LEAD_MS = 30, STAR_GAP_MS = 220, STAR_POP_MS = 240, STAR_POP_MIN_MS = 60;
  // the result card's row of buttons (showResult fitRow, styles/result.css): under RES_NARROW_PX of the card's own
  // width the cue reads 「更多」 and the buttons share the row; under RES_TINY_PX the buttons wrap
  const RES_NARROW_PX = 560, RES_TINY_PX = 280;
  // f6 G7d: a run on a long 真值表 does not scroll the 任务 panel (the brief and the goal went out of view). While
  // the run plays, the table gets a height that fits what is left of the panel and scrolls inside itself, its
  // header staying in place; afterwards it is as long as before. A table whose top is not in view (the player
  // scrolled away, or is on another tab) is left alone. A failing row is still brought into view at the end.
  function runShowRow(tr) {
    try {
      const wrap = tr.closest('.tt-wrap');
      if (!wrap || !wrap.offsetParent) return;
      if (!wrap.classList.contains('tt-run')) {
        if (!rowOutOfView(tr)) return;
        const box = S.ref.info && S.ref.info.querySelector('.scroll');
        if (!box || !box.contains(wrap)) return;
        const cb = box.getBoundingClientRect(), wb = wrap.getBoundingClientRect();
        const room = Math.min(cb.bottom, window.innerHeight) - Math.max(wb.top, cb.top) - 8;
        if (wb.top < cb.top - 1 || room < 110) return;
        wrap.style.maxHeight = Math.floor(room) + 'px';
        wrap.classList.add('tt-run');
        S.ref.ttRun = wrap;
      }
      const a = tr.getBoundingClientRect(), b = wrap.getBoundingClientRect();
      const th = wrap.querySelector('thead'), head = th ? th.getBoundingClientRect().height : 0;
      if (a.bottom > b.bottom - 2) wrap.scrollTop += a.bottom - b.bottom + 4;
      else if (a.top < b.top + head) wrap.scrollTop -= b.top + head - a.top + 2;
    } catch (e) { /* ignore */ }
  }
  function runShowEnd(failTr) {
    const wrap = S.ref.ttRun;
    if (wrap) { S.ref.ttRun = null; wrap.classList.remove('tt-run'); wrap.style.maxHeight = ''; wrap.scrollTop = 0; }
    if (failTr && failTr.scrollIntoView && !FAST && rowOutOfView(failTr)) { try { failTr.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
  }
  // true when a truth-table row is (partly) outside its scrolling box; rows in view need no scrollIntoView
  function rowOutOfView(tr) {
    try {
      let box = tr.parentNode;
      while (box && box !== document.body) {
        if (box.scrollHeight > box.clientHeight + 1 && /(auto|scroll)/.test(getComputedStyle(box).overflowY)) break;
        box = box.parentNode;
      }
      const a = tr.getBoundingClientRect();
      if (!box || box === document.body) return a.top < 0 || a.bottom > window.innerHeight;
      const b = box.getBoundingClientRect();
      return a.top < b.top || a.bottom > b.bottom;
    } catch (e) { return true; }
  }

  function onPassed(lvl, res) {
    const prev = S.save.done[lvl.id];
    // A lower-scoring pass is still the next comparison baseline, never the new best.
    // Keep a separate record only while these two runs differ.
    S.previousPass = prev && (prev.last || prev);
    const pass = { stars: res.stars | 0, metrics: clone(res.metrics || {}) };
    S.save.done[lvl.id] = prev && prev.stars > pass.stars ? { ...prev, last: pass } : pass;
    if (S.save.resumeSide === lvl.id) S.save.resumeSide = null;
    S.save.circuits[lvl.id] = clone(S.circuit);
    persist();
    Sound.play('pass');
    edCall('flash', 'success');
    fx('flash', 0.85);
    const rb = S.ref.run && S.ref.run.getBoundingClientRect();
    if (rb) fx('burst', rb.left + rb.width / 2, rb.top + rb.height / 2, '#39e6ff');
    const cb = S.ref.canvasHost && S.ref.canvasHost.getBoundingClientRect();
    if (cb) fx('burst', cb.left + cb.width / 2, cb.top + cb.height / 2, '#ffb627');
    fx('setMood', 'calm');
    if (S.ref.best) { S.ref.best.replaceChildren(starsEl(bestStars(lvl.id), 'stars')); }
    tutEvent('passed', {});
    endTutorial(true);
  }

  // A comparison is local to one level. Rebuilding a result after a language
  // change reuses the same snapshot, without recording a second win.
  function comparePass(rows, metrics) {
    const prev = S.previousPass;
    if (!prev || !prev.metrics) return null;
    const items = [];
    for (const [key, label] of rows) {
      const before = prev.metrics[key], now = metrics[key];
      if (![before, now].every(v => Number.isFinite(v) && v >= 0)) continue;
      const power = key === 'power';
      // Compare base units, not the rounded strings in the score table.
      const delta = now - before;
      const same = power ? Math.abs(delta) <= Math.max(before, now) * 1e-9 : delta === 0;
      const numbers = [before, now, Math.abs(delta)];
      const [from, to, amount] = power ? SPICE.analog.inSameUnit(numbers, 'W').map(UA.nb) : numbers.map(String);
      items.push(h('div', { class: 'compare-row', 'data-metric': key },
        h('span', { class: 'compare-label', text: label }),
        h('span', { class: 'compare-values' }, h('span', { text: from }), ' → ', h('b', { text: to })),
        h('span', { class: 'compare-delta ' + (same ? 'same' : delta < 0 ? 'lower' : 'higher'),
          text: same ? tx('ui.result.same') : (delta < 0 ? '−' : '+') + amount })));
    }
    if (!items.length) return null;
    return h('section', { class: 'res-compare', testid: 'result-comparison' },
      h('div', { class: 'compare-head' }, tx('ui.result.comparison'),
        h('span', { text: tx('ui.result.change') })),
      items);
  }

  // ------------------------------------------------------------------ result overlay
  // riseBy: the time (performance.now() clock) by which the card's entrance must be over; run pacing
  // passes it so the card is fully shown within 2 s of the press. 0 / undefined = the plain 0.35 s rise.
  // starsBy: the time by which the last star must be fully lit. 0 / undefined = the plain star rhythm.
  function showResult(lvl, res, riseBy, starsBy) {
    closeResult();
    dismissToast(); // nothing floats over (or acts behind) a modal card
    const sw = lvl.mode === 'switch';
    const m = res.metrics || {}, p = res.par || {};
    const rowsDef = isAnalog(lvl) ? UA.resultRows() : isStage(lvl) ? UST.resultRows(lvl) : sw
      ? [['parts', tx('ui.result.parts'), '★'], ['transistors', tx('ui.result.transistors'), ''], ['staticRows', tx('ui.result.leakRows'), '★']]
      : [['parts', tx('ui.result.parts'), ''], ['cost', tx('ui.result.cost'), '★'], ['delay', tx('ui.result.delay'), '★']];
    const tbl = h('table', { class: 'res-tbl' },
      h('thead', null, h('tr', null, h('th', { text: tx('ui.result.metric') }), h('th', { class: 'n', text: tx('ui.result.yours') }), h('th', { class: 'n', text: tx('ui.result.par') }), h('th', { class: 'n', text: '' }))),
      h('tbody', null, rowsDef.map(([k, label, star, say]) => {   // say: how a number of the row is written (v1.6: watts)
        const mv = m[k], pv = p[k], num = say || String;
        const has = mv != null && pv != null;
        const ok = has && SPICE.Stars.meets(k, mv, pv);
        return h('tr', { 'data-row': k },
          h('td', null, label, star ? h('span', { class: ok ? 'amber' : 'muted', style: { fontSize: '12px', marginLeft: '6px' }, text: star }) : null),
          h('td', { class: 'n', text: mv == null ? '—' : num(mv) }),
          h('td', { class: 'n', text: pv == null ? '—' : num(pv) }),
          // only a row that carries a star asks for more: 零件数 in gate mode (and 晶体管 in switch mode) is
          // shown for information, and a result over the standard there costs nothing
          h('td', { class: 'n ' + (has ? (ok ? 'ok' : star ? 'no' : 'na') : 'na'), text: has ? (ok ? '✓' : tx(star ? 'ui.result.better' : 'ui.result.noStar')) : '' }));
      })));
    const stars = h('div', { class: 'res-stars', 'aria-label': tx('ui.stars.aria', { n: res.stars | 0 }) });
    const starEls = [0, 1, 2].map(() => { const s = h('span', { html: starSvg(true) }).firstChild; stars.appendChild(s); return s; });
    const builtinR = (lvl.locked || []).some(c => c && c.type === 'R');
    const rule = isAnalog(lvl) ? tx('ui.result.ruleAnalog') : isStage(lvl) ? tx('stage.rule', { a: rowsDef[0][1], b: rowsDef[1][1] }) : sw
      ? tx('ui.result.ruleSwitch') + ((p.staticRows | 0) > 0 && builtinR ? tx('ui.result.ruleBuiltinR') : '')
      : tx('ui.result.ruleGate');
    const next = nextAfter(lvl);
    const blocks = [];
    if (lvl.unlocks && SPICE.LIB[lvl.unlocks]) {
      const U = lib(lvl.unlocks), later = levels().slice(levels().indexOf(lvl) + 1);
      // A practice palette can offer the part even when a later board has it built in.
      const mounted = isBus(lvl) || later.some(l => (l.locked || []).some(c => c.type === lvl.unlocks));
      blocks.push(h('div', { class: 'res-block res-unlock' },
        h('div', { class: 'icon', html: partIcon(lvl.unlocks) }),
        h('div', null, h('div', { class: 'h', text: tx('ui.result.newPart', { name: U.name, type: lvl.unlocks }) }), h('p', { text: SPICE.partDesc(lvl.unlocks, lvl.mode) }),
          mounted ? h('p', { class: 'later', text: tx('ui.result.partFixed') }) :
            later.some(l => (l.palette || []).includes(lvl.unlocks)) ? null :
              h('p', { class: 'stored', text: tx('ui.result.partStored') }))));
    }
    // the level's side levels (支线练习关): one more block with a link, never a third button in the row below
    const sides = sidesOf(lvl);
    if (sides.length) {
      const sdone = sides.filter(x => S.save.done[x.id]).length;
      const goSide = sides.find(x => !S.save.done[x.id]) || sides[0];
      blocks.push(h('div', { class: 'res-block res-practice', testid: 'result-practice' },
        h('div', { class: 'h' }, h('span', { class: 'pad' }), tx('ui.result.practice', { n: sides.length })),
        h('p', null,
          sdone >= sides.length ? tx('ui.result.practiceDone') : tx('ui.result.practiceOffer', { n: sides.length }),
          h('button', { class: 'res-link', testid: 'practice', text: tx(sdone >= sides.length ? 'ui.result.practiceAgain' : sdone ? 'ui.result.practiceOn' : 'ui.result.practiceGo'), onclick: () => { Sound.play('click'); proceedAfterPass(lvl, goSide); } }))));
    }
    if (lvl.fact) blocks.push(h('div', { class: 'res-block res-fact' }, h('div', { class: 'h' }, h('span', { class: 'pad' }), tx('ui.result.fact')), h('p', null, keepTail(lvl.fact))));
    const nextBtn = h('button', { class: 'btn btn-primary btn-lg', testid: 'next', text: tx(next ? 'ui.result.next' : 'ui.result.finish'), onclick: () => { Sound.play('click'); proceedAfterPass(lvl); } });
    const retryBtn = h('button', { class: 'btn btn-lg', testid: 'retry', text: tx('ui.result.retry'), onclick: () => { Sound.play('click'); closeResult(); } });
    // the cue of a card that does not fit its screen (a phone on its side): it names what is further down and
    // scrolls there; hidden once the end of the card is in view. Not a tab stop: the card scrolls by itself.
    const moreNames = [lvl.unlocks ? tx('ui.result.blockPart') : '', sides.length ? tx('ui.result.blockPractice') : '', lvl.fact ? tx('ui.result.fact') : ''].filter(Boolean);
    // (a side level with no fact has no block at all, and its card can still be cut on a small screen: the cue is
    // always there, and then says only that there is more)
    const moreBtn = h('button', { class: 'res-more', testid: 'result-more', tabindex: '-1', hidden: true, 'aria-label': moreNames.length ? tx('ui.result.moreAriaList', { list: txList(moreNames) }) : tx('ui.result.moreAria') },
      h('span', { class: 'arr', 'aria-hidden': 'true', text: '▼' }), h('span', { class: 'lbl', text: !moreNames.length ? tx('ui.result.moreAny') : moreNames.length > 2 ? tx('ui.result.moreListEtc', { list: txList(moreNames.slice(0, 2)) }) : tx('ui.result.moreList', { list: txList(moreNames) }) }), h('span', { class: 'lbl-s', text: tx('ui.result.moreShort') }));
    const prevBest = bestStars(lvl.id);
    let note = rule + (prevBest > (res.stars | 0) ? tx('ui.result.best', { n: prevBest }) : '');
    if (isAnalog(lvl)) note = note.replace(/★ /g, '★\u00a0').replace(/ (\d+) /g, '\u00a0$1\u00a0');   // its rows end between the sentences (.an-words)
    const card = h('div', { class: 'res-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.result.aria') },
      h('div', { class: 'res-top' },
        h('div', { class: 'k', text: tierById(lvl.tier).name + ' ' + levelNo(lvl) + '  ' + lvl.title }),
        h('h2', { text: tx(lvl.stage === 'asm' ? 'ui.result.titleProgram' : isStage(lvl) ? 'stage.passed' : 'ui.result.title') })),
      stars,
      isStage(lvl) && res.message ? h('p', { class: 'stage-verdict', testid: 'stage-verdict', text: res.message }) : null,
      tbl,
      comparePass(rowsDef, m),
      h('p', { class: 'res-note' + (isAnalog(lvl) ? ' an-words' : ''), text: note }),
      blocks,
      h('div', { class: 'res-actions' }, moreBtn, retryBtn, nextBtn));
    // The row's layout is decided first, from the card's own width alone (never from the cue or from what
    // overflows), and the cue after it, with the layout fixed: in no layout does the cue make the row shorter,
    // so showing it cannot undo the reason it is shown (f5 RV-1: on a 360 px phone the two used to chase each
    // other every frame). offsetWidth: the border box, the same with or without a scrollbar.
    const fitRow = () => {
      if (S.resultEl !== el) return;
      const w = card.offsetWidth;
      if (!(w > 0)) return;
      card.classList.toggle('is-narrow', w < RES_NARROW_PX);
      card.classList.toggle('is-tiny', w < RES_TINY_PX);
    };
    // v1.1 f6 G8: on a narrow phone the card reaches the corner where the HUD buttons (说明 · 设置 · 声音) are, and
    // they lay over the level's name. While the card is under them they are not shown (they take no room in the
    // card, so nothing in it moves); they are back as soon as the card closes or no longer reaches them.
    const syncHud = () => {
      if (S.resultEl !== el || !S.hud) return;
      // the card's place in the layout (offset*), not where its entrance animation has it at this moment
      const o = el.getBoundingClientRect(), b = S.hud.getBoundingClientRect();
      const left = o.left + card.offsetLeft, top = o.top + card.offsetTop, w = card.offsetWidth, hh = card.offsetHeight;
      S.hud.classList.toggle('under-card', w > 0 && b.width > 0 && left < b.right && left + w > b.left && top < b.bottom && top + hh > b.top);
    };
    const syncMore = () => {
      fitRow();
      syncHud();
      if (!moreBtn || S.resultEl !== el) return;
      // more to see = the card can still scroll: the blocks (新零件、历史档案) are the last things above the sticky row
      // (8 px: with less left nothing is cut by the buttons; with 24 a block's last 19 px were, on a small phone)
      const on = card.scrollHeight - card.clientHeight - card.scrollTop > 8;
      if (moreBtn.hidden === on) { moreBtn.hidden = !on; card.classList.toggle('has-more', on); }
    };
    if (moreBtn) {
      moreBtn.addEventListener('click', () => {
        // to the first block; when that is already in place (a second press, tall blocks), on to the end of the card
        let top = blocks.length ? card.scrollTop + blocks[0].getBoundingClientRect().top - card.getBoundingClientRect().top - 10 : card.scrollHeight;
        if (top <= card.scrollTop + 4) top = card.scrollHeight;
        try { card.scrollTo({ top, behavior: (FAST || REDUCED) ? 'auto' : 'smooth' }); } catch (e) { card.scrollTop = top; }
      });
      card.addEventListener('scroll', syncMore, { passive: true });
    }
    // fitted now and again on the first frame, which is when the animation really starts. With less than
    // RISE_MIN_MS left (a slow device added the card late) there is no entrance: the card is shown at once.
    const fitRise = () => {
      if (!(riseBy > 0) || S.resultEl !== el) return;
      const left = riseBy - performance.now();
      if (left < RISE_MIN_MS) card.style.animation = 'none';
      else if (left < 350) card.style.animationDuration = Math.round(left) + 'ms';
    };
    const el = h('div', { class: 'overlay res', testid: 'result-pass' }, h('div', { class: 'backdrop' }), card);
    S.overlays.appendChild(el);
    S.resultEl = el; syncScore();
    placeSaveAlert();
    fitRise();
    if (riseBy > 0 && typeof requestAnimationFrame === 'function') requestAnimationFrame(fitRise);
    // the backstop: a slow device starts the entrance well after that first frame (the card's first paint is
    // heavy). Whatever is still left of it at riseBy is dropped, so the card is fully shown then.
    if (riseBy > 0) setTimeout(() => { if (S.resultEl === el) card.style.animation = 'none'; }, Math.max(0, riseBy - performance.now()));
    lightStars(el, starEls, res.stars | 0, starsBy);
    syncMore();
    if (typeof ResizeObserver === 'function') { try { const ro = new ResizeObserver(syncMore); ro.observe(card); el._ro = ro; } catch (e) { /* ignore */ } }
    window.addEventListener('resize', syncMore);
    el._off = () => window.removeEventListener('resize', syncMore);
    try { nextBtn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  // The stars carry their final class (lit / dim) from the start; the lighting is an animation on top, one star
  // after the other, pinned to the document's clock at the moment the card is added: a first paint that comes
  // late (a slow device) eats into the pops and does not push them back. At starsBy whatever is left is dropped.
  function lightStars(el, starEls, n, starsBy) {
    starEls.forEach((s, i) => s.classList.add(i < n ? 'lit' : 'dim'));
    if (FAST || REDUCED) return;
    const now = performance.now();
    const f = starsBy > 0 ? Math.min(1, (starsBy - now - STAR_LEAD_MS) / (2 * STAR_GAP_MS + STAR_POP_MS)) : 1;
    const gap = STAR_GAP_MS * f, pop = STAR_POP_MS * f;
    if (!(pop >= STAR_POP_MIN_MS) || typeof starEls[0].animate !== 'function') { if (n > 0) Sound.play('star'); return; }
    const dark = { opacity: 0.25, transform: 'scale(.7)', filter: 'drop-shadow(0 0 0 rgba(255,182,39,0))' };
    const anims = [];
    starEls.forEach((s, i) => {
      const cs = getComputedStyle(s);
      const end = { opacity: cs.opacity, transform: 'scale(' + (i < n ? 1 : 0.9) + ')', filter: i < n ? 'drop-shadow(0 0 12px rgba(255,182,39,.7))' : dark.filter };
      const frames = i < n
        ? [dark, Object.assign({}, end, { transform: 'scale(1.22)', offset: 0.55 }), end]
        : [dark, end];
      try {
        const a = s.animate(frames, { delay: STAR_LEAD_MS + i * gap, duration: pop, easing: 'ease-out', fill: 'backwards' });
        try { a.startTime = document.timeline.currentTime; } catch (e) { /* starts on the next frame instead */ }
        anims.push(a);
      } catch (e) { /* no animation: the star is simply shown */ }
      if (i < n) setTimeout(() => { if (S.resultEl === el) Sound.play('star'); }, STAR_LEAD_MS + i * gap);
    });
    if (starsBy > 0) setTimeout(() => { anims.forEach(a => { try { a.cancel(); } catch (e) { /* ignore */ } }); }, Math.max(0, starsBy - performance.now()));
  }
  function closeResult() {
    const el = S.resultEl;
    if (!el) return;
    if (el._ro) { try { el._ro.disconnect(); } catch (e) { /* ignore */ } }
    if (el._off) el._off();
    el.remove(); S.resultEl = null; syncScore();
    if (S.saveAlert && el.contains(S.saveAlert)) placeSaveAlert();
    if (S.hud) S.hud.classList.remove('under-card');
  }

  // ------------------------------------------------------------------ end card (r4 R-5)
  // The demo's closing moment, over the level list: shown once the ending has played for the first time (after
  // the last level's 完成, or 「继续游戏」 when the page was closed on that result card), and again from the
  // 「通关小结」 button of the level list. Not after a 重播 of 尾声 from 剧情回顾, which returns to the list of
  // scenes like any other replay. It uses the result overlay's slot (S.resultEl), so Tab stays inside it and any
  // screen change closes it; Esc, a click beside the card and both buttons close it: it never blocks anything.
  // Words of the interface only: the story's own text stays in text/story.zh-CN.json.
  function showEndCard(opener) {
    if (S.screen !== 'select') return;
    closeResult();
    dismissToast();
    const L = mainLevels(), total = L.length * 3;
    const SL = sideLevels(), sidePassed = SL.filter(l => S.save.done[l.id]).length;
    const got = L.reduce((a, l) => a + bestStars(l.id), 0);
    const full = L.filter(l => bestStars(l.id) >= 3).length;
    const passed = L.filter(l => S.save.done[l.id]).length; // fewer than all only with ?unlockall=1
    const close = () => {
      if (S.resultEl !== el) return;
      closeResult();
      const o = opener && opener.isConnected ? opener : S.host.querySelector('[data-testid="open-end-card"]');
      if (o) { try { o.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    };
    const logBtn = h('button', { class: 'btn btn-lg', testid: 'end-story-log', html: icon('scroll') + '<span>' + esc(tx('ui.storyLog.title')) + '</span>', onclick: () => {
      Sound.play('click'); closeResult();
      openStoryLog(S.host.querySelector('[data-testid="open-story-log"]'));
    } });
    const okBtn = h('button', { class: 'btn btn-primary btn-lg', testid: 'end-levels', text: tx('ui.title.levels'), onclick: () => { Sound.play('click'); close(); } });
    const card = h('div', { class: 'res-card end-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.end.title') },
      h('div', { class: 'res-top' },
        h('div', { class: 'k', text: 'SPICE · ' + tx('ui.end.kicker', { ver: VERSION_LABEL }) }),
        h('h2', { text: tx(story().nextTier ? 'ui.end.titleToCome' : 'ui.end.title') })),
      h('div', { class: 'end-total', testid: 'end-total', 'aria-label': tx('ui.end.totalAria', { got: got, total: total }) },
        h('span', { class: 'st', 'aria-hidden': 'true', html: starSvg(true) }), h('b', { text: String(got) }), h('span', { class: 'of', text: '/ ' + total })),
      h('p', { class: 'end-line', text: (passed >= L.length ? tx('ui.end.allPassed', { n: L.length, full: full }) : tx('ui.end.somePassed', { passed: passed, n: L.length, full: full })) + (got >= total ? tx('ui.end.allStars') : tx('ui.end.starsLeft', { n: total - got })) }),
      SL.length ? h('p', { class: 'end-line end-side', testid: 'end-side', text: tx(sidePassed >= SL.length ? 'ui.end.sideAll' : 'ui.end.sideSome', { passed: sidePassed, n: SL.length }) }) : null,
      h('p', { class: 'end-next', text: story().nextTier ? tx('ui.end.toCome', { tier: nextTierName() }) : tx('ui.end.next') }),
      h('div', { class: 'res-actions' }, logBtn, okBtn));
    const el = h('div', { class: 'overlay res end', testid: 'end-card' }, h('div', { class: 'backdrop', onclick: close }), card);
    // Esc closes it wherever the focus is (on the page after a click on the card's text, or on a HUD button),
    // but only while it is the card on top: with 设置 or 剧情回顾 open over it, Esc closes that one (onKey).
    // Capture phase, so this is decided before onKey closes anything.
    const onEsc = e => {
      if (e.key !== 'Escape' || e.isComposing || S.resultEl !== el || topOverlay() !== el) return;
      e.stopPropagation(); close();
    };
    document.addEventListener('keydown', onEsc, true);
    el._off = () => document.removeEventListener('keydown', onEsc, true);
    S.overlays.appendChild(el);
    S.resultEl = el; syncScore();
    Sound.play('pass');
    try { okBtn.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  // the scenes that follow a passed level: the printer's last page (v1.7, a level with `listing`), its after-dialogue,
  // the tier's closing scene, then a separate epilogue. Skipping the victory speech leaves the epilogue to watch.
  function passedSegs(level, next, side) {
    const st = story();
    const segs = level.listing ? [{ key: 'listing:' + level.id, listing: true }] : [];
    segs.push({ key: 'lvl:' + level.id + ':after', lines: level.dialogueAfter });
    if ((!next || next.tier !== level.tier) && st.tierOutro) segs.push({ key: 'tier:' + level.tier + ':outro', lines: st.tierOutro[level.tier] });
    const cut = !side && SPICE.Score.cutAfter(SPICE.CUTS, level, next);
    if (cut) segs.push({ key: cutKey(cut), cut, next });
    return segs;
  }
  async function playPassedScenes(level, next, side) {
    const token = S.levelToken, screen = S.screen;
    await playDialogue(passedSegs(level, next, side));
    if (!next && !side && token === S.levelToken && screen === S.screen && !modalOpen()) {
      await playDialogue([{ key: 'epilogue', lines: story().epilogue }]);
    }
  }
  // 「继续游戏」 with every level passed: the ending, if the page was closed on the last result card
  function playMissedEnding() {
    const L = mainLevels(), last = L[L.length - 1];
    if (!last || !S.save.done[last.id]) return;
    const first = endingUnseen(), token = S.levelToken;
    playPassedScenes(last, null).then(() => { if (first && S.levelToken === token && S.screen === 'select' && !modalOpen()) showEndCard(); });
  }
  // true when the ending is about to play for the first time (it does not play with ?nostory)
  function endingUnseen() { return !NOSTORY && !S.save.seen.epilogue && Array.isArray(story().epilogue) && story().epilogue.length > 0; }
  // 「下一关」 / 「完成」 on a result card; with `side` (the card's 支线练习 link): on to that side level instead.
  // The scenes after a main level play either way; a side level has none, and no transition starts or ends in one
  // (the part that flies into the 零件栏 is the main path's).
  async function proceedAfterPass(level, side) {
    const next = side || nextAfter(level);
    const main = nextMain(level); // the level after this one on the main path (the scenes go by it)
    if (isSide(level)) {
      closeResult();
      if (next) enterLevel(next.id, { story: true }); else showSelect();
      return;
    }
    // v1.1 level transition: keep a picture of the solved board (before the after-dialogue covers it)
    let snap = null;
    if (next && !side && !FAST && S.level === level && S.ed && SPICE.Transition && typeof SPICE.Transition.capture === 'function') {
      try { snap = SPICE.Transition.capture(S.ed); } catch (e) { warn('Transition.capture failed', e); }
    }
    closeResult();
    const token = S.levelToken;
    const ending = !main && !side && endingUnseen();
    await playPassedScenes(level, main, side);
    if (S.levelToken !== token || S.level !== level) return;
    if (next) enterLevel(next.id, { story: true, transition: snap ? { snap, from: level } : null });
    else { showSelect(); if (ending) showEndCard(); }
  }

  // ------------------------------------------------------------------ dialogue
  function normLine(ln) {
    if (typeof ln === 'string') return { who: 'narrator', text: ln };
    return { who: (ln && ln.who) || 'narrator', text: String((ln && ln.text) || '') };
  }
  // per-character delay of the typewriter at the player's text speed (settings); 0 = show the whole line at once
  function textSpeedMul() {
    if (FAST || REDUCED) return 0;
    const m = TEXT_SPEEDS[S.save.settings.textSpeed];
    return typeof m === 'number' ? m : 1;
  }
  // (a language written in letters needs two or three of them where Chinese needs one character: they come faster)
  function typeDelay(ch) { return ('，。！？…；：,.!?'.indexOf(ch) >= 0 ? 150 : (I18N.dense() ? 26 : 12)) * textSpeedMul(); }
  // one line of a transcript (回看 / 剧情回顾): the speaker's name in the speaker's colour, then the text
  function logLineEl(ln) {
    ln = normLine(ln);
    const C = obj(SPICE.CHARACTERS)[ln.who] || null;
    if (ln.who === 'narrator' || !C || !C.name) return h('p', { class: 'log-line narr', text: ln.text });
    // a name too long for the name column gets a row of its own (.wide-who): fitWho measures it in the page
    return h('p', { class: 'log-line' },
      h('b', { class: 'who', style: { color: C.color || '' }, text: C.name }),
      h('span', { class: 'said', text: ln.text }));
  }
  function logLinesEl(lines) {
    const box = h('div', { class: 'log-lines' });
    (lines || []).forEach(ln => box.appendChild(logLineEl(ln)));
    return box;
  }
  // ---- no 1–2 characters alone on the last row of a line of story text (any text pack). CSS asks for
  // text-wrap:pretty; where that is missing or not enough, the text box is narrowed by whole characters
  // (--orph, see dialogue.css) until the last row holds at least three.
  const ROW_SKIP = /[\s，。！？：；、…—～·“”‘’「」『』（）《》〈〉,.!?:;"'()~-]/; // not counted as characters of a row
  // true when the text in el runs over two or more rows and the last row holds fewer than three characters
  function lastRowShort(el) {
    const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes = [];
    while (tw.nextNode()) if (tw.currentNode.nodeValue) nodes.push(tw.currentNode);
    const r = document.createRange();
    let rowY = null, count = 0;
    for (let ni = nodes.length - 1; ni >= 0; ni--) {
      const node = nodes[ni], t = node.nodeValue;
      for (let i = t.length; i > 0;) {
        const lo = i > 1 && (t.charCodeAt(i - 1) & 0xfc00) === 0xdc00 && (t.charCodeAt(i - 2) & 0xfc00) === 0xd800; // a surrogate pair
        const from = i - (lo ? 2 : 1), ch = t.slice(from, i);
        i = from;
        r.setStart(node, from); r.setEnd(node, from + ch.length);
        const rect = r.getClientRects()[0];
        if (!rect || !(rect.width > 0)) continue; // collapsed white space
        const y = rect.top + rect.height / 2;
        if (rowY === null) rowY = y;
        else if (Math.abs(y - rowY) > rect.height * 0.6) return true; // reached the row above
        if (!ROW_SKIP.test(ch) && ++count > 2) return false;
      }
    }
    return false; // one row
  }
  // box: the element that carries --orph; textEl: the element whose text is measured
  function fitLastRow(box, textEl) {
    if (box.style.getPropertyValue('--orph')) box.style.removeProperty('--orph');
    if (!textEl.isConnected) return;
    // the rule counts characters: it is for text written without spaces (Chinese, Japanese). Text in words
    // wraps by the word, and text-wrap:pretty keeps a lone word off the last row where the browser can.
    if (!I18N.unspaced()) return;
    for (let n = 1; n <= 6; n++) {
      if (!lastRowShort(textEl)) return;
      box.style.setProperty('--orph', String(n));
    }
    if (lastRowShort(textEl)) box.style.removeProperty('--orph'); // no width helps: leave the line as it was
  }
  // a speaker's name that does not fit the name column (「Latot la Noitcif」, or a text pack's own name such as
  // 「OMEGA-7」) gets a row of its own above the text. Measured on the rendered name, never estimated: the
  // class is taken off every line first, then put on the lines whose name runs over its box. Where the name
  // runs in before the text (narrow screens, see dialogue.css) nothing can be cut and no line gets the class.
  function fitWho(lines) {
    const whos = [];
    lines.forEach(p => { p.classList.remove('wide-who'); const w = p.querySelector('.who'); if (w) whos.push(w); });
    const wide = whos.filter(w => {
      if (w.scrollWidth > w.clientWidth) return true;
      if (!(w.clientWidth > 0)) return false; // an inline name: no box of its own to run over
      const r = document.createRange();
      r.selectNodeContents(w);
      return r.getBoundingClientRect().width > w.getBoundingClientRect().width + 0.05; // under one pixel over
    });
    wide.forEach(w => w.parentNode.classList.add('wide-who'));
  }
  // every transcript line that is on screen under root (回看, an open scene of 剧情回顾)
  function fitLogLines(root) {
    if (!root || !root.isConnected) return;
    const lines = [].filter.call(root.querySelectorAll('.log-line'), p => p.getClientRects().length > 0);
    fitWho(lines); // first: a name on its own row changes nothing in the text column, but keep one order
    lines.forEach(p => { if (p.style.getPropertyValue('--orph')) p.style.removeProperty('--orph'); });
    lines.forEach(p => fitLastRow(p, p.querySelector('.said') || p));
  }
  // refit when the width of el changes (rotation, window size); returns the observer, or null
  function watchWidth(el, refit) {
    if (typeof ResizeObserver !== 'function') return null;
    let w = el.clientWidth;
    const ro = new ResizeObserver(() => { const now = el.clientWidth; if (now !== w) { w = now; refit(); } });
    ro.observe(el);
    return ro;
  }
  // a transcript (回看, 剧情回顾) is refitted when its width changes and when the window crosses the width at
  // which the name column appears or goes (dialogue.css; the card itself can keep its width across it)
  function watchLog(body) {
    const refit = () => fitLogLines(body);
    const ro = watchWidth(body, refit);
    let mq = null;
    try { mq = window.matchMedia('(min-width:820px)'); mq.addEventListener('change', refit); } catch (e) { mq = null; }
    return { disconnect() { if (ro) ro.disconnect(); if (mq) { try { mq.removeEventListener('change', refit); } catch (e) { /* ignore */ } } } };
  }
  // the characters of a line as the player sees them (a surrogate pair or an emoji sequence is one)
  function splitChars(text) {
    try {
      if (typeof Intl !== 'undefined' && Intl.Segmenter) return Array.from(new Intl.Segmenter(I18N.htmlLang(), { granularity: 'grapheme' }).segment(text), x => x.segment);
    } catch (e) { /* fall through */ }
    return Array.from(text);
  }
  function fitDialogueText() {
    const D = S.dlg;
    if (D && D.textEl.isConnected) fitLastRow(D.textEl, D.textEl);
  }
  // opts.replay (剧情回顾 → 重播): play the scene whatever the seen flags and ?nostory say, and mark nothing
  // The same boundary is reached from Next, a level chip, and Continue after a reload.
  // Only completing/skipping a movie marks it seen. A replay never writes progress.
  function cutKey(cut) { return 'film:' + cut.id; }
  function crossedCut(cut, next) {
    return !!(S.save.seen[cutKey(cut)] || S.save.seen['tier:' + next.tier + ':intro'] ||
      S.save.seen['lvl:' + next.id + ':before'] || S.save.done[next.id]);
  }
  function playFilm(cut, replay) {
    return new Promise(resolve => {
      const previous = document.activeElement;
      const done = reason => {
        S.film = null;
        if (!replay && reason !== 'cancel') { S.save.seen[cutKey(cut)] = true; persist(); }
        if (previous && previous.isConnected && reason !== 'cancel') previous.focus({ preventScroll: true });
        syncScore();
        resolve(reason);
      };
      const film = SPICE.Interludes.create(cut, { h, icon, tx, settings: S.save.settings, toggleMute, reduced: REDUCED, replay, done });
      S.film = film;
      dismissToast();
      S.overlays.appendChild(film.el);
      film.start();
    });
  }
  async function crossAct(segments, boundary, opts) {
    const token = S.levelToken, { cut, next } = boundary;
    const show = !crossedCut(cut, next);
    // At the radio tick the first film performs the closing broadcast. Keep the complete
    // manuscript for replay and use the spoken lines as a fallback if decoding fails.
    let tail;
    const head = segments.filter(s => s !== boundary).map(s => {
      if (!show || s.key !== 'tier:alu:outro' || !Array.isArray(s.lines)) return s;
      const radio = s.lines.findIndex(ln => ln.who === 'rewop');
      if (radio <= 0) return s;
      tail = { key: s.key, lines: s.lines.slice(radio) };
      return { key: s.key, lines: s.lines.slice(0, radio) };
    });
    await playDialogue(head, opts);
    if (!show || S.levelToken !== token) return;
    const why = await playFilm(cut, false);
    if (why === 'error' && tail && S.levelToken === token) await playDialogue([tail], { replay: true });
  }

  function playDialogue(segments, opts) {
    const replay = !!(opts && opts.replay);
    if (NOSTORY && !replay) return Promise.resolve();
    const boundary = !replay && (segments || []).find(seg => seg && seg.cut);
    if (boundary) return crossAct(segments, boundary, opts);
    const page = replay ? null : (segments || []).find(seg => seg && seg.listing);
    if (page) {
      const token = S.levelToken, rest = segments.filter(seg => seg !== page);
      return playListing(page.key).then(() => (S.levelToken === token ? playDialogue(rest, opts) : undefined));
    }
    const queue = [], keys = [];
    (segments || []).forEach(seg => {
      if (!seg || !Array.isArray(seg.lines) || !seg.lines.length) return;
      if (!replay && seg.key && S.save.seen[seg.key]) return;
      if (!replay && seg.key) keys.push(seg.key);
      // The prologue moves underground once the first broadcast is over.
      let city = seg.key === 'prologue';
      seg.lines.forEach((ln, i) => {
        const line = normLine(ln);
        const skyline = city || line.who === 'rewop' || seg.key === 'epilogue';
        queue.push(Object.assign(line, { src: ln, scene: seg.key, offset: i, count: seg.lines.length, artwork: skyline ? 'skyline' : 'workshop' }));
        if (line.who === 'rewop') city = false;
      });
    });
    if (!queue.length) return Promise.resolve();
    closeDialogue();
    return new Promise(resolve => {
      const D = { queue, keys, i: -1, typing: false, timer: 0, resolve, full: '', logEl: null, faces: {}, faceOf: null, escUntil: 0, escTimer: 0 };
      const portraitBox = h('div', { class: 'dlg-portrait' });
      const nameEl = h('div', { class: 'dlg-name' });
      // the text the player sees is typed out; a screen reader gets each line once, whole, from liveEl
      const textEl = h('div', { class: 'dlg-text', 'aria-hidden': 'true' });
      const liveEl = h('div', { class: 'dlg-live', 'aria-live': 'polite' });
      const noteEl = h('div', { class: 'dlg-live', role: 'status' }); // 「再按一次 Esc 跳过」 for screen readers
      const count = h('span', { class: 'count' });
      const log = h('button', { class: 'btn btn-ghost btn-sm', testid: 'dialogue-log', text: tx('ui.dlg.log'), title: tx('ui.dlg.logTitle'), 'aria-haspopup': 'dialog' });
      const skip = h('button', { class: 'btn btn-ghost btn-sm', testid: 'dialogue-skip', text: tx('ui.dlg.skip') });
      const next = h('button', { class: 'btn btn-sm', testid: 'dialogue-next', text: tx('ui.dlg.next') });
      const card = h('div', { class: 'dlg-card' }, nameEl, textEl, liveEl, noteEl, h('div', { class: 'dlg-actions' }, count, log, skip, next));
      const box = h('div', { class: 'dlg-box' }, portraitBox, card);
      const el = h('div', { class: 'overlay dlg', testid: 'dialogue', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.dlg.aria') }, h('div', { class: 'backdrop' }), box);
      Object.assign(D, { el, box, portraitBox, nameEl, textEl, liveEl, noteEl, count, next, skip, card, log });
      el.addEventListener('click', e => { if (e.target.closest('[data-testid="dialogue-skip"], [data-testid="dialogue-log"], .dlg-log')) return; dialogueNext(); });
      skip.addEventListener('click', e => { e.stopPropagation(); Sound.play('click'); closeDialogue(); });
      next.addEventListener('click', e => { e.stopPropagation(); dialogueNext(); });
      log.addEventListener('click', e => { e.stopPropagation(); Sound.play('click'); openDialogueLog(); });
      S.dlg = D;
      placeSaveAlert();
      dismissToast();
      S.overlays.appendChild(el);
      if (S.tut) S.tut.layer.hidden = true;
      dialogueNext();
      D.ro = watchWidth(card, fitDialogueText);
      try { next.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    });
  }
  // v1.7: the last page of the tier SPICE, once (listing.js). It takes the result card's place (S.resultEl), like the end
  // card: Tab stays inside it, and whatever closes it (its button, Esc, another screen) lets the scenes go on.
  function playListing(key) {
    if (S.save.seen[key] || FAST || !SPICE.Listing) return Promise.resolve();
    S.save.seen[key] = true; persist();
    closeResult(); dismissToast();
    // the HUD buttons give way when the paper reaches them (a phone on its side), as they do for a result card
    const grown = (paper, up) => {
      const a = paper.getBoundingClientRect(), b = S.hud ? S.hud.getBoundingClientRect() : null;
      if (b) S.hud.classList.toggle('under-card', a.top - up < b.bottom && a.right > b.left && a.left < b.right);
    };
    return new Promise(resolve => {
      const page = SPICE.Listing.build({ h, tx, Sound, still: REDUCED, grown }, SPICE.Listing.rows(mainLevels(), S.save), () => { if (S.resultEl === page.el) closeResult(); });
      const onEsc = e => {
        if (e.key !== 'Escape' || e.isComposing || topOverlay() !== page.el) return;
        e.stopPropagation(); closeResult();
      };
      document.addEventListener('keydown', onEsc, true);
      page.el._off = () => { document.removeEventListener('keydown', onEsc, true); page.stop(); resolve(); };
      S.overlays.appendChild(page.el);
      S.resultEl = page.el; syncScore();
      page.start();
    });
  }
  function dialogueNext() {
    const D = S.dlg; if (!D) return;
    if (D.logEl) return; // 回看 is open: the line stays where it is
    if (D.typing) { finishTyping(); return; }
    disarmSkip(D); // the player went on reading
    D.i++;
    if (D.i >= D.queue.length) { closeDialogue(); return; }
    if (D.i > 0) Sound.play('click');
    showDialogueLine();
  }
  function showDialogueLine() {
    const D = S.dlg, ln = D.queue[D.i];
    syncScore();
    SPICE.Display.attach(D.el.firstElementChild, ln.artwork);
    const C = obj(SPICE.CHARACTERS)[ln.who] || null;
    // a speaker's portrait is built once per scene and put back when that speaker talks again (showFace)
    let narr = ln.who === 'narrator' || !C;
    if (!narr) {
      if (!showFace(D, ln.who)) narr = true;
    }
    const color = (C && C.color) || '#8b97bd';
    D.box.className = 'dlg-box' + (narr ? ' narr' : '') + (!narr && ln.who !== 'delta' ? ' right' : '');
    D.box.style.setProperty('--who', color);
    D.portraitBox.hidden = narr;
    D.nameEl.replaceChildren();
    if (C && C.name) { D.nameEl.appendChild(h('b', { text: C.name })); if (C.title) D.nameEl.appendChild(h('span', { text: C.title })); }
    else if (!narr || ln.who !== 'narrator') { if (C && C.title) D.nameEl.appendChild(h('span', { text: C.title })); }
    D.count.textContent = (D.i + 1) + ' / ' + D.queue.length;
    D.next.textContent = tx(D.i === D.queue.length - 1 ? 'ui.dlg.ok' : 'ui.dlg.next');
    fx('setMood', ln.who === 'rewop' ? 'tense' : 'calm');
    clearTimeout(D.timer);
    D.portraitBox.classList.remove('talk');
    D.full = ln.text;
    // The whole line is laid out from the first character, one span per character; the ones not typed yet
    // are only not visible (.off). Typing changes nothing but that class, so no row and no character moves
    // while the line is typed. The caret is placed by its coordinates, after all the text: between two
    // letters it would take no room, but it would still part their kerning.
    D.chars = splitChars(ln.text);
    D.spans = D.chars.map(ch => h('span', { class: 'off', text: ch }));
    D.shown = 0;
    D.caret = h('i', { class: 'caret', hidden: true });
    D.textEl.replaceChildren.apply(D.textEl, D.spans.concat(D.caret));
    D.liveEl.textContent = ln.text;
    fitDialogueText();
    // 立即 (and ?fast=1 / reduced motion): the whole line at once, no typing sound
    if (!textSpeedMul()) { D.typing = true; finishTyping(); return; }
    D.typing = true;
    D.portraitBox.classList.add('talk');
    const tick = () => {
      if (S.dlg !== D || !D.typing) return;
      if (!textSpeedMul()) { finishTyping(); return; } // the speed was set to 立即 while this line was typing
      const n = ++D.shown;
      if (D.spans[n - 1]) D.spans[n - 1].className = '';
      placeCaret(D);
      if (n % 3 === 1) Sound.play('type');
      if (n >= D.chars.length) { finishTyping(); return; }
      D.timer = setTimeout(tick, typeDelay(D.chars[n - 1]));
    };
    tick();
  }
  // the caret sits right after the last typed character
  function placeCaret(D) {
    const last = D.spans[D.shown - 1];
    if (!last) { D.caret.hidden = true; return; }
    const r = last.getBoundingClientRect(), box = D.textEl.getBoundingClientRect();
    D.caret.hidden = false;
    D.caret.style.left = (r.right - box.left + 2) + 'px';
    D.caret.style.top = (r.top - box.top + (r.height - D.caret.offsetHeight) / 2) + 'px';
  }
  function finishTyping() {
    const D = S.dlg; if (!D) return;
    clearTimeout(D.timer);
    D.typing = false;
    if (D.spans) { D.spans.forEach(sp => { if (sp.className) sp.className = ''; }); D.shown = D.spans.length; D.caret.hidden = true; }
    D.portraitBox.classList.remove('talk');
  }
  // Esc on a dialogue does not skip at once (one stray Esc lost a whole scene): the first Esc arms the skip
  // and 「跳过」 reads 「再按一次 Esc 跳过」 for SKIP_ARM_MS; a second Esc in that time skips. A click on 「跳过」
  // skips at once, armed or not. For ESC_GUARD_MS after a panel over the dialogue closed (回看, 设置, 说明)
  // Esc does nothing at all: that is the second half of a double press meant for the panel.
  const SKIP_ARM_MS = 2000, ESC_GUARD_MS = 400;
  let escGuardUntil = 0;

  function guardDialogueEsc() { if (S.dlg) { escGuardUntil = performance.now() + ESC_GUARD_MS; disarmSkip(S.dlg); } }
  function disarmSkip(D) {
    if (!D || !D.escUntil) return;
    clearTimeout(D.escTimer);
    D.escUntil = 0;
    D.skip.textContent = tx('ui.dlg.skip');
    D.skip.classList.remove('armed');
    D.noteEl.textContent = '';
  }
  function dialogueEsc(e) {
    const D = S.dlg; if (!D) return;
    if (e && e.repeat) return;              // a held key is one press
    const t = performance.now();
    if (t < escGuardUntil) return;
    if (D.escUntil && t < D.escUntil) { closeDialogue(); return; }
    clearTimeout(D.escTimer);
    D.escUntil = t + SKIP_ARM_MS;
    D.skip.textContent = tx('ui.dlg.skipArmed');
    D.skip.classList.add('armed');
    D.noteEl.textContent = tx('ui.dlg.skipArmed');
    D.escTimer = setTimeout(() => disarmSkip(D), SKIP_ARM_MS);
  }
  function closeDialogue() {
    const D = S.dlg; if (!D) return;
    clearTimeout(D.timer);
    clearTimeout(D.escTimer);
    D.keys.forEach(k => { S.save.seen[k] = true; });
    persist();
    if (D.ro) D.ro.disconnect();
    if (D.logRo) D.logRo.disconnect();
    D.el.remove();
    S.dlg = null; syncScore();
    placeSaveAlert();
    if (S.tut) { S.tut.layer.hidden = false; placeTutorial(); }
    fx('setMood', S.sim && S.sim.status === 'short' ? 'tense' : 'calm');
    D.resolve();
  }

  // 回看: this scene's lines up to the current one, in a panel over the dialogue box. Closing it returns to the
  // same line (dialogueNext does nothing while it is open).
  function openDialogueLog() {
    const D = S.dlg; if (!D || D.logEl) return;
    if (D.typing) finishTyping(); // the current line is listed in full, so show it in full underneath as well
    const lines = D.queue.slice(0, D.i + 1);
    const close = h('button', { class: 'icon-btn', testid: 'dialogue-log-close', 'aria-label': tx('ui.dlg.logClose'), html: icon('close') });
    const body = h('div', { class: 'log-body', tabindex: '0' }, logLinesEl(lines));
    if (body.firstChild.lastChild) body.firstChild.lastChild.classList.add('now');
    const panel = h('div', { class: 'log-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.dlg.logAria') },
      h('div', { class: 'log-head' }, h('h2', { text: tx('ui.dlg.log') }), h('span', { class: 'log-count', text: (D.i + 1) + ' / ' + D.queue.length }), close),
      body);
    const wrap = h('div', { class: 'dlg-log', testid: 'dialogue-log-panel' }, h('div', { class: 'backdrop' }), panel);
    // a tap outside the card closes the panel; nothing in here may reach the overlay's click-to-advance handler
    wrap.addEventListener('click', e => { e.stopPropagation(); if (!e.target.closest('.log-card')) { closeDialogueLog(); } });
    close.addEventListener('click', e => { e.stopPropagation(); Sound.play('click'); closeDialogueLog(); });
    D.logEl = wrap;
    D.el.appendChild(wrap);
    fitLogLines(body);
    D.logRo = watchLog(body);
    body.scrollTop = body.scrollHeight; // newest at the bottom, in view
    try { close.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function closeDialogueLog() {
    const D = S.dlg; if (!D || !D.logEl) return;
    if (D.logRo) { D.logRo.disconnect(); D.logRo = null; }
    D.logEl.remove(); D.logEl = null;
    guardDialogueEsc();
    // the focus goes to 「继续」, not back to 「回看」: Space / Enter then carries on with the dialogue
    try { D.next.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }

  // ------------------------------------------------------------------ settings
  const SPEED_KEYS = ['slow', 'normal', 'fast', 'instant'];
  // a real line of the story for the text-speed preview (from the active text pack)
  function previewLine() {
    const st = story(), all = [];
    const take = arr => { if (Array.isArray(arr)) arr.forEach(l => { const n = normLine(l); if (n.who === 'delta' && n.text) all.push(n.text); }); };
    take(st.prologue);
    levels().forEach(l => { take(l.dialogueBefore); take(l.dialogueAfter); });
    // (in another language the preview is this one line as that language has it)
    const motto = tx('ui.settings.motto');
    if (I18N.lang !== I18N.ZH || all.some(t => t.indexOf(motto) >= 0)) return motto;
    const fit = all.filter(t => t.length >= 8 && t.length <= 26);
    return fit[0] || all[0] || motto;
  }
  function resolutionDescription() {
    const scale = SPICE.Display.scale();
    return tx('ui.settings.resolutionDesc', { w: Math.round(innerWidth * scale), h: Math.round(innerHeight * scale) });
  }
  function openSettings(opener) {
    if (S.setEl) { closeSettings(); return; }
    S.setOpener = opener || S.gearBtn;
    dismissToast();
    const P = { timer: 0, text: previewLine() };
    const delta = obj(SPICE.CHARACTERS).delta || { name: 'Δ', color: '#ffb627' };
    const prevText = h('span', { class: 'said' });
    const preview = h('p', { class: 'set-preview log-line', testid: 'text-speed-preview', 'aria-hidden': 'true' },
      h('b', { class: 'who', style: { color: delta.color || '' }, text: delta.name || 'Δ' }), prevText);
    const typePreview = () => {
      clearTimeout(P.timer);
      if (!textSpeedMul()) { prevText.textContent = P.text; return; }
      let n = 0;
      const tick = () => {
        if (!S.setEl || !prevText.isConnected) return;
        if (!textSpeedMul()) { prevText.textContent = P.text; return; }
        n++;
        prevText.textContent = P.text.slice(0, n);
        if (n >= P.text.length) return;
        prevText.appendChild(h('span', { class: 'caret' }));
        P.timer = setTimeout(tick, typeDelay(P.text[n - 1]));
      };
      tick();
    };
    const speedBtns = {};
    const seg = h('div', { class: 'seg', role: 'group', 'aria-label': tx('ui.settings.speed') });
    const setSpeed = k => {
      S.save.settings.textSpeed = k; persistSetting('textSpeed');
      for (const key in speedBtns) speedBtns[key].setAttribute('aria-pressed', String(key === k));
      typePreview();
    };
    SPEED_KEYS.forEach(k => {
      const label = tx('ui.settings.speed.' + k);
      const b = h('button', { class: 'seg-btn', testid: 'text-speed-' + k, text: label, 'aria-pressed': String(S.save.settings.textSpeed === k), onclick: () => { Sound.play('click'); setSpeed(k); } });
      speedBtns[k] = b; seg.appendChild(b);
    });
    const speedNote = (FAST || REDUCED) ? h('p', { class: 'set-note', text: tx(REDUCED && !FAST ? 'ui.settings.speedReduced' : 'ui.settings.speedFast') }) : null;

    const sw = h('button', { class: 'switch', testid: 'settings-sound', role: 'switch', 'aria-checked': String(!!S.save.settings.sound), 'aria-label': tx('ui.settings.sound'), onclick: toggleMute },
      h('span', { class: 'sw-track' }, h('span', { class: 'sw-knob' })), h('span', { class: 'sw-label', text: tx(S.save.settings.sound ? 'ui.switch.on' : 'ui.switch.off') }));
    S.soundSwitch = sw;

    const settings = S.save.settings;
    const volumes = ['master', 'music', 'effects'].map(key => {
      const value = h('span', { class: 'volume-value', 'aria-hidden': 'true' });
      const slider = h('input', { type: 'range', min: 0, max: 100, step: 1, value: settings[key],
        testid: 'volume-' + key, 'aria-label': tx('ui.settings.' + key) });
      function paint() {
        value.textContent = slider.value + '%';
        slider.style.setProperty('--fill', value.textContent);
        slider.setAttribute('aria-valuetext', value.textContent);
      }
      slider.addEventListener('input', () => {
        settings[key] = slider.valueAsNumber;
        paint(); Sound.mix(); persistSetting(key);
      });
      slider.addEventListener('change', () => { if (key !== 'music') Sound.play('wire'); });
      paint();
      return h('label', { class: 'volume-line' }, h('span', { text: tx('ui.settings.' + key) }), slider, value);
    });
    const resolutionInfo = h('p', { class: 'set-desc', testid: 'resolution-info', text: resolutionDescription() });
    const resolution = h('select', { class: 'set-lang', testid: 'resolution', 'aria-label': tx('ui.settings.resolution') },
      SPICE.Display.modes.map(mode => h('option', { value: mode, selected: settings.resolution === mode,
        text: mode === 'auto' ? tx('ui.settings.auto') : (Number(mode) * 16 / 9) + ' × ' + mode })));
    resolution.addEventListener('change', () => {
      settings.resolution = resolution.value;
      SPICE.Display.set(settings.resolution);
      resolutionInfo.textContent = resolutionDescription();
      fx('resize'); edCall('resize'); persistSetting('resolution'); Sound.play('click');
    });

    // 剧情回顾 is not offered while a dialogue is on screen (回看 is there; a replay would cut the scene short)
    const logBtn = S.dlg ? null : h('button', { class: 'btn btn-sm', testid: 'settings-story-log', html: icon('scroll') + '<span>' + esc(tx('ui.storyLog.title')) + '</span>', onclick: () => { Sound.play('click'); closeSettings(true); openStoryLog(S.gearBtn); } });

    // 语言: the languages of this build, by their own names. The word "Language" stays next to the title in
    // every language but English, so a player who cannot read the current one still finds the list.
    const langs = I18N.languages();
    const langSel = h('select', { class: 'set-lang', testid: 'settings-lang', 'aria-label': tx('ui.settings.lang') + ' / Language' },
      langs.map(l => { const o = h('option', { value: l.id, text: l.name, lang: l.id }); if (l.id === I18N.lang) o.selected = true; return o; }));
    if (I18N.lang === I18N.PSEUDO) langSel.insertBefore(h('option', { value: I18N.PSEUDO, text: 'Pseudo (test)', selected: true }), langSel.firstChild);
    langSel.addEventListener('change', () => { Sound.play('click'); setLanguage(langSel.value); });
    const langTitle = tx('ui.settings.lang');
    const langSec = h('section', { class: 'set-sec set-row set-lang-sec', testid: 'settings-lang-sec' },
      h('div', null,
        h('h3', null, h('span', { class: 'set-globe', 'aria-hidden': 'true', html: icon('globe') }), langTitle, /^language$/i.test(langTitle) ? null : h('span', { class: 'set-lang-en', lang: 'en', text: 'Language' })),
        h('p', { class: 'set-desc', text: tx(langs.length > 1 ? 'ui.settings.langDesc' : 'ui.settings.langOnly') })),
      langSel);

    const close = h('button', { class: 'icon-btn', testid: 'settings-close', 'aria-label': tx('ui.settings.close'), html: icon('close'), onclick: () => { Sound.play('click'); closeSettings(); } });
    const card = h('div', { class: 'set-card' },
      h('div', { class: 'man-head' }, h('h2', null, iconEl('gear'), tx('ui.settings.title')), close),
      h('div', { class: 'set-body' },
        langSec,
        h('section', { class: 'set-sec set-row' },
          h('div', null, h('h3', null, iconEl('monitor'), tx('ui.settings.resolution')),
            resolutionInfo), resolution),
        h('section', { class: 'set-sec mixer' },
          h('div', { class: 'set-row' }, h('div', null, h('h3', null, iconEl('sound'), tx('ui.settings.sound')),
            h('p', { class: 'set-desc', text: tx('ui.settings.soundDesc') })), sw),
          volumes),
        h('section', { class: 'set-sec' },
          h('h3', null, iconEl('textSpeed'), tx('ui.settings.speed')),
          h('p', { class: 'set-desc', text: tx('ui.settings.speedDesc') }),
          seg, preview, speedNote),
        logBtn ? h('section', { class: 'set-sec set-row' },
          h('div', null, h('h3', null, iconEl('scroll'), tx('ui.storyLog.title')), h('p', { class: 'set-desc', text: tx('ui.settings.storyLogDesc') })),
          logBtn) : null,
        canReset() ? h('section', { class: 'set-sec set-row set-reset' },
          h('div', null, h('h3', { text: tx('ui.reset.progress') }),
            h('p', { class: 'set-desc', text: tx('ui.reset.local') })),
          h('button', { class: 'btn btn-sm btn-danger', testid: 'reset-progress', text: tx('ui.title.reset'),
            'aria-haspopup': 'dialog', onclick: e => confirmReset(e.currentTarget) })) : null));
    const el = h('div', { class: 'overlay set', testid: 'settings', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.settings.title') }, h('div', { class: 'backdrop', onclick: () => closeSettings() }), card);
    S.overlays.appendChild(el);
    S.setEl = el; S.setPreview = P;
    placeSaveAlert();
    typePreview();
    try { close.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function closeSettings(noFocus) {
    if (!S.setEl) return;
    if (!noFocus && S.setEl._cancelReset) { S.setEl._cancelReset(); return; }
    if (S.setPreview) clearTimeout(S.setPreview.timer);
    S.setEl.remove(); S.setEl = null; S.setPreview = null; S.soundSwitch = null;
    placeSaveAlert();
    guardDialogueEsc();
    if (noFocus) return;
    refreshIdleMenu();
    // back to what is on top now: the dialogue (Space / Enter must carry on with it, not reopen 设置), else the gear
    const D = S.dlg;
    const back = D ? (D.logEl ? D.logEl.querySelector('[data-testid="dialogue-log-close"]') : D.next) : S.setOpener;
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  // ------------------------------------------------------------------ story log (剧情回顾)
  // every scene of the story, in story order: { key (save.seen key, CONTRACT §8), label, lines }
  function storyScenes() {
    const st = story(), L = levels(), out = [];
    const add = (key, label, lines) => { if (Array.isArray(lines) && lines.length) out.push({ key, label, lines }); };
    add('prologue', tx('ui.scene.prologue'), st.prologue);
    tiers().forEach(t => {
      add('tier:' + t.id + ':intro', tx('ui.scene.intro', { name: t.name }), obj(st.tierIntro)[t.id]);
      L.filter(l => l.tier === t.id).forEach(l => {
        const name = tx('ui.scene.level', { tier: t.name, num: pad2(l.num), title: l.title });
        add('lvl:' + l.id + ':before', tx('ui.scene.intro', { name: name }), l.dialogueBefore);
        add('lvl:' + l.id + ':after', tx('ui.scene.after', { name: name }), l.dialogueAfter);
      });
      add('tier:' + t.id + ':outro', tx('ui.scene.outro', { name: t.name }), obj(st.tierOutro)[t.id]);
      const last = mainLevels().filter(l => l.tier === t.id).at(-1);
      const next = last && nextMain(last);
      const cut = SPICE.Score.cutAfter(SPICE.CUTS, last, next);
      // Existing saves may have gone beyond this boundary before movies were added.
      if (cut && crossedCut(cut, next)) {
        const lines = cut.cues.map((_, i) => {
          const q = SPICE.Interludes.subtitle(cut, i, tx);
          return { who: 'narrator', text: q.who ? q.who + ' · ' + q.text : q.text };
        });
        out.push({ key: cutKey(cut), label: SPICE.Interludes.label(cut, tx), cut, lines });
      }
    });
    add('epilogue', tx('ui.scene.epilogue'), st.epilogue);
    return out;
  }
  function seenScenes() { return storyScenes().filter(sc => sc.cut || S.save.seen[sc.key]); }
  // opener: the button that gets the focus back when the log closes
  function openStoryLog(opener) {
    closeStoryLog(true);
    dismissToast();
    const scenes = seenScenes();
    const body = h('div', { class: 'slog-body' });
    if (!scenes.length) {
      body.appendChild(h('div', { class: 'slog-empty', testid: 'story-log-empty' },
        h('p', { class: 't', text: tx('ui.storyLog.empty') }),
        h('p', { text: tx('ui.storyLog.emptyDesc') })));
    }
    scenes.forEach((sc, i) => {
      const panelId = uid('slog');
      const head = h('button', { class: 'slog-head', 'aria-expanded': 'false', 'aria-controls': panelId },
        h('span', { class: 'chev', 'aria-hidden': 'true', html: icon('back') }),
        h('span', { class: 'lbl', text: sc.label }),
        h('span', { class: 'n', text: sc.cut ? SPICE.Interludes.duration(sc.cut) : tx('ui.storyLog.lines', { n: sc.lines.length }) }));
      const panel = h('div', { class: 'slog-panel', id: panelId, hidden: true });
      const item = h('div', { class: 'slog-item' + (sc.cut ? ' slog-film' : ''), testid: 'story-scene-' + sc.key, 'data-key': sc.key }, head, panel);
      head.addEventListener('click', () => {
        Sound.play('click');
        const open = panel.hidden;
        if (open && !panel.firstChild) { // built on first use
          const replay = h('button', { class: 'btn btn-sm btn-amber', testid: 'story-replay-' + sc.key, html: icon('play') + '<span>' + esc(tx(sc.cut ? 'ui.film.watch' : 'ui.storyLog.replay')) + '</span>', 'aria-label': tx('ui.storyLog.replayAria', { name: sc.label }) });
          replay.addEventListener('click', () => { Sound.play('click'); replayScene(sc, replay); });
          panel.append(logLinesEl(sc.lines), h('div', { class: 'slog-acts' }, replay));
        }
        panel.hidden = !open;
        head.setAttribute('aria-expanded', String(open));
        if (open) fitLogLines(panel);
        if (open && item.scrollIntoView) { try { item.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ } }
      });
      body.appendChild(item);
    });
    const close = h('button', { class: 'icon-btn', testid: 'story-log-close', 'aria-label': tx('ui.storyLog.close'), html: icon('close'), onclick: () => { Sound.play('click'); closeStoryLog(); } });
    const card = h('div', { class: 'man-card slog-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.storyLog.title') },
      h('div', { class: 'man-head' }, h('h2', { text: tx('ui.storyLog.title') }),
        scenes.length ? h('span', { class: 'slog-total', text: tx('ui.storyLog.seen', { n: scenes.length }) }) : null, close),
      body);
    const el = h('div', { class: 'overlay man slog', testid: 'story-log' }, h('div', { class: 'backdrop', onclick: () => closeStoryLog() }), card);
    S.overlays.appendChild(el);
    S.logEl = el; S.logOpener = opener || null;
    S.logRo = watchLog(body);
    try { close.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function closeStoryLog(noFocus) {
    if (!S.logEl) return;
    if (S.logRo) { S.logRo.disconnect(); S.logRo = null; }
    S.logEl.remove(); S.logEl = null;
    const o = S.logOpener; S.logOpener = null;
    if (!noFocus && o && o.isConnected) { try { o.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  function storyLogOpen() { return !!(S.logEl && !S.logEl.hidden); }
  // 重播: the scene again in the dialogue player. Nothing is marked or unlocked and no level starts; the log
  // steps aside while it plays and comes back afterwards.
  async function replayScene(sc, btn) {
    const el = S.logEl;
    if (!el || S.dlg || S.film) return;
    el.hidden = true;
    if (sc.cut) await playFilm(sc.cut, true);
    else await playDialogue([{ key: sc.key, lines: sc.lines }], { replay: true });
    if (S.logEl !== el) return; // closed meanwhile (the player left the screen)
    el.hidden = false;
    if (btn && btn.isConnected) { try { btn.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }

  // ------------------------------------------------------------------ tutorial
  function maybeStartTutorial(level) {
    const steps = level.tutorial;
    if (!Array.isArray(steps) || !steps.length || S.save.seen['tut:' + level.id]) return;
    startTutorial(level, steps);
  }
  // A requested toggle can be the very first action, with no component or wire to undo.
  // The clocks and momentary buttons of sequential levels keep their own live state.
  function tutSwitchEdit() {
    const T = S.tut;
    if (T && !T.advancing && !isSeq(S.level) && T.steps[T.i].until === 'toggled') histNote(S.circuit, null, true);
  }
  // A board alone cannot tell us which explanation was read or skipped, or which
  // intermediate edit a stage was asking for. Keep those details in this visit's
  // undo stack only. A naturally finished guide can still be rewound until the
  // player leaves, passes the level or closes the guide explicitly.
  function tutCheckpoint(first) {
    const T = S.tut, done = S.hist && S.hist.finishedGuide;
    if (!T && !done) return null;
    // An advance may be waiting for its 450 ms pause. The action already happened.
    const i = first ? 0 : T ? T.i + (T.advancing ? 1 : 0) : done.i;
    const skipped = first ? {} : Object.assign({}, (T || done).skipped);
    const frame = { i, skipped };
    if (!isSeq(S.level) && S.level.tutorial.some(step => step.until === 'toggled')) {
      frame.inputs = Object.assign({}, S.inputs);
      if (first) for (const name of Object.keys(frame.inputs)) frame.inputs[name] = 0;
    }
    return frame;
  }
  function tutRestore(frame) {
    if (!frame || (!S.tut && !S.hist.finishedGuide)) return false;
    if (frame.inputs && Object.keys(frame.inputs).some(k => frame.inputs[k] !== S.inputs[k])) {
      S.inputs = Object.assign({}, frame.inputs);
      simulateLive();
    }
    const level = S.level, steps = level.tutorial;
    if (frame.i >= steps.length) { endTutorial(true, frame); return true; }
    const key = 'tut:' + level.id;
    if (S.save.seen[key]) { delete S.save.seen[key]; persist(); }
    startTutorial(level, steps, frame);
    return true;
  }
  function startTutorial(level, steps, frame) {
    endTutorial(false);
    // A new visit resumes from the board. Undo/redo has the exact previous step.
    const i0 = frame ? frame.i : tutResumeIndex(steps);
    if (i0 >= steps.length) { S.save.seen['tut:' + level.id] = true; persist(); return; }
    const layer = h('div', { class: 'tut-layer' + (isAnalog(level) ? ' analog' : isStage(level) ? ' stage-tut' : '') });
    const ring = h('div', { class: 'tut-ring', hidden: true });
    const arrow = h('div', { class: 'tut-arrow hidden' });
    const bubble = h('div', { class: 'tut-bubble', testid: 'tutorial', role: 'dialog', 'aria-label': tx('ui.tut.aria') });
    layer.append(ring, arrow, bubble);
    S.overlays.appendChild(layer);
    S.tut = { level, steps, i: i0, layer, ring, arrow, bubble, advancing: false, poll: 0, hl: null, view: 'ok', pos: null, skipped: Object.assign({}, frame && frame.skipped) };
    S.tut.poll = setInterval(placeTutorial, 120);
    showStep();
  }
  function canvasTarget(t) { return typeof t === 'string' && !isStage(S.level) && /^(input|output|pin|comp):/.test(t); }
  function domTarget(t) {
    const R = S.ref;
    if (!t || !R.root) return null;
    if (t.indexOf('palette:') === 0) return R.pal ? R.pal[t.slice(8)] || null : null;
    if (isStage(S.level) && !/^(run|netlist|hint|truth)$/.test(t)) return edCall('target', t) || null;
    if (isAnalog(S.level)) { const el = UA.target(t); if (el) return el; }   // 'scan', 'truth'
    if (isBus(S.level)) { const el = UP.target(t); if (el) return el; }      // 'rom:XROM.3'
    switch (t) {
      case 'run': return R.run;
      case 'netlist': return R.net;
      case 'truth': return R.truth;
      case 'hint': return R.hint;
      case 'delete': return R.del;
    }
    return null;
  }
  // 'wire:IN:A.P-OUT:Y.P' -> ['IN:A.P', 'OUT:Y.P'] (split at the first '-' after the first pin's dot)
  function wireSpec(until) {
    if (typeof until !== 'string' || until.indexOf('wire:') !== 0) return null;
    const spec = until.slice(5), d = spec.indexOf('-', Math.max(0, spec.indexOf('.')));
    return d > 0 ? [spec.slice(0, d), spec.slice(d + 1)] : null;
  }
  // v1.5 play test (P1): the inputs A and B of a gate are alike, and on a phone they lie 13 to 15 px apart inside one ring.
  // A bubble asks for 「IN:R.P-X1.A」; a player whose finger lands on X1.B has done just as well, but the guide stood
  // still, and a later bubble sent the next wire to the input that was taken: a short circuit. So the guide follows
  // the player: when more of its wires are on the board with A and B of a part exchanged than as they are written,
  // it goes on with the two exchanged (the step counts as done, and the ring goes to the input that is still free).
  // Read from the circuit each time: nothing to remember, nothing to undo.
  const TUT_TWINS = ['AND', 'OR', 'NAND', 'NOR', 'XOR', 'XNOR', 'HA', 'FA'];
  function tutTwin(key) {
    const m = /^(.+)\.([AB])$/.exec(key || '');
    if (!m || !S.level) return null;
    const c = ((S.circuit && S.circuit.comps) || []).concat(S.level.locked || []).find(x => x.id === m[1]);
    return c && TUT_TWINS.indexOf(c.type) >= 0 ? m[1] + '.' + (m[2] === 'A' ? 'B' : 'A') : null;
  }
  function tutSwapped(id, steps) {
    let asWritten = 0, exchanged = 0;
    steps.forEach(st => {
      const p = wireSpec(st && st.until); if (!p) return;
      const i = p.findIndex(k => k.indexOf(id + '.') === 0 && tutTwin(k)); if (i < 0) return;
      if (pinsConnected(p[i], p[1 - i])) asWritten++;
      if (pinsConnected(tutTwin(p[i]), p[1 - i])) exchanged++;
    });
    return exchanged > asWritten;
  }
  function tutPin(key, steps) { const t = tutTwin(key); return t && tutSwapped(t.slice(0, t.lastIndexOf('.')), steps) ? t : key; }
  // the wire a step asks for, and the target it points at, as things stand on the player's board
  function tutWire(step, steps) { const p = wireSpec(step && step.until); return p && p.map(k => tutPin(k, steps)); }
  function tutAim(step, steps) {
    const t = (step && step.target) || null;
    if (isStage(S.level) && S.ed && S.ed.view && S.ed.view.guideTarget) return S.ed.view.guideTarget(step) || t;
    return typeof t === 'string' && t.indexOf('pin:') === 0 ? 'pin:' + tutPin(t.slice(4), steps) : t;
  }
  // Does the circuit already satisfy a step? true/false for steps about the circuit (placed:, wire:),
  // null for steps that wait for an action (next, toggled, ran, netlist, …).
  // v1.4: a tutorial that places the same type again (alu-1: four FAs) counts: its n-th 'placed:FA' step holds
  // once n FAs are on the board, so the second one is not taken as done by the first
  // v1.6: 'value:R1' (a value was changed) is true once the value is another one than the part came with, never false
  function tutStepState(step, steps) {
    const u = (step && step.until) || '', list = steps || (S.tut && S.tut.steps) || [], cast = tutCast(list);
    // v1.8: a stage says whether the step is reached; a step that was reached stays done (never false)
    if (isStage(S.level)) { if (u.indexOf('work:') !== 0) return null; try { return SPICE.Stage.reached(S.level, S.circuit, u.slice(5)) ? true : null; } catch (e) { warn('Stage.reached failed', e); return null; } }
    if (u.indexOf('data:') === 0) return isBus(S.level) ? UP.filled(u) : null;   // v1.8: a line of the program store
    if (u === 'placed' || u.indexOf('placed:') === 0) {
      const type = u.slice(7);
      const at = list.indexOf(step), nth = at < 0 ? 1 : list.slice(0, at + 1).filter(st => st && st.until === u).length;
      const role = cast && cast.roles.filter(r => r.type === type)[nth - 1];
      if (role) return !!cast.plays[role.id];
      return ((S.circuit && S.circuit.comps) || []).filter(c => !type || c.type === type).length >= nth;
    }
    if (cast && u.indexOf('value:') === 0) {
      const id = castPart(cast, u.slice(6)), c = ((S.circuit && S.circuit.comps) || []).find(x => x.id === id);
      return c && c.value != null && c.value !== (S.level.defaults || {})[c.type] ? true : null;
    }
    const pair = cast ? wireSpec(u) : tutWire(step, list);
    if (!pair) return null;
    return cast ? pinsConnected(castPin(cast, pair[0]), castPin(cast, pair[1])) : pinsConnected(pair[0], pair[1]);
  }
  // ---- v1.6: who plays R1? (the guides of the analog levels, CONTRACT §8)
  // The steps name the parts of the reference circuit (R1, R2, C1). On the player's board another part may stand in that
  // place (placed in another order, or placed again after a deletion), and a resistor or a capacitor has no front: it may
  // be wired the other way round. tutCast(steps) gives these roles to the parts that the wires so far suit best:
  //   { roles: [{ id: 'R1', type: 'R' }], plays: { R1: { id: 'R2', type: 'R', turn: true } } }   (nobody plays it: not in plays)
  // On every other level a step means exactly what it says: null.
  const TUT_ENDS = { R: ['1', '2'], C: ['1', '2'] };   // the two pins of such a part are the same
  function tutCast(steps) {
    if (!isAnalog(S.level)) return null;
    const T = S.tut && S.tut.steps === steps ? S.tut : null, old = T && T.cast;
    if (old && old.circuit === S.circuit && old.sim === S.sim) return old;
    const type = {}, roles = [], comps = (S.circuit && S.circuit.comps) || [];
    ((S.level.solution && S.level.solution.comps) || []).forEach(c => { type[c.id] = c.type; });
    steps.forEach(st => [st.target, st.until].join(' ').replace(/[A-Z]+\d+/g, id => { if (type[id] && !roles.some(r => r.id === id)) roles.push({ id: id, type: type[id] }); return id; }));
    const wires = steps.map(st => wireSpec(st.until)).filter(Boolean), cast = { roles: roles, plays: {}, circuit: S.circuit, sim: S.sim };
    const now = { plays: {} }, taken = {};
    let best = -1;
    // most wires first; then the first roles before the later ones; then the names and the way round they have
    const score = () => wires.reduce((a, w, k) => a + (pinsConnected(castPin(now, w[0]), castPin(now, w[1])) ? 1000 - k : 0), 0) +
      roles.reduce((a, r, k) => { const p = now.plays[r.id]; return a + (p ? (roles.length - k) * 10 + (p.id === r.id ? 3 : 0) + (p.turn ? 0 : 1) : 0); }, 0);
    const give = (i) => {
      if (i === roles.length) { const s = score(); if (s > best) { best = s; cast.plays = Object.assign({}, now.plays); } return; }
      const r = roles[i];
      comps.filter(c => c.type === r.type && !taken[c.id]).slice(0, 5).forEach(c => {
        taken[c.id] = true;
        (TUT_ENDS[r.type] ? [false, true] : [false]).forEach(turn => { now.plays[r.id] = { id: c.id, type: r.type, turn: turn }; give(i + 1); });
        delete now.plays[r.id]; delete taken[c.id];
      });
      give(i + 1);
    };
    give(0);
    if (T) T.cast = cast;
    return cast;
  }
  // the player's part in a role, and the pin of a role ('R1.2'), in the names of the board; null: nobody plays it
  function castPart(cast, id) { return cast.plays[id] ? cast.plays[id].id : null; }
  function castPin(cast, key) {
    const d = key.lastIndexOf('.'), id = key.slice(0, d), pin = key.slice(d + 1), p = cast.plays[id];
    if (/^(IN|OUT):|^(VDD|GND)$/.test(id)) return key;
    return p ? p.id + '.' + (p.turn ? TUT_ENDS[p.type][1 - TUT_ENDS[p.type].indexOf(pin)] : pin) : null;
  }
  // 「放一个电阻」, tapped in the 零件栏: it lands where the reference has that part, so the board of a guided level looks as
  // it is told (the second resistor under the first, on its way to GND). null: the editor looks for a free spot.
  function tutSpot(type) {
    const T = S.tut, step = T && T.steps[T.i], cast = T && tutCast(T.steps);
    if (!cast || !step || step.until !== 'placed:' + type) return null;
    const nth = T.steps.slice(0, T.i + 1).filter(st => st.until === step.until).length, role = cast.roles.filter(r => r.type === type)[nth - 1];
    const c = role && S.level.solution.comps.find(q => q.id === role.id);
    return c ? { x: c.x, y: c.y } : null;
  }
  // The step on show, in the names of this board: what it points at and what it waits for.
  // 「点一下圈出的电阻，换一档数值」: once that part is selected, the step points at the value strip.
  function tutNow(T) {
    const step = (T && T.steps[T.i]) || {}, cast = T ? tutCast(T.steps) : null;
    if (!cast) return T && step.target ? Object.assign({}, step, { target: tutAim(step, T.steps) }) : step;
    const part = id => castPart(cast, id) || id, pin = key => castPin(cast, key) || key;
    let target = step.target || null, until = step.until || 'next';
    if (/^pin:/.test(target)) target = 'pin:' + pin(target.slice(4));
    else if (/^comp:/.test(target)) target = 'comp:' + part(target.slice(5));
    const w = wireSpec(until);
    if (w) until = 'wire:' + pin(w[0]) + '-' + pin(w[1]);
    else if (until.indexOf('value:') === 0) {
      until = 'value:' + part(until.slice(6));
      const sel = S.selection;
      if (sel && sel.kind === 'comp' && target === 'comp:' + sel.id && until === 'value:' + sel.id) target = 'strip';
    }
    return { text: step.text, target: target, until: until };
  }
  // Where to start: right after the last circuit step that is already done, unless an earlier circuit
  // step is not (then there). An empty circuit starts at 0.
  function tutResumeIndex(steps) {
    let last = -1;
    steps.forEach((st, i) => { if (tutStepState(st, steps) === true) last = i; });
    if (last < 0) return 0;
    for (let i = 0; i <= last; i++) if (tutStepState(steps[i], steps) === false) return i;
    return last + 1;
  }
  // first earlier circuit step that no longer holds (part deleted, wire removed, netlist edit), or -1;
  // steps the player skipped on purpose (跳过这一步) stay skipped
  function tutBrokenBefore(T) {
    for (let i = 0; i < T.i; i++) if (!T.skipped[i] && tutStepState(T.steps[i], T.steps) === false) return i;
    return -1;
  }
  function showStep() {
    const T = S.tut; if (!T) return;
    const back = tutBrokenBefore(T);
    if (back >= 0) T.i = back;
    // v1.6: 「点一下圈出的电阻」 is asked of a player who has nothing selected; a part just placed often is
    if (/^value:/.test((T.steps[T.i] || {}).until) && !UA.busy()) edCall('select', null);
    const step = tutNow(T);
    const target = step.target || null;
    showTabFor(target);
    tutPoint(T, step);
    tutUndock(T);
    tutReveal(target);
    T.view = tutView(tutTarget(target));
    T.pos = null;
    renderTutBubble();
    T.layer.hidden = !!S.dlg;
    tutRunSync();
    placeTutorial();
    // the step may already be done (restored circuit, or the player was ahead of the tutorial)
    tutCheckState(true);
  }
  // the ring on the board (the editor's, around a canvas target) and what else the step brings on the screen
  function tutPoint(T, step) {
    const target = step.target || null, hl = canvasTarget(target) ? target : null;
    // v1.4: the two ends of the wire the step asks for go along, so a close-up can show both (editor.setHighlight)
    T.hlAlso = hl ? (tutWire(step, T.steps) || []).map(k => 'pin:' + k) : null;
    edCall('setHighlight', hl, T.hlAlso);
    T.hl = hl;
    T.at = target;
    if (isAnalog(S.level)) UA.guide(step);
    if (isBus(S.level)) UP.guide(step);   // cpu-2: the switches it asks for open
  }
  function renderTutBubble() {
    const T = S.tut; if (!T) return;
    const step = tutNow(T);
    const u = step.until || 'next';
    const last = T.i === T.steps.length - 1;
    let note = null, go = null;
    if (T.view === 'hidden') {
      // the player switched to another tab: say where the step is and offer the way back
      const want = tabForTarget(step.target), name = tabName(S.level, want);
      note = h('div', { class: 'note', text: tx('ui.tut.inTab', { tab: name }) });
      go = h('button', { class: 'btn btn-sm btn-primary', testid: 'tutorial-goto', text: tx(want === 'main' ? 'ui.tut.backTo' : 'ui.tut.switchTo', { tab: name }) });
      go.addEventListener('click', () => { Sound.play('click'); setTab(want); setTimeout(placeTutorial, 30); });
    } else if (T.view === 'offscreen') {
      note = h('div', { class: 'note', text: tx('ui.tut.offscreen') });
      go = h('button', { class: 'btn btn-sm btn-primary', testid: 'tutorial-goto', text: tx('ui.tool.fitAria') });
      go.addEventListener('click', () => { Sound.play('click'); edCall('showTarget'); setTimeout(placeTutorial, 30); });
    }
    const nextBtn = h('button', { class: 'btn btn-sm ' + (u === 'next' && !go ? 'btn-primary' : 'btn-ghost'), testid: 'tutorial-next', text: tx(u === 'next' ? (last ? 'ui.tut.gotIt' : 'ui.tut.next') : 'ui.tut.skipStep') });
    nextBtn.addEventListener('click', () => { Sound.play('click'); tutAdvance(true); });
    const skipBtn = h('button', { class: 'btn btn-ghost btn-sm', testid: 'tutorial-skip', 'aria-label': tx('ui.tut.close'), title: tx('ui.tut.close'), text: tx('ui.tut.close') });
    skipBtn.addEventListener('click', () => { Sound.play('click'); endTutorial(true); });
    const count = (T.i + 1) + '/' + T.steps.length;
    T.instruction = h('div', { class: 'txt', 'data-count': count, text: step.text || '' });
    T.guideSize = null;
    T.instruction.addEventListener('scroll', () => markGuideScroll(T), { passive: true });
    T.bubble.replaceChildren();
    append(T.bubble, [
      h('div', { class: 'step', 'data-count': count }, h('span', { class: 'pad amber' }), tx('ui.tut.step', { i: T.i + 1, n: T.steps.length })),
      T.instruction,
      note,
      h('div', { class: 'acts' }, u !== 'next' && !go ? h('span', { class: 'wait', text: tx('ui.tut.auto') }) : null, skipBtn, nextBtn, go)]);
    T.bubble.setAttribute('data-target', step.target || '');
    T.bubble.setAttribute('data-until', u);
    T.bubble.setAttribute('data-view', T.view);
  }
  // ---- bringing the step's target into view (O-1)
  // the scrolling boxes around an element, innermost first (the 任务 panel's scroller, the 零件栏 row …)
  function scrollBoxes(el) {
    const out = [];
    for (let p = el && el.parentElement; p && p !== document.body && p !== document.documentElement; p = p.parentElement) {
      let cs; try { cs = getComputedStyle(p); } catch (e) { continue; }
      const y = /(auto|scroll)/.test(cs.overflowY) && p.scrollHeight > p.clientHeight + 1;
      const x = /(auto|scroll)/.test(cs.overflowX) && p.scrollWidth > p.clientWidth + 1;
      if (x || y) out.push({ el: p, x, y });
    }
    return out;
  }
  function scrollBoxBy(box, dx, dy) {
    if (!dx && !dy) return;
    const l = box.scrollLeft + dx, t = box.scrollTop + dy;
    try { box.scrollTo({ left: l, top: t, behavior: 'instant' }); } catch (e) { box.scrollLeft = l; box.scrollTop = t; }
  }
  // Scroll the step's target to the middle of its scrolling box (a target taller than the box: its top at
  // the top of the box); a canvas target that was panned or zoomed out of the canvas: fit the view.
  // Called once when a step shows (and when its tab comes back, or the window changes size), not on every
  // poll: afterwards the player scrolls as they like.
  function tutReveal(target) {
    if (!target) return;
    if (canvasTarget(target)) {
      if (tutTarget(target).offscreen) edCall('showTarget');
      return;
    }
    const el = domTarget(target);
    if (!el || !el.isConnected || !el.offsetParent) return;
    // A pinned editor stays in sight while its contents scroll independently.
    if (isStage(S.level)) {
      for (let n = el; n && n !== S.ref.canvasWrap; n = n.parentElement) {
        if (getComputedStyle(n).position === 'sticky') return;
      }
    }
    scrollBoxes(el).forEach(sb => {
      const box = sb.el, cb = box.getBoundingClientRect(), b = el.getBoundingClientRect();
      const top = cb.top + box.clientTop, left = cb.left + box.clientLeft;
      let dx = 0, dy = 0;
      if (sb.y) dy = b.height <= box.clientHeight ? (b.top + b.height / 2) - (top + box.clientHeight / 2) : b.top - top - 6;
      if (sb.x) dx = b.width <= box.clientWidth ? (b.left + b.width / 2) - (left + box.clientWidth / 2) : b.left - left - 6;
      scrollBoxBy(box, Math.round(dx), Math.round(dy));
    });
  }
  // the part of a DOM target that the step is about: for the 真值表 the table itself (not its heading or tip)
  function tutFocusEl(target) {
    const el = domTarget(target);
    if (!el) return null;
    return target === 'truth' ? el.querySelector('.tt-wrap, .an-paper') || el : el;
  }
  // the docked look (and the compact bubble and table that may come with it) off
  function tutDockOff(T) {
    T.dock = null;
    T.bubble.classList.remove('dock', 'slim');
    if (T.dense) { T.dense.classList.remove('tut-dense'); T.dense.style.removeProperty('--tut-row'); T.dense = null; }
  }
  function tutUndock(T) { tutDockOff(T); T.noDock = false; }
  // the box a DOM target scrolls in: the nearest one that scrolls up and down, else the 任务 column itself
  function tutDockBox(el) {
    const sb = scrollBoxes(el).filter(b => b.y)[0];
    if (sb) return sb.el;
    const info = S.ref.info && S.ref.info.querySelector('.scroll');
    return info && info.contains(el) ? info : null;
  }
  // What the player reads in the 任务 column, as rects with a weight k, cut to the part of the column that
  // is on screen: the brief and the goal count double (2), the 真值表 1 (0.4 for its section + 0.6 for the
  // table), the heading and tip around the table and the star goals 0.4.
  function tutReads(runStep = false) {
    const box = S.ref.info && S.ref.info.querySelector('.scroll');
    const shown = e => e && e.isConnected && e.offsetParent;
    const out = [];
    if (!shown(box)) return out;
    const cb = box.getBoundingClientRect();
    const cut = (e, k) => {
      const b = e.getBoundingClientRect(), y0 = Math.max(b.top, cb.top), y1 = Math.min(b.bottom, cb.bottom);
      if (y1 > y0 && b.width > 0) out.push({ x: b.left, y: y0, w: b.width, h: y1 - y0, k });
    };
    Array.prototype.forEach.call(box.children, e => {
      if (!shown(e)) return;
      cut(e, e.classList.contains('brief') || e.classList.contains('goal') ? 2 : 0.4);
      const tw = e.classList.contains('truth') ? e.querySelector('.tt-wrap, .an-paper') : null;
      // The last truth-table row is needed to check the wiring before Run.
      if (tw) cut(tw, runStep && tw.classList.contains('tt-wrap') ? 1.6 : 0.6);
    });
    return out;
  }
  // Docked: the bubble (wider and flatter, class dock) sits at the top or bottom edge of the box its target
  // scrolls in, and the box is scrolled once so the target starts right under it (or ends right above it).
  //  - No place beside the target is free (a 真值表 that fills the 任务 tab on a phone on its side): the top
  //    edge, or the bottom edge when that shows more of the target.
  //  - Every free place lies on the brief or the goal (a phone held upright; T.dock.alt = what that place
  //    costs): the edge that shows more of the target, then the one that hides less of what the player
  //    reads; 'reject' when that is no better than the free place.
  // When the target still does not fit beside the bubble, the bubble becomes one flat bar (class slim, wide
  // screens only), and after that the rows of the 真值表 get lower for this step (class tut-dense on its
  // section, row height in --tut-row, never under 24 px), so that every row is on screen; the row height is
  // worked out again when only the window's height changes (f5 OR-1).
  // Returns { left, top, r (rect of the focus element) }, 'reject', or null when there is nothing to dock to.
  function tutDockPlace(T, target, minTop, M) {
    const el = domTarget(target), focus = tutFocusEl(target);
    if (!el || !focus || !el.isConnected) return null;
    const box = tutDockBox(el);
    if (!box) return null;
    const vw = window.innerWidth, vh = window.innerHeight;
    let GAP = T.dense ? 6 : 10;   // the compact table sits closer to the bubble: 4 px more for its rows
    const cb = box.getBoundingClientRect(), lo = Math.min(cb.bottom, vh);
    let bw, bh, left, topY, botY;
    const size = () => {
      bw = T.bubble.offsetWidth; bh = T.bubble.offsetHeight;
      left = clamp(cb.left + cb.width / 2 - bw / 2, M, Math.max(M, vw - bw - M));
      topY = clamp(minTop, M, Math.max(M, vh - bh - M)); botY = Math.max(topY, vh - bh - M);
    };
    size();
    const seen = (top) => {   // how much of the focus element shows outside the bubble
      const f = focus.getBoundingClientRect();
      const a = Math.max(f.top, cb.top, 0), b = Math.min(f.bottom, lo);
      const cut = Math.max(0, Math.min(b, top + bh) - Math.max(a, top));
      return Math.max(0, b - a) - cut;
    };
    const cost = (top) => tutReads().reduce((a, p) => a + p.k * Math.max(0, Math.min(left + bw, p.x + p.w) - Math.max(left, p.x)) * Math.max(0, Math.min(top + bh, p.y + p.h) - Math.max(top, p.y)), 0);
    const aim = (where) => {
      const f = focus.getBoundingClientRect();
      if (where === 'top') scrollBoxBy(box, 0, Math.round(f.top - (topY + bh + GAP)));
      else scrollBoxBy(box, 0, Math.round(f.height <= botY - GAP - Math.max(cb.top, minTop) ? f.bottom - (botY - GAP) : f.top - Math.max(cb.top, minTop) - 4));
    };
    // The rows of the 真值表 made lower for this step, as tall as the room beside the bubble allows: 24 px (a row
    // is tapped on this step) to 30 px. Where even 24 px rows do not all fit, the table scrolls in its panel.
    const roomFor = (where) => (where === 'bottom' ? (botY - 6) - Math.max(cb.top, minTop) : lo - Math.max(cb.top, topY + bh + 6)) - 4;
    const denseRows = (where) => {
      const tb = focus.querySelector('tbody'), rows = tb ? tb.querySelectorAll('tr').length : 0;
      if (!rows) return;
      el.classList.add('tut-dense'); T.dense = el;
      el.style.setProperty('--tut-row', '24px');
      const tbh = tb.getBoundingClientRect().height;
      const head = focus.getBoundingClientRect().height - tbh;   // all but the rows
      const extra = Math.max(0, tbh / rows - 24);                // the line between two rows
      el.style.setProperty('--tut-row', clamp(Math.floor((roomFor(where) - head) / rows - extra), 24, 30) + 'px');
    };
    if (!T.dock.where) {
      const st0 = box.scrollTop, alt = T.dock.alt;
      const full = () => focus.getBoundingClientRect().height;
      const pick = () => {
        aim('top');
        const a = seen(topY), ca = cost(topY);
        let where = 'top', got = a, c = ca;
        // A translated brief can be taller than the table's spare space.
        // Compare both edges even if there was no undocked position.
        const compare = alt != null || (target === 'truth' && vw < 600);
        if (compare || a < Math.min(full(), lo - topY - bh - GAP) - 1) {
          // Measure the bottom position with the same scroll space it will
          // have after placement. A long translation can need that last row.
          const pad = target === 'truth' && vw < 600;
          if (pad) tutPadInfo(T, left, botY, bw, bh);
          aim('bottom');
          const b = seen(botY), cbm = cost(botY);
          if (b > a + 1 || (compare && b >= a - 1 && cbm < ca - 1)) { where = 'bottom'; got = b; c = cbm; }
          else {
            if (pad) tutPadInfo(null);
            aim('top');
          }
        }
        return { where, got, c };
      };
      let res = pick();
      if (res.got < full() - 1 && vw >= 600) { T.bubble.classList.add('slim'); size(); res = pick(); }
      if (res.got < full() - 1 && target === 'truth' && focus.querySelector('tbody tr')) {
        GAP = 6;
        denseRows('top');
        res = pick();
      }
      if (alt != null && res.c >= alt - 1) { scrollBoxBy(box, 0, st0 - box.scrollTop); return 'reject'; }
      T.dock.where = res.where; T.dock.vh = vh;
    } else if (T.dock.vh !== vh && target === 'truth') {
      // f5 OR-1: only the height changed (a browser bar came or went) while the bubble is docked at the 真值表.
      // The rows are fitted to the new height; the panel is not scrolled (N7: the player may be reading elsewhere).
      T.dock.vh = vh;
      // The table is compact only while its usual rows do not fit in the room beside the bubble (wherever the
      // panel is scrolled to): a taller window gives the usual rows back.
      if (T.dense) { T.dense.classList.remove('tut-dense'); T.dense.style.removeProperty('--tut-row'); T.dense = null; }
      if (focus.getBoundingClientRect().height > roomFor(T.dock.where) + 1) denseRows(T.dock.where);
    }
    const f = focus.getBoundingClientRect();
    return { left, top: T.dock.where === 'top' ? topY : botY, r: { x: f.left, y: f.top, w: f.width, h: f.height } };
  }
  // O-2: no bubble (ring, arrow) over the board while a run plays; it is back when the run is over and
  // the step goes on
  function tutRunSync() {
    const T = S.tut; if (!T) return;
    const on = !!S.running, was = T.layer.classList.contains('tut-run');
    if (on === was) return;
    // N2: a hidden layer cannot keep the keyboard focus; remember which bubble button had it …
    if (on) { const a = document.activeElement; T.runFocus = a && T.bubble.contains(a) ? a.getAttribute('data-testid') : null; }
    // v1.6: a player who was ahead of the guide of an analog level and has passed it needs no more bubbles
    else if (isAnalog(S.level) && S.lastResult && S.lastResult.passed) { endTutorial(true); return; }
    T.layer.classList.toggle('tut-run', on);
    // f6 G7d: the editor's own ring around a canvas target goes with the bubble, and comes back with it
    if (T.hl) edCall('setHighlight', on ? null : T.hl, T.hlAlso);
    // … and give it back when the bubble is back, unless the player (or a card) took the focus meanwhile
    if (!on && T.runFocus) {
      const b = T.bubble.querySelector('[data-testid="' + T.runFocus + '"]'), a = document.activeElement;
      T.runFocus = null;
      if (b && !modalOpen() && (!a || a === document.body)) { try { b.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
    }
  }
  // Keep tutorial controls out of the hint page. On phones the two views may share the entire screen.
  function tutYield(T, left, top, bw, bh) {
    const hc = S.ref.hintCard;
    let on = false;
    if (hc && hc.isConnected && !hc.hidden && hc.offsetParent) {
      const c = hc.getBoundingClientRect();
      on = left < c.right && left + bw > c.left && top < c.bottom && top + bh > c.top;
    }
    // v1.6: the same for the 打印纸 that a short phone lays over the board while a finger is on the value strip
    const p = !on && isAnalog(S.level) ? UA.peekRect() : null;
    if (p) on = left < p.right && left + bw > p.left && top < p.bottom && top + bh > p.top;
    if (on === T.layer.classList.contains('tut-yield')) return;
    if (on && T.bubble.contains(document.activeElement)) { try { document.activeElement.blur(); } catch (e) { /* ignore */ } }
    T.layer.classList.toggle('tut-yield', on);
  }
  // the bubble's rect while it is on screen (toasts and the part tooltip keep clear of it), or null
  function tutBubbleRect() {
    const T = S.tut;
    if (!T || T.layer.hidden || !T.bubble.isConnected || T.layer.classList.contains('tut-run') || T.layer.classList.contains('tut-yield')) return null;
    const b = T.bubble.getBoundingClientRect();
    return b.width > 0 && b.height > 0 ? { x: b.left, y: b.top, w: b.width, h: b.height } : null;
  }
  // Where a tutorial target is, and whether the player can see it now:
  //   { rect }                 on screen
  //   { rect:null, hidden }    its panel is on another tab (or the canvas has no size)
  //   { rect:null, offscreen } a canvas target panned/zoomed out of the canvas (at = where it is)
  //   { rect:null }            no target, or it does not exist (e.g. a deleted part)
  function tutTarget(target) {
    if (!target) return { rect: null };
    if (S.ref.tabs && !tabShown(tabForTarget(target))) return { rect: null, hidden: true };
    if (canvasTarget(target)) {
      const host = S.ref.canvasHost;
      const hb = host && host.isConnected ? host.getBoundingClientRect() : null;
      if (!hb || hb.width < 2 || hb.height < 2) return { rect: null, hidden: true };
      const r = edCall('getScreenRect', target);
      if (!r || !isFinite(r.x) || !isFinite(r.y)) return { rect: null };
      const rect = { x: r.x, y: r.y, w: r.w || 0, h: r.h || 0 };
      const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
      if (cx < hb.left || cx > hb.right || cy < hb.top || cy > hb.bottom) return { rect: null, offscreen: true, at: rect };
      return { rect };
    }
    const el = domTarget(target);
    if (!el || !el.isConnected) return { rect: null };
    const b = el.getBoundingClientRect();
    if (!b.width && !b.height) return { rect: null };
    return { rect: { x: b.left, y: b.top, w: b.width, h: b.height } };
  }
  function tutView(tg) { return tg.hidden ? 'hidden' : tg.offscreen ? 'offscreen' : 'ok'; }
  function tutTargetRect(target) { const tg = tutTarget(target); return tg.rect || tg.at || null; }
  // bottom of the level header + tab bar: the bubble never covers navigation
  function navBottom() {
    const R = S.ref;
    if (!R.root || !R.root.isConnected) return 0;
    let b = 0;
    R.root.querySelectorAll('.lv-head, .lv-tabs, .lv > .save-alert').forEach(e => { const r = e.getBoundingClientRect(); if (r.height > 0) b = Math.max(b, r.bottom); });
    return b;
  }
  // screen rects of the parts on the board (IO, rails, locked and player parts): the bubble avoids them
  function partRects() {
    const lvl = S.level;
    if (!lvl || !S.ed) return [];
    const ids = [];
    (lvl.inputs || []).forEach(n => ids.push('IN:' + n));
    (lvl.outputs || []).forEach(n => ids.push('OUT:' + n));
    if (lvl.rails) ids.push('VDD', 'GND');
    (lvl.locked || []).forEach(c => ids.push(c.id));
    const fixed = ids.length;   // from here on: the player's own parts (own: true)
    ((S.circuit && S.circuit.comps) || []).forEach(c => ids.push(c.id));
    const out = [];
    ids.forEach((id, i) => { const r = edCall('getScreenRect', 'comp:' + id); if (r && isFinite(r.x) && r.w > 0 && r.h > 0) out.push({ x: r.x, y: r.y, w: r.w, h: r.h, own: i >= fixed }); });
    // a switch's or a lamp's pin sits at the end of a long stub, well outside its box: it takes presses too
    ids.slice(0, fixed).forEach(id => {
      if (id.indexOf('IN:') !== 0 && id.indexOf('OUT:') !== 0) return;
      const r = edCall('getScreenRect', 'pin:' + id + '.P');
      if (r && isFinite(r.x)) out.push({ x: r.x, y: r.y, w: Math.max(r.w, 1), h: Math.max(r.h, 1), own: false });
    });
    return out;
  }
  // On touch screens the native scroll bar is hidden until you start scrolling.
  function markGuideScroll(T) {
    const p = T.instruction;
    if (!p || !T.bubble.classList.contains('beside')) return;
    T.bubble.classList.toggle('more-up', p.scrollTop > 1);
    T.bubble.classList.toggle('more-down', p.scrollHeight - p.clientHeight - p.scrollTop > 1);
  }
  // A portrait screen can put the whole board between a goal chip and a tool
  // bar. Find the largest vertical gap still clear of the step's controls.
  function fitPhoneGuide(T, step, r, view, portrait, vw, vh) {
    const stage = isStage(S.level), goal = S.ref.goalChip;
    // A skipped placement can leave the value strip on screen before its part exists.
    const active = portrait && !T.dock && view === 'ok' && (stage ? !!r : goal && goal.offsetParent);
    const side = active && stage && r.h > vh / 3 ? Math.max(r.x, vw - r.x - r.w) - 26 : 0;
    if (side >= 244) T.bubble.style.setProperty('--guide-width', Math.floor(side) + 'px');
    else T.bubble.style.removeProperty('--guide-width');
    if (!active || side >= 244) {
      T.bubble.classList.remove('beside');
      T.layer.classList.remove('board-tut');
      T.guideSize = null;
      return null;
    }
    const bar = S.ref.main && S.ref.main.querySelector('.toolbar');
    const start = goal && goal.offsetParent ? goal.getBoundingClientRect().bottom + 6 : navBottom() + 6;
    const end = bar && bar.offsetParent ? bar.getBoundingClientRect().top - 2 : vh - 10;
    const blocks = [];
    const avoid = (b, pad) => { if (b) blocks.push([b.y - pad, b.y + b.h + pad]); };
    avoid(r, canvasTarget(step.target) ? 16 : 6);
    const pair = tutWire(step, T.steps);
    if (pair) pair.forEach(k => avoid(tutTarget('pin:' + k).rect, 6));
    const room = isAnalog(S.level) ? UA.guideRoom(step) : step.keep && stageRoom(step);
    if (room) room.ban.forEach(e => {
      if (typeof e === 'string') avoid(tutTarget(e).rect, 2);
      else if (e && e.offsetParent) {
        const b = e.getBoundingClientRect();
        blocks.push([b.top - 1, b.bottom + 1]);
      }
    });
    let cursor = start, y = start, space = 0;
    blocks.push([end, end]);
    blocks.sort((a, b) => a[0] - b[0]).forEach(([top, bottom]) => {
      if (top <= end && top - cursor > space) { y = cursor; space = top - cursor; }
      cursor = Math.max(cursor, bottom);
    });
    // Keep the normal buttons when they fit. Cache both heights so that the
    // position timer never disturbs a player scrolling a long instruction.
    if (!T.guideSize || T.guideSize.vw !== vw || T.guideSize.vh !== vh) {
      T.bubble.classList.remove('beside');
      T.layer.classList.remove('board-tut');
      const normal = T.bubble.offsetHeight;
      T.layer.classList.toggle('board-tut', !stage);
      T.guideSize = { vw, vh, normal, small: T.bubble.offsetHeight };
    }
    const small = T.guideSize.normal > space;
    T.layer.classList.toggle('board-tut', !stage && small);
    const beside = small && T.guideSize.small > space;
    T.bubble.classList.toggle('beside', beside);
    if (beside) {
      T.bubble.style.setProperty('--guide-space', Math.max(52, Math.floor(space)) + 'px');
      markGuideScroll(T);
    }
    return { top: y, bottom: y + space };
  }
  function placeTutorial() {
    let T = S.tut; if (!T || T.layer.hidden) return;
    tutRunSync();
    T = S.tut; if (!T) return;
    const step = tutNow(T);
    const target = step.target || null;
    if (T.at !== target && !S.running) { tutPoint(T, step); tutUndock(T); }   // v1.6: the part is selected now: on to its value strip
    const vw = window.innerWidth, vh = window.innerHeight, M = 10, G = 16;
    // A new window size: place the bubble afresh. Only a new layout (rotation, or the tabs coming or going)
    // brings the target back into view (N7): a browser bar or an on-screen keyboard changes the height
    // again and again, and must not pull the panel back while the player reads elsewhere.
    if (T.vw !== vw || T.vh !== vh) {
      const mode = (vw > vh ? 'L' : 'P') + (S.ref.tabs && S.ref.tabs.info && S.ref.tabs.info.offsetParent ? 't' : '');
      if (T.vw != null) {
        T.pos = null;
        if (mode !== T.mode) { tutUndock(T); tutReveal(target); }
      }
      T.vw = vw; T.vh = vh; T.mode = mode;
    }
    let tg = tutTarget(target);
    const view = tutView(tg);
    if (view !== T.view) {
      const back = T.view === 'hidden' && view === 'ok';   // the player came back to the step's tab
      T.view = view; T.pos = null; tutUndock(T); renderTutBubble();
      if (back) { tutReveal(target); tg = tutTarget(target); }
    }
    let r = tg.rect;
    // f6 G7b: a part's pins and labels stick out of its box, and the bubble used to lie on them (mos-4 step 3)
    if (r && typeof target === 'string' && target.indexOf('comp:') === 0) r = { x: r.x - 14, y: r.y - 14, w: r.w + 28, h: r.h + 28 };
    const phoneBoard = vw <= 700 && vh >= vw;
    const gap = fitPhoneGuide(T, step, r, view, phoneBoard, vw, vh);
    let bw = T.bubble.offsetWidth, bh = T.bubble.offsetHeight;
    // never over the header / tab bar, so the player can always switch tabs or leave
    const minTop = clamp(navBottom() + 6, M, Math.max(M, vh - bh - M));
    const fits = (l, t) => l >= M - 0.5 && t >= minTop - 0.5 && l + bw <= vw - M + 0.5 && t + bh <= vh - M + 0.5;
    const area = (l, t, b) => Math.max(0, Math.min(l + bw, b.x + b.w) - Math.max(l, b.x)) * Math.max(0, Math.min(t + bh, b.y + b.h) - Math.max(t, b.y));
    let left, top, docked = null;
    // a step without a target still avoids the circuit and the tools: aim at the upper canvas middle
    const hb = S.ref.canvasHost && S.ref.canvasHost.isConnected ? S.ref.canvasHost.getBoundingClientRect() : null;
    const hostOk = !!hb && hb.width > 2 && hb.height > 2;
    const anchor = r || (view === 'ok' && hostOk ? { x: hb.left + hb.width / 2, y: hb.top + hb.height * 0.4, w: 0, h: 0 } : null);
    if (T.dock && r) {
      docked = tutDockPlace(T, target, minTop, M);
      if (!docked || docked === 'reject') {   // nothing to dock to, or docking is no better: the free place
        tutDockOff(T); T.noDock = true; T.pos = null;
        placeTutorial();
        return;
      }
    }
    if (docked) {
      left = docked.left; top = docked.top; r = docked.r;
    } else if (!anchor) {
      // target on another tab or out of view: docked at the bottom
      left = (vw - bw) / 2;
      top = view === 'ok' ? clamp(vh * 0.28 - bh / 2, minTop, vh - bh - M) : vh - bh - M;
      // v1.4 (review P3-16): a step without a target, read on the 任务 tab of a phone (the player went there; the
      // board is on another tab): the bubble lay on the client's brief. It takes the place that covers least of what
      // is read there (tutReads: brief and goal count double), which is the bottom of the screen. Decided once per
      // step and screen size, so the bubble does not move while the panel is scrolled.
      if (view === 'ok' && !target) {
        const key = T.i + ':' + vw + 'x' + vh + ':' + S.tab;
        if (!T.free || T.free.key !== key) {
          const reads = tutReads();
          let best = top;
          if (reads.length) {
            const cost = t => reads.reduce((a, p) => a + p.k * area(left, t, p), 0);
            let c0 = cost(top);
            [vh - bh - M, minTop].forEach(t => { const c = cost(t); if (c0 > 0 && c < c0 * 0.75) { c0 = c; best = t; } });
          }
          T.free = { key: key, top: best };
        }
        top = T.free.top;
      }
    } else {
      // never cover the target or, for wiring steps, either pin; try hard not to cover the way between them
      const avoid = r ? [r] : [];
      const pair = r ? tutWire(step, T.steps) : null;
      if (pair) pair.forEach(k => { const pr = tutTarget('pin:' + k).rect; if (pr) avoid.push(pr); });
      const hard = avoid.map(a => ({ x: a.x - 12, y: a.y - 12, w: a.w + 24, h: a.h + 24 }));
      let box = null;
      if (hard.length) {
        const x0 = Math.min.apply(null, hard.map(a => a.x)), y0 = Math.min.apply(null, hard.map(a => a.y));
        const x1 = Math.max.apply(null, hard.map(a => a.x + a.w)), y1 = Math.max.apply(null, hard.map(a => a.y + a.h));
        box = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
      }
      const cx = anchor.x + anchor.w / 2, cy = anchor.y + anchor.h / 2;
      const cands = r ? [
        [clamp(cx - bw / 2, M, vw - bw - M), r.y + r.h + G],                // below
        [clamp(cx - bw / 2, M, vw - bw - M), r.y - bh - G],                 // above
        [r.x + r.w + G, clamp(cy - bh / 2, minTop, vh - bh - M)],           // right
        [r.x - bw - G, clamp(cy - bh / 2, minTop, vh - bh - M)],            // left
      ] : [[clamp(cx - bw / 2, M, vw - bw - M), clamp(cy - bh / 2, minTop, vh - bh - M)]];
      // f6 G7b: beside the target with one edge in line with it: the arrow can still point at the target where the
      // centred place would lie on a side column (「运行测试」 at the end of the toolbar)
      if (r) {
        [r.x + r.w - bw, r.x].forEach(x => { if (x >= M && x + bw <= vw - M) cands.push([x, r.y + r.h + G], [x, r.y - bh - G]); });
        [r.y + r.h - bh, r.y].forEach(y => { if (y >= minTop && y + bh <= vh - M) cands.push([r.x + r.w + G, y], [r.x - bw - G, y]); });
      }
      // right against the target (for the second and third try below)
      if (box) [box.y + 12 - 4 - bh, box.y + box.h - 12 + 4].forEach(y => [clamp(cx - bw / 2, M, vw - bw - M), M, vw - bw - M].forEach(x => cands.push([x, y])));
      const board = edCall('getScreenRect', 'board');
      let roomy = false;
      if (hostOk) {
        // the canvas' own empty bands (portrait phones have lots of room above and below the board)
        [hb.top + 8, hb.bottom - bh - 8].forEach(y => [hb.left + 8, (hb.left + hb.right - bw) / 2, hb.right - bw - 8].forEach(x => cands.push([x, y])));
        // … and right at its edges: on a small phone the bubble fits between the tools and a pin only just
        [hb.top + 1, hb.bottom - bh - 1].forEach(y => [hb.left + 1, (hb.left + hb.right - bw) / 2, hb.right - bw - 1].forEach(x => cands.push([x, y])));
        [hb.left + 1, hb.right - bw - 1].forEach(x => { for (let y = minTop; y <= vh - bh - M; y += 32) cands.push([x, y]); });
        if (board && isFinite(board.y) && board.h > 0) {
          const bx = clamp(cx - bw / 2, M, vw - bw - M);
          cands.push([bx, board.y - bh - 8], [bx, board.y + board.h + 8]);   // right above / below the board
          roomy = Math.max(board.y - hb.top, hb.bottom - board.y - board.h) >= bh + 16;
        }
      }
      cands.push([M, minTop], [vw - bw - M, minTop], [M, vh - bh - M], [vw - bw - M, vh - bh - M], [(vw - bw) / 2, vh - bh - M]);
      // and a coarse grid over the screen, to find an empty patch near the target
      for (let y = minTop; y <= vh - bh - M; y += 32) for (let x = M; x <= vw - bw - M; x += 32) cands.push([x, y]);
      if (T.pos) cands.push([T.pos.left, T.pos.top, true]);
      // score: covering parts of the circuit (and their pins) is worst, then the tools; then what the player
      // reads in the side columns (O-2); then, when the canvas has an empty band that can hold the bubble,
      // covering the board (where the wires go); then distance from the target, and the canvas chips
      // (goal / live values) a little. Stay put while the old spot is still good.
      // parts with their pins and labels (the pins stick out of the part's box): what the player wires next
      const parts = partRects().map(p => ({ x: p.x - 14, y: p.y - 14, w: p.w + 28, h: p.h + 28, own: p.own }));
      const rectOf = e => { const b = e.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height }; };
      const shown = e => e && e.isConnected && e.offsetParent;
      const chips = [S.ref.liveChip].filter(shown).map(rectOf);
      // v1.3 U3: the 目标 chip on the canvas is the level's task (on a phone the 任务 column is on another tab): it
      // counts like the goal in the 任务 column. It weighed next to nothing, and the first bubble of a level lay on it.
      const goalChips = [S.ref.goalChip].filter(shown).map(rectOf);
      // v1.3 U1: the open hint card is what the player just asked for; the bubble keeps off it where it can
      const hintCards = [S.ref.hintCard].filter(shown).map(rectOf);
      // the palette and the toolbar (运行测试!) stay usable
      // v1.6: an analog level says what a step needs besides its target: what the bubble must keep off (its value strip, the
      // pencil line; 'comp:R1': a part on the board), what it had better not cover ([element, weight]; goal, side, own: the
      // weights of the 目标 chip, of the 网表 column and of the player's own parts), and whether the 零件栏 is wanted at all
      const room = isAnalog(S.level) ? UA.guideRoom(step) : stageRoom(step);
      const bans = room ? room.ban.map(e => typeof e === 'string' ? tutTarget(e).rect : shown(e) ? rectOf(e) : null).filter(Boolean) : [], soft = room ? room.soft.filter(q => shown(q[0])).map(q => Object.assign(rectOf(q[0]), { k: q[1] })) : [];
      if (isStage(S.level) && shown(S.ref.fail)) bans.push(rectOf(S.ref.fail));
      const tools = [S.ref.main && S.ref.main.querySelector('.toolbar'), S.ref.main && (!room || room.palette) && S.ref.main.querySelector('.palette')].filter(shown).map(rectOf);
      // O-2: what the player reads while following a step: the 任务 column (brief, goal, 真值表, stars) and,
      // less so, the 网表 column. Empty board space is the place for the bubble.
      const reads = tutReads(step.until === 'ran');
      const netBox = S.ref.net && S.ref.net.closest ? S.ref.net.closest('.panel') : null;
      const side = shown(netBox) ? [rectOf(netBox)] : [];
      const readCost = c => reads.reduce((a, p) => a + p.k * area(c[0], c[1], p), 0);
      // N3: the 零件栏 and the toolbar are out of bounds as long as any place is clear of them. First with the
      // usual 12 px of air around the target and the pins, then with 3 px (a small phone: the bubble fits
      // between the 零件栏 and a pin only just), and only when there is no such place at all, on the tools
      // (as little of them as can be).
      // parts (with their pins) weigh most: the player wires them next. Not so on a step that only asks to
      // read something in a side column (the 网表 or the 真值表, 「下一步」): there a part the level came with
      // counts less than the brief, the goal or the table (0.8), and the player's own parts 4 (the 网表 steps
      // talk about them), so the bubble lies on the board rather than on the 任务 column
      // f6 G7b: the same on a step that asks for a press on a 零件栏 button: the bubble belongs right under that
      // button (it lay 180 px lower, clear of every rail, with its arrow pointing at empty board on mos-2)
      const palStep = !!r && typeof target === 'string' && target.indexOf('palette:') === 0;
      const reading = (!!r && !canvasTarget(target) && (step.until || 'next') === 'next') || palStep;
      // U3: right under the 目标 chip (a phone: the chip lies between the 零件栏 and the board)
      goalChips.forEach(g => [clamp(cx - bw / 2, M, vw - bw - M), M, vw - bw - M].forEach(x => cands.push([x, g.y + g.h + 6])));
      // A guide can fit just above the tools even when a 32 px grid misses the gap.
      if (gap) cands.push([(vw - bw) / 2, gap.top], [(vw - bw) / 2, gap.bottom - bh]);
      const pick = (pad, tooled, carded, clearGoal = false) => {
        const hardP = avoid.map(a => ({ x: a.x - pad, y: a.y - pad, w: a.w + 2 * pad, h: a.h + 2 * pad }));
        let best = null, bestScore = Infinity;
        cands.forEach((c, k) => {
          if (!fits(c[0], c[1]) || hardP.some(b => area(c[0], c[1], b) > 0)) return;
          if (clearGoal && goalChips.some(g => area(c[0], c[1], g) > 0)) return;
          if (!carded && hintCards.some(b => area(c[0], c[1], b) > 0)) return;
          const onTools = tools.reduce((a, p) => a + area(c[0], c[1], p), 0), onBans = bans.reduce((a, p) => a + area(c[0], c[1], p), 0);
          if ((onTools > 0 || onBans > 0) && !tooled) return;
          let sc = box ? 6 * area(c[0], c[1], box) : 0;
          sc += parts.reduce((a, p) => a + (reading ? (p.own ? 4 : 0.8) : room && p.own ? room.own : 12) * area(c[0], c[1], p), 0);
          sc += 12 * onTools + 12 * onBans + soft.reduce((a, p) => a + p.k * area(c[0], c[1], p), 0);
          sc += readCost(c);
          sc += (room ? room.side : 0.3) * side.reduce((a, p) => a + area(c[0], c[1], p), 0);
          // Keep a board that still needs wiring clear (e.g. mos-3). Once live simulation works,
          // use the empty space above Run so the pointer can reach it, including after an undo.
          if (board && reads.length && step.until === 'ran' && !(S.sim && S.sim.ok)) sc += 0.5 * area(c[0], c[1], board);
          else if (roomy) sc += 0.05 * area(c[0], c[1], board);
          sc += (S.sim && S.sim.ok === false ? 12 : 0.01) * chips.reduce((a, p) => a + area(c[0], c[1], p), 0);
          // (not where every place lies on the tools anyway, a 320 px phone: there the least of 「提示」 and 「运行测试」 counts)
          sc += (tooled ? 0.01 : room ? room.goal : 2) * goalChips.reduce((a, p) => a + area(c[0], c[1], p), 0);
          sc += 2 * Math.hypot(c[0] + bw / 2 - cx, c[1] + bh / 2 - cy) + k * 0.01;
          if (c[2]) sc -= 600;
          // f6 G7b: a place from which the arrow cannot point at the target counts as 150 px further away
          if (r && !tutAims(c[0], c[1], bw, bh, r)) sc += 300;
          if (sc < bestScore) { bestScore = sc; best = c; }
        });
        return best;
      };
      const tight = hard.length && tools.length;
      // U1: first every try with the open hint card out of bounds; where no place is clear of the card (a phone on
      // its side), the place the bubble would have without the card, and the bubble gives way (tutYield below)
      const tries = (carded) => (phoneBoard && goalChips.length && (pick(12, false, carded, true) || pick(3, false, carded, true))) ||
        pick(12, false, carded) || (tight ? pick(3, false, carded) : null) || (tight ? pick(3, true, carded) : null) || pick(12, true, carded);
      const best = (hintCards.length ? tries(false) : null) || tries(true);
      // the target fills its scrolling box (no free place), or every free place lies on the brief or the goal
      // (O-1): dock the (wider) bubble at the box edge and scroll the target clear of it
      const domT = r && !canvasTarget(target) ? domTarget(target) : null;
      const onText = best ? reads.reduce((a, p) => a + (p.k >= 1 ? area(best[0], best[1], p) : 0), 0) : 0;
      if (domT && !T.dock && !T.noDock && (best ? onText > 0 && S.ref.info && S.ref.info.contains(domT) : true) && tutDockBox(domT)) {
        T.dock = { where: null, alt: best ? readCost(best) : null };
        T.bubble.classList.add('dock');
        T.pos = null;
        placeTutorial();
        return;
      }
      T.noDock = true;   // decided once per step: later the player scrolls as they like
      if (best) { left = best[0]; top = best[1]; }
      else { left = (vw - bw) / 2; top = clamp(vh - bh - 90, minTop, vh - bh - M); } // nothing is clear of the target
    }
    left = Math.round(left); top = Math.round(top);
    T.pos = anchor && !docked ? { left, top } : null;
    tutYield(T, left, top, bw, bh);
    // small corrections slide; a long move (new step) jumps, so the bubble never sweeps across the
    // board and catches a tap meant for a pin on its way
    const b = T.bubble, ol = parseFloat(b.style.left), ot = parseFloat(b.style.top);
    const jump = !(Math.hypot(left - ol, top - ot) <= 60);
    if (jump) b.style.transition = 'none';
    b.style.left = left + 'px';
    b.style.top = top + 'px';
    if (jump) { void b.offsetWidth; b.style.transition = ''; }
    // arrow on the bubble side that faces the target
    let side = null;
    if (r) {
      if (top + bh <= r.y) side = 'above';
      else if (top >= r.y + r.h) side = 'below';
      else if (left + bw <= r.x) side = 'left';
      else if (left >= r.x + r.w) side = 'right';
    }
    // f6 G7b: an arrow that cannot reach the target's side of the bubble would point at something else (it showed
    // 提示 for 「运行测试」): then there is none, and the ring or the editor's highlight alone marks the target
    if (side && !docked && !tutAims(left, top, bw, bh, r)) side = null;
    // U3: nor when the 目标 chip lies between the bubble and its target (the arrow would point at the chip)
    if (side && !docked && S.ref.goalChip && S.ref.goalChip.offsetParent) {
      const g = S.ref.goalChip.getBoundingClientRect();
      const between = (a0, a1) => g.top < Math.max(a0, a1) - 2 && g.bottom > Math.min(a0, a1) + 2 && g.left < left + bw && g.right > left;
      if ((side === 'below' && between(r.y + r.h, top)) || (side === 'above' && between(top + bh, r.y))) side = null;
    }
    if (side) {
      const cx = r.x + r.w / 2, cy = r.y + r.h / 2;
      let ax, ay;
      if (side === 'below') { ax = clamp(cx - 8, left + 14, left + bw - 30); ay = top - 8; }
      else if (side === 'above') { ax = clamp(cx - 8, left + 14, left + bw - 30); ay = top + bh - 8; }
      else if (side === 'right') { ax = left - 8; ay = clamp(cy - 8, top + 14, top + bh - 30); }
      else { ax = left + bw - 8; ay = clamp(cy - 8, top + 14, top + bh - 30); }
      T.arrow.style.left = Math.round(ax) + 'px'; T.arrow.style.top = Math.round(ay) + 'px';
      T.arrow.classList.remove('hidden');
    } else T.arrow.classList.add('hidden');
    // ring around DOM targets (the editor draws its own highlight for canvas targets)
    if (r && !canvasTarget(target)) {
      Object.assign(T.ring.style, { left: (r.x - 5) + 'px', top: (r.y - 5) + 'px', width: (r.w + 10) + 'px', height: (r.h + 10) + 'px' });
      T.ring.hidden = false;
    } else T.ring.hidden = true;
    if (toastEl) placeToast(toastEl);   // O-4: a toast that is up moves clear of the bubble's new place
    tutPadInfo(T, left, top, bw, bh);
  }
  // f6 G7c: on a phone the bubble lies at the end of the 任务 tab, on the 星级 rows, and the panel could not be
  // scrolled any further. While the bubble covers the end of the panel's scrolling box, the box gets that much
  // room after its last row, so everything in it can be scrolled clear of the bubble.
  function tutPadInfo(T, left, top, bw, bh) {
    const box = S.ref.info && S.ref.info.querySelector('.scroll');
    let pad = 0;
    if (box && box.offsetParent && T && !T.layer.hidden && !T.layer.classList.contains('tut-run')) {
      const cb = box.getBoundingClientRect(), lo = Math.min(cb.bottom, window.innerHeight);
      const over = left < cb.right && left + bw > cb.left && top < lo && top + bh > cb.top;
      // only a bubble that reaches the end of the box (what is above it scrolls into view anyway)
      if (over && top + bh >= lo - 24 && top > cb.top + 40) pad = Math.ceil(lo - top + 10);
    }
    if (box && (box._tutPad || 0) !== pad) {
      box._tutPad = pad;
      if (pad) box.style.setProperty('--tut-pad', pad + 'px'); else box.style.removeProperty('--tut-pad');
    }
  }
  // true when the bubble at (left, top) has the target straight above, below or beside it: the arrow on that
  // edge then points into the target (within 6 px of it)
  function tutAims(left, top, bw, bh, r) {
    const P = 6;
    if (top + bh <= r.y || top >= r.y + r.h) return r.x - P <= left + bw - 30 + 16 && r.x + r.w + P >= left + 14;
    if (left + bw <= r.x || left >= r.x + r.w) return r.y - P <= top + bh - 30 + 16 && r.y + r.h + P >= top + 14;
    return false;
  }
  // v1.6: 「点一下圈出的电阻」: a tap anywhere inside the ring selects the part, and another tap leaves it selected. The ring
  // is larger than the part and its words: a tap beside them would take the selection away.
  let tutPress = null;
  function tutPressed(id) { const r = tutTarget('comp:' + id).rect; return r && { x: r.x - 8, y: r.y - 8, w: r.w + 16, h: r.h + 16 }; }
  window.addEventListener('pointerdown', e => {
    tutPress = null;
    if (!S.tut || !isAnalog(S.level) || S.running || e.button || !e.target || e.target.tagName !== 'CANVAS' || !S.ref.canvasHost || !S.ref.canvasHost.contains(e.target)) return;
    const id = (/^value:(.+)$/.exec(tutNow(S.tut).until) || [])[1], r = id && tutPressed(id);
    if (r && e.clientX >= r.x && e.clientX <= r.x + r.w && e.clientY >= r.y && e.clientY <= r.y + r.h) tutPress = { id: id, pointer: e.pointerId, x: e.clientX, y: e.clientY };
  }, true);
  window.addEventListener('pointerup', e => {   // after the editor's own answer to the tap
    const q = tutPress; tutPress = null;
    if (!q || q.pointer !== e.pointerId || !S.tut || Math.hypot(e.clientX - q.x, e.clientY - q.y) > 10) return;
    if (S.selection && S.selection.id === q.id || !((S.circuit && S.circuit.comps) || []).some(c => c.id === q.id)) return;
    edCall('cancelWire'); edCall('select', { kind: 'comp', id: q.id });
  });
  function tutEvent(kind, p) {
    if (kind === 'ran') tutRunSync();   // the run has just started: the bubble goes at once
    const T = S.tut; if (!T || T.advancing) return;
    const step = tutNow(T);
    const u = step.until || 'next';
    let ok = false;
    // (a switch flipped on a board with an error shows nothing: the bubble 「它记住了」 must not follow it)
    if (u === kind && kind !== 'placed') ok = kind !== 'toggled' || !(S.sim && S.sim.ok === false);
    else if (kind === 'placed' && (u === 'placed:' + (p && p.type) || u === 'placed')) ok = true;
    if (ok) tutAdvance(false);
  }
  // after every circuit change: step back if an earlier step was undone, else advance if this one is done
  function tutSync() {
    const T = S.tut;
    if (!T) {
      // Some side lessons end as soon as their one component lands. Deleting
      // that component on the same visit should point back to the palette.
      const done = S.hist.finishedGuide;
      if (done) {
        const i = tutBrokenBefore({ ...done, steps: S.level.tutorial });
        if (i >= 0) tutRestore({ ...done, i });
      }
      return;
    }
    if (T.advancing) return;
    const back = tutBrokenBefore(T);
    if (back >= 0) { T.i = back; showStep(); return; }
    tutCheckState();
  }
  function tutCheckState(shown) {
    const T = S.tut; if (!T || T.advancing) return;
    // v1.6: a value is done when the finger has let go of the slider (the event 'value:R1'), not at its first step
    if (!shown && /^value:/.test((T.steps[T.i] || {}).until)) return;
    if (tutStepState(T.steps[T.i]) === true) tutAdvance(false);
  }
  function pinsConnected(a, b) {
    const c = S.circuit;
    const key = e => e && (e.comp + '.' + e.pin);
    if (c && c.wires && c.wires.some(w => (key(w.a) === a && key(w.b) === b) || (key(w.a) === b && key(w.b) === a))) return true;
    const sim = S.sim;
    if (sim && sim.netOfPin && sim.netOfPin[a] != null && sim.netOfPin[a] === sim.netOfPin[b]) {
      const net = sim.nets && sim.nets[sim.netOfPin[a]];
      return !net || !net.pins || net.pins.length > 1;
    }
    return false;
  }
  function tutAdvance(manual) {
    const T = S.tut; if (!T || T.advancing) return;
    T.advancing = true;
    if (manual) T.skipped[T.i] = true;
    T.advanceTimer = setTimeout(() => {
      if (S.tut !== T) return;
      T.advancing = false;
      T.i++;
      // f6 G7a: the steps that the circuit already satisfies are passed in one go. A change that does several
      // steps at once (a line typed in the 网表 places a part and its wires) used to show them one by one, 0.45 s
      // each, and looked stuck on a step that was done.
      while (T.i < T.steps.length - 1 && tutStepState(T.steps[T.i]) === true) T.i++;
      const back = tutBrokenBefore(T);
      if (back >= 0) T.i = back;
      if (T.i >= T.steps.length) endTutorial(true, { i: T.i, skipped: T.skipped });
      else showStep();
    }, manual || FAST ? 0 : 450);
  }
  function endTutorial(markSeen, finished) {
    const H = S.hist;
    if (H && markSeen && !finished && (S.tut || H.finishedGuide)) {
      // Dismissing the guide should not leave invisible steps in the board's undo stack.
      if (S.undo && S.undo.history && H.past.length && H.past[H.past.length - 1].guideOnly) withdrawUndo();
      H.past = H.past.filter(e => !e.guideOnly);
      H.next = H.next.filter(e => !e.guideOnly);
    }
    if (H) H.finishedGuide = finished || null;
    const T = S.tut; if (!T) return;
    clearTimeout(T.advanceTimer);
    clearInterval(T.poll);
    UA.cancelGuideEvents();
    tutDockOff(T);
    tutPadInfo(null);
    UA.guide(null);
    T.layer.remove();
    if (T.hl) edCall('setHighlight', null);
    if (markSeen) { S.save.seen['tut:' + T.level.id] = true; persist(); }
    S.tut = null;
  }

  // ------------------------------------------------------------------ manual
  // opener: the button that gets the focus back when 说明 closes. Without one it is the focused button, else
  // 「语法」 (for the SPICE tab, when it is on screen), else the 说明 button of the HUD.
  function openManual(tab, opener) {
    closeManual(true);
    dismissToast();
    if (!opener) {
      const a = document.activeElement;
      if (a && a.tagName === 'BUTTON' && a.isConnected && !a.closest('.overlay')) opener = a;
      else {
        const help = tab === 'spice' && S.ref.net && S.ref.net.isConnected ? S.ref.net.querySelector('.nl-help') : null;
        opener = help && help.getClientRects().length ? help : (S.hud ? S.hud.querySelector('[data-testid="open-manual"]') : null);
      }
    }
    const tabs = [['play', tx('manual.tab.play')], ['parts', tx('manual.tab.parts')], ['spice', tx('ui.net.title')]];
    const body = h('div', { class: 'man-body' });
    const tabBtns = {};
    const show = t => {
      for (const k in tabBtns) tabBtns[k].setAttribute('aria-selected', String(k === t));
      body.replaceChildren(manualSection(t));
      body.scrollTop = 0;
    };
    const tabRow = h('div', { class: 'man-tabs', role: 'tablist' });
    tabs.forEach(([k, label]) => {
      const b = h('button', { class: 'tab', role: 'tab', text: label, 'aria-selected': 'false', onclick: () => { Sound.play('click'); show(k); } });
      tabBtns[k] = b; tabRow.appendChild(b);
    });
    const close = h('button', { class: 'icon-btn', testid: 'manual-close', 'aria-label': tx('manual.close'), html: icon('close'), onclick: () => { Sound.play('click'); closeManual(); } });
    const card = h('div', { class: 'man-card', role: 'dialog', 'aria-modal': 'true', 'aria-label': tx('ui.hud.manual') },
      h('div', { class: 'man-head' }, h('h2', { text: tx('ui.hud.manual') }), close), tabRow, body);
    const el = h('div', { class: 'overlay man', testid: 'manual' }, h('div', { class: 'backdrop', onclick: () => closeManual() }), card);
    S.overlays.appendChild(el);
    S.manEl = el; S.manOpener = opener || null;
    show(tab && tabBtns[tab] ? tab : 'play');
    try { close.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
  }
  function closeManual(noFocus) {
    if (!S.manEl) return;
    S.manEl.remove(); S.manEl = null;
    const o = S.manOpener; S.manOpener = null;
    guardDialogueEsc();
    if (noFocus === true) return;
    // over a dialogue: back to it (as closeSettings does), else to the button that opened 说明
    const D = S.dlg;
    const back = D ? (D.logEl ? D.logEl.querySelector('[data-testid="dialogue-log-close"]') : D.next) : (o && o.isConnected && o.getClientRects().length ? o : null);
    if (back) { try { back.focus({ preventScroll: true }); } catch (e) { /* ignore */ } }
  }
  // The spacing between rising edges is a period. All labels outside the trace
  // remain normal localized text so the diagram also fits a small manual.
  function clockGuide() {
    const trace = '<svg viewBox="0 0 320 76" width="100%" aria-hidden="true" focusable="false">' +
      '<g fill="none" stroke="currentColor" stroke-width="1" opacity=".25" stroke-dasharray="3 3">' +
      '<path d="M22 29H308M22 64H308M52 19V71M158 19V71M264 19V71"/></g>' +
      '<g font-size="13" fill="currentColor"><text x="6" y="33">1</text><text x="6" y="68">0</text></g>' +
      '<g fill="none" stroke="var(--warn)" stroke-width="1.5"><path d="M52 21V13H82M128 13H158V21"/></g>' +
      '<text x="105" y="17" text-anchor="middle" font-size="13" fill="var(--warn)">' + esc(tx('manual.clock.beat')) + '</text>' +
      '<path d="M22 64H52V29H105V64H158V29H211V64H264V29H308" fill="none" stroke="var(--cyan)" stroke-linejoin="round" stroke-width="2.3"/>' +
      '<path d="M46 50L52 40L58 50ZM152 50L158 40L164 50ZM258 50L264 40L270 50Z" fill="var(--warn)"/>' +
      '<path d="M99 43L105 53L111 43ZM205 43L211 53L217 43Z" fill="var(--magenta)"/></svg>';
    return h('figure', { class: 'clock-guide', testid: 'clock-guide' },
      h('strong', { text: tx('manual.clock.title') }),
      h('p', { text: tx('manual.clock.source') }),
      h('div', { class: 'clock-trace', html: trace }),
      h('figcaption', { text: tx('manual.clock.cycle') }));
  }
  function manualSection(t) {
    const f = document.createDocumentFragment();
    const H = (txt, pad) => h('h3', null, h('span', { class: 'pad' + (pad ? ' ' + pad : '') }), txt);
    const cmt = (s) => '<span class="c">' + esc(s) + '</span>';
    const lis = (name, n, params) => h('ul', null, Array.from({ length: n }, (x, i) => h('li', null, rich(tx('manual.' + name + '.' + (i + 1), params)))));
    if (t === 'play') {
      // v1.5: the levels with a memory (步骤表, clock button, 重新上电). On such a level this comes right after 目标,
      // for it is what the player opened 说明 for; everywhere else it follows 颜色.
      const sq = levels().find(isSeq), here = !!(S.level && isSeq(S.level));
      const steps = sq ? h('section', { testid: 'manual-steps' }, H(tx('manual.steps')), lis('steps', 5, { tier: tierById(sq.tier).name }), clockGuide()) : null;
      // v1.6: the levels with volts, in the same way
      const hereV = isAnalog(S.level), hasV = levels().some(isAnalog);
      const volts = hasV ? h('section', { testid: 'manual-analog' }, H(tx('manual.analog')), lis('analog', 4)) : null;
      const mouse = h('div', { class: 'ctl', 'data-ctl': 'mouse' }, h('h4', { text: tx('manual.mouse') }), lis('mouse', 6));
      const keys = h('div', { class: 'ctl', 'data-ctl': 'keys' }, h('h4', { text: tx('manual.keys') }), lis('keys', sq ? 8 : 7));
      const touch = h('div', { class: 'ctl', 'data-ctl': 'touch' }, h('h4', { text: tx('manual.touch') }), lis('touch', 7));
      // a touch device reads its own block first (phone F16)
      let coarse = false;
      try { coarse = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches); } catch (e) { /* ignore */ }
      const stage = isStage(S.level);
      const stageLis = stage ? UST.manual(S.level).map(s => h('li', null, rich(s))) : [];
      append(f, [   // our own append: it leaves a null out (the DOM's writes the word 「null」)
        stage ? null : [H(tx('manual.goal')), ...[1, 2, 3].map(i => h('p', { text: tx('manual.goal.' + i) }))],
        stageLis.length ? h('section', { testid: 'manual-stage' }, H(tierById(S.level.tier).name), h('ul', null, stageLis)) : null,
        UP.manual(S.level).filter(m => !stage || m.name === 'asm').map(m => h('section', { testid: 'manual-' + m.name }, H(tx('manual.' + m.name)), lis(m.name, m.n))),   // v1.8: thick wires, programs
        stage ? [h('p', { text: tx('stage.how') }), H(tx('manual.stars'), 'amber'), h('p', { text: tx('manual.stars.1') }), UST.starGoals(S.level)] : [
        here ? steps : hereV ? volts : null,
        H(tx('manual.controls'), 'amber'),
        h('div', { class: 'ctl-grid' }, coarse ? [touch, mouse, keys] : [mouse, keys, touch]),
        H(tx('manual.colors'), 'magenta'),
        lis('colors', hasV ? 6 : sq ? 5 : 4),
        here ? null : steps,
        hereV ? null : volts,
        H(tx('manual.stars'), 'amber'),
        lis('stars', 3)],
        sideLevels().length ? h('p', { testid: 'manual-side', text: tx('manual.side') }) : null,
        h('p', { class: 'muted', text: tx('manual.hints') }),
        h('p', { class: 'muted', text: tx('manual.story') }),
        I18N.languages().length > 1 ? h('p', { class: 'muted', testid: 'manual-lang', text: tx('manual.lang') }) : null]);
    } else if (t === 'parts') {
      const un = unlockedTypes();
      const LIB = obj(SPICE.LIB);
      const order = ['IN', 'OUT', 'VDD', 'GND', 'NMOS', 'PMOS', 'R', 'NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ', 'HA', 'FA'];
      const types = order.filter(k => LIB[k]).concat(Object.keys(LIB).filter(k => order.indexOf(k) < 0));
      const fixed = ['IN', 'OUT', 'VDD', 'GND'];
      const grid = h('div', { class: 'parts-grid' });
      let lockedCount = 0;
      const inGame = new Set(levels().reduce((a, l) => a.concat(l.palette || [], l.unlocks || []), []));   // a part that no level has is no secret either
      types.forEach(k => {
        const L = LIB[k];
        const open = fixed.indexOf(k) >= 0 || un.has(k) || UNLOCKALL;
        if (!open) { if (inGame.has(k)) lockedCount++; return; }
        const extra = L.cost != null ? tx('manual.parts.cost', { cost: L.cost, delay: L.delay }) : (fixed.indexOf(k) >= 0 ? tx('manual.parts.fixed') : '');
        grid.appendChild(h('div', { class: 'part' },
          h('div', { class: 'ic', html: partIcon(k) }),
          h('div', null, h('div', { class: 'nm' }, L.name || k, h('span', { class: 'mono', text: k })),
            h('div', { class: 'ds', text: extra ? tx('manual.parts.desc', { desc: L.desc || '', extra: extra }) : SPICE.partDesc(k, S.level && S.level.mode) }))));
      });
      f.append(H(tx('manual.parts.title')), h('p', { text: tx('manual.parts.intro') }), grid);
      if (lockedCount) f.append(h('p', { class: 'muted', text: tx('manual.parts.locked', { n: lockedCount }) }));
    } else {
      f.append(
        H(tx('manual.spice.what')),
        h('p', { text: tx('manual.spice.what.1') }),
        h('p', { text: tx('manual.spice.what.2') }),
        H(tx('manual.spice.line'), 'amber'),
        h('pre', { html: esc(tx('manual.spice.form')) + '\n' + cmt('* ' + tx('manual.spice.comment')) }),
        lis('spice.rules', 3),
        H(tx('manual.spice.switch'), 'magenta'),
        h('pre', { html:
          'M1 Y A vdd vdd PMOS   ' + cmt('; ' + tx('manual.spice.c.fet')) + '\n' +
          'M2 Y A 0 0 NMOS       ' + cmt('; ' + tx('manual.spice.c.inverter')) + '\n' +
          'R1 vdd Y 10k          ' + cmt('; ' + tx('manual.spice.c.res')) }),
        h('p', { text: tx('manual.spice.switch.1') }),
        H(tx('manual.spice.gate'), 'magenta'),
        h('pre', { html:
          'X1 A B N1 NAND        ' + cmt('; ' + tx('manual.spice.c.x')) + '\n' +
          'X2 N1 N1 Y NAND       ' + cmt('; ' + tx('manual.spice.c.same')) + '\n' +
          'V1 A Y DC 0           ' + cmt('; ' + tx('manual.spice.c.wire')) }),
        h('p', { text: tx('manual.spice.gate.1') }));
      if (levels().some(isAnalog)) {   // v1.6
        const line = (code, key) => (code + ' '.repeat(22)).slice(0, 22) + cmt('; ' + tx('manual.spice.c.' + key));
        const rows = [line('R1 BAT OUT 4.7k', 'res'), line('D1 0 OUT DZ', 'diode'), line('Q1 BAT N1 OUT NPN', 'bjt')];
        if (levels().some(l => (l.palette || []).includes('C'))) rows.splice(1, 0, line('C1 OUT 0 68n', 'cap'));
        f.append(H(tx('manual.spice.analog'), 'magenta'), h('pre', { html: rows.join('\n') }), lis('spice.analog', 2));
      }
      f.append(h('p', { class: 'muted', text: tx('manual.spice.errors') }));
    }
    return f;
  }

  // ------------------------------------------------------------------ toast
  let toastEl = null;
  function dismissToast() {
    clearTimeout(S.toastTimer);
    if (toastEl) { toastEl.remove(); toastEl = null; }
  }
  // a modal card is open: result, dialogue, manual, settings or 剧情回顾
  function modalOpen() { return !!(S.film || S.resultEl || S.dlg || S.manEl || S.setEl || S.logEl); }
  // Returns the toast element, or null when it was not shown. A toast with a button is never shown over a
  // modal card (opening one dismisses any toast, see showResult / playDialogue / openManual).
  function toast(msg, opt) {
    opt = opt || {};
    dismissToast();
    if (opt.action && modalOpen()) return null;
    toastEl = h('div', { class: 'toast', role: 'status' }, h('span', { text: msg }));
    if (opt.action) {
      toastEl.style.pointerEvents = 'auto';
      toastEl.appendChild(h('button', {
        class: 'btn btn-sm btn-amber', style: opt.toolbar ? null : { marginLeft: '12px', minHeight: '34px' }, text: opt.action,
        onclick: () => { if (toastEl) toastEl.remove(); toastEl = null; opt.fn && opt.fn(); },
      }));
    }
    if (opt.toolbar && S.ref.toolGroup) {
      toastEl.classList.add('toast-delete');
      toastEl.firstElementChild.title = msg;
      S.ref.toolGroup.appendChild(toastEl);
    } else {
      S.overlays.appendChild(toastEl);
      placeToast(toastEl);
    }
    const el = toastEl;
    toastFor(opt.ms || 2400);
    return el;
  }
  // the toast that is up goes in `ms` (Infinity: it stays until something takes it away)
  function toastFor(ms) {
    const el = toastEl;
    clearTimeout(S.toastTimer);
    if (el && ms !== Infinity) S.toastTimer = setTimeout(() => { if (toastEl === el) { el.remove(); toastEl = null; } }, ms);
  }

  // Keep a message above the toolbar. A restored guide may have switched to the task tab,
  // where the Undo button must still leave the guide's own buttons free.
  function placeToast(el) {
    if (el.classList.contains('toast-delete')) return;
    const wrap = S.screen === 'level' && S.ref.main && S.ref.main.isConnected ? S.ref.main.querySelector('.canvas-wrap') : null;
    let r = wrap ? wrap.getBoundingClientRect() : null;
    if (wrap && r.width < 2 && S.tut && S.ref.info) r = S.ref.info.getBoundingClientRect();
    if (!r || r.width < 2 || r.height < 2) return;
    el.style.left = Math.round(r.left + r.width / 2) + 'px';
    el.style.maxWidth = Math.round(Math.min(520, Math.max(200, r.width - 20))) + 'px';
    // O-4: clear of the status chips (live values, run progress, goal) and of the tutorial bubble. Lowest
    // free place first: right above the status chips, then above whatever is in the way, up to the top of
    // the canvas; the old place (bottom of the canvas) only when the whole column is taken.
    const vh = window.innerHeight, GAP = 8;
    const b = el.getBoundingClientRect(), w = b.width, hh = b.height;
    const x0 = r.left + r.width / 2 - w / 2, x1 = x0 + w;
    const shown = e => e && e.isConnected && !e.hidden && e.offsetParent;
    const kept = stageRoom({ toast: true });
    const blocks = [S.ref.liveChip, S.ref.runChip, S.ref.goalChip].concat(kept ? kept.ban : []).filter(shown).map(e => { const c = e.getBoundingClientRect(); return { x: c.left, y: c.top, w: c.width, h: c.height }; });
    const tb = tutBubbleRect();
    if (tb) blocks.push(tb);
    const inWay = blocks.filter(c => c.w > 0 && c.h > 0 && c.x < x1 + GAP && c.x + c.w > x0 - GAP);
    const clear = top => inWay.every(c => top + hh + GAP <= c.y + 0.5 || top >= c.y + c.h + GAP - 0.5);
    const lo = Math.max(r.top + GAP, 0), hi = Math.min(r.bottom, vh) - 12 - hh;
    const tries = [hi].concat(inWay.map(c => c.y - GAP - hh), inWay.map(c => c.y + c.h + GAP))
      .filter(t => t >= lo - 0.5 && t <= hi + 0.5).sort((p, q) => q - p);
    let top = tries.filter(clear)[0];
    if (top == null) top = hi;
    el.style.top = Math.round(top) + 'px';
    el.style.bottom = 'auto';
  }

  function closeAllOverlays() {
    if (S.film) S.film.cancel();
    closeResult(); closeManual(true); closeSettings(true); closeStoryLog(true);
    if (S.dlg) closeDialogue();
    endTutorial(false);
  }

  // ------------------------------------------------------------------ global keys / resize
  function transitionActive() { const T = SPICE.Transition; return !!(T && typeof T.active === 'function' && T.active()); }
  // the overlay on top (the one Esc would close; the result card closes with its own buttons), or null
  function topOverlay() {
    if (S.film) return S.film.el;
    if (S.setEl) return S.setEl;
    if (storyLogOpen()) return S.logEl;
    if (S.manEl) return S.manEl;
    if (S.dlg) return S.dlg.logEl || S.dlg.el;
    return S.resultEl || null;
  }
  function focusables(root) {
    return [].filter.call(root.querySelectorAll('button, [href], input, select, textarea, [tabindex]'), el => {
      if (el.disabled || el.tabIndex < 0 || el.closest('[hidden]') || !el.getClientRects().length) return false;
      try { return getComputedStyle(el).visibility !== 'hidden'; } catch (e) { return true; }
    });
  }
  // Tab / Shift+Tab stay inside the overlay on top and wrap around. Returns true when the key was handled.
  function trapTab(e) {
    const root = topOverlay();
    if (!root) return false;
    e.preventDefault();
    let list = focusables(root);
    // The HUD (说明 · 设置 · 声音) stays on screen above a dialogue and can be clicked there, so Tab reaches it
    // from the dialogue too: the text speed can be changed in the middle of a scene by keyboard.
    if (S.dlg && root === S.dlg.el && S.hud) list = list.concat(focusables(S.hud));
    if (S.saveAlert && S.saveAlert.parentNode === S.app) list = list.concat(focusables(S.saveAlert));
    if (!list.length) return true;
    const a = document.activeElement, back = e.shiftKey, i = list.indexOf(a);
    let to;
    if (i >= 0) to = list[(i + (back ? -1 : 1) + list.length) % list.length];
    else if (a && root.contains(a)) { // on something inside that is not a stop itself: its neighbour in document order
      const after = list.filter(el => a.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
      to = back ? list[list.length - after.length - 1] || list[list.length - 1] : after[0] || list[0];
    } else to = back ? list[list.length - 1] : list[0];
    try { to.focus(); } catch (err) { /* ignore */ }
    return true;
  }
  // Esc on the pass card (v1.1 f6 G10) does what 「再优化一次」 does: the card closes and the level stays. One press
  // closes one thing: for ESC_GUARD_MS after Esc closed a panel, a dialogue or the hint card, and while the key
  // is held, Esc leaves the card alone (the second half of a double press was meant for what just closed).
  let escClosedAt = -1e9;
  function resultEsc(e) {
    const el = S.resultEl;
    if (!el || el.classList.contains('end')) return false; // the end card has its own Esc (showEndCard)
    if (e.repeat || performance.now() - escClosedAt < ESC_GUARD_MS) return true;
    closeResult();
    const run = S.ref.run;
    if (run && run.isConnected) { try { run.focus({ preventScroll: true }); } catch (err) { /* ignore */ } }
    return true;
  }
  function onKey(e) {
    if (e.key === 'Tab' && !e.ctrlKey && !e.metaKey && !e.altKey) { if (trapTab(e)) return; }
    if (S.film) { S.film.key(e); return; }
    if (e.key === 'Escape') {
      if (e.isComposing) return; // the key belongs to the input method
      const open = () => !!(S.setEl || storyLogOpen() || S.manEl || S.dlg || (!S.resultEl && hintVisible()));
      if (open()) {
        const sig = () => [!!S.setEl, storyLogOpen(), !!S.manEl, !!S.dlg, !!(S.dlg && S.dlg.logEl), hintVisible()].join();
        const before = sig();
        escOther(e);
        if (sig() !== before) escClosedAt = performance.now();
        return;
      }
      if (resultEsc(e)) return;
    }
    onKeyRest(e);
  }
  function escOther(e) {
    {
      if (S.setEl) {
        closeSettings(); return;
      }
      if (storyLogOpen()) { closeStoryLog(); return; }
      if (S.manEl) { closeManual(); return; }
      if (S.dlg && S.dlg.logEl) { closeDialogueLog(); return; }
      if (S.dlg) { dialogueEsc(e); return; }
      if (hintVisible()) { closeHintCard(); return; }
    }
  }
  function onKeyRest(e) {
    if (S.dlg && !S.dlg.logEl && !S.setEl && !S.manEl && (e.key === 'Enter' || e.key === ' ')) {
      const a = document.activeElement;
      if (a && (a.tagName === 'BUTTON' || a.tagName === 'TEXTAREA' || a.tagName === 'INPUT')) return;
      e.preventDefault(); dialogueNext(); return;
    }
    // 「运行测试」 by key: not behind a card or panel, and not while the level transition plays
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey) && S.screen === 'level' && !modalOpen() && !transitionActive()) {
      e.preventDefault(); doRun(); return;
    }
    // Native text editing keeps Ctrl+Z / Ctrl+Y. The selected part's value slider edits the board.
    const k = e.key && e.key.length === 1 ? e.key.toLowerCase() : '';
    if ((k === 'z' || k === 'y') && (e.ctrlKey || e.metaKey) && !e.altKey && !(k === 'y' && e.shiftKey) && S.screen === 'level' && !modalOpen() && !transitionActive() && (!typing() || UA.valueFocused())) {
      e.preventDefault(); histGo(k === 'z' && !e.shiftKey);
    }
  }
  const typing = () => { const a = document.activeElement; return !!a && (/^(TEXTAREA|INPUT|SELECT)$/.test(a.tagName) || a.isContentEditable); };
  // v1.5: the space bar is the clock of a level that has one, wherever the last click went. After a click on 重新上电, on a
  // row of the 步骤表 or on 按位 it used to press that button again, and with nothing focused it did nothing (desktop play
  // test). Who came to a button with Tab presses the button, as everywhere; in the 网表 it types a space.
  let byTab = false;
  function clockKey(e) {
    if (e.key === 'Tab') { byTab = true; return; }
    if ((e.key !== ' ' && e.key !== 'Spacebar') || byTab || e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return;
    if (S.screen !== 'level' || !S.ed || !isSeq(S.level) || !(S.level.clocks || []).length || modalOpen() || transitionActive() || typing()) return;
    if (edCall('pressKey', e)) e.stopPropagation();
  }
  let resizeTimer = 0;
  function onResize() {
    if (S.setEl) S.setEl.querySelector('[data-testid=resolution-info]').textContent = resolutionDescription();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => { updateTabs(); edCall('resize'); placeTutorial(); markRowEnds(); placeFail(); }, 80);
  }

  // ------------------------------------------------------------------ public API
  function start(appEl) {
    if (S.started) return;
    S.started = true;
    S.app = appEl || document.getElementById('app');
    try { saveBase = localStorage.getItem(SAVE_KEY); } catch (e) { reportSaveProblem('unavailable'); }
    S.save = loadSave(saveBase);
    try { S.save.settings = latestSettings(S.save.settings); } catch (e) { reportSaveProblem('unavailable'); }
    repairSavedProgress();
    SPICE.Display.configure(S.save.settings);
    Sound.mix();
    // the language: ?lang= (tests), the player's choice, the browser's languages, Chinese (I18N.init)
    try { I18N.init({ query: params.get('lang'), languages: navigator.languages && navigator.languages.length ? [].slice.call(navigator.languages) : [navigator.language] }); } catch (e) { warn('I18N.init failed', e); }
    applyDocLang();
    S.host = h('div', { class: 'screen-host' });
    S.overlays = h('div', { class: 'overlay-host' });
    S.hud = buildHud();
    S.app.replaceChildren(S.host, S.hud, S.overlays);
    renderSaveProblem();
    try {
      if (SPICE.FX && typeof SPICE.FX.init === 'function') SPICE.FX.init(document.getElementById('fx-bg'), document.getElementById('fx-top'));
    } catch (e) { warn('FX.init failed', e); }
    SPICE.Music.onBlocked(blocked => {
      const play = S.host.querySelector('[data-testid="music-enable"]');
      if (play) play.hidden = !blocked;
    });
    document.addEventListener('click', unlockAudio, true);
    document.addEventListener('pointerdown', unlockAudio, true);
    // Touch browsers may only grant activation on release, even on a tap that
    // does not synthesize a click. Keep the retry in the input event itself.
    document.addEventListener('pointerup', unlockAudio, true);
    document.addEventListener('touchend', unlockAudio, { capture: true, passive: true });
    document.addEventListener('keydown', unlockAudio, true);
    document.addEventListener('pointerdown', () => { byTab = false; }, true);
    document.addEventListener('keydown', clockKey, true);
    document.addEventListener('keydown', onKey);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', selectScrolled, { passive: true });
    window.addEventListener('storage', e => { if (e.key === SAVE_KEY || e.key === null) refreshIdleMenu(); });
    window.addEventListener('pagehide', flushCircuitSave);
    document.addEventListener('visibilitychange', () => { if (document.hidden) flushCircuitSave(); });
    // a picture of the art pack that cannot be shown: forget the portrait nodes kept for it (artDied, CONTRACT §12)
    try { if (SPICE.ArtPack && typeof SPICE.ArtPack.onDead === 'function') SPICE.ArtPack.onDead(artDied); } catch (e) { warn('ArtPack.onDead failed', e); }
    // v1.1 kept a text and pictures the player imported in the game: no longer read, removed quietly (CONTRACT §11, §12)
    try { SPICE.TextPack.dropStored(); SPICE.ArtPack.dropStored(); } catch (e) { warn('dropStored failed', e); }
    if (START_LEVEL && levelById(START_LEVEL)) {
      if (isOpen(levelById(START_LEVEL))) { enterLevel(START_LEVEL, { story: true }); return; }
    }
    showTitle();
  }

  const debug = {
    gotoLevel(id, opts) { return enterLevel(id, Object.assign({ story: false, tutorial: false }, opts || {})); },
    setCircuit(c) {
      if (!S.level) return false;
      const cc = validCircuit(c) ? clone(c) : emptyCircuit(), was = S.circuit;
      if (S.ed) { try { S.ed.load(S.level, cc); } catch (e) { warn('Editor.load failed', e); } }
      S.circuit = cc;
      histNote(was, null);
      onCircuitChanged();
      return true;
    },
    getCircuit() { return S.level ? getCircuit() : null; },
    run() { return doRun(); },
    state() {
      return {
        screen: S.screen,
        level: S.level ? S.level.id : null,
        inputs: Object.assign({}, isAnalog(S.level) && S.sim && S.sim.place ? S.sim.place.inputs : S.inputs),   // v1.6: what every supply gives now
        outputs: S.sim && S.sim.outputs ? Object.assign({}, S.sim.outputs) : null,
        simStatus: S.sim ? S.sim.status : null,
        running: S.running,
        film: S.film ? S.film.el.dataset.film : null,
        dialogue: S.dlg ? { index: S.dlg.i, total: S.dlg.queue.length, typing: !!S.dlg.typing, log: !!S.dlg.logEl, who: (S.dlg.queue[S.dlg.i] || {}).who || null } : null,
        tutorial: S.tut ? { index: S.tut.i, total: S.tut.steps.length, until: tutNow(S.tut).until || 'next', target: tutNow(S.tut).target || null, view: S.tut.view } : null,
        result: !!S.resultEl,
        manual: !!S.manEl,
        settings: !!S.setEl,
        storyLog: storyLogOpen(),
        hintsShown: S.hintsShown,
        netlistDirty: S.nl.dirty,
        lastResult: S.lastResult ? { passed: S.lastResult.passed, stars: S.lastResult.stars, firstFail: S.lastResult.firstFail } : null,
        unlocked: levels().filter(l => isOpen(l)).map(l => l.id),
        fast: FAST, unlockAll: UNLOCKALL, lang: I18N.lang,
        save: clone(S.save),
      };
    },
    closeOverlays() { closeAllOverlays(); },
    targetRect(target) { return S.level ? tutTargetRect(target) : null; },
    // v1.5 (E5): the live board of a sequence level (CONTRACT §8)
    seq: { board() { return seqBoard(); }, showState(st) { return seqShowState(st); }, showStep(k) { return seqShowStep(k); }, powerOn() { onRepower(); } },
    analog() { return UA.debug(); },   // v1.6: the board of an analog level (CONTRACT §8), read only
    editor() { return S.ed; },   // integration: the live SPICE.Editor (e2e calls ed.getScreenRect)
    showTitle() { showTitle(); },
    showSelect() { showSelect(); },
    setLanguage(id) { setLanguage(id); return I18N.lang; },   // what the 语言 list of 设置 does
  };

  SPICE.UI = { start, debug, version: VERSION };
  function boot() { const el = document.getElementById('app'); if (el) start(el); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else setTimeout(boot, 0);
})(typeof globalThis !== 'undefined' ? globalThis : this);
