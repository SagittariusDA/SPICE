/* SPICE — tools/design-v21/check.js: proves the design of tier 11 (docs/DESIGN-v21-mc.md).
 * Run: node tools/design-v21/check.js          (about 12 s; --fast leaves the long searches out, about 2 s)
 * Reads the files that ship: src/stages/lanes-engine.js, src/levels/mc-1.js … mc-4.js, src/i18n/zh-CN/mc.js.
 * On a branch without src/stage.js a stand-in of a few lines takes its place. Exit code 0: everything holds. */
'use strict';
const fs = require('fs'), path = require('path'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), src = (f) => path.join(ROOT, 'src', f), FAST = process.argv.includes('--fast');
let count = 0, bad = 0;
const ok = (cond, what) => { count++; if (!cond) { bad++; console.log('  FAIL ' + what); } return !!cond; };
const eq = (a, b, what) => ok(JSON.stringify(a) === JSON.stringify(b), what + ': ' + JSON.stringify(a) + ', wanted ' + JSON.stringify(b));
const part = (name) => console.log('— ' + name), say = (s) => console.log('  ' + s);
const clone = (v) => JSON.parse(JSON.stringify(v)), range = (n) => Array.from({ length: n }, (_, i) => i), sum = (l) => l.reduce((a, b) => a + b, 0);
function rng(seed) { let s = seed; return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function permutations(l) { const r = []; (function go(a, k) { if (k === a.length) { r.push(a.slice()); return; } for (let i = k; i < a.length; i++) { [a[k], a[i]] = [a[i], a[k]]; go(a, k + 1); [a[k], a[i]] = [a[i], a[k]]; } })(l.slice(), 0); return r; }

// ------------------------------------------------------------------ the files as they ship
const SPICE = globalThis.SPICE = globalThis.SPICE || {};
require(src('i18n/zh-CN.js')); require(src('i18n/zh-CN/mc.js')); require(src('i18n.js'));
const used = new Set(), missing = new Set(), tr = SPICE.I18N.t;
SPICE.I18N.t = (key, params) => { const s = tr(key, params); used.add(key); if (!(key in SPICE.I18N_ZH)) missing.add(key); else if (/\{\w+\}/.test(s)) missing.add(key + ' lacks ' + /\{\w+\}/.exec(s)[0]); if (/undefined|null|NaN/.test(s)) missing.add(key + ' says ' + s); return s; };
require(src('levels/_lib.js'));
if (fs.existsSync(src('stage.js'))) require(src('stage.js')); else {
  const engines = {};
  SPICE.Stage = { engine: (k, d) => { if (d) engines[k] = d; return engines[k]; }, engineOf: (l) => engines[l.stage], parOf: (l) => l.par };
}
require(src('stages/lanes-engine.js'));
const mine = () => SPICE._levelDefs.filter((l) => l.tier === 'mc');
range(4).forEach((k) => { if (!mine().some((l) => l.num === k + 1)) require(src('levels/mc-' + (k + 1) + '.js')); });
const LEVELS = mine().sort((a, b) => a.num - b.num), E = SPICE.Stage.engine('lanes'), I = E._, [PIPE, CACHE, SHARE, CREW] = LEVELS;
const FILES = ['stages/lanes-engine.js', 'i18n/zh-CN/mc.js'].concat(range(4).map((k) => 'levels/mc-' + (k + 1) + '.js'));

// other solutions, with the stars they earn
const cached = (L1, w1, L2, w2) => ({ L1: { roles: L1, ways: w1 }, L2: { roles: L2, ways: w2 } });
const letters = (s) => Array.from(s.replace(/ /g, '')).map((c) => 'ABCDEF'.indexOf(c)), crew = (map, ask, turn) => ({ map: letters(map), ask: letters(ask || 'ABCDEF'), turn: !!turn });
const table = (o) => { const w = {}; ['I', 'S', 'M'].forEach((s) => { w[s] = {}; ['read', 'write', 'get', 'inv'].forEach((e) => { const l = (o[s + '.' + e] || s).split(' '), to = l.pop(); w[s][e] = { say: l.join(' '), to }; }); }); return w; };
const EXTRAS = {
  'mc-1': [['both bypasses, nothing moved', 2, 5, 11, { cut: [1, 1, 1], by: [1, 1], order: range(8) }],
    ['the next one only, the readings of both boards first', 3, 4, 11, { cut: [1, 1, 1], by: [1, 0], order: [0, 4, 5, 1, 2, 3, 6, 7] }],
    ['the one after next only, boards the other way round', 3, 4, 11, { cut: [1, 1, 1], by: [0, 1], order: [4, 0, 5, 1, 6, 2, 7, 3] }],
    ['the next one only, one line moved and one beat of waiting', 2, 4, 12, { cut: [1, 1, 1], by: [1, 0], order: [0, 1, 4, -1, 2, 3, 5, 6, 7] }]],
  'mc-2': [['the counter right, the book\'s near cache', 2, 6, 224, cached('ttttoo', 1, 'iittoo', 1)],
    ['two ways at the counter', 2, 10, 167, cached('itttto', 1, 'itttoo', 2)],
    ['four single pages at hand, each beside every line', 1, 26, 218, cached('tttttt', 4, 'iittoo', 1)]],
  'mc-3': [['every change into the ledger and called out', 2, 4, 113, table({ 'I.read': 'get S', 'I.write': 'inv wb S', 'S.write': 'inv wb S', 'S.inv': 'I' })],
    ['only the one who changed keeps a note', 2, 4, null, table({ 'I.read': 'get I', 'I.write': 'inv M', 'M.get': 'wb I', 'M.inv': 'I' })]],
  'mc-4': [['the same map, the list as it is', 2, 15, 38, crew('AABBB AACBB ACCEB DEEEF')],
    ['the same map, the arbiter goes on behind the last speaker', 3, 15, 34, crew('AABBB AACBB ACCEB DEEEF', 'ABCDEF', true)],
    ['another map, the list as it is', 3, 15, 33, crew('AABBB AACBB ACCEF DDFFF')],
    ['sixteen calls', 1, 16, 37, crew('AABBB AACBB ACCEF DDDEF')]],
};

// ================================================================== the levels
part('levels, references, wrong builds, other builds');
eq(LEVELS.map((l) => [l.id, l.num, l.title, l.machine]), [['mc-1', 1, '别等锅刷完才切菜', 'pipe'], ['mc-2', 2, '常用工具放手边', 'cache'], ['mc-3', 3, '卖光了记得喊一声', 'share'], ['mc-4', 4, '全城点亮', 'crew']], 'ids, order, titles');
const REACH = { 'mc-1': [4, 11], 'mc-2': [6, 167], 'mc-3': [6, 88], 'mc-4': [15, 33] };
let slowest = 0;
const judge = (lv, w) => { const t = process.hrtime.bigint(), r = E.judge(lv, clone(w)), ms = Number(process.hrtime.bigint() - t) / 1e6; judge.last = ms; return r; };
for (const lv of LEVELS) {
  ok(lv.mode === 'stage' && lv.stage === 'lanes' && lv.unlocks === null && lv.tier === 'mc', lv.id + ' mode, stage, tier, unlocks');
  const r = judge(lv, lv.solution);
  ok(r.passed && r.stars === 3, lv.id + ' reference: ' + r.message); eq([r.metrics.size, r.metrics.speed], REACH[lv.id], lv.id + ' reference numbers');
  ok(r.metrics.size <= lv.par.size && r.metrics.speed <= lv.par.speed && r.rows.every((x) => x.ok), lv.id + ' within par, every row right');
  const s0 = judge(lv, E.empty(lv)); ok(!s0.passed && s0.stars === 0 && s0.message, lv.id + ' the start fails');
  lv.wrong.forEach((w) => { const q = judge(lv, w.work); ok(!q.passed && q.message.includes(w.says) && q.rows.some((x) => !x.ok) && q.at != null, `${lv.id} wrong 「${w.why}」 → ${q.message}`); });
  EXTRAS[lv.id].forEach(([name, stars, size, speed, work]) => { const q = judge(lv, work); ok(q.passed && q.stars === stars && (size == null || q.metrics.size === size) && (speed == null || q.metrics.speed === speed), `${lv.id} ${name}: ${q.passed ? q.stars + ' stars' : q.message} ${JSON.stringify(q.metrics)}`); });
  const st = E.stars(lv); ok(st.length === 2 && st[0].label.includes(String(lv.par.size)) && st[1].label.includes(String(lv.par.speed)) && st.every((x) => x.name), lv.id + ' star lines');
  range(20).forEach(() => { judge(lv, lv.solution); slowest = Math.max(slowest, judge.last); });
  say(`${lv.id}  ${r.metrics.size} / ${r.metrics.speed}, par ${lv.par.size} / ${lv.par.speed}, ${lv.wrong.length} wrong, others: ${EXTRAS[lv.id].map((x) => '★'.repeat(x[1])).join(' ')}`);
}
ok(slowest < 60, 'a verdict takes ' + slowest.toFixed(1) + ' ms'); say('slowest verdict here ' + slowest.toFixed(1) + ' ms');

part('what the story says of these levels');
ok(PIPE.pipe.before / 11 >= 2.6 && PIPE.pipe.before / PIPE.pipe.limit >= 2.6, 'mc-1: nearly three times as fast');
eq(judge(PIPE, E.empty(PIPE)).metrics.speed, PIPE.pipe.before, 'mc-1: what it took before');
ok(1 - 3 / 56 > 0.9 && CACHE.cache.need === 0.9, 'mc-2: nine out of ten and more');
{ const day = I.flow(SHARE.solution, SHARE.tests, 6, SHARE.share.first, SHARE.share.cost), end = day.slice(-6); eq([new Set(end.map((s) => s.node)).size, new Set(end.map((s) => s.value)).size], [6, 1], 'mc-3: in the end all six nodes read the same number'); }
{ const r = E.judge(SHARE, SHARE.start); eq(r.story.events, [{ node: 1 }, { node: 0, write: 0 }, { node: 1 }], 'mc-3: the start fails with the story\'s own mishap'); eq(SHARE.share.first, 3, 'mc-3: three batteries'); }
ok(CREW.crew.limit === 40 && CREW.solution && judge(CREW, CREW.solution).metrics.speed < 40 && CREW.crew.cap * 6 < 6 * 20, 'mc-4: less than forty seconds, and one node alone cannot');

part('every kind of failure has its own words');
{ const says = (lv, w, re) => { const r = E.judge(lv, w); ok(!r.passed && re.test(r.message), lv.id + ' says: ' + r.message); };
  says(SHARE, table({ 'I.read': 'get S', 'I.write': 'S', 'S.read': 'get S', 'S.get': 'wb S' }), /自己刚改成了 0，回头再念却变成了 3/); says(SHARE, table({ 'I.read': 'get S', 'I.write': 'inv M', 'I.get': 'wb I' }), /总账被一张空白的小抄本给盖掉了/);
  says(CACHE, cached('itttto', 1, 'i-ttoo', 1), /柜台的 A4 还没派活：第 4 页和第 20 页|第 \d+ 次要.*柜台却递来了/); says(CREW, crew('AAABB ACCEB CCDEE DDDEF'), /因为等.*喊数|光自己算/); }

// ================================================================== text ↔ work
part('the live text');
const flat = (w) => JSON.stringify(w);
for (const lv of LEVELS) {
  const works = [lv.start, lv.solution].concat(lv.wrong.map((w) => w.work), EXTRAS[lv.id].map((x) => x[4]));
  works.forEach((w, k) => { const t = E.text(lv, w), p = E.parse(lv, t); ok(!p.errors.length && E.text(lv, p.work) === t && E.judge(lv, p.work).message === E.judge(lv, w).message, `${lv.id} text of build ${k} comes back`); });
}
const typed = (lv, text, line, re) => { const p = E.parse(lv, text), e = p.errors[0]; ok(p.work === null && e && e.line === line && re.test(e.message), `${lv.id} typed 「${text.split('\n')[(line || 1) - 1]}」 → ${JSON.stringify(e)}`); };
{ const t = LEVELS.map((lv) => E.text(lv, lv.solution));
  typed(PIPE, t[0].replace('WB->ID', 'WB->IF'), 2, /WB->IF.*WB->EX WB->ID/); typed(PIPE, t[0].replace('IN R2', 'IN R0'), 5, /写了两遍/); typed(PIPE, t[0].replace('OUT R3\n', ''), null, /少了一条指令：OUT R3/); typed(PIPE, t[0] + 'NOP\nNOP\nNOP\nNOP\nNOP\n', 16, /最多只能等 4 拍/); typed(PIPE, t[0].replace('OUT R1', 'OUT R9'), 10, /看不懂/);
  ok(!E.parse(PIPE, t[0].toLowerCase().replace(/,/g, ' , ')).errors.length, 'mc-1 small letters and blanks are fine');
  typed(CACHE, t[1].replace('LINE <= A5', 'LINE <= A7'), 3, /A7/); typed(CACHE, t[1].replace('CELL <= A0', 'CELL <= A0 & A5'), 4, /已经分配好工作了/); typed(CACHE, t[1].replace('CELL <= A0;', 'CELL <= none;').replace('(A1 xnor T1)', '(A1 xnor T1) and (A0 xnor T1)'), 5, /看不懂/); typed(CACHE, t[1].replace('CELL <= A1 & A0', 'CELL <= A1').replace('(A3 xnor T3) and (A2 xnor T2);\nend', '(A3 xnor T3) and (A2 xnor T2) and (A0 xnor T0);\nend').replace(/x$/, ''), null, /CELL 只能从 A0 开始/);
  typed(SHARE, t[2].replace('{ writeback; }', '{ shout; }'), 12, /shout.*writeback/); typed(SHARE, t[2] + t[2].split('\n')[1], 14, /写了两遍/);
  typed(CREW, t[3].replace('row 2: shop', 'row 2: shops'), 2, /shops/); typed(CREW, t[3].replace('row 1: shop    shop', 'row 1: depot   shop'), 1, /shop 自己的街区/); typed(CREW, t[3].replace('> club', '> shop'), 6, /每处只能写一次/); typed(CREW, t[3].replace('row 4: repair', 'row 4:'), 4, /每行 5 个名字/); }

// ================================================================== the picture: every state is well-formed
part('the picture and random taps');
const TONE = new Set(['', 'a', 'b', 'c', 'd', 'e', 'f', 'ok', 'bad', 'warn', 'idle', 'dim']);
function look(lv, w, ui, where) {
  const d = E.show(lv, w, ui), ids = new Set(), acts = [], picks = [], c = d.chart, one = (x, kind) => {
    ok(x.id && !ids.has(kind + x.id), `${where}: ${kind} id ${x.id} twice or missing`); ids.add(kind + x.id);
    ok(typeof x.text === 'string' && TONE.has(x.tone || ''), `${where}: ${x.id} text or tone ${x.tone}`); ok(!(x.act && x.pick), where + ': ' + x.id + ' acts and picks');
    if (x.act && !x.off) acts.push(x.act); if (x.pick) picks.push(x.pick); };
  d.desk.forEach((g) => { ok(g.id && g.title && g.cols > 0, where + ': group'); g.rows.forEach((r) => { ok(r.chips.length <= g.cols, where + ': row of ' + g.id); r.chips.forEach((x) => x && one(x, '')); }); });
  d.strip.rows.forEach((r) => r.forEach((x) => one(x, 'strip ')));
  ok(d.strip.title && d.strip.say, where + ': the strip says something'); ok(d.gauge.length >= 2 && d.gauge.every((g) => g.text && TONE.has(g.tone || '')), where + ': gauge');
  ok(['lane', 'beat'].includes(c.by) && [undefined, 'edge'].includes(c.axis) && c.to > 0 && c.unit, where + ': chart');
  c.lanes.forEach((l) => { ok(l.id && l.name && TONE.has(l.tone || ''), where + ': lane ' + l.id); if (l.pick) picks.push(l.pick); });
  c.bars.forEach((b) => { if (!(b.lane >= 0 && b.lane < c.lanes.length && b.at >= 0 && b.len > 0 && b.at + b.len <= c.to && ['span', 'dot', 'gap'].includes(b.kind) && TONE.has(b.tone || ''))) ok(false, where + ': bar ' + JSON.stringify(b)); });
  c.links.forEach((l) => { if (![l.from, l.to].every(([n, k]) => n >= 0 && n < c.lanes.length && k >= 0 && k <= c.to) || !['hand', 'bad', 'wait'].includes(l.tone)) ok(false, where + ': link ' + JSON.stringify(l)); });
  return { d, acts, picks, ids };
}
for (const lv of LEVELS) {
  const R = rng(lv.num), T0 = Date.now(); let w = E.empty(lv), ui = { pick: null, beat: null }, taps = 0, worst = 0, judged = 0;
  while (taps < (FAST ? 400 : 1500)) {
    const s = look(lv, w, ui, lv.id), z = R();
    if (z < 0.6 && s.acts.length) { const act = s.acts[Math.floor(R() * s.acts.length)], n = E.act(lv, w, act); ok(flat(E.act(lv, n, 'nothing:0')) === flat(n), lv.id + ': the work after ' + act + ' is tidy'); w = n; } else if (z < 0.9 && s.picks.length) ui.pick = s.picks[Math.floor(R() * s.picks.length)]; else ui.beat = R() < 0.5 ? null : Math.floor(R() * s.d.chart.to);
    if (taps % 5 === 0) { const r = judge(lv, w); worst = Math.max(worst, judge.last); judged++; ok(typeof r.message === 'string' && r.message && r.rows.length === judge(lv, lv.start).rows.length, lv.id + ': verdict'); look(lv, w, { pick: null, beat: r.at, run: r }, lv.id + ' after a run'); const p = E.parse(lv, E.text(lv, w)); ok(!p.errors.length && E.text(lv, p.work) === E.text(lv, w), lv.id + ': text after taps'); const sh = E.sheet(lv, w, null); ok(sh.head.length === 3 && sh.rows.every((x) => x.ok === null && x.cells.length === 3), lv.id + ' sheet'); }
    taps++;
  }
  for (const work of [lv.solution, lv.start].concat(EXTRAS[lv.id].map((x) => x[4]))) { const to = E.show(lv, work, {}).chart.to; range(to + 1).forEach((k) => look(lv, work, { beat: k }, lv.id + ' at ' + k)); }
  say(`${lv.id}  ${taps} random taps, ${judged} runs, slowest verdict ${worst.toFixed(1)} ms, one picture ${((Date.now() - T0) / taps).toFixed(2)} ms`);
}

// ================================================================== the plan for a phone (DESIGN-v21 §3.5): a host of 376 x 440, words of 12 px
part('the words fit the phone');
// Widths of the plan in px: the lead column and a chip of every group, an option of the strip, the names of the lanes. Estimate:
// a Chinese character 12, everything else 7.2 (digits of a mono font). lines: how many lines a text may take.
const PLAN = {
  'mc-1': { desk: { stations: { chip: [56, 44] }, wires: { chip: [183] } }, option: 88, lane: 100, say: 2, high: { desk: 46 + 44 + 3, head: 20, axis: 14, strip: 76, lane: [8, 18] } },
  'mc-2': { desk: { pages: { lead: 64, chip: [42] }, caches: { lead: 64, chip: [42] } }, option: 88, lane: 118, say: 2, high: { desk: 88 + 92 + 4, head: 44, axis: 0, strip: 76, lane: [3, 24] } },
  'mc-3': { desk: { rules: { lead: 40, chip: [80] } }, option: 50, two: true, lane: 40, say: 1, high: { desk: 156, head: 44, axis: 0, strip: 62, lane: [7, 18] } },
  'mc-4': { desk: { map: { chip: [72] }, ask: { chip: [46, 80] } }, option: 59, lane: 90, say: 1, high: { desk: 176 + 44 + 4, head: 20, axis: 14, strip: 62, lane: [7, 14] } },
};
const wide = (t) => Array.from(t || '').reduce((n, c) => n + (c.charCodeAt(0) > 0x2000 && !'→≠·≤≥–'.includes(c) ? 12 : 7.2), 0);
for (const lv of LEVELS) {
  const P = PLAN[lv.id], R = rng(77 + lv.num), most = {}, put = (what, need, room) => { const m = most[what] = most[what] || [0, room]; m[0] = Math.max(m[0], need); m[1] = room; };
  const measure = (w, ui) => {
    const d = E.show(lv, w, ui), c = d.chart;
    d.desk.forEach((g) => { const G = P.desk[g.id]; (g.heads || []).forEach((t) => put(g.id + ' heads', wide(t), G.chip[0]));
      g.rows.forEach((r) => { if (r.head) put(g.id + ' lead', wide(r.head), G.lead); if (r.sub && g.id !== 'pages') put(g.id + ' lead', wide(r.sub), G.lead);
        r.chips.forEach((x, k) => { if (x) put(g.id + (x.wide && G.chip[1] ? ' wide' : ''), Math.max(wide(x.text), wide(x.sub)) + 4, g.id === 'stations' ? G.chip[k % 2] : G.chip[x.wide && G.chip[1] ? 1 : 0]); }); }); });
    d.strip.rows.forEach((r) => r.forEach((x) => put('options', (P.two ? Math.max(...(wide(x.text) > P.option - 4 ? [Math.ceil(Array.from(x.text).length / 2) * 12] : [wide(x.text)])) : Math.max(wide(x.text), wide(x.sub))) + 4, P.option)));
    c.lanes.forEach((l) => put('lanes', wide(l.name) + (l.sub ? 4 + wide(l.sub) : 0), P.lane));
    put('say', wide(d.strip.say), 368 * P.say); const g = sum(d.gauge.map((x) => wide(x.text) + 10));
    if (c.by === 'beat') { put('title', wide(c.title), 276); put('gauge', g, 276); } else put('title and gauge', wide(c.title) + g, 368);
  };
  for (let k = 0; k < (FAST ? 150 : 600); k++) {
    let w = k % 3 ? E.empty(lv) : clone(lv.solution); const taps = Math.floor(R() * 30), ui = { pick: null, beat: null };
    for (let t = 0; t < taps; t++) { const d = E.show(lv, w, ui), on = d.desk.flatMap((g) => g.rows.flatMap((r) => r.chips)).filter(Boolean).concat(d.strip.rows.flat(), d.chart.lanes), x = on[Math.floor(R() * on.length)]; if (x.act && !x.off) w = E.act(lv, w, x.act); else if (x.pick) ui.pick = x.pick; }
    measure(w, ui); const to = E.show(lv, w, ui).chart.to; measure(w, { pick: null, beat: Math.floor(R() * to) }); const r = judge(lv, w); measure(w, { run: r, beat: r.at });
  }
  Object.entries(most).forEach(([what, [need, room]]) => ok(need <= room, `${lv.id} on a phone: ${what} needs ${need.toFixed(0)} px of ${room}`));
  const H = P.high, left = 440 - H.desk - H.head - H.axis - H.strip - 16; ok(left >= H.lane[0] * H.lane[1], `${lv.id} on a phone: ${left} px for ${H.lane[0]} lanes`);
  say(`${lv.id}  ${Object.entries(most).map(([what, [need, room]]) => what + ' ' + need.toFixed(0) + '/' + room).join(', ')}; lanes ${(left / H.lane[0]).toFixed(0)} px high`);
}

// ================================================================== a second opinion on every machine
part('independent re-calculation');
{ // the pipeline with all latches, station by station
  const R = rng(3), all = PIPE.pipe.lines.map(I.instruction), OLD = PIPE.pipe.old, F = { MOV: (a, b) => b, ADD: (a, b) => a + b };
  const run = (ins, wires, tape) => { const rf = OLD.slice(), res = [], lat = [], out = []; let rd = 0; const n = ins.length;
    for (let b = 0; b < n + 3; b++) { const w = b - 3, e = b - 2, d = b - 1, pw = w >= 0 && w < n ? ins[w] : null, by = (r, on) => on && pw && pw.w === r && r != null;
      if (e >= 0 && e < n && ins[e]) { const i = ins[e], A = by(i.a, wires[0]) ? res[w] : lat[e].a, B = by(i.b, wires[0]) ? res[w] : lat[e].b; if (i.op === 'IN') res[e] = tape[rd++]; else if (i.op === 'OUT') { out.push(B); res[e] = B; } else res[e] = F[i.op](A, B) & 15; }
      if (d >= 0 && d < n && ins[d]) { const i = ins[d]; lat[d] = { a: i.a == null ? null : by(i.a, wires[1]) ? res[w] : rf[i.a], b: i.b == null ? null : by(i.b, wires[1]) ? res[w] : rf[i.b] }; }
      if (pw && pw.w != null) rf[pw.w] = res[w]; }
    return out; };
  let same = 0; for (let k = 0; k < 3000; k++) { const o = range(8); for (let i = 7; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [o[i], o[j]] = [o[j], o[i]]; } const waits = Math.floor(R() * 5); for (let i = 0; i < waits; i++) o.splice(Math.floor(R() * o.length), 0, -1 - i);
    const by = [R() < 0.5 ? 1 : 0, R() < 0.5 ? 1 : 0], ins = o.map((x) => (x < 0 ? null : all[x])), tape = [Math.floor(R() * 16), Math.floor(R() * 16)]; if (flat(run(ins, by, tape)) === flat(I.pipeline(ins, I.timing(ins, { cut: [1, 1, 1], by }), tape, OLD).out)) same++; }
  eq(same, 3000, 'mc-1: 3000 random pipelines report the same');
  let alone = 0; permutations(range(8)).forEach((o, k) => { if (k % 97) return; const ins = o.map((x) => all[x]), t = [k & 15, (k >> 4) & 15]; if (flat(I.pipeline(ins, I.timing(ins, { cut: [0, 0, 0], by: [0, 0] }), t, OLD).out) === flat(I.oneByOne(ins, t, OLD))) alone++; else alone = -1e9; }); ok(alone > 400, 'mc-1: without latches it is one instruction after the other');
}
{ // the caches: only where each page is found
  const R = rng(4), find = (work) => { const near = ['L1', 'L2'].map((id) => { const c = work[id], bits = (p, r) => Array.from(c.roles).map((x, k) => (x === r ? (p >> (5 - k)) & 1 : '')).join(''); return { c, bits, sets: {} }; });
    return CACHE.tests.map(({ page }) => { let where = 2; for (let k = 0; k < 2; k++) if ((near[k].sets[near[k].bits(page, 'i')] || []).includes(near[k].bits(page, 't'))) { where = k; break; } for (let k = 0; k <= Math.min(where, 1); k++) { const n = near[k], i = n.bits(page, 'i'), t = n.bits(page, 't'); n.sets[i] = [t].concat((n.sets[i] || []).filter((x) => x !== t)).slice(0, n.c.ways); } return where; }); };
  let same = 0; for (let k = 0; k < 2000; k++) { const one = () => { const o = Math.floor(R() * 3); return { roles: range(6 - o).map(() => (R() < 0.6 ? 't' : 'i')).join('') + 'o'.repeat(o), ways: [1, 2, 4][Math.floor(R() * 3)] }; }, work = { L1: one(), L2: one() }, steps = I.trace(CACHE, work); if (flat(steps.map((s) => s.where)) === flat(find(work)) && steps.every((s) => s.got === s.page)) same++; }
  eq(same, 2000, 'mc-2: 2000 random caches find every page at the same place, and never the wrong page');
}
{ // the rule table: explore() against long random days
  const R = rng(5), S = SHARE.share, one = (l) => l[Math.floor(R() * l.length)]; let caught = 0, clean = 0, told = 0;
  const good = table({ 'I.read': 'get S', 'I.write': 'inv M', 'S.write': 'inv M', 'S.inv': 'I', 'M.get': 'wb S', 'M.inv': 'I' });
  for (let k = 0; k < 4000; k++) { const w = k % 2 ? clone(good) : {}; if (!(k % 2)) ['I', 'S', 'M'].forEach((s) => { w[s] = {}; }); const change = k % 2 ? 1 + Math.floor(R() * 2) : 12;
    const cells = []; ['I', 'S', 'M'].forEach((s) => ['read', 'write', 'get', 'inv'].forEach((e) => cells.push([s, e]))); (k % 2 ? range(change).map(() => one(cells)) : cells).forEach(([s, e]) => { w[s][e] = { say: one(e === 'read' ? ['', 'get'] : e === 'write' ? ['', 'inv', 'wb', 'inv wb'] : ['', 'wb']), to: one(['I', 'S', 'M']) }; });
    for (const n of [2, 3]) { const x = I.explore(w, n); if (x.path) { const story = I.retell(SHARE, w, x.path, n), steps = I.flow(w, story.events, n, S.first, S.cost); if (steps.every((s, i) => s.bad === (i === steps.length - 1))) told++; else ok(false, 'mc-3: the story told is not the one found ' + E.text(SHARE, w)); caught++; } else { const ev = range(400).map(() => (R() < 0.5 ? { node: Math.floor(R() * n) } : { node: Math.floor(R() * n), write: Math.floor(R() * 10) })); if (I.flow(w, ev, n, S.first, S.cost).some((s) => s.bad)) ok(false, 'mc-3: explore() missed an old number ' + E.text(SHARE, w)); else clean++; } } }
  ok(caught > 1000 && told === caught && clean > 300, `mc-3: ${caught} failing tables told step by step, ${clean} right ones survive 400 random events`); say(`mc-3  ${caught} failing tables told, ${clean} right ones survive random days`);
}
{ // the cluster
  const C = CREW.crew, near = I.neighbours(C), R = rng(6), sim = (own, ord, rotate) => { const N = 6, q = range(N).map(() => []), border = own.map((c, b) => near[b].some((x) => own[x] !== c)); own.forEach((c, b) => q[c].push(b)); q.forEach((l) => l.sort((a, b) => (border[b] - border[a]) || (a - b))); const done = [], load = [], out = q.map((l) => l.filter((b) => border[b])), heard = []; q.forEach((l, n) => { let t = 0; l.forEach((b) => { t += C.secs[b]; done[b] = t; }); load[n] = t; });
      let t = 0, last = -1, left = border.filter(Boolean).length; const M = left; while (left) { const ready = range(N).filter((n) => out[n].length && done[out[n][0]] <= t); if (!ready.length) { t++; continue; } let o = ord; if (rotate && last >= 0) { const i = ord.indexOf(last); o = ord.slice(i + 1).concat(ord.slice(0, i + 1)); } const n = o.find((x) => ready.includes(x)); t += C.talk; heard[out[n].shift()] = t; last = n; left--; }
      return [Math.max(...q.map((l, n) => { let h = 0; l.forEach((b) => near[b].forEach((x) => { if (own[x] !== n) h = Math.max(h, heard[x]); })); return Math.max(load[n], h) + C.join * l.length; })), M]; };
  let same = 0; for (let k = 0; k < 3000; k++) { const map = range(20).map(() => Math.floor(R() * 6)); C.homes.forEach((b, n) => { map[b] = n; }); const ask = range(6).sort(() => R() - 0.5), turn = R() < 0.5, s = I.schedule(CREW, { map, ask, turn }); if (flat([s.total, s.calls]) === flat(sim(map, ask, turn))) same++; } eq(same, 3000, 'mc-4: 3000 random schedules take the same time');
}

// ================================================================== can the pars be beaten, and how else are they reached?
if (!FAST) {
  part('searches');
  { // mc-1: 12 beats need all three latches (two stations in one room: two beats an instruction)
    const all = PIPE.pipe.lines.map(I.instruction), tapes = [[3, 5], [8, 1], [9, 14]], want = tapes.map((t) => flat(I.oneByOne(all, t, PIPE.pipe.old))); let few = 0;
    range(8).forEach((c) => { const cut = [c >> 2, (c >> 1) & 1, c & 1]; if (sum(cut) < 3 && I.timing(all, { cut, by: [1, 1] }).beats <= PIPE.pipe.limit) few++; }); eq(few, 0, 'mc-1: fewer latches are too slow in any order');
    const right = [0, 0, 0, 0], waits = [0, 0, 0, 0];
    permutations(range(8)).forEach((o) => range(4).forEach((k) => {
      const by = [k & 1, k >> 1], test = (order) => { const ins = order.map((x) => (x < 0 ? null : all[x])), t = I.timing(ins, { cut: [1, 1, 1], by }); return tapes.every((tape, i) => flat(I.pipeline(ins, t, tape, PIPE.pipe.old).out) === want[i]) && E.judge(PIPE, { cut: [1, 1, 1], by, order }).passed; };
      if (test(o)) right[k]++; else if (o[0] === 0 && k < 3) for (let i = 1; i < 8; i++) if (test(o.slice(0, i).concat(-1, o.slice(i)))) { waits[k]++; break; }
    }));
    eq(right, [0, 4, 2, 40], 'mc-1: orders that pass with no bypass, the next only, the one after next only, both'); eq(waits[0], 0, 'mc-1: one beat of waiting does not replace a bypass'); say(`mc-1  orders right without waiting: none ${right[0]}, next only ${right[1]}, one after next only ${right[2]}, both ${right[3]}; with one wait (starting with IN R0): next only ${waits[1]}, one after next only ${waits[2]}`);
  }
  { // mc-2: every way to share out the bits
    const make = (cells) => { const r = []; range(5).forEach((o) => { const high = 6 - o; range(1 << high).forEach((m) => { const roles = range(high).map((k) => ((m >> k) & 1 ? 'i' : 't')).join('') + 'o'.repeat(o); [1, 2, 4].forEach((ways) => { const n = Math.pow(2, o + roles.split('i').length - 1) * ways; if (n <= cells) r.push({ roles, ways }); }); }); }); return r; }, A = make(4), B = make(16), pass = [];
    A.forEach((a) => B.forEach((b) => { const r = E.judge(CACHE, { L1: a, L2: b }); if (r.passed) pass.push({ a, b, size: r.metrics.size, speed: r.metrics.speed, stars: r.stars }); })); const least = Math.min(...pass.map((x) => x.size)), at = pass.filter((x) => x.size === least), top = pass.filter((x) => x.stars === 3);
    eq([A.length * B.length, pass.length, least, Math.min(...at.map((x) => x.speed)), top.length], [7296, 152, 6, 167, 1], 'mc-2: pairs, passing, fewest gates, fastest of these, three stars'); say(`mc-2  ${A.length * B.length} pairs of caches, ${pass.length} pass, ${at.length} with ${least} gates (${[...new Set(at.map((x) => x.speed))].sort((x, y) => x - y).join(' ')} beats), ${top.length} earns three stars; fastest of all ${Math.min(...pass.map((x) => x.speed))}`);
  }
  { // mc-3: every table with at most six working rules. A cell is chosen only when the exploration needs it, so a table stands for all that agree with it.
    const EV = ['read', 'write', 'get', 'inv'], ST = ['I', 'S', 'M'], SAY = { read: ['', 'get'], write: ['', 'inv', 'wb', 'inv wb'], get: ['', 'wb'], inv: ['', 'wb'] }, OPT = EV.map((e) => { const l = []; SAY[e].forEach((x) => range(3).forEach((n) => l.push({ get: x === 'get', inv: x.startsWith('inv'), wb: x.endsWith('wb'), n, say: x }))); return l; }), found = [];
    const probe = (tab, N) => { const seen = new Set(), key = (c, m) => c.slice().sort().join('') + m, q = [{ c: Array(N).fill(0), m: 1 }]; seen.add(key(q[0].c, 1)); let need = -1;
      for (let h = 0; h < q.length; h++) { const { c, m } = q[h]; for (let i = 0; i < N; i++) for (let ev = 0; ev < 2; ev++) { const st = c[i] >> 1, cell = tab[st * 4 + ev]; if (!cell) { if (need < 0) need = st * 4 + ev; continue; } const d = c.slice(); let mm = m, gap = false;
        const hear = (e) => { let any = false, stale = false; for (let j = 0; j < N; j++) if (j !== i) { const x = tab[(d[j] >> 1) * 4 + e]; if (!x) { if (need < 0) need = (d[j] >> 1) * 4 + e; gap = true; return; } if (x.wb) { any = true; if (!(d[j] & 1)) stale = true; } d[j] = x.n * 2 + (d[j] & 1); } if (any) mm = stale ? 0 : 1; };
        if (ev === 0) { let v = d[i] & 1; if (cell.get) { hear(2); if (gap) continue; v = mm; } if (!v) return 'bad'; d[i] = cell.n * 2 + 1; } else { if (cell.inv) { hear(3); if (gap) continue; } for (let j = 0; j < N; j++) d[j] &= ~1; mm = cell.wb ? 1 : 0; d[i] = cell.n * 2 + 1; }
        const k = key(d, mm); if (!seen.has(k)) { seen.add(k); q.push({ c: d, m: mm }); } } } return need < 0 ? null : need; };
    (function go(tab, size) { const r = probe(tab, 2); if (r === 'bad') return; if (r === null) { found.push({ tab: tab.slice(), size }); return; } for (const o of OPT[r & 3]) { const n = size + (o.say || o.n !== r >> 2 ? 1 : 0); if (n > 6) continue; tab[r] = o; go(tab, n); tab[r] = null; } })(Array(12).fill(null), 0);
    const by = {}; let agree = 0; found.forEach(({ tab, size }) => { const w = {}; ST.forEach((s, a) => { w[s] = {}; EV.forEach((e, b) => { const o = tab[a * 4 + b]; w[s][e] = o ? { say: o.say, to: ST[o.n] } : { say: '', to: s }; }); }); const r = E.judge(SHARE, w); r.work = w; if (r.passed || /今天的流水跑了/.test(r.message)) agree++; (by[size] = by[size] || []).push(r); });
    const passing = (n) => (by[n] || []).filter((r) => r.passed), times = [].concat(...Object.values(by)).map((r) => r.metrics.speed), top = [].concat(...Object.values(by)).filter((r) => r.stars === 3), three = top.length;
    eq(agree, found.length, 'mc-3: the judge agrees on every table found'); eq(Math.min(...times), 88, 'mc-3: no table with six rules or fewer is faster than par'); ok(three > 0 && three < 40 && passing(2).length === 0 && passing(4).length > 0, 'mc-3: stars are neither free nor unique'); ok(top.every((r) => r.metrics.size === 6 && ST.some((s) => r.work[s].write.say === '')), 'mc-3: three stars take six rules and a note that is changed without a word');
    say(`mc-3  right tables with 2 … 6 rules: ${range(5).map((k) => (by[k + 2] || []).length).join(' ')}; inside the limit: ${range(5).map((k) => passing(k + 2).length).join(' ')}; three stars: ${three}`);
  }
  { // mc-4: hill climbing with heat, and a player who tries things at random
    const C = CREW.crew, near = I.neighbours(C), homes = new Set(C.homes), R = rng(7), most = (m) => Math.max(...range(6).map((n) => m.filter((x) => x === n).length)), T = (w) => I.schedule(CREW, w);
    const turn = (w, far) => { const z = R(), o = { map: w.map, ask: w.ask, turn: w.turn }; if (z < 0.62) { const b = Math.floor(R() * 20); if (homes.has(b)) return null; o.map = w.map.slice(); o.map[b] = R() < far ? Math.floor(R() * 6) : w.map[near[b][Math.floor(R() * near[b].length)]]; } else if (z < 0.8) { const a = Math.floor(R() * 20), b = Math.floor(R() * 20); if (homes.has(a) || homes.has(b)) return null; o.map = w.map.slice(); [o.map[a], o.map[b]] = [o.map[b], o.map[a]]; } else if (z < 0.97) { o.ask = w.ask.slice(); const i = Math.floor(R() * 6), j = Math.floor(R() * 6); [o.ask[i], o.ask[j]] = [o.ask[j], o.ask[i]]; } else o.turn = !w.turn; return most(o.map) > C.cap ? null : o; };
    const first = crew('AABBB AACBB ACCEF DDFFF'), three = new Set(); let best = 99; const front = {};
    range(12).forEach((r) => { let w = clone(first), c = 1e9; const K = 12000, g = [0.5, 3, 8][r % 3]; for (let k = 0; k < K; k++) { const heat = 14 * (1 - k / K) + 0.2, o = turn(w, 0.15); if (!o) continue; const s = T(o), v = s.total * 10 + s.calls * g; if (v <= c || R() < Math.exp((c - v) / heat)) { w = o; c = v; best = Math.min(best, s.total); front[s.calls] = Math.min(front[s.calls] || 99, s.total); if (s.total <= CREW.par.speed && s.calls <= CREW.par.size) three.add(o.map.join('')); } } });
    ok(best >= 33 && three.size > 50, `mc-4: best found ${best} s, ${three.size} maps for three stars`);
    const from = E.empty(CREW), play = (limit, calls) => { let w = clone(from), s = T(w), n = 0; while (n < 500) { if (most(w.map) <= C.cap && s.total <= limit && s.calls <= calls) return n; const o = turn(w, 0); if (!o) continue; n++; const v = T(o); if (v.total < s.total || (v.total === s.total && v.calls <= s.calls) || R() < 0.03) { w = o; s = v; } } return null; }, stat = (l, c) => { const r = range(100).map(() => play(l, c)), done = r.filter((x) => x != null).sort((a, b) => a - b); return [done.length, done[done.length >> 1]]; };
    const p1 = stat(39, 99), p2 = stat(39, 15), p3 = stat(35, 15); ok(p1[0] > 90 && p3[0] > 30 && p3[0] < 95, `mc-4: blind players ${flat([p1, p2, p3])}`);
    say(`mc-4  best ${best} s; fastest by calls ${flat(front)}; ${three.size} maps for three stars; blind players in 500 tries: pass ${p1[0]} % (${p1[1]} tries), ★★ ${p2[0]} % (${p2[1]}), ★★★ ${p3[0]} % (${p3[1]})`);
  }
}

// ================================================================== the texts
part('texts');
const len = (s) => Array.from(s).length, hintTexts = [];
const WHERE = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/;
for (const lv of LEVELS) {
  ok(len(lv.goal) <= 60 && !/[?:]/.test(lv.goal), lv.id + ' goal ' + len(lv.goal)); eq(lv.hints.length, 6, lv.id + ' hints');
  const texts = [['goal', lv.goal]].concat(lv.hints.map((h, k) => ['hint ' + (k + 1), h]), lv.tutorial.map((t, k) => ['bubble ' + (k + 1), t.text]));
  texts.forEach(([n, s]) => { ok(!WHERE.test(s) && !/答案|元件|网络|上一关/.test(s), `${lv.id} ${n} has a word it must not have`); ok(!/\s=(?!\s)|(?<!\s)=\s/.test(s), `${lv.id} ${n}: blanks around =`); });
  lv.hints.forEach((h, k) => { ok(len(h) <= 100, `${lv.id} hint ${k + 1} is ${len(h)} characters`); hintTexts.push(h); }); lv.tutorial.forEach((t, k) => ok(len(t.text) <= 60, `${lv.id} bubble ${k + 1} is ${len(t.text)} characters`));
}
Object.entries(SPICE.I18N_ZH).filter(([k]) => k.startsWith('mc.')).forEach(([k, s]) => ok(!/答案|元件|网络/.test(s) && !WHERE.test(s), k + ' has a word it must not have'));
// tutorial steps: the target is on the screen, the wait is not over before it began and ends with the tap it asks for
const DOES = { 'mc-1': { 'cut:0': ['cut:0'], cuts: ['cut:0', 'cut:1', 'cut:2'], 'by:0': ['by:0'] }, 'mc-2': { offset: ['bit:L1:1:o'], L1: ['bit:L1:5:t', 'bit:L1:4:t', 'bit:L1:3:t', 'bit:L1:2:t'] }, 'mc-4': { give: ['give:7:0'] } };
for (const lv of LEVELS) { let w = E.empty(lv); lv.tutorial.forEach((t, k) => { const d = E.show(lv, w, {}), names = new Set(['run', 'netlist', 'truth', 'hint', 'chart', 'strip']); d.desk.forEach((g) => { names.add(g.id); g.rows.forEach((r) => r.chips.forEach((c) => c && names.add(c.id))); }); d.chart.lanes.forEach((l) => names.add(l.id)); ok(names.has(t.target), `${lv.id} bubble ${k + 1} points at ${t.target}`);
  const m = /^work:(.+)$/.exec(t.until); ok(m || ['next', 'ran', 'passed'].includes(t.until), lv.id + ' bubble until ' + t.until); if (m) { ok(!E.reached(lv, w, m[1]), `${lv.id} bubble ${k + 1} is over before it began`); (DOES[lv.id][m[1]] || []).forEach((a) => { if (!E.reached(lv, w, m[1]) || a.startsWith('cut')) { const n = E.act(lv, w, a); if (!(a === 'cut:0' && w.cut && w.cut[0])) w = n; } }); ok(E.reached(lv, w, m[1]), `${lv.id} bubble ${k + 1} ends`); } }); }
{ const w = { cut: [1, 1, 1], by: [1, 0], order: range(8) }, d = E.show(PIPE, w, {}); eq(d.chart.links.filter((l) => l.tone === 'bad').map((l) => d.chart.lanes[l.to[0]].id), ['row:2', 'row:6'], 'mc-1 bubble 6: one line of each board is still red'); }
// the step that hint 3 leaves is printed nowhere the player reads before
const STEPS = {
  'mc-1': [/交错|穿插|轮流|一条.{0,4}隔着.{0,4}一条|你一条我一条|IN R0[^。]{0,6}IN R2/], 'mc-2': [/(手边|L1)[^。]{0,30}(A5[^。]{0,8}挑行|A0[^。]{0,8}挑格)/, /两行[^。]{0,6}(每行|一行)两格/],
  'mc-3': [/独占[^。]{0,16}(要|就|得)?(记总账|记账|写回总账)/, /(要数|要念)[^。]{0,14}(记总账|记一回总账|写回)/], 'mc-4': [/(俱乐部|急诊间)[^。]{0,8}(先|往前|最后)喊?/, /接着往下问/],
};
let story = null; try { story = JSON.parse(cp.execSync('git show v17-integ:text/story.zh-CN.json', { cwd: ROOT, maxBuffer: 1 << 26, stdio: ['ignore', 'pipe', 'ignore'] }).toString()); } catch (e) { try { story = JSON.parse(fs.readFileSync(path.join(ROOT, 'text', 'story.zh-CN.json'), 'utf8')); } catch (x) { story = null; } }
for (const lv of LEVELS) {
  const st = (story && story.levels && story.levels[lv.id]) || {}, prev = (story && story.levels && story.levels[lv.num > 1 ? 'mc-' + (lv.num - 1) : 'fpga-4']) || {}, tier = (story && [].concat(story.tiers || []).find((t) => t.id === 'mc')) || (story && story.tiers && story.tiers.mc) || {};
  const read = [lv.goal].concat(lv.hints.slice(0, 3), lv.tutorial.map((t) => t.text), st.client || '', st.brief || '', (st.before || []).map((l) => l.text), (tier.intro || []).map((l) => l.text), prev.fact || '', (prev.after || []).map((l) => l.text));
  STEPS[lv.id].forEach((re) => read.forEach((s) => ok(!re.test(s), `${lv.id}: the step hint 3 leaves is printed: ${s}`))); if (story) ok(st.brief, lv.id + ' has its story');
}
if (!story) say('no story text with tier mc found: the printed-step check read the level files only');
// strings: all there, none idle; the engine and the levels name no DOM and no story text of their own
Object.keys(SPICE.I18N_ZH).filter((k) => k.startsWith('mc.') && !/^mc\.(tab|title|manual|view)\./.test(k)).forEach((k) => ok(used.has(k), 'string ' + k + ' is never used'));
ok(!missing.size, 'strings missing or incomplete: ' + [...missing].join(', '));
FILES.forEach((f) => { const s = fs.readFileSync(src(f), 'utf8'), code = s.replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, ''); ok(!/\b(document|window)\b/.test(code), f + ' touches no DOM'); if (/^levels/.test(f)) ok(!/^\s*(client|brief|dialogueBefore|dialogueAfter|fact)\s*:/m.test(s), f + ' has no story text'); });

console.log(bad ? `${bad} of ${count} checks FAILED` : `all ${count} checks passed`);
process.exit(bad ? 1 : 0);
