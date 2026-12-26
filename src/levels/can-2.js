/* SPICE：静电纪元 — level can-2: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['can-2']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §2.2. The board of can-1 with something hanging on it: LOAD draws a current from
 * OUT that grows line by line, so the divider has to be stiff, and stiffness costs power. Par 2 parts / 125 mW: 680 over
 * 330 (82 mW); 470 over 220 also earns ★★★. The step hint 3 leaves is how large the pair may be. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, curve, series, E6 } = SPICE._lv;

  const an = { type: 'dc', sweep: 'LOAD', from: 0, to: 1.2e-3, step: 0.1e-3 };
  const R = (a, b) => [comp('R1', 'R', 500, 190, a), comp('R2', 'R', 500, 410, b)];
  const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];

  SPICE._levelDefs.push(level({
    id: 'can-2', tier: 'can', num: 2,
    title: '带上负载',
    goal: 'OUT 后面接着一排灯。灯一盏盏点亮、电流从 0 涨到 1.2 mA 时，OUT 要一直保持在 2.6–3.4 V 之间。',
    mode: 'analog', rails: 'gnd',
    inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
    sources: { BAT: { dc: 9 }, LOAD: { i: 'OUT', dc: 0 } }, analysis: an, sweepLabel: '负载电流', loadName: '灯',
    loads: [{ type: 'I', id: 'ILOAD', a: 'OUT', b: '0', src: 'LOAD' }, { type: 'D', id: 'DLOAD', a: '0', b: 'OUT' }],
    layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
    values: { R: series(E6, 100, 10e3) }, defaults: { R: 10e3 },
    tests: curve(an, 'OUT', () => [2.6, 3.4]),
    solution: circuit(R(680, 330), ref),
    par: { parts: 2, power: 125e-3 },
    wrong: [
      { why: '照「分压器」那样用大电阻：灯一亮，OUT 就垮了', circuit: circuit(R(10e3, 4.7e3), ref) },
      { why: '电阻还是偏大：灯全亮时掉出带子', circuit: circuit(R(1e3, 470), ref) },
      { why: '只串一个电阻：灯不亮时 OUT 是 9 V', circuit: circuit(R(4.7e3, 330).slice(0, 1), ref.slice(0, 2)) },
      { why: '两个电阻放反了：OUT 太高', circuit: circuit(R(330, 680), ref) },
    ],
    unlocks: 'D',
    hints: [
      '灯要从 OUT 取走电流，这股电流也得先流过接 BAT 的那只电阻。流过的电流变大了，那只电阻两端分走的电压也跟着变大，OUT 就会往下掉。',
      '两只电阻的阻值越小，灯电流造成的压降就越少。保持和「分压器」相同的比例，把两只电阻一起往小调，打印纸上的铅笔线就会慢慢变平。',
      '不过电阻越小，从电池直接白白流向 GND 的电流也就越大。铅笔线不用完全放平，试着从最小的阻值往回调，调到哪一档还稳稳留在绿色带子里呢？',
      '在 BAT 和 OUT 之间接 680 Ω 的电阻，在 OUT 和地之间接 330 Ω 的电阻。这样把负载推到 1.2 mA 时，输出电压依然稳稳落在要求的范围里。',
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
