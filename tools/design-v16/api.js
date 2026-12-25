/* Design v1.6/v1.7: SPICE.analog as docs/DESIGN-v16-analog.md §4.7 defines it, working, over the prototype. The board, the
 * sheet, the strip and the run can be built against it before src/analog.js exists; check.js goes through every call.
 *   const analog = require('./api.js')(SPICE);
 * Every function is pure: the same arguments give the same answer, nothing is kept between calls. */
'use strict';
module.exports = function build(SPICE) {
  const A = require('./analog.js')(SPICE), { curves } = require('./paper.js')(A), T = A.T;
  const dc = (lv) => lv.analysis.type === 'dc';
  const nearest = (xs, x) => xs.reduce((k, v, i) => (Math.abs(v - x) < Math.abs(xs[k] - x) ? i : k), 0);
  /** x of every printed line: V or A of the sweep, or seconds */
  const lines = (lv) => lv.tests.filter((t) => !t.measure).map((t) => (dc(lv) ? t.inputs[lv.analysis.sweep] : t.t));
  /** what every source delivers at x */
  const sourcesAt = (lv, x) => { const r = {}; for (const [n, s] of Object.entries(lv.sources || {})) r[n] = dc(lv) ? (n === lv.analysis.sweep ? x : A.waveAt(s, 0)) : A.waveAt(s, x); return r; };

  /** where the scan bar stands at first: the line at the supply's own value; a quarter of the time */
  function opening(lv) {
    if (!dc(lv)) return lv.analysis.stop / 4;
    const xs = lines(lv); return xs[nearest(xs, A.waveAt(lv.sources[lv.analysis.sweep], 0))];
  }
  /** the stored state nearest to x: a line of the sweep, a step of the waveform -> { x, line, inputs, state }. state is null
   *  when nothing was computed there; view() then solves a curve's line afresh, or says what is wrong */
  function at(lv, result, x) {
    const xs = lines(lv), line = nearest(xs, x);
    if (dc(lv)) { const p = result && result.curve && result.curve.points[line]; return { x: xs[line], line, inputs: sourcesAt(lv, xs[line]), state: p && p.ok ? { v: p.v } : null }; }
    const w = result && result.wave; if (!w || !w.t.length) return { x, line, inputs: sourcesAt(lv, x), state: null };
    const s = A.stepAt(w, x); return { x: s.t, line: nearest(xs, s.t), inputs: sourcesAt(lv, s.t), state: s };
  }
  const steps = (lv, type) => (lv.values && lv.values[type]) || null;

  return {
    run: (lv, circ) => A.runLevel(lv, circ),
    curves,
    /** what is wrong with the board itself, in words, or null: a short, a burning part, a loose output, no solution. (That a
     *  line misses the band is not trouble: only a test says so.) */
    trouble: (lv, result) => (result.errors.length ? result.errors[0] : (result.rows.find((r) => !r.passed && (r.measure ? r.message === T('run.analog.floating', { out: r.of }) : r.bad.some((n) => r.actual[n] == null))) || {}).message || null),
    lines, opening, at,
    /** the scan bar's words: { name: 'BAT', value: '4.5 V' } */
    place: (lv, x) => ({ name: dc(lv) ? lv.sweepLabel || lv.analysis.sweep : 't', value: A.inUnit(x, A.xAxis(lv)) }),
    view: (lv, circ, here) => { const v = A.view(lv, circ, here.inputs, here.state); return v.ok ? { ok: true, message: v.message || null, burnt: v.burnt || null, volts: v.volts, parts: v.parts, wires: v.wires, power: dc(lv) ? v.power : null } : { ok: false, message: v.message }; },
    /** how the inputs are drawn, and what hangs on the outputs */
    supplies: (lv) => lv.inputs.map((n) => { const s = lv.sources[n]; return { id: 'IN:' + n, kind: s.sin ? 'sine' : s.pulse ? 'step' : 'battery', swept: dc(lv) && lv.analysis.sweep === n }; }),
    loads: (lv) => lv.outputs.filter(() => lv.loadName).map((n) => ({ id: 'OUT:' + n, name: lv.loadName, swept: dc(lv) && !!(lv.sources[lv.analysis.sweep] || {}).i })),
    steps,
    /** the value one step up (dir 1) or down (dir -1); the same at the end of the list */
    step: (lv, comp, dir) => { const l = steps(lv, comp.type); return l ? l[Math.max(0, Math.min(l.length - 1, nearest(l.map(Math.log), Math.log(comp.value)) + dir))] : comp.value; },
    /** the lines of the part card: on the board (live from view().parts), in the 零件栏 the range of its values */
    numbers: (comp, live) => A.cardNumbers(comp, live),
    range: (lv, type) => { const l = steps(lv, type), u = A.PARTS[type].unit; return l ? T('logic.card.steps', { from: A.show(l[0], u), to: A.show(l[l.length - 1], u), n: l.length }) : A.cardNumbers({ type })[0]; },
    show: A.show, card: A.num, read: A.parseNum,
    deck: (lv, circ) => A.deck(lv, circ),
    parse: (lv, text, previous) => A.parseDeck(lv, text, previous || null),
  };
};
