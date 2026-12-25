// Each test uses one run. An expensive, fast board is worth the same as a cheap, slow one.
'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const G = require('../build.js').assemble(), { Stars } = G;

test('Each level has two independent targets, equality counts and failed runs earn nothing', () => {
  for (const l of G.LEVELS) {
    const [a, b] = l.mode === 'switch' ? ['parts', 'staticRows'] : l.mode === 'analog' ? ['parts', 'power'] :
      l.mode === 'stage' ? ['size', 'speed'] : ['cost', 'delay'];
    const p = Stars.parOf(l);
    assert.ok(Number.isFinite(p[a]) && Number.isFinite(p[b]), l.id);
    for (const x of [0, 1]) for (const y of [0, 1]) {
      const m = { [a]: p[a] + x, [b]: p[b] + y };
      const what = l.id + ' ' + JSON.stringify(m);
      assert.equal(Stars.count(l, false, m, p), 0, what);
      assert.equal(Stars.count(l, true, m, p), 3 - x - y, what);
    }
  }
  assert.equal(Stars.meets('power', 1 + 1e-10, 1), true);
  assert.equal(Stars.meets('delay', 1 + 1e-10, 1), false);
});

test('Engines award the second bonus even if only the first target is missed', () => {
  for (const l of G.LEVELS.filter(l => l.mode === 'stage' || l.bus || l.mode === 'analog')) {
    const c = l.mode === 'stage' ? G.Stage.circuitOf(l.solution) : l.solution;
    const [a, b] = Stars.keys(l);
    const ref = G.runLevel(l, c);
    assert.equal(ref.stars, 3, l.id);
    const par = { [a]: ref.metrics[a] - 1, [b]: ref.metrics[b] };
    const r = G.runLevel(Object.assign({}, l, { par }), c);
    assert.equal(r.passed, true, l.id);
    assert.equal(r.stars, 2, l.id);
    if (r.stage) assert.equal(r.stage.stars, 2, l.id);
  }
});
