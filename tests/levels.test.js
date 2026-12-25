// Level data tests (node:test). Run: node --test tests/levels.test.js
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const LOGIC_PATH = path.join(__dirname, '..', 'src', 'logic.js');
const LEVELS_PATH = path.join(__dirname, '..', 'src', 'levels.js');
const HAVE_LOGIC = fs.existsSync(LOGIC_PATH);
if (HAVE_LOGIC) require(LOGIC_PATH);
require(LEVELS_PATH);
const SPICE = globalThis.SPICE;
const NEED_LOGIC = HAVE_LOGIC ? {} : { skip: 'src/logic.js not present yet' };

const ORDER = ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5',
  'gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5', 'gate-6', 'gate-7', 'gate-8',
  'add-1', 'add-2', 'add-3',
  'alu-1', 'alu-2', 'alu-3', 'alu-4', 'alu-5', 'alu-6', 'alu-7'];
const TIER_OF = { mos: 'mos', gate: 'gate', add: 'adder', alu: 'alu' };
const MODE_OF_TIER = { mos: 'switch', gate: 'gate', adder: 'gate', alu: 'gate' };
// v1.4: the guided tutorial levels (CONTRACT §6): the tutorial places every part of the reference and asks for every wire
const GUIDED_IDS = ['mos-1', 'mos-2', 'gate-1', 'add-1', 'alu-1'];
// v1.4 (docs/DESIGN-v14-alu.md §3, E5): gate-mode levels with the power rails (VDD = 常量 1, GND = 常量 0 on the board)
const GATE_RAILS = ['alu-2', 'alu-2s1', 'alu-3s2', 'alu-6s2', 'alu-7s1', 'alu-7s2'];
// numbers of the 运算器 tier: the value of a row's switches named MSB first, and a number written into output names
const val = (v, names) => names.reduce((s, n) => s * 2 + v[n], 0);
const outBits = (names, x) => Object.fromEntries(names.map((n, i) => [n, Math.floor(x / 2 ** (names.length - 1 - i)) % 2]));
const A4 = ['A3', 'A2', 'A1', 'A0'], B4 = ['B3', 'B2', 'B1', 'B0'];

// Independent specification of every level's function (not read from levels.js).
const SPEC = {
  'mos-1': [['A'], ['Y'], v => ({ Y: v.A })],
  'mos-2': [['A'], ['Y'], v => ({ Y: 1 - v.A })],
  'mos-3': [['A'], ['Y'], v => ({ Y: 1 - v.A })],
  'mos-4': [['A'], ['Y'], v => ({ Y: 1 - v.A })],
  'mos-5': [['A', 'B'], ['Y'], v => ({ Y: 1 - (v.A & v.B) })],
  'gate-1': [['A'], ['Y'], v => ({ Y: 1 - v.A })],
  'gate-2': [['A', 'B'], ['Y'], v => ({ Y: v.A & v.B })],
  'gate-3': [['A', 'B'], ['Y'], v => ({ Y: v.A | v.B })],
  'gate-4': [['A', 'B'], ['Y'], v => ({ Y: 1 - (v.A | v.B) })],
  'gate-5': [['A', 'B'], ['Y'], v => ({ Y: v.A ^ v.B })],
  'gate-6': [['A', 'B'], ['Y'], v => ({ Y: 1 - (v.A ^ v.B) })],
  'gate-7': [['A', 'B', 'S'], ['Y'], v => ({ Y: v.S ? v.B : v.A })],
  'gate-8': [['A', 'B', 'C'], ['Y'], v => ({ Y: (v.A + v.B + v.C) >= 2 ? 1 : 0 })],
  'add-1': [['A', 'B'], ['S', 'C'], v => ({ S: v.A ^ v.B, C: v.A & v.B })],
  'add-2': [['A', 'B', 'CIN'], ['S', 'COUT'], v => { const s = v.A + v.B + v.CIN; return { S: s & 1, COUT: s >> 1 }; }],
  'add-3': [['A1', 'A0', 'B1', 'B0'], ['S2', 'S1', 'S0'], v => {
    const s = 2 * v.A1 + v.A0 + 2 * v.B1 + v.B0;
    return { S2: (s >> 2) & 1, S1: (s >> 1) & 1, S0: s & 1 };
  }],
  'alu-1': [A4.concat(B4, ['CIN']), ['COUT', 'S3', 'S2', 'S1', 'S0'], v => outBits(['COUT', 'S3', 'S2', 'S1', 'S0'], val(v, A4) + val(v, B4) + v.CIN)],
  'alu-2': [A4.concat(B4), ['C', 'D3', 'D2', 'D1', 'D0'], v => {
    const a = val(v, A4), b = val(v, B4);
    return Object.assign({ C: a >= b ? 1 : 0 }, outBits(['D3', 'D2', 'D1', 'D0'], (a - b + 16) % 16));
  }],
  'alu-3': [A4.concat(B4), ['GT', 'EQ', 'LT'], v => { const a = val(v, A4), b = val(v, B4); return { GT: +(a > b), EQ: +(a === b), LT: +(a < b) }; }],
  'alu-4': [['A1', 'A0', 'B1', 'B0'], ['P3', 'P2', 'P1', 'P0'], v => outBits(['P3', 'P2', 'P1', 'P0'], val(v, ['A1', 'A0']) * val(v, ['B1', 'B0']))],
  'alu-5': [A4.concat(['B1', 'B0']), ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], v => outBits(['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], val(v, A4) * val(v, ['B1', 'B0']))],
  'alu-6': [['F1', 'F0', 'A', 'B', 'CIN'], ['Y', 'COUT'], v => {
    const op = v.F1 * 2 + v.F0;
    if (op === 0) return { Y: v.A & v.B, COUT: 0 };
    if (op === 1) return { Y: v.A | v.B, COUT: 0 };
    const s = v.A + (op === 3 ? 1 - v.B : v.B) + v.CIN;
    return { Y: s % 2, COUT: +(s >= 2) };
  }],
  'alu-7': [['F1', 'F0'].concat(A4, B4), ['C', 'Y3', 'Y2', 'Y1', 'Y0', 'Z'], v => {
    const op = v.F1 * 2 + v.F0, a = val(v, A4), b = val(v, B4);
    const [y, c] = op === 0 ? [a & b, 0] : op === 1 ? [a | b, 0] : op === 2 ? [(a + b) % 16, +(a + b > 15)] : [(a - b + 16) % 16, +(a >= b)];
    return Object.assign({ C: c }, outBits(['Y3', 'Y2', 'Y1', 'Y0'], y), { Z: +(y === 0) });
  }]
};

// Par each reference solution is designed to set (see docs/NOTES-levels.md).
const PAR = {
  'mos-1': { parts: 0, transistors: 0, staticRows: 0 },
  'mos-2': { parts: 1, transistors: 1, staticRows: 1 },
  'mos-3': { parts: 1, transistors: 1, staticRows: 1 },
  'mos-4': { parts: 2, transistors: 2, staticRows: 0 },
  'mos-5': { parts: 4, transistors: 4, staticRows: 0 },
  'gate-1': { parts: 1, cost: 1, delay: 1 },
  'gate-2': { parts: 2, cost: 2, delay: 2 },
  'gate-3': { parts: 3, cost: 3, delay: 2 },
  'gate-4': { parts: 3, cost: 4, delay: 3 }, // NOT, NOT, AND (no OR in this palette)
  'gate-5': { parts: 4, cost: 4, delay: 3 },
  'gate-6': { parts: 5, cost: 5, delay: 3 }, // NAND-NAND form; XOR + NOT is delay 4 -> 2 stars
  'gate-7': { parts: 4, cost: 4, delay: 3 },
  'gate-8': { parts: 5, cost: 6, delay: 4 },
  'add-1': { parts: 2, cost: 6, delay: 3 },
  'add-2': { parts: 3, cost: 13, delay: 8 },
  'add-3': { parts: 2, cost: 14, delay: 9 },
  // v1.4 (docs/DESIGN-v14-alu.md §2, §4; tools/design-v14/check.js and search.js)
  'alu-1': { parts: 4, cost: 36, delay: 24 },  // four FA in a chain (36 is optimal per bit)
  'alu-2': { parts: 5, cost: 40, delay: 13 },  // ADD4 + 4 NOT, VDD into CIN; bit 0 from gates + 3 FA: 36 / 20 → ★★
  'alu-3': { parts: 7, cost: 53, delay: 19 },  // SUB4, NOT C, OR tree, NOT, AND (13 is the minimum after SUB4)
  'alu-4': { parts: 6, cost: 17, delay: 8 },   // 4 AND, HA, XOR (proved minimal in its palette)
  'alu-5': { parts: 12, cost: 44, delay: 20 }, // 8 AND, HA, FA, FA, HA
  'alu-6': { parts: 5, cost: 25, delay: 12 },  // XOR, FA, MAJ, MUX, AND
  'alu-7': { parts: 7, cost: 110, delay: 49 }  // 4 ALU1, OR, OR, NOR
};

const UNTIL_WORDS = ['next', 'wired', 'toggled', 'ran', 'passed', 'netlist'];
const TARGET_WORDS = ['run', 'netlist', 'truth', 'hint', 'delete'];

// v1.2: SPICE.LEVELS holds the main path (the 16 levels of ORDER, SPEC and PAR) and the side levels (支线练习关,
// CONTRACT §13), each right after its home. The rules below apply to every level; what is said about the main
// path (its order, its designed pars, its unlock chain) is checked on M().
const L = () => SPICE.LEVELS;
const M = () => SPICE.MAIN_LEVELS;
const isSide = lv => lv.side != null || lv.parent != null;
const byId = id => SPICE.LEVELS.find(l => l.id === id);
const chars = s => Array.from(s).length;

function fixedIds(lv) {
  const ids = lv.inputs.map(n => 'IN:' + n).concat(lv.outputs.map(n => 'OUT:' + n));
  if (lv.rails) ids.push('VDD', 'GND');
  return ids;
}
function fixedType(id) {
  if (id.startsWith('IN:')) return 'IN';
  if (id.startsWith('OUT:')) return 'OUT';
  return id; // VDD, GND
}
// Map compId -> type for every component a level can show (fixed + locked + solution).
function knownComps(lv) {
  const m = {};
  fixedIds(lv).forEach(id => { m[id] = fixedType(id); });
  (lv.locked || []).forEach(c => { m[c.id] = c.type; });
  lv.solution.comps.forEach(c => { m[c.id] = c.type; });
  return m;
}
function libPins(type) {
  if (SPICE.LIB && SPICE.LIB[type]) return SPICE.LIB[type].pins.map(p => p.name);
  const fallback = { IN: ['P'], OUT: ['P'], VDD: ['P'], GND: ['P'], NMOS: ['D', 'G', 'S'], PMOS: ['D', 'G', 'S'], R: ['1', '2'],
    NAND: ['A', 'B', 'Y'], NOT: ['A', 'Y'], AND: ['A', 'B', 'Y'], OR: ['A', 'B', 'Y'], NOR: ['A', 'B', 'Y'], XOR: ['A', 'B', 'Y'],
    XNOR: ['A', 'B', 'Y'], MUX: ['A', 'B', 'S', 'Y'], MAJ: ['A', 'B', 'C', 'Y'], HA: ['A', 'B', 'S', 'C'], FA: ['A', 'B', 'CIN', 'S', 'COUT'] };
  return fallback[type] || [];
}
function splitPinKey(key) {
  const i = key.lastIndexOf('.');
  return i < 0 ? null : { comp: key.slice(0, i), pin: key.slice(i + 1) };
}
function pinKeyValid(lv, key, comps) {
  const p = splitPinKey(key);
  return !!p && comps[p.comp] !== undefined && libPins(comps[p.comp]).includes(p.pin);
}
function idRuleOk(mode, c) {
  if (mode === 'switch') {
    if (c.type === 'NMOS' || c.type === 'PMOS') return /^M[1-9]\d*$/.test(c.id);
    if (c.type === 'R') return /^R[1-9]\d*$/.test(c.id);
    return false;
  }
  return /^X[1-9]\d*$/.test(c.id);
}
// Structural checks shared by solutions and wrong circuits.
function checkCircuitShape(lv, circ, label) {
  assert.ok(circ && Array.isArray(circ.comps) && Array.isArray(circ.wires), label + ': circuit shape');
  const comps = {};
  fixedIds(lv).forEach(id => { comps[id] = fixedType(id); });
  (lv.locked || []).forEach(c => { comps[c.id] = c.type; });
  const reserved = new Set(Object.keys(comps));
  const ids = new Set();
  for (const c of circ.comps) {
    assert.ok(!ids.has(c.id), `${label}: duplicate comp id ${c.id}`);
    assert.ok(!reserved.has(c.id), `${label}: comp id ${c.id} collides with fixed/locked id`);
    ids.add(c.id);
    assert.ok(idRuleOk(lv.mode, c), `${label}: id ${c.id} (${c.type}) breaks the ${lv.mode}-mode prefix rule`);
    assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y), `${label}: ${c.id} has coordinates`);
    assert.ok(c.x >= 0 && c.x <= 1000 && c.y >= 0 && c.y <= 600, `${label}: ${c.id} inside the 1000x600 board`);
    comps[c.id] = c.type;
  }
  const wireIds = new Set();
  const pairs = new Set();
  for (const w of circ.wires) {
    assert.match(w.id, /^w[1-9]\d*$/, `${label}: wire id ${w.id}`);
    assert.ok(!wireIds.has(w.id), `${label}: duplicate wire id ${w.id}`);
    wireIds.add(w.id);
    const a = w.a.comp + '.' + w.a.pin, b = w.b.comp + '.' + w.b.pin;
    assert.ok(pinKeyValid(lv, a, comps), `${label}: wire ${w.id} end ${a} is not a real pin`);
    assert.ok(pinKeyValid(lv, b, comps), `${label}: wire ${w.id} end ${b} is not a real pin`);
    assert.notEqual(a, b, `${label}: wire ${w.id} joins a pin to itself`);
    const k = [a, b].sort().join('|');
    assert.ok(!pairs.has(k), `${label}: duplicate wire ${k}`);
    pairs.add(k);
  }
}

// ------------------------------------------------------------------ data-only tests

// Level data is split: src/levels/_lib.js, src/levels/<id>.js, the story text (text/story.zh-CN.json, which the
// build inlines as SPICE.STORY_TEXT), src/story.js, then the assembler src/levels.js.
const SRC_DIR = path.join(__dirname, '..', 'src');
const STORY_TEXT_FILE = path.join(__dirname, '..', 'text', 'story.zh-CN.json');
// (the fixture side levels of the preload come last in the browser build; here they must come before story.js)
const EXTRA = [].concat(...(SPICE._extraLevelDirs || []).map(d => fs.readdirSync(d).filter(f => /\.js$/.test(f) && f !== '_lib.js').sort().map(f => path.join(d, f))));
const LEVEL_DATA_FILES = ['levels/_lib.js'].concat(
  fs.readdirSync(path.join(SRC_DIR, 'levels')).filter(f => /\.js$/.test(f) && f !== '_lib.js').sort().map(f => 'levels/' + f),
  EXTRA, ['story.js', 'levels.js']);
// what build.js puts in front of story.js
// (the built-in text: text/story.zh-CN.json with the side levels' text/side-*.json merged in; under the fixture
// preload, tests/fixtures/side-preload.js, also the fixtures' text)
const BUILTIN_TEXT = () => SPICE.STORY_TEXT || require('../src/textpack.js').TextPack.loadBuiltin();
const storyTextScript = () => '(globalThis.SPICE = globalThis.SPICE || {}).STORY_TEXT = ' + JSON.stringify(BUILTIN_TEXT()) + ';';

test('level data loads on its own as plain scripts (no logic.js, no require, fresh global) without throwing', () => {
  const sandbox = {};
  vm.createContext(sandbox);
  let all = '';
  for (const f of LEVEL_DATA_FILES) {
    if (f === 'story.js') vm.runInContext(storyTextScript(), sandbox, { filename: 'text/story.zh-CN.json' });
    const src = fs.readFileSync(path.isAbsolute(f) ? f : path.join(SRC_DIR, f), 'utf8');
    all += src + '\n';
    vm.runInContext(src, sandbox, { filename: f });
  }
  assert.equal(sandbox.SPICE.MAIN_LEVELS.length, ORDER.length);
  assert.deepEqual(Array.from(sandbox.SPICE.MAIN_LEVELS, l => l.id), ORDER, 'assembler orders levels by tier, then num');
  assert.deepEqual(Array.from(sandbox.SPICE.LEVELS, l => l.id), L().map(l => l.id), 'the same levels as under Node, side levels included');
  assert.ok(!/\b(document|window)\b/.test(all.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '')), 'no DOM access');
});

test('story text lives only in text/story.zh-CN.json: level files and story.js carry no client/brief/dialogue/fact', () => {
  for (const f of LEVEL_DATA_FILES.filter(f => /^levels\/(?!_lib)/.test(f))) {
    const src = fs.readFileSync(path.join(SRC_DIR, f), 'utf8');
    for (const k of ['client', 'brief', 'dialogueBefore', 'dialogueAfter', 'fact']) {
      assert.ok(!new RegExp('^\\s*' + k + '\\s*:|[,{]\\s*' + k + '\\s*:', 'm').test(src), f + ' defines ' + k + ' (it belongs in text/story.zh-CN.json)');
    }
  }
  // story.js is an adapter: no dialogue lines of its own (comments aside, no { who: …, text: … })
  const adapter = fs.readFileSync(path.join(SRC_DIR, 'story.js'), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
  assert.ok(!/who\s*:\s*['"]/.test(adapter), 'story.js holds no dialogue lines');
  const file = JSON.parse(fs.readFileSync(STORY_TEXT_FILE, 'utf8'));
  assert.equal(file.format, 'spice-story-text');
  assert.equal(file.version, 1);
  assert.deepEqual(Object.keys(file.levels).filter(id => !/s\d+$/.test(id)), ORDER, 'the text file lists every main level, in play order');
  // the built-in text (the file plus text/side-*.json): every level, main and side, in play order
  const pack = BUILTIN_TEXT();
  assert.deepEqual(Object.keys(pack.levels), L().map(l => l.id), 'the built-in text lists every level, in play order');
  for (const lv of L()) assert.ok(SPICE.LEVEL_STORY[lv.id], lv.id + ' has a LEVEL_STORY entry');
  assert.deepEqual(Object.keys(SPICE.LEVEL_STORY).sort(), L().map(l => l.id).sort(), 'no LEVEL_STORY entry for an unknown level');
  // words that level files (tutorials, wrong examples, hints) quote from the story: each level's keep list
  for (const id of Object.keys(pack.levels)) {
    const e = pack.levels[id];
    if (!e.keep) continue;
    const all = [e.client, e.brief, e.fact].concat((e.before || []).map(l => l.text), (e.after || []).map(l => l.text)).join('\n');
    for (const w of e.keep) assert.ok(all.includes(w), id + ': keep word “' + w + '” is in its story text');
  }
});

test('tiers: mos / gate / adder / alu with modes and blurbs', () => {
  assert.deepEqual(SPICE.TIERS.map(t => t.id), ['mos', 'gate', 'adder', 'alu']);
  // v1.4 (DESIGN Q1): the display name of tier 4 is 运算器 (the full 「加/乘法器与运算器」 stays in the v1.3 teaser)
  const alu = SPICE.TIERS[3];
  assert.deepEqual([alu.name, alu.era, alu.mode], ['运算器', '1945 — 1975 年', 'gate']);
  for (const t of SPICE.TIERS) {
    assert.equal(t.mode, MODE_OF_TIER[t.id]);
    for (const f of ['name', 'era', 'blurb']) assert.ok(typeof t[f] === 'string' && t[f].length > 0, `${t.id}.${f}`);
  }
});

test('level ids are unique and in the documented order; tier/num/mode consistent', () => {
  const ids = M().map(l => l.id);
  assert.deepEqual(ids, ORDER);
  assert.equal(new Set(L().map(l => l.id)).size, L().length);
  assert.deepEqual(L().filter(lv => !isSide(lv)), M(), 'MAIN_LEVELS = the levels that are not side levels, in the same order');
  const counters = {};
  for (const lv of M()) {
    const tier = TIER_OF[lv.id.split('-')[0]];
    assert.equal(lv.tier, tier, lv.id + ' tier');
    counters[tier] = (counters[tier] || 0) + 1;
    assert.equal(lv.num, counters[tier], lv.id + ' num');
    assert.equal(lv.num, Number(lv.id.split('-')[1]), lv.id + ' num matches id');
    assert.equal(lv.mode, MODE_OF_TIER[tier], lv.id + ' mode');
    if (lv.mode === 'gate') assert.equal(lv.rails, GATE_RAILS.includes(lv.id), lv.id + ' gate levels have no rails (v1.4: but those of GATE_RAILS)');
  }
  assert.equal(byId('mos-1').rails, false);
  for (const id of ['mos-2', 'mos-3', 'mos-4', 'mos-5']) assert.equal(byId(id).rails, true, id + ' rails');
});

test('side levels (v1.2, CONTRACT §13): id, parent, side, num, tier, mode, unlocks, no dialogue, right after their home', () => {
  const want = [];
  for (const m of M()) {
    want.push(m.id);
    const sides = SPICE.sideLevelsOf(m.id);
    sides.forEach((s, i) => { if (i) assert.ok(s.side > sides[i - 1].side, s.id + ' follows ' + sides[i - 1].id); want.push(s.id); });
  }
  assert.deepEqual(L().map(l => l.id), want, 'every main level is followed by its side levels, in order');
  for (const lv of L().filter(isSide)) {
    const home = byId(lv.parent);
    assert.ok(home && !isSide(home), lv.id + ': parent is a main level');
    assert.ok(Number.isInteger(lv.side) && lv.side >= 1 && lv.side <= 9, lv.id + ': side is 1…9');
    assert.equal(lv.id, lv.parent + 's' + lv.side, lv.id + ': id = parent + s + side');
    assert.equal(lv.tier, home.tier, lv.id + ': the home\'s tier');
    assert.ok(Math.abs(lv.num - (home.num + lv.side / 10)) < 1e-9, lv.id + ': num = the home\'s num + side / 10');
    assert.ok(lv.mode === 'switch' || lv.mode === 'gate', lv.id + ' mode');
    if (lv.mode === 'gate') assert.equal(lv.rails, GATE_RAILS.includes(lv.id), lv.id + ' gate levels have no rails (v1.4: but those of GATE_RAILS)');
    assert.equal(lv.unlocks, null, lv.id + ' unlocks nothing');
    assert.deepEqual(lv.dialogueBefore, [], lv.id + ' has no dialogue before');
    assert.deepEqual(lv.dialogueAfter, [], lv.id + ' has no dialogue after');
    assert.ok(lv.inputs.length <= 4, lv.id + ': at most 4 inputs (16 rows)');
    assert.deepEqual(SPICE.sideLevelsOf(lv.id), [], 'a side level has no side levels');
  }
});

test('every level has the required fields with sensible types', () => {
  for (const lv of L()) {
    // (a side level's fact may be empty: its result card then has no 历史档案 block)
    for (const f of ['title', 'client', 'brief', 'goal', 'fact']) {
      assert.ok(typeof lv[f] === 'string' && (lv[f].trim().length > 0 || (f === 'fact' && isSide(lv))), `${lv.id}.${f}`);
    }
    assert.ok(Array.isArray(lv.inputs) && lv.inputs.length > 0 && new Set(lv.inputs).size === lv.inputs.length, lv.id + ' inputs');
    assert.ok(Array.isArray(lv.outputs) && lv.outputs.length > 0 && new Set(lv.outputs).size === lv.outputs.length, lv.id + ' outputs');
    assert.ok(Array.isArray(lv.palette), lv.id + ' palette');
    assert.equal(new Set(lv.palette).size, lv.palette.length, lv.id + ' palette has no duplicates');
    assert.ok(lv.maxParts === null || (Number.isInteger(lv.maxParts) && lv.maxParts > 0), lv.id + ' maxParts');
    assert.ok(Array.isArray(lv.locked) && Array.isArray(lv.lockedWires), lv.id + ' locked arrays');
    assert.ok(Array.isArray(lv.hints) && lv.hints.length === 3, lv.id + ' has exactly 3 hints');
    lv.hints.forEach((h, i) => assert.ok(typeof h === 'string' && h.trim().length > 0, `${lv.id} hint ${i}`));
    assert.ok(Array.isArray(lv.tutorial), lv.id + ' tutorial array');
    assert.ok(Array.isArray(lv.wrong) && lv.wrong.length >= 2, lv.id + ' has >= 2 wrong solutions');
    lv.wrong.forEach((w, i) => assert.ok(typeof w.why === 'string' && w.why.length > 0, `${lv.id} wrong ${i} why`));
    assert.ok(lv.unlocks === null || typeof lv.unlocks === 'string', lv.id + ' unlocks');
    assert.equal(byId('mos-5').maxParts, 8);
  }
});

test('hints climb idea → method → nudge and never hand over the answer (v1.1 playtest rule)', () => {
  // The player asked that the last hint be a nudge, not the optimal circuit. Each hint fits the phone
  // card (≤ 100 characters, checked at 390×844) and avoids screen-position words, which break when the
  // board is re-laid out.
  const position = /左边|右边|左侧|右侧|上面|下面|上方|下方|左上|右上|左下|右下/;
  for (const lv of L()) {
    lv.hints.forEach((h, i) => {
      assert.ok(!/答案/.test(h), `${lv.id} hint ${i + 1} must not give or announce the answer: “${h}”`);
      assert.ok([...h].length <= 100, `${lv.id} hint ${i + 1} is ${[...h].length} characters (≤ 100)`);
      assert.ok(!position.test(h), `${lv.id} hint ${i + 1} uses a screen-position word: “${h}”`);
    });
  }
});

test('layout overrides only name fixed comps and stay on the board', () => {
  for (const lv of L()) {
    if (!lv.layout) continue;
    const fixed = new Set(fixedIds(lv));
    for (const [id, p] of Object.entries(lv.layout)) {
      assert.ok(fixed.has(id), `${lv.id}: layout key ${id} is a fixed comp`);
      assert.ok(p.x >= 0 && p.x <= 1000 && p.y >= 0 && p.y <= 600, `${lv.id}: ${id} on board`);
    }
  }
});

test('tests cover all 2^n input rows exactly once, in binary order, and match the spec', () => {
  for (const lv of M()) assert.ok(SPEC[lv.id], lv.id + ' has a SPEC');
  for (const lv of L()) {
    // a side level has no independent spec here (its own test file may carry one): rows, order and 0/1 values only
    const [ins, outs, fn] = SPEC[lv.id] || [lv.inputs, lv.outputs, row => lv.tests[lv.inputs.reduce((acc, n) => acc * 2 + row[n], 0)].expected];
    assert.deepEqual(lv.inputs, ins, lv.id + ' input names');
    assert.deepEqual(lv.outputs, outs, lv.id + ' output names');
    assert.equal(lv.tests.length, 1 << ins.length, lv.id + ' row count');
    const seen = new Set();
    lv.tests.forEach((row, k) => {
      assert.deepEqual(Object.keys(row.inputs).sort(), [...ins].sort(), `${lv.id} row ${k} input keys`);
      assert.deepEqual(Object.keys(row.expected).sort(), [...outs].sort(), `${lv.id} row ${k} output keys`);
      const code = ins.reduce((acc, n) => acc * 2 + row.inputs[n], 0);
      assert.equal(code, k, `${lv.id} row ${k} is in binary order (first input = MSB)`);
      seen.add(code);
      const want = fn(Object.assign({}, row.inputs));
      for (const o of outs) {
        assert.ok(row.expected[o] === 0 || row.expected[o] === 1, `${lv.id} row ${k} ${o} is 0/1`);
        assert.equal(row.expected[o], want[o], `${lv.id} row ${k} expected ${o}`);
      }
    });
    assert.equal(seen.size, 1 << ins.length, lv.id + ' all rows distinct');
  }
});

test('reference and wrong circuits are well-formed (ids, pins, coordinates, wires)', () => {
  for (const lv of L()) {
    checkCircuitShape(lv, lv.solution, lv.id + ' solution');
    lv.wrong.forEach((w, i) => checkCircuitShape(lv, w.circuit, `${lv.id} wrong ${i}`));
  }
});

test('wrong circuits stay inside the palette and maxParts (so the UI can load them), except mos-1 #1', () => {
  for (const lv of L()) {
    lv.wrong.forEach((w, i) => {
      if (lv.id === 'mos-1' && i === 1) return; // palette is empty there: the only other mistake is an illegal part
      for (const c of w.circuit.comps) assert.ok(lv.palette.includes(c.type), `${lv.id} wrong ${i}: ${c.type} not in palette`);
      if (lv.maxParts) assert.ok(w.circuit.comps.length <= lv.maxParts, `${lv.id} wrong ${i}: maxParts`);
    });
  }
});

// v1.4 (docs/DESIGN-v14-alu.md §3, decision 2): on the 运算器 tier the switches of one number sit in a bank at the
// 40-unit pitch of the chip pins and lamps at 60 or more (a lamp is 42 tall); chips are tall, so a part is measured
// by its footprint (SPICE.partGeom: body and pins), 20 units clear of every other part, switch, lamp or rail, the
// gap the editor keeps. Every other level keeps 90 units between the centres of any two.
const typeOfPoint = (lv, id) => (id.startsWith('IN:') ? 'IN' : id.startsWith('OUT:') ? 'OUT' : id === 'VDD' || id === 'GND' ? id
  : (lv.solution.comps.concat(lv.locked || []).find(c => c.id === id) || {}).type);
function footprintGap(lv, a, b) {
  if (!SPICE.partGeom) return -Infinity;
  const r = p => { const g = SPICE.partGeom(typeOfPoint(lv, p[0])).rect; return [p[1] + g[0], p[2] + g[1], p[1] + g[2], p[2] + g[3]]; };
  const x = r(a), y = r(b);
  return Math.max(x[0] - y[2], y[0] - x[2], x[1] - y[3], y[1] - x[3]);
}
test('reference solutions: every comp type is in the palette; parts not crowded', () => {
  for (const lv of L()) {
    for (const c of lv.solution.comps) assert.ok(lv.palette.includes(c.type), `${lv.id}: ${c.type} not in palette`);
    if (lv.maxParts) assert.ok(lv.solution.comps.length <= lv.maxParts, lv.id + ' maxParts');
    const pts = lv.solution.comps.concat(lv.locked || []).map(c => [c.id, c.x, c.y]);
    for (const [id, p] of Object.entries(lv.layout || {})) pts.push([id, p.x, p.y]);
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const d = Math.hypot(pts[i][1] - pts[j][1], pts[i][2] - pts[j][2]);
        if (lv.tier !== 'alu') { assert.ok(d >= 90, `${lv.id}: ${pts[i][0]} and ${pts[j][0]} are only ${d.toFixed(0)} apart`); continue; }
        const ta = typeOfPoint(lv, pts[i][0]), tb = typeOfPoint(lv, pts[j][0]);
        if (ta === tb && (ta === 'IN' || ta === 'OUT')) {
          assert.ok(d >= (ta === 'IN' ? 40 : 60), `${lv.id}: ${pts[i][0]} and ${pts[j][0]} are only ${d.toFixed(0)} apart (a bank keeps the 40-unit pitch, lamps 60)`);
        } else {
          const g = footprintGap(lv, pts[i], pts[j]);
          assert.ok(d >= 90 || g >= 20, `${lv.id}: ${pts[i][0]} and ${pts[j][0]} are ${g} units apart (the editor keeps 20)`);
        }
      }
    }
  }
});

test('locked components and wires are well-formed and never use player id patterns', () => {
  for (const lv of L()) {
    const comps = {};
    fixedIds(lv).forEach(id => { comps[id] = fixedType(id); });
    for (const c of lv.locked) {
      assert.ok(!/^(M|R|X)[1-9]\d*$/.test(c.id), `${lv.id}: locked id ${c.id} must not look like a player id`);
      assert.ok(c.locked === true, `${lv.id}: ${c.id}.locked`);
      comps[c.id] = c.type;
    }
    for (const w of lv.lockedWires) {
      assert.ok(!/^w[1-9]\d*$/.test(w.id), `${lv.id}: locked wire id ${w.id} must not look like a player wire id`);
      assert.ok(pinKeyValid(lv, w.a.comp + '.' + w.a.pin, comps), `${lv.id}: locked wire ${w.id} a`);
      assert.ok(pinKeyValid(lv, w.b.comp + '.' + w.b.pin, comps), `${lv.id}: locked wire ${w.id} b`);
    }
  }
  assert.deepEqual(byId('mos-2').locked.map(c => [c.id, c.type, c.value]), [['R0', 'R', 10000]]);
  assert.deepEqual(byId('mos-3').locked.map(c => [c.id, c.type, c.value]), [['R0', 'R', 10000]]);
});

// Unlocked types a level withholds on purpose: type -> the one level right after its unlock that
// leaves it out (gate-4 has no OR so NOR must come from De Morgan, not from OR + NOT).
const HELD_BACK = { OR: 'gate-4' };
// Unlocked types no later main level offers: the part is the player's (its side levels practise it), and the
// transition to the next level lands it on an 「已入库」 badge (v1.4, docs/DESIGN-v14-alu.md Q14).
const NOT_OFFERED_AGAIN = { CMP4: 'alu-4' };
// v1.4: the 运算器 tier chooses each 零件栏 (docs/DESIGN-v14-alu.md §2, Q3): narrow on purpose where a wider one
// would build the level more cheaply than its idea (alu-3: a ripple comparator of gates; alu-4: NAND tricks; alu-7:
// ADD4 + XOR + MAJ + MUX), and without the chips a level does not need.
const G9 = ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ'];
const ALU_PALETTES = {
  'alu-1': G9.concat(['HA', 'FA']),
  'alu-2': G9.concat(['HA', 'FA', 'ADD4']),
  'alu-3': ['SUB4', 'NOT', 'AND', 'OR', 'NOR'],
  'alu-4': ['AND', 'OR', 'XOR', 'HA', 'FA'],
  'alu-5': G9.concat(['HA', 'FA', 'ADD4', 'MUL2']),
  'alu-6': G9.concat(['HA', 'FA']),
  'alu-7': ['ALU1', 'NOT', 'NAND', 'AND', 'OR', 'NOR']
};

test('unlock chain: a type appears in palettes only after the level that unlocks it', () => {
  // (the chain is the main path's: a side level unlocks nothing)
  const unlockAt = {};
  M().forEach((lv, i) => {
    if (!lv.unlocks) return;
    assert.ok(!(lv.unlocks in unlockAt), `${lv.unlocks} unlocked twice`);
    unlockAt[lv.unlocks] = i;
  });
  assert.equal(byId('mos-5').unlocks, 'NAND');
  // a side level may use what the player owns when its home is passed: whatever the main path has unlocked up to
  // and including the home (CONTRACT §13)
  for (const lv of L().filter(isSide)) {
    const at = M().indexOf(byId(lv.parent));
    for (const t of lv.palette) {
      assert.ok(t in unlockAt, `${lv.id}: palette type ${t} is never unlocked`);
      assert.ok(unlockAt[t] <= at, `${lv.id}: ${t} is used before ${M()[unlockAt[t]].id} unlocks it`);
    }
  }
  M().forEach((lv, i) => {
    for (const t of lv.palette) {
      assert.ok(t in unlockAt, `${lv.id}: palette type ${t} is never unlocked`);
      assert.ok(unlockAt[t] < i, `${lv.id}: ${t} is used before ${M()[unlockAt[t]].id} unlocks it`);
    }
    if (lv.unlocks && i + 1 < M().length) {
      const next = M()[i + 1];
      if (NOT_OFFERED_AGAIN[lv.unlocks] === next.id) {
        assert.ok(M().slice(i + 1).every(l => !l.palette.includes(lv.unlocks)), `${lv.unlocks} is offered by no main level after ${lv.id}`);
        assert.ok(SPICE.sideLevelsOf(lv.id).every(s => s.palette.includes(lv.unlocks)), `the side levels of ${lv.id} practise ${lv.unlocks}`);
      } else if (HELD_BACK[lv.unlocks] === next.id) {
        assert.ok(!next.palette.includes(lv.unlocks), `${next.id} withholds ${lv.unlocks} on purpose`);
        assert.ok(i + 2 < M().length && M()[i + 2].palette.includes(lv.unlocks), `${lv.unlocks} is back right after ${next.id}`);
      } else {
        assert.ok(next.palette.includes(lv.unlocks), `${lv.unlocks} (unlocked by ${lv.id}) is available in the next level`);
      }
    }
  });
  assert.deepEqual(byId('gate-4').palette, ['NAND', 'NOT', 'AND']);
  // gate-mode palettes only grow, up to the 运算器 tier, whose 零件栏 are chosen per level
  const gates = M().filter(l => l.mode === 'gate' && l.tier !== 'alu');
  for (let i = 1; i < gates.length; i++) {
    for (const t of gates[i - 1].palette) assert.ok(gates[i].palette.includes(t), `${gates[i].id} keeps ${t}`);
  }
  assert.deepEqual(Object.fromEntries(M().filter(l => l.tier === 'alu').map(l => [l.id, l.palette])), ALU_PALETTES);
  assert.deepEqual(M().filter(l => l.tier === 'alu').map(l => l.unlocks), ['ADD4', 'SUB4', 'CMP4', 'MUL2', null, 'ALU1', 'ALU4']);
});

test('tutorial targets and untils use only the contract vocabulary', () => {
  for (const lv of L()) {
    const comps = knownComps(lv);
    lv.tutorial.forEach((step, k) => {
      const where = `${lv.id} tutorial ${k}`;
      assert.ok(typeof step.text === 'string' && step.text.trim().length > 0, where + ' text');
      const t = step.target;
      if (t !== null) {
        assert.equal(typeof t, 'string', where + ' target type');
        let ok = TARGET_WORDS.includes(t);
        let m;
        if ((m = /^palette:(.+)$/.exec(t))) ok = lv.palette.includes(m[1]);
        else if ((m = /^input:(.+)$/.exec(t))) ok = lv.inputs.includes(m[1]);
        else if ((m = /^output:(.+)$/.exec(t))) ok = lv.outputs.includes(m[1]);
        else if ((m = /^pin:(.+)$/.exec(t))) ok = pinKeyValid(lv, m[1], comps);
        else if ((m = /^comp:(.+)$/.exec(t))) ok = m[1] in comps;
        assert.ok(ok, `${where}: bad target ${t}`);
      }
      const u = step.until;
      assert.equal(typeof u, 'string', where + ' until type');
      let ok = UNTIL_WORDS.includes(u);
      let m;
      if ((m = /^placed:(.+)$/.exec(u))) ok = lv.palette.includes(m[1]);
      else if ((m = /^wire:([^-]+)-([^-]+)$/.exec(u))) ok = pinKeyValid(lv, m[1], comps) && pinKeyValid(lv, m[2], comps);
      assert.ok(ok, `${where}: bad until ${u}`);
    });
  }
  for (const id of GUIDED_IDS) {
    assert.ok(byId(id).tutorial.length >= 5, id + ' has a detailed tutorial');
  }
  // the tutorial wires on the guided levels are exactly wires of the reference solution
  for (const id of GUIDED_IDS) {
    const lv = byId(id);
    const sol = new Set(lv.solution.wires.map(w => [w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin].sort().join('|')));
    for (const step of lv.tutorial) {
      const m = /^wire:([^-]+)-([^-]+)$/.exec(step.until);
      if (m) assert.ok(sol.has([m[1], m[2]].sort().join('|')), `${id}: tutorial wire ${step.until} is in the solution`);
    }
  }
});

test('dialogue and story lines: known speakers, short lines', () => {
  const who = new Set(Object.keys(SPICE.CHARACTERS));
  for (const k of ['delta', 'xiaofu', 'rewop', 'latot', 'narrator']) {
    assert.ok(who.has(k), 'character ' + k);
    const c = SPICE.CHARACTERS[k];
    assert.equal(typeof c.name, 'string');
    assert.ok(typeof c.title === 'string' && c.title.length > 0);
    assert.match(c.color, /^#[0-9a-f]{6}$/i);
  }
  const checkLines = (lines, where) => {
    assert.ok(Array.isArray(lines) && lines.length > 0, where + ' non-empty');
    lines.forEach((ln, i) => {
      assert.ok(who.has(ln.who), `${where}[${i}] unknown speaker ${ln.who}`);
      assert.ok(typeof ln.text === 'string' && ln.text.trim().length > 0, `${where}[${i}] text`);
      assert.ok(chars(ln.text) <= 60, `${where}[${i}] is ${chars(ln.text)} chars: ${ln.text}`);
    });
  };
  for (const lv of M()) {
    checkLines(lv.dialogueBefore, lv.id + ' before');
    checkLines(lv.dialogueAfter, lv.id + ' after');
  }
  for (const lv of L().filter(isSide)) assert.ok(!lv.dialogueBefore.length && !lv.dialogueAfter.length, lv.id + ': a side level plays no dialogue');
  const S = SPICE.STORY;
  assert.equal(S.title, 'SPICE');
  assert.equal(S.subtitle, undefined);
  checkLines(S.prologue, 'prologue');
  for (const t of ['mos', 'gate', 'adder']) {
    checkLines(S.tierIntro[t], 'tierIntro.' + t);
    checkLines(S.tierOutro[t], 'tierOutro.' + t);
  }
  checkLines(S.epilogue, 'epilogue');
  // the next tier's agreed name (docs/LEVELS.md tier list): 时序与存储器 (v1.4; v1.3 ended on 加/乘法器与运算器)
  assert.equal(S.epilogue[S.epilogue.length - 1].text, '未完待续 · 下一层级：时序与存储器');
  assert.ok(S.epilogue.some(l => l.who === 'rewop'), 'epilogue has a Rewop broadcast');
  assert.ok(S.epilogue.some(l => l.text.includes('CANCER')), 'epilogue teases CANCER');
  // v1.4 (DESIGN Q2): the v1.3 ending, without its 未完待续 line, closes the 半加器 tier: Rewop's broadcast to his
  // 老朋友 and the CANCER find play after add-3 as before, and a v1.3 save that saw them does not play them again
  const adder = S.tierOutro.adder.map(l => l.text);
  assert.ok(adder.some(t => /老朋友/.test(t)) && adder.some(t => /CANCER/.test(t)), 'the 半加器 closing scene holds the v1.3 ending');
  assert.ok(!adder.some(t => /未完待续/.test(t)), 'without its 未完待续 line');
});

// ------------------------------------------------------------------ tests that need logic.js

test('every palette / locked / unlock type exists in SPICE.LIB with the right mode', NEED_LOGIC, () => {
  for (const lv of L()) {
    for (const t of lv.palette) {
      assert.ok(SPICE.LIB[t], `${lv.id}: ${t} missing from SPICE.LIB`);
      assert.equal(SPICE.LIB[t].mode, lv.mode, `${lv.id}: ${t} mode`);
    }
    for (const c of lv.locked) assert.ok(SPICE.LIB[c.type], `${lv.id}: locked ${c.type} in LIB`);
    if (lv.unlocks) assert.ok(SPICE.LIB[lv.unlocks], `${lv.id}: unlocks ${lv.unlocks} in LIB`);
  }
});

test('every reference solution passes SPICE.runLevel with 3 stars and the designed par', NEED_LOGIC, () => {
  for (const lv of L()) {
    const r = SPICE.runLevel(lv, SPICE.cloneCircuit ? SPICE.cloneCircuit(lv.solution) : lv.solution);
    const fail = r.rows && r.firstFail >= 0 ? JSON.stringify(r.rows[r.firstFail].message) : '';
    assert.deepEqual(r.errors, [], lv.id + ' errors');
    assert.equal(r.passed, true, `${lv.id} reference fails: row ${r.firstFail} ${fail}`);
    assert.equal(r.rows.length, lv.tests.length, lv.id + ' rows');
    assert.equal(r.stars, 3, lv.id + ' stars');
    if (!isSide(lv)) assert.ok(PAR[lv.id], lv.id + ' has a designed par');
    for (const [k, v] of Object.entries(PAR[lv.id] || {})) {
      assert.equal(r.metrics[k], v, `${lv.id} metrics.${k}`);
      assert.equal(r.par[k], v, `${lv.id} par.${k}`);
    }
  }
});

test('every wrong solution fails SPICE.runLevel', NEED_LOGIC, () => {
  for (const lv of L()) {
    lv.wrong.forEach((w, i) => {
      const r = SPICE.runLevel(lv, w.circuit);
      assert.equal(r.passed, false, `${lv.id} wrong ${i} (${w.why}) passes`);
      assert.equal(r.stars, 0, `${lv.id} wrong ${i} stars`);
    });
  }
});

test('design intent: star thresholds reward the intended optimisations', NEED_LOGIC, () => {
  // mos-4: a resistor-pull-up inverter passes, but wastes current -> only 2 stars.
  const m4 = byId('mos-4');
  const resistorInv = { comps: [{ id: 'R1', type: 'R', x: 720, y: 170 }, { id: 'M1', type: 'NMOS', x: 520, y: 410 }],
    wires: [{ id: 'w1', a: { comp: 'VDD', pin: 'P' }, b: { comp: 'R1', pin: '1' } },
      { id: 'w2', a: { comp: 'R1', pin: '2' }, b: { comp: 'OUT:Y', pin: 'P' } },
      { id: 'w3', a: { comp: 'M1', pin: 'D' }, b: { comp: 'OUT:Y', pin: 'P' } },
      { id: 'w4', a: { comp: 'M1', pin: 'G' }, b: { comp: 'IN:A', pin: 'P' } },
      { id: 'w5', a: { comp: 'M1', pin: 'S' }, b: { comp: 'GND', pin: 'P' } }] };
  const r4 = SPICE.runLevel(m4, resistorInv);
  assert.equal(r4.passed, true, 'resistor inverter passes mos-4');
  assert.equal(r4.metrics.staticRows, 1);
  assert.equal(r4.stars, 2, 'resistor inverter gets 2 stars');

  // gate-5: the (A OR B) AND NAND(A,B) XOR passes, but costs 6 > par 4 -> 1 star.
  const g5 = byId('gate-5');
  const w = (id, a, ap, b, bp) => ({ id, a: { comp: a, pin: ap }, b: { comp: b, pin: bp } });
  const orAndXor = { comps: [{ id: 'X1', type: 'OR', x: 300, y: 200 }, { id: 'X2', type: 'NAND', x: 300, y: 400 }, { id: 'X3', type: 'AND', x: 600, y: 300 }],
    wires: [w('w1', 'IN:A', 'P', 'X1', 'A'), w('w2', 'IN:B', 'P', 'X1', 'B'), w('w3', 'IN:A', 'P', 'X2', 'A'), w('w4', 'IN:B', 'P', 'X2', 'B'),
      w('w5', 'X1', 'Y', 'X3', 'A'), w('w6', 'X2', 'Y', 'X3', 'B'), w('w7', 'X3', 'Y', 'OUT:Y', 'P')] };
  const r5 = SPICE.runLevel(g5, orAndXor);
  assert.equal(r5.passed, true, 'OR/NAND/AND xor passes gate-5');
  assert.equal(r5.stars, 1, 'OR/NAND/AND xor gets 1 star');
});

test('reference solutions survive the netlist round trip', NEED_LOGIC, () => {
  if (typeof SPICE.toNetlist !== 'function' || typeof SPICE.parseNetlist !== 'function') return;
  for (const lv of L()) {
    const nl = SPICE.toNetlist(lv, lv.solution);
    const back = SPICE.parseNetlist(lv, nl.body, lv.solution);
    assert.deepEqual(back.errors, [], `${lv.id}: netlist body re-parses without errors:\n${nl.body}`);
    const r = SPICE.runLevel(lv, back.circuit);
    assert.equal(r.passed, true, `${lv.id}: round-tripped circuit still passes`);
    assert.deepEqual(back.circuit.comps.map(c => c.id).sort(), lv.solution.comps.map(c => c.id).sort(), lv.id + ' same comps');
  }
});

// ------------------------------------------------------------------ regressions from the review round

test('guided tutorials build the whole reference before they send the player to 运行测试 (R2)', () => {
  const key = (a, b) => [a, b].sort().join('|');
  for (const id of GUIDED_IDS) {
    const lv = byId(id);
    const tutWires = new Set();
    const placed = [];
    for (const step of lv.tutorial) {
      const m = /^wire:([^-]+)-([^-]+)$/.exec(step.until);
      if (m) tutWires.add(key(m[1], m[2]));
      const p = /^placed:(.+)$/.exec(step.until);
      if (p) placed.push(p[1]);
    }
    const solWires = new Set(lv.solution.wires.map(w => key(w.a.comp + '.' + w.a.pin, w.b.comp + '.' + w.b.pin)));
    assert.deepEqual([...tutWires].sort(), [...solWires].sort(), id + ': tutorial wires = reference wires');
    assert.deepEqual(placed.sort(), lv.solution.comps.map(c => c.type).sort(), id + ': tutorial places every reference part');
    const last = lv.tutorial[lv.tutorial.length - 1];
    assert.equal(last.until, 'ran', id + ': ends on the run step');
  }
  // a step that highlights a pin and waits for a wire waits for a wire on that pin
  for (const lv of L()) {
    lv.tutorial.forEach((step, k) => {
      const m = /^wire:([^-]+)-([^-]+)$/.exec(step.until);
      const t = /^pin:(.+)$/.exec(step.target || '');
      if (m && t) assert.ok(t[1] === m[1] || t[1] === m[2], `${lv.id} tutorial ${k}: highlights ${t[1]} but waits for ${step.until}`);
    });
  }
  // mos-4's only step points at a part the text recommends, not at the resistor it warns about (REV-12)
  assert.notEqual(byId('mos-4').tutorial[0].target, 'palette:R');
});

test('player-facing wording: one term per concept (R12, REV-1, REV-5, REV-10, REV-14)', () => {
  const texts = [];
  const add = (where, s) => { if (typeof s === 'string') texts.push([where, s]); };
  for (const lv of L()) {
    for (const f of ['title', 'client', 'brief', 'goal', 'fact']) add(lv.id + '.' + f, lv[f]);
    lv.hints.forEach((h, i) => add(lv.id + ' hint ' + i, h));
    lv.tutorial.forEach((st, i) => add(lv.id + ' tutorial ' + i, st.text));
    lv.dialogueBefore.concat(lv.dialogueAfter).forEach((ln, i) => add(lv.id + ' dialogue ' + i, ln.text));
  }
  const S = SPICE.STORY;
  const story = [].concat(S.prologue, S.epilogue, ...Object.values(S.tierIntro), ...Object.values(S.tierOutro));
  story.forEach((ln, i) => add('story ' + i, ln.text));
  SPICE.TIERS.forEach(t => { add(t.id + '.name', t.name); add(t.id + '.era', t.era); add(t.id + '.blurb', t.blurb); });
  const banned = [
    [/调色板/, 'the part bar is 零件栏'],
    [/「运行」|^运行，/, 'the button is 「运行测试」'],
    [/元件/, 'parts are 零件'],
    [/(A、B|A 和 B) ?不同时/, '“A、B 不同时为 1” reads as “not both 1”; XOR is 不一样'],
    [/泡泡座(?!椅)/, '泡泡座椅'],
    [/诺伊特西夫/, 'the archive is Latot 档案'],
    [/\d0s\b/, 'Chinese decade notation (1960 年代)']
  ];
  for (const [where, s] of texts) {
    for (const [re, why] of banned) assert.ok(!re.test(s), `${where}: “${s}” — ${why}`);
  }
  for (const lv of L()) {
    assert.notEqual(lv.client, 'Δ', lv.id + ': Δ is the player, not the client');
    lv.tutorial.concat().forEach((st, i) => assert.ok(!/网络/.test(st.text), `${lv.id} tutorial ${i}: the manual calls nets 节点`));
  }
});

test('design intent: gate-4 and gate-6 each teach their own idea (REV-2)', NEED_LOGIC, () => {
  const w = (q, i) => ({ id: 'w' + (i + 1), a: { comp: q[0], pin: q[1] }, b: { comp: q[2], pin: q[3] } });
  // gate-6: XOR + NOT passes but is one gate slower than par -> 2 stars
  const g6 = byId('gate-6');
  const xorNot = { comps: [{ id: 'X1', type: 'XOR', x: 400, y: 300 }, { id: 'X2', type: 'NOT', x: 640, y: 300 }],
    wires: [['IN:A', 'P', 'X1', 'A'], ['IN:B', 'P', 'X1', 'B'], ['X1', 'Y', 'X2', 'A'], ['X2', 'Y', 'OUT:Y', 'P']].map(w) };
  const r6 = SPICE.runLevel(g6, xorNot);
  assert.equal(r6.passed, true, 'XOR + NOT passes gate-6');
  assert.equal(r6.metrics.delay, 4);
  assert.equal(r6.stars, 2, 'XOR + NOT gets 2 stars');
  // gate-6: NAND(NAND(A,B), OR(A,B)) is another 3-star answer (cost 5, delay 3)
  const nandOr = { comps: [{ id: 'X1', type: 'NAND', x: 300, y: 200 }, { id: 'X2', type: 'OR', x: 300, y: 400 }, { id: 'X3', type: 'NAND', x: 600, y: 300 }],
    wires: [['IN:A', 'P', 'X1', 'A'], ['IN:B', 'P', 'X1', 'B'], ['IN:A', 'P', 'X2', 'A'], ['IN:B', 'P', 'X2', 'B'],
      ['X1', 'Y', 'X3', 'A'], ['X2', 'Y', 'X3', 'B'], ['X3', 'Y', 'OUT:Y', 'P']].map(w) };
  assert.equal(SPICE.runLevel(g6, nandOr).stars, 3);
  // gate-4: OR is not in the palette, so OR + NOT is a structural error
  const g4 = byId('gate-4');
  const orNot = { comps: [{ id: 'X1', type: 'OR', x: 400, y: 300 }, { id: 'X2', type: 'NOT', x: 640, y: 300 }],
    wires: [['IN:A', 'P', 'X1', 'A'], ['IN:B', 'P', 'X1', 'B'], ['X1', 'Y', 'X2', 'A'], ['X2', 'Y', 'OUT:Y', 'P']].map(w) };
  const r4 = SPICE.runLevel(g4, orNot);
  assert.equal(r4.passed, false);
  assert.ok(r4.errors.length > 0, 'OR is refused in gate-4');
});

test('netlist sync on the real locked-resistor levels: a stray IO wire can always be undone (R1)', NEED_LOGIC, () => {
  if (typeof SPICE.parseNetlist !== 'function') return;
  const wire = (id, a, ap, b, bp) => ({ id, a: { comp: a, pin: ap }, b: { comp: b, pin: bp } });
  for (const id of ['mos-2', 'mos-3']) {
    const lv = byId(id);
    const body = SPICE.toNetlist(lv, lv.solution).body;
    // canvas = reference + one stray wire that merges Y (where the locked R0 hangs) with A
    const prev = SPICE.cloneCircuit(lv.solution);
    prev.wires.push(wire('w99', 'IN:A', 'P', 'OUT:Y', 'P'));
    const back = SPICE.parseNetlist(lv, body, prev);
    assert.deepEqual(back.errors, [], id + ': reference body parses');
    const r = SPICE.runLevel(lv, back.circuit);
    assert.equal(r.passed, true, id + ': typing the reference body over a broken canvas fixes it');
    assert.ok(!back.circuit.wires.some(w => w.a.comp === 'R0' || w.b.comp === 'R0'), id + ': no invented wires onto the locked R0');
    // text-only: add a V line that shorts A to Y, then delete it again
    const shorted = SPICE.parseNetlist(lv, body + '\nV1 A Y DC 0', lv.solution);
    assert.deepEqual(shorted.errors, [], id + ': V line parses');
    const undone = SPICE.parseNetlist(lv, body, shorted.circuit);
    assert.equal(SPICE.runLevel(lv, undone.circuit).passed, true, id + ': deleting the V line undoes it');
  }
});

// ------------------------------------------------------------------ r4-hints: hint and goal typography, board order
test('hints, goals and tutorial bubbles space every = evenly (r4-hints H-4, desktop F16)', () => {
  // A formula has a space on both sides (Y = 非 A, “B 通过” = B 且 S), a row condition on neither (A=1, 1+1=10);
  // one space on one side only (“B 通过”= B) is the slip the desktop playtest found.
  for (const lv of L()) {
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), lv.tutorial.map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) {
      const m = /\S=\s|\s=\S/.exec(s);
      assert.ok(!m, `${lv.id} ${where}: uneven spacing around = (“${m && m[0]}”): ${s}`);
    }
  }
});

test('goals are plain words, no code notation (r4-hints H-5, phone F13)', () => {
  // gate-7's goal opened with C's ternary 「Y = S ? B : A」; a goal uses full-width ：？ and words, never ASCII ? or :
  for (const lv of L()) assert.ok(!/[?:]/.test(lv.goal), `${lv.id} goal uses code notation (ASCII ? or :): ${lv.goal}`);
  assert.equal(byId('gate-7').goal, 'S=0 时 Y=A，S=1 时 Y=B。');
});

test('quotes in hints, goals and tutorial bubbles: 「」 for UI words and screen text, “” for in-world words (r4-hints H-7, phone F12)', () => {
  // UI words: names of buttons, tabs, panels and the glossary terms of the 说明 (CONTRACT §6). Text quoted from the
  // screen (the level's goal) takes 「」 too. “” stays for in-world phrases and logic words: “A 通过”, “至少两票赞成”, “且”.
  // The tutorial bubbles follow the same rule: mos-1's bubbles wrote “引脚”, “期望” and “实际” until r4-hints.
  // 悬空 is a word of the run messages and the 说明 (「输出 Y 悬空」), so it takes 「」 too (f6, final-f5 G14).
  const UI = ['零件', '零件栏', '引脚', '导线', '节点', '画布', '运行测试', '真值表', '网表', '提示', '目标', '任务', '电路',
    '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空'];
  for (const lv of L()) {
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), (lv.tutorial || []).map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) {
      for (const [, q] of s.matchAll(/“([^”]*)”/g)) {
        assert.ok(!UI.includes(q), `${lv.id} ${where}: the UI word “${q}” takes 「」: ${s}`);
        assert.ok(!(q.length >= 4 && lv.goal.includes(q)), `${lv.id} ${where}: text quoted from the goal takes 「」, not “${q}”: ${s}`);
      }
      for (const [, q] of s.matchAll(/「([^」]*)」/g)) {
        // v1.3 fix-content: a hint may point back to a level by its title, as the level list shows it (「照「N 管下拉」那一关」),
        // never forward: the named level is a main level played before this one (a side level sorts right after its home)
        const named = L().find(x => x.title === q);
        const back = named && !named.side && L().indexOf(named) < L().indexOf(lv);
        assert.ok(UI.includes(q) || lv.goal.includes(q) || back, `${lv.id} ${where}: 「${q}」 is neither a UI word, text from the goal nor an earlier level's title: ${s}`);
      }
    }
  }
});

test('switches on the board follow the 真值表 columns, or the level says how they are grouped (r4-hints H-6, desktop F13)', () => {
  // The truth table lists the inputs in lv.inputs order; the board stacks the switches by their layout y. Where the two
  // differ, the level tells the player: gate-7's tutorial says S is the select switch between A and B (that keeps the
  // select wires from crossing), add-3's goal says the switches are grouped by bit (the FA takes A1, B1, the HA A0, B0;
  // the table's order would cross their wires).
  const EXPLAINED = {
    'gate-7': lv => lv.tutorial.some(t => /^S 是选择开关，画布上排在 A 和 B 之间/.test(t.text)),
    'add-3': lv => /开关按位分组。/.test(lv.goal)
  };
  const differ = [];
  for (const lv of L()) {
    const board = lv.inputs.slice().sort((a, b) => lv.layout['IN:' + a].y - lv.layout['IN:' + b].y);
    if (board.join() !== lv.inputs.join()) differ.push(lv.id);
  }
  assert.deepEqual(differ, Object.keys(EXPLAINED), 'the levels whose switches are not in table order');
  for (const id of differ) assert.ok(EXPLAINED[id](byId(id)), id + ' tells the player how its switches are ordered');
  // the outputs follow their columns on every level
  for (const lv of L()) {
    const board = lv.outputs.slice().sort((a, b) => lv.layout['OUT:' + a].y - lv.layout['OUT:' + b].y);
    assert.deepEqual(board, lv.outputs, lv.id + ': lamps in table order');
  }
});

test('add-3: the goal keeps its example sum whole on every screen (r4-hints repair NP-4)', () => {
  // The verifier of r4-hints saw the canvas goal chip at 390×844 break the example as 「例：11 +」 / 「01 = 100」. The
  // example's spaces are no-break spaces (U+00A0), so no screen and no font can break inside 11 + 01 = 100 or 3 + 1 = 4;
  // the sum before it keeps plain spaces and may wrap between its terms. The = spacing check above counts U+00A0 as a space.
  const NB = '\u00A0', goal = byId('add-3').goal;
  assert.ok(goal.includes(['11', '+', '01', '=', '100'].join(NB) + '（' + ['3', '+', '1', '=', '4'].join(NB) + '）'),
    'add-3 goal: the example 11 + 01 = 100（3 + 1 = 4） is joined by no-break spaces: ' + JSON.stringify(goal));
  assert.ok(goal.startsWith('A1 A0 + B1 B0 = S2 S1 S0。例：'), 'the example follows the sum: ' + goal);
  // no-break spaces stay inside that example: nowhere else in a goal, hint or tutorial bubble
  for (const lv of L()) {
    const texts = [['goal', lv.id === 'add-3' ? lv.goal.replace(/例：[^（]*（[^）]*）/, '') : lv.goal]]
      .concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), lv.tutorial.map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) assert.ok(!s.includes(NB), lv.id + ' ' + where + ' has a no-break space outside add-3\'s example: ' + JSON.stringify(s));
  }
});

// f6-content (final-f5 G13, G14; both playthroughs): a hint, a tutorial bubble or a goal names the pin or the part
// (栅极 G, 输入引脚 A, 地 GND), never where it is on the screen: the panels are laid out differently on a phone, and
// the board can be panned, zoomed and re-laid out. The tutorial's ring shows which pin is meant.
// The add-1 bubbles are as long as the old ones on purpose: a longer one covered the toolbar (tests/e2e-overlays.js).
test('f6: hints, tutorial bubbles and goals have no screen-position words', () => {
  const position = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
  let n = 0;
  for (const lv of L()) {
    const texts = [['goal', lv.goal]].concat(lv.hints.map((h, i) => ['hint ' + (i + 1), h]), (lv.tutorial || []).map((t, i) => ['tutorial ' + (i + 1), t.text]));
    for (const [where, s] of texts) { n++; assert.ok(!position.test(s), `${lv.id} ${where} uses a screen-position word (${(position.exec(s) || [])[0]}): ${s}`); }
  }
  assert.ok(n > 16 * 4, 'every level was read');
  // the steps that named a place now name the pin or the part, and still point at the same pin
  const step = (id, target) => byId(id).tutorial.find(t => t.target === target).text;
  assert.match(step('mos-1', 'pin:IN:A.P'), /^开关 A 上的小圆点叫「引脚」。/);
  assert.match(step('mos-2', 'pin:M1.G'), /栅极 G 是开关把手/);
  assert.match(step('mos-2', 'pin:M1.D'), /^把漏极 D 连到灯 Y。/);
  assert.match(step('mos-2', 'pin:M1.S'), /^把源极 S 连到地 GND。/);
  assert.match(step('mos-3', 'pin:M1.S'), /标着 S 的引脚，这是源极。把它连到电源 VDD。/);
  assert.match(step('gate-1', 'pin:X1.A'), /^把开关 A 连到与非门上圈出的输入引脚 A。$/);
  assert.match(step('gate-1', 'pin:X1.B'), /另一个输入引脚空着，按 0 算；.*把开关 A 也连到这个引脚（B）。$/);
  assert.match(step('add-1', 'pin:X1.A'), /^把开关 A 连到 XOR 圈出的输入引脚。$/);
  assert.match(step('add-1', 'pin:X1.B'), /^把开关 B 连到 XOR 另一个输入引脚。$/);
  assert.match(step('add-1', 'pin:X2.A'), /接到 AND 圈出的输入引脚。$/);
  assert.match(step('add-1', 'pin:X2.B'), /接到 AND 另一个输入引脚。$/);
  // quotes (G14): the two “” that were not logic words are gone
  assert.match(step('mos-1', 'output:Y'), /这叫「悬空」，记作 Z。$/);
  assert.match(byId('mos-3').hints[0], /小圆圈，意思就是反过来。$/);
  assert.ok(!/[“”]/.test(byId('mos-3').hints[0]) && !byId('mos-1').tutorial.some(t => /[“”]/.test(t.text)));
});
