/* Design v1.5: NAND builds of the tier-5 parts, as circuits for the sequential engine (engine.js).
 * Every build uses NAND (cost 1), NOT (1) and AND (2) only, so its cost is its NAND count. The clocked parts are
 * built from DFF chips (cost 8 each: the six-NAND build below)
 * plus NAND logic for the next state and the outputs; CLK goes straight to every DFF (no gated clock).
 * check.js runs each build on the level that unlocks the part (it must pass) and asserts that the part's LIB
 * cost equals the build's cost and its LIB delay the build's delay under the delay rule of §3.5:
 *   level parts: longest path from any input to any output; clocked parts: from CLK to any output
 *   (RAM2 also: comb.delay = from A to DO).
 * Run alone it prints the table:  node tools/design-v15/nand.js */
'use strict';

module.exports = function makeBuilds(SPICE) {
  const { circuit } = SPICE._lv;

  function builder() {
    const comps = [], wires = [];
    let k = 0;
    const gate = (type) => { const id = 'X' + (++k); comps.push({ id, type, x: 0, y: 0 }); return id; };
    const w = (src, dst) => wires.push(src + '-' + dst);
    const g = (type, ...srcs) => {
      const id = gate(type);
      const pins = SPICE.LIB[type].pins;
      pins.filter((p) => p.dir === 'in').forEach((p, i) => { if (srcs[i] != null) w(srcs[i], id + '.' + p.name); });
      return pins.filter((p) => p.dir === 'out').map((p) => id + '.' + p.name);
    };
    const nand = (a, b) => g('NAND', a, b)[0];
    const not = (a) => g('NOT', a)[0];
    const and = (a, b) => g('AND', a, b)[0];
    const or = (a, b) => nand(not(a), not(b));
    const xor = (a, b) => { const n = nand(a, b); return nand(nand(a, n), nand(b, n)); };
    const ha = (a, b) => { const n = nand(a, b); return [nand(nand(a, n), nand(b, n)), not(n)]; };
    const fa = (a, b, c) => { const n1 = nand(a, b), x = nand(nand(a, n1), nand(b, n1)), n5 = nand(x, c); return [nand(nand(x, n5), nand(c, n5)), nand(n1, n5)]; };
    const maj = (a, b, c) => nand(and(nand(a, b), nand(a, c)), nand(b, c));
    const mux = (a, b, s, ns) => nand(nand(a, ns), nand(b, s)); // 3 NAND, with a shared inverted select
    const dff = (d, clk) => g('DFF', d, clk)[0];
    const out = (src, name) => w(src, 'OUT:' + name + '.P');
    const IN = (n) => 'IN:' + n + '.P';
    return { gate, w, g, nand, not, and, or, xor, ha, fa, maj, mux, dff, out, IN, done: () => circuit(comps, wires) };
  }

  const B = {};
  // SR: S, R active high; Q = NAND(非S, QN), QN = NAND(非R, Q)
  B.SR = () => {
    const b = builder();
    const ns = b.not(b.IN('S')), nr = b.not(b.IN('R'));
    const q = b.gate('NAND'), qn = b.gate('NAND');
    b.w(ns, q + '.A'); b.w(qn + '.Y', q + '.B'); b.w(nr, qn + '.A'); b.w(q + '.Y', qn + '.B');
    b.out(q + '.Y', 'Q'); b.out(qn + '.Y', 'QN');
    return b.done();
  };
  // DLATCH: the four-NAND gated latch: s = NAND(D, E), r = NAND(s, E), Q = NAND(s, QN), QN = NAND(r, Q).
  // five.DLATCH (r = NAND(非D, E)) is the textbook form, one dearer; both pass seq-2's steps.
  B.DLATCH = (five) => {
    const b = builder();
    const s = b.nand(b.IN('D'), b.IN('E')), r = !five ? b.nand(s, b.IN('E')) : b.nand(b.not(b.IN('D')), b.IN('E'));
    const q = b.gate('NAND'), qn = b.gate('NAND');
    b.w(s, q + '.A'); b.w(qn + '.Y', q + '.B'); b.w(r, qn + '.A'); b.w(q + '.Y', qn + '.B');
    b.out(q + '.Y', 'Q');
    return b.done();
  };
  // DFF: the classic six-NAND edge-triggered flip-flop of the TTL 7474; its one gate with three inputs is AND + NAND
  // (3), so 8. ms.DFF: master-slave of two five-NAND latches (the master open while CLK = 0, the slave while
  // CLK = 1; the slave takes 非D from the master's QN): 2 NOT + 8 NAND = 10. Both pass seq-3's steps.
  B.DFF = (ms) => {
    const b = builder();
    const clk = b.IN('CLK');
    if (ms) {
      const nclk = b.not(clk), nd = b.not(b.IN('D'));
      const ms = b.nand(b.IN('D'), nclk), mr = b.nand(nd, nclk);
      const mq = b.gate('NAND'), mqn = b.gate('NAND');
      b.w(ms, mq + '.A'); b.w(mqn + '.Y', mq + '.B'); b.w(mr, mqn + '.A'); b.w(mq + '.Y', mqn + '.B');
      const ss = b.nand(mq + '.Y', clk), sr = b.nand(mqn + '.Y', clk);
      const q = b.gate('NAND'), qn = b.gate('NAND');
      b.w(ss, q + '.A'); b.w(qn + '.Y', q + '.B'); b.w(sr, qn + '.A'); b.w(q + '.Y', qn + '.B');
      b.out(q + '.Y', 'Q');
      return b.done();
    }
    const g1 = b.gate('NAND'), g2 = b.gate('NAND'), a = b.gate('AND'), g3 = b.gate('NAND'), g4 = b.gate('NAND'), g5 = b.gate('NAND'), g6 = b.gate('NAND');
    b.w(g4 + '.Y', g1 + '.A'); b.w(g2 + '.Y', g1 + '.B');
    b.w(g1 + '.Y', g2 + '.A'); b.w(clk, g2 + '.B');
    b.w(g2 + '.Y', a + '.A'); b.w(g4 + '.Y', a + '.B'); b.w(a + '.Y', g3 + '.A'); b.w(clk, g3 + '.B');
    b.w(g3 + '.Y', g4 + '.A'); b.w(b.IN('D'), g4 + '.B');
    b.w(g2 + '.Y', g5 + '.A'); b.w(g6 + '.Y', g5 + '.B');
    b.w(g3 + '.Y', g6 + '.A'); b.w(g5 + '.Y', g6 + '.B');
    b.out(g5 + '.Y', 'Q');
    return b.done();
  };
  const D4 = ['D3', 'D2', 'D1', 'D0'], Q4 = ['Q3', 'Q2', 'Q1', 'Q0'];
  // REG4: four DFF, D_i = MUX(Q_i, D_i, LD) with one shared 非LD
  B.REG4 = () => {
    const b = builder();
    const ld = b.IN('LD'), nld = b.not(ld);
    const ids = Q4.map(() => b.gate('DFF'));
    ids.forEach((id, i) => {
      b.w(b.IN('CLK'), id + '.CLK');
      b.w(b.mux(id + '.Q', b.IN(D4[i]), ld, nld), id + '.D');
      b.out(id + '.Q', Q4[i]);
    });
    return b.done();
  };
  // CNT4: four DFF; inc = (非Q0, HA, HA, XOR); D_i = MUX(inc_i, D_i, LD)
  B.CNT4 = () => {
    const b = builder();
    const ld = b.IN('LD'), nld = b.not(ld);
    const ids = Q4.map(() => b.gate('DFF')); // ids[0] = bit 3
    const q = (bit) => ids[3 - bit] + '.Q';
    const i0 = b.not(q(0));
    const [i1, c2] = b.ha(q(1), q(0)), [i2, c3] = b.ha(q(2), c2), i3 = b.xor(q(3), c3);
    const inc = [i3, i2, i1, i0];
    ids.forEach((id, i) => {
      b.w(b.IN('CLK'), id + '.CLK');
      b.w(b.mux(inc[i], b.IN(D4[i]), ld, nld), id + '.D');
      b.out(id + '.Q', Q4[i]);
    });
    return b.done();
  };
  // RAM2: eight DFF; word w loads when WE and A = w: 非LD1 = NAND(WE, A), 非LD0 = NAND(WE, 非A), each inverted once;
  // read DO_i = MUX(w0_i, w1_i, A) with the same 非A
  B.RAM2 = () => {
    const b = builder();
    const a = b.IN('A'), we = b.IN('WE'), na = b.not(a);
    const nl1 = b.nand(we, a), l1 = b.not(nl1), nl0 = b.nand(we, na), l0 = b.not(nl0);
    const DI = ['DI3', 'DI2', 'DI1', 'DI0'], DO = ['DO3', 'DO2', 'DO1', 'DO0'];
    const w0 = DI.map(() => b.gate('DFF')), w1 = DI.map(() => b.gate('DFF'));
    for (let i = 0; i < 4; i++) {
      b.w(b.IN('CLK'), w0[i] + '.CLK'); b.w(b.IN('CLK'), w1[i] + '.CLK');
      b.w(b.mux(w0[i] + '.Q', b.IN(DI[i]), l0, nl0), w0[i] + '.D');
      b.w(b.mux(w1[i] + '.Q', b.IN(DI[i]), l1, nl1), w1[i] + '.D');
      b.out(b.mux(w0[i] + '.Q', w1[i] + '.Q', a, na), DO[i]);
    }
    return b.done();
  };
  // ACC: four DFF; Y = the ALU4 build's Y (XOR, ADD4, MAJ, MUX by F1 with one shared 非F1); y = MUX(Y, B, LD);
  // le = LD 或 EN = NAND(非LD, 非EN); D = MUX(Q, y, le); Z = NOR(OR(Q3, Q2), OR(Q1, Q0))
  B.ACC = () => {
    const b = builder();
    const f1 = b.IN('F1'), f0 = b.IN('F0'), ld = b.IN('LD'), en = b.IN('EN');
    const nf1 = b.not(f1), nld = b.not(ld), nen = b.not(en);
    const le = b.nand(nld, nen), nle = b.not(le);
    const ids = Q4.map(() => b.gate('DFF'));
    const qs = ids.map((id) => id + '.Q'), bs = ['B3', 'B2', 'B1', 'B0'].map(b.IN);
    // ripple from bit 0 (index 3) up, CIN = F0
    const s = [], l = [];
    let c = f0;
    for (let i = 3; i >= 0; i--) { const [si, ci] = b.fa(qs[i], b.xor(bs[i], f0), c); s[i] = si; c = ci; }
    for (let i = 0; i < 4; i++) l[i] = b.maj(qs[i], bs[i], f0);
    ids.forEach((id, i) => {
      const y = b.mux(l[i], s[i], f1, nf1);
      const yl = b.mux(y, bs[i], ld, nld);
      b.w(b.IN('CLK'), id + '.CLK');
      b.w(b.mux(qs[i], yl, le, nle), id + '.D');
      b.out(qs[i], Q4[i]);
    });
    const z = b.not(b.or(b.or(qs[0], qs[1]), b.or(qs[2], qs[3])));
    b.out(z, 'Z');
    return b.done();
  };
  return { B, builder };
};

if (require.main === module) {
  require('../../src/logic.js');
  require('../../src/levels/_lib.js');
  const SPICE = globalThis.SPICE;
  const { MAIN } = require('./levels-v15.js')(SPICE);
  const E = require('./engine.js')(SPICE);
  const { B } = module.exports(SPICE);
  console.log('part    LIB cost/delay   build cost/delay   passes its level');
  for (const t of Object.keys(B)) {
    const home = MAIN.find((l) => l.unlocks === t);
    const lv = Object.assign({}, home, { palette: null, id: home.id + '~' + t });
    const c = B[t]();
    const r = E.runSeq(lv, c);
    const L = SPICE.LIB[t];
    const d = E.seqDelay(lv, c, L.clocked ? { from: [L.clock], outsOnly: true } : {}).delay;
    const cd = L.comb ? E.seqDelay(lv, c, { from: L.comb.pins, outsOnly: true }).delay : null;
    console.log(t.padEnd(7), String(L.cost + '/' + L.delay + (L.comb ? ' (A ' + L.comb.delay + ')' : '')).padEnd(16), String(r.metrics.cost + '/' + d + (cd != null ? ' (A ' + cd + ')' : '')).padEnd(18), r.passed);
  }
}
