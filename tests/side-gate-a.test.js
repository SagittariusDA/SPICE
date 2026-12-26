// Side levels of group gate-a (支线练习关 under gate-1 … gate-4, CONTRACT §13): level data, stars, hints, steps,
// spoilers and the text fragment text/side-gate-a.json. Run: node --test tests/side-gate-a.test.js
// The levels load through the assembler (src/levels.js reads every file in src/levels/). Until the runtime merges
// the side-level text, their client/brief/fact come from text/side-gate-a.json here, not from SPICE.LEVEL_STORY.
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
require(path.join(ROOT, 'src', 'logic.js'));
require(path.join(ROOT, 'src', 'levels.js'));
require(path.join(ROOT, 'src', 'textpack.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const { STEPS, EXCEPTIONS } = require('./steps/gate-a.js');
const PACK = JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'side-gate-a.json'), 'utf8'));
const BASE = JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), 'utf8'));

const IDS = ['gate-1s1', 'gate-1s2', 'gate-2s1', 'gate-2s2', 'gate-3s1', 'gate-3s2', 'gate-4s1', 'gate-4s2'];
const MAIN = SPICE.LEVELS.filter(lv => !lv.side);
const L = id => SPICE.LEVELS.find(l => l.id === id);
// a hint may name an earlier main level by its title (「照「N 管下拉」那一关」, v1.3 fix-content; tests/levels.test.js)
const EARLIER_TITLE = (lv, q) => SPICE.LEVELS.some(x => !x.side && x.title === q && SPICE.LEVELS.indexOf(x) < SPICE.LEVELS.indexOf(lv));
const run = (id, c) => SPICE.runLevel(L(id), c);
const circ = (parts, wires) => circuit(parts.map(([id, type], i) => comp(id, type, 260 + 110 * i, 120 + 90 * (i % 5))), wires);
const says = (id, n, ...res) => { for (const re of res) assert.match(L(id).hints[n - 1], re, id + ' hint ' + n + ' no longer says ' + re + ': prove its claims again'); };
const rowsOK = (r, out) => r.rows.every(x => x.actual[out] === x.expected[out]);

// Independent specification of each side level (inputs, outputs, function) and its designed par.
const SPEC = {
  'gate-1s1': [['A'], ['Y', 'Z'], v => ({ Y: v.A, Z: 1 - v.A })],
  'gate-1s2': [['A'], ['Y', 'Z'], v => ({ Y: v.A, Z: 1 - v.A })],
  'gate-2s1': [['A', 'B', 'E'], ['Y', 'Z'], v => ({ Y: v.A & v.E, Z: v.B & v.E })],
  'gate-2s2': [['A', 'B', 'C', 'D'], ['Y'], v => ({ Y: v.A & v.B & v.C & v.D })],
  'gate-3s1': [['A', 'B', 'C'], ['Y'], v => ({ Y: v.A | v.B | v.C })],
  'gate-3s2': [['A', 'B', 'E'], ['Y'], v => ({ Y: (v.A | v.B) & v.E })],
  'gate-4s1': [['A', 'B'], ['Y', 'Z'], v => ({ Y: 1 - (v.A | v.B), Z: v.A | v.B })],
  'gate-4s2': [['A', 'B', 'C'], ['Y'], v => ({ Y: 1 - (v.A | v.B | v.C) })]
};
const PAR = {
  'gate-1s1': { parts: 1, cost: 1, delay: 1 }, 'gate-1s2': { parts: 1, cost: 1, delay: 2 },
  'gate-2s1': { parts: 2, cost: 4, delay: 2 }, 'gate-2s2': { parts: 3, cost: 6, delay: 4 },
  'gate-3s1': { parts: 2, cost: 6, delay: 4 }, 'gate-3s2': { parts: 2, cost: 5, delay: 4 },
  'gate-4s1': { parts: 2, cost: 5, delay: 4 }, 'gate-4s2': { parts: 3, cost: 7, delay: 5 }
};
// A sloppy but correct circuit for each level: it passes, with fewer stars.
const SLOPPY = {
  'gate-1s1': [1, circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NOT']],
    ['IN:A.P-X1.A', 'X1.Y-OUT:Z.P', 'IN:A.P-X2.A', 'X2.Y-X3.A', 'X3.Y-OUT:Y.P'])],
  'gate-1s2': [2, circ([['X1', 'NOT'], ['X2', 'NOT']], ['IN:A.P-X1.A', 'X1.Y-X0.A', 'IN:A.P-X2.A', 'X2.Y-OUT:Z.P'])],
  'gate-2s1': [1, circ([['X1', 'AND'], ['X2', 'AND'], ['X3', 'NOT'], ['X4', 'NOT']],
    ['IN:A.P-X1.A', 'IN:E.P-X1.B', 'X1.Y-X3.A', 'X3.Y-X4.A', 'X4.Y-OUT:Y.P', 'IN:B.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-OUT:Z.P'])],
  'gate-2s2': [2, circ([['X1', 'AND'], ['X2', 'AND'], ['X3', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-X3.A', 'IN:D.P-X3.B', 'X3.Y-OUT:Y.P'])],
  'gate-3s1': [2, circ([['X1', 'OR'], ['X2', 'OR'], ['X3', 'OR']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:B.P-X2.A', 'IN:C.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'])],
  'gate-3s2': [2, circ([['X1', 'AND'], ['X2', 'AND'], ['X3', 'OR']],
    ['IN:A.P-X1.A', 'IN:E.P-X1.B', 'IN:B.P-X2.A', 'IN:E.P-X2.B', 'X1.Y-X3.A', 'X2.Y-X3.B', 'X3.Y-OUT:Y.P'])],
  'gate-4s1': [1, circ([['X1', 'NOR'], ['X2', 'NOR']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'X1.Y-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:Z.P'])],
  'gate-4s2': [1, circ([['X1', 'NOR'], ['X2', 'NOT'], ['X3', 'NOR']],
    ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'X2.Y-X3.A', 'IN:C.P-X3.B', 'X3.Y-OUT:Y.P'])]
};

// ---------------------------------------------------------------- level data
test('gate-a side levels: ids, side, parent, num, tier, mode, unlocks, play order', () => {
  for (const id of IDS) {
    const lv = L(id);
    assert.ok(lv, id + ' is in SPICE.LEVELS');
    const m = /^(gate-\d)s(\d)$/.exec(id);
    const parent = L(m[1]);
    assert.equal(lv.side, +m[2], id + ' side');
    assert.equal(lv.parent, m[1], id + ' parent');
    assert.ok(Math.abs(lv.num - (parent.num + lv.side / 10)) < 1e-9, id + ' num = home num + side / 10');
    assert.equal(lv.tier, parent.tier, id + ' tier');
    assert.equal(lv.mode, 'gate', id + ' mode');
    assert.equal(lv.unlocks, null, id + ' unlocks nothing');
    assert.ok(typeof lv.title === 'string' && lv.title.length > 0 && lv.title.length <= 8, id + ' title');
    assert.ok(!('dialogueBefore' in lv) || lv.dialogueBefore.length === 0, id + ' plays no dialogue before');
    assert.ok(!('dialogueAfter' in lv) || lv.dialogueAfter.length === 0, id + ' plays no dialogue after');
  }
  // sorted right after the home: gate-1, gate-1s1, gate-1s2, gate-2, …
  // (gate-5 … gate-8 have side levels of their own: tests/side-gate-b.test.js)
  const order = SPICE.LEVELS.map(l => l.id).filter(id => /^gate-[1-4](s\d)?$|^gate-5$/.test(id));
  assert.deepEqual(order, ['gate-1', 'gate-1s1', 'gate-1s2', 'gate-2', 'gate-2s1', 'gate-2s2', 'gate-3', 'gate-3s1', 'gate-3s2',
    'gate-4', 'gate-4s1', 'gate-4s2', 'gate-5']);
  const all = SPICE.LEVELS.map(l => l.id);
  assert.equal(all[all.indexOf('gate-4s2') + 1], 'gate-5', 'gate-5 comes right after gate-4\'s last side level');
  // the level files hold no story text (it lives in the text pack)
  for (const id of IDS) {
    const src = fs.readFileSync(path.join(ROOT, 'src', 'levels', id + '.js'), 'utf8');
    for (const k of ['client', 'brief', 'dialogueBefore', 'dialogueAfter', 'fact']) {
      assert.ok(!new RegExp('^\\s*' + k + '\\s*:|[,{]\\s*' + k + '\\s*:', 'm').test(src), id + '.js defines ' + k);
    }
  }
});

test('gate-a side levels: the palette holds only parts owned by then, what the practice needs and at most one distractor', () => {
  for (const id of IDS) {
    const lv = L(id), home = L(lv.parent);
    const allowed = home.palette.concat(home.unlocks ? [home.unlocks] : []);
    for (const t of lv.palette) assert.ok(allowed.includes(t), id + ': ' + t + ' is not in ' + lv.parent + '’s palette or unlock');
    // owned: unlocked by a main level up to the home
    const owned = new Set(['NAND']);
    for (const m of MAIN) { if (m.num > home.num && m.tier === home.tier) break; if (m.unlocks) owned.add(m.unlocks); }
    for (const t of lv.palette) assert.ok(owned.has(t), id + ': ' + t + ' is not owned yet');
    assert.ok(lv.palette.includes(home.unlocks), id + ' practises its home’s new part ' + home.unlocks);
    const used = new Set(lv.solution.comps.map(c => c.type));
    assert.ok(lv.palette.filter(t => !used.has(t)).length <= 1, id + ': at most one distractor');
    assert.ok(lv.solution.comps.some(c => c.type === home.unlocks), id + ': the reference uses ' + home.unlocks);
    assert.ok(lv.inputs.length <= 4, id + ': at most 4 inputs');
  }
});

test('gate-a side levels: tests are the whole truth table, in binary order, matching the spec', () => {
  for (const id of IDS) {
    const lv = L(id), [ins, outs, fn] = SPEC[id];
    assert.deepEqual(lv.inputs, ins, id + ' inputs');
    assert.deepEqual(lv.outputs, outs, id + ' outputs');
    assert.equal(lv.tests.length, 1 << ins.length, id + ' rows');
    lv.tests.forEach((row, k) => {
      assert.equal(ins.reduce((a, n) => a * 2 + row.inputs[n], 0), k, id + ' row ' + k + ' order');
      assert.deepEqual(row.expected, fn(Object.assign({}, row.inputs)), id + ' row ' + k);
    });
  }
});

test('gate-a side levels: the board follows the 真值表 columns; parts are not crowded; ids look right', () => {
  for (const id of IDS) {
    const lv = L(id);
    const byY = (pre, names) => names.slice().sort((a, b) => lv.layout[pre + a].y - lv.layout[pre + b].y);
    assert.deepEqual(byY('IN:', lv.inputs), lv.inputs, id + ' switches in table order');
    assert.deepEqual(byY('OUT:', lv.outputs), lv.outputs, id + ' lamps in table order');
    const pts = lv.solution.comps.concat(lv.locked || []).map(c => [c.id, c.x, c.y]);
    for (const [k, p] of Object.entries(lv.layout)) { pts.push([k, p.x, p.y]); assert.ok(p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 600); }
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      assert.ok(Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) >= 90, id + ': ' + pts[i][0] + ' and ' + pts[j][0] + ' too close');
    }
    for (const c of lv.solution.comps) assert.match(c.id, /^X[1-9]\d*$/, id + ' player part id');
    for (const c of lv.locked || []) assert.ok(!/^X[1-9]\d*$/.test(c.id), id + ': locked id ' + c.id);
    for (const w of lv.lockedWires || []) assert.ok(!/^w[1-9]\d*$/.test(w.id), id + ': locked wire id ' + w.id);
  }
});

// ---------------------------------------------------------------- stars
test('gate-a side levels: the reference passes with ★★★ and the designed par', () => {
  for (const id of IDS) {
    const r = run(id, L(id).solution);
    assert.ok(r.passed, id + ': ' + r.errors.concat(r.rows.filter(x => !x.passed).map(x => x.message)).join('；'));
    assert.equal(r.stars, 3, id + ' ★★★');
    assert.deepEqual({ parts: r.par.parts, cost: r.par.cost, delay: r.par.delay }, PAR[id], id + ' par');
    if (L(id).maxParts) assert.ok(L(id).solution.comps.length <= L(id).maxParts);
  }
});

test('gate-a side levels: every wrong circuit fails (≥ 2), inside the palette and maxParts', () => {
  for (const id of IDS) {
    const lv = L(id);
    assert.ok(lv.wrong.length >= 2, id + ' has ≥ 2 wrong circuits');
    lv.wrong.forEach((w, i) => {
      assert.ok(typeof w.why === 'string' && w.why.length > 0);
      for (const c of w.circuit.comps) assert.ok(lv.palette.includes(c.type), id + ' wrong ' + i + ': ' + c.type);
      if (lv.maxParts) assert.ok(w.circuit.comps.length <= lv.maxParts, id + ' wrong ' + i + ' maxParts');
      assert.equal(run(id, w.circuit).passed, false, id + ' wrong ' + i + ' (' + w.why + ') must fail');
    });
  }
});

test('gate-a side levels: a sloppy but correct circuit passes with fewer stars', () => {
  for (const id of IDS) {
    const [stars, c] = SLOPPY[id];
    const r = run(id, c);
    assert.ok(r.passed, id + ' sloppy circuit passes: ' + r.errors.join() + r.rows.filter(x => !x.passed).map(x => x.message).join());
    assert.equal(r.stars, stars, id + ' sloppy circuit stars');
  }
});

// Every circuit of palette parts (an open input pin reads 0) up to maxParts and a cost cap: none beats the par, so
// the hints' part counts hold and ★★★ means the best circuit. lockedNot: the output index that a locked NOT drives.
function bestBeating(id, maxParts, lockedNot) {
  const lv = L(id), LIB = SPICE.LIB, rows = lv.tests, par = PAR[id];
  const start = lv.inputs.map(n => ({ col: rows.map(t => t.inputs[n]).join(''), d: 0 })).concat([{ col: rows.map(() => 0).join(''), d: 0 }]);
  const want = lv.outputs.map(o => rows.map(t => t.expected[o]).join(''));
  const better = [];
  (function rec(sigs, n, cost, desc) {
    let delay = 0, ok = true;
    want.forEach((w, k) => {
      let extra = 0;
      if (k === lockedNot) { w = w.replace(/./g, ch => (ch === '1' ? '0' : '1')); extra = LIB.NOT.delay; }
      const ds = sigs.filter(s => s.col === w).map(s => s.d);
      if (!ds.length) ok = false; else delay = Math.max(delay, Math.min(...ds) + extra);
    });
    if (ok && (cost < par.cost || (cost === par.cost && delay < par.delay))) better.push(desc.join(' '));
    if (n === maxParts) return;
    for (const t of lv.palette) {
      if (cost + LIB[t].cost > par.cost) continue;
      const nIn = LIB[t].pins.filter(p => p.dir === 'in').length;
      (function pick(ch) {
        if (ch.length < nIn) { for (let i = 0; i < sigs.length; i++) pick(ch.concat([i])); return; }
        const outs = rows.map((_, r) => LIB[t].eval(ch.map(i => +sigs[i].col[r])));
        const d = LIB[t].delay + Math.max(...ch.map(i => sigs[i].d));
        rec(sigs.concat(outs[0].map((_, o) => ({ col: outs.map(v => v[o]).join(''), d }))), n + 1, cost + LIB[t].cost, desc.concat([t + '(' + ch + ')']));
      })([]);
    }
  })(start, 0, 0, []);
  return better;
}

test('gate-a side levels: no circuit beats the par (exhaustive, within the par cost)', () => {
  for (const id of IDS) {
    const lv = L(id);
    assert.deepEqual(bestBeating(id, lv.maxParts || 4, id === 'gate-1s2' ? 0 : undefined), [], id);
  }
});

// ---------------------------------------------------------------- text rules for hints, goals, tutorial bubbles
test('gate-a side levels: hints (3, ≤ 100 characters, no 答案), goals and bubbles follow the §6 typography', () => {
  const position = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
  const UI = ['零件', '零件栏', '引脚', '导线', '节点', '画布', '运行测试', '真值表', '网表', '提示', '目标', '任务', '电路',
    '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空'];
  for (const id of IDS) {
    const lv = L(id);
    assert.equal(lv.hints.length, 3, id + ' has 3 hints');
    assert.ok(!/[?:]/.test(lv.goal), id + ' goal: no ASCII ? or :');
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), lv.tutorial.map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) {
      if (/^hint/.test(where)) { assert.ok([...s].length <= 100, id + ' ' + where + ' ≤ 100'); assert.ok(!/答案/.test(s), id + ' ' + where); }
      assert.ok(!position.test(s), id + ' ' + where + ' screen-position word: ' + s);
      assert.ok(!/\S=\s|\s=\S/.test(s), id + ' ' + where + ' uneven = spacing: ' + s);
      assert.ok(!s.includes('\u00A0'), id + ' ' + where + ' no-break space');
      assert.ok(!/调色板|元件|网络|「运行」/.test(s), id + ' ' + where + ' glossary');
      assert.ok(!/[,;!?:](?=[\u4e00-\u9fff])|(?<=[\u4e00-\u9fff])[,;!?:]/.test(s), id + ' ' + where + ' half-width punctuation');
      for (const [, q] of s.matchAll(/“([^”]*)”/g)) {
        assert.ok(!UI.includes(q), id + ' ' + where + ': UI word in “”: ' + q);
        assert.ok(!(q.length >= 4 && lv.goal.includes(q)), id + ' ' + where + ': text from the goal in “”: ' + q);
      }
      for (const [, q] of s.matchAll(/「([^」]*)」/g)) assert.ok(UI.includes(q) || lv.goal.includes(q) || EARLIER_TITLE(lv, q), id + ' ' + where + ': 「' + q + '」');
    }
  }
});

test('gate-a side levels: tutorials use the contract vocabulary, stay short, and do not dictate the reference', () => {
  const T = /^(run|netlist|truth|hint|delete|palette:[A-Z]+|input:[A-Z]+|output:[A-Z]+|pin:[A-Za-z0-9:]+\.[A-Za-z0-9]+|comp:[A-Za-z0-9]+)$/;
  const U = /^(next|wired|toggled|ran|passed|netlist|placed:[A-Z]+|wire:[^-]+-[^-]+)$/;
  const key = (a, b) => [a, b].sort().join('|');
  for (const id of IDS) {
    const lv = L(id);
    assert.ok(lv.tutorial.length <= 4, id + ': a short tutorial');
    for (const st of lv.tutorial) {
      assert.ok(st.target === null || T.test(st.target), id + ' target ' + st.target);
      assert.ok(U.test(st.until), id + ' until ' + st.until);
      assert.ok([...st.text].length <= 60, id + ' bubble ≤ 60 characters: ' + st.text);
    }
    // not a guided tutorial level (tests/hints-steps.test.js GUIDED): the bubbles do not ask for every reference wire
    const tw = new Set(lv.tutorial.map(st => /^wire:([^-]+)-([^-]+)$/.exec(st.until)).filter(Boolean).map(m => key(m[1], m[2])));
    const sw = lv.solution.wires.map(w => key(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin));
    assert.ok(!sw.every(k => tw.has(k)), id + ' is not a guided tutorial level');
  }
});

// ---------------------------------------------------------------- last-hint steps (tests/steps/gate-a.js)
// What the player reads for a level besides the hints (as tests/hints-steps.test.js): goal, tutorial, client, brief,
// tier intro, palette tooltips, and the pass card one screen before (the previous level's fact, unlock and after-scene).
const story = id => (PACK.levels[id] || (SPICE.LEVEL_STORY || {})[id] || {});
function shownText(id) {
  const lv = L(id), st = story(id);
  const prev = SPICE.LEVELS[SPICE.LEVELS.indexOf(lv) - 1], ps = story(prev.id);
  const intro = ((SPICE.STORY && SPICE.STORY.tierIntro) || {})[lv.tier] || [];
  return [lv.goal].concat(lv.tutorial.map(t => t.text), [st.client || '', st.brief || ''], intro.map(d => d.text),
    lv.palette.map(t => SPICE.LIB[t].desc), [ps.fact || ''], prev.unlocks ? [SPICE.LIB[prev.unlocks].desc] : [],
    ((ps.dialogueAfter) || []).map(d => d.text));
}

test('gate-a steps: every side level is in STEPS (no exceptions), and the steps file has only gate-a ids', () => {
  assert.deepEqual(Object.keys(STEPS), IDS);
  assert.deepEqual(EXCEPTIONS, {});
});

for (const id of IDS) {
  test('gate-a steps: ' + id + ' leaves the player the step (' + STEPS[id].step + ')', () => {
    const s = STEPS[id];
    L(id).hints.forEach((h, i) => {
      for (const re of s.give.concat(s.hintsOnly || [])) assert.ok(!re.test(h), id + ' hint ' + (i + 1) + ' prints the step (' + re + '): ' + h);
    });
    for (const t of shownText(id)) for (const re of s.give) assert.ok(!re.test(t), id + ': shown text prints the step (' + re + '): ' + t);
  });
}

// texts that would hand over each step: the patterns must catch them
const GIVEAWAYS = {
  'gate-1s1': ['灯 Y 不需要零件：开关 A 直接连到灯 Y 就行。'],
  'gate-1s2': ['那个非门的输出也接到灯 Z。'],
  'gate-2s1': ['E 同时接两个与门的另一个输入。'],
  'gate-2s2': ['四把钥匙两两先合：A、B 一块与门，C、D 一块与门。'],
  'gate-3s1': ['第一个或门的输出和 C 接进第二个或门。'],
  'gate-3s2': ['先用或门把门窗合成一路，再和 E 进与门。'],
  'gate-4s1': ['把或非门的输出接到非门，非门再接红灯 Z。'],
  'gate-4s2': ['C 先经过非门，再进与门。']
};
test('gate-a steps: the patterns catch texts that hand the step over', () => {
  for (const [id, texts] of Object.entries(GIVEAWAYS)) {
    for (const t of texts) assert.ok(STEPS[id].give.some(re => re.test(t)), id + ': no pattern catches ' + t);
  }
});

// ---------------------------------------------------------------- the hints' claims, in the simulator
test('gate-a claims: gate-1s1', () => {
  says('gate-1s1', 1, /非门 NOT 只有一个输入，输出总是和输入相反。这一关要求灯 Z 和 A 相反，而灯 Y 和 A 一样。/);
  for (const a of [0, 1]) assert.equal(SPICE.LIB.NOT.eval([a])[0], 1 - a, 'H1: NOT inverts');
  says('gate-1s1', 2, /灯 Z 可以交给非门：把开关 A 接到非门的输入引脚，再把非门的输出接到灯 Z 上。/);
  assert.ok(rowsOK(run('gate-1s1', circ([['X1', 'NOT']], ['IN:A.P-X1.A', 'X1.Y-OUT:Z.P'])), 'Z'), 'H2: that wiring gets Z right');
  says('gate-1s1', 3, /如果给 Y 也接上两个非门（A 经过两次取反又变回 A），虽然能过关，但只能拿一颗星。三星解法只用一个零件，灯 Y 真的需要零件吗？/);
  assert.equal(SLOPPY['gate-1s1'][0], 1);
  assert.equal(PAR['gate-1s1'].parts, 1);
  assert.equal(run('gate-1s1', L('gate-1s1').solution).stars, 3, 'the step: a plain wire from A to Y, ★★★');
});

test('gate-a claims: gate-1s2', () => {
  says('gate-1s2', 1, /灯 Y 已经焊死在这个非门的输出上了，所以 Y 的值总是和这个非门的输入相反。/);
  const direct = run('gate-1s2', circ([], ['IN:A.P-X0.A']));
  assert.ok(direct.rows.every(r => r.actual.Y === 1 - r.inputs.A), 'H1: A straight into X0 gives Y = 非A');
  says('gate-1s2', 2, /如果想让 Y 等于 A，这个焊死的非门收到的输入就必须是 非 A。再放一个非门，先把 A 变成 非 A，再送进焊死的那个非门里。/);
  assert.ok(rowsOK(run('gate-1s2', circ([['X1', 'NOT']], ['IN:A.P-X1.A', 'X1.Y-X0.A'])), 'Y'), 'H2: Y = A on every row');
  says('gate-1s2', 3, /给灯 Z 再放一个非门也能过关，延迟也达标，能拿两颗星；不过三星只用一个零件。你想想，灯 Z 需要的 非 A，电路里是不是已经有了？/);
  assert.equal(run('gate-1s2', SLOPPY['gate-1s2'][1]).stars, 2);
  assert.equal(run('gate-1s2', L('gate-1s2').solution).stars, 3, 'the step: Z off the same NOT, ★★★');
  assert.ok(run('gate-1s2', L('gate-1s2').wrong[1].circuit).rows.some(r => /接在了一起/.test(r.message)), 'A straight on Y is refused');
});

test('gate-a claims: gate-2s1', () => {
  says('gate-2s1', 1, /与门 AND 在两个输入都是 1 时才输出 1。所以只要有一个输入是 0，它就输出 0；如果是 1，它的输出就和另一个输入一样。/);
  for (const x of [0, 1]) { assert.equal(SPICE.LIB.AND.eval([0, x])[0], 0); assert.equal(SPICE.LIB.AND.eval([1, x])[0], x); }
  says('gate-2s1', 3, /两个与门还各空着一个输入引脚/);
  const half = run('gate-2s1', circ([['X1', 'AND'], ['X2', 'AND']], ['IN:A.P-X1.A', 'X1.Y-OUT:Y.P', 'IN:B.P-X2.A', 'X2.Y-OUT:Z.P']));
  assert.ok(!half.passed && half.rows.every(r => r.actual.Y === 0 && r.actual.Z === 0), 'H2 state: both lamps stay off');
  assert.equal(run('gate-2s1', L('gate-2s1').solution).stars, 3, 'the step: E into both ANDs, ★★★');
});

test('gate-a claims: gate-2s2', () => {
  says('gate-2s2', 1, /一块与门只有两个输入引脚，可是我们有四把钥匙要合成一路。每块与门能把两路合成一路，那总共需要几块与门呢？/);
  assert.equal(PAR['gate-2s2'].parts, 3);
  says('gate-2s2', 2, /把三块与门排成一串：先算 A 且 B，再且 C，最后且 D，这样也能过关。但钥匙 A 的信号得穿过三块与门，延迟达到 6，只能拿两颗星。/);
  const chain = run('gate-2s2', SLOPPY['gate-2s2'][1]);
  assert.ok(chain.passed && chain.metrics.delay === 6 && chain.stars === 2, 'H2: the chain passes, delay 6, ★★');
  says('gate-2s2', 3, /拿三颗星要求延迟只有 4，也就是说每把钥匙最多穿过两块与门。与门的总块数不用变，只需换一种排法：别让四把钥匙排成一长串，该怎么排？/);
  assert.equal(chain.par.delay, 4);
  assert.equal(SPICE.LIB.AND.delay, 2, 'two ANDs = delay 4');
  const tree = run('gate-2s2', L('gate-2s2').solution);
  assert.ok(tree.stars === 3 && tree.metrics.parts === 3, 'the step: the tree, three ANDs, ★★★');
  says('gate-2s2', 1, /与门只有两个输入/);
  assert.equal(L('gate-2s2').tutorial[1].text.includes('与门算作 2 级'), true);
  // the first 16-row table of the gate tier (v1.3: the tip moved here from gate-5s2): tapping a row sets the switches
  assert.equal(L('gate-2s2').tests.length, 16);
  assert.ok(!SPICE.LEVELS.slice(0, SPICE.LEVELS.indexOf(L('gate-2s2'))).some(l => l.tier === 'gate' && l.tests.length >= 16), 'no earlier gate level has 16 rows');
  assert.match(L('gate-2s2').tutorial[0].text, /点表里的任意一行/);
});

test('gate-a claims: gate-3s1', () => {
  says('gate-3s1', 1, /或门 OR 只要至少有一个输入是 1，就会输出 1。不过它只有两个输入引脚，而我们现在有三个哨兵要看。/);
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) assert.equal(SPICE.LIB.OR.eval([a, b])[0], a | b);
  says('gate-3s1', 2, /一块或门输出 1，说明它的两个输入里至少有一个是 1。别忘了它的输出也是一个信号，同样可以再接进下一个零件的输入里。/);
  const ab = run('gate-3s1', circ([['X1', 'OR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P']));
  assert.ok(ab.rows.every(r => r.actual.Y === (r.inputs.A | r.inputs.B)), 'H2: an OR says whether one of its inputs is 1');
  assert.ok(!ab.passed, '… and one OR cannot hear three sentries');
  says('gate-3s1', 3, /两块或门就能拿三颗星/);
  assert.equal(PAR['gate-3s1'].parts, 2);
  assert.equal(SPICE.LIB.OR.pins.filter(p => p.dir === 'in').length, 2, 'H3: each OR has two input pins');
  assert.equal(run('gate-3s1', L('gate-3s1').solution).stars, 3, 'the step: OR(OR(A, B), C), ★★★');
});

test('gate-a claims: gate-3s2', () => {
  says('gate-3s2', 1, /把真值表分成两半来看：在 E=0 的那四行里，Y 全都是 0；到了 E=1 的四行，Y 就只看门 A 和窗 B 的状态。/);
  const lv = L('gate-3s2');
  assert.ok(lv.tests.filter(t => !t.inputs.E).every(t => t.expected.Y === 0));
  assert.ok(lv.tests.filter(t => t.inputs.E).every(t => t.expected.Y === (t.inputs.A | t.inputs.B)));
  says('gate-3s2', 2, /“E=1 且门开着”可以用一个与门，“E=1 且窗开着”再用一个与门，最后把两路结果用或门合起来，这样就能过关了。/);
  says('gate-3s2', 3, /按刚才的接法要 3 个零件，能拿两颗星；三星解法只要 2 个零件。那两个与门都在等同一个 E，能不能只让 E 把一次关呢？/);
  const two = run('gate-3s2', SLOPPY['gate-3s2'][1]);
  assert.ok(two.passed && two.metrics.parts === 3 && two.stars === 2, 'H2/H3: two ANDs and an OR pass, 3 parts, ★★');
  assert.equal(PAR['gate-3s2'].parts, 2);
  assert.equal(run('gate-3s2', lv.solution).stars, 3, 'the step: OR first, one AND with E, ★★★');
});

test('gate-a claims: gate-4s1', () => {
  says('gate-4s1', 1, /或非门 NOR 只有在两个输入都是 0 的时候才输出 1。这么一看，绿灯 Y 想要的正好就是一块或非门的输出。/);
  assert.ok(rowsOK(run('gate-4s1', circ([['X1', 'NOR']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P'])), 'Y'), 'H1');
  says('gate-4s1', 2, /把两个探头接进或非门，输出接到绿灯 Y。红灯 Z 要的是“或”的结果，但是零件栏里没有或门，只剩下非门还能用。/);
  assert.deepEqual(L('gate-4s1').palette.slice().sort(), ['NOR', 'NOT']);
  says('gate-4s1', 3, /只用 2 个零件就能拿三颗星。如果把非门放在探头和或非门之间，算出来的结果并不是 Z。对照真值表，把 Z 那一列和电路里已有的信号比一比：非门该接在哪里？/);
  assert.equal(PAR['gate-4s1'].parts, 2);
  const inNot = [['IN:A.P-X2.A', 'X2.Y-X1.A', 'IN:B.P-X1.B'], ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'X2.Y-X1.B'],
    ['IN:A.P-X2.A', 'X2.Y-X1.A', 'IN:B.P-X3.A', 'X3.Y-X1.B']];
  for (const ws of inNot) {
    const r = run('gate-4s1', circ([['X1', 'NOR'], ['X2', 'NOT'], ['X3', 'NOT']], ws.concat(['X1.Y-OUT:Z.P'])));
    assert.ok(!rowsOK(r, 'Z'), 'H3: NOTs between the probes and the NOR do not give Z: ' + ws.join(' '));
  }
  assert.ok(L('gate-4s1').tests.every(t => t.expected.Z === 1 - t.expected.Y), 'H3: compared with Y (the NOR already on the board), Z is its opposite on every row');
  assert.equal(run('gate-4s1', L('gate-4s1').solution).stars, 3, 'the step: the NOT after the NOR, ★★★');
});

test('gate-a claims: gate-4s2', () => {
  says('gate-4s2', 1, /三个探头必须全都是 0，绿灯 Y 才会是 1。而一块或非门一次能管住两个探头。/);
  assert.equal(SPICE.LIB.NOR.pins.filter(p => p.dir === 'in').length, 2);
  says('gate-4s2', 2, /先让一块或非门管住 A 和 B，它输出 1 就说明这两个探头都没动静。现在还剩下楼梯口的探头 C，以及两块零件的空位。/);
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) assert.equal(SPICE.LIB.NOR.eval([a, b])[0], a === 0 && b === 0 ? 1 : 0);
  assert.equal(L('gate-4s2').maxParts, 3);
  says('gate-4s2', 3, /最后用一块与门把两路结果汇总起来，它要两个输入都是 1 才输出 1。在三个探头都没动静的那一行，与门的两个输入该是几，又分别从哪里来呢？/);
  for (const [a, b] of [[0, 0], [0, 1], [1, 0], [1, 1]]) assert.equal(SPICE.LIB.AND.eval([a, b])[0], a & b, 'H3: the AND');
  // H3: on the quiet row, the NOR side gives 1 and the bare C gives 0, so the AND sees 1, 0
  const q = run('gate-4s2', circ([['X1', 'NOR'], ['X2', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P']));
  const quiet = q.rows.find(r => !r.inputs.A && !r.inputs.B && !r.inputs.C);
  assert.deepEqual([quiet.sim.pinValues['X2.A'], quiet.sim.pinValues['X2.B']], [1, 0], 'H3: the quiet row reaches the AND as 1, 0');
  const raw = run('gate-4s2', circ([['X1', 'NOR'], ['X2', 'AND']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-X2.A', 'IN:C.P-X2.B', 'X2.Y-OUT:Y.P']));
  assert.ok(!raw.passed, 'H3: C straight into the AND fails');
  const four = run('gate-4s2', circ([['X1', 'NOT'], ['X2', 'NOT'], ['X3', 'NOT'], ['X4', 'AND'], ['X5', 'AND']],
    ['IN:A.P-X1.A', 'IN:B.P-X2.A', 'IN:C.P-X3.A', 'X1.Y-X4.A', 'X2.Y-X4.B', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X5.Y-OUT:Y.P']));
  assert.ok(!four.passed && four.errors.some(e => /零件放太多/.test(e)), 'gate-4’s way for three probes (5 parts) does not fit the box');
  assert.equal(run('gate-4s2', L('gate-4s2').solution).stars, 3, 'the step: a NOT on C before the AND, ★★★');
});

// ---------------------------------------------------------------- no spoilers
// The STEPS of the main levels, read from tests/hints-steps.test.js (it is a test file, so it is not required).
function mainSteps() {
  const src = fs.readFileSync(path.join(__dirname, 'hints-steps.test.js'), 'utf8');
  const a = src.indexOf('const STEPS = {'), b = src.indexOf('\n};\n', a);
  return new Function('return ' + src.slice(a + 'const STEPS = '.length, b + 2))();
}
const MAIN_ORDER = MAIN.map(l => l.id);
const later = id => MAIN_ORDER.slice(MAIN_ORDER.indexOf(L(id).parent) + 1);
function allText(id) {
  const lv = L(id), st = PACK.levels[id];
  return [lv.title, lv.goal].concat(lv.hints, lv.tutorial.map(t => t.text), [st.client, st.brief, st.fact]);
}

test('gate-a spoilers: no text of a side level prints the step of a later main level', () => {
  const steps = mainSteps();
  for (const id of IDS) {
    for (const m of later(id)) {
      if (!steps[m]) continue;
      for (const t of allText(id)) for (const re of steps[m].give) assert.ok(!re.test(t), id + ' prints the step of ' + m + ' (' + re + '): ' + t);
    }
  }
});

test('gate-a spoilers: nothing before gate-4 shows De Morgan’s second form (TextPack’s gate-4 check)', () => {
  // each text of gate-1s* … gate-3s* stands in for a field read before gate-4 (gate-3's fact) and must raise no gate-4 warning
  for (const id of IDS.filter(i => /^gate-[123]s/.test(i))) {
    for (const t of allText(id)) {
      const r = SPICE.TextPack.validate({ levels: { 'gate-3': { fact: t } } }, BASE);
      assert.ok(!r.warnings.some(w => /gate-4 的答案/.test(w.message)), id + ': ' + t);
    }
  }
  const probe = SPICE.TextPack.validate({ levels: { 'gate-3': { fact: '非(A 或 B) = 非A 且 非B' } } }, BASE);
  assert.ok(probe.warnings.some(w => /gate-4 的答案/.test(w.message)), 'the check itself still fires');
});

// Truth-table columns as functions; a column that depends on k inputs is compared, under every assignment of those
// inputs, with every output of every later main level that has k inputs. Functions of the main levels up to the
// home (e.g. AND after gate-2, OR after gate-3) are fair game. Every node of the reference circuit is checked too.
function columns(lv, c) {
  const cols = {};
  const keys = [];
  for (const out of lv.outputs) keys.push(['OUT:' + out, 'P']);
  for (const p of c.comps) for (const pin of SPICE.LIB[p.type].pins.filter(q => q.dir === 'out')) keys.push([p.id, pin.name]);
  for (const t of lv.tests) {
    const sim = SPICE.simulate(lv, c, t.inputs);
    for (const [cid, pin] of keys) {
      const k = cid + '.' + pin, net = sim.nets[sim.netOfPin[SPICE.pinKey(cid, pin)]];
      (cols[k] = cols[k] || []).push(net.value);
    }
  }
  return cols;
}
function canon(names, rows, col, maxDep) {
  // the inputs the column depends on, and its table over them in every order
  const at = new Map(rows.map((r, k) => [names.map(m => r[m]).join(''), k]));
  const dep = names.filter((n, i) => rows.some((r, k) => {
    const k2 = at.get(names.map((m, j) => (j === i ? 1 - r[m] : r[m])).join(''));
    return k2 !== undefined && col[k] !== col[k2];
  }));
  // a key starts with its input count: a column of more inputs than any side level here has can match none of theirs
  // (v1.4: the 运算器 levels have up to ten, whose 10! orders this would otherwise list)
  if (maxDep !== undefined && dep.length > maxDep) return [dep.length + ':' + names.join() + ':' + col.join('')];
  const perms = a => (a.length <= 1 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p))));
  return perms(dep).map(order => {
    const out = [];
    for (let m = 0; m < (1 << order.length); m++) {
      const k = rows.findIndex(r => order.every((n, j) => r[n] === ((m >> (order.length - 1 - j)) & 1)));
      out.push(col[k]);
    }
    return order.length + ':' + out.join('');
  });
}
const MAX_SIDE_INPUTS = Math.max(...IDS.map(id => L(id).inputs.length));
// (v1.6, v1.7: a level in volts computes no function of 0 and 1)
const fnsOf = lv => (lv.sequence || lv.bus || lv.mode === 'stage' || lv.mode === 'analog' ? [] : lv.outputs).map(o => canon(lv.inputs, lv.tests.map(t => t.inputs), lv.tests.map(t => t.expected[o]), MAX_SIDE_INPUTS)[0]);

// A column a side level may share with a later main level, and why. v1.4: alu-4's P3 is 1 only at 3 × 3, so it is the
// AND of all four bits, gate-2s2's whole lesson (the AND tree). alu-4's step is that the first HA's carry already is
// that AND; gate-2s2 builds it from four switches and says nothing of a product or a carry (its texts are checked above).
const SAME_COLUMN_OK = { 'gate-2s2': { 'alu-4': ['P3'] } };
test('gate-a spoilers: no output or reference node computes the function of a later main level', () => {
  for (const id of IDS) {
    const lv = L(id);
    const known = new Set(MAIN.filter(m => !later(id).includes(m.id)).flatMap(fnsOf));
    const banned = new Map();
    for (const m of later(id)) {
      const ok = (SAME_COLUMN_OK[id] || {})[m] || [];
      fnsOf(L(m)).forEach((f, k) => { if (!known.has(f) && !ok.includes(L(m).outputs[k])) banned.set(f, m); });
    }
    for (const [m, outs] of Object.entries(SAME_COLUMN_OK[id] || {})) {
      const mine = new Set(Object.values(columns(lv, lv.solution)).flatMap(col => canon(lv.inputs, lv.tests.map(t => t.inputs), col)));
      for (const o of outs) assert.ok(mine.has(fnsOf(L(m))[L(m).outputs.indexOf(o)]), id + ': the listed overlap with ' + m + ' ' + o + ' still holds');
    }
    const cols = columns(lv, lv.solution);
    for (const [k, col] of Object.entries(cols)) {
      for (const f of canon(lv.inputs, lv.tests.map(t => t.inputs), col)) {
        assert.ok(!banned.has(f), id + ': ' + k + ' computes the function of ' + banned.get(f));
      }
    }
  }
  // the check does catch one: XOR would be gate-5's
  const xor = canon(['A', 'B'], [[0, 0], [0, 1], [1, 0], [1, 1]].map(([A, B]) => ({ A, B })), [0, 1, 1, 0]);
  assert.ok(xor.includes(fnsOf(L('gate-5'))[0]));
});

test('gate-a spoilers: no side level before gate-4 has OR fed by NOTs, NAND fed by a NOT, or AND fed by a NOT', () => {
  // gate-3's three-star circuit is NOT, NOT, NAND; gate-4's is NOT, NOT, AND. A side level before them that wires a NOT
  // into a NAND or an AND would show half of it. (After gate-4, gate-4s2 feeds a NOT into an AND on purpose.)
  for (const id of IDS.filter(i => /^gate-[123]s/.test(i))) {
    const lv = L(id), type = {};
    lv.solution.comps.concat(lv.locked || []).forEach(c => { type[c.id] = c.type; });
    for (const w of lv.solution.wires) {
      const [src, dst] = SPICE.LIB[type[w.a.comp]] && w.a.pin === 'Y' ? [w.a, w.b] : [w.b, w.a];
      if (type[src.comp] === 'NOT') assert.ok(!['NAND', 'AND'].includes(type[dst.comp]), id + ': a NOT feeds a ' + type[dst.comp]);
      if (type[src.comp] === 'NAND') assert.ok(type[dst.comp] !== 'NOT', id + ': a NAND feeds a NOT (gate-2)');
    }
  }
});

// ---------------------------------------------------------------- text fragment
test('gate-a text: text/side-gate-a.json has client and brief for every side level, in play order, no dialogue', () => {
  const ids = Object.keys(PACK.levels);
  assert.deepEqual(ids, IDS, 'every gate-a side level, in play order');
  assert.deepEqual(ids, SPICE.LEVELS.map(l => l.id).filter(id => ids.includes(id)), 'play order is the sorted SPICE.LEVELS order');
  for (const id of IDS) {
    const e = PACK.levels[id];
    assert.ok(typeof e.client === 'string' && e.client.length > 0, id + ' client');
    assert.ok(typeof e.brief === 'string' && e.brief.length > 0, id + ' brief');
    assert.ok(typeof e.fact === 'string', id + ' fact');
    assert.notEqual(e.client, 'Δ', id + ': Δ is the player, not the client');
    assert.ok(!('before' in e) && !('after' in e), id + ': side levels play no dialogue');
    const sentences = e.brief.split(/[。！？]/).filter(s => s.trim()).length;
    assert.ok(sentences >= 1 && sentences <= 3, id + ' brief: 1–3 sentences');
    for (const k of Object.keys(e)) assert.ok(['client', 'brief', 'fact', 'keep'].includes(k), id + ': unknown key ' + k);
    // keep words: quoted by the level file, present in the level's text
    const file = fs.readFileSync(path.join(ROOT, 'src', 'levels', id + '.js'), 'utf8');
    for (const w of e.keep || []) {
      assert.ok((e.client + e.brief + e.fact).includes(w), id + ': keep word ' + w + ' is in the text');
      assert.ok(file.includes(w), id + ': keep word ' + w + ' is quoted by the level file');
    }
  }
});

test('gate-a text: client, brief and fact pass the text-pack checks (no errors; no warnings but the brief’s pin tokens)', () => {
  // TextPack does not know side ids yet (the runtime adds them), so each entry is checked in a main level's slot; the
  // only warning allowed is the slot's own pin names missing from the brief (they belong to that main level).
  for (const id of IDS) {
    const e = PACK.levels[id];
    const slot = /^gate-[123]s/.test(id) ? 'gate-3' : 'gate-5';
    const r = SPICE.TextPack.validate({ format: 'spice-story-text', version: 1, levels: { [slot]: { client: e.client, brief: e.brief, fact: e.fact } } }, BASE);
    assert.deepEqual(r.errors, [], id + ' errors');
    const other = r.warnings.filter(w => !/技术标记/.test(w.message));
    assert.deepEqual(other, [], id + ' warnings');
    // the pin names of the goal are in the brief, as in the built-in text
    for (const pin of L(id).inputs.concat(L(id).outputs)) assert.ok(new RegExp('(^|[^A-Za-z])' + pin + '([^A-Za-z0-9]|$)').test(e.brief), id + ' brief names ' + pin);
  }
});
