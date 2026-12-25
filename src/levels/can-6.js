/* SPICE：静电纪元 — level can-6: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['can-6']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §2.6. The tier's boss: the inverter of tier 1 in volts. It has to switch in the very
 * middle, so the PMOS must make up for its weaker carriers with width. VDD (5 V) is on the board. Par 2 parts / 170 µW:
 * PMOS 25 µm over NMOS 10 µm (101 µW). It unlocks INV, the gate of the later tiers as a real part. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, curve } = SPICE._lv;

  const an = { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 0.25 };
  const P = (p, n) => [comp('M1', 'PMOS', 520, 190, p), comp('M2', 'NMOS', 520, 410, n)];
  const ref = ['M1.S-VDD.P', 'M1.G-IN:IN.P', 'M1.D-OUT:OUT.P', 'M2.D-OUT:OUT.P', 'M2.G-IN:IN.P', 'M2.S-GND.P'];

  SPICE._levelDefs.push(level({
    id: 'can-6', tier: 'can', num: 6,
    title: '翻转点',
    goal: '造一只在正中间翻的反相器：IN 到 2.25 V 为止，OUT 都高于 4 V；从 2.75 V 起，OUT 都低于 1 V。',
    mode: 'analog', rails: true,
    inputs: ['IN'], outputs: ['OUT'], plot: { min: 0, max: 5, also: ['IN'] }, palette: ['NMOS', 'PMOS', 'R'],
    sources: { IN: { dc: 0 } }, analysis: an,
    layout: ioLayout(['IN'], [300], ['OUT'], [300]),
    values: { NMOS: [10e-6, 16e-6, 25e-6, 40e-6, 63e-6, 100e-6], PMOS: [10e-6, 16e-6, 25e-6, 40e-6, 63e-6, 100e-6], R: [1e3, 4.7e3, 10e3, 47e3, 100e3, 470e3] }, defaults: { NMOS: 25e-6, PMOS: 25e-6, R: 10e3 },
    tests: curve(an, 'OUT', (x) => (x < 2.4 ? [4, 5.05] : x > 2.6 ? [-0.05, 1] : null)),
    solution: circuit(P(25e-6, 10e-6), ref),
    par: { parts: 2, power: 170e-6 },
    wrong: [
      { why: '两只管子一样宽：NMOS 力气大，2.1 V 就翻了', circuit: circuit(P(25e-6, 25e-6), ref) },
      { why: 'NMOS 更宽：翻得更早', circuit: circuit(P(10e-6, 25e-6), ref) },
      { why: 'PMOS 加宽过了头：要到 2.9 V 才翻', circuit: circuit(P(100e-6, 10e-6), ref) },
      { why: '照「N 管下拉」用电阻代替 PMOS：线是斜坡，不是台阶', circuit: circuit([comp('R1', 'R', 520, 190, 47e3), comp('M1', 'NMOS', 520, 410, 10e-6)], ['R1.1-VDD.P', 'R1.2-OUT:OUT.P', 'M1.D-OUT:OUT.P', 'M1.G-IN:IN.P', 'M1.S-GND.P']) },
    ],
    unlocks: 'INV',
    hints: [
      'IN 往上升，NMOS 越拉越狠，PMOS 越来越松。两边力气一样大的那一刻，OUT 就翻过去。一样宽的两只管子，翻得太早。',
      '管子越宽，力气越大。同样宽度，PMOS 的力气只有 NMOS 的五分之二：它天生吃亏，得靠宽度补回来。',
      '要让两只管子在 2.5 V 势均力敌，PMOS 该是 NMOS 的几倍宽？比例对的搭配有好几对；翻转的一瞬间两只都通，管子越窄，漏掉的电越少。',
      '把两只管子的栅极都接 IN，漏极都接 OUT。输入调到 2.5 V。如果 OUT 已经很低，拉高的那一边还不够强。',
      '先选一只 10 µm 宽的 NMOS。PMOS 得选多宽，打个四折以后才抵得上这 10 µm？',
      'PMOS 接 VDD，宽 25 µm。NMOS 接地，宽 10 µm。两个漏极连到 OUT，两只栅极共用 IN。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
