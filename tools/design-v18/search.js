/* SPICE — tools/design-v18/search.js: is the par the best there is? (docs/DESIGN-v18-cpu.md §9). Design-only.
 *
 *   node tools/design-v18/search.js            the circuits (half a minute)
 *   node tools/design-v18/search.js walk 60    the programs: a random walk, 60 s for each level and goal
 *
 * Circuits: every signal is a column of bits, one for each row that is tested; a circuit is the set of columns it can make. The
 * search deepens by cost and tries every gate of the 零件栏 on every pair of columns there is. "No cheaper circuit" therefore
 * means: none out of NOT NAND AND OR NOR XOR MUX, for exactly the rows that the level tests.
 * Programs: search.c next to this file goes through all programs of a given length (cc -O3 -o ps search.c); its results are in
 * the document. The walk (walk.js) looks for shorter and faster ones around the best that is known. */
'use strict';
const E = require('./engine.js')(), { I, LIB } = E, { LEVELS } = require('./levels-v18.js')(E.SPICE, I);
const level = (id) => LEVELS.find((l) => l.id === id);

/** The cheapest way to get all targets out of the inputs. rows: number of bits; inputs, targets: columns as numbers, a target is
 * { v, care }. → { cost, gates } or null above max. */
function cheapest(rows, inputs, targets, gates, max, budget) {
  const ALL = rows === 32 ? 0xffffffff : (1 << rows) - 1, has = (set, t) => set.some((f) => ((f ^ t.v) & t.care) === 0);
  const inv = (x) => (~x & ALL) >>> 0, ops = { NAND: (a, b) => inv(a & b), AND: (a, b) => (a & b) >>> 0, OR: (a, b) => (a | b) >>> 0, NOR: (a, b) => inv(a | b), XOR: (a, b) => (a ^ b) >>> 0 };
  const two = Object.keys(ops).filter((g) => gates.includes(g)).map((g) => [g, ops[g], LIB[g].cost]), mux = gates.includes('MUX') ? LIB.MUX.cost : 0, not = LIB.NOT.cost;
  let nodes = 0, out = false;
  /* What is still to pay at least: every missing target needs a gate of its own, 1 or more. A target that is 1 in a single row
   * (one wire out of four) costs 2 as long as its complement is not there: a NAND makes it only from that complement. */
  const lone = targets.map((t) => t.care === ALL && (t.v & (t.v - 1)) === 0);
  const least = (set) => { let s = 0; targets.forEach((t, k) => { if (!has(set, t)) s += lone[k] && !set.includes(inv(t.v)) ? 2 : 1; }); return s; };
  let best = null; const seen = new Map();
  const dfs = (set, left, list) => {
    if (out || best) return; if (++nodes > budget) { out = true; return; }
    if (targets.every((t) => has(set, t))) { best = list.slice(); return; }
    if (least(set) > left) return;
    if (left === 1) { // only a NAND or a NOT is left, and it must be the target
      const t = targets.find((x) => !has(set, x)), hit = (f) => ((f ^ t.v) & t.care) === 0;
      for (let i = 0; i < set.length; i++) for (let j = i; j < set.length; j++) { const f = inv(set[i] & set[j]); if (hit(f)) { best = list.concat([[i === j ? 'NOT' : 'NAND', set[i], set[j], f]]); return; } }
      return;
    }
    const k = set.slice().sort((a, b) => a - b).join(','), old = seen.get(k); if (old !== undefined && old >= left) return; seen.set(k, left);
    const cand = new Map(), put = (f, c, how) => { if (f === 0 || set.includes(f)) return; const o = cand.get(f); if (!o || o[0] > c) cand.set(f, [c, how]); };
    for (let i = 0; i < set.length; i++) {
      put(inv(set[i]), not, ['NOT', set[i]]);
      for (let j = i + 1; j < set.length; j++) for (const [g, f, c] of two) put(f(set[i], set[j]), c, [g, set[i], set[j]]);
      if (mux && mux <= left) for (let a = 0; a < set.length; a++) for (let b = 0; b < set.length; b++) if (a !== b) put(((set[a] & inv(set[i])) | (set[b] & set[i])) >>> 0, mux, ['MUX', set[a], set[b], set[i]]);
    }
    // targets first, then the cheap ones
    const order = [...cand.entries()].filter(([, [c]]) => c <= left).sort((a, b) => (targets.some((t) => ((a[0] ^ t.v) & t.care) === 0) ? 0 : 1) - (targets.some((t) => ((b[0] ^ t.v) & t.care) === 0) ? 0 : 1) || a[1][0] - b[1][0]);
    for (const [f, [c, how]] of order) { dfs(set.concat([f]), left - c, list.concat([how.concat([f])])); if (best || out) return; }
  };
  for (let c = 0; c <= max; c++) { seen.clear(); dfs(inputs.slice(), c, []); if (best) return { cost: c, gates: best.map((g) => g[0]).join(' '), list: best, nodes }; if (out) return { cost: null, below: c, nodes }; }
  return { cost: null, below: max + 1, nodes };
}
const column = (rows, f) => rows.reduce((s, r, i) => (f(r) ? (s | (1 << i)) >>> 0 : s), 0), full = (n) => (n === 32 ? 0xffffffff : (1 << n) - 1);

function circuits() {
  const say = (what, r, t0) => console.log(what.padEnd(58) + (r.cost === null ? 'not below ' + r.below : r.cost + '  (' + r.gates + ')') + '   ' + r.nodes + ' sets, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s');
  const G = ['NOT', 'NAND', 'AND', 'OR', 'NOR', 'XOR', 'MUX'];
  { // cpu-1: five codes; F1F0 does not matter when MV = 1
    const t0 = Date.now(), ops = [1, 2, 4, 5, 6], b = (k) => column(ops, (o) => o >> k & 1), all = full(5), care = column(ops, (o) => o !== 4);
    say('cpu-1  F1, F0, MV for the five codes', cheapest(5, [b(2), b(1), b(0)], [{ v: column(ops, (o) => o < 4), care }, { v: column(ops, (o) => o === 2 || o === 6), care }, { v: column(ops, (o) => o === 4), care: all }], level('cpu-1').palette, 12, 3e6), t0);
  }
  { // cpu-3: who listens (two bits), who speaks (two bits and NUM), every row
    let t0 = Date.now(); const r4 = [0, 1, 2, 3], r8 = [0, 1, 2, 3, 4, 5, 6, 7], P = level('cpu-3').palette.filter((g) => G.includes(g));
    say('cpu-3  four LD from D1 D0', cheapest(4, [column(r4, (x) => x >> 1 & 1), column(r4, (x) => x & 1)], r4.map((k) => ({ v: column(r4, (x) => x === k), care: 15 })), P, 12, 4e6), t0);
    t0 = Date.now();
    say('cpu-3  four EN from S1 S0 NUM', cheapest(8, [column(r8, (x) => x >> 1 & 1), column(r8, (x) => x & 1), column(r8, (x) => x >> 2 & 1)], r4.map((k) => ({ v: column(r8, (x) => x === k), care: 255 })), P, 15, 2e7), t0);
  }
  { /* cpu-4: LD of the PC from OP and the stored Z: on all 32 cases, and on those that the tapes go through. Which Z a line
     * sees depends on the store: a DFF shows the old one until the edge, a latch is open while a line calculates and shows the new
     * one. A case with an unknown Z counts for both values. */
    const lv = level('cpu-4'), latch = new Set(), dff = new Set(), add = (set, op, z) => (z === 'X' ? [0, 1] : [z]).forEach((v) => set.add(op * 2 + v));
    for (const t of lv.tapes) for (const b of I.run(lv.data.XROM, t.tape, { expect: t.expect }).beats) { add(dff, b.w >> 8, b.before); add(latch, b.w >> 8, ['ADD', 'SUB', 'AND', 'OR'].includes(b.name) ? b.z : b.before); }
    const jump = (x) => (x >> 1 & 7) === 7 && (x >> 4 & 1 || x & 1), test = (rows, what) => { const t0 = Date.now(), b = (k) => column(rows, (x) => x >> k & 1); say('cpu-4  LD, ' + what, cheapest(rows.length, [b(4), b(3), b(2), b(1), b(0)], [{ v: column(rows, jump), care: full(rows.length) }], lv.palette, 9, 2e7), t0); }, up = (s) => [...s].sort((a, b) => a - b);
    test(Array.from({ length: 32 }, (_, i) => i), 'all 32 cases of OP and Z'); test(up(latch), 'the ' + latch.size + ' cases of the tapes with a latch'); test(up(dff), 'the ' + dff.size + ' cases of the tapes with a DFF');
  }
}
module.exports = { cheapest, column, full };
if (require.main === module) { if (process.argv[2] === 'walk') require('./walk.js')(E, LEVELS, +process.argv[3] || 30, process.argv[4]); else circuits(); }
