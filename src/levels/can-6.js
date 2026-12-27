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
    goal: '做出一只翻转点居中的反相器。IN 不超过 2.25 V 时，OUT 至少为 4 V。IN 从 2.75 V 起，OUT 不超过 1 V。',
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
      'IN 往上升的时候，NMOS 拉低的力气越来越大，PMOS 拉高的力气越来越小，两边势均力敌的那一刻输出 OUT 就翻转了。如果两只管子一样宽，翻转点就会偏早。',
      '晶体管越宽，电流力气就越大。在同样的宽度下，PMOS 的力气只有 NMOS 的五分之二：它天生吃点亏，需要靠做得更宽来补回来。',
      '想让两只管子在 2.5 V 势均力敌，PMOS 该做到 NMOS 的几倍宽呢？比例对的组合有好几对；翻转瞬间两只管子会同时导通，管子越窄漏掉的电就越少。',
      '把两只管子的栅极都接到 IN，两个漏极都接到 OUT。然后把输入调到 2.5 V 看看，如果这时候 OUT 已经很低了，就说明负责拉高的那一边力气还不够。',
      '不妨先选一只 10 µm 宽的 NMOS。那么 PMOS 需要选多宽，打个四折之后力气才刚好抵得上这 10 µm 呢？',
      '把 PMOS 接在 VDD 上，宽度选 25 µm；把 NMOS 接在地 GND 上，宽度选 10 µm。两个漏极一起连到 OUT，两只栅极都接到 IN，翻转点就能落在正中间。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
