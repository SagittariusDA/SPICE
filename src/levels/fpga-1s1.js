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
    goal: '同一套接线填两张表：表决器至少两票时亮，比较器在 ABCD 不小于 6 时亮。B 比别的输入晚到 3 ns。',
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
      '先把这四张票当成四个人的手来看。至于具体是哪几个人举手并不重要，先数一数一共有几只手举着。',
      '换到同一格里的比较器时，就不能再只数几只手了。这时候 A 代表 8，B 代表 4，C 代表 2，D 代表 1。',
      '要是两张表都填对了，运行起来却太慢，就沿着 B 走一遍看看。来得晚的信号，最好少穿过几层选择器。'
    ]
  }));
})(typeof globalThis !== 'undefined' ? globalThis : this);
