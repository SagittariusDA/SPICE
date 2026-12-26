/* SPICE — tools/design-v20/check.js: proves tier 10 (fpga-1 … fpga-4). node tools/design-v20/check.js  (-v: the numbers)
 *
 * Loads the engines, the strings and the four level files, not src/levels.js: the tier is registered in text/story.zh-CN.json only
 * in the tree where the game is put together. In a tree that has it, nothing here changes. Exit code 0: everything holds. */
'use strict';
const path = require('path'), ROOT = path.join(__dirname, '..', '..'), src = (f) => path.join(ROOT, 'src', f), VERBOSE = process.argv.includes('-v');
require(src('i18n/zh-CN.js')); require(src('i18n/zh-CN/fpga.js')); require(src('i18n.js'));
const SPICE = globalThis.SPICE;
require(src('levels/_lib.js')); SPICE._levelDefs = SPICE._levelDefs || [];
['fabric', 'storm'].forEach((k) => require(src('stages/' + k + '-engine.js')));
[1, 2, 3, 4].forEach((n) => require(src('levels/fpga-' + n + '.js')));
const X = require('./search.js');

let good = 0; const bad = [];
const ok = (c, m) => { if (c) good++; else bad.push(m); };
const say = (...a) => { if (VERBOSE) console.log(...a); };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b), len = (s) => [...s].length;
const engines = SPICE._stageEngines || {}, engineOf = (l) => (SPICE.Stage && SPICE.Stage.engine ? SPICE.Stage.engine(l.stage) : engines[l.stage]);
const LEVELS = SPICE._levelDefs.filter((l) => l.tier === 'fpga'), L = (id) => LEVELS.find((l) => l.id === id);
/** The key of the sentence that f() gives, instead of its words. (The names of the pictures stay words: the text that is read uses them.) */
function keyOf(f) { const t = SPICE.I18N.t; SPICE.I18N.t = (k, v) => (/^fpga\.(pic|text|cell|board|stroke|say|and|sep|slice|formula)\b/.test(k) && !/^fpga\.slices/.test(k) ? t(k, v) : k); try { return (f() || '').replace(/^fpga\./, ''); } finally { SPICE.I18N.t = t; } }

// ------------------------------------------------------------------ every level: fields, texts, reference, other answers, wrong answers
ok(LEVELS.length === 4, 'four levels');
const FORBIDDEN = /元件|网络|答案|左边|右边|上面|下面|顶部|底部|旁边|中间的|上一关|undefined|\{|\}/;
const BOTH = (s) => !/[^\s]=\s|\s=[^\s]/.test(s);                        // = with a space on both sides or on none
const UI = new Set(['运行测试', '真值表', '网表', '提示', '目标', '任务', '撤销', '清空', '说明', '下一步'].concat(Object.keys(SPICE.I18N_ZH).filter((k) => /^fpga\./.test(k)).map((k) => SPICE.I18N_ZH[k])));
const text = (where, s, max) => {
  for (const [, q] of s.matchAll(/「([^」]*)」/g)) ok(UI.has(q), where + ': 「' + q + '」 is not a word on the screen');
  ok(typeof s === 'string' && s.length > 0, where + ': empty'); ok(len(s) <= max, where + ': ' + len(s) + ' characters, ' + max + ' allowed');
  const m = FORBIDDEN.exec(s); ok(!m, where + ': says ' + (m && m[0])); ok(BOTH(s), where + ': spaces around ='); ok(!(/error/.test(where) ? /[?!;]/ : /[?!;,]/).test(s), where + ': ASCII punctuation');   // (a refused line shows how it is written)
  ok((s.match(/「/g) || []).length === (s.match(/」/g) || []).length && (s.match(/“/g) || []).length === (s.match(/”/g) || []).length, where + ': quotes do not close');
};
LEVELS.forEach((l, i) => {
  const e = engineOf(l), W = l.id;
  ok(l.id === 'fpga-' + (i + 1) && l.num === i + 1 && l.mode === 'stage' && !!e && l.unlocks === null, W + ': fields');
  text(W + ' title', l.title, 12); text(W + ' goal', l.goal, 60); ok(!/:/.test(l.goal), W + ': the goal has an ASCII colon');
  ok(l.hints.length === 6, W + ': six hints'); l.hints.forEach((h, k) => text(W + ' hint ' + (k + 1), h, 100)); l.tutorial.forEach((b, k) => text(W + ' bubble ' + (k + 1), b.text, 60));
  ok(l.tutorial.length >= 2 && l.tutorial.every((b) => b.target && /^(next|ran|work:\w+)$/.test(b.until)), W + ': bubbles');

  // the start fails, the reference has three stars, par is what the file says
  const start = e.empty(l), t0 = process.hrtime.bigint(), r = e.judge(l, l.solution), ms = Number(process.hrtime.bigint() - t0) / 1e6;
  ok(!e.judge(l, start).passed, W + ': the start passes'); ok(r.passed && r.stars === 3, W + ': the reference has ' + r.stars + ' stars: ' + r.message);
  ok(r.metrics.size <= l.par.size && r.metrics.speed <= l.par.speed, W + ': the reference is over par'); ok(r.rows.length >= l.tests.length && r.rows.every((x) => x.ok), W + ': rows of the reference');
  ok(ms < 50, W + ': judging takes ' + ms.toFixed(1) + ' ms');
  const st = e.stars(l); ok(st.length === 2 && st.every((s) => s.label.includes(String(s.limit)) && s.name && !/fpga\./.test(s.label + s.name)), W + ': star lines');
  const frozen = JSON.stringify(l.start); e.judge(l, start); e.text(l, start); ok(JSON.stringify(l.start) === frozen && same(e.empty(l), l.start), W + ': the start is touched');
  say('\n' + W + ' ' + l.title + '  par ' + JSON.stringify(l.par) + '  reference ' + JSON.stringify(r.metrics) + '  judged in ' + ms.toFixed(1) + ' ms');

  // other answers: at least one that is not the reference, with the stars the file says
  ok(l.also.length >= 1, W + ': no second answer');
  l.also.forEach((a) => { const x = e.judge(l, a.work); ok(x.passed && x.stars === a.stars, W + ': “' + a.why + '” has ' + x.stars + ' stars, not ' + a.stars + ': ' + x.message); say('  other ' + '★'.repeat(x.stars) + ' ' + JSON.stringify(x.metrics) + ' ' + a.why); });
  ok(l.also.some((a) => a.stars < 3), W + ': no answer below three stars, the par says nothing');

  // wrong answers: they fail, with their sentence, and the sentence has no hole
  ok(l.wrong.length >= 4, W + ': wrong answers');
  l.wrong.forEach((w) => {
    const x = e.judge(l, w.work), key = keyOf(() => e.judge(l, w.work).message);
    ok(!x.passed && x.stars === 0 && x.at != null && !x.rows[x.at].ok, W + ': “' + w.why + '” passes'); ok(key === w.says, W + ': “' + w.why + '” says ' + key + ', not ' + w.says);
    text(W + ' message ' + key, x.message, 72); say('  wrong ' + w.why + '\n        ' + x.message);
  });

  // the text says it all: what it prints reads back as the same work
  [l.start, l.solution].concat(l.also.map((a) => a.work), l.wrong.map((w) => w.work)).forEach((w, k) => {
    const s = e.text(l, w), p = e.parse(l, s); ok(!/fpga\.|undefined/.test(s), W + ': the text has a hole'); ok(p.errors.length === 0 && same(p.work, w), W + ': text ' + k + ' does not read back: ' + JSON.stringify(p.errors) + s);
  });
  ok(e.parse(l, e.text(l, l.solution).replace(/\n/g, '\r\n').replace(/=/g, '＝')).errors.length === 0, W + ': typed with a Chinese keyboard');
});

/** Every line of `cases` = [text, key]: typed into the level, it is refused with that sentence, on its line. */
function refuses(id, cases) { const l = L(id), e = engineOf(l); cases.forEach(([s, key]) => { const p = e.parse(l, '# x\n' + s), k = keyOf(() => (e.parse(l, s).errors[0] || {}).message); ok(p.work === null && p.errors.length > 0 && k === key, id + ': typed “' + s.replace(/\n/g, ' / ') + '” says ' + k + ', not ' + key); p.errors.forEach((x) => { ok(x.line >= 1, id + ': an error without a line'); text(id + ' error ' + key, x.message, 90); }); }); }
refuses('fpga-1', [['S1 = E', 'parse.line'], ['S1 = B\nS2 = B', 'parse.twice'], ['INIT 表决器 = 0101', 'parse.bits'], ['hello', 'parse.table'], ['S1 = B', 'parse.line']]);
refuses('fpga-2', [['K1 = 0001 ( T1 , T0 )', 'parse.pic'], ['[白天]\nK1 = 0001 ( T1 , T9 )', 'parse.source'], ['[白天]\nK1 = 不变', 'parse.same'], ['[白天]\nK1 = 01 ( T1 , T0 )', 'parse.slice'], ['[夜里]\nK9 = 0001 ( T1 , T0 )', 'parse.slice'], ['[黄昏]', 'parse.pic']]);
refuses('fpga-3', [['G9  DELAY = 0  OPEN = 00 00 00', 'parse.gates'], ['G1  DELAY = 4  OPEN = 00 00 00', 'parse.delay'], ['G1  DELAY = 1  OPEN = 00 00', 'parse.bits']]);
refuses('fpga-4', [['B7 = 0 0 0 0 0 0 0 0', 'parse.boards'], ['B1 = 0 0 0', 'parse.widths'], ['B1 = 5 0 0 0 0 0 0 0', 'parse.widths']]);

// ------------------------------------------------------------------ fpga-1: all 24 wirings; what the bubbles wait for
{
  const l = L('fpga-1'), E = engineOf(l).Table, c = l.chip, want = (lines, pic) => l.start.vote.split('').map((_, i) => l.tests.find((t) => t.pic === pic && E.cellOf(lines, t.in) === i).out.Y).join('');
  const list = X.orders(c.inputs).map((lines) => { const w = { lines, vote: want(lines, 'vote'), cmp: want(lines, 'cmp') }, r = E.judge(l, w); return { name: lines.join(''), ok: r.passed, stars: r.stars, size: r.metrics.size, ns: r.metrics.speed, r }; });
  const pass = list.filter((x) => x.ok), three = pass.filter((x) => x.stars === 3), two = pass.filter((x) => x.stars === 2);
  say('\nfpga-1: wirings that pass: ' + pass.map((x) => x.name + ' ' + x.size + '/' + x.ns).join('  '));
  ok(pass.length === 10 && three.length === 1 && three[0].name === 'CBAD' && two.map(x => x.name).sort().join() === 'ADCB,CDAB', 'fpga-1: ten wirings pass, one with three stars and two with two stars');
  ok(Math.min(...pass.map((x) => x.size)) === l.par.size && Math.min(...pass.map((x) => x.ns)) === l.par.speed, 'fpga-1: nothing beats the par');
  ok(!list.find((x) => x.name === 'ABCD').ok, 'fpga-1: the wiring at home fails');
  ok(list.every((x) => x.r.rows.filter((q) => q.pic === 'vote').every((q) => q.ok)), 'fpga-1: hint 2, the voter never minds the burnt cells');
  // swapping lines never changes what the tables say
  let w = l.solution; [[0, 1], [2, 3], [0, 3], [1, 2]].forEach(([a, b]) => { w = E.edit.swap(l, w, a, b); }); ok(w.vote === want(w.lines, 'vote') && w.cmp === want(w.lines, 'cmp'), 'fpga-1: swap takes the filled cells along');
  // the guided way: fill, fill, see the burnt cell, swap A and C → three stars
  let g = E.empty(l); const fill = (pic) => want(g.lines, pic).split('').forEach((v, i) => { if (v === '1') g = E.edit.flip(l, g, pic, i); });
  ok(!E.reached(l, g, 'vote') && !E.reached(l, g, 'swap'), 'fpga-1: a bubble is done before it starts'); fill('vote'); ok(E.reached(l, g, 'vote') && !E.reached(l, g, 'cmp'), 'fpga-1: bubble work:vote'); fill('cmp'); ok(E.reached(l, g, 'cmp') && !E.reached(l, g, 'clean'), 'fpga-1: bubble work:cmp');
  ok(E.look(l, g).bad === 1 && E.look(l, g).cells[12].bad.cmp, 'fpga-1: one red cross at home, on cell 12'); g = E.edit.swap(l, g, 0, 2); ok(E.reached(l, g, 'swap') && E.reached(l, g, 'clean') && E.judge(l, g).stars === 3, 'fpga-1: the guided way ends with three stars');
  const p = E.probe(l, l.solution, 'cmp', { A: 1, B: 0, C: 1, D: 0 }); ok(p.cell === 10 && p.Y === 1 && same(p.left.map((x) => x.count), [16, 8, 4, 2, 1]), 'fpga-1: the road of 1010');
}

// ------------------------------------------------------------------ fpga-2: every lamp of five tables, every night that keeps the most of it
{
  const l = L('fpga-2'), E = engineOf(l).Slices, S = X.signals, not = X.not, NAMES = l.chip.inputs.concat(l.chip.beat, l.chip.cells);
  // the two functions as the tests state them, written as signals: 32 bits over DARK MOVE RX T1 T0
  const beat = (b) => ((b >> 1 ? S.T1 : not(S.T1)) & (b & 1 ? S.T0 : not(S.T0))) >>> 0, on = (n, v) => (v ? S[n] : not(S[n]));
  const signal = (pic, pin) => l.tests.filter((t) => t.pic === pic).reduce((r, t) => [0, 1, 2, 3].reduce((x, b) => (t.out[pin][b] === '1' ? (x | (Object.keys(t.in).reduce((m, n) => m & on(n, t.in[n]), beat(b)))) >>> 0 : x), r), 0);
  const day = signal('day', 'LAMP'), night = signal('night', 'TX'), lamps = X.lamps(day);
  ok(lamps.cells === l.chip.cells.length, 'fpga-2: the lamp needs ' + lamps.cells + ' tables');
  ok(lamps.list.every((x) => X.single(x, night) === 0), 'fpga-2: a night that writes one cell anew exists');
  ok(l.chip.slice * 3 <= l.chip.limit && l.chip.slice * 4 > l.chip.limit, 'fpga-2: three slices are in time, four are not');
  // so: all five slices make the lamp, none is left that could be TX by day, the pins have to change, and two cells are the least. Every plan in time writes 3 slices
  [l.solution].concat(l.also.map((a) => a.work)).forEach((w) => ok(E.measures(l, w).time === 4.2 && E.measures(l, w).slices === 3, 'fpga-2: 4.2 seconds, as the story says'));
  const drawn = (cells) => cells.map((c) => ({ in: c.in.map((n) => NAMES.indexOf(n)), t: c.t })), dead = lamps.list.filter((x) => X.double(x, night).length === 0);
  ok(dead.length === 1 && X.double(drawn(l.start.day.cells), night).length === 0, 'fpga-2: the official lamp is the only one that cannot be a relay in time'); ok(X.double(drawn(l.also[0].work.day.cells), night).length > 10, 'fpga-2: with XOR in K2 it can');
  const hist = {}; let ways = 0, two = 0, three = 0;
  lamps.list.forEach((x) => X.patches(x, night).forEach((p) => { ways++; hist[p.patch] = (hist[p.patch] || 0) + 1; if (p.patch <= l.par.size) { if (p.bits <= l.par.speed) three++; else two++; } }));
  say('\nfpga-2: ' + lamps.list.length + ' lamps of ' + lamps.cells + ' tables, one of them without a night in time; ' + ways + ' ways to have both: ★ ' + (ways - two - three) + '  ★★ ' + two + '  ★★★ ' + three + '; size of the patch ' + JSON.stringify(hist));
  ok(Math.min(...Object.keys(hist).map(Number)) === E.measures(l, l.solution).patch && E.measures(l, l.solution).patch === 4, 'fpga-2: no patch is smaller than the reference'); ok(three > 100 && three < ways / 10 && two > three / 2, 'fpga-2: the pars are reachable and not trivial');
  // hint 2: OR or XOR in K2, the lamp is the same
  ok(E.reached(l, l.start, 'day') && E.reached(l, l.also[0].work, 'day') && same(l.also[0].work.day.cells.map((c, k) => (same(c, l.start.day.cells[k]) ? 0 : 1)), [0, 1, 0, 0, 0]), 'fpga-2: hint 2, only K2 is another table'); ok(!E.reached(l, l.start, 'night') && E.reached(l, l.also[0].work, 'intime'), 'fpga-2: what bubbles may wait for');
  ok(!E.reached(l, l.start, 'differs') && E.reached(l, E.edit.pin(l, l.start, 'night', 'LAMP', ''), 'differs') && E.measures(l, E.edit.pin(l, l.start, 'night', 'LAMP', '')).time === 1.4, 'fpga-2: bubble work:differs, the lamp off at night is one slice');
  // hint 3: a night that only changes wires (K3 to RX, K4 to MOVE, the pins) has TX the other way round on the lamp of hint 2, and right on one whose K4 and K5 are stored the other way round
  const wires = (day) => { let w = { day, night: l.start.night }; [['LAMP', ''], ['TX', 'K4']].forEach(([p, from]) => { w = E.edit.pin(l, w, 'night', p, from); }); w = E.edit.pick(l, w, 'night', 2, 0, 'RX'); return E.edit.pick(l, w, 'night', 3, 0, 'MOVE'); };
  const nights = l.tests.filter((t) => t.pic === 'night'), sent = (w) => nights.map((t) => [0, 1, 2, 3].map((b) => E.probe(l, w, 'night', Object.assign({ DARK: 0, T1: b >> 1, T0: b & 1 }, t.in)).pins.TX).join('')), turned = (t, k) => t.split('').map((_, i) => (k == null ? 1 - t[i] : t[i ^ k])).join('');
  const K = l.also[0].work.day, R = l.solution.day; ok(same(sent(wires(K)), nights.map((t) => turned(t.out.TX))) && E.measures(l, wires(K)).bits === 0, 'fpga-2: hint 3, K4 comes out the other way round');
  ok(same(wires(R), l.solution) && E.reached(l, wires(R), 'day') && same(R.cells.map((c, k) => c.t), [K.cells[0].t, K.cells[1].t, K.cells[2].t, turned(K.cells[3].t), turned(K.cells[4].t, 1)]), 'fpga-2: hint 3, two slices of the day are the other way round, that is the reference');
  // editing the night back to the day leaves nothing to write; the counter is no choice of the player
  let w = E.edit.flip(l, l.start, 'night', 0, 0); ok(E.measures(l, w).slices === 1 && E.look(l, w).night.cells[0].same === false, 'fpga-2: a slice that differs'); w = E.edit.flip(l, w, 'night', 0, 0); ok(same(w, l.start), 'fpga-2: back to the same');
  w = E.edit.pin(l, l.start, 'night', 'TX', 'K1'); ok(E.measures(l, w).slices === 1, 'fpga-2: pins differ'); ok(same(E.edit.same(l, w, -1), l.start), 'fpga-2: pins as by day'); ok(E.sources(l).length === 10, 'fpga-2: ten lines to listen to');
  // the pickers can make a loop: it is told, and nothing hangs
  w = E.edit.pick(l, l.start, 'day', 0, 0, 'K5'); ok(E.look(l, w).day.loops.length > 1 && !E.judge(l, w).passed, 'fpga-2: a loop is found');
}

// ------------------------------------------------------------------ fpga-3: every table and every delay
{
  const l = L('fpga-3'), E = engineOf(l).Gates, s = l.storm;
  const all = X.windows(s, l.tests, (w) => { const r = E.judge(l, w); return { w, ok: r.passed, stars: r.stars, size: r.metrics.size, speed: r.metrics.speed, kind: r.passed ? '' : r.rows[r.at].fail.kind }; });
  const pass = all.kept.filter((x) => x.ok), n = (k) => pass.filter((x) => x.stars === k).length;
  say('\nfpga-3: plans right in time ' + all.kept.length + ', of these within the capacitors ' + pass.length + ': ★ ' + n(1) + '  ★★ ' + n(2) + '  ★★★ ' + n(3) + '; least delay ' + Math.min(...pass.map((x) => x.size)) + ', lowest peak ' + Math.min(...pass.map((x) => x.speed)));
  ok(all.kept.every((x) => x.ok || x.kind === 'full'), 'fpga-3: search and engine agree on the times'); ok(pass.length > 100 && n(3) >= 5 && n(3) < pass.length / 20 && n(2) > 10, 'fpga-3: the par is reachable and rare');
  ok(pass.every((x) => x.size > 0) && E.judge(l, l.also[2].work).metrics.size === 1, 'fpga-3: no plan without delay');
  ok(l.tests.length === 10, 'fpga-3: ten strokes, as the story says');
  // half a beat early leaks, half a beat late burns (the story); in nanoseconds from the window that is right
  const kind = (w) => { const r = E.judge(l, w); return r.passed ? '' : keyOf(() => E.judge(l, w).message); };
  ok(kind(l.wrong[2].work) === 'gates.early' && kind(l.wrong[3].work) === 'gates.gap', 'fpga-3: early leaks, late burns');
  const sh = (w) => w.pins.map((p, k) => E.pin(l, w, k).windows[0].from); ok(same(sh(l.wrong[2].work), sh(l.solution).map((x) => x - s.ns / 2)) && same(sh(l.wrong[3].work), sh(l.solution).map((x) => x + s.ns / 2)), 'fpga-3: both are the reference moved by half a beat');
  // hint 3: everything but the delay of G3
  const h = [0, 1, 2, 3].filter((d) => E.judge(l, E.edit.delay(l, l.solution, 2, d)).stars === 3); ok(same(h, [1, 2]), 'fpga-3: hint 3, delays of G3 that work: ' + h);
  // the text of the rules has the numbers of the level
  const rules = SPICE.I18N.t('fpga.view.rules.gates'); ok(rules.includes('后要过 ' + s.lag + ' ns') && rules.includes('同开 ' + s.both + ' ns') && rules.includes('空开 ' + s.idle + ' ns') && rules.includes('最多装 ' + s.cap + ' 格'), 'fpga-3: the rules in words');
  ok(l.goal.includes('同开 ' + s.both + ' ns') && l.goal.includes('空开 ' + s.idle + ' ns'), 'fpga-3: the numbers in the goal');
  ok(E.reached(l, E.edit.toggle(l, l.start, 0, 2), 'opened') && !E.reached(l, l.start, 'opened') && E.reached(l, l.solution, 'covered') && E.reached(l, l.solution, 'first') && E.reached(l, l.solution, 'delayed'), 'fpga-3: what bubbles may wait for');
}

// ------------------------------------------------------------------ fpga-4: every plan of pulse widths
{
  const l = L('fpga-4'), E = engineOf(l).Boards, s = l.storm, need = s.cells.map((c) => c.size - c.has);
  const by = [1, 2, 3, 4].map((lim) => { const r = X.pulses(s, l.tests, lim); if (r.plan) { const j = E.judge(l, { cells: r.plan }); ok(j.passed && j.metrics.size === r.pulses && j.metrics.speed <= lim, 'fpga-4: search and engine disagree at buffer ' + lim + ': ' + j.message); } return r; });
  say('\nfpga-4: least pulses with the buffer at most 1, 2, 3, 4: ' + by.map((r) => (r.pulses == null ? 'no plan' : r.pulses + ' (' + r.plans + ' plans)')).join(', '));
  ok(by[0].pulses === null, 'fpga-4: a plan with the buffer at 1'); ok(by[1].pulses === l.par.size && by[3].pulses === l.par.size && l.par.speed === 2, 'fpga-4: nothing beats the par'); ok(by[1].plans > 1000 && by[1].plans < by[3].plans / 10, 'fpga-4: three stars are possible in several ways, and rare');
  ok(l.par.size > 10 && s.clicks < 20, 'fpga-4: every plan that passes has more than ten and fewer than twenty clicks, as the story says');
  ok(s.cells.length === 6 && s.cells.filter((c) => c.has === 0).length === 1 && s.cells[5].has === 0, 'fpga-4: six batteries, one was never charged'); ok(l.tests.length === s.beats, 'fpga-4: beats');
  const come = l.tests.reduce((a, t) => a + t.come, 0), sum = need.reduce((a, x) => a + x, 0); ok(come >= sum && come - sum <= s.cap, 'fpga-4: the storm is just enough: ' + come + ' for ' + sum);
  // the least number of pulses, battery by battery
  const least = s.cells.map((c, k) => (c.sips ? c.sips + Math.ceil((need[k] - c.sips) / s.wide) : Math.ceil(need[k] / s.wide))); ok(same(least, [2, 2, 3, 2, 2, 4]) && least.reduce((a, x) => a + x, 0) === l.par.size, 'fpga-4: pulses of each battery ' + least);
  // hint 3: B5 and B6 as it says, both other boards at 4 in beats 2 and 3; most of the three-star plans that are left give a pulse of 3 in beat 0
  const B6 = [0, 1, 1, 4, 0, 0, 4, 0], B5 = [0, 0, 0, 0, 4, 4, 0, 0], told = (first) => (k, beat, w) => (k === 5 ? w === B6[beat] : k === 4 ? w === B5[beat] : beat === 2 || beat === 3 ? w === 0 || w === 4 : beat === 0 && first != null ? w === 0 || w === first : true);
  const h3 = [null, 1, 2, 3].map((w) => X.pulses(s, l.tests, l.par.speed, told(w))); say('  hint 3 leaves ' + h3[0].plans + ' plans of ' + h3[0].pulses + ' pulses; with a pulse of 1, 2, 3 in beat 0: ' + h3.slice(1).map((r) => (r.pulses === l.par.size ? r.plans : 0)).join(', '));
  ok(h3[0].pulses === l.par.size && h3[3].pulses === l.par.size && h3[3].plans > h3[0].plans / 2, 'fpga-4: hint 3, the pulse of 3 in beat 0 is the way'); ok(E.judge(l, { cells: h3[3].plan }).stars === 3, 'fpga-4: hint 3 leads to three stars');
  const rules = SPICE.I18N.t('fpga.view.rules.boards'); ok(rules.includes('最多存 ' + s.cap + ' 格') && rules.includes('一拍最多 ' + s.wide + ' 格') && rules.includes('歇 ' + s.gap + ' 格') && rules.includes('充满 ' + s.cells[0].size + ' 格') && rules.includes('设计费电池头两次每次只能充 1 格') && s.cells[5].sips === 2 && rules.includes('每充一次，保护闸跳一下'), 'fpga-4: the rules in words');
  ok(l.goal.includes('最多跳十九下') && s.clicks === 19, 'fpga-4: the limit in the goal');
  let w = E.edit.put(l, l.start, 0, 1, 4); ok(w.cells[0][1] === 4 && E.reached(l, w, 'pulse')); w = E.edit.put(l, w, 0, 1, 2); ok(w.cells[0][1] === 2); ok(same(E.edit.put(l, w, 0, 1, 2), l.start), 'fpga-4: the same width again takes the pulse away');
  ok(E.reached(l, l.solution, 'full') && E.reached(l, l.solution, 'B6') && !E.reached(l, l.start, 'B6'), 'fpga-4: what bubbles may wait for');
}

// ------------------------------------------------------------------ the strings: every key that the engines ask for is there, no key is written twice
{
  const Z = SPICE.I18N_ZH, fs = require('fs'), file = fs.readFileSync(src('i18n/zh-CN/fpga.js'), 'utf8'), keys = [...file.matchAll(/^\s*'(fpga\.[\w.]+)':/gm)].map((m) => m[1]);
  ok(new Set(keys).size === keys.length, 'strings: a key twice: ' + keys.filter((k, i) => keys.indexOf(k) !== i)); ok(keys.length > 120, 'strings: ' + keys.length);
  ['fabric', 'storm'].forEach((k) => { const code = fs.readFileSync(src('stages/' + k + '-engine.js'), 'utf8'); [...code.matchAll(/T\('([\w.]+)'/g)].map((m) => m[1]).filter((x) => !/\.$/.test(x)).forEach((x) => ok(Z['fpga.' + x] != null, 'strings: ' + x + ' is missing')); });
  const names = ['and', 'or', 'xor', 'nand', 'nor', 'xnor', 'aNotB', 'notAB', 'orNotB', 'orNotA', 'a', 'b', 'notA', 'notB', 'zero', 'one']; names.forEach((n) => ok(Z['fpga.gate.' + n] && Z['fpga.formula.' + n], 'strings: gate ' + n));
  ['table', 'slices', 'gates', 'boards'].forEach((t) => ['size', 'speed'].forEach((m) => ok(Z['fpga.star.' + t + '.' + m] && Z['fpga.metric.' + t + '.' + m], 'strings: stars of ' + t)));
  ['DARK', 'MOVE', 'RX'].forEach((n) => [0, 1].forEach((v) => ok(Z['fpga.say.' + n + '.' + v], 'strings: say ' + n))); ['far', 'mid', 'near', 'long', 'twice'].forEach((n) => ok(Z['fpga.stroke.' + n], 'strings: stroke ' + n));
  ['gap', 'both', 'early', 'late', 'full'].forEach((n) => ok(Z['fpga.gates.' + n], 'strings: ' + n)); ['reload', 'sip', 'share', 'wide', 'over', 'short', 'burst', 'empty', 'clicks'].forEach((n) => ok(Z['fpga.boards.' + n], 'strings: ' + n));
  keys.forEach((k) => { const s = Z[k]; ok(!/元件|网络|答案|上一关/.test(s), 'strings: ' + k + ' says a word it must not'); ok(BOTH(s), 'strings: ' + k + ': spaces around ='); });
}

// ------------------------------------------------------------------ the design document says what the game says
{
  const doc = require('fs').readFileSync(path.join(ROOT, 'docs', 'DESIGN-v20-fpga.md'), 'utf8'), Z = SPICE.I18N_ZH;
  LEVELS.forEach((l) => [l.goal].concat(l.hints, l.tutorial.map((b) => b.text), l.tutorial.map((b) => '`' + b.target + '`')).forEach((s) => ok(doc.includes(s), 'document: ' + l.id + ' has not: ' + s)));
  [...doc.matchAll(/`(fpga\.[\w.]*\w)`/g)].forEach(([, k]) => ok(Z[k] != null, 'document: there is no string ' + k));
  const said = LEVELS.map((l) => [l.goal].concat(l.hints, l.tutorial.map((b) => b.text), l.wrong.map((w) => engineOf(l).judge(l, w.work).message)).join('\n')).concat(Object.values(Z)).join('\n');
  [...doc.matchAll(/「([^」]{9,})」/g)].forEach(([, q]) => q.split('…').forEach((p) => ok(said.includes(p), 'document: the game does not say ' + q)));
}

console.log((bad.length ? 'FAIL ' + bad.length + '\n  ' + bad.join('\n  ') + '\n' : '') + 'tier 10: ' + good + ' checks hold' + (bad.length ? ', ' + bad.length + ' do not' : ''));
process.exit(bad.length ? 1 : 0);
