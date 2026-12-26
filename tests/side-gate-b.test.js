// Side levels of group gate-b (CONTRACT §13): XOR under gate-5, XNOR under gate-6, MUX under gate-7, MAJ under gate-8.
// Checks the level data, the text fragment (text/side-gate-b.json), the last-hint steps (tests/steps/gate-b.js), every
// claim the hints make (in the simulator), the star thresholds, and that nothing here spoils a later main level.
// Run: node --test tests/side-gate-b.test.js   (node --test tests/ loads it through tests/index.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const { STEPS, EXCEPTIONS } = require('./steps/gate-b.js');
const PACK = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'text', 'side-gate-b.json'), 'utf8'));
const TEXT = PACK.levels;
const BUILTIN = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'text', 'story.zh-CN.json'), 'utf8'));

const IDS = ['gate-5s1', 'gate-5s2', 'gate-5s3', 'gate-6s1', 'gate-6s2', 'gate-7s1', 'gate-7s2', 'gate-8s1', 'gate-8s2'];
const L = id => SPICE.LEVELS.find(l => l.id === id);
// a hint may name an earlier main level by its title (「照「N 管下拉」那一关」, v1.3 fix-content; tests/levels.test.js)
const EARLIER_TITLE = (lv, q) => SPICE.LEVELS.some(x => !x.side && x.title === q && SPICE.LEVELS.indexOf(x) < SPICE.LEVELS.indexOf(lv));
const run = (id, c) => SPICE.runLevel(L(id), c);
const says = (id, n, ...res) => { for (const re of res) assert.match(L(id).hints[n - 1], re, id + ' hint ' + n + ' no longer says ' + re + ': prove its claims again'); };
// circuit from short specs: parts [['X1', 'XOR'], …] and wires ['IN:A.P-X1.A', …]
const circ = (parts, wires) => circuit(parts.map(([id, type], i) => comp(id, type, 260 + 110 * i, 150 + 70 * (i % 5))), wires);
const MAIN = SPICE.LEVELS.filter(l => !l.side);
const story = id => TEXT[id] || (BUILTIN.levels[id] ? { client: BUILTIN.levels[id].client, brief: BUILTIN.levels[id].brief, fact: BUILTIN.levels[id].fact, after: BUILTIN.levels[id].after } : {});

// Independent specification of each level's function (not read from the level files).
const SPEC = {
  'gate-5s1': [['A', 'S'], ['Y'], v => ({ Y: v.A ^ v.S })],
  'gate-5s2': [['A', 'B', 'C', 'D'], ['Y'], v => ({ Y: (v.A ^ v.B) | (v.C ^ v.D) })],
  'gate-5s3': [['A', 'B'], ['Y'], v => ({ Y: v.A && !v.B ? 0 : 1 })],
  'gate-6s1': [['A', 'B', 'M'], ['Y'], v => ({ Y: (1 - (v.A ^ v.B)) & v.M })],
  'gate-6s2': [['A', 'B', 'C'], ['Y'], v => ({ Y: (v.A + v.B + v.C) % 3 === 0 ? 1 : 0 })],
  'gate-7s1': [['A', 'B', 'S'], ['Y', 'Z'], v => ({ Y: v.S ? v.B : v.A, Z: v.S ? v.A : v.B })],
  'gate-7s2': [['A', 'B', 'S', 'E'], ['Y'], v => ({ Y: v.E & (v.S ? v.B : v.A) })],
  'gate-8s1': [['A', 'B', 'S'], ['Y'], v => ({ Y: (v.A + v.B + v.S) >= 2 ? 1 : 0 })],
  'gate-8s2': [['A', 'B', 'C', 'V'], ['Y'], v => ({ Y: (1 - v.V) & ((v.A + v.B + v.C) >= 2 ? 1 : 0) })]
};
// The 3-star reference metrics (docs/NOTES-v12-side-gate-b.md).
const PAR = {
  'gate-5s1': { parts: 1, cost: 4, delay: 3 },
  'gate-5s2': { parts: 3, cost: 11, delay: 5 },
  'gate-5s3': { parts: 2, cost: 2, delay: 2 },
  'gate-6s1': { parts: 2, cost: 7, delay: 6 },
  'gate-6s2': { parts: 3, cost: 12, delay: 6 },
  'gate-7s1': { parts: 2, cost: 8, delay: 3 },
  'gate-7s2': { parts: 2, cost: 6, delay: 5 },
  'gate-8s1': { parts: 1, cost: 6, delay: 4 },
  'gate-8s2': { parts: 3, cost: 9, delay: 6 }
};

// ---------------------------------------------------------------- level data
test('gate-b side levels: ids, side, parent, num, tier, mode, unlocks; sorted right after their home', () => {
  assert.deepEqual(SPICE.LEVELS.filter(l => /^gate-[5-8]s/.test(l.id)).map(l => l.id), IDS);
  assert.equal(L('gate-5s3').side, 3, 'gate-5 has three side levels (the third practises its three-star idea, v1.3)');
  for (const id of IDS) {
    const lv = L(id), m = /^(gate-[5-8])s([1-3])$/.exec(id), home = L(m[1]);
    assert.ok(lv, id + ' loads');
    assert.equal(lv.parent, m[1], id + ' parent');
    assert.equal(lv.side, +m[2], id + ' side');
    assert.ok(Math.abs(lv.num - (home.num + lv.side / 10)) < 1e-9, id + ' num = home num + side / 10');
    assert.equal(lv.tier, home.tier, id + ' tier');
    assert.equal(lv.mode, 'gate', id + ' mode');
    assert.equal(lv.unlocks, null, id + ' unlocks nothing');
    assert.ok(typeof lv.title === 'string' && lv.title.length > 0, id + ' title');
    assert.deepEqual(lv.dialogueBefore, [], id + ': no dialogue before');
    assert.deepEqual(lv.dialogueAfter, [], id + ': no dialogue after');
    const i = SPICE.LEVELS.indexOf(lv), prev = SPICE.LEVELS[i - 1], next = SPICE.LEVELS[i + 1];
    assert.ok(prev.id === m[1] || prev.parent === m[1], id + ' follows its home or a sibling');
    assert.ok(next.parent === m[1] || !next.side, id + ' is followed by a sibling or the next main level');
  }
  // the level files carry no story text (it lives in the text pack)
  for (const id of IDS) {
    const src = fs.readFileSync(path.join(__dirname, '..', 'src', 'levels', id + '.js'), 'utf8');
    for (const k of ['client', 'brief', 'dialogueBefore', 'dialogueAfter', 'fact']) {
      assert.ok(!new RegExp('^\\s*' + k + '\\s*:|[,{]\\s*' + k + '\\s*:', 'm').test(src), id + ' defines ' + k);
    }
  }
});

// gate-5s3 (v1.3 fix-content C5) practises gate-5's three-star idea, the NAND "detector" that gate-6, gate-7 and gate-8
// build on, not gate-5's unlock (XOR): its 零件栏 is NAND and NOT.
const PRACTISES_IDEA = { 'gate-5s3': ['NAND', 'NOT'] };
test('gate-b side levels: the palette holds only parts owned by then, what the practice needs and at most one distractor', () => {
  assert.ok(L('gate-5').solution.comps.every(c => c.type === 'NAND'), 'gate-5\'s three-star circuit is NAND detectors');
  for (const id of IDS) {
    const lv = L(id), home = L(lv.parent);
    const owned = home.palette.concat([home.unlocks]);
    for (const t of lv.palette) assert.ok(owned.includes(t), `${id}: ${t} is not owned after ${home.id}`);
    if (PRACTISES_IDEA[id]) { assert.deepEqual(lv.palette, PRACTISES_IDEA[id], id + ' palette'); continue; }
    assert.ok(lv.palette.includes(home.unlocks), `${id} practises ${home.unlocks}`);
    assert.ok(lv.solution.comps.some(c => c.type === home.unlocks), `${id}: the reference uses ${home.unlocks}`);
    const used = new Set(lv.solution.comps.map(c => c.type));
    assert.ok(lv.palette.length <= used.size + 1, `${id}: at most one distractor (${lv.palette.join(', ')})`);
    for (const t of lv.palette) assert.equal(SPICE.LIB[t].mode, 'gate', `${id}: ${t} is a gate part`);
    for (const w of lv.wrong) for (const c of w.circuit.comps) assert.ok(lv.palette.includes(c.type), `${id} wrong: ${c.type} not in palette`);
  }
});

test('gate-b side levels: tests cover every row in binary order and match the spec (at most 4 inputs)', () => {
  for (const id of IDS) {
    const lv = L(id), [ins, outs, fn] = SPEC[id];
    assert.deepEqual(lv.inputs, ins, id + ' inputs');
    assert.deepEqual(lv.outputs, outs, id + ' outputs');
    assert.ok(ins.length <= 4, id + ': at most 4 inputs');
    assert.equal(lv.tests.length, 1 << ins.length, id + ' rows');
    lv.tests.forEach((row, k) => {
      assert.equal(ins.reduce((a, n) => a * 2 + row.inputs[n], 0), k, `${id} row ${k} in binary order`);
      const want = fn(Object.assign({}, row.inputs));
      for (const o of outs) assert.equal(row.expected[o], want[o], `${id} row ${k} ${o}`);
    });
  }
});

test('gate-b side levels: board layout (switches and lamps in table order, parts not crowded, ids, wires valid)', () => {
  for (const id of IDS) {
    const lv = L(id);
    const byY = (names, pre) => names.slice().sort((a, b) => lv.layout[pre + a].y - lv.layout[pre + b].y);
    assert.deepEqual(byY(lv.inputs, 'IN:'), lv.inputs, id + ': switches follow the 真值表 columns');
    assert.deepEqual(byY(lv.outputs, 'OUT:'), lv.outputs, id + ': lamps follow the 真值表 columns');
    const pts = lv.solution.comps.map(c => [c.id, c.x, c.y]).concat(Object.entries(lv.layout).map(([k, p]) => [k, p.x, p.y]));
    for (const [, x, y] of pts) assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 600, id + ' on board');
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      assert.ok(Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) >= 90, `${id}: ${pts[i][0]} and ${pts[j][0]} too close`);
    }
    const comps = {};
    lv.inputs.forEach(n => { comps['IN:' + n] = ['P']; });
    lv.outputs.forEach(n => { comps['OUT:' + n] = ['P']; });
    for (const c of [lv.solution].concat(lv.wrong.map(w => w.circuit)).flatMap(k => k.comps)) {
      assert.match(c.id, /^X[1-9]\d*$/, id + ' comp id');
    }
    for (const k of [lv.solution].concat(lv.wrong.map(w => w.circuit))) {
      const here = Object.assign({}, comps);
      k.comps.forEach(c => { here[c.id] = SPICE.LIB[c.type].pins.map(p => p.name); });
      for (const w of k.wires) for (const e of [w.a, w.b]) assert.ok((here[e.comp] || []).includes(e.pin), `${id}: wire end ${e.comp}.${e.pin}`);
    }
  }
});

test('gate-b side levels: tutorial targets and untils use the contract vocabulary', () => {
  for (const id of IDS) {
    const lv = L(id);
    for (const st of lv.tutorial) {
      const t = st.target, u = st.until;
      const okT = t === null || ['run', 'netlist', 'truth', 'hint', 'delete'].includes(t)
        || (/^palette:(.+)$/.test(t) && lv.palette.includes(t.slice(8))) || (/^input:(.+)$/.test(t) && lv.inputs.includes(t.slice(6)));
      assert.ok(okT, `${id}: target ${t}`);
      const okU = ['next', 'wired', 'toggled', 'ran', 'passed', 'netlist'].includes(u) || (/^placed:(.+)$/.test(u) && lv.palette.includes(u.slice(7)));
      assert.ok(okU, `${id}: until ${u}`);
    }
  }
});

// ---------------------------------------------------------------- stars
test('gate-b side levels: the reference gets ★★★ with the designed par; every wrong fails', () => {
  for (const id of IDS) {
    const lv = L(id), r = SPICE.runLevel(lv, SPICE.cloneCircuit(lv.solution));
    assert.deepEqual(r.errors, [], id + ' errors');
    assert.equal(r.passed, true, id + ' reference passes');
    assert.equal(r.stars, 3, id + ' reference ★★★');
    for (const [k, v] of Object.entries(PAR[id])) assert.equal(r.par[k], v, `${id} par.${k}`);
    assert.ok(lv.wrong.length >= 2, id + ' has >= 2 wrong circuits');
    lv.wrong.forEach((w, i) => {
      const q = SPICE.runLevel(lv, w.circuit);
      assert.equal(q.passed, false, `${id} wrong ${i} (${w.why}) passes`);
      assert.equal(q.stars, 0, `${id} wrong ${i} stars`);
    });
    const nl = SPICE.toNetlist(lv, lv.solution), back = SPICE.parseNetlist(lv, nl.body, lv.solution);
    assert.deepEqual(back.errors, [], id + ': the reference netlist re-parses');
    assert.equal(SPICE.runLevel(lv, back.circuit).passed, true, id + ': round-tripped reference passes');
  }
});

test('gate-b side levels: a sloppy but correct circuit still passes, with fewer stars', () => {
  const sloppy = {
    'gate-5s1': circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'XOR']], ['IN:A.P-X1.A', 'IN:S.P-X2.A', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']),
    // a spare XOR left on the board
    'gate-5s2': circ([['X1', 'XOR'], ['X2', 'XOR'], ['X3', 'OR'], ['X4', 'XOR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']),
    // three NOTs on B
    'gate-5s3': circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NOT'], ['X4', 'NAND']], ['IN:B.P-X1.A', 'X1.Y-X2.A', 'X2.Y-X3.A', 'X3.Y-X4.B', 'IN:A.P-X4.A', 'X4.Y-OUT:Y.P']),
    'gate-6s1': circ([['X1', 'XNOR'], ['X2', 'AND'], ['X3', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:M.P-X2.B', 'X2.Y-X3.A', 'IN:M.P-X3.B', 'X3.Y-OUT:Y.P']),
    'gate-6s2': circ([['X1', 'XNOR'], ['X2', 'XNOR'], ['X3', 'XNOR'], ['X4', 'AND'], ['X5', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B',
      'IN:B.P-X3.A', 'IN:C.P-X3.B', 'X1.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P']),
    'gate-7s1': circ([['X1', 'MUX'], ['X2', 'NOT'], ['X3', 'MUX']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P',
      'IN:S.P-X2.A', 'IN:A.P-X3.A', 'IN:B.P-X3.B', 'X2.Y-X3.S', 'X3.Y-OUT:Z.P']),
    'gate-7s2': circ([['X1', 'AND'], ['X2', 'AND'], ['X3', 'MUX']], ['IN:A.P-X1.A', 'IN:E.P-X1.B', 'IN:B.P-X2.A', 'IN:E.P-X2.B',
      'X1.Y-X3.A', 'X2.Y-X3.B', 'IN:S.P-X3.S', 'X3.Y-OUT:Y.P']),
    'gate-8s1': circ([['X1', 'MAJ'], ['X2', 'OR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.C', 'X1.Y-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Y.P']),
    'gate-8s2': circ([['X1', 'MAJ'], ['X2', 'NOT'], ['X3', 'NOR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'X1.Y-X2.A',
      'X2.Y-X3.A', 'IN:V.P-X3.B', 'X3.Y-OUT:Y.P'])
  };
  const want = { 'gate-5s2': 2, 'gate-7s2': 2 };
  for (const id of IDS) {
    const r = run(id, sloppy[id]);
    assert.equal(r.passed, true, id + ': the sloppy circuit passes');
    assert.equal(r.stars, want[id] || 1, id + ': the sloppy circuit gets ' + (want[id] || 1) + ' star(s)');
  }
});

// ---------------------------------------------------------------- hints and text
const UI = ['零件', '零件栏', '引脚', '导线', '节点', '画布', '运行测试', '真值表', '网表', '提示', '目标', '任务', '电路',
  '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空'];
const POSITION = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
const BANNED = [/调色板/, /「运行」|^运行，/, /元件/, /网络/, /(A、B|A 和 B) ?不同时/, /泡泡座(?!椅)/, /\d0s\b/];

test('gate-b side levels: 3 hints of at most 100 characters; goals, hints and bubbles follow the §6 text rules', () => {
  for (const id of IDS) {
    const lv = L(id);
    assert.equal(lv.hints.length, 3, id + ' has 3 hints');
    lv.hints.forEach((h, i) => {
      assert.ok([...h].length <= 100, `${id} hint ${i + 1} is ${[...h].length} characters`);
      assert.ok(!/答案/.test(h), `${id} hint ${i + 1} announces the answer`);
    });
    assert.ok(!/[?:]/.test(lv.goal), id + ' goal has code notation');
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), lv.tutorial.map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) {
      assert.ok(!POSITION.test(s), `${id} ${where}: screen-position word: ${s}`);
      const m = /\S=\s|\s=\S/.exec(s);
      assert.ok(!m, `${id} ${where}: uneven spacing around =: ${s}`);
      assert.ok(!s.includes('\u00A0'), `${id} ${where}: no-break space`);
      for (const re of BANNED) assert.ok(!re.test(s), `${id} ${where}: ${re}: ${s}`);
      for (const [, q] of s.matchAll(/“([^”]*)”/g)) assert.ok(!UI.includes(q), `${id} ${where}: UI word “${q}” takes 「」`);
      for (const [, q] of s.matchAll(/「([^」]*)」/g)) assert.ok(UI.includes(q) || lv.goal.includes(q) || EARLIER_TITLE(lv, q), `${id} ${where}: 「${q}」`);
    }
    assert.ok(lv.tutorial.length <= 2, id + ': the tutorial is short');
  }
});

test('gate-b text fragment: client and brief for every level, in play order, clean under the text-pack rules', () => {
  assert.deepEqual(Object.keys(TEXT), IDS, 'text/side-gate-b.json lists the levels in play order');
  const TP = require(path.join(__dirname, '..', 'src', 'textpack.js')).TextPack;
  for (const id of IDS) {
    const t = TEXT[id];
    assert.ok(typeof t.client === 'string' && t.client.trim(), id + ' client');
    assert.ok(typeof t.brief === 'string' && t.brief.trim(), id + ' brief');
    assert.equal(typeof t.fact, 'string', id + ' fact');
    assert.notEqual(t.client, 'Δ', id + ': Δ is the player, not the client');
    assert.ok(!('before' in t) && !('after' in t), id + ': side levels play no dialogue');
    const sentences = t.brief.split(/[。！？]/).filter(s => s.trim()).length;
    assert.ok(sentences >= 1 && sentences <= 3, `${id} brief has ${sentences} sentences`);
    for (const w of t.keep || []) {
      assert.ok([t.client, t.brief, t.fact].join('\n').includes(w), `${id}: keep word ${w} is in the text`);
      const lv = L(id), quoted = lv.hints.concat(lv.wrong.map(x => x.why), lv.tutorial.map(x => x.text), [lv.goal]).join('\n');
      assert.ok(quoted.includes(w), `${id}: keep word ${w} is quoted by the level file`);
    }
    // the game's own validator, with the entry standing in for a main level that has no keep list and no tokens to lose
    const rest = Object.assign({}, t); delete rest.keep;
    const r = TP.validate({ format: 'spice-story-text', version: 1, levels: { 'gate-5': rest } }, BUILTIN);
    assert.deepEqual(r.errors, [], id + ' text errors');
    assert.deepEqual(r.warnings.filter(w => !/技术标记/.test(w.message)).map(w => w.message), [], id + ' text warnings');
    for (const s of [t.brief, t.fact]) for (const re of BANNED) assert.ok(!re.test(s), `${id}: ${re}: ${s}`);
  }
  // the client names a known speaker or a street client; the cast is introduced before it speaks here
  assert.ok(!IDS.slice(0, 2).some(id => TEXT[id].client === '接地会'), '接地会 first appears in gate-6');
});

// ---------------------------------------------------------------- last-hint steps
// Everything the player reads for a side level besides its hints: goal, tutorial, client, brief, the gate tier
// intro, the palette's tooltips, and the previous level's pass card (fact, new part, dialogue after).
function shownText(id) {
  const lv = L(id), t = TEXT[id];
  const intro = (SPICE.STORY && SPICE.STORY.tierIntro && SPICE.STORY.tierIntro[lv.tier]) || [];
  const prev = SPICE.LEVELS[SPICE.LEVELS.indexOf(lv) - 1], ps = story(prev.id);
  return [lv.goal].concat(lv.tutorial.map(x => x.text), [t.client, t.brief], intro.map(d => d.text), lv.palette.map(p => SPICE.LIB[p].desc),
    [ps.fact || ''], prev.unlocks ? [SPICE.LIB[prev.unlocks].desc] : [], (ps.after || []).map(d => d.text));
}

// gate-5s1 and gate-8s1 meet a part with nothing left to choose (one part, the switches on its alike inputs): exceptions
// (v1.3 fix-content C1; their hint 2 had already forced the wiring).
const EXC = ['gate-5s1', 'gate-8s1'];
test('gate-b steps: every level is in STEPS or a listed s1 exception, and the steps file has the shared shape', () => {
  assert.deepEqual(Object.keys(STEPS), IDS.filter(id => !EXC.includes(id)));
  assert.deepEqual(Object.keys(EXCEPTIONS), EXC);
  for (const id of EXC) {
    const lv = L(id);
    assert.equal(lv.side, 1, id + ' is an s1');
    assert.equal(lv.solution.comps.length, 1, id + ': one part');
    const ins = SPICE.LIB[lv.solution.comps[0].type].pins.filter(p => p.dir === 'in').length;
    assert.equal(ins, lv.inputs.length, id + ': as many switches as the part has inputs');
    assert.ok(SPICE.LIB[lv.solution.comps[0].type].eval, id);
  }
  for (const id of IDS.filter(x => !EXC.includes(x))) {
    assert.equal(typeof STEPS[id].step, 'string');
    assert.ok(STEPS[id].give.length > 0 && STEPS[id].give.every(r => r instanceof RegExp));
  }
});

for (const id of IDS.filter(x => !EXC.includes(x))) {
  test('gate-b steps: ' + id + ' leaves the player the step (' + STEPS[id].step + ')', () => {
    const s = STEPS[id];
    L(id).hints.forEach((h, i) => {
      for (const re of s.give.concat(s.hintsOnly || [])) assert.ok(!re.test(h), `${id} hint ${i + 1} prints the step (${re}): ${h}`);
    });
    for (const t of shownText(id)) for (const re of s.give) assert.ok(!re.test(t), `${id}: shown text prints the step (${re}): ${t}`);
  });
}

// Texts that would hand each step over: the patterns must catch them.
const GIVEAWAY = {
  'gate-5s2': ['两块异或门的输出再接进或门。', '最后用一个 OR 把两块异或门合起来。', 'Y = 或(异或(A, B), 异或(C, D))。', '两个 1 进异或门，出来是 0，所以不能用它。'],
  'gate-5s3': ['B 先接一个非门，再和 A 一起进与非门。', 'Y = 与非(A, 非B)。', '把 B 取反。', '非门接在 B 上。'],
  'gate-6s1': ['XNOR 的输出和 M 一起接进与门。', 'Y = M 且 (A 同或 B)。', '用一个 AND 把 M 和 XNOR 合起来。'],
  'gate-6s2': ['A 和 B 一样、B 和 C 也一样，A 和 C 自然就一样，不用再比。', '只要比两对就够了。', '两个 XNOR 共用 B。'],
  'gate-7s1': ['Z 的 MUX 把 A、B 对调着接：B 接标着 0 的输入，A 接标着 1 的输入。', '交换两根输入导线就行。'],
  'gate-7s2': ['先选出一路，再用一个与门和 E 管住。', '与门接在 MUX 的输出后面。', '选择器的输出再和 E 一起进与门。'],
  'gate-8s2': ['V 先接一个非门，再和表决结果一起进与门。', 'Y = 表决 且 非V。', '把 V 取反。']
};
test('gate-b steps: the patterns catch texts that would hand the step over', () => {
  for (const [id, list] of Object.entries(GIVEAWAY)) {
    for (const s of list) assert.ok(STEPS[id].give.concat(STEPS[id].hintsOnly || []).some(re => re.test(s)), id + ': no pattern catches ' + s);
  }
});

// ---------------------------------------------------------------- no spoilers of later main levels
// The steps of the main levels (tests/hints-steps.test.js): no text of a side level may print the step of a main level
// played after it (the side level's fact is also the pass card the next main level's player reads last).
const MAIN_STEPS = (function () {
  const src = fs.readFileSync(path.join(__dirname, 'hints-steps.test.js'), 'utf8');
  const a = src.indexOf('const STEPS = {'), b = src.indexOf('\n};\n', a);
  return new Function(src.slice(a, b + 3) + '\nreturn STEPS;')();
})();

test('gate-b no spoilers: no side text prints the last-hint step of a later main level', () => {
  assert.ok(Object.keys(MAIN_STEPS).length >= 15, 'read the main levels’ steps');
  for (const id of IDS) {
    const lv = L(id), t = TEXT[id], at = SPICE.LEVELS.indexOf(lv);
    const texts = [lv.goal, t.client, t.brief, t.fact].concat(lv.hints, lv.tutorial.map(x => x.text), lv.wrong.map(w => w.why));
    const later = MAIN.filter(m => SPICE.LEVELS.indexOf(m) > at && MAIN_STEPS[m.id]);
    assert.ok(later.some(m => m.id === 'add-2'), id + ': add-2 is checked');
    for (const m of later) for (const re of MAIN_STEPS[m.id].give) {
      for (const s of texts) assert.ok(!re.test(s), `${id} prints the step of ${m.id} (${re}): ${s}`);
    }
  }
});

// Every output column of a side level, under every renaming of its inputs onto a later main level's, compared with that
// main level's columns. A side level must never compute a later main level's whole function. A single column may equal
// one only where it is the practised part itself (XOR is add-1's S; MAJ is add-2's COUT, which add-2's 3-star circuit
// builds from two HAs and an OR, not with this part).
const PART_COLUMNS = { 'gate-5s1': { 'add-1': ['S'] }, 'gate-8s1': { 'add-2': ['COUT'] } };
function perms(a) { return a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p))); }
test('gate-b no spoilers: no side level computes a later main level’s function', () => {
  for (const id of IDS) {
    const lv = L(id), at = SPICE.LEVELS.indexOf(lv), seen = {};
    const out = inputs => lv.tests.find(r => lv.inputs.every(n => r.inputs[n] === inputs[n])).expected;
    // (a level in volts, v1.6, has no function of 0 and 1: its output follows a sweep; a level with steps, v1.5, has more inputs)
    for (const m of MAIN.filter(x => SPICE.LEVELS.indexOf(x) > at && !x.sequence && !x.bus && x.mode !== 'stage' && x.mode !== 'analog' && x.inputs.length === lv.inputs.length)) {
      const mcols = m.outputs.map(o => m.tests.map(r => r.expected[o]).join(''));
      for (const p of perms(lv.inputs)) {
        const scols = lv.outputs.map(o => m.tests.map(r => {
          const v = {}; m.inputs.forEach((n, i) => { v[p[i]] = r.inputs[n]; });
          return out(v)[o];
        }).join(''));
        const whole = scols.length === mcols.length && scols.slice().sort().join() === mcols.slice().sort().join();
        assert.ok(!whole, `${id} computes ${m.id}`);
        scols.forEach((c, k) => mcols.forEach((mc, j) => { if (c === mc) (seen[m.id] = seen[m.id] || new Set()).add(m.outputs[j] + '<-' + lv.outputs[k]); }));
      }
    }
    const allowed = PART_COLUMNS[id] || {};
    for (const [mid, set] of Object.entries(seen)) {
      for (const pair of set) assert.ok((allowed[mid] || []).includes(pair.split('<-')[0]), `${id}: output ${pair} equals a column of ${mid}`);
    }
    for (const [mid, cols] of Object.entries(allowed)) assert.ok(seen[mid] && cols.every(c => [...seen[mid]].some(x => x.startsWith(c + '<-'))), `${id}: listed match ${mid} still holds`);
  }
});

test('gate-b no spoilers: the parts that build add-1, add-2 and gate-8 at three stars are not on offer', () => {
  // add-2 and add-3 are built from HA and FA, which no gate-b side level owns; add-1 needs two outputs (S and C) of the
  // same two inputs, which no gate-b side level has (its function is checked above). gate-8's three-star circuit is
  // NAND detectors and a collector: the gate-7 side levels offer no NAND (and no MAJ, unlocked by gate-8 itself).
  for (const id of IDS) {
    const p = L(id).palette;
    assert.ok(!p.includes('HA') && !p.includes('FA'), id);
    if (/^gate-7/.test(id)) assert.ok(!p.includes('NAND') && !p.includes('MAJ'), id + ' offers no NAND before gate-8');
  }
  assert.ok(!IDS.some(id => L(id).inputs.length === 2 && L(id).outputs.length === 2), 'no two-input, two-output level (add-1’s shape)');
});

// ---------------------------------------------------------------- the hints' claims, in the simulator
test('gate-b hints: gate-5s1 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-5s1', 1, /按开关 S 把真值表分成两半看：S=0 的两行，Y 直接照抄 A；S=1 的两行，Y 和 A 相反。非门只会一直翻转，它看不了 S。/);
  says('gate-5s1', 2, /1 个零件、3 根导线就够了/);
  says('gate-5s1', 3, /异或门有一个输入是 0 时，输出总和另一个输入一样吗？如果有一个输入是 1 呢？想明白这两点，再决定两个输入各接谁？/);
  const lv = L('gate-5s1');
  assert.ok(lv.tests.every(r => r.expected.Y === (r.inputs.S ? 1 - r.inputs.A : r.inputs.A)), 'H1: the two halves of the table');
  const notOnly = run('gate-5s1', circ([['X1', 'NOT']], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P']));
  assert.ok(notOnly.rows.every(r => r.passed === (r.inputs.S === 1)), 'H1: a NOT alone is right on the S=1 rows only');
  const XOR = (a, b) => SPICE.LIB.XOR.eval([a, b])[0];
  for (const x of [0, 1]) {
    assert.equal(XOR(x, 0), x, 'H3: an XOR input at 0 lets the other through');
    assert.equal(XOR(0, x), x);
    assert.equal(XOR(x, 1), 1 - x, 'H3: an XOR input at 1 flips the other');
    assert.equal(XOR(1, x), 1 - x);
  }
  const r = run('gate-5s1', circ([['X1', 'XOR']], ['IN:A.P-X1.A', 'IN:S.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.ok(r.stars === 3 && r.metrics.parts === 1 && lv.solution.wires.length === 3, 'H2: one part, three wires, ★★★');
});

test('gate-b hints: gate-5s2 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-5s2', 1, /异或门比较的正好是一对输入：两个不一样时输出 1，一样时输出 0。你可以给 A 和 B 这一对、C 和 D 这一对各配一块异或门。/);
  says('gate-5s2', 2, /两块异或门各自回答“这一对是不是对不上”。灯 Y 需要把这两个判断合成一路信号，所以两块异或门的输出还得再经过一块门才能接到 Y。/);
  says('gate-5s2', 3, /3 个零件就能拿三颗星。想合成一路，顺手再拿一块异或门行不行？先去看看两对都对不上的那几行：Y 应该亮还是灭，那块门又会给出几？/);
  const XOR = (a, b) => SPICE.LIB.XOR.eval([a, b])[0];
  assert.deepEqual([[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => XOR(a, b)), [0, 1, 1, 0], 'H1');
  const pairs = run('gate-5s2', circ([['X1', 'XOR'], ['X2', 'XOR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B']));
  assert.ok(pairs.rows.every(r => r.sim.pinValues['X1.Y'] === (r.inputs.A ^ r.inputs.B) && r.sim.pinValues['X2.Y'] === (r.inputs.C ^ r.inputs.D)), 'H1: each XOR says whether its pair differs');
  assert.deepEqual(circuitsFor('gate-5s2', 'Y', 2, 99), [], 'H2: two parts cannot do it: one more gate is needed');
  // H3: a third XOR fails exactly on the rows where both pairs differ; the OR gets ★★★
  const three = run('gate-5s2', circ([['X1', 'XOR'], ['X2', 'XOR'], ['X3', 'XOR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X2.A', 'IN:D.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.deepEqual(three.rows.filter(r => !r.passed).map(r => [r.inputs.A ^ r.inputs.B, r.inputs.C ^ r.inputs.D]), [[1, 1], [1, 1], [1, 1], [1, 1]], 'H3: the third XOR fails on the both-differ rows only');
  assert.ok(L('gate-5s2').tests.filter(t => (t.inputs.A ^ t.inputs.B) && (t.inputs.C ^ t.inputs.D)).every(t => t.expected.Y === 1), 'H3: Y is 1 there');
  const r = run('gate-5s2', SPICE.cloneCircuit(L('gate-5s2').solution));
  assert.ok(r.stars === 3 && r.metrics.parts === 3 && L('gate-5s2').solution.comps[2].type === 'OR', 'the step: the OR merges them, 3 parts, ★★★');
});

test('gate-b hints: gate-5s3 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-5s3', 1, /与非门只有在两个输入都是 1 时输出 0，其余三行都输出 1。像这样只在一行输出 0 的与非门就是个“探测器”，灯 Y 正好需要这样一个。/);
  says('gate-5s3', 2, /如果把 A 和 B 直接接进与非门，它守住的是 A=1、B=1 那一行，并不是我们要的那一行。想要换到另一行，就得先改一改送进去的信号。/);
  says('gate-5s3', 3, /2 个零件就能拿三颗星。在 A=1、B=0 那一行，与非门的两个输入都得是 1：A 已经是 1 了，那哪个开关还不够格？零件栏里还有什么能帮它？/);
  const NAND = (a, b) => SPICE.LIB.NAND.eval([a, b])[0];
  assert.deepEqual([[0, 0], [0, 1], [1, 0], [1, 1]].map(([a, b]) => NAND(a, b)), [1, 1, 1, 0], 'H1');
  assert.equal(L('gate-5s3').tests.filter(t => t.expected.Y === 0).length, 1, 'H1: Y is 0 on one row');
  const direct = run('gate-5s3', circ([['X1', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.deepEqual(direct.rows.filter(r => r.actual.Y === 0).map(r => [r.inputs.A, r.inputs.B]), [[1, 1]], 'H2: A, B straight in: 0 on A=1, B=1');
  assert.deepEqual(L('gate-5s3').palette, ['NAND', 'NOT'], 'H3: what is left in the 零件栏 is the NOT');
  const r = run('gate-5s3', circ([['X1', 'NOT'], ['X2', 'NAND']], ['IN:B.P-X1.A', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(r.stars === 3 && r.metrics.parts === 2, 'the step: B through the NOT into the NAND with A, 2 parts, ★★★');
  // gate-5's own trick (与非(A, 与非(A, B))) scores the same; the NOT on A misses the row
  assert.equal(run('gate-5s3', circ([['X1', 'NAND'], ['X2', 'NAND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Y.P'])).stars, 3);
  assert.equal(run('gate-5s3', circ([['X1', 'NOT'], ['X2', 'NAND']], ['IN:A.P-X1.A', 'X1.Y-X2.A', 'IN:B.P-X2.B', 'X2.Y-OUT:Y.P'])).passed, false);
});

test('gate-b hints: gate-6s1 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-6s1', 2, /同或门 XNOR 正好回答第一件事：A 和 B 一样时输出 1，不一样时输出 0。接着再用一块门，把它的结果和 M 合成灯 Y 就行了。/);
  says('gate-6s1', 3, /2 个零件就能拿三颗星。按 XNOR 的输出把真值表分成两半看：它输出 0 的那几行，Y 全都是 0；输出 1 的那几行，Y 跟着谁走？哪一种门正好是这个规律？/);
  assert.ok(L('gate-6s1').tests.every(t => t.expected.Y === (t.inputs.A === t.inputs.B ? t.inputs.M : 0)), 'H3: XNOR 0 → Y 0; XNOR 1 → Y follows M');
  const xn = run('gate-6s1', circ([['X1', 'XNOR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.ok(xn.rows.every(r => r.actual.Y === (r.inputs.A === r.inputs.B ? 1 : 0)), 'H2: XNOR(A, B) is 1 exactly when A = B');
  // H3: of the palette's two-input gates, only AND outputs 0 when one input is 0 and copies the other when it is 1
  const fits = L('gate-6s1').palette.filter(t => SPICE.LIB[t].pins.filter(p => p.dir === 'in').length === 2
    && [0, 1].every(m => SPICE.LIB[t].eval([0, m])[0] === 0 && SPICE.LIB[t].eval([1, m])[0] === m));
  assert.deepEqual(fits, ['AND'], 'H3: the AND is the one gate that fits');
  const r = run('gate-6s1', circ([['X1', 'XNOR'], ['X2', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:M.P-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(r.stars === 3 && r.metrics.parts === 2, 'H3: XNOR and AND, 2 parts, ★★★');
});

test('gate-b hints: gate-6s2 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-6s2', 2, /如果把三对全都比一遍：A 和 B、A 和 C、B 和 C 各用一个 XNOR，再用与门把三个结果合起来，全都是 1 时 Y 才是 1。这样做也能过关。/);
  says('gate-6s2', 3, /把三对都比一遍需要 5 个零件，只能拿一颗星，其实 3 个零件就能拿三颗星。想想看，这三对比较里面，真的每一对都非比不可吗？/);
  const all = run('gate-6s2', circ([['X1', 'XNOR'], ['X2', 'XNOR'], ['X3', 'XNOR'], ['X4', 'AND'], ['X5', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B', 'IN:B.P-X3.A', 'IN:C.P-X3.B', 'X1.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P']));
  assert.ok(all.passed && all.metrics.parts === 5 && all.stars === 1, 'H2/H3: three pairs joined by two ANDs pass with 5 parts, ★');
  assert.deepEqual(circuitsFor('gate-6s2', 'Y', 2, 99), [], 'no circuit of 2 parts or fewer computes Y');
  const two = run('gate-6s2', circ([['X1', 'XNOR'], ['X2', 'XNOR'], ['X3', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:B.P-X2.A', 'IN:C.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.ok(two.stars === 3 && two.metrics.parts === 3, 'H3: two comparisons sharing B and one AND: 3 parts, ★★★');
  // and any two of the three pairs will do: each pair of comparisons shares a switch
  const other = run('gate-6s2', circ([['X1', 'XNOR'], ['X2', 'XNOR'], ['X3', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:A.P-X2.A', 'IN:C.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.equal(other.stars, 3);
});

test('gate-b hints: gate-7s1 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-7s1', 2, /给灯 Y 配一个 MUX：A 接标着 0 的输入，B 接标着 1 的输入，S 接选择端。灯 Z 也同样用一个 MUX。/);
  says('gate-7s1', 3, /给 Z 的那个 MUX 再加一个非门把 S 反过来也能过关，但只有一颗星。2 个零件就能拿三颗星：如果 S 照旧接选择端，Z 的 MUX 还能在别处怎么调整呢？/);
  const MUX = SPICE.LIB.MUX;
  assert.deepEqual(MUX.pins.map(p => p.name), ['A', 'B', 'S', 'Y'], 'pin A is the input marked 0, B the one marked 1');
  for (const [a, b] of [[0, 1], [1, 0]]) {
    assert.equal(MUX.eval([a, b, 0])[0], a, 'S=0 sends the input marked 0');
    assert.equal(MUX.eval([a, b, 1])[0], b, 'S=1 sends the input marked 1');
  }
  const yOnly = run('gate-7s1', circ([['X1', 'MUX']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P']));
  assert.ok(yOnly.rows.every(r => r.actual.Y === r.expected.Y), 'H2: that MUX gets Y right on every row');
  const withNot = run('gate-7s1', circ([['X1', 'MUX'], ['X2', 'NOT'], ['X3', 'MUX']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P',
    'IN:S.P-X2.A', 'IN:A.P-X3.A', 'IN:B.P-X3.B', 'X2.Y-X3.S', 'X3.Y-OUT:Z.P']));
  assert.ok(withNot.passed && withNot.stars === 1, 'H3: a NOT on S for Z passes with ★');
  const swapped = run('gate-7s1', circ([['X1', 'MUX'], ['X2', 'MUX']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-OUT:Y.P',
    'IN:B.P-X2.A', 'IN:A.P-X2.B', 'IN:S.P-X2.S', 'X2.Y-OUT:Z.P']));
  assert.ok(swapped.stars === 3 && swapped.metrics.parts === 2, 'H3: no extra part, data swapped on Z’s MUX: ★★★');
});

test('gate-b hints: gate-7s2 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-7s2', 2, /想让 E 管住信号得用到“且”，也就是 E=1 而且信号本身是 1，Y 才是 1。给 A 和 B 两路各用一个与门管住，再送进 MUX，也能过关。/);
  says('gate-7s2', 3, /用两个与门能过关，延迟也达标，能拿两颗星；但 2 个零件就能拿三颗星。既然 E=0 时不管 S 选中谁都要输出 0，那只放一个与门守在哪里就够了？/);
  const lv = L('gate-7s2');
  assert.ok(lv.tests.filter(r => r.inputs.E === 0).every(r => r.expected.Y === 0), 'H1/H3: E=0 rows are all 0');
  const both = run('gate-7s2', circ([['X1', 'AND'], ['X2', 'AND'], ['X3', 'MUX']], ['IN:A.P-X1.A', 'IN:E.P-X1.B', 'IN:B.P-X2.A', 'IN:E.P-X2.B',
    'X1.Y-X3.A', 'X2.Y-X3.B', 'IN:S.P-X3.S', 'X3.Y-OUT:Y.P']));
  assert.ok(both.passed && both.stars === 2, 'H2/H3: two ANDs then the MUX pass with ★★');
  assert.deepEqual(circuitsFor('gate-7s2', 'Y', 1, 99), [], 'one part cannot do it');
  const once = run('gate-7s2', circ([['X1', 'MUX'], ['X2', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.S', 'X1.Y-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(once.stars === 3 && once.metrics.parts === 2, 'H3: one AND after the MUX: 2 parts, ★★★');
});

test('gate-b hints: gate-8s1 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-8s1', 2, /MAJ 要求三个输入里至少有两个是 1。先把 A 和 B 接上它的两个输入：A 和 B 都是 1 时它一定输出 1，都是 0 时一定输出 0。/);
  says('gate-8s1', 3, /由第三个输入说了算/, /1 个零件就能拿三颗星/);
  const MAJ = (a, b, c) => SPICE.LIB.MAJ.eval([a, b, c])[0];
  for (const x of [0, 1]) {
    assert.equal(MAJ(1, 1, x), 1, 'H2: A, B both 1 -> 1');
    assert.equal(MAJ(0, 0, x), 0, 'H2: A, B both 0 -> 0');
    assert.equal(MAJ(1, 0, x), x, 'H3: a tie: the third input decides');
    assert.equal(MAJ(0, 1, x), x);
  }
  const r = run('gate-8s1', circ([['X1', 'MAJ']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:S.P-X1.C', 'X1.Y-OUT:Y.P']));
  assert.ok(r.stars === 3 && r.metrics.parts === 1, 'H3: one MAJ with S on its third input: ★★★');
});

test('gate-b hints: gate-8s2 claims hold and the hinted circuit gets ★★★', () => {
  says('gate-8s2', 2, /V=0 时灯 Y 就等于表决结果；V=1 时灯 Y 一律保持为 0。这又要用到“且”：拿一块与门，把表决结果和 V 那一路信号合起来。/);
  says('gate-8s2', 3, /3 个零件就能拿三颗星。与门必须两个输入都是 1 才会输出 1，可是在 V=1 的时候我们恰恰要把它拦住，那么第三块零件该用哪一种，又该放在哪儿？/);
  const lv = L('gate-8s2');
  assert.ok(lv.tests.every(r => r.expected.Y === (r.inputs.V ? 0 : (r.inputs.A + r.inputs.B + r.inputs.C >= 2 ? 1 : 0))), 'H2');
  assert.deepEqual([0, 1].map(m => [0, 1].map(v => SPICE.LIB.AND.eval([m, v])[0])), [[0, 0], [0, 1]], 'H3: AND is 1 only for 1, 1');
  const direct = run('gate-8s2', circ([['X1', 'MAJ'], ['X2', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'X1.Y-X2.A', 'IN:V.P-X2.B', 'X2.Y-OUT:Y.P']));
  assert.equal(direct.passed, false, 'H3: V straight into the AND fails');
  assert.deepEqual(circuitsFor('gate-8s2', 'Y', 2, 99), [], 'no circuit of 2 parts or fewer computes Y');
  const r = run('gate-8s2', circ([['X1', 'MAJ'], ['X2', 'NOT'], ['X3', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.C', 'IN:V.P-X2.A',
    'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P']));
  assert.ok(r.stars === 3 && r.metrics.parts === 3, 'H3: V through a NOT into the AND with the vote: 3 parts, ★★★');
});

test('gate-b pars are the cheapest circuits of the palette (exhaustive search)', () => {
  // no circuit beats the reference's cost, so ★★ and ★★★ mean what the hints say
  for (const id of IDS) {
    if (L(id).outputs.length !== 1) continue;
    const P = PAR[id];
    assert.equal(cheapest(id, 'Y', P.cost - 1), null, id + ': nothing cheaper than cost ' + P.cost);
    assert.notEqual(cheapest(id, 'Y', P.cost), null, id + ': the search finds a circuit at cost ' + P.cost);
  }
  // gate-7s1 has two outputs: each needs a part of cost >= 4 (a MUX), so 8 is the least
  for (const o of ['Y', 'Z']) assert.equal(cheapest('gate-7s1', o, 3), null, 'gate-7s1 ' + o + ' needs a MUX');
});

// Some circuit of palette parts with total cost <= costCap (any number of parts) computing output `out`, or null.
// Exhaustive: a part whose output signal is already there is never needed, a symmetric gate's inputs are taken in
// order, and a set of signals already reached at no greater cost is not searched again.
function cheapest(id, out, costCap) {
  const lv = L(id), LIB = SPICE.LIB, rows = lv.tests;
  const col = f => rows.map(f).join('');
  const start = lv.inputs.map(n => col(t => (t.inputs[n] ? 1 : 0))).concat([col(() => 0)]);
  const want = col(t => t.expected[out]);
  const SYM = { NAND: 1, AND: 1, OR: 1, NOR: 1, XOR: 1, XNOR: 1, MAJ: 1 };
  let found = null;
  const seen = new Map();
  (function rec(sigs, parts, cost) {
    if (found) return;
    if (sigs.includes(want)) { found = parts.join(' ') || '(wire)'; return; }
    const key = sigs.slice().sort().join();
    if (seen.has(key) && seen.get(key) <= cost) return;
    seen.set(key, cost);
    for (const t of lv.palette) {
      if (cost + LIB[t].cost > costCap) continue;
      const nIn = LIB[t].pins.filter(p => p.dir === 'in').length;
      (function pick(ch) {
        if (found) return;
        if (ch.length < nIn) {
          for (let i = SYM[t] && ch.length ? ch[ch.length - 1] : 0; i < sigs.length; i++) pick(ch.concat([i]));
          return;
        }
        const y = col((_, r) => LIB[t].eval(ch.map(i => +sigs[i][r]))[0]);
        if (sigs.includes(y)) return;
        rec(sigs.concat([y]), parts.concat([t + '(' + ch.join(',') + ')']), cost + LIB[t].cost);
      })([]);
    }
  })(start, [], 0);
  return found;
}

// Every circuit of at most maxParts palette parts with total cost <= costCap, built from the level's inputs (an input
// pin may be left open: it reads 0), using the simulator's own part functions. Returns those with a signal equal to
// output `out` on every row. (The same search as tests/hints-steps.test.js.)
function circuitsFor(id, out, maxParts, costCap) {
  const lv = L(id), LIB = SPICE.LIB, rows = lv.tests;
  const start = lv.inputs.map(n => rows.map(t => (t.inputs[n] ? 1 : 0))).concat([rows.map(() => 0)]);
  const want = rows.map(t => t.expected[out]).join('');
  const hits = [];
  (function rec(sigs, parts, cost) {
    if (parts.length === maxParts) return;
    for (const t of lv.palette) {
      if (cost + LIB[t].cost > costCap) continue;
      const nIn = LIB[t].pins.filter(p => p.dir === 'in').length;
      (function pick(chosen) {
        if (chosen.length < nIn) { for (let i = 0; i < sigs.length; i++) pick(chosen.concat([i])); return; }
        const outs = rows.map((_, r) => LIB[t].eval(chosen.map(i => sigs[i][r])));
        const added = outs[0].map((_, o) => outs.map(v => v[o]));
        const desc = parts.concat([t + '(' + chosen.join(',') + ')']);
        if (added.some(col => col.join('') === want)) hits.push(desc.join(' '));
        rec(sigs.concat(added), desc, cost + LIB[t].cost);
      })([]);
    }
  })(start, [], 0);
  return hits;
}
