/* SPICE — tools/design-v18/parts.js: what the parts of tier 8 are made of. The parts themselves (LIB entries, bus pins, the
 * inside of EX) are in src/bus.js §1.
 *
 * builds(): SEL4, DEC24, DEC, PC, RF, REG1, CTL as NAND circuits for the sequential engine, in the way of
 * tools/design-v15/nand.js. They give the cost and the delay; check.js runs them against the LIB entries. BUF4 cannot be made
 * of NAND (a NAND always speaks): it is counted in transistors, 6 for a bit and 2 for EN: 26, 6.5 NAND, 7; check.js builds one
 * bit of it from NMOS and PMOS on the switch engine. */
'use strict';

module.exports = function parts(SPICE) {
  const { SHOW, MACROS, busPins, table } = SPICE.bus;
  const seq = (n, k) => Array.from({ length: k }, (_, i) => n + (k - 1 - i));   // 'D', 4 → D3 D2 D1 D0
  const D4 = seq('D', 4), Q4 = seq('Q', 4), A4 = seq('A', 4), B4 = seq('B', 4), Y4 = seq('Y', 4), DI4 = seq('DI', 4), OP4 = seq('OP', 4);
  const R4 = ['D1', 'D0', 'S1', 'S0'];                                          // the field R of a word: who listens, who speaks

  /** The same parts out of NAND, NOT, AND and DFF, as circuits on their own pins. */
  function builds() {
    const { builder } = require('../design-v15/nand.js')(SPICE), B = {};
    B.SEL4 = () => { const b = builder(), s = b.IN('S'), ns = b.not(s); Y4.forEach((y, i) => b.out(b.mux(b.IN(A4[i]), b.IN(B4[i]), s, ns), y)); return b.done(); };
    /* One of four, only while g = 1 (no g: always): 12 and 9. A half is NAND + NOT for one wire and AND with that NAND for its
     * neighbour, which saves the inverted bit (search.js: nothing cheaper). */
    const half = (b, on, a) => { const n = b.nand(on, a); return [b.and(on, n), b.not(n)]; };
    const four = (b, a1, a0, g) => (g ? half(b, g, a1) : [b.not(a1), a1]).flatMap((h) => half(b, h, a0));
    B.DEC24 = () => { const b = builder(); four(b, b.IN('A1'), b.IN('A0'), b.not(b.IN('OFF'))).forEach((x, k) => b.out(x, 'Y' + k)); return b.done(); };
    B.DEC = () => { const b = builder(); b.out(b.not(b.IN('OP2')), 'F1'); b.out(b.IN('OP1'), 'F0'); b.out(b.and(b.not(b.IN('OP1')), b.not(b.IN('OP0'))), 'MV'); return b.done(); };
    B.PC = () => { // CNT4's build with an AND on every D: 9 more
      const b = builder(), ld = b.IN('LD'), nld = b.not(ld), nr = b.not(b.IN('R')), ids = Q4.map(() => b.gate('DFF')), q = (k) => ids[3 - k] + '.Q';
      const i0 = b.not(q(0)), [i1, c2] = b.ha(q(1), q(0)), [i2, c3] = b.ha(q(2), c2), i3 = b.xor(q(3), c3), inc = [i3, i2, i1, i0];
      ids.forEach((id, i) => { b.w(b.IN('CLK'), id + '.CLK'); b.w(b.and(b.mux(inc[i], b.IN(D4[i]), ld, nld), nr), id + '.D'); b.out(id + '.Q', Q4[i]); });
      return b.done();
    };
    B.REG1 = () => { const b = builder(), ld = b.IN('LD'), id = b.gate('DFF'); b.w(b.IN('CLK'), id + '.CLK'); b.w(b.mux(id + '.Q', b.IN('D'), ld, b.not(ld)), id + '.D'); b.out(id + '.Q', 'Q'); return b.done(); };
    B.RF = () => { // four REG4, the write decoder behind WE, two read MUX trees (B's three-state gates are BUF4: 7 more)
      const b = builder(), ld = four(b, b.IN('D1'), b.IN('D0'), b.IN('WE'));
      const regs = ld.map((l) => { const nl = b.not(l), ids = DI4.map(() => b.gate('DFF')); ids.forEach((id, i) => { b.w(b.IN('CLK'), id + '.CLK'); b.w(b.mux(id + '.Q', b.IN(DI4[i]), l, nl), id + '.D'); }); return ids.map((id) => id + '.Q'); });
      const read = (hi, lo, outs) => { const nh = b.not(hi), nl = b.not(lo); outs.forEach((o, i) => b.out(b.mux(b.mux(regs[0][i], regs[1][i], lo, nl), b.mux(regs[2][i], regs[3][i], lo, nl), hi, nh), o)); };
      read(b.IN('D1'), b.IN('D0'), A4); read(b.IN('S1'), b.IN('S0'), B4);
      return b.done();
    };
    B.CTL = () => {
      const b = builder(), [p3, p2, p1, p0] = OP4.map(b.IN), n = b.not, f1 = n(p2), we = b.nand(p1, p0), both = n(we), mv = b.and(n(p1), n(p0));
      const rd = b.and(p3, b.and(f1, mv)), j = b.and(both, p2);
      b.out(f1, 'F1'); b.out(p1, 'F0'); b.out(mv, 'MV'); b.out(we, 'WE'); b.out(b.and(we, n(mv)), 'CAL');
      b.out(b.and(p3, n(rd)), 'EN'); b.out(rd, 'RD'); b.out(b.and(both, f1), 'WR'); b.out(b.nand(b.nand(j, p3), b.nand(j, b.IN('ZF'))), 'JP');
      return b.done();
    };
    return B;
  }
  return { SHOW, MACROS, busPins, builds, table, R4, OP4 };
};
