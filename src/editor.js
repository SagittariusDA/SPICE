/* SPICE — editor.js (editor agent)
 *
 *   SPICE.Editor : Canvas 2D schematic editor            (docs/CONTRACT.md §7)
 *   SPICE.FX     : WebGL background + top effects layer  (docs/CONTRACT.md §7)
 *
 * Plain ES2020, no dependencies, no network. Safe to require() under Node: nothing
 * touches the DOM until an Editor is constructed or SPICE.FX.init() is called.
 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const HAS_DOM = typeof window !== 'undefined' && typeof document !== 'undefined';
  // the editor's few words are keyed strings (src/i18n/zh-CN.js, CONTRACT §14)
  if (!SPICE.I18N && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./i18n.js');
  if (!SPICE.WireRouter && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./wire-routing.js');
  const tx = (key, p) => (SPICE.I18N ? SPICE.I18N.t(key, p) : key);

  // =====================================================================
  // 1. Constants & helpers
  // =====================================================================
  const GRID = 20;
  const BOARD_W = 1000, BOARD_H = 600;
  const ZOOM_MIN = 0.4, ZOOM_MAX = 2.5;            // relative to the "whole board fits" scale
  const PIN_HIT_PX = 18, PIN_HIT_TOUCH_PX = 24;    // pin touch radius, CSS px
  const BADGE_HIT_PX = 14, BADGE_HIT_TOUCH_PX = 20; // ✕ badge press radius, CSS px
  const SNAP_PX = 22;                              // rubber band snap radius, CSS px
  const TAP_SLOP_MOUSE = 4, TAP_SLOP_TOUCH = 10;   // CSS px a press may travel and still be a tap
  const EDGE = 20;                                 // world units a part's footprint keeps from the board edge
  const IO_GAP = 20;                               // … and from an input switch or an output lamp
  const AUTO_PIN_PX = 24;                          // close-up view (focusParts): CSS px between two chip pins (40 units)
  const AUTO_BELOW_PX = 19;                        // … used only where the whole-board view shows them closer than this
  const BANK_BELOW_PX = 22;                        // v1.4: a board whose switches (or lamps) stand closer than this in the whole-board view opens in the close-up
  const HL_MARGIN = 44;                            // … and keeps the tutorial's target this far (units) inside the close-up
  const EDGE_PAN_PX = 28, EDGE_PAN_SPEED = 520;    // dragging near the canvas edge pans the view (CSS px, px/s)
  const TAU = Math.PI * 2;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const snap = (v) => Math.round(v / GRID) * GRID;
  const pk = (comp, pin) => comp + '.' + pin;
  const splitKey = (k) => {
    const s = String(k), i = s.lastIndexOf('.');
    return i <= 0 ? null : [s.slice(0, i), s.slice(i + 1)];
  };
  const nowMs = () => (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now());
  const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
  const easeOutBack = (p) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(p - 1, 3) + c1 * Math.pow(p - 1, 2); };
  const deepClone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
  const hash2 = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };

  function normVal(v) {
    if (v === 1 || v === '1' || v === true) return '1';
    if (v === 0 || v === '0' || v === false) return '0';
    if (v === 'Z' || v === 'z') return 'Z';
    if (v === 'X' || v === 'x') return 'X';
    return null;
  }

  // ---------- colours ----------
  const _colorCache = new Map();
  let _probeCtx = null;
  function parseColor(c) {
    const key = String(c);
    let out = _colorCache.get(key);
    if (out) return out;
    const s = key.trim();
    let m;
    if ((m = /^#([0-9a-f]{3,8})$/i.exec(s))) {
      let h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split('').map((x) => x + x).join('');
      out = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16),
        h.length >= 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1];
    } else if ((m = /^rgba?\(([^)]*)\)$/i.exec(s))) {
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(parseFloat);
      out = [p[0], p[1], p[2], p.length > 3 ? p[3] : 1];
    } else if (HAS_DOM) {
      try {
        _probeCtx = _probeCtx || document.createElement('canvas').getContext('2d');
        _probeCtx.fillStyle = '#000';
        _probeCtx.fillStyle = s;
        const r = String(_probeCtx.fillStyle);
        if (/^(#|rgba?\()/i.test(r) && r !== s) out = parseColor(r).slice();
      } catch (e) { /* ignore */ }
    }
    if (!out || out.length < 3 || out.slice(0, 3).some((v) => !isFinite(v))) out = [136, 150, 190, 1];
    if (!isFinite(out[3])) out[3] = 1;
    _colorCache.set(key, out);
    return out;
  }
  function rgba(c, a) {
    const p = parseColor(c);
    return 'rgba(' + p[0] + ',' + p[1] + ',' + p[2] + ',' + clamp(a == null ? p[3] : a * p[3], 0, 1).toFixed(3) + ')';
  }
  function mix(c1, c2, t, a) {
    const p = parseColor(c1), q = parseColor(c2);
    const r = Math.round(p[0] + (q[0] - p[0]) * t), g = Math.round(p[1] + (q[1] - p[1]) * t), b = Math.round(p[2] + (q[2] - p[2]) * t);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + (a == null ? 1 : a) + ')';
  }

  // ---------- theme (CSS tokens, contract §8) ----------
  const THEME_DEFAULTS = {
    bg: '#070b18', panel: 'rgba(13,20,42,.86)', line: '#22305a', text: '#e3ebff', muted: '#8b97bd',
    cyan: '#39e6ff', magenta: '#ff4fd8', amber: '#ffb627', good: '#3dff9a', bad: '#ff4d6d', warn: '#ffd166', wire0: '#2b3963',
    fontUi: '"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif',
    fontMono: '"JetBrains Mono","Cascadia Mono",Consolas,"Courier New",monospace',
  };
  const THEME_VARS = {
    bg: '--bg', panel: '--panel', line: '--line', text: '--text', muted: '--muted', cyan: '--cyan', magenta: '--magenta',
    amber: '--amber', good: '--good', bad: '--bad', warn: '--warn', wire0: '--wire0', fontUi: '--font-ui', fontMono: '--font-mono',
  };
  function readTheme() {
    const T = Object.assign({}, THEME_DEFAULTS);
    if (HAS_DOM) {
      try {
        const cs = getComputedStyle(document.documentElement);
        for (const k in THEME_VARS) {
          const v = cs.getPropertyValue(THEME_VARS[k]).trim();
          if (v) T[k] = v;
        }
      } catch (e) { /* keep defaults */ }
    }
    // derived paints
    T.ink = rgba(T.text, 0.9);
    T.lead = rgba(T.text, 0.52);
    T.fill = mix(T.bg, T.line, 0.5, 0.97);
    T.fillDeep = mix(T.bg, T.line, 0.12, 1);
    T.label = T.muted;
    T.idc = rgba(T.text, 0.66);
    T.wireIdle = mix(T.line, T.text, 0.38);
    T.wireLow = mix(T.wire0, T.muted, 0.52);
    T.board0 = mix(T.bg, T.line, 0.30, 0.96);
    T.board1 = mix(T.bg, T.line, 0.10, 0.96);
    T.gridDot = mix(T.line, T.muted, 0.22);
    T.gridMajor = mix(T.line, T.muted, 0.26);
    T.cyanCore = mix(T.cyan, '#ffffff', 0.55);
    return T;
  }

  // ---------- component library access (logic.js, with fallbacks) ----------
  const P_ = (name, dir) => ({ name, dir });
  const FALLBACK_PINS = {
    IN: [P_('P', 'out')], OUT: [P_('P', 'in')], VDD: [P_('P', 'out')], GND: [P_('P', 'out')],
    NMOS: [P_('D', 'io'), P_('G', 'in'), P_('S', 'io')], PMOS: [P_('D', 'io'), P_('G', 'in'), P_('S', 'io')],
    R: [P_('1', 'io'), P_('2', 'io')],
    NOT: [P_('A', 'in'), P_('Y', 'out')],
    MUX: [P_('A', 'in'), P_('B', 'in'), P_('S', 'in'), P_('Y', 'out')],
    MAJ: [P_('A', 'in'), P_('B', 'in'), P_('C', 'in'), P_('Y', 'out')],
    HA: [P_('A', 'in'), P_('B', 'in'), P_('S', 'out'), P_('C', 'out')],
    FA: [P_('A', 'in'), P_('B', 'in'), P_('CIN', 'in'), P_('S', 'out'), P_('COUT', 'out')],
  };
  ['NAND', 'AND', 'OR', 'NOR', 'XOR', 'XNOR'].forEach((t) => { FALLBACK_PINS[t] = [P_('A', 'in'), P_('B', 'in'), P_('Y', 'out')]; });
  const FIXED_TYPES = { IN: 1, OUT: 1, VDD: 1, GND: 1 };

  function libEntry(type) { return (SPICE.LIB && SPICE.LIB[type]) || null; }
  function libPins(type) {
    const e = libEntry(type);
    return e && Array.isArray(e.pins) && e.pins.length ? e.pins : (FALLBACK_PINS[type] || []);
  }
  function libShort(type) { const e = libEntry(type); return (e && e.short) || type; }
  function pinDir(type, pin) {
    const p = libPins(type).find((q) => q.name === pin);
    return p ? p.dir : 'io';
  }

  // ---------- symbol geometry (world units, relative to the component centre) ----------
  // pins: name -> [x, y, dirX, dirY]   (dir = the way a wire leaves the pin)
  const GATE2 = { NAND: 1, AND: 1, OR: 1, NOR: 1, XOR: 1, XNOR: 1 };
  function baseGeom(type) {
    switch (type) {
      case 'IN': return { box: [-30, -19, 30, 19], hit: [-58, -22, 32, 22], pins: { P: [60, 0, 1, 0] } };
      case 'OUT': return { box: [-21, -21, 21, 21], hit: [-24, -24, 56, 24], pins: { P: [-60, 0, -1, 0] } };
      case 'VDD': return { box: [-112, -8, 112, 8], hit: [-150, -18, 150, 14], pins: { P: [0, 24, 0, 1] } };
      case 'GND': return { box: [-20, -4, 20, 14], hit: [-24, -8, 64, 18], pins: { P: [0, -24, 0, -1] } };
      case 'NMOS': return { box: [-20, -26, 26, 26], pins: { D: [20, -40, 0, -1], G: [-40, 0, -1, 0], S: [20, 40, 0, 1] } };
      case 'PMOS': return { box: [-27, -26, 26, 26], pins: { S: [20, -40, 0, -1], G: [-40, 0, -1, 0], D: [20, 40, 0, 1] } };
      case 'R': return { box: [-13, -26, 13, 26], pins: { 1: [0, -40, 0, -1], 2: [0, 40, 0, 1] } };
      case 'NOT': return { box: [-28, -26, 32, 26], pins: { A: [-60, 0, -1, 0], Y: [60, 0, 1, 0] } };
      case 'MUX': return { box: [-26, -48, 26, 48], pins: { A: [-60, -20, -1, 0], B: [-60, 20, -1, 0], S: [0, 60, 0, 1], Y: [60, 0, 1, 0] } };
      default: break;
    }
    if (GATE2[type]) return { box: [-40, -30, 40, 30], pins: { A: [-60, -20, -1, 0], B: [-60, 20, -1, 0], Y: [60, 0, 1, 0] } };
    return null;
  }
  function chipGeom(pins) {
    const left = [], right = [];
    pins.forEach((p) => (p.dir === 'in' ? left : right).push(p));
    const n = Math.max(left.length, right.length, 1);
    const half = n * 20;
    const P = {};
    left.forEach((p, i) => { P[p.name] = [-60, (i - (left.length - 1) / 2) * 40, -1, 0]; });
    right.forEach((p, i) => { P[p.name] = [60, (i - (right.length - 1) / 2) * 40, 1, 0]; });
    return { box: [-36, -half, 36, half], pins: P, left, right };
  }
  // Footprint of a part type: the box that holds its body AND every pin (world units, relative to the centre).
  // The same box as SPICE.partGeom(type).rect in logic.js.
  function footRect(type) {
    const g = geom(type);
    if (g.foot) return g.foot;
    const r = g.box.slice();
    for (const name of g.pinList) {
      const p = g.pins[name];
      r[0] = Math.min(r[0], p[0]); r[1] = Math.min(r[1], p[1]); r[2] = Math.max(r[2], p[0]); r[3] = Math.max(r[3], p[1]);
    }
    g.foot = r;
    return r;
  }
  // Where the centre of a part of this type may be, so that its footprint stays EDGE inside the board.
  function boundsFor(type) {
    const g = geom(type);
    if (g.bounds) return g.bounds;
    const r = footRect(type);
    const up = (v) => Math.ceil(v / GRID) * GRID, down = (v) => Math.floor(v / GRID) * GRID;
    let x0 = up(EDGE - r[0]), x1 = down(BOARD_W - EDGE - r[2]), y0 = up(EDGE - r[1]), y1 = down(BOARD_H - EDGE - r[3]);
    if (x0 > x1) x0 = x1 = snap(BOARD_W / 2);   // a part wider than the board: no such type today
    if (y0 > y1) y0 = y1 = snap(BOARD_H / 2);
    g.bounds = { x0, x1, y0, y1 };
    return g.bounds;
  }
  // What a part must keep clear of around an input switch or an output lamp: its body, its name and its pin.
  const IO_KEEP = { IN: [-58, -22, 60, 22], OUT: [-60, -24, 56, 24] };
  // v1.3 U6: … and around a power rail: its bar or symbol and its printed name (「VDD」 「+5V」 「GND」). A part dropped or
  // moved there used to stay on the name (a PMOS on 「VDD」). The rail's pin is not in the box: a part may sit right
  // under VDD or right above GND, where its own pin meets the rail's.
  const RAIL_KEEP = { VDD: [-150, -18, 150, 14], GND: [-24, -8, 64, 18] };
  const rectGap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
  const _geomCache = new Map();
  function geom(type) {
    const pins = libPins(type);
    const c = _geomCache.get(type);
    if (c && c.src === pins) return c;
    let g = baseGeom(type);
    let drawAs = type;
    if (g && pins.length && pins.some((p) => !g.pins[p.name])) g = null; // LIB disagrees with our symbol
    if (!g) { g = chipGeom(pins); drawAs = 'CHIP'; }
    g.src = pins;
    g.hit = g.hit || g.box;
    g.drawAs = drawAs;
    g.pinList = Object.keys(g.pins);
    _geomCache.set(type, g);
    return g;
  }

  // ---------- level helpers (logic.js, with fallbacks) ----------
  function fixedCompsFor(level) {
    if (typeof SPICE.levelFixedComps === 'function') {
      try { const r = SPICE.levelFixedComps(level); if (Array.isArray(r)) return r; } catch (e) { /* fall back */ }
    }
    const out = [];
    const ins = level.inputs || [], outs = level.outputs || [];
    const spread = (n, i) => (n <= 1 ? 300 : 120 + (360 * i) / (n - 1));
    ins.forEach((name, i) => out.push({ id: 'IN:' + name, type: 'IN', name, x: 70, y: spread(ins.length, i) }));
    outs.forEach((name, i) => out.push({ id: 'OUT:' + name, type: 'OUT', name, x: 930, y: spread(outs.length, i) }));
    if (level.rails) {
      out.push({ id: 'VDD', type: 'VDD', name: 'VDD', x: 500, y: 40 });
      out.push({ id: 'GND', type: 'GND', name: 'GND', x: 500, y: 560 });
    }
    const lay = level.layout || {};
    out.forEach((c) => { if (lay[c.id]) { c.x = lay[c.id].x; c.y = lay[c.id].y; } });
    return out;
  }
  function idPrefix(type) { return type === 'NMOS' || type === 'PMOS' ? 'M' : type === 'R' ? 'R' : 'X'; }

  function roundRectPath(ctx, x, y, w, h, r) {
    r = Math.max(0, Math.min(r, w / 2, h / 2));
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.arcTo(x + w, y, x + w, y + r, r);
    ctx.lineTo(x + w, y + h - r);
    ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
    ctx.lineTo(x + r, y + h);
    ctx.arcTo(x, y + h, x, y + h - r, r);
    ctx.lineTo(x, y + r);
    ctx.arcTo(x, y, x + r, y, r);
    ctx.closePath();
  }

  function safeCall(fn) {
    try { return fn(); } catch (err) { setTimeout(() => { throw err; }, 0); return undefined; }
  }

  // =====================================================================
  // 2. SPICE.Editor
  // =====================================================================
  class Editor {
    constructor(container, opts) {
      if (!HAS_DOM) throw new Error('SPICE.Editor needs a browser DOM');
      this.container = container;
      this.opts = opts || {};
      this.level = null;
      this.comps = [];               // draw order: fixed, locked, player
      this.compById = new Map();
      this.kindOf = new Map();       // comp id -> 'fixed' | 'locked' | 'player'
      this.wires = [];
      this.wireKind = new Map();     // wire id -> 'locked' | 'player'
      this.sim = null;
      this._currentSet = new Set();
      this._shortKeys = [];
      this.view = { zoom: 1, cx: BOARD_W / 2, cy: BOARD_H / 2 };
      this.W = 0; this.H = 0; this.dpr = 1; this.fitScale = 1; this.scale = 1;
      this.ox = 0; this.oy = 0;      // screen point the view centre maps to: the middle of the canvas area between the insets
      this.insets = { top: 0, bottom: 0 };   // what the UI's chips cover at the top and the bottom (setInsets)
      this._insetOn = false;
      this._autoView = true;         // false once the player zoomed or panned by hand (fit() turns it on again)
      this._focused = false;         // the close-up view of focusParts() is on
      this.selection = null;         // {kind:'comp'|'wire', id}
      this.pending = null;           // {comp, pin}: first tap of two-tap wiring
      this.hover = null;             // mouse hover hit
      this.hoverWorld = null;
      this.pointers = new Map();
      this.gesture = null;
      this.pinch = null;
      this.wireDrag = null;          // {from:{comp,pin}, wx, wy, target}
      this.highlight = null;
      this.sparks = [];
      this.arcs = [];
      this.rings = [];
      this.pops = new Map();
      this.flashState = null;
      this._lockedPos = {};
      this._raf = 0;
      this._dirty = true;
      this._lastFrame = 0;
      this._lastT = 0;
      this._sparkAcc = 0;
      this._destroyed = false;
      this._kbdFocus = false;
      // touch or mouse? decides how far the ✕ badge must keep from pins (see _badgeWorld); starts from
      // the primary pointer and follows the last pointer used anywhere on the page
      this._touchMode = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);
      this.theme = readTheme();

      const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
      this._mq = mq;
      this.reducedMotion = !!(mq && mq.matches);
      this._onMQ = () => { this.reducedMotion = !!(mq && mq.matches); this.requestDraw(); };
      if (mq) { if (mq.addEventListener) mq.addEventListener('change', this._onMQ); else if (mq.addListener) mq.addListener(this._onMQ); }

      this._frame = this._frame.bind(this);
      this._initDom();
    }

    // ------------------------------------------------------------------
    // public API (contract §7)
    // ------------------------------------------------------------------
    load(level, playerCircuit) {
      const same = !!(this.level && level && this.level.id === level.id);
      if (!same) this._lockedPos = {};
      this.level = level || null;
      this.theme = readTheme();
      const had = same ? this._playerCount() : 0;
      this._buildScene(level, playerCircuit);
      const hadSel = this.selection;
      if (!same) {
        this.view.zoom = 1; this.view.cx = BOARD_W / 2; this.view.cy = BOARD_H / 2;
        this._autoView = true; this._focused = false; this._panned = false; this._wantFocus = false;
        this._updateScale();
        this.selection = null;
        this.sim = null; this._currentSet = new Set(); this._shortKeys = [];
        this.sparks.length = 0; this.arcs.length = 0; this.rings.length = 0; this.pops.clear();
      }
      if (this.selection && !(this.selection.kind === 'comp' ? this.compById.has(this.selection.id) : this.wires.some((w) => w.id === this.selection.id))) this.selection = null;
      if (this.pending && !this._pinWorld(this.pending.comp, this.pending.pin)) this.pending = null;
      this.wireDrag = null; this.gesture = null; this.pinch = null;
      if (hadSel && !this.selection) this._emit('select', null);   // keep the UI's delete button honest
      // Small screens: a level entered with the player's parts already on it (a saved circuit), or a part
      // that arrives by a typed 网表 line, gets the close-up just as a part placed from the 零件栏 does. The
      // canvas may have no size yet (the level screen is being built, or another tab is showing): _layout
      // turns the close-up on when it has one.
      // v1.4: a new level with switches in a bank asks for the close-up of a dense board ('dense': only if this
      // canvas shows it dense, _layout decides; it never brings the close-up that the player's parts bring)
      const more = this._playerCount() > had;
      if (this._autoView && !this._focused && (more || (!same && this._bankUnits() < Infinity))) {
        this._wantFocus = more ? true : 'dense';
        if (this.W > 0 && this.H > 0) this._layout();
      }
      this.requestDraw();
    }
    // the close-up is wished for the next canvas that needs one, but only while the player has parts on the
    // board: an emptied board is shown whole (f5 repair NP-3)
    // v1.4: … except a board with a switch bank too tight for a finger in the whole view (_dense)
    _wish() { this._wantFocus = this._playerCount() > 0 ? true : this._bankUnits() < Infinity ? 'dense' : false; }
    // v1.4 (review P2-4): the smallest distance, in units, between two switches of the level or between two of
    // its lamps (Infinity when it has fewer than two of each). alu-1's banks: 40, the pitch of the chip pins.
    _bankUnits() {
      let u = Infinity;
      for (const pre of ['IN:', 'OUT:']) {
        const io = this.comps.filter((c) => this.kindOf.get(c.id) === 'fixed' && c.id.indexOf(pre) === 0 && isFinite(c.x) && isFinite(c.y));
        for (let i = 0; i < io.length; i++) for (let j = i + 1; j < io.length; j++) {
          if (Math.abs(io[i].x - io[j].x) < 60) u = Math.min(u, Math.abs(io[i].y - io[j].y));
        }
      }
      return u;
    }
    // A dense board: on this canvas the whole-board view would show two switches (or two lamps) closer than
    // BANK_BELOW_PX, and a close-up is to be had. Such a board is in the close-up from the start, empty too, and
    // stays in it while the tutorial points at things on it (the view moves to the target instead). Every level
    // of tiers 1–3 has its switches and lamps 100 units or more apart: nothing changes there.
    _dense() { return this._bankUnits() * this.fitScale < BANK_BELOW_PX && this._focusScale() > 0; }
    isDense() { return this._dense(); }
    _playerCount() { let n = 0; for (const c of this.comps) if (this.kindOf.get(c.id) === 'player') n++; return n; }

    getCircuit() {
      const comps = this.comps.filter((c) => this.kindOf.get(c.id) === 'player').map((c) => deepClone(c));
      const wires = this.wires.filter((w) => this.wireKind.get(w.id) === 'player').map((w) => deepClone(w));
      return { comps, wires };
    }

    addComponent(type, worldXY) {
      if (!this.level) return null;
      const lvl = this.level;
      const circ = this.getCircuit();
      if (lvl.maxParts != null && circ.comps.length >= lvl.maxParts) {
        this._emit('invalid', { message: tx('editor.maxParts', { n: lvl.maxParts }) });
        return null;
      }
      let id = null;
      if (typeof SPICE.nextId === 'function') { try { id = SPICE.nextId(lvl, circ, type); } catch (e) { id = null; } }
      if (!id || this.compById.has(id)) {
        const pre = idPrefix(type);
        for (let n = 1; ; n++) { if (!this.compById.has(pre + n)) { id = pre + n; break; } }
      }
      let pos = null;
      if (worldXY && isFinite(worldXY.x) && isFinite(worldXY.y)) {
        // a drop from the 零件栏: the nearest spot to the drop point where the whole footprint is on the board
        // and clear of every part already there; a board too full for that: the usual free spot
        pos = this._settle(type, worldXY.x, worldXY.y, { parts: true });
      }
      if (!pos) {
        // the live parts go along: locked parts may have been moved away from their level positions
        const onBoard = this.comps.map((c) => ({ id: c.id, type: c.type, x: c.x, y: c.y }));
        if (typeof SPICE.autoPlace === 'function') { try { pos = SPICE.autoPlace(lvl, circ, type, onBoard); } catch (e) { pos = null; } }
        if (!pos || !isFinite(pos.x) || !isFinite(pos.y)) pos = this._autoPlace();
        pos = this._clampPos(type, pos.x, pos.y);
      }
      const comp = { id, type, x: pos.x, y: pos.y };
      if (type === 'R') comp.value = 10000;
      this._addComp(comp, 'player');
      this.pops.set(id, nowMs());
      this._setSelection({ kind: 'comp', id });
      this.requestDraw();
      this._emit('change', { reason: 'add' });
      this._emit('placed', { type, id });
      return id;
    }

    deleteSelection() {
      const s = this.selection;
      if (!s) return false;
      if (s.kind === 'comp') {
        const kind = this.kindOf.get(s.id);
        if (kind !== 'player') {
          this._emit('invalid', { message: tx(kind === 'locked' ? 'editor.lockedPart' : 'editor.ioPart') });
          return false;
        }
        this._removeComp(s.id);
      } else {
        const w = this.wires.find((x) => x.id === s.id);
        if (!w) { this._setSelection(null); return false; }
        if (this.wireKind.get(w.id) !== 'player') {
          this._emit('invalid', { message: tx('editor.lockedWire') });
          return false;
        }
        this._removeWire(w.id);
      }
      this._setSelection(null);
      this.requestDraw();
      this._emit('change', { reason: 'delete' });
      return true;
    }

    clear() {
      const ids = this.comps.filter((c) => this.kindOf.get(c.id) === 'player').map((c) => c.id);
      ids.forEach((id) => this._removeComp(id));
      this.wires.filter((w) => this.wireKind.get(w.id) === 'player').map((w) => w.id).forEach((id) => this._removeWire(id));
      this.pending = null; this.wireDrag = null;
      this._setSelection(null);
      this.requestDraw();
      this._emit('change', { reason: 'clear' });
    }

    setSimResult(sim) {
      const wasShort = this._shortKeys.length > 0;
      this.sim = sim || null;
      this._currentSet = new Set();
      this._shortKeys = [];
      if (sim) {
        (sim.current || []).forEach((c) => { if (c && c.from && c.to) this._currentSet.add(c.from + '>' + c.to); });
        const nets = sim.nets || [];
        const add = (n) => { if (n && n.pins) n.pins.forEach((k) => this._shortKeys.push(k)); };
        (sim.shortNets || []).forEach((i) => add(nets[i]));
        if (sim.status === 'conflict' || sim.status === 'short') nets.forEach((n) => { if (n && normVal(n.value) === 'X' && n.strength !== 'weak') add(n); });
        this._shortKeys = Array.from(new Set(this._shortKeys));
      }
      if (!wasShort && this._shortKeys.length) {   // first frame of a short: a big crackle
        const t = nowMs();
        for (let i = 0; i < 4; i++) {
          const p = this._pinPosByKey(this._shortKeys[(Math.random() * this._shortKeys.length) | 0]);
          if (p) this._spawnSparks(p.x, p.y, 7, t);
        }
      }
      this.requestDraw();
    }

    // The tutorial's ring. While it points at something on the board the close-up gives way to the whole
    // board: the steps ask for 导线 between a part and a switch or a lamp, and both ends must be in sight.
    // The player's own zoom is left alone. The next part placed from the 零件栏 after the tutorial zooms again.
    // v1.4 (review P2-4): on a dense board (_dense: alu-1 on a phone, switches 14.6 px apart in the whole view)
    // the close-up stays, and the view moves so that the target is in it. `also`: more targets of the step (the
    // other end of the wire it asks for); they are brought into view with the target when both fit, otherwise
    // the target stands at the far edge, so that the way to the other end is in sight.
    setHighlight(target, also) {
      this.highlight = target || null;
      this._hlAlso = this.highlight && Array.isArray(also) ? also.filter((t) => typeof t === 'string') : null;
      // (a canvas without a size yet, on another tab, cannot tell whether the board is dense: _layout asks again)
      this._hlPending = !!this.highlight && !(this.W > 0 && this.H > 0) && this._bankUnits() < Infinity;
      if (!this._hlPending) this._hlView(false);
      this.requestDraw();
    }
    _hlView(inLayout) {
      if (!(this.highlight && this._targetWorldRect(this.highlight))) return;
      if (this._dense()) {
        if (this._autoView) { this._wantFocus = 'dense'; this._focused = false; if (!inLayout) this._layout(); }
      } else {
        this._wantFocus = false;
        if (this._focused) { this._focused = false; this._frameAll(); }
      }
    }
    // The tutorial's 「适配」 for a target the player moved out of sight: the view that shows it. The whole board,
    // or on a dense board the close-up at the target. Hands the view back to the editor, like fit().
    showTarget() {
      if (!(this.highlight && this._targetWorldRect(this.highlight) && this._dense())) { this.fit(); return; }
      this._autoView = true; this._focused = true; this._panned = false; this._wantFocus = false;
      this._focusId = null;
      this._applyFocus();
      this.requestDraw();
    }
    // the tutorial's target on the board right now, or null: only a real spot counts, not the board as a whole
    _hlRect(t) {
      if (!t || t === 'board' || t === 'canvas') return null;
      const r = this._targetWorldRect(t);
      return r && isFinite(r.x) && isFinite(r.w) ? r : null;
    }

    getScreenRect(target) {
      const r = this._targetWorldRect(target);
      if (!r) return null;
      const cr = this.canvas.getBoundingClientRect();
      const a = this.worldToScreen(r.x, r.y), b = this.worldToScreen(r.x + r.w, r.y + r.h);
      return { x: cr.left + a[0], y: cr.top + a[1], w: b[0] - a[0], h: b[1] - a[1] };
    }

    // 「适配」: the whole board in view, and every part with it (a part that an older version let out of the
    // board, or one the level itself placed outside, is framed too). Also hands the view back to the editor:
    // the next focusParts() may zoom again.
    fit() {
      this._autoView = true; this._focused = false; this._panned = false; this._wantFocus = false;
      this._frameAll();
      this.requestDraw();
    }
    _frameAll() {
      const b = [0, 0, BOARD_W, BOARD_H];
      for (const c of this.comps) {
        if (!isFinite(c.x) || !isFinite(c.y)) continue;
        const r = footRect(c.type);
        b[0] = Math.min(b[0], c.x + r[0] - EDGE); b[1] = Math.min(b[1], c.y + r[1] - EDGE);
        b[2] = Math.max(b[2], c.x + r[2] + EDGE); b[3] = Math.max(b[3], c.y + r[3] + EDGE);
      }
      const k = Math.min(BOARD_W / (b[2] - b[0]), BOARD_H / (b[3] - b[1]));   // 1 = nothing sticks out
      this.view.zoom = clamp(k, ZOOM_MIN, 1);
      this.view.cx = (b[0] + b[2]) / 2; this.view.cy = (b[1] + b[3]) / 2;
      this._updateScale();
    }

    // What the UI draws over the top and the bottom of the canvas (the 目标 chip, the status line), CSS px.
    // The board is fitted between them when that costs at most a fifth of its size; a canvas too short for
    // that (a phone on its side) keeps the board as large as it can be and lets the chips overlap it.
    setInsets(i) {
      const top = Math.max(0, Math.round((i && i.top) || 0)), bottom = Math.max(0, Math.round((i && i.bottom) || 0));
      const side = !!(i && i.side);
      if (top === this.insets.top && bottom === this.insets.bottom && side === !!this.insets.side) return;
      this.insets = { top, bottom, side };
      this._layout();
      this.requestDraw();
    }

    // The close-up view for small screens. Where the whole-board view shows chip pins closer than
    // AUTO_BELOW_PX (a phone held upright: about 14 px), zoom so they are AUTO_PIN_PX apart and bring the
    // parts into view: all the player's and the level's parts when they fit, otherwise the part `id` (the
    // one just placed). Does nothing when the whole-board view is large enough, and nothing once the
    // player zoomed or panned by hand (until 「适配」). -> true when the close-up view is on.
    focusParts(id) {
      if (this._destroyed || !this._autoView || !this.W || !this.H) return false;
      const s = this._focusScale();
      if (!s) { this._wish(); return false; }   // not needed on this canvas: it waits for one that needs it (f5 BR-1)
      this._focused = true; this._panned = false; this._wantFocus = false;
      this._focusId = id != null && this.compById.has(id) ? id : null;
      this._applyFocus();
      this.requestDraw();
      return true;
    }
    // the largest close-up scale, or 0 when this canvas does not need a close-up
    _focusScale() {
      const unit = 40;   // pin pitch of the chips (HA, FA, MAJ) and the transistors' S/D pins
      if (this.fitScale * unit >= AUTO_BELOW_PX) return 0;
      // … and not past the scale at which the board is as tall as the canvas, unless that leaves the pins
      // under 20 px (a very short canvas: the view then pans up and down as well)
      const tall = this.H > 0 ? (this.H - 2 * this._pad) / BOARD_H : Infinity;
      // A canvas that is short rather than narrow (the split layout in a 1024×600 window: the board's height is
      // what limits it, and the UI's chips lie on the canvas) gets no close-up past its height: showing less of
      // the board's width wins nothing there, and a taller board would put its top row of switches under the
      // 目标 chip (v1.1 f5 INT-1). The UI says so with setInsets({ side:true }): other panels stand beside the
      // board. A phone keeps the 20 px floor: on its side it has no chips on the canvas, and a short upright one
      // (390×520, the board alone on its tab) would show the whole board with pins 13 px apart (f5 repair NP-1).
      const wide = this.W > 0 ? (this.W - 2 * this._pad) / BOARD_W : Infinity;
      const chips = !!((this.insets.top || this.insets.bottom) && this.insets.side);
      const s = Math.min(AUTO_PIN_PX / unit, chips && tall <= wide ? tall : Math.max(tall, 20 / unit), this.fitScale * ZOOM_MAX);
      return s > this.fitScale * 1.05 ? s : 0;
    }
    // Close-up framing, in this order of preference (pins between 20 and AUTO_PIN_PX px apart):
    //  1. the input switches (with their names) and every part;  2. every part and the output lamps;
    //  3. every part;  4. the part just placed, at the largest scale.
    // The view never leaves the board sideways, and the board keeps its place between the chips.
    _applyFocus() {
      const sMax = this._focusScale();
      // No close-up needed on this canvas (the phone was turned on its side): the whole board, and the wish is
      // kept, so the close-up comes back when the canvas needs it again (turned upright; v1.1 f5 BR-1).
      if (!sMax) { this._focused = false; this._wish(); this._frameAll(); return; }
      const sMin = Math.min(sMax, Math.max(20 / 40, this.fitScale));
      const W = this.W, pad = this._pad;
      let b = null;
      for (const c of this.comps) {
        if (this.kindOf.get(c.id) === 'fixed' || !isFinite(c.x) || !isFinite(c.y)) continue;
        const r = footRect(c.type);
        const f = [c.x + r[0] - 2 * GRID, c.y + r[1], c.x + r[2] + 2 * GRID, c.y + r[3]];
        b = b ? [Math.min(b[0], f[0]), Math.min(b[1], f[1]), Math.max(b[2], f[2]), Math.max(b[3], f[3])] : f;
      }
      if (b) for (const w of this.wires) {
        if (w.a.comp !== w.b.comp) continue;
        const cv = this._curveFor(w.a, w.b);
        if (cv) for (const [x] of cv.points) {
          b[0] = Math.min(b[0], x - 14); b[2] = Math.max(b[2], x + 14);
        }
      }
      const one = this._focusId != null ? this.compById.get(this._focusId) : null;
      let s = sMax, cx = one ? one.x : BOARD_W / 2, edge = 0;   // edge: -1 = left-aligned, 1 = right-aligned
      if (b) {
        const sA = (W - pad) / Math.max(1, b[2]), sB = (W - pad) / Math.max(1, BOARD_W - b[0]), sC = W / Math.max(1, b[2] - b[0]);
        if (sA >= sMin) { s = Math.min(sA, sMax); edge = -1; }
        else if (sB >= sMin) { s = Math.min(sB, sMax); edge = 1; }
        else if (sC >= sMin) { s = Math.min(sC, sMax); cx = (b[0] + b[2]) / 2; }
      } else edge = -1;   // nothing placed yet: start at the inputs
      this.view.zoom = s / this.fitScale;
      this._updateScale();
      const vw = W / s, m = pad / s, lo = vw / 2 - m, hi = BOARD_W - vw / 2 + m;
      this.view.cx = lo > hi ? BOARD_W / 2 : edge < 0 ? lo : edge > 0 ? hi : clamp(cx, lo, hi);
      this.view.cy = BOARD_H / 2;
      // v1.4: the tutorial's target (and the other end of its wire, when both fit) is in this view
      const t = this._hlRect(this.highlight);
      if (t && lo <= hi) {
        const span = vw - 2 * HL_MARGIN;
        let a = t.x, z = t.x + t.w, far = 0;
        for (const o of this._hlAlso || []) {
          const r = this._hlRect(o);
          if (!r) continue;
          const a2 = Math.min(a, r.x), z2 = Math.max(z, r.x + r.w);
          if (z2 - a2 <= span) { a = a2; z = z2; } else if (!far) far = r.x + r.w / 2 > t.x + t.w / 2 ? 1 : -1;
        }
        let x = this.view.cx;
        if (far > 0) x = a - HL_MARGIN + vw / 2;            // the other end is out to the right: target at the left edge
        else if (far < 0) x = z + HL_MARGIN - vw / 2;       // … to the left: target at the right edge
        else if (a - HL_MARGIN < x - vw / 2) x = a - HL_MARGIN + vw / 2;
        else if (z + HL_MARGIN > x + vw / 2) x = z + HL_MARGIN - vw / 2;
        this.view.cx = clamp(x, lo, hi);
      }
    }
    isFocused() { return !!this._focused; }

    zoomBy(f) {
      if (!(f > 0)) return;
      this._autoView = false; this._focused = false;
      this._zoomAt(this.ox, this.oy, f);
    }

    resize() {
      if (this._destroyed) return;
      const c = this.canvas;
      const W = Math.max(0, Math.round(c.clientWidth || this.container.clientWidth || 0));
      const H = Math.max(0, Math.round(c.clientHeight || this.container.clientHeight || 0));
      const dpr = SPICE.Display ? SPICE.Display.scale() : clamp(window.devicePixelRatio || 1, 1, 3);
      if (W !== this.W || H !== this.H || dpr !== this.dpr) {
        this.W = W; this.H = H; this.dpr = dpr;
        c.width = Math.max(1, Math.round(W * dpr));
        c.height = Math.max(1, Math.round(H * dpr));
      }
      this._layout();
      this.requestDraw();
    }
    // fit scale and view centre from the canvas size and the insets
    _layout() {
      const W = this.W, H = this.H;
      const pad = this._pad = W < 520 ? 6 : 14;
      const fitIn = (h) => (W > 0 && h > 0 ? Math.max(0.05, Math.min((W - 2 * pad) / BOARD_W, (h - 2 * pad) / BOARD_H)) : 0);
      const full = fitIn(H);
      // between the chips: they already keep clear of the frame, so half the padding is enough there
      const top = this.insets.top, bottom = this.insets.bottom, inner = H - top - bottom;
      const ipad = Math.min(pad, 8);
      const between = W > 0 && inner > 0 ? Math.max(0.05, Math.min((W - 2 * pad) / BOARD_W, (inner - 2 * ipad) / BOARD_H)) : 0;
      const use = (top || bottom) && between >= full * 0.8;
      this._insetOn = !!use;
      this.fitScale = (use ? between : full) || 1;
      this._areaH = use ? inner : H;
      this._vpad = use ? ipad : pad;
      this.ox = W / 2;
      // the board stays in the middle of the canvas when it is clear of the chips there; otherwise it moves
      // just far enough to be clear of them
      const half = BOARD_H * this.fitScale / 2 + ipad;
      this.oy = !use ? H / 2 : (top + half <= H - bottom - half ? clamp(H / 2, top + half, H - bottom - half) : top + inner / 2);
      this._updateScale();
      // a hidden canvas (another tab is showing on a phone) has no size: the close-up waits for it to come back
      if (!(W > 0 && H > 0)) return;
      // A wished close-up waits while this canvas needs none (a level that arrived with parts on a phone held on
      // its side gets it when the phone is turned upright); the player's own zoom ends the wish.
      if (this._hlPending) { this._hlPending = false; this._hlView(true); }
      if (this._wantFocus) {
        // v1.4: two wishes. true: the close-up that the player's parts bring (as before; it ends with the last
        // part). 'dense': the close-up of a dense board (_dense), empty or not, also while the tutorial points at
        // the board; on a canvas that does not show the board dense it waits and brings nothing.
        if (this._wantFocus === true && !this._playerCount()) this._wantFocus = this._bankUnits() < Infinity ? 'dense' : false;
        if (!this._autoView || this._focused) this._wantFocus = false;
        else if (this._wantFocus && this._focusScale() && (this._wantFocus === true || this._dense())) { this._wantFocus = false; this._focused = true; this._panned = false; this._focusId = null; }
      }
      if (this._focused) this._applyFocus();
      // The close-up panned by a drag at the edge is still the editor's own view, not the player's zoom: on
      // a canvas that needs no close-up any more (the phone was turned on its side) the whole board returns,
      // and the close-up with it when the canvas needs one again.
      else if (this._panned && this._autoView && !this._focusScale()) { this._panned = false; this._wish(); this._frameAll(); }
    }

    // v1.1 (level transition): a clean copy of the board as it is drawn now, no selection / hover / tutorial ring.
    // -> { canvas (device pixels, only the board), rect {x,y,w,h} (client CSS px of that region), dpr } | null
    snapshot() {
      if (this._destroyed || !this.W || !this.H || !this.canvas.width || !this.canvas.height) return null;
      const cr = this.canvas.getBoundingClientRect();
      if (!(cr.width > 1 && cr.height > 1)) return null;
      const keep = { selection: this.selection, pending: this.pending, hover: this.hover, hoverWorld: this.hoverWorld,
        wireDrag: this.wireDrag, highlight: this.highlight, flashState: this.flashState, _kbdFocus: this._kbdFocus };
      Object.assign(this, { selection: null, pending: null, hover: null, hoverWorld: null, wireDrag: null, highlight: null, flashState: null, _kbdFocus: false });
      this._quiet = true;   // no edge tags in the copy
      let out = null;
      try {
        this._draw(this._lastFrame || nowMs());
        const dpr = this.dpr, a = this.worldToScreen(-12, -12), b = this.worldToScreen(BOARD_W + 12, BOARD_H + 12);
        const x0 = clamp(Math.floor(a[0]), 0, this.W), y0 = clamp(Math.floor(a[1]), 0, this.H);
        const x1 = clamp(Math.ceil(b[0]), 0, this.W), y1 = clamp(Math.ceil(b[1]), 0, this.H);
        if (x1 - x0 >= 8 && y1 - y0 >= 8) {
          const copy = document.createElement('canvas');
          copy.width = Math.max(1, Math.round((x1 - x0) * dpr));
          copy.height = Math.max(1, Math.round((y1 - y0) * dpr));
          copy.getContext('2d').drawImage(this.canvas, Math.round(x0 * dpr), Math.round(y0 * dpr), copy.width, copy.height, 0, 0, copy.width, copy.height);
          const kx = cr.width / this.W, ky = cr.height / this.H;
          out = { canvas: copy, rect: { x: cr.left + x0 * kx, y: cr.top + y0 * ky, w: (x1 - x0) * kx, h: (y1 - y0) * ky }, dpr };
        }
      } catch (e) { out = null; }
      this._quiet = false;
      Object.assign(this, keep);
      this.requestDraw();
      return out;
    }

    flash(kind) {
      this.flashState = { kind: kind === 'fail' ? 'fail' : 'success', t0: nowMs() };
      this.requestDraw();
    }

    destroy() {
      if (this._destroyed) return;
      this._destroyed = true;
      if (this._raf) cancelAnimationFrame(this._raf);
      this._raf = 0;
      const c = this.canvas;
      c.removeEventListener('pointerdown', this._onDown);
      c.removeEventListener('pointermove', this._onMove);
      c.removeEventListener('pointerup', this._onUp);
      c.removeEventListener('pointercancel', this._onCancel);
      c.removeEventListener('pointerleave', this._onLeave);
      c.removeEventListener('wheel', this._onWheel);
      c.removeEventListener('keydown', this._onKey);
      c.removeEventListener('contextmenu', this._onCtx);
      c.removeEventListener('focus', this._onFocus);
      c.removeEventListener('blur', this._onBlur);
      document.removeEventListener('visibilitychange', this._onVis);
      document.removeEventListener('keydown', this._onDocKey);
      document.removeEventListener('pointerdown', this._onDocPointer, true);
      window.removeEventListener('resize', this._onWinResize);
      if (this._ro) this._ro.disconnect();
      const mq = this._mq;
      if (mq) { if (mq.removeEventListener) mq.removeEventListener('change', this._onMQ); else if (mq.removeListener) mq.removeListener(this._onMQ); }
      if (c.parentNode) c.parentNode.removeChild(c);
    }

    // ---- extras (not in the contract; harmless helpers for the UI / tests) ----
    clientToWorld(clientX, clientY) {
      const r = this.canvas.getBoundingClientRect();
      const w = this.screenToWorld(clientX - r.left, clientY - r.top);
      return { x: w[0], y: w[1] };
    }
    worldToClient(x, y) {
      const r = this.canvas.getBoundingClientRect();
      const s = this.worldToScreen(x, y);
      return { x: r.left + s[0], y: r.top + s[1] };
    }
    getSelection() { return this.selection ? Object.assign({}, this.selection) : null; }
    getView() { return { zoom: this.view.zoom, cx: this.view.cx, cy: this.view.cy, scale: this.scale, fitScale: this.fitScale, focused: !!this._focused, auto: !!this._autoView }; }
    cancelWire() { this.pending = null; this.wireDrag = null; this.requestDraw(); }

    // ------------------------------------------------------------------
    // scene
    // ------------------------------------------------------------------
    _buildScene(level, circuit) {
      this._wirePlan = null;
      this.comps = []; this.compById.clear(); this.kindOf.clear();
      this.wires = []; this.wireKind.clear();
      if (!level) return;
      fixedCompsFor(level).forEach((f) => {
        const c = deepClone(f);
        if (!c.name && typeof c.id === 'string' && c.id.indexOf(':') > 0) c.name = c.id.slice(c.id.indexOf(':') + 1);
        this._addComp(c, 'fixed');
      });
      (level.locked || []).forEach((l) => {
        const c = deepClone(l);
        const ov = this._lockedPos[c.id];
        if (ov) { c.x = ov.x; c.y = ov.y; }
        this._addComp(c, 'locked');
      });
      ((circuit && circuit.comps) || []).forEach((p) => {
        if (!p || this.compById.has(p.id)) return;
        const c = deepClone(p);
        // a circuit saved by an older version may hold a part whose pins are off the board, or one that
        // sits on a switch or a lamp: it comes back in (a part that is fine keeps its exact position)
        if (isFinite(c.x) && isFinite(c.y)) {
          const b = boundsFor(c.type);
          c.x = clamp(c.x, b.x0, b.x1); c.y = clamp(c.y, b.y0, b.y1);
          if (!this._ioClear(c.type, c.x, c.y)) { const q = this._settle(c.type, c.x, c.y); if (q) { c.x = q.x; c.y = q.y; } }
        }
        this._addComp(c, 'player');
      });
      const seen = new Set();
      (level.lockedWires || []).forEach((w) => {
        if (!w || !w.a || !w.b) return;
        const c = deepClone(w); c.id = c.id || ('lw' + (seen.size + 1));
        seen.add(c.id); this.wires.push(c); this.wireKind.set(c.id, 'locked');
      });
      ((circuit && circuit.wires) || []).forEach((w) => {
        if (!w || !w.a || !w.b || seen.has(w.id)) return;
        const c = deepClone(w); seen.add(c.id); this.wires.push(c); this.wireKind.set(c.id, 'player');
      });
      this._ioHit = this._bankHits();
    }
    // v1.4 (E7): the switches of one number stand in a bank at the chip pin pitch (40 units), closer than a
    // switch's press box is tall (44), so two boxes would share a strip and the switch drawn later would win there.
    // A switch or a lamp with a neighbour above or below that close gets half of the gap on that side instead.
    // -> Map(comp id -> [x0, y0, x1, y1]) of the boxes that differ from geom(type).hit
    _bankHits() {
      const io = this.comps.filter((c) => this.kindOf.get(c.id) === 'fixed' && (c.type === 'IN' || c.type === 'OUT') && isFinite(c.x) && isFinite(c.y));
      const m = new Map();
      for (const c of io) {
        const h = geom(c.type).hit;
        let up = h[1], down = h[3];
        for (const o of io) {
          if (o === c) continue;
          const q = geom(o.type).hit;
          if (o.x + q[0] >= c.x + h[2] || o.x + q[2] <= c.x + h[0]) continue;   // not above or below it
          const d = o.y - c.y;
          if (d < 0 && d + q[3] > h[1]) up = Math.max(up, d / 2);
          if (d > 0 && d + q[1] < h[3]) down = Math.min(down, d / 2);
        }
        if (up !== h[1] || down !== h[3]) m.set(c.id, [h[0], up, h[2], down]);
      }
      return m;
    }
    _addComp(c, kind) {
      this._wirePlan = null;
      this.comps.push(c); this.compById.set(c.id, c); this.kindOf.set(c.id, kind);
    }
    _removeComp(id) {
      const c = this.compById.get(id);
      if (!c) return;
      this._wirePlan = null;
      this.comps = this.comps.filter((x) => x.id !== id);
      this.compById.delete(id); this.kindOf.delete(id); this.pops.delete(id);
      this.wires.filter((w) => w.a.comp === id || w.b.comp === id).forEach((w) => this._removeWire(w.id));
      if (this.pending && this.pending.comp === id) this.pending = null;
    }
    _removeWire(id) {
      this._wirePlan = null;
      this.wires = this.wires.filter((w) => w.id !== id);
      this.wireKind.delete(id);
    }
    _nextWireId() {
      const used = new Set(this.wires.map((w) => w.id));
      if (typeof SPICE.nextWireId === 'function') {
        try { const id = SPICE.nextWireId(this.getCircuit()); if (id && !used.has(id)) return id; } catch (e) { /* fall back */ }
      }
      for (let n = 1; ; n++) if (!used.has('w' + n)) return 'w' + n;
    }
    // ---------- where a part may be ----------
    // on the grid, the whole footprint (body and every pin) on the board
    _clampPos(type, x, y) {
      const b = boundsFor(type);
      return { x: clamp(snap(x), b.x0, b.x1), y: clamp(snap(y), b.y0, b.y1) };
    }
    _ioRects() {
      const out = [];
      for (const c of this.comps) {
        const k = this.kindOf.get(c.id) === 'fixed' ? IO_KEEP[c.type] || RAIL_KEEP[c.type] : null;
        if (k) out.push([c.x + k[0], c.y + k[1], c.x + k[2], c.y + k[3]]);
      }
      // v1.4 (E7): … and the name and value of a number (level.groups) above or below its switches or lamps
      // (at the text's own size: where a part may be does not depend on the zoom)
      this._nominalText = true;
      try { for (const m of this._groupMarks()) out.push([m.label[0], m.label[1], m.label[2], m.label[3]]); } finally { this._nominalText = false; }
      return out;
    }
    // is a part of this type at (x, y) clear of every input switch, output lamp and power rail (with its name)?
    _ioClear(type, x, y, io) {
      const r = footRect(type), f = [x + r[0], y + r[1], x + r[2], y + r[3]];
      return (io || this._ioRects()).every((k) => rectGap(f, k) >= IO_GAP);
    }
    // The grid spot nearest to (x, y) where a part of this type has its footprint on the board and clear of
    // the switches and lamps; with opt.parts also clear (one grid unit) of every other part's footprint
    // (opt.skip: the id of the part being placed). -> {x, y} | null (no such spot)
    _settle(type, x, y, opt) {
      const b = boundsFor(type), r = footRect(type), io = this._ioRects();
      const parts = [];
      if (opt && opt.parts) {
        for (const c of this.comps) {
          if (c.id === opt.skip || !isFinite(c.x) || !isFinite(c.y) || (this.kindOf.get(c.id) === 'fixed' && IO_KEEP[c.type])) continue;
          const q = footRect(c.type);
          parts.push([c.x + q[0], c.y + q[1], c.x + q[2], c.y + q[3]]);
        }
      }
      const ok = (px, py) => {
        const f = [px + r[0], py + r[1], px + r[2], py + r[3]];
        return io.every((k) => rectGap(f, k) >= IO_GAP) && parts.every((k) => rectGap(f, k) >= GRID);
      };
      const first = this._clampPos(type, x, y);
      if (ok(first.x, first.y)) return first;
      let best = null, bd = Infinity;
      for (let py = b.y0; py <= b.y1; py += GRID) {
        for (let px = b.x0; px <= b.x1; px += GRID) {
          const d = (px - x) * (px - x) + (py - y) * (py - y);
          if (d < bd && ok(px, py)) { bd = d; best = { x: px, y: py }; }
        }
      }
      return best;
    }
    _autoPlace() {
      for (let y = 100; y <= 500; y += GRID) {
        for (let x = 200; x <= 800; x += GRID) {
          if (this.comps.every((c) => Math.hypot(c.x - x, c.y - y) >= 90)) return { x, y };
        }
      }
      const n = this.comps.length;
      return { x: snap(500 + ((n * 37) % 120) - 60), y: snap(300 + ((n * 53) % 120) - 60) };
    }
    _pinWorld(compId, pin) {
      const c = this.compById.get(compId);
      if (!c) return null;
      const p = geom(c.type).pins[pin];
      if (!p) return null;
      return { x: c.x + p[0], y: c.y + p[1], dx: p[2], dy: p[3] };
    }
    _pinPosByKey(k) {
      const s = splitKey(k);
      return s ? this._pinWorld(s[0], s[1]) : null;
    }
    _movePart(c, pos) {
      if (c.x === pos.x && c.y === pos.y) return;
      c.x = pos.x; c.y = pos.y;
      this._wirePlan = null; // even an unconnected part can obstruct a wire
    }
    _routes() {
      // Geometry changes invalidate the whole board, but pan, animation and live inputs don't.
      if (this._wirePlan) return this._wirePlan;
      const pins = [], boxes = [];
      for (const c of this.comps) {
        if (!Number.isFinite(c.x) || !Number.isFinite(c.y)) continue;
        const g = geom(c.type), world = r => [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]];
        for (const pin of g.pinList) pins.push({ comp: c.id, pin, ...this._pinWorld(c.id, pin) });
        const foot = footRect(c.type), keep = IO_KEEP[c.type] || RAIL_KEEP[c.type];
        const rect = keep ? [Math.min(keep[0], foot[0]), Math.min(keep[1], foot[1]),
          Math.max(keep[2], foot[2]), Math.max(keep[3], foot[3])] : foot;
        boxes.push({ body: world(g.box), foot: world(rect), fixed: !!keep });
        // Leave space for the symbol text too, without closing narrow gaps between rows.
        if (c.type === 'R') boxes.push({ label: world([14, -18, 58, 17]) });
        else if (c.type === 'NMOS' || c.type === 'PMOS') boxes.push({ label: world([26, -40, 70, 40]) });
        else if (!keep) boxes.push({ label: world([g.box[0], g.box[1] - 25, 14, g.box[1] - 6]) });
      }
      for (const m of this._groupMarks()) boxes.push({ label: m.rect });
      this._wirePlan = new SPICE.WireRouter({ pins, boxes, wires: this.wires, width: BOARD_W, height: BOARD_H });
      return this._wirePlan;
    }
    _curveFor(a, b) { return this._routes().get(a, b); }
    _isMovable(id) { const k = this.kindOf.get(id); return k === 'player' || k === 'locked'; }

    // ---------- live values ----------
    _pinVal(key) {
      const sim = this.sim;
      if (!sim) return null;
      if (sim.netOfPin && sim.nets) {
        const i = sim.netOfPin[key];
        if (i != null && sim.nets[i]) return { v: normVal(sim.nets[i].value), weak: sim.nets[i].strength === 'weak' };
      }
      if (sim.pinValues && key in sim.pinValues) return { v: normVal(sim.pinValues[key]), weak: false };
      return null;
    }
    _flowDir(w) {
      const ka = pk(w.a.comp, w.a.pin), kb = pk(w.b.comp, w.b.pin);
      if (this._currentSet.has(ka + '>' + kb)) return 1;
      if (this._currentSet.has(kb + '>' + ka)) return -1;
      const ca = this.compById.get(w.a.comp), cb = this.compById.get(w.b.comp);
      const da = ca ? pinDir(ca.type, w.a.pin) : 'io', db = cb ? pinDir(cb.type, w.b.pin) : 'io';
      if (da === 'out' && db !== 'out') return 1;
      if (db === 'out' && da !== 'out') return -1;
      if (db === 'in' && da !== 'in') return 1;
      if (da === 'in' && db !== 'in') return -1;
      return 1;
    }

    // ------------------------------------------------------------------
    // view transform
    // ------------------------------------------------------------------
    _updateScale() { this.scale = this.fitScale * this.view.zoom; }
    worldToScreen(x, y) {
      return [(x - this.view.cx) * this.scale + this.ox, (y - this.view.cy) * this.scale + this.oy];
    }
    screenToWorld(x, y) {
      return [(x - this.ox) / this.scale + this.view.cx, (y - this.oy) / this.scale + this.view.cy];
    }
    _clampView() {
      this.view.cx = clamp(this.view.cx, 0, BOARD_W);
      this.view.cy = clamp(this.view.cy, 0, BOARD_H);
    }
    _zoomAt(sx, sy, f) {
      const before = this.screenToWorld(sx, sy);
      this.view.zoom = clamp(this.view.zoom * f, ZOOM_MIN, ZOOM_MAX);
      this._updateScale();
      this.view.cx = before[0] - (sx - this.ox) / this.scale;
      this.view.cy = before[1] - (sy - this.oy) / this.scale;
      this._clampView();
      this.requestDraw();
    }

    // ------------------------------------------------------------------
    // DOM & input
    // ------------------------------------------------------------------
    _initDom() {
      const c = this.canvas = document.createElement('canvas');
      c.className = 'spice-editor-canvas';
      c.tabIndex = 0;
      c.setAttribute('role', 'application');
      c.setAttribute('aria-label', tx('editor.canvasAria'));
      Object.assign(c.style, {
        position: 'absolute', left: '0', top: '0', width: '100%', height: '100%', display: 'block',
        touchAction: 'none', outline: 'none', userSelect: 'none', webkitUserSelect: 'none',
        webkitTapHighlightColor: 'transparent', cursor: 'default',
      });
      let pos = '';
      try { pos = getComputedStyle(this.container).position; } catch (e) { pos = ''; }
      if (!pos || pos === 'static') this.container.style.position = 'relative';
      this.container.appendChild(c);
      this.ctx = c.getContext('2d');

      this._onDown = (e) => this._pointerDown(e);
      this._onMove = (e) => this._pointerMove(e);
      this._onUp = (e) => this._pointerUp(e, false);
      this._onCancel = (e) => this._pointerUp(e, true);
      this._onLeave = (e) => { if (e.pointerType === 'mouse' && !this.gesture) { this.hover = null; this.hoverWorld = null; this._emitHover(null); this.requestDraw(); } };
      this._onWheel = (e) => this._wheel(e);
      this._onKey = (e) => this._key(e);
      this._onCtx = (e) => e.preventDefault();
      this._onFocus = () => this.requestDraw();
      this._onBlur = () => { this._kbdFocus = false; this.requestDraw(); };
      this._onVis = () => {
        if (document.hidden) { if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; } else this.requestDraw();
      };
      this._onWinResize = () => this.resize();
      this._onDocPointer = (e) => {
        const t = e.pointerType === 'touch' || e.pointerType === 'pen';
        if (t !== this._touchMode) { this._touchMode = t; this.requestDraw(); }
      };
      // Delete/Backspace also works right after tapping a palette or toolbar button (focus is not on
      // the canvas then). Never while typing in a field, and only while the editor is on screen.
      this._onDocKey = (e) => {
        if (e.defaultPrevented || e.target === this.canvas || (e.key !== 'Delete' && e.key !== 'Backspace')) return;
        if (!this.selection || !this.canvas.isConnected || this.canvas.offsetParent === null || !this.W) return;
        const a = document.activeElement;
        if (a && a !== document.body && a.tagName !== 'BUTTON') return;
        e.preventDefault();
        this.deleteSelection();
      };
      c.addEventListener('pointerdown', this._onDown);
      c.addEventListener('pointermove', this._onMove);
      c.addEventListener('pointerup', this._onUp);
      c.addEventListener('pointercancel', this._onCancel);
      c.addEventListener('pointerleave', this._onLeave);
      c.addEventListener('wheel', this._onWheel, { passive: false });
      c.addEventListener('keydown', this._onKey);
      c.addEventListener('contextmenu', this._onCtx);
      c.addEventListener('focus', this._onFocus);
      c.addEventListener('blur', this._onBlur);
      document.addEventListener('visibilitychange', this._onVis);
      document.addEventListener('keydown', this._onDocKey);
      document.addEventListener('pointerdown', this._onDocPointer, true);
      window.addEventListener('resize', this._onWinResize);
      if (typeof ResizeObserver !== 'undefined') {
        this._ro = new ResizeObserver(() => this.resize());
        this._ro.observe(this.container);
      }
      this.resize();
    }

    _emit(type, payload) {
      const fn = this.opts && this.opts.onEvent;
      if (typeof fn === 'function') safeCall(() => fn(type, payload));
    }
    _setSelection(sel) {
      const a = this.selection, b = sel || null;
      if ((a && b && a.kind === b.kind && a.id === b.id) || (!a && !b)) return;
      this.selection = b;
      this._emit('select', b ? { kind: b.kind, id: b.id } : null);
      this.requestDraw();
    }
    _local(e) {
      const r = this.canvas.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    }

    // ---------- hit testing (screen CSS px in, world out) ----------
    _badgeWorld() {
      const s = this.selection;
      if (!s) return null;
      // A press goes to the badge only when it is nearer to it than to any pin (_hitTest), so a badge
      // closer than (badge radius + pin radius) to a pin would steal presses meant for that pin: on a
      // phone a tap 12 px off a fresh NMOS's G deleted it. Badge spots must be at least that far from
      // every pin on the board and inside the canvas; none → no badge (the toolbar 删除 button and the
      // Delete key still work).
      const need = this._touchMode ? BADGE_HIT_TOUCH_PX + PIN_HIT_TOUCH_PX : BADGE_HIT_PX + PIN_HIT_PX;
      const pins = [];
      for (const o of this.comps) {
        const og = geom(o.type);
        for (const name of og.pinList) { const p = og.pins[name]; pins.push(this.worldToScreen(o.x + p[0], o.y + p[1])); }
      }
      const clear = (wx, wy) => {
        const q = this.worldToScreen(wx, wy);
        if (q[0] < 12 || q[1] < 12 || q[0] > this.W - 12 || q[1] > this.H - 12) return false;
        return pins.every((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= need);
      };
      if (s.kind === 'comp') {
        if (this.kindOf.get(s.id) !== 'player') return null;
        const c = this.compById.get(s.id);
        if (!c) return null;
        // the tutorial is pointing at one of this part's pins: no ✕ next to the thing to tap
        const hl = typeof this.highlight === 'string' && this.highlight.indexOf('pin:' + c.id + '.') === 0;
        if (hl) return null;
        const g = geom(c.type);
        const sc = this.scale;
        const [x0, y0, x1, y1] = g.box, mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
        // ring by ring around the part, corners and edges in this order
        for (const offPx of [12, 22, 34]) {
          const off = offPx / sc;
          const spots = [[x1 + off, y0 - off], [mx, y0 - off], [x0 - off, y0 - off], [x1 + off, my],
            [x1 + off, y1 + off], [mx, y1 + off], [x0 - off, y1 + off], [x0 - off, my]];
          for (const sp of spots) if (clear(c.x + sp[0], c.y + sp[1])) return { x: c.x + sp[0], y: c.y + sp[1] };
        }
        return null;
      }
      if (this.wireKind.get(s.id) !== 'player') return null;
      const w = this.wires.find((x) => x.id === s.id);
      const cv = w && this._curveFor(w.a, w.b);
      if (!cv) return null;
      // above / below the middle of the wire, then around its thirds
      for (const t of [0.5, 0.35, 0.65]) {
        const m = cv.at(cv.len * t);
        for (const dy of [-20, 20]) if (clear(m[0], m[1] + dy / this.scale)) return { x: m[0], y: m[1] + dy / this.scale };
      }
      return null;
    }
    _nearestPin(sx, sy, radiusPx, exclude) {
      let best = null, bd = radiusPx;
      for (const c of this.comps) {
        const g = geom(c.type);
        for (const name of g.pinList) {
          if (exclude && exclude.comp === c.id && exclude.pin === name) continue;
          const p = g.pins[name];
          const s = this.worldToScreen(c.x + p[0], c.y + p[1]);
          const d = Math.hypot(s[0] - sx, s[1] - sy);
          if (d <= bd) { bd = d; best = { comp: c.id, pin: name, d }; }
        }
      }
      return best;
    }
    _compAt(wx, wy, padW) {
      for (let i = this.comps.length - 1; i >= 0; i--) {
        const c = this.comps[i];
        const bank = this._ioHit && this._ioHit.get(c.id);   // a switch or a lamp in a bank: no padding between neighbours
        const h = bank || geom(c.type).hit, padY = bank ? 0 : padW;
        if (wx >= c.x + h[0] - padW && wx <= c.x + h[2] + padW && wy >= c.y + h[1] - padY && wy <= c.y + h[3] + padY) return c;
      }
      return null;
    }
    _insideBox(c, wx, wy) {
      const b = geom(c.type).box;
      return wx >= c.x + b[0] && wx <= c.x + b[2] && wy >= c.y + b[1] && wy <= c.y + b[3];
    }
    // fixed single-pin parts whose whole body acts as their pin (big touch targets)
    _proxyPin(c) {
      if (!c || this.kindOf.get(c.id) !== 'fixed') return null;
      if (c.type === 'OUT' || c.type === 'VDD' || c.type === 'GND') return { comp: c.id, pin: 'P' };
      return null;
    }
    _hitTest(sx, sy, ptype) {
      const touch = ptype === 'touch' || ptype === 'pen';
      const s = this.scale;
      const w = this.screenToWorld(sx, sy);
      const R = touch ? PIN_HIT_TOUCH_PX : PIN_HIT_PX;
      const pin = this._nearestPin(sx, sy, R);
      const b = this._badgeWorld();
      if (b) {
        const bs = this.worldToScreen(b.x, b.y);
        const db = Math.hypot(bs[0] - sx, bs[1] - sy);
        // a pin closer to the press than the ✕ badge wins (never delete when aiming at a pin)
        if (db <= (touch ? BADGE_HIT_TOUCH_PX : BADGE_HIT_PX) && !(pin && pin.d < db)) return { kind: 'badge' };
      }
      const comp = this._compAt(w[0], w[1], 2 / s);
      // Inside a part's body the body wins unless the press is close to a pin (0.55 R) and nearer to the
      // pin than to the body's centre. At small scales a whole IN switch is within R of its pin, and a tap
      // on the switch must flip it, not start a wire. While a two-tap wire is pending, near pins win.
      let pinWins = !!pin && (!comp || !this._insideBox(comp, w[0], w[1]));
      if (pin && !pinWins && pin.d <= R * 0.55) {
        const bx = geom(comp.type).box, bc = this.worldToScreen(comp.x + (bx[0] + bx[2]) / 2, comp.y + (bx[1] + bx[3]) / 2);
        pinWins = !!this.pending || pin.d < Math.hypot(bc[0] - sx, bc[1] - sy);
      }
      // On a phone both 24 px pin targets can cover the entire return loop. Keep the centre
      // of each pin and two-tap wiring reliable, but allow a direct press on the exposed line.
      if (pinWins && !comp && !this.pending && pin.d > 11) {
        const wire = this._wireAt(w, (touch ? 5 : 3) / s);
        if (wire) return wire;
      }
      if (pinWins) return { kind: 'pin', pin: { comp: pin.comp, pin: pin.pin } };
      if (comp) {
        const proxy = this._proxyPin(comp);
        if (proxy) return { kind: 'pin', pin: proxy, proxy: true };
        return { kind: 'comp', id: comp.id };
      }
      return this._wireAt(w, (touch ? 14 : 8) / s) || { kind: 'empty' };
    }
    _wireAt(w, tol) {
      let bestW = null, bd = tol * tol;
      for (const wire of this.wires) {
        const cv = this._curveFor(wire.a, wire.b);
        if (!cv) continue;
        const d = cv.dist2(w[0], w[1]);
        // At the crown of a bridge two centrelines coincide. The visible, upper one wins.
        if (d <= tol * tol && cv.jumps.some(j => Math.hypot(w[0] - j.x, w[1] - j.y) <= j.r * 1.25
            && d <= (j.r * .38) ** 2)) return { kind: 'wire', id: wire.id };
        if (d <= bd) { bd = d; bestW = wire; }
      }
      return bestW ? { kind: 'wire', id: bestW.id } : null;
    }
    _snapTarget(sx, sy, from) {
      const pin = this._nearestPin(sx, sy, SNAP_PX, from);
      if (pin) {
        // A release back on the source isn't a request to snap to its neighbouring pin.
        if (pin.comp === from.comp) {
          const src = this._pinWorld(from.comp, from.pin);
          if (!src) return null;
          const [x, y] = this.worldToScreen(src.x, src.y);
          if (Math.hypot(sx - x, sy - y) <= pin.d) return null;
        }
        return { comp: pin.comp, pin: pin.pin };
      }
      const w = this.screenToWorld(sx, sy);
      const c = this._compAt(w[0], w[1], 0);
      const proxy = this._proxyPin(c);
      if (proxy && !(proxy.comp === from.comp && proxy.pin === from.pin)) return proxy;
      return null;
    }

    // ---------- pointer events ----------
    _pointerDown(e) {
      if (this._destroyed) return;
      if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 1) return;
      try { this.canvas.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      this._kbdFocus = false;
      this._emitHover(null);   // a press (drag, wiring, tap) ends the hover; _pointerUp reports it again
      try { this.canvas.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      e.preventDefault();
      const p = this._local(e);
      this.pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
      if (this.pointers.size === 2) { this._startPinch(); return; }
      if (this.pointers.size > 2 || this.pinch) return;
      const hit = e.button === 1 ? { kind: 'empty' } : this._hitTest(p.x, p.y, e.pointerType);
      const g = { id: e.pointerId, hit, sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false, mode: null, ptype: e.pointerType };
      if (hit.kind === 'comp' && this._isMovable(hit.id)) {
        const c = this.compById.get(hit.id);
        const w = this.screenToWorld(p.x, p.y);
        g.orig = { x: c.x, y: c.y };
        g.off = { x: w[0] - c.x, y: w[1] - c.y };
      }
      this.gesture = g;
      this.requestDraw();
    }

    _pointerMove(e) {
      if (this._destroyed) return;
      const p = this._local(e);
      const rec = this.pointers.get(e.pointerId);
      if (rec) { rec.x = p.x; rec.y = p.y; }
      if (this.pinch) { this._updatePinch(); return; }
      const g = this.gesture;
      if (!g || g.id !== e.pointerId) {
        if (e.pointerType === 'mouse' && this.pointers.size === 0) this._hoverAt(p.x, p.y);
        return;
      }
      if (!g.moved) {
        const slop = g.ptype === 'mouse' ? TAP_SLOP_MOUSE : TAP_SLOP_TOUCH;
        if (Math.hypot(p.x - g.sx, p.y - g.sy) <= slop) return;
        g.moved = true;
        const h = g.hit;
        if (h.kind === 'pin') {
          g.mode = 'wire';
          this.pending = null;
          this.wireDrag = { from: h.pin, wx: 0, wy: 0, target: null };
        } else if (h.kind === 'comp' && g.orig) {
          g.mode = 'move';
          this._setSelection({ kind: 'comp', id: h.id });
        } else {
          g.mode = 'pan';
        }
      }
      if (g.mode === 'wire' || g.mode === 'move') {
        this._dragApply(g, p.x, p.y);
      } else if (g.mode === 'pan') {
        this._autoView = false; this._focused = false;   // the player's own view from here on
        this.view.cx -= (p.x - g.lx) / this.scale;
        this.view.cy -= (p.y - g.ly) / this.scale;
        this._clampView();
        this.canvas.style.cursor = 'grabbing';
      }
      g.lx = p.x; g.ly = p.y;
      this.requestDraw();
    }

    _pointerUp(e, cancelled) {
      if (this._destroyed) return;
      const p = this._local(e);
      this.pointers.delete(e.pointerId);
      try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      if (this.pinch) {
        if (this.pointers.size < 2) this.pinch = null;
        this.gesture = null;
        this.requestDraw();
        return;
      }
      const g = this.gesture;
      if (!g || g.id !== e.pointerId) return;
      this.gesture = null;
      if (cancelled) {
        if (g.mode === 'move') this._revertMove(g);
        this.wireDrag = null;
        this.requestDraw();
        return;
      }
      if (!g.moved) {
        this._tap(g.hit);
      } else if (g.mode === 'wire') {
        const wd = this.wireDrag;
        this.wireDrag = null;
        const target = wd && this._snapTarget(p.x, p.y, wd.from);
        if (wd && target) this._tryWire(wd.from, target);
        else if (wd) {
          const back = this._nearestPin(p.x, p.y, SNAP_PX);
          if (back && back.comp === wd.from.comp && back.pin === wd.from.pin) this._emit('invalid', { message: tx('editor.selfWire') });
        }
      } else if (g.mode === 'move') {
        const c = this.compById.get(g.hit.id);
        // dropped on a switch or a lamp: it moves to the nearest spot that is clear of them
        if (c && !this._ioClear(c.type, c.x, c.y)) {
          const q = this._settle(c.type, c.x, c.y);
          if (q) this._movePart(c, q);
        }
        if (c && (c.x !== g.orig.x || c.y !== g.orig.y)) {
          if (this.kindOf.get(c.id) === 'locked') this._lockedPos[c.id] = { x: c.x, y: c.y };
          else this._emit('change', { reason: 'move' });
        }
      }
      if (e.pointerType === 'mouse') this._hoverAt(p.x, p.y);
      this.requestDraw();
    }

    // a wire or a part follows the pointer (also called while the view pans under a still pointer)
    _dragApply(g, sx, sy) {
      if (g.mode === 'wire' && this.wireDrag) {
        const w = this.screenToWorld(sx, sy);
        this.wireDrag.wx = w[0]; this.wireDrag.wy = w[1];
        this.wireDrag.target = this._snapTarget(sx, sy, this.wireDrag.from);
        this.canvas.style.cursor = 'crosshair';
      } else if (g.mode === 'move') {
        const c = this.compById.get(g.hit.id);
        if (c) {
          const w = this.screenToWorld(sx, sy);
          // the footprint stays on the board: no pin can be dragged past the edge
          const q = this._clampPos(c.type, w[0] - g.off.x, w[1] - g.off.y);
          this._movePart(c, q);
        }
        this.canvas.style.cursor = 'grabbing';
      }
    }
    // Zoomed in, a wire or a part dragged to the edge of the canvas pans the view toward the part of the
    // board that is out of sight, so a wire can reach a pin that was off screen when the drag began.
    _edgePan(sec) {
      this._edgePanning = false;
      const g = this.gesture;
      if (!g || !g.moved || (g.mode !== 'wire' && g.mode !== 'move') || !this.W || !this.H) return;
      const pull = (v, size) => (v < EDGE_PAN_PX ? -clamp((EDGE_PAN_PX - v) / EDGE_PAN_PX, 0, 1)
        : v > size - EDGE_PAN_PX ? clamp((v - (size - EDGE_PAN_PX)) / EDGE_PAN_PX, 0, 1) : 0);
      const kx = pull(g.lx, this.W), ky = pull(g.ly, this.H);
      if (!kx && !ky) return;
      const s = this.scale, m = this._pad / s;
      const v0 = this.screenToWorld(0, 0), v1 = this.screenToWorld(this.W, this.H);
      const step = EDGE_PAN_SPEED * sec / s;
      const room = (k, lo, hi) => (k < 0 ? -Math.min(-k * step, Math.max(0, lo)) : Math.min(k * step, Math.max(0, hi)));
      const dx = room(kx, v0[0] + m, BOARD_W + m - v1[0]), dy = room(ky, v0[1] + m, BOARD_H + m - v1[1]);
      if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) return;
      this.view.cx += dx; this.view.cy += dy;
      this._focused = false;   // the framing is no longer the close-up's own: a resize keeps this view (the next part placed frames again)
      this._panned = true;
      this._edgePanning = true;
      this._dragApply(g, g.lx, g.ly);
    }

    _revertMove(g) {
      const c = g && g.hit && this.compById.get(g.hit.id);
      if (c && g.orig) this._movePart(c, g.orig);
    }

    _tap(hit) {
      if (hit.kind === 'badge') { this.deleteSelection(); return; }
      if (hit.kind === 'pin') {
        const pin = hit.pin;
        if (this.pending) {
          const a = this.pending;
          this.pending = null;
          if (!(a.comp === pin.comp && a.pin === pin.pin)) this._tryWire(a, pin);
        } else {
          this.pending = { comp: pin.comp, pin: pin.pin };
          this._setSelection(null);
        }
        this.requestDraw();
        return;
      }
      this.pending = null;
      if (hit.kind === 'comp') {
        const c = this.compById.get(hit.id);
        if (c && c.type === 'IN' && this.kindOf.get(c.id) === 'fixed') {
          this._emit('toggleInput', { name: c.name || c.id.slice(3) });
          this.requestDraw();
          return;
        }
        if (c && this.kindOf.get(c.id) === 'fixed') { this._setSelection(null); return; }
        this._setSelection({ kind: 'comp', id: hit.id });
      } else if (hit.kind === 'wire') {
        this._setSelection({ kind: 'wire', id: hit.id });
      } else {
        this._setSelection(null);
      }
      this.requestDraw();
    }

    _tryWire(a, b) {
      if (!a || !b) return false;
      if (a.comp === b.comp && a.pin === b.pin) { this._emit('invalid', { message: tx('editor.selfWire') }); return false; }
      if (!this._pinWorld(a.comp, a.pin) || !this._pinWorld(b.comp, b.pin)) return false;
      const dup = this.wires.some((w) =>
        (w.a.comp === a.comp && w.a.pin === a.pin && w.b.comp === b.comp && w.b.pin === b.pin) ||
        (w.a.comp === b.comp && w.a.pin === b.pin && w.b.comp === a.comp && w.b.pin === a.pin));
      if (dup) { this._emit('invalid', { message: tx('editor.sameWire') }); return false; }
      const wire = { id: this._nextWireId(), a: { comp: a.comp, pin: a.pin }, b: { comp: b.comp, pin: b.pin } };
      this._wirePlan = null;
      this.wires.push(wire);
      this.wireKind.set(wire.id, 'player');
      if (a.comp === b.comp && this._autoView && this._focused && !this._panned) this._applyFocus();
      const t = nowMs();
      [a, b].forEach((q) => { const p = this._pinWorld(q.comp, q.pin); if (p) this.rings.push({ x: p.x, y: p.y, t0: t }); });
      this.requestDraw();
      this._emit('change', { reason: 'wire' });
      this._emit('wired', { a: pk(a.comp, a.pin), b: pk(b.comp, b.pin) });
      return true;
    }

    _startPinch() {
      const g = this.gesture;
      if (g) { if (g.mode === 'move') this._revertMove(g); this.gesture = null; }
      this._autoView = false; this._focused = false;
      this.wireDrag = null;
      const pts = Array.from(this.pointers.values()).slice(0, 2);
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      this.pinch = {
        d0: Math.max(10, Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y)),
        zoom0: this.view.zoom,
        world: this.screenToWorld(mx, my),
      };
      this.requestDraw();
    }
    _updatePinch() {
      const pts = Array.from(this.pointers.values()).slice(0, 2);
      if (pts.length < 2) return;
      const pz = this.pinch;
      const mx = (pts[0].x + pts[1].x) / 2, my = (pts[0].y + pts[1].y) / 2;
      const d = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      this.view.zoom = clamp(pz.zoom0 * d / pz.d0, ZOOM_MIN, ZOOM_MAX);
      this._updateScale();
      this.view.cx = pz.world[0] - (mx - this.ox) / this.scale;
      this.view.cy = pz.world[1] - (my - this.oy) / this.scale;
      this._clampView();
      this.requestDraw();
    }

    _wheel(e) {
      e.preventDefault();
      this._emitHover(null);   // zooming moves the part under the cursor: the next mouse move reports it again
      let dy = e.deltaY;
      if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 400;
      const f = Math.exp(-clamp(dy, -300, 300) * (e.ctrlKey ? 0.01 : 0.0016));
      const p = this._local(e);
      this._autoView = false; this._focused = false;
      this._zoomAt(p.x, p.y, f);
    }

    _hoverAt(sx, sy) {
      const hit = this._hitTest(sx, sy, 'mouse');
      const w = this.screenToWorld(sx, sy);
      const prev = this.hover;
      this.hover = hit;
      this.hoverWorld = { x: w[0], y: w[1] };
      let cur = 'default';
      if (hit.kind === 'pin' || hit.kind === 'badge') cur = hit.kind === 'pin' ? 'crosshair' : 'pointer';
      else if (hit.kind === 'comp') {
        const c = this.compById.get(hit.id);
        cur = c && c.type === 'IN' && this.kindOf.get(c.id) === 'fixed' ? 'pointer' : (this._isMovable(hit.id) ? 'grab' : 'default');
      } else if (hit.kind === 'wire') cur = 'pointer';
      this.canvas.style.cursor = cur;
      const same = prev && prev.kind === hit.kind && prev.id === hit.id &&
        (!prev.pin || (hit.pin && prev.pin.comp === hit.pin.comp && prev.pin.pin === hit.pin.pin));
      if (!same || this.pending) this.requestDraw();
      // 'hover' event (v1.1, CONTRACT §7/§11): the part under the mouse, a pin counts as its part
      const hid = hit.kind === 'comp' ? hit.id : (hit.kind === 'pin' && hit.pin ? hit.pin.comp : null);
      const hc = hid != null ? this.compById.get(hid) : null;
      if (hc) {
        const cr = this.canvas.getBoundingClientRect();
        this._emitHover({ kind: 'comp', id: hc.id, type: hc.type, clientX: cr.left + sx, clientY: cr.top + sy });
      } else this._emitHover(null);
    }
    // emits only when the hovered part changes (null = nothing hovered)
    _emitHover(p) {
      const id = p ? p.id : null;
      if (id === (this._hoverId == null ? null : this._hoverId)) return;
      this._hoverId = id;
      this._emit('hover', p);
    }
    // forget the reported part: the next mouse move over the same part emits 'hover' again
    // (ui.js calls this when something other than the mouse hid the part tooltip, e.g. a key press)
    resetHover() { this._hoverId = null; }

    _key(e) {
      const k = e.key;
      this._kbdFocus = true;
      if (k === 'Delete' || k === 'Backspace') {
        if (this.selection) { e.preventDefault(); this.deleteSelection(); }
      } else if (k === 'Escape') {
        this.pending = null; this.wireDrag = null; this._setSelection(null);
      } else if (k === '+' || k === '=') { e.preventDefault(); this.zoomBy(1.2); }
      else if (k === '-' || k === '_') { e.preventDefault(); this.zoomBy(1 / 1.2); }
      else if (k === '0') { e.preventDefault(); this.fit(); }
      else if (k.indexOf('Arrow') === 0) {
        const s = this.selection;
        const dx = k === 'ArrowLeft' ? -GRID : k === 'ArrowRight' ? GRID : 0;
        const dy = k === 'ArrowUp' ? -GRID : k === 'ArrowDown' ? GRID : 0;
        e.preventDefault();
        if (s && s.kind === 'comp' && this._isMovable(s.id)) {
          const c = this.compById.get(s.id);
          // one grid step, footprint on the board; a step onto a switch or a lamp is not taken
          const q = this._clampPos(c.type, c.x + dx, c.y + dy);
          if ((q.x !== c.x || q.y !== c.y) && this._ioClear(c.type, q.x, q.y)) {
            this._movePart(c, q);
            if (this.kindOf.get(c.id) === 'locked') this._lockedPos[c.id] = { x: c.x, y: c.y };
            else this._emit('change', { reason: 'move' });
          }
        } else {
          this._autoView = false; this._focused = false;
          this.view.cx += dx * 2 / this.view.zoom; this.view.cy += dy * 2 / this.view.zoom; this._clampView();
        }
      }
      this.requestDraw();
    }

    // ---------- tutorial targets ----------
    _compRect(id) {
      const c = this.compById.get(id);
      if (!c) return null;
      const b = geom(c.type).box;
      const pad = 4;
      return { x: c.x + b[0] - pad, y: c.y + b[1] - pad, w: b[2] - b[0] + 2 * pad, h: b[3] - b[1] + 2 * pad, round: c.type === 'OUT' };
    }
    _targetWorldRect(target) {
      if (!target || typeof target !== 'string') return null;
      if (target === 'canvas' || target === 'board') return { x: 0, y: 0, w: BOARD_W, h: BOARD_H };
      const i = target.indexOf(':');
      if (i < 0) return null;
      const kind = target.slice(0, i), rest = target.slice(i + 1);
      if (kind === 'pin') {
        const s = splitKey(rest);
        const p = s && this._pinWorld(s[0], s[1]);
        if (!p) return null;
        const h = 14 / this.scale;
        return { x: p.x - h, y: p.y - h, w: 2 * h, h: 2 * h, round: true };
      }
      if (kind === 'comp') return this._compRect(rest);
      if (kind === 'input') return this._compRect('IN:' + rest);
      if (kind === 'output') return this._compRect('OUT:' + rest);
      return null;
    }

    // ------------------------------------------------------------------
    // animation loop
    // ------------------------------------------------------------------
    requestDraw() {
      this._dirty = true;
      if (!this._raf && !this._destroyed && !(HAS_DOM && document.hidden)) this._raf = requestAnimationFrame(this._frame);
    }
    _ambientOnly() {
      return !this.gesture && !this.pinch && !this.sparks.length && !this.rings.length && !this.pops.size && !this.flashState;
    }
    _needsAnim() {
      if (this.sparks.length || this.rings.length || this.pops.size || this.flashState || (this.arcs && this.arcs.length)) return true;
      if (this._edgePanning) return true;
      if (this.reducedMotion) return false;
      return !!(this._animWires || this._shortKeys.length || this.pending || this.wireDrag ||
        (this.highlight && this._targetWorldRect(this.highlight)));
    }
    _frame(ts) {
      this._raf = 0;
      if (this._destroyed || (HAS_DOM && document.hidden)) return;
      const minDt = this._ambientOnly() ? 1000 / 30 : 1000 / 61;
      if (!this._dirty && ts - this._lastFrame < minDt - 1) {
        this._raf = requestAnimationFrame(this._frame);
        return;
      }
      const dt = clamp(ts - (this._lastFrame || ts), 0, 100);
      this._lastFrame = ts;
      this._dirty = false;
      this._step(ts, dt);
      this._draw(ts);
      if (this._needsAnim()) this._raf = requestAnimationFrame(this._frame);
    }
    _step(t, dt) {
      const sec = dt / 1000;
      this._edgePan(sec);
      // short-circuit crackle
      if (this._shortKeys.length && !this.reducedMotion) {
        this._sparkAcc += sec * 22;
        while (this._sparkAcc >= 1) {
          this._sparkAcc -= 1;
          const p = this._pinPosByKey(this._shortKeys[(Math.random() * this._shortKeys.length) | 0]);
          if (p) this._spawnSparks(p.x, p.y, 2 + ((Math.random() * 3) | 0), t);
        }
        if (Math.random() < sec * 5) this._spawnArc(t);
      }
      this.arcs = (this.arcs || []).filter((a) => t - a.t0 < 110);
      for (const s of this.sparks) {
        s.vx *= Math.exp(-3 * sec); s.vy = s.vy * Math.exp(-3 * sec) + 380 * sec;
        s.x += s.vx * sec; s.y += s.vy * sec;
      }
      this.sparks = this.sparks.filter((s) => t - s.t0 < s.life);
      this.rings = this.rings.filter((r) => t - r.t0 < 480);
      for (const [id, t0] of this.pops) if (t - t0 > 260) this.pops.delete(id);
      if (this.flashState && t - this.flashState.t0 > 950) this.flashState = null;
    }
    _spawnSparks(x, y, n, t) {
      if (this.reducedMotion) return;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * TAU, sp = 90 + Math.random() * 260;
        this.sparks.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 80, t0: t, life: 260 + Math.random() * 320, hot: Math.random() < 0.5 });
      }
      if (this.sparks.length > 260) this.sparks.splice(0, this.sparks.length - 260);
    }
    // a short jagged arc between two nearby shorted pins (or a stub out of one)
    _spawnArc(t) {
      const ks = this._shortKeys;
      const a = this._pinPosByKey(ks[(Math.random() * ks.length) | 0]);
      if (!a) return;
      let b = null;
      for (let i = 0; i < 4 && !b; i++) {
        const q = this._pinPosByKey(ks[(Math.random() * ks.length) | 0]);
        if (q && (q.x !== a.x || q.y !== a.y) && Math.hypot(q.x - a.x, q.y - a.y) < 110) b = q;
      }
      if (!b) { const ang = Math.random() * TAU, L = 18 + Math.random() * 18; b = { x: a.x + Math.cos(ang) * L, y: a.y + Math.sin(ang) * L }; }
      const pts = [[a.x, a.y]], n = 6, dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1;
      for (let i = 1; i < n; i++) {
        const j = (Math.random() - 0.5) * L * 0.35;
        pts.push([a.x + dx * i / n - dy / L * j, a.y + dy * i / n + dx / L * j]);
      }
      pts.push([b.x, b.y]);
      this.arcs = this.arcs || [];
      this.arcs.push({ pts, t0: t });
    }

    // ------------------------------------------------------------------
    // drawing
    // ------------------------------------------------------------------
    // Zoomed in, a switch or a lamp can be out of sight to the side: a small tag at that edge of the canvas
    // names it at its height (‹ A1, S0 ›), so the player knows which way to pan or drag a wire.
    _drawOffscreenIO(ctx) {
      const W = this.W, H = this.H, T = this.theme, dpr = this.dpr;
      let any = false, pins = null;
      const taken = [];
      for (const c of this.comps) {
        if (this.kindOf.get(c.id) !== 'fixed' || (c.type !== 'IN' && c.type !== 'OUT')) continue;
        const p = this.worldToScreen(c.x, c.y);
        const left = p[0] < 4, right = p[0] > W - 4;
        if (!left && !right) continue;
        if (!any) {
          any = true; ctx.save(); ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.font = '600 11px ' + T.fontMono; ctx.textBaseline = 'middle';
          pins = [];
          for (const o of this.comps) { const og = geom(o.type); for (const n of og.pinList) pins.push(this.worldToScreen(o.x + og.pins[n][0], o.y + og.pins[n][1])); }
        }
        const name = c.name || String(c.id).slice(String(c.id).indexOf(':') + 1);
        const label = left ? '‹ ' + name : name + ' ›';
        const tw = ctx.measureText(label).width, bw = tw + 10, bh = 18;
        const x = left ? 2 : W - 2 - bw;
        // never on a pin (or on another tag): the tag moves up or down a little, or is left out
        let y = null;
        for (const dy of [0, -22, 22, -44, 44]) {
          const ty = clamp(p[1] + dy, bh / 2 + 2, H - bh / 2 - 2);
          const hitPin = pins.some((q) => q[0] > x - 9 && q[0] < x + bw + 9 && q[1] > ty - bh / 2 - 9 && q[1] < ty + bh / 2 + 9);
          const hitTag = taken.some((q) => q[0] === x && Math.abs(q[1] - ty) < bh + 2);
          if (!hitPin && !hitTag) { y = ty; break; }
        }
        if (y == null) continue;
        taken.push([x, y]);
        const v = this._pinVal(pk(c.id, 'P'));
        ctx.beginPath(); roundRectPath(ctx, x, y - bh / 2, bw, bh, 5);
        ctx.fillStyle = rgba(T.bg, 0.86); ctx.fill();
        ctx.strokeStyle = rgba(v && v.v === 1 ? T.cyan : T.muted, 0.7); ctx.lineWidth = 1; ctx.stroke();
        ctx.fillStyle = v && v.v === 1 ? T.cyan : T.text; ctx.textAlign = 'left';
        ctx.fillText(label, x + 5, y + 0.5);
      }
      if (any) ctx.restore();
    }
    _lw(w, minPx) { return Math.max(w, (minPx || 1) / this.scale); }
    // world-unit font size of a text of nominal `size`: never under 8.5 CSS px on the screen, at most 1.7 × size
    _fontPx(size) { return this._nominalText ? size : Math.min(size * 1.7, Math.max(size, 8.5 / this.scale)); }
    _textW(str, size, weight, family) {
      const ctx = this.ctx;
      if (!ctx) return String(str).length * this._fontPx(size) * 0.6;
      ctx.font = (weight || '600') + ' ' + this._fontPx(size).toFixed(2) + 'px ' + (family === 'ui' ? this.theme.fontUi : this.theme.fontMono);
      return ctx.measureText(String(str)).width;
    }
    _text(ctx, str, x, y, size, color, align, weight, family) {
      const px = this._fontPx(size);
      ctx.font = (weight || '600') + ' ' + px.toFixed(2) + 'px ' + (family === 'ui' ? this.theme.fontUi : this.theme.fontMono);
      ctx.textAlign = align || 'left';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = color;
      ctx.fillText(String(str), x, y);
    }

    _draw(t) {
      const ctx = this.ctx, c = this.canvas;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, c.width, c.height);
      const W = this.W, H = this.H;
      if (!W || !H) return;
      const s = this.scale, dpr = this.dpr;
      let shx = 0;
      const f = this.flashState;
      if (f && f.kind === 'fail' && !this.reducedMotion) {
        const p = clamp((t - f.t0) / 520, 0, 1);
        shx = Math.sin(p * 34) * 7 * (1 - p) * (1 - p);
      }
      ctx.setTransform(dpr * s, 0, 0, dpr * s, dpr * (this.ox - this.view.cx * s + shx), dpr * (this.oy - this.view.cy * s));
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      this._pinWireCount = new Map();
      for (const w of this.wires) {
        const ka = pk(w.a.comp, w.a.pin), kb = pk(w.b.comp, w.b.pin);
        this._pinWireCount.set(ka, (this._pinWireCount.get(ka) || 0) + 1);
        this._pinWireCount.set(kb, (this._pinWireCount.get(kb) || 0) + 1);
      }

      const drag = this._wirePreview();
      let plan = this.wires.length || drag ? this._routes() : null;
      if (drag && drag.target) plan = plan.withWire(drag.from, drag.target);
      this._drawBoard(ctx, t);
      this._drawShortGlow(ctx, t);
      this._drawWires(ctx, t, plan, drag);
      this._drawGroups(ctx);
      for (const comp of this.comps) this._drawComp(ctx, comp, t);
      this._drawPins(ctx, t);
      this._drawEffects(ctx, t);
      this._drawInteraction(ctx, t);
      this._drawSelection(ctx, t);
      this._drawHighlight(ctx, t);
      this._drawFlash(ctx, t);
      if (!this._quiet) this._drawOffscreenIO(ctx);

      if (this._kbdFocus && document.activeElement === c) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.strokeStyle = rgba(this.theme.cyan, 0.7);
        ctx.lineWidth = 2;
        ctx.strokeRect(1, 1, W - 2, H - 2);
      }
    }

    _drawBoard(ctx, t) {
      const T = this.theme, s = this.scale;
      ctx.save();
      // soft halo so the board floats over the charged air
      ctx.beginPath();
      roundRectPath(ctx, -10, -10, BOARD_W + 20, BOARD_H + 20, 18);
      const g = ctx.createLinearGradient(0, -10, 0, BOARD_H + 10);
      g.addColorStop(0, T.board0);
      g.addColorStop(1, T.board1);
      ctx.fillStyle = g;
      ctx.fill();
      ctx.lineWidth = this._lw(1.2);
      ctx.strokeStyle = rgba(T.line, 1);
      ctx.stroke();
      ctx.beginPath();
      roundRectPath(ctx, -4, -4, BOARD_W + 8, BOARD_H + 8, 13);
      ctx.lineWidth = this._lw(0.8);
      ctx.strokeStyle = rgba(T.cyan, 0.07);
      ctx.stroke();

      // grid (only the visible part)
      const v0 = this.screenToWorld(0, 0), v1 = this.screenToWorld(this.W, this.H);
      const x0 = Math.max(0, Math.floor(v0[0] / GRID) * GRID), x1 = Math.min(BOARD_W, v1[0]);
      const y0 = Math.max(0, Math.floor(v0[1] / GRID) * GRID), y1 = Math.min(BOARD_H, v1[1]);
      const dense = GRID * s >= 9;
      const r = Math.max(0.9, 0.85 / s);
      ctx.fillStyle = T.gridDot;
      ctx.beginPath();
      if (dense) {
        for (let x = x0; x <= x1; x += GRID) {
          if (x % 100 === 0) continue;
          for (let y = y0; y <= y1; y += GRID) {
            if (y % 100 === 0) continue;
            ctx.rect(x - r, y - r, 2 * r, 2 * r);
          }
        }
      }
      ctx.fill();
      // 100-unit crosses
      ctx.strokeStyle = T.gridMajor;
      ctx.lineWidth = this._lw(1, 0.8);
      ctx.beginPath();
      const arm = Math.max(2.6, 2.6 / s);
      for (let x = Math.ceil(x0 / 100) * 100; x <= x1; x += 100) {
        for (let y = Math.ceil(y0 / 100) * 100; y <= y1; y += 100) {
          ctx.moveTo(x - arm, y); ctx.lineTo(x + arm, y);
          ctx.moveTo(x, y - arm); ctx.lineTo(x, y + arm);
        }
      }
      ctx.stroke();

      // silkscreen: corner brackets + workshop mark
      ctx.strokeStyle = rgba(T.muted, 0.35);
      ctx.lineWidth = this._lw(1.4);
      ctx.beginPath();
      const L = 18, m = 6;
      [[m, m, 1, 1], [BOARD_W - m, m, -1, 1], [m, BOARD_H - m, 1, -1], [BOARD_W - m, BOARD_H - m, -1, -1]].forEach(([x, y, dx, dy]) => {
        ctx.moveTo(x + dx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * L);
      });
      ctx.stroke();
      ctx.globalAlpha = 0.5;
      this._text(ctx, tx('editor.bench'), BOARD_W - 14, BOARD_H - 16, 10, T.muted, 'right', '500', 'ui');
      ctx.globalAlpha = 1;
      ctx.restore();
    }

    _drawShortGlow(ctx, t) {
      if (!this._shortKeys.length) return;
      const T = this.theme;
      const fl = this.reducedMotion ? 0.7 : 0.55 + 0.45 * Math.abs(Math.sin(t * 0.021) * Math.sin(t * 0.0137));
      for (const k of this._shortKeys) {
        const p = this._pinPosByKey(k);
        if (!p) continue;
        const R = 38;
        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, R);
        g.addColorStop(0, rgba(T.bad, 0.7 * fl));
        g.addColorStop(0.4, rgba(T.amber, 0.22 * fl));
        g.addColorStop(1, rgba(T.bad, 0));
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(p.x, p.y, R, 0, TAU); ctx.fill();
      }
    }

    _strokeCurve(ctx, cv) {
      if (!cv) return;
      if (!cv.path) {
        cv.path = new Path2D();
        cv.path.moveTo(...cv.pts[0]);
        for (let i = 1; i < cv.pts.length; i++) cv.path.lineTo(...cv.pts[i]);
      }
      ctx.stroke(cv.path);
    }

    _drawBridges(ctx, cv, color, width) {
      if (!cv || !cv.jumps.length) return;
      if (!cv.bridges) {
        cv.bridges = new Path2D();
        for (const j of cv.jumps) {
          cv.bridges.moveTo(...cv.pts[j.start]);
          for (let i = j.start + 1; i <= j.end; i++) cv.bridges.lineTo(...cv.pts[i]);
        }
      }
      // Separate the two levels of the crossing even if both wires have the same color.
      ctx.lineWidth = width + this._lw(4.2, 2.7);
      ctx.strokeStyle = this.theme.fillDeep; ctx.stroke(cv.bridges);
      ctx.lineWidth = width; ctx.strokeStyle = color; ctx.stroke(cv.bridges);
    }

    _drawWires(ctx, t, plan, drag) {
      const T = this.theme;
      const items = [];
      let anim = false;
      this.wires.forEach((w, i) => {
        const cv = plan.get(w.a, w.b);
        if (!cv) return;
        const pv = this._pinVal(pk(w.a.comp, w.a.pin)) || this._pinVal(pk(w.b.comp, w.b.pin));
        const v = pv ? pv.v : null;
        if (v === '1' || v === 'X') anim = true;
        items.push({ w, i, cv, v, weak: !!(pv && pv.weak) });
      });
      this._animWires = anim;
      const order = { null: 0, Z: 0, 0: 1, 1: 2, X: 3 };
      items.sort((a, b) => order[a.v] - order[b.v]);
      const sel = this.selection && this.selection.kind === 'wire' ? this.selection.id : null;
      const hov = this.hover && this.hover.kind === 'wire' && !this.gesture ? this.hover.id : null;

      for (const it of items) {
        const { cv, v } = it;
        if (it.w.id === sel) {
          ctx.strokeStyle = rgba(T.magenta, 0.4); ctx.lineWidth = this._lw(11); this._strokeCurve(ctx, cv);
        } else if (it.w.id === hov) {
          ctx.strokeStyle = rgba(T.text, 0.12); ctx.lineWidth = this._lw(10); this._strokeCurve(ctx, cv);
        }
        if (v === '1') {
          const a = it.weak ? 0.55 : 1;
          ctx.strokeStyle = rgba(T.cyan, 0.09 * a); ctx.lineWidth = this._lw(12); this._strokeCurve(ctx, cv);
          ctx.strokeStyle = rgba(T.cyan, 0.22 * a); ctx.lineWidth = this._lw(5.5); this._strokeCurve(ctx, cv);
          ctx.strokeStyle = it.weak ? rgba(T.cyan, 0.75) : T.cyan; ctx.lineWidth = this._lw(2.3, 1.2); this._strokeCurve(ctx, cv);
        } else if (v === '0') {
          ctx.strokeStyle = T.wireLow; ctx.lineWidth = this._lw(2.4, 1.2); this._strokeCurve(ctx, cv);
        } else if (v === 'Z') {
          ctx.setLineDash([7, 6]);
          ctx.strokeStyle = rgba(T.muted, 0.77); ctx.lineWidth = this._lw(2, 1.25); this._strokeCurve(ctx, cv);
          ctx.setLineDash([]);
        } else if (v === 'X') {
          const fl = this.reducedMotion ? 0.8 : 0.35 + 0.65 * hash2(it.i, Math.floor(t / 70));
          ctx.strokeStyle = rgba(T.bad, 0.16 * fl); ctx.lineWidth = this._lw(12); this._strokeCurve(ctx, cv);
          ctx.strokeStyle = rgba(T.bad, 0.55 + 0.45 * fl); ctx.lineWidth = this._lw(2.5, 1.2); this._strokeCurve(ctx, cv);
        } else {
          ctx.strokeStyle = T.wireIdle; ctx.lineWidth = this._lw(2.3, 1.2); this._strokeCurve(ctx, cv);
        }
        it.color = ctx.strokeStyle; it.width = ctx.lineWidth;
      }
      // Keep charges on the lower trace behind the bridge, even when both wires are live.
      const dots = [new Path2D(), new Path2D()], over = [new Path2D(), new Path2D()];
      const rh = this._lw(4.2, 2.6), rc = this._lw(1.9, 1.3);
      for (const it of items) {
        if (it.v !== '1') continue;
        const L = it.cv.len;
        if (L < 4) continue;
        const spacing = 26, speed = it.weak ? 26 : 62;
        const dir = this._flowDir(it.w);
        const off = this.reducedMotion ? spacing / 2 : ((t / 1000) * speed) % spacing;
        for (let d = off; d < L; d += spacing) {
          const at = dir > 0 ? d : L - d, pt = it.cv.at(at);
          const [halo, core] = it.cv.jumps.some(j => at >= j.from && at <= j.to) ? over : dots;
          halo.moveTo(pt[0] + rh, pt[1]); halo.arc(pt[0], pt[1], rh, 0, TAU);
          core.moveTo(pt[0] + rc, pt[1]); core.arc(pt[0], pt[1], rc, 0, TAU);
        }
      }
      const paint = ([halo, core]) => {
        ctx.fillStyle = rgba(T.cyan, 0.3); ctx.fill(halo);
        ctx.fillStyle = T.cyanCore; ctx.fill(core);
      };
      paint(dots);
      // A snapped preview can pass under an existing line. Keep that line's bridge above it.
      if (drag) this._drawPreviewWire(ctx, t, drag, plan);
      // Draw jumps after all signal layers so toggling an input never changes which line hops.
      for (const it of items) {
        this._drawBridges(ctx, it.cv, it.color, it.width);
        for (const [x, y] of it.cv.dots) {
          ctx.fillStyle = it.v === '1' ? T.cyan : it.v === 'X' ? T.bad : T.wireIdle;
          ctx.beginPath(); ctx.arc(x, y, this._lw(4.3, 2.6), 0, TAU); ctx.fill();
        }
      }
      paint(over);
    }

    _drawComp(ctx, c, t) {
      const g = geom(c.type);
      ctx.save();
      ctx.translate(c.x, c.y);
      const pop = this.pops.get(c.id);
      if (pop != null) {
        const k = 0.6 + 0.4 * easeOutBack(clamp((t - pop) / 240, 0, 1));
        ctx.scale(k, k);
      }
      const hovered = this.hover && this.hover.kind === 'comp' && this.hover.id === c.id && !this.gesture;
      if (hovered && this.kindOf.get(c.id) !== 'fixed') {
        const b = g.box;
        ctx.fillStyle = rgba(this.theme.text, 0.04);
        ctx.beginPath(); roundRectPath(ctx, b[0] - 6, b[1] - 6, b[2] - b[0] + 12, b[3] - b[1] + 12, 8); ctx.fill();
      }
      switch (g.drawAs) {
        case 'IN': this._drawIn(ctx, c); break;
        case 'OUT': this._drawOut(ctx, c, t); break;
        case 'VDD': this._drawVdd(ctx, c); break;
        case 'GND': this._drawGnd(ctx, c); break;
        case 'NMOS': case 'PMOS': this._drawMos(ctx, c, c.type === 'PMOS'); break;
        case 'R': this._drawRes(ctx, c); break;
        case 'MUX': this._drawMux(ctx, c); break;
        case 'CHIP': this._drawChip(ctx, c, g); break;
        default: this._drawGate(ctx, c); break;
      }
      ctx.restore();
    }

    _idLabel(ctx, c, x, y, align) {
      const T = this.theme;
      this._text(ctx, c.id, x, y, 11, T.idc, align || 'left', '600');
      if (this.kindOf.get(c.id) === 'locked') {
        // tiny padlock after the id
        ctx.font = '600 ' + Math.min(11 * 1.7, Math.max(11, 8.5 / this.scale)).toFixed(2) + 'px ' + T.fontMono;
        const w = ctx.measureText(c.id).width;
        const lx = align === 'right' ? x - w - 9 : x + w + 5, ly = y;
        ctx.strokeStyle = rgba(T.amber, 0.85); ctx.fillStyle = rgba(T.amber, 0.85);
        ctx.lineWidth = this._lw(1.2, 0.8);
        ctx.beginPath(); ctx.arc(lx + 3, ly - 2, 2.2, Math.PI, 0); ctx.stroke();
        ctx.fillRect(lx, ly - 2, 6, 5);
      }
    }

    _drawGate(ctx, c) {
      const T = this.theme, type = c.type;
      const not = type === 'NOT';
      const inv = type === 'NAND' || type === 'NOR' || type === 'XNOR' || not;
      const orish = type === 'OR' || type === 'NOR' || type === 'XOR' || type === 'XNOR';
      const xor = type === 'XOR' || type === 'XNOR';
      const tip = not ? 20 : orish ? 32 : 28;
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath();
      if (not) { ctx.moveTo(-60, 0); ctx.lineTo(-26, 0); }
      else { const xin = xor ? -35 : -28; ctx.moveTo(-60, -20); ctx.lineTo(xin, -20); ctx.moveTo(-60, 20); ctx.lineTo(xin, 20); }
      ctx.moveTo(inv ? tip + 10 : tip, 0); ctx.lineTo(60, 0);
      ctx.stroke();
      ctx.beginPath();
      if (not) { ctx.moveTo(-26, -24); ctx.lineTo(20, 0); ctx.lineTo(-26, 24); ctx.closePath(); }
      else if (orish) {
        ctx.moveTo(-30, -28);
        ctx.bezierCurveTo(-4, -28, 18, -18, 32, 0);
        ctx.bezierCurveTo(18, 18, -4, 28, -30, 28);
        ctx.quadraticCurveTo(-17, 0, -30, -28);
        ctx.closePath();
      } else {
        ctx.moveTo(-30, -28); ctx.lineTo(0, -28); ctx.arc(0, 0, 28, -Math.PI / 2, Math.PI / 2); ctx.lineTo(-30, 28); ctx.closePath();
      }
      ctx.fillStyle = T.fill; ctx.fill();
      ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2.2, 1.2); ctx.stroke();
      if (xor) { ctx.beginPath(); ctx.moveTo(-38, -28); ctx.quadraticCurveTo(-25, 0, -38, 28); ctx.stroke(); }
      if (inv) {
        ctx.beginPath(); ctx.arc(tip + 5, 0, 5, 0, TAU);
        ctx.fillStyle = T.fill; ctx.fill(); ctx.stroke();
      }
      const label = libShort(type);
      this._text(ctx, label, not ? -10 : orish ? -3 : -5, 0.5, label.length > 3 ? 8.5 : 9.5, T.label, 'center', '600');
      this._idLabel(ctx, c, -30, -46);
    }

    _drawMux(ctx, c) {
      const T = this.theme;
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath();
      ctx.moveTo(-60, -20); ctx.lineTo(-26, -20); ctx.moveTo(-60, 20); ctx.lineTo(-26, 20);
      ctx.moveTo(0, 60); ctx.lineTo(0, 37); ctx.moveTo(24, 0); ctx.lineTo(60, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-26, -48); ctx.lineTo(26, -27); ctx.lineTo(26, 27); ctx.lineTo(-26, 48); ctx.closePath();
      ctx.fillStyle = T.fill; ctx.fill();
      ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2.2, 1.2); ctx.stroke();
      this._text(ctx, '0', -19, -20, 9, T.label, 'center');
      this._text(ctx, '1', -19, 20, 9, T.label, 'center');
      this._text(ctx, 'S', 0, 27, 8.5, T.label, 'center');
      this._text(ctx, libShort('MUX'), 2, 0, 9, T.label, 'center');
      this._idLabel(ctx, c, -26, -64);
    }

    _drawChip(ctx, c, g) {
      const T = this.theme;
      const [x0, y0, x1, y1] = g.box;
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath();
      for (const name of g.pinList) {
        const p = g.pins[name];
        ctx.moveTo(p[0], p[1]);
        ctx.lineTo(p[0] < 0 ? x0 : x1, p[1]);
      }
      ctx.stroke();
      ctx.beginPath(); roundRectPath(ctx, x0, y0, x1 - x0, y1 - y0, 6);
      ctx.fillStyle = T.fill; ctx.fill();
      ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2.2, 1.2); ctx.stroke();
      // orientation notch + a faint die outline
      ctx.beginPath(); ctx.arc(0, y0, 6, 0, Math.PI); ctx.stroke();
      ctx.strokeStyle = rgba(T.cyan, 0.16); ctx.lineWidth = this._lw(1, 0.7);
      ctx.beginPath(); roundRectPath(ctx, x0 + 4, y0 + 4, x1 - x0 - 8, y1 - y0 - 8, 3); ctx.stroke();
      for (const name of g.pinList) {
        const p = g.pins[name];
        this._text(ctx, name, p[0] < 0 ? x0 + 6 : x1 - 6, p[1], 8.5, T.label, p[0] < 0 ? 'left' : 'right', '600');
      }
      const label = libShort(c.type);
      const at = this._chipLabelAt(g, label);
      this._text(ctx, label, at[0], at[1] + 0.5, label.length > 3 ? 10 : 12, T.text, 'center', '700');
      this._idLabel(ctx, c, x0, y0 - 16);
    }

    // v1.4 (E7): where a chip's type name stands. In the middle when that is clear of the pin names; a tall chip
    // with a pin on its middle row (ADD4: B3 and S2, CMP4: EQ) moves the name sideways off that pin's name, or
    // half a row down or up between the pin rows. -> [x, y] relative to the chip's centre
    _chipLabelAt(g, label) {
      const size = label.length > 3 ? 10 : 12, px = this._fontPx(size), ppx = this._fontPx(8.5);
      const key = px.toFixed(1) + '|' + label;
      if (g._labelAt && g._labelKey === key) return g._labelAt;
      const [x0, , x1] = g.box;
      const w = this._textW(label, size, '700'), pad = 3;
      const names = g.pinList.map((n) => {
        const p = g.pins[n], pw = this._textW(n, 8.5, '600');
        return p[0] < 0 ? [x0 + 6, p[1] - ppx / 2, x0 + 6 + pw, p[1] + ppx / 2] : [x1 - 6 - pw, p[1] - ppx / 2, x1 - 6, p[1] + ppx / 2];
      });
      const clear = (x, y) => x - w / 2 >= x0 + 4 && x + w / 2 <= x1 - 4 &&
        names.every((r) => rectGap([x - w / 2, y - px / 2, x + w / 2, y + px / 2], r) >= (Math.abs((r[1] + r[3]) / 2 - y) < 1 ? pad : 0));
      const mid = names.filter((r) => Math.abs((r[1] + r[3]) / 2) < 1);
      const leftEnd = Math.max.apply(null, [x0 + 4 - pad].concat(mid.filter((r) => r[0] < 0).map((r) => r[2])));
      const rightEnd = Math.min.apply(null, [x1 - 4 + pad].concat(mid.filter((r) => r[2] > 0).map((r) => r[0])));
      const spots = [[0, 0], [(leftEnd + rightEnd) / 2, 0], [rightEnd - pad - w / 2, 0], [leftEnd + pad + w / 2, 0], [0, 20], [0, -20]];
      let at = spots[0];
      for (const sp of spots) if (clear(sp[0], sp[1])) { at = sp; break; }
      g._labelAt = at; g._labelKey = key;
      return at;
    }

    _drawMos(ctx, c, isP) {
      const T = this.theme;
      const st = this.sim && this.sim.transistors ? this.sim.transistors[c.id] : undefined;
      const on = st === true, off = st === false, unknown = st === null;
      // gate lead (+ PMOS inversion bubble)
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(-40, 0); ctx.lineTo(isP ? -25 : -14, 0); ctx.stroke();
      // drain/source leads and the body tie
      const topY = -16, botY = 16, srcY = isP ? topY : botY;
      ctx.strokeStyle = on ? rgba(T.cyan, 0.85) : T.ink;
      ctx.lineWidth = this._lw(2, 1.1);
      ctx.beginPath();
      ctx.moveTo(-6, topY); ctx.lineTo(20, topY); ctx.lineTo(20, -40);
      ctx.moveTo(-6, botY); ctx.lineTo(20, botY); ctx.lineTo(20, 40);
      ctx.stroke();
      ctx.strokeStyle = T.ink;
      ctx.beginPath(); ctx.moveTo(-6, 0); ctx.lineTo(20, 0); ctx.lineTo(20, srcY); ctx.stroke();
      // body arrow: NMOS points into the channel, PMOS points out
      ctx.fillStyle = T.ink;
      ctx.beginPath();
      if (isP) { ctx.moveTo(12, 0); ctx.lineTo(3, -4.5); ctx.lineTo(3, 4.5); }
      else { ctx.moveTo(-4, 0); ctx.lineTo(5, -4.5); ctx.lineTo(5, 4.5); }
      ctx.closePath(); ctx.fill();
      // gate plate
      ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2.6, 1.3);
      ctx.beginPath(); ctx.moveTo(-14, -18); ctx.lineTo(-14, 18); ctx.stroke();
      if (isP) {
        ctx.lineWidth = this._lw(2, 1.1);
        ctx.beginPath(); ctx.arc(-20, 0, 5, 0, TAU); ctx.fillStyle = T.fill; ctx.fill(); ctx.stroke();
      }
      // channel: a closed glowing bar when conducting, three open dashes when not
      if (on) {
        ctx.strokeStyle = rgba(T.cyan, 0.25); ctx.lineWidth = this._lw(9);
        ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(-6, 22); ctx.stroke();
        ctx.strokeStyle = T.cyan; ctx.lineWidth = this._lw(3, 1.4);
        ctx.beginPath(); ctx.moveTo(-6, -22); ctx.lineTo(-6, 22); ctx.stroke();
      } else {
        ctx.strokeStyle = unknown ? T.amber : off ? rgba(T.text, 0.55) : T.ink;
        ctx.lineWidth = this._lw(3, 1.4);
        ctx.beginPath();
        ctx.moveTo(-6, -22); ctx.lineTo(-6, -11);
        ctx.moveTo(-6, -5); ctx.lineTo(-6, 5);
        ctx.moveTo(-6, 11); ctx.lineTo(-6, 22);
        ctx.stroke();
      }
      this._idLabel(ctx, c, 28, -9);
      this._text(ctx, isP ? 'PMOS' : 'NMOS', 28, 5, 8.5, on ? T.cyan : unknown ? T.amber : T.label, 'left', '600');
      // pin letters
      this._text(ctx, 'G', -34, -9, 8, T.label, 'center');
      this._text(ctx, isP ? 'S' : 'D', 27, -33, 8, T.label, 'left');
      this._text(ctx, isP ? 'D' : 'S', 27, 33, 8, T.label, 'left');
    }

    _drawRes(ctx, c) {
      const T = this.theme;
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(0, -40); ctx.lineTo(0, -22); ctx.moveTo(0, 22); ctx.lineTo(0, 40); ctx.stroke();
      ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2.2, 1.2);
      ctx.beginPath(); ctx.moveTo(0, -22);
      for (let i = 1; i <= 8; i++) ctx.lineTo(i === 8 ? 0 : (i % 2 ? 8 : -8), -22 + i * 5.5);
      ctx.stroke();
      const v = c.value == null ? 10000 : +c.value;
      const txt = v >= 1e6 ? +(v / 1e6).toFixed(2) + 'M' : v >= 1e3 ? +(v / 1e3).toFixed(2) + 'k' : String(v);
      this._idLabel(ctx, c, 14, -8);
      this._text(ctx, txt + 'Ω', 14, 7, 9, T.label, 'left', '600');
    }

    // ---------- v1.4 (E7): numbers on the board ----------
    // level.groups = [{ name, bits: [MSB … LSB], labels? }]: switches (or lamps) that are read together as one
    // binary number. Each group gets a bracket on the outer side of its names and, above it (below when there is
    // no room above), the group's name with the number as it stands now: 「A 9」, or the level's word for that
    // value (「F 加」); 「?」 while a lamp of the group shows no 0 or 1. Nothing here can be pressed.
    // -> [{ name, side: 'in' | 'out', value: number | null, text, x, y0, y1, cuts: [y …], label: [x0, y0, x1, y1],
    //       rect: [x0, y0, x1, y1] }] in world units (rect: bracket and label together); also read by the tests
    _groupMarks() {
      const groups = (this.level && this.level.groups) || [];
      const out = [];
      if (!groups.length) return out;
      const fixed = this.comps.filter((c) => this.kindOf.get(c.id) === 'fixed' && (IO_KEEP[c.type] || RAIL_KEEP[c.type]));
      for (const g of groups) {
        const bits = (g && g.bits) || [];
        const pick = (pre) => bits.map((n) => this.compById.get(pre + n)).filter((c) => c && isFinite(c.x) && isFinite(c.y));
        const ins = pick('IN:'), outs = pick('OUT:');
        const isIn = bits.length > 0 && ins.length === bits.length;
        const members = isIn ? ins : outs.length === bits.length ? outs : null;
        if (!members || !members.length) continue;
        // the number, MSB first
        let value = 0;
        for (const c of members) {
          let v = null;
          if (isIn) { const pv = this._pinVal(pk(c.id, 'P')); v = pv ? pv.v : null; }
          else {
            const nm = c.name || c.id.slice(4);
            if (this.sim && this.sim.outputs && nm in this.sim.outputs) v = normVal(this.sim.outputs[nm]);
            else { const pv = this._pinVal(pk(c.id, 'P')); v = pv ? pv.v : null; }
          }
          if (v !== '0' && v !== '1') { value = null; break; }
          value = value * 2 + (v === '1' ? 1 : 0);
        }
        // (the level's word, or the number: two's complement for signed: true — SPICE.groupText, logic.js)
        const word = value == null ? '?' : SPICE.groupText(g, value);
        const name = String(g.name == null ? '' : g.name);
        // the bracket: 7 units outside the widest name, on the board
        const nameEdge = (c) => { const w = this._textW(c.name || c.id, 17, '700'); return isIn ? c.x - 36 - w : c.x + 27 + w; };
        const edges = members.map(nameEdge);
        const x = isIn ? Math.max(4, Math.min.apply(null, edges) - 7) : Math.min(BOARD_W - 4, Math.max.apply(null, edges) + 7);
        const ys = members.map((c) => c.y);
        const y0 = Math.min.apply(null, ys) - 22, y1 = Math.max.apply(null, ys) + 22;
        // a name that reaches the bracket (a four-letter lamp at the board's edge): the bracket leaves a gap for it
        const cuts = members.filter((c, i) => (isIn ? edges[i] < x + 3 : edges[i] > x - 3)).map((c) => c.y);
        // the label: above the bracket; below it when the board's edge, a switch, a lamp or a rail is in the way
        const px = this._fontPx(15);
        const wordUi = /[^\x00-\x7f]/.test(word);
        const gap = px * 0.45;
        // (room for the widest value the group can show, so that the label's box does not change as switches flip)
        const isUi = (t) => /[^\x00-\x7f]/.test(t);
        const words = ['?', String(Math.pow(2, members.length) - 1)].concat(g.signed === true && members.length > 1 ? ['\u2212' + Math.pow(2, members.length - 1)] : []).concat(Object.keys(g.labels || {}).map((v) => String(g.labels[v])));
        const wName = name ? this._textW(name, 15, '700') : 0;
        const wWord = Math.max.apply(null, words.map((t) => this._textW(t, 15, '800', isUi(t) ? 'ui' : null)));
        const tw = wName + (name ? gap : 0) + wWord;
        const lx0 = isIn ? x - 1 : x + 1 - tw, lx1 = lx0 + tw;
        // (the names grow in the small whole-board view of a phone: there the label may touch the board's frame)
        const free = (r) => r[1] >= -6 && r[3] <= BOARD_H + 6 && out.every((m) => rectGap(r, m.label) >= 0) && fixed.every((c) => {
          if (members.indexOf(c) >= 0) return true;
          const k = IO_KEEP[c.type] || RAIL_KEEP[c.type];
          return rectGap(r, [c.x + k[0], c.y + k[1], c.x + k[2], c.y + k[3]]) >= 0;
        });
        const above = [lx0, y0 - 5 - px, lx1, y0 - 5], below = [lx0, y1 + 5, lx1, y1 + 5 + px];
        const label = free(above) || !free(below) ? above : below;
        out.push({
          name, side: isIn ? 'in' : 'out', value, word, wordUi, text: name ? name + ' ' + word : word, x, y0, y1, cuts, label, wName, gap,
          rect: [Math.min(lx0, x - 1), Math.min(y0, label[1]), Math.max(lx1, x + 7 * (isIn ? 1 : -1), x + 1), Math.max(y1, label[3])],
        });
      }
      return out;
    }
    // the same, for tests and the UI: world and client rects of every bracket with its label
    getGroupMarks() {
      const cr = this.canvas.getBoundingClientRect();
      const toClient = (r) => { const a = this.worldToScreen(r[0], r[1]), b = this.worldToScreen(r[2], r[3]); return { x: cr.left + a[0], y: cr.top + a[1], w: b[0] - a[0], h: b[1] - a[1] }; };
      return this._groupMarks().map((m) => ({ name: m.name, side: m.side, value: m.value, text: m.text, world: m.rect.slice(), rect: toClient(m.rect), label: toClient(m.label) }));
    }
    _drawGroups(ctx) {
      const marks = this._groupMarks();
      if (!marks.length) return;
      const T = this.theme;
      ctx.save();
      for (const m of marks) {
        const d = m.side === 'in' ? 1 : -1;
        const col = m.side === 'in' ? T.cyan : T.amber;
        ctx.strokeStyle = rgba(col, 0.6); ctx.lineWidth = this._lw(1.6, 1.1);
        ctx.beginPath();
        ctx.moveTo(m.x + 7 * d, m.y0); ctx.lineTo(m.x, m.y0);
        let y = m.y0;
        for (const cy of m.cuts.slice().sort((a, b) => a - b)) {
          const h = this._fontPx(17) * 0.62;
          if (cy - h > y) ctx.lineTo(m.x, cy - h);
          y = Math.max(y, cy + h);
          ctx.moveTo(m.x, Math.min(y, m.y1));
        }
        ctx.lineTo(m.x, m.y1); ctx.lineTo(m.x + 7 * d, m.y1);
        ctx.stroke();
        const ly = (m.label[1] + m.label[3]) / 2 + 0.5;
        // switches: name then value from the bracket; lamps: the value ends at the bracket, the name before it
        const wc = m.value == null ? T.muted : T.text, fam = m.wordUi ? 'ui' : null;
        if (m.side === 'in') {
          if (m.name) this._text(ctx, m.name, m.label[0], ly, 15, rgba(col, 0.95), 'left', '700');
          this._text(ctx, m.word, m.label[0] + (m.name ? m.wName + m.gap : 0), ly, 15, wc, 'left', '800', fam);
        } else {
          const ww = this._textW(m.word, 15, '800', fam);
          this._text(ctx, m.word, m.label[2], ly, 15, wc, 'right', '800', fam);
          if (m.name) this._text(ctx, m.name, m.label[2] - ww - m.gap, ly, 15, rgba(col, 0.95), 'right', '700');
        }
      }
      ctx.restore();
    }

    _drawIn(ctx, c) {
      const T = this.theme;
      const pv = this._pinVal(pk(c.id, 'P'));
      const on = !!(pv && pv.v === '1');
      const hov = this.hover && this.hover.kind === 'comp' && this.hover.id === c.id && !this.gesture;
      ctx.strokeStyle = on ? rgba(T.cyan, 0.8) : T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(60, 0); ctx.stroke();
      if (on) {
        ctx.fillStyle = rgba(T.cyan, 0.12);
        ctx.beginPath(); roundRectPath(ctx, -32, -21, 64, 42, 21); ctx.fill();
      }
      ctx.beginPath(); roundRectPath(ctx, -26, -15, 52, 30, 15);
      ctx.fillStyle = on ? mix(T.bg, T.cyan, 0.28) : T.fillDeep; ctx.fill();
      ctx.strokeStyle = on ? T.cyan : rgba(T.text, hov ? 0.85 : 0.55); ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
      const kx = on ? 11 : -11;
      ctx.beginPath(); ctx.arc(kx, 0, 10.5, 0, TAU);
      ctx.fillStyle = on ? T.cyanCore : mix(T.muted, T.bg, 0.25); ctx.fill();
      this._text(ctx, on ? '1' : '0', on ? -10 : 10, 0.5, 12, on ? T.bg : T.muted, 'center', '800');
      this._text(ctx, c.name || c.id, -36, 0.5, 17, T.text, 'right', '700');
    }

    _drawOut(ctx, c, t) {
      const T = this.theme;
      let v = null;
      const name = c.name || c.id.slice(4);
      if (this.sim && this.sim.outputs && name in this.sim.outputs) v = normVal(this.sim.outputs[name]);
      else { const pv = this._pinVal(pk(c.id, 'P')); v = pv ? pv.v : null; }
      ctx.strokeStyle = v === '1' ? rgba(T.cyan, 0.8) : T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(-18, 0); ctx.stroke();
      const R = 18;
      if (v === '1') {
        const g = ctx.createRadialGradient(0, 0, R * 0.6, 0, 0, R * 2.8);
        g.addColorStop(0, rgba(T.amber, 0.5)); g.addColorStop(1, rgba(T.amber, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 2.8, 0, TAU); ctx.fill();
        const g2 = ctx.createRadialGradient(-4, -5, 1, 0, 0, R);
        g2.addColorStop(0, '#fffbe8'); g2.addColorStop(0.45, mix(T.amber, '#ffffff', 0.35)); g2.addColorStop(1, T.amber);
        ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.strokeStyle = mix(T.amber, '#ffffff', 0.3); ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
      } else if (v === 'X') {
        const fl = this.reducedMotion ? 0.8 : 0.4 + 0.6 * hash2(c.x, Math.floor(t / 80));
        const g = ctx.createRadialGradient(0, 0, R * 0.5, 0, 0, R * 2.4);
        g.addColorStop(0, rgba(T.bad, 0.45 * fl)); g.addColorStop(1, rgba(T.bad, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 2.4, 0, TAU); ctx.fill();
        ctx.fillStyle = rgba(T.bad, 0.3 + 0.35 * fl); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.strokeStyle = T.bad; ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
      } else if (v === 'Z') {
        ctx.setLineDash([4.5, 4]);
        ctx.strokeStyle = rgba(T.muted, 0.85); ctx.lineWidth = this._lw(2, 1.1);
        ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = T.fillDeep; ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(T.text, 0.55); ctx.lineWidth = this._lw(2, 1.1); ctx.stroke();
      }
      // filament
      ctx.strokeStyle = v === '1' ? 'rgba(255,255,255,.9)' : v === 'X' ? rgba(T.bad, 0.9) : rgba(T.muted, v === 'Z' ? 0.45 : 0.75);
      ctx.lineWidth = this._lw(1.4, 0.9);
      ctx.beginPath();
      ctx.moveTo(-8, 11); ctx.lineTo(-6, -1); ctx.lineTo(-3, -6); ctx.lineTo(0, -1); ctx.lineTo(3, -6); ctx.lineTo(6, -1); ctx.lineTo(8, 11);
      ctx.stroke();
      this._text(ctx, name, 27, 0.5, 17, T.text, 'left', '700');
    }

    _drawVdd(ctx, c) {
      const T = this.theme;
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(0, 6); ctx.lineTo(0, 24); ctx.stroke();
      const live = !!this.sim;
      const pv = this._pinVal(pk(c.id, 'P'));
      const col = pv && pv.v === 'X' ? T.bad : T.cyan;   // a shorted supply turns red
      if (live) {
        ctx.fillStyle = rgba(col, 0.1);
        ctx.beginPath(); roundRectPath(ctx, -118, -12, 236, 24, 10); ctx.fill();
      }
      ctx.beginPath(); roundRectPath(ctx, -110, -6, 220, 12, 4);
      const g = ctx.createLinearGradient(0, -6, 0, 6);
      g.addColorStop(0, mix(T.bg, col, live ? 0.6 : 0.35)); g.addColorStop(1, mix(T.bg, col, live ? 0.3 : 0.15));
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(col, live ? 0.9 : 0.6); ctx.lineWidth = this._lw(1.6, 1); ctx.stroke();
      this._text(ctx, 'VDD', -118, 0.5, 13, T.text, 'right', '700');
      this._text(ctx, '+5V', 118, 0.5, 10, T.label, 'left', '600');
    }

    _drawGnd(ctx) {
      const T = this.theme;
      ctx.strokeStyle = T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(0, -24); ctx.lineTo(0, -3); ctx.stroke();
      ctx.strokeStyle = T.ink;
      ctx.lineWidth = this._lw(3, 1.4); ctx.beginPath(); ctx.moveTo(-18, -3); ctx.lineTo(18, -3); ctx.stroke();
      ctx.lineWidth = this._lw(2.6, 1.3); ctx.beginPath(); ctx.moveTo(-11.5, 4); ctx.lineTo(11.5, 4); ctx.stroke();
      ctx.lineWidth = this._lw(2.2, 1.2); ctx.beginPath(); ctx.moveTo(-5.5, 11); ctx.lineTo(5.5, 11); ctx.stroke();
      this._text(ctx, 'GND', 26, 4, 11, T.label, 'left', '700');
    }

    _drawPins(ctx) {
      const T = this.theme, s = this.scale;
      const wiring = !!(this.wireDrag || this.pending);
      const src = this.wireDrag ? this.wireDrag.from : this.pending;
      const hovPin = this.hover && this.hover.kind === 'pin' && !this.gesture ? this.hover.pin : null;
      const r = this._lw(3.6, 2.6);
      for (const c of this.comps) {
        const g = geom(c.type);
        for (const name of g.pinList) {
          const p = g.pins[name];
          const x = c.x + p[0], y = c.y + p[1];
          const key = pk(c.id, name);
          const connected = (this._pinWireCount.get(key) || 0) > 0;
          if (wiring && !(src && src.comp === c.id && src.pin === name)) {
            ctx.strokeStyle = rgba(T.cyan, 0.32);
            ctx.lineWidth = this._lw(1.2, 1);
            ctx.beginPath(); ctx.arc(x, y, 11 / s, 0, TAU); ctx.stroke();
          }
          const pv = this._pinVal(key);
          const v = pv ? pv.v : null;
          ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
          if (connected) {
            ctx.fillStyle = v === '1' ? T.cyan : v === 'X' ? T.bad : v === '0' ? mix(T.wire0, T.text, 0.35) : T.wireIdle;
            ctx.fill();
          } else {
            ctx.fillStyle = T.fillDeep; ctx.fill();
            ctx.strokeStyle = rgba(T.text, 0.72); ctx.lineWidth = this._lw(1.4, 1); ctx.stroke();
          }
          if (hovPin && hovPin.comp === c.id && hovPin.pin === name) {
            ctx.strokeStyle = T.cyan; ctx.lineWidth = this._lw(1.8, 1.2);
            ctx.beginPath(); ctx.arc(x, y, 9 / s + r, 0, TAU); ctx.stroke();
          }
        }
      }
    }

    _drawEffects(ctx, t) {
      const T = this.theme;
      for (const r of this.rings) {
        const p = clamp((t - r.t0) / 480, 0, 1);
        ctx.strokeStyle = rgba(T.cyan, (1 - p) * 0.9);
        ctx.lineWidth = this._lw(2.2 * (1 - p) + 0.4, 0.8);
        ctx.beginPath(); ctx.arc(r.x, r.y, 4 + easeOutCubic(p) * 22, 0, TAU); ctx.stroke();
      }
      if (this.arcs && this.arcs.length) {
        for (const a of this.arcs) {
          const k = 1 - clamp((t - a.t0) / 110, 0, 1);
          ctx.beginPath();
          a.pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
          ctx.strokeStyle = rgba(T.amber, 0.35 * k); ctx.lineWidth = this._lw(6, 3); ctx.stroke();
          ctx.strokeStyle = 'rgba(255,248,225,' + (0.95 * k).toFixed(3) + ')'; ctx.lineWidth = this._lw(1.6, 1.1); ctx.stroke();
        }
      }
      if (this.sparks.length) {
        ctx.lineCap = 'round';
        for (const s of this.sparks) {
          const p = clamp((t - s.t0) / s.life, 0, 1);
          const x1 = s.x - s.vx * 0.05, y1 = s.y - s.vy * 0.05;
          ctx.strokeStyle = rgba(p < 0.5 ? T.amber : T.bad, 0.3 * (1 - p));
          ctx.lineWidth = this._lw(5 * (1 - p) + 1.5, 2);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(x1, y1); ctx.stroke();
          ctx.strokeStyle = s.hot ? 'rgba(255,250,225,' + (1 - p).toFixed(3) + ')' : rgba(p < 0.5 ? T.amber : T.bad, 1 - p * 0.8);
          ctx.lineWidth = this._lw(2.2 * (1 - p) + 0.8, 1);
          ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(x1, y1); ctx.stroke();
        }
      }
      if (this.reducedMotion && this._shortKeys.length) {
        // static spark marks instead of flying particles
        ctx.strokeStyle = T.amber; ctx.lineWidth = this._lw(1.6, 1);
        const seen = new Set();
        for (const k of this._shortKeys) {
          const p = this._pinPosByKey(k);
          if (!p || seen.has(p.x + ',' + p.y)) continue;
          seen.add(p.x + ',' + p.y);
          ctx.beginPath();
          for (let i = 0; i < 6; i++) {
            const a = i * TAU / 6 + 0.3;
            ctx.moveTo(p.x + Math.cos(a) * 7, p.y + Math.sin(a) * 7); ctx.lineTo(p.x + Math.cos(a) * 14, p.y + Math.sin(a) * 14);
          }
          ctx.stroke();
        }
      }
    }

    _wirePreview() {
      if (this.wireDrag) return this.wireDrag;
      if (!this.pending || !this.hoverWorld || this.gesture) return null;
      const { x, y } = this.hoverWorld;
      const target = this._snapTarget(...this.worldToScreen(x, y), this.pending);
      return { from: this.pending, target, wx: x, wy: y };
    }

    _drawPreviewWire(ctx, t, wd, plan) {
      const T = this.theme;
      const cv = wd.target ? plan.get(wd.from, wd.target) : plan.preview(wd.from, null, wd.wx, wd.wy);
      if (!cv) return;
      if (this.wireDrag) {
        ctx.strokeStyle = rgba(T.cyan, 0.16); ctx.lineWidth = this._lw(9); this._strokeCurve(ctx, cv);
        ctx.setLineDash([9, 7]);
        ctx.lineDashOffset = this.reducedMotion ? 0 : -t * 0.04;
        ctx.strokeStyle = T.cyan; ctx.lineWidth = this._lw(2.4, 1.4);
      } else {
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = rgba(T.magenta, 0.75); ctx.lineWidth = this._lw(1.8, 1.2);
      }
      this._strokeCurve(ctx, cv);
      ctx.setLineDash([]); ctx.lineDashOffset = 0;
      this._drawBridges(ctx, cv, ctx.strokeStyle, ctx.lineWidth);
    }

    _drawInteraction(ctx, t) {
      const T = this.theme, s = this.scale, wd = this.wireDrag;
      if (wd) {
        const tg = wd.target ? this._pinWorld(wd.target.comp, wd.target.pin) : null;
        if (tg) {
          ctx.fillStyle = rgba(T.cyan, 0.18); ctx.strokeStyle = T.cyan; ctx.lineWidth = this._lw(2, 1.3);
          ctx.beginPath(); ctx.arc(tg.x, tg.y, 13 / s, 0, TAU); ctx.fill(); ctx.stroke();
        } else {
          ctx.fillStyle = T.cyan; ctx.beginPath(); ctx.arc(wd.wx, wd.wy, this._lw(3, 2.5), 0, TAU); ctx.fill();
        }
      }
      if (this.pending) {
        const a = this._pinWorld(this.pending.comp, this.pending.pin);
        if (a) {
          const pulse = this.reducedMotion ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.008);
          ctx.fillStyle = rgba(T.magenta, 0.16);
          ctx.strokeStyle = T.magenta; ctx.lineWidth = this._lw(2.2, 1.4);
          ctx.beginPath(); ctx.arc(a.x, a.y, (12 + 4 * pulse) / s, 0, TAU); ctx.fill(); ctx.stroke();
        }
      }
    }

    _drawSelection(ctx) {
      const T = this.theme, s = this.scale, sel = this.selection;
      if (!sel) return;
      if (sel.kind === 'comp') {
        const c = this.compById.get(sel.id);
        if (!c) return;
        const b = geom(c.type).box;
        const pad = 7;
        const x0 = c.x + b[0] - pad, y0 = c.y + b[1] - pad, x1 = c.x + b[2] + pad, y1 = c.y + b[3] + pad;
        ctx.fillStyle = rgba(T.magenta, 0.06);
        ctx.beginPath(); roundRectPath(ctx, x0, y0, x1 - x0, y1 - y0, 6); ctx.fill();
        ctx.strokeStyle = T.magenta; ctx.lineWidth = this._lw(2, 1.4);
        const L = Math.min(12, (x1 - x0) / 3, (y1 - y0) / 3);
        ctx.beginPath();
        [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]].forEach(([x, y, dx, dy]) => {
          ctx.moveTo(x + dx * L, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * L);
        });
        ctx.stroke();
      }
      const bw = this._badgeWorld();
      if (bw) {
        const r = 11 / s;
        ctx.fillStyle = mix(T.bad, T.bg, 0.15);
        ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.5 / s;
        ctx.beginPath(); ctx.arc(bw.x, bw.y, r, 0, TAU); ctx.fill(); ctx.stroke();
        const q = r * 0.42;
        ctx.lineWidth = 2 / s; ctx.strokeStyle = '#fff';
        ctx.beginPath(); ctx.moveTo(bw.x - q, bw.y - q); ctx.lineTo(bw.x + q, bw.y + q); ctx.moveTo(bw.x + q, bw.y - q); ctx.lineTo(bw.x - q, bw.y + q); ctx.stroke();
      }
    }

    _drawHighlight(ctx, t) {
      const r = this.highlight && this._targetWorldRect(this.highlight);
      if (!r) return;
      const T = this.theme, s = this.scale;
      const pulse = this.reducedMotion ? 0.6 : 0.5 + 0.5 * Math.sin(t * 0.006);
      const pad = (5 + 4 * pulse) / s;
      const shape = (extra) => {
        ctx.beginPath();
        if (r.round) ctx.arc(r.x + r.w / 2, r.y + r.h / 2, Math.max(r.w, r.h) / 2 + pad + extra, 0, TAU);
        else roundRectPath(ctx, r.x - pad - extra, r.y - pad - extra, r.w + 2 * (pad + extra), r.h + 2 * (pad + extra), 8 / s + extra);
      };
      ctx.strokeStyle = rgba(T.amber, 0.22); ctx.lineWidth = 9 / s; shape(0); ctx.stroke();
      ctx.strokeStyle = rgba(T.amber, 0.65 + 0.35 * pulse); ctx.lineWidth = 2.5 / s; shape(0); ctx.stroke();
      if (!this.reducedMotion) {
        const p = (t % 1500) / 1500;
        ctx.strokeStyle = rgba(T.amber, (1 - p) * 0.5); ctx.lineWidth = 2 / s; shape(easeOutCubic(p) * 22 / s); ctx.stroke();
      }
    }

    _drawFlash(ctx, t) {
      const f = this.flashState;
      if (!f) return;
      const T = this.theme;
      const p = clamp((t - f.t0) / 900, 0, 1);
      const col = f.kind === 'success' ? T.good : T.bad;
      const a = (1 - p) * (1 - p);
      ctx.save();
      ctx.beginPath(); roundRectPath(ctx, -10, -10, BOARD_W + 20, BOARD_H + 20, 18);
      ctx.strokeStyle = rgba(col, 0.25 * a); ctx.lineWidth = 22; ctx.stroke();
      ctx.strokeStyle = rgba(col, 0.9 * a); ctx.lineWidth = this._lw(3, 2); ctx.stroke();
      if (f.kind === 'success' && !this.reducedMotion) {
        ctx.clip();
        const x = -160 + easeOutCubic(p) * (BOARD_W + 320);
        const g = ctx.createLinearGradient(x - 140, 0, x + 20, 0);
        g.addColorStop(0, rgba(T.cyan, 0)); g.addColorStop(0.85, rgba(T.cyan, 0.16 * (1 - p))); g.addColorStop(1, rgba(T.good, 0));
        ctx.fillStyle = g; ctx.fillRect(x - 140, -10, 160, BOARD_H + 20);
      } else if (f.kind === 'fail') {
        ctx.fillStyle = rgba(T.bad, 0.07 * a); ctx.fill();
      }
      ctx.restore();
    }
  }

  SPICE.Editor = Editor;
  // exposed for the UI (e.g. palette icons) and tests; read-only by convention
  Editor.geom = geom;
  Editor.GRID = GRID;
  Editor.BOARD = { w: BOARD_W, h: BOARD_H };

  // =====================================================================
  // 3. SPICE.FX — WebGL charged-air background + additive top layer
  // =====================================================================
  const FX = (function () {
    let S = null;

    // ---------- shaders ----------
    const VS_TRI = 'attribute vec2 aPos;void main(){gl_Position=vec4(aPos,0.,1.);}';
    const FS_BG = [
      'precision mediump float;',
      'uniform vec2 uRes;uniform float uTime;uniform float uMood;uniform float uFlash;',
      'float hash(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}',
      'float noise(vec2 p){vec2 i=floor(p),f=fract(p);vec2 u=f*f*(3.-2.*f);',
      ' return mix(mix(hash(i),hash(i+vec2(1.,0.)),u.x),mix(hash(i+vec2(0.,1.)),hash(i+vec2(1.,1.)),u.x),u.y);}',
      'float fbm(vec2 p){float v=0.,a=.5;for(int i=0;i<4;i++){v+=a*noise(p);p=p*2.03+vec2(17.1,9.2);a*=.5;}return v;}',
      'void main(){',
      ' vec2 uv=gl_FragCoord.xy/uRes;',
      ' vec2 p=(gl_FragCoord.xy-.5*uRes)/uRes.y;',
      ' float t=uTime;',
      ' vec3 deep=vec3(.012,.020,.050);vec3 top=vec3(.035,.055,.120);',
      ' vec3 col=mix(deep,top,smoothstep(-.1,1.1,uv.y));',
      ' float n=fbm(p*1.35+vec2(t*.010,-t*.006));',
      ' float n2=fbm(p*2.7+n*1.8+vec2(-t*.017,t*.011));',
      ' float wisp=smoothstep(.5,.92,n2);',
      ' vec3 cyan=vec3(.22,.90,1.);vec3 mag=vec3(1.,.31,.85);vec3 hot=vec3(1.,.30,.43);',
      ' vec3 tint=mix(cyan,mag,smoothstep(.38,.72,n));',
      ' tint=mix(tint,hot,uMood*.6);',
      ' col+=tint*wisp*(.085+.05*uMood);',
      ' col+=cyan*pow(n,3.)*.06;',
      // the same two large glows as the UI's CSS body background (cyan top-right, magenta bottom-left)
      ' float gc=1.-smoothstep(0.,.8,length((uv-vec2(.78,1.1))*vec2(1.,1.3)));',
      ' float gm=1.-smoothstep(0.,.75,length((uv-vec2(-.1,-.1))*vec2(1.,1.3)));',
      ' col+=cyan*gc*gc*.07+mix(mag,hot,uMood)*gm*gm*.055;',
      ' float v=1.-.5*dot(p*.85,p*.85);',
      ' col*=clamp(v,.35,1.);',
      ' col+=vec3(.55,.72,1.)*uFlash*.22;',
      ' col+=(hash(gl_FragCoord.xy+fract(t*.37)*91.)-.5)/160.;',
      ' gl_FragColor=vec4(col,1.);',
      '}',
    ].join('\n');
    const VS_PT = [
      'attribute vec4 aSeed;uniform float uTime;uniform float uMood;uniform float uPx;',
      'varying float vA;varying vec3 vC;',
      'void main(){',
      ' float sp=mix(.004,.018,aSeed.z)*(1.+uMood*1.4);',
      ' float y=fract(aSeed.y+uTime*sp);',
      ' float x=fract(aSeed.x+uTime*sp*.35*(aSeed.w-.5)+.02*sin(uTime*.4+aSeed.w*31.));',
      ' gl_Position=vec4(x*2.-1.,y*2.-1.,0.,1.);',
      ' float tw=.55+.45*sin(uTime*(.8+aSeed.z*2.6)+aSeed.x*61.);',
      ' float edge=smoothstep(0.,.08,y)*smoothstep(1.,.92,y);',
      ' vA=tw*edge*(.22+.7*aSeed.z*aSeed.z);',
      ' vC=aSeed.w>.9?vec3(1.,.31,.85):(aSeed.w>.84?vec3(1.,.71,.15):vec3(.22,.9,1.));',
      ' gl_PointSize=(2.+9.*aSeed.z*aSeed.z)*uPx;',
      '}',
    ].join('\n');
    const FS_PT = [
      'precision mediump float;varying float vA;varying vec3 vC;',
      'void main(){float r=length(gl_PointCoord-.5)*2.;float a=smoothstep(1.,0.,r);a=a*a*(.55+.45*smoothstep(.4,0.,r));',
      ' gl_FragColor=vec4(vC*a*vA,0.);}',
    ].join('\n');
    const VS_BOLT = 'attribute vec2 aPos;attribute vec2 aAI;varying vec2 vAI;void main(){vAI=aAI;gl_Position=vec4(aPos,0.,1.);}';
    const FS_BOLT = [
      'precision mediump float;uniform float uAlpha;uniform vec3 uColor;varying vec2 vAI;',
      'void main(){float k=exp(-vAI.x*vAI.x*3.5);float a=k*vAI.y*uAlpha;gl_FragColor=vec4(uColor*a,a*.8);}',
    ].join('\n');
    const VS_SPK = [
      'attribute vec2 aPos;attribute vec4 aCol;attribute vec2 aSK;uniform vec2 uRes;',
      'varying vec4 vCol;varying float vK;',
      'void main(){vCol=aCol;vK=aSK.y;gl_Position=vec4(aPos.x/uRes.x*2.-1.,1.-aPos.y/uRes.y*2.,0.,1.);gl_PointSize=aSK.x;}',
    ].join('\n');
    const FS_SPK = [
      'precision mediump float;varying vec4 vCol;varying float vK;',
      'void main(){float r=length(gl_PointCoord-.5)*2.;float a;',
      ' if(vK>.5){a=smoothstep(.14,0.,abs(r-.84))+.12*smoothstep(1.,0.,r)*smoothstep(0.,.8,r);}',
      ' else{a=smoothstep(1.,0.,r);a=a*a+.7*smoothstep(.35,0.,r);}',
      ' a*=vCol.a;gl_FragColor=vec4(vCol.rgb*a,a*.7);}',
    ].join('\n');
    const FS_WASH = [
      'precision mediump float;uniform vec2 uRes;uniform vec4 uC;',
      'void main(){float y=gl_FragCoord.y/uRes.y;float k=mix(.55,1.,y);gl_FragColor=uC*k;}',
    ].join('\n');

    // ---------- GL helpers ----------
    function compile(gl, type, src) {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) { const log = gl.getShaderInfoLog(sh); gl.deleteShader(sh); throw new Error('shader: ' + log); }
      return sh;
    }
    function program(gl, vs, fs) {
      const p = gl.createProgram();
      gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, vs));
      gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, fs));
      gl.linkProgram(p);
      if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('link: ' + gl.getProgramInfoLog(p));
      const info = { p, a: {}, u: {} };
      const na = gl.getProgramParameter(p, gl.ACTIVE_ATTRIBUTES);
      for (let i = 0; i < na; i++) { const a = gl.getActiveAttrib(p, i); info.a[a.name] = gl.getAttribLocation(p, a.name); }
      const nu = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
      for (let i = 0; i < nu; i++) { const u = gl.getActiveUniform(p, i); info.u[u.name] = gl.getUniformLocation(p, u.name); }
      return info;
    }
    // 'hardware' | 'software' | 'none' — probed on a throwaway canvas so the real canvases can still
    // fall back to 2D. Software GL (SwiftShader, llvmpipe…) would burn CPU on a full-screen shader.
    function probeGL() {
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 1;
        const gl = c.getContext('webgl', { failIfMajorPerformanceCaveat: true });
        if (!gl) return 'none';
        let r = String(gl.getParameter(gl.RENDERER) || '');
        if (/^webkit webgl$/i.test(r)) {
          const ext = gl.getExtension('WEBGL_debug_renderer_info');
          if (ext) r = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || r);
        }
        const lose = gl.getExtension('WEBGL_lose_context');
        if (lose) lose.loseContext();
        return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(r) ? 'software' : 'hardware';
      } catch (e) { return 'none'; }
    }
    function getGL(canvas, attrs, allowSoftware) {
      const base = Object.assign({ antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'low-power' }, attrs);
      try {
        return canvas.getContext('webgl', Object.assign({ failIfMajorPerformanceCaveat: !allowSoftware }, base)) || null;
      } catch (e) { return null; }
    }
    function triBuffer(gl) {
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
      return b;
    }
    function attrib(gl, loc, size, stride, offset) {
      if (loc == null || loc < 0) return;
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset);
    }
    function disableAttribs(gl, prog) { for (const k in prog.a) if (prog.a[k] >= 0) gl.disableVertexAttribArray(prog.a[k]); }
    function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
    function rgb01(c) { const p = parseColor(c || '#39e6ff'); return [p[0] / 255, p[1] / 255, p[2] / 255]; }

    // ---------- lightning ----------
    function boltLines(x0, y0, x1, y1, rnd, depth, width, inten) {
      let pts = [[x0, y0], [x1, y1]];
      let disp = Math.hypot(x1 - x0, y1 - y0) * 0.24;
      for (let k = 0; k < 6; k++) {
        const out = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i], b = pts[i + 1];
          const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1;
          const off = (rnd() - 0.5) * disp;
          out.push([(a[0] + b[0]) / 2 - dy / L * off, (a[1] + b[1]) / 2 + dx / L * off], b);
        }
        pts = out; disp *= 0.55;
      }
      const lines = [{ pts, w: width, i: inten }];
      if (depth > 0) {
        const nb = 1 + ((rnd() * 3) | 0);
        for (let b = 0; b < nb; b++) {
          const idx = 4 + ((rnd() * pts.length * 0.6) | 0);
          const s = pts[Math.min(idx, pts.length - 2)];
          const ang = Math.atan2(y1 - y0, x1 - x0) + (rnd() < 0.5 ? -1 : 1) * (0.35 + rnd() * 0.6);
          const len = Math.hypot(x1 - x0, y1 - y0) * (0.18 + rnd() * 0.3);
          boltLines(s[0], s[1], s[0] + Math.cos(ang) * len, s[1] + Math.sin(ang) * len, rnd, depth - 1, width * 0.55, inten * 0.6)
            .forEach((l) => lines.push(l));
        }
      }
      return lines;
    }
    function boltGeometry(lines, W, H, glowW, coreW) {
      const glow = [], core = [];
      const quad = (arr, a, b, nx, ny, hw, inten) => {
        const v = (x, y, ac) => arr.push(x / W * 2 - 1, 1 - y / H * 2, ac, inten);
        v(a[0] + nx * hw, a[1] + ny * hw, 1); v(a[0] - nx * hw, a[1] - ny * hw, -1); v(b[0] + nx * hw, b[1] + ny * hw, 1);
        v(b[0] + nx * hw, b[1] + ny * hw, 1); v(a[0] - nx * hw, a[1] - ny * hw, -1); v(b[0] - nx * hw, b[1] - ny * hw, -1);
      };
      for (const L of lines) {
        const p = L.pts;
        for (let i = 0; i < p.length - 1; i++) {
          const a = p[i], b = p[i + 1];
          const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy) || 1;
          const ex = dx / len * 0.5, ey = dy / len * 0.5;       // slight overlap hides joints
          const a2 = [a[0] - ex, a[1] - ey], b2 = [b[0] + ex, b[1] + ey];
          quad(glow, a2, b2, -dy / len, dx / len, glowW * L.w, L.i * 0.5);
          quad(core, a2, b2, -dy / len, dx / len, Math.max(0.7, coreW * L.w), L.i);
        }
      }
      return { data: new Float32Array(glow.concat(core)), glowCount: glow.length / 4, coreCount: core.length / 4 };
    }
    function boltEnv(age) {
      if (age < 0) return 0;
      if (age < 0.05) return 1;
      if (age < 0.09) return 0.25;
      if (age < 0.15) return 0.9;
      return Math.max(0, Math.exp(-(age - 0.15) * 7) - 0.02);
    }
    function makeBolt(gl, W, H, strength, scale, timeNow) {
      const rnd = rng((Math.random() * 1e9) | 0);
      const x0 = W * (0.1 + rnd() * 0.8), y0 = -H * 0.04;
      const x1 = x0 + (rnd() - 0.5) * W * 0.45, y1 = H * (0.42 + rnd() * 0.45);
      const lines = boltLines(x0, y0, x1, y1, rnd, 2, 1, 1);
      const geo = boltGeometry(lines, W, H, 13 * scale, 1.3 * scale);
      const buf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, geo.data, gl.STATIC_DRAW);
      return { buf, glowCount: geo.glowCount, coreCount: geo.coreCount, t0: timeNow, strength };
    }
    function drawBolts(gl, prog, bolts, t) {
      if (!bolts.length) return;
      gl.useProgram(prog.p);
      for (const b of bolts) {
        const env = boltEnv(t - b.t0) * b.strength;
        if (env <= 0.001) continue;
        gl.bindBuffer(gl.ARRAY_BUFFER, b.buf);
        attrib(gl, prog.a.aPos, 2, 16, 0);
        attrib(gl, prog.a.aAI, 2, 16, 8);
        gl.uniform1f(prog.u.uAlpha, env * 0.9);
        gl.uniform3f(prog.u.uColor, 0.55, 0.78, 1.0);
        gl.drawArrays(gl.TRIANGLES, 0, b.glowCount);
        gl.uniform3f(prog.u.uColor, 0.92, 0.97, 1.0);
        gl.drawArrays(gl.TRIANGLES, b.glowCount, b.coreCount);
      }
      disableAttribs(gl, prog);
    }
    function pruneBolts(gl, bolts, t) {
      for (let i = bolts.length - 1; i >= 0; i--) {
        if (t - bolts[i].t0 > 0.9) { gl.deleteBuffer(bolts[i].buf); bolts.splice(i, 1); }
      }
    }

    // ---------- background ----------
    function setupBg() {
      const gl = getGL(S.bg, { alpha: false }, S.allowSoftware);
      if (!gl) throw new Error('no webgl');
      S.gl = gl;
      S.pBg = program(gl, VS_TRI, FS_BG);
      S.pPt = program(gl, VS_PT, FS_PT);
      S.pBolt = program(gl, VS_BOLT, FS_BOLT);
      S.tri = triBuffer(gl);
      const N = 120, r = rng(20251223), seeds = new Float32Array(N * 4);
      for (let i = 0; i < N * 4; i++) seeds[i] = r();
      S.nPts = N;
      S.ptBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, S.ptBuf);
      gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
      S.bolts = [];
      S.bgMode = 'webgl';
      S.onLost = (e) => { if (e && e.preventDefault) e.preventDefault(); stopBg(); S.gl = null; bgFallback(); };
      S.bg.addEventListener('webglcontextlost', S.onLost, false);
    }
    function bgFallback() {
      S.bgMode = 'css';
      applyFallbackGradient();
    }
    function applyFallbackGradient() {
      if (!S || !S.bg) return;
      const tense = S.moodTarget > 0.5;
      S.bg.style.background = [
        'radial-gradient(1100px 700px at 75% 0%, ' + (tense ? 'rgba(255,77,109,.10)' : 'rgba(57,230,255,.09)') + ', transparent 60%)',
        'radial-gradient(900px 600px at 10% 100%, rgba(255,79,216,.07), transparent 60%)',
        'linear-gradient(180deg, #0a1230 0%, #070b18 55%, #04060f 100%)',
      ].join(',');
    }
    function drawBg() {
      const gl = S.gl;
      if (!gl) return;
      const W = S.bg.width, H = S.bg.height;
      gl.viewport(0, 0, W, H);
      gl.disable(gl.BLEND);
      gl.useProgram(S.pBg.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, S.tri);
      attrib(gl, S.pBg.a.aPos, 2, 0, 0);
      gl.uniform2f(S.pBg.u.uRes, W, H);
      gl.uniform1f(S.pBg.u.uTime, S.time);
      gl.uniform1f(S.pBg.u.uMood, S.mood);
      let fl = S.washBg || 0;
      for (const b of S.bolts) fl += boltEnv(S.time - b.t0) * b.strength * 0.5;
      gl.uniform1f(S.pBg.u.uFlash, Math.min(1.2, fl));
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      disableAttribs(gl, S.pBg);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.useProgram(S.pPt.p);
      gl.bindBuffer(gl.ARRAY_BUFFER, S.ptBuf);
      attrib(gl, S.pPt.a.aSeed, 4, 0, 0);
      gl.uniform1f(S.pPt.u.uTime, S.time);
      gl.uniform1f(S.pPt.u.uMood, S.mood);
      gl.uniform1f(S.pPt.u.uPx, S.bgScale);
      gl.drawArrays(gl.POINTS, 0, S.nPts);
      disableAttribs(gl, S.pPt);
      drawBolts(gl, S.pBolt, S.bolts, S.time);
    }
    function scheduleBolt() {
      const tense = S.moodTarget > 0.5;
      S.nextBolt = S.time + (tense ? 3.5 + Math.random() * 5.5 : 9 + Math.random() * 13);
    }
    function bgFrame(ts) {
      if (!S) return;
      S.bgRaf = 0;
      if (!S.gl || S.reduced || document.hidden) return;
      S.bgRaf = requestAnimationFrame(bgFrame);
      if (ts - S.bgLast < 1000 / 30 - 2) return;        // ~30 fps is plenty for slow drift
      const dt = Math.min(0.1, (ts - (S.bgLast || ts)) / 1000);
      S.bgLast = ts;
      S.time += dt;
      S.mood += (S.moodTarget - S.mood) * Math.min(1, dt * 0.8);
      if (S.washBg > 0) S.washBg = Math.max(0, S.washBg - dt * 2.2);
      if (S.time >= S.nextBolt) {
        S.bolts.push(makeBolt(S.gl, S.bg.width, S.bg.height, 0.22 + Math.random() * 0.2, S.bgScale, S.time));
        scheduleBolt();
      }
      pruneBolts(S.gl, S.bolts, S.time);
      drawBg();
    }
    function startBg() {
      if (!S || !S.gl) return;
      if (S.reduced) { drawBg(); return; }               // one still frame
      if (!S.bgRaf && !document.hidden) { S.bgLast = 0; S.bgRaf = requestAnimationFrame(bgFrame); }
    }
    function stopBg() { if (S && S.bgRaf) { cancelAnimationFrame(S.bgRaf); S.bgRaf = 0; } }

    // ---------- top layer ----------
    function setupTop() {
      const gl = getGL(S.top, { alpha: true, premultipliedAlpha: true }, S.allowSoftware);
      if (!gl) throw new Error('no webgl');
      S.tgl = gl;
      S.pSpk = program(gl, VS_SPK, FS_SPK);
      S.pWash = program(gl, VS_TRI, FS_WASH);
      S.pBoltTop = program(gl, VS_BOLT, FS_BOLT);
      S.ttri = triBuffer(gl);
      S.spkBuf = gl.createBuffer();
      const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE);
      S.maxPoint = range && range[1] ? range[1] : 64;
      S.topMode = 'webgl';
      S.onTopLost = (e) => { if (e && e.preventDefault) e.preventDefault(); S.tgl = null; S.topMode = 'off'; };
      S.top.addEventListener('webglcontextlost', S.onTopLost, false);
    }
    function setupTop2D() {
      S.t2d = S.top.getContext('2d');
      S.topMode = S.t2d ? '2d' : 'off';
    }
    function topActive() { return S.parts.length || S.wash || S.topBolts.length; }
    function startTop() {
      if (!S || S.topMode === 'off' || S.topRaf || document.hidden) return;
      S.topLast = 0;
      S.topRaf = requestAnimationFrame(topFrame);
    }
    function topFrame(ts) {
      S.topRaf = 0;
      if (!S || document.hidden) return;
      const dt = Math.min(0.05, (ts - (S.topLast || ts)) / 1000);
      S.topLast = ts;
      S.ttime += dt;
      const g = 520 * S.tdpr, drag = 2.6;
      for (const p of S.parts) {
        p.age += dt;
        if (p.kind !== 1) {
          const k = Math.exp(-drag * dt);
          p.vx *= k; p.vy = p.vy * k + (p.kind === 0 ? g : g * 0.15) * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
      }
      S.parts = S.parts.filter((p) => p.age < p.life);
      if (S.wash && S.ttime - S.wash.t0 > S.wash.dur) S.wash = null;
      if (S.tgl) pruneBolts(S.tgl, S.topBolts, S.ttime);
      else S.topBolts.length = 0;
      renderTop();   // the last call (nothing active) leaves a clean, transparent layer
      if (topActive()) S.topRaf = requestAnimationFrame(topFrame);
    }
    function washAlpha() {
      const w = S.wash;
      if (!w) return 0;
      const a = S.ttime - w.t0;
      if (S.reduced) return w.s * 0.16 * Math.max(0, 1 - a / w.dur);
      return w.s * 0.3 * boltEnv(a) * 0.9;
    }
    function renderTop() {
      const W = S.top.width, H = S.top.height;
      if (S.tgl) {
        const gl = S.tgl;
        gl.viewport(0, 0, W, H);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        const wa = washAlpha();
        if (wa > 0.002) {
          gl.useProgram(S.pWash.p);
          gl.bindBuffer(gl.ARRAY_BUFFER, S.ttri);
          attrib(gl, S.pWash.a.aPos, 2, 0, 0);
          gl.uniform2f(S.pWash.u.uRes, W, H);
          gl.uniform4f(S.pWash.u.uC, 0.78 * wa, 0.88 * wa, 1.0 * wa, wa);
          gl.drawArrays(gl.TRIANGLES, 0, 3);
          disableAttribs(gl, S.pWash);
        }
        gl.blendFunc(gl.ONE, gl.ONE);
        drawBolts(gl, S.pBoltTop, S.topBolts, S.ttime);
        if (S.parts.length) {
          const data = [];
          for (const p of S.parts) {
            const q = p.age / p.life;
            if (p.kind === 1) {
              const sz = Math.min(S.maxPoint, (12 + 150 * easeOutCubic(q)) * S.tdpr);
              data.push(p.x, p.y, p.r, p.g, p.b, (1 - q) * (1 - q) * 0.9, sz, 1);
            } else {
              const a = Math.pow(1 - q, 1.4);
              const n = p.kind === 0 ? 7 : 1;          // sparks: a tapering trail of points = a streak
              for (let i = 0; i < n; i++) {
                data.push(p.x - p.vx * 0.006 * i, p.y - p.vy * 0.006 * i, p.r, p.g, p.b, a * (1 - i * 0.12),
                  Math.min(S.maxPoint, p.size * (1 - i * 0.1) * (1 - q * 0.5)), 0);
              }
            }
          }
          const arr = new Float32Array(data);
          gl.useProgram(S.pSpk.p);
          gl.bindBuffer(gl.ARRAY_BUFFER, S.spkBuf);
          gl.bufferData(gl.ARRAY_BUFFER, arr, gl.DYNAMIC_DRAW);
          attrib(gl, S.pSpk.a.aPos, 2, 32, 0);
          attrib(gl, S.pSpk.a.aCol, 4, 32, 8);
          attrib(gl, S.pSpk.a.aSK, 2, 32, 24);
          gl.uniform2f(S.pSpk.u.uRes, W, H);
          gl.drawArrays(gl.POINTS, 0, arr.length / 8);
          disableAttribs(gl, S.pSpk);
        }
      } else if (S.t2d) {
        const ctx = S.t2d;
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        const wa = washAlpha();
        if (wa > 0.002) { ctx.fillStyle = 'rgba(200,225,255,' + wa.toFixed(3) + ')'; ctx.fillRect(0, 0, W, H); }
        ctx.globalCompositeOperation = 'lighter';
        for (const p of S.parts) {
          const q = p.age / p.life;
          const col = 'rgba(' + ((p.r * 255) | 0) + ',' + ((p.g * 255) | 0) + ',' + ((p.b * 255) | 0) + ',';
          if (p.kind === 1) {
            ctx.strokeStyle = col + ((1 - q) * (1 - q) * 0.8).toFixed(3) + ')';
            ctx.lineWidth = 2 * S.tdpr;
            ctx.beginPath(); ctx.arc(p.x, p.y, (6 + 75 * easeOutCubic(q)) * S.tdpr, 0, TAU); ctx.stroke();
          } else {
            ctx.strokeStyle = col + Math.pow(1 - q, 1.4).toFixed(3) + ')';
            ctx.lineWidth = Math.max(1, p.size * 0.3);
            ctx.lineCap = 'round';
            ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 0.03, p.y - p.vy * 0.03); ctx.stroke();
          }
        }
        ctx.globalCompositeOperation = 'source-over';
      }
    }

    // ---------- sizing / lifecycle ----------
    function styleIfUnstyled(c, z) {
      try {
        const cs = getComputedStyle(c);
        if (cs.position === 'static') Object.assign(c.style, { position: 'fixed', left: '0', top: '0', width: '100%', height: '100%', zIndex: z });
      } catch (e) { /* ignore */ }
      c.style.pointerEvents = 'none';
    }
    function resize() {
      if (!S) return;
      const vw = Math.max(1, window.innerWidth || 1), vh = Math.max(1, window.innerHeight || 1);
      const dpr = SPICE.Display ? SPICE.Display.scale() : window.devicePixelRatio || 1;
      if (S.bg) {
        let sc = 0.5 * Math.min(dpr, 2);
        const maxPx = 1.4e6;
        if (vw * vh * sc * sc > maxPx) sc = Math.sqrt(maxPx / (vw * vh));
        S.bgScale = sc;
        const w = Math.max(1, Math.round(vw * sc)), h = Math.max(1, Math.round(vh * sc));
        if (S.bg.width !== w || S.bg.height !== h) { S.bg.width = w; S.bg.height = h; }
        if (S.gl && (S.reduced || !S.bgRaf)) drawBg();
      }
      if (S.top) {
        S.tdpr = Math.min(dpr, 2);
        const w = Math.max(1, Math.round(vw * S.tdpr)), h = Math.max(1, Math.round(vh * S.tdpr));
        if (S.top.width !== w || S.top.height !== h) { S.top.width = w; S.top.height = h; }
        if (!S.topRaf) renderTop();
      }
    }
    function readParam() {
      try { return new URLSearchParams(window.location.search).get('fx'); } catch (e) { return null; }
    }

    const api = {
      resize,
      init(bgCanvas, topCanvas, opts) {
        if (!HAS_DOM) return false;
        if (S) api.destroy();
        opts = opts || {};
        const param = readParam();
        const mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
        S = {
          bg: bgCanvas || null, top: topCanvas || null,
          allowSoftware: !!opts.allowSoftware || param === 'gl',
          forceOff: !!opts.disableWebGL || param === 'off',
          mq, reduced: !!(mq && mq.matches),
          time: 0, ttime: 0, mood: 0, moodTarget: 0, washBg: 0, bgScale: 0.5, tdpr: 1,
          parts: [], wash: null, topBolts: [], bolts: [], bgMode: 'off', topMode: 'off',
          bgRaf: 0, topRaf: 0, bgLast: 0, topLast: 0, nextBolt: 6 + Math.random() * 6,
        };
        const probe = S.forceOff ? 'none' : probeGL();
        S.gpu = probe;
        const useGL = probe === 'hardware' || (probe === 'software' && S.allowSoftware);
        if (S.bg) {
          styleIfUnstyled(S.bg, '0');
          try { if (!useGL) throw new Error('no gl'); setupBg(); } catch (e) { S.gl = null; bgFallback(); }
        }
        if (S.top) {
          styleIfUnstyled(S.top, '200');
          try { if (!useGL) throw new Error('no gl'); setupTop(); } catch (e) { S.tgl = null; setupTop2D(); }
        }
        S.onResize = () => resize();
        S.onVis = () => {
          if (!S) return;
          if (document.hidden) { stopBg(); if (S.topRaf) { cancelAnimationFrame(S.topRaf); S.topRaf = 0; } }
          else { startBg(); if (topActive()) startTop(); }
        };
        S.onMQ = () => {
          if (!S) return;
          S.reduced = !!(S.mq && S.mq.matches);
          if (S.reduced) { stopBg(); if (S.gl) drawBg(); } else startBg();
        };
        window.addEventListener('resize', S.onResize);
        document.addEventListener('visibilitychange', S.onVis);
        if (mq) { if (mq.addEventListener) mq.addEventListener('change', S.onMQ); else if (mq.addListener) mq.addListener(S.onMQ); }
        resize();
        startBg();
        return S.bgMode === 'webgl' ? 'webgl' : 'fallback';
      },

      flash(strength) {
        if (!S) return;
        const s = clamp(strength == null || !isFinite(+strength) ? 0.6 : +strength, 0, 1);
        if (s <= 0) return;
        S.wash = { t0: S.ttime, s, dur: S.reduced ? 0.45 : 0.75 };
        if (!S.reduced) {
          if (S.gl) {
            S.bolts.push(makeBolt(S.gl, S.bg.width, S.bg.height, 0.55 + 0.45 * s, S.bgScale, S.time));
            S.washBg = Math.max(S.washBg, s * 0.8);
            if (!S.bgRaf) startBg();
          }
          if (S.tgl && s >= 0.5) S.topBolts.push(makeBolt(S.tgl, S.top.width, S.top.height, 0.35 * s, S.tdpr, S.ttime));
        }
        startTop();
      },

      burst(clientX, clientY, colorHex) {
        if (!S || S.topMode === 'off') return;
        const d = S.tdpr, x = (+clientX || 0) * d, y = (+clientY || 0) * d;
        const c = rgb01(colorHex);
        const white = [1, 0.97, 0.9];
        S.parts.push({ kind: 1, x, y, vx: 0, vy: 0, age: 0, life: S.reduced ? 0.4 : 0.55, r: c[0], g: c[1], b: c[2], size: 0 });
        if (!S.reduced) {
          const n = 38;
          for (let i = 0; i < n; i++) {
            const a = Math.random() * TAU, sp = (180 + Math.random() * 460) * d;
            const hot = Math.random() < 0.35, col = hot ? white : c;
            S.parts.push({ kind: 0, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 120 * d, age: 0, life: 0.35 + Math.random() * 0.5,
              r: col[0], g: col[1], b: col[2], size: (3 + Math.random() * 4) * d });
          }
          for (let i = 0; i < 7; i++) {
            const a = Math.random() * TAU, sp = (30 + Math.random() * 90) * d;
            S.parts.push({ kind: 2, x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, age: 0, life: 0.8 + Math.random() * 0.6,
              r: c[0], g: c[1], b: c[2], size: (9 + Math.random() * 8) * d });
          }
        }
        if (S.parts.length > 900) S.parts.splice(0, S.parts.length - 900);
        startTop();
      },

      setMood(m) {
        if (!S) return;
        S.moodTarget = m === 'tense' ? 1 : 0;
        if (S.reduced || !S.gl) S.mood = S.moodTarget;
        if (S.gl) { scheduleBolt(); if (S.reduced) drawBg(); }
        else if (S.bgMode === 'css') applyFallbackGradient();
      },

      destroy() {
        if (!S) return;
        stopBg();
        if (S.topRaf) cancelAnimationFrame(S.topRaf);
        window.removeEventListener('resize', S.onResize);
        document.removeEventListener('visibilitychange', S.onVis);
        if (S.mq) { if (S.mq.removeEventListener) S.mq.removeEventListener('change', S.onMQ); else if (S.mq.removeListener) S.mq.removeListener(S.onMQ); }
        if (S.bg && S.onLost) S.bg.removeEventListener('webglcontextlost', S.onLost);
        if (S.top && S.onTopLost) S.top.removeEventListener('webglcontextlost', S.onTopLost);
        S = null;
      },

      // diagnostics for tests: { bg: 'webgl'|'css'|'off', top: 'webgl'|'2d'|'off', reduced, mood, particles }
      status() {
        if (!S) return { bg: 'off', top: 'off', reduced: false, mood: 0, particles: 0 };
        return { bg: S.bgMode, top: S.topMode, gpu: S.gpu, reduced: S.reduced, mood: S.moodTarget, particles: S.parts.length, animating: !!S.bgRaf };
      },
    };
    return api;
  })();
  SPICE.FX = FX;

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
