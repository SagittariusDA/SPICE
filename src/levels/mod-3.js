/* SPICE：静电纪元 — level mod-3: puzzle data (stage 'kernel', machine 'blit'). Story text: text/story.zh-CN.json, levels['mod-3'].
 * Design: docs/DESIGN-v22-mod.md §3.3. New idea: a mover of blocks beside the processor. One command moves a whole rectangle, line
 * after line from the top; laid over its own source, three rows down, it repeats the pattern. That brings seven commands to five.
 * Par 5 commands / 46 beats. A line drawn or cleared costs one beat, a line moved two (read, then write), a command one more. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;
  const fill = (x, y, w, h) => ({ op: 'fill', x, y, w, h }), clear = (x, y, w, h) => ({ op: 'clear', x, y, w, h }), copy = (x, y, w, h, X, Y) => ({ op: 'copy', x, y, w, h, X, Y });
  const test1 = '##.####.##.##...', test2 = '###.##.####.##..', dark = '................';   // two lines of the kernel's self test
  const walls = '....#......#....', cell = '....#.####.#....', full = '....########....';
  const bars = [6, 9, 12, 15].map((y) => [6, y, 4, 2]);

  SPICE._levelDefs.push(level({
    id: 'mod-3', tier: 'mod', num: 3,
    title: '我们的第一块大屏',
    goal: '用画、擦、搬三种命令，照着暗影底图拼出一颗电池图标，一点不差。头两行是内核自检行，绝对碰不得。',
    mode: 'stage', stage: 'kernel', machine: 'blit',
    inputs: [], outputs: [], palette: [], tests: [],
    guard: 2,
    boot: [test1, test2].concat(Array.from({ length: 18 }, () => dark)),
    want: [test1, test2, dark, '.......##.......', full, walls, cell, cell, walls, cell, cell, walls, cell, cell, walls, cell, cell, walls, full, dark],
    parts: [['cap', [7, 3, 2, 1]], ['bars'].concat(bars), ['gaps', [5, 5, 6, 13]], ['shell', [4, 4, 8, 15]], ['out']],
    start: { ops: [fill(7, 3, 2, 1)] },
    solution: { ops: [fill(7, 3, 2, 1), fill(4, 4, 8, 15), clear(5, 5, 6, 3), fill(6, 6, 4, 2), copy(4, 5, 8, 10, 4, 8)] },
    par: { size: 5, speed: 46 },
    wrong: [
      { why: '只有外壳，里面没擦', fail: 'over', work: { ops: [fill(7, 3, 2, 1), fill(4, 4, 8, 15)] } },
      { why: '多搬了一行，底边被盖出两个缺口', fail: 'miss', work: { ops: [fill(7, 3, 2, 1), fill(4, 4, 8, 15), clear(5, 5, 6, 3), fill(6, 6, 4, 2), copy(4, 5, 8, 11, 4, 8)] } },
      { why: '只搬三行：第三格往后还是实心的', fail: 'over', work: { ops: [fill(7, 3, 2, 1), fill(4, 4, 8, 15), clear(5, 5, 6, 3), fill(6, 6, 4, 2), copy(4, 5, 8, 3, 4, 8)] } },
      { why: '往后错两行搬：格子连成了一条', fail: 'over', work: { ops: [fill(7, 3, 2, 1), fill(4, 4, 8, 15), clear(5, 5, 6, 13), fill(6, 6, 4, 2), copy(6, 6, 4, 9, 6, 8)] } },
      { why: '一上来就清屏，擦到了内核的自检行', fail: 'guard', work: { ops: [clear(0, 0, 16, 20), fill(4, 4, 8, 15)] } }
    ],
    unlocks: null,
    tutorial: [
      { text: '点带＋的命令，再拖出方块或点两个对角。', target: 'px', until: 'next' },
      { text: '「搬」要两头。先点「从」框好一块，再点「到」，在屏幕上点新位置。', target: 'add:copy', until: 'next' },
    ],
    hints: [
      '先画出一整块实心方块，再把里面擦空，电池的外壳就有了。里面的四格电量长得一模一样，用不着一格一格重复画。',
      '「搬」命令是从头一行往后一行一行执行的，所以刚写下去的行，后面紧接着还能再读到。第一格画好以后往后错开三行搬，一条命令就能铺完剩下的几格。',
      '其实外壳里面不用全擦空：可以先只擦头三行，画好第一格电量，再连着两边的外壳一起往后错开三行搬。这一条要设多高，才铺得满里面又不盖掉底边？',
      '电池主体从坐标 (4, 4) 开始，宽 8、高 15，先把这一整块画实。两边各留出一列当外壳，擦掉里面最先用到的那三行。',
      '搬的时候把左右两边的外壳也一起带上。从第 5 行往第 8 行搬，最后一直要写到第 17 行，数一数连头带尾一共是多少行？',
      '先画出电池头和整个外壳，再擦出 6 × 3 的空位，画好 4 × 2 的第一格电量。最后从 (4, 5) 搬运 8 × 10 到 (4, 8)，就能铺满全部四格。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
