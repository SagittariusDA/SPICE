/* SPICE：静电纪元 — paper.js: the print-out (打印纸) of the analog levels (v1.6, docs/CONTRACT.md §8 '打印纸'; the reasons are in
 * docs/DESIGN-v16-analog.md §5.2). A line printer's .PLOT: the independent variable runs down the sheet, one line for
 * one row of the test; the voltage runs across.
 *
 * SPICE.Paper = { COLORS, LINE, rowsOf, rest, lineHeight, height, layout, wrap, draw }: drawing on a 2D context, and the sizes
 * that go with it. No DOM, no state, no clock: the same arguments give the same picture. ui-analog.js owns the canvases.
 *
 *   draw(ctx, { x, y, w, h }, level, st) -> the geometry below. All of st is optional:
 *     pencil   { x: [], y: [] } the circuit as it stands (SPICE.analog.curves), or null: OUT floats, two supplies touch
 *     also     { GRID: { x, y } } the faint curves of level.plot.also
 *     live     the rows SPICE.analog.run() gave for the pencil line: it is red along the lines that fail
 *     stale    the pencil line is older than the last edit (a slow circuit is being computed): paler
 *     printed  the rows of the run as far as the printer has come ([] while the player edits)
 *     head     true while it prints: the print bar stands under the last printed line, and no scan line is drawn
 *     cut      a run that had to stop early: how many lines it has; ui.paper.cut stands under them
 *     named    the index of the line the red card speaks of
 *     scan     the x (V, A or s) the board shows now
 *     message  what is wrong with the board: it stands on the paper instead of a pencil line; grave: a short, not a loose OUT
 *     compact  no numbers, only the strip (the phone's sheet under the board)
 *     dpr      device pixels in one px: rows and straight lines are laid on whole ones
 *   → { rows, rowH, y0, x0, x1, rowAt(y), xAt(y), yOf(x), xOf(v), marks: [{ row, x, y, kind }], message: { x, y, w, h, lines } | null }
 *     in the box's own coordinates.
 * The mark of a row stands at the exact value, not at a character column, and the band's edges go through the exact limits at
 * the middle of every line: a mark is inside the band exactly when its row passes. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const T = (key, params) => (SPICE.I18N ? SPICE.I18N.t(key, params) : key);

  const COLORS = {
    paper: '#0d1a2b', bar: '#14293e', hole: '#050a14', tear: '#22384f', edge: '#34506f', text: '#d3dff4', dim: '#8799bf',
    band: 'rgba(64,214,150,0.24)', bandEdge: '#40d696', ok: '#f4fbff', bad: '#ff7a6b', pencil: '#39e6ff', also: '#9486e0',
    scan: '#ffb52e', here: 'rgba(255,181,46,0.10)', head: '#ffb52e', named: 'rgba(255,107,94,0.2)', miss: 'rgba(255,122,107,0.62)',
    rim: 'rgba(9,22,34,0.6)', slip: 'rgba(9,17,30,0.94)', grave: '#ffb1a7',
  };
  const MONO = '"JetBrains Mono", "Cascadia Mono", Menlo, Consolas, "DejaVu Sans Mono", monospace';
  const WORDS = '"PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif';
  // px of a printed line: at least and at most (mouse screens)
  const LINE = { min: 10.5, max: 13 };
  const HEAD = 34, HEAD_SMALL = 21, PAD = 6, PAD_SMALL = 6, MEAS = 15;
  const EDGE = 11;                              // the strip with the tractor holes, on both sides
  const COL = [46, 86];                         // where the two columns of numbers end

  const isDc = (level) => level.analysis.type === 'dc';
  /** The printed rows of a level, and the measured ones (a period, a high level: they stand under the strip). */
  const rowsOf = (level) => level.tests.filter((t) => !t.measure);
  const measOf = (level) => level.tests.filter((t) => t.measure);
  /** What the sheet needs besides its lines, px. */
  const rest = (level) => HEAD + PAD + (measOf(level).length ? PAD + MEAS * measOf(level).length : 0);
  /** The line height that fills `free` px without scrolling, between LINE.min and LINE.max. */
  const lineHeight = (level, free) => Math.max(LINE.min, Math.min(LINE.max, (free - rest(level)) / rowsOf(level).length));
  /** The height of a sheet with lines of `line` px. */
  const height = (level, line) => Math.round(rest(level) + rowsOf(level).length * line);

  function layout(box, level, compact) {
    const rows = rowsOf(level).length, meas = measOf(level).length;
    const head = compact ? HEAD_SMALL : HEAD, foot = compact || !meas ? 0 : PAD + MEAS * meas, pad = compact ? PAD_SMALL : PAD;
    return {
      rows, head, foot, rowH: (box.h - head - foot - pad) / rows, y0: box.y + head,
      x0: box.x + (compact ? 36 : 97), x1: box.x + box.w - (compact ? 20 : 21),
    };
  }

  const minus = (s) => String(s).replace('-', '−');
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  let thaiWords;
  /** A text in rows of at most `width` px, as even as they can be, so one or two characters never stand alone on the last one.
   *  measure(s) -> px. A row ends at a space or between two Chinese characters; never before ，。：）」, never inside a word,
   *  never at a space that does not break (\u00a0). more: so many rows more than it needs. */
  function wrap(text, width, measure, more) {
    let bits = String(text).match(/[（「《“]*(?:[^ \n\u2e80-\uffef]+|[\u2e80-\uffef])[，。、；：！？）」》”…]*[ \n]*/g) || [];
    // Spaces separate phrases in Thai. Use word boundaries within the
    // phrases too, so a short chart doesn't compress one into a few pixels.
    if (/[ก-๙]/.test(text) && typeof Intl !== 'undefined' && Intl.Segmenter) {
      if (!thaiWords) thaiWords = new Intl.Segmenter('th', { granularity: 'word' });
      bits = bits.flatMap(b => /[ก-๙]/.test(b) ? Array.from(thaiWords.segment(b), p => p.segment) : [b]);
    }
    const n = bits.length, said = (a, b) => bits.slice(a, b).join('').replace(/[ \n]+$/, ''), len = (a, b) => measure(said(a, b)) / width;
    let rows = 1;
    for (let a = 0, b = 2; b <= n; b++) if (len(a, b) > 1) { rows++; a = b - 1; }
    rows = Math.min(rows + (more || 0), Math.max(1, n));
    // of all ways to make that many rows the most even one; a row that ends after ， or ： reads better
    const seen = new Map();
    const best = (a, r) => {
      const key = a * 100 + r;
      if (seen.has(key)) return seen.get(key);
      let out = { cost: Infinity, cuts: [] };
      for (let b = r === 1 ? n : a + 1; b <= n - (r - 1); b++) {
        const w = len(a, b);
        if (w > 1 && b > a + 1) break;
        const alone = r === 1 && a > 0 && said(a, b).replace(/[ ，。；：！？]/g, '').length < 3;
        const next = r === 1 ? { cost: alone ? 9 : 0, cuts: [] } : best(b, r - 1);
        const cost = w * w - (r > 1 && /[，。；：] ?$/.test(bits[b - 1]) ? 0.2 : 0) + next.cost;
        if (cost < out.cost) out = { cost, cuts: [b].concat(next.cuts) };
      }
      seen.set(key, out);
      return out;
    };
    if (!n) return [];
    let cuts = best(0, rows).cuts;
    if (!cuts.length) cuts = [n];
    return cuts.map((b, i) => said(i ? cuts[i - 1] : 0, b));
  }

  /** The names along a sheet's axis that stand at round numbers, at least `gap` px apart: the step in axis units. */
  function roundStep(unitPx, gap, own) {
    for (let e = 1e-3; e < 1e6; e *= 10) {
      for (const m of [1, 2, 5]) {
        const s = m * e;
        if (s * unitPx >= gap - 1e-9 && Math.abs(s / own - Math.round(s / own)) < 1e-6) return s;
      }
    }
    return own;
  }

  function draw(ctx, box, level, st) {
    const g = layout(box, level, st.compact), an = level.analysis, dc = isDc(level), out = level.outputs[0], small = !!st.compact;
    const { min, max } = level.plot, span = max - min, xOf = (v) => g.x0 + (g.x1 - g.x0) * (v - min) / span;
    const from = dc ? an.from : 0, yOf = (x) => g.y0 + g.rowH * ((x - from) / an.step + 0.5), bottom = g.y0 + g.rows * g.rowH;
    const ax = SPICE._analog.xAxis(level), tests = rowsOf(level), hold = (v) => clamp(xOf(v), g.x0, g.x1);
    const right = box.x + box.w, rowAt = (y) => clamp(Math.floor((y - g.y0) / g.rowH), 0, g.rows - 1);
    const live = st.live || [], all = st.printed || [], printed = all.filter((r) => !r.measure), measured = all.filter((r) => r.measure);
    const done = st.cut == null ? printed.length : Math.min(st.cut, printed.length);           // lines that carry a number
    const here = st.scan == null || st.head ? -1 : rowAt(yOf(st.scan));                         // the line the board stands at
    /** '<' or '>' for a value off the paper, else null. */
    const beyond = (v) => (v < min - 0.01 * span ? '<' : v > max + 0.01 * span ? '>' : null);
    // the limits of every line, px; null: no target there
    const lim = tests.map((t) => { const b = t.expected[out]; return b ? [hold(b[0]), hold(b[1])] : null; });
    const r = clamp(g.rowH * 0.4, 1.9, 4.6);                                                    // of a mark
    const marks = [];
    printed.slice(0, done).forEach((row, k) => {
      const v = row.actual[out];
      if (v == null) return;
      const kind = beyond(v) || (row.passed ? '*' : 'X');
      marks.push({ row: k, x: kind === '<' ? g.x0 + r : kind === '>' ? g.x1 - r : hold(v), y: g.y0 + (k + 0.5) * g.rowH, kind, passed: row.passed });
    });

    // ---- the pens. Straight lines, rows and the baselines of all text lie on whole device pixels; curves and marks do not
    const px = 1 / (st.dpr || 1), snap = (v) => Math.round(v / px) * px;
    const crisp = (v, w) => (Math.round(w / px) % 2 ? (Math.floor(v / px) + 0.5) * px : snap(v));  // the middle of a line of w px
    const top = (k) => snap(g.y0 + k * g.rowH), mid = (k) => g.y0 + (k + 0.5) * g.rowH;
    let size = 11;
    const font = (s, words) => { size = s; ctx.font = s + 'px ' + (words ? WORDS : MONO); };
    /** y: the middle of the digits, or of the Chinese characters (words). */
    const write = (s, x, y, color, align, words, most) => {
      ctx.fillStyle = color; ctx.textAlign = align;
      const base = snap(y + size * (words ? 0.38 : 0.36));
      if (most) ctx.fillText(s, x, base, most); else ctx.fillText(s, x, base);
    };
    const width = (s) => { const m = ctx.measureText(s); return m && m.width ? m.width : 0; };
    const fill = (color, x, y, w, h) => { ctx.fillStyle = color; ctx.fillRect(x, y, w, h); };
    const path = (pts) => pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    const line = (color, w, pts, dash) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.beginPath(); path(pts); ctx.stroke(); };
    const across = (y, color, x0, x1, dash) => line(color, 1, [[x0, crisp(y, 1)], [x1, crisp(y, 1)]], dash);
    const down = (x, color, y0, y1, dash) => line(color, 1, [[crisp(x, 1), y0], [crisp(x, 1), y1]], dash);
    const mark = (m, radius, color, w) => { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.setLineDash([]); ctx.beginPath(); strokesOf(m, radius).forEach(path); ctx.stroke(); ctx.lineCap = 'butt'; };
    // a row's ground, between the edges with the holes
    const edge = small ? 0 : EDGE, row = (color, k, n) => fill(color, box.x + edge, top(k), box.w - 2 * edge, top(k + (n || 1)) - top(k));

    /** A bar on every second pair of lines, tractor holes on both edges, and the lines where the edges tear off. */
    function paper() {
      fill(COLORS.paper, box.x, box.y, box.w, box.h);
      for (let k = 0; k < g.rows; k += 4) row(COLORS.bar, k, Math.min(2, g.rows - k));
      if (small) return;
      ctx.fillStyle = COLORS.hole;
      for (const x of [box.x + EDGE / 2, right - EDGE / 2]) for (let y = box.y + 9; y < box.y + box.h - 4; y += 18) { ctx.beginPath(); ctx.arc(x, y, 2.6, 0, 7); ctx.fill(); }
      down(box.x + EDGE, COLORS.tear, box.y, box.y + box.h, [2, 3]); down(right - EDGE, COLORS.tear, box.y, box.y + box.h, [2, 3]);
    }

    /** The axis as the listing prints it, 0 +----+----+ 5, its dotted lines down the sheet, and the heads of the columns. */
    function axis() {
      const y = g.y0 - (small ? 5 : 7), ly = y - (small ? 9 : 10), step = span <= 6 ? 1 : span <= 10 ? 2 : 5, say = (v) => minus(Number(v.toFixed(3)));
      across(y, COLORS.edge, g.x0, g.x1);
      font(10);
      for (let v = min; v <= max + 1e-9; v += step) {
        down(xOf(v), COLORS.edge, y - 3, y + 4); down(xOf(v), COLORS.edge, g.y0, bottom, [1, 3]);
        write(say(v), Math.max(xOf(v), g.x0 - 3 + width(say(v)) / 2), ly, COLORS.dim, 'center');       // −10 keeps clear of the column beside it
      }
      if (small) { write('V', g.x1 + width(say(max)) / 2 + 3, ly, COLORS.dim, 'left'); write(ax.unit, g.x0 - 9, ly, COLORS.dim, 'right'); return; }
      font(10.5);
      [[dc ? an.sweep : 'TIME', ax.unit], [out, 'V']].forEach(([name, unit], i) => { write(name, box.x + COL[i], y - 14, COLORS.text, 'right'); write(unit, box.x + COL[i], y - 1, COLORS.dim, 'right'); });
    }

    /** The band: one green shape for every run of lines with a target. Its edges go straight from the middle of one line to the
     *  middle of the next, as the curve does, so a curve that passes stays in the green; where the target jumps the shape ends. */
    function band() {
      const shapes = [], jump = (g.x1 - g.x0) / 2;
      lim.forEach((b, k) => {
        const s = shapes[shapes.length - 1], p = lim[k - 1];
        if (b && p && Math.abs(b[0] + b[1] - p[0] - p[1]) < jump) s[1] = k; else if (b) shapes.push([k, k]);
      });
      for (const [a, b] of shapes) {
        const same = (k, i, d) => k + d >= a && k + d <= b && lim[k + d][i] === lim[k][i];
        /** One side of the shape (0 left, 1 right); drawn: the straight pieces on whole device pixels. */
        const side = (i, drawn) => {
          const x = (k) => (drawn && (a === b || same(k, i, -1) || same(k, i, 1)) ? crisp(lim[k][i], 1) : lim[k][i]), pts = [[x(a), top(a)]];
          for (let k = a; k <= b; k++) if (!same(k, i, -1) || !same(k, i, 1)) pts.push([x(k), mid(k)]);
          return pts.concat([[x(b), top(b + 1)]]);
        };
        ctx.fillStyle = COLORS.band; ctx.beginPath(); path(side(0).concat(side(1).reverse())); ctx.fill();
        line(COLORS.bandEdge, 1, side(0, true)); line(COLORS.bandEdge, 1, side(1, true));
      }
    }

    /** Strokes the part of a curve that lies on the lines a … b−1, once with each pen [color, width, alpha, dash]. */
    function curve(p, a, b, pens) {
      const lo = from + (a - 0.5) * an.step, hi = from + (b - 0.5) * an.step, back = an.step < 0;
      let i = 0, j = p.x.length - 1;
      while (i < j && (back ? p.x[i + 1] >= lo : p.x[i + 1] <= lo)) i++;
      while (j > i && (back ? p.x[j - 1] <= hi : p.x[j - 1] >= hi)) j--;
      ctx.save();
      ctx.beginPath(); ctx.rect(g.x0 - 3, top(a), g.x1 - g.x0 + 6, top(b) - top(a)); ctx.clip();
      ctx.beginPath();
      for (let k = i; k <= j; k++) if (k > i) ctx.lineTo(xOf(p.y[k]), yOf(p.x[k])); else ctx.moveTo(xOf(p.y[k]), yOf(p.x[k]));
      for (const [color, w, alpha, dash] of pens) { ctx.strokeStyle = color; ctx.lineWidth = w; ctx.globalAlpha = alpha; ctx.setLineDash(dash || []); ctx.stroke(); }
      ctx.restore();
    }
    /** For every px down the strip: from where to where a curve goes in it, [[left, right], …]. */
    function track(p) {
      const out = [], n = p.x.length;
      for (let i = 0; i < Math.max(1, n - 1); i++) {
        const j = Math.min(i + 1, n - 1), ya = yOf(p.x[i]) - g.y0, yb = yOf(p.x[j]) - g.y0, xa = xOf(p.y[i]), xb = xOf(p.y[j]);
        const at = (y) => xa + (xb - xa) * clamp((y - ya) / (yb - ya || 1), 0, 1);
        for (let k = Math.max(0, Math.floor(ya)); k <= yb; k++) {
          const s = out[k] || (out[k] = [Infinity, -Infinity]), a = at(k), b = at(k + 1);
          s[0] = Math.min(s[0], a, b); s[1] = Math.max(s[1], a, b);
        }
      }
      return out;
    }
    /** The faint curves of the supplies, each with its name beside it -> [{ name, x, y, w }]: clear of the band, of every faint
     *  curve and of the pencil line, as high as it can be, but not on the first two lines while there is room below (the
     *  board often opens at the first one, and its scan line would strike the name out). */
    function supplies() {
      const extra = Object.entries(st.also || {}), names = [], ys = [], tracks = extra.map(([, p]) => track(p));
      const own = st.message || !st.pencil || !st.pencil.x.length ? [] : track(st.pencil);
      for (const [, p] of extra) curve(p, 0, g.rows, [[COLORS.also, 1, 1, [3, 3]]]);
      font(small ? 9.5 : 10);
      for (let y = top(2) + 7; y < bottom - 6; y += 3) ys.push(y);
      for (let y = top(2) + 4; y > g.y0 + 6; y -= 3) ys.push(y);
      extra.forEach(([name], i) => {
        const w = width(name), clear = (x, s, gap) => !s || s[1] < x - gap || s[0] > x + w + gap;
        const free = (x, k, all) => {
          if (x < g.x0 + 2 || x + w > g.x1 - 1) return false;
          if (marks.some(m => Math.abs(m.y - (g.y0 + k)) < 10 && m.x + 4 >= x && m.x - 4 <= x + w)) return false;
          for (let d = -6; d <= 6; d++) {
            if (!clear(x, lim[rowAt(g.y0 + k + d)], 2) || tracks.some((t) => !clear(x, t[k + d], 2)) || (all && !clear(x, own[k + d], r + 2))) return false;
          }
          return true;
        };
        for (const all of [true, false]) {                       // no place that is clear of the pencil line too: then under it
          for (const y of ys) {
            const k = Math.round(y - g.y0), near = tracks[i].slice(Math.max(0, k - 6), k + 7).filter(Boolean);
            if (!near.length || near.some((s) => s[1] < g.x0 || s[0] > g.x1)) continue;
            const hi = Math.max(...near.map((s) => s[1])), lo = Math.min(...near.map((s) => s[0])) - w;
            const x = [hi + 4, lo - 4, hi + 8, lo - 8, hi + 12, lo - 12].find((q) => free(q, k, all));
            if (x != null) { names.push({ name, x, y, w }); write(name, x, y, COLORS.also, 'left'); return; }
          }
        }
      });
      return names;
    }

    /** The circuit as it stands: red along the lines that fail; where it runs off the paper, small arrows at the edge. */
    function pencil() {
      if (st.message || !st.pencil || !st.pencil.x.length) return;
      const fails = (k) => !!live[k] && !live[k].passed, alpha = (st.stale ? 0.4 : 1) * (done ? 0.75 : 1);
      for (let a = 0, b; a < g.rows; a = b) {
        for (b = a + 1; b < g.rows && fails(b) === fails(a); b++);
        const color = fails(a) ? COLORS.bad : COLORS.pencil;
        curve(st.pencil, a, b, [[color, 5, 0.16 * alpha], [color, 1.6, alpha]]);
      }
      ctx.globalAlpha = alpha;
      for (let k = done; k < g.rows; k++) {
        const v = live[k] ? live[k].actual[out] : null, kind = v == null ? null : beyond(v);
        if (kind) mark({ x: kind === '<' ? g.x0 + 3 : g.x1 - 3, y: mid(k), kind }, Math.min(3.4, g.rowH * 0.34), fails(k) ? COLORS.bad : COLORS.pencil, 1.2);
      }
      ctx.globalAlpha = 1;
    }

    /** Dots from the band to a printed line that missed it: which way, and how far. They stop at a name and go on behind it. */
    function misses() {
      const dots = (y, x0, x1) => { if (x1 - x0 > 3) across(y, COLORS.miss, x0, x1, [1, 2]); }, sorted = names.slice().sort((p, q) => p.x - q.x);
      for (const m of marks) {
        if (m.passed || !lim[m.row]) continue;
        const [lo, hi] = lim[m.row], x1 = m.x > hi ? m.x - r - 1.5 : lo - 2;
        let x = m.x > hi ? hi + 2 : m.x + r + 1.5;
        for (const n of sorted) if (Math.abs(n.y - m.y) < 6 && n.x + n.w > x && n.x < x1) { dots(m.y, x, n.x - 2); x = n.x + n.w + 2; }
        dots(m.y, x, x1);
      }
    }

    /** Where the board stands: a line with a handle at the edge, and a ring where it meets the pencil line. */
    function scan() {
      if (here < 0) return;
      const y = yOf(st.scan), x = right - EDGE - 3;
      row(COLORS.here, here);
      across(y, COLORS.scan, g.x0 - 5, x);
      ctx.fillStyle = COLORS.scan; ctx.beginPath(); path([[x, y], [x + 6, y - 5.5], [right - 1.5, y - 5.5], [right - 1.5, y + 5.5], [x + 6, y + 5.5]]); ctx.closePath(); ctx.fill();
      const v = st.message ? null : valueAt(st.pencil, st.scan);
      if (v == null || beyond(v) || marks.some((m) => Math.abs(m.y - y) < r + 4 && Math.abs(m.x - xOf(v)) < r + 4)) return;
      ctx.beginPath(); ctx.arc(hold(v), y, 3.3, 0, 7); ctx.fillStyle = COLORS.paper; ctx.fill();
      ctx.strokeStyle = COLORS.scan; ctx.lineWidth = 1.6; ctx.setLineDash([]); ctx.stroke();
    }

    /** The printed marks, on top of every line, each with a rim of paper around it. */
    function stars() {
      const ink = small ? 1.2 : 1.35;
      for (const m of marks) mark(m, r, m.passed ? COLORS.rim : COLORS.paper, ink + (m.passed ? 1.5 : 2.8));
      for (const m of marks) mark(m, r, m.passed ? COLORS.ok : COLORS.bad, m.kind === '*' ? ink : ink + 0.55);
    }

    /** The columns: x of every line and what was printed for it (while nothing is: the pencil line's value where the board
     *  stands). The small sheet has the round numbers of the first column only. */
    function numbers() {
      const xOfRow = (k) => (dc ? tests[k].inputs[an.sweep] : tests[k].t) * ax.scale, own = Math.abs(an.step) * ax.scale;
      const step = small ? roundStep(g.rowH / own, 20, own) : 0, every = Math.ceil(10.4 / g.rowH), round = (q) => Math.abs(q - Math.round(q)) < 1e-6;
      // Sparse/non-decimal sample grids (for instance 0.75 µs) may have few round
      // multiples on the paper. Keep the scan label, then prefer round axis values,
      // filling gaps with evenly spaced sample labels that still fit inside the strip.
      const labelY = k => clamp(mid(k), g.y0 + 4, bottom - 4);
      const ticks = new Set();
      if (small) {
        if (here >= 0) ticks.add(here);
        const add = k => {
          for (const j of ticks) if (Math.abs(labelY(k) - labelY(j)) < 11) return;
          ticks.add(k);
        };
        for (let k = 0; k < g.rows; k++) if (round(Number(xOfRow(k).toPrecision(6)) / step)) add(k);
        if (ticks.size < 4) {
          const stride = Math.max(1, Math.round((g.rows - 1) / 4));
          for (let k = 0; k < g.rows; k += stride) add(k);
          add(g.rows - 1);
        }
      }
      font(small ? 10 : g.rowH >= 11.8 ? 11 : 10.5);
      for (let k = 0; k < g.rows; k++) {
        const red = k === st.named ? COLORS.grave : COLORS.bad, color = k === here ? COLORS.scan : k === st.named ? red : COLORS.dim;   // the lighter red: on the red ground it reads better
        if (k !== here && (small ? !ticks.has(k) : k % every)) continue;
        write(minus(Number(xOfRow(k).toPrecision(4))), small ? g.x0 - 9 : box.x + COL[0], small ? labelY(k) : mid(k), color, 'right', false, small ? g.x0 - 10 - box.x : 0);
        const q = small ? null : k < done ? printed[k] : k === here && !st.message && !st.stale ? live[k] : null, v = q ? q.actual[out] : null;
        if (q) write(v == null ? '–' : minus((Math.abs(v) < 0.005 ? 0 : v).toFixed(2)), box.x + COL[1], mid(k), !q.passed ? red : k < done ? COLORS.text : COLORS.pencil, 'right');
      }
    }

    /** The lines under the strip: name, what was measured, its mark, what it should be. They stay empty until a run. */
    function measures() {
      if (small) return;
      measOf(level).forEach((t, k) => {
        const y = bottom + PAD + MEAS * (k + 0.5), q = measured.find((p) => p.measure === t.measure && p.of === t.of), time = t.measure === 'period';
        const num = (v) => minus(time ? Number((v * ax.scale).toPrecision(3)) : Number(v.toFixed(2))), unit = ' ' + (time ? ax.unit : 'V'), [lo, hi] = t.expected;
        font(11, true); write(T('run.analog.' + t.measure), box.x + 17, y, q && !q.passed ? COLORS.bad : COLORS.dim, 'left', true, 40);
        font(11);
        write(!q ? '…' : q.actual == null ? '–' : num(q.actual) + unit, box.x + 60, y, !q ? COLORS.dim : q.passed ? COLORS.text : COLORS.bad, 'left');
        write((lo < 0 ? '< ' + num(hi) : !time && hi > SPICE._analog.VDD ? '> ' + num(lo) : num(lo) + '–' + num(hi)) + unit, box.x + 140, y, COLORS.bandEdge, 'left');
        if (q) mark({ x: box.x + 129, y, kind: q.passed ? '*' : 'X' }, 4.2, q.passed ? COLORS.ok : COLORS.bad, q.passed ? 1.35 : 1.9);
      });
    }

    /** While it prints: the last lines still glow, the print bar stands under them, its hammer where the last mark was struck. */
    function head() {
      if (!st.head) return;
      const k = measured.length, y = k ? snap(bottom + PAD + MEAS * k) : top(done), last = marks[marks.length - 1];
      const glow = ctx.createLinearGradient(0, y, 0, y + 9);
      glow.addColorStop(0, 'rgba(255,181,46,0.35)'); glow.addColorStop(1, 'rgba(255,181,46,0)');
      fill(glow, box.x + edge, y, box.w - 2 * edge, Math.min(9, box.y + box.h - y));
      fill(COLORS.head, box.x + edge, y, box.w - 2 * edge, Math.max(px, snap(1.5)));
      if (!k && last && last.row === done - 1) fill(COLORS.head, last.x - 5, y - 1, 10, 4);
    }
    const FRESH = ['0.05', '0.1', '0.17', '0.26'];
    function fresh() { if (st.head) for (let k = Math.max(0, done - 4); k < done; k++) row('rgba(255,181,46,' + FRESH[k - done + 4] + ')', k); }

    /** Words on a slip of paper -> { x, y, w, h, lines }: in as few rows as fit, or in one or two more where a row would end
     *  inside a clause or less is hidden; at the place where it hides the least of the band, of a name and of the marks. */
    function slip(text, y0, y1, color, ink, names) {
      font(12.5, true);
      const room = g.x1 - g.x0;
      const fitsClauses = text.split(/(?<=[，：；。])/).every(c => width(c) <= room - 20);
      let best = Infinity, at = null;
      for (const more of [0, 1, 2, 3, 4]) {
        const lines = wrap(text, room - 20, width, more), n = lines.length;
        const torn = lines.filter((s, i) => i < n - 1 && !/[，。；：、]$/.test(s) && !text.includes(s + ' ')).length;   // rows that end inside a clause
        const w = Math.min(room, Math.ceil(Math.max(...lines.map(width))) + 20), h = n * 18 + 12, free = Math.max(0, room - w - 4);
        if (more && h > y1 - y0) break;
        const over = (x, y, a, b, c, d) => Math.max(0, Math.min(x + w, b) - Math.max(x, a)) * Math.max(0, Math.min(y + h, d) - Math.max(y, c));
        for (let y = y0; y === y0 || y <= y1 - h; y += Math.max(4, g.rowH / 2)) {
          for (const f of [0.5, 0, 0.25, 0.75, 1]) {
            const x = g.x0 + (room - w - free) / 2 + free * f;
            let cost = 40 * more + (fitsClauses ? 1e5 : 100) * torn + 0.4 * Math.abs(y + h / 2 - (g.y0 + bottom) / 2) + 0.2 * Math.abs(x + w / 2 - (g.x0 + g.x1) / 2);
            // The target is interpolated between row centres. Keep the note clear
            // of the sloping edges too, even when the longer text needs another line.
            lim.forEach((b, k) => {
              if (!b) return;
              const a = lim[k - 1] || b, c = lim[k + 1] || b;
              const left = Math.min(b[0], (a[0] + b[0]) / 2, (b[0] + c[0]) / 2);
              const right = Math.max(b[1], (a[1] + b[1]) / 2, (b[1] + c[1]) / 2);
              cost += 12 * over(x, y, left - 2, right + 2, top(k), top(k + 1));
            });
            names.forEach((s) => { cost += 4 * over(x, y, s.x, s.x + s.w, s.y - 5, s.y + 5); });
            marks.forEach((m) => { cost += 4 * over(x, y, m.x - r, m.x + r, m.y - r, m.y + r); });
            if (cost < best - 1e-6) { best = cost; at = { x: snap(x), y: snap(y), w, h, lines }; }
          }
        }
      }
      // If even the shortest wrapping is too tall, use tighter spacing.
      // Only the smallest previews need the area normally reserved for axes.
      let inset = 10, step = 18;
      if (small && (at.h > y1 - y0 || at.lines.some(s => width(s) > at.w - 19))) {
        inset = 4;
        const compact = (x, y, w, h, pt, last = false) => {
          font(pt, true);
          const inner = Math.max(1, w - 2 * inset);
          let lines = wrap(text, inner, width);
          const rows = Math.max(1, Math.floor((h - 4) / (pt + 1)));
          if (!last && (lines.length > rows || lines.some(s => width(s) > inner + 1))) return null;
          // For unusually long warnings let fillText condense each line a
          // little, keeping the original word boundaries and a readable pitch.
          for (let span = inner; lines.length > rows;) {
            span *= 1.15;
            lines = wrap(text, span, width);
          }
          step = Math.min(17, Math.floor((h - 4) / lines.length));
          const height = lines.length * step + 4;
          return { x, y: snap(y + (h - height) / 2), w, h: height, lines };
        };
        at = compact(g.x0, y0, room, y1 - y0, 12) ||
          compact(g.x0, y0, room, y1 - y0, 11) ||
          compact(box.x + 1, box.y + 1, box.w - 2, box.h - 2, 12) ||
          compact(box.x + 1, box.y + 1, box.w - 2, box.h - 2, 11, true);
      }
      fill(COLORS.slip, at.x, at.y, at.w, at.h);
      ctx.strokeStyle = color; ctx.lineWidth = 1; ctx.setLineDash([]); ctx.strokeRect(at.x + 0.5, at.y + 0.5, at.w - 1, at.h - 1);
      at.lines.forEach((s, i) => write(s, at.x + inset, at.y + at.h / 2 + (i - (at.lines.length - 1) / 2) * step, ink, 'left', true, at.w - 2 * inset));
      return at;
    }

    // ---- the order: what lies on top of what
    ctx.save();
    ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round'; ctx.lineCap = 'butt';
    let note = null;
    paper(); axis(); band();
    if (st.named >= 0 && st.named < g.rows) row(COLORS.named, st.named);
    const names = supplies();
    pencil(); fresh(); misses(); scan(); stars(); numbers(); measures();
    if (st.cut != null && st.cut < g.rows && done === st.cut) {                                 // the run had to stop early
      across(top(done), COLORS.dim, g.x0, g.x1, [5, 4]);
      slip(T('ui.paper.cut'), Math.min(top(done) + 4, bottom - 32), bottom + 2, COLORS.edge, COLORS.text, names);
    }
    head();
    if (st.message) note = slip(st.message, g.y0 + 3, bottom - 3, st.grave ? COLORS.bad : COLORS.edge, st.grave ? COLORS.grave : COLORS.text, names);
    ctx.restore();
    return {
      rows: g.rows, rowH: g.rowH, y0: g.y0, x0: g.x0, x1: g.x1, rowAt, yOf, xOf, marks, message: note,
      xAt: (y) => from + an.step * clamp((y - g.y0) / g.rowH - 0.5, 0, g.rows - 1),
    };
  }

  /** The value of a curve at x: straight between two points. */
  function valueAt(p, x) {
    if (!p || p.x.length < 1) return null;
    const back = p.x[p.x.length - 1] < p.x[0], n = p.x.length;
    let k = 0;
    while (k + 1 < n && (back ? p.x[k + 1] > x : p.x[k + 1] < x)) k++;
    if (k + 1 >= n) return Math.abs(p.x[n - 1] - x) < 1e-9 * Math.abs(x || 1) ? p.y[n - 1] : null;
    const f = clamp((x - p.x[k]) / (p.x[k + 1] - p.x[k] || 1), 0, 1);
    return p.y[k] + f * (p.y[k + 1] - p.y[k]);
  }

  /** The strokes of a mark: drawn, not written, so that they stand exactly at (x, y) in every font and at every size. */
  function strokesOf({ x, y, kind }, r) {
    if (kind === '*') return [90, 30, 150].map((a) => { const c = Math.cos(a * Math.PI / 180) * r, s = Math.sin(a * Math.PI / 180) * r; return [[x - c, y - s], [x + c, y + s]]; });
    const a = r * 0.82, b = r * 0.92;
    if (kind === 'X') return [[[x - a, y - b], [x + a, y + b]], [[x + a, y - b], [x - a, y + b]]];
    const d = kind === '<' ? 1 : -1;
    return [[[x + d * a * 0.7, y - b], [x - d * a * 0.7, y], [x + d * a * 0.7, y + b]]];
  }

  SPICE.Paper = { COLORS, LINE, rowsOf, rest, lineHeight, height, layout, wrap, draw };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
