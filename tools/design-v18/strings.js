/* SPICE — tools/design-v18/strings.js: the interface strings that tier 8 brings (src/i18n/zh-CN/cpu.js), by their keys. */
'use strict';
const fs = require('fs'), path = require('path'), file = path.join(__dirname, '../../src/i18n/zh-CN/cpu.js');
const table = require(file).I18N_ZH, own = {};
for (const m of fs.readFileSync(file, 'utf8').matchAll(/^\s*'([\w.-]+)':/gm)) own[m[1]] = table[m[1]];
module.exports = own;
