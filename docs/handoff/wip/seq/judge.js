// Judge step lists for seq-4 … seq-7: every circuit one wire away from the reference, every recorded wrong circuit.
// usage: const J = require('./judge.js')(worktree); J.judge('seq-4', script) -> { passing, wrongPass, refOk, ... }
'use strict';
const path = require('path');
module.exports = function (root) {
  require(path.join(root, 'src', 'logic.js'));
  require(path.join(root, 'src', 'levels.js'));
  const SPICE = globalThis.SPICE;
  const { steps, num, bitsOf, rise } = SPICE._lv;
  const L = (id) => SPICE.LEVELS.find((l) => l.id === id);
  const D = ['D3', 'D2', 'D1', 'D0'], Q = ['Q3', 'Q2', 'Q1', 'Q0'], DI = ['DI3', 'DI2', 'DI1', 'DI0'], DO = ['DO3', 'DO2', 'DO1', 'DO0'], F = ['F1', 'F0'], B = ['B3', 'B2', 'B1', 'B0'];
  const op = [(a, b) => a & b, (a, b) => a | b, (a, b) => (a + b) % 16, (a, b) => (a - b + 16) % 16];
  const MODEL = {
    'seq-4': { init: () => null, step: (q, p, c) => (rise(p, c, 'CLK') && c.LD ? num(c, D) : q), out: (q) => bitsOf(Q, q) },
    'seq-5': { init: () => null, step: (q, p, c) => (!rise(p, c, 'CLK') ? q : c.LD ? num(c, D) : q === null ? null : (q + 1) % 16), out: (q) => bitsOf(Q, q) },
    'seq-6': { init: () => [null, null], step: (w, p, c) => { const n = w.slice(); if (rise(p, c, 'CLK') && c.WE) n[c.A] = num(c, DI); return n; }, out: (w, c) => bitsOf(DO, w[c.A]) },
    'seq-7': { init: () => null, step: (a, p, c) => { if (!rise(p, c, 'CLK')) return a; if (c.LD) return num(c, B); return c.EN && a !== null ? op[num(c, F)](a, num(c, B)) : a; }, out: (a) => Object.assign(bitsOf(Q, a), { Z: a === null ? null : a === 0 ? 1 : 0 }) },
  };
  const G = { 'seq-4': { D }, 'seq-5': { D }, 'seq-6': { DI }, 'seq-7': { F, B } };
  const tests = (id, script) => steps(L(id).inputs, L(id).outputs, script, MODEL[id], G[id]);
  const pinsOf = (type, dir) => SPICE.LIB[type].pins.filter((p) => p.dir === dir).map((p) => p.name);
  const at = (key) => { const i = key.lastIndexOf('.'); return { comp: key.slice(0, i), pin: key.slice(i + 1) }; };
  function oneWireAway(lv) {
    const out = [];
    const ref = lv.solution, type = Object.fromEntries(ref.comps.map((c) => [c.id, c.type]));
    const drives = (p) => (type[p.comp] ? pinsOf(type[p.comp], 'out').includes(p.pin) : !p.comp.startsWith('OUT:'));
    const wires = ref.wires.map((w) => (drives(w.a) ? [w.a, w.b] : [w.b, w.a]).map((p) => p.comp + '.' + p.pin));
    const sources = lv.inputs.map((n) => 'IN:' + n + '.P').concat(...ref.comps.map((c) => pinsOf(c.type, 'out').map((p) => c.id + '.' + p)), lv.rails ? ['VDD.P', 'GND.P'] : []);
    const build = (ws) => ({ comps: ref.comps, wires: ws.map((w, i) => ({ id: 'w' + (i + 1), a: at(w[0]), b: at(w[1]) })) });
    for (let i = 0; i < wires.length; i++) {
      const [from, to] = wires[i];
      out.push(['no ' + to, build(wires.filter((w, j) => j !== i))]);
      for (const s of sources) if (s !== from) out.push([to + ' from ' + s, build(wires.map((w, j) => (j === i ? [s, to] : w)))]);
      for (let j = i + 1; j < wires.length; j++) {
        if (wires[j][0] === from) continue;
        out.push([[to, wires[j][1]].sort().join(' x '), build(wires.map((w, k) => (k === i ? [wires[j][0], to] : k === j ? [from, w[1]] : w)))]);
      }
    }
    return out;
  }
  const cache = {};
  function variants(id) {
    if (cache[id]) return cache[id];
    const lv = L(id);
    return (cache[id] = oneWireAway(lv).map(([name, c]) => ({ name, c, M: SPICE.seq.compile(lv, c), hits: 0 })));
  }
  const SAME = {
    'seq-4': [], 'seq-5': ['X3.A x X3.B', 'X4.A x X4.B', 'X5.A x X5.B'], 'seq-6': ['X4.A x X4.B', 'X5.A x X5.B', 'X3.A from X5.Y'],
    'seq-7': ['X1.A3 x X1.B3', 'X7.A x X7.B', 'X8.A x X8.B', 'X8.A x X9.A', 'X8.A x X9.B', 'X8.B x X9.A', 'X8.B x X9.B', 'X9.A x X9.B', 'X10.A x X10.B', 'X10.B x X8.A', 'X10.B x X8.B', 'X10.A x X9.A', 'X10.A x X9.B'],
  };
  // does this compiled circuit pass the tests? (stops at the first wrong step)
  function passes(M, T) {
    let st = SPICE.seq.powerOn(M, T[0].inputs);
    for (let k = 0; k < T.length; k++) {
      if (k) st = SPICE.seq.step(M, st, T[k].inputs);
      const o = SPICE.seq.outputs(M, st), e = T[k].expected;
      for (const n in e) if (e[n] !== null && o[n] !== e[n]) return k + 1 > 0 ? -(k + 1) : -1;
    }
    return 1;
  }
  // ok(name) variants that pass; limit: stop when more than that many wrong ones pass
  function judge(id, script, limit) {
    const T = tests(id, script), lv = L(id), same = new Set(SAME[id]), V = variants(id), missed = [], kill = {};
    // the ones that pass most often are tried first
    const order = V.slice().sort((a, b) => b.hits - a.hits);
    for (const v of order) {
      if (same.has(v.name)) continue;
      const r = passes(v.M, T);
      if (r > 0) { missed.push(v.name); v.hits++; if (limit != null && missed.length > limit) return { over: true, missed }; }
      else kill[-r - 1] = (kill[-r - 1] || 0) + 1;
    }
    return { missed: missed.sort(), kill, steps: T.length, T };
  }
  function full(id, script) {
    const lv = Object.assign({}, L(id), { tests: tests(id, script), id: id + '~t' });
    const ref = SPICE.runLevel(lv, lv.solution);
    const wrong = lv.wrong.map((w) => { const r = SPICE.runLevel(lv, w.circuit); return { why: w.why, passed: r.passed, at: r.firstFail, msg: r.firstFail >= 0 ? r.rows[r.firstFail].message : '' }; });
    const same = SAME[id].filter((n) => { const v = variants(id).find((x) => x.name === n); return !v || !(passes(v.M, lv.tests) > 0); });
    const T = lv.tests, clk = 'CLK';
    const rises = T.filter((t, k) => k && T[k - 1].inputs[clk] === 0 && t.inputs[clk] === 1).length;
    const badRule = T.map((t, k) => { if (!k) return t.inputs[clk] === 0 ? null : 'clock 1 at power-on'; const ch = lv.inputs.filter((n) => t.inputs[n] !== T[k - 1].inputs[n]); return !ch.length ? 'step ' + k + ': nothing changes' : ch.includes(clk) && ch.length > 1 ? 'step ' + k + ': clock and data' : null; }).filter(Boolean);
    const warn = ref.rows.map((r) => (r.state && r.state.warnings) || []).reduce((s, w) => s + w.length, 0);
    return { ref: { passed: ref.passed, stars: ref.stars }, wrong, sameBroken: same, steps: T.length, rises, badRule, warn };
  }
  // a readable table
  function show(id, script) {
    const lv = L(id), T = tests(id, script), g = lv.groups || [];
    const cols = (names) => { const r = []; names.forEach((n) => { const x = g.find((q) => q.bits.includes(n)) || n; if (!r.includes(x)) r.push(x); }); return r; };
    const val = (c, v) => (typeof c === 'string' ? (v[c] === null ? '–' : v[c]) : c.bits.some((b) => v[b] === null) ? '–' : (c.labels ? c.labels[num(v, c.bits)] : num(v, c.bits)));
    const ci = cols(lv.inputs), co = cols(lv.outputs), nm = (c) => (typeof c === 'string' ? c : c.name);
    console.log(['步', ...ci.map(nm), '|', ...co.map(nm)].join('\t'));
    T.forEach((t, k) => console.log([k, ...ci.map((c) => (c === 'CLK' && k && T[k - 1].inputs.CLK !== t.inputs.CLK ? (t.inputs.CLK ? '↑' : '↓') : val(c, t.inputs))), '|', ...co.map((c) => val(c, t.expected))].join('\t')));
  }
  return { SPICE, L, tests, judge, full, show, variants, SAME, passes, tick: [{ CLK: 1 }, { CLK: 0 }] };
};
