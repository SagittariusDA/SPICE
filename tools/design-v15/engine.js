/* Design v1.5: the sequential gate simulator of docs/DESIGN-v15-seq.md §3 (work items E1, E3), design-only.
 * It follows the spec exactly, so that check.js can prove every level solvable before src/logic.js changes.
 *
 *   values    0, 1, 'X' (not known) and 'Z' (no driver; a part input reads Z as 0, as in the shipped engine)
 *   time      every part switches exactly its LIB delay after an input changes (transport delay: a pulse
 *             shorter than the delay still comes out, so a glitch is a glitch). Parts are evaluated with exact
 *             ternary extension (an X input is tried both ways). A level part (SR, DLATCH) and a clocked part
 *             (DFF, REG4, …) are state machines (§3.2).
 *   instant   at each time t: first every change due at t is applied, then every part that reads a changed net is
 *             evaluated on the same values and its new outputs are scheduled at t + delay. Nothing depends on the
 *             order of the parts (each net has one driver, and all parts read the same values): Jacobi in time.
 *   hold      a part with memory (level or clocked) takes a new state only after its inputs have held for its
 *             delay d: the target found at t is taken at t + d, and the outputs show it then. If the inputs ask for
 *             another target before that (a pulse shorter than d, data changing as E falls 1 unit later, a clock
 *             pulse shorter than d), the part waits again for the join of both targets: X where they differ.
 *             Gates have no such rule (transport delay): their glitches go on, and a memory part they reach may
 *             go X.
 *   level     a level part whose inputs change at t: target := next(state, inputs); when several of its inputs
 *             change at the same t, they are applied one at a time in every order and the results joined (⊔),
 *             so a latch whose D changes as E falls holds X.
 *   clocked   a clocked part whose clock pin changes at t: 0 -> 1 is a rising edge, 0 -> X and X -> 1 an
 *             uncertain one. Its data pins are sampled as (value before t) ⊔ (value after t): data that changes
 *             at the same instant as the clock reads X. rising: target := next(s, sample); uncertain: target :=
 *             s ⊔ next; taken at t + delay (clock to output) if the clock stays 1 that long. A change on a comb pin
 *             (RAM2's A) shows on the outputs at t + comb.delay.
 *   power-on  every driven net X, every memory part's state X; at t = 0 the switches take their values and every
 *             part is evaluated once.
 *   step      the switches change at t = 0 from the settled state of the step before; run until nothing is due.
 *   limit     a step that is still changing at t = TLIMIT oscillates: every net that changed in the last
 *             window becomes X, and X spreads by plain ternary sweeps (monotone, so they settle). The step's
 *             outputs are then read like any other.
 *
 * Also here: seqDelay (the delay rule of §3.5) and runSeq (runLevel for sequence levels, §3.3).
 * Usage: const E = require('./engine.js')(SPICE)  (after require('./parts.js').install(SPICE)) */
'use strict';

module.exports = function makeEngine(SPICE) {
  const LIB = SPICE.LIB;
  const { analyse, structuralErrors } = SPICE._logic;
  const X = 'X';
  const lub = (a, b) => (a === b ? a : X);
  const rd = (v) => (v === 'Z' ? 0 : v);

  // exact ternary extension of fn over `vals` (array of 0/1/X): try every completion of the X entries
  function tern(fn, vals, nOut) {
    const xs = [];
    vals.forEach((v, i) => { if (v === X) xs.push(i); });
    const fx = (o) => o.map((b) => (b == null ? X : b)); // a part's function may answer null: not known
    if (!xs.length) return fx(fn(vals));
    if (xs.length > 14) return Array(nOut).fill(X);
    let res = null;
    const t = vals.slice();
    for (let m = 0; m < (1 << xs.length); m++) {
      xs.forEach((idx, j) => { t[idx] = (m >> j) & 1; });
      const o = fx(fn(t));
      if (!res) res = o.slice(); else o.forEach((b, j) => { if (res[j] !== b) res[j] = X; });
    }
    return res;
  }

  /* ---------------------------------------------------------------- compile: nets and elements */
  function compile(level, circuit, opts) {
    opts = opts || {};
    const full = SPICE.fullCircuit(level, circuit);
    const an = analyse(level, full);
    const N = an.nets.length;
    const net = (comp, pin) => an.netOfPin[SPICE.pinKey(comp, pin)];
    const pinned = new Map(); // net -> { kind: 'in', name } | { kind: 'const', v }
    const conflicts = [];
    an.nets.forEach((n, i) => {
      if (n.drivers.length > 1) conflicts.push(i);
      if (n.drivers.length !== 1) return;
      const c = an.pinInfo[n.drivers[0]].comp;
      if (c.type === 'IN') pinned.set(i, { kind: 'in', name: c.name || c.id.slice(3) });
      else if (c.type === 'VDD') pinned.set(i, { kind: 'const', v: 1 });
      else if (c.type === 'GND') pinned.set(i, { kind: 'const', v: 0 });
    });
    const undriven = an.nets.map((n) => n.drivers.length === 0);
    const els = [];   // { kind: 'gate', ev, ins, outs, d } | { kind: 'clk', level, … } (a part with state)
    const clocked = [];
    for (const c of an.comps) {
      const lib = LIB[c.type];
      if (!lib || lib.mode !== 'gate') continue;
      if (lib.clocked || lib.level) {
        const inPins = lib.pins.filter((p) => p.dir === 'in').map((p) => p.name);
        const outPins = lib.pins.filter((p) => p.dir === 'out').map((p) => p.name);
        const ch = {
          kind: 'clk', id: c.id, lib, inPins, outPins,
          ins: inPins.map((p) => net(c.id, p)), outs: outPins.map((p) => net(c.id, p)),
          level: !!lib.level, clkNet: lib.clocked ? net(c.id, lib.clock) : undefined, k: clocked.length,
          combNets: ((lib.comb && lib.comb.pins) || []).map((p) => net(c.id, p)),
        };
        clocked.push(ch);
        els.push(ch);
      } else {
        els.push({
          kind: 'gate', id: c.id, ev: (vals) => SPICE._logic.evalTernary(lib, vals), d: lib.delay,
          ins: lib.pins.filter((p) => p.dir === 'in').map((p) => net(c.id, p.name)),
          outs: lib.pins.filter((p) => p.dir === 'out').map((p) => net(c.id, p.name)),
        });
      }
    }
    // the order in which parts are stored (the result must not depend on it; check.js tries three)
    if (opts.order === 'reverse') els.reverse();
    else if (typeof opts.order === 'number') {
      let seed = opts.order >>> 0;
      const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
      for (let i = els.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [els[i], els[j]] = [els[j], els[i]]; }
    }
    // readers[net] = the elements that read it
    const readers = Array.from({ length: N }, () => []);
    els.forEach((el) => { for (const n of el.ins) if (n !== undefined && !readers[n].includes(el)) readers[n].push(el); });
    const outNet = {};
    for (const o of level.outputs || []) outNet[o] = net('OUT:' + o, 'P');
    const sumDelay = els.reduce((a, el) => a + (el.kind === 'clk' ? el.lib.delay + ((el.lib.comb && el.lib.comb.delay) || 0) : el.d), 0);
    const TLIMIT = 8 * sumDelay + 64;
    return { level, an, N, pinned, undriven, els, clocked, conflicts, outNet, readers, TLIMIT };
  }

  /* ---------------------------------------------------------------- one clocked part, ternary */
  function chipOut(ch, s, v) {
    const lib = ch.lib;
    const comb = (lib.comb && lib.comb.pins) || [];
    const ci = comb.map((p) => ch.inPins.indexOf(p));
    const vals = s.concat(ci.map((i) => rd(v[ch.ins[i]])));
    return tern((b) => {
      const pv = {}; comb.forEach((p, j) => { pv[p] = b[s.length + j]; });
      return lib.out(b.slice(0, s.length), pv);
    }, vals, ch.outs.length);
  }
  function chipNext(ch, s, sample) { // sample: pin name -> 0/1/X (clock pin left out)
    const lib = ch.lib;
    const pins = ch.inPins.filter((p) => p !== lib.clock);
    const vals = s.concat(pins.map((p) => sample[p]));
    return tern((b) => {
      const pv = {}; pins.forEach((p, j) => { pv[p] = b[s.length + j]; });
      return lib.next(b.slice(0, s.length), pv);
    }, vals, s.length);
  }

  const sampleOf = (el, val) => { const o = {}; el.inPins.forEach((p, j) => { if (p !== el.lib.clock) o[p] = val(j); }); return o; };
  const perms = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map((r) => [x].concat(r))));

  /* ---------------------------------------------------------------- the event loop of one step */
  // st: { v, s, clk } (changed in place). changes: [[net, value]] applied at t = 0. all: evaluate every element at
  // t = 0 (power-on). Returns { tEnd, oscillated, uncertain }.
  function run(M, st, changes, all) {
    const { v, s, clk } = st;
    const due = new Map();          // time -> Map(net -> value)
    const last = new Map();         // net -> { t, val }: the last change scheduled for it (its projected value)
    const at = (t) => { let m = due.get(t); if (!m) { m = new Map(); due.set(t, m); } return m; };
    const schedule = (t, n, val) => {
      if (M.pinned.has(n)) return;
      const proj = last.has(n) ? last.get(n).val : v[n];
      if (proj === val) return;
      at(t).set(n, val); last.set(n, { t, val });
    };
    let t = 0, oscillated = false;
    const warnings = [];
    at(0);
    for (const [n, val] of changes) at(0).set(n, val);
    const lastChange = new Map(); // net -> last time it changed
    // a part with memory takes a new state only after its inputs have held for its delay: pend(el) = { t, s }
    const pend = new Map();
    const same = (x, y) => x.every((b, j) => b === y[j]);
    const join = (x, y) => x.map((b, j) => lub(b, y[j]));
    // a new target state for el at time t: start the wait, or, if it is already waiting for another state (the
    // inputs did not hold), wait again for the join of both (X where they differ)
    const aim = (el, target, t) => {
      const p = pend.get(el);
      if (p) { if (!same(p.s, target)) pend.set(el, { t: t + el.lib.delay, s: join(p.s, target) }); return; }
      if (!same(target, s[el.k])) pend.set(el, { t: t + el.lib.delay, s: target });
    };
    const levelTarget = (el, before, pre) => {
      const post = (j) => rd(v[el.ins[j]]), preV = (j) => rd(pre(el.ins[j]));
      const changed = el.ins.map((n, j) => j).filter((j) => before.has(el.ins[j]));
      if (changed.length <= 1) return chipNext(el, s[el.k], sampleOf(el, post));
      // several inputs changed at the same instant: applied one at a time, in every order, and joined
      let s2 = null;
      for (const perm of perms(changed)) {
        let st2 = s[el.k];
        const now = new Set();
        for (const j of perm) { now.add(j); st2 = chipNext(el, st2, sampleOf(el, (i) => (now.has(i) || !changed.includes(i) ? post(i) : preV(i)))); }
        s2 = s2 ? join(s2, st2) : st2;
      }
      return s2;
    };
    const nextTime = () => {
      let m = Infinity;
      for (const k of due.keys()) if (k < m) m = k;
      for (const p of pend.values()) if (p.t < m) m = p.t;
      return m;
    };
    while (due.size || pend.size) {
      t = nextTime();
      const batch = due.get(t) || new Map(); due.delete(t);
      if (t > M.TLIMIT) { oscillated = true; break; }
      const before = new Map();
      for (const [n, val] of batch) {
        if (last.has(n) && last.get(n).t === t) last.delete(n);
        if (v[n] !== val) { before.set(n, v[n]); v[n] = val; lastChange.set(n, t); }
      }
      const touched = new Set();
      if (all && t === 0) M.els.forEach((el) => touched.add(el));
      for (const n of before.keys()) for (const el of M.readers[n]) touched.add(el);
      // the waits that end now: the new state is taken and shows on the outputs at once (the delay has passed)
      for (const [el, p] of [...pend]) {
        if (p.t !== t) continue;
        pend.delete(el);
        if (!same(p.s, s[el.k])) {
          s[el.k] = p.s;
          const o = chipOut(el, s[el.k], v);
          el.outs.forEach((n, j) => schedule(t, n, o[j]));
        }
        if (el.level) touched.add(el); // a transparent latch looks at its inputs again
      }
      const pre = (n) => (before.has(n) ? before.get(n) : v[n]);
      for (const el of M.els) {             // fixed order; every element reads the same v
        if (!touched.has(el)) continue;
        if (el.kind === 'gate') {
          const o = el.ev(el.ins.map((n) => rd(v[n])));
          el.outs.forEach((n, j) => schedule(t + el.d, n, o[j]));
          continue;
        }
        if (all && t === 0) {               // power-on: the outputs show the (unknown) state
          const o = chipOut(el, s[el.k], v);
          el.outs.forEach((n, j) => schedule(t + el.lib.delay, n, o[j]));
        }
        if (el.level) { aim(el, levelTarget(el, before, pre), t); continue; }
        // clocked part
        if (before.has(el.clkNet) || (all && t === 0)) {
          const now = rd(v[el.clkNet]), seen = clk[el.k];
          clk[el.k] = now;
          const rise = seen === 0 && now === 1;
          const maybe = !rise && (seen === 0 || seen === X) && (now === 1 || now === X) && !(all && t === 0);
          const p = pend.get(el);
          if (p && !rise) {
            // the clock left 1 before the part took the new state: the pulse was too short, maybe taken, maybe not
            if (!same(p.s, s[el.k])) { p.s = join(p.s, s[el.k]); warnings.push(el.id + ': clock pulse too short'); }
          }
          if (rise || maybe) {
            const sample = {};
            el.inPins.forEach((pin, j) => { if (pin !== el.lib.clock) sample[pin] = lub(rd(pre(el.ins[j])), rd(v[el.ins[j]])); });
            const nx = chipNext(el, s[el.k], sample);
            if (maybe) warnings.push(el.id + ': uncertain clock edge');
            aim(el, rise ? nx : join(s[el.k], nx), t);
          }
        }
        if (el.combNets.some((n) => before.has(n))) {
          const o = chipOut(el, s[el.k], v);
          el.outs.forEach((n, j) => schedule(t + el.lib.comb.delay, n, o[j]));
        }
      }
    }
    if (oscillated) {
      // everything that was still changing in the last stretch becomes X; X then spreads by ternary sweeps
      const win = M.TLIMIT / 2;
      for (const [n, tc] of lastChange) if (tc >= win && !M.pinned.has(n)) v[n] = X;
      for (const m of due.values()) for (const n of m.keys()) if (!M.pinned.has(n)) v[n] = X;
      for (const [el, p] of pend) s[el.k] = join(s[el.k], p.s);
      for (let sweep = 0; sweep < 4 * M.N + 8; sweep++) {
        let changed = false;
        for (const el of M.els) {
          const o = el.kind === 'gate' ? el.ev(el.ins.map((n) => rd(v[n]))) : chipOut(el, s[el.k], v);
          el.outs.forEach((n, j) => { if (!M.pinned.has(n) && v[n] !== X && o[j] !== v[n]) { v[n] = X; changed = true; } });
          if (el.kind === 'clk' && el.level) {
            const nx = chipNext(el, s[el.k], sampleOf(el, (j) => rd(v[el.ins[j]])));
            const s2 = s[el.k].map((b, j) => lub(b, nx[j]));
            if (s2.some((b, j) => b !== s[el.k][j])) { s[el.k] = s2; changed = true; }
          } else if (el.kind === 'clk' && rd(v[el.clkNet]) === X && clk[el.k] !== X) {
            clk[el.k] = X;
            const sample = {};
            el.inPins.forEach((p, j) => { if (p !== el.lib.clock) sample[p] = rd(v[el.ins[j]]); });
            const nx = chipNext(el, s[el.k], sample);
            s[el.k] = s[el.k].map((b, j) => lub(b, nx[j]));
            changed = true;
          }
        }
        if (!changed) break;
      }
      warnings.push('oscillation');
    }
    return { tEnd: t, oscillated, warnings };
  }

  /* ---------------------------------------------------------------- power-on and step */
  function srcChanges(M, inputs) {
    const ch = [];
    for (const [n, p] of M.pinned) ch.push([n, p.kind === 'const' ? p.v : (inputs[p.name] ? 1 : 0)]);
    return ch;
  }
  function powerOn(M, inputs) {
    const v = new Array(M.N).fill(X);
    M.undriven.forEach((u, i) => { if (u) v[i] = 'Z'; });
    const st = { v, s: M.clocked.map((ch) => new Array(ch.lib.state).fill(X)), clk: M.clocked.map(() => X), inputs: Object.assign({}, inputs) };
    // the pinned nets get their values at t = 0 (they were X before)
    const r = run(M, st, srcChanges(M, inputs), true);
    return Object.assign(st, { tEnd: r.tEnd, oscillated: r.oscillated, warnings: r.warnings });
  }
  function step(M, prev, inputs) {
    const st = { v: prev.v.slice(), s: prev.s.map((x) => x.slice()), clk: prev.clk.slice(), inputs: Object.assign({}, inputs) };
    const ch = srcChanges(M, inputs).filter(([n, val]) => st.v[n] !== val);
    const r = run(M, st, ch, false);
    return Object.assign(st, { tEnd: r.tEnd, oscillated: r.oscillated, warnings: r.warnings });
  }

  function outputsOf(M, st) {
    const o = {};
    for (const [name, n] of Object.entries(M.outNet)) o[name] = n === undefined ? 'Z' : st.v[n];
    return o;
  }

  /* ---------------------------------------------------------------- the run (runLevel for sequence levels) */
  // A step passes when every expected output that is not null equals the actual value exactly (X and Z fail).
  function runSteps(level, circuit, opts) {
    const M = compile(level, circuit, opts);
    const rows = [];
    if (M.conflicts.length) {
      return { M, rows: level.tests.map((t) => ({ inputs: t.inputs, expected: t.expected, actual: {}, passed: false, message: 'conflict' })), conflict: true };
    }
    let st = null;
    for (const [k, t] of level.tests.entries()) {
      st = k === 0 ? powerOn(M, t.inputs) : step(M, st, t.inputs);
      const actual = outputsOf(M, st);
      const bad = Object.keys(t.expected).filter((o) => t.expected[o] != null && actual[o] !== t.expected[o]);
      rows.push({ inputs: t.inputs, expected: t.expected, actual, passed: bad.length === 0, bad, state: st, warnings: st.warnings });
      if (bad.length && opts && opts.stopAtFail) break; // search.js: the first failing step is enough
    }
    return { M, rows };
  }

  function runSeq(level, circuit, opts) {
    const r = runSteps(level, circuit, opts);
    const errors = structuralErrors(level, circuit);
    const firstFail = r.rows.findIndex((x) => !x.passed);
    const passed = errors.length === 0 && firstFail === -1;
    const metrics = metricsOf(level, circuit);
    return { passed, errors, rows: r.rows, firstFail, metrics, M: r.M };
  }

  function metricsOf(level, circuit) {
    const reserved = new Set(SPICE.levelFixedComps(level).map((c) => c.id.toUpperCase()));
    const own = (circuit.comps || []).filter((c) => !reserved.has(String(c.id).toUpperCase()));
    return { parts: own.length, cost: own.reduce((a, c) => a + (LIB[c.type].cost || 0), 0), delay: seqDelay(level, circuit).delay };
  }

  /* ---------------------------------------------------------------- the delay rule (§3.5) */
  // Parts are nodes. A path enters a part through an input pin and leaves through its outputs, adding the part's
  // delay. Clocked parts: entering through the clock pin adds `delay` (clock to output), through a comb pin
  // `comb.delay`; any other input pin ends the path there (a data pin: the next clock edge takes it), counted only
  // when that part's outputs reach a lamp, also when that part is already on the path (a register feeding itself
  // through logic: that path is the clock period). A path ends at a lamp. Otherwise each part at most once on a
  // path (loops of latches are walked once round). delay = the longest such path from a switch.
  // opts.from: only these switches; opts.outsOnly: data pins count nothing (a part's own clock-to-output delay).
  function seqDelay(level, circuit, opts) {
    opts = opts || {};
    const full = SPICE.fullCircuit(level, circuit);
    const an = analyse(level, full);
    const parts = an.comps.filter((c) => c.type === 'IN' || c.type === 'OUT' || (LIB[c.type] && LIB[c.type].mode === 'gate'));
    const byId = new Map(parts.map((c) => [c.id, c]));
    const readers = new Map(); // part id -> [{ to, pin }] over all its outputs
    for (const c of parts) readers.set(c.id, []);
    for (const n of an.nets) {
      const srcs = [], sinks = [];
      for (const k of n.pins) {
        const info = an.pinInfo[k];
        if (!byId.has(info.comp.id)) continue;
        if (info.dir === 'out') srcs.push(info.comp.id); else if (info.dir === 'in') sinks.push({ to: info.comp.id, pin: info.pin });
      }
      for (const s of srcs) for (const t of sinks) readers.get(s).push(t);
    }
    const lib = (id) => LIB[byId.get(id).type];
    const kindOfEntry = (id, pin) => {
      const c = byId.get(id);
      if (c.type === 'OUT') return 'end';
      const L = LIB[c.type];
      if (L.clocked) {
        if (pin === L.clock) return 'clk';
        if (L.comb && L.comb.pins.includes(pin)) return 'comb';
        return 'data';
      }
      return 'gate';
    };
    const weight = (id, kind) => {
      const L = lib(id);
      if (kind === 'clk') return L.delay;
      if (kind === 'comb') return L.comb.delay;
      return L.delay;
    };
    // which parts reach a lamp (through any arc that continues)
    const reachOut = new Map();
    const reaches = (id, seen) => {
      if (reachOut.has(id)) return reachOut.get(id);
      if (seen.has(id)) return false;
      seen.add(id);
      let r = byId.get(id).type === 'OUT';
      for (const e of readers.get(id)) {
        const k = kindOfEntry(e.to, e.pin);
        if (k === 'end') r = true;
        else if (k !== 'data' && reaches(e.to, seen)) r = true;
        if (r) break;
      }
      seen.delete(id);
      if (r || seen.size === 0) reachOut.set(id, r);
      return r;
    };
    for (const c of parts) reaches(c.id, new Set());
    // strongly connected components over continuing arcs (Tarjan): memoise outside nontrivial SCCs
    const idx = new Map(), low = new Map(), onSt = new Set(), stack = [], comp = new Map();
    let counter = 0, nComp = 0;
    const cont = (id) => readers.get(id).filter((e) => { const k = kindOfEntry(e.to, e.pin); return k !== 'end' && k !== 'data'; });
    const strong = (u) => {
      idx.set(u, counter); low.set(u, counter); counter++; stack.push(u); onSt.add(u);
      for (const e of cont(u)) {
        if (!idx.has(e.to)) { strong(e.to); low.set(u, Math.min(low.get(u), low.get(e.to))); }
        else if (onSt.has(e.to)) low.set(u, Math.min(low.get(u), idx.get(e.to)));
      }
      if (low.get(u) === idx.get(u)) {
        const members = [];
        let w;
        do { w = stack.pop(); onSt.delete(w); members.push(w); } while (w !== u);
        const self = members.length === 1 && cont(u).some((e) => e.to === u);
        for (const m of members) comp.set(m, members.length > 1 || self ? nComp : -1);
        nComp++;
      }
    };
    for (const c of parts) if (!idx.has(c.id)) strong(c.id);
    const memo = new Map();
    let work = 0, capped = false;
    // longest path that continues from part id entered as `kind`, given the parts already on the path
    const walk = (id, kind, onPath) => {
      if (++work > 2e6) { capped = true; return -Infinity; }
      if (kind === 'end') return 0;
      if (kind === 'data') return !opts.outsOnly && reachOut.get(id) ? 0 : -Infinity;
      const key = id + '|' + kind;
      const memoOk = comp.get(id) === -1;
      if (memoOk && memo.has(key)) return memo.get(key);
      const w = weight(id, kind);
      let best = -Infinity;
      onPath.add(id);
      for (const e of readers.get(id)) {
        const k = kindOfEntry(e.to, e.pin);
        if (onPath.has(e.to) && k !== 'data') continue; // a data pin ends the path: a register may feed itself
        const r = walk(e.to, k, onPath);
        if (r > best) best = r;
      }
      onPath.delete(id);
      const res = best === -Infinity ? -Infinity : w + best;
      if (memoOk) memo.set(key, res);
      return res;
    };
    let delay = -Infinity;
    for (const c of parts) {
      if (c.type !== 'IN') continue;
      if (opts.from && !opts.from.includes(c.name || c.id.slice(3))) continue;
      const onPath = new Set([c.id]);
      for (const e of readers.get(c.id)) {
        const r = walk(e.to, kindOfEntry(e.to, e.pin), onPath);
        if (r > delay) delay = r;
      }
    }
    return { delay: capped || delay === -Infinity ? null : delay, capped, work };
  }

  return { compile, powerOn, step, run, runSteps, runSeq, seqDelay, metricsOf, tern, lub };
};
