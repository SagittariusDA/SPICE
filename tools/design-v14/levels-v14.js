/* Design v1.4: prototype data of the tier-4 levels (加/乘法器与运算器), main and side, in the level-file shape of
 * CONTRACT §6 / §13 plus the two fields this design proposes (docs/DESIGN-v14-alu.md, work items E2 and E3):
 *   groups:   [{ name, bits }]   switches and lamps read together as one binary number (MSB first)
 *   showRows: [row index, …]     the rows the 真值表 shows and 「运行测试」 animates when the table is long
 * Text (goal, hints) is a draft for the level designers. Data only; check.js runs it in the real simulator.
 * Usage: const L = require('./levels-v14.js')(SPICE)  ->  { MAIN: [levels], SIDE: [levels] } */
'use strict';
const { install, num, bits } = require('./parts.js');

module.exports = function build(SPICE) {
  install(SPICE);
  const { truthTable, comp, circuit, ioLayout } = SPICE._lv;
  const G = ['NAND', 'NOT', 'AND', 'OR', 'NOR', 'XOR', 'XNOR', 'MUX', 'MAJ'];
  const A4 = ['A3', 'A2', 'A1', 'A0'], B4 = ['B3', 'B2', 'B1', 'B0'];
  const level = (d) => Object.assign({ tier: 'alu', mode: 'gate', rails: false, maxParts: null, locked: [], lockedWires: [], unlocks: null, tutorial: [] }, d);
  // the truth table of a part's eval, with the level's own names (part pin order = level column order)
  const tableOf = (type, ins, outs) => truthTable(ins, outs, (v) => {
    const o = SPICE.LIB[type].eval(ins.map((n) => v[n]));
    const r = {}; outs.forEach((n, i) => { r[n] = o[i]; }); return r;
  });
  const rowOf = (ins, vals) => ins.reduce((s, n, i) => s * 2 + (vals[i] ? 1 : 0), 0);
  // rows of an A,B(,CIN) table by number: [[a, b, cin], …] -> row indices
  const abRows = (pairs, cin) => pairs.map(([a, b, c]) => (a * 16 + b) * (cin ? 2 : 1) + (cin ? (c || 0) : 0));
  const MAIN = [], SIDE = [];

  /* ------------------------------------------------------------------ alu-1 四位加法器 (ripple carry) -> ADD4 */
  {
    const ins = A4.concat(B4, ['CIN']), outs = ['COUT', 'S3', 'S2', 'S1', 'S0'];
    const fa = [comp('X1', 'FA', 260, 470), comp('X2', 'FA', 400, 370), comp('X3', 'FA', 540, 270), comp('X4', 'FA', 680, 170)];
    const chain = (cinOf, sumPin, carryPin) => {
      const w = [];
      for (let i = 0; i < 4; i++) {
        const x = 'X' + (i + 1);
        w.push('IN:A' + i + '.P-' + x + '.A', 'IN:B' + i + '.P-' + x + '.B', x + '.' + sumPin + '-OUT:S' + i + '.P');
        if (i < 3) w.push(x + '.' + carryPin + '-X' + (i + 2) + '.CIN');
      }
      w.push(cinOf, 'X4.' + carryPin + '-OUT:COUT.P');
      return w;
    };
    MAIN.push(level({
      id: 'alu-1', num: 1, title: '四位加法器',
      goal: '计算 A + B + CIN = S：A 和 B 都是四位数（0 到 15），结果 S 有五位，COUT 是最高位进位。',
      inputs: ins, outputs: outs,
      groups: [{ name: 'A', bits: A4 }, { name: 'B', bits: B4 }, { name: 'S', bits: outs }],
      palette: G.concat(['HA', 'FA']),
      layout: ioLayout(ins, [60, 100, 140, 180, 260, 300, 340, 380, 480], outs, [120, 200, 290, 380, 480]),
      tests: tableOf('ADD4', ins, outs),
      showRows: abRows([[0, 0, 0], [1, 1, 0], [2, 3, 0], [5, 3, 0], [7, 1, 0], [9, 6, 0], [8, 8, 0], [15, 1, 0],
        [0, 0, 1], [6, 6, 1], [4, 11, 1], [10, 5, 1], [12, 4, 0], [15, 0, 1], [13, 2, 1], [15, 15, 1]], true),
      solution: circuit(fa, chain('IN:CIN.P-X1.CIN', 'S', 'COUT')),
      wrong: [
        { why: '最低位用了 HA：CIN 没算进去',
          circuit: circuit([comp('X1', 'HA', 260, 470)].concat(fa.slice(1)), chain('IN:CIN.P-X5.A', 'S', 'COUT').filter((s) => s !== 'IN:CIN.P-X5.A' && s !== 'X1.COUT-X2.CIN').concat(['X1.C-X2.CIN'])) },
        { why: '进位没有往上传：每一位各加各的',
          circuit: circuit(fa, chain('IN:CIN.P-X1.CIN', 'S', 'COUT').filter((s) => !/-X[234]\.CIN$/.test(s))) },
        { why: 'S 和 COUT 接反了：本位当进位传了上去',
          circuit: circuit(fa, chain('IN:CIN.P-X1.CIN', 'COUT', 'S')) },
        { why: '最高位的 S3 和 COUT 两盏灯接反了',
          circuit: circuit(fa, chain('IN:CIN.P-X1.CIN', 'S', 'COUT').map((s) => s === 'X4.S-OUT:S3.P' ? 'X4.S-OUT:COUT.P' : s === 'X4.COUT-OUT:COUT.P' ? 'X4.COUT-OUT:S3.P' : s)) },
      ],
      unlocks: 'ADD4',
      hints: [
        '像平时列竖式一样，从最低位开始算起：每一位把 A、B 和低一位送来的进位相加，写下本位，再把新的进位交给高一位。',
        '每一位都要加三个数，所以用 FA。最低位的 FA 接 A0、B0 和开关 CIN，本位 S 接灯 S0；后面三位照样各放一个 FA。',
        '四个 FA 就能拿三颗星，不过接完之后它们还在各算各的。把开关拨成 7 + 1 试试：最低位产生的那个进位 1，应该一路送到哪里去？',
      ],
    }));
  }

  /* ------------------------------------------------------------------ alu-2 减法器 (two's complement) -> SUB4 */
  {
    const ins = A4.concat(B4), outs = ['C', 'D3', 'D2', 'D1', 'D0'];
    const parts = [comp('X1', 'ADD4', 640, 300), comp('X2', 'NOT', 380, 250), comp('X3', 'NOT', 380, 330), comp('X4', 'NOT', 380, 410), comp('X5', 'NOT', 380, 490)];
    const w = (invertB, plusOne, cFromCout) => {
      const s = [];
      for (let i = 0; i < 4; i++) {
        s.push('IN:A' + (3 - i) + '.P-X1.A' + (3 - i));
        if (invertB) s.push('IN:B' + (3 - i) + '.P-X' + (i + 2) + '.A', 'X' + (i + 2) + '.Y-X1.B' + (3 - i));
        else s.push('IN:B' + (3 - i) + '.P-X1.B' + (3 - i));
        s.push('X1.S' + (3 - i) + '-OUT:D' + (3 - i) + '.P');
      }
      if (plusOne) s.push('VDD.P-X1.CIN');
      if (cFromCout) s.push('X1.COUT-OUT:C.P');
      return s;
    };
    MAIN.push(level({
      id: 'alu-2', num: 2, title: '减法器',
      goal: '计算 D = A − B。够减时 C 亮；不够减时 C 灭，D 显示借了 16 之后的差，例如 3 − 5 得到 14。',
      inputs: ins, outputs: outs, rails: true,
      groups: [{ name: 'A', bits: A4 }, { name: 'B', bits: B4 }, { name: 'D', bits: ['D3', 'D2', 'D1', 'D0'] }],
      palette: G.concat(['HA', 'FA', 'ADD4']),
      layout: Object.assign(ioLayout(ins, [80, 120, 160, 200, 300, 340, 380, 420], outs, [180, 240, 300, 360, 420]), { GND: { x: 800, y: 560 } }),
      tests: tableOf('SUB4', ins, outs),
      showRows: abRows([[5, 3], [9, 9], [15, 1], [8, 1], [12, 4], [7, 0], [10, 6], [15, 15], [3, 5], [0, 1], [1, 2], [0, 15], [6, 7], [4, 12], [2, 9], [0, 0]]),
      solution: circuit(parts, w(true, true, true)),
      wrong: [
        { why: '忘了 +1：每一行都少了 1', circuit: circuit(parts, w(true, false, true)) },
        { why: 'B 没有取反：算成了加法', circuit: circuit(parts.slice(0, 1), w(false, true, true)) },
        { why: 'C 接成了取反后的 COUT：够减时反而灭', circuit: circuit(parts.concat([comp('X6', 'NOT', 800, 180)]), w(true, true, false).concat(['X1.COUT-X6.A', 'X6.Y-OUT:C.P'])) },
      ],
      extras: [{ name: 'bit 0 from gates, three FA (cheaper, slower)', stars: 2, circuit: circuit(
        [comp('X1', 'XOR', 300, 520), comp('X2', 'NOT', 260, 420), comp('X3', 'NAND', 420, 420)].concat([1, 2, 3].map((i) => comp('X' + (3 + i), 'NOT', 260, 420 - 100 * i)), [1, 2, 3].map((i) => comp('X' + (6 + i), 'FA', 560 + 0 * i, 460 - 140 * i + 20))),
        ['IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'X1.Y-OUT:D0.P', 'IN:A0.P-X2.A', 'X2.Y-X3.A', 'IN:B0.P-X3.B']
          .concat(...[1, 2, 3].map((i) => ['IN:B' + i + '.P-X' + (3 + i) + '.A', 'X' + (3 + i) + '.Y-X' + (6 + i) + '.B', 'IN:A' + i + '.P-X' + (6 + i) + '.A',
            (i === 1 ? 'X3.Y' : 'X' + (5 + i) + '.COUT') + '-X' + (6 + i) + '.CIN', 'X' + (6 + i) + '.S-OUT:D' + i + '.P']), ['X9.COUT-OUT:C.P'])) }],
      unlocks: 'SUB4',
      hints: [
        '减去 B，其实就相当于加上 B 的“相反数”。在四位数里只看低四位的话，−1 写成 1111，因为 1111 + 1 = 10000，低四位正好是 0。',
        '把 B 的四位各自取反（用 4 个 NOT），再和 A 一起送进 ADD4，输出 S 接 D，COUT 接 C。接好后拨成 5 − 3 试试看，D 算出来是几？',
        '是不是刚好差了 1？把每一位取反得到的其实是 −B − 1，还得再补上一个 1。这个 1 该从哪里来，又从 ADD4 的哪个引脚进去呢？5 个零件就能拿三颗星。',
      ],
    }));
  }

  /* ------------------------------------------------------------------ alu-3 比较器 -> CMP4 */
  {
    const ins = A4.concat(B4), outs = ['GT', 'EQ', 'LT'];
    const parts = [comp('X1', 'SUB4', 300, 300), comp('X2', 'NOT', 520, 110), comp('X3', 'OR', 520, 260), comp('X4', 'OR', 520, 380),
      comp('X5', 'OR', 680, 320), comp('X6', 'NOT', 680, 450), comp('X7', 'AND', 680, 180)];
    const base = A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(B4.map((n) => 'IN:' + n + '.P-X1.' + n));
    const flags = ['X1.C-X2.A', 'X2.Y-OUT:LT.P', 'X1.D3-X3.A', 'X1.D2-X3.B', 'X1.D1-X4.A', 'X1.D0-X4.B', 'X3.Y-X5.A', 'X4.Y-X5.B',
      'X5.Y-X6.A', 'X6.Y-OUT:EQ.P', 'X1.C-X7.A', 'X5.Y-X7.B', 'X7.Y-OUT:GT.P'];
    MAIN.push(level({
      id: 'alu-3', num: 3, title: '比较器',
      goal: '比较四位数 A 和 B：A 比 B 大时 GT 亮，相等时 EQ 亮，A 比 B 小时 LT 亮。',
      inputs: ins, outputs: outs,
      groups: [{ name: 'A', bits: A4 }, { name: 'B', bits: B4 }],
      // no NAND, MUX, XOR, XNOR, MAJ: with them a ripple comparator of gates costs 44 and SUB4 earns one star (extras)
      palette: ['SUB4', 'NOT', 'AND', 'OR', 'NOR'],
      layout: ioLayout(ins, [80, 120, 160, 200, 300, 340, 380, 420], outs, [180, 450, 110]),
      tests: tableOf('CMP4', ins, outs),
      showRows: abRows([[5, 3], [3, 5], [7, 7], [0, 0], [15, 15], [8, 7], [7, 8], [15, 0], [0, 15], [9, 12], [12, 9], [1, 0], [0, 1], [10, 10], [6, 14], [14, 6]]),
      solution: circuit(parts, base.concat(flags)),
      wrong: [
        { why: 'GT 直接接了 C：相等时 GT 也亮',
          circuit: circuit(parts, base.concat(flags.filter((s) => s !== 'X7.Y-OUT:GT.P').concat(['X1.C-OUT:GT.P']))) },
        { why: 'EQ 只看了最低位 D0',
          circuit: circuit(parts.concat([comp('X8', 'NOT', 800, 540)]), base.concat(flags.filter((s) => s !== 'X6.Y-OUT:EQ.P').concat(['X1.D0-X8.A', 'X8.Y-OUT:EQ.P']))) },
        { why: 'LT 接了没取反的 C：够减时反而亮',
          circuit: circuit(parts, base.concat(flags.filter((s) => s !== 'X2.Y-OUT:LT.P').concat(['X1.C-OUT:LT.P']))) },
      ],
      extras: [{ name: 'ripple comparator of gates, if the palette had XOR and MUX', stars: 3, palette: ['SUB4'].concat(G), circuit: circuit(
        [0, 1, 2, 3].map((i) => comp('X' + (i + 1), 'XOR', 280, 500 - 120 * i)).concat([comp('X5', 'AND', 440, 540), comp('X6', 'MUX', 440, 400), comp('X7', 'MUX', 600, 280),
          comp('X8', 'MUX', 760, 160), comp('X9', 'OR', 440, 220), comp('X10', 'OR', 440, 80), comp('X11', 'NOR', 600, 120), comp('X12', 'NOR', 760, 400)]),
        [0, 1, 2, 3].flatMap((i) => ['IN:A' + i + '.P-X' + (i + 1) + '.A', 'IN:B' + i + '.P-X' + (i + 1) + '.B']).concat([
          'X1.Y-X5.A', 'IN:B0.P-X5.B', 'X5.Y-X6.A', 'IN:B1.P-X6.B', 'X2.Y-X6.S', 'X6.Y-X7.A', 'IN:B2.P-X7.B', 'X3.Y-X7.S', 'X7.Y-X8.A', 'IN:B3.P-X8.B', 'X4.Y-X8.S',
          'X8.Y-OUT:LT.P', 'X4.Y-X10.A', 'X3.Y-X10.B', 'X2.Y-X9.A', 'X1.Y-X9.B', 'X10.Y-X11.A', 'X9.Y-X11.B', 'X11.Y-OUT:EQ.P', 'X8.Y-X12.A', 'X11.Y-X12.B', 'X12.Y-OUT:GT.P'])) }],
      unlocks: 'CMP4',
      hints: [
        '想比较两个数的大小，可以先做一次减法：看 A − B 够不够减、差是不是 0，就能分出三种情况。SUB4 的 C 已经告诉我们够不够减了。',
        '不够减就说明 A 比 B 小，所以 LT 就是 C 取反。差的四位里只要有一个是 1，差就不是 0：可以用或门把 D3、D2、D1、D0 合起来得到这个信号。',
        '把“差不是 0”取反就是 EQ。而 GT 必须同时满足两个条件：是哪两个条件，又该用什么门把它们合起来？只用 7 个零件就能拿三颗星。',
      ],
    }));
  }

  /* ------------------------------------------------------------------ alu-4 两位乘法器 -> MUL2 */
  {
    const ins = ['A1', 'A0', 'B1', 'B0'], outs = ['P3', 'P2', 'P1', 'P0'];
    // the three-star circuit the search found (cost 17): the first HA's carry is already P3 (only 3 × 3 = 9 = 1001 has it)
    const parts = [comp('X1', 'AND', 280, 80), comp('X2', 'AND', 280, 200), comp('X3', 'AND', 280, 320), comp('X4', 'AND', 280, 470),
      comp('X5', 'HA', 500, 260), comp('X6', 'XOR', 700, 140)];
    const pp = ['IN:A1.P-X1.A', 'IN:B1.P-X1.B', 'IN:A1.P-X2.A', 'IN:B0.P-X2.B', 'IN:A0.P-X3.A', 'IN:B1.P-X3.B', 'IN:A0.P-X4.A', 'IN:B0.P-X4.B'];
    const rest = ['X4.Y-OUT:P0.P', 'X2.Y-X5.A', 'X3.Y-X5.B', 'X5.S-OUT:P1.P', 'X1.Y-X6.A', 'X5.C-X6.B', 'X6.Y-OUT:P2.P', 'X5.C-OUT:P3.P'];
    const textbook = circuit(parts.slice(0, 5).concat([comp('X6', 'HA', 700, 140)]),
      pp.concat(['X4.Y-OUT:P0.P', 'X2.Y-X5.A', 'X3.Y-X5.B', 'X5.S-OUT:P1.P', 'X1.Y-X6.A', 'X5.C-X6.B', 'X6.S-OUT:P2.P', 'X6.C-OUT:P3.P']));
    MAIN.push(level({
      id: 'alu-4', num: 4, title: '两位乘法器',
      goal: '计算 P = A × B：A1A0 和 B1B0 都是两位数（0 到 3），积 P3P2P1P0 有四位，例如 3 × 3 = 9 写成 1001。',
      inputs: ins, outputs: outs,
      groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'P', bits: outs }],
      palette: ['AND', 'OR', 'XOR', 'HA', 'FA'],
      layout: ioLayout(ins, [100, 220, 340, 460], outs, [80, 160, 300, 470]),
      tests: tableOf('MUL2', ins, outs),
      solution: circuit(parts, pp.concat(rest)),
      extras: [{ name: 'textbook (4 AND + 2 HA)', circuit: textbook, stars: 1 }],
      wrong: [
        { why: '积的第二位只接了一个部分积：A1B0 和 A0B1 要相加', circuit: circuit(parts, pp.concat(rest.filter((s) => s !== 'X5.S-OUT:P1.P').concat(['X2.Y-OUT:P1.P']))) },
        { why: '进位没有加进 P2：P2 直接接了 A1B1', circuit: circuit(parts, pp.concat(rest.filter((s) => s !== 'X6.Y-OUT:P2.P').concat(['X1.Y-OUT:P2.P']))) },
        { why: 'P3 接了 A1B1：2 × 2 也亮了', circuit: circuit(parts, pp.concat(rest.filter((s) => s !== 'X5.C-OUT:P3.P').concat(['X1.Y-OUT:P3.P']))) },
      ],
      unlocks: 'MUL2',
      hints: [
        '像列竖式做乘法一样：先写下 A × B0 这一行，再把 A × B1 往左错开一位写下一行，然后两行相加。一位乘一位只有 1 × 1 = 1，这正好就是与门。',
        '用 4 个与门算出 A0B0、A1B0、A0B1、A1B1。最低位 P0 直接就是 A0B0；中间那一列是 A1B0 + A0B1，用一个 HA 相加，本位接 P1，进位送去高一列。',
        '在高一列再用一个 HA 把刚才的进位加上 A1B1 也能过关，延迟达标，能拿两颗星。想拿三颗星可以看看：P3 只在哪一行是 1？那一行里第一个 HA 的进位是几？',
      ],
    }));
  }

  /* ------------------------------------------------------------------ alu-5 四乘二 (shift and add) */
  {
    const ins = A4.concat(['B1', 'B0']), outs = ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'];
    // partial products: X1..X4 = A_i B0 (i = 0..3), X5..X8 = A_i B1; adders X9 HA, X10 FA, X11 FA, X12 HA
    const parts = [0, 1, 2, 3].map((i) => comp('X' + (i + 1), 'AND', 270, [530, 450, 370, 290][i]))
      .concat([0, 1, 2, 3].map((i) => comp('X' + (i + 5), 'AND', 430, [450, 370, 290, 210][i])))
      .concat([comp('X9', 'HA', 600, 470), comp('X10', 'FA', 600, 330), comp('X11', 'FA', 600, 160), comp('X12', 'HA', 760, 90)]);
    const pp = [];
    for (let i = 0; i < 4; i++) pp.push('IN:A' + i + '.P-X' + (i + 1) + '.A', 'IN:B0.P-X' + (i + 1) + '.B', 'IN:A' + i + '.P-X' + (i + 5) + '.A', 'IN:B1.P-X' + (i + 5) + '.B');
    const add = ['X1.Y-OUT:P0.P', 'X2.Y-X9.A', 'X5.Y-X9.B', 'X9.S-OUT:P1.P', 'X3.Y-X10.A', 'X6.Y-X10.B', 'X9.C-X10.CIN', 'X10.S-OUT:P2.P',
      'X4.Y-X11.A', 'X7.Y-X11.B', 'X10.COUT-X11.CIN', 'X11.S-OUT:P3.P', 'X8.Y-X12.A', 'X11.COUT-X12.B', 'X12.S-OUT:P4.P', 'X12.C-OUT:P5.P'];
    // one star: the two rows of partial products into one ADD4 (CIN and the top A input left open: they read 0)
    const viaAdd4 = circuit(parts.slice(0, 8).concat([comp('X9', 'ADD4', 650, 330)]), pp.concat(['X1.Y-OUT:P0.P',
      'X2.Y-X9.A0', 'X3.Y-X9.A1', 'X4.Y-X9.A2', 'X5.Y-X9.B0', 'X6.Y-X9.B1', 'X7.Y-X9.B2', 'X8.Y-X9.B3',
      'X9.S0-OUT:P1.P', 'X9.S1-OUT:P2.P', 'X9.S2-OUT:P3.P', 'X9.S3-OUT:P4.P', 'X9.COUT-OUT:P5.P']));
    MAIN.push(level({
      id: 'alu-5', num: 5, title: '移位相加',
      goal: '计算 P = A × B：A 是四位数（0 到 15），B 是两位数（0 到 3），积 P 有六位，例如 15 × 3 = 45 写成 101101。',
      inputs: ins, outputs: outs,
      groups: [{ name: 'A', bits: A4 }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'P', bits: outs }],
      palette: G.concat(['HA', 'FA', 'ADD4', 'MUL2']),
      layout: ioLayout(ins, [80, 140, 200, 260, 400, 460], outs, [90, 160, 230, 330, 470, 540]),
      tests: truthTable(ins, outs, (v) => { const p = num(A4.map((n) => v[n])) * num([v.B1, v.B0]); const b = bits(p, 6); const r = {}; outs.forEach((n, i) => { r[n] = b[i]; }); return r; }),
      solution: circuit(parts, pp.concat(add)),
      extras: [{ name: 'two rows into one ADD4', circuit: viaAdd4, stars: 1 }],
      wrong: [
        { why: '第二行部分积没有错位：A1B0 和 A1B1 加在了一起',
          circuit: circuit(parts, pp.concat(add.map((s) => s.replace('X5.Y-X9.B', 'X6.Y-X9.B').replace('X6.Y-X10.B', 'X5.Y-X10.B')))) },
        { why: '最高位只接了 A3B1，忘了下面传上来的进位',
          circuit: circuit(parts.slice(0, 11), pp.concat(add.filter((s) => !/X12/.test(s)).concat(['X8.Y-OUT:P4.P', 'X11.COUT-OUT:P5.P']))) },
        { why: '只算了 A × B0：B1 那一行没加',
          circuit: circuit(parts.slice(0, 4), pp.filter((s) => /X[1-4]\./.test(s)).concat(['X1.Y-OUT:P0.P', 'X2.Y-OUT:P1.P', 'X3.Y-OUT:P2.P', 'X4.Y-OUT:P3.P'])) },
      ],
      unlocks: null,
      hints: [
        '依然可以像列竖式那样算：A × B0 写一行，A × B1 往左错开一位写下一行，然后两行对齐相加。每个部分积用一个与门，一共需要 8 个与门。',
        '最低位 P0 只有 A0B0 一个数。剩下每一列，都要把这一列的部分积和低一列送来的进位加起来，产生的进位再往高一列送。',
        '把两行部分积塞进一个 ADD4 也能过关，延迟达标，能拿两颗星。试着数一数每一列到底要加几个数：两个数用什么，三个数又该用什么？',
      ],
    }));
  }

  /* ------------------------------------------------------------------ alu-6 一位运算单元 -> ALU1 */
  {
    const ins = ['F1', 'F0', 'A', 'B', 'CIN'], outs = ['Y', 'COUT'];
    const parts = [comp('X1', 'XOR', 300, 340), comp('X2', 'FA', 480, 400), comp('X3', 'MAJ', 300, 150), comp('X4', 'MUX', 680, 220), comp('X5', 'AND', 680, 440)];
    const wires = ['IN:B.P-X1.A', 'IN:F0.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:CIN.P-X2.CIN',
      'IN:A.P-X3.A', 'IN:B.P-X3.B', 'IN:F0.P-X3.C', 'X3.Y-X4.A', 'X2.S-X4.B', 'IN:F1.P-X4.S', 'X4.Y-OUT:Y.P',
      'X2.COUT-X5.A', 'IN:F1.P-X5.B', 'X5.Y-OUT:COUT.P'];
    // the straightforward build: AND, OR and a MUX for the logic half (cost 28, two stars at most)
    const plain = circuit([comp('X1', 'XOR', 300, 340), comp('X2', 'FA', 480, 400), comp('X3', 'AND', 300, 90), comp('X6', 'OR', 300, 200),
      comp('X7', 'MUX', 480, 150), comp('X4', 'MUX', 680, 220), comp('X5', 'AND', 680, 440)],
      ['IN:B.P-X1.A', 'IN:F0.P-X1.B', 'IN:A.P-X2.A', 'X1.Y-X2.B', 'IN:CIN.P-X2.CIN', 'IN:A.P-X3.A', 'IN:B.P-X3.B', 'IN:A.P-X6.A', 'IN:B.P-X6.B',
        'X3.Y-X7.A', 'X6.Y-X7.B', 'IN:F0.P-X7.S', 'X7.Y-X4.A', 'X2.S-X4.B', 'IN:F1.P-X4.S', 'X4.Y-OUT:Y.P', 'X2.COUT-X5.A', 'IN:F1.P-X5.B', 'X5.Y-OUT:COUT.P']);
    MAIN.push(level({
      id: 'alu-6', num: 6, title: '一位运算单元',
      goal: 'F1F0 选算法：00 A 且 B，01 A 或 B（COUT=0）；10 A+B+CIN，11 A+非B+CIN；Y 为本位，COUT 为进位。',
      inputs: ins, outputs: outs,
      groups: [{ name: 'F', bits: ['F1', 'F0'] }],
      palette: G.concat(['HA', 'FA']),
      layout: ioLayout(ins, [80, 160, 280, 360, 460], outs, [220, 440]),
      tests: tableOf('ALU1', ins, outs),
      solution: circuit(parts, wires),
      extras: [{ name: 'AND + OR + MUX for the logic half', circuit: plain, stars: 1 }],
      wrong: [
        { why: 'COUT 直接接了 FA 的进位：与、或两种算法也冒出了进位',
          circuit: circuit(parts.slice(0, 4), wires.filter((s) => !/X5/.test(s)).concat(['X2.COUT-OUT:COUT.P'])) },
        { why: 'B 没有经过异或：11 算成了加法',
          circuit: circuit(parts.slice(1), wires.filter((s) => !/X1/.test(s)).concat(['IN:B.P-X2.B'])) },
        { why: '选择器的两个输入接反了：F1=0 时出的是和',
          circuit: circuit(parts, wires.map((s) => s === 'X3.Y-X4.A' ? 'X3.Y-X4.B' : s === 'X2.S-X4.B' ? 'X2.S-X4.A' : s)) },
      ],
      unlocks: 'ALU1',
      hints: [
        '可以分成两半来做：F1=1 是算术运算，交给 FA 处理；F1=0 是逻辑运算，算出“与”和“或”。最后再用一个 MUX 按 F1 的值挑出 Y。',
        '减法需要把 B 取反，而且只在 F0=1 的时候才取反，异或门正好能充当这样的“取反开关”。逻辑那两档要求 COUT 必须是 0，F1 正好能管住它。',
        '逻辑那一半用与门、或门再加一个按 F0 选择的 MUX 也能过关，延迟达标，能拿两颗星。想拿三颗星可以看看：有个三输入零件，把第三个输入接 F0 就能一个顶三个。',
      ],
    }));
  }

  /* ------------------------------------------------------------------ alu-7 四位运算器 (tier boss) -> ALU4 */
  {
    const ins = ['F1', 'F0'].concat(A4, B4), outs = ['C', 'Y3', 'Y2', 'Y1', 'Y0', 'Z'];
    const sl = [comp('X1', 'ALU1', 300, 420), comp('X2', 'ALU1', 300, 160), comp('X3', 'ALU1', 520, 420), comp('X4', 'ALU1', 520, 160),
      comp('X5', 'OR', 730, 330), comp('X6', 'OR', 730, 440), comp('X7', 'NOR', 730, 530)];
    const wires = (cin0) => {
      const w = [];
      for (let i = 0; i < 4; i++) {
        const x = 'X' + (i + 1);
        w.push('IN:F1.P-' + x + '.F1', 'IN:F0.P-' + x + '.F0', 'IN:A' + i + '.P-' + x + '.A', 'IN:B' + i + '.P-' + x + '.B', x + '.Y-OUT:Y' + i + '.P');
        if (i < 3) w.push(x + '.COUT-X' + (i + 2) + '.CIN');
      }
      if (cin0) w.push(cin0 + '-X1.CIN');
      return w.concat(['X4.COUT-OUT:C.P', 'X4.Y-X5.A', 'X3.Y-X5.B', 'X2.Y-X6.A', 'X1.Y-X6.B', 'X5.Y-X7.A', 'X6.Y-X7.B', 'X7.Y-OUT:Z.P']);
    };
    MAIN.push(level({
      id: 'alu-7', num: 7, title: '四位运算器',
      goal: 'F1F0 选算法：00 与，01 或，10 加，11 减（A − B）。C 是进位，减法时 C=1 表示够减；结果是 0 时 Z 亮。',
      inputs: ins, outputs: outs,
      groups: [{ name: 'F', bits: ['F1', 'F0'] }, { name: 'A', bits: A4 }, { name: 'B', bits: B4 }, { name: 'Y', bits: ['Y3', 'Y2', 'Y1', 'Y0'] }],
      palette: ['ALU1', 'NOT', 'NAND', 'AND', 'OR', 'NOR'],
      layout: ioLayout(ins, [50, 90, 170, 210, 250, 290, 370, 410, 450, 490], outs, [100, 180, 260, 340, 420, 520]),
      tests: tableOf('ALU4', ins, outs),
      showRows: [[0, 0, 12, 10], [0, 1, 12, 10], [1, 0, 12, 10], [1, 1, 12, 10], [1, 0, 9, 7], [1, 1, 9, 7], [1, 1, 7, 9], [1, 1, 6, 6],
        [1, 0, 15, 1], [0, 0, 5, 10], [0, 1, 5, 10], [1, 1, 0, 1], [1, 0, 0, 0], [0, 1, 0, 0], [1, 1, 15, 15], [0, 0, 15, 15]]
        .map(([f1, f0, a, b]) => ((f1 * 2 + f0) * 16 + a) * 16 + b),
      solution: circuit(sl, wires('IN:F0.P')),
      wrong: [
        { why: '最低位的 CIN 空着：减法少加了 1', circuit: circuit(sl, wires(null)) },
        { why: '最低位的 CIN 接了 F1：加法多加了 1', circuit: circuit(sl, wires('IN:F1.P')) },
        { why: 'Z 少看了一位：只要 Y3、Y2、Y1 是 0 就亮', circuit: circuit(sl, wires('IN:F0.P').filter((s) => s !== 'X1.Y-X6.B')) },
        { why: '进位链断了：每一片都从 F0 拿 CIN', circuit: circuit(sl, wires('IN:F0.P').filter((s) => !/COUT-X[234]/.test(s)).concat(['IN:F0.P-X2.CIN', 'IN:F0.P-X3.CIN', 'IN:F0.P-X4.CIN'])) },
      ],
      unlocks: 'ALU4',
      hints: [
        '把四片 ALU1 并排摆好，一片负责一位，做法和四位加法器里的四个 FA 一样：每一片都接同一组 F1、F0，进位一片片往高位传。',
        '做加法时最低位的 CIN 必须是 0，做减法时必须是 1，因为 A − B = A + 非B + 1。灯 Z 要在四位 Y 全是 0 时亮，可以先用或门合起来再取反。',
        '如果最低位的 CIN 空着没接，做减法的每一行就都会少 1。它必须在减法时为 1、加法时为 0：对照一下四种算法的 F1F0，开关里其实有现成的。',
      ],
    }));
  }

  /* ================================================================== side levels (CONTRACT §13: <= 4 inputs) */
  const side = (d) => SIDE.push(level(Object.assign({ side: Number(d.id.slice(-1)), parent: d.id.replace(/s\d$/, '') }, d)));

  // ADD4 (home alu-1)
  side({
    id: 'alu-1s1', title: '大材小用', num: 1.1,
    goal: '用 ADD4 算两位数相加：A1A0 + B1B0 = S2S1S0。没接线的输入按 0 算。',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['S2', 'S1', 'S0'],
    palette: ['ADD4', 'NOT'],
    layout: ioLayout(['A1', 'A0', 'B1', 'B0'], [180, 220, 340, 380], ['S2', 'S1', 'S0'], [260, 340, 420]),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['S2', 'S1', 'S0'], (v) => { const b = bits(num([v.A1, v.A0]) + num([v.B1, v.B0]), 3); return { S2: b[0], S1: b[1], S0: b[2] }; }),
    solution: circuit([comp('X1', 'ADD4', 500, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.S2-OUT:S2.P', 'X1.S1-OUT:S1.P', 'X1.S0-OUT:S0.P']),
    wrong: [
      { why: 'S2 接了 COUT：两位数相加，进位出在 S2，COUT 一直是 0', circuit: circuit([comp('X1', 'ADD4', 500, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.COUT-OUT:S2.P', 'X1.S1-OUT:S1.P', 'X1.S0-OUT:S0.P']) },
      { why: '开关接到了高位引脚 A3A2：和变成了 4 倍', circuit: circuit([comp('X1', 'ADD4', 500, 300)], ['IN:A1.P-X1.A3', 'IN:A0.P-X1.A2', 'IN:B1.P-X1.B3', 'IN:B0.P-X1.B2', 'X1.S2-OUT:S2.P', 'X1.S1-OUT:S1.P', 'X1.S0-OUT:S0.P']) },
    ],
    hints: [
      'ADD4 一口气可以加两个四位数，不过拿它来加两位数也行：只接它的低两位，高位空着就会自动按 0 算。',
      '把 A1、A0 接到 ADD4 的 A1、A0 引脚上，把 B1、B0 接到 B1、B0 上，再把 S1、S0 直接接到同名的灯。',
      '两个两位数相加，最大是 3 + 3 = 6，写成二进制是 110。那第三位结果 S2 该从 ADD4 的哪一个引脚出来呢？1 个零件就能拿三颗星。',
    ],
  });
  side({
    id: 'alu-1s2', title: '乘以三', num: 1.2,
    goal: '计算 P = 3 × A：A 是四位数（0 到 15），积 P 有六位。例如 3 × 5 = 15，写成 001111。',
    inputs: A4, outputs: ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'],
    groups: [{ name: 'A', bits: A4 }, { name: 'P', bits: ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'] }],
    palette: ['ADD4', 'AND'],
    layout: ioLayout(A4, [160, 240, 320, 400], ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], [100, 180, 260, 340, 420, 520]),
    tests: truthTable(A4, ['P5', 'P4', 'P3', 'P2', 'P1', 'P0'], (v) => { const b = bits(3 * num(A4.map((n) => v[n])), 6); return { P5: b[0], P4: b[1], P3: b[2], P2: b[3], P1: b[4], P0: b[5] }; }),
    solution: circuit([comp('X1', 'ADD4', 560, 300)], ['IN:A3.P-X1.A3', 'IN:A2.P-X1.A2', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0',
      'IN:A3.P-X1.B2', 'IN:A2.P-X1.B1', 'IN:A1.P-X1.B0', 'IN:A0.P-OUT:P0.P',
      'X1.COUT-OUT:P5.P', 'X1.S3-OUT:P4.P', 'X1.S2-OUT:P3.P', 'X1.S1-OUT:P2.P', 'X1.S0-OUT:P1.P']),
    wrong: [
      { why: 'A 加了自己：算的是 2 × A', circuit: circuit([comp('X1', 'ADD4', 560, 300)], A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(A4.map((n) => 'IN:' + n + '.P-X1.B' + n.slice(1)),
        ['X1.COUT-OUT:P4.P', 'X1.S3-OUT:P3.P', 'X1.S2-OUT:P2.P', 'X1.S1-OUT:P1.P', 'X1.S0-OUT:P0.P'])) },
      { why: 'P0 没接：最低位悬空', circuit: circuit([comp('X1', 'ADD4', 560, 300)], ['IN:A3.P-X1.A3', 'IN:A2.P-X1.A2', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0',
        'IN:A3.P-X1.B2', 'IN:A2.P-X1.B1', 'IN:A1.P-X1.B0', 'X1.COUT-OUT:P5.P', 'X1.S3-OUT:P4.P', 'X1.S2-OUT:P3.P', 'X1.S1-OUT:P2.P', 'X1.S0-OUT:P1.P']) },
    ],
    hints: [
      '可以把 3 × A 拆成 2 × A + A。在二进制里乘以 2 就是整体往左挪一位、末尾补一个 0，和十进制里乘以 10 是一个道理。',
      '2 × A 不用零件：把 A 的每一位接到高一位的引脚就行。这样 ADD4 的一组输入是 2 × A，另一组是 A。',
      '最低位：2 × A 的末位是 0，所以 P0 等于 A0，不必进 ADD4。剩下的几位，每根线该接 ADD4 的哪一位？',
    ],
  });

  // SUB4 (home alu-2)
  side({
    id: 'alu-2s1', title: '倒计时', num: 2.1, rails: true,
    goal: '计算 D = A − 1，其中 A 是四位数。当 A 为 0 时不够减，C 灯灭，D 绕回 15（也就是 1111）。',
    inputs: A4, outputs: ['C', 'D3', 'D2', 'D1', 'D0'],
    groups: [{ name: 'A', bits: A4 }, { name: 'D', bits: ['D3', 'D2', 'D1', 'D0'] }],
    palette: ['SUB4', 'OR'],
    layout: Object.assign(ioLayout(A4, [160, 220, 280, 340], ['C', 'D3', 'D2', 'D1', 'D0'], [180, 240, 300, 360, 420]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(A4, ['C', 'D3', 'D2', 'D1', 'D0'], (v) => { const a = num(A4.map((n) => v[n])); const b = bits((a + 15) & 15, 4); return { C: a >= 1 ? 1 : 0, D3: b[0], D2: b[1], D1: b[2], D0: b[3] }; }),
    solution: circuit([comp('X1', 'SUB4', 560, 300)], A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(['VDD.P-X1.B0', 'X1.C-OUT:C.P', 'X1.D3-OUT:D3.P', 'X1.D2-OUT:D2.P', 'X1.D1-OUT:D1.P', 'X1.D0-OUT:D0.P'])),
    wrong: [
      { why: '1 接到了 B3：减的是 8', circuit: circuit([comp('X1', 'SUB4', 560, 300)], A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(['VDD.P-X1.B3', 'X1.C-OUT:C.P', 'X1.D3-OUT:D3.P', 'X1.D2-OUT:D2.P', 'X1.D1-OUT:D1.P', 'X1.D0-OUT:D0.P'])) },
      { why: 'B 全空着：减的是 0', circuit: circuit([comp('X1', 'SUB4', 560, 300)], A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(['X1.C-OUT:C.P', 'X1.D3-OUT:D3.P', 'X1.D2-OUT:D2.P', 'X1.D1-OUT:D1.P', 'X1.D0-OUT:D0.P'])) },
    ],
    hints: [
      'SUB4 计算的是 A − B。在这一关里，减数 B 永远是 1，写成四位二进制就是 0001。',
      '一直保持为 1 的信号从电源 VDD 引出来，一直为 0 的从地 GND 引出来，空着不接的输入也会按 0 算。',
      '减数 B 的四个引脚里，只有最低位 B0 应该是 1，把它接到 VDD 就行了。只用 1 个零件就能拿三颗星。',
    ],
  });
  side({
    id: 'alu-2s2', title: '不赊账', num: 2.2,
    goal: '计算 Y = A − B，不够减时就记作 0。A1A0 和 B1B0 都是两位数，例如 3 − 1 得 2，1 − 3 得 0。',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['Y1', 'Y0'],
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'Y', bits: ['Y1', 'Y0'] }],
    palette: ['SUB4', 'AND', 'OR'],
    layout: ioLayout(['A1', 'A0', 'B1', 'B0'], [180, 220, 340, 380], ['Y1', 'Y0'], [260, 400]),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['Y1', 'Y0'], (v) => { const d = Math.max(0, num([v.A1, v.A0]) - num([v.B1, v.B0])); return { Y1: d >> 1, Y0: d & 1 }; }),
    solution: circuit([comp('X1', 'SUB4', 400, 300), comp('X2', 'AND', 680, 260), comp('X3', 'AND', 680, 400)],
      ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.D1-X2.A', 'X1.C-X2.B', 'X1.D0-X3.A', 'X1.C-X3.B', 'X2.Y-OUT:Y1.P', 'X3.Y-OUT:Y0.P']),
    wrong: [
      { why: '只接了差：1 − 3 显示了 2（借位后的差）', circuit: circuit([comp('X1', 'SUB4', 400, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.D1-OUT:Y1.P', 'X1.D0-OUT:Y0.P']) },
      { why: '用或门合上 C：够减时全亮', circuit: circuit([comp('X1', 'SUB4', 400, 300), comp('X2', 'OR', 680, 260), comp('X3', 'OR', 680, 400)],
        ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.D1-X2.A', 'X1.C-X2.B', 'X1.D0-X3.A', 'X1.C-X3.B', 'X2.Y-OUT:Y1.P', 'X3.Y-OUT:Y0.P']) },
    ],
    hints: [
      '先用 SUB4 算出 A − B。够减的时候，差就是最终结果；不够减的时候，差是借过位的数，我们得把它压回 0。',
      'SUB4 的输出 C 已经说明了够不够减：够减时 C 是 1，不够减时 C 是 0。所以差的每一位都要听 C 的指挥。',
      '怎样让一位差做到“C 是 1 时就放行，C 是 0 时就输出 0”呢？哪一种门能这样做？两位各用一个的话，3 个零件就能拿三颗星。',
    ],
  });

  // CMP4 (home alu-3)
  side({
    id: 'alu-3s1', title: '比身高', num: 3.1,
    goal: '比较两个两位数 A1A0 和 B1B0：A 大时 GT 亮，一样大时 EQ 亮，A 小时 LT 亮。',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['GT', 'EQ', 'LT'],
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }],
    palette: ['CMP4', 'ADD4'],
    layout: ioLayout(['A1', 'A0', 'B1', 'B0'], [180, 220, 340, 380], ['GT', 'EQ', 'LT'], [220, 300, 380]),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['GT', 'EQ', 'LT'], (v) => { const a = num([v.A1, v.A0]), b = num([v.B1, v.B0]); return { GT: +(a > b), EQ: +(a === b), LT: +(a < b) }; }),
    solution: circuit([comp('X1', 'CMP4', 500, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.GT-OUT:GT.P', 'X1.EQ-OUT:EQ.P', 'X1.LT-OUT:LT.P']),
    wrong: [
      { why: 'B 接到了 A 的引脚上：GT 和 LT 反了', circuit: circuit([comp('X1', 'CMP4', 500, 300)], ['IN:A1.P-X1.B1', 'IN:A0.P-X1.B0', 'IN:B1.P-X1.A1', 'IN:B0.P-X1.A0', 'X1.GT-OUT:GT.P', 'X1.EQ-OUT:EQ.P', 'X1.LT-OUT:LT.P']) },
      { why: '两位接反了：A1 接到了低位', circuit: circuit([comp('X1', 'CMP4', 500, 300)], ['IN:A1.P-X1.A0', 'IN:A0.P-X1.A1', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.GT-OUT:GT.P', 'X1.EQ-OUT:EQ.P', 'X1.LT-OUT:LT.P']) },
    ],
    hints: [
      'CMP4 比较的是两个四位数，不过两位数也能交给它来比：只要接低两位，高位空着不接就会按 0 算。',
      '把 A1、A0 接到 CMP4 的 A1、A0，把 B1、B0 接到 B1、B0，再把三个输出接到同名的灯上。',
      '高位都空着，两边都按 0 算，比的就是低两位。1 个零件就能拿三颗星：拨几行开关核对一下。',
    ],
  });
  side({
    id: 'alu-3s2', title: '及格线', num: 3.2, rails: true,
    goal: '分数 A 是四位数（0 到 15）。A 不低于 6 分时 OK 亮。',
    inputs: A4, outputs: ['OK'],
    groups: [{ name: 'A', bits: A4 }],
    palette: ['CMP4', 'NOT'],
    layout: Object.assign(ioLayout(A4, [140, 180, 220, 260], ['OK'], [300]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(A4, ['OK'], (v) => ({ OK: num(A4.map((n) => v[n])) >= 6 ? 1 : 0 })),
    solution: circuit([comp('X1', 'CMP4', 480, 300), comp('X2', 'NOT', 700, 340)],
      A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(['VDD.P-X1.B2', 'VDD.P-X1.B1', 'X1.LT-X2.A', 'X2.Y-OUT:OK.P'])),
    wrong: [
      { why: 'OK 接了 GT：正好 6 分没亮', circuit: circuit([comp('X1', 'CMP4', 480, 300)], A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(['VDD.P-X1.B2', 'VDD.P-X1.B1', 'X1.GT-OUT:OK.P'])) },
      { why: '及格线接成了 0011（3 分）', circuit: circuit([comp('X1', 'CMP4', 480, 300), comp('X2', 'NOT', 700, 340)], A4.map((n) => 'IN:' + n + '.P-X1.' + n).concat(['VDD.P-X1.B1', 'VDD.P-X1.B0', 'X1.LT-X2.A', 'X2.Y-OUT:OK.P'])) },
    ],
    hints: [
      '拿 A 和 6 比一比：给 B 那一组不要接开关，直接接成固定的 6。6 写成四位二进制就是 0110。',
      '是 1 的那几位接电源 VDD，是 0 的那几位接地 GND 或者空着不接。这样 CMP4 就会告诉你 A 比 6 大、相等还是小。',
      '“不低于 6”包括正好 6 分，单看 GT 不够。哪一个输出亮，就说明没及格？2 个零件就能拿三颗星。',
    ],
  });

  // MUL2 (home alu-4)
  side({
    id: 'alu-4s1', title: '平方', num: 4.1,
    goal: '计算 P = A × A，其中 A1A0 是两位数，平方结果 P3P2P1P0 有四位。例如 3 × 3 = 9，写成 1001。',
    inputs: ['A1', 'A0'], outputs: ['P3', 'P2', 'P1', 'P0'],
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'P', bits: ['P3', 'P2', 'P1', 'P0'] }],
    palette: ['MUL2', 'HA'],
    layout: ioLayout(['A1', 'A0'], [240, 360], ['P3', 'P2', 'P1', 'P0'], [180, 260, 340, 420]),
    tests: truthTable(['A1', 'A0'], ['P3', 'P2', 'P1', 'P0'], (v) => { const b = bits(num([v.A1, v.A0]) ** 2, 4); return { P3: b[0], P2: b[1], P1: b[2], P0: b[3] }; }),
    solution: circuit([comp('X1', 'MUL2', 500, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:A1.P-X1.B1', 'IN:A0.P-X1.B0', 'X1.P3-OUT:P3.P', 'X1.P2-OUT:P2.P', 'X1.P1-OUT:P1.P', 'X1.P0-OUT:P0.P']),
    wrong: [
      { why: 'B 那一组空着：乘了 0', circuit: circuit([comp('X1', 'MUL2', 500, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'X1.P3-OUT:P3.P', 'X1.P2-OUT:P2.P', 'X1.P1-OUT:P1.P', 'X1.P0-OUT:P0.P']) },
      { why: 'B1、B0 交叉接了：3 × 3 对，2 × 2 错', circuit: circuit([comp('X1', 'MUL2', 500, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:A1.P-X1.B0', 'IN:A0.P-X1.B1', 'X1.P3-OUT:P3.P', 'X1.P2-OUT:P2.P', 'X1.P1-OUT:P1.P', 'X1.P0-OUT:P0.P']) },
    ],
    hints: [
      'MUL2 的功能是把两个两位数相乘。平方其实就是自己乘以自己，所以它的两组输入接的是同一个数。',
      '同一个开关可以拉出好几根导线：把 A1 同时接到 MUL2 的 A1 和 B1 上，A0 也用同样的办法处理。',
      '把四个输出接到同名的灯上，只用 1 个零件就能拿三颗星。接好以后把 A 拨到 3，看看灯是不是显示 1001。',
    ],
  });
  side({
    id: 'alu-4s2', title: '报批', num: 4.2,
    goal: '地块长 A1A0、宽 B1B0。面积 A × B 不小于 4 时 BIG 灯亮；面积是单数时 ODD 灯亮。',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['BIG', 'ODD'],
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }],
    palette: ['MUL2', 'OR'],
    layout: ioLayout(['A1', 'A0', 'B1', 'B0'], [180, 220, 340, 380], ['BIG', 'ODD'], [220, 400]),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['BIG', 'ODD'], (v) => { const p = num([v.A1, v.A0]) * num([v.B1, v.B0]); return { BIG: +(p >= 4), ODD: p & 1 }; }),
    solution: circuit([comp('X1', 'MUL2', 420, 300), comp('X2', 'OR', 680, 220)],
      ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.P3-X2.A', 'X1.P2-X2.B', 'X2.Y-OUT:BIG.P', 'X1.P0-OUT:ODD.P']),
    wrong: [
      { why: 'BIG 只接了 P2：9 = 1001 没亮', circuit: circuit([comp('X1', 'MUL2', 420, 300)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.P2-OUT:BIG.P', 'X1.P0-OUT:ODD.P']) },
      { why: 'ODD 接了 P1', circuit: circuit([comp('X1', 'MUL2', 420, 300), comp('X2', 'OR', 680, 220)], ['IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.P3-X2.A', 'X1.P2-X2.B', 'X2.Y-OUT:BIG.P', 'X1.P1-OUT:ODD.P']) },
    ],
    hints: [
      '先用 MUL2 算出地块的面积 P3P2P1P0，两盏灯都要看这四位结果。',
      '单数的二进制，最低位是 1。不小于 4 的数，P3、P2 里至少有一个是 1。',
      'ODD 可以直接接上一个输出引脚，而 BIG 得看两位，需要再加一个门。2 个零件就能拿三颗星。',
    ],
  });

  // ALU1 (home alu-6)
  side({
    id: 'alu-6s1', title: '四种算法', num: 6.1,
    goal: '把 ALU1 接起来：F1F0 = 00 是与，01 是或，10 是加，11 是加非B。没有接线的 CIN 按 0 算。',
    inputs: ['F1', 'F0', 'A', 'B'], outputs: ['Y', 'COUT'],
    groups: [{ name: 'F', bits: ['F1', 'F0'] }],
    palette: ['ALU1', 'OR'],
    layout: ioLayout(['F1', 'F0', 'A', 'B'], [140, 200, 320, 380], ['Y', 'COUT'], [260, 340]),
    tests: truthTable(['F1', 'F0', 'A', 'B'], ['Y', 'COUT'], (v) => { const o = SPICE.LIB.ALU1.eval([v.F1, v.F0, v.A, v.B, 0]); return { Y: o[0], COUT: o[1] }; }),
    solution: circuit([comp('X1', 'ALU1', 500, 300)], ['IN:F1.P-X1.F1', 'IN:F0.P-X1.F0', 'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'X1.COUT-OUT:COUT.P']),
    wrong: [
      { why: 'F1、F0 接反了：与、加两种算法换了位置', circuit: circuit([comp('X1', 'ALU1', 500, 300)], ['IN:F1.P-X1.F0', 'IN:F0.P-X1.F1', 'IN:A.P-X1.A', 'IN:B.P-X1.B', 'X1.Y-OUT:Y.P', 'X1.COUT-OUT:COUT.P']) },
      { why: '开关 B 接到了 CIN', circuit: circuit([comp('X1', 'ALU1', 500, 300)], ['IN:F1.P-X1.F1', 'IN:F0.P-X1.F0', 'IN:A.P-X1.A', 'IN:B.P-X1.CIN', 'X1.Y-OUT:Y.P', 'X1.COUT-OUT:COUT.P']) },
    ],
    hints: [
      'ALU1 就是上一关的电路：F1、F0 选算法，A、B 是两个数，CIN 是低位送来的进位。',
      '把四个开关接到 ALU1 的同名引脚上，CIN 空着不接；再把输出 Y 和 COUT 接到同名的灯上。',
      '接好后可以拨成 F1F0 = 11、A=0、B=0 试试：0 加上非 0 等于 1。只用 1 个零件就能拿三颗星。',
    ],
  });
  side({
    id: 'alu-6s2', title: '两片拼一起', num: 6.2, rails: true,
    goal: '用 ALU1 搭出两位加法：A1A0 + B1B0 = C S1 S0（C 是进位）。',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['C', 'S1', 'S0'],
    groups: [{ name: 'A', bits: ['A1', 'A0'] }, { name: 'B', bits: ['B1', 'B0'] }, { name: 'S', bits: ['C', 'S1', 'S0'] }],
    palette: ['ALU1', 'OR'],
    layout: Object.assign(ioLayout(['A1', 'A0', 'B1', 'B0'], [180, 220, 340, 380], ['C', 'S1', 'S0'], [160, 240, 420]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['C', 'S1', 'S0'], (v) => { const b = bits(num([v.A1, v.A0]) + num([v.B1, v.B0]), 3); return { C: b[0], S1: b[1], S0: b[2] }; }),
    solution: circuit([comp('X1', 'ALU1', 340, 400), comp('X2', 'ALU1', 600, 220)],
      ['VDD.P-X1.F1', 'VDD.P-X2.F1', 'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.COUT-X2.CIN', 'X1.Y-OUT:S0.P', 'X2.Y-OUT:S1.P', 'X2.COUT-OUT:C.P']),
    wrong: [
      { why: 'F1 空着：算的是“与”', circuit: circuit([comp('X1', 'ALU1', 340, 400), comp('X2', 'ALU1', 600, 220)],
        ['IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.COUT-X2.CIN', 'X1.Y-OUT:S0.P', 'X2.Y-OUT:S1.P', 'X2.COUT-OUT:C.P']) },
      { why: '进位没有传给高位那一片', circuit: circuit([comp('X1', 'ALU1', 340, 400), comp('X2', 'ALU1', 600, 220)],
        ['VDD.P-X1.F1', 'VDD.P-X2.F1', 'IN:A0.P-X1.A', 'IN:B0.P-X1.B', 'IN:A1.P-X2.A', 'IN:B1.P-X2.B', 'X1.Y-OUT:S0.P', 'X2.Y-OUT:S1.P', 'X2.COUT-OUT:C.P']) },
    ],
    hints: [
      '一片 ALU1 负责一位：低位放一片，高位放一片。两片都要做加法运算，所以它们的 F1F0 应该都设成 10。',
      '让 F1 一直保持为 1，就接到电源 VDD 上；让 F0 一直保持为 0，就接到地 GND 或者空着不接。',
      '低位那一片的 COUT 必须送到哪里，高位那一片才能算对呢？只用 2 个零件就能拿三颗星。',
    ],
  });

  // ALU4 (home alu-7)
  side({
    id: 'alu-7s1', title: '对暗号', num: 7.1, rails: true,
    goal: '当两位暗号 A1A0 和 B1B0 一样时，EQ 灯亮。',
    inputs: ['A1', 'A0', 'B1', 'B0'], outputs: ['EQ'],
    palette: ['ALU4', 'OR'],
    layout: Object.assign(ioLayout(['A1', 'A0', 'B1', 'B0'], [200, 240, 360, 400], ['EQ'], [300]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(['A1', 'A0', 'B1', 'B0'], ['EQ'], (v) => ({ EQ: +(v.A1 === v.B1 && v.A0 === v.B0) })),
    solution: circuit([comp('X1', 'ALU4', 520, 320)], ['VDD.P-X1.F1', 'VDD.P-X1.F0', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.Z-OUT:EQ.P']),
    wrong: [
      { why: '算的是加法：只有两个都是 00 时才亮', circuit: circuit([comp('X1', 'ALU4', 520, 320)], ['VDD.P-X1.F1', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.Z-OUT:EQ.P']) },
      { why: 'EQ 接了 C：够减就亮', circuit: circuit([comp('X1', 'ALU4', 520, 320)], ['VDD.P-X1.F1', 'VDD.P-X1.F0', 'IN:A1.P-X1.A1', 'IN:A0.P-X1.A0', 'IN:B1.P-X1.B1', 'IN:B0.P-X1.B0', 'X1.C-OUT:EQ.P']) },
    ],
    hints: [
      '两个数一样，它们的差就是 0。ALU4 能做减法，还有一盏 Z 灯专门报“结果是 0”。',
      'F1F0 = 11 是减法：两个选择引脚都接电源 VDD。暗号接 A、B 的低两位，高位空着。',
      '减法做好了，哪一个输出正好说明“差是 0”？1 个零件就能拿三颗星。',
    ],
  });
  side({
    id: 'alu-7s2', title: '相反数', num: 7.2, rails: true,
    goal: '计算 N = −A：A 是一个四位数，N 是 0 − A 的四位补码，例如 A=1 时 N=1111，A=0 时 N=0000。',
    inputs: A4, outputs: ['N3', 'N2', 'N1', 'N0'],
    groups: [{ name: 'A', bits: A4 }, { name: 'N', bits: ['N3', 'N2', 'N1', 'N0'] }],
    palette: ['ALU4', 'AND'],
    layout: Object.assign(ioLayout(A4, [260, 300, 340, 380], ['N3', 'N2', 'N1', 'N0'], [220, 300, 380, 460]), { GND: { x: 800, y: 560 } }),
    tests: truthTable(A4, ['N3', 'N2', 'N1', 'N0'], (v) => { const b = bits((16 - num(A4.map((n) => v[n]))) & 15, 4); return { N3: b[0], N2: b[1], N1: b[2], N0: b[3] }; }),
    solution: circuit([comp('X1', 'ALU4', 560, 320)], ['VDD.P-X1.F1', 'VDD.P-X1.F0'].concat(A4.map((n) => 'IN:' + n + '.P-X1.B' + n.slice(1)), ['X1.Y3-OUT:N3.P', 'X1.Y2-OUT:N2.P', 'X1.Y1-OUT:N1.P', 'X1.Y0-OUT:N0.P'])),
    wrong: [
      { why: 'A 接在了 A 那一组：算的是 A − 0', circuit: circuit([comp('X1', 'ALU4', 560, 320)], ['VDD.P-X1.F1', 'VDD.P-X1.F0'].concat(A4.map((n) => 'IN:' + n + '.P-X1.' + n), ['X1.Y3-OUT:N3.P', 'X1.Y2-OUT:N2.P', 'X1.Y1-OUT:N1.P', 'X1.Y0-OUT:N0.P'])) },
      { why: 'F0 空着：算的是 0 + A', circuit: circuit([comp('X1', 'ALU4', 560, 320)], ['VDD.P-X1.F1'].concat(A4.map((n) => 'IN:' + n + '.P-X1.B' + n.slice(1)), ['X1.Y3-OUT:N3.P', 'X1.Y2-OUT:N2.P', 'X1.Y1-OUT:N1.P', 'X1.Y0-OUT:N0.P'])) },
    ],
    hints: [
      '−A 就是 0 − A。ALU4 会做减法：F1F0 = 11。',
      '被减数是 0：ALU4 的 A 那一组全空着，或者都接地 GND。开关 A 该接到另一组。',
      '选择引脚接好，开关接到减数那一组，Y 接 N。1 个零件就能拿三颗星：A=1 时 N 是不是 1111？',
    ],
  });

  return { MAIN, SIDE };
};
