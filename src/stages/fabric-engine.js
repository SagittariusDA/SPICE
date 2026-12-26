/* SPICE — stages/fabric-engine.js: the inside of a blank chip (tier 10 「FPGA」, fpga-1 and fpga-2; docs/DESIGN-v20-fpga.md §2).
 *
 * Everything the player edits is a small table of 0 and 1 and the choice of the lines that pick a cell of it. Two shapes,
 * level.chip.type:
 *   'table'   one look-up table, opened: 16 cells and a tree of selectors. The lines are wired once, the table is filled
 *             twice (pictures). Some cells are burnt: they read 0 or 1 whatever is written.
 *             work = { lines: ['A', 'B', 'C', 'D'], <picture>: '0000000100010111', … }
 *             lines[0] sits at the selector next to Y, lines[3] at the eight selectors next to the cells; cell number =
 *             8·lines[0] + 4·lines[1] + 2·lines[2] + lines[3]
 *   'slices'  five slices of one two-input table each, a counter that must not stop and a slice with the output pins. Two
 *             pictures, day and night; the night holds only the slices that differ (null = as by day). What differs is
 *             written anew while the chip runs: level.chip.slice seconds each.
 *             work = { day: { cells: [{ in: ['T1', 'T0'], t: '0110' }, …], pins: { LAMP: 'K5', TX: '' } }, night: { cells: [null, …], pins: null } }
 *             t = the cells for 00, 01, 10, 11 (first input first). '' = nothing connected, reads 0.
 *
 * SPICE.Stage.engine('fabric') has the functions of the contract (empty, judge, text, parse, stars, reached) and, for the view:
 *   look(level, work)          everything the view draws, as plain data
 *   probe(level, work, …)      the values in the chip for one set of inputs
 *   edit.*                     pure: (level, work, …) → a new work. The view calls api.set() with the answer
 * No DOM, no dependencies; the sentences are keys of src/i18n/zh-CN/fpga.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const T = (key, vars) => (SPICE.I18N ? SPICE.I18N.t('fpga.' + key, vars) : 'fpga.' + key + (vars ? ' ' + JSON.stringify(vars) : ''));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const chipOf = (level) => level.chip;
  const groups = (s, n) => s.replace(new RegExp('(.{' + n + '})(?=.)', 'g'), '$1 ');
  const setAt = (s, i, c) => s.slice(0, i) + c + s.slice(i + 1);
  const bits = (v, n) => typeof v === 'string' && v.length === n && /^[01]+$/.test(v);

  // ================================================================== one table, opened (fpga-1)
  const Table = {
    empty: (level) => clone(level.start),
    valid(level, w) { const c = chipOf(level); return Array.isArray(w.lines) && w.lines.slice().sort().join() === c.inputs.slice().sort().join() && c.pics.every((p) => bits(w[p], 1 << c.inputs.length)); },
    /** The line values that cell i stands for: { A: 0, B: 1, … }. */
    lineOf(level, lines, i) { const r = {}; lines.forEach((n, l) => { r[n] = (i >> (lines.length - 1 - l)) & 1; }); return r; },
    /** The cell that the inputs pick. */
    cellOf: (lines, inputs) => lines.reduce((s, n) => s * 2 + (inputs[n] ? 1 : 0), 0),
    read(level, work, pic, i) { const st = chipOf(level).stuck || {}; return st[i] != null ? st[i] : +work[pic][i]; },
    moved: (level, work) => work.lines.filter((n, l) => n !== chipOf(level).home[l]).length,
    /** ns until Y is right: a line that sits next to Y passes one selector, the one next to the cells passes all four. */
    delay: (level, work) => Math.max(...work.lines.map((n, l) => ((chipOf(level).late || {})[n] || 0) + l + 1)),
    look(level, work) {
      const c = chipOf(level), order = c.inputs, size = 1 << order.length, cells = [];
      for (let i = 0; i < size; i++) {
        const v = Table.lineOf(level, work.lines, i), st = (c.stuck || {})[i];
        const cell = { i, inputs: v, n: Table.cellOf(order, v), ones: order.filter((x) => v[x]), stuck: st == null ? null : st, bad: {} };
        c.pics.forEach((p) => { cell[p] = +work[p][i]; cell.bad[p] = st != null && st !== +work[p][i]; });
        cells.push(cell);
      }
      return { cells, lines: work.lines.map((n, l) => ({ name: n, home: c.home[l], late: (c.late || {})[n] || 0, passes: l + 1, delay: ((c.late || {})[n] || 0) + l + 1 })),
        moved: Table.moved(level, work), delay: Table.delay(level, work), bad: c.pics.reduce((s, p) => s + cells.filter((x) => x.bad[p]).length, 0) };
    },
    /** The road of one set of inputs: which cells are still in the race after 0, 1, … selectors have spoken, and Y. */
    probe(level, work, pic, inputs) {
      const n = work.lines.length, i = Table.cellOf(work.lines, inputs), left = [];
      for (let l = 0; l <= n; l++) left.push({ from: (i >> (n - l)) << (n - l), count: 1 << (n - l) });
      return { cell: i, Y: Table.read(level, work, pic, i), left };
    },
    judge(level, work) {
      const c = chipOf(level), rows = level.tests.map((t) => {
        const cell = Table.cellOf(work.lines, t.in), got = Table.read(level, work, t.pic, cell);
        return { ok: got === t.out.Y, pic: t.pic, in: t.in, n: t.n, want: t.out.Y, got, cell, stuck: (c.stuck || {})[cell] != null };
      });
      const at = rows.findIndex((r) => !r.ok), metrics = { size: Table.moved(level, work), speed: Table.delay(level, work) };
      let message = '';
      if (at >= 0) {
        const r = rows[at], v = { pic: T('pic.' + r.pic), code: c.inputs.map((x) => r.in[x]).join(''), n: r.n, votes: c.inputs.filter((x) => r.in[x]).length, cell: r.cell, want: r.want, got: r.got };
        message = T(r.stuck ? 'table.burnt' : 'table.wrong.' + r.pic, v);
      }
      return { passed: at < 0, stars: SPICE.Stars.count(level, at < 0, metrics, level.par), message, at: at < 0 ? null : at, metrics, rows };
    },
    text(level, work) {
      const c = chipOf(level), n = work.lines.length;
      const L = ['# ' + T('text.table')];
      work.lines.forEach((x, l) => L.push('S' + (l + 1) + ' = ' + x + (l === 0 ? '   # ' + T('text.nearY') : l === n - 1 ? '   # ' + T('text.nearCells') : '')));
      c.pics.forEach((p) => L.push('INIT ' + T('pic.' + p) + ' = ' + groups(work[p], 4)));
      Object.keys(c.stuck || {}).forEach((i) => L.push('# ' + T('text.stuck', { cell: i, v: c.stuck[i] })));
      return L.join('\n');
    },
    parse(level, text) {
      const c = chipOf(level), work = Table.empty(level), errors = [], seen = {};
      lines(text).forEach(({ no, s }) => {
        let m = /^S([1-9])\s*=\s*([A-Za-z]\w*)$/.exec(s);
        if (m) {
          const l = +m[1] - 1, name = m[2].toUpperCase();
          if (l >= c.inputs.length || !c.inputs.includes(name)) errors.push({ line: no, message: T('parse.line', { names: c.inputs.join(' ') }) });
          else if (seen[name]) errors.push({ line: no, message: T('parse.twice', { name }) });
          else { seen[name] = 1; work.lines[l] = name; }
          return;
        }
        // Printed table names may contain spaces, e.g. "Vote majoritaire".
        m = /^INIT\s+([^=]+)=\s*([01\s]*)$/i.exec(s);
        const label = m && m[1].trim();
        const pic = label && c.pics.find((p) => p === label.toLowerCase() || T('pic.' + p) === label);
        if (!pic) { errors.push({ line: no, message: T('parse.table') }); return; }
        const bits = m[2].replace(/\s/g, '');
        if (bits.length !== work[pic].length) errors.push({ line: no, message: T('parse.bits', { n: work[pic].length, got: bits.length }) }); else work[pic] = bits;
      });
      if (!errors.length && new Set(work.lines).size !== work.lines.length) errors.push({ line: 1, message: T('parse.line', { names: c.inputs.join(' ') }) });
      return { work: errors.length ? null : work, errors };
    },
    reached(level, work, name) {
      const c = chipOf(level);
      if (name === 'swap') return Table.moved(level, work) > 0;
      if (name === 'clean') return Table.look(level, work).bad === 0;
      return c.pics.includes(name) && level.tests.filter((t) => t.pic === name).every((t) => +work[name][Table.cellOf(work.lines, t.in)] === t.out.Y);   // the wish: a burnt cell does not count here
    },
    edit: {
      flip(level, work, pic, i) { const w = clone(work); w[pic] = setAt(w[pic], i, w[pic][i] === '1' ? '0' : '1'); return w; },
      /** Two layers change their lines; what the player has filled in moves along, so the tables still say the same. */
      swap(level, work, a, b) {
        const w = clone(work), c = chipOf(level); w.lines[a] = work.lines[b]; w.lines[b] = work.lines[a];
        c.pics.forEach((p) => { w[p] = work[p].split('').map((x, i) => work[p][Table.cellOf(work.lines, Table.lineOf(level, w.lines, i))]).join(''); });
        return w;
      },
    },
  };

  // ================================================================== slices, two pictures (fpga-2)
  const NAMES = { '0001': 'and', '0111': 'or', '0110': 'xor', '1110': 'nand', '1000': 'nor', '1001': 'xnor', '0010': 'aNotB', '0100': 'notAB', '1011': 'orNotB', '1101': 'orNotA', '0011': 'a', '0101': 'b', '1100': 'notA', '1010': 'notB', '0000': 'zero', '1111': 'one' };
  const Slices = {
    empty: (level) => clone(level.start),
    valid(level, w) {
      const c = chipOf(level), src = Slices.sources(level), n = c.cells.length, cell = (x) => !!x && Array.isArray(x.in) && x.in.length === 2 && x.in.every((q) => q === '' || src.includes(q)) && bits(x.t, 4);
      const pins = (p) => !!p && typeof p === 'object' && c.pins.every((q) => !p[q] || src.includes(p[q])), list = (p) => !!p && Array.isArray(p.cells) && p.cells.length === n;
      return list(w.day) && w.day.cells.every(cell) && pins(w.day.pins) && list(w.night) && w.night.cells.every((x) => x === null || cell(x)) && (w.night.pins === null || pins(w.night.pins));
    },
    sources: (level) => chipOf(level).inputs.concat(chipOf(level).beat, chipOf(level).cells),
    cell: (work, pic, k) => (pic === 'night' && work.night.cells[k]) || work.day.cells[k],
    pins: (work, pic) => (pic === 'night' && work.night.pins) || work.day.pins,
    /** What a table does, in words: “T1 异或 T0”. */
    formula: (x) => T('formula.' + NAMES[x.t], { a: x.in[0] || '0', b: x.in[1] || '0' }),
    /** Values of all lines of one picture; loop = the slices that wait for themselves. */
    probe(level, work, pic, inputs) {
      const c = chipOf(level), v = Object.assign({ '': 0 }, inputs), busy = {}, loop = [];
      const val = (name) => {
        if (v[name] != null) return v[name];
        const k = c.cells.indexOf(name);
        if (busy[name]) { if (!loop.includes(name)) loop.push(name); return 0; }
        busy[name] = true;
        const cell = Slices.cell(work, pic, k), i = val(cell.in[0]) * 2 + val(cell.in[1]);
        busy[name] = false; v[name] = +cell.t[i];
        return v[name];
      };
      c.cells.forEach(val);
      const pins = {}; c.pins.forEach((p) => { pins[p] = val(Slices.pins(work, pic)[p] || ''); });
      return { values: v, pins, loop };
    },
    /** The slices of a loop, wherever the inputs stand. */
    loops(level, work, pic) {
      const c = chipOf(level), state = {}, found = [];
      const go = (n, path) => {
        const k = c.cells.indexOf(n); if (k < 0 || state[n] === 2) return;
        if (state[n] === 1) { path.slice(path.indexOf(n)).forEach((x) => { if (!found.includes(x)) found.push(x); }); return; }
        state[n] = 1; Slices.cell(work, pic, k).in.forEach((s) => go(s, path.concat(n))); state[n] = 2;
      };
      c.cells.forEach((n) => go(n, [])); return found.sort();
    },
    /** What the reload writes: [{ slice, items: ['in0', 't2', 'LAMP' …] }]. */
    diff(level, work) {
      const c = chipOf(level), r = [];
      c.cells.forEach((name, k) => {
        const a = work.day.cells[k], b = work.night.cells[k]; if (!b) return;
        const items = []; [0, 1].forEach((i) => { if (a.in[i] !== b.in[i]) items.push('in' + i); }); [0, 1, 2, 3].forEach((i) => { if (a.t[i] !== b.t[i]) items.push('t' + i); });
        if (items.length) r.push({ slice: name, items });
      });
      if (work.night.pins) { const items = c.pins.filter((p) => (work.day.pins[p] || '') !== (work.night.pins[p] || '')); if (items.length) r.push({ slice: 'IO', items }); }
      return r;
    },
    /** slices written anew, the seconds that takes, everything that differs (pickers, cells, pins), of that the cells of tables. */
    measures(level, work) {
      const d = Slices.diff(level, work);
      return { slices: d.length, time: Math.round(d.length * chipOf(level).slice * 10) / 10, patch: d.reduce((s, x) => s + x.items.length, 0), bits: d.reduce((s, x) => s + x.items.filter((i) => /^t/.test(i)).length, 0) };
    },
    look(level, work) {
      const c = chipOf(level), m = Slices.measures(level, work), d = {}; Slices.diff(level, work).forEach((x) => { d[x.slice] = x.items; });
      const pic = (p) => ({ cells: c.cells.map((name, k) => { const x = Slices.cell(work, p, k); return { name, in: x.in, t: x.t, gate: NAMES[x.t], formula: Slices.formula(x), same: p === 'night' && !d[name] }; }), pins: Object.assign({}, Slices.pins(work, p)), loops: Slices.loops(level, work, p) });
      return Object.assign({ day: pic('day'), night: pic('night'), changed: d, tooLong: m.time > c.limit }, m);
    },
    /** One line of the sheet: four beats of one output, the other inputs in every position. → { ok, got, why } */
    line(level, work, t) {
      const c = chipOf(level), free = t.free || [], got = []; let why = null;
      for (let b = 0; b < 4; b++) {
        let shown = null;
        for (let f = 0; f < (1 << free.length); f++) {
          const inp = Object.assign({}, t.in); free.forEach((n, i) => { inp[n] = (f >> i) & 1; }); c.beat.forEach((n, i) => { inp[n] = (b >> (c.beat.length - 1 - i)) & 1; });
          const p = Slices.probe(level, work, t.pic, inp).pins;
          c.pins.forEach((pin) => {
            const want = t.out[pin] != null ? +t.out[pin][b] : 0;
            if (p[pin] !== want && !why) why = { pin, beat: b, inputs: inp, want, got: p[pin], quiet: t.out[pin] == null };
          });
          const main = c.pins.find((pin) => t.out[pin] != null);
          if (shown == null || p[main] !== +t.out[main][b]) shown = p[main];
        }
        got.push(shown);
      }
      // the sentence names the inputs that the mistake hangs on (for the output of the row: all that the row names)
      if (why) {
        const matters = (n) => Slices.probe(level, work, t.pic, Object.assign({}, why.inputs, { [n]: 1 - why.inputs[n] })).pins[why.pin] !== why.got, given = c.inputs.filter((n) => !free.includes(n));
        why.names = c.inputs.filter((n) => (given.includes(n) && !why.quiet) || matters(n)); if (!why.names.length) why.names = given;
      }
      return { ok: !why, got: got.join(''), why };
    },
    judge(level, work) {
      const c = chipOf(level), m = Slices.measures(level, work), metrics = { size: m.patch, speed: m.bits };
      const rows = level.tests.map((t) => {
        if (t.load) return { ok: m.time <= c.limit, load: true, slices: m.slices, time: m.time, limit: c.limit, changed: Slices.diff(level, work).map((x) => x.slice) };
        const loop = Slices.loops(level, work, t.pic), r = loop.length ? { ok: false, got: '????', why: { loop } } : Slices.line(level, work, t), main = c.pins.find((p) => t.out[p] != null);
        return { ok: r.ok, pic: t.pic, in: t.in, pin: main, want: t.out[main], got: r.got, why: r.why };
      });
      const at = rows.findIndex((r) => !r.ok); let message = '';
      if (at >= 0) {
        const r = rows[at];
        if (r.load) message = T('slices.late', { n: r.slices, time: r.time.toFixed(1), slices: r.changed.map((x) => (x === 'IO' ? T('slice.io') : x)).join(T('sep')) });
        else if (r.why.loop) message = T('slices.loop', { pic: T('pic.' + r.pic), slices: r.why.loop.join(T('sep')) });
        else {
          const w = r.why, say = w.names.map((n) => T('say.' + n + '.' + w.inputs[n])).join(T('sep'));
          message = T(w.quiet ? 'slices.quiet.' + w.pin : 'slices.wrong', { pic: T('pic.' + r.pic), say, beat: w.beat, pin: w.pin, want: w.want, got: w.got });
        }
      }
      return { passed: at < 0, stars: SPICE.Stars.count(level, at < 0, metrics, level.par), message, at: at < 0 ? null : at, metrics, rows };
    },
    text(level, work) {
      const c = chipOf(level), L = [], one = (x) => x || '0';
      ['day', 'night'].forEach((p) => {
        L.push('[' + T('pic.' + p) + ']');
        c.cells.forEach((name, k) => {
          const x = p === 'night' ? work.night.cells[k] : work.day.cells[k];
          if (!x) L.push(name + ' = ' + T('text.same')); else L.push(name + ' = ' + x.t + ' ( ' + x.in.map(one).join(' , ') + ' )  # ' + T('gate.' + NAMES[x.t]));
        });
        const pins = p === 'night' ? work.night.pins : work.day.pins;
        if (!pins) L.push('IO = ' + T('text.same')); else c.pins.forEach((n) => L.push(n + ' = ' + (pins[n] || '0')));
      });
      return L.join('\n');
    },
    parse(level, text) {
      const c = chipOf(level), src = Slices.sources(level), work = Slices.empty(level), errors = []; let pic = null;
      const source = (s, no) => { const n = s.trim().toUpperCase(); if (n === '0' || n === '') return ''; if (!src.includes(n)) { errors.push({ line: no, message: T('parse.source', { name: s.trim(), names: src.join(' ') }) }); return ''; } return n; };
      lines(text).forEach(({ no, s }) => {
        // A translated section name may contain spaces, e.g. [Ban đêm].
        let m = /^\[([^\[\]]+)\]$/.exec(s);
        if (m) {
          const label = m[1].trim().toLowerCase();
          pic = ['day', 'night'].find((p) => p === label || T('pic.' + p).toLowerCase() === label) || null;
          if (!pic) errors.push({ line: no, message: T('parse.pic') });
          return;
        }
        if (!pic) { errors.push({ line: no, message: T('parse.pic') }); return; }
        const same = /^(\w+)\s*=\s*(.+)$/.exec(s);
        if (same && ['same', T('text.same').toLowerCase()].includes(same[2].toLowerCase())) {
          const k = c.cells.indexOf(same[1].toUpperCase());
          if (pic !== 'night' || (k < 0 && same[1].toUpperCase() !== 'IO')) errors.push({ line: no, message: T('parse.same') });
          else if (k < 0) work.night.pins = null; else work.night.cells[k] = null;
          return;
        }
        m = /^(\w+)\s*=\s*([01]{4})\s*\(\s*([^,，()]*)[,，]([^,，()]*)\)$/.exec(s.replace(/（/g, '(').replace(/）/g, ')'));
        if (m) {
          const k = c.cells.indexOf(m[1].toUpperCase()); if (k < 0) { errors.push({ line: no, message: T('parse.slice', { names: c.cells.join(' ') }) }); return; }
          const x = { in: [source(m[3], no), source(m[4], no)], t: m[2] };
          if (pic === 'day') work.day.cells[k] = x; else work.night.cells[k] = x;
          return;
        }
        m = /^(\w+)\s*=\s*(\w*)$/.exec(s);
        const pin = m && c.pins.find((p) => p === m[1].toUpperCase());
        if (!pin) { errors.push({ line: no, message: T('parse.slice', { names: c.cells.concat(c.pins).join(' ') }) }); return; }
        if (pic === 'night' && !work.night.pins) work.night.pins = clone(work.day.pins);
        (pic === 'day' ? work.day.pins : work.night.pins)[pin] = source(m[2], no);
      });
      return { work: errors.length ? null : tidy(level, work), errors };
    },
    reached(level, work, name) {
      const c = chipOf(level);
      if (name === 'day' || name === 'night') return !Slices.loops(level, work, name).length && level.tests.filter((t) => t.pic === name).every((t) => Slices.line(level, work, t).ok);
      if (name === 'differs') return Slices.diff(level, work).length > 0;
      if (name === 'intime') return Slices.reached(level, work, 'night') && Slices.measures(level, work).time <= c.limit;
      return false;
    },
    edit: {
      pick(level, work, pic, k, i, source) { return change(level, work, pic, k, (x) => { x.in[i] = source; }); },
      flip(level, work, pic, k, i) { return change(level, work, pic, k, (x) => { x.t = setAt(x.t, i, x.t[i] === '1' ? '0' : '1'); }); },
      pin(level, work, pic, name, source) {
        const w = clone(work); if (pic === 'night' && !w.night.pins) w.night.pins = clone(w.day.pins);
        (pic === 'night' ? w.night.pins : w.day.pins)[name] = source; return tidy(level, w);
      },
      /** The night takes this slice from the day again (k = -1: the pins). */
      same(level, work, k) { const w = clone(work); if (k < 0) w.night.pins = null; else w.night.cells[k] = null; return w; },
    },
  };
  function change(level, work, pic, k, f) {
    const w = clone(work); if (pic === 'night' && !w.night.cells[k]) w.night.cells[k] = clone(w.day.cells[k]);
    f(pic === 'night' ? w.night.cells[k] : w.day.cells[k]); return tidy(level, w);
  }
  /** A slice of the night that says the same as the day is no slice of its own. */
  function tidy(level, w) {
    w.night.cells = w.night.cells.map((b, k) => (b && JSON.stringify(b) === JSON.stringify(w.day.cells[k]) ? null : b));
    if (w.night.pins && chipOf(level).pins.every((p) => (w.night.pins[p] || '') === (w.day.pins[p] || ''))) w.night.pins = null;
    return w;
  }

  // ================================================================== the contract
  function lines(text) {
    return String(text).replace(/\r/g, '').replace(/[＝]/g, '=').replace(/[　]/g, ' ').split('\n').map((s, i) => ({ no: i + 1, s: s.replace(/#.*$/, '').trim() })).filter((x) => x.s);
  }
  const of = (level) => (chipOf(level).type === 'table' ? Table : Slices);
  /** A saved work that does not fit this chip (an old or a broken save) counts as an empty one. */
  const sane = (level, work) => (work && typeof work === 'object' && of(level).valid(level, work) ? work : of(level).empty(level));
  const engine = {
    empty: (level) => of(level).empty(level), sane,
    judge: (level, work) => of(level).judge(level, sane(level, work)),
    text: (level, work) => of(level).text(level, sane(level, work)),
    parse: (level, text) => of(level).parse(level, text),
    stars: (level) => ['size', 'speed'].map((k) => ({ label: T('star.' + chipOf(level).type + '.' + k, { n: level.par[k] }), name: T('metric.' + chipOf(level).type + '.' + k), limit: level.par[k] })),
    reached: (level, work, name) => of(level).reached(level, sane(level, work), name),
    look: (level, work) => of(level).look(level, sane(level, work)),
    probe: (level, work, pic, inputs) => of(level).probe(level, sane(level, work), pic, inputs),
    edit(level) { const e = of(level).edit, r = {}; Object.keys(e).forEach((k) => { r[k] = (lv, work, ...more) => e[k](lv, sane(lv, work), ...more); }); return r; },
    Table, Slices,
  };
  if (SPICE.Stage && SPICE.Stage.engine) SPICE.Stage.engine('fabric', engine);
  else (SPICE._stageEngines = SPICE._stageEngines || {}).fabric = engine;   // Node, without the frame: tools/design-v20/check.js

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
