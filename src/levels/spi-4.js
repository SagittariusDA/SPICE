/* SPICE：静电纪元 — level spi-4: puzzle data (parts, values, sources, the lines of the sheet, solutions, hints).
 * Its story text (client, brief, dialogueBefore, dialogueAfter, fact) is in text/story.zh-CN.json, levels['spi-4']:
 * only the fact is written, the rest are empty slots for the owner. Helpers come from src/levels/_lib.js. Data only,
 * safe under Node.
 * Design: docs/DESIGN-v16-analog.md §3.3. VDD (5 V) is on the board from here on, and OUT carries the 2 pF of a
 * probe. New idea: a slow voltage and a threshold make a clean edge. Between 60 and 250 µs nothing is checked. Par 3
 * parts / 650 µW: 100 k, 2.2 n and one inverter (610 µW). It unlocks POR, the reset of the processor tier. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { comp, circuit, ioLayout, level, wave, series, E6 } = SPICE._lv;

  const an = { type: 'tran', step: 10e-6, stop: 400e-6, hmax: 4e-6 };
  const P = (r, c) => [comp('R1', 'R', 300, 180, r), comp('C1', 'C', 300, 420, c), comp('X1', 'INV', 600, 300)];
  const ref = ['R1.1-VDD.P', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-OUT:RST.P'];
  const PROBE = [{ type: 'C', id: 'CPROBE', a: 'RST', b: '0', value: 2e-12 }];

  SPICE._levelDefs.push(level({
    id: 'spi-4', tier: 'spi', num: 4,
    title: '上电复位',
    goal: '一通电，RST 先高于 4.5 V，至少撑满 60 µs；最晚 250 µs 低于 0.5 V，以后不再变。',
    mode: 'analog', rails: true,
    inputs: [], outputs: ['RST'], palette: ['R', 'C', 'INV'],
    sources: {}, analysis: an, loads: PROBE,
    layout: ioLayout([], [], ['RST'], [300]),
    values: { R: series(E6, 1e3, 100e3), C: series(E6, 100e-12, 100e-9) }, defaults: { R: 10e3, C: 10e-9 },
    tests: wave(an, 'RST', (t) => (t === 0 ? null : t <= 60.5e-6 ? [4.5, 5.05] : t >= 249.5e-6 ? [-0.05, 0.5] : null)),
    solution: circuit(P(100e3, 2.2e-9), ref),
    par: { parts: 3, power: 650e-6 },
    wrong: [
      { why: '只有电阻和电容：RST 慢慢滑下来，中间那段既不是 1 也不是 0', circuit: circuit([comp('C1', 'C', 300, 180, 10e-9), comp('R1', 'R', 300, 420, 10e3)], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-OUT:RST.P']) },
      { why: 'R 和 C 换了位置：RST 先低后高，正好反了', circuit: circuit([comp('C1', 'C', 300, 180, 2.2e-9), comp('R1', 'R', 300, 420, 100e3), comp('X1', 'INV', 600, 300)], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-X1.A', 'X1.Y-OUT:RST.P']) },
      { why: '电容太小：7 µs 就松手了', circuit: circuit(P(10e3, 1e-9), ref) },
      { why: '电容太大：250 µs 还没松手', circuit: circuit(P(100e3, 4.7e-9), ref) },
      { why: '接了两只反相器：RST 从低变高', circuit: circuit([comp('R1', 'R', 260, 180, 100e3), comp('C1', 'C', 260, 420, 2.2e-9), comp('X1', 'INV', 460, 300), comp('X2', 'INV', 680, 300)], ['R1.1-VDD.P', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:RST.P']) },
    ],
    unlocks: 'POR',
    hints: [
      '刚通电时电容是空的，两端 0 V，过一会儿才充满。「充电要时间」那一关的这段时间差，正好拿来计时。',
      '电容的电压是慢慢爬的，RST 却要干脆。让它去推一只反相器：输入爬过 2.5 V 时，输出一下子翻到底。',
      '通电时 RST 要高，反相器的输入就得先低后高：R 和 C 谁接 VDD，谁接 GND？再按 0.7 × R × C 算，让它在 60 和 250 µs 正中间翻最稳。',
      '电容刚通电时还没充上电。让它一端接地，另一端接反相器的输入，电阻再从电源给这个点充电。',
      '先选 100 kΩ。想在 155 µs 左右翻转，电容大约要 155 µs 除以 70 kΩ。注意选的是 nF 档。',
      'VDD 经 100 kΩ 接到 INV 的输入，输入再经 2.2 nF 接地。INV 输出接 RST，翻转时间约 154 µs。'
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
