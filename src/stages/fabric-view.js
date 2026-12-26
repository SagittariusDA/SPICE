/* SPICE — stages/fabric-view.js: the inside of a blank chip on the screen (tier 10 「FPGA」, fpga-1 and fpga-2; docs/DESIGN-v20-fpga.md
 * §3, docs/CONTRACT.md §15). Page only. What is drawn comes from fabric-engine.js (look, probe); every tap is one of its edit
 * functions, handed to api.set().
 *
 *   'table'   (fpga-1) sixteen cells and the tree of selectors, folded: cells 0 … 7 above, 8 … 15 below, Y in the middle, so that each
 *             cell lies at its own selector and the last selector picks the upper or the lower half
 *   'slices'  (fpga-2) five slices as columns over ten tracks, the counter and the pins at their sides; under it the switches, the four
 *             beats of LAMP and TX for these switches, and the strip of the slice that is chosen
 *
 * What only the eye needs stays here and never goes into `work`: the open picture, the probe switches, the chosen line or slice. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || !SPICE.Stage || !SPICE.Stage.view) return;
  const Stage = SPICE.Stage, NS = 'http://www.w3.org/2000/svg', WIDE = 620;

  // ================================================================== small helpers
  function put(e, attrs, kids) {
    Object.keys(attrs || {}).forEach((k) => {
      const v = attrs[k]; if (v == null || v === false) return;
      if (k === 'text') e.textContent = v; else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v); else e.setAttribute(k, v === true ? '' : v);
    });
    kids.flat(3).forEach((c) => { if (c != null && c !== false) e.append(c); });
    return e;
  }
  const h = (tag, attrs, ...kids) => put(document.createElement(tag), attrs, kids);
  const s = (tag, attrs, ...kids) => put(document.createElementNS(NS, tag), attrs, kids);
  const btn = (cls, onclick, ...kids) => h('button', { class: cls, type: 'button', onclick }, ...kids);
  const calm = () => { try { return root.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const r1 = (n) => Math.round(n * 10) / 10;
  const chevron = () => s('svg', { class: 'chev', viewBox: '0 0 12 12', 'aria-hidden': 'true' }, s('path', { d: 'M2.5 4.5 6 8l3.5-3.5' }));
  /** Swaps the state classes of an element, leaves the others alone. */
  const mark = (e, on) => Object.keys(on).forEach((k) => e.classList.toggle(k, !!on[k]));
  const anim = (e, frames, opts) => { if (!calm() && e.animate) e.animate(frames, opts); };
  /** A line with round corners through the points. */
  function bend(pts, r) {
    let d = 'M' + r1(pts[0][0]) + ' ' + r1(pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      const [x, y] = pts[i], n = pts[i + 1], [px, py] = pts[i - 1];
      if (!n) { d += 'L' + r1(x) + ' ' + r1(y); break; }
      const a = Math.hypot(x - px, y - py), b = Math.hypot(n[0] - x, n[1] - y), q = Math.min(r, a / 2, b / 2); if (!a || !b) continue;
      d += 'L' + r1(x - (x - px) / a * q) + ' ' + r1(y - (y - py) / a * q) + 'Q' + r1(x) + ' ' + r1(y) + ' ' + r1(x + (n[0] - x) / b * q) + ' ' + r1(y + (n[1] - y) / b * q);
    }
    return d;
  }
  /** Plays [[share of the time, what to do], …] on one clock and paints once before every pause. false: called off. */
  async function reel(list, ms, alive, paint, sound) {
    const t0 = performance.now(), at = () => performance.now() - t0; let heard = -99;
    for (let i = 0; i < list.length;) {
      const due = list[i][0] * ms;
      if (ms > 0 && due > at() + 3) { paint(); if (at() - heard > 70) { heard = at(); sound(); } await wait(due - at()); if (!alive()) return false; continue; }
      list[i][1](); i++;
    }
    paint(); return true;
  }
  /** What the view and its sheet in 任务 share, one object per level screen. */
  const SHARED = new WeakMap(), shared = (api) => { if (!SHARED.has(api)) SHARED.set(api, {}); return SHARED.get(api); };
  const pad = () => h('span', { class: 'pad' });
  const td = (cls, text) => h('td', { class: cls || null, text });
  const th = (cls, text) => h('th', { class: cls || null, text });
  function tabBar(names, t, open) {
    const by = {}; names.forEach((p) => { by[p] = btn('fb-tab', () => open(p), t('pic.' + p)); by[p].setAttribute('role', 'tab'); });
    return { by, el: h('div', { class: 'fb-tabs', role: 'tablist' }, names.map((p) => by[p])), show: (pic) => names.forEach((p) => by[p].setAttribute('aria-selected', p === pic ? 'true' : 'false')) };
  }
  /** Calls again when the host has got another size (a tab was opened, the window was turned). */
  function watch(e, again) {
    if (typeof ResizeObserver === 'undefined') return () => {};
    const ro = new ResizeObserver(() => again()); ro.observe(e); return () => ro.disconnect();
  }

  // ================================================================== one table, opened (fpga-1)
  const RULE = { vote: "Y <= '1' when votes >= 3 else '0';", cmp: "Y <= '1' when N >= 10 else '0';" };   // what is filled in, in the words of tier 9

  function tableView(host, level, api) {
    const E = Stage.engine('fabric'), edit = E.edit(level), chip = level.chip, names = chip.inputs, depth = names.length, size = 1 << depth, half = size / 2;
    const t = (k, v) => api.t('fpga.' + k, v), sh = shared(api);
    let work = E.empty(level), L = E.look(level, work), geo = null, picked = null, marks = {}, end = '', run = null;
    sh.pic = chip.pics[0]; sh.probe = {}; names.forEach((n) => { sh.probe[n] = 0; });

    const tabs = tabBar(chip.pics, t, (p) => { if (run) return; api.sound('click'); openPic(p); });
    const state = h('div', { class: 'fb-state', role: 'status' }), job = h('p'), code = h('code');
    const svg = s('svg', { class: 'fb-svg', 'aria-hidden': 'true' });
    const cells = Array.from({ length: size }, (_, i) => {
      const ix = h('span', { class: 'ix' }), who = h('span', { class: 'who' }), bit = h('b'), wish = h('s'), b = btn('fb-cell' + (i >= half ? ' low' : ''), () => flip(i), ix, who, h('span', { class: 'bit' }, bit, wish));
      return { b, ix, who, bit, wish };
    });
    const lines = names.map((_, l) => {
      const nm = h('b'), late = h('small'), lay = h('span', { text: t('view.layer', { n: l + 1 }) }), del = h('span', { class: 'ns' });
      return { b: btn('fb-line', () => tapLine(l), h('span', { class: 'nm' }, nm, late), h('span', { class: 'in' }, lay, del)), nm, late, del };
    });
    const tree = h('div', { class: 'fb-tree' }, svg, cells.map((c) => c.b)), row = h('div', { class: 'fb-lines' });
    const sws = {}; names.forEach((n) => { const v = h('i'); sws[n] = { v, b: btn('fb-sw', () => { if (run) return; sh.probe[n] = sh.probe[n] ? 0 : 1; end = ''; api.sound('click'); paint(); }, h('b', { text: n }), v) }; });
    const out = h('span', { class: 'fb-out', role: 'status' }), probe = h('div', { class: 'fb-probe' }, h('span', { class: 'lb', text: t('view.probe') }), names.map((n) => sws[n].b), out);
    const box = h('div', { class: 'fb fb-table' }, h('div', { class: 'fb-top' }, tabs.el, state), h('div', { class: 'fb-job' }, job, code), tree, row, probe);
    host.append(box);

    function openPic(p) { if (sh.pic === p) return; sh.pic = p; turn(); paint(); if (sh.redraw) sh.redraw(); }
    /** The bits turn over like the leaves of a departure board. */
    function turn() { cells.forEach((c, i) => anim(c.b, [{ transform: 'rotateX(80deg)' }, { transform: 'none' }], { duration: 120, delay: (i % half) * 6, easing: 'ease-out', fill: 'backwards' })); }
    function flip(i) {
      sh.probe = Object.assign({}, L.cells[i].inputs); end = ''; api.sound('toggle');   // the road goes to the cell that is being written
      api.set(edit.flip(level, api.get(), sh.pic, i), { merge: 'cell' + i });
    }
    function tapLine(l) {
      if (picked == null || picked === l) { picked = picked === l ? null : l; api.sound('wire'); paint(); return; }
      const a = picked, ra = lines[a].b.getBoundingClientRect(), rb = lines[l].b.getBoundingClientRect(), fly = (x, dx, dy) => anim(x.nm.parentNode, [{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 200, easing: 'ease-in-out' });
      picked = null; api.sound('wire'); api.set(edit.swap(level, api.get(), a, l));
      fly(lines[a], rb.left - ra.left, rb.top - ra.top); fly(lines[l], ra.left - rb.left, ra.top - rb.top);
      cells.forEach((c) => anim(c.who, [{ transform: 'rotateX(90deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 200 }));
    }

    // ---------------------------------------------------------------- the picture: where everything lies (once per size) …
    function layout() {
      const w = host.clientWidth; if (w < 40 || host.clientHeight < 40) return;
      const wide = w >= WIDE; mark(box, { wide });
      if (!geo || geo.wide !== wide) { (wide ? tree : row).append(...lines.map((x) => x.b)); row.hidden = wide; }
      const W = tree.clientWidth, H = tree.clientHeight; if (geo && geo.W === W && geo.H === H && geo.wide === wide) return;
      const G = wide ? 122 : 0, cw = (W - G) / half, ch = wide ? Math.max(62, Math.min(88, H * 0.205)) : Math.max(50, Math.min(62, H * 0.158)), mid = H / 2, core = wide ? 84 : 54, b = (mid - ch - core / 2) / (depth - 1);
      const mw = wide ? 50 : 36, mh = Math.max(12, Math.min(wide ? 26 : 19, b - 11)), k = mw * 0.18, xc = G + (W - G) / 2, x0 = xc + (wide ? 26 : 18), y0 = wide ? 13 : 9;
      const yc = (l) => ch + (depth - 1 - l + 0.5) * b, down = (i, l) => i >> (l - 1), Y = (low, y) => (low ? H - y : y);
      const xOf = (l, i) => { const n = 1 << (l - 1); return G + ((i % n) + 0.5) * half / n * cw; }, yOut = (l) => (l === depth ? ch : yc(l) + mh / 2);
      geo = { W, H, wide, wires: [], mux: [], sel: [], tags: [] };
      const back = s('g'), wires = s('g'), front = s('g');
      for (let l = depth; l >= 1; l--) {
        geo.wires[l] = Array.from({ length: 1 << l }, (_, i) => {
          const low = down(i, l), x = xOf(l, i); let pts;
          if (l === 1) pts = [[x, Y(low, yOut(1))], [x, Y(low, mid - y0)], [x0, Y(low, mid - y0)]];
          else { const xm = xOf(l - 1, i >> 1) + (i & 1 ? mw / 4 : -mw / 4), a = yOut(l), z = yc(l - 1) - mh / 2, y = (a + z) / 2; pts = [[x, Y(low, a)], [x, Y(low, y)], [xm, Y(low, y)], [xm, Y(low, z)]]; }
          const p = s('path', { class: 'w', d: bend(pts, 5) }); wires.append(p); return p;
        });
      }
      const xy = x0 + mh + (wide ? 54 : 32), ry = wide ? 17 : 12;
      geo.wires[0] = [s('path', { class: 'w', d: 'M' + r1(x0 + mh) + ' ' + r1(mid) + 'H' + r1(xy - ry) })]; wires.append(geo.wires[0][0]);
      let buttonY = mid;
      for (let l = 0; l < depth; l++) {
        geo.mux[l] = Array.from({ length: 1 << l }, (_, i) => {
          let pts, from, to;
          if (l === 0) { pts = [[x0, mid - mw / 2], [x0 + mh, mid - mw / 2 + k], [x0 + mh, mid + mw / 2 - k], [x0, mid + mw / 2]]; from = [[x0 + 3, mid - y0], [x0 + 3, mid + y0]]; to = [x0 + mh - 3, mid]; }
          else {
            const low = down(i, l), x = xOf(l, i), a = Y(low, yc(l) - mh / 2), z = Y(low, yc(l) + mh / 2), g = low ? -3 : 3;
            pts = [[x - mw / 2, a], [x + mw / 2, a], [x + mw / 2 - k, z], [x - mw / 2 + k, z]]; from = [[x - mw / 4, a + g], [x + mw / 4, a + g]]; to = [x, z - g];
          }
          const lever = s('path', { class: 'lever' }), g = s('g', { class: 'mux' }, s('path', { class: 'body', d: 'M' + pts.map((p) => r1(p[0]) + ' ' + r1(p[1])).join('L') + 'Z' }), from.map((p) => s('circle', { cx: r1(p[0]), cy: r1(p[1]), r: 1.8 })), lever);
          front.append(g); return { g, lever, d: from.map((p) => 'M' + r1(p[0]) + ' ' + r1(p[1]) + 'L' + r1(to[0]) + ' ' + r1(to[1])) };
        });
        // the line of the layer: from its button or tag through the selectors, round the edge and back through those of the lower half
        const xs = wide ? 104 : 22, right = W - 4 - (depth - 1 - l) * (wide ? 9 : 5), y = l ? yc(l) : mid;
        buttonY = wide && l ? Math.min(y, buttonY - 48) : y;
        const stem = buttonY === y ? [[xs, y]] : [[xs, buttonY], [112, buttonY], [112, y]];
        geo.sel[l] = s('path', { class: 'sel', d: l ? bend([...stem, [right, y], [right, H - y], [xOf(l, (1 << l) / 2), H - y]], 6) : 'M' + xs + ' ' + r1(y) + 'H' + r1(x0) }); back.append(geo.sel[l]);
        if (wide) Object.assign(lines[l].b.style, { left: '0px', top: r1(buttonY - 23) + 'px' }); else { lines[l].b.style.left = lines[l].b.style.top = ''; const tx = s('text', { x: 12, y: r1(y + 4.5) }), g = s('g', { class: 'tag' }, s('rect', { x: 2, y: r1(y - 9), width: 20, height: 18, rx: 4 }), tx); front.append(g); geo.tags[l] = { g, tx }; }
      }
      const yl = s('text', { class: 'y', x: r1(xy + ry + 8), y: r1(mid + (wide ? 6.5 : 5.5)) }), lamp = s('circle', { class: 'lamp', cx: r1(xy), cy: r1(mid), r: ry }), glow = s('circle', { class: 'glow', cx: r1(xy), cy: r1(mid), r: ry * 1.9 });
      geo.Y = { yl, lamp, glow };
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.replaceChildren(back, wires, front, glow, lamp, yl);
      cells.forEach((c, i) => Object.assign(c.b.style, { left: r1(G + (i % half) * cw + (wide ? 1.5 : 0.7)) + 'px', width: r1(cw - (wide ? 3 : 1.4)) + 'px', height: r1(ch - 2) + 'px', top: (i < half ? 0 : r1(H - ch + 2)) + 'px' }));
      geo.body = { x: G, y: ch, w: W - G, h: H - 2 * ch };
    }
    // ---------------------------------------------------------------- … and how it stands now
    function paint() {
      const pic = sh.pic, p = E.probe(level, work, pic, sh.probe), val = [];
      const crosses = L.cells.filter(c => c.bad[pic]).length;
      for (const p of chip.pics) tabs.by[p].classList.toggle('fb-cross', L.cells.some(c => c.bad[p]));
      tabs.show(pic); job.textContent = t('view.job.' + (chip.job ? chip.job + '.' : '') + pic).replace(/ = /g, '\u00a0=\u00a0'); code.textContent = (chip.rules || RULE)[pic] || '';
      state.replaceChildren(...(picked != null ? [h('span', { class: 'on', text: t('view.swapPick', { name: work.lines[picked] }) })]
        : [h('span', { text: t('view.moved', { n: L.moved }) + ' · ' + t('view.slowest', { n: L.delay }) }), crosses ? h('span', { class: 'bad', text: '× ' + t('view.crosses', { n: crosses }) }) : null]).filter(Boolean));
      L.cells.forEach((c, i) => {
        const e = cells[i], v = c.stuck != null ? c.stuck : c[pic], cross = c.bad[pic], m = marks[pic + i];
        mark(e.b, { one: v, burnt: c.stuck != null, cross, here: i === p.cell, ok: m === 'ok', no: m === 'no' });
        e.b.setAttribute('aria-pressed', c[pic] ? 'true' : 'false'); e.b.setAttribute('aria-label', t('view.cellAria', { i, code: names.map((x) => c.inputs[x]).join(''), v }) + (c.stuck != null ? '，' + t('view.burnt', { v: c.stuck }) : ''));
        e.b.title = c.stuck != null ? t('view.burnt', { v: c.stuck }) : '';
        e.ix.textContent = t(c.stuck != null ? 'view.cellBurnt' : 'view.cellNo', { i }); e.who.textContent = pic === 'vote' ? c.ones.join('') || '—' : t('view.number', { n: c.n });
        e.bit.textContent = v; e.wish.textContent = cross ? c[pic] : '';
      });
      const slow = L.delay;
      L.lines.forEach((x, l) => {
        const e = lines[l]; e.nm.textContent = x.name; e.late.textContent = x.late ? t('view.late', { n: x.late }) : ''; e.del.textContent = t('view.delay', { n: x.delay });
        mark(e.b, { picked: picked === l, asked: picked != null && picked !== l, moved: x.name !== x.home, slow: x.delay === slow, one: sh.probe[x.name] });
        e.b.setAttribute('aria-pressed', picked === l ? 'true' : 'false'); e.b.setAttribute('aria-label', t('view.lineAria', { layer: l + 1, name: x.name, ns: x.delay }));
      });
      names.forEach((n) => { sws[n].v.textContent = sh.probe[n]; sws[n].b.setAttribute('aria-pressed', sh.probe[n] ? 'true' : 'false'); });
      out.textContent = t('view.probeAt', { i: p.cell, v: p.Y }); out.className = 'fb-out ' + end;
      if (!geo) return;
      val[depth] = L.cells.map((c) => (c.stuck != null ? c.stuck : c[pic]));
      for (let l = depth - 1; l >= 0; l--) { const v = sh.probe[work.lines[l]] ? 1 : 0; val[l] = Array.from({ length: 1 << l }, (_, i) => val[l + 1][2 * i + v]); }
      const road = (l, i) => p.cell >> (depth - l) === i, bad = end === 'no', good = end === 'ok';
      geo.wires.forEach((ws, l) => ws.forEach((e, i) => mark(e, { one: val[l][i], road: road(l, i), no: bad && road(l, i), ok: good && road(l, i) })));
      geo.mux.forEach((ms, l) => ms.forEach((e, i) => { const v = sh.probe[work.lines[l]] ? 1 : 0; e.lever.setAttribute('d', e.d[v]); mark(e.g, { road: road(l, i), one: val[l][i], no: bad && road(l, i), picked: picked === l }); }));
      geo.sel.forEach((e, l) => mark(e, { one: sh.probe[work.lines[l]], picked: picked === l }));
      geo.tags.forEach((e, l) => { e.tx.textContent = work.lines[l]; mark(e.g, { one: sh.probe[work.lines[l]], picked: picked === l }); });
      geo.Y.yl.textContent = 'Y = ' + p.Y; [geo.Y.lamp, geo.Y.glow, geo.Y.yl].forEach((e) => mark(e, { one: p.Y, no: bad, ok: good }));
    }

    sh.show = (inputs) => { if (run) return; sh.probe = Object.assign({}, inputs); end = ''; paint(); }; sh.open = (p) => { if (!run) { api.sound('click'); openPic(p); } };   // a tap on a row of the sheet, on its switch
    const again = () => { layout(); paint(); }, off = watch(tree, again);
    again();
    return {
      update(w) { run = null; marks = {}; end = ''; work = E.sane(level, w); L = E.look(level, work); layout(); paint(); },
      async play(result, ms) {
        const tok = run = {}, rows = result.rows, n = rows.length, last = result.at == null ? n - 1 : result.at; marks = {}; end = ''; picked = null;
        const list = rows.slice(0, last + 1).map((r, i) => [i / n, () => { if (sh.pic !== r.pic) { sh.pic = r.pic; turn(); if (sh.redraw) sh.redraw(); } sh.probe = Object.assign({}, r.in); marks[r.pic + r.cell] = r.ok ? 'ok' : 'no'; }]);
        list.push([(last + 1) / n, () => { end = result.at == null ? 'ok' : 'no'; }]);
        if (await reel(list, ms, () => run === tok, paint, () => api.sound('tick-soft'))) run = null;
      },
      target(name) {
        const [k, a] = String(name).split(':');
        if (k === 'tree') { if (!geo) return tree; const r = tree.getBoundingClientRect(); return { x: r.left + geo.body.x, y: r.top + geo.body.y, w: geo.body.w, h: geo.body.h }; }
        if (k === 'probe') return probe;
        if (k === 'line') { const r = lines.map((e) => e.b.getBoundingClientRect()), x = Math.min(...r.map((q) => q.left)), y = Math.min(...r.map((q) => q.top)); return { x, y, w: Math.max(...r.map((q) => q.right)) - x, h: Math.max(...r.map((q) => q.bottom)) - y }; }   // all four: two of them are to be tapped
        if (k === 'cell') return cells[+a] ? cells[+a].b : null;
        if (k === 'pic') return tabs.by[a] || null;
        if (k === 'fill') {
          if (sh.pic !== a) return tabs.by[a] || null;
          if (!geo || geo.wide) return tree;
          // Two rows of switches flank the diagram. Keep the guide in the gap, clear of both rows.
          const first = cells[0].b.getBoundingClientRect(), last = cells[7].b.getBoundingClientRect();
          return { x: first.left, y: first.top, w: last.right - first.left, h: first.height };
        }
        return null;
      },
      guideRoom(step) {
        if (!geo || geo.wide || !/^fill:/.test(step.target)) return null;
        return { ban: cells.slice(8).map(c => c.b).concat(tabs.el), soft: [], goal: 2, side: 0.3, own: 1 };
      },
      resize: again,
      destroy() { run = null; off(); delete sh.show; delete sh.open; },
    };
  }

  function tableSheet(host, level, api) {
    const t = (k, v) => api.t('fpga.' + k, v), sh = shared(api), names = level.chip.inputs; let result = null;
    function draw() {
      const rows = level.tests.map((x, i) => ({ x, r: result && (result.at == null || i <= result.at) ? result.rows[i] : null })), pic = sh.pic || level.chip.pics[0];
      const pics = h('span', { class: 'tt-mode' }, level.chip.pics.map((p) => { const b = btn('tt-mode-b', () => { if (sh.open) sh.open(p); }, t('pic.' + p)); b.setAttribute('aria-pressed', p === pic ? 'true' : 'false'); return b; }));
      host.replaceChildren(h('div', { class: 'fb-sheet' }, h('div', { class: 'sec-h' }, pad(), t('sheet.table'), h('span', { class: 'grow' }), pics),
        h('div', { class: 'tt-wrap' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, names.map((n) => th('in', n)), th('sep', t(pic === 'vote' ? 'sheet.votes' : 'sheet.number')), th('exp sep', t('sheet.want')), th('act', t('sheet.got')))),
          h('tbody', null, rows.filter((q) => q.x.pic === pic).map(({ x, r }) => h('tr', { class: r ? (r.ok ? 'pass' : 'fail') : null, onclick: () => { if (sh.show) sh.show(x.in); } },
            names.map((n) => td(x.in[n] ? 'v1' : 'v0', x.in[n])), td('sep', pic === 'vote' ? names.filter((n) => x.in[n]).length : x.n), td('sep v' + x.out.Y, x.out.Y), td('act' + (r && !r.ok ? ' bad' : ''), r ? r.got + (r.ok ? '' : ' ×') : ''))))))));
    }
    sh.redraw = draw;
    return { update(w, res) { result = res; draw(); showRow(host); } };
  }
  /** The row a run stopped at is brought into view, as in the 真值表 of the other levels. */
  function showRow(host) { const tr = host.querySelector('tr.fail'); if (tr && tr.offsetParent) tr.scrollIntoView({ block: 'nearest' }); }

  // ================================================================== five slices, day and night (fpga-2)
  function slicesView(host, level, api) {
    const E = Stage.engine('fabric'), S = E.Slices, edit = E.edit(level), chip = level.chip, tracks = S.sources(level), IO = -1, sh = shared(api);
    const t = (k, v) => api.t('fpga.' + k, v), beats = [0, 1, 2, 3];
    let work = E.empty(level), L = E.look(level, work), geo = null, pic = 'day', sel = 0, beat = 0, going = !calm(), sw = {}, run = null, marks = {}, pop = null;
    chip.inputs.forEach((n, i) => { sw[n] = i ? 0 : 1; });
    const inputs = (b) => { const r = Object.assign({}, sw); chip.beat.forEach((n, i) => { r[n] = (b >> (chip.beat.length - 1 - i)) & 1; }); return r; };
    /** What the pins have to do for the switches as they stand: the row of the tests that fits, and silence on the other pin. */
    const wish = (pin, b) => { const row = level.tests.find((x) => x.pic === pic && Object.keys(x.in).every((n) => x.in[n] === sw[n])); return row && row.out[pin] ? +row.out[pin][b] : 0; };

    const tabs = tabBar(['day', 'night'], t, (p) => { if (run) return; api.sound('click'); openPic(p); });
    const state = h('div', { class: 'fb-state', role: 'status' }), job = h('p');
    const svg = s('svg', { class: 'fb-svg', 'aria-hidden': 'true' });
    const lampOf = () => h('i', { class: 'lamp' });
    // the columns: 0 the counter, 1 … 5 the slices, 6 the pins
    const ticks = chip.beat.map(lampOf), pinLamps = {}; chip.pins.forEach((p) => { pinLamps[p] = lampOf(); });
    const cols = [h('span')].concat(chip.cells, [IO]).map((name, c) => {
      const lamp = lampOf(), sub = h('span', { class: 'gate' }), ft = h('span', { class: 'ft' }), wipe = h('span', { class: 'wipe' });
      const hd = c === 0 ? [h('b', { class: 'cjk', text: t('view.counter') }), h('span', { class: 'gate' }, ticks, t('view.counterSub'))]
        : name === IO ? chip.pins.map((p) => h('span', { class: 'pin' }, pinLamps[p], p)) : [h('b', null, lamp, name), sub];
      return { b: btn('fb-col' + (c === 0 ? ' count' : name === IO ? ' io' : ''), () => tapCol(c), h('span', { class: 'hd' }, hd), ft, wipe), lamp, sub, ft, wipe };
    });
    const map = h('div', { class: 'fb-map' }, svg, cols.map((c) => c.b));
    const sws = {}; chip.inputs.forEach((n) => { const v = h('i'), say = h('small'); sws[n] = { v, say, b: btn('fb-sw', () => { if (run) return; sw[n] = sw[n] ? 0 : 1; marks = {}; api.sound('click'); paint(); }, h('span', null, h('b', { text: n }), v), say) }; });
    const clock = btn('fb-clock', () => { if (run) return; going = !going; marks = {}; api.sound('click'); live(); }, s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { class: 'go', d: 'M4 2.5v11l9-5.5z' }), s('path', { class: 'halt', d: 'M4 3h3v10H4zM9 3h3v10H9z' })));
    clock.setAttribute('aria-label', t('view.clockAria'));
    const scope = beats.map((b) => {
      const pins = {}; const rows = chip.pins.map((p) => { const lamp = lampOf(), x = h('em', { text: '×' }); pins[p] = { lamp, x }; return h('span', { class: 'r' }, lamp, x); });
      return { pins, b: btn('fb-beat', () => { if (run) return; going = false; beat = b; marks = {}; api.sound('click'); live(); }, h('span', { class: 'n', text: b }), h('span', { class: 'rs' }, rows)) };
    });
    const probe = h('div', { class: 'fb-probe' }, chip.inputs.map((n) => sws[n].b)), beatRow = h('div', { class: 'fb-scope' }, clock, h('span', { class: 'names' }, chip.pins.map((p) => h('span', { text: p }))), scope.map((x) => x.b));
    // the strip of the chosen slice
    const head = h('b', { class: 'fx' }), note = h('span', { class: 'sm' }), same = btn('fb-same', () => { api.sound('wire'); api.set(edit.same(level, api.get(), sel)); }, t('view.toSame'));
    const picker = (cls, label, what) => { const v = h('b'), b = btn('fb-pick ' + cls, () => openPicker(what), h('i', { class: 'dot' }), h('span', { text: label }), v, chevron()); return { b, v, what, label }; };
    const pick = [picker('p0', t('view.first'), { i: 0 }), picker('p1', t('view.second'), { i: 1 })], pins = chip.pins.map((p, i) => picker('q' + i, p, { pin: p }));
    const bits = beats.map((i) => { const v = h('b'); return { v, b: btn('fb-bit', () => { api.sound('toggle'); api.set(edit.flip(level, api.get(), pic, sel, i), { merge: pic + sel + i }); }, h('small', null, h('i', { class: 'c0', text: i >> 1 }), h('i', { class: 'c1', text: i & 1 })), v) }; });
    const ofSlice = h('div', { class: 'bd' }, h('div', { class: 'pk' }, pick.map((x) => x.b)), h('div', { class: 'ct' }, bits.map((x) => x.b))), ofPins = h('div', { class: 'bd pins' }, pins.map((x) => x.b));
    const strip = h('div', { class: 'fb-strip' }, h('div', { class: 'hd' }, head, note, same), ofSlice, ofPins);
    const box = h('div', { class: 'fb fb-slices' }, h('div', { class: 'fb-top' }, tabs.el, state), h('div', { class: 'fb-job' }, job), map, probe, beatRow, strip);
    host.append(box);

    function openPic(p) { if (pic === p) return; pic = p; marks = {}; closePicker(); paint(); anim(map, [{ opacity: 0.35 }, { opacity: 1 }], { duration: 160 }); }
    function tapCol(c) {
      if (c === 0) { api.sound('click'); anim(cols[0].b, [0, -3, 3, -2, 2, 0].map((x) => ({ transform: 'translateX(' + x + 'px)' })), { duration: 260 }); return; }
      sel = c > chip.cells.length ? IO : c - 1; api.sound('click'); closePicker(); paint();
    }
    // ---------------------------------------------------------------- which line a slice listens to
    function openPicker(what) {
      closePicker(); api.sound('click');
      const me = what.pin || chip.cells[sel], cur = what.pin ? L[pic].pins[what.pin] || '' : L[pic].cells[sel].in[what.i], v = values();
      const choose = (src) => { closePicker(); api.sound('wire'); const w = api.get(); api.set(what.pin ? edit.pin(level, w, pic, what.pin, src) : edit.pick(level, w, pic, sel, what.i, src)); paint(); };
      const chips = [''].concat(tracks).map((n) => { const b = btn('fb-src' + (n && v[n] ? ' one' : ''), () => choose(n), n ? h('i', { class: 'lamp' + (v[n] ? ' one' : '') }) : null, n || t('view.none')); if (n === cur) b.setAttribute('aria-current', 'true'); if (n === me) b.disabled = true; return b; });
      pop = h('div', { class: 'fb-over', onclick: (e) => { if (e.target === pop) closePicker(); }, onkeydown: (e) => { if (e.key === 'Escape') { e.stopPropagation(); closePicker(); } } },
        h('div', { class: 'fb-pop', role: 'dialog', 'aria-label': t('view.source', { name: me }) }, h('div', { class: 'tl' }, h('i', { class: 'dot ' + (what.pin ? 'q' + chip.pins.indexOf(what.pin) : 'p' + what.i) }), t('view.source', { name: me + (what.pin ? '' : ' ' + t(what.i ? 'view.second' : 'view.first')) })), h('div', { class: 'gr' }, chips)));
      box.append(pop); const at = pop.querySelector('[aria-current]') || chips[0]; try { at.focus({ preventScroll: true }); } catch (e) { /* no focus, no harm */ }
    }
    function closePicker() { if (pop) { pop.remove(); pop = null; } }
    const values = () => E.probe(level, work, pic, inputs(beat)).values;

    // ---------------------------------------------------------------- the map: tracks, and what each column is joined to
    const X = (c, f) => (c + f) * geo.cw, track = (n) => geo.top + (tracks.indexOf(n) + 0.5) * geo.p;
    function layout() {
      const w = host.clientWidth; if (w < 40 || host.clientHeight < 40) return;
      const wide = w >= WIDE; mark(box, { wide });
      const W = map.clientWidth, H = map.clientHeight; if (geo && geo.W === W && geo.H === H) return;
      const top = wide ? 58 : 40, foot = wide ? 24 : 18; geo = { W, H, wide, top, foot, cw: W / cols.length, p: (H - top - foot) / tracks.length, tr: {}, leads: [] };
      cols.forEach((c, i) => Object.assign(c.b.style, { left: r1(i * geo.cw + 1) + 'px', width: r1(geo.cw - 2) + 'px' }));
      box.style.setProperty('--top', top + 'px'); box.style.setProperty('--foot', foot + 'px');
      const names = s('g', { class: 'names' }), lines = s('g'), spots = s('g', { class: 'spots' }), n0 = wide ? 12 : 5, from = wide ? 58 : 38;
      tracks.forEach((n) => { const y = r1(track(n)), g = s('g', { class: 'track' }, s('path', { d: 'M' + from + ' ' + y + 'H' + (W - 3) }), s('text', { x: n0, y: r1(y + 4.3), text: n })); lines.append(g); geo.tr[n] = g; });
      // a switch at every crossing: the matrix that the owner's brief speaks of
      cols.forEach((_, c) => { if (c) (c > chip.cells.length ? [0.3, 0.7] : [0.24, 0.76]).forEach((f) => tracks.forEach((n) => spots.append(s('circle', { cx: r1(X(c, f)), cy: r1(track(n)), r: wide ? 2 : 1.4 })))); });
      geo.g = s('g'); svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H); svg.replaceChildren(names, lines, spots, geo.g);
    }
    function wire() {
      if (!geo) return; const g = geo.g, P = L[pic]; g.replaceChildren(); geo.leads = [];
      const lead = (c, f, src, cls, own) => {   // own: the slice drives the line
        const x = r1(X(c, f)), y0 = geo.top, r = geo.wide ? 5 : 4, dim = pic === 'night' && c && !L.changed[c > chip.cells.length ? 'IO' : chip.cells[c - 1]];
        const e = src ? s('g', { class: 'lead ' + cls + (dim ? ' dim' : '') }, s('path', { d: 'M' + x + ' ' + y0 + 'V' + r1(track(src)) }), own ? s('rect', { x: x - r, y: r1(track(src) - r), width: 2 * r, height: 2 * r, rx: 1.5 }) : s('circle', { cx: x, cy: r1(track(src)), r }))
          : s('g', { class: 'lead open ' + cls }, s('path', { d: 'M' + x + ' ' + y0 + 'v5' }), s('circle', { cx: x, cy: y0 + 8, r: 2.6 }));
        g.append(e); if (src) geo.leads.push({ e, src });
      };
      chip.beat.forEach((n, i) => lead(0, i ? 0.9 : 0.78, n, 'own', true));
      P.cells.forEach((x, k) => { lead(k + 1, 0.5, x.name, 'own', true); lead(k + 1, 0.24, x.in[0], 'p0'); lead(k + 1, 0.76, x.in[1], 'p1'); });
      chip.pins.forEach((p, i) => lead(cols.length - 1, i ? 0.7 : 0.3, P.pins[p], 'q' + i));
    }
    /** Everything that follows the beat. */
    function live() {
      const p = E.probe(level, work, pic, inputs(beat)), v = p.values, loop = L[pic].loops, lost = loop.length > 0;
      tracks.forEach((n) => { if (geo && geo.tr[n]) mark(geo.tr[n], { one: v[n], no: loop.includes(n) }); });
      if (geo) geo.leads.forEach((x) => mark(x.e, { one: v[x.src], no: loop.includes(x.src) }));
      ticks.forEach((e, i) => mark(e, { one: v[chip.beat[i]] })); chip.cells.forEach((n, k) => mark(cols[k + 1].lamp, { one: v[n], no: loop.includes(n) }));
      chip.pins.forEach((n, i) => { const e = pinLamps[n]; e.className = 'lamp q' + i; mark(e, { one: p.pins[n] && !lost, no: marks.pin === n && marks.beat === beat || lost }); });
      const cell = sel === IO ? null : L[pic].cells[sel], at = cell ? (v[cell.in[0]] ? 2 : 0) + (v[cell.in[1]] ? 1 : 0) : -1;
      bits.forEach((x, i) => mark(x.b, { here: i === at }));
      scope.forEach((x, b) => { mark(x.b, { here: b === beat }); x.b.setAttribute('aria-pressed', b === beat && !going ? 'true' : 'false'); });
      mark(clock, { going });
    }
    function paint() {
      const P = L[pic], night = pic === 'night', loop = P.loops;
      tabs.show(pic); mark(box, { night }); job.textContent = t('view.job.' + (chip.job ? chip.job + '.' : '') + pic).replace(/ = /g, '\u00a0=\u00a0');
      state.replaceChildren(h('span', { class: marks.wipe ? 'on' : L.tooLong ? 'bad' : L.slices ? 'on' : '', text: marks.wipe ? t('view.reloading', { name: marks.wipe }) : t(L.tooLong ? 'view.rewriteLate' : 'view.rewrite', { n: L.slices, time: L.time ? L.time.toFixed(1) : 0 }) }),
        h('span', { text: t('view.patch', { n: L.patch }) + ' · ' + t('view.bits', { n: L.bits }) }));
      cols.forEach((c, i) => {
        const k = i - 1, io = i === cols.length - 1, name = io ? 'IO' : chip.cells[k], diff = i > 0 && !!L.changed[name], late = i > 0 && marks.late === name;
        mark(c.b, { chosen: i > 0 && sel === (io ? IO : k), diff: diff && night, dim: night && i > 0 && !diff, no: loop.includes(name) || late, ok: !!marks.ok });
        c.b.setAttribute('aria-pressed', i > 0 && sel === (io ? IO : k) ? 'true' : 'false');
        c.ft.textContent = !night || !i ? '' : diff ? t('sheet.seconds', { n: chip.slice }) : t('text.same');
        if (i && !io) { const x = P.cells[k]; c.sub.textContent = t('gate.' + x.gate); c.b.setAttribute('aria-label', t('view.sliceAria', { name, formula: x.formula })); }
        else c.b.setAttribute('aria-label', io ? t('slice.io') + '：' + chip.pins.map((p) => p + ' = ' + (P.pins[p] || t('view.none'))).join(t('sep')) : t('view.counter') + ' ' + t('view.counterSub'));
      });
      chip.inputs.forEach((n) => { sws[n].v.textContent = sw[n]; const say = t('say.' + n + '.' + sw[n]); sws[n].say.textContent = say.indexOf(n) === 0 ? '' : say; sws[n].b.setAttribute('aria-pressed', sw[n] ? 'true' : 'false'); });
      scope.forEach((x, b) => {
        const p = E.probe(level, work, pic, inputs(b)), said = [t('view.beat') + ' ' + b];
        chip.pins.forEach((n, i) => { const e = x.pins[n], bad = loop.length > 0 || p.pins[n] !== wish(n, b); e.lamp.className = 'lamp q' + i; mark(e.lamp, { one: p.pins[n] && !loop.length, no: bad }); e.x.hidden = !bad; said.push(n + ' = ' + (loop.length ? '?' : p.pins[n]) + (bad ? ' ×' : '')); });
        x.b.setAttribute('aria-label', said.join('，'));
      });
      // the strip
      const io = sel === IO, name = io ? 'IO' : chip.cells[sel], own = night && !!L.changed[name];
      head.replaceChildren(...(io ? [t('slice.io')] : [h('span', { class: 'k', text: name + ' = ' }), P.cells[sel].formula]));
      note.textContent = night && !own ? t('view.same') : ''; note.hidden = !night || own; same.hidden = !own;
      ofSlice.hidden = io; ofPins.hidden = !io; mark(strip, { diff: own });
      if (io) pins.forEach((x) => { x.v.textContent = P.pins[x.what.pin] || t('view.none'); mark(x.b, { diff: own && L.changed.IO.includes(x.what.pin) }); x.b.setAttribute('aria-label', t('view.source', { name: x.what.pin }) + '：' + x.v.textContent); });
      else {
        const x = P.cells[sel], d = (night && L.changed[name]) || [];
        pick.forEach((e, i) => { e.v.textContent = x.in[i] || t('view.none'); mark(e.b, { diff: d.includes('in' + i), none: !x.in[i] }); e.b.setAttribute('aria-label', t('view.pickAria', { name, side: e.label, source: e.v.textContent })); });
        bits.forEach((e, i) => { const v = +x.t[i]; e.v.textContent = v; mark(e.b, { one: v, diff: d.includes('t' + i) }); e.b.setAttribute('aria-pressed', v ? 'true' : 'false'); e.b.setAttribute('aria-label', t('view.bitAria', { name, at: (i >> 1) + '' + (i & 1), v })); });
      }
      wire(); live();
    }

    const timer = setInterval(() => { if (going && !run && host.offsetParent) { beat = (beat + 1) % 4; live(); } }, 400);
    const again = () => { layout(); paint(); }, off = watch(map, again);
    again();
    return {
      update(w) { run = null; marks = {}; closePicker(); work = E.sane(level, w); L = E.look(level, work); layout(); paint(); },
      async play(result, ms) {
        const tok = run = {}, rows = result.rows, last = result.at == null ? rows.length - 1 : result.at, list = [], LOAD = 0.3, one = (1 - LOAD) / (rows.length - 1); let at = 0;
        closePicker(); marks = {}; going = false;
        const show = (r, b) => { if (pic !== r.pic) pic = r.pic; Object.assign(sw, r.in); beat = b; };
        rows.slice(0, last + 1).forEach((r, i) => {
          if (r.load) {
            // the reload: the slices that differ are wiped one after the other, the counter goes on counting
            const names = r.changed.slice(0, r.ok ? 9 : Math.floor(r.limit / chip.slice) + 1), step = LOAD / Math.max(3, names.length);
            list.push([at, () => { pic = 'night'; }]);
            names.forEach((n, j) => {
              const c = cols[n === 'IO' ? cols.length - 1 : chip.cells.indexOf(n) + 1], late = !r.ok && j === names.length - 1;
              list.push([at + j * step, () => { marks = { wipe: n === 'IO' ? t('slice.io') : n }; if (late) marks.late = n; beat = (beat + 1) % 4; anim(c.wipe, [{ transform: 'scaleY(0)', opacity: 1 }, { transform: late ? 'scaleY(.4)' : 'none', opacity: 1, offset: 0.7 }, { transform: late ? 'scaleY(.4)' : 'none', opacity: 0 }], { duration: Math.max(60, step * ms * 1.3) }); }]);
              list.push([at + (j + 0.5) * step, () => { beat = (beat + 1) % 4; }]);
            });
            at += LOAD; if (i === last && !r.ok) list.push([at, () => { marks = { late: marks.late }; }]);
            return;
          }
          beats.forEach((b) => { if (r.ok || !r.why || r.why.loop || b <= r.why.beat) list.push([at + one * b / 4, () => { marks = {}; show(r, b); }]); });
          at += one;
          if (!r.ok) list.push([at, () => { if (r.why && !r.why.loop) { chip.inputs.forEach((n) => { sw[n] = r.why.inputs[n]; }); beat = r.why.beat; marks = { pin: r.why.pin, beat: r.why.beat }; } }]);
        });
        if (result.at == null) list.push([1, () => { marks = { ok: 1 }; }]);
        if (await reel(list, ms, () => run === tok, paint, () => api.sound('tick-soft'))) { run = null; if (result.at == null) going = !calm(); }
      },
      target(name) {
        const [k, a] = String(name).split(':');
        if (k === 'slice') return cols[+a + 1] ? cols[+a + 1].b : null;
        if (k === 'counter') return cols[0].b;
        if (k === 'pins') {
          if (pic !== 'night') return tabs.by.night;
          if (sel !== IO) return cols[cols.length - 1].b.querySelector('.hd');
          return pop ? pop.querySelector('.fb-pop') : pins[0].b;
        }
        if (k === 'pic') return tabs.by[a] || null;
        return { meter: state, strip, probe }[k] || null;
      },
      resize: again,
      destroy() { run = null; clearInterval(timer); off(); closePicker(); },
      _state: () => ({ pic, sel, beat, going, sw: Object.assign({}, sw) }),   // for tests/e2e-fpga.js
    };
  }

  function slicesSheet(host, level, api) {
    const t = (k, v) => api.t('fpga.' + k, v), lamps = (bits, q, want) => h('span', { class: 'fb-four' }, String(bits).split('').map((b, i) => h('i', { class: 'lamp ' + q + (b === '1' ? ' one' : '') + (want && b !== want[i] ? ' no' : ''), text: b === '?' ? '?' : '' })));
    return {
      update(w, res) {
        const name = (x) => Object.keys(x.in).map((n) => t('say.' + n + '.' + x.in[n])).join(t('sep'));
        host.replaceChildren(h('div', { class: 'fb-sheet' }, h('div', { class: 'sec-h' }, pad(), t('sheet.slices')), h('div', { class: 'tt-wrap' }, h('table', { class: 'tt fb-tests' },
          h('thead', null, h('tr', null, th('', ''), th('exp sep', t('sheet.want')), th('act', t('sheet.got')))),
          h('tbody', null, level.tests.map((x, i) => {
            const r = res && (res.at == null || i <= res.at) ? res.rows[i] : null, cls = r ? (r.ok ? 'pass' : 'fail') : null;
            if (x.load) return h('tr', { class: ['load', cls].filter(Boolean).join(' ') }, td('w', t('sheet.load')), td('sep', '≤ ' + t('sheet.seconds', { n: level.chip.limit })), td('act', r ? t('sheet.seconds', { n: r.time.toFixed(1) }) : ''));
            const pin = level.chip.pins.find((p) => x.out[p] != null), q = 'q' + level.chip.pins.indexOf(pin);
            return h('tr', { class: cls }, h('td', { class: 'w' }, h('span', { class: 'pic ' + x.pic, text: t('pic.' + x.pic) }), name(x)), h('td', { class: 'sep' }, h('small', { text: pin }), lamps(x.out[pin], q)), h('td', { class: 'act' }, r ? lamps(r.got, q, x.out[pin]) : ''));
          }))))));
        showRow(host);
      },
    };
  }

  const type = (level) => (level.chip && level.chip.type === 'slices' ? 'slices' : 'table');
  Stage.view('fabric', {
    mount: (host, level, api) => (type(level) === 'slices' ? slicesView : tableView)(host, level, api),
    sheet: (host, level, api) => (type(level) === 'slices' ? slicesSheet : tableSheet)(host, level, api),
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
