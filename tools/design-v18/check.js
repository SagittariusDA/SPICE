/* SPICE — tools/design-v18/check.js: feasibility check of tier 8 「微处理器（汇编）」 (docs/DESIGN-v18-cpu.md §9).
 *   node tools/design-v18/check.js [programs]      (exit code 1 when a check fails; about half a minute)
 * Instructions: every one of the 4096 words reads, prints and assembles back; the codes the script speaks; the listing; what a
 *   player may type wrong; the edits of the card list keep the program's meaning.
 * Parts: every LIB entry against its NAND build, state by state, with cost and delay; a bit of the three-state buffer out of
 *   transistors; the bus pins of a chip cover its bit pins once.
 * Machine: thousands of random programs on the gate-level board and in the interpreter, beat by beat, with registers nobody has
 *   written yet; the inside of EX is the open machine; what an instruction lights.
 * Levels: the tests agree with an independent source; the reference passes with three stars at its par; every wrong answer
 *   fails with a sentence that names the case; the other ways earn the stars the design promises; one wrong wire, gate, bit or
 *   word is noticed; results do not depend on the order of parts and wires; garbage does no harm; netlist typed back; layout;
 *   texts (CONTRACT §6) and what the hints claim; time.
 * Sentences: the line that explains a beat is read back and its arithmetic done again; it fits on a phone; new strings. */
'use strict';
const E = require('./engine.js')(), { SPICE, LIB, P, I } = E, S = SPICE.seq, L = SPICE._logic, _lv = SPICE._lv;
const { LEVELS, MACHINE } = require('./levels-v18.js')(SPICE, I), STR = require('./strings.js'), SAY = require('./say.js')(E, STR);
const PROGRAMS = +process.argv[2] || 4000, CARDS = Object.keys(LIB).filter((t) => LIB[t].tier8 && !t.includes('@'));

let failures = 0, count = 0, seed = 11;
const ok = (c, msg) => { count++; if (!c) { failures++; if (failures < 60) console.log('  FAIL ' + msg); } return !!c; };
const rnd = (n) => { seed = (seed * 1103515245 + 12345) >>> 0; return Math.floor(seed / 4294967296 * n); }, pick = (a) => a[rnd(a.length)];
const js = JSON.stringify, same = (a, b) => js(a) === js(b), level = (id) => LEVELS.find((l) => l.id === id), clone = (x) => JSON.parse(js(x)), len = (s) => [...s].length;
const ms = (f, n) => { const t = []; for (let k = 0; k < (n || 9); k++) { const t0 = process.hrtime.bigint(); f(); t.push(Number(process.hrtime.bigint() - t0) / 1e6); } return t.sort((a, b) => a - b)[t.length >> 1]; };
const head = (s) => console.log('\n' + s);
const answers = (lv) => [{ name: 'reference', circuit: lv.solution }].concat(lv.wrong.map((w) => ({ name: w.why, circuit: w.circuit, wrong: true })), lv.extras);
const starsOf = (lv, c, r) => (!r.pass ? 0 : lv.program ? SPICE.Stars.count({ mode: 'stage' }, true, { size: r.words, speed: r.beats }, { size: lv.par.words, speed: lv.par.beats }) : E.starsFor(lv, E.metrics(lv, c)));

/* ---------------------------------------------------------------- the instructions */
head('Instructions');
{
  let forms = new Set();
  for (let w = 0; w < 4096; w++) {
    const t = I.show(w), r = I.assemble(t); ok(!r.errors.length && r.words.length === 1 && r.words[0] === I.clean(w), 'word ' + I.hex(w) + ' ' + t);
    ok(I.show(I.clean(w)) === t, 'clean ' + I.hex(w)); const x = I.split(w); forms.add(x.name + (x.num ? '#' : ''));
    ok(I.split(I.clean(w)).name === x.name, 'name of ' + I.hex(w));
  }
  const op = (t) => I.asm(t)[0] >> 8;
  ok(op('ADD R0,R1') === 1 && op('SUB R0,R1') === 2 && op('MOV R0,R1') === 4, 'the codes of the script: 0001 ADD, 0010 SUB, 0100 MOV');
  for (const t of ['ADD', 'SUB', 'MOV', 'AND', 'OR']) ok(op(t + ' R0,#1') === op(t + ' R0,R1') + 8, t + ': the first bit is the number');
  ok(I.show(0) === 'NOP' && same(I.run([0, I.asm('OUT #3')[0]], [], { expect: [3] }).end, 'done'), 'an empty line does nothing');
  // typed as a player types: small letters, a missing #, full-width signs, Chinese names for lines, remarks
  const typed = I.assemble('开始：mov r2，#10 ; 次数\n圈: out 5\n  OUT #5\n\nSub R2 , 1\njz 门\nJMP 圈\n门: OUT 9');
  ok(!typed.errors.length && same(typed.words, level('cpu-5').solution.data.XROM), 'typed freely: ' + js(typed));
  ok(same(I.asm('MOV R0,#-1'), I.asm('MOV R0,#15')) && same(I.asm('MOV R0,#0x0F'), I.asm('MOV R0,#0b1111')), 'numbers');
  const bad = [['FOO R1', 'name'], ['MOV R9,#1', 'reg'], ['MOV R1', 'missing'], ['ADD R0,#16', 'number'], ['JZ nowhere', 'where'], ['x: IN R0\nx: IN R1', 'twice'], ['OUT 5 6', 'extra'], ['R1: IN R0', 'label'], [new Array(17).fill('IN R0').join('\n'), 'long'], ['ADD 3,R0', 'reg'], ['ADD R0,x', 'reg'], ['JMP 16', 'number'], ['ADD R0,#', 'number'], ['IN', 'missing'], ['1st: IN R0', 'label']];
  for (const [t, k] of bad) { const r = I.assemble(t); ok(r.errors.length && r.errors[0].kind === k, 'typed “' + t.slice(0, 20) + '”: ' + js(r.errors)); for (const e of r.errors) { const m = SAY.typed(e); ok(e.line >= 1 && /[\u4e00-\u9fff]/.test(m) && !/undefined|NaN|\{|第 \d+ 行/.test(m), m); } }
  // listing and back
  for (let k = 0; k < 2000; k++) { const w = Array.from({ length: 1 + rnd(16) }, () => rnd(4096)), n = I.length(w), r = I.assemble(I.source(w)); ok(!r.errors.length && same(r.words, w.slice(0, n).map(I.clean)), 'listing\n' + I.source(w)); }
  // the edits of the card list: a program with an empty line put in, or taken out again, reports the same
  let edits = 0;
  for (let k = 0; k < 3000; k++) {
    const w = Array.from({ length: 2 + rnd(9) }, () => I.clean(rnd(4096))), n = w.length; if (!w[n - 1]) continue;
    const tape = [rnd(16), rnd(16), rnd(16)], full = (a) => a.concat(new Array(16 - a.length).fill(0)), out = (a) => { const r = I.run(full(a), tape, { limit: 60 }); return js(r.outs.slice(0, 6)); };
    if (w.some((x) => I.isJump(x) && (x & 15) >= n)) continue;
    const i = rnd(n + 1), a = I.insert(w, i, 0); edits++;
    ok(same(I.remove(a, i), w), 'insert and remove at ' + i + '\n' + I.source(w));
    const p = I.run(full(w), tape, { limit: 30 }), q = I.run(full(a), tape, { limit: 60 }); ok(q.outs.length >= p.outs.length && same(q.outs.slice(0, p.outs.length), p.outs), 'an empty line at ' + i + ' changes the reports\n' + I.source(w));
    const x = rnd(n), y = rnd(n); ok(same(I.move(I.move(w, x, y), y, x), w), 'move ' + x + ' to ' + y + ' and back'); void out;
  }
  ok(I.insert(new Array(16).fill(I.asm('IN R0')[0]), 3, 0) === null, 'a full memory takes no more');
  console.log('  4096 words print and assemble back (' + forms.size + ' forms), ' + bad.length + ' typing errors named, 2000 listings and ' + edits + ' edits the same');
}

/* ---------------------------------------------------------------- the parts */
head('Parts');
{
  const B = P.builds();
  for (const t of Object.keys(B)) {
    const pins = LIB[t].pins, ins = pins.filter((p) => p.dir === 'in').map((p) => p.name), outs = pins.filter((p) => p.dir === 'out').map((p) => p.name), clk = ins.includes('CLK');
    const lv = { id: 't', tier: 'cpu', num: 0, title: t, mode: 'gate', sequence: true, clocks: clk ? ['CLK'] : [], inputs: ins, outputs: outs, palette: [], locked: [], lockedWires: [], tests: [] };
    const part = { comps: [{ id: 'XX', type: t, x: 0, y: 0 }], wires: pins.map((p, k) => ({ id: 'q' + k, a: p.dir === 'in' ? { comp: 'IN:' + p.name, pin: 'P' } : { comp: 'XX', pin: p.name }, b: p.dir === 'in' ? { comp: 'XX', pin: p.name } : { comp: 'OUT:' + p.name, pin: 'P' } })) };
    const nand = B[t](), cost = nand.comps.reduce((s, c) => s + LIB[c.type].cost, 0), M1 = S.compile(lv, part), M2 = S.compile(lv, nand), inv = {}, data = ins.filter((n) => n !== 'CLK');
    ins.forEach((x) => { inv[x] = 0; }); let a = S.powerOn(M1, inv), b = S.powerOn(M2, inv), n = 0, bad = 0;
    const cmp = () => { n++; if (!same(S.outputs(M1, a), S.outputs(M2, b))) bad++; }, step = () => { a = S.step(M1, a, inv); b = S.step(M2, b, inv); cmp(); };
    cmp(); for (let i = 0; i < (clk ? 2500 : 2000); i++) { for (let j = 1 + rnd(3); j; j--) inv[pick(data)] ^= 1; step(); if (clk) { inv.CLK = 1; step(); inv.CLK = 0; step(); } }
    const d = (from) => L.seqDelay(lv, nand, { outsOnly: true, from }).delay, dl = clk ? d(['CLK']) : d();
    ok(bad === 0, t + ': LIB and NAND build differ in ' + bad + ' of ' + n + ' states'); const buf = LIB[t].tri ? LIB.BUF4.cost : 0; // a part that can fall silent: its way out is a BUF4, below
    ok(cost + buf === LIB[t].cost, t + ': cost ' + cost + ', LIB ' + LIB[t].cost); ok(dl === LIB[t].delay, t + ': delay ' + dl + ', LIB ' + LIB[t].delay);
    if (LIB[t].comb) ok(d(LIB[t].comb.pins) === LIB[t].comb.delay, t + ': delay from ' + LIB[t].comb.pins);
    console.log('  ' + t.padEnd(6) + LIB[t].name.padEnd(7, '　') + String(cost).padStart(4) + ' NAND' + (buf ? ' + ' + buf : '') + ', delay ' + String(dl).padStart(2) + ', ' + n + ' states: the same');
  }
  // one bit of BUF4 out of transistors: 6, and 2 for the inverted EN that all four share → 26
  const T = (id, type, s, g, d) => [[id, type], [id + '.S', s], [id + '.G', g], [id + '.D', d]], bits = [T('M1', 'PMOS', 'VDD', 'IN:A', 'na'), T('M2', 'NMOS', 'GND', 'IN:A', 'na'), T('M3', 'PMOS', 'VDD', 'IN:EN', 'ne'), T('M4', 'NMOS', 'GND', 'IN:EN', 'ne'), T('M5', 'PMOS', 'VDD', 'na', 'p'), T('M6', 'PMOS', 'p', 'ne', 'OUT:Y'), T('M7', 'NMOS', 'n', 'IN:EN', 'OUT:Y'), T('M8', 'NMOS', 'GND', 'na', 'n')];
  const comps = bits.map(([[id, type]], k) => ({ id, type, x: 100 + 100 * k, y: 300 })), net = new Map(), wires = [];
  for (const t of bits) for (const [pin, n] of t.slice(1)) { const key = E.end(pin); if (/^(IN:|OUT:|VDD|GND)/.test(n)) wires.push({ id: 'w' + wires.length, a: { comp: n, pin: 'P' }, b: key }); else if (net.has(n)) wires.push({ id: 'w' + wires.length, a: net.get(n), b: key }); else net.set(n, key); }
  const lv = { id: 't', tier: 'mos', num: 1, title: 't', mode: 'switch', rails: true, inputs: ['A', 'EN'], outputs: ['Y'], palette: ['NMOS', 'PMOS'], tests: [] };
  for (const A of [0, 1]) for (const EN of [0, 1]) { const r = SPICE.simulate(lv, { comps, wires }, { A, EN }); ok(r.outputs.Y === (EN ? String(A) : 'Z') || r.outputs.Y === (EN ? A : 'Z'), 'three-state bit A = ' + A + ', EN = ' + EN + ': ' + r.outputs.Y); }
  ok(LIB.BUF4.cost === Math.ceil((4 * 6 + 2) / 4), 'BUF4: 26 transistors are 6.5 NAND');
  console.log('  BUF4  三态门　　 26 transistors = 6.5 NAND → 7; one bit of it on the switch engine: A, or nobody');
  for (const [t, s] of Object.entries(P.SHOW)) { const all = s.left.concat(s.right).flatMap((p) => (Array.isArray(p) ? p[1] : [p])); ok(same(all.slice().sort(), LIB[t].pins.map((p) => p.name).sort()), t + ': bus pins do not cover the bit pins once'); }
  const total = MACHINE.locked.concat([]).reduce((s, c) => s + LIB[c.type].cost, 0); ok(total === 69 + 0 + 24 + 7 + 7 + 275 + 104 + 13 + 12 + 45, 'the whole machine: ' + total);
  console.log('  the whole machine without the program: ' + total + ' NAND');
}

/* ---------------------------------------------------------------- the machine */
head('Machine');
const FULL = Object.assign({ id: 'cpu-5', tier: 'cpu', num: 5, title: '', palette: [] }, MACHINE);
{
  const nets = E.machine(FULL, null, new Array(16).fill(0)); ok(!nets.e.dropped.length && !nets.conflict && nets.e.shared.length === 4, 'the board of the programs: ' + js([nets.e.dropped, nets.conflict, nets.e.shared.length]));
  const run = (M, name, n, limit) => {
    const ends = {}; let beats = 0, bad = 0; const t0 = Date.now();
    for (let p = 0; p < n; p++) {
      const w = Array.from({ length: 2 + rnd(14) }, () => (rnd(4) ? I.clean(rnd(4096)) : rnd(4096))); while (w.length < 16) w.push(rnd(3) ? 0 : rnd(4096));
      const tape = Array.from({ length: rnd(9) }, () => rnd(16)), o = { limit, loop: p % 2 === 1 }; E.reload(M, w);
      const a = E.runBoard(M, tape, o), b = I.run(w, tape, o); ends[b.end] = (ends[b.end] || 0) + 1; beats += b.count;
      const like = a.end === b.end && a.at === b.at && a.count === b.count && a.since === b.since && same(a.outs, b.outs) && a.beats.length === b.beats.length && a.beats.every((x, k) => { const y = b.beats[k]; return x.at === y.at && same(x.r, y.r) && (x.z === undefined || x.z === y.z) && same(x.out, y.out) && x.read === y.read; });
      if (!like && bad++ < 2) console.log('  DIFFERENT (' + name + ') ' + js([a.end, b.end, a.count, b.count]) + '\n' + I.source(w));
    }
    ok(bad === 0, name + ': ' + bad + ' of ' + n + ' programs differ from the interpreter');
    console.log('  ' + name + ': ' + n + ' random programs, ' + beats + ' beats, ' + bad + ' differ (' + Object.entries(ends).map(([k, v]) => k + ' ' + v).join(', ') + '), ' + ((Date.now() - t0) * 1000 / beats).toFixed(0) + ' µs per beat for both');
  };
  run(E.machine(FULL, null, new Array(16).fill(0)), 'the machine of the program levels', PROGRAMS, 60);
  const c4 = level('cpu-4'); run(E.machine(c4, c4.solution), 'the board of 「' + c4.title + '」 with the reference', PROGRAMS >> 2, 60);
  // what one instruction lights: chips that work, besides PC, ROM and CTL
  const want = { 'MOV R1,#5': 'XN XSEL XRF', 'MOV R1,R2': 'XSEL XRF', 'ADD R1,#5': 'XN XALU XSEL XRF XZ', 'SUB R1,R2': 'XALU XSEL XRF XZ', 'AND R3,#7': 'XN XALU XSEL XRF XZ', 'OR R1,R0': 'XALU XSEL XRF XZ', 'IN R3': 'IN:IN XI XSEL XRF', 'OUT #5': 'XN XOUT', 'OUT R2': 'XRF XOUT', 'JMP 7': '', 'JZ 7': 'XZ' };
  for (const [text, parts] of Object.entries(want)) {
    const w = I.asm('MOV R0,#1\nMOV R1,#2\nMOV R2,#3\nMOV R3,#4\nSUB R0,#1\n' + text), M = E.machine(FULL, null, w.concat(new Array(16 - w.length).fill(0))); let b = E.reset(M, [9]); for (let k = 0; k < 5; k++) b = E.beat(M, b);
    const lit = E.path(M, b.st, FULL, null), got = [...lit.parts].filter((x) => !['XPC', 'XROM', 'XCTL'].includes(x)).sort().join(' ');
    ok(got === parts.split(' ').filter((x) => x).sort().join(' ') && ['XPC', 'XROM', 'XCTL'].every((x) => lit.parts.has(x)), text + ' lights ' + got);
    const speak = FULL.lockedWires.filter((x) => lit.wires.has(x.id) && /X[NI]\.Y/.test(E.key(x.a))).length; ok(speak === (/#/.test(text) || text === 'IN R3' ? 1 : 0), text + ': speakers on the bus');
  }
  console.log('  ' + Object.keys(want).length + ' kinds of instruction light exactly the chips they use');
}

/* ---------------------------------------------------------------- texts */
const POS = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
const TIER5 = ['记住一位', '透明锁存器', '倒计时', '四位寄存器', '程序计数器', '两格存储器', '累加器'];   // titles that the script's tier 5 does not use
function textCheck(lv, k) {
  ok(lv.hints.length === (lv.num >= 3 ? 6 : 4), lv.id + ': hint count');
  lv.hints.forEach((h, i) => { ok(len(h) <= 100, lv.id + ' hint ' + (i + 1) + ': ' + len(h) + ' characters'); ok(!/答案|上一关|前一关/.test(h) && !POS.test(h), lv.id + ' hint ' + (i + 1) + ': a word that must not stand there: ' + h); });
  const all = [lv.goal].concat(lv.hints, (lv.tutorial || []).map((t) => t.text), lv.fact === 'script' ? [] : [lv.fact]);
  for (const s of all) { ok(!/(\S=\s)|(\s=\S)/.test(s), lv.id + ': “=” with a space on one side only: ' + s); ok(!/网络|元件/.test(s), lv.id + ': 网络 or 元件: ' + s); ok(!/[\u4e00-\u9fff][,;:?!]|[,;:?!][\u4e00-\u9fff]/.test(s.replace(/R\d,/g, '')), lv.id + ': ASCII punctuation next to Chinese: ' + s); }
  ok(len(lv.goal) <= 80 && !/[?:]/.test(lv.goal) && !POS.test(lv.goal), lv.id + ': goal (' + len(lv.goal) + ' characters)');
  for (const t of lv.tutorial || []) ok(len(t.text) <= 60 && !POS.test(t.text), lv.id + ': bubble (' + len(t.text) + '): ' + t.text);
  ok(lv.fact === 'script' || (typeof lv.fact === 'string' && len(lv.fact) <= 120), lv.id + ': fact (' + len(lv.fact) + ')');
  ok(SPICE.LEVELS === undefined || !SPICE.LEVELS.some((x) => x.id !== lv.id && x.title === lv.title), lv.id + ': title used already');
  const titles = LEVELS.slice(0, k).map((l) => l.title), ui = Object.values(STR).concat(['运行测试', '提示']);
  for (const h of lv.hints.concat((lv.tutorial || []).map((t) => t.text))) for (const q of h.match(/「[^」]+」/g) || []) { const w = q.slice(1, -1); ok(titles.includes(w) || ui.includes(w), lv.id + ': names 「' + w + '」, which is no earlier level of this tier and no button'); ok(!TIER5.includes(w), lv.id + ': a title of tier 5: ' + w); }
  // Only hints 4–6 may give away the step that hint 3 leaves.
  const shown = [lv.goal].concat(lv.hints.slice(0, 3), lv.palette.filter((t) => LIB[t]).map((t) => LIB[t].desc), lv.locked.map((x) => LIB[x.type].desc), (lv.tutorial || []).map((t) => t.text), k && LEVELS[k - 1].fact !== 'script' ? [LEVELS[k - 1].fact] : []);
  for (const g of lv.give) for (const s of shown) ok(!g.test(s || ''), lv.id + ': the step left by hint 3 is printed (' + g + '): ' + s);
  ok(typeof lv.leaves === 'string' && lv.give.length > 0, lv.id + ': the step hint 3 leaves is not named');
}

/* ---------------------------------------------------------------- drawings: nothing lies on anything else */
const geom = (t) => { const s = P.SHOW[t]; if (!s) return SPICE.partGeom(t).rect; const h = Math.max(s.left.length, s.right.length) * 20; return [-60, -h, 60, h]; };
const rect = (x) => { const g = geom(x.type); return [x.x + g[0], x.y + g[1], x.x + g[2], x.y + g[3]]; }, gap = (a, b) => Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
function layoutCheck(lv) {
  const io = Object.entries(lv.layout).map(([k, v]) => (k.startsWith('IN') ? [v.x - 58, v.y - 22, v.x + 60, v.y + 22] : [v.x - 60, v.y - 24, v.x + 56, v.y + 24])); let least = Infinity;
  for (const x of lv.program ? [answers(lv)[0]] : answers(lv)) {
    const ps = lv.locked.concat(x.circuit.comps).map((c) => { ok(c.x % 20 === 0 && c.y % 20 === 0, lv.id + ' ' + x.name + ': ' + c.id + ' off the grid'); return [c.id, rect(c)]; });
    ps.forEach(([id, r], i) => { ok(r[0] >= 20 && r[1] >= 20 && r[2] <= 980 && r[3] <= 580, lv.id + ' ' + x.name + ': ' + id + ' leaves the board'); for (const q of io) least = Math.min(least, gap(r, q)); for (const [, q] of ps.slice(i + 1)) least = Math.min(least, gap(r, q)); });
  }
  ok(least >= 20, lv.id + ': parts only ' + least + ' units apart'); return least;
}

/* ---------------------------------------------------------------- netlist */
const nets = (lv, c) => {
  const e = E.expand(lv, c), up = new Map(), f = (k) => { while (up.has(k)) k = up.get(k); return k; }, ks = new Set();
  for (const w of e.circuit.wires) { const a = E.key(w.a), b = E.key(w.b); ks.add(a); ks.add(b); const x = f(a), y = f(b); if (x !== y) up.set(y, x); }
  const g = new Map(); for (const k of ks) { const r = f(k); g.set(r, (g.get(r) || []).concat([k.replace(/^BUS\d+\.\w+/, 'BUS')])); }
  return [...g.values()].map((l) => l.sort().join(' ')).sort().join('\n');
};
function netlistCheck(lv) {
  let longest = 0, lines = 0; const head0 = E.deck(lv, null).header.replace(/^\*.*$/gm, '').replace(/^\+.*$/gm, '');
  for (const x of answers(lv)) {
    const d = E.deck(lv, x.circuit); ok(d.header.replace(/^\*.*$/gm, '').replace(/^\+.*$/gm, '').replace(/\n+/g, '\n') === head0.replace(/\n+/g, '\n'), lv.id + ' ' + x.name + ': the head changes with the circuit');
    for (const [how, text] of [['as shown', d.body], ['in small letters', d.body.toLowerCase()], ['with blanks and remarks', d.body.split('\n').map((s) => '  ' + s.replace(/ /g, '   ') + ' ; 注释').join('\n') + '\n* 完']]) {
      const r = E.parse(lv, text); if (!ok(!r.errors.length, lv.id + ' ' + x.name + ' typed back ' + how + ': ' + js(r.errors))) continue;
      ok(nets(lv, r.circuit) === nets(lv, x.circuit), lv.id + ' ' + x.name + ' typed back ' + how + ': other nets'); r.circuit.data = x.circuit.data; ok(same(E.judge(lv, r.circuit), E.judge(lv, x.circuit)), lv.id + ' ' + x.name + ' typed back ' + how + ': another verdict');
    }
    const all = (d.header + '\n' + d.body + '\n' + d.footer).split('\n'); lines = Math.max(lines, all.length); for (const s of all) longest = Math.max(longest, len(s));
  }
  return { longest, lines };
}

/* ---------------------------------------------------------------- one thing wrong: is it noticed? */
/** All circuits with one wire less, one wire moved to another pin of the player's parts, or one gate of another type. */
function mutants(lv) {
  const c = lv.solution, r = [], put = (what, f) => { const m = clone(c); f(m); r.push([what, m]); };
  c.wires.forEach((w, i) => put('without ' + E.key(w.a) + '-' + E.key(w.b), (m) => m.wires.splice(i, 1)));
  const show = (t) => P.SHOW[t] || { left: LIB[t].pins.filter((p) => p.dir === 'in').map((p) => p.name), right: [] };
  c.wires.forEach((w, i) => { const part = c.comps.find((x) => x.id === w.b.comp); if (part) for (const p of show(part.type).left.map((q) => (Array.isArray(q) ? q[0] : q))) if (p !== w.b.pin && !c.wires.some((v) => v.b.comp === w.b.comp && v.b.pin === p) && E.joins(lv, c, w.a, { comp: w.b.comp, pin: p })) put(E.key(w.b) + ' → ' + p, (m) => { m.wires[i].b.pin = p; }); });
  const TWO = ['NAND', 'AND', 'OR', 'NOR', 'XOR'];
  c.comps.forEach((x, i) => { if (TWO.includes(x.type)) for (const t of TWO) if (t !== x.type && lv.palette.includes(t)) put(x.id + ' ' + x.type + ' → ' + t, (m) => { m.comps[i].type = t; }); });
  for (let i = 0; i < c.wires.length; i++) for (let j = i + 1; j < c.wires.length; j++) { const a = c.wires[i], b = c.wires[j]; if (a.b.comp === b.b.comp || !E.joins(lv, c, a.a, b.b) || !E.joins(lv, c, b.a, a.b) || E.key(a.a) === E.key(b.a)) continue; put(E.key(a.b) + ' ↔ ' + E.key(b.b), (m) => { const t = m.wires[i].b; m.wires[i].b = m.wires[j].b; m.wires[j].b = t; }); }
  return r;
}

/* The logic of a level as one part with a truth table, and one entry of it wrong: which entries do the tests see? This says
 * more than wrong gates do: a player may build the same function in any way. */
const TABLES = {
  'cpu-1': [{ ins: ['IN:OP2.P', 'IN:OP1.P', 'IN:OP0.P'], outs: ['XALU.F1', 'XALU.F0', 'XSEL.S'], f: (x) => [x & 4 ? 0 : 1, x >> 1 & 1, x & 3 ? 0 : 1], rest: [], unseen: /^(000|011|111) |^100 F[10]$/, why: '000, 011 and 111 are no codes of this level; F1F0 do not matter while MV = 1' }],
  'cpu-3': [
    { ins: ['IN:D1.P', 'IN:D0.P'], outs: ['XR0.LD', 'XR1.LD', 'XR2.LD', 'XR3.LD'], f: (x) => [0, 1, 2, 3].map((k) => (x === k ? 1 : 0)), keep: /^X[12]$/, unseen: null },
    { ins: ['IN:NUM.P', 'IN:S1.P', 'IN:S0.P'], outs: ['XR0.EN', 'XR1.EN', 'XR2.EN', 'XR3.EN'], f: (x) => [0, 1, 2, 3].map((k) => (x === k ? 1 : 0)), keep: /^X[1345678]$/, unseen: null }],
  'cpu-4': [{ ins: ['XROM.OP3', 'XROM.OP2', 'XROM.OP1', 'XROM.OP0', 'X1.Q'], outs: ['XPC.LD'], f: (x) => [(x >> 1 & 7) === 7 && (x >> 4 || x & 1) ? 1 : 0], keep: /^X1$/, unseen: /^(000[01]|010[01]|0110|1001)[01] |^(10001|10110|10111|11101) /, list: true }],
};
function tableCheck(lv) {
  for (const T of TABLES[lv.id]) {
    const n = 1 << T.ins.length, good = Array.from({ length: n }, (_, x) => T.f(x)), keep = lv.solution.comps.filter((c) => T.keep && T.keep.test(c.id)), ids = new Set(keep.map((c) => c.id)), gone = new Set(lv.solution.comps.filter((c) => !ids.has(c.id)).map((c) => c.id));
    const wires = lv.solution.wires.filter((w) => ![w.a, w.b].some((e) => gone.has(e.comp)) && !T.outs.includes(E.key(w.b))).map((w) => ({ a: w.a, b: w.b }));
    const build = (t) => { const type = 'TAB@' + lv.id + t.map((r) => r.join('')).join(''), pin = (name, dir) => ({ name, dir }); LIB[type] = { type, name: type, mode: 'gate', cost: 0, delay: 6, hidden: true, pins: T.ins.map((_, i) => pin('I' + i, 'in')).concat(T.outs.map((_, i) => pin('O' + i, 'out'))), eval: (v) => t[v.reduce((s, b) => 2 * s + b, 0)] };
      return { comps: keep.concat([{ id: 'XT', type, x: 500, y: 300 }]), wires: wires.concat(T.ins.map((p, i) => ({ a: E.end(p), b: { comp: 'XT', pin: 'I' + i } })), T.outs.map((p, i) => ({ a: { comp: 'XT', pin: 'O' + i }, b: E.end(p) }))).map((w, i) => Object.assign({ id: 'w' + i }, w)), data: lv.solution.data }; };
    ok(E.judge(lv, build(good)).pass, lv.id + ': the right table fails'); const unseen = [];
    for (let x = 0; x < n; x++) for (let k = 0; k < T.outs.length; k++) { const t = good.map((r) => r.slice()); t[x][k] ^= 1; if (E.judge(lv, build(t)).pass) unseen.push(I.bin(x, T.ins.length) + ' ' + T.outs[k].split('.')[1].replace('S', T.outs[k] === 'XSEL.S' ? 'MV' : 'S')); }
    for (const u of unseen) ok(T.unseen && T.unseen.test(u), lv.id + ': a wrong entry is not seen: ' + u);
    console.log('  truth table ' + T.outs.map((o) => o.replace(/^X/, '')).join(' ') + ': ' + (n * T.outs.length) + ' entries, ' + unseen.length + ' of them the tests do not see' + (unseen.length ? ' (' + (T.why || unseen.join(', ')) + ')' : ''));
    if (!T.list) for (let j = 0; j < 150; j++) { const t = good.map((r) => r.map((b) => b ^ (rnd(4) ? 0 : 1))); let same = true; t.forEach((r, x) => r.forEach((b, k) => { if (b !== good[x][k] && !unseen.includes(I.bin(x, T.ins.length) + ' ' + T.outs[k].split('.')[1].replace('S', T.outs[k] === 'XSEL.S' ? 'MV' : 'S'))) same = false; })); ok(E.judge(lv, build(t)).pass === same, lv.id + ': a table with several wrong entries passes'); }
  }
}

/* ---------------------------------------------------------------- the levels */
const owned = new Set(['NOT', 'NAND', 'AND', 'OR', 'NOR', 'XOR', 'MUX', 'ALU4', 'ACC', 'DLATCH', 'DFF', 'REG4', 'CNT4']);  // what tiers 2–5 hand on and these boards use
const NEW = { 'cpu-1': ['SEL4'], 'cpu-2': ['ROM'], 'cpu-3': ['TREG4', 'BUF4', 'DEC24'], 'cpu-4': ['EX'], 'cpu-5': ['REG1'] };      // what stands on a board, or in the 零件栏, for the first time
for (const [k, lv] of LEVELS.entries()) {
  head(lv.id + ' ' + lv.title + (lv.proposal ? '  (proposal)' : ''));
  // the tests, against a source of their own
  if (lv.rows) for (const r of lv.rows) { const a = r.in.A, b = r.in.B, f = { ADD: a + b, SUB: a - b + 16, MOV: b, AND: a & b, OR: a | b }[r.say] & 15; ok(f === r.out.Y && I.BY_NAME.get(r.say).code === r.in.OP, lv.id + ': row ' + js(r)); }
  if (lv.id === 'cpu-2') { const w = E.tablesOf(lv, lv.solution).XROM, r = I.run(w, [], { limit: 8 }); lv.beats.filter((b) => b.line !== undefined && b.after.LINE <= 8).slice(0, 8).forEach((b, i) => ok(r.beats[i].r[0] === b.after.R0 && r.beats[i].at === b.line && b.say === I.show(w[i]), lv.id + ': beat ' + js(b))); ok(new Set(w.map((x) => I.split(x).name)).size >= 5, lv.id + ': all kinds of lines'); }
  if (lv.id === 'cpu-3') { const w = I.asm(lv.beats.map((b) => b.say).join('\n')), r = I.run(w, [], { limit: w.length }); ok(lv.beats.length === 10, 'ten moves, as the script says'); lv.beats.forEach((b, i) => { const x = I.split(w[i]), at = r.beats[i]; ok(b.before.BUS === at.r[x.d] && b.in.NUM === (x.num ? 1 : 0) && b.in.D1 * 2 + b.in.D0 === x.d && (x.num ? b.in.N === x.n : b.in.S1 * 2 + b.in.S0 === x.s && b.in.N !== b.before.BUS), lv.id + ': beat ' + js(b)); }); }
  if (lv.tapes && !lv.program) for (const t of lv.tapes) { const r = I.run(lv.data.XROM, t.tape, { expect: t.expect }); ok(r.end === 'done' && r.reads === t.tape.length, lv.id + ': tape ' + t.name + ' ' + r.end); }
  if (lv.id === 'cpu-5') ok(same(lv.tapes[0].expect, new Array(20).fill(5).concat([9])), 'twenty chairs and the door');
  const fn = { 'cpu-6': (a, b) => a * b, 'cpu-7': (a, b) => { for (let d = 8; ; d--) if (a % d === 0 && b % d === 0) return d; } }[lv.id];
  if (fn) for (const t of lv.tapes) t.expect.forEach((x, i) => ok(x === fn(t.tape[2 * i], t.tape[2 * i + 1]) && x < 16, lv.id + ': ' + t.tape[2 * i] + ' ' + t.tape[2 * i + 1] + ' → ' + x));
  if (lv.every) {
    const [lo, hi, fits] = lv.id === 'cpu-6' ? [0, 15, (a, b) => a * b < 16] : [1, 8, () => true], want = []; for (let a = lo; a <= hi; a++) for (let b = lo; b <= hi; b++) if (fits(a, b)) want.push([a, b, fn(a, b)]);
    ok(same(want, lv.every.tapes.map((t) => t.tape.concat(t.expect))), lv.id + ': the pairs that are tried after the tapes');
    const most = Math.max(...lv.every.tapes.map((t) => I.run(lv.solution.data.XROM, t.tape, { expect: t.expect }).count)), only = lv.wrong.filter((w) => E.judge(lv, w.circuit, { tapesOnly: true }).pass);
    ok(most * 2 < lv.limit, lv.id + ': a pair takes ' + most + ' beats of ' + lv.limit); for (const w of only) ok(E.judge(lv, w.circuit).extra, lv.id + ': “' + w.why + '” is right on the tapes and not caught');
    console.log('  after the tapes, ' + want.length + ' pairs more (' + lv.every.what + '), at most ' + most + ' beats each' + (only.length ? '; wrong programs that only they catch: ' + only.length : ''));
  }
  // reference
  const r = E.judge(lv, lv.solution), m = lv.program ? null : E.metrics(lv, lv.solution);
  ok(r.pass, lv.id + ': the reference fails ' + js(r)); ok(starsOf(lv, lv.solution, r) === 3, lv.id + ': the reference has ' + starsOf(lv, lv.solution, r) + ' stars');
  ok(lv.program ? r.words === lv.par.words && r.beats === lv.par.beats : m.cost === lv.par.cost && m.delay === lv.par.delay, lv.id + ': par ' + js(lv.par) + ', reference ' + js(lv.program ? r : m));
  console.log('  reference: ' + (lv.program ? r.words + ' instructions, ' + r.beats + ' beats' : 'cost ' + m.cost + ', delay ' + m.delay + ', ' + m.parts + ' parts, ' + m.wires + ' wires') + ', ★★★');
  // wrong answers and other ways
  ok(lv.wrong.length >= 3, lv.id + ': fewer than 3 wrong answers');
  for (const w of lv.wrong) { const v = E.judge(lv, w.circuit); ok(!v.pass, lv.id + ': passes: ' + w.why); const s = SAY.verdict(lv, w.circuit, v); ok(s.length > 6 && !/undefined|NaN|null|\{|\[object/.test(s), lv.id + ': ' + s); ok(!E.expand(lv, w.circuit).dropped.length, lv.id + ': a wire of “' + w.why + '” does not fit'); console.log('    wrong “' + w.why + '” → ' + s); }
  for (const x of lv.extras) { const v = E.judge(lv, x.circuit), s = starsOf(lv, x.circuit, v); ok(v.pass && s === x.stars, lv.id + ': “' + x.name + '” should earn ' + x.stars + ', earns ' + s); console.log('    also “' + x.name + '”: ' + (lv.program ? v.words + ' instructions, ' + v.beats + ' beats' : 'cost ' + E.metrics(lv, x.circuit).cost + ', delay ' + E.metrics(lv, x.circuit).delay) + ' → ' + '★'.repeat(s)); }
  for (const x of answers(lv)) for (const c of x.circuit.comps) ok(lv.palette.includes(c.type), lv.id + ': “' + x.name + '” uses ' + c.type);
  if (lv.program) for (const x of answers(lv)) { ok(same(E.judge(lv, x.circuit), E.judge(lv, x.circuit, { quick: true })), lv.id + ' “' + x.name + '”: board and interpreter disagree'); for (const w of x.circuit.data.XROM) ok(!w || lv.palette.includes(I.split(w).name), lv.id + ' “' + x.name + '” uses ' + I.show(w)); }
  // what the player has
  (NEW[lv.id] || []).forEach((t) => owned.add(t)); for (const t of lv.palette.filter((x) => !lv.program).concat(lv.locked.map((c) => c.type))) ok(owned.has(t), lv.id + ': ' + t + ' is not owned yet'); (lv.unlocks || []).forEach((t) => owned.add(t));
  // one thing wrong
  if (!lv.program) {
    const pass = mutants(lv).filter(([, c]) => E.judge(lv, c).pass), n = mutants(lv).length, allowed = lv.same || [];
    for (const [what] of pass) ok(allowed.some((x) => x.re.test(what)), lv.id + ': one thing wrong is not noticed: ' + what);
    console.log('  one wire or gate wrong: ' + n + ' circuits, ' + (n - pass.length) + ' fail' + (pass.length ? '; the same machine: ' + pass.map((x) => x[0]).join('; ') : ''));
  } else {
    const w = lv.solution.data.XROM; let n = 0, pass = 0, better = 0, late = 0;
    for (let i = 0; i < w.length; i++) for (let x = 0; x < 4096; x++) { if (I.clean(x) !== x || x === w[i]) continue; const a = w.slice(); a[i] = x; const v = E.judge(lv, { comps: [], wires: [], data: { XROM: a } }, { quick: true }); n++; if (v.extra) late++; if (v.pass) { pass++; if (v.words <= lv.par.words && v.beats <= lv.par.beats && v.words + v.beats < lv.par.words + lv.par.beats) better++; } }
    ok(better === 0, lv.id + ': ' + better + ' programs with one other line are better than par'); console.log('  one line changed: ' + n + ' programs, ' + (n - pass) + ' fail' + (late ? ' (' + late + ' of them only after the tapes)' : '') + ', ' + pass + ' still right, none better than par');
  }
  if (TABLES[lv.id]) tableCheck(lv);
  if (lv.open) { const w = lv.solution.data.XROM[3]; let pass = []; for (let b = 0; b < 12; b++) { const c = clone(lv.solution); c.data.XROM[3] = w ^ (1 << b); if (E.judge(lv, c).pass) pass.push(b); } ok(same(pass, [4, 5]), lv.id + ': one of the twelve switches wrong, not noticed: ' + pass); console.log('  one switch of the twelve wrong: 10 of 12 fail (S1 and S0 do nothing beside a number, and the card says so)'); }
  // order of parts and wires
  for (let j = 0; j < 12; j++) { const c = clone(lv.program ? { comps: [], wires: [] } : lv.solution), mix = (a) => { for (let i = a.length - 1; i > 0; i--) { const q = rnd(i + 1); [a[i], a[q]] = [a[q], a[i]]; } return a; }; c.data = lv.solution.data; mix(c.comps); mix(c.wires).forEach((w) => { if (rnd(2)) { const t = w.a; w.a = w.b; w.b = t; } }); const l2 = Object.assign({}, lv, { locked: mix(lv.locked.slice()), lockedWires: mix(lv.lockedWires.slice()) }); ok(same(E.judge(l2, c), r), lv.id + ': the order of parts matters'); if (!lv.program) ok(same([E.metrics(l2, c).cost, E.metrics(l2, c).delay], [m.cost, m.delay]), lv.id + ': cost or delay depend on the order'); }
  // garbage
  if (!lv.program) {
    let worst = 0;
    for (let j = 0; j < 250; j++) {
      const comps = Array.from({ length: rnd(9) }, (_, i) => ({ id: 'X' + (i + 1), type: pick(lv.palette), x: 200, y: 200 })), pins = E.boardNets(lv, { comps, wires: [] }).nets.flatMap((n) => n.pins), wires = [];
      for (let i = rnd(26); i > 0; i--) { const a = pick(pins), b = pick(pins); wires.push({ id: 'w' + i, a: { comp: a.comp, pin: a.pin }, b: { comp: b.comp, pin: b.pin } }); }
      const c = { comps, wires, data: { XROM: Array.from({ length: 16 }, () => rnd(4096)) } }; let v = null, t0 = Date.now(); try { v = E.judge(lv, c); E.metrics(lv, c); E.deck(lv, c); if (!v.pass) { const s = SAY.verdict(lv, c, v); ok(!/undefined|NaN|null|\{/.test(s), lv.id + ' garbage: ' + s); } } catch (e) { ok(false, lv.id + ' garbage ' + j + ': ' + e.message); } worst = Math.max(worst, Date.now() - t0);
    }
    ok(worst < 400, lv.id + ': garbage takes ' + worst + ' ms');
  }
  const least = layoutCheck(lv), nl = netlistCheck(lv); textCheck(lv, k);
  const t = ms(() => E.judge(lv, lv.solution)); ok(t < 60, lv.id + ': a verdict takes ' + t.toFixed(1) + ' ms');
  console.log('  board: ≥ ' + least + ' units between parts; netlist: ≤ ' + nl.lines + ' lines, longest ' + nl.longest + ' characters, typed back in 3 ways the same; verdict in ' + t.toFixed(1) + ' ms');
}

/* ---------------------------------------------------------------- typed by hand, and typed wrong */
head('Netlist typed by hand');
{
  const lv = level('cpu-4'), text = '* 我的跳转\nXL z cal zs DLATCH\nXJ OP1 OP0 j AND   ; 后两位\nXK OP2 j jump AND\nXA jump OP3 a NAND\nXB jump zs b NAND\nXC a b LD NAND\nV1 N[3:0] D[3:0]', r = E.parse(lv, text);
  ok(!r.errors.length && E.judge(lv, r.circuit).pass && starsOf(lv, r.circuit, { pass: true }) === 3, 'cpu-4 by hand: ' + js(r.errors));
  const bad = [['X1 A B Y AND2', 'part'], ['X1 Z CAL ZS CNT4', 'part'], ['X1 Z CAL AND', 'nodes'], ['X1 N[3:0] CAL Q DLATCH', 'width'], ['XPC Z CAL Q DLATCH', 'name'], ['X1 Z CAL Q DLATCH\nX1 Q OP3 Y AND', 'name'], ['V1 N[3:0] LD DC 0', 'width'], ['V1 N[3:0] D[3:0] DC 5', 'form'], ['R1 Z LD 100', 'form'], ['hello', 'form']];
  for (const [t, k] of bad) { const e = E.parse(lv, t).errors; ok(e.length === 1 && e[0].kind === k, 'typed “' + t.replace(/\n/g, ' / ') + '”: ' + js(e)); const m = E.parseText(lv, t).errors[0].message; ok(/[\u4e00-\u9fff]/.test(m) && !/undefined|NaN|\{/.test(m), m); }
  // what does not fit is left out and never throws: a bus on a single pin, a pin that is not there, a part that is not there
  const odd = { comps: [{ id: 'X1', type: 'AND', x: 0, y: 0 }], wires: ['XROM.N-X1.A', 'X9.Y-X1.B', 'X1.Q-XPC.LD', 'IN:IN.P-XPC.LD'].map((w, i) => ({ id: 'w' + i, a: E.end(w.split('-')[0]), b: E.end(w.split('-')[1]) })) }; ok(E.expand(lv, odd).dropped.length === 4 && !E.judge(lv, odd).pass, 'wires that do not fit');
  console.log('  the jump logic written by hand gets ★★★; ' + bad.length + ' errors named');
}

/* ---------------------------------------------------------------- the longest run */
head('The longest run');
{
  const w = I.asm('MOV R0,#0\nMOV R1,#0\nMOV R2,#0\na: ADD R0,#1\nJZ b\nJMP a\nb: ADD R1,#1\nJZ c\nJMP a\nc: ADD R2,#1\nJMP a'), lv = level('cpu-7'), c = { comps: [], wires: [], data: { XROM: w } }, v = E.judge(lv, c), t = ms(() => E.judge(lv, c));
  ok(v.end === 'limit' && v.beat === 400, 'the program that counts for ever: ' + js(v)); ok(t < 100, 'the longest run takes ' + t.toFixed(1) + ' ms'); console.log('  a program that counts and never reports: stopped after ' + v.beat + ' beats, ' + t.toFixed(1) + ' ms: ' + SAY.verdict(lv, c, v));
}

/* ---------------------------------------------------------------- the work of a finger */
head('By hand');
{
  // hardware: parts, wires, and how many wires a board without thick ones would have more. Programs: one tap for a card, one for
  // every register that is not what the fresh card says, one for each step of the number (it wraps: 0 − 1 = 15), one to aim a jump
  const wide = (lv, w) => { const t = E.typeOf(lv, lv.solution); return E.bitsOf(lv, t, w.a).length === 4 ? 3 : 0; }, more = (lv, l) => l.reduce((s, w) => s + wide(lv, w), 0);
  for (const lv of LEVELS) {
    if (!lv.program) { const c = lv.solution, on = lv.open ? lv.open.XROM.reduce((s, k) => s + [...I.bin(c.data.XROM[k], 12)].filter((b) => b === '1').length, 0) : 0;
      ok(c.comps.length <= 8 && c.wires.length <= 24, lv.id + ': too much to place'); console.log('  ' + lv.id + ': ' + c.comps.length + ' parts, ' + c.wires.length + ' wires' + (on ? ', ' + on + ' switches' : '') + '; without thick wires ' + more(lv, c.wires) + ' drags more, and ' + more(lv, lv.lockedWires) + ' more lines on the fixed board'); continue; }
    const w = lv.solution.data.XROM; let a = [], regs = 0, steps = 0, aims = 0;
    w.forEach((x, i) => {
      const name = I.split(x).name, f = I.fresh(a, i, name), p = I.split(f), q = I.split(x); ok(p.name === name && (I.isJump(f) || I.clean(f) === f), lv.id + ': a fresh ' + name + ' is ' + I.show(f));
      if (I.isJump(x)) aims++; else { if (name !== 'OUT' && p.d !== q.d) regs++; if (name !== 'IN') { if (q.num) { const d = (q.n - (p.num ? p.n : 0) + 16) & 15; steps += p.num ? Math.min(d, 16 - d) : Math.max(1, Math.min(d, 16 - d)); } else if (p.num || p.s !== q.s) regs++; } }
      a = I.put(a, i, x);
    });
    ok(same(a, w), lv.id + ': entered card by card'); console.log('  ' + lv.id + ': ' + w.length + ' cards, ' + regs + ' registers, ' + steps + ' steps of a number, ' + aims + ' targets: ' + (w.length + regs + steps + aims) + ' taps');
  }
  console.log('  the machine of the programs: ' + MACHINE.lockedWires.length + ' lines instead of ' + (MACHINE.lockedWires.length + more(level('cpu-5'), MACHINE.lockedWires)));
}

/* ---------------------------------------------------------------- tutorials: every step can be done, and the reference stays reachable */
head('Tutorials');
for (const lv of LEVELS.filter((l) => l.tutorial)) {
  const comps = [], ref = new Set(lv.solution.wires.map((w) => [E.key(w.a), E.key(w.b)].sort().join('-'))); let words = [];
  for (const [i, t] of lv.tutorial.entries()) {
    const at = lv.id + ' bubble ' + (i + 1), tg = /^(palette|pin|comp|input|output|card|line|rom):(.+)$/.exec(t.target || '');
    ok(/^(next|wired|ran|passed|placed:\w+|wire:.+|data:\w+\.\d+|work:line:\d+:\w+|work:word:\d+:.+|stepped:\d+)$/.test(t.until), at + ': until ' + t.until);
    if (tg && tg[1] === 'pin') ok(lv.locked.concat(comps).some((c) => c.id === tg[2].split('.')[0]), at + ': points at ' + t.target);
    if (tg && tg[1] === 'comp') ok(lv.locked.concat(comps).some((c) => c.id === tg[2]), at + ': points at ' + t.target);
    if (tg && (tg[1] === 'palette' || tg[1] === 'card')) ok(SPICE.LEVELS.find((l) => l.id === lv.id).palette.includes(tg[2]), at + ': ' + t.target);
    if (tg && (tg[1] === 'input' || tg[1] === 'output')) { const list = tg[1] === 'input' ? lv.inputs : lv.outputs; ok(list.includes(tg[2]) || lv.groups.some((g) => g.name === tg[2] && list.includes(g.bits[0])), at + ': ' + t.target); }
    let q = /^placed:(\w+)$/.exec(t.until); if (q) comps.push({ id: 'X' + (comps.length + 1), type: q[1] });
    q = /^wire:(.+)$/.exec(t.until); if (q) ok(ref.has(q[1].split('-').sort().join('-')), at + ': a wire the reference does not have: ' + q[1]);
    q = /^work:word:(\d+):(.+)$/.exec(t.until); if (q) words[+q[1]] = I.asm(q[2])[0];
  }
  console.log('  ' + lv.id + ': ' + lv.tutorial.length + ' bubbles');
}
{ // cpu-5: what the bubbles have the player write (three rounds) runs and reports three fives and the door
  const lv = level('cpu-5'), w = I.asm('MOV R2,#3\nagain: OUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9'), r = I.run(w, [], { limit: 100, expect: [5, 5, 5, 9] }); ok(r.end === 'done', 'the program of the bubbles'); ok(!E.judge(lv, { comps: [], wires: [], data: { XROM: w } }).pass, 'the bubbles solve the level'); }

/* ---------------------------------------------------------------- what the hints claim */
head('Claims of the hints');
{
  const code = (n) => I.BY_NAME.get(n).code, bit = (n, k) => code(n) >> k & 1, five = ['ADD', 'SUB', 'MOV', 'AND', 'OR'];
  ok(five.every((n) => code(n) < 8), 'cpu-1 hint 1: the first bit is 0'); ok(['ADD', 'SUB'].every((n) => !bit(n, 2)) && ['AND', 'OR'].every((n) => bit(n, 2)) && ['SUB', 'OR'].every((n) => bit(n, 1)) && ['ADD', 'AND'].every((n) => !bit(n, 1)), 'cpu-1 hint 2');
  const A = [9, 5], alu = (f1, f0) => { const o = LIB.ALU4.eval([f1, f0].concat([3, 2, 1, 0].map((k) => A[0] >> k & 1), [3, 2, 1, 0].map((k) => A[1] >> k & 1))); return LIB.ALU4.pins.filter((p) => p.dir === 'out').reduce((s, p, i) => (/^Y/.test(p.name) ? s * 2 + o[i] : s), 0); };
  ok(same([alu(0, 0), alu(0, 1), alu(1, 0), alu(1, 1)], [9 & 5, 9 | 5, 14, 4]), 'cpu-1 hint 2: 00 与 01 或 10 加 11 减');
  for (let a = 0; a < 16; a++) { const r = I.run(level('cpu-6').solution.data.XROM, [a, 0], { expect: [0] }); ok(r.end === 'done' && r.beats.filter((b) => b.name === 'ADD').length === 16, 'cpu-6 hint 3: b = 0 goes round sixteen times, a = ' + a); }
  for (let a = 1; a <= 8; a++) for (let b = 1; b <= 8; b++) if (a !== b) ok(((a - b) & 8) === (a < b ? 8 : 0), 'cpu-7 hint 2: ' + a + ' − ' + b);
  for (let a = 1; a <= 8; a++) for (let b = 1; b <= 8; b++) ok(I.run(level('cpu-7').solution.data.XROM, [a, b], { expect: [level('cpu-7').tapes.length ? ((x, y) => { while (y) [x, y] = [y, x % y]; return x; })(a, b) : 0] }).end === 'done', 'cpu-7: ' + a + ', ' + b);
  for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) ok(I.run(level('cpu-6').solution.data.XROM, [a, b], { expect: [a * b & 15] }).end === 'done', 'cpu-6: ' + a + ', ' + b);
  console.log('  codes, ALU table, sixteen rounds for b = 0, the sign of a − b; the references of cpu-6 and cpu-7 are right for all pairs (256 and 64)');
}

/* ---------------------------------------------------------------- one beat in one line, and the bus of cpu-3 */
head('What a beat says');
{
  // read the sentence back with a second, simple arithmetic; it must fit into one line of a phone (295 px at 12.5 px)
  const seen = new Set(), wide = (s) => [...s].reduce((n, c) => n + (/[\u2e80-\uffef]/.test(c) ? 12.5 : 7.5), 0); let longest = ['', 0], n = 0;
  for (let w = 0; w < 4096; w++) for (let k = 0; k < 6; k++) {
    const x = I.split(w), some = () => (k === 5 && !rnd(3) ? ['X', 0, 1, 'X'] : rnd(16)), r = [some(), some(), some(), some()], z = rnd(2);
    const b = one(w, r, z, 7), m = SAY.beat(w, { r, z }, { r: b.r, z: b.z, read: b.read, next: 1 }), known = r.every((v) => typeof v === 'number'); n++;
    ok(m && !/undefined|NaN|\{|null/.test(m), I.show(w) + ': ' + m); if (wide(m) > longest[1]) longest = [m, wide(m)];
    if (!known) { ok(!/X/.test(m), m); continue; }
    let q, right = false;
    if ((q = /^R(\d) ← (\d+) \+ (\d+) = (\d+)(?:，去掉 16 剩 (\d+))?，Z = ([01])$/.exec(m))) { const sum = +q[2] + +q[3], v = q[5] === undefined ? +q[4] : +q[5]; right = x.name === 'ADD' && +q[4] === sum && (sum > 15) === (q[5] !== undefined) && v === sum % 16 && v === b.r[+q[1]] && +q[6] === +!v; }
    else if ((q = /^R(\d) ← (\d+) − (\d+) (?:= (\d+)|不够减，借 16 得 (\d+))，Z = ([01])$/.exec(m))) { const v = +(q[4] === undefined ? q[5] : q[4]); right = x.name === 'SUB' && (+q[2] < +q[3]) === (q[5] !== undefined) && +q[3] + v === +q[2] + (q[5] === undefined ? 0 : 16) && v === b.r[+q[1]] && +q[6] === +!v; }
    else if ((q = /^R(\d) ← ([01]{4}) (与|或) ([01]{4}) = ([01]{4})，Z = ([01])$/.exec(m))) { const bit = [...q[5]].every((c, i) => +c === (q[3] === '与' ? Math.min(+q[2][i], +q[4][i]) : Math.max(+q[2][i], +q[4][i]))); right = x.name === (q[3] === '与' ? 'AND' : 'OR') && bit && parseInt(q[5], 2) === b.r[+q[1]] && +q[6] === +(q[5] === '0000'); }
    else if ((q = /^R(\d) ← (?:R(\d) = )?(\d+)$/.exec(m))) right = x.name === 'MOV' && b.r[+q[1]] === +q[3] && (q[2] === undefined || r[+q[2]] === +q[3]);
    else if ((q = /^R(\d) ← 纸带上的 (\d+)$/.exec(m))) right = x.name === 'IN' && b.r[+q[1]] === +q[2] && +q[2] === 7;
    else if ((q = /^报出 (?:R(\d) = )?(\d+)$/.exec(m))) right = x.name === 'OUT' && +q[2] === b.out && (q[1] === undefined || r[+q[1]] === +q[2]);
    else if ((q = /^(?:Z = 1，)?跳到第 (\d+) 行$/.exec(m))) right = b.to === +q[1] && (x.name === 'JZ') === m.startsWith('Z');
    else if (/^Z = 0，不跳，接着念第 1 行$/.test(m)) right = x.name === 'JZ' && b.to === null;
    else if (m === STR['ui.beat.say.nop']) right = w === 0;
    ok(right, I.show(w) + ' with ' + js(r) + ' Z ' + z + ': ' + m); seen.add(x.name + (x.num ? '#' : '') + (/去掉|不够|Z = 1，跳/.test(m) ? '!' : ''));
  }
  ok(longest[1] <= 295, 'too long for a phone: ' + longest[0] + ' (' + longest[1] + ' px)'); ok(seen.size >= 20, 'kinds of sentences: ' + [...seen].join(' '));
  ok(SAY.beat(I.asm('JZ 4')[0], { r: I.X4.map(() => I.X4), z: 'X' }, { r: [], z: 'X' }) === STR['ui.beat.say.lost'], 'a jump that cannot be decided');
  // the readings beside the twelve switches: they name exactly what the machine reads, in the 90 px a phone has for them
  const what = { ADD: '加', SUB: '减', AND: '与', OR: '或', MOV: '搬', IN: '收', OUT: '报' };
  for (let w = 0; w < 4096; w++) {
    const f = SAY.fields(w), x = I.split(w), m = I.show(I.clean(w)), regs = m.match(/R\d/g) || [], jump = /^J/.test(m);
    ok(f.length === 3 && f.every((s) => s && wide(s) <= 90), I.show(w) + ': ' + f.join(' | '));
    ok(w === 0 || (jump ? f[0] === (m.startsWith('JZ') ? '零则跳' : '跳') : f[0].startsWith(what[m.split(' ')[0]])), m + ': ' + f[0]);
    ok(w === 0 || same((f[1].match(/R\d/g) || []), regs), m + ': ' + f[1]); ok(f[2] === (jump ? '第 ' + x.n + ' 行' : /#/.test(m) ? m.split('#')[1] : '用不着'), m + ': ' + f[2]);
  }
  // the ten steps of cpu-3 on the reference, and the clash of its first wrong circuit
  const lv = level('cpu-3'), look = (c, k) => { const M = E.machine(lv, c), go = (v) => { st = st ? S.step(M, st, E.inputBits(lv, v)) : S.powerOn(M, E.inputBits(lv, v)); }; let st = null; for (const b of lv.beats.slice(0, k)) { go(b.in); go(Object.assign({}, b.in, { CLK: 1 })); go(b.in); } go(lv.beats[k].in); const bits = E.ioBits(lv, 'OUT:BUS').map((e) => E.at(M, st, e.comp, e.pin)), cl = E.clashes(M, st); return SAY.step(k, lv.beats[k].say, bits.every((b) => b === 'Z') ? 'Z' : bits.some((b) => b !== 0 && b !== 1) ? null : bits.reduce((s, b) => 2 * s + b, 0), 2 * lv.beats[k].in.D1 + lv.beats[k].in.D0, cl.length ? cl[0].by : []); };
  lv.beats.forEach((b, k) => ok(look(lv.solution, k) === '第 ' + (k + 1) + ' 步 ' + b.say + '：总线上是 ' + b.before.BUS + '，R' + (2 * b.in.D1 + b.in.D0) + ' 要收下它', look(lv.solution, k)));
  const talk = lv.beats.map((b, k) => look(lv.wrong[0].circuit, k)); ok(talk.some((m) => /^信号撞车了：R\d 和 X\d 同时往总线上送数$/.test(m)), js(talk));
  ok(/没有人说话/.test(look({ comps: [], wires: [] }, 0)), 'an empty board is silent: ' + look({ comps: [], wires: [] }, 0));
  console.log('  ' + n + ' beats read back with a second arithmetic, ' + seen.size + ' kinds; the longest: ' + longest[0] + ' (' + longest[1] + ' of 295 px)');
}
/** One beat of word w from registers r and Z z, with `next` on the tape (run() can only start from power-on). */
function one(w, r, z, next) {
  const x = I.split(w), a = x.num ? x.n : r[x.s], b = { r: r.slice(), z, out: null, read: null, to: null };
  switch (x.name) { case 'MOV': b.r[x.d] = a; break; case 'IN': b.read = b.r[x.d] = next; break; case 'OUT': b.out = a; break; case 'JMP': b.to = x.n; break; case 'JZ': if (z === 1) b.to = x.n; break; default: { const q = I.alu(x.name, r[x.d], a); b.r[x.d] = q[0]; b.z = q[1]; } }
  return b;
}

/* ---------------------------------------------------------------- strings */
head('Strings');
{
  const zh = {}; for (const m of require('fs').readFileSync(require('path').join(__dirname, '../../src/i18n/zh-CN.js'), 'utf8').matchAll(/^\s*'([\w.-]+)':/gm)) zh[m[1]] = 1;
  ok(Object.keys(zh).length > 200, 'the game’s strings were not read');
  for (const [k, s] of Object.entries(STR)) { ok(!(k in zh), 'the game has ' + k + ' already'); ok(!/[\u4e00-\u9fff][,;:?!]|[,;:?!][\u4e00-\u9fff]/.test(s), k + ': ASCII punctuation: ' + s); ok(!/网络|元件|答案不|上一关/.test(s), k + ': ' + s); }
  for (const f of I.FORMS) ok(STR['asm.' + f.name] && STR['asm.' + f.name + '.desc'], 'no words for ' + f.name);
  for (const t of CARDS) { ok(LIB[t].desc && len(LIB[t].desc) <= 80 && !POS.test(LIB[t].desc) && !/(\S=\s)|(\s=\S)/.test(LIB[t].desc), t + ': card text (' + len(LIB[t].desc || '') + '): ' + LIB[t].desc); }
  console.log('  ' + Object.keys(STR).length + ' new strings, none in the game yet; ' + CARDS.length + ' part cards');
}

console.log('\n' + count + ' checks, ' + (failures ? failures + ' FAILED' : 'all pass'));
process.exit(failures ? 1 : 0);
