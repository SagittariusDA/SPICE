/* SPICE — tools/design-v18/levels-v18.js: what the design knows about the seven levels of tier 8 beside their files in
 * src/levels/cpu-*.js (docs/DESIGN-v18-cpu.md §3): extras (other ways, with their stars), same (changes that leave the same
 * machine), leaves (the step hint 3 leaves), give (what no hint may print). check.js gets each level with all of it; the levels
 * with instruction cards as boards: the machine of the levels before with the program in its ROM, par = { words, beats }. */
'use strict';

module.exports = function levels(SPICE, I) {
  const { comp, board, program } = SPICE._lv, C = board, P = (text) => ({ comps: [], wires: [], data: { XROM: I.asm(text) } });
  const MACHINE = SPICE.asm.MACHINE, src = (id) => SPICE.LEVELS.find((l) => l.id === id);

  /* the wires that the other ways share with the reference */
  const base = ['IN:OP1.P-XALU.F0', 'IN:OP2.P-X1.A', 'X1.Y-XALU.F1'];
  const page = { comps: src('cpu-2').solution.comps, wires: ['IN:CLK.P-X1.CLK', 'IN:RST.P-X1.LD', 'X1.Q-XROM.A', 'X1.Q-OUT:LINE.P'] };
  const speak = ['IN:S1.P-X2.A1', 'IN:S0.P-X2.A0', 'X2.Y0-XR0.EN', 'X2.Y1-XR1.EN', 'X2.Y2-XR2.EN', 'X2.Y3-XR3.EN'], off = ['IN:NUM.P-X2.OFF'];
  const nIn = ['IN:N.P-X1.A', 'IN:NUM.P-X1.EN', 'X1.Y-OUT:BUS.P'];
  const parts = src('cpu-3').solution.comps.slice(0, 2);
  const gates = [comp('X3', 'NOT', 240, 260), comp('X4', 'NOT', 240, 360), comp('X5', 'AND', 400, 220), comp('X6', 'AND', 400, 300), comp('X7', 'AND', 400, 380), comp('X8', 'AND', 400, 460)];
  const hearG = ['IN:D1.P-X3.A', 'IN:D0.P-X4.A', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X3.Y-X6.A', 'IN:D0.P-X6.B', 'IN:D1.P-X7.A', 'X4.Y-X7.B', 'IN:D1.P-X8.A', 'IN:D0.P-X8.B', 'X5.Y-XR0.LD', 'X6.Y-XR1.LD', 'X7.Y-XR2.LD', 'X8.Y-XR3.LD'];
  const J = ['XROM.OP2-X2.A', 'XROM.OP1-X2.B', 'X2.Y-X3.A', 'XROM.OP0-X3.B'], or = ['X3.Y-X4.A', 'XROM.OP3-X4.B', 'X3.Y-X5.A', 'X1.Q-X5.B', 'X4.Y-X6.A', 'X5.Y-X6.B', 'X6.Y-XPC.LD'], tail = ['XROM.N-XPC.D'];
  const G = [comp('X2', 'AND', 480, 420), comp('X3', 'AND', 480, 520), comp('X4', 'NAND', 300, 420), comp('X5', 'NAND', 300, 520), comp('X6', 'NAND', 160, 480)];
  const latch = comp('X1', 'DLATCH', 700, 480), lat = ['XEX.Z-X1.D', 'XEX.CAL-X1.E'];

  const MORE = {
    'cpu-1': {
      leaves: 'MV = NOR(OP1, OP0)', give: [/NOR/, /或非/, /后两位(都|全)是 0/],
      extras: [
        { name: 'MOV 认全三位', stars: 2, circuit: C([comp('X1', 'NOT', 280, 120), comp('X2', 'NOR', 320, 220), comp('X3', 'AND', 460, 160)], base.concat(['IN:OP1.P-X2.A', 'IN:OP0.P-X2.B', 'X2.Y-X3.A', 'IN:OP2.P-X3.B', 'X3.Y-XSEL.S'])) },
        { name: 'MV 用 OR 加 NOT', stars: 3, circuit: C([comp('X1', 'NOT', 280, 120), comp('X2', 'OR', 300, 220), comp('X3', 'NOT', 440, 220)], base.concat(['IN:OP1.P-X2.A', 'IN:OP0.P-X2.B', 'X2.Y-X3.A', 'X3.Y-XSEL.S'])) },
      ],
    },
    'cpu-2': {
      leaves: 'N = 3 = 0011 behind 1001 0000', give: [/0011/, /1001 ?0000/],
      extras: [
        { name: '第 3 行写成 MOV R0,#10', stars: 3, circuit: C(page.comps, page.wires, program('NOP\nNOP\nNOP\nMOV R0,#10')) },
      ],
    },
    'cpu-3': {
      leaves: 'NUM also goes to OFF of the speaking decoder', give: [/NUM[^。]*(OFF|译码器)/, /OFF[^。]*NUM/],
      extras: [
        { name: '用两个非门和四个与门管 LD', stars: 3, circuit: C(parts.concat(gates), nIn.concat(speak, off, hearG)) },
        { name: '听的那边只用一个反过来的 D1', stars: 3, circuit: C([comp('X1', 'BUF4', 240, 500), comp('X2', 'DEC24', 240, 100), comp('X3', 'NOT', 240, 240), comp('X4', 'NAND', 240, 320), comp('X5', 'NAND', 240, 400), comp('X6', 'AND', 400, 220), comp('X7', 'NOT', 400, 300), comp('X8', 'AND', 400, 380), comp('X9', 'NOT', 400, 460)], nIn.concat(speak, off, ['IN:D1.P-X3.A', 'X3.Y-X4.A', 'IN:D0.P-X4.B', 'X3.Y-X6.A', 'X4.Y-X6.B', 'X4.Y-X7.A', 'IN:D1.P-X5.A', 'IN:D0.P-X5.B', 'IN:D1.P-X8.A', 'X5.Y-X8.B', 'X5.Y-X9.A', 'X6.Y-XR0.LD', 'X7.Y-XR1.LD', 'X8.Y-XR2.LD', 'X9.Y-XR3.LD'])) },
      ],
    },
    'cpu-4': {
      leaves: 'LD = J · (OP3 + Z)', give: [/OP3 ?(或|\+) ?Z/, /NAND/, /与非/],
      same: [{ re: /^X2\.[AB] ↔ X3\.B$/, why: 'the order of three wires into two AND' }, { re: /^X4\.B ↔ X5\.B$/, why: 'the two NAND change places' }],
      extras: [
        { name: 'J 与 (OP3 或 Z)', stars: 1, circuit: C([latch, G[0], G[1], comp('X4', 'OR', 300, 520), comp('X5', 'AND', 300, 420)], lat.concat(J, ['XROM.OP3-X4.A', 'X1.Q-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B', 'X5.Y-XPC.LD'], tail)) },
        { name: '锁存器只在 CLK = 0 时开门', stars: 2, circuit: C([comp('X1', 'DLATCH', 820, 480), comp('X7', 'NOT', 660, 440), comp('X8', 'AND', 660, 520)].concat(G), ['XEX.Z-X1.D', 'IN:CLK.P-X7.A', 'X7.Y-X8.A', 'XEX.CAL-X8.B', 'X8.Y-X1.E'].concat(J, or, tail)) },
      ],
    },
    'cpu-5': {
      leaves: 'the count 10', give: [/#10/, /(^|[^二])十 ?(圈|次)/, /10 ?(圈|次)/, /装 ?(上|个)? ?10/],
      extras: [
        { name: '每圈报五次，转四圈：快，但是长', stars: 2, circuit: P('MOV R2,#4\nagain: OUT #5\nOUT #5\nOUT #5\nOUT #5\nOUT #5\nSUB R2,#1\nJZ door\nJMP again\ndoor: OUT #9') },
        { name: '数到 0 也行：从 6 往上加，加到 16 变回 0', stars: 3, circuit: P('MOV R2,#6\nagain: OUT #5\nOUT #5\nADD R2,#1\nJZ door\nJMP again\ndoor: OUT #9') },
        { name: '两个寄存器套两圈', stars: 1, circuit: P('MOV R1,#2\nb: MOV R2,#10\na: OUT #5\nSUB R2,#1\nJZ c\nJMP a\nc: SUB R1,#1\nJZ door\nJMP b\ndoor: OUT #9') },
      ],
    },
    'cpu-6': {
      leaves: '16 a mod 16 = 0: no test for b = 0 is needed', give: [/(正好|刚好|还)是 0/, /不用(管|理|特别)/],
      extras: [
        { name: '先看 b 是不是 0', stars: 2, circuit: P('start: IN R0\nIN R1\nMOV R2,#0\nSUB R1,#0\ntest: JZ done\nADD R2,R0\nSUB R1,#1\nJMP test\ndone: OUT R2\nJMP start') },
        { name: '最后一行不跳：念完第 15 行，自己回到第 0 行', stars: 2, circuit: P('IN R0\nIN R1\nMOV R2,#0\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\ndone: OUT R2') },
        { name: '报数放在第 15 行：不用跳回去，也不白走', stars: 3, circuit: P('IN R0\nIN R1\nMOV R2,#0\nagain: ADD R2,R0\nSUB R1,#1\nJZ done\nJMP again\nNOP\nNOP\nNOP\nNOP\nNOP\nNOP\nNOP\nNOP\ndone: OUT R2') },
      ],
    },
    'cpu-7': {
      leaves: 'b = b − a', give: [/b ?[−-] ?a/, /SUB R1,R0/, /用 b 减/],
      extras: [
        { name: '先比再减', stars: 1, circuit: P('start: IN R0\nIN R1\nagain: MOV R2,R0\nSUB R2,R1\nJZ done\nAND R2,#8\nJZ big\nSUB R1,R0\nJMP again\nbig: SUB R0,R1\nJMP again\ndone: OUT R0\nJMP start') },
        { name: '报数放在第 15 行', stars: 3, circuit: P('IN R0\nIN R1\nagain: SUB R0,R1\nJZ done\nMOV R2,R0\nAND R2,#8\nJZ again\nADD R0,R1\nSUB R1,R0\nJMP again\nNOP\nNOP\nNOP\nNOP\nNOP\ndone: OUT R1') },
      ],
    },
  };

  const LEVELS = Object.keys(MORE).map((id) => {
    const l = src(id), k = +id.slice(4), o = Object.assign({}, l, MORE[id], { unlocks: l.unlocks ? [l.unlocks] : [], fact: k < 6 ? 'script' : l.fact, proposal: k > 5 });
    if (l.mode !== 'stage') return o;
    const run = (work) => ({ comps: [], wires: [], data: { XROM: work.rom } });
    return Object.assign(o, SPICE.asm.board(l), { par: { words: l.par.size, beats: l.par.speed }, solution: run(l.solution), wrong: l.wrong.map((w) => ({ why: w.why, circuit: run(w.work) })) });
  });
  return { LEVELS, MACHINE };
};
