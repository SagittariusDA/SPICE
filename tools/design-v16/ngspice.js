/* Design v1.6: run a deck through a real SPICE (ngspice -b), when one is installed; used by check.js only.
 *   available() -> version text or null;  table(deck) -> { ok, names, rows: [{ x, 'v(out)': … }], plot: [[x, v]], meas: {…}, log }
 * rows: what a .PRINT card gives; plot: the numbers beside the line-printer plot a .PLOT card gives.
 * The deck is written to its own new directory under the system's temporary directory and removed afterwards. */
'use strict';
const { spawnSync } = require('child_process');
const fs = require('fs'), os = require('os'), path = require('path');

function available() {
  const r = spawnSync('ngspice', ['--version'], { encoding: 'utf8' });
  return r.status === 0 ? (/ngspice-\S+/.exec(r.stdout) || ['ngspice'])[0] : null;
}
function table(deck) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'deck-')), file = path.join(dir, 'deck.cir');
  try {
    fs.writeFileSync(file, deck);
    const r = spawnSync('ngspice', ['-b', file], { encoding: 'utf8', timeout: 60000, maxBuffer: 1 << 28 });
    const log = r.stdout + r.stderr, names = ['x'], rows = new Map(), meas = {}, plot = [];
    let cols = [], on = false;
    for (const line of r.stdout.split('\n')) {
      if (/^Index\s/.test(line)) { cols = line.trim().split(/\s+/).slice(2); for (const c of cols) if (!names.includes(c)) names.push(c); on = true; continue; }
      if (on && /^\d+\t/.test(line)) {
        const f = line.trim().split(/\s+/).map(Number);
        if (!rows.has(f[0])) rows.set(f[0], { x: f[1] });
        cols.forEach((c, i) => { rows.get(f[0])[c] = f[2 + i]; });
      } else if (/^\s*Legend/.test(line)) on = false;
      const m = /^(\w+)\s+=\s+([-+\d.e]+)/.exec(line); if (m) meas[m[1].toLowerCase()] = Number(m[2]);
      const p = /^\s*(-?\d\.\d+e[-+]\d+)\s+(-?\d\.\d+e[-+]\d+)\s+[.+*=$X]/.exec(line); if (p) plot.push([Number(p[1]), Number(p[2])]);
    }
    return { ok: r.status === 0 && !/error|singular|aborted/i.test(log.replace(/no error/gi, '')), names, rows: [...rows.values()], plot, meas, log };
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
module.exports = { available, table };
