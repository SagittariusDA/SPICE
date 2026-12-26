/* SPICE — stages/asm-view.js: the program levels on the screen (v1.8, cpu-5 … cpu-7; docs/CONTRACT.md §15, §16, docs/DESIGN-v18-cpu.md §6.4).
 *
 * The list is the program: number, instruction, and arrows from every jump to its line. A card of the row 指令 goes in behind the
 * chosen line; the strip changes the chosen line; beside it stands the machine of the levels before, doing what the list says,
 * beat by beat (SPICE.UIProgram.walker). Everything the player makes is work.rom (asm-engine.js); the 汇编 beside it is the text
 * of the same words, which can be typed as well.
 * Three ways to stand (data-fit): wide (list and machine side by side), tall (a phone: 改程序 or 看机器), low (a phone on its side). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || !SPICE.UIProgram) return;
  const { el, ICON, KIND, kindOf, walker, tapes, trace } = SPICE.UIProgram, I = SPICE.isa, A = SPICE.asm, B = SPICE.bus;
  const both = new WeakMap();   // api → what the view and the sheet in 任务 show together
  const NO_PARTS = { comps: [], wires: [] };

  function mount(host, level, api) {
    const t = api.t, board = A.board(level);
    let rom = [], sel = null, aim = false, note = '', mode = 'edit', fit = 'wide', ed = null, run = 0, lastTarget = null, drag = null;
    const n = () => rom.length;
    const X = { result: null, sheet: null };
    both.set(api, X);

    // ---------------------------------------------------------------- the pieces
    const root0 = el('div', { class: 'asm' });
    const tabs = { edit: el('button', { type: 'button', testid: 'asm-mode-edit', text: t('ui.prog.edit'), onclick: () => setMode('edit') }), run: el('button', { type: 'button', testid: 'asm-mode-run', text: t('ui.prog.watch'), onclick: () => setMode('run') }) };
    const count = el('span', { class: 'asm-count', testid: 'asm-count' }), count2 = el('span', { class: 'asm-count' });
    const cards = el('div', { class: 'asm-cards', role: 'toolbar', 'aria-label': t('ui.prog.palette') }, level.palette.map((name) => el('button', { type: 'button', class: 'asm-card ' + KIND[name], testid: 'asm-card-' + name, title: t('asm.' + name + '.desc'), onclick: () => add(name) }, el('b', { text: name }), el('span', { text: t('asm.' + name) }))));
    const list = el('div', { class: 'asm-list', role: 'list', 'aria-label': t('ui.prog.title') }), scroll = el('div', { class: 'asm-scroll' }, list);
    const strip = el('div', { class: 'asm-strip', testid: 'asm-strip' });
    const view = el('div', { class: 'asm-board', testid: 'asm-board' });
    const W = walker({ level: board, z: true, sound: api.sound, moved: () => { draw(); if (api.event && W.k) api.event('stepped:' + W.k); } });
    root0.append(
      el('div', { class: 'asm-top' }, el('div', { class: 'asm-modes', role: 'group' }, tabs.edit, tabs.run), count),
      cards, el('div', { class: 'asm-prog' }, el('div', { class: 'asm-head' }, el('b', { text: t('ui.prog.title') }), count2), scroll),
      view, el('div', { class: 'asm-say' }, W.say), el('div', { class: 'asm-bar pg-bar' }, W.buttons, el('span', { class: 'grow' }), W.regs, W.tapeBox), strip);
    host.append(root0);
    try { ed = new SPICE.Editor(view, { readOnly: true, onEvent() {} }); ed.load(board, NO_PARTS); } catch (e) { console.warn('[SPICE.asm] no board', e); ed = null; }

    // ---------------------------------------------------------------- what the player does to the program
    /** Another program. merge: one step back for the whole row of small changes. */
    function put(next, merge) { note = ''; api.set({ rom: next.slice(0, I.length(next)) }, merge ? { merge: merge + ':' + sel } : null); }
    function add(name) {
      const at = sel === null || sel >= n() ? n() : sel + 1, next = I.insert(rom, at, I.fresh(rom, at, name));
      if (!next) { note = t('ui.prog.full'); api.sound('error'); render(); return; }
      sel = at; aim = name === 'JZ' || name === 'JMP';
      api.sound('place'); put(next);
      show(sel);
    }
    function pick(k) {
      if (aim && sel !== null && sel < n() && I.isJump(rom[sel])) {   // the jump that waits gets its line
        aim = false; api.sound('wire');
        const w = I.make(I.split(rom[sel]).name, { n: k & 15 });
        if (w !== rom[sel]) put(I.put(rom, sel, w)); else render();
        return;
      }
      aim = false; note = ''; sel = sel === k ? null : k;
      api.sound('click'); render(); show(sel);
    }
    /** o: { d } who takes, { s } who speaks, { n } the number or the line */
    function change(o, merge) {
      const w = rom[sel], x = I.split(w), v = Object.assign({ d: x.d }, 's' in o ? { s: o.s } : 'n' in o ? { n: o.n & 15 } : I.isJump(w) || x.num ? { n: x.n } : { s: x.s }, 'd' in o ? { d: o.d } : null);
      const next = I.make(x.name, v);
      if (next === w) return;
      if (!I.isJump(w)) aim = false;
      put(I.put(rom, sel, next), merge);
    }
    function shift(by) { const to = sel + by; if (to < 0 || to >= n()) return; const next = I.move(rom, sel, to); sel = to; api.sound('tick-soft'); put(next, 'move'); show(sel); }
    function drop() { const next = I.remove(rom, sel); aim = false; if (sel >= next.length) sel = next.length ? next.length - 1 : null; api.sound('delete'); put(next); }

    // − and ＋: a press is one step, a finger that stays goes on
    function spin(id, key, by) {
      let timer = 0, went = false;
      const go = () => { const x = I.split(rom[sel]); api.sound('tick-soft'); change({ n: x.num || I.isJump(rom[sel]) ? x.n + by : x.n }, 'num'); };
      const stop = () => { clearTimeout(timer); timer = 0; };
      const b = el('button', { type: 'button', testid: id, 'aria-label': t(key), text: by < 0 ? '−' : '＋' });
      b.addEventListener('pointerdown', (e) => { if (e.button) return; went = false; const again = () => { went = true; go(); timer = setTimeout(again, 125); }; timer = setTimeout(again, 450); });
      for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, stop);
      b.addEventListener('click', () => { if (went) { went = false; return; } go(); });
      b.addEventListener('contextmenu', (e) => e.preventDefault());
      return b;
    }
    const less = spin('asm-less', 'ui.prog.less', -1), more = spin('asm-more', 'ui.prog.more', 1);
    const number = el('button', { type: 'button', class: 'num', testid: 'asm-number', onclick: () => { const w = rom[sel]; api.sound('click'); if (I.isJump(w)) { aim = !aim; render(); } else change({ n: I.split(w).n }); } });
    const seg = (id, label, pickReg) => el('span', { class: 'asm-seg', role: 'group', 'aria-label': t(label) }, [0, 1, 2, 3].map((k) => el('button', { type: 'button', testid: id + '-R' + k, text: 'R' + k, onclick: () => { api.sound('click'); pickReg(k); } })));
    const hears = seg('asm-d', 'ui.prog.hearAria', (k) => change({ d: k })), speaks = seg('asm-s', 'ui.prog.speakAria', (k) => change({ s: k }));
    const S = {
      name: el('span', { class: 'asm-name' }), bits: el('span', { class: 'asm-bits' }), word1: el('span', { class: 'w', text: t('ui.prog.hear') }), word2: el('span', { class: 'w', text: t('ui.prog.speak') }), hint: el('span', { class: 'asm-hint', testid: 'asm-hint' }),
      num: el('span', { class: 'asm-seg num' }, less, number, more), up: el('button', { type: 'button', testid: 'asm-up', 'aria-label': t('ui.prog.up'), title: t('ui.prog.up'), html: ICON.up, onclick: () => shift(-1) }), down: el('button', { type: 'button', testid: 'asm-down', 'aria-label': t('ui.prog.down'), title: t('ui.prog.down'), html: ICON.down, onclick: () => shift(1) }),
      bin: el('button', { type: 'button', class: 'bin', testid: 'asm-delete', 'aria-label': t('ui.prog.delete'), title: t('ui.prog.delete'), html: ICON.bin, onclick: () => drop() }),
    };
    const parts = { hear: el('span', { class: 'asm-part' }, S.word1, hears), speak: el('span', { class: 'asm-part' }, S.word2, speaks), num: el('span', { class: 'asm-part' }, S.num, S.hint), edit: el('span', { class: 'asm-seg edit' }, S.up, S.down, S.bin) };
    strip.append(el('div', { class: 'asm-row a' }, S.name, S.bits, parts.edit), el('div', { class: 'asm-row b' }, parts.hear, parts.speak, parts.num));

    // ---------------------------------------------------------------- drawing
    function setMode(m) { if (mode === m) return; mode = m; api.sound('click'); layout(); }
    /** Which lines are on the list: the program and the next free one. */
    function rows() { return Math.min(I.LINES, n() + 1); }
    function renderList() {
      const now = W.line(), stops = W.stops, out = [], marks = new Set();
      for (const w of rom) if (I.isJump(w)) marks.add(w & 15);
      for (let k = 0; k < rows(); k++) {
        const w = rom[k], free = k >= n(), x = free ? null : I.split(w), jump = !free && I.isJump(w);
        const text = free ? (n() ? '' : t('ui.prog.start')) : w ? I.show(w) : t('ui.prog.empty'), m = /^(\S+) ?(.*)$/.exec(text) || ['', '', ''];
        const no = el('button', { type: 'button', class: 'asm-no' + (stops.has(k) ? ' stop' : ''), testid: 'asm-num-' + k, title: t(stops.has(k) ? 'ui.prog.stopOff' : 'ui.prog.stop', { n: k }), 'aria-pressed': String(stops.has(k)), text: k, onclick: () => { if (stops.has(k)) stops.delete(k); else stops.add(k); api.sound('tick-soft'); render(); } });
        const line = el('button', { type: 'button', class: 'asm-ins', testid: 'asm-line-' + k, 'aria-label': t(k === now && !free ? 'ui.prog.nowAria' : 'ui.prog.lineAria', { n: k, text: text || t('ui.prog.empty') }), 'aria-pressed': String(sel === k), onclick: () => { if (drag && drag.done) { drag = null; return; } pick(k); } },
          free ? el('span', { class: 'free', text }) : el('span', { class: 'chip' }, el('b', { text: x && w ? m[1] : text }), w ? el('i', { text: m[2] }) : null), free || !w ? null : el('small', { text: I.bits(w) }));
        if (!free) line.addEventListener('pointerdown', (e) => dragStart(e, k));
        out.push(el('div', { class: 'asm-ln ' + (free ? 'free' : kindOf(w)) + (sel === k ? ' sel' : '') + (now === k && !(free && !n()) ? ' now' : '') + (aim && sel !== k ? ' aim' : '') + (jump ? ' jump' : ''), role: 'listitem', 'data-line': k }, no, el('span', { class: 'lane' }), line));
      }
      list.replaceChildren(...out);
      arrows();
      count.textContent = count2.textContent = t('ui.prog.count', { n: A.count(rom) });
    }
    /** From every jump to the line it names, short ones inside. */
    function arrows() {
      const l = [...list.children].filter((e) => e.dataset && e.dataset.line), lane = l[0] && l[0].querySelector('.lane');
      const old = list.querySelector('svg.arrows'); if (old) old.remove();
      if (!lane || !lane.offsetWidth) return;
      const w = lane.offsetWidth, at = (k) => { const e = l[Math.min(k, l.length - 1)]; return e.offsetTop + e.offsetHeight / 2; }, used = [], now = W.line();
      const jumps = rom.map((x, k) => ({ a: k, b: x & 15, w: x })).filter((j) => j.w && I.isJump(j.w)).sort((p, q) => Math.abs(p.a - p.b) - Math.abs(q.a - q.b));
      let s = '';
      for (const j of jumps) {
        const lo = Math.min(j.a, j.b), hi = Math.max(j.a, j.b); let c = 0; while (used.some((u) => u.c === c && !(hi < u.lo || lo > u.hi))) c++; used.push({ c, lo, hi });
        const x = Math.max(3, w - 9 - c * 6), r = 4, ya = at(j.a) + (j.a < j.b ? 4 : -4), yb = at(j.b), on = j.a === sel || j.a === now, col = on ? 'var(--magenta)' : 'rgba(255,130,207,.45)';
        if (j.a === j.b) { s += '<path d="M' + w + ' ' + (at(j.a) - 5) + 'H' + (x + r) + 'Q' + x + ' ' + (at(j.a) - 5) + ' ' + x + ' ' + at(j.a) + 'Q' + x + ' ' + (at(j.a) + 5) + ' ' + (x + r) + ' ' + (at(j.a) + 5) + 'H' + (w - 3) + '" fill="none" stroke="' + col + '" stroke-width="1.6"/>'; continue; }
        const d = yb > ya ? 1 : -1;
        s += '<path d="M' + w + ' ' + ya + 'H' + (x + r) + 'Q' + x + ' ' + ya + ' ' + x + ' ' + (ya + d * r) + 'V' + (yb - d * r) + 'Q' + x + ' ' + yb + ' ' + (x + r) + ' ' + yb + 'H' + (w - 3) + '" fill="none" stroke="' + col + '" stroke-width="' + (on ? 2.2 : 1.5) + '"/><path d="M' + (w - 5) + ' ' + (yb - 4) + 'L' + (w + 1) + ' ' + yb + 'L' + (w - 5) + ' ' + (yb + 4) + 'z" fill="' + col + '"/>';
      }
      if (s) list.insertAdjacentHTML('beforeend', '<svg class="arrows" aria-hidden="true" style="left:' + lane.offsetLeft + 'px" width="' + (w + 2) + '" height="' + list.scrollHeight + '">' + s + '</svg>');
    }
    function renderStrip() {
      const w = sel !== null && sel < n() ? rom[sel] : null, x = w ? I.split(w) : null, jump = w && I.isJump(w), f = x && I.BY_NAME.get(x.name);
      strip.classList.toggle('none', w === null);
      root0.classList.toggle('aiming', !!(aim && jump));
      S.name.replaceChildren(...(w === null ? [note || (n() ? t('ui.prog.tip') : t('ui.prog.start'))] : [el('em', { text: sel }), el('b', { text: x ? x.name : t('ui.prog.empty') }), x ? t('asm.' + x.name) : '']));
      S.name.classList.toggle('bad', !!note);
      S.bits.textContent = w === null ? '' : note || I.bits(w); S.bits.classList.toggle('bad', !!note);
      parts.edit.hidden = w === null; S.up.disabled = sel === 0; S.down.disabled = sel === n() - 1;
      parts.hear.hidden = !f || f.args[0] !== 'd'; parts.speak.hidden = !f || !/x/.test(f.args); parts.num.hidden = !f || f.args === 'd';
      S.hint.hidden = !jump;
      if (!f) return;
      [...hears.children].forEach((b, k) => { b.classList.toggle('on', k === x.d); b.setAttribute('aria-pressed', String(k === x.d)); });
      [...speaks.children].forEach((b, k) => { const on = !x.num && k === x.s; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
      const isNum = x.num || jump;
      number.textContent = jump ? x.n : '#' + (x.num ? x.n : 0); number.classList.toggle('on', !!isNum && !(jump && aim)); number.classList.toggle('aim', !!(jump && aim));
      number.setAttribute('aria-label', jump ? t('ui.prog.where', { n: x.n }) : t('ui.prog.number'));
      if (jump) S.hint.textContent = t('ui.prog.where', { n: x.n });
    }
    /** The board, the list's marks and the sheet after every beat. */
    function draw() {
      if (ed && W.session) ed.setSimResult(W.sim(true));
      renderList();
      if (X.sheet) X.sheet();
      if (W.k) show(W.line());
    }
    function render() { renderList(); renderStrip(); }
    /** A line of the list into sight. */
    function show(k) {
      const e = list.querySelector('[data-line="' + k + '"]'); if (!e || !scroll.clientHeight) return;
      const top = e.offsetTop, end = top + e.offsetHeight;
      const pad = Math.min(e.offsetHeight, Math.max(0, (scroll.clientHeight - e.offsetHeight) / 2));
      if (top < scroll.scrollTop + 4) scroll.scrollTop = Math.max(0, top - pad);
      else if (end > scroll.scrollTop + scroll.clientHeight - 4) scroll.scrollTop = end - scroll.clientHeight + pad;
    }
    function layout() {
      const { w, h } = api.size();
      if (w && h) fit = w >= 600 && h >= 440 ? 'wide' : h < 400 && w >= 540 ? 'low' : 'tall';
      root0.dataset.fit = fit; root0.dataset.mode = mode;
      tabs.edit.setAttribute('aria-pressed', String(mode === 'edit')); tabs.run.setAttribute('aria-pressed', String(mode === 'run'));
      if (ed && view.offsetWidth) { ed.resize(); ed.fit(); }
      arrows();
    }

    // ---------------------------------------------------------------- a line is carried to another place: mouse at once, a finger after a moment
    function dragStart(e, k) {
      if (e.button || n() < 2 || aim) return;
      const mouse = e.pointerType === 'mouse', y0 = e.clientY; let hold = 0;
      const D = drag = { from: k, to: k, on: false, done: false };
      const begin = () => { D.on = true; list.classList.add('dragging'); const r = list.querySelector('[data-line="' + k + '"]'); if (r) r.classList.add('drag'); };
      if (!mouse) hold = setTimeout(begin, 280);
      const move = (ev) => {
        if (!D.on) { if (Math.abs(ev.clientY - y0) < 6) return; if (mouse) begin(); else { clearTimeout(hold); end(); return; } }
        const l = [...list.children].filter((x) => x.dataset && x.dataset.line !== undefined && +x.dataset.line < n());
        let to = 0; l.forEach((x, i) => { const r = x.getBoundingClientRect(); if (ev.clientY > r.top) to = i; });
        D.to = to; l.forEach((x, i) => { x.classList.toggle('to-up', i === to && to < k); x.classList.toggle('to-down', i === to && to > k); });
        const box = scroll.getBoundingClientRect(); if (ev.clientY < box.top + 24) scroll.scrollTop -= 8; else if (ev.clientY > box.bottom - 24) scroll.scrollTop += 8;
      };
      const end = () => {
        clearTimeout(hold); window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', end); window.removeEventListener('pointercancel', cancel);
        list.classList.remove('dragging');
        if (!D.on) return;
        D.done = true; setTimeout(() => { if (drag === D) drag = null; }, 60);   // the click that follows is not a tap
        if (D.to !== k) { const next = I.move(rom, k, D.to); sel = D.to; api.sound('place'); put(next); } else render();
      };
      const cancel = () => { D.to = k; end(); };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', end); window.addEventListener('pointercancel', cancel);
    }
    const hold = (e) => { if (drag && drag.on && e.cancelable) e.preventDefault(); };
    list.addEventListener('touchmove', hold, { passive: false });
    list.addEventListener('contextmenu', (e) => { if (api.touch) e.preventDefault(); });

    const V = {
      update(work) {
        const next = A.words(work), same = next.length === rom.length && next.every((w, k) => w === rom[k]) && W.session;
        run++;
        if (!same) { rom = next; if (sel !== null && sel > n()) sel = null; if (aim && !(sel < n() && I.isJump(rom[sel]))) aim = false; for (const k of [...W.stops]) if (k >= I.LINES) W.stops.delete(k); W.load(A.circuitOf(work)); }
        X.result = null;
        render(); draw();
      },
      /** The run: the machine goes down every tape as fast as the time allows, and stays at the beat that went wrong. */
      async play(result, ms) {
        if (!n()) return;   // nothing to walk down
        const mine = ++run, t0 = performance.now(), end = result.passed ? level.tapes.length : result.at && result.at.tape !== null && !result.at.extra ? result.at.tape + 1 : level.tapes.length, slot = ms / Math.max(1, end), alive = () => mine === run;
        aim = false; X.result = { rows: [] };
        for (let i = 0; ms && i < end; i++) {
          W.choose(i);
          const x = level.tapes[i], last = !result.passed && i === end - 1 && !result.at.extra, beats = last ? result.at.beat || 0 : I.run(rom, x.tape, { expect: x.expect, limit: board.limit, trace: false }).count, frames = Math.max(1, Math.floor(slot / 70));
          for (let f = 1; f <= frames; f++) {
            if (!alive()) return;
            if (performance.now() - t0 > slot * (i + 1)) break;
            W.to(Math.round(beats * f / frames)); if (f % 3 === 1) api.sound('tick-soft');
            const left = t0 + slot * i + slot * f / frames - performance.now(); if (left > 0) await new Promise((ok) => setTimeout(ok, left));
          }
          if (!alive()) return;
          X.result.rows[i] = result.rows[i]; if (X.sheet) X.sheet();
        }
        if (!alive()) return;
        X.result = result;
        if (!result.passed && result.at) {
          if (result.at.extra) W.choose(result.rows.find((r) => r.extra)); else if (result.at.tape !== null) W.choose(level.tapes[result.at.tape]);
          let k = result.at.beat || 0; while (k > 0 && !W.session.at(k)) k--;
          if (k && W.session.at(k).out !== null) k--;   // the beat that reported the wrong number
          W.to(k); mode = 'run'; layout();
        }
        if (X.sheet) X.sheet();
      },
      // A jump card and its destination are two taps in one guide step. Follow the
      // second tap, so a short display keeps the destination clear of the bubble.
      guideTarget(step) {
        if (aim && Number.isInteger(step.jumpTo) && sel !== null && rom[sel] && step.target === 'card:' + I.split(rom[sel]).name)
          return 'line:' + step.jumpTo;
        return step.target;
      },
      /** The guide points at a part of the machine, a card, a line, or 走一拍. On a phone the half where it stands comes up first. */
      target(name) {
        const fresh = name !== lastTarget; lastTarget = name;
        const want = /^comp:|^step$/.test(name) ? 'run' : 'edit';
        if (fresh && fit !== 'wide' && mode !== want) { mode = want; layout(); }
        if (/^comp:/.test(name)) { const r = ed && view.offsetWidth ? ed.getScreenRect(name) : null; return r || (tabs.run.offsetWidth ? tabs.run : null); }
        if (name === 'operands') return strip.offsetWidth ? strip : tabs.edit;
        if (name === 'step') return W.stepButton.offsetWidth ? W.stepButton : tabs.run;
        const m = /^(card|line):(.+)$/.exec(name), e = m && root0.querySelector('[data-testid="asm-' + m[1] + '-' + m[2] + '"]');
        if (fresh && e && m[1] === 'line') show(+m[2]);
        return e && e.offsetWidth ? e : tabs.edit.offsetWidth ? tabs.edit : e || null;
      },
      /** What the guide's bubble keeps off besides its target (and a toast: { toast: true }); the words of UA.guideRoom. */
      guideRoom(step) {
        const wide = fit === 'wide', bar = W.buttons.parentNode, runs = step.target === 'step' || (!wide && mode === 'run' && !step.toast);
        if (step.toast) return { ban: wide ? [strip, bar] : mode === 'run' ? [bar] : [strip, cards] };
        if (aim && /^line:/.test(step.target)) return { ban: [scroll], soft: [[strip, 1]], goal: 2, side: 0.3, own: 1 };
        return runs ? { ban: step.until === 'next' ? [] : [bar], soft: [[bar, 2], [view, 1], [W.say, 1], [wide ? list : scroll, 0.3], [strip, 0.2]], goal: 0.3, side: 0.3, own: 1 }
          : { ban: wide ? [strip] : [strip, cards], soft: [[wide ? list : scroll, 1], [cards, 1], [bar, 0.5], [view, 0.15]], goal: 0.3, side: 0.3, own: 1 };
      },
      resize: layout,
      destroy() { run++; W.destroy(); if (ed) ed.destroy(); ed = null; },
      walk: W,
    };
    Object.assign(X, { level, W, api, redraw: () => { if (mode === 'edit' && fit !== 'wide') { mode = 'run'; layout(); } } });
    layout();
    return V;
  }

  /** 任务: the tapes and the trace of the machine in the view. */
  function sheet(host, level, api) {
    const X = both.get(api), W = X.W;
    const T = tapes(level, { pick: (x) => { api.sound('click'); X.result = null; X.redraw(); W.choose(x); } }), R = trace({ z: true, back: (k) => { api.sound('tick-soft'); X.redraw(); W.to(k); } });
    const t = api.t;
    const guide = el('div', { class: 'pg-sec asm-guide', testid: 'asm-guide' },
      el('div', { class: 'sec-h' }, el('span', { class: 'pad amber' }), t('ui.prog.palette')),
      level.palette.map((name) => {
        const f = I.BY_NAME.get(name), code = (n) => n.toString(2).padStart(4, '0');
        return el('div', { class: 'asm-entry ' + KIND[name] },
          el('b', null, name, ' · ', t('asm.' + name)), el('code', null, code(f.code) + (f.args.includes('x') ? ' / ' + code(f.code | 8) : '')),
          el('div', null, t('asm.' + name + '.desc')));
      }));
    host.append(T.node, R.node, guide);
    X.sheet = () => {
      const r = X.result, on = level.tapes.indexOf(W.tape), extra = r && r.rows.find((x) => x && x.extra), row = (i) => (r ? r.rows[i] : null);
      T.update({ on: on >= 0 ? on : extra ? level.tapes.length : 0, extra, got: level.tapes.concat(extra || []).map((x, i) => (row(i) ? row(i).outs : i === on && W.session ? W.session.outs(W.k) : undefined)), marks: level.tapes.concat(extra || []).map((x, i) => (row(i) && row(i).seen ? row(i).ok : undefined)) });
      R.update(W.session);
    };
    X.sheet();
    return { update(work, result) { if (result) X.result = result; X.sheet(); } };
  }

  SPICE.Stage.view('asm', { mount, sheet });
  void B;
})(typeof globalThis !== 'undefined' ? globalThis : this);
