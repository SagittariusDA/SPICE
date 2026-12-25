/* SPICE：静电纪元 — level can-3: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['can-3']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §2.3. New part: the diode. Two supplies feed one output without fighting: whoever is
 * higher wins, 0.7 V below. Par 2 parts / 40 mW: one diode for each supply; the step hint 3 leaves is the battery's own. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, curve } = SPICE._lv;

  const an = { type: 'dc', sweep: 'GRID', from: 0, to: 9, step: 0.5 };
  const D = [comp('D1', 'D', 500, 200), comp('D2', 'D', 500, 400)];
  const ref = ['IN:GRID.P-D1.A', 'IN:BAT.P-D2.A', 'D1.K-OUT:OUT.P', 'D2.K-OUT:OUT.P'];

  SPICE._levelDefs.push(level({
    id: 'can-3', tier: 'can', num: 3,
    title: '谁高听谁的',
    goal: '电网 GRID 从 0 升回 9 V，电池 BAT 一直是 6 V。谁高就由谁供电，OUT 只比它低约 0.7 V。',
    mode: 'analog', rails: 'gnd',
    inputs: ['GRID', 'BAT'], outputs: ['OUT'], palette: ['R', 'D'],
    sources: { GRID: { dc: 9 }, BAT: { dc: 6 } }, analysis: an,
    loadName: '收音机', loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }], plot: { min: 3, max: 9, also: ['GRID', 'BAT'] },
    layout: ioLayout(['GRID', 'BAT'], [200, 400], ['OUT'], [300]),
    values: { R: [330, 1e3, 3.3e3, 10e3] }, defaults: { R: 1e3 },
    tests: curve(an, 'OUT', (x) => [Math.max(x, 6) - 0.9, Math.max(x, 6) - 0.5]),
    solution: circuit(D, ref),
    par: { parts: 2, power: 40e-3 },
    wrong: [
      { why: '两个电源直接接在一起：短路', circuit: circuit([], ['IN:GRID.P-OUT:OUT.P', 'IN:BAT.P-OUT:OUT.P']) },
      { why: '用两个电阻合在一起：OUT 是两边的平均，谁高也不算数', circuit: circuit([comp('R1', 'R', 400, 200, 330), comp('R2', 'R', 400, 400, 330)], ['IN:GRID.P-R1.1', 'IN:BAT.P-R2.1', 'R1.2-OUT:OUT.P', 'R2.2-OUT:OUT.P']) },
      { why: '电池直接接 OUT：电网再高，OUT 也被按在 6 V', circuit: circuit(D.slice(0, 1), ['IN:GRID.P-D1.A', 'D1.K-OUT:OUT.P', 'IN:BAT.P-OUT:OUT.P']) },
      { why: '只有电网那一只二极管：电网一停，没人接班', circuit: circuit(D.slice(0, 1), ['IN:GRID.P-D1.A', 'D1.K-OUT:OUT.P']) },
      { why: '电池那只二极管放反了', circuit: circuit(D, ['IN:GRID.P-D1.A', 'IN:BAT.P-D2.K', 'D1.K-OUT:OUT.P', 'D2.A-OUT:OUT.P']) },
    ],
    unlocks: 'DZ',
    hints: [
      '二极管是单行道：A 比 K 高出约 0.7 V，电流才过得去；反过来就堵死。两个电源直接接在一起，会互相顶着短路。',
      '先让 GRID 经过一只二极管通到 OUT：电网高的时候已经对了。电网掉到 0，这只二极管就堵住，OUT 也不会倒流回电网。',
      '电网停了，OUT 跟着掉到 0，得由电池接班。可电池直接接上 OUT，电网再高，OUT 也被按在 6 V。电池和 OUT 之间缺什么？',
      '两只二极管的 A 分别接 GRID 和 BAT，两个 K 都接到 OUT。哪边电压高，哪边就供电，另一只会挡住回流。',
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
