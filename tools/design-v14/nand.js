/* Design v1.4: flat NAND builds of every gate-mode part, old and proposed.
 * A part's LIB cost is the number of 2-input NANDs of its cheapest build, its delay the NAND depth from any input
 * to any output (logic.js: HA 5/3, FA 9/6). build(type) returns { cost, delay, ok } where ok says the NAND
 * network computes the part's eval for every input row. Used by check.js; run alone it prints the table:
 *   node tools/design-v14/nand.js */
'use strict';

function makeBuilder(nIn) {
  const rows = 1 << nIn, mask = (1n << BigInt(rows)) - 1n;
  let cost = 0;
  const input = (i) => { // vector of input i (MSB first, like truthTable)
    let v = 0n;
    for (let r = 0; r < rows; r++) if ((r >> (nIn - 1 - i)) & 1) v |= 1n << BigInt(r);
    return { v, d: 0 };
  };
  const ONE = { v: mask, d: -Infinity }, ZERO = { v: 0n, d: -Infinity };
  const nand = (a, b) => { cost++; return { v: ~(a.v & b.v) & mask, d: Math.max(a.d, b.d) + 1 }; };
  const g = {};
  g.NAND = (a, b) => [nand(a, b)];
  g.NOT = (a) => [nand(a, a)];
  g.AND = (a, b) => g.NOT(nand(a, b));
  g.OR = (a, b) => [nand(g.NOT(a)[0], g.NOT(b)[0])];
  g.NOR = (a, b) => g.NOT(g.OR(a, b)[0]);
  g.XOR = (a, b) => { const n = nand(a, b); return [nand(nand(a, n), nand(b, n))]; };
  g.XNOR = (a, b) => g.NOT(g.XOR(a, b)[0]);
  g.MUX = (a, b, s) => [nand(nand(a, g.NOT(s)[0]), nand(b, s))];
  g.MAJ = (a, b, c) => [nand(g.AND(nand(a, b), nand(a, c))[0], nand(b, c))];
  g.HA = (a, b) => { const n = nand(a, b); return [nand(nand(a, n), nand(b, n)), nand(n, n)]; };
  g.FA = (a, b, c) => {
    const n1 = nand(a, b), x = nand(nand(a, n1), nand(b, n1));
    const n5 = nand(x, c);
    return [nand(nand(x, n5), nand(c, n5)), nand(n1, n5)];
  };
  // ---- proposed parts: the cheapest builds we know (see check.js for the matching level references)
  g.ADD4 = (a3, a2, a1, a0, b3, b2, b1, b0, cin) => {
    const [s0, c1] = g.FA(a0, b0, cin), [s1, c2] = g.FA(a1, b1, c1), [s2, c3] = g.FA(a2, b2, c2), [s3, c4] = g.FA(a3, b3, c3);
    return [c4, s3, s2, s1, s0];
  };
  g.SUB4 = (a3, a2, a1, a0, b3, b2, b1, b0) => g.ADD4(a3, a2, a1, a0, g.NOT(b3)[0], g.NOT(b2)[0], g.NOT(b1)[0], g.NOT(b0)[0], ONE);
  // CMP4, cheapest build we know (44): a ripple comparator, the highest bit that differs decides
  g.CMP4 = (a3, a2, a1, a0, b3, b2, b1, b0) => {
    const x = [g.XOR(a0, b0)[0], g.XOR(a1, b1)[0], g.XOR(a2, b2)[0], g.XOR(a3, b3)[0]];
    let lt = g.AND(x[0], b0)[0];
    [[b1, x[1]], [b2, x[2]], [b3, x[3]]].forEach(([b, xi]) => { lt = g.MUX(lt, b, xi)[0]; });
    const eq = g.NOR(g.OR(x[3], x[2])[0], g.OR(x[1], x[0])[0])[0];
    return [g.NOR(lt, eq)[0], eq, lt];
  };
  // the same part as alu-3 builds it in its palette (SUB4, NOT, AND, OR, NOR): 53
  g.CMP4_SUB = (...v) => {
    const [c, d3, d2, d1, d0] = g.SUB4(...v);
    const nz = g.OR(g.OR(d3, d2)[0], g.OR(d1, d0)[0])[0];
    return [g.AND(c, nz)[0], g.NOT(nz)[0], g.NOT(c)[0]];
  };
  g.MUL2 = (a1, a0, b1, b0) => {
    const n00 = nand(a0, b0), p0 = nand(n00, n00);
    const p1 = g.XOR(nand(a1, b0), nand(a0, b1))[0];
    const h = g.AND(a1, b1)[0];
    return [g.AND(h, p0)[0], g.AND(h, n00)[0], p1, p0];
  };
  g.ALU1 = (f1, f0, a, b, cin) => {
    const x = g.XOR(b, f0)[0];
    const [s, c] = g.FA(a, x, cin);
    const l = g.MAJ(a, b, f0)[0];
    return [g.MUX(l, s, f1)[0], g.AND(c, f1)[0]];
  };
  // ALU4, cheapest build we know: one shared carry gate instead of one per slice (104 < 4 × ALU1 + 10 = 110)
  g.ALU4 = (f1, f0, a3, a2, a1, a0, b3, b2, b1, b0) => {
    const x = [b3, b2, b1, b0].map((b) => g.XOR(b, f0)[0]);
    const [c4, s3, s2, s1, s0] = g.ADD4(a3, a2, a1, a0, x[0], x[1], x[2], x[3], f0);
    const l = [[a3, b3], [a2, b2], [a1, b1], [a0, b0]].map(([a, b]) => g.MAJ(a, b, f0)[0]);
    const y = [s3, s2, s1, s0].map((s, i) => g.MUX(l[i], s, f1)[0]);
    const z = g.NOR(g.OR(y[0], y[1])[0], g.OR(y[2], y[3])[0])[0];
    return [g.AND(c4, f1)[0], y[0], y[1], y[2], y[3], z];
  };
  // the same part as the boss level builds it: four ALU1 slices, CIN of the first = F0, and a zero detector
  g.ALU4_SLICES = (f1, f0, a3, a2, a1, a0, b3, b2, b1, b0) => {
    const [y0, c1] = g.ALU1(f1, f0, a0, b0, f0), [y1, c2] = g.ALU1(f1, f0, a1, b1, c1);
    const [y2, c3] = g.ALU1(f1, f0, a2, b2, c2), [y3, c4] = g.ALU1(f1, f0, a3, b3, c3);
    const z = g.NOR(g.OR(y3, y2)[0], g.OR(y1, y0)[0])[0];
    return [c4, y3, y2, y1, y0, z];
  };
  return { g, input, rows, get cost() { return cost; }, reset() { cost = 0; } };
}

/** NAND build of `type` (a key of SPICE.LIB with an eval): cost, delay, and whether it matches eval on every row. */
function build(SPICE, type, impl) {
  const lib = SPICE.LIB[type];
  const nIn = lib.pins.filter((p) => p.dir === 'in').length;
  const B = makeBuilder(nIn);
  impl = impl || type;
  if (!B.g[impl]) return null;
  const ins = Array.from({ length: nIn }, (_, i) => B.input(i));
  B.reset();
  const outs = B.g[impl](...ins);
  let ok = true;
  for (let r = 0; r < B.rows && ok; r++) {
    const iv = Array.from({ length: nIn }, (_, i) => (r >> (nIn - 1 - i)) & 1);
    const want = lib.eval(iv);
    outs.forEach((o, j) => { if (Number((o.v >> BigInt(r)) & 1n) !== (want[j] ? 1 : 0)) ok = false; });
  }
  return { cost: B.cost, delay: Math.max(...outs.map((o) => o.d)), ok };
}

module.exports = { makeBuilder, build };

if (require.main === module) {
  require('../../src/logic.js');
  const SPICE = globalThis.SPICE;
  require('./parts.js').install(SPICE);
  console.log('type   LIB cost/delay   NAND build cost/delay   matches eval');
  for (const t of Object.keys(SPICE.LIB)) {
    if (SPICE.LIB[t].mode !== 'gate') continue;
    const b = build(SPICE, t);
    console.log(t.padEnd(6), String(SPICE.LIB[t].cost + '/' + SPICE.LIB[t].delay).padEnd(16), String(b.cost + '/' + b.delay).padEnd(23), b.ok);
  }
  let s = build(SPICE, 'ALU4', 'ALU4_SLICES');
  console.log('ALU4 as four ALU1 slices + zero detector (alu-7):', s.cost + '/' + s.delay, s.ok);
  s = build(SPICE, 'CMP4', 'CMP4_SUB');
  console.log('CMP4 as SUB4 + flag gates (alu-3):', s.cost + '/' + s.delay, s.ok);
}
