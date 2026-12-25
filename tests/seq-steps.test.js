// v1.5: the step lists of the 时序与存储器 tier (seq-1 … seq-7, CONTRACT §6 "Sequence levels", docs/DESIGN-v15-seq.md §2).
// A sequence level is only as good as its steps: a circuit is right when it passes them, so they must tell every
// wrong circuit from a right one. (The first lists of the design did not: a memory with a data wire missing, a zero
// lamp that looked at one bit of four, a clock gated by the address all passed.)
//   1. the expected values follow the goal: worked out here once more, by a spec that shares no code with the levels;
//   2. the level files and the design's data (tools/design-v15/levels-v15.js, checked by check.js) say the same;
//   3. every circuit one wire away from the reference fails: a wire missing, an input fed from another source, two
//      inputs crossed. The few that pass are listed by name: they compute the same, or no list of 32 steps tells them;
//   4. the mistakes a player really makes fail, and other right circuits pass.
// Run: node --test tests/seq-steps.test.js   (node --test tests/ loads it through tests/index.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const IDS = ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7'];
const L = id => SPICE.LEVELS.find(l => l.id === id);
const run = (id, c) => SPICE.runLevel(L(id), c);

/* ---------------------------------------------------------------- 1. the spec */
const D = ['D3', 'D2', 'D1', 'D0'], Q = ['Q3', 'Q2', 'Q1', 'Q0'], B = ['B3', 'B2', 'B1', 'B0'];
const DI = ['DI3', 'DI2', 'DI1', 'DI0'], DO = ['DO3', 'DO2', 'DO1', 'DO0'];
const val = (v, names) => names.reduce((s, n) => s * 2 + v[n], 0);
const show = (names, x) => Object.fromEntries(names.map((n, i) => [n, x === null ? null : (x >> (names.length - 1 - i)) & 1]));
// the inputs of all steps in order → what the lamps show after each one (null: nobody can know it yet)
const edge = (S, k) => k > 0 && S[k - 1].CLK === 0 && S[k].CLK === 1;
const SPEC = {
  'seq-1': S => { let q = null; return S.map(v => { if (v.S) q = 1; if (v.R) q = 0; return { Q: q, QN: q === null ? null : 1 - q }; }); },
  'seq-2': S => { let q = null; return S.map(v => { if (v.E) q = v.D; return { Q: q }; }); },
  'seq-3': S => { let q = null; return S.map((v, k) => { if (edge(S, k)) q = v.D; return { Q: q }; }); },
  'seq-4': S => { let q = null; return S.map((v, k) => { if (edge(S, k) && v.LD) q = val(v, D); return show(Q, q); }); },
  'seq-5': S => { let q = null; return S.map((v, k) => { if (edge(S, k)) q = v.LD ? val(v, D) : q === null ? null : q === 15 ? 0 : q + 1; return show(Q, q); }); },
  'seq-6': S => { const m = [null, null]; return S.map((v, k) => { if (edge(S, k) && v.WE) m[v.A] = val(v, DI); return show(DO, m[v.A]); }); },
  'seq-7': S => { let q = null; return S.map((v, k) => {
    if (edge(S, k)) {
      const b = val(v, B);
      if (v.LD) q = b;
      else if (v.EN && q !== null) q = [q & b, q | b, (q + b) % 16, (q - b + 16) % 16][v.F1 * 2 + v.F0];
    }
    return Object.assign(show(Q, q), { Z: q === null ? null : Number(q === 0) });
  }); }
};
test('seq levels: every step expects what the goal says (a second spec)', () => {
  assert.deepEqual(SPICE.MAIN_LEVELS.filter(l => l.tier === 'seq').map(l => l.id), IDS);
  for (const id of IDS) {
    const lv = L(id), want = SPEC[id](lv.tests.map(t => t.inputs));
    lv.tests.forEach((t, k) => assert.deepEqual(t.expected, want[k], id + ' step ' + k));
    if (id === 'seq-1') for (const t of lv.tests) assert.ok(!(t.inputs.S && t.inputs.R), 'S and R are never both 1: the goal does not say what happens then');
  }
});
// Ten steps are about what a phone shows of the 步骤表 without scrolling (tests/e2e-v15-levels.js, section p): a player
// who reads only those has seen the unknown at power-on, the memory being set, the memory holding, and what the clock does.
test('seq levels: the first ten steps tell the level\'s idea', () => {
  for (const id of IDS) {
    const lv = L(id), S = lv.tests.slice(0, 10), clk = lv.clocks || [];
    const known = k => !Object.values(S[k].expected).includes(null), same = k => JSON.stringify(S[k].expected) === JSON.stringify(S[k - 1].expected);
    const rises = k => clk.some(c => !S[k - 1].inputs[c] && S[k].inputs[c]), moved = k => lv.inputs.some(n => !clk.includes(n) && S[k].inputs[n] !== S[k - 1].inputs[n]);
    const some = f => S.some((t, k) => k > 0 && f(k));
    assert.ok(!known(0), id + ': power-on is unknown');
    assert.ok(some(k => known(k) && known(k - 1) && moved(k) && same(k)), id + ': a switch moves and the lamps keep what they show');
    if (clk.length) assert.ok(some(k => rises(k) && known(k) && known(k - 1) && !same(k)) || some(k => rises(k) && known(k) && !known(k - 1)), id + ': the rising clock puts a value on the lamps');
    else assert.ok(some(k => known(k) && known(k - 1) && moved(k) && !same(k)), id + ': a switch changes what the lamps show');
  }
});

/* ---------------------------------------------------------------- 2. the design's data */
const pins = w => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join(' ');
const plain = c => ({ comps: c.comps.map(p => [p.id, p.type, p.x, p.y].join(' ')).sort(), wires: c.wires.map(pins).sort() });
test('seq levels: the level files say what the design\'s data says (tools/design-v15/levels-v15.js)', () => {
  const dir = path.join(__dirname, '..', 'tools', 'design-v15');
  // read against a copy of the LIB: the design installs its own parts, and this process's SPICE stays as it is
  const LIB = Object.assign({}, SPICE.LIB);
  Object.keys(require(path.join(dir, 'parts.js')).PARTS).forEach(k => { delete LIB[k]; });
  const design = require(path.join(dir, 'levels-v15.js'))({ LIB, _lv: SPICE._lv }).MAIN;
  assert.deepEqual(design.map(l => l.id), IDS);
  for (const d of design) {
    const lv = L(d.id);
    for (const f of ['tier', 'num', 'title', 'goal', 'mode', 'sequence', 'clocks', 'inputs', 'outputs', 'palette', 'layout', 'tests', 'unlocks', 'hints', 'tutorial']) {
      assert.deepEqual(f === 'hints' ? lv.hints.slice(0, d.hints.length) : lv[f], d[f], d.id + ' ' + f);
    }
    assert.deepEqual(lv.groups || [], d.groups || [], d.id + ' groups');
    assert.equal(!!lv.rails, !!d.rails, d.id + ' rails');
    assert.deepEqual(plain(lv.solution), plain(d.solution), d.id + ' solution');
    assert.deepEqual(lv.wrong.map(w => w.why), d.wrong.map(w => w.why), d.id + ' wrong circuits');
    lv.wrong.forEach((w, i) => assert.deepEqual(plain(w.circuit), plain(d.wrong[i].circuit), d.id + ' wrong: ' + w.why));
  }
});

/* ---------------------------------------------------------------- 3. one wire away from the reference */
const pinsOf = (type, dir) => SPICE.LIB[type].pins.filter(p => p.dir === dir).map(p => p.name);
const at = key => { const i = key.lastIndexOf('.'); return { comp: key.slice(0, i), pin: key.slice(i + 1) }; };
function* oneWireAway(lv) {
  const ref = lv.solution, type = Object.fromEntries(ref.comps.map(c => [c.id, c.type]));
  const drives = p => (type[p.comp] ? pinsOf(type[p.comp], 'out').includes(p.pin) : !p.comp.startsWith('OUT:'));
  const wires = ref.wires.map(w => (drives(w.a) ? [w.a, w.b] : [w.b, w.a]).map(p => p.comp + '.' + p.pin));   // [source, input]
  const sources = lv.inputs.map(n => 'IN:' + n + '.P').concat(...ref.comps.map(c => pinsOf(c.type, 'out').map(p => c.id + '.' + p)), lv.rails ? ['VDD.P', 'GND.P'] : []);
  const build = ws => ({ comps: ref.comps, wires: ws.map((w, i) => ({ id: 'w' + (i + 1), a: at(w[0]), b: at(w[1]) })) });
  for (let i = 0; i < wires.length; i++) {
    const [from, to] = wires[i];
    yield ['no ' + to, build(wires.filter((w, j) => j !== i))];
    for (const s of sources) if (s !== from) yield [to + ' from ' + s, build(wires.map((w, j) => (j === i ? [s, to] : w)))];
    for (let j = i + 1; j < wires.length; j++) {
      if (wires[j][0] === from) continue;
      yield [[to, wires[j][1]].sort().join(' x '), build(wires.map((w, k) => (k === i ? [wires[j][0], to] : k === j ? [from, w[1]] : w)))];
    }
  }
}
// The circuits that pass although they are not the reference.
//   same: they compute the same (the two inputs of an AND, OR, NOR, XOR or HA; X3 reading 「WE 且 A」 instead of A …)
//   missed: wrong, but only for numbers this list does not reach. With 32 steps (the whole list on one screen or two)
//           there is no room for them, and no player builds them: a data pin wired to another part's output
const PASS = {
  'seq-1': { same: ['X1.A x X1.B', 'X2.A x X2.B'], missed: [] },
  'seq-2': { same: ['X2.A x X2.B', 'X3.A x X3.B', 'X1.A from X2.Y'], missed: [] },   // R = 非(D 且 E) 且 E
  'seq-3': { same: [], missed: [] },
  'seq-4': { same: [], missed: [] },
  'seq-5': { same: ['X3.A x X3.B', 'X4.A x X4.B', 'X5.A x X5.B'], missed: [] },
  'seq-6': { same: ['X4.A x X4.B', 'X5.A x X5.B', 'X3.A from X5.Y'], missed: ['X2.D1 from X1.Q2', 'X2.D0 from X1.Q1'] },
  'seq-7': {
    same: ['X1.A3 x X1.B3', 'X7.A x X7.B',   // the top bit of ACC and of B: the same sum, difference, 与 and 或 in four bits
      // the zero detector: any order of the four bits (and of its two halves)
      'X8.A x X8.B', 'X8.A x X9.A', 'X8.A x X9.B', 'X8.B x X9.A', 'X8.B x X9.B', 'X9.A x X9.B', 'X10.A x X10.B',
      'X10.B x X8.A', 'X10.B x X8.B', 'X10.A x X9.A', 'X10.A x X9.B'],
    missed: ['X3.B from X1.C', 'X4.B from X1.Y0', 'X9.B from X6.Y']
  }
};
for (const id of IDS) {
  test('seq levels: ' + id + ': a circuit one wire away from the reference fails', () => {
    const lv = L(id), passing = [];
    let n = 0;
    for (const [name, c] of oneWireAway(lv)) { n++; if (SPICE.runLevel(lv, c).passed) passing.push(name); }
    assert.ok(n >= 37, id + ': ' + n + ' circuits tried');
    assert.deepEqual(passing.sort(), PASS[id].same.concat(PASS[id].missed).sort(), id + ': the ones that pass, of ' + n);
  });
}

/* ---------------------------------------------------------------- 4. mistakes players make, and other right answers */
const range = n => Array.from({ length: n }, (_, i) => i);
const wiresOf = id => L(id).solution.wires.map(w => w.a.comp + '.' + w.a.pin + '-' + w.b.comp + '.' + w.b.pin);
const fails = (id, what, comps, wires) => { const r = run(id, circuit(comps, wires)); assert.deepEqual(r.errors, [], id + ': ' + what); assert.equal(r.passed, false, id + ': ' + what + ' passes'); return r; };
const passes = (id, what, comps, wires, stars) => { const r = run(id, circuit(comps, wires)); assert.deepEqual(r.errors, [], id + ': ' + what); assert.equal(r.passed, true, id + ': ' + what + ' fails at step ' + r.firstFail); if (stars) assert.equal(r.stars, stars, id + ': ' + what); };
const swap = (list, a, b) => list.map(s => s.split(a).join('\u0000').split(b).join(a).split('\u0000').join(b));   // every a ⇄ b

test('seq-1: plausible mistakes fail, other latches pass', () => {
  const nor = L('seq-1').solution.comps;
  fails('seq-1', 'the lamps swapped', nor, ['IN:R.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:QN.P', 'IN:S.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Q.P']);
  fails('seq-1', 'an OR that holds itself: no reset', [comp('X1', 'OR', 300, 200), comp('X2', 'NOT', 500, 400)],
    ['IN:S.P-X1.A', 'X1.Y-X1.B', 'X1.Y-OUT:Q.P', 'X1.Y-X2.A', 'X2.Y-OUT:QN.P']);
  fails('seq-1', 'each NOR fed back to itself', nor, ['IN:R.P-X1.A', 'X1.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:S.P-X2.A', 'X2.Y-X2.B', 'X2.Y-OUT:QN.P']);
  passes('seq-1', 'S and R swapped, and the lamps too', nor, ['IN:S.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:QN.P', 'IN:R.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Q.P'], 3);
  passes('seq-1', 'QN from a NOT', nor.concat([comp('X3', 'NOT', 600, 500)]),
    ['IN:R.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:S.P-X2.A', 'X1.Y-X2.B', 'X1.Y-X3.A', 'X3.Y-OUT:QN.P']);
});

test('seq-2: plausible mistakes fail, a latch of NOR gates passes', () => {
  const N = comp('X1', 'NOT', 260, 420), S = comp('X2', 'AND', 440, 200), R = comp('X3', 'AND', 440, 400), M = comp('X4', 'SR', 640, 300);
  const set = ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X4.S'], reset = ['IN:D.P-X1.A', 'X1.Y-X3.A', 'IN:E.P-X3.B', 'X3.Y-X4.R'], lamp = ['X4.Q-OUT:Q.P'];
  fails('seq-2', 'E not used: S = D, R = 非D', [N, M], ['IN:D.P-X4.S', 'IN:D.P-X1.A', 'X1.Y-X4.R'].concat(lamp));
  fails('seq-2', 'R = 非E', [N, S, M], set.concat(['IN:E.P-X1.A', 'X1.Y-X4.R'], lamp));
  fails('seq-2', 'R = E', [S, M], set.concat(['IN:E.P-X4.R'], lamp));
  fails('seq-2', 'S = E, R = 非D', [N, M], ['IN:E.P-X4.S', 'IN:D.P-X1.A', 'X1.Y-X4.R'].concat(lamp));
  fails('seq-2', 'S = D without E', [N, R, M], ['IN:D.P-X4.S'].concat(reset, lamp));
  fails('seq-2', 'the lamp on QN', [N, S, R, M], set.concat(reset, ['X4.QN-OUT:Q.P']));
  fails('seq-2', 'D and E swapped', [N, S, R, M], swap(set.concat(reset, lamp), 'IN:D.P', 'IN:E.P'));
  passes('seq-2', 'two NOR in place of the SR', [N, S, R, comp('X4', 'NOR', 640, 200), comp('X5', 'NOR', 640, 400)],
    ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'IN:D.P-X1.A', 'X1.Y-X3.A', 'IN:E.P-X3.B', 'X3.Y-X4.A', 'X5.Y-X4.B', 'X2.Y-X5.A', 'X4.Y-X5.B', 'X4.Y-OUT:Q.P']);
});

test('seq-3: plausible mistakes fail', () => {
  const N = comp('X1', 'NOT', 260, 420), M = comp('X2', 'DLATCH', 440, 260), V = comp('X3', 'DLATCH', 640, 260);
  const w = wiresOf('seq-3'), but = (from, to) => w.map(s => (s === from ? to : s));
  fails('seq-3', 'both latches on 非CLK', [N, M, V], but('IN:CLK.P-X3.E', 'X1.Y-X3.E'));
  fails('seq-3', 'the lamp on the first latch', [N, M, V], but('X3.Q-OUT:Q.P', 'X2.Q-OUT:Q.P'));
  fails('seq-3', 'both latches take D', [N, M, V], but('X2.Q-X3.D', 'IN:D.P-X3.D'));
  fails('seq-3', 'one latch, D gated by CLK', [comp('X1', 'AND', 300, 300), M], ['IN:CLK.P-X1.A', 'IN:D.P-X1.B', 'X1.Y-X2.D', 'IN:CLK.P-X2.E', 'X2.Q-OUT:Q.P']);
  fails('seq-3', 'one gated SR', [N, comp('X2', 'AND', 440, 200), comp('X3', 'AND', 440, 400), comp('X4', 'SR', 640, 300)],
    ['IN:D.P-X2.A', 'IN:CLK.P-X2.B', 'IN:D.P-X1.A', 'X1.Y-X3.A', 'IN:CLK.P-X3.B', 'X2.Y-X4.S', 'X3.Y-X4.R', 'X4.Q-OUT:Q.P']);
});

test('seq-4: plausible mistakes fail, a selector of gates passes', () => {
  const p = L('seq-4').solution.comps, dff = p.slice(0, 4), mux = p.slice(4), w = wiresOf('seq-4');
  const lamps = range(4).map(i => 'X' + (i + 1) + '.Q-OUT:Q' + (3 - i) + '.P'), clock = src => range(4).map(i => src + '-X' + (i + 1) + '.CLK');
  const each = f => [].concat(...range(4).map(f)), sw = i => 'IN:D' + (3 - i) + '.P';
  fails('seq-4', 'LD and CLK swapped', p, swap(w, 'IN:LD.P', 'IN:CLK.P'));
  fails('seq-4', 'the MUX inputs swapped on bit 0 only', p, w.map(s => (s === 'X4.Q-X8.A' ? 'X4.Q-X8.B' : s === 'IN:D0.P-X8.B' ? 'IN:D0.P-X8.A' : s)));
  fails('seq-4', 'the hold loop taken before the DFF', p, w.map(s => s.replace(/^X\d\.Q-(X\d)\.A$/, '$1.Y-$1.A')));
  fails('seq-4', 'D 且 LD: the number is gone when LD = 0', dff.concat(range(4).map(i => comp('X' + (i + 5), 'AND', 420, 120 + 130 * i))),
    each(i => [sw(i) + '-X' + (i + 5) + '.A', 'IN:LD.P-X' + (i + 5) + '.B', 'X' + (i + 5) + '.Y-X' + (i + 1) + '.D']).concat(lamps, clock('IN:CLK.P')));
  fails('seq-4', '(D 且 LD) 或 Q: a 1 never leaves', dff.concat(range(4).map(i => comp('X' + (i + 5), 'AND', 300, 120 + 130 * i)), range(4).map(i => comp('X' + (i + 9), 'OR', 460, 120 + 130 * i))),
    each(i => [sw(i) + '-X' + (i + 5) + '.A', 'IN:LD.P-X' + (i + 5) + '.B', 'X' + (i + 5) + '.Y-X' + (i + 9) + '.A', 'X' + (i + 1) + '.Q-X' + (i + 9) + '.B', 'X' + (i + 9) + '.Y-X' + (i + 1) + '.D']).concat(lamps, clock('IN:CLK.P')));
  for (const [bit, d, m] of [[3, 'X1', 'X5'], [1, 'X3', 'X7']]) {
    fails('seq-4', '… the same on bit ' + bit + ' only', dff.concat(mux.filter(c => c.id !== m), [comp('X9', 'AND', 300, 300), comp('X10', 'OR', 420, 300)]),
      w.filter(s => !s.includes(m + '.')).concat(['IN:D' + bit + '.P-X9.A', 'IN:LD.P-X9.B', 'X9.Y-X10.A', d + '.Q-X10.B', 'X10.Y-' + d + '.D']));
  }
  passes('seq-4', 'AND, AND, OR per bit and one NOT', dff.concat([comp('X5', 'NOT', 200, 560)], range(4).map(i => comp('X' + (i + 6), 'AND', 320, 60 + 140 * i)), range(4).map(i => comp('X' + (i + 10), 'AND', 320, 120 + 140 * i)), range(4).map(i => comp('X' + (i + 14), 'OR', 460, 90 + 140 * i))),
    ['IN:LD.P-X5.A'].concat(each(i => [sw(i) + '-X' + (i + 6) + '.A', 'IN:LD.P-X' + (i + 6) + '.B', 'X' + (i + 1) + '.Q-X' + (i + 10) + '.A', 'X5.Y-X' + (i + 10) + '.B',
      'X' + (i + 6) + '.Y-X' + (i + 14) + '.A', 'X' + (i + 10) + '.Y-X' + (i + 14) + '.B', 'X' + (i + 14) + '.Y-X' + (i + 1) + '.D']), lamps, clock('IN:CLK.P')));
});

test('seq-5: plausible mistakes fail, other counters pass with fewer stars', () => {
  const p = L('seq-5').solution.comps, w = wiresOf('seq-5'), by = m => w.map(s => m[s] || s);
  const plus = [p[0], comp('X2', 'ADD4', 260, 320)].concat(p.slice(5));   // REG4, ADD4, four MUX
  const adder = extra => w.filter(s => !/X[2-5]\./.test(s)).concat(range(4).map(i => 'X1.Q' + i + '-X2.A' + i), extra, range(4).map(i => 'X2.S' + i + '-X' + (9 - i) + '.A'));
  fails('seq-5', 'REG4 LD on CLK', p, by({ 'VDD.P-X1.LD': 'IN:CLK.P-X1.LD' }));
  fails('seq-5', 'the HA of bit 1 with S and C swapped', p, by({ 'X3.C-X4.B': 'X3.S-X4.B', 'X3.S-X8.A': 'X3.C-X8.A' }));
  fails('seq-5', 'counts from the switches: D + 1', p, w.map(s => s.replace(/^X1\.Q(\d)-(X[2-5]\.[AB])$/, 'IN:D$1.P-$2')));
  fails('seq-5', 'XOR of neighbours, no carry', [p[0], p[1], comp('X3', 'XOR', 260, 390), comp('X4', 'XOR', 260, 260)].concat(p.slice(4)),
    w.filter(s => !/X[34]\.|X5\.B/.test(s)).concat(['X1.Q1-X3.A', 'X1.Q0-X3.B', 'X1.Q2-X4.A', 'X1.Q1-X4.B', 'X1.Q2-X5.B', 'X4.Y-X7.A', 'X3.Y-X8.A']));
  fails('seq-5', 'ADD4 that adds the switch LD', plus, adder(['IN:LD.P-X2.CIN']));
  passes('seq-5', 'ADD4 with the 1 on B0', plus, adder(['VDD.P-X2.B0']), 1);
  passes('seq-5', 'four HA, the first with VDD', [p[0], comp('X2', 'HA', 260, 510), p[2], p[3], comp('X5', 'HA', 260, 120)].concat(p.slice(5)),
    w.filter(s => !/X2\.|X5\.|X3\.B/.test(s)).concat(['X1.Q0-X2.A', 'VDD.P-X2.B', 'X2.S-X9.A', 'X2.C-X3.B', 'X1.Q3-X5.A', 'X4.C-X5.B', 'X5.S-X6.A']), 1);
});

test('seq-6: plausible mistakes fail, NOR in the write decoder passes (two cost over par)', () => {
  const p = L('seq-6').solution.comps, w = wiresOf('seq-6'), without = (...ids) => p.filter(c => !ids.includes(c.id)), no = re => w.filter(s => !re.test(s));
  fails('seq-6', 'word 1 written whenever A = 1 (WE forgotten)', without('X5'), no(/X5\./).concat(['IN:A.P-X2.LD']));
  fails('seq-6', 'word 0 written whenever WE = 1', without('X3', 'X4'), no(/X[34]\./).concat(['IN:WE.P-X1.LD']));
  fails('seq-6', 'word 1 written whenever WE = 1', without('X5'), no(/X5\./).concat(['IN:WE.P-X2.LD']));
  fails('seq-6', 'LD by A, the clock gated by WE', without('X5'), no(/X[345]\.|\.CLK$/).concat(['IN:A.P-X3.A', 'X3.Y-X1.LD', 'IN:A.P-X2.LD', 'IN:CLK.P-X4.A', 'IN:WE.P-X4.B', 'X4.Y-X1.CLK', 'X4.Y-X2.CLK']));
  fails('seq-6', 'the read MUX on WE', p, w.map(s => s.replace(/^IN:A\.P-(X[6-9]\.S)$/, 'IN:WE.P-$1')));
  fails('seq-6', 'WE and CLK swapped', p, swap(w, 'IN:WE.P', 'IN:CLK.P'));
  fails('seq-6', 'word 1 gets no data', p, no(/-X2\.D\d$/));
  passes('seq-6', 'LD0 = 或非(A, 非WE)', [p[0], p[1], comp('X3', 'NOT', 240, 170), comp('X4', 'NOR', 240, 290)].concat(p.slice(4)),
    no(/X[34]\./).concat(['IN:WE.P-X3.A', 'X3.Y-X4.B', 'IN:A.P-X4.A', 'X4.Y-X1.LD']), 2);
});

test('seq-7: plausible mistakes fail, other zero detectors pass', () => {
  const p = L('seq-7').solution.comps, w = wiresOf('seq-7'), without = re => p.filter(c => !re.test(c.id)), no = re => w.filter(s => !re.test(s));
  const as = (id, type) => p.map(c => (c.id === id ? Object.assign({}, c, { type }) : c));
  fails('seq-7', 'REG4 LD on the switch LD alone: nothing is computed', without(/^X7$/), no(/X7\./).concat(['IN:LD.P-X2.LD']));
  fails('seq-7', 'the MUX on 非EN: EN wins over LD', p.concat([comp('X11', 'NOT', 360, 560)]), w.map(s => s.replace(/^IN:LD\.P-(X[3-6]\.S)$/, 'X11.Y-$1')).concat(['IN:EN.P-X11.A']));
  fails('seq-7', 'LD and EN swapped', p, swap(w, 'IN:LD.P', 'IN:EN.P'));
  fails('seq-7', 'F1 and F0 swapped', p, swap(w, 'IN:F1.P', 'IN:F0.P'));
  fails('seq-7', 'B − ACC instead of ACC − B', p, w.map(s => s.replace(/^X2\.Q(\d)-X1\.A\d$/, 'X2.Q$1-X1.B$1').replace(/^IN:B(\d)\.P-X1\.B\d$/, 'IN:B$1.P-X1.A$1')));
  fails('seq-7', 'Z of the number on its way into REG4', p, w.map(s => s.replace(/^X2\.Q(\d)-(X[89]\.[AB])$/, (m, b, to) => 'X' + (6 - b) + '.Y-' + to)));
  for (const pin of ['X8.A', 'X8.B', 'X9.A']) fails('seq-7', 'Z without ' + pin, p, w.filter(s => !s.endsWith('-' + pin)));
  fails('seq-7', 'Z not inverted', as('X10', 'OR'), w);
  fails('seq-7', 'no MUX: B never gets in', without(/^X[3-6]$/), no(/X[3-6]\./).concat(range(4).map(b => 'X1.Y' + b + '-X2.D' + b)));
  passes('seq-7', 'Z by OR, OR, OR, NOT', as('X10', 'OR').concat([comp('X11', 'NOT', 800, 560)]), no(/^X10\.Y/).concat(['X10.Y-X11.A', 'X11.Y-OUT:Z.P']));
  passes('seq-7', 'LD 或 EN by NOR and NOT', as('X7', 'NOR').concat([comp('X11', 'NOT', 720, 400)]), no(/^X7\.Y/).concat(['X7.Y-X11.A', 'X11.Y-X2.LD']));
});
