const J = require('./judge.js')(require('path').join(__dirname, '../../../..')), tick = J.tick;
const mk5 = (a, b, c) => [{}, { D: 13, LD: 1 }].concat(tick, { LD: 0 }, tick, tick, tick, { LD: 1, D: a }, tick, { LD: 0 }, tick, tick, { LD: 1, D: b }, tick, { LD: 0 }, tick, { LD: 1, D: c }, tick, { LD: 0 }, tick, { CLK: 1 });
for (const a of [[6, 3, 14], [3, 6, 14], [6, 11, 14], [10, 3, 14], [6, 3, 13]]) {
  const r = J.full('seq-5', mk5(...a)), q = J.judge('seq-5', mk5(...a));
  console.log(a.join(','), 'steps', r.steps, 'rises', r.rises, 'ref', JSON.stringify(r.ref), 'bad', r.badRule, 'warn', r.warn, 'same broken', r.sameBroken, 'missed', q.missed, 'kill at', JSON.stringify(q.kill));
  r.wrong.forEach((w) => console.log('   ', w.passed ? 'PASSES' : 'fails', w.at, w.msg, '·', w.why));
}
J.show('seq-5', mk5(6, 3, 14));
const good = [];
for (let a = 0; a < 16; a++) for (let b = 0; b < 16; b++) { const q = J.judge('seq-5', mk5(a, b, 14), 0); if (!q.over && !q.missed.length) good.push(a + '/' + b); }
console.log('good a/b with 14 at the end:', good.length, good.join(' '));
