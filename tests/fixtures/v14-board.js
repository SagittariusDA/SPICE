// TEST FIXTURE, not part of the game: the v1.4 design levels (tools/design-v14/levels-v14.js) in a page, for
// tests/e2e-v14-board.js. The real alu level files are written in parallel; until they are in src/levels/ this puts
// the design data of a few of them into a copy of the built game:
//   const { build } = require('./fixtures/v14-board.js');  build() → dist/SPICE-v14-board.html
// The copy is dist/SPICE-MVP.html with one more <script> before the level assembler. A level the game already
// has (same id) is left alone, so the suite keeps working once the real levels arrive. Where the game has no tier
// `alu` yet, the fixture levels go to the end of the last tier (num 11 …): only the board is tested with them.
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'dist', 'SPICE-v14-board.html');
const IDS = ['alu-1', 'alu-2', 'alu-5', 'alu-6', 'alu-7', 'alu-2s1', 'alu-7s2'];

// the design levels as plain data (in a vm of their own: Node's globals are not touched)
function designLevels() {
  const game = require(path.join(ROOT, 'build.js')).assemble({ quiet: true });
  const vm = require('vm');
  const load = (file) => {
    const m = { exports: {} };
    const dir = path.dirname(file);
    vm.runInNewContext('(function (module, exports, require) {' + fs.readFileSync(file, 'utf8') + '\n})', {}, { filename: file })(
      m, m.exports, (name) => load(path.join(dir, /\.js$/.test(name) ? name : name + '.js')));
    return m.exports;
  };
  const L = load(path.join(ROOT, 'tools', 'design-v14', 'levels-v14.js'))(game);
  return { game, levels: L.MAIN.concat(L.SIDE) };
}

function build(opts) {
  opts = opts || {};
  const out = opts.out || OUT;
  // Do not truncate the release page while other browser tests are reading it.
  require(path.join(ROOT, 'build.js')).build({ quiet: true, out });
  const { game, levels } = designLevels();
  const have = new Set(game.LEVELS.map((l) => l.id));
  const tiers = game.TIERS.map((t) => t.id);
  const hasTier = tiers.includes('alu');
  const lastTier = tiers[tiers.length - 1];
  const defs = [];
  (opts.ids || IDS).forEach((id) => {
    if (have.has(id)) return;
    const d = levels.find((l) => l.id === id);
    if (!d) throw new Error('tools/design-v14/levels-v14.js has no level ' + id);
    const lv = JSON.parse(JSON.stringify(d));
    if (!hasTier) {
      lv.tier = lastTier;
      // a side level needs its parent: without the tier the fixture side levels are plain levels
      if (lv.side != null || lv.parent != null) { delete lv.side; delete lv.parent; lv.id = id + 'x'; }
      lv.num = 10 + Math.round(lv.num * 10) / 10;
    }
    // the words of alu-7's F (DESIGN §3 E2), where the design data does not carry them yet
    if (id === 'alu-7') lv.groups.forEach((g) => { if (g.name === 'F' && !g.labels) g.labels = { 0: '与', 1: '或', 2: '加', 3: '减' }; });
    lv.client = lv.client || 'xiaofu'; lv.brief = lv.brief || lv.goal; lv.fact = lv.fact || '';
    lv.dialogueBefore = lv.dialogueBefore || []; lv.dialogueAfter = lv.dialogueAfter || [];
    defs.push(lv);
  });
  let html = fs.readFileSync(out, 'utf8');
  const mark = '<script>\n/* ==== levels.js ==== */';
  if (html.split(mark).length !== 2) throw new Error('the built page has no levels.js script to put the fixture levels before');
  const code = '(function (S) { ' + JSON.stringify(defs).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029') +
    '.forEach(function (d) { S._levelDefs.push(d); }); })(SPICE);';
  html = html.replace(mark, () => '<script>\n/* ==== TEST FIXTURE: tools/design-v14 levels ==== */\n' + code + '\n</script>\n' + mark);
  fs.writeFileSync(out, html);
  // id in the page of each wanted level (a side level without its tier has an x at the end)
  const ids = {};
  (opts.ids || IDS).forEach((id) => { ids[id] = have.has(id) || hasTier || !/s\d+$/.test(id) ? id : id + 'x'; });
  return { file: out, ids, fixture: defs.map((d) => d.id) };
}

module.exports = { build, designLevels, IDS, OUT };
if (require.main === module) { const r = build(); console.log('built ' + path.relative(ROOT, r.file) + ' with ' + (r.fixture.join(', ') || 'no fixture level (the game has them all)')); }
