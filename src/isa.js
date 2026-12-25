/* SPICE — isa.js: the instruction set of tier 8 「微处理器」 (docs/DESIGN-v18-cpu.md §4). No DOM; safe under Node.
 *
 * A program is an array of up to 16 words, the content of the ROM. A word has 12 bits, three groups of four:
 *
 *     OP    what to do. The highest bit says where the operand comes from: 0 = a register, 1 = the number N of this word
 *     R     D D S S: the register that takes the result, the register that speaks
 *     N     a number, or the line to go to
 *
 * 0001 ADD, 0010 SUB and 0100 MOV are the codes of the script (cpu-1). Everything else (cards, listing, labels) is a view of
 * the words.
 *
 *   FORMS, NAMES                          the instructions as the cards show them
 *   make(name, {d, s, n}) / split(w)      build and read a word
 *   show(w)                               'SUB R2,#1', 'JZ 7'
 *   assemble(text) → { words, errors }    what a player types
 *   listing(words, opts) → rows           line, bits and text, with labels
 *   insert / remove / move / put          the edits of the card list: jump targets go with their cards
 *   fresh(words, i, name)                 what a new card says before the player touches it
 *   run(words, tape, opts) → trace        the interpreter: one beat, one instruction */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};


  const LINES = 16, REGS = 4;

  /* code: the low three bits of OP. src: what may follow the comma. */
  const FORMS = [
    { name: 'ADD', code: 1, args: 'd,x', does: 'Rd = Rd + x' },
    { name: 'SUB', code: 2, args: 'd,x', does: 'Rd = Rd − x' },
    { name: 'AND', code: 5, args: 'd,x', does: 'Rd = Rd and x' },
    { name: 'OR', code: 6, args: 'd,x', does: 'Rd = Rd or x' },
    { name: 'MOV', code: 4, args: 'd,x', does: 'Rd = x' },
    { name: 'IN', code: 8, args: 'd', does: 'Rd = the next number of the tape' },
    { name: 'OUT', code: 3, args: 'x', does: 'report x' },
    { name: 'JZ', code: 7, args: 'to', does: 'go to line n if the last calculation gave 0' },
    { name: 'JMP', code: 15, args: 'to', does: 'go to line n' },
  ];
  const BY_NAME = new Map(FORMS.map((f) => [f.name, f]));
  const NAMES = FORMS.map((f) => f.name);

  /** make('SUB', { d: 2, n: 1 }) = SUB R2,#1; make('SUB', { d: 2, s: 1 }) = SUB R2,R1; make('JZ', { n: 7 }). */
  function make(name, o) {
    const f = BY_NAME.get(name); if (!f) throw new Error('no instruction ' + name);
    const num = o.n !== undefined, d = f.args[0] === 'd' ? o.d : 0;
    if (f.args === 'to') return (f.code << 8) | (o.n & 15);
    if (f.args === 'd') return (f.code << 8) | (d << 6);
    return ((f.code | (num ? 8 : 0)) << 8) | (d << 6) | (num ? o.n & 15 : o.s << 4);
  }
  /** What the hardware sees in a word: { name, d, s, n, num }. 0000 is a MOV between registers like 0100, so an empty line
   * (all twelve bits 0) is MOV R0,R0: it does nothing. */
  function split(w) {
    const op = w >> 8, r = { op, d: (w >> 6) & 3, s: (w >> 4) & 3, n: w & 15, num: op >= 8, name: 'MOV' };
    if (op === 8) r.name = 'IN'; else if (op === 7) r.name = 'JZ'; else if (op === 15) r.name = 'JMP';
    else for (const f of FORMS) if (f.code === (op & 7) && f.code < 7) r.name = f.name;
    return r;
  }
  const bin = (x, k) => x.toString(2).padStart(k, '0');
  const bits = (w) => bin(w >> 8, 4) + ' ' + bin((w >> 4) & 15, 4) + ' ' + bin(w & 15, 4);
  const hex = (w) => w.toString(16).toUpperCase().padStart(3, '0');
  /** The word without the bits its instruction does not look at: what assemble(show(w)) gives. */
  function clean(w) {
    const { name, d, s, n, num } = split(w);
    if (!w) return 0;
    return make(name, name === 'JZ' || name === 'JMP' ? { n } : name === 'IN' ? { d } : num ? { d, n } : { d, s });
  }
  function show(w, target) {
    if (!w) return 'NOP';
    const { name, d, s, n, num } = split(w), x = num ? '#' + n : 'R' + s;
    if (name === 'IN') return 'IN R' + d;
    if (name === 'OUT') return 'OUT ' + x;
    if (name === 'JZ' || name === 'JMP') return name + ' ' + (target || n);
    return name + ' R' + d + ',' + x;
  }
  const isJump = (w) => (w >> 8 & 7) === 7;
  /** Lines the program uses: up to the last one that is not empty. */
  const length = (words) => { let k = words.length; while (k > 0 && !words[k - 1]) k--; return k; };

  /* ---- what the player types ---- */

  // full-width signs and digits of a Chinese keyboard
  const half = (s) => s.replace(/[\uff01-\uff5e]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0)).replace(/\u3000/g, ' ').replace(/、/g, ',').replace(/。/g, '.');
  const LABEL = /^[A-Za-z_\u4e00-\u9fff][\w\u4e00-\u9fff]*$/, REG = /^[Rr]([0-3])$/;
  function number(s) {
    let v = NaN;
    if (/^\d+$/.test(s)) v = parseInt(s, 10);
    else if (/^0x[0-9a-f]+$/i.test(s)) v = parseInt(s, 16);
    else if (/^0b[01]+$/i.test(s)) v = parseInt(s.slice(2), 2);
    else if (/^-\d+$/.test(s)) { v = parseInt(s, 10); return v >= -8 ? v & 15 : NaN; }
    return v >= 0 && v <= 15 ? v : NaN;
  }
  const isNumber = (s) => /^-?\d/.test(s);
  /** errors: [{ line (of the text, from 1), kind, what }]. The words are only good without errors.
   * kinds: label (no name for a line), twice, name (no such instruction), missing, extra, reg (a register was expected),
   * number (not 0‥15), where (no line of that name), long (more than 16 lines). */
  function assemble(text) {
    const errors = [], items = [], labels = new Map();
    const bad = (line, kind, what) => errors.push({ line, kind, what });
    const reserved = (s) => BY_NAME.has(s.toUpperCase()) || /^nop$/i.test(s) || /^r\d+$/i.test(s);
    half(String(text)).split(/\r?\n/).forEach((raw, i) => {
      const line = i + 1;
      let s = raw.replace(/;.*$/, '').trim();
      for (;;) {
        const m = /^([^\s:]+)\s*:\s*/.exec(s);
        if (!m) break;
        const name = m[1].toLowerCase();
        if (!LABEL.test(m[1]) || reserved(m[1])) bad(line, 'label', m[1]);
        else if (labels.has(name)) bad(line, 'twice', m[1]);
        else labels.set(name, items.length);
        s = s.slice(m[0].length);
      }
      if (!s) return;
      const t = s.replace(/#\s+/g, '#').split(/[\s,]+/).filter((x) => x), name = t[0].toUpperCase(), args = t.slice(1);
      if (name === 'NOP') { if (args.length) bad(line, 'extra', args.join(' ')); else items.push({ line, w: 0 }); return; }
      const f = BY_NAME.get(name);
      if (!f) { bad(line, 'name', t[0]); return; }
      const want = f.args.split(',');
      if (args.length < want.length) { bad(line, 'missing', name); return; }
      if (args.length > want.length) { bad(line, 'extra', args.slice(want.length).join(' ')); return; }
      const o = {};
      for (let k = 0; k < want.length; k++) {
        const a = args[k];
        if (want[k] === 'd') { const m = REG.exec(a); if (!m) { bad(line, 'reg', a); return; } o.d = +m[1]; continue; }
        const m = REG.exec(a), num = a[0] === '#' ? a.slice(1) : a;
        if (want[k] === 'x' && m) { o.s = +m[1]; continue; }
        if (want[k] === 'to' && a[0] !== '#' && !isNumber(a)) { if (!LABEL.test(a) || reserved(a)) { bad(line, 'where', a); return; } o.n = 0; items.push({ line, w: make(name, o), to: a }); return; }
        if (want[k] === 'x' && a[0] !== '#' && !isNumber(a)) { bad(line, 'reg', a); return; }
        o.n = number(num);
        if (Number.isNaN(o.n)) { bad(line, 'number', a); return; }
      }
      items.push({ line, w: make(name, o) });
    });
    for (const it of items) if (it.to !== undefined) {
      const at = labels.get(it.to.toLowerCase());
      if (at === undefined) bad(it.line, 'where', it.to);
      else if (at >= LINES) bad(it.line, 'long', String(items.length));
      else it.w |= at;
    }
    if (items.length > LINES) bad(items[LINES].line, 'long', String(items.length));
    errors.sort((a, b) => a.line - b.line);
    return { words: items.slice(0, LINES).map((it) => it.w), errors };
  }
  /** A program written in the design files: must have no errors. */
  function asm(text) { const r = assemble(text); if (r.errors.length) throw new Error(JSON.stringify(r.errors[0]) + ' in\n' + text); return r.words; }

  /** The listing an assembler prints: [{ at, bits, label, text }]. opts.labels = false: jumps show the line number. */
  function listing(words, opts) {
    const n = length(words), use = !(opts && opts.labels === false), name = new Map();
    if (use) for (let i = 0; i < n; i++) if (isJump(words[i])) name.set(words[i] & 15, '');
    [...name.keys()].sort((a, b) => a - b).forEach((at, k) => name.set(at, 'L' + (k + 1)));
    const rows = [];
    for (let i = 0; i < n; i++) rows.push({ at: i, bits: bits(words[i]), label: name.get(i) || '', text: show(words[i], isJump(words[i]) && name.get(words[i] & 15)) });
    return rows;
  }
  /** The text of the listing, which assemble() reads back. A jump to a line behind the program keeps its number. */
  function source(words) {
    const n = length(words);
    return listing(words).map((r) => (r.label ? r.label + ':' : '').padEnd(5) + (isJump(words[r.at]) && (words[r.at] & 15) >= n ? show(words[r.at]) : r.text)).join('\n');
  }

  /* ---- edits of the card list: a jump points at a card, so its target moves with the card ---- */

  const remap = (words, f) => words.map((w) => (isJump(w) ? (w & 0xff0) | (f(w & 15) & 15) : w));
  /** Put word w before line i. null when the ROM is full. */
  function insert(words, i, w) {
    if (length(words) >= LINES) return null;
    const n = length(words), a = remap(words.slice(0, n), (t) => (i < n && t >= i ? Math.min(t + 1, 15) : t));   // at the end nothing is pushed down: every jump keeps its number
    while (a.length < i) a.push(0);
    a.splice(i, 0, w);
    return a;
  }
  function remove(words, i) {
    const a = words.slice(), last = i >= length(words) - 1; a.splice(i, 1);
    return remap(a, (t) => (!last && t > i ? t - 1 : t));
  }
  function move(words, i, j) {
    const order = words.map((_, k) => k); order.splice(j, 0, order.splice(i, 1)[0]);
    const at = new Map(order.map((k, pos) => [k, pos]));
    return remap(order.map((k) => words[k]), (t) => (at.has(t) ? at.get(t) : t));
  }
  const put = (words, i, w) => { const a = words.slice(); while (a.length <= i) a.push(0); a[i] = w; return a; };
  /** The word a new card brings when it is put on line i: that of the nearest card of its kind before it; the first of its kind
   * names R0 and a small number, a jump points at the line behind it (that does nothing yet). */
  const FIRST = { ADD: 1, SUB: 1, MOV: 0, AND: 0, OR: 0, OUT: 0 };
  function fresh(words, i, name) {
    const f = BY_NAME.get(name);
    if (f.args === 'to') return make(name, { n: (i + 1) & 15 });
    for (let k = Math.min(i, words.length) - 1; k >= 0; k--) if (words[k] && split(words[k]).name === name) return words[k];
    return make(name, f.args === 'd' ? { d: 0 } : { d: 0, n: FIRST[name] });
  }

  /* ---- the interpreter ----
   * A register holds a number, or, before anything was written to it, four bits nobody knows. To agree with the board bit by
   * bit, a value is a number 0‥15 when all bits are known, else an array of four entries 0 / 1 / 'X' (MSB first). */

  const X4 = ['X', 'X', 'X', 'X'];
  const toBits = (v) => (typeof v === 'number' ? [v >> 3 & 1, v >> 2 & 1, v >> 1 & 1, v & 1] : v);
  const fromBits = (b) => (b.includes('X') ? b : b[0] * 8 + b[1] * 4 + b[2] * 2 + b[3]);
  const FN = { ADD: (a, b) => (a + b) & 15, SUB: (a, b) => (a - b) & 15, AND: (a, b) => a & b, OR: (a, b) => a | b };
  /** The ALU with unknown bits: every completion, a bit that differs is X. → [value, zero] */
  function alu(name, a, b) {
    const f = FN[name];
    if (typeof a === 'number' && typeof b === 'number') { const y = f(a, b); return [y, y === 0 ? 1 : 0]; }
    const all = (v) => toBits(v).reduce((l, x) => (x === 'X' ? l.flatMap((n) => [2 * n, 2 * n + 1]) : l.map((n) => 2 * n + x)), [0]);
    let y = null, z = null;
    for (const p of all(a)) for (const q of all(b)) {
      const r = f(p, q), t = toBits(r), zr = r === 0 ? 1 : 0;
      y = y ? y.map((x, i) => (x === t[i] ? x : 'X')) : t; z = z === null || z === zr ? zr : 'X';
    }
    return [fromBits(y), z];
  }
  /** Runs a program from reset. opts: limit (beats, 400); expect: stop with 'wrong' at the first report that differs, with 'done'
   * at the last one; loop: stop with 'loop' when the machine stands in a state it has been in before, with no report and nothing
   * read in between: it will go round for ever; trace: false.
   * → { beats: [{ at, w, name, r, before, z, out, read, to }], outs, end, reads, count, at, since } with r, z after the beat,
   * before = Z in front of it; at = the line it stopped on; since = the beat where the round began.
   * end: 'done'; 'wrong'; 'tape' (IN, and nothing is left: the machine waits); 'unknown' (a JZ whose Z nobody knows, or an
   * unknown number reported); 'loop'; 'limit'. */
  function run(words, tape, opts) {
    const limit = (opts && opts.limit) || 400, expect = opts && opts.expect, keep = !(opts && opts.trace === false), seen = opts && opts.loop ? new Map() : null;
    const r = [X4, X4, X4, X4], beats = [], outs = [];
    let pc = 0, z = 'X', reads = 0, k = 0, at = 0, since;
    const done = (end) => ({ beats, outs, end, reads, count: k, at, since });
    if (expect && !expect.length) return done('done');
    for (; k < limit; k++) {
      at = pc;
      if (seen) { const key = pc + '|' + r.map((v) => toBits(v).join('')).join('') + z; if (seen.has(key)) { since = seen.get(key); return done('loop'); } seen.set(key, k); }
      const w = words[pc] || 0, i = split(w), x = i.num ? i.n : r[i.s], before = z;
      let out = null, read = null, to = null;
      pc = (pc + 1) & 15;
      switch (i.name) {
        case 'MOV': r[i.d] = x; break;
        case 'IN': if (reads >= tape.length) return done('tape'); read = r[i.d] = tape[reads++]; break;
        case 'OUT': out = x; outs.push(x); break;
        case 'JMP': to = pc = i.n; break;
        case 'JZ': if (z === 'X' && i.n !== pc) return done('unknown'); if (z === 1) to = pc = i.n; break; // to the very next line: Z does not matter
        default: { const a = alu(i.name, r[i.d], x); r[i.d] = a[0]; z = a[1]; }
      }
      if (seen && (out !== null || read !== null)) seen.clear();
      if (keep) beats.push({ at, w, name: i.name, r: r.slice(), before, z, out, read, to });
      if (out !== null && expect) {
        const j = outs.length - 1;
        if (typeof out !== 'number') { k++; return done('unknown'); }
        if (out !== expect[j]) { k++; return done('wrong'); }
        if (outs.length === expect.length) { k++; return done('done'); }
      }
    }
    return done('limit');
  }

  SPICE.isa = { LINES, REGS, FORMS, BY_NAME, NAMES, make, split, bits, hex, bin, clean, show, isJump, length, half, assemble, asm, listing, source, insert, remove, move, put, fresh, run, alu, toBits, fromBits, X4 };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
