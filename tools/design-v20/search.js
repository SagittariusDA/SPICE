/* SPICE — tools/design-v20/search.js: the exhaustive searches behind the pars of tier 10 (fpga-1 … fpga-4). check.js calls them.
 * They know the rules from the level data and are written apart from the engines, so each checks the other. */
'use strict';

/** Every order of the lines. → [['A', 'B', 'C', 'D'], …] */
function orders(names) {
  if (names.length < 2) return [names.slice()];
  return names.flatMap((n, i) => orders(names.filter((_, j) => j !== i)).map((r) => [n].concat(r)));
}

// ================================================================== fpga-2: every lamp of few tables, every night that keeps the most of it
// A signal is a 32-bit table over DARK MOVE RX T1 T0. Two-input tables are strings for 00, 01, 10, 11.
const F = 0xffffffff, not = (x) => (~x) >>> 0, norm = (x) => (x & 1 ? not(x) : x >>> 0);
const V = [0, 0, 0, 0, 0]; for (let k = 0; k < 32; k++) for (let i = 0; i < 5; i++) if ((k >> (4 - i)) & 1) V[i] = (V[i] | (1 << k)) >>> 0;
const [DARK, MOVE, RX, T1, T0] = V;
const FN = ['0001', '0010', '0100', '0111', '0110'];                          // and, a·¬b, ¬a·b, or, xor: the others are their opposites
const ALL = Array.from({ length: 16 }, (_, i) => i.toString(2).padStart(4, '0'));                // every table of two inputs
const when = (a, b) => [not(a) & not(b), not(a) & b, a & not(b), a & b].map((m) => m >>> 0);     // where the four cells of a table are read
const apply = (t, a, b) => when(a, b).reduce((r, m, i) => (t[i] === '1' ? (r | m) >>> 0 : r), 0);
const flipAll = (t) => t.replace(/[01]/g, (c) => (c === '1' ? '0' : '1')), swapIn = (t) => t[0] + t[2] + t[1] + t[3];

/** All ways to build `goal` from DARK, MOVE, T1, T0 with the fewest tables. Opposites and the order of the inputs do not count as a
 *  new way; a cell that is never read by day may hold 0 or 1, and that does: by night it may be read. → { cells, list: [[{ in, t }]] } */
function lamps(day) {
  const inputs = [DARK, MOVE, T1, T0], goal = norm(day), op = [(a, b) => (a & b) >>> 0, (a, b) => (a & ~b) >>> 0, (a, b) => (~a & b) >>> 0, (a, b) => (a | b) >>> 0, (a, b) => (a ^ b) >>> 0];
  let found = new Map();
  const go = (sig, defs, left, idle) => {                                        // idle: a bit for each cell that nobody reads yet
    const n = sig.length;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const rest = idle & ~(1 << i) & ~(1 << j); let open = 0; for (let m = rest; m; m &= m - 1) open++;
      if (open > left - 1) continue;                                             // every cell has to be read in the end, two at a time
      for (let o = 0; o < 5; o++) {
        const v = op[o](sig[i], sig[j]);
        if (left === 1) {
          if (v !== goal) continue;
          const d = defs.concat([[i, j, o]]), key = d.map(([a, b]) => [sig[a], sig[b]].sort().join('.')).sort().join() + '|' + sig.slice(4).sort().join();
          if (!found.has(key)) found.set(key, d);
          continue;
        }
        if (!v || v === F || sig.includes(v)) continue;
        if (defs.length && j !== n - 1 && v < sig[n - 1]) continue;              // cells that do not need each other: only one order
        go(sig.concat([v]), defs.concat([[i, j, o]]), left - 1, rest | (1 << n));
      }
    }
  };
  for (let cells = 1; cells <= 5; cells++) {
    found = new Map(); go(inputs, [], cells, 0);
    if (found.size) return { cells, list: [...found.values()].flatMap((d) => fillings(d.map(([a, b, o]) => ({ in: [a, b].map((x) => (x < 4 ? [0, 1, 3, 4][x] : x + 1)), t: FN[o] })))) };
  }
  return null;
}
function fillings(lamp) {
  const val = V.slice(); let r = [[]];
  lamp.forEach((c) => {
    const at = when(val[c.in[0]], val[c.in[1]]), tables = ALL.filter((t) => at.every((m, i) => !m || t[i] === c.t[i]));
    val.push(apply(c.t, val[c.in[0]], val[c.in[1]])); r = r.flatMap((p) => tables.map((t) => p.concat([{ in: c.in, t }])));
  });
  return r;
}
function values(lamp) { const v = V.slice(); lamp.forEach((c) => v.push(apply(c.t, v[c.in[0]], v[c.in[1]]))); return v; }
/** Which cells hang on the cells of `from`. */
function hanging(lamp, from) { const d = []; lamp.forEach((c, k) => { d[k] = from.includes(k) || c.in.some((x) => x >= 5 && d[x - 5]); }); return d; }

/** Can the night be had by writing one cell anew, with TX from any cell? → how many ways. */
function single(lamp, night) {
  const val = values(lamp); let n = 0;
  lamp.forEach((_, p) => {
    const on = hanging(lamp, [p]), free = val.map((_, x) => x).filter((x) => x < 5 || !on[x - 5]);
    free.forEach((x, i) => free.slice(i + 1).forEach((y) => ALL.forEach((t) => {
      const w = val.slice(); w[5 + p] = apply(t, val[x], val[y]); lamp.forEach((c, k) => { if (k !== p && on[k]) w[5 + k] = apply(c.t, w[c.in[0]], w[c.in[1]]); });
      on.forEach((h, k) => { if (h && w[5 + k] === night) n++; });
    })));
  });
  return n;
}
/** Every way to have the night by writing two cells anew, p first, then q, with TX from q or any cell behind it.
 *  → [{ p, a: [in, in, table], q, b: [in, in, table with '-' where it does not matter], tx }] */
function double(lamp, night) {
  const n = lamp.length, val = values(lamp), out = [];
  for (let p = 0; p < n; p++) for (let q = 0; q < n; q++) if (p !== q) {
    const dep = hanging(lamp, [p, q]), src = val.map((_, x) => x).filter((x) => x < 5 || !dep[x - 5]), first = new Map();
    src.forEach((x, i) => src.slice(i + 1).forEach((y) => ALL.forEach((t) => { const v = apply(t, val[x], val[y]); if (!first.has(v)) first.set(v, [x, y, t]); })));
    for (const [pv, a] of first) {
      const w = val.slice(), have = val.map((_, x) => x < 5 || !dep[x - 5]); w[5 + p] = pv; have[5 + p] = true;
      const settle = (u, h) => lamp.forEach((c, k) => { if (!h[5 + k] && k !== p && k !== q && h[c.in[0]] && h[c.in[1]]) { u[5 + k] = apply(c.t, u[c.in[0]], u[c.in[1]]); h[5 + k] = true; } });
      settle(w, have); const known = val.map((_, x) => x).filter((x) => have[x] && x !== 5 + q);
      const run = (z) => { const u = w.slice(), h = have.slice(); u[5 + q] = z; h[5 + q] = true; settle(u, h); return u.map((v, x) => (h[x] ? v : null)); }, u0 = run(0), u1 = run(F);
      for (let k = 0; k < n; k++) {
        if ((k !== q && have[5 + k]) || u0[5 + k] == null) continue;             // TX from this cell: what has q to be? 0 or 1 where only that gives the night
        const wrong0 = (u0[5 + k] ^ night) >>> 0, wrong1 = (u1[5 + k] ^ night) >>> 0; if ((wrong0 & wrong1) >>> 0) continue;
        known.forEach((x, i) => known.slice(i + 1).forEach((y) => {
          let t = ''; for (const m of when(w[x], w[y])) { const one = (m & wrong0) >>> 0, zero = (m & wrong1) >>> 0; if (one && zero) return; t += one ? '1' : zero ? '0' : '-'; }
          out.push({ p, a, q, b: [x, y, t], tx: k });
        }));
      }
    }
  }
  return out;
}
/** The lamp may be drawn in 16 ways: each of the four inner cells may store the opposite, and the cells that read it are filled to suit.
 *  For every drawing and every night of it: what the reload writes, for the best order of the inputs.
 *  → [{ patch: pickers, cells and the two pins, bits: of that the cells of tables }] */
function patches(lamp, night) {
  const ways = [double(lamp, night), double(lamp, not(night))], out = [];
  for (let pol = 0; pol < 16; pol++) {
    const inv = (x) => (x >= 5 && x < 9 ? (pol >> (x - 5)) & 1 : 0);
    const as = (k, ins, t) => { const r = [0, 1, 2, 3].map((i) => t[(((i >> 1) ^ inv(ins[0])) << 1) | ((i & 1) ^ inv(ins[1]))]).join(''); return inv(5 + k) ? flipAll(r) : r; };
    const drawn = lamp.map((c, k) => ({ in: c.in, t: as(k, c.in, c.t) }));
    [0, 1].forEach((o) => ways[o].forEach((w) => {
      if (inv(5 + w.tx) !== o) return;                                           // TX shows what the cell stores
      const both = (k, [x, y, t]) => { const s = as(k, [x, y], t); return [[[x, y], s], [[y, x], swapIn(s)]].map(([ins, u]) => [ins.filter((z, i) => z !== drawn[k].in[i]).length, [0, 1, 2, 3].filter((i) => u[i] !== '-' && u[i] !== drawn[k].t[i]).length]); };
      let best = null;
      for (const [w1, b1] of both(w.p, w.a)) for (const [w2, b2] of both(w.q, w.b)) { const r = { patch: w1 + w2 + b1 + b2 + 2, bits: b1 + b2 }; if (!best || r.patch < best.patch || (r.patch === best.patch && r.bits < best.bits)) best = r; }
      out.push(best);
    }));
  }
  return out;
}

// ================================================================== fpga-3: every table and delay of four pins
/** All plans that are right in time (unused pins without delay). say(work) is asked for each: → what the caller wants to keep. */
function windows(storm, tests, say) {
  const T = storm.beats * storm.ns + 8, first = Math.min(...tests.map((t) => t.at)), last = Math.max(...tests.map((t) => t.at)), end = Math.min(...tests.map((t) => t.at + t.wave.length));
  const from = last - storm.idle, to = end + storm.idle, need = []; for (let t = first; t < Math.max(...tests.map((x) => x.at + x.wave.length)); t++) need.push(t);
  const bit = (t) => 1 << (t - from + 1), all = need.reduce((m, t) => m | bit(t), 0);
  const kinds = storm.pins.map((p) => {
    const r = [];
    for (let d = 0; d < storm.delays; d++) for (let m = 0; m < 1 << storm.beats; m++) {
      if (!m && d) continue;
      const told = new Array(T).fill(0); for (let b = 0; b < storm.beats; b++) if ((m >> b) & 1) for (let i = 0; i < storm.ns; i++) told[b * storm.ns + p.line + d + i] = 1;
      let mask = 0, ok = true; for (let t = 0; t < T; t++) { let on = told[t]; for (let j = 1; j <= storm.lag; j++) on = on && told[t - j]; if (on) { if (t < from || t >= to) ok = false; else mask |= bit(t); } }
      if (ok) r.push({ mask, delay: d, on: Array.from({ length: storm.beats }, (_, b) => ((m >> b) & 1 ? '1' : '0')).join('') });
    }
    return r;
  });
  const run = (o) => { let n = 0, m = o; while (m) { n++; m &= m << 1; } return n; };                   // longest run of ones
  const kept = [];
  const go = (k, any, two, picked) => {
    if (k === kinds.length) { if ((any & all) === all) { const x = say({ pins: picked.map((p) => ({ delay: p.delay, on: p.on })) }); if (x) kept.push(x); } return; }
    for (const p of kinds[k]) { if (two & p.mask) continue; const o = two | (any & p.mask); if (run(o) > storm.both) continue; go(k + 1, any | p.mask, o, picked.concat([p])); }
  };
  go(0, 0, 0, []);
  return { kinds: kinds.map((x) => x.length), kept };
}

// ================================================================== fpga-4: every plan of pulse widths, beat by beat
/** The fewest pulses that fill all batteries with the buffer never above `lim`, how many plans do it, and one of them.
 *  may(battery, beat, width): only plans where it says yes, e.g. those that a hint describes. */
function pulses(storm, tests, lim, may) {
  const need = storm.cells.map((c) => c.size - c.has), mul = []; let N = 1; need.forEach((n) => { mul.push(N); N *= n + 1; });
  const total = need.reduce((a, x) => a + x, 0), digit = (s, k) => Math.floor(s / mul[k]) % (need[k] + 1);       // s counts what each battery still lacks
  const opts = []; for (let a = 0; a <= storm.wide; a++) for (let b = 0; b <= storm.wide; b++) if (a + b + (a && b ? storm.gap : 0) <= storm.wide) opts.push([a, b, (a ? 1 : 0) + (b ? 1 : 0)]);
  const board = storm.boards.map((b) => b.cells.map((id) => storm.cells.findIndex((c) => c.id === id)));
  const lacks = new Uint8Array(N); for (let s = 0; s < N; s++) { let x = 0; for (let k = 0; k < need.length; k++) x += digit(s, k); lacks[s] = x; }
  let live = [N - 1], min = new Uint8Array(N).fill(255), cnt = new Float64Array(N); min[N - 1] = 0; cnt[N - 1] = 1;
  const steps = []; let come = 0;
  tests.forEach((t, beat) => {
    come += t.come;
    storm.boards.forEach((b, bi) => {
      const [x, y] = board[bi], m2 = new Uint8Array(N).fill(255), c2 = new Float64Array(N), from = new Int32Array(N).fill(-1), next = [];
      for (const s of live) {
        const dx = digit(s, x), dy = digit(s, y), used = total - lacks[s];
        for (const [a, c, n] of opts) {
          if (a > dx || c > dy || ((a || c) && beat < b.from) || used + a + c > come) continue;
          const sip = (k, left, w) => storm.cells[k].sips && w > 1 && need[k] - left < storm.cells[k].sips;     // the first pulses are 1 wide, so what it got tells how many there were
          if (sip(x, dx, a) || sip(y, dy, c) || (may && !(may(x, beat, a) && may(y, beat, c)))) continue;
          if (bi === storm.boards.length - 1 && come - used - a - c > lim) continue;
          const z = s - a * mul[x] - c * mul[y], v = min[s] + n;
          if (m2[z] === 255) next.push(z);
          if (v < m2[z]) { m2[z] = v; c2[z] = cnt[s]; from[z] = s; } else if (v === m2[z]) c2[z] += cnt[s];
        }
      }
      live = next; min = m2; cnt = c2; steps.push({ from, x, y });
    });
  });
  if (min[0] === 255) return { pulses: null, plans: 0, plan: null };
  const plan = storm.cells.map(() => new Array(tests.length).fill(0)); let s = 0;
  for (let i = steps.length - 1; i >= 0; i--) { const st = steps[i], a = st.from[s], beat = Math.floor(i / storm.boards.length); [st.x, st.y].forEach((k) => { plan[k][beat] = digit(a, k) - digit(s, k); }); s = a; }
  return { pulses: min[0], plans: cnt[0], plan };
}

module.exports = { orders, lamps, single, double, patches, windows, pulses, signals: { DARK, MOVE, RX, T1, T0 }, not };
