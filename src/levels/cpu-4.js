/* SPICE — level cpu-4: puzzle data (parts, layout, tests, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json,
 * levels['cpu-4']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v18-cpu.md §3, level by level. One idea: a jump is a load of the program counter, and a
 * condition is a bit remembered from an earlier beat. Par 11 / 52: a DLATCH that opens on CAL, two AND, three NAND.
 * The step hint 3 leaves: LD = J (OP3 + Z). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, ioLayout, level, four, bus, locked, board, program } = SPICE._lv;

  // the machine of the script: R0 the password, R1 the floor, R2 the tries, R3 the waste bin; three tries, then it gives up.
  // An OUT stands between the subtraction and the second JZ, the last two JMP are reached while the stored Z is 1, and both
  // kinds of OUT, AND and OR are there: so nothing cheaper than the right jump logic runs this program (search.js)
  const text = [['MOV R0,#6', '密码'], ['MOV R1,#1', '楼层'], ['OR R1,#8', '加上开门的记号'], ['MOV R2,#3', '能试三次'], ['IN R3', '收一个暗号'], ['AND R3,#7', '擦掉最高位的干扰'], ['SUB R3,R0', '和密码比'], ['JZ 12', '对上了，去开门'], ['SUB R2,#1', '少一次'], ['OUT R2', '报还剩几次'], ['JZ 14', '一次不剩，撤'], ['JMP 4', '再收一个'], ['OUT R1', '开门'], ['JMP 0', '等下一位'], ['OUT #15', '撤的记号'], ['JMP 0', '等下一位']];
  const J = ['XROM.OP2-X2.A', 'XROM.OP1-X2.B', 'X2.Y-X3.A', 'XROM.OP0-X3.B'], or = ['X3.Y-X4.A', 'XROM.OP3-X4.B', 'X3.Y-X5.A', 'X1.Q-X5.B', 'X4.Y-X6.A', 'X5.Y-X6.B', 'X6.Y-XPC.LD'], tail = ['XROM.N-XPC.D'];
  const G = [comp('X2', 'AND', 480, 420), comp('X3', 'AND', 480, 520), comp('X4', 'NAND', 300, 420), comp('X5', 'NAND', 300, 520), comp('X6', 'NAND', 160, 480)];
  const latch = comp('X1', 'DLATCH', 700, 480), lat = ['XEX.Z-X1.D', 'XEX.CAL-X1.E'];
  SPICE._levelDefs.push(level({
    id: 'cpu-4', tier: 'cpu', num: 4, title: '学会看脸色拐弯', mode: 'gate', bus: true, sequence: true, clocks: ['CLK'], boss: true,
    goal: '让机器学会跳转：JMP 一定跳到第 N 行；JZ 只有最近一次算出来是 0 时才跳，就算中间隔着别的指令也不能忘。',
    inputs: ['RST', 'CLK'].concat(four('IN')), outputs: four('LINE').concat(four('OUT'), ['WR', 'RD']), groups: [bus('IN'), bus('LINE'), bus('OUT')],
    palette: ['DLATCH', 'DFF', 'NOT', 'NAND', 'AND', 'OR'],
    layout: ioLayout(['RST', 'CLK', 'IN'], [180, 240, 340], ['LINE', 'OUT', 'WR', 'RD'], [60, 180, 260, 320]),
    locked: [comp('XPC', 'PC', 240, 180), comp('XROM', 'ROM', 420, 200), comp('XEX', 'EX', 660, 220)],
    lockedWires: locked(['IN:RST.P-XPC.R', 'IN:CLK.P-XPC.CLK', 'IN:CLK.P-XEX.CLK', 'XPC.Q-XROM.A', 'XPC.Q-OUT:LINE.P', 'XROM.OP3-XEX.OP3', 'XROM.OP2-XEX.OP2', 'XROM.OP1-XEX.OP1', 'XROM.OP0-XEX.OP0', 'XROM.R-XEX.R', 'XROM.N-XEX.N', 'IN:IN.P-XEX.IN', 'XEX.OUT-OUT:OUT.P', 'XEX.WR-OUT:WR.P', 'XEX.RD-OUT:RD.P']),
    data: { XROM: program(text.map((x) => x[0]).join('\n')) }, notes: text.map((x) => x[1]),
    tapes: [{ name: '第一次就对', tape: [6], expect: [9] }, { name: '第二次才对，后面还有一位', tape: [2, 14, 6], expect: [2, 9, 9] }, { name: '三次都不对，撤，再来一位', tape: [7, 0, 5, 6], expect: [2, 1, 0, 15, 9] }],
    par: { cost: 11, delay: 52 }, unlocks: 'CTL',
    solution: board([latch].concat(G), lat.concat(J, or, tail)),
    wrong: [
      { why: '没有存 Z，直接看运算器的 Z：念到 JZ 时它已经在算别的了', circuit: board(G, J.concat(or.map((x) => x.replace('X1.Q', 'XEX.Z')), tail)) },
      { why: '每一拍都存 Z：SUB 和 JZ 之间隔着一条 OUT，就忘了', circuit: board([comp('X1', 'DFF', 700, 480)].concat(G), ['XEX.Z-X1.D', 'IN:CLK.P-X1.CLK'].concat(J, or, tail)) },
      { why: 'JMP 也要看 Z：不是 0 就跳不回去', circuit: board([latch, G[0], G[1], comp('X4', 'AND', 300, 420)], lat.concat(J, ['X3.Y-X4.A', 'X1.Q-X4.B', 'X4.Y-XPC.LD'], tail)) },
      { why: '没看 Z：JZ 也一定跳', circuit: board([latch, G[0], G[1]], lat.concat(J, ['X3.Y-XPC.LD'], tail)) },
      { why: '只看了 OP1、OP0：OUT 也成了跳转', circuit: board([latch, G[1]].concat(G.slice(2)), lat.concat(['XROM.OP1-X3.A', 'XROM.OP0-X3.B'], or, tail)) },
      { why: 'N 没接到 PC 的 D：一跳就回第 0 行', circuit: board([latch].concat(G), lat.concat(J, or)) },
      { why: '不是 0 才跳：NAND 前面多了一个 NOT', circuit: board([comp('X1', 'DLATCH', 820, 480), comp('X7', 'NOT', 660, 480)].concat(G), lat.concat(J, or.map((x) => (x === 'X1.Q-X5.B' ? 'X1.Q-X7.A' : x)), ['X7.Y-X5.B'], tail)) },
    ],
    hints: [
      'JZ 问的是最近一次运算的结果。可是念到 JZ 那一行的时候，运算器可能已经去忙别的事了，所以 Z 的值必须先存起来。',
      '只有 CAL = 1 的那一拍才真的算过数，这时候才该更新存着的 Z，别的时候要守住旧值。把目标行号 N 接到 PC 的 D，让 LD = 1 就能跳过去。',
      '操作码后三位都是 1 才是跳转指令：最前面一位是 1 就是 JMP（一定跳），是 0 就是 JZ（要看存着的 Z）。把这两种“该跳”合成一根线，接到 LD。',
      '先让运算结果等于 0，再执行一次数据搬运。这时实时 Z 可能已经变了，但跳转要看的还是上一次运算的结果，所以只在 CAL 有效时更新锁存器。',
      '把 OP2、OP1、OP0 取与，就得到了“是跳转指令”。然后一条路再看 OP3，另一条路看锁存下来的 Z，只要任何一条成立就拉高 LD 装入新地址。',
      '用 DLATCH 在 CAL 有效时保存 Z。当 OP2、OP1、OP0 全为 1 时，只要 OP3 或存下来的 Z 为 1 就拉高 LD，同时把跳转地址 N 接到 PC 的 D。'
    ],
    tutorial: [
      { text: 'EX 把前几关的零件装在了一起。点一下它，看 Z 和 CAL 说的是什么。', target: 'comp:XEX', until: 'next' },
      { text: '按「走一拍」，走到第 7 行的 JZ，看看它会去哪里。', target: 'step', until: 'stepped:7' },
    ],
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
