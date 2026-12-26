// SPICE — practice coverage for every main level and engine checks for tiers 5–12.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const game = require('../src/logic.js');
require('../src/levels.js');
require('../src/i18n/zh-CN.js');

const counts = { mos: 11, gate: 17, adder: 6, alu: 14, seq: 14, can: 12, spi: 10, cpu: 14, vhdl: 8, fpga: 8, mc: 8, mod: 10 };
const level = id => game.LEVELS.find(l => l.id === id);
const parts = l => game.Stage.engineOf(l).parts;
const circuit = (l, work) => l.mode === 'stage' ? game.Stage.circuitOf(work) : work;
const check = (l, work) => game.runLevel(l, circuit(l, work));

for (const [tier, n] of Object.entries(counts)) {
  const mains = game.MAIN_LEVELS.filter(l => l.tier === tier);
  const sides = game.LEVELS.filter(l => l.tier === tier && l.parent);

  test(tier + ': two or three optional commissions per main level, three hints and no answer card', () => {
    assert.equal(sides.length, n);
    for (const home of mains) {
      const practice = game.sideLevelsOf(home.id);
      const numbers = ['mos-3', 'gate-5'].includes(home.id) ? [1, 2, 3] : [1, 2];
      assert.deepEqual(practice.map(l => l.id), numbers.map(i => home.id + 's' + i), home.id);
      assert.deepEqual(practice.map(l => l.side), numbers, home.id);
      assert.equal(new Set(practice.map(l => l.goal)).size, numbers.length, home.id);
      for (const l of practice) {
        assert.equal(l.parent, home.id);
        assert.equal(l.tier, tier);
        assert.equal(l.unlocks, null);
        assert.ok(!l.listing && !l.dialogueBefore.length && !l.dialogueAfter.length, l.id);
        for (const key of ['client', 'title', 'brief', 'goal', 'fact']) assert.ok(l[key].trim(), l.id + ' ' + key);
        assert.equal(l.hints.length, 3, l.id);
        assert.equal(new Set(l.hints).size, 3, l.id);
        for (const h of l.hints) {
          assert.ok(h.trim(), l.id);
          assert.doesNotMatch(h, /参考答案|正确答案|完整解法|照抄网表/, l.id);
        }
      }
    }
  });

  test(tier + ': each exercise requires work, can earn all stars, survives export and rejects its counterexamples', () => {
    for (const l of sides) {
      assert.equal(game.runLevel(l, { comps: [], wires: [] }).passed, false, l.id + ' empty');
      if (l.start) assert.equal(check(l, l.start).passed, false, l.id + ' start');
      const ref = circuit(l, l.solution);
      assert.equal(game.runLevel(l, ref).stars, 3, l.id);
      const text = game.toNetlist(l, ref).body;
      assert.ok(text.trim(), l.id);
      const parsed = game.parseNetlist(l, text);
      assert.deepEqual(parsed.errors, [], l.id);
      assert.equal(game.runLevel(l, parsed.circuit).stars, 3, l.id + ' reloaded');
      assert.ok(l.wrong.length >= 2, l.id);
      for (const w of l.wrong) assert.equal(check(l, w.work || w.circuit).passed, false, l.id + ' ' + w.why);
    }
  });
}

test('CPU practice checks every admissible pair, including zero, equality and four-bit wraparound', () => {
  for (const [id, lo, hi, minB, compute] of [
    ['cpu-6s1', 0, 15, 0, (a, b) => 2 * a + b],
    ['cpu-6s2', 0, 15, 0, (a, b) => { for (let i = 1; i <= b; i++) a += i; return a; }],
    ['cpu-7s1', 1, 8, 1, (a, b) => a < b ? b - a : a - b],
    ['cpu-7s2', 0, 7, 1, (a, b) => a % b]
  ]) {
    const hidden = level(id).every.tapes;
    const byPair = new Map(hidden.map(t => [t.tape.join(), t.expect]));
    assert.equal(hidden.length, (hi - lo + 1) * (hi - minB + 1));
    for (let a = lo; a <= hi; a++) for (let b = minB; b <= hi; b++) {
      assert.deepEqual(byPair.get([a, b].join()), [compute(a, b) % 16], id + ' ' + a + ',' + b);
    }
  }
});

test('VHDL: zero is a valid badge on one job and means an empty station on the other', () => {
  const badge = level('vhdl-1s1'), warn = level('vhdl-1s2'), { lampOf } = parts(badge);
  for (let rst = 0; rst <= 1; rst++) for (let code = 0; code < 16; code++) for (let key = 0; key < 16; key++) {
    const x = { rst, code, key };
    assert.equal(lampOf(x, badge), rst || code === key ? '1' : '0');
    assert.equal(lampOf(x, warn), !rst && code && code !== key ? '1' : '0');
  }
});

test('VHDL: output precedes the state change, and both batches have two detectable faults', () => {
  const expected = [[1, 1, 0, 2, 1, 2, 1, 2, 1, 2, 1, 2], [2, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3]];
  for (const side of [1, 2]) {
    const l = level('vhdl-2s' + side), { track, patrolOf } = parts(l);
    const trace = track(l.solution, '110000000001', patrolOf(l));
    assert.deepEqual(trace.want, expected[side - 1]);
    assert.deepEqual(trace.got, trace.want);
    const bench = level('vhdl-3s' + side);
    const results = check(bench, bench.solution).rows;
    assert.equal(results.filter(r => r.mark === 'caught').length, 2);
    assert.equal(results.filter(r => r.mark === 'ok').length, 4);
    const books = level('vhdl-4s' + side);
    assert.equal(check(books, level('vhdl-4').solution).passed, false);
    assert.equal(check(books, level('vhdl-4s' + (3 - side)).solution).passed, false);
  }
});

test('FPGA: both functions cover all 16 inputs, the pulses vary and the charge budgets balance', () => {
  for (const side of [1, 2]) {
    const lut = level('fpga-1s' + side);
    for (const pic of ['vote', 'cmp']) {
      const rows = lut.tests.filter(r => r.pic === pic);
      assert.equal(new Set(rows.map(r => r.n)).size, 16);
      for (const { n, in: { A, B, C, D }, out } of rows) {
        assert.equal(n, 8 * A + 4 * B + 2 * C + D);
        const votes = A + B + C + D;
        const lamp = pic === 'vote' ? (side === 1 ? votes >= 2 : votes === 2)
          : (side === 1 ? n >= 6 : n >= 4 && n <= 11);
        assert.equal(out.Y, Number(lamp));
      }
    }
    const storm = level('fpga-3s' + side);
    assert.equal(new Set(storm.tests.map(t => t.wave.join())).size, 10);
    const bank = level('fpga-4s' + side);
    assert.equal(bank.tests.reduce((n, t) => n + t.come, 0), bank.storm.cells.reduce((n, c) => n + c.size - c.has, 0));
  }
});

test('Multicore: copying the main timetable or the original district split misses the new requirements', () => {
  for (const id of ['mc-1s1', 'mc-1s2', 'mc-4s1', 'mc-4s2']) {
    const l = level(id);
    assert.equal(check(l, level(l.parent).solution).passed, false, id);
  }
});

test('System jobs check the new access requirements and the order of actual receipts', () => {
  const sign = level('mod-1s1'), least = level('mod-1s2');
  const excess = structuredClone(least.solution);
  excess.pt.ad[3] = excess.pt.seat[3];
  assert.equal(check(sign, excess).passed, true);
  assert.equal(check(sign, least.solution).passed, false);
  assert.equal(check(least, excess).passed, false);
  for (const id of ['mod-2s1', 'mod-2s2']) {
    const l = level(id);
    assert.deepEqual(check(l, level('mod-2').solution).rows.filter(r => !r.ok).map(r => r.why), [l.receipt]);
    const trace = check(l, l.solution).rows.find(r => r.why === l.receipt).trace;
    if (l.receipt === 'private') assert.ok(trace.length && trace.every(s => !s.A && !s.B));
    else assert.equal(trace.find(s => s.A || s.B).act, 'logB');
  }
});

test('Display, energy and final cutover jobs preserve protected rows and meet each deadline', () => {
  for (const side of [1, 2]) {
    const screen = level('mod-3s' + side), nights = level('mod-4s' + side), last = level('mod-5s' + side);
    assert.deepEqual(screen.want.slice(0, 2), screen.boot.slice(0, 2));
    assert.equal(nights.tests.length, 4);
    assert.equal(nights.hidden.length, 24);
    assert.equal(new Set([...nights.tests, ...nights.hidden]).size, 28);
    const { done } = parts(last).runList(last, last.solution.order);
    for (const [id, job] of Object.entries(last.jobs)) {
      assert.ok(done[id] <= (job.by || 12), id);
      for (const dep of job.need || []) assert.ok(done[dep] <= done[id] - job.d, dep + ' before ' + id);
    }
  }
});
