/* SPICE — tools/design-v19/ghdl.js: the texts of tier 9 before a real VHDL compiler (GHDL, --std=93 --mb-comments), used by check.js when
 * GHDL is set. The answers must agree: every reference and every second answer in all tests, every board of vhdl-3 to the beat. */
'use strict';
module.exports = function ({ E, P, byId, ok, say, GHDL, fs, os, cp, path }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'vhdl-'));
  let k = 0;
  /** Analyses the files, elaborates and runs `top` → { ok, out } */
  function run(files, top, stop) {
    const dir = path.join(root, 'w' + (k++)); fs.mkdirSync(dir);
    files.forEach((f, i) => fs.writeFileSync(path.join(dir, i + '.vhd'), f));
    const go = (...a) => cp.spawnSync(GHDL, a, { cwd: dir, encoding: 'utf8', maxBuffer: 1 << 28 });
    let out = '';
    for (let i = 0; i < files.length; i++) { const r = go('-a', '--std=93', '--mb-comments', i + '.vhd'); out += r.stdout + r.stderr; if (r.status) return { ok: false, out }; }
    if (!top) return { ok: true, out };
    const r = go('--elab-run', '--std=93', '--mb-comments', top, ...(stop ? ['--stop-time=' + stop] : []));
    out += r.stdout + r.stderr;
    return { ok: r.status === 0, out };
  }
  const HEAD = 'library ieee;\nuse ieee.std_logic_1164.all;\nuse ieee.numeric_std.all;\n';
  const lines = (out, tag) => out.split('\n').map((l) => l.split(tag + ' ')[1]).filter((x) => x != null).map((x) => x.trim());

  // vhdl-1: all 512 cases on each board
  const s1 = byId['vhdl-1'];
  { const t = E.text(s1, s1.solution);
    const bench = HEAD + 'entity TB is end TB;\narchitecture T of TB is\n  signal R, G1, G2, G3 : std_logic := \'0\'; signal C, K : std_logic_vector(3 downto 0) := "0000";\nbegin\n'
      + '  A : entity work.SHOP port map (RST => R, CODE => C, KEY => K, GO => G1);\n  B : entity work.CLUB port map (CLR => R, RX => C, ID => K, OK => G2);\n  D : entity work.STORE port map (P2 => R, P4 => C, P3 => K, P1 => G3);\n'
      + '  process begin\n    for I in 0 to 511 loop\n      if I >= 256 then R <= \'1\'; else R <= \'0\'; end if;\n      C <= std_logic_vector(to_unsigned((I / 16) mod 16, 4)); K <= std_logic_vector(to_unsigned(I mod 16, 4)); wait for 1 ns;\n'
      + '      report "GOT " & std_logic\'image(G1) & std_logic\'image(G2) & std_logic\'image(G3);\n    end loop;\n    wait;\n  end process;\nend T;\n';
    const r = run([t, bench], 'TB'), got = lines(r.out, 'GOT');
    ok(r.ok && got.length === 512 && got.every((g, i) => { const w = P.lampOf({ rst: i >> 8, code: (i >> 4) & 15, key: i & 15 }); return g === `'${w}''${w}''${w}'`; }), 'GHDL vhdl-1: ' + r.out.slice(0, 300)); }
  // … and what the game refuses before a run, the compiler refuses. Three things are legal VHDL and only useless: an empty inside, a signal
  // nobody writes (it reads U), two writers of one std_logic (it reads X where they differ)
  s1.wrong.filter((w) => !/第 \d 行/.test(w.says)).forEach((w) => { const legal = /一句都没有|未知|撞车/.test(w.says), r = run([E.text(s1, w.work)], 'STORE'); ok(r.ok === legal, 'GHDL and vhdl-1 “' + w.why + '”: ' + r.out.slice(0, 200)); });

  // vhdl-2: the four ways of the patrol, and a long one
  const s2 = byId['vhdl-2'], near = s2.tests.map((t) => t.near).concat('000111000100110001111100000000111010101');
  [['reference', s2.solution]].concat(s2.second.map((w) => [w.why, w.work]), s2.wrong.slice(0, 7).map((w) => [w.why, w.work])).forEach(([why, work]) => near.forEach((x) => {
    const bench = HEAD + 'entity TB is end TB;\narchitecture T of TB is\n  signal CLK, NEAR : std_logic := \'0\'; signal POWER : integer range 0 to 6; constant X : string := "' + x + '";\nbegin\n  D : entity work.LAMP port map (CLK => CLK, NEAR => NEAR, POWER => POWER);\n'
      + '  process begin\n    for I in X\'range loop\n      if X(I) = \'1\' then NEAR <= \'1\'; else NEAR <= \'0\'; end if;\n      CLK <= \'0\'; wait for 5 ns; report "GOT " & integer\'image(POWER); CLK <= \'1\'; wait for 5 ns;\n    end loop;\n    wait;\n  end process;\nend T;\n';
    const r = run([E.text(s2, work), bench], 'TB');
    ok(r.ok && lines(r.out, 'GOT').join() === P.track(work, x).got.join(), 'GHDL vhdl-2 ' + why + ' ' + x + ': ' + lines(r.out, 'GOT').join() + ' ' + r.out.slice(0, 200));
  }));

  // vhdl-3: every bench against all six boards: the first beat in which a rule breaks
  const s3 = byId['vhdl-3'], cut = fs.readFileSync(path.join(__dirname, 'keepers.vhd'), 'utf8').split(/--@ \d.*\n/);
  [['reference', s3.solution]].concat(s3.second.map((w) => [w.why, w.work]), s3.wrong.filter((w) => w.work.laws.length && w.work.acts.length).map((w) => [w.why, w.work])).forEach(([why, work]) => {
    const st = P.stimuli(s3, work.acts);
    P.BOARDS.forEach((b, i) => {
      const r = run([cut[0] + cut[i + 1], E.text(s3, work)], 'BENCH'), m = /beat (\d+): rule (\d)/.exec(r.out), f = P.inspect(b, st, work.laws);
      ok(f ? m && +m[1] === f.beat && +m[2] === f.law + 1 : !m && r.ok, `GHDL vhdl-3 ${why}, board ${b.n}: ${m && m[0]} / ${f && f.beat} ${r.out.slice(0, 200)}`);
    });
  });

  // vhdl-4: an ordinary day (a compiler has no hand that changes a register from outside, so the changed page is the game's alone)
  const s4 = byId['vhdl-4'];
  [['reference', s4.solution]].concat(s4.second.map((w) => [w.why, w.work])).forEach(([why, work]) => {
    const day = P.script(s4.tests[0].day), row = (f) => '"' + day.map(f).join('') + '"';
    const bench = HEAD + 'entity TB is end TB;\narchitecture T of TB is\n  signal CLK, ALM, WHO, K1, K2, R1, R2 : std_logic := \'0\'; signal EV : std_logic_vector(3 downto 0) := "0000";\n'
      + ['A', 'W', 'P', 'Q'].map((n, i) => `  constant ${n} : std_logic_vector(1 to ${day.length}) := ${row((e) => (e[['alm', 'who', 'k1', 'k2'][i]] ? 1 : 0))};\n`).join('')
      + 'begin\n  D : entity work.LEDGER port map (CLK => CLK, ALM => ALM, WHO => WHO, K1 => K1, K2 => K2, EV => EV, RED1 => R1, RED2 => R2);\n  process begin\n'
      + day.map((e, i) => `    ALM <= A(${i + 1}); WHO <= W(${i + 1}); K1 <= P(${i + 1}); K2 <= Q(${i + 1}); EV <= "${e.ev.toString(2).padStart(4, '0')}"; CLK <= '0'; wait for 5 ns; report "GOT " & std_logic'image(R1) & std_logic'image(R2); CLK <= '1'; wait for 5 ns;\n`).join('')
      + '    wait;\n  end process;\nend T;\n';
    const r = run([E.text(s4, work), bench], 'TB');
    ok(r.ok && lines(r.out, 'GOT').length === day.length && lines(r.out, 'GOT').every((g) => g === "'0''0'"), 'GHDL vhdl-4 ' + why + ': ' + r.out.slice(0, 300));
  });
  s4.wrong.filter((w) => /撞车/.test(w.says)).forEach((w) => ok(run([E.text(s4, w.work)], null).ok, 'GHDL reads vhdl-4 “' + w.why + '”'));   // two drivers of a resolved signal: legal, X at run time
  fs.rmSync(root, { recursive: true, force: true });
  say(`GHDL agrees (${k} runs)`);
};
