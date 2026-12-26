/* SPICE — stages/vhdl-view.js: tier 9 「VHDL」 on the screen (docs/DESIGN-v19-vhdl.md §3, docs/CONTRACT.md §15). Page only.
 *
 * From top to bottom: the picture (SVG), the cards (they scroll), and the strip: the words of the chosen card, and what the chosen word can be
 * exchanged for. What the cards say, what fits where and what a run shows comes from vhdl-engine.js; here is only how it looks and what a tap does.
 * The view keeps a few things of its own: sel (the chosen word), bad (the card the last run complained about), board and test (whose picture stands there
 * before a run: the board that is being wired, the day that went wrong last), film (the beats of the last run, to step through). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  if (typeof document === 'undefined' || !SPICE.Stage) return;
  const E = SPICE.Stage.engine('vhdl');
  const T = (key, vars) => SPICE.I18N.t('vhdl.' + key, vars);
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const round = (n) => Math.round(n * 10) / 10;
  const node = (cls) => { const d = document.createElement('div'); d.className = cls; return d; };
  const calm = () => { try { return matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };

  // ------------------------------------------------------------------ SVG, one function a picture (scene() of the engine says what is on it)
  const put = (x, y, s, cls, at) => `<text x="${round(x)}" y="${round(y)}" class="${cls || ''}"${at ? ` text-anchor="${at}"` : ''}>${esc(s)}</text>`;
  const line = (d, cls, more) => `<path d="${d}" class="${cls}"${more || ''}/>`;
  const box = (x, y, w, h, cls, r) => `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${r == null ? 4 : r}" class="${cls}"/>`;
  const dot = (x, y, r, cls) => `<circle cx="${round(x)}" cy="${round(y)}" r="${round(r)}" class="${cls}"/>`;
  const svg = (W, H, body, label) => `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label || '')}"><defs>`
    + ['', 'hot'].map((k) => `<marker id="vh-tip${k}" class="tip ${k}" viewBox="0 0 8 8" refX="6.5" refY="4" markerWidth="7" markerHeight="7" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0.6 L7.4 4 L0 7.4 Z"/></marker>`).join('') + `</defs>${body}</svg>`;
  /** Rough width of a text: a Chinese sign is as wide as the type is high, a Latin one 0.6 of it. */
  const wide = (s, px) => [...String(s)].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e7f || /[“”…—]/.test(c) ? px : px * 0.6), 0);
  const tick = '<path d="M-4.5 0.4 L-1.4 3.6 L4.8 -3.6" class="mark ok"/>', cross = '<path d="M-3.8 -3.8 L3.8 3.8 M3.8 -3.8 L-3.8 3.8" class="mark no"/>';
  const at = (x, y, g, k) => `<g transform="translate(${round(x)} ${round(y)})${k ? ` scale(${k})` : ''}">${g}</g>`;

  // what stands on a board: a button, an antenna, a row of switches; drawn around (0, 0), about 26 px
  const THING = {
    rst: '<rect x="-11" y="2" width="22" height="9" rx="2.5"/><rect x="-6" y="-5" width="12" height="7" rx="2"/><path d="M0 -13 V-8 M-2.6 -10.2 L0 -7.6 L2.6 -10.2"/>',
    code: '<path d="M0 12 V-3 M-6 12 H6 M0 -3 L-7.5 -11.5 M0 -3 L7.5 -11.5 M-4 -7.6 H4"/><path d="M-11.5 -9.5 A9 9 0 0 0 -11.5 1.5 M11.5 -9.5 A9 9 0 0 1 11.5 1.5" class="thin"/>',
    key: '<rect x="-13" y="-8" width="26" height="16" rx="2.5"/><path d="M-8.4 -4.6 V4.6 M-2.8 -4.6 V4.6 M2.8 -4.6 V4.6 M8.4 -4.6 V4.6" class="thin"/><path d="M-8.4 -4.6 V-1.6 M-2.8 1.6 V4.6 M2.8 -4.6 V-1.6 M8.4 1.6 V4.6" class="fat"/>',
  };
  const lamp = (x, y, r, on, cls) => (on ? dot(x, y, r * 1.75, 'glow') : '') + dot(x, y, r, 'lamp ' + (on ? 'on ' : '') + (cls || ''))
    + line(`M${round(x - r * 0.42)} ${round(y + r * 0.3)} L${round(x - r * 0.18)} ${round(y - r * 0.32)} L${round(x)} ${round(y + r * 0.12)} L${round(x + r * 0.18)} ${round(y - r * 0.32)} L${round(x + r * 0.42)} ${round(y + r * 0.3)}`, 'wick' + (on ? ' on' : ''));
  const cable = (x0, y0, x1, y1) => { const m = (x1 - x0) * 0.5; return `M${round(x0)} ${round(y0)} C${round(x0 + m)} ${round(y0)} ${round(x1 - m)} ${round(y1)} ${round(x1)} ${round(y1)}`; };

  /** vhdl-1: the module in the middle never changes its place; around it lies the board of one customer, plugged in as the port map says. */
  function chip(s, W, H) {
    const big = W >= 600, cw = big ? 178 : 106, x0 = (W - cw) / 2 + (big ? 14 : 8), x1 = x0 + cw, top = big ? 20 : 9, end = H - (big ? 18 : 9);
    const first = top + (big ? 62 : 40), gap = (end - (big ? 30 : 17) - first) / 2, py = [0, 1, 2, 1].map((k) => first + gap * k);
    const pinX = (i) => (i === 3 ? x1 : x0), sx = big ? 188 : 92, lx = big ? x1 + 128 : W - 27, ly = py[1];
    const side = s.pins.filter((p) => !p.lamp), out = [box(4, 4, W - 8, H - 8, 'pcb', 10)];
    [[14, 14], [W - 14, 14], [14, H - 14], [W - 14, H - 14]].slice(big ? 1 : 4).forEach(([x, y]) => out.push(dot(x, y, 3.2, 'hole')));
    out.push(put(big ? 20 : 13, big ? 30 : 23, s.board, 'name'));
    const where = (p) => (p.lamp ? [lx - (big ? 22 : 14), ly, -1] : [sx, py[side.indexOf(p)], 1]);
    // wires first, so that a wire that has to go round lies behind the module
    const wires = [], tags = [];
    s.pins.forEach((p) => {
      const [x, y, dir] = where(p), i = p.port;
      if (i < 0) { out.push(dot(x, y, 4, 'pad open')); return; }
      const X = pinX(i) + (i === 3 ? 7 : -7), Y = py[i], v = s.ports[i].v, w = s.ports[i].w, bus = p.w > 1, live = v == null ? '' : bus ? ' bus' : v === '1' ? ' hi' : ' lo';
      const straight = (dir > 0) === (i !== 3), d = straight ? cable(x, y, X, Y) : `M${round(x)} ${round(y)} C${round(x + dir * 60)} ${H - 6} ${round(X + (i === 3 ? 60 : -60))} ${H - 6} ${round(X)} ${round(Y)}`;
      wires.push(line(d, 'wire' + (bus ? ' thick' : '') + live));
      if (bus && w === 1) wires.push(line(`M${round(X)} ${round(Y)} h${i === 3 ? 16 : -16}`, 'wire gapw'));   // four wires on the board, one at the module
      const mx = (x + X) / 2, my = (y + Y) / 2;
      if (v != null) { const t = String(v), l = Math.max(big ? 26 : 20, wide(t, big ? 15 : 13) + 10); tags.push(box(mx - l / 2, my - 10, l, 20, 'tag' + live, 5) + put(mx, my + 5, t, 'val' + live, 'middle')); }
      else if (bus) tags.push(line(`M${round(mx - 3)} ${round(my + 7)} L${round(mx + 3)} ${round(my - 7)}`, 'slash') + put(mx + 8, my - 7, p.w, 'cnt'));
      out.push(dot(x, y, 4, 'pad'));
    });
    out.push(...wires);
    side.forEach((p, k) => { const x = big ? 48 : 21, y = py[k]; out.push(at(x, y, `<g class="thing${p.port < 0 ? ' off' : ''}">${THING[p.r] || ''}</g>`, big ? 1.1 : 0.78), put(big ? 76 : 37, y - (big ? 2 : 1), p.t, 'pin' + (p.port < 0 ? ' off' : '')), put(big ? 76 : 37, y + (big ? 15 : 12.5), p.what, 'sub')); });
    const L = s.pins.find((p) => p.lamp), v = L.port < 0 ? null : s.ports[L.port].v;
    out.push(lamp(lx, ly, big ? 21 : 13, v === '1', s.ok === false ? 'wrong' : ''));
    if (big) out.push(put(lx + 36, ly - 2, L.t, 'pin' + (L.port < 0 ? ' off' : '')), put(lx + 36, ly + 15, L.what, 'sub'));
    else out.push(put(lx, ly + 30, L.t, 'pin', 'middle'));
    if (s.ok === false) out.push(at(lx + (big ? 17 : 11), ly - (big ? 17 : 11), dot(0, 0, 8, 'badge no') + cross), put(lx, ly - (big ? 40 : 28), T('pic.want') + ' ' + s.want, 'no strong', 'middle'));
    if (s.ok === true) out.push(at(lx + (big ? 17 : 11), ly - (big ? 17 : 11), dot(0, 0, 8, 'badge ok') + tick));
    // the module
    out.push(box(x0, top, cw, end - top, 'chip', 8), line(`M${round((x0 + x1) / 2 - 9)} ${top} a9 9 0 0 0 18 0`, 'notch'), put((x0 + x1) / 2, top + (big ? 32 : 24), s.name, 'chipname', 'middle'));
    s.ports.forEach((p, i) => {
      const X = pinX(i), Y = py[i], right = i === 3, sgn = right ? 1 : -1, name = p.t.length > 8 ? p.t.slice(0, 7) + '…' : p.t;
      out.push(box(X - (right ? 0 : 7), Y - 5, 7, 10, 'leg', 1.5));
      if (p.pin === T('none')) out.push(line(`M${round(X + sgn * 9)} ${round(Y)} h${sgn * (big ? 34 : 16)}`, 'wire none'));
      // which way the signal goes, as the entity has it
      const tri = (x, d) => line(`M${round(x)} ${round(Y - 4.5)} L${round(x + d * 7)} ${round(Y)} L${round(x)} ${round(Y + 4.5)} Z`, 'way');
      const base = right ? X - 5 : X + 5, inward = right ? -1 : 1;
      out.push(p.m === 'in' ? tri(base, inward) : p.m === 'out' ? tri(base + inward * 7, -inward) : tri(base + inward * 7, -inward) + tri(base + inward * 9, inward));
      out.push(put(X + inward * (p.m === 'buffer' ? 25 : 17), Y + 5, name, 'port' + (name === '?' ? ' no' : ''), right ? 'end' : 'start'));
    });
    tags.forEach((t) => out.push(t));
    return svg(W, H, out.join(''), s.board);
  }

  /** vhdl-2: the two machines as rings of states, and what the grid sees: patrol, wanted and real draw over twelve beats. */
  function rings(s, W, H) {
    const big = W >= 600, col = big ? W * 0.285 : W * 0.292, out = [];
    s.machines.forEach((m, k) => {
      const n = m.states.length, r = n > 6 ? (big ? 13 : 10) : n > 4 ? (big ? 16 : 11.5) : big ? 20 : 14, X0 = 6 + k * col, top = big ? 30 : 21, end = H - 6, name = 15;
      const a = m.states.map((x, i) => (-90 + 360 * i / n) * Math.PI / 180), sin = n === 1 ? [0] : a.map(Math.sin), cos = n === 1 ? [0] : a.map(Math.cos), over = sin.map((v) => n > 1 && v < -0.3);
      // the largest ring that leaves room for the names and for the arrows that bend outwards
      const need = (R) => [Math.max(...sin.map((v, i) => r - R * v + (over[i] ? name : 8))), Math.max(...sin.map((v, i) => R * v + r + (over[i] ? 8 : name))), Math.max(...cos.map((c) => R * Math.abs(c))) + r + (n > 2 ? 9 : 22)];
      let R = n === 1 ? 0 : big ? 78 : 60;
      while (R > 12 && (need(R)[0] + need(R)[1] > end - top || need(R)[2] * 2 > col)) R--;
      const [up, down] = need(R), cx = X0 + col / 2, cy = top + up + (end - top - up - down) / 2, P = a.map((t, i) => [cx + R * cos[i], cy + R * sin[i]]);
      const now = m.states.findIndex((x) => x.on);
      out.push(put(X0 + 6, big ? 21 : 16, m.title, 'name'));
      if (now >= 0) out.push(put(X0 + 6 + wide(m.title, 13) + 8, big ? 21 : 16, T('pic.power') + ' ' + m.states[now].v, 'sub'));
      const seen = {}, labels = [];
      m.arrows.forEach((q) => { const id = q.from + '-' + q.to; if (seen[id]) { seen[id].t += ' / ' + q.t; seen[id].hot = seen[id].hot || q.hot; } else seen[id] = Object.assign({}, q); });
      Object.values(seen).sort((p, q) => p.hot - q.hot).forEach((q) => {
        const [px, py] = P[q.from], [qx, qy] = P[q.to] || P[q.from], cls = 'way' + (q.hot ? ' hot' : ''), tip = ` marker-end="url(#vh-tip${q.hot ? 'hot' : ''})"`;
        let lx, ly;
        if (q.from === q.to) {   // it stays: a little ear beside the state
          const side = cos[q.from] < -0.3 ? Math.PI : 0, f = r + (big ? 24 : 15), u = [Math.cos(side - 0.6), Math.sin(side - 0.6)], v = [Math.cos(side + 0.6), Math.sin(side + 0.6)];
          out.push(line(`M${round(px + u[0] * (r + 1))} ${round(py + u[1] * (r + 1))} C${round(px + u[0] * f)} ${round(py + u[1] * f)} ${round(px + v[0] * f)} ${round(py + v[1] * f)} ${round(px + v[0] * (r + 4))} ${round(py + v[1] * (r + 4))}`, cls, tip));
          lx = px + (side ? -1 : 1) * (f + wide(q.t, 12) / 2 - 2); ly = py;
        } else {
          const dx = qx - px, dy = qy - py, d = Math.hypot(dx, dy) || 1, bend = n > 5 ? 14 : n === 2 ? 46 : Math.min(big ? 30 : 24, d * 0.42), mx = (px + qx) / 2 + dy / d * bend, my = (py + qy) / 2 - dx / d * bend;
          const u = Math.hypot(mx - px, my - py) || 1, v = Math.hypot(qx - mx, qy - my) || 1, ax = px + (mx - px) / u * (r + 2), ay = py + (my - py) / u * (r + 2), bx = qx - (qx - mx) / v * (r + 4), by = qy - (qy - my) / v * (r + 4);
          out.push(line(`M${round(ax)} ${round(ay)} Q${round(mx)} ${round(my)} ${round(bx)} ${round(by)}`, cls, tip));
          lx = (ax + 2 * mx + bx) / 4; ly = (ay + 2 * my + by) / 4;
        }
        if (q.hot || big && n < 6) { const l = wide(q.t, 12) / 2; labels.push(put(Math.max(X0 + l + 2, Math.min(X0 + col - l - 2, lx)), ly + 4, q.t, 'cond' + (q.hot ? ' hot' : ''), 'middle')); }
      });
      m.states.forEach((x, i) => {
        const [px, py] = P[i];
        if (i === 0 && s.beat == null) {   // where it stands when the power comes on
          const t = (n === 1 ? -90 : -150) * Math.PI / 180, f = r + (big ? 26 : 16), ex = px + Math.cos(t) * f, ey = py + Math.sin(t) * f;
          out.push(line(`M${round(ex)} ${round(ey)} L${round(px + Math.cos(t) * (r + 5))} ${round(py + Math.sin(t) * (r + 5))}`, 'way start', ' marker-end="url(#vh-tip)"'), dot(ex, ey, 2.6, 'startdot'));
          if (big) out.push(put(ex - (n === 1 ? 0 : 6), ey + (n === 1 ? -7 : 4), T('pic.start'), 'sub', n === 1 ? 'middle' : 'end'));
        }
        out.push(dot(px, py, r, 'state' + (x.on ? ' on' : '')), put(px, py + (r > 12 ? 5 : 4.2), x.v, 'draw' + (x.on ? ' on' : '') + (r < 12 ? ' small' : ''), 'middle'), put(px, over[i] ? py - r - 5 : py + r + 13, x.t, 'who' + (x.on ? ' on' : ''), 'middle'));
      });
      out.push(...labels);
    });
    // the curve
    const N = s.want.length, x0 = 6 + 2 * col + (big ? 30 : 16), x1 = W - (big ? 18 : 8), y1 = H - (big ? 50 : 40), y0 = big ? 40 : s.film ? 50 : 29, w = (x1 - x0) / N, max = Math.max(3, ...s.want, ...(s.got || []));
    const Y = (v) => y1 - (y1 - y0) * v / max, stair = (l) => l.map((v, i) => `${i ? 'L' : 'M'}${round(x0 + i * w)} ${round(Y(v))} H${round(x0 + (i + 1) * w)}`).join(' ');
    const upTo = s.got && s.beat != null ? s.beat + 1 : 0, wrong = s.got ? s.want.findIndex((v, i) => i < upTo && v !== s.got[i]) : -1;
    const head = '“' + s.name + '”', beat = s.beat == null ? '' : T('pic.beat', { k: s.beat + 1 }), hx = big ? x0 : x0 - 12;
    out.push(put(hx, big ? 21 : 16, head, 'name'));
    if (s.film) s.go = { l: hx, r: W - x1, y: big ? 16 : 33 };   // on a phone in a line of its own: the name of a day can be long
    else if (beat && wide(head, 13) + wide(beat, 12) + 8 < x1 - hx) out.push(put(x1, big ? 21 : 16, beat, 'sub', 'end'));
    for (let v = 0; v <= max; v++) out.push(line(`M${round(x0)} ${round(Y(v))} H${round(x1)}`, 'grid'), max < 5 || v % 2 === 0 ? put(x0 - 5, Y(v) + 4, v, 'axis', 'end') : '');
    s.near.forEach((v, i) => out.push(box(x0 + i * w + 1, y1 + 6, w - 2, 8, v ? 'near' : 'far', 2)));
    if (wrong >= 0) out.push(box(x0 + wrong * w, y0 - 5, w, y1 - y0 + 10, 'badcol', 3));
    else if (s.beat != null) out.push(box(x0 + s.beat * w, y0 - 5, w, y1 - y0 + 10, 'nowcol', 3));
    out.push(line(stair(s.want) + ` V${round(y1)} H${round(x0)} Z`, 'wantfill'), line(stair(s.want), 'want'));
    if (upTo) out.push(line(stair(s.got.slice(0, upTo)), 'got'));
    if (wrong >= 0) out.push(dot(x0 + (wrong + 0.5) * w, Y(s.got[wrong]), 4, 'baddot'));
    let lx = hx; const ly = H - (big ? 12 : 9);
    [['near', T('pic.near')], ['want', T('pic.want')], ['got', T('pic.got')]].forEach(([k, t]) => { out.push(k === 'near' ? box(lx, ly - 8, 9, 7, 'near', 2) : line(`M${round(lx)} ${ly - 4} h10`, k), put(lx + 13, ly, t, 'sub')); lx += 13 + wide(t, 12) + (big ? 16 : 5); });
    return svg(W, H, out.join(''), head);
  }

  /** vhdl-3: six sealed boards, and twelve beats of the board that matters. Before a run the 规格书 stands under the boards (jurySpec). */
  function jury(s, W, H, spec) {
    const big = W >= 600, out = [], gap = big ? 12 : 5, x0 = big ? 14 : 7, top = big ? 34 : 24, bw = (W - 2 * x0 - 5 * gap) / 6, tall = big || (H > 180 && !s.wave), bh = big ? (s.wave ? 62 : spec ? 78 : 150) : tall ? 58 : 44;
    out.push(put(x0, big ? 22 : 16, T('pic.boards'), 'name'));
    if (s.beat != null) out.push(put(W - x0, big ? 22 : 16, T('pic.beats', { n: s.beat }), 'count', 'end'));
    if (spec && H < 156) return svg(W, H, out.join(''), T('pic.boards'));   // a small phone: the rules need the room
    s.boards.forEach((b, i) => {
      const x = x0 + i * (bw + gap), good = b.mark === 'ok' || b.mark === 'caught', cls = !b.mark ? '' : good ? ' ok' : ' no', cy = top + (big ? (bh > 70 ? 32 : 25) : tall ? 21 : 16);
      out.push(box(x, top, bw, bh, 'board' + cls, 7));
      out.push(box(x + bw / 2 - (big ? 17 : 12), cy - (big ? 14 : 11), big ? 34 : 24, big ? 28 : 22, 'mini', 3));
      [-1, 1].forEach((d) => [-1, 0, 1].forEach((k) => out.push(line(`M${round(x + bw / 2 + d * (big ? 17 : 12))} ${round(cy + k * (big ? 8 : 6))} h${d * (big ? 7 : 5)}`, 'legs'))));
      out.push(put(x + bw / 2, cy + (big ? 6 : 5), b.n, 'num', 'middle'));
      if (b.mark) out.push(at(x + bw - (big ? 13 : 9), top + (big ? 13 : 9), (good ? tick : cross), big ? 1.1 : 0.85));
      out.push(put(x + bw / 2, top + bh - (big ? 6 : 5), b.mark ? T('mark.' + b.mark) : T('board.n', { n: b.n }), 'sub' + cls, 'middle'));
    });
    if (s.wave) {
      const v = s.wave, y0 = top + bh + (big ? 22 : 19), lab = big ? 52 : 42, X = x0 + lab, w = (W - x0 - X) / 12, rows = v.rows.filter((r) => H > 165 || r.id !== 'LINK'), h = (H - 5 - y0) / rows.length;
      out.push(put(x0, y0 - (big ? 6 : 4), v.t, 'strong'), put(X, y0 - (big ? 6 : 4), T('pic.beat', { k: v.from }), 'sub'), put(W - x0, y0 - (big ? 6 : 4), T('pic.beat', { k: v.from + 11 }), 'sub', 'end'));
      if (v.bad != null) out.push(box(X + v.bad * w, y0 - 1, w, h * rows.length + 2, 'badcol', 3));
      rows.forEach((r, k) => {
        const y = y0 + k * h, bar = /^(RST|LINK|JIT|DOOR)$/.test(r.id), mid = y + h / 2 + 4.2;
        out.push(put(x0, mid, r.t, 'sub'));
        r.v.forEach((t, i) => {
          if (!bar) { out.push(put(X + (i + 0.5) * w, mid, t || '·', t ? 'cell' : 'cell none', 'middle')); return; }
          out.push(t === '1' ? box(X + i * w + 0.5, y + 2, w - 1, h - 4, 'hi' + (r.id === 'RST' || r.id === 'JIT' ? ' mishap' : ''), 2) : line(`M${round(X + i * w)} ${round(y + h - 3)} h${round(w)}`, 'lo'));
        });
      });
    }
    return svg(W, H, out.join(''), T('pic.boards'));
  }

  /** vhdl-4: two sides of one module, two books, two lamps; the wires are those of the port map. */
  function books(s, W, H) {
    const big = W >= 600, out = [], bw = big ? 176 : 114, mid = W / 2, X = [big ? 74 : 32, W - (big ? 74 : 32) - bw], top = big ? 34 : 24, ph = big ? 58 : 36, pw = (bw - 12) / 3;
    const ch = big ? 40 : 26, cy = H - ch - (big ? 12 : 7), cxs = X.map((x) => x + bw / 2), low = top + ph + 10;
    const name = ['one', 'two'], lx = [big ? 38 : 16, W - (big ? 38 : 16)], ly = top + ph / 2 + 5;
    // the wires of the port map, behind everything: the own book is written from below, the other's book is read across the middle
    const wire = (row, draw) => (s.wires[row] || []).forEach((net, i) => { if (net) draw(i, /1$/.test(net) ? 0 : 1); });
    const inner = (k, f) => cxs[k] + (k ? -1 : 1) * bw * f, tip = (k) => ` marker-end="url(#vh-tip${k})"`;
    wire(0, (i, k) => {
      const x = inner(k, 0.36), y = cy + ch * (i ? 0.3 : 0.7);
      out.push(line(i === k ? `M${round(x)} ${low} V${round(cy - 5)}` : `M${round(x)} ${low} C${round(x)} ${round(y)} ${round(x + (k ? -1 : 1) * (big ? 60 : 16))} ${round(y)} ${round(i ? X[1] - 5 : X[0] + bw + 5)} ${round(y)}`, 'look', tip('')));
    });
    wire(1, (i, k) => {
      const x = inner(k, -0.3), x1 = inner(i, -0.3), h = (cy - low) * 0.5;
      out.push(line(`M${round(x1)} ${round(cy)} C${round(x1)} ${round(cy - h)} ${round(x)} ${round(low + h)} ${round(x)} ${round(low + 5)}`, 'write', tip('hot')));
    });
    wire(2, (i, k) => {
      const x = lx[k], y = cy + ch / 2, x1 = X[i] + (i ? bw : 0), up = round(ly + (big ? 22 : 14)), cls = 'alarm' + (s.books[k].red ? ' on' : '');
      out.push(line(i === k ? `M${round(x1)} ${round(y)} H${round(x + (i ? -8 : 8))} Q${round(x)} ${round(y)} ${round(x)} ${round(y - 8)} V${up}` : `M${round(cxs[i])} ${round(cy + ch)} v3 H${round(x + (k ? -6 : 6))} Q${round(x)} ${round(cy + ch + 3)} ${round(x)} ${round(cy + ch - 6)} V${up}`, cls));
    });
    s.books.forEach((b, i) => {
      const x = X[i];
      out.push(put(x + 2, top - (big ? 11 : 7), b.t, 'name'));
      if (b.hit) out.push(put(x + bw - 2, top - (big ? 11 : 7), T('pic.hit'), 'no strong', 'end'));
      out.push(box(x, top - 3, bw, ph + 10, 'cover' + (b.hit ? ' hit' : ''), 6));
      b.pages.forEach((p, k) => {
        const px = x + 4 + k * (pw + 2), w = pw - 0.5, c = px + w / 2, y = top + 2;
        out.push(box(px, y, w, ph, 'page' + (b.bad[k] ? ' no' : ''), 3), line(`M${round(px + 5)} ${round(y + ph - (big ? 11 : 7))} H${round(px + w - 5)}`, 'rule'), put(c, y + ph / 2 + (big ? 6 : 4), p, 'val' + (b.bad[k] ? ' no' : ''), 'middle'));
        if (b.bad[k]) out.push(line(`M${round(c - 13)} ${round(y + ph / 2 + 6)} L${round(c + 13)} ${round(y + ph / 2 - 6)}`, 'strike'));
      });
      const say = !b.wrong ? '' : b.red ? T('pic.dark') : T('pic.light');   // the lamp the complaint is about: what it should do
      out.push(b.red ? dot(lx[i], ly, (big ? 17 : 11) * 1.7, 'glow red') : '', dot(lx[i], ly, big ? 17 : 11, 'lamp red' + (b.red ? ' on' : '') + (say ? ' wrong' : '')));
      if (big || !say) out.push(put(lx[i], ly - (big ? 26 : 17), T('side.' + (i + 1)), 'sub', 'middle'));
      if (say) out.push(put(lx[i], ly - (big ? 42 : 18), say, 'no strong', 'middle'), at(lx[i] + (big ? 13 : 8), ly + (big ? 13 : 9), dot(0, 0, 7, 'badge no') + cross, big ? 1.1 : 0.9));
      out.push(box(x, cy, bw, ch, 'chip', 6), put(cxs[i], cy + ch / 2 + 5, T('head.' + name[i]), big ? 'port' : 'port small', 'middle'));
    });
    // the beat in the middle: what happens, and the two keys
    const ew = big ? 168 : 74, ex = mid - ew / 2, eh = big ? 62 : 42, e = s.event;
    if (s.film) s.go = { l: X[0] + bw / 2, r: X[0] + bw / 2, y: top - (big ? 16 : 11) };
    else out.push(put(mid, top - (big ? 11 : 7), s.beat == null ? T('pic.event') : T('pic.beat', { k: s.beat + 1 }), 'sub', 'middle'));
    out.push(box(ex, top - 3, ew, eh, 'event' + (e && e.logged ? ' on' : ''), 7));
    if (e) out.push(put(e.n ? mid - (big ? 14 : 11) : mid, top + eh / 2 + 2, e.t, 'what' + (e.logged ? ' on' : ''), 'middle'), e.n ? put(mid + (big ? 26 : 18), top + eh / 2 + 3, e.n, 'ev' + (e.logged ? ' on' : ''), 'middle') : '');
    else out.push(put(mid, top + eh / 2 + 2, T('none'), 'sub', 'middle'));
    if (e && e.logged) s.books.forEach((b, i) => { const a = i ? ex + ew : ex, z = i ? X[1] : X[0] + bw; if (Math.abs(z - a) > 12) out.push(line(`M${round(a)} ${round(top + 16)} H${round(z + (i ? -4 : 4))}`, 'pen', ' marker-end="url(#vh-tiphot)"')); });
    s.keys.forEach((on, i) => {
      const kx = mid + (i ? 1 : -1) * (big ? 44 : 20), ky = top + eh + (big ? 24 : 15);
      out.push(at(kx, ky, `<g class="key${on ? ' on' : ''}"><circle cx="-9" cy="0" r="5.4"/><path d="M-3.6 0 H12 M7 0 V5 M11.4 0 V4"/></g>`, big ? 1.25 : 1), put(kx, ky + (big ? 23 : 17), big ? T('pic.key', { n: i + 1 }) : '', 'sub' + (on ? ' on' : ''), 'middle'));
    });
    return svg(W, H, out.join(''), s.name || T('book.1'));
  }
  const DRAW = { chip, rings, jury, books };

  // ------------------------------------------------------------------ the stage
  const ICON = { up: 'M10 16 V5 M5 9.5 L10 4.5 L15 9.5', down: 'M10 4 V15 M5 10.5 L10 15.5 L15 10.5' };
  const icon = (k) => `<svg viewBox="0 0 20 20" aria-hidden="true"><path d="${ICON[k]}"/></svg>`;
  const mono = (t) => (/^[\x20-\x7e]*$/.test(t) ? ' m' : '');

  function mount(host, level, api) {
    const box = node('vh vh-' + level.task), pic = node('vh-pic'), desk = node('vh-desk'), cards = node('vh-cards'), strip = node('vh-strip');
    pic.dataset.target = 'pic'; strip.dataset.target = 'strip'; desk.dataset.target = 'cards';   // 'cards': the cards with their strip; a bubble about them keeps off both
    desk.append(cards, strip); box.append(pic, desk);
    host.append(box);
    let work = E.tidy(level, level.start), sel = null, bad = null, board = 0, test = 2, shown = null, film = null, drawn = 0, size = [0, 0], run = null;

    // ---- the room: classes for the style sheet, and how high the picture is
    function measure() {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h || (w === size[0] && h === size[1])) return false;
      size = [w, h];
      const big = w >= 600, low = h < 285 || (big && h < 340), tall = !big && h >= 520;
      box.className = `vh vh-${level.task}${big ? ' wide' : ''}${low ? ' low' : ''}${tall ? ' tall' : ''}`;
      const ph = low ? 0 : h < 355 ? 116 : big ? Math.max(150, Math.min(level.task === 'bench' ? 224 : 206, Math.round(h * 0.3))) : tall ? Math.min(level.task === 'bench' ? 194 : 178, Math.round(h * (level.task === 'bench' ? 0.325 : 0.285))) : level.task === 'states' ? 146 : level.task === 'bench' ? Math.min(160, Math.round(h * 0.38)) : 130;
      pic.style.height = ph + 'px';
      return true;
    }

    // ---- the picture
    function drawPic(result, frame) {
      const W = size[0], H = pic.clientHeight || parseInt(pic.style.height, 10) || 0;
      if (!W || !H) { pic.replaceChildren(); return null; }
      const s = E.scene(level, work, result || null, frame || (result ? null : { board, test }));
      const spec = s.kind === 'jury' && !s.wave && !result ? level.spec || [] : null;
      s.film = !!film;
      pic.innerHTML = DRAW[s.kind](s, W, H, spec) + (spec ? `<ol class="vh-spec">${spec.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : '') + (s.go ? stepper(s) : '');
      return s;
    }
    /** ‹ 第 7 拍 ›: the beats of the last run, one by one. What goes wrong in a beat was often done in the one before it. Each button is as high as the
     *  picture and reaches to the middle, so that a finger finds it; the drawing says where the line stands (s.go). */
    function stepper(s) {
      const btn = (d, label, path) => `<button type="button" class="vh-go" data-go="${d}" aria-label="${esc(label)}"${film.list[film.i + d] ? '' : ' disabled'}><svg viewBox="0 0 16 16" aria-hidden="true"><path d="${path}"/></svg></button>`;
      return `<div class="vh-film${film.i === film.list.length - 1 && film.result.at ? ' bad' : ''}" style="left:${round(s.go.l)}px;right:${round(s.go.r)}px;--y:${round(s.go.y)}px">${btn(-1, T('pic.prev'), 'M10 3 5 8l5 5')}<output>${esc(T('pic.beat', { k: s.beat + 1 }))}</output>${btn(1, T('pic.next'), 'M6 3l5 5-5 5')}</div>`;
    }
    function step(d) {
      if (!film || !film.list[film.i + d]) return;
      film.i += d; shown = [film.result, film.list[film.i]];
      api.sound('tick-soft'); drawPic(shown[0], shown[1]);
      const e = pic.querySelector(`.vh-go[data-go="${d}"]:not(:disabled)`) || pic.querySelector('.vh-go:not(:disabled)');
      if (e) e.focus({ preventScroll: true });
    }

    // ---- the cards
    const isSel = (b, r, s) => !!sel && sel.block === b && sel.row === r && (s == null || sel.slot === s);
    const isBad = (b, r, s) => !!bad && bad.block === b && bad.row === r && (s == null || bad.slot === s);
    const word = (b, r, c) => {
      const cls = (isSel(b, r, c.s) ? ' on' : '') + (isBad(b, r, c.s) ? ' bad' : '') + (c.t === T('none') || c.t === T('name.ask') ? ' empty' : '') + mono(c.t);
      return { cls, data: `data-s="${c.s}" data-target="cell:${b}.${r}.${c.s}"` };
    };
    function rowHtml(b, row, r) {
      const cls = `vh-row${isSel(b.id, r) ? ' on' : ''}${isBad(b.id, r) ? ' bad' : ''}`, data = `data-b="${b.id}" data-r="${r}" data-target="row:${b.id}.${r}"`;
      if (b.kind === 'table') {
        const labels = {}; E.slots(level, work, b.id, r).forEach((s) => { labels[s.s] = s.label; });
        return `<div class="${cls} vh-grid" ${data}>` + row.cells.map((c) => { if (!c.s) return `<span class="vh-fix${mono(c.t)}">${esc(c.t)}${c.note ? `<small>${esc(c.note)}</small>` : ''}</span>`; const w = word(b.id, r, c); return `<button type="button" class="vh-cell${w.cls}" ${w.data} aria-label="${esc(labels[c.s] + ' ' + c.t)}" aria-pressed="${isSel(b.id, r, c.s)}">${esc(c.t)}</button>`; }).join('') + '</div>';
      }
      const own = b.id === 'body', note = isSel(b.id, r) ? row.note : '', say = row.cells.map((c) => c.t).join(' ') + (note ? ' ' + note : '');
      return `<div class="${cls} vh-code" ${data} role="button" tabindex="0" aria-pressed="${isSel(b.id, r)}" aria-label="${esc(say)}"><span class="vh-say">`
        + row.cells.map((c) => { if (!c.s) return `<span class="vh-k${mono(c.t)}${c.t === ';' ? ' end' : ''}">${esc(c.t)}</span>`; const w = word(b.id, r, c); return `<span class="vh-w${w.cls}" ${w.data}>${esc(c.t)}</span>`; }).join('')
        + `</span>${!own && row.code ? `<code>${esc(row.code).replace(') or ', ')<br>or ')}</code>` : ''}${note ? `<small class="vh-note">${esc(note)}</small>` : ''}</div>`;
    }
    function drawCards() {
      const y = cards.scrollTop;
      cards.innerHTML = E.blocks(level, work).map((b) => `<section class="vh-block b-${b.id}" data-target="block:${b.id}"><h3${isBad(b.id, null) ? ' class="bad"' : ''}>${esc(b.title)}${b.caption ? `<small>${esc(b.caption)}</small>` : ''}</h3>`
        + (b.heads ? `<div class="vh-heads vh-grid" aria-hidden="true">${b.heads.map((t) => `<span>${esc(t)}</span>`).join('')}</div>` : '')
        + b.rows.map((r, i) => rowHtml(b, r, i)).join('')
        + (!b.rows.length ? `<p class="vh-empty">${esc(T('block.empty'))}</p>` : '')
        + (b.add.length ? `<div class="vh-add">${b.add.map((a) => `<button type="button" class="vh-plus" data-add="${a.f}" data-b="${b.id}" data-target="add:${b.id}.${a.f}" title="${esc(a.note)}"${b.full ? ' disabled' : ''}><i>＋</i>${esc(a.t)}</button>`).join('')}${b.full ? `<span class="vh-full">${esc(b.full)}</span>` : ''}</div>` : '') + '</section>').join('');
      cards.scrollTop = y;
    }

    // ---- the strip
    function drawStrip() {
      const x = [...strip.querySelectorAll('.vh-words, .vh-opts')].map((e) => e.scrollLeft);
      const b = sel && E.blocks(level, work).find((q) => q.id === sel.block);
      if (!b) { strip.className = 'vh-strip none'; strip.innerHTML = `<p>${esc(T('strip.none'))}</p>`; room(); return; }
      const words = E.slots(level, work, sel.block, sel.row), n = b.rows.length;
      const last = sel.block === 'A' || sel.block === 'B' ? n === 1 : false;
      const btn = (what, inner, label, off) => `<button type="button" class="vh-act" data-act="${what}" aria-label="${esc(label)}" title="${esc(label)}"${off ? ' disabled' : ''}>${inner}</button>`;
      const acts = !b.add.length ? '' : `<div class="vh-acts">${btn('up', icon('up'), T('up'), sel.row === 0)}${btn('down', icon('down'), T('down'), sel.row === n - 1)}${btn('cut', esc(T('cut')), T('cut'), last)}</div>`;
      let opts = '';
      const o = sel.slot && E.options(level, work, sel);
      if (o && o.kind === 'number' && o.max - o.min > 5) {
        const t = b.rows[sel.row].cells.find((c) => c.s === sel.slot).t;
        opts = `<button type="button" class="vh-op by" data-by="-1" aria-label="${esc(T('less'))}"${o.v <= o.min ? ' disabled' : ''}>−</button><output class="vh-num">${esc(t)}</output><button type="button" class="vh-op by" data-by="1" aria-label="${esc(T('more'))}"${o.v >= o.max ? ' disabled' : ''}>＋</button>`;
      } else if (o) {
        const list = o.kind === 'pick' ? o.list : Array.from({ length: o.max - o.min + 1 }, (q, i) => ({ v: o.min + i, t: String(o.min + i) }));
        opts = list.map((q, i) => `<button type="button" class="vh-op${mono(q.t)}${q.v === o.v ? ' on' : ''}" data-pick="${i}" aria-pressed="${q.v === o.v}">${esc(q.t)}${q.note ? `<small>${esc(q.note)}</small>` : ''}</button>`).join('');
        strip.list = list;
      }
      strip.className = 'vh-strip' + (acts ? ' acts' : '');
      strip.innerHTML = `<div class="vh-words">${words.map((w) => `<button type="button" class="vh-sw${w.s === sel.slot ? ' on' : ''}" data-word="${w.s}" aria-label="${esc(w.label + ' ' + w.t)}" aria-pressed="${w.s === sel.slot}"><small>${esc(w.label)}</small><b class="${mono(w.t).trim()}">${esc(w.t)}</b></button>`).join('')}</div>${acts}<div class="vh-opts" data-target="opts">${opts}</div>`;
      strip.querySelectorAll('.vh-words, .vh-opts').forEach((e, i) => { e.scrollLeft = x[i] || 0; });
      ['.vh-sw.on', '.vh-op.on'].forEach((q) => reveal(strip.querySelector(q)));
      edges(); room();
    }
    /** How high the strip is now: the red card of the frame stands on it (stage-vhdl.css). */
    function room() { const w = host.closest('.canvas-wrap'); if (w) w.style.setProperty('--vh-strip', strip.offsetHeight + 'px'); }
    /** Bring an element into the sight of the box it scrolls in, and no other box. */
    function reveal(e, lead) {
      const p = e && e.closest('.vh-words, .vh-opts, .vh-cards');
      if (!p) return;
      const a = e.getBoundingClientRect(), b = p.getBoundingClientRect(), m = lead || 8;
      if (p === cards) p.scrollTop += a.bottom > b.bottom - m ? a.bottom - b.bottom + m : a.top < b.top + m ? a.top - b.top - m : 0;
      else p.scrollLeft += a.right > b.right - 24 ? a.right - b.right + 24 : a.left < b.left + 24 ? a.left - b.left - 24 : 0;
    }
    /** A row of the strip that goes on to a side fades out there. */
    function edges() {
      strip.querySelectorAll('.vh-words, .vh-opts').forEach((e) => { const max = e.scrollWidth - e.clientWidth; e.classList.toggle('more-l', max > 1 && e.scrollLeft > 1); e.classList.toggle('more-r', max > 1 && e.scrollLeft < max - 1); });
    }
    strip.addEventListener('scroll', edges, true);

    function draw() {
      drawn++;
      const f = document.activeElement, key = f && box.contains(f) ? ['data-target', 'data-word', 'data-pick', 'data-act', 'data-by'].map((k) => [k, f.getAttribute(k)]).find((k) => k[1]) : null;
      drawCards(); drawStrip();
      if (key) { const e = [...box.querySelectorAll(`[${key[0]}]`)].find((x) => x.getAttribute(key[0]) === key[1]); if (e && e !== document.activeElement) e.focus({ preventScroll: true }); }
    }
    const rest = () => { shown = film = null; drawPic(null, null); };

    // ---- what a tap does
    /** Choose a card, or a word of it. Without a word: the one that was chosen before if this card has it, else its first. */
    function choose(block, row, slot) {
      const names = E.slots(level, work, block, row).map((s) => s.s);
      sel = { block, row, slot: names.includes(slot) ? slot : sel && names.includes(sel.slot) ? sel.slot : names[0] || null };
      if (level.task === 'socket' && /^b\d$/.test(sel.slot || '') && +sel.slot[1] - 1 !== board) { board = +sel.slot[1] - 1; if (!shown) rest(); }   // the picture goes to the board that is being wired
    }
    function change(op, merge) {
      const r = E.edit(level, work, op), before = drawn;
      if (op.do !== 'set') { sel = null; if (r.at) { work = r.work; choose(r.at.block, r.at.row, op.do === 'add' ? null : undefined); } }
      api.set(r.work, merge ? { merge } : undefined);   // the frame answers with update(), which draws
      if (drawn === before) draw();
      if (op.do !== 'set' && sel) reveal(cards.querySelector(`[data-target="row:${sel.block}.${sel.row}"]`), op.do === 'add' ? 60 : 8);
    }
    function tapWord(s) { sel.slot = s; api.sound('click'); draw(); }
    function pick(v, merge) { change({ do: 'set', block: sel.block, row: sel.row, slot: sel.slot, v }, merge); }
    box.addEventListener('click', (ev) => {
      const t = ev.target.closest('button, .vh-code, .vh-row');
      if (!t || t.disabled || !box.contains(t)) return;
      const d = t.dataset;
      if (d.go) return step(+d.go);
      if (d.add) { api.sound('place'); change({ do: 'add', block: d.b, f: d.add, after: sel && sel.block === d.b ? sel.row : null }); return; }
      if (d.word) return tapWord(d.word);
      if (d.pick) { api.sound('click'); return pick(strip.list[+d.pick].v); }
      if (d.by) { const o = E.options(level, work, sel); api.sound('click'); return pick(Math.max(o.min, Math.min(o.max, o.v + +d.by)), `${sel.block}.${sel.row}.${sel.slot}`); }
      if (d.act) { api.sound(d.act === 'cut' ? 'delete' : 'click'); change(d.act === 'cut' ? { do: 'cut', block: sel.block, row: sel.row } : { do: 'move', block: sel.block, row: sel.row, by: d.act === 'up' ? -1 : 1 }); return; }
      const row = t.closest('.vh-row');
      if (!row) return;
      let slot = d.s;
      if (!slot && row.classList.contains('vh-code') && ev.clientX) slot = nearest(row, ev.clientX, ev.clientY);
      api.sound('click');
      choose(row.dataset.b, +row.dataset.r, slot);
      draw();
      reveal(cards.querySelector('.vh-row.on'));
    });
    /** The word of a statement a finger meant: the one within 14 px of it. The statement as a whole is the target, so small words are no trouble. */
    function nearest(row, x, y) {
      let best = null, d0 = 14;
      row.querySelectorAll('.vh-w').forEach((w) => { const r = w.getBoundingClientRect(), d = Math.hypot(Math.max(r.left - x, 0, x - r.right), Math.max(r.top - y, 0, y - r.bottom)); if (d < d0) { d0 = d; best = w.dataset.s; } });
      return best;
    }
    box.addEventListener('keydown', (ev) => { if ((ev.key === 'Enter' || ev.key === ' ') && ev.target.classList && ev.target.classList.contains('vh-code')) { ev.preventDefault(); ev.target.click(); } });

    // ---- a run
    function stop() { if (!run) return; const r = run; run = null; clearTimeout(r.timer); clearTimeout(r.off); light([]); r.done(); }
    function light(lit) {
      cards.querySelectorAll('.vh-row.lit').forEach((e) => e.classList.remove('lit'));
      lit.forEach((q) => { const e = cards.querySelector(`[data-target="row:${q.block}.${q.row}"]`); if (e) e.classList.add('lit'); });
    }
    function play(result, ms) {
      stop();
      const where = result.at;
      if (where && where.block) {   // a compiler's complaint: nothing has run, the card says it
        bad = where;
        if (where.row != null) { sel = null; choose(where.block, where.row, where.slot); } else sel = null;
        draw(); rest();
        const e = cards.querySelector(where.row != null ? '.vh-row.bad' : `[data-target="block:${where.block}"]`);
        cards.classList.add('room');   // the red card will cover the end of the list: the card it is about goes to the top
        if (e) { cards.scrollTop += e.getBoundingClientRect().top - cards.getBoundingClientRect().top - 8; if (ms) { e.classList.add('shake'); setTimeout(() => e.classList.remove('shake'), 400); } }
        return Promise.resolve();
      }
      if (where && level.task === 'states' && level.tests[where.row]) test = where.row;
      const F = E.frames(level, work, result), quick = !ms || calm();
      film = null;
      if (!F.length) return Promise.resolve();
      /** The last picture stays; where time passes from picture to picture the player can go back from it. */
      const end = () => { if (F.length > 1 && /^(states|books)$/.test(level.task)) film = { result, list: F, i: F.length - 1 }; shown = [result, F[F.length - 1]]; drawPic(shown[0], shown[1]); };
      if (quick) { end(); return Promise.resolve(); }
      const step = Math.min(110, ms / F.length);
      return new Promise((ok) => {
        const me = run = { done: ok, timer: 0, off: 0 };
        const t0 = performance.now();
        const go = (i) => {
          if (run !== me) return;
          if (i >= F.length) { run = null; light([]); end(); ok(); return; }
          shown = [result, F[i]];
          const s = drawPic(result, F[i]);
          light((s && s.lit) || []);   // all of them at once: that is what the tier is about
          if (i % 2 === 0) api.sound('tick-soft');
          me.off = setTimeout(() => light([]), step * 0.6);
          let n = i + 1;   // a slow phone leaves pictures out, never the last one
          while (n < F.length - 1 && performance.now() - t0 > (n + 1) * step) n++;
          me.timer = setTimeout(() => go(n), Math.max(0, t0 + n * step - performance.now()));
        };
        go(0);
      });
    }

    function update(next) {
      stop();
      work = E.tidy(level, next);
      bad = null; cards.classList.remove('room');
      if (sel) { const l = work[sel.block]; if (!l || !l[sel.row]) sel = null; else choose(sel.block, sel.row, sel.slot); }
      measure(); draw(); rest();
    }
    function resize() { if (measure()) { draw(); if (shown) drawPic(shown[0], shown[1]); else rest(); } }
    const watch = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null;
    if (watch) watch.observe(host);

    /** The element a bubble points at. A cell that is chosen hands over to the choices in the strip; a step about several cells goes from one to the next.
     *  The frame asks again and again but brings a target into sight only when its step begins: every further cell is brought into sight here, once each,
     *  and after that the list is the player's to scroll. */
    let asked = '';
    function target(name) {
      const m = /^cell:(\w+)\.(\d+)\.(\w+)$/.exec(name), find = (q) => [...box.querySelectorAll('[data-target]')].find((e) => e.dataset.target === q) || null;
      if (m) {
        const now = (level.tutorial || []).find((s) => s.target === name), c = (now && /^work:/.test(now.until) && E.todo(level, work, now.until.slice(5))) || { block: m[1], row: +m[2], slot: m[3] };
        const cell = `cell:${c.block}.${c.row}.${c.slot}`, e = find(cell);
        if (cell !== asked) { asked = cell; reveal(e); }
        return isSel(c.block, c.row, c.slot) ? strip.querySelector('.vh-opts') || strip : e;
      }
      asked = '';
      if (name === 'pic' && !pic.clientHeight) return desk;
      return find(name);
    }
    measure(); draw(); rest();
    return { update, play, target, resize, destroy() { stop(); if (watch) watch.disconnect(); const w = host.closest('.canvas-wrap'); if (w) w.style.removeProperty('--vh-strip'); host.replaceChildren(); } };
  }

  // ------------------------------------------------------------------ the tests in the 任务 panel
  function sheet(host, level) {
    const mark = (ok) => `<span class="vh-m ${ok == null ? '' : ok ? 'ok' : 'no'}">${ok == null ? '' : ok ? '✓' : '✕'}</span>`;
    return {
      update(work, result) {
        let s;
        try { s = E.sheet(level, E.tidy(level, work), result); } catch (e) { host.replaceChildren(); return; }
        const cls = (r) => (r.ok == null ? '' : r.ok ? ' ok' : ' no');
        host.innerHTML = (s.spec ? `<div class="sec-h"><span class="pad"></span>${esc(T('pic.spec'))}</div><ol class="vh-list">${s.spec.map((t) => `<li>${esc(t)}</li>`).join('')}</ol>` : '')
          + `<div class="sec-h"><span class="pad"></span>${esc(T('sheet.title'))}</div><div class="vh-sheet vh-s-${level.task}">`
          + (s.heads ? `<div class="r h">${s.heads.map((t) => `<span>${esc(t)}</span>`).join('')}<span></span></div>` : '')
          + s.rows.map((r) => {
            if (r.cells) return `<div class="r${cls(r)}">${r.cells.map((c, i) => `<span${i === r.cells.length - 1 && r.ok === false ? ' class="no"' : ''}>${esc(c)}</span>`).join('')}${mark(r.ok)}</div>`;
            const head = `<div class="t"><b>${esc(r.title)}</b>${r.lines ? '' : `<span>${esc(r.text || '')}</span>`}${mark(r.ok)}</div>`;
            return `<div class="q${cls(r)}">${head}${(r.lines || []).map((l) => `<div class="l"><span>${esc(l.t)}</span>${l.v.map((v, i) => `<i class="${i === l.bad ? 'no' : ''}">${esc(v)}</i>`).join('')}</div>`).join('')}</div>`;
          }).join('') + '</div>';
      },
    };
  }

  SPICE.Stage.view('vhdl', { mount, sheet });
})(typeof globalThis !== 'undefined' ? globalThis : this);
