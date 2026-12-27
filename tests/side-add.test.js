// Side levels (支线练习关, CONTRACT §13) of the adder tier: half adders (add-1), full adders (add-2)
// and carrying between columns (add-3). Checks the level data, the 3-star references and the wrong circuits in SPICE.runLevel, the
// palettes (only parts owned by then), the text fragment text/side-add.json, the last-hint steps of tests/steps/add.js,
// every claim the hints make (in the simulator), and that nothing hands over a later main level (add-2, add-3).
// Run: node --test tests/side-add.test.js   (node --test tests/ loads it through tests/index.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const TEXT = require(path.join(__dirname, '..', 'text', 'side-add.json'));
const { STEPS, EXCEPTIONS } = require(path.join(__dirname, 'steps', 'add.js'));

const L = id => SPICE.LEVELS.find(l => l.id === id);
// a hint may name an earlier main level by its title (「照「N 管下拉」那一关」, v1.3 fix-content; tests/levels.test.js)
const EARLIER_TITLE = (lv, q) => SPICE.LEVELS.some(x => !x.side && x.title === q && SPICE.LEVELS.indexOf(x) < SPICE.LEVELS.indexOf(lv));
const run = (id, c) => SPICE.runLevel(L(id), c);
const sim = (id, c, inputs) => SPICE.simulate(L(id), c, inputs);
const circ = (parts, wires) => circuit(parts.map(([id, type], i) => comp(id, type, 300 + 200 * i, 150 + 130 * (i % 3))), wires);
const says = (id, n, ...res) => { for (const re of res) assert.match(L(id).hints[n - 1], re, id + ' hint ' + n + ' no longer says ' + re + ': prove its claims again'); };
const chars = s => Array.from(s).length;

const SIDE = ['add-1s1', 'add-1s2', 'add-2s1', 'add-2s2', 'add-3s1', 'add-3s2'];
// Independent specification of each side level (not read from the level files) and the par it is designed to set.
const count = n => ({ N2: n >> 2, N1: (n >> 1) & 1, N0: n & 1 });
const SPEC = {
  'add-3s1': [['A1', 'A0', 'B'], ['N2', 'N1', 'N0'], v => count(2 * v.A1 + v.A0 + v.B)],
  'add-3s2': [['A', 'B', 'C', 'D'], ['N2', 'N1', 'N0'], v => count(Object.values(v).filter(x => x === 1).length)],
  'add-1s1': [['A', 'B'], ['N1', 'N0'], v => { const n = v.A + v.B; return { N1: n >> 1, N0: n & 1 }; }],
  'add-1s2': [['A', 'B'], ['D', 'BO'], v => ({ D: v.A ^ v.B, BO: v.A === 0 && v.B === 1 ? 1 : 0 })],
  'add-2s1': [['A', 'B', 'C'], ['N1', 'N0'], v => { const n = v.A + v.B + v.C; return { N1: n >> 1, N0: n & 1 }; }],
  'add-2s2': [['A', 'B', 'C'], ['Q', 'T'], v => { const n = v.A + v.B + v.C; return { Q: n === 3 ? 1 : 0, T: n >= 2 ? 1 : 0 }; }]
};
const PAR = {
  'add-1s1': { parts: 1, cost: 5, delay: 3 },
  'add-1s2': { parts: 2, cost: 7, delay: 5 },
  'add-2s1': { parts: 1, cost: 9, delay: 6 },
  'add-2s2': { parts: 2, cost: 11, delay: 8 },
  'add-3s1': { parts: 2, cost: 10, delay: 6 },
  'add-3s2': { parts: 3, cost: 19, delay: 12 }
};

// ---------------------------------------------------------------- level data
test('side add: ids, side, parent, num, tier, mode and unlocks are consistent (CONTRACT §13)', () => {
  for (const id of SIDE) {
    const lv = L(id);
    assert.ok(lv, id + ' is loaded from src/levels/' + id + '.js');
    const m = /^(add-\d)s(\d)$/.exec(id), home = L(m[1]);
    assert.equal(lv.parent, m[1], id + ' parent');
    assert.equal(lv.side, Number(m[2]), id + ' side');
    assert.equal(lv.tier, home.tier, id + ' tier is its home tier');
    assert.ok(Math.abs(lv.num - (home.num + lv.side / 10)) < 1e-9, id + ' num = home num + side / 10');
    assert.equal(lv.mode, 'gate', id + ' mode');
    assert.equal(lv.rails, false, id + ' rails');
    assert.equal(lv.unlocks, null, id + ' unlocks nothing');
    assert.deepEqual(lv.dialogueBefore, [], id + ' plays no dialogue before');
    assert.deepEqual(lv.dialogueAfter, [], id + ' plays no dialogue after');
  }
  // the sort puts each side level right after its home, before the next main level
  const ids = SPICE.LEVELS.map(l => l.id);
  assert.deepEqual(ids.slice(ids.indexOf('add-1'), ids.indexOf('alu-1')),
    ['add-1', 'add-1s1', 'add-1s2', 'add-2', 'add-2s1', 'add-2s2', 'add-3', 'add-3s1', 'add-3s2']);
});

test('side add: palettes hold only parts owned by then, what the practice needs plus at most one distractor', () => {
  for (const id of SIDE) {
    const lv = L(id), home = L(lv.parent);
    const owned = home.unlocks ? home.palette.concat(home.unlocks) : home.palette;
    for (const t of lv.palette) assert.ok(owned.includes(t), id + ': ' + t + ' is not owned after ' + home.id);
    assert.equal(new Set(lv.palette).size, lv.palette.length, id + ' palette has no duplicates');
    const practice = home.id === 'add-3' ? (lv.side === 1 ? 'HA' : 'FA') : home.unlocks;
    assert.ok(lv.palette.includes(practice), id + ' practises ' + practice);
    const used = new Set(lv.solution.comps.map(c => c.type));
    assert.ok(used.has(practice), id + ': the reference uses ' + practice);
    for (const t of used) assert.ok(lv.palette.includes(t), id + ': ' + t + ' of the reference is in the palette');
    assert.ok(lv.palette.length <= used.size + 1, id + ': at most one distractor');
  }
  // the HA practices have no FA (add-2 unlocks it)
  for (const id of ['add-1s1', 'add-1s2']) assert.ok(!L(id).palette.includes('FA'), id + ' has no FA');
});

test('side add: truth tables of at most 16 rows, all rows in binary order, matching the spec', () => {
  for (const id of SIDE) {
    const lv = L(id), [ins, outs, fn] = SPEC[id];
    assert.deepEqual(lv.inputs, ins, id + ' inputs');
    assert.deepEqual(lv.outputs, outs, id + ' outputs');
    assert.ok(lv.tests.length <= 16 && lv.tests.length === 1 << ins.length, id + ' rows');
    lv.tests.forEach((row, k) => {
      assert.equal(ins.reduce((acc, n) => acc * 2 + row.inputs[n], 0), k, id + ' row ' + k + ' in binary order');
      assert.deepEqual(row.expected, fn(row.inputs), id + ' row ' + k + ' expected');
    });
    // switches and lamps follow the table columns
    for (const [kind, names] of [['IN:', ins], ['OUT:', outs]]) {
      const board = names.slice().sort((a, b) => lv.layout[kind + a].y - lv.layout[kind + b].y);
      assert.deepEqual(board, names, id + ' ' + kind + ' in table order');
    }
  }
});

test('side add: every reference passes with ★★★ and the designed par; every wrong circuit fails', () => {
  for (const id of SIDE) {
    const lv = L(id), r = run(id, lv.solution);
    assert.deepEqual(r.errors, [], id + ' errors');
    assert.equal(r.passed, true, id + ' reference passes');
    assert.equal(r.stars, 3, id + ' reference ★★★');
    for (const [k, v] of Object.entries(PAR[id])) assert.equal(r.metrics[k], v, id + ' metrics.' + k);
    assert.ok(lv.wrong.length >= 2, id + ' has >= 2 wrong circuits');
    lv.wrong.forEach((w, i) => {
      for (const c of w.circuit.comps) assert.ok(lv.palette.includes(c.type), id + ' wrong ' + i + ' stays in the palette');
      const q = run(id, w.circuit);
      assert.equal(q.passed, false, id + ' wrong ' + i + ' (' + w.why + ') fails');
      assert.equal(q.stars, 0);
    });
    // parts not crowded (the rule of tests/levels.test.js)
    const pts = lv.solution.comps.map(c => [c.id, c.x, c.y]).concat(Object.entries(lv.layout).map(([k, p]) => [k, p.x, p.y]));
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      assert.ok(Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]) >= 90, id + ': ' + pts[i][0] + ' and ' + pts[j][0] + ' are crowded');
    }
  }
});

// The best circuits over each palette, by brute force: every circuit of at most maxParts parts with total cost <= the
// par cost (parts in any order, each input pin on a switch, an earlier part's output or left open), every output lamp
// on any signal. Returns the passing ones as { cost, delay, types }.
function bestCircuits(id, maxCost, maxParts) {
  const lv = L(id), rows = lv.tests, nIn = lv.inputs.length;
  const sigsOfInputs = lv.inputs.map(n => ({ tt: rows.map(r => r.inputs[n]), d: 0 }));
  const zero = { tt: rows.map(() => 0), d: 0 };
  const found = [];
  const lib = t => SPICE.LIB[t];
  function rec(sigs, cost, types) {
    // try every output assignment
    const outs = lv.outputs.map(o => sigs.filter(s => s.tt.every((v, k) => v === rows[k].expected[o])));
    if (types.length && outs.every(c => c.length)) {
      found.push({ cost, delay: Math.max(...outs.map(c => Math.min(...c.map(s => s.d)))), types: types.slice() });
    }
    for (const t of lv.palette) {
      const P = lib(t), ins = P.pins.filter(p => p.dir === 'in').length, outsN = P.pins.length - ins;
      if (cost + P.cost > maxCost || types.length >= maxParts) continue;
      const pool = sigs.concat([zero]);
      // Swapping these input pins preserves every output and its delay. Visit each multiset once.
      const symmetric = ['HA', 'FA', 'AND', 'OR'].includes(t);
      const idx = new Array(ins).fill(0);
      for (;;) {
        const args = idx.map(i => pool[i]);
        const d = Math.max(...args.map(a => a.d)) + P.delay;
        const outTT = Array.from({ length: outsN }, () => []);
        rows.forEach((r, k) => P.eval(args.map(a => a.tt[k])).forEach((v, j) => outTT[j].push(v ? 1 : 0)));
        rec(sigs.concat(outTT.map(tt => ({ tt, d }))), cost + P.cost, types.concat([t]));
        let j = 0;
        while (j < ins && ++idx[j] === pool.length) idx[j++] = 0;
        if (j === ins) break;
        if (symmetric && j > 0) idx.fill(idx[j], 0, j);
      }
    }
  }
  rec(sigsOfInputs, 0, []);
  void nIn;
  return found;
}

// Up to 3 parts. More parts cannot be cheaper: in add-1s2 (cost < 7) four parts are ANDs and ORs only (an HA and three
// more cost at least 11); in add-2s2 (cost < 11) four parts are ANDs only (an HA and three ANDs cost 11, an FA and three
// more at least 15). The add-3 palettes start at cost 5 per chip, so four parts exceed both budgets.
// AND/OR circuits are monotone: they cannot make add-1s2's D (0、1、1、0) or add-2s2's T (a majority
// needs an OR). The one-part levels need no such argument. "Fastest at that cost" is checked over circuits of up to 3 parts.
test('side add: the references are the cheapest circuits, and the fastest at that cost (brute force)', () => {
  for (const id of SIDE) {
    const found = bestCircuits(id, PAR[id].cost, 3);
    assert.ok(found.length > 0, id + ': the brute force finds the reference');
    const minCost = Math.min(...found.map(f => f.cost));
    assert.equal(minCost, PAR[id].cost, id + ': no passing circuit is cheaper than the reference');
    const atPar = found.filter(f => f.cost === PAR[id].cost);
    assert.equal(Math.min(...atPar.map(f => f.delay)), PAR[id].delay, id + ': no passing circuit of up to 3 parts at that cost is faster');
  }
});

// ---------------------------------------------------------------- hints and text
const POSITION = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
const UI = ['零件', '零件栏', '引脚', '导线', '节点', '画布', '运行测试', '真值表', '网表', '提示', '目标', '任务', '电路',
  '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空'];

test('side add: hints, goals and tutorial bubbles follow the §6 text rules', () => {
  for (const id of SIDE) {
    const lv = L(id);
    assert.equal(lv.hints.length, 3, id + ' has 3 hints');
    lv.hints.forEach((h, i) => {
      assert.ok(chars(h) <= 100, id + ' hint ' + (i + 1) + ' is ' + chars(h) + ' characters');
      assert.ok(!/答案/.test(h), id + ' hint ' + (i + 1) + ' announces the answer');
    });
    assert.ok(!/[?:]/.test(lv.goal), id + ' goal uses code notation');
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), lv.tutorial.map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) {
      assert.ok(!POSITION.test(s), id + ' ' + where + ' uses a screen-position word: ' + s);
      assert.ok(!/\S=\s|\s=\S/.test(s), id + ' ' + where + ' spaces = unevenly: ' + s);
      assert.ok(!/调色板|元件|网络|「运行」/.test(s), id + ' ' + where + ' uses a banned word: ' + s);
      assert.ok(!/[,;?!:](?=[\u4e00-\u9fff])|(?<=[\u4e00-\u9fff])[,;?!:]/.test(s), id + ' ' + where + ' has half-width punctuation: ' + s);
      for (const [, q] of s.matchAll(/“([^”]*)”/g)) assert.ok(!UI.includes(q), id + ' ' + where + ': “' + q + '” takes 「」');
      for (const [, q] of s.matchAll(/「([^」]*)」/g)) assert.ok(UI.includes(q) || lv.goal.includes(q) || EARLIER_TITLE(lv, q), id + ' ' + where + ': 「' + q + '」');
      assert.ok(!s.includes('\u00A0'), id + ' ' + where + ' has a no-break space');
    }
  }
});

test('side add: tutorials use the contract vocabulary, and none dictates the whole reference', () => {
  const key = (a, b) => [a, b].sort().join('|');
  for (const id of SIDE) {
    const lv = L(id);
    const wires = new Set(), placed = [];
    lv.tutorial.forEach((st, k) => {
      assert.match(st.until, /^(next|wired|toggled|ran|passed|netlist|placed:[A-Z]+|wire:[^-]+-[^-]+)$/, id + ' tutorial ' + k + ' until');
      assert.ok(st.target === null || /^(run|netlist|truth|hint|delete|palette:[A-Z]+|input:\w+|output:\w+|pin:[\w:]+\.\w+|comp:[\w:]+)$/.test(st.target), id + ' tutorial ' + k + ' target');
      const m = /^wire:([^-]+)-([^-]+)$/.exec(st.until), t = /^pin:(.+)$/.exec(st.target || '');
      if (m) wires.add(key(m[1], m[2]));
      if (m && t) assert.ok(t[1] === m[1] || t[1] === m[2], id + ' tutorial ' + k + ' highlights the pin it waits for');
      const p = /^placed:(.+)$/.exec(st.until);
      if (p) placed.push(p[1]);
    });
    const sw = lv.solution.wires.map(w => key(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin));
    assert.ok(!sw.every(k => wires.has(k)), id + ': the tutorial asks for every reference wire (a guided level, which §6 counts)');
    if (lv.tutorial.length) assert.equal(lv.tutorial[lv.tutorial.length - 1].until, 'ran', id + ' tutorial ends on the run step');
  }
});

test('side add: the text fragment has client, brief and fact for every level, in play order, and nothing else', () => {
  assert.deepEqual(Object.keys(TEXT), ['levels']);
  assert.deepEqual(Object.keys(TEXT.levels), SIDE, 'the fragment lists the side levels in play order');
  for (const id of SIDE) {
    const t = TEXT.levels[id];
    assert.deepEqual(Object.keys(t).filter(k => !['client', 'brief', 'fact', 'keep'].includes(k)), [], id + ': only client, brief, fact, keep');
    for (const f of ['client', 'brief']) assert.ok(typeof t[f] === 'string' && t[f].trim(), id + '.' + f);
    assert.equal(typeof t.fact, 'string', id + '.fact');
    assert.notEqual(t.client, 'Δ', id + ': Δ is the player, not the client');
    for (const f of ['client', 'brief', 'fact']) {
      const s = t[f];
      assert.ok(!/调色板|元件|网络|「运行」|泡泡座(?!椅)|\*\*|`/.test(s), id + '.' + f + ' banned word or Markdown: ' + s);
      assert.ok(!/[,;?!:](?=[\u4e00-\u9fff])|(?<=[\u4e00-\u9fff])[,;?!:]/.test(s), id + '.' + f + ' half-width punctuation: ' + s);
      assert.ok(!/旁边|右边|左边|上方|下方/.test(s), id + '.' + f + ' screen-position word: ' + s);
      assert.ok(!s.includes('\uFFFD'), id + '.' + f);
    }
    const sentences = t.brief.split(/[。！？]/).filter(x => x.trim()).length;
    assert.ok(sentences >= 1 && sentences <= 3, id + ' brief is 1–3 sentences: ' + t.brief);
  }
});

// ---------------------------------------------------------------- last-hint steps
// Everything the player reads for a side level besides its hints: goal, tutorial, client, brief, the palette
// tooltips, and the pass card read one screen before (the home's fact, new part and dialogue after it, or the
// previous side level's fact).
function shownText(id) {
  const lv = L(id), t = TEXT.levels[id], home = L(lv.parent), hs = SPICE.LEVEL_STORY[home.id] || {};
  const prevSide = lv.side > 1 ? TEXT.levels[lv.parent + 's' + (lv.side - 1)] : null;
  return [lv.goal, t.client, t.brief].concat(lv.tutorial.map(s => s.text), lv.palette.map(p => SPICE.LIB[p].desc),
    prevSide ? [prevSide.fact] : [hs.fact || '', home.unlocks ? SPICE.LIB[home.unlocks].desc : ''].concat((hs.dialogueAfter || []).map(d => d.text)));
}
// Texts that would hand over each step, to prove the patterns catch them.
const GIVEAWAY = {
  'add-3s1': ['用两个 HA。', 'A1 和进位一起加。'],
  'add-3s2': ['两个进位相加。', 'COUT 与 C 都接进 HA。'],
  'add-1s2': ['S 和开关 B 一起送进与门，就能把 0 − 1 那一行挑出来。', 'BO = S 且 B。', '用开关 B 把这两行分开：B 接到与门。',
    '与门的一个输入接 S，另一个接开关 B。', '两行里只有 0 − 1 那一行 B=1：拿 B 去挑。'],
  'add-2s2': ['3 票是 11：S 和 COUT 都是 1。', '把 FA 的两个输出送进与门。', 'Q = S 且 COUT。', '11 这个数，两位都是 1。',
    '本位和进位都是 1 时才是 3 票。']
};

test('side add: every side level is under the last-hint standard or a listed exception', () => {
  for (const id of SIDE) assert.ok((id in STEPS) !== (id in EXCEPTIONS), id + ' is in STEPS or in EXCEPTIONS, not both');
  assert.deepEqual(Object.keys(STEPS).concat(Object.keys(EXCEPTIONS)).sort(), SIDE.slice().sort());
  for (const id of Object.keys(EXCEPTIONS)) assert.equal(L(id).side, 1, id + ': only an s1 may be an exception (§13)');
  // the exceptions hold: one part, and each input pin of it on its own switch, so nothing is left to choose but the
  // lamp of each output, which the home's pass card reads off (S=0，C=1，真是“10” / S=1，COUT=1)
  for (const [id, after] of [['add-1s1', /S=0、C=1，合起来就是二进制里的“10”/], ['add-2s1', /S=1、COUT=1/]]) {
    const lv = L(id);
    assert.equal(lv.solution.comps.length, 1, id + ': one part');
    assert.ok(SPICE.LEVEL_STORY[lv.parent].dialogueAfter.some(d => after.test(d.text)), id + ': the home pass card reads the digits');
  }
});

for (const [id, s] of Object.entries(STEPS)) {
  test('side add: ' + id + ' leaves the player the step (' + s.step.slice(0, 60) + '…)', () => {
    for (const g of GIVEAWAY[id]) assert.ok(s.give.some(re => re.test(g)), id + ': no pattern catches ' + g);
    L(id).hints.forEach((h, i) => {
      for (const re of s.give.concat(s.hintsOnly || [])) assert.ok(!re.test(h), id + ' hint ' + (i + 1) + ' prints the step (' + re + '): ' + h);
    });
    for (const t of shownText(id)) for (const re of s.give) assert.ok(!re.test(t), id + ': a text the player reads prints the step (' + re + '): ' + t);
  });
}

// ---------------------------------------------------------------- no spoilers of later main levels
// The steps of add-2 and add-3 (tests/hints-steps.test.js) must not be printed in any side text read before them,
// the side levels must not compute a later main level's function, and their references must not hold its structure.
const LATER_STEPS = {
  'add-2': [/任一个?\s*C\s*是\s*1/, /或门|\bOR\b|“或”|任一|任何一个|只要有一个|至少一个/],
  'add-3': [/\bC\s*接\s*FA\s*的\s*CIN/, /最低位[^。？]{0,12}(两个数|2 个数)/, /最低位[^。？]{0,8}(\bHA\b|半加器)/,
    /CIN\s*接了什么/, /要加几个数/, /最低位[^。？]{0,4}(那个|那块|的)\s*FA/,
    /CIN[^。？]{0,6}(空着|没接|闲着|悬空|用不上|没用)/, /(空着|没接|闲着|悬空)[^。？]{0,6}CIN/,
    /最低位[^。？]{0,10}(不用|用不着|不需要|不必)[^。？]{0,4}FA/, /最低位[^。？]{0,12}没有[^。？]{0,6}进位/,
    /\bHA\b[^。？]{0,10}(\bC\b|进位)[^。？]{0,8}CIN/, /(两个数|2 个数)[^。？]{0,10}(\bHA\b|半加器)/]
};

const laterAdders = lv => ['add-2', 'add-3'].filter(id => L(id).num > L(lv.parent).num);

test('side add: no side text prints the step of a later main level (add-2, add-3)', () => {
  for (const id of SIDE) {
    const lv = L(id), t = TEXT.levels[id];
    const later = laterAdders(lv);
    const texts = [lv.title, lv.goal, t.client, t.brief, t.fact].concat(lv.hints, lv.tutorial.map(s => s.text));
    for (const m of later) for (const re of LATER_STEPS[m]) for (const s of texts) {
      // the OR pattern of add-2 is a hint-only pattern there; here it covers every add-1 side text except the
      // names of wrong circuits, which the player never reads
      assert.ok(!re.test(s), id + ' prints ' + m + '’s step (' + re + '): ' + s);
    }
  }
});

test('side add: no side level computes a later main level, and no reference holds its 3-star structure', () => {
  const fnOf = lv => lv.tests.map(r => lv.outputs.map(o => r.expected[o]).join('')).join(',');
  const sameUpToNames = (a, b) => {
    if (a.inputs.length !== b.inputs.length || a.outputs.length !== b.outputs.length) return false;
    // compare as functions under every permutation of the inputs and of the outputs
    const perms = n => n <= 1 ? [[0]].slice(0, n || 1) : perms(n - 1).flatMap(p => Array.from({ length: n }, (_, i) => p.slice(0, i).concat([n - 1], p.slice(i))));
    const rowsOf = lv => lv.tests.map(r => [lv.inputs.map(n => r.inputs[n]), lv.outputs.map(o => r.expected[o])]);
    const ra = rowsOf(a), rb = rowsOf(b);
    for (const pi of perms(a.inputs.length)) for (const po of perms(a.outputs.length)) {
      const ok = ra.every(([ins, outs]) => {
        const row = rb.find(([i2]) => i2.every((v, k) => v === ins[pi[k]]));
        return row && row[1].every((v, k) => v === outs[po[k]]);
      });
      if (ok) return true;
    }
    return false;
  };
  for (const id of SIDE) {
    const lv = L(id);
    const later = laterAdders(lv);
    for (const m of later) assert.ok(!sameUpToNames(lv, L(m)), id + ' computes ' + m);
    void fnOf;
    const types = lv.solution.comps.map(c => c.type);
    const ofType = t => new Set(lv.solution.comps.filter(c => c.type === t).map(c => c.id));
    const ends = w => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin];
    if (lv.parent === 'add-1') {
      // add-2's reference: an HA's output into another HA, the two carries merged by an OR
      assert.ok(types.filter(t => t === 'HA').length <= 1, id + ': no two HAs chained');
      assert.ok(!types.includes('OR'), id + ': no OR in the reference');
    }
    // A carry into another adder is the skill to practise only AFTER add-3.
    // Before add-3 the same connection would give away the next lesson.
    const adders = new Set([...ofType('HA'), ...ofType('FA')]);
    let carries = 0;
    for (const w of lv.solution.wires) {
      const [a, b] = ends(w);
      const carry = /^(X\d+)\.(C|COUT)$/, into = /^(X\d+)\.(A|B|CIN)$/;
      for (const [x, y] of [[a, b], [b, a]]) {
        const mc = carry.exec(x), mi = into.exec(y);
        if (mc && mi && adders.has(mc[1]) && adders.has(mi[1])) carries++;
      }
    }
    assert.equal(carries, lv.parent === 'add-3' ? lv.side : 0, id + ' carries between adders');
  }
});

// ---------------------------------------------------------------- the hints' claims, in the simulator
test('side add: boarding at three and changing seats exercise distinct carry paths', () => {
  const bus = L('add-3s1'), stools = L('add-3s2');
  says(bus.id, 2, /一人和两人/);
  says(bus.id, 3, /三个人再上一个人，一共有四个人/);
  const board = n => sim(bus.id, bus.solution, { A1: n >> 1, A0: n & 1, B: 1 });
  assert.deepEqual([1, 2, 3].map(n => board(n).pinValues['X1.C']), [1, 0, 1]);
  assert.deepEqual(board(3).outputs, { N2: 1, N1: 0, N0: 0 });
  const overflow = run(bus.id, bus.wrong[2].circuit).rows.filter(r => !r.passed);
  assert.equal(overflow.length, 1);
  assert.deepEqual(overflow[0].inputs, { A1: 1, A0: 1, B: 1 });
  assert.deepEqual(overflow[0].actual, { N2: 0, N1: 0, N0: 0 });
  says(stools.id, 3, /坐 A、B 和坐 A、D/);
  const sit = B => sim(stools.id, stools.solution, { A: 1, B, C: 0, D: 1 - B });
  assert.deepEqual(sit(1).outputs, sit(0).outputs);
  for (const B of [0, 1]) {
    const pins = sit(B).pinValues;
    assert.deepEqual([pins['X1.COUT'], pins['X2.C']], [B, 1 - B], 'same count, different carry');
  }
});

test('side add: add-1s1 hint claims hold and the hinted circuit gets ★★★; sloppy circuits get fewer stars', () => {
  says('add-1s1', 1, /两个开关最多只能有 2 个是 1，而 2 写成二进制就是 10，所以需要两盏灯来表示：N1 是高位，N0 是低位。/);
  says('add-1s1', 2, /只用一块 HA 就能把 A 和 B 相加：把开关 A 和 B 接进它的两个输入引脚，算出来的 S 是本位，C 是进位。/);
  says('add-1s1', 3, /看看真值表里 1\+1 那一行：N1 N0 应该是 10，这时候 HA 的 S 和 C 各自是几？对上了的话，只用 1 个零件就能拿三颗星。/);
  const lv = L('add-1s1');
  assert.equal(Math.max(...lv.tests.map(t => t.inputs.A + t.inputs.B)), 2, 'H1: at most 2 are 1');
  assert.equal((2).toString(2), '10', 'H1: 2 is 10');
  const r11 = lv.tests.find(t => t.inputs.A === 1 && t.inputs.B === 1);
  assert.deepEqual(r11.expected, { N1: 1, N0: 0 }, 'H3: the 1+1 row reads N1 N0 = 10');
  for (const t of lv.tests) {
    const [s, c] = SPICE.LIB.HA.eval([t.inputs.A, t.inputs.B]).map(Number);
    assert.equal(2 * c + s, t.inputs.A + t.inputs.B, 'H2: the HA adds A and B, C the carry, S the digit');
  }
  const ha = circ([['X1', 'HA']], ['IN:A.P-X1.A', 'IN:B.P-X1.B']);
  const out = sim('add-1s1', ha, { A: 1, B: 1 }).pinValues;
  assert.ok(out['X1.S'] === 0 && out['X1.C'] === 1, 'H3: at 1+1 the HA gives S=0, C=1');
  const ref = run('add-1s1', circ([['X1', 'HA']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.C-OUT:N1.P', 'X1.S-OUT:N0.P']));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 1, 'H3: 1 part, ★★★');
  // sloppy but correct: a second HA for the other digit passes with ★
  const two = run('add-1s1', circ([['X1', 'HA'], ['X2', 'HA']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.C-OUT:N1.P', 'IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.S-OUT:N0.P']));
  assert.ok(two.passed && two.stars === 2, 'two HAs pass with ★★');
});

test('side add: add-1s2 hint claims hold and the hinted circuit gets ★★★; sloppy circuits get fewer stars', () => {
  says('add-1s2', 1, /先把四种情况列出来：0 − 0 = 0，1 − 0 = 1，1 − 1 = 0；到了 0 − 1 不够减，要向高位借 1 来算 10 − 1 = 1，所以这时 D=1、BO=1。/);
  says('add-1s2', 2, /差 D 那一列按顺序是 0、1、1、0，和 HA 的本位 S 一模一样。而借位 BO 只在 A=0、B=1 那一行才是 1，可是这一关的零件栏里没有非门。/);
  says('add-1s2', 3, /S 在 0 − 1 和 1 − 0 这两行都是 1，但 BO 只要 0 − 1 那一行。如果拿其中一个开关和 S 一起送进一个门，就能把它单独挑出来，只用 2 个零件就能拿三颗星。/);
  const lv = L('add-1s2');
  const row = (a, b) => lv.tests.find(t => t.inputs.A === a && t.inputs.B === b).expected;
  assert.deepEqual([row(0, 0), row(1, 0), row(1, 1), row(0, 1)], [{ D: 0, BO: 0 }, { D: 1, BO: 0 }, { D: 0, BO: 0 }, { D: 1, BO: 1 }], 'H1: the four rows');
  assert.deepEqual(lv.tests.map(t => t.expected.D), [0, 1, 1, 0], 'H2: the D column reads 0、1、1、0');
  assert.ok(lv.tests.every(t => Number(SPICE.LIB.HA.eval([t.inputs.A, t.inputs.B])[0]) === t.expected.D), 'H2: D is the HA’s S');
  assert.deepEqual(lv.tests.filter(t => t.expected.BO).map(t => [t.inputs.A, t.inputs.B]), [[0, 1]], 'H2: BO only at A=0, B=1');
  assert.ok(!lv.palette.includes('NOT'), 'H2: no NOT in the palette');
  assert.deepEqual(lv.tests.filter(t => SPICE.LIB.HA.eval([t.inputs.A, t.inputs.B])[0]).map(t => t.inputs.A + '' + t.inputs.B), ['01', '10'], 'H3: S is 1 at 0 − 1 and 1 − 0');
  // H3: a switch and S into a gate picks the 0 − 1 row: of the four choices only S and B into the AND
  const base = ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P', 'X1.S-X2.A', 'X2.Y-OUT:BO.P'];
  const pick = (gate, sw) => run('add-1s2', circ([['X1', 'HA'], ['X2', gate]], base.concat(['IN:' + sw + '.P-X2.B'])));
  assert.equal(pick('AND', 'B').stars, 3, 'the step: S and B into the AND, 2 parts: ★★★');
  assert.equal(pick('AND', 'B').metrics.parts, 2);
  for (const [g, sw] of [['AND', 'A'], ['OR', 'A'], ['OR', 'B']]) assert.equal(pick(g, sw).passed, false, 'S and ' + sw + ' into the ' + g + ' fails');
  // sloppy but correct: a second HA in place of the AND passes with ★ (cost 10 > 7)
  const twoHA = run('add-1s2', circ([['X1', 'HA'], ['X2', 'HA']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-OUT:D.P', 'X1.S-X2.A', 'IN:B.P-X2.B', 'X2.C-OUT:BO.P']));
  assert.ok(twoHA.passed && twoHA.stars === 1, 'two HAs pass with ★');
});

test('side add: add-2s1 hint claims hold and the hinted circuit gets ★★★; sloppy circuits get fewer stars', () => {
  says('add-2s1', 1, /三个开关里最多有 3 个是 1，而 3 写成二进制是 11，所以用两位就够表示了：N1 是高位，N0 是低位。/);
  says('add-2s1', 2, /FA 刚好能把三个一位数相加，它的 A、B、CIN 三个输入地位是一样的，把三个开关各接一个就行。输出的 S 是本位，COUT 是进位。/);
  says('add-2s1', 3, /看看 A 和 B 是 1、C 是 0 那一行：N1 N0 应该是 10，这时候 FA 的 S 和 COUT 各自是几？接对了的话，只用 1 个零件就能拿三颗星。/);
  const lv = L('add-2s1');
  assert.equal(Math.max(...lv.tests.map(t => t.inputs.A + t.inputs.B + t.inputs.C)), 3, 'H1: at most 3');
  assert.equal((3).toString(2), '11', 'H1: 3 is 11');
  // H2: the FA adds its three inputs alike (every permutation gives the same S, COUT), COUT the carry
  for (let m = 0; m < 8; m++) {
    const v = [m >> 2 & 1, m >> 1 & 1, m & 1];
    const [s, c] = SPICE.LIB.FA.eval(v).map(Number);
    assert.equal(2 * c + s, v[0] + v[1] + v[2], 'H2: the FA adds its three inputs');
    for (const p of [[0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
      assert.deepEqual(SPICE.LIB.FA.eval(p.map(i => v[i])).map(Number), [s, c], 'H2: A, B, CIN add alike');
    }
  }
  assert.deepEqual(lv.tests.find(t => t.inputs.A && t.inputs.B && !t.inputs.C).expected, { N1: 1, N0: 0 }, 'H3: that row reads 10');
  const fa = sim('add-2s1', circ([['X1', 'FA']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN']), { A: 1, B: 1, C: 0 }).pinValues;
  assert.ok(fa['X1.S'] === 0 && fa['X1.COUT'] === 1, 'H3: there the FA gives S=0, COUT=1');
  // any switch on any input: all 6 orders pass with ★★★
  const sw = ['A', 'B', 'C'];
  for (const p of [[0, 1, 2], [0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) {
    const r = run('add-2s1', circ([['X1', 'FA']], ['IN:' + sw[p[0]] + '.P-X1.A', 'IN:' + sw[p[1]] + '.P-X1.B', 'IN:' + sw[p[2]] + '.P-X1.CIN', 'X1.COUT-OUT:N1.P', 'X1.S-OUT:N0.P']));
    assert.equal(r.stars, 3, 'H2/H3: switches in any order on the FA, 1 part: ★★★');
  }
  // sloppy but correct: three HAs (the two carries are never both 1, so an HA's S merges them) pass with ★
  const threeHA = run('add-2s1', circ([['X1', 'HA'], ['X2', 'HA'], ['X3', 'HA']], ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.S-X2.A', 'IN:C.P-X2.B',
    'X2.S-OUT:N0.P', 'X1.C-X3.A', 'X2.C-X3.B', 'X3.S-OUT:N1.P']));
  assert.ok(threeHA.passed && threeHA.stars === 1, 'three HAs pass with ★');
});

test('side add: add-2s2 hint claims hold and the hinted circuit gets ★★★; sloppy circuits get fewer stars', () => {
  says('add-2s2', 1, /可以先用一块 FA 把三张票加起来，它输出的两位数就是赞成的票数，比如 2 票是 10，1 票是 01。/);
  says('add-2s2', 2, /通过灯 T 要求至少两票，也就是票数为 10 或 11 的时候。这两种情况下 COUT 都是 1，所以 T 直接接 COUT 就行了。全票灯 Q 则只在 3 票时才亮。/);
  says('add-2s2', 3, /全票灯 Q 用三个开关另外自己算也能过关，延迟也达标，能拿两颗星。不过票数 FA 已经帮你算好了，直接从它这里读出来就行：再加一个门，2 个零件就能拿三颗星。/);
  const lv = L('add-2s2');
  const faOut = t => SPICE.LIB.FA.eval([t.inputs.A, t.inputs.B, t.inputs.C]).map(Number);
  for (const t of lv.tests) {
    const n = t.inputs.A + t.inputs.B + t.inputs.C, [s, c] = faOut(t);
    assert.equal('' + c + s, n.toString(2).padStart(2, '0'), 'H1: COUT S is the count');
    assert.equal(t.expected.T, c, 'H2: T is COUT');
    assert.equal(t.expected.T, n >= 2 ? 1 : 0, 'H2: T is at least two votes, the counts 10 and 11');
    assert.equal(t.expected.Q, n === 3 ? 1 : 0, 'H2: Q only at 3 votes');
  }
  const fa = ['IN:A.P-X1.A', 'IN:B.P-X1.B', 'IN:C.P-X1.CIN', 'X1.COUT-OUT:T.P'];
  // H3: Q from the three switches (two ANDs) passes with only ★
  const own = run('add-2s2', circ([['X1', 'FA'], ['X2', 'AND'], ['X3', 'AND']], fa.concat(['IN:A.P-X2.A', 'IN:B.P-X2.B', 'X2.Y-X3.A', 'IN:C.P-X3.B', 'X3.Y-OUT:Q.P'])));
  assert.ok(own.passed && own.stars === 2, 'H3: Q from the three switches passes with ★★');
  // the step: one more gate on the FA's two outputs, 2 parts: ★★★
  const step = run('add-2s2', circ([['X1', 'FA'], ['X2', 'AND']], fa.concat(['X1.S-X2.A', 'X1.COUT-X2.B', 'X2.Y-OUT:Q.P'])));
  assert.ok(step.stars === 3 && step.metrics.parts === 2, 'H3: S and COUT into the AND: 2 parts, ★★★');
  // the one other gate of the palette, the HA, on the two outputs passes (its C) but costs too much: ★
  const haQ = run('add-2s2', circ([['X1', 'FA'], ['X2', 'HA']], fa.concat(['X1.S-X2.A', 'X1.COUT-X2.B', 'X2.C-OUT:Q.P'])));
  assert.ok(haQ.passed && haQ.stars === 1, 'an HA in place of the AND passes with ★');
});
