/* SPICE：静电纪元 — level can-4: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['can-4']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §2.4. New part: the zener diode, used backwards, holds 5.1 V while the battery runs
 * down from 9 to 6 V under a 1 kΩ load. Par 2 parts / 130 mW: 150 Ω and the zener (125 mW). The step hint 3 leaves is
 * the arithmetic of the resistor at 6 V. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, curve, series, E6 } = SPICE._lv;

  const an = { type: 'dc', sweep: 'BAT', from: 6, to: 9, step: 0.25 };
  const P = (r) => [comp('R1', 'R', 380, 200, r), comp('D1', 'DZ', 600, 410)];
  const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.K', 'D1.A-GND.P'];

  SPICE._levelDefs.push(level({
    id: 'can-4', tier: 'can', num: 4,
    title: '稳压管',
    goal: '电池 BAT 新时 9 V、旧时 6 V。调谐板接在 OUT 上，不管电池新旧，OUT 都要留在 4.95–5.25 V 之间。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R', 'D', 'DZ'],
    sources: { BAT: { dc: 9 } }, analysis: an,
    loadName: '调谐板', loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], plot: { min: 3, max: 7, also: ['BAT'] },
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: series(E6, 10, 1e3) }, defaults: { R: 470 },
    tests: curve(an, 'OUT', () => [4.95, 5.25]),
    solution: circuit(P(150), ref),
    par: { parts: 2, power: 130e-3 },
    wrong: [
      { why: '稳压管直接跨在电池上：没有电阻挡着，等于短路', circuit: circuit(P(150).slice(1), ['IN:BAT.P-OUT:OUT.P', 'OUT:OUT.P-D1.K', 'D1.A-GND.P']) },
      { why: '稳压管放反了：它像普通二极管一样把 OUT 压在 0.7 V', circuit: circuit(P(150), ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.A', 'D1.K-GND.P']) },
      { why: '电阻太大：电池新的时候还行，掉到 7 V 就喂不饱调谐板', circuit: circuit(P(470), ref) },
      { why: '用两个电阻分压：电池掉多少，OUT 就跟着掉多少', circuit: circuit([comp('R1', 'R', 380, 200, 100), comp('R2', 'R', 600, 410, 150)], ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P']) },
      { why: '稳压管串在路上：OUT 总比电池低 5.1 V', circuit: circuit([comp('D1', 'DZ', 400, 220)], ['IN:BAT.P-D1.K', 'D1.A-OUT:OUT.P']) },
    ],
    unlocks: 'NPN',
    hints: [
      '稳压管要反过来接才能稳压：K 端接电压高的一头，A 端接地 GND。只要电压超过 5.1 V，它就会放一部分电流流过去，把多出来的电压牢牢压住。',
      '不能把稳压管直接跨接在电池两端，前面必须串一只电阻，让电池多出来的电压都落在电阻上。输出 OUT 就接在电阻和稳压管相连的那个节点上。',
      '最吃紧的情况是电池只剩 6 V 的时候：这时电阻两端只有 0.9 V 可用，而调谐板照样要吃掉 5 mA 电流。算算这只电阻最大能取多少？再大的话稳压管就没电可压了。',
      '让 BAT 先经过一只 150 Ω 电阻接到 OUT，再把稳压管反着接，K 端接 OUT，A 端接地。接好后把电池从 9 V 调到 6 V，看看输出是不是还能稳在 5 V 左右。',
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
