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
    goal: '八条指令要在 12 拍以内念完（原来要 32 拍），而且两块板子报出来的数一个都不能错。',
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
      { why: '开局原样：一条做完才进下一条', work: as([0, 0, 0], [0, 0], GIVEN), says: '念完一共花了 32 拍' },
      { why: '只放一块隔板', work: as([1, 0, 0], [0, 0], GIVEN), says: '念完一共花了 25 拍' },
      { why: '隔板放齐，旁路没接', work: as(ALL, [0, 0], GIVEN), says: 'MOV R1,R0 需要的 R0 还没存进寄存器' },
      { why: '只接「递给后一条」，先后没动', work: as(ALL, [1, 0], GIVEN), says: 'ADD R1,R0 需要的 R0 还没存进寄存器' },
      { why: '只接「递给隔一条」，先后没动', work: as(ALL, [0, 1], GIVEN), says: 'MOV R1,R0 需要的 R0 还没存进寄存器' },
      { why: '还没加完就报出去', work: as(ALL, [1, 1], [0, 1, 3, 2, 4, 5, 6, 7]), says: '先后顺序排错了' },
      { why: '不接旁路，四拍全拿来等', work: as(ALL, [0, 0], [0, -1, -2, 1, -3, -4, 2, 3, 4, 5, 6, 7]), says: 'OUT R1 需要的 R1 还没存进寄存器' },
    ],
    unlocks: null,
    hints: [
      '算出来的数要等写回那一拍过完才会放进寄存器。紧跟着的后一条、以及隔一条的指令，去寄存器里拿都太早了，必须走旁路直接从前面递过来。',
      '先后顺序不动、两根旁路都接上，结果就全对了，只是多用了一个零件。想省掉一根，就别让任何指令碰上它负责的那种间隔：挪一挪先后，不行再等一拍。',
      '两块板子的活儿互不相干，不必等一块全做完才摸下一块。如果只留「递给隔一条」，就不能有指令等着紧挨着前一条刚算的数。那两块板的指令该怎么排？',
      '试着先各自读一个数进来。当第一块板还没来得及把数存进寄存器时，第二块板正好占住下一拍，这样就把两条有依赖的指令隔开了。',
      '把两块板的四条指令各写成一列，横着按行读下去。两条 IN 后面跟着两条 MOV，接下来该轮到哪两条？',
      '保留三处隔板和「递给隔一条」这条旁路。让两块板子的指令交错执行，依次各做一次 IN、MOV、ADD、OUT，每块板内部原本的先后顺序不变。'
    ],
    tutorial: [
      { text: '这张图里，一行是一条指令，从前往后一格就是一拍。现在每条指令都要等前一条把四道工序做完才能开始，所以一共要花 32 拍。', target: 'row:0', until: 'next' },
      { text: '先在取指和译码之间放一块隔板：这样前一条刚去译码，后一条就能立刻进来取指了。', target: 'cut:0', until: 'work:cut:0' },
      { text: '再把另外两道缝隙也放上隔板，让四道工序各自同时干活。', target: 'stations', until: 'work:cuts' },
      { text: '现在只要 11 拍了，可是红格拿错了数。MOV R1,R0 在译码时就去读 R0，这时新数还没写回寄存器。', target: 'row:1', until: 'next' },
      { text: '接上「递给后一条」的旁路：写回工序手里的数，可以直接顺手递给正在执行的那一条指令。', target: 'by:0', until: 'work:by:0' },
      { text: '不过每块板子还剩下一条是红的。点一下那条红指令，看看它差的是谁算出来的数。', target: 'row:2', until: 'next', keep: ['strip'] },
      { text: '怎么补由你决定：再接一根旁路、让它等一拍，或者挪动指令的先后。没有红格了就点「运行测试」。', target: 'run', until: 'ran' },
    ],
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
