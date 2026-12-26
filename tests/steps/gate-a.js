// Last-hint steps of the gate-a side levels (gate-1s1 … gate-4s2, CONTRACT §13), in the format of
// tests/hints-steps.test.js: the step each hint 3 leaves, and phrasings that would hand it over. `give` is checked
// against everything the player reads for the level (hints, goal, tutorial, client, brief, the pass card before it);
// `hintsOnly` patterns are broad and checked against the three hints only. tests/side-gate-a.test.js proves the
// hints' claims in the simulator. No exceptions: every gate-a side level leaves a step.
'use strict';

const STEPS = {
  'gate-1s1': {
    step: 'lamp Y needs no part: a second wire from switch A straight to Y (one switch pin feeds two wires)',
    give: [/(开关\s*)?A\s*(直接|直)\s*(接|连)[^。？]{0,4}(灯\s*)?Y/, /(灯\s*)?Y\s*(直接|直)\s*(接|连)[^。？]{0,4}(开关\s*)?A/,
      /(灯\s*)?Y\s*(不用|不需要|用不着|不必)[^。？]{0,4}零件/, /一根导线[^。？]{0,8}(灯\s*)?Y/, /(灯\s*)?Y[^。？]{0,8}一根导线/],
    hintsOnly: [/直接|导线|连线/]
  },
  'gate-1s2': {
    step: 'lamp Z takes 非A from the output of the NOT that feeds the locked X0 (a gate output feeds two places), no second NOT',
    give: [/(同一个|那个|这个|你的)非门的?输出[^。？]{0,8}(也|再|同时)?\s*(接|连|送)[^。？]{0,4}(灯\s*)?Z/,
      /(输出|非\s?A)[^。？]{0,6}(也|同时|再)\s*(接|连|送)[^。？]{0,4}(灯\s*)?Z/, /(灯\s*)?Z\s*(也)?(接|连)[^。？]{0,4}(同一个|那个)/,
      /(一个|同一个)输出[^。？]{0,6}(两|2)(根|条)导线/, /(接|连)出(两|2)根导线/, /X0\s*的输入[^。？]{0,10}(灯\s*)?Z/],
    hintsOnly: [/导线|共用|分一根|分出/]
  },
  'gate-2s1': {
    step: 'the one switch E goes to the free input of both ANDs (one switch pin feeds two wires)',
    give: [/E\s*(同时|都|分别)?\s*(接|连)[^。？]{0,6}(两个|两块|每个|每块)[^。？]{0,4}与门/, /(两个|两块|每个|每块)与门[^。？]{0,8}(都|各)\s*(接|连)[^。？]{0,4}E/,
      /E\s*(连|接)出(两|2)根导线/, /E\s*的引脚[^。？]{0,10}(两|2)根/, /(另一个|空着的)输入[^。？]{0,6}(都|也)?\s*(接|连)[^。？]{0,4}(开关\s*)?E/],
    hintsOnly: [/好几根导线|多根导线|(两|2)根导线|连出/]
  },
  'gate-2s2': {
    step: 'the three ANDs as a tree: A, B into one, C, D into another, both into the third (delay 4)',
    give: [/两两/, /(分成|分为|分作)(两|2)(组|对|队|半)/, /(两|2)(组|对)[^。？]{0,6}(各|分别)/, /C\s*(、|和|与)\s*D[^。？]{0,8}(合|与门|一块|一组|一对)/,
      /\(\s*A\s*且\s*B\s*\)[^。？]{0,6}\(\s*C\s*且\s*D\s*\)/, /A\s*且\s*B\s*[、，和与][^。？]{0,4}C\s*且\s*D/, /(并排|并列|同时)[^。？]{0,8}(与门|合(?!上))/, /(树|二叉)/],
    hintsOnly: [/并排|并列|同时|一对|配对/]
  },
  'gate-3s1': {
    step: 'the second OR takes the first OR\'s output and C',
    give: [/(第一个|前一个|那个|这个)或门的?输出[^。？]{0,10}(C|第二个|再)/, /(输出|结果)[^。？]{0,4}(和|与|跟)\s*C[^。？]{0,8}(或门|\bOR\b|一起)/,
      /C\s*(和|与|跟)[^。？]{0,10}输出[^。？]{0,8}(或门|\bOR\b|一起)/, /(串起来|接力|串联)/, /或门[^。？]{0,4}(接|连)[^。？]{0,2}或门/]
  },
  'gate-3s2': {
    step: 'merge door and window first with an OR, then one AND with E ((A 或 B) 且 E)',
    give: [/先[^。？]{0,6}(或门|\bOR\b|“或”)[^。？]{0,10}(再|然后)/, /(或门|\bOR\b)[^。？]{0,4}的?输出[^。？]{0,8}(与门|\bAND\b|E)/,
      /\(\s*A\s*或\s*B\s*\)\s*且\s*E/, /A\s*或\s*B[^。？]{0,6}(再|然后)[^。？]{0,4}(且|与)/, /(门和窗|门窗|A、B|A 和 B)[^。？]{0,6}先[^。？]{0,4}(合|或)/,
      /提出公因式|分配律/],
    hintsOnly: [/先.{0,6}合|合成一路|并成一路/]
  },
  'gate-4s1': {
    step: 'the NOT goes after the NOR, on the node of green lamp Y, and drives red lamp Z',
    give: [/(或非门|\bNOR\b)\s*的?\s*输出[^。？]{0,8}(非门|\bNOT\b)/, /(非门|\bNOT\b)[^。？]{0,4}(接|放|加)在[^。？]{0,8}(输出|后面|后头)/,
      /(绿灯\s*)?Y\s*(那一路|的信号|的节点)?[^。？]{0,4}(接|送|进)[^。？]{0,4}(非门|\bNOT\b)/, /Z\s*=\s*非\s*Y/, /或非门\s*\+\s*非门|或非门后面跟一个非门/],
    hintsOnly: [/后面|之后|后头/]
  },
  'gate-4s2': {
    step: 'C goes through the NOT before the AND (quiet C becomes a 1)',
    give: [/非\s*C(?![A-Za-z0-9])/, /C\s*(先)?(接|经过|过|进)[^。？]{0,4}(非门|\bNOT\b)/, /(非门|\bNOT\b)[^。？]{0,6}(给|接|管)\s*C(?![A-Za-z0-9])/,
      /把\s*C\s*(反|取反|翻)|C\s*取反/, /(非门|\bNOT\b)[^。？]{0,4}(放|接|加)在\s*C/],
    hintsOnly: [/(?<!或)非门|\bNOT\b|取反|翻过来|反过来/]
  }
};

const EXCEPTIONS = {};

module.exports = { STEPS, EXCEPTIONS };
