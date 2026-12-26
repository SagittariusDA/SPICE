/* Design v1.5: prototype data of the tier-5 levels (时序与存储器, seq-1 … seq-7), main line only, in the level-file
 * shape of CONTRACT §6 plus the fields this design proposes (docs/DESIGN-v15-seq.md §3):
 *   sequence: true        tests are steps in order; the circuit's state carries from one step to the next
 *   clocks:   ['CLK']     inputs drawn as push buttons; a step that changes a clock changes no other input
 *   tests[k].expected[o] = null   not checked in that step (「–」: the value is not known yet after power-on)
 * No story text (client, brief, dialogue): the owner's decision. Text here: titles, goals, hints, the seq-1
 * tutorial, the per-level fact draft (历史档案, §6 of the design) and the reasons of the wrong circuits.
 * Kept in step with the game: tests/seq-steps.test.js compares every field with src/levels/seq-1.js … seq-7.js.
 * The step lists, layouts and some goals and hints changed when the levels were built and played (§2, 「as built」).
 * Usage: const L = require('./levels-v15.js')(SPICE)  ->  { MAIN: [levels], builds: {…} } */
'use strict';
const { install, bits, num } = require('./parts.js');

module.exports = function build(SPICE) {
  install(SPICE);
  const { comp, circuit, ioLayout } = SPICE._lv;
  const level = (d) => Object.assign({ tier: 'seq', mode: 'gate', rails: false, maxParts: null, locked: [], lockedWires: [], unlocks: null, tutorial: [], sequence: true, clocks: [] }, d);
  const D4 = ['D3', 'D2', 'D1', 'D0'], Q4 = ['Q3', 'Q2', 'Q1', 'Q0'], B4 = ['B3', 'B2', 'B1', 'B0'];
  const setNum = (o, names, x) => { names.forEach((n, i) => { o[n] = (x >> (names.length - 1 - i)) & 1; }); return o; };

  /**
   * steps(ins, outs, script, model) -> tests. script: one entry per step, the inputs that change in that step
   * ({ S: 1 }, or { D: 9 } for a whole group via `groups`); the first entry is the power-on step (inputs not named
   * are 0). model: { init() -> state, step(state, prev, cur) -> state, out(state, cur) -> { out: 0|1|null } }.
   * An output the model does not know (null) is not checked in that step.
   */
  function steps(ins, outs, script, model, groups) {
    const tests = [];
    let cur = {}; ins.forEach((n) => { cur[n] = 0; });
    let prev = null, st = model.init();
    script.forEach((ch, k) => {
      const next = Object.assign({}, cur);
      for (const [key, val] of Object.entries(ch)) {
        const g = groups && groups[key];
        if (g) setNum(next, g, val); else { if (!ins.includes(key)) throw new Error('step ' + k + ': ' + key); next[key] = val; }
      }
      st = k === 0 ? model.step(st, null, next) : model.step(st, cur, next);
      const o = model.out(st, next);
      const expected = {};
      outs.forEach((n) => { expected[n] = o[n] == null ? null : o[n]; });
      tests.push({ inputs: next, expected });
      prev = cur; cur = next;
    });
    return tests;
  }
  const rise = (p, c, clk) => !!p && p[clk] === 0 && c[clk] === 1;
  const outNum = (names, q) => { const r = {}; names.forEach((n, i) => { r[n] = q == null ? null : (q >> (names.length - 1 - i)) & 1; }); return r; };
  // a clock pulse in the script: two steps, rise then fall
  const pulse = (clk) => [{ [clk]: 1 }, { [clk]: 0 }];

  const MAIN = [];

  /* ------------------------------------------------------------------ seq-1 记住一位 (SR latch, guided) -> SR */
  {
    const ins = ['S', 'R'], outs = ['Q', 'QN'];
    const model = {
      init: () => null,
      step: (q, p, c) => (c.S ? 1 : c.R ? 0 : q),
      out: (q) => ({ Q: q, QN: q == null ? null : 1 - q }),
    };
    const script = [{}, { S: 1 }, { S: 0 }, { R: 1 }, { R: 0 }, { S: 1 }, { S: 0 }, { S: 1 }, { S: 0 }, { R: 1 }, { R: 0 }, { R: 1 }, { R: 0 }];
    const parts = [comp('X1', 'NOR', 480, 180), comp('X2', 'NOR', 480, 400)];
    const ref = ['IN:R.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:S.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:QN.P'];
    MAIN.push(level({
      id: 'seq-1', num: 1, title: '记住一位',
      goal: 'S=1 时把 Q 点亮（置位），R=1 时把 Q 熄灭（复位），S 和 R 都是 0 时 Q 保持不变。QN 的值始终和 Q 相反。',
      inputs: ins, outputs: outs,
      palette: ['NOR', 'OR', 'NOT'],
      layout: ioLayout(ins, [180, 400], outs, [180, 400]),
      tests: steps(ins, outs, script, model),
      solution: circuit(parts, ref),
      wrong: [
        { why: '没有回路：Q 直接接 S，S 一拨回去就忘了', circuit: circuit([comp('X1', 'NOT', 480, 400)], ['IN:S.P-OUT:Q.P', 'IN:S.P-X1.A', 'X1.Y-OUT:QN.P']) },
        { why: 'S 和 R 接反了：S 一拨，Q 反而灭', circuit: circuit(parts, ['IN:S.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:R.P-X2.A', 'X1.Y-X2.B', 'X2.Y-OUT:QN.P']) },
        { why: '只接了一半回路：QN 不看 Q', circuit: circuit(parts, ['IN:R.P-X1.A', 'X2.Y-X1.B', 'X1.Y-OUT:Q.P', 'IN:S.P-X2.A', 'IN:R.P-X2.B', 'X2.Y-OUT:QN.P']) },
        { why: 'QN 没接灯', circuit: circuit(parts, ref.filter((s) => s !== 'X2.Y-OUT:QN.P')) },
      ],
      extras: [{ name: 'OR + NOT instead of NOR (same cost and delay)', stars: 3, circuit: circuit(
        [comp('X1', 'OR', 320, 180), comp('X2', 'NOT', 520, 180), comp('X3', 'OR', 320, 400), comp('X4', 'NOT', 520, 400)],
        ['IN:R.P-X1.A', 'X4.Y-X1.B', 'X1.Y-X2.A', 'X2.Y-OUT:Q.P', 'IN:S.P-X3.A', 'X2.Y-X3.B', 'X3.Y-X4.A', 'X4.Y-OUT:QN.P']) }],
      unlocks: 'SR',
      hints: [
        '想让电路记住状态，输出就得绕回来接到输入上，让回路咬住自己的尾巴。记住或非门的规律：只要有一个输入是 1，它的输出就一定是 0。',
        '用两个或非门：一个输出 Q，一个输出 QN，把各自的输出接到对方的一个输入上，围成一个圈。剩下的两个输入引脚，一个接 S，一个接 R。',
        '圈围好了，可是把 S 拨到 1 时灯 Q 反而灭了？因为或非门只要有一个输入变成 1，自己的输出就会被压成 0。想想 R=1 的时候，应该被压灭的是哪一盏灯？',
      ],
      // guided (like alu-1): the bubbles place both NOR and ask for every wire of the reference
      tutorial: [
        { text: '这一层级的电路会记住之前的状态，所以表里一行代表一步：从上往下按顺序执行，上一步留下的状态会带进下一步。', target: 'truth', until: 'next' },
        { text: '表里的「?」表示未知，刚上电时谁也不知道 Q 是 0 还是 1；「–」表示不检查，那一步输出是几都可以。', target: 'truth', until: 'next' },
        { text: '先从零件栏放一个或非门到画布上，它的输出就是红灯 Q。', target: 'palette:NOR', until: 'placed:NOR' },
        { text: '把开关 R 接到这个或非门上圈出来的输入引脚上。', target: 'pin:X1.A', until: 'wire:IN:R.P-X1.A' },
        { text: '把这个或非门的输出接到灯 Q 上。', target: 'pin:X1.Y', until: 'wire:X1.Y-OUT:Q.P' },
        { text: '再放第二个或非门到画布上，它的输出用来接绿灯 QN。', target: 'palette:NOR', until: 'placed:NOR' },
        { text: '把开关 S 接到第二个或非门上圈出来的输入引脚上。', target: 'pin:X2.A', until: 'wire:IN:S.P-X2.A' },
        { text: '把第二个或非门的输出接到灯 QN 上。', target: 'pin:X2.Y', until: 'wire:X2.Y-OUT:QN.P' },
        { text: '把灯 QN 那一路的输出接回第一个或非门空着的输入引脚上。', target: 'pin:X1.B', until: 'wire:X2.Y-X1.B' },
        { text: '再把灯 Q 那一路的输出接回第二个或非门空着的输入引脚上，这样整个回路就闭上了。', target: 'pin:X2.B', until: 'wire:X1.Y-X2.B' },
        // two bubbles, because 'toggled' is met by the first flip: with one, 「它记住了」 went away before S was back
        { text: '现在拨一下开关 S，你会看到灯 Q 亮起来了。', target: 'input:S', until: 'toggled' },
        { text: '再把开关 S 拨回 0，看看灯 Q 会不会灭掉。', target: 'input:S', until: 'toggled' },
        { text: '灯 Q 还一直亮着，说明它记住刚才的报警了！点「运行测试」，一步一步检查整张表。', target: 'run', until: 'ran' },
      ],
      fact: '1918 年，英国的埃克尔斯和乔丹为“触发电路”申请了专利：两只电子管互相牵制，能稳稳停在两种状态中的一种。它就是触发器的祖先。',
    }));
  }

  /* ------------------------------------------------------------------ seq-2 门控锁存器 (gated D latch) -> DLATCH */
  {
    const ins = ['D', 'E'], outs = ['Q'];
    const model = { init: () => null, step: (q, p, c) => (c.E ? c.D : q), out: (q) => ({ Q: q }) };
    const script = [{}, { D: 1 }, { E: 1 }, { D: 0 }, { D: 1 }, { E: 0 }, { D: 0 }, { D: 1 }, { D: 0 }, { E: 1 }, { E: 0 }, { D: 1 }, { D: 0 }, { D: 1 }, { E: 1 }, { E: 0 }];
    const parts = [comp('X1', 'NOT', 260, 380), comp('X2', 'AND', 460, 200), comp('X3', 'AND', 460, 400), comp('X4', 'SR', 680, 300)];
    const ref = ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'IN:D.P-X1.A', 'X1.Y-X3.A', 'IN:E.P-X3.B', 'X2.Y-X4.S', 'X3.Y-X4.R', 'X4.Q-OUT:Q.P'];
    MAIN.push(level({
      id: 'seq-2', num: 2, title: '门控锁存器',
      goal: 'E=1 时 Q 跟着 D 变化；E=0 时 Q 锁住不变，不管 D 怎么拨动。',
      inputs: ins, outputs: outs,
      palette: ['SR', 'AND', 'OR', 'NOT', 'NOR'],
      layout: ioLayout(ins, [180, 440], outs, [280]),
      tests: steps(ins, outs, script, model),
      solution: circuit(parts, ref),
      wrong: [
        { why: '没有锁存：Q 直接接 D', circuit: circuit([], ['IN:D.P-OUT:Q.P']) },
        { why: 'R 没受 E 管：E=0 时 D 一变 0 就复位了', circuit: circuit(parts.slice(0, 2).concat(parts.slice(3)), ref.filter((s) => !/X3\./.test(s)).concat(['X1.Y-X4.R'])) },
        { why: 'R 空着：存进去的 1 再也清不掉', circuit: circuit(parts.slice(1, 2).concat(parts.slice(3)), ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X4.S', 'X4.Q-OUT:Q.P']) },
        { why: 'R 是 S 取反：E=0 时 S=0，R 就成了 1，一关门就清零', circuit: circuit(parts.slice(0, 2).concat(parts.slice(3)),
          ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'X2.Y-X1.A', 'X1.Y-X4.R', 'X2.Y-X4.S', 'X4.Q-OUT:Q.P']) },
        { why: '用与门、或门自己搭的选择器回路：E 变的一瞬间会闪一下，存的值丢了（X）', circuit: circuit(
          [comp('X1', 'NOT', 260, 380), comp('X2', 'AND', 460, 200), comp('X3', 'AND', 460, 400), comp('X4', 'OR', 680, 300)],
          ['IN:D.P-X2.A', 'IN:E.P-X2.B', 'IN:E.P-X1.A', 'X1.Y-X3.B', 'X4.Y-X3.A', 'X2.Y-X4.A', 'X3.Y-X4.B', 'X4.Y-OUT:Q.P']) },
      ],
      unlocks: 'DLATCH',
      hints: [
        '「记住一位」里造好的 SR 锁存器正好能用上：S=1 时存下 1，R=1 时存下 0。在 E=0 的时候，必须让 S 和 R 全都是 0，它才会保持原来的值不变。',
        '在 E=1 时，D=1 要变成 S=1，所以可以用一个与门把 D 和 E 合起来接到 S。至于 R 那一边，同样也得受开关 E 的控制。',
        '如果只接好了 S，那 D 从 1 拨到 0 时 Q 还会一直亮着，因为没人给它复位。在 E=1 的时候，R 应该在 D 是几的时候变成 1 呢？4 个零件就能拿三颗星。',
      ],
      fact: '1948 年 6 月，曼彻斯特的“宝贝”机用一支显像管（威廉姆斯管）存数，跑通了第一个存放在电子内存里的程序。',
    }));
  }

  /* ------------------------------------------------------------------ seq-3 主从触发器 (master-slave D flip-flop) -> DFF */
  {
    const ins = ['D', 'CLK'], outs = ['Q'];
    const model = { init: () => null, step: (q, p, c) => (rise(p, c, 'CLK') ? c.D : q), out: (q) => ({ Q: q }) };
    const script = [{}, { D: 1 }, { CLK: 1 }, { D: 0 }, { CLK: 0 }, { D: 1 }, { D: 0 }, { CLK: 1 }, { CLK: 0 }, { D: 1 }, { CLK: 1 }, { CLK: 0 }, { D: 0 }, { CLK: 1 }, { D: 1 }, { CLK: 0 }];
    const parts = [comp('X1', 'NOT', 260, 360), comp('X2', 'DLATCH', 460, 260), comp('X3', 'DLATCH', 680, 260)];
    const ref = ['IN:CLK.P-X1.A', 'IN:D.P-X2.D', 'X1.Y-X2.E', 'X2.Q-X3.D', 'IN:CLK.P-X3.E', 'X3.Q-OUT:Q.P'];
    MAIN.push(level({
      id: 'seq-3', num: 3, title: '主从触发器',
      goal: 'Q 只在 CLK 从 0 变到 1 的那一瞬取 D 的值；其余时间不管 D 怎么变化，Q 都保持不变。',
      inputs: ins, outputs: outs, clocks: ['CLK'],
      palette: ['DLATCH', 'SR', 'NOT', 'AND', 'OR', 'NOR'],
      layout: ioLayout(ins, [240, 440], outs, [260]),
      tests: steps(ins, outs, script, model),
      solution: circuit(parts, ref),
      wrong: [
        { why: '只有一个锁存器：CLK=1 时 D 一变 Q 就跟着变', circuit: circuit(parts.slice(1, 2), ['IN:D.P-X2.D', 'IN:CLK.P-X2.E', 'X2.Q-OUT:Q.P']) },
        { why: '主从两级都接 CLK：一起开，一起关', circuit: circuit(parts.slice(1), ['IN:D.P-X2.D', 'IN:CLK.P-X2.E', 'X2.Q-X3.D', 'IN:CLK.P-X3.E', 'X3.Q-OUT:Q.P']) },
        { why: '非门接反了一级：成了下降沿取值', circuit: circuit(parts, ['IN:CLK.P-X1.A', 'IN:D.P-X2.D', 'IN:CLK.P-X2.E', 'X2.Q-X3.D', 'X1.Y-X3.E', 'X3.Q-OUT:Q.P']) },
        // the cheapest circuit the search finds below par (7): it fails on the hold rule (§3.2)
        { why: '用 CLK 与 非CLK 造一个窄脉冲去开锁存器：脉冲比锁存器的延迟还短，存不稳（X）', circuit: circuit(
          [comp('X1', 'DLATCH', 680, 260), comp('X2', 'NOT', 260, 360), comp('X3', 'AND', 460, 400)],
          ['IN:D.P-X1.D', 'X3.Y-X1.E', 'IN:CLK.P-X2.A', 'IN:CLK.P-X3.A', 'X2.Y-X3.B', 'X1.Q-OUT:Q.P']) },
      ],
      unlocks: 'DFF',
      hints: [
        '一个 D 锁存器在 E=1 期间一直是敞开的，D 一变 Q 就跟着变。如果想只在“那一下”取值，得把两个锁存器排成一队，像船闸的两道门那样轮流开合。',
        '前面一个叫主锁存器，接输入 D；后面一个叫从锁存器，接主的 Q，从的 Q 再接到灯。两道门不能同时打开，所以一个的 E 直接接 CLK，另一个的 E 要先过一个非门。',
        '哪一个直接接 CLK，哪一个先接非门呢？在 CLK=1 时灯 Q 会跟着主走，这时候主的门必须关上，新的 D 才进不来。3 个零件就能拿三颗星。',
      ],
      tutorial: [   // the first clock: the button's own tip needs a mouse, a phone has none
        { text: 'CLK 是英文 Clock 的缩写，指的是时钟信号。它从 0 变到 1 叫上升沿 ↑，从 1 变回 0 叫下降沿 ↓。', target: 'truth', until: 'next' },
        { text: '平时时钟由振荡器自动打拍子，这一关先用按钮代替它：按住就是 1，松开就是 0。你按一下 CLK 试试。', target: 'input:CLK', until: 'toggled' },
      ],
      fact: '早期的计算机拿声音记数：1949 年剑桥的 EDSAC 用 32 根水银延迟线当内存，数据是在水银里来回奔跑的声波脉冲。',
    }));
  }

  /* ------------------------------------------------------------------ seq-4 四位寄存器 (register with load) -> REG4 */
  {
    const ins = D4.concat(['LD', 'CLK']), outs = Q4;
    const model = { init: () => null, step: (q, p, c) => (rise(p, c, 'CLK') && c.LD ? num(D4.map((n) => c[n])) : q), out: (q) => outNum(Q4, q) };
    const G = { D: D4 };
    // Store 11 (1011) while the next question brings 5. Change D and LD while CLK is high: no extra edge.
    // Store 5, then 13, then 4. The held and loaded values distinguish the four data wires.
    const script = [{}, { D: 11, LD: 1 }, ...pulse('CLK'), { D: 5 }, { LD: 0 }, ...pulse('CLK'),
      { LD: 1 }, { CLK: 1 }, { D: 10 }, { LD: 0 }, { CLK: 0 }, { D: 13 }, { CLK: 1 }, { LD: 1 }, { CLK: 0 }, ...pulse('CLK'),
      { D: 2, LD: 0 }, ...pulse('CLK'), { D: 4, LD: 1 }, ...pulse('CLK')];
    // 140 units a row (the lamps too): a MUX is 108 tall and a dropped part keeps 20 units from the others. The first
    // MUX 8 units lower: clear of the goal in a 1024×600 window; dropped there it lands on the grid, at 100
    const dff = [0, 1, 2, 3].map((i) => comp('X' + (i + 1), 'DFF', 640, 100 + 140 * i));
    const mux = [0, 1, 2, 3].map((i) => comp('X' + (i + 5), 'MUX', 420, i ? 100 + 140 * i : 108));
    const regWires = (sel) => {
      const w = [];
      for (let i = 0; i < 4; i++) {
        const b = 3 - i, d = 'X' + (i + 1), m = 'X' + (i + 5);
        if (sel === 'mux') w.push(d + '.Q-' + m + '.A', 'IN:D' + b + '.P-' + m + '.B', 'IN:LD.P-' + m + '.S', m + '.Y-' + d + '.D');
        else w.push('IN:D' + b + '.P-' + d + '.D');
        w.push(d + '.Q-OUT:Q' + b + '.P');
      }
      return w;
    };
    const ref = regWires('mux').concat([1, 2, 3, 4].map((i) => 'IN:CLK.P-X' + i + '.CLK'));
    MAIN.push(level({
      id: 'seq-4', num: 4, title: '四位寄存器',
      goal: 'CLK 从 0 变 1 时，如果 LD=1 就把 D 存进来，如果 LD=0 就保持原来的数不变。Q 输出当前存着的数。',
      inputs: ins, outputs: outs, clocks: ['CLK'],
      groups: [{ name: 'D', bits: D4 }, { name: 'Q', bits: Q4 }],
      palette: ['DFF', 'MUX', 'AND', 'OR', 'NOT'],
      layout: ioLayout(ins, [130, 170, 210, 250, 370, 480], outs, [100, 240, 380, 520]),
      tests: steps(ins, outs, script, model, G),
      solution: circuit(dff.concat(mux), ref),
      wrong: [
        { why: '没有 MUX：每个上升沿都存，LD 不起作用', circuit: circuit(dff, regWires('none').concat([1, 2, 3, 4].map((i) => 'IN:CLK.P-X' + i + '.CLK'))) },
        { why: '用与门挡时钟：CLK=1 时 LD 一变，就多出一个上升沿', circuit: circuit(dff.concat([comp('X5', 'AND', 420, 440)]), regWires('none').concat(['IN:CLK.P-X5.A', 'IN:LD.P-X5.B'], [1, 2, 3, 4].map((i) => 'X5.Y-X' + i + '.CLK'))) },
        { why: 'MUX 的两个输入接反了：LD=0 时反而存', circuit: circuit(dff.concat(mux), ref.map((s) => s.replace(/(X\d)\.Q-(X\d)\.A/, '$1.Q-$2.B').replace(/(IN:D\d\.P)-(X\d)\.B/, '$1-$2.A'))) },
        { why: '第 1 位忘了接回 Q：保持的那一拍它变成 0', circuit: circuit(dff.concat(mux), ref.filter((s) => s !== 'X3.Q-X7.A')) },
        { why: '用窄脉冲当时钟（CLK 与 非CLK，再与 LD）：脉冲比 DFF 的延迟还短，存不稳（X）', circuit: circuit(
          dff.concat([comp('X5', 'NOT', 260, 540), comp('X6', 'AND', 420, 520), comp('X7', 'AND', 420, 420)]),
          regWires('none').concat(['IN:CLK.P-X5.A', 'IN:CLK.P-X6.A', 'X5.Y-X6.B', 'X6.Y-X7.A', 'IN:LD.P-X7.B'], [1, 2, 3, 4].map((i) => 'X7.Y-X' + i + '.CLK'))) },
        { why: '用或门挡时钟：LD 从 1 变 0 时多出一个上升沿', circuit: circuit(dff.concat([comp('X5', 'OR', 420, 440), comp('X6', 'NOT', 260, 520)]), regWires('none').concat(['IN:CLK.P-X5.A', 'IN:LD.P-X6.A', 'X6.Y-X5.B'], [1, 2, 3, 4].map((i) => 'X5.Y-X' + i + '.CLK'))) },
      ],
      extras: [{ name: 'gated clock done right: a MUX latch holds LD while CLK=1, AND passes CLK (cheaper, slower)', stars: 2, circuit: circuit(
        dff.concat([comp('X5', 'MUX', 260, 520), comp('X6', 'AND', 420, 520)]),
        regWires('none').concat(['IN:LD.P-X5.A', 'X5.Y-X5.B', 'IN:CLK.P-X5.S', 'IN:CLK.P-X6.A', 'X5.Y-X6.B'], [1, 2, 3, 4].map((i) => 'X6.Y-X' + i + '.CLK'))) }],
      unlocks: 'REG4',
      hints: [
        '四个 DFF 各自存一位数据，时钟 CLK 接到每一个 DFF 上。难点在于 LD=0 时要保持旧数，因为 DFF 每个上升沿都会取一次 D，躲不开。',
        '不要去挡住时钟线：如果用与门把 CLK 和 LD 合起来，在 CLK=1 时 LD 一变就会多出一个假上升沿。应该让 DFF 每一拍都取值，只是把要取的数先挑好。',
        'LD=1 时 DFF 该取新来的开关 D；那 LD=0 时它该取什么，存着的数才算没变？给每一位配一个 MUX 来挑选，8 个零件就能拿三颗星。',
      ],
      fact: '1953 年 8 月，麻省理工学院的“旋风”计算机用上了磁芯存储器：一个小磁环记一位，断了电也不会忘。',
    }));
  }

  /* ------------------------------------------------------------------ seq-5 四位计数器 (counter with load) -> CNT4 */
  {
    const ins = D4.concat(['LD', 'CLK']), outs = Q4;
    const model = {
      init: () => null,
      step: (q, p, c) => (!rise(p, c, 'CLK') ? q : c.LD ? num(D4.map((n) => c[n])) : q == null ? null : (q + 1) & 15),
      out: (q) => outNum(Q4, q),
    };
    const G = { D: D4 };
    // Start at the sentry's 13 and count 14, 15, 0, 1. Then 6 → 7 → 8, 3 → 4 and 10 → 11 exercise carries and loading.
    const script = [{}, { D: 13, LD: 1 }, ...pulse('CLK'), { LD: 0 }, ...pulse('CLK'), ...pulse('CLK'), ...pulse('CLK'), ...pulse('CLK'), { LD: 1, D: 6 }, ...pulse('CLK'),
      { LD: 0 }, ...pulse('CLK'), ...pulse('CLK'), { LD: 1, D: 3 }, ...pulse('CLK'), { LD: 0 }, ...pulse('CLK'), { LD: 1, D: 10 }, ...pulse('CLK'), { LD: 0 }, { CLK: 1 }];
    // REG4 (LD = VDD) X1; incrementer NOT X2, HA X3, HA X4, XOR X5; load MUX X6..X9 (bit 3..0)
    const parts = [comp('X1', 'REG4', 700, 320), comp('X2', 'NOT', 260, 500), comp('X3', 'HA', 260, 380), comp('X4', 'HA', 260, 240), comp('X5', 'XOR', 260, 100),
      comp('X6', 'MUX', 460, 108), comp('X7', 'MUX', 460, 240), comp('X8', 'MUX', 460, 380), comp('X9', 'MUX', 460, 520)];
    const common = ['VDD.P-X1.LD', 'IN:CLK.P-X1.CLK'].concat(Q4.map((q) => 'X1.' + q + '-OUT:' + q + '.P'),
      [0, 1, 2, 3].map((i) => 'X' + (6 + i) + '.Y-X1.D' + (3 - i)), [0, 1, 2, 3].map((i) => 'IN:D' + (3 - i) + '.P-X' + (6 + i) + '.B'), [0, 1, 2, 3].map((i) => 'IN:LD.P-X' + (6 + i) + '.S'));
    const inc = ['X1.Q0-X2.A', 'X1.Q1-X3.A', 'X1.Q0-X3.B', 'X1.Q2-X4.A', 'X3.C-X4.B', 'X1.Q3-X5.A', 'X4.C-X5.B',
      'X5.Y-X6.A', 'X4.S-X7.A', 'X3.S-X8.A', 'X2.Y-X9.A'];
    const ref = common.concat(inc);
    MAIN.push(level({
      id: 'seq-5', num: 5, title: '四位计数器',
      goal: 'CLK 从 0 变 1 时：LD=1 就装入 D，LD=0 就把当前值加 1（15 再加 1 回到 0）。刚上电时 Q 是未知的，得先装入一个数。',
      inputs: ins, outputs: outs, clocks: ['CLK'], rails: true,
      groups: [{ name: 'D', bits: D4 }, { name: 'Q', bits: Q4 }],
      palette: ['REG4', 'ADD4', 'HA', 'XOR', 'NOT', 'AND', 'OR', 'MUX'],
      layout: Object.assign(ioLayout(ins, [130, 170, 210, 250, 370, 480], outs, [170, 270, 370, 470]), { VDD: { x: 700, y: 60 }, GND: { x: 880, y: 560 } }),
      tests: steps(ins, outs, script, model, G),
      solution: circuit(parts, ref),
      wrong: [
        { why: '最高位没接进位：7 加 1 得不到 8', circuit: circuit(parts, ref.filter((s) => s !== 'X4.C-X5.B')) },
        { why: 'MUX 的两个输入接反了：LD=0 时装入，LD=1 时加 1', circuit: circuit(parts, ref.map((s) => s.replace(/^(X\d\.[A-Z]+\d?)-(X[6-9])\.A$/, '$1-$2.B').replace(/^(IN:D\d\.P)-(X[6-9])\.B$/, '$1-$2.A'))) },
        { why: 'REG4 的 LD 接了开关 LD：不装入的时候也不计数', circuit: circuit(parts, ref.map((s) => (s === 'VDD.P-X1.LD' ? 'IN:LD.P-X1.LD' : s))) },
        { why: 'ADD4 的 CIN 空着：加的是 0，数不动', circuit: circuit([parts[0], comp('X2', 'ADD4', 260, 320)].concat(parts.slice(5)),
          common.concat(Q4.map((q) => 'X1.' + q + '-X2.A' + q.slice(1)), [0, 1, 2, 3].map((i) => 'X2.S' + (3 - i) + '-X' + (6 + i) + '.A'))) },
        { why: '装入时 D3 和 D0 接反了：装 6 看不出来，装 3 就错了', circuit: circuit(parts,
          ref.map((s) => (s === 'IN:D3.P-X6.B' ? 'IN:D0.P-X6.B' : s === 'IN:D0.P-X9.B' ? 'IN:D3.P-X9.B' : s))) },
      ],
      extras: [{ name: 'ADD4 as the incrementer (B = 0, CIN = VDD)', stars: 1, circuit: circuit([parts[0], comp('X2', 'ADD4', 260, 320)].concat(parts.slice(5)),
        common.concat(Q4.map((q) => 'X1.' + q + '-X2.A' + q.slice(1)), ['VDD.P-X2.CIN'], [0, 1, 2, 3].map((i) => 'X2.S' + (3 - i) + '-X' + (6 + i) + '.A'))) },
      { name: 'a third HA where the XOR is (cost 77, one over par): hint 3 names the XOR', stars: 2, circuit: circuit(parts.map((p) => (p.id === 'X5' ? comp('X5', 'HA', 260, 100) : p)),
        ref.map((s) => (s === 'X5.Y-X6.A' ? 'X5.S-X6.A' : s))) }],
      unlocks: 'CNT4',
      hints: [
        '计数其实就是每一拍把“当前的数加 1”存回寄存器：从 REG4 的 Q 算出 Q + 1，再接回它的 D。REG4 每一拍都要收新数，所以它的 LD 直接接 VDD。',
        '在「装入 D」和“加 1”之间二选一，可以给每一位放一个 MUX：LD=0 选 Q + 1，LD=1 选开关 D。用 ADD4 来算 Q + 1 也能过关，只是只有一颗星。',
        '其实加 1 用不着 ADD4：Q0 取反，Q1 和 Q2 各用一个 HA 加上低位的进位，最高位 Q3 只要一个 XOR。NOT 没有进位引脚，Q0 是几的时候才会进位？9 个零件就能拿三颗星。',
      ],
      fact: '74 系列里有现成的四位计数器芯片，比如 74161：既能一拍一拍往上数，也能一下子装入一个数。计算机里的“程序计数器”就是这样一个计数器。',
    }));
  }

  /* ------------------------------------------------------------------ seq-6 两格存储器 (2 x 4 RAM) -> RAM2 */
  {
    const DI = ['DI3', 'DI2', 'DI1', 'DI0'], DO = ['DO3', 'DO2', 'DO1', 'DO0'];
    const ins = ['A'].concat(DI, ['WE', 'CLK']), outs = DO;
    const model = {
      init: () => [null, null],
      step: (w, p, c) => { const t = w.slice(); if (rise(p, c, 'CLK') && c.WE) t[c.A] = num(DI.map((n) => c[n])); return t; },
      out: (w, c) => outNum(DO, w[c.A]),
    };
    const G = { DI: DI };
    // Day shift 2, night shift 4. Neither WE nor A changing while CLK is high may cause a write.
    // The later writes distinguish each bit of each word, including cross-wires between the two banks.
    const script = [{}, { DI: 2, WE: 1 }, ...pulse('CLK'), { A: 1, DI: 4 }, ...pulse('CLK'), { A: 0, WE: 0 }, { DI: 9 }, { CLK: 1 }, { WE: 1 }, { CLK: 0 },
      { CLK: 1 }, { A: 1 }, { CLK: 0 }, { DI: 10 }, ...pulse('CLK'), { A: 0, DI: 7 }, ...pulse('CLK'), { A: 1, DI: 3 }, ...pulse('CLK'), { DI: 8 }, ...pulse('CLK'),
      { WE: 0, DI: 1 }, ...pulse('CLK'), { A: 0 }];
    // word 0 X1, word 1 X2; LD logic NOT X3, AND X4 (word 0), AND X5 (word 1); read MUX X6..X9 (bit 3..0)
    const parts = [comp('X1', 'REG4', 460, 180), comp('X2', 'REG4', 460, 460), comp('X3', 'NOT', 240, 160), comp('X4', 'AND', 240, 280), comp('X5', 'AND', 240, 440),
      comp('X6', 'MUX', 720, 108), comp('X7', 'MUX', 720, 240), comp('X8', 'MUX', 720, 380), comp('X9', 'MUX', 720, 520)];
    const store = [];
    for (const r of ['X1', 'X2']) for (let b = 3; b >= 0; b--) store.push('IN:DI' + b + '.P-' + r + '.D' + b);
    const read = [];
    for (let i = 0; i < 4; i++) { const b = 3 - i, m = 'X' + (6 + i); read.push('X1.Q' + b + '-' + m + '.A', 'X2.Q' + b + '-' + m + '.B', 'IN:A.P-' + m + '.S', m + '.Y-OUT:DO' + b + '.P'); }
    const dec = ['IN:A.P-X3.A', 'X3.Y-X4.A', 'IN:WE.P-X4.B', 'IN:A.P-X5.A', 'IN:WE.P-X5.B', 'X4.Y-X1.LD', 'X5.Y-X2.LD'];
    const clk = ['IN:CLK.P-X1.CLK', 'IN:CLK.P-X2.CLK'];
    const ref = store.concat(read, dec, clk);
    MAIN.push(level({
      id: 'seq-6', num: 6, title: '两格存储器',
      goal: 'DO 输出第 A 格里存的数。CLK 从 0 变 1 时：WE=1 就把 DI 写进第 A 格，另一格不变；WE=0 时两格都不变。',
      inputs: ins, outputs: outs, clocks: ['CLK'],
      groups: [{ name: 'DI', bits: DI }, { name: 'DO', bits: DO }],
      palette: ['REG4', 'MUX', 'AND', 'OR', 'NOT', 'NOR'],
      layout: ioLayout(ins, [100, 200, 240, 280, 320, 420, 510], outs, [100, 240, 380, 520], 0, 80),
      tests: steps(ins, outs, script, model, G),
      solution: circuit(parts, ref),
      wrong: [
        { why: '两格的 LD 都接 WE：一写就两格一起写', circuit: circuit(parts.slice(0, 2).concat(parts.slice(5)), store.concat(read, clk, ['IN:WE.P-X1.LD', 'IN:WE.P-X2.LD'])) },
        { why: '读的 MUX 接反了：A=0 读出第 1 格', circuit: circuit(parts, ref.map((s) => s.replace(/^X1\.(Q\d)-(X\d)\.A$/, 'X1.$1-$2.B').replace(/^X2\.(Q\d)-(X\d)\.B$/, 'X2.$1-$2.A'))) },
        { why: '写的地址接反了：A=0 写进了第 1 格', circuit: circuit(parts, ref.map((s) => (s === 'X4.Y-X1.LD' ? 'X4.Y-X2.LD' : s === 'X5.Y-X2.LD' ? 'X5.Y-X1.LD' : s))) },
        { why: 'DO 只接了第 0 格', circuit: circuit(parts.slice(0, 5), store.concat(dec, clk, [3, 2, 1, 0].map((b) => 'X1.Q' + b + '-OUT:DO' + b + '.P'))) },
        { why: '第 0 格的 LD 只看 A：WE=0 也写', circuit: circuit(parts.filter((p) => p.id !== 'X4'), ref.filter((s) => !/X4\./.test(s)).concat(['X3.Y-X1.LD'])) },
        { why: '用 A 去挡时钟：CLK=1 时 A 一变，就多写了一次', circuit: circuit(parts, store.concat(read, ['IN:WE.P-X1.LD', 'IN:WE.P-X2.LD',
          'IN:A.P-X3.A', 'X3.Y-X4.A', 'IN:CLK.P-X4.B', 'IN:A.P-X5.A', 'IN:CLK.P-X5.B', 'X4.Y-X1.CLK', 'X5.Y-X2.CLK'])) },
      ],
      unlocks: 'RAM2',
      hints: [
        '每一格就是一个 REG4，两格一共放两个，把 DI 同时接到两个的 D 上。读出的时候按 A 挑出一格送到 DO，每一位各用一个 MUX 就行。',
        '写入时只能改写第 A 格，所以两个 REG4 的 LD 不能直接都接 WE。不过时钟 CLK 两个都要接上，不要去挡住时钟线。',
        '第 1 格的 LD 应该在 WE=1 且 A=1 的时候才是 1。那么第 0 格的 LD 又该在什么时候为 1 呢？9 个零件就能拿三颗星。',
      ],
      fact: '1969 年，刚成立的英特尔推出第一款产品 3101：一颗只存 64 位的静态存储器。1970 年的 1103 是动态存储器，一颗存 1024 位，很快取代了磁芯。',
    }));
  }

  /* ------------------------------------------------------------------ seq-7 累加器 (boss: REG4 + ALU4) -> ACC */
  {
    const ins = ['F1', 'F0'].concat(B4, ['LD', 'EN', 'CLK']), outs = Q4.concat(['Z']);
    const alu = (f, a, b) => [a & b, a | b, (a + b) & 15, (a - b + 16) & 15][f];
    const model = {
      init: () => null,
      step: (q, p, c) => {
        if (!rise(p, c, 'CLK')) return q;
        const b = num(B4.map((n) => c[n]));
        if (c.LD) return b;
        if (c.EN) return q == null ? null : alu(c.F1 * 2 + c.F0, q, b);
        return q;
      },
      out: (q) => Object.assign(outNum(Q4, q), { Z: q == null ? null : q === 0 ? 1 : 0 }),
    };
    const G = { F: ['F1', 'F0'], B: B4 };
    // 7 − 2, pause, − 4 leaves 1. Subtract the last one to light Z. Then test load priority, borrow,
    // overflow and both logic operations. The one-hot results 1, 4, 2 and 8 exercise each bit of the zero detector.
    const script = [{ LD: 1, B: 7 }, ...pulse('CLK'), { LD: 0, EN: 1, F: 3, B: 2 }, ...pulse('CLK'), { EN: 0 }, ...pulse('CLK'), { EN: 1, B: 4 }, ...pulse('CLK'), { B: 1 }, ...pulse('CLK'),
      { LD: 1, B: 4 }, ...pulse('CLK'), { LD: 0, B: 6 }, ...pulse('CLK'), { F: 2, B: 4 }, ...pulse('CLK'), { LD: 1, EN: 0, B: 10 }, ...pulse('CLK'),
      { LD: 0, EN: 1, F: 0, B: 13 }, ...pulse('CLK'), { F: 1, B: 7 }, { CLK: 1 }];
    // ALU4 X1, REG4 X2, load MUX X3..X6 (bit 3..0), OR X7 (REG4.LD), zero detector OR X8, OR X9, NOR X10
    const parts = [comp('X1', 'ALU4', 260, 320), comp('X2', 'REG4', 640, 220), comp('X3', 'MUX', 460, 108), comp('X4', 'MUX', 460, 240), comp('X5', 'MUX', 460, 380), comp('X6', 'MUX', 460, 520),
      comp('X7', 'OR', 640, 400), comp('X8', 'OR', 780, 400), comp('X9', 'OR', 780, 500), comp('X10', 'NOR', 640, 520)];
    const w = ['IN:F1.P-X1.F1', 'IN:F0.P-X1.F0'];
    for (let i = 0; i < 4; i++) {
      const b = 3 - i, m = 'X' + (3 + i);
      w.push('X2.Q' + b + '-X1.A' + b, 'IN:B' + b + '.P-X1.B' + b, 'X1.Y' + b + '-' + m + '.A', 'IN:B' + b + '.P-' + m + '.B', 'IN:LD.P-' + m + '.S', m + '.Y-X2.D' + b, 'X2.Q' + b + '-OUT:Q' + b + '.P');
    }
    const ldOr = ['IN:LD.P-X7.A', 'IN:EN.P-X7.B', 'X7.Y-X2.LD'];
    const zero = ['X2.Q3-X8.A', 'X2.Q2-X8.B', 'X2.Q1-X9.A', 'X2.Q0-X9.B', 'X8.Y-X10.A', 'X9.Y-X10.B', 'X10.Y-OUT:Z.P'];
    const ref = w.concat(['IN:CLK.P-X2.CLK'], ldOr, zero);
    MAIN.push(level({
      id: 'seq-7', num: 7, title: '累加器',
      goal: 'CLK 从 0 变 1 时：LD=1 装入 B；否则 EN=1 按 F 算 ACC 和 B 并存回 ACC；都为 0 保持不变。ACC 为 0 时 Z 亮。',
      inputs: ins, outputs: outs, clocks: ['CLK'],
      groups: [{ name: 'F', bits: ['F1', 'F0'], labels: { 0: '与', 1: '或', 2: '加', 3: '减' } }, { name: 'B', bits: B4 }, { name: 'ACC', bits: Q4 }],
      palette: ['ALU4', 'REG4', 'MUX', 'OR', 'NOR', 'NOT'],
      layout: ioLayout(ins, [110, 150, 230, 270, 310, 350, 410, 460, 510], outs, [130, 210, 290, 370, 500]),
      tests: steps(ins, outs, script, model, G),
      solution: circuit(parts, ref),
      wrong: [
        { why: 'REG4 的 LD 只接了 EN：EN=0 时装不进 B', circuit: circuit(parts.filter((p) => p.id !== 'X7'), w.concat(['IN:CLK.P-X2.CLK', 'IN:EN.P-X2.LD'], zero)) },
        { why: 'Z 接了 ALU4 的 Z：那是下一拍的数是不是 0', circuit: circuit(parts.slice(0, 7), w.concat(['IN:CLK.P-X2.CLK'], ldOr, ['X1.Z-OUT:Z.P'])) },
        { why: 'MUX 的两个输入接反了：装入时存的是 Y', circuit: circuit(parts, ref.map((s) => s.replace(/^(X1\.Y\d)-(X\d)\.A$/, '$1-$2.B').replace(/^(IN:B\d\.P)-(X[3-6])\.B$/, '$1-$2.A'))) },
        { why: 'ALU4 的 A 接了开关 B：算的是 B 和 B', circuit: circuit(parts, ref.map((s) => s.replace(/^X2\.Q(\d)-X1\.A\d$/, 'IN:B$1.P-X1.A$1'))) },
        { why: 'MUX 按 EN 挑：LD 和 EN 都是 1 时没有装入，又算了一次', circuit: circuit(parts,
          ref.map((s) => s.replace(/^(X1\.Y\d)-(X\d)\.A$/, '$1-$2.B').replace(/^(IN:B\d\.P)-(X[3-6])\.B$/, '$1-$2.A').replace(/^IN:LD\.P-(X[3-6]\.S)$/, 'IN:EN.P-$1'))) },
        { why: 'Z 少看了一位：ACC 是 1 时也亮', circuit: circuit(parts, ref.filter((s) => s !== 'X2.Q0-X9.B')) },
      ],
      unlocks: 'ACC',
      hints: [
        '让 ALU4 负责算，让 REG4 负责记：把 REG4 的输出 Q 接回 ALU4 的 A 输入，再把 ALU4 的结果 Y 存回 REG4 的 D。B 和 F 直接接开关就行。',
        '装入的时候 REG4 要收的是 B 而不是 Y，所以每一位放一个 MUX 按 LD 来挑。灯 Z 看的是存着的数：照「四位运算器」那一关的办法，先用或门合起来再取反。',
        '如果 REG4 的 LD 只接开关 EN，装入的时候它就不会收数；如果只接开关 LD，做运算的时候又不会收。它到底在哪几种情况下都得收数？10 个零件就能拿三颗星。',
      ],
      fact: '1946 年公开的 ENIAC 有 20 个“累加器”，每个能存一个十位的十进制数，一边存一边加。',
    }));
  }

  return { MAIN };
};
