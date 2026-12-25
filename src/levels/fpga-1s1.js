/* SPICE — fpga-1s1 · 只等两票 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE;
  const { level } = SPICE._lv;
  const tests = ['vote', 'cmp'].flatMap(pic => Array.from({ length: 16 }, (_, n) => {
    const A = n >> 3, B = (n >> 2) & 1, C = (n >> 1) & 1, D = n & 1;
    const Y = pic === 'vote' ? A + B + C + D >= 2 : n >= 6;
    return { pic, n, in: { A, B, C, D }, out: { Y: +Y } };
  }));
  SPICE._levelDefs.push(level({
    id: 'fpga-1s1', tier: 'fpga', num: 1.1, parent: 'fpga-1', side: 1,
    title: '只等两票',
    goal: '同一套线填两张表。表决器至少两票时亮，比较器在 ABCD 不小于 6 时亮。B 比其他输入晚到 3 ns。',
    mode: 'stage', stage: 'fabric',
    chip: {
      type: 'table',
      inputs: ['A', 'B', 'C', 'D'],
      home: ['A', 'B', 'C', 'D'],
      pics: ['vote', 'cmp'],
      job: 'quorum',
      late: { B: 3 },
      stuck: {  },
      rules: { vote: "Y <= '1' when votes >= 2 else '0';", cmp: "Y <= '1' when N >= 6 else '0';" }
    },
    tests: tests,
    start: { lines: ['A', 'B', 'C', 'D'], vote: '0000000000000000', cmp: '0000000000000000' },
    par: { size: 2, speed: 4 },
    solution: { lines: ['B', 'A', 'C', 'D'], vote: '0001011101111111', cmp: '0000111100111111' },
    wrong: [
      { why: '漏了一种投票组合', work: { lines: ['B', 'A', 'C', 'D'], vote: '0001001101111111', cmp: '0000111100111111' } },
      { why: '比较范围多出或少掉一格', work: { lines: ['B', 'A', 'C', 'D'], vote: '0001011101111111', cmp: '0000111110111111' } }
    ],
    hints: [
      '先把四张票看成四个人的手。有哪些人举手并不重要，先数有几只。',
      '同一格换到比较器时就不能再数手了。A 管 8，B 管 4，C 管 2，D 管 1。',
      '两张表都过了却太慢，沿 B 走一遍。晚来的信号最好少走几层选择器。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
