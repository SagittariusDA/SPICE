/* SPICE：静电纪元 — level fpga-3: puzzle data (the pins, the strokes, solution, hints, tutorial).
 * Its story text is in text/story.zh-CN.json, levels['fpga-3']. Helpers come from src/levels/_lib.js. Data only, safe under Node.
 * Design: docs/DESIGN-v20-fpga.md §4.3. A stage level (CONTRACT §15), stage 'storm', storm.type 'gates'. New idea: setting and
 * hold of a window in nanoseconds. A row of a table is a beat of 4 ns; the line of a pin and its input delay move the whole
 * column. Ten strokes of lightning (five shapes, each at 9 and at 10 ns) have to be cut into slices, one capacitor each.
 * Par 2 steps of delay / fullest capacitor 28: the long lines of G2 and G3 do most of the shifting (search in
 * tools/design-v20/check.js: every plan). Hint 3 leaves the window of the last gate. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const { level } = SPICE._lv;

  // energy per nanosecond, from the moment the stroke arrives
  const WAVES = {
    far: [4, 6, 6, 4, 4, 2, 2, 2, 2, 2, 2, 2],
    mid: [6, 10, 8, 6, 6, 4, 4, 2, 2, 2, 2, 2],
    near: [8, 12, 12, 10, 8, 6, 4, 4, 2, 2, 2, 2],
    long: [6, 8, 8, 8, 8, 8, 6, 6, 4, 4, 2, 2],
    twice: [6, 10, 8, 4, 2, 8, 8, 6, 4, 2, 2, 2]
  };
  const tests = []; Object.keys(WAVES).forEach((name) => [9, 10].forEach((at) => tests.push({ name, at, wave: WAVES[name] })));
  const plan = (...p) => ({ pins: p.map(([delay, on]) => ({ delay, on })) });

  SPICE._levelDefs.push(level({
    id: 'fpga-3', tier: 'fpga', num: 3,
    title: '把暴躁的闪电驯顺',
    goal: '四路开关轮流接住闪电。雷在时总得有一路接着，交接时两路最多同开 1 ns，没雷时最多空开 2 ns。十次波形都要通过。',
    mode: 'stage', stage: 'storm',
    storm: {
      type: 'gates', beats: 6, ns: 4, delays: 4,   // a beat is 4 ns; a pin's delay is 0 to 3 ns
      lag: 1, idle: 2, both: 1, cap: 32,           // ns from told to open; ns open without lightning; ns two at a time; what a capacitor holds
      pins: [{ id: 'G1', line: 0 }, { id: 'G2', line: 2 }, { id: 'G3', line: 1 }, { id: 'G4', line: 0 }]
    },
    start: plan([0, '000000'], [0, '000000'], [0, '000000'], [0, '000000']),
    tests,
    solution: plan([0, '001000'], [0, '001000'], [2, '000110'], [0, '000100']),
    par: { size: 2, speed: 28 },                   // the delays added up; the fullest capacitor of all ten strokes
    also: [
      { why: '按编号排队 G1、G2、G3、G4：接得住，延迟要用五档', stars: 2, work: plan([0, '001000'], [0, '001000'], [3, '001000'], [2, '000110']) },
      { why: '第一路又去接雷尾：延迟只用两档，可是它装到了 31', stars: 2, work: plan([0, '001010'], [0, '001000'], [0, '000100'], [2, '000010']) },
      { why: 'G3 只晚一档：最满 28，照样三颗星', stars: 3, work: plan([0, '001000'], [0, '001000'], [1, '000110'], [0, '000100']) }
    ],
    wrong: [
      { why: '四路排成一拍一路，不管线长：G1 关了，G2 还没通', work: plan([0, '001000'], [0, '000100'], [0, '000010'], [0, '000001']), says: 'gates.gap' },
      { why: '第一路整拍开早了', work: plan([0, '011000'], [0, '001000'], [2, '000110'], [0, '000100']), says: 'gates.early' },
      { why: '整套快了半拍（2 ns）：雷晚来的那次，G1 空等', work: plan([2, '010000'], [2, '010000'], [0, '000110'], [2, '001000']), says: 'gates.early' },
      { why: '整套慢了半拍（2 ns）：雷到了，G1 还没通', work: plan([2, '001000'], [2, '001000'], [0, '000011'], [2, '000100']), says: 'gates.gap' },
      { why: '一路从头接到尾：电容鼓包', work: plan([0, '001111'], [0, '000000'], [0, '000000'], [0, '000000']), says: 'gates.full' },
      { why: '两路同开一整拍', work: plan([0, '001100'], [0, '000100'], [2, '000110'], [0, '000000']), says: 'gates.both' },
      { why: '最后一路关得太晚', work: plan([0, '001000'], [0, '001000'], [2, '000111'], [0, '000100']), says: 'gates.late' }
    ],
    hints: [
      '把一道雷切成四段，每一段交给一路开关。前一路关上的那一刻，后一路必须已经接通了；可命令发下去还要 1 ns 才通，所以后一路得提前 1 ns 下令。',
      '延迟档能让一路信号晚到，板子上的长线也一样：G2 本来就晚 2 ns，G3 晚 1 ns。让长线去接前一路的班就能省掉延迟档。雷头最重，头两路各接几纳秒就够了。',
      '三星解法是这样：G1 和 G2 都开第 2 拍，G4 开第 3 拍，三者延迟都是 0，交接正好各叠 1 ns。剩下的雷尾全归 G3，它开第 3、4 两拍，那它该延迟几档呢？',
      '把 G3 和 G4 都安排在第 3 拍开始打开。就算不加任何延迟，G3 这条长线也会比 G4 晚到 1 ns，先把这一格算进去。',
      '每拍是 4 ns，如果只打算留出 1 ns 的交接时间，两路开关的开头就得错开 3 ns。长线已经替你等了 1 ns，剩下的时间再用引脚延迟补上。',
      '让 G1 和 G2 只开第 2 拍，G4 只开第 3 拍；让 G3 连开第 3、4 两拍，延迟填 2。其余三路的延迟全都填 0。'
    ],
    tutorial: [
      { text: '一列代表一路开关，一行代表一拍，时间是 4 ns。点一格，这一路就会在这一拍打开，把闪电流进它的电容里。', target: 'cell:0:2', until: 'work:opened' },
      { text: '画着斜线的那 1 ns 还没真正接通。板子上走线比较长的那几路，整条会自己往后挪：先看清楚它几时真的接通。', target: 'bar:0', until: 'next' },
      { text: '点「延迟」可以让整列一起再晚 1、2、3 ns。把十次雷各看一遍，红色标记着哪一纳秒出了事。', target: 'delay:1', until: 'next' }
    ]
  }));

  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
