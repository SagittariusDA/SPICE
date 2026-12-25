/* SPICE：静电纪元 — solver.js: the numbers behind the analog levels (board mode 'analog', v1.6; docs/DESIGN-v16-analog.md
 * §4.2). Pure arithmetic: no DOM, no level, no word a player reads. It takes the list of elements that analog.js
 * compiles from a level and a circuit, and answers with voltages and currents.
 *
 *   SPICE._solver.op(net, src)                    one operating point        -> { ok, v, i, power, how, iters }
 *   SPICE._solver.sweep(net, [src, …])            a DC curve, row by row     -> { ok, points: [{ ok, v, i, power }], iters }
 *   SPICE._solver.tran(net, srcAt, tstop, opts)   a transient from power-on  -> { ok, why, t, v, p, ic, peak, energy, power, … }
 *
 * Method. Every ideal source of the game stands between one net and GND, so the voltage of a net that touches a
 * source is known, and plain nodal analysis on the other nets is enough: no extra unknowns for source currents, no
 * zero on the diagonal (every free net has gmin to GND). CANCER and SPICE1 worked with nodal analysis too.
 *   - Newton–Raphson with SPICE's own step limits (pnjlim for junctions, fetlim/limvds for MOS), so the exponentials
 *     never overflow; if it does not settle: gmin stepping, then source stepping, then an honest "no".
 *   - Transients: TR-BDF2 (trapezoidal to γh, then BDF2; γ = 2 − √2), one-step, second order, L-stable; two tiny
 *     backward-Euler steps at power-on and after every corner of a source; a step control on the local error with a
 *     hard limit on the number of steps.
 *   - Limits are counted, never timed: a run ends at the same place, with the same answer, on every device.
 *   - Order independence: elements and nets are sorted before anything is added up (compile() in analog.js). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  const VT = 1.38064852e-23 * 300.15 / 1.6021766208e-19;   // kT/q at 27 °C (SPICE's default temperature) = 25.865 mV
  const GMIN = 1e-12;                                      // S, from every free net to GND and across every junction
  const ABSV = 1e-6, RELV = 1e-6;                          // Newton stops when no net moves more than 1 µV + 1 ppm
  const MAXIT = 80;                                        // Newton iterations per solve
  const GAMMA = 2 - Math.SQRT2;                            // TR-BDF2: where the trapezoidal stage ends

  /* ---------------------------------------------------------------- junction and transistor equations */
  const vcritOf = (is) => VT * Math.log(VT / (Math.SQRT2 * is));
  // SPICE3 DEVpnjlim: keep a junction voltage from jumping into the steep part of the exponential
  function pnjlim(vnew, vold, vcrit, lim) {
    if (vnew > vcrit && Math.abs(vnew - vold) > 2 * VT) {
      if (vold > 0) {
        const arg = 1 + (vnew - vold) / VT;
        vnew = arg > 0 ? vold + VT * Math.log(arg) : vcrit;
      } else vnew = VT * Math.log(vnew / VT);
      lim.hit = true;
    }
    return vnew;
  }
  // SPICE3 DEVfetlim: gate voltage steps of a MOSFET
  function fetlim(vnew, vold, vto, lim) {
    const vtsthi = Math.abs(2 * (vold - vto)) + 2, vtstlo = vtsthi / 2 + 2, vtox = vto + 3.5, delv = vnew - vold;
    const v0 = vnew;
    if (vold >= vto) {
      if (vold >= vtox) {
        if (delv <= 0) { if (vnew >= vtox) { if (-delv > vtstlo) vnew = vold - vtstlo; } else vnew = Math.max(vnew, vto + 2); }
        else if (delv >= vtsthi) vnew = vold + vtsthi;
      } else if (delv <= 0) vnew = Math.max(vnew, vto - 0.5);
      else vnew = Math.min(vnew, vto + 4);
    } else if (delv <= 0) { if (-delv > vtsthi) vnew = vold - vtsthi; }
    else { const vtemp = vto + 0.5; if (vnew <= vtemp) { if (delv > vtstlo) vnew = vold + vtstlo; } else vnew = vtemp; }
    if (vnew !== v0) lim.hit = true;
    return vnew;
  }
  // SPICE3 DEVlimvds
  function limvds(vnew, vold, lim) {
    const v0 = vnew;
    if (vold >= 3.5) { if (vnew > vold) vnew = Math.min(vnew, 3 * vold + 2); else if (vnew < 3.5) vnew = Math.max(vnew, 2); }
    else if (vnew > vold) vnew = Math.min(vnew, 4); else vnew = Math.max(vnew, -0.5);
    if (vnew !== v0) lim.hit = true;
    return vnew;
  }
  // e^x that goes on as a straight line from x = 80 (2.07 V across a junction: 5e20 A, a short whatever the exact number)
  const EMAX = 80, EXPMAX = Math.exp(EMAX);
  const ex = (x) => (x > EMAX ? EXPMAX * (1 + x - EMAX) : Math.exp(x)), dex = (x) => (x > EMAX ? EXPMAX : Math.exp(x));
  // junction: I = IS (e^(V/VT) − 1), and with a breakdown voltage − IBV e^(−(V + BV)/VT). out = [i, di/dv]
  function junction(v, m, out) {
    let i, g;
    if (v > -20 * VT) { const x = v / VT; i = m.IS * (ex(x) - 1); g = m.IS * dex(x) / VT; } else { i = -m.IS; g = 0; }
    if (m.BV) { const x = -(v + m.BV) / VT; if (x > -60) { i -= m.IBV * ex(x); g += m.IBV * dex(x) / VT; } }
    out[0] = i + GMIN * v; out[1] = g + GMIN;
  }
  // Shichman–Hodges (SPICE LEVEL=1), vds ≥ 0. out = [id, gm, gds]
  function level1(vgs, vds, beta, vto, lambda, out) {
    const vov = vgs - vto;
    if (vov <= 0) { out[0] = out[1] = out[2] = 0; return; }
    const m = 1 + lambda * vds;
    if (vds < vov) {
      out[0] = beta * vds * (vov - vds / 2) * m;
      out[1] = beta * vds * m;
      out[2] = beta * (vov - vds) * m + beta * vds * (vov - vds / 2) * lambda;
    } else {
      out[0] = 0.5 * beta * vov * vov * m;
      out[1] = beta * vov * m;
      out[2] = 0.5 * beta * vov * vov * lambda;
    }
  }

  /* ---------------------------------------------------------------- the solver
   * net: { n (free nets), nets (all nets), free: Int32Array net -> free index or -1, el: [element, …] } from compile().
   * Element kinds: { k: 'R', a, b, g }, { k: 'C', a, b, c }, { k: 'D', a, b, m }, { k: 'Q', c, b, e, m },
   * { k: 'M', d, g, s, b, p (+1 N, −1 P), beta, vto, lambda, is }, { k: 'I', a, b, src } (a current source, a -> b, whose
   * value is the net-less source `src`). */
  class Solver {
    constructor(net) {
      this.net = net;
      const n = this.n = net.n;
      this.A = new Float64Array(n * n); this.b = new Float64Array(n); this.x = new Float64Array(n);
      this.v = new Float64Array(net.nets);           // all net voltages, fixed ones included
      this.st = new Float64Array(4 * net.el.length);   // four numbers per element: the junction voltages of the last iteration
      this.keepV = new Float64Array(net.nets); this.keepS = new Float64Array(4 * net.el.length);
      this.capI = new Float64Array(net.el.length);   // capacitor currents at the last accepted time
      this.capV0 = new Float64Array(net.el.length); this.capV1 = new Float64Array(net.el.length);
      this.lim = { hit: false }; this.o2 = [0, 0]; this.o3 = [0, 0, 0];
      this.iters = 0; this.solves = 0;
    }
    // conductance g from i to j
    G(i, j, g) {
      if (i === j) return;                                     // both pins on one net: adding and taking away g would only lose digits
      const f = this.net.free, A = this.A, n = this.n, fi = f[i], fj = f[j];
      if (fi >= 0) { A[fi * n + fi] += g; if (fj >= 0) A[fi * n + fj] -= g; else this.b[fi] += g * this.v[j]; }
      if (fj >= 0) { A[fj * n + fj] += g; if (fi >= 0) A[fj * n + fi] -= g; else this.b[fj] += g * this.v[i]; }
    }
    // constant current c from i to j
    I(i, j, c) { if (i === j) return; const f = this.net.free; if (f[i] >= 0) this.b[f[i]] -= c; if (f[j] >= 0) this.b[f[j]] += c; }
    // current gm·(v[p] − v[q]) from i to j
    T(i, j, p, q, gm) {
      if (i === j || p === q) return;
      const f = this.net.free, A = this.A, n = this.n, fi = f[i], fj = f[j], fp = f[p], fq = f[q];
      if (fi >= 0) {
        if (fp >= 0) A[fi * n + fp] += gm; else this.b[fi] -= gm * this.v[p];
        if (fq >= 0) A[fi * n + fq] -= gm; else this.b[fi] += gm * this.v[q];
      }
      if (fj >= 0) {
        if (fp >= 0) A[fj * n + fp] -= gm; else this.b[fj] += gm * this.v[p];
        if (fq >= 0) A[fj * n + fq] += gm; else this.b[fj] -= gm * this.v[q];
      }
    }
    // a junction a -> b whose limited voltage is kept in st[s]
    diode(a, b, m, s) {
      const st = this.st, v = this.v, lim = this.lim, o = this.o2, f = this.net.free;
      if (f[a] < 0 && f[b] < 0) return;                        // both voltages are known: nothing to solve for
      let vd = v[a] - v[b]; const old = st[s];
      if (m.BV && vd < Math.min(0, -m.BV + 10 * VT)) {
        const r = pnjlim(-(vd + m.BV), -(old + m.BV), m.vcrit, lim);
        vd = -(r + m.BV);
      } else vd = pnjlim(vd, old, m.vcrit, lim);
      st[s] = vd;
      junction(vd, m, o);
      this.G(a, b, o[1]); this.I(a, b, o[0] - o[1] * vd);
    }
    // cap: null (DC: capacitors are open) or { geq: [per element], ieq: [per element] }
    assemble(src, cap, gminX) {
      const { el } = this.net, v = this.v, n = this.n, lim = this.lim, o = this.o3, st = this.st, fr = this.net.free;
      this.A.fill(0); this.b.fill(0); lim.hit = false;
      for (let i = 0; i < n; i++) this.A[i * n + i] = GMIN + gminX;
      for (let k = 0; k < el.length; k++) {
        const e = el[k];
        if (e.k === 'R') this.G(e.a, e.b, e.g);
        else if (e.k === 'C') { if (cap) { this.G(e.a, e.b, cap.geq[k]); this.I(e.a, e.b, cap.ieq[k]); } }
        else if (e.k === 'D') this.diode(e.a, e.b, e.m, 4 * k);
        else if (e.k === 'I') this.I(e.a, e.b, src[e.src]);
        else if (e.k === 'Q') {
          // transport Ebers–Moll: Icc = IS (e^(vbe) − e^(vbc)), Ib = Ibe/BF + Ibc/BR
          const m = e.m, q = 4 * k, known = fr[e.b] < 0;
          const vbe = known && fr[e.e] < 0 ? v[e.b] - v[e.e] : pnjlim(v[e.b] - v[e.e], st[q], m.vcrit, lim);
          const vbc = known && fr[e.c] < 0 ? v[e.b] - v[e.c] : pnjlim(v[e.b] - v[e.c], st[q + 1], m.vcrit, lim);
          st[q] = vbe; st[q + 1] = vbc;
          const ze = Math.max(-60, vbe / VT), zc = Math.max(-60, vbc / VT);
          const ie = m.IS * (ex(ze) - 1), ge = m.IS * dex(ze) / VT, ic = m.IS * (ex(zc) - 1), gc = m.IS * dex(zc) / VT;
          const gbe = ge / m.BF + GMIN, gbc = gc / m.BR + GMIN;
          this.G(e.b, e.e, gbe); this.I(e.b, e.e, ie / m.BF + GMIN * vbe - gbe * vbe);
          this.G(e.b, e.c, gbc); this.I(e.b, e.c, ic / m.BR + GMIN * vbc - gbc * vbc);
          this.T(e.c, e.e, e.b, e.e, ge); this.T(e.c, e.e, e.b, e.c, -gc);
          this.I(e.c, e.e, (ie - ic) - ge * vbe + gc * vbc);
        } else if (e.k === 'M') {
          const q = 4 * k, p = e.p;
          // work with the N-type picture (p = −1 mirrors every voltage and current)
          let vds = p * (v[e.d] - v[e.s]), vgs = p * (v[e.g] - v[e.s]);
          const vdsO = st[q + 1], vgsO = st[q];
          const vto = p * e.vto;
          if (vdsO >= 0) { vgs = fetlim(vgs, vgsO, vto, lim); const w = limvds(vds, vdsO, lim); vds = w; }
          else { let vgd = vgs - vds; vgd = fetlim(vgd, vgsO - vdsO, vto, lim); const w = -limvds(-vds, -vdsO, lim); vds = w; vgs = vgd + vds; }
          st[q] = vgs; st[q + 1] = vds;
          const rev = vds < 0, d = rev ? e.s : e.d, s = rev ? e.d : e.s;
          const Vds = rev ? -vds : vds, Vgs = rev ? vgs - vds : vgs;
          level1(Vgs, Vds, e.beta, vto, e.lambda, o);
          const id = o[0], gm = o[1], gds = o[2];
          // current p·id from d to s (d, s already swapped when the channel runs backwards)
          this.G(d, s, gds); this.T(d, s, e.g, s, gm);
          this.I(d, s, p * (id - gm * Vgs - gds * Vds));
          // bulk junctions, as SPICE's MOS1 has them: they conduct only when a net leaves the rails
          if (p > 0) { this.diode(e.b, e.d, e.bulk, q + 2); this.diode(e.b, e.s, e.bulk, q + 3); }
          else { this.diode(e.d, e.b, e.bulk, q + 2); this.diode(e.s, e.b, e.bulk, q + 3); }
        }
      }
    }
    // Gaussian elimination with partial pivoting; false when a pivot is not a usable number
    lu() {
      const n = this.n, A = this.A, b = this.b, x = this.x;
      for (let c = 0; c < n; c++) {
        let p = c, best = Math.abs(A[c * n + c]);
        for (let r = c + 1; r < n; r++) { const a = Math.abs(A[r * n + c]); if (a > best) { best = a; p = r; } }
        if (!(best > 1e-30) || best === Infinity) return false;
        if (p !== c) { for (let k = c; k < n; k++) { const t = A[c * n + k]; A[c * n + k] = A[p * n + k]; A[p * n + k] = t; } const t = b[c]; b[c] = b[p]; b[p] = t; }
        const d = 1 / A[c * n + c];
        for (let r = c + 1; r < n; r++) {
          const f = A[r * n + c] * d;
          if (f === 0) continue;
          for (let k = c + 1; k < n; k++) A[r * n + k] -= f * A[c * n + k];
          b[r] -= f * b[c];
        }
      }
      for (let r = n - 1; r >= 0; r--) {
        let s = b[r];
        for (let k = r + 1; k < n; k++) s -= A[r * n + k] * x[k];
        x[r] = s / A[r * n + r];
        if (!Number.isFinite(x[r])) return false;
      }
      return true;
    }
    setFixed(src, scale) { const { fixed } = this.net; for (const f of fixed) this.v[f.net] = scale * (f.src == null ? f.volt : src[f.src]); }
    // Newton from the voltages in this.v; true when it settles
    newton(src, cap, gminX, maxit) {
      const free = this.net.freeNets, n = this.n, v = this.v, x = this.x;
      this.solves++;
      for (let it = 0; it < maxit; it++) {
        this.iters++;
        this.assemble(src, cap, gminX);
        if (n && !this.lu()) return false;
        let still = true;
        for (let i = 0; i < n; i++) {
          const k = free[i], d = Math.abs(x[i] - v[k]);
          if (d > ABSV + RELV * Math.max(Math.abs(x[i]), Math.abs(v[k]))) still = false;
          v[k] = x[i];
        }
        if (still && !this.lim.hit) return true;
      }
      return false;
    }
    restart() { for (const k of this.net.freeNets) this.v[k] = 0; this.st.fill(0); }
    save() { return { v: this.v.slice(), st: this.st.slice() }; }
    load(s) { this.v.set(s.v); this.st.set(s.st); }
    /** One operating point from the voltages at hand (a sweep walks along the curve; a transient holds its capacitors
     *  through `cap`). Returns how it was found: 'newton', 'gmin', 'source', or null when nothing helped. */
    solve(src, cap) {
      this.setFixed(src, 1);
      if (this.newton(src, cap, 0, MAXIT)) return 'newton';
      // gmin stepping: a leak to GND at every net, taken away step by step, in smaller steps where it is hard
      this.restart(); this.setFixed(src, 1);
      let good = this.save(), last = 1, f = 10, tries = 0;
      if (this.newton(src, cap, 1, MAXIT)) {
        good = this.save();
        while (tries++ < 60) {
          const g = last / f;
          this.load(good); this.setFixed(src, 1);
          if (this.newton(src, cap, g < 1e-13 ? 0 : g, MAXIT)) { if (g < 1e-13) return 'gmin'; good = this.save(); last = g; f = Math.min(10, f * f); }
          else { f = Math.sqrt(f); if (f < 1.02) break; }
        }
      }
      // source stepping: turn the supplies up from 0, again in steps that adapt
      this.restart();
      const scaled = {}; let a = 0, h = 0.1; tries = 0; good = this.save();
      while (a < 1 && tries++ < 60) {
        const t = Math.min(1, a + h);
        for (const k of Object.keys(src)) scaled[k] = t * src[k];
        this.load(good); this.setFixed(src, t);
        if (this.newton(scaled, cap, 0, MAXIT)) { a = t; good = this.save(); h = Math.min(0.2, h * 1.5); } else { h /= 4; if (h < 1e-4) break; }
      }
      return a >= 1 ? 'source' : null;
    }
    dc(src) { return this.solve(src, null); }
    /** Current of every element at the voltages at hand: D, R, C, I: [a -> b]; Q: [c, b, e] into the part; M: [d, bulk].
     *  src: values of the current sources; cap: capacitor currents (or null). */
    currents(src, capI) {
      const { el } = this.net, v = this.v, o2 = [0, 0], o3 = [0, 0, 0];
      return el.map((e, k) => {
        if (e.k === 'R') return [e.g * (v[e.a] - v[e.b])];
        if (e.k === 'C') return [capI ? capI[k] : 0];
        if (e.k === 'I') return [src[e.src]];
        if (e.k === 'D') { junction(v[e.a] - v[e.b], e.m, o2); return [o2[0]]; }
        if (e.k === 'Q') { const q = bjt(v[e.b] - v[e.e], v[e.b] - v[e.c], e.m, o2); return [q[0], q[1], -(q[0] + q[1])]; }
        const p = e.p, id = channel(e, v, o3);
        junction(p * (v[e.b] - v[e.d]), e.bulk, o2); const ibd = p * o2[0];
        junction(p * (v[e.b] - v[e.s]), e.bulk, o2); const ibs = p * o2[0];
        return [id - ibd, 0, -id - ibs, ibd + ibs];
      });
    }
    /** Power delivered by the sources together, W: what the parts and the level's loads take (the sum of v·i over all of
     *  them), heat and what is on its way into the capacitors. capI: capacitor currents, null in DC; peak: optional array
     *  that keeps the largest current of every element. */
    power(src, capI, peak) {
      const { el } = this.net, v = this.v, o2 = this.o2, o3 = this.o3; let p = 0;
      for (let k = 0; k < el.length; k++) {
        const e = el[k]; let i = 0;
        if (e.k === 'C') { if (capI) p += (v[e.a] - v[e.b]) * capI[k]; continue; }
        if (e.k === 'R') { i = e.g * (v[e.a] - v[e.b]); p += (v[e.a] - v[e.b]) * i; }
        else if (e.k === 'D') { const d = v[e.a] - v[e.b]; junction(d, e.m, o2); i = o2[0]; p += d * i; }
        else if (e.k === 'I') { i = src[e.src]; p += (v[e.a] - v[e.b]) * i; }
        else if (e.k === 'Q') { const q = bjt(v[e.b] - v[e.e], v[e.b] - v[e.c], e.m, o2); i = q[0]; p += (v[e.c] - v[e.e]) * q[0] + (v[e.b] - v[e.e]) * q[1]; }
        else {
          const s = e.p; i = channel(e, v, o3); p += (v[e.d] - v[e.s]) * i;
          const bd = s * (v[e.b] - v[e.d]), bs = s * (v[e.b] - v[e.s]);
          junction(bd, e.bulk, o2); p += bd * o2[0]; junction(bs, e.bulk, o2); p += bs * o2[0];
        }
        if (peak) { const a = Math.abs(i); if (a > peak[k]) peak[k] = a; }
      }
      return p;
    }
  }
  // collector and base current of an NPN at given junction voltages (transport Ebers–Moll)
  function bjt(vbe, vbc, m, out) {
    const f = m.IS * (ex(vbe / VT) - 1), r = m.IS * (ex(vbc / VT) - 1);
    out[0] = f - r - r / m.BR - GMIN * vbc; out[1] = f / m.BF + r / m.BR + GMIN * (vbe + vbc);
    return out;
  }
  // channel current of a MOSFET, from drain to source
  function channel(e, v, o3) {
    const p = e.p, vto = p * e.vto, vds = p * (v[e.d] - v[e.s]);
    if (vds >= 0) { level1(p * (v[e.g] - v[e.s]), vds, e.beta, vto, e.lambda, o3); return p * o3[0]; }
    level1(p * (v[e.g] - v[e.d]), -vds, e.beta, vto, e.lambda, o3); return -p * o3[0];
  }

  /* ---------------------------------------------------------------- analyses */
  function op(net, src) {
    const s = new Solver(net), how = s.dc(src);
    if (!how) return { ok: false, why: 'noconv', iters: s.iters };
    const cur = s.currents(src, null);
    return { ok: true, how, v: s.v.slice(), i: cur, power: s.power(src, null), iters: s.iters };
  }
  /** A DC curve: rows in the order given, each starting from the one before (as .DC does). */
  function sweep(net, rows) {
    const s = new Solver(net), points = [];
    for (const src of rows) {
      const how = s.dc(src);
      if (!how) { points.push({ ok: false, why: 'noconv' }); break; }   // the message names this row; the rest is not computed
      const cur = s.currents(src, null);
      points.push({ ok: true, how, v: s.v.slice(), i: cur, power: s.power(src, null) });
    }
    return { ok: points.length === rows.length && points.every((p) => p.ok), points, iters: s.iters };
  }

  /** A transient from power-on: every capacitor empty (0 V) at t = 0 (.TRAN … UIC).
   *  srcAt(t) -> { name: value }; opts: { hmax, stops: [times to land on exactly: the printed rows], corners: [times where
   *  a source bends], tol (V per step), watch(t, v): true ends the run (why: 'watch'); maxSteps, maxIters, maxWork
   *  (Newton iterations × elements): limits that are counted, not timed, so a run ends at the same place on every device }.
   *  -> { ok, why: 'steps' | 'noconv', t: [], v: [Float64Array of all nets], p: [W], ic: [A per element, capacitors only],
   *       peak: [A per element], energy, power, steps, rejected, iters } */
  function tran(net, srcAt, tstop, opts) {
    const o = Object.assign({ hmax: tstop / 100, corners: [], stops: [], tol: 5e-3, maxSteps: 1100, maxIters: 6000, maxWork: 250000 }, opts);
    const s = new Solver(net), el = net.el, nEl = el.length;
    const caps = []; el.forEach((e, k) => { if (e.k === 'C') caps.push(k); });
    const cap = { geq: new Float64Array(nEl), ieq: new Float64Array(nEl) };
    const v0 = s.capV0, i0 = s.capI, vg = s.capV1, ig = new Float64Array(nEl), i1 = new Float64Array(nEl);
    const vOf = (k) => s.v[el[k].a] - s.v[el[k].b];
    const T = [], V = [], P = [], I = [], peak = new Float64Array(nEl); let energy = 0;
    const hmin = tstop * 1e-9, h0 = Math.min(o.hmax, tstop * 1e-6);
    // events: rows to land on, and corners after which the integration starts afresh
    const ev = new Map([[tstop, false]]);
    for (const x of o.stops) if (x > 0 && x < tstop) ev.set(x, ev.get(x) || false);
    for (const x of o.corners) if (x > 0 && x < tstop) ev.set(x, true);
    const at = [...ev.keys()].sort((a, b) => a - b);
    let t = 0, ei = 0, h = h0, want = h0, fresh = 2, steps = 0, rejected = 0, src = srcAt(0), pNow = null;
    const push = (p, i) => { T.push(t); V.push(s.v.slice()); P.push(p); I.push(i.slice()); };
    const done = (ok, why) => ({ ok, why, t: T, v: V, p: P, ic: I, peak, energy, power: energy / tstop, steps, rejected, iters: s.iters });
    while (t < tstop) {
      if (++steps > o.maxSteps || s.iters > o.maxIters || s.iters * nEl > o.maxWork) return done(false, 'steps');
      const next = at[ei]; let hit = false;
      if (fresh) h = h0; else h = want;
      if (t + h >= next - 1e-3 * h) { h = next - t; hit = true; } else if (t + 2 * h > next) h = (next - t) / 2;
      s.keepV.set(s.v); s.keepS.set(s.st);
      let ok, e1 = 0, err = 0, p1 = 0;
      if (fresh) {
        // two very short backward-Euler steps: the first takes up any jump (charge that moves at once), the second
        // gives the capacitor currents the trapezoidal stage starts from
        for (const k of caps) { cap.geq[k] = el[k].c / h; cap.ieq[k] = -cap.geq[k] * v0[k]; }
        src = srcAt(t + h);
        ok = s.solve(src, cap) != null;
        if (ok) {
          for (const k of caps) i1[k] = cap.geq[k] * (vOf(k) - v0[k]);
          p1 = s.power(src, i1, peak); e1 = p1 * h;
          if (pNow == null) push(p1, i1);                              // the picture at 0+: capacitors still empty
        }
      } else {
        const hg = GAMMA * h;                                      // stage 1: trapezoidal to t + γh
        for (const k of caps) { cap.geq[k] = 2 * el[k].c / hg; cap.ieq[k] = -cap.geq[k] * v0[k] - i0[k]; }
        src = srcAt(t + hg); s.setFixed(src, 1);
        ok = s.newton(src, cap, 0, MAXIT);
        if (ok) {
          for (const k of caps) { vg[k] = vOf(k); ig[k] = cap.geq[k] * vg[k] + cap.ieq[k]; }
          const pg = s.power(src, ig, peak);
          const a2 = (2 - GAMMA) / (1 - GAMMA), a1 = 1 / (GAMMA * (1 - GAMMA)), a0 = (1 - GAMMA) / GAMMA;
          for (const k of caps) { const c = el[k].c / h; cap.geq[k] = a2 * c; cap.ieq[k] = c * (a0 * v0[k] - a1 * vg[k]); }
          src = srcAt(t + h); s.setFixed(src, 1);                  // stage 2: BDF2 to t + h
          ok = s.newton(src, cap, 0, MAXIT);
          if (ok) {
            const kk = 2 * (-3 * GAMMA * GAMMA + 4 * GAMMA - 2) / (12 * (2 - GAMMA));
            for (const k of caps) {
              i1[k] = cap.geq[k] * vOf(k) + cap.ieq[k];
              const lte = Math.abs(kk * h * (i0[k] / GAMMA - ig[k] / (GAMMA * (1 - GAMMA)) + i1[k] / (1 - GAMMA)) / el[k].c) / o.tol;
              if (lte > err) err = lte;
            }
            const w = Math.SQRT2 / 4;
            p1 = s.power(src, i1, peak); e1 = h * (w * pNow + w * pg + (GAMMA / 2) * p1);
            if (err > 1.5 && h > 4 * hmin) ok = false;
          }
        }
      }
      if (!ok) {
        s.v.set(s.keepV); s.st.set(s.keepS); rejected++;
        want = h * (err > 1.5 ? Math.max(0.2, 0.9 / Math.cbrt(err)) : 0.25);
        if (want < hmin) return done(false, 'noconv');
        if (fresh) return done(false, 'noconv');
        continue;
      }
      for (const k of caps) { v0[k] = vOf(k); i0[k] = i1[k]; }
      t = hit ? next : t + h; pNow = p1; energy += e1; push(p1, i1);
      // the next step: after a cut by a row the old wish stands, otherwise as large as the error allows
      if (o.watch && o.watch(t, s.v)) return done(false, 'watch');
      if (fresh) { fresh--; want = Math.min(o.hmax, 4 * h); }
      else { const g = h * Math.min(3, Math.max(0.3, err > 0 ? 0.9 / Math.cbrt(err) : 3)); want = Math.min(o.hmax, h < 0.9 * want ? Math.max(g, err < 1 ? Math.min(want, 3 * g) : 0) : g); }
      if (hit) { ei++; if (ev.get(next)) fresh = 2; }
    }
    return done(true, null);
  }

  /** Value of a net at time t from a transient result (straight line between the steps). */
  function at(res, net, t) {
    const T = res.t; let lo = 0, hi = T.length - 1;
    if (t <= T[0]) return res.v[0][net];
    if (t >= T[hi]) return res.v[hi][net];
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m] <= t) lo = m; else hi = m; }
    const f = (t - T[lo]) / (T[hi] - T[lo] || 1);
    return res.v[lo][net] + f * (res.v[hi][net] - res.v[lo][net]);
  }

  SPICE._solver = { VT, GMIN, GAMMA, vcritOf, junction, level1, Solver, op, sweep, tran, at };

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
