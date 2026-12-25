// Orthogonal schematic routing in board coordinates. No canvas, simulation or save state.
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const PITCH = 10, STRAIGHT = 20, LOOP = 44, TURN = 32, FOOT_PENALTY = 4000;
  const key = p => p.comp + '.' + p.pin;
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const sorted = xs => Array.from(new Set(xs)).sort((a, b) => a - b);
  const axis = max => Array.from({ length: 1 + Math.floor(max / PITCH) }, (_, i) => i * PITCH);
  const gap = (x, y, r) => Math.max(r[0] - x, x - r[2], r[1] - y, y - r[3]);
  const along = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]);

  // One electrical net per connected set of *pins*. When the editor changes, the previous
  // simulation can be stale. Neither voltage nor touching another line joins two nets.
  function assignNets(pairs) {
    const find = p => {
      while (p.parent !== p) { p.parent = p.parent.parent; p = p.parent; }
      return p;
    };
    for (const { a, b } of pairs) find(b).parent = find(a);
    // Keep local return loops next to their symbol. Then lay out the short stems of
    // fan-outs and give long independent runs space for parallel lanes.
    const count = new Map();
    for (const p of pairs) {
      p.net = find(p.a).id;
      count.set(p.net, (count.get(p.net) || 0) + 1);
      p.span = Math.abs(p.a.x - p.b.x) + Math.abs(p.a.y - p.b.y);
    }
    pairs.sort((p, q) => (q.a.comp === q.b.comp) - (p.a.comp === p.b.comp)
      || count.get(q.net) - count.get(p.net)
      || (count.get(p.net) > 1 ? p.span - q.span : q.span - p.span)
      || (q.a.y + q.b.y) - (p.a.y + p.b.y));
  }

  // The open states of a search, smallest rank first: a binary heap in typed arrays that are kept between searches
  // (a big board is laid out again at every step of a drag, and one layout opens half a million states).
  const heap = {
    size: 0, id: new Int32Array(4096), g: new Float64Array(4096), rank: new Float64Array(4096),
    push(id, g, rank) {
      let i = this.size++;
      if (i === this.id.length) for (const k of ['id', 'g', 'rank']) {
        const more = new this[k].constructor(2 * i); more.set(this[k]); this[k] = more;
      }
      const ids = this.id, gs = this.g, ranks = this.rank;
      while (i > 0) {
        const up = (i - 1) >> 1;
        if (ranks[up] <= rank) break;
        ids[i] = ids[up]; gs[i] = gs[up]; ranks[i] = ranks[up]; i = up;
      }
      ids[i] = id; gs[i] = g; ranks[i] = rank;
    },
    drop() { // the first one, which the caller has read
      const ids = this.id, gs = this.g, ranks = this.rank, n = --this.size;
      const id = ids[n], g = gs[n], rank = ranks[n];
      let i = 0;
      for (;;) {
        let child = 2 * i + 1;
        if (child >= n) break;
        if (child + 1 < n && ranks[child + 1] < ranks[child]) child++;
        if (ranks[child] >= rank) break;
        ids[i] = ids[child]; gs[i] = gs[child]; ranks[i] = ranks[child]; i = child;
      }
      ids[i] = id; gs[i] = g; ranks[i] = rank;
    },
  };

  // A board has a 20-unit placement grid. Half steps leave a channel even between parts
  // one grid square apart. Also include every exact pin coordinate (IO banks can be fractional).
  class Grid {
    constructor(width, height, pins, boxes, refine) {
      const xs = refine ? refine.x.slice() : axis(width).concat(pins.map(p => p.x));
      const ys = refine ? refine.y.slice() : axis(height).concat(pins.map(p => p.y));
      if (refine) for (const v of refine.crowded) {
        const x = refine.x[v % refine.nx], y = refine.y[(v / refine.nx) | 0];
        // Add two tracks inside each adjoining 10-unit channel.
        for (const d of [-7, -3, 3, 7]) {
          if (x + d > 0 && x + d < width) xs.push(x + d);
          if (y + d > 0 && y + d < height) ys.push(y + d);
        }
      }
      this.width = width;
      this.height = height;
      this.crowded = new Set();
      this.blocked = new Set();
      this.parts = boxes.filter(b => b.foot);
      this.x = sorted(xs);
      this.y = sorted(ys);
      const nx = this.nx = this.x.length, n = nx * this.y.length;
      this.cost = new Float64Array(n);
      this.owner = new Int32Array(n * 2);   // net already using each horizontal / vertical track
      this.near = new Uint8Array(n * 2);
      this.best = new Float64Array(n * 2);
      this.prev = new Int32Array(n * 2);
      for (const { body, foot, label } of boxes) {
        // Preserve a way out for old saves with overlapping footprints. Entering a symbol is
        // costlier than going around the entire board, even if that takes several extra bends.
        const area = foot || label;
        for (let j = 0; j < this.y.length; j++) {
          const y = this.y[j];
          if (y < area[1] - 20 || y > area[3] + 20) continue;
          for (let i = 0; i < nx; i++) {
            const x = this.x[i], d = gap(x, y, area);
            if (d >= 20) continue;
            const fee = label ? (d <= 1 ? 34 : d < 8 ? 3 : 0)
              : gap(x, y, body) <= 2 ? 1000000 : d <= 1 ? FOOT_PENALTY : d < 9 ? 65 : d < 15 ? 6 : 1;
            const v = j * nx + i;
            this.cost[v] = Math.max(this.cost[v], fee);
          }
        }
      }
      for (const p of pins) {
        p.v = this.y.indexOf(p.y) * nx + this.x.indexOf(p.x);
        this.cost[p.v] = 500000; // only its own routes can end here
      }
    }

    canRefine() {
      if (!this.crowded.size) return false;
      // During a drag two parts can overlap. More tracks cannot open a channel there.
      const moving = this.parts.filter(b => !b.fixed).map(b => b.foot);
      return !moving.some((a, i) => moving.some((b, j) => j < i
        && a[0] <= b[2] && b[0] <= a[2] && a[1] <= b[3] && b[1] <= a[3]));
    }

    clearance(x, y) {
      let d = Math.min(x, y, this.width - x, this.height - y);
      for (const { foot } of this.parts) d = Math.min(d, gap(x, y, foot));
      return d;
    }

    // A floating drag end follows the pointer up to the edge of the symbol under it.
    freeEnd(x, y) {
      let v = 0, best = Infinity;
      for (let j = 0; j < this.y.length; j++) {
        const dy = this.y[j] - y;
        if (dy * dy > best) continue;
        for (let i = 0; i < this.nx; i++) {
          const dx = this.x[i] - x, k = j * this.nx + i;
          const d = dx * dx + dy * dy;
          if (d < best && this.cost[k] < FOOT_PENALTY) { best = d; v = k; }
        }
      }
      return { v, x: this.x[v % this.nx], y: this.y[Math.floor(v / this.nx)], dx: 0, dy: 0 };
    }

    // A* with separate arrival directions: being at the same point facing the other way can
    // cost an extra bend. Prefer clear, spaced channels, allowing perpendicular crossings.
    route(a, b, net, reserve) {
      const { x: xs, y: ys, nx, cost, owner, near, best, prev } = this;
      const start = a.v, goal = b.v, lead = a.comp === b.comp ? LOOP : STRAIGHT;
      if (start === goal) return [[a.x, a.y], [b.x, b.y]];
      const from = a.dx + nx * a.dy, into = -(b.dx + nx * b.dy);
      best.fill(Infinity);
      const initial = start * 2 + (a.dy ? 1 : 0);
      best[initial] = 0; prev[initial] = -1;
      heap.size = 0;
      heap.push(initial, 0, 0);
      let end;
      while (heap.size) {
        const id = heap.id[0], g = heap.g[0];
        heap.drop();
        if (g !== best[id]) continue;
        const v = id >> 1, dir = id & 1;
        if (v === goal) { end = id; break; }
        const i = v % nx, j = (v / nx) | 0, x = xs[i], y = ys[j], back = prev[id] >> 1;
        const da = Math.abs(x - a.x) + Math.abs(y - a.y), db = Math.abs(x - b.x) + Math.abs(y - b.y);
        for (let move = 0; move < 4; move++) {
          const vertical = move >> 1, sign = move & 1 ? -1 : 1;
          const at = (vertical ? j : i) + sign;
          if (at < 0 || at >= (vertical ? ys.length : nx)) continue;
          const step = vertical ? sign * nx : sign, next = v + step;
          if (next === back || next === start) continue;
          const dest = next * 2 + vertical;
          const length = vertical ? Math.abs(ys[at] - y) : Math.abs(xs[at] - x);
          let score = g + length;
          if (score >= best[dest]) continue;
          if ((v === start && step !== from) || (next === goal && into && step !== into)) score += 10000;
          if (vertical !== dir && v !== start) {
            // Leave room to see and tap a same-part loop. Give equally short doglegs a balanced shape.
            score += TURN + 5 * Math.max(0, lead - Math.min(da, into ? db : Infinity)) + 0.035 * Math.abs(da - db);
            if (owner[id] && owner[id] !== net) score += 1600; // never turn on a foreign trace
          }
          if (next !== goal) {
            score += cost[next];
            if (owner[dest] && owner[dest] !== net) score += 1800; // collinear overlap
            else if (owner[dest ^ 1] && owner[dest ^ 1] !== net) score += 35;
            else if (!owner[dest]) score += near[dest] * length;
            else if (owner[v * 2 + vertical] === net) score -= length * .45; // shared stem
          }
          if (score >= best[dest]) continue;
          best[dest] = score; prev[dest] = id;
          const dx = Math.abs((vertical ? x : xs[at]) - b.x), dy = Math.abs((vertical ? ys[at] : y) - b.y);
          heap.push(dest, score, score + dx + dy + ((vertical ? dx : dy) ? TURN : 0));
        }
      }
      const points = [];
      for (let id = end, after = -1; id >= 0; after = id, id = prev[id]) {
        const v = id >> 1, before = prev[id];
        if (after < 0 || before < 0 || ((after ^ id) & 1)) points.push([xs[v % nx], ys[(v / nx) | 0]]);
        if (reserve && before >= 0) {
          if (v !== goal && cost[v] >= FOOT_PENALTY) this.crowded.add(v);
          const dir = id & 1;
          this.mark(v, dir, net);
          this.mark(before >> 1, dir, net);
        }
      }
      return points.reverse();
    }

    mark(v, dir, net) {
      const existing = this.owner[v * 2 + dir];
      if (existing && existing !== net) {
        this.crowded.add(v);
        this.blocked.add(net);
      }
      this.owner[v * 2 + dir] = net;
      const ticks = dir ? this.x : this.y, i = dir ? v % this.nx : (v / this.nx) | 0;
      for (const sign of [-1, 1]) {
        for (let j = i + sign; j >= 0 && j < ticks.length; j += sign) {
          const d = Math.abs(ticks[i] - ticks[j]);
          if (d >= 18) break;
          const k = (v + (j - i) * (dir ? 1 : this.nx)) * 2 + dir;
          this.near[k] = Math.max(this.near[k], d < 9 ? 10 : 1);
        }
      }
    }
  }

  function segments(route) {
    const parts = [];
    for (let i = 1; i < route.points.length; i++) {
      const a = route.points[i - 1], b = route.points[i], horizontal = a[1] === b[1];
      const k = horizontal ? 0 : 1;
      parts.push({ a, b, horizontal, route, k, at: a[1 - k], lo: Math.min(a[k], b[k]),
        hi: Math.max(a[k], b[k]), jumps: [] });
    }
    return parts;
  }

  // Group contacts by position, so a shared trunk receives the same bridge on every copy.
  // Only a real branch (at least three arms in a single net) gets a junction dot.
  function contacts(horizontal, vertical, preview) {
    const hits = new Map();
    for (const h of horizontal) for (const v of vertical) {
      if (h.route === v.route || (preview && h.route !== preview && v.route !== preview)) continue;
      const x = v.at, y = h.at;
      if (x < h.lo || x > h.hi || y < v.lo || y > v.hi) continue;
      const id = x + ',' + y;
      if (!hits.has(id)) hits.set(id, { x, y, h: new Set(), v: new Set() });
      const hit = hits.get(id);
      hit.h.add(h); hit.v.add(v);
    }
    for (const { x, y, h, v } of hits.values()) {
      const a = [...h], b = [...v], first = a[0].route;
      if (a.concat(b).every(s => s.route.net === first.net)) {
        const tee = (ss, p) => ss.some(s => p > s.lo) && ss.some(s => p < s.hi);
        if (!preview && (tee(a, x) || tee(b, y))) first.dots.push([x, y]);
        continue;
      }
      // Endpoints that just touch and coincident corners are not through-crossings.
      const room = (ss, p) => Math.min(...ss.map(s => Math.min(p - s.lo, s.hi - p)));
      const rx = room(a, x), ry = room(b, y);
      if (rx <= 0 || ry <= 0) continue;
      const over = preview ? (a.some(s => s.route === preview) ? a : b) : rx >= 10 || rx >= ry ? a : b;
      for (const s of over) if (!preview || s.route === preview) {
        s.jumps.push({ x, y, horizontal: s.horizontal, pos: s.horizontal ? x : y, r: Math.min(10, rx * .8, ry * .8) });
      }
    }
  }

  // The sampled path is shared by the canvas, moving charges, selection, and the delete badge.
  // A bridge replaces its straight chord; there is no invisible wire left across the opening.
  function finish(route, grid) {
    const pts = [], cum = [];
    let len = 0;
    function line(x, y) {
      const n = pts.length;
      if (n) {
        const d = Math.hypot(x - pts[n - 1][0], y - pts[n - 1][1]);
        if (d < 1e-6) return;
        len += d;
      }
      pts.push([x, y]); cum.push(len);
    }
    const { points, parts } = route;
    const radii = points.map((p, i) => i && i < parts.length
      ? Math.max(0, Math.min(5, grid.clearance(...p), along(p, points[i - 1]) * .35, along(p, points[i + 1]) * .35)) : 0);
    for (const [i, s] of parts.entries()) {
      const k = s.k, jumps = s.jumps.sort((a, b) => a.pos - b.pos);
      for (let j = 0; j < jumps.length; j++) {
        const jump = jumps[j];
        jump.r = Math.min(jump.r, Math.max(2, grid.clearance(jump.x, jump.y) - 2));
        if (j) jump.r = Math.min(jump.r, (jump.pos - jumps[j - 1].pos) * .43);
        if (j + 1 < jumps.length) jump.r = Math.min(jump.r, (jumps[j + 1].pos - jump.pos) * .43);
        radii[i] = Math.min(radii[i], Math.abs(s.a[k] - jump.pos) - jump.r);
        radii[i + 1] = Math.min(radii[i + 1], Math.abs(s.b[k] - jump.pos) - jump.r);
      }
    }
    line(...points[0]);
    for (const [i, s] of parts.entries()) {
      const { a, b, k, horizontal, jumps } = s, sign = Math.sign(b[k] - a[k]);
      if (sign < 0) jumps.reverse();
      for (const jump of jumps) {
        const { x, y, r } = jump;
        // Normally hop up or right. Flip near a pin, another part or the board edge.
        const room = d => horizontal ? grid.clearance(x, y + d * r) : grid.clearance(x + d * r, y);
        let side = horizontal ? -1 : 1;
        const space = room(side);
        if (space < 6 && room(-side) > space) side = -side;
        for (let t = 0; t <= 16; t++) {
          const u = -sign * r * Math.cos(Math.PI * t / 16), v = side * r * Math.sin(Math.PI * t / 16);
          line(x + (horizontal ? u : v), y + (horizontal ? v : u));
          if (!t) jump.start = pts.length - 1;
        }
        jump.end = pts.length - 1;
        jump.from = cum[jump.start]; jump.to = len;
        route.jumps.push(jump);
      }
      const r = radii[i + 1];
      if (!r) { line(...b); continue; }
      const next = points[i + 2];
      const u = [b[0] - Math.sign(b[0] - a[0]) * r, b[1] - Math.sign(b[1] - a[1]) * r];
      const v = [b[0] + Math.sign(next[0] - b[0]) * r, b[1] + Math.sign(next[1] - b[1]) * r];
      for (let j = 0; j <= 4; j++) {
        const t = j / 4, l = 1 - t;
        line(l*l*u[0] + 2*t*l*b[0] + t*t*v[0], l*l*u[1] + 2*t*l*b[1] + t*t*v[1]);
      }
    }
    route.pts = pts;
    route.len = len;
    route.at = dist => {
      if (dist <= 0) return pts[0];
      if (dist >= len) return pts[pts.length - 1];
      let lo = 0, hi = pts.length - 1;
      while (hi - lo > 1) {
        const m = (lo + hi) >> 1;
        if (cum[m] < dist) lo = m; else hi = m;
      }
      const a = pts[lo], b = pts[hi], f = (dist - cum[lo]) / (cum[hi] - cum[lo]);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
    };
    route.dist2 = (x, y) => {
      let best = Infinity;
      for (let i = 1; i < pts.length; i++) {
        const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
        const dx = bx - ax, dy = by - ay;
        const t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy), 0, 1);
        best = Math.min(best, (ax + t * dx - x) ** 2 + (ay + t * dy - y) ** 2);
      }
      return best;
    };
    return route;
  }

  class WireRouter {
    constructor(scene) {
      const { boxes, wires, width, height } = scene;
      this.scene = scene;
      const pins = scene.pins.map(p => ({ ...p })); // keep the input reusable for snap previews
      this.pins = new Map();
      this.paths = new Map();
      pins.forEach((p, i) => {
        p.id = i + 1; p.parent = p;
        this.pins.set(key(p), p);
      });
      const pairs = [];
      for (const wire of wires) {
        const a = this.pins.get(key(wire.a)), b = this.pins.get(key(wire.b));
        if (a && b && a !== b) pairs.push({ a, b });
      }
      assignNets(pairs);
      for (const p of pins) while (p.parent !== p.parent.parent) p.parent = p.parent.parent;
      // Give only congested rows and columns extra tracks. If a late wire still
      // cannot leave a pin cleanly, let it claim its track before the others.
      const layOut = refine => {
        this.grid = new Grid(width, height, pins, boxes, refine);
        this.h = []; this.v = [];
        for (const { a, b, net } of pairs) {
          const route = this._path(a, b, net, true);
          this.paths.set(key(a) + '>' + key(b), route);
          for (const s of route.parts) (s.horizontal ? this.h : this.v).push(s);
        }
      };
      layOut();
      // scene.rough: one pass only (a step of a drag); this.rough: the full layout would have gone on
      this.rough = !!scene.rough && this.grid.canRefine();
      for (let retry = 0; retry < 4 && !scene.rough && this.grid.canRefine(); retry++) {
        const blocked = this.grid.blocked;
        pairs.sort((a, b) => blocked.has(b.net) - blocked.has(a.net));
        layOut(this.grid);
      }
      contacts(this.h, this.v);
      for (const route of this.paths.values()) finish(route, this.grid);
    }

    _path(a, b, net, reserve) {
      // Opposite drag directions should produce the same layout, but the length table always
      // starts at the wire's actual first pin so the electron animation can use the flow sign.
      const reverse = !!b.comp && (a.x > b.x || (a.x === b.x && a.y > b.y));
      const points = reverse ? this.grid.route(b, a, net, reserve).reverse() : this.grid.route(a, b, net, reserve);
      const path = { points, net, jumps: [], dots: [] };
      path.parts = segments(path);
      return path;
    }

    get(a, b) {
      return this.paths.get(key(a) + '>' + key(b)) || this.preview(a, b);
    }

    // A snapped wire may become a new stem or change another wire's bridges. Show the
    // same layout as the eventual drop, without changing the circuit or the saved plan.
    withWire(a, b) {
      const id = key(a) + '>' + key(b);
      if (key(a) === key(b) || this.paths.has(id) || this.paths.has(key(b) + '>' + key(a))) return this;
      if (this.proposal && this.proposal.id === id) return this.proposal.plan;
      const plan = new WireRouter({ ...this.scene, wires: this.scene.wires.concat({ a, b }) });
      this.proposal = { id, plan };
      return plan;
    }

    // The plan withWire has made for this pair, or null: the layout of the board once the wire is really there.
    proposed(a, b) {
      return this.proposal && this.proposal.id === key(a) + '>' + key(b) ? this.proposal.plan : null;
    }

    preview(from, target, x, y) {
      const a = this.pins.get(key(from));
      const last = this.last;
      if (!target && last && last.from === a && last.x === x && last.y === y) return last.path;
      const b = target ? this.pins.get(key(target)) : this.grid.freeEnd(x, y);
      if (!a || !b || a === b) return null;
      if (last && last.from === a && last.to === b.v && last.snapped === !!target) return last.path;
      const path = this._path(a, b, a.parent.id, false);
      const h = [], v = [];
      for (const s of path.parts) (s.horizontal ? h : v).push(s);
      contacts(h, this.v, path); contacts(this.h, v, path);
      this.last = { from: a, to: b.v, snapped: !!target, x, y, path: finish(path, this.grid) };
      return path;
    }
  }

  SPICE.WireRouter = WireRouter;
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
