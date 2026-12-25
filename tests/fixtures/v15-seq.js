// TEST FIXTURE, not part of the game: the sequence levels of tier 5 (seq-1 … seq-7, src/levels/seq-*.js) for the
// browser suites e2e-v15-chips, e2e-v15-steps, e2e-v15-board and e2e-v15-levels.
//   const { build, gameLevels, IDS } = require('./fixtures/v15-seq.js');
//   build({ out }) → the built game in a file of the suite's own (default dist/SPICE-v15-seq.html): the real levels
//   build({ out, extra(levels) → [level data] }) → the same page with a suite's own test boards (ids the game does
//     not have), one more <script> before the level assembler. They get text of their own; the game's levels stay as they are.
//   gameLevels() → the seven levels as plain data, with their reference and wrong circuits
// (Before the level files existed this file put the levels of tools/design-v15 into the page. The design's data and
// the game's are the same now: tests/seq-steps.test.js.)
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'dist', 'SPICE-v15-seq.html');
const IDS = ['seq-1', 'seq-2', 'seq-3', 'seq-4', 'seq-5', 'seq-6', 'seq-7'];
const copy = (x) => JSON.parse(JSON.stringify(x));

function gameLevels() {
  const game = require(path.join(ROOT, 'build.js')).assemble({ quiet: true });
  return IDS.map((id) => {
    const lv = game.LEVELS.find((l) => l.id === id);
    if (!lv || !lv.sequence) throw new Error('the game has no sequence level ' + id);
    return copy(lv);
  });
}

function build(opts) {
  opts = opts || {};
  const dist = require(path.join(ROOT, 'build.js')).build({ quiet: true });
  const levels = gameLevels(), out = opts.out || OUT;
  let html = fs.readFileSync(dist, 'utf8');
  const defs = (opts.extra ? opts.extra(copy(levels)) : []).map((lv, i) => {
    if (IDS.includes(lv.id)) throw new Error('the game has a level ' + lv.id + ' of its own');
    delete lv.wrong;
    return Object.assign(lv, { num: 40 + i, client: lv.client || 'xiaofu', brief: lv.brief || lv.goal, fact: lv.fact || '', dialogueBefore: [], dialogueAfter: [], tutorial: [] });
  });
  if (defs.length) {
    const mark = '<script>\n/* ==== levels.js ==== */';
    if (html.split(mark).length !== 2) throw new Error('the built page has no levels.js script to put the test levels before');
    const code = '(function (S) { ' + JSON.stringify(defs).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') +
      '.forEach(function (d) { S._levelDefs.push(d); }); })(SPICE);';
    html = html.replace(mark, () => '<script>\n/* ==== TEST FIXTURE: test boards ==== */\n' + code + '\n</script>\n' + mark);
  }
  fs.writeFileSync(out, html);
  return { file: out, extra: defs.map((d) => d.id) };
}

module.exports = { build, gameLevels, IDS, OUT };
