/* SPICE：静电纪元 — level can-5: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['can-5']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §2.5. New part: the bipolar transistor as an emitter follower: the 5.1 V point of
 * can-4 only feeds the base, the load of 5 … 50 mA comes from the battery through C and E. Par 3 parts / 265 mW:
 * 4.7 k, zener, NPN (253 mW). The step hint 3 leaves is what the base is tied to. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, curve, series, E6 } = SPICE._lv;

  const an = { type: 'dc', sweep: 'LOAD', from: 5e-3, to: 50e-3, step: 2.5e-3 };
  const P = (r) => [comp('R1', 'R', 360, 180, r), comp('D1', 'DZ', 360, 420), comp('Q1', 'NPN', 640, 300)];
  const ref = ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P'];

  SPICE._levelDefs.push(level({
    id: 'can-5', tier: 'can', num: 5,
    title: '小电流管大电流',
    goal: '收音机放大了音量，放大板的电流从 5 mA 涨到 50 mA。电池是 9 V，OUT 要始终留在 4.2–4.7 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R', 'D', 'DZ', 'NPN'],
    sources: { BAT: { dc: 9 }, LOAD: { i: 'OUT', dc: 0 } }, analysis: an, sweepLabel: '负载电流', loadName: '放大板',
    loads: [{ type: 'I', id: 'ILOAD', a: 'OUT', b: '0', src: 'LOAD' }, { type: 'D', id: 'DLOAD', a: '0', b: 'OUT' }], plot: { min: 0, max: 6 },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: series(E6, 100, 10e3) }, defaults: { R: 1e3 },
    tests: curve(an, 'OUT', () => [4.2, 4.7]),
    solution: circuit(P(4.7e3), ref),
    par: { parts: 3, power: 265e-3 },
    wrong: [
      { why: '照「稳压管」那一关，不用三极管：本关最小的 100 Ω 也只喂得起 39 mA，而且 OUT 偏高', circuit: circuit(P(100).slice(0, 2), ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-OUT:OUT.P']) },
      { why: '基极直接接电池：OUT 只比 9 V 低 0.7 V', circuit: circuit([comp('Q1', 'NPN', 640, 300)], ['IN:BAT.P-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P']) },
      { why: 'C 和 E 接反了：放大的本事几乎没了', circuit: circuit(P(4.7e3), ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.E', 'Q1.C-OUT:OUT.P']) },
      { why: '电阻太大：连基极那一小份也喂不饱', circuit: circuit(P(10e3), ref) },
      { why: 'OUT 接在稳压管上，三极管空着 E', circuit: circuit(P(4.7e3), ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.C', 'R1.2-OUT:OUT.P']) },
    ],
    hints: [
      '放大板要 50 mA，靠电阻硬喂太费电。三极管能放大电流：基极 B 进一份，集电极 C 就放过一百份，都从发射极 E 流出去。',
      '先用电阻和稳压管定出 5.1 V 的一个点。这个点只出得起一点点电流，千万别拿它直接喂放大板。大电流走另一条路：C 接电池，E 接 OUT。',
      '三极管导通时，E 总比 B 低 0.7 V 左右。OUT 要在 4.2–4.7 V，B 该待在几伏？接好以后把电阻往大调：基极只要那一小份。',
      '先只看稳压管。带横杠的 K 脚接基极所在的点，A 脚接地。接反了，基极连 1 V 都到不了。',
      '把负载调到 50 mA 再挑电阻。基极大约要 0.5 mA，电阻还得给稳压管留一点。试着算算 3.9 V 除以 4.7 kΩ。',
      'BAT 经 4.7 kΩ 电阻接基极和稳压管的 K，稳压管的 A 接地。NPN 的集电极接 BAT，发射极接 OUT。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
