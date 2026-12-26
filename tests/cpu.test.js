'use strict';
// v1.8: tier 8 「微处理器（汇编）」: the instruction set (src/isa.js), the boards with bus wires (src/bus.js, cpu-1 … cpu-4) and the
// program levels (src/stages/asm-engine.js, cpu-5 … cpu-7); docs/CONTRACT.md §16. The long proof is tools/design-v18/check.js.
// Run: node --test tests/cpu.test.js
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
for (const f of ['logic.js', 'levels.js']) require(path.join(__dirname, '..', 'src', f));
require(path.join(__dirname, '..', 'src', 'i18n', 'zh-CN.js'));
const SPICE = globalThis.SPICE, I = SPICE.isa, B = SPICE.bus, A = SPICE.asm, Stage = SPICE.Stage;
const CPU = SPICE.MAIN_LEVELS.filter((l) => l.tier === 'cpu'), level = (id) => CPU.find((l) => l.id === id);
const show = (w) => I.show(w);
const circuitOf = (l, x) => (l.mode === 'stage' ? Stage.circuitOf(x) : x), wrongOf = (l, w) => circuitOf(l, l.mode === 'stage' ? w.work : w.circuit);
let seed = 8;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return Math.floor(seed / 65536) % n; };

describe('the instruction set', () => {
  it('every word has one reading that assembles back to it', () => {
    for (let w = 0; w < 4096; w++) assert.equal(I.asm(I.show(w))[0] | 0, I.clean(w), I.show(w));
  });
  it('a listing assembles back, with its labels', () => {
    for (let k = 0; k < 500; k++) {
      const w = Array.from({ length: 1 + rnd(16) }, () => rnd(4096)), n = I.length(w), r = I.assemble(I.source(w));
      assert.deepEqual([r.errors, r.words], [[], w.slice(0, n).map(I.clean)], I.source(w));
    }
  });
  it('typed freely: small letters, a missing #, full-width signs, Chinese labels, remarks', () => {
    const r = I.assemble('开始：mov r2，#10 ; 次数\n圈: out 5\n  OUT #5\n\nSub R2 , 1\njz 门\nJMP 圈\n门: OUT 9');
    assert.deepEqual([r.errors, r.words], [[], level('cpu-5').solution.rom]);
  });
  it('a card put in or taken out: the jumps still lead where they led; at the end every number stays', () => {
    const p = I.asm('IN R0\nJZ 3\nJMP 0\nOUT R0'), more = I.insert(p, 1, I.asm('OUT #1')[0]);
    assert.deepEqual(more.map(show), ['IN R0', 'OUT #1', 'JZ 4', 'JMP 0', 'OUT R0']);
    assert.deepEqual(I.remove(more, 1), p);
    const jz = I.asm('SUB R2,#1\nJZ 3'), end = I.insert(jz, 2, I.asm('JMP 0')[0]);
    assert.deepEqual(end.map(show), ['SUB R2,#1', 'JZ 3', 'JMP 0'], 'the line that JZ names comes later');
    assert.deepEqual(I.remove(end, 2), jz);
    assert.deepEqual(I.move(p, 3, 0).map(show), ['OUT R0', 'IN R0', 'JZ 0', 'JMP 1']);
    assert.equal(I.insert(new Array(16).fill(0x800), 3, 0), null, 'sixteen lines are full');
  });
  it('the machine on the board and the interpreter agree on any program, beat by beat', () => {
    const b = A.board(level('cpu-7')); let beats = 0;
    for (let k = 0; k < 150; k++) {
      const rom = Array.from({ length: 16 }, () => I.clean(rnd(4096))), tape = Array.from({ length: 6 }, () => rnd(16)), o = { limit: 40 };
      const seen = B.runBoard(B.machine(b, A.circuitOf({ rom })), tape, o), run = I.run(rom, tape, o); beats += run.count;
      assert.deepEqual([seen.end, seen.count, seen.outs, seen.beats.map((x) => [x.at, x.r, x.z])], [run.end, run.count, run.outs, run.beats.map((x) => [x.at, x.r, x.z])], I.source(rom));
    }
    assert.ok(beats > 1500, beats + ' beats');
  });
});

describe('the seven levels', () => {
  it('stand in their order, the last one the boss of the tier', () => {
    assert.deepEqual(CPU.map((l) => l.id), ['cpu-1', 'cpu-2', 'cpu-3', 'cpu-4', 'cpu-5', 'cpu-6', 'cpu-7']);
    assert.deepEqual(CPU.map((l) => [!!l.bus, l.mode, l.stage || null]), [[true, 'gate', null], [true, 'gate', null], [true, 'gate', null], [true, 'gate', null], [false, 'stage', 'asm'], [false, 'stage', 'asm'], [false, 'stage', 'asm']]);
  });
  for (const l of CPU) {
    it(l.id + ': the reference has ★★★ at par, an empty board fails, every mistake fails and is told in Chinese', () => {
      const t0 = process.cpuUsage(), r = SPICE.runLevel(l, circuitOf(l, l.solution)), t = process.cpuUsage(t0);
      assert.deepEqual([r.passed, r.stars, r.message], [true, 3, '']);
      const keys = l.mode === 'stage' ? ['size', 'speed'] : ['cost', 'delay'];
      assert.deepEqual(keys.map((k) => r.metrics[k]), keys.map((k) => l.par[k]), 'par');
      assert.ok((t.user + t.system) / 1000 < 400, 'judged in ' + (t.user + t.system) / 1000 + ' ms');
      const none = SPICE.runLevel(l, circuitOf(l, l.mode === 'stage' ? { rom: [] } : { comps: [], wires: [] }));
      assert.equal(none.passed, false);
      assert.ok(l.wrong.length >= 3);
      for (const w of l.wrong) {
        const f = SPICE.runLevel(l, wrongOf(l, w)), row = f.rows[f.firstFail] || {}, say = f.message || row.message || (f.errors[0] && (f.errors[0].message || f.errors[0])) || '';
        assert.equal(f.passed, false, w.why); assert.equal(f.stars, 0);
        assert.ok(/[\u4e00-\u9fff]/.test(say) && !/undefined|NaN|null/.test(say) && say.length <= 120, w.why + ' → ' + say);
      }
    });
    it(l.id + ': what stands in the text panel is read back as the same work', () => {
      const c = circuitOf(l, l.solution), net = SPICE.toNetlist(l, c), back = SPICE.parseNetlist(l, net.body, c);
      assert.deepEqual(back.errors, []);
      assert.equal(SPICE.runLevel(l, back.circuit).stars, 3);
    });
    it(l.id + ': goal, hints and bubbles keep to the rules of the text', () => {
      assert.ok(l.goal.length <= 80, l.goal);
      assert.equal(l.hints.length, l.num >= 3 ? 6 : 4);
      for (const h of l.hints) assert.ok(h.length <= 100 && !/上一关|前一关|答案|左边|右边|上方|下方/.test(h), h);
      for (const b of l.tutorial) {
        assert.ok(b.text.length <= 60, b.text);
        assert.match(b.until, /^(next|wired|ran|placed:\w+|wire:.+|data:\w+\.\d+|work:line:\d+:\w+|work:word:\d+:.+|stepped:\d+)$/);
      }
      const all = [l.goal].concat(l.hints, l.tutorial.map((b) => b.text)).join('');
      assert.ok(!/元件|网络|[\u{1F300}-\u{1FAFF}]/u.test(all), 'one word for one thing');
    });
  }
  it('all seven processor puzzles have playable stories, with the order slips and cable lengths on the test tapes', () => {
    for (let n = 1; n <= 7; ++n) {
      const l = level('cpu-' + n);
      assert.ok(l.client && l.brief && l.dialogueBefore.length && l.dialogueAfter.length && l.fact.length > 20, l.id);
    }
    const mul = level('cpu-6'), gcd = level('cpu-7');
    assert.match(mul.brief, /a × b/);
    assert.match(mul.dialogueAfter.map(l => l.text).join(''), /第一单十五，第二单八.*零/);
    assert.match(gcd.brief, /最大公约数/);
    assert.match(gcd.dialogueBefore.map(l => l.text).join(''), /六米和四米.*两米一段/);
  });
});

describe('the boards with bus wires', () => {
  it('a thick wire is four lines: written A[3:0], thick only to thick', () => {
    const l = level('cpu-1'), net = SPICE.toNetlist(l, l.solution);
    assert.match(net.header, /XALU F1 F0 A\[3:0\] B\[3:0\] C ALU_Y\[3:0\] Z ALU4/);
    const r = SPICE.runLevel(l, { comps: [], wires: [{ id: 'w1', a: { comp: 'IN:OP1', pin: 'P' }, b: { comp: 'XALU', pin: 'A' } }] });
    assert.equal(r.passed, false);
  });
  it('two that speak at once are a clash, nobody at all reads 0', () => {
    const l = level('cpu-3'), r = SPICE.runLevel(l, l.wrong[0].circuit), says = r.message || r.rows[r.firstFail].message;
    assert.match(says, /撞车|一起/);
    assert.match(SPICE.runLevel(l, { comps: [], wires: [] }).rows[0].message, /应为 6，实际是 0/);
  });
  it('a pasted program word overrides only the editable ROM line, and plain wiring preserves it', () => {
    const l = level('cpu-2'), body = SPICE.toNetlist(l, l.solution).body;
    const word = '.ROM XROM 3 1001 0000 0011';
    assert.ok(body.includes(word), body);
    const programmed = SPICE.parseNetlist(l, body).circuit;
    assert.equal(programmed.data.XROM[3], l.solution.data.XROM[3]);
    assert.deepEqual(SPICE.parseNetlist(l, body.replace(word, ''), programmed).circuit.data, programmed.data);
    const clear = SPICE.parseNetlist(l, '.rom xrom 3 000000000000', programmed);
    assert.equal(clear.circuit.data.XROM[3], 0);
    assert.equal(programmed.data.XROM[3], l.solution.data.XROM[3]);
    for (const text of [word.replace(' 3 ', ' 2 '), word.replace('XROM', 'OTHER'), word.slice(0, -1),
      word + '0', word.slice(0, -1) + 'X', word + '\n' + word]) {
      const r = SPICE.parseNetlist(l, text);
      assert.equal(r.circuit, null, text);
      assert.match(r.errors[0].message, /ROM/, text);
    }
    assert.ok(SPICE.parseNetlist(level('cpu-4'), word).errors.length, 'locked ROM');
  });
  it('a wrong line of the netlist is told in a whole sentence, with its line and its own name', () => {
    const l = level('cpu-4'), at = (text) => SPICE.parseNetlist(l, text).errors.map((e) => [e.line, e.message]);
    assert.deepEqual(at('X1 N[3:0] CAL Q DLATCH'), [[1, 'N[3:0] 和 X1 这只引脚的粗细不一样：四根一组的节点要加 [3:0]，单根的不用加']]);
    assert.deepEqual(at('V1 N[3:0] LD DC 0'), [[1, 'V1 两头的节点粗细不一样：四根一组的节点要加 [3:0]，单根的不用加']]);
    assert.deepEqual(at('X1 Z CAL Q DLATCH\nX1 Q OP3 Y AND'), [[2, '零件名 X1 重复了：第 1 行已经用过这个名字，请换一个']]);
    assert.deepEqual(at('XPC Z CAL Q DLATCH'), [[1, '零件名 XPC 已被关卡自带的零件占用，请换一个名字']]);
    assert.deepEqual(at('X7 Z AND'), [[1, 'X7 是 AND，需要 3 个节点（A B Y），可这里写了 1 个']]);
    for (const t of ['V1 Z', 'R1 Z 0 1k', 'X1', 'X1 Z CAL ZS CNT4', 'X1 A B Y AND2']) for (const [n, m] of at(t)) assert.ok(n === 1 && /[\u4e00-\u9fff]/.test(m) && !/\{|undefined/.test(m), m);
  });
  it('the order of the parts and wires changes nothing', () => {
    for (const l of CPU.filter((x) => x.bus)) {
      const s = l.solution, turned = Object.assign({}, s, { comps: s.comps.slice().reverse(), wires: s.wires.slice().reverse().map((w) => ({ id: w.id, a: w.b, b: w.a })) });
      assert.deepEqual(SPICE.runLevel(l, turned).metrics, SPICE.runLevel(l, s).metrics, l.id);
    }
  });
});

describe('the program levels', () => {
  const l = level('cpu-7');
  it('odd saved work never throws and never passes', () => {
    for (const w of [null, undefined, 5, 'x', [], {}, { rom: null }, { rom: 'IN R0' }, { rom: [-1, 9999, null, 'a', 1.5, {}] }, { rom: new Array(40).fill(0xfff) }, { rom: [0x800], src: 7 }, { rom: [0x800], src: 'IN R9' }]) {
      const e = Stage.engine('asm'), r = e.judge(l, w);
      assert.equal(r.passed, false); assert.ok(r.message);
      assert.equal(typeof e.text(l, w), 'string');
      assert.equal(e.reached(l, w, 'line:3:JZ'), false);
      assert.ok(A.words(w).length <= 16);
    }
  });
  it('numbers instructions from zero, skips comments, blank lines and bare labels, and keeps the bad instruction in place', () => {
    const src = '  ; 注释\r\n起点：\r\n \r\n MOV R2, 3\r\nloop: OUT 5 ; beep\r\n  foo R1\r\nJMP loop';
    assert.deepEqual(A.lineNumbers(src), ['', '', '', 0, 1, 2, 3]);
    const err = Stage.parse(level('cpu-5'), src).errors[0];
    assert.equal(err.line, 6);
    assert.equal(A.lineNumbers(src)[err.line - 1], 2);
  });
  it('the first loop only advances with the correct registers, constants and destinations', () => {
    const first = level('cpu-5'), e = Stage.engineOf(first);
    const goals = first.tutorial.map(t => t.until).filter(u => u.startsWith('work:word:')).map(u => u.slice(5));
    const rom = I.asm('MOV R2,3\nOUT 5\nSUB R2,1\nJZ 5\nJMP 1');
    assert.equal(goals.length, 5);
    for (const [i, bad] of ['MOV R0,3', 'OUT 0', 'SUB R1,1', 'JZ 4', 'JMP 0'].entries()) {
      assert.equal(e.reached(first, { rom }, goals[i]), true);
      const changed = rom.slice(); changed[i] = I.asm(bad)[0];
      assert.equal(e.reached(first, { rom: changed }, goals[i]), false, bad);
    }
  });
  it('the guide asks for a line by its name and by its whole word', () => {
    const e = Stage.engine('asm'), w = { rom: I.asm('MOV R2,#3\nOUT #5\nSUB R2,#1') };
    assert.deepEqual(['line:2:SUB', 'line:1:SUB', 'word:0:MOV R2,#3', 'word:0:MOV R2,#4'].map((n) => e.reached(l, w, n)), [true, false, true, false]);
  });
  it('a typing error names its line; a program keeps the words the player typed', () => {
    const r = SPICE.parseNetlist(l, 'IN R0\nFOO R1'), ok = SPICE.parseNetlist(l, 'again: in r0 ; first\nJMP again');
    assert.equal(r.circuit, null); assert.equal(r.errors[0].line, 2); assert.equal(r.errors[0].message, '没有 “FOO” 这条指令');   // physical line 2, instruction address 1
    assert.equal(SPICE.toNetlist(l, ok.circuit).body, 'again: in r0 ; first\nJMP again');
  });
  it('a failed run says on which tape and beat, and where a pair outside the tapes went wrong', () => {
    const r = SPICE.runLevel(l, wrongOf(l, l.wrong[0])), x = SPICE.runLevel(l, wrongOf(l, l.wrong[5]));
    assert.equal(r.at.tape, 0); assert.ok(r.at.beat > 0);
    assert.ok(Array.isArray(x.at.extra) && x.rows[x.rows.length - 1].extra && x.rows.slice(0, l.tapes.length).every((y) => y.passed));
  });
  it('an endless loop ends with a word about it', () => {
    const r = SPICE.runLevel(l, Stage.circuitOf({ rom: I.asm('again: JMP again') }));
    assert.equal(r.passed, false); assert.match(r.message, /跳回了自己/);
  });
});

describe('the words of the screen', () => {
  it('every instruction has its nickname and its line of explanation', () => {
    for (const o of ['MOV', 'ADD', 'SUB', 'AND', 'OR', 'IN', 'OUT', 'JZ', 'JMP']) for (const k of ['asm.' + o, 'asm.' + o + '.desc']) assert.ok(SPICE.I18N_ZH[k], k);
  });
  it('every string that the view asks for by name is there', () => {
    const fs = require('fs'), src = ['ui-program.js', 'stages/asm-view.js', 'editor-bus.js'].map((f) => fs.readFileSync(path.join(__dirname, '..', 'src', f), 'utf8')).join('\n');
    const keys = new Set([...src.matchAll(/(?:\bt|tx)\('([a-z][\w.]+)'/g)].map((m) => m[1]));
    assert.ok(keys.size > 40);
    for (const k of keys) if (!k.endsWith('.')) assert.ok(SPICE.I18N_ZH[k] != null, k);
  });
});
