/* Proves tier 12 (现代计算机) without a page: node tools/design-v22/check.js  → exit 0
 * references, wrong answers and what the game says, the text there and back, every reference entered by taps alone, the pars by search,
 * the limits of the player's texts, and the layout in the hosts of a phone and of a desk (targets of 44 px, nothing outside, words fit). */
'use strict';
const path = require('path'), fs = require('fs'), ROOT = path.join(__dirname, '..', '..'), src = (f) => path.join(ROOT, 'src', f);
const t0 = Date.now(); let ok = 0, bad = 0;
const check = (c, m) => { if (c) ok++; else { bad++; console.log('FAIL ' + m); } };

// ---- the game's own frame where the tree has it, else the two functions of it that the engine asks for
const S = globalThis.SPICE = globalThis.SPICE || {}, missing = new Set();
if (fs.existsSync(src('stage.js'))) { require(src('logic.js')); require(src('stage.js')); } else { const e = {}; S.Stage = { engine: (k, d) => (d ? (e[k] = d) : e[k]) }; }
require(src('i18n/zh-CN/mod.js'));
S.I18N = { t: (k, v) => { const s = S.I18N_ZH[k]; if (s == null) { missing.add(k); return k; } return s.replace(/\{([A-Za-z]+)\}/g, (m, n) => (v && v[n] != null ? v[n] : m)); } };
const E = require(src('stages/kernel-engine.js')), P = E.parts;
S._levelDefs = []; require(src('levels/_lib.js')); for (let i = 1; i <= 5; i++) require(src('levels/mod-' + i + '.js'));
const L = S._levelDefs.filter((l) => l.tier === 'mod'), by = (id) => L.find((l) => l.id === id), J = JSON.stringify;
check(L.length === 5, 'five levels'); check(S.Stage.engine('kernel') === E, 'the engine is registered');

// ---- 1 references, starts and wrong answers
for (const l of L) {
  const t = process.hrtime.bigint(), r = E.judge(l, l.solution), ms = Number(process.hrtime.bigint() - t) / 1e6;
  check(r.passed && r.stars === 3, l.id + ': the reference has three stars ' + J(r.metrics)); check(ms < 20, l.id + ': judged in ' + ms.toFixed(1) + ' ms');
  check(!E.judge(l, E.empty(l)).passed, l.id + ': the start does not pass'); check(r.frames.length > 4 && r.frames.length <= 28, l.id + ': ' + r.frames.length + ' moments');
  check(l.wrong.length >= 2, l.id + ': wrong answers');
  for (const w of l.wrong) { const q = E.judge(l, w.work); check(!q.passed && q.kind === w.fail && q.message && !/[{}]/.test(q.message), l.id + ' wrong, ' + w.why + ': ' + (q.passed ? 'passes' : q.kind + ' ' + q.message)); check(q.rows[q.at] && !q.rows[q.at].ok, l.id + ': at names the row'); }
  // the text there and back
  for (const w of [E.empty(l), l.solution].concat(l.wrong.map((x) => x.work))) { const p = E.parse(l, E.text(l, w)); check(!p.errors.length && J(E.judge(l, p.work).metrics) === J(E.judge(l, w).metrics) && E.text(l, p.work) === E.text(l, w), l.id + ': the text comes back ' + J(p.errors)); }
  for (const s of ['hello', E.text(l, l.solution) + '\nxyz']) { const p = E.parse(l, s); check(p.errors.length && p.errors.every((e) => e.message && !/[{}]/.test(e.message)) && p.work === null, l.id + ': nonsense is an error'); }
  for (const w of [E.empty(l), l.solution]) for (const s of E.text(l, w).split('\n')) check([...s].reduce((a, c) => a + (c > '\u2e80' ? 13 : 7.8), 0) <= 290, l.id + ': a line of the text is too long for the panel: ' + s);
  check(E.stars(l).length === 2 && E.stars(l).every((x) => x.label && x.name && x.label.includes(String(x.limit))), l.id + ': the lines of the stars');
}

// ---- 2 the references by taps alone; the taps are the ones a player makes
const taps = {};
function play(id, list) { const l = by(id); let work = E.empty(l), ui = E.ui0(l), n = 0; for (const s of list) { const r = E.tap(l, work, ui, s); if (r.work) work = r.work; ui = Object.assign({}, ui, r.ui); n++; } taps[id] = n; const j = E.judge(l, work); check(j.passed && j.stars === 3, id + ': by taps ' + J(work) + ' ' + j.message); return work; }
const times = (n, s) => Array.from({ length: n }, () => s);
play('mod-1', ['room:4', 'cell:vent:0', 'room:5', 'cell:seat:1', 'right:r', 'cell:ad:1', 'right:r', 'cell:vent:1', 'right:r', 'cell:seat:2', 'right:-', 'cell:ad:2', 'right:-', 'cell:seat:3', 'right:r', 'cell:ad:3', 'right:-']);
play('mod-2', ['lock:logB', 'lock:cli', 'lock:sw', 'lock:mode', 'card:0', 'del', 'del', 'add:logA', 'add:logB', 'add:cli', 'add:cmp', 'add:nod', 'add:sw', 'add:ret']);
play('mod-3', ['add:fill', 'px:4:4', 'px:11:18', 'add:clear', 'px:5:5', 'px:10:7', 'add:fill', 'px:6:6', 'px:9:7', 'add:copy', 'end:from', 'px:4:5', 'px:11:14', 'end:to', 'px:4:8']);
play('mod-4', times(2, 'w0+').concat('w1+', 'w2-', times(3, 'w3-')));
play('mod-5', ['job:clamp', 'last', 'job:bank', 'last', 'job:hosp', 'last', 'job:patch', 'last', 'job:inv', 'last', 'job:clock', 'last', 'job:sw', 'last', 'job:unlock', 'last', 'job:books', 'up', 'tab:right', 'right:total', 'right:total', 'right:homes', 'right:hours', 'right:screen']);
{ // the same picture without touching a dot: only the buttons
  const l = by('mod-3'); let work = E.empty(l), ui = E.ui0(l), n = 0; const go = (s) => { const r = E.tap(l, work, ui, s); if (r.work) work = r.work; ui = Object.assign({}, ui, r.ui); n++; };
  l.solution.ops.slice(1).forEach((o, i) => { go('add:' + o.op); const c = () => work.ops[i + 1], to = (k, id, v) => { let g = 0; while (c()[k] !== v && g++ < 40) go(id + (c()[k] < v ? '+' : '-')); }; if (o.op === 'copy') go('end:from'); for (let q = 0; q < 3; q++) { to('x', 'x', o.x); to('y', 'y', o.y); if (o.op === 'copy') { go('end:to'); to('X', 'x', o.X); to('Y', 'y', o.Y); go('end:from'); } to('w', 'w', o.w); to('h', 'h', o.h); } });
  check(E.judge(l, work).stars === 3, 'mod-3 by buttons alone ' + J(work)); taps['mod-3 buttons'] = n;
}

// ---- 3 the pars
{ // mod-1: every way to put the eight doors in use into six rooms, with every right; the shut doors stay shut (opening one only costs)
  const l = by('mod-1'), doors = [['seat', 0], ['seat', 1], ['seat', 3], ['ad', 0], ['ad', 1], ['vent', 0], ['vent', 1], ['vent', 3]]; let n = 0, pass = 0, less = 0, best = 99; const at = {};
  (function go(i, used, pt) {
    if (i === doors.length) { for (let m = 0; m < 16; m++) { const q = J(pt) && JSON.parse(J(pt)); [['seat', 1], ['ad', 1], ['vent', 1], ['seat', 3]].forEach(([p, d], k) => { q[p][d] = q[p][d][0] + (m >> k & 1 ? 'w' : 'r'); }); const r = E.judge(l, { pt: q }); n++; if (r.passed) { pass++; at[r.metrics.size] = (at[r.metrics.size] || 0) + 1; if (r.metrics.size < l.par.size) less++; else if (r.metrics.size === l.par.size) best = Math.min(best, r.metrics.speed); } } return; }
    for (let r = 1; r <= Math.min(6, used + 1); r++) { pt[doors[i][0]][doors[i][1]] = r + 'w'; go(i + 1, Math.max(used, r), pt); }
  })(0, 0, { seat: ['-', '-', '-', '-'], ad: ['-', '-', '-', '-'], vent: ['-', '-', '7w', '-'] });
  check(!less && best === l.par.speed && pass > 1, 'mod-1: no table passes with fewer rooms, 14 rights are the least'); console.log('mod-1: of ' + n + ' tables ' + pass + ' pass, by rooms ' + J(at) + ', least rights with six rooms ' + best);
  const two = E.judge(l, { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '2r', '-', '3r'], vent: ['5w', '2r', '7w', '3w'] } }), one = E.judge(l, { pt: { seat: ['1w', '2r', '-', '3r'], ad: ['4w', '6w', '-', '-'], vent: ['5w', '2r', '7w', '3w'] } });
  check(two.passed && two.stars === 2, 'mod-1: one door too many costs the third star'); check(one.passed && one.stars === 1, 'mod-1: a second copy of the font costs the second star');
}
{ // mod-2: every sequence of up to seven cards behind the right locks
  const l = by('mod-2'), lock = l.solution.lock, C = P.CARDS, seq = []; let n = 0; const good = {}, how = {};
  (function go() { if (seq.length) { n++; if (seq.includes('sw') && P.plain(seq, 1).out === 'off' && P.plain(seq, 0).out === 'bounce') { const m = P.plain(seq, 1).mask; if (m <= 6 && !P.attack(lock, seq).kind) { good[seq.length] = (good[seq.length] || 0) + 1; how[m] = (how[m] || 0) + 1; } } } if (seq.length < 7) for (const c of C) { if (seq[seq.length - 1] === 'ret') break; seq.push(c); go(); seq.pop(); } })();
  check(J(Object.keys(good)) === J(['7']) && good[7] > 3, 'mod-2: seven cards are the least ' + J(good)); check(Math.min(...Object.keys(how).map(Number)) === l.par.speed, 'mod-2: four beats are the least ' + J(how));
  let locks = 0; for (let m = 0; m < 32; m++) { const k = {}; P.LOCKS.forEach((x, i) => { k[x] = m >> i & 1; }); if (E.judge(l, { lock: k, gate: l.solution.gate }).passed) locks++; } check(locks === 1, 'mod-2: one setting of the five locks passes, ' + locks);
  const lazy = E.judge(l, { lock, gate: 'cli logA logB cmp nod sw ret'.split(' ') }); check(lazy.passed && lazy.stars === 2, 'mod-2: interrupts off from the first card: two stars');
  console.log('mod-2: of ' + n + ' sequences ' + J(good) + ' pass, by beats without interrupts ' + J(how));
}
{ // mod-3: other ways; that three commands never do it and four do not either was searched apart (docs/DESIGN-v22-mod.md §4)
  const l = by('mod-3'), f = (x, y, w, h) => ({ op: 'fill', x, y, w, h }), c = (x, y, w, h) => ({ op: 'clear', x, y, w, h }), m = (x, y, w, h, X, Y) => ({ op: 'copy', x, y, w, h, X, Y }), cap = f(7, 3, 2, 1), body = f(4, 4, 8, 15);
  const ways = { 'one by one': [cap, body, c(5, 5, 6, 13), f(6, 6, 4, 2), f(6, 9, 4, 2), f(6, 12, 4, 2), f(6, 15, 4, 2)], 'a column cut in four': [cap, body, c(5, 5, 6, 13), f(6, 6, 4, 11), c(6, 8, 4, 1), c(6, 11, 4, 1), c(6, 14, 4, 1)], 'emptied first': [cap, body, c(5, 5, 6, 13), f(6, 6, 4, 2), m(6, 6, 4, 8, 6, 9)], 'walls by the copy': [cap, f(4, 4, 8, 4), c(5, 5, 6, 3), f(6, 6, 4, 2), m(4, 5, 8, 10, 4, 8), f(4, 18, 8, 1)] }, out = [];
  for (const k in ways) { const r = E.judge(l, { ops: ways[k] }); check(r.passed, 'mod-3, ' + k + ': ' + r.message); out.push(k + ' ' + r.metrics.size + '/' + r.metrics.speed + ' ' + r.stars); }
  check(E.judge(l, { ops: ways['one by one'] }).stars === 2 && E.judge(l, { ops: ways['emptied first'] }).stars === 2, 'mod-3: the pars part the ways'); console.log('mod-3: commands/beats stars: ' + out.join(', '));
}
{ // mod-4: all 2401 settings
  const l = by('mod-4'), all = []; let four = 0; for (let a = -3; a < 4; a++) for (let b = -3; b < 4; b++) for (let c = -3; c < 4; c++) for (let d = -3; d < 4; d++) { const r = E.judge(l, { w: [a, b, c, d] }); if (r.rows.slice(0, 4).every((x) => x.ok)) four++; if (r.passed) all.push([a, b, c, d].join() + ' ' + r.metrics.size + '/' + r.metrics.speed + ' ' + r.stars); }
  check(all.length === 6 && four === 28, 'mod-4: ' + four + ' settings pass the four nights, ' + all.length + ' the hidden ones too'); check(all.filter((s) => / 3$/.test(s)).length === 1 && all.filter((s) => / 2$/.test(s)).length === 2, 'mod-4: stars'); console.log('mod-4: ' + all.join(' | '));
  check(l.hidden.length === 40 && new Set(l.hidden.concat(l.tests)).size === 44 && l.hidden.concat(l.tests).every((s) => /^[0-3] [23]( [0-5]{4}){5}$/.test(s)), 'mod-4: forty-four different nights');
}
{ // mod-5: random lists (a fixed sequence of numbers)
  const l = by('mod-5'), ids = Object.keys(l.jobs), N = 20000; let s = 1; const rnd = () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; const n = [0, 0, 0, 0]; let end = 999;
  for (let i = 0; i < N; i++) { const o = ids.slice(); for (let k = 11; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [o[k], o[j]] = [o[j], o[k]]; } const r = E.judge(l, { order: o, right: l.solution.right }); n[r.stars]++; if (r.passed) end = Math.min(end, r.metrics.speed); }
  const work = ids.reduce((a, j) => a + l.jobs[j].d, 0); check(work === 20 && end === 50, 'mod-5: twenty beats on two lanes, nothing under 50 s'); check(n[0] / N > 0.8 && n[3] > 20 && n[2] > n[3], 'mod-5: ' + n); console.log('mod-5: random lists: ' + n.map((x, i) => i + ' stars ' + (x / N * 100).toFixed(1) + ' %').join(', '));
  let rights = 0; for (let m = 0; m < 729; m++) { const r = {}; P.RIGHTS.forEach((k, i) => { r[k] = 'wr-'[Math.floor(m / 3 ** i) % 3]; }); if (E.judge(l, { order: l.solution.order, right: r }).passed) rights++; } check(rights === 1, 'mod-5: one table of rights');
  check(ids.length === 12 && J(l.start.order) === J(ids), 'mod-5: twelve jobs, the start lists them by tier');
}

// ---- 4 the texts
const POS = /左边|右边|左侧|右侧|左面|右面|上面|下面|上方|下方|上边|下边|左上|右上|左下|右下|顶部|底部|顶端|底端|旁边|中间的/, BAN = /元件|网络|答案/, eq = (s) => !/\S=\s|\s=\S/.test(s);
for (const l of L) {
  check([...l.goal].length <= 60 && !/[?:]/.test(l.goal), l.id + ': goal ' + [...l.goal].length); check(l.hints.length === (l.num === 1 ? 4 : 6) && l.hints.every((h) => [...h].length <= 100), l.id + ': hints ' + l.hints.map((h) => [...h].length));
  for (const s of [l.title, l.goal].concat(l.hints, (l.tutorial || []).map((t) => t.text), l.wrong.map((w) => w.why))) check(!POS.test(s) && !BAN.test(s) && eq(s), l.id + ': ' + s);
  for (const s of [l.goal].concat(l.hints, (l.tutorial || []).map((t) => t.text))) {   // the game's rule for quotes: 「」 round a word that stands on the stage, “” round a word of the story
    for (const [, q] of s.matchAll(/「([^」]*)」/g)) check(Object.keys(S.I18N_ZH).some((k) => /^mod\./.test(k) && S.I18N_ZH[k] === q), l.id + ': 「' + q + '」 stands nowhere on the stage: ' + s);
    for (const [, q] of s.matchAll(/“([^”]*)”/g)) check(!Object.keys(S.I18N_ZH).some((k) => /^mod\./.test(k) && S.I18N_ZH[k] === q), l.id + ': “' + q + '” stands on the stage and takes 「」: ' + s);
  }
  for (const t of l.tutorial || []) check([...t.text].length <= 60 && (/^(next|ran)$/.test(t.until) || /^work:/.test(t.until)), l.id + ': bubble ' + t.text);
  ['client', 'brief', 'fact', 'dialogueBefore'].forEach((k) => check(!(l[k] && l[k].length), l.id + ': the story text is not here')); check(l.unlocks === null, l.id + ': unlocks nothing');
}
for (const k in S.I18N_ZH) if (/^mod\./.test(k)) check(!BAN.test(S.I18N_ZH[k]) && !POS.test(S.I18N_ZH[k]), k + ': ' + S.I18N_ZH[k]);
{ // the bubbles of mod-1 wait for things that the taps bring, in this order
  const l = by('mod-1'); let work = E.empty(l), ui = E.ui0(l); const want = l.tutorial.filter((t) => /^work:/.test(t.until)).map((t) => t.until.slice(5)), seen = [];
  for (const s of ['room:4', 'cell:vent:0', 'room:5', 'cell:seat:1', 'right:r', 'cell:ad:1', 'right:r', 'cell:vent:1', 'right:r', 'cell:seat:2', 'right:-', 'cell:ad:2', 'right:-']) { const r = E.tap(l, work, ui, s); if (r.work) work = r.work; ui = Object.assign({}, ui, r.ui); while (want[seen.length] && E.reached(l, work, want[seen.length])) seen.push(want[seen.length]); }
  check(J(seen) === J(want), 'mod-1: the bubbles ' + seen); const at = new Set(E.look(l, work, Object.assign({ w: 376, h: 440 }, ui)).items.map((i) => i.id)); l.tutorial.forEach((t) => check(t.target === 'run' || at.has(t.target), 'mod-1: a target ' + t.target));
}

// On short phones an inactive page (the permissions of the last level) is reached through its tab.
// Walk the opening run and the return to editing before testing the targets of the subsequent bubbles.
for (const l of L.slice(1)) for (const [w, h] of [[357, 300], [376, 420], [800, 570]]) {
  const work = E.empty(l), ui = Object.assign({ w, h }, E.ui0(l));
  check(l.tutorial && l.tutorial.length >= 2, l.id + ': missing introduction');
  for (const step of l.tutorial || []) {
    const keys = new Set(['run']), counts = {};
    for (const item of E.look(l, work, ui).items) {
      const kind = item.k + ':' + item.c.split(' ')[0];
      const n = counts[kind] = (counts[kind] || 0) + 1;
      keys.add(item.id || kind + ':' + (item.n == null ? n : 'n' + item.n));
    }
    const where = l.id + ' ' + w + '×' + h;
    check(keys.has(step.target) || keys.has('tab:' + step.target.split(':')[0]), where + ': missing ' + step.target);
    for (const k of step.keep || []) check(keys.has(k), where + ': not visible alongside ' + step.target + ': ' + k);
    if (step.until === 'ran') {
      const r = E.judge(l, work);
      check(!r.passed, where + ': the opening run should show the puzzle');
      Object.assign(ui, { result: r }, E.ended(l, work, r));
    } else if (step.target === 'edit') Object.assign(ui, E.tap(l, work, ui, 'edit').ui);
  }
}

// ---- after a run that failed: what the stage shows is what the next tap means
{
  const go = (id, k) => { const l = by(id), w = l.wrong[k].work, r = E.judge(l, w), s = { l, work: w, ui: Object.assign({ w: 376, h: 420 }, E.ui0(l), { result: r }) }; Object.assign(s.ui, E.ended(l, w, r)); return s; };
  const tap = (s, id) => { const q = E.tap(s.l, s.work, s.ui, id); Object.assign(s.ui, q.ui); if (q.work) { s.work = q.work; s.ui.old = s.ui.result; s.ui.result = null; } return s; };
  const marked = (s) => E.look(s.l, s.work, s.ui).items.filter((i) => i.id && /\bbad\b/.test(i.c)).map((i) => i.id).join(' '), off = (s) => E.look(s.l, s.work, s.ui).items.filter((i) => i.id && /\boff\b/.test(i.c)).map((i) => i.id).join(' ');
  let s = go('mod-1', 2); check(marked(s) === 'room:7 cell:seat:2' && E.judge(s.l, tap(s, 'right:-').work).stars === 3 && s.ui.sel === 'seat:2', 'mod-1: the door that failed is the one that the next tap shuts: ' + marked(s));
  s = go('mod-2', 6); const said = [], n = s.ui.result.rows[4].trace.length; check(off(s) === 'next', 'mod-2: a run ends at the last step of the trick'); for (let i = 0; i < n; i++) { said.unshift(E.look(s.l, s.work, s.ui).note); if (i < n - 1) tap(s, 'prev'); }
  check(new Set(said).size === n && off(s) === 'prev' && said[5] === S.I18N.t('mod.g.s.gran.off'), 'mod-2: back through the whole trick: ' + said); for (let i = 0; i < 5; i++) tap(s, 'next'); tap(s, 'edit'); check(!s.ui.frame && s.work.gate[s.ui.sel] === 'nod', 'mod-2: on with the work at the gap that was shown');
  s = go('mod-3', 4); check(tap(s, 'del').work.ops.length === 1 && s.work.ops[0].op === 'fill', 'mod-3: the command that was refused is the one that goes');
  s = go('mod-4', 4); check(s.ui.frame.row === 3 && tap(s, 'w2-').ui.tab === 3 && E.judge(s.l, s.work).stars === 3, 'mod-4: the night that failed stays open while a knob turns');
  s = go('mod-4', 5); tap(s, 'w3-'); check(s.ui.tab === 4 && E.look(s.l, s.work, s.ui).items.some((i) => i.id === 'case:4'), 'mod-4: so does the hidden one');
  s = go('mod-5', 2); check(s.ui.tab === 'right' && marked(s) === 'right:total', 'mod-5: the phone opens the right that is wrong, and marks no other: ' + marked(s)); s = go('mod-5', 0); check(s.ui.tab === 'list' && s.ui.sel === 'hosp' && marked(s) === 'job:hosp', 'mod-5: and the job that was late: ' + marked(s));
}

// ---- 5 the layout: a phone, a small desk, the desk
const wide = (s, f) => [...String(s)].reduce((a, c) => a + (/[\u2e80-\uffff–−＋×·]/.test(c) ? 1 : 0.58), 0) * f, low = { min: 99 };
function fits(l, work, ui, name) {
  const r = E.look(l, work, ui), on = r.items.filter((i) => i.k === 'box' && i.id), sm = ui.w < 720 ? 12 : 13; let good = true; const no = (m) => { if (good) check(false, name + ': ' + m); good = false; };
  for (const i of r.items) {
    if (i.k === 'line') continue; if (!(i.x >= 0 && i.y >= 0 && i.x + i.w <= ui.w + 1 && i.y + i.h <= r.h + 1 && i.w > 0 && i.h > 0)) no('outside: ' + J(i));
    if (i.id && i.k === 'box') { low.min = Math.min(low.min, i.w, i.h); if (i.w < 44 || i.h < 44) no('smaller than 44: ' + J(i)); }
    if (i.k !== 'box' && i.k !== 'text') continue; const room = i.w - (i.k === 'box' ? 4 : 0), tw = wide(i.t, i.f), rows = i.wrap ? Math.ceil(tw / Math.max(1, room - 6)) : 1;
    if (!i.wrap && tw > room + 1) no('too wide by ' + Math.round(tw - room) + ': ' + i.t + ' in ' + i.w); if (rows * i.f * 1.3 + (i.s ? sm * 1.25 : 0) > i.h + 3) no('too high: ' + i.t + ' / ' + (i.s || '') + ' in ' + i.w + ' × ' + i.h); if (i.s && wide(i.s, sm) > room + 1) no('second line too wide: ' + i.s + ' in ' + i.w);
  }
  for (let a = 0; a < on.length; a++) for (let b = a + 1; b < on.length; b++) { const p = on[a], q = on[b]; if (p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h) no('overlap ' + p.id + ' ' + q.id); }
  const ids = on.map((i) => i.id); if (new Set(ids).size !== ids.length) no('an id twice'); if (good) ok++; return r;
}
let looks = 0; const HOSTS = [[357, 300], [376, 420], [376, 600], [360, 416], [390, 500], [640, 300], [700, 560], [758, 756], [900, 700], [1100, 760]];
for (const l of L) for (const [w, h] of HOSTS) {
  const at = l.id + ' ' + w + '×' + h, ui0 = Object.assign({ w, h }, E.ui0(l)); const show = (work, ui, n) => { looks++; return fits(l, work, Object.assign({}, ui0, ui), at + ' ' + n); };
  for (const [n, work] of [['start', E.empty(l)], ['reference', l.solution]].concat(l.wrong.map((x, i) => ['wrong ' + (i + 1), x.work]))) {
    const r = E.judge(l, work); show(work, {}, n); show(work, { old: r }, n + ' with the last run dimmed'); const first = show(work, { result: r }, n + ' after the run'); r.frames.forEach((f, i) => show(work, { result: r, frame: f }, n + ' moment ' + i)); show(work, Object.assign({ result: r }, E.ended(l, work, r)), n + ' when the run is over');
    for (const i of first.items.filter((x) => x.id && !/off/.test(x.c))) { const q = E.tap(l, work, ui0, i.id === 'px' ? 'px:3:9' : i.id); check(q && (q.work || Object.keys(q.ui).some((k) => k !== 'frame') || /^(right|room)/.test(i.id)), at + ': a tap on ' + i.id + ' does something'); show(q.work || work, q.ui || {}, n + ' tapped ' + i.id); }
    const s = E.sheet(l, work, r), s0 = E.sheet(l, work, null); check(s.rows.length === s0.rows.length && s.rows.every((x) => x.cells.length === s.head.length && x.cells.every((c) => typeof c === 'string')) && s.rows.filter((x) => x.ok === false).length > 0 === !r.passed, at + ' ' + n + ': the sheet');
    s.rows.forEach((x, i) => { if (x.frame) show(work, { result: r, frame: x.frame }, n + ' row ' + i); });
  }
}
{ const l = by('mod-3'), ops = Array.from({ length: 12 }, (_, i) => ({ op: 'copy', x: 10, y: 8, w: 4, h: 10, X: 12, Y: 10 })); HOSTS.forEach(([w, h]) => fits(l, { ops }, { w, h, sel: 11, end: 'to' }, 'mod-3 twelve commands')); }
{ const l = by('mod-2'); HOSTS.forEach(([w, h]) => fits(l, { lock: l.solution.lock, gate: Array(8).fill('logA') }, { w, h, sel: 7 }, 'mod-2 eight cards')); }
check(!missing.size, 'every key has its words: ' + [...missing]);
console.log('taps for the references ' + J(taps) + '; ' + looks + ' pictures laid out, the smallest target ' + low.min + ' px');
console.log((bad ? 'NOT OK: ' + bad + ' failed, ' : 'ok: ') + ok + ' checks, ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s'); process.exit(bad ? 1 : 0);
