/* SPICE — tools/design-v18/walk.js: a random walk through programs (simulated annealing), called by
 *   node tools/design-v18/search.js walk [seconds for each level and goal] [level]
 * It changes one line at a time and keeps what comes nearer to the right reports, then what is shorter or faster. It proves
 * nothing (search.c goes through all programs of a length); it shows how far a clever player could get below par. A program that
 * is right on the tapes is tried on every pair of level.every too: without that the walk soon finds one that is fitted to the
 * twelve pairs of cpu-7 and computes nothing. Design-only. */
'use strict';
module.exports = function walk(E, LEVELS, secs, only) {
  const { I } = E, ones = (x) => { x &= 15; let c = 0; while (x) { c += x & 1; x >>= 1; } return c; };
  let seed = 20260 + secs; const rnd = (n) => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; return (seed >>> 0) % n; };

  /** How wrong a program is on all tapes (0 = right) and the beats it takes. The same machine as isa.js run(), numbers only. */
  function errorOf(p, tapes) {
    let err = 0, beats = 0; const r = [0, 0, 0, 0];
    for (const { tape, expect } of tapes) {
      let z = -1, ti = 0, oi = 0, pc = 0, b = 0, still = 0; r.fill(-1); const n = expect.length;
      for (;;) {
        if (++b > 400 || ++still > 200) { err += 4 * (n - oi); break; }
        const w = p[pc], k = w >> 8 & 7, im = w >> 11, d = w >> 6 & 3, x4 = w & 15; pc = (pc + 1) & 15;
        if (k === 7) { if (im) pc = x4; else { if (z < 0) { err += 4 * (n - oi) + 1; break; } if (z) pc = x4; } continue; }
        if (k === 0 && im) { if (ti >= tape.length) { err += 4 * (n - oi); break; } r[d] = tape[ti++]; still = 0; continue; }
        if (!w) continue;
        const x = im ? x4 : r[w >> 4 & 3]; if (x < 0) { err += 4 * (n - oi) + 1; break; }
        if (k === 3) { still = 0; if (x !== expect[oi]) err += 1 + 0.5 * ones(x ^ expect[oi]); if (++oi === n) break; continue; }
        if (k === 4 || k === 0) { r[d] = x; continue; }
        let a = r[d]; if (a < 0) { err += 4 * (n - oi) + 1; break; }
        a = k === 1 ? (a + x) & 15 : k === 2 ? (a - x) & 15 : k === 5 ? a & x : a | x; r[d] = a; z = a === 0 ? 1 : 0;
      }
      beats += b;
    }
    return [err, beats];
  }
  for (const lv of LEVELS.filter((l) => l.program && (!only || l.id === only))) {
    const ks = lv.palette.map((n) => I.BY_NAME.get(n)), num = (f) => (f.args.includes('x') ? rnd(2) : 0);
    const any = () => { const f = ks[rnd(ks.length)]; return f.args === 'to' ? I.make(f.name, { n: rnd(16) }) : f.args === 'd' ? I.make(f.name, { d: rnd(4) }) : I.make(f.name, num(f) ? { d: rnd(4), n: rnd(16) } : { d: rnd(4), s: rnd(4) }); };
    const near = (w) => { const x = I.split(w), o = { d: x.d }; if (!w || rnd(3) === 0) return any(); if (I.isJump(w)) return I.make(x.name, { n: (x.n + (rnd(2) ? 1 : 15)) & 15 }); if (x.num) o.n = rnd(2) ? rnd(16) : (x.n + (rnd(2) ? 1 : 15)) & 15; else o.s = rnd(4); if (rnd(3) === 0) o.d = rnd(4); if (x.name === 'IN') return I.make('IN', { d: rnd(4) }); return I.make(x.name, o); };
    for (const goal of ['words', 'beats']) {
      const t0 = Date.now(); let best = null, n = 0, round = 0;
      while (Date.now() - t0 < secs * 1000) {
        let q = Array.from({ length: 16 }, (_, i) => (i < 13 ? any() : 0)); if (round++ % 2 === 0) { q = lv.solution.data.XROM.slice(); while (q.length < 16) q.push(0); }
        const price = (e, b, w) => e + (goal === 'words' ? 0.35 * w + 0.0005 * b / lv.tapes.length : 0.02 * b / lv.tapes.length + Math.max(0, w - lv.par.words)), N = 150000, count = (p) => p.reduce((s, x) => s + (x ? 1 : 0), 0);
        const error = (p) => { const r = errorOf(p, lv.tapes); if (r[0] === 0 && lv.every) r[0] = 0.15 * errorOf(p, lv.every.tapes)[0]; return r; };
        let [e, b] = error(q), cur = price(e, b, count(q));
        for (let it = 0; it < N; it++) {
          const T = 1.6 * Math.pow(0.06, it / N), m = rnd(16), i = rnd(16), j = rnd(16); let a = q.slice();
          if (m < 5) a[i] = any(); else if (m < 8) a[i] = near(a[i]); else if (m < 10) { const t = a[i]; a[i] = a[j]; a[j] = t; } else if (m < 12) a[i] = 0; else a = I.move(a, i, j);
          [e, b] = error(a); const w = count(a), c = price(e, b, w); n++;
          if (e === 0 && (goal === 'words' || w <= lv.par.words)) { const v = goal === 'words' ? [w, b] : [b, w]; if (!best || v[0] < best.v[0] || (v[0] === best.v[0] && v[1] < best.v[1])) best = { v, w, b, p: a.slice() }; }
          if (c <= cur || Math.exp((cur - c) / T) > rnd(1 << 30) / (1 << 30)) { q = a; cur = c; }
        }
      }
      console.log(lv.id + '  ' + (goal === 'words' ? 'fewest words' : 'fewest beats with ≤ ' + lv.par.words + ' words') + ': ' + (best ? best.w + ' words, ' + best.b + ' beats (par ' + lv.par.words + ', ' + lv.par.beats + ')' : 'none') + ', ' + (n / 1e6).toFixed(1) + ' M programs');
      if (best && (best.w < lv.par.words || best.b < lv.par.beats)) { const v = E.judge(lv, { comps: [], wires: [], data: { XROM: best.p } }); console.log('   ' + (v.pass ? 'the board agrees' : 'THE BOARD SAYS NO') + ': ' + best.p.map((w, i) => (w ? i + ' ' + I.show(w) : '')).filter((x) => x).join(' | ')); }
    }
  }
};
