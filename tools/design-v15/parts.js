/* Design v1.5 (tier 5, 时序与存储器): the parts the tier would unlock, as SPICE.LIB entries.
 * Prototype only: install(SPICE) adds them to the LIB of a Node session (the shipped logic.js is not touched).
 * Pin order = SPICE pin order = chip pin order on the board (inputs down the left edge, outputs down the right).
 *
 * Two new kinds of gate-mode part (docs/DESIGN-v15-seq.md §3, engine item E1), both state machines:
 *  - level: a level-sensitive part (SR, DLATCH). `next(s, v)` is its state for the inputs v, applied whenever an
 *    input changes; changes at the same instant are applied in every order and the results joined (§3.2), so
 *    S and R let go together, or D changing as E falls, give X. Outputs = out(s), `delay` after the change.
 *  - clocked: an edge-triggered part with internal state bits. `next(s, v)` is the state after a rising edge on
 *    `clock`, `out(s, v)` the outputs (a function of the state and, for `comb` pins only, of the inputs). Both get
 *    0/1 values (null from next = X); the engine extends them to X by trying both values (exact ternary
 *    extension, like evalTernary).
 *
 * cost / delay: NAND-equivalent cost of the cheapest flat NAND build we know (nand.js builds them; check.js asserts
 * the numbers). Clocked parts: the clock pin goes straight to every flip-flop of the build (no gated clock, §3.6).
 * `delay` of a clocked part is its clock-to-output delay (longest path from CLK to an output in its build);
 * `comb.delay` the delay from a comb pin to the outputs. Level parts: longest simple path input -> output of the
 * build (the build, not the part, is what passes the home level with gate delays). */
'use strict';

const bits = (v, n) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1); // MSB first
const num = (arr) => arr.reduce((s, b) => s * 2 + (b ? 1 : 0), 0);                // MSB first
const D4 = ['D3', 'D2', 'D1', 'D0'], Q4 = ['Q3', 'Q2', 'Q1', 'Q0'];

// the 4-bit ALU of tier 4 (SPICE.LIB.ALU4's Y), used by ACC
function alu(f1, f0, a, b) {
  if (!f1) return f0 ? (a | b) : (a & b);
  return f0 ? (a - b + 16) & 15 : (a + b) & 15;
}

const PARTS = {
  // seq-1: set/reset latch (what the two cross-coupled NOR of seq-1 do). S and R are not both 1 in any test.
  SR: {
    name: '置位复位锁存器', kind: 'level', state: 1,
    ins: ['S', 'R'], outs: ['Q', 'QN'],
    // S = R = 1 is not allowed: the state is X (its NAND build would show Q = QN = 1, the two-NOR build 0 and 0)
    next: (s, v) => (v.S && v.R ? [null] : v.S ? [1] : v.R ? [0] : s.slice()),
    out: (s) => [s[0], s[0] == null ? null : 1 - s[0]],
    cost: 4, delay: 3, // NAND build: Q = NAND(非S, QN), QN = NAND(非R, Q)
    desc: 'S=1 时 Q 变 1（置位），R=1 时 Q 变 0（复位），都是 0 时 Q 保持不变。QN 始终和 Q 相反。S 和 R 不能同时为 1，否则 Q 变成未知。',
  },
  // seq-2: gated D latch (transparent while E = 1)
  DLATCH: {
    name: 'D 锁存器', kind: 'level', state: 1,
    ins: ['D', 'E'], outs: ['Q'],
    next: (s, v) => (v.E ? [v.D] : s.slice()),
    out: (s) => [s[0]],
    cost: 4, delay: 4, // the four-NAND gated latch: s = NAND(D, E), r = NAND(s, E), Q = NAND(s, QN), QN = NAND(r, Q)
    desc: 'E=1 时 Q 跟着 D 变化（透明状态）；E=0 时 Q 锁住，保留 E 变 0 那一刻的值。',
  },
  // seq-3: positive-edge-triggered D flip-flop. Cost and delay: the six-NAND build of the TTL 7474 (nand.js)
  DFF: {
    name: 'D 触发器', kind: 'clocked', clock: 'CLK', state: 1,
    ins: ['D', 'CLK'], outs: ['Q'],
    next: (s, v) => [v.D],
    out: (s) => [s[0]],
    cost: 8, delay: 6,
    desc: '只在 CLK 从 0 变到 1 的那一瞬（上升沿）把 D 存进来，其余时候 Q 不变。刚上电时 Q 是未知的。',
  },
  // seq-4: 4-bit register with load enable (74173-style enable, no clear)
  REG4: {
    name: '四位寄存器', kind: 'clocked', clock: 'CLK', state: 4,
    ins: D4.concat(['LD', 'CLK']), outs: Q4,
    next: (s, v) => (v.LD ? D4.map((n) => v[n]) : s.slice()),
    out: (s) => s.slice(),
    cost: 45, delay: 6,
    desc: '在 CLK 上升沿时：LD=1 就把 D3D2D1D0 存进来，LD=0 就保持原来的数；Q3Q2Q1Q0 是当前存着的数。刚上电时未知。',
  },
  // seq-5: 4-bit counter with load: the program counter of tier 8
  CNT4: {
    name: '四位计数器', kind: 'clocked', clock: 'CLK', state: 4,
    ins: D4.concat(['LD', 'CLK']), outs: Q4,
    next: (s, v) => (v.LD ? D4.map((n) => v[n]) : bits((num(s) + 1) & 15, 4)),
    out: (s) => s.slice(),
    cost: 60, delay: 6,
    desc: '在 CLK 上升沿时：LD=1 就装入 D3D2D1D0，LD=0 就加 1（15 再加 1 回到 0）。刚上电时未知，需先装入一个数。',
  },
  // seq-6: 2 words x 4 bits memory: write on the rising edge when WE = 1, read at once (DO shows word A)
  RAM2: {
    name: '两格存储器', kind: 'clocked', clock: 'CLK', state: 8,
    ins: ['A', 'DI3', 'DI2', 'DI1', 'DI0', 'WE', 'CLK'], outs: ['DO3', 'DO2', 'DO1', 'DO0'],
    next: (s, v) => {
      const t = s.slice();
      if (v.WE) { const o = v.A ? 4 : 0; ['DI3', 'DI2', 'DI1', 'DI0'].forEach((n, i) => { t[o + i] = v[n]; }); }
      return t;
    },
    out: (s, v) => (v.A ? s.slice(4, 8) : s.slice(0, 4)),
    comb: { pins: ['A'], delay: 3 },
    cost: 105, delay: 8,
    desc: '共两格，每格存一个四位数。DO 始终显示第 A 格（A=0 或 1）。在 CLK 上升沿时，WE=1 就把 DI 写进第 A 格。刚上电时两格都未知。',
  },
  // seq-7: accumulator: REG4 + ALU4. LD=1 loads B; else EN=1 does ACC = ACC op B; both 0 hold. Z = (ACC = 0).
  ACC: {
    name: '累加器', kind: 'clocked', clock: 'CLK', state: 4,
    ins: ['F1', 'F0', 'B3', 'B2', 'B1', 'B0', 'LD', 'EN', 'CLK'], outs: Q4.concat(['Z']),
    next: (s, v) => {
      const b = num(['B3', 'B2', 'B1', 'B0'].map((n) => v[n]));
      if (v.LD) return bits(b, 4);
      if (v.EN) return bits(alu(v.F1, v.F0, num(s), b), 4);
      return s.slice();
    },
    out: (s) => s.concat([num(s) === 0 ? 1 : 0]),
    cost: 159, delay: 11,
    desc: '在 CLK 上升沿时：LD=1 就装入 B；否则 EN=1 时按 F1F0 算 ACC = ACC 与/或/加/减 B（00 与，01 或，10 加，11 减）；都为 0 时保持。Z=1 表示存着的数是 0。',
  },
};

/** Adds PARTS to SPICE.LIB (the shape proposed for logic.js, work items E1/E2). */
function install(SPICE) {
  require('../design-v14/parts.js').install(SPICE); // nothing: the tier-4 parts are in the shipped LIB already
  for (const [type, p] of Object.entries(PARTS)) {
    // v1.5 is built: src/logic.js has these parts. The shipped entry is used (the design's simulator then runs the
    // shipped next / out) once it is seen to be this design's part; _v15 marks it for check.js.
    const have = SPICE.LIB[type];
    if (have && !have._v15) {
      const pins = have.pins.filter((q) => q.dir === 'in').map((q) => q.name).join(' ') + ' > ' + have.pins.filter((q) => q.dir === 'out').map((q) => q.name).join(' ');
      const same = pins === p.ins.join(' ') + ' > ' + p.outs.join(' ') && have.cost === p.cost && have.delay === p.delay && have.state === p.state &&
        have.desc === p.desc && have.name === p.name && !!have.level === (p.kind === 'level') && !!have.clocked === (p.kind === 'clocked') &&
        (have.clock || null) === (p.clock || null) && JSON.stringify(have.comb || null) === JSON.stringify(p.comb || null);
      if (!same) throw new Error('LIB already has ' + type + ', and it is not the part of this design');
      have._v15 = true;
      continue;
    }
    const e = {
      type, name: p.name, short: type, mode: 'gate', _v15: true,
      pins: p.ins.map((n) => ({ name: n, dir: 'in' })).concat(p.outs.map((n) => ({ name: n, dir: 'out' }))),
      desc: p.desc, cost: p.cost, delay: p.delay,
    };
    // eval (the old engine, the editor's previews) is never what a sequence level checks: all outputs 0
    e.eval = () => p.outs.map(() => 0);
    if (p.kind === 'level') Object.assign(e, { level: true, state: p.state, next: p.next, out: p.out, comb: null });
    else Object.assign(e, { clocked: true, clock: p.clock, state: p.state, next: p.next, out: p.out, comb: p.comb || null });
    SPICE.LIB[type] = e;
  }
  return SPICE;
}

module.exports = { PARTS, install, bits, num, alu };
