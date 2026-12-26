/* Design v1.4 (tier 4, 加/乘法器与运算器): the parts the tier would unlock, as SPICE.LIB entries.
 * Prototype only: install(SPICE) adds them to the LIB of a Node session (the shipped logic.js is not touched).
 * Pin order = SPICE pin order = chip pin order on the board (inputs down the left edge, outputs down the right).
 * cost / delay: the NAND-equivalent cost and the NAND depth of the cheapest flat NAND build we know
 * (nand.js derives them and check.js asserts that these constants agree), the rule HA (5/3) and FA (9/6) follow. */
'use strict';

const bits = (v, n) => Array.from({ length: n }, (_, i) => (v >> (n - 1 - i)) & 1); // MSB first
const num = (arr) => arr.reduce((s, b) => s * 2 + (b ? 1 : 0), 0);                // MSB first

const PARTS = {
  // alu-1: 4-bit ripple-carry adder (TTL 7483 / 74283)
  ADD4: {
    name: '四位加法器',
    ins: ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0', 'CIN'], outs: ['COUT', 'S3', 'S2', 'S1', 'S0'],
    fn: (v) => { const s = num(v.slice(0, 4)) + num(v.slice(4, 8)) + v[8]; return bits(s, 5); },
    cost: 36, delay: 12,
    desc: '把两个四位二进制数 A3A2A1A0、B3B2B1B0 和进位 CIN 相加：S3S2S1S0 是和，COUT 是第五位进位。',
  },
  // alu-2: 4-bit subtractor, two's complement (A + 非B + 1); C = 1 when A ≥ B (no borrow)
  SUB4: {
    name: '四位减法器',
    ins: ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'], outs: ['C', 'D3', 'D2', 'D1', 'D0'],
    fn: (v) => { const a = num(v.slice(0, 4)), b = num(v.slice(4, 8)); return [a >= b ? 1 : 0].concat(bits((a - b + 16) & 15, 4)); },
    cost: 40, delay: 13,
    desc: '计算四位减法 D3D2D1D0 = A − B。够减时 C=1；不够减时 C=0，D 显示借了 16 之后的差（补码）。',
  },
  // alu-3: 4-bit magnitude comparator (TTL 7485, without the cascade inputs)
  CMP4: {
    name: '四位比较器',
    ins: ['A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'], outs: ['GT', 'EQ', 'LT'],
    fn: (v) => { const a = num(v.slice(0, 4)), b = num(v.slice(4, 8)); return [a > b ? 1 : 0, a === b ? 1 : 0, a < b ? 1 : 0]; },
    cost: 44, delay: 14,
    desc: '比较两个四位数 A 和 B：A 大于 B 时 GT=1，相等时 EQ=1，小于时 LT=1。',
  },
  // alu-4: 2-bit × 2-bit multiplier
  MUL2: {
    name: '两位乘法器',
    ins: ['A1', 'A0', 'B1', 'B0'], outs: ['P3', 'P2', 'P1', 'P0'],
    fn: (v) => bits(num(v.slice(0, 2)) * num(v.slice(2, 4)), 4),
    cost: 14, delay: 4,
    desc: '计算 P3P2P1P0 = A1A0 × B1B0，也就是两个两位数相乘，积最多有四位。',
  },
  // alu-6: one-bit ALU slice. F1F0: 00 与，01 或，10 加，11 减（B 取反后相加）; COUT = 0 in the logic modes
  ALU1: {
    name: '一位运算单元',
    ins: ['F1', 'F0', 'A', 'B', 'CIN'], outs: ['Y', 'COUT'],
    fn: (v) => {
      const [f1, f0, a, b, c] = v;
      if (!f1) return [f0 ? (a | b) : (a & b), 0];
      const bb = f0 ? 1 - b : b, s = a + bb + c;
      return [s & 1, s >> 1];
    },
    cost: 25, delay: 11,
    desc: '一位运算单元：F1F0 = 00 时 Y = A 且 B，01 时 Y = A 或 B（这两种 COUT=0）；10 时算 A + B + CIN，11 时算 A + 非B + CIN。',
  },
  // alu-7: 4-bit ALU (74181 era, four ops) with carry and zero flags
  ALU4: {
    name: '四位运算器',
    ins: ['F1', 'F0', 'A3', 'A2', 'A1', 'A0', 'B3', 'B2', 'B1', 'B0'], outs: ['C', 'Y3', 'Y2', 'Y1', 'Y0', 'Z'],
    fn: (v) => {
      const [f1, f0] = v, a = num(v.slice(2, 6)), b = num(v.slice(6, 10));
      let y, c = 0;
      if (!f1) y = f0 ? (a | b) : (a & b);
      else if (!f0) { y = (a + b) & 15; c = (a + b) >> 4; }
      else { y = (a - b + 16) & 15; c = a >= b ? 1 : 0; }
      return [c].concat(bits(y, 4), [y === 0 ? 1 : 0]);
    },
    cost: 104, delay: 22,
    desc: '四位运算器：F1F0 = 00 与，01 或，10 加，11 减（A − B）。C 是进位（减法时 C=1 表示够减），Z=1 表示结果是 0。',
  },
};

/** Adds PARTS to SPICE.LIB in the shape of logic.js defGate (the prototype of work item E1). */
function install(SPICE) {
  for (const [type, p] of Object.entries(PARTS)) {
    if (SPICE.LIB[type]) continue;
    SPICE.LIB[type] = {
      type, name: p.name, short: type, mode: 'gate',
      pins: p.ins.map((n) => ({ name: n, dir: 'in' })).concat(p.outs.map((n) => ({ name: n, dir: 'out' }))),
      desc: p.desc,
      eval: (ins) => p.fn(ins.map((x) => (x ? 1 : 0))),
      cost: p.cost, delay: p.delay,
    };
  }
  return SPICE;
}

module.exports = { PARTS, install, bits, num };
