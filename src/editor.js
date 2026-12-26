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
  const PIN_HIT_WIRED_PX = 15;                     // … of a pin that has a wire already, for a finger (v1.5 play test)
  const PIN_FIRM_PX = 11;                          // this near to its middle a pin wins against a wire and against the edge of a tag
  const CLOCK_HIT_PX = 20;                         // a finger this close to the middle of a clock button presses it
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
  // Laying out all the wires of a big board takes a phone up to a quarter of a second. With more wires than this …
  const BIG_BOARD = 20;
  const SNAP_REST_MS = 120;                        // … a snapped wire is laid out with the others once the pointer rests on its pin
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
  // v1.8: a board with bus wires (level.bus, CONTRACT §16) shows a part with its bus pins: one thick pin for four. Set by
  // load(); one board is on the screen at a time. How such a board is drawn: editor-bus.js
  let busBoard = false;
  function libPins(type) {
    const e = libEntry(type);
    if (busBoard && e) return SPICE.bus.pins(type);
    return e && Array.isArray(e.pins) && e.pins.length ? e.pins : (FALLBACK_PINS[type] || []);
  }
  function libShort(type) { const e = libEntry(type); return (e && e.short) || type; }
  // v1.5 (E2): the clock pin of a clocked part (DFF … ACC), or null. A chip marks it with a small triangle
  // (CLOCK_MARK units deep, inside the body's edge) and prints its name behind the triangle.
  function libClock(type) { const e = libEntry(type); return (e && e.clocked && e.clock) || null; }
  const CLOCK_MARK = 7;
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
      // v1.6: the parts of the analog levels (docs/DESIGN-v16-analog.md §5.6), the same offsets as SYMBOLS of logic.js
      case 'C': return { box: [-18, -26, 18, 26], pins: { 1: [0, -40, 0, -1], 2: [0, 40, 0, 1] } };
      case 'D': return { box: [-26, -16, 26, 16], pins: { A: [-40, 0, -1, 0], K: [40, 0, 1, 0] } };
      case 'DZ': return { box: [-18, -26, 18, 26], pins: { K: [0, -40, 0, -1], A: [0, 40, 0, 1] } };
      case 'NPN': return { box: [-26, -28, 28, 28], pins: { C: [20, -40, 0, -1], B: [-40, 0, -1, 0], E: [20, 40, 0, 1] } };
      case 'INV': return { box: [-40, -30, 40, 30], pins: { A: [-60, 0, -1, 0], Y: [60, 0, 1, 0] } };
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

  // ---------- v1.6: the analog levels (mode 'analog'; docs/DESIGN-v16-analog.md §5.4, §5.6) ----------
  // There a wire carries volts and amperes. Strokes show the volts (one colour ramp), dots show the amperes (their speed),
  // a warm glow behind a part shows its share of the watts. An input is a supply, an output a gauge with its load below.
  // Everything of it stands together near the end of the class; the rest of the class asks `this._an`.
  const ANALOG_PARTS = { C: 1, D: 1, DZ: 1, NPN: 1, INV: 1 };   // the parts that only these levels have
  const GAUGE_R = 46, GAUGE_TURN = 125 * Math.PI / 180;         // an output's dial: its radius; the scale runs ±125° from the top
  const LOAD_X = -53;                                           // the lead from the output's pin down to its load
  // body, press box and keep-out box of a supply and of a gauge, instead of those of a switch and a lamp. Fixed boxes with
  // room for the words at the size a phone gives them: where a part may be does not depend on the zoom.
  const AN_BOX = { IN: [-32, -19, 32, 19], OUT: [-GAUGE_R, -GAUGE_R, GAUGE_R, GAUGE_R] };
  const AN_HIT = { IN: [-64, -56, 42, 56], OUT: [-56, -52, 66, 62], LOAD: [-56, -52, 66, 162] };
  const AN_KEEP = { IN: [-62, -58, 60, 58], OUT: [-60, -84, 66, 62], LOAD: [-60, -84, 66, 162], VDD: [-176, -18, 176, 16], GND: [-24, -12, 80, 20] };
  const FLOW_MIN = 1e-7, FLOW_MAX = 0.1;                        // A: no dots under 0.1 µA, no faster ones over 0.1 A
  const WATT_MIN = 1e-6;                                        // a board that uses less than this does not glow
  // the letters of the pins: the pin's place on its lead; 'x' beside a standing lead, 'y' above or below a lying one, 'g' above
  const PIN_LETTERS = {
    D: { A: [-34, 0, 'y'], K: [34, 0, 'y'] }, DZ: { K: [0, -34, 'x'], A: [0, 34, 'x'] },
    NPN: { C: [20, -34, 'x'], B: [-35, 0, 'g'], E: [20, 34, 'x'] },
    NMOS: { D: [20, -34, 'x'], G: [-35, 0, 'g'], S: [20, 34, 'x'] }, PMOS: { S: [20, -34, 'x'], G: [-35, 0, 'g'], D: [20, 34, 'x'] },
  };
  const PIN_UNIT_A = 72;                                        // the smallest pin distance inside an analog part (D–G of a transistor)

  // Volts → colour, one ramp, and the higher the brighter, so that it reads without colour vision too: slate at 0 V (a 「0」
  // wire of the other levels), the game's cyan at 5 V, white-hot at 9 V; below 0 a magenta a shade darker than the slate.
  function voltRgb(T, v) {
    const lerp = (a, b, t) => [0, 1, 2].map((i) => Math.round(a[i] + (b[i] - a[i]) * t));
    const zero = parseColor(T.wireLow), five = parseColor(T.cyan);
    if (v >= 0) return v <= 5 ? lerp(zero, five, v / 5) : lerp(five, [255, 255, 255], Math.min(1, (v - 5) / 4));
    const near = parseColor(mix(T.magenta, T.bg, 0.47)), deep = parseColor(mix(T.magenta, T.bg, 0.6));
    return v > -0.6 ? lerp(zero, near, v / -0.6) : lerp(near, deep, Math.min(1, (v + 0.6) / -8.4));
  }
  // … and the paints of a wire at that voltage: { core, inner, outer } (the wire, the glow close to it, the glow around it)
  function voltPaint(T, v) {
    const k = Math.round(clamp(v, -12, 12) * 20), cache = T.volts || (T.volts = new Map());
    let p = cache.get(k);
    if (!p) {
      v = k / 20;
      const c = voltRgb(T, v), core = 'rgb(' + c.join(',') + ')';
      const hue = v < 0 ? T.magenta : v > 5 ? mix(T.cyan, '#ffffff', Math.min(1, (v - 5) / 4) * 0.45) : T.cyan;
      const g = v < 0 ? 0.6 + 0.3 * Math.min(1, -v / 9) : Math.min(1.6, v / 5);   // the strength of the glow, 1 = a 「1」 wire
      p = { core, inner: rgba(hue, 0.22 * g), outer: rgba(hue, 0.09 * g), glows: g > 0.03 };
      cache.set(k, p);
    }
    return p;
  }
  // the colours between two voltages (a resistor from end to end), with the bends of the ramp in their places
  function voltStops(grad, T, v1, v2) {
    grad.addColorStop(0, voltPaint(T, v1).core);
    if (v1 !== v2) for (const k of [-0.6, 0, 5, 9]) { const t = (k - v1) / (v2 - v1); if (t > 0 && t < 1) grad.addColorStop(t, voltPaint(T, k).core); }
    grad.addColorStop(1, voltPaint(T, v2).core);
    return grad;
  }
  // 5.137 → 「5.14 V」: two digits always, so that a number does not dance while it changes
  const sayVolts = (v) => { const t = Math.abs(v).toFixed(2); return (v < 0 && +t > 0 ? '\u2212' : '') + t + ' V'; };
  // how fast the dots go (units/s): the logarithm of the current, 14 at 0.1 µA, 60 at 10 µA, 106 at 1 mA, 152 at 0.1 A
  const flowSpeed = (a) => 14 + 23 * Math.log10(Math.min(isFinite(a) ? a : FLOW_MAX, FLOW_MAX) / FLOW_MIN);
  // how much a part conducts, for the eye: 0 at 0.1 µA, 1 from 10 mA on
  const conducts = (i) => clamp(Math.log10(Math.max(Math.abs(i), 1e-12) / FLOW_MIN) / 5, 0, 1);
  function segHitsRect(ax, ay, bx, by, r) {
    if ((ax < r[0] && bx < r[0]) || (ax > r[2] && bx > r[2]) || (ay < r[1] && by < r[1]) || (ay > r[3] && by > r[3])) return false;
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    for (const [p, q] of [[-dx, ax - r[0]], [dx, r[2] - ax], [-dy, ay - r[1]], [dy, r[3] - ay]]) {
      if (p === 0) { if (q < 0) return false; } else { const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t); if (t0 > t1) return false; }
    }
    return true;
  }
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
    if (level.rails && level.rails !== 'gnd') out.push({ id: 'VDD', type: 'VDD', name: 'VDD', x: 500, y: 40 });
    if (level.rails) out.push({ id: 'GND', type: 'GND', name: 'GND', x: 500, y: 560 });
    const lay = level.layout || {};
    out.forEach((c) => { if (lay[c.id]) { c.x = lay[c.id].x; c.y = lay[c.id].y; } });
    return out;
  }
  // (SPICE.nextId names a new part; this is only what stands in when it cannot)
  const ID_PREFIX = { NMOS: 'M', PMOS: 'M', R: 'R', C: 'C', D: 'D', DZ: 'D', NPN: 'Q' };
  function idPrefix(type) { return ID_PREFIX[type] || 'X'; }
  // v1.6: a level in volts (mode 'analog'): the parts have values, the wires volts
  const isAnalog = (level) => !!(level && level.mode === 'analog');
  // the value a new part starts with: in an analog level the level's own, or undefined for a part without one
  function firstValue(level, type) {
    if (isAnalog(level) && SPICE.analog) return SPICE.analog.initial(level, type);
    return type === 'R' ? 10000 : undefined;
  }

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
      this._an = false;              // v1.6: an analog level is on the board
      this._av = null;               // … what setSimResult() said about it (_takeVolts)
      this._supply = new Map();      // … its supplies and loads: comp id -> SPICE.analog.supplies() / loads()
      this._load = new Map();
      this._phase = new Map();       // … how far the dots of a wire have come
      this._lay = null;              // … where its words stand (_plan), and how wide its values can get (_widest)
      this._valueW = new Map();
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
      this._releaseClock();
      this.level = level || null;
      this._an = isAnalog(level);
      this._bus = busBoard = !!(level && level.bus && SPICE.bus);
      const byId = (what) => new Map(this._an && SPICE.analog ? SPICE.analog[what](level).map((x) => [x.id, x]) : []);
      this._supply = byId('supplies'); this._load = byId('loads');
      // v1.5: the clock inputs of a sequence level are push buttons (pressed = 1); every other level has none
      this._clocks = new Set(level && level.sequence === true && Array.isArray(level.clocks) && !this.opts.readOnly ? level.clocks : []);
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
        this._av = null; this._phase.clear(); this._lay = null; this._valueW = new Map();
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
      return this._data ? { comps, wires, data: deepClone(this._data) } : { comps, wires };
    }
    // v1.8: what the player filled into a part of the level (cpu-2: { XROM: [16 words] }); it goes with the circuit
    getData() { return deepClone(this._data); }
    setData(data) {
      this._data = data ? deepClone(data) : null;
      this.requestDraw();
      this._emit('change', { reason: 'data' });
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
        // v1.6: logic.js knows lamps, not gauges with a load
        if (this._an && !this._ioClear(type, pos.x, pos.y)) pos = this._settle(type, pos.x, pos.y, { parts: true }) || pos;
      }
      const comp = { id, type, x: pos.x, y: pos.y };
      const v0 = firstValue(lvl, type);
      if (v0 !== undefined) comp.value = v0;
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

    // public (v1.5): mark a wire of the player (one that has just caused an error), and take one away again
    selectWire(id) {
      if (this.wireKind.get(id) !== 'player') return false;
      this._setSelection({ kind: 'wire', id });
      return true;
    }
    removeWire(id) {
      if (this.wireKind.get(id) !== 'player') return false;
      this._removeWire(id);
      this._setSelection(null);
      this.requestDraw();
      this._emit('change', { reason: 'undo' });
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

    // v1.6: another value for one of the player's parts on an analog level -> true when it changed. Called many times a
    // second while a finger moves the value slider: the part keeps its place, the view, the selection and a drag stay.
    setValue(id, value) {
      const c = this._an && this.kindOf.get(id) === 'player' ? this.compById.get(id) : null, v = Number(value);
      if (!c || c.value == null || !(v > 0) || !isFinite(v) || v === c.value) return false;
      c.value = v;
      this.requestDraw();
      this._emit('change', { reason: 'value', id });
      return true;
    }

    setSimResult(sim) {
      const wasShort = this._shortKeys.length > 0;
      this.sim = sim || null;
      // v1.5: on the board of a sequence level X means "not known" (power-on) and is drawn as 「?」; a conflict
      // (two outputs on one net) keeps the red of every other level
      this._unk = !!(sim && sim.sequence === true && sim.ok !== false);
      this._currentSet = new Set();
      this._shortKeys = [];
      if (sim) {
        (sim.current || []).forEach((c) => { if (c && c.from && c.to) this._currentSet.add(c.from + '>' + c.to); });
        const nets = sim.nets || [];
        const add = (n) => { if (n && n.pins) n.pins.forEach((k) => this._shortKeys.push(k)); };
        (sim.shortNets || []).forEach((i) => add(nets[i]));
        if (sim.status === 'conflict' || sim.status === 'short') nets.forEach((n) => { if (n && normVal(n.value) === 'X' && n.strength !== 'weak') add(n); });
        if (sim.bus) nets.forEach((n) => { if (n.clash) add(n); });   // v1.8: two parts speak at once on one bus
        this._shortKeys = Array.from(new Set(this._shortKeys));
      }
      if (this._an) this._takeVolts(this.sim);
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
      // pin pitch of the chips (HA, FA, MAJ) and the transistors' S/D pins. v1.6: no part of an analog level has pins that
      // close, and its board is read as a whole (supply, gauge): there the whole view stays much longer.
      if (this.opts.readOnly) return 0;   // v1.8: a board to look at is seen as a whole
      const unit = this._an ? PIN_UNIT_A : 40;
      if (this.fitScale * unit >= AUTO_BELOW_PX) return 0;
      // … and not past the scale at which the board is as tall as the canvas, unless that leaves the pins
      // under 20 px (a very short canvas: the view then pans up and down as well)
      const room = this.insets.side && this._insetOn ? this._areaH - 2 * this._vpad : this.H - 2 * this._pad;
      const tall = this.H > 0 ? room / BOARD_H : Infinity;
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
      let sMax = this._focusScale();
      // No close-up needed on this canvas (the phone was turned on its side): the whole board, and the wish is
      // kept, so the close-up comes back when the canvas needs it again (turned upright; v1.1 f5 BR-1).
      if (!sMax) { this._focused = false; this._wish(); this._frameAll(); return; }
      const sMin = Math.min(sMax, Math.max(20 / 40, this.fitScale));
      // v1.5: … a little less close where the rows of switches would not fit between the chips otherwise (alu-5, 360 × 640)
      const rows = this._ioRows(false), inner = this.H - this.insets.top - this.insets.bottom;
      if (rows[1] > rows[0] && (this.insets.top || this.insets.bottom)) sMax = clamp(inner / (rows[1] - rows[0]), sMin, sMax);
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
      // On a short board a row of gates can extend above or below all of the switches.
      // Include those pins if they fit without reducing the minimum touch spacing.
      const keep = b && !this._an && inner > 0 && (this.insets.top || this.insets.bottom)
        ? [Math.min(rows[0], b[1] - 4), Math.max(rows[1], b[3] + 4)] : null;
      if (keep) sMax = clamp(inner / (keep[1] - keep[0]), sMin, sMax);
      // A translated goal can take one more line than the status chip. Leave
      // the whole frame between the two when the pins still fit at touch size.
      if (keep && !this.insets.side) sMax = clamp(inner / (BOARD_H + 20), sMin, sMax);
      const one = this._focusId != null ? this.compById.get(this._focusId) : null;
      let s = sMax, cx = one ? one.x : BOARD_W / 2, edge = 0;   // edge: -1 = left-aligned, 1 = right-aligned
      if (b) {
        const sA = (W - pad) / Math.max(1, b[2]), sB = (W - pad) / Math.max(1, BOARD_W - b[0]), sC = W / Math.max(1, b[2] - b[0]);
        if (sA >= sMin) { s = Math.min(sA, sMax); edge = -1; }
        else if (sB >= sMin) { s = Math.min(sB, sMax); edge = 1; }
        else if (sC >= sMin) { s = Math.min(sC, sMax); cx = (b[0] + b[2]) / 2; }
      } else edge = -1;   // nothing placed yet: start at the inputs
      // The CPU's locked parts are present before the player places anything.
      // Start at the switch bank even if those parts alone span most of the canvas.
      if (this._bus && !this._playerCount()) edge = -1;
      this.view.zoom = s / this.fitScale;
      this._updateScale();
      const vw = W / s, m = pad / s, lo = vw / 2 - m, hi = BOARD_W - vw / 2 + m;
      this.view.cx = lo > hi ? BOARD_W / 2 : edge < 0 ? lo : edge > 0 ? hi : clamp(cx, lo, hi);
      this.view.cy = BOARD_H / 2;
      // v1.5: the rows of switches and lamps stand clear of the chips at the top and the bottom when they fit between them,
      // with the words over their groups when those fit too (at 360 × 640 the clock of seq-7 lay half under the status
      // line). Rows that need more room than there is go equally far under both.
      const { top, bottom } = this.insets;
      if (top || bottom) for (const words of [true, false]) {
        let [y0, y1] = this._ioRows(words);
        if (keep && (keep[1] - keep[0]) * s <= inner + 0.01) {
          y0 = Math.min(y0, keep[0]); y1 = Math.max(y1, keep[1]);
        }
        if (keep && !this.insets.side && (BOARD_H + 20) * s <= inner + 0.01) {
          y0 = Math.min(y0, -10); y1 = Math.max(y1, BOARD_H + 10);
        }
        const least = y1 - (this.H - bottom - this.oy) / s, most = y0 + (this.oy - top) / s;
        if (!(y1 > y0)) break;
        if (least > most && words) continue;
        this.view.cy = least <= most ? clamp(BOARD_H / 2, least, most) : (least + most) / 2;
        break;
      }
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
    // [y0, y1] on the board: all switches and lamps, with `words` also what stands over their groups
    _ioRows(words) {
      let y0 = Infinity, y1 = -Infinity;
      for (const c of this.comps) {
        const k = IO_KEEP[c.type];
        if (k && this.kindOf.get(c.id) === 'fixed' && isFinite(c.y)) { y0 = Math.min(y0, c.y + k[1]); y1 = Math.max(y1, c.y + k[3]); }
      }
      if (words) for (const m of this._groupMarks()) { y0 = Math.min(y0, m.rect[1]); y1 = Math.max(y1, m.rect[3]); }
      return [y0, y1];
    }
    // do the switches and lamps fit between chips of this height in the view the level opens with (the close-up of a dense
    // board, its pins 22 px apart at least)? (ui.js syncInsets: a goal of three rows that would lie on a switch keeps one)
    ioFits(top, bottom) {
      if (!this.W || !this.H || !this.comps.length) return true;
      const [y0, y1] = this._ioRows(false), s = this._dense() ? this._focusScale() : 0;
      return !(y1 > y0) || (y1 - y0) * (s ? Math.min(s, Math.max(22 / 40, this.fitScale)) : this.fitScale) <= this.H - top - bottom;
    }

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
      // A low, wide analog canvas is limited by height. Match the margin used between its readouts.
      const pad = this._pad = W < 520 ? 6 : (this._an && H < 360 ? 8 : 14);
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
      c.removeEventListener('touchmove', this._onTouchMove);
      c.removeEventListener('wheel', this._onWheel);
      c.removeEventListener('keydown', this._onKey);
      c.removeEventListener('keyup', this._onKeyUp);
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
    // v1.6: the guide of an analog level: { kind: 'comp', id } is selected, null: nothing is
    select(sel) { this._setSelection(sel || null); }

    // ------------------------------------------------------------------
    // scene
    // ------------------------------------------------------------------
    _buildScene(level, circuit) {
      this._wirePlan = null;
      this.comps = []; this.compById.clear(); this.kindOf.clear();
      this.wires = []; this.wireKind.clear();
      this._data = (circuit && circuit.data && deepClone(circuit.data)) || null;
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
      this._ioHit = this._an ? this._analogHits() : this._bankHits();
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
        const k = this.kindOf.get(c.id) === 'fixed' ? this._keepOf(c) : null;
        if (k) out.push([c.x + k[0], c.y + k[1], c.x + k[2], c.y + k[3]]);
      }
      // v1.4 (E7): … and the name and value of a number (level.groups) above or below its switches or lamps
      // (at the text's own size: where a part may be does not depend on the zoom)
      this._nominalText = true;
      try { for (const m of this._groupMarks()) out.push([m.label[0], m.label[1], m.label[2], m.label[3]]); } finally { this._nominalText = false; }
      return out;
    }
    _keepOf(c) { return (this._an && AN_KEEP[this._load.has(c.id) ? 'LOAD' : c.type]) || IO_KEEP[c.type] || RAIL_KEEP[c.type]; }
    _boxOf(c) { return (this._an && AN_BOX[c.type]) || geom(c.type).box; }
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
      // While a part is dragged over a big board one pass has to do for each step. The passes that open more tracks
      // where the wires crowd follow when the part is let go.
      const rough = this.wires.length > BIG_BOARD && !!this.gesture && this.gesture.mode === 'move';
      if (this._wirePlan && (rough || !this._wirePlan.rough)) return this._wirePlan;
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
      this._wirePlan = new SPICE.WireRouter({ pins, boxes, wires: this.wires, width: BOARD_W, height: BOARD_H, rough });
      return this._wirePlan;
    }
    _curveFor(a, b) { return this._routes().get(a, b); }
    _isMovable(id) { const k = this.kindOf.get(id); return !this.opts.readOnly && (k === 'player' || k === 'locked'); }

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
      this._onKeyUp = (e) => { if (this._held && this._held.key != null && (e.key === this._held.key || e.code === this._held.code)) { e.preventDefault(); this._releaseClock(); } };
      this._onCtx = (e) => e.preventDefault();
      // reached with Tab: the frame that says 「the keys go to the board」 shows at once, not after the first key
      this._onFocus = () => { try { if (c.matches(':focus-visible')) this._kbdFocus = true; } catch (err) { /* an old browser */ } this.requestDraw(); };
      this._onBlur = () => { this._kbdFocus = false; this._releaseClock(); this.requestDraw(); };
      this._onVis = () => {
        if (document.hidden) { this._releaseClock(); if (this._raf) cancelAnimationFrame(this._raf); this._raf = 0; } else this.requestDraw();
      };
      this._onWinResize = () => this.resize();
      // v1.6: a finger that leaves the board in motion starts a fling in Chromium, in spite of touch-action: none, and the next
      // tap is lost while it lasts (half a second): 「运行测试」 right after a wire did nothing. Not after a consumed touchmove.
      this._onTouchMove = (e) => { if (this._an && e.cancelable) e.preventDefault(); };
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
      c.addEventListener('touchmove', this._onTouchMove, { passive: false });
      c.addEventListener('wheel', this._onWheel, { passive: false });
      c.addEventListener('keydown', this._onKey);
      c.addEventListener('keyup', this._onKeyUp);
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
      // v1.6: … and, where there is a choice, off the words and the other wires of an analog board
      const words = this._an ? this._plan().parts.concat(this._plan().nets) : [], r = 13 / this.scale;
      const others = this._an ? this.wires.filter((w) => w.id !== s.id).map((w) => this._curveFor(w.a, w.b)).filter(Boolean) : [];
      let second = null;
      const clear = (wx, wy) => {
        const q = this.worldToScreen(wx, wy);
        if (q[0] < 12 || q[1] < 12 || q[0] > this.W - 12 || q[1] > this.H - 12) return false;
        if (!pins.every((p) => Math.hypot(p[0] - q[0], p[1] - q[1]) >= need)) return false;
        const on = words.some((b) => wx > b.x - r && wx < b.x + b.w + r && wy > b.y - r && wy < b.y + b.h + r) || others.some((cv) => cv.dist2(wx, wy) < r * r);
        if (on && !second) second = { x: wx, y: wy };
        return !on;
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
        // ring by ring around the part, corners and edges in this order (on an analog board the edges first: they are nearer)
        for (const offPx of this._an ? [12, 22, 34, 40, 48] : [12, 22, 34]) {
          const off = offPx / sc;
          const spots = [[x1 + off, y0 - off], [mx, y0 - off], [x0 - off, y0 - off], [x1 + off, my],
            [x1 + off, y1 + off], [mx, y1 + off], [x0 - off, y1 + off], [x0 - off, my]];
          if (this._an) {
            // A right-angle wire can lie exactly across the middle of the part. Try just beyond it
            // before jumping to a corner that may be closer to the next part than to this one.
            for (const x of [x0 - off, x1 + off]) for (const dy of [16, -16]) spots.push([x, my + dy / sc]);
            spots.sort((p, q) => Math.hypot(p[0] - mx, p[1] - my) - Math.hypot(q[0] - mx, q[1] - my));
          }
          for (const sp of spots) if (clear(c.x + sp[0], c.y + sp[1])) return { x: c.x + sp[0], y: c.y + sp[1] };
        }
        return second;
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
      return second;
    }
    _nearestPin(sx, sy, radiusPx, exclude) {
      if (exclude && this._bus) return this._nearestBusPin(sx, sy, radiusPx, exclude);   // v1.8: the end of a wire looks for a pin as thick as its start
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
      const b = this._boxOf(c);
      return wx >= c.x + b[0] && wx <= c.x + b[2] && wy >= c.y + b[1] && wy <= c.y + b[3];
    }
    // fixed single-pin parts whose whole body acts as their pin (big touch targets)
    _proxyPin(c) {
      if (!c || this.kindOf.get(c.id) !== 'fixed') return null;
      if (c.type === 'OUT' || c.type === 'VDD' || c.type === 'GND') return { comp: c.id, pin: 'P' };
      return null;
    }
    // v1.6: a supply is no switch. Its body is its pin for a wire that is being drawn; a tap on it alone is still a tap
    _wireEnd(c) { return this._proxyPin(c) || (this._an && c && c.type === 'IN' && this.kindOf.get(c.id) === 'fixed' ? { comp: c.id, pin: 'P' } : null); }
    _hitTest(sx, sy, ptype) {
      if (this.opts.readOnly) {   // v1.8: a board to look at (stages/asm-view.js): parts can be pointed at, nothing can be changed
        const at = this.screenToWorld(sx, sy), on = this._compAt(at[0], at[1], 2 / this.scale);
        return on ? { kind: 'comp', id: on.id } : { kind: 'empty' };
      }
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
      // v1.5 play test (phone): the tag of a switch that is out of sight (‹ EN, ‹ CLK) is that switch, so a player who
      // has zoomed in flips it and presses the clock without leaving the part of the board they are watching
      // (beside the drawn tag, in the part of its target that only a finger has, the middle of a pin wins)
      const tag = this._ioTagAt(sx, sy, touch);
      if (tag && !(tag.off > 0 && pin && pin.d <= PIN_FIRM_PX)) return { kind: 'comp', id: tag.id, tag: true };
      if (this._an) return this._hitAnalog(sx, sy, w, touch, pin);
      const comp = this._compAt(w[0], w[1], 2 / s);
      const clock = touch && !this.pending ? this._clockNear(sx, sy) : null;
      if (clock && (!comp || comp.id === clock.id) && !(pin && pin.d < clock.d)) return { kind: 'comp', id: clock.id };
      // Inside a part's body the body wins unless the press is close to a pin (0.55 R) and nearer to the
      // pin than to the body's centre. At small scales a whole IN switch is within R of its pin, and a tap
      // on the switch must flip it, not start a wire. While a two-tap wire is pending, near pins win.
      let pinWins = !!pin && (!comp || !this._insideBox(comp, w[0], w[1]));
      if (pin && !pinWins && pin.d <= R * 0.55) {
        const bx = geom(comp.type).box, bc = this.worldToScreen(comp.x + (bx[0] + bx[2]) / 2, comp.y + (bx[1] + bx[3]) / 2);
        pinWins = !!this.pending || pin.d < Math.hypot(bc[0] - sx, bc[1] - sy);
      }
      // v1.5 play test (phone): on a full board nearly every spot lies within 24 px of some pin, and a drag that was
      // meant to move the view drew a wire instead (7 of 40 drags on seq-6 and seq-7). A pin that has its wire keeps
      // a smaller target: from 15 px on the press belongs to the wire under the finger (a tap selects it) or to the
      // view (a drag moves it). Free pins, and the second tap of a two-tap wire, have the whole 24 px.
      if (pinWins && touch && !comp && !this.pending && pin.d > PIN_HIT_WIRED_PX && this._hasWire(pin)) pinWins = false;
      // On a phone both 24 px pin targets can cover the entire return loop. Keep the centre
      // of each pin and two-tap wiring reliable, but allow a direct press on the exposed line.
      if (pinWins && !comp && !this.pending && pin.d > PIN_FIRM_PX) {
        const wire = this._wireAt(w, (touch ? 5 : 3) / s);
        if (wire) return wire;
      }
      if (pinWins) return { kind: 'pin', pin: { comp: pin.comp, pin: pin.pin } };
      if (comp) {
        const proxy = this._proxyPin(comp);
        if (proxy) return { kind: 'pin', pin: proxy, proxy: true };
        return { kind: 'comp', id: comp.id };
      }
      return this._wireAt(w, (touch ? 14 : 8) / this.scale) || { kind: 'empty' };
    }
    _hasWire(pin) {
      return this.wires.some((w) => (w.a.comp === pin.comp && w.a.pin === pin.pin) || (w.b.comp === pin.comp && w.b.pin === pin.pin));
    }
    // the clock button whose middle is within CLOCK_HIT_PX (a square, for a finger) → { id, d } or null. In the
    // whole-board view of a phone the button is about 25 × 17 px
    _clockNear(sx, sy) {
      if (!this._clocks || !this._clocks.size) return null;
      for (const n of this._clocks) {
        const c = this.compById.get('IN:' + n);
        if (!c || this.kindOf.get(c.id) !== 'fixed') continue;
        const b = geom(c.type).box, q = this.worldToScreen(c.x + (b[0] + b[2]) / 2, c.y + (b[1] + b[3]) / 2);
        const dx = Math.abs(q[0] - sx), dy = Math.abs(q[1] - sy);
        if (dx <= CLOCK_HIT_PX && dy <= CLOCK_HIT_PX) return { id: c.id, d: Math.hypot(dx, dy) };
      }
      return null;
    }
    // the edge tag of a switch at this point (_drawOffscreenIO keeps them; the tag of a lamp is only a name) →
    // { id, off } or null; off = how far outside the drawn tag the press is, 0 on it.
    // For a finger a tag is as wide as drawn plus 10 px, and up to 16 px above and below its middle: the nearest wins
    _ioTagAt(sx, sy, touch) {
      let best = null, bd = Infinity;
      for (const t of this._ioTags || []) {
        if (t.type !== 'IN') continue;
        const px = touch ? 10 : 0, half = touch ? Math.max(16, t.h / 2) : t.h / 2, my = t.y + t.h / 2;
        if (sx < t.x - px || sx > t.x + t.w + px || Math.abs(sy - my) > half) continue;
        const d = Math.abs(sy - my);
        if (d < bd) { bd = d; best = { id: t.id, off: Math.max(0, d - t.h / 2, t.x - sx, sx - t.x - t.w) }; }
      }
      return best;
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
      const proxy = this._wireEnd(c);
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
      // v1.5: while one finger holds a clock button, another finger taps the switches (no pinch): D can be
      // flipped with CLK held, as the levels' own steps do
      if (this._held && this._held.pointer != null && e.pointerId !== this._held.pointer) {
        this._tap2 = { id: e.pointerId, x: p.x, y: p.y, hit: this._hitTest(p.x, p.y, e.pointerType) };
        return;
      }
      this.pointers.set(e.pointerId, { x: p.x, y: p.y, type: e.pointerType });
      if (this.pointers.size === 2) { this._startPinch(); return; }
      if (this.pointers.size > 2 || this.pinch) return;
      const hit = e.button === 1 ? { kind: 'empty' } : this._hitTest(p.x, p.y, e.pointerType);
      const g = { id: e.pointerId, hit, sx: p.x, sy: p.y, lx: p.x, ly: p.y, moved: false, mode: null, ptype: e.pointerType };
      // v1.5: a clock button is 1 from the press to the release, wherever the pointer goes meanwhile
      const ck = hit.kind === 'comp' ? this._clockOf(hit.id) : null;
      if (ck) {
        g.mode = 'press';
        this.pending = null;
        this.gesture = g;
        this._pressClock(ck, { pointer: e.pointerId });
        this.requestDraw();
        return;
      }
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
      if (g.mode === 'press') return;   // a held clock button: no pan, no drag
      if (!g.moved) {
        const slop = g.ptype === 'mouse' ? TAP_SLOP_MOUSE : TAP_SLOP_TOUCH;
        if (Math.hypot(p.x - g.sx, p.y - g.sy) <= slop) return;
        g.moved = true;
        // v1.6: a drag that starts on a supply draws a wire out of it
        if (this._an && g.hit.kind === 'comp' && !g.orig) { const end = this._wireEnd(this.compById.get(g.hit.id)); if (end) g.hit = { kind: 'pin', pin: end, proxy: true }; }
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
      if (this._tap2 && this._tap2.id === e.pointerId) {   // the second finger's tap while a clock is held
        const t2 = this._tap2;
        this._tap2 = null;
        try { this.canvas.releasePointerCapture(e.pointerId); } catch (err) { /* ignore */ }
        const c = !cancelled && t2.hit.kind === 'comp' && Math.hypot(p.x - t2.x, p.y - t2.y) <= TAP_SLOP_TOUCH ? this.compById.get(t2.hit.id) : null;
        if (c && c.type === 'IN' && this.kindOf.get(c.id) === 'fixed' && !this._clockOf(c.id)) { this._emit('toggleInput', { name: c.name || c.id.slice(3) }); this.requestDraw(); }
        return;
      }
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
      if (g.mode === 'press') {
        this._releaseClock();
        if (e.pointerType === 'mouse') this._hoverAt(p.x, p.y);
        this.requestDraw();
        return;
      }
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
      if (this.opts.readOnly) { this._emit('tapped', hit.kind === 'comp' ? { id: hit.id } : null); return; }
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
        if (c && this._clockOf(c.id)) { this.requestDraw(); return; }   // a clock is pressed, not toggled (_pointerDown)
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
      if (this._bus && !this._fits(a, b)) return false;   // v1.8: thick to thick, thin to thin (it says so)
      const dup = this.wires.some((w) =>
        (w.a.comp === a.comp && w.a.pin === a.pin && w.b.comp === b.comp && w.b.pin === b.pin) ||
        (w.a.comp === b.comp && w.a.pin === b.pin && w.b.comp === a.comp && w.b.pin === a.pin));
      if (dup) { this._emit('invalid', { message: tx('editor.sameWire') }); return false; }
      const wire = { id: this._nextWireId(), a: { comp: a.comp, pin: a.pin }, b: { comp: b.comp, pin: b.pin } };
      this._wirePlan = this._wirePlan && this._wirePlan.proposed(a, b);   // the layout that the preview has shown, if it did
      this.wires.push(wire);
      this.wireKind.set(wire.id, 'player');
      if (a.comp === b.comp && this._autoView && this._focused && !this._panned) this._applyFocus();
      const t = nowMs();
      [a, b].forEach((q) => { const p = this._pinWorld(q.comp, q.pin); if (p) this.rings.push({ x: p.x, y: p.y, t0: t }); });
      this.requestDraw();
      this._emit('change', { reason: 'wire', id: wire.id });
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

    // ---------- v1.5: clock buttons (sequence levels) ----------
    // the clock's input name when the part `id` is a clock button of this level, else null
    _clockOf(id) {
      const c = this.compById.get(id);
      if (!c || c.type !== 'IN' || this.kindOf.get(c.id) !== 'fixed' || !this._clocks || !this._clocks.size) return null;
      const name = c.name || c.id.slice(3);
      return this._clocks.has(name) ? name : null;
    }
    // the clock the keyboard presses: the first clock of the level that is on the board
    _keyClock() {
      if (!this._clocks || !this._clocks.size || !this.level) return null;
      const n = (this.level.inputs || []).find((x) => this._clocks.has(x) && this.compById.has('IN:' + x));
      return n || null;
    }
    _pressClock(name, by) {
      if (this._held) { if (this._held.name === name) return; this._releaseClock(); }
      this._held = Object.assign({ name }, by || {});
      this._emit('pressInput', { name, down: true, by: by && by.pointer != null ? 'pointer' : 'key' });
      this.requestDraw();
    }
    _releaseClock() {
      const h = this._held;
      if (!h) return;
      this._held = null;
      if (this.gesture && this.gesture.mode === 'press') this.gesture = null;
      this._emit('pressInput', { name: h.name, down: false, by: h.pointer != null ? 'pointer' : 'key' });
      this.requestDraw();
    }
    // public: a key press meant for the board while something else has the focus (ui.js: the space bar as the clock). The
    // board takes the focus, so that the release comes here too. → true when the board can take it
    pressKey(e) {
      if (!this.canvas.isConnected || this.canvas.offsetParent === null) return false;
      try { this.canvas.focus({ preventScroll: true }); } catch (err) { /* ignore */ }
      this._key(e);
      return true;
    }
    // public: is a clock button being held (pointer or key)? → its name or null
    heldClock() { return this._held ? this._held.name : null; }

    _key(e) {
      const k = e.key;
      if (this.opts.readOnly) return;
      this._kbdFocus = true;
      if ((k === ' ' || k === 'Spacebar' || k === 'Enter') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const ck = this._keyClock();
        if (ck) {
          e.preventDefault();
          if (!e.repeat && !this._held) this._pressClock(ck, { key: e.key, code: e.code });
          this.requestDraw();
          return;
        }
      }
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
      const b = this._an ? this._wholeBox(c) : geom(c.type).box;
      const pad = 4;
      return { x: c.x + b[0] - pad, y: c.y + b[1] - pad, w: b[2] - b[0] + 2 * pad, h: b[3] - b[1] + 2 * pad, round: c.type === 'OUT' && !this._an };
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
      if (this._an) this._stepFlow(sec);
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
    // names it at its height (‹ A1, S0 ›), so the player knows which way to pan or drag a wire. The tag of a
    // switch works like the switch (_ioTagAt): a tap flips it, a clock is 1 while the finger is down.
    _drawOffscreenIO(ctx) {
      const W = this.W, H = this.H, T = this.theme, dpr = this.dpr;
      let any = false, pins = null;
      const taken = [];
      this._ioTags = [];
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
        const said = this._an ? this._tagVolts(c) : '';   // v1.6: with its voltage
        const name = (c.name || String(c.id).slice(String(c.id).indexOf(':') + 1)) + (said && ' ' + said);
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
        this._ioTags.push({ id: c.id, type: c.type, x, y: y - bh / 2, w: bw, h: bh });
        const v = this._pinVal(pk(c.id, 'P')), volts = this._an ? this._volt(pk(c.id, 'P')) : null;
        ctx.beginPath(); roundRectPath(ctx, x, y - bh / 2, bw, bh, 5);
        ctx.fillStyle = rgba(T.bg, 0.86); ctx.fill();
        ctx.strokeStyle = volts != null ? voltPaint(T, volts).core : rgba(v && v.v === 1 ? T.cyan : T.muted, 0.7); ctx.lineWidth = 1; ctx.stroke();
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
      if (drag && this._restsOnPin(drag, t)) plan = plan.withWire(drag.from, drag.target);
      this._drawBoard(ctx, t);
      if (this._an) this._drawWatts(ctx);
      this._drawShortGlow(ctx, t);
      if (this._an) this._drawWiresA(ctx, t, plan, drag); else this._drawWires(ctx, t, plan, drag);
      this._drawGroups(ctx);
      for (const comp of this.comps) this._drawComp(ctx, comp, t);
      this._drawPins(ctx, t);
      if (this._bus) this._drawBusPins(ctx);
      if (this._an) this._drawWords(ctx);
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

    // v1.5: where the 「?」 (radius r) of each wire stands: on the wire, as near its middle as it can be without covering
    // a bridge, a branch dot or the 「?」 of another wire. It does not depend on the values, so no mark moves while the
    // circuit runs. Kept with the plan of the wires: a new plan, or another zoom, places them anew. -> Map(wire id -> [x, y])
    _markSpots(plan, items, r) {
      if (plan.marks && plan.marks.r === r) return plan.marks.at;
      const busy = [], at = new Map();
      for (const { cv } of items) {
        for (const j of cv.jumps) busy.push([j.x, j.y, r + j.r + 1]);
        for (const d of cv.dots) busy.push([d[0], d[1], r + 6]);
      }
      const free = (p) => busy.every((b) => Math.hypot(p[0] - b[0], p[1] - b[1]) >= b[2]);
      for (const { w, cv } of items.slice().sort((a, b) => a.i - b.i)) {
        if (cv.len < 3 * r) continue;
        const mid = cv.len / 2;
        let spot = null;
        for (let d = 0; d <= mid - r - 2 && !spot; d += r / 2) spot = [mid + d, mid - d].map(cv.at).find(free) || null;
        if (!spot) spot = cv.at(mid);
        at.set(w.id, spot);
        busy.push([spot[0], spot[1], 2 * r + 1]);
      }
      plan.marks = { r, at };
      return at;
    }

    _drawWires(ctx, t, plan, drag) {
      if (this._bus) { this._drawWiresBus(ctx, t, plan, drag); return; }
      const T = this.theme;
      const items = [];
      let anim = false;
      this.wires.forEach((w, i) => {
        const cv = plan.get(w.a, w.b);
        if (!cv) return;
        const pv = this._pinVal(pk(w.a.comp, w.a.pin)) || this._pinVal(pk(w.b.comp, w.b.pin));
        const v = pv ? pv.v : null;
        if (v === '1' || (v === 'X' && !this._unk)) anim = true;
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
        } else if (v === 'X' && this._unk) {
          ctx.strokeStyle = rgba(T.warn, 0.62); ctx.lineWidth = this._lw(2.3, 1.2); this._strokeCurve(ctx, cv);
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
          ctx.fillStyle = it.v === '1' ? T.cyan : it.v === 'X' ? (this._unk ? T.warn : T.bad) : T.wireIdle;
          ctx.beginPath(); ctx.arc(x, y, this._lw(4.3, 2.6), 0, TAU); ctx.fill();
        }
      }
      paint(over);
      // v1.5: 「?」 on a wire whose value is not known, near its middle and clear of its bridges and dots
      if (this._unk && items.length) {
        const rq = Math.max(7.5, 8 / this.scale), spots = this._markSpots(plan, items, rq);
        for (const it of items) {
          const pt = it.v === 'X' ? spots.get(it.w.id) : null;
          if (!pt) continue;
          ctx.beginPath(); ctx.arc(pt[0], pt[1], rq, 0, TAU);
          ctx.fillStyle = T.bg; ctx.fill();
          ctx.strokeStyle = rgba(T.warn, 0.8); ctx.lineWidth = this._lw(1.2, 1); ctx.stroke();
          ctx.save(); ctx.translate(pt[0], pt[1]);
          this._text(ctx, '?', 0, 0.5, rq * 1.45, T.warn, 'center', '800');
          ctx.restore();
        }
      }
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
      if (this._an || ANALOG_PARTS[g.drawAs]) this._drawCompA(ctx, c, g, t);
      else switch (g.drawAs) {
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
      const clock = libClock(c.type);
      for (const name of g.pinList) {
        const p = g.pins[name], mark = name === clock && p[0] < 0 ? CLOCK_MARK : 0;
        this._text(ctx, name, p[0] < 0 ? x0 + 6 + mark : x1 - 6, p[1], 8.5, T.label, p[0] < 0 ? 'left' : 'right', '600');
        if (mark) { // the edge-triggered mark of a schematic: a triangle pointing into the body
          ctx.beginPath(); ctx.moveTo(x0, p[1] - 5); ctx.lineTo(x0 + CLOCK_MARK, p[1]); ctx.lineTo(x0, p[1] + 5);
          ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(1.6, 1); ctx.stroke();
        }
      }
      const label = libShort(c.type);
      const at = this._chipLabelAt(g, label, clock);
      if (at[2]) { // v1.5: a name that only fits in smaller letters (_chipLabelAt)
        ctx.font = '700 ' + (this._fontPx(label.length > 3 ? 10 : 12) * at[2]).toFixed(2) + 'px ' + T.fontMono;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = T.text;
        ctx.fillText(label, at[0], at[1] + 0.5);
      } else this._text(ctx, label, at[0], at[1] + 0.5, label.length > 3 ? 10 : 12, T.text, 'center', '700');
      this._idLabel(ctx, c, x0, y0 - 16);
      if (this._bus) this._drawInside(ctx, c, g);
    }

    // v1.4 (E7): where a chip's type name stands. In the middle when that is clear of the pin names; a tall chip
    // with a pin on its middle row (ADD4: B3 and S2, CMP4: EQ) moves the name sideways off that pin's name, or
    // half a row down or up between the pin rows. `clock`: the pin whose name stands behind the clock mark (v1.5).
    // -> [x, y] relative to the chip's centre
    _chipLabelAt(g, label, clock) {
      const size = label.length > 3 ? 10 : 12, px = this._fontPx(size), ppx = this._fontPx(8.5);
      const key = px.toFixed(1) + '|' + label;
      if (g._labelAt && g._labelKey === key) return g._labelAt;
      const [x0, , x1] = g.box;
      const w = this._textW(label, size, '700'), pad = 3;
      const names = g.pinList.map((n) => {
        const p = g.pins[n], pw = this._textW(n, 8.5, '600') + (n === clock && p[0] < 0 ? CLOCK_MARK : 0);
        return p[0] < 0 ? [x0 + 6, p[1] - ppx / 2, x0 + 6 + pw, p[1] + ppx / 2] : [x1 - 6 - pw, p[1] - ppx / 2, x1 - 6, p[1] + ppx / 2];
      });
      const clear = (x, y) => x - w / 2 >= x0 + 4 && x + w / 2 <= x1 - 4 &&
        names.every((r) => rectGap([x - w / 2, y - px / 2, x + w / 2, y + px / 2], r) >= (Math.abs((r[1] + r[3]) / 2 - y) < 1 ? pad : 0));
      const mid = names.filter((r) => Math.abs((r[1] + r[3]) / 2) < 1);
      const leftEnd = Math.max.apply(null, [x0 + 4 - pad].concat(mid.filter((r) => r[0] < 0).map((r) => r[2])));
      const rightEnd = Math.min.apply(null, [x1 - 4 + pad].concat(mid.filter((r) => r[2] > 0).map((r) => r[0])));
      const spots = [[0, 0], [(leftEnd + rightEnd) / 2, 0], [rightEnd - pad - w / 2, 0], [leftEnd + pad + w / 2, 0], [0, 20], [0, -20]];
      let at = null;
      for (const sp of spots) if (clear(sp[0], sp[1])) { at = sp; break; }
      if (!at) {
        // v1.5: none of those is clear (a long name on a small chip, DLATCH; RAM2 on a phone, where the text is
        // large against the body). Every row and half row of the body, nearest the middle first: the name goes into
        // the free stretch between the pin names its box meets there; first with the usual margin at the body's edge,
        // then a tight one. To a pin name it always keeps `pad`: with less DLATCH and its Q read as one word, 「DLATCHQ」.
        const [, y0, , y1] = g.box;
        // If even that is too narrow, the widest such stretch takes the name in smaller letters (at[2] = the
        // factor, never under 0.8: DLATCH on a phone is drawn at 0.9).
        const ys = [0];
        for (let d = 20; d <= y1 - 10; d += 20) ys.push(d, -d);
        let widest = null;
        search:
        for (const inset of [4, 2]) {
          for (const y of ys) {
            if (y - px / 2 < y0 + 2 || y + px / 2 > y1 - 2) continue;
            const meets = names.filter((r) => r[1] < y + px / 2 && r[3] > y - px / 2);
            const lo = Math.max.apply(null, [x0 + inset].concat(meets.filter((r) => r[0] < 0).map((r) => r[2] + pad)));
            const hi = Math.min.apply(null, [x1 - inset].concat(meets.filter((r) => r[2] > 0).map((r) => r[0] - pad)));
            if (hi - lo >= w) { at = [Math.min(Math.max(0, lo + w / 2), hi - w / 2), y]; break search; }
            if (inset === 2 && (!widest || hi - lo > widest[1] - widest[0])) widest = [lo, hi, y];
          }
        }
        if (!at && widest && (widest[1] - widest[0]) / w >= 0.8) at = [(widest[0] + widest[1]) / 2, widest[2], Math.floor(100 * (widest[1] - widest[0]) / w) / 100];
      }
      if (!at) at = spots[0];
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

    // v1.5: a clock input is a push button with a rising-edge arrow; down (and lit) while it is 1
    _drawClockIn(ctx, c) {
      const T = this.theme;
      const pv = this._pinVal(pk(c.id, 'P'));
      const name = c.name || c.id.slice(3);
      const on = !!(pv && pv.v === '1') || !!(this._held && this._held.name === name);
      const hov = this.hover && this.hover.kind === 'comp' && this.hover.id === c.id && !this.gesture;
      ctx.strokeStyle = on ? rgba(T.cyan, 0.8) : T.lead; ctx.lineWidth = this._lw(2);
      ctx.beginPath(); ctx.moveTo(26, 0); ctx.lineTo(60, 0); ctx.stroke();
      // the socket, then the cap: raised (a shadow edge below it) when up, sunk into the socket when down
      ctx.beginPath(); roundRectPath(ctx, -28, -17, 56, 34, 9);
      ctx.fillStyle = on ? rgba(T.cyan, 0.14) : T.fillDeep; ctx.fill();
      ctx.strokeStyle = rgba(T.text, 0.28); ctx.lineWidth = this._lw(1.2, 1); ctx.stroke();
      const dy = on ? 1.5 : -1.5;
      if (!on) {
        ctx.beginPath(); roundRectPath(ctx, -24, -13 + 1.5, 48, 26, 6);
        ctx.fillStyle = mix(T.muted, T.bg, 0.55); ctx.fill();
      }
      ctx.beginPath(); roundRectPath(ctx, -24, -13 + dy, 48, 26, 6);
      ctx.fillStyle = on ? mix(T.bg, T.cyan, 0.42) : mix(T.muted, T.bg, 0.72); ctx.fill();
      ctx.strokeStyle = on ? T.cyan : rgba(T.text, hov ? 0.9 : 0.6); ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
      // ↑ : the part acts on the way up
      const col = on ? T.cyanCore : T.text;
      ctx.strokeStyle = col; ctx.lineWidth = this._lw(2.2, 1.3); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-9, 7 + dy); ctx.lineTo(-9, -7 + dy);
      ctx.moveTo(-14, -2 + dy); ctx.lineTo(-9, -7.5 + dy); ctx.lineTo(-4, -2 + dy);
      ctx.stroke();
      this._text(ctx, on ? '1' : '0', 10, 0.5 + dy, 13, on ? T.cyanCore : T.muted, 'center', '800');
      this._text(ctx, name, -36, 0.5, 17, T.text, 'right', '700');
      // the keyboard's button: a ring while the canvas has the keyboard focus
      if (this._kbdFocus && HAS_DOM && document.activeElement === this.canvas && this._keyClock() === name) {
        ctx.strokeStyle = rgba(T.cyan, 0.85); ctx.lineWidth = this._lw(1.6, 1.2);
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); roundRectPath(ctx, -32, -21, 64, 42, 12); ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    _drawIn(ctx, c) {
      if (c.wide) { this._drawNumber(ctx, c); return; }
      if (this._clocks && this._clocks.size && this._clockOf(c.id)) { this._drawClockIn(ctx, c); return; }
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
      if (c.wide) { this._drawNumber(ctx, c); return; }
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
      } else if (v === 'X' && this._unk) {
        // v1.5: not known (after power-on): a quiet lamp with 「?」 in it
        ctx.fillStyle = mix(T.bg, T.warn, 0.14); ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fill();
        ctx.strokeStyle = rgba(T.warn, 0.85); ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
        this._text(ctx, '?', 0, 1, 22, T.warn, 'center', '800');
        this._text(ctx, name, 27, 0.5, 17, T.text, 'left', '700');
        return;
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
            ctx.fillStyle = this._an ? this._pinPaint(key) : v === '1' ? T.cyan : v === 'X' ? (this._unk ? T.warn : T.bad) : v === '0' ? mix(T.wire0, T.text, 0.35) : T.wireIdle;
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

    // true when the board is to be drawn with the dragged wire in place: its end is on a pin, and, on a big board, has
    // been there for a moment (until then only the wire itself is drawn: a drag across a full board passes many pins)
    _restsOnPin({ target }, t) {
      const id = target ? pk(target.comp, target.pin) : null;
      if (id !== this._restPin) { this._restPin = id; this._restSince = t; }
      if (!id) return false;
      if (this.wires.length <= BIG_BOARD || t - this._restSince >= SNAP_REST_MS) return true;
      clearTimeout(this._restTimer);
      this._restTimer = setTimeout(() => this.requestDraw(), SNAP_REST_MS);
      return false;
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

    // ------------------------------------------------------------------
    // v1.6: the analog levels (docs/CONTRACT.md §7, docs/DESIGN-v16-analog.md §5.4 and §5.6)
    // ------------------------------------------------------------------
    // the box of a part with its words, relative to it: what the tutorial rings, and what the UI keeps its cards off
    _wholeBox(c) {
      const b = this._boxOf(c), f = this._anPx(17, 10.5), join = (a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])];
      if (this.kindOf.get(c.id) !== 'fixed') {
        const p = this._plan().parts.find((q) => q.id === c.id);
        return p ? join(b, [p.x - c.x, p.y - c.y, p.x + p.w - c.x, p.y + p.h - c.y]) : b;
      }
      if (c.type === 'IN') { const w = this._anWidth('0.00 V', f) / 2; return join(b, [-w, -25 - f, w, 25 + f]); }
      if (c.type !== 'OUT') {
        const r = this._anPx(13, 9.5), w = (text) => this._anWidth(text, r);
        return join(b, c.type === 'GND' ? [-20, 4 - r / 2, 26 + w('GND'), 4 + r / 2] : [-120 - w('VDD'), -r / 2, 120 + w('5 V'), r / 2]);
      }
      const all = join(b, [-GAUGE_R, -GAUGE_R - 7 - f, this._numberX(c, '0.00 V', f) + this._anWidth('0.00 V', f) / 2, this._numberY(f) + f / 2]);
      if (!this._load.has(c.id)) return all;
      const l = this._loadBox(c);
      return join(all, [l.x - l.w / 2, 0, l.x + l.w / 2, l.y + l.h / 2 + 15]);
    }
    // the press boxes of the supplies and the gauges, as _bankHits()
    _analogHits() {
      const m = new Map();
      for (const c of this.comps) if (this.kindOf.get(c.id) === 'fixed' && AN_HIT[c.type]) m.set(c.id, AN_HIT[this._load.has(c.id) ? 'LOAD' : c.type]);
      return m;
    }
    // The part under a press, the one whose middle is nearest when two are: on a phone a resistor is 9 px wide, so a body
    // counts as at least 16 px to every side for a finger.
    _partAt(wx, wy, touch) {
      const least = (touch ? 16 : 2) / this.scale;
      let best = null, bd = Infinity;
      for (const c of this.comps) {
        const fixed = this._ioHit.get(c.id), b = fixed || geom(c.type).hit, mx = (b[0] + b[2]) / 2, my = (b[1] + b[3]) / 2;
        const hx = (b[2] - b[0]) / 2, hy = (b[3] - b[1]) / 2, grow = (h) => (touch ? Math.max(h, fixed ? h : least) : h + least);
        if (Math.abs(wx - c.x - mx) > grow(hx) || Math.abs(wy - c.y - my) > grow(hy)) continue;
        const d = Math.hypot(wx - c.x - mx, wy - c.y - my);
        if (d <= bd) { bd = d; best = c; }
      }
      return best;
    }
    // _hitTest() on an analog level. The words beside a part are the part (a finger goes for the value), the voltage of a net
    // is its wire. A press belongs to a part when it is nearer to its middle than to a pin (on a phone its pins stand 14 px
    // from the middle), and to its words unless it is right at a pin; while a two-tap wire waits for its other end, a pin
    // in reach always wins.
    _hitAnalog(sx, sy, w, touch, pin) {
      const m = (touch ? 3 : 0) / this.scale, on = (q) => w[0] >= q.x - m && w[0] <= q.x + q.w + m && w[1] >= q.y - m && w[1] <= q.y + q.h + m;
      const lay = this._plan(), near = this._partAt(w[0], w[1], touch), inside = !!near && this._insideBox(near, w[0], w[1]);
      const word = inside ? null : lay.parts.find(on), c = word ? this.compById.get(word.id) : near;
      if (pin) {
        let wins = !c || !!this.pending;
        if (!wins && word) {
          // The printed value selects the part. Only its touch padding yields to a nearby pin.
          const ink = w[0] >= word.x && w[0] <= word.x + word.w && w[1] >= word.y && w[1] <= word.y + word.h;
          wins = pin.d <= (ink ? 4 : touch ? 10 : 7);
        }
        else if (!wins) { const b = this._boxOf(c), q = this.worldToScreen(c.x + (b[0] + b[2]) / 2, c.y + (b[1] + b[3]) / 2); wins = pin.d < Math.hypot(q[0] - sx, q[1] - sy) && (touch || pin.d <= PIN_HIT_PX * 0.55 || !inside); }
        if (wins) return { kind: 'pin', pin: { comp: pin.comp, pin: pin.pin } };
      }
      if (c) {
        const end = this.pending ? this._wireEnd(c) : this._proxyPin(c);
        return end ? { kind: 'pin', pin: end, proxy: true } : { kind: 'comp', id: c.id };
      }
      const n = this._av && this._av.live ? lay.nets.find(on) : null, hit = n ? { kind: 'wire', id: n.on } : this._wireAt(w, (touch ? 14 : 8) / this.scale) || { kind: 'empty' };
      if (hit.kind !== 'empty') return hit;
      // nothing there: a press between a part and its words is that part
      let best = null, bd = Infinity;
      for (const p of lay.parts) {
        const q = this.compById.get(p.id), b = this._wholeBox(q), x = w[0] - q.x, y = w[1] - q.y, d = Math.hypot(x - (b[0] + b[2]) / 2, y - (b[1] + b[3]) / 2);
        if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && d < bd) { bd = d; best = q; }
      }
      return best ? { kind: 'comp', id: best.id } : hit;
    }

    // ---------- what setSimResult() was given, ready to draw ----------
    // this._av = { live, volts, parts, flow, share, short }
    //   live   the board has volts. Without them (nothing could be computed) it is drawn dead
    //   flow   Map(wire id | output id -> units/s of its dots, + from end a to end b): an output id is the lead of its load
    //   share  Map(part id | output id -> 0 … 1 of the board's watts): an output id is its load
    //   short  Set of the pins of a net that two supplies share
    _takeVolts(sim) {
      const live = !!(sim && sim.ok !== false && sim.volts);
      const av = this._av = { live, volts: live ? sim.volts : {}, parts: (live && sim.parts) || {}, flow: new Map(), share: new Map(), short: new Set() };
      // where it sparks. A load is no part of the board: when it burns, it sparks at its output
      this._shortKeys = ((sim && sim.short) || []).filter((k) => this._pinPosByKey(k));
      if (sim && sim.burnt && !this._shortKeys.length) this._shortKeys = this.comps.filter((c) => c.type === 'OUT').map((c) => pk(c.id, 'P'));
      if (!live) { this._shortKeys.forEach((k) => av.short.add(k)); return; }
      const amps = sim.wires || {}, into = new Map(), watts = new Map();
      for (const w of this.wires) {
        const i = amps[w.id];
        if (!i) continue;
        if (Math.abs(i) >= FLOW_MIN) av.flow.set(w.id, Math.sign(i) * flowSpeed(Math.abs(i)));
        for (const [end, sign] of [[w.a, -1], [w.b, 1]]) if (this._load.has(end.comp)) into.set(end.comp, (into.get(end.comp) || 0) + sign * i);
      }
      for (const id in av.parts) if (this.compById.has(id)) watts.set(id, av.parts[id].p);
      into.forEach((i, id) => {
        watts.set(id, i * av.volts[pk(id, 'P')]);
        if (Math.abs(i) >= FLOW_MIN) av.flow.set(id, Math.sign(i) * flowSpeed(Math.abs(i)));
      });
      let all = 0;
      watts.forEach((p) => { if (p > 0) all += p; });
      all = Math.max(all, sim.power || 0, WATT_MIN);
      watts.forEach((p, id) => { if (p / all > 0.004) av.share.set(id, Math.min(1, p / all)); });
    }
    // the voltage of a pin: a number, null (it floats), undefined (the board has no volts)
    _volt(key) { const av = this._av; return av && av.live ? av.volts[key] : undefined; }
    _pinPaint(key) {
      const v = this._volt(key);
      if (this._av && this._av.short.has(key)) return this.theme.bad;
      return typeof v === 'number' ? voltPaint(this.theme, v).core : this.theme.wireIdle;
    }
    // the dots go on by the speed of their wire; when the speed changes they go on from where they are
    _stepFlow(sec) {
      if (!this._av || this.reducedMotion) return;
      const gap = this._flowGap();
      this._av.flow.forEach((speed, id) => {
        const d = ((this._phase.get(id) || 0) + speed * sec) % gap;
        this._phase.set(id, d < 0 ? d + gap : d);
      });
    }
    _flowGap() { return Math.max(26, 15 / this.scale); }     // units from dot to dot: as on the other levels, on a phone 15 px

    // ---------- where the words stand ----------
    // world-unit size of a text: `size`, but at least `minPx` CSS px on the screen, and never over 30 units
    _anPx(size, minPx) { return Math.min(30, Math.max(size, minPx / this.scale)); }
    _anFont(px, weight, ui) { return (weight || '700') + ' ' + px.toFixed(2) + 'px ' + (ui ? this.theme.fontUi : this.theme.fontMono); }
    _anText(ctx, str, x, y, px, color, align, weight, ui) {
      ctx.font = this._anFont(px, weight, ui); ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
      ctx.fillStyle = color; ctx.fillText(str, x, y);
    }
    _anWidth(str, px, weight, ui) { this.ctx.font = this._anFont(px, weight, ui); return this.ctx.measureText(str).width; }
    _planKey() {
      let h = 17;
      const num = (n) => { h = Math.imul(h ^ (n | 0), 16777619); };
      const str = (s) => { for (let i = 0; i < s.length; i++) num(s.charCodeAt(i)); num(1); };
      num(this.scale * 1e4);
      for (const c of this.comps) { str(c.id); str(c.type); num(c.x); num(c.y); }
      for (const w of this.wires) { str(w.id); str(w.a.comp); str(w.a.pin); str(w.b.comp); str(w.b.pin); }
      return h;
    }
    // The places of all words that are not part of a symbol: the id and the value of every part, and the voltage of every
    // net that has no supply, gauge or rail (they show theirs). Worked out again when a part, a wire or the zoom changed,
    // not while only the volts or a value change: the words keep still under a scan bar.
    // -> { key, curves: [the curve of this.wires[i]], parts: [{ id, x, y, w, h, side, over, letters: [{ n, x, y, r, al }] }], nets: [{ wire, on, pins, x, y, w, h }] }
    //    (x, y, w, h: the box; side 'r' | 'l' | 'a' | 'b' of the part; over: a wire runs behind it; letters: those of its pins, r: the box)
    _plan() {
      const key = this._planKey(), old = this._lay;
      if (old && old.key === key) return old;
      const lay = this._lay = { key, curves: this.wires.map((w) => this._curveFor(w.a, w.b)), parts: [], nets: [] };
      const at = (c, b, m) => [c.x + b[0] - m, c.y + b[1] - m, c.x + b[2] + m, c.y + b[3] + m];
      const meet = (a, b) => Math.max(0, Math.min(a[2], b[2]) - Math.max(a[0], b[0])) * Math.max(0, Math.min(a[3], b[3]) - Math.max(a[1], b[1]));
      const solid = [], pins = [], words = [];
      for (const c of this.comps) {
        const fixed = this.kindOf.get(c.id) === 'fixed', g = geom(c.type);
        solid.push([at(c, fixed ? this._keepOf(c) : g.box, 2), c]);
        for (const n of g.pinList) { const p = g.pins[n]; pins.push([c.x + p[0] - 9, c.y + p[1] - 9, c.x + p[0] + 9, c.y + p[1] + 9]); }
      }
      const wires = lay.curves.map((cv) => {
        if (!cv) return null;
        const b = [Infinity, Infinity, -Infinity, -Infinity];
        for (const [x, y] of cv.pts) { b[0] = Math.min(b[0], x); b[1] = Math.min(b[1], y); b[2] = Math.max(b[2], x); b[3] = Math.max(b[3], y); }
        return b;
      });
      const crossed = (r, k) => {
        const b = wires[k], p = lay.curves[k] && lay.curves[k].pts;
        if (!b || rectGap(r, b) > 0) return 0;
        let n = 0;
        for (let i = 1; i < p.length && n < 3; i++) if (segHitsRect(p[i - 1][0], p[i - 1][1], p[i][0], p[i][1], r)) n++;
        return n;
      };
      // how bad a place is: on a part, a pin, another word or the edge of the board, across a wire
      const badness = (r, own, wire) => {
        let bad = r[0] < 4 || r[1] < 4 || r[2] > BOARD_W - 4 || r[3] > BOARD_H - 4 ? 150 : 0;
        for (const [q, c] of solid) if (c !== own) { const m = meet(r, q); if (m) bad += 120 + m * 0.05; }
        for (const q of pins) if (meet(r, q)) bad += 60;
        for (const q of words) { const m = meet(r, q); if (m) bad += 140 + m * 0.05; }
        for (let k = 0; k < wires.length; k++) if (k !== wire) bad += 14 * crossed(r, k);
        return bad;
      };
      const best = (spots, w, h, own, was) => {
        let pick = null, low = Infinity;
        spots.forEach((s, k) => {
          const r = [s[0], s[1], s[0] + w, s[1] + h], b = badness(r, own, s[3]) + s[2] - (k === was ? 6 : 0);
          if (b < low) { low = b; pick = { k, x: s[0], y: s[1], w, h, side: s[4], wire: s[3] }; }
        });
        words.push([pick.x - 3, pick.y - 3, pick.x + w + 3, pick.y + h + 3]);
        return pick;
      };
      // --- the id over the value, beside a standing part, above or below a lying one
      const fId = this._anPx(14, 9), fVal = this._anPx(16, 10.5), fPin = this._anPx(9.5, 8), gap = 10, was = new Map(old ? old.parts.map((p) => [p.id, p.k]) : []);
      for (const c of this.comps) {
        if (this.kindOf.get(c.id) === 'fixed') continue;
        const g = geom(c.type), b = g.box, has = c.value != null;
        const w = Math.max(this._anWidth(c.id, fId, '600'), has ? this._widest(c, fVal) : 0), h = fId * 1.08 + (has ? fVal * 1.1 : 0);
        const X = (x) => c.x + x, Y = (y) => c.y + y, r = X(b[2] + gap), l = X(b[0] - gap) - w, up = Y(b[1] - gap + 3) - h, dn = Y(b[3] + gap - 3), mid = Y(-h / 2);
        const lies = g.pinList.every((n) => !g.pins[n][3]);         // every pin points sideways
        const gate = g.pinList.some((n) => g.pins[n][2] < 0);       // … or one of them: nothing in front of a gate
        const spots = lies ? [[X(-w / 2), up, 0, -1, 'a'], [X(-w / 2), dn, 3, -1, 'b'], [X(b[0]), up, 5, -1, 'a'], [X(b[2]) - w, up, 6, -1, 'a'], [X(b[0]), dn, 8, -1, 'b'], [X(b[2]) - w, dn, 9, -1, 'b']]
          : [[r, mid, 0, -1, 'r'], [l, gate ? Y(-10 - fPin) - h : mid, 4, -1, 'l'], [r, mid - 22, 6, -1, 'r'], [r, mid + 22, 7, -1, 'r'], [l, gate ? Y(13) : mid - 22, 9, -1, 'l'], [l, gate ? Y(20) : mid + 22, 10, -1, 'l']];
        const p = best(spots, w, h, c, was.get(c.id));
        p.id = c.id;
        p.over = lay.curves.some((cv, k) => crossed([p.x, p.y, p.x + w, p.y + h], k) > 0);
        lay.parts.push(p);
      }
      // --- the letters of its pins, beside the leads: on the side away from the words, or on the other one when a wire runs there
      const rPin = this._lw(3.6, 2.6), names = [];
      for (const p of lay.parts) {
        const c = this.compById.get(p.id), L = PIN_LETTERS[c.type] || {};
        p.letters = Object.keys(L).map((n) => {
          const [px, py, way] = L[n], first = way === 'x' ? (p.side === 'l' ? 1 : -1) : way === 'g' || p.side === 'b' ? -1 : 1, w = this._anWidth(n, fPin, '600');
          let pick = null, low = Infinity;
          for (const s of [first, -first]) {
            const x = c.x + px + (way === 'x' ? s * Math.max(7, rPin + 3) : 0), y = c.y + py + (way === 'x' ? 0 : s * (Math.max(5, rPin) + fPin / 2));
            const x0 = way !== 'x' ? x - w / 2 : s > 0 ? x : x - w, r = [x0 - 2, y - fPin / 2 - 1, x0 + w + 2, y + fPin / 2 + 1], b = badness(r, c, -1);
            if (b < low) { low = b; pick = { n, x, y, r, al: way !== 'x' ? 'center' : s > 0 ? 'left' : 'right' }; }
          }
          names.push(pick.r);
          return pick;
        });
      }
      words.push(...names);
      // --- one voltage for every net without a supply, a gauge or a rail, on its longest wire
      const up = new Map(), top = (k) => { while (up.get(k) !== k) k = up.get(k); return k; }, nets = new Map();
      this.wires.forEach((w, i) => {
        if (!lay.curves[i]) return;
        const a = pk(w.a.comp, w.a.pin), b = pk(w.b.comp, w.b.pin);
        if (!up.has(a)) up.set(a, a);
        if (!up.has(b)) up.set(b, b);
        up.set(top(a), top(b));
      });
      up.forEach((_, k) => { const n = top(k); if (!nets.has(n)) nets.set(n, { pins: [], wires: [], named: false }); nets.get(n).pins.push(k); if (this.kindOf.get(splitKey(k)[0]) === 'fixed') nets.get(n).named = true; });
      this.wires.forEach((w, i) => { if (lay.curves[i]) nets.get(top(pk(w.a.comp, w.a.pin))).wires.push(i); });
      const fNet = this._anPx(15, 10), nw = this._anWidth('0.00 V', fNet) + fNet * 0.9, nh = fNet * 1.42, wasNet = new Map(old ? old.nets.map((n) => [n.wire, n.k]) : []);
      const list = Array.from(nets.values()).filter((n) => !n.named), len = (i) => lay.curves[i].len;
      list.forEach((n) => n.wires.sort((a, b) => len(b) - len(a)));
      list.sort((a, b) => len(a.wires[0]) - len(b.wires[0]));          // a short wire has fewer places: it chooses first
      for (const n of list) {
        const spots = [];
        n.wires.slice(0, 3).forEach((i, k) => {
          const cv = lay.curves[i], more = k * 45;
          for (const t of [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82]) { const p = cv.at(cv.len * t); spots.push([p[0] - nw / 2, p[1] - nh / 2, more + Math.abs(t - 0.5) * 24, i]); }
          for (const t of [0.5, 0.3, 0.7]) {                           // beside it, close or a little farther away
            const p = cv.at(cv.len * t), q0 = cv.at(cv.len * t - 2), q1 = cv.at(cv.len * t + 2), dx = q1[0] - q0[0], dy = q1[1] - q0[1], d = Math.hypot(dx, dy) || 1;
            const nx = -dy / d, ny = dx / d, near = Math.abs(nx) * nw / 2 + Math.abs(ny) * nh / 2 + 9;
            // At phone scale the voltage label may be wider than a short wire. Clear
            // both parts by giving the label room to sit above their bodies.
            for (const off of [near, -near, near + 16, -near - 16, near + 28, -near - 28]) spots.push([p[0] + nx * off - nw / 2, p[1] + ny * off - nh / 2, more + 30 + Math.abs(off) - near + Math.abs(t - 0.5) * 24, i]);
          }
        });
        const p = best(spots, nw, nh, null, wasNet.get(this.wires[n.wires[0]].id));
        p.pins = n.pins; p.on = this.wires[p.wire].id; p.wire = this.wires[n.wires[0]].id;
        lay.nets.push(p);
      }
      return lay;
    }
    // the width of the widest value this kind of part can have here: its words keep their place while a slider moves
    _widest(c, px) {
      const A = SPICE.analog, list = A && this.level ? A.steps(this.level, c.type) : null;
      const key = c.type + px.toFixed(2);
      let w = this._valueW.get(key);
      if (w === undefined) { w = Math.max.apply(null, (list || []).map((v) => this._anWidth(A.card(v), px)).concat(0)); this._valueW.set(key, w); }
      return Math.max(w, this._anWidth(this._cardOf(c.value), px));
    }
    _cardOf(v) {
      const all = (this._cards = this._cards || new Map());
      if (!all.has(v)) all.set(v, SPICE.analog ? SPICE.analog.card(v) : String(v));
      return all.get(v);
    }

    // ---------- drawing ----------
    // watts: a warm glow behind a part, by its share of what the whole board uses (a load: behind its box)
    _drawWatts(ctx) {
      if (!this._av || !this._av.share.size) return;
      const T = this.theme;
      this._av.share.forEach((share, id) => {
        const c = this.compById.get(id);
        if (!c) return;
        const load = c.type === 'OUT', k = Math.sqrt(share), R = 34 + 34 * k, x = c.x + (load ? 6 : 0), y = c.y + (load ? this._loadBox(c).y : 0);
        const g = ctx.createRadialGradient(x, y, 0, x, y, R), hue = mix(T.amber, T.bad, 0.38 * k);
        g.addColorStop(0, rgba(hue, 0.62 * k)); g.addColorStop(0.42, rgba(hue, 0.32 * k)); g.addColorStop(1, rgba(hue, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R, 0, TAU); ctx.fill();
      });
    }
    // the dots of a current: a dark ring keeps them apart from a wire as bright as they are
    _beads(ctx, each) {
      const T = this.theme, ring = new Path2D(), halo = new Path2D(), core = new Path2D();
      const rh = this._lw(4.6, 2.8), rr = this._lw(3.2, 2.1), rc = this._lw(2, 1.35);
      each((p) => {
        halo.moveTo(p[0] + rh, p[1]); halo.arc(p[0], p[1], rh, 0, TAU);
        ring.moveTo(p[0] + rr, p[1]); ring.arc(p[0], p[1], rr, 0, TAU);
        core.moveTo(p[0] + rc, p[1]); core.arc(p[0], p[1], rc, 0, TAU);
      });
      ctx.fillStyle = rgba(T.cyan, 0.3); ctx.fill(halo);
      ctx.fillStyle = rgba(T.bg, 0.85); ctx.fill(ring);
      ctx.fillStyle = mix(T.cyan, '#ffffff', 0.8); ctx.fill(core);
    }
    _drawWiresA(ctx, t, plan, drag) {
      const T = this.theme, av = this._av, lay = this._plan();
      const sel = this.selection && this.selection.kind === 'wire' ? this.selection.id : null;
      const hov = this.hover && this.hover.kind === 'wire' && !this.gesture ? this.hover.id : null;
      const items = [];
      this.wires.forEach((w, i) => {
        const cv = lay.curves[i];
        if (!cv) return;
        const a = pk(w.a.comp, w.a.pin), b = pk(w.b.comp, w.b.pin), va = this._volt(a), v = va === undefined ? this._volt(b) : va;
        const short = !!av && av.short.has(a) && av.short.has(b);
        items.push({ w, i, cv, v, short, z: short ? 99 : v == null ? -99 : v });
      });
      items.sort((a, b) => a.z - b.z);            // the higher voltage lies on top
      const stroke = (style, w, min, cv) => { ctx.strokeStyle = style; ctx.lineWidth = this._lw(w, min); this._strokeCurve(ctx, cv); };
      for (const it of items) {
        const { w, i, cv, v, short } = it;
        if (w.id === sel) stroke(rgba(T.magenta, 0.4), 11, 1, cv);
        else if (w.id === hov) stroke(rgba(T.text, 0.12), 10, 1, cv);
        if (short) {
          const fl = this.reducedMotion ? 0.8 : 0.35 + 0.65 * hash2(i, Math.floor(t / 70));
          stroke(rgba(T.bad, 0.16 * fl), 12, 1, cv); stroke(rgba(T.bad, 0.55 + 0.45 * fl), 2.5, 1.2, cv);
        } else if (v === null) {
          ctx.setLineDash([this._lw(7, 4), this._lw(6, 4.5)]); stroke(rgba(T.muted, 0.6), 2, 1.1, cv); ctx.setLineDash([]);
        } else if (v === undefined) stroke(rgba(T.wireIdle, this._av ? 0.55 : 1), 2.3, 1.2, cv);
        else {
          const p = voltPaint(T, v);
          if (p.glows) { stroke(p.outer, 12, 1, cv); stroke(p.inner, 5.5, 1, cv); }
          stroke(p.core, 2.4, 1.3, cv);
        }
        it.color = ctx.strokeStyle; it.width = ctx.lineWidth;
      }
      this._animWires = !!av && av.flow.size > 0;
      if (this._animWires && !this.reducedMotion) {
        const gap = this._flowGap();
        this._beads(ctx, (dot) => {
          for (const { w, cv } of items) if (av.flow.has(w.id) && cv.len > 4) for (let d = this._phase.get(w.id) || 0; d < cv.len; d += gap) dot(cv.at(d));
        });
      }
      if (drag && plan) this._drawPreviewWire(ctx, t, drag, plan);
      // the bridges and the joints of the routed wires, in the colour of their net
      for (const it of items) {
        if (it.cv.jumps.length) this._drawBridges(ctx, it.cv, it.color, it.width);
        for (const [x, y] of it.cv.dots) { ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(x, y, this._lw(3.6, 2.2), 0, TAU); ctx.fill(); }
      }
    }

    _drawCompA(ctx, c, g, t) {
      const T = this.theme, type = g.drawAs;
      if (type === 'IN') return this._drawSupply(ctx, c);
      if (type === 'OUT') return this._drawGauge(ctx, c, t);
      if (type === 'VDD' || type === 'GND') return this._drawRail(ctx, c);
      const live = this._av && this._av.parts[c.id], on = live ? conducts(live.i) : 0;
      const volt = (pin) => this._volt(pk(c.id, pin)), net = (pin) => { const v = volt(pin); return typeof v === 'number' ? voltPaint(T, v).core : T.lead; };
      // a line through the points x, y, x, y, …
      const line = (style, w, min, ...p) => {
        ctx.strokeStyle = style; ctx.lineWidth = this._lw(w, min); ctx.beginPath(); ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        ctx.stroke();
      };
      const body = (...p) => {
        ctx.beginPath(); ctx.moveTo(p[0], p[1]);
        for (let i = 2; i < p.length; i += 2) ctx.lineTo(p[i], p[i + 1]);
        ctx.closePath(); ctx.fillStyle = T.fill; ctx.fill();
        if (on) { ctx.fillStyle = rgba(T.cyan, 0.5 * on); ctx.fill(); }
        ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2.2, 1.3); ctx.stroke();
      };
      switch (type) {
        case 'R': {
          const v1 = volt('1'), v2 = volt('2'), z = [];
          line(net('1'), 2.2, 1.3, 0, -40, 0, -22); line(net('2'), 2.2, 1.3, 0, 22, 0, 40);
          for (let i = 0; i <= 8; i++) z.push(i === 0 || i === 8 ? 0 : i % 2 ? 9 : -9, -22 + i * 5.5);
          line(typeof v1 === 'number' && typeof v2 === 'number' ? voltStops(ctx.createLinearGradient(0, -22, 0, 22), T, v1, v2) : T.ink, 2.4, 1.4, ...z);
          break;
        }
        case 'C': {
          const v = live ? Math.min(1, Math.abs(live.v) / 5) : 0;
          if (v) { ctx.fillStyle = rgba(T.cyan, 0.3 * v); ctx.fillRect(-13, -5, 26, 10); }     // what it holds
          line(net('1'), 2.2, 1.3, 0, -40, 0, -6); line(net('2'), 2.2, 1.3, 0, 6, 0, 40);
          line(typeof volt('1') === 'number' ? net('1') : T.ink, 3.4, 1.8, -15, -6, 15, -6); line(typeof volt('2') === 'number' ? net('2') : T.ink, 3.4, 1.8, -15, 6, 15, 6);
          break;
        }
        case 'D': case 'DZ':
          ctx.save();
          if (type === 'DZ') ctx.rotate(-Math.PI / 2);                        // it stands: A below, K above
          line(net('A'), 2.2, 1.3, -40, 0, -12, 0); line(net('K'), 2.2, 1.3, 12, 0, 40, 0);
          body(-12, -13, 12, 0, -12, 13);
          if (type === 'DZ') line(T.ink, 2.8, 1.5, 6, -18, 12, -13, 12, 13, 18, 18); else line(T.ink, 2.8, 1.5, 12, -14, 12, 14);
          ctx.restore();
          break;
        case 'NPN':
          ctx.beginPath(); ctx.arc(4, 0, 26, 0, TAU); ctx.fillStyle = T.fill; ctx.fill();
          ctx.strokeStyle = rgba(T.text, 0.3); ctx.lineWidth = this._lw(1.4, 0.9); ctx.stroke();
          line(net('B'), 2.2, 1.3, -40, 0, -8, 0);
          line(net('C'), 2.2, 1.3, 20, -40, 20, -19, -8, -7); line(net('E'), 2.2, 1.3, -8, 7, 20, 19, 20, 40);
          ctx.fillStyle = typeof volt('E') === 'number' ? mix(net('E'), T.text, 0.55) : T.ink;      // the arrow points the way of the current
          ctx.beginPath(); ctx.moveTo(17.5, 18); ctx.lineTo(6, 18.2); ctx.lineTo(9.8, 9.6); ctx.closePath(); ctx.fill();
          this._channel(ctx, -8, 16, on, 4);
          break;
        case 'INV':
          line(net('A'), 2.2, 1.3, -60, 0, -26, 0); line(net('Y'), 2.2, 1.3, 30, 0, 60, 0);
          body(-26, -24, 20, 0, -26, 24);
          ctx.beginPath(); ctx.arc(25, 0, 5, 0, TAU); ctx.fillStyle = T.fill; ctx.fill(); ctx.stroke();
          if (12 * this.scale >= 8) this._anText(ctx, 'INV', -12.5, 0.5, 12, T.text, 'center', '700');   // smaller it is only a blur
          break;
        case 'NMOS': case 'PMOS': {
          const p = type === 'PMOS', up = p ? 'S' : 'D', down = p ? 'D' : 'S', src = p ? -16 : 16;
          line(net('G'), 2.2, 1.3, -40, 0, p ? -25 : -14, 0);
          line(net(up), 2.2, 1.3, -6, -16, 20, -16, 20, -40); line(net(down), 2.2, 1.3, -6, 16, 20, 16, 20, 40);
          line(net('S'), 1.8, 1.1, -6, 0, 20, 0, 20, src);
          ctx.fillStyle = T.ink; ctx.beginPath();
          if (p) { ctx.moveTo(12, 0); ctx.lineTo(3, -4.5); ctx.lineTo(3, 4.5); } else { ctx.moveTo(-4, 0); ctx.lineTo(5, -4.5); ctx.lineTo(5, 4.5); }
          ctx.closePath(); ctx.fill();
          line(typeof volt('G') === 'number' ? net('G') : T.ink, 2.8, 1.5, -14, -18, -14, 18);
          if (p) { ctx.beginPath(); ctx.arc(-20, 0, 5, 0, TAU); ctx.fillStyle = T.fill; ctx.fill(); ctx.strokeStyle = T.ink; ctx.lineWidth = this._lw(2, 1.2); ctx.stroke(); }
          this._channel(ctx, -6, 22, on, 3.2, true);
          break;
        }
        default: this._drawGate(ctx, c); break;        // no such part on an analog level
      }
    }
    // the bar a transistor's current goes through: lit as far as it conducts; the channel of a MOS has gaps when it does not
    _channel(ctx, x, h, on, w, gaps) {
      const T = this.theme;
      const bar = (style, width, min) => { ctx.strokeStyle = style; ctx.lineWidth = this._lw(width, min); ctx.beginPath(); ctx.moveTo(x, -h); ctx.lineTo(x, h); ctx.stroke(); };
      if (gaps) {
        ctx.strokeStyle = rgba(T.text, 0.55); ctx.lineWidth = this._lw(w, 1.5); ctx.beginPath();
        for (const [a, b] of [[-h, -h / 2], [-h / 4.4, h / 4.4], [h / 2, h]]) { ctx.moveTo(x, a); ctx.lineTo(x, b); }
        ctx.stroke();
      } else bar(T.ink, w, 1.8);
      if (on > 0) { bar(rgba(T.cyan, 0.3 * on), 10, 1); bar(rgba(T.cyan, 0.25 + 0.75 * on), w, 1.8); }
    }

    // ---------- supplies, rails, gauges ----------
    // what a supply gives now (V), also while the board is dead: the scan bar still says it
    _supplyNow(c) {
      const name = c.name || c.id.slice(3), p = this.sim && this.sim.place && this.sim.place.inputs, v = this._volt(pk(c.id, 'P'));
      if (p && isFinite(p[name])) return p[name];
      if (typeof v === 'number') return v;
      const s = this.level && this.level.sources && this.level.sources[name];
      return s && isFinite(s.dc) ? s.dc : null;
    }
    // … in words: as at the scan bar for the one it moves
    _supplySays(c) {
      const s = this._supply.get(c.id), v = this._supplyNow(c), A = SPICE.analog;
      if (v == null) return '';
      if (s && s.swept && A && this.sim && this.sim.place) return A.place(this.level, this.sim.place.x).value;
      return s && s.kind === 'battery' && A ? A.show(v, 'V') : sayVolts(v);
    }
    // the largest voltage it gives on this level
    _supplyTop(c) {
      const L = this.level || {}, s = (L.sources || {})[c.name || c.id.slice(3)] || {}, a = L.analysis || {}, sup = this._supply.get(c.id);
      if (sup && sup.swept) return Math.max(Math.abs(a.from), Math.abs(a.to)) || 1;
      return Math.max.apply(null, (s.pulse ? s.pulse.slice(0, 2) : s.sin ? [Math.abs(s.sin[0]) + Math.abs(s.sin[1])] : [s.dc || 1]).map(Math.abs)) || 1;
    }
    // an amber arrow through a symbol, as a schematic marks a part that can be turned: its value is the one the scan bar moves
    _sweptArrow(ctx, x0, y0, x1, y1, dim) {
      const T = this.theme, col = dim ? mix(T.amber, T.bg, 0.55) : T.amber, d = Math.hypot(x1 - x0, y1 - y0), ux = (x1 - x0) / d, uy = (y1 - y0) / d, h = this._lw(9.5, 5.5);
      const shaft = () => { ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1 - ux * h * 0.7, y1 - uy * h * 0.7); ctx.stroke(); };
      ctx.strokeStyle = T.bg; ctx.lineWidth = this._lw(6.5, 3.6); shaft();
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = this._lw(2.4, 1.5); shaft();
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x1 - ux * h - uy * h * 0.45, y1 - uy * h + ux * h * 0.45); ctx.lineTo(x1 - ux * h + uy * h * 0.45, y1 - uy * h - ux * h * 0.45); ctx.closePath(); ctx.fill();
    }
    _drawSupply(ctx, c) {
      const T = this.theme, s = this._supply.get(c.id) || { kind: 'battery' }, v = this._volt(pk(c.id, 'P')), live = typeof v === 'number';
      const hov = this.hover && this.hover.kind === 'comp' && this.hover.id === c.id && !this.gesture;
      const p = live ? voltPaint(T, v) : null, short = this._av && this._av.short.has(pk(c.id, 'P')), col = short ? T.bad : live ? p.core : T.lead;
      ctx.strokeStyle = col; ctx.lineWidth = this._lw(2.4, 1.3);
      ctx.beginPath(); ctx.moveTo(28, 0); ctx.lineTo(60, 0); ctx.stroke();
      const shape = (m) => {
        ctx.beginPath();
        if (s.kind === 'battery') { roundRectPath(ctx, -30 - m, -16 - m, 54 + 2 * m, 32 + 2 * m, 6 + m); if (!m) roundRectPath(ctx, 24, -7, 6, 14, 2); }
        else roundRectPath(ctx, -30 - m, -16 - m, 60 + 2 * m, 32 + 2 * m, 16 + m);
      };
      if (live && p.glows) { shape(5); ctx.fillStyle = p.outer; ctx.fill(); }
      shape(0); ctx.fillStyle = T.fillDeep; ctx.fill();
      const edge = hov ? T.ink : live && v > 0.5 ? col : rgba(T.text, 0.5);
      if (s.kind === 'battery') {
        const now = this._supplyNow(c), k = now == null ? 0 : clamp(Math.abs(now) / this._supplyTop(c), 0, 1);
        if (k > 0) {                                             // how much of its voltage it still has
          const g = ctx.createLinearGradient(0, -12, 0, 12), hue = live ? col : T.muted;
          g.addColorStop(0, mix(T.bg, hue, live ? 1 : 0.4)); g.addColorStop(0.5, mix(T.bg, hue, live ? 0.74 : 0.3)); g.addColorStop(1, mix(T.bg, hue, live ? 0.5 : 0.2));
          ctx.fillStyle = g; ctx.beginPath(); roundRectPath(ctx, -26, -12, 46 * k, 24, 3); ctx.fill();
        }
        // + and −
        const sign = (x, on, plus) => {
          ctx.strokeStyle = on ? T.bg : T.ink; ctx.lineWidth = this._lw(2.4, 1.4); ctx.beginPath();
          ctx.moveTo(x - 5, 0); ctx.lineTo(x + 5, 0); if (plus) { ctx.moveTo(x, -5); ctx.lineTo(x, 5); }
          ctx.stroke();
        };
        if (!s.swept) { sign(11, k > 0.92 && v > 2, true); sign(-17, k > 0.35 && v > 2, false); }
      } else {
        ctx.strokeStyle = live ? mix(col, T.text, 0.4) : T.ink; ctx.lineWidth = this._lw(2.4, 1.4); ctx.beginPath();
        if (s.kind === 'step') { ctx.moveTo(-17, 7); ctx.lineTo(-3, 7); ctx.lineTo(-3, -7); ctx.lineTo(17, -7); }
        else { ctx.moveTo(-18, 0); ctx.bezierCurveTo(-12, -14, -6, -14, 0, 0); ctx.bezierCurveTo(6, 14, 12, 14, 18, 0); }
        ctx.stroke();
      }
      shape(0); ctx.strokeStyle = short ? T.bad : edge; ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
      if (s.swept) this._sweptArrow(ctx, -23, 23, 25, -25);
      const f = this._anPx(17, 10.5), y = 16 + 9 + f / 2, says = this._supplySays(c);
      this._anText(ctx, c.name || c.id, 0, -y, f, T.text, 'center');
      if (says) this._anText(ctx, says, 0, y, f, !this._av || !this._av.live ? T.muted : s.swept ? T.amber : T.text, 'center');
    }
    _drawRail(ctx, c) {
      const T = this.theme, key = pk(c.id, 'P'), v = this._volt(key), short = this._av && this._av.short.has(key), live = typeof v === 'number';
      const col = short ? T.bad : live ? voltPaint(T, v).core : T.lead, f = this._anPx(13, 9.5);
      ctx.strokeStyle = col; ctx.lineWidth = this._lw(2.4, 1.3); ctx.beginPath();
      if (c.type === 'GND') {
        ctx.moveTo(0, -24); ctx.lineTo(0, -3); ctx.stroke();
        ctx.strokeStyle = short ? T.bad : T.ink;
        for (const [x, y, w] of [[18, -3, 3], [11.5, 4, 2.6], [5.5, 11, 2.2]]) { ctx.lineWidth = this._lw(w, 1.3); ctx.beginPath(); ctx.moveTo(-x, y); ctx.lineTo(x, y); ctx.stroke(); }
        this._anText(ctx, 'GND', 26, 4, f, T.label, 'left');
        return;
      }
      ctx.moveTo(0, 6); ctx.lineTo(0, 24); ctx.stroke();
      const hue = short ? T.bad : T.cyan;
      if (live || short) { ctx.fillStyle = rgba(hue, 0.1); ctx.beginPath(); roundRectPath(ctx, -118, -12, 236, 24, 10); ctx.fill(); }
      ctx.beginPath(); roundRectPath(ctx, -110, -6, 220, 12, 4);
      const g = ctx.createLinearGradient(0, -6, 0, 6);
      g.addColorStop(0, mix(T.bg, hue, live ? 0.6 : 0.3)); g.addColorStop(1, mix(T.bg, hue, live ? 0.3 : 0.12));
      ctx.fillStyle = g; ctx.fill();
      ctx.strokeStyle = rgba(hue, live || short ? 0.9 : 0.4); ctx.lineWidth = this._lw(1.6, 1); ctx.stroke();
      this._anText(ctx, 'VDD', -120, 0.5, f, T.text, 'right');
      this._anText(ctx, '5 V', 120, 0.5, f, T.label, 'left');
    }

    // the numbers of a gauge: { v: V | null (it floats) | undefined (dead board), lo, hi: its scale, band: [lo, hi] | null, inside, text }
    _gaugeOf(c) {
      const name = c.name || c.id.slice(4), plot = (this.level && this.level.plot) || {}, sim = this.sim;
      let v = this._volt(pk(c.id, 'P'));
      if (this._av && this._av.live && sim.outputs && name in sim.outputs) v = sim.outputs[name];
      const band = (sim && sim.expected && sim.expected[name]) || null, num = typeof v === 'number';
      return { name, v, lo: isFinite(plot.min) ? plot.min : 0, hi: isFinite(plot.max) ? plot.max : 5, band, inside: !!band && num && v >= band[0] && v <= band[1],
        text: num ? sayVolts(v) : v === null ? tx('editor.floating') : '\u2013' };
    }
    // the box of its load, relative to the output: { x, y: its middle, w, h, f: the size of its words }
    _loadBox(c) {
      const l = this._load.get(c.id), f = this._anPx(14, 9.5), h = (l.swept ? 2.35 : 1.25) * f + 9, y0 = Math.max(56, 31 + this._anPx(17, 10.5)) + (l.swept ? 15 : 6);
      const w = Math.max(this._anWidth(l.name, f, '700', true), l.swept ? this._anWidth('27.5 mA', f) : 0) + 14;
      return { x: 6, y: y0 + h / 2, w: Math.max(56, w), h, f };
    }
    // An output is a gauge: its scale is the axis of the sheet, the green arc the band of the line the board stands at, the
    // needle its voltage. What hangs on it (level.loads) stands below, between it and the ground, with its name.
    _drawGauge(ctx, c) {
      const T = this.theme, G = this._gaugeOf(c), R = GAUGE_R, key = pk(c.id, 'P'), short = this._av && this._av.short.has(key);
      const num = typeof G.v === 'number', col = short ? T.bad : num ? voltPaint(T, G.v).core : T.lead;
      const turn = (v) => clamp((v - G.lo) / (G.hi - G.lo), -0.035, 1.035) * 2 * GAUGE_TURN - GAUGE_TURN;     // 0 = straight up
      const arc = (r, a, b) => { ctx.beginPath(); ctx.arc(0, 0, r, a - Math.PI / 2, b - Math.PI / 2); };
      if (this._load.has(c.id)) this._drawLoad(ctx, c, G, col);
      ctx.strokeStyle = col; ctx.lineWidth = this._lw(2.4, 1.3);
      ctx.beginPath(); ctx.moveTo(-60, 0); ctx.lineTo(-R, 0); ctx.stroke();
      if (G.inside) {
        const g = ctx.createRadialGradient(0, 0, R * 0.7, 0, 0, R * 1.5);
        g.addColorStop(0, rgba(T.good, 0.3)); g.addColorStop(1, rgba(T.good, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, R * 1.5, 0, TAU); ctx.fill();
      }
      ctx.beginPath(); ctx.arc(0, 0, R, 0, TAU); ctx.fillStyle = T.fillDeep; ctx.fill();
      // the rim, open below where the number stands
      if (G.v === null) ctx.setLineDash([this._lw(6, 3.5), this._lw(5.5, 4)]);
      ctx.strokeStyle = G.inside ? rgba(T.good, 0.85) : rgba(T.text, num ? 0.55 : 0.32); ctx.lineWidth = this._lw(2, 1.2);
      arc(R, -GAUGE_TURN - 0.12, GAUGE_TURN + 0.12); ctx.stroke(); ctx.setLineDash([]);
      // the scale
      const span = G.hi - G.lo, step = [0.5, 1, 2, 5, 10].find((q) => span / q <= 6) || span / 5;
      ctx.lineCap = 'butt';
      if (G.band && !short) {
        const a = turn(Math.max(G.band[0], G.lo)), b = turn(Math.min(G.band[1], G.hi)), m = (a + b) / 2, h = Math.max((b - a) / 2, 0.05);
        const a1 = clamp(m - h, -GAUGE_TURN, GAUGE_TURN), b1 = clamp(m + h, -GAUGE_TURN, GAUGE_TURN);
        if (G.inside) { ctx.strokeStyle = rgba(T.good, 0.28); ctx.lineWidth = 15; arc(R - 8, a1, b1); ctx.stroke(); }
        ctx.strokeStyle = rgba(T.good, G.inside ? 1 : num ? 0.62 : 0.32); ctx.lineWidth = 8; arc(R - 8, a1, b1); ctx.stroke();
      }
      ctx.strokeStyle = rgba(T.text, num ? 0.55 : 0.3); ctx.lineWidth = this._lw(1.4, 0.9); ctx.beginPath();
      for (let v = Math.ceil(G.lo / step) * step; v <= G.hi + 1e-9; v += step) { const a = turn(v), x = Math.sin(a), y = -Math.cos(a); ctx.moveTo(x * (R - 12), y * (R - 12)); ctx.lineTo(x * (R - 4), y * (R - 4)); }
      ctx.stroke(); ctx.lineCap = 'round';
      const fName = this._anPx(17, 10.5), fNum = this._numberF(c, G.text);
      this._anText(ctx, G.name, 0, -R - 7 - fName / 2, fName, T.text, 'center');
      if (num) {
        const a = turn(G.v), x = Math.sin(a), y = -Math.cos(a), n = R - 7;
        ctx.fillStyle = G.inside ? mix(T.good, '#ffffff', 0.55) : T.text;
        ctx.beginPath(); ctx.moveTo(x * n, y * n); ctx.lineTo(-y * 2.6 - x * 7, x * 2.6 - y * 7); ctx.lineTo(y * 2.6 - x * 7, -x * 2.6 - y * 7); ctx.closePath(); ctx.fill();
        ctx.beginPath(); ctx.arc(0, 0, 4.5, 0, TAU); ctx.fill();
      }
      const floating = G.v === null, y = floating ? 0 : this._numberY(fNum), x = num ? this._numberX(c, G.text, fNum) : 0;
      if (num) { ctx.font = this._anFont(fNum); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.strokeStyle = rgba(T.bg, 0.92); ctx.lineWidth = this._lw(6, 3.4); ctx.strokeText(G.text, x, y); }
      this._anText(ctx, G.text, x, y, fNum, G.inside ? T.good : num ? T.text : T.muted, 'center', '700', floating);
    }
    // where the number of a gauge stands: at the open end of its rim, clear of the lead of a load, and on the board (a
    // negative one is a letter longer: on a phone it is a little smaller)
    _numberF(c, text) { const f = this._anPx(17, 10.5); return f * Math.min(1, (this._load.has(c.id) ? 58 - LOAD_X : 132) / this._anWidth(text, f)); }
    _numberX(c, text, f) { return this._load.has(c.id) ? Math.max(0, LOAD_X + 8 + this._anWidth(text, f) / 2) : 0; }
    _numberY(f) { return Math.max(34, 28 + f / 2); }
    _drawLoad(ctx, c, G, col) {
      const T = this.theme, l = this._load.get(c.id), b = this._loadBox(c), x0 = b.x - b.w / 2, y0 = b.y - b.h / 2, yg = b.y + b.h / 2, num = typeof G.v === 'number';
      const a = this.level.analysis || {}, now = this.sim && this.sim.place && l.swept ? this.sim.place : null, part = now && num ? clamp((now.x - Math.min(a.from, 0)) / ((a.to - Math.min(a.from, 0)) || 1), 0, 1) : 0;
      ctx.strokeStyle = col; ctx.lineWidth = this._lw(2.2, 1.3);
      ctx.beginPath(); ctx.moveTo(LOAD_X, 0);
      if (x0 <= LOAD_X - 2) ctx.lineTo(LOAD_X, y0); else { ctx.lineTo(LOAD_X, b.y); ctx.lineTo(x0, b.y); }
      ctx.stroke();
      if (this._av && this._av.flow.has(c.id) && !this.reducedMotion) {
        const len = x0 <= LOAD_X - 2 ? y0 : b.y;
        this._beads(ctx, (dot) => { for (let d = this._phase.get(c.id) || 0; d < len; d += this._flowGap()) dot([LOAD_X, d]); });
      }
      // to ground
      ctx.strokeStyle = num ? voltPaint(T, 0).core : T.lead; ctx.lineWidth = this._lw(2, 1.2); ctx.beginPath(); ctx.moveTo(b.x, yg); ctx.lineTo(b.x, yg + 7); ctx.stroke();
      ctx.strokeStyle = rgba(T.text, num ? 0.8 : 0.45);
      for (const [x, y] of [[9, 7], [5.5, 11], [2, 15]]) { ctx.beginPath(); ctx.moveTo(b.x - x, yg + y); ctx.lineTo(b.x + x, yg + y); ctx.stroke(); }
      if (l.swept && this.scale >= 0.55) this._sweptArrow(ctx, x0 + b.w * 0.1, yg + 13, x0 + b.w * 0.9, y0 - 13, !num);   // on a phone the amber box says it
      ctx.beginPath(); roundRectPath(ctx, x0, y0, b.w, b.h, 6);
      ctx.fillStyle = T.fillDeep; ctx.fill();
      if (part) { ctx.fillStyle = rgba(T.amber, 0.34 * part); ctx.fill(); }
      ctx.strokeStyle = l.swept ? rgba(T.amber, num ? 0.8 : 0.4) : rgba(T.text, num ? 0.6 : 0.35); ctx.lineWidth = this._lw(1.8, 1.1); ctx.stroke();
      this._anText(ctx, l.name, b.x, l.swept ? b.y - b.f * 0.58 : b.y + 0.5, b.f, num ? T.text : T.muted, 'center', '700', true);
      if (l.swept && now) this._anText(ctx, SPICE.analog.place(this.level, now.x).value, b.x, b.y + b.f * 0.62, b.f, num ? T.amber : T.muted, 'center');
    }
    // what the tag of a supply or a gauge out of sight says beside its name
    _tagVolts(c) { return !this._av || !this._av.live ? '' : c.type === 'IN' ? this._supplySays(c) : this._gaugeOf(c).text; }

    // ---------- words ----------
    _drawWords(ctx) {
      const T = this.theme, lay = this._plan(), fId = this._anPx(14, 9), fVal = this._anPx(16, 10.5), fPin = this._anPx(9.5, 8), fNet = this._anPx(15, 10);
      for (const p of lay.parts) {
        const c = this.compById.get(p.id), left = p.side === 'l', x = left ? p.x + p.w : p.side === 'r' ? p.x : p.x + p.w / 2, al = left ? 'right' : p.side === 'r' ? 'left' : 'center';
        if (p.over) { ctx.fillStyle = rgba(T.board1, 0.82); ctx.beginPath(); roundRectPath(ctx, p.x - 4, p.y - 2, p.w + 8, p.h + 4, 5); ctx.fill(); }
        this._anText(ctx, c.id, x, p.y + fId * 0.56, fId, rgba(T.text, 0.78), al, '600');
        if (c.value != null) this._anText(ctx, this._cardOf(c.value), x, p.y + fId * 1.08 + fVal * 0.55, fVal, T.text, al);
        for (const q of p.letters) this._anText(ctx, q.n, q.x, q.y, fPin, T.label, q.al, '600');
      }
      if (!this._av || !this._av.live) return;
      for (const n of lay.nets) {
        const v = this._volt(n.pins[0]);
        if (v === undefined) continue;
        const text = v === null ? tx('editor.floating') : sayVolts(v), p = v === null ? null : voltPaint(T, v);
        const w = v === null ? n.w * 0.8 : n.w, x = n.x + n.w / 2, y = n.y + n.h / 2;
        ctx.beginPath(); roundRectPath(ctx, x - w / 2, n.y, w, n.h, n.h * 0.34);
        ctx.fillStyle = rgba(T.bg, 0.94); ctx.fill();
        if (!p) ctx.setLineDash([this._lw(5, 3), this._lw(4, 3)]);
        ctx.strokeStyle = p ? p.core : rgba(T.muted, 0.7); ctx.lineWidth = this._lw(1.5, 1); ctx.stroke(); ctx.setLineDash([]);
        this._anText(ctx, text, x, y + 0.5, fNet, p ? T.text : T.muted, 'center', '700', !p);
      }
    }

    // ---------- read only, for the tests and the UI ----------
    _client(r) {
      const cr = this.canvas.getBoundingClientRect(), a = this.worldToScreen(r[0], r[1]), b = this.worldToScreen(r[2], r[3]);
      return { x: cr.left + a[0], y: cr.top + a[1], w: b[0] - a[0], h: b[1] - a[1] };
    }
    // the voltages on the wires: [{ wire: the longest of the net, pins, volts, text, world: [x0, y0, x1, y1], rect: client px }]
    getNetLabels() {
      if (!this._an || !this._av || !this._av.live) return [];
      return this._plan().nets.map((n) => {
        const v = this._volt(n.pins[0]), world = [n.x, n.y, n.x + n.w, n.y + n.h];
        return { wire: n.wire, on: n.on, pins: n.pins.slice(), volts: v, text: v === null ? tx('editor.floating') : v === undefined ? '' : sayVolts(v), world, rect: this._client(world) };
      });
    }
    // the words beside the parts: [{ id, value: as it is written or null, world, rect, px: the size of its largest line }]
    getPartLabels() {
      if (!this._an) return [];
      return this._plan().parts.map((p) => {
        const c = this.compById.get(p.id), world = [p.x, p.y, p.x + p.w, p.y + p.h], has = c.value != null;
        return { id: p.id, value: has ? this._cardOf(c.value) : null, world, rect: this._client(world), px: (has ? this._anPx(16, 10.5) : this._anPx(14, 9)) * this.scale };
      });
    }
    // the gauge of an output: { volts, text, inside, band, scale: [lo, hi], load: { name, swept } | null }, and how fast the dots of a wire go
    getGauge(name) {
      const c = this._an ? this.compById.get('OUT:' + name) : null;
      if (!c) return null;
      const G = this._gaugeOf(c), l = this._load.get(c.id);
      return { volts: G.v, text: G.text, inside: G.inside, band: G.band, scale: [G.lo, G.hi], load: l ? { name: l.name, swept: l.swept } : null };
    }
    getFlow() { return this._an && this._av ? Object.fromEntries(this._av.flow) : {}; }
  }

  // the helpers that editor-bus.js draws with
  Editor.kit = { GRID, BOARD_W, BOARD_H, TAU, clamp, pk, splitKey, normVal, rgba, mix, roundRectPath, geom, libShort, rectGap, hash2, tx };
  SPICE.Editor = Editor;
  let paints = null;
  Editor.voltColor = (v) => voltPaint(paints || (paints = readTheme()), v).core;   // v1.6: the colour of a wire at v volts
  // exposed for the UI (e.g. palette icons) and tests; read-only by convention
  Editor.geom = geom;
  Editor.busBoard = (on) => { busBoard = !!on; };   // v1.8: the chips as they stand on a bus board; load() says it, tests without a page say it here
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
