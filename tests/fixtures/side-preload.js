// Run the unit tests with the fixture side levels in place (to see that no test assumes 16 levels):
//   NODE_OPTIONS="--require ./tests/fixtures/side-preload.js" node --test tests/
// It sets what src/levels.js and src/story.js read under Node: the extra level folder and the built-in text with
// the fixtures' text merged in. Tests that read text/story.zh-CN.json from the disk themselves and compare it with
// the game's text will differ by the fixture entries; everything else must pass.
'use strict';
const path = require('path');
const SPICE = globalThis.SPICE = globalThis.SPICE || {};
const DIR = path.join(__dirname, 'side-levels');
SPICE._extraLevelDirs = [DIR];
SPICE._extraStepDirs = [path.join(DIR, 'steps')];
SPICE.STORY_TEXT = require(path.join(__dirname, '..', '..', 'src', 'textpack.js')).TextPack.loadBuiltin({ extra: [path.join(DIR, 'side-fixture.json')] });
