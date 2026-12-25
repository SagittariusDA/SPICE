/* Design v1.4 feasibility check: every proposed level of tier 4 (加/乘法器与运算器) in the shipped simulator.
 *   node tools/design-v14/check.js           (exit code 1 when a check fails)
 * For each level: the tests agree with an independent spec; the reference solution passes and sets par; every
 * wrong circuit fails; the extra circuits the design mentions (one-star / two-star builds) pass with the stars the
 * hints promise; the parts fit on the 1000 × 600 board; the netlist round trip keeps the circuit passing; the
 * hints follow the text rules of CONTRACT §6; runLevel's time on the full table. Also: the proposed parts' LIB
 * numbers equal their NAND builds (nand.js), and each unlocked part's eval equals the level that unlocks it. */
'use strict';
const path = require('path');
const SRC = path.join(__dirname, '..', '..', 'src');
require(path.join(SRC, 'logic.js'));
require(path.join(SRC, 'levels.js'));
const SPICE = globalThis.SPICE;
const { MAIN, SIDE } = require('./levels-v14.js')(SPICE);
const { build: nandBuild } = require('./nand.js');
const { PARTS, num } = require('./parts.js');

let failures = 0;
const fail = (msg) => { failures++; console.log('  FAIL ' + msg); };
const ok = (cond, msg) => { if (!cond) fail(msg); return cond; };

// ---------------------------------------------------------------- independent specs (not read from parts.js)
const val = (v, names) => names.reduce((s, n) => s * 2 + v[n], 0);
const A4 = ['A3', 'A2', 'A1', 'A0'], B4 = ['B3', 'B2', 'B1', 'B0'];
const out = (names, x) => { const r = {}; names.forEach((n, i) => { r[n] = (x >> (names.length - 1 - i)) & 1; }); return r; };
const SPEC = {
  'alu-1': (v) => out(['COUT', 'S3', 'S2', 'S1', 'S0'], val(v, A4) + val(v, B4) + v.CIN),
  'alu-2': (v) => { const a = val(v, A4), b = val(v, B4); return Object.assign({ C: +(a >= b) }, out(['D3', 'D2', 'D1', 'D0'], (a - b + 16) % 16)); },
  'alu-3': (v) => { const a = val(v, A4), b = val(v, B4); return { GT: +(a > b), EQ: +(a === b), LT: +(a < b) }; },
  'alu-4': (v) => out(['P3', 'P2', 'P1', 'P0'], val(v, ['A1', 'A0']) * val(v, ['B1', 'B0'])),
  'alu-5': (v) => out(['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], val(v, A4) * val(v, ['B1', 'B0'])),
  'alu-6': (v) => {
    const op = v.F1 * 2 + v.F0;
    if (op === 0) return { Y: v.A & v.B, COUT: 0 };
    if (op === 1) return { Y: v.A | v.B, COUT: 0 };
    const s = v.A + (op === 3 ? 1 - v.B : v.B) + v.CIN;
    return { Y: s % 2, COUT: +(s >= 2) };
  },
  'alu-7': (v) => {
    const op = v.F1 * 2 + v.F0, a = val(v, A4), b = val(v, B4);
    const [y, c] = op === 0 ? [a & b, 0] : op === 1 ? [a | b, 0] : op === 2 ? [(a + b) % 16, +(a + b > 15)] : [(a - b + 16) % 16, +(a >= b)];
    return Object.assign({ C: c }, out(['Y3', 'Y2', 'Y1', 'Y0'], y), { Z: +(y === 0) });
  },
};

// ---------------------------------------------------------------- board geometry (CONTRACT §2, §7)
const W = 1000, H = 600;
const rectAt = (c) => { const r = SPICE.partGeom(c.type).rect; return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3]]; };
const gap = (a, b) => Math.max(a[0] - b[2], b[0] - a[2], a[1] - b[3], b[1] - a[3]);
function layoutCheck(lv, circ) {
  const fixed = SPICE.levelFixedComps(lv).map(rectAt);
  const mine = circ.comps.map((c) => ({ id: c.id, r: rectAt(c) }));
  let minPart = Infinity, minIo = Infinity;
  for (const p of mine) {
    ok(p.r[0] >= 20 && p.r[1] >= 20 && p.r[2] <= W - 20 && p.r[3] <= H - 20, lv.id + ': ' + p.id + ' leaves the board (' + p.r + ')');
    for (const f of fixed) minIo = Math.min(minIo, gap(p.r, f));
    for (const q of mine) if (q !== p) minPart = Math.min(minPart, gap(p.r, q.r));
  }
  ok(minIo >= 20, lv.id + ': a part is ' + minIo + ' units from a switch, lamp or rail (editor keeps 20)');
  ok(minPart >= 20, lv.id + ': two parts are ' + minPart + ' units apart (editor keeps 20)');
  const ins = SPICE.levelFixedComps(lv).filter((c) => c.type === 'IN').map((c) => c.y).sort((a, b) => a - b);
  const outs = SPICE.levelFixedComps(lv).filter((c) => c.type === 'OUT').map((c) => c.y).sort((a, b) => a - b);
  const step = (ys) => ys.slice(1).reduce((m, y, i) => Math.min(m, y - ys[i]), Infinity);
  ok(step(ins) >= 40, lv.id + ': switches closer than 40 units');
  ok(step(outs) >= 42, lv.id + ': lamps closer than 42 units (they would touch)');
  return { minPart, minIo, inStep: step(ins), outStep: step(outs) };
}

// ---------------------------------------------------------------- text rules (CONTRACT §6)
const POS = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
function textCheck(lv) {
  ok(Array.isArray(lv.hints) && lv.hints.length === 3, lv.id + ': 3 hints');
  for (const [i, h] of (lv.hints || []).entries()) {
    ok([...h].length <= 100, lv.id + ' hint ' + (i + 1) + ' has ' + [...h].length + ' characters (max 100)');
    ok(!/答案/.test(h), lv.id + ' hint ' + (i + 1) + ': 答案');
    ok(!POS.test(h), lv.id + ' hint ' + (i + 1) + ': a screen-position word');
  }
  for (const s of [lv.goal].concat(lv.hints || [])) {
    ok(!/(\S=\s)|(\s=\S)/.test(s.replace(/\u00A0/g, ' ')), lv.id + ': “=” with a space on one side only: ' + s);
    ok(!/[?:]/.test(lv.goal), lv.id + ': ASCII ? or : in the goal');
  }
  ok(!POS.test(lv.goal), lv.id + ': a screen-position word in the goal');
}

function timeRun(lv, c) {
  const t = [];
  for (let k = 0; k < 3; k++) { const t0 = process.hrtime.bigint(); SPICE.runLevel(lv, c); t.push(Number(process.hrtime.bigint() - t0) / 1e6); }
  return t.sort((a, b) => a - b)[1];
}

const rows = [];
function checkLevel(lv, isMain) {
  console.log('\n' + lv.id + ' ' + lv.title + '  (' + lv.inputs.length + ' in, ' + lv.outputs.length + ' out, ' + lv.tests.length + ' rows)');
  // tests vs spec
  if (SPEC[lv.id]) {
    const bad = lv.tests.filter((t) => JSON.stringify(SPEC[lv.id](t.inputs)) !== JSON.stringify(Object.fromEntries(lv.outputs.map((o) => [o, t.expected[o]]))));
    ok(bad.length === 0, lv.id + ': ' + bad.length + ' test rows disagree with the independent spec');
  }
  ok(lv.tests.length === 2 ** lv.inputs.length, lv.id + ': the table has every row');
  if (!isMain) ok(lv.inputs.length <= 4, lv.id + ': a side level has at most 4 inputs');
  // reference
  const res = SPICE.runLevel(lv, lv.solution);
  ok(res.passed, lv.id + ': the reference fails' + (res.firstFail >= 0 ? ' at row ' + res.firstFail + ': ' + res.rows[res.firstFail].message : '') + ' ' + res.errors.join('; '));
  ok(res.stars === 3, lv.id + ': the reference earns ' + res.stars + ' stars');
  const m = res.metrics;
  console.log('  reference: passes ' + res.passed + ', parts ' + m.parts + ', cost ' + m.cost + ', delay ' + m.delay + ', wires ' + lv.solution.wires.length);
  const warn = new Set(); res.rows.forEach((r) => r.sim.warnings.forEach((w) => warn.add(w)));
  if (warn.size) console.log('  warnings while it runs: ' + [...warn].join(' | '));
  // wrongs
  for (const w of lv.wrong) {
    const r = SPICE.runLevel(lv, w.circuit);
    ok(!r.passed, lv.id + ': wrong circuit passes: ' + w.why);
  }
  console.log('  wrong circuits: ' + lv.wrong.length + ', all fail: ' + lv.wrong.every((w) => !SPICE.runLevel(lv, w.circuit).passed));
  if (lv.showRows) {
    // E3: the table shows showRows, but every row is checked. How many rows does each wrong circuit fail, and would
    // the shown rows alone have caught it?
    for (const w of lv.wrong) {
      const r = SPICE.runLevel(lv, w.circuit);
      const bad = r.rows.map((x, i) => (x.passed ? -1 : i)).filter((i) => i >= 0);
      const seen = bad.filter((i) => lv.showRows.includes(i)).length;
      console.log('    “' + w.why + '”: fails ' + bad.length + ' of ' + r.rows.length + ' rows, ' + seen + ' of them shown');
    }
  }
  // extra builds the hints talk about
  for (const x of lv.extras || []) {
    const lvx = x.palette ? Object.assign({}, lv, { palette: x.palette, id: lv.id + '~' }) : lv;
    const r = SPICE.runLevel(lvx, x.circuit);
    ok(r.passed, lv.id + ': the extra build “' + x.name + '” fails' + (r.firstFail >= 0 ? ' at row ' + r.firstFail + ': ' + r.rows[r.firstFail].message : '') + ' ' + r.errors.join('; '));
    // stars against the level's own par (runLevel on lvx memoises par by id, so compute them here)
    const le = (a, b) => b == null || (a != null && a <= b);
    const stars = !r.passed ? 0 : !le(r.metrics.cost, res.metrics.cost) ? 1 : !le(r.metrics.delay, res.metrics.delay) ? 2 : 3;
    console.log('  extra build “' + x.name + '”' + (x.palette ? ' [palette ' + x.palette.join(' ') + ']' : '') + ': passes ' + r.passed +
      ', parts ' + r.metrics.parts + ', cost ' + r.metrics.cost + ', delay ' + r.metrics.delay + ' -> ' + stars + ' star(s) against par');
    if (x.stars != null) ok(stars === x.stars, lv.id + ': “' + x.name + '” should earn ' + x.stars + ' star(s), earns ' + stars);
  }
  // palette
  for (const c of lv.solution.comps) ok(lv.palette.includes(c.type), lv.id + ': reference uses ' + c.type + ' outside the palette');
  // groups / showRows
  for (const g of lv.groups || []) for (const b of g.bits) ok(lv.inputs.includes(b) || lv.outputs.includes(b), lv.id + ': group ' + g.name + ' names ' + b);
  if (lv.showRows) {
    ok(lv.showRows.length <= 16 && lv.showRows.every((i) => i >= 0 && i < lv.tests.length), lv.id + ': showRows');
    ok(new Set(lv.showRows).size === lv.showRows.length, lv.id + ': showRows repeats a row');
  }
  // layout, netlist, text, time
  const L = layoutCheck(lv, lv.solution);
  console.log('  board: parts >= ' + L.minPart + ' apart, >= ' + L.minIo + ' from switches/lamps; switch pitch ' + L.inStep + ', lamp pitch ' + L.outStep);
  const nl = SPICE.toNetlist(lv, lv.solution);
  const p = SPICE.parseNetlist(lv, nl.body, lv.solution);
  ok(p.errors.length === 0, lv.id + ': netlist parse errors ' + JSON.stringify(p.errors));
  if (p.circuit) ok(SPICE.runLevel(lv, p.circuit).passed, lv.id + ': the netlist round trip fails');
  const longest = Math.max(...nl.body.split('\n').map((s) => s.length));
  console.log('  netlist: ' + nl.body.split('\n').length + ' lines, longest ' + longest + ' characters; round trip passes ' + (p.circuit ? SPICE.runLevel(lv, p.circuit).passed : false));
  textCheck(lv);
  const ms = timeRun(lv, lv.solution);
  console.log('  runLevel on all ' + lv.tests.length + ' rows: ' + ms.toFixed(1) + ' ms (' + (ms / lv.tests.length * 1000).toFixed(0) + ' µs a row)');
  rows.push({ id: lv.id, title: lv.title, ins: lv.inputs.length, outs: lv.outputs.length, n: lv.tests.length, parts: m.parts, cost: m.cost, delay: m.delay, wires: lv.solution.wires.length, ms });
  return res;
}

// ---------------------------------------------------------------- parts
console.log('Parts: LIB numbers vs NAND builds; each part equals the level that unlocks it');
for (const t of Object.keys(PARTS)) {
  const b = nandBuild(SPICE, t);
  ok(b.ok && b.cost === SPICE.LIB[t].cost && b.delay === SPICE.LIB[t].delay, t + ': LIB ' + SPICE.LIB[t].cost + '/' + SPICE.LIB[t].delay + ' vs NAND build ' + b.cost + '/' + b.delay + ' ok=' + b.ok);
  const home = MAIN.find((l) => l.unlocks === t);
  if (home) {
    const pins = SPICE.LIB[t].pins;
    const ins = pins.filter((p) => p.dir === 'in').map((p) => p.name), outs = pins.filter((p) => p.dir === 'out').map((p) => p.name);
    ok(JSON.stringify(ins) === JSON.stringify(home.inputs) && JSON.stringify(outs) === JSON.stringify(home.outputs), t + ': pins are the IO of ' + home.id);
    const bad = home.tests.filter((r) => JSON.stringify(SPICE.LIB[t].eval(home.inputs.map((n) => r.inputs[n]))) !== JSON.stringify(home.outputs.map((o) => r.expected[o])));
    ok(bad.length === 0, t + ': eval differs from ' + home.id + ' on ' + bad.length + ' rows');
  }
  console.log('  ' + t.padEnd(5) + ' cost ' + SPICE.LIB[t].cost + ', delay ' + SPICE.LIB[t].delay + ', ' + SPICE.partGeom(t).rect.join(' ') + (home ? ', = ' + home.id : ''));
}

for (const lv of MAIN) checkLevel(lv, true);
for (const lv of SIDE) {
  checkLevel(lv, false);
  const home = MAIN.find((m) => m.id === lv.parent);
  const owned = new Set(home.palette.concat([home.unlocks]).concat(MAIN.filter((m) => m.num < home.num).map((m) => m.unlocks)));
  for (const t of lv.palette) ok(owned.has(t), lv.id + ': palette has ' + t + ', not owned after ' + home.id);
}

console.log('\nSummary');
console.log('id       title        in out rows  parts cost delay wires  runLevel');
for (const r of rows) console.log(r.id.padEnd(8), r.title.padEnd(10 - Math.floor(r.title.length / 1)), String(r.ins).padStart(3), String(r.outs).padStart(3), String(r.n).padStart(5), String(r.parts).padStart(6), String(r.cost).padStart(4), String(r.delay).padStart(5), String(r.wires).padStart(5), (r.ms.toFixed(1) + ' ms').padStart(10));
console.log(failures ? '\n' + failures + ' check(s) failed' : '\nall checks passed');
process.exit(failures ? 1 : 0);
