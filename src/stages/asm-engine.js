/* SPICE — stages/asm-engine.js: the levels with instruction cards (v1.8, cpu-5 … cpu-7; docs/DESIGN-v18-cpu.md §3, §5; CONTRACT §15, §16).
 *
 * work = { rom: [words], src }: the lines of the program store, twelve bits each (src/isa.js), at most sixteen; src: the text the
 * player typed, kept with his names and notes as long as it says the same words. The board under the program is always the
 * same: the machine of the four levels before (MACHINE), a bus board without a part of the player. The tapes run on that board,
 * bit by bit (SPICE.bus.judge); the pairs that are only tried (every) run in the interpreter of isa.js, which does the same as the
 * board (tools/design-v18/check.js proves it). Pure, no DOM; safe under Node. */
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  const B = SPICE.bus, I = SPICE.isa;
  const four = (n) => [3, 2, 1, 0].map((k) => n + k), group = (n) => ({ name: n, bits: four(n) });
  const comp = (id, type, x, y) => ({ id, type, x, y });
  const wires = (list) => list.map((s, i) => { const e = s.split('-').map((k) => { const d = k.lastIndexOf('.'); return { comp: k.slice(0, d), pin: k.slice(d + 1) }; }); return { id: 'L' + (i + 1), a: e[0], b: e[1] }; });

  /** PC and ROM on the left, the control unit, then the register file and the ALU on one bus, OUT on the right. */
  const MACHINE = {
    mode: 'gate', bus: true, sequence: true, clocks: ['CLK'], program: true, rails: false, palette: [], tests: [], limit: 400,
    inputs: ['RST', 'CLK'].concat(four('IN')), outputs: four('OUT').concat(['WR', 'RD']), groups: [group('IN'), group('OUT')],
    layout: { 'IN:RST': { x: 70, y: 440 }, 'IN:CLK': { x: 70, y: 500 }, 'IN:IN': { x: 70, y: 560 }, 'OUT:WR': { x: 930, y: 420 }, 'OUT:OUT': { x: 930, y: 500 }, 'OUT:RD': { x: 930, y: 560 } },
    locked: [comp('XPC', 'PC', 220, 440), comp('XROM', 'ROM', 220, 160), comp('XCTL', 'CTL', 400, 200), comp('XN', 'BUF4', 400, 440), comp('XI', 'BUF4', 400, 540), comp('XRF', 'RF', 600, 140), comp('XALU', 'ALU4', 600, 360), comp('XSEL', 'SEL4', 780, 140), comp('XZ', 'REG1', 780, 320), comp('XOUT', 'REG4', 780, 500)],
    lockedWires: wires(['IN:RST.P-XPC.R', 'IN:CLK.P-XPC.CLK', 'IN:CLK.P-XRF.CLK', 'IN:CLK.P-XZ.CLK', 'IN:CLK.P-XOUT.CLK', 'XPC.Q-XROM.A',
      'XROM.OP3-XCTL.OP3', 'XROM.OP2-XCTL.OP2', 'XROM.OP1-XCTL.OP1', 'XROM.OP0-XCTL.OP0', 'XROM.OP3-XRF.OFF', 'XROM.R-XRF.R', 'XROM.N-XN.A', 'XROM.N-XPC.D',
      'XCTL.F1-XALU.F1', 'XCTL.F0-XALU.F0', 'XCTL.MV-XSEL.S', 'XCTL.WE-XRF.WE', 'XCTL.CAL-XZ.LD', 'XCTL.EN-XN.EN', 'XCTL.RD-XI.EN', 'XCTL.RD-OUT:RD.P', 'XCTL.WR-XOUT.LD', 'XCTL.WR-OUT:WR.P', 'XCTL.JP-XPC.LD', 'XZ.Q-XCTL.ZF', 'XALU.Z-XZ.D',
      'XRF.A-XALU.A', 'XRF.B-XALU.B', 'XN.Y-XRF.B', 'XI.Y-XRF.B', 'XRF.B-XSEL.B', 'XRF.B-XOUT.D', 'XALU.Y-XSEL.A', 'XSEL.Y-XRF.DI', 'IN:IN.P-XI.A', 'XOUT.Q-OUT:OUT.P']),
    nodes: { 'XPC.Q': 'PC', 'XZ.Q': 'ZF', 'XRF.A': 'A', 'XRF.B': 'BUS', 'XALU.Y': 'Y', 'XSEL.Y': 'DI' },
  };
  const boards = new WeakMap(), FROM = ['id', 'tier', 'num', 'title', 'palette', 'limit', 'tapes', 'every', 'pair', 'codesOut'];
  /** The machine with the tapes of a level on it: what SPICE.bus judges, runs and draws. */
  function board(level) {
    if (!boards.has(level)) { const o = Object.assign({}, MACHINE); FROM.forEach((k) => { if (level[k] !== undefined) o[k] = level[k]; }); boards.set(level, o); }
    return boards.get(level);
  }
  /** The words of a piece of work, whatever was saved: at most sixteen, no empty lines at the end. */
  function words(work) {
    const l = (work && Array.isArray(work.rom) ? work.rom : []).slice(0, I.LINES).map((w) => (Number.isInteger(w) && w >= 0 && w < 4096 ? I.clean(w) : 0));
    return l.slice(0, I.length(l));
  }
  const circuitOf = (work) => ({ comps: [], wires: [], data: { XROM: words(work) } });
  const count = (rom) => rom.filter((w) => w).length;
  const same = (a, b) => a.length === b.length && a.every((w, k) => w === b[k]);

  function judge(level, work) {
    const b = board(level), rom = words(work), c = circuitOf(work), r = B.judge(b, c), par = level.par || {}, size = count(rom);
    const message = r.pass ? '' : B.say.verdict(b, c, r), at = r.pass ? null : { tape: r.tape === undefined ? null : r.tape, extra: r.extra ? r.extra.tape : null, beat: r.beat === undefined ? null : r.beat };
    const outs = (t) => (size ? I.run(rom, t.tape, { expect: t.expect, loop: true, limit: b.limit, trace: false }).outs : []);
    const rows = level.tapes.map((t, i) => { const ok = r.pass || !!r.extra || i < r.tape, bad = i === r.tape; return { ok, seen: ok || bad, name: t.name, tape: t.tape, expect: t.expect, outs: ok ? t.expect : bad ? outs(t) : [], message: bad ? message : '' }; });
    if (r.extra) rows.push({ ok: false, seen: true, extra: true, name: B.say.pair(b, r.extra.tape), tape: r.extra.tape, expect: r.extra.expect, outs: outs(r.extra), message });
    const metrics = { size, speed: r.pass ? r.beats : null };
    return { passed: !!r.pass, stars: SPICE.Stars.count(level, r.pass, metrics, par), message, at, rows, metrics };
  }

  /** The program as text. What the player typed stays as he wrote it while it says the same. */
  function text(level, work) {
    const rom = words(work);
    if (work && typeof work.src === 'string') { const r = I.assemble(work.src); if (!r.errors.length && same(words({ rom: r.words }), rom)) return work.src; }
    return I.source(rom);
  }
  // Keep physical line numbers for text edits and highlights. The list and jumps count
  // statements from zero, including an instruction the player has not finished typing.
  const statement = (line) => line.replace(/;.*$/, '').replace(/^\s*(?:[^\s:]+\s*:\s*)*/, '');
  function lineNumbers(src) {
    let pc = 0;
    return I.half(String(src)).split(/\r?\n/).map((line) => statement(line) ? pc++ : '');
  }
  function parse(level, src) {
    const r = I.assemble(src), errors = r.errors.map((e) => ({ line: e.line, message: B.say.typed(e) }));
    // an instruction this level does not have yet
    if (!errors.length) {
      const allowed = new Set(level.palette);
      I.half(String(src)).split(/\r?\n/).forEach((l, i) => { const name = statement(l).split(/\s/)[0].toUpperCase(); if (I.BY_NAME.has(name) && !allowed.has(name)) errors.push({ line: i + 1, message: B.say.t('asm.err.nameHere', { line: i + 1, word: name }) }); });
    }
    return errors.length ? { work: null, errors } : { work: { rom: words({ rom: r.words }), src: String(src) }, errors: [] };
  }

  /** The two lines of 任务 and the names on the result card. */
  function stars(level) {
    const t = B.say.t, p = level.par;
    return [{ label: t('ui.goal.words', { n: p.size }), limit: p.size, name: t('ui.result.words') }, { label: t('ui.goal.beats', { n: p.speed }), limit: p.speed, name: t('ui.result.beats') }];
  }
  /** The steps of the guide: 'line:2:SUB' = line 2 holds a SUB; 'word:0:MOV R2,#3' = line 0 says exactly this. */
  function reached(level, work, name) {
    const m = /^(line|word):(\d+):(.+)$/.exec(name), w = m && words(work)[+m[2]];
    return !!w && (m[1] === 'line' ? I.split(w).name === m[3] : I.show(w) === m[3]);
  }

  SPICE.asm = { MACHINE, board, words, circuitOf, count, lineNumbers };
  SPICE.Stage.engine('asm', { empty: () => ({ rom: [] }), judge, text, parse, stars, reached });
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
