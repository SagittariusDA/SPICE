// TEST FIXTURE for tests/e2e-v14-truth.js (v1.4 work items E2 and E3: 真值表 by numbers, long tables).
// The tier-4 level files are written by the level designers; until they are in src/levels/, this takes six of the
// design's levels (tools/design-v14/levels-v14.js: alu-1, alu-3, alu-4, alu-5, alu-6, alu-7) and builds a game that
// has them as side levels of add-3 (add-3s3 … add-3s9; the tier `alu` does not exist in the text yet), in
// dist/SPICE-v14-truth.html. The level data is the design's, with two additions for the tests: `labels` on the F
// group (与 或 加 减; 与 或 加 加非B on alu-6), which the design file does not carry yet, and a client and a brief (every level needs them).
// `alu-3x` is alu-3 with other showRows: none of its 16 shown rows has A = B, so the design's wrong circuit
// 「GT 直接接了 C」, which fails exactly the 16 rows with A = B, fails no row that the table shows. (In the design's
// own showRows four rows have A = B, and that circuit stops on a shown row.)
//   const { make, IDS } = require('./fixtures/v14-truth.js');  const file = make();
// Nothing here is part of the game (dist/ is not in the repository).
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const DIR = path.join(ROOT, 'dist', 'v14-truth-fixture');
const OUT = path.join(ROOT, 'dist', 'SPICE-v14-truth.html');
const HOME = 'add-3';
// design id → the fixture's id
const IDS = { 'alu-5': HOME + 's3', 'alu-3x': HOME + 's4', 'alu-1': HOME + 's5', 'alu-3': HOME + 's6', 'alu-4': HOME + 's7', 'alu-6': HOME + 's8', 'alu-7': HOME + 's9' };
// alu-3x: [A, B] of its shown rows
const A3X_ROWS = [[5, 3], [3, 5], [1, 2], [2, 1], [4, 3], [8, 7], [7, 8], [15, 0], [0, 15], [9, 12], [12, 9], [1, 0], [0, 1], [3, 4], [6, 14], [14, 6]];
// as the real levels label F: 11 is 「减」 on alu-7 (CIN = F0 makes it A − B) and 「加非B」 on alu-6 (A + 非B + CIN)
const F_LABELS = { 0: '与', 1: '或', 2: '加', 3: '减' };
const F_LABELS_6 = { 0: '与', 1: '或', 2: '加', 3: '加非B' };

function make() {
  const B = require(path.join(ROOT, 'build.js'));
  const SPICE = B.assemble();
  const home = SPICE.LEVELS.find(l => l.id === HOME);
  const design = require(path.join(ROOT, 'tools', 'design-v14', 'levels-v14.js'))(SPICE);
  fs.rmSync(DIR, { recursive: true, force: true });
  fs.mkdirSync(path.join(DIR, 'levels'), { recursive: true });
  const text = { _readme: 'TEST FIXTURE (tests/fixtures/v14-truth.js)', levels: {} };
  const wrong = {};
  Object.keys(IDS).forEach(from => {
    const d = design.MAIN.find(l => l.id === from.replace(/x$/, ''));
    if (!d) throw new Error('tools/design-v14/levels-v14.js has no level ' + from);
    const id = IDS[from], side = Number(id.slice(-1));
    const lv = JSON.parse(JSON.stringify(d));
    delete lv.extras;
    Object.assign(lv, { id: id, tier: home.tier, side: side, parent: HOME, num: home.num + side / 10, unlocks: null, tutorial: [] });
    if (from === 'alu-3x') lv.showRows = A3X_ROWS.map(([a, b]) => a * 16 + b);
    (lv.groups || []).forEach(g => { if (g.name === 'F') g.labels = from === 'alu-6' ? F_LABELS_6 : F_LABELS; });
    wrong[from] = lv.wrong;
    fs.writeFileSync(path.join(DIR, 'levels', id + '.js'),
      '/* TEST FIXTURE: ' + from + ' of tools/design-v14/levels-v14.js as the side level ' + id + ' (tests/fixtures/v14-truth.js) */\n' +
      '(function (root) { const SPICE = root.SPICE = root.SPICE || {}; SPICE._levelDefs.push(SPICE._lv.level(' + JSON.stringify(lv) + ')); })(typeof globalThis !== \'undefined\' ? globalThis : this);\n');
    text.levels[id] = { client: '小伏', brief: '小伏在试新的真值表：' + d.title + '。' };
  });
  const textFile = path.join(DIR, 'text.json');
  fs.writeFileSync(textFile, JSON.stringify(text, null, 2));
  B.build({ extraLevelDirs: [path.join(DIR, 'levels')], extraText: [textFile], out: OUT, quiet: true });
  return OUT;
}

module.exports = { make, IDS, HOME, OUT, F_LABELS, F_LABELS_6 };
if (require.main === module) console.log(make());
