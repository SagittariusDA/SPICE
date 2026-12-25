// Other circuits that solve the SPICE levels (v1.7, docs/DESIGN-v16-analog.md §3), with the stars each must earn:
//   require('./fixtures/v17-spi.js')(SPICE) → { 'spi-1': [{ name, stars, circuit }], … }
'use strict';

module.exports = function (SPICE) {
  const { comp, circuit } = SPICE._lv;
  const all = {};
  {
    const P = (r, c) => [comp('R1', 'R', 400, 200, r), comp('C1', 'C', 620, 410, c)];
    const ref = ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P'];
    all['spi-1'] = [
      { name: 'the same R × C with a big capacitor (10k, 1.5n)', stars: 2, circuit: circuit(P(10e3, 1.5e-9), ref) },
      { name: 'the smallest capacitor that fits (100k, 150p)', stars: 3, circuit: circuit(P(100e3, 150e-12), ref) },
    ];
  }
  {
    const P = (c) => [comp('D1', 'D', 400, 300), comp('C1', 'C', 620, 420, c)];
    const ref = ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P', 'D1.K-C1.1', 'C1.2-GND.P'];
    all['spi-2'] = [
      { name: 'a much bigger capacitor (1 µF): flat, but costly to fill', stars: 2, circuit: circuit(P(1e-6), ref) },
      { name: '100 nF', stars: 3, circuit: circuit(P(100e-9), ref) },
    ];
  }
  {
    const P = (r, c) => [comp('R1', 'R', 300, 180, r), comp('C1', 'C', 300, 420, c), comp('X1', 'INV', 600, 300)];
    const ref = ['R1.1-VDD.P', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-OUT:RST.P'];
    all['spi-4'] = [
      { name: 'R and C swapped, with two inverters', stars: 2, circuit: circuit([comp('C1', 'C', 260, 180, 2.2e-9), comp('R1', 'R', 260, 420, 100e3), comp('X1', 'INV', 460, 300), comp('X2', 'INV', 680, 300)], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:RST.P']) },
      { name: 'a big capacitor (10k, 22n)', stars: 2, circuit: circuit(P(10e3, 22e-9), ref) },
      { name: 'no resistor: an inverter with its input on GND charges the capacitor (68n; found by the search)', stars: 2, circuit: circuit([comp('X1', 'INV', 300, 220), comp('C1', 'C', 460, 400, 68e-9), comp('X2', 'INV', 640, 300)], ['X1.A-GND.P', 'X1.Y-C1.1', 'C1.2-GND.P', 'X1.Y-X2.A', 'X2.Y-OUT:RST.P']) },
    ];
  }
  {
    const P = (r, c) => [comp('X1', 'INV', 340, 220), comp('X2', 'INV', 640, 220), comp('R1', 'R', 300, 430, r), comp('C1', 'C', 560, 430, c)];
    const ref = ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-X2.Y'];
    all['spi-5'] = [
      { name: 'the same R × C with a smaller resistor (10k, 470p)', stars: 2, circuit: circuit(P(10e3, 470e-12), ref) },
      { name: 'the same R × C with a larger resistor (100k, 47p)', stars: 3, circuit: circuit(P(100e3, 47e-12), ref) },
      { name: 'no resistor: a third inverter tied to itself pulls the input back (470p; found by the search)', stars: 2, circuit: circuit([comp('X1', 'INV', 300, 220), comp('X2', 'INV', 620, 220), comp('X3', 'INV', 300, 430), comp('C1', 'C', 560, 430, 470e-12)], ['X1.Y-OUT:CLK.P', 'X1.Y-X2.A', 'X2.Y-C1.1', 'C1.2-X1.A', 'X3.A-X1.A', 'X3.Y-X1.A']) },
    ];
  }
  return all;
};
