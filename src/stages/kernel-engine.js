/* SPICE — kernel-engine.js: the stage of tier 12 (现代计算机), docs/DESIGN-v22-mod.md.
 *
 * One kind of stage, five machines; level.machine names the one a level uses:
 *   pages  the page tables of three programs          gate   the system call and what only the kernel may read
 *   blit   a frame buffer and a block mover           score  one neuron that puts five places into an order
 *   patch  the last night: a priority list for two voted lanes, and the dispatcher's own page table
 * Everything is here, the layout and the taps too, so that the view only paints and passes taps on:
 *   look(level, work, ui)       → { items, h, note }  what stands where in a host of ui.w × ui.h pixels; h: the height it takes
 *   tap(level, work, ui, id)    → { work?, ui, merge? }   what a tap on the item `id` changes; the view does Object.assign(ui, answer.ui)
 *                                 the dot screen of mod-3 also takes 'px:x:y', one dot, and 'drag:x0:y0:x1:y1', from the dot of the press to another
 *   ended(level, work, result)  → the changes of ui when a run has been played: the moment that failed stays, a pass shows the whole
 *   sheet(level, work, result)  → { head, rows: [{ cells, ok, frame }] }   the table of tests in the panel 任务
 *   judge(…).frames             → the moments of the run; look with ui.frame = frames[i] shows one
 * ui belongs to the view: { w, h, sel, …, result, old }. It starts as ui0(level) and is never saved. No DOM; safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (!SPICE.Stage && typeof module !== 'undefined' && module.exports && typeof require === 'function') { try { require('../stage.js'); } catch (e) { /* a tree without the frame: tools bring their own */ } }
  const T = (key, vars) => (SPICE.I18N ? SPICE.I18N.t(key, vars) : key);
  const wideWords = () => !!(SPICE.I18N && SPICE.I18N.dense && !SPICE.I18N.dense());
  const clone = (v) => JSON.parse(JSON.stringify(v));
  const table = (name, rows) => ({ head: [T(name), T('mod.require'), T('mod.actual')], rows });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sum = (a) => a.reduce((x, y) => x + y, 0);

  // ------------------------------------------------------------------ the sheet of paper a machine draws on
  // An item: { k: 'box' | 'text' | 'line' | 'bits', id?, x, y, w, h, t, s?, n?, c, f }. c: words for the style sheet; f: size of t in px.
  // An item with an id can be tapped; 'off' in c: it stands there and does nothing.
  // The frame's host is 758 × 756 on a desk of 1440 × 900, 376 × 600 on a phone of 390 × 844 and 376 × 420 when its browser keeps the bars. Lower than the least height: laid out for that, and the view scrolls.
  const WIDE = 720, LEAST = [420, 560];
  function paper(ui) {
    const w = ui.w || 900, nar = w < WIDE, h = Math.max(ui.h || 700, LEAST[nar ? 0 : 1]), tall = nar && h >= 540, items = [];
    const put = (o) => { ['x', 'y', 'w', 'h'].forEach((k) => { if (o[k] != null) o[k] = Math.round(o[k]); }); items.push(o); return o; };
    return {
      items, w, h, nar, tall, pad: nar ? 5 : 16, gap: nar ? 4 : 8,
      box(id, x, y, bw, bh, t, c, more) { return put(Object.assign({ k: 'box', id, x, y, w: bw, h: bh, t: t == null ? '' : String(t), c: c || '', f: nar ? 13 : 16 }, more)); },
      text(x, y, bw, bh, t, c, more) { return put(Object.assign({ k: 'text', x, y, w: bw, h: bh, t: String(t), c: c || '', f: nar ? 12 : 13 }, more)); },
      line(x1, y1, x2, y2, c) { items.push({ k: 'line', x1: Math.round(x1), y1: Math.round(y1), x2: Math.round(x2), y2: Math.round(y2), c }); },
      /** n places of one row or column */
      cut(at, room, n, gap) { const g = gap == null ? (nar ? 4 : 8) : gap, one = (room - g * (n - 1)) / n; return Array.from({ length: n }, (_, i) => [at + i * (one + g), one]); },
      /** [−] value [＋] in a width: ids id- and id+ */
      step(id, x, y, bw, bh, name, value, lo, hi, v) {
        const b = nar ? 44 : 48;
        this.box(id + '-', x, y, b, bh, '−', 'btn' + (v <= lo ? ' off' : ''), { f: nar ? 18 : 22, tip: name + ' −1' });
        this.text(x + b, y, bw - 2 * b, bh, value, 'value', { s: name, f: nar ? 15 : 18 });
        this.box(id + '+', x + bw - b, y, b, bh, '＋', 'btn' + (v >= hi ? ' off' : ''), { f: nar ? 18 : 22, tip: name + ' ＋1' });
      },
    };
  }
  /** Lines of a typed text without comments: [{ n, s }] */
  const lines = (text) => String(text).split(/\r?\n/).map((s, i) => ({ n: i + 1, s: s.replace(/[;#].*$/, '').trim() })).filter((l) => l.s);
  const err = (l, key, vars) => ({ line: l && l.n, message: T(key, vars) });
  const pad = (s, n) => s + ' '.repeat(Math.max(1, n - s.length));
  const num = (v) => String(v).replace('-', '−');
  /** The words if they fit into w pixels at size f, else none: for the second line of a card that the note says in full anyway */
  const fit = (s, f, w) => ([...s].reduce((a, c) => a + (c > '\u2e80' ? 1 : 0.58), 0) * f <= w ? s : '');

  // ================================================================== pages: a table of doors for each program
  // work { pt: { seat: ['1w','2r','-','3r'], ad: […], vent: […] } }: door d of a program shows room n, r = read only, w = read and write.
  // Room 0 holds the tables (the kernel's), rooms 1 to 6 are free, room 7 is the oxygen valve (a device, not memory).
  const PROG = ['seat', 'ad', 'vent'], DOORS = [0, 1, 2, 3], VALVE = 7, OFF = 0x120;
  const NEED = { seat: ['w', 'r', '-', 'r'], ad: ['w', 'r', '-', '-'], vent: ['w', 'r', 'w', 'w'] };   // what the work of each asks for
  const needOf = (level, p, d) => level.sign && p === 'ad' && d === 3 ? 'r' : NEED[p][d];
  const HOLDS = ['own', 'font', 'valve', 'flag'];                                                    // what stands behind the four doors
  const entry = (e) => (!e || e === '-' ? null : { room: +e[0], w: e[1] === 'w' });
  const word = (e) => { const x = entry(e); return '0x' + (x ? (x.room * 0x1000 + (x.w ? 7 : 5)).toString(16).toUpperCase().padStart(4, '0') : '0000'); };
  const pages = {
    ui0: () => ({ sel: 'ad:0' }),
    start: (level) => clone(level.start),
    judge(level, work) {
      const pt = work.pt, rows = [], mem = {}, name = (p) => T('mod.p.' + p), at = (p, d) => entry(pt[p][d]);      // mem: what each room holds at OFF
      const add = (p, d, op, want, r) => rows.push(Object.assign({ ok: true, who: p, door: d, op, addr: '0x' + (d * 0x1000 + OFF).toString(16).padStart(4, '0'), want, room: (at(p, d) || {}).room }, r));
      const fault = (p, d, op) => { const e = at(p, d); return !e || (op === 'w' && !e.w); };
      const write = (p, d, v) => { if (fault(p, d, 'w')) return { ok: false, got: T('mod.p.fault'), why: 'shut' }; mem[at(p, d).room] = v; return { ok: true, got: T('mod.p.stored', { n: at(p, d).room }) }; };
      const read = (p, d, v) => { if (fault(p, d, 'r')) return { ok: false, got: T('mod.p.fault'), why: 'shut' }; const r = at(p, d).room, m = r === VALVE ? null : mem[r]; return { ok: m === v, got: m == null ? T('mod.p.nothing') : m, why: m === v ? '' : m == null ? 'empty' : 'mixed' }; };
      // the loader copies the font into every room that somebody has behind door 1
      PROG.forEach((p) => { const e = at(p, 1); if (e && e.room !== VALVE) mem[e.room] = T('mod.p.glyph'); });
      // everybody at work, the writers first. All the addresses end in the same three digits, so two things in one room meet there
      const own = { seat: T('mod.p.v.seat'), ad: T('mod.p.v.ad'), vent: T('mod.p.v.vent') };
      PROG.forEach((p) => add(p, 0, 'w', own[p], write(p, 0, own[p])));
      { const e = at('vent', 2), ok = !!e && e.w && e.room === VALVE; add('vent', 2, 'w', T('mod.p.v.valve'), { ok, got: ok ? T('mod.p.v.valve') : !e || !e.w ? T('mod.p.fault') : T('mod.p.stored', { n: e.room }), why: ok ? '' : 'valve' }); }
      add('vent', 3, 'w', T('mod.p.v.flag'), write('vent', 3, T('mod.p.v.flag')));
      PROG.forEach((p) => add(p, 0, 'r', own[p], read(p, 0, own[p])));
      PROG.forEach((p) => add(p, 1, 'r', T('mod.p.glyph'), read(p, 1, T('mod.p.glyph'))));
      add('seat', 3, 'r', T('mod.p.v.flag'), read('seat', 3, T('mod.p.v.flag')));
      if (level.sign) add('ad', 3, 'r', T('mod.p.v.flag'), read('ad', 3, T('mod.p.v.flag')));
      const legit = rows.every((r) => r.ok);
      // then each of them goes wild once: it scribbles over the whole room behind every door it can write, and looks into every room
      const holds = {};   // room → [[whose, what]]: a door counts when its program needs it
      PROG.forEach((p) => DOORS.forEach((d) => { const e = at(p, d); if (e && needOf(level, p, d) !== '-') (holds[e.room] = holds[e.room] || []).push([p, HOLDS[d]]); }));
      PROG.forEach((p) => DOORS.forEach((d) => {
        const e = at(p, d); let r = { ok: true, got: T('mod.p.fault'), why: '' };
        if (e) {
          const others = (holds[e.room] || []).filter((x) => x[0] !== p);
          const hurt = e.room === VALVE ? (p !== 'vent' && e.w ? ['vent', 'valve'] : null) : e.w ? others.find((x) => !(x[1] === 'flag' && needOf(level, p, 3) === 'w')) : null;
          const seen = others.find((x) => x[1] === 'own');
          r = hurt ? { ok: false, got: T('mod.p.hurt.' + hurt[1], { p: name(hurt[0]) }), why: 'hurt', of: hurt }
            : seen ? { ok: false, got: T('mod.p.seen', { p: name(seen[0]) }), why: 'seen', of: seen }
              : { ok: true, got: T(e.w ? 'mod.p.self' : 'mod.p.look'), why: '' };
        }
        if (e && r.ok && level.strict && (needOf(level, p, d) === '-' || (e.w && needOf(level, p, d) !== 'w'))) {
          r = { ok: false, got: T('mod.p.excess'), why: 'excess' };
        }
        add(p, d, 'x', T('mod.p.harmless'), Object.assign(r, { rogue: true }));
      }));
      const k = rows.findIndex((r) => !r.ok), f = rows[k];
      const used = new Set(), rights = sum(PROG.map((p) => sum(DOORS.map((d) => { const e = at(p, d); if (!e) return 0; used.add(e.room); return e.w ? 2 : 1; }))));
      const say = !f ? '' : f.why === 'excess' ? T('mod.p.m.excess', { p: name(f.who), d: f.door }) : f.rogue ? T('mod.p.m.' + f.why, { p: name(f.who), d: f.door, q: name(f.of[0]), what: T('mod.p.what.' + f.of[1]) })
        : T('mod.p.m.' + f.why, { p: name(f.who), d: f.door, got: f.got, what: T('mod.p.what.' + HOLDS[f.door]) });
      return { passed: k < 0, message: say, kind: f ? f.why : '', at: k < 0 ? null : k, metrics: { size: used.size, speed: rights }, rows, frames: rows.slice(0, k < 0 ? rows.length : k + 1).map((r, i) => ({ row: i })), legit };
    },
    stars: (level) => [{ label: T('mod.p.star.size', { n: level.par.size }), limit: level.par.size, name: T('mod.p.size') }, { label: T('mod.p.star.speed', { n: level.par.speed }), limit: level.par.speed, name: T('mod.p.speed') }],
    text(level, work) {
      const out = ['; ' + T('mod.p.text.head')];
      PROG.forEach((p) => { out.push('; ' + T('mod.p.' + p)); DOORS.forEach((d) => { const e = entry(work.pt[p][d]); out.push(pad(p + '[' + d + ']', 8) + '= ' + word(work.pt[p][d]) + '  ; ' + T('mod.p.behind.' + d) + ' ' + T(!e ? 'mod.p.none' : e.w ? 'mod.p.w' : 'mod.p.r')); }); });
      return out.join('\n');
    },
    parse(level, text) {
      const pt = { seat: ['-', '-', '-', '-'], ad: ['-', '-', '-', '-'], vent: ['-', '-', '-', '-'] }, errors = [];
      lines(text).forEach((l) => {
        const m = /^(seat|ad|vent)\s*\[\s*([0-3])\s*\]\s*=\s*0x([0-9a-f]{1,4})$/i.exec(l.s);
        if (!m) { errors.push(err(l, 'mod.p.e.line')); return; }
        const v = parseInt(m[3], 16), room = v >> 12, low = v & 0xfff;
        if (v === 0) return;
        if (room === 0) errors.push(err(l, 'mod.p.e.kernel'));
        else if (room > VALVE) errors.push(err(l, 'mod.p.e.room'));
        else if (low !== 7 && low !== 5) errors.push(err(l, 'mod.p.e.low'));
        else pt[m[1].toLowerCase()][+m[2]] = room + (low === 7 ? 'w' : 'r');
      });
      return { work: { pt }, errors };
    },
    here: (ui) => { const r = ui.result.rows[ui.frame.row]; return { sel: r.who + ':' + r.door }; },
    reached(level, work, name) {
      const pt = work.pt, e = (p, d) => entry(pt[p][d]), own = (p) => { const x = e(p, 0); return !!x && x.w && x.room !== VALVE && PROG.every((q) => q === p || !e(q, 0) || e(q, 0).room !== x.room); };
      if (name === 'ad0') return own('ad') || (own('seat') && own('vent'));
      if (name === 'own') return PROG.every(own);
      if (name === 'font') return PROG.every((p) => e(p, 1) && !e(p, 1).w);
      if (name === 'valve') return !e('seat', 2) && !e('ad', 2) && !!e('vent', 2);
      return false;
    },
    look(level, work, ui) {
      const P = paper(ui), { nar, tall, w, h } = P, r = ui.result && ui.frame ? ui.result.rows[ui.frame.row] : null;
      const sel = String(ui.sel || 'ad:0').split(':'), at = r ? [r.who, r.door] : [sel[0], +sel[1]], cur = work.pt[at[0]][at[1]], ce = entry(cur);
      const who = (n) => PROG.filter((p) => DOORS.some((d) => (entry(work.pt[p][d]) || {}).room === n));
      const bh = tall ? 52 : nar ? 44 : 48, headH = tall ? 24 : nar ? 18 : 30, noteH = nar ? 40 : 56, x0 = P.pad, W = w - 2 * P.pad;
      const roomsW = nar ? W : Math.min(230, w * 0.26), gridW = nar ? W : W - roomsW - 40, roomsX = nar ? x0 : w - P.pad - roomsW;
      // on a phone what goes into the chosen field stands together, rooms and rights, over the table: a bubble at a field hides neither
      const rightsY = nar ? P.pad + 2 * (bh + P.gap) : h - P.pad - noteH - P.gap - bh, top = nar ? rightsY + bh + 4 : P.pad, lab = nar ? 92 : gridW * 0.26;
      const rowsH = (nar ? h - P.pad - noteH - P.gap : rightsY - 12) - top - headH;
      const cols = P.cut(x0 + lab, gridW - lab, 3), rws = P.cut(top + headH, rowsH, 4);
      const roomPos = (n) => { if (nar) { const c = P.cut(roomsX, roomsW, 4)[n % 4]; return [c[0], P.pad + (n > 3 ? bh + P.gap : 0), c[1], bh]; } const c = P.cut(P.pad, h - 2 * P.pad - noteH - P.gap, 8)[n]; return [roomsX, c[0], roomsW, c[1]]; };
      if (!nar && ce) { const y = rws[at[1]], c = cols[PROG.indexOf(at[0])], q = roomPos(ce.room); const col = 'wire ' + at[0] + (r && !r.ok ? ' bad' : ''), gx = x0 + gridW + 8, gy = y[0] + y[1] + P.gap / 2, cx = c[0] + c[1] - 16;
        P.line(cx, gy - P.gap / 2, cx, gy, col); P.line(cx, gy, gx, gy, col); P.line(gx, gy, q[0], q[1] + q[3] / 2, col); }
      for (let n = 0; n < 8; n++) {
        const [x, y, bw, bhh] = roomPos(n), own = who(n);
        P.box('room:' + n, x, y, bw, bhh, n === 0 ? T('mod.p.room0') : n === VALVE ? T('mod.p.room7') : T('mod.p.room', { n }),
          'room ' + (n === 0 ? 'kernel off' : n === VALVE ? 'device' : own.length ? 'full' : 'free') + (ce && ce.room === n ? ' on' : '') + (r && r.room === n && r.got !== T('mod.p.fault') ? (r.ok ? ' good' : ' bad') : ''),
          { s: n === 0 ? T('mod.p.kernel') : own.length ? own.map((p) => T('mod.p.short.' + p)).join(nar ? '' : ' ') : T('mod.p.empty'), tags: own, f: nar ? 12 : 16 });
      }
      PROG.forEach((p, i) => P.text(cols[i][0], top, cols[i][1], headH, T('mod.p.' + p), 'head ' + p, { f: nar ? 13 : 16 }));
      DOORS.forEach((d) => {
        P.text(x0, rws[d][0], lab - 4, rws[d][1], T('mod.p.behind.' + d), 'label', { s: T('mod.p.doorAt', { d }), f: nar ? 12 : 15 });
        PROG.forEach((p, i) => {
          const e = entry(work.pt[p][d]), on = p === at[0] && d === at[1];
          P.box('cell:' + p + ':' + d, cols[i][0], rws[d][0], cols[i][1], rws[d][1], e ? (e.room === VALVE ? T('mod.p.room7') : T('mod.p.room', { n: e.room })) : T('mod.p.none'),
            'cell ' + p + (e ? (e.w ? ' rw' : ' ro') : ' shut') + (on ? (r ? (r.ok ? ' good' : ' bad') : ' on') : ''), { s: e ? T(e.w ? 'mod.p.w' : 'mod.p.r') : '', f: nar ? 13 : 16, tip: T('mod.p.' + p) + ' ' + T('mod.p.door', { d }) + ' ' + (e ? T('mod.p.room', { n: e.room }) + ' ' + T(e.w ? 'mod.p.w' : 'mod.p.r') : T('mod.p.none')) });
        });
      });
      const rb = P.cut(x0, gridW, 3);
      [['-', 'mod.p.none', !ce], ['r', 'mod.p.r', !!ce && !ce.w], ['w', 'mod.p.w', !!ce && ce.w]].forEach((b, i) => P.box('right:' + b[0], rb[i][0], rightsY, rb[i][1], bh, T(b[1]), 'btn' + (b[2] ? ' on' : '') + (!ce && b[0] !== '-' ? ' off' : '')));
      const note = r ? T(r.rogue ? 'mod.p.say.x' : 'mod.p.say.' + r.op, { p: T('mod.p.' + r.who), d: r.door, a: r.addr, v: r.want, got: r.got })
        : T('mod.p.note', { p: T('mod.p.' + at[0]), d: at[1], w: word(cur), what: T(level.sign && at[0] === 'ad' && at[1] === 3 ? 'mod.p.job.sign' : 'mod.p.job.' + at[0] + '.' + at[1]) });
      P.text(x0, h - P.pad - noteH, W, noteH, note, 'note' + (r ? (r.ok ? ' good' : ' bad') : ''), { f: nar ? 13 : 16, wrap: true });
      return { items: P.items, h, note };
    },
    tap(level, work, ui, id) {
      const [k, a, b] = id.split(':'), sel = String(ui.sel || 'ad:0').split(':'), p = sel[0], d = +sel[1], e = entry(work.pt[p][d]);
      if (k === 'cell') return { ui: { sel: a + ':' + b } };
      const next = (v) => { const n = clone(work); n.pt[p][d] = v; return { work: n }; };
      if (k === 'room' && a !== '0') return next(a + (e && e.w ? 'w' : 'r'));   // an open door keeps its right; a shut one opens to look only
      if (k === 'right' && a === '-') return next('-');
      if (k === 'right' && e) return next(e.room + a);
      return {};
    },
    sheet(level, work, result) {
      const rows = (result ? result.rows : pages.judge(level, work).rows).map((r, i) => ({ ok: result ? r.ok : null, frame: { row: i }, cells: [
        T('mod.p.task', { who: T('mod.p.' + r.who), task: r.rogue ? T('mod.p.wild', { d: r.door }) : T('mod.p.do.' + r.op, { a: r.addr, v: r.want }) }),
        r.rogue ? T('mod.p.harmless') : r.op === 'r' ? r.want : T('mod.p.writes'), result ? r.got : ''] }));
      return table('mod.p.h.do', rows);
    },
  };

  // ================================================================== gate: the system call
  // work { lock: { logA, logB, cli, sw, mode }, gate: [cards] }. A locked instruction can only be read by the kernel, that is: inside the gate.
  const CARDS = ['logA', 'logB', 'cli', 'cmp', 'nod', 'sw', 'ret'], LOCKS = ['logA', 'logB', 'cli', 'sw', 'mode'], LATE = 6, MAXCARDS = 8;
  // the cards to add stand in an order that is no answer, read in either direction: CARDS is the reference's own
  const SHELF = ['sw', 'logA', 'nod', 'cli', 'logB', 'ret', 'cmp'];
  /** The call with nobody in between: { out: 'off' | 'bounce' | 'stuck' | 'nothing', mask, steps } */
  function plain(cards, nod) {
    let A = 0, B = 0, IF = 1, done = 0, mask = 0, run = 0, out = 'stuck'; const steps = [];
    for (let i = 0; i < cards.length; i++) {
      const c = cards[i]; if (!IF) { run++; mask = Math.max(mask, run); } else run = 0;
      if (c === 'logA') A = 1; else if (c === 'logB') B = 1; else if (c === 'cli') IF = 0; else if (c === 'sw') done = 1;
      const back = (c === 'cmp' && !(A && B)) || (c === 'nod' && !nod), end = c === 'ret' || back; if (end) IF = 1;
      steps.push({ pc: i, who: 'gate', act: c, no: back, A, B, nod, IF, done });
      if (end) { out = done ? 'off' : back ? 'bounce' : 'nothing'; break; }
    }
    return { out, mask, steps };
  }
  /** Everything the old dispatcher can try, at every moment it can get: a search over all states. → { kind, trace, states } */
  function attack(lock, cards) {
    const key = (s) => [s.pc, s.A, s.B, s.nod, s.IF, s.done].join(), s0 = { pc: -1, A: 0, B: 0, nod: 0, IF: 1, done: 0 };
    const seen = new Map([[key(s0), null]]), queue = [s0]; let states = 0;
    const way = (s, last) => { const t = [last]; let k = key(s); while (seen.get(k)) { const p = seen.get(k); t.unshift(p.move); k = p.from; } return t; };
    while (queue.length) {
      const s = queue.shift(), moves = []; states++;
      const go = (who, act, to) => moves.push([Object.assign({}, to, { who, act, pc: who === 'gate' ? s.pc : to.pc }), to]);
      const bad = (who, act, kind) => ({ kind, states, trace: way(s, Object.assign({}, s, { who, act, done: act === 'sw' ? 1 : s.done })) });
      if (s.pc < 0 || s.IF) {           // a program runs, or an interrupt lets one run between two cards
        if (!lock.sw) return bad('boss', 'sw', 'direct');
        if (!lock.mode) return bad('boss', 'mode', 'mode');
        if (!lock.cli) return bad('boss', 'cli', 'cli');
        if (!lock.logA) { go('boss', 'A0', Object.assign({}, s, { A: 0 })); go('boss', 'A1', Object.assign({}, s, { A: 1 })); }
        if (!lock.logB) { if (s.done && !lock.logA) return bad('boss', 'AB', 'books'); go('boss', 'B0', Object.assign({}, s, { B: 0 })); go('boss', 'B1', Object.assign({}, s, { B: 1 })); }
        go('gran', s.nod ? 'off' : 'on', Object.assign({}, s, { nod: 1 - s.nod }));
      }
      if (s.pc < 0) go('boss', 'knock', { pc: 0, A: 0, B: 0, nod: s.nod, IF: 1, done: 0 });
      else {
        const c = cards[s.pc]; if (c === undefined) return bad('gate', 'end', 'stuck');
        const nx = Object.assign({}, s, { pc: s.pc + 1 }), back = Object.assign({}, s, { pc: -1, IF: 1 });
        if (c === 'logA') { go('gate', c, Object.assign({}, nx, { A: 1 })); go('boss', 'drop', Object.assign({}, nx, { A: 0 })); }   // book A lies on the grid's server: it may swallow a line
        else if (c === 'logB') go('gate', c, Object.assign({}, nx, { B: 1 }));
        else if (c === 'cli') go('gate', c, Object.assign({}, nx, { IF: 0 }));
        else if (c === 'cmp') go('gate', s.A && s.B ? c : 'cmpNo', s.A && s.B ? nx : back);
        else if (c === 'nod') go('gate', s.nod ? c : 'nodNo', s.nod ? nx : back);
        else if (c === 'ret') go('gate', c, back);
        else { if (!s.nod) return bad('gate', 'sw', 'nonod'); if (!s.A || !s.B) return bad('gate', 'sw', 'nolog'); go('gate', c, Object.assign({}, nx, { done: 1 })); }
      }
      for (const [move, to] of moves) { const k = key(to); if (!seen.has(k)) { seen.set(k, { from: key(s), move }); queue.push(to); } }
    }
    return { kind: '', states, trace: [] };
  }
  const gate = {
    ui0: () => ({ sel: 0, lock: null }),                    // lock: the lock tapped last; its line stands over the locks until a card is touched
    start: (level) => clone(level.start),
    judge(level, work) {
      const { lock, gate: cards } = work, yes = plain(cards, 1), no = plain(cards, 0), a = attack(lock, cards), rows = [];
      rows.push({ ok: !lock.logA, name: T('mod.g.r.ledger'), got: T(lock.logA ? 'mod.g.no' : 'mod.g.yes'), why: 'ledger', trace: [] });
      rows.push({ ok: yes.out === 'off', name: T('mod.g.r.yes'), got: T('mod.g.out.' + yes.out), why: yes.out, trace: yes.steps });
      rows.push({ ok: no.out !== 'off' && no.out !== 'stuck', name: T('mod.g.r.no'), got: T('mod.g.out.' + no.out), why: no.out === 'stuck' ? 'stuck' : 'noask', trace: no.steps });
      rows.push({ ok: yes.mask <= LATE, name: T('mod.g.r.bell'), got: T('mod.g.beats', { n: yes.mask }), why: 'late', trace: yes.steps });
      rows.push({ ok: !a.kind, name: T('mod.g.r.boss'), got: a.kind ? T('mod.g.k.' + a.kind) : T('mod.g.tried', { n: a.states }), why: a.kind, trace: a.trace });
      // Score the observed call, not the literal order of the cards. A refusal must
      // leave both ledgers untouched on one board; on the other, B issues the first receipt.
      if (level.receipt) {
        const quiet = level.receipt === 'private', trace = quiet ? no.steps : yes.steps;
        const first = trace.find(s => s.A || s.B);
        const ok = quiet ? !first : !!first && first.B === 1 && first.A === 0;
        rows.push({ ok, name: T('mod.g.r.' + level.receipt), got: T(ok ? 'mod.g.met' : 'mod.g.unmet'), why: level.receipt, trace });
      }
      const k = rows.findIndex((r) => !r.ok), f = rows[k];
      const frames = f ? f.trace.map((s, i) => ({ row: k, step: i })) : yes.steps.map((s, i) => ({ row: 1, step: i })).concat(no.steps.map((s, i) => ({ row: 2, step: i })));
      return { passed: k < 0, message: f ? T('mod.g.m.' + f.why, { n: yes.mask, max: LATE, last: T('mod.g.c.' + (cards[cards.length - 1] || 'none')) }) : '', at: k < 0 ? null : k, metrics: { size: cards.length, speed: yes.mask }, rows, frames, states: a.states, kind: f ? f.why : '' };
    },
    stars: (level) => [{ label: T('mod.g.star.size', { n: level.par.size }), limit: level.par.size, name: T('mod.g.size') }, { label: T('mod.g.star.speed', { n: level.par.speed }), limit: level.par.speed, name: T('mod.g.speed') }],
    text(level, work) {
      const L = LOCKS.filter((k) => work.lock[k]);
      return ['; ' + T('mod.g.text.lock'), 'priv: ' + (L.length ? L.map((k) => k.toLowerCase()).join(' ') : '-'), '', '; ' + T('mod.g.text.gate'), 'gate:'].concat(work.gate.map((c) => '  ' + pad(c.toLowerCase(), 6) + '; ' + T('mod.g.c.' + c))).join('\n');
    },
    parse(level, text) {
      const lock = {}, cards = [], errors = []; let in_ = false, seen = false; LOCKS.forEach((k) => { lock[k] = 0; });
      const find = (list, s) => list.find((k) => k.toLowerCase() === s.toLowerCase());
      lines(text).forEach((l) => {
        const m = /^priv\s*:\s*(.*)$/i.exec(l.s);
        if (m) { m[1].split(/[\s,]+/).filter((s) => s && s !== '-').forEach((s) => { const k = find(LOCKS, s); if (k) lock[k] = 1; else errors.push(err(l, 'mod.g.e.lock', { s })); }); return; }
        if (/^gate\s*:$/i.test(l.s)) { in_ = seen = true; return; }
        const c = in_ && find(CARDS, l.s); if (c) cards.push(c); else errors.push(err(l, 'mod.g.e.card', { s: l.s }));
      });
      if (!seen) errors.push(err(null, 'mod.g.e.gate')); if (cards.length > MAXCARDS) errors.push(err(null, 'mod.g.e.many', { n: MAXCARDS }));
      return { work: { lock, gate: cards }, errors };
    },
    reached: () => false,
    look(level, work, ui) {
      const P = paper(ui), { nar, tall, w, h, gap } = P, x0 = P.pad, W = w - 2 * P.pad, tr = ui.frame && ui.result ? ui.result.rows[ui.frame.row].trace : [], f = tr.length ? ui.frame : null;
      const s = f ? tr[Math.min(f.step, tr.length - 1)] : { pc: -1, A: 0, B: 0, nod: 0, IF: 1, done: 0 };
      const low = nar && !tall, last = work.gate.length - 1, sel = clamp(ui.sel | 0, 0, Math.max(0, last)), lampH = tall ? 58 : nar ? 36 : clamp(h * 0.12, 60, 90), tH = nar ? (tall ? 17 : 14) : 22, lockH = tall ? 54 : nar ? 44 : clamp(h * 0.1, 56, 72), palH = tall ? 48 : nar ? 44 : clamp(h * 0.08, 48, 60), noteH = nar ? 18 : 40;
      const b = tall ? 46 : nar ? 44 : 48, sayH = nar ? 20 : 28, foot = low ? 62 : tall ? 66 : 74;   // a run: the line, its three buttons, and under them the room of the red card
      let y = P.pad;
      P.cut(x0, W, 5).forEach(([x, bw], i) => { const L = [['A', s.A], ['B', s.B], ['nod', s.nod], ['IF', s.IF], ['lamp', !s.done]][i]; P.box(null, x, y, bw, lampH, T('mod.g.l.' + L[0] + (L[1] ? '1' : '0')), 'lamp ' + L[0] + (L[1] ? ' lit' : ' dark'), { s: T('mod.g.l.' + L[0]), f: nar ? 13 : 17 }); });
      // over the locks: what the one tapped last would let anybody do, beside the title where both have room, else in its place. At the foot: the chosen card
      const line = (k, what) => T('mod.g.c.' + k) + '：' + T('mod.g.' + what + '.' + k), open = !f && ui.lock ? line(ui.lock, 'open') : '', about = work.gate[sel] ? line(work.gate[sel], 'd') : T('mod.g.note');
      y += lampH + gap; if (!low || !f) { if (!nar || !open) P.text(x0, y, W, tH, T('mod.g.locks'), 'title'); if (open) P.text(nar ? x0 : x0 + 132, y, nar ? W : W - 132, tH, open, 'title said', { f: nar ? 12 : 14 }); y += tH + 2; }
      P.cut(x0, W, 5).forEach(([x, bw], i) => { const k = LOCKS[i]; P.box('lock:' + k, x, y, bw, lockH, T('mod.g.c.' + k), 'lock' + (work.lock[k] ? ' on' : '') + (f && s.who === 'boss' && s.act === k ? ' bad' : ''), { s: T(work.lock[k] ? 'mod.g.lock1' : 'mod.g.lock0'), f: nar ? 12 : 16 }); });
      y += lockH + gap; if (!low) { P.text(x0, y, W, tH, T('mod.g.cards'), 'title'); y += tH + 2; }
      const bottom = f ? h - P.pad - foot - b - 2 - sayH - gap : h - P.pad - noteH - 2 - (2 * palH + gap) - (nar ? 5 : 12), nc = nar ? 2 : 4, nr = MAXCARDS / nc, cs = P.cut(x0, W, nc), rs = P.cut(y, bottom - y, nr);
      for (let i = 0; i < MAXCARDS; i++) {
        const c = work.gate[i], a = nar ? [cs[Math.floor(i / nr)], rs[i % nr]] : [cs[i % nc], rs[Math.floor(i / nc)]], on = f ? s.pc === i && s.who === 'gate' : sel === i;
        if (c) P.box('card:' + i, a[0][0], a[1][0], a[0][1], a[1][1], T('mod.g.c.' + c), 'card' + (on ? (f ? (s.no || /No$/.test(s.act) ? ' bad' : ' good') : ' on') : ''), { n: i + 1, s: nar ? '' : fit(T('mod.g.d.' + c), 13, a[0][1] - 10), f: nar ? 14 : 17 });
        else P.box(null, a[0][0], a[1][0], a[0][1], a[1][1], '', 'slot', { n: i + 1 });
      }
      if (f) {                        // in the place of the palette: what happens at this moment, and the way through it step by step
        const i = clamp(f.step, 0, tr.length - 1), sy = bottom + gap;
        P.text(x0, sy, W, sayH, gate.say(s), 'note big ' + (s.who === 'boss' ? 'boss' : s.who), { f: nar ? 14 : 19 });
        const controls = sy + sayH + 2, editW = Math.round(W / 3), stepW = Math.round((W - editW - gap) / 3);
        P.box('prev', x0, controls, stepW - gap, b, '‹', 'btn' + (i < 1 ? ' off' : ''), { f: 24, tip: T('mod.g.prev') });
        P.text(x0 + stepW, controls, stepW, b, T('mod.g.step', { i: i + 1, n: tr.length }), 'value', { f: nar ? 14 : 17 });
        P.box('next', x0 + 2 * stepW + gap, controls, stepW - gap, b, '›', 'btn' + (i >= tr.length - 1 ? ' off' : ''), { f: 24, tip: T('mod.g.next') });
        P.box('edit', x0 + W - editW, controls, editW, b, T('mod.g.edit'), 'btn', { f: nar ? 14 : 17 });
      }
      else {
        const px = P.cut(x0, W, 5); y = bottom + (nar ? 5 : 12);
        SHELF.map((k) => ['add:' + k, '＋' + T('mod.g.c.' + k), last + 1 >= MAXCARDS]).concat([['up', T('mod.up'), sel < 1], ['down', T('mod.down'), sel >= last], ['del', T('mod.del'), last < 0]]).forEach(([id, t, off], i) =>
          P.box(id, px[i % 5][0], y + Math.floor(i / 5) * (palH + gap), px[0][1], palH, t, 'btn' + (id === 'del' ? ' danger' : nar && !/^add/.test(id) ? ' turn' : '') + (off ? ' off' : ''), { f: nar ? 13 : 16 }));   // turn: here the cards stand one under the other
        P.text(x0, h - P.pad - noteH, W, noteH, about, 'note', { f: nar ? 12 : 16 });
      }
      return { items: P.items, h, note: f ? gate.say(s) : open || about };
    },
    say(s) { return s.who === 'gate' ? T('mod.g.s.gate', { c: T('mod.g.c.' + String(s.act).replace('No', '')) }) + T('mod.g.s.' + (s.no ? s.act + 'No' : s.act)) : T('mod.g.s.' + s.who + '.' + s.act); },
    tap(level, work, ui, id) {
      const [k, a] = id.split(':'), n = clone(work), last = work.gate.length - 1, sel = clamp(ui.sel | 0, 0, Math.max(0, last));
      const tr = ui.frame && ui.result ? ui.result.rows[ui.frame.row].trace : [], at = tr.length ? clamp(ui.frame.step, 0, tr.length - 1) : 0;
      if (k === 'prev' || k === 'next') return tr.length ? { ui: { frame: { row: ui.frame.row, step: clamp(at + (k === 'next' ? 1 : -1), 0, tr.length - 1) } } } : {};
      if (k === 'edit') { const s = tr[at], p = s ? (s.who === 'gate' ? s.pc : s.pc - 1) : 0; return { ui: { frame: null, lock: null, sel: clamp(p, 0, Math.max(0, last)) } }; }   // the next card goes into the gap that was shown
      if (k === 'lock') { n.lock[a] = n.lock[a] ? 0 : 1; return { work: n, ui: { lock: a } }; }
      if (k === 'card') return { ui: { sel: +a, lock: null } };
      if (k === 'add' && last + 1 < MAXCARDS) { const at = last < 0 ? 0 : sel + 1; n.gate.splice(at, 0, a); return { work: n, ui: { sel: at, lock: null } }; }
      if (k === 'del' && last >= 0) { n.gate.splice(sel, 1); return { work: n, ui: { sel: Math.max(0, sel - 1), lock: null } }; }
      if ((k === 'up' && sel > 0) || (k === 'down' && sel < last)) { const j = sel + (k === 'up' ? -1 : 1); n.gate[sel] = work.gate[j]; n.gate[j] = work.gate[sel]; return { work: n, ui: { sel: j, lock: null } }; }
      return {};
    },
    sheet(level, work, result) {
      const rows = (result || gate.judge(level, work)).rows.map((r, i) => ({ ok: result ? r.ok : null, frame: r.trace.length ? { row: i, step: 0 } : null, steps: r.trace.length, cells: [r.name, T('mod.g.want.' + i), result ? r.got : ''] }));
      return table('mod.g.h.what', rows);
    },
  };

  // ================================================================== blit: a frame buffer and a mover of blocks
  // work { ops: [{ op: 'fill' | 'clear', x, y, w, h } | { op: 'copy', x, y, w, h, X, Y }] }. The screen is 16 dots wide: one word a line.
  const OPS = ['fill', 'clear', 'copy'], CODE = { fill: 'FILL', clear: 'CLEAR', copy: 'COPY' }, MAXOPS = 12;
  const lineOf = (s) => { let v = 0; for (let x = 0; x < s.length; x++) if (s[x] === '#') v |= 1 << x; return v; };
  const mask = (x, w) => ((1 << w) - 1) << x;
  const beats = (o) => 1 + (o.op === 'copy' ? 2 : 1) * o.h;     // a line written costs a beat; a copied line is read first and costs two
  const locked = (level, o) => (o.op === 'copy' ? o.Y : o.y) < level.guard;   // the lines of the self test belong to the kernel
  /** The screen after `n` commands and `part` lines of the next one */
  function paint(level, ops, n, part) {
    const scr = level.boot.map(lineOf);
    for (let i = 0; i < ops.length && i <= n; i++) {
      const o = ops[i], k = mask(o.x, o.w), last = i === n ? part || 0 : o.h; if (locked(level, o)) { if (i < n) break; continue; }
      for (let j = 0; j < last; j++) {           // line after line from the top: a copy that lands on its own source repeats the pattern
        if (o.op === 'copy') scr[o.Y + j] = (scr[o.Y + j] & ~mask(o.X, o.w)) | (((scr[o.y + j] & k) >>> o.x) << o.X);
        else if (o.op === 'fill') scr[o.y + j] |= k; else scr[o.y + j] &= ~k;
      }
    }
    return scr;
  }
  const blit = {
    ui0: () => ({ sel: 0, end: 'from', corner: null }),
    here: (ui) => ({ sel: ui.frame.op }),
    ended: (work, result) => (result.passed ? { sel: Math.max(0, work.ops.length - 1), end: 'from', corner: null, bare: true } : { corner: null }),   // bare: the finished picture without the frames of a command, until the next tap
    start: (level) => clone(level.start),
    judge(level, work) {
      const ops = work.ops, bad = ops.findIndex((o) => locked(level, o)), scr = paint(level, ops, ops.length, 0), want = level.want.map(lineOf), rows = [];
      rows.push({ ok: bad < 0, name: T('mod.b.r.guard'), got: bad < 0 ? T('mod.b.same') : T('mod.b.refused', { n: bad + 1 }) });
      // level.parts: [name, [x, y, w, h], …], the last one without a rectangle: the rest. A dot counts for the first part that holds it.
      const holds = (p, x, y) => p.length < 2 || p.slice(1).some((q) => x >= q[0] && x < q[0] + q[2] && y >= q[1] && y < q[1] + q[3]), n = level.parts.map(() => [0, 0]);
      for (let y = level.guard; y < want.length; y++) for (let x = 0; x < 16; x++) { const a = scr[y] >> x & 1, b = want[y] >> x & 1; if (a !== b) n[level.parts.findIndex((p) => holds(p, x, y))][a]++; }
      level.parts.forEach((p, i) => { const [miss, over] = n[i]; rows.push({ ok: !miss && !over, name: T('mod.b.part.' + p[0]), miss, over, got: !miss && !over ? T('mod.b.same') : [miss ? T('mod.b.miss', { n: miss }) : '', over ? T('mod.b.over', { n: over }) : ''].filter(Boolean).join('，') }); });
      const k = rows.findIndex((r) => !r.ok), speed = sum(ops.map(beats));
      const all = []; ops.slice(0, bad < 0 ? ops.length : bad + 1).forEach((o, i) => { for (let j = 1; j <= (locked(level, o) ? 1 : o.h); j++) all.push({ op: i, line: j }); });
      const every = Math.max(1, Math.ceil(all.length / 24)), frames = all.filter((f, i) => i % every === every - 1 || i === all.length - 1 || f.line === ops[f.op].h);
      const kind = k < 0 ? '' : !ops.length ? 'none' : bad >= 0 ? 'guard' : rows[k].miss && rows[k].over ? 'both' : rows[k].miss ? 'miss' : 'over';
      return { passed: k < 0, message: kind ? T('mod.b.m.' + kind, { n: bad + 1, part: rows[k].name, miss: rows[k].miss, over: rows[k].over }) : '', kind, at: k < 0 ? null : k, metrics: { size: ops.length, speed }, rows, frames };
    },
    stars: (level) => [{ label: T('mod.b.star.size', { n: level.par.size }), limit: level.par.size, name: T('mod.b.size') }, { label: T('mod.b.star.speed', { n: level.par.speed }), limit: level.par.speed, name: T('mod.b.speed') }],
    text(level, work) {
      const out = ['; ' + T('mod.b.text.head')];
      work.ops.forEach((o) => out.push(pad(pad(CODE[o.op], 6) + pad(o.x + ',' + o.y, 6) + o.w + 'x' + o.h + (o.op === 'copy' ? ' > ' + o.X + ',' + o.Y : ''), 26) + '; ' + T('mod.b.op.' + o.op) + ' ' + T('mod.b.beats', { n: beats(o) })));
      return out.concat('; ' + T('mod.b.text.sum', { n: work.ops.length, b: sum(work.ops.map(beats)) })).join('\n');
    },
    parse(level, text) {
      const ops = [], errors = [], H = level.want.length;
      lines(text).forEach((l) => {
        const m = /^(FILL|CLEAR|COPY)\s+(\d+)\s*,\s*(\d+)\s+(\d+)\s*[x×*]\s*(\d+)(?:\s*(?:->|>|,|\s)\s*(\d+)\s*,\s*(\d+))?$/i.exec(l.s), op = m && m[1].toLowerCase();
        if (!m || (op === 'copy') !== (m[6] != null)) { errors.push(err(l, 'mod.b.e.line')); return; }
        const o = { op, x: +m[2], y: +m[3], w: +m[4], h: +m[5] }; if (op === 'copy') { o.X = +m[6]; o.Y = +m[7]; }
        if (!o.w || !o.h || o.x + o.w > 16 || o.y + o.h > H || (op === 'copy' && (o.X + o.w > 16 || o.Y + o.h > H))) errors.push(err(l, 'mod.b.e.out', { h: H - 1 })); else ops.push(o);
      });
      if (ops.length > MAXOPS) errors.push(err(null, 'mod.b.e.many', { n: MAXOPS }));
      return { work: { ops }, errors };
    },
    reached: () => false,
    look(level, work, ui) {
      const P = paper(ui), { nar, tall, w, h, gap } = P, H = level.want.length, f = ui.frame && ui.result ? ui.frame : null, ops = work.ops, sel = f ? f.op : ops.length ? clamp(ui.sel | 0, 0, ops.length - 1) : -1, o = ops[sel];
      const bh = nar ? 44 : 48, three = w < 860, strip = three ? 3 * bh + 2 * gap : 2 * bh + gap, listMin = tall ? 96 : nar ? 144 : 280, noteH = tall ? 40 : nar ? (h >= 432 ? 16 : 0) : 30, lc = nar && !tall ? 3 : 2, lr = MAXOPS / lc;   // on a low phone the line stands only where the dots stay as big without it
      const p = Math.floor(Math.min((w - 2 * P.pad - gap - listMin) / 16, (h - 2 * P.pad - strip - noteH - (nar ? 4 : 16)) / H)), sw = 16 * p, sh = H * p, x0 = P.pad, y0 = P.pad;
      const scr = f ? paint(level, ops, f.op, f.line) : paint(level, ops, sel, o ? o.h : 0), done = f ? (f.op === ops.length - 1 && f.line === ops[f.op].h) : sel === ops.length - 1, want = level.want.map(lineOf); let d = '';
      for (let y = 0; y < H; y++) for (let x = 0; x < 16; x++) { const a = scr[y] >> x & 1, b = want[y] >> x & 1; d += y < level.guard ? (a ? 'k' : '-') : a ? (b || !done ? '#' : 'x') : b ? 'o' : '.'; }
      const to = !!o && o.op === 'copy' && ui.end === 'to';
      P.items.push({ k: 'bits', id: 'px', x: x0, y: y0, w: sw, h: sh, p, cols: 16, rows: H, d, c: 'screen' + (to ? ' move' : '') });
      const frame = (x, y, rw, rh, c, t) => P.items.push({ k: 'mark', x: x0 + x * p, y: y0 + y * p, w: rw * p, h: rh * p, c, t: t || '' });
      if (o && !(ui.bare && ui.result && ui.result.passed)) { if (o.op === 'copy') { frame(o.x, o.y, o.w, o.h, 'from' + (to ? '' : ' on'), T('mod.b.from')); frame(o.X, o.Y, o.w, o.h, 'to' + (to ? ' on' : ''), T('mod.b.to')); } else frame(o.x, o.y, o.w, o.h, o.op + ' on'); }
      // the list of commands, read down the first column and then down the next
      const lx = x0 + sw + (tall ? 9 : nar ? gap : 24), lw = w - P.pad - lx, cs = P.cut(lx, lw, lc);
      // Phone cards stack their number, command and dimensions, even if the pixel grid is shorter.
      const listH = tall ? h - 2 * P.pad - strip - gap : nar ? Math.max(sh, lr * 48 + (lr - 1) * gap) : sh;
      const rh = Math.min(68, (listH - (lr - 1) * gap) / lr);
      for (let i = 0; i < MAXOPS; i++) {
        const q = ops[i], x = cs[Math.floor(i / lr)][0], y = y0 + (i % lr) * (rh + gap);
        if (q) P.box('op:' + i, x, y, cs[0][1], rh, T('mod.b.op.' + q.op), 'card ' + q.op + (i === sel ? ' on' : '') + (locked(level, q) ? ' bad' : '') + (i > sel ? ' later' : ''), { n: i + 1, s: q.w + '×' + q.h, f: nar ? 14 : 17 });
        else P.box(null, x, y, cs[0][1], rh, '', 'slot', { n: i + 1 });
      }
      const y1 = h - P.pad - strip, a = P.cut(x0, w - 2 * P.pad, 6), full = ops.length >= MAXOPS;
      if (tall) P.text(x0, y0 + sh + gap, sw, y1 - gap - y0 - sh - gap, o ? blit.say(o, sel) : T('mod.b.note'), 'note', { f: 13, wrap: true });
      else if (noteH) P.text(x0, y1 - noteH - (nar ? 2 : 4), w - 2 * P.pad, noteH, o ? blit.say(o, sel) : T('mod.b.note'), 'note', { f: nar ? 12 : 16 });
      OPS.forEach((k, i) => P.box('add:' + k, a[i][0], y1, a[i][1], bh, '＋' + T('mod.b.op.' + k), 'btn ' + k + (full ? ' off' : ''), { f: nar ? 15 : 18 }));
      [['up', '↑', sel < 1], ['down', '↓', sel < 0 || sel >= ops.length - 1], ['del', T('mod.del'), sel < 0]].forEach((b, i) => P.box(b[0], a[i + 3][0], y1, a[i + 3][1], bh, b[1], 'btn' + (b[0] === 'del' ? ' danger' : '') + (b[2] ? ' off' : ''), { f: nar ? (i === 2 ? 13 : 17) : 18, tip: T('mod.' + b[0]) }));
      const px = o ? (to ? o.X : o.x) : 0, py = o ? (to ? o.Y : o.y) : 0, total = T('mod.b.sum', { n: ops.length, b: sum(ops.map(beats)) });
      const side = (x, y, bw) => { if (o && o.op === 'copy') P.cut(x, bw, 2).forEach(([bx, b], i) => P.box('end:' + ['from', 'to'][i], bx, y, b, bh, T(i ? 'mod.b.to' : 'mod.b.from'), 'btn ' + (i ? 'to' : 'from') + (to === !!i ? ' on' : ''), { f: nar ? 15 : 18 })); else P.text(x, y, bw, bh, T('mod.b.corner'), 'label', { f: nar ? 12 : 15 }); };
      const steppers = [['x', T('mod.b.x'), px, 0, 16 - (o ? o.w : 1)], ['y', T('mod.b.y'), py, 0, H - (o ? o.h : 1)], ['w', T('mod.b.w'), o ? o.w : 0, 1, o ? 16 - Math.max(o.x, o.X || 0) : 0], ['h', T('mod.b.h'), o ? o.h : 0, 1, o ? H - Math.max(o.y, o.Y || 0) : 0]];
      if (w < 340) {
        // The two 44 px buttons must leave space for a two-digit coordinate.
        // On the smallest phones give From/To and the total their own row.
        const cols = P.cut(x0, w - 2 * P.pad, 2), row = bh + gap;
        side(cols[0][0], y1 + row, cols[0][1]);
        P.text(cols[1][0], y1 + row, cols[1][1], bh, total, 'sum label', { f: 12 });
        steppers.forEach(([k, label, value, lo, hi], i) => {
          const [x, width] = cols[i % 2];
          P.step(k, x, y1 + (i < 2 ? 2 : 3) * row, width, bh, label, o ? value : '–', lo, o ? hi : -1, o ? value : 0);
        });
      } else if (three) {
        const sb = nar ? 96 : 128, tw = Math.min(nar ? 200 : 220, (w - 2 * P.pad - sb - 2 * gap) / 2);
        [0, 1].forEach((r) => { const y = y1 + (r + 1) * (bh + gap); if (r) P.text(x0, y, sb, bh, total, 'sum label', { f: nar ? 12 : 15, wrap: true }); else side(x0, y, sb); [0, 1].forEach((i) => { const s = steppers[r * 2 + i]; P.step(s[0], x0 + sb + gap + i * (tw + gap), y, tw, bh, s[1], o ? s[2] : '–', s[3], o ? s[4] : -1, o ? s[2] : 0); }); });
      } else {
        const y = y1 + bh + gap, sb = 128, tb = 96, tw = (w - 2 * P.pad - sb - tb - 5 * gap) / 4; side(x0, y, sb);
        steppers.forEach((s, i) => P.step(s[0], x0 + sb + gap + i * (tw + gap), y, tw, bh, s[1], o ? s[2] : '–', s[3], o ? s[4] : -1, o ? s[2] : 0));
        P.text(w - P.pad - tb, y, tb, bh, total, 'sum label', { f: 15, wrap: true });
      }
      if (ui.result && ui.result.passed && done) P.text(x0, y0 + sh - Math.max(p, 14), sw, Math.max(p, 14), T('mod.b.caption'), 'caption', { f: clamp(p - 3, 12, 16) });
      return { items: P.items, h: w < 340 ? h + bh + gap : h, note: o ? blit.say(o, sel) : T('mod.b.note') };
    },
    say: (o, i) => T('mod.b.say.' + o.op, { i: i + 1, x: o.x, y: o.y, w: o.w, h: o.h, X: o.X, Y: o.Y, n: beats(o) }),
    tap(level, work, ui, id) {
      const [k, a, b] = id.split(':'), n = clone(work), ops = n.ops, H = level.want.length, sel = ops.length ? clamp(ui.sel | 0, 0, ops.length - 1) : -1, o = ops[sel];
      if (k === 'op') return { ui: { sel: +a, end: 'from', corner: null } };
      if (k === 'end') return { ui: { end: a, corner: null } };
      if (k === 'add' && ops.length < MAXOPS) {             // a new command takes the place of the chosen one's, one line lower for a copy
        const c = o ? { op: a, x: o.x, y: o.y, w: o.w, h: o.h } : { op: a, x: 4, y: 8, w: 8, h: 4 }; if (a === 'copy') { c.X = c.x; c.Y = Math.min(H - c.h, c.y + 1); }
        ops.splice(sel + 1, 0, c); return { work: n, ui: { sel: sel + 1, end: a === 'copy' ? 'to' : 'from', corner: null } };
      }
      if (!o) return {};
      if (k === 'del') { ops.splice(sel, 1); return { work: n, ui: { sel: Math.max(0, sel - 1), end: 'from', corner: null } }; }
      if ((k === 'up' && sel > 0) || (k === 'down' && sel < ops.length - 1)) { const j = sel + (k === 'up' ? -1 : 1); ops[sel] = ops[j]; ops[j] = o; return { work: n, ui: { sel: j, corner: null } }; }
      const to = o.op === 'copy' && ui.end === 'to', m = /^([xywh])([-+])$/.exec(k);
      if (k === 'drag') {                                   // from one dot to another: the block between them, or 「到」 goes along, held where it was taken or else by its first corner
        const [x0, y0, x1, y1] = id.split(':').slice(1).map(Number), held = to && x0 >= o.X && x0 < o.X + o.w && y0 >= o.Y && y0 < o.Y + o.h;
        if (to) { o.X += held ? x1 - x0 : x1 - o.X; o.Y += held ? y1 - y0 : y1 - o.Y; } else { o.x = Math.min(x0, x1); o.y = Math.min(y0, y1); o.w = Math.abs(x1 - x0) + 1; o.h = Math.abs(y1 - y0) + 1; }
        if (o.op === 'copy') { o.X = clamp(o.X, 0, 16 - o.w); o.Y = clamp(o.Y, 0, H - o.h); }
        return { work: n, ui: { corner: null } };
      }
      if (k === 'px') {                                     // the first tap sets one corner, the next one the opposite corner; the target of a copy needs one tap
        const x = +a, y = +b, c = ui.corner;
        if (to) { o.X = clamp(x, 0, 16 - o.w); o.Y = clamp(y, 0, H - o.h); return { work: n, ui: { corner: null }, merge: 'px' + sel }; }
        o.x = c ? Math.min(c[0], x) : x; o.y = c ? Math.min(c[1], y) : y; o.w = c ? Math.abs(c[0] - x) + 1 : 1; o.h = c ? Math.abs(c[1] - y) + 1 : 1;
        if (o.op === 'copy') { o.X = clamp(o.X, 0, 16 - o.w); o.Y = clamp(o.Y, 0, H - o.h); }
        return { work: n, ui: { corner: c ? null : [x, y] }, merge: 'px' + sel };
      }
      if (!m) return {};
      const s = m[2] === '+' ? 1 : -1, key = m[1];
      if (key === 'w') o.w = clamp(o.w + s, 1, 16 - Math.max(o.x, o.X || 0)); else if (key === 'h') o.h = clamp(o.h + s, 1, H - Math.max(o.y, o.Y || 0));
      else if (key === 'x') { const q = to ? 'X' : 'x'; o[q] = clamp(o[q] + s, 0, 16 - o.w); } else { const q = to ? 'Y' : 'y'; o[q] = clamp(o[q] + s, 0, H - o.h); }
      return { work: n, ui: { corner: null }, merge: 'step' + sel + key };
    },
    sheet(level, work, result) {
      const rows = (result || blit.judge(level, work)).rows.map((r) => ({ ok: result ? r.ok : null, frame: null, cells: [r.name, T('mod.b.same'), result ? r.got : ''] }));
      return table('mod.b.h.what', rows);
    },
  };

  // ================================================================== score: one neuron
  // work { w: [a, b, c, d] }, each −3 … 3. A place's score is the sum of weight × number; the highest is switched first (a tie: table order).
  // A night: '2 2 3120 0413 0313 2132 0122' = spare power, the last step the hospital can wait for, and [urgent, store, use, rules] of the five.
  const PLACES = ['er', 'shop', 'depot', 'old', 'seats'], WMAX = 3;
  const night = (s) => { const a = s.split(' '); return { base: +a[0], by: +a[1], p: a.slice(2).map((x) => x.split('').map(Number)) }; };
  function switchOver(w, n) {
    const score = n.p.map((x) => sum(x.map((v, i) => v * w[i]))), order = [0, 1, 2, 3, 4].sort((a, b) => score[b] - score[a] || a - b);
    let left = n.base, fail = null; const left_ = [];
    order.forEach((i, k) => { left += n.p[i][1] - n.p[i][2]; left_.push(left); if (!fail && left < 0) fail = { why: 'dark', step: k }; });
    const er = order.indexOf(0) + 1; if (er > n.by && (!fail || fail.step >= n.by)) fail = { why: 'late', step: n.by };
    return { score, order, left: left_, er, fail };
  }
  const score = {
    ui0: () => ({ tab: 0 }),
    here: (ui) => ({ tab: ui.frame.row }),
    start: (level) => clone(level.start),
    judge(level, work) {
      const rows = level.tests.map((s, i) => { const n = night(s), r = switchOver(work.w, n); return { ok: !r.fail, name: T('mod.s.night', { n: i + 1 }), night: s, er: r.er, fail: r.fail, order: r.order, got: r.fail ? T('mod.s.f.' + r.fail.why, { n: r.fail.step + 1 }) : T('mod.s.turnOf', { n: r.er }) }; });
      const hid = level.hidden.map((s) => ({ s, r: switchOver(work.w, night(s)) })), bad = hid.filter((x) => x.r.fail);
      rows.push({ ok: !bad.length, name: T('mod.s.hidden', { n: hid.length }), night: bad.length ? bad[0].s : null, fail: bad.length ? bad[0].r.fail : null, got: T('mod.s.passed', { n: hid.length - bad.length, m: hid.length }) });
      const k = rows.findIndex((r) => !r.ok), f = rows[k], frames = [];
      level.tests.forEach((s, i) => { if (k < 0 || i <= k) for (let j = 0; j <= (i === k ? Math.min(4, f.fail.step) : 4); j++) frames.push({ row: i, step: j }); });
      if (k === rows.length - 1) for (let j = 0; j <= Math.min(4, f.fail.step); j++) frames.push({ row: k, step: j });
      const m = !f ? '' : T('mod.s.m.' + (k === rows.length - 1 ? 'hidden.' : '') + f.fail.why, { i: k + 1, n: f.fail.step + 1, by: night(f.night).by, bad: bad.length, m: hid.length, p: T('mod.s.' + PLACES[switchOver(work.w, night(f.night)).order[Math.min(4, f.fail.step)]]) });
      return { passed: k < 0, message: m, kind: !f ? '' : (k === rows.length - 1 ? 'hidden.' : '') + f.fail.why, at: k < 0 ? null : k, metrics: { size: sum(work.w.map(Math.abs)), speed: sum(rows.slice(0, -1).map((r) => r.er)) }, rows, frames };
    },
    stars: (level) => [{ label: T('mod.s.star.size', { n: level.par.size }), limit: level.par.size, name: T('mod.s.size') }, { label: T('mod.s.star.speed', { n: level.par.speed }), limit: level.par.speed, name: T('mod.s.speed') }],
    text(level, work) {
      const names = ['urgent', 'store', 'use', 'rules'];
      return ['; ' + T('mod.s.text.head')].concat(work.w.map((v, i) => pad((i ? (v < 0 ? '      - ' : '      + ') : 'score = ' + (v < 0 ? '-' : '')) + Math.abs(v) + '*' + names[i], 18) + '; ' + T('mod.s.n.' + i))).join('\n');
    },
    parse(level, text) {                                    // one sum, over as many lines as the player likes
      const names = ['urgent', 'store', 'use', 'rules'], w = [0, 0, 0, 0], errors = [], L = lines(text), m = L.length && /^score\s*=(.*)$/i.exec(L[0].s);
      if (!m) return { work: { w }, errors: [err(L[0], 'mod.s.e.line')] };
      L.forEach((l, k) => { (( k ? l.s : m[1]).replace(/\s+/g, '').match(/[-+]?[^-+]+/g) || []).forEach((t, j) => {
        const q = /^([-+]?)(?:(\d+)\*)?([a-z]+)(?:\*(\d+))?$/i.exec(t), i = q ? names.indexOf(q[3].toLowerCase()) : -1;
        if (i < 0 || (k && !j && !q[1])) errors.push(err(l, 'mod.s.e.term', { s: t })); else w[i] += (q[1] === '-' ? -1 : 1) * +(q[2] || q[4] || 1);
      }); });
      if (w.some((v) => Math.abs(v) > WMAX)) errors.push(err(L[0], 'mod.s.e.big', { n: WMAX }));
      return { work: { w: w.map((v) => v || 0) }, errors };
    },
    reached: () => false,
    /** the nights that have a tab: the four of the level and, once a run failed there, one of the hidden ones; it stays while the knobs turn */
    tabs(level, ui) { const r = ui.result || ui.old, n = r && r.rows[4] && r.rows[4].night; return level.tests.concat(n ? [n] : []); },
    look(level, work, ui) {
      const P = paper(ui), { nar, tall, w, h, gap } = P, x0 = P.pad, W = w - 2 * P.pad, f = ui.frame && ui.result ? ui.frame : null, tabs = score.tabs(level, ui), tab = clamp(f ? f.row : ui.tab | 0, 0, tabs.length - 1), n = night(tabs[tab]), r = switchOver(work.w, n);
      const bh = tall ? 48 : 44, headH = tall ? 34 : nar ? 18 : 42, chainH = tall ? 56 : nar ? 44 : 70, stepH = tall ? 50 : nar ? 44 : 56, noteH = tall ? 36 : nar ? 40 : 40, stepsH = nar ? 2 * stepH + gap : stepH, shown = f ? f.step : 4;
      P.cut(x0, W, nar ? 5 : 6).slice(0, tabs.length).forEach(([x, bw], i) => { const q = switchOver(work.w, night(tabs[i])); P.box('case:' + i, x, P.pad, bw, bh, i > 3 ? T('mod.s.extra') : T('mod.s.night', { n: i + 1 }), 'tab' + (i === tab ? ' on' : '') + (!ui.result ? '' : q.fail ? ' bad' : ' good'), { f: nar ? 13 : 16 }); });
      const top = P.pad + bh + gap, bottom = h - P.pad - noteH - gap - stepsH - gap - chainH - gap, nameW = nar ? 80 : W * 0.24, cw = (W - nameW) / 6, rw = P.cut(top + headH, bottom - top - headH, 5, nar ? 2 : 4);
      [T('mod.s.n.0'), T('mod.s.n.1'), T('mod.s.n.2'), T('mod.s.n.3'), T('mod.s.score'), T('mod.s.turn')].forEach((t, i) => P.text(x0 + nameW + i * cw, top, cw, headH, nar && i < 4 ? T('mod.s.col.' + i) : t, 'head' + (i < 4 ? ' w' : '') + (i < 4 && !work.w[i] ? ' dim' : ''), { f: nar ? 12 : 15, tip: t, s: i < 4 && (!nar || tall) ? '×' + num(work.w[i]) : '' }));
      PLACES.forEach((p, i) => {
        const [y, rh] = rw[i], turn = r.order.indexOf(i), hit = f && turn === shown;
        P.box(null, x0, y, W, rh, '', 'row' + (hit ? (r.fail && r.fail.step === shown ? ' bad' : ' good') : '') + (i === 0 ? ' er' : ''));
        P.text(x0 + 4, y, nameW - 4, rh, T((nar && (w < 410 || wideWords()) ? 'mod.s.s.' : 'mod.s.') + p), 'name p-' + p + (i === 0 ? ' er' : ''), { f: nar ? 13 : 16, a: 'l', tip: T('mod.s.' + p) });
        n.p[i].forEach((v, j) => P.text(x0 + nameW + j * cw, y, cw, rh, v, 'num' + (work.w[j] ? '' : ' dim'), { f: nar ? 14 : 17 }));
        P.text(x0 + nameW + 4 * cw, y, cw, rh, num(r.score[i]), 'num score', { f: nar ? 15 : 18 }); P.text(x0 + nameW + 5 * cw, y, cw, rh, turn + 1, 'num turn', { f: nar ? 14 : 17 });
      });
      // the switching table: the spare power after each step
      const cy = bottom + gap, c6 = P.cut(x0, W, 6, nar ? 3 : 8);
      P.box(null, c6[0][0], cy, c6[0][1], chainH, n.base, 'spare', { s: T('mod.s.spare'), f: nar ? 16 : 20 });
      r.order.forEach((i, k) => { const bad = r.fail && r.fail.step === k; P.box(null, c6[k + 1][0], cy, c6[k + 1][1], chainH, k > shown ? '' : num(r.left[k]), 'link p-' + PLACES[i] + (i === 0 ? ' er' : '') + (k > shown ? ' later' : bad ? ' bad' : ''), { s: T('mod.s.s.' + PLACES[i]), n: k + 1, f: nar ? 16 : 20 }); });
      const sy = cy + chainH + gap, st = P.cut(x0, W, nar ? 2 : 4);
      work.w.forEach((v, i) => P.step('w' + i, st[nar ? i % 2 : i][0], sy + (nar ? Math.floor(i / 2) * (stepH + gap) : 0), st[0][1], stepH, T('mod.s.n.' + i), (v > 0 ? '+' : '') + num(v), -WMAX, WMAX, v));
      const note = r.fail ? T('mod.s.say.' + r.fail.why, { n: r.fail.step + 1, by: n.by, p: T('mod.s.' + PLACES[r.order[Math.min(4, r.fail.step)]]) }) : T('mod.s.say.ok', { n: r.er, by: n.by });
      P.text(x0, h - P.pad - noteH, W, noteH, note, 'note' + (r.fail ? ' bad' : ' good'), { f: nar ? 13 : 16, wrap: true });
      return { items: P.items, h, note };
    },
    tap(level, work, ui, id) {
      const m = /^w([0-3])([-+])$/.exec(id);
      if (/^case:/.test(id)) return { ui: { tab: +id.slice(5) } };
      if (!m) return {};
      const n = clone(work); n.w[+m[1]] = clamp(n.w[+m[1]] + (m[2] === '+' ? 1 : -1), -WMAX, WMAX); return { work: n, merge: 'w' + m[1] };
    },
    sheet(level, work, result) {
      const rows = (result || score.judge(level, work)).rows.map((r, i) => ({ ok: result ? r.ok : null, frame: r.night ? { row: i, step: 4 } : null, cells: [r.name, T('mod.s.want'), result ? r.got : ''] }));
      return table('mod.s.h.night', rows);
    },
  };

  // ================================================================== patch: the last night
  // work { order: [12 jobs], right: { gen, send, total, homes, hours, screen } }. Six nodes vote in threes: two lanes. A beat is 5 seconds.
  // Every 10 seconds the dispatcher wipes what is not finished. A free lane takes the first job of the list that can start: it never looks ahead.
  const BEAT = 5, BEATS = 12, WIPE = 2, LANES = 2, RIGHTS = ['gen', 'send', 'total', 'homes', 'hours', 'screen'], SERVE = { gen: 'w', send: 'w', total: 'r', homes: '-', hours: '-', screen: '-' }, VW = { w: 'w', r: 'r', '-': '0' };
  function runList(level, order) {
    const J = level.jobs, done = {}, lanes = Array.from({ length: LANES }, () => null), log = []; let wiped = 0;
    for (let t = 0; t < BEATS; t++) {
      if (t && t % WIPE === 0) lanes.forEach((q, i) => { if (q) { q.log.wiped = true; q.log.to = t; wiped++; lanes[i] = null; } });
      lanes.forEach((q, i) => {
        if (q) return;
        const id = order.find((x) => done[x] == null && !lanes.some((l) => l && l.id === x) && (J[x].need || []).every((n) => done[n] != null && done[n] <= t));
        if (id) { const g = { id, lane: i, from: t, to: t + J[id].d }; log.push(g); lanes[i] = { id, left: J[id].d, log: g }; }
      });
      lanes.forEach((q, i) => { if (q && --q.left === 0) { done[q.id] = t + 1; lanes[i] = null; } });
      if (order.every((x) => done[x] != null)) break;
    }
    lanes.forEach((q) => { if (q) { q.log.wiped = true; q.log.to = Math.min(BEATS, q.log.to); } });
    const end = order.every((x) => done[x] != null) ? Math.max.apply(null, order.map((x) => done[x])) : null;
    return { done, log, wiped, end };
  }
  const patch = {
    ui0: () => ({ sel: 'patch', tab: 'list' }),
    ended: (work, result) => { const r = result.rows[result.at]; return !r ? {} : r.right ? { tab: 'right' } : { tab: 'list', sel: r.job || 'patch' }; },
    start: (level) => clone(level.start),
    judge(level, work) {
      const J = level.jobs, r = runList(level, work.order), rows = [], cut = work.right, name = (j) => T('mod.f.j.' + j);
      const sec = (t) => T('mod.f.sec', { n: t * BEAT });
      work.order.slice().sort((a, b) => (r.done[a] || 99) - (r.done[b] || 99)).filter((j) => J[j].by).forEach((j) => rows.push({ ok: r.done[j] != null && r.done[j] <= J[j].by, job: j, name: T('mod.f.due.' + j, { n: J[j].by * BEAT }), got: r.done[j] == null ? T('mod.f.never') : sec(r.done[j]), why: 'late.' + j, t: Math.min(BEATS, J[j].by) }));
      rows.sort((a, b) => J[a.job].by - J[b.job].by);
      { const left = work.order.filter((j) => r.done[j] == null); rows.push({ ok: !left.length, name: T('mod.f.r.all'), got: left.length ? T('mod.f.left', { n: left.length }) : sec(r.end), why: 'left', job: left[0], t: BEATS }); }
      RIGHTS.forEach((k) => { const have = cut[k], want = SERVE[k], less = 'wr-'.indexOf(have) > 'wr-'.indexOf(want), more = 'wr-'.indexOf(have) < 'wr-'.indexOf(want); rows.push({ ok: !less && !more, name: T('mod.f.w.' + k), got: T(less ? 'mod.f.short' : more ? 'mod.f.grab.' + have : want === '-' ? 'mod.f.bounced' : 'mod.f.works'), why: less ? 'less' : 'more.' + k, right: k, t: BEATS }); });
      const k = rows.findIndex((x) => !x.ok), f = rows[k], late = f && f.job, stop = f ? f.t : r.end, frames = Array.from({ length: stop + 1 }, (_, t) => ({ t }));
      const lost = r.log.filter((g) => g.wiped && g.to <= stop).length;
      const message = f ? T('mod.f.m.' + f.why, { j: late ? name(late) : '', n: late && J[late].by ? J[late].by * BEAT : 60, what: f.right ? T('mod.f.k.' + f.right) : '' }) + (late && lost ? T('mod.f.m.lost', { w: lost }) : '') : '';
      return { passed: k < 0, message, kind: f ? f.why : '', at: k < 0 ? null : k, metrics: { size: r.wiped, speed: (r.end == null ? BEATS + 1 : r.end) * BEAT }, rows, frames, run: r };
    },
    stars: (level) => [{ label: T('mod.f.star.size', { n: level.par.size }), limit: level.par.size, name: T('mod.f.size') }, { label: T('mod.f.star.speed', { n: level.par.speed }), limit: level.par.speed, name: T('mod.f.speed') }],
    text(level, work) {
      const J = level.jobs, R = { w: 'rw', r: 'r', '-': '-' };
      return ['; ' + T('mod.f.text.list')].concat(work.order.map((j, i) => pad(String(i + 1), 3) + pad(j, 8) + '; ' + T('mod.f.j.' + j) + ' ' + T('mod.f.sec', { n: J[j].d * BEAT })), '', '; ' + T('mod.f.text.page'), RIGHTS.map((k) => pad(k, 7) + '= ' + pad(R[work.right[k]], 4) + '; ' + T('mod.f.k.' + k) + ' ' + T('mod.f.v.' + VW[work.right[k]]))).join('\n');
    },
    parse(level, text) {
      const order = [], right = {}, errors = [], ids = Object.keys(level.jobs);
      lines(text).forEach((l) => {
        const a = /^\d+\s+([a-z]+)$/i.exec(l.s), b = /^([a-z]+)\s*=\s*(rw|r|-)$/i.exec(l.s);
        if (a && ids.includes(a[1].toLowerCase())) { const j = a[1].toLowerCase(); if (order.includes(j)) errors.push(err(l, 'mod.f.e.twice', { j })); else order.push(j); }
        else if (b && RIGHTS.includes(b[1].toLowerCase())) right[b[1].toLowerCase()] = { rw: 'w', r: 'r', '-': '-' }[b[2].toLowerCase()];
        else errors.push(err(l, 'mod.f.e.line'));
      });
      const miss = ids.filter((j) => !order.includes(j)); if (miss.length && !errors.length) errors.push(err(null, 'mod.f.e.miss', { j: miss.join(' ') }));
      RIGHTS.forEach((k) => { if (right[k] == null) right[k] = '-'; });
      return { work: { order, right }, errors };
    },
    reached: () => false,
    /** The six lamps of the city at beat t; over: the run has ended here */
    city(level, work, run, t, over) {
      const J = level.jobs, has = (j) => run.done[j] != null && run.done[j] <= t, safe = RIGHTS.every((k) => work.right[k] === SERVE[k]), is = (j) => (has(j) ? 'ok' : over || (J[j].by && t >= J[j].by) ? 'bad' : 'wait');
      return [['er', is('hosp')], ['lights', is('clamp')], ['chairs', is('unlock')], ['robots', is('inv')], ['screens', is('sw')], ['boss', has('patch') ? (safe ? 'ok' : 'bad') : is('patch')]];
    },
    look(level, work, ui) {
      const P = paper(ui), { nar, tall, w, gap } = P, h = Math.max(P.h, nar ? (wideWords() ? 436 : 420) : 632), J = level.jobs, x0 = P.pad, W = w - 2 * P.pad, f = ui.frame && ui.result ? ui.frame : null, t = f ? f.t : ui.result ? ui.result.frames[ui.result.frames.length - 1].t : 0, run = ui.result ? ui.result.run : null, old = !run && ui.old ? ui.old.run : null, last = !!run && (!f || t >= ui.result.frames.length - 1), hit = (last && ui.result.rows[ui.result.at]) || {};
      const axis = tall ? 16 : nar ? 14 : 22, laneH = tall ? 32 : nar ? 25 : 44, cityH = tall ? 70 : nar ? 32 : clamp(h * 0.15, 56, 112), bw = W / BEATS, tabH = nar ? 44 : 0, noteH = nar && wideWords() ? 32 : tall ? 20 : nar ? 16 : 30, stripH = nar ? 44 : 48;
      // two lanes, twelve beats, a red line every ten seconds. Before the run the lanes are empty: the list is tried, not computed for the player
      for (let i = 0; i <= BEATS; i += WIPE) { if (i && i < BEATS) P.line(x0 + i * bw, P.pad + axis, x0 + i * bw, P.pad + axis + 2 * laneH + 2, 'wipe' + (f && i <= t ? ' past' : '')); P.text(clamp(x0 + i * bw - 22, x0, x0 + W - 44), P.pad, 44, axis, nar && i < BEATS ? i * BEAT : T('mod.f.s', { n: i * BEAT }), 'tick' + (i === 0 ? ' a' : i === BEATS ? ' z' : ''), { f: nar ? 12 : 13 }); }
      for (let i = 0; i < LANES; i++) P.items.push({ k: 'box', id: null, x: Math.round(x0), y: Math.round(P.pad + axis + i * (laneH + 2)), w: Math.round(W), h: laneH, t: run || old ? '' : T('mod.f.lane.' + i), c: 'lane', f: nar ? 12 : 14 });
      if (old) old.log.forEach((g) => P.box(null, x0 + g.from * bw + 1, P.pad + axis + g.lane * (laneH + 2) + 1, (g.to - g.from) * bw - 2, laneH - 2, T('mod.f.b.' + g.id), 'job old' + (g.wiped ? ' wiped' : ''), { f: nar ? 12 : 15 }));
      if (run) run.log.filter((g) => !f || g.from < Math.max(1, t)).forEach((g) => { const to = f ? Math.min(g.to, Math.max(1, t)) : g.to, cutOff = g.wiped && (!f || t >= g.to); P.box(null, x0 + g.from * bw + 1, P.pad + axis + g.lane * (laneH + 2) + 1, (to - g.from) * bw - 2, laneH - 2, T('mod.f.b.' + g.id), 'job' + (cutOff ? ' wiped' : J[g.id].by && g.to > J[g.id].by ? ' bad' : ' good'), { f: nar ? 12 : 15 }); });
      const cy = P.pad + axis + 2 * laneH + 2 + gap, city = patch.city(level, work, run || { done: {} }, t, last);
      P.cut(x0, W, 6).forEach(([x, cw], i) => P.box(null, x, cy, cw, cityH, T('mod.f.c.' + city[i][0]), 'city c-' + city[i][0] + (city[i][1] === 'ok' ? ' good' : city[i][1] === 'bad' ? ' bad' : ''), { s: T('mod.f.c.' + city[i][0] + '.' + city[i][1]), f: nar ? 12 : 15 }));
      let y = cy + cityH + gap; const list = !nar || ui.tab !== 'right', rights = !nar || ui.tab === 'right';
      if (nar) { P.cut(x0, W, 2).forEach(([x, cw], i) => P.box('tab:' + ['list', 'right'][i], x, y, cw, tabH, T('mod.f.tab.' + i), 'tab' + ((ui.tab === 'right') === (i === 1) ? ' on' : ''))); y += tabH + gap; }
      const bottom = h - P.pad - noteH - gap, listW = nar ? W : W * 0.66, tH = nar ? 0 : 26;
      if (list) {
        if (!nar) P.text(x0, y, 52, tH, T('mod.f.tab.0'), 'title', { f: 15, a: 'l' });
        const nc = nar ? 3 : 4, nr = 12 / nc, cs = P.cut(x0, listW, nc), rs = P.cut(y + tH, bottom - stripH - gap - y - tH, nr), sel = work.order.includes(ui.sel) ? ui.sel : work.order[0], si = work.order.indexOf(sel);
        work.order.forEach((j, i) => { const c = cs[i % nc], r = rs[Math.floor(i / nc)]; P.box('job:' + j, c[0], r[0], c[1], r[1], T((c[1] < 159 && wideWords() ? 'mod.f.b.' : 'mod.f.j.') + j), 'card' + (j === sel ? ' on' : '') + ((J[sel].need || []).includes(j) ? ' need' : '') + (hit.job === j ? ' bad' : ''), { n: i + 1, tip: T('mod.f.j.' + j), s: T(J[j].by ? 'mod.f.cardBy' : 'mod.f.card', { n: J[j].d * BEAT, by: (J[j].by || 0) * BEAT }), f: nar ? 13 : 16 }); });
        P.cut(x0, listW, 4).forEach(([x, cw], i) => { const k = ['first', 'up', 'down', 'last'][i]; P.box(k, x, bottom - stripH, cw, stripH, T('mod.f.go.' + k), 'btn' + ((i < 2 ? si === 0 : si === 11) ? ' off' : ''), { f: nar ? 13 : 16 }); });
        if (nar) P.text(x0, h - P.pad - noteH, W, noteH, patch.note(level, sel), 'note', { f: 12 });
      }
      if (rights) {
        const rx = nar ? x0 : x0 + listW + 24, rW = nar ? W : W - listW - 24; if (!nar) P.text(rx, y, rW, tH, T('mod.f.tab.1'), 'title', { f: 15, a: 'l' });
        const nc = nar ? 2 : 1, cs = P.cut(rx, rW, nc), rs = P.cut(y + tH, bottom - y - tH, 6 / nc);
        RIGHTS.forEach((k, i) => { const v = work.right[k]; P.box('right:' + k, cs[i % nc][0], rs[Math.floor(i / nc)][0], cs[0][1], rs[0][1], T('mod.f.k.' + k), 'right v' + VW[v] + (hit.right === k ? ' bad' : ''), { s: T('mod.f.v.' + VW[v]), f: nar ? 14 : 16 }); });
        if (nar) P.text(x0, h - P.pad - noteH, W, noteH, T('mod.f.note.right'), 'note', { f: 12 });
      }
      const sel = work.order.includes(ui.sel) ? ui.sel : work.order[0], note = patch.note(level, sel);
      if (!nar) P.text(x0 + 52, y, listW - 52, tH, note, 'note', { f: 14, a: 'l' });
      return { items: P.items, h, note };
    },
    note(level, id) {
      const job = level.jobs[id], tier = (SPICE.TIERS || []).find((t) => t.id === job.tier), j = T('mod.f.j.' + id);
      const a = job.need ? T('mod.f.after', { a: job.need.map((n) => T('mod.f.j.' + n)).join('、') }) : T('mod.f.free');
      return T('mod.f.note', { j: tier ? T('mod.f.source', { j, tier: tier.name }) : j, a });
    },
    tap(level, work, ui, id) {
      const [k, a] = id.split(':'), n = clone(work), sel = n.order.includes(ui.sel) ? ui.sel : n.order[0], i = n.order.indexOf(sel);
      if (k === 'job') return { ui: { sel: a } };
      if (k === 'tab') return { ui: { tab: a } };
      if (k === 'right') { n.right[a] = { '-': 'r', r: 'w', w: '-' }[n.right[a]]; return { work: n }; }
      const to = { first: 0, up: i - 1, down: i + 1, last: 11 }[k]; if (to == null || to < 0 || to > 11 || to === i) return {};
      n.order.splice(i, 1); n.order.splice(to, 0, sel); return { work: n, ui: { sel }, merge: 'job' + sel };
    },
    sheet(level, work, result) {
      const rows = (result || patch.judge(level, work)).rows.map((r) => ({ ok: result ? r.ok : null, frame: { t: r.t }, cells: [r.name, r.right ? T(SERVE[r.right] === '-' ? 'mod.f.bounced' : 'mod.f.works') : T('mod.f.want'), result ? r.got : ''] }));
      return table('mod.f.h.what', rows);
    },
  };

  // ================================================================== a work that a machine can read, else its start (an old save, another version)
  const int = (v, a, b) => Number.isInteger(v) && v >= a && v <= b, arr = Array.isArray;
  const READS = {
    pages: (l, w) => !!w.pt && PROG.every((p) => arr(w.pt[p]) && w.pt[p].length === 4 && w.pt[p].every((e) => e === '-' || /^[1-7][rw]$/.test(e))),
    gate: (l, w) => !!w.lock && LOCKS.every((k) => int(+w.lock[k], 0, 1)) && arr(w.gate) && w.gate.length <= MAXCARDS && w.gate.every((c) => CARDS.includes(c)),
    blit: (l, w) => arr(w.ops) && w.ops.length <= MAXOPS && w.ops.every((o) => { const H = l.want.length; return !!o && OPS.includes(o.op) && int(o.w, 1, 16) && int(o.h, 1, H) && int(o.x, 0, 16 - o.w) && int(o.y, 0, H - o.h) && (o.op !== 'copy' || (int(o.X, 0, 16 - o.w) && int(o.Y, 0, H - o.h))); }),
    score: (l, w) => arr(w.w) && w.w.length === 4 && w.w.every((v) => int(v, -WMAX, WMAX)),
    patch: (l, w) => arr(w.order) && w.order.length === Object.keys(l.jobs).length && Object.keys(l.jobs).every((j) => w.order.includes(j)) && !!w.right && RIGHTS.every((k) => 'wr-'.includes(w.right[k] || '?')),
  };
  const sane = (level, work) => { try { if (work && READS[level.machine](level, work)) return work; } catch (e) { /* not a work */ } return of(level).start(level); };

  // ================================================================== the engine of the stage
  const MACHINES = { pages, gate, blit, score, patch };
  const of = (level) => { const m = MACHINES[level.machine]; if (!m) throw new Error('level ' + level.id + ': no machine ' + level.machine); return m; };
  const def = {
    empty: (level) => of(level).start(level),
    judge(level, work) {
      const r = of(level).judge(level, sane(level, work)), par = level.par || {}, m = r.metrics;
      r.stars = SPICE.Stars.count(level, r.passed, m, par);
      return r;
    },
    text: (level, work) => of(level).text(level, sane(level, work)),
    parse(level, text) { const r = of(level).parse(level, text); return { work: r.errors.length ? null : r.work, errors: r.errors }; },
    stars: (level) => of(level).stars(level),
    reached: (level, work, name) => of(level).reached(level, sane(level, work), name),
    // for the view, which keeps what sane() gives it
    sane,
    ui0: (level) => of(level).ui0(level),
    look: (level, work, ui) => of(level).look(level, work, ui),
    /** While a moment of a run stands on the stage, a tap means what is shown there; every tap but prev and next goes back to the work. */
    tap(level, work, ui, id) {
      const m = of(level), at = ui.frame && ui.result && m.here ? m.here(ui) : {}, q = m.tap(level, work, Object.assign({}, ui, at), id);
      return Object.assign({}, q, { ui: Object.assign({ frame: null, bare: false }, at, q.ui) });
    },
    ended(level, work, result) { const m = of(level), F = result.frames; return Object.assign({ frame: result.passed ? null : F[F.length - 1] || null }, m.ended ? m.ended(work, result) : {}); },
    sheet: (level, work, result) => of(level).sheet(level, work, result),
    // for the tools
    parts: { plain, attack, paint, beats, night, switchOver, runList, NEED, SERVE, CARDS, LOCKS, PROG, RIGHTS, PLACES },
  };
  if (SPICE.Stage) SPICE.Stage.engine('kernel', def);
  if (typeof module !== 'undefined' && module.exports) module.exports = def;
})(typeof globalThis !== 'undefined' ? globalThis : this);
