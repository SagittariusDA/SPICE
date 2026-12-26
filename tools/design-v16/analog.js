/* Design v1.6/v1.7: everything of the board mode 'analog' around the solver (engine.js), as docs/DESIGN-v16-analog.md
 * §4–§6 describe it: parts and models, level + circuit -> nets, runLevel (rows, message, metrics, stars), the live
 * view (net voltages, part and wire currents), the SPICE deck and its parser, the line-printer plot as text.
 *   const A = require('./analog.js')(SPICE);
 * No DOM. What the player reads comes from strings.js (the new keys) and SPICE.I18N (the words the game has already). */
'use strict';
const E = require('./engine.js');
const S = require('./strings.js');

/* ---------------------------------------------------------------- numbers */
const SUFFIX = { t: 1e12, g: 1e9, meg: 1e6, k: 1e3, m: 1e-3, u: 1e-6, 'µ': 1e-6, 'μ': 1e-6, n: 1e-9, p: 1e-12, f: 1e-15 };
const clean = (x, d) => String(Number(x.toPrecision(d || 6)));
const minus = (s) => s.replace('-', '−');          // people read a real minus sign, a SPICE card has the hyphen
/** 4700 -> '4.7k', 1.5e-9 -> '1.5n', 1e6 -> '1meg': the way a SPICE card writes it */
function num(v, digits) {
  if (v === 0) return '0';
  const a = Math.abs(v);
  for (const [s, m] of [['meg', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['u', 1e-6], ['n', 1e-9], ['p', 1e-12], ['f', 1e-15]]) {
    if (a >= m * 0.9999995) return clean(v / m, digits) + s;
  }
  return clean(v, digits);
}
/** for people: 4700, 'Ω' -> '4.7 kΩ'; 0.0123, 'A' -> '12.3 mA' */
function show(v, unit, digits) {
  if (v === 0) return '0 ' + unit;
  const a = Math.abs(v), d = digits || 3;
  for (const [s, m] of [['M', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['µ', 1e-6], ['n', 1e-9], ['p', 1e-12]]) if (a >= m * 0.99995) return minus(clean(v / m, d)) + ' ' + s + unit;
  return '0 ' + unit;
}
/** One unit for a whole axis or column, taken from its largest value: { unit: 'mA', scale: 1e3 } */
function axisUnit(max, unit) {
  const a = Math.abs(max);
  for (const [s, m] of [['M', 1e6], ['k', 1e3], ['', 1], ['m', 1e-3], ['µ', 1e-6], ['n', 1e-9], ['p', 1e-12]]) if (a >= m * 0.99995) return { unit: s + unit, scale: 1 / m };
  return { unit, scale: 1 };
}
const inUnit = (v, u) => minus(clean(Number((v * u.scale).toPrecision(6)), 4)) + ' ' + u.unit;
/** SPICE number: suffix T G MEG K M U N P F (any case, µ too), then an optional unit; NaN when it is not a number */
function parseNum(tok) {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|[tgkmunpfµμ])?(?:ohms?|Ω|hz|[vafsm])?$/i.exec(String(tok));
  return m ? Number(m[1]) * (m[2] ? SUFFIX[m[2].toLowerCase()] : 1) : NaN;
}

/* ---------------------------------------------------------------- models and parts */
const jn = (o) => Object.assign(o, { vcrit: E.vcritOf(o.IS) });
const MODELS = {
  D: { card: '.MODEL D D(IS=1e-14)', p: jn({ IS: 1e-14 }) },
  DZ: { card: '.MODEL DZ D(IS=1e-14 BV=5.1 IBV=5m)', p: jn({ IS: 1e-14, BV: 5.1, IBV: 5e-3 }) },
  NPN: { card: '.MODEL NPN NPN(IS=1e-14 BF=100 BR=1)', p: jn({ IS: 1e-14, BF: 100, BR: 1 }) },
  NMOS: { card: '.MODEL NMOS NMOS(VTO=0.7 KP=50u LAMBDA=0.02)', p: { VTO: 0.7, KP: 50e-6, LAMBDA: 0.02 } },
  PMOS: { card: '.MODEL PMOS PMOS(VTO=-0.7 KP=20u LAMBDA=0.02)', p: { VTO: -0.7, KP: 20e-6, LAMBDA: 0.02 } },
};
const BULK = jn({ IS: 1e-14 });            // the bulk junctions SPICE's MOS1 has by default
const L_MOS = 10e-6;                       // every channel is 10 µm long: the player picks the width
const INV = { wp: 100e-6, wn: 40e-6, ca: 4e-12, cy: 16e-12 };   // the sub-circuit can-6 hands over: 40 : 100 µm, 20 pF in all, 50 ns per stage in a ring
const VDD = 5;
const BURN = 10;                           // A: no part of the game stands more
const BEATS = 8;                           // a waveform that rises through 2.5 V more often than this is not computed to its end:
                                           // it is too fast for the paper, and its period is known by then
const STRAY = 0.1e-12;                     // F, from every net to GND in a transient (.OPTIONS CSHUNT=0.1p): real wires have it, and
                                           // it keeps the equations solvable when only capacitors hold a net
// name, desc: what the 零件栏 and the part card say in this mode (R, NMOS, PMOS keep their 0/1 text in mode 'switch')
const PARTS = {
  R: { name: '电阻', desc: '电流 = 两端的电压 ÷ 阻值。阻值越大，电流越小，耗费的电也越少。', letter: 'R', pins: ['1', '2'], unit: 'Ω', at: { 1: [0, -40], 2: [0, 40] }, rect: [-13, -26, 13, 26] },
  C: { name: '电容', desc: '存电的小桶：灌进电流时两端电压慢慢上升，放出电流时慢慢下降，容量越大变化越慢。不动的直流电压过不去。', letter: 'C', pins: ['1', '2'], unit: 'F', at: { 1: [0, -40], 2: [0, 40] }, rect: [-18, -26, 18, 26] },
  D: { name: '二极管', desc: '单行道：A 端比 K 端高出约 0.7 V 才导通，反过来就会堵死。', letter: 'D', pins: ['A', 'K'], model: 'D', at: { A: [-40, 0], K: [40, 0] }, rect: [-26, -16, 26, 16] },
  DZ: { name: '稳压管', desc: '正向接法和普通二极管一样。反向接时，K 端比 A 端高出 5.1 V 才导通，把多出来的电压压住。', letter: 'D', pins: ['A', 'K'], model: 'DZ', at: { K: [0, -40], A: [0, 40] }, rect: [-18, -26, 18, 26] },
  NPN: { name: '三极管', desc: '基极 B 进一份小电流，集电极 C 就放过一百份大电流，一起从发射极 E 流出去。导通时 B 比 E 高约 0.7 V。', letter: 'Q', pins: ['C', 'B', 'E'], model: 'NPN', at: { C: [20, -40], B: [-40, 0], E: [20, 40] }, rect: [-26, -28, 28, 28] },
  NMOS: { name: 'N 型晶体管', desc: '栅极 G 比源极 S 高出 0.7 V 才开始导通。电压高得越多、沟道越宽，下拉得就越狠。', letter: 'M', pins: ['D', 'G', 'S'], model: 'NMOS', unit: 'm', at: { D: [20, -40], G: [-40, 0], S: [20, 40] }, rect: [-26, -28, 28, 28] },
  PMOS: { name: 'P 型晶体管', desc: '和 NMOS 相反：栅极 G 比源极 S 低 0.7 V 以上才导通。在同样宽度下，驱动力只有 NMOS 的五分之二。', letter: 'M', pins: ['D', 'G', 'S'], model: 'PMOS', unit: 'm', at: { S: [20, -40], G: [-40, 0], D: [20, 40] }, rect: [-26, -28, 28, 28] },
  INV: { name: '反相器', desc: '「翻转点」那一关造出的反相器：输入过了 2.5 V 输出就会翻转。每经过一只大约耽误 50 ns。', letter: 'X', pins: ['A', 'Y'], at: { A: [-60, 0], Y: [60, 0] }, rect: [-40, -30, 40, 30] },
};

module.exports = function build(SPICE) {
  // a new string by its key, or one the game has already
  const T = (key, params) => (S[key] != null ? SPICE.I18N.format(S[key], params) : SPICE.I18N.t(key, params));
  const natural = (a, b) => {
    const x = /^(\D*)(\d*)(.*)$/.exec(a), y = /^(\D*)(\d*)(.*)$/.exec(b);
    return x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : (+x[2] - +y[2]) || (a < b ? -1 : a > b ? 1 : 0);
  };

  /* -------------------------------------------------------------- the fixed parts of the board */
  const FIXED_RECT = { IN: [-45, -20, 20, 20], OUT: [-20, -28, 45, 28], VDD: [-110, -8, 110, 8], GND: [-20, -8, 20, 20] };
  const FIXED_PIN = { IN: [60, 0], OUT: [-60, 0], VDD: [0, 24], GND: [0, -24] };
  function fixedComps(lv) {
    const spread = (i, n) => (n === 1 ? 300 : 120 + (360 * i) / (n - 1));
    const at = (id, x, y) => { const o = (lv.layout || {})[id]; return o ? { x: o.x, y: o.y } : { x, y }; };
    const r = [];
    lv.inputs.forEach((n, i) => r.push(Object.assign({ id: 'IN:' + n, type: 'IN', name: n }, at('IN:' + n, 70, spread(i, lv.inputs.length)))));
    lv.outputs.forEach((n, i) => r.push(Object.assign({ id: 'OUT:' + n, type: 'OUT', name: n }, at('OUT:' + n, 930, spread(i, lv.outputs.length)))));
    if (lv.rails === true) r.push(Object.assign({ id: 'VDD', type: 'VDD', name: 'VDD' }, at('VDD', 500, 40)));
    r.push(Object.assign({ id: 'GND', type: 'GND', name: 'GND' }, at('GND', 500, 560)));
    return r;
  }
  const pinsOf = (c) => (FIXED_PIN[c.type] ? ['P'] : PARTS[c.type].pins);
  const pinAt = (c, p) => { const o = FIXED_PIN[c.type] || PARTS[c.type].at[p]; return [c.x + o[0], c.y + o[1]]; };

  /* -------------------------------------------------------------- waves of the level's sources */
  function waveAt(s, t) {
    if (s.pulse) {
      const [v1, v2, td, tr] = s.pulse;
      return t <= td ? v1 : t >= td + tr ? v2 : v1 + (v2 - v1) * (t - td) / tr;
    }
    if (s.sin) { const [vo, va, f] = s.sin; return vo + va * Math.sin(2 * Math.PI * f * t); }
    return s.dc || 0;
  }
  const cornersOf = (s) => (s.pulse ? [s.pulse[2], s.pulse[2] + s.pulse[3]] : []);
  const constants = (lv) => { const o = {}; for (const [n, s] of Object.entries(lv.sources || {})) o[n] = waveAt(s, 0); return o; };

  /* -------------------------------------------------------------- level + circuit -> nets and elements */
  function compile(lv, circ) {
    const fixed = fixedComps(lv);
    const mine = circ.comps.slice().sort((a, b) => natural(a.id, b.id));
    const comps = fixed.concat(mine), byId = new Map(comps.map((c) => [c.id, c]));
    const keys = [], index = new Map();
    for (const c of comps) for (const p of pinsOf(c)) { index.set(c.id + '.' + p, keys.length); keys.push({ c, p, key: c.id + '.' + p }); }
    const up = keys.map((_, i) => i);
    const find = (i) => { while (up[i] !== i) { up[i] = up[up[i]]; i = up[i]; } return i; };
    const join = (a, b) => { a = find(a); b = find(b); if (a !== b) up[Math.max(a, b)] = Math.min(a, b); };
    for (const w of circ.wires) {
      const a = index.get(w.a.comp + '.' + w.a.pin), b = index.get(w.b.comp + '.' + w.b.pin);
      if (a != null && b != null) join(a, b);
    }
    const netOf = new Map(), nets = [];
    keys.forEach((k, i) => { const r = find(i); if (!netOf.has(r)) { netOf.set(r, nets.length); nets.push({ pins: [], drivers: [] }); } nets[netOf.get(r)].pins.push(k.key); });
    const netOfPin = {}; keys.forEach((k, i) => { netOfPin[k.key] = netOf.get(find(i)); });
    // GND and VDD have a net even when nothing is wired to them (hidden bulk, inverter supply)
    const gnd = netOfPin['GND.P'];
    let vdd = lv.rails === true ? netOfPin['VDD.P'] : null;
    const problems = [], fixedNets = [];
    for (const c of fixed) {
      const n = netOfPin[c.id + '.P'];
      const d = c.type === 'GND' ? { name: 'GND', volt: 0 } : c.type === 'VDD' ? { name: 'VDD', volt: VDD } : c.type === 'IN' ? { name: c.name, src: c.name } : null;
      if (d) nets[n].drivers.push(d);
    }
    nets.forEach((net, n) => {
      const ds = net.drivers;
      if (ds.length > 1) {
        const g = ds.find((d) => d.name === 'GND'), o = ds.filter((d) => d !== g);
        problems.push({ code: 'short', nets: [n], message: g ? T('sim.analog.shortGnd', { a: o[0].name }) : T('sim.analog.shortTwo', { a: o[0].name, b: o[1].name }) });
      }
      if (ds.length) { const d = ds[0]; fixedNets.push({ net: n, volt: d.volt, src: d.volt == null ? d.src : null, name: d.name }); }
    });
    // elements, in the order of the ids
    const el = [];
    const outNet = (name) => (name === '0' ? gnd : name === 'vdd' ? vdd : netOfPin['OUT:' + name + '.P']);
    const mos = (id, type, d, g, s, w) => { const m = MODELS[type].p; el.push({ k: 'M', id, d, g, s, b: type === 'NMOS' ? gnd : vdd, p: type === 'NMOS' ? 1 : -1, beta: m.KP * w / L_MOS, vto: m.VTO, lambda: m.LAMBDA, bulk: BULK }); };
    for (const c of mine) {
      const P = (p) => netOfPin[c.id + '.' + p];
      if (c.type === 'R') el.push({ k: 'R', id: c.id, a: P('1'), b: P('2'), g: 1 / c.value });
      else if (c.type === 'C') el.push({ k: 'C', id: c.id, a: P('1'), b: P('2'), c: c.value });
      else if (c.type === 'D' || c.type === 'DZ') el.push({ k: 'D', id: c.id, a: P('A'), b: P('K'), m: MODELS[c.type].p });
      else if (c.type === 'NPN') el.push({ k: 'Q', id: c.id, c: P('C'), b: P('B'), e: P('E'), m: MODELS.NPN.p });
      else if (c.type === 'NMOS' || c.type === 'PMOS') mos(c.id, c.type, P('D'), P('G'), P('S'), c.value);
      else if (c.type === 'INV') {
        mos(c.id + '.MP', 'PMOS', P('Y'), P('A'), vdd, INV.wp); mos(c.id + '.MN', 'NMOS', P('Y'), P('A'), gnd, INV.wn);
        el.push({ k: 'C', id: c.id + '.CA', a: P('A'), b: gnd, c: INV.ca }, { k: 'C', id: c.id + '.CY', a: P('Y'), b: gnd, c: INV.cy });
      }
    }
    for (const l of lv.loads || []) {
      const a = outNet(l.a), b = outNet(l.b);
      if (l.type === 'R') el.push({ k: 'R', id: l.id, a, b, g: 1 / l.value, load: true });
      else if (l.type === 'C') el.push({ k: 'C', id: l.id, a, b, c: l.value, load: true });
      else if (l.type === 'I') el.push({ k: 'I', id: l.id, a, b, src: l.src, load: true });
      else if (l.type === 'D') el.push({ k: 'D', id: l.id, a, b, m: MODELS.D.p, load: true });
    }
    // floating nets: no way for a current from a source or GND (a capacitor counts only in a transient)
    const tran = lv.analysis.type === 'tran';
    const g = nets.map((_, i) => i), gf = (i) => { while (g[i] !== i) { g[i] = g[g[i]]; i = g[i]; } return i; };
    const link = (a, b) => { a = gf(a); b = gf(b); if (a !== b) g[Math.max(a, b)] = Math.min(a, b); };
    for (const e of el) {
      if (e.k === 'R' || e.k === 'D') link(e.a, e.b);
      else if (e.k === 'Q') { link(e.b, e.e); link(e.b, e.c); } else if (e.k === 'M') link(e.d, e.s);
      else if (e.k === 'C' && tran && !/\.C[AY]$/.test(e.id) && !e.load) link(e.a, e.b);   // the player's own capacitors
    }
    const live = new Set(fixedNets.map((f) => gf(f.net)));
    const floating = nets.map((_, i) => !live.has(gf(i)));
    // free nets, only those an element touches (a loose wire end is nobody's unknown)
    const isFixed = new Set(fixedNets.map((f) => f.net)), used = new Set();
    for (const e of el) for (const p of ['a', 'b', 'c', 'd', 'g', 's', 'e']) if (e.k !== 'R' || p !== 'g') { if (e.k === 'C' && p === 'c') continue; if (Number.isInteger(e[p])) used.add(e[p]); }
    // in a DC curve a floating group carries no current at all: every net of it stays at 0 V and is not solved for
    const freeNets = nets.map((_, i) => i).filter((i) => !isFixed.has(i) && used.has(i) && (tran || !floating[i]));
    const free = new Int32Array(nets.length).fill(-1); freeNets.forEach((n, i) => { free[n] = i; });
    if (tran) for (const n of freeNets) el.push({ k: 'C', id: '~' + n, a: n, b: gnd, c: STRAY, stray: true });
    // names, as toNetlist gives them: 0, vdd, the IO name, then N1, N2 …
    let k = 0;
    nets.forEach((net) => {
      const io = net.pins.map((p) => byId.get(p.slice(0, p.lastIndexOf('.')))).filter((c) => FIXED_PIN[c.type]);
      const first = io.find((c) => c.type === 'GND') || io.find((c) => c.type === 'VDD') || io[0];
      net.name = !first ? (net.pins.length > 1 ? 'N' + (++k) : null) : first.type === 'GND' ? '0' : first.type === 'VDD' ? 'vdd' : first.name;
      net.io = io.map((c) => (c.type === 'GND' ? '0' : c.type === 'VDD' ? 'vdd' : c.name));
    });
    let nc = 0; nets.forEach((net) => { if (net.name == null) net.name = 'NC' + (++nc); });
    return { n: freeNets.length, nets: nets.length, free, freeNets, fixed: fixedNets, el, info: nets, netOfPin, floating, problems, comps, mine, gnd, vdd };
  }

  /* -------------------------------------------------------------- run: rows, verdict, metrics, stars */
  const fmtV = (v, d) => (Math.abs(v) < 0.005 && !d ? '0' : minus(clean(Number(v.toFixed(d || 2)), 6)));
  /** A band and a value outside it, in the same few digits, as many as it takes to see that the value is outside:
   *  [「应在 2.6–3.4 V」, '2.56']. An edge beyond the supplies (0 V, or `top`) is not printed: 「应低于 0.5 V」. */
  function sayBand(b, v, unit, f, top) {
    for (let d = 2; ; d++) {
      const lo = Number(b[0].toFixed(d)), hi = Number(b[1].toFixed(d)), x = Number(v.toFixed(d));
      if (d < 5 && x >= lo && x <= hi) continue;
      const key = v > b[1] && b[0] < 0 && b[1] > 0 ? 'under' : v < b[0] && b[1] > top ? 'over' : 'in';
      return [T('run.analog.' + key, { lo: f(lo, d), hi: f(hi, d), unit }), f(x, d)];
    }
  }
  const topOf = (lv) => (lv.rails === true ? VDD : Math.max(...Object.values(lv.sources || {}).map((s) => (s.i ? 0 : s.pulse ? Math.max(s.pulse[0], s.pulse[1]) : s.sin ? s.sin[0] + s.sin[1] : s.dc || 0))));
  /** the unit of the panel's first column */
  const xAxis = (lv) => (lv.analysis.type === 'tran' ? axisUnit(lv.analysis.stop, 's') : axisUnit(Math.max(Math.abs(lv.analysis.from), Math.abs(lv.analysis.to)), lv.sources[lv.analysis.sweep].i ? 'A' : 'V'));
  function edgesOf(res, net, level) {
    const up = [], down = [];
    for (let k = 1; k < res.t.length; k++) {
      const a = res.v[k - 1][net], b = res.v[k][net];
      if ((a < level) !== (b < level)) (b > a ? up : down).push(res.t[k - 1] + (res.t[k] - res.t[k - 1]) * (level - a) / (b - a));
    }
    return { up, down };
  }
  /** period, duty, high, low of a free-running output, between its second and third rising edge (the deck's .MEAS card
   *  says the same); null when it does not keep going */
  function measure(res, net, tstop) {
    const { up, down } = edgesOf(res, net, VDD / 2);
    if (up.length < 3) return null;
    const a = up[1], b = up[2], period = b - a;
    if (tstop - up[up.length - 1] > 1.6 * period) return null;  // it stopped
    const d = down.find((x) => x > a && x < b);
    let high = -Infinity, low = Infinity;
    for (let i = 0; i < res.t.length; i++) if (res.t[i] >= a && res.t[i] <= b) { high = Math.max(high, res.v[i][net]); low = Math.min(low, res.v[i][net]); }
    return { period, duty: d == null ? null : (d - a) / period, high, low, edges: up.length };
  }
  const TOL = 1e-6;                                             // V: rounding never decides a verdict
  function runLevel(lv, circ, opts) {
    const o = opts || {}, net = o.net || compile(lv, circ), out = { passed: false, errors: [], rows: [], firstFail: -1, named: -1, metrics: { parts: circ.comps.length, power: null }, par: lv.par || null, stars: 0, stats: {} };
    if (net.problems.length) { out.errors = net.problems.map((p) => p.message); out.message = out.errors[0]; return out; }
    const an = lv.analysis, base = constants(lv), outs = lv.outputs;
    const judge = (row, actual, floatOut) => {
      const bad = [];
      for (const n of outs) {
        const b = row.expected[n];
        if (b == null) continue;
        if (actual[n] == null || actual[n] < b[0] - TOL || actual[n] > b[1] + TOL) bad.push(n);
      }
      const r = { inputs: row.inputs, t: row.t, expected: row.expected, actual, passed: bad.length === 0, message: '', bad, off: 0 };
      if (bad.length) {
        r.off = Math.max(...bad.map((n) => { const b = row.expected[n], v = actual[n]; return v == null ? Infinity : Math.max(b[0] - v, v - b[1]) / (b[1] - b[0]); }));   // how far out, in widths of the band
        const n = bad[0], b = row.expected[n];
        if (floatOut.has(n)) r.message = T('run.analog.floating', { out: n });
        else {
          const [band, v] = sayBand(b, actual[n], 'V', fmtV, topOf(lv));
          r.message = row.t != null ? T('run.analog.timeRow', { at: inUnit(row.t, xAxis(lv)), out: n, band, v }) : T('run.analog.dcRow', { x: lv.sweepLabel || an.sweep, at: inUnit(row.inputs[an.sweep], xAxis(lv)), out: n, band, v });
        }
      }
      return r;
    };
    const outNets = {}; outs.forEach((n) => { outNets[n] = net.netOfPin['OUT:' + n + '.P']; });
    const floatOut = new Set(outs.filter((n) => net.floating[outNets[n]]));
    const read = (v) => { const r = {}; outs.forEach((n) => { r[n] = floatOut.has(n) ? null : v[outNets[n]]; }); return r; };
    if (an.type === 'dc') {
      const rows = lv.tests.map((t) => Object.assign({}, base, t.inputs));
      const res = E.sweep(net, rows);
      out.curve = res;                                              // also when a part burns at some lines: the board shows the others
      out.stats = { iters: res.iters, hard: res.points.filter((p) => p.how && p.how !== 'newton').length };
      let p = 0;
      for (const pt of res.points) { const id = pt.ok ? burnt(pt.i) : null; if (id) { out.errors = [T('sim.analog.burn', { id })]; out.message = out.errors[0]; return out; } }
      res.points.forEach((pt, k) => {
        if (!pt.ok) { out.rows.push({ inputs: lv.tests[k].inputs, expected: lv.tests[k].expected, actual: {}, passed: false, bad: outs, message: T('sim.analog.noConv') }); return; }
        out.rows.push(judge(lv.tests[k], read(pt.v), floatOut)); p += pt.power / res.points.length;
      });
      for (let k = res.points.length; k < lv.tests.length; k++) out.rows.push({ inputs: lv.tests[k].inputs, expected: lv.tests[k].expected, actual: {}, passed: false, bad: outs, message: T('sim.analog.noConv') });
      out.metrics.power = res.ok ? p : null;
    } else {
      const corners = [].concat(...Object.values(lv.sources || {}).map(cornersOf));
      const src = {}, names = Object.keys(lv.sources || {});
      const srcAt = (t) => { for (const n of names) src[n] = waveAt(lv.sources[n], t); return src; };
      const last = outs.map(() => 0), beats = outs.map(() => 0);
      const watch = (t, v) => { let stop = false; outs.forEach((n, i) => { const x = v[outNets[n]]; if (last[i] < VDD / 2 && x >= VDD / 2 && ++beats[i] > BEATS) stop = true; last[i] = x; }); return stop; };
      const res = E.tran(net, srcAt, an.stop, Object.assign({ hmax: an.hmax || an.stop / 100, corners, stops: lv.tests.filter((t) => t.t != null).map((t) => t.t), watch }, o.tran));
      if (res.why === 'watch') res.why = 'steps';
      out.stats = { iters: res.iters, steps: res.steps, rejected: res.rejected };
      out.wave = res;
      const tEnd = res.t.length ? res.t[res.t.length - 1] : 0;
      if (res.t.length && res.energy / Math.max(tEnd, 1e-30) > 100) { out.errors = [T('sim.analog.burn', { id: burnt([...res.peak].map((x) => [x])) || net.el[0].id.split('.')[0] })]; out.message = out.errors[0]; return out; }
      // no two whole periods: is everything at rest, or is something still on its way? What a net still has to go is guessed
      // from its last two tenths as if it came to rest exponentially: a latch has under 10 mV left, a very slow clock volts
      const resting = () => net.freeNets.every((n) => { const [a, b, c] = [0.8, 0.9, 1].map((f) => E.at(res, n, f * tEnd)), d = Math.abs(c - b), r = d / Math.abs(b - a); return d < 1e-5 || (d < 0.01 && r < 0.95 && d * r / (1 - r) < 0.01); });
      const m = {};
      for (const row of lv.tests) if (row.measure && !(row.of in m)) m[row.of] = floatOut.has(row.of) ? null : measure(res, outNets[row.of], tEnd);
      // stopped early (it turns far too fast for the paper): a period that is known all the same makes the better message
      if (!res.ok && !(res.why === 'steps' && Object.values(m).some((x) => x))) { out.errors = [T(res.why === 'steps' ? 'sim.analog.tooFast' : 'sim.analog.noConv')]; out.message = out.errors[0]; return out; }
      if (res.ok) out.metrics.power = res.power;
      for (const row of lv.tests) {
        if (row.measure) {
          const n = row.of, v = m[n] ? m[n][row.measure] : null, b = row.expected;
          const okRow = v != null && v >= b[0] - 1e-12 && v <= b[1] + 1e-12;
          const time = row.measure === 'period', ax = time ? xAxis(lv) : { unit: 'V', scale: 1 };
          const said = okRow || v == null ? null : sayBand([b[0] * ax.scale, b[1] * ax.scale], v * ax.scale, ax.unit, fmtV, time ? Infinity : topOf(lv));
          out.rows.push({ measure: row.measure, of: n, expected: b, actual: v, passed: okRow, bad: okRow ? [] : [n],
            message: okRow ? '' : floatOut.has(n) ? T('run.analog.floating', { out: n }) : v == null ? (resting() ? T('run.analog.still', { out: n, v: fmtV(E.at(res, outNets[n], an.stop)) }) : T('run.analog.slow', { out: n, span: inUnit(an.stop, xAxis(lv)) })) : T('run.analog.measured', { out: n, name: T('run.analog.' + row.measure), band: said[0], v: said[1] + ' ' + ax.unit }) });
        } else out.rows.push(judge(row, row.t <= tEnd * (1 + 1e-9) ? sampleAt(res, row.t) : {}, floatOut));
      }
      out.measures = m;
    }
    function burnt(cur) { return burntOf(net, cur); }
    function sampleAt(res, t) { const r = {}; for (const n of outs) r[n] = floatOut.has(n) ? null : E.at(res, outNets[n], t); return r; }
    out.firstFail = out.rows.findIndex((r) => !r.passed);
    out.passed = out.firstFail < 0 && !out.errors.length;
    if (!out.passed && !out.message) {
      // the row the message names: the one farthest out (the first of equals). The first failing row of a sweep
      // that starts at 0 V is only the smallest of the errors; a measured row (the period) speaks before all others
      const m = out.rows.findIndex((r) => r.measure && !r.passed), most = Math.max(...out.rows.map((r) => (r.passed ? 0 : r.off || 0)));
      out.named = m >= 0 ? m : out.rows.findIndex((r) => !r.passed && !(r.off < 0.999 * most));
      out.message = out.rows[out.named].message;
    }
    out.stars = out.passed ? starsFor(lv, out.metrics) : 0;
    return out;
  }
  /** A pass plus one star each for part count and average power within par. */
  function starsFor(lv, m) { return 1 + Number(m.parts <= lv.par.parts) + Number(m.power <= lv.par.power * (1 + 1e-9)); }
  /** the part with the largest current, when that is more than BURN: a short in all but name */
  function burntOf(net, cur) { let id = null, most = BURN; cur.forEach((i, k) => { const a = Math.max(...i.map(Math.abs)); if (a > most) { most = a; id = net.el[k].id.split('.')[0]; } }); return id; }

  /* -------------------------------------------------------------- the live board: volts at pins, amps in parts and wires */
  function view(lv, circ, src, state) {
    const net = compile(lv, circ), s = new E.Solver(net);
    let v, cur, how = null;
    if (net.problems.length) return { ok: false, message: net.problems[0].message, nets: net.problems[0].nets, net };
    if (state) { v = state.v; s.v.set(v); cur = s.currents(src, state.capI || null); }
    else { how = s.dc(Object.assign(constants(lv), src)); if (!how) return { ok: false, message: T('sim.analog.noConv'), net }; v = s.v.slice(); cur = s.currents(Object.assign(constants(lv), src), null); }
    const into = {}, stray = {};                                  // current from the net into each pin of a part; and into the net's stray capacitance
    const add = (key, i) => { into[key] = (into[key] || 0) + i; };
    const parts = {};
    net.el.forEach((e, k) => {
      const i = cur[k], c = net.mine.find((x) => x.id === e.id);
      if (c) {
        if (e.k === 'Q') { add(c.id + '.C', i[0]); add(c.id + '.B', i[1]); add(c.id + '.E', i[2]); parts[c.id] = { v: v[e.c] - v[e.e], i: i[0], ib: i[1] }; }
        else if (e.k === 'M') { add(c.id + '.D', i[0]); add(c.id + '.S', -i[0]); parts[c.id] = { v: v[e.d] - v[e.s], i: i[0] }; }
        else { const [p, q] = PARTS[c.type].pins; add(c.id + '.' + p, i[0]); add(c.id + '.' + q, -i[0]); parts[c.id] = { v: v[e.a] - v[e.b], i: i[0] }; }
        parts[c.id].p = parts[c.id].v * parts[c.id].i;
      } else if (e.load) { const o = lv.outputs.find((n) => net.netOfPin['OUT:' + n + '.P'] === e.a || net.netOfPin['OUT:' + n + '.P'] === e.b); if (o) add('OUT:' + o + '.P', net.netOfPin['OUT:' + o + '.P'] === e.a ? i[0] : -i[0]); }
      else if (e.stray) stray[e.a] = i[0];
      else {                                                      // inside an INV
        const id = e.id.split('.')[0]; if (e.k === 'M') add(id + '.Y', i[0]); else add(id + (e.id.endsWith('CA') ? '.A' : '.Y'), i[0]);
        const q = parts[id] || (parts[id] = { a: v[net.netOfPin[id + '.A']], v: v[net.netOfPin[id + '.Y']], i: 0, p: 0 });
        if (e.k === 'M') { q.i -= i[0]; q.p += (v[e.d] - v[e.s]) * i[0]; }                                        // i: out of Y, from its transistors
      }
    });
    // sources take up what is left at their net (KCL), so the currents of a net always sum to zero
    for (const f of net.fixed) {
      const pins = net.info[f.net].pins, sum = pins.reduce((a, p) => a + (into[p] || 0), 0);
      const key = pins.find((p) => /^(IN:|VDD|GND)/.test(p)); into[key] = (into[key] || 0) - sum;
    }
    // wires: a net's wires as a tree; the current of a wire is the sum behind it. Wires that close a loop carry none.
    const wires = {}, adj = {};
    const treeUp = {}, order = [], seen = new Set();
    circ.wires.forEach((w) => { wires[w.id] = 0; const a = w.a.comp + '.' + w.a.pin, b = w.b.comp + '.' + w.b.pin; (adj[a] = adj[a] || []).push([b, w, 1]); (adj[b] = adj[b] || []).push([a, w, -1]); });
    for (const root of Object.keys(adj)) {
      if (seen.has(root)) continue;
      const q = [root]; seen.add(root);
      while (q.length) { const x = q.shift(); order.push(x); for (const [y, w, dir] of adj[x]) if (!seen.has(y)) { seen.add(y); treeUp[y] = [x, w, dir]; q.push(y); } }
    }
    const below = {}; for (const x of order) below[x] = into[x] || 0;
    for (let i = order.length - 1; i >= 0; i--) { const x = order[i], u = treeUp[x]; if (!u) continue; below[u[0]] += below[x]; wires[u[1].id] = u[2] * below[x]; }   // + = from a to b
    const volts = {}; for (const key of Object.keys(net.netOfPin)) { const n = net.netOfPin[key]; volts[key] = net.floating[n] ? null : v[n]; }
    const hot = burntOf(net, cur), power = hot ? null : s.power(Object.assign(constants(lv), src), state ? state.capI || null : null);
    return Object.assign({ ok: true, how, volts, parts, wires, into, stray, power, net }, hot ? { burnt: hot, message: T('sim.analog.burn', { id: hot }) } : {});
  }

  /** The numbers a part's card shows: the fixed ones, then the live ones of view().parts[id] (when the board has them) */
  /** the lines of a part card: its own numbers, then what flows now. A player cannot see which end of a part is pin 1, so
   *  nothing here has a sign that depends on it; what is too small to matter reads 0. */
  function cardNumbers(c, live) {
    const f = T('logic.card.' + c.type, { v: c.value == null ? '' : show(c.value, PARTS[c.type].unit), n: MODELS.NPN.p.BF });
    if (!live) return [f];
    const size = (x, unit, least) => show(Math.abs(x) < least ? 0 : Math.abs(x), unit), level = (x) => show(Math.abs(x) < 1e-3 ? 0 : x, 'V');
    if (Math.abs(live.i) > BURN) return [f, T('logic.card.liveBurn', { v: size(live.v, 'V', 1e-4) })];
    const o = { v: size(live.v, 'V', 1e-4), i: size(live.i, 'A', 1e-9), p: size(live.p, 'W', 1e-9) };
    if (c.type === 'INV') return [f, T('logic.card.liveINV', { a: level(live.a), y: level(live.v), p: o.p })];
    if (c.type === 'C') return [f, T('logic.card.liveC', o)];     // no power: a capacitor gives it back
    const ends = { NPN: ['C', 'E'], NMOS: ['D', 'S'], PMOS: ['S', 'D'] }[c.type], lead = c.type === 'PMOS' ? -live.v : live.v;
    if (ends) { const [from, to] = lead < -1e-4 ? [ends[1], ends[0]] : ends; return [f, T('logic.card.liveFrom', Object.assign(o, { from, to }))]; }
    return [f, T(c.type !== 'R' && lead < -1e-4 ? 'logic.card.liveBack' : 'logic.card.live', o)];
  }
  /** The step of a transient nearest to time t, as `state` for view(): voltages and capacitor currents that belong together
   *  (a straight line between two steps would not obey Kirchhoff). */
  function stepAt(res, t) {
    let k = 0; while (k + 1 < res.t.length && Math.abs(res.t[k + 1] - t) <= Math.abs(res.t[k] - t)) k++;
    return { t: res.t[k], v: res.v[k], capI: res.ic[k] };
  }

  /* -------------------------------------------------------------- the deck */
  function subInv() { return ['.SUBCKT INV A Y', 'MP Y A vdd vdd PMOS W=' + num(INV.wp) + ' L=' + num(L_MOS), 'MN Y A 0 0 NMOS W=' + num(INV.wn) + ' L=' + num(L_MOS), 'CA A 0 ' + num(INV.ca), 'CY Y 0 ' + num(INV.cy), '.ENDS']; }
  function srcCard(n, s) {
    const w = s.pulse ? 'PULSE(' + s.pulse.map((x) => num(x)).join(' ') + ')' : s.sin ? 'SIN(' + s.sin.map((x) => num(x)).join(' ') + ')' : 'DC ' + num(s.dc || 0);
    return s.i ? 'I' + n + ' ' + s.i + ' 0 ' + w : 'V' + n + ' ' + n + ' 0 ' + w;
  }
  function elementLine(c, name) {
    const P = PARTS[c.type], nodes = P.pins.map((p) => name(c.id + '.' + p));
    if (c.type === 'R' || c.type === 'C') return [c.id].concat(nodes, num(c.value)).join(' ');
    if (P.letter === 'M') return [c.id].concat(nodes, c.type === 'NMOS' ? '0' : 'vdd', c.type, 'W=' + num(c.value), 'L=' + num(L_MOS)).join(' ');
    if (P.letter === 'X') return [c.id].concat(nodes, c.type).join(' ');
    return [c.id].concat(nodes, P.model).join(' ');
  }
  /** header, body, footer: together a file a real SPICE accepts. The first line of a deck is always its title. */
  function deck(lv, circ, tierName) {
    const net = compile(lv, circ), name = (key) => net.info[net.netOfPin[key]].name;
    const types = new Set(circ.comps.map((c) => c.type).concat((lv.loads || []).map((l) => l.type)));
    const h = ['* SPICE：静电纪元 —— ' + (tierName || lv.tier.toUpperCase()) + ' ' + String(lv.num).padStart(2, '0') + ' · ' + lv.title];
    if (lv.rails === true) h.push('VDD vdd 0 DC ' + VDD);
    for (const [n, s] of Object.entries(lv.sources || {})) h.push(srcCard(n, s));
    if (types.has('INV')) h.push('.GLOBAL vdd');
    for (const t of ['D', 'DZ', 'NPN', 'NMOS', 'PMOS']) if (types.has(t) || (types.has('INV') && /MOS/.test(t))) h.push(MODELS[t].card);
    if (types.has('INV')) h.push(...subInv());
    for (const l of lv.loads || []) if (l.type !== 'I') h.push([l.id, l.a, l.b, l.type === 'D' ? 'D' : num(l.value)].join(' ') + ' ; ' + T('netlist.locked'));
    const body = net.mine.map((c) => elementLine(c, name));
    let v = 0;
    for (const x of net.info) for (const other of x.io.slice(1)) body.push('V' + (++v) + ' ' + x.name + ' ' + other + ' DC 0');
    const an = lv.analysis, f = [], outs = lv.outputs.concat(lv.plot.also || []).map((o) => 'V(' + o + ')').join(' ');
    const amps = an.sweep && lv.sources[an.sweep].i, plain = (x) => (amps ? num(x) : String(Number(x.toPrecision(6))));   // volts are written out: .DC VIN 0 5 0.25
    if (an.type === 'dc') { f.push('.DC ' + (amps ? 'I' : 'V') + an.sweep + ' ' + [an.from, an.to, an.step].map(plain).join(' ')); f.push('.PLOT DC ' + outs); }
    else { f.push('.TRAN ' + num(an.step) + ' ' + num(an.stop) + (an.hmax ? ' 0 ' + num(an.hmax) : '') + ' UIC'); f.push('.PLOT TRAN ' + outs); }
    for (const t of lv.tests) if (t.measure === 'period') f.push('.MEAS TRAN PERIOD TRIG V(' + t.of + ') VAL=2.5 RISE=2', '+ TARG V(' + t.of + ') VAL=2.5 RISE=3');   // a card goes on in the next line with a +
    if (an.type === 'tran') f.push('.OPTIONS RELTOL=1e-5 CSHUNT=' + num(STRAY));
    f.push('.END');
    return { header: h.join('\n'), body: body.join('\n'), footer: f.join('\n'), netNames: Object.fromEntries(Object.keys(net.netOfPin).map((k) => [k, name(k)])) };
  }

  /* -------------------------------------------------------------- typing it back
   * The rules and words of the game's own parseNetlist (logic.js) with four more letters: lines, comments, full-width
   * characters, skipped directives, names, V as a wire. New: values go to the nearest step of the level's list (a note
   * says so), a left-out value is the level's default, a fixed node or length typed wrongly is put right (a note). */
  const nearest = (list, v) => list.reduce((b, x) => (Math.abs(Math.log(x / v)) < Math.abs(Math.log(b / v)) ? x : b), list[0]);
  const halfWidth = (s) => String(s).replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
  function parseDeck(lv, text, prev) {
    const errors = [], warnings = [], comps = [], nodes = new Map(), ids = new Map();
    const err = (line, key, p) => errors.push({ line, message: T(key, p) }), warn = (line, key, p) => warnings.push({ line, message: T(key, p) });
    const io = new Map([['0', 'GND.P']]);
    if (lv.rails === true) io.set('VDD', 'VDD.P');
    lv.inputs.forEach((n) => io.set(n.toUpperCase(), 'IN:' + n + '.P')); lv.outputs.forEach((n) => io.set(n.toUpperCase(), 'OUT:' + n + '.P'));
    const canon = (tok) => (tok.toUpperCase() === 'GND' ? '0' : tok.toUpperCase());
    const put = (tok, key) => { const k = canon(tok); if (!nodes.has(k)) nodes.set(k, []); nodes.get(k).push(key); };
    const old = new Map(((prev && prev.comps) || []).map((c) => [c.id.toUpperCase(), c]));
    // the names of the level's own cards are taken
    const reserved = new Map([['VDD', ['net.err.nameVdd', {}]]]);
    for (const l of lv.loads || []) reserved.set(l.id.toUpperCase(), ['net.err.nameLocked', { name: l.id }]);
    for (const [n, s] of Object.entries(lv.sources || {})) if (!s.i) reserved.set('V' + n.toUpperCase(), ['net.err.nameInput', { name: 'V' + n, input: n }]);
    const has = (type) => !lv.palette || lv.palette.includes(type), letters = ['R', 'C', 'D', 'Q', 'M', 'X'].filter((l) => Object.keys(PARTS).some((t) => PARTS[t].letter === l && has(t)));
    const list = letters.map((l) => T('net.letter', { letter: l, name: T('net.letter.' + l) })).join(T('list.sep'));
    // the step of the level's list nearest to v
    const step = (ln, id, type, v) => {
      const l = (lv.values || {})[type]; if (!l) return v;
      const n = nearest(l, v); if (Math.abs(n / v - 1) > 1e-6) warn(ln, 'net.warn.step', { name: id, value: show(v, PARTS[type].unit), used: show(n, PARTS[type].unit) });
      return n;
    };
    const first = (type) => ((lv.defaults || {})[type] != null ? lv.defaults[type] : ((lv.values || {})[type] || [1])[0]);
    String(text == null ? '' : text).split(/\r\n|\r|\n/).forEach((raw, i) => {
      const ln = i + 1, line = halfWidth(raw).replace(/;.*$/, '').trim();
      if (!line || line[0] === '*') return;
      if (line[0] === '.') { warn(ln, 'net.warn.directive', { word: line.split(/\s+/)[0] }); return; }
      if (line[0] === '+') { err(ln, 'net.err.continuation'); return; }
      const tok = line.replace(/\s*=\s*/g, '=').split(/\s+/), id = tok[0].toUpperCase(), letter = id[0], params = {}, args = [], unused = [];
      for (const t of tok.slice(1)) { const m = /^(\w+)=(.*)$/.exec(t); if (!m) args.push(t); else if (letter === 'M' && /^[WL]$/i.test(m[1])) params[m[1].toUpperCase()] = m[2]; else unused.push(t); }
      if (unused.length) warn(ln, 'net.warn.paramsAnalog', { params: unused.join(' ') });
      if (!letters.includes(letter) && letter !== 'V') {
        const known = Object.keys(PARTS).find((t) => PARTS[t].letter === letter);
        if (known) err(ln, 'logic.notAllowed', { type: known }); else err(ln, 'net.err.letterAnalog', { name: tok[0], list });
        return;
      }
      if (!/^[A-Z][A-Z0-9_]*$/.test(id)) { err(ln, 'net.err.nameChars', { name: tok[0] }); return; }
      if (reserved.has(id)) { err(ln, ...reserved.get(id)); return; }
      if (ids.has(id)) { err(ln, 'net.err.nameTwice', { name: id, line: ids.get(id) }); return; }
      ids.set(id, ln);
      const model = (args[args.length - 1] || '').toUpperCase(), word = args[args.length - 1];
      const add = (type, value) => {
        const k = comps.length, c = { id, type, x: old.has(id) ? old.get(id).x : 200 + 90 * (k % 7), y: old.has(id) ? old.get(id).y : 160 + 110 * Math.floor(k / 7) };
        if (value != null) c.value = value;
        comps.push(c); PARTS[type].pins.forEach((p, j) => put(args[j], id + '.' + p));
      };
      if (letter === 'V') {
        const usage = T('net.usage.wire', { name: id }), dc = args.length > 2 && args[2].toUpperCase() === 'DC';
        if (args.length === 3 && dc) { err(ln, 'net.err.wireNoValue', { name: id, usage }); return; }
        if (args.length < 2 || args.length > 4 || (args.length === 4 && !dc)) { err(ln, 'net.err.wireForm', { name: id, usage }); return; }
        const v = args.length === 2 ? 0 : parseNum(word);
        if (Number.isNaN(v)) { err(ln, 'net.err.wireValue', { name: id, word, usage }); return; }
        if (v !== 0) { err(ln, 'net.err.wireZero', { name: id }); return; }
        if (canon(args[0]) === canon(args[1])) { warn(ln, 'net.warn.wireSame', { name: id }); return; }
        put(args[0], '#' + id); put(args[1], '#' + id);
      } else if (letter === 'R' || letter === 'C') {
        const K = letter === 'R' ? 'net.err.res' : 'net.err.cap';
        if (args.length < 2 || args.length > 3) { err(ln, K + 'Nodes', { name: id }); return; }
        const v = args.length === 2 ? first(letter) : parseNum(word);
        if (Number.isNaN(v)) { err(ln, K + 'Value', { name: id, word }); return; }
        if (!(v > 0)) { err(ln, K + 'Positive', { name: id }); return; }
        add(letter, step(ln, id, letter, v));
      } else if (letter === 'D' || letter === 'Q') {
        const own = letter === 'D' ? ['D', 'DZ'] : ['NPN'], K = letter === 'D' ? 'net.err.diode' : 'net.err.bjt';
        if (own.includes(model) && !has(model)) { err(ln, 'logic.notAllowed', { type: model }); return; }
        if (args.length !== (letter === 'D' ? 3 : 4)) { err(ln, K + 'Nodes', { name: id }); return; }
        if (!own.includes(model)) { err(ln, K + 'Model', { name: id, word }); return; }
        add(model);
      } else if (letter === 'M') {
        if (/^[NP]MOS$/.test(model) && !has(model)) { err(ln, 'logic.notAllowed', { type: model }); return; }
        if (args.length < 4 || args.length > 5) { err(ln, 'net.err.fetNodes', { name: id }); return; }
        if (!/^[NP]MOS$/.test(model)) { err(ln, 'net.err.fetModel', { name: id, word }); return; }
        const bulk = model === 'NMOS' ? '0' : 'VDD', w = params.W == null ? first(model) : parseNum(params.W);
        if (!(w > 0)) { err(ln, 'net.err.width', { name: id, word: params.W }); return; }
        if (args.length === 5 && canon(args[3]) !== bulk) warn(ln, 'net.warn.bulk', { name: id, node: bulk === '0' ? '0' : 'vdd' });
        if (params.L != null && !(Math.abs(parseNum(params.L) / L_MOS - 1) < 1e-6)) warn(ln, 'net.warn.length', { name: id });
        add(model, step(ln, id, model, w));
      } else {
        if (!args.length) { err(ln, 'net.err.gateType', { name: id }); return; }
        if (!PARTS[model] || PARTS[model].letter !== 'X' || !has(model)) { err(ln, 'net.err.unknownGateList', { word, list: Object.keys(PARTS).filter((t) => PARTS[t].letter === 'X' && has(t)).join(T('list.sep')) }); return; }
        const pins = PARTS[model].pins;
        if (args.length !== pins.length + 1) { err(ln, 'net.err.gateNodes', { name: id, type: model, want: pins.length, pins: pins.join(' '), got: args.length - 1 }); return; }
        add(model);
      }
    });
    if (lv.maxParts != null && comps.length > lv.maxParts) err(null, 'net.err.tooMany', { max: lv.maxParts, n: comps.length });
    if (errors.length) return { circuit: null, errors, warnings };
    if (lv.rails !== true && nodes.has('VDD')) warn(null, 'net.warn.noRailVdd');
    const wires = []; const group = new Map();
    for (const [n, keys] of nodes) { const k = keys.slice(); if (io.has(n)) k.unshift(io.get(n)); group.set(n, k); }
    // a zero-volt source joins its two nodes: chain through a pseudo pin
    const chain = []; for (const k of group.values()) for (let i = 1; i < k.length; i++) chain.push([k[0], k[i]]);
    const hub = new Map(); const real = [];
    for (const [a, b] of chain) { const h = b[0] === '#' ? b : null; if (h) { if (hub.has(h)) real.push([hub.get(h), a]); else hub.set(h, a); } else real.push([a, b]); }
    real.forEach(([a, b], i) => { if (a[0] !== '#' && a !== b) wires.push({ id: 'w' + (i + 1), a: SPICE._lv.pinRef(a), b: SPICE._lv.pinRef(b) }); });
    return { circuit: { comps, wires }, errors, warnings };
  }

  /* -------------------------------------------------------------- the line-printer plot as text (.PLOT) */
  function plot(lv, res, width) {
    const W = width || 51, o = lv.outputs[0], max = lv.plot.max, min = lv.plot.min || 0, an = lv.analysis;
    const col = (v) => Math.round((v - min) / (max - min) * (W - 1));
    const lines = [];
    const head = an.type === 'dc' ? (lv.sweepLabel || an.sweep) : 'TIME';
    lines.push(' ' + head.padEnd(9) + ('V(' + o + ')').padEnd(10) + num(min) + ' V' + ' '.repeat(Math.max(1, W - 2 * (num(max).length + 2))) + num(max) + ' V');
    for (const r of res.rows) {
      if (r.measure) { lines.push(' ' + r.measure.toUpperCase().padEnd(9) + (r.actual == null ? '-' : num(r.actual, 4)).padEnd(10) + (r.passed ? '' : ' <- ' + r.message)); continue; }
      const cells = new Array(W).fill(' '), b = r.expected[o], v = r.actual[o];
      if (b) for (let c = Math.max(0, col(b[0])); c <= Math.min(W - 1, col(b[1])); c++) cells[c] = '.';
      if (v != null && v >= min && v <= max) cells[col(v)] = r.passed ? '*' : 'X';
      const x = r.t != null ? num(r.t, 4) : num(r.inputs[an.sweep], 4);
      lines.push(' ' + x.padEnd(9) + (v == null ? '-' : v.toFixed(3)).padEnd(10) + '|' + cells.join('') + '|');
    }
    return lines.join('\n');
  }

  return { E, PARTS, MODELS, INV, VDD, L_MOS, S, T, num, show, axisUnit, inUnit, xAxis, parseNum, fixedComps, pinsOf, pinAt, FIXED_RECT, FIXED_PIN, waveAt, constants, compile, runLevel, starsFor, measure, edgesOf, view, deck, subInv, parseDeck, plot, stepAt, cardNumbers };
};
