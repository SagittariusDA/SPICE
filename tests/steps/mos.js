// Hint steps of the mos side levels (CONTRACT §13, v1.2), in the format of tests/hints-steps.test.js: for each level
// the one real step its last hint leaves, and phrasings that would hand it over. `give` is checked against the hints and
// everything else the player reads for the level; `hintsOnly` (broad words) against the three hints only.
// tests/side-mos.test.js proves the hints' claims in the simulator and runs these patterns; tests/hints-steps.test.js
// reads every tests/steps/*.js once the v1.2 runtime is merged.
'use strict';

const STEPS = {
  'mos-1s1': {
    step: '找出怎样复用一个信号，让第二盏灯也有输入',
    give: [/A\s*(分别|同时)?(连|接|拉线到)(到|上)?\s*L[12]/, /L[12]\s*(连|接)(到|上)?\s*(A|L[12])/, /从\s*A\s*(拉|引|接)出?两(根|条)线/]
  },
  'mos-1s2': {
    step: '让两路信号各自成网，把后门的两盏灯归入同一个节点',
    give: [/[AB]\s*(直接|分别)?[接连](到|上)?\s*L[123]/, /L[123]\s*[接连](到|上)?\s*([AB]|L[123])/, /L[13]\s*(和|与|、)\s*L[13]\s*(短接|并在一起|接在一起)/]
  },
  'mos-2s1': {
    step: 'one NMOS does it: its D goes on the node of both lamps (wired to Y and to Z, or Y joined to Z)',
    give: [/D[^。？]{0,8}(连|接)(到|上|在)?\s*(Y\s*(和|与|、|跟)\s*Z|Z\s*(和|与|、|跟)\s*Y|两盏灯)/,
      /(Y\s*(和|与|、|跟)\s*Z|两盏灯)[^。？]{0,6}(都|一起|同时)?\s*(连|接)(到|在|上)\s*(漏极\s*)?D(?![0-9A-Za-z])/,
      /(Y\s*(和|与|跟)\s*Z|Z\s*(和|与|跟)\s*Y)\s*(连|接)(在一起|起来|上)/, /(灯\s*)?Y\s*(连|接)(到|上)?\s*(灯\s*)?Z(?![0-9A-Za-z])/,
      /(灯\s*)?Z\s*(连|接)(到|上)?\s*(灯\s*)?Y(?![0-9A-Za-z])/, /(Y|Z|两盏灯)[^。？]{0,8}(都|也)?在\s*D\s*(所在)?的?(那个|那一个)?节点/,
      /D\s*(同时|分别|一起)\s*(连|接)/],
    hintsOnly: [/好几根导线|多根导线|两根导线|连出[^。？]{0,4}导线/]
  },
  'mos-2s2': {
    step: 'the NMOS’s S goes to switch B, not GND: with G on A and D on Y, Y follows B when A=1',
    give: [/(源极|\bS\b)\s*(就|要|得|该|改)?\s*(接|连)(到|在|上)?\s*(开关\s*)?B(?![0-9A-Za-z=])/, /(源极|\bS\b)\s*=\s*B(?![0-9A-Za-z])/,
      /B\s*(当|作|充当)[^。？]{0,4}(GND|地)/, /(GND|地)\s*换成\s*(开关\s*)?B/, /开关\s*B\s*(也能|可以|能)\s*(当|作)/,
      /(接|连)\s*(开关\s*)?B[^。？]{0,6}(代替|换掉|顶替)[^。？]{0,4}(GND|地)/]
  },
  'mos-3s1': {
    step: 'one PMOS does it: its D goes on the node of both lamps (wired to Y and to Z, or Y joined to Z)',
    give: [/D[^。？]{0,8}(连|接)(到|上|在)?\s*(Y\s*(和|与|、|跟)\s*Z|Z\s*(和|与|、|跟)\s*Y|两盏灯)/,
      /(Y\s*(和|与|、|跟)\s*Z|两盏灯)[^。？]{0,6}(都|一起|同时)?\s*(连|接)(到|在|上)\s*(漏极\s*)?D(?![0-9A-Za-z])/,
      /(Y\s*(和|与|跟)\s*Z|Z\s*(和|与|跟)\s*Y)\s*(连|接)(在一起|起来|上)/, /(灯\s*)?Y\s*(连|接)(到|上)?\s*(灯\s*)?Z(?![0-9A-Za-z])/,
      /(灯\s*)?Z\s*(连|接)(到|上)?\s*(灯\s*)?Y(?![0-9A-Za-z])/, /(Y|Z|两盏灯)[^。？]{0,8}(都|也)?在\s*D\s*(所在)?的?(那个|那一个)?节点/,
      /D\s*(同时|分别|一起)\s*(连|接)/],
    hintsOnly: [/好几根导线|多根导线|两根导线|连出[^。？]{0,4}导线/]
  },
  'mos-3s2': {
    step: 'Y’s resistor goes to VDD (Y must be 1 while its NMOS is off), Z’s to GND (Z must be 0 while its PMOS is off)',
    give: [/(Y|灯 Y)\s*的?\s*电阻[^。？]{0,6}(接|连)(到|上)?\s*VDD/, /(Z|灯 Z)\s*的?\s*电阻[^。？]{0,6}(接|连)(到|上)?\s*(GND|地)/,
      /(Y|灯 Y)[^。？]{0,6}上拉/, /(Z|灯 Z)[^。？]{0,6}下拉/, /上拉[^。？]{0,6}(Y|灯 Y)(?![0-9A-Za-z])/, /下拉[^。？]{0,6}(Z|灯 Z)(?![0-9A-Za-z])/,
      /VDD[^。？]{0,8}(Y|灯 Y)\s*(那|这)?(盏|只)/, /(GND|地)[^。？]{0,8}(Z|灯 Z)\s*(那|这)?(盏|只)/,
      /(Y|灯 Y)\s*(默认|平时)\s*(就)?(是|为|得是)\s*1/, /(Z|灯 Z)\s*(默认|平时)\s*(就)?(是|为|得是)\s*0/,
      /(A=0|B=1)\s*时[^。？]{0,4}(Y|Z)\s*(该|要|得)?\s*(是|为)\s*[01]/]
  },
  'mos-3s3': {
    step: 'the PMOS’s S goes to switch A, not VDD: with G on B and D on Y, Y follows A when B=0',
    give: [/(源极|\bS\b)\s*(就|要|得|该|改)?\s*(接|连)(到|在|上)?\s*(开关\s*)?A(?![0-9A-Za-z=])/, /(源极|\bS\b)\s*=\s*A(?![0-9A-Za-z])/,
      /A\s*(当|作|充当)[^。？]{0,4}(VDD|电源)/, /(VDD|电源)\s*换成\s*(开关\s*)?A/, /开关\s*A\s*(也能|可以|能)\s*(当|作)/,
      /(接|连)\s*(开关\s*)?A[^。？]{0,6}(代替|换掉|顶替)[^。？]{0,4}(VDD|电源)/]
  },
  'mos-4s1': {
    step: 'the resistor gives way to an NMOS between Y and GND with its gate on B (on in the rows B=1, off at A=1, B=0)',
    give: [/(NMOS|N 管)[^。？]{0,10}(栅极|\bG\b)[^。？]{0,4}(接|连)(到|在|上)?\s*B(?![0-9A-Za-z=])/,
      /(栅极|\bG\b)[^。？，；：、]{0,6}(都|也)\s*(接|连)(到|在|上)?\s*B(?![0-9A-Za-z=])/, /两个栅极[^。？]{0,6}B(?![0-9A-Za-z=])/,
      /(换成|换上|用)\s*(一只)?\s*(NMOS|N 管)/, /(NMOS|N 管)[^。？]{0,6}(代替|换掉|顶替)[^。？]{0,4}电阻/, /电阻[^。？]{0,6}换成[^。？]{0,4}(NMOS|N 管)/,
      /B=1\s*(的两行|时)[^。？]{0,6}(导通)/]
  },
  'mos-4s2': {
    step: 'B gets its own NMOS with its own path from Y to GND, beside A’s (not hung under it): whichever conducts '
      + 'pulls Y to 0, so its D goes on Y and its S on GND',
    give: [/(两只|每只|各)[^。？]{0,8}(D|漏极)[^。？]{0,6}(接|连)[^。？]{0,4}Y(?![0-9A-Za-z])/, /(D|漏极)\s*(都|一起|同时)\s*(接|连)/,
      /(都|各自|分别)\s*(接|连)?在\s*Y\s*(和|与|跟)\s*(GND|地)\s*之间/, /并联|并肩|并排|并列/,
      /(和|跟|像)\s*A\s*那只[^。？]{0,6}(一样|照样|同样)/, /(D|漏极)\s*(接|连)(到|上)?\s*Y[^。？]{0,4}(S|源极)\s*(接|连)(到|上)?\s*(GND|地)/,
      /(S|源极)\s*(接|连)(到|上)?\s*(GND|地)[^。？]{0,4}(D|漏极)\s*(接|连)(到|上)?\s*Y(?![0-9A-Za-z])/],
    hintsOnly: [/一样接|照样接|同样接|也接\s*Y/]
  },
  'mos-5s2': {
    step: 'the password signal is 与非(A, B), the output of a first NAND, wired into Y’s NAND next to C',
    give: [/与非\s*\(\s*[AB]\s*,\s*[AB]\s*\)/, /(\bNAND\b|与非门?)[^。？]{0,10}(A、B|A 和 B|A\s*与\s*B)[^。？]{0,10}(就是|正好|正是|恰好)[^。？]{0,4}暗号不全/,
      /暗号不全[^。？]{0,6}(就是|正是|正好是|=)[^。？]{0,6}(与非|\bNAND\b)/,
      /(一块|第一块)[^。？]{0,12}输出[^。？]{0,8}(接|连|送)(到|进|给)?[^。？]{0,6}(另一块|第二块|Y 那块)/,
      /(A、B|A 和 B)\s*(先)?\s*(接|连|送)(进|到|上)?\s*(一块|第一块|另一块)/],
    hintsOnly: [/与非\s*\(/, /输出[^。？]{0,6}(接|连|送)(到|进)[^。？]{0,4}(另一块|第二块)/]
  }
};

const EXCEPTIONS = {
  'mos-5s1': 'nothing to choose: one NAND chip, switches A and B into its two inputs (either way round), its output to Y; '
    + 'the goal is the chip’s own function and the guided tutorial asks for every wire, so the hints are a how-to'
};

module.exports = { STEPS, EXCEPTIONS };
