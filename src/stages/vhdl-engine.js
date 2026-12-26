/* SPICE — stages/vhdl-engine.js: tier 9 「VHDL」 (docs/DESIGN-v19-vhdl.md, docs/CONTRACT.md §15). Pure data and rules, no DOM, safe under Node.
 *
 * The player writes hardware with cards. A card is one VHDL statement (or one row of a table); its words can be exchanged.
 *   work = { <block>: [card, …] }      card = { f: '<form>', <slot>: value, … }
 * level.task says what is written and how it is judged:
 *   socket  one entity for three boards: the ports, the port map of each board, the inside          (vhdl-1)
 *   states  two state machines on one clock                                                          (vhdl-2)
 *   bench   a test bench: what goes wrong, and the rules that are checked in every beat               (vhdl-3)
 *   books   one module used twice, each side checks the other                                        (vhdl-4)
 * Besides the six functions of the frame the view asks this file for everything it draws: blocks, slots, options, edit, tests,
 * scene, frames (all described in the design, §3). The view holds no rule and no word of its own.
 * Values are those of std_logic: 'U' never written, 'X' not known, '0', '1'; a bus is a string, highest bit first. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v && v[k] != null ? v[k] : m));
  const T = (key, vars) => (SPICE.I18N ? SPICE.I18N.t('vhdl.' + key, vars) : fill((SPICE.I18N_ZH || {})['vhdl.' + key] || key, vars));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const range = (n) => Array.from({ length: n }, (x, i) => i);

  // ------------------------------------------------------------------ std_logic (the tables of ieee.std_logic_1164)
  const AND = (a, b) => (a === '0' || b === '0' ? '0' : a === '1' && b === '1' ? '1' : a === 'U' || b === 'U' ? 'U' : 'X');
  const OR = (a, b) => (a === '1' || b === '1' ? '1' : a === '0' && b === '0' ? '0' : a === 'U' || b === 'U' ? 'U' : 'X');
  const NOT = (a) => (a === '1' ? '0' : a === '0' ? '1' : a);
  const XOR = (a, b) => (a === 'U' || b === 'U' ? 'U' : a === 'X' || b === 'X' ? 'X' : a === b ? '0' : '1');
  const OPS = { and: AND, or: OR, xor: XOR, nand: (a, b) => NOT(AND(a, b)), nor: (a, b) => NOT(OR(a, b)) };
  const bits = (x, w) => (x >>> 0).toString(2).padStart(w, '0').slice(-w);
  const number = (s) => (/^[01]+$/.test(s) ? String(parseInt(s, 2)) : '?');

  // ------------------------------------------------------------------ the tasks: their blocks of cards
  const BLOCKS = {
    socket: [{ id: 'port', kind: 'table' }, { id: 'body', kind: 'code', add: ['when', 'gate'], max: 6 }],
    states: [{ id: 'A', kind: 'table', add: ['state'], max: 9 }, { id: 'B', kind: 'table', add: ['state'], max: 9 }],
    bench: [{ id: 'acts', kind: 'code', add: ['outage', 'online', 'jitter', 'glitch', 'badcode', 'goodcode'], max: 8 }, { id: 'laws', kind: 'code', add: ['law'], max: 4 }],
    books: [{ id: 'port', kind: 'table' }, { id: 'body', kind: 'code', add: ['log', 'when', 'gate', 'reg'], max: 10 }],
  };
  const FORMS = {
    when: ['y', 'x', 'a', 'c', 'b', 'z'], gate: ['y', 'a', 'op', 'b'], reg: ['y', 'd'], log: ['we'], state: ['v', 'c1', 't1', 'c2', 't2'],
    outage: ['n'], online: ['n'], jitter: ['n'], glitch: [], badcode: [], goodcode: [], law: ['on', 'must'],
  };
  const LABEL = { b: 'b2', c: 'cmp', b1: 'b', b2: 'b', b3: 'b', u1: 'u', u2: 'u' };
  const blockOf = (level, id) => BLOCKS[level.task].find((b) => b.id === id);
  const other = (id) => (id === 'A' ? 'B' : 'A');

  // ------------------------------------------------------------------ signals a statement may name
  const ROLES = ['rst', 'code', 'key', 'go'];
  const inner = (n) => range(n).map((i) => ({ id: 'S' + (i + 1), name: 'S' + (i + 1), w: 1, m: 'sig' }));
  const CHANNEL = [['alm', 'ALM', 1, 'in'], ['who', 'WHO', 1, 'in'], ['k1', 'K1', 1, 'in'], ['k2', 'K2', 1, 'in'], ['ev', 'EV', 4, 'in'],
    ['other', 'OTHER', 12, 'in'], ['mine', 'MINE', 12, 'buffer'], ['red', 'RED', 1, 'buffer']].map((s) => ({ id: s[0], name: s[1], w: s[2], m: s[3] }));
  function signals(level, work) {
    if (level.task === 'books') return CHANNEL.concat(inner(4));
    return work.port.map((p, i) => ({ id: ROLES[i], name: p.n || 'UNNAMED', w: p.w, m: p.m })).concat(inner(3));
  }
  /** What a name of vhdl-4 stands for, in a word or two: the small print under a choice and in the port table ('' for a name that needs none). */
  const NOTES = {
    alm: () => T('pic.alarm'), who: () => T('pic.who'), k1: () => T('pic.key', { n: 1 }), k2: () => T('pic.key', { n: 2 }), ev: () => T('note.ev'), other: () => T('note.other'), mine: () => T('note.mine'), red: () => T('note.red'),
    BOOK1: () => T('book.1'), BOOK2: () => T('book.2'), RED1: () => T('note.lamp', { side: T('side.1') }), RED2: () => T('note.lamp', { side: T('side.2') }),
  };
  const noteOf = (id) => (NOTES[id] ? NOTES[id]() : '');
  const isConst = (r) => /^['"]/.test(r);
  const sigOf = (sigs, r) => (isConst(r) ? { id: r, name: r, w: r.length - 2, m: 'const' } : sigs.find((s) => s.id === r));
  const nameOf = (sigs, r) => sigOf(sigs, r).name;
  const readable = (s) => s.m !== 'out';
  const writable = (s) => s.m !== 'in';
  const readsOf = (c) => (c.f === 'when' ? ['x', 'a', 'b', 'z'] : c.f === 'gate' ? ['a', 'b'] : c.f === 'reg' ? ['d'] : ['we']);
  const target = (c) => (c.f === 'log' ? 'mine' : c.y);
  const clocked = (c) => c.f === 'reg' || c.f === 'log';

  /** What a compiler says about the statements: the first thing that is wrong, or null. */
  function checkBody(sigs, body) {
    const bad = (row, slot, key, vars) => ({ message: T('err.' + key, vars), at: { block: 'body', row, slot } });
    if (!body.length) return { message: T('err.empty'), at: { block: 'body', row: null, slot: null } };
    const writer = {};
    for (let i = 0; i < body.length; i++) {
      const c = body[i], y = sigOf(sigs, target(c));
      if (!writable(y)) return bad(i, 'y', 'writeIn', { y: y.name });
      if (y.w !== 1 && c.f !== 'log') return bad(i, 'y', 'bit', { a: y.name, wa: y.w });
      if (writer[y.id] != null) return bad(i, 'y', 'twice', { y: y.name });
      writer[y.id] = i;
      for (const s of readsOf(c)) {
        const a = sigOf(sigs, c[s]);
        if (!isConst(c[s]) && !readable(a)) return bad(i, s, 'readOut', { a: a.name });
        if (!(c.f === 'when' && (s === 'a' || s === 'b')) && a.w !== 1) return bad(i, s, 'bit', { a: a.name, wa: a.w });
      }
      if (c.f === 'when') {
        const a = sigOf(sigs, c.a), b = sigOf(sigs, c.b);
        if (a.w !== b.w) return bad(i, 'b', 'wide', { a: a.name, wa: a.w, b: b.name, wb: b.w });
      }
    }
    for (let i = 0; i < body.length; i++) for (const s of readsOf(body[i])) {
      const a = sigOf(sigs, body[i][s]);
      if (a.m !== 'in' && a.m !== 'const' && writer[a.id] == null) return bad(i, s, 'nobody', { a: a.name });
    }
    for (const s of sigs) if ((s.m === 'out' || s.m === 'buffer') && writer[s.id] == null) return { message: T('err.noOut', { y: s.name }), at: { block: 'body', row: null, slot: null } };
    const mark = {};   // a ring of statements without a register: 1 = on the way, 2 = done
    const round = (i) => {
      if (mark[i] === 2) return null;
      if (mark[i] === 1) return i;
      mark[i] = 1;
      for (const s of readsOf(body[i])) {
        const w = isConst(body[i][s]) ? null : writer[body[i][s]];
        if (w != null && !clocked(body[w])) { const r = round(w); if (r != null) return r; }
      }
      mark[i] = 2;
      return null;
    };
    for (let i = 0; i < body.length; i++) if (!clocked(body[i])) { const r = round(i); if (r != null) return bad(r, 'y', 'loop', { y: nameOf(sigs, target(body[r])) }); }
    return null;
  }

  /** The statements as functions over an array of values: comb in an order that needs one pass, regs all at once at the edge. */
  function compile(sigs, body) {
    const at = {}; sigs.forEach((s, i) => { at[s.id] = i; });
    const get = (r) => { if (isConst(r)) { const c = r.slice(1, -1); return () => c; } const i = at[r]; return (v) => v[i]; };
    const made = body.map((c) => {
      if (c.f === 'gate') { const f = OPS[c.op], a = get(c.a), b = get(c.b); return (v) => f(a(v), b(v)); }
      if (c.f === 'when') { const x = get(c.x), z = get(c.z), a = get(c.a), b = get(c.b), eq = c.c === '='; return (v) => ((a(v) === b(v)) === eq ? x(v) : z(v)); }
      if (c.f === 'reg') return get(c.d);
      const we = get(c.we), m = at.mine, e = at.ev;
      return (v) => (we(v) === '1' ? v[m].slice(4) + v[e] : v[m]);
    });
    const writer = {}, done = {}, order = [];
    body.forEach((c, i) => { writer[target(c)] = i; });
    const visit = (i) => {
      if (done[i]) return; done[i] = true;
      readsOf(body[i]).forEach((s) => { const w = isConst(body[i][s]) ? null : writer[body[i][s]]; if (w != null && !clocked(body[w])) visit(w); });
      order.push(i);
    };
    body.forEach((c, i) => { if (!clocked(c)) visit(i); });
    const comb = order.map((i) => ({ y: at[target(body[i])], f: made[i] })), regs = [];
    body.forEach((c, i) => { if (clocked(c)) regs.push({ y: at[target(c)], f: made[i] }); });
    return {
      at,
      settle(v) { for (let i = 0; i < comb.length; i++) v[comb[i].y] = comb[i].f(v); },
      edge(v) { const n = []; for (let i = 0; i < regs.length; i++) n.push(regs[i].f(v)); for (let i = 0; i < regs.length; i++) v[regs[i].y] = n[i]; },
    };
  }

  /** What the statements become in gates: [cost, delay] of the parts are those of SPICE.LIB. → { cost, delay } (the longest way to an output) */
  const PART = { and: [2, 2], or: [3, 2], nand: [1, 1], nor: [4, 3], xor: [4, 3], xnor: [5, 4], not: [1, 1], mux: [4, 3] };
  function hardware(sigs, body) {
    const prog = {}, seen = {};
    let cost = 0;
    body.forEach((c) => { prog[target(c)] = c; });
    const put = (part, t, n) => { cost += PART[part][0] * (n == null ? 1 : n); return t + PART[part][1]; };
    const tree = (part, t, n) => { let k = n; while (k > 1) { const p = k >> 1; t = put(part, t, p); k -= p; } return t; };
    const time = (r) => {
      if (isConst(r) || !prog[r]) return 0;
      if (seen[r] != null) return seen[r];
      const c = prog[r];
      if (clocked(c)) return (seen[r] = 6);
      seen[r] = 0;
      if (c.f === 'gate') return (seen[r] = put(c.op, Math.max(time(c.a), time(c.b))));
      const x = time(c.x), z = time(c.z), w = sigOf(sigs, c.a).w, two = !isConst(c.b), eq = c.c === '=';
      let t = Math.max(time(c.a), time(c.b)), inv = false;   // t: when the condition is known; inv: the wire carries its opposite
      if (two) t = tree(eq ? 'and' : 'or', put(eq ? 'xnor' : 'xor', t, w), w);
      else if (w > 1 && eq) { const half = w >> 1; t = put('nor', tree('or', t, half)); cost += PART.or[0] * (half - 1); }   // two halves side by side, then NOR
      else if (w > 1) t = tree('or', t, w);
      else inv = (c.b === "'0'") === eq;
      if (c.x === c.z) return (seen[r] = x);
      const one = (v) => c[v] === "'1'", zero = (v) => c[v] === "'0'", flip = (u) => (inv ? u : put('not', u)), plain = (u) => (inv ? put('not', u) : u);
      if (one('x') && zero('z')) return (seen[r] = plain(t));
      if (zero('x') && one('z')) return (seen[r] = flip(t));
      if (one('x')) return (seen[r] = put('or', Math.max(plain(t), z)));
      if (zero('z')) return (seen[r] = put('and', Math.max(plain(t), x)));
      if (zero('x')) return (seen[r] = put('and', Math.max(flip(t), z)));
      if (one('z')) return (seen[r] = put('or', Math.max(flip(t), x)));
      return (seen[r] = put('mux', Math.max(t, x, z)));
    };
    let delay = 0;
    sigs.forEach((s) => { if (s.m === 'out' || s.m === 'buffer') delay = Math.max(delay, time(s.id)); });
    return { cost, delay };
  }

  // ------------------------------------------------------------------ vhdl-2: two machines on one clock
  const letter = (id, i) => id + i;
  const arrows = (st) => [[st.c1, st.t1], [st.c2, st.t2]].filter((r) => r[0] != null && r[1] != null);
  const holds = (c, near, there, id) => (c === 'always' ? true : c === 'near' ? near === 1 : c === 'away' ? near === 0 : c === letter(other(id), there));
  /** Where machine `id` goes from state i; near: 0 or 1, there: the state of the other machine. */
  function go(work, id, i, near, there) {
    const a = arrows(work[id][i]).find((r) => holds(r[0], near, there, id));
    return a ? a[1] : i;
  }
  const power = (work, s) => work.A[s[0]].v + work.B[s[1]].v;
  const move = (work, s, near) => [go(work, 'A', s[0], near, s[1]), go(work, 'B', s[1], near, s[0])];   // both look at the old states: at the same edge
  /** What the grid and the patrol should see: { base, beat of three }. */
  const WANT = { start: [2, 0], power: (w) => w[0] + (w[1] === 2 ? 1 : 0), next: (w, near) => [near ? Math.max(0, w[0] - 1) : w[1] === 2 ? Math.min(2, w[0] + 1) : w[0], (w[1] + 1) % 3] };
  /** near: '0011…' → what each beat should show and what it shows. */
  // A side job can change the period and recovery rule. The trace and the product-state
  // search below must both use this specification, independent of the player's two tables.
  function patrolOf(level) {
    if (!level || !level.patrol) return WANT;
    const { period, base, immediate } = level.patrol;
    return {
      start: [base, 0],
      power: ([b, phase]) => b + Number(phase === period - 1),
      next: ([b, phase], near) => [
        near ? 0 : immediate || phase === period - 1 ? Math.min(base, b + 1) : b,
        (phase + 1) % period
      ]
    };
  }
  function track(work, near, spec = WANT) {
    let w = spec.start, s = [0, 0];
    const r = { near: near.split('').map(Number), want: [], got: [], at: [] };
    r.near.forEach((n) => { r.want.push(spec.power(w)); r.got.push(power(work, s)); r.at.push(s); w = spec.next(w, n); s = move(work, s, n); });
    return r;
  }
  /** Every order in which the patrol can come and go: the shortest one that goes wrong, or null. */
  function everyPatrol(work, spec = WANT) {
    const seen = {}, queue = [{ w: spec.start, s: [0, 0], path: '' }];
    seen['2,0,0,0'] = 1;
    for (let q = 0; q < queue.length; q++) {
      const h = queue[q];
      if (spec.power(h.w) !== power(work, h.s)) return h.path + '0';
      for (const n of [0, 1]) {
        const w = spec.next(h.w, n), s = move(work, h.s, n), k = w.concat(s).join();
        if (!seen[k]) { seen[k] = 1; queue.push({ w, s, path: h.path + n }); }
      }
    }
    return null;
  }

  // ------------------------------------------------------------------ vhdl-3: six boards and a bench
  const GOOD = 0xA5, EVIL = 0x5A, BEATS = 10000, TOP = 12;   // the good code; the one bad code board 5 cannot take: the halves crossed; the last count the specification speaks of
  const dice = (x) => ((x << 1) & 255) | (((x >> 7) ^ (x >> 5) ^ (x >> 4) ^ (x >> 3)) & 1);   // a shift register with feedback: all 255 numbers, each once
  /** One edge of a board: s = [CNT, DOOR, two private bits]; rst, link, code, short (a 6 ns beat) are the inputs of the beat that ends. */
  const count = (s, link, top, wrap) => (link ? 0 : s[0] < top ? s[0] + 1 : wrap ? 0 : s[0]);
  const BOARDS = [
    { n: 1, step(s, rst, link, code) { if (rst) { s[0] = 0; s[1] = 0; } else { s[0] = count(s, link, 15); s[1] = code === GOOD ? 1 : 0; } } },
    { n: 2, step(s, rst, link, code) { if (rst) { s[0] = 0; s[1] = 0; } else { s[0] = count(s, link, TOP); s[1] = code === GOOD ? 1 : 0; } } },             // stops where the specification stops
    { n: 3, bad: true, step(s, rst, link, code, short) { if (rst) { s[0] = 0; s[1] = 0; } else { s[0] = short && !link && s[0] === 7 ? 0 : count(s, link, 15); s[1] = code === GOOD ? 1 : 0; } } }, // the carry into the fourth bit needs 8 ns
    { n: 4, step(s, rst, link, code) { if (rst) { s[0] = 0; s[1] = 0; } else { s[0] = count(s, link, 15, true); s[1] = code === GOOD ? 1 : 0; } } },         // goes on from 15 to 0
    { n: 5, bad: true, step(s, rst, link, code) {                                                                                                               // a power cut right after 5A: the lock never opens again
      if (rst) { s[0] = 0; s[1] = 0; if (s[2]) s[3] = 1; s[2] = 0; } else { s[0] = count(s, link, 15); s[1] = code === GOOD && !s[3] ? 1 : 0; s[2] = code === EVIL ? 1 : 0; } } },
    { n: 6, step(s, rst, link, code) { if (rst) { s[0] = 0; s[1] = 0; } else { s[0] = count(s, link, 13); if (code) s[1] = code === GOOD ? 1 : 0; } } },     // the door stays as it is until the next code
  ];
  // Same contract, different lots. Only the two faulty units differ. Run and replay share
  // the very same transition functions so a failing edge is inspectable on the scope.
  function boardsOf(level) {
    if (!level.batch) return BOARDS;
    const lot = BOARDS.slice();
    for (const n of [3, 5]) {
      lot[n - 1] = { n, bad: true, step(s, rst, link, code, short) {
        const [cnt, door, previousShort] = s;
        BOARDS[0].step(s, rst, link, code);
        if (level.batch === 'reset') {
          if (n === 3 && rst && cnt) s[0] = cnt;
          if (n === 5 && rst && door) s[1] = 1;
        } else {
          if (n === 3 && !rst && link && cnt >= 4) s[0] = 1;
          if (n === 5 && !rst && previousShort && code === GOOD) s[1] = 0;
        }
        s[2] = short;
      } };
    }
    return lot;
  }
  const ON = { rst: (r) => r === 1, off: (r, l) => !r && !l, on: (r, l) => !r && l === 1, good: (r, l, c) => !r && c === GOOD, bad: (r, l, c) => !r && c !== GOOD && c !== 0, any: () => true };
  const MUST = { zero: (n) => n === 0, up: (n, n1) => n === n1 + 1, open: (n, n1, d) => d === 1, shut: (n, n1, d) => d === 0 };
  /** The act cards, round after round, until 10 000 beats are full. → arrays, one entry per beat */
  function stimuli(level, acts) {
    const R = [], L = [], C = [], S = [], A = [];
    let link = 1, x = level.seed, drawn = 0;
    const beat = (r, c, s, i) => { R.push(r); L.push(link); C.push(c); S.push(s); A.push(i); };
    while (R.length < BEATS) {
      const before = R.length;
      acts.forEach((a, i) => {
        if (a.f === 'outage') link = 0;
        if (a.f === 'online') link = 1;
        if (a.f === 'badcode') { do x = dice(x); while (x === GOOD); drawn++; }
        const n = a.n || 1;
        for (let k = 0; k < n; k++) beat(a.f === 'glitch' ? 1 : 0, a.f === 'goodcode' ? GOOD : a.f === 'badcode' ? x : 0, a.f === 'jitter' ? 1 : 0, i);
      });
      if (R.length === before) break;
    }
    return { R, L, C, S, A, drawn };
  }
  /** Board b under the stimuli: { beat, law } of the first rule it breaks (beat: the edge that sees it, from 1), or null. */
  function inspect(b, st, laws) {
    const s = [0, 0, 0, 0], on = laws.map((l) => ON[l.on]), must = laws.map((l) => MUST[l.must]);
    let r1 = 0, l1 = 1, c1 = 0, n1 = 0;
    for (let k = 0; k < st.R.length; k++) {
      for (let i = 0; i < on.length; i++) if (on[i](r1, l1, c1) && !must[i](s[0], n1, s[1])) return { beat: k + 1, law: i, cnt: n1 };
      r1 = st.R[k]; l1 = st.L[k]; c1 = st.C[k]; n1 = s[0];
      b.step(s, r1, l1, c1, st.S[k]);
    }
    return null;
  }
  const lawSay = (l) => T('law.say', { on: T('on.' + l.on), must: T('must.' + l.must) });

  // ------------------------------------------------------------------ vhdl-4: two sides, two books, two lamps
  const NETS = [{ id: 'BOOK1', w: 12 }, { id: 'BOOK2', w: 12 }, { id: 'RED1', w: 1 }, { id: 'RED2', w: 1 }];
  const PINS = [{ id: 'other', name: 'OTHER', w: 12, m: 'in' }, { id: 'mine', name: 'MINE', w: 12, m: 'buffer' }, { id: 'red', name: 'RED', w: 1, m: 'buffer' }];
  /** Both sides on one clock. beat(inputs, hit) → { BOOK1, BOOK2, RED1, RED2 } as they stand in this beat; then comes the edge. */
  function ledger(level, work, program) {
    const P = program || compile(signals(level, work), work.body), at = P.at, zero = '0'.repeat(12);
    const map = ['u1', 'u2'].map((u) => ({ other: work.port[0][u], mine: work.port[1][u], red: work.port[2][u] }));
    const V = map.map(() => { const v = []; signals(level, work).forEach((s, i) => { v[i] = '0'.repeat(s.w); }); return v; });
    const net = { BOOK1: zero, BOOK2: zero, RED1: '0', RED2: '0' };
    return {
      beat(e, hit) {
        V.forEach((v, i) => { v[at.alm] = e.alm ? '1' : '0'; v[at.who] = e.who ? '1' : '0'; v[at.k1] = e.k1 ? '1' : '0'; v[at.k2] = e.k2 ? '1' : '0'; v[at.ev] = bits(e.ev, 4); });
        if (hit) V.forEach((v, i) => { if (map[i].mine === 'BOOK' + hit.side) v[at.mine] = hit.book; });
        V.forEach((v, i) => { net[map[i].mine] = v[at.mine]; });
        V.forEach((v, i) => { v[at.other] = net[map[i].other]; P.settle(v); net[map[i].red] = v[at.red]; });
        const r = Object.assign({}, net);
        V.forEach((v) => P.edge(v));
        return r;
      },
    };
  }
  /** A day: beats { ev, alm, who, k1, k2, hit: { side, page, xor } or { side, back: true } } and what has to be seen. → { ok, late, … , beats } */
  const logged = (level, e) => level.record === 'alarm' ? !!e.alm
    : level.record === 'single' ? e.alm !== e.who : !!(e.alm || e.who);
  function day(level, work, script, program) {
    const L = ledger(level, work, program), out = [];
    let truth = '0'.repeat(12), hitAt = null, side = 0, free = null, late = 0, bad = null;
    const pages = (s) => [0, 4, 8].map((k) => number(s.slice(k, k + 4))).join(' ');
    script.forEach((e, k) => {
      let hit = null;
      if (e.hit && !e.hit.back) { side = e.hit.side; hitAt = k; hit = { side, book: bits(parseInt(truth, 2) ^ (e.hit.xor << (4 * e.hit.page)), 12) }; }
      if (e.hit && e.hit.back) hit = { side, book: truth };
      const see = L.beat(e, hit), eye = 3 - side;
      out.push({ e, see, truth, side: hitAt == null ? 0 : side, hit: !!(e.hit && !e.hit.back) });
      const say = (key, vars) => { if (!bad) bad = { beat: k, key, vars }; };
      [1, 2].forEach((i) => {
        if (hitAt != null && i === side) return;   // who owns a side can write what he likes there, and put out its lamp
        if (see['BOOK' + i] !== truth) say('page', { side: T('book.' + i), want: pages(truth), got: pages(see['BOOK' + i]) });
        if (hitAt == null && see['RED' + i] !== '0') say('false', { side: T('side.' + i) });
      });
      if (hitAt != null) {
        const red = see['RED' + eye] === '1', both = e.k1 && e.k2;
        if (free == null) {
          if (!red && k === hitAt) late = 1;
          else if (!red && k === hitAt + 1) say(late ? 'miss' : 'out', { hit: T('book.' + side), side: T('side.' + eye) });
          else if (!red && k > hitAt + 1 && !both) say('out', { side: T('side.' + eye) });
          if (both) free = k;
        } else if (red) say('stuck', { side: T('side.' + eye) });
      }
      if (logged(level, e)) truth = truth.slice(4) + bits(e.ev, 4);
    });
    return { ok: !bad, bad, late, beats: out };
  }

  // ------------------------------------------------------------------ the cards as the view draws them
  const word = (t) => ({ s: null, t });          // a word that stays
  const slot = (s, t) => ({ s, t });             // a word that can be exchanged
  const none = () => T('none');
  /** One statement of a body in reading order; the text of the player is these words, too. */
  function words(sigs, c) {
    const n = (s) => slot(s, nameOf(sigs, c[s]));
    if (c.f === 'when') return [n('y'), word('<='), n('x'), word('when'), n('a'), slot('c', c.c), n('b'), word('else'), n('z'), word(';')];
    if (c.f === 'gate') return [n('y'), word('<='), n('a'), slot('op', c.op), n('b'), word(';')];
    if (c.f === 'reg') return [n('y'), word('<='), n('d'), word('when rising_edge(CLK)'), word(';')];
    return [word('MINE <= MINE(7 downto 0) & EV'), word('when rising_edge(CLK) and'), n('we'), word("= '1'"), word(';')];
  }
  const line = (cells) => cells.map((c) => c.t).join(' ').replace(/ ;$/, ';');
  const pinOf = (level, b, n) => level.boards[b].pins.find((p) => p.n === n);
  const showPin = (p) => (p ? p.t || p.n : none());
  const ifSay = (c) => (c == null ? none() : /^[AB]\d$/.test(c) ? T('if.at', { s: c }) : T('if.' + c));
  const ON_V = { rst: "R1 = '1'", off: "R1 = '0' and L1 = '0'", on: "R1 = '0' and L1 = '1'", good: "R1 = '0' and C1 = KEY", bad: "R1 = '0' and C1 /= KEY and C1 /= x\"00\"", any: 'true' };
  const MUST_V = { zero: 'CNT = 0', up: 'CNT = N1 + 1', open: "DOOR = '1'", shut: "DOOR = '0'" };
  const callOf = (a) => a.f.toUpperCase() + (a.n == null ? '' : '(' + a.n + ')') + ';';
  const lawOf = (l) => 'assert not (' + ON_V[l.on] + ') or ' + MUST_V[l.must];

  function rowOf(level, work, block, i) {
    const c = work[block][i];
    if (level.task === 'socket' && block === 'port') {
      return { cells: [i ? word(signals(level, work)[i].name) : slot('n', c.n || T('name.ask')), slot('m', c.m), slot('w', T('wires', { n: c.w }))]
        .concat(level.boards.map((b, k) => slot('b' + (k + 1), showPin(pinOf(level, k, c['b' + (k + 1)]))))) };
    }
    if (level.task === 'books' && block === 'port') return { cells: [Object.assign(word(PINS[i].name), { note: noteOf(PINS[i].id) }), word(T('wires', { n: PINS[i].w })), slot('u1', c.u1 || none()), slot('u2', c.u2 || none())] };
    if (c.f === 'state') {
      const to = (t) => (t == null ? none() : letter(block, t));
      return { cells: [word(letter(block, i)), slot('v', String(c.v)), slot('c1', ifSay(c.c1)), slot('t1', to(c.t1)), slot('c2', ifSay(c.c2)), slot('t2', to(c.t2))] };
    }
    if (c.f === 'law') {
      return { cells: T('law.say').split(/(\{on\}|\{must\})/).filter(Boolean).map((t) => (t === '{on}' ? slot('on', T('on.' + c.on)) : t === '{must}' ? slot('must', T('must.' + c.must)) : word(t.trim()))), code: lawOf(c) };
    }
    if (block === 'acts') return { cells: [word(T('card.' + c.f))].concat(c.n == null ? [] : [slot('n', T('beats', { n: c.n }))]), code: callOf(c) };
    const cells = words(signals(level, work), c);
    return { cells, code: line(cells) };
  }
  function headsOf(level, block) {
    if (level.task === 'socket' && block === 'port') return [T('head.name'), T('head.mode'), T('head.wires')].concat(level.boards.map((b) => b.name));
    if (level.task === 'books' && block === 'port') return [T('head.name'), T('head.wires'), T('head.one'), T('head.two')];
    if (level.task === 'states') return [T('head.state'), T('head.power'), T('head.if'), T('head.go'), T('head.elsif'), T('head.go')];
    return null;
  }
  /** The small print beside a heading: how two arrows of a state are read (a table has no room for it in its rows), how long one round of mishaps is. */
  const captionOf = (level, work, id) => (level.task === 'states' ? T('block.rule') : id === 'acts' && work.acts.length ? T('block.round', { n: work.acts.reduce((n, a) => n + (a.n || 1), 0) }) : '');
  /** Everything between the picture and the strip: [{ id, kind: 'table' | 'code', title, caption, heads, rows: [{ cells: [{ s, t, note }], code, note }], add: [{ f, t, note }], full }].
   *  note: what a card does, in a sentence; the view shows it in the card that is chosen. */
  function blocks(level, work) {
    const tip = (f) => T('card.' + f + '.tip');
    return BLOCKS[level.task].map((b) => ({
      id: b.id, kind: b.kind, title: T('block.' + level.task + '.' + b.id), caption: captionOf(level, work, b.id), heads: headsOf(level, b.id),
      rows: work[b.id].map((c, i) => Object.assign(rowOf(level, work, b.id, i), b.kind === 'code' ? { note: tip(c.f) } : null)),
      add: (b.add || []).map((f) => ({ f, t: T('card.' + f), note: tip(f) })), full: b.max != null && work[b.id].length >= b.max ? T('block.full', { n: b.max }) : '',
    }));
  }
  /** The words of a card that can be exchanged, with what they mean. */
  function slots(level, work, block, row) {
    return rowOf(level, work, block, row).cells.filter((c) => c.s).map((c) => {
      const key = block === 'port' ? LABEL[c.s === 'b' ? '' : c.s] || c.s : c.s === 'n' ? 'count' : LABEL[c.s] || c.s;
      return { s: c.s, t: c.t, label: /^b[123]$/.test(c.s) ? level.boards[+c.s[1] - 1].name : /^u[12]$/.test(c.s) ? T(c.s === 'u1' ? 'head.one' : 'head.two') : T('slot.' + key) };
    });
  }
  const zeros = (w) => (w === 1 ? "'0'" : '"' + '0'.repeat(w) + '"');
  /** What a word can be exchanged for: { kind: 'pick', v, list: [{ v, t, note }] } or { kind: 'number', v, min, max }. */
  function options(level, work, at) {
    const c = work[at.block][at.row], s = at.slot, v = c[s];
    const pick = (list) => ({ kind: 'pick', v, list: list.map((o) => (typeof o === 'object' && o ? o : { v: o, t: String(o) })) });
    const count = (min, max) => ({ kind: 'number', v, min, max });
    if (at.block === 'port') {
      if (s === 'n') { const l = level.names.map((n) => ({ v: n, t: n })); if (v && !level.names.includes(v)) l.push({ v, t: v }); return pick(l); }
      if (s === 'm') return pick(['in', 'out', 'buffer']);
      if (s === 'w') return pick([1, 2, 4, 8].map((n) => ({ v: n, t: T('wires', { n }) })));
      if (/^b/.test(s)) return pick(level.boards[+s[1] - 1].pins.map((p) => ({ v: p.n, t: p.t || p.n, note: p.what })));
      return pick(NETS.filter((n) => n.w === PINS[at.row].w).map((n) => ({ v: n.id, t: n.id, note: noteOf(n.id) })));
    }
    if (c.f === 'state') {
      const mine = at.block, there = other(mine), nil = { v: null, t: none() };
      if (s === 'v') return count(0, 3);
      if (/^t/.test(s)) return pick([nil].concat(work[mine].map((x, i) => ({ v: i, t: letter(mine, i) }))));
      return pick([nil].concat(['always', 'near', 'away'].map((k) => ({ v: k, t: ifSay(k) })), work[there].map((x, i) => ({ v: letter(there, i), t: ifSay(letter(there, i)) }))));
    }
    if (s === 'n') return count(1, 20);
    if (s === 'on' || s === 'must') return pick(Object.keys(s === 'on' ? ON : MUST).map((k) => ({ v: k, t: T(s + '.' + k) })));
    const sigs = signals(level, work), list = (f) => sigs.filter(f).map((x) => ({ v: x.id, t: x.name, note: noteOf(x.id) })), lit = (l) => l.map((x) => ({ v: x, t: x }));
    if (s === 'op') return pick(Object.keys(OPS));
    if (s === 'c') return pick(['=', '/=']);
    if (s === 'a' && c.f === 'when') return pick(list(() => true));
    if (s === 'b' && c.f === 'when') { const w = sigOf(sigs, c.a).w; return pick(lit(w === 1 ? ["'0'", "'1'"] : [zeros(w)]).concat(list((x) => x.w === w && x.id !== c.a))); }
    if (s === 'x' || s === 'z') return pick(lit(["'0'", "'1'"]).concat(list((x) => x.w === 1)));
    return pick(list((x) => x.w === 1));
  }

  /** A saved work as this version can read it: a card or a word that is not known is left out, a number comes into its range. A whole work stays as it is. */
  function tidy(level, work) {
    const start = clone(level.start), src = work && typeof work === 'object' && !Array.isArray(work) ? work : start, out = {};
    const list = (id) => (Array.isArray(src[id]) ? src[id].filter((c) => c && typeof c === 'object') : clone(start[id]));
    const one = (v, of, or) => (of.includes(v) ? v : or), whole = (v, min, max) => (Number.isInteger(v) ? Math.max(min, Math.min(max, v)) : min);
    if (level.task === 'states') {
      ['A', 'B'].forEach((id) => { out[id] = list(id).slice(0, blockOf(level, id).max); if (!out[id].length) out[id] = clone(start[id]); });
      const n = { A: out.A.length, B: out.B.length };
      ['A', 'B'].forEach((id) => {
        const o = other(id), cond = (c) => (['always', 'near', 'away'].includes(c) || (/^[AB]\d$/.test(c) && c[0] === o && +c[1] < n[o]) ? c : null), to = (t) => (Number.isInteger(t) && t >= 0 && t < n[id] ? t : null);
        out[id] = out[id].map((s) => ({ f: 'state', v: whole(s.v, 0, 3), c1: cond(s.c1), t1: to(s.t1), c2: cond(s.c2), t2: to(s.t2) }));
      });
      return out;
    }
    if (level.task === 'bench') {
      const forms = blockOf(level, 'acts').add;
      out.acts = list('acts').filter((a) => forms.includes(a.f)).slice(0, blockOf(level, 'acts').max).map((a) => (FORMS[a.f].length ? { f: a.f, n: whole(a.n, 1, 20) } : { f: a.f }));
      out.laws = list('laws').filter((l) => ON[l.on] && MUST[l.must]).slice(0, blockOf(level, 'laws').max).map((l) => ({ f: 'law', on: l.on, must: l.must }));
      return out;
    }
    const old = list('port');
    out.port = start.port.map((p, i) => {
      const q = old[i] || p;
      if (level.task === 'books') { const nets = NETS.filter((x) => x.w === PINS[i].w).map((x) => x.id); return { f: 'port', u1: one(q.u1, nets, null), u2: one(q.u2, nets, null) }; }
      const r = { f: 'port', n: i ? p.n : typeof q.n === 'string' && q.n ? q.n : null, m: one(q.m, ['in', 'out', 'buffer'], p.m), w: one(q.w, [1, 2, 4, 8], p.w) };
      level.boards.forEach((b, k) => { r['b' + (k + 1)] = one(q['b' + (k + 1)], b.pins.map((x) => x.n), null); });
      return r;
    });
    const sigs = signals(level, out), b = blockOf(level, 'body');
    const name = (v) => sigs.some((x) => x.id === v), word = (v) => name(v) || /^('[01]'|"[01]{2,}")$/.test(v);
    out.body = list('body').filter((c) => b.add.includes(c.f) && (c.f === 'log' || name(c.y)) && readsOf(c).every((s) => word(c[s])) && (c.f !== 'gate' || OPS[c.op]) && (c.f !== 'when' || ['=', '/='].includes(c.c)))
      .slice(0, b.max).map((c) => { const r = { f: c.f }; FORMS[c.f].forEach((s) => { r[s] = c[s]; }); return r; });
    return out;
  }

  /** What a new card says before the player exchanges its words: it writes the first signal nobody writes yet. */
  function fresh(level, work, f) {
    if (f === 'state') return { f, v: 0, c1: null, t1: null, c2: null, t2: null };
    if (f === 'law') return { f, on: 'rst', must: 'zero' };
    if (level.task === 'bench') return FORMS[f].length ? { f, n: 1 } : { f };
    if (f === 'log') return { f, we: 'alm' };
    const sigs = signals(level, work), used = work.body.map(target), free = sigs.filter((s) => s.w === 1 && s.m !== 'in' && s.m !== 'sig').concat(sigs.filter((s) => s.m === 'sig')).find((s) => !used.includes(s.id));
    const y = free ? free.id : 'S1', one = level.task === 'books' ? 'alm' : 'rst';
    if (f === 'when') return { f, y, x: "'1'", a: one, c: '=', b: "'1'", z: "'0'" };
    if (f === 'gate') return { f, y, a: one, op: 'and', b: level.task === 'books' ? 'who' : 'S1' };
    return { f, y, d: level.task === 'books' ? 'alm' : 'S1' };
  }
  /** A state moves or goes: every arrow and every condition that names it follows. at(i) → its new number or null. */
  function renumber(work, id, at) {
    const o = other(id);
    work[id].forEach((s) => ['t1', 't2'].forEach((t) => { if (s[t] != null) s[t] = at(s[t]); }));
    work[o].forEach((s) => ['c1', 'c2'].forEach((c) => { if (s[c] && s[c][0] === id) { const n = at(+s[c].slice(1)); s[c] = n == null ? null : letter(id, n); } }));
  }
  /**
   * One change by tap: { do: 'set', block, row, slot, v }, { do: 'add', block, f, after }, { do: 'cut', block, row }, { do: 'move', block, row, by }.
   * → { work, at: { block, row } | null }: the new work (the old one stays as it is) and the card that is chosen now.
   */
  function edit(level, old, op) {
    const work = clone(old), list = work[op.block], b = blockOf(level, op.block);
    if (op.do === 'set') {
      const c = list[op.row], s = op.slot;
      c[s] = op.v;
      if (c.f === 'when' && s === 'a') { const sigs = signals(level, work), w = sigOf(sigs, c.a).w; if (sigOf(sigs, c.b).w !== w || c.b === c.a) c.b = zeros(w); }
      if (c.f === 'state' && /^c/.test(s)) { const t = 't' + s[1]; if (op.v == null) c[t] = null; else if (c[t] == null) c[t] = (op.row + 1) % list.length; }
      if (c.f === 'state' && /^t/.test(s) && op.v == null) c['c' + s[1]] = null;
      if (op.block === 'port' && /^[bu]\d/.test(s)) list.forEach((r, i) => { if (i !== op.row && r[s] === op.v && level.task === 'socket') r[s] = null; });   // a pin holds one wire
      return { work, at: { block: op.block, row: op.row } };
    }
    if (op.do === 'add') {
      if (!b.add || !b.add.includes(op.f) || list.length >= b.max) return { work, at: null };
      const row = op.after == null ? list.length : op.after + 1;
      list.splice(row, 0, fresh(level, work, op.f));
      if (op.f === 'state') { renumber(work, op.block, (i) => (i >= row ? i + 1 : i)); }
      return { work, at: { block: op.block, row } };
    }
    if (op.do === 'cut') {
      if (!b.add || (op.block === 'A' || op.block === 'B') && list.length === 1) return { work, at: { block: op.block, row: op.row } };
      list.splice(op.row, 1);
      if (b.add[0] === 'state') renumber(work, op.block, (i) => (i === op.row ? null : i > op.row ? i - 1 : i));
      return { work, at: list.length ? { block: op.block, row: Math.min(op.row, list.length - 1) } : null };
    }
    const to = op.row + op.by;
    if (!b.add || to < 0 || to >= list.length) return { work, at: { block: op.block, row: op.row } };
    const c = list[op.row]; list[op.row] = list[to]; list[to] = c;
    if (b.add[0] === 'state') renumber(work, op.block, (i) => (i === op.row ? to : i === to ? op.row : i));
    return { work, at: { block: op.block, row: to } };
  }

  // ------------------------------------------------------------------ the text: VHDL-93, and back
  const same = (a, b) => (/^['"]/.test(a) ? a === b : a.toLowerCase() === b.toLowerCase());
  function tokens(text) {
    const out = [];
    String(text).split(/\r?\n/).forEach((l, i) => {
      const s = l.replace(/[！-～]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xFEE0)).replace(/[‘’]/g, "'").replace(/[“”]/g, '"');   // full-width marks are read, too
      (s.match(/--.*|'[^']'|x?"[^"]*"|[\p{L}_][\p{L}\p{N}_]*|\d+|<=|=>|:=|\/=|\S/giu) || []).forEach((t) => { if (!/^--/.test(t)) out.push({ t, line: i + 1 }); });
    });
    return out;
  }
  function reader(text) {
    const list = tokens(text), lines = String(text).split('\n').length;
    let i = 0;
    const R = {
      peek: (n) => (list[i + (n || 0)] ? list[i + (n || 0)].t : null),
      is: (w, n) => R.peek(n) != null && same(R.peek(n), w),
      stop(key, vars) { throw { line: list[i] ? list[i].line : lines, message: T('read.' + key, vars) }; },   // eslint-disable-line no-throw-literal
      take(want) { const t = R.peek(); if (t == null) R.stop('end', { want }); i++; return t; },
      want(...ws) { ws.forEach((w) => { if (R.peek() == null) R.stop('end', { want: w }); if (!R.is(w)) R.stop('want', { want: w, got: R.peek() }); i++; }); },
      fixed(piece) { tokens(piece).forEach((w) => { if (R.peek() == null) R.stop('end', { want: w.t }); if (!R.is(w.t)) R.stop('fixed', { want: w.t }); i++; }); },
      oneOf(map, want) { const t = R.peek(); if (t == null) R.stop('end', { want }); const k = Object.keys(map).find((x) => same(x, t)); if (k == null) R.stop('want', { want, got: t }); i++; return map[k]; },
      count(min, max) { const t = R.peek(); if (t == null || !/^\d+$/.test(t)) R.stop(t == null ? 'end' : 'want', { want: min + '–' + max, got: t }); if (+t < min || +t > max) R.stop('range', { a: min, b: max }); i++; return +t; },
    };
    return R;
  }
  const typeOf = (w) => (w === 1 ? 'std_logic' : 'std_logic_vector(' + (w - 1) + ' downto 0)');
  const HEAD = 'library ieee;\nuse ieee.std_logic_1164.all;\n\n';
  const pad = (s, n) => s + ' '.repeat(Math.max(0, n - s.length));

  /** The statements between begin and end. */
  const BODY = {
    print: (level, work) => { const sigs = signals(level, work); return work.body.map((c) => '  ' + line(words(sigs, c)) + '\n').join(''); },
    read(R, level, work) {
      const sigs = signals(level, work), b = blockOf(level, 'body');
      work.body = [];
      const ref = (literal) => {
        const t = R.peek();
        if (t == null) R.stop('end', { want: 'S1' });
        if (/^['"]/.test(t)) { if (!literal || !/^('[01]'|"[01]{2,}")$/.test(t)) R.stop('word', { got: t }); R.take(); return t; }
        if (!/^[\p{L}_]/u.test(t)) R.stop('word', { got: t });
        const s = sigs.find((x) => same(x.name, t));
        if (!s) R.stop('name', { got: t });
        R.take(); return s.id;
      };
      const only = (f) => { if (!b.add.includes(f)) R.stop('stmt'); };
      while (R.peek() != null && !R.is('end')) {
        if (work.body.length >= b.max) R.stop('many', { n: b.max });
        const y = ref(false); R.want('<=');
        if (y === 'mine' && R.is('MINE') && R.is('(', 1)) {
          only('log'); R.fixed('MINE(7 downto 0) & EV when rising_edge(CLK) and'); const we = ref(false); R.want('=', "'1'", ';');
          work.body.push({ f: 'log', we }); continue;
        }
        const a = ref(true);
        if (R.is('when') && R.is('rising_edge', 1)) { only('reg'); R.fixed('when rising_edge(CLK);'); work.body.push({ f: 'reg', y, d: a }); }
        else if (R.is('when')) {
          R.take(); const l = ref(true), c = R.oneOf({ '=': '=', '/=': '/=' }, '='), r = ref(true); R.want('else'); const z = ref(true); R.want(';');
          work.body.push({ f: 'when', y, x: a, a: l, c, b: r, z });
        } else if (OPS[String(R.peek()).toLowerCase()]) { const op = R.take().toLowerCase(), r = ref(true); R.want(';'); work.body.push({ f: 'gate', y, a, op, b: r }); }
        else R.stop('stmt');
      }
    },
  };

  const PORTS = {   // vhdl-1: the four pins
    print: (level, work) => signals(level, work).slice(0, 4).map((s, i) => '    ' + pad(s.name, 4) + ' : ' + pad(s.m, 3) + ' ' + typeOf(s.w) + (i < 3 ? ';' : '') + '\n').join(''),
    read(R, level, work) {
      work.port = [null, 'CODE', 'KEY', 'GO'].map((name, i) => {
        let n = name;
        if (name) R.want(name); else { n = R.take('RST'); if (!/^[\p{L}_]/u.test(n)) R.stop('word', { got: n }); if (same(n, 'UNNAMED')) n = null; }
        R.want(':');
        const m = R.oneOf({ in: 'in', out: 'out', buffer: 'buffer' }, 'in');
        let w = 1;
        if (R.is('std_logic_vector')) { R.take(); R.want('('); if (!['1', '3', '7'].includes(R.peek())) R.stop('want', { want: '1 / 3 / 7', got: String(R.peek()) }); w = +R.take() + 1; R.want('downto', '0', ')'); } else R.want('std_logic');
        if (i < 3) R.want(';');
        const p = { f: 'port', n, m, w };
        level.boards.forEach((b, k) => { p['b' + (k + 1)] = null; });
        return p;
      });
    },
  };
  const boardHead = (b) => '\n-- ' + b.name + '的板子\n' + HEAD + 'entity ' + b.id + ' is\n  port (\n'
    + b.pins.map((p, i) => '    ' + pad(p.n, 4) + ' : ' + pad(p.io, 3) + ' ' + pad(typeOf(p.w) + (i < b.pins.length - 1 ? ';' : ''), 30) + '-- ' + (p.t ? p.t + '，' : '') + p.what + '\n').join('')
    + '  );\nend ' + b.id + ';\n\narchitecture BOARD of ' + b.id + ' is\nbegin\n  U1 : entity work.NOSYNC port map (\n';
  const plug = (k) => ({   // vhdl-1: one board's port map
    print: (level, work) => signals(level, work).slice(0, 4).map((s, i) => '    ' + pad(s.name, 4) + ' => ' + (work.port[i]['b' + k] || 'open') + (i < 3 ? ',' : '') + '\n').join(''),
    read(R, level, work) {
      const pins = { open: null }; level.boards[k - 1].pins.forEach((p) => { pins[p.n] = p.n; });
      signals(level, work).slice(0, 4).forEach((s, i) => { R.want(s.name, '=>'); work.port[i]['b' + k] = R.oneOf(pins, level.boards[k - 1].pins[0].n); if (i < 3) R.want(','); });
    },
  });
  const TYPES = {   // vhdl-2: how many states
    print: (level, work) => ['A', 'B'].map((id) => '  type STATE_' + id + ' is (' + work[id].map((s, i) => letter(id, i)).join(', ') + ');\n').join(''),
    read(R, level, work) {
      ['A', 'B'].forEach((id) => {
        R.want('type', 'STATE_' + id, 'is', '(');
        work[id] = [];
        do { if (work[id].length >= blockOf(level, id).max) R.stop('many', { n: blockOf(level, id).max }); if (work[id].length) R.take(); R.want(letter(id, work[id].length)); work[id].push(fresh(level, work, 'state')); } while (R.is(','));
        R.want(')', ';');
      });
    },
  };
  const arms = (id) => ({   // vhdl-2: where each state goes
    print: (level, work) => work[id].map((s, i) => {
      const cond = (c) => (c === 'always' ? 'true' : c === 'near' ? "NEAR = '1'" : c === 'away' ? "NEAR = '0'" : c[0] + ' = ' + c), to = (t) => (t == null ? 'null; ' : id + ' <= ' + letter(id, t) + '; ');
      const l = [[s.c1, s.t1], [s.c2, s.t2]].filter((r) => r[0] != null);
      const go = !l.length ? 'null;' : l.length === 1 && l[0][0] === 'always' && l[0][1] != null ? to(l[0][1]).trim() : 'if ' + l.map((r) => cond(r[0]) + ' then ' + to(r[1])).join('elsif ') + 'end if;';
      return '        when ' + letter(id, i) + ' => ' + go + '\n';
    }).join(''),
    read(R, level, work) {
      const o = other(id);
      const state = (m) => { const t = R.peek(), k = t && new RegExp('^' + m + '\\d+$', 'i').test(t) ? +t.slice(1) : -1; if (k < 0 || k >= work[m].length) R.stop(t == null ? 'end' : 'name', { want: letter(m, 0), got: t }); R.take(); return k; };
      const to = () => { if (R.is('null')) { R.want('null', ';'); return null; } R.want(id, '<='); const k = state(id); R.want(';'); return k; };
      const cond = () => { if (R.is('true')) { R.take(); return 'always'; } if (R.is('NEAR')) { R.want('NEAR', '='); return R.oneOf({ "'1'": 'near', "'0'": 'away' }, "'1'"); } R.want(o, '='); return letter(o, state(o)); };
      work[id].forEach((s, i) => {
        R.want('when', letter(id, i), '=>');
        if (R.is('null')) { R.want('null', ';'); return; }
        if (!R.is('if')) { s.c1 = 'always'; s.t1 = to(); return; }
        R.take(); s.c1 = cond(); R.want('then'); s.t1 = to();
        if (R.is('elsif')) { R.take(); s.c2 = cond(); R.want('then'); s.t2 = to(); }
        R.want('end', 'if', ';');
      });
    },
  });
  const levels = (id) => ({   // vhdl-2: what each state draws
    print: (level, work) => '  with ' + id + ' select P' + id + ' <= ' + work[id].map((s, i) => s.v + ' when ' + letter(id, i)).join(', ') + ';\n',
    read(R, level, work) { R.want('with', id, 'select', 'P' + id, '<='); work[id].forEach((s, i) => { if (i) R.want(','); s.v = R.count(0, 3); R.want('when', letter(id, i)); }); R.want(';'); },
  });
  const machine = (id) => ['  MACHINE_' + id + ' : process (CLK)\n  begin\n    if rising_edge(CLK) then\n      case ' + id + ' is\n', arms(id), '      end case;\n    end if;\n  end process;\n\n'];
  const ACTS = {
    print: (level, work) => work.acts.map((a) => '      ' + callOf(a) + '\n').join(''),
    read(R, level, work) {
      const b = blockOf(level, 'acts');
      work.acts = [];
      while (R.peek() != null && !R.is('end')) {
        if (work.acts.length >= b.max) R.stop('many', { n: b.max });
        const f = b.add.find((x) => R.is(x));
        if (!f) R.stop('word', { got: R.peek() });
        R.take();
        if (FORMS[f].length) { R.want('('); const n = R.count(1, 20); R.want(')', ';'); work.acts.push({ f, n }); } else { R.want(';'); work.acts.push({ f }); }
      }
    },
  };
  const LAWS = {
    print: (level, work) => work.laws.map((l, i) => '      ' + lawOf(l) + '\n        report "beat " & integer\'image(BEATS + 1) & ": rule ' + (i + 1) + '" severity error;   -- ' + lawSay(l) + '\n').join(''),
    read(R, level, work) {
      const b = blockOf(level, 'laws'), match = (table, stopAt) => {
        const got = []; let depth = 0, k = 0;
        while (R.peek(k) != null && !(depth === 0 && stopAt(R.peek(k)))) { if (R.is('(', k)) depth++; if (R.is(')', k)) depth--; got.push(R.peek(k)); k++; }
        const key = Object.keys(table).find((x) => { const w = tokens(table[x]); return w.length === got.length && w.every((t, i) => same(t.t, got[i])); });
        if (!key) R.stop('want', { want: table[Object.keys(table)[0]], got: got.join(' ') });
        got.forEach(() => R.take()); return key;
      };
      work.laws = [];
      while (R.is('assert')) {
        if (work.laws.length >= b.max) R.stop('many', { n: b.max });
        R.want('assert', 'not', '(');
        const on = match(ON_V, (t) => t === ')'); R.want(')', 'or');
        const must = match(MUST_V, (t) => same(t, 'report'));
        R.fixed('report "beat " & integer\'image(BEATS + 1) &'); if (!/^"/.test(String(R.peek()))) R.stop('want', { want: '": rule 1"', got: String(R.peek()) }); R.take(); R.fixed('severity error;');
        work.laws.push({ f: 'law', on, must });
      }
    },
  };
  const wire = (u) => ({
    print: (level, work) => PINS.map((p, i) => '    ' + pad(p.name, 5) + ' => ' + (work.port[i][u] || 'open') + (i < 2 ? ',' : '') + '\n').join(''),
    read(R, level, work) {
      if (!work.port) work.port = PINS.map(() => ({ f: 'port', u1: null, u2: null }));
      PINS.forEach((p, i) => { const nets = { open: null }; NETS.filter((n) => n.w === p.w).forEach((n) => { nets[n.id] = n.id; }); R.want(p.name, '=>'); work.port[i][u] = R.oneOf(nets, Object.keys(nets)[1]); if (i < 2) R.want(','); });
    },
  });

  const DOC = {
    socket: (level) => [HEAD + 'entity NOSYNC is                     -- 防同步板：对外的插口\n  port (\n', PORTS, '  );\nend NOSYNC;\n\narchitecture INSIDE of NOSYNC is     -- 里面怎么做\n  signal S1, S2, S3 : std_logic;\nbegin\n', BODY, 'end INSIDE;\n']
      .concat(...level.boards.map((b, k) => [boardHead(b), plug(k + 1), '  );\nend BOARD;\n'])),
    states: () => [HEAD + 'entity LAMP is\n  port (\n    CLK   : in  std_logic;\n    NEAR  : in  std_logic;               -- 巡逻机：1 在，0 不在\n    POWER : out integer range 0 to 6     -- 电网看到的耗电\n  );\nend LAMP;\n\narchitecture TWO_MACHINES of LAMP is\n',
      TYPES, '  signal A : STATE_A := A0;\n  signal B : STATE_B := B0;\n  signal PA, PB : integer range 0 to 3;\nbegin\n'].concat(machine('A'), machine('B'), [levels('A'), levels('B'), '  POWER <= PA + PB;\nend TWO_MACHINES;\n']),
    bench: (level) => [HEAD + 'entity BENCH is                      -- 测试台：没有脚，自己就是全部\nend BENCH;\n\narchitecture TEST of BENCH is\n'
      + '  constant KEY : std_logic_vector(7 downto 0) := x"A5";   -- 好暗号\n  signal CLK, RST, DOOR : std_logic := \'0\';\n  signal LINK : std_logic := \'1\';\n  signal CODE : std_logic_vector(7 downto 0) := x"00";\n  signal CNT  : integer range 0 to 15;\n  signal BEATS : integer := 0;\n'
      + '  signal R1 : std_logic := \'0\';                             -- 前一拍的 RST、LINK、CODE、CNT\n  signal L1 : std_logic := \'1\';\n  signal C1 : std_logic_vector(7 downto 0) := x"00";\n  signal N1 : integer range 0 to 15 := 0;\nbegin\n'
      + '  DUT : entity work.KEEPER port map (CLK => CLK, RST => RST, LINK => LINK, CODE => CODE, CNT => CNT, DOOR => DOOR);\n\n'
      + '  STIMULUS : process\n    variable X : std_logic_vector(7 downto 0) := x"' + level.seed.toString(16).toUpperCase().padStart(2, '0') + '";\n'
      + '    procedure BEAT(N : positive; T : time) is                -- N 拍，每拍长 T\n    begin\n      for I in 1 to N loop\n        CLK <= \'0\'; wait for T - 2 ns;\n        CLK <= \'1\'; wait for 2 ns;\n      end loop;\n    end BEAT;\n'
      + '    procedure OUTAGE(N : positive) is begin LINK <= \'0\'; BEAT(N, 10 ns); end OUTAGE;\n    procedure ONLINE(N : positive) is begin LINK <= \'1\'; BEAT(N, 10 ns); end ONLINE;\n    procedure JITTER(N : positive) is begin BEAT(N, 6 ns); end JITTER;\n'
      + '    procedure GLITCH is begin RST <= \'1\'; BEAT(1, 10 ns); RST <= \'0\'; end GLITCH;\n    procedure GOODCODE is begin CODE <= KEY; BEAT(1, 10 ns); CODE <= x"00"; end GOODCODE;\n'
      + '    procedure BADCODE is                                     -- 移位寄存器加反馈：255 个数，不重样\n    begin\n      loop\n        X := X(6 downto 0) & (X(7) xor X(5) xor X(4) xor X(3));\n        exit when X /= KEY;\n      end loop;\n      CODE <= X; BEAT(1, 10 ns); CODE <= x"00";\n    end BADCODE;\n'
      + '  begin\n    while BEATS < 10000 loop\n', ACTS, '    end loop;\n    wait;\n  end process;\n\n  RULES : process (CLK)\n  begin\n    if rising_edge(CLK) then\n', LAWS,
      '      R1 <= RST; L1 <= LINK; C1 <= CODE; N1 <= CNT;\n      BEATS <= BEATS + 1;\n    end if;\n  end process;\nend TEST;\n'],
    books: () => [HEAD + 'entity CHANNEL is                    -- 一边的账房\n  port (\n    CLK, ALM, WHO, K1, K2 : in std_logic;                   -- 时钟、告警、身份、两把钥匙\n    EV    : in     std_logic_vector(3 downto 0);            -- 要记的那件事\n    OTHER : in     std_logic_vector(11 downto 0);           -- 对方的账，三页\n'
      + '    MINE  : buffer std_logic_vector(11 downto 0) := (others => \'0\');   -- 自己的账\n    RED   : buffer std_logic := \'0\'                          -- 红灯\n  );\nend CHANNEL;\n\narchitecture INSIDE of CHANNEL is\n  signal S1, S2, S3, S4 : std_logic := \'0\';\nbegin\n', BODY,
      'end INSIDE;\n\n' + HEAD + 'entity LEDGER is\n  port (\n    CLK, ALM, WHO, K1, K2 : in std_logic;\n    EV : in std_logic_vector(3 downto 0);\n    RED1, RED2 : buffer std_logic\n  );\nend LEDGER;\n\narchitecture TWO_BOOKS of LEDGER is\n  signal BOOK1, BOOK2 : std_logic_vector(11 downto 0);\nbegin\n'
      + '  ONE : entity work.CHANNEL port map (\n    CLK => CLK, ALM => ALM, WHO => WHO, K1 => K1, K2 => K2, EV => EV,\n', wire('u1'), '  );\n  TWO : entity work.CHANNEL port map (\n    CLK => CLK, ALM => ALM, WHO => WHO, K1 => K1, K2 => K2, EV => EV,\n', wire('u2'), '  );\nend TWO_BOOKS;\n'],
  };
  const text = (level, work) => DOC[level.task](level).map((p) => (typeof p === 'string' ? p : p.print(level, work))).join('');
  function parse(level, typed) {
    const work = {};
    try {
      const R = reader(typed);
      DOC[level.task](level).forEach((p) => { if (typeof p === 'string') R.fixed(p); else p.read(R, level, work); });
      if (R.peek() != null) R.stop('more', { got: R.peek() });
      const sorted = {}; BLOCKS[level.task].forEach((b) => { sorted[b.id] = work[b.id]; });
      return { work: sorted, errors: [] };
    } catch (e) {
      if (e instanceof Error) throw e;
      return { work: null, errors: [e] };
    }
  }

  // ------------------------------------------------------------------ the verdicts: { passed, stars, message, at, metrics, rows }
  // at = { block, row, slot } of the card that is wrong, or { row, beat } of the picture that shows what went wrong
  const verdict = (level, metrics, rows, message) => {
    return { passed: true, stars: SPICE.Stars.count(level, true, metrics, level.par), message, at: null, metrics, rows };
  };
  const refuse = (rows, message, at) => ({ passed: false, stars: 0, message, at: at || null, metrics: null, rows });

  const RESERVED = /^(abs|access|after|alias|all|and|architecture|array|assert|attribute|begin|block|body|buffer|bus|case|component|configuration|constant|disconnect|downto|else|elsif|end|entity|exit|file|for|function|generate|generic|group|guarded|if|impure|in|inertial|inout|is|label|library|linkage|literal|loop|map|mod|nand|new|next|nor|not|null|of|on|open|or|others|out|package|port|postponed|procedure|process|pure|range|record|register|reject|rem|report|return|rol|ror|select|severity|signal|shared|sla|sll|sra|srl|subtype|then|to|transport|type|unaffected|units|until|use|variable|wait|when|while|with|xnor|xor|std_logic|std_logic_vector|code|key|go|s1|s2|s3)$/i;
  const LEGAL = (n) => /^[A-Za-z]\w*$/.test(n) && !/__|_$/.test(n) && !RESERVED.test(n);
  /** vhdl-1. A board knows three things: is the reset pressed, what is heard, what is its own code. */
  const lampOf = (x, level) => {
    const match = x.code === x.key, rule = level && level.lamp;
    const on = rule === 'badge' ? x.rst || match : x.rst || !x.code || match;
    return !!on !== (rule === 'warn') ? '1' : '0';
  };
  function socketFault(level, work) {
    const sigs = signals(level, work), port = work.port, at = (row, s) => ({ block: 'port', row, slot: s });
    if (!port[0].n) return { message: T('err.noName'), at: at(0, 'n') };
    if (!LEGAL(port[0].n)) return { message: T('err.badName', { n: port[0].n }), at: at(0, 'n') };
    for (let b = 0; b < level.boards.length; b++) {
      const s = 'b' + (b + 1), B = level.boards[b], used = {};
      for (let i = 0; i < 4; i++) {
        const p = pinOf(level, b, port[i][s]), v = { board: B.name, port: sigs[i].name, w: port[i].w, pin: showPin(p), pw: p && p.w };
        if (!p) return { message: T('err.pin0', v), at: at(i, s) };
        if (used[p.n]) return { message: T('err.pinTwice', v), at: at(i, s) };
        used[p.n] = 1;
        if (p.io === 'out' && port[i].m === 'in') return { message: T('err.pinLamp', v), at: at(i, 'm') };
        if (p.io === 'in' && port[i].m !== 'in') return { message: T('err.pinSwitch', v), at: at(i, 'm') };
        if (p.w !== port[i].w) return { message: T('err.pinWide', v), at: at(i, 'w') };
      }
    }
    return checkBody(sigs, work.body);
  }
  /** → (board, x) → what its lamp shows */
  function socketRun(level, work) {
    const sigs = signals(level, work), P = compile(sigs, work.body), v = sigs.map((s) => 'U'.repeat(s.w));
    const wires = level.boards.map((B, b) => work.port.map((p) => pinOf(level, b, p['b' + (b + 1)])));
    return (b, x) => {
      let lamp = 0;
      wires[b].forEach((p, i) => { if (p.io === 'in') v[i] = bits(x[p.r], p.w); else lamp = i; });
      P.settle(v);
      return { lamp: v[lamp], v };
    };
  }
  const socketRows = (level) => level.tests.map((t) => { const x = { rst: t.rst, code: t.code, key: level.boards[t.board].key }; return Object.assign({ board: t.board, want: lampOf(x, level), got: null, ok: null }, x); });
  const socketSay = (level, b, x) => level.boards[b].pins.filter((p) => p.io === 'in').map((p) => (p.t || p.n) + ' = ' + x[p.r]).join('，');
  function judgeSocket(level, work) {
    const rows = socketRows(level), e = socketFault(level, work);
    if (e) return refuse(rows, e.message, e.at);
    const run = socketRun(level, work);
    let first = null;
    const lampName = (b) => { const p = level.boards[b].pins.find((q) => q.r === 'go'); return p.t || p.n; };
    rows.forEach((r, i) => { r.got = run(r.board, r).lamp; r.ok = r.got === r.want; if (!r.ok && !first) first = { message: T('run.socket', { board: level.boards[r.board].name, k: 1 + rows.slice(0, i).filter((q) => q.board === r.board).length, ins: socketSay(level, r.board, r), lamp: lampName(r.board), want: r.want, got: r.got }), at: { row: i } }; });
    let n = 0; const more = { more: true, ok: null, want: null, got: null };
    rows.push(more);
    if (!first) {
      for (let b = 0; b < level.boards.length && !first; b++) for (let k = 0; k < 512 && !first; k++) {
        const x = { rst: k >> 8, code: (k >> 4) & 15, key: k & 15 }, got = run(b, x).lamp, want = lampOf(x, level);
        n++;
        if (got !== want) { Object.assign(more, x, { board: b, want, got }); first = { message: T('run.socketMore', { board: level.boards[b].name, ins: socketSay(level, b, x), lamp: lampName(b), want, got }), at: { row: rows.length - 1 } }; }
      }
      more.ok = !first;
    }
    if (first) return refuse(rows, first.message, first.at);
    return verdict(level, { size: work.body.length, speed: hardware(signals(level, work), work.body).delay }, rows, T('run.socketOk', { n }));
  }

  function statesFault(work) {
    for (const id of ['A', 'B']) for (let i = 0; i < work[id].length; i++) for (const k of ['1', '2']) {
      const s = work[id][i];
      if ((s['c' + k] == null) !== (s['t' + k] == null)) return { message: T('err.half', { s: letter(id, i) }), at: { block: id, row: i, slot: (s['c' + k] == null ? 'c' : 't') + k } };
    }
    return null;
  }
  function wantTrack(near, spec = WANT) { let w = spec.start; return near.split('').map((n) => { const p = spec.power(w); w = spec.next(w, +n); return p; }); }
  const statesRows = (level) => level.tests.map((t) => ({ name: t.name, near: t.near, want: wantTrack(t.near, patrolOf(level)), got: null, ok: null }));
  function judgeStates(level, work) {
    const rows = statesRows(level), e = statesFault(work);
    if (e) return refuse(rows, e.message, e.at);
    let first = null;
    const more = { name: T('run.statesMore'), more: true, near: null, want: null, got: null, ok: null };
    const look = (r, i) => {
      r.got = track(work, r.near, patrolOf(level)).got;
      const k = r.want.findIndex((w, j) => w !== r.got[j]);
      r.ok = k < 0;
      if (k >= 0 && !first) first = { message: T('run.states', { name: r.name, k: k + 1, near: T('run.near' + r.near[k]), want: r.want[k], got: r.got[k] }), at: { row: i, beat: k } };
    };
    rows.forEach(look);
    rows.push(more);
    if (!first) { const path = everyPatrol(work, patrolOf(level)); if (path) { more.near = path; more.want = wantTrack(path, patrolOf(level)); look(more, rows.length - 1); } else more.ok = true; }
    if (first) return refuse(rows, first.message, first.at);
    return verdict(level, { size: work.A.length + work.B.length, speed: work.A.concat(work.B).reduce((n, s) => n + arrows(s).length, 0) }, rows, T('run.statesOk'));
  }

  const benchRows = () => BOARDS.map((b) => ({ n: b.n, mark: null, beat: null, law: null, ok: null }));
  function judgeBench(level, work) {
    const rows = benchRows();
    if (!work.acts.length) return refuse(rows, T('err.noActs'), { block: 'acts', row: null, slot: null });
    if (!work.laws.length) return refuse(rows, T('err.noLaws'), { block: 'laws', row: null, slot: null });
    const st = stimuli(level, work.acts);
    boardsOf(level).forEach((b, i) => {
      const f = inspect(b, st, work.laws), r = rows[i];
      r.mark = b.bad ? (f ? 'caught' : 'slipped') : f ? 'wronged' : 'ok';
      r.beat = f ? f.beat : null; r.law = f ? f.law : null; r.cnt = f ? f.cnt : null; r.ok = r.mark === 'caught' || r.mark === 'ok';
    });
    const w = rows.reduce((k, r, i) => (r.mark === 'wronged' && (k < 0 || r.beat < rows[k].beat) ? i : k), -1), slipped = rows.filter((r) => r.mark === 'slipped');
    if (w >= 0) {
      const r = rows[w], l = work.laws[r.law];
      return refuse(rows, l.on === 'off' && l.must === 'up' && r.cnt >= TOP ? T('run.wrongedTop', { n: r.n, k: r.beat }) : T('run.wronged', { n: r.n, k: r.beat, law: lawSay(l) }), { row: w, beat: r.beat });
    }
    if (slipped.length) {
      const late = slipped[0].n === 5 && st.drawn < 254 && !st.C.some((c, k) => c === EVIL && st.R[k + 1]) && st.C.some((c, k) => c && c !== GOOD && st.R[k + 1]);
      const say = level.batch ? T('run.slipBatch', { n: slipped[0].n }) : late ? T('run.late5', { n: st.drawn }) : T('run.slip' + slipped[0].n);
      return refuse(rows, say + (slipped.length > 1 ? T('run.more', { n: slipped[1].n }) : ''), { row: rows.indexOf(slipped[0]), beat: null });
    }
    const a = rows[2].beat, b = rows[4].beat;
    return verdict(level, { size: work.acts.length + work.laws.length, speed: Math.max(a, b) }, rows, T('run.benchOk', { a, b }));
  }

  const booksRows = (level) => level.tests.map((t) => ({ name: t.name, note: t.note, ok: null, late: 0 }));
  /** 'a3 w7 .5 k1 k2 kk --' and hits '1:0^5' (side, page, changed bits) or '1:back' before a beat → the beats of a day */
  function script(s) {
    const out = []; let hit = null;
    s.trim().split(/\s+/).forEach((w) => {
      let m = w.match(/^([12]):(?:([0-2])\^(\d+)|back)$/);
      if (m) { hit = m[2] == null ? { side: +m[1], back: true } : { side: +m[1], page: +m[2], xor: +m[3] }; return; }
      const e = { ev: 0, alm: 0, who: 0, k1: 0, k2: 0 };
      if ((m = w.match(/^([awb.])(\d+)$/))) { e.ev = +m[2]; e.alm = m[1] === 'a' || m[1] === 'b' ? 1 : 0; e.who = m[1] === 'w' || m[1] === 'b' ? 1 : 0; } else if (w === 'k1' || w === 'kk') e.k1 = 1;
      if (w === 'k2' || w === 'kk') e.k2 = 1;
      if (hit) { e.hit = hit; hit = null; }
      out.push(e);
    });
    return out;
  }
  function booksFault(level, work) {
    for (const u of ['u1', 'u2']) for (let i = 0; i < 3; i++) if (!work.port[i][u]) return { message: T('err.pin0', { board: T(u === 'u1' ? 'head.one' : 'head.two'), port: PINS[i].name }), at: { block: 'port', row: i, slot: u } };
    for (const i of [1, 2]) if (work.port[i].u1 === work.port[i].u2) return { message: T('err.clash', { net: work.port[i].u1 }), at: { block: 'port', row: i, slot: 'u2' } };
    return checkBody(signals(level, work), work.body);
  }
  /** Every beat of an ordinary day, either side, every page, every other value: then three more events push the page out, then the keys. */
  function everyHit(level, work) {
    const plain = 'a9 w4 .7 b2 k1 w12 a5', after = level.record ? 'a1 w14 .3 a6 a8 k1 k2 kk .0 w3' : 'a1 w14 .3 a6 b8 k1 k2 kk .0 w3', first = script(plain), last = script(after), P = compile(signals(level, work), work.body);
    let n = 0, late = 0;
    for (let k = 1; k <= first.length; k++) for (let side = 1; side <= 2; side++) for (let page = 0; page < 3; page++) for (let xor = 1; xor < 16; xor++) {
      const d = day(level, work, first.slice(0, k).concat(Object.assign({}, last[0], { hit: { side, page, xor } }), last.slice(1)), P);
      n++; late = Math.max(late, d.late);
      if (!d.ok) return { n, late, bad: d.bad, day: d, script: plain.split(' ').slice(0, k).concat(side + ':' + page + '^' + xor, after).join(' ') };
    }
    return { n, late, bad: null };
  }
  function judgeBooks(level, work) {
    const rows = booksRows(level), e = booksFault(level, work);
    if (e) return refuse(rows, e.message, e.at);
    let first = null, late = 0;
    const own = (d) => { const u = work.port[1].u1 === 'BOOK' + (3 - d.beats[d.beats.length - 1].side) ? 'u1' : 'u2'; return work.port[0][u] === work.port[1][u]; };
    const look = (name, d, i) => {
      late = Math.max(late, d.late);
      if (d.ok || first) return;
      first = { message: T('run.' + d.bad.key + (d.bad.key === 'miss' && own(d) ? 'Self' : ''), Object.assign({ name, k: d.bad.beat + 1 }, d.bad.vars)), at: { row: i, beat: d.bad.beat } };
    };
    rows.forEach((r, i) => { const d = day(level, work, script(level.tests[i].day)); r.ok = d.ok; r.late = d.late; look(r.name, d, i); });
    const more = { name: T('run.booksMore'), more: true, ok: null, late: 0 };
    rows.push(more);
    let n = 0;
    if (!first) { const m = everyHit(level, work); n = m.n; late = Math.max(late, m.late); more.ok = !m.bad; more.late = m.late; if (m.bad) { more.day = m.script; look(more.name, m.day, rows.length - 1); } }
    if (first) return refuse(rows, first.message, first.at);
    return verdict(level, { size: work.body.length, speed: late }, rows, T(late ? 'run.booksLate' : 'run.booksOk', { n }));
  }
  const JUDGE = { socket: judgeSocket, states: judgeStates, bench: judgeBench, books: judgeBooks };

  // ------------------------------------------------------------------ the tests as a sheet, and the pictures of a run
  /** The 任务 panel: { spec: [line], heads, rows: [{ ok, title, cells, lines: [{ t, v: [..], bad }], text }] }; without a result: what is wanted. */
  function sheet(level, work, result) {
    const got = result && result.rows, S = (k) => T('sheet.' + k), out = { spec: level.spec || null, heads: null, rows: [] };
    const all = (rows, name) => (rows.some((r) => r.more) ? rows : rows.concat({ more: true, name, ok: null }));
    const mark = (b) => (b == null ? '' : b);
    if (level.task === 'socket') {
      out.heads = [S('board'), S('rst'), S('code'), S('key'), S('want'), S('got')];
      out.rows = all(got || socketRows(level)).map((r) => (r.more && r.board == null ? { ok: r.ok, title: T('pic.more', { n: 512 * level.boards.length }) }
        : { ok: r.ok, cells: [level.boards[r.board].name, r.rst, r.code, r.key, r.want, mark(r.got)].map(String) }));
    } else if (level.task === 'states') {
      out.rows = all(got || statesRows(level), T('run.statesMore')).map((r) => ({ ok: r.ok, title: r.name, lines: !r.near ? null : [['near', r.near.split('')], ['want', r.want], ['got', r.got]].filter((l) => l[1]).map((l) => ({ t: T('pic.' + l[0]), v: l[1].map(String), bad: l[0] === 'got' ? r.want.findIndex((w, k) => w !== r.got[k]) : -1 })) }));
    } else if (level.task === 'bench') {
      out.rows = (got || benchRows()).map((r) => ({ ok: r.ok, title: T('board.n', { n: r.n }), text: !r.mark ? '' : T('mark.' + r.mark) + (r.beat ? '，' + T('pic.beat', { k: r.beat }) : '') }));
    } else out.rows = all(got || booksRows(level), T('run.booksMore')).map((r) => ({ ok: r.ok, title: r.name, text: r.note || '' }));
    return out;
  }

  /** One picture: at = null (before a run; { board } or { test }: of which board, of which day) or { row, beat }. lit: the cards that work in this moment; in
   *  tiers before this one it was one, here it is all. */
  function scene(level, work, result, at) {
    const rows = (result && result.rows) || [], r = at && rows[at.row], every = (b) => work[b].map((c, row) => ({ block: b, row }));
    if (level.task === 'socket') {
      const board = r && r.board != null ? r.board : (!r && at && at.board) || 0, sigs = signals(level, work), x = r && r.board != null ? r : null;
      const go = level.boards[board].pins.find((p) => p.r === 'go');
      return {
        kind: 'chip', name: 'NOSYNC', board: level.boards[board].name, lit: x ? every('body') : [], ok: x ? r.ok : null, want: x ? r.want : null,
        ports: work.port.map((p, i) => { const pin = pinOf(level, board, p['b' + (board + 1)]); return { t: p.n || (i ? sigs[i].name : '?'), m: p.m, w: p.w, pin: showPin(pin), what: pin ? pin.what : '', v: !x || !pin ? null : pin === go ? r.got : String(x[pin.r]) }; }),
        // the board as its owner built it: every pin, and the port its wire goes to (-1: nobody has plugged it in)
        pins: level.boards[board].pins.map((p) => ({ t: showPin(p), what: p.what, r: p.r, w: p.w, lamp: p === go, port: work.port.findIndex((q) => q['b' + (board + 1)] === p.n) })),
      };
    }
    if (level.task === 'states') {
      const near = r ? r.near : null, t = near ? track(work, near, patrolOf(level)) : null, k = at && near ? at.beat : 0, s = t ? t.at[k] : [0, 0];
      const day = r && near ? r : level.tests[(at && at.test) || 0], shown = near || day.near;   // before a run: the curve that is wanted
      return {
        kind: 'rings', beat: t ? k : null, name: day.name, near: shown.split('').map(Number), want: wantTrack(shown), got: t ? t.got : null, lit: t ? [{ block: 'A', row: s[0] }, { block: 'B', row: s[1] }] : [],
        machines: ['A', 'B'].map((id, m) => ({
          id, title: T('block.states.' + id), states: work[id].map((x, i) => ({ t: letter(id, i), v: x.v, on: !!t && s[m] === i })),
          arrows: work[id].reduce((l, x, i) => { const hot = t ? arrows(x).find((a) => holds(a[0], t.near[k], s[1 - m], id)) : null; return l.concat(arrows(x).map((a) => ({ from: i, to: a[1], t: ifSay(a[0]), hot: !!t && s[m] === i && !!hot && hot[0] === a[0] }))); }, []),
        })),
      };
    }
    if (level.task === 'bench') {
      const beat = at ? at.beat : null, boards = (rows.length ? rows : benchRows()).map((x) => ({ n: x.n, t: T('board.n', { n: x.n }), mark: !at || (beat != null && x.beat != null && x.beat > beat) || (x.beat == null && beat != null && beat < BEATS) ? null : x.mark, beat: x.beat }));
      const out = { kind: 'jury', beat, boards, lit: at ? every('laws') : [], wave: null };
      if (at && at.row != null && work.acts.length) {   // twelve beats of one board, up to the one that matters
        const st = stimuli(level, work.acts), b = boardsOf(level)[at.row], end = Math.min(st.R.length, Math.max(12, r && r.beat ? r.beat : 24)), v = [0, 0, 0, 0], cnt = [], door = [];
        for (let k = 0; k < end; k++) { cnt.push(v[0]); door.push(v[1]); b.step(v, st.R[k], st.L[k], st.C[k], st.S[k]); }
        const cut = (l) => l.slice(end - 12, end);
        out.wave = { t: T('board.n', { n: b.n }), from: end - 11, bad: r && r.beat ? r.beat - (end - 11) : null, rows: [['RST', st.R], ['LINK', st.L], ['CODE', st.C.map((c) => (c ? bits(c, 8) && c.toString(16).toUpperCase().padStart(2, '0') : ''))], ['JIT', st.S], ['CNT', cnt], ['DOOR', door]].map((l) => ({ id: l[0], t: T('wave.' + l[0]), v: cut(l[1]).map(String) })) };
      }
      return out;
    }
    const s = r && (r.more ? r.day : level.tests[at.row].day), d = s ? day(level, work, script(s)) : null, b = d ? d.beats[at.beat] : null;
    const off = d && d.bad && d.bad.beat === at.beat ? d.bad.vars.side : null;   // whose lamp the complaint of this beat is about
    const page = (z) => [0, 4, 8].map((k) => number(z.slice(k, k + 4)));
    return {
      kind: 'books', name: r ? r.name : '', beat: b ? at.beat : null, wires: work.port.map((p) => [p.u1, p.u2]), lit: b ? every('body') : [], keys: b ? [!!b.e.k1, !!b.e.k2] : [false, false],
      event: b ? { t: T(b.e.alm ? 'pic.alarm' : b.e.who ? 'pic.who' : b.e.k1 || b.e.k2 ? 'pic.none' : 'pic.chat'), n: b.e.k1 || b.e.k2 ? '' : String(b.e.ev), logged: logged(level, b.e) } : null,
      books: [1, 2].map((i) => ({ t: T('book.' + i), pages: b ? page(b.see['BOOK' + i]) : ['0', '0', '0'], bad: b ? page(b.see['BOOK' + i]).map((x, k) => x !== page(b.truth)[k]) : [false, false, false], red: b ? b.see['RED' + i] === '1' : false, hit: !!b && b.hit && b.side === i, wrong: off === T('side.' + i) })),
    };
  }
  /** The pictures a run shows, one after the other, never more than 16; the last one stays. */
  function frames(level, work, result) {
    const at = result.at;
    if (at && at.block) return [];
    if (level.task === 'socket') return result.rows.map((r, row) => ({ row })).filter((f) => result.rows[f.row].board != null).slice(0, at ? at.row + 1 : 16);
    if (level.task === 'bench') {
      const stop = Math.max(...result.rows.map((r) => r.beat || 0)), list = [];
      for (let k = 1; k < BEATS; k *= 2.5) list.push({ row: null, beat: Math.round(k) });
      return list.concat({ row: at ? at.row : result.rows[4].beat === stop ? 4 : 2, beat: BEATS });
    }
    const row = at ? at.row : level.tests.length - 1, n = at ? at.beat + 1 : level.task === 'states' ? level.tests[row].near.length : script(level.tests[row].day).length;
    return range(n).slice(-16).map((beat) => ({ row, beat }));
  }

  // ------------------------------------------------------------------ the frame
  const STARS = { socket: ['lines', 'delay'], states: ['states', 'arrows'], bench: ['cards', 'beats'], books: ['lines', 'late'] };
  const stars = (level) => STARS[level.task].map((k, i) => { const limit = level.par[i ? 'speed' : 'size']; return { label: T('star.' + k, { n: limit }), limit, name: T('star.' + k + '.name') }; });
  /** vhdl-2: 乙机 alone draws 0, 0, 1 and starts again, whatever the patrol and 甲机 do. */
  function hums(work) {
    let s = 0;
    const beat = (v) => { const at = s; s = go(work, 'B', at, 0, 0); return work.B[at].v === v && [0, 1].every((near) => work.A.every((a, i) => go(work, 'B', at, near, i) === s)); };
    return [0, 0, 1].every(beat) && s === 0;
  }
  const DONE = {   // what the guides of vhdl-1 and vhdl-2 wait for
    named: (l, w) => !!w.port[0].n && LEGAL(w.port[0].n),
    out: (l, w) => w.port[3].m !== 'in',
    wide: (l, w) => w.port[1].w === 4 && w.port[2].w === 4,
    club0: (l, w) => w.port[0].b2 === 'CLR',
    club: (l, w) => ROLES.every((r, i) => { const p = pinOf(l, 1, w.port[i].b2); return p && p.r === r; }),
    store: (l, w) => ROLES.every((r, i) => { const p = pinOf(l, 2, w.port[i].b3); return p && p.r === r; }),
    card: (l, w) => w.body.length > 0,
    three: (l, w) => w.B.length >= 3,
    burst: (l, w) => (w.B.length >= 3 && w.B[2].v === 1) || hums(w),
    ring: (l, w) => hums(w),
  };
  /** The cells such a step is about, and the first of them that is not right yet: { block, row, slot } or null. The bubble's ring goes there. */
  const CELLS = {
    named: [[0, 'n']], out: [[3, 'm']], wide: [[1, 'w'], [2, 'w']], club0: [[0, 'b2']], club: [[1, 'b2'], [2, 'b2'], [3, 'b2']], store: [[0, 'b3'], [1, 'b3'], [2, 'b3'], [3, 'b3']],
    burst: [[2, 'v']], ring: [[0, 'c1'], [1, 'c1'], [2, 'c1'], [0, 't1'], [1, 't1'], [2, 't1'], [0, 'v'], [1, 'v'], [2, 'v']],
  };
  function todo(level, work, name) {
    const block = level.task === 'states' ? 'B' : 'port', want = level.solution[block];
    const c = (CELLS[name] || []).find(([row, s]) => (s === 'n' ? !DONE.named(level, work) : s === 'm' ? !DONE.out(level, work) : work[block][row] && work[block][row][s] !== want[row][s]));
    return c ? { block, row: c[0], slot: c[1] } : null;
  }
  const engine = {
    empty: (level) => clone(level.start),
    judge: (level, work) => JUDGE[level.task](level, tidy(level, work)),
    text: (level, work) => text(level, tidy(level, work)), parse, stars,
    reached: (level, work, name) => !!(DONE[name] && DONE[name](level, tidy(level, work))),
    tidy, todo, blocks, slots, options, edit, sheet, scene, frames,
    parts: { patrolOf, boardsOf, signals, compile, checkBody, hardware, stimuli, inspect, BOARDS, BEATS, track, everyPatrol, wantTrack, socketRun, lampOf, script, day, ledger },   // for the checks
  };
  if (SPICE.Stage && SPICE.Stage.engine) SPICE.Stage.engine('vhdl', engine);
  if (typeof module !== 'undefined' && module.exports) module.exports = engine;
})(typeof globalThis !== 'undefined' ? globalThis : this);
