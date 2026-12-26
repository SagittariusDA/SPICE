/* SPICE — lanes-engine.js: the stage 「lanes × beats」 of tier 11 (多核与存储层次, mc-1 … mc-4; docs/DESIGN-v21-mc.md).
 *
 * One picture for four machines: who (a lane) does what at which beat. level.machine names the machine:
 *   pipe   mc-1  four stations: latches between them, two bypasses, the order of eight instructions
 *   cache  mc-2  two caches: every bit of a page number is compared, picks the line or picks the cell
 *   share  mc-3  the rule table of a coherence protocol, tried in every order of events
 *   crew   mc-4  twenty blocks for six nodes, and whom the arbiter of the bus asks first
 *
 * Besides the functions of the stage contract (CONTRACT §15) the engine describes its picture, so that the view
 * (lanes-view.js) paints descriptions and knows no rule of any machine:
 *   show(level, work, { pick, beat, run }) → { desk, chart, strip, gauge }     see DESIGN-v21 §3 for the shapes
 *       pick: what the player chose ('row:3', 'brush:t', 'cell:S.write'), beat: the beat, access or step looked at,
 *       run: the result's stage object after a run (the picture is then the run's: the tape or the order that failed)
 *   act(level, work, act) → the new work after a tap on something with that act ('cut:0', 'bit:L1:5:t', …)
 *   sheet(level, work, run) → { head: [3 words], rows: [{ ok: true | false | null, cells: [3 words] }] }
 * Pure data and rules, no DOM; safe under Node. Beats count from 0 here and from 1 on the screen. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (!SPICE.Stage && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('../stage.js');
  const T = (key, params) => (SPICE.I18N ? SPICE.I18N.t(key, params) : key);
  const TONES = ['a', 'b', 'c', 'd', 'e', 'f'];
  const range = (n) => Array.from({ length: n }, (_, i) => i);
  const sum = (l) => l.reduce((s, x) => s + x, 0);
  const copy = (v) => JSON.parse(JSON.stringify(v));
  const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

  // ================================================================== mc-1: the pipeline
  // work: { cut: [IF/ID, ID/EX, EX/WB], by: [WB→EX, WB→ID], order: [line numbers; −1 … −4: a beat of waiting] }
  const GAPS = ['IF/ID', 'ID/EX', 'EX/WB'], WIRES = ['WB->EX', 'WB->ID'], WAITS = 4;
  const ALU = { MOV: (a, b) => b, ADD: (a, b) => a + b, SUB: (a, b) => a - b, AND: (a, b) => a & b, OR: (a, b) => a | b };

  /** 'ADD R1,R0' → { op, text, w: the register it writes, a, b: the registers it reads, n: its number }; null: a bubble */
  function instruction(text) {
    const m = /^([A-Z]+)\s+(R[0-3]|#\d+)(?:\s*,\s*(R[0-3]|#\d+))?$/i.exec(String(text).trim());
    if (!m) throw new Error('not an instruction: ' + text);
    const op = m[1].toUpperCase(), reg = (x) => (x && /^r/i.test(x) ? +x.slice(1) : null), num = (x) => (x && x[0] === '#' ? +x.slice(1) : null);
    if (op === 'IN') return { op, text, w: reg(m[2]), a: null, b: null, n: null };
    if (op === 'OUT') return { op, text, w: null, a: null, b: reg(m[2]), n: num(m[2]) };
    return { op, text, w: reg(m[2]), a: op === 'MOV' ? null : reg(m[2]), b: reg(m[3]), n: num(m[3]) };
  }
  const lineText = (level, id) => (id < 0 ? T('mc.pipe.wait') : level.pipe.lines[id]);
  const inOrder = (level, work) => { const all = level.pipe.lines.map(instruction); return work.order.map((k) => (k < 0 ? null : all[k])); };

  /** One line after the other, as tier 8 does it: what the program reports. */
  function oneByOne(ins, tape, old) {
    const r = old.slice(), out = []; let next = 0;
    ins.forEach((x) => {
      if (!x) return;
      const b = x.n != null ? x.n : r[x.b];
      if (x.op === 'IN') r[x.w] = tape[next++]; else if (x.op === 'OUT') out.push(b); else r[x.w] = ALU[x.op](r[x.a], b) & 15;
    });
    return out;
  }
  /** When each instruction stands in each station, and where each register it reads comes from. Stations without a latch
   * between them are one room: one instruction at a time. An instruction moves on when the next room is free. */
  function timing(ins, work) {
    const rooms = [{ at: 0 }];
    work.cut.forEach((c, g) => { if (c) rooms.push({ at: g + 1 }); });
    rooms.forEach((r, k) => { r.len = (k + 1 < rooms.length ? rooms[k + 1].at : 4) - r.at; });
    const when = []; let ahead = null;
    ins.forEach(() => {
      const enter = [];
      rooms.forEach((r, k) => { enter.push(Math.max(k ? enter[k - 1] + rooms[k - 1].len : 0, ahead ? ahead.leave[k] : 0)); });
      const leave = rooms.map((r, k) => (k + 1 < rooms.length ? enter[k + 1] : enter[k] + r.len)), at = [], till = [];
      rooms.forEach((r, k) => { for (let o = 0; o < r.len; o++) { at.push(enter[k] + o); till.push(o + 1 < r.len ? enter[k] + o + 1 : leave[k]); } });
      ahead = { leave, at, till, read: till[1] - 1 };           // read: the last beat in 译码, when the registers are looked up
      when.push(ahead);
    });
    const links = [];
    ins.forEach((x, i) => {
      if (!x) return;
      ['a', 'b'].forEach((side) => {
        const r = x[side]; if (r == null) return;
        let j = i - 1; while (j >= 0 && !(ins[j] && ins[j].w === r)) j--;
        const put = j >= 0 ? when[j].at[3] : -1;
        if (put < when[i].read) return;                          // out of the cabinet in time
        const wire = put === when[i].read ? 1 : 0;               // seen in 译码, or one beat later in 执行
        links.push({ from: j, to: i, side, reg: r, beat: put, wire, ok: !!work.by[wire] });
      });
    });
    return { when, links, by: work.by, beats: when.length ? when[when.length - 1].till[3] : 0 };
  }
  /** The pipeline at work on one tape. → { out, took: [per instruction { a, b }], res } */
  function pipeline(ins, t, tape, old) {
    const r = old.slice(), res = [], took = ins.map(() => ({})), out = [], at = {}; let next = 0;
    t.when.forEach((w, i) => { (at[w.at[2]] = at[w.at[2]] || {}).ex = i; (at[w.read] = at[w.read] || {}).id = i; (at[w.at[3]] = at[w.at[3]] || {}).wb = i; });
    for (let b = 0; b < t.beats; b++) {
      const s = at[b]; if (!s) continue;
      const w = s.wb, has = (reg) => w != null && ins[w] && ins[w].w === reg;       // a bypass hands over what is being written back, if it is that register
      if (s.ex != null && ins[s.ex]) {
        const x = ins[s.ex], k = took[s.ex];
        ['a', 'b'].forEach((side) => { if (x[side] != null && t.by[0] && has(x[side])) k[side] = res[w]; });
        const y = x.n != null ? x.n : k.b;
        if (x.op === 'IN') res[s.ex] = tape[next++]; else if (x.op === 'OUT') { out.push(y); res[s.ex] = y; } else res[s.ex] = ALU[x.op](k.a, y) & 15;
      }
      if (s.id != null && ins[s.id]) {
        const x = ins[s.id], k = took[s.id];
        ['a', 'b'].forEach((side) => { if (x[side] != null) k[side] = t.by[1] && has(x[side]) ? res[w] : r[x[side]]; });
      }
      if (w != null && ins[w] && ins[w].w != null) r[ins[w].w] = res[w];
    }
    return { out, took, res };
  }

  const pipe = {
    clean(level, w) {
      const n = level.pipe.lines.length, order = [], from = w && Array.isArray(w.order) ? w.order : [], bit = (l, i) => (l && l[i] ? 1 : 0);
      from.forEach((k) => { if (Number.isInteger(k) && k >= -WAITS && k < n && !order.includes(k)) order.push(k); });
      range(n).forEach((k) => { if (!order.includes(k)) order.push(k); });
      return { cut: range(3).map((i) => bit(w && w.cut, i)), by: range(2).map((i) => bit(w && w.by, i)), order };
    },
    judge(level, work) {
      const P = level.pipe, ins = inOrder(level, work), given = P.lines.map(instruction), t = timing(ins, work);
      const metrics = { size: sum(work.cut) + sum(work.by), speed: t.beats };
      const tapes = level.tests.map((x) => x.tape), seen = new Set(tapes.map(String));
      range(256).forEach((k) => { const x = [k >> 4, k & 15]; if (!seen.has(String(x))) tapes.push(x); });
      let bad = null, others = 0;
      const rows = [];
      tapes.forEach((tape, k) => {
        const want = oneByOne(given, tape, P.old), got = pipeline(ins, t, tape, P.old).out, ok = same(got, want);
        if (!ok && !bad) bad = { tape, want, got };
        if (k < level.tests.length) rows.push({ ok, cells: [T('mc.pipe.row.tape', { n: tape.join('、') }), want.join('、'), got.join('、')] });
        else if (!ok) others++;
      });
      const rest = tapes.length - level.tests.length, fast = t.beats <= P.limit;
      rows.push({ ok: !others, cells: [T('mc.pipe.row.rest', { n: rest }), T('mc.row.right'), others ? T('mc.pipe.row.off', { n: others }) : T('mc.row.right')] });
      rows.push({ ok: fast, cells: [T('mc.pipe.row.beats'), T('mc.row.most', { n: P.limit }), String(t.beats)] });
      if (bad) {
        const alone = oneByOne(ins, bad.tape, P.old), l = t.links.filter((x) => !x.ok).sort((x, y) => x.beat - y.beat)[0];
        if (!same(alone, bad.want) || !l) {
          return { message: T('mc.pipe.order', { tape: bad.tape.join('、'), want: bad.want.join('、'), got: alone.join('、') }), at: t.beats, metrics, rows, tape: bad.tape };
        }
        const see = pipeline(ins, t, bad.tape, P.old);
        return { message: T('mc.pipe.stale', { beat: l.beat + 1, line: ins[l.to].text, reg: 'R' + l.reg, old: see.took[l.to][l.side], from: ins[l.from].text, now: see.res[l.from] }), at: l.beat, metrics, rows, tape: bad.tape };
      }
      if (!fast) return { message: T('mc.pipe.slow', { n: t.beats, limit: P.limit }), at: P.limit, metrics, rows };
      return { passed: true, message: T('mc.pipe.pass', { n: t.beats, before: P.before }), at: null, metrics, rows };
    },
    act(level, w, verb, x) {
      const k = +x, i = w.order.indexOf(k), swap = (j) => { [w.order[i], w.order[j]] = [w.order[j], w.order[i]]; };
      if (verb === 'cut') w.cut[k] ^= 1;
      else if (verb === 'by') w.by[k] ^= 1;
      else if (verb === 'up' && i > 0) swap(i - 1);
      else if (verb === 'down' && i >= 0 && i + 1 < w.order.length) swap(i + 1);
      else if (verb === 'wait' && i >= 0) { const free = range(WAITS).map((n) => -1 - n).find((n) => !w.order.includes(n)); if (free) w.order.splice(i, 0, free); }
      else if (verb === 'drop' && k < 0 && i >= 0) w.order.splice(i, 1);
      return w;
    },
    show(level, work, ui) {
      const P = level.pipe, ins = inOrder(level, work), t = timing(ins, work), tape = (ui.run && ui.run.tape) || level.tests[0].tape, see = pipeline(ins, t, tape, P.old);
      const b = ui.beat, picked = /^row:(-?\d+)$/.exec(ui.pick || ''), id = picked ? +picked[1] : null, i = picked ? work.order.indexOf(id) : -1;
      const inside = (s) => (b == null ? -1 : t.when.findIndex((w) => w.at[s] <= b && b < w.till[s]));
      const chips = [];
      range(4).forEach((s) => {
        const who = inside(s);
        chips.push({ id: 'station:' + s, text: T('mc.pipe.st.' + s), sub: who < 0 ? '' : lineText(level, work.order[who]).split(',')[0], lit: who >= 0, tone: who >= 0 && work.order[who] >= 0 ? TONES[P.board[work.order[who]]] : 'dim' });
        if (s < 3) chips.push({ id: 'cut:' + s, text: work.cut[s] ? T('mc.pipe.cut') : T('mc.pipe.gap'), on: !!work.cut[s], act: 'cut:' + s, tone: 'ok' });
      });
      const wires = range(2).map((k) => ({ id: 'by:' + k, text: T('mc.pipe.by.' + k), sub: T('mc.pipe.via.' + k), on: !!work.by[k], act: 'by:' + k, tone: 'ok', wide: true, lit: b != null && t.links.some((l) => l.ok && l.wire === k && l.beat === b) }));
      const stale = t.links.filter((l) => !l.ok), bars = [], short = (s) => T('mc.pipe.one.' + s);
      ins.forEach((x, k) => range(4).forEach((s) => {
        const w = t.when[k], red = stale.some((l) => l.to === k && (l.wire ? 1 : 2) === s);
        bars.push({ lane: k, at: w.at[s], len: w.till[s] - w.at[s], text: x ? short(s) : '', val: x && s === 2 && see.res[k] != null ? String(see.res[k]) : '', tone: x ? TONES[P.board[work.order[k]]] : 'idle', kind: 'span', mark: red ? 'bad' : null });
      }));
      let say = T('mc.pipe.pick');
      if (i >= 0 && id < 0) say = T('mc.pipe.say.wait');
      else if (i >= 0) {
        const mine = t.links.filter((l) => l.to === i), no = mine.find((l) => !l.ok), line = ins[i].text;
        if (no) say = T('mc.pipe.say.bad', { line, reg: 'R' + no.reg, old: see.took[i][no.side], from: ins[no.from].text });
        else if (mine.length) say = T('mc.pipe.say.hand', { line, reg: 'R' + mine[0].reg });
        else say = T('mc.pipe.say.ok', { line });
      }
      const n = sum(work.cut) + sum(work.by);
      return {
        desk: [{ id: 'stations', title: T('mc.pipe.desk'), cols: 7, rows: [{ chips }] }, { id: 'wires', title: T('mc.pipe.wires'), cols: 2, rows: [{ chips: wires }], tracks: wires.map((w, k) => ({ from: 'station:3', to: 'station:' + (2 - k), on: w.on, lit: w.lit })) }],
        chart: { id: 'chart', by: 'lane', unit: T('mc.unit.beat'), to: t.beats, limit: P.limit, bars,
          title: T('mc.pipe.chart', { tape: tape.join('、'), out: see.out.join('、') }),
          lanes: work.order.map((k) => ({ id: 'row:' + k, name: lineText(level, k), sub: k < 0 ? '' : T('mc.pipe.board', { n: P.board[k] + 1 }), tone: k < 0 ? 'idle' : TONES[P.board[k]], pick: 'row:' + k, on: k === id })),
          links: t.links.map((l) => ({ from: [l.from, l.beat], to: [l.to, l.beat], tone: l.ok ? 'hand' : 'bad' })) },
        strip: { id: 'strip', title: T('mc.pipe.strip'), say, rows: [[
          { id: 'up', text: T('mc.pipe.up'), act: 'up:' + id, off: i < 1 }, { id: 'down', text: T('mc.pipe.down'), act: 'down:' + id, off: i < 0 || i + 1 >= work.order.length },
          { id: 'wait', text: T('mc.pipe.add'), act: 'wait:' + id, off: i < 0 || work.order.filter((k) => k < 0).length >= WAITS },
          { id: 'drop', text: T('mc.pipe.drop'), act: 'drop:' + id, off: i < 0 || id >= 0 }]] },
        gauge: [{ text: T('mc.pipe.parts', { n }) }, { text: T('mc.pipe.beats', { n: t.beats }), tone: t.beats <= P.limit ? 'ok' : 'bad' },
          stale.length ? { text: T('mc.pipe.stales', { n: stale.length }), tone: 'bad' } : { text: T('mc.pipe.fresh'), tone: 'ok' }],
      };
    },
    reached(level, w, name) {
      const m = /^(cut|by):(\d)$/.exec(name);
      if (m) return !!w[m[1]][+m[2]];
      return name === 'cuts' ? sum(w.cut) === 3 : name === 'moved' ? !same(w.order, range(level.pipe.lines.length)) : false;
    },
    text(level, w) {
      const on = (names, bits) => names.filter((_, k) => bits[k]).join(' ') || 'none';
      return ['.latch  ' + on(GAPS, w.cut), '.bypass ' + on(WIRES, w.by), ''].concat(w.order.map((k) => (k < 0 ? 'NOP' : level.pipe.lines[k]))).join('\n') + '\n';
    },
    parse(level, text, fail) {
      const w = { cut: [0, 0, 0], by: [0, 0], order: [] }, lines = level.pipe.lines, squeeze = (s) => s.toUpperCase().replace(/\s*,\s*/g, ',').replace(/\s+/g, ' ').trim();
      const known = lines.map(squeeze); let waits = 0;
      text.split('\n').forEach((raw, k) => {
        const s = squeeze(raw.replace(/;.*$/, '')); if (!s) return;
        const m = /^\.(LATCH|BYPASS)\b\s*(.*)$/.exec(s);
        if (m) {
          const names = m[1] === 'LATCH' ? GAPS : WIRES, bits = m[1] === 'LATCH' ? w.cut : w.by;
          m[2].split(/[\s,]+/).filter((x) => x && x !== 'NONE').forEach((x) => { const at = names.findIndex((n) => n.toUpperCase() === x); if (at < 0) fail(k, T('mc.parse.word', { word: x, list: names.join(' ') })); else bits[at] = 1; });
        } else if (s === 'NOP') { if (waits < WAITS) w.order.push(-1 - waits++); else fail(k, T('mc.parse.waits', { n: WAITS })); } else {
          const at = known.indexOf(s);
          if (at < 0) fail(k, T('mc.parse.line', { line: raw.trim() })); else if (w.order.includes(at)) fail(k, T('mc.parse.twice', { line: lines[at] })); else w.order.push(at);
        }
      });
      lines.forEach((l, k) => { if (!w.order.includes(k)) fail(null, T('mc.parse.lost', { line: l })); });
      return w;
    },
  };

  // ================================================================== mc-2: the two caches
  // work: { L1: { roles: 'ttttoo' from A5 to A0, ways }, L2: … }; t: compared (对暗号), i: picks the line (挑行),
  // o: picks the cell in a line (挑格; only the lowest bits: a line holds neighbouring pages), -: nobody looks at it
  const ROLES = ['t', 'i', 'o', '-'], WAYS = [1, 2, 4];
  const bitOf = (page, k) => (page >> k) & 1;
  const gather = (C, roles, page, role) => { let v = 0; for (let k = 0; k < C.bits; k++) if (roles[k] === role) v = v * 2 + bitOf(page, C.bits - 1 - k); return v; };
  const count = (roles, role) => Array.from(roles).filter((r) => r === role).length;
  const cellsOf = (c) => Math.pow(2, count(c.roles, 'i') + count(c.roles, 'o')) * c.ways;
  const gatesOf = (c) => count(c.roles, 't') * c.ways;
  function tidy(roles) {                                          // 挑格 only from A0 upwards without a hole
    const r = Array.from(roles); let low = true;
    for (let k = r.length - 1; k >= 0; k--) { if (r[k] !== 'o') low = false; else if (!low) r[k] = '-'; }
    return r.join('');
  }
  /** The whole trace. → steps: { page, where: 0 L1, 1 L2, 2 the warehouse, got: the page that came, looks: [per cache asked] } */
  function trace(level, work) {
    const C = level.cache, near = C.near.map((n) => ({ roles: work[n.id].roles, ways: work[n.id].ways, lines: new Map() }));
    return level.tests.map(({ page }) => {
      const looks = []; let where = near.length, got = page;
      const cell = (c, p) => gather(C, c.roles, p, 'o'), base = (c, p) => p - cell(c, p);
      for (let k = 0; k < near.length; k++) {
        const c = near[k], line = gather(C, c.roles, page, 'i'), tag = gather(C, c.roles, page, 't'), l = c.lines.get(line) || [], hit = l.findIndex((e) => e.tag === tag);
        looks.push({ line, held: l.map((e) => e.base), hit });
        if (hit >= 0) { where = k; got = l[hit].base + cell(c, page); break; }
      }
      for (let k = 0; k <= Math.min(where, near.length - 1); k++) {
        const c = near[k], line = gather(C, c.roles, page, 'i'), tag = gather(C, c.roles, page, 't'), l = (c.lines.get(line) || []).slice(), hit = l.findIndex((e) => e.tag === tag);
        l.unshift(hit >= 0 ? l.splice(hit, 1)[0] : { tag, base: base(c, got) });
        c.lines.set(line, l.slice(0, c.ways));
      }
      return { page, where, got, looks };
    });
  }
  const tableOf = (level, page) => level.cache.tables.findIndex((t) => page >= t.first && page < t.first + t.n);
  const pageName = (level, page) => { const t = level.cache.tables[tableOf(level, page)]; return T(t ? 'mc.cache.' + t.id + '.1' : 'mc.cache.page', { n: page }); };
  const place = (level, k) => T('mc.cache.' + (level.cache.near[k] ? level.cache.near[k].id : 'far'));
  const job = (kind, r) => T('mc.cache.' + kind + '.' + (r === '-' ? 'none' : r));       // role: 对暗号 挑行 挑格 不看; one: the same in one character
  const percent = (x) => String(Math.floor(x * 1000 + 1e-9) / 10);

  const cache = {
    clean(level, w) {
      const C = level.cache, r = {};
      C.near.forEach((n) => {
        const c = (w && w[n.id]) || {}, roles = range(C.bits).map((k) => (ROLES.includes((c.roles || '')[k]) ? c.roles[k] : '-')).join('');
        r[n.id] = { roles: tidy(roles), ways: WAYS.includes(c.ways) ? c.ways : 1 };
      });
      return r;
    },
    facts(level, work) {
      const C = level.cache, steps = trace(level, work), beats = C.near.map((n) => n.beats).concat(C.far), n = steps.length, far = steps.filter((s) => s.where === C.near.length).length;
      const idle = []; C.near.forEach((c, k) => Array.from(work[c.id].roles).forEach((r, i) => { if (r === '-') idle.push({ k, bit: C.bits - 1 - i }); }));
      return { steps, idle, wrong: steps.findIndex((s) => s.got !== s.page), over: C.near.findIndex((c) => cellsOf(work[c.id]) > c.cells), n, far, rate: 1 - far / n,
        size: sum(C.near.map((c) => gatesOf(work[c.id]))), beats: sum(steps.map((s) => beats[s.where])) };
    },
    judge(level, work) {
      const C = level.cache, f = cache.facts(level, work), metrics = { size: f.size, speed: f.beats }, bits = C.bits * C.near.length, errs = f.steps.filter((s) => s.got !== s.page).length;
      const rows = [{ ok: !f.idle.length, cells: [T('mc.cache.row.bits'), String(bits), String(bits - f.idle.length)] }]
        .concat(C.near.map((c, k) => ({ ok: cellsOf(work[c.id]) <= c.cells, cells: [T('mc.cache.row.cells', { where: place(level, k) }), T('mc.row.most', { n: c.cells }), String(cellsOf(work[c.id]))] })),
          [{ ok: !errs, cells: [T('mc.cache.row.pages', { n: f.n }), T('mc.row.right'), errs ? T('mc.cache.row.off', { n: errs }) : T('mc.row.right')] },
            { ok: f.rate >= C.need, cells: [T('mc.cache.row.rate'), T('mc.row.least', { n: percent(C.need) + ' %' }), percent(f.rate) + ' %'] }]);
      if (f.wrong >= 0) { const s = f.steps[f.wrong]; return { message: T('mc.cache.wrong', { n: f.wrong + 1, want: pageName(level, s.page), where: place(level, s.where), got: pageName(level, s.got) }), at: f.wrong, metrics, rows }; }
      if (f.idle.length) { const x = f.idle[0], p = level.tests[0].page; return { message: T('mc.cache.idle', { where: place(level, x.k), bit: 'A' + x.bit, a: Math.min(p, p ^ (1 << x.bit)), b: Math.max(p, p ^ (1 << x.bit)) }), at: 0, metrics, rows }; }
      if (f.over >= 0) { const c = C.near[f.over]; return { message: T('mc.cache.cells', { where: place(level, f.over), cap: c.cells, n: cellsOf(work[c.id]) }), at: 0, metrics, rows }; }
      if (f.rate < C.need) return { message: T('mc.cache.rate', { n: f.n, m: f.far, rate: percent(f.rate), need: percent(C.need) }), at: f.n, metrics, rows };
      return { passed: true, message: T('mc.cache.pass', { rate: percent(f.rate), n: f.beats }), at: null, metrics, rows };
    },
    act(level, w, verb, id, bit, role) {
      const c = w[id]; if (!c) return w;
      if (verb === 'ways') c.ways = WAYS[(WAYS.indexOf(c.ways) + 1) % WAYS.length];
      if (verb !== 'bit' || !ROLES.includes(role)) return w;
      const r = Array.from(c.roles), k = level.cache.bits - 1 - bit;
      // 挑格 takes every lower bit along; a bit that leaves 挑格 takes the higher ones along: a line has no holes
      if (role === 'o') { for (let i = k; i < r.length; i++) r[i] = 'o'; } else { const was = r[k] === 'o'; r[k] = role; if (was) for (let i = k - 1; i >= 0 && r[i] === 'o'; i--) r[i] = role; }
      c.roles = tidy(r.join(''));
      return w;
    },
    show(level, work, ui) {
      const C = level.cache, f = cache.facts(level, work), b = ui.beat != null ? Math.min(ui.beat, f.n - 1) : null, now = b == null ? null : f.steps[b], tone = (page) => TONES[tableOf(level, page)] || 'dim';
      const brush = /^brush:([tio-])$/.test(ui.pick || '') ? ui.pick.slice(6) : 't', bits = range(C.bits).map((k) => C.bits - 1 - k);
      const pages = C.tables.map((t) => ({ head: T('mc.cache.' + t.id), sub: t.first + '–' + (t.first + t.n - 1), chips: bits.map((k) => {
        const l = range(t.n).map((i) => bitOf(t.first + i, k)), all = l.every((x) => x === l[0]);
        return { id: 'page:' + t.id + ':' + k, text: all ? String(l[0]) : '·', tone: all ? tone(t.first) : 'dim', lit: !!now && tableOf(level, now.page) === C.tables.indexOf(t) };
      }).concat(null) }));
      pages.push({ id: 'want', head: T('mc.cache.want'), sub: '', chips: bits.map((k) => ({ id: 'want:' + k, text: now ? String(bitOf(now.page, k)) : '', tone: now ? tone(now.page) : 'dim', lit: !!now })).concat(null) });
      const caches = C.near.map((c, x) => {
        const w = work[c.id], look = now && now.looks[x], held = look && look.held[Math.max(look.hit, 0)], used = cellsOf(w);
        const chips = bits.map((k, i) => {
          const r = w.roles[i], chip = { id: 'bit:' + c.id + ':' + k, text: job('one', r), tone: { t: 'ok', i: 'warn', o: 'idle', '-': 'dim' }[r], on: r !== '-', act: 'bit:' + c.id + ':' + k + ':' + brush, sub: now ? '' : 'A' + k };
          if (look && r !== '-') { chip.sub = String(bitOf(now.page, k)); if (r === 't' && held != null) { const eq = bitOf(held, k) === bitOf(now.page, k); chip.sub = eq ? '=' : '≠'; chip.mark = eq ? 'ok' : 'bad'; } }
          return chip;
        });
        chips.push({ id: 'ways:' + c.id, text: T('mc.cache.ways', { n: w.ways }), sub: '', tone: 'idle', on: w.ways > 1, act: 'ways:' + c.id });
        return { id: c.id, head: place(level, x), sub: T('mc.cache.used', { n: used, cap: c.cells }), tone: used > c.cells ? 'bad' : '', chips };
      });
      let say = job('pick', brush);
      if (now && !ui.told) {
        // why it was not nearer: what stands in the line of the last cache that did not have it
        const k = now.where - 1, look = now.looks[k], beats = C.near.map((n) => n.beats).concat(C.far)[now.where], v = { n: b + 1, want: pageName(level, now.page), where: place(level, now.where), beats };
        if (now.got !== now.page) say = T('mc.cache.say.wrong', Object.assign(v, { got: pageName(level, now.got) }));
        else if (k < 0) say = T('mc.cache.say.hit', v);
        else {
          const run = Math.pow(2, count(work[C.near[k].id].roles, 'o')), names = look.held.map((p) => (run > 1 ? T('mc.cache.run', { page: pageName(level, p), n: run }) : pageName(level, p)));
          const held = names.length > 2 ? T('mc.cache.more', { list: names.slice(0, 2).join('、'), n: names.length }) : names.join('、');
          say = T(held ? 'mc.cache.say.miss' : 'mc.cache.say.empty', Object.assign(v, { near: place(level, k), line: look.line, held }));
        }
      }
      return {
        desk: [{ id: 'pages', title: T('mc.cache.pages'), heads: bits.map((k) => 'A' + k).concat(''), cols: 7, rows: pages }, { id: 'caches', title: T('mc.cache.desk'), cols: 7, rows: caches }],
        chart: { id: 'chart', by: 'beat', unit: T('mc.unit.nth'), to: f.n, limit: null, title: T('mc.cache.chart', { n: f.n }), beat: b, links: [],
          lanes: range(C.near.length + 1).map((k) => ({ id: 'lane:' + k, name: place(level, k), sub: T('mc.cache.cost', { n: C.near.map((n) => n.beats).concat(C.far)[k], m: f.steps.filter((s) => s.where === k).length }), tone: '' })),
          bars: f.steps.map((s, k) => ({ lane: s.where, at: k, len: 1, text: '', tone: tone(s.page), kind: 'span', mark: s.got !== s.page ? 'bad' : null })) },
        strip: { id: 'strip', title: T('mc.cache.strip'), say, rows: [ROLES.map((r) => ({ id: 'brush:' + r, text: job('role', r), sub: job('sub', r), pick: 'brush:' + r, on: r === brush, tone: { t: 'ok', i: 'warn', o: 'idle', '-': 'dim' }[r] }))] },
        gauge: [{ text: T('mc.cache.gates', { n: f.size }) }, { text: T('mc.cache.beats', { n: f.beats }) },
          f.idle.length ? { text: T('mc.cache.idles', { n: f.idle.length }), tone: 'warn' } : { text: T('mc.cache.near', { n: percent(f.rate) }), tone: f.wrong >= 0 || f.rate < C.need ? 'bad' : 'ok' }],
      };
    },
    reached(level, w, name) {
      const all = (id) => !w[id].roles.includes('-');
      if (name === 'offset') return w.L1.roles.endsWith('oo');
      return name === 'bits' ? level.cache.near.every((n) => all(n.id)) : name === 'bit' ? level.cache.near.some((n) => /[tio]/.test(w[n.id].roles)) : !!w[name] && all(name);
    },
    text(level, w) {
      const C = level.cache, names = (roles, role) => Array.from(roles).map((r, k) => (r === role ? 'A' + (C.bits - 1 - k) : null)).filter(Boolean);
      return C.near.map((n) => {
        const c = w[n.id], pick = (role) => names(c.roles, role).join(' & ') || 'none', hit = names(c.roles, 't').map((a) => '(' + a + ' xnor ' + a.replace('A', 'T') + ')');
        return [n.id + ': block', '  WAYS <= ' + c.ways + ';', '  LINE <= ' + pick('i') + ';', '  CELL <= ' + pick('o') + ';', '  HIT  <= ' + ['VALID'].concat(hit).join(' and ') + ';', 'end block;'].join('\n');
      }).join('\n\n') + '\n';
    },
    parse(level, text, fail) {
      const C = level.cache, w = {}; let now = null;
      C.near.forEach((n) => { w[n.id] = { roles: '-'.repeat(C.bits), ways: 1 }; });
      const put = (k, name, role) => {
        const m = /^A(\d+)$/i.exec(name), bit = m ? +m[1] : -1;
        if (bit < 0 || bit >= C.bits) return fail(k, T('mc.parse.word', { word: name, list: range(C.bits).map((i) => 'A' + (C.bits - 1 - i)).join(' ') }));
        const r = Array.from(w[now].roles), at = C.bits - 1 - bit;
        if (r[at] !== '-') return fail(k, T('mc.parse.job', { bit: 'A' + bit }));
        r[at] = role; w[now].roles = r.join('');
        return null;
      };
      text.split('\n').forEach((raw, k) => {
        const s = raw.replace(/--.*$/, '').trim(); if (!s) return;
        let m = /^(\w+)\s*:\s*block$/i.exec(s);
        if (m) { now = C.near.map((n) => n.id).find((id) => id.toLowerCase() === m[1].toLowerCase()) || null; if (!now) fail(k, T('mc.parse.word', { word: m[1], list: C.near.map((n) => n.id).join(' ') })); return; }
        if (/^end(\s+block)?\s*;$/i.test(s)) { now = null; return; }
        m = /^(\w+)\s*<=\s*(.*?);?$/.exec(s);
        if (!m || !now) { fail(k, T('mc.parse.line', { line: s })); return; }
        const key = m[1].toUpperCase(), v = m[2];
        if (key === 'WAYS') { if (WAYS.includes(+v)) w[now].ways = +v; else fail(k, T('mc.parse.word', { word: v, list: WAYS.join(' ') })); } else if (key === 'LINE' || key === 'CELL') {
          v.split(/[\s&,]+/).filter((x) => x && !/^none$/i.test(x)).forEach((x) => put(k, x, key === 'LINE' ? 'i' : 'o'));
        } else if (key === 'HIT') {
          v.split(/\s+and\s+/i).forEach((x) => { const h = /^\(?\s*(A\d+)\s+xnor\s+T(\d+)\s*\)?$/i.exec(x.trim()); if (h && h[1].slice(1) === h[2]) put(k, h[1], 't'); else if (!/^valid$/i.test(x.trim())) fail(k, T('mc.parse.line', { line: x.trim() })); });
        } else fail(k, T('mc.parse.line', { line: s }));
      });
      C.near.forEach((n) => { if (tidy(w[n.id].roles) !== w[n.id].roles) fail(null, T('mc.parse.cell', { where: n.id })); });
      return w;
    },
  };

  // ================================================================== mc-3: the rule table of the notes
  // work: { I: { read, write, get, inv }, S: …, M: … }, each cell { say: '' | 'get' | 'inv' | 'wb' | 'inv wb', to: 'I' | 'S' | 'M' }
  // I 空白, S 抄本, M 独占; read and write: what the node itself wants, get and inv: what it hears
  const STATES = ['I', 'S', 'M'], EVENTS = ['read', 'write', 'get', 'inv'], WORD = { read: 'Load', write: 'Store', get: 'OtherGet', inv: 'OtherInv' };
  const SAYS = { read: ['', 'get'], write: ['', 'inv', 'wb', 'inv wb'], get: ['', 'wb'], inv: ['', 'wb'] };
  const says = (cell, what) => cell.say.split(' ').includes(what);
  const works = (s, cell) => cell.say !== '' || cell.to !== s;      // a rule that does something

  // A world: s the states; v the numbers on the notes (null: empty) and age which writing each comes from (−1: none); book and
  // bookAge the ledger; now and nowAge the newest number. An old number that happens to equal the new one is still old.
  const world0 = (n, first) => ({ s: range(n).map(() => 'I'), v: range(n).map(() => null), age: range(n).map(() => -1), book: first, bookAge: 0, now: first, nowAge: 0 });
  /** One event: node i reads, or writes the number value. */
  function happen(rules, world, i, ev, value, cost) {
    const before = world.s.slice(), cell = rules[before[i]][ev], heard = []; let price = cost.own;
    const hear = (word) => {
      let back = -1;
      world.s.forEach((s, j) => {
        if (j === i) return;
        const c = rules[s][word];
        if (says(c, 'wb')) { price += cost.wb; if (back < 0 || world.age[j] < world.age[back]) back = j; }
        if (works(s, c)) heard.push({ node: j, word, from: s, to: c.to, wb: says(c, 'wb') });
        world.s[j] = c.to;
      });
      if (back >= 0) { world.book = world.v[back]; world.bookAge = world.age[back]; }      // an old note written into the ledger spoils it
    };
    const r = { node: i, ev, state: before[i], say: cell.say, before, heard, to: cell.to, bad: false, own: true };
    if (ev === 'read') {
      if (says(cell, 'get')) { price += cost.get; hear('get'); world.v[i] = world.book; world.age[i] = world.bookAge; r.own = false; }
      r.value = world.v[i]; r.bad = world.age[i] !== world.nowAge;
    } else {
      if (says(cell, 'inv')) { price += cost.inv; hear('inv'); }
      world.now = world.v[i] = r.value = value; world.age[i] = ++world.nowAge;
      if (says(cell, 'wb')) { price += cost.wb; world.book = value; world.bookAge = world.nowAge; }
    }
    world.s[i] = cell.to; r.price = price; r.book = world.book; r.now = world.now;
    return r;
  }
  function flow(rules, events, nodes, first, cost) {
    const world = world0(nodes, first);
    return events.map((e) => happen(rules, world, e.node, e.write == null ? 'read' : 'write', e.write, cost));
  }
  /** Every order of events of n nodes. A world is how many nodes are in each of six conditions (state, note new or not) and
   * whether the ledger is new: nodes are alike, so this covers all of them. → { worlds, path: the shortest way to an old
   * number as [{ code, ev }] or null } */
  function explore(rules, n) {
    const cells = STATES.map((s) => EVENTS.map((e) => { const c = rules[s][e]; return { to: STATES.indexOf(c.to), get: says(c, 'get'), inv: says(c, 'inv'), wb: says(c, 'wb') }; }));
    const key = (c, m) => ((((((c[0] * 7 + c[1]) * 7 + c[2]) * 7 + c[3]) * 7 + c[4]) * 7 + c[5]) * 2 + m);
    const start = { c: [n, 0, 0, 0, 0, 0], m: 1, up: null, act: null }, seen = new Set([key(start.c, 1)]), todo = [start];
    const way = (x, act) => { const l = [act]; while (x.up) { l.unshift(x.act); x = x.up; } return l; };
    for (let q = 0; q < todo.length; q++) {
      const x = todo[q];
      for (let code = 0; code < 6; code++) {
        if (!x.c[code]) continue;
        for (let e = 0; e < 2; e++) {
          const cell = cells[code >> 1][e], act = { code, ev: EVENTS[e] }; let c = x.c.slice(), m = x.m;
          c[code]--;
          const hear = (h) => { const d = [0, 0, 0, 0, 0, 0]; let any = false, stale = false; for (let k = 0; k < 6; k++) { if (!c[k]) continue; const r = cells[k >> 1][h]; if (r.wb) { any = true; if (!(k & 1)) stale = true; } d[r.to * 2 + (k & 1)] += c[k]; } c = d; if (any) m = stale ? 0 : 1; };
          if (e === 0) {
            let fresh = code & 1;
            if (cell.get) { hear(2); fresh = m; }
            if (!fresh) return { worlds: seen.size, path: way(x, act) };
            c[cell.to * 2 + 1]++;
          } else {
            if (cell.inv) hear(3);
            c = [c[0] + c[1], 0, c[2] + c[3], 0, c[4] + c[5], 0];
            m = cell.wb ? 1 : 0; c[cell.to * 2 + 1]++;
          }
          const id = key(c, m);
          if (!seen.has(id)) { seen.add(id); todo.push({ c, m, up: x, act }); }
        }
      }
    }
    return { worlds: seen.size, path: null };
  }
  /** The way of explore() with names: the first who writes is the shop, the next one met is the warehouse. */
  function retell(level, rules, path, n) {
    const S = level.share, world = world0(n, S.first), events = [], numbers = S.numbers;
    path.forEach((a) => {
      const node = range(n).find((j) => STATES.indexOf(world.s[j]) * 2 + (world.age[j] === world.nowAge ? 1 : 0) === a.code), e = { node };
      if (a.ev === 'write') e.write = numbers[events.filter((x) => x.write != null).length % numbers.length];
      happen(rules, world, node, a.ev, e.write, S.cost); events.push(e);
    });
    const names = [], first = events.find((e) => e.write != null); if (first) names.push(first.node);
    events.forEach((e) => { if (!names.includes(e.node)) names.push(e.node); });
    return { events: events.map((e) => Object.assign({}, e, { node: names.indexOf(e.node) })), nodes: n };
  }
  const nodeName = (k) => T('mc.node.' + k);
  const rulesOf = (w) => sum(STATES.map((s) => EVENTS.filter((e) => works(s, w[s][e])).length));
  const sayName = (ev, say) => T('mc.share.say.' + (say || (ev === 'get' || ev === 'inv' ? 'deaf' : 'mute')).replace(' ', ''));

  const share = {
    clean(level, w) {
      const r = {};
      STATES.forEach((s) => { r[s] = {}; EVENTS.forEach((e) => { const c = (w && w[s] && w[s][e]) || {}; r[s][e] = { say: SAYS[e].includes(c.say) ? c.say : '', to: STATES.includes(c.to) ? c.to : s }; }); });
      return r;
    },
    judge(level, work) {
      const S = level.share, tries = S.sizes.map((n) => Object.assign({ n }, explore(work, n))), day = flow(work, level.tests, S.nodes, S.first, S.cost), beats = sum(day.map((s) => s.price)), fast = beats <= S.limit;
      const metrics = { size: rulesOf(work), speed: beats }, bad = tries.find((t) => t.path);
      const rows = tries.map((t) => ({ ok: !t.path, cells: [T('mc.share.row.any', { n: t.n }), T('mc.share.row.fresh'), t.path ? T('mc.share.row.stale') : T('mc.share.row.worlds', { n: t.worlds })] }))
        .concat({ ok: fast, cells: [T('mc.share.row.day'), T('mc.row.most', { n: S.limit }), String(beats)] });
      if (bad) {
        const story = retell(level, work, bad.path, bad.n), steps = flow(work, story.events, bad.n, S.first, S.cost), last = steps[steps.length - 1], who = nodeName(last.node);
        const writer = steps.filter(s => s.ev === 'write').pop(), v = { who, old: last.value, now: last.now, writer: writer ? nodeName(writer.node) : '' };
        let message = last.value == null ? T(last.own ? 'mc.share.empty' : 'mc.share.wiped', v) : writer.node === last.node ? T('mc.share.self', v) : T(last.own ? 'mc.share.own' : 'mc.share.book', v);
        if (last.value != null && writer && writer.node !== last.node) {
          // A stale local copy points to the last write. A stale ledger points to how
          // the writer responded to the final read, using its state before that read.
          const state = last.own ? writer.state : last.before[writer.node];
          const event = last.own ? 'write' : 'get';
          message += T(last.own ? 'mc.share.wrote' : 'mc.share.heard', {
            writer: v.writer, st: T('mc.share.st.' + state), how: sayName(event, work[state][event].say),
          });
        }
        return { message, at: steps.length - 1, metrics, rows, story };
      }
      if (!fast) return { message: T('mc.share.slow', { n: beats, limit: S.limit }), at: day.length, metrics, rows };
      return { passed: true, message: T('mc.share.pass', { n: beats }), at: null, metrics, rows };
    },
    act(level, w, verb, cell, value) {
      const m = /^([ISM])\.(read|write|get|inv)$/.exec(cell || ''); if (!m) return w;
      const c = w[m[1]][m[2]], v = (value || '').replace('+', ' ');
      if (verb === 'say' && SAYS[m[2]].includes(v)) c.say = v;
      if (verb === 'to' && STATES.includes(v)) c.to = v;
      return w;
    },
    show(level, work, ui) {
      const S = level.share, story = ui.run && ui.run.story, events = story ? story.events : level.tests, n = story ? story.nodes : S.nodes, steps = flow(work, events, n, S.first, S.cost);
      const b = ui.beat != null ? Math.min(ui.beat, steps.length - 1) : null, now = b == null ? null : steps[b], pick = /^cell:([ISM])\.(\w+)$/.exec(ui.pick || ''), fired = new Set();
      if (now) { fired.add(now.state + '.' + now.ev); now.before.forEach((s, j) => { if (j === now.node) return; ['get', 'inv'].forEach((e) => { if (says({ say: now.say }, e)) fired.add(s + '.' + e); }); }); }
      const rows = STATES.map((s) => ({ id: s, head: T('mc.share.st.' + s), sub: s, chips: EVENTS.map((e) => {
        const c = work[s][e], id = s + '.' + e;
        return { id: 'cell:' + id, text: sayName(e, c.say), sub: T('mc.share.to', { st: T('mc.share.st.' + c.to) }), on: !!pick && pick[1] === s && pick[2] === e, tone: works(s, c) ? { I: 'idle', S: 'ok', M: 'warn' }[c.to] : 'dim', lit: fired.has(id), pick: 'cell:' + id };
      }) }));
      const bars = [], links = []; let book = S.first;
      steps.forEach((s, k) => {
        bars.push({ lane: s.node, at: k, len: 1, kind: 'span', hollow: s.ev === 'read', text: T('mc.share.did.' + s.ev, { n: s.value == null ? '？' : s.value }), short: s.value == null ? '？' : String(s.value), tone: TONES[s.node], mark: s.bad ? 'bad' : null });
        s.heard.forEach((h) => bars.push({ lane: h.node, at: k, len: 1, kind: 'dot', text: h.wb ? T('mc.share.say.wb') : T('mc.share.st.' + h.to), short: h.wb ? '↑' : h.to, tone: TONES[h.node] }));
        if (s.book !== book) bars.push({ lane: n, at: k, len: 1, kind: 'dot', text: String(s.book), short: String(s.book), tone: 'warn' });
        book = s.book;
        if (says(s, 'inv')) [0, n - 1].filter((j) => j !== s.node).forEach((j) => links.push({ from: [s.node, k], to: [j, k], tone: 'wait' }));
        if (says(s, 'get') || says(s, 'wb') || s.heard.some((h) => h.wb)) links.push({ from: [s.node, k], to: [n, k], tone: 'hand' });
      });
      const beats = sum(steps.map((s) => s.price)), stale = steps.filter((s) => s.bad).length;
      const words = (s) => (!s.say ? T('mc.share.quiet') : T('mc.share.shout', { word: sayName(s.ev, s.say) }));
      let say = T('mc.share.pick');
      if (pick) say = T('mc.share.ask', { st: T('mc.share.st.' + pick[1]), ev: T('mc.share.ev.' + pick[2]) });
      else if (now) say = T(now.bad ? 'mc.share.step.bad' : 'mc.share.step.ok', { n: b + 1, who: nodeName(now.node), did: T('mc.share.did.' + now.ev, { n: now.value == null ? '？' : now.value }), state: T('mc.share.st.' + now.state), price: now.price, how: words(now), now: now.now });
      const cell = pick && work[pick[1]][pick[2]], where = pick && pick[1] + '.' + pick[2];
      return {
        desk: [{ id: 'rules', title: T('mc.share.desk'), heads: EVENTS.map((e) => T('mc.share.ev.' + e)), cols: 4, rows }],
        chart: { id: 'chart', by: 'beat', unit: T('mc.unit.step'), to: steps.length, limit: null, title: story ? T('mc.share.story') : T('mc.share.chart', { n: S.first }), beat: b, bars, links,
          lanes: range(n).map((k) => ({ id: 'node:' + k, name: nodeName(k), sub: '', tone: TONES[k] })).concat({ id: 'book', name: T('mc.share.ledger'), sub: '', tone: 'warn' }) },
        strip: { id: 'strip', title: T('mc.share.strip'), say, rows: pick ? [
          SAYS[pick[2]].map((x) => ({ id: 'say:' + (x || 'none').replace(' ', '+'), text: sayName(pick[2], x), act: 'say:' + where + ':' + x.replace(' ', '+'), on: cell.say === x, tone: x ? 'ok' : 'dim' })),
          STATES.map((x) => ({ id: 'to:' + x, text: T('mc.share.to', { st: T('mc.share.st.' + x) }), act: 'to:' + where + ':' + x, on: cell.to === x, tone: { I: 'idle', S: 'ok', M: 'warn' }[x] }))] : [] },
        gauge: [{ text: T('mc.share.rules', { n: rulesOf(work) }) }].concat(story ? [] : [{ text: T('mc.share.beats', { n: beats }), tone: beats <= S.limit ? 'ok' : 'bad' }], stale ? { text: T('mc.share.stales', { n: stale }), tone: 'bad' } : { text: T('mc.share.good'), tone: 'ok' }),
      };
    },
    reached(level, w, name) { const m = /^([ISM])\.(\w+)$/.exec(name), was = share.clean(level, level.start); return name === 'rule' ? JSON.stringify(w) !== JSON.stringify(was) : !!m && works(m[1], w[m[1]][m[2]]); },
    text(level, w) {
      const act = { get: 'get', inv: 'inv', wb: 'writeback' }, pad = (s, n) => s + ' '.repeat(Math.max(0, n - s.length));
      return ['// I ' + T('mc.share.st.I') + '  S ' + T('mc.share.st.S') + '  M ' + T('mc.share.st.M')].concat(...STATES.map((s) => EVENTS.map((e) => {
        const c = w[s][e], body = c.say.split(' ').filter(Boolean).map((x) => act[x] + ';').join(' ');
        return pad('transition(' + s + ', ' + WORD[e] + ', ' + c.to + ')', 28) + '{ ' + body + (body ? ' ' : '') + '}';
      }))).join('\n') + '\n';
    },
    parse(level, text, fail) {
      const w = share.clean(level, null), seen = new Set(), word = { get: 'get', inv: 'inv', writeback: 'wb' };
      text.split('\n').forEach((raw, k) => {
        const s = raw.replace(/\/\/.*$/, '').trim(); if (!s) return;
        const m = /^transition\s*\(\s*([ISM])\s*,\s*(\w+)\s*,\s*([ISM])\s*\)\s*\{([^}]*)\}$/i.exec(s), ev = m && EVENTS.find((e) => WORD[e].toLowerCase() === m[2].toLowerCase());
        if (!m || !ev) { fail(k, T('mc.parse.line', { line: s })); return; }
        const st = m[1].toUpperCase(), acts = m[4].split(';').map((x) => x.trim().toLowerCase()).filter(Boolean), list = SAYS[ev].join(' ').split(' ').filter((x, i, l) => x && l.indexOf(x) === i);
        if (seen.has(st + ev)) { fail(k, T('mc.parse.twice', { line: 'transition(' + st + ', ' + WORD[ev] + ')' })); return; }
        seen.add(st + ev);
        const wrong = acts.find((x) => !list.includes(word[x]));
        if (wrong) { fail(k, T('mc.parse.word', { word: wrong, list: Object.keys(word).filter((x) => list.includes(word[x])).join(' ') })); return; }
        w[st][ev] = { say: ['get', 'inv', 'wb'].filter((x) => acts.some((y) => word[y] === x)).join(' '), to: m[3].toUpperCase() };
      });
      return w;
    },
  };

  // ================================================================== mc-4: six nodes and one bus
  // work: { map: [block → node], ask: [whom the arbiter asks, in this order], turn: true = it goes on behind the last speaker }
  const HOST = ['shop', 'depot', 'base', 'repair', 'clinic', 'club'];       // in the text; on the screen mc.node.0 … 5
  function neighbours(M) {
    const { w, h } = M;
    return range(w * h).map((b) => { const x = b % w, y = Math.floor(b / w), l = []; if (x) l.push(b - 1); if (x < w - 1) l.push(b + 1); if (y) l.push(b - w); if (y < h - 1) l.push(b + w); return l; });
  }
  /** Seconds of the whole picture. A node counts its blocks (those beside a foreign block first), calls out each of these once
   * (M.talk seconds, one voice on the bus at a time, all hear it), and joins its blocks when it has counted all of them and
   * heard every foreign neighbour. */
  function schedule(level, work) {
    const M = level.crew, near = neighbours(M), B = near.length, own = work.map, N = HOST.length;
    const rim = own.map((n, b) => near[b].some((x) => own[x] !== n)), list = range(N).map((n) => range(B).filter((b) => own[b] === n).sort((a, b) => (rim[b] - rim[a]) || (a - b)));
    const done = [], start = [], load = [], heard = [], bus = [], todo = list.map((l) => l.filter((b) => rim[b]));
    list.forEach((l, n) => { let t = 0; l.forEach((b) => { start[b] = t; t += M.secs[b]; done[b] = t; }); load[n] = t; });
    let t = 0, last = -1;
    while (todo.some((l) => l.length)) {
      const ready = range(N).filter((n) => todo[n].length && done[todo[n][0]] <= t);
      if (!ready.length) { t = Math.min(...todo.filter((l) => l.length).map((l) => done[l[0]])); continue; }
      const i = work.turn && last >= 0 ? work.ask.indexOf(last) + 1 : 0, order = work.ask.slice(i).concat(work.ask.slice(0, i)), n = order.find((x) => ready.includes(x)), b = todo[n].shift();
      bus.push({ node: n, block: b, at: t }); t += M.talk; heard[b] = t; last = n;
    }
    const join = list.map((l, n) => { let from = null, h = 0; l.forEach((b) => near[b].forEach((x) => { if (own[x] !== n && heard[x] > h) { h = heard[x]; from = x; } })); return { at: Math.max(load[n], h), from: h > load[n] ? from : null, len: M.join * l.length }; });
    const end = join.map((j) => j.at + j.len);
    return { list, rim, start, done, load, heard, bus, join, end, total: Math.max(...end), last: end.indexOf(Math.max(...end)), calls: bus.length };
  }

  const crew = {
    clean(level, w) {
      const M = level.crew, base = level.start, ok = (n) => Number.isInteger(n) && n >= 0 && n < 6, ask = [];
      (w && Array.isArray(w.ask) ? w.ask : []).forEach((n) => { if (ok(n) && !ask.includes(n)) ask.push(n); });
      range(6).forEach((n) => { if (!ask.includes(n)) ask.push(n); });
      return { map: range(M.w * M.h).map((b) => { const home = M.homes.indexOf(b); return home >= 0 ? home : w && w.map && ok(w.map[b]) ? w.map[b] : base.map[b]; }), ask, turn: !!(w && w.turn) };
    },
    judge(level, work) {
      const M = level.crew, s = schedule(level, work), metrics = { size: s.calls, speed: s.total }, full = s.list.findIndex((l) => l.length > M.cap), most = Math.max(...s.list.map((l) => l.length));
      const rows = range(6).map((n) => ({ ok: s.end[n] < M.limit, cells: [T('mc.crew.row.node', { who: nodeName(n) }), T('mc.crew.row.before', { n: M.limit }), T('mc.crew.secs', { n: s.end[n] })] }))
        .concat({ ok: full < 0, cells: [T('mc.crew.row.cap'), T('mc.row.most', { n: M.cap }), String(most)] });
      if (full >= 0) return { message: T('mc.crew.full', { who: nodeName(full), n: s.list[full].length, cap: M.cap }), at: 0, metrics, rows };
      if (s.total >= M.limit) {
        const j = s.join[s.last], v = { who: nodeName(s.last), n: s.total, limit: M.limit };
        return { message: j.from == null ? T('mc.crew.late.own', Object.assign(v, { load: s.load[s.last] })) : T('mc.crew.late.wait', Object.assign(v, { other: nodeName(work.map[j.from]), at: j.at })), at: M.limit, metrics, rows };
      }
      return { passed: true, message: T('mc.crew.pass', { n: s.total }), at: null, metrics, rows };
    },
    act(level, w, verb, x, n) {
      if (verb === 'give' && !level.crew.homes.includes(+x) && +n >= 0 && +n < 6 && w.map[+x] != null) w.map[+x] = +n;
      if (verb === 'ask') { const i = w.ask.indexOf(+x); if (i > 0) { w.ask.splice(i, 1); w.ask.splice(i - 1, 0, +x); } else if (!i) { w.ask.shift(); w.ask.push(+x); } }
      if (verb === 'turn') w.turn = !w.turn;
      return w;
    },
    show(level, work, ui) {
      const M = level.crew, s = schedule(level, work), b = ui.beat, brush = /^brush:[0-5]$/.test(ui.pick || '') ? +ui.pick.slice(6) : 0, talking = b == null ? null : s.bus.find((c) => c.at <= b && b < c.at + M.talk);
      const rows = range(M.h).map((y) => ({ chips: range(M.w).map((x) => {
        const k = y * M.w + x, n = work.map[k], home = M.homes.includes(k);
        return { id: 'block:' + k, text: String(M.secs[k]), sub: home ? nodeName(n) : '', tone: TONES[n], on: true, lock: home, lit: b != null && s.done[k] <= b, mark: talking && talking.block === k ? 'say' : null, dot: s.rim[k], pick: home ? 'brush:' + n : null, act: home ? null : 'give:' + k + ':' + brush };
      }) }));
      const ask = work.ask.map((n) => ({ id: 'ask:' + n, text: nodeName(n), tone: TONES[n], on: true, act: 'ask:' + n, lit: !!talking && talking.node === n }));
      ask.push({ id: 'turn', text: T(work.turn ? 'mc.crew.turn.on' : 'mc.crew.turn.off'), tone: 'idle', on: work.turn, act: 'turn', wide: true });
      const bars = [], links = [];
      s.list.forEach((l, n) => {
        l.forEach((k) => bars.push({ lane: n, at: s.start[k], len: M.secs[k], kind: 'span', text: String(M.secs[k]), tone: TONES[n], hollow: !s.rim[k] }));
        const j = s.join[n];
        if (j.at > s.load[n]) bars.push({ lane: n, at: s.load[n], len: j.at - s.load[n], kind: 'gap', text: T('mc.crew.wait'), tone: 'idle' });
        bars.push({ lane: n, at: j.at, len: j.len, kind: 'span', text: T('mc.crew.join'), tone: TONES[n], mark: s.end[n] >= M.limit ? 'bad' : null });
        if (j.from != null) links.push({ from: [6, j.at], to: [n, j.at], tone: 'wait' });
      });
      s.bus.forEach((c) => bars.push({ lane: 6, at: c.at, len: M.talk, kind: 'span', text: '', tone: TONES[c.node] }));
      const j = s.join[s.last], full = s.list.findIndex((l) => l.length > M.cap);
      return {
        desk: [{ id: 'map', title: T('mc.crew.map'), cols: M.w, rows, join: true }, { id: 'ask', title: T('mc.crew.ask'), cols: 7, rows: [{ chips: ask }] }],
        chart: { id: 'chart', by: 'lane', axis: 'edge', unit: T('mc.unit.sec'), to: Math.max(s.total, M.limit), limit: M.limit, title: T('mc.crew.chart'), bars, links,
          lanes: range(6).map((n) => ({ id: 'node:' + n, name: nodeName(n), sub: T('mc.crew.blocks', { n: s.list[n].length, cap: M.cap }), tone: s.list[n].length > M.cap ? 'bad' : TONES[n], pick: 'brush:' + n, on: n === brush })).concat({ id: 'bus', name: T('mc.crew.bus'), sub: '', tone: 'idle' }) },
        strip: { id: 'strip', title: T('mc.crew.strip'), say: j.from == null ? T('mc.crew.say.own', { who: nodeName(s.last), n: s.total, load: s.load[s.last] }) : T('mc.crew.say.wait', { who: nodeName(s.last), n: s.total, other: nodeName(work.map[j.from]), at: j.at }),
          rows: [range(6).map((n) => ({ id: 'brush:' + n, text: nodeName(n), sub: T('mc.crew.blocks', { n: s.list[n].length, cap: M.cap }), tone: TONES[n], on: n === brush, pick: 'brush:' + n }))] },
        gauge: [{ text: T('mc.crew.calls', { n: s.calls }) }, { text: T('mc.crew.secs', { n: s.total }), tone: s.total < M.limit ? 'ok' : 'bad' }].concat(full >= 0 ? [{ text: T('mc.crew.over', { who: nodeName(full), n: s.list[full].length }), tone: 'bad' }] : []),
      };
    },
    reached(level, w, name) { const was = crew.clean(level, level.start); return name === 'give' ? !same(w.map, was.map) : name === 'ask' ? !same(w.ask, was.ask) || w.turn !== was.turn : false; },
    text(level, w) {
      const M = level.crew, pad = (s) => s + ' '.repeat(8 - s.length);
      return range(M.h).map((y) => 'row ' + (y + 1) + ': ' + range(M.w).map((x) => pad(HOST[w.map[y * M.w + x]])).join('').trim()).concat('', 'arbiter ' + (w.turn ? 'rotate' : 'fixed') + ': ' + w.ask.map((n) => HOST[n]).join(' > ')).join('\n') + '\n';
    },
    parse(level, text, fail) {
      const M = level.crew, w = crew.clean(level, level.start), rows = new Set(), node = (k, name) => { const n = HOST.indexOf(name.toLowerCase()); if (n < 0) fail(k, T('mc.parse.word', { word: name, list: HOST.join(' ') })); return n; };
      text.split('\n').forEach((raw, k) => {
        const s = raw.replace(/#.*$/, '').trim(); if (!s) return;
        let m = /^row\s+(\d+)\s*:\s*(.*)$/i.exec(s);
        if (m) {
          const y = +m[1] - 1, names = m[2].split(/[\s,]+/).filter(Boolean);
          if (y < 0 || y >= M.h || rows.has(y) || names.length !== M.w) { fail(k, T('mc.parse.row', { rows: M.h, n: M.w })); return; }
          rows.add(y);
          names.forEach((name, x) => { const n = node(k, name), b = y * M.w + x; if (n < 0) return; if (M.homes.includes(b) && M.homes[n] !== b) fail(k, T('mc.parse.home', { who: HOST[M.homes.indexOf(b)] })); else w.map[b] = n; });
          return;
        }
        m = /^arbiter\s+(fixed|rotate)\s*:\s*(.*)$/i.exec(s);
        if (!m) { fail(k, T('mc.parse.line', { line: s })); return; }
        const ask = m[2].split(/[\s>,]+/).filter(Boolean).map((name) => node(k, name));
        if (ask.length !== 6 || new Set(ask).size !== 6) { if (!ask.includes(-1)) fail(k, T('mc.parse.ask')); return; }
        w.ask = ask; w.turn = m[1].toLowerCase() === 'rotate';
      });
      return w;
    },
  };

  // ================================================================== the stage
  const MACHINES = { pipe, cache, share, crew };
  function machine(level) { const m = MACHINES[level.machine]; if (!m) throw new Error('level ' + level.id + ': no machine ' + level.machine); return m; }
  const start = (level) => machine(level).clean(level, level.start);
  function judge(level, work) {
    const m = machine(level), r = m.judge(level, m.clean(level, work)), par = level.par;
    r.passed = !!r.passed;
    r.stars = SPICE.Stars.count(level, r.passed, r.metrics, par);
    return r;
  }
  function stars(level) {
    const par = SPICE.Stage.parOf(level), k = 'mc.' + level.machine;
    return [{ label: T(k + '.star2', { n: par.size }), limit: par.size, name: T(k + '.size') }, { label: T(k + '.star3', { n: par.speed }), limit: par.speed, name: T(k + '.speed') }];
  }
  function parse(level, text) {
    const errors = [], m = machine(level), work = m.parse(level, String(text || ''), (line, message) => { errors.push({ line: line == null ? null : line + 1, message }); });
    return { work: errors.length ? null : m.clean(level, work), errors };
  }
  function act(level, work, what) {
    const m = machine(level), [verb, ...args] = String(what || '').split(':');
    return m.clean(level, m.act(level, m.clean(level, copy(work)), verb, ...args));
  }
  function show(level, work, ui) { const m = machine(level); return m.show(level, m.clean(level, work), ui || {}); }
  function sheet(level, work, run) {
    const rows = (run && run.rows) || judge(level, work).rows;
    return { head: ['what', 'want', 'got'].map((k) => T('mc.sheet.' + k)), rows: rows.map((r) => (run ? { ok: !!r.ok, cells: r.cells } : { ok: null, cells: [r.cells[0], r.cells[1], '–'] })) };
  }

  SPICE.Stage.engine('lanes', {
    empty: start, judge, stars, parse, show, act, sheet,
    text(level, work) { const m = machine(level); return m.text(level, m.clean(level, work)); },
    reached(level, work, name) { const m = machine(level); return m.reached(level, m.clean(level, work), name); },
    _: { instruction, oneByOne, timing, pipeline, trace, explore, flow, retell, schedule, neighbours, rulesOf },     // for tools/design-v21/check.js
  });

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
