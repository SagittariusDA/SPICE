/* SPICE：静电纪元 — level vhdl-2: puzzle data (stage 'vhdl', task 'states'; docs/DESIGN-v19-vhdl.md §5.2).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json. Data only, safe under Node.
 * New idea: two state machines work at the same time and read each other. Outputs hang on the state alone (Moore).
 * Par 6 / 8: 3 + 3 states instead of the 9 of one flat machine; 8 arrows: one for each move that is ever made. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // a state: what it draws, then up to two arrows: when (near, away, always, or a state of the other machine), where to
  const st = (v, c1, t1, c2, t2) => ({ f: 'state', v, c1: c1 == null ? null : c1, t1: t1 == null ? null : t1, c2: c2 == null ? null : c2, t2: t2 == null ? null : t2 });
  const noise = [st(0, 'always', 1), st(0, 'always', 2), st(1, 'always', 0)];
  const lamp = [st(2, 'near', 1), st(1, 'near', 2, 'B2', 0), st(0, 'near', 2, 'B2', 1)];
  // the same in one machine: nine states, base 2 1 0 times the three beats of the noise
  const flat = [];
  for (let b = 2; b >= 0; b--) for (let p = 0; p < 3; p++) {
    const at = (base, phase) => (2 - base) * 3 + phase, down = at(Math.max(0, b - 1), (p + 1) % 3), stay = at(p === 2 ? Math.min(2, b + 1) : b, (p + 1) % 3);
    flat.push(st(b + (p === 2 ? 1 : 0), 'near', down, 'away', stay));
  }

  SPICE._levelDefs.push(level({
    id: 'vhdl-2', tier: 'vhdl', num: 2,
    title: '它们同时干活',
    goal: '耗电等于底数加噪声。噪声每三拍冒一次 1。底数从 2 起，巡逻机在时每拍减 1 到 0，走后每冒一次加 1 到 2。',
    mode: 'stage', stage: 'vhdl', task: 'states',
    // near: is the patrol there in this beat; what the grid should see follows from the rule of the goal
    tests: [
      { name: '一直没来', near: '000000000000' },
      { name: '来了不走', near: '001111111111' },
      { name: '路过', near: '011000000000' },
      { name: '杀个回马枪', near: '000110001100' }],
    start: { A: [st(2)], B: [st(0)] },
    solution: { A: lamp, B: noise },
    par: { size: 6, speed: 8 },
    wrong: [
      { why: '开局原样：不冒噪声', work: { A: [st(2)], B: [st(0)] }, says: '“一直没来”第 3 拍' },
      { why: '噪声两拍一冒', work: { A: lamp.map((s) => Object.assign({}, s, { c2: s.c2 && 'B1' })), B: [st(0, 'always', 1), st(1, 'always', 0)] }, says: '“一直没来”第 2 拍' },
      { why: '一开始就冒', work: { A: lamp, B: [st(1, 'always', 1), st(0, 'always', 2), st(0, 'always', 0)] }, says: '“一直没来”第 1 拍' },
      { why: '巡逻机一来，2 直接掉到 0', work: { A: [st(2, 'near', 1), st(0, 'away', 0)], B: noise }, says: '“来了不走”第 4 拍' },
      { why: '最低那个状态没防着：巡逻机还在，一冒就往上走', work: { A: [st(2, 'near', 1), st(1, 'near', 2, 'B2', 0), st(0, 'B2', 1)], B: noise }, says: '“来了不走”第 7 拍' },
      { why: '往上走不等噪声', work: { A: [st(2, 'near', 1), st(1, 'near', 2, 'away', 0), st(0, 'away', 1)], B: noise }, says: '“路过”第' },
      { why: '先看噪声，再看巡逻机', work: { A: [st(2, 'near', 1), st(1, 'B2', 0, 'near', 2), st(0, 'near', 2, 'B2', 1)], B: noise }, says: '耗电应该是' },
      { why: '箭头只填了一半', work: { A: [st(2, 'near', null)], B: noise }, says: '只填了一半' },
    ],
    second: [
      { why: '原地不动也写成箭头', work: { A: [st(2, 'near', 1, 'away', 0), lamp[1], lamp[2]], B: noise }, stars: 2 },
      { why: '全塞进一台机器：九个状态', work: { A: flat, B: [st(0)] }, stars: 1 },
    ],
    hints: [
      '题目其实讲了两件事：一件是每三拍冒一次噪声且从不停，另一件是看巡逻机的脸色。全塞进一台机器要九个状态，分给两台让它们一起走就简单多了。',
      '乙机只管冒噪声：三个状态围成一圈，只有最后一个状态耗电为 1。甲机也有三个状态，耗电分别是 2、1、0，巡逻机来了就往下走一个；没画箭头就表示原地不动。',
      '底数往上走得等冒噪声的那一拍。甲机看得见乙机站在哪里，所以条件里可以直接写乙机的状态。耗电 0 的那个状态还缺一条：要是巡逻机还在又赶上冒噪声，该怎么办？',
      '先只看乙机，排成 B0、B1、B2 再回到 B0，三个状态的耗电依次填 0、0、1。记住别让巡逻机打断这个三拍的圈。',
      '甲机写两条条件时，先检查巡逻机在不在，再检查 B2。底数降到 0 之后如果两件事同时发生，先写的那条条件必须把它留在 0。',
      '甲机的 A0、A1、A2 分别输出耗电 2、1、0；巡逻机在时逐级降到底并保持在 0，不在时遇到乙机到 B2 就升一级，最高升到 2。乙机每三拍循环一次。'
    ],
    tutorial: [
      { text: '每一行是一个状态，写着耗多少电、遇到什么条件就去哪个状态。两条都成立，走前一条。都不成立，就留在原地。', target: 'row:A.0', until: 'next' },
      { text: '乙机负责发出噪声，每三拍来一次，需要三个状态。点「＋」再加两个。', target: 'add:B.state', until: 'work:three' },
      { text: '只有冒出噪声的那一拍耗电 1。把最后一个状态的耗电改成 1。', target: 'cell:B.2.v', until: 'work:burst' },
      { text: '乙机谁也不看，一拍走一步：三行的条件都选「总是」。', target: 'cell:B.0.c1', until: 'work:ring' },
      { text: '甲机和乙机两台状态机听同一个时钟，时钟一跳，两台同时往前走，谁也不等谁。', target: 'block:B', until: 'next' },
      { text: '把这两台机器各自算出来的耗电加起来，才是电网表上真正看到的读数。', target: 'pic', until: 'next' },
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
