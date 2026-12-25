'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
require('../src/logic.js');
require('../src/levels.js');
require('../src/editor.js');
const S = globalThis.SPICE;

function board(level, circuit) {
  const { comps, wires } = S.fullCircuit(level, circuit);
  S.Editor.busBoard(!!level.bus);
  return Object.assign(Object.create(S.Editor.prototype), {
    level, comps, wires, scale: .5, _bus: !!level.bus, compById: new Map(comps.map(c => [c.id, c])),
    kindOf: new Map(comps.map(c => [c.id, c.fixed ? 'fixed' : 'player'])),
  });
}

function wire(id, a, b) {
  const pin = k => ({ comp: k.split('.')[0], pin: k.split('.')[1] });
  return { id, a: pin(a), b: pin(b) };
}
const resistor = (id, x, y) => ({ id, type: 'R', x, y });
const crossing = {
  comps: [resistor('R1', 500, 150), resistor('R2', 500, 450)],
  wires: [wire('h', 'IN:A.P', 'OUT:Y.P'), wire('v', 'R1.2', 'R2.1')],
};
const io = { inputs: ['A'], outputs: ['Y'] };

function checkPath(ed, w) {
  const path = ed._curveFor(w.a, w.b);
  assert.ok(path && path.len > 0, w.id);
  for (const [ref, i, next, d] of [[w.a, 0, 1, 0], [w.b, -1, -2, path.len]]) {
    const p = ed._pinWorld(ref.comp, ref.pin), q = path.points.at(next);
    assert.deepEqual(path.at(d), [p.x, p.y]);
    assert.deepEqual(path.points.at(i), [p.x, p.y]);
    assert.ok((q[0] - p.x) * p.dx + (q[1] - p.y) * p.dy > 0, w.id + ' doubles back into a pin');
  }
  for (let i = 1; i < path.points.length; i++) {
    const a = path.points[i - 1], b = path.points[i];
    assert.ok(a[0] === b[0] || a[1] === b[1]);
  }
  // Include curved corners and bridge samples. Check the entire span between adjacent samples.
  const parts = ed.comps.map(c => {
    const g = S.partGeom(c.type, ed._bus);
    const r = c.id === w.a.comp || c.id === w.b.comp ? g.box : g.rect;
    return [c.x + r[0], c.y + r[1], c.x + r[2], c.y + r[3], c.id];
  });
  for (let i = 1; i < path.pts.length; i++) {
    const [x, y] = path.pts[i], [a, b] = path.pts[i - 1];
    assert.ok(x >= 0 && x <= 1000 && y >= 0 && y <= 600);
    for (const r of parts) {
      if (Math.max(x, a) < r[0] || Math.min(x, a) > r[2] || Math.max(y, b) < r[1] || Math.min(y, b) > r[3]) continue;
      assert.fail([ed.level.id, w.id, 'intersects', r[4], x, y].join(' '));
    }
  }
  return path;
}

test('every pair of distinct pins on one symbol can be joined around its outside', () => {
  const old = new Set(S.LEVELS.filter(l => !l.bus && l.mode !== 'stage').flatMap(l => (l.palette || []).concat((l.locked || []).map(c => c.type))));
  for (const type of Object.keys(S.LIB)) {
    if (S.bus.SHOW[type] && !old.has(type)) continue;   // the chips of the bus boards (v1.8) have thick pins, one for four lines: the boards below
    const pins = S.Editor.geom(type).pinList;
    for (let i = 0; i < pins.length; i++) for (const b of pins.slice(i + 1)) {
      const w = wire(type, 'X.' + pins[i], 'X.' + b);
      const ed = board({}, { comps: [{ type, id: 'X', x: 500, y: 300 }], wires: [w] });
      const path = checkPath(ed, w);
      assert.ok(path.points.length >= 4);
      assert.equal(path.jumps.length, 0);
      assert.equal(path.dots.length, 0);
      assert.ok(path.dist2(...path.at(path.len / 2)) < 1e-8);
    }
  }
});

test('an unconnected crossing gets one visible arch and no straight hit target across the air gap', () => {
  for (const reverse of [false, true]) {
    const ed = board(io, { ...crossing, wires: reverse ? [...crossing.wires].reverse() : crossing.wires });
    ed.sim = { pinValues: { 'IN:A.P': 1, 'R1.2': 1 } };
    const [h, v] = crossing.wires.map(w => checkPath(ed, w));
    assert.equal(h.jumps.length, 1);
    assert.equal(v.jumps.length + h.dots.length + v.dots.length, 0);
    const j = h.jumps[0];
    assert.deepEqual([j.x, j.y], [500, 300]);
    const crown = h.at((j.from + j.to) / 2);
    assert.ok(Math.abs(crown[0] - j.x) < 1e-6 && crown[1] < j.y - 5);
    assert.ok(h.dist2(j.x, j.y) > 25);
    assert.equal(ed._wireAt(crown, 8).id, 'h');
    assert.equal(ed._wireAt([j.x, j.y], 8).id, 'v');
    const before = ed._routes();
    ed.sim = null;
    assert.equal(ed._routes(), before);
  }
});

test('fan-out is a filled junction. A snapped preview cannot modify the saved topology', () => {
  const l = S.LEVELS.find(l => l.id === 'gate-1');
  const ed = board(l, l.solution), scene = JSON.stringify([ed.comps, ed.wires]);
  const routes = ed._routes();
  const paths = [...routes.paths.values()];
  assert.equal(paths.flatMap(r => r.jumps).length, 0);
  assert.equal(paths.flatMap(r => r.dots).length, 1);
  const { a, b } = wire('p', 'X1.A', 'X1.Y');
  const preview = routes.withWire(a, b);
  assert.equal(preview, routes.withWire(a, b));
  assert.equal(preview.paths.size, routes.paths.size + 1);
  assert.equal(JSON.stringify([ed.comps, ed.wires]), scene);
  assert.equal(ed._routes(), routes);
});

test('a through wire goes around local return loops and only hops the independent supply', () => {
  const level = S.LEVELS.find(l => l.id === 'mos-4');
  const circuit = {
    comps: [resistor('R1', 500, 420), { id: 'M', type: 'NMOS', x: 310, y: 300 }, resistor('R2', 690, 300)],
    wires: [
      wire('through', 'IN:A.P', 'OUT:Y.P'), wire('drain', 'M.D', 'M.S'), wire('short', 'R2.1', 'R2.2'),
      wire('power', 'VDD.P', 'R1.1'), wire('ground', 'R1.2', 'GND.P'), wire('gate', 'IN:A.P', 'M.G'),
    ],
  };
  const ed = board(level, circuit);
  const paths = ed.wires.map(w => checkPath(ed, w));
  assert.deepEqual(paths.flatMap(r => r.jumps.map(j => j.x)), [500]);
  assert.equal(paths.flatMap(r => r.dots).length, 1);
  for (const path of paths.slice(1, 3)) {
    const middle = path.at(path.len / 2);
    assert.ok(middle[1] > 250 && middle[1] < 350);
  }
});

test('moving an unrelated obstacle reroutes both the wire and its hit test', () => {
  const ed = board(io, { comps: [resistor('R', 500, 150)], wires: [crossing.wires[0]] });
  const direct = checkPath(ed, ed.wires[0]);
  assert.equal(direct.len, 740);
  ed._movePart(ed.comps.at(-1), { x: 500, y: 300 });
  const around = checkPath(ed, ed.wires[0]);
  assert.ok(around.len > direct.len);
  assert.equal(ed._wireAt([500, 300], 8), null);
  assert.equal(ed._wireAt(around.at(around.len / 2), 8).id, 'h');
  ed._movePart(ed.comps.at(-1), { x: 500, y: 150 });
  assert.deepEqual(checkPath(ed, ed.wires[0]).points, direct.points);
});

test('dragging one chip through a second chip keeps the base grid and restores the old paths on cancel', () => {
  const level = S.LEVELS.find(l => l.id === 'alu-7');
  const ed = board(level, structuredClone(level.solution));
  const chip = ed.compById.get('X1'), other = ed.compById.get('X3');
  const origin = { x: chip.x, y: chip.y };
  const before = [...ed._routes().paths.values()].map(p => p.points);
  const rect = S.partGeom(other.type).rect;
  for (const x of [other.x + rect[0] - rect[2], other.x - 20]) {
    ed._movePart(chip, { x, y: other.y });
    const plan = ed._routes();
    assert.equal(plan.grid.canRefine(), false);
    assert.equal(plan.paths.size, ed.wires.length);
    assert.ok([...plan.paths.values()].every(p => Number.isFinite(p.len)));
  }
  ed._movePart(chip, origin);
  assert.deepEqual([...ed._routes().paths.values()].map(p => p.points), before);
});

test('v1.5: a big board is laid out in one pass while a part is dragged, and in full when it is let go', () => {
  const level = S.LEVELS.find(l => l.id === 'seq-7');
  const ed = board(level, structuredClone(level.solution));
  const points = () => [...ed._routes().paths.values()].map(p => p.points);
  const full = points();
  assert.equal(ed._routes().rough, false);
  const chip = ed.compById.get('X2'), origin = { x: chip.x, y: chip.y };
  ed.gesture = { mode: 'move' };
  assert.deepEqual(points(), full);                      // nothing has moved yet: the plan stays
  ed._movePart(chip, { x: chip.x + 20, y: chip.y });
  ed._movePart(chip, origin);
  const plan = ed._routes();
  assert.equal(plan.rough, true);                        // this board needs more passes than one
  assert.equal(ed._routes(), plan);
  assert.equal(plan.paths.size, ed.wires.length);
  for (const w of ed.wires) assert.ok(ed._curveFor(w.a, w.b).len > 0);
  ed.gesture = null;
  assert.equal(ed._routes().rough, false);
  assert.deepEqual(points(), full);
  // a small board has its full layout at every step
  const small = S.LEVELS.find(l => l.id === 'gate-6'), sm = board(small, structuredClone(small.solution));
  sm.gesture = { mode: 'move' };
  sm._movePart(sm.comps.at(-1), { x: 500, y: 300 });
  const during = [...sm._routes().paths.values()].map(p => p.points);
  sm.gesture = null; sm._wirePlan = null;
  assert.deepEqual([...sm._routes().paths.values()].map(p => p.points), during);
});

test('v1.5: the layout shown for a snapped wire is the one the board has after the drop', () => {
  for (const id of ['gate-4', 'alu-6', 'seq-4', 'seq-6']) {
    const level = S.LEVELS.find(l => l.id === id);
    const ed = board(level, structuredClone(level.solution)), last = ed.wires.pop();
    const plan = ed._routes();
    assert.equal(plan.proposed(last.a, last.b), null);
    const shown = plan.withWire(last.a, last.b);
    assert.equal(plan.proposed(last.a, last.b), shown);
    assert.equal(plan.proposed(last.b, last.a), null);
    ed.wires.push(last); ed._wirePlan = null;
    const then = ed._routes();
    assert.deepEqual([...shown.paths].map(([k, p]) => [k, p.pts]), [...then.paths].map(([k, p]) => [k, p.pts]), id);
  }
});

test('locked wires, reference circuits and wrong answers avoid symbols and distinguish all crossings', () => {
  const machine = S.asm.board(S.LEVELS.find(l => l.stage === 'asm'));   // v1.8: the board beside the programs
  for (const l of S.LEVELS.filter(x => x.mode !== 'stage').concat(Object.assign({}, machine, { solution: { comps: [], wires: [] } }))) for (const c of [l.solution, ...(l.wrong || []).map(w => w.circuit)]) {
    if (!c) continue;
    const ed = board(l, c), routes = ed._routes();
    for (const w of ed.wires) checkPath(ed, w);
    for (const h of routes.h) for (const v of routes.v) {
      const x = v.at, y = h.at;
      if (h.route.net === v.route.net || x < h.lo || x > h.hi || y < v.lo || y > v.hi) continue;
      const hops = [h, v].filter(s => s.route.jumps.some(j => j.x === x && j.y === y));
      assert.equal(hops.length, 1, l.id + ' at ' + x + ',' + y);
    }
    for (const tracks of [routes.h, routes.v]) for (const a of tracks) for (const b of tracks) {
      if (a.route.net !== b.route.net && a.at === b.at) assert.ok(a.hi < b.lo || b.hi < a.lo, l.id);
    }
  }
});
