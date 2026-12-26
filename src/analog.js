/* SPICE：静电纪元 — analog.js: the analog levels (board mode 'analog': tier 6 CANCER and tier 7 SPICE, v1.6), everything
 * between a level and the solver (solver.js): the parts and their models, level + circuit -> nets and elements, the run
 * (rows, the one message, power, stars), the picture of the board at one line or one moment, the numbers of a part card,
 * the SPICE deck and its reader, the curves of the 打印纸, the words of the scan bar.
 * docs/CONTRACT.md §4c; the reasons are in docs/DESIGN-v16-analog.md §4–§6.
 *
 * Every function of SPICE.analog is pure: the same arguments give the same answer and nothing is kept between calls.
 * No DOM. Loaded right after logic.js, which hands every level with mode 'analog' over to this file. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (!SPICE._logic && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./logic.js');
  const E = SPICE._solver, L = SPICE._logic, LIB = SPICE.LIB;
  const T = (key, params) => (SPICE.I18N ? SPICE.I18N.t(key, params) : key);
  const up = (s) => String(s).toUpperCase();
  const isNum = (v) => typeof v === 'number' && isFinite(v);

  /* ======================================================================
   * 1. Numbers
   * ==================================================================== */

  const clean = (x, digits) => String(Number(x.toPrecision(digits || 6)));
  const minus = (s) => s.replace('-', '−');           // people read a real minus sign, a SPICE card has the hyphen
  const CARD = [['meg', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['u', 1e-6], ['n', 1e-9], ['p', 1e-12], ['f', 1e-15]];
  const SAID = [['M', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['µ', 1e-6], ['n', 1e-9], ['p', 1e-12]];
  const SUFFIX = { t: 1e12, g: 1e9, meg: 1e6, k: 1e3, m: 1e-3, u: 1e-6, 'µ': 1e-6, 'μ': 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };
  // the first unit that is not larger than x (x already rounded: 999.7 read in three digits is 1 k)
  const unitOf = (list, x) => list.find(([, m]) => x >= m * (1 - 1e-9));

  /** 4700 -> '4.7k', 1.5e-9 -> '1.5n', 1e6 -> '1meg': the way a SPICE card writes it. */
  function card(v, digits) {
    if (v === 0) return '0';
    const u = unitOf(CARD, Number(Math.abs(v).toPrecision(digits || 6)));
    return u ? clean(v / u[1], digits) + u[0] : clean(v, digits);
  }
  /** For people: 4700, 'Ω' -> '4.7 kΩ'; 0.0123, 'A' -> '12.3 mA'. */
  function show(v, unit, digits) {
    const d = digits || 3, u = v === 0 ? null : unitOf(SAID, Number(Math.abs(v).toPrecision(d)));
    return u ? minus(clean(v / u[1], d)) + ' ' + u[0] + unit : '0 ' + unit;
  }
  /** One unit for a whole axis or column, taken from its largest value: { unit: 'mA', scale: 1e3 }. */
  function axisUnit(max, unit) {
    const u = unitOf(SAID, Number(Math.abs(max).toPrecision(4)));
    return u ? { unit: u[0] + unit, scale: 1 / u[1] } : { unit, scale: 1 };
  }
  const inUnit = (v, u) => minus(clean(Number((v * u.scale).toPrecision(6)), 4)) + ' ' + u.unit;
  /** A SPICE number: suffix T G MEG K M U N P F (any case, µ too), then an optional unit; NaN when it is not a number. */
  function read(tok) {
    const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|[tgkmunpfµμ])?(?:ohms?|Ω|hz|[vafsm])?$/i.exec(String(tok));
    return m ? Number(m[1]) * (m[2] ? SUFFIX[m[2].toLowerCase()] : 1) : NaN;
  }

  /* ======================================================================
   * 2. Parts and models. The numbers are teaching values, chosen round: BF = 100, KP 50 : 20, VTO = ±0.7 V, BV = 5.1 V.
   * ==================================================================== */

  const junction = (o) => Object.assign(o, { vcrit: E.vcritOf(o.IS) });
  const MODELS = {
    D: { card: '.MODEL D D(IS=1e-14)', p: junction({ IS: 1e-14 }) },
    DZ: { card: '.MODEL DZ D(IS=1e-14 BV=5.1 IBV=5m)', p: junction({ IS: 1e-14, BV: 5.1, IBV: 5e-3 }) },
    NPN: { card: '.MODEL NPN NPN(IS=1e-14 BF=100 BR=1)', p: junction({ IS: 1e-14, BF: 100, BR: 1 }) },
    NMOS: { card: '.MODEL NMOS NMOS(VTO=0.7 KP=50u LAMBDA=0.02)', p: { VTO: 0.7, KP: 50e-6, LAMBDA: 0.02 } },
    PMOS: { card: '.MODEL PMOS PMOS(VTO=-0.7 KP=20u LAMBDA=0.02)', p: { VTO: -0.7, KP: 20e-6, LAMBDA: 0.02 } },
  };
  const BULK = junction({ IS: 1e-14 });     // the bulk junctions SPICE's MOS1 has by default
  const L_MOS = 10e-6;                      // m: every channel is 10 µm long, the player picks the width
  const INV = { wp: 100e-6, wn: 40e-6, ca: 4e-12, cy: 16e-12 };   // the gate can-6 hands over: 40 : 100 µm, 20 pF in all, 50 ns a stage in a ring
  const VDD = 5;                            // V
  const BURN = 10;                          // A: no part of the game stands more
  const BEATS = 8;                          // a waveform that rises through 2.5 V more often than this is not computed to its end:
                                            // it is too fast for the paper, and its period is known by then
  const STRAY = 0.1e-12;                    // F, from every net to GND in a transient (.OPTIONS CSHUNT): real wires have it, and it
                                            // keeps the equations solvable when only capacitors hold a net
  // letter: of the netlist line; model: its last word; unit: of the part's value (none: a part without a value); value:
  // what a part gets when neither the board nor the level says one
  const PARTS = {
    R: { letter: 'R', unit: 'Ω', value: LIB.R.defaultValue },
    C: { letter: 'C', unit: 'F', value: 1e-9 },
    D: { letter: 'D', model: 'D' },
    DZ: { letter: 'D', model: 'DZ' },
    NPN: { letter: 'Q', model: 'NPN' },
    NMOS: { letter: 'M', model: 'NMOS', unit: 'm', value: 10e-6 },
    PMOS: { letter: 'M', model: 'PMOS', unit: 'm', value: 10e-6 },
    INV: { letter: 'X', model: 'INV' },
  };
  const LETTERS = ['R', 'C', 'D', 'Q', 'M', 'X'];
  const pinsOf = (type) => LIB[type].pins.map((p) => p.name);

  /* ======================================================================
   * 3. What a level says: sources, lines, axis, values
   * ==================================================================== */

  const isCurve = (level) => level.analysis.type === 'dc';
  const sources = (level) => Object.entries(level.sources || {});
  /** What a source delivers at time t. */
  function waveAt(s, t) {
    if (s.pulse) {
      const [v1, v2, td, tr] = s.pulse;
      return t <= td ? v1 : t >= td + tr ? v2 : v1 + (v2 - v1) * (t - td) / tr;
    }
    if (s.sin) { const [vo, va, f] = s.sin; return vo + va * Math.sin(2 * Math.PI * f * t); }
    return s.dc || 0;
  }
  const cornersOf = (s) => (s.pulse ? [s.pulse[2], s.pulse[2] + s.pulse[3]] : []);
  /** Every source at its own value (a sweep's at the start of its wave). */
  const constants = (level) => { const o = {}; for (const [n, s] of sources(level)) o[n] = waveAt(s, 0); return o; };
  /** What every source delivers at x: a value of the sweep, or a time. */
  function sourcesAt(level, x) {
    const o = {};
    for (const [n, s] of sources(level)) o[n] = !isCurve(level) ? waveAt(s, x) : n === level.analysis.sweep ? x : waveAt(s, 0);
    return o;
  }
  const printed = (level) => level.tests.filter((t) => !t.measure);
  /** x of every printed line: V or A of the sweep, or seconds. */
  const lines = (level) => printed(level).map((t) => (isCurve(level) ? t.inputs[level.analysis.sweep] : t.t));
  /** The unit of the sheet's first column. */
  function xAxis(level) {
    const a = level.analysis;
    return isCurve(level) ? axisUnit(Math.max(Math.abs(a.from), Math.abs(a.to)), level.sources[a.sweep].i ? 'A' : 'V') : axisUnit(a.stop, 's');
  }
  /** The highest voltage a supply of the level gives: a band's edge beyond it is not printed. */
  const topOf = (level) => (level.rails === true ? VDD : Math.max(...sources(level).map(([, s]) => (s.i ? 0 : s.pulse ? Math.max(s.pulse[0], s.pulse[1]) : s.sin ? s.sin[0] + s.sin[1] : s.dc || 0))));
  const near = (list, d) => list.reduce((k, v, i) => (d(v) < d(list[k]) ? i : k), 0);

  /** The value list of a part type on this level, or null. */
  const steps = (level, type) => (level.values && level.values[type]) || null;
  /** What a new part of this type starts with (undefined: a part without a value). */
  function initial(level, type) {
    if (!PARTS[type] || !PARTS[type].unit) return undefined;
    const d = (level.defaults || {})[type], l = steps(level, type);
    return d != null ? d : l ? l[0] : PARTS[type].value;
  }
  const stepNear = (l, v) => near(l, (x) => Math.abs(Math.log(x / v)));       // on the logarithmic scale the lists are made on
  /** The part's value: its own, or the one it would start with. */
  const valueOf = (level, comp) => (isNum(comp.value) && comp.value > 0 ? comp.value : initial(level, comp.type));
  /** The value one step up (dir 1) or down (dir −1); the same one at the end of the list. */
  function step(level, comp, dir) {
    const l = steps(level, comp.type), v = valueOf(level, comp);
    return l ? l[Math.max(0, Math.min(l.length - 1, stepNear(l, v) + dir))] : v;
  }
  /** A saved board on today's lists: a missing value becomes the one a new part has, one that is not listed the nearest. */
  function tidy(level, circuit) {
    const c = SPICE.cloneCircuit(circuit);
    for (const p of c.comps) {
      const l = steps(level, p.type);
      if (!PARTS[p.type] || !PARTS[p.type].unit) { delete p.value; continue; }
      p.value = valueOf(level, p);
      if (l) p.value = l[stepNear(l, p.value)];
    }
    return c;
  }

  /* ======================================================================
   * 4. Level + circuit -> nets and elements, what the solver takes
   * ==================================================================== */

  /**
   * -> { n, nets, free, freeNets, fixed, el } for the solver, and for this file: an (logic.js analyse(): nets with names
   *    and pins, netOfPin), net(id, pin), gnd, vdd, floating: [bool per net], problems: [{ nets, message }] (two supplies on
   *    one net: nothing is computed then), wires.
   * Parts and nets come sorted from analyse(), so the order of parts, wires and wire ends never changes a number.
   */
  function compile(level, circuit) {
    const full = SPICE.fullCircuit(level, circuit), an = L.analyse(level, full);
    const net = (id, p) => an.netOfPin[SPICE.pinKey(id, p)];
    const gnd = net('GND', 'P'), vdd = level.rails === true ? net('VDD', 'P') : null, time = !isCurve(level);
    const problems = [], fixed = [], drivers = an.nets.map(() => []);
    for (const c of SPICE.levelFixedComps(level)) {           // in the level's own order: the message names them so
      const d = c.type === 'GND' ? { name: 'GND', volt: 0 } : c.type === 'VDD' ? { name: 'VDD', volt: VDD } : c.type === 'IN' ? { name: c.name, src: c.name } : null;
      if (d) drivers[net(c.id, 'P')].push(d);
    }
    drivers.forEach((ds, n) => {
      if (ds.length > 1) {
        const g = ds.find((d) => d.name === 'GND'), o = ds.filter((d) => d !== g);
        problems.push({ nets: [n], message: g ? T('sim.analog.shortGnd', { a: o[0].name }) : T('sim.analog.shortTwo', { a: o[0].name, b: o[1].name }) });
      }
      if (ds.length) fixed.push({ net: n, volt: ds[0].volt, src: ds[0].volt == null ? ds[0].src : null });
    });

    // the elements, in the order of the ids; `used`: the nets that one of them touches (a loose wire end is nobody's unknown)
    const el = [], used = new Set();
    const add = (e, ...nets) => { el.push(e); nets.forEach((n) => used.add(n)); };
    const mos = (id, type, d, g, s, w) => {
      const m = MODELS[type].p, b = type === 'NMOS' ? gnd : vdd;
      add({ k: 'M', id, d, g, s, b, p: type === 'NMOS' ? 1 : -1, beta: m.KP * w / L_MOS, vto: m.VTO, lambda: m.LAMBDA, bulk: BULK }, d, g, s, b);
    };
    const parts = an.comps.filter((c) => PARTS[c.type]);
    for (const c of parts) {
      const P = (p) => net(c.id, p), v = valueOf(level, c);
      if ((c.type === 'INV' || c.type === 'PMOS') && vdd == null) continue;     // no level has them without VDD
      if (c.type === 'R') add({ k: 'R', id: c.id, a: P('1'), b: P('2'), g: 1 / v }, P('1'), P('2'));
      else if (c.type === 'C') add({ k: 'C', id: c.id, a: P('1'), b: P('2'), c: v, own: true }, P('1'), P('2'));
      else if (c.type === 'D' || c.type === 'DZ') add({ k: 'D', id: c.id, a: P('A'), b: P('K'), m: MODELS[c.type].p }, P('A'), P('K'));
      else if (c.type === 'NPN') add({ k: 'Q', id: c.id, c: P('C'), b: P('B'), e: P('E'), m: MODELS.NPN.p }, P('C'), P('B'), P('E'));
      else if (c.type === 'INV') {
        mos(c.id + '.MP', 'PMOS', P('Y'), P('A'), vdd, INV.wp); mos(c.id + '.MN', 'NMOS', P('Y'), P('A'), gnd, INV.wn);
        add({ k: 'C', id: c.id + '.CA', a: P('A'), b: gnd, c: INV.ca }, P('A'), gnd); add({ k: 'C', id: c.id + '.CY', a: P('Y'), b: gnd, c: INV.cy }, P('Y'), gnd);
      } else mos(c.id, c.type, P('D'), P('G'), P('S'), v);
    }
    const at = (name) => (name === '0' ? gnd : name === 'vdd' ? vdd : net('OUT:' + name, 'P'));
    for (const l of level.loads || []) {                      // what the level itself hangs on an output
      const a = at(l.a), b = at(l.b);
      if (l.type === 'R') add({ k: 'R', id: l.id, a, b, g: 1 / l.value, load: true }, a, b);
      else if (l.type === 'C') add({ k: 'C', id: l.id, a, b, c: l.value, load: true }, a, b);
      else if (l.type === 'I') add({ k: 'I', id: l.id, a, b, src: l.src, load: true }, a, b);
      else if (l.type === 'D') add({ k: 'D', id: l.id, a, b, m: MODELS.D.p, load: true }, a, b);
    }

    // floating nets: no way for a current from a source or GND. In time the player's own capacitors are a way too.
    const g = an.nets.map((_, i) => i), root = (i) => { while (g[i] !== i) { g[i] = g[g[i]]; i = g[i]; } return i; };
    const link = (a, b) => { a = root(a); b = root(b); if (a !== b) g[Math.max(a, b)] = Math.min(a, b); };
    for (const e of el) {
      if (e.k === 'R' || e.k === 'D' || (e.k === 'C' && time && e.own)) link(e.a, e.b);
      else if (e.k === 'Q') { link(e.b, e.e); link(e.b, e.c); } else if (e.k === 'M') link(e.d, e.s);
    }
    const live = new Set(fixed.map((f) => root(f.net))), floating = g.map((_, i) => !live.has(root(i)));
    // in a DC curve a floating group carries no current at all: its nets stay at 0 V and are not solved for
    const known = new Set(fixed.map((f) => f.net)), freeNets = g.map((_, i) => i).filter((i) => !known.has(i) && used.has(i) && (time || !floating[i]));
    const free = new Int32Array(g.length).fill(-1);
    freeNets.forEach((n, i) => { free[n] = i; });
    if (time) for (const n of freeNets) el.push({ k: 'C', id: '~' + n, a: n, b: gnd, c: STRAY, stray: true });
    return { n: freeNets.length, nets: g.length, free, freeNets, fixed, el, an, net, gnd, vdd, floating, problems, parts, wires: full.wires };
  }

  /** The part with the largest current, when that is more than BURN: a short in all but name. currents: [A, …] per element. */
  function burntOf(net, currents) {
    let id = null, most = BURN;
    currents.forEach((i, k) => { const a = Math.max(...i.map(Math.abs)); if (a > most) { most = a; id = net.el[k].id.split('.')[0]; } });
    return id;
  }

  /* ======================================================================
   * 5. The run: rows, the one message, power, stars
   * ==================================================================== */

  const fmtV = (v, digits) => (Math.abs(v) < 0.005 && !digits ? '0' : minus(clean(Number(v.toFixed(digits || 2)), 6)));
  /** A band and a value outside it in the same few digits, as many as it takes to see that the value is outside:
   *  ['应在 2.6–3.4 V', '2.56']. An edge beyond the supplies (below 0 V, above `top`) is not printed: 「应低于 0.5 V」. */
  function sayBand(b, v, unit, top) {
    for (let d = 2; ; d++) {
      const lo = Number(b[0].toFixed(d)), hi = Number(b[1].toFixed(d)), x = Number(v.toFixed(d));
      if (d < 5 && x >= lo && x <= hi) continue;
      const P = { lo: fmtV(lo, d), hi: fmtV(hi, d), unit };
      return [v > b[1] && b[0] < 0 && b[1] > 0 ? T('run.analog.under', P) : v < b[0] && b[1] > top ? T('run.analog.over', P) : T('run.analog.in', P), fmtV(x, d)];
    }
  }

  /** Period, share of the period at 1, highest and lowest voltage of an output that runs by itself, between its second and
   *  its third rise through 2.5 V (the deck's .MEAS card says the same); null when it does not keep going. */
  function measure(res, net, end) {
    const ups = [], downs = [], level = VDD / 2;
    for (let k = 1; k < res.t.length; k++) {
      const a = res.v[k - 1][net], b = res.v[k][net];
      if ((a < level) !== (b < level)) (b > a ? ups : downs).push(res.t[k - 1] + (res.t[k] - res.t[k - 1]) * (level - a) / (b - a));
    }
    if (ups.length < 3) return null;
    const a = ups[1], b = ups[2], period = b - a;
    if (end - ups[ups.length - 1] > 1.6 * period) return null;                 // it stopped
    const d = downs.find((x) => x > a && x < b);
    let high = -Infinity, low = Infinity;
    for (let i = 0; i < res.t.length; i++) if (res.t[i] >= a && res.t[i] <= b) { high = Math.max(high, res.v[i][net]); low = Math.min(low, res.v[i][net]); }
    return { period, duty: d == null ? null : (d - a) / period, high, low, edges: ups.length };
  }

  const TOL = 1e-6;                         // V: rounding never decides a verdict
  /** What the outputs show and how a row is judged: shared by the curve and the waveform. */
  function judge(level, net) {
    const outNet = {}, floats = new Set();
    for (const o of level.outputs) { outNet[o] = net.net('OUT:' + o, 'P'); if (net.floating[outNet[o]]) floats.add(o); }
    /** the voltages of the outputs, from volts(net); null where one floats */
    const outputs = (volts) => { const r = {}; for (const o of level.outputs) r[o] = floats.has(o) ? null : volts(outNet[o]); return r; };
    const row = (test, actual) => {
      const bad = [];
      let off = 0;                                            // how far out, in widths of the band
      for (const o of level.outputs) {
        const b = test.expected[o], v = actual[o];
        if (b == null || (v != null && v >= b[0] - TOL && v <= b[1] + TOL)) continue;
        bad.push(o); off = Math.max(off, v == null ? Infinity : Math.max(b[0] - v, v - b[1]) / (b[1] - b[0]));
      }
      const r = { inputs: test.inputs, t: test.t, expected: test.expected, actual, passed: !bad.length, message: '', bad, off };
      if (bad.length) {
        const o = bad[0], v = actual[o];
        if (v == null) r.message = floats.has(o) ? T('run.analog.floating', { out: o }) : T('sim.analog.noConv');
        else {
          const [band, got] = sayBand(test.expected[o], v, 'V', topOf(level)), x = xAxis(level);
          r.message = test.t != null ? T('run.analog.timeRow', { at: inUnit(test.t, x), out: o, band, v: got })
            : T('run.analog.dcRow', { x: level.sweepLabel || level.analysis.sweep, at: inUnit(test.inputs[level.analysis.sweep], x), out: o, band, v: got });
        }
      }
      return r;
    };
    return { outNet, floats, outputs, row };
  }

  /**
   * runLevel() of the analog levels. errors: what logic.js found wrong with the parts themselves.
   * -> what runLevel gives { passed, errors, rows, firstFail, metrics, par, stars }, plus message ('' when it passed), named
   *    (the row the message speaks of), and curve or wave: the numbers the board shows, never saved.
   * A row is { inputs | t, expected, actual, passed, message }, a measured one { measure, of, expected, actual, passed,
   * message }. A board that cannot be computed at all has its message in `errors`, no rows, firstFail −1.
   */
  function run(level, circuit, errors) {
    const pc = circuit || SPICE.emptyCircuit();
    const own = (pc.comps || []).filter((c) => c && c.id != null);
    const out = {
      passed: false, errors: (errors || []).slice(), rows: [], firstFail: -1, message: '', named: -1,
      metrics: { parts: own.length, cost: null, delay: null, transistors: null, staticRows: null, power: null },
      par: level.par ? Object.assign({}, level.par) : null, stars: 0,
    };
    if (!out.errors.length) {
      const net = compile(level, pc);
      if (net.problems.length) out.errors = net.problems.map((p) => p.message);
      else (isCurve(level) ? runCurve : runWave)(level, net, out);
    }
    if (out.errors.length) { out.rows = []; out.message = out.errors[0]; return out; }
    out.firstFail = out.rows.findIndex((r) => !r.passed);
    out.passed = out.firstFail < 0;
    if (!out.passed) {
      // the message names the row farthest out (the first of equals): the first failing row of a sweep that starts at 0 V
      // is only the smallest of the errors. A measured row (the period) speaks before all others.
      const m = out.rows.findIndex((r) => r.measure && !r.passed), most = Math.max(...out.rows.map((r) => (r.passed ? 0 : r.off || 0)));
      out.named = m >= 0 ? m : out.rows.findIndex((r) => !r.passed && !(r.off < 0.999 * most));
      out.message = out.rows[out.named].message;
    }
    out.stars = L.starsFor(level, out.passed, out.metrics, out.par);
    return out;
  }

  function runCurve(level, net, out) {
    const J = judge(level, net), base = constants(level), tests = level.tests;
    const res = out.curve = E.sweep(net, tests.map((t) => Object.assign({}, base, t.inputs)));   // kept when a part burns too: the board shows the other lines
    for (const pt of res.points) { const id = pt.ok ? burntOf(net, pt.i) : null; if (id) { out.errors = [T('sim.analog.burn', { id })]; return; } }
    let p = 0;
    tests.forEach((t, k) => {
      const pt = res.points[k];
      if (pt && pt.ok) { out.rows.push(J.row(t, J.outputs((n) => pt.v[n]))); p += pt.power / tests.length; }
      else out.rows.push({ inputs: t.inputs, expected: t.expected, actual: {}, passed: false, message: T('sim.analog.noConv'), bad: level.outputs.slice(), off: Infinity });
    });
    if (res.ok) out.metrics.power = p;
  }

  function runWave(level, net, out) {
    const J = judge(level, net), an = level.analysis, names = sources(level), src = {}, half = VDD / 2;
    const srcAt = (t) => { for (const [n, s] of names) src[n] = waveAt(s, t); return src; };
    const last = level.outputs.map(() => 0), beats = level.outputs.map(() => 0);
    const watch = (t, v) => {                                 // an output that has risen through 2.5 V nine times: enough is known
      let stop = false;
      level.outputs.forEach((o, i) => { const x = v[J.outNet[o]]; if (last[i] < half && x >= half && ++beats[i] > BEATS) stop = true; last[i] = x; });
      return stop;
    };
    const res = out.wave = E.tran(net, srcAt, an.stop, { hmax: an.hmax || an.stop / 100, corners: [].concat(...names.map(([, s]) => cornersOf(s))), stops: lines(level), watch });
    const end = res.t.length ? res.t[res.t.length - 1] : 0, why = res.why === 'watch' ? 'steps' : res.why;
    if (res.t.length && res.energy / Math.max(end, 1e-30) > 100) { out.errors = [T('sim.analog.burn', { id: burntOf(net, [...res.peak].map((x) => [x])) || net.el[0].id.split('.')[0] })]; return; }
    const m = {};
    for (const t of level.tests) if (t.measure && !(t.of in m)) m[t.of] = J.floats.has(t.of) ? null : measure(res, J.outNet[t.of], end);
    // stopped early (it turns far too fast for the paper): a period that is known all the same makes the better message
    if (!res.ok && !(why === 'steps' && Object.values(m).some((x) => x))) { out.errors = [why === 'steps' ? T('sim.analog.tooFast') : T('sim.analog.noConv')]; return; }
    if (res.ok) out.metrics.power = res.power;
    // no two whole periods: is everything at rest, or is something still on its way? What a net still has to go is guessed
    // from its last two tenths as if it came to rest exponentially: a latch has under 10 mV left, a very slow clock volts
    const resting = () => net.freeNets.every((n) => {
      const [a, b, c] = [0.8, 0.9, 1].map((f) => E.at(res, n, f * end)), d = Math.abs(c - b), r = d / Math.abs(b - a);
      return d < 1e-5 || (d < 0.01 && r < 0.95 && d * r / (1 - r) < 0.01);
    });
    for (const t of level.tests) {
      if (!t.measure) { out.rows.push(J.row(t, t.t <= end * (1 + 1e-9) ? J.outputs((n) => E.at(res, n, t.t)) : cut(level))); continue; }
      const o = t.of, v = m[o] ? m[o][t.measure] : null, b = t.expected, time = t.measure === 'period';
      const ok = v != null && v >= b[0] - 1e-12 && v <= b[1] + 1e-12, ax = time ? xAxis(level) : { unit: 'V', scale: 1 };
      let message = '';
      if (J.floats.has(o)) message = T('run.analog.floating', { out: o });
      else if (v == null) message = resting() ? T('run.analog.still', { out: o, v: fmtV(E.at(res, J.outNet[o], an.stop)) }) : T('run.analog.slow', { out: o, span: inUnit(an.stop, xAxis(level)) });
      else if (!ok) {
        const [band, got] = sayBand([b[0] * ax.scale, b[1] * ax.scale], v * ax.scale, ax.unit, time ? Infinity : topOf(level));
        message = T('run.analog.measured', { out: o, name: measureName(t.measure), band, v: got + ' ' + ax.unit });
      }
      out.rows.push({ measure: t.measure, of: o, expected: b, actual: v, passed: ok, message, bad: ok ? [] : [o], off: 0 });
    }
    out.measures = m;
  }
  const cut = (level) => { const r = {}; for (const o of level.outputs) r[o] = null; return r; };   // a line the waveform did not reach
  const measureName = (kind) => (kind === 'period' ? T('run.analog.period') : kind === 'high' ? T('run.analog.high') : T('run.analog.low'));

  /** What is wrong with the board itself, in words, or null: a short, a burning part, a loose output, no solution. (That a
   *  line misses the band is not trouble: only a test says so.) */
  function trouble(level, result) {
    if (result.errors.length) return result.errors[0];
    const row = result.rows.find((r) => !r.passed && (r.measure ? r.message === T('run.analog.floating', { out: r.of }) : r.bad.some((o) => r.actual[o] == null)));
    return row ? row.message : null;
  }

  /* ======================================================================
   * 6. The picture of the board: volts at the pins, amperes in the parts and wires
   * ==================================================================== */

  /**
   * The stored state nearest to x: a line of the sweep, a step of the waveform -> { x, line, inputs, state }. state is null
   * when nothing was computed there: view() then solves the line of a curve afresh, or says what is wrong.
   * A step, never a value between two steps: a straight line between them would not obey Kirchhoff.
   */
  function at(level, result, x) {
    const xs = lines(level), nearest = (y) => near(xs, (v) => Math.abs(v - y)), line = nearest(x);
    if (isCurve(level)) {
      const p = result && result.curve && result.curve.points[line];
      return { x: xs[line], line, inputs: sourcesAt(level, xs[line]), state: p && p.ok ? { v: p.v, capI: null } : null };
    }
    const w = result && result.wave;
    if (!w || !w.t.length) return { x, line, inputs: sourcesAt(level, x), state: null };
    let k = 0;
    while (k + 1 < w.t.length && Math.abs(w.t[k + 1] - x) <= Math.abs(w.t[k] - x)) k++;
    return { x: w.t[k], line: nearest(w.t[k]), inputs: sourcesAt(level, w.t[k]), state: { v: w.v[k], capI: w.ic[k] } };
  }

  /**
   * The board at a place of at() -> { ok, message, burnt, volts, parts, wires, power, netOfPin, nets, short }
   *   volts: { 'R1.1': 4.5, … } every pin, null where it floats;  parts: { R1: { v, i, p } } (v across it, i through it from
   *   its first pin to its second; NPN: C to E, with ib; MOS: D to S; INV: v = Y, a = A);  wires: { w1: A } (+ from a to b);
   *   power: W of the whole board, null when a part burns.
   * Always there, also when nothing could be computed (ok: false, and no volts, parts, wires, power then):
   *   netOfPin, nets: [{ name, pins }] what is wired to what, as simulate() says it in the other modes;
   *   short: the pins where it sparks: of a net that two supplies share, or of the part that burns; else [].
   * A state that was computed is never solved again: a circuit with two stable states must show the one the sheet shows.
   */
  function view(level, circuit, place) {
    const net = compile(level, circuit), S = new E.Solver(net), src = Object.assign(constants(level), place.inputs), state = place.state;
    const wired = { netOfPin: net.an.netOfPin, nets: net.an.nets.map((n) => ({ name: n.name, pins: n.pins })) };
    const no = (message, nets) => Object.assign({ ok: false, message, burnt: null, short: [].concat(...nets.map((n) => net.an.nets[n].pins)) }, wired);
    if (net.problems.length) return no(net.problems[0].message, [].concat(...net.problems.map((p) => p.nets)));
    if (state) S.v.set(state.v);
    else if (!S.dc(src)) return no(T('sim.analog.noConv'), []);
    const v = S.v, capI = state ? state.capI : null, cur = S.currents(src, capI);
    const into = {}, parts = {}, key = SPICE.pinKey;          // into: the current from the net into each pin
    const add = (k, i) => { into[k] = (into[k] || 0) + i; };
    const byId = new Map(net.parts.map((c) => [c.id, c]));
    net.el.forEach((e, k) => {
      const i = cur[k], c = byId.get(e.id);
      if (c) {
        if (e.k === 'Q') { add(key(c.id, 'C'), i[0]); add(key(c.id, 'B'), i[1]); add(key(c.id, 'E'), i[2]); parts[c.id] = { v: v[e.c] - v[e.e], i: i[0], ib: i[1] }; }
        else if (e.k === 'M') { add(key(c.id, 'D'), i[0]); add(key(c.id, 'S'), -i[0]); parts[c.id] = { v: v[e.d] - v[e.s], i: i[0] }; }
        else { const [p, q] = pinsOf(c.type); add(key(c.id, p), i[0]); add(key(c.id, q), -i[0]); parts[c.id] = { v: v[e.a] - v[e.b], i: i[0] }; }
        parts[c.id].p = parts[c.id].v * parts[c.id].i;
      } else if (e.load) {
        const o = level.outputs.find((n) => net.net('OUT:' + n, 'P') === e.a || net.net('OUT:' + n, 'P') === e.b);
        if (o) add(key('OUT:' + o, 'P'), net.net('OUT:' + o, 'P') === e.a ? i[0] : -i[0]);
      } else if (!e.stray) {                                  // inside an INV
        const id = e.id.split('.')[0], q = parts[id] || (parts[id] = { a: v[net.net(id, 'A')], v: v[net.net(id, 'Y')], i: 0, p: 0 });
        add(key(id, e.id.endsWith('.CA') ? 'A' : 'Y'), i[0]);
        if (e.k === 'M') { q.i -= i[0]; q.p += (v[e.d] - v[e.s]) * i[0]; }      // i: out of Y, from its transistors
      }
    });
    // a source takes up what is left at its net (Kirchhoff), so the currents of a net always sum to zero
    for (const f of net.fixed) {
      const pins = net.an.nets[f.net].pins, sum = pins.reduce((a, p) => a + (into[p] || 0), 0);
      add(pins.find((p) => { const t = net.an.pinInfo[p].type; return t === 'IN' || t === 'VDD' || t === 'GND'; }), -sum);
    }
    const volts = {};
    for (const k of net.an.pinKeys) { const n = net.an.netOfPin[k]; volts[k] = net.floating[n] ? null : v[n]; }
    const burnt = burntOf(net, cur);
    return Object.assign({
      ok: true, message: burnt ? T('sim.analog.burn', { id: burnt }) : null, burnt, volts, parts, wires: wireCurrents(net, into),
      power: burnt ? null : S.power(src, capI), short: net.an.pinKeys.filter((k) => net.an.pinInfo[k].comp.id === burnt),
    }, wired);
  }
  /** The current of every wire. A net's wires as a tree: the current of a wire is the sum of what flows into the pins behind
   *  it. A wire that closes a loop carries none. */
  function wireCurrents(net, into) {
    const res = {}, next = {}, above = {}, order = [], seen = new Set(), key = SPICE.pinKey;
    for (const w of net.wires) res[w.id] = 0;
    for (const w of net.an.wires) {
      const a = key(w.a.comp, w.a.pin), b = key(w.b.comp, w.b.pin);
      (next[a] = next[a] || []).push([b, w.id, 1]); (next[b] = next[b] || []).push([a, w.id, -1]);
    }
    for (const top of Object.keys(next)) {
      if (seen.has(top)) continue;
      const queue = [top]; seen.add(top);
      while (queue.length) {
        const x = queue.shift(); order.push(x);
        for (const [y, id, dir] of next[x]) if (!seen.has(y)) { seen.add(y); above[y] = [x, id, dir]; queue.push(y); }
      }
    }
    const below = {};
    for (const x of order) below[x] = into[x] || 0;
    for (let i = order.length - 1; i >= 0; i--) {
      const x = order[i], u = above[x];
      if (u) { below[u[0]] += below[x]; res[u[1]] = u[2] * below[x]; }
    }
    return res;
  }
  /** simulate() of the analog levels: the board at rest with these voltages (a name left out has its own value). */
  function picture(level, circuit, inputs) {
    const P = view(level, circuit, { inputs: inputs || {}, state: null }), outputs = {};
    for (const o of level.outputs) outputs[o] = P.ok ? P.volts['OUT:' + o + '.P'] : null;
    return Object.assign({ analog: true, outputs, warnings: [] }, P);
  }

  /* ======================================================================
   * 7. The numbers of a part card
   * ==================================================================== */

  /** The lines under a part's name and text: its own numbers, then what flows now (live = view().parts[id]). A player cannot
   *  see which end of a part is pin 1, so nothing here has a sign that depends on it; what is too small to matter reads 0. */
  function numbers(comp, live) {
    const type = comp.type, value = comp.value == null ? '' : show(comp.value, PARTS[type].unit);
    const own = { R: () => T('logic.card.R', { v: value }), C: () => T('logic.card.C', { v: value }), D: () => T('logic.card.D'), DZ: () => T('logic.card.DZ'),
      NPN: () => T('logic.card.NPN', { n: MODELS.NPN.p.BF }), NMOS: () => T('logic.card.NMOS', { v: value }), PMOS: () => T('logic.card.PMOS', { v: value }), INV: () => T('logic.card.INV') }[type]();
    if (!live) return [own];
    const size = (x, unit, least) => show(Math.abs(x) < least ? 0 : Math.abs(x), unit), volt = (x) => show(Math.abs(x) < 1e-3 ? 0 : x, 'V');
    if (Math.abs(live.i) > BURN) return [own, T('logic.card.liveBurn', { v: size(live.v, 'V', 1e-4) })];
    const o = { v: size(live.v, 'V', 1e-4), i: size(live.i, 'A', 1e-9), p: size(live.p, 'W', 1e-9) };
    if (type === 'INV') return [own, T('logic.card.liveINV', { a: volt(live.a), y: volt(live.v), p: o.p })];
    if (type === 'C') return [own, T('logic.card.liveC', o)];                  // no power: a capacitor gives it back
    const ends = { NPN: ['C', 'E'], NMOS: ['D', 'S'], PMOS: ['S', 'D'] }[type], lead = type === 'PMOS' ? -live.v : live.v;
    if (ends) { const [from, to] = lead < -1e-4 ? [ends[1], ends[0]] : ends; return [own, T('logic.card.liveFrom', Object.assign(o, { from, to }))]; }
    return [own, type !== 'R' && lead < -1e-4 ? T('logic.card.liveBack', o) : T('logic.card.live', o)];
  }
  /** The one line in the 零件栏: the range of the values, or the part's own numbers. */
  function range(level, type) {
    const l = steps(level, type), u = PARTS[type].unit;
    return l ? T('logic.card.steps', { from: show(l[0], u), to: show(l[l.length - 1], u), n: l.length }) : numbers({ type, value: initial(level, type) })[0];
  }

  /* ======================================================================
   * 8. The deck: header, body and footer together are a file a real SPICE accepts
   * ==================================================================== */

  const subInv = () => ['.SUBCKT INV A Y', 'MP Y A vdd vdd PMOS W=' + card(INV.wp) + ' L=' + card(L_MOS), 'MN Y A 0 0 NMOS W=' + card(INV.wn) + ' L=' + card(L_MOS), 'CA A 0 ' + card(INV.ca), 'CY Y 0 ' + card(INV.cy), '.ENDS'];
  function sourceCard(n, s) {
    const list = (name, x) => name + '(' + x.map((v) => card(v)).join(' ') + ')';
    const w = s.pulse ? list('PULSE', s.pulse) : s.sin ? list('SIN', s.sin) : 'DC ' + card(s.dc || 0);
    return s.i ? 'I' + n + ' ' + s.i + ' 0 ' + w : 'V' + n + ' ' + n + ' 0 ' + w;
  }
  function partLine(level, c, name) {
    const P = PARTS[c.type], nodes = pinsOf(c.type).map((p) => name(SPICE.pinKey(c.id, p)));
    if (P.letter === 'M') nodes.push(c.type === 'NMOS' ? '0' : 'vdd');
    const line = [c.id].concat(nodes, P.model || card(valueOf(level, c)));
    return (P.letter === 'M' ? line.concat('W=' + card(valueOf(level, c)), 'L=' + card(L_MOS)) : line).join(' ');
  }
  /** toNetlist() of the analog levels: { header, body, footer, netNames }. The first line of a deck is always its title. */
  function deck(level, circuit) {
    const an = L.analyse(level, SPICE.fullCircuit(level, circuit)), name = (k) => an.nets[an.netOfPin[k]].name;
    const parts = an.comps.filter((c) => PARTS[c.type]), locked = new Set((level.locked || []).map((c) => up(c.id)));
    const types = new Set(parts.map((c) => c.type).concat((level.loads || []).map((l) => l.type))), inv = types.has('INV');
    const note = (line) => line + ' ; ' + T('netlist.locked');
    const h = ['* ' + T('netlist.title', { tier: L.tierName(level), num: L.levelNum(level), title: level.title || level.id || '' })];
    if (level.rails === true) h.push('VDD vdd 0 DC ' + VDD);
    for (const [n, s] of sources(level)) h.push(sourceCard(n, s));
    if (inv) h.push('.GLOBAL vdd');
    for (const t of Object.keys(MODELS)) if (types.has(t) || (inv && /MOS/.test(t))) h.push(MODELS[t].card);
    if (inv) h.push(...subInv());
    for (const l of level.loads || []) if (l.type !== 'I') h.push(note([l.id, l.a, l.b, l.type === 'D' ? 'D' : card(l.value)].join(' ')));
    const body = [];
    for (const c of parts) (locked.has(up(c.id)) ? h : body).push(locked.has(up(c.id)) ? note(partLine(level, c, name)) : partLine(level, c, name));
    let v = 0;                                                // a wire from pin to pin of two named nets is a zero-volt source
    for (const n of an.nets) for (const k of n.io.slice(1)) body.push('V' + (++v) + ' ' + n.name + ' ' + L.ioNameOf(an.pinInfo[k].comp) + ' DC 0 ; ' + T('netlist.wire'));

    const a = level.analysis, outs = level.outputs.concat(level.plot.also || []).map((o) => 'V(' + o + ')').join(' '), f = [];
    if (isCurve(level)) {
      const amps = !!level.sources[a.sweep].i, plain = (x) => (amps ? card(x) : clean(x));      // volts are written out: .DC VIN 0 5 0.25
      f.push('.DC ' + (amps ? 'I' : 'V') + a.sweep + ' ' + [a.from, a.to, a.step].map(plain).join(' '), '.PLOT DC ' + outs);
    } else f.push('.TRAN ' + card(a.step) + ' ' + card(a.stop) + (a.hmax ? ' 0 ' + card(a.hmax) : '') + ' UIC', '.PLOT TRAN ' + outs);
    for (const t of level.tests) if (t.measure === 'period') f.push('.MEAS TRAN PERIOD TRIG V(' + t.of + ') VAL=2.5 RISE=2', '+ TARG V(' + t.of + ') VAL=2.5 RISE=3');
    if (!isCurve(level)) f.push('.OPTIONS RELTOL=1e-5 CSHUNT=' + card(STRAY));
    f.push('.END');
    const netNames = {};
    for (const k of an.pinKeys) netNames[k] = name(k);
    return { header: h.join('\n'), body: body.join('\n'), footer: f.join('\n'), netNames };
  }

  /* ======================================================================
   * 9. Reading it back: parseNetlist() with four more letters. Its rules and its words stay. New: a value goes to the
   *    nearest step of the level's list (a note says so), a left-out value is the one a new part has, a fixed node or
   *    length that was typed wrongly is put right (a note).
   * ==================================================================== */

  function parse(level, text, previous) {
    const errors = [], warnings = [], elements = [], vLines = [], seen = new Map();
    const err = (line, message) => errors.push({ line, message }), warn = (line, message) => warnings.push({ line, message });
    const palette = Array.isArray(level.palette) ? level.palette : null, has = (type) => !palette || palette.includes(type);
    const letters = LETTERS.filter((l) => Object.keys(PARTS).some((t) => PARTS[t].letter === l && has(t)));
    const spoken = { R: 'net.letter.R', C: 'net.letter.C', D: 'net.letter.D', Q: 'net.letter.Q', M: 'net.letter.M', X: 'net.letter.X' };
    const listed = () => letters.map((l) => T('net.letter', { letter: l, name: T(spoken[l]) })).join(T('list.sep'));
    const notAllowed = (type) => T('logic.notAllowed', { type });
    // the names on the level's own cards are taken
    const reserved = new Map([['VDD', T('net.err.nameVdd')]]);
    for (const c of (level.locked || []).concat(level.loads || [])) reserved.set(up(c.id), T('net.err.nameLocked', { name: c.id }));
    for (const [n, s] of sources(level)) if (!s.i) reserved.set('V' + up(n), T('net.err.nameInput', { name: 'V' + n, input: n }));
    let partCount = 0;

    String(text == null ? '' : text).split(/\r\n|\r|\n/).forEach((raw, i) => {
      const ln = i + 1, line = L.halfWidth(raw).replace(/;.*$/, '').trim();
      if (!line || line[0] === '*') return;
      if (line[0] === '.') { warn(ln, T('net.warn.directive', { word: line.split(/\s+/)[0] })); return; }
      if (line[0] === '+') { err(ln, T('net.err.continuation')); return; }
      const tok = line.replace(/\s*=\s*/g, '=').split(/\s+/), id = up(tok[0]), letter = id[0], size = {}, args = [], unused = [];
      for (const t of tok.slice(1)) {
        const m = /^(\w+)=(.*)$/.exec(t);
        if (!m) args.push(t); else if (letter === 'M' && /^[WL]$/i.test(m[1])) size[up(m[1])] = m[2]; else unused.push(t);
      }
      if (unused.length) warn(ln, T('net.warn.paramsAnalog', { params: unused.join(' ') }));
      if (!letters.includes(letter) && letter !== 'V') {
        const known = Object.keys(PARTS).find((t) => PARTS[t].letter === letter);
        err(ln, known ? notAllowed(known) : T('net.err.letterAnalog', { name: tok[0], list: listed() }));
        return;
      }
      if (!/^[A-Z][A-Z0-9_]*$/.test(id)) { err(ln, T('net.err.nameChars', { name: tok[0] })); return; }
      if (reserved.has(id)) { err(ln, reserved.get(id)); return; }
      if (seen.has(id)) { err(ln, T('net.err.nameTwice', { name: id, line: seen.get(id) })); return; }
      seen.set(id, ln);
      if (letter === 'V') {
        const w = L.readWire(id, args);
        if (w.error) err(ln, w.error);
        else if (L.canonNode(w.a) === L.canonNode(w.b)) warn(ln, T('net.warn.wireSame', { name: id }));
        else vLines.push({ name: id, line: ln, a: w.a, b: w.b });
        return;
      }

      partCount++;
      const word = args[args.length - 1] || '', model = up(word);
      const put = (type, value) => {
        const el = { name: id, type, line: ln, nodes: pinsOf(type).map((p, j) => [p, args[j]]) };
        if (value != null) {
          const l = steps(level, type), v = l ? l[stepNear(l, value)] : value, unit = PARTS[type].unit;
          if (Math.abs(v / value - 1) > 1e-6) warn(ln, T('net.warn.step', { name: id, value: show(value, unit), used: show(v, unit) }));
          el.value = v;
        }
        elements.push(el);
      };
      if (letter === 'R' || letter === 'C') {
        const r = letter === 'R', v = args.length === 3 ? read(word) : initial(level, letter);
        if (args.length < 2 || args.length > 3) err(ln, r ? T('net.err.resNodes', { name: id }) : T('net.err.capNodes', { name: id }));
        else if (Number.isNaN(v)) err(ln, r ? T('net.err.resValue', { name: id, word }) : T('net.err.capValue', { name: id, word }));
        else if (!(v > 0)) err(ln, r ? T('net.err.resPositive', { name: id }) : T('net.err.capPositive', { name: id }));
        else put(letter, v);
      } else if (letter === 'D' || letter === 'Q') {
        const d = letter === 'D', own = d ? ['D', 'DZ'] : ['NPN'];
        if (own.includes(model) && !has(model)) err(ln, notAllowed(model));
        else if (args.length !== (d ? 3 : 4)) err(ln, d ? T('net.err.diodeNodes', { name: id }) : T('net.err.bjtNodes', { name: id }));
        else if (!own.includes(model)) err(ln, d ? T('net.err.diodeModel', { name: id, word }) : T('net.err.bjtModel', { name: id, word }));
        else put(model);
      } else if (letter === 'M') {
        const fet = model === 'NMOS' || model === 'PMOS';
        if (fet && !has(model)) { err(ln, notAllowed(model)); return; }
        if (args.length < 4 || args.length > 5) { err(ln, T('net.err.fetNodes', { name: id })); return; }
        if (!fet) { err(ln, T('net.err.fetModel', { name: id, word })); return; }
        const bulk = model === 'NMOS' ? '0' : 'VDD', w = size.W == null ? initial(level, model) : read(size.W);
        if (!(w > 0)) { err(ln, T('net.err.width', { name: id, word: size.W })); return; }
        if (args.length === 5 && L.canonNode(args[3]) !== bulk) warn(ln, T('net.warn.bulk', { name: id, node: bulk === '0' ? '0' : 'vdd' }));
        if (size.L != null && !(Math.abs(read(size.L) / L_MOS - 1) < 1e-6)) warn(ln, T('net.warn.length', { name: id }));
        put(model, w);
      } else {
        if (!args.length) { err(ln, T('net.err.gateType', { name: id })); return; }
        const known = Object.keys(PARTS).filter((t) => PARTS[t].letter === 'X' && has(t));
        if (!known.includes(model)) { err(ln, T('net.err.unknownGateList', { word, list: known.join(T('list.sep')) })); return; }
        const pins = pinsOf(model);
        if (args.length !== pins.length + 1) err(ln, T('net.err.gateNodes', { name: id, type: model, want: pins.length, pins: pins.join(' '), got: args.length - 1 }));
        else put(model);
      }
    });
    return L.circuitFrom(level, SPICE.cloneCircuit(previous), { elements, vLines, partCount, errors, warnings });
  }

  /* ======================================================================
   * 10. What the sheet and the scan bar show
   * ==================================================================== */

  /**
   * The live line of the sheet and the faint ones of level.plot.also -> { pencil: { x: [], y: [] } | null, also: { GRID: { x, y } } }
   * A curve: four points per printed line, so that a steep step looks steep. A waveform: every step of `result`.
   * No pencil line while OUT floats or two supplies touch: the message stands on the sheet instead.
   */
  function curves(level, circuit, result) {
    const net = compile(level, circuit), n = net.net('OUT:' + level.outputs[0], 'P'), a = level.analysis, xs = [], also = {};
    const m = isCurve(level) ? 4 * (lines(level).length - 1) : 400, from = isCurve(level) ? a.from : 0, to = isCurve(level) ? a.to : a.stop;
    for (let k = 0; k <= m; k++) xs.push(from + (to - from) * k / m);
    for (const name of level.plot.also || []) also[name] = { x: xs, y: xs.map((x) => sourcesAt(level, x)[name]) };
    if (net.problems.length || net.floating[n]) return { pencil: null, also };
    if (isCurve(level)) {
      const points = E.sweep(net, xs.map((x) => sourcesAt(level, x))).points.filter((p) => p.ok);
      return { pencil: { x: xs.slice(0, points.length), y: points.map((p) => p.v[n]) }, also };
    }
    const w = result && result.wave;
    return { pencil: w && w.t.length ? { x: w.t, y: w.v.map((v) => v[n]) } : null, also };
  }

  /** Where the scan bar stands at first: the line at the supply's own value; a quarter of the time. */
  function opening(level) {
    if (!isCurve(level)) return level.analysis.stop / 4;
    const xs = lines(level), own = waveAt(level.sources[level.analysis.sweep], 0);
    return xs[near(xs, (x) => Math.abs(x - own))];
  }
  /** The scan bar's words at x: { name: 'BAT', value: '4.5 V' }. */
  const place = (level, x) => ({ name: isCurve(level) ? level.sweepLabel || level.analysis.sweep : 't', value: inUnit(x, xAxis(level)) });
  /** How the inputs are drawn: { id: 'IN:BAT', name, kind: 'battery' | 'step' | 'sine', swept }. */
  const supplies = (level) => (level.inputs || []).map((n) => {
    const s = level.sources[n];
    return { id: 'IN:' + n, name: n, kind: s.sin ? 'sine' : s.pulse ? 'step' : 'battery', swept: isCurve(level) && level.analysis.sweep === n };
  });
  /** What hangs on an output, with its word: { id: 'OUT:OUT', name: '收音机', swept } (swept: the sweep is its current). */
  const loads = (level) => (level.loadName ? level.outputs.map((n) => ({ id: 'OUT:' + n, name: level.loadName, swept: isCurve(level) && !!level.sources[level.analysis.sweep].i })) : []);

  /* ======================================================================
   * Exports
   * ==================================================================== */

  SPICE.analog = {
    run, curves, trouble, lines, opening, place, at, view, picture, supplies, loads,
    steps, step, initial, tidy, numbers, range, show, card, read, deck, parse,
    // Pick the scale once, including for the difference (e.g. 9.25 → 0.925 mW).
    inSameUnit(values, unit) {
      const u = axisUnit(Math.max(...values.map(Math.abs)), unit);
      return values.map(v => inUnit(v, u));
    },
  };
  // Internals, exposed for unit tests and debugging only (not part of the contract).
  SPICE._analog = { MODELS, PARTS, INV, VDD, L_MOS, BURN, compile, waveAt, constants, sourcesAt, measure, sayBand, axisUnit, xAxis, inUnit, topOf, valueOf };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
