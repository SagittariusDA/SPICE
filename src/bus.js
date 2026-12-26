/* SPICE — bus.js: the boards with bus wires (tier 8 「微处理器」, docs/DESIGN-v18-cpu.md §5; CONTRACT §16). No DOM; safe under Node.
 *
 * A bus is a drawing and a way to write, not a new engine: a bus pin stands for four bit pins, one thick wire joins two bus
 * pins, and expand() turns both into bits before SPICE.seq sees them. Everything a level with `bus: true` needs that is not
 * in logic.js is here; logic.js hands runLevel, simulate, toNetlist and parseNetlist of such a level to this file.
 *
 *   parts         BUF4 DEC24 TREG4 SEL4 DEC PC ROM REG1 CTL RF EX in SPICE.LIB, and SHOW: how a part stands on a bus board
 *   expand        what the engine gets: bus wires become bit wires, EX becomes its circuit, a net on which three-state parts
 *                 speak gets a hidden part that says who is heard
 *   machine       a board with a program in its ROM, compiled once
 *   reset, beat   the test bench: power on, one pulse of CLK, and the tape reader that looks at RD
 *   runBoard      a program on the board, in the shape the interpreter (isa.js run) gives
 *   judge         a level with its circuit: passed or not, and the first thing that is wrong
 *   run           the same for the game: one row per combination, step or tape, in the shape of runLevel
 *   compile, powerOn, step, outputs, keep, view, replay     the live board, with the names of SPICE.seq
 *   clashes       who speaks at the same time on one bus
 *   path          which wires an instruction uses: what lights up on the board
 *   deck, parse   the netlist with buses, both ways
 *   say           the sentences: a verdict, a beat, what the twelve switches say, an error of the assembler */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (!SPICE._logic && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./logic.js');
  if (!SPICE.isa && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./isa.js');
  const LIB = SPICE.LIB, L = SPICE._logic, S = SPICE.seq, I = SPICE.isa;
  const T = (key, params) => (SPICE.I18N ? SPICE.I18N.t(key, params) : key);

  /* ======================================================================
   * 1. The parts
   *
   * Two are really new, and the player gets both in 「数据搬家公司」:
   *   BUF4   三态门        lets a number onto the bus, or lets go of the wire (a pin that can fall silent)
   *   DEC24  二四译码器    two bits in, one of four wires 1; OFF = 1: none
   * TREG4 三态寄存器, REG4 with a BUF4 behind it (the 74173 of 1970s TTL), stands on that board four times. SEL4 四位选择器 is four
   * MUX side by side. ROM 程序存储器 holds the program: 16 lines of 12 bits, read only. The others are what the player has built,
   * as one chip: DEC (cpu-1), PC (cpu-2: CNT4 with a reset pin), RF (cpu-3, with a second way out that always shows Rd), EX (DEC
   * and RF with the bus, the ALU and the ports: the inside of the machine, for cpu-4), REG1 (DFF + MUX: the flag Z), CTL (DEC
   * with everything it learned later). EX is no part for the engine: it is a circuit (MACROS), and expand() puts it on the board.
   *
   * cost and delay are those of a build out of NAND, NOT, AND and DFF: tools/design-v18/parts.js has the builds, and check.js
   * runs them against these entries. BUF4 cannot be made of NAND (a NAND always speaks): it is counted in transistors, 26, 7 NAND.
   * On a bus board a part shows BUS pins: one pin that stands for four bit pins. The bit pins stay what the engine knows.
   * ==================================================================== */
  const pin = (name, dir) => ({ name, dir });
  const seq = (n, k) => Array.from({ length: k }, (_, i) => n + (k - 1 - i));   // 'D', 4 → D3 D2 D1 D0
  const D4 = seq('D', 4), Q4 = seq('Q', 4), A4 = seq('A', 4), B4 = seq('B', 4), Y4 = seq('Y', 4), DI4 = seq('DI', 4), OP4 = seq('OP', 4), N4 = seq('N', 4), IN4 = seq('IN', 4), OUT4 = seq('OUT', 4);
  const R4 = ['D1', 'D0', 'S1', 'S0'];                                          // the field R of a word: who listens, who speaks
  const num = (b) => b.reduce((s, x) => s * 2 + (x ? 1 : 0), 0), bits = (x, n) => Array.from({ length: n }, (_, i) => (x >> (n - 1 - i)) & 1);

  /** The hidden helpers of the engine are types too, but nobody who lists the parts sees them. */
  function hide(lib) { Object.defineProperty(LIB, lib.type, { value: lib, enumerable: false, configurable: true, writable: true }); return lib; }
  function add(type, name, ins, outs, o) {
    LIB[type] = Object.assign({ type, name, short: type, mode: 'gate', pins: ins.map((n) => pin(n, 'in')).concat(outs.map((n) => pin(n, 'out'))), eval: () => outs.map(() => 0), tier8: true }, o);
  }
  add('BUF4', '三态门', A4.concat(['EN']), Y4, {
    cost: 7, delay: 2, tri: { pins: Y4, en: 'EN' },
    eval: (v) => v.slice(0, 4),
    desc: 'EN=1 时把 A 送上总线；EN=0 时断开输出，把总线让给别的部件。几个三态门的 Y 可以接在同一条总线上，但一次只许一个往总线上送数。',
  });
  add('DEC24', '二四译码器', ['A1', 'A0', 'OFF'], ['Y0', 'Y1', 'Y2', 'Y3'], {
    cost: 13, delay: 7,
    eval: (v) => [0, 1, 2, 3].map((k) => (!v[2] && v[0] * 2 + v[1] === k ? 1 : 0)),
    desc: 'A1A0 是几，第几根 Y 就是 1，另外三根是 0。OFF=1 时四根全是 0；OFF 不接的话就按 0 算。', optional: ['OFF'],
  });
  add('TREG4', '三态寄存器', D4.concat(['LD', 'EN', 'CLK']), Q4, {
    cost: 52, delay: 6, clocked: true, clock: 'CLK', state: 4, comb: null, tri: { pins: Q4, en: 'EN' },
    next: (s, v) => (v.LD ? D4.map((n) => v[n]) : s.slice()), out: (s) => s.slice(),
    desc: '带三态门出口的四位寄存器。LD=1 时在 CLK 上升沿存下 D；EN=1 时把存着的数送上总线，EN=0 时断开不送数。',
  });
  add('SEL4', '四位选择器', A4.concat(B4, ['S']), Y4, {
    cost: 13, delay: 3,
    eval: (v) => (v[8] ? v.slice(4, 8) : v.slice(0, 4)),
    desc: '四个 MUX 并排共用一个选择端 S：S 为 0 时 Y = A，为 1 时 Y = B。',
  });
  add('DEC', '指令译码器', OP4, ['F1', 'F0', 'MV'], {
    cost: 5, delay: 3,
    eval: (v) => [v[1] ? 0 : 1, v[2], v[2] || v[3] ? 0 : 1],
    desc: '「给操作码起外号」里搭的译码器：看操作码后三位，决定运算器算哪一种（F1F0）以及这一条是不是搬运（MV）。',
  });
  add('PC', '程序计数器', D4.concat(['LD', 'R', 'CLK']), Q4, {
    cost: 69, delay: 6, clocked: true, clock: 'CLK', state: 4, comb: null, optional: ['LD', 'R'],
    next: (s, v) => (v.R ? [0, 0, 0, 0] : v.LD ? D4.map((n) => v[n]) : bits((num(s) + 1) & 15, 4)),
    out: (s) => s.slice(),
    desc: '用来记着程序念到第几行。CLK 上升沿时：R=1 回到第 0 行；否则 LD=1 跳到第 D 行；否则加 1 到下一行（15 之后回到 0）。',
  });
  // The words of a ROM are no pin but data of the part.
  const table = (data) => (v) => bits(data[num(v)] || 0, 12);
  add('ROM', '程序存储器', A4, OP4.concat(R4, N4), {
    cost: 0, delay: 6, data: true, eval: table([]),
    desc: '共有十六行，每行十二位：OP 表示做什么，R 表示哪两个寄存器，N 是一个数。A 是几，输出就是第几行。机器只能读它，不能改。',
  });
  add('REG1', '一位寄存器', ['D', 'LD', 'CLK'], ['Q'], {
    cost: 12, delay: 6, clocked: true, clock: 'CLK', state: 1, comb: null,
    next: (s, v) => (v.LD ? [v.D] : s.slice()), out: (s) => s.slice(),
    desc: '一个 D 触发器前面加一个 MUX：LD=1 才换成新输入 D，LD=0 就保持旧值。',
  });
  add('CTL', '控制器', OP4.concat(['ZF']), ['F1', 'F0', 'MV', 'WE', 'CAL', 'EN', 'RD', 'WR', 'JP'], {
    cost: 24, delay: 10,
    eval: ([p3, p2, p1, p0, z]) => { const mv = p1 || p0 ? 0 : 1, j = p1 & p0, rd = p3 && !p2 && mv ? 1 : 0; return [p2 ? 0 : 1, p1, mv, j ? 0 : 1, p1 ^ p0, p3 && !rd ? 1 : 0, rd, j && !p2 ? 1 : 0, j && p2 && (p3 || z) ? 1 : 0]; },
    desc: '升级版指令译码器。F1F0 和 MV 管运算，WE 让寄存器存数，CAL 表示这一条在做运算，EN 让数 N 送上总线，RD 收数，WR 报数，JP 负责跳转。',
  });
  /* RF keeps 16 bits. The engine asks an ordinary part for every unknown bit by trying both values and gives up above 14 of
   * them: right after power-on that is all of them, and a register that was just written would stay unknown. So this part
   * answers with X itself (nextX, outX), exactly as four REG4 do. */
  const X = 'X', join = (a, b) => a.map((x, j) => (x === b[j] ? x : X));
  const which = (a) => { let r = [0]; for (const b of a) r = r.flatMap((x) => (b === X ? [2 * x, 2 * x + 1] : [2 * x + b])); return r; };
  const regOf = (s, a) => which(a).map((k) => s.slice(4 * k, 4 * k + 4)).reduce(join);
  add('RF', '寄存器堆', R4.concat(DI4, ['WE', 'OFF', 'CLK']), A4.concat(B4), {
    cost: 275, delay: 10, clocked: true, clock: 'CLK', state: 16, comb: { pins: R4, delay: 5 }, tri: { pins: B4, en: 'OFF', low: true },
    next: (s, v) => { const t = s.slice(), k = 4 * num([v.D1, v.D0]); if (v.WE) DI4.forEach((n, i) => { t[k + i] = v[n]; }); return t; },
    out: (s, v) => { const a = 4 * num([v.D1, v.D0]), b = 4 * num([v.S1, v.S0]); return s.slice(a, a + 4).concat(s.slice(b, b + 4)); },
    // d = the data pins in LIB order (D1 D0 S1 S0 DI3‥DI0 WE OFF), v = the comb pins
    nextX: (s, d) => {
      const we = d[8]; if (we === 0) return s;
      const to = which(d.slice(0, 2)), sure = we === 1 && to.length === 1, t = s.slice();
      for (const k of to) for (let i = 0; i < 4; i++) { const x = d[4 + i]; t[4 * k + i] = sure ? x : t[4 * k + i] === x ? x : X; }
      return t;
    },
    outX: (s, v) => regOf(s, v.slice(0, 2)).concat(regOf(s, v.slice(2, 4))),
    desc: 'R0 到 R3。A 端输出第 D 个寄存器的数；OFF=0 时，第 S 个寄存器把数送到 B 端。CLK 上升沿，WE=1 就把 DI 存进第 D 个寄存器。',
  });

  /* The pins a part shows on a bus board, top to bottom; [name, bits] is a bus pin. A number travels on a bus, a control bit on
   * its own wire. Parts that are not listed show their bit pins. */
  const SHOW = {
    PC: { left: [['D', D4], 'LD', 'R', 'CLK'], right: [['Q', Q4]] },
    ROM: { left: [['A', A4]], right: ['OP3', 'OP2', 'OP1', 'OP0', ['R', R4], ['N', N4]] },
    SEL4: { left: [['A', A4], ['B', B4], 'S'], right: [['Y', Y4]] },
    BUF4: { left: [['A', A4], 'EN'], right: [['Y', Y4]] },
    RF: { left: [['R', R4], ['DI', DI4], 'WE', 'OFF', 'CLK'], right: [['A', A4], ['B', B4]] },
    EX: { left: ['OP3', 'OP2', 'OP1', 'OP0', ['R', R4], ['N', N4], ['IN', IN4], 'CLK'], right: ['Z', 'CAL', ['OUT', OUT4], 'WR', 'RD'] },
    TREG4: { left: [['D', D4], 'LD', 'EN', 'CLK'], right: [['Q', Q4]] },
    REG4: { left: [['D', D4], 'LD', 'CLK'], right: [['Q', Q4]] },
    CNT4: { left: [['D', D4], 'LD', 'CLK'], right: [['Q', Q4]] },
    ALU4: { left: ['F1', 'F0', ['A', A4], ['B', B4]], right: ['C', ['Y', Y4], 'Z'] },
    ACC: { left: ['F1', 'F0', ['B', B4], 'LD', 'EN', 'CLK'], right: [['Q', Q4], 'Z'] },
    ADD4: { left: [['A', A4], ['B', B4], 'CIN'], right: ['COUT', ['S', seq('S', 4)]] },
  };
  const busPins = (type) => { const b = SHOW[type.split('@')[0]], r = new Map(); if (b) for (const p of b.left.concat(b.right)) if (Array.isArray(p)) r.set(p[0], p[1]); return r; };

  /* EX as a circuit: the inside of the machine without PC, ROM, flag and jump. The same parts stand open on the board of the
   * programs. pins: outer pin → the inner pins it is; wires in the notation of the level files, bus pins allowed. */
  const MACROS = {
    EX: {
      name: '执行部件', desc: '里面装着指令译码器、寄存器堆、总线和运算器，并留有收数和报数的接口。Z=1 表示这一拍算出来是 0；CAL=1 表示这一拍在做运算（加、减、与、或）。',
      comps: [['CTL', 'CTL'], ['RF', 'RF'], ['BN', 'BUF4'], ['BI', 'BUF4'], ['ALU', 'ALU4'], ['SEL', 'SEL4'], ['OUT', 'REG4']],
      pins: { OP3: ['CTL.OP3', 'RF.OFF'], OP2: ['CTL.OP2'], OP1: ['CTL.OP1'], OP0: ['CTL.OP0'], R: ['RF.R'], N: ['BN.A'], IN: ['BI.A'], CLK: ['RF.CLK', 'OUT.CLK'], Z: ['ALU.Z'], CAL: ['CTL.CAL'], OUT: ['OUT.Q'], WR: ['CTL.WR'], RD: ['CTL.RD'] },
      wires: ['CTL.F1-ALU.F1', 'CTL.F0-ALU.F0', 'CTL.MV-SEL.S', 'CTL.WE-RF.WE', 'CTL.EN-BN.EN', 'CTL.RD-BI.EN', 'CTL.WR-OUT.LD',
        'RF.A-ALU.A', 'RF.B-ALU.B', 'BN.Y-RF.B', 'BI.Y-RF.B', 'RF.B-SEL.B', 'RF.B-OUT.D', 'ALU.Y-SEL.A', 'SEL.Y-RF.DI'],
    },
  };
  // for the 零件栏, the part card and the drawing EX looks like any other chip
  const flat = (side) => side.flatMap((p) => (Array.isArray(p) ? p[1] : [p]));
  add('EX', MACROS.EX.name, flat(SHOW.EX.left), flat(SHOW.EX.right), { macro: true, desc: MACROS.EX.desc });

  const EMPTY = { comps: [], wires: [] };
  const key = (e) => e.comp + '.' + e.pin, end = (k) => { const i = k.lastIndexOf('.'); return { comp: k.slice(0, i), pin: k.slice(i + 1) }; };

  /* ======================================================================
   * 2. Bus pins, and what the engine gets
   * ==================================================================== */

  /** The bits of a group of switches or lamps, MSB first, as pins; null: no such group. */
  function groupPins(level, side, name) {
    const list = side === 'IN' ? level.inputs : level.outputs, g = (level.groups || []).find((x) => x.name === name && x.bits.every((b) => list.includes(b)));
    return g ? g.bits.map((b) => ({ comp: side + ':' + b, pin: 'P' })) : null;
  }
  /** On a bus board a group is one symbol, 'IN:<group>' or 'OUT:<group>', with one bus pin; a group with split: true keeps its
   * single switches (operation codes: every bit does something of its own). */
  function ioBits(level, comp) {
    const m = /^(IN|OUT):(.+)$/.exec(comp), g = m && (level.groups || []).find((x) => x.name === m[2]);
    return g && !g.split && g.bits.length > 1 ? groupPins(level, m[1], m[2]) : null;
  }
  const typeOf = (level, circuit) => { const t = new Map(); for (const c of (level.locked || []).concat(circuit.comps || [])) t.set(c.id, c.type); return t; };
  /** The bit pins a wire end stands for (one, or four, MSB first); null: no such pin. */
  function bitsOf(level, types, e) {
    const io = ioBits(level, e.comp); if (io) return e.pin === 'P' ? io : null;
    if (/^(IN|OUT):/.test(e.comp)) return [e];
    const t = types.get(e.comp); if (!t || !LIB[t]) return null;
    const b = busPins(t).get(e.pin);
    if (b) return b.map((p) => ({ comp: e.comp, pin: p }));
    return LIB[t].pins.some((p) => p.name === e.pin) ? [e] : null;
  }
  /** Can these two pins be joined? A bus goes to a bus, a single wire to a single pin. */
  const joins = (level, circuit, a, b) => { const t = typeOf(level, circuit || EMPTY), x = bitsOf(level, t, a), y = bitsOf(level, t, b); return !!x && !!y && x.length === y.length; };

  /** The hidden part of a shared net. One letter per driver, in order: t = heard while its E is 1, l = heard while its E is 0,
   * n = always heard (an ordinary output). Nobody: 'Z' (reads 0). Two that differ: 'X'. */
  function busType(kinds) {
    const name = 'BUS@' + kinds;
    if (!LIB[name]) {
      const ks = [...kinds], pins = ks.flatMap((k, i) => (k === 'n' ? ['V' + i] : ['E' + i, 'V' + i]));
      hide({ type: name, name, short: name, mode: 'gate', hidden: true, cost: 0, delay: LIB.BUF4.delay, pins: pins.map((n) => ({ name: n, dir: 'in' })).concat([{ name: 'Y', dir: 'out' }]),
        eval: (v) => { let j = 0, r = 'Z'; for (const k of ks) { const on = k === 'n' ? 1 : k === 't' ? v[j++] : 1 - v[j++], x = v[j++]; if (on) r = r === 'Z' || r === x ? x : 'X'; } return [r]; } });
    }
    return name;
  }
  if (!LIB['BUF4@']) hide(Object.assign({}, LIB.BUF4, { type: 'BUF4@', delay: 0, hidden: true })); // on the board the delay sits in the BUS part, for A and for EN

  /** { level, circuit, shared, dropped }: the board in bits. shared: [{ id, pins (who listens), by: [{ comp, pin, en, low }] }] */
  function expand(level, circuit) {
    const c = circuit || EMPTY, types = typeOf(level, c), dropped = [], wires = [], inner = new Map();
    const kinds = new Map();
    const put = (x) => {
      const lib = LIB[x.type];
      if (!lib) return [];
      if (!lib.macro) return [Object.assign({}, x, x.type === 'BUF4' ? { type: 'BUF4@' } : null)];
      const M = MACROS[x.type], own = new Map(M.comps), id = (e) => ({ comp: x.id + '/' + e.comp, pin: e.pin });
      const bitsIn = (k) => { const e = end(k), b = busPins(own.get(e.comp)).get(e.pin); return (b || [e.pin]).map((p) => id({ comp: e.comp, pin: p })); };
      M.wires.forEach((w) => { const [a, b] = w.split('-').map(bitsIn); a.forEach((p, i) => wires.push([p, b[i]])); });
      for (const [p, list] of Object.entries(M.pins)) {
        const outer = busPins(x.type).get(p) || [p], bs = list.map(bitsIn);
        outer.forEach((name, i) => { inner.set(x.id + '.' + name, bs[0][i]); for (let j = 1; j < bs.length; j++) wires.push([bs[0][i], bs[j][i]]); });
      }
      return M.comps.map(([n, type]) => ({ id: x.id + '/' + n, type: type === 'BUF4' ? 'BUF4@' : type, x: x.x, y: x.y }));
    };
    const locked = (level.locked || []).flatMap(put), mine = (c.comps || []).flatMap(put);
    for (const x of locked.concat(mine)) kinds.set(x.id, x.type);
    for (const w of (level.lockedWires || []).concat(c.wires || [])) {
      const a = bitsOf(level, types, w.a), b = bitsOf(level, types, w.b);
      if (!a || !b || a.length !== b.length) { dropped.push(w.id); continue; }
      a.forEach((p, i) => wires.push([inner.get(key(p)) || p, inner.get(key(b[i])) || b[i]]));
    }
    // nets
    const up = new Map(), find = (k) => { let r = k; while (up.get(r) !== r) r = up.get(r); for (let j = k; j !== r;) { const n = up.get(j); up.set(j, r); j = n; } return r; };
    for (const w of wires) for (const e of w) { const k = key(e); if (!up.has(k)) up.set(k, k); }
    for (const [a, b] of wires) up.set(find(key(a)), find(key(b)));
    const nets = new Map();
    for (const k of up.keys()) { const r = find(k); if (!nets.has(r)) nets.set(r, []); nets.get(r).push(k); }
    const triOf = (e) => { const lib = LIB[kinds.get(e.comp)]; return lib && lib.tri && lib.tri.pins.includes(e.pin) ? lib.tri : null; };
    const drives = (e) => { if (e.comp.startsWith('IN:')) return true; const lib = LIB[kinds.get(e.comp)], p = lib && lib.pins.find((x) => x.name === e.pin); return !!p && p.dir === 'out'; };
    const shared = [], hidden = [], gone = new Set(), more = [];
    for (const [r, pins] of nets) {
      const es = pins.map(end), by = es.filter(drives);
      if (!by.some(triOf)) continue;
      const id = 'BUS' + shared.length, list = by.map((e) => { const tr = triOf(e); return { comp: e.comp, pin: e.pin, en: tr ? tr.en : null, low: !!(tr && tr.low) }; });
      gone.add(r);
      hidden.push({ id, type: busType(list.map((d) => (!d.en ? 'n' : d.low ? 'l' : 't')).join('')), x: 0, y: 0 });
      list.forEach((d, i) => { more.push([{ comp: d.comp, pin: d.pin }, { comp: id, pin: 'V' + i }]); if (d.en) more.push([{ comp: d.comp, pin: d.en }, { comp: id, pin: 'E' + i }]); });
      const heard = es.filter((e) => !drives(e));
      heard.forEach((e) => more.push([{ comp: id, pin: 'Y' }, e]));
      shared.push({ id, pins: heard.map(key), by: list });
    }
    const all = wires.filter(([a]) => !gone.has(find(key(a)))).concat(more);
    return {
      level: Object.assign({}, level, { bus: false, locked: locked.concat(hidden), lockedWires: [] }),
      circuit: { comps: mine, wires: all.map(([a, b], i) => ({ id: 'e' + i, a, b })) }, shared, dropped, inner,
    };
  }
  /** The words on a board: the level's program and the lines the player filled in (circuit.data = { XROM: [16 words] }). */
  function tablesOf(level, circuit) {
    const r = {}, given = level.data || {}, mine = (circuit && circuit.data) || {}, open = level.open || {};
    for (const id of new Set(Object.keys(given).concat(Object.keys(mine)))) r[id] = Array.from({ length: 16 }, (_, i) => ((given[id] && !(open[id] || []).includes(i) ? given[id][i] : (mine[id] || [])[i]) || 0));
    return r;
  }

  function metrics(level, circuit) {
    const c = circuit || EMPTY, e = expand(level, c);
    return { cost: (c.comps || []).reduce((s, x) => s + LIB[x.type].cost, 0), delay: level.sequence ? L.seqDelay(e.level, e.circuit).delay : L.gateDelay(L.analyse(e.level, SPICE.fullCircuit(e.level, e.circuit))), parts: (c.comps || []).length, wires: (c.wires || []).length };
  }
  const starsFor = (level, m) => SPICE.Stars.count(level, true, m, level.par);

  /* ======================================================================
   * 3. The machine and its test bench
   * ==================================================================== */

  function machine(level, circuit, words, opts) {
    const c = circuit || EMPTY, e = expand(level, c), M = S.compile(e.level, e.circuit, opts);
    M.e = e; M.board = level; M.circuit = c; M.idx = new Map(M.mem.map((el) => [el.id, el.k])); M.rom = M.els.find((el) => el.id === 'XROM'); M.words = [];
    if (M.rom) reload(M, words || tablesOf(level, c).XROM || []);
    return M;
  }
  /** Another program for the same board. */
  function reload(M, words) { M.rom.lib = Object.assign({}, LIB.ROM, { eval: table(words) }); M.rom.cache = new Map(); M.words = words; }

  const value = (b) => { let r = 0; for (const x of b) { if (x !== 0 && x !== 1) return null; r = 2 * r + x; } return r; };
  const group = (M, st, bits) => { const o = S.outputs(M, st); return value(bits.map((b) => (o[b] === 'Z' ? 0 : o[b]))); };
  /** What is inside a part with memory, as bits. */
  const inside = (M, st, id) => (M.idx.has(id) ? st.s[M.idx.get(id)] : undefined);
  /** The value on a pin: 0, 1, 'X' or 'Z'. */
  const at = (M, st, comp, pin) => { const k = key(M.e.inner.get(comp + '.' + pin) || { comp, pin }), sh = M.e.shared.find((x) => x.by.some((d) => d.comp + '.' + d.pin === k)); const n = M.an.netOfPin[sh ? sh.id + '.Y' : k]; return n === undefined ? 'Z' : st.v[n]; };
  const inputBits = (level, v) => { const r = {}; for (const n of level.inputs) r[n] = 0; for (const [k, x] of Object.entries(v)) { const g = groupPins(level, 'IN', k); if (g) g.forEach((b, i) => { r[b.comp.slice(3)] = (x >> (g.length - 1 - i)) & 1; }); else if (k in r) r[k] = x; } return r; };
  const hasTape = (level) => level.outputs.includes('RD');

  /** Power on: RST is 1 for one beat, then 0. The board stands at line 0 and nothing has been executed. */
  function reset(M, tape) {
    const lv = M.level, first = hasTape(lv) ? { IN: tape && tape.length ? tape[0] : 0 } : {}, inp = (o) => inputBits(lv, Object.assign(o, first));
    let st = S.powerOn(M, inp({ RST: 1 }));
    st = S.step(M, st, inp({ RST: 1, CLK: 1 }));
    st = S.step(M, st, inp({ RST: 1 }));
    st = S.step(M, st, inp({}));
    return { st, read: 0, tape: tape || [] };
  }
  /** One beat. The tape reader looks at RD while CLK rises: 1 = the number was taken, and the next one comes up when CLK
   * falls. The printer looks at WR in the same way and prints what stands on OUT after the edge. */
  function beat(M, b) {
    const lv = M.level, o = S.outputs(M, b.st), tape = hasTape(lv), now = (k) => (tape ? { IN: k < b.tape.length ? b.tape[k] : 0 } : {});
    const up = S.step(M, b.st, inputBits(lv, Object.assign({ CLK: 1 }, now(b.read)))), read = b.read + (o.RD === 1 ? 1 : 0);
    return { st: S.step(M, up, inputBits(lv, now(read))), up, read, rd: o.RD, wr: o.WR, tape: b.tape };
  }
  /** Does the machine wait? RD = 1 and nothing left on the tape: the reader holds the clock. */
  const waits = (M, b) => hasTape(M.level) && S.outputs(M, b.st).RD === 1 && b.read >= b.tape.length;

  const num4 = (b) => { const v = value(b); return v === null ? b.slice() : v; };
  /** A program on the board. Same options, same answer as isa.js run(), read off the board: the lines from the PC, the numbers
   * from the registers, the reports from the printer. */
  function runBoard(M, tape, opts) {
    const limit = (opts && opts.limit) || 400, expect = opts && opts.expect, keep = !(opts && opts.trace === false), seen = opts && opts.loop ? new Map() : null, rf = M.idx.has('XRF') ? 'XRF' : 'XEX/RF', beats = [], outs = [];
    let b = reset(M, tape), k = 0, at = 0, since;
    const done = (e) => ({ beats, outs, end: e, reads: b.read, count: k, at, since });
    for (; k < limit; k++) {
      const line = value(inside(M, b.st, 'XPC'));
      if (line === null) { k--; beats.pop(); return done('unknown'); } // the JZ one beat ago did not know its Z: that beat does not count
      at = line;
      if (seen) { const key = b.st.s.map((x) => (x ? x.join('') : '')).join('|'); if (seen.has(key)) { since = seen.get(key); return done('loop'); } seen.set(key, k); }
      if (waits(M, b)) return done('tape');
      const n = beat(M, b), w = M.words[line] || 0, out = n.wr === 1 ? num4(OUT4.map((o) => S.outputs(M, n.st)[o])) : null;
      if (keep) { const s = inside(M, n.st, rf); beats.push({ at: line, w, r: [0, 1, 2, 3].map((j) => num4(s.slice(4 * j, 4 * j + 4))), z: M.idx.has('XZ') ? inside(M, n.st, 'XZ')[0] : undefined, out, read: n.read > b.read ? b.tape[b.read] : null }); }
      if (seen && (out !== null || n.read > b.read)) seen.clear();
      b = n;
      if (out !== null) {
        outs.push(out);
        if (expect) {
          if (typeof out !== 'number') { k++; return done('unknown'); }
          if (out !== expect[outs.length - 1]) { k++; return done('wrong'); }
          if (outs.length === expect.length) { k++; return done('done'); }
        }
      }
    }
    return done('limit');
  }

  /* ======================================================================
   * 4. The judge
   * ==================================================================== */

  const lamps = (level, o, want) => { for (const [n, v] of Object.entries(want || {})) { const g = groupPins(level, 'OUT', n), bits = g ? g.map((b) => b.comp.slice(4)) : [n], got = value(bits.map((b) => (o[b] === 'Z' ? 0 : o[b]))); if (got !== v) return { lamp: n, want: v, got }; } return null; };
  /** A level with rows (combinations) or beats (one entry = set the switches, look, CLK up, CLK down, look again), one after the
   * other: [{ bad: what is wrong or null, state: the board to look at, lamps: the outputs that count }]. state: before the
   * edge, where the board says what it is about to do; the one after it when that is where the lamp is wrong. */
  function trial(level, M, upTo) {
    const list = [], all = level.rows || level.beats, n = upTo === undefined ? all.length : upTo + 1; let st = null, steps = 0;
    const go = (v) => { steps++; st = st && !level.rows ? S.step(M, st, inputBits(level, v)) : S.powerOn(M, inputBits(level, v)); };
    for (let i = 0; i < n; i++) {
      const b = all[i];
      go(b.in);
      const first = st, o1 = S.outputs(M, st);
      if (level.rows) { const bad = lamps(level, o1, b.out); list.push({ bad: bad && Object.assign({ pass: false, row: i, say: b.say }, bad), state: first, lamps: o1 }); continue; }
      const clash = clashes(M, st), b1 = lamps(level, o1, b.before);
      let bad = b1 && Object.assign({ pass: false, beat: i, say: b.say, when: 'before', clash }, b1), last = first, o2 = o1;
      if (b.clk !== false) {
        go(Object.assign({}, b.in, { CLK: 1 })); go(b.in);
        last = st; o2 = S.outputs(M, st);
        const b2 = !bad && lamps(level, o2, b.after); if (b2) bad = Object.assign({ pass: false, beat: i, say: b.say, when: 'after', clash: clashes(M, st) }, b2);
      }
      list.push({ bad, state: bad && bad.when === 'after' ? last : first, lamps: b.after ? o2 : o1, last });
    }
    list.steps = steps;
    return list;
  }
  /** Do the open lines name only registers that this board has? (cpu-2: R0 alone) → the verdict, or null. */
  function regsOf(level, M) {
    if (level.regs) for (const [id, open] of Object.entries(level.open || {})) for (const k of open) { const w = id === 'XROM' ? M.words[k] || 0 : 0, x = I.split(w); if (w && !I.isJump(w) && (x.d >= level.regs || (!x.num && x.s >= level.regs))) return { pass: false, reg: true, at: k, w }; }
    return null;
  }
  /** → { pass, … }: passed, or the first thing that is wrong, in the fields the sentences (say.verdict) need. */
  function judge(level, circuit, opts) {
    const c = circuit || EMPTY, kind = level.program ? 'program' : level.tapes ? 'tapes' : level.beats ? 'beats' : 'rows';
    if (kind === 'rows' || kind === 'beats') {
      const M = machine(level, c, null, opts), list = trial(level, M), wrong = list.find((x) => x.bad);
      return wrong ? wrong.bad : regsOf(level, M) || Object.assign({ pass: true }, kind === 'beats' ? { steps: list.steps } : null);
    }
    if (kind === 'tapes') { // a given program on the player's machine: the lines it goes through must be those of the interpreter
      const words = level.data.XROM; let count = 0;
      for (let i = 0; i < level.tapes.length; i++) {
        const { tape, expect } = level.tapes[i], good = I.run(words, tape, { expect }), M = machine(level, c, null, opts); let b = reset(M, tape);
        for (let k = 0; k < good.count; k++) {
          const line = value(inside(M, b.st, 'XPC')), g = good.beats[k];
          if (line !== g.at) return { pass: false, tape: i, beat: k, lamp: 'LINE', want: g.at, got: line, from: k ? good.beats[k - 1] : null };
          b = beat(M, b); count++;
          const out = b.wr === 1 ? value(OUT4.map((o) => S.outputs(M, b.st)[o])) : null;
          if (g.out !== out) return { pass: false, tape: i, beat: k, lamp: 'OUT', want: g.out, got: out };
        }
      }
      return { pass: true, beats: count };
    }
    /* A program of the player: the machine on the board runs it, bit by bit. opts.quick: the interpreter does it instead
     * (search.js; check.js proves that both say the same). */
    const words = (c.data || {}).XROM || []; let M = null, beats = 0;
    if (!I.length(words)) return { pass: false, end: 'empty' };
    const one = ({ tape, expect }, onBoard) => {
      const o = { expect, limit: level.limit, loop: true }; if (onBoard && !M) M = machine(level, EMPTY, words);
      const r = onBoard ? runBoard(M, tape, o) : I.run(words, tape, o), nth = r.outs.length - (r.end === 'wrong' || (r.end === 'unknown' && typeof r.outs[r.outs.length - 1] !== 'number' && r.outs.length) ? 1 : 0);
      return { count: r.count, bad: r.end === 'done' ? null : { pass: false, end: r.end, beat: r.count, at: r.at, nth, want: expect[nth], got: r.outs[nth], since: r.since, round: r.since === undefined ? null : r.beats.slice(r.since).map((b) => b.at) } };
    };
    for (let i = 0; i < level.tapes.length; i++) { const r = one(level.tapes[i], !(opts && opts.quick)); beats += r.count; if (r.bad) return Object.assign(r.bad, { tape: i }); }
    // the tapes are right: now every other pair of numbers. The one that fails becomes a tape of its own, and the board shows it
    if (level.every && !(opts && opts.tapesOnly)) for (const x of level.every.tapes) { const r = one(x, false); if (r.bad) return Object.assign(r.bad, { extra: x }); }
    return { pass: true, words: words.filter((w) => w).length, beats };
  }

  /** Who speaks at the same time on one bus: [{ by: ['XR1', 'X1'], differ }]. Parts by id, a group of switches by its name. */
  function clashes(M, st) {
    const v = (comp, pin) => { const n = M.an.netOfPin[comp + '.' + pin]; return n === undefined ? 'Z' : st.v[n]; }, r = new Map();
    const name = (c) => { const m = /^IN:(.+)$/.exec(c), g = m && (M.level.groups || []).find((x) => !x.split && x.bits.includes(m[1])); return g ? 'IN:' + g.name : c.split('/').pop(); };
    for (const sh of M.e.shared) {
      const on = sh.by.filter((d) => !d.en || (v(d.comp, d.en) === 'Z' ? 0 : v(d.comp, d.en)) === (d.low ? 0 : 1));
      if (on.length < 2) continue;
      const by = [...new Set(on.map((d) => name(d.comp)))], vals = new Set(on.map((d) => v(d.comp, d.pin))), id = by.join(' ');
      r.set(id, { by, differ: (r.has(id) && r.get(id).differ) || vals.size > 1 });
    }
    return [...r.values()];
  }

  /* ======================================================================
   * 5. The board as the player sees it: symbols, bus pins, one wire for four
   * ==================================================================== */

  const show = (type) => SHOW[type] || { left: LIB[type].pins.filter((p) => p.dir === 'in').map((p) => p.name), right: LIB[type].pins.filter((p) => p.dir === 'out').map((p) => p.name) };
  const nameOf = (p) => (Array.isArray(p) ? p[0] : p);
  /** All pins of the board, bus pins left whole: [{ comp, pin, out, wide, io }], switches and lamps first. */
  function boardPins(level, parts) {
    const pins = [];
    const io = (side, list) => { const done = new Set(); for (const n of list) { const g = (level.groups || []).find((x) => !x.split && x.bits.length > 1 && x.bits.includes(n) && x.bits.every((b) => list.includes(b))), name = g ? g.name : n; if (done.has(name)) continue; done.add(name); pins.push({ comp: side + ':' + name, pin: 'P', out: side === 'IN', wide: !!g, io: name }); } };
    io('IN', level.inputs); io('OUT', level.outputs);
    for (const x of parts) { const s = show(x.type); for (const [side, out] of [[s.left, false], [s.right, true]]) side.forEach((p) => pins.push({ comp: x.id, pin: nameOf(p), out, wide: Array.isArray(p) })); }
    return pins;
  }
  /** Joins pins by wires. A bus never joins a single pin: such a wire is left out, as expand() does. */
  function joined(pins, wires) {
    const at = new Map(pins.map((p) => [key(p), p])), up = new Map(), find = (k) => { while (up.has(k)) k = up.get(k); return k; };
    for (const w of wires) { const a = key(w.a), b = key(w.b); if (!at.has(a) || !at.has(b) || at.get(a).wide !== at.get(b).wide) continue; const x = find(a), y = find(b); if (x !== y) up.set(y, x); }
    const nets = new Map(); for (const p of pins) { const r = find(key(p)); if (!nets.has(r)) nets.set(r, { pins: [], wide: p.wide }); nets.get(r).pins.push(p); }
    return { nets: [...nets.values()], of: (k) => nets.get(find(k)) };
  }
  const W = '[3:0]';
  /** The nets that are there before the player does anything. Each has a name that never changes: that of its switch or lamp;
   * or the one the level gives (level.nodes: { 'XPC.Q': 'PC' }); or the pin that speaks on it, with its part in front when
   * several nets want the same. So the head of the netlist is the same whatever the player builds, and every pin of a fixed
   * part can be reached from the text. */
  function fixedNets(level) {
    const B = joined(boardPins(level, level.locked || []), level.lockedWires || []), want = level.nodes || {}, used = new Map();
    const speaks = (n) => n.pins.find((p) => p.out) || n.pins[0], count = (s) => used.set(s, (used.get(s) || 0) + 1);
    for (const n of B.nets) { const i = n.pins.find((p) => p.io), k = n.pins.find((p) => want[key(p)]); n.name = i ? i.io : k ? want[key(k)] : null; count(n.name || speaks(n).pin); }
    for (const n of B.nets) { const p = speaks(n); if (!n.name) n.name = used.get(p.pin) > 1 ? p.comp.replace(/^X/, '') + '_' + p.pin : p.pin; n.name += n.wide ? W : ''; }
    return B;
  }
  /** Nets of a board with the player's parts: [{ name, wide, pins, fixed: [names] }]. */
  function boardNets(level, circuit) {
    const c = circuit || EMPTY, parts = (level.locked || []).map((x) => Object.assign({ locked: true }, x)).concat(c.comps || []), F = fixedNets(level);
    const B = joined(boardPins(level, parts), (level.lockedWires || []).concat(c.wires || [])); let k = 0;
    for (const n of B.nets) {
      n.fixed = [...new Set(n.pins.map((p) => F.of(key(p))).filter((f) => f))].sort((a, b) => (b.pins.some((p) => p.io) ? 1 : 0) - (a.pins.some((p) => p.io) ? 1 : 0)).map((f) => f.name);
      n.name = n.fixed[0] || (n.pins.some((p) => p.out) ? 'N' + (++k) + (n.wide ? W : '') : '0');
    }
    return { nets: B.nets, parts, of: B.of, fixed: F };
  }
  /** The netlist text. A[3:0] stands for the four nodes A[3] A[2] A[1] A[0], in this order. */
  function deck(level, circuit) {
    const B = boardNets(level, circuit), c = circuit || EMPTY, head = [], line = (x, of) => { const s = show(x.type); return [x.id].concat(s.left.concat(s.right).map((p) => of(x.id + '.' + nameOf(p)).name), [x.type]).join(' '); };
    const w = (p) => (Array.isArray(p) ? p[0] + W : p), io = (out) => boardPins(level, []).filter((p) => p.out === out).map((p) => p.io + (p.wide ? W : ''));
    head.push('* A' + W + ' = A[3] A[2] A[1] A[0]');
    for (const t of new Set(B.parts.map((x) => x.type))) { const s = show(t); if (s.left.length + s.right.length > 3) head.push('* ' + t + ': ' + s.left.map(w).join(' ') + ' -> ' + s.right.map(w).join(' ')); }
    head.push('.SUBCKT ' + level.id.toUpperCase().replace('-', '') + ' ' + io(true).concat(io(false)).join(' '));
    const t = tablesOf(level, c), data = (x) => { const a = t[x.id] || [], n = Math.max(1, I.length(a)), r = []; for (let i = 0; i < n; i += 8) r.push('+ ' + (i ? '' : 'DATA=X$') + a.slice(i, Math.min(n, i + 8)).map(I.hex).join(' ') + (i + 8 >= n ? '$' : '')); return r; };
    for (const x of level.locked || []) { head.push(line(x, B.fixed.of)); if (LIB[x.type].data) head.push(...data(x)); }
    const body = (c.comps || []).map((x) => line(x, B.of)); let v = 0;
    for (const n of B.nets) for (const other of n.fixed.slice(1)) body.push('V' + (++v) + ' ' + n.name + ' ' + other + ' DC 0');
    // Only editable ROM words belong in the player's text. The rest of DATA stays locked.
    for (const [id, rows] of Object.entries(level.open || {})) {
      for (const row of rows) if (c.data && c.data[id]) body.push('.ROM ' + id + ' ' + row + ' ' + I.bits(t[id][row]));
    }
    return { header: head.join('\n'), body: body.join('\n'), footer: '.ENDS' };
  }
  /** The player's lines back into a circuit (positions are the editor's business). errors: [{ line, kind, what }]: part (not in
   * the 零件栏), nodes (how many a part needs), width (a bus on a single pin or the other way round), name (used twice or by a
   * fixed part; first = the line that has it already), form; id = the part of the line. A word after ';' and a line that starts with '*' are remarks. */
  function parse(level, body) {
    const errors = [], comps = [], bad = (line, kind, what, more) => errors.push(Object.assign({ line, kind, what }, more)), F = fixedNets(level), nodes = new Map();
    const ids = new Map((level.locked || []).map((x) => [x.id.toUpperCase(), 0])), up = new Map(), find = (k) => { while (up.has(k)) k = up.get(k); return k; };
    const isWide = (s) => s.endsWith(W), put = (node, pin) => { const k = node.toUpperCase(); if (!nodes.has(k)) nodes.set(k, []); nodes.get(k).push(pin); };
    for (const n of F.nets) for (const p of n.pins) put(n.name, { comp: p.comp, pin: p.pin, out: p.out, net: n });
    const words = [];
    I.half(String(body)).split(/\r?\n/).forEach((raw, i) => {
      const s = raw.replace(/;.*$/, '').trim(), line = i + 1; if (!s || s[0] === '*') return;
      const t = s.split(/\s+/), id = t[0].toUpperCase();
      if (id === '.ROM') {
        const chip = (t[1] || '').toUpperCase(), row = Number(t[2]), bits = t.slice(3).join('');
        const open = level.open && level.open[chip];
        if (!Array.isArray(open) || !/^\d+$/.test(t[2]) || !open.includes(row) || !/^[01]{12}$/.test(bits) ||
            words.some(w => w.chip === chip && w.row === row)) { bad(line, 'rom', s); return; }
        words.push({ chip, row, value: parseInt(bits, 2) });
        return;
      }
      if (id[0] !== 'V' && id[0] !== 'X') { bad(line, 'form', t[0]); return; }
      if (ids.has(id)) { bad(line, 'name', t[0], { first: ids.get(id) }); return; } ids.set(id, line);
      if (id[0] === 'V') {
        if (t.length < 3 || !/^(DC )?0$/i.test(t.slice(3).join(' ') || '0')) { bad(line, 'form', s, { id: t[0], wire: true }); return; }
        if (isWide(t[1]) !== isWide(t[2])) { bad(line, 'width', t[2], { id: t[0], wire: true }); return; }
        const a = find(t[1].toUpperCase()), b = find(t[2].toUpperCase()); if (a !== b && a !== '0' && b !== '0') up.set(b, a); return;
      }
      const type = t[t.length - 1].toUpperCase(); if (!LIB[type] || !level.palette.includes(type)) { bad(line, 'part', t[t.length - 1]); return; }
      const sh = show(type), pins = sh.left.concat(sh.right), names = t.slice(1, -1);
      if (names.length !== pins.length) { bad(line, 'nodes', type + ' ' + pins.length + ' ' + names.length, { id: t[0] }); return; }
      const odd = names.findIndex((n, k) => n !== '0' && isWide(n) !== Array.isArray(pins[k])); if (odd >= 0) { bad(line, 'width', names[odd], { id: t[0] }); return; }
      comps.push({ id, type, x: 0, y: 0 }); pins.forEach((p, k) => { if (names[k] !== '0') put(names[k], { comp: id, pin: nameOf(p), out: sh.right.includes(p) }); });
    });
    const nets = new Map(); for (const [k, l] of nodes) { const r = find(k); nets.set(r, (nets.get(r) || []).concat(l)); }
    const wires = []; let k = 0;
    for (const l of nets.values()) { const from = l.find((p) => p.out) || l[0], done = new Set([from.net]); for (const p of l) { if (p === from || (p.net && done.has(p.net))) continue; if (p.net) done.add(p.net); wires.push({ id: 'w' + (++k), a: { comp: from.comp, pin: from.pin }, b: { comp: p.comp, pin: p.pin } }); } }
    const circuit = { comps, wires };
    if (words.length) {
      circuit.data = {};
      for (const { chip, row, value } of words) {
        if (!circuit.data[chip]) circuit.data[chip] = Array(16).fill(0);
        circuit.data[chip][row] = value;
      }
    }
    return { circuit, errors };
  }

  /* ======================================================================
   * 6. What lights up
   * ==================================================================== */

  /* The input pins that count for an output of a part, on the values v of now. A selector looks at one side only; a register
   * shows what it has, whatever is at its inputs. Parts that are not listed: all inputs count. */
  const STOP = () => [], OPS = ['OP3', 'OP2', 'OP1', 'OP0'];
  const COUNTS = { SEL4: (v) => (v('S') ? ['B', 'S'] : ['A', 'S']), RF: () => ['R'], EX: STOP, PC: STOP, CNT4: STOP, REG4: STOP, REG1: STOP, TREG4: STOP, ACC: STOP, DFF: STOP, DLATCH: STOP };
  COUNTS.MUX = COUNTS.SEL4;
  COUNTS.CTL = (v, out) => (out === 'JP' && !v('OP3') ? OPS.concat(['ZF']) : OPS);
  /* What a part with memory takes at the coming edge: these pins, or nothing. */
  const DOOR = LIB.DLATCH.pins[1].name;
  const LOAD = (v) => (v('LD') ? ['D', 'LD'] : []);
  const TAKES = {
    REG4: LOAD, TREG4: LOAD, REG1: LOAD, CNT4: LOAD, PC: (v) => (v('R') ? ['R'] : LOAD(v)), DFF: () => ['D'], DLATCH: (v) => (v(DOOR) ? ['D', DOOR] : []),
    RF: (v) => (v('WE') ? ['DI', 'WE', 'R'] : []), ACC: (v) => (v('LD') ? ['B', 'LD'] : v('EN') ? ['B', 'F1', 'F0', 'EN'] : []),
    EX: (v) => (v('OP1') && v('OP0') && v('OP2') ? [] : OPS.concat(['R'], v('RD') ? ['IN'] : v('OP3') ? ['N'] : [])),
  };
  /** The wires that carry this beat → { wires: Set of wire ids, parts: Set of part ids }: from everything that takes something
   * at the coming edge back to where it comes from, through the inputs that count. On a bus only the one that speaks is lit.
   * On a jump line the road to LD of the PC is lit even when the machine does not jump. */
  function path(M, st, level, circuit) {
    const B = boardNets(level, circuit), wires = (level.lockedWires || []).concat((circuit || EMPTY).wires || []), type = new Map(B.parts.map((x) => [x.id, x.type])), lit = new Set(), parts = new Set(), seen = new Set(), todo = [], o = S.outputs(M, st);
    const val = (id) => (p) => at(M, st, id, p) === 1, want = (id, p) => todo.push(id + '.' + p);
    for (const x of B.parts) { const l = TAKES[x.type] ? TAKES[x.type](val(x.id)) : []; if (l.length) parts.add(x.id); l.forEach((p) => want(x.id, p)); }
    for (const n of ['WR', 'RD']) if (o[n] === 1) want('OUT:' + n, 'P');
    if (type.get('XPC') === 'PC' && I.isJump(M.words[value(inside(M, st, 'XPC'))] || 0)) want('XPC', 'LD');
    while (todo.length) {
      const k = todo.pop(), n = B.of(k); if (seen.has(k) || !n) continue; seen.add(k);
      const speaks = (p) => { if (!p.out) return false; const lib = LIB[type.get(p.comp)], tri = lib && lib.tri && lib.tri.pins.some((q) => q === p.pin || (busPins(type.get(p.comp)).get(p.pin) || []).includes(q)) ? lib.tri : null; return !tri || val(p.comp)(tri.en) !== !!tri.low; };
      for (const p of n.pins.filter(speaks)) {
        lit.add(key(p)); lit.add(k); parts.add(p.comp);
        const t = type.get(p.comp); if (t) (COUNTS[t] ? COUNTS[t](val(p.comp), p.pin) : show(t).left.map(nameOf)).forEach((q) => want(p.comp, q));
      }
    }
    // the wires of a net that lie between two lit pins: leaves that are not lit are cut off until none is left
    const on = new Set();
    for (const n of B.nets) {
      if (n.pins.filter((p) => lit.has(key(p))).length < 2) continue;
      let keep = wires.filter((w) => B.of(key(w.a)) === n && B.of(key(w.b)) === n);
      for (;;) { const deg = new Map(); for (const w of keep) for (const e of [w.a, w.b]) deg.set(key(e), (deg.get(key(e)) || 0) + 1); const next = keep.filter((w) => [w.a, w.b].every((e) => lit.has(key(e)) || deg.get(key(e)) > 1)); if (next.length === keep.length) break; keep = next; }
      keep.forEach((w) => on.add(w.id));
    }
    return { wires: on, parts };
  }

  /* ======================================================================
   * 7. For the game: the board's own view, the live board, the rows of a run
   * ==================================================================== */

  const PINS = new Map();
  /** The pins a part shows on a bus board, inputs down the left, outputs down the right: [{ name, dir, wide }]. */
  function pins(type) {
    if (!PINS.has(type)) { const s = LIB[type] ? show(type) : { left: [], right: [] }, of = (dir) => (p) => ({ name: nameOf(p), dir, wide: Array.isArray(p) }); PINS.set(type, s.left.map(of('in')).concat(s.right.map(of('out')))); }
    return PINS.get(type);
  }
  /** The switches and lamps of a bus board: a group is one symbol with a number (wide, bits: its signals, MSB first). */
  function fixedComps(level) {
    const lay = level.layout || {}, all = boardPins(level, []), n = { IN: all.filter((p) => p.out).length, OUT: all.filter((p) => !p.out).length }, at = { IN: 0, OUT: 0 };
    return all.map((p) => {
      const side = p.out ? 'IN' : 'OUT', k = at[side]++, o = lay[p.comp] || {}, g = p.wide && (level.groups || []).find((x) => x.name === p.io);
      return Object.assign({ id: p.comp, type: side, name: p.io, x: o.x !== undefined ? o.x : p.out ? 70 : 930, y: o.y !== undefined ? o.y : n[side] < 2 ? 300 : 120 + k * 360 / (n[side] - 1), fixed: true }, g ? { wide: true, bits: g.bits.slice() } : null);
    });
  }
  const same = (a) => a.every((x) => x === a[0]);
  /** What a net carries: v (0, 1, 'X' or 'Z', for the colour of its wire; a number that is not 0 counts as 1), num (a bus whose
   * bits are all known), bits. */
  function carries(M, st, types, n) {
    const p = n.pins[0], bits = (bitsOf(M.board, types, p) || []).map((b) => at(M, st, b.comp, b.pin)), num = value(bits.map((b) => (b === 'Z' ? 0 : b)));
    return { bits, num, v: !bits.length || (bits[0] === 'Z' && same(bits)) ? 'Z' : num === null ? 'X' : num ? 1 : 0 };
  }
  /** What stands in the parts with memory, and the line a ROM shows: { XPC: { num: 7 }, XRF: { regs: [6, 9, 2, null] }, XROM: { line, text } }. */
  function insides(M, st) {
    const r = {}, lv = M.board, four = (b) => value(b);
    for (const x of (lv.locked || []).concat(M.circuit.comps || [])) {
      const lib = LIB[x.type]; if (!lib) continue;
      if (lib.data) { const line = value(A4.map((a) => at(M, st, x.id, a)).map((b) => (b === 'Z' ? 0 : b))), w = line === null ? null : M.words[line] || 0; r[x.id] = { rom: true, line, text: line === null ? '?' : I.show(w), w }; continue; }
      const bits = inside(M, st, lib.macro ? x.id + '/RF' : x.id); if (!bits) continue;
      if (bits.length === 16) r[x.id] = { regs: [0, 1, 2, 3].map((k) => four(bits.slice(4 * k, 4 * k + 4))) };
      else r[x.id] = bits.length === 1 ? { bit: bits[0] } : { num: four(bits), bits: bits.slice() };
    }
    return r;
  }
  /** The state in the shape SPICE.simulate returns (CONTRACT §4), for the pins the player sees; and in `bus`: clash (who speaks
   * at the same time), inside (insides), lit (path; only with opts.path). */
  function view(M, st, opts) {
    const lv = M.board, c = M.circuit, B = M.boardNets || (M.boardNets = boardNets(lv, c)), types = M.types || (M.types = typeOf(lv, c));
    const res = { ok: true, status: 'ok', message: '', outputs: S.outputs(M, st), pinValues: {}, nets: [], netOfPin: {}, transistors: {}, shortNets: [], current: [], warnings: M.openPins || (M.openPins = openPins(M, B)), sequence: true, oscillated: !!st.oscillated };
    const clash = clashes(M, st), loud = new Set();
    for (const sh of M.e.shared) if (st.v[M.an.netOfPin[sh.id + '.Y']] === 'X' && clash.some((x) => x.differ)) sh.pins.forEach((p) => loud.add(p));
    B.nets.forEach((n, i) => {
      const w = carries(M, st, types, n), keys = n.pins.map(key);
      const bad = n.wide && w.v === 'X' && n.pins.some((p) => (bitsOf(lv, types, p) || []).some((b) => loud.has(key(M.e.inner.get(key(b)) || b))));
      res.nets.push({ name: n.name, pins: keys, value: w.v, strength: 'strong', wide: n.wide, num: w.num, bits: w.bits, clash: bad });
      keys.forEach((k) => { res.pinValues[k] = w.v; res.netOfPin[k] = i; });
    });
    res.current = flow(M, st, B, types);
    if (M.conflict) { res.ok = false; res.status = 'conflict'; res.message = M.conflict; } else if (st.warnings && st.warnings.length) res.warnings = st.warnings.concat(res.warnings);
    res.bus = { clash, inside: insides(M, st), lit: opts && opts.path ? path(M, st, lv, c) : null };
    if (!lv.sequence) delete res.sequence;   // cpu-1: combinations, no memory
    return res;
  }
  /** Which way a value travels along each wire: away from the pin that speaks. */
  function flow(M, st, B, types) {
    const adj = new Map(), r = [], link = (a, b) => { if (!adj.has(a)) adj.set(a, []); adj.get(a).push(b); };
    for (const w of (M.board.lockedWires || []).concat(M.circuit.wires || [])) { link(key(w.a), key(w.b)); link(key(w.b), key(w.a)); }
    const speaks = (p) => { if (!p.out) return false; const t = types.get(p.comp), tri = t && triPin(t, p.pin); if (!tri) return true; const e = at(M, st, p.comp, tri.en); return (e === 'Z' ? 0 : e) === (tri.low ? 0 : 1); };
    for (const n of B.nets) {
      const seen = new Set(n.pins.filter(speaks).map(key)), queue = [...seen];
      while (queue.length) { const p = queue.shift(); for (const q of adj.get(p) || []) if (!seen.has(q)) { seen.add(q); r.push({ from: p, to: q }); queue.push(q); } }
    }
    return r;
  }
  /** The three-state part of a type that the pin (bus or bit) belongs to, or null. */
  function triPin(type, p) { const lib = LIB[type], bits = busPins(type).get(p) || [p]; return lib && lib.tri && bits.some((b) => lib.tri.pins.includes(b)) ? lib.tri : null; }
  /** Single inputs with nothing on them, the player's parts first: 「X1 的输入 LD 没有连接，按 0 处理」. A bus pin may stay free. */
  function openPins(M, B) {
    const mine = new Set((M.circuit.comps || []).map((x) => x.id)), r = [[], []];
    for (const n of B.nets) if (!n.wide && !n.pins.some((p) => p.out)) for (const p of n.pins) {
      const lib = LIB[B.parts.reduce((t, x) => (x.id === p.comp ? x.type : t), '')]; if (!lib || (lib.optional || []).includes(p.pin)) continue;
      r[mine.has(p.comp) ? 0 : 1].push(T(n.pins.length === 1 ? 'sim.warn.inputOpen' : 'sim.warn.inputUndriven', { id: p.comp, pin: p.pin }));
    }
    return r[0].concat(r[1]);
  }
  /** simulate() of a bus board: just after power-on with these switches. */
  function simulate(level, circuit, inputs) { const M = machine(level, circuit); return view(M, S.powerOn(M, inputs)); }

  /** The steps of the 步骤表 (or the rows of the 真值表) in single signals, from level.rows or level.beats: level.tests. */
  function testsOf(level) {
    const lampsOf = (want) => { const r = {}; for (const [n, v] of Object.entries(want || {})) { const g = groupPins(level, 'OUT', n); if (g) g.forEach((b, i) => { r[b.comp.slice(4)] = (v >> (g.length - 1 - i)) & 1; }); else r[n] = v; } return r; };
    return (level.rows || level.beats || []).map((b) => ({ say: b.say, inputs: inputBits(level, b.in), expected: Object.assign(Object.fromEntries(level.outputs.map((o) => [o, null])), lampsOf(b.out || b.after || b.before)) }));
  }
  /** Step k of a level with beats on this board: { state: the board in front of the edge of step k, actual: [lamps of the steps 0 … k] }. */
  function replay(level, M, k) { const l = trial(level, M, k); return { state: k in l ? (level.rows ? l[k].state : S.step(M, l[k].state, inputBits(level, level.beats[k].in))) : null, actual: l.map((x) => x.lamps) }; }

  const EMPTY_PAR = { cost: null, delay: null };
  function parOf(level) { return level.par ? Object.assign({ parts: level.solution && level.solution.comps ? level.solution.comps.length : null }, EMPTY_PAR, level.par) : null; }
  /** runLevel of a bus board: { passed, errors, rows, firstFail, metrics, par, stars, at }. A row of a level with tapes is a tape:
   * { name, tape, expect, outs, passed, message, beat }. */
  function run(level, circuit, errors) {
    const c = circuit || EMPTY, m = metrics(level, c), par = parOf(level); let rows, at = null, message = '';
    if (level.tapes) {
      const r = judge(level, c), said = say.verdict(level, c, r);
      rows = level.tapes.map((t, i) => { const seen = r.pass || i < r.tape; return { name: t.name, tape: t.tape, expect: t.expect, passed: seen, seen: seen || i === r.tape, message: i === r.tape ? said : '', outs: seen ? t.expect : i === r.tape ? r.outs : [] }; });
      if (!r.pass) { at = { tape: r.tape, beat: r.beat }; message = said; }
    } else {
      const M = machine(level, c), list = trial(level, M), reg = regsOf(level, M), tests = level.tests || testsOf(level);
      rows = list.map((x, i) => {
        const wrong = x.bad || (reg && level.beats[i].line === reg.at ? reg : null), row = { step: i, inputs: tests[i].inputs, expected: tests[i].expected, actual: x.lamps, passed: !wrong && !M.conflict, message: M.conflict || (wrong ? say.verdict(level, c, wrong) : ''), state: x.state };
        if (level.rows) { delete row.step; delete row.state; row.sim = view(M, x.state); return row; }   // combinations: rows as on any other board
        let sim = null; Object.defineProperty(row, 'sim', { enumerable: true, configurable: true, get() { return sim || (sim = view(M, x.state)); }, set(v) { sim = v; } });
        return row;
      });
    }
    const firstFail = rows.findIndex((r) => !r.passed), passed = !errors.length && firstFail < 0;
    return { passed, errors, rows, firstFail, metrics: m, par, stars: !passed ? 0 : par ? starsFor(level, m) : 3, at, message };
  }

  /** What the player typed, back on the board: parts keep their places, the wires of a node that has not changed stay as they
   * are. → { circuit, errors: [{ line, message }], warnings }, the shape of SPICE.parseNetlist. */
  function parseText(level, body, previous) {
    const prev = previous || EMPTY, r = parse(level, body);
    if (r.errors.length) return { circuit: null, errors: r.errors.map((e) => ({ line: e.line, message: say.net(level, e) })), warnings: [] };
    const old = new Map((prev.comps || []).map((x) => [String(x.id).toUpperCase(), x])), placed = [], late = [];
    const comps = r.circuit.comps.map((x) => { const o = old.get(x.id); if (o && o.type === x.type) { const k = Object.assign({}, o, { id: x.id }); placed.push(k); return k; } late.push(x); return x; });
    for (const x of late) { const p = SPICE.autoPlace(level, { comps: placed, wires: [] }, x.type); x.x = p.x; x.y = p.y; placed.push(x); }
    // the wires: an old one stays when it joins two pins that are still one node
    const up = new Map(), find = (k) => { while (up.has(k)) k = up.get(k); return k; }, join = (a, b) => { const x = find(a), y = find(b); if (x === y) return false; up.set(y, x); return true; };
    const goal = joined(boardPins(level, (level.locked || []).concat(comps)), (level.lockedWires || []).concat(r.circuit.wires)), wires = [], ids = new Set();
    for (const w of level.lockedWires || []) join(key(w.a), key(w.b));
    for (const w of prev.wires || []) { const n = goal.of(key(w.a)); if (n && n === goal.of(key(w.b)) && join(key(w.a), key(w.b))) { wires.push(w); ids.add(w.id); } }
    let k = 0; const fresh = () => { do k++; while (ids.has('w' + k)); return 'w' + k; };
    for (const w of r.circuit.wires) if (join(key(w.a), key(w.b))) wires.push(Object.assign({}, w, { id: fresh() }));
    const B = boardNets(level, { comps, wires }), hot = B.nets.find((n) => n.pins.filter((p) => p.out && !(/^IN:/.test(p.comp) ? null : triPin(B.parts.find((x) => x.id === p.comp).type, p.pin))).length > 1);
    if (hot) { const d = hot.pins.filter((p) => p.out); return { circuit: null, errors: [{ line: null, message: T('net.err.multiDrive', { node: hot.name, what: T('logic.noun.outputs'), list: d.map((p) => key(p).replace(/^IN:(.+)\.P$/, '$1')).join(T('list.sep')) }) }], warnings: [] }; }
    const data = r.circuit.data || prev.data;
    return { circuit: Object.assign({ comps, wires }, data ? { data: JSON.parse(JSON.stringify(data)) } : null), errors: [], warnings: [] };
  }

  /* ======================================================================
   * 8. The sentences (the words are in src/i18n/zh-CN/cpu.js). Every sentence of the red card names the case, the beat or the
   *    line, and the values.
   * ==================================================================== */

  const say = (function () {
    function t(k, o) { return T(k, o).replace(/([\u4e00-\u9fff，：]) (?=[\u4e00-\u9fff])/g, '$1'); }   // no blank between two Chinese words
    const val = (v) => (typeof v === 'number' ? String(v) : '未知'), and = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join('、') + ' 和 ' + l[l.length - 1]);
    const LAMP = { BUS: '总线', LINE: '行号 LINE' };
    const speaker = (id) => id.replace(/^IN:/, '').replace(/^XR(?=\d$)/, 'R');
    const word = (level, v) => { const n = level.codesOut && level.codesOut[v]; return val(v) + (n ? '（' + n + '）' : ''); };

    /** The n-th pair of numbers of a tape in the words of the level: 「6 和 4」; and the name of a pair tried after the tapes. */
    const numbers = (level, tape, n) => level.pair.say.replace('{a}', tape[2 * n]).replace('{b}', tape[2 * n + 1]), pair = (level, tape) => t('ui.tape.extra', { pair: numbers(level, tape, 0) });
    /** judge() → the sentence. circuit: only for the words of the ROM. */
    function verdict(level, circuit, r) {
      if (r.pass) return '';
      if (r.row !== undefined) { const c = level.rows[r.row].in; return t('run.cpu.row', { op: I.bin(c.OP, 4), name: r.say, a: c.A, b: c.B, want: r.want, got: val(r.got) }); }
      if (r.reg) return t('run.cpu.reg', { at: r.at, say: I.show(r.w), list: Array.from({ length: level.regs }, (_, k) => 'R' + k).join('、') });
      if (level.beats) {
        const o = { k: r.beat + 1, say: r.say, pin: LAMP[r.lamp] || r.lamp, want: r.want, got: val(r.got) };
        if (r.clash.length) return t('run.cpu.clash', Object.assign(o, { list: and(r.clash[0].by.map(speaker)) }));
        return t(r.when === 'before' ? 'run.cpu.during' : 'run.cpu.after', o);
      }
      if (r.end === 'empty') return t('run.cpu.empty');
      const words = tablesOf(level, circuit).XROM || [], T = r.extra || level.tapes[r.tape], tape = T.name || pair(level, T.tape), pairOf = (x, n) => numbers(level, x, n);
      if (!level.program) {
        const f = r.from, o = { tape, k: r.beat, at: f && f.at, say: f && I.show(f.w), want: r.want, got: val(r.got), z: f && f.before };
        if (r.lamp === 'LINE' && !f) return t('run.cpu.start', o);
        if (r.lamp === 'OUT') return t('run.cpu.out', Object.assign(o, { n: r.beat + 1 }));
        return t(r.got === null ? 'run.cpu.lineLost' : f.name === 'JZ' ? 'run.cpu.lineZ' : 'run.cpu.line', o);
      }
      const o = { tape, k: r.beat, n: r.nth + 1, want: word(level, r.want), got: r.got === undefined ? '' : word(level, r.got), at: r.at };
      if (r.end === 'wrong') return level.pair ? t(r.extra ? 'run.cpu.every' : 'run.cpu.pair', Object.assign(o, { pair: pairOf(T.tape, r.nth) })) : t('run.cpu.out', o);
      if (r.end === 'limit') return t('run.cpu.noOut', o);
      if (r.end === 'loop') { const l = [...new Set(r.round)].sort((a, b) => a - b); return t(l.length > 1 ? 'run.cpu.loop' : 'run.cpu.loopOne', { tape, k: r.since + 1, from: l[0], to: l[l.length - 1] }); }
      if (r.end === 'tape') return t('run.cpu.tape', Object.assign(o, { n: r.nth, rest: T.expect.length - r.nth }));
      const w = I.split(words[r.at] || 0);
      return w.name === 'OUT' ? t('run.cpu.unknownOut', Object.assign(o, { reg: 'R' + w.s })) : t('run.cpu.unknownZ', Object.assign(o, { k: r.beat + 1 }));
    }

    /** What instruction w does, in one line: before = { r, z }, after = { r, z, read }, registers as in isa.js run(). Decimal, but
     * with AND and OR in four bits, because nobody sees 14 AND 8 = 8 in decimal; a bit nobody knows is written ?. */
    function beat(w, before, after) {
      const x = I.split(w), num = (v) => (typeof v === 'number' ? String(v) : '?'), four = (v) => I.toBits(v).map((b) => (b === 'X' ? '?' : b)).join('');
      const d = 'R' + x.d, s = 'R' + x.s, was = before.r[x.d], by = x.num ? x.n : before.r[x.s], is = after.r[x.d], say = (k, o) => t('ui.beat.say.' + k, o);
      if (!w) return say('nop');
      switch (x.name) {
        case 'MOV': return x.num ? say('mov', { d, v: x.n }) : say('movReg', { d, s, v: num(by) });
        case 'IN': return say('in', { d, v: num(after.read) });
        case 'OUT': return x.num ? say('out', { v: x.n }) : say('outReg', { s, v: num(by) });
        case 'JMP': return say('jmp', { n: x.n });
        case 'JZ': return before.z === 'X' ? say('lost') : before.z ? say('jz', { n: x.n }) : say('jzNot', { n: after.next });
      }
      const known = typeof was === 'number' && typeof by === 'number', o = { d, a: num(was), b: num(by), v: num(is), sum: known ? was + by : '' };
      const text = x.name === 'ADD' ? say(known && was + by > 15 ? 'addOver' : 'add', o) : x.name === 'SUB' ? say(known && was < by ? 'subUnder' : 'sub', o)
        : say(x.name.toLowerCase(), { d, a: four(was), b: four(by), v: four(is) });
      return say('z', { text, z: after.z === 'X' ? '?' : after.z });
    }

    /** What the three groups of the twelve switches say, each beside its four: what to do, who hears and speaks, the number. */
    function fields(w) {
      const x = I.split(w), d = 'R' + x.d, r = 'R' + x.s, none = t('ui.rom.unused'), jump = I.isJump(w), nick = t('asm.' + x.name);
      return [jump ? nick : t(x.num || x.name === 'IN' ? 'ui.rom.withNum' : 'ui.rom.withReg', { nick }),
        jump || (x.name === 'OUT' && x.num) ? none : x.name === 'OUT' ? t('ui.rom.speaks', { s: r }) : x.num || x.name === 'IN' ? t('ui.rom.hears', { d }) : t('ui.rom.both', { d, s: r }),
        jump ? t('ui.rom.goes', { n: x.n }) : x.num && x.name !== 'IN' ? String(x.n) : none];
    }

    /** The bus of cpu-3 while the player looks at step k (0-based): v a number, null (nobody knows) or 'Z' (nobody speaks); by =
     * the parts of a clash (engine.js clashes()), [] otherwise. */
    function step(k, say, v, d, by) {
      if (by.length) return t('editor.bus.clash', { list: and(by.map(speaker)) });
      return v === 'Z' ? t('ui.step.silent', { k: k + 1, say }) : t('ui.step.say', { k: k + 1, say, v: val(v), d: 'R' + d });
    }

    const EXAMPLE = { ADD: 'ADD R0,#3', SUB: 'SUB R2,#1', AND: 'AND R3,#7', OR: 'OR R1,#8', MOV: 'MOV R0,#6', IN: 'IN R3', OUT: 'OUT #5', JZ: 'JZ 6', JMP: 'JMP 0' };
    /** An error of assemble() → the sentence. The words the player typed stay as they are. */
    function typed(e) { return t('asm.err.' + e.kind, { line: e.line, word: e.what, example: EXAMPLE[e.what] || '' }); }
    /** An error of parse() (a typed netlist) → the sentence; e.what as parse() gives it. */
    function net(level, e) {
      const w = String(e.what).split(' ');
      switch (e.kind) {
        case 'part': return T(LIB[String(e.what).toUpperCase()] ? 'logic.notAllowed' : 'net.err.unknownGateList', { type: e.what, word: e.what, list: level.palette.join(T('list.sep')) });
        case 'nodes': return T('net.err.gateNodes', { name: e.id, type: w[0], want: w[1], pins: pins(w[0]).map((p) => p.name + (p.wide ? W : '')).join(' '), got: w[2] });
        case 'width': return T(e.wire ? 'net.err.busWire' : 'net.err.bus', { node: e.what, id: e.id });
        case 'rom': return T('net.err.rom');
        case 'name': return T(e.first ? 'net.err.nameTwice' : 'net.err.nameLocked', { name: e.what, line: e.first });
        default: return e.wire ? T('net.err.wireForm', { name: e.id, usage: T('net.usage.wire', { name: e.id }) }) : T('net.err.letterGate', { name: w[0] });
      }
    }
    return { t, verdict, beat, fields, step, typed, net, pair, numbers };
  })();

  SPICE.bus = {
    SHOW, MACROS, busPins, table, expand, bitsOf, joins, typeOf, ioBits, groupPins, tablesOf, metrics, starsFor, machine, reload, reset, beat, waits, runBoard,
    trial, judge, clashes, fixedNets, boardNets, deck, parse, path, inside, at, group, value, inputBits, hasTape, key, end,
    is: (level) => !!(level && level.bus), pins, fixedComps, triPin, insides, view, simulate, testsOf, replay, parOf, run, parseText, say,
    // the live board, with the names of SPICE.seq
    compile: (level, circuit) => machine(level, circuit), powerOn: S.powerOn, step: S.step, outputs: S.outputs, keep: S.keep, partStates: S.partStates,
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
