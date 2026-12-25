// Other circuits that solve the CANCER levels (v1.6, docs/DESIGN-v16-analog.md §2), with the stars each must earn:
//   require('./fixtures/v16-can.js')(SPICE) → { 'can-1': [{ name, stars, circuit }], … }
'use strict';

module.exports = function (SPICE) {
  const { comp, circuit } = SPICE._lv;
  const all = {};
  {
    const R = (a, b) => [comp('R1', 'R', 500, 190, a), comp('R2', 'R', 500, 410, b)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
    all['can-1'] = [
      { name: 'three equal resistors in series', stars: 1, circuit: circuit([comp('R1', 'R', 500, 140, 10e3), comp('R2', 'R', 500, 290, 10e3), comp('R3', 'R', 500, 440, 10e3)], ['IN:BAT.P-R1.1', 'R1.2-R2.1', 'R2.2-R3.1', 'R3.2-GND.P', 'R2.2-OUT:OUT.P']) },
      { name: 'the right ratio with small resistors (2k : 1k)', stars: 2, circuit: circuit(R(2e3, 1e3), ref) },
      { name: 'even larger resistors (100k : 50k)', stars: 3, circuit: circuit(R(100e3, 50e3), ref) },
    ];
  }
  {
    const R = (a, b) => [comp('R1', 'R', 500, 190, a), comp('R2', 'R', 500, 410, b)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
    all['can-2'] = [
      { name: 'one step stiffer (470 : 220)', stars: 3, circuit: circuit(R(470, 220), ref) },
      { name: 'stiff by brute force (220 : 100)', stars: 2, circuit: circuit(R(220, 100), ref) },
    ];
  }
  {
    const P = (r) => [comp('R1', 'R', 380, 200, r), comp('D1', 'DZ', 600, 410)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.K', 'D1.A-GND.P'];
    all['can-4'] = [
      { name: 'a smaller resistor (100): holds, burns more', stars: 2, circuit: circuit(P(100), ref) },
    ];
  }
  {
    const P = (r) => [comp('R1', 'R', 360, 180, r), comp('D1', 'DZ', 360, 420), comp('Q1', 'NPN', 640, 300)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P'];
    all['can-5'] = [
      { name: 'a divider instead of the zener holds the base (680 : 1k)', stars: 2, circuit: circuit([comp('R1', 'R', 360, 180, 680), comp('R2', 'R', 360, 420, 1e3), comp('Q1', 'NPN', 640, 300)], ['IN:BAT.P-R1.1', 'R1.2-R2.1', 'R2.2-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P']) },
      { name: 'a small resistor at the zener (470): holds, burns more', stars: 2, circuit: circuit(P(470), ref) },
    ];
  }
  {
    const P = (p, n) => [comp('M1', 'PMOS', 520, 190, p), comp('M2', 'NMOS', 520, 410, n)];
    const ref = ['M1.S-VDD.P', 'M1.G-IN:IN.P', 'M1.D-OUT:OUT.P', 'M2.D-OUT:OUT.P', 'M2.G-IN:IN.P', 'M2.S-GND.P'];
    all['can-6'] = [
      { name: 'the same ratio, four times as wide (100 : 40)', stars: 2, circuit: circuit(P(100e-6, 40e-6), ref) },
      { name: 'the same ratio, one step wider (40 : 16)', stars: 3, circuit: circuit(P(40e-6, 16e-6), ref) },
    ];
  }
  return all;
};
