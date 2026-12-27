// Side levels of the mos group (支线练习关, CONTRACT §13, v1.2): mos-1s1, mos-1s2 (wiring), mos-2s1, mos-2s2 (NMOS), mos-3s1 (PMOS), mos-3s2 (R),
// mos-3s3 (PMOS), mos-4s1 (a CMOS pair on a new job), mos-4s2 (two NMOS side by side, v1.3), mos-5s1, mos-5s2 (the NAND
// chip). See docs/NOTES-v12-side-mos.md and docs/NOTES-v13-fix-content.md (v1.3: mos-3s2 and mos-3s3 swapped, mos-4s2 new).
// Checks: ids and fields, the palette holds only parts owned by then, the references pass with ★★★ and the designed
// par, every wrong circuit fails, a sloppy but correct circuit passes with fewer stars, the hints (3, ≤ 100 characters,
// the §6 typography) and their claims in the simulator, the hint steps of tests/steps/mos.js, the text fragment
// text/side-mos.json, and no spoilers (no later main level's function, reference or hint step).
// Run: node --test tests/side-mos.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'src', 'logic.js'));
require(path.join(ROOT, 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const { STEPS, EXCEPTIONS } = require(path.join(__dirname, 'steps', 'mos.js'));
const TEXT = JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'side-mos.json'), 'utf8'));

const MINE = ['mos-1s1', 'mos-1s2', 'mos-2s1', 'mos-2s2', 'mos-3s1', 'mos-3s2', 'mos-3s3', 'mos-4s1', 'mos-4s2', 'mos-5s1', 'mos-5s2'];
const L = id => SPICE.LEVELS.find(l => l.id === id);
// a hint may name an earlier main level by its title (「照「N 管下拉」那一关」, v1.3 fix-content; tests/levels.test.js)
const EARLIER_TITLE = (lv, q) => SPICE.LEVELS.some(x => !x.side && x.title === q && SPICE.LEVELS.indexOf(x) < SPICE.LEVELS.indexOf(lv));
const MAIN = SPICE.LEVELS.filter(l => !l.side);
const run = (id, c) => SPICE.runLevel(L(id), c);
const says = (id, n, ...res) => { for (const re of res) assert.match(L(id).hints[n - 1], re, id + ' hint ' + n + ' no longer says ' + re + ': prove its claims again'); };
const textOf = id => TEXT.levels[id] || {};

// Independent specification of each side level (not read from the level files).
const SPEC = {
  'mos-1s1': [['A'], ['L1', 'L2'], v => ({ L1: v.A, L2: v.A })],
  'mos-1s2': [['A', 'B'], ['L1', 'L2', 'L3'], v => ({ L1: v.B, L2: v.A, L3: v.B })],
  'mos-2s1': [['A'], ['Y', 'Z'], v => ({ Y: 1 - v.A, Z: 1 - v.A })],
  'mos-2s2': [['A', 'B'], ['Y'], v => ({ Y: v.A ? v.B : 1 })],
  'mos-3s1': [['A'], ['Y', 'Z'], v => ({ Y: 1 - v.A, Z: 1 - v.A })],
  'mos-3s2': [['A', 'B'], ['Y', 'Z'], v => ({ Y: 1 - v.A, Z: 1 - v.B })],
  'mos-3s3': [['A', 'B'], ['Y'], v => ({ Y: v.A & (1 - v.B) })],
  'mos-4s1': [['A', 'B'], ['Y'], v => ({ Y: v.A & (1 - v.B) })],
  'mos-4s2': [['A', 'B'], ['Y'], v => ({ Y: 1 - (v.A | v.B) })],
  'mos-5s1': [['A', 'B'], ['Y'], v => ({ Y: 1 - (v.A & v.B) })],
  'mos-5s2': [['A', 'B', 'C'], ['Y'], v => ({ Y: v.C && !(v.A && v.B) ? 0 : 1 })]
};
const MODE = { 'mos-5s1': 'gate', 'mos-5s2': 'gate' };
// The 3-star reference metrics (docs/NOTES-v12-side-mos.md)
const PAR = {
  'mos-1s1': { parts: 0, transistors: 0, staticRows: 0 },
  'mos-1s2': { parts: 0, transistors: 0, staticRows: 0 },
  'mos-2s1': { parts: 1, transistors: 1, staticRows: 1 },
  'mos-2s2': { parts: 1, transistors: 1, staticRows: 1 },
  'mos-3s1': { parts: 1, transistors: 1, staticRows: 1 },
  'mos-3s2': { parts: 2, transistors: 0, staticRows: 3 },
  'mos-3s3': { parts: 1, transistors: 1, staticRows: 1 },
  'mos-4s1': { parts: 2, transistors: 2, staticRows: 0 },
  'mos-4s2': { parts: 2, transistors: 2, staticRows: 3 },
  'mos-5s1': { parts: 1, cost: 1, delay: 1 },
  'mos-5s2': { parts: 2, cost: 2, delay: 2 }
};

// ---------------------------------------------------------------- ids, fields, order, palette
test('side mos: the eleven levels exist, with side, parent, num, tier and mode as CONTRACT §13 says', () => {
  const sides = SPICE.LEVELS.filter(l => l.side && /^mos-/.test(l.parent)).map(l => l.id);
  assert.deepEqual(sides, MINE, 'the mos side levels, in play order');
  for (const id of MINE) {
    const lv = L(id), m = /^(mos-\d)s(\d)$/.exec(id), home = L(m[1]);
    assert.ok(home && !home.side, id + ': its parent is a main level');
    assert.equal(lv.parent, m[1], id + ' parent');
    assert.equal(lv.side, Number(m[2]), id + ' side');
    assert.ok(Math.abs(lv.num - (home.num + lv.side / 10)) < 1e-9, id + ' num = parent num + side / 10');
    assert.equal(lv.tier, home.tier, id + ' tier');
    assert.equal(lv.unlocks, null, id + ' unlocks nothing');
    assert.equal(lv.mode, MODE[id] || 'switch', id + ' mode');
    assert.equal(lv.rails, lv.mode === 'switch' && home.id !== 'mos-1', id + ' rails for transistor practice only');
    if (home.id === 'mos-1') assert.deepEqual(lv.palette, [], id + ' wires only');
    assert.deepEqual(lv.dialogueBefore, [], id + ' plays no dialogue before');
    assert.deepEqual(lv.dialogueAfter, [], id + ' plays no dialogue after');
    for (const f of ['title', 'goal']) assert.ok(typeof lv[f] === 'string' && lv[f].trim(), id + ' ' + f);
    // sorted right after its home (and its earlier siblings)
    const i = SPICE.LEVELS.indexOf(lv), prev = SPICE.LEVELS[i - 1];
    assert.ok(prev.id === lv.parent || (prev.parent === lv.parent && prev.side === lv.side - 1), id + ' follows ' + prev.id);
  }
  assert.deepEqual(MAIN.map(l => l.id).slice(0, 6), ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5', 'gate-1'], 'the main path is unchanged');
});

test('side mos: the 零件栏 holds only parts the player owns by then, each in the level\'s mode', () => {
  for (const id of MINE) {
    const lv = L(id), home = L(lv.parent);
    const owned = new Set();
    for (const m of MAIN.slice(0, MAIN.indexOf(home) + 1)) if (m.unlocks) owned.add(m.unlocks);
    for (const t of lv.palette) {
      assert.ok(owned.has(t), id + ': ' + t + ' is not owned after ' + home.id);
      assert.ok(home.palette.includes(t) || home.unlocks === t, id + ': ' + t + ' is neither in ' + home.id + '\'s palette nor its unlock');
      assert.equal(SPICE.LIB[t].mode, lv.mode, id + ': ' + t + ' mode');
    }
    assert.equal(new Set(lv.palette).size, lv.palette.length, id + ' palette has no duplicates');
    for (const c of lv.solution.comps) assert.ok(lv.palette.includes(c.type), id + ': reference uses ' + c.type);
    lv.wrong.forEach((w, i) => w.circuit.comps.forEach(c => assert.ok(lv.palette.includes(c.type), id + ' wrong ' + i + ': ' + c.type)));
    assert.ok(lv.inputs.length <= 4, id + ': at most 4 inputs (16 rows)');
  }
  // no PMOS before mos-3 teaches it, no resistor or PMOS next to a transistor of the other kind before mos-4
  assert.deepEqual(L('mos-2s1').palette, ['NMOS']);
  assert.deepEqual(L('mos-2s2').palette, ['NMOS']);
  assert.deepEqual(L('mos-3s1').palette, ['PMOS']);
  assert.deepEqual(L('mos-3s2').palette, ['R']);
  assert.deepEqual(L('mos-3s3').palette, ['PMOS']);
  // mos-4s2: NMOS, and PMOS as the one distractor (the pull-up is locked)
  assert.deepEqual(L('mos-4s2').palette, ['NMOS', 'PMOS']);
});

test('side mos: tests are every row in binary order and match the spec', () => {
  for (const id of MINE) {
    const lv = L(id), [ins, outs, fn] = SPEC[id];
    assert.deepEqual(lv.inputs, ins, id + ' inputs');
    assert.deepEqual(lv.outputs, outs, id + ' outputs');
    assert.equal(lv.tests.length, 1 << ins.length, id + ' rows');
    lv.tests.forEach((row, k) => {
      assert.equal(ins.reduce((a, n) => a * 2 + row.inputs[n], 0), k, id + ' row ' + k + ' order');
      const want = fn(Object.assign({}, row.inputs));
      for (const o of outs) assert.equal(row.expected[o], want[o], id + ' row ' + k + ' ' + o);
    });
  }
});

// ---------------------------------------------------------------- references, wrong circuits, stars
test('side mos: every reference passes with ★★★ and the designed par; every wrong circuit fails', () => {
  for (const id of MINE) {
    const lv = L(id), r = run(id, SPICE.cloneCircuit(lv.solution));
    assert.deepEqual(r.errors, [], id + ' errors');
    assert.equal(r.passed, true, id + ' reference fails: ' + (r.firstFail >= 0 ? r.rows[r.firstFail].message : ''));
    assert.equal(r.stars, 3, id + ' stars');
    for (const [k, v] of Object.entries(PAR[id])) {
      assert.equal(r.metrics[k], v, id + ' metrics.' + k);
      assert.equal(r.par[k], v, id + ' par.' + k);
    }
    assert.ok(lv.wrong.length >= 2, id + ' has >= 2 wrong circuits');
    lv.wrong.forEach((w, i) => {
      const q = run(id, w.circuit);
      assert.equal(q.passed, false, id + ' wrong ' + i + ' passes: ' + w.why);
      assert.equal(q.stars, 0);
      assert.ok(w.why.length > 0);
    });
    // netlist round trip
    const nl = SPICE.toNetlist(lv, lv.solution), back = SPICE.parseNetlist(lv, nl.body, lv.solution);
    assert.deepEqual(back.errors, [], id + ' netlist re-parses');
    assert.equal(run(id, back.circuit).passed, true, id + ' round-tripped reference passes');
  }
});

// a circuit from short specs: parts [['M1', 'NMOS'], …] and wires ['M1.G-IN:A.P', …]
const circ = (parts, wires, x0 = 300) => circuit(parts.map(([cid, type], i) => comp(cid, type, x0 + 140 * i, 200 + 120 * (i % 3))), wires);

test('side mos: a sloppy but correct circuit still passes, with fewer stars', () => {
  const stars = (id, c) => { const r = run(id, c); assert.ok(r.passed, id + ' sloppy circuit passes: ' + (r.firstFail >= 0 ? r.rows[r.firstFail].message : r.errors)); return r.stars; };
  // one transistor per lamp: 2 parts > par 1
  assert.equal(stars('mos-2s1', circ([['M1', 'NMOS'], ['M2', 'NMOS']], ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-GND.P', 'M2.D-OUT:Z.P'])), 2);
  assert.equal(stars('mos-3s1', circ([['M1', 'PMOS'], ['M2', 'PMOS']], ['M1.G-IN:A.P', 'M1.S-VDD.P', 'M1.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-VDD.P', 'M2.D-OUT:Z.P'])), 2);
  // a spare transistor left on the board
  assert.equal(stars('mos-2s2', circ([['M1', 'NMOS'], ['M2', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-IN:B.P'])), 2);
  assert.equal(stars('mos-3s3', circ([['M1', 'PMOS'], ['M2', 'PMOS']], ['M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M1.S-IN:A.P'])), 2);
  // two resistors in parallel on lamp Y
  assert.equal(stars('mos-3s2', circ([['R1', 'R'], ['R2', 'R'], ['R3', 'R']], ['R1.1-VDD.P', 'R1.2-OUT:Y.P', 'R3.1-VDD.P', 'R3.2-OUT:Y.P', 'R2.1-OUT:Z.P', 'R2.2-GND.P'])), 2);
  // mos-4s2: one NMOS per switch, and a third one doubling A's: 3 parts > par 2
  assert.equal(stars('mos-4s2', circ([['M1', 'NMOS'], ['M2', 'NMOS'], ['M3', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P',
    'M2.G-IN:B.P', 'M2.D-OUT:Y.P', 'M2.S-GND.P', 'M3.G-IN:A.P', 'M3.D-OUT:Y.P', 'M3.S-GND.P'])), 2);
  // mos-3s3's leaky lamp: ★★ (staticRows 1 > 0)
  assert.equal(stars('mos-4s1', circ([['M1', 'PMOS'], ['R1', 'R']], ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'R1.1-OUT:Y.P', 'R1.2-GND.P'])), 2);
  // a spare chip
  assert.equal(stars('mos-5s1', circ([['X1', 'NAND'], ['X2', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P'])), 2);
  assert.equal(stars('mos-5s2', circ([['X1', 'NAND'], ['X2', 'NAND'], ['X3', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P'])), 2);
});

// ---------------------------------------------------------------- hints, goals, tutorials: §6 rules
test('side mos: 3 hints of at most 100 characters; §6 typography for hints, goals and tutorial bubbles', () => {
  const position = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
  const UI = ['零件', '零件栏', '引脚', '导线', '节点', '画布', '运行测试', '真值表', '网表', '提示', '目标', '任务', '电路',
    '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空'];
  for (const id of MINE) {
    const lv = L(id);
    assert.equal(lv.hints.length, 3, id + ' has 3 hints');
    lv.hints.forEach((h, i) => {
      assert.ok([...h].length <= 100, id + ' hint ' + (i + 1) + ' is ' + [...h].length + ' characters');
      assert.ok(!/答案/.test(h), id + ' hint ' + (i + 1) + ' announces the answer');
    });
    assert.ok(!/[?:]/.test(lv.goal), id + ' goal uses ASCII ? or :');
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), lv.tutorial.map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) {
      assert.ok(!position.test(s), id + ' ' + where + ' uses a screen-position word: ' + s);
      assert.ok(!/\S=\s|\s=\S/.test(s), id + ' ' + where + ': uneven spacing around =: ' + s);
      assert.ok(!s.includes('\u00A0'), id + ' ' + where + ' has a no-break space');
      assert.ok(!/调色板|元件|网络|「运行」/.test(s), id + ' ' + where + ': glossary word: ' + s);
      for (const [, q] of s.matchAll(/“([^”]*)”/g)) {
        assert.ok(!UI.includes(q) && !(q.length >= 4 && lv.goal.includes(q)), id + ' ' + where + ': “' + q + '” takes 「」');
      }
      for (const [, q] of s.matchAll(/「([^」]*)」/g)) assert.ok(UI.includes(q) || lv.goal.includes(q) || EARLIER_TITLE(lv, q), id + ' ' + where + ': 「' + q + '」');
    }
  }
});

function pinOk(lv, key, extra) {
  const i = key.lastIndexOf('.'), cid = key.slice(0, i), pin = key.slice(i + 1);
  const types = {};
  lv.inputs.forEach(n => { types['IN:' + n] = 'IN'; });
  lv.outputs.forEach(n => { types['OUT:' + n] = 'OUT'; });
  if (lv.rails) { types.VDD = 'VDD'; types.GND = 'GND'; }
  lv.locked.forEach(c => { types[c.id] = c.type; });
  Object.assign(types, extra || {});
  return !!types[cid] && SPICE.LIB[types[cid]].pins.some(p => p.name === pin);
}

test('side mos: board, locked parts, circuits and tutorial steps are well-formed', () => {
  for (const id of MINE) {
    const lv = L(id);
    // switches and lamps in 真值表 order
    const byY = (names, pre) => names.slice().sort((a, b) => lv.layout[pre + a].y - lv.layout[pre + b].y);
    assert.deepEqual(byY(lv.inputs, 'IN:'), lv.inputs, id + ' switches in table order');
    assert.deepEqual(byY(lv.outputs, 'OUT:'), lv.outputs, id + ' lamps in table order');
    // locked parts never look like player parts
    for (const c of lv.locked) {
      assert.ok(!/^(M|R|X)[1-9]\d*$/.test(c.id) && c.locked === true, id + ' locked ' + c.id);
      assert.ok(SPICE.LIB[c.type], id + ' locked type ' + c.type);
    }
    for (const w of lv.lockedWires) {
      assert.ok(!/^w[1-9]\d*$/.test(w.id), id + ' locked wire id ' + w.id);
      assert.ok(pinOk(lv, w.a.comp + '.' + w.a.pin) && pinOk(lv, w.b.comp + '.' + w.b.pin), id + ' locked wire ' + w.id);
    }
    // circuits: player ids, real pins, parts not crowded
    for (const [label, c] of [['solution', lv.solution]].concat(lv.wrong.map((w, i) => ['wrong ' + i, w.circuit]))) {
      const own = {};
      for (const p of c.comps) {
        assert.match(p.id, lv.mode === 'switch' ? (p.type === 'R' ? /^R[1-9]\d*$/ : /^M[1-9]\d*$/) : /^X[1-9]\d*$/, id + ' ' + label + ' id ' + p.id);
        assert.ok(p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 600, id + ' ' + label + ' ' + p.id + ' on the board');
        own[p.id] = p.type;
      }
      for (const w of c.wires) {
        assert.match(w.id, /^w[1-9]\d*$/);
        assert.ok(pinOk(lv, w.a.comp + '.' + w.a.pin, own) && pinOk(lv, w.b.comp + '.' + w.b.pin, own), id + ' ' + label + ' wire ' + w.id);
      }
    }
    const pts = lv.solution.comps.concat(lv.locked).map(c => [c.id, c.x, c.y]).concat(Object.entries(lv.layout).map(([k, p]) => [k, p.x, p.y]));
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      assert.ok(Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) >= 90, id + ': ' + pts[i][0] + ' and ' + pts[j][0] + ' too close');
    }
    // tutorial vocabulary (CONTRACT §6)
    const own = {};
    lv.solution.comps.forEach(c => { own[c.id] = c.type; });
    for (const st of lv.tutorial) {
      const t = st.target, u = st.until;
      let m;
      if (t !== null) {
        let ok = ['run', 'netlist', 'truth', 'hint', 'delete'].includes(t);
        if ((m = /^palette:(.+)$/.exec(t))) ok = lv.palette.includes(m[1]);
        else if ((m = /^input:(.+)$/.exec(t))) ok = lv.inputs.includes(m[1]);
        else if ((m = /^output:(.+)$/.exec(t))) ok = lv.outputs.includes(m[1]);
        else if ((m = /^pin:(.+)$/.exec(t))) ok = pinOk(lv, m[1], own);
        assert.ok(ok, id + ' tutorial target ' + t);
      }
      let ok = ['next', 'wired', 'toggled', 'ran', 'passed', 'netlist'].includes(u);
      if ((m = /^placed:(.+)$/.exec(u))) ok = lv.palette.includes(m[1]);
      else if ((m = /^wire:([^-]+)-([^-]+)$/.exec(u))) {
        ok = pinOk(lv, m[1], own) && pinOk(lv, m[2], own);
        const p = /^pin:(.+)$/.exec(t || '');
        if (p) assert.ok(p[1] === m[1] || p[1] === m[2], id + ': a bubble on ' + p[1] + ' waits for a wire on that pin');
      }
      assert.ok(ok, id + ' tutorial until ' + u);
    }
    if (lv.tutorial.length) assert.equal(lv.tutorial[lv.tutorial.length - 1].until, 'ran', id + ': the tutorial ends on 「运行测试」');
  }
});

// ---------------------------------------------------------------- text fragment
test('side mos: text/side-mos.json has client and brief for every level, in play order, and keeps the text rules', () => {
  assert.deepEqual(Object.keys(TEXT.levels), MINE, 'one entry per side level, in play order');
  for (const id of MINE) {
    const e = TEXT.levels[id];
    for (const k of Object.keys(e)) assert.ok(['client', 'brief', 'fact', 'keep'].includes(k), id + ': unknown key ' + k);
    for (const k of ['client', 'brief']) assert.ok(typeof e[k] === 'string' && e[k].trim(), id + ' ' + k);
    assert.equal(typeof e.fact, 'string', id + ' fact');
    assert.notEqual(e.client, 'Δ', id + ': Δ is not the client');
    for (const k of ['client', 'brief', 'fact']) {
      const s = e[k];
      assert.ok(!/调色板|元件|网络|「运行」|泡泡座(?!椅)|\*\*|`|^#/m.test(s), id + ' ' + k + ': banned word or Markdown');
      assert.ok(!/[\u4e00-\u9fff][,;?!:]|[,;?!:][\u4e00-\u9fff]/.test(s), id + ' ' + k + ': half-width punctuation next to Chinese');
      assert.ok(!s.includes('\uFFFD'), id + ' ' + k + ' is not UTF-8');
    }
    const n = [...e.brief].length;
    assert.ok(n >= 20 && n <= 150, id + ' brief fits (' + n + ' characters)');
  }
});

// ---------------------------------------------------------------- hint steps (tests/steps/mos.js)
// What the player reads for a level besides the hints: the goal, the tutorial bubbles (left out on a guided level),
// the client and brief, the palette tooltips and the pass card of the level before it (fact, new part, dialogue after).
function shownText(id, withTutorial) {
  const lv = L(id), prev = SPICE.LEVELS[SPICE.LEVELS.indexOf(lv) - 1];
  const prevText = prev.side ? textOf(prev.id) : (SPICE.LEVEL_STORY[prev.id] || {});
  const t = textOf(id);
  return [lv.goal, t.client || '', t.brief || ''].concat(withTutorial ? lv.tutorial.map(s => s.text) : [],
    lv.palette.map(p => SPICE.LIB[p].desc), [prevText.fact || ''], prev.unlocks ? [SPICE.LIB[prev.unlocks].desc] : [],
    (prevText.dialogueAfter || []).map(d => d.text));
}
const wk = (a, b) => [a, b].sort().join('|');
function guided(lv) {
  const tw = new Set(), placed = [];
  for (const st of lv.tutorial) {
    const m = /^wire:([^-]+)-([^-]+)$/.exec(st.until), p = /^placed:(.+)$/.exec(st.until);
    if (m) tw.add(wk(m[1], m[2]));
    if (p) placed.push(p[1]);
  }
  return lv.solution.wires.length > 0 && lv.solution.wires.every(w => tw.has(wk(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin)))
    && placed.sort().join() === lv.solution.comps.map(c => c.type).sort().join();
}

test('side mos: every level is in STEPS or EXCEPTIONS, and the exception\'s reason holds', () => {
  for (const id of MINE) assert.ok((id in STEPS) !== (id in EXCEPTIONS), id + ' is in STEPS or in EXCEPTIONS, not both');
  assert.deepEqual(Object.keys(STEPS).concat(Object.keys(EXCEPTIONS)).sort(), MINE.slice().sort());
  // mos-5s1: an s1 with nothing to choose. One chip, the chip's own function, and the tutorial dictates every wire.
  const lv = L('mos-5s1');
  assert.equal(lv.side, 1);
  assert.ok(guided(lv), 'mos-5s1 is a guided tutorial level');
  assert.deepEqual(lv.palette, ['NAND']);
  assert.equal(lv.solution.comps.length, 1);
  assert.ok(lv.tests.every(t => t.expected.Y === SPICE.LIB.NAND.eval([t.inputs.A, t.inputs.B])[0]), 'the goal is the chip\'s own function');
  assert.match(lv.hints[2], /「运行测试」/, 'its hint 3 is a how-to that ends on 「运行测试」');
  assert.deepEqual(MINE.filter(id => guided(L(id))), ['mos-5s1'], 'the other tutorials leave a wire to the player');
});

for (const [id, s] of Object.entries(STEPS)) {
  test('side mos: ' + id + ' leaves the player the step (' + s.step + ')', () => {
    L(id).hints.forEach((h, i) => {
      for (const re of s.give.concat(s.hintsOnly || [])) assert.ok(!re.test(h), id + ' hint ' + (i + 1) + ' prints the step (' + re + '): ' + h);
    });
    for (const t of shownText(id, !guided(L(id)))) {
      for (const re of s.give) assert.ok(!re.test(t), id + ': text the player reads prints the step (' + re + '): ' + t);
    }
  });
}

test('side mos: the step patterns catch texts that would give the step away', () => {
  const gives = {
    'mos-1s1': ['从 A 拉出两根线。', 'L2 接到 L1。'],
    'mos-1s2': ['B 接 L3。', 'L1 和 L3 接在一起。'],
    'mos-2s1': ['把漏极 D 连到 Y 和 Z。', '让 Y、Z 都接到 D。', '把 Y 和 Z 连在一起。'],
    'mos-2s2': ['S 接 B 就行。', '把源极 S 连到开关 B。', '开关 B 也能当地用。'],
    'mos-3s1': ['把漏极 D 连到两盏灯。', '灯 Y 连到灯 Z。'],
    'mos-3s3': ['S 接 A。', '开关 A 可以当电源用。'],
    'mos-3s2': ['Y 的电阻接 VDD，Z 的电阻接 GND。', 'Y 要上拉，Z 要下拉。', 'A=0 时 Y 是 1。'],
    'mos-4s1': ['换成一只 NMOS，栅极接 B。', '两个栅极都接 B。', 'NMOS 代替电阻。'],
    'mos-4s2': ['两只 N 管并联。', '两只管子的 D 都接 Y。', '它们都接在 Y 和 GND 之间。', '第二只和 A 那只一样接。', 'D 接 Y，S 接 GND。'],
    'mos-5s2': ['先算 与非(A, B)。', '暗号不全就是与非门的输出。', '第一块的输出接到 Y 那块。']
  };
  for (const [id, texts] of Object.entries(gives)) {
    for (const t of texts) assert.ok(STEPS[id].give.some(re => re.test(t)), id + ': no pattern catches ' + t);
  }
});

// ---------------------------------------------------------------- the hints' claims, in the simulator
const row = (r, ins) => r.rows.find(x => Object.entries(ins).every(([k, v]) => x.inputs[k] === v));

test('side mos: fan-out keeps the first lamp live, crossed wires still respond independently', () => {
  const first = L('mos-1s1'), doors = L('mos-1s2');
  says(first.id, 2, /显示 Z/);
  says(first.id, 3, /一个引脚接过一根导线之后，还能不能再多接一根/);
  for (const A of [0, 1]) {
    const one = SPICE.simulate(first, circ([], ['IN:A.P-OUT:L1.P']), { A });
    assert.deepEqual(one.outputs, { L1: A, L2: 'Z' });
  }
  assert.equal(run(first.id, circ([], ['IN:A.P-OUT:L1.P', 'OUT:L1.P-OUT:L2.P'])).stars, 3);
  says(doors.id, 1, /只把前门开关 A 拨到 1/);
  says(doors.id, 2, /小弯/);
  says(doors.id, 3, /相反的值/);
  const [swapped, shorted] = doors.wrong;
  const read = (work, A, B) => SPICE.simulate(doors, work, { A, B });
  assert.deepEqual(read(doors.solution, 1, 0).outputs, { L1: 0, L2: 1, L3: 0 });
  assert.deepEqual(read(swapped.circuit, 1, 1).outputs, read(doors.solution, 1, 1).outputs);
  for (const A of [0, 1]) {
    const expected = read(doors.solution, A, 1 - A).outputs;
    assert.notDeepEqual(read(swapped.circuit, A, 1 - A).outputs, expected);
    assert.equal(read(shorted.circuit, A, 1 - A).ok, false);
  }
});

test('side mos: mos-2s1 hint claims hold', () => {
  says('mos-2s1', 1, /NMOS 导通的时候，会把漏极 D 所在的节点直接拽到 0，电阻拉不过它。这一关有两盏灯，门口有人（A=1）时，两盏灯都要被拽到 0。/);
  says('mos-2s1', 2, /给每盏灯各自配一只 NMOS 也能过关，只是多用了一个零件，只能拿两颗星。其实只用一只 NMOS 就能拿到三颗星。/);
  says('mos-2s1', 3, /一只 NMOS 导通的时候，只能把漏极 D 所在的那个节点拽到 0。如果想同时让 Y 和 Z 两盏灯都灭掉，导线应该怎么连？/);
  const yOnly = run('mos-2s1', circ([['M1', 'NMOS']], ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-OUT:Y.P']));
  const r1 = row(yOnly, { A: 1 });
  assert.deepEqual([r1.actual.Y, r1.actual.Z], [0, 1], 'H1/H3: D on Y pulls Y to 0 over its resistor, Z stays 1');
  const two = run('mos-2s1', circ([['M1', 'NMOS'], ['M2', 'NMOS']], ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-GND.P', 'M2.D-OUT:Z.P']));
  assert.ok(two.passed && two.stars === 2, 'H2: one NMOS per lamp passes with ★★');
  const one = run('mos-2s1', circ([['M1', 'NMOS']], ['M1.G-IN:A.P', 'M1.S-GND.P', 'M1.D-OUT:Y.P', 'OUT:Y.P-OUT:Z.P']));
  assert.equal(one.stars, 3, 'H3: one NMOS with both lamps on its D node: ★★★');
});

test('side mos: mos-3s1 hint claims hold', () => {
  says('mos-3s1', 1, /PMOS 在栅极 G=0 时导通，会把漏极 D 所在的节点接上 VDD，电阻拉不过它。电量不足（A=0）时，两盏灯都要被推到 1。/);
  says('mos-3s1', 2, /给每盏灯各配一只 PMOS 也能过关，但多用了一个零件，只能拿两颗星。其实只用一只 PMOS 就能拿三颗星。/);
  says('mos-3s1', 3, /一只 PMOS 导通的时候，只能把漏极 D 所在的那个节点推到 1。如果想让 Y 和 Z 两盏灯一起亮，导线应该怎么连？/);
  const zOnly = run('mos-3s1', circ([['M1', 'PMOS']], ['M1.G-IN:A.P', 'M1.S-VDD.P', 'M1.D-OUT:Z.P']));
  const r0 = row(zOnly, { A: 0 });
  assert.deepEqual([r0.actual.Y, r0.actual.Z], [0, 1], 'H1/H3: D on Z pushes Z to 1 over its resistor, Y stays 0');
  const two = run('mos-3s1', circ([['M1', 'PMOS'], ['M2', 'PMOS']], ['M1.G-IN:A.P', 'M1.S-VDD.P', 'M1.D-OUT:Y.P', 'M2.G-IN:A.P', 'M2.S-VDD.P', 'M2.D-OUT:Z.P']));
  assert.ok(two.passed && two.stars === 2, 'H2: one PMOS per lamp passes with ★★');
  assert.equal(run('mos-3s1', L('mos-3s1').solution).stars, 3);
});

test('side mos: mos-2s2 hint claims hold', () => {
  says('mos-2s2', 1, /先看真值表里 A=0 的两行：门口没人的时候，电阻把灯拉亮就行了。需要动脑筋的是 A=1 的两行：B=0 时灯要灭，B=1 时灯要亮。/);
  says('mos-2s2', 2, /NMOS 导通时，D 和 S 会连成同一个节点。像「N 管下拉」那一关一样，让 A 控制栅极、D 接 Y，这样 A=1 时 Y 就会跟着 S 的值走；S 要是接地 GND，Y 就是 0。/);
  says('mos-2s2', 3, /如果照搬「N 管下拉」的接法把 S 接到 GND，那 A=1、B=1 那一行灯也会灭掉，可是暗号对了灯应该亮着。既然 A=1 时 Y 要和 B 一样，S 那一头该接什么样的节点呢？/);
  assert.deepEqual(SPICE.runLevel(L('mos-2'), circ([['M1', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P'])).stars, 3, 'H2/H3: that is how 「N 管下拉」 is wired');
  const none = run('mos-2s2', circuit([], []));
  assert.ok(none.rows.filter(r => r.inputs.A === 0).every(r => r.passed), 'H1: with no part the A=0 rows already pass');
  const gnd = run('mos-2s2', circ([['M1', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P']));
  assert.ok(gnd.rows.filter(r => r.inputs.A === 1).every(r => r.actual.Y === 0), 'H2: S on GND, Y is 0 whenever A=1');
  assert.equal(row(gnd, { A: 1, B: 1 }).passed, false, 'H3: … so the row A=1, B=1 fails');
  assert.equal(run('mos-2s2', L('mos-2s2').solution).stars, 3, 'S on a node that is B: ★★★');
});

test('side mos: mos-3s2 hint claims hold', () => {
  says('mos-3s2', 2, /每只电阻都是一头接灯，另一头接一条电源轨：接 VDD，默认值就是 1；接 GND，默认值就是 0。/);
  says('mos-3s2', 3, /灯 Y 只有 N 管往 0 拽，灯 Z 只有 P 管往 1 推。看看各自管子断开的那几行，两盏灯分别是亮还是灭，两只电阻的另一头各该接哪条电源轨呢？/);
  const none = run('mos-3s2', circuit([], []));
  for (const r of none.rows) {
    assert.equal(r.actual.Y, r.inputs.A ? 0 : 'Z', 'H1: Y floats exactly while its NMOS is off');
    assert.equal(r.actual.Z, r.inputs.B ? 'Z' : 1, 'H1: Z floats exactly while its PMOS is off');
  }
  // H1/H2: a resistor sets the default, the transistor overrides it
  const up = run('mos-3s2', circ([['R1', 'R']], ['R1.1-VDD.P', 'R1.2-OUT:Y.P']));
  assert.ok(up.rows.every(r => r.actual.Y === (r.inputs.A ? 0 : 1)), 'Y with a resistor to VDD: 1 by default, 0 when the NMOS conducts');
  const down = run('mos-3s2', circ([['R1', 'R']], ['R1.1-OUT:Y.P', 'R1.2-GND.P']));
  assert.ok(down.rows.every(r => r.actual.Y === 0), 'Y with a resistor to GND: 0 by default');
  const zUp = run('mos-3s2', circ([['R1', 'R']], ['R1.1-VDD.P', 'R1.2-OUT:Z.P']));
  assert.ok(zUp.rows.every(r => r.actual.Z === 1), 'Z with a resistor to VDD: 1 by default');
  assert.equal(run('mos-3s2', L('mos-3s2').solution).stars, 3);
});

test('side mos: mos-3s3 hint claims hold', () => {
  says('mos-3s3', 1, /先看真值表里 B=1 的两行：电池已经充满了，灯要灭，靠电阻拉成 0 就行。需要动脑筋的是 B=0 的两行：A=0 时灯要灭，A=1 时灯要亮。/);
  says('mos-3s3', 2, /PMOS 导通时，D 和 S 会连成同一个节点。让 B 控制栅极、D 接 Y，这样 B=0 时 Y 就会跟着 S 那头走；如果 S 接的是 VDD，Y 就会变成 1。/);
  says('mos-3s3', 3, /如果照着「P 管上拉」那一关把 S 接到 VDD，那 A=0、B=0 那一行灯也会亮，可是充电座上没放电池，灯必须灭着。既然 B=0 时 Y 要和 A 一样，S 那头该接什么样的节点呢？/);
  assert.equal(SPICE.runLevel(L('mos-3'), circ([['M1', 'PMOS']], ['M1.S-VDD.P', 'M1.G-IN:A.P', 'M1.D-OUT:Y.P'])).stars, 3, 'H3: that is how 「P 管上拉」 is wired');
  const none = run('mos-3s3', circuit([], []));
  assert.ok(none.rows.filter(r => r.inputs.B === 1).every(r => r.passed), 'H1: with no part the B=1 rows already pass');
  const vdd = run('mos-3s3', circ([['M1', 'PMOS']], ['M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M1.S-VDD.P']));
  assert.ok(vdd.rows.filter(r => r.inputs.B === 0).every(r => r.actual.Y === 1), 'H2: S on VDD, Y is 1 whenever B=0');
  assert.equal(row(vdd, { A: 0, B: 0 }).passed, false, 'H3: … so the row A=0, B=0 fails');
  assert.equal(run('mos-3s3', L('mos-3s3').solution).stars, 3);
});

test('side mos: mos-4s1 hint claims hold', () => {
  says('mos-4s1', 1, /可以先搭一盏会漏电的版本：PMOS 的 S 接 A、栅极 G 接 B、D 接 Y，再接一只电阻把 Y 拉向 0。这样也能过关，只是电阻会漏电，最多只能拿两颗星。/);
  says('mos-4s1', 2, /这只电阻在 A=1、B=0 那一行会漏电，因为 P 管把 1 送到 Y 了，电阻的另一头却是 0。拿三颗星的办法和「CMOS 反相器」一样：换一只管子，让它只在该把 Y 拉低的时候导通。/);
  says('mos-4s1', 3, /换上来的管子要接在 Y 和 GND 之间。先看看哪几行它必须导通，又有哪些行如果导通了，就会和 P 管一起把 A 直接接到地上造成短路？照着这几行去选管子和接栅极。/);
  const leaky = circ([['M1', 'PMOS'], ['R1', 'R']], ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'R1.1-OUT:Y.P', 'R1.2-GND.P']);
  const r = run('mos-4s1', leaky);
  assert.ok(r.passed && r.stars === 2 && r.metrics.staticRows === 1, 'H1: the charging lamp with its resistor: ★★, one leaking row');
  // H2: the leaking row is A=1, B=0 (no other row has a strong 1 against the resistor's 0)
  const leakRow = r.rows.filter(x => x.sim.nets[x.sim.netOfPin['R1.1']].strength === 'strong' && x.sim.nets[x.sim.netOfPin['R1.1']].value === 1);
  assert.deepEqual(leakRow.map(x => [x.inputs.A, x.inputs.B]), [[1, 0]]);
  // H3: with the PMOS in place, an NMOS between Y and GND: gate on A shorts at A=1, B=0; gate on B gives ★★★
  const withN = g => run('mos-4s1', circ([['M1', 'PMOS'], ['M2', 'NMOS']], ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M2.D-OUT:Y.P', 'M2.S-GND.P', 'M2.G-IN:' + g + '.P']));
  assert.equal(row(withN('A'), { A: 1, B: 0 }).sim.status, 'short', 'H3: conducting at A=1, B=0 joins A to GND with the PMOS');
  assert.equal(withN('B').stars, 3, 'the NMOS with its gate on B: ★★★');
  // a PMOS in the resistor's place cannot do it: whatever its gate, some row fails
  for (const g of ['IN:A.P', 'IN:B.P', 'VDD.P', 'GND.P']) {
    assert.equal(run('mos-4s1', circ([['M1', 'PMOS'], ['M2', 'PMOS']], ['M1.S-IN:A.P', 'M1.G-IN:B.P', 'M1.D-OUT:Y.P', 'M2.S-OUT:Y.P', 'M2.D-GND.P', 'M2.G-' + g])).passed, false);
  }
});

test('side mos: mos-4s2 hint claims hold', () => {
  says('mos-4s2', 1, /那只电阻一直在把灯 Y 往 1 拉。先挑出要求 Y=0 的三行：包括 A=1 的两行，还有 A=0、B=1 的那一行。也就是说，A 和 B 里不管是哪一个为 1，都得能把灯拽灭。/);
  says('mos-4s2', 2, /一只 N 管只能听自己栅极上的那一个开关。照着「N 管下拉」的接法放一只、栅极接 A，这样 A=1 的两行就对了；可 A=0、B=1 那一行灯还亮着，所以 B 也得有自己的一只管子。/);
  says('mos-4s2', 3, /只用 2 个零件就能拿三颗星，因为电阻焊死了，灯灭的那三行谁也避不开那点漏电。负责 B 的那只管子导通时，不管 A 那只通不通，都得把 Y 拽到 0：那它的 D 和 S 各该接在哪个节点上？/);
  const lv = L('mos-4s2');
  const none = run('mos-4s2', circuit([], []));
  assert.ok(none.rows.every(r => r.actual.Y === 1), 'H1: with no part the locked resistor holds Y at 1');
  assert.deepEqual(lv.tests.filter(t => t.expected.Y === 0).map(t => [t.inputs.A, t.inputs.B]), [[0, 1], [1, 0], [1, 1]], 'H1: the three Y=0 rows');
  const a = run('mos-4s2', circ([['M1', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P']));
  assert.ok(a.rows.filter(r => r.inputs.A === 1).every(r => r.passed), 'H2: an NMOS wired as in 「N 管下拉」, gate on A: the A=1 rows pass');
  assert.equal(row(a, { A: 0, B: 1 }).actual.Y, 1, 'H2: … and A=0, B=1 is still lit');
  assert.equal(L('mos-2').title, 'N 管下拉');
  // H3: every correct circuit leaks in the three dark rows (the resistor is locked); 2 parts is the par
  assert.equal(lv.solution.comps.length, 2);
  assert.equal(run('mos-4s2', lv.solution).metrics.staticRows, 3);
  assert.ok(lv.locked.some(c => c.type === 'R' && c.locked), 'the resistor is locked');
  // H3: B's tube hung under A's (no path of its own) fails when A's is off; B's tube with its own path from Y to GND: ★★★
  const under = run('mos-4s2', circ([['M1', 'NMOS'], ['M2', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-M2.D', 'M2.G-IN:B.P', 'M2.S-GND.P']));
  assert.equal(row(under, { A: 0, B: 1 }).passed, false, 'H3: B conducts, A does not: Y is not pulled to 0');
  const own = run('mos-4s2', circ([['M1', 'NMOS'], ['M2', 'NMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P', 'M2.G-IN:B.P', 'M2.D-OUT:Y.P', 'M2.S-GND.P']));
  assert.equal(own.stars, 3, 'the step: B\'s NMOS from Y to GND as well, ★★★');
  // the PMOS (the distractor) cannot be B's tube: whatever its gate, some row fails
  for (const g of ['IN:A.P', 'IN:B.P', 'VDD.P', 'GND.P']) {
    assert.equal(run('mos-4s2', circ([['M1', 'NMOS'], ['M2', 'PMOS']], ['M1.G-IN:A.P', 'M1.D-OUT:Y.P', 'M1.S-GND.P', 'M2.S-OUT:Y.P', 'M2.D-GND.P', 'M2.G-' + g])).passed, false);
  }
});

test('side mos: mos-5s1 hint claims hold', () => {
  says('mos-5s1', 1, /这块芯片里面装着的就是「CMOS 与非门」里的那 4 只管子，只是已经封好了壳：对外只留两个输入和一个输出，电源和地都不用你再自己接了。/);
  says('mos-5s1', 2, /这块芯片的两个输入引脚完全一样，换一下顺序也没关系。想想看，开关和灯，哪一个负责送出信号，哪一个等着接收芯片算出来的结果？/);
  const swapped = run('mos-5s1', circ([['X1', 'NAND']], ['IN:A.P-X1.B', 'IN:B.P-X1.A', 'X1.Y-OUT:Y.P']));
  assert.equal(swapped.stars, 3, 'H2: A and B swapped on the chip: ★★★');
  // H1: the chip computes what mos-5's 4 transistors do
  const m5 = L('mos-5');
  const sw = SPICE.runLevel(m5, m5.solution).rows.map(r => r.actual.Y), chip = run('mos-5s1', L('mos-5s1').solution).rows.map(r => r.actual.Y);
  assert.deepEqual(chip, sw, 'H1: the chip and mos-5\'s 4 transistors give the same table');
});

test('side mos: mos-5s2 hint claims hold', () => {
  says('mos-5s2', 1, /先把真值表里 Y=0 的三行挑出来看看，它们的 C 都是 1，而 A 和 B 都不是全 1。这样看来，Y 本身也像一块与非门：得有两个条件同时成立，它才输出 0。/);
  says('mos-5s2', 2, /只用两块与非门就够拿三颗星。输出 Y 那一块与非门的一个输入直接接 C；另一个输入则必须在暗号不全时为 1，在暗号全对时为 0。/);
  says('mos-5s2', 3, /开关 A 和 B 单独接上去都不符合要求，因为我们需要的这个中间信号在电路里还不存在。你想一想，它应该从哪儿产生出来呢？/);
  const lv = L('mos-5s2');
  assert.ok(lv.tests.filter(t => t.expected.Y === 0).every(t => t.inputs.C === 1 && !(t.inputs.A && t.inputs.B)), 'H1: the Y=0 rows');
  assert.equal(lv.tests.filter(t => t.expected.Y === 0).length, 3, 'H1: three of them');
  for (const s of ['A', 'B']) {
    assert.equal(run('mos-5s2', circ([['X1', 'NAND']], ['IN:' + s + '.P-X1.A', 'IN:C.P-X1.B', 'X1.Y-OUT:Y.P'])).passed, false, 'H2: switch ' + s + ' alone next to C fails');
  }
  assert.equal(run('mos-5s2', lv.solution).stars, 3, 'H2: two chips, ★★★');
  // every circuit of at most 2 chips computing Y is the reference (scratch search in the notes)
  const rows = lv.tests, sig = rows.map(t => ['A', 'B', 'C'].map(n => t.inputs[n]).concat([0]));
  const nand = (a, b) => (a && b ? 0 : 1);
  const want = rows.map(t => t.expected.Y).join('');
  const found = [];
  for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) {
    const x1 = sig.map(s => nand(s[a], s[b]));
    if (x1.join('') === want) found.push('one chip');
    const all = sig.map((s, r) => s.concat([x1[r]]));
    for (let c = 0; c < 5; c++) for (let d = c; d < 5; d++) if (all.map(s => nand(s[c], s[d])).join('') === want) found.push([a, b, c, d].join());
  }
  assert.deepEqual(found, ['0,1,2,4'], 'only 与非(与非(A, B), C)');
});

// ---------------------------------------------------------------- no spoilers
const permutations = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => permutations(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p))));
// the output column of `out` as a function of the inputs taken in the order `names`
function column(lv, out, names) {
  const n = names.length, col = [];
  for (let k = 0; k < (1 << n); k++) {
    const t = lv.tests.find(r => names.every((nm, i) => r.inputs[nm] === ((k >> (n - 1 - i)) & 1)));
    col.push(t.expected[out]);
  }
  return col.join('');
}

// mos-4s2 (v1.3 fix-content C4) computes 非(A 或 B), gate-4's function, on purpose: in switch mode, two NMOS beside each
// other under a locked pull-up. gate-4 is a gate-mode level whose step (NAND then NOT is one AND: 非A 且 非B) no text
// here prints (the step test below), and its complement is gate-3's OR. The finding that asked for this level (and the
// lead) accepted the overlap: the function is printed in gate-4's own goal, the circuit is of another tier.
const SAME_FUNCTION_OK = { 'mos-4s2': { Y: ['gate-4', 'gate-3'] } };
test('side mos: no side level has the function of a later main level that it does not share with an earlier one', () => {
  const g4 = L('gate-4');
  assert.deepEqual(L('mos-4s2').tests.map(t => t.expected.Y), g4.tests.map(t => t.expected.Y), 'the listed overlap holds: mos-4s2 is gate-4\'s NOR');
  assert.notEqual(g4.mode, L('mos-4s2').mode, '… built in another mode');
  for (const id of MINE) {
    const lv = L(id), home = MAIN.indexOf(L(lv.parent));
    // a key starts with its input count, so only main levels with as many inputs as this side level can match it
    // (v1.4: the 运算器 levels have up to ten inputs, whose 10! orders this would otherwise list)
    // (v1.5: a sequence level has steps and a memory, so no output of it is a function of the inputs alone; v1.6: a level in
    // volts has no 0 and 1 at all)
    const tables = ms => new Set(ms.filter(m => !m.sequence && !m.bus && m.mode !== 'stage' && m.mode !== 'analog' && m.inputs.length === lv.inputs.length)
      .flatMap(m => m.outputs.flatMap(o => permutations(m.inputs).map(p => p.length + ':' + column(m, o, p)))));
    const before = tables(MAIN.slice(0, home + 1)), later = tables(MAIN.slice(home + 1));
    for (const o of lv.outputs) {
      if ((SAME_FUNCTION_OK[id] || {})[o]) continue;
      const mine = lv.inputs.length + ':' + column(lv, o, lv.inputs);
      const flip = lv.inputs.length + ':' + column(lv, o, lv.inputs).replace(/[01]/g, c => 1 - c);
      assert.ok(before.has(mine) || !later.has(mine), id + ' output ' + o + ' is a later main level\'s function (' + mine + ')');
      // nor its complement, unless the function itself was solved by then (mos-5s1 is mos-5's NAND: gate-2's AND is its complement)
      if (!before.has(mine)) assert.ok(before.has(flip) || !later.has(flip), id + ' output ' + o + ' is the complement of a later main level\'s function (' + flip + ')');
    }
  }
});

test('side mos: no later main level\'s reference passes a side level, and no side reference passes a later main level', () => {
  for (const id of MINE) {
    const lv = L(id), home = MAIN.indexOf(L(lv.parent));
    for (const m of MAIN.slice(home + 1)) {
      if (m.mode !== lv.mode || m.inputs.join() !== lv.inputs.join() || m.outputs.join() !== lv.outputs.join()) continue;
      const open = c => ({ comps: c.comps, wires: c.wires });
      assert.equal(SPICE.runLevel(Object.assign({}, lv, { palette: m.palette, maxParts: null, locked: [], lockedWires: [] }), open(m.solution)).passed, false, m.id + '\'s reference solves ' + id);
      assert.equal(SPICE.runLevel(Object.assign({}, m, { palette: lv.palette, maxParts: null, locked: lv.locked, lockedWires: lv.lockedWires }), open(lv.solution)).passed, false, id + '\'s reference solves ' + m.id);
    }
  }
});

test('side mos: the NAND practice ties no inputs together, leaves none open and inverts nothing (gate-1 … gate-4 tricks)', () => {
  for (const id of ['mos-5s1', 'mos-5s2']) {
    const lv = L(id), sol = lv.solution;
    const into = {};
    for (const w of sol.wires) {
      for (const [a, b] of [[w.a, w.b], [w.b, w.a]]) if (/^X/.test(a.comp) && a.pin !== 'Y') (into[a.comp + '.' + a.pin] = into[a.comp + '.' + a.pin] || []).push(b.comp + '.' + b.pin);
    }
    for (const c of sol.comps) {
      const a = into[c.id + '.A'] || [], b = into[c.id + '.B'] || [];
      assert.ok(a.length === 1 && b.length === 1, id + ' ' + c.id + ': both inputs wired, once each');
      assert.notEqual(a[0], b[0], id + ' ' + c.id + ': its two inputs are not tied together');
    }
    // no NAND is used as a NOT, and no function of the board is NOT, AND, OR or NOR of two switches
    const r = run(id, sol);
    for (const c of sol.comps) {
      const col = r.rows.map(x => x.sim.pinValues[c.id + '.Y']).join('');
      for (const [x, y] of permutations(lv.inputs).map(p => p.slice(0, 2))) {
        const ev = f => r.rows.map(row => f(row.inputs[x], row.inputs[y])).join('');
        for (const [name, f] of [['NOT', a => 1 - a], ['AND', (a, b) => a & b], ['OR', (a, b) => a | b], ['NOR', (a, b) => 1 - (a | b)]]) {
          assert.notEqual(col, ev(f), id + ' ' + c.id + ' computes ' + name + ' of ' + x + (name === 'NOT' ? '' : ', ' + y));
        }
      }
    }
  }
});

// The steps of the main levels (tests/hints-steps.test.js): none of their give-away patterns may match a side
// text, since a side level's pass card is the last screen before the next main level and the player may play
// the side levels in any order. The STEPS object literal is read out of the test file (data only: regexes, strings).
function mainSteps() {
  const src = fs.readFileSync(path.join(__dirname, 'hints-steps.test.js'), 'utf8');
  const i = src.indexOf('const STEPS = {'), j = src.indexOf('\n};', i);
  assert.ok(i > 0 && j > i, 'STEPS found in tests/hints-steps.test.js');
  return vm.runInNewContext('(' + src.slice(i + 'const STEPS = '.length, j + 2) + ')');
}

test('side mos: no side text prints the hint step of a main level', () => {
  const steps = mainSteps();
  assert.ok(Object.keys(steps).length >= 15, 'the main STEPS were read');
  for (const id of MINE) {
    const lv = L(id), t = textOf(id);
    const texts = [lv.title, lv.goal, t.client, t.brief, t.fact].concat(lv.hints, lv.tutorial.map(s => s.text));
    for (const [mid, s] of Object.entries(steps)) {
      if (MAIN.indexOf(L(mid)) <= MAIN.indexOf(L(lv.parent))) continue; // the home and earlier levels are solved by then
      for (const re of s.give) for (const x of texts) assert.ok(!re.test(x), id + ' prints ' + mid + '\'s step (' + re + '): ' + x);
    }
  }
});

test('side mos: the switch-mode side levels before mos-4 never let a PMOS and an NMOS share a lamp (mos-4\'s CMOS pair)', () => {
  for (const id of ['mos-2s1', 'mos-2s2', 'mos-3s1', 'mos-3s2', 'mos-3s3']) {
    const lv = L(id), types = new Set(lv.palette.concat(lv.locked.map(c => c.type)).filter(t => t !== 'R'));
    if (types.size < 2) continue;
    // mos-3s2: the locked NMOS and PMOS sit on different lamps and different switches; joining the lamps shorts
    const joined = run(id, circ([], ['OUT:Y.P-OUT:Z.P']));
    assert.equal(joined.passed, false, id + ': joining the two lamps fails');
    assert.ok(joined.rows.some(r => r.sim.status === 'short'), id + ': … with a short (A=1, B=0)');
    assert.deepEqual(lv.palette, ['R'], id + ': no transistor to add');
  }
});
