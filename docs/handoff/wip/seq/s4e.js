const J = require('./judge.js')(require('path').join(__dirname, '../../../..')), tick = J.tick;
const mk = (b, x2, c, x4, x5) => [{}, { D: 11, LD: 1 }].concat(tick, { D: b }, { LD: 0 }, tick, { LD: 1 }, { CLK: 1 }, { D: x2 }, { LD: 0 }, { CLK: 0 }, { D: c }, { CLK: 1 }, { LD: 1 }, { CLK: 0 }, tick, { D: x4, LD: 0 }, tick, { D: 11, LD: 1 }, tick, { D: x5, LD: 0 }, tick);
for (const a of [[5, 10, 12, 7, 4], [6, 9, 12, 5, 4], [12, 3, 5, 14, 4], [5, 10, 6, 13, 4]]) {
  const r = J.full('seq-4', mk(...a)), q = J.judge('seq-4', mk(...a));
  console.log(a.join(','), 'steps', r.steps, 'rises', r.rises, 'ref', JSON.stringify(r.ref), 'bad', r.badRule, 'warn', r.warn, 'missed', q.missed, 'kill at', JSON.stringify(q.kill));
  r.wrong.forEach((w) => console.log('   ', w.passed ? 'PASSES' : 'fails', w.at, w.msg, '·', w.why));
}
J.show('seq-4', mk(5, 10, 12, 7, 4));
