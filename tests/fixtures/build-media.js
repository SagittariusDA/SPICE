// Minimal media inputs for the isolated build.js CLI tests (exclude source WAVs and HD masters).
const fs = require('node:fs');
const path = require('node:path');
module.exports = function copyMedia(root, dir) {
  const files = ['cinematics/cuts.js',
    ...require('../../cinematics/cuts.js').map(c => 'cinematics/ingame/' + c.id + '.mp4'),
    ...Object.values(require('../../src/score.js').tracks).map(t => 'music/Masters/' + t.file + '.mp3')];
  for (const name of files) {
    fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
    fs.copyFileSync(path.join(root, name), path.join(dir, name));
  }
};
