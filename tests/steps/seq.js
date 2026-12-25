// Last-hint steps of the 时序与存储器 tier (v1.5, docs/DESIGN-v15-seq.md §7; CONTRACT §6): the seven main levels
// seq-1 … seq-7, in the format of tests/hints-steps.test.js: each STEPS entry names the step hint 3 leaves and phrasings
// that would hand it over (`give` is checked against every text the player reads, `hintsOnly` against the three hints).
// tests/hints-steps.test.js also proves the hints' claims.
'use strict';

const STEPS = {
  'seq-1': {
    // guided: its tutorial dictates the wiring (CONTRACT §6); the hints serve a player who skipped the bubbles
    step: 'R goes to the NOR whose output is Q, S to the one whose output is QN: a 1 on an input presses the gate’s '
      + 'own output to 0, and R=1 has to press Q down',
    give: [/(?<![A-Z])R(?![A-Z])\s*(要|该|就)?\s*(接|连|给)(到|在|上)?[^。？；]{0,8}(出|输出是|输出)\s*Q(?!N)/,
      /(出|输出是|输出)\s*Q(?!N)(的(那个|那一个|门|或非门)|那个|那一个)[^。？；]{0,8}(接|连|给)(到|在|上)?\s*(开关\s*)?R(?![A-Z])/,
      /(?<![A-Z])S(?![A-Z])\s*(要|该|就)?\s*(接|连|给)(到|在|上)?[^。？；]{0,8}(出|输出是|输出)\s*QN/,
      /(出|输出是|输出)\s*QN(的(那个|那一个|门|或非门)|那个|那一个)[^。？；]{0,8}(接|连|给)(到|在|上)?\s*(开关\s*)?S(?![A-Z])/,
      /S\s*(和|与)\s*R\s*(接反|对调|换过来|交换)/],
    hintsOnly: []
  },
  'seq-2': {
    step: 'R = 非D 且 E: D through a NOT, and a second AND with E',
    give: [/非\s?D(?![A-Za-z0-9])/, /D\s*(取反|反过来|的反)/, /D\s*(先)?(过|经过|接)[^。？]{0,4}(非门|\bNOT\b)/,
      /D\s*(=|是|为)\s*0[^。？]{0,12}\bR\b\s*(要|该|就)?\s*(=|是|为)\s*1/, /\bR\b[^。？]{0,16}D\s*(=|是|为)\s*0/],
    hintsOnly: [/非门|\bNOT\b|取反|反过来/, /两个与门|第二个与门|另一个与门|再用一个与门/]
  },
  'seq-3': {
    step: 'the NOT goes to the master: its E is 非CLK, and the slave’s E is CLK itself',
    give: [/主[^。？]{0,10}(非门|\bNOT\b|非\s?CLK)/, /(非门|\bNOT\b|非\s?CLK)[^。？]{0,10}主/, /从(?!\s*0)[^。？]{0,8}(直接接|接|用)\s*CLK/,
      /CLK\s*(直接)?(接|给)[^。？]{0,4}从/, /主[^。？]{0,8}CLK\s*(=|是|为)\s*0[^。？]{0,6}(开|透明)/, /CLK\s*(=|是|为)\s*0[^。？]{0,8}主[^。？]{0,4}(开|透明)/],
    hintsOnly: [/非\s?CLK/]
  },
  'seq-4': {
    step: 'when LD = 0 each DFF takes its own Q again: Q goes back to the MUX input that LD = 0 picks',
    give: [/\bQ\b[^。？]{0,8}(接回|送回|绕回|回到)/, /(接回|送回|绕回)[^。？]{0,6}(自己|\bQ\b)/, /LD\s*(=|是|为)\s*0[^。？]{0,14}(取|选|挑|接)[^。？]{0,6}(自己|\bQ\b)/,
      /(取|选|挑)[^。？]{0,4}(自己的|原来的)\s*(\bQ\b|数|值|输出)/, /自己的\s*(\bQ\b|输出)/, /MUX[^。？]{0,16}(接|连)\s*Q(?!N)/],
    hintsOnly: [/自己|\bQ\b/]
  },
  'seq-5': {
    step: 'the lowest bit carries exactly when it is 1, so Q0 itself is the carry into the first HA (it goes to the NOT and to the HA)',
    give: [/Q0[^。？]{0,8}(就是|正是|直接|同时)[^。？]{0,10}(进位|\bHA\b)/, /进位[^。？]{0,6}(就是|正是|=|是)\s*Q0/, /Q0\s*(=|是|为)\s*1[^。？]{0,8}进位/,
      /Q0[^。？]{0,6}(接|连|送)[^。？]{0,8}(\bHA\b|Q1)/, /\bHA\b[^。？]{0,16}(接|连|加上?)\s*Q0/, /Q1\s*(和|与|\+|加)\s*Q0/],
    hintsOnly: [/进位(就是|正是)/]
  },
  'seq-6': {
    step: 'word 0 is written when WE=1 and A=0: LD0 = WE 且 非A, so one NOT on A and a second AND',
    give: [/非\s?A(?![A-Za-z0-9])/, /A\s*(取反|反过来|的反)/, /A\s*(先)?(过|经过|接)[^。？]{0,4}(非门|\bNOT\b)/,
      /A\s*(=|是|为)\s*0[^。？]{0,14}(LD|写)/, /(LD|写)[^。？]{0,14}(?<![A-Za-z])A\s*(=|是|为)\s*0/],
    hintsOnly: [/非门|\bNOT\b|取反/]
  },
  'seq-7': {
    step: 'the REG4 has to take a number when LD=1 and when EN=1: its LD is LD 或 EN, one OR of the two switches',
    give: [/LD\s*(=\s*1)?\s*(或者?|\bOR\b|\+)\s*EN/, /EN\s*(=\s*1)?\s*(或者?|\bOR\b|\+)\s*LD/, /(LD\s*(和|、|与)\s*EN|EN\s*(和|、|与)\s*LD)[^。？]{0,10}(或门|\bOR\b|“或”|合起来)/,
      /(或门|\bOR\b)[^。？]{0,10}(\bLD\b|\bEN\b)/, /(\bLD\b|\bEN\b)[^。？]{0,10}(或门|\bOR\b)/,
      /(任一|任何一个|只要有一个|至少一个)[^。？]{0,8}(\bLD\b|\bEN\b)/, /(\bLD\b|\bEN\b)[^。？]{0,8}(任一|任何一个|只要有一个|至少一个)/],
    hintsOnly: [/两种情况|LD\s*=\s*1\s*(或|、)|EN\s*=\s*1\s*(或|、)/]
  }
};

module.exports = { STEPS, EXCEPTIONS: {} };
