// Side levels (支线练习关, CONTRACT §13) of the 运算器 tier (v1.4, docs/DESIGN-v14-alu.md §5): two under each of alu-1
// (ADD4), alu-2 (SUB4), alu-3 (CMP4), alu-4 (MUL2), alu-5 (shift and add), alu-6 (ALU1) and alu-7 (ALU4).
// Checks the level data, the 3-star references and the wrong circuits in SPICE.runLevel, the palettes (only parts
// owned by then), the text fragment text/side-alu.json, the last-hint steps of tests/steps/alu.js, the claims the
// hints make (in the simulator), and that nothing hands over a later main level.
// Run: node --test tests/side-alu.test.js   (node --test tests/ loads it through tests/index.js)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');

require(path.join(__dirname, '..', 'src', 'logic.js'));
require(path.join(__dirname, '..', 'src', 'levels.js'));
const SPICE = globalThis.SPICE;
const { comp, circuit } = SPICE._lv;
const TEXT = require(path.join(__dirname, '..', 'text', 'side-alu.json'));
const { STEPS, EXCEPTIONS } = require(path.join(__dirname, 'steps', 'alu.js'));

const L = id => SPICE.LEVELS.find(l => l.id === id);
const EARLIER_TITLE = (lv, q) => SPICE.LEVELS.some(x => !x.side && x.title === q && SPICE.LEVELS.indexOf(x) < SPICE.LEVELS.indexOf(lv));
const run = (id, c) => SPICE.runLevel(L(id), c);
const circ = (parts, wires) => circuit(parts.map(([id, type], i) => comp(id, type, 400 + 200 * i, 200 + 130 * (i % 3))), wires);
const says = (id, n, ...res) => { for (const re of res) assert.match(L(id).hints[n - 1], re, id + ' hint ' + n + ' no longer says ' + re + ': prove its claims again'); };
const chars = s => Array.from(s).length;
const num = (v, names) => names.reduce((s, n) => s * 2 + v[n], 0);
const bits = (names, x) => { const r = {}; names.forEach((n, i) => { r[n] = (x >> (names.length - 1 - i)) & 1; }); return r; };

const SIDE = ['alu-1s1', 'alu-1s2', 'alu-2s1', 'alu-2s2', 'alu-3s1', 'alu-3s2', 'alu-4s1', 'alu-4s2', 'alu-5s1', 'alu-5s2', 'alu-6s1', 'alu-6s2', 'alu-7s1', 'alu-7s2'];
const MAIN = ['alu-1', 'alu-2', 'alu-3', 'alu-4', 'alu-5', 'alu-6', 'alu-7'];
const A2 = ['A1', 'A0'], B2 = ['B1', 'B0'], A4 = ['A3', 'A2', 'A1', 'A0'];
// Independent specification of each side level (not read from the level files) and the par it is designed to set.
const SPEC = {
  'alu-1s1': [A2.concat(B2), ['S2', 'S1', 'S0'], v => bits(['S2', 'S1', 'S0'], num(v, A2) + num(v, B2))],
  'alu-1s2': [A4, ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], v => bits(['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], 3 * num(v, A4))],
  'alu-2s1': [A4, ['C', 'D3', 'D2', 'D1', 'D0'], v => Object.assign({ C: num(v, A4) >= 1 ? 1 : 0 }, bits(['D3', 'D2', 'D1', 'D0'], (num(v, A4) + 15) % 16))],
  'alu-2s2': [A2.concat(B2), ['Y1', 'Y0'], v => bits(['Y1', 'Y0'], Math.max(0, num(v, A2) - num(v, B2)))],
  'alu-3s1': [A2.concat(B2), ['GT', 'EQ', 'LT'], v => { const a = num(v, A2), b = num(v, B2); return { GT: +(a > b), EQ: +(a === b), LT: +(a < b) }; }],
  'alu-3s2': [A4, ['OK'], v => ({ OK: +(num(v, A4) >= 6) })],
  'alu-4s1': [A2, ['P3', 'P2', 'P1', 'P0'], v => bits(['P3', 'P2', 'P1', 'P0'], num(v, A2) * num(v, A2))],
  'alu-4s2': [A2.concat(B2), ['BIG', 'ODD'], v => { const p = num(v, A2) * num(v, B2); return { BIG: +(p >= 4), ODD: p % 2 }; }],
  'alu-5s1': [A2.concat('E'), ['P3', 'P2', 'P1', 'P0'], v => {
    const a = num(v, A2);
    return bits(['P3', 'P2', 'P1', 'P0'], (a << 2) + (v.E ? a : 0));
  }],
  'alu-5s2': [A2.concat(B2), ['P3', 'P2', 'P1', 'P0'], v => {
    const a = num(v, A2);
    return bits(['P3', 'P2', 'P1', 'P0'], a * num(v, B2) + (a << 1));
  }],
  'alu-6s1': [['F1', 'F0', 'A', 'B'], ['Y', 'COUT'], v => {
    const op = num(v, ['F1', 'F0']), a = v.A, b = v.B;
    if (op === 0) return { Y: a & b, COUT: 0 };
    if (op === 1) return { Y: a | b, COUT: 0 };
    const s = a + (op === 2 ? b : 1 - b);
    return { Y: s & 1, COUT: s >> 1 };
  }],
  'alu-6s2': [A2.concat(B2), ['C', 'S1', 'S0'], v => bits(['C', 'S1', 'S0'], num(v, A2) + num(v, B2))],
  'alu-7s1': [A2.concat(B2), ['EQ'], v => ({ EQ: +(num(v, A2) === num(v, B2)) })],
  'alu-7s2': [A4, ['N3', 'N2', 'N1', 'N0'], v => bits(['N3', 'N2', 'N1', 'N0'], (16 - num(v, A4)) % 16)]
};
const PAR = {
  'alu-1s1': { parts: 1, cost: 36, delay: 12 }, 'alu-1s2': { parts: 1, cost: 36, delay: 12 },
  'alu-2s1': { parts: 1, cost: 40, delay: 13 }, 'alu-2s2': { parts: 3, cost: 44, delay: 15 },
  'alu-3s1': { parts: 1, cost: 44, delay: 14 }, 'alu-3s2': { parts: 2, cost: 45, delay: 15 },
  'alu-4s1': { parts: 1, cost: 14, delay: 4 }, 'alu-4s2': { parts: 2, cost: 17, delay: 6 },
  'alu-5s1': { parts: 2, cost: 4, delay: 2 }, 'alu-5s2': { parts: 4, cost: 33, delay: 16 },
  'alu-6s1': { parts: 1, cost: 25, delay: 11 }, 'alu-6s2': { parts: 2, cost: 50, delay: 22 },
  'alu-7s1': { parts: 1, cost: 104, delay: 22 }, 'alu-7s2': { parts: 1, cost: 104, delay: 22 }
};
// the levels whose reference takes a constant from VDD (rails on the board)
const RAILS = ['alu-2s1', 'alu-3s2', 'alu-6s2', 'alu-7s1', 'alu-7s2'];

// ---------------------------------------------------------------- level data
test('side alu: ids, side, parent, num, tier, mode and unlocks are consistent (CONTRACT §13)', () => {
  for (const id of SIDE) {
    const lv = L(id);
    assert.ok(lv, id + ' is loaded from src/levels/' + id + '.js');
    const m = /^(alu-\d)s(\d)$/.exec(id), home = L(m[1]);
    assert.equal(lv.parent, m[1], id + ' parent');
    assert.equal(lv.side, Number(m[2]), id + ' side');
    assert.equal(lv.tier, 'alu', id + ' tier');
    assert.ok(Math.abs(lv.num - (home.num + lv.side / 10)) < 1e-9, id + ' num = home num + side / 10');
    assert.equal(lv.mode, 'gate', id + ' mode');
    assert.equal(lv.rails, RAILS.includes(id), id + ' rails');
    assert.equal(lv.unlocks, null, id + ' unlocks nothing');
    assert.deepEqual(lv.dialogueBefore, [], id + ' plays no dialogue before');
    assert.deepEqual(lv.dialogueAfter, [], id + ' plays no dialogue after');
  }
  const ids = SPICE.LEVELS.map(l => l.id);
  assert.deepEqual(ids.filter(id => /^alu-/.test(id)), ['alu-1', 'alu-1s1', 'alu-1s2', 'alu-2', 'alu-2s1', 'alu-2s2', 'alu-3', 'alu-3s1', 'alu-3s2',
    'alu-4', 'alu-4s1', 'alu-4s2', 'alu-5', 'alu-5s1', 'alu-5s2', 'alu-6', 'alu-6s1', 'alu-6s2', 'alu-7', 'alu-7s1', 'alu-7s2'], 'each side level right after its home');
  assert.deepEqual(SPICE.sideLevelsOf('alu-5').map(l => l.id), ['alu-5s1', 'alu-5s2']);
  // only the levels that need a constant 1 have rails; the others take 0 from open inputs
  for (const id of RAILS) assert.ok(L(id).solution.wires.some(w => w.a.comp === 'VDD' || w.b.comp === 'VDD'), id + ': the reference uses VDD');
});

test('side alu: palettes hold only parts owned by then, what the practice needs plus at most one distractor', () => {
  for (const id of SIDE) {
    const lv = L(id), home = L(lv.parent);
    // owned: every part offered or unlocked up to the home (the 运算器 palettes are cut down to what each job needs,
    // so alu-3s1's ADD4, unlocked by alu-1, is not in alu-3's own palette)
    const upTo = SPICE.LEVELS.slice(0, SPICE.LEVELS.indexOf(home) + 1);
    const owned = upTo.flatMap(l => l.palette.concat(l.unlocks ? [l.unlocks] : []));
    for (const t of lv.palette) assert.ok(owned.includes(t), id + ': ' + t + ' is not owned after ' + home.id);
    assert.equal(new Set(lv.palette).size, lv.palette.length, id + ' palette has no duplicates');
    const practice = home.id === 'alu-5' ? (lv.side === 1 ? 'AND' : 'MUL2') : home.unlocks;
    assert.ok(lv.palette.includes(practice), id + ' practises ' + practice);
    const used = new Set(lv.solution.comps.map(c => c.type));
    assert.ok(used.has(practice), id + ': the reference uses ' + practice);
    for (const t of used) assert.ok(lv.palette.includes(t), id + ': ' + t + ' of the reference is in the palette');
    assert.ok(lv.palette.length <= used.size + 1, id + ': at most one distractor');
  }
  // alu-2s2's palette has no inverter, so it cannot build alu-3's LT or EQ (docs/DESIGN-v14-alu.md §5)
  for (const id of ['alu-2s1', 'alu-2s2']) for (const t of ['NOT', 'NAND', 'NOR', 'XOR', 'XNOR']) assert.ok(!L(id).palette.includes(t), id + ' has no ' + t);
});

test('side alu: truth tables of at most 16 rows, all rows in binary order, matching the spec', () => {
  for (const id of SIDE) {
    const lv = L(id), [ins, outs, fn] = SPEC[id];
    assert.deepEqual(lv.inputs, ins, id + ' inputs');
    assert.deepEqual(lv.outputs, outs, id + ' outputs');
    assert.ok(lv.tests.length <= 16 && lv.tests.length === 1 << ins.length, id + ' rows');
    lv.tests.forEach((row, k) => {
      assert.equal(ins.reduce((acc, n) => acc * 2 + row.inputs[n], 0), k, id + ' row ' + k + ' in binary order');
      assert.deepEqual(row.expected, fn(row.inputs), id + ' row ' + k + ' expected');
    });
    for (const [kind, names] of [['IN:', ins], ['OUT:', outs]]) {
      const board = names.slice().sort((a, b) => lv.layout[kind + a].y - lv.layout[kind + b].y);
      assert.deepEqual(board, names, id + ' ' + kind + ' in table order');
    }
    assert.equal(lv.showRows, undefined, id + ': 16 rows or fewer show whole (showRows only past 32 rows)');
  }
});

test('side alu: every reference passes with ★★★ and the designed par; every wrong circuit fails', () => {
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
  }
});

// ---------------------------------------------------------------- hints and text
const POSITION = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
const UI = ['零件', '零件栏', '引脚', '导线', '节点', '画布', '运行测试', '真值表', '网表', '提示', '目标', '任务', '电路',
  '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空'];

test('side alu: hints, goals and tutorial bubbles follow the §6 text rules', () => {
  for (const id of SIDE) {
    const lv = L(id);
    assert.equal(lv.hints.length, 3, id + ' has 3 hints');
    lv.hints.forEach((h, i) => {
      assert.ok(chars(h) <= 100, id + ' hint ' + (i + 1) + ' is ' + chars(h) + ' characters');
      assert.ok(!/答案|上一关/.test(h), id + ' hint ' + (i + 1) + ' announces the answer or says 上一关');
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

test('side alu: tutorials use the contract vocabulary, and none dictates the whole reference', () => {
  const key = (a, b) => [a, b].sort().join('|');
  for (const id of SIDE) {
    const lv = L(id);
    const wires = new Set();
    lv.tutorial.forEach((st, k) => {
      assert.match(st.until, /^(next|wired|toggled|ran|passed|netlist|placed:[A-Z0-9]+|wire:[^-]+-[^-]+)$/, id + ' tutorial ' + k + ' until');
      assert.ok(st.target === null || /^(run|netlist|truth|hint|delete|palette:[A-Z0-9]+|input:\w+|output:\w+|pin:[\w:]+\.\w+|comp:[\w:]+)$/.test(st.target), id + ' tutorial ' + k + ' target');
      const m = /^wire:([^-]+)-([^-]+)$/.exec(st.until);
      if (m) wires.add(key(m[1], m[2]));
    });
    const sw = lv.solution.wires.map(w => key(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin));
    assert.ok(!sw.every(k => wires.has(k)), id + ': the tutorial asks for every reference wire');
    // a meet-the-chip bubble introduces the chip; a longer tutorial ends on the run step
    if (lv.tutorial.length > 1) assert.equal(lv.tutorial[lv.tutorial.length - 1].until, 'ran', id + ' tutorial ends on the run step');
    if (lv.tutorial.length) assert.equal(lv.side, 1, id + ': only the s1 (meet the chip) has a tutorial');
  }
  // every meet-the-chip level names the main level whose circuit the chip is, by its title
  for (const id of ['alu-1s1', 'alu-2s1', 'alu-3s1', 'alu-4s1', 'alu-6s1']) {
    const lv = L(id), home = L(lv.parent);
    assert.ok(lv.tutorial[0].text.includes('「' + home.title + '」'), id + ' names 「' + home.title + '」');
    assert.equal(lv.tutorial[0].until, 'placed:' + home.unlocks, id + ' waits for the new chip');
  }
});

test('side alu: the text fragment has client, brief and fact for every level, in play order, and nothing else', () => {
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
// tooltips, the home's pass card (its fact, new part and dialogue after it) and the facts of the side levels before it.
function shownText(id) {
  const lv = L(id), t = TEXT.levels[id], home = L(lv.parent), hs = SPICE.LEVEL_STORY[home.id] || {};
  const before = SIDE.filter(s => L(s).parent === lv.parent && L(s).side < lv.side).map(s => TEXT.levels[s].fact);
  return [lv.goal, t.client, t.brief].concat(lv.tutorial.map(s => s.text), lv.palette.map(p => SPICE.LIB[p].desc),
    [hs.fact || '', home.unlocks ? SPICE.LIB[home.unlocks].desc : ''], (hs.dialogueAfter || []).map(d => d.text), before);
}
// Texts that would hand over each step, to prove the patterns catch them.
const GIVEAWAY = {
  'alu-5s1': ['A1 直接接到 P3。', 'P0 = A0 与 E。'],
  'alu-5s2': ['A0 和 P1 相加。', '依次放 HA、FA、HA。'],
  'alu-1s2': ['S0 接灯 P1，S1 接 P2。', 'COUT 就是 P5。', '开关 A1 连到 ADD4 的 B0。', '全都往低位挪一位。'],
  'alu-2s2': ['每一位差都和 C 一起送进与门。', 'Y1 = D1 且 C。', 'C 和差一起进 AND。'],
  'alu-3s2': ['把 LT 取反就是 OK。', 'LT 接一个非门，再接 OK。', 'OK = 非 LT。', 'LT 灭了就是及格。'],
  'alu-4s2': ['P3 或 P2 进或门就是 BIG。', '用或门合起 P3、P2。', 'BIG = P3 或 P2。'],
  'alu-6s2': ['低位的 COUT 接高位的 CIN。', '进位送到高位那一片的 CIN。'],
  'alu-7s1': ['EQ 接 Z。', 'Z 连到灯 EQ。', 'EQ = Z。'],
  'alu-7s2': ['开关 A 接 ALU4 的 B 那一组。', 'A 那一组全空着，开关接 B。']
};

test('side alu: every side level is under the last-hint standard or a listed exception', () => {
  for (const id of SIDE) assert.ok((id in STEPS) !== (id in EXCEPTIONS), id + ' is in STEPS or in EXCEPTIONS, not both');
  assert.deepEqual(Object.keys(EXCEPTIONS).sort(), ['alu-1s1', 'alu-2s1', 'alu-3s1', 'alu-4s1', 'alu-6s1']);
  assert.deepEqual(Object.keys(STEPS).filter(id => !MAIN.includes(id)).sort(), SIDE.filter(id => !(id in EXCEPTIONS)).sort());
  assert.deepEqual(Object.keys(STEPS).filter(id => MAIN.includes(id)), MAIN, 'tests/steps/alu.js also holds the steps of the main levels');
  // the exceptions hold: one chip, every pin wired to its same-named switch or lamp (or to VDD for the constant)
  for (const id of Object.keys(EXCEPTIONS)) {
    const lv = L(id);
    assert.equal(lv.side, 1, id + ': only an s1 may be an exception (§13)');
    assert.equal(lv.solution.comps.length, 1, id + ': one part');
    for (const w of lv.solution.wires) {
      if (w.a.comp === 'VDD' || w.b.comp === 'VDD') continue;
      const [io, pin] = /^(IN|OUT):/.test(w.a.comp) ? [w.a, w.b] : [w.b, w.a];
      const name = io.comp.slice(io.comp.indexOf(':') + 1);
      assert.ok(pin.pin === name || (id === 'alu-4s1' && pin.pin === 'B' + name.slice(1)), id + ': ' + io.comp + ' goes on the same-named pin (' + pin.pin + ')');
    }
  }
});

for (const id of SIDE.filter(i => i in STEPS)) {
  const s = STEPS[id];
  test('side alu: ' + id + ' leaves the player the step (' + s.step.slice(0, 60) + '…)', () => {
    for (const g of GIVEAWAY[id]) assert.ok(s.give.some(re => re.test(g)), id + ': no pattern catches ' + g);
    L(id).hints.forEach((h, i) => {
      for (const re of s.give.concat(s.hintsOnly || [])) assert.ok(!re.test(h), id + ' hint ' + (i + 1) + ' prints the step (' + re + '): ' + h);
    });
    for (const t of shownText(id)) for (const re of s.give) assert.ok(!re.test(t), id + ': a text the player reads prints the step (' + re + '): ' + t);
  });
}

// ---------------------------------------------------------------- no spoilers of later main levels
test('side alu: no side text prints the step of a later main level', () => {
  for (const id of SIDE) {
    const lv = L(id), t = TEXT.levels[id], at = SPICE.LEVELS.indexOf(lv);
    const texts = [lv.title, lv.goal, t.client, t.brief, t.fact].concat(lv.hints, lv.tutorial.map(s => s.text));
    for (const m of MAIN.filter(m => SPICE.LEVELS.indexOf(L(m)) > at)) {
      for (const re of STEPS[m].give) for (const s of texts) assert.ok(!re.test(s), id + ' prints ' + m + '’s step (' + re + '): ' + s);
    }
  }
});

test('side alu: no side level computes a later main level, and alu-7’s step (CIN = F0) stays untold', () => {
  const perms = n => (n <= 1 ? [[0]].slice(0, n || 1) : perms(n - 1).flatMap(p => Array.from({ length: n }, (_, i) => p.slice(0, i).concat([n - 1], p.slice(i)))));
  const same = (a, b) => {
    if (a.inputs.length !== b.inputs.length || a.outputs.length !== b.outputs.length) return false;
    const rows = lv => lv.tests.map(r => [lv.inputs.map(n => r.inputs[n]), lv.outputs.map(o => r.expected[o])]);
    const ra = rows(a), rb = rows(b);
    return perms(a.inputs.length).some(pi => perms(a.outputs.length).some(po => ra.every(([ins, outs]) => {
      const row = rb.find(([i2]) => i2.every((v, k) => v === ins[pi[k]]));
      return row && row[1].every((v, k) => v === outs[po[k]]);
    })));
  };
  for (const id of SIDE) {
    const lv = L(id), at = SPICE.LEVELS.indexOf(lv);
    for (const m of MAIN.filter(x => SPICE.LEVELS.indexOf(L(x)) > at)) assert.ok(!same(lv, L(m)), id + ' computes ' + m);
  }
  // the two slices of alu-6s2 only add (F1 on VDD, F0 open): no switch or constant reaches the low slice's CIN
  for (const id of SIDE.filter(i => SPICE.LEVELS.indexOf(L(i)) < SPICE.LEVELS.indexOf(L('alu-7')))) {
    for (const w of L(id).solution.wires) {
      const ends = [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin];
      assert.ok(!(ends.some(e => /\.CIN$/.test(e)) && ends.some(e => /^IN:F0\./.test(e))), id + ': F0 into a CIN is alu-7’s step');
    }
  }
  // alu-1s2 (3 × A) is not alu-5's A × B: one fixed factor, no partial products
  assert.ok(!L('alu-1s2').inputs.some(n => /^B/.test(n)), 'alu-1s2 has no second factor');
});

// ---------------------------------------------------------------- the hints' claims, in the simulator
test('side alu: the meet-the-chip levels (exceptions) pass as their hints say', () => {
  says('alu-1s1', 3, /两个两位数相加，最大是 3 \+ 3 = 6，写成二进制是 110。那第三位结果 S2 该从 ADD4 的哪一个引脚出来呢？1 个零件就能拿三颗星。/);
  assert.equal((6).toString(2), '110');
  const s2 = run('alu-1s1', circ([['X1', 'ADD4']], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.S1-OUT:S1.P', 'X1.S0-OUT:S0.P', 'X1.COUT-OUT:S2.P']));
  assert.equal(s2.passed, false, 'alu-1s1 H3: the third bit is not COUT (it is S2)');
  says('alu-2s1', 3, /减数 B 的四个引脚里，只有最低位 B0 应该是 1，把它接到 VDD 就行了。只用 1 个零件就能拿三颗星。/);
  says('alu-3s1', 3, /高位全部空着时两边都会按 0 算，实际比较的就是低两位。只用 1 个零件就能拿三颗星，接好后拨几行开关仔细核对一下。/);
  says('alu-4s1', 2, /同一个开关可以拉出好几根导线：把 A1 同时接到 MUL2 的 A1 和 B1 上，A0 也用同样的办法处理。/);
  says('alu-6s1', 3, /接好后可以拨成 F1F0 = 11、A=0、B=0 试试：0 加上非 0 等于 1。只用 1 个零件就能拿三颗星。/);
  const r = L('alu-6s1').tests.find(t => t.inputs.F1 && t.inputs.F0 && !t.inputs.A && !t.inputs.B);
  assert.deepEqual(r.expected, { Y: 1, COUT: 0 }, 'alu-6s1 H3: 0 + 非0 = 1');
  for (const id of Object.keys(EXCEPTIONS)) assert.equal(run(id, L(id).solution).stars, 3, id + ' reference ★★★');
});

test('side alu: alu-1s2 hint claims hold and the hinted circuit gets ★★★', () => {
  says('alu-1s2', 1, /可以把 3 × A 拆成 2 × A \+ A。在二进制里乘以 2 就是整体往左挪一位、末尾补一个 0，和十进制里乘以 10 是一个道理。/);
  says('alu-1s2', 2, /算 2 × A 不需要零件，把 A 整排往高位挪一位就行。可是 ADD4 只有四位，A3 再往上挪就没有引脚接了。换个思路：先把最低位单独拿出来。/);
  says('alu-1s2', 3, /2 × A 的末位一定是 0，所以 P0 就等于 A0，不用进 ADD4。剩下的五盏灯合起来，正好是 A 加上“A 去掉最低位”：这两个数各该接 ADD4 的哪一组、哪几位？/);
  for (let a = 0; a < 16; a++) assert.equal((3 * a) % 2, a % 2, 'H3: P0 is A0');
  for (let a = 0; a < 16; a++) assert.equal(Math.floor(3 * a / 2), a + (a >> 1), 'H3: P5 … P1 read A + (A without its lowest bit)');
  assert.ok(15 + (15 >> 1) < 32, 'H3: that sum fits in ADD4’s five output bits');
  // H2 taken literally (2 × A into one group) needs a fifth bit: A3 has no higher pin to go to
  const lit = run('alu-1s2', circ([['X1', 'ADD4']], ['IN:A3.P-X1.A3', 'IN:A2.P-X1.A2', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:A2.P-X1.B3', 'IN:A1.P-X1.B2', 'IN:A0.P-X1.B1',
    'X1.S0-OUT:P0.P', 'X1.S1-OUT:P1.P', 'X1.S2-OUT:P2.P', 'X1.S3-OUT:P3.P', 'X1.COUT-OUT:P4.P']));
  assert.equal(lit.passed, false, 'H2/H3: 2 × A in one group of four bits drops A3');
  const ref = run('alu-1s2', circ([['X1', 'ADD4']], ['IN:A3.P-X1.A3', 'IN:A2.P-X1.A2', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:A3.P-X1.B2', 'IN:A2.P-X1.B1', 'IN:A1.P-X1.B0',
    'IN:A0.P-OUT:P0.P', 'X1.S0-OUT:P1.P', 'X1.S1-OUT:P2.P', 'X1.S2-OUT:P3.P', 'X1.S3-OUT:P4.P', 'X1.COUT-OUT:P5.P']));
  assert.ok(ref.stars === 3 && ref.metrics.parts === 1, 'H3: with P0 = A0 every wire moves one bit down: 1 part, ★★★');
});

test('side alu: alu-2s2, alu-3s2 and alu-4s2 hint claims hold and the hinted circuits get ★★★', () => {
  says('alu-2s2', 2, /SUB4 的输出 C 已经说明了够不够减：够减时 C 是 1，不够减时 C 是 0。所以差的每一位都要听 C 的指挥。/);
  says('alu-2s2', 3, /3 个零件就能拿三颗星/);
  const sub = ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0'];
  const plain = run('alu-2s2', circ([['X1', 'SUB4']], sub.concat(['X1.D1-OUT:Y1.P', 'X1.D0-OUT:Y0.P'])));
  assert.equal(plain.passed, false, 'H1: the difference alone fails where A < B');
  const and = run('alu-2s2', circ([['X1', 'SUB4'], ['X2', 'AND'], ['X3', 'AND']], sub.concat(['X1.D1-X2.A', 'X1.C-X2.B', 'X1.D0-X3.A', 'X1.C-X3.B', 'X2.Y-OUT:Y1.P', 'X3.Y-OUT:Y0.P'])));
  assert.ok(and.stars === 3 && and.metrics.parts === 3, 'H3: each bit through an AND with C: ★★★');

  says('alu-3s2', 1, /拿 A 和 6 比一比：给 B 那一组不要接开关，直接接成固定的 6。6 写成四位二进制就是 0110。/);
  says('alu-3s2', 3, /「不低于 6」也包括正好 6 分的情况，只看 GT 是不够的。那想一想，哪一个输出亮起来就说明没及格呢？2 个零件就能拿三颗星。/);
  const six = ['IN:A3.P-X1.A3', 'IN:A2.P-X1.A2', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'VDD.P-X1.B2', 'VDD.P-X1.B1'];
  const gt = run('alu-3s2', circ([['X1', 'CMP4']], six.concat(['X1.GT-OUT:OK.P'])));
  assert.equal(gt.passed, false, 'H3: GT alone misses 6');
  const notLT = run('alu-3s2', circ([['X1', 'CMP4'], ['X2', 'NOT']], six.concat(['X1.LT-X2.A', 'X2.Y-OUT:OK.P'])));
  assert.ok(notLT.stars === 3 && notLT.metrics.parts === 2, 'H3: 非 LT: ★★★');

  says('alu-4s2', 2, /单数写成二进制时，最低位一定是 1。那不小于 4 的数有什么规律呢？把 4、6、9 写成四位二进制对比看看。/);
  says('alu-4s2', 3, /ODD 可以直接接上一个输出引脚，而 BIG 得看两位，需要再加一个门。2 个零件就能拿三颗星。/);
  for (let p = 0; p < 16; p++) assert.equal(p >= 4, (((p >> 3) & 1) | ((p >> 2) & 1)) === 1, 'a number of at least 4 has P3 or P2');
  const mul = ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.P0-OUT:ODD.P'];
  const or = run('alu-4s2', circ([['X1', 'MUL2'], ['X2', 'OR']], mul.concat(['X1.P3-X2.A', 'X1.P2-X2.B', 'X2.Y-OUT:BIG.P'])));
  assert.ok(or.stars === 3 && or.metrics.parts === 2, 'BIG = P3 或 P2: ★★★');
});

test('side alu: the gift switch leaves the high bits alone, two loaded crates carry into the top bit', () => {
  const packs = L('alu-5s1'), boxes = L('alu-5s2');
  says(packs.id, 1, /活动开关 E 关掉/);
  says(packs.id, 3, /包数固定住，只来回拨动开关 E/);
  says(boxes.id, 1, /B 为 0/);
  says(boxes.id, 3, /两只箱子，每只里头各装 2 千克货/);
  for (const n of [1, 2, 3]) {
    const count = { A1: n >> 1, A0: n & 1 };
    const read = E => SPICE.simulate(packs, packs.solution, { ...count, E }).outputs;
    const off = read(0), on = read(1);
    assert.deepEqual([off.P3, off.P2], [on.P3, on.P2]);
    assert.deepEqual([off.P1, off.P0], [0, 0]);
    assert.equal(on.P1 * 2 + on.P0, n);
    const empty = SPICE.simulate(boxes, boxes.solution, { ...count, B1: 0, B0: 0 }).outputs;
    assert.deepEqual(empty, { P3: 0, P2: count.A1, P1: count.A0, P0: 0 });
  }
  const till = SPICE.simulate(packs, packs.wrong[0].circuit, { A1: 1, A0: 1, E: 1 });
  assert.deepEqual(till.outputs, { P3: 1, P2: 1, P1: 0, P0: 1 }, 'broken till dispenses 13 instead of 15');
  const load = SPICE.simulate(boxes, boxes.solution, { A1: 1, A0: 0, B1: 1, B0: 0 });
  assert.equal(load.pinValues['X3.COUT'], 1);
  assert.deepEqual(load.outputs, { P3: 1, P2: 0, P1: 0, P0: 0 });
});

test('side alu: alu-6s2, alu-7s1 and alu-7s2 hint claims hold and the hinted circuits get ★★★', () => {
  says('alu-6s2', 1, /一片 ALU1 负责一位：低位放一片，高位放一片。两片都要做加法运算，所以它们的 F1F0 应该都设成 10。/);
  says('alu-6s2', 2, /让 F1 一直保持为 1，就接到电源 VDD 上；让 F0 一直保持为 0，就接到地 GND 或者空着不接。/);
  const two = ['VDD.P-X1.F1', 'VDD.P-X2.F1', 'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.Y-OUT:S0.P', 'X2.Y-OUT:S1.P', 'X2.COUT-OUT:C.P'];
  const parts = [['X1', 'ALU1'], ['X2', 'ALU1']];
  assert.equal(run('alu-6s2', circ(parts, two)).passed, false, 'H3: without the carry between the slices it fails');
  const chain = run('alu-6s2', circ(parts, two.concat(['X1.COUT-X2.CIN'])));
  assert.ok(chain.stars === 3 && chain.metrics.parts === 2, 'H3: the low COUT into the high CIN: ★★★');

  says('alu-7s1', 1, /两个数如果一样，它们的差就一定是 0。ALU4 正好会做减法，对应的是 F1F0 = 11。/);
  says('alu-7s1', 2, /两个选择引脚都接电源 VDD/);
  const eq = ['VDD.P-X1.F1', 'VDD.P-X1.F0', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0'];
  const z = run('alu-7s1', circ([['X1', 'ALU4']], eq.concat(['X1.Z-OUT:EQ.P'])));
  assert.ok(z.stars === 3 && z.metrics.parts === 1, 'H3: after the subtraction Z on EQ: ★★★');
  assert.equal(run('alu-7s1', circ([['X1', 'ALU4']], eq.concat(['X1.C-OUT:EQ.P']))).passed, false, 'C is not the answer');

  says('alu-7s2', 1, /−A 其实就是 0 − A。ALU4 会做减法，对应的选择端是 F1F0 = 11，所以两个选择引脚都要接到电源 VDD。/);
  says('alu-7s2', 3, /ALU4 计算的是 A − B，那么 0 该放在哪一组输入，开关 A 又该接在哪一组呢？1 个零件就能拿三颗星，接好后试一下 A=1 时 N 是不是 1111？/);
  const neg = ['VDD.P-X1.F1', 'VDD.P-X1.F0', 'X1.Y3-OUT:N3.P', 'X1.Y2-OUT:N2.P', 'X1.Y1-OUT:N1.P', 'X1.Y0-OUT:N0.P'];
  const toA = run('alu-7s2', circ([['X1', 'ALU4']], neg.concat(A4.map(n => 'IN:' + n + '.P-X1.' + n))));
  assert.equal(toA.passed, false, 'H3: the switches on the A group compute A − 0');
  const toB = run('alu-7s2', circ([['X1', 'ALU4']], neg.concat(A4.map(n => 'IN:' + n + '.P-X1.B' + n.slice(1)))));
  assert.ok(toB.stars === 3 && toB.metrics.parts === 1, 'H3: the switches on the B group, the A group open: 0 − A, ★★★');
  assert.deepEqual(L('alu-7s2').tests.find(t => num(t.inputs, A4) === 1).expected, { N3: 1, N2: 1, N1: 1, N0: 1 }, 'H3: A=1 gives 1111');
});
