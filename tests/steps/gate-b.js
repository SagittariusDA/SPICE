// Last-hint steps of the gate-b side levels (CONTRACT §13, §6): XOR under gate-5, XNOR under gate-6, MUX under
// gate-7, MAJ under gate-8. Same shape as STEPS in tests/hints-steps.test.js: `give` patterns must match no text the
// player reads for that level (hints, goal, tutorial, client, brief, the palette's tooltips, the previous level's pass
// card); `hintsOnly` patterns are broad and are checked against the three hints only. The claims of the hints are
// proven in the simulator by tests/side-gate-b.test.js. Two s1 levels are exceptions (below).
'use strict';

const STEPS = {
  'gate-5s2': {
    step: 'the two XOR outputs merge through an OR, not a third XOR: where both pairs differ the two XORs give 1 and 1, '
      + 'and Y must still be 1 (an XOR gives 0 there)',
    give: [/((?<![异同])或门|\bOR\b)[^。？]{0,12}(合|汇总|收拢|接到\s*Y|两块异或)/, /(两块|两个)(异或门?|\bXOR\b)[^。？]{0,12}((?<![异同])或门|\bOR\b)/,
      /或\s*\(\s*异或/, /(异或门?|\bXOR\b)[^。？]{0,6}(合不了|不能合|(?<!行)不行)/, /(两个|两块)\s*1[^。？]{0,8}(异或门?|\bXOR\b)[^。？]{0,6}(给|出|是)\s*0/,
      /“或”起来|(?<![异同])或起来/],
    hintsOnly: [/(?<![异同])或门|\bOR\b|“或”/]
  },
  'gate-5s3': {
    step: 'B goes through the NOT before the NAND: at A=1, B=0 both NAND inputs must be 1 '
      + '(与非(A, 与非(A, B)), gate-5’s own trick, scores the same)',
    give: [/非\s?B(?![A-Za-z0-9])/, /B\s*(先)?(取反|反过来|翻过来|翻一下|倒过来)/, /(把|让)\s*B\s*(反|取反|翻|倒)/,
      /(非门|\bNOT\b)\s*B(?![A-Za-z0-9])/, /B\s*(先)?(接|连|经过|穿过|进)[^。？]{0,4}(非门|\bNOT\b)/,
      /(非门|\bNOT\b)[^。？]{0,6}(接|放|加)[^。？]{0,4}B(?![A-Za-z0-9])/, /与非\s*\(\s*A\s*,\s*(非|与非)/],
    hintsOnly: [/取反|翻过来|反过来/]
  },
  'gate-6s1': {
    step: 'the gate that lets M through only when the XNOR says 1 is the AND: Y = AND(XNOR(A, B), M)',
    give: [/(与门|\bAND\b)[^。？]{0,10}(M|XNOR|同或)/, /(M|XNOR|同或)[^。？]{0,10}(与门|\bAND\b)/, /M\s*且|且\s*M(?![A-Za-z])/,
      /与\s*\(\s*(M|同或)/],
    hintsOnly: [/与门|\bAND\b|“且”|并且/]
  },
  'gate-6s2': {
    step: 'two comparisons that share a switch (A with B, B with C) already force A = C: two XNORs and one AND',
    give: [/(A\s*和\s*C|A、\s*C)[^。？]{0,10}(不用|不必|用不着|不需要|省|就一样|自然)/, /(只|只要|只需)[^。？]{0,4}(比|比较)\s*(两|2)\s*(对|次)/,
      /(两|2)\s*(对|次)[^。？]{0,4}(就|便)?(够|行|可以)/, /(少|省)(比|掉|去)?\s*(一|1)\s*(对|次|个\s*XNOR)/, /传递/,
      /共用\s*B|B\s*(接|连)[^。？]{0,6}(两|2)\s*(个|块)/, /同或\s*\(\s*B\s*,\s*C\s*\)/],
    hintsOnly: [/(两|2)\s*(个|块)\s*(XNOR|同或)/]
  },
  'gate-7s1': {
    step: 'Z’s MUX keeps S on its select and swaps the data: B on the input marked 0, A on the input marked 1',
    give: [/B\s*(接|连)(到|在|上)?[^。？]{0,6}(标着\s*)?0\s*(的|号)/, /A\s*(接|连)(到|在|上)?[^。？]{0,6}(标着\s*)?1\s*(的|号)/,
      /(输入|导线|A\s*和\s*B|A、\s*B)[^。？]{0,6}(对调|交换|调换|互换|反过来接|换个位置)/, /(对调|交换|调换|互换)[^。？]{0,6}(输入|导线|接法)/,
      /选择器\s*\(\s*B\s*,\s*A/]
  },
  'gate-7s2': {
    step: 'one AND after the MUX: whatever S picks passes through the same AND with E',
    give: [/(与门|\bAND\b)[^。？]{0,8}(接|放|加|守)(在|到)[^。？]{0,6}(MUX|选择器)[^。？]{0,4}(后面|之后|后头|输出|出口)/,
      /(MUX|选择器)[^。？]{0,4}(的)?(输出|后面|之后|出口)[^。？]{0,8}(与门|\bAND\b|和\s*E|跟\s*E)/, /先选[^。？]{0,8}(再|后)/,
      /选(完|好|出来)[^。？]{0,6}再/, /(守|管|拦)在[^。？]{0,4}(出口|最后|Y\s*(前|之前|跟前))/],
    hintsOnly: [/最后|出口|末尾|输出端/]
  },
  'gate-8s2': {
    step: 'V goes through a NOT before it meets the MAJ’s result in the AND',
    give: [/非\s?V(?![A-Za-z0-9])/, /V\s*(先)?(取反|反过来|翻过来|翻一下|倒过来)/, /(把|让)\s*V\s*(反|取反|翻|倒)/,
      /(非门|\bNOT\b)\s*V(?![A-Za-z0-9])/, /V\s*(先)?(接|连|经过|穿过)[^。？]{0,4}(非门|\bNOT\b)/,
      /(非门|\bNOT\b)[^。？]{0,6}(接|放|加)[^。？]{0,4}V(?![A-Za-z0-9])/],
    hintsOnly: [/非门|\bNOT\b|取反|反过来|相反/]
  }
};

// The two "meet the part" levels where nothing is left to choose once the part is placed (CONTRACT §13; v1.3
// fix-content C1: their hint 2 already forced the wiring, so they are listed as what they are). The 说明 sentence
// (src/i18n/zh-CN.js manual.hints) names such side levels.
const EXCEPTIONS = {
  'gate-5s1': 'meet the XOR: one part, switches A and S on its two inputs (either way round, they are alike), its output '
    + 'to Y; the 零件栏 (XOR, NOT) and the goal leave nothing to choose, so the hints say how an XOR acts as a flip switch',
  'gate-8s1': 'meet the MAJ: one part, switches A, B and S on its three inputs (they are alike), its output to Y; '
    + 'nothing is left to choose, so the hints say how the MAJ settles a tie between A and B'
};

module.exports = { STEPS, EXCEPTIONS };
