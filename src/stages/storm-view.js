/* SPICE — stages/storm-view.js: a table against the time, on the screen (tier 10 「FPGA」, fpga-3 and fpga-4; docs/DESIGN-v20-fpga.md
 * §3, docs/CONTRACT.md §15). Page only. What is drawn comes from storm-engine.js (look); every tap is one of its edit functions, handed to
 * api.set(). Time runs down, a row is a beat.
 *
 *   'gates'    (fpga-3) at the left the lightning as bars, one per nanosecond; four columns, one per gate: the cells of its table, and beside
 *              them the window in which it really conducts, with the energy that it takes; the heads are the delay buttons and the capacitors
 *   'boards'   (fpga-4) at the left what comes in a beat and what waits in the buffer; six columns, one per battery; a tap puts a pulse as
 *              wide as the brush
 *
 * What only the eye needs stays here and never goes into `work`: the stroke that is shown, the width of the brush. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (typeof document === 'undefined' || !SPICE.Stage || !SPICE.Stage.view) return;
  const Stage = SPICE.Stage, NS = 'http://www.w3.org/2000/svg', WIDE = 620;

  // ================================================================== small helpers (the same as in fabric-view.js)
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
  const mark = (e, on) => Object.keys(on).forEach((k) => e.classList.toggle(k, !!on[k]));
  const anim = (e, frames, opts) => { if (!calm() && e.animate) e.animate(frames, opts); };
  async function reel(list, ms, alive, paint, sound) {
    const t0 = performance.now(), at = () => performance.now() - t0; let heard = -99;
    for (let i = 0; i < list.length;) {
      const due = list[i][0] * ms;
      if (ms > 0 && due > at() + 3) { paint(); if (at() - heard > 70) { heard = at(); sound(); } await wait(due - at()); if (!alive()) return false; continue; }
      list[i][1](); i++;
    }
    paint(); return true;
  }
  const pad = () => h('span', { class: 'pad' }), td = (cls, text) => h('td', { class: cls || null, text }), th = (cls, text) => h('th', { class: cls || null, text });
  function watch(e, again) {
    if (typeof ResizeObserver === 'undefined') return () => {};
    const ro = new ResizeObserver(() => again()); ro.observe(e); return () => ro.disconnect();
  }
  /** The row a run stopped at is brought into view, as in the 真值表 of the other levels. */
  function showRow(host) { const tr = host.querySelector('tr.fail'); if (tr && tr.offsetParent) tr.scrollIntoView({ block: 'nearest' }); }

  // ================================================================== gates over a stroke (fpga-3)
  function gatesView(host, level, api) {
    const E = Stage.engine('storm'), edit = E.edit(level), st = level.storm, tests = level.tests, t = (k, v) => api.t('fpga.' + k, v);
    const TAIL = 3, SPAN = st.beats * st.ns + TAIL, MAX = Math.max(...tests.map((x) => Math.max(...x.wave)));
    let work = E.empty(level), L = E.look(level, work), geo = null, run = null, dots = [], cur = Math.max(0, tests.findIndex((x) => x.name === 'near'));

    const step = (d, k) => { const b = btn('st-step', () => { if (run) return; cur = (cur + d + tests.length) % tests.length; api.sound('click'); paint(); }, s('svg', { viewBox: '0 0 16 16', 'aria-hidden': 'true' }, s('path', { d: d < 0 ? 'M10 3 5 8l5 5' : 'M6 3l5 5-5 5' }))); b.setAttribute('aria-label', t(k)); return b; };
    const name = h('b'), sub = h('small'), lights = tests.map(() => h('i')), state = h('div', { class: 'st-state', role: 'status' });
    const stepper = h('div', { class: 'st-stepper' }, step(-1, 'view.prevStrike'), h('div', { class: 'now' }, h('span', { class: 'nm' }, name, sub), h('span', { class: 'dots', 'aria-hidden': 'true' }, lights)), step(1, 'view.nextStrike'));
    const svg = s('svg', { class: 'st-svg', 'aria-hidden': 'true' });
    const heads = st.pins.map((p, k) => {
      const d = h('span', { class: 'dl' }), v = h('span', { class: 'cap' }), fill = h('span', { class: 'fill' });
      return { d, v, fill, b: btn('st-head g' + k, () => { const was = work.pins[k].delay; api.sound('toggle'); api.set(edit.delay(level, api.get(), k, was + 1), { merge: 'delay' + k }); slide(k, was - work.pins[k].delay); }, fill, h('span', { class: 'id' }, h('b', { text: p.id }), p.line ? h('small', { text: t('view.line', { n: p.line }) }) : null), d, v) };
    });
    const cells = st.pins.map((p, k) => Array.from({ length: st.beats }, (_, b) => { const x = h('span', { class: 'bx' }); return { x, b: btn('st-cell g' + k + (b % 2 ? ' odd' : ''), () => { api.sound('toggle'); api.set(edit.toggle(level, api.get(), k, b), { merge: 'g' + k + b }); }, x) }; }));
    const board = h('div', { class: 'st-board' }, heads.map((x) => x.b), cells.map((c) => c.map((x) => x.b)), svg);
    const box = h('div', { class: 'st-panel st-gates' }, h('div', { class: 'st-top' }, stepper, state), board, h('p', { class: 'st-rules', text: t('view.rules.gates') }));
    host.append(box);

    function layout() {
      const w = host.clientWidth; if (w < 40 || host.clientHeight < 40) return;
      const wide = w >= WIDE; mark(box, { wide });
      const W = board.clientWidth, H = board.clientHeight; if (geo && geo.W === W && geo.H === H) return;
      const left = wide ? 190 : 88, lab = wide ? 62 : 41, head = wide ? 86 : 62, n = (H - head) / SPAN, cw = (W - left) / st.pins.length;
      geo = { W, H, wide, left, lab, head, n, cw, u: (left - lab - (wide ? 30 : 4)) / MAX, X: (k) => left + k * cw, Y: (ns) => head + ns * n, win: wide ? 58 : 32 };
      heads.forEach((x, k) => Object.assign(x.b.style, { left: r1(geo.X(k) + 1.5) + 'px', width: r1(cw - 3) + 'px', top: '0px', height: (head - 5) + 'px' }));
      cells.forEach((c, k) => c.forEach((x, b) => Object.assign(x.b.style, { left: r1(geo.X(k) + 1.5) + 'px', width: r1(cw - 3) + 'px', top: r1(geo.Y(b * st.ns) + 1) + 'px', height: r1(st.ns * n - 2) + 'px' })));
      geo.back = s('g'); geo.front = s('g'); geo.cols = st.pins.map((_, k) => s('g', { class: 'col g' + k }));
      // the scale of the nanoseconds and the beats, and all ten strokes as shadows
      const back = [];
      for (let b = 0; b <= st.beats; b++) { const y = r1(geo.Y(b * st.ns)); back.push(s('path', { class: 'rule', d: 'M0 ' + y + 'H' + W }), s('text', { class: 'ns', x: 2, y: r1(y + 13), text: b * st.ns + ' ' + t('view.ns') })); if (b < st.beats) back.push(s('text', { class: 'beat', x: 2, y: r1(y + st.ns * n / 2 + (n > 13 ? 9 : 11)), text: t('view.beatNo', { n: b }) })); }
      tests.forEach((x) => x.wave.forEach((e, i) => back.push(s('rect', { class: 'ghost', x: lab, y: r1(geo.Y(x.at + i) + 0.5), width: r1(e * geo.u), height: r1(n - 1) }))));
      geo.back.replaceChildren(...back);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.replaceChildren(s('defs', null, st.pins.map((_, k) => s('pattern', { id: 'st-hatch' + k, width: 5, height: 5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, s('rect', { width: 2, height: 5, class: 'ht g' + k })))), geo.back, ...geo.cols, geo.front);
    }
    /** The windows of a column glide to where the new delay puts them. */
    function slide(k, by) { if (geo) anim(geo.cols[k], [{ transform: 'translateY(' + r1(by * geo.n) + 'px)' }, { transform: 'none' }], { duration: 130, easing: 'ease-out' }); }

    function paint() {
      const x = L.strokes[cur], fail = x.fail, G = geo;
      name.textContent = t('view.strike', { no: cur + 1, name: t('stroke.' + x.name) }); sub.textContent = t('view.arriveAt', { n: x.at });
      lights.forEach((e, i) => { e.className = (i === cur ? 'cur ' : '') + (dots[i] || ''); });
      state.replaceChildren(h('span', { text: t('view.delays', { n: L.delays }) }), h('span', { class: L.peak > st.cap ? 'bad' : '', text: t('view.fullest', { n: r1(L.peak) }) }));
      heads.forEach((e, k) => {
        const load = r1(x.load[k]), p = L.pins[k]; e.d.textContent = t('view.setDelay', { n: p.delay }); e.v.textContent = t('view.cap', { n: load, cap: st.cap }); e.fill.style.transform = 'scaleY(' + Math.min(1, load / st.cap) + ')';
        mark(e.b, { late: p.delay > 0, no: load > st.cap, ok: dots[cur] === 'ok' && load > 0 }); e.b.setAttribute('aria-label', t('view.setDelayAria', { pin: p.id, n: p.delay }));
      });
      cells.forEach((c, k) => c.forEach((e, b) => { const on = work.pins[k].on[b] === '1'; e.x.textContent = on ? '1' : '0'; mark(e.b, { one: on }); e.b.setAttribute('aria-pressed', on ? 'true' : 'false'); e.b.setAttribute('aria-label', t('view.gateAria', { pin: st.pins[k].id, beat: b })); }));
      if (!G) return;
      // the windows: told to be open (outline), really open (ground), and in them the energy that the gate takes
      L.pins.forEach((p, k) => {
        const g = G.cols[k], x0 = G.X(k) + G.win, w = G.cw - G.win - (G.wide ? 14 : 5), kids = [];
        work.pins[k].on.split('').forEach((on, b) => { if (on === '1') { const y = G.Y(b * st.ns + st.ns / 2), z = G.Y(b * st.ns + p.shift + 0.5); kids.push(s('path', { class: 'join', d: 'M' + r1(G.X(k) + G.win - (G.wide ? 20 : 5)) + ' ' + r1(y) + 'L' + r1(x0) + ' ' + r1(z) })); } });
        p.windows.forEach((q) => {
          kids.push(s('rect', { class: 'open', x: r1(x0), y: r1(G.Y(q.from + st.lag)), width: r1(w), height: r1((q.to - q.from - st.lag) * G.n) }), s('rect', { x: r1(x0), y: r1(G.Y(q.from)), width: r1(w), height: r1(st.lag * G.n), fill: 'url(#st-hatch' + k + ')' }),
            s('rect', { class: 'told', x: r1(x0), y: r1(G.Y(q.from)), width: r1(w), height: r1((q.to - q.from) * G.n), rx: 3 }));
        });
        x.take.forEach((r, ns) => { if (r[k] > 0) kids.push(s('rect', { class: 'got', x: r1(x0 + 2), y: r1(G.Y(ns) + 1), width: r1(Math.max(3, (w - 4) * r[k] / MAX)), height: r1(G.n - 2), rx: 1 })); });
        g.replaceChildren(...kids);
      });
      // the chosen stroke; what a gate takes has the colour of its column
      const front = [];
      x.wave.forEach((e, i) => {
        const ns = x.at + i, y = G.Y(ns), takes = (x.take[ns] || []).map((v, k) => [v, k]).filter((q) => q[0] > 0); let xx = G.lab;
        if (!takes.length) front.push(s('rect', { class: 'zap', x: xx, y: r1(y + 0.7), width: r1(e * G.u), height: r1(G.n - 1.4), rx: 1 }));
        takes.forEach(([v, k]) => { const w = v * G.u; front.push(s('rect', { class: 'zap g' + k, x: r1(xx), y: r1(y + 0.7), width: r1(w), height: r1(G.n - 1.4), rx: 1 })); xx += w; });
        takes.forEach(([, k]) => front.push(s('path', { class: 'beam g' + k, d: 'M' + r1(G.lab + e * G.u + 1) + ' ' + r1(y + G.n / 2) + 'H' + r1(G.X(k) + G.win) })));
        if (G.wide) front.push(s('text', { class: 'num', x: r1(G.lab + e * G.u + 6), y: r1(y + G.n / 2 + 4.5), text: e }));
      });
      if (fail && fail.t < SPAN) {
        const y = G.Y(fail.t), word = t('view.mark.' + fail.kind), w = word.length * 12 + 12, k = fail.pins.length ? fail.pins[0] : st.pins.length - 1, x1 = Math.min(G.W - w - 2, G.X(k) + G.cw - w - 2), y1 = Math.max(G.head + 1, Math.min(G.H - 20, y + G.n / 2 - 9.5));
        front.push(s('rect', { class: 'fault', x: 0.5, y: r1(y), width: G.W - 1, height: r1(G.n) }), s('rect', { class: 'flag', x: r1(x1), y: r1(y1), width: w, height: 19, rx: 4 }), s('text', { class: 'flagt', x: r1(x1 + w / 2), y: r1(y1 + 14), text: word }));
      }
      G.front.replaceChildren(...front);
    }

    const again = () => { layout(); paint(); }, off = watch(board, again);
    again();
    return {
      update(w) { run = null; dots = []; work = E.sane(level, w); L = E.look(level, work); layout(); paint(); },
      async play(result, ms) {
        const tok = run = {}, rows = result.rows, last = result.at == null ? rows.length - 1 : result.at; dots = [];
        const list = rows.slice(0, last + 1).map((r, i) => [i / rows.length, () => { cur = i; dots[i] = r.ok ? 'ok' : 'no'; if (ms > 0 && geo) anim(geo.front, [{ clipPath: 'inset(0 0 100% 0)' }, { clipPath: 'inset(0 0 0 0)' }], { duration: Math.max(60, ms / rows.length * 0.8) }); }]);
        list.push([(last + 1) / rows.length, () => {}]);
        if (await reel(list, ms, () => run === tok, paint, () => api.sound('tick-soft'))) {
          run = null;
          const mark = !result.passed && svg.querySelector('.fault');
          if (mark) box.scrollTop += mark.getBoundingClientRect().top - box.getBoundingClientRect().top - box.clientHeight / 2;
        }
      },
      target(what) {
        const [k, a, b] = String(what).split(':');
        if (k === 'cell') return cells[+a] && cells[+a][+b] ? cells[+a][+b].b : null;
        if (k === 'delay' || k === 'bar' && !geo) return heads[+a] ? heads[+a].b : null;
        if (k === 'strokes') return stepper;
        if (!geo || k !== 'bar' && k !== 'gutter') return null;
        const r = board.getBoundingClientRect();
        if (k === 'gutter') return { x: r.left, y: r.top + geo.head, w: geo.left, h: geo.H - geo.head };
        const q = L.pins[+a].windows[0]; if (!q) return cells[+a][2].b;
        return { x: r.left + geo.X(+a) + geo.win, y: r.top + geo.Y(q.from), w: geo.cw - geo.win, h: (q.to - q.from) * geo.n };
      },
      resize: again,
      destroy() { run = null; off(); },
    };
  }

  function gatesSheet(host, level, api) {
    const t = (k, v) => api.t('fpga.' + k, v);
    return { update(w, res) {
      host.replaceChildren(h('div', { class: 'st-sheet' }, h('div', { class: 'sec-h' }, pad(), t('sheet.gates')), h('div', { class: 'tt-wrap' }, h('table', { class: 'tt' },
        h('thead', null, h('tr', null, th('', t('sheet.no')), th('w', t('sheet.stroke')), th('exp sep', t('sheet.arrive')), th('act sep', t('sheet.peak')), th('', ''))),
        h('tbody', null, level.tests.map((x, i) => { const r = res && (res.at == null || i <= res.at) ? res.rows[i] : null; return h('tr', { class: r ? (r.ok ? 'pass' : 'fail') : null }, td('', i + 1), td('w', t('stroke.' + x.name)), td('sep', x.at + ' ns'), td('act sep', r ? r1(r.peak) + ' / ' + level.storm.cap : ''), td('mark', r ? (r.ok ? '✓' : '×') : '')); })))),
        h('p', { class: 'rules', text: t('view.rules.gates') })));
      showRow(host);
    } };
  }

  // ================================================================== boards, batteries, buffer (fpga-4)
  function boardsView(host, level, api) {
    const E = Stage.engine('storm'), edit = E.edit(level), st = level.storm, n = st.beats, MAX = Math.max(...level.tests.map((x) => x.come)), t = (k, v) => api.t('fpga.' + k, v);
    const order = st.boards.flatMap((b) => b.cells.map((id) => st.cells.findIndex((c) => c.id === id)));   // the columns, board by board
    let work = E.empty(level), L = E.look(level, work), brush = st.wide, run = null, now = null;             // now: { beat, cells, bad } of a run

    const boards = st.boards.map((b) => h('div', { class: 'st-brd' }, h('span', { text: t('board.' + b.id) })));
    const heads = order.map((k) => {
      const c = st.cells[k], need = h('span', { class: 'need' }), bar = Array.from({ length: c.size }, () => h('i'));
      return { need, bar, e: h('div', { class: 'st-bat', title: t('cell.' + c.id) }, h('span', { class: 'nm', text: t('cell.short.' + c.id) }), h('span', { class: 'gauge' }, bar), need) };
    });
    const rows = level.tests.map((x, b) => {
      const buf = Array.from({ length: st.cap }, () => h('i')), left = h('b'), e = h('div', { class: 'st-gut' }, h('span', { class: 'no', text: b }),
        h('span', { class: 'come' }, h('i', { style: 'width:' + r1(x.come / MAX * 100) + '%' }), h('b', { text: x.come })), h('span', { class: 'buf' }, h('span', null, buf), left));
      return { e, buf, left, cells: order.map((k, j) => { const p = h('i', { class: 'pulse' }), v = h('b'), w = h('small'), gap = h('span', { class: 'gap', text: t('view.gap') }); return { p, v, w, gap, b: btn('st-put' + (j % 2 ? ' second' : ' first') + (b % 2 ? ' odd' : ''), () => { api.sound('toggle'); api.set(edit.put(level, api.get(), k, b, brush), { merge: 'p' + k + b }); }, p, v, w, j % 2 ? null : gap) }; }) };
    });
    const corner = h('div', { class: 'st-corner' }, h('span', { class: 'a', text: t('view.come') }), h('span', { class: 'b', text: t('view.buffer') }));
    const grid = h('div', { class: 'st-grid', style: '--rows:' + n }, corner, boards, heads.map((x) => x.e), rows.map((r) => [r.e, r.cells.map((c) => c.b)]));
    const brushes = Array.from({ length: st.wide }, (_, i) => { const b = btn('st-w', () => pick(i + 1), h('i', { class: 'pulse', style: 'width:' + (i + 1) / st.wide * 100 + '%' }), h('b', { text: i + 1 })); b.setAttribute('aria-label', t('view.brushAria', { n: i + 1 })); return b; });
    const clicks = h('span'), peak = h('span'), state = h('div', { class: 'st-state', role: 'status' }, clicks, peak), brushEl = h('div', { class: 'st-widths', role: 'group', 'aria-label': t('view.brush') }, h('span', { class: 'lb', text: t('view.brush') }), brushes);
    const box = h('div', { class: 'st-panel st-boards' }, grid, h('div', { class: 'st-brush' }, brushEl, state), h('p', { class: 'st-rules', text: t('view.rules.boards') }));
    host.append(box);
    function pick(w) { brush = w; api.sound('click'); paint(); }
    const onKey = (e) => { const w = +e.key; if (w >= 1 && w <= st.wide && !e.ctrlKey && !e.metaKey && !e.altKey && host.offsetParent && !/^(INPUT|TEXTAREA|SELECT)$/.test((e.target && e.target.tagName) || '')) pick(w); };
    document.addEventListener('keydown', onKey);

    const layout = () => { const w = host.clientWidth; if (w >= 40) mark(box, { wide: w >= WIDE }); };
    function paint() {
      const upto = now && now.beat != null ? now.beat : n - 1, level_ = now && now.beat != null ? L.beats[upto].level : L.cells.map((c) => c.level);
      heads.forEach((x, j) => {
        const k = order[j], c = L.cells[k], v = level_[k], over = v > c.size, full = v === c.size, m = now && now.cells ? now.cells[k] : '';
        x.bar.forEach((i, q) => { i.className = (q < v ? 'on' : '') + (q < c.has ? ' had' : ''); });
        x.need.textContent = over ? t('view.over') : full ? t('view.full') : t('view.needs', { n: c.size - v }); mark(x.e, { over, full, ok: m === 'ok', no: m === 'no' });
      });
      const broke = L.beats.findIndex((q) => q.short || q.burst);   // after that beat there is no storm to plan for: its sums stand there pale
      rows.forEach((r, b) => {
        const q = L.beats[b], after = broke >= 0 && b > broke, bad = !after && (q.short || q.burst);
        r.buf.forEach((i, z) => { i.className = q.burst && !after ? 'no' : z < q.left ? 'on' : ''; }); r.left.textContent = q.left < 0 ? '−' + -q.left : q.left;
        mark(r.e, { bad, after: after && !now, now: !!now && now.beat === b, no: !!now && now.bad === b, done: !!now && now.beat != null && b <= upto && now.bad !== b });
        r.cells.forEach((c, j) => {
          const k = order[j], w = work.cells[k][b], bd = q.boards[Math.floor(j / 2)], why = q.barred.find((z) => z.k === k), full = q.full.includes(k), closed = bd.reload && !w;
          c.p.style.width = Math.min(1, w / st.wide) * 100 + '%'; c.v.textContent = w || '';
          c.w.textContent = why ? t(why.why === 'reload' ? 'view.reload' : 'view.sips') : full ? t('view.over') : closed ? t('view.reload') : '';
          if (c.gap.parentNode) c.gap.hidden = !bd.both;
          mark(c.b, { one: w, closed, barred: !!why, full, over: bd.over, now: !!now && now.beat === b, no: !!now && now.bad === b });
          c.b.setAttribute('aria-pressed', w ? 'true' : 'false'); c.b.setAttribute('aria-label', t('view.pulseAria', { cell: t('cell.' + st.cells[k].id), beat: b, n: w }));
        });
      });
      brushes.forEach((b, i) => b.setAttribute('aria-pressed', brush === i + 1 ? 'true' : 'false'));
      const c = now && now.beat != null ? work.cells.reduce((a, r) => a + r.slice(0, upto + 1).filter(Boolean).length, 0) : L.clicks;
      clicks.textContent = t('view.clicks', { n: c, limit: st.clicks }); clicks.className = L.clicks > st.clicks ? 'bad' : ''; peak.textContent = t('view.peak', { n: broke < 0 ? L.peak : Math.max(...L.beats.slice(0, broke + 1).map((q) => q.left)) }); peak.className = L.beats.some((q) => q.burst) ? 'bad' : '';
      mark(state, { no: !!now && now.clicks === 'no' });
    }

    const again = () => { layout(); paint(); }, off = watch(host, layout);
    again();
    return {
      update(w) { run = null; now = null; work = E.sane(level, w); L = E.look(level, work); layout(); paint(); },
      async play(result, ms) {
        const tok = run = {}, all = result.rows, last = result.at == null ? all.length - 1 : result.at, list = []; now = { beat: -1, cells: {} };
        const BEATS = 0.76, REST = 1 - BEATS; now = null;
        all.slice(0, last + 1).forEach((r, i) => {
          if (r.beat != null) list.push([BEATS * i / n, () => { now = { beat: i, bad: r.ok ? null : i, cells: {} }; const g = rows[i].e.querySelector('.come i'); if (ms > 0) anim(g, [{ filter: 'brightness(2.4)', transform: 'scaleX(.2)' }, { filter: 'none', transform: 'none' }], { duration: Math.max(60, ms * BEATS / n) }); }]);
          else if (r.cell) list.push([BEATS + REST * (i - n) / (all.length - n + 1), () => { const k = st.cells.findIndex((c) => c.id === r.cell), had = (now && now.cells) || {}; now = { cells: Object.assign({}, had, { [k]: r.ok ? 'ok' : 'no' }) }; }]);
          else list.push([BEATS + REST * (i - n) / (all.length - n + 1), () => { now = Object.assign({}, now, { clicks: r.ok ? 'ok' : 'no' }); }]);
        });
        list.push([last < n ? BEATS * (last + 1) / n : BEATS + REST * (last + 1 - n) / (all.length - n + 1), () => {}]);
        if (await reel(list, ms, () => run === tok, paint, () => api.sound('tick-soft'))) run = null;
      },
      target(what) {
        const [k, a, b] = String(what).split(':');
        if (k === 'brush') return brushEl;
        if (k === 'clicks') return state;
        if (k === 'cell') { const j = order.indexOf(+a); return rows[+b] && rows[+b].cells[j] ? rows[+b].cells[j].b : null; }
        const box2 = (es) => { const r = es.map((e) => e.getBoundingClientRect()), x = Math.min(...r.map((q) => q.left)), y = Math.min(...r.map((q) => q.top)); return { x, y, w: Math.max(...r.map((q) => q.right)) - x, h: Math.max(...r.map((q) => q.bottom)) - y }; };
        if (k === 'board') { const i = st.boards.findIndex((q) => q.id === a); return i < 0 ? null : box2([boards[i], heads[2 * i].e, heads[2 * i + 1].e]); }
        if (k === 'buffer') return box2(rows.map((r) => r.e));
        return null;
      },
      resize: again,
      destroy() { run = null; off(); document.removeEventListener('keydown', onKey); },
    };
  }

  function boardsSheet(host, level, api) {
    const E = Stage.engine('storm'), t = (k, v) => api.t('fpga.' + k, v);
    return { update(w, res) {
      const L = E.look(level, w), at = res ? (res.at == null ? res.rows.length : res.at) : -1, cls = (i) => (res && i <= at ? (res.rows[i].ok ? 'pass' : 'fail') : null);
      host.replaceChildren(h('div', { class: 'st-sheet' }, h('div', { class: 'sec-h' }, pad(), t('sheet.boards')),
        h('div', { class: 'tt-wrap' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, th('w', t('sheet.cell')), th('exp sep', t('sheet.has')), th('sep', t('sheet.need')))),
          h('tbody', null, L.cells.map((c, k) => h('tr', { class: cls(level.tests.length + k) }, td('w', t('cell.' + c.id)), td('sep', c.level + ' / ' + c.size), td('sep ' + (c.ok ? 'good' : c.level > c.size ? 'bad' : ''), c.size - c.level < 0 ? t('view.over') : c.ok ? t('view.full') : c.size - c.level)))))),
        h('div', { class: 'tt-wrap' }, h('table', { class: 'tt' }, h('thead', null, h('tr', null, th('', t('view.beat')), th('in sep', t('view.come')), th('sep', t('sheet.used')), th('sep', t('sheet.left')))),
          h('tbody', null, L.beats.map((q, b) => h('tr', { class: cls(b) }, td('', b), td('sep', q.come), td('sep', q.used), td('sep' + (q.short || q.burst ? ' bad' : ''), q.left < 0 ? '−' + -q.left : q.left)))))),
        h('p', { class: 'rules', text: t('view.rules.boards') })));
      showRow(host);
    } };
  }

  const gates = (level) => level.storm && level.storm.type === 'gates';
  Stage.view('storm', {
    mount: (host, level, api) => (gates(level) ? gatesView : boardsView)(host, level, api),
    sheet: (host, level, api) => (gates(level) ? gatesSheet : boardsSheet)(host, level, api),
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
