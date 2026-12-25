/* SPICE — fpga-1s2 · 正好一对 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const tests = ['vote', 'cmp'].flatMap(pic => Array.from({ length: 16 }, (_, n) => {
    const A = n >> 3, B = (n >> 2) & 1, C = (n >> 1) & 1, D = n & 1;
    const Y = pic === 'vote' ? A + B + C + D === 2 : n >= 4 && n <= 11;
    return { pic, n, in: { A, B, C, D }, out: { Y: +Y } };
  }));
  SPICE._levelDefs.push(level({
    id: 'fpga-1s2', tier: 'fpga', num: 1.2, parent: 'fpga-1', side: 2,
    title: '正好一对',
    goal: '表决器只在恰好两票时亮。比较器在 4 到 11 之间亮，包含两端。第 3、12 格卡在 1，C 晚到 3 ns，B 晚到 2 ns。',
    mode: 'stage', stage: 'fabric',
    chip: {
      type: 'table',
      inputs: ['A', 'B', 'C', 'D'],
      home: ['A', 'B', 'C', 'D'],
      pics: ['vote', 'cmp'],
      job: 'pair',
      late: { B: 2, C: 3 },
      stuck: { "3": 1, "12": 1 },
      rules: { vote: "Y <= '1' when votes = 2 else '0';", cmp: "Y <= '1' when N >= 4 and N <= 11 else '0';" }
    },
    tests: tests,
    start: { lines: ['A', 'B', 'C', 'D'], vote: '0000000000000000', cmp: '0000000000000000' },
    par: { size: 2, speed: 4 },
    solution: { lines: ['C', 'B', 'A', 'D'], vote: '0001011001101000', cmp: '0011110000111100' },
    wrong: [
      { why: '漏了一种投票组合', work: { lines: ['C', 'B', 'A', 'D'], vote: '0001001001101000', cmp: '0011110000111100' } },
      { why: '比较范围多出或少掉一格', work: { lines: ['C', 'B', 'A', 'D'], vote: '0001011001101000', cmp: '0011110010111100' } },
      { why: '没有绕开烧坏的格子', work: { lines: ['A', 'B', 'C', 'D'], vote: '0001011001101000', cmp: '0000111111110000' } }
    ],
    hints: [
      '先别急着填满。把两个坏格对应的票数和货号分别写出来。',
      '两格都得同时符合两张表。交换输入线不会改变一格里有几票，却会改变它代表的数。',
      '把货号写成四位，比较 3 和 4，再比较 11 和 12。选好能把坏格挪进范围的线序，再检查迟到的信号。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
