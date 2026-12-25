/* Design v1.5: exhaustive searches for circuits cheaper than a level's par, in the sequential engine (engine.js).
 *   node tools/design-v15/search.js [--par] [name …]      names: seq1 seq2 seq3 ram-ld   (default: all)
 * --parts N: allow up to N parts (default per search below).
 * --par: search at the par's cost instead (budget + 1): the search must then find the reference's kind of circuit,
 * which shows that it can find one.
 * A search tries every circuit made of the level's palette with total cost ≤ the budget (and at most `maxParts`
 * parts): every input pin wired to a switch or to any part output (loops allowed: that is how memory is made),
 * every lamp wired to a switch or a part output, and runs it on the level's steps (stopping at the first failing
 * step). It prunes only circuits that a cheaper one already covers: a part that no other part and no lamp reads
 * (remove it: cheaper, same behaviour), the order of identical parts, and the two inputs of AND/OR/NOR (symmetric). An input pin
 * left open is not tried: it reads 0, the same as GND, and none of these palettes needs a constant. */
'use strict';
const path = require('path');
require(path.join(__dirname, '..', '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { MAIN } = require('./levels-v15.js')(SPICE);
const E = require('./engine.js')(SPICE);
const LIB = SPICE.LIB;
const SYM = new Set(['AND', 'OR', 'NOR', 'NAND', 'XOR']);

function multisets(types, budget, maxParts) {
  const out = [];
  const rec = (i, left, acc) => {
    if (acc.length) out.push(acc.slice());
    if (acc.length >= maxParts) return;
    for (let j = i; j < types.length; j++) {
      const c = LIB[types[j]].cost;
      if (c <= left) { acc.push(types[j]); rec(j, left - c, acc); acc.pop(); }
    }
  };
  rec(0, budget, []);
  return out;
}

function search(lv, palette, budget, maxParts, timeCapS) {
  const t0 = Date.now();
  let tried = 0, found = [], capped = false;
  const inNames = lv.inputs;
  for (const ms of multisets(palette, budget, maxParts)) {
    const parts = ms.map((t, i) => ({ id: 'X' + (i + 1), type: t, ins: LIB[t].pins.filter((p) => p.dir === 'in').map((p) => p.name), outs: LIB[t].pins.filter((p) => p.dir === 'out').map((p) => p.name) }));
    const sources = inNames.map((n) => 'IN:' + n + '.P').concat(...parts.map((p) => p.outs.map((o) => p.id + '.' + o)));
    const slots = [];
    parts.forEach((p, pi) => p.ins.forEach((pin, k) => slots.push({ pi, pin, k })));
    const choice = new Array(slots.length).fill(0);
    const outSlots = lv.outputs.length;
    const S = sources.length;
    const srcPart = [], partSrcs = parts.map(() => []);
    inNames.forEach(() => srcPart.push(-1));
    parts.forEach((p, pi) => p.outs.forEach(() => { partSrcs[pi].push(srcPart.length); srcPart.push(pi); }));
    // part-level tuple for symmetry: identical consecutive types must have nondecreasing input tuples
    const tupleOf = (pi) => { const r = []; slots.forEach((s, i) => { if (s.pi === pi) r.push(choice[i]); }); return r; };
    const lexLE = (a, b) => { for (let i = 0; i < a.length; i++) { if (a[i] !== b[i]) return a[i] < b[i]; } return true; };
    const rec = (i) => {
      if (capped) return;
      if (i === slots.length) {
        for (let pi = 1; pi < parts.length; pi++) if (parts[pi].type === parts[pi - 1].type && !lexLE(tupleOf(pi - 1), tupleOf(pi))) return;
        // lamps
        const lamp = new Array(outSlots).fill(0);
        const recOut = (j) => {
          if (capped) return;
          if (j === outSlots) {
            // every part is read by another part or a lamp (else removing it is cheaper and changes nothing)
            const used = new Set(lamp);
            slots.forEach((sl, idx) => { const src = srcPart[choice[idx]]; if (src !== sl.pi) used.add(choice[idx]); });
            for (let pi = 0; pi < parts.length; pi++) if (!partSrcs[pi].some((x) => used.has(x))) return;
            tried++;
            if ((tried & 1023) === 0 && (Date.now() - t0) / 1000 > timeCapS) { capped = true; return; }
            const wires = slots.map((sl, idx) => sources[choice[idx]] + '-' + parts[sl.pi].id + '.' + sl.pin)
              .concat(lv.outputs.map((o, k) => sources[lamp[k]] + '-OUT:' + o + '.P'));
            const c = SPICE._lv.circuit(parts.map((p) => SPICE._lv.comp(p.id, p.type, 0, 0)), wires);
            const r = E.runSteps(lv, c, { stopAtFail: true });
            if (r.rows.length === lv.tests.length && r.rows.every((x) => x.passed)) found.push({ types: ms.join(' '), wires });
            return;
          }
          for (let s = 0; s < S; s++) { lamp[j] = s; recOut(j + 1); }
        };
        recOut(0);
        return;
      }
      const sl = slots[i];
      const p = parts[sl.pi];
      for (let s = 0; s < S; s++) {
        if (sl.k === 1 && SYM.has(p.type) && s < choice[i - 1]) continue;
        choice[i] = s;
        rec(i + 1);
      }
    };
    rec(0);
    if (capped) break;
  }
  return { tried, found, capped, s: (Date.now() - t0) / 1000 };
}

const L = (id) => MAIN.find((l) => l.id === id);
const comb = (id, inputs, outputs, fn) => ({
  id, inputs, outputs, mode: 'gate', rails: false, palette: null, sequence: true, clocks: [], layout: SPICE._lv.ioLayout(inputs, inputs.map((_, i) => 100 + 80 * i), outputs, outputs.map((_, i) => 100 + 80 * i)),
  tests: [0, 1, 2, 3].map((k) => { const v = { [inputs[0]]: k >> 1, [inputs[1]]: k & 1 }; return { inputs: v, expected: fn(v) }; }),
});
const SEARCHES = {
  // seq-1: par 8 (two NOR). Anything at 7 or less?
  seq1: () => ({ lv: L('seq-1'), palette: ['NOR', 'OR', 'NOT'], budget: 7, maxParts: 7, cap: 600 }),
  // seq-2: par 9 (SR, two AND, NOT). Anything at 8 or less?
  seq2: () => ({ lv: L('seq-2'), palette: ['SR', 'AND', 'OR', 'NOT', 'NOR'], budget: 8, maxParts: 8, cap: 1200 }),
  // seq-3: par 9 (two DLATCH, NOT). Anything at 8 or less?
  seq3: () => ({ lv: L('seq-3'), palette: ['DLATCH', 'SR', 'NOT', 'AND', 'OR', 'NOR'], budget: 8, maxParts: 8, cap: 1200 }),
  // seq-6: the two load signals LD0 = WE 且 非A, LD1 = WE 且 A cost 5 (NOT, two AND). Any at 4 or less?
  'ram-ld': () => ({ lv: comb('ram-ld', ['A', 'WE'], ['L0', 'L1'], (v) => ({ L0: v.WE & (1 - v.A), L1: v.WE & v.A })), palette: ['MUX', 'AND', 'OR', 'NOT', 'NOR'], budget: 4, maxParts: 4, cap: 300 }),
};

const args = process.argv.slice(2);
const atPar = args.includes('--par');
const pi = args.indexOf('--parts');
const partsCap = pi >= 0 ? +args[pi + 1] : null;
const rest = args.filter((a, i) => a !== '--par' && (pi < 0 || (i !== pi && i !== pi + 1)));
const names = rest.length ? rest : Object.keys(SEARCHES);
for (const n of names) {
  const q = SEARCHES[n]();
  if (atPar) q.budget += 1;
  if (partsCap) { q.maxParts = partsCap; q.cap = 3000; }
  const r = search(q.lv, q.palette, q.budget, q.maxParts, q.cap);
  console.log(n.padEnd(7) + ' palette ' + q.palette.join(' ') + ', cost <= ' + q.budget + ', <= ' + q.maxParts + ' parts: ' + r.tried + ' circuits in ' + r.s.toFixed(1) + ' s' +
    (r.capped ? ' (TIME CAP: not settled)' : '') + ' -> ' + (r.found.length ? r.found.length + ' pass, e.g. ' + r.found[0].types + ': ' + r.found[0].wires.join(' ') : 'none passes'));
}
