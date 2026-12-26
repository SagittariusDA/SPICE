/* SPICE — kernel-view.js: the stage of tier 12 (现代计算机) on the page; docs/DESIGN-v22-mod.md §2.3, §2.4.
 *
 * kernel-engine.js says what stands where, look(level, work, ui), and what a tap means, tap(level, work, ui, id). This file paints the
 * items, keeps each element from one paint to the next so that changes ease, draws the small pictures and the dot screen, plays the
 * moments of a run and shows the table of tests in 任务. What is chosen lives in `ui` and is never saved.
 * Looks: src/styles/stage-kernel.css, one rule for each word in an item's `c`. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof document === 'undefined' || !SPICE.Stage) return;
  const NS = 'http://www.w3.org/2000/svg', J = JSON.stringify;
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const svg = (tag, attrs) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; };

  // ------------------------------------------------------------------ the small pictures, 24 × 24, drawn with strokes
  // pieces between '|': 'M…' a path, 'c x y r' a circle, 'r x y w h rx' a rectangle; 'f' before one: filled, 'd': dashed
  const PIC = {
    door: 'M7 21V4.6L17 3v18M4 21h16|fc14 12.5 .9', pen: 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14 8l3 3', eye: 'M2.5 12S6 5.8 12 5.8 21.5 12 21.5 12 18 18.2 12 18.2 2.5 12 2.5 12Z|c12 12 2.7', bar: 'c12 12 8.5|M7.8 12h8.4',
    lock: 'r5 11 14 9.5 2|M8 11V7.5a4 4 0 0 1 8 0V11|M12 14.6v2.4', unlock: 'r5 11 14 9.5 2|M8 11V7.5a4 4 0 0 1 7.7-1.6|M12 14.6v2.4', valve: 'M5 12.5l14 8v-8l-14 8zM12 16.5V8M8 8h8M12 8V5',
    own: 'M6 3h11a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6zM9 3v18M12 8h4M12 12h4', font: 'M5 19.5L11 5h2l6 14.5M7.6 14h8.8', flag: 'M12 3v2M5.4 5.6l1.4 1.4M18.6 5.6l-1.4 1.4M8 18v-5a4 4 0 0 1 8 0v5M5 18h14v3H5z',
    seat: 'M7 4v9h9.5M7 13l-1 4h12.5v-2.3a1.7 1.7 0 0 0-1.7-1.7H16M8 17v3.5M17 17v3.5|M3.5 9.5a9.5 9.5 0 0 1 3-5', ad: 'M4 10v4h3.5l7 4V6l-7 4zM17.5 9.3a4 4 0 0 1 0 5.4M8 14l1 5.5h2.4', vent: 'M3 9h10.5A2.7 2.7 0 1 0 11 5.5M3 13h15a2.6 2.6 0 1 1-2.5 3.4M3 17h6.5A2 2 0 1 1 7.8 20',
    logA: 'M5 5.5A1.5 1.5 0 0 1 6.5 4H19v16H6.5A1.5 1.5 0 0 1 5 18.5zM9.2 15L12 8l2.8 7M10.2 12.8h3.6', logB: 'M5 5.5A1.5 1.5 0 0 1 6.5 4H19v16H6.5A1.5 1.5 0 0 1 5 18.5zM10 8.2h2.4a1.7 1.7 0 0 1 0 3.4H10zM10 11.6h2.9a1.8 1.8 0 0 1 0 3.6H10z',
    cli: 'M6.5 16.5V11a5.6 5.6 0 0 1 9-4.4M17.6 10.5v4.6l1.9 1.9H9M10.5 20.5h3M4 4l16 16', bell: 'M6.4 16.5V11a5.6 5.6 0 0 1 11.2 0v5.5l1.6 1H4.8zM10.5 20.5h3', cmp: 'M12 4v16M8 20h8M5 7h14M5 7l-2.6 6h5.2zM19 7l-2.6 6h5.2z',
    nod: 'c9 8 3.5|M2.8 20a6.2 6.2 0 0 1 12.4 0M15 10.5l2.3 2.3 4.2-4.6', sw: 'M2.5 17h4M17.5 17h4M7.8 15.8L17 7.5|c7.8 17 1.5|c16.2 17 1.5', ret: 'M9 5.5L4 10.5l5 5M4 10.5h10.5a4.7 4.7 0 0 1 0 9.4H11', mode: 'r7 7 10 10 1.5|M10 3.2V7M14 3.2V7M10 17v3.8M14 17v3.8M3.2 10H7M3.2 14H7M17 10h3.8M17 14h3.8',
    house: 'M4 11l8-7 8 7v9H4z|r10 13 4 4 .4', fill: 'fr5 5 14 14 1.6', clear: 'dr5 5 14 14 1.6', copy: 'r3.5 3.5 10 10 1.4|M10 17v1.8a1.7 1.7 0 0 0 1.7 1.7h7.1a1.7 1.7 0 0 0 1.7-1.7v-7.1A1.7 1.7 0 0 0 18.8 10H17',
    er: 'r4 4.5 16 16 2|M12 8.8v7.4M8.3 12.5h7.4', shop: 'r3 7.5 16 10 1.6|M21.4 11v3M11.8 9.4L9 12.9h3.4l-1.2 2.9', depot: 'M3 20V9l9-5 9 5v11M7 20v-7h10v7M7 16.5h10', old: 'M3 20V11l5-4 5 4v9M13 20V8.5l4-3.3 4 3.3V20M6.6 14.2h2.8M16 11.5h2M16 15.5h2M2 20h20',
    vote: 'c6 6.5 2.4|c6 17.5 2.4|c18 12 3|M8.3 7.6L15 11M8.3 16.4L15 13', count: 'r4 3.8 16 4.6 1|r4 9.8 16 4.6 1|r4 15.8 16 4.6 1|M6.8 6.1h5M6.8 12.1h9M6.8 18.1h3', sum: 'M17 6V4.5H7l6 7.5-6 7.5h10V18', clock: 'c12 12 8.6|M12 7v5l3.4 2',
    clamp: 'M2.5 4.5h19|M2.5 19h3.2l3-10h6.6l3 10h3.2', hosp: 'M12 3v8M8 7h8M2.5 17h4.8l2-3.6 3.2 7 2.2-4 .8.6h6', books: 'M4 5h6.2v14.5H4zM13.8 5H20v14.5h-6.2zM6 9h2.2M15.8 9H18', bank: 'r2.5 8.5 9 7.5 1|M11.5 12.2H17M17 7v10.5M21 7v10.5M17 9.5h4M17 15h4',
    inv: 'M6 3h8l4 4v14H6zM14 3v4h4M9.6 11.6l4.8 4.8M14.4 11.6l-4.8 4.8', patch: 'M12 3v11M7.5 9.7L12 14.2l4.5-4.5M4 17v3.5h16V17', gen: 'c12 12 8.6|M13 6.5L9 13h4l-2 5', send: 'M12 3L7 21M12 3l5 18M5 8.5h14M7.5 8.5l8.2 7.5M16.5 8.5L8.3 16',
    total: 'M4.2 17.5a8.6 8.6 0 1 1 15.6 0M12 14.5l3.8-5|c12 15 1.3', homes: 'M4 11l8-7 8 7v9H4zM8.5 16h2l3-2.8M14.5 16h1.5', hours: 'M19.2 14.6A8 8 0 1 1 10 4.4a6.6 6.6 0 0 0 9.2 10.2z', screen: 'r3 4.5 18 12 1.5|M8.5 20.5h7M12 16.5v4',
    lights: 'M8 21V7a3.5 3.5 0 0 1 7 0M5.3 21h5.4M12.2 7h5.6l1.2 3.6h-8zM13.5 13.5l-.9 2.2M16.7 13.5l.9 2.2', robots: 'r5 8 14 10 2.5|M12 8V5M9 12.5v.6M15 12.5v.6M9.5 21h5M2.8 11.5v3.5M21.2 11.5v3.5|c12 3.9 1', screens: 'r2.5 4 19 13 1.6|r7.5 8 8 5 .9|M17.7 9.7v1.6M8.5 20.5h7|fr8.9 9.4 3.8 2.2 .3',
    boss: 'M12 9.5V21M8 21h8M8.6 10.7a5 5 0 0 1 0-7M15.4 10.7a5 5 0 0 0 0-7M5.7 13.3a8.9 8.9 0 0 1 0-12.2M18.3 13.3a8.9 8.9 0 0 0 0-12.2|c12 7.2 1.6', plant: 'M3 20.5V12l5 3v-3l5 3v-3l4 2.4V4h3.5v16.5zM7 18h.6M11 18h.6',
    first: 'M12 18l-6-6 6-6M18 18l-6-6 6-6', up: 'M15 18l-6-6 6-6', down: 'M9 18l6-6-6-6', last: 'M12 18l6-6-6-6M6 18l6-6-6-6',
  };
  PIC.seats = PIC.seat; PIC.chairs = PIC.seat;
  const drawn = {};
  function pic(name) {
    if (!PIC[name]) return null;
    if (!drawn[name]) {
      const s = drawn[name] = svg('svg', { viewBox: '0 0 24 24', class: 'k-pic', 'aria-hidden': 'true' });
      PIC[name].split('|').forEach((p) => {
        const how = /^[fd]/.test(p) ? p[0] : '', q = how ? p.slice(1) : p, n = q.slice(1).trim().split(/[ ,]+/).map(Number);
        const e = q[0] === 'c' ? svg('circle', { cx: n[0], cy: n[1], r: n[2] }) : q[0] === 'r' ? svg('rect', { x: n[0], y: n[1], width: n[2], height: n[3], rx: n[4] || 0 }) : svg('path', { d: q });
        if (how) e.setAttribute('class', how === 'f' ? 'full' : 'dash'); s.append(e);
      });
    }
    return drawn[name].cloneNode(true);
  }
  const DOORS = ['own', 'font', 'valve', 'flag'], RIGHT = { w: 'pen', r: 'eye', '-': 'bar' };
  /** The picture of an item; nth: which one of its kind on the page it is (from 1) */
  function picOf(i, nth, machine, work, narrow) {
    const c = i.c.split(' '), has = (w) => c.includes(w), [k, a] = (i.id || '').split(':');
    if (k === 'add') return i.w < 90 && machine === 'gate' ? '' : a;                                        // seven names side by side on a phone: a picture has room beside none but the shortest
    if (machine === 'pages') {
      if (k === 'room') return narrow ? '' : a === '0' ? 'lock' : a === '7' ? 'valve' : 'door';
      if (k === 'cell') return has('rw') ? 'pen' : has('ro') ? 'eye' : 'bar';
      if (k === 'right') return RIGHT[a];
      return has('head') ? c[1] : has('label') ? DOORS[nth - 1] : '';
    }
    if (machine === 'gate') {
      if (has('lamp')) return { A: 'logA', B: 'logB', nod: 'nod', IF: 'bell', lamp: 'house' }[c[1]];
      return k === 'lock' ? (has('on') ? 'lock' : 'unlock') : k === 'card' ? work.gate[+a] : { up: 'up', down: 'down' }[k] || '';
    }
    if (machine === 'blit') return k === 'op' ? c[1] : '';
    if (machine === 'score') return has('name') ? c[1].slice(2) : has('spare') ? 'shop' : '';
    return k === 'job' ? (a === 'unlock' ? 'unlock' : a) : k === 'right' ? a : has('city') ? (c[1] === 'c-boss' && has('good') ? 'plant' : c[1].slice(2)) : /^(first|up|down|last)$/.test(k) ? k : '';
  }
  const wide = (s, f) => [...String(s)].reduce((a, ch) => a + (ch > '\u2e80' ? 1 : 0.6), 0) * f;
  /** How the picture stands in a card: over the words where there is height, beside them where there is width, else not at all */
  function room(i, small) {
    const text = i.k === 'text', tw = Math.max(wide(i.t, i.f), wide(i.s || '', small)), th = i.f * 1.3 + (i.s ? small * 1.35 : 0), over = Math.min(i.w * 0.5, i.h - th - 14), beside = i.w - tw - (i.n != null ? 34 : text ? 8 : 20);
    if (!text && over >= 20) return ['col', Math.round(Math.min(over, 20 + i.h * 0.16, 44))];
    return beside >= 15 && i.h >= 18 ? ['beside', Math.round(Math.min(beside, i.h * 0.62, i.f * 1.5))] : ['', 0];
  }

  // ------------------------------------------------------------------ the dot screen (mod-3)
  function dots(c, i, css) {
    const q = Math.max(1, window.devicePixelRatio || 1), g = c.getContext('2d'); c.width = Math.round(i.w * q); c.height = Math.round(i.h * q); g.scale(q, q);
    const v = (n) => css.getPropertyValue(n).trim() || '#888', on = v('--k-on'), hue = { '#': on, k: v('--k-kernel'), x: v('--k-wrong') }, s = i.p, gap = s > 18 ? 2 : 1, r = Math.min(4, s * 0.18);
    const dot = (x, y, m) => { g.beginPath(); if (g.roundRect) g.roundRect(x * s + gap / 2 + m, y * s + gap / 2 + m, s - gap - 2 * m, s - gap - 2 * m, r); else g.rect(x * s + gap / 2 + m, y * s + gap / 2 + m, s - gap - 2 * m, s - gap - 2 * m); };
    for (let y = 0; y < i.rows; y++) for (let x = 0; x < i.cols; x++) {
      const k = i.d[y * i.cols + x], lit = hue[k];
      g.shadowBlur = 0; dot(x, y, 0); g.fillStyle = v(k === '-' || k === 'k' ? '--k-off2' : (x >> 2) + (y >> 2) & 1 ? '--k-off3' : '--k-off'); g.fill();   // the dark ones stand in fours: easy to count
      if (lit) { g.shadowColor = lit; g.shadowBlur = k === 'k' ? 0 : s * 0.4; dot(x, y, k === 'k' ? 0.5 : 0); g.fillStyle = lit; g.fill(); } else if (k === 'o') { dot(x, y, 1); g.strokeStyle = v('--k-want'); g.lineWidth = 1.5; g.stroke(); g.globalAlpha = 0.28; g.fillStyle = v('--k-want'); g.fill(); g.globalAlpha = 1; }
    }
    g.shadowBlur = 0;
  }

  // ------------------------------------------------------------------ the stage
  let live = null;                                        // the stage on the page: the table of tests beside it shows moments on it
  function mount(host, level, api) {
    const E = SPICE.Stage.engine('kernel'), page = el('div', 'k-page m-' + level.machine), wires = svg('svg', { class: 'k-wires', 'aria-hidden': 'true' }), say = el('div', 'k-say'), els = new Map();
    let ui = E.ui0(level), work = E.empty(level), run = 0, timer = 0, done = null, quiet = false, ticked = 0, stroke = null, dragged = false;
    say.setAttribute('role', 'status'); page.append(wires, say); host.append(page);
    const still = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

    /** The words, the number and the picture of an item; made again only when they are others than before */
    function fillIn(e, i, name) {
      const small = ui.w < 720 ? 12 : 13, [how, size] = name ? room(i, small) : ['', 0], sig = J([i.t, i.s, i.n, i.tags, name, how, size]);
      e.dataset.how = how; if (e._sig === sig) return; e._sig = sig; e.replaceChildren();
      if (i.n != null) e.append(el('sup', '', i.n));
      if (how) { const p = pic(name); p.style.width = p.style.height = size + 'px'; e.append(p); }
      const w = el('span', 'k-w'); if (i.t !== '') w.append(el('b', '', i.t));
      if (i.tags && i.tags.length) { const t = el('span', 'k-tags'); i.tags.forEach((p, n) => t.append(el('i', p, String(i.s).replace(/ /g, '')[n]))); w.append(t); } else if (i.s) w.append(el('small', '', i.s));
      if (w.firstChild) e.append(w);
    }
    /** A weight's knob: seven clicks from −3 to +3 */
    function knob(e, v) {
      if (!e._knob) { const s = svg('svg', { viewBox: '-20 -20 40 40', class: 'k-knob', 'aria-hidden': 'true' }); for (let k = -3; k < 4; k++) s.append(svg('line', { x1: 0, y1: -18, x2: 0, y2: -15, transform: 'rotate(' + k * 45 + ')', class: 'at' + k })); const hand = svg('g', { class: 'hand' }); hand.append(svg('circle', { r: 11.5 }), svg('line', { x1: 0, y1: -4.5, x2: 0, y2: -10.5 })); s.append(hand); e._knob = s; }
      e.prepend(e._knob); e._knob.lastChild.style.transform = 'rotate(' + v * 45 + 'deg)'; e._knob.querySelectorAll('line[class]').forEach((l) => { const k = +l.getAttribute('class').slice(2); l.classList.toggle('lit', v > 0 ? k > 0 && k <= v : k < 0 && k >= v); });
    }
    /** now: another work than the player's own, while a drag shows where its block would lie */
    function paint(now) {
      const s = api.size(); if (!s.w || !s.h) return; ui.w = s.w; ui.h = s.h; const work_ = now || work;
      const r = E.look(level, work_, ui), F = ui.frame, seen = new Set(), count = {}, way = [], cards = []; page.style.height = r.h + 'px'; wires.setAttribute('width', s.w); wires.setAttribute('height', r.h);
      page.dataset.now = ui.result && !F ? (ui.result.passed ? 'won' : 'edit') : F ? (ui.result.passed || run && done ? 'run' : 'lost') : 'edit';
      page.classList.toggle('zap', !!F && level.machine === 'patch' && !!done && F.t > 0 && F.t % 2 === 0);
      const old = [...wires.childNodes]; let css = null, knobs = 0;
      r.items.forEach((i, z) => {
        if (i.k === 'line') { way.push(i); return; }
        const kind = i.k + ':' + i.c.split(' ')[0], nth = count[kind] = (count[kind] || 0) + 1, key = i.id || kind + ':' + (i.n != null && !i.id ? 'n' + i.n : nth); seen.add(key);
        let e = els.get(key);
        if (!e) { e = i.k === 'bits' ? el('canvas') : el(i.id ? 'button' : 'div'); if (i.id) e.dataset.id = i.id; if (i.id && i.k === 'box') e.type = 'button'; els.set(key, e); page.append(e); }
        const cls = 'k-' + i.k + (i.c ? ' ' + i.c : '') + (i.id && i.k === 'box' ? ' tap' : ''), at = [i.x, i.y, i.w, i.h, i.k === 'mark' ? 900 : z + 1, i.f || ''].join();
        if (e._cls !== cls) e.className = e._cls = cls;
        if (e._at !== at) { e._at = at; Object.assign(e.style, { left: i.x + 'px', top: i.y + 'px', width: i.w + 'px', height: i.h + 'px', zIndex: i.k === 'mark' ? 900 : z + 1, fontSize: i.f ? i.f + 'px' : '' }); }
        if (i.k === 'bits') { const sig = J([i.d, i.p, window.devicePixelRatio]); if (e._sig !== sig) { e._sig = sig; dots(e, i, css || (css = getComputedStyle(host))); } return; }
        fillIn(e, i, picOf(i, nth, level.machine, work, ui.w < 720));
        if (level.machine === 'score') { if (i.c === 'value') knob(e, work.w[knobs++] || 0); else if (/^link/.test(i.c) || i.c === 'spare') e.style.setProperty('--k-fill', Math.max(0, Math.min(1, parseInt(String(i.t).replace('−', '-') || 0, 10) / 9 || 0))); }
        if (i.tip) e.title = i.tip;
        if (i.id && i.k === 'box') {
          if (/\bcard\b/.test(i.c)) cards.push(i);
          const on = /\bon\b/.test(i.c); if (on || !/\bbtn\b/.test(i.c)) e.setAttribute('aria-pressed', String(on)); else e.removeAttribute('aria-pressed');
          if (/\boff\b/.test(i.c)) e.setAttribute('aria-disabled', 'true'); else e.removeAttribute('aria-disabled');
          if (i.tip) e.setAttribute('aria-label', i.tip);
        }
      });
      els.forEach((e, key) => { if (!seen.has(key)) { e.remove(); els.delete(key); } });
      // under the cards: the way from a door to its room, the clean-ups, and in the gate the order in which the cards are read
      const thread = way.filter((l) => /^wire/.test(l.c)), draw = way.filter((l) => !/^wire/.test(l.c)).map((l) => svg('line', { x1: l.x1, y1: l.y1, x2: l.x2, y2: l.y2, class: l.c }));
      if (thread.length) { const d = 'M' + thread[0].x1 + ' ' + thread[0].y1 + thread.map((l) => 'L' + l.x2 + ' ' + l.y2).join(''), z = thread[thread.length - 1], c = thread[0].c + (ui.frame ? ' moment' : ''); draw.push(svg('path', { d, class: c + ' glow' }), svg('path', { d, class: c }), svg('circle', { cx: z.x2, cy: z.y2, r: 4, class: c })); }
      if (level.machine === 'gate') cards.forEach((c, k) => { const b = cards[k + 1]; if (b) draw.push(svg('path', { d: b.x > c.x && b.y === c.y ? 'M' + (c.x + c.w - 2) + ' ' + (c.y + c.h / 2) + 'H' + (b.x + 2) : b.x === c.x ? 'M' + (c.x + c.w / 2) + ' ' + (c.y + c.h - 2) + 'V' + (b.y + 2) : '', class: 'read' })); });
      if (old.length !== draw.length || draw.some((e, k) => e.outerHTML !== old[k].outerHTML)) wires.replaceChildren(...draw);
      return r;
    }
    const speak = (text) => { say.textContent = text || ''; };
    const tick = () => { if (performance.now() - ticked >= 80) { ticked = performance.now(); api.sound('tick-soft'); } };
    const put = (w, merge) => { quiet = true; try { api.set(w, { merge }); } finally { quiet = false; } };
    /** End a run that is being shown, at once */
    function stop() { run++; clearTimeout(timer); if (done) { const d = done; done = null; d(); } }

    function tap(id) {
      stop();
      const q = E.tap(level, work, ui, id); Object.assign(ui, q.ui);
      if (q.work) { api.sound(/^(add|room)/.test(id) ? 'place' : /^del/.test(id) ? 'delete' : 'toggle'); put(q.work, q.merge); } else api.sound('click');
      const r = paint(); if (r) speak(r.note);
    }
    function onClick(ev) {
      const e = ev.target.closest && ev.target.closest('[data-id]'); if (!e || e.getAttribute('aria-disabled') === 'true') return;
      if (e.tagName !== 'CANVAS') return tap(e.dataset.id);
      if (dragged) dragged = false; else tap('px:' + dotAt(e, ev));      // the click that ends a drag is no tap
    }
    /** The dot under a pointer, 'x:y'; outside the screen the nearest one */
    function dotAt(e, ev) { const b = e.getBoundingClientRect(), at = (v, n) => Math.max(0, Math.min(n - 1, Math.floor(v * n))); return at((ev.clientX - b.left) / b.width, 16) + ':' + at((ev.clientY - b.top) / b.height, level.want.length); }
    // Dragging over the dot screen: the press keeps its dot, from the next dot on the block is shown, and only the release sets it, as one step for 撤销.
    // A press that stays on its dot is a tap.
    function onDown(ev) {
      if (ev.target.tagName !== 'CANVAS' || ev.button || !ev.isPrimary) return;
      dragged = false; stroke = { e: ev.target, id: ev.pointerId, x: ev.clientX, y: ev.clientY, from: dotAt(ev.target, ev), at: '', work: null };
      try { ev.target.setPointerCapture(ev.pointerId); } catch (e) { /* the pointer is gone already */ }
    }
    function onMove(ev) {
      const s = stroke; if (!s || ev.pointerId !== s.id) return;
      const at = dotAt(s.e, ev), least = Math.max(ev.pointerType === 'touch' ? 8 : 4, s.e.clientWidth / 32);
      if (at === s.at || (!s.at && (at === s.from || Math.hypot(ev.clientX - s.x, ev.clientY - s.y) < least))) return;   // a finger that trembles still taps
      stop(); const q = E.tap(level, work, ui, 'drag:' + s.from + ':' + at); if (!q.work) return;
      Object.assign(ui, q.ui); if (!s.at) { ui.old = ui.result || ui.old; ui.result = null; } s.at = at; s.work = q.work; paint(q.work); tick();
    }
    function onUp(ev) {
      const s = stroke; if (!s || ev.pointerId !== s.id) return; stroke = null; if (!s.work) return;
      dragged = true; if (ev.type === 'pointerup') { api.sound('toggle'); put(s.work); }
      const r = paint(); if (r) speak(r.note);
    }
    const EVENTS = { click: onClick, pointerdown: onDown, pointermove: onMove, pointerup: onUp, pointercancel: onUp };
    Object.keys(EVENTS).forEach((k) => host.addEventListener(k, EVENTS[k]));

    live = {
      update(w) {
        const next = E.sane(level, w);
        if (J(next) !== J(work)) { stop(); ui.old = ui.result || ui.old; ui.result = ui.frame = null; if (!quiet && J(next) === J(E.empty(level))) Object.assign(ui, E.ui0(level)); }
        work = next; if (!quiet) { ui.corner = stroke = null; paint(); }   // a change from outside, 撤销 for example: a corner that waited for the next tap is forgotten
      },
      play(result, ms) {
        stop(); const my = run, F = result.frames || []; ui.result = result; ui.frame = null;
        const end = () => { Object.assign(ui, E.ended(level, work, result)); const r = paint(); speak(result.passed ? r && r.note : result.message); };
        if (!(ms > 0) || still() || !F.length) { end(); return Promise.resolve(); }
        return new Promise((ok) => {
          // Keep the finished sign and the restored city visible inside the same time budget.
          const hold = result.passed && (level.machine === 'blit' || level.machine === 'patch') ? Math.min(400, ms / 3) : 0;
          done = ok; const each = Math.min(110, (ms - hold) / F.length), t0 = performance.now(); let shown = -1;
          (function step() {
            if (my !== run) return;
            const i = Math.floor((performance.now() - t0) / each);               // by the clock: a slow phone leaves moments out and is done in time
            if (i >= F.length) {
              end();
              if (!hold) { done = null; ok(); return; }
              timer = setTimeout(() => { if (my !== run) return; done = null; ok(); }, Math.max(0, t0 + ms - performance.now()));
              return;
            }
            if (i !== shown) { shown = i; ui.frame = F[i]; paint(); tick(); }
            timer = setTimeout(step, Math.max(4, t0 + (i + 1) * each - performance.now()));
          })();
        });
      },
      /** a row of the table of tests: its moment; on a phone the stage comes to the front for it */
      show(frame) {
        if (!ui.result) return; stop(); ui.frame = frame;
        if (!host.offsetParent) { const t = document.querySelector('.lv-tabs .tab-main'); if (t) t.click(); }
        const r = paint(); if (r) speak(r.note);
      },
      target: (name) => els.get(name) || els.get('tab:' + String(name).split(':')[0]) || null,
      guideRoom(step) {
        const ban = (step.keep || []).map((name) => els.get(name)).filter(Boolean);
        return { ban, soft: [], goal: 0.4, side: 0.1, own: 1 };
      },
      resize: paint,
      destroy() { stop(); Object.keys(EVENTS).forEach((k) => host.removeEventListener(k, EVENTS[k])); live = null; els.clear(); },
    };
    return live;
  }

  // ------------------------------------------------------------------ the table of tests in 任务
  function sheet(host, level) {
    const E = SPICE.Stage.engine('kernel');
    return { update(work, result) {
      const s = E.sheet(level, E.sane(level, work), result), t = el('table', 'k-table'), head = el('thead'), body = el('tbody');
      const tr = (cells, tag) => { const r = el('tr'); cells.forEach((c) => r.append(el(tag, '', c))); return r; };
      head.append(tr(s.head, 'th'));
      s.rows.forEach((x, k) => {
        const r = tr(x.cells, 'td'); if (x.ok != null) { r.className = x.ok ? 'good' : 'bad'; r.lastChild.prepend(x.ok ? '✓ ' : '✗ '); }
        if (result && result.at === k) r.classList.add('first');
        if (result && x.frame) { r.classList.add('go'); r.tabIndex = 0; const go = () => { if (live) live.show(x.frame); }; r.addEventListener('click', go); r.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } }); }
        body.append(r);
      });
      t.append(head, body); host.replaceChildren(el('div', 'sec-h', SPICE.I18N.t('mod.sheet')), t);
    } };
  }

  SPICE.Stage.view('kernel', { mount, sheet });
})(typeof globalThis !== 'undefined' ? globalThis : this);
