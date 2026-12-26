// Last-hint steps of the side levels under add-1 through add-3 (CONTRACT §13, §6), in the format of
// tests/hints-steps.test.js: each STEPS entry names the step hint 3 leaves and phrasings that would hand it over
// (`give` is checked against every text the player reads, `hintsOnly` against the three hints). The two "meet the
// part" levels are exceptions: one part, nothing left to choose. tests/side-add.test.js proves the hint claims.
'use strict';

const STEPS = {
  'add-3s1': {
    step: '决定传到高位的是哪个信号，再选出够用的两列加法器',
    give: [/(两|2 ?)(只|个|块|片)?\s*(HA|半加器)/, /(第一个|低位|个位).{0,5}(的 C|进位).{0,6}(接到|接进|送到).{0,4}(HA|半加器)/, /A1\s*(和|与|、)\s*(C|进位)/]
  },
  'add-3s2': {
    step: '识别等权的进位，并单独合计它们',
    give: [/(两个|两次|两路|两份)进位.{0,5}(相加|加起来|接到|送进)/, /COUT\s*(和|与|、)\s*C\b/, /一(块|只|个) FA.{0,6}两(块|只|个) HA/]
  },
  'add-1s2': {
    step: 'BO is S 且 B: of the two rows where the HA’s S is 1 (0 − 1 and 1 − 0), only 0 − 1 has B=1, so S and '
      + 'switch B go into the AND (S and A pick 1 − 0; an OR lights 1 − 1 too)',
    give: [/S\s*(和|与|跟|且|、)\s*(开关\s*)?B(?![0-9A-Za-z])/, /(开关\s*)?B\s*(和|与|跟|且|、)\s*S(?![0-9A-Za-z])/,
      /与\s*\(\s*(S\s*,\s*B|B\s*,\s*S)\s*\)/, /(开关\s*)?B[^。？]{0,6}(送进|接进|接到|连到|接上)[^。？]{0,6}(与门|\bAND\b)/,
      /(与门|\bAND\b)[^。？]{0,10}(开关\s*)?B(?![0-9A-Za-z=])/, /(用|拿|靠)\s*(开关\s*)?B[^。？]{0,8}(挑|分开|区分|选)/,
      /BO\s*=\s*S\b/, /(一个|另一个)(输入)?接\s*(开关\s*)?B(?![0-9A-Za-z=])/],
    hintsOnly: [/\bAND\b|与门|“与”|且/, /开关\s*B/]
  },
  'add-2s2': {
    step: 'Q is the count 11: the FA’s S and COUT are both 1 only at 3 votes, so the two outputs go into the AND',
    give: [/S\s*(和|与|跟|且|、)\s*COUT/, /COUT\s*(和|与|跟|且|、)\s*S(?![0-9A-Za-z])/, /与\s*\(\s*(S\s*,\s*COUT|COUT\s*,\s*S)\s*\)/,
      /(两个|2 个|两)\s*输出[^。？]{0,10}(与门|\bAND\b|都是\s*1|都为\s*1|都亮)/, /(与门|\bAND\b)[^。？]{0,10}(两个|2 个)输出/,
      /(两位|两个数字|每一位)[^。？]{0,4}都(是|为)\s*1/, /(本位|S)[^。？]{0,8}(进位|COUT)[^。？]{0,6}都(是|为)\s*1/,
      /Q\s*=\s*S\b/],
    hintsOnly: [/\bAND\b|与门|“与”|且/]
  }
};

const EXCEPTIONS = {
  'add-1s1': 'meet the HA: one part, the switches on its two inputs; which output is the high digit is the 10 of add-1 '
    + '(its goal and 小伏’s line after it: S=0，C=1，就是“10”), so nothing is left to choose',
  'add-2s1': 'meet the FA: one part, three switches on its three inputs (they add alike); which output is the high digit '
    + 'is the 11 of add-2 (小伏’s line after it: S=1，COUT=1), so nothing is left to choose'
};

module.exports = { STEPS, EXCEPTIONS };
