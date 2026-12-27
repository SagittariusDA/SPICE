/* SPICE：静电纪元 — level spi-3: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['spi-3']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §3.4. New idea: a loop that cannot come to rest, and the measured lines under the
 * strip (period, high, low) in the place of a band. Two gates in a ring were seq-1's memory; an odd number is an
 * oscillator. Par 5 parts / 6.5 mW: five inverters (6.1 mW, 494 ns). */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, wave } = SPICE._lv;

  const an = { type: 'tran', step: 0.05e-6, stop: 2e-6, hmax: 0.01e-6 };
  const at = [[220, 180], [420, 180], [620, 180], [320, 420], [560, 420], [760, 420], [160, 420], [800, 180]];
  const ring = (n) => { const c = [], w = []; for (let i = 1; i <= n; i++) { c.push(comp('X' + i, 'INV', at[i - 1][0], at[i - 1][1])); if (i > 1) w.push('X' + (i - 1) + '.Y-X' + i + '.A'); } w.push('X' + n + '.Y-X1.A', 'X' + n + '.Y-OUT:OUT.P'); return circuit(c, w); };
  const PROBE = [{ type: 'C', id: 'CPROBE', a: 'OUT', b: '0', value: 2e-12 }];

  SPICE._levelDefs.push(level({
    id: 'spi-3', tier: 'spi', num: 3,
    title: '停不下来的圈',
    goal: '不接外部输入，让 OUT 自己一直翻转。周期为 0.45–0.55 µs，高电平至少为 4.5 V，低电平不超过 0.5 V。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['OUT'], palette: ['INV'],
    sources: {}, analysis: an, loads: PROBE,
    layout: ioLayout([], [], ['OUT'], [300]),
    values: {}, defaults: {},
    tests: wave(an, 'OUT', () => null).concat([
      { measure: 'period', of: 'OUT', expected: [0.45e-6, 0.55e-6] }, { measure: 'high', of: 'OUT', expected: [4.5, 5.2] }, { measure: 'low', of: 'OUT', expected: [-0.2, 0.5] }]),
    solution: ring(5),
    par: { parts: 5, power: 6.5e-3 },
    wrong: [
      { why: '一只反相器接回自己：停在 2.5 V 不动', circuit: ring(1) },
      { why: '两只围成圈：记住一位，停住了', circuit: ring(2) },
      { why: '四只围成圈：偶数只总能安定下来', circuit: ring(4) },
      { why: '三只围成圈：翻是翻了，太快', circuit: ring(3) },
      { why: '七只围成圈：太慢', circuit: ring(7) },
    ],
    hints: [
      '在「记住一位」那一关里，两只门围成圈会咬住自己的尾巴，稳定停在 0 或 1。想让回路停不下来，就得让信号绕一圈回来时，总是和原来相反。',
      '一只反相器会取一次反。如果圈里有偶数只，绕一圈又变回原样，电路就安定了；如果有奇数只，绕一圈正好相反，电路就永远安定不下来。',
      '每一只反相器大约耽误 50 ns。OUT 从高变低信号要绕一圈，从低变高又要绕一圈。整个来回周期要 0.5 µs，圈里应该放几只？',
      '绕一圈其实只翻转了一次，一个完整周期需要走完两圈，所以每一圈只能用掉 250 ns。先试着用这个时间除以一只反相器的延迟看看。',
      '把最后一只的输出接回第一只的输入。想把波形引出来看，从圈里现有的一根线上分一根给 OUT 就行，不要再额外串一只反相器。',
      '把五只 INV 首尾相连围成一个圈，再把最后一只的输出同时接到第一只的输入和 OUT。信号每走五次翻转极性就会相反，再走一圈才回到原样。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
