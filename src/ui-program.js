/* SPICE — ui-program.js: programs on the screen (v1.8, tier 微处理器; docs/CONTRACT.md §16, docs/DESIGN-v18-cpu.md §6).
 *
 * Two users: the board levels cpu-1 … cpu-4 (create(), called by ui.js) and the program levels (stages/asm-view.js).
 *   walker()   a machine with a tape, walked beat by beat: 从头来, 走一拍, 连着走, the sentence, the registers, the tape
 *   tapes()    the table 收 / 该报 / 报了
 *   trace()    逐拍记录
 *   create()   what the board levels have beside the board: the table of codes (cpu-1), the program store and its twelve switches
 *              (cpu-2), the tapes and the given program (cpu-4)
 * The machine itself, its states and its sentences come from bus.js and isa.js. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || !SPICE.bus) return;
  const B = SPICE.bus, I = SPICE.isa, t = (k, o) => SPICE.I18N.t(k, o);

  /** An element: el('button', { class, text, html, onclick, … }, children). */
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else if (k === 'testid') e.setAttribute('data-testid', v);
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else if (k === 'hidden') e.hidden = !!v; else e.setAttribute(k, v === true ? '' : v);
    }
    e.append(...kids.flat(3).filter((x) => x != null && x !== false));
    return e;
  }
  const svg = (d) => '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>';
  const ICON = { reset: svg('M6 5v14M19 6l-9 6 9 6z'), step: svg('M6 6l9 6-9 6zM19 5v14'), play: svg('M4 6l8 6-8 6zM12 6l8 6-8 6z'), pause: svg('M8 5v14M16 5v14'), up: svg('M12 19V5M6 11l6-6 6 6'), down: svg('M12 5v14M6 13l6 6 6-6'), bin: svg('M5 7h14M10 7V4h4v3M7 7l1 13h8l1-13'), aim: svg('M12 3v4M12 17v4M3 12h4M17 12h4M12 8a4 4 0 100 8 4 4 0 000-8'), fold: svg('M6 9l6 6 6-6') };
  const num = (v) => (typeof v === 'number' ? String(v) : '?');
  // the colour family of an instruction (styles/cpu.css): what it does with the numbers
  const KIND = { NOP: 'no', MOV: 'mv', ADD: 'op', SUB: 'op', AND: 'op', OR: 'op', IN: 'io', OUT: 'io', JZ: 'go', JMP: 'go' };
  const kindOf = (w) => (w ? KIND[I.split(w).name] : 'no');

  /* ======================================================================
   * 1. The machine, beat by beat
   * ==================================================================== */

  /** One tape on one machine. list[k] = the board after k beats: { b (bus.js reset/beat), line, r: [R0 … R3], z, out, read }. States
   * are values, so going back costs nothing. */
  function session(level, circuit, tape) {
    const M = B.machine(level, circuit), rf = M.idx.has('XRF') ? 'XRF' : 'XEX/RF', OUT = (level.groups.find((g) => g.name === 'OUT') || { bits: [] }).bits;
    const four = (b) => { const v = B.value(b); return v === null ? b.slice() : v; };
    const entry = (b, was) => {
      const s = B.inside(M, b.st, rf), e = { b, line: B.value(B.inside(M, b.st, 'XPC')), r: [0, 1, 2, 3].map((k) => four(s.slice(4 * k, 4 * k + 4))), z: 'X', out: null, read: null };
      if (!was) return e;
      const w = M.words[was.line] || 0, x = I.split(w);
      e.z = w && ['ADD', 'SUB', 'AND', 'OR'].includes(x.name) ? I.alu(x.name, was.r[x.d], x.num ? x.n : was.r[x.s])[1] : was.z;
      if (b.wr === 1) e.out = four(OUT.map((o) => { const v = B.outputs(M, b.st)[o]; return v === 'Z' ? 0 : v; }));
      if (b.read > was.b.read) e.read = was.b.tape[was.b.read];
      return e;
    };
    const S = { M, level, circuit, tape, list: [entry(B.reset(M, tape.tape))], k: 0 };
    /** Why it goes no further from beat k: 'lost' (nobody knows the line), 'waits' (nothing left on the tape), or null. */
    S.stuck = (k) => { const e = S.list[k]; return e.line === null ? 'lost' : B.waits(M, e.b) ? 'waits' : null; };
    /** The board after k beats, or null when it does not get there. */
    S.at = (k) => { while (S.list.length <= k) { const n = S.list.length - 1; if (S.stuck(n)) return null; S.list.push(entry(B.beat(M, S.list[n].b), S.list[n])); } return S.list[k]; };
    S.outs = (k) => S.list.slice(1, k + 1).filter((e) => e.out !== null).map((e) => e.out);
    S.word = (k) => { const e = S.list[k]; return e && e.line !== null ? M.words[e.line] || 0 : 0; };
    /** Has everything been reported that the tape asks for? */
    S.done = (k) => !!tape.expect && S.outs(k).length >= tape.expect.length;
    return S;
  }

  /** What the line that beat k + 1 reads does, in one sentence. When the machine then goes to another line than it should (cpu-4,
   * before the jumps are wired), the sentence says so. */
  function sentence(ses, k) {
    const a = ses.at(k), why = ses.stuck(k);
    if (why === 'lost') return t('ui.beat.lost');
    if (why === 'waits') return t('ui.beat.waits');
    const n = ses.at(k + 1), w = ses.word(k), x = I.split(w), next = (a.line + 1) & 15;
    let text = B.say.beat(w, { r: a.r, z: a.z }, { r: n.r, z: n.z, read: n.read, next });
    const should = x.name === 'JMP' && w ? x.n : x.name === 'JZ' ? (a.z === 1 ? x.n : a.z === 0 ? next : null) : next;
    if (should !== null && n.line !== should) text += n.line === null ? t('ui.beat.strayLost') : t('ui.beat.stray', { n: n.line });
    return text;
  }

  /** The controls of a machine and what they show. o: { level, z (is there a Z to show), sound(name), touch, moved(walker) } → the pieces as
   * elements (say, buttons, regs, tapeBox) and the ways to move it. moved is called after every change of place. */
  function walker(o) {
    const level = o.level, sound = o.sound || (() => {}), stops = new Set();
    let ses = null, tape = level.tapes[0], timer = 0;
    const btn = (id, icon, key, title, fn, cls) => el('button', { type: 'button', class: 'pg-btn' + (cls || ''), testid: 'beat-' + id, title: t(title || key), 'aria-label': t(title || key), html: icon + '<span>' + t(key) + '</span>', onclick: fn });
    const say = el('p', { class: 'pg-say', testid: 'beat-say', role: 'status' });
    const bReset = btn('reset', ICON.reset, 'ui.beat.reset', 'ui.beat.resetTitle', () => { W.pause(); W.reset(); sound('tick-soft'); });
    const bStep = btn('step', ICON.step, 'ui.beat.step', 'ui.beat.stepTitle', () => { W.pause(); W.step(); }, ' main');
    const bPlay = btn('play', ICON.play, 'ui.beat.play', null, () => W.toggle());
    const cells = [0, 1, 2, 3].map((k) => el('span', { class: 'pg-cell' }, el('s', { text: 'R' + k }), el('b')));
    const zCell = o.z ? el('span', { class: 'pg-cell z' }, el('s', { text: 'Z' }), el('b')) : null;
    const regs = el('div', { class: 'pg-regs', testid: 'beat-regs' }, cells, zCell);
    const tapeBox = el('div', { class: 'pg-tape', testid: 'beat-tape', 'aria-label': t('ui.tape.title') });
    const W = {
      level, stops, say, regs, tapeBox, buttons: el('div', { class: 'pg-buttons' }, bReset, bStep, bPlay), stepButton: bStep,
      get session() { return ses; }, get tape() { return tape; }, get k() { return ses ? ses.k : 0; }, get playing() { return !!timer; },
      /** Another circuit or program. keep: the same tape, on the same beat if the new machine gets there. */
      load(circuit, keep) {
        const k = keep && ses ? ses.k : 0;
        W.pause(true);
        ses = session(level, circuit, tape);
        for (let i = k; i > 0; i--) if (ses.at(i)) { ses.k = i; break; }
        W.render();
      },
      choose(x) {
        W.pause(true);
        tape = typeof x === 'number' ? level.tapes[x] : x;
        if (ses) ses = session(level, ses.circuit, tape);
        moved();
      },
      to(k) { if (!ses || !ses.at(k)) return false; ses.k = k; moved(); return true; },
      reset() { if (ses) { ses.k = 0; moved(); } },
      /** One beat. → false when the machine cannot go on. */
      step(quiet) {
        if (!ses) return false;
        if (ses.stuck(ses.k)) { if (!quiet) sound('error'); W.render(); return false; }
        ses.at(ses.k + 1); ses.k++;
        if (!quiet) sound(ses.list[ses.k].out !== null ? 'type' : 'tick');
        moved();
        return true;
      },
      toggle() { if (timer) { W.pause(); return; } if (ses && (ses.done(ses.k) || ses.stuck(ses.k))) W.reset(); go(); },
      pause(quiet) { if (!timer) return; clearTimeout(timer); timer = 0; if (!quiet) W.render(); },
      /** The board of now, for SPICE.Editor.setSimResult. lit: with the road of the instruction. */
      sim: (lit) => B.view(ses.M, ses.list[ses.k].b.st, { path: !!lit && !ses.stuck(ses.k) }),
      line: () => (ses ? ses.list[ses.k].line : null),
      render() {
        if (!ses) return;
        const k = ses.k, e = ses.list[k], w = ses.word(k), was = k ? ses.list[k - 1] : null, line = e.line;
        say.replaceChildren(el('span', { class: 'at', text: t('ui.beat.at', { k: k + 1 }) }), line === null ? '' : el('span', { class: 'at', text: t('ui.beat.line', { at: line }) }), line === null ? '' : el('b', { text: w ? I.show(w) : t('ui.prog.empty') }), el('span', { class: 'what', text: sentence(ses, k) }));
        say.classList.toggle('end', !!ses.stuck(k));
        cells.forEach((c, i) => { c.lastChild.textContent = num(e.r[i]); c.classList.toggle('hot', !!was && String(was.r[i]) !== String(e.r[i])); c.classList.toggle('dim', typeof e.r[i] !== 'number'); });
        if (zCell) { zCell.lastChild.textContent = e.z === 'X' ? '?' : e.z; zCell.classList.toggle('hot', !!was && was.z !== e.z); zCell.classList.toggle('dim', e.z === 'X'); }
        bPlay.innerHTML = (timer ? ICON.pause : ICON.play) + '<span>' + t(timer ? 'ui.beat.pause' : 'ui.beat.play') + '</span>';
        bPlay.classList.toggle('on', !!timer);
        const l = tape.tape, n = 6, from = Math.max(0, Math.min(e.b.read - 1, l.length - n));
        tapeBox.hidden = !l.length;
        tapeBox.replaceChildren(...l.slice(from, from + n).map((x, i) => el('b', { class: i + from < e.b.read ? 'gone' : i + from === e.b.read ? 'now' : '', text: x })));
      },
      destroy() { W.pause(true); },
    };
    const moved = () => { W.render(); if (o.moved) o.moved(W); };
    // 连着走: two beats a second; it stops in front of a marked line, when everything is reported and when it cannot go on
    function go() {
      timer = setTimeout(() => {
        timer = 0;
        if (!W.step()) { W.render(); return; }
        if (ses.stuck(ses.k) || (ses.done(ses.k) && !ses.done(ses.k - 1)) || stops.has(ses.list[ses.k].line) || ses.k >= (level.limit || 400)) { W.render(); return; }
        go();
      }, ses.k ? 500 : 120);
      W.render();
    }
    return W;
  }

  /* ======================================================================
   * 2. Tables
   * ==================================================================== */

  /** A long row of equal numbers is written short: 5 ×20. want: what each should be (a wrong one is marked). */
  function numbers(list, cls, want) {
    const out = [];
    for (let i = 0; i < list.length;) {
      let j = i; const bad = want && list[i] !== want[i];
      while (j < list.length && list[j] === list[i] && !(want && (list[j] !== want[j]) !== !!bad)) j++;
      const n = list.length > 8 && j - i > 3 ? j - i : 1;
      out.push(el('span', { class: (cls || '') + (bad ? ' bad' : ''), text: num(list[i]) + (n > 1 ? ' ×' + n : '') }));
      i += n;
    }
    return out;
  }
  /** The tapes of a level. o: { tapes, pick(i) }. update({ on: index of the chosen one, got: [numbers | undefined], marks: [true | false | undefined], extra }) */
  function tapes(level, o) {
    const none = level.tapes.every((x) => !x.tape.length), body = el('div', { class: 'pg-tapes' + (none ? ' none' : ''), role: 'group', 'aria-label': t('ui.tape.title') });
    const head = () => el('div', { class: 'pg-tr hd' }, el('span'), none ? null : el('span', { text: t('ui.tape.in') }), el('span', { text: t('ui.tape.want') }), el('span', { text: t('ui.tape.got') }));
    const node = el('div', { class: 'pg-sec' }, el('div', { class: 'sec-h' }, el('span', { class: 'pad amber' }), t('ui.tape.title'), el('span', { class: 'grow' }), level.tapes.length > 1 ? el('span', { class: 'note', text: t('ui.tape.tip') }) : null), body, level.every ? el('p', { class: 'pg-every', text: t('ui.tape.every', { what: level.every.what }) }) : null);
    function update(s) {
      const rows = level.tapes.concat(s.extra ? [s.extra] : []);
      body.replaceChildren(head(), ...rows.map((x, i) => {
        const got = (s.got || [])[i], mark = (s.marks || [])[i], extra = i >= level.tapes.length;
        return el('button', { type: 'button', class: 'pg-tr' + (s.on === i ? ' on' : '') + (mark === false ? ' fail' : mark ? ' pass' : ''), testid: 'tape-' + (extra ? 'extra' : i), title: x.name, 'aria-pressed': String(s.on === i), onclick: () => o.pick(extra ? s.extra : i, i) },
          el('span', { class: 'no', text: mark === undefined ? (extra ? '+' : i + 1) : mark ? '✓' : '✗' }), none ? null : el('span', { class: 'in' }, numbers(x.tape)), el('span', { class: 'want' }, numbers(x.expect)), el('span', { class: 'got' }, got && got.length ? numbers(got, '', x.expect) : '·'));
      }));
    }
    update({ on: 0 });
    return { node, update };
  }

  /** 逐拍记录: one line a beat, the last one is the beat that comes next. o: { z, back(k) }: a tap goes back to beat k. */
  function trace(o) {
    const body = el('div', { class: 'pg-trace' + (o.z ? '' : ' no-z'), testid: 'trace' }), at = el('span', { class: 'note' }), wrap = el('div', { class: 'pg-trace-wrap' }, body);
    const node = el('div', { class: 'pg-sec' }, el('div', { class: 'sec-h' }, el('span', { class: 'pad' }), t('ui.trace.title'), el('span', { class: 'grow' }), at), wrap, el('p', { class: 'pg-every', text: t('ui.trace.tip') }));
    const cell = (text, cls) => el('span', { class: cls || '', text });
    const head = () => el('div', { class: 'pg-tl hd' }, cell(t('ui.trace.beat')), cell(t('ui.trace.line')), cell(t('ui.trace.what'), 'w'), [0, 1, 2, 3].map((k) => cell('R' + k)), o.z ? cell('Z') : null, cell(t('ui.trace.out')));
    let last = null;
    function update(ses) {
      if (!ses) return;
      at.textContent = t('ui.beat.at', { k: ses.k + 1 });
      const from = Math.max(0, ses.k - 80), key = ses.k + '|' + from;
      if (last && last.ses === ses && last.key === key) return;
      last = { ses, key };
      const rows = [head()];
      for (let k = from; k <= ses.k; k++) {
        const a = ses.list[k], n = k < ses.k ? ses.list[k + 1] : null, w = ses.word(k);
        rows.push(el('button', { type: 'button', class: 'pg-tl' + (n ? '' : ' now'), testid: 'trace-row-' + (k + 1), onclick: () => o.back(k) },
          cell(k + 1, 'k'), cell(a.line === null ? '?' : a.line, 'k'), cell(a.line === null ? '?' : w ? I.show(w) : t('ui.prog.empty'), 'w'),
          [0, 1, 2, 3].map((i) => cell(n ? num(n.r[i]) : '', n && String(n.r[i]) !== String(a.r[i]) ? 'hot' : n && typeof n.r[i] !== 'number' ? 'dim' : '')),
          o.z ? cell(n ? (n.z === 'X' ? '?' : n.z) : '', n && n.z !== a.z ? 'hot' : n && n.z === 'X' ? 'dim' : '') : null, cell(n && n.out !== null ? num(n.out) : '', 'out')));
      }
      body.replaceChildren(...rows);
      wrap.scrollTop = wrap.scrollHeight;
    }
    return { node, update };
  }

  /* ======================================================================
   * 3. The board levels (ui.js)
   * ==================================================================== */

  /** ctx: S (the state of ui.js), Sound, redraw() (simulateLive), tutEvent(name): something the guide waits for ('stepped:7') */
  function create(ctx) {
    const { S, Sound } = ctx;
    const is = (lv) => !!(lv && lv.bus), walks = (lv) => is(lv) && !!lv.tapes;
    let P = {};   // the pieces of the level on the screen
    const words = () => B.tablesOf(S.level, S.circuit).XROM || [];

    // ---- cpu-1: the table of codes. A tap sets OP
    function codes(level) {
      const op = level.groups.find((g) => g.name === 'OP').bits;
      return P.codes = el('div', { class: 'pg-sec', testid: 'codes' }, el('div', { class: 'sec-h' }, el('span', { class: 'pad amber' }), t('ui.codes.title')),
        el('div', { class: 'pg-codes' }, level.codes.map(([code, name, nick, does], i) => el('button', { type: 'button', class: 'pg-code ' + KIND[name], testid: 'codes-row-' + i, onclick: () => { if (S.running) return; op.forEach((b, k) => { S.inputs[b] = +code[k]; }); Sound.play('toggle'); ctx.redraw(); } }, el('b', { text: code }), el('strong', { text: name }), el('i', { text: nick }), el('span', { text: does })))));
    }

    // ---- cpu-2: the program store, and twelve switches for the line that is still open
    function store(level) {
      const n = I.length(level.data.XROM), open = level.open.XROM;
      P.rom = Array.from({ length: Math.max(n, ...open.map((k) => k + 1)) }, (_, k) => {
        const row = el('div', { class: 'pg-rom-l' + (open.includes(k) ? ' open' : ''), testid: 'rom-line-' + k }, el('span', { class: 'no', text: k }), el('span', { class: 'bits' }), el('b'));
        return { k, row };
      });
      return el('div', { class: 'pg-sec' }, el('div', { class: 'sec-h' }, el('span', { class: 'pad' }), t('ui.rom.title')), el('div', { class: 'pg-rom' }, P.rom.map((x) => x.row)));
    }
    function switches(level) {
      const line = level.open.XROM[0], F = ['ui.rom.op', 'ui.rom.reg', 'ui.rom.num'];
      const flip = (bit) => {
        if (S.running || !S.ed) return;
        const data = S.ed.getData() || {}, rom = Array.from({ length: 16 }, (_, k) => (data.XROM || [])[k] || 0);
        rom[line] ^= 1 << (11 - bit); data.XROM = rom;
        Sound.play('toggle'); S.ed.setData(data);
      };
      P.bits = Array.from({ length: 12 }, (_, i) => el('button', { type: 'button', class: 'pg-bit', testid: 'rom-bit-' + i, onclick: () => flip(i) }));
      P.wants = el('span', { class: 'wants', testid: 'rom-wants', text: t('ui.rom.wants', { text: I.show(level.solution.data.XROM[line]) }) });
      P.reads = el('span', { testid: 'rom-reads' });
      P.fields = F.map(() => el('em'));
      P.line = line;
      // on a phone held upright the three rows take half of the board: they fold to the caption, and the caption is the button (cpu.css)
      P.fold = el('button', { type: 'button', class: 'pg-fold', testid: 'rom-fold', 'aria-label': t('ui.rom.switches', { n: line }), html: ICON.fold, onclick: () => { Sound.play('click'); fold(!P.shut); } });
      P.switches = el('div', { class: 'pg-switches', testid: 'rom-switches' }, el('div', { class: 'cap' }, el('strong', { text: t('ui.rom.line', { n: line }) }), P.wants, P.reads, P.fold),
        F.map((f, k) => el('div', { class: 'grp' }, el('span', { class: 'n', text: t(f) }), el('div', { class: 'four' }, P.bits.slice(4 * k, 4 * k + 4)), P.fields[k])));
      fold(true);
      return P.switches;
    }
    function fold(shut) { P.shut = shut; P.switches.classList.toggle('shut', shut); P.fold.setAttribute('aria-expanded', String(!shut)); }
    function renderStore() {
      const w = words(), at = S.sim && S.sim.bus && S.sim.bus.inside.XROM ? S.sim.bus.inside.XROM.line : null;
      (P.rom || []).forEach(({ k, row }) => {
        row.classList.toggle('now', k === at);
        row.children[1].textContent = I.bits(w[k] || 0);
        row.children[2].textContent = w[k] ? I.show(w[k]) : t('ui.rom.open');
      });
      if (P.bits) {
        const x = w[P.line] || 0, said = B.say.fields(x), F = ['ui.rom.op', 'ui.rom.reg', 'ui.rom.num'];
        P.bits.forEach((b, i) => { const v = (x >> (11 - i)) & 1; b.textContent = v; b.classList.toggle('on', !!v); b.setAttribute('aria-pressed', String(!!v)); b.setAttribute('aria-label', t('ui.rom.bitAria', { field: t(F[i >> 2]), k: (i & 3) + 1, v })); });
        const said2 = t('ui.rom.reads', { text: '|' }).split('|');
        P.wants.hidden = x === S.level.solution.data.XROM[P.line];   // said until it is done
        P.reads.replaceChildren(...(x ? [said2[0], el('b', { text: I.show(x) }), said2[1] || ''] : []));
        P.fields.forEach((f, k) => { f.textContent = x ? said[k] : ''; });
      }
    }

    // ---- cpu-4: the tapes, the program the machine is given, and the machine under the board
    function sheet(level) {
      P.tapes = tapes(level, { pick: (i) => { if (S.running) return; Sound.play('click'); P.lit = true; P.result = null; P.walk.choose(i); } });
      const w = level.data.XROM;
      P.lines = w.map((x, k) => el('div', { class: 'pg-pl ' + kindOf(x), testid: 'rom-line-' + k }, el('span', { class: 'no', text: k }), el('span', { class: 'code', text: I.bits(x).slice(0, 4) }), el('b', { text: I.show(x) }), el('span', { class: 'note', text: level.notes[k] })));
      return el('div', { class: 'truth pg-sheet', testid: 'truth' }, P.tapes.node, el('div', { class: 'pg-sec' }, el('div', { class: 'sec-h' }, el('span', { class: 'pad' }), t('ui.prog.title')), el('div', { class: 'pg-prog' }, P.lines)));
    }
    function bar(level) {
      const W = P.walk = walker({ level, z: false, sound: (n) => Sound.play(n), moved: () => { if (!P.quiet) { P.lit = true; ctx.redraw(); if (P.walk.k) ctx.tutEvent('stepped:' + P.walk.k); } } });
      return el('div', { class: 'pg-foot' }, W.say, el('div', { class: 'pg-bar' }, W.buttons, el('span', { class: 'grow' }), W.regs, W.tapeBox));
    }
    /** The live board of cpu-4: the machine of the player on the chosen tape, at the beat the bar has walked to. An edit keeps the
     * beat and takes the light off: then it is the wires that count. */
    function live(sig) {
      const W = P.walk;
      if (P.sig !== sig) { const first = P.sig === undefined; P.sig = sig; P.lit = false; P.result = null; W.load(S.circuit || { comps: [], wires: [] }, !first); }
      const st = W.session.list[W.k].b.st, sim = W.sim(P.lit);
      Object.assign(S.inputs, st.inputs);
      return sim;
    }
    function renderSheet() {
      const W = P.walk, on = S.level.tapes.indexOf(W.tape), r = P.result;
      P.tapes.update({ on, got: S.level.tapes.map((x, i) => (r ? r.rows[i].outs : i === on ? W.session.outs(W.k) : undefined)), marks: S.level.tapes.map((x, i) => (r && r.rows[i].seen ? r.rows[i].passed : undefined)) });
      P.lines.forEach((l, k) => l.classList.toggle('now', k === W.line()));
      const now = P.lines[W.line()], box = now && now.closest('.scroll');
      if (now && box && P.lit && now.offsetParent && box.scrollHeight > box.clientHeight + 1) { const a = now.getBoundingClientRect(), b = box.getBoundingClientRect(); if (a.bottom > b.bottom || a.top < b.top) now.scrollIntoView({ block: 'nearest' }); }
    }
    /** The run of cpu-4: every tape at a walk that fits the time, and at the end the beat that went wrong. */
    async function play(res, run) {
      const W = P.walk, rows = res.rows, n = res.passed ? rows.length : (res.firstFail >= 0 ? res.firstFail + 1 : 1), slot = run.ms / n;
      P.quiet = true; P.lit = true; P.result = null; W.pause(true);
      const show = () => { ctx.redraw(); };
      try {
        for (let i = 0; i < n; i++) {
          const x = S.level.tapes[i]; W.choose(i);
          const end = i === n - 1 && !res.passed ? Math.max(0, res.at.beat - 1) : I.run(S.level.data.XROM, x.tape, { expect: x.expect }).count, frames = run.fast ? 0 : Math.max(1, Math.floor(slot / 70));
          for (let f = 1; f <= frames; f++) {
            if (!run.alive()) return;
            if (run.now() > slot * (i + 1)) break;   // behind the clock
            W.to(Math.round(end * f / frames)); show();
            if (f % 3 === 1) Sound.play('tick-soft');
            await run.until(slot * i + slot * f / frames);
          }
          if (!run.alive()) return;
          W.to(end);
          P.result = { rows: rows.map((r, j) => Object.assign({}, r, { seen: j <= i, outs: j <= i ? r.outs : [] })) }; show();
        }
      } finally { P.quiet = false; }
    }

    return {
      is, walks,
      /** A level is being built: forget the pieces of the one before. */
      open() { if (P.walk) P.walk.destroy(); P = {}; },
      /** What stands in 任务 in front of the table (or in its place: walks). */
      head: (level) => (level.codes ? codes(level) : level.open ? store(level) : null),
      sheet,
      /** What stands under the board, or null. */
      under: (level) => (level.open ? switches(level) : walks(level) ? bar(level) : null),
      live,
      /** After every new picture of the board. */
      render() { if (P.rom) renderStore(); if (P.walk && P.walk.session) renderSheet(); },
      play,
      /** A clock button, a switch of cpu-4: they do what the bar does. */
      press(name) { const W = P.walk; W.pause(); if (name === 'CLK') W.step(); else if (name === 'RST') { W.reset(); Sound.play('toggle'); } else { W.choose((S.level.tapes.indexOf(W.tape) + 1) % S.level.tapes.length); Sound.play('toggle'); } },
      pause() { if (P.walk) P.walk.pause(); },
      /** An element for the guide's target: 'codes', 'rom:XROM.3' (the switches), 'step' (the whole bar: the bubble keeps off the
       * sentence it asks the player to read). */
      target: (name) => (name === 'codes' ? P.codes : name === 'step' ? P.walk && P.walk.stepButton.closest('.pg-foot') : /^rom:/.test(name) ? P.switches : null) || null,
      /** The guide comes to a step. It opens the folded switches when it asks for them, and folds them when it goes on: the last
       * wire needs the whole board. In between, and without a guide, the player opens and shuts them. */
      guide(step) {
        const on = /^rom:/.test(step.target || '');
        if (P.switches && on !== !!P.asked) { P.asked = on; fold(!on); }
      },
      /** What 说明 says on the levels of this tier: [{ name, n }], the strings manual.<name>, manual.<name>.1 … n. The last line about
       * the bus speaks of 「按位」, a button of the tables of cpu-1 … cpu-3. */
      manual: (level) => (level && level.tier === 'cpu' ? [{ name: 'bus', n: is(level) && !level.tapes ? 4 : 3 }, { name: 'asm', n: 6 }] : []),
      /** Is the line filled in as the level wants it? ('data:XROM.3') */
      filled(what) { const m = /^data:(\w+)\.(\d+)$/.exec(what); if (!m) return null; const want = ((S.level.solution.data || {})[m[1]] || [])[+m[2]], c = S.circuit && S.circuit.data; return want !== undefined && !!c && ((c[m[1]] || [])[+m[2]] || 0) === want; },
      get walk() { return P.walk || null; },
    };
  }

  SPICE.UIProgram = { el, ICON, KIND, kindOf, num, session, sentence, walker, tapes, trace, create };
})(typeof globalThis !== 'undefined' ? globalThis : this);
