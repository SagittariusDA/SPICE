// Entry point so that `node --test tests/` (CONTRACT §9) works on Node 22+.
// Node 22 no longer expands a directory argument; it resolves `tests/` as a module path
// (this file) and runs it. We load every *.test.js suite in this folder from here.
// `node --test` (no args) and `node --test tests/*.test.js` keep working and do not pick this file up.
'use strict';
const fs = require('fs');
const path = require('path');

fs.readdirSync(__dirname)
  .filter(f => /\.test\.c?js$/.test(f))
  .sort()
  .forEach(f => require(path.join(__dirname, f)));
