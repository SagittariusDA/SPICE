/* SPICE — editor-bus.js: the board with bus wires (v1.8, tier 微处理器; docs/CONTRACT.md §16, docs/DESIGN-v18-cpu.md §6.2).
 *
 * On a level with bus: true one thick wire stands for four lines and joins two thick pins. This file adds to SPICE.Editor how
 * such a board is drawn and what may be joined; editor.js calls it where its own way would not fit (this._bus):
 *   thick wires with a pill that says the number on them, thick pins, groups of switches and lamps as one number, what stands in
 *   a register or in the program store, the lit road of the instruction that is about to be done (sim.bus.lit), two that
 *   speak at once.
 * Everything it knows comes from the result of SPICE.bus.view(): sim.nets[…].wide/num/bits/clash and sim.bus.inside/lit. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
  if (!SPICE.Editor || !SPICE.bus) return;
  const { BOARD_W, TAU, clamp, pk, normVal, rgba, mix, roundRectPath, geom, libShort, rectGap, tx } = SPICE.Editor.kit;
  const numberOf = (v) => (typeof v === 'number' ? String(v) : '?');

  const CLOCK = (g) => (g.pins.CLK ? 'CLK' : null);   // the pin with the mark of a clock (editor.js _chipLabelAt)
  const wide = new Map();   // type → the names of its thick pins
  const thickOf = (type) => { if (!wide.has(type)) wide.set(type, new Set(SPICE.bus.pins(type).filter((p) => p.wide).map((p) => p.name))); return wide.get(type); };

  Object.assign(SPICE.Editor.prototype, {
    // ---------------------------------------------------------------- what fits together
    _isWide(comp, pin) { const c = this.compById.get(comp); return !!c && (c.type === 'IN' || c.type === 'OUT' ? !!c.wide : thickOf(c.type).has(pin)); },
    _fits(a, b) {
      const x = this._isWide(a.comp, a.pin), y = this._isWide(b.comp, b.pin);
      if (x === y) return true;
      const say = (e) => String(pk(e.comp, e.pin)).replace(/^(?:IN|OUT):(.+)\.P$/, '$1');
      this._emit('invalid', { message: tx('editor.bus.width', { a: say(x ? a : b), b: say(x ? b : a) }) });
      return false;
    },
    // the nearest pin for the end of a wire: one as thick as its start, if there is one within reach
    _nearestBusPin(sx, sy, radiusPx, from) {
      const want = this._isWide(from.comp, from.pin); let best = null;
      for (const c of this.comps) {
        const g = geom(c.type);
        for (const name of g.pinList) {
          if (from.comp === c.id && from.pin === name) continue;
          const s = this.worldToScreen(c.x + g.pins[name][0], c.y + g.pins[name][1]), d = Math.hypot(s[0] - sx, s[1] - sy);
          if (d > radiusPx) continue;
          const fits = this._isWide(c.id, name) === want;
          if (!best || (fits && !best.fits) || (fits === best.fits && d < best.d)) best = { comp: c.id, pin: name, d, fits };
        }
      }
      return best;
    },
    /** public: numbers on the wires as four bits (true) or in decimal. */
    setBits(on) { if (!!on !== !!this._bits) { this._bits = !!on; this.requestDraw(); } },

    // ---------------------------------------------------------------- the live values
    _netOf(key) { const s = this.sim; return s && s.nets && s.netOfPin && s.netOfPin[key] != null ? s.nets[s.netOfPin[key]] : null; },
    /** Is the road of one instruction shown (the rest dims)? → { wires, parts } or null. */
    _lit() { const s = this.sim; return (s && s.bus && s.bus.lit) || null; },
    // is a pin on a wire that carries this beat? (no road shown: every pin counts)
    _pinLit(comp, pin, lit) { return !lit || this.wires.some((w) => ((w.a.comp === comp && w.a.pin === pin) || (w.b.comp === comp && w.b.pin === pin)) && lit.wires.has(w.id)); },
    _busPaints(T) { return T.bus || (T.bus = { idle: mix(T.wire0, T.muted, 0.5), dim: mix(T.wire0, T.muted, 0.12), dimOn: mix(T.bg, T.cyan, 0.42), low: mix(T.muted, T.cyan, 0.42), slot: mix(T.bg, T.line, 0.34) }); },

    _drawWiresBus(ctx, t, plan, drag) {
      const T = this.theme, P = this._busPaints(T), lit = this._lit(), items = [];
      let anim = false;
      this.wires.forEach((w, i) => {
        const cv = plan.get(w.a, w.b);
        if (!cv) return;
        const net = this._netOf(pk(w.a.comp, w.a.pin)), thick = this._isWide(w.a.comp, w.a.pin), v = net ? normVal(net.value) : null;
        const on = !lit || lit.wires.has(w.id), bad = !!(net && net.clash) || (v === 'X' && !this._unk);
        items.push({ w, i, cv, v, net, thick, on, bad });
        if (bad || (on && (v === '1' || (thick && lit)))) anim = true;
      });
      this._animWires = anim;
      const rank = (x) => (x.bad ? 4 : 0) + (x.on ? 2 : 0) + (x.v === '1' ? 1 : 0);
      items.sort((a, b) => rank(a) - rank(b));
      const sel = this.selection && this.selection.kind === 'wire' ? this.selection.id : null, hov = this.hover && this.hover.kind === 'wire' && !this.gesture ? this.hover.id : null;
      const line = (color, width, cv, min) => { ctx.strokeStyle = color; ctx.lineWidth = this._lw(width, min == null ? width * 0.42 : min); this._strokeCurve(ctx, cv); };
      for (const it of items) {
        const { cv, v } = it;
        if (it.w.id === sel) line(rgba(T.magenta, 0.4), it.thick ? 16 : 11, cv); else if (it.w.id === hov) line(rgba(T.text, 0.12), it.thick ? 15 : 10, cv);
        let color, width;
        if (it.bad) { line(rgba(T.bad, 0.18), 20, cv); color = T.bad; width = it.thick ? 6.5 : 3; }
        else if (it.thick) {
          width = lit && it.on ? 6 : 5.5;
          if (lit && it.on) { line(rgba(T.cyan, 0.1), 20, cv); line(rgba(T.cyan, 0.24), 11, cv); color = T.cyan; }
          else color = lit ? P.dim : v === 'X' ? mix(P.idle, T.warn, 0.34) : P.idle;
        } else if (v === '1' && it.on) { line(rgba(T.cyan, 0.09), 12, cv); line(rgba(T.cyan, 0.22), 5.5, cv); color = T.cyan; width = 2.4; }
        else if (lit && it.on) { line(rgba(T.cyan, 0.09), 8, cv); color = v === 'X' ? T.warn : P.low; width = 2.4; }
        else { width = 2.2; color = lit ? (v === '1' ? P.dimOn : P.dim) : v === 'X' ? rgba(T.warn, 0.62) : v === '0' || v === 'Z' ? T.wireLow : T.wireIdle; }
        if (v === 'Z' && !lit) ctx.setLineDash(it.thick ? [12, 9] : [7, 6]);
        line(color, width, cv, it.thick ? 2.4 : 1.2);
        ctx.setLineDash([]);
        it.color = color; it.width = ctx.lineWidth;
      }
      // the charges: on a single wire that is 1; on a bus when it carries something
      const small = [new Path2D(), new Path2D()], over = [new Path2D(), new Path2D()], big = new Path2D(), bigOver = new Path2D();
      const put = (path, p, r) => { path.moveTo(p[0] + r, p[1]); path.arc(p[0], p[1], r, 0, TAU); };
      for (const it of items) {
        if (it.bad || !it.on || (it.thick ? !lit : it.v !== '1') || it.cv.len < 4) continue;
        const L = it.cv.len, gap = it.thick ? 40 : 26, dir = this._flowDir(it.w), off = this.reducedMotion ? gap / 2 : ((t / 1000) * 62) % gap;
        for (let d = off; d < L; d += gap) {
          const at = dir > 0 ? d : L - d, p = it.cv.at(at), up = it.cv.jumps.some((j) => at >= j.from && at <= j.to);
          if (it.thick) put(up ? bigOver : big, p, this._lw(2.5, 1.2)); else { const [halo, core] = up ? over : small; put(halo, p, this._lw(4.2, 2.6)); put(core, p, this._lw(1.9, 1.3)); }
        }
      }
      const paint = ([halo, core], b) => { ctx.fillStyle = rgba(T.cyan, 0.3); ctx.fill(halo); ctx.fillStyle = T.cyanCore; ctx.fill(core); ctx.fillStyle = '#ecfdff'; ctx.fill(b); };
      paint(small, big);
      if (drag) this._drawPreviewWire(ctx, t, drag, plan);
      for (const it of items) {
        this._drawBridges(ctx, it.cv, it.color, it.width);
        for (const [x, y] of it.cv.dots) { ctx.fillStyle = it.color; ctx.beginPath(); ctx.arc(x, y, this._lw(it.thick ? 6 : 4.3, it.thick ? 3 : 2.6), 0, TAU); ctx.fill(); }
      }
      paint(over, bigOver);
      if (this._unk) this._drawUnknown(ctx, plan, items, lit);
      this._drawPills(ctx, items, lit);
    },
    // 「?」 once on every node of a single wire that nobody knows yet
    _drawUnknown(ctx, plan, items, lit) {
      const T = this.theme, nets = new Map();
      for (const it of items) if (!it.thick && !it.bad && it.v === 'X' && it.net && (!lit || it.on)) { const o = nets.get(it.net); if (!o || it.cv.len > o.cv.len) nets.set(it.net, it); }
      if (!nets.size) return;
      const r = Math.max(7.5, 8 / this.scale), spots = this._markSpots(plan, items, r);
      for (const it of nets.values()) {
        const p = spots.get(it.w.id);
        if (!p) continue;
        ctx.beginPath(); ctx.arc(p[0], p[1], r, 0, TAU);
        ctx.fillStyle = T.bg; ctx.fill(); ctx.strokeStyle = rgba(T.warn, 0.8); ctx.lineWidth = this._lw(1.2, 1); ctx.stroke();
        this._text(ctx, '?', p[0], p[1] + 0.5, r * 1.45, T.warn, 'center', '800');
      }
    },
    // the number on a bus, once for every node: in the middle of a long straight stretch, clear of pins and of the other pills
    _pillText(it) {
      const n = it.net;
      if (it.bad) return tx('editor.bus.clashPill');
      if (it.v === 'Z') return '—';
      return this._bits && n.bits ? n.bits.map((b) => (b === 0 || b === 1 ? b : '?')).join('') : numberOf(n.num);
    },
    _drawPills(ctx, items, lit) {
      const T = this.theme, nets = new Map(), size = 13, fp = this._fontPx(size), h = fp * 1.5;
      for (const it of items) {
        if (!it.thick || !it.net || (lit && !it.on && !it.bad)) continue;
        if (!nets.has(it.net)) nets.set(it.net, { it, all: [] });
        nets.get(it.net).all.push(it);
      }
      if (!nets.size) return;
      const list = [...nets.values()].map((n) => Object.assign(n, { text: this._pillText(n.it), ui: n.it.bad }));
      const w1 = (n) => Math.max(this._textW(n.ui ? n.text : this._bits ? '0000' : '15', size, '800', n.ui ? 'ui' : null) + fp * 0.9, fp * 1.9);
      const key = [this.scale.toFixed(3), this._bits ? 1 : 0].concat(list.map((n) => n.it.net.name + (n.ui ? '!' : '') + n.all.length)).join(' ');
      if (!this._pillPlan || this._pillPlan.key !== key || this._pillPlan.routes !== this._wirePlan) {
        const pins = [], placed = [], at = new Map();
        for (const c of this.comps) { const g = geom(c.type); for (const p of g.pinList) pins.push([c.x + g.pins[p][0], c.y + g.pins[p][1]]); }
        const cand = (n) => n.all.flatMap(({ cv }) => cv.points.slice(1).flatMap((b, i) => {
          const a = cv.points[i], hor = Math.abs(a[1] - b[1]) < 1, l = Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);
          return [0.5, 0.36, 0.64, 0.24, 0.76].map((f) => ({ s: Math.min(l, 260) * (hor ? 1.25 : 1) * (1 - Math.abs(f - 0.5) * 0.5), x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f }));
        })).sort((p, q) => q.s - p.s);
        for (const n of list) { n.w = w1(n); n.cand = cand(n); }
        const free = (x, y, w, tight) => (tight || pins.every((p) => Math.abs(p[0] - x) > w / 2 + 5 || Math.abs(p[1] - y) > h / 2 + 5)) && placed.every((r) => Math.abs(r[0] - x) > (r[2] + w) / 2 + 3 || Math.abs(r[1] - y) > h + 3);
        for (const n of list.sort((p, q) => (q.ui ? 1 : 0) - (p.ui ? 1 : 0) || (p.cand[0] ? p.cand[0].s : 0) - (q.cand[0] ? q.cand[0].s : 0))) {
          for (const tight of [false, true]) {
            const c = n.cand.find((q) => { const x = clamp(q.x, n.w / 2 + 4, BOARD_W - 4 - n.w / 2); return free(x, q.y, n.w, tight); });
            if (c) { const x = clamp(c.x, n.w / 2 + 4, BOARD_W - 4 - n.w / 2); placed.push([x, c.y, n.w]); at.set(n.it.net.name, [x, c.y, n.w]); break; }
          }
        }
        this._pillPlan = { key, routes: this._wirePlan, at };
      }
      this._pills = [];
      for (const n of list) {
        const p = this._pillPlan.at.get(n.it.net.name);
        if (!p) continue;
        const [x, y, w] = p, bad = n.it.bad, quiet = n.it.v === 'X' || n.it.v === 'Z';
        ctx.beginPath(); roundRectPath(ctx, x - w / 2, y - h / 2, w, h, h / 2);
        ctx.fillStyle = mix(T.bg, T.line, 0.12, 1); ctx.fill();
        ctx.strokeStyle = bad ? T.bad : n.it.v === 'X' ? rgba(T.warn, 0.8) : quiet ? T.muted : T.cyan; ctx.lineWidth = this._lw(1.6, 1); ctx.stroke();
        this._text(ctx, n.text, x, y + 0.5, size, bad ? mix(T.bad, '#ffffff', 0.75) : n.it.v === 'X' ? T.warn : quiet ? T.muted : '#ffffff', 'center', '800', n.ui ? 'ui' : null);
        this._pills.push({ name: n.it.net.name, text: n.text, x, y, w, h });
      }
    },
    /** For the tests: the pills as they were drawn last, [{ name, text, x, y, w, h }] in client px. */
    getPills() {
      const cr = this.canvas.getBoundingClientRect();
      return (this._pills || []).map((p) => { const a = this.worldToScreen(p.x - p.w / 2, p.y - p.h / 2); return { name: p.name, text: p.text, x: cr.left + a[0], y: cr.top + a[1], w: p.w * this.scale, h: p.h * this.scale }; });
    },

    // thick pins over the small ones of _drawPins
    _drawBusPins(ctx) {
      const T = this.theme, P = this._busPaints(T), lit = this._lit(), src = this.wireDrag ? this.wireDrag.from : this.pending;
      for (const c of this.comps) {
        const g = geom(c.type);
        for (const name of g.pinList) {
          if (!this._isWide(c.id, name)) continue;
          const x = c.x + g.pins[name][0], y = c.y + g.pins[name][1], key = pk(c.id, name), net = this._netOf(key), on = this._pinLit(c.id, name, lit);
          ctx.beginPath(); ctx.arc(x, y, this._lw(6, 3.2), 0, TAU);
          if ((this._pinWireCount.get(key) || 0) > 0) { ctx.fillStyle = net && net.clash ? T.bad : lit && on ? T.cyan : lit ? P.dim : P.idle; ctx.fill(); }
          else { ctx.fillStyle = T.fillDeep; ctx.fill(); ctx.strokeStyle = rgba(T.text, 0.72); ctx.lineWidth = this._lw(1.6, 1); ctx.stroke(); }
        }
      }
      // while a wire is drawn from a thick pin, thin pins step back, and the other way round
      if (src) {
        const want = this._isWide(src.comp, src.pin);
        for (const c of this.comps) { const g = geom(c.type); for (const name of g.pinList) { if (this._isWide(c.id, name) !== want || (src.comp === c.id && src.pin === name)) continue; ctx.strokeStyle = rgba(T.cyan, 0.55); ctx.lineWidth = this._lw(1.6, 1.2); ctx.beginPath(); ctx.arc(c.x + g.pins[name][0], c.y + g.pins[name][1], 11 / this.scale, 0, TAU); ctx.stroke(); } }
      }
    },

    // thick leads, the light around a part that works in this beat, and what stands in it
    _drawInside(ctx, c, g) {
      const T = this.theme, P = this._busPaints(T), lit = this._lit(), [x0, y0, x1, y1] = g.box;
      for (const name of thickOf(c.type)) {
        const p = g.pins[name];
        if (!p) continue;
        const net = this._netOf(pk(c.id, name)), wired = (this._pinWireCount.get(pk(c.id, name)) || 0) > 0;
        ctx.strokeStyle = net && net.clash ? T.bad : !wired ? mix(T.muted, T.bg, 0.2) : !lit ? P.idle : this._pinLit(c.id, name, lit) ? T.cyan : P.dim;
        ctx.lineWidth = this._lw(5.5, 2.4); ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(p[0] < 0 ? x0 - 1 : x1 + 1, p[1]); ctx.stroke();
      }
      const busy = lit && lit.parts.has(c.id);
      if (busy) { ctx.beginPath(); roundRectPath(ctx, x0, y0, x1 - x0, y1 - y0, 6); ctx.strokeStyle = rgba(T.cyan, 0.18); ctx.lineWidth = this._lw(9, 3); ctx.stroke(); ctx.strokeStyle = rgba(T.cyan, 0.9); ctx.lineWidth = this._lw(2.2, 1.2); ctx.stroke(); }
      const inside = this.sim && this.sim.bus && this.sim.bus.inside, at = inside && inside[c.id], big = this.scale >= 0.6;
      if (this._nominalText) return;
      if (at && at.regs) {
        if (this.scale < 0.8) return;   // on a phone they stand in the bar under the board
        const y = y1 - 58;   // under the pins of the right side, beside those of the left
        at.regs.forEach((v, i) => { this._text(ctx, 'R' + i, x0 + 38, y + i * 15, 10, T.muted, 'center', '700'); this._text(ctx, numberOf(v), x1 - 6, y + i * 15, 11.5, v == null || typeof v !== 'number' ? T.warn : '#ffffff', 'right', '800'); });
      } else if (at && at.rom) {
        if (!big) return;
        const m = /^(\S+) ?(.*)$/.exec(at.text) || ['', at.text, ''];
        this._text(ctx, m[1], -8, y0 + 73, 12, T.amber, 'center', '800'); if (m[2]) this._text(ctx, m[2], -8, y0 + 87, 11, T.amber, 'center', '800');
      } else if (at) {
        const v = at.bit !== undefined ? at.bit : at.num, s = typeof v === 'number' ? String(v) : '?', size = at.bit !== undefined ? 15 : 17, p = this._insideAt(g, libShort(c.type), size, at.bit !== undefined ? '0' : '15');
        this._text(ctx, s, p[0], p[1], size, s === '?' ? T.warn : c.id === 'XOUT' ? T.amber : '#ffffff', 'center', '800');
      } else if (busy && big && c.type === 'ALU4') {
        const f = (n) => { const net = this._netOf(pk(c.id, n)); return net && (net.value === 0 || net.value === 1) ? net.value : null; }, a = f('F1'), b = f('F0');
        if (a !== null && b !== null) this._text(ctx, ['与', '或', '+', '−'][a * 2 + b], 4, y0 + 48, 18, T.cyan, 'center', '800');
      }
    },
    // where a number stands in a chip: clear of the type's name and of the pins' names, above the name if it can
    _insideAt(g, label, size, widest) {
      const px = this._fontPx(size), key = px.toFixed(1) + widest;
      if (g._inKey === key) return g._inAt;
      const [x0, y0, x1, y1] = g.box, at = this._chipLabelAt(g, label, CLOCK(g)), ls = label.length > 3 ? 10 : 12, lw = this._textW(label, ls, '700'), lh = this._fontPx(ls), pp = this._fontPx(8.5);
      const w = this._textW(widest, size, '800'), h = px * 0.8, taken = g.pinList.map((n) => { const p = g.pins[n], pw = this._textW(n, 8.5, '600') + 8; return p[0] < 0 ? [x0, p[1] - pp / 2, x0 + pw + (/^(CLK|C)$/.test(n) ? 8 : 0), p[1] + pp / 2] : [x1 - pw, p[1] - pp / 2, x1, p[1] + pp / 2]; });
      taken.push([at[0] - lw / 2, at[1] - lh * 0.42, at[0] + lw / 2, at[1] + lh * 0.42]);
      let best = null;
      for (let y = y0 + 8 + h / 2; y <= y1 - 3 - h / 2; y += 1) for (let x = x0 + 4 + w / 2; x <= x1 - 4 - w / 2 + 0.01; x += 2) {
        const gap = Math.min(...taken.map((r) => rectGap([x - w / 2, y - h / 2, x + w / 2, y + h / 2], r)));
        const score = Math.min(gap, 3) * 40 - Math.abs(x) - Math.abs(y - (at[1] - 22)) * 0.8 - (y > at[1] ? 12 : 0);
        if (!best || score > best[2]) best = [x, y, score];
      }
      g._inKey = key;
      return (g._inAt = best || [0, y0 + 16]);
    },

    // a group of switches is one slot with a number in it (a tape, where the level has tapes), a group of lamps one window
    _drawNumber(ctx, c) {
      const T = this.theme, P = this._busPaints(T), lit = this._lit(), isIn = c.type === 'IN', key = pk(c.id, 'P'), net = this._netOf(key), tape = isIn && !!(this.level && this.level.tapes);
      const on = lit && this._pinLit(c.id, 'P', lit), bad = !!(net && net.clash), wired = (this._pinWireCount.get(key) || 0) > 0;
      const hov = this.hover && this.hover.kind === 'comp' && this.hover.id === c.id && !this.gesture && isIn && !this.opts.readOnly && !tape;
      const x0 = isIn ? -30 : -24, w = isIn ? 58 : 50;
      ctx.strokeStyle = bad ? T.bad : on ? T.cyan : lit ? P.dim : wired ? P.idle : mix(T.muted, T.bg, 0.2); ctx.lineWidth = this._lw(5.5, 2.4);
      ctx.beginPath(); ctx.moveTo(isIn ? 28 : -60, 0); ctx.lineTo(isIn ? 60 : -24, 0); ctx.stroke();
      ctx.beginPath(); roundRectPath(ctx, x0, -19, w, 38, 5);
      ctx.fillStyle = isIn ? P.slot : mix(T.bg, T.amber, 0.09); ctx.fill();
      ctx.strokeStyle = bad ? T.bad : on ? T.cyan : isIn ? rgba(T.text, hov ? 0.95 : 0.6) : rgba(T.amber, 0.8); ctx.lineWidth = this._lw(2, 1.2); ctx.stroke();
      if (tape) { ctx.fillStyle = rgba(T.amber, 0.5); for (let i = 0; i < 5; i++) { ctx.fillRect(-25 + i * 11, -16, 4, 3); ctx.fillRect(-25 + i * 11, 13, 4, 3); } }
      const n = net ? (net.value === 'Z' || net.value === 'z' ? 0 : net.num) : isIn ? 0 : null, text = bad ? '?' : numberOf(n);
      const bits = this._bits && net && net.bits, s = bits && !bad ? net.bits.map((b) => (b === 0 || b === 1 ? b : b === 'Z' ? 0 : '?')).join('') : text;
      this._text(ctx, s, x0 + w / 2, 0.5, bits ? 14 : 18, bad ? T.bad : s.includes('?') ? T.warn : isIn && !tape ? '#ffffff' : T.amber, 'center', '800');
      const name = c.name || c.id, ns = !isIn && name.length > 3 ? 13 : 17;
      this._text(ctx, name, isIn ? -36 : 30, 0.5, ns, T.text, isIn ? 'right' : 'left', '700');
    },
  });
})(typeof globalThis !== 'undefined' ? globalThis : this);
