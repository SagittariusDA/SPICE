/* Design v1.6/v1.7: prototype data of tier 6 (CANCER, can-1 … can-6, DC curves) and tier 7 (SPICE, spi-1 …
 * spi-5, waveforms), main line only, in the level-file shape of CONTRACT §6 plus the fields this design proposes
 * (docs/DESIGN-v16-analog.md §4.3):
 *   mode: 'analog', rails: 'gnd' | true (true adds VDD, 5 V)
 *   sources:  { BAT: { dc: 9 } }, { IN: { pulse: [v1, v2, delay, rise] } }, { AC: { sin: [offset, amplitude, Hz] } } — one
 *             per input, each between its pin and GND; { LOAD: { i: 'OUT', dc: 0 } } is a current the level draws from OUT
 *   loads:    fixed parts at an output (drawn as part of its symbol), in the deck as 关卡自带; loadName: the word beside it
 *   analysis: { type: 'dc', sweep, from, to, step } or { type: 'tran', step, stop, hmax }
 *   sweepLabel: what messages and the scan bar call the sweep, when it is not an input pin (负载电流)
 *   tests:    DC rows { inputs: { BAT: 4.5 }, expected: { OUT: [lo, hi] | null } }, time rows { t, expected }, measured
 *             rows { measure: 'period' | 'high' | 'low', of: 'CLK', expected: [lo, hi] }
 *   plot:     { min, max } the paper's voltage axis (a point beyond it is a < or > at the edge); also: inputs drawn as a
 *             second, faint curve (the deck's .PLOT names them too)
 *   values:   the steps of the value strip per part type; defaults: the value a new part starts with
 *   par:      { parts, power } (W, the average over the rows or over the time)
 *   maxParts: 24, five times the largest par: it bounds what a run can cost
 *   leaves:   the one real step hint 3 leaves (for tests/steps/can.js, tests/steps/spi.js); give: phrasings that
 *             would print it, checked against every text the player reads before solving the level
 * No story text (client, brief, dialogue): the owner's decision. Text here: titles, goals, hints, the two guided
 * tutorials, the per-level fact draft (历史档案) and the reasons of the wrong circuits.
 * Usage: const { MAIN } = require('./levels-v16.js')(SPICE) */
'use strict';

module.exports = function build(SPICE) {
  const { circuit, ioLayout } = SPICE._lv;
  const comp = (id, type, x, y, value) => { const c = { id, type, x, y }; if (value != null) c.value = value; return c; };
  const level = (d) => Object.assign({ mode: 'analog', maxParts: 24, locked: [], lockedWires: [], loads: [], unlocks: null, tutorial: [], extras: [], plot: { min: 0, max: 5 } }, d);
  const r9 = (x) => Number(x.toPrecision(9));
  const E12 = [1, 1.2, 1.5, 1.8, 2.2, 2.7, 3.3, 3.9, 4.7, 5.6, 6.8, 8.2], E6 = [1, 1.5, 2.2, 3.3, 4.7, 6.8];
  /** the preferred values from `from` to `to`, both included */
  const series = (S, from, to) => { const r = []; for (let d = -13; d < 9; d++) for (const m of S) { const v = Number((m * Math.pow(10, d)).toPrecision(2)); if (v >= from * 0.999 && v <= to * 1.001) r.push(v); } return r; };
  const range = (from, to, step) => { const r = [], n = Math.round((to - from) / step); for (let k = 0; k <= n; k++) r.push(r9(from + k * step)); return r; };
  /** rows of a DC curve: band(x) -> [lo, hi] or null */
  const curve = (an, out, band) => range(an.from, an.to, an.step).map((x) => ({ inputs: { [an.sweep]: x }, expected: { [out]: band(x) } }));
  /** rows of a waveform */
  const wave = (an, out, band) => range(0, an.stop, an.step).map((t) => ({ t, expected: { [out]: band(t) } }));
  const u = 1e-6;

  const MAIN = [];

  /* =================================================================== tier 6 CANCER: DC, the curve */

  /* ------------------------------------------------------------------ can-1 分压器 (guided) */
  {
    const an = { type: 'dc', sweep: 'BAT', from: 0, to: 9, step: 0.5 };
    const R = (a, b) => [comp('R1', 'R', 500, 190, a), comp('R2', 'R', 500, 410, b)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
    MAIN.push(level({
      id: 'can-1', tier: 'can', num: 1, title: '分压器',
      goal: '电池 BAT 从 0 升到 9 V 时，OUT 始终保持在它的三分之一，这样不接灯时，9 V 就能分出 3 V。',
      rails: 'gnd', inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
      sources: { BAT: { dc: 9 } }, analysis: an,
      layout: ioLayout(['BAT'], [300], ['OUT'], [300]),
      values: { R: [1e3, 2e3, 5e3, 10e3, 20e3, 50e3, 100e3] }, defaults: { R: 10e3 },
      tests: curve(an, 'OUT', (x) => [x / 3 - 0.05 - x / 90, x / 3 + 0.05 + x / 90]),
      solution: circuit(R(20e3, 10e3), ref),
      par: { parts: 2, power: 1e-3 },
      wrong: [
        { why: '只串了一个电阻：没有电流，就没有压降，OUT 和电池一样高', circuit: circuit(R(20e3, 10e3).slice(0, 1), ref.slice(0, 2)) },
        { why: '两个电阻放反了：OUT 拿到三分之二', circuit: circuit(R(10e3, 20e3), ref) },
        { why: '两个电阻一样大：OUT 拿到一半', circuit: circuit(R(10e3, 10e3), ref) },
        { why: '比例差了一档（5 : 2）：线从带子的下沿漏出去', circuit: circuit(R(5e3, 2e3), ref) },
        { why: '电池没接上：OUT 被电阻拉到 0 V', circuit: circuit(R(20e3, 10e3), ref.slice(1)) },
      ],
      extras: [
        { name: 'three equal resistors in series', stars: 2, circuit: circuit([comp('R1', 'R', 500, 140, 10e3), comp('R2', 'R', 500, 290, 10e3), comp('R3', 'R', 500, 440, 10e3)], ['IN:BAT.P-R1.1', 'R1.2-R2.1', 'R2.2-R3.1', 'R3.2-GND.P', 'R2.2-OUT:OUT.P']) },
        { name: 'the right ratio with small resistors (2k : 1k)', stars: 2, circuit: circuit(R(2e3, 1e3), ref) },
        { name: 'even larger resistors (100k : 50k)', stars: 3, circuit: circuit(R(100e3, 50e3), ref) },
      ],
      leaves: 'the resistor to BAT is twice the one to GND (and both large: ★★★)',
      give: [/两倍|2\s*倍|2\s*[:：比]\s*1|20\s*k/],
      hints: [
        '两只电阻从 BAT 串联到 GND，流过它们的电流是一样的。阻值更大的那一只，两端的电压也更大，也就是说电压会按阻值大小分家。',
        'OUT 接在两只电阻相连的地方，量到的是接 GND 那只电阻两端的电压。你可以点一下电阻换个阻值，观察铅笔线怎么移动。',
        'OUT 只要三分之一，剩下的电压都归接 BAT 的那只电阻。那它应该是另一只的几倍呢？比例调对了再看功耗：电阻越大，白白流过的电流就越小。',
      ],
      tutorial: [
        { text: '到了这一层级，电路里不再只有 0 和 1：每根导线上的都是真实电压，几伏都可能出现。', target: 'input:BAT', until: 'next' },
        { text: '打印纸上的每一行代表一个电池电压。绿色那一段是合格带子，OUT 算出来必须落在里面。', target: 'truth', until: 'next' },
        { text: '先从零件栏放一个电阻到画布上，让电流从电池流过来。', target: 'palette:R', until: 'placed:R' },
        { text: '把电池 BAT 接到这个电阻圈出来的引脚上。', target: 'pin:R1.1', until: 'wire:IN:BAT.P-R1.1' },
        { text: '再把电阻的另一头接到 OUT 上。现在电流没有去处，所以 OUT 和电池电压一样高。', target: 'pin:R1.2', until: 'wire:R1.2-OUT:OUT.P' },
        { text: '再放第二个电阻到画布上，给电流留一条流回地线的路。', target: 'palette:R', until: 'placed:R' },
        { text: '把它的一头接到第一个电阻和 OUT 相连的那个节点上。', target: 'pin:R2.1', until: 'wire:R1.2-R2.1' },
        { text: '再把它的另一头接到地 GND 上。', target: 'pin:R2.2', until: 'wire:R2.2-GND.P' },
        { text: '点一下圈出来的电阻，换一档阻值看看，观察打印纸上的铅笔线往哪边移动。', target: 'comp:R1', until: 'value:R1' },
        { text: '拖动扫描条让电池从 0 升到 9 V，画板上的电压数值就会跟着一起变化。', target: 'scan', until: 'scanned' },
        { text: '只要铅笔线整条都落进了绿色带子里，就可以点「运行测试」了。', target: 'run', until: 'ran' },
      ],
      fact: '1827 年，德国教师欧姆在书里写下：电流等于电压除以电阻。今天电阻的单位就叫欧姆，用希腊字母 Ω 表示。',
    }));
  }

  /* ------------------------------------------------------------------ can-2 带上负载 (loading: stiffness costs power) */
  {
    const an = { type: 'dc', sweep: 'LOAD', from: 0, to: 1.2e-3, step: 0.1e-3 };
    const R = (a, b) => [comp('R1', 'R', 500, 190, a), comp('R2', 'R', 500, 410, b)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-R2.1', 'R2.2-GND.P'];
    MAIN.push(level({
      id: 'can-2', tier: 'can', num: 2, title: '带上负载',
      goal: 'OUT 后面接着一排灯。灯一盏盏点亮、电流从 0 涨到 1.2 mA 时，OUT 要一直保持在 2.6–3.4 V 之间。',
      rails: 'gnd', inputs: ['BAT'], outputs: ['OUT'], palette: ['R'],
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
      extras: [
        { name: 'one step stiffer (470 : 220)', stars: 3, circuit: circuit(R(470, 220), ref) },
        { name: 'stiff by brute force (220 : 100)', stars: 2, circuit: circuit(R(220, 100), ref) },
      ],
      unlocks: 'D',
      leaves: 'the largest pair that still holds the band: 680 Ω and 330 Ω (470 and 220 also earn ★★★)',
      give: [/680/, /470/, /(330|220)\s*Ω/],
      hints: [
        '灯要从 OUT 取走电流，这股电流也得先流过接 BAT 的那只电阻。流过的电流变大了，那只电阻两端分走的电压也跟着变大，OUT 就会往下掉。',
        '两只电阻的阻值越小，灯电流造成的压降就越少。保持和「分压器」相同的比例，把两只电阻一起往小调，打印纸上的铅笔线就会慢慢变平。',
        '不过电阻越小，从电池直接白白流向 GND 的电流也就越大。铅笔线不用完全放平，试着从最小的阻值往回调，调到哪一档还稳稳留在绿色带子里呢？',
      ],
      fact: '1952 年，国际标准给电阻定了档位：10、15、22、33、47、68，一档比一档大五成左右。抽屉里找不到 3 kΩ，只有 2.2 和 3.3。',
    }));
  }

  /* ------------------------------------------------------------------ can-3 谁高听谁的 (diode OR) */
  {
    const an = { type: 'dc', sweep: 'GRID', from: 0, to: 9, step: 0.5 };
    const D = [comp('D1', 'D', 500, 200), comp('D2', 'D', 500, 400)];
    const ref = ['IN:GRID.P-D1.A', 'IN:BAT.P-D2.A', 'D1.K-OUT:OUT.P', 'D2.K-OUT:OUT.P'];
    MAIN.push(level({
      id: 'can-3', tier: 'can', num: 3, title: '谁高听谁的',
      goal: '电网 GRID 从 0 升回 9 V，电池 BAT 保持在 6 V。谁电压高就由谁供电，OUT 只比它低约 0.7 V。',
      rails: 'gnd', inputs: ['GRID', 'BAT'], outputs: ['OUT'], palette: ['R', 'D'],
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
      leaves: 'the battery needs its own diode to OUT',
      give: [/电池[^。？]{0,12}二极管/, /两只二极管|另一只二极管|再(放|来|加)一只/],
      hints: [
        '二极管就像一条单行道：A 端比 K 端高出约 0.7 V 时电流才过得去，反过来就会堵死。如果把两个电源直接连到一起，它们会互相顶着造成短路。',
        '先让 GRID 经过一只二极管连到 OUT，这样电网电压高的时候就对了。等电网掉到 0 时，这只二极管会自动堵住，OUT 的电也不会倒流回电网里。',
        '电网停电时 OUT 跟着掉到 0，这时该由电池接班了。可要是把电池直接接在 OUT 上，就算电网再高，OUT 也会被电池按死在 6 V。电池和 OUT 之间缺了什么？',
      ],
      fact: '1874 年，德国的布劳恩发现，有些晶体只让电流往一个方向走。这种“单行道”比晶体管早了七十多年。',
    }));
  }

  /* ------------------------------------------------------------------ can-4 稳压管 (zener shunt regulator) */
  {
    const an = { type: 'dc', sweep: 'BAT', from: 6, to: 9, step: 0.25 };
    const P = (r) => [comp('R1', 'R', 380, 200, r), comp('D1', 'DZ', 600, 410)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-D1.K', 'D1.A-GND.P'];
    MAIN.push(level({
      id: 'can-4', tier: 'can', num: 4, title: '稳压管',
      goal: '电池 BAT 新时 9 V、旧时 6 V。调谐板接在 OUT 上，不管电池新旧，OUT 都要留在 4.95–5.25 V 之间。',
      rails: 'gnd', inputs: ['BAT'], outputs: ['OUT'], palette: ['R', 'D', 'DZ'],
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
      extras: [
        { name: 'a smaller resistor (100): holds, burns more', stars: 2, circuit: circuit(P(100), ref) },
      ],
      unlocks: 'NPN',
      leaves: 'R ≤ 0.9 V ÷ 5 mA: the largest step below 176 Ω is 150 Ω',
      give: [/1[578]0\s*Ω/, /176/],
      hints: [
        '稳压管要反过来接才能稳压：K 端接电压高的一头，A 端接地 GND。只要电压超过 5.1 V，它就会放一部分电流流过去，把多出来的电压牢牢压住。',
        '不能把稳压管直接跨接在电池两端，前面必须串一只电阻，让电池多出来的电压都落在电阻上。输出 OUT 就接在电阻和稳压管相连的那个节点上。',
        '最吃紧的情况是电池只剩 6 V 的时候：这时电阻两端只有 0.9 V 可用，而调谐板照样要吃掉 5 mA 电流。算算这只电阻最大能取多少？再大的话稳压管就没电可压了。',
      ],
      fact: '1934 年，物理学家齐纳研究绝缘体怎样被强电场击穿。后来贝尔实验室用他的名字，给这种反着用的二极管起名叫齐纳二极管。',
    }));
  }

  /* ------------------------------------------------------------------ can-5 小电流管大电流 (emitter follower) */
  {
    const an = { type: 'dc', sweep: 'LOAD', from: 5e-3, to: 50e-3, step: 2.5e-3 };
    const P = (r) => [comp('R1', 'R', 360, 180, r), comp('D1', 'DZ', 360, 420), comp('Q1', 'NPN', 640, 300)];
    const ref = ['IN:BAT.P-R1.1', 'R1.2-D1.K', 'D1.A-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P'];
    MAIN.push(level({
      id: 'can-5', tier: 'can', num: 5, title: '小电流管大电流',
      goal: '收音机调大音量后，放大板的电流从 5 mA 涨到 50 mA。电池是 9 V，OUT 要一直保持在 4.2–4.7 V 之间。',
      rails: 'gnd', inputs: ['BAT'], outputs: ['OUT'], palette: ['R', 'D', 'DZ', 'NPN'],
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
      extras: [
        { name: 'a divider instead of the zener holds the base (680 : 1k)', stars: 2, circuit: circuit([comp('R1', 'R', 360, 180, 680), comp('R2', 'R', 360, 420, 1e3), comp('Q1', 'NPN', 640, 300)], ['IN:BAT.P-R1.1', 'R1.2-R2.1', 'R2.2-GND.P', 'R1.2-Q1.B', 'IN:BAT.P-Q1.C', 'Q1.E-OUT:OUT.P']) },
        { name: 'a small resistor at the zener (470): holds, burns more', stars: 2, circuit: circuit(P(470), ref) },
      ],
      leaves: 'the base goes to the 5.1 V point between resistor and zener (then a large resistor)',
      give: [/(B|基极)[^。？]{0,4}接[^。？]{0,10}(稳压管|5\.1|点)/, /(点|稳压管)[^。？]{0,8}接[^。？]{0,6}(B|基极)/],
      hints: [
        '放大板要吃 50 mA，全靠一只电阻硬喂太费电。三极管可以放大电流：从基极 B 进去一份小电流，集电极 C 就能放过一百份大电流，然后一起从发射极 E 流出去。',
        '先用一只电阻和稳压管稳出一个 5.1 V 的参考点，但它只能出很少的电流，千万别直接接给放大板。大电流要走另一条路：集电极 C 接电池，发射极 E 接 OUT。',
        '三极管导通时，发射极 E 的电压总比基极 B 低 0.7 V 左右。既然 OUT 要在 4.2–4.7 V，那基极 B 该待在几伏？接好后可以把电阻往大调，基极只需要那一小份电流。',
      ],
      fact: '1954 年，贝尔实验室的埃伯斯和莫尔用几条公式写出了三极管的脾气。直到今天，SPICE 里参数填得最少的三极管，用的还是它。',
    }));
  }

  /* ------------------------------------------------------------------ can-6 翻转点 (boss: the inverter's threshold) -> INV */
  {
    const an = { type: 'dc', sweep: 'IN', from: 0, to: 5, step: 0.25 };
    const P = (p, n) => [comp('M1', 'PMOS', 520, 190, r9(p * u)), comp('M2', 'NMOS', 520, 410, r9(n * u))];
    const ref = ['M1.S-VDD.P', 'M1.G-IN:IN.P', 'M1.D-OUT:OUT.P', 'M2.D-OUT:OUT.P', 'M2.G-IN:IN.P', 'M2.S-GND.P'];
    MAIN.push(level({
      id: 'can-6', tier: 'can', num: 6, title: '翻转点',
      goal: '做出一只翻转点居中的反相器。IN 不超过 2.25 V 时，OUT 至少为 4 V。IN 从 2.75 V 起，OUT 不超过 1 V。',
      rails: true, inputs: ['IN'], outputs: ['OUT'], plot: { min: 0, max: 5, also: ['IN'] }, palette: ['NMOS', 'PMOS', 'R'],
      sources: { IN: { dc: 0 } }, analysis: an,
      layout: ioLayout(['IN'], [300], ['OUT'], [300]),
      values: { NMOS: [10e-6, 16e-6, 25e-6, 40e-6, 63e-6, 100e-6], PMOS: [10e-6, 16e-6, 25e-6, 40e-6, 63e-6, 100e-6], R: [1e3, 4.7e3, 10e3, 47e3, 100e3, 470e3] }, defaults: { NMOS: 25e-6, PMOS: 25e-6, R: 10e3 },
      tests: curve(an, 'OUT', (x) => (x < 2.4 ? [4, 5.05] : x > 2.6 ? [-0.05, 1] : null)),
      solution: circuit(P(25, 10), ref),
      par: { parts: 2, power: 170e-6 },
      wrong: [
        { why: '两只管子一样宽：NMOS 力气大，2.1 V 就翻了', circuit: circuit(P(25, 25), ref) },
        { why: 'NMOS 更宽：翻得更早', circuit: circuit(P(10, 25), ref) },
        { why: 'PMOS 加宽过了头：要到 2.9 V 才翻', circuit: circuit(P(100, 10), ref) },
        { why: '照「N 管下拉」用电阻代替 PMOS：线是斜坡，不是台阶', circuit: circuit([comp('R1', 'R', 520, 190, 47e3), comp('M1', 'NMOS', 520, 410, 10e-6)], ['R1.1-VDD.P', 'R1.2-OUT:OUT.P', 'M1.D-OUT:OUT.P', 'M1.G-IN:IN.P', 'M1.S-GND.P']) },
      ],
      extras: [
        { name: 'the same ratio, four times as wide (100 : 40)', stars: 2, circuit: circuit(P(100, 40), ref) },
        { name: 'the same ratio, one step wider (40 : 16)', stars: 3, circuit: circuit(P(40, 16), ref) },
      ],
      unlocks: 'INV',
      leaves: 'the PMOS 2.5 times as wide as the NMOS (and both narrow: ★★★)',
      give: [/2\.5\s*倍|两倍半|二点五倍/, /25[^。？]{0,6}10\s*µm/],
      hints: [
        'IN 往上升的时候，NMOS 拉低的力气越来越大，PMOS 拉高的力气越来越小，两边势均力敌的那一刻输出 OUT 就翻转了。如果两只管子一样宽，翻转点就会偏早。',
        '晶体管越宽，电流力气就越大。在同样的宽度下，PMOS 的力气只有 NMOS 的五分之二：它天生吃点亏，需要靠做得更宽来补回来。',
        '想让两只管子在 2.5 V 势均力敌，PMOS 该做到 NMOS 的几倍宽呢？比例对的组合有好几对；翻转瞬间两只管子会同时导通，管子越窄漏掉的电就越少。',
      ],
      fact: 'SPICE 起初只认得双极型三极管。霍奇斯教授从贝尔实验室来到伯克利，要开课讲 MOS 管电路，MOS 模型一个周末就加了进去。',
    }));
  }

  /* =================================================================== tier 7 SPICE: time, the waveform */
  const probe = (o) => [{ type: 'C', id: 'CPROBE', a: o, b: '0', value: 2e-12 }];

  /* ------------------------------------------------------------------ spi-1 充电要时间 (RC, guided) */
  {
    const an = { type: 'tran', step: 2e-6, stop: 40e-6, hmax: 0.4e-6 };
    const P = (r, c) => [comp('R1', 'R', 400, 200, r), comp('C1', 'C', 620, 410, c)];
    const ref = ['IN:IN.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P'];
    const half = (t, h) => 5 * (1 - Math.pow(2, -t / h));       // charging from 0 to 5 V, half-way after h
    MAIN.push(level({
      id: 'spi-1', tier: 'spi', num: 1, title: '充电要时间',
      goal: '在 0 时刻让 IN 从 0 跳到 5 V，OUT 要慢慢爬升上去，大约 10 µs 时达到一半（2.5 V）。',
      rails: 'gnd', inputs: ['IN'], outputs: ['OUT'], palette: ['R', 'C'], fresh: 'C', plot: { min: 0, max: 5, also: ['IN'] },
      sources: { IN: { pulse: [0, 5, 0, 10e-9] } }, analysis: an,
      layout: ioLayout(['IN'], [300], ['OUT'], [300]),
      values: { R: series(E6, 1e3, 100e3), C: series(E6, 100e-12, 100e-9) }, defaults: { R: 10e3, C: 10e-9 },
      tests: wave(an, 'OUT', (t) => (t === 0 ? [-0.05, 0.05] : [half(t, 12 * u), Math.min(5.05, half(t, 8.5 * u))])),
      solution: circuit(P(47e3, 330e-12), ref),
      par: { parts: 2, power: 200e-6 },
      wrong: [
        { why: '没有电容：OUT 立刻跟着跳到 5 V', circuit: circuit(P(10e3, 1e-9).slice(0, 1), ref.slice(0, 2)) },
        { why: '电容大了十倍：40 µs 过去还没爬到一半', circuit: circuit(P(10e3, 15e-9), ref) },
        { why: 'R 和 C 换了位置：OUT 先跳到 5 V，再往下掉', circuit: circuit([comp('C1', 'C', 400, 200, 1.5e-9), comp('R1', 'R', 620, 410, 10e3)], ['IN:IN.P-C1.1', 'C1.2-OUT:OUT.P', 'C1.2-R1.1', 'R1.2-GND.P']) },
        { why: 'R × C 小了一档（10 µs）：爬得太快', circuit: circuit(P(10e3, 1e-9), ref) },
      ],
      extras: [
        { name: 'the same R × C with a big capacitor (10k, 1.5n)', stars: 2, circuit: circuit(P(10e3, 1.5e-9), ref) },
        { name: 'the smallest capacitor that fits (100k, 150p)', stars: 3, circuit: circuit(P(100e3, 150e-12), ref) },
      ],
      leaves: 'R × C ≈ 15 µs (10 µs ÷ 0.7), made with a small C',
      give: [/15\s*µs/, /1\.5\s*nF/, /330\s*pF/],
      hints: [
        '可以把电容想象成一只水桶：电流灌进去，电压才会慢慢升上来。电阻则像水管，阻值越大，流得就越慢。',
        '让 IN 经过电阻通到 OUT，电容从 OUT 接到 GND。充到一半电压大约需要 0.7 × R × C 这么久，电阻和电容里随便哪一个大一倍，时间就长一倍。',
        '10 kΩ 配 1 nF 时，0.7 × R × C 是 7 µs，还不到 10 µs。算算 R × C 该是多少？能凑出来的搭配有好几对，电容越小，充一次电越省。',
      ],
      tutorial: [
        { text: '从这一层级开始，打印纸上往后推进的是时间：从通电那一刻起，一行比一行晚。', target: 'truth', until: 'next' },
        { text: '先从零件栏放一个电阻到画布上，用来限制电流，让它慢慢流。', target: 'palette:R', until: 'placed:R' },
        { text: '把输入 IN 接到这个电阻圈出来的引脚上。', target: 'pin:R1.1', until: 'wire:IN:IN.P-R1.1' },
        { text: '把电阻的另一头接到输出 OUT 上。因为没有电容，现在 OUT 会立刻跟着 IN 跳变。', target: 'pin:R1.2', until: 'wire:R1.2-OUT:OUT.P' },
        { text: '这一关的新零件是电容：把电流慢慢灌进去以后，它两端的电压才会逐渐升起来。', target: 'palette:C', until: 'placed:C' },
        { text: '把电容的一头接到电阻和 OUT 相连的那个节点上。', target: 'pin:C1.1', until: 'wire:R1.2-C1.1' },
        { text: '再把电容的另一头接到地 GND 上。', target: 'pin:C1.2', until: 'wire:C1.2-GND.P' },
        { text: '点一下电容，换几档不同的容量试试，看看打印纸上的铅笔线是变陡还是变平。', target: 'comp:C1', until: 'value:C1' },
        { text: '按一下播放键，时间就会慢慢往前走，你可以看清电流是怎么灌进电容的。', target: 'scan', until: 'scanned' },
        { text: '等到铅笔线整条都落进绿色带子里了，就点「运行测试」。', target: 'run', until: 'ran' },
      ],
      fact: '1973 年 4 月，伯克利的内格尔和佩德森发表了 SPICE。它由 CANCER 改进而来，从第一天起就谁都可以免费拿去用。',
    }));
  }

  /* ------------------------------------------------------------------ spi-2 滤掉嗡嗡声 (rectifier + smoothing) */
  {
    const an = { type: 'tran', step: 1e-6, stop: 40e-6, hmax: 0.2e-6 };
    const P = (c) => [comp('D1', 'D', 400, 300), comp('C1', 'C', 620, 420, c)];
    const ref = ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P', 'D1.K-C1.1', 'C1.2-GND.P'];
    MAIN.push(level({
      id: 'spi-2', tier: 'spi', num: 2, title: '滤掉嗡嗡声',
      goal: '线圈 AC 每 10 µs 在正负 9 V 之间来回一次。从第 3 µs 起，OUT 要稳稳留在 7–8.5 V 之间。',
      rails: 'gnd', inputs: ['AC'], outputs: ['OUT'], palette: ['R', 'D', 'C'],
      sources: { AC: { sin: [0, 9, 100e3] } }, analysis: an, plot: { min: -10, max: 10, also: ['AC'] },
      loadName: '备份板', loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }],
      layout: ioLayout(['AC'], [300], ['OUT'], [300]),
      values: { R: series(E6, 100, 10e3), C: series(E6, 1e-9, 1e-6) }, defaults: { R: 1e3, C: 10e-9 },
      tests: wave(an, 'OUT', (t) => (t >= 2.9 * u ? [7, 8.5] : null)),
      solution: circuit(P(68e-9), ref),
      par: { parts: 2, power: 160e-3 },
      wrong: [
        { why: '只有二极管：波谷里没人供电，OUT 掉到 0', circuit: circuit(P(68e-9).slice(0, 1), ref.slice(0, 2)) },
        { why: '二极管放反了：OUT 是负的', circuit: circuit(P(68e-9), ['IN:AC.P-D1.K', 'D1.A-OUT:OUT.P', 'D1.A-C1.1', 'C1.2-GND.P']) },
        { why: '电容太小：两个波峰之间就放空了', circuit: circuit(P(10e-9), ref) },
        { why: '电容接在二极管前面：线圈自己晃，电容帮不上忙', circuit: circuit([comp('D1', 'D', 400, 300), comp('C1', 'C', 240, 420, 68e-9)], ['IN:AC.P-D1.A', 'D1.K-OUT:OUT.P', 'IN:AC.P-C1.1', 'C1.2-GND.P']) },
        { why: '用电阻代替二极管：正的负的都过来，平均是 0', circuit: circuit([comp('R1', 'R', 400, 200, 100), comp('C1', 'C', 620, 420, 68e-9)], ['IN:AC.P-R1.1', 'R1.2-OUT:OUT.P', 'R1.2-C1.1', 'C1.2-GND.P']) },
      ],
      extras: [
        { name: 'a much bigger capacitor (1 µF): flat, but costly to fill', stars: 2, circuit: circuit(P(1e-6), ref) },
        { name: '100 nF', stars: 3, circuit: circuit(P(100e-9), ref) },
      ],
      leaves: 'C ≥ 8 mA × 10 µs ÷ 1.2 V = 67 nF: 68 nF',
      give: [/6[78]\s*n/, /\d\s*nF/],
      hints: [
        '线圈电压一会儿正、一会儿负。先用一只二极管，只放正的那一半过来。不过两个波峰之间没人供电，OUT 又会掉回 0。',
        '波峰过去以后，得有人接着给备份板供电：电容在波峰时把电存下来，到低谷时再放出来。它应该接在二极管后面，跨接在 OUT 和 GND 之间。',
        '电容掉下去的电压等于 电流 × 时间 ÷ C。备份板大概要吃 8 mA，两个波峰间隔 10 µs，OUT 最多只能掉 1.2 V，那么 C 至少要多大？太大了也会更费电。',
      ],
      fact: '1895 年底，波拉克为“整流桥”申请了英国专利：四只“单行道”围成一圈，正负两半都用得上。1896 年他又发明了电解电容。今天的充电器里，两样都还在。',
    }));
  }

  /* ------------------------------------------------------------------ spi-4 上电复位 (power-on reset) -> POR */
  {
    const an = { type: 'tran', step: 10e-6, stop: 400e-6, hmax: 4e-6 };
    const P = (r, c) => [comp('R1', 'R', 300, 180, r), comp('C1', 'C', 300, 420, c), comp('X1', 'INV', 600, 300)];
    const ref = ['R1.1-VDD.P', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-OUT:RST.P'];
    MAIN.push(level({
      id: 'spi-4', tier: 'spi', num: 4, title: '上电复位',
      goal: '通电后的前 60 µs，RST 不能低于 4.5 V。从 250 µs 起，RST 不能超过 0.5 V。',
      rails: true, inputs: [], outputs: ['RST'], palette: ['R', 'C', 'INV'],
      sources: {}, analysis: an, loads: probe('RST'),
      layout: ioLayout([], [], ['RST'], [300]),
      values: { R: series(E6, 1e3, 100e3), C: series(E6, 100e-12, 100e-9) }, defaults: { R: 10e3, C: 10e-9 },
      tests: wave(an, 'RST', (t) => (t === 0 ? null : t <= 60.5 * u ? [4.5, 5.05] : t >= 249.5 * u ? [-0.05, 0.5] : null)),
      solution: circuit(P(100e3, 2.2e-9), ref),
      par: { parts: 3, power: 650e-6 },
      wrong: [
        { why: '只有电阻和电容：RST 慢慢滑下来，中间那段既不是 1 也不是 0', circuit: circuit([comp('C1', 'C', 300, 180, 10e-9), comp('R1', 'R', 300, 420, 10e3)], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-OUT:RST.P']) },
        { why: 'R 和 C 换了位置：RST 先低后高，正好反了', circuit: circuit([comp('C1', 'C', 300, 180, 2.2e-9), comp('R1', 'R', 300, 420, 100e3), comp('X1', 'INV', 600, 300)], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-X1.A', 'X1.Y-OUT:RST.P']) },
        { why: '电容太小：7 µs 就松手了', circuit: circuit(P(10e3, 1e-9), ref) },
        { why: '电容太大：250 µs 还没松手', circuit: circuit(P(100e3, 4.7e-9), ref) },
        { why: '接了两只反相器：RST 从低变高', circuit: circuit([comp('R1', 'R', 260, 180, 100e3), comp('C1', 'C', 260, 420, 2.2e-9), comp('X1', 'INV', 460, 300), comp('X2', 'INV', 680, 300)], ['R1.1-VDD.P', 'R1.2-C1.1', 'C1.2-GND.P', 'R1.2-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:RST.P']) },
      ],
      extras: [
        { name: 'R and C swapped, with two inverters', stars: 2, circuit: circuit([comp('C1', 'C', 260, 180, 2.2e-9), comp('R1', 'R', 260, 420, 100e3), comp('X1', 'INV', 460, 300), comp('X2', 'INV', 680, 300)], ['C1.1-VDD.P', 'C1.2-R1.1', 'R1.2-GND.P', 'C1.2-X1.A', 'X1.Y-X2.A', 'X2.Y-OUT:RST.P']) },
        { name: 'a big capacitor (10k, 22n)', stars: 2, circuit: circuit(P(10e3, 22e-9), ref) },
        { name: 'no resistor: an inverter with its input on GND charges the capacitor (68n; found by the search)', stars: 2, circuit: circuit([comp('X1', 'INV', 300, 220), comp('C1', 'C', 460, 400, 68e-9), comp('X2', 'INV', 640, 300)], ['X1.A-GND.P', 'X1.Y-C1.1', 'C1.2-GND.P', 'X1.Y-X2.A', 'X2.Y-OUT:RST.P']) },
      ],
      unlocks: 'POR',
      leaves: "R to VDD and C to GND (so the inverter's input starts low)",
      give: [/(电阻|\bR)\s*接\s*VDD/, /(电容|\bC)\s*接\s*(GND|地)/],
      hints: [
        '刚通电的时候电容是空的，两端电压为 0 V，得过一会儿才能充满。「充电要时间」那一关里的这段充电时间差，正好可以拿来计时。',
        '电容上的电压是慢慢爬升的，可是 RST 需要切换得干脆利落。让电容去推一只反相器：输入爬过 2.5 V 的时候，输出就会一下子翻到底。',
        '既然通电时 RST 要高，反相器的输入就得先低后高，想想 R 和 C 谁接 VDD、谁接 GND？再按 0.7 × R × C 算一下，让翻转落在 60 和 250 µs 正中间最稳妥。',
      ],
      fact: '1970 年代，8080 处理器常配一颗小芯片 8224：一半当时钟，一半管上电复位。没有它们，处理器醒来都不知道从哪儿开始。',
    }));
  }

  /* ------------------------------------------------------------------ spi-3 停不下来的圈 (ring oscillator) */
  {
    const an = { type: 'tran', step: 0.05e-6, stop: 2e-6, hmax: 0.01e-6 };
    const at = [[220, 180], [420, 180], [620, 180], [320, 420], [560, 420], [760, 420], [160, 420], [800, 180]];
    const ring = (n) => { const c = [], w = []; for (let i = 1; i <= n; i++) { c.push(comp('X' + i, 'INV', at[i - 1][0], at[i - 1][1])); if (i > 1) w.push('X' + (i - 1) + '.Y-X' + i + '.A'); } w.push('X' + n + '.Y-X1.A', 'X' + n + '.Y-OUT:OUT.P'); return circuit(c, w); };
    MAIN.push(level({
      id: 'spi-3', tier: 'spi', num: 3, title: '停不下来的圈',
      goal: '不接外部输入，让 OUT 自己一直翻转。周期为 0.45–0.55 µs，高电平至少为 4.5 V，低电平不超过 0.5 V。',
      rails: true, inputs: [], outputs: ['OUT'], palette: ['INV'],
      sources: {}, analysis: an, loads: probe('OUT'),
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
      leaves: 'five inverters: one trip round takes 250 ns, one period two trips',
      give: [/五只|5\s*只/],
      hints: [
        '在「记住一位」那一关里，两只门围成圈会咬住自己的尾巴，稳定停在 0 或 1。想让回路停不下来，就得让信号绕一圈回来时，总是和原来相反。',
        '一只反相器会取一次反。如果圈里有偶数只，绕一圈又变回原样，电路就安定了；如果有奇数只，绕一圈正好相反，电路就永远安定不下来。',
        '每一只反相器大约耽误 50 ns。OUT 从高变低信号要绕一圈，从低变高又要绕一圈。整个来回周期要 0.5 µs，圈里应该放几只？',
      ],
      fact: '早期的 SPICE 没有屏幕可看，曲线由行式打印机一行行打出来，每行一个星号。1959 年的 IBM 1403 一分钟就能打 600 行。',
    }));
  }

  /* ------------------------------------------------------------------ spi-5 自己的时钟 (boss: RC clock) -> CLKGEN */
  {
    const an = { type: 'tran', step: 1.25e-6, stop: 50e-6, hmax: 0.25e-6 };
    const P = (r, c) => [comp('X1', 'INV', 340, 220), comp('X2', 'INV', 640, 220), comp('R1', 'R', 300, 430, r), comp('C1', 'C', 560, 430, c)];
    const ref = ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-X2.Y'];
    MAIN.push(level({
      id: 'spi-5', tier: 'spi', num: 5, title: '自己的时钟',
      goal: '搭出一个时钟电路，让 CLK 自己往复翻转。周期为 12 µs（11–13 µs），高电平至少为 4.5 V，低电平不超过 0.5 V。',
      rails: true, inputs: [], outputs: ['CLK'], palette: ['INV', 'R', 'C'],
      sources: {}, analysis: an, loads: probe('CLK'),
      layout: ioLayout([], [], ['CLK'], [220]),
      values: { R: series(E6, 10e3, 1e6), C: series(E6, 22e-12, 10e-9) }, defaults: { R: 10e3, C: 100e-12 },
      tests: wave(an, 'CLK', () => null).concat([
        { measure: 'period', of: 'CLK', expected: [11e-6, 13e-6] }, { measure: 'high', of: 'CLK', expected: [4.5, 5.2] }, { measure: 'low', of: 'CLK', expected: [-0.2, 0.5] }]),
      solution: circuit(P(47e3, 100e-12), ref),
      par: { parts: 4, power: 1.1e-3 },
      wrong: [
        { why: '只用一只反相器，电阻接回输入：停在 2.5 V', circuit: circuit([comp('X1', 'INV', 340, 220), comp('R1', 'R', 300, 430, 47e3), comp('C1', 'C', 560, 430, 100e-12)], ['X1.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-GND.P']) },
        { why: '电阻和电容换了位置：锁住不动', circuit: circuit(P(47e3, 100e-12), ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'C1.1-X1.A', 'C1.2-X1.Y', 'R1.1-X1.A', 'R1.2-X2.Y']) },
        { why: '电容另一头接了 GND：没人推那一把，停在 2.5 V', circuit: circuit(P(47e3, 100e-12), ['X1.Y-X2.A', 'X2.Y-OUT:CLK.P', 'R1.1-X1.A', 'R1.2-X1.Y', 'C1.1-X1.A', 'C1.2-GND.P']) },
        { why: 'R × C 小了一档：太快', circuit: circuit(P(33e3, 100e-12), ref) },
        { why: 'R × C 大了一档：太慢', circuit: circuit(P(68e3, 100e-12), ref) },
      ],
      extras: [
        { name: 'the same R × C with a smaller resistor (10k, 470p)', stars: 2, circuit: circuit(P(10e3, 470e-12), ref) },
        { name: 'the same R × C with a larger resistor (100k, 47p)', stars: 3, circuit: circuit(P(100e3, 47e-12), ref) },
        { name: 'no resistor: a third inverter tied to itself pulls the input back (470p; found by the search)', stars: 2, circuit: circuit([comp('X1', 'INV', 300, 220), comp('X2', 'INV', 620, 220), comp('X3', 'INV', 300, 430), comp('C1', 'C', 560, 430, 470e-12)], ['X1.Y-OUT:CLK.P', 'X1.Y-X2.A', 'X2.Y-C1.1', 'C1.2-X1.A', 'X3.A-X1.A', 'X3.Y-X1.A']) },
      ],
      unlocks: 'CLKGEN',
      leaves: "the resistor's other end goes to the first inverter's output (CLK is in phase with the input, that one is not)",
      give: [/电阻[^。？]{0,20}第一只[^。？]{0,8}输出/, /第一只[^。？]{0,8}输出[^。？]{0,12}电阻/],
      hints: [
        '「停不下来的圈」太快了。只用电阻和接地的电容来拖慢它，电容刚过 2.5 V，圈一翻又把它放掉了。试试把两只反相器排成一串，第二只的输出 CLK 和第一只的输入同相。',
        '把一只电容从 CLK 接回第一只反相器的输入。这样 CLK 每次翻转，都会顺带把输入狠狠推过去一把，让翻转变得干脆，不会卡在半路。',
        '输进来的电平被推过去以后，还得有一只电阻把它慢慢拉回来，等着下一次翻转。电阻另一头该接哪里，才能总是往反方向拉？一拍大约是 2.5 × R × C。',
      ],
      fact: '1975 年，内格尔在博士论文里写出 SPICE2，从此设计芯片离不开它。2011 年，IEEE 把 SPICE 列为电气工程的里程碑。',
    }));
  }

  return { MAIN, comp, series, E6, E12, range, curve, wave };
};
