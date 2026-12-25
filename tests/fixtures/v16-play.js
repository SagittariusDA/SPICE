// TEST FIXTURE, not part of the game: the built game with the five waveform levels of v1.7 in it (tier 'spice', data of
// tools/design-v16/levels-v16.js), so that the scan bar, the value strip and the sheets can be tried over time before
// those levels exist (tests/e2e-v16-play.js, part "waves").
//   require('./fixtures/v16-play.js').build() → dist/SPICE-v16-play.html
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..', '..');
const OUT = path.join(ROOT, 'dist', 'SPICE-v16-play.html');

function build(opts) {
  const out = (opts && opts.out) || OUT, B = require(path.join(ROOT, 'build.js'));
  const waves = require(path.join(ROOT, 'tools', 'design-v16', 'levels-v16.js'))(B.assemble({ quiet: true })).MAIN.filter((l) => l.tier === 'spi');
  B.build({ quiet: true, out });
  const parts = fs.readFileSync(out, 'utf8').split('<script>\n/* ==== ui.js ==== */');
  if (parts.length !== 2) throw new Error('ui.js was not found in the built page');
  const add = '<script>\nSPICE.TIERS.push({ id: "spice", name: "SPICE", era: "1973", mode: "analog", blurb: "" });\n' +
    'SPICE.LEVELS.push(...' + JSON.stringify(waves).replace(/</g, '\\u003c') + ');\n</script>\n';
  fs.writeFileSync(out, parts[0] + add + '<script>\n/* ==== ui.js ==== */' + parts[1]);
  return out;
}
module.exports = { build, OUT };
if (require.main === module) console.log(build());
