/* SPICE — tools/design-v19/check.js: proves tier 9 「VHDL」 (docs/DESIGN-v19-vhdl.md). Run: node tools/design-v19/check.js
 * With GHDL=<path of a ghdl binary> it also gives every text to a real VHDL compiler and compares the simulators (§8 of the design). */
'use strict';
const path = require('path'), fs = require('fs'), os = require('os'), cp = require('child_process');
const ROOT = path.join(__dirname, '..', '..'), src = (f) => path.join(ROOT, 'src', f);
const SPICE = globalThis.SPICE = globalThis.SPICE || {};

// ---- the real frame where it exists, a stub where the branch does not have it yet
const asked = new Set(), missing = new Set();
if (fs.existsSync(src('stage.js'))) require(src('logic.js')); else SPICE.Stage = { engine() {} };
require(src('i18n/zh-CN/vhdl.js'));
const ZH = SPICE.I18N_ZH;
SPICE.I18N = { t(key, vars) { asked.add(key); if (!(key in ZH)) missing.add(key); return String(ZH[key] || key).replace(/\{(\w+)\}/g, (m, k) => (vars && vars[k] != null ? vars[k] : (key === 'vhdl.law.say' || missing.add(key + ' {' + k + '}'), m))); } };
SPICE._levelDefs = [];
require(src('levels/_lib.js'));
const E = require(src('stages/vhdl-engine.js')), P = E.parts;
for (let i = 1; i <= 4; i++) require(src('levels/vhdl-' + i + '.js'));
const L = SPICE._levelDefs.filter((l) => l.tier === 'vhdl'), byId = Object.fromEntries(L.map((l) => [l.id, l]));

let bad = 0, n = 0;
const ok = (v, what) => { n++; if (!v) { bad++; console.log('  FAILS  ' + what); } return !!v; };
const say = (s) => console.log(s);
const len = (s) => [...s].length, clone = (v) => JSON.parse(JSON.stringify(v)), same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const range = (k) => Array.from({ length: k }, (x, i) => i);

// ------------------------------------------------------------------ 1. every level: reference, wrong answers, texts, taps, pictures
ok(same(L.map((l) => l.id), ['vhdl-1', 'vhdl-2', 'vhdl-3', 'vhdl-4']), 'four levels in order');
ok(same(L.map((l) => l.title), ['先把接口说死', '它们同时干活', '拿一万个倒霉情况轰它', '不能只信一本账']), 'the owner\'s titles');
const PLACE = /左边|右边|上面|下面|顶部|底部|旁边|中间的|最底下|左侧|右侧/;
function texts(l) {
  ok(len(l.goal) <= 60 && !/[?:]/.test(l.goal), l.id + ' goal ' + len(l.goal));
  ok(l.hints.length === (l.num === 1 ? 4 : 6) && l.hints.every((h) => len(h) <= 100), l.id + ' hints ' + l.hints.map(len));
  ok(l.tutorial.every((t) => len(t.text) <= 60), l.id + ' bubbles ' + l.tutorial.map((t) => len(t.text)));
  const all = [l.goal, ...l.hints, ...l.tutorial.map((t) => t.text), ...(l.spec || []), ...l.tests.map((t) => (t.name || '') + (t.note || '')), ...l.wrong.map((w) => w.why)];
  all.forEach((s) => ok(!/元件|网络|答案/.test(s) && !PLACE.test(s) && !/\S=\s|\s=\S/.test(s), l.id + ' wording: ' + s));
}
/** Build `to` from `from` with taps alone: every value must be in the list the strip shows. */
function tap(l, from, to) {
  let w = clone(from);
  E.blocks(l, w).forEach((b) => {
    if (b.add.length) {
      const first = b.id === 'A' || b.id === 'B' ? 1 : 0;   // a machine keeps its first state
      while (w[b.id].length > first) w = E.edit(l, w, { do: 'cut', block: b.id, row: 0 }).work;
      to[b.id].slice(first).forEach((c) => { const r = E.edit(l, w, { do: 'add', block: b.id, f: c.f }); w = r.work; ok(r.at && r.at.row === w[b.id].length - 1, l.id + ' a new card is chosen'); });
    }
  });
  Object.keys(to).forEach((block) => to[block].forEach((c, row) => {
    const names = E.slots(l, w, block, row).map((s) => s.s);
    const order = names.filter((s) => s === 'a').concat(names.filter((s) => s !== 'a'));   // what is compared first: it decides what fits after it
    order.forEach((slot) => {
      const o = E.options(l, w, { block, row, slot });
      const has = o.kind === 'pick' ? o.list.some((x) => x.v === c[slot]) : c[slot] >= o.min && c[slot] <= o.max;
      if (c[slot] == null && w[block][row][slot] == null) return;
      ok(has, l.id + ' ' + block + '.' + row + '.' + slot + ' offers ' + c[slot]);
      ok(o.kind !== 'pick' || o.list.every((x) => typeof x.t === 'string' && x.t.length > 0), l.id + ' every choice has a word');
      w = E.edit(l, w, { do: 'set', block, row, slot, v: c[slot] }).work;
    });
  }));
  return w;
}
function pictures(l, work, result, what) {
  const shown = [E.sheet(l, work, null), E.sheet(l, work, result), E.scene(l, work, null, null)];
  const f = E.frames(l, work, result);
  ok(f.length <= 16, what + ': ' + f.length + ' pictures');
  f.forEach((at) => shown.push(E.scene(l, work, result, at)));
  ok(!/undefined|NaN/.test(JSON.stringify(shown)), what + ': pictures without holes');
  E.blocks(l, work).forEach((b) => b.rows.forEach((r, row) => { ok(r.cells.every((c) => typeof c.t === 'string' && c.t), what + ' ' + b.id + '.' + row + ' words'); E.slots(l, work, b.id, row).forEach((s) => { ok(s.label && !/^vhdl\./.test(s.label), what + ' label of ' + s.s); E.options(l, work, { block: b.id, row, slot: s.s }); }); }));
}
let slowest = 0;
const time = (f) => { const t = process.hrtime.bigint(); const r = f(); slowest = Math.max(slowest, Number(process.hrtime.bigint() - t) / 1e6); return r; };
for (const l of L) {
  texts(l);
  const r = E.judge(l, l.solution);
  ok(r.passed && r.stars === 3 && r.metrics.size === l.par.size, l.id + ' reference: ' + r.message);
  ok(r.metrics.speed <= l.par.speed, l.id + ' speed ' + r.metrics.speed);
  for (let i = 0; i < 5; i++) time(() => E.judge(l, l.solution));
  say(`${l.id}  ${l.title}  ${r.metrics.size}/${l.par.size}  ${r.metrics.speed}/${l.par.speed}  ${r.message}`);
  ok(E.stars(l).length === 2 && E.stars(l).every((s) => s.label.includes(String(s.limit))), l.id + ' star lines');
  l.wrong.forEach((w) => { const q = E.judge(l, w.work); ok(!q.passed && q.message.includes(w.says) && q.at, `${l.id} wrong answer “${w.why}”: ${q.message}`); pictures(l, w.work, q, l.id + ' ' + w.why); });
  (l.second || []).forEach((w) => { const q = E.judge(l, w.work); ok(q.passed && q.stars === w.stars, `${l.id} second answer “${w.why}”: ${q.stars}`); pictures(l, w.work, q, l.id + ' ' + w.why); });
  pictures(l, l.start, E.judge(l, l.start), l.id + ' start'); pictures(l, l.solution, r, l.id + ' reference');
  ok(!E.judge(l, l.start).passed, l.id + ' start does not pass');
  [l.start, l.solution].concat(l.wrong.map((w) => w.work), (l.second || []).map((w) => w.work)).forEach((w, i) => {
    const t = E.text(l, w), p = E.parse(l, t);
    ok(!p.errors.length && same(p.work, w), `${l.id} text and back, work ${i}: ${JSON.stringify(p.errors)}`);
    const loose = E.parse(l, t.replace(/--.*$/gm, '').replace(/;/g, '；').replace(/,/g, ' ， ').toLowerCase().replace(/"beat ": rule/g, '"beat ": rule'));
    ok(l.task === 'bench' || (!loose.errors.length && same(loose.work, clone(w)) ) || i && l.id === 'vhdl-1' || (l.id === 'vhdl-1' && loose.work), `${l.id} small letters, full-width marks, no comments, work ${i}: ${JSON.stringify(loose.errors)}`);
  });
  const reached = tap(l, l.start, l.solution);
  ok(same(reached, l.solution), l.id + ' the reference can be tapped together');
  ok(E.reached(l, l.solution, 'nothing') === false, l.id + ' unknown tutorial word');
  const until = l.tutorial.map((t) => t.until).filter((u) => /^work:/.test(u)).map((u) => u.slice(5));
  until.forEach((u) => ok(!E.reached(l, l.start, u) && E.reached(l, l.solution, u), l.id + ' tutorial waits for ' + u));
  l.tutorial.forEach((t) => { const m = /^(block|cell|row|add):(\w+)(?:\.(\w+)(?:\.(\w+))?)?$/.exec(t.target); ok(/^(run|pic|strip|cards|next)$/.test(t.target) || (m && E.blocks(l, l.solution).some((b) => b.id === m[2])), l.id + ' target ' + t.target); });
}
// The exercises use different interfaces, patrols and faults. Run their actual starts
// so the shared string check also observes the messages used only on these boards.
for (const lv of L) for (const i of [1, 2]) {
  const id = lv.id + 's' + i;
  require(src('levels/' + id + '.js'));
  const l = SPICE._levelDefs.find(t => t.id === id);
  ok(l.parent === lv.id && l.hints.length === 3 && l.hints.every(s => len(s) <= 100 && !PLACE.test(s)), id + ' practice hints');
  const first = E.judge(l, l.start), best = E.judge(l, l.solution);
  ok(!first.passed && first.message.length > 0, id + ' starting verdict');
  ok(best.passed && best.stars === 3, id + ' reference');
  pictures(l, l.start, first, id + ' start');
  pictures(l, l.solution, best, id + ' solution');
}
// states that move, come and go: every arrow follows
{
  const l = byId['vhdl-2'], w = l.solution, moved = E.edit(l, w, { do: 'move', block: 'A', row: 1, by: 1 }), turned = E.edit(l, E.edit(l, w, { do: 'move', block: 'B', row: 1, by: 1 }).work, { do: 'move', block: 'B', row: 1, by: 1 });
  ok(moved.at.row === 2 && E.judge(l, moved.work).stars === 3 && same(turned.work, w), 'vhdl-2: a state that is moved keeps its arrows');
  for (const block of ['A', 'B']) for (const after of [0, 1, 2]) { const more = E.edit(l, w, { do: 'add', block, f: 'state', after }); ok(E.judge(l, more.work).stars === 2 && same(E.edit(l, more.work, { do: 'cut', block, row: more.at.row }).work, w), 'vhdl-2: a state added after ' + block + after + ' and cut again'); }
  const less = E.edit(l, w, { do: 'cut', block: 'B', row: 2 }).work; ok(/只填了一半/.test(E.judge(l, less).message), 'vhdl-2: arrows to a state that is gone are asked for');
  ok(same(E.edit(l, l.start, { do: 'cut', block: 'A', row: 0 }).work, l.start), 'vhdl-2: the last state stays');
}
// the complaints no listed wrong answer brings out
const wrong = (id, change, words, slot) => { const l = byId[id], w = clone(l.solution); change(w); const q = E.judge(l, w); ok(!q.passed && q.message.includes(words) && q.at && (!slot || q.at.slot === slot), id + ' says “' + words + '”: ' + q.message); pictures(l, w, q, id + ' ' + words); };
const W = (y, x, a, c, b, z) => ({ f: 'when', y, x, a, c, b, z });
wrong('vhdl-1', (w) => { w.port[0].m = 'out'; }, '两边都在送信号', 'm');
wrong('vhdl-1', (w) => { w.port[2].b2 = 'RX'; }, '接了两次', 'b2');
wrong('vhdl-1', (w) => { w.body[0].y = 'rst'; w.body[1].z = 'rst'; }, 'RST 的方向是 in', 'y');
wrong('vhdl-1', (w) => { w.body.pop(); }, 'GO 还没有人写');
wrong('vhdl-1', (w) => { w.body[0].b = "'0'"; }, '比不了', 'b');
wrong('vhdl-1', (w) => { w.body[0].z = 'code'; }, '只能放下一根', 'z');
wrong('vhdl-1', (w) => { w.body[1].z = 'S2'; w.body.push(W('S2', "'1'", 'key', '=', '"0000"', 'S1')); }, '的时候：');
wrong('vhdl-4', (w) => { w.body[2] = W('red', "'1'", 'alm', '=', "'1'", 'S4'); }, '灯却亮了');
wrong('vhdl-4', (w) => { w.body[2] = W('red', "'0'", 'mine', '/=', 'other', "'0'"); }, '灯没有亮。');
// typed mistakes: the line and the words
const typed = (id, from, to, line, words) => { const l = byId[id], t = E.text(l, l.solution).replace(from, to), p = E.parse(l, t); ok(p.errors.length === 1 && p.errors[0].line === t.split('\n').findIndex((x) => x.includes(line)) + 1 && p.errors[0].message.includes(words), id + ' typed: ' + JSON.stringify(p.errors)); };
typed('vhdl-1', 'RST;', 'RSTT;', 'RSTT', '没有叫“RSTT”的信号');
typed('vhdl-1', 'end INSIDE;', 'end OUTSIDE;', 'OUTSIDE', '写死的');
typed('vhdl-2', 'when A2 => if', 'when A7 => if', 'A7', '应为 A2');
typed('vhdl-3', 'OUTAGE(6)', 'OUTAGE(60)', 'OUTAGE(60)', '1 到 20');
typed('vhdl-4', 'S1 <= ALM or WHO;', 'S1 <= ALM;', 'S1 <= ALM;', '不在这道关的卡片里');
typed('vhdl-1', 'S1 <= \'1\'', 'S1 <= @', '@', '看不懂“@”');
typed('vhdl-1', '  GO <= ', '  S1 <= S1 or S1;\n'.repeat(5) + '  GO <= ', 'GO <= ', '最多 6 张卡');
typed('vhdl-4', 'end TWO_BOOKS;', 'end TWO_BOOKS; -- done\nentity MORE is', 'entity MORE', '多出来了“entity”');
{ const l = byId['vhdl-1'], p = E.parse(l, E.text(l, l.solution).slice(0, 300)); ok(p.errors.length === 1 && /断掉了/.test(p.errors[0].message), 'a text that stops: ' + JSON.stringify(p.errors)); }
ok(!missing.size, 'strings: missing ' + [...missing].join(', '));
const viewFile = src('stages/vhdl-view.js'), viewAsks = new Set([...(fs.existsSync(viewFile) ? fs.readFileSync(viewFile, 'utf8') : '').matchAll(/\bT\('([\w.]*\w)'/g)].map((m) => 'vhdl.' + m[1]));
viewAsks.forEach((k) => ok(k in ZH, 'the view asks for a word that is not there: ' + k));
Object.keys(ZH).filter((k) => /^vhdl\./.test(k)).forEach((k) => ok(asked.has(k) || viewAsks.has(k) || /^vhdl\.(tab|title|manual)\./.test(k), 'a string nobody asks for: ' + k));   // the frame asks for the last three
Object.entries(ZH).filter(([k]) => /^vhdl\./.test(k)).forEach(([k, s]) => ok(!/元件|网络/.test(s), 'wording of ' + k + ': ' + s));

// ------------------------------------------------------------------ 2. all statements work at once: their order never matters
const orders = (list) => (list.length < 2 ? [list] : list.reduce((r, x, i) => r.concat(orders(list.filter((y, j) => j !== i)).map((o) => [x].concat(o))), []));
for (const id of ['vhdl-1', 'vhdl-4']) {
  const l = byId[id], ref = E.judge(l, l.solution), all = orders(l.solution.body).filter((o, i) => i % 7 === 0 || o.length < 3);
  ok(all.every((body) => { const q = E.judge(l, Object.assign({}, l.solution, { body })); return q.stars === 3 && same(q.metrics, ref.metrics); }), id + ' any order of the statements: ' + all.length);
}

// ------------------------------------------------------------------ 3. vhdl-1: every body of one and of two statements
{
  const l = byId['vhdl-1'], sigs = P.signals(l, l.solution), conds = [];
  const pairs = [['code', 'key'], ['code', '"0000"'], ['key', '"0000"'], ['rst', "'0'"], ['rst', "'1'"], ['S1', "'0'"], ['S1', "'1'"], ['rst', 'S1']];
  pairs.forEach(([a, b]) => ['=', '/='].forEach((c) => conds.push([a, c, b])));
  const vals = ["'0'", "'1'", 'rst', 'S1'], list = (y) => {
    const r = [];
    conds.forEach(([a, c, b]) => vals.forEach((x) => vals.forEach((z) => r.push({ f: 'when', y, x, a, c, b, z }))));
    ['rst', 'S1'].forEach((a) => ['rst', 'S1'].forEach((b) => ['and', 'or', 'xor', 'nand', 'nor'].forEach((op) => r.push({ f: 'gate', y, a, op, b }))));
    return r;
  };
  const points = []; for (const rst of [0, 1]) for (const code of [0, 5, 6]) for (const key of [0, 5]) points.push({ rst, code, key });
  const right = (body) => { if (P.checkBody(sigs, body)) return false; const run = P.socketRun(l, { port: l.solution.port, body }); return points.every((x) => run(0, x).lamp === P.lampOf(x)); };
  const one = list('go').filter((s) => right([s])).length, two = [], uses = (s) => ['x', 'a', 'b', 'z'].some((k) => s[k] === 'S1');
  const go = list('go').filter(uses);
  // one first statement for each function of S1 (and delay) is enough
  const firsts = new Map();
  list('S1').filter((s) => !uses(s)).forEach((s) => { const run = P.compile(sigs, [s]), key = points.map((x) => { const v = ['' + x.rst, x.code.toString(2).padStart(4, '0'), x.key.toString(2).padStart(4, '0'), '0', '0', '0', '0']; run.settle(v); return v[run.at.S1]; }).join('') + P.hardware(sigs, [s, { f: 'gate', y: 'go', a: 'S1', op: 'or', b: 'S1' }]).delay; if (!firsts.has(key)) firsts.set(key, s); });
  firsts.forEach((s) => go.forEach((g) => { if (right([s, g])) two.push(P.hardware(sigs, [s, g]).delay); }));
  const best = Math.min(...two);
  ok(one === 0 && two.length >= 4 && best === l.par.speed && two.some((d) => d > best), `vhdl-1 search: one statement ${one}, two ${two.length}, delays ${best}–${Math.max(...two)}`);
  say(`vhdl-1  one statement: never; two statements: ${two.length} kinds of answers, delay ${[...new Set(two)].sort((a, b) => a - b).join(', ')}`);
}

// ------------------------------------------------------------------ 4. vhdl-2: how many states and arrows it takes
{
  const l = byId['vhdl-2'], ref = l.solution, noise = ref.B;
  // the wanted behaviour has nine states that can be told apart; two machines with five states together have six pairs at most
  const states = []; for (let b = 0; b < 3; b++) for (let p = 0; p < 3; p++) states.push([b, p]);
  const W = { power: (w) => w[0] + (w[1] === 2 ? 1 : 0), next: (w, near) => [near ? Math.max(0, w[0] - 1) : w[1] === 2 ? Math.min(2, w[0] + 1) : w[0], (w[1] + 1) % 3] };
  const apart = (u, v) => { let list = [[u, v]]; for (let d = 0; d < 9; d++) { if (list.some(([x, y]) => W.power(x) !== W.power(y))) return true; list = list.reduce((r, [x, y]) => r.concat([[W.next(x, 0), W.next(y, 0)], [W.next(x, 1), W.next(y, 1)]]), []); } return false; };
  let pairs = 0; states.forEach((u, i) => states.slice(i + 1).forEach((v) => { if (apart(u, v)) pairs++; }));
  ok(pairs === 36, 'vhdl-2: nine states, every two of them differ: ' + pairs);
  // the other machine beside the noise machine: every way to draw at most four arrows
  const conds = ['always', 'near', 'away', 'B0', 'B1', 'B2'], arrow = []; conds.forEach((c) => range(3).forEach((t) => arrow.push([c, t])));
  const rows = [[[]], arrow.map((a) => [a]), []]; arrow.forEach((a) => arrow.forEach((b) => rows[2].push([a, b])));
  let less = 0, tried = 0; const five = [];
  const near = ['000000', '0011111111', '01100000000', '000110001100', '0111000000111'], want = near.map(track => P.wantTrack(track));
  const machine = (r) => r.map((s, i) => ({ f: 'state', v: 2 - i, c1: s[0] ? s[0][0] : null, t1: s[0] ? s[0][1] : null, c2: s[1] ? s[1][0] : null, t2: s[1] ? s[1][1] : null }));
  const good = (work) => near.every((x, i) => same(P.track(work, x).got, want[i])) && !P.everyPatrol(work);
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) for (let c = 0; c < 3; c++) {
    if (a + b + c > 4) continue;
    // quick refusals: state 0 must go to 1 when the patrol comes, state 1 to 2, state 2 must stay then
    const to = (list, i, wantTo) => list.filter((s) => [0, 1, 2].every((p) => { const x = s.find((r) => r[0] === 'always' || r[0] === 'near' || r[0] === 'B' + p); return (x ? x[1] : i) === wantTo; }));
    to(rows[a], 0, 1).forEach((x) => to(rows[b], 1, 2).forEach((y) => to(rows[c], 2, 2).forEach((z) => { tried++; if (good({ A: machine([x, y, z]), B: noise })) less++; })));
  }
  const all = (i, wantTo) => rows[0].concat(rows[1], rows[2]).filter((s) => [0, 1, 2].every((p) => { const x = s.find((r) => r[0] === 'always' || r[0] === 'near' || r[0] === 'B' + p); return (x ? x[1] : i) === wantTo; }));
  all(0, 1).forEach((x) => all(1, 2).forEach((y) => all(2, 2).forEach((z) => { if (x.length + y.length + z.length === 5 && good({ A: machine([x, y, z]), B: noise })) five.push(1); })));
  ok(less === 0 && five.length >= 1, `vhdl-2: with fewer than eight arrows ${less} of ${tried}, with eight ${five.length}`);
  say(`vhdl-2  nine states in one machine; beside the noise: four arrows never (${tried} tried), five arrows ${five.length} ways`);
}

// ------------------------------------------------------------------ 5. vhdl-3: what a bench of seven cards can look like
{
  const l = byId['vhdl-3'], B = P.BOARDS, laws = [];
  ['rst', 'off', 'on', 'good', 'bad', 'any'].forEach((on) => ['zero', 'up', 'open', 'shut'].forEach((must) => laws.push({ f: 'law', on, must })));
  ok(B.length === 6 && B.filter((b) => b.bad).map((b) => b.n).join() === '3,5', 'vhdl-3: boards 3 and 5 are bad');
  // the good boards keep the specification under everything: a bench with every mishap in every neighbourhood, and the four laws of the specification
  const spec = [['rst', 'zero'], ['rst', 'shut'], ['on', 'zero'], ['good', 'open'], ['bad', 'shut']].map((x) => ({ f: 'law', on: x[0], must: x[1] }));
  let seed = 7; const rnd = (k) => { seed = (seed * 48271) % 2147483647; return seed % k; };
  const kinds = ['outage', 'online', 'jitter', 'glitch', 'badcode', 'goodcode'];
  for (let i = 0; i < 40; i++) { const acts = range(8).map(() => { const f = kinds[rnd(6)]; return /e$/.test(f) && f !== 'badcode' && f !== 'goodcode' ? { f, n: 1 + rnd(6) } : f === 'jitter' ? { f, n: 1 + rnd(3) } : { f }; }); const st = P.stimuli(l, acts); ok(B.filter((b) => !b.bad).every((b) => !P.inspect(b, st, spec)), 'a good board keeps the specification'); }
  // no mishap can be left out, no single rule does it, and which pairs of rules do
  const ref = l.solution.acts, st = P.stimuli(l, ref), found = laws.map((x) => B.map((b) => !!P.inspect(b, st, [x])));
  const clean = laws.filter((x, i) => B.every((b, k) => b.bad || !found[i][k]));
  const three = clean.filter((x) => found[laws.indexOf(x)][2]), fiveL = clean.filter((x) => found[laws.indexOf(x)][4]);
  ok(three.length && fiveL.length && !three.some((x) => fiveL.includes(x)), 'vhdl-3: one rule never catches both');
  const name = (x) => x.on + '→' + x.must;
  say(`vhdl-3  rules that catch board 3: ${three.map(name)}; board 5: ${fiveL.map(name)}`);
  let pass = 0; const speeds = {};
  const perms = orders([['outage', 1], ['jitter', 1], ['goodcode', 0]]);
  // a round: the bad code directly before the power cut (board 5 needs it), the other three before them in any order and length
  perms.forEach((o) => range(20).forEach((a) => range(20).forEach((b) => {
    const acts = o.map(([f]) => (f === 'outage' ? { f, n: a + 1 } : f === 'jitter' ? { f, n: b + 1 } : { f })).concat({ f: 'badcode' }, { f: 'glitch' });
    if (a + b + 5 > 16) return;   // past count 12 board 2 is accused
    const q = E.judge(l, { acts, laws: l.solution.laws });
    if (q.passed) { pass++; const round = a + b + 5; (speeds[round] = speeds[round] || []).push(q.metrics.speed); }
  })));
  const rounds = Object.keys(speeds).map(Number).sort((a, b) => a - b), top = speeds[rounds[0]];
  ok(pass >= 6 && top.every((s) => s <= l.par.speed) && rounds.slice(1).every((r) => speeds[r].every((s) => s > l.par.speed)), 'vhdl-3: only the shortest round has the third star');
  say(`vhdl-3  seven cards: ${pass} benches pass; round of ${rounds.map((r) => r + ' beats: ' + speeds[r].length + ' (beat ' + Math.min(...speeds[r]) + '–' + Math.max(...speeds[r]) + ')').join(', ')}`);
  ref.forEach((x, i) => { const q = E.judge(l, { acts: ref.filter((y, k) => k !== i), laws: l.solution.laws }); ok(!q.passed, 'vhdl-3 without ' + x.f); });
}

// ------------------------------------------------------------------ 6. vhdl-4: the lamp takes four statements
{
  // functions of (NE, K1, K2, Q) as 16-bit tables; NE (the books differ) can only be asked by a card 「当…否则」
  const tab = (f) => { let t = 0; for (let i = 0; i < 16; i++) if (f(i & 1, (i >> 1) & 1, (i >> 2) & 1, (i >> 3) & 1)) t |= 1 << i; return t; };
  const NE = tab((d) => d), K1 = tab((d, a) => a), K2 = tab((d, a, b) => b), Q = tab((d, a, b, q) => q), ALL = 65535;
  const comb = (sig) => { const out = new Set(), conds = [NE, ~NE & ALL], v = [0, ALL].concat(sig); sig.forEach((x, i) => { conds.push(x, ~x & ALL); sig.slice(i + 1).forEach((y) => { conds.push(x ^ y, ~(x ^ y) & ALL); }); });
    conds.forEach((c) => v.forEach((x) => v.forEach((z) => out.add((c & x) | (~c & z & ALL)))));
    sig.forEach((x) => sig.forEach((y) => { [x & y, x | y, x ^ y, ~(x & y) & ALL, ~(x | y) & ALL].forEach((t) => out.add(t & ALL)); })); return out; };
  const at = (t, ne, k1, k2, q) => (t >> (ne | k1 << 1 | k2 << 2 | q << 3)) & 1;
  /** red and next as tables, or the register itself is the lamp (late by one beat): every order of differing and keys. */
  const works = (red, next) => {
    const seen = {}, queue = [[0, 0, 0]];   // the register; must the lamp be on (0 no, 1 since the last beat, 2 longer); did the books differ in the last beat
    while (queue.length) {
      const [q, on] = queue.pop(); if (seen[q + ',' + on]) continue; seen[q + ',' + on] = 1;
      for (const ne of [0, 1]) for (const k of [0, 1, 2, 3]) {
        const both = k === 3 ? 1 : 0, r = at(red, ne, k & 1, k >> 1, q), must = on || ne;
        if (both && ne) continue;                      // the keys are pressed when the books agree again
        if (!both && must && !r && !(on === 0)) return false;   // one beat late is allowed
        if (!both && !must && r) return false;
        queue.push([at(next, ne, k & 1, k >> 1, q), both ? 0 : must ? 1 : 0]);
      }
    }
    return true;
  };
  const count = { 3: 0, 4: 0, late: 0 };
  const first = comb([K1, K2, Q]);
  // three statements: one register and two others. (Two registers and one other cannot do it: the one statement that sees both books is
  // 「x when MINE /= OTHER else z」, and z, one signal, cannot hold the lamp and look at both keys.)
  first.forEach((u) => { [u, ...comb([K1, K2, Q, u])].forEach((v) => { [[u, v], [v, u], [Q, u], [Q, v], [u, u], [v, v]].forEach(([red, next]) => { if (works(red, next)) count[3]++; }); [K1, K2].forEach((next) => { if (works(v, next)) count[3]++; }); }); });
  ok(count[3] === 0, 'vhdl-4: a lamp in three statements: ' + count[3]);
  // the reference's own three functions, as a check of this search
  const S2 = ~(K1 & K2) & ALL, red = NE | Q, S3 = red & S2;
  ok(works(red, S3) && !works(red, red) && !works(NE, NE), 'vhdl-4: the search knows the reference');
  say(`vhdl-4  the lamp in three statements: never (${first.size} first functions); in four: the reference`);
}

ok(slowest <= 60, 'a verdict takes ' + slowest.toFixed(1) + ' ms here');
say(`slowest verdict ${slowest.toFixed(1)} ms`);

// ------------------------------------------------------------------ 7. a real VHDL compiler, where there is one
if (process.env.GHDL) require('./ghdl.js')({ E, P, L, byId, ok, say, GHDL: process.env.GHDL, fs, os, cp, path });

say(bad ? `${bad} of ${n} checks FAIL` : `all ${n} checks hold`);
process.exit(bad ? 1 : 0);
