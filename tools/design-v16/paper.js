/* Design v1.6: the print-out (打印纸) of docs/DESIGN-v16-analog.md §5.2 as a drawing function, to settle sizes and look; the
 * UI agent may start from it. One 2D context, no DOM, no state.
 *   const P = require('./paper.js')(A);
 *   P.draw(ctx, { x, y, w, h }, lv, { pencil, printed, scan, compact }) -> { rowAt(y), yOf(x), rowH, strip: [x0, x1] }
 * pencil:  { x: [], y: [] } the live curve, already computed (DC: the rows; time: every step); also: the same for the
 *          faint curves of lv.plot.also ({ name: { x, y } })
 * printed: rows of runLevel as far as the print head has come ([] while the player edits)
 * scan:    the value of the independent variable the board shows now (or null)
 * compact: no numbers, only the strip (the phone's strip under the board)
 * The independent variable runs down the paper, one line per printed row, as in a line printer's .PLOT. The mark of a row
 * sits at the exact value, not at a character column: a mark inside the band must look inside. */
'use strict';
module.exports = function build(A) {
  const C = { paper: '#0d1a2b', bar: '#12263a', hole: '#060c18', edge: '#25405c', text: '#c9d6ee', dim: '#7f92b8', band: 'rgba(64,214,150,0.24)', bandEdge: '#40d696', ok: '#e9f6ff', bad: '#ff6b5e', pencil: '#39e6ff', also: '#8a7bd8', scan: '#ffb52e', head: '#ffb52e' };
  const FONT = '"SFMono-Regular", Menlo, Consolas, "DejaVu Sans Mono", monospace';

  function layout(box, lv, compact) {
    const rows = lv.tests.filter((t) => !t.measure).length, meas = lv.tests.filter((t) => t.measure).length;
    const head = compact ? 21 : 34, foot = compact || !meas ? 0 : 6 + 15 * meas, pad = compact ? 4 : 6;
    const rowH = (box.h - head - foot - pad) / rows, left = compact ? 34 : 14 + 84, right = compact ? 10 : 12;
    return { rows, head, foot, rowH, y0: box.y + head, x0: box.x + left, x1: box.x + box.w - right };
  }
  /** the height the paper wants: 13 px a line on a mouse screen, 14 with a finger, never less than 11 */
  const height = (lv, line) => 34 + 6 + lv.tests.filter((t) => !t.measure).length * line + (lv.tests.some((t) => t.measure) ? 6 + 15 * lv.tests.filter((t) => t.measure).length : 0);

  function draw(ctx, box, lv, st) {
    const g = layout(box, lv, st.compact), an = lv.analysis, dc = an.type === 'dc', o = lv.outputs[0];
    const { min, max } = lv.plot, X = (v) => g.x0 + (g.x1 - g.x0) * (v - min) / (max - min);
    const from = dc ? an.from : 0, step = dc ? an.step : an.step, yOf = (x) => g.y0 + g.rowH * ((x - from) / step + 0.5);
    const ax = A.xAxis(lv), tests = lv.tests.filter((t) => !t.measure), clampX = (v) => Math.max(g.x0, Math.min(g.x1, X(v)));
    ctx.save();
    // paper with bars every second pair of lines, tractor holes on the edge
    ctx.fillStyle = C.paper; ctx.fillRect(box.x, box.y, box.w, box.h);
    for (let k = 0; k < g.rows; k += 4) { ctx.fillStyle = C.bar; ctx.fillRect(box.x, g.y0 + k * g.rowH, box.w, Math.min(2, g.rows - k) * g.rowH); }
    if (!st.compact) for (let y = box.y + 9; y < box.y + box.h - 4; y += 18) { ctx.fillStyle = C.hole; ctx.beginPath(); ctx.arc(box.x + 6, y, 2.6, 0, 7); ctx.fill(); }
    // axis line, as the listing prints it: 0 +----+----+ 5
    ctx.font = (st.compact ? 10 : 10.5) + 'px ' + FONT; ctx.textBaseline = 'middle'; ctx.fillStyle = C.dim;
    const ay = g.y0 - (st.compact ? 5 : 7), span = max - min, tick = span <= 6 ? 1 : span <= 10 ? 2 : 5;
    ctx.strokeStyle = C.edge; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.x0, ay + 0.5); ctx.lineTo(g.x1, ay + 0.5);
    for (let v = min; v <= max + 1e-9; v += tick) { const x = Math.round(X(v)) + 0.5; ctx.moveTo(x, ay - 3); ctx.lineTo(x, ay + 4); } ctx.stroke();
    ctx.setLineDash([1, 3]); ctx.beginPath(); for (let v = min; v <= max + 1e-9; v += tick) { const x = Math.round(X(v)) + 0.5; ctx.moveTo(x, g.y0); ctx.lineTo(x, g.y0 + g.rows * g.rowH); } ctx.stroke(); ctx.setLineDash([]);
    ctx.textAlign = 'center';
    const small = (st.compact ? 9 : 10) + 'px ' + FONT; ctx.font = small;
    for (let v = min; v <= max + 1e-9; v += tick) { const s = String(Number(v.toFixed(3))).replace('-', '−'); ctx.fillText(s, X(v), ay - 9 + (st.compact ? 1 : 0)); }
    if (!st.compact) {
      ctx.fillStyle = C.dim; ctx.textAlign = 'right'; ctx.font = '10.5px ' + FONT;
      ctx.fillText(ax.unit, box.x + 46, ay); ctx.fillText('V', box.x + 88, ay);
      ctx.fillStyle = C.text; ctx.fillText(dc ? an.sweep : 'TIME', box.x + 46, ay - 13); ctx.fillText(o, box.x + 88, ay - 13);
    }
    // the band, one block per line
    tests.forEach((t, k) => { const b = t.expected[o]; if (!b) return; const a = clampX(b[0]), c = clampX(b[1]), y = g.y0 + k * g.rowH; ctx.fillStyle = C.band; ctx.fillRect(a, y, Math.max(2, c - a), g.rowH); ctx.fillStyle = C.bandEdge; ctx.fillRect(a - 0.5, y, 1, g.rowH); ctx.fillRect(c - 0.5, y, 1, g.rowH); });
    // curves
    const line = (p, color, w, dash) => {
      if (!p || !p.x.length) return; ctx.save(); ctx.beginPath(); ctx.rect(g.x0 - 1, g.y0, g.x1 - g.x0 + 2, g.rows * g.rowH); ctx.clip();
      ctx.strokeStyle = color; ctx.lineWidth = w; ctx.setLineDash(dash || []); ctx.lineJoin = 'round'; ctx.beginPath(); p.x.forEach((x, i) => (i ? ctx.lineTo(X(p.y[i]), yOf(x)) : ctx.moveTo(X(p.y[i]), yOf(x)))); ctx.stroke(); ctx.restore();
    };
    for (const p of Object.values(st.also || {})) line(p, C.also, 1, [3, 3]);
    line(st.pencil, C.pencil, 1.5);
    // numbers and marks
    const lab = Math.max(1, Math.ceil(11 / g.rowH)), here = st.scan == null ? -1 : Math.round((st.scan - from) / step);
    tests.forEach((t, k) => {
      const y = g.y0 + (k + 0.5) * g.rowH, x = dc ? t.inputs[an.sweep] : t.t, r = (st.printed || [])[k];
      if (st.compact) { if (k % 10 === 0) { ctx.fillStyle = C.dim; ctx.textAlign = 'right'; ctx.font = small; ctx.fillText(String(Number((x * ax.scale).toPrecision(4))), box.x + 28, y); } }
      else if (k % lab === 0 || r) {
        ctx.font = '10.5px ' + FONT; ctx.textAlign = 'right'; ctx.fillStyle = k === here ? C.scan : C.dim; ctx.fillText(String(Number((x * ax.scale).toPrecision(4))).replace('-', '−'), box.x + 46, y);
        if (r) { ctx.fillStyle = r.passed ? C.text : C.bad; const v = r.actual[o]; ctx.fillText(v == null ? '–' : (Math.abs(v) < 0.005 ? 0 : v).toFixed(2).replace('-', '−'), box.x + 88, y); }
      }
      if (r && r.actual[o] != null) {
        const v = r.actual[o], eps = 0.01 * (max - min), off = v < min - eps ? '<' : v > max + eps ? '>' : null; ctx.textAlign = 'center'; ctx.fillStyle = r.passed ? C.ok : C.bad; ctx.font = 'bold ' + (st.compact ? 11 : 14) + 'px ' + FONT;
        ctx.fillText(off || (r.passed ? '*' : 'X'), off === '<' ? g.x0 + 4 : off ? g.x1 - 4 : X(v), y + (off || !r.passed ? 0 : 3));
      }
    });
    // the print head stands under the last line it printed
    if (st.printed && st.printed.length && st.printed.length < g.rows) { ctx.fillStyle = C.head; ctx.fillRect(g.x0, g.y0 + st.printed.length * g.rowH, g.x1 - g.x0, 1.5); }
    // measured lines
    if (!st.compact) (lv.tests.filter((t) => t.measure)).forEach((t, k) => {
      const y = g.y0 + g.rows * g.rowH + 6 + 15 * k + 7, r = (st.printed || []).find((q) => q.measure === t.measure), time = t.measure === 'period', u = time ? ax : { scale: 1, unit: 'V' };
      const f = (v) => String(time ? Number((v * u.scale).toPrecision(3)) : Number(v.toFixed(2))).replace('-', '−');
      const want = t.expected[0] < 0 ? '< ' + f(t.expected[1]) : !time && t.expected[1] > A.VDD ? '> ' + f(t.expected[0]) : f(t.expected[0]) + '–' + f(t.expected[1]);
      ctx.font = '11px ' + FONT; ctx.textAlign = 'left'; ctx.fillStyle = C.dim; ctx.fillText(A.T('run.analog.' + t.measure), box.x + 16, y);
      ctx.fillStyle = !r ? C.dim : r.passed ? C.text : C.bad; ctx.fillText(!r ? '…' : r.actual == null ? '–' : f(r.actual) + ' ' + u.unit, box.x + 66, y);
      ctx.fillStyle = C.bandEdge; ctx.fillText(want + ' ' + u.unit, box.x + 146, y);
    });
    // where the board stands
    if (st.scan != null) { const y = yOf(st.scan); ctx.strokeStyle = C.scan; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(g.x0 - 4, y); ctx.lineTo(g.x1, y); ctx.stroke(); ctx.fillStyle = C.scan; ctx.beginPath(); ctx.moveTo(g.x1 + 1, y); ctx.lineTo(g.x1 + 8, y - 5); ctx.lineTo(g.x1 + 8, y + 5); ctx.fill(); }
    ctx.restore();
    return { rowAt: (y) => Math.max(0, Math.min(g.rows - 1, Math.floor((y - g.y0) / g.rowH))), yOf, rowH: g.rowH, strip: [g.x0, g.x1] };
  }
  /** the live curve (and the faint ones) of a circuit, from runLevel's result */
  function curves(lv, circ, res) {
    const net = A.compile(lv, circ), n = net.netOfPin['OUT:' + lv.outputs[0] + '.P'], also = {};
    const src = (name, x) => (lv.analysis.type === 'tran' ? A.waveAt(lv.sources[name], x) : name === lv.analysis.sweep ? x : A.waveAt(lv.sources[name], 0));
    if (lv.analysis.type === 'dc') {
      // four points per printed row, so that a steep step looks steep
      const an = lv.analysis, m = 4 * (lv.tests.length - 1), xs = []; for (let k = 0; k <= m; k++) xs.push(an.from + (an.to - an.from) * k / m);
      for (const a of lv.plot.also || []) also[a] = { x: xs, y: xs.map((x) => src(a, x)) };
      if (net.problems.length || net.floating[n]) return { pencil: null, also };
      const fine = A.E.sweep(net, xs.map((x) => Object.assign(A.constants(lv), { [an.sweep]: x }))).points.filter((p) => p.ok);
      return { pencil: { x: xs.slice(0, fine.length), y: fine.map((p) => p.v[n]) }, also };
    }
    const w = res.wave || { t: [], v: [] }, xs = []; for (let k = 0; k <= 400; k++) xs.push(lv.analysis.stop * k / 400);
    for (const a of lv.plot.also || []) also[a] = { x: xs, y: xs.map((x) => src(a, x)) };
    return { pencil: net.floating[n] ? null : { x: w.t, y: w.v.map((v) => v[n]) }, also };
  }
  return { draw, curves, height, layout, C };
};
