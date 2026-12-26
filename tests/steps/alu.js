// Last-hint steps of the 运算器 tier (v1.4, docs/DESIGN-v14-alu.md §5, §7; CONTRACT §6, §13): the seven main levels
// alu-1 … alu-7 and the side levels under alu-1, alu-2, alu-3, alu-4, alu-6 and alu-7, in the format of
// tests/hints-steps.test.js: each STEPS entry names the step hint 3 leaves and phrasings that would hand it over
// (`give` is checked against every text the player reads, `hintsOnly` against the three hints). The five "meet the
// chip" s1 levels are exceptions: one chip, nothing left to choose. tests/hints-steps.test.js proves the main levels'
// hint claims, tests/side-alu.test.js the side levels'.
'use strict';

const STEPS = {
  'alu-5s1': {
    step: '把整包和赠品对应到不同的列，找出需要受活动开关控制的列',
    give: [/A[01]\s*(直接)?(接|连)(到|上)?\s*P[23]/, /A[01]\s*(和|与|、)\s*E\s*(接|进|送)/, /P[01]\s*=\s*A[01]\s*(与|且|AND)/]
  },
  'alu-5s2': {
    step: '把空箱重量对准乘积相应的列，含重叠部分和进位',
    give: [/A0\s*(和|与|、)\s*P1.{0,6}(相加|HA|半加器)/, /A1\s*(和|与|、)\s*P2.{0,6}(相加|FA|全加器)/, /HA\s*[、,]\s*FA\s*[、,]\s*HA/]
  },
  // ------------------------------------------------------------------ main levels
  'alu-1': {
    // guided: its tutorial dictates the chain (CONTRACT §6); the hints serve a player who skipped the bubbles
    step: 'the carry chain: each FA’s COUT goes into the next FA’s CIN, and the top COUT to lamp COUT '
      + '(four FAs that each take a switch on CIN add column by column but drop every carry)',
    give: [/COUT[^。？]{0,10}(接|连|送)[^。？]{0,10}CIN/, /CIN[^。？]{0,10}(接|连)[^。？]{0,10}COUT/,
      /进位[^。？]{0,8}(接|连|送)到?[^。？]{0,8}(下一个|高一位|上一位|高位)[^。？]{0,6}CIN/],
    // add-3's fact (the pass card before alu-1) names the ripple-carry adder: 把全加器一级级串起来, the idea, not
    // which pin goes where; the hints do not use those words either
    hintsOnly: [/\bCOUT\b/, /串起来|一个接一个|首尾相接|一级级/]
  },
  'alu-2': {
    step: 'the +1 of the two’s complement comes from VDD, into the ADD4’s carry input CIN (4 NOTs and one ADD4)',
    give: [/VDD[^。？]{0,10}CIN/, /CIN[^。？]{0,10}(VDD|电源)/, /(电源|VDD)[^。？]{0,10}(进位|CIN)/,
      /(进位|CIN)[^。？]{0,6}(接|连|送)[^。？]{0,4}1(?!\d)/, /从\s*CIN\s*(进|送|加)/],
    hintsOnly: [/\bCIN\b|进位|电源|\bVDD\b/]
  },
  'alu-3': {
    step: 'GT is C 且 “差不是 0”: one AND of the SUB4’s C and the OR of the four difference bits',
    give: [/GT[^。？]{0,10}(\bC\b|够减)[^。？]{0,6}(且|和|与|并且|而且)/, /(\bC\b|够减)\s*(且|与|和|并且)[^。？]{0,4}(差不是\s*0|不是\s*0|不为\s*0)/,
      /(差不是\s*0|不是\s*0|不为\s*0)”?\s*(且|与|和|并且)[^。？]{0,4}(\bC\b|够减)/, /GT\s*=/, /与\s*\(\s*C\b/,
      /(与门|\bAND\b)[^。？]{0,10}GT/, /GT[^。？]{0,10}(与门|\bAND\b)/],
    hintsOnly: [/与门|\bAND\b|“且”/]
  },
  'alu-4': {
    step: 'the first HA’s carry already is P3 (only 3 × 3 = 1001 has P3 = 1, and only there does it carry), so P2 is '
      + 'A1B1 异或 that carry: one XOR instead of a second HA',
    give: [/(进位|\bC\b)[^。？]{0,8}(就是|正是|直接|接|当)[^。？]{0,4}P3/, /P3[^。？]{0,8}(就是|正是|等于|=|接)[^。？]{0,8}(进位|\bC\b)/,
      /P2[^。？]{0,10}(异或|\bXOR\b)/, /(异或|\bXOR\b)[^。？]{0,10}P2/, /(进位|\bC\b)[^。？]{0,6}(接|送)[^。？]{0,4}两个地方/],
    hintsOnly: [/\bXOR\b|异或/]
  },
  'alu-5': {
    step: 'count the numbers per column: the columns of two numbers (P1, P4) take an HA, the columns of three '
      + '(P2, P3: two partial products and a carry) an FA',
    give: [/两个数[^。？]{0,8}(\bHA\b|半加器)/, /三个数[^。？]{0,8}(\bFA\b|全加器)/, /P[14][^。？]{0,10}(\bHA\b|半加器)/,
      /(\bHA\b|半加器)[^。？]{0,10}P[14]/, /P[23][^。？]{0,10}(\bFA\b|全加器)/, /(\bFA\b|全加器)[^。？]{0,10}P[23]/,
      /(两|2)\s*个\s*(\bHA\b|半加器)[^。？]{0,6}(两|2)\s*个\s*(\bFA\b|全加器)/],
    hintsOnly: [/\bHA\b|\bFA\b|半加器|全加器/]
  },
  'alu-6': {
    step: 'the logic half is one MAJ(A, B, F0): with F0 = 0 a majority of A, B, 0 is A 且 B, with F0 = 1 it is A 或 B',
    give: [/(\bMAJ\b|表决)[^。？]{0,10}F0/, /F0[^。？]{0,10}(\bMAJ\b|表决)/, /(多数|少数服从多数)[^。？]{0,10}F0/,
      /F0[^。？]{0,8}(当|作)[^。？]{0,4}(第三票|一票)/, /(\bMAJ\b|表决)\s*\(\s*A\s*,\s*B/],
    hintsOnly: [/\bMAJ\b|表决|多数/]
  },
  'alu-7': {
    step: 'the lowest slice’s CIN goes to switch F0: of the four op codes, F0 is 1 exactly for 减 among 加 and 减',
    give: [/CIN[^。？]{0,10}(接|连|=)[^。？]{0,6}F0/, /F0[^。？]{0,10}(接|连|送)[^。？]{0,10}CIN/, /CIN\s*=\s*F0/,
      /F0[^。？]{0,4}(正好|恰好|就是)[^。？]{0,10}(减法|1)/, /(减法|11)[^。？]{0,6}(F0|最低位)[^。？]{0,4}(是|为)\s*1/],
    hintsOnly: []
  },
  // ------------------------------------------------------------------ side levels
  'alu-1s2': {
    step: 'everything moves one bit down: with P0 = A0 outside the ADD4, A1A2A3 go to B0B1B2 and the sum S0 … COUT '
      + 'lights P1 … P5',
    give: [/S0[^。？]{0,8}(接|连|就是|是|=|对应)[^。？]{0,4}(灯\s*)?P1/, /P1[^。？]{0,8}(接|连|就是|是|=|来自)[^。？]{0,6}S0/,
      /COUT[^。？]{0,8}(接|连|就是|是|=)[^。？]{0,4}(灯\s*)?P5/, /P5[^。？]{0,8}(接|连|就是|是|=|来自)[^。？]{0,6}COUT/,
      /A1[^。？]{0,8}(接|连)[^。？]{0,10}B0/, /(往下|低一位|往低位)[^。？]{0,6}(挪|错|移)/, /(整体|全都|都)[^。？]{0,4}(挪|错|移)[^。？]{0,4}(低|下)/],
    hintsOnly: [/S0|P5/]
  },
  'alu-2s2': {
    step: 'C works as an enable: each difference bit goes through an AND with C (one AND per bit)',
    give: [/(与门|\bAND\b)[^。？]{0,10}\bC\b/, /\bC\b[^。？]{0,8}(与门|\bAND\b|“与”|且)/, /(差|D[01])\s*(且|与|和)\s*C\b/,
      /与\s*\(\s*D/],
    hintsOnly: [/与门|\bAND\b|“与”|且/]
  },
  'alu-3s2': {
    step: 'OK is 非 LT: “不低于 6” is “not below 6”, so the NOT goes on LT (GT alone misses 6 itself)',
    give: [/LT[^。？]{0,8}(取反|反过来|接[^。？]{0,4}(非门|\bNOT\b))/, /(非门|\bNOT\b)[^。？]{0,8}LT/, /非\s*LT/, /OK\s*=\s*非/,
      /LT[^。？]{0,6}灭[^。？]{0,6}(就是|就)?\s*(及格|过)/],
    hintsOnly: [/取反|非门|\bNOT\b/]
  },
  'alu-4s2': {
    step: 'BIG is P3 或 P2: a product of at least 4 has a 1 in one of its two high bits, so they go into the OR',
    give: [/P3[^。？]{0,6}(或|和|、)[^。？]{0,4}P2[^。？]{0,10}(或门|\bOR\b)/, /(或门|\bOR\b)[^。？]{0,10}P[23]/, /或\s*\(\s*P[23]/,
      /BIG\s*=/, /P[23][^。？]{0,6}(或|和|、)\s*P[23][^。？]{0,10}(至少|有一个|任一)/],
    hintsOnly: [/或门|\bOR\b|“或”|至少有一个|任一/]
  },
  'alu-6s2': {
    step: 'the low slice’s COUT goes into the high slice’s CIN (the carry chain of alu-1, one slice per bit)',
    give: [/COUT[^。？]{0,10}(接|连|送)[^。？]{0,10}CIN/, /CIN[^。？]{0,10}(接|连)[^。？]{0,10}COUT/,
      /进位[^。？]{0,8}(接|连|送)[^。？]{0,10}(高位|另一片)[^。？]{0,4}的?\s*CIN/],
    hintsOnly: [/\bCIN\b/]
  },
  'alu-7s1': {
    step: 'after the subtraction the Z flag says the difference is 0: lamp EQ goes on Z',
    give: [/EQ[^。？]{0,6}(接|连)[^。？]{0,4}\bZ\b/, /\bZ\b[^。？]{0,6}(接|连)[^。？]{0,4}(灯\s*)?EQ/, /EQ\s*=\s*Z/],
    hintsOnly: [/\bZ\b/]
  },
  'alu-7s2': {
    step: 'ALU4 computes A − B, so the 0 goes in its A group (open) and switch A on its B group',
    give: [/开关\s*A[^。？]{0,10}(接|连)[^。？]{0,10}(\bB\b|B[0-3]|减数|另一组)/, /(\bB\b|减数)\s*那一组[^。？]{0,6}(接|连)[^。？]{0,4}开关/,
      /\bA\s*那一组[^。？]{0,6}(空着|接地|GND)/, /\bA\s*(那)?一组[^。？]{0,4}(全)?(空|接地)/],
    hintsOnly: [/减数那一组|被减数那一组/]
  }
};

const EXCEPTIONS = {
  'alu-1s1': 'meet the ADD4: one chip, the switches on the same-named low inputs, the lamps on S2 S1 S0; open inputs read '
    + '0 (its goal says so), so nothing is left to choose',
  'alu-2s1': 'meet the SUB4: one chip, A on A, the constant 1 on B0 from VDD (the goal says B is 1, the VDD tooltip what '
    + 'VDD is), so nothing is left to choose',
  'alu-3s1': 'meet the CMP4: one chip, the switches and lamps on the same-named pins, high inputs open, so nothing is '
    + 'left to choose',
  'alu-4s1': 'meet the MUL2: one chip, each switch on both of its same-named pins (A1 on A1 and B1), the lamps on the '
    + 'same-named outputs, so nothing is left to choose',
  'alu-6s1': 'meet the ALU1: one chip, four switches and two lamps on the same-named pins, CIN open, so nothing is left '
    + 'to choose'
};

module.exports = { STEPS, EXCEPTIONS };
