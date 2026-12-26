/* SPICE — stages/lanes-view.js: the stage 「lanes × beats」 on the screen (tier 11, mc-1 … mc-4; docs/DESIGN-v21-mc.md §3, docs/CONTRACT.md §15).
 *
 * The view paints what the engine describes, E.show(level, work, { pick, beat, run }), and knows no rule of any machine:
 *   desk    groups of chips; a chip with `act` changes the work, one with `pick` is chosen
 *   chart   one lane per instruction, cache or node, one column per beat; by 'lane' a press chooses a lane, by 'beat' a column
 *   strip   one sentence and the choices for what is chosen
 *   gauge   the numbers of the machine as it stands
 * Its own state is ui = { pick, beat, run }: what is chosen, the column looked at, and the run whose tape or order of events
 * failed (it stays until the work changes). The sizes of each machine are in styles/stage-lanes.css (data-machine, data-size). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || typeof window === 'undefined' || !SPICE.Stage) return;

  const PHONE = 600, FLAT = 640, LOW = 575, SIDE = 440;      // a host narrower than PHONE or lower than FLAT has the small sizes; under LOW no titles, and it scrolls where it must; under SIDE and wide enough (a phone on its side) the chart stands beside the desk
  const isBrush = (pick) => /^brush:/.test(pick || ''), text = (v) => JSON.stringify(v), clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function el(tag, attrs, ...kids) {
    const e = document.createElement(tag);
    Object.entries(attrs || {}).forEach(([k, v]) => { if (v == null || v === false) return; if (k === 'text') e.textContent = v; else if (k === 'html') e.innerHTML = v; else e.setAttribute(k, v === true ? '' : v); });
    e.append(...kids.flat().filter((x) => x != null));
    return e;
  }
  const svg = (cls) => { const e = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); e.setAttribute('class', cls); e.setAttribute('aria-hidden', 'true'); return e; };
  const calm = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // how wide a word is in a font: a word in a bar is shown whole or not at all
  const pen = document.createElement('canvas').getContext('2d'), known = new Map();
  function wide(s, font) {
    const key = font + '|' + s; let w = known.get(key);
    if (w == null) { pen.font = font; w = pen.measureText(s).width; if (known.size > 3000) known.clear(); known.set(key, w); }
    return w;
  }
  /** These children in this order; what stays keeps its element, and what changes its place slides there. */
  function seat(parent, nodes, slide) {
    const now = Array.from(parent.children);
    if (now.length === nodes.length && now.every((n, i) => n === nodes[i])) return;
    const was = slide && !calm() ? new Map(now.map((n) => [n, n.offsetLeft])) : null, held = document.activeElement;
    nodes.forEach((n, i) => { if (parent.children[i] !== n) parent.insertBefore(n, parent.children[i] || null); });
    while (parent.children.length > nodes.length) parent.lastChild.remove();
    if (held && held !== document.activeElement && parent.contains(held)) held.focus({ preventScroll: true });
    if (was) nodes.forEach((n) => { const by = was.has(n) ? was.get(n) - n.offsetLeft : 0; if (by && n.animate) n.animate([{ transform: 'translateX(' + by + 'px)' }, { transform: 'none' }], { duration: 180, easing: 'ease-out' }); });
  }

  function mount(host, level, api) {
    const E = SPICE.Stage.engineOf(level), t = api.t;
    const ui = { pick: null, beat: null, run: null, told: false };
    let work = api.get(), d = null, geo = null, show = null, stain = null, slide = null, fresh = true;
    //  d: the picture as it stands; geo: the measures of the chart; show: the run that plays; stain: the beat a run stopped at (by 'lane')

    // ---------------------------------------------------------------- the pieces
    const desk = el('div', { class: 'ln-desk' });
    const cap = el('span', { class: 'ln-cap' }), gauge = el('span', { class: 'ln-gauge', 'aria-live': 'polite' });
    const arrow = (id, by, path) => { const b = el('button', { type: 'button', class: 'ln-step', 'data-id': id, 'aria-label': t('mc.view.' + id), title: t('mc.view.' + id), html: '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="' + path + '" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/></svg>' }); b.addEventListener('click', () => { api.sound('click'); stepBy(by); }); return b; };
    const column = el('span', { class: 'ln-num' });
    const nav = el('span', { class: 'ln-nav' }, arrow('back', -1, 'M13 4l-6 6 6 6'), column, arrow('on', 1, 'M7 4l6 6-6 6'));
    const ground = svg('ln-ground'), wires = svg('ln-wires'), rows = el('div', { class: 'ln-lanes' }), field = el('div', { class: 'ln-bars' });
    const looked = el('i', { class: 'ln-look', hidden: true }), veil = el('i', { class: 'ln-veil', hidden: true }), cursor = el('i', { class: 'ln-cursor', hidden: true });
    const plot = el('div', { class: 'ln-plot', 'data-id': 'chart', tabindex: '0', role: 'group' }, ground, rows, looked, wires, field, veil, cursor);
    const say = el('p', { class: 'ln-say' }), choices = el('div', { class: 'ln-choices' }), stripName = el('h3', { class: 'ln-title' });
    const strip = el('div', { class: 'ln-strip', 'data-id': 'strip', role: 'group' }, stripName, say, choices);
    const box = el('div', { class: 'lanes still', 'data-machine': level.machine }, desk,
      el('div', { class: 'ln-chart' }, el('div', { class: 'ln-head' }, el('span', { class: 'ln-words' }, cap, gauge), nav), plot), strip);
    host.append(box);
    const groups = new Map(), bars = new Map(), lanes = new Map(), options = new Map();

    // ---------------------------------------------------------------- chips: the desk and the choices
    function chipOf(c) {
      const live = !!(c.act || c.pick), n = el(live ? 'button' : 'div', { 'data-id': c.id, type: live ? 'button' : null }, el('b'), el('span'));
      n._live = live;
      return n;
    }
    function dress(n, c, cls, more) {
      const key = text(c) + (more || ''); n._item = c;
      if (n._key === key) return;
      n._key = key;
      n.className = cls + ' t-' + (c.tone || 'none') + ['on', 'lit', 'lock', 'dot', 'wide'].map((k) => (c[k] ? ' ' + k : '')).join('') + (c.sub ? ' two' : '') + (c.mark ? ' m-' + c.mark : '') + (more || '');
      n.firstChild.textContent = c.text; n.lastChild.textContent = c.sub || '';
      if (!n._live) return;
      n.disabled = !!c.off;
      if (c.on != null) n.setAttribute('aria-pressed', String(!!c.on));
    }
    /** On a map (join) neighbours of one tone are one area: a chip has a border only where the tone changes. */
    function border(g, y, x) {
      const at = (r, k) => { const row = g.rows[r]; return row && row.chips[k] ? row.chips[k].tone : null; }, own = at(y, x);
      return ' join' + [[y - 1, x, 'n'], [y + 1, x, 's'], [y, x - 1, 'w'], [y, x + 1, 'e']].map(([r, k, side]) => (at(r, k) === own ? '' : ' b' + side)).join('');
    }
    function paintDesk(list) {
      seat(desk, list.map((g) => {
        let G = groups.get(g.id);
        if (!G) {
          G = { chips: new Map(), rows: [], body: el('div', { class: 'ln-rows' }), tracks: g.tracks ? svg('ln-tracks') : null };
          const led = g.rows.some((r) => r.head) ? ' led' : '';
          G.node = el('section', { class: 'ln-group' + led + (g.join ? ' map' : '') + (g.tracks ? ' wired' : ''), 'data-id': g.id, 'aria-label': g.title, style: '--cols:' + g.cols }, el('h3', { class: 'ln-title', 'aria-hidden': 'true', text: g.title }), G.tracks,
            g.heads ? el('div', { class: 'ln-heads', 'aria-hidden': 'true' }, led ? el('i') : null, g.heads.map((s) => el('span', { text: s }))) : null, G.body);
          groups.set(g.id, G);
        }
        G.of = g;
        g.rows.forEach((r, y) => {
          let R = G.rows[y];
          if (!R) { R = G.rows[y] = { node: el('div', { class: 'ln-row', 'data-row': r.id || y }), lead: r.head ? el('div', { class: 'ln-lead' }, el('b'), el('span')) : null }; G.body.append(R.node); }
          if (R.lead) { R.lead.className = 'ln-lead t-' + (r.tone || 'none'); R.lead.firstChild.textContent = r.head; R.lead.lastChild.textContent = r.sub || ''; }
          seat(R.node, (R.lead ? [R.lead] : []).concat(r.chips.map((c, x) => {
            if (!c) { const k = y + '/' + x; if (!G.chips.has(k)) G.chips.set(k, el('i', { class: 'ln-none' })); return G.chips.get(k); }
            let n = G.chips.get(c.id);
            if (!n || n._live !== !!(c.act || c.pick)) { n = chipOf(c); G.chips.set(c.id, n); }
            dress(n, c, 'ln-chip', g.join ? border(g, y, x) : null);
            return n;
          })), true);
        });
        return G.node;
      }));
      groups.forEach((G) => { if (G.tracks) paintTracks(G); });
    }
    /** Wires from one chip to another, in a band between two groups: a line that is not laid is a dashed trace. */
    function paintTracks(G) {
      const o = G.node.getBoundingClientRect(), high = G.tracks.clientHeight, at = (id) => { const n = desk.querySelector('[data-id="' + id + '"]'), r = n && n.getBoundingClientRect(); return r ? r.left - o.left + r.width / 2 : 0; };
      if (!o.width || !high) return;
      const list = G.of.tracks, n = list.length, gap = Math.min(7, (high - 5) / n);
      G.tracks.innerHTML = list.map((w, k) => {
        const a = at(w.from) + (k - (n - 1) / 2) * 12, b = at(w.to), y = 4 + (k + 1) * gap - gap / 2, cls = 'ln-track' + (w.on ? ' on' : '') + (w.lit ? ' lit' : '');
        return '<path class="' + cls + '" d="M' + a.toFixed(1) + ' 0V' + (y - 3).toFixed(1) + 'q0 3 -3 3H' + (b + 3).toFixed(1) + 'q-3 0 -3 -3V4"/><path class="' + cls + ' tip" d="M' + (b - 4).toFixed(1) + ' 6l4 -6l4 6z"/>';
      }).join('');
    }
    function paintStrip(s) {
      stripName.textContent = s.title; strip.setAttribute('aria-label', s.title);
      if (say.textContent !== s.say) say.textContent = s.say;
      while (choices.children.length < s.rows.length) choices.append(el('div', { class: 'ln-opts' }));
      while (choices.children.length > s.rows.length) choices.lastChild.remove();
      s.rows.forEach((r, y) => seat(choices.children[y], r.map((c) => {
        let n = options.get(c.id);
        if (!n) { n = chipOf({ id: c.id, act: 'x' }); options.set(c.id, n); }
        dress(n, c, 'ln-opt');
        return n;
      })));
    }

    // ---------------------------------------------------------------- the chart
    const X = (beat) => geo.lead + beat * geo.cw;
    function paintHead() {
      const c = d.chart;
      cap.textContent = c.title; nav.hidden = c.by !== 'beat';
      column.textContent = c.beat == null ? '–' : String(c.beat + 1);
      gauge.replaceChildren(...d.gauge.map((g) => el('span', { class: 't-' + (g.tone || 'none'), text: g.text })));
      plot.setAttribute('aria-label', c.title + '，' + d.gauge.map((g) => g.text).join('，'));
    }
    function measure(c) {
      const w = plot.clientWidth, h = plot.clientHeight, cs = getComputedStyle(box), px = (name) => parseFloat(cs.getPropertyValue(name)) || 0;
      if (!w || !h) return null;
      const lead = px('--lead'), axis = px('--axis'), fs = px('--fs'), n = c.lanes.length, cols = c.limit != null ? Math.max(c.to, c.limit + (c.axis === 'edge' ? 2 : 1)) : c.to;
      const cw = Math.min(px('--col') || 1e9, (w - lead - 6) / cols), lh = clamp((h - axis - 4) / n, 4, px('--lane'));
      const words = '600 ' + fs + 'px ' + cs.getPropertyValue('--font-ui'), digits = '700 ' + fs + 'px ' + cs.getPropertyValue('--font-mono');
      // a lane's note stands under its name, or beside it, or (low lanes with long names) in no lane at all
      const beside = c.lanes.every((l) => !l.sub || wide(l.name, level.machine === 'pipe' ? digits : words) + wide(l.sub, words) + 18 <= lead), under = lh >= 31 || (!beside && lh >= 27);
      rows.classList.toggle('stacked', under); rows.classList.toggle('tight', under && lh < 31);
      return { w, h, lead, axis, fs, n, cols, cw, lh, high: axis + lh * n, words, digits, notes: under || beside };
    }
    const fontOf = (s) => (/^[\d.↑ISM]+$/.test(s) ? geo.digits : geo.words);
    function paintGround(c) {
      const { w, axis, cw, lh, n, high, cols, fs, lead } = geo, edge = c.axis === 'edge', end = X(cols), f = (x) => x.toFixed(1);
      let s = '';
      if (c.limit != null) s += '<rect class="late" x="' + f(X(c.limit)) + '" y="' + axis + '" width="' + f(Math.max(0, end - X(c.limit))) + '" height="' + f(high - axis) + '"/>';
      for (let k = 0; k <= n; k++) s += '<path class="row" d="M0 ' + f(axis + k * lh) + 'H' + w + '"/>';
      const every = cw >= 9 ? 1 : 5;
      for (let k = 0; k <= cols; k += every) s += '<path class="' + (k % 5 ? 'thin' : 'five') + '" d="M' + f(X(k)) + ' ' + axis + 'V' + f(high) + '"/>';
      // the numbers of the axis: as many as fit, the limit always
      const need = String(cols).length * fs * 0.62 + 7, by = [1, 2, 5, 10, 20, 50].find((k) => k * cw >= need) || 100, mark = (k) => (edge ? X(k) : X(k) - cw / 2), base = axis - 5;
      const put = (k, cls) => '<text class="' + cls + '" x="' + f(clamp(mark(k), lead + 3, w - need / 2)) + '" y="' + base + '">' + k + '</text>';
      for (let k = edge ? 0 : 1; k <= cols; k++) if ((k % by === 0 || k === (edge ? 0 : 1)) && !(k === 1 && !edge && by > 1 && by * cw < need + cw) && (c.limit == null || Math.abs(mark(k) - mark(c.limit)) >= need)) s += put(k, 'no');
      if (c.limit != null) s += put(c.limit, 'no most') + '<path class="limit" d="M' + f(X(c.limit)) + ' ' + (axis - 2) + 'V' + f(high) + '"/>';
      s += '<text class="unit" x="' + (lead - 7) + '" y="' + base + '">' + c.unit + '</text>';
      ground.setAttribute('viewBox', '0 0 ' + w + ' ' + geo.h);
      ground.innerHTML = s;
    }
    function paintLanes(c) {
      const keep = new Set();
      c.lanes.forEach((l, k) => {
        let n = lanes.get(l.id);
        if (!n) { n = el('div', { 'data-id': l.id }, el('i'), el('b'), el('span')); lanes.set(l.id, n); rows.append(n); }
        keep.add(l.id);
        n.className = 'ln-lane t-' + (l.tone || 'none') + (l.on ? ' on' : '') + (l.pick ? ' can' : '');
        n.children[1].textContent = l.name; n.children[2].textContent = (geo.notes && l.sub) || '';
        Object.assign(n.style, { transform: 'translateY(' + (geo.axis + k * geo.lh).toFixed(1) + 'px)', height: geo.lh.toFixed(1) + 'px' });
      });
      lanes.forEach((n, id) => { if (!keep.has(id)) { n.remove(); lanes.delete(id); } });
    }
    function paintBars(c) {
      const { cw, lh, fs, axis } = geo, pad = lh >= 34 ? 4 : lh >= 24 ? 3 : 2, bh = lh - 2 * pad, gap = cw >= 9 ? 2 : cw >= 5 ? 1 : 0.6, nth = {}, keep = new Set();
      c.bars.forEach((b) => {
        const lane = c.lanes[b.lane], k = nth[b.lane] = (nth[b.lane] == null ? 0 : nth[b.lane] + 1), key = lane.id + (c.by === 'beat' ? '@' + b.at + b.kind : '#' + k);
        let n = bars.get(key);
        if (!n) { n = el('i', null, el('b'), el('em')); bars.set(key, n); field.append(n); }
        keep.add(key);
        const room = b.len * cw - gap, fit = (s) => !!s && wide(s, fontOf(s)) <= room - 3 && fs + 1 <= bh;
        let word = fit(b.text) ? b.text : fit(b.short) ? b.short : '', val = '', cls = '', x = X(b.at) + gap / 2, y = axis + b.lane * lh + pad, w = Math.max(1.5, room), h = bh;
        if (b.kind === 'dot') {      // a disc, with its word where the column is wide enough
          const full = b.text !== b.short && fit(b.text) && wide(b.text, geo.words) + 12 <= room, size = Math.min(bh, room, 24);
          word = full ? b.text : b.short && bh >= fs + 3 && wide(b.short, fontOf(b.short)) + 2 <= room ? b.short : '';
          if (full) { w = wide(b.text, geo.words) + 14; h = Math.min(bh, 24); } else if (word) { w = size; h = Math.min(bh, Math.max(size, fs + 5)); } else w = h = Math.min(size, 7);
          x = X(b.at) + (cw - w) / 2; y += (bh - h) / 2;
        } else if (b.val && word) {
          if (wide(word, geo.words) + wide(b.val, geo.digits) + 4 <= room - 3) val = b.val; else if (bh >= 2 * fs + 2 && wide(b.val, geo.digits) <= room - 2) { val = b.val; cls = ' stack'; }
        }
        n.className = 'ln-bar ' + b.kind + ' t-' + (b.tone || 'none') + ' k' + Math.min(k, 9) + (b.hollow ? ' hollow' : '') + (b.mark ? ' m-' + b.mark : '') + (fontOf(word) === geo.digits ? ' num' : '') + (b.val ? ' val' : '') + cls;
        n.firstChild.textContent = word; n.lastChild.textContent = val;
        Object.assign(n.style, { transform: 'translate(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px)', width: w.toFixed(1) + 'px', height: h.toFixed(1) + 'px' });
      });
      bars.forEach((n, key) => { if (!keep.has(key)) { n.remove(); bars.delete(key); } });
    }
    function paintWires(c) {
      const { cw, lh, axis } = geo, f = (x) => x.toFixed(1), seam = c.by === 'lane' && c.axis !== 'edge', tip = Math.min(4, Math.max(2.5, cw / 4)), mid = (n) => axis + n * lh + lh / 2;
      wires.setAttribute('viewBox', '0 0 ' + geo.w + ' ' + geo.h);
      wires.classList.toggle('over', seam);
      wires.innerHTML = c.links.map((l) => {
        const [a, k] = l.from, b = l.to[0], down = b > a ? 1 : -1, x = c.axis === 'edge' ? X(k) : seam ? X(k) + cw - 1 : X(k) + cw / 2;
        // from bar to bar down the seam behind their column, so that no word is crossed; elsewhere behind the bars, from one lane into another
        const y0 = seam ? mid(a) : mid(a) + down * lh * 0.4, y1 = seam ? mid(b) : mid(b) - down * lh * 0.4, line = 'M' + f(x) + ' ' + f(y0) + 'V' + f(seam ? y1 : y1 - down * tip);
        return '<path class="halo" d="' + line + '"/><path class="link ' + l.tone + '" d="' + line + '"/>' + (seam
          ? '<circle class="start ' + l.tone + '" cx="' + f(x) + '" cy="' + f(y0) + '" r="2.4"/><path class="tip ' + l.tone + '" d="M' + f(x + 1.5) + ' ' + f(y1 - tip) + 'v' + f(2 * tip) + 'l' + f(-1.7 * tip) + ' ' + f(-tip) + 'z"/>'
          : '<path class="tip ' + l.tone + '" d="M' + f(x - tip) + ' ' + f(y1 - down * tip * 1.5) + 'h' + f(2 * tip) + 'l' + f(-tip) + ' ' + f(down * tip * 1.5) + 'z"/>');
      }).join('');
    }
    function band(n, at, bad) {
      n.hidden = at == null || !geo;
      if (n.hidden) return;
      n.classList.toggle('bad', !!bad);
      Object.assign(n.style, { transform: 'translate(' + X(at).toFixed(1) + 'px,' + geo.axis + 'px)', width: Math.max(2, geo.cw).toFixed(1) + 'px', height: (geo.high - geo.axis).toFixed(1) + 'px' });
    }
    function paintChart() {
      const c = d.chart;
      geo = measure(c);
      if (!geo) return;
      paintGround(c); paintLanes(c); paintBars(c); paintWires(c);
      band(looked, c.beat != null ? c.beat : stain, stain != null || (c.beat != null && !!ui.run && culprit(ui.run, c) === c.beat));
    }

    /** The picture of the work as it stands. After a run that passed the machine stands as at its end (the lamps stay on). */
    function describe() { d = E.show(level, work, ui); return d; }
    function deskNow() { return ui.run && ui.run.passed && ui.beat == null ? E.show(level, work, { pick: ui.pick, beat: d.chart.to, run: ui.run }).desk : d.desk; }
    function paint() {
      if (ui.beat != null) ui.beat = clamp(ui.beat, 0, describe().chart.to - 1);
      describe();
      paintDesk(deskNow()); paintHead(); paintStrip(d.strip); paintChart();
      if (fresh && geo) { fresh = false; void box.offsetWidth; box.classList.remove('still'); }      // the first picture does not fly in
    }
    function layout() {
      const { w, h } = api.size();
      if (!w || !h) return;
      box.classList.add('still'); fresh = true;
      box.dataset.size = w < PHONE || h < FLAT ? 'phone' : 'desk'; box.toggleAttribute('data-low', h < LOW); box.toggleAttribute('data-side', h < SIDE && w >= PHONE);
      paint();
    }

    // ---------------------------------------------------------------- what a press does
    function tap(c) {
      if (!c || c.off || !(c.act || c.pick)) return;
      if (show) finish();
      if (c.act) {
        const now = api.get(), next = E.act(level, now, c.act);
        if (text(next) === text(now)) return;
        api.sound('place');
        api.set(next, /^(up|down):/.test(c.act) ? { merge: 'order' } : undefined);      // a line moved four places is one 撤销
        return;
      }
      api.sound('click');
      ui.told = isBrush(c.pick);
      ui.pick = c.pick === ui.pick && !isBrush(c.pick) ? null : c.pick;
      paint();
    }
    box.addEventListener('click', (e) => { const n = e.target.closest('.ln-chip, .ln-opt'); if (n && box.contains(n) && n._live) tap(n._item); });
    function look(beat) { ui.told = false; ui.beat = beat; if (!isBrush(ui.pick)) ui.pick = null; stain = null; paint(); }
    /** ‹ › and the arrow keys: one column on where columns are looked at, one lane on where lanes are chosen. */
    function stepBy(by) {
      if (show) finish();
      const c = d.chart;
      if (c.by === 'beat') { look(ui.beat == null ? (by > 0 ? 0 : c.to - 1) : clamp(ui.beat + by, 0, c.to - 1)); return; }
      const can = c.lanes.filter((l) => l.pick), i = can.findIndex((l) => l.on), to = can[i < 0 ? (by > 0 ? 0 : can.length - 1) : clamp(i + by, 0, can.length - 1)];
      if (to && to.pick !== ui.pick) { ui.pick = to.pick; paint(); }
    }
    plot.addEventListener('keydown', (e) => {
      const by = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key], across = /Left|Right/.test(e.key);
      if (!by || e.altKey || e.ctrlKey || e.metaKey || across !== (d.chart.by === 'beat')) return;
      e.preventDefault(); e.stopPropagation(); api.sound('tick-soft'); stepBy(by);
    });
    // a press on the chart chooses the lane or the column under it, and a finger that slides corrects it
    function slideTo(e) {
      const r = plot.getBoundingClientRect(), x = e.clientX - r.left - geo.lead, y = e.clientY - r.top - geo.axis, c = d.chart;
      if (c.by === 'beat') {
        if (x < -4 && slide.last == null) return;
        const k = clamp(Math.floor(x / geo.cw), 0, c.to - 1);
        if (k === slide.last) return;
        if (slide.last == null && k === ui.beat) { slide.last = k; slide.again = true; return; }
        slide.last = k; slide.again = false; api.sound('tick-soft'); look(k);
        return;
      }
      const l = c.lanes[clamp(Math.floor(y / geo.lh), 0, c.lanes.length - 1)];
      if (!l || !l.pick || l.pick === ui.pick || (y < -4 && slide.last == null)) return;
      slide.last = l.id; api.sound('click'); ui.pick = l.pick; stain = null; paint();
    }
    plot.addEventListener('pointerdown', (e) => {
      if (e.button || !geo) return;
      if (show) finish();
      slide = { id: e.pointerId, last: null, again: false };
      try { plot.setPointerCapture(e.pointerId); } catch (x) { /* a pointer that is gone */ }
      slideTo(e);
    });
    plot.addEventListener('pointermove', (e) => { if (slide && slide.id === e.pointerId && geo) slideTo(e); });
    const letGo = (e) => { const s = slide; if (!s || s.id !== e.pointerId) return; slide = null; if (e.type === 'pointerup' && s.again) { api.sound('click'); look(null); } };
    plot.addEventListener('pointerup', letGo); plot.addEventListener('pointercancel', letGo);

    // ---------------------------------------------------------------- the run
    function stop() {
      if (!show) return;
      const s = show; show = null;
      cancelAnimationFrame(s.raf); clearTimeout(s.out);
      veil.hidden = cursor.hidden = true; box.classList.remove('running');
      s.done();
    }
    /** The beat of the chart that shows why a run failed: a red bar or a red wire there, or the limit. Null: nothing of it stands on
     * the chart (a node with too many blocks, a bit without a job); then the run goes to its end and the red numbers flash. */
    function culprit(run, c) {
      const at = run.passed ? null : run.at;
      if (at == null) return null;
      const seen = c.bars.some((b) => b.mark === 'bad' && b.at <= at && at < b.at + b.len) || c.links.some((l) => l.tone === 'bad' && l.from[1] === at) || (c.limit != null && at >= c.limit);
      return seen ? at : null;
    }
    /** The end of a run: the beat that went wrong is looked at, or the whole picture stands. */
    function finish() {
      const s = show, run = ui.run, c = d.chart, at = culprit(run, c);
      if (!s) return;
      if (at != null && c.by === 'beat') { if (!isBrush(ui.pick)) ui.pick = null; ui.beat = Math.min(at, c.to - 1); }
      else if (at != null) {
        stain = Math.min(at, geo ? geo.cols - 1 : at);
        const l = c.links.find((x) => x.tone === 'bad' && x.from[1] === at), to = l && c.lanes[l.to[0]];
        if (to && to.pick) ui.pick = to.pick;                   // who took the wrong number is chosen: the strip says whose it was
      }
      stop(); paint();
      box.classList.remove('good', 'wrong'); void box.offsetWidth;
      box.classList.add(run.passed ? 'good' : 'wrong');
    }
    function play(result, ms) {
      stop();
      const run = result && (result.stage || result);
      if (!run) return Promise.resolve();
      ui.run = run; ui.beat = null; ui.told = false; stain = null; box.classList.remove('good', 'wrong');
      describe(); paintDesk(d.desk); paintHead(); paintChart();
      const c = d.chart, at = culprit(run, c), quick = !(ms >= 60) || !geo || calm();
      const end = at != null && at < c.to ? at + (c.limit != null && at >= c.limit ? 0 : 0.5) : run.passed || c.limit == null ? c.to : Math.min(c.to, c.limit);
      return new Promise((done) => {
        const s = show = { done, raf: 0, out: 0 };
        box.scrollTop = box.scrollHeight;                         // where the stage scrolls: the chart and the strip in sight
        if (quick) { finish(); return; }
        box.classList.add('running');
        const T = ms * 0.85, t0 = performance.now(), slot = T / 30; let k = -1, last = -1e9, tick = 0;
        const frame = (now) => {
          if (show !== s) return;
          if (!geo) { finish(); return; }                         // the chart has lost its room (a phone turned over)
          const part = clamp((now - t0) / T, 0, 1), x = part * end, beat = Math.min(Math.floor(x), c.to - 1);
          const left = X(x);
          Object.assign(veil.style, { transform: 'translate(' + left.toFixed(1) + 'px,' + geo.axis + 'px)', width: Math.max(0, geo.w - left).toFixed(1) + 'px', height: (geo.high - geo.axis).toFixed(1) + 'px' });
          band(cursor, clamp(x - 0.5, 0, geo.cols - 1), false); veil.hidden = false;
          if (beat !== k && now - last >= slot - 2) { k = beat; last = now; paintDesk(E.show(level, work, { pick: ui.pick, beat: k, run }).desk); }
          if (part * 9 >= tick) { tick++; api.sound('tick-soft'); }
          if (part >= 1) { finish(); return; }
          s.raf = requestAnimationFrame(frame);
        };
        s.raf = requestAnimationFrame(frame);
        s.out = setTimeout(() => { if (show === s) finish(); }, ms);      // a page in the background draws no frames
      });
    }

    let aimed = null;
    function target(name) {
      const n = Array.from(box.querySelectorAll('[data-id]')).find((x) => x.dataset.id === name);
      if (!n || !(n.offsetWidth || n.getBoundingClientRect().width)) return null;
      if (name !== aimed && box.scrollHeight > box.clientHeight + 1) { const a = n.getBoundingClientRect(), b = box.getBoundingClientRect(); if (n !== strip) box.scrollTop += a.top - b.top - 8; }
      aimed = name;
      return n;
    }
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(() => { const { w, h } = api.size(); if (w && h && (!geo || w !== seen.w || h !== seen.h)) { seen = { w, h }; layout(); } }) : null;
    let seen = api.size();
    layout();
    if (watch) watch.observe(host);

    return {
      update(next) {
        stop();
        if (text(next) !== text(work)) { ui.told = false; if (ui.run) ui.beat = null; ui.run = null; stain = null; box.classList.remove('good', 'wrong'); }
        work = next;
        paint();
      },
      play,
      resize: layout,
      target,
      /** What the guide's bubble keeps off besides its target, and a toast ({ toast: true }); the words of UA.guideRoom.
       * A step of a level names what else is wanted then: keep: ['strip'], where the answer to its press is read. */
      guideRoom(step) {
        if (step.toast) return { ban: [strip], soft: [] };
        const until = step.until || 'next', ban = (step.keep || []).map((id) => box.querySelector('[data-id="' + id + '"]')).filter(Boolean);
        if (until === 'ran') return { ban: [strip], soft: [[desk, 3], [plot, 1]], goal: 0.2, side: 0.05, own: 1 };
        return { ban, soft: [[plot, step.target === 'chart' ? 3 : 0.6], [desk, until !== 'next' ? 2 : 0.5], [strip, 0.2]], goal: 0.6, side: 0.1, own: 1 };
      },
      destroy() { stop(); if (watch) watch.disconnect(); box.remove(); },
    };
  }

  /** 任务: what a run looks at, what it asks for and what it found. */
  function sheet(host, level, api) {
    const E = SPICE.Stage.engineOf(level), plain = E.sheet(level, E.empty(level), null), body = el('tbody');
    host.append(el('div', { class: 'ln-sheet' }, el('div', { class: 'sec-h' }, el('span', { class: 'pad' }), api.t('mc.view.tests')),
      el('table', null, el('thead', null, el('tr', null, plain.head.map((s) => el('th', { text: s })), el('th'))), body)));
    return {
      update(work, result) {
        const run = result && (result.stage || result), s = run ? E.sheet(level, work, run) : plain;
        body.replaceChildren(...s.rows.map((r) => el('tr', { class: r.ok == null ? '' : r.ok ? 'ok' : 'bad' }, r.cells.map((c) => el('td', { text: c })), el('td', { class: 'mark', text: r.ok == null ? '' : r.ok ? '✓' : '✗' }))));
      },
    };
  }

  SPICE.Stage.view('lanes', { mount, sheet });
})(typeof globalThis !== 'undefined' ? globalThis : this);
