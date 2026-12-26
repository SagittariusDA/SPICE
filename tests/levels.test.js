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

// v1.5: tier 5 (时序与存储器, seq-1 … seq-7). Its story slots are in the text from the start; its level files come
// with the sequential engine. The checks below hold in both states: no seq level file yet (HAVE_SEQ false), or all
// seven (a tier that is half there is an error).
const SEQ_ORDER = ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7'];
const HAVE_SEQ = SPICE.LEVELS.some(l => l.tier === 'seq');
const ORDER = ['mos-1', 'mos-2', 'mos-3', 'mos-4', 'mos-5',
  'gate-1', 'gate-2', 'gate-3', 'gate-4', 'gate-5', 'gate-6', 'gate-7', 'gate-8',
  'add-1', 'add-2', 'add-3',
  'alu-1', 'alu-2', 'alu-3', 'alu-4', 'alu-5', 'alu-6', 'alu-7'].concat(HAVE_SEQ ? SEQ_ORDER : [],
  ['can-1', 'can-2', 'can-3', 'can-4', 'can-5', 'can-6'], ['spi-1', 'spi-2', 'spi-3', 'spi-4', 'spi-5']);
const ALL_ORDER = ORDER.concat(...[['cpu', 7], ['vhdl', 4], ['fpga', 4], ['mc', 4], ['mod', 5]]
  .map(([prefix, count]) => Array.from({ length: count }, (_, i) => prefix + '-' + (i + 1))));
const TIER_OF = { mos: 'mos', gate: 'gate', add: 'adder', alu: 'alu', seq: 'seq', can: 'can', spi: 'spi' };
const MODE_OF_TIER = { mos: 'switch', gate: 'gate', adder: 'gate', alu: 'gate', seq: 'gate', can: 'analog', spi: 'analog', cpu: 'gate', vhdl: 'stage', fpga: 'stage', mc: 'stage', mod: 'stage' };
// v1.6: a level in volts (mode 'analog', docs/CONTRACT.md §4c, §6): its tests are the lines of the 打印纸, not rows of 0 and 1
const isAnalog = lv => lv.mode === 'analog';
// the tiers whose 零件栏 are chosen per level and whose boards hold big chips (the footprint rule, not the 90-unit one)
const CHIP_TIERS = ['alu', 'seq'];
// v1.4: the guided tutorial levels (CONTRACT §6): the tutorial places every part of the reference and asks for every wire
const GUIDED_IDS = ['mos-1', 'mos-2', 'gate-1', 'add-1', 'alu-1', 'seq-1', 'can-1'];
// v1.4 (docs/DESIGN-v14-alu.md §3, E5): gate-mode levels with the power rails (VDD = 常量 1, GND = 常量 0 on the board)
const GATE_RAILS = ['alu-2', 'alu-2s1', 'alu-3s2', 'alu-6s2', 'alu-7s1', 'alu-7s2', 'seq-5', 'seq-7s1', 'seq-7s2'];   // (v1.5: seq-5 takes a constant 1 from VDD)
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

// v1.6: the same for the levels in volts (docs/DESIGN-v16-analog.md §2, not read from the level files): the lines of the
// sheet (from, to, step of the sweep) and the band OUT has to stay in at x; null: that line is not checked.
// v1.7 (§3): the lines run in time ('time'); a fourth word is the band of the period, measured below the lines.
const mA = 1e-3, us = 1e-6;
const charge = (t, half) => 5 * (1 - 2 ** (-t / half));     // what a capacitor has at t when it is half full after `half`
const ANALOG_SPEC = {
  'can-1': [['BAT'], ['OUT'], 'BAT', [0, 9, 0.5], x => [x / 3 - (0.05 + x / 90), x / 3 + (0.05 + x / 90)]],   // a third, ± 50 mV ± 1.1 % of the battery
  'can-2': [['BAT'], ['OUT'], 'LOAD', [0, 1.2 * mA, 0.1 * mA], () => [2.6, 3.4]],
  'can-3': [['GRID', 'BAT'], ['OUT'], 'GRID', [0, 9, 0.5], x => [Math.max(x, 6) - 0.9, Math.max(x, 6) - 0.5]],
  'can-4': [['BAT'], ['OUT'], 'BAT', [6, 9, 0.25], () => [4.95, 5.25]],
  'can-5': [['BAT'], ['OUT'], 'LOAD', [5 * mA, 50 * mA, 2.5 * mA], () => [4.2, 4.7]],
  'can-6': [['IN'], ['OUT'], 'IN', [0, 5, 0.25], x => (x <= 2.25 ? [4, 5.05] : x >= 2.75 ? [-0.05, 1] : null)],
  'spi-1': [['IN'], ['OUT'], 'time', [0, 40 * us, 2 * us], t => t ? [charge(t, 12 * us), charge(t, 8.5 * us)] : [-0.05, 0.05]],
  'spi-2': [['AC'], ['OUT'], 'time', [0, 40 * us, us], t => t >= 3 * us ? [7, 8.5] : null],
  'spi-3': [[], ['OUT'], 'time', [0, 2 * us, 0.05 * us], () => null, [0.45e-6, 0.55e-6]],
  'spi-4': [[], ['RST'], 'time', [0, 400 * us, 10 * us], t => t && t <= 60 * us ? [4.5, 5.05] : t >= 250 * us ? [-0.05, 0.5] : null],
  'spi-5': [[], ['CLK'], 'time', [0, 50 * us, 1.25 * us], () => null, [11e-6, 13e-6]]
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
  'alu-7': { parts: 7, cost: 110, delay: 49 }, // 4 ALU1, OR, OR, NOR
  // v1.5 (docs/DESIGN-v15-seq.md §0, §4; tools/design-v15/check.js): delay is the sequential delay of §3.5
  'seq-1': { parts: 2, cost: 8, delay: 6 },    // two NOR, cross-coupled
  'seq-2': { parts: 4, cost: 9, delay: 6 },    // SR, two AND, NOT: S = D 且 E, R = 非D 且 E
  'seq-3': { parts: 3, cost: 9, delay: 9 },    // two DLATCH and a NOT on the master
  'seq-4': { parts: 8, cost: 48, delay: 9 },   // four DFF, four MUX
  'seq-5': { parts: 9, cost: 76, delay: 18 },  // REG4, NOT, HA, HA, XOR, MUX per bit; ADD4 (97) → ★, a third HA (77) → ★★
  'seq-6': { parts: 9, cost: 111, delay: 9 },  // two REG4, write decode, MUX per bit
  'seq-7': { parts: 10, cost: 178, delay: 31 } // ALU4, MUX per bit, REG4, OR on its LD, zero detector of OR, OR, NOR
};
// v1.6 (docs/DESIGN-v16-analog.md §2, §8): the par of a level in volts is written in its file, { parts, power in W }: a value
// list has steps, so the par stands a little above what the reference takes. watts: the reference's average power.
const ANALOG_PAR = {
  'can-1': { parts: 2, power: 1e-3, watts: 925e-6 },      // 20k over 10k
  'can-2': { parts: 2, power: 125e-3, watts: 82.0e-3 },   // 680 over 330 (470 over 220: 121 mW)
  'can-3': { parts: 2, power: 40e-3, watts: 39.2e-3 },    // two D: what the load takes
  'can-4': { parts: 2, power: 130e-3, watts: 125e-3 },    // 150 and DZ
  'can-5': { parts: 3, power: 265e-3, watts: 253e-3 },    // 4.7k, DZ, NPN
  'can-6': { parts: 2, power: 170e-6, watts: 101e-6 },     // PMOS 25u, NMOS 10u
  'spi-1': { parts: 2, power: 200e-6, watts: 191e-6 },
  'spi-2': { parts: 2, power: 160e-3, watts: 122e-3 },
  'spi-3': { parts: 5, power: 6.5e-3, watts: 6.09e-3 },
  'spi-4': { parts: 3, power: 650e-6, watts: 610e-6 },
  'spi-5': { parts: 4, power: 1.1e-3, watts: 913e-6 }
};
// what each mistake of a level in volts is told (docs/DESIGN-v16-analog.md §2), in the order of its level file
const BURNT_D1 = 'D1 里的电流超过了 10 A，相当于短路，因为这条路上没有电阻限制电流';
const stalled = (pin, v) => '输出 ' + pin + ' 一直停在 ' + v + ' V 不动，没有持续翻转下去';
const ANALOG_WRONG = {
  'can-1': ['9', '6', '4.5', '2.57', '0'].map(v => 'BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 ' + v + ' V'),
  'can-2': [['1.2', '−0.6'], ['1.2', '2.49'], ['0', '9'], ['0', '6.06']].map(([i, v]) => '负载电流 = ' + i + ' mA 时 OUT 应在 2.6–3.4 V，实际 ' + v + ' V'),
  'can-3': ['GRID 和 BAT 直接连在了一起，两个电源互相顶着，发生短路了', 'GRID = 0 V 时 OUT 应在 5.1–5.5 V，实际 2.58 V', BURNT_D1, 'GRID = 0 V 时 OUT 应在 5.1–5.5 V，实际 0 V', BURNT_D1],
  'can-4': [BURNT_D1].concat(['0.75', '4.08', '3.4', '0.94'].map(v => 'BAT = 6 V 时 OUT 应在 4.95–5.25 V，实际 ' + v + ' V')),
  'can-5': [['5', '5.15'], ['5', '8.3'], ['42.5', '−0.75'], ['50', '3.29'], ['42.5', '−0.73']].map(([i, v]) => '负载电流 = ' + i + ' mA 时 OUT 应在 4.2–4.7 V，实际 ' + v + ' V'),
  'can-6': ['IN = 2.25 V 时 OUT 应高于 4 V，实际 0.77 V', 'IN = 2.25 V 时 OUT 应高于 4 V，实际 0.26 V', 'IN = 2.75 V 时 OUT 应低于 1 V，实际 4.57 V', 'IN = 2.25 V 时 OUT 应高于 4 V，实际 2.06 V'],
  'spi-1': ['5', '1.17', '4.38', '0.9'].map((v, i) => i === 1 ? '通电后 40 µs 时 OUT 应在 4.5–4.81 V，实际 ' + v + ' V' : '通电后 2 µs 时 OUT 应在 0.55–0.75 V，实际 ' + v + ' V'),
  'spi-2': [[5, '0'], [8, '−8.24'], [10, '3.99'], [5, '0'], [40, '−1.97']].map(([t, v]) => '通电后 ' + t + ' µs 时 OUT 应在 7–8.5 V，实际 ' + v + ' V'),
  'spi-3': [2.5, 0, 0].map(v => stalled('OUT', v)).concat(['0.29', '0.69'].map(v => 'OUT 的周期应在 0.45–0.55 µs，实际 ' + v + ' µs')),
  'spi-4': [[60, '2.74'], [10, '0'], [20, '0'], [250, '4.5'], [10, '0']].map(([t, v]) => '通电后 ' + t + ' µs 时 RST 应' + (t === 250 ? '低于 0.5' : '高于 4.5') + ' V，实际 ' + v + ' V'),
  'spi-5': [2.5, 0, 2.5].map(v => stalled('CLK', v)).concat(['8.49', '16.55'].map(v => 'CLK 的周期应在 11–13 µs，实际 ' + v + ' µs'))
};

const UNTIL_WORDS = ['next', 'wired', 'toggled', 'ran', 'passed', 'netlist'];
const TARGET_WORDS = ['run', 'netlist', 'truth', 'hint', 'delete'];
// v1.6: only on a level in volts: the scan bar, and that it was moved (with `value:R1`: that part's value was changed)
const ANALOG_WORDS = { target: ['scan'], until: ['scanned'] };

// v1.2: SPICE.LEVELS holds the main path (the 16 levels of ORDER, SPEC and PAR) and the side levels (支线练习关,
// CONTRACT §13), each right after its home. The rules below apply to every level; what is said about the main
// path (its order, its designed pars, its unlock chain) is checked on M().
// v1.8: the boards with bus wires and the stages (tier 8 on) have shapes of their own: tests/cpu.test.js and the tests of the later tiers
const plain = l => !l.bus && l.mode !== 'stage';
const L = () => SPICE.LEVELS.filter(plain);
const M = () => SPICE.MAIN_LEVELS.filter(plain);
const isSide = lv => lv.side != null || lv.parent != null;
const byId = id => SPICE.LEVELS.find(l => l.id === id);
// other circuits that solve the levels in volts, with the stars each earns
const ANALOG_EXTRAS = () => Object.assign({}, require('./fixtures/v16-can.js')(SPICE), require('./fixtures/v17-spi.js')(SPICE));
const chars = s => Array.from(s).length;
// the story slots the built-in text leaves empty (v1.5, 待补): the paths TextPack.validate lists as todo
let todoPaths = null;
const TODO_PATHS = () => todoPaths || (todoPaths = new Set(require('../src/textpack.js').TextPack.validate(
  SPICE.STORY_TEXT || require('../src/textpack.js').TextPack.loadBuiltin()).todo.map(t => t.path)));

function fixedIds(lv) {
  const ids = lv.inputs.map(n => 'IN:' + n).concat(lv.outputs.map(n => 'OUT:' + n));
  if (lv.rails) ids.push(...(lv.rails === 'gnd' ? ['GND'] : ['VDD', 'GND']));   // (v1.6: a board with batteries has GND only)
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
// v1.6: the letter of a SPICE card names the part of a level in volts (CONTRACT §4c)
const ANALOG_LETTER = { R: 'R', C: 'C', D: 'D', DZ: 'D', NPN: 'Q', NMOS: 'M', PMOS: 'M', INV: 'X' };
function idRuleOk(mode, c) {
  if (mode === 'analog') return new RegExp('^' + ANALOG_LETTER[c.type] + '[1-9]\\d*$').test(c.id);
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
    // v1.6: on a level in volts a part has a value of the level's list, or none at all (a diode)
    if (isAnalog(lv)) assert.ok(lv.values[c.type] ? lv.values[c.type].includes(c.value) : !('value' in c), `${label}: ${c.id} (${c.type}) has the value ${c.value}, which the value strip cannot set`);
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
  assert.equal(sandbox.SPICE.MAIN_LEVELS.length, ALL_ORDER.length);
  assert.deepEqual(Array.from(sandbox.SPICE.MAIN_LEVELS, l => l.id), ALL_ORDER, 'assembler orders levels by tier, then num');
  assert.deepEqual(Array.from(sandbox.SPICE.LEVELS, l => l.id), SPICE.LEVELS.map(l => l.id), 'the same levels as under Node, side levels included');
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
  // (v1.5: the text holds the story slots of seq-1 … seq-7 whether their level files are there yet or not)
  const reserved = id => !HAVE_SEQ && SEQ_ORDER.includes(id);
  assert.deepEqual(Object.keys(file.levels).filter(id => !/s\d+$/.test(id)), ALL_ORDER.concat(HAVE_SEQ ? [] : SEQ_ORDER), 'the text file lists every main level, in play order');
  // the built-in text (the file plus text/side-*.json): every level, main and side, in play order
  const pack = BUILTIN_TEXT();
  assert.deepEqual(Object.keys(pack.levels).filter(id => !reserved(id)), SPICE.LEVELS.map(l => l.id), 'the built-in text lists every level, in play order');
  for (const lv of SPICE.LEVELS) assert.ok(SPICE.LEVEL_STORY[lv.id], lv.id + ' has a LEVEL_STORY entry');
  assert.deepEqual(Object.keys(SPICE.LEVEL_STORY).filter(id => !reserved(id)).sort(), SPICE.LEVELS.map(l => l.id).sort(), 'no LEVEL_STORY entry for an unknown level');
  if (!HAVE_SEQ) for (const id of SEQ_ORDER) assert.deepEqual([pack.levels[id].client, pack.levels[id].brief, pack.levels[id].before, pack.levels[id].after], ['', '', [], []], id + ': a level with no level file yet holds empty story slots only');
  // words that level files (tutorials, wrong examples, hints) quote from the story: each level's keep list
  for (const id of Object.keys(pack.levels)) {
    const e = pack.levels[id];
    if (!e.keep) continue;
    const all = [e.client, e.brief, e.fact].concat((e.before || []).map(l => l.text), (e.after || []).map(l => l.text)).join('\n');
    for (const w of e.keep) assert.ok(all.includes(w), id + ': keep word “' + w + '” is in its story text');
  }
});

test('tiers: all twelve in play order with modes and blurbs', () => {
  assert.deepEqual(SPICE.TIERS.map(t => t.id), ['mos', 'gate', 'adder', 'alu', 'seq', 'can', 'spi', 'cpu', 'vhdl', 'fpga', 'mc', 'mod']);
  const spi = SPICE.TIERS[6];
  assert.deepEqual([spi.name, spi.era, spi.mode], ['SPICE', '1973 年', 'analog']);
  // v1.6 (docs/DESIGN-v16-analog.md §1, §10): tier 6 is called what the program was called
  const can = SPICE.TIERS[5];
  assert.deepEqual([can.name, can.era, can.mode], ['CANCER', '1969 — 1971 年', 'analog']);
  // v1.5 (DESIGN-v15 Q1): tier 5 keeps the name the v1.4 ending promised
  const seq = SPICE.TIERS[4];
  assert.deepEqual([seq.name, seq.era, seq.mode], ['时序与存储器', '1940 — 1970 年代', 'gate']);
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
    if (isAnalog(lv)) assert.equal(lv.rails, ['can-6', 'spi-3', 'spi-4', 'spi-5'].includes(lv.id) ? true : 'gnd', lv.id + ' rails: a battery level has GND only, the inverter has the 5 V rail too');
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
    if (isAnalog(home)) assert.equal(lv.mode, 'analog', lv.id + ' mode');
    else assert.ok(lv.mode === 'switch' || lv.mode === 'gate', lv.id + ' mode');
    if (lv.mode === 'gate') assert.equal(lv.rails, GATE_RAILS.includes(lv.id), lv.id + ' gate levels have no rails (v1.4: but those of GATE_RAILS)');
    assert.equal(lv.unlocks, null, lv.id + ' unlocks nothing');
    assert.deepEqual(lv.dialogueBefore, [], lv.id + ' has no dialogue before');
    assert.deepEqual(lv.dialogueAfter, [], lv.id + ' has no dialogue after');
    if (!lv.sequence && !isAnalog(lv)) assert.ok(lv.inputs.length <= 4, lv.id + ': at most 4 inputs (16 truth-table rows)');
    else assert.ok(lv.tests.length > 0 && lv.tests.length <= 44, lv.id + ': bounded trace or sweep');
    assert.deepEqual(SPICE.sideLevelsOf(lv.id), [], 'a side level has no side levels');
  }
});

test('every level has the required fields with sensible types', () => {
  for (const lv of L()) {
    // (a side level's fact may be empty: its result card then has no 历史档案 block)
    // (v1.5: a main level's client and brief are story slots and may still be empty, 待补: the game then shows no
    // client line and the goal in the brief's place, so the goal must be there)
    for (const f of ['title', 'client', 'brief', 'goal', 'fact']) {
      const slot = !isSide(lv) && (f === 'client' || f === 'brief') && TODO_PATHS().has('levels.' + lv.id + '.' + f);
      assert.ok(typeof lv[f] === 'string' && (lv[f].trim().length > 0 || (f === 'fact' && isSide(lv)) || slot), `${lv.id}.${f}`);
    }
    // (v1.7: a level that runs from the 5 V rail alone has no input: a reset pulse, a ring, a clock)
    assert.ok(Array.isArray(lv.inputs) && (lv.inputs.length > 0 || (isAnalog(lv) && lv.rails === true)) && new Set(lv.inputs).size === lv.inputs.length, lv.id + ' inputs');
    assert.ok(Array.isArray(lv.outputs) && lv.outputs.length > 0 && new Set(lv.outputs).size === lv.outputs.length, lv.id + ' outputs');
    assert.ok(Array.isArray(lv.palette), lv.id + ' palette');
    assert.equal(new Set(lv.palette).size, lv.palette.length, lv.id + ' palette has no duplicates');
    assert.ok(lv.maxParts === null || (Number.isInteger(lv.maxParts) && lv.maxParts > 0), lv.id + ' maxParts');
    assert.ok(Array.isArray(lv.locked) && Array.isArray(lv.lockedWires), lv.id + ' locked arrays');
    assert.ok(Array.isArray(lv.hints) && (isSide(lv) ? lv.hints.length === 3 : [4, 6].includes(lv.hints.length)),
      lv.id + ' has three clues on a side level or a final answer on the main path');
    lv.hints.forEach((h, i) => assert.ok(typeof h === 'string' && h.trim().length > 0, `${lv.id} hint ${i}`));
    assert.ok(Array.isArray(lv.tutorial), lv.id + ' tutorial array');
    assert.ok(Array.isArray(lv.wrong) && lv.wrong.length >= 2, lv.id + ' has >= 2 wrong solutions');
    lv.wrong.forEach((w, i) => assert.ok(typeof w.why === 'string' && w.why.length > 0, `${lv.id} wrong ${i} why`));
    assert.ok(lv.unlocks === null || typeof lv.unlocks === 'string', lv.id + ' unlocks');
    assert.equal(byId('mos-5').maxParts, 8);
  }
});

test('clues are short and the full reference is reserved for the last step', () => {
  // Hints survive changes in layout and route. A player can reach a side level from level select.
  const position = /左边|右边|左侧|右侧|上面|下面|上方|下方|左上|右上|左下|右下/;
  for (const lv of L()) {
    lv.hints.forEach((h, i) => {
      assert.ok(!/答案/.test(h), `${lv.id} hint ${i + 1} must not give or announce the answer: “${h}”`);
      assert.ok([...h].length <= 100, `${lv.id} hint ${i + 1} is ${[...h].length} characters (≤ 100)`);
      assert.ok(!/上一关|前一关|上个关卡|第[一二三四五六七八九十0-9]+关/.test(h), `${lv.id} hint ${i + 1} should name the level it refers to`);
      assert.ok(!/元件|网络/.test(h), `${lv.id} hint ${i + 1} should use 零件 and 节点`);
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
  // (a sequence level, v1.5, has steps instead of a truth table: the sequence rule below; a level in volts, v1.6, the
  // lines of the 打印纸: the rule after that)
  const table = l => !l.sequence && !isAnalog(l);
  for (const lv of M().filter(table)) assert.ok(SPEC[lv.id], lv.id + ' has a SPEC');
  for (const lv of L().filter(table)) {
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

// v1.5 (docs/DESIGN-v15-seq.md §3.3): a sequence level (level.sequence) has steps in order instead of a truth table,
// so the 2^n rule above gives way to this one. → the list of what is wrong with the level's steps ([] when fine):
//   at most 32 steps; every step names every input (0/1) and every output (0, 1 or null = not checked);
//   every clock (level.clocks, inputs drawn as push buttons) is 0 at power-on (step 0);
//   every later step changes at least one input; a step that changes a clock changes nothing else.
const MAX_STEPS = 32;
function sequenceProblems(lv) {
  const bad = [];
  const ins = lv.inputs || [], outs = lv.outputs || [], clocks = lv.clocks, steps = lv.tests;
  if (lv.sequence !== true) bad.push('sequence must be true');
  if (!Array.isArray(clocks)) return bad.concat('clocks must be an array (empty when the level has no clock)');
  if (new Set(clocks).size !== clocks.length) bad.push('a clock is named twice');
  clocks.forEach(c => { if (!ins.includes(c)) bad.push('clock ' + c + ' is not an input'); });
  if (!Array.isArray(steps) || steps.length < 2) return bad.concat('a sequence needs at least two steps');
  if (steps.length > MAX_STEPS) bad.push(steps.length + ' steps (at most ' + MAX_STEPS + ')');
  let shape = true;
  steps.forEach((st, k) => {
    const i = (st && st.inputs) || {}, e = (st && st.expected) || {};
    if (Object.keys(i).sort().join() !== [...ins].sort().join() || !ins.every(n => i[n] === 0 || i[n] === 1)) { bad.push('step ' + k + ': inputs must give 0 or 1 for every input'); shape = false; }
    if (Object.keys(e).sort().join() !== [...outs].sort().join() || !outs.every(n => e[n] === 0 || e[n] === 1 || e[n] === null)) { bad.push('step ' + k + ': expected must give 0, 1 or null for every output'); shape = false; }
  });
  if (!shape) return bad;
  clocks.forEach(c => { if (ins.includes(c) && steps[0].inputs[c] !== 0) bad.push('clock ' + c + ' is not 0 at power-on (step 0)'); });
  for (let k = 1; k < steps.length; k++) {
    const changed = ins.filter(n => steps[k].inputs[n] !== steps[k - 1].inputs[n]);
    if (!changed.length) bad.push('step ' + k + ' changes no input');
    const ck = changed.filter(n => clocks.includes(n));
    if (ck.length && changed.length > 1) bad.push('step ' + k + ' changes clock ' + ck.join(', ') + ' together with ' + changed.filter(n => !ck.includes(n) || n !== ck[0]).join(', '));
  }
  if (!steps.some(st => outs.some(n => st.expected[n] !== null))) bad.push('no step checks any output');
  return bad;
}

test('sequence levels (v1.5): at most 32 steps, clocks 0 at power-on, a clock step changes nothing else, every step changes an input', () => {
  for (const lv of L()) {
    if (!lv.sequence) {
      assert.ok(lv.clocks === undefined || (Array.isArray(lv.clocks) && !lv.clocks.length), lv.id + ': only a sequence level has clocks');
      continue;
    }
    assert.deepEqual(sequenceProblems(lv), [], lv.id + ' steps');
  }
  if (HAVE_SEQ) assert.ok(M().filter(l => l.tier === 'seq').every(l => l.sequence === true), 'every level of the 时序与存储器 tier is a sequence level');
});

test('the sequence rule itself: the designed steps of seq-1 … seq-7 pass it, and each way of breaking it is caught', () => {
  // the design's level data (tools/design-v15/levels-v15.js), read against a copy of the LIB so that this process's
  // SPICE is not changed; the rule is checked on it whether the level files are there yet or not
  const design = path.join(__dirname, '..', 'tools', 'design-v15');
  let levels;
  if (fs.existsSync(path.join(design, 'levels-v15.js')) && SPICE.LIB && SPICE._lv) {
    const LIB = Object.assign({}, SPICE.LIB);
    Object.keys(require(path.join(design, 'parts.js')).PARTS).forEach(k => { delete LIB[k]; });
    levels = require(path.join(design, 'levels-v15.js'))({ LIB, _lv: SPICE._lv }).MAIN;
    assert.deepEqual(levels.map(l => l.id), SEQ_ORDER);
    for (const lv of levels) assert.deepEqual(sequenceProblems(lv), [], lv.id + ' (design data)');
    assert.deepEqual(levels.map(l => l.tests.length), [13, 16, 16, 25, 32, 31, 32], 'the step counts of DESIGN-v15 §0');
    assert.deepEqual(levels.map(l => l.clocks), [[], [], ['CLK'], ['CLK'], ['CLK'], ['CLK'], ['CLK']]);
  }
  // a small level of its own: D CLK → Q, the D flip-flop's steps
  const step = (D, CLK, Q) => ({ inputs: { D, CLK }, expected: { Q } });
  const good = () => ({ id: 'x', sequence: true, clocks: ['CLK'], inputs: ['D', 'CLK'], outputs: ['Q'],
    tests: [step(0, 0, null), step(1, 0, null), step(1, 1, 1), step(1, 0, 1), step(0, 0, 1), step(0, 1, 0), step(0, 0, 0)] });
  assert.deepEqual(sequenceProblems(good()), []);
  const broken = (change, re) => { const lv = good(); change(lv); const bad = sequenceProblems(lv); assert.ok(bad.some(m => re.test(m)), re + ' in ' + JSON.stringify(bad)); };
  broken(lv => { lv.tests[0] = step(0, 1, null); }, /clock CLK is not 0 at power-on/);
  broken(lv => { lv.tests[2] = step(0, 1, 0); }, /step 2 changes clock CLK together with D/);
  broken(lv => { lv.tests.splice(2, 0, step(1, 0, null)); }, /step 2 changes no input/);
  broken(lv => { while (lv.tests.length <= 32) { const k = lv.tests.length; lv.tests.push(step(k % 2, 0, 0)); } }, /33 steps \(at most 32\)/);
  broken(lv => { lv.tests[3] = { inputs: { D: 1 }, expected: { Q: 1 } }; }, /step 3: inputs must give 0 or 1 for every input/);
  broken(lv => { lv.tests[3].expected.Q = 'X'; }, /step 3: expected must give 0, 1 or null for every output/);
  broken(lv => { lv.clocks = ['CK']; }, /clock CK is not an input/);
  broken(lv => { delete lv.clocks; }, /clocks must be an array/);
  broken(lv => { lv.tests.forEach(t => { t.expected.Q = null; }); }, /no step checks any output/);
  broken(lv => { lv.tests = lv.tests.slice(0, 1); }, /at least two steps/);
  // a level with no clock (seq-1, seq-2): every step still has to change something
  const latch = { id: 'y', sequence: true, clocks: [], inputs: ['S', 'R'], outputs: ['Q'],
    tests: [{ inputs: { S: 0, R: 0 }, expected: { Q: null } }, { inputs: { S: 1, R: 0 }, expected: { Q: 1 } }, { inputs: { S: 0, R: 0 }, expected: { Q: 1 } }] };
  assert.deepEqual(sequenceProblems(latch), []);
  latch.tests.push({ inputs: { S: 0, R: 0 }, expected: { Q: 1 } });
  assert.deepEqual(sequenceProblems(latch), ['step 3 changes no input']);
});

// v1.6 (docs/CONTRACT.md §4c, §6; docs/DESIGN-v16-analog.md §4.3): a level in volts (mode 'analog') has the lines of a sheet
// instead of a truth table, so the 2^n rule gives way to this one. → the list of what is wrong with the level ([] when fine).
const MAX_LINES = 41;
function analogProblems(lv) {
  const bad = [];
  const num = v => typeof v === 'number' && Number.isFinite(v);
  const src = lv.sources || {}, an = lv.analysis || {}, ins = lv.inputs || [], outs = lv.outputs || [], tests = lv.tests || [], vals = lv.values || {}, defs = lv.defaults || {};
  // rails: GND, or GND and the 5 V rail. PMOS and INV stand on that rail
  if (lv.rails !== 'gnd' && lv.rails !== true) bad.push('rails must be \'gnd\' (GND) or true (GND and VDD)');
  for (const t of lv.palette || []) if (/^(PMOS|INV)$/.test(t) && lv.rails !== true) bad.push(t + ' needs the 5 V rail (rails: true)');
  // sources: one supply per input, and currents that the level draws from an output
  for (const n of ins) if (!src[n]) bad.push('input ' + n + ' has no source'); else if (src[n].i) bad.push('input ' + n + ' is a supply, not a current');
  for (const [n, s] of Object.entries(src)) {
    if (['dc', 'pulse', 'sin'].filter(k => k in s).length !== 1) bad.push('source ' + n + ' must be one of dc, pulse, sin');
    else if (![].concat(s.dc != null ? s.dc : s.pulse || s.sin).every(num) || (s.pulse && s.pulse.length !== 4) || (s.sin && s.sin.length !== 3)) bad.push('source ' + n + ': its numbers');
    if (!ins.includes(n) && !outs.includes(s.i)) bad.push('source ' + n + ' is neither an input nor a current from an output');
  }
  // the analysis card and the lines of the sheet say the same
  const dc = an.type === 'dc', rows = tests.filter(t => !t.measure), meas = tests.filter(t => t.measure);
  let xs = [];
  if (dc) {
    if (!src[an.sweep]) bad.push('the sweep ' + an.sweep + ' has no source');
    if (![an.from, an.to, an.step].every(num) || !(an.step > 0) || !(an.to > an.from)) return bad.concat('analysis: from, to and step');
    for (let k = 0; k <= Math.round((an.to - an.from) / an.step); k++) xs.push(an.from + k * an.step);
    if (meas.length) bad.push('a curve has nothing to measure');
  } else if (an.type === 'tran') {
    if (![an.step, an.stop].every(num) || !(an.step > 0) || !(an.stop > an.step) || (an.hmax != null && !(an.hmax > 0))) return bad.concat('analysis: step, stop and hmax');
    for (let k = 0; k <= Math.round(an.stop / an.step); k++) xs.push(k * an.step);
  } else return bad.concat('analysis: type must be dc or tran');
  if (rows.length !== xs.length) bad.push(rows.length + ' lines where the analysis has ' + xs.length);
  if (rows.length > MAX_LINES) bad.push(rows.length + ' lines (at most ' + MAX_LINES + ')');
  rows.forEach((t, k) => {
    const x = dc ? (t.inputs || {})[an.sweep] : t.t, e = t.expected || {};
    if (!num(x) || Math.abs(x - xs[k]) > 1e-9 * Math.max(Math.abs(an.to || an.stop), 1e-12)) bad.push('line ' + k + ' stands at ' + x + ', not at ' + xs[k]);
    if (dc && Object.keys(t.inputs || {}).join() !== an.sweep) bad.push('line ' + k + ' may set the sweep only');
    if (Object.keys(e).sort().join() !== [...outs].sort().join()) return bad.push('line ' + k + ': expected must name every output');
    for (const o of outs) if (e[o] !== null && !(Array.isArray(e[o]) && e[o].length === 2 && e[o].every(num) && e[o][0] < e[o][1])) bad.push('line ' + k + ': the band of ' + o + ' must be [low, high] or null');
  });
  for (const t of meas) if (!['period', 'high', 'low'].includes(t.measure) || !outs.includes(t.of) || !Array.isArray(t.expected) || !(t.expected[0] < t.expected[1])) bad.push('a measured line: measure, of, expected');
  if (!tests.some(t => t.measure || outs.some(o => (t.expected || {})[o]))) bad.push('no line checks any output');
  // the axis of the sheet holds every band and every supply that is drawn too
  const P = lv.plot || {};
  if (!num(P.min) || !num(P.max) || !(P.min < P.max)) bad.push('plot: min and max');
  else for (const t of rows) for (const o of outs) { const b = (t.expected || {})[o]; if (b && (b[1] < P.min || b[0] > P.max)) bad.push('a band of ' + o + ' lies off the sheet'); }
  for (const n of P.also || []) if (!ins.includes(n)) bad.push('plot.also: ' + n + ' is not an input');
  // values: ascending lists for the parts that have one, and a value on the list for a new part
  for (const t of lv.palette || []) {
    const unit = SPICE._analog ? SPICE._analog.PARTS[t].unit : /^(R|C|NMOS|PMOS)$/.test(t);
    if (!unit) { if (t in vals || t in defs) bad.push(t + ' has no value to choose'); continue; }
    const l = vals[t];
    if (!Array.isArray(l) || l.length < 2 || l.length > 19 || !l.every((v, i) => num(v) && v > 0 && (!i || v > l[i - 1]))) bad.push('values of ' + t + ': 2 to 19 steps, upwards');
    else if (!l.includes(defs[t])) bad.push('a new ' + t + ' starts with ' + defs[t] + ', which is not on its list');
  }
  for (const t of Object.keys(vals).concat(Object.keys(defs))) if (!(lv.palette || []).includes(t)) bad.push('values for ' + t + ', which the 零件栏 does not have');
  // what the level hangs on an output, and the words for it
  const node = n => n === '0' || (n === 'vdd' && lv.rails === true) || outs.includes(n), ids = new Set();
  for (const l of lv.loads || []) {
    if (!['R', 'C', 'D', 'I'].includes(l.type) || !node(l.a) || !node(l.b) || ids.has(l.id) || (l.type === 'I' ? !(src[l.src] && src[l.src].i === l.a) : l.type !== 'D' && !(l.value > 0))) bad.push('load ' + l.id);
    if (/^([RCDQMX]|DZ)[1-9]\d*$/.test(l.id)) bad.push('load ' + l.id + ' looks like a part of the player');
    ids.add(l.id);
  }
  for (const [n, s] of Object.entries(src)) if (s.i && !(lv.loads || []).some(l => l.type === 'I' && l.src === n)) bad.push('nothing draws the current ' + n);
  // (CPROBE, the 10 pF of a scope probe, is not something a player sees)
  if (!!lv.loadName !== (lv.loads || []).some(l => l.id !== 'CPROBE')) bad.push('loadName: a word for what hangs on the output, and only then');
  if (!!lv.sweepLabel !== (dc && !ins.includes(an.sweep))) bad.push('sweepLabel: a word for the sweep when no pin has its name, and only then');
  if (!lv.par || !Number.isInteger(lv.par.parts) || !(lv.par.power > 0) || Object.keys(lv.par).sort().join() !== 'parts,power') bad.push('par: { parts, power }');
  if (lv.maxParts !== 24) bad.push('maxParts must be 24: it bounds what a run can cost');
  for (const k of ['sequence', 'clocks', 'groups']) if (lv[k]) bad.push('a level in volts has no ' + k);
  return bad;
}

test('analog levels (v1.6): sources, analysis, lines, values, loads, axis and par are well-formed; the bands are the ones designed', () => {
  assert.deepEqual(M().filter(isAnalog).map(l => l.id), Object.keys(ANALOG_SPEC));
  for (const lv of L()) {
    if (!isAnalog(lv)) {
      for (const k of ['sources', 'analysis', 'plot', 'values', 'defaults', 'loads', 'loadName', 'sweepLabel']) assert.ok(!(k in lv), lv.id + ': only a level in volts has ' + k);
      continue;
    }
    assert.deepEqual(analogProblems(lv), [], lv.id);
    if (isSide(lv)) continue; // ANALOG_SPEC is the original main-path design. Side targets have their own checks.
    const [ins, outs, sweep, [from, to, by], band, period] = ANALOG_SPEC[lv.id], inTime = sweep === 'time';
    assert.deepEqual([lv.inputs, lv.outputs, lv.analysis.type, lv.analysis.sweep], [ins, outs, inTime ? 'tran' : 'dc', inTime ? undefined : sweep], lv.id + ' pins and sweep');
    const lines = lv.tests.filter(t => !t.measure);
    assert.equal(lines.length, Math.round((to - from) / by) + 1, lv.id + ' lines');
    // a clock is judged by its period and by how high and how low it goes, not line by line
    assert.deepEqual(lv.tests.filter(t => t.measure), period ? [['period', period], ['high', [4.5, 5.2]], ['low', [-0.2, 0.5]]].map(([measure, expected]) => ({ measure, of: outs[0], expected })) : [], lv.id + ' measured lines');
    lines.forEach((t, k) => {
      const x = inTime ? t.t : t.inputs[sweep], want = band(from + k * by);
      assert.ok(Math.abs(x - (from + k * by)) < 1e-9 * to, `${lv.id} line ${k} stands at ${x}`);
      const got = t.expected[outs[0]];
      if (want === null) return assert.equal(got, null, `${lv.id} line ${k} is not checked`);
      assert.ok(got && Math.abs(got[0] - want[0]) < 1e-9 && Math.abs(got[1] - want[1]) < 1e-9, `${lv.id} line ${k}: band ${got}, designed ${want}`);
    });
  }
});

test('the analog rule itself: the eleven designed levels pass it, and each way of breaking it is caught', () => {
  // (tools/design-v16/levels-v16.js: tier 6 as shipped and the five waveform levels of tier 7)
  const design = require('../tools/design-v16/levels-v16.js')(SPICE).MAIN;
  assert.equal(design.length, 11);
  for (const lv of design) assert.deepEqual(analogProblems(lv), [], lv.id + ' (design data)');
  // a small level of its own: a divider
  const good = () => ({ id: 'x', mode: 'analog', rails: 'gnd', inputs: ['BAT'], outputs: ['OUT'], palette: ['R', 'D'], maxParts: 24,
    sources: { BAT: { dc: 9 }, LOAD: { i: 'OUT', dc: 0 } }, loads: [{ type: 'I', id: 'IL', a: 'OUT', b: '0', src: 'LOAD' }], loadName: '灯',
    analysis: { type: 'dc', sweep: 'BAT', from: 0, to: 9, step: 3 }, plot: { min: 0, max: 5 }, values: { R: [1e3, 2e3] }, defaults: { R: 1e3 },
    tests: [0, 3, 6, 9].map(x => ({ inputs: { BAT: x }, expected: { OUT: [x / 3 - 0.1, x / 3 + 0.1] } })), par: { parts: 2, power: 1e-3 } });
  assert.deepEqual(analogProblems(good()), []);
  const broken = (change, re) => { const lv = good(); change(lv); const bad = analogProblems(lv); assert.ok(bad.some(m => re.test(m)), re + ' in ' + JSON.stringify(bad)); };
  broken(lv => { lv.rails = false; }, /rails must be/);
  broken(lv => { lv.palette.push('INV'); }, /INV needs the 5 V rail/);
  broken(lv => { delete lv.sources.BAT; }, /input BAT has no source/);
  broken(lv => { lv.sources.BAT = { dc: 9, sin: [0, 1, 50] }; }, /source BAT must be one of/);
  broken(lv => { lv.sources.BAT = { pulse: [0, 5] }; }, /source BAT: its numbers/);
  broken(lv => { lv.sources.LOAD.i = 'IN'; }, /source LOAD is neither/);
  broken(lv => { lv.analysis.sweep = 'V'; }, /the sweep V has no source/);
  broken(lv => { lv.analysis.step = 1; }, /4 lines where the analysis has 10/);
  broken(lv => { lv.tests[2].inputs.BAT = 5; }, /line 2 stands at 5, not at 6/);
  broken(lv => { lv.tests[1].inputs.LOAD = 1; }, /line 1 may set the sweep only/);
  broken(lv => { lv.tests[1].expected = {}; }, /line 1: expected must name every output/);
  broken(lv => { lv.tests[1].expected.OUT = [2, 1]; }, /line 1: the band of OUT must be/);
  broken(lv => { lv.tests.forEach(t => { t.expected.OUT = null; }); }, /no line checks any output/);
  broken(lv => { lv.plot.max = 2; }, /a band of OUT lies off the sheet/);
  broken(lv => { lv.plot.also = ['GRID']; }, /plot\.also: GRID is not an input/);
  broken(lv => { lv.values.R = [2e3, 1e3]; }, /values of R: 2 to 19 steps, upwards/);
  broken(lv => { lv.defaults.R = 10e3; }, /a new R starts with 10000/);
  broken(lv => { lv.values.D = [1, 2]; }, /D has no value to choose/);
  broken(lv => { lv.values.C = [1e-9, 2e-9]; }, /values for C, which the 零件栏 does not have/);
  broken(lv => { lv.loads[0].id = 'R1'; }, /load R1 looks like a part of the player/);
  broken(lv => { lv.loads = []; }, /nothing draws the current LOAD/);
  broken(lv => { delete lv.loadName; }, /loadName/);
  broken(lv => { lv.sweepLabel = '电压'; }, /sweepLabel/);
  broken(lv => { lv.par.cost = 3; }, /par: /);
  broken(lv => { lv.maxParts = null; }, /maxParts must be 24/);
});

test('the CANCER and SPICE levels of the game are the design\'s, field by field (tools/design-v16/levels-v16.js)', () => {
  const design = require('../tools/design-v16/levels-v16.js')(SPICE).MAIN.slice().sort((a, b) => ORDER.indexOf(a.id) - ORDER.indexOf(b.id));
  assert.deepEqual(design.map(l => l.id), Object.keys(ANALOG_SPEC));
  const FIELDS = ['title', 'goal', 'mode', 'rails', 'inputs', 'outputs', 'palette', 'maxParts', 'sources', 'loads', 'loadName', 'analysis', 'sweepLabel', 'layout', 'values', 'defaults', 'plot', 'tests', 'solution', 'par', 'wrong', 'unlocks', 'hints', 'tutorial'];
  const extras = ANALOG_EXTRAS();
  for (const d of design) {
    const lv = byId(d.id);
    assert.equal(lv.fact, BUILTIN_TEXT().levels[d.id].fact, d.id + ' history comes from the story pack');
    for (const f of FIELDS) assert.deepEqual(f === 'hints' ? lv.hints.slice(0, d.hints.length) : lv[f], d[f], d.id + '.' + f);
    assert.deepEqual(extras[d.id] || [], d.extras, d.id + ': its other builds (tests/fixtures)');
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
        if (!CHIP_TIERS.includes(lv.tier)) { assert.ok(d >= 90, `${lv.id}: ${pts[i][0]} and ${pts[j][0]} are only ${d.toFixed(0)} apart`); continue; }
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
// v1.5 (docs/DESIGN-v15-seq.md §0, §2): unlocked types the level right after does not offer, with no side level to
// practise them yet: ALU4 (the 运算器 tier's last part) is not in seq-1's 零件栏 and comes back in seq-7; CNT4 and RAM2
// are parts for the tiers to come (program counter, memory) and no level of tier 5 needs them.
// v1.6: neither does ACC: tier 6 leaves the logic for batteries and resistors.
const FOR_LATER = { ALU4: 'seq-1', CNT4: 'seq-6', RAM2: 'seq-7', ACC: 'can-1', INV: 'spi-1', POR: 'spi-5' };
// the 零件栏 and the unlocks of tier 6 as designed (docs/DESIGN-v16-analog.md §2): only what the level needs or is tempted by
const CANCER_PALETTES = {
  'can-1': ['R'], 'can-2': ['R'], 'can-3': ['R', 'D'], 'can-4': ['R', 'D', 'DZ'],
  'can-5': ['R', 'D', 'DZ', 'NPN'], 'can-6': ['NMOS', 'PMOS', 'R']
};
const CANCER_UNLOCKS = [null, 'D', 'DZ', 'NPN', null, 'INV'];
// tier 7 (§3). C comes with spi-1 itself (`fresh`): no level before it could unlock it
const SPICE_PALETTES = { 'spi-1': ['R', 'C'], 'spi-2': ['R', 'D', 'C'], 'spi-4': ['R', 'C', 'INV'], 'spi-3': ['INV'], 'spi-5': ['INV', 'R', 'C'] };
const SPICE_UNLOCKS = [null, null, 'POR', null, 'CLKGEN'];
// the 零件栏 and the unlocks of tier 5 as designed (DESIGN-v15 §0)
const SEQ_PALETTES = {
  'seq-1': ['NOR', 'OR', 'NOT'],
  'seq-2': ['SR', 'AND', 'OR', 'NOT', 'NOR'],
  'seq-3': ['DLATCH', 'SR', 'NOT', 'AND', 'OR', 'NOR'],
  'seq-4': ['DFF', 'MUX', 'AND', 'OR', 'NOT'],
  'seq-5': ['REG4', 'ADD4', 'HA', 'XOR', 'NOT', 'AND', 'OR', 'MUX'],
  'seq-6': ['REG4', 'MUX', 'AND', 'OR', 'NOT', 'NOR'],
  'seq-7': ['ALU4', 'REG4', 'MUX', 'OR', 'NOR', 'NOT']
};
const SEQ_UNLOCKS = ['SR', 'DLATCH', 'DFF', 'REG4', 'CNT4', 'RAM2', 'ACC'];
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
    if (lv.fresh) { assert.ok(!(lv.fresh in unlockAt), `${lv.fresh} is new twice`); unlockAt[lv.fresh] = i - 1; }   // (v1.7: it is there when the level opens)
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
      } else if (FOR_LATER[lv.unlocks] === next.id) {
        assert.ok(!next.palette.includes(lv.unlocks), `${next.id} does not offer ${lv.unlocks} (kept for later)`);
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
  const gates = M().filter(l => l.mode === 'gate' && !CHIP_TIERS.includes(l.tier));
  for (let i = 1; i < gates.length; i++) {
    for (const t of gates[i - 1].palette) assert.ok(gates[i].palette.includes(t), `${gates[i].id} keeps ${t}`);
  }
  assert.deepEqual(Object.fromEntries(M().filter(l => l.tier === 'alu').map(l => [l.id, l.palette])), ALU_PALETTES);
  assert.deepEqual(M().filter(l => l.tier === 'alu').map(l => l.unlocks), ['ADD4', 'SUB4', 'CMP4', 'MUL2', null, 'ALU1', 'ALU4']);
  if (HAVE_SEQ) {
    const seq = M().filter(l => l.tier === 'seq');
    assert.deepEqual(Object.fromEntries(seq.map(l => [l.id, l.palette.slice().sort()])), Object.fromEntries(Object.entries(SEQ_PALETTES).map(([id, p]) => [id, p.slice().sort()])), 'the 零件栏 of tier 5 (in any order)');
    assert.deepEqual(seq.map(l => l.unlocks), SEQ_UNLOCKS);
  }
  const can = M().filter(l => l.tier === 'can');
  assert.deepEqual(Object.fromEntries(can.map(l => [l.id, l.palette])), CANCER_PALETTES, 'the 零件栏 of tier 6');
  assert.deepEqual(can.map(l => l.unlocks), CANCER_UNLOCKS);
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
        let ok = TARGET_WORDS.includes(t) || (isAnalog(lv) && ANALOG_WORDS.target.includes(t));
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
      let ok = (UNTIL_WORDS.includes(u) && !(isAnalog(lv) && u === 'toggled')) || (isAnalog(lv) && ANALOG_WORDS.until.includes(u));   // (a supply has no switch)
      let m;
      if ((m = /^placed:(.+)$/.exec(u))) ok = lv.palette.includes(m[1]);
      else if ((m = /^value:(.+)$/.exec(u))) ok = isAnalog(lv) && m[1] in comps && !!lv.values[comps[m[1]]];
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
  // (v1.5: a scene whose story slot is still empty, 待补, is an empty array: the game skips it)
  const checkLines = (lines, where, slot) => {
    assert.ok(Array.isArray(lines) && (lines.length > 0 || (slot && TODO_PATHS().has(slot))), where + ' non-empty');
    lines.forEach((ln, i) => {
      assert.ok(who.has(ln.who), `${where}[${i}] unknown speaker ${ln.who}`);
      assert.ok(typeof ln.text === 'string' && ln.text.trim().length > 0, `${where}[${i}] text`);
      assert.ok(chars(ln.text) <= 60, `${where}[${i}] is ${chars(ln.text)} chars: ${ln.text}`);
    });
  };
  for (const lv of SPICE.MAIN_LEVELS) {
    checkLines(lv.dialogueBefore, lv.id + ' before', 'levels.' + lv.id + '.before');
    checkLines(lv.dialogueAfter, lv.id + ' after', 'levels.' + lv.id + '.after');
  }
  for (const lv of L().filter(isSide)) assert.ok(!lv.dialogueBefore.length && !lv.dialogueAfter.length, lv.id + ': a side level plays no dialogue');
  const S = SPICE.STORY;
  assert.equal(S.title, 'SPICE');
  assert.equal(S.subtitle, undefined);
  checkLines(S.prologue, 'prologue');
  for (const t of SPICE.TIERS.map(x => x.id)) {
    checkLines(S.tierIntro[t], 'tierIntro.' + t, 'tiers.' + t + '.intro');
    if (t === 'mod') { assert.deepEqual(S.tierOutro[t], []); continue; }
    checkLines(S.tierOutro[t], 'tierOutro.' + t, 'tiers.' + t + '.outro');
  }
  checkLines(S.epilogue, 'epilogue');
  assert.equal(S.nextTier, null);
  assert.equal(S.epilogue.length, 23);
  assert.deepEqual(S.epilogue.at(-1), { who: 'narrator', text: '全剧终 · SPICE（完）' });
  // v1.5 (DESIGN-v15 Q3): the v1.4 ending, without its 未完待续 line, closes the 运算器 tier, after the four lines
  // that scene had: the radio's ticking, Rewop's broadcast, and the two lines that lead into the 时序与存储器 tier
  const alu = S.tierOutro.alu;
  assert.equal(alu.length, 9, 'the 运算器 closing scene: its four lines and the five of the v1.4 ending');
  assert.deepEqual(alu.slice(4).map(l => l.who), ['narrator', 'rewop', 'xiaofu', 'delta', 'latot']);
  assert.ok(alu[5].text.includes('广播') && alu[7].text.includes('CANCER') && alu[8].text.includes('两扇门交叉着接'), 'Rewop\'s broadcast, CANCER\'s clock and Latot\'s note are there');
  assert.ok(!alu.some(l => /未完待续/.test(l.text)), 'without its 未完待续 line');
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
      // v1.6: a level in volts also takes the parts of tier 1 (R, NMOS, PMOS), which have a second text for it
      if (isAnalog(lv)) assert.ok(SPICE._analog.PARTS[t] && (SPICE.LIB[t].mode === 'analog' || SPICE.LIB[t].analog), `${lv.id}: ${t} has no model or no text for a level in volts`);
      else assert.equal(SPICE.LIB[t].mode, lv.mode, `${lv.id}: ${t} mode`);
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
    if (isAnalog(lv)) {
      // v1.6: the par is written in the level file; the reference is inside it and not far below
      const p = isSide(lv) ? lv.par : ANALOG_PAR[lv.id];
      assert.deepEqual(r.par, { parts: p.parts, power: p.power }, lv.id + ' par');
      assert.equal(r.metrics.parts, p.parts, lv.id + ' metrics.parts');
      if (isSide(lv)) assert.ok(r.metrics.power > 0 && r.metrics.power <= p.power, lv.id + ' within power budget');
      else assert.ok(Math.abs(r.metrics.power / p.watts - 1) < 0.006, `${lv.id}: the reference takes ${r.metrics.power} W, designed ${p.watts}`);
      for (const k of ['cost', 'delay', 'transistors', 'staticRows']) assert.equal(r.metrics[k], null, lv.id + ' metrics.' + k + ' is of the other modes');
      continue;
    }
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

test('analog levels (v1.6): every mistake is told what the design says; every other build earns its stars', NEED_LOGIC, () => {
  const extras = ANALOG_EXTRAS();
  let n = 0;
  for (const lv of M().filter(isAnalog)) {
    assert.deepEqual(lv.wrong.map(w => SPICE.runLevel(lv, w.circuit).message), ANALOG_WRONG[lv.id], lv.id + ' messages');
    for (const x of extras[lv.id] || []) {
      checkCircuitShape(lv, x.circuit, lv.id + ' ' + x.name);
      const r = SPICE.runLevel(lv, x.circuit);
      assert.equal(r.passed, true, `${lv.id} ${x.name}: ${r.message}`);
      assert.equal(r.stars, x.stars, `${lv.id} ${x.name}: ${r.metrics.parts} parts, ${r.metrics.power} W`);
      n++;
    }
  }
  assert.equal(n, 20, 'the other builds of the design');
  // the stars of a level in volts: ★ every line in the band, ★★ the parts, ★★★ the power as well
  const c2 = byId('can-2'), by = c => { const r = SPICE.runLevel(c2, c); return [r.stars, r.metrics.parts <= c2.par.parts, r.metrics.power <= c2.par.power]; };
  assert.deepEqual(by(c2.solution), [3, true, true]);
  assert.deepEqual(by(extras['can-2'][1].circuit), [2, true, false], 'stiff, but too hot');
  // a third part that does nothing: inside the power, over the parts → ★
  const more = SPICE.cloneCircuit(c2.solution);
  more.comps.push({ id: 'R3', type: 'R', x: 700, y: 200, value: 10e3 });
  assert.deepEqual(by(more), [2, false, true], 'power earns its own star even with an extra part');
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

test('internal reference circuits can replace blank or incorrect work in every level', NEED_LOGIC, () => {
  for (const lv of SPICE.LEVELS) {
    const stage = lv.mode === 'stage';
    const asCircuit = x => stage ? SPICE.Stage.circuitOf(x) : x;
    const body = SPICE.toNetlist(lv, asCircuit(lv.solution)).body.trimEnd();
    const wrong = (lv.wrong || []).map(w => asCircuit(stage ? w.work : w.circuit));
    for (const [i, previous] of [undefined, ...wrong].entries()) {
      const where = lv.id + (i ? ' wrong work ' + i : ' blank');
      const parsed = SPICE.parseNetlist(lv, body, previous);
      assert.deepEqual(parsed.errors, [], where);
      const result = SPICE.runLevel(lv, parsed.circuit);
      assert.ok(result.passed && result.stars === 3, where);
    }
  }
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
    '期望', '实际', '撤销', '清空', '删除', '设置', '说明', '关卡', '下一步', '跳过这一步', '剧情回顾', '回看', '悬空',
    // v1.5: the 步骤表 and its two signs (unknown, not checked), the 重新上电 button
    '步骤表', '重新上电', '?', '–'];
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
    'gate-7': lv => lv.tutorial.some(t => /^S 是选择开关，在画布上排在 A 和 B 之间/.test(t.text)),
    'add-3': lv => /开关已按位分组，/.test(lv.goal)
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
  assert.ok(goal.includes(['11', '+', '01', '=', '100'].join(NB) + '（即 ' + ['3', '+', '1', '=', '4'].join(NB) + '）'),
    'add-3 goal: the example 11 + 01 = 100（即 3 + 1 = 4） is joined by no-break spaces: ' + JSON.stringify(goal));
  assert.ok(goal.startsWith('计算 A1 A0 + B1 B0 = S2 S1 S0，例如 '), 'the example follows the sum: ' + goal);
  // no-break spaces stay inside that example: nowhere else in a goal, hint or tutorial bubble
  for (const lv of L()) {
    const texts = [['goal', lv.id === 'add-3' ? lv.goal.replace(/例如 [^（]*（[^）]*）/, '') : lv.goal]]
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
  assert.match(step('mos-1', 'pin:IN:A.P'), /^开关 A 上的小圆点叫「引脚」。从这里拖一根导线到灯 Y 的引脚上，也可以先点开关的圆点，再点灯的圆点。$/);
  assert.match(step('mos-2', 'pin:M1.G'), /^NMOS 有三个引脚，分别是 G、D、S。栅极 G 就像开关的把手，G=1 时管子导通。先把 G 连到开关 A。$/);
  assert.match(step('mos-2', 'pin:M1.D'), /^再把漏极 D 连到灯 Y。灯上已经接好了一只电阻，它平时一直把 Y 轻轻拉向 1。$/);
  assert.match(step('mos-2', 'pin:M1.S'), /^最后把源极 S 连到地 GND。这样管子一旦导通，就能把 Y 接到地上，拽成 0。$/);
  assert.match(step('mos-3', 'pin:M1.S'), /^找到 PMOS 上标着 S 的引脚，这是它的源极。把它连到电源 VDD 上。$/);
  assert.match(step('gate-1', 'pin:X1.A'), /^把开关 A 连到与非门上圈出来的输入引脚 A 上。$/);
  assert.match(step('gate-1', 'pin:X1.B'), /^灯一直亮着，因为另一个输入引脚空着时会按 0 来算，只要有一个 0，与非门就会输出 1。把开关 A 也连到引脚 B 上。$/);
  assert.match(step('add-1', 'pin:X1.A'), /^把开关 A 连到 XOR 上圈出来的输入引脚上。$/);
  assert.match(step('add-1', 'pin:X1.B'), /^把开关 B 连到 XOR 的另一个输入引脚上。$/);
  assert.match(step('add-1', 'pin:X2.A'), /^从开关 A 再拉一根导线，接到 AND 上圈出来的输入引脚上。$/);
  assert.match(step('add-1', 'pin:X2.B'), /^从开关 B 也照样再拉一根导线，接到 AND 的另一个输入引脚上。$/);
  // quotes (G14): the two “” that were not logic words are gone
  assert.match(step('mos-1', 'output:Y'), /^灯 Y 为什么没亮？因为它和开关 A 之间没有导线，收不到信号。这种状态叫「悬空」，记作 Z。$/);
  assert.match(byId('mos-3').hints[0], /小圆圈，就是用来提醒你这一点是反过来的。$/);
  assert.ok(!/[“”]/.test(byId('mos-3').hints[0]) && !byId('mos-1').tutorial.some(t => /[“”]/.test(t.text)));
});
