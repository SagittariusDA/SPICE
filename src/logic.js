/* SPICE — logic.js
 * Component library, circuit helpers, SPICE netlist <-> circuit, simulation, level runner.
 * Pure data + functions: never touches document/window (runs under Node tests too).
 * See docs/CONTRACT.md sections 1–5.
 */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};

  /* ======================================================================
   * Small helpers
   * ==================================================================== */

  const bit = (v) => (v ? 1 : 0);
  const pin = (name, dir) => ({ name, dir });
  const up = (s) => String(s).toUpperCase();
  const isNum = (v) => typeof v === 'number' && isFinite(v);
  /** Counts in running Chinese text: 2 -> '两', 3 -> '三', … 10 -> '十', more -> '多'. */
  const cnCount = (n) => ['零', '一', '两', '三', '四', '五', '六', '七', '八', '九', '十'][n] || '多';
  // Every message below is a keyed string of src/i18n/zh-CN.js (CONTRACT §14): T(key, params) gives it in the
  // game's language, the Chinese one when no translation has the key (and always under Node).
  if (!SPICE.I18N && typeof module !== 'undefined' && module.exports && typeof require === 'function') require('./i18n.js');
  const T = (key, params) => (SPICE.I18N ? SPICE.I18N.t(key, params) : key);
  const SEP = () => T('list.sep');
  /** 「两个输出」: a count and a noun, as the language writes it ({cn} = 两, {n} = 2). */
  const counted = (n, noun) => T('logic.counted', { cn: cnCount(n), n: n, noun: noun });

  /** Natural, case-insensitive id order: M2 < M10, IN:A < IN:B < M1 < X1. */
  function natCompare(a, b) {
    const re = /(\d+)|(\D+)/g;
    const ax = up(a).match(re) || [];
    const bx = up(b).match(re) || [];
    const n = Math.min(ax.length, bx.length);
    for (let i = 0; i < n; i++) {
      const x = ax[i], y = bx[i];
      if (x === y) continue;
      const xd = /^\d/.test(x), yd = /^\d/.test(y);
      if (xd && yd) {
        const d = Number(x) - Number(y);
        if (d) return d;
        return x.length - y.length;
      }
      return x < y ? -1 : 1;
    }
    if (ax.length !== bx.length) return ax.length - bx.length;
    const sa = String(a), sb = String(b);
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }

  /** Union-find over string (or number) keys; keys are added on first use. */
  function makeUF() {
    const parent = new Map();
    function find(x) {
      if (!parent.has(x)) { parent.set(x, x); return x; }
      let r = x;
      while (parent.get(r) !== r) r = parent.get(r);
      while (parent.get(x) !== r) { const n = parent.get(x); parent.set(x, r); x = n; }
      return r;
    }
    function union(a, b) {
      const ra = find(a), rb = find(b);
      if (ra !== rb) parent.set(rb, ra);
      return ra !== rb;
    }
    return { find, union };
  }

  /** "X1.Y" -> { comp: 'X1', pin: 'Y' } (component ids may contain ':', pin names never contain '.'). */
  function splitPinKey(key) {
    const i = key.lastIndexOf('.');
    return { comp: key.slice(0, i), pin: key.slice(i + 1) };
  }

  /** Pad a netlist statement so that its ';' comment starts in column 24 (as in the contract examples). */
  function withComment(code, comment) {
    return (code.length < 23 ? code.padEnd(23) : code + ' ') + '; ' + comment;
  }

  /** 10000 -> '10k', 4700 -> '4.7k', 1e6 -> '1meg', 470 -> '470'. */
  function formatOhms(v) {
    const clean = (x) => String(Number(x.toPrecision(6)));
    if (v >= 1e6) return clean(v / 1e6) + 'meg';
    if (v >= 1e3) return clean(v / 1e3) + 'k';
    if (v > 0 && v < 1) return clean(v * 1e3) + 'm';
    return clean(v);
  }

  /** SPICE number with optional k / meg / m suffix and optional unit (ohm, Ω, v). NaN if unreadable. */
  function parseSpiceNumber(tok) {
    const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(meg|k|m)?(?:ohms?|Ω|v)?$/i.exec(String(tok));
    if (!m) return NaN;
    const mult = { meg: 1e6, k: 1e3, m: 1e-3 }[(m[2] || '').toLowerCase()] || 1;
    return Number(m[1]) * mult;
  }

  /* ======================================================================
   * 1. Component library
   * ==================================================================== */

  const LIB = {
    IN: {
      type: 'IN', name: '输入', short: 'IN', mode: 'io',
      pins: [pin('P', 'out')],
      desc: '关卡提供的输入开关：点一下就在 0 和 1 之间切换。在晶体管关卡里它提供强 0 和强 1。',
    },
    OUT: {
      type: 'OUT', name: '输出', short: 'OUT', mode: 'io',
      pins: [pin('P', 'in')],
      desc: '输出指示灯：读到 1 就亮，读到 0 就灭；没接上信号时显示悬空（Z），信号冲突时显示 X。',
    },
    VDD: {
      type: 'VDD', name: '电源', short: 'VDD', mode: 'io',
      pins: [pin('P', 'out')],
      desc: '电源轨：永远提供强 1（5V）。',
    },
    GND: {
      type: 'GND', name: '地', short: 'GND', mode: 'io',
      pins: [pin('P', 'out')],
      desc: '接地：永远提供强 0（0V）。',
    },
    NMOS: {
      type: 'NMOS', name: 'N 型晶体管', short: 'NMOS', mode: 'switch', spice: 'M',
      pins: [pin('D', 'io'), pin('G', 'in'), pin('S', 'io')],
      desc: '栅极 G 为 1 时，漏极 D 和源极 S 之间导通；G 为 0 时断开。最擅长把输出拉到地（0）。',
    },
    PMOS: {
      type: 'PMOS', name: 'P 型晶体管', short: 'PMOS', mode: 'switch', spice: 'M',
      pins: [pin('D', 'io'), pin('G', 'in'), pin('S', 'io')],
      desc: '栅极 G 为 0 时，D 和 S 之间导通；G 为 1 时断开（栅极上的小圆圈代表“取反”）。最擅长把输出拉到电源（1）。',
    },
    R: {
      type: 'R', name: '电阻', short: 'R', mode: 'switch', spice: 'R',
      pins: [pin('1', 'io'), pin('2', 'io')],
      defaultValue: 10000,
      desc: '弱连接：能把没人驱动的线轻轻拉到 1 或 0（上拉或下拉），但拗不过晶体管的强信号。默认 10kΩ。',
    },
  };

  function defGate(type, name, inNames, outNames, fn, cost, delay, desc) {
    LIB[type] = {
      type, name, short: type, mode: 'gate',
      pins: inNames.map((n) => pin(n, 'in')).concat(outNames.map((n) => pin(n, 'out'))),
      desc,
      eval: (ins) => fn(...ins.map(bit)).map(bit),
      cost, delay,
    };
  }

  defGate('NAND', '与非门', ['A', 'B'], ['Y'], (a, b) => [!(a && b)], 1, 1,
    '两个输入都是 1 时输出 0，否则输出 1。它是万能门，其他逻辑门都能用它拼出来。');
  defGate('NOT', '非门', ['A'], ['Y'], (a) => [!a], 1, 1,
    '把输入信号反过来：1 变成 0，0 变成 1。');
  defGate('AND', '与门', ['A', 'B'], ['Y'], (a, b) => [a && b], 2, 2,
    '两个输入都是 1 时输出 1，否则输出 0。');
  defGate('OR', '或门', ['A', 'B'], ['Y'], (a, b) => [a || b], 3, 2,
    '只要至少有一个输入是 1，输出就是 1。');
  defGate('NOR', '或非门', ['A', 'B'], ['Y'], (a, b) => [!(a || b)], 4, 3,
    '两个输入都是 0 时输出 1，否则输出 0。');
  defGate('XOR', '异或门', ['A', 'B'], ['Y'], (a, b) => [a !== b], 4, 3,
    '两个输入不一样时输出 1，一样时输出 0。');
  defGate('XNOR', '同或门', ['A', 'B'], ['Y'], (a, b) => [a === b], 5, 4,
    '两个输入一样时输出 1，不一样时输出 0。');
  defGate('MUX', '二选一选择器', ['A', 'B', 'S'], ['Y'], (a, b, s) => [s ? b : a], 4, 3,
    '选择端 S 为 0 时输出 0 脚的信号，为 1 时输出 1 脚的信号。');
  defGate('MAJ', '三人表决器', ['A', 'B', 'C'], ['Y'], (a, b, c) => [a + b + c >= 2], 6, 4,
    '三个输入里至少有两个为 1 时输出 1（也就是少数服从多数）。');
  defGate('HA', '半加器', ['A', 'B'], ['S', 'C'], (a, b) => [a !== b, a && b], 5, 3,
    '把两个一位二进制数相加：S 是本位和（A 异或 B），C 是进位（A 与 B）。');
  defGate('FA', '全加器', ['A', 'B', 'CIN'], ['S', 'COUT'],
    (a, b, c) => [(a + b + c) % 2 === 1, a + b + c >= 2], 9, 6,
    '把两个一位二进制数以及低位进位 CIN 相加：S 是本位和，COUT 是向高位的进位。');

  // Tier 4 (运算器) chips. cost / delay = the cheapest flat NAND build we know (the HA / FA rule);
  // builds in tools/design-v14/nand.js. Pins in SPICE order, MSB first; inputs then outputs.
  const vNum = (v) => v.reduce((s, b) => s * 2 + (b ? 1 : 0), 0);
  const vBits = (x, n) => Array.from({ length: n }, (_, i) => (x >> (n - 1 - i)) & 1);
  defGate('ADD4', '四位加法器', ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0', 'CIN'], ['COUT', 'S3', 'S2', 'S1', 'S0'],
    (...v) => vBits(vNum(v.slice(0, 4)) + vNum(v.slice(4, 8)) + v[8], 5), 36, 12,
    '把两个四位二进制数 A3A2A1A0、B3B2B1B0 和进位 CIN 相加：S3S2S1S0 是和，COUT 是第五位进位。');
  defGate('SUB4', '四位减法器', ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'], ['C', 'D3', 'D2', 'D1', 'D0'],
    (...v) => { const a = vNum(v.slice(0, 4)), b = vNum(v.slice(4, 8)); return [a >= b ? 1 : 0].concat(vBits((a - b + 16) & 15, 4)); }, 40, 13,
    '计算四位减法 D3D2D1D0 = A − B。够减时 C=1；不够减时 C=0，D 显示借了 16 之后的差（补码）。');
  defGate('CMP4', '四位比较器', ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'], ['GT', 'EQ', 'LT'],
    (...v) => { const a = vNum(v.slice(0, 4)), b = vNum(v.slice(4, 8)); return [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0]; }, 44, 14,
    '比较两个四位数 A 和 B：A 大于 B 时 GT=1，相等时 EQ=1，小于时 LT=1。');
  defGate('MUL2', '两位乘法器', ['A1', 'A0', 'B1', 'B0'], ['P3', 'P2', 'P1', 'P0'],
    (...v) => vBits(vNum(v.slice(0, 2)) * vNum(v.slice(2, 4)), 4), 14, 4,
    '计算 P3P2P1P0 = A1A0 × B1B0，也就是两个两位数相乘，积最多有四位。');
  defGate('ALU1', '一位运算单元', ['F1', 'F0', 'A', 'B', 'CIN'], ['Y', 'COUT'],
    (f1, f0, a, b, c) => {
      if (!f1) return [f0 ? (a || b) : (a && b), 0];
      const s = (a ? 1 : 0) + ((f0 ? !b : b) ? 1 : 0) + (c ? 1 : 0);
      return [s & 1, s >> 1];
    }, 25, 11,
    '一位运算单元：F1F0 = 00 时 Y = A 且 B，01 时 Y = A 或 B（这两种 COUT=0）；10 时算 A + B + CIN，11 时算 A + 非B + CIN。');
  defGate('ALU4', '四位运算器', ['F1', 'F0', 'A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'], ['C', 'Y3', 'Y2', 'Y1', 'Y0', 'Z'],
    (...v) => {
      const f1 = v[0], f0 = v[1], a = vNum(v.slice(2, 6)), b = vNum(v.slice(6, 10));
      let y, c = 0;
      if (!f1) y = f0 ? (a | b) : (a & b);
      else if (!f0) { y = (a + b) & 15; c = (a + b) >> 4; }
      else { y = (a - b + 16) & 15; c = a >= b ? 1 : 0; }
      return [c].concat(vBits(y, 4), [y === 0 ? 1 : 0]);
    }, 104, 22,
    '四位运算器：F1F0 = 00 与，01 或，10 加，11 减（A − B）。C 是进位（减法时 C=1 表示够减），Z=1 表示结果是 0。');

  // Tier 5 (时序与存储器, v1.5): parts with memory. Two kinds, both state machines (CONTRACT §1 'Parts with memory';
  // the sequential engine of section 4b runs them, the combinational one never does):
  //  - level: true (SR, DLATCH): next(s, v) = the state for the inputs v, taken whenever an input changes;
  //    out(s) = the outputs.
  //  - clocked: true (DFF … ACC): next(s, v) = the state after a rising edge on the pin `clock`; out(s, v) = the
  //    outputs, which may read only the pins of comb.pins (RAM2's A), comb.delay after such a pin changes.
  // s = `state` bits, v = { pin: 0 | 1 }. next / out answer 0 / 1, or null for "not known" (SR with S = R = 1);
  // the engine extends them to X inputs and X state by trying both values. cost / delay = the cheapest flat NAND
  // build we know that passes the part's home level (tools/design-v15/nand.js); a clocked part's delay is clock →
  // output. `eval` is what the combinational engine sees (a level that is not a sequence level): every output 0.
  function defSeq(type, name, kind, inNames, outNames, o) {
    LIB[type] = {
      type, name, short: type, mode: 'gate',
      pins: inNames.map((n) => pin(n, 'in')).concat(outNames.map((n) => pin(n, 'out'))),
      desc: o.desc,
      eval: () => outNames.map(() => 0),
      cost: o.cost, delay: o.delay,
      state: o.state, next: o.next, out: o.out, comb: o.comb || null,
    };
    if (kind === 'level') LIB[type].level = true;
    else { LIB[type].clocked = true; LIB[type].clock = o.clock || 'CLK'; }
  }
  const D4 = ['D3', 'D2', 'D1', 'D0'], Q4 = ['Q3', 'Q2', 'Q1', 'Q0'], B4 = ['B3', 'B2', 'B1', 'B0'], DI4 = ['DI3', 'DI2', 'DI1', 'DI0'];
  defSeq('SR', '置位复位锁存器', 'level', ['S', 'R'], ['Q', 'QN'], {
    state: 1, cost: 4, delay: 3,
    // S = R = 1 is not allowed: the state is not known (a NAND build shows Q = QN = 1, the two-NOR build 0 and 0)
    next: (s, v) => (v.S && v.R ? [null] : v.S ? [1] : v.R ? [0] : s.slice()),
    out: (s) => [s[0], s[0] == null ? null : 1 - s[0]],
    desc: 'S=1 时 Q 变 1（置位），R=1 时 Q 变 0（复位），都是 0 时 Q 保持不变。QN 始终和 Q 相反。S 和 R 不能同时为 1，否则 Q 变成未知。',
  });
  defSeq('DLATCH', 'D 锁存器', 'level', ['D', 'E'], ['Q'], {
    state: 1, cost: 4, delay: 4,
    next: (s, v) => (v.E ? [v.D] : s.slice()),
    out: (s) => [s[0]],
    desc: 'E=1 时 Q 跟着 D 变化（透明状态）；E=0 时 Q 锁住，保留 E 变 0 那一刻的值。',
  });
  defSeq('DFF', 'D 触发器', 'clocked', ['D', 'CLK'], ['Q'], {
    state: 1, cost: 8, delay: 6,
    next: (s, v) => [v.D],
    out: (s) => [s[0]],
    desc: '只在 CLK 从 0 变到 1 的那一瞬（上升沿）把 D 存进来，其余时候 Q 不变。刚上电时 Q 是未知的。',
  });
  defSeq('REG4', '四位寄存器', 'clocked', D4.concat(['LD', 'CLK']), Q4, {
    state: 4, cost: 45, delay: 6,
    next: (s, v) => (v.LD ? D4.map((n) => v[n]) : s.slice()),
    out: (s) => s.slice(),
    desc: '在 CLK 上升沿时：LD=1 就把 D3D2D1D0 存进来，LD=0 就保持原来的数；Q3Q2Q1Q0 是当前存着的数。刚上电时未知。',
  });
  defSeq('CNT4', '四位计数器', 'clocked', D4.concat(['LD', 'CLK']), Q4, {
    state: 4, cost: 60, delay: 6,
    next: (s, v) => (v.LD ? D4.map((n) => v[n]) : vBits((vNum(s) + 1) & 15, 4)),
    out: (s) => s.slice(),
    desc: '在 CLK 上升沿时：LD=1 就装入 D3D2D1D0，LD=0 就加 1（15 再加 1 回到 0）。刚上电时未知，需先装入一个数。',
  });
  defSeq('RAM2', '两格存储器', 'clocked', ['A'].concat(DI4, ['WE', 'CLK']), ['DO3', 'DO2', 'DO1', 'DO0'], {
    state: 8, cost: 105, delay: 8, comb: { pins: ['A'], delay: 3 },
    next: (s, v) => {
      const t = s.slice();
      if (v.WE) { const o = v.A ? 4 : 0; DI4.forEach((n, i) => { t[o + i] = v[n]; }); }
      return t;
    },
    out: (s, v) => (v.A ? s.slice(4, 8) : s.slice(0, 4)),
    desc: '共两格，每格存一个四位数。DO 始终显示第 A 格（A=0 或 1）。在 CLK 上升沿时，WE=1 就把 DI 写进第 A 格。刚上电时两格都未知。',
  });
  defSeq('ACC', '累加器', 'clocked', ['F1', 'F0'].concat(B4, ['LD', 'EN', 'CLK']), Q4.concat(['Z']), {
    state: 4, cost: 159, delay: 11,
    next: (s, v) => {
      const b = vNum(B4.map((n) => v[n]));
      if (v.LD) return vBits(b, 4);
      if (!v.EN) return s.slice();
      const a = vNum(s); // ALU4's Y
      return vBits(!v.F1 ? (v.F0 ? (a | b) : (a & b)) : v.F0 ? (a - b + 16) & 15 : (a + b) & 15, 4);
    },
    out: (s) => s.concat([vNum(s) === 0 ? 1 : 0]),
    desc: '在 CLK 上升沿时：LD=1 就装入 B；否则 EN=1 时按 F1F0 算 ACC = ACC 与/或/加/减 B（00 与，01 或，10 加，11 减）；都为 0 时保持。Z=1 表示存着的数是 0。',
  });

  // Tier 6 and 7 (CANCER v1.6, SPICE v1.7): parts of the board mode 'analog', where a wire carries volts. They have no
  // cost and no delay; what they do is in analog.js (models, equations). `spice`: the letter of their netlist line.
  // R, NMOS and PMOS live in both worlds: `analog.desc` is what the 零件栏 and the part card say in volts.
  function defAnalog(type, name, letter, pins, desc) {
    LIB[type] = { type, name, short: type, mode: 'analog', spice: letter, pins, desc };
  }
  defAnalog('C', '电容', 'C', [pin('1', 'io'), pin('2', 'io')],
    '存电的小桶：灌进电流时两端电压慢慢上升，放出电流时慢慢下降，容量越大变化越慢。不动的直流电压过不去。');
  defAnalog('D', '二极管', 'D', [pin('A', 'io'), pin('K', 'io')],
    '单行道：A 端比 K 端高出约 0.7 V 才导通，反过来就会堵死。');
  defAnalog('DZ', '稳压管', 'D', [pin('A', 'io'), pin('K', 'io')],
    '正向接法和普通二极管一样。反向接时，K 端比 A 端高出 5.1 V 才导通，把多出来的电压压住。');
  defAnalog('NPN', '三极管', 'Q', [pin('C', 'io'), pin('B', 'io'), pin('E', 'io')],
    '基极 B 进一份小电流，集电极 C 就放过一百份大电流，一起从发射极 E 流出去。导通时 B 比 E 高约 0.7 V。');
  defAnalog('INV', '反相器', 'X', [pin('A', 'in'), pin('Y', 'out')],
    '「翻转点」那一关造出的反相器：输入过了 2.5 V 输出就会翻转。每经过一只大约耽误 50 ns。');
  // What the SPICE tier hands over (v1.7): a reset and a clock for the boards of the processor tier. No 零件栏 offers them
  // yet and no engine runs them: the result card and 说明 → 零件 show them.
  LIB.POR = { type: 'POR', name: '上电复位', short: 'POR', mode: 'gate', pins: [pin('RST', 'out')],
    desc: '「上电复位」那一关造出的电路：一通电 RST 先是 1，过一小会儿变成 0，以后不再变化。' };
  LIB.CLKGEN = { type: 'CLKGEN', name: '时钟', short: 'CLKGEN', mode: 'gate', pins: [pin('CLK', 'out')],
    desc: '「自己的时钟」那一关造出的振荡器：CLK 自己在 0 和 1 之间翻转，一拍 12 µs，够信号走过 240 级门。' };
  LIB.R.analog = { desc: '电流 = 两端的电压 ÷ 阻值。阻值越大，电流越小，耗费的电也越少。' };
  LIB.NMOS.analog = { desc: '栅极 G 比源极 S 高出 0.7 V 才开始导通。电压高得越多、沟道越宽，下拉得就越狠。' };
  LIB.PMOS.analog = { desc: '和 NMOS 相反：栅极 G 比源极 S 低 0.7 V 以上才导通。在同样宽度下，驱动力只有 NMOS 的五分之二。' };

  SPICE.LIB = LIB;

  /** The text of a part on a board of this mode: R, NMOS and PMOS have a second one for the analog levels. */
  SPICE.partDesc = function partDesc(type, mode) {
    const lib = LIB[type];
    if (!lib) return '';
    return (mode === 'analog' && lib.analog && lib.analog.desc) || lib.desc || '';
  };

  /**
   * v1.4: what a group of level.groups shows for its number (CONTRACT §6 'Groups'). `n` is the group's bits read
   * as an unsigned binary number, MSB first. -> the level's word for that value (group.labels), else the number in
   * decimal; a group with `signed: true` reads its bits as two's complement (1111 -> 「−1」, with the minus sign
   * U+2212). One rule for the 真值表, the status line, the fail message (ui.js) and the bracket on the board
   * (editor.js).
   */
  SPICE.groupNumber = function groupNumber(group, n) {
    const w = group && Array.isArray(group.bits) ? group.bits.length : 0;
    return group && group.signed === true && w > 1 && n >= Math.pow(2, w - 1) ? n - Math.pow(2, w) : n;
  };
  SPICE.groupText = function groupText(group, n) {
    const lab = group && group.labels;
    if (lab && lab[n] != null) return String(lab[n]);
    const v = SPICE.groupNumber(group, n);
    return v < 0 ? '\u2212' + String(-v) : String(v);
  };

  const isGateType = (t) => !!LIB[t] && LIB[t].mode === 'gate';
  const isAnalogType = (t) => !!LIB[t] && LIB[t].mode === 'analog';
  const isAnalog = (level) => !!level && level.mode === 'analog'; // v1.6: real voltages (analog.js)
  const isFet = (t) => t === 'NMOS' || t === 'PMOS';
  const FIXED_TYPES = { IN: 1, OUT: 1, VDD: 1, GND: 1 };

  SPICE.pinKey = function pinKey(compId, pinName) {
    return compId + '.' + pinName;
  };
  const pinKey = SPICE.pinKey;

  /* ======================================================================
   * 2. Circuit model helpers
   * ==================================================================== */

  function emptyCircuit() {
    return { comps: [], wires: [] };
  }

  function copyWire(w, locked) {
    const c = {
      id: w.id,
      a: { comp: w.a.comp, pin: String(w.a.pin) },
      b: { comp: w.b.comp, pin: String(w.b.pin) },
    };
    if (locked) c.locked = true;
    return c;
  }

  function cloneCircuit(c) {
    if (!c) return emptyCircuit();
    return {
      comps: (c.comps || []).map((x) => JSON.parse(JSON.stringify(x))),
      wires: (c.wires || []).filter((w) => w && w.a && w.b).map((w) => Object.assign({}, w, copyWire(w, w.locked))),
      ...(c.data ? { data: JSON.parse(JSON.stringify(c.data)) } : null),   // v1.8: the lines of a ROM that the player filled in
    };
  }

  /** Evenly spread n items over [lo, hi] (both ends included); a single item sits in the middle. */
  function spread(i, n, lo, hi) {
    return n <= 1 ? (lo + hi) / 2 : lo + (i * (hi - lo)) / (n - 1);
  }

  const isBus = (level) => !!(level && level.bus) && !!SPICE.bus; // v1.8: a board with bus wires (bus.js)

  function levelFixedComps(level) {
    if (isBus(level)) return SPICE.bus.fixedComps(level);
    const ins = level.inputs || [];
    const outs = level.outputs || [];
    const lay = level.layout || {};
    const place = (c) => {
      const o = lay[c.id];
      if (o && isNum(o.x) && isNum(o.y)) { c.x = o.x; c.y = o.y; }
      return c;
    };
    const res = [];
    ins.forEach((n, i) => res.push(place({ id: 'IN:' + n, type: 'IN', name: n, x: 70, y: spread(i, ins.length, 120, 480), fixed: true })));
    outs.forEach((n, i) => res.push(place({ id: 'OUT:' + n, type: 'OUT', name: n, x: 930, y: spread(i, outs.length, 120, 480), fixed: true })));
    // rails: true = VDD and GND; v1.6 'gnd' = GND alone (analog levels whose only supplies are their inputs)
    if (level.rails === true) res.push(place({ id: 'VDD', type: 'VDD', name: 'VDD', x: 500, y: 40, fixed: true }));
    if (level.rails === true || level.rails === 'gnd') res.push(place({ id: 'GND', type: 'GND', name: 'GND', x: 500, y: 560, fixed: true }));
    return res;
  }

  /** Upper-cased ids that the player may not use: fixed IO comps and locked comps. */
  function reservedIds(level) {
    const s = new Set(levelFixedComps(level).map((c) => up(c.id)));
    for (const c of level.locked || []) s.add(up(c.id));
    return s;
  }

  function fullCircuit(level, playerCircuit) {
    const pc = playerCircuit || emptyCircuit();
    const comps = [];
    const wires = [];
    const ids = new Set();
    const add = (c, extra) => {
      if (!c || c.id == null || ids.has(up(c.id))) return; // duplicate ids are dropped (first one wins)
      ids.add(up(c.id));
      comps.push(Object.assign({}, c, extra));
    };
    for (const c of levelFixedComps(level)) add(c);
    for (const c of level.locked || []) add(c, { locked: true });
    for (const c of pc.comps || []) add(c);
    for (const w of level.lockedWires || []) if (w && w.a && w.b) wires.push(copyWire(w, true));
    for (const w of pc.wires || []) if (w && w.a && w.b) wires.push(copyWire(w));
    return { comps, wires };
  }

  function idPrefix(type) {
    if (isFet(type)) return 'M';
    if (type === 'R') return 'R';
    if (isGateType(type)) return 'X';
    if (isAnalogType(type)) return LIB[type].spice; // v1.6: C1, D1 (D and DZ), Q1, X1
    return up(type);
  }

  function nextId(level, playerCircuit, type) {
    const used = reservedIds(level);
    for (const c of (playerCircuit && playerCircuit.comps) || []) if (c && c.id != null) used.add(up(c.id));
    const prefix = idPrefix(type);
    for (let n = 1; ; n++) if (!used.has(prefix + n)) return prefix + n;
  }

  function nextWireId(playerCircuit, level) {
    const used = new Set();
    for (const w of (playerCircuit && playerCircuit.wires) || []) if (w && w.id != null) used.add(String(w.id));
    for (const w of (level && level.lockedWires) || []) if (w && w.id != null) used.add(String(w.id));
    for (let n = 1; ; n++) if (!used.has('w' + n)) return 'w' + n;
  }

  /* ---- symbol geometry (world units, relative to the part's centre) ----
   * The same numbers the editor draws with (editor.js baseGeom / chipGeom; tests/logic.test.js checks that
   * the two tables agree for every LIB type). logic.js loads first and runs under Node, so it keeps its own
   * copy: auto-placement has to know how big a part is and where its pins stick out.
   * box = [x0, y0, x1, y1] of the drawn body; pins = { name: [x, y] }. */
  const SYMBOLS = {
    IN: { box: [-30, -19, 30, 19], pins: { P: [60, 0] } },
    OUT: { box: [-21, -21, 21, 21], pins: { P: [-60, 0] } },
    VDD: { box: [-112, -8, 112, 8], pins: { P: [0, 24] } },
    GND: { box: [-20, -4, 20, 14], pins: { P: [0, -24] } },
    NMOS: { box: [-20, -26, 26, 26], pins: { D: [20, -40], G: [-40, 0], S: [20, 40] } },
    PMOS: { box: [-27, -26, 26, 26], pins: { S: [20, -40], G: [-40, 0], D: [20, 40] } },
    R: { box: [-13, -26, 13, 26], pins: { 1: [0, -40], 2: [0, 40] } },
    NOT: { box: [-28, -26, 32, 26], pins: { A: [-60, 0], Y: [60, 0] } },
    MUX: { box: [-26, -48, 26, 48], pins: { A: [-60, -20], B: [-60, 20], S: [0, 60], Y: [60, 0] } },
    // v1.6: the parts of the analog levels (docs/DESIGN-v16-analog.md §5.6)
    C: { box: [-18, -26, 18, 26], pins: { 1: [0, -40], 2: [0, 40] } },
    D: { box: [-26, -16, 26, 16], pins: { A: [-40, 0], K: [40, 0] } },
    DZ: { box: [-18, -26, 18, 26], pins: { A: [0, 40], K: [0, -40] } },
    NPN: { box: [-26, -28, 28, 28], pins: { C: [20, -40], B: [-40, 0], E: [20, 40] } },
    INV: { box: [-40, -30, 40, 30], pins: { A: [-60, 0], Y: [60, 0] } },
  };
  for (const t of ['NAND', 'AND', 'OR', 'NOR', 'XOR', 'XNOR']) {
    SYMBOLS[t] = { box: [-40, -30, 40, 30], pins: { A: [-60, -20], B: [-60, 20], Y: [60, 0] } };
  }
  // Every other type is drawn as a chip: inputs down the left edge, the other pins down the right, 40 apart.
  function chipSymbol(pins) {
    const left = pins.filter((p) => p.dir === 'in'), right = pins.filter((p) => p.dir !== 'in');
    const half = Math.max(left.length, right.length, 1) * 20;
    const P = {};
    left.forEach((p, i) => { P[p.name] = [-60, (i - (left.length - 1) / 2) * 40]; });
    right.forEach((p, i) => { P[p.name] = [60, (i - (right.length - 1) / 2) * 40]; });
    return { box: [-36, -half, 36, half], pins: P };
  }
  const _symbolCache = new Map();
  /** Body box and pin offsets of a part type, plus `rect`: the box that holds the body AND every pin. */
  function partGeom(type, bus) {
    const key = String(type), cached = bus ? key + '#' : key;   // v1.8: bus = as the part stands on a board with bus wires
    if (_symbolCache.has(cached)) return _symbolCache.get(cached);
    const pins = (bus && LIB[key] ? SPICE.bus.pins(key) : LIB[key] && LIB[key].pins) || [];
    let g = hasOwn(SYMBOLS, key) ? SYMBOLS[key] : null;
    if (g && pins.some((p) => !g.pins[p.name])) g = null; // LIB and the symbol disagree: the editor draws a chip
    if (!g) g = chipSymbol(pins);
    const rect = g.box.slice();
    for (const name of Object.keys(g.pins)) {
      const [x, y] = g.pins[name];
      rect[0] = Math.min(rect[0], x); rect[1] = Math.min(rect[1], y);
      rect[2] = Math.max(rect[2], x); rect[3] = Math.max(rect[3], y);
    }
    const out = { box: g.box.slice(), pins: Object.assign({}, g.pins), rect };
    _symbolCache.set(cached, out);
    return out;
  }

  /* ---- auto-placement (a part added from the 零件栏 by a click/tap, or by a new netlist line) ----
   * One rule for every part type:
   *  1. A part occupies its footprint: body plus pins (partGeom(type).rect). A spot is free when the new
   *     footprint keeps PLACE.gap (60) units of clear space, across or up/down, from every footprint on the
   *     board: fixed IO parts, rails, locked parts and the player's parts. So bodies never touch and pins of
   *     different parts are never closer than 60, whatever the two types are (a 120-tall FA needs more room
   *     than a NOT, and gets it).
   *  2. Spots are tried in reading order: along a row from left to right, starting at x = PLACE.startX, then
   *     the next row. Parts added one after another form a chain that runs toward the outputs; a later part
   *     never lands to the left of an earlier one in its row.
   *  3. Rows are tried nearest the type's home row first (below before above). Home is the middle of the
   *     board (y = 300), except PMOS (200, the VDD side) and NMOS (400, the GND side): a CMOS pair comes out
   *     as pull-up over pull-down with 120 units between the facing pins.
   *  4. The footprint stays on the board (PLACE.margin from the edge), out of the IO columns (right of the
   *     input switches' pins and left of the output lamps' pins by the same clear space) and, on a level
   *     with rails, in the band between VDD and GND.
   *  5. Crowded board, in this order: the spots left of startX; the same area with 40 units of clear space;
   *     the rest of the board (beside the rails and the IO parts) with 60, then 40; 20 units anywhere; and
   *     at last the roomiest spot. Never throws, always on the 20-unit grid, deterministic.
   *  6. If the spot found by rules 1-5 would sit on a wire that is already drawn (the straight line between
   *     the wire's two pins passes within 10 units of the footprint), the part is stacked instead: columns
   *     from left to right, in each column the row nearest home that is clear of parts (60) and of wires.
   *     A part added after its neighbour's output was wired to a lamp lands under it, not on the wire. */
  const BOARD_W = 1000, BOARD_H = 600; // the canonical board (contract section 2)
  const hasOwn = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const PLACE = { grid: 20, gap: 60, gaps: [60, 40, 20], startX: 320, margin: 20, wireGap: 10 };
  const HOME_ROW = { PMOS: 200, NMOS: 400 };
  const HOME_ROW_DEFAULT = BOARD_H / 2;

  function footprintAt(type, x, y, bus) {
    const r = partGeom(type, bus).rect;
    return [x + r[0], y + r[1], x + r[2], y + r[3]];
  }
  /** Clear space between two boxes: the larger of the gap across and the gap up/down (negative = overlap). */
  function rectGap(a, b) {
    return Math.max(Math.max(a[0] - b[2], b[0] - a[2]), Math.max(a[1] - b[3], b[1] - a[3]));
  }

  /** The wires on the board as straight lines between their two pins: [[x0, y0, x1, y1], …]. Only wires whose
   *  two parts are in `comps` with an id (the editor's live list, or the full circuit) are known. */
  function wireSegments(level, playerCircuit, comps) {
    const at = new Map();
    for (const c of comps) if (c.id != null) at.set(String(c.id), c);
    const segs = [];
    let wires = [];
    try { wires = fullCircuit(level, playerCircuit).wires || []; } catch (e) { wires = []; }
    for (const w of wires) {
      if (!w || !w.a || !w.b) continue;
      const ca = at.get(String(w.a.comp)), cb = at.get(String(w.b.comp));
      if (!ca || !cb) continue;
      const pa = partGeom(ca.type, isBus(level)).pins[w.a.pin], pb = partGeom(cb.type, isBus(level)).pins[w.b.pin];
      if (pa && pb) segs.push([ca.x + pa[0], ca.y + pa[1], cb.x + pb[0], cb.y + pb[1]]);
    }
    return segs;
  }
  /** Does the line segment [x0, y0, x1, y1] pass through the box r = [x0, y0, x1, y1]? (Liang–Barsky) */
  function segHitsRect(sg, r) {
    const dx = sg[2] - sg[0], dy = sg[3] - sg[1];
    let t0 = 0, t1 = 1;
    const edges = [[-dx, sg[0] - r[0]], [dx, r[2] - sg[0]], [-dy, sg[1] - r[1]], [dy, r[3] - sg[1]]];
    for (const [p, q] of edges) {
      if (p === 0) { if (q <= 0) return false; continue; }
      const t = q / p;
      if (p < 0) { if (t >= t1) return false; if (t > t0) t0 = t; } else { if (t <= t0) return false; if (t < t1) t1 = t; }
    }
    return true;
  }

  /**
   * Free spot for a new part of `type`. `onBoard` (optional) lists everything that is on the board right now
   * as [{type, x, y}] (the editor passes its live parts, because locked parts may have been moved); without
   * it the level's fixed and locked parts at their level positions plus the player circuit are used.
   */
  function autoPlace(level, playerCircuit, type, onBoard) {
    const G = PLACE.grid;
    const comps = (Array.isArray(onBoard) ? onBoard : fullCircuit(level, playerCircuit).comps)
      .filter((c) => c && isNum(c.x) && isNum(c.y));
    const taken = comps.map((c) => footprintAt(c.type, c.x, c.y, isBus(level)));
    const fp = partGeom(type, isBus(level)).rect;
    const up20 = (v) => Math.ceil(v / G) * G, down20 = (v) => Math.floor(v / G) * G;

    // the area the part's centre may use. `board`: the footprint is on the board. `area`: also between the
    // IO columns and between the rails (an odd level layout may leave no such column or band: then rule 1
    // alone keeps the part clear of them).
    const board = { x0: up20(PLACE.margin - fp[0]), x1: down20(BOARD_W - PLACE.margin - fp[2]),
      y0: up20(PLACE.margin - fp[1]), y1: down20(BOARD_H - PLACE.margin - fp[3]) };
    let inEdge = -Infinity, outEdge = Infinity, vddEdge = -Infinity, gndEdge = Infinity;
    comps.forEach((c, i) => {
      if (c.type === 'IN') inEdge = Math.max(inEdge, taken[i][2]);
      if (c.type === 'OUT') outEdge = Math.min(outEdge, taken[i][0]);
      if (c.type === 'VDD') vddEdge = Math.max(vddEdge, taken[i][3]);
      if (c.type === 'GND') gndEdge = Math.min(gndEdge, taken[i][1]);
    });
    const area = Object.assign({}, board);
    const ioMin = Math.max(board.x0, up20(inEdge + PLACE.gap - fp[0])), ioMax = Math.min(board.x1, down20(outEdge - PLACE.gap - fp[2]));
    if (ioMin <= ioMax) { area.x0 = ioMin; area.x1 = ioMax; }
    const railMin = Math.max(board.y0, up20(vddEdge + PLACE.gap - fp[1])), railMax = Math.min(board.y1, down20(gndEdge - PLACE.gap - fp[3]));
    if (railMin <= railMax) { area.y0 = railMin; area.y1 = railMax; }

    const home = hasOwn(HOME_ROW, type) ? HOME_ROW[type] : HOME_ROW_DEFAULT;
    const rowsOf = (a) => {
      const rows = [];
      for (let y = a.y0; y <= a.y1; y += G) rows.push(y);
      return rows.sort((p, q) => Math.abs(p - home) - Math.abs(q - home) || q - p);
    };
    const clear = (x, y) => {
      const r = [x + fp[0], y + fp[1], x + fp[2], y + fp[3]];
      let g = Infinity;
      for (const t of taken) g = Math.min(g, rectGap(r, t));
      return g;
    };
    const scan = (a, fromX, gap) => {
      for (const y of rowsOf(a)) for (let x = fromX; x <= a.x1; x += G) if (clear(x, y) >= gap) return { x, y };
      return null;
    };
    const startX = Math.min(Math.max(PLACE.startX, area.x0), area.x1);
    const [g0, g1, g2] = PLACE.gaps;
    const spot = scan(area, startX, g0) || scan(area, area.x0, g0) || scan(area, area.x0, g1) ||
      scan(board, board.x0, g0) || scan(board, board.x0, g1) || scan(area, area.x0, g2) || scan(board, board.x0, g2);
    if (spot) {
      // Rule 6: the spot would sit on a wire that is already drawn (add-1: the XOR's output is wired to its
      // lamp along the row before the AND is placed). Stack the part instead: columns from left to right,
      // in each column the row nearest home (below before above) that is clear of parts and of wires.
      const segs = wireSegments(level, playerCircuit, comps);
      const onWire = (x, y) => {
        const r = [x + fp[0] - PLACE.wireGap, y + fp[1] - PLACE.wireGap, x + fp[2] + PLACE.wireGap, y + fp[3] + PLACE.wireGap];
        return segs.some((sg) => segHitsRect(sg, r));
      };
      if (segs.length && onWire(spot.x, spot.y)) {
        const rows = rowsOf(area);
        for (let x = startX; x <= area.x1; x += G) for (const y of rows) if (clear(x, y) >= g0 && !onWire(x, y)) return { x, y };
      }
      return spot;
    }
    let best = { x: startX, y: rowsOf(area)[0] }, bestGap = -Infinity; // the board is full: the roomiest spot
    for (const y of rowsOf(board)) for (let x = board.x0; x <= board.x1; x += G) {
      const g = clear(x, y);
      if (g > bestGap) { bestGap = g; best = { x, y }; }
    }
    return best;
  }

  /* ======================================================================
   * Net analysis (shared by netlist printing and simulation)
   * ==================================================================== */

  function ioNameOf(comp) {
    if (comp.type === 'GND') return '0';
    if (comp.type === 'VDD') return 'vdd';
    return comp.name != null ? String(comp.name) : String(comp.id).slice(String(comp.id).indexOf(':') + 1);
  }

  /**
   * Builds the nets of a full circuit and names them (contract §3 naming rules).
   * nets[i] = { name, pins, io: [pinKey sorted by name priority], drivers: [pinKey] }
   * Nets are ordered by first appearance (comps sorted by id, pins in LIB order).
   */
  function analyse(level, full) {
    const mode = level.mode === 'switch' || level.mode === 'analog' ? level.mode : 'gate';
    const comps = full.comps.filter((c) => c && LIB[c.type]).sort((a, b) => natCompare(a.id, b.id));
    const pinInfo = {};
    const pinKeys = [];
    for (const c of comps) {
      for (const p of LIB[c.type].pins) {
        const k = pinKey(c.id, p.name);
        pinInfo[k] = { comp: c, pin: p.name, dir: p.dir, type: c.type };
        pinKeys.push(k);
      }
    }
    const uf = makeUF();
    const wires = [];
    for (const w of full.wires) {
      if (!w || !w.a || !w.b) continue;
      const a = pinKey(w.a.comp, w.a.pin), b = pinKey(w.b.comp, w.b.pin);
      if (!pinInfo[a] || !pinInfo[b] || a === b) continue;
      uf.union(a, b);
      wires.push(w);
    }
    const nets = [];
    const netOfPin = {};
    const indexOfRoot = new Map();
    for (const k of pinKeys) {
      const r = uf.find(k);
      let i = indexOfRoot.get(r);
      if (i === undefined) {
        i = nets.length;
        indexOfRoot.set(r, i);
        nets.push({ name: '', pins: [], io: [], drivers: [] });
      }
      nets[i].pins.push(k);
      netOfPin[k] = i;
    }

    const inputs = level.inputs || [];
    const outputs = level.outputs || [];
    const rank = (k) => {
      const c = pinInfo[k].comp;
      if (c.type === 'GND') return 0;
      if (c.type === 'VDD') return 1;
      if (c.type === 'IN') return 1000 + Math.max(0, inputs.indexOf(ioNameOf(c)));
      return 2000 + Math.max(0, outputs.indexOf(ioNameOf(c)));
    };
    const taken = new Set(['0', 'VDD']);
    for (const c of comps) if (FIXED_TYPES[c.type]) taken.add(up(ioNameOf(c)));
    let kN = 0, kNC = 0;
    const fresh = (prefix) => {
      for (;;) {
        const name = prefix === 'NC' ? 'NC' + (++kNC) : 'N' + (++kN);
        if (!taken.has(name)) return name;
      }
    };

    for (const net of nets) {
      for (const k of net.pins) {
        const info = pinInfo[k];
        if (FIXED_TYPES[info.type]) net.io.push(k);
        if (info.dir === 'out' && (isGateType(info.type) || info.type === 'IN' || info.type === 'VDD' || info.type === 'GND')) net.drivers.push(k);
      }
      net.io.sort((a, b) => rank(a) - rank(b));
      if (net.io.length) net.name = ioNameOf(pinInfo[net.io[0]].comp);
      else if (mode !== 'gate' && net.pins.length === 1) net.name = fresh('NC');
      else if (mode === 'gate' && net.drivers.length === 0 && net.pins.every((k) => pinInfo[k].dir === 'in')) net.name = level.rails === true ? fresh('NC') : '0'; // v1.4 E5: with rails, 0 is GND
      else net.name = fresh('N');
    }
    return { mode, comps, pinInfo, pinKeys, wires, nets, netOfPin };
  }

  /* ======================================================================
   * 3. SPICE netlist
   * ==================================================================== */

  const TIER_NAMES = { mos: '晶体管', gate: '门电路', adder: '半加器', alu: '运算器', seq: '时序与存储器', can: 'CANCER', spi: 'SPICE', cpu: '微处理器', vhdl: 'VHDL', fpga: 'FPGA', mc: '多核与存储层次', mod: '现代计算机' };

  function tierName(level) {
    const t = (SPICE.TIERS || []).find((x) => x && x.id === level.tier);
    return (t && t.name) || TIER_NAMES[level.tier] || String(level.tier || '');
  }

  // v1.3 U4: a side level (CONTRACT §13: num = the home's num + side / 10) reads 「02 · 支线 1」 like the level's
  // header and its result card, not 2.1
  function levelNum(level) {
    let n = level.num;
    if (n == null) { const m = /(\d+)\s*$/.exec(String(level.id || '')); n = m ? Number(m[1]) : 0; }
    const side = Number(level.side);
    if (level.parent && side >= 1 && typeof n === 'number') return T('ui.level.sideNo', { num: String(Math.round(n - side / 10)).padStart(2, '0'), n: side });
    return String(n).padStart(2, '0');
  }

  // The level's own subcircuit name: the id without its dash (GATE5, ADD1, GATE7S1, ALU2). A name that is also a
  // part's type would give one name two pin lists (level alu-1 is a four-bit adder, the chip ALU1 a one-bit
  // slice), so such a level keeps its dash as an underscore: alu-1 -> ALU_1, alu-4 -> ALU_4. No LIB type has an
  // underscore; the loop is there so that the rule holds whatever the library gets later.
  const subcktName = (level) => {
    const id = String(level.id || 'LEVEL');
    let name = up(id.replace(/[^A-Za-z0-9_]/g, '')) || 'LEVEL';
    if (LIB[name]) name = up(id.replace(/[^A-Za-z0-9_]+/g, '_'));
    while (LIB[name]) name += '_';
    return name;
  };

  /** One netlist statement for a component, or null for IO / unknown types. */
  function elementLine(c, netName) {
    const lib = LIB[c.type];
    if (!lib || lib.mode === 'io') return null;
    const n = (p) => netName(pinKey(c.id, p));
    if (isFet(c.type)) return [c.id, n('D'), n('G'), n('S'), c.type === 'NMOS' ? '0' : 'vdd', c.type].join(' ');
    if (c.type === 'R') return [c.id, n('1'), n('2'), formatOhms(isNum(c.value) && c.value > 0 ? c.value : LIB.R.defaultValue)].join(' ');
    return [c.id].concat(lib.pins.map((p) => n(p.name)), [c.type]).join(' ');
  }

  // v1.4 E8: a gate part with more inputs than this gets a header comment with its pin order (ADD4 … ALU4; the
  // gates, MUX, MAJ, HA and FA have at most three inputs, so the headers of the earlier tiers do not change)
  const CHIP_NOTE_INPUTS = 3;

  function toNetlist(level, playerCircuit) {
    if (level.mode === 'stage') return SPICE.Stage.toText(level, playerCircuit);
    if (isAnalog(level)) return SPICE.analog.deck(level, playerCircuit); // v1.6: a deck that a real SPICE runs
    if (isBus(level)) return SPICE.bus.deck(level, playerCircuit); // v1.8: nodes of four, A[3:0]
    const full = fullCircuit(level, playerCircuit);
    const an = analyse(level, full);
    const netName = (k) => an.nets[an.netOfPin[k]].name;
    const inputs = level.inputs || [];
    const outputs = level.outputs || [];

    const header = ['* SPICE —— ' + T('netlist.title', { tier: tierName(level), num: levelNum(level), title: level.title || level.id || '' })];
    if (an.mode === 'switch') {
      header.push('* ' + T('netlist.switch'));
      if (level.rails === true) header.push('VDD vdd 0 DC 5');
      for (const n of inputs) header.push(withComment('V' + n + ' ' + n + ' 0 DC 0', T('netlist.input', { name: n })));
      header.push('.MODEL NMOS NMOS (VTO=0.7)', '.MODEL PMOS PMOS (VTO=-0.7)');
    } else {
      header.push('* ' + T('netlist.gate'));
      if (level.rails === true) header.push('* ' + T('netlist.gateRails')); // v1.4 E5
      // v1.4 E8: the pin order of every big chip in use (more than three inputs), in order of first appearance
      const shown = new Set();
      for (const c of an.comps) {
        if (!isGateType(c.type) || shown.has(c.type)) continue;
        shown.add(c.type);
        const ins = LIB[c.type].pins.filter((p) => p.dir === 'in'), outs = LIB[c.type].pins.filter((p) => p.dir !== 'in');
        const note = { type: c.type, ins: ins.map((p) => p.name).join(' '), outs: outs.map((p) => p.name).join(' '), clock: LIB[c.type].clock };
        // v1.5 E4: every clocked part says which pin is its clock, whatever its size
        if (LIB[c.type].clocked) header.push('* ' + T('netlist.chipClocked', note));
        else if (ins.length > CHIP_NOTE_INPUTS) header.push('* ' + T('netlist.chip', note));
      }
      // v1.5 E4: the level's clock inputs (push buttons on the board)
      for (const n of level.clocks || []) if (inputs.includes(n)) header.push('* ' + T('netlist.clock', { name: n }));
      header.push(['.SUBCKT', subcktName(level)].concat(inputs, outputs).join(' '));
    }

    const body = [];
    const lockedIds = new Set((level.locked || []).map((c) => up(c.id)));
    for (const c of an.comps) {
      const line = elementLine(c, k => (level.nodes && level.nodes[k]) || netName(k)); // null for fixed IO comps
      if (!line) continue;
      if (lockedIds.has(up(c.id))) header.push(withComment(line, T('netlist.locked')));
      else body.push(line);
    }
    // Zero-volt sources for nets that join more than one named IO pin.
    let v = 0;
    // Keep a named, soldered pin in the header stable. Its wire must travel with the
    // editable body even when pasted onto a board where that pin is still floating.
    for (const [key, node] of Object.entries(level.nodes || {})) {
      const name = netName(key);
      if (name !== '0' && name !== node) body.push(withComment('V' + (++v) + ' ' + node + ' ' + name + ' DC 0', T('netlist.wire')));
    }
    for (const net of an.nets) {
      for (const k of net.io.slice(1)) {
        body.push(withComment('V' + (++v) + ' ' + net.name + ' ' + ioNameOf(an.pinInfo[k].comp) + ' DC 0', T('netlist.wire')));
      }
    }

    const footer = an.mode === 'switch'
      ? ['.PRINT DC ' + outputs.map((o) => 'V(' + o + ')').join(' '), '.END']
      : ['.ENDS'];

    const netNames = {};
    for (const k of an.pinKeys) netNames[k] = netName(k);
    return { header: header.join('\n'), body: body.join('\n'), footer: footer.join('\n'), netNames };
  }

  /** Canonical node name: case-insensitive, gnd/0 -> '0', vdd -> 'VDD'. */
  function canonNode(tok) {
    const u = up(tok);
    return u === 'GND' ? '0' : u;
  }
  const displayNode = (c) => (c === 'VDD' ? 'vdd' : c);

  function describeDriver(an, k) {
    const info = an.pinInfo[k];
    const c = info.comp;
    if (c.type === 'IN') return T('logic.drv.in', { name: ioNameOf(c) });
    if (c.type === 'VDD') return T('logic.drv.vdd');
    if (c.type === 'GND') return T('logic.drv.gnd');
    return T(c.locked ? 'logic.drv.outLocked' : 'logic.drv.out', { id: c.id, pin: info.pin });
  }

  /** What to call a set of drivers that fight: gate outputs are "输出", input switches "输入", a mix "信号源". */
  function driverNoun(an, keys) {
    const types = keys.map((k) => an.pinInfo[k].type);
    if (types.every(isGateType)) return T('logic.noun.outputs');
    if (types.every((t) => t === 'IN')) return T('logic.noun.inputs');
    return T('logic.noun.sources');
  }

  /** Full-width ASCII forms (a Chinese IME in full-width mode: ；＊Ｘ１) and the ideographic space read as half-width. */
  function halfWidth(s) {
    return String(s).replace(/[\uFF01-\uFF5E]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xFEE0)).replace(/\u3000/g, ' ');
  }

  /** A V line of the body: a zero-volt source, which is a wire -> { a, b }, its two nodes, or { error: message }. */
  function readWire(name, args) {
    const usage = T('net.usage.wire', { name: name });
    let valueTok = '0';
    if (args.length === 3 && up(args[2]) === 'DC') return { error: T('net.err.wireNoValue', { name: name, usage: usage }) };
    if (args.length === 3) valueTok = args[2];
    else if (args.length === 4 && up(args[2]) === 'DC') valueTok = args[3];
    else if (args.length !== 2) return { error: T('net.err.wireForm', { name: name, usage: usage }) };
    const v = parseSpiceNumber(valueTok);
    if (isNaN(v)) return { error: T('net.err.wireValue', { name: name, word: valueTok, usage: usage }) };
    if (v !== 0) return { error: T('net.err.wireZero', { name: name }) };
    return { a: args[0], b: args[1] };
  }

  function parseNetlist(level, bodyText, prevPlayerCircuit) {
    if (level.mode === 'stage') return SPICE.Stage.parse(level, bodyText);
    if (isAnalog(level)) return SPICE.analog.parse(level, bodyText, prevPlayerCircuit); // v1.6: C, D and Q lines, values, W and L
    if (isBus(level)) return SPICE.bus.parseText(level, bodyText, prevPlayerCircuit);
    const mode = level.mode === 'switch' ? 'switch' : 'gate';
    const errors = [];
    const warnings = [];
    const err = (line, message) => errors.push({ line, message });
    const warn = (line, message) => warnings.push({ line, message });
    const prev = cloneCircuit(prevPlayerCircuit);
    const palette = Array.isArray(level.palette) ? level.palette : null;
    const inPalette = (t) => !palette || palette.includes(t);
    const notAllowed = (t) => T('logic.notAllowed', { type: t });
    const rails = level.rails === true;
    // Gate levels without rails: node 0 means "not connected". With rails (v1.4 E5) node 0 is GND, the constant 0.
    const zeroOpen = mode === 'gate' && !rails;
    const inputs = level.inputs || [];
    const outputs = level.outputs || [];

    // Names the body may not use.
    const reserved = new Map();
    for (const c of level.locked || []) reserved.set(up(c.id), T('net.err.nameLocked', { name: c.id }));
    reserved.set('VDD', T('net.err.nameVdd'));
    if (mode === 'switch') {
      for (const n of inputs) reserved.set(up('V' + n), T('net.err.nameInput', { name: 'V' + n, input: n }));
    }

    const elements = []; // { kind, name, type, nodes: [[pinName, token]], value, line, a, b }
    const vLines = [];
    const seenNames = new Map();
    let partCount = 0;

    const lines = String(bodyText == null ? '' : bodyText).split(/\r\n|\r|\n/);
    lines.forEach((raw, i) => {
      const ln = i + 1;
      let s = halfWidth(raw);
      const sc = s.indexOf(';');
      if (sc >= 0) s = s.slice(0, sc);
      s = s.trim();
      if (!s || s[0] === '*') return;
      if (s[0] === '.') {
        warn(ln, T('net.warn.directive', { word: s.split(/\s+/)[0] }));
        return;
      }
      if (s[0] === '+') { err(ln, T('net.err.continuation')); return; }

      let toks = s.split(/\s+/);
      const params = toks.filter((t, j) => j > 0 && t.includes('='));
      if (params.length) {
        toks = toks.filter((t, j) => j === 0 || !t.includes('='));
        warn(ln, T('net.warn.params', { params: params.join(' ') }));
      }
      const rawName = toks[0];
      const name = up(rawName);
      const letter = name[0];
      const args = toks.slice(1);

      // 1. element letter and mode
      const allowedLetters = mode === 'switch' ? 'MRV' : 'XV';
      if (!/[A-Z]/.test(letter) || !'MRXV'.includes(letter)) {
        err(ln, mode === 'switch'
          ? T('net.err.letterSwitch', { name: rawName })
          : T('net.err.letterGate', { name: rawName }));
        return;
      }
      if (!allowedLetters.includes(letter)) {
        if (letter === 'X') err(ln, T('net.err.xInSwitch', { name: rawName }));
        else if (letter === 'M') err(ln, T('net.err.mInGate', { name: rawName }));
        else err(ln, T('net.err.rInGate', { name: rawName }));
        return;
      }
      // 2. name
      if (!/^[A-Z][A-Z0-9_]*$/.test(name)) { err(ln, T('net.err.nameChars', { name: rawName })); return; }
      if (reserved.has(name)) { err(ln, reserved.get(name)); return; }
      if (seenNames.has(name)) { err(ln, T('net.err.nameTwice', { name: name, line: seenNames.get(name) })); return; }
      seenNames.set(name, ln);

      // 3. per element. A type the level forbids is reported first: fixing the node count of a line
      //    that can never be accepted would only lead to a second error.
      if (letter === 'M') {
        partCount++;
        const model = args.length ? up(args[args.length - 1]) : '';
        if (isFet(model) && !inPalette(model)) { err(ln, notAllowed(model)); return; }
        if (args.length < 4 || args.length > 5) {
          err(ln, T('net.err.fetNodes', { name: name }));
          return;
        }
        if (!isFet(model)) { err(ln, T('net.err.fetModel', { name: name, word: args[args.length - 1] })); return; }
        elements.push({ kind: 'M', name, type: model, line: ln, nodes: [['D', args[0]], ['G', args[1]], ['S', args[2]]] });
      } else if (letter === 'R') {
        partCount++;
        if (!inPalette('R')) { err(ln, notAllowed('R')); return; }
        if (args.length < 2 || args.length > 3) {
          err(ln, T('net.err.resNodes', { name: name }));
          return;
        }
        let value = LIB.R.defaultValue;
        if (args.length === 3) {
          value = parseSpiceNumber(args[2]);
          if (isNaN(value)) { err(ln, T('net.err.resValue', { name: name, word: args[2] })); return; }
          if (!(value > 0)) { err(ln, T('net.err.resPositive', { name: name })); return; }
        }
        elements.push({ kind: 'R', name, type: 'R', value, line: ln, nodes: [['1', args[0]], ['2', args[1]]] });
      } else if (letter === 'X') {
        partCount++;
        if (args.length < 1) { err(ln, T('net.err.gateType', { name: name })); return; }
        const typeTok = args[args.length - 1];
        const type = up(typeTok);
        if (!isGateType(type)) {
          if (LIB[type]) err(ln, T('net.err.notGate', { type: type, name: name }));
          else err(ln, palette ? T('net.err.unknownGateList', { word: typeTok, list: palette.filter(isGateType).join(SEP()) }) : T('net.err.unknownGate', { word: typeTok }));
          return;
        }
        if (!inPalette(type)) { err(ln, notAllowed(type)); return; }
        const nodes = args.slice(0, -1);
        const pins = LIB[type].pins;
        if (nodes.length !== pins.length) {
          err(ln, T('net.err.gateNodes', { name: name, type: type, want: pins.length, pins: pins.map((p) => p.name).join(' '), got: nodes.length }));
          return;
        }
        elements.push({ kind: 'X', name, type, line: ln, nodes: pins.map((p, j) => [p.name, nodes[j]]) });
      } else { // V: zero-volt wire
        const wire = readWire(name, args);
        if (wire.error) { err(ln, wire.error); return; }
        if (canonNode(args[0]) === canonNode(args[1])) { warn(ln, T('net.warn.wireSame', { name: name })); return; }
        // Gate levels: node 0 means "not connected", so a wire to it joins nothing. Merging the other
        // node into "not connected" would silently cut every pin on it (input switch included).
        if (zeroOpen && (canonNode(args[0]) === '0' || canonNode(args[1]) === '0')) {
          warn(ln, T('net.warn.wireZero', { name: name }));
          return;
        }
        vLines.push({ name, line: ln, a: args[0], b: args[1] });
      }
    });

    return circuitFrom(level, prev, { elements, vLines, partCount, errors, warnings });
  }

  /**
   * The second half of reading a netlist, for every mode (v1.6: analog.js reads its own lines and ends here too): the
   * element lines and the zero-volt wires that were read become the player's circuit. A part that was there keeps its
   * place, a wire that still fits stays, and every other net gets a star of wires.
   * read: { elements: [{ name, type, value (or none), line, nodes: [[pin name, node]] }], vLines: [{ name, line, a, b }],
   *         partCount, errors, warnings }  ->  { circuit | null, errors, warnings }
   */
  function circuitFrom(level, prev, read) {
    const { elements, vLines, partCount, errors, warnings } = read;
    const mode = level.mode === 'switch' || level.mode === 'analog' ? level.mode : 'gate';
    const err = (line, message) => errors.push({ line, message });
    const warn = (line, message) => warnings.push({ line, message });
    const rails = level.rails === true;
    const zeroOpen = mode === 'gate' && !rails;
    const inputs = level.inputs || [];
    const outputs = level.outputs || [];

    if (level.maxParts != null && partCount > level.maxParts) {
      err(null, T('net.err.tooMany', { max: level.maxParts, n: partCount }));
    }
    if (errors.length) return { circuit: null, errors, warnings };

    // ---- node names -> groups (V lines join names) ----
    const nameUF = makeUF();
    for (const v of vLines) nameUF.union(canonNode(v.a), canonNode(v.b));
    const unconnected = zeroOpen ? nameUF.find('0') : null; // gate mode without rails: net 0 = "not connected"

    // Warn once about rail names when the level has no rails.
    if (!rails) {
      const used = new Map();
      for (const el of elements) for (const [, t] of el.nodes) { const c = canonNode(t); if (!used.has(c)) used.set(c, el.line); }
      for (const v of vLines) for (const t of [v.a, v.b]) { const c = canonNode(t); if (!used.has(c)) used.set(c, v.line); }
      if (used.has('VDD')) warn(used.get('VDD'), T('net.warn.noRailVdd'));
      if (mode === 'switch' && used.has('0')) warn(used.get('0'), T('net.warn.noRail0'));
    }
    // Gate levels: an output written on node 0 is cut off, even if other pins are written on 0 too.
    // (Inputs on 0 are the normal way to say "unconnected"; toNetlist prints them that way.)
    if (zeroOpen) {
      for (const el of elements) {
        for (const [p, t] of el.nodes) {
          if (canonNode(t) !== '0' || LIB[el.type].pins.find((q) => q.name === p).dir !== 'out') continue;
          warn(el.line, T('net.warn.outOn0', { name: el.name, pin: p }));
        }
      }
    }

    // ---- components (keep positions of matching comps) ----
    const prevById = new Map();
    for (const c of prev.comps) if (c && c.id != null) prevById.set(up(c.id), c);
    const comps = [];
    const toPlace = [];
    for (const el of elements) {
      const p = prevById.get(el.name);
      let comp;
      if (p && p.type === el.type && isNum(p.x) && isNum(p.y)) comp = Object.assign({}, p, { id: el.name, type: el.type });
      else { comp = { id: el.name, type: el.type }; toPlace.push(comp); }
      delete comp.locked;
      delete comp.fixed;
      if (el.value != null) comp.value = el.value; else delete comp.value;
      comps.push(comp);
    }
    const work = { comps: comps.filter((c) => !toPlace.includes(c)), wires: [] };
    for (const c of toPlace) {
      const pt = autoPlace(level, work, c.type);
      c.x = pt.x; c.y = pt.y;
      work.comps.push(c);
    }
    const circuit = { comps, wires: [] };

    // ---- which node name every pin sits on ----
    // Locked pins. A locked pin that the level's own locked wires tie to a fixed IO pin always sits on
    // that IO pin's node: the level fixes it, and whatever else the player joined to that node shows up
    // as a body line (a V line, or a part written on it), which the player may delete. Taking the name
    // from the previous circuit instead would bake such a join into the read-only header for good
    // (mos-2: one stray wire IN:A-OUT:Y renamed R0.2 to "A", and no body text could split A and Y again).
    // Only locked pins on internal nets use the names the header showed (from the previous circuit).
    const lockAn = analyse(level, fullCircuit(level, emptyCircuit())); // the level alone
    const prevAn = analyse(level, fullCircuit(level, prev)); // header names, as the player saw them
    const pinNode = new Map();
    const pinLine = new Map();
    const order = [];
    const assign = (k, node, line) => { if (!pinNode.has(k)) order.push(k); pinNode.set(k, node); if (line != null) pinLine.set(k, line); };
    if (rails || level.rails === 'gnd') assign(pinKey('GND', 'P'), '0');
    if (rails) assign(pinKey('VDD', 'P'), 'VDD');
    for (const n of inputs) assign(pinKey('IN:' + n, 'P'), canonNode(n));
    for (const n of outputs) assign(pinKey('OUT:' + n, 'P'), canonNode(n));
    for (const c of level.locked || []) {
      if (!LIB[c.type]) continue;
      for (const p of LIB[c.type].pins) {
        const k = pinKey(c.id, p.name);
        const li = lockAn.netOfPin[k];
        if (li !== undefined && lockAn.nets[li].io.length) assign(k, canonNode(lockAn.nets[li].name));
        else if (level.nodes && level.nodes[k]) assign(k, canonNode(level.nodes[k]));
        else if (prevAn.netOfPin[k] !== undefined) assign(k, canonNode(prevAn.nets[prevAn.netOfPin[k]].name));
      }
    }
    for (const el of elements) for (const [p, t] of el.nodes) assign(pinKey(el.name, p), canonNode(t), el.line);

    // ---- wires: keep old ones that still fit, then a star per net ----
    const full0 = fullCircuit(level, circuit);
    const an0 = analyse(level, full0);
    const uf = makeUF();
    for (const w of full0.wires) uf.union(pinKey(w.a.comp, w.a.pin), pinKey(w.b.comp, w.b.pin)); // locked wires
    const groups = new Map();
    const groupOf = new Map();
    for (const k of order) {
      if (!an0.pinInfo[k]) continue;
      const g = nameUF.find(pinNode.get(k));
      if (g === unconnected) continue;
      if (!groups.has(g)) groups.set(g, []);
      groups.get(g).push(k);
      groupOf.set(k, g);
    }
    const usedWireIds = new Set((level.lockedWires || []).map((w) => String(w.id)));
    for (const w of prev.wires) {
      const a = pinKey(w.a.comp, w.a.pin), b = pinKey(w.b.comp, w.b.pin);
      if (a === b || !groupOf.has(a) || groupOf.get(a) !== groupOf.get(b)) continue;
      if (usedWireIds.has(String(w.id)) || uf.find(a) === uf.find(b)) continue;
      circuit.wires.push(copyWire(w));
      usedWireIds.add(String(w.id));
      uf.union(a, b);
    }
    let wn = 0;
    const freshWireId = () => { for (;;) { const id = 'w' + (++wn); if (!usedWireIds.has(id)) { usedWireIds.add(id); return id; } } };
    const isDriverPin = (k) => an0.nets[an0.netOfPin[k]].drivers.includes(k);
    for (const pins of groups.values()) {
      const rootPin = (mode === 'gate' && pins.find(isDriverPin)) || pins[0];
      for (const k of pins) {
        if (k === rootPin || uf.find(k) === uf.find(rootPin)) continue;
        circuit.wires.push({ id: freshWireId(), a: splitPinKey(rootPin), b: splitPinKey(k) });
        uf.union(rootPin, k);
      }
    }

    // ---- gate mode: one driver per net ----
    if (mode === 'gate') {
      const an = analyse(level, fullCircuit(level, circuit));
      for (const net of an.nets) {
        if (net.drivers.length < 2) continue;
        const what = counted(net.drivers.length, driverNoun(an, net.drivers));
        const list = net.drivers.map((k) => describeDriver(an, k)).join(SEP());
        // (a) two drivers written on the same node: blame the later of their lines
        const byNode = new Map();
        for (const k of net.drivers) {
          const n = pinNode.get(k);
          if (n == null) continue;
          if (!byNode.has(n)) byNode.set(n, []);
          byNode.get(n).push(k);
        }
        const same = [...byNode.entries()].find(([, ks]) => ks.length > 1);
        if (same) {
          const lns = same[1].map((k) => pinLine.get(k)).filter((x) => x != null);
          err(lns.length ? Math.max(...lns) : null, T('net.err.multiDrive', { node: displayNode(same[0]), what: what, list: list }));
          continue;
        }
        // (b) drivers on different nodes that V lines joined: blame the V line that closed the gap
        const nodes = [...byNode.keys()];
        const join = makeUF();
        const culprit = vLines.find((v) => {
          join.union(canonNode(v.a), canonNode(v.b));
          return new Set(nodes.map((n) => join.find(n))).size < nodes.length;
        });
        if (culprit) {
          err(culprit.line, T('net.err.joinDrive', { name: culprit.name, a: displayNode(canonNode(culprit.a)), b: displayNode(canonNode(culprit.b)), what: what, list: list }));
        } else {
          err(null, T('net.err.multiDrive', { node: displayNode(canonNode(net.name)), what: what, list: list })); // e.g. joined by a locked wire
        }
      }
      if (errors.length) return { circuit: null, errors, warnings };
    }

    return { circuit, errors, warnings };
  }

  /* ======================================================================
   * 4. Simulation
   * ==================================================================== */

  function baseResult(level, an, val, strength) {
    const pinValues = {};
    for (const k of an.pinKeys) pinValues[k] = val[an.netOfPin[k]];
    const outputs = {};
    for (const o of level.outputs || []) {
      const i = an.netOfPin[pinKey('OUT:' + o, 'P')];
      outputs[o] = i === undefined ? 'Z' : val[i];
    }
    return {
      ok: true,
      status: 'ok',
      message: '',
      outputs,
      pinValues,
      nets: an.nets.map((n, i) => ({ name: n.name, pins: n.pins.slice(), value: val[i], strength: strength[i] })),
      netOfPin: Object.assign({}, an.netOfPin),
      transistors: {},
      shortNets: [],
      current: [],
      warnings: [],
    };
  }

  /**
   * Direction hints for wire animation: every wire of a net is oriented away from the net's entry
   * pins (where its level comes from), by breadth-first search along the wires.
   * entries: array (per net index) of pin keys, possibly empty (then the net gets no hints).
   */
  function wireFlow(an, entries) {
    const adj = new Map();
    an.wires.forEach((w, i) => {
      const a = pinKey(w.a.comp, w.a.pin), b = pinKey(w.b.comp, w.b.pin);
      if (!adj.has(a)) adj.set(a, []);
      if (!adj.has(b)) adj.set(b, []);
      adj.get(a).push({ to: b, i });
      adj.get(b).push({ to: a, i });
    });
    const dir = new Array(an.wires.length).fill(null);
    for (const list of entries) {
      if (!list || !list.length) continue;
      const seen = new Set(list);
      const queue = list.slice();
      while (queue.length) {
        const p = queue.shift();
        for (const e of adj.get(p) || []) {
          if (dir[e.i]) continue;
          dir[e.i] = { from: p, to: e.to };
          if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
        }
      }
    }
    return dir.filter(Boolean);
  }

  /** Evaluate a gate with 0/1/'X' inputs: X inputs are tried both ways; disagreeing outputs become 'X'. */
  function evalTernary(lib, ins) {
    const xs = [];
    ins.forEach((v, i) => { if (v === 'X') xs.push(i); });
    if (!xs.length) return lib.eval(ins);
    let res = null;
    for (let m = 0; m < (1 << xs.length); m++) {
      const trial = ins.slice();
      xs.forEach((idx, j) => { trial[idx] = (m >> j) & 1; });
      const out = lib.eval(trial);
      if (!res) res = out.slice();
      else out.forEach((v, j) => { if (res[j] !== v) res[j] = 'X'; });
    }
    return res;
  }

  /**
   * The part of a gate simulation that does not depend on the input row (v1.4 E4): the gate list with its net
   * indexes, the warnings about wrong-mode parts and open inputs, and the wire directions.
   */
  function prepGate(an) {
    const warnings = [];
    for (const c of an.comps) {
      if (LIB[c.type].mode === 'switch') warnings.push(T('sim.warn.switchPartInGate', { id: c.id, name: LIB[c.type].name }));
    }
    const gates = an.comps.filter((c) => isGateType(c.type)).map((c) => {
      const lib = LIB[c.type];
      return {
        id: c.id, lib,
        ins: lib.pins.filter((p) => p.dir === 'in').map((p) => ({ name: p.name, net: an.netOfPin[pinKey(c.id, p.name)] })),
        outs: lib.pins.filter((p) => p.dir === 'out').map((p) => an.netOfPin[pinKey(c.id, p.name)]),
      };
    });
    // A net without a driver reads Z on every row, so the open-input warnings are decided here.
    // v1.4 E6: one warning per part. One open input is named; several are counted (a 4-bit chip may leave five open).
    for (const g of gates) {
      const open = g.ins.filter((p) => an.nets[p.net].drivers.length === 0);
      if (open.length === 1) {
        warnings.push(an.nets[open[0].net].pins.length === 1
          ? T('sim.warn.inputOpen', { id: g.id, pin: open[0].name })
          : T('sim.warn.inputUndriven', { id: g.id, pin: open[0].name }));
      } else if (open.length > 1) warnings.push(T('sim.warn.inputsOpen', { id: g.id, n: open.length }));
    }
    return { gates, warnings, flow: wireFlow(an, an.nets.map((n) => n.drivers)) };
  }

  /** `prep` (optional) = prepGate(an), when the caller simulates many rows on one analysis. */
  function simGate(level, an, inv, prep) {
    const N = an.nets.length;
    const val = new Array(N).fill('Z');
    const pre = prep || prepGate(an);
    const warnings = pre.warnings.slice();
    const gates = pre.gates;
    const pinned = new Set(); // nets whose value the sweeps must not touch
    const conflicts = [];
    for (let i = 0; i < N; i++) {
      const d = an.nets[i].drivers;
      if (d.length > 1) { conflicts.push(i); val[i] = 'X'; pinned.add(i); continue; }
      if (d.length === 1) {
        const c = an.pinInfo[d[0]].comp;
        if (c.type === 'IN') { val[i] = inv[ioNameOf(c)] ? 1 : 0; pinned.add(i); }
        else if (c.type === 'VDD') { val[i] = 1; pinned.add(i); }
        else if (c.type === 'GND') { val[i] = 0; pinned.add(i); }
        else val[i] = 0; // gate outputs start at 0
      }
    }
    /** One in-order sweep over the gates, updating `v` in place; returns the nets that changed. */
    const sweepOn = (v) => {
      const changed = new Set();
      for (const g of gates) {
        const ins = g.ins.map((p) => (v[p.net] === 'Z' ? 0 : v[p.net]));
        const outs = evalTernary(g.lib, ins);
        g.outs.forEach((ni, j) => {
          if (pinned.has(ni) || v[ni] === outs[j]) return;
          v[ni] = outs[j];
          changed.add(ni);
        });
      }
      return changed;
    };
    const sweep = () => sweepOn(val);
    const maxSweeps = 2 * an.comps.length + 10;
    let stable = false;
    for (let s = 0; s < maxSweeps && !stable; s++) stable = sweep().size === 0;
    if (!stable) {
      // Mark the nets that keep flipping as X and let X spread downstream.
      const osc = new Set();
      for (let s = 0; s < 2; s++) for (const i of sweep()) osc.add(i);
      for (const i of osc) { val[i] = 'X'; pinned.add(i); }
      for (let s = 0; s < maxSweeps; s++) if (sweep().size === 0) break;
    } else {
      // Feedback can hold a state (a latch). Then the all-zero start and the sweep order, i.e. how
      // the parts happen to be numbered, would pick the answer. Ternary check: start every gate output
      // at X and sweep again. X only ever resolves to 0/1 (the evaluation is monotone), so this settles;
      // a net still X is not decided by the inputs alone, and reads X (the row then fails).
      const tv = val.map((v, i) => (pinned.has(i) || v === 'Z' ? v : 'X'));
      for (let s = 0; s < maxSweeps; s++) if (sweepOn(tv).size === 0) break;
      const held = new Set();
      for (let i = 0; i < N; i++) if (tv[i] === 'X' && val[i] !== 'X') { val[i] = 'X'; held.add(i); }
      if (held.size) {
        const who = gates.filter((g) => g.outs.some((ni) => held.has(ni))).map((g) => g.id);
        warnings.push(T('sim.warn.loop', { list: who.join(SEP()) }));
      }
    }

    const strength = val.map((v) => (v === 'Z' ? null : 'strong'));
    const res = baseResult(level, an, val, strength);
    res.warnings = warnings;
    res.current = pre.flow.slice();
    if (conflicts.length) {
      const ds = an.nets[conflicts[0]].drivers;
      res.ok = false;
      res.status = 'conflict';
      res.message = T('sim.conflict', { what: counted(ds.length, driverNoun(an, ds)), list: ds.map((k) => describeDriver(an, k)).join(SEP()), node: an.nets[conflicts[0]].name });
    } else if (!stable) {
      res.ok = false;
      res.status = 'oscillation';
      res.message = T('sim.oscGate');
    }
    return res;
  }

  function simSwitch(level, an, inv) {
    const N = an.nets.length;
    const src1 = new Array(N).fill(false);
    const src0 = new Array(N).fill(false);
    const srcName = new Array(N).fill(null).map(() => ({ one: [], zero: [] }));
    for (const k of an.pinKeys) {
      const c = an.pinInfo[k].comp;
      const i = an.netOfPin[k];
      if (c.type === 'VDD') { src1[i] = true; srcName[i].one.push(T('sim.src.vdd')); }
      else if (c.type === 'GND') { src0[i] = true; srcName[i].zero.push(T('sim.src.gnd')); }
      else if (c.type === 'IN') {
        const v = inv[ioNameOf(c)] ? 1 : 0;
        (v ? src1 : src0)[i] = true;
        srcName[i][v ? 'one' : 'zero'].push(T('sim.src.in', { name: ioNameOf(c), v: v }));
      }
    }
    const warnings = [];
    for (const c of an.comps) if (isGateType(c.type)) warnings.push(T('sim.warn.gatePartInSwitch', { id: c.id, name: LIB[c.type].name }));
    const netOf = (c, p) => an.netOfPin[pinKey(c.id, p)];
    const fets = an.comps.filter((c) => isFet(c.type));
    const resistors = an.comps.filter((c) => c.type === 'R');

    /** Net values for a given set of conducting transistors. */
    function solve(on) {
      const uf = makeUF();
      for (const f of fets) if (on[f.id]) uf.union(netOf(f, 'D'), netOf(f, 'S'));
      const g1 = new Map(), g0 = new Map();
      for (let i = 0; i < N; i++) {
        const r = uf.find(i);
        if (src1[i]) g1.set(r, true);
        if (src0[i]) g0.set(r, true);
      }
      const strongOf = (r) => (g1.get(r) && g0.get(r) ? 'X' : g1.get(r) ? 1 : g0.get(r) ? 0 : null);
      const adj = new Map();
      for (const r of resistors) {
        const a = uf.find(netOf(r, '1')), b = uf.find(netOf(r, '2'));
        if (a === b) continue;
        if (!adj.has(a)) adj.set(a, []);
        if (!adj.has(b)) adj.set(b, []);
        adj.get(a).push(b);
        adj.get(b).push(a);
      }
      const reach = (want) => {
        const seen = new Set();
        const queue = [];
        for (let i = 0; i < N; i++) {
          const r = uf.find(i);
          const s = strongOf(r);
          if ((s === want || s === 'X') && !seen.has(r)) { seen.add(r); queue.push(r); }
        }
        while (queue.length) {
          const r = queue.shift();
          for (const nb of adj.get(r) || []) {
            if (seen.has(nb) || strongOf(nb) !== null) continue;
            seen.add(nb);
            queue.push(nb);
          }
        }
        return seen;
      };
      const r1 = reach(1), r0 = reach(0);
      const val = new Array(N), strength = new Array(N), group = new Array(N);
      for (let i = 0; i < N; i++) {
        const r = uf.find(i);
        group[i] = r;
        const s = strongOf(r);
        if (s !== null) { val[i] = s; strength[i] = 'strong'; }
        else if (r1.has(r) && r0.has(r)) { val[i] = 'X'; strength[i] = 'weak'; }
        else if (r1.has(r)) { val[i] = 1; strength[i] = 'weak'; }
        else if (r0.has(r)) { val[i] = 0; strength[i] = 'weak'; }
        else { val[i] = 'Z'; strength[i] = null; }
      }
      return { val, strength, group };
    }

    // A net that directly holds an ideal source (rail or input switch) keeps that level for the
    // transistor gates on it, even when a short makes its group read X. Otherwise a gate tied to
    // GND would "see" X during a short and the circuit would look like it oscillates.
    const own = new Array(N);
    for (let i = 0; i < N; i++) own[i] = src1[i] && src0[i] ? 'X' : src1[i] ? 1 : src0[i] ? 0 : null;
    const gateLevel = (f, val) => {
      const i = netOf(f, 'G');
      return own[i] !== null ? own[i] : val[i];
    };
    const gateOf = (f, val) => {
      const g = gateLevel(f, val);
      if (g !== 0 && g !== 1) return null;
      return f.type === 'NMOS' ? g === 1 : g === 0;
    };

    /** Nets that a source (rail or input) could reach through some channel or resistor (all FETs taken as on). */
    function drivableNets() {
      const uf = makeUF();
      for (const f of fets) uf.union(netOf(f, 'D'), netOf(f, 'S'));
      for (const r of resistors) uf.union(netOf(r, '1'), netOf(r, '2'));
      const src = new Set();
      for (let i = 0; i < N; i++) if (src1[i] || src0[i]) src.add(uf.find(i));
      return Array.from({ length: N }, (_, i) => src.has(uf.find(i)));
    }

    /** Relaxation where floating drivable nets start at `seed` and keep their last level; false if it never settles. */
    function settlesFrom(seed, drivable) {
      const on2 = {};
      for (const f of fets) on2[f.id] = false;
      const mem = drivable.map((d) => (d ? seed : null));
      let e = solve(on2);
      const remember = () => { for (let i = 0; i < N; i++) if (e.val[i] === 0 || e.val[i] === 1) mem[i] = e.val[i]; };
      remember();
      const want = (f) => {
        const i = netOf(f, 'G');
        const g = own[i] !== null ? own[i] : e.val[i] === 'Z' && mem[i] !== null ? mem[i] : e.val[i];
        if (g !== 0 && g !== 1) return false;
        return f.type === 'NMOS' ? g === 1 : g === 0;
      };
      const key = () => fets.map((f) => (on2[f.id] ? 1 : 0)).join('') + '|' + mem.map((m) => (m === null ? '-' : m)).join('');
      const seen2 = new Set([key()]);
      for (let s = 0; s < maxSweeps; s++) {
        let changed = false;
        for (const f of fets) {
          const w = want(f);
          if (w !== on2[f.id]) { on2[f.id] = w; changed = true; e = solve(on2); remember(); }
        }
        if (!changed) return true;
        const k = key();
        if (seen2.has(k)) return false;
        seen2.add(k);
      }
      return false;
    }

    // Switch-level relaxation: all transistors off, then in-order updates until nothing changes.
    const on = {};
    for (const f of fets) on[f.id] = false;
    const stateKey = () => fets.map((f) => (on[f.id] ? 1 : 0)).join('');
    const seen = new Set([stateKey()]);
    let ev = solve(on);
    let stable = false;
    const maxSweeps = 4 * fets.length + 20;
    for (let s = 0; s < maxSweeps; s++) {
      let changed = false;
      for (const f of fets) {
        const want = gateOf(f, ev.val) === true;
        if (want !== on[f.id]) { on[f.id] = want; changed = true; ev = solve(on); }
      }
      if (!changed) { stable = true; break; }
      const key = stateKey();
      if (seen.has(key)) break; // the same state set again: it will loop forever
      seen.add(key);
    }

    // A feedback loop whose gates all float settles trivially in the all-off start: every gate in it
    // reads Z, so nothing ever switches on (a dangling ring of inverters, or an inverter fed by its own
    // output, looked "stable"). Real gates always sit at some level. So when a floating gate sits on a
    // net that some channel could drive, replay from both starting levels: such nets begin at 0 (then 1)
    // and keep their last level while nothing drives them (charge storage). If either start never
    // settles, the circuit oscillates, as the same loop of NOT gates does in a gate level. Otherwise the
    // contract's result (all-off start) stands.
    if (stable) {
      const drivable = drivableNets();
      if (fets.some((f) => { const i = netOf(f, 'G'); return own[i] === null && ev.val[i] === 'Z' && drivable[i]; })) {
        stable = settlesFrom(0, drivable) && settlesFrom(1, drivable);
      }
    }

    /** Per net, the pins its level enters through: source pins, else the nearest conducting
     *  transistor terminal (strong paths first), else the nearest resistor terminal. */
    function switchEntries() {
      const entries = Array.from({ length: N }, () => []);
      const reached = new Array(N).fill(false);
      for (const k of an.pinKeys) {
        const t = an.pinInfo[k].type;
        if (t !== 'VDD' && t !== 'GND' && t !== 'IN') continue;
        entries[an.netOfPin[k]].push(k);
        reached[an.netOfPin[k]] = true;
      }
      const links = (useResistors) => {
        const l = [];
        for (const f of fets) if (on[f.id]) l.push([pinKey(f.id, 'D'), pinKey(f.id, 'S')]);
        if (useResistors) for (const r of resistors) l.push([pinKey(r.id, '1'), pinKey(r.id, '2')]);
        return l;
      };
      // Layered BFS over nets; a net's entries are the element pins it was first reached through.
      const grow = (edges) => {
        let layer = new Set();
        for (let i = 0; i < N; i++) if (reached[i]) layer.add(i);
        while (layer.size) {
          const next = new Set();
          for (const [p, q] of edges) {
            for (const [a, b] of [[p, q], [q, p]]) {
              const u = an.netOfPin[a], v = an.netOfPin[b];
              if (!layer.has(u) || u === v) continue;
              if (!reached[v]) { reached[v] = true; next.add(v); }
              if (next.has(v)) entries[v].push(b);
            }
          }
          layer = next;
        }
      };
      grow(links(false)); // strong paths through conducting transistors
      grow(links(true));  // then weak paths through resistors
      return entries;
    }

    const res = baseResult(level, an, ev.val, ev.strength);
    for (const f of fets) {
      const st = gateOf(f, ev.val);
      res.transistors[f.id] = st === null ? null : on[f.id];
      const g = gateLevel(f, ev.val);
      if (g === 'Z') warnings.push(T('sim.warn.gateFloating', { id: f.id }));
      else if (g === 'X') warnings.push(T('sim.warn.gateConflict', { id: f.id }));
    }
    for (let i = 0; i < N; i++) if (ev.val[i] === 'X' && ev.strength[i] === 'strong') res.shortNets.push(i);
    res.current = wireFlow(an, switchEntries());
    res.warnings = warnings;

    if (!stable) {
      res.ok = false;
      res.status = 'oscillation';
      res.message = T('sim.oscSwitch');
    } else if (res.shortNets.length) {
      // Name the sources that fight, e.g. "短路！电源和地被直接接通".
      const one = new Set(), zero = new Set();
      const g = ev.group[res.shortNets[0]];
      for (let i = 0; i < N; i++) {
        if (ev.group[i] !== g) continue;
        srcName[i].one.forEach((s) => one.add(s));
        srcName[i].zero.forEach((s) => zero.add(s));
      }
      res.ok = false;
      res.status = 'short';
      res.message = T('sim.short', { one: [...one].join(SEP()), zero: [...zero].join(SEP()) });
    }
    return res;
  }

  /**
   * v1.4 E4: the row-independent work of a simulation, done once: the net analysis and, on gate levels, prepGate.
   * Neither simulator writes to it, so one `prepared` serves every row of a table.
   */
  function prepare(level, playerCircuit) {
    const an = analyse(level, fullCircuit(level, playerCircuit));
    return { an, gate: an.mode === 'switch' ? null : prepGate(an) };
  }

  function simulateOn(level, prepared, inputs) {
    const an = prepared.an;
    const inv = {};
    for (const n of level.inputs || []) inv[n] = inputs && inputs[n] ? 1 : 0;
    return an.mode === 'switch' ? simSwitch(level, an, inv) : simGate(level, an, inv, prepared.gate);
  }

  function simulate(level, playerCircuit, inputs) {
    if (isBus(level)) return SPICE.bus.simulate(level, playerCircuit, inputs);
    // v1.5: a sequence level has no answer for inputs alone; this is the circuit just after power-on with these
    // switches (the live board keeps its own state with SPICE.seq, CONTRACT §4b)
    if (level && level.sequence === true) { const M = seqCompile(level, playerCircuit); return seqView(M, seqPowerOn(M, inputs)); }
    if (isAnalog(level)) return SPICE.analog.picture(level, playerCircuit, inputs); // v1.6: volts and amperes, at rest
    return simulateOn(level, prepare(level, playerCircuit), inputs);
  }

  /* ======================================================================
   * 4b. Sequential engine (v1.5, docs/DESIGN-v15-seq.md §3.2; CONTRACT §4b). Used only for levels with
   *     `sequence: true`; the 65 combinational levels never reach this code.
   *
   *   values    0, 1, 'X' (not known), 'Z' (no driver; a part input reads Z as 0)
   *   time      integer; a gate's output changes exactly its LIB delay after an input (transport delay: a pulse
   *             shorter than the delay still comes out). Gates are evaluated with exact ternary extension.
   *   instant   at time t: (1) every net change due at t is applied; (2) the parts with memory whose wait ends at t
   *             take their new state (their outputs change at t, in a second instant at the same t); (3) every part
   *             that reads a changed net is evaluated on the same values (each net has one driver, so the order of
   *             the parts does not matter); (4) new outputs are due at t + delay.
   *   hold      a part with memory takes a new state only after its inputs have held for its delay; a second,
   *             different target before that makes it wait again for the join of both (X where they differ).
   *   level     a level part (SR, DLATCH) whose inputs change at t: target = next(state, inputs); several inputs
   *             changing at the same t are applied one at a time in every order and the results joined.
   *   clocked   clock 0 -> 1 at t is a rising edge, 0 -> X or X -> 1 an uncertain one; data pins are sampled as
   *             (value before t) join (value after t). Rising: target = next(s, sample); uncertain: s join next.
   *             The clock leaving 1 before the wait ends: join with the old state (the pulse was too narrow).
   *   power-on  every driven net X, every state X; at t = 0 the switches and rails take their values and every
   *             part is evaluated once.
   *   step      from the settled state before, the switches that change change at t = 0; run until nothing is due.
   *   limit     still changing after TLIMIT = 8 × (sum of the part delays) + 64: every net that changed in the last
   *             half of that time becomes X, waiting states join in, and X spreads by ternary sweeps.
   *
   * tools/design-v15/engine.js is the reference this code must agree with (tests/engine-v15.test.js compares them
   * on every level, wrong circuit and extra build of the design).
   * ==================================================================== */

  const XV = 'X';
  const rdv = (x) => (x === 'Z' ? 0 : x);
  const lub = (a, b) => (a === b ? a : XV);
  const sameBits = (a, b) => { for (let j = 0; j < a.length; j++) if (a[j] !== b[j]) return false; return true; };
  const joinBits = (a, b) => a.map((x, j) => (x === b[j] ? x : XV));
  const hasX = (a) => { for (let j = 0; j < a.length; j++) if (a[j] === XV) return true; return false; };
  const SEQ_X_MAX = 14;         // more unknown inputs than this on one part with memory: every answer is X
  const SEQ_CACHE_MAX = 60000;  // entries per part type in the ternary caches below

  /** Exact ternary extension of fn over vals (0 / 1 / 'X'): every completion of the X entries; null answers = X. */
  function ternExt(fn, vals, nOut) {
    const xs = [];
    for (let i = 0; i < vals.length; i++) if (vals[i] === XV) xs.push(i);
    const fx = (o) => o.map((b) => (b == null ? XV : b));
    if (!xs.length) return fx(fn(vals));
    if (xs.length > SEQ_X_MAX) return new Array(nOut).fill(XV);
    let res = null;
    const t = vals.slice();
    for (let m = 0; m < (1 << xs.length); m++) {
      for (let j = 0; j < xs.length; j++) t[xs[j]] = (m >> j) & 1;
      const o = fx(fn(t));
      if (!res) res = o.slice(); else for (let j = 0; j < o.length; j++) if (res[j] !== o[j]) res[j] = XV;
    }
    return res;
  }

  // The parts are pure functions, so their ternary answers are kept per part type: key = the values as a base-3
  // number. The arrays that come out of these caches are shared: nothing may write to them.
  const seqCache = new WeakMap(); // lib -> { ev, next, out }: Map(key -> answer)
  function cacheOf(lib) {
    let c = seqCache.get(lib);
    if (!c) { c = { ev: new Map(), next: new Map(), out: new Map() }; seqCache.set(lib, c); }
    return c;
  }
  const tri = (x) => (x === XV ? 2 : x);

  function seqGateEval(el, v) {
    const ins = el.ins, n = ins.length, buf = el.buf;
    let key = 0;
    for (let j = 0; j < n; j++) { const x = rdv(v[ins[j]]); buf[j] = x; key = key * 3 + tri(x); }
    let o = el.cache.get(key);
    if (o === undefined) {
      o = evalTernary(el.lib, buf.slice());
      if (el.cache.size >= SEQ_CACHE_MAX) el.cache.clear();
      el.cache.set(key, o);
    }
    return o;
  }
  /** Outputs of a part with memory in state s (comb pins read from the net values v). */
  function seqChipOut(el, s, v) {
    const ns = s.length, vals = new Array(ns + el.combIdx.length);
    let key = 0;
    for (let j = 0; j < ns; j++) { vals[j] = s[j]; key = key * 3 + tri(s[j]); }
    for (let j = 0; j < el.combIdx.length; j++) { const x = rdv(v[el.ins[el.combIdx[j]]]); vals[ns + j] = x; key = key * 3 + tri(x); }
    if (el.lib.outX) return el.lib.outX(s, vals.slice(ns));   // v1.8: a part may answer for unknown bits itself (RF)
    let o = el.cacheOut.get(key);
    if (o === undefined) {
      o = ternExt(el.fnOut, vals, el.outs.length);
      if (el.cacheOut.size >= SEQ_CACHE_MAX) el.cacheOut.clear();
      el.cacheOut.set(key, o);
    }
    return o;
  }
  /** Next state of a part with memory: s, then one value per data pin (el.dataIdx order). */
  function seqChipNext(el, s, sample) {
    const ns = s.length, vals = new Array(ns + sample.length);
    let key = 0;
    for (let j = 0; j < ns; j++) { vals[j] = s[j]; key = key * 3 + tri(s[j]); }
    for (let j = 0; j < sample.length; j++) { vals[ns + j] = sample[j]; key = key * 3 + tri(sample[j]); }
    if (el.lib.nextX) return el.lib.nextX(s, sample);
    let o = el.cacheNext.get(key);
    if (o === undefined) {
      o = ternExt(el.fnNext, vals, ns);
      if (el.cacheNext.size >= SEQ_CACHE_MAX) el.cacheNext.clear();
      el.cacheNext.set(key, o);
    }
    return o;
  }
  const permsOf = (a) => (a.length <= 1 ? [a] : a.flatMap((x, i) => permsOf(a.slice(0, i).concat(a.slice(i + 1))).map((r) => [x].concat(r))));

  /**
   * SPICE.seq.compile(level, circuit) -> M: the circuit as nets and parts, ready to run. M is not changed by a run
   * (apart from scratch buffers), so one M serves every step of a board until the circuit is edited.
   * opts.order ('reverse' | a number as a shuffle seed): the order the parts are stored in, for the tests that show
   * the result does not depend on it.
   */
  function seqCompile(level, playerCircuit, opts) {
    opts = opts || {};
    const an = analyse(level, fullCircuit(level, playerCircuit || emptyCircuit()));
    const N = an.nets.length;
    const net = (comp, p) => an.netOfPin[pinKey(comp, p)];
    const pinned = new Array(N).fill(null); // net -> { kind: 'in', name } | { kind: 'const', v }
    const conflicts = [];
    for (let i = 0; i < N; i++) {
      const d = an.nets[i].drivers;
      if (d.length > 1) { conflicts.push(i); pinned[i] = { kind: 'const', v: XV }; continue; }
      if (d.length !== 1) continue;
      const c = an.pinInfo[d[0]].comp;
      if (c.type === 'IN') pinned[i] = { kind: 'in', name: ioNameOf(c) };
      else if (c.type === 'VDD') pinned[i] = { kind: 'const', v: 1 };
      else if (c.type === 'GND') pinned[i] = { kind: 'const', v: 0 };
    }
    const sources = [];
    for (let i = 0; i < N; i++) if (pinned[i]) sources.push(i);
    const undriven = an.nets.map((n) => n.drivers.length === 0);
    let els = [];
    const mem = [];
    let sumDelay = 0, maxDelay = 1;
    for (const c of an.comps) {
      const lib = LIB[c.type];
      if (!lib || lib.mode !== 'gate') continue;
      const inPins = lib.pins.filter((p) => p.dir === 'in').map((p) => p.name);
      const outPins = lib.pins.filter((p) => p.dir === 'out').map((p) => p.name);
      const el = { id: c.id, type: c.type, lib, mem: false, d: lib.delay, ins: inPins.map((p) => net(c.id, p)), outs: outPins.map((p) => net(c.id, p)), idx: 0 };
      const cache = cacheOf(lib);
      if (lib.clocked || lib.level) {
        const ns = lib.state;
        const combPins = (lib.comb && lib.comb.pins) || [];
        const dataPins = inPins.filter((p) => p !== lib.clock);
        Object.assign(el, {
          mem: true, level: !!lib.level, k: mem.length, ns,
          clkIdx: lib.clocked ? inPins.indexOf(lib.clock) : -1,
          clkNet: lib.clocked ? net(c.id, lib.clock) : -1,
          dataIdx: dataPins.map((p) => inPins.indexOf(p)),
          combIdx: combPins.map((p) => inPins.indexOf(p)),
          combDelay: lib.comb ? lib.comb.delay : 0,
          cacheNext: cache.next, cacheOut: cache.out,
          fnNext: (b) => { const pv = {}; for (let j = 0; j < dataPins.length; j++) pv[dataPins[j]] = b[ns + j]; return lib.next(b.slice(0, ns), pv); },
          fnOut: (b) => { const pv = {}; for (let j = 0; j < combPins.length; j++) pv[combPins[j]] = b[ns + j]; return lib.out(b.slice(0, ns), pv); },
        });
        mem.push(el);
        sumDelay += lib.delay + el.combDelay;
        maxDelay = Math.max(maxDelay, lib.delay, el.combDelay);
      } else {
        el.cache = cache.ev;
        el.buf = new Array(el.ins.length);
        sumDelay += lib.delay;
        maxDelay = Math.max(maxDelay, lib.delay);
      }
      els.push(el);
    }
    if (opts.order === 'reverse') els.reverse();
    else if (typeof opts.order === 'number') {
      let seed = opts.order >>> 0;
      const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
      for (let i = els.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const x = els[i]; els[i] = els[j]; els[j] = x; }
    }
    els.forEach((el, i) => { el.idx = i; });
    const readers = Array.from({ length: N }, () => []);
    for (const el of els) for (const n of el.ins) if (!readers[n].includes(el)) readers[n].push(el);
    const outNet = {};
    for (const o of level.outputs || []) outNet[o] = net('OUT:' + o, 'P');
    const TLIMIT = 8 * sumDelay + 64;
    let conflict = null;
    if (conflicts.length) {
      const ds = an.nets[conflicts[0]].drivers;
      conflict = T('sim.conflict', { what: counted(ds.length, driverNoun(an, ds)), list: ds.map((k) => describeDriver(an, k)).join(SEP()), node: an.nets[conflicts[0]].name });
    }
    return {
      level, an, N, pinned, sources, undriven, els, mem, readers, outNet, TLIMIT, conflict, conflicts, pre: null,
      parts: mem.map((el) => ({ id: el.id, type: el.type })),
      // scratch of the event loop (a run is not re-entrant)
      _b: Array.from({ length: TLIMIT + maxDelay + 2 }, () => []),
      _stamp: new Int32Array(N), _old: new Array(N), _lastT: new Int32Array(N), _lastV: new Array(N), _chg: new Int32Array(N),
      _touch: new Int32Array(els.length), _pendT: new Int32Array(mem.length), _pendS: new Array(mem.length), _tick: 0,
    };
  }

  // The event loop of one step. st = { v, s, clk }, changed in place. changes = [net, value, net, value, …] applied
  // at t = 0. mode: 0 a step; 1 power-on (every part evaluated at t = 0); 2 power-on with the parts with memory
  // frozen (they show their state and take nothing; seqPowerOn with kept states); 3 after 2: every level part looks
  // at its inputs at t = 0. -> { tEnd, oscillated, notes }
  function seqRun(M, st, changes, mode) {
    const v = st.v, s = st.s, clk = st.clk;
    const B = M._b, stamp = M._stamp, old = M._old, lastT = M._lastT, lastV = M._lastV, chg = M._chg, touch = M._touch;
    const pendT = M._pendT, pendS = M._pendS, pinned = M.pinned, readers = M.readers, TLIMIT = M.TLIMIT;
    lastT.fill(-1); chg.fill(-1); pendT.fill(-1);
    const all = mode === 1 || mode === 2, frozen = mode === 2;
    let dueN = 0, pendN = 0, t = 0, tick = 0, oscillated = false;
    // [kind, el, …]: what may have gone wrong at a part with memory; reported when the part ends the step with an
    // unknown bit. While the board powers on, only a part that had a known bit to lose can complain (kept states).
    const cand = [];
    const suspect = (kind, el) => { if (mode === 0 || !s[el.k].every((b) => b === XV)) cand.push(kind, el); };
    const schedule = (at, n, val) => {
      if (pinned[n]) return;
      if ((lastT[n] >= 0 ? lastV[n] : v[n]) === val) return;
      const b = B[at];
      for (let i = 0; i < b.length; i += 2) if (b[i] === n) { b[i + 1] = val; lastT[n] = at; lastV[n] = val; return; }
      if (!b.length) dueN++;
      b.push(n, val); lastT[n] = at; lastV[n] = val;
    };
    const aim = (el, target, now) => {
      const k = el.k;
      if (pendT[k] >= 0) {
        const p = pendS[k];
        if (!sameBits(p, target)) {
          pendT[k] = now + el.d; pendS[k] = joinBits(p, target);
          suspect('unstable', el);
        }
        return;
      }
      if (!sameBits(target, s[k])) { pendT[k] = now + el.d; pendS[k] = target; pendN++; }
    };
    const levelTarget = (el) => {
      const ins = el.ins, n = ins.length;
      const changed = [];
      for (let j = 0; j < n; j++) if (stamp[ins[j]] === tick) changed.push(j);
      if (changed.length <= 1) return seqChipNext(el, s[el.k], ins.map((ni) => rdv(v[ni])));
      let s2 = null;
      for (const perm of permsOf(changed)) {
        let cur = s[el.k];
        const now = new Set();
        for (const j of perm) {
          now.add(j);
          cur = seqChipNext(el, cur, ins.map((ni, i) => (now.has(i) || stamp[ni] !== tick ? rdv(v[ni]) : rdv(old[ni]))));
        }
        s2 = s2 ? joinBits(s2, cur) : cur;
      }
      return s2;
    };
    if (changes.length) { const b = B[0]; for (let i = 0; i < changes.length; i++) b.push(changes[i]); dueN++; }
    let first = true, scan = 0;
    const touched = [];
    const touchEl = (el) => { if (touch[el.idx] !== tick) { touch[el.idx] = tick; touched.push(el); } };
    while (first || dueN || pendN) {
      // the next time anything is due
      let next = Infinity;
      if (first) next = 0;
      else {
        if (dueN) { while (!B[scan].length) scan++; next = scan; }
        if (pendN) for (let k = 0; k < pendT.length; k++) if (pendT[k] >= 0 && pendT[k] < next) next = pendT[k];
      }
      first = false;
      t = next; scan = t;
      let batch = B[t];
      if (batch.length) { B[t] = []; dueN--; } else batch = null;
      if (t > TLIMIT) { oscillated = true; break; }
      tick = ++M._tick;
      touched.length = 0;
      if (batch) {
        for (let i = 0; i < batch.length; i += 2) {
          const n = batch[i], val = batch[i + 1];
          if (lastT[n] === t) lastT[n] = -1;
          if (v[n] !== val) {
            stamp[n] = tick; old[n] = v[n]; v[n] = val; chg[n] = t;
            const rs = readers[n];
            for (let r = 0; r < rs.length; r++) touchEl(rs[r]);
          }
        }
      }
      const allNow = all && t === 0;
      if (allNow) for (const el of M.els) touchEl(el);
      else if (mode === 3 && t === 0) for (const el of M.mem) if (el.level) touchEl(el);
      // the waits that end now: the state is taken and shows on the outputs at once (the delay has passed)
      if (pendN) {
        for (let k = 0; k < pendT.length; k++) {
          if (pendT[k] !== t) continue;
          const el = M.mem[k], p = pendS[k];
          pendT[k] = -1; pendN--;
          if (!sameBits(p, s[k])) {
            s[k] = p;
            const o = seqChipOut(el, p, v);
            for (let j = 0; j < el.outs.length; j++) schedule(t, el.outs[j], o[j]);
          }
          if (el.level) touchEl(el); // a transparent latch looks at its inputs again
        }
      }
      for (let q = 0; q < touched.length; q++) {
        const el = touched[q];
        if (!el.mem) {
          const o = seqGateEval(el, v);
          for (let j = 0; j < o.length; j++) schedule(t + el.d, el.outs[j], o[j]);
          continue;
        }
        const k = el.k;
        if (allNow) { // power-on: the outputs show the state
          const o = seqChipOut(el, s[k], v);
          for (let j = 0; j < o.length; j++) schedule(t + el.d, el.outs[j], o[j]);
        }
        if (!frozen) {
          if (el.level) { aim(el, levelTarget(el), t); continue; }
          if (stamp[el.clkNet] === tick || allNow) {
            const now = rdv(v[el.clkNet]), seen = clk[k];
            clk[k] = now;
            const rise = seen === 0 && now === 1;
            const maybe = !rise && (seen === 0 || seen === XV) && (now === 1 || now === XV) && !allNow;
            if (pendT[k] >= 0 && !rise && !sameBits(pendS[k], s[k])) {
              // the clock left 1 before the part took the new state: maybe taken, maybe not
              pendS[k] = joinBits(pendS[k], s[k]);
              suspect('narrow', el);
            }
            if (rise || maybe) {
              const sample = el.dataIdx.map((j) => { const ni = el.ins[j]; return lub(rdv(stamp[ni] === tick ? old[ni] : v[ni]), rdv(v[ni])); });
              const nx = seqChipNext(el, s[k], sample);
              if (maybe) suspect('uncertain', el);
              aim(el, rise ? nx : joinBits(s[k], nx), t);
            }
          }
        }
        if (el.combIdx.length) {
          let hit = false;
          for (let j = 0; j < el.combIdx.length; j++) if (stamp[el.ins[el.combIdx[j]]] === tick) hit = true;
          if (hit) {
            const o = seqChipOut(el, s[k], v);
            for (let j = 0; j < o.length; j++) schedule(t + el.combDelay, el.outs[j], o[j]);
          }
        }
      }
    }
    const notes = [];
    if (oscillated) {
      // everything that was still changing in the last stretch becomes X; X then spreads by ternary sweeps
      const win = TLIMIT / 2, osc = new Set();
      for (let n = 0; n < M.N; n++) if (chg[n] >= win && !pinned[n]) { v[n] = XV; osc.add(n); }
      for (let i = 0; i < B.length; i++) {
        const b = B[i];
        if (!b.length) continue;
        for (let j = 0; j < b.length; j += 2) if (!pinned[b[j]]) { v[b[j]] = XV; osc.add(b[j]); }
        B[i] = [];
      }
      const ids = [];
      for (let k = 0; k < pendT.length; k++) if (pendT[k] >= 0) { s[k] = joinBits(s[k], pendS[k]); ids.push(M.mem[k].id); }
      for (let sweep = 0; sweep < 4 * M.N + 8; sweep++) {
        let changed = false;
        for (const el of M.els) {
          const o = el.mem ? seqChipOut(el, s[el.k], v) : seqGateEval(el, v);
          for (let j = 0; j < o.length; j++) { const n = el.outs[j]; if (!pinned[n] && v[n] !== XV && o[j] !== v[n]) { v[n] = XV; changed = true; } }
          if (!el.mem) continue;
          if (el.level) {
            const nx = seqChipNext(el, s[el.k], el.ins.map((ni) => rdv(v[ni])));
            const s2 = joinBits(s[el.k], nx);
            if (!sameBits(s2, s[el.k])) { s[el.k] = s2; changed = true; }
          } else if (rdv(v[el.clkNet]) === XV && clk[el.k] !== XV) {
            clk[el.k] = XV;
            const nx = seqChipNext(el, s[el.k], el.dataIdx.map((j) => rdv(v[el.ins[j]])));
            s[el.k] = joinBits(s[el.k], nx);
            changed = true;
          }
        }
        if (!changed) break;
      }
      const names = [...osc].map((n) => M.an.nets[n].name).sort(natCompare);
      notes.push({ kind: 'osc', nets: names, ids: ids.sort(natCompare) });
    }
    // a part with memory that ends the step with an unknown bit says why (once per part and reason)
    const said = new Set();
    for (let i = 0; i < cand.length; i += 2) {
      const kind = cand[i], el = cand[i + 1];
      if (!hasX(s[el.k]) || said.has(kind + ' ' + el.id)) continue;
      said.add(kind + ' ' + el.id);
      notes.push({ kind, id: el.id });
    }
    return { tEnd: t, oscillated, notes };
  }

  const SEQ_OSC_NAMES = 6; // the oscillation warning names at most this many nets
  function seqWarning(note) {
    if (note.kind === 'osc') {
      const names = note.nets.length ? note.nets : note.ids;
      const list = names.slice(0, SEQ_OSC_NAMES).join(SEP()) + (names.length > SEQ_OSC_NAMES ? ' …' : '');
      return T('sim.warn.seqOsc', { list });
    }
    if (note.kind === 'narrow') return T('sim.warn.seqNarrow', { id: note.id });
    if (note.kind === 'uncertain') return T('sim.warn.seqUncertain', { id: note.id });
    return T('sim.warn.seqUnstable', { id: note.id });
  }
  function seqFinish(st, inputs, runs) {
    const notes = [];
    for (const r of runs) for (const n of r.notes) if (!notes.some((m) => m.kind === n.kind && m.id === n.id && n.kind !== 'osc')) notes.push(n);
    st.inputs = inputs;
    st.tEnd = runs.reduce((a, r) => a + r.tEnd, 0);
    st.oscillated = runs.some((r) => r.oscillated);
    st.notes = notes;
    st.warnings = notes.map(seqWarning);
    return st;
  }
  function seqInputs(M, inputs) {
    const o = {};
    for (const n of M.level.inputs || []) o[n] = inputs && inputs[n] ? 1 : 0;
    return o;
  }
  function seqSourceChanges(M, inv, v) {
    const ch = [];
    for (const n of M.sources) {
      const p = M.pinned[n], val = p.kind === 'const' ? p.v : inv[p.name] ? 1 : 0;
      if (v[n] !== val) ch.push(n, val);
    }
    return ch;
  }

  /**
   * SPICE.seq.powerOn(M, inputs, keep) -> state. Every driven net and every part state X, then the switches take
   * `inputs` and the circuit settles (design §3.2).
   * `keep` (optional) = SPICE.seq.keep(M0, state0) of the board before an edit: the circuit goes on from there
   * instead of from X. A part with memory that has the same id and type starts with the bits it had; a net starts
   * with the value its driving pin had; what is new (a new part, a new part's outputs) starts X. Then every part is
   * evaluated once on those values and the circuit settles like a step: an edit that changes nothing changes
   * nothing, a moved wire acts as if it had been moved on the live board. A clock that is 1 after the edit is not an
   * edge. With keep.parts alone (no keep.nets) the nets start X and the parts with memory hold still until the
   * gates have settled around them.
   */
  function seqPowerOn(M, inputs, keep) {
    const inv = seqInputs(M, inputs);
    const v = new Array(M.N).fill(XV);
    for (let i = 0; i < M.N; i++) if (M.undriven[i]) v[i] = 'Z';
    const keptParts = keep && keep.parts, keptNets = keep && keep.nets;
    let seeded = false;
    const s = M.mem.map((el) => {
      const kept = keptParts && hasOwn(keptParts, el.id) ? keptParts[el.id] : null;
      if (kept && kept.type === el.type && Array.isArray(kept.bits) && kept.bits.length === el.ns) {
        seeded = true;
        return kept.bits.map((b) => (b === 0 || b === 1 ? b : XV));
      }
      return new Array(el.ns).fill(XV);
    });
    const st = { v, s, clk: M.mem.map(() => XV) };
    if (keptNets) {
      for (let i = 0; i < M.N; i++) {
        const d = M.an.nets[i].drivers;
        if (d.length !== 1 || !hasOwn(keptNets, d[0])) continue;
        const x = keptNets[d[0]];
        if (x === 0 || x === 1) v[i] = x;
      }
      for (const el of M.mem) if (!el.level) st.clk[el.k] = rdv(v[el.clkNet]);
      return seqFinish(st, inv, [seqRun(M, st, seqSourceChanges(M, inv, v), 1)]);
    }
    if (!seeded) return seqFinish(st, inv, [seqRun(M, st, seqSourceChanges(M, inv, v), 1)]);
    const a = seqRun(M, st, seqSourceChanges(M, inv, v), 2);
    for (const el of M.mem) if (!el.level) st.clk[el.k] = rdv(v[el.clkNet]);
    return seqFinish(st, inv, [a, seqRun(M, st, [], 3)]);
  }

  /**
   * SPICE.seq.keep(M, state) -> { parts: { partId: { type, bits } }, nets: { drivingPinKey: 0 | 1 | 'X' } }: what
   * powerOn needs to carry a board's state over an edit (plain data; ids and pin keys, no net numbers).
   */
  function seqKeep(M, st) {
    const nets = {};
    for (let i = 0; i < M.N; i++) { const d = M.an.nets[i].drivers; if (d.length === 1) nets[d[0]] = st.v[i]; }
    return { parts: seqPartStates(M, st), nets };
  }

  /** SPICE.seq.step(M, state, inputs) -> the next state (`state` is not changed): the switches that differ change at t = 0. */
  function seqStep(M, prev, inputs) {
    if (!prev || !prev.v || prev.v.length !== M.N || prev.s.length !== M.mem.length) throw new Error('SPICE.seq.step: this state belongs to another circuit');
    const inv = seqInputs(M, inputs);
    const st = { v: prev.v.slice(), s: prev.s.slice(), clk: prev.clk.slice() }; // the bit arrays of s are never written to
    return seqFinish(st, inv, [seqRun(M, st, seqSourceChanges(M, inv, st.v), 0)]);
  }

  /** SPICE.seq.outputs(M, state) -> { lamp: 0 | 1 | 'X' | 'Z' } */
  function seqOutputs(M, st) {
    const o = {};
    for (const name of M.level.outputs || []) { const n = M.outNet[name]; o[name] = n === undefined ? 'Z' : st.v[n]; }
    return o;
  }

  /** SPICE.seq.partStates(M, state) -> { partId: { type, bits: [0 | 1 | 'X'] } } for every part with memory. */
  function seqPartStates(M, st) {
    const o = {};
    for (const el of M.mem) o[el.id] = { type: el.type, bits: st.s[el.k].slice() };
    return o;
  }

  /**
   * SPICE.seq.view(M, state) -> the state in the shape SPICE.simulate returns (CONTRACT §4), for
   * editor.setSimResult and the status line: outputs, pinValues, nets, netOfPin, current, warnings (the static ones
   * of the circuit, then the state's), ok / status / message ('conflict' when two outputs drive one net).
   */
  function seqView(M, st) {
    const an = M.an, v = st.v;
    const pre = M.pre || (M.pre = prepGate(an));
    const res = baseResult(M.level, an, v, v.map((x) => (x === 'Z' ? null : 'strong')));
    res.warnings = pre.warnings.concat(st.warnings || []);
    res.current = pre.flow.slice();
    res.sequence = true;
    res.oscillated = !!st.oscillated;
    if (M.conflict) { res.ok = false; res.status = 'conflict'; res.message = M.conflict; }
    return res;
  }

  /**
   * SPICE.seq.replay(M, steps, upTo) -> the state after step `upTo` (0 = power-on with steps[0]); steps = the
   * level's tests or plain input objects. upTo defaults to the last step.
   */
  function seqReplay(M, steps, upTo) {
    const inOf = (x) => (x && x.inputs ? x.inputs : x) || {};
    const last = Math.min(upTo == null ? steps.length - 1 : upTo, steps.length - 1);
    let st = seqPowerOn(M, inOf(steps[0]));
    for (let k = 1; k <= last; k++) st = seqStep(M, st, inOf(steps[k]));
    return st;
  }

  /** What a lamp shows, as the step message prints it. */
  const seqShown = (a) => (a === XV ? T('run.step.x') : a === undefined ? T('run.step.none') : String(a));
  const seqSaid = (pin, exp, a) => (a === 'Z' ? T('run.stepOpen', { pin, exp }) : T('run.stepPin', { pin, exp, act: seqShown(a) }));

  /** The rows of runLevel for a sequence level (CONTRACT §5). */
  function seqRows(level, M) {
    const rows = [];
    const tests = level.tests || [];
    let st = null;
    for (let k = 0; k < tests.length; k++) {
      const test = tests[k];
      st = k === 0 ? seqPowerOn(M, test.inputs) : seqStep(M, st, test.inputs);
      const actual = seqOutputs(M, st);
      const expected = Object.assign({}, test.expected);
      const bad = [];
      for (const o of Object.keys(expected)) if (expected[o] != null && actual[o] !== expected[o]) bad.push(o);
      let message = '';
      if (M.conflict) message = M.conflict;
      else if (bad.length) message = T('run.step', { k, list: bad.map((o) => seqSaid(o, expected[o], actual[o])).join(T('list.semi')) });
      const row = { step: k, inputs: Object.assign({}, test.inputs), expected, actual, passed: !M.conflict && bad.length === 0, message, state: st };
      seqLazySim(row, M, st);
      rows.push(row);
    }
    return rows;
  }
  // row.sim (the SPICE.simulate shape of the step, CONTRACT §5) is built when it is first read: a run makes up to
  // 32 rows and the game looks at one or two of them
  function seqLazySim(row, M, st) {
    let sim = null;
    Object.defineProperty(row, 'sim', {
      enumerable: true, configurable: true,
      get() { return sim || (sim = seqView(M, st)); },
      set(x) { sim = x; },
    });
  }

  /**
   * The delay of a sequence level's circuit (design §3.5): the longest path from a switch that ends at a lamp or at
   * a data pin of a clocked part that reaches a lamp. Parts are nodes; a path enters a part through an input pin and
   * adds the part's delay (a clocked part: `delay` through its clock pin, comb.delay through a comb pin, and any
   * other pin ends the path: the next edge takes it). Each part at most once on a path, except that a path may end
   * at a data pin of a part it already passed (a register feeding itself through logic: the clock period).
   * opts.from: only these switches; opts.outsOnly: a data pin counts nothing (a build's own clock -> output delay).
   * -> { delay: number | null, capped }
   */
  const SEQ_DELAY_WORK = 2e6;
  function seqDelay(level, an, opts) {
    opts = opts || {};
    const parts = an.comps.filter((c) => c.type === 'IN' || c.type === 'OUT' || isGateType(c.type));
    const index = new Map(parts.map((c, i) => [c.id, i]));
    const P = parts.length;
    const arcs = parts.map(() => []); // part -> [{ to, kind }] over all its outputs; kind: 0 end, 1 data, 2 clk, 3 comb, 4 gate
    const kindOf = (c, p) => {
      if (c.type === 'OUT') return 0;
      const L = LIB[c.type];
      if (L.clocked) return p === L.clock ? 2 : L.comb && L.comb.pins.includes(p) ? 3 : 1;
      return 4;
    };
    for (const n of an.nets) {
      const srcs = [], sinks = [];
      for (const k of n.pins) {
        const info = an.pinInfo[k], i = index.get(info.comp.id);
        if (i === undefined) continue;
        if (info.dir === 'out') srcs.push(i); else if (info.dir === 'in') sinks.push({ to: i, kind: kindOf(info.comp, info.pin) });
      }
      for (const a of srcs) for (const b of sinks) arcs[a].push(b);
    }
    const weight = (i, kind) => { const L = LIB[parts[i].type]; return kind === 3 ? L.comb.delay : L.delay; };
    // which parts reach a lamp (through arcs that go on)
    const reach = new Array(P).fill(false);
    {
      const back = parts.map(() => []);
      const stack = [];
      for (let i = 0; i < P; i++) {
        if (parts[i].type === 'OUT') { reach[i] = true; stack.push(i); }
        for (const e of arcs[i]) back[e.to].push(i);   // v1.8: also through the data pin of a register, whose way out may reach a lamp
      }
      while (stack.length) for (const j of back[stack.pop()]) if (!reach[j]) { reach[j] = true; stack.push(j); }
    }
    // strongly connected components over the arcs that go on (Tarjan): results are kept outside the loops
    const idx = new Array(P).fill(-1), low = new Array(P).fill(0), onSt = new Array(P).fill(false), inLoop = new Array(P).fill(false);
    const stack = [];
    let counter = 0;
    const strong = (u) => {
      idx[u] = low[u] = counter++; stack.push(u); onSt[u] = true;
      let self = false;
      for (const e of arcs[u]) {
        if (e.kind < 2) continue;
        if (e.to === u) self = true;
        if (idx[e.to] < 0) { strong(e.to); low[u] = Math.min(low[u], low[e.to]); }
        else if (onSt[e.to]) low[u] = Math.min(low[u], idx[e.to]);
      }
      if (low[u] === idx[u]) {
        const members = [];
        let w;
        do { w = stack.pop(); onSt[w] = false; members.push(w); } while (w !== u);
        if (members.length > 1 || self) for (const m of members) inLoop[m] = true;
      }
    };
    for (let i = 0; i < P; i++) if (idx[i] < 0) strong(i);
    const memo = new Map();
    const onPath = new Array(P).fill(false);
    let work = 0, capped = false;
    const walk = (i, kind) => {
      if (++work > SEQ_DELAY_WORK) { capped = true; return -Infinity; }
      if (kind === 0) return 0;
      if (kind === 1) return !opts.outsOnly && reach[i] ? 0 : -Infinity;
      const key = i * 8 + kind, keep = !inLoop[i];
      if (keep && memo.has(key)) return memo.get(key);
      let best = -Infinity;
      onPath[i] = true;
      for (const e of arcs[i]) {
        if (onPath[e.to] && e.kind !== 1) continue; // a data pin ends the path: a register may feed itself
        const r = walk(e.to, e.kind);
        if (r > best) best = r;
      }
      onPath[i] = false;
      const res = best === -Infinity ? -Infinity : weight(i, kind) + best;
      if (keep) memo.set(key, res);
      return res;
    };
    let delay = -Infinity;
    for (let i = 0; i < P; i++) {
      const c = parts[i];
      if (c.type !== 'IN') continue;
      if (opts.from && !opts.from.includes(ioNameOf(c))) continue;
      onPath[i] = true;
      for (const e of arcs[i]) { const r = walk(e.to, e.kind); if (r > delay) delay = r; }
      onPath[i] = false;
    }
    return { delay: capped || delay === -Infinity ? null : delay, capped };
  }

  SPICE.seq = {
    compile: seqCompile, powerOn: seqPowerOn, step: seqStep, outputs: seqOutputs,
    keep: seqKeep, partStates: seqPartStates, view: seqView, replay: seqReplay,
  };

  /* ======================================================================
   * 5. Level runner, metrics, stars
   * ==================================================================== */

  /** Longest IN -> OUT path summing LIB delays; null if there is no path or the relevant part is cyclic. */
  function gateDelay(an) {
    const isNode = (c) => c.type === 'IN' || c.type === 'OUT' || isGateType(c.type);
    const nodes = an.comps.filter(isNode);
    const succ = new Map(), pred = new Map();
    for (const c of nodes) { succ.set(c.id, new Set()); pred.set(c.id, new Set()); }
    for (const net of an.nets) {
      const srcs = [], sinks = [];
      for (const k of net.pins) {
        const info = an.pinInfo[k];
        if (!isNode(info.comp)) continue;
        if (info.dir === 'out') srcs.push(info.comp.id);
        else if (info.dir === 'in') sinks.push(info.comp.id);
      }
      for (const s of srcs) for (const t of sinks) { succ.get(s).add(t); pred.get(t).add(s); }
    }
    const flood = (starts, edges) => {
      const seen = new Set(starts);
      const stack = starts.slice();
      while (stack.length) for (const n of edges.get(stack.pop())) if (!seen.has(n)) { seen.add(n); stack.push(n); }
      return seen;
    };
    const fromIn = flood(nodes.filter((c) => c.type === 'IN').map((c) => c.id), succ);
    const toOut = flood(nodes.filter((c) => c.type === 'OUT').map((c) => c.id), pred);
    const rel = new Set([...fromIn].filter((id) => toOut.has(id)));
    const weight = new Map(nodes.map((c) => [c.id, isGateType(c.type) ? LIB[c.type].delay : 0]));
    const memo = new Map();
    const state = new Map(); // 1 = on stack, 2 = done
    let cyclic = false;
    const longest = (id) => {
      if (state.get(id) === 2) return memo.get(id);
      if (state.get(id) === 1) { cyclic = true; return 0; }
      state.set(id, 1);
      let best = 0;
      for (const n of succ.get(id)) if (rel.has(n)) best = Math.max(best, longest(n));
      state.set(id, 2);
      memo.set(id, weight.get(id) + best);
      return memo.get(id);
    };
    let result = null;
    for (const c of nodes) {
      if (c.type !== 'IN' || !rel.has(c.id)) continue;
      const d = longest(c.id);
      result = result === null ? d : Math.max(result, d);
    }
    return cyclic ? null : result;
  }

  function computeMetrics(level, playerCircuit, rows, prepared) {
    const pc = playerCircuit || emptyCircuit();
    const reserved = reservedIds(level);
    const own = (pc.comps || []).filter((c) => c && c.id != null && !reserved.has(up(c.id)));
    const m = { parts: own.length, cost: null, delay: null, transistors: null, staticRows: null };
    const an = prepared ? prepared.an : analyse(level, fullCircuit(level, pc));
    if (an.mode === 'gate') {
      m.cost = own.reduce((s, c) => s + ((LIB[c.type] && LIB[c.type].cost) || 0), 0);
      m.delay = level.sequence === true ? seqDelay(level, an).delay : gateDelay(an); // v1.5 E3: loops are allowed
    } else {
      m.transistors = own.filter((c) => isFet(c.type)).length;
      const rs = an.comps.filter((c) => c.type === 'R');
      m.staticRows = rows.filter((row) => {
        const sim = row.sim;
        return rs.some((r) => {
          const a = sim.nets[sim.netOfPin[pinKey(r.id, '1')]];
          const b = sim.nets[sim.netOfPin[pinKey(r.id, '2')]];
          return a !== b && a.strength === 'strong' && b.strength === 'strong' &&
            ((a.value === 1 && b.value === 0) || (a.value === 0 && b.value === 1));
        });
      }).length;
    }
    return m;
  }

  /** `prepared` (optional) = prepare(level, pc): the caller runs many rows on one analysis (v1.4 E4). */
  function runRow(level, pc, test, prepared) {
    const sim = prepared ? simulateOn(level, prepared, test.inputs || {}) : simulate(level, pc, test.inputs || {});
    const expected = Object.assign({}, test.expected);
    const actual = Object.assign({}, sim.outputs);
    let message = '';
    let passed = sim.ok;
    if (!sim.ok) message = sim.message;
    else {
      const msgs = [];
      for (const o of Object.keys(expected)) {
        const a = actual[o];
        if (a === expected[o]) continue;
        passed = false;
        if (a === 'Z') msgs.push(T('run.outFloating', { out: o }));
        else if (a === 'X' && level.mode !== 'switch') msgs.push(T('run.outLoop', { out: o }));
        else if (a === 'X') msgs.push(T('run.outX', { out: o }));
        else if (a === undefined) msgs.push(T('run.outMissing', { out: o }));
        else msgs.push(T('run.outWrong', { out: o, want: expected[o], got: a }));
      }
      message = msgs.join(T('list.semi'));
    }
    return { inputs: Object.assign({}, test.inputs), expected, actual, passed, message, sim };
  }

  function structuralErrors(level, pc) {
    const errors = [];
    const reserved = reservedIds(level);
    const palette = Array.isArray(level.palette) ? level.palette : null;
    const seen = new Set();
    const badTypes = new Set();
    let parts = 0;
    for (const c of pc.comps || []) {
      if (!c || c.id == null) continue;
      const id = up(c.id);
      if (reserved.has(id)) { errors.push(T('run.err.idLocked', { id: c.id })); continue; }
      if (seen.has(id)) { errors.push(T('run.err.idTwice', { id: c.id })); continue; }
      seen.add(id);
      parts++;
      if (badTypes.has(c.type)) continue;
      if (!LIB[c.type] || LIB[c.type].mode === 'io') { badTypes.add(c.type); errors.push(T('run.err.unknownType', { type: c.type })); }
      else if (palette && !palette.includes(c.type)) { badTypes.add(c.type); errors.push(T('logic.notAllowed', { type: c.type })); }
    }
    if (level.maxParts != null && parts > level.maxParts) {
      errors.push(T('run.err.tooMany', { max: level.maxParts, n: parts }));
    }
    return errors;
  }

  const parCache = new Map();

  function parOf(level) {
    if (level && level.mode === 'stage') return SPICE.Stage.parOf(level);
    // v1.6: an analog level writes its par in its file, a little above the reference (parts, average power in W)
    if (isAnalog(level)) return level.par ? Object.assign({}, level.par) : null;
    if (isBus(level)) return SPICE.bus.parOf(level); // v1.8: par is written in the level's file; the reference reaches it (tools/design-v18/check.js)
    if (!level || !level.solution) return null;
    const hit = parCache.get(level.id);
    if (hit && hit.level === level && hit.solution === level.solution) return Object.assign({}, hit.par);
    const prepared = prepare(level, level.solution);
    const rows = level.sequence === true ? [] : (level.tests || []).map((t) => runRow(level, level.solution, t, prepared));
    const par = computeMetrics(level, level.solution, rows, prepared);
    parCache.set(level.id, { level, solution: level.solution, par });
    return Object.assign({}, par);
  }

  // A passing run earns one star, plus one per target reached on that same run.
  function starKeys(level) {
    if (level.mode === 'stage') return ['size', 'speed'];
    if (isAnalog(level)) return ['parts', 'power'];
    return level.mode === 'switch' ? ['parts', 'staticRows'] : ['cost', 'delay'];
  }
  function meets(key, value, limit) {
    return value != null && limit != null && value <= (key === 'power' ? limit * (1 + 1e-9) : limit);
  }
  function starsFor(level, passed, m, par) {
    if (!passed) return 0;
    if (!par) return 3;
    return 1 + starKeys(level).filter(k => par[k] == null || meets(k, m[k], par[k])).length;
  }
  SPICE.Stars = { keys: starKeys, meets, count: starsFor, parOf };

  function runLevel(level, playerCircuit) {
    if (level.mode === 'stage') return SPICE.Stage.run(level, playerCircuit); // v1.8: not a board of parts (stage.js)
    const pc = playerCircuit || emptyCircuit();
    const errors = structuralErrors(level, pc);
    if (isBus(level)) return SPICE.bus.run(level, pc, errors);
    if (level.sequence === true) return runSequence(level, pc, errors);
    if (isAnalog(level)) return SPICE.analog.run(level, pc, errors);
    const prepared = prepare(level, pc); // v1.4 E4: one analysis for every row and for the metrics
    const rows = (level.tests || []).map((t) => runRow(level, pc, t, prepared));
    const firstFail = rows.findIndex((r) => !r.passed);
    const passed = errors.length === 0 && firstFail === -1;
    const metrics = computeMetrics(level, pc, rows, prepared);
    const par = parOf(level);
    return { passed, errors, rows, firstFail, metrics, par, stars: starsFor(level, passed, metrics, par) };
  }

  /** v1.5: runLevel for a sequence level: the tests are steps in order, from power-on (CONTRACT §5). */
  function runSequence(level, pc, errors) {
    const M = seqCompile(level, pc);
    const rows = seqRows(level, M);
    const firstFail = rows.findIndex((r) => !r.passed);
    const passed = errors.length === 0 && firstFail === -1;
    const metrics = computeMetrics(level, pc, rows, { an: M.an });
    const par = parOf(level);
    return { passed, errors, rows, firstFail, metrics, par, stars: starsFor(level, passed, metrics, par) };
  }

  function truthTable(inputNames, outputNames, fn) {
    const n = inputNames.length;
    const rows = [];
    for (let m = 0; m < (1 << n); m++) {
      const inputs = {};
      inputNames.forEach((name, i) => { inputs[name] = (m >> (n - 1 - i)) & 1; });
      const r = fn(Object.assign({}, inputs)) || {};
      const expected = {};
      for (const o of outputNames) {
        const v = r[o];
        expected[o] = v === true ? 1 : v === false ? 0 : v;
      }
      rows.push({ inputs, expected });
    }
    return rows;
  }

  /* ======================================================================
   * Exports
   * ==================================================================== */

  Object.assign(SPICE, {
    levelFixedComps,
    fullCircuit,
    nextId,
    nextWireId,
    autoPlace,
    partGeom,
    cloneCircuit,
    emptyCircuit,
    toNetlist,
    parseNetlist,
    simulate,
    runLevel,
    truthTable,
  });
  // Internals, exposed for unit tests and debugging only (not part of the contract).
  SPICE._logic = {
    analyse, natCompare, formatOhms, parseSpiceNumber, gateDelay, computeMetrics, evalTernary, runRow, structuralErrors,
    seqDelay: (level, circuit, opts) => seqDelay(level, analyse(level, fullCircuit(level, circuit || emptyCircuit())), opts),
    seqCompile, ternExt,
    // v1.6: what analog.js shares with this file
    starsFor, tierName, levelNum, ioNameOf, canonNode, halfWidth, readWire, circuitFrom,
  };

  // Under Node (tests, tools) one require gives the whole game logic; the page loads the files one by one (build.js).
  if (typeof module !== 'undefined' && module.exports) {
    if (typeof require === 'function') { require('./solver.js'); require('./analog.js'); require('./isa.js'); require('./bus.js'); require('./stage.js'); }
    module.exports = SPICE;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
