/* SPICE — a working sketch of src/stages/kernel-view.js (docs/DESIGN-v22-mod.md §2.4): paints look(…).items, passes the taps on, plays the
 * moments of a run. The builder takes it as the start; the looks (tools/design-v22/view-sketch.css) are only good enough to try the levels. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof document === 'undefined' || !SPICE.Stage) return;
  const NS = 'http://www.w3.org/2000/svg', INK = { '#': '--k-on', k: '--k-kernel', o: '--k-want', x: '--k-wrong', '.': '--k-off', '-': '--k-off2' };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  let live = null;                                        // the stage on the screen: the sheet beside it shows moments on it

  SPICE.Stage.view('kernel', {
    mount(host, level, api) {
      const E = SPICE.Stage.engine('kernel'), wires = document.createElementNS(NS, 'svg'), els = new Map();
      let ui = E.ui0(level), work = E.empty(level), run = 0;
      const page = el('div', 'k-page'); wires.setAttribute('class', 'k-wires'); host.classList.add('m-' + level.machine); host.append(page); page.append(wires);

      function dots(c, i) {
        const q = window.devicePixelRatio || 1, g = c.getContext('2d'), css = getComputedStyle(host); c.width = i.w * q; c.height = i.h * q; g.scale(q, q);
        const ink = {}; for (const k in INK) ink[k] = css.getPropertyValue(INK[k]);
        for (let y = 0; y < i.rows; y++) for (let x = 0; x < i.cols; x++) { g.fillStyle = ink[i.d[y * i.cols + x]]; g.fillRect(x * i.p, y * i.p, i.p - 1, i.p - 1); }
      }
      function paint() {
        const s = api.size(); if (!s.w || !s.h) return; ui.w = s.w; ui.h = s.h;
        const r = E.look(level, work, ui), items = r.items, seen = new Set(), count = {}; page.style.height = r.h + 'px'; wires.replaceChildren(); wires.setAttribute('width', s.w); wires.setAttribute('height', r.h);
        items.forEach((i, z) => {
          if (i.k === 'line') { const l = document.createElementNS(NS, 'line'); ['x1', 'y1', 'x2', 'y2'].forEach((a) => l.setAttribute(a, i[a])); l.setAttribute('class', i.c); wires.append(l); return; }
          const key = i.id || i.k + (count[i.k] = (count[i.k] || 0) + 1); seen.add(key);
          let e = els.get(key); if (!e) { e = i.k === 'bits' ? el('canvas') : el(i.id ? 'button' : 'div'); if (i.id) { e.dataset.id = i.id; if (i.k === 'box') e.type = 'button'; } els.set(key, e); page.append(e); }
          e.className = 'k-' + i.k + ' ' + i.c + (i.id && i.k === 'box' ? ' tap' : ''); Object.assign(e.style, { left: i.x + 'px', top: i.y + 'px', width: i.w + 'px', height: i.h + 'px', zIndex: i.k === 'mark' ? 900 : z + 1, fontSize: i.f ? i.f + 'px' : '' });
          if (i.k === 'bits') { dots(e, i); return; }
          e.replaceChildren(); if (i.n != null) e.append(el('sup', '', i.n)); if (i.t !== '') e.append(el('b', '', i.t)); if (i.s) e.append(el('small', '', i.s));
          if (i.id) { e.setAttribute('aria-pressed', /\bon\b/.test(i.c)); e.setAttribute('aria-disabled', /\boff\b/.test(i.c)); if (i.tip) e.setAttribute('aria-label', i.tip); }
        });
        els.forEach((e, key) => { if (!seen.has(key)) { e.remove(); els.delete(key); } });
      }
      function tap(id) {
        run++; const q = E.tap(level, work, ui, id); Object.assign(ui, q.ui);
        if (q.work) { api.sound(/^(add|room)/.test(id) ? 'place' : /^del/.test(id) ? 'delete' : 'toggle'); api.set(q.work, { merge: q.merge }); } else api.sound('click'); paint();
      }
      host.addEventListener('click', (ev) => {
        const e = ev.target.closest('[data-id]'); if (!e || e.getAttribute('aria-disabled') === 'true') return;
        if (e.tagName !== 'CANVAS') return tap(e.dataset.id);
        const r = e.getBoundingClientRect(); tap('px:' + Math.min(15, Math.floor((ev.clientX - r.left) / r.width * 16)) + ':' + Math.min(level.want.length - 1, Math.floor((ev.clientY - r.top) / r.height * level.want.length)));
      });
      live = {
        update(w) { if (JSON.stringify(w) !== JSON.stringify(work)) { run++; ui.old = ui.result || ui.old; ui.result = ui.frame = null; } work = w; paint(); },
        play(result, ms) {
          const my = ++run, F = result.frames, still = matchMedia('(prefers-reduced-motion: reduce)').matches; ui.result = result;
          const end = () => { Object.assign(ui, E.ended(level, work, result)); paint(); };
          if (!ms || still || !F.length) { end(); return Promise.resolve(); }
          return new Promise((done) => { let i = 0; (function step() { if (my !== run) return done(); if (i === F.length) { end(); return done(); } ui.frame = F[i++]; paint(); setTimeout(step, Math.min(110, ms / F.length)); })(); });
        },
        show(frame) { if (ui.result) { run++; ui.frame = frame; paint(); } },
        target: (name) => els.get(name) || null, resize: paint, destroy() { run++; live = null; },
      };
      return live;
    },
    sheet(host, level) {
      const E = SPICE.Stage.engine('kernel');
      return { update(work, result) {
        const s = E.sheet(level, work, result), t = el('table', 'k-table'), tr = (cells, tag) => { const r = el('tr'); cells.forEach((c) => r.append(el(tag, '', c))); return r; };
        t.append(tr(s.head, 'th')); s.rows.forEach((x) => { const r = tr(x.cells, 'td'); if (x.ok != null) r.className = x.ok ? 'good' : 'bad'; if (result && x.frame) r.onclick = () => live && live.show(x.frame); t.append(r); });
        host.replaceChildren(t);
      } };
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
