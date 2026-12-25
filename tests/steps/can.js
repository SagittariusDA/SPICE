// Last-hint steps of the CANCER tier (v1.6, docs/DESIGN-v16-analog.md §11; CONTRACT §6): the six main levels can-1 …
// can-6, in the format of tests/hints-steps.test.js: each STEPS entry names the step hint 3 leaves and phrasings that
// would hand it over (`give` is checked against every text the player reads, `hintsOnly` against the three hints).
'use strict';

const STEPS = {
  'can-1': {
    // guided: its tutorial dictates the wiring (CONTRACT §6); the hints serve a player who skipped the bubbles
    step: 'the resistor to BAT is twice the one to GND (and both large: ★★★)',
    give: [/两倍|2\s*倍|2\s*[:：比]\s*1|20\s*k/],
    hintsOnly: []
  },
  'can-2': {
    step: 'the largest pair that still holds the band: 680 Ω and 330 Ω (470 and 220 also earn ★★★)',
    give: [/680/, /470/, /(330|220)\s*Ω/],
    hintsOnly: []
  },
  'can-3': {
    step: 'the battery needs its own diode to OUT',
    give: [/电池[^。？]{0,12}二极管/, /两只二极管|另一只二极管|再(放|来|加)一只/],
    hintsOnly: []
  },
  'can-4': {
    step: 'R ≤ 0.9 V ÷ 5 mA: the largest step below 176 Ω is 150 Ω',
    give: [/1[578]0\s*Ω/, /176/],
    hintsOnly: []
  },
  'can-5': {
    step: 'the base goes to the 5.1 V point between resistor and zener (then a large resistor)',
    give: [/(B|基极)[^。？]{0,4}接[^。？]{0,10}(稳压管|5\.1|点)/, /(点|稳压管)[^。？]{0,8}接[^。？]{0,6}(B|基极)/],
    hintsOnly: []
  },
  'can-6': {
    step: 'the PMOS 2.5 times as wide as the NMOS (and both narrow: ★★★)',
    give: [/2\.5\s*倍|两倍半|二点五倍/, /25[^。？]{0,14}10\s*µm/, /10\s*µm[^。？]{0,14}25\s*µm/],
    hintsOnly: []
  }
};

module.exports = { STEPS, EXCEPTIONS: {} };
