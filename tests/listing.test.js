'use strict';
// v1.7: the last page of the tier SPICE (src/listing.js, docs/CONTRACT.md §8 '作业结束'): what it prints.
// Run: node --test tests/listing.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
for (const f of ['logic.js', 'levels.js', 'listing.js']) require(path.join(__dirname, '..', 'src', f));
const SPICE = globalThis.SPICE;
const VOLTS = SPICE.MAIN_LEVELS.filter((l) => l.mode === 'analog');

function save(ids) {
  const s = { done: {}, circuits: {} };
  ids.forEach((id) => {
    const l = SPICE.LEVELS.find((x) => x.id === id), r = SPICE.runLevel(l, l.solution);
    s.done[id] = { stars: r.stars, metrics: r.metrics };
    s.circuits[id] = l.solution;
  });
  return s;
}

describe('listing: the printed rows', () => {
  it('one line for every solved level in volts, in the order of the game, with the power of its best run', () => {
    const rows = SPICE.Listing.rows(SPICE.MAIN_LEVELS, save(VOLTS.map((l) => l.id).concat('mos-1', 'gate-1')));
    const jobs = rows.filter((r) => r.kind === 'job');
    assert.deepEqual(jobs.map((r) => r.id), VOLTS.map((l) => l.id));
    assert.deepEqual(jobs.map((r) => r.left), VOLTS.map((l) => (l.tier === 'can' ? 'CANCER ' : 'SPICE ') + '0' + l.num));
    jobs.forEach((r) => { const l = VOLTS.find((x) => x.id === r.id); assert.equal(r.name, l.title); assert.equal(r.right, SPICE.analog.show(SPICE.runLevel(l, l.solution).metrics.power, 'W')); });
    assert.equal(rows[0].kind, 'title');
    assert.deepEqual(rows.slice(-2).map((r) => r.left), ['JOB CONCLUDED', 'TOTAL JOB TIME']);
    assert.match(rows[rows.length - 1].right, /^\d+\.\d\d s$/);
    assert.equal(rows.filter((r) => r.kind === 'blank').length, 3, 'before each tier and before the end');
  });
  it('a level that is not solved has no line; a solved one without numbers (a damaged save) has a dash', () => {
    const s = save(['can-1', 'spi-5']);
    s.done['can-2'] = { stars: 1, metrics: null };
    s.circuits['can-2'] = { comps: [], wires: [] };
    const jobs = SPICE.Listing.rows(SPICE.MAIN_LEVELS, s).filter((r) => r.kind === 'job');
    assert.deepEqual(jobs.map((r) => [r.id, r.right]), [['can-1', '925 µW'], ['can-2', '—'], ['spi-5', '913 µW']]);
  });
  it('one level asks for the page: the last one of the tier SPICE', () => {
    assert.deepEqual(SPICE.LEVELS.filter((l) => l.listing).map((l) => l.id), ['spi-5']);
  });
});
