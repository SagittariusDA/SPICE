const J = require('./judge.js')(require('path').join(__dirname, '../../../..')), tick = J.tick;
// w0: 2, a, b   w1: 4, c, d, 4   y: on the switches while WE = 0 at the end
const FORMS = {
  // hold 4, back to 2, hold 2, traps, c, b, d, 4, hold
  A: (a, c, d, b, y) => [{}, { DI: 2, WE: 1 }].concat(tick, { A: 1, DI: 4 }, tick, { WE: 0, DI: a }, tick, { A: 0 }, { CLK: 1 }, { WE: 1 }, { CLK: 0 }, { CLK: 1 }, { A: 1 }, { CLK: 0 },
    { DI: c }, tick, { A: 0, DI: b }, tick, { A: 1, DI: d }, tick, { DI: 4 }, tick, { WE: 0, DI: y }, tick),
  // the same, c and d after one another
  B: (a, c, d, b, y) => [{}, { DI: 2, WE: 1 }].concat(tick, { A: 1, DI: 4 }, tick, { WE: 0, DI: a }, tick, { A: 0 }, { CLK: 1 }, { WE: 1 }, { CLK: 0 }, { CLK: 1 }, { A: 1 }, { CLK: 0 },
    { DI: c }, tick, { DI: d }, tick, { A: 0, DI: b }, tick, { A: 1, DI: 4 }, tick, { WE: 0, DI: y }, tick),
};
module.exports = FORMS;
if (require.main === module) for (const f of Object.keys(FORMS)) {
  let best = 99, n = 0; const good = [], t0 = Date.now();
  for (let a = 0; a < 16; a++) for (let c = 0; c < 16; c++) for (let d = 0; d < 16; d++) for (let b = 0; b < 16; b++) {
    if ([a, c, d, b].some((x) => x === 2 || x === 4) || c === a || c === d || b === a || d === b || b === c || a === d) continue;
    const y = [13, 11, 9, 6, 1].find((k) => ![a, b, c, d].includes(k));
    n++;
    const q = J.judge('seq-6', FORMS[f](a, c, d, b, y), best);
    if (q.over) continue;
    if (q.missed.length < best) { best = q.missed.length; good.length = 0; }
    good.push([a, c, d, b, y, q.missed.join(';')]);
  }
  console.log('form', f, n, 'tried', Date.now() - t0, 'ms; best', best, 'count', good.length);
  const by = {}; good.forEach((g) => { by[g[5]] = (by[g[5]] || 0) + 1; }); console.log(by);
  console.log(good.map((g) => g.slice(0, 5).join(',')).slice(0, 150).join('  '));
}
