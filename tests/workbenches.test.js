// Tiers 9–12 use four kinds of work with the same save, text and verdict interface.
// Keep the tests independent of the browser and of tools/design-v*/check.js.
'use strict';
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const S = require('../src/logic.js');
require('../src/levels.js');
const { Stage } = S;
const level = id => S.MAIN_LEVELS.find(l => l.id === id);
const copy = x => JSON.parse(JSON.stringify(x));
const run = (l, work) => S.runLevel(l, Stage.circuitOf(work));

for (const [tier, count] of [['vhdl', 4], ['fpga', 4], ['mc', 4], ['mod', 5]]) {
  describe(tier + ' · all machines', () => {
    for (let n = 1; n <= count; n++) {
      const id = tier + '-' + n, l = level(id), e = Stage.engineOf(l);
      it(id + ' offers a guide and a fresh, unsolved initial state', () => {
        assert.ok(l.tutorial.length);
        const a = e.empty(l), b = e.empty(l);
        assert.deepEqual(a, b);
        assert.notStrictEqual(a, b);
        const r = run(l, a);
        assert.equal(r.passed, false);
        assert.equal(r.stars, 0);
        assert.ok(r.message.length > 4 && r.firstFail >= 0, r.message);
        assert.deepEqual(a, b);
      });
      it(id + ' round trips the solution through live text, earns three stars and leaves the save intact', () => {
        const board = Stage.circuitOf(l.solution), snapshot = copy(board);
        const text = Stage.toText(l, board).body, parsed = Stage.parse(l, text);
        assert.deepEqual(parsed.errors, []);
        assert.equal(Stage.toText(l, parsed.circuit).body, text);
        const r = S.runLevel(l, parsed.circuit);
        assert.equal(r.stars, 3, r.message);
        assert.ok(r.passed && r.rows.length && r.rows.every(x => x.passed));
        assert.equal(r.firstFail, -1);
        assert.deepEqual(r.metrics, S.runLevel(l, board).metrics);
        assert.deepEqual(board, snapshot);
        assert.notStrictEqual(board.work, l.solution);
        const bad = Stage.parse(l, '!!!');
        assert.equal(bad.circuit, null);
        assert.ok(bad.errors.length && bad.errors.every(x => x.message));
      });
      it(id + ' rejects each known mistake and scores every alternate solution on both limits', () => {
        assert.ok(l.wrong.length);
        for (const w of l.wrong) {
          const r = run(l, w.work);
          assert.ok(!r.passed && r.firstFail >= 0 && r.stars === 0 && r.message, w.why);
          assert.equal(r.rows[r.firstFail].passed, false);
          if (w.fail) assert.equal(r.stage.kind, w.fail, w.why);
          if (w.says && tier !== 'fpga') assert.ok(r.message.includes(w.says), r.message);
        }
        // VHDL calls its alternatives 'second', FPGA calls them 'also'.
        for (const a of [...(l.second || []), ...(l.also || [])]) {
          const r = run(l, a.work);
          assert.equal(r.passed, true, a.why);
          assert.equal(r.stars, a.stars, a.why);
          const body = Stage.toText(l, Stage.circuitOf(a.work)).body;
          const parsed = Stage.parse(l, body);
          assert.deepEqual(parsed.errors, [], a.why);
          assert.equal(S.runLevel(l, parsed.circuit).stars, a.stars, a.why);
          assert.equal(r.stars, 1 + Number(r.metrics.size <= l.par.size) + Number(r.metrics.speed <= l.par.speed));
        }
      });
    }
  });
}

describe('VHDL · priority, patrol and diagnosis', () => {
  it('accepts a repeating 0, 0, 1 only when B really cycles', () => {
    const l = level('vhdl-2'), e = Stage.engineOf(l), w = copy(l.solution);
    for (const key of ['three', 'burst', 'ring']) assert.ok(e.reached(l, w, key));
    w.B[2].t1 = 1;
    assert.ok(e.reached(l, w, 'burst'));
    assert.ok(!e.reached(l, w, 'ring'));
    assert.ok(!run(l, w).passed);
  });
  it('replays both timed machines to the actual offending beat', () => {
    for (const id of ['vhdl-2', 'vhdl-4']) {
      const l = level(id), e = Stage.engineOf(l);
      let timed = 0;
      for (const { work } of l.wrong) {
        const r = e.judge(l, work), frames = e.frames(l, work, r);
        if (r.at.block) { assert.deepEqual(frames, []); continue; }
        assert.deepEqual(frames.at(-1), r.at, id);
        if (r.at.beat > 0) {
          timed++;
          assert.equal(frames.at(-2).beat, r.at.beat - 1);
        }
      }
      assert.ok(timed);
    }
  });
  it('reports both bad boards and the first beat at which each was caught', () => {
    const l = level('vhdl-3'), r = run(l, l.solution);
    assert.match(r.message, /3 号板第 19 拍.*5 号板第 2392 拍/);
    assert.equal(r.metrics.speed, 2392);
  });
});

describe('FPGA · cost and diagnosis', () => {
  it('points to the burnt address and reports both values', () => {
    const l = level('fpga-1');
    assert.match(run(l, l.wrong[0].work).message, /应该是 1，实际是 0.*格 12.*烧坏/);
  });
  it('can retain every lookup-table bit overnight within the eight-change limit', () => {
    const l = level('fpga-2');
    assert.deepEqual(l.par, { size: 8, speed: 0 });
    const r = run(l, l.solution);
    assert.equal(r.metrics.speed, 0);
    assert.ok(r.metrics.size <= l.par.size);
    assert.ok(l.also.some(x => run(l, x.work).metrics.size === 8 && x.stars === 2));
  });
  it('retains the breaker at 19 and checks the buffer separately', () => {
    const l = level('fpga-4');
    assert.equal(l.storm.clicks, 19);
    assert.equal(l.storm.cap, 4);
    assert.match(run(l, l.start).message, /缓冲/);
    assert.equal(run(l, l.solution).metrics.speed, 2);
  });
});

describe('Multi-core · last action and cache state', () => {
  it('labels every bit, explains every tool after a failed search and groups the low bits', () => {
    const l = level('mc-2'), e = Stage.engineOf(l), w = e.empty(l), result = e.judge(l, w);
    const cache = e.show(l, w, {}).desk.find(x => x.id === 'caches');
    assert.deepEqual(cache.rows[0].chips.slice(0, 6).map(x => x.sub), ['A5', 'A4', 'A3', 'A2', 'A1', 'A0']);
    for (const [role, word] of [['i', '挑行'], ['t', '对暗号'], ['o', '挑格'], ['-', '不看']]) {
      const ui = { run: result, beat: result.at, pick: 'brush:' + role, told: true };
      const help = e.show(l, w, ui).strip.say;
      assert.ok(help.startsWith(word), help);
      assert.notEqual(e.show(l, w, { ...ui, told: false }).strip.say, help);
    }
    const offset = e.act(l, w, 'bit:L1:1:o');
    assert.equal(offset.L1.roles, '----oo');
    assert.ok(e.reached(l, offset, 'offset'));
    assert.ok(!e.reached(l, offset, 'L1'));
    assert.equal(w.L1.roles, '------');
  });
  it('identifies the rule responsible for a stale read and gives the cost in the trace', () => {
    const l = level('mc-3'), e = Stage.engineOf(l), w = e.empty(l), result = e.judge(l, w);
    assert.match(result.message, /电池铺改的时候是「空白」.*记总账/);
    const step = e.show(l, w, { run: result, beat: result.at }).strip.say;
    assert.match(step, /仓库（抄本）念 3.*1 拍.*应为 0/);
  });
  it('a fixed home is a paint selector, not an assignable block', () => {
    const l = level('mc-4'), e = Stage.engineOf(l);
    const map = e.show(l, l.start, {}).desk.find(x => x.id === 'map');
    const homes = map.rows.flatMap(r => r.chips).filter(c => c.lock);
    assert.equal(homes.length, 6);
    assert.ok(homes.every(c => !c.act && /^brush:\d$/.test(c.pick)));
  });
});

describe('Modern computer · requirements, drawing, deadlines and permissions', () => {
  for (let n = 1; n <= 5; n++) it('mod-' + n + ' keeps the requirements alongside the outcome', () => {
    const l = level('mod-' + n), e = Stage.engineOf(l);
    for (const w of [e.empty(l), l.solution]) {
      const before = e.sheet(l, w, null), after = e.sheet(l, w, e.judge(l, w));
      assert.deepEqual(after.head.slice(1), ['要求', '实际']);
      assert.deepEqual(after.head, before.head);
      assert.deepEqual(after.rows.map(r => r.cells.slice(0,2)), before.rows.map(r => r.cells.slice(0,2)));
      assert.ok(before.rows.every(r => r.cells[1] && r.cells[2] === ''));
      assert.ok(after.rows.every(r => r.cells[2]));
    }
  });
  it('the lock palette does not give away the gate program in either direction', () => {
    const l = level('mod-2'), e = Stage.engineOf(l);
    const gate = e.look(l, e.empty(l), e.ui0(l)).items.filter(i => i.id?.startsWith('add:')).map(i => i.id.slice(4));
    assert.deepEqual(gate.slice().sort(), l.solution.gate.slice().sort());
    for (const order of [gate, gate.slice().reverse()]) assert.equal(run(l, { ...l.solution, gate: order }).passed, false);
  });
  it('dragging between either pair of opposite corners selects the same inclusive rectangle', () => {
    const l = level('mod-3'), e = Stage.engineOf(l), add = e.tap(l, e.empty(l), e.ui0(l), 'add:fill');
    const ui = { ...e.ui0(l), ...add.ui };
    for (const corners of ['4:4:11:18', '11:18:4:4', '4:18:11:4', '11:4:4:18']) {
      const r = e.tap(l, add.work, ui, 'drag:' + corners);
      assert.deepEqual(r.work.ops, l.solution.ops.slice(0, 2));
      assert.equal(r.ui.corner, null);
    }
    assert.notDeepEqual(add.work.ops[1], l.solution.ops[1]);
  });
  it('the initial list visits every tier once, and selecting another job preserves the failed deadline', () => {
    const l = level('mod-5'), e = Stage.engineOf(l), w = e.empty(l), result = e.judge(l, w);
    assert.deepEqual(w.order.map(id => l.jobs[id].tier), S.TIERS.map(t => t.id));
    const ui = { ...e.ui0(l), result, ...e.ended(l, w, result) };
    const city = v => v.items.find(i => /\bc-er\b/.test(i.c));
    assert.match(city(e.look(l, w, ui)).c, /\bbad\b/);
    for (const id of w.order) {
      Object.assign(ui, e.tap(l, w, ui, 'job:' + id).ui);
      const v = e.look(l, w, ui);
      assert.match(city(v).c, /\bbad\b/);
      assert.ok(v.note.includes(S.TIERS.find(t => t.id === l.jobs[id].tier).name));
      assert.deepEqual(v.items.filter(i => /\bneed\b/.test(i.c)).map(i => i.id.slice(4)).sort(), (l.jobs[id].need || []).slice().sort());
    }
    assert.match(city(e.look(l, l.solution, { ...e.ui0(l), result: e.judge(l, l.solution) })).c, /\bgood\b/);
  });
});
