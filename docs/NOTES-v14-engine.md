# v1.4 engine notes (E4, E5, E6, E8)

Branch `v14-engine`, on top of c332a24 (E1). Design: `docs/DESIGN-v14-alu.md` §3. Files touched: `src/logic.js`,
`src/i18n/zh-CN.js` (3 new strings), `text/i18n/` (regenerated), `docs/CONTRACT.md` (§3, §4, §5),
new `tests/engine-v14.test.js`. `src/editor.js`, `src/ui.js` and `tests/logic.test.js` are not changed.

## E4: `runLevel` analyses once

- New internal `prepare(level, pc)` → `{ an, gate }`: the net analysis and, on gate levels, `prepGate(an)` (gate list
  with net indexes, wrong-mode and open-input warnings, wire directions). `simulateOn(level, prepared, inputs)` runs
  one row on it. `runLevel` and `parOf` prepare once and pass it to `runRow` and `computeMetrics`.
- `SPICE.simulate` = `simulateOn(prepare(…))`: one fresh analysis per call, nothing is kept between calls (the
  editor's live simulation is unchanged). Neither simulator writes to the analysis.
- Each row still has its own `sim` object (own `warnings`, `current`, `nets` arrays). The `{from, to}` objects inside
  `current` are shared between the rows of one `runLevel` call; nothing in the code writes to them.
- Results: `tests/engine-v14.test.js` compares `runLevel` with the per-row path (`_logic.runRow` without `prepared`,
  which is the old code path) with `deepEqual` on every row, for all 46 shipped levels and the 19 levels of
  `tools/design-v14/levels-v14.js`: reference, empty board, every wrong circuit, extra builds. One-off check, not
  in the repository: the same dump against `src/logic.js` of c332a24 is byte-identical once the E6 warnings, the E8
  header comments and the E5 net names (`0` → `NC<k>` on gate levels with rails) are left out.
- Time, Node, this machine: alu-7 reference (1024 rows) 132 ms → 30 ms; alu-1 (512 rows) 53 → 11 ms. More than the
  design's "half", because the gate list and `wireFlow` were also rebuilt per row.
- Perf test: best of five runs < 100 ms and < 0.6 × the per-row path (best of five each, so load from other work
  can only fail it if all five runs are slow).

## E5: gate-mode rails

- `analyse`: on a gate level with `rails: true` an undriven input-only net is named `NC<k>` (own counter, IO names
  are skipped) instead of `0`. A net with the GND pin is `0`, with VDD `vdd` (unchanged, rule 1).
- `toNetlist`: header comment `* vdd = 常量 1，0 = 常量 0` (`netlist.gateRails`) after the 门级网表 line.
- `parseNetlist`: on such a level `0` / `gnd` is the GND pin: pins written on it are wired to GND, `V1 N1 0` is a
  wire to GND (no warning), an output on `0` or `vdd` is the usual two-driver error. Gate levels without rails keep
  `0` = unconnected and both warnings.
- Round trip: the references of alu-2, alu-2s1, alu-6s2, alu-7s1 come back with the same wires (same ids), no
  errors or warnings, the same body text, 3 stars. No v1.4 reference uses GND (open inputs read 0), so GND has its
  own tests (wire to GND, `gnd` spelling, V line, output on 0).
- A player who writes `0` for an unused input on a rails level now gets a wire to GND. The circuit computes the
  same and the open-input warning goes away; the header comment says what `0` is.
- Rails and tall chips, checked in the browser (1440×900 and 390×844, alu-7s1 and alu-2 data put on a shipped gate
  level): VDD bar, GND symbol and their wires draw as on 晶体管 levels; ALU4 (400 tall) and ADD4 are placed and
  drawn whole. **No editor change was needed.**
  - `autoPlace`: the 60-unit band between the rails is empty for a 360–400-unit chip (band = 64+60 … 536−60, i.e.
    412 units), so the documented fallback applies: rule 1 keeps the footprint 60 units from the rails. On the v1.4
    layouts (GND moved to x = 800) ALU4 lands at (320, 340), ADD4 at (320, 320). Tests: on every rails level of
    `levels-v14.js`, every tier-4 chip on an empty board and beside the reference stays on the board and 20+ units
    from everything.
  - Editor `_settle`: an ALU4 dropped under VDD at (500, 220) moves to (500, 280); dropped on GND at (800, 380) it
    moves to (780, 320).

## E6: open inputs

- One warning per part. A part with exactly one open input keeps the v1.3 sentence that names the pin
  (`X1 的输入 B 没有连接，按 0 处理` / `…没有接到信号源…`); two or more: `X1 有 5 个输入没接，按 0 处理`
  (`sim.warn.inputsOpen`; counts both kinds). Reason for keeping the single form: it names the pin, and the
  earlier tiers' tutorials, tests and screenshots use it.
- Not silenced: alu-7s1's reference shows `X1 有 4 个输入没接，按 0 处理` on every row (status line, checked in the
  browser).

## E8: chip pin order in the header

- `netlist.chip` = `{type}: {ins} → {outs}`, one line per type, order of first use, after the rails comment and
  before `.SUBCKT`. Locked parts count too.
- Rule: gate-mode parts with **more than three inputs** (`CHIP_NOTE_INPUTS = 3`): ADD4, SUB4, CMP4, MUL2, ALU1, ALU4.
  Gates, MUX, MAJ, HA, FA get none, so every header of tiers 1–3 is unchanged (tested). A new part with four or more
  inputs gets its line with no further work.
- The optional `.SUBCKT` library view is not done.

## Left for others / open

- The title line still reads `alu 02` until E9 adds the tier name.
- `tools/design-v14/check.js` prints the new warnings and times; it still passes.
- The 状态栏 shows only the first warning (v1.3 behaviour): with two parts that have open inputs the second is in
  the tooltip only.

## Tests

- `node --test tests/`: 494 tests, 494 pass (463 before; +31 in `tests/engine-v14.test.js`).
- `node tools/check-text.js`: 0 errors, 0 warnings. `node tools/i18n.js export`: in sync (3 new keys).
- `node tools/design-v14/check.js`: all checks passed.
- Browser (after `node build.js`, one suite at a time): `tests/e2e.js` 849 passed, 0 failed;
  `tests/e2e-board.js` 248 passed, 0 failed; `tests/e2e-overlays.js` 184 passed, 0 failed.
  `e2e-board.js` B-6 had one check on the old wording (an HA with both inputs open used to show
  「X1 的输入 A 没有连接…」 first); it now expects `X1 有 2 个输入没接，按 0 处理`. The first run of the suite failed on
  exactly that check (247 / 1).
