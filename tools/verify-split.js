#!/usr/bin/env node
// Check that a split src dir defines exactly the same level data as a monolithic levels.js.
// Usage: node verify-split.js <mono levels.js> <split src dir>
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const [monoFile, splitDir] = process.argv.slice(2);

function loadMono() {
  const ctx = vm.createContext({});
  vm.runInContext(fs.readFileSync(monoFile, 'utf8'), ctx, { filename: 'mono-levels.js' });
  return ctx.SPICE;
}
function splitFiles(dir) {
  return ['levels/_lib.js'].concat(
    fs.readdirSync(path.join(dir, 'levels')).filter(f => /\.js$/.test(f) && f !== '_lib.js').sort().map(f => 'levels/' + f),
    ['story.js', 'levels.js']);
}
function loadSplit() {
  const ctx = vm.createContext({});
  for (const f of splitFiles(splitDir)) vm.runInContext(fs.readFileSync(path.join(splitDir, f), 'utf8'), ctx, { filename: f });
  return ctx.SPICE;
}
function canon(v) {
  if (typeof v === 'function') return 'fn:' + v.toString();
  if (Array.isArray(v)) return v.map(canon);
  if (v && typeof v === 'object') { const o = {}; Object.keys(v).sort().forEach(k => { o[k] = canon(v[k]); }); return o; }
  return v;
}
const A = loadMono();
const B = loadSplit();
let ok = true;
for (const k of ['LEVELS', 'TIERS', 'CHARACTERS', 'STORY']) {
  const a = JSON.stringify(canon(A[k]));
  const b = JSON.stringify(canon(B[k]));
  if (a !== b) {
    ok = false;
    let i = 0; while (i < a.length && a[i] === b[i]) i++;
    console.log(k + ': DIFF near ' + JSON.stringify(a.slice(Math.max(0, i - 80), i + 80)) + '\n   vs ' + JSON.stringify(b.slice(Math.max(0, i - 80), i + 80)));
  } else console.log(k + ': identical');
}
console.log('levels: ' + B.LEVELS.map(l => l.id).join(' '));
process.exit(ok ? 0 : 1);
