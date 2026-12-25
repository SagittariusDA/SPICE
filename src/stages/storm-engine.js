/* SPICE — stages/storm-engine.js: a table against the time (tier 10 「FPGA」, fpga-3 and fpga-4; docs/DESIGN-v20-fpga.md §3).
 *
 * A counter picks the cell, so a row of the table is a pattern in time. Time runs down, one beat per row; the columns are what
 * the chip switches. Two shapes, level.storm.type:
 *   'gates'   (fpga-3, nanoseconds) each pin opens the gate to its capacitor in the beats whose cell is 1. The whole column
 *             comes later by the pin's line and by its delay setting. A stroke of lightning has to be cut into slices.
 *             work = { pins: [{ delay: 0, on: '001000' }, …] }
 *   'boards'  (fpga-4, numbers per beat) each cell says how wide the pulse is, 0 … 4, that a battery gets in that beat. Two
 *             batteries share a board, what is left over waits in the buffer.
 *             work = { cells: [[0, 0, 0, 0, 0, 0, 0, 0], …] }        one list per battery
 *
 * SPICE.Stage.engine('storm') has the functions of the contract (empty, judge, text, parse, stars, reached) and, for the view:
 *   look(level, work)   everything the view draws, as plain data (it is cheap: call it after every change)
 *   edit(level).*       pure: (level, work, …) → a new work
 * No DOM, no dependencies; the sentences are keys of src/i18n/zh-CN/fpga.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const T = (key, vars) => (SPICE.I18N ? SPICE.I18N.t('fpga.' + key, vars) : 'fpga.' + key + (vars ? ' ' + JSON.stringify(vars) : ''));
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const starsOf = (level, m) => (m.size <= level.par.size ? (m.speed <= level.par.speed ? 3 : 2) : 1);
  const of = (level) => (level.storm.type === 'gates' ? Gates : Boards);
  const verdict = (level, rows, metrics, say) => {
    const at = rows.findIndex((r) => !r.ok);
    return { passed: at < 0, stars: at < 0 ? starsOf(level, metrics) : 0, message: at < 0 ? '' : say(rows[at]), at: at < 0 ? null : at, metrics, rows };
  };
  function lines(text) {
    return String(text).replace(/\r/g, '').replace(/[＝]/g, '=').replace(/[　]/g, ' ').split('\n').map((s, i) => ({ no: i + 1, s: s.replace(/#.*$/, '').trim() })).filter((x) => x.s);
  }

  // ================================================================== gates over a stroke (fpga-3)
  const Gates = {
    empty: (level) => clone(level.start),
    valid: (level, w) => { const s = level.storm; return Array.isArray(w.pins) && w.pins.length === s.pins.length && w.pins.every((p) => !!p && Number.isInteger(p.delay) && p.delay >= 0 && p.delay < s.delays && typeof p.on === 'string' && p.on.length === s.beats && /^[01]+$/.test(p.on)); },
    /** The nanoseconds the sheet is long: the last beat, moved by the longest line and the largest delay. */
    span: (level) => { const s = level.storm; return s.beats * s.ns + Math.max(...s.pins.map((p) => p.line)) + s.delays - 1; },
    /** told[t]: the gate is told to be open; open[t]: it conducts (it needs `lag` ns after being told, and closes at once). */
    pin(level, work, k) {
      const s = level.storm, n = Gates.span(level), told = new Array(n).fill(0), open = new Array(n).fill(0), shift = s.pins[k].line + work.pins[k].delay;
      for (let b = 0; b < s.beats; b++) if (work.pins[k].on[b] === '1') for (let i = 0; i < s.ns; i++) told[b * s.ns + shift + i] = 1;
      for (let t = 0; t < n; t++) { let on = told[t]; for (let j = 1; j <= s.lag; j++) on = on && t >= j && told[t - j]; open[t] = on ? 1 : 0; }
      const windows = []; for (let t = 0; t < n; t++) if (told[t] && !(t && told[t - 1])) { let e = t; while (e < n && told[e]) e++; windows.push({ from: t, to: e }); }
      return { shift, told, open, windows };
    },
    /** One stroke against the plan. fail = the first thing that goes wrong: { kind: 'gap' | 'both' | 'idle' | 'full', t, pins } */
    stroke(level, plan, stroke) {
      const s = level.storm, n = plan[0].open.length, load = plan.map(() => 0), take = [], end = stroke.at + stroke.wave.length; let idle = 0, both = 0, fail = null;
      const bad = (kind, t, pins) => { if (!fail) fail = { kind, t, pins }; };
      for (let t = 0; t < n; t++) {
        const e = t >= stroke.at && t < end ? stroke.wave[t - stroke.at] : 0, on = []; plan.forEach((p, k) => { if (p.open[t]) on.push(k); });
        if (e && !on.length) bad('gap', t, []);
        both = on.length > 1 ? both + 1 : 0; if (both > s.both || on.length > 2) bad('both', t, on);
        idle = !e && on.length ? idle + 1 : 0; if (idle > s.idle) bad('idle', t, on);
        const r = plan.map(() => 0); on.forEach((k) => { r[k] = e / on.length; load[k] += r[k]; if (load[k] > s.cap) bad('full', t, [k]); });
        take.push(r);
      }
      for (let t = n; t < end; t++) bad('gap', t, []);
      return { ok: !fail, fail, load, peak: Math.max(...load), take, early: fail && fail.kind === 'idle' ? fail.t < stroke.at : false };
    },
    delays: (work) => work.pins.reduce((a, p) => a + p.delay, 0),
    look(level, work) {
      const plan = work.pins.map((p, k) => Gates.pin(level, work, k)), strokes = level.tests.map((t) => Object.assign({ name: t.name, at: t.at, wave: t.wave }, Gates.stroke(level, plan, t)));
      const bad = strokes.findIndex((x) => !x.ok), peak = Math.max(...strokes.map((x) => x.peak));
      return { span: Gates.span(level), pins: plan.map((p, k) => ({ id: level.storm.pins[k].id, line: level.storm.pins[k].line, delay: work.pins[k].delay, on: work.pins[k].on, shift: p.shift, windows: p.windows, open: p.open, load: Math.max(...strokes.map((x) => x.load[k])) })),
        strokes, first: bad, hardest: strokes.findIndex((x) => x.peak === peak), peak, delays: Gates.delays(work) };
    },
    judge(level, work) {
      const L = Gates.look(level, work), name = (k) => level.storm.pins[k].id;
      const rows = L.strokes.map((x, i) => ({ ok: x.ok, no: i + 1, name: x.name, at: x.at, peak: x.peak, load: x.load, fail: x.fail, early: x.early }));
      return verdict(level, rows, { size: L.delays, speed: L.peak }, (r) => T('gates.' + (r.fail.kind === 'idle' ? (r.early ? 'early' : 'late') : r.fail.kind),
        { no: r.no, name: T('stroke.' + r.name), at: r.at, t: r.fail.t, pins: r.fail.pins.map(name).join(T('and')), pin: r.fail.pins.length ? name(r.fail.pins[0]) : '', cap: level.storm.cap, idle: level.storm.idle }));
    },
    text(level, work) {
      const s = level.storm, L = ['# ' + T('text.gates', { ns: s.ns })], far = s.pins.filter((p) => p.line);
      if (far.length) L.push('# ' + T('text.line', { list: far.map((p) => p.id + ' +' + p.line + ' ns').join(T('sep')) }));
      work.pins.forEach((p, k) => L.push(s.pins[k].id + '  DELAY = ' + p.delay + '  OPEN = ' + p.on.replace(/(.{2})(?=.)/g, '$1 ')));
      return L.join('\n');
    },
    parse(level, text) {
      const s = level.storm, work = Gates.empty(level), errors = [];
      lines(text).forEach(({ no, s: l }) => {
        const m = /^(\w+)\s+DELAY\s*=\s*(\d+)\s+OPEN\s*=\s*([01\s]*)$/i.exec(l), k = m ? s.pins.findIndex((p) => p.id === m[1].toUpperCase()) : -1;
        if (k < 0) { errors.push({ line: no, message: T('parse.gates', { names: s.pins.map((p) => p.id).join(' ') }) }); return; }
        const bits = m[3].replace(/\s/g, '');
        if (+m[2] >= s.delays) errors.push({ line: no, message: T('parse.delay', { max: s.delays - 1 }) });
        else if (bits.length !== s.beats) errors.push({ line: no, message: T('parse.bits', { n: s.beats, got: bits.length }) });
        else work.pins[k] = { delay: +m[2], on: bits };
      });
      return { work: errors.length ? null : work, errors };
    },
    reached(level, work, name) {
      const L = Gates.look(level, work);
      if (name === 'opened') return L.pins.some((p) => p.windows.length);
      if (name === 'first') return L.strokes.every((x) => { let ok = true; for (let t = 0; t <= x.at; t++) { const on = L.pins.some((p) => p.open[t]); if (t === x.at ? !on : on && x.at - t > level.storm.idle) ok = false; } return ok; });
      if (name === 'covered') return L.strokes.every((x) => x.wave.every((e, i) => L.pins.some((p) => p.open[x.at + i])));
      if (name === 'delayed') return L.delays > 0;
      return false;
    },
    edit: {
      toggle(level, work, k, beat) { const w = clone(work), p = w.pins[k]; p.on = p.on.slice(0, beat) + (p.on[beat] === '1' ? '0' : '1') + p.on.slice(beat + 1); return w; },
      delay(level, work, k, n) { const w = clone(work), m = level.storm.delays; w.pins[k].delay = ((n % m) + m) % m; return w; },
    },
  };

  // ================================================================== boards, batteries, buffer (fpga-4)
  const Boards = {
    empty: (level) => clone(level.start),
    valid: (level, w) => { const s = level.storm; return Array.isArray(w.cells) && w.cells.length === s.cells.length && w.cells.every((r) => Array.isArray(r) && r.length === s.beats && r.every((x) => Number.isInteger(x) && x >= 0 && x <= s.wide)); },
    boardOf: (level, k) => level.storm.boards.findIndex((b) => b.cells.includes(level.storm.cells[k].id)),
    index: (level, id) => level.storm.cells.findIndex((c) => c.id === id),
    /** May battery k get w in this beat, by the rules that look at one cell alone? → null or the reason: 'reload' | 'sip' */
    barred(level, work, k, beat, w) {
      const s = level.storm, c = s.cells[k]; if (!w) return null;
      if (beat < s.boards[Boards.boardOf(level, k)].from) return 'reload';
      if (c.sips && w > 1 && work.cells[k].slice(0, beat).filter(Boolean).length < c.sips) return 'sip';
      return null;
    },
    look(level, work) {
      const s = level.storm, level0 = s.cells.map((c) => c.has), beats = []; let buf = 0, clicks = 0, peak = 0; const lv = level0.slice();
      level.tests.forEach((t, b) => {
        const boards = s.boards.map((bd) => { const w = bd.cells.map((id) => work.cells[Boards.index(level, id)][b]), both = w.filter(Boolean).length > 1, sum = w.reduce((a, x) => a + x, 0) + (both ? s.gap : 0); return { id: bd.id, sum, both, over: sum > s.wide, reload: b < bd.from }; });
        const used = work.cells.reduce((a, r) => a + r[b], 0), had = buf, left = buf + t.come - used, barred = [], full = [];
        work.cells.forEach((r, k) => { const why = Boards.barred(level, work, k, b, r[b]); if (why) barred.push({ k, why }); if (r[b]) clicks++; lv[k] += r[b]; if (r[b] && lv[k] > s.cells[k].size) full.push(k); });
        buf = Math.max(0, left); peak = Math.max(peak, buf);
        beats.push({ beat: b, come: t.come, had, used, left, short: left < 0, burst: left > s.cap, boards, barred, full, level: lv.slice() });
      });
      return { beats, cells: s.cells.map((c, k) => ({ id: c.id, size: c.size, has: c.has, got: work.cells[k].reduce((a, x) => a + x, 0), level: lv[k], ok: lv[k] === c.size, sips: c.sips || 0, pulses: work.cells[k].filter(Boolean).length })), clicks, peak, left: buf };
    },
    judge(level, work) {
      const s = level.storm, L = Boards.look(level, work), rows = L.beats.map((x) => {
        const over = x.boards.find((b) => b.over);
        const why = x.barred.length ? { kind: x.barred[0].why, k: x.barred[0].k } : over ? { kind: over.both ? 'share' : 'wide', board: over.id, sum: over.sum } : x.full.length ? { kind: 'over', k: x.full[0] } : x.short ? { kind: 'short' } : x.burst ? { kind: 'burst' } : null;
        return { ok: !why, beat: x.beat, come: x.come, used: x.used, had: x.had, left: x.left, level: x.level, why };
      });
      L.cells.forEach((c, k) => rows.push({ ok: c.ok, cell: c.id, level: c.level, size: c.size, why: c.ok ? null : { kind: 'empty', k } }));
      rows.push({ ok: L.clicks <= s.clicks, clicks: L.clicks, limit: s.clicks, why: L.clicks <= s.clicks ? null : { kind: 'clicks' } });
      return verdict(level, rows, { size: L.clicks, speed: L.peak }, (r) => T('boards.' + r.why.kind, { beat: r.beat, come: r.come, used: r.used, had: r.had, left: r.left, cap: s.cap,
        cell: r.why.k != null ? T('cell.' + s.cells[r.why.k].id) : '', board: r.why.board ? T('board.' + r.why.board) : '', sum: r.why.sum, wide: s.wide, level: r.why.k != null && r.level != null ? (Array.isArray(r.level) ? r.level[r.why.k] : r.level) : '', size: r.why.k != null ? s.cells[r.why.k].size : '', clicks: r.clicks, limit: s.clicks }));
    },
    text(level, work) {
      const s = level.storm, L = ['# ' + T('text.boards')];
      s.boards.forEach((b) => { L.push('[' + b.id + ']'); b.cells.forEach((id) => { const k = Boards.index(level, id); L.push(id + ' = ' + work.cells[k].join(' ') + '   # ' + T('text.need', { n: s.cells[k].size - s.cells[k].has })); }); });
      return L.join('\n');
    },
    parse(level, text) {
      const s = level.storm, work = Boards.empty(level), errors = [];
      lines(text).forEach(({ no, s: l }) => {
        if (/^\[\s*\w+\s*\]$/.test(l)) return;
        const m = /^(\w+)\s*=\s*([\d\s]*)$/.exec(l), k = m ? Boards.index(level, m[1].toUpperCase()) : -1;
        if (k < 0) { errors.push({ line: no, message: T('parse.boards', { names: s.cells.map((c) => c.id).join(' ') }) }); return; }
        const w = m[2].trim().split(/\s+/).filter(Boolean).map(Number);
        if (w.length !== s.beats || w.some((x) => x > s.wide)) errors.push({ line: no, message: T('parse.widths', { n: s.beats, max: s.wide }) }); else work.cells[k] = w;
      });
      return { work: errors.length ? null : work, errors };
    },
    reached(level, work, name) {
      const L = Boards.look(level, work);
      if (name === 'pulse') return L.clicks > 0;
      if (name === 'full') return L.cells.every((c) => c.ok);
      const c = L.cells.find((x) => x.id === name); return !!(c && c.ok);
    },
    edit: {
      /** A pulse of w quarters; the same width again takes it away. */
      put(level, work, k, beat, w) { const n = clone(work); n.cells[k][beat] = n.cells[k][beat] === w ? 0 : w; return n; },
      set(level, work, k, beat, w) { const n = clone(work); n.cells[k][beat] = Math.max(0, Math.min(level.storm.wide, w)); return n; },
    },
  };

  // ================================================================== the contract
  /** A saved work that does not fit this level (an old or a broken save) counts as an empty one. */
  const sane = (level, work) => (work && typeof work === 'object' && of(level).valid(level, work) ? work : of(level).empty(level));
  const engine = {
    empty: (level) => of(level).empty(level), sane,
    judge: (level, work) => of(level).judge(level, sane(level, work)),
    text: (level, work) => of(level).text(level, sane(level, work)),
    parse: (level, text) => of(level).parse(level, text),
    stars: (level) => ['size', 'speed'].map((k) => ({ label: T('star.' + level.storm.type + '.' + k, { n: level.par[k] }), name: T('metric.' + level.storm.type + '.' + k), limit: level.par[k] })),
    reached: (level, work, name) => of(level).reached(level, sane(level, work), name),
    look: (level, work) => of(level).look(level, sane(level, work)),
    edit(level) { const e = of(level).edit, r = {}; Object.keys(e).forEach((k) => { r[k] = (lv, work, ...more) => e[k](lv, sane(lv, work), ...more); }); return r; },
    Gates, Boards,
  };
  if (SPICE.Stage && SPICE.Stage.engine) SPICE.Stage.engine('storm', engine);
  else (SPICE._stageEngines = SPICE._stageEngines || {}).storm = engine;   // Node, without the frame: tools/design-v20/check.js

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
