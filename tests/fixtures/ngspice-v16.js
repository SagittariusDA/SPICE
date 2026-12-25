// v1.6: circuits whose numbers a real SPICE has computed. tests/engine-v16.test.js compares the engine with the record in
// ngspice-v16.json (docs/DESIGN-v16-analog.md §8.2); it needs no SPICE for that. Every deck is the one the netlist panel
// shows, only .PLOT is read as .PRINT (figures instead of a drawing) and the title and the comments are left out.
//   node tests/fixtures/ngspice-v16.js        records the numbers again (needs ngspice): after a change of a model, of a
//                                             level's cards or of the circuits below; look at the diff before you commit it
//   require('./fixtures/ngspice-v16.js')      { CASES, cards(SPICE, level, circuit) }
// A record: { level, name, deck: [cards], rows: [[x, volts of the output], …] at the lines of the level's sheet }; for a
// circuit that runs by itself the period (its .MEAS card) instead of the rows: its edges are too steep to compare volts.
'use strict';
const fs = require('fs'), path = require('path');
const FILE = path.join(__dirname, 'ngspice-v16.json');

// [level, what it is, body of the netlist (null: the level's reference), what it is here for]
const CASES = [
  ['can-1', 'reference', null, 'two resistors'],
  ['can-2', 'reference', null, 'a swept current source as the load'],
  ['can-3', 'reference', null, 'diodes that take over from each other'],
  ['can-3', 'the battery holds the grid down', 'D1 GRID OUT D\nD2 OUT N1 D\nR1 N1 BAT 330', 'a diode that blocks, then takes most of the current'],
  ['can-4', 'reference', null, 'a zener at its breakdown'],
  ['can-4', 'the zener turned round', 'D1 OUT 0 DZ\nR1 BAT OUT 150', 'a zener as a plain diode'],
  ['can-4', 'the zener in series', 'D1 OUT BAT DZ', 'a zener that drops 5.1 V'],
  ['can-5', 'reference', null, 'zener and emitter follower'],
  ['can-5', 'C and E swapped', 'D1 0 N1 DZ\nQ1 OUT N1 BAT NPN\nR1 BAT N1 4.7k', 'a transistor that runs backwards'],
  ['can-5', 'one transistor drives another', 'D1 0 N1 DZ\nQ1 BAT N1 N2 NPN\nQ2 BAT N2 OUT NPN\nR1 BAT N1 47k', 'two junctions in a row'],
  ['can-6', 'reference', null, 'an inverter through all the regions of its transistors'],
  ['can-6', 'a resistor instead of the PMOS', 'M1 OUT IN 0 0 NMOS W=10u L=10u\nR1 vdd OUT 47k', 'NMOS: off, saturated, linear'],
  ['can-6', 'an NPN as a switch', 'Q1 OUT N1 0 NPN\nR1 IN N1 10k\nR2 vdd OUT 1k', 'a transistor driven far into saturation'],
  ['can-6', 'a latch that the input pushes over', 'M1 N2 N1 vdd vdd PMOS W=25u L=10u\nM2 N2 N1 0 0 NMOS W=10u L=10u\nM3 OUT N2 vdd vdd PMOS W=25u L=10u\nM4 OUT N2 0 0 NMOS W=10u L=10u\nR1 IN N1 100k\nR2 OUT N1 220k', 'two stable states: a line of a sweep starts from the one before'],
  ['spi-1', 'reference', null, 'R and C after a step'],
  ['spi-1', 'R and C swapped', 'C1 IN OUT 1.5n\nR1 OUT 0 10k', 'a jump that a capacitor lets through'],
  ['spi-2', 'reference', null, 'a rectifier from power-on'],
  ['spi-2', 'the diode turned round', 'C1 OUT 0 68n\nD1 OUT AC D', 'the same with negative voltages'],
  ['spi-2', 'rectifier, zener and follower', 'C1 N1 0 100n\nC2 N2 0 1n\nD1 AC N1 D\nD2 0 N2 DZ\nQ1 N1 N2 OUT NPN\nR1 N1 N2 680', 'diode, zener and NPN in time'],
  ['spi-4', 'reference', null, 'a slow edge into an inverter'],
  ['spi-4', 'an NMOS instead of the inverter', 'C1 N1 0 2.2n\nM1 RST N1 0 0 NMOS W=40u L=10u\nR1 vdd N1 100k\nR2 vdd RST 47k', 'an NMOS in time'],
  ['spi-3', 'reference', null, 'five inverters: the period'],
  ['spi-3', 'three inverters', 'X1 OUT N1 INV\nX2 N1 N2 INV\nX3 N2 OUT INV', 'three inverters: the period'],
  ['spi-5', 'reference', null, 'the clock: the period'],
  ['spi-5', 'R × C one step smaller', 'C1 N1 CLK 100p\nR1 N1 N2 33k\nX1 N1 N2 INV\nX2 N2 CLK INV', 'the clock: the period'],
];

/** The cards of a deck, as SPICE gets them: no title, no comments, .PRINT for .PLOT, no empty lines. */
function cards(SPICE, level, circuit) {
  const d = SPICE.analog.deck(level, circuit);
  return [d.header, d.body, d.footer].join('\n').split('\n').slice(1).map((s) => s.replace(/ ;.*$/, '').replace(/^\.PLOT /, '.PRINT ')).filter(Boolean);
}
module.exports = { CASES, cards };

if (require.main === module) {
  require('../../src/logic.js'); require('../../src/levels.js');
  const SPICE = globalThis.SPICE, NG = require('../../tools/design-v16/ngspice.js'), version = NG.available();
  if (!version) { console.error('ngspice is not installed: nothing recorded'); process.exit(1); }
  const LEVELS = SPICE.LEVELS.concat(require('../../tools/design-v16/levels-v16.js')(SPICE).MAIN.filter((l) => l.tier === 'spi'));
  const out = CASES.map(([id, name, body]) => {
    const lv = LEVELS.find((l) => l.id === id), any = Object.assign({}, lv, { palette: null, values: {} });
    const p = body == null ? { circuit: lv.solution, errors: [] } : SPICE.analog.parse(any, body, null);
    if (p.errors.length) throw new Error(id + ' ' + name + ': ' + JSON.stringify(p.errors));
    const deck = cards(SPICE, lv, p.circuit), t = NG.table('* ' + name + '\n' + deck.join('\n') + '\n'), col = 'v(' + lv.outputs[0].toLowerCase() + ')';
    if (!t.ok || t.rows.length < 10) throw new Error(id + ' ' + name + ': ngspice says\n' + t.log);
    // ngspice prints the steps it took: the value at a line of the sheet lies between two of them (a sweep has the lines themselves)
    const at = (x) => { let k = t.rows.findIndex((r) => r.x >= x * (1 - 1e-6)); if (k < 0) k = t.rows.length - 1; const b = t.rows[k], a = t.rows[Math.max(0, k - 1)]; return b.x === a.x ? b[col] : a[col] + (b[col] - a[col]) * (x - a.x) / (b.x - a.x); };
    const rec = { level: id, name, deck };
    if (lv.tests.some((q) => q.measure)) rec.period = t.meas.period;
    else rec.rows = SPICE.analog.lines(lv).filter((x) => x > 0 || lv.analysis.type === 'dc').map((x) => [Number(x.toPrecision(9)), Number(at(x).toPrecision(6))]);
    console.log(id + ' ' + name + ': ' + (rec.period ? 'period ' + rec.period : rec.rows.length + ' rows'));
    return rec;
  });
  // one line for the numbers of a deck, one for each card: a diff shows what changed
  const line = (r) => ['  {', '    "level": ' + JSON.stringify(r.level) + ',', '    "name": ' + JSON.stringify(r.name) + ',', '    "deck": [\n' + r.deck.map((s) => '      ' + JSON.stringify(s)).join(',\n') + '\n    ],']
    .concat(r.period ? '    "period": ' + r.period : '    "rows": ' + JSON.stringify(r.rows), '  }').join('\n');
  fs.writeFileSync(FILE, '{\n"spice": ' + JSON.stringify(version) + ',\n"decks": [\n' + out.map(line).join(',\n') + '\n]\n}\n');
  console.log(out.length + ' decks by ' + version + ' written to ' + FILE);
}
