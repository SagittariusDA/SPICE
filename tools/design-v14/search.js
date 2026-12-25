/* Design v1.4: exhaustive search for cheaper circuits (gate mode, NAND-equivalent cost).
 * A signal is the truth vector of a net over every row of the table (bit r = value in row r). A search state is
 * the list of signals on the board: the input switches, the constants (levels with rails) and the outputs of the
 * parts placed so far. Parts are added in a canonical order (consecutive parts that do not depend on each other
 * come in increasing key order; symmetric inputs sorted), so every circuit is visited in one order only, and a
 * part must make a signal that is not on the board yet. Lamps can be wired to any signal, so a state solves the
 * level once every target vector is on the board. Iterative deepening on the cost budget finds the cheapest.
 *   node tools/design-v14/search.js [fa|mul|cmp|zero|alu1]   (no argument: all of them; alu1 takes about half an hour) */
'use strict';
require('../../src/logic.js');
const SPICE = globalThis.SPICE;
require('./parts.js').install(SPICE);

const SYM = { NAND: 1, AND: 1, OR: 1, NOR: 1, XOR: 1, XNOR: 1, MAJ: 1, HA: 1, FA: 1 };
const maj = (a, b, c) => (a & b) | (a & c) | (b & c);
// bitwise evaluation of a part on whole truth vectors (rows <= 32, so a vector is one 32-bit word)
const VEC = {
  NAND: (M, a, b) => [~(a & b) & M], NOT: (M, a) => [~a & M], AND: (M, a, b) => [a & b], OR: (M, a, b) => [a | b],
  NOR: (M, a, b) => [~(a | b) & M], XOR: (M, a, b) => [a ^ b], XNOR: (M, a, b) => [~(a ^ b) & M],
  MUX: (M, a, b, s) => [(a & ~s) | (b & s)], MAJ: (M, a, b, c) => [maj(a, b, c)],
  HA: (M, a, b) => [a ^ b, a & b], FA: (M, a, b, c) => [a ^ b ^ c, maj(a, b, c)],
  MUL2: (M, a1, a0, b1, b0) => { const c1 = a1 & b0 & a0 & b1; return [a1 & b1 & c1, (a1 & b1) ^ c1, (a1 & b0) ^ (a0 & b1), a0 & b0]; },
  ALU1: (M, f1, f0, a, b, c) => { const x = b ^ f0; return [(maj(a, b, f0) & ~f1 & M) | ((a ^ x ^ c) & f1), maj(a, x, c) & f1]; },
};

function vectorsOf(nIn, fn) { // fn(rowInputs[]) -> outputs[]  =>  one vector per output
  const rows = 1 << nIn, outs = [];
  for (let r = 0; r < rows; r++) {
    const iv = Array.from({ length: nIn }, (_, i) => (r >> (nIn - 1 - i)) & 1);
    fn(iv).forEach((b, j) => { outs[j] = ((outs[j] || 0) | ((b ? 1 : 0) << r)) >>> 0; });
  }
  return outs;
}

function partOps(types) {
  return types.map((t, ti) => {
    const lib = SPICE.LIB[t];
    const nin = lib.pins.filter((p) => p.dir === 'in').length;
    if (!VEC[t]) throw new Error('no vector form for ' + t);
    return { t, ti, nin, nout: lib.pins.length - nin, cost: lib.cost, sym: !!SYM[t], ev: VEC[t] };
  });
}

/**
 * search({ nIn, fn, types, budget, consts, maxParts }) -> { cost, parts, nodes }
 * fn: the level's function (row inputs -> target outputs); types: the palette; consts: true when VDD/GND are on the
 * board. Finds the cheapest circuit with cost <= budget (and at most maxParts parts); cost null when there is none.
 */
function search(o) {
  const rows = 1 << o.nIn, M = rows === 32 ? 0xffffffff : (2 ** rows - 1);
  const targets = vectorsOf(o.nIn, o.fn).map((v) => v >>> 0);
  const ops = partOps(o.types).sort((a, b) => a.cost - b.cost || a.ti - b.ti);
  const minCost = ops[0].cost, maxOut = Math.max(...ops.map((p) => p.nout)), maxIn = Math.max(...ops.map((p) => p.nin));
  const sig = vectorsOf(o.nIn, (iv) => iv);
  if (o.consts) sig.push(0, M >>> 0);
  const have = new Map(); // vector -> count on the board
  const add = (v) => have.set(v, (have.get(v) || 0) + 1);
  const del = (v) => { const c = have.get(v) - 1; if (c) have.set(v, c); else have.delete(v); };
  sig.forEach(add);
  let miss = targets.filter((t) => !have.has(t)).length;
  let found = null, nodes = 0;
  const parts = [];
  // dead-part bound: every part must end up driving a lamp or another part. `owner[i]` = the part that makes signal
  // i (-1 for switches and constants); `uses[k]` = how many later inputs read part k; `dead` = parts with no use
  // that drive no lamp. Each further part reads at most maxIn of them, so at least ceil(dead / maxIn) more parts.
  const owner = sig.map(() => -1), uses = [], hits = [];
  let dead = 0;
  const cmpKey = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };
  function dfs(cost, prevKey, prevLo, budget) {
    nodes++;
    if (miss === 0) { found = { cost, parts: parts.map((p) => ({ type: p.type, ins: p.ins.slice() })) }; return true; }
    if (cost + Math.max(Math.ceil(miss / maxOut), Math.ceil(dead / maxIn)) * minCost > budget) return false;
    if (o.maxParts && parts.length >= o.maxParts) return false;
    const n = sig.length, idx = [];
    for (const op of ops) {
      if (cost + op.cost > budget) continue;
      const rec = (k, lo) => {
        if (k === op.nin) {
          let usesPrev = false;
          for (let q = 0; q < op.nin; q++) if (idx[q] >= prevLo) usesPrev = true;
          // key: inputs sorted high to low, then the type
          const key = idx.slice(0, op.nin).sort((a, b) => b - a); key.push(op.ti);
          if (!usesPrev && prevKey && cmpKey(key, prevKey) <= 0) return false;
          const outs = op.ev(M, ...idx.slice(0, op.nin).map((i) => sig[i])).map((v) => v >>> 0);
          let fresh = 0;
          for (let j = 0; j < outs.length; j++) if (!have.has(outs[j]) && outs.indexOf(outs[j]) === j) fresh++;
          if (!fresh) return false;
          const before = miss, deadBefore = dead;
          let hit = false;
          for (const v of outs) { if (targets.includes(v)) hit = true; if (!have.has(v) && targets.includes(v)) miss -= targets.filter((t) => t === v).length; add(v); sig.push(v); owner.push(parts.length); }
          const fed = [...new Set(idx.slice(0, op.nin).map((i) => owner[i]).filter((k) => k >= 0))];
          for (const k of fed) { if (uses[k] === 0 && !hits[k]) dead--; uses[k]++; }
          uses.push(0); hits.push(hit); if (!hit) dead++;
          parts.push({ type: op.t, ins: idx.slice(0, op.nin) });
          const ok = dfs(cost + op.cost, key, n, budget);
          parts.pop(); uses.pop(); hits.pop();
          for (const k of fed) uses[k]--;
          for (const v of outs) { sig.pop(); owner.pop(); del(v); }
          miss = before; dead = deadBefore;
          return ok;
        }
        for (let i = op.sym ? lo : 0; i < n; i++) { idx[k] = i; if (rec(k + 1, i)) return true; }
        return false;
      };
      if (rec(0, 0)) return true;
    }
    return false;
  }
  for (let B = minCost; B <= o.budget; B++) {
    if (dfs(0, null, 0, B)) return Object.assign(found, { nodes });
    if (o.onLevel) o.onLevel(B, nodes); // nothing at cost B: a lower bound if the run is stopped later
  }
  return { cost: null, nodes };
}

/** Readable form of a found circuit: X1 = AND(A1, B0) … with signal names. */
function describe(found, inNames, consts) {
  if (!found || !found.parts) return '—';
  const names = inNames.slice();
  if (consts) names.push('0', '1');
  return found.parts.map((p, k) => {
    const lib = SPICE.LIB[p.type];
    const outs = lib.pins.filter((q) => q.dir === 'out').map((q) => 'X' + (k + 1) + '.' + q.name);
    const s = 'X' + (k + 1) + '=' + p.type + '(' + p.ins.map((i) => names[i]).join(',') + ')';
    outs.forEach((n) => names.push(n));
    return s;
  }).join('  ');
}

module.exports = { search, describe, vectorsOf };

if (require.main === module) {
  const { num, bits } = require('./parts.js');
  const G = ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ'];
  const run = (label, o, names) => {
    const t0 = Date.now();
    const r = search(Object.assign({ onLevel: (B, n) => console.error('  ' + label.split(':')[0] + ': nothing at cost ' + B + ' (' + n + ' states, ' + (Date.now() - t0) + ' ms)') }, o));
    console.log('\n' + label + '\n  budget ' + o.budget + (o.maxParts ? ', at most ' + o.maxParts + ' parts' : '') +
      ': ' + (r.cost == null ? 'nothing' : 'cost ' + r.cost + '  ' + describe(r, names, o.consts)) +
      '  (' + r.nodes + ' states, ' + (Date.now() - t0) + ' ms)');
    return r;
  };
  const only = process.argv[2];
  // Iterative deepening: "cost c" means nothing cheaper exists in that palette (within maxParts, when given).
  const S = {
    // alu-1: is FA (9) the cheapest one-bit stage? Every LIB part of cost c is a build of c NANDs (nand.js), so a
    // NAND-only search settles it for every palette: none with 8 NANDs or fewer.
    fa: () => run('alu-1, one bit (full adder), NAND only, cost <= 9',
      { nIn: 3, fn: ([a, b, c]) => [(a + b + c) & 1, (a + b + c) >> 1], types: ['NAND'], budget: 9 }, ['A', 'B', 'CIN']),
    // alu-4 in its palette: 17 is the minimum (the textbook 4 AND + 2 HA is 18)
    mul: () => run('alu-4: 2x2 multiplier, palette AND OR XOR HA FA, cost <= 17',
      { nIn: 4, fn: (v) => bits(num(v.slice(0, 2)) * num(v.slice(2)), 4), types: ['AND', 'OR', 'XOR', 'HA', 'FA'], budget: 17 }, ['A1', 'A0', 'B1', 'B0']),
    // alu-3: the flags after SUB4 (inputs C, D3..D0) in alu-3's palette
    cmp: () => run('alu-3: GT EQ LT from SUB4\'s C D3 D2 D1 D0, palette NOT AND OR NOR, cost <= 13',
      { nIn: 5, fn: ([c, d3, d2, d1, d0]) => { const z = !(d3 | d2 | d1 | d0); return [c && !z, z, !c].map(Number); }, types: ['NOT', 'AND', 'OR', 'NOR'], budget: 13 },
      ['C', 'D3', 'D2', 'D1', 'D0']),
    // alu-7: the zero flag in alu-7's palette
    zero: () => run('alu-7: zero flag of Y3..Y0, palette NOT NAND AND OR NOR, cost <= 10',
      { nIn: 4, fn: (v) => [v.every((b) => !b) ? 1 : 0], types: ['NOT', 'NAND', 'AND', 'OR', 'NOR'], budget: 10 }, ['Y3', 'Y2', 'Y1', 'Y0']),
    // NAND only covers every palette (each LIB part of cost c is a c-NAND build), and its search space is far smaller
    zeroN: () => run('alu-7: zero flag of Y3..Y0, NAND only, cost <= 10',
      { nIn: 4, fn: (v) => [v.every((b) => !b) ? 1 : 0], types: ['NAND'], budget: 10 }, ['Y3', 'Y2', 'Y1', 'Y0']),
    cmpN: () => run('alu-3: GT EQ LT from SUB4\'s C D3 D2 D1 D0, NAND only, cost <= 13',
      { nIn: 5, fn: ([c, d3, d2, d1, d0]) => { const z = !(d3 | d2 | d1 | d0); return [c && !z, z, !c].map(Number); }, types: ['NAND'], budget: 13 },
      ['C', 'D3', 'D2', 'D1', 'D0']),
    // alu-6: the ALU slice, at most 5 parts (does not finish: ~5x per cost step, cost 8 after 5 min)
    alu1: () => run('alu-6: ALU slice, palette all gates + HA + FA, cost <= 25, at most 5 parts',
      { nIn: 5, fn: (v) => SPICE.LIB.ALU1.eval(v), types: G.concat(['HA', 'FA']), budget: 25, maxParts: 5 }, ['F1', 'F0', 'A', 'B', 'CIN']),
  };
  // with no argument: the quick ones only (fa ~20 s, mul ~1 min); the others run for many minutes
  const quick = ['fa', 'mul'];
  for (const k of Object.keys(S)) if (only ? only === k : quick.includes(k)) S[k]();
}
