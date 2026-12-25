// Last-hint steps of the SPICE tier (v1.7, docs/DESIGN-v16-analog.md §11; CONTRACT §6): the five main levels spi-1 …
// spi-5, in the format of tests/hints-steps.test.js: each STEPS entry names the step hint 3 leaves and phrasings that
// would hand it over (`give` is checked against every text the player reads, `hintsOnly` against the three hints).
'use strict';

const STEPS = {
  'spi-1': {
    // guided: its tutorial dictates the wiring (CONTRACT §6); the hints serve a player who skipped the bubbles
    step: 'R × C ≈ 15 µs (10 µs ÷ 0.7), made with a small C',
    give: [/15\s*µs/, /1\.5\s*nF/, /330\s*pF/],
    hintsOnly: []
  },
  'spi-2': {
    step: 'C ≥ 8 mA × 10 µs ÷ 1.2 V = 67 nF: 68 nF',
    give: [/6[78]\s*n/, /\d\s*nF/],
    hintsOnly: []
  },
  'spi-4': {
    step: "R to VDD and C to GND (so the inverter's input starts low)",
    give: [/(电阻|\bR)\s*接\s*VDD/, /(电容|\bC)\s*接\s*(GND|地)/],
    hintsOnly: []
  },
  'spi-3': {
    step: 'five inverters: one trip round takes 250 ns, one period two trips',
    give: [/五只|5\s*只/],
    hintsOnly: []
  },
  'spi-5': {
    step: "the resistor's other end goes to the first inverter's output (CLK is in phase with the input, that one is not)",
    give: [/电阻[^。？]{0,20}第一只[^。？]{0,8}输出/, /第一只[^。？]{0,8}输出[^。？]{0,12}电阻/],
    hintsOnly: []
  }
};

module.exports = { STEPS, EXCEPTIONS: {} };
