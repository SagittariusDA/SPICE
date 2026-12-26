/* SPICE：静电纪元 — level mc-1: puzzle data (stage 'lanes', machine 'pipe'; docs/DESIGN-v21-mc.md §4.1).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: four stations work at once, and a number is needed before it is in the cabinet. Guided tutorial.
 * Par 4 / 11: three latches and one bypass. Both bypasses in the given order → ★; one bypass, a line moved and a wait → ★★;
 * hint 3 leaves how the lines of the two boards are laid between each other. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  const as = (cut, by, order) => ({ cut, by, order }), ALL = [1, 1, 1], GIVEN = [0, 1, 2, 3, 4, 5, 6, 7];      // −1 … −4 in an order: a beat of waiting

  SPICE._levelDefs.push(level({
    id: 'mc-1', tier: 'mc', num: 1,
    title: '别等锅刷完才切菜',
    goal: '八条指令 12 拍以内念完（原来要 32 拍），两块板报出来的数一个都不能错。',
    mode: 'stage', stage: 'lanes', machine: 'pipe',
    pipe: {
      // two boards of the shop, each reading doubled and reported: board 0 in R0 and R1, board 1 in R2 and R3
      lines: ['IN R0', 'MOV R1,R0', 'ADD R1,R0', 'OUT R1', 'IN R2', 'MOV R3,R2', 'ADD R3,R2', 'OUT R3'],
      board: [0, 0, 0, 0, 1, 1, 1, 1],
      old: [9, 4, 1, 12],                         // what yesterday left in the cabinet: a number fetched too early is wrong and visible
      limit: 12, before: 32,
    },
    start: as([0, 0, 0], [0, 0], GIVEN),
    tests: [{ tape: [3, 5], report: [6, 10] }, { tape: [7, 2], report: [14, 4] }, { tape: [1, 6], report: [2, 12] }],      // the judge tries the other 253 pairs too
    solution: as(ALL, [0, 1], [0, 4, 1, 5, 2, 6, 3, 7]),
    par: { size: 4, speed: 11 },
    wrong: [
      { why: '开局原样：一条做完才进下一条', work: as([0, 0, 0], [0, 0], GIVEN), says: '念完要 32 拍' },
      { why: '只放一块隔板', work: as([1, 0, 0], [0, 0], GIVEN), says: '念完要 25 拍' },
      { why: '隔板放齐，旁路没接', work: as(ALL, [0, 0], GIVEN), says: 'MOV R1,R0 要的 R0 还没进柜子' },
      { why: '只接「递给后一条」，先后没动', work: as(ALL, [1, 0], GIVEN), says: 'ADD R1,R0 要的 R0 还没进柜子' },
      { why: '只接「递给隔一条」，先后没动', work: as(ALL, [0, 1], GIVEN), says: 'MOV R1,R0 要的 R0 还没进柜子' },
      { why: '还没加完就报出去', work: as(ALL, [1, 1], [0, 1, 3, 2, 4, 5, 6, 7]), says: '先后排错了' },
      { why: '不接旁路，四拍全拿来等', work: as(ALL, [0, 0], [0, -1, -2, 1, -3, -4, 2, 3, 4, 5, 6, 7]), says: 'OUT R1 要的 R1 还没进柜子' },
    ],
    unlocks: null,
    hints: [
      '数要到写回那一拍过完才放进柜子。紧跟着的那条、隔一条的那条，去柜子里拿都太早，得有人从锅边递过来。',
      '先后不动，两根旁路都接上，数就全对了，只是多用一个零件。想省一根，就别让任何一条指令碰上它管的那种间隔：动一动先后，不行再等一拍。',
      '两块板互不相干，不必修完一块再摸下一块。只留「递给隔一条」，就不能有哪条指令等着它前一条刚算的数。两块板的指令该怎么排？',
      '先各读一个数。第一块板还没来得及把数放进柜子时，第二块板正好占住下一拍。这样就隔开了两条有依赖的指令。',
      '把两块板的四条指令各写成一列，按行读。两条 IN 后面是两条 MOV，接着该轮到哪两条？',
      '保留三处锁存和「递给隔一条」。两块板交错执行，依次各做一次 IN、MOV、ADD、OUT，板内的次序不动。'
    ],
    tutorial: [
      { text: '一行一条指令，一格一拍。现在这一条走完四道工序，下一条才进门，八条共要 32 拍。', target: 'row:0', until: 'next' },
      { text: '在取指和译码之间放一块隔板：前一条去译码，后一条就能来取指。', target: 'cut:0', until: 'work:cut:0' },
      { text: '另外两道缝也放上，四道工序各干各的。', target: 'stations', until: 'work:cuts' },
      { text: '只要 11 拍了，可红格拿错了数。MOV R1,R0 译码时就去柜子（寄存器）里拿 R0，这时它还没写回。', target: 'row:1', until: 'next' },
      { text: '接上「递给后一条」：写回手里的数，顺手递给正在执行的那条。', target: 'by:0', until: 'work:by:0' },
      { text: '每块板还剩一条是红的。点一下这条，看它差谁的数。', target: 'row:2', until: 'next', keep: ['strip'] },
      { text: '怎么补由你定：再接一根旁路，等一拍，或者挪先后。没有红格了就点「运行测试」。', target: 'run', until: 'ran' },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
