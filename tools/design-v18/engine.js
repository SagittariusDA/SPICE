/* SPICE — tools/design-v18/engine.js: the board of tier 8 for the checks and searches of this folder. Since the tier is in the
 * game this is only a door: src/isa.js, src/bus.js and src/logic.js as they ship, with the builds of the parts (parts.js). */
'use strict';
const path = require('path'), SRC = path.join(__dirname, '../../src');

module.exports = function engine() {
  const SPICE = require(path.join(SRC, 'logic.js'));
  require(path.join(SRC, 'levels.js'));
  return Object.assign({}, SPICE.bus, { SPICE, P: require('./parts.js')(SPICE), I: SPICE.isa, LIB: SPICE.LIB });
};
