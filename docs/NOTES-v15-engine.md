# v1.5 engine notes (E1–E4)

Branch `v15-engine` (from v15-design c00cb4e). Items of docs/DESIGN-v15-seq.md §3.10: E1 sequential engine and
`runLevel` for sequence levels, E2 the seven parts with memory and the clock mark, E3 seqDelay, E4 netlist header.
The interface for the board (E5) and the step table (E6) is **CONTRACT §4b and §5 'Sequence levels'**; §1 has the
parts, §3 the header rule.

## What is there

- `src/logic.js`
  - `LIB`: SR, DLATCH (level), DFF, REG4, CNT4, RAM2, ACC (clocked) with the fields of `tools/design-v15/parts.js`
    (`level` / `clocked`, `clock`, `state`, `next`, `out`, `comb`, `eval` = all 0 for the combinational engine).
  - Section 4b: the event engine (`seqCompile`, `seqRun`, `seqPowerOn`, `seqStep`, …), published as `SPICE.seq` =
    `{ compile, powerOn, step, outputs, keep, partStates, view, replay }`.
  - `runLevel` branches to `runSequence` on `level.sequence === true`; `computeMetrics` uses `seqDelay` there;
    `parOf` does not run rows for a sequence level (par is metrics only); `simulate` on a sequence level = the
    view just after power-on. These four `level.sequence` tests are the only places the old path can leave.
  - `toNetlist`: `* DFF: D CLK → Q（CLK 上升沿存）` for every clocked part, `* CLK：时钟（按钮）` per `level.clocks`.
- `src/editor.js`: clock triangle on chips (`libClock`, `CLOCK_MARK`), the clock pin's name behind it;
  `_chipLabelAt` got a fallback search (below).
- `src/i18n/zh-CN.js`: `netlist.chipClocked`, `netlist.clock`, `run.step`, `run.stepPin`, `run.step.x/z/none`,
  `sim.warn.seqOsc/seqNarrow/seqUnstable/seqUncertain`; translator notes in `tools/i18n-context.js`; export
  regenerated.
- Tests: `tests/engine-v15.test.js` (77 tests), `tests/e2e-v15-chips.js` (126 checks) with
  `tests/fixtures/v15-seq.js` (the design levels in a copy of the built page; a level the game already has is left
  alone, so it keeps working when seq-1 … seq-7 arrive in `src/levels/`).

## Same results as the reference

`tests/engine-v15.test.js` runs every level of `tools/design-v15/levels-v15.js` through the real `SPICE.runLevel`:
reference passes, three stars, metrics = the design's par (2/8/6, 4/9/6, 3/9/9, 8/48/9, 9/76/18, 9/111/9,
10/178/31), no warnings; every wrong circuit fails; extras earn the promised stars (3, 2, 1). For every one of those
circuits the net values, part states and clock memories of every step are compared with
`tools/design-v15/engine.js` (`REF.runSeq`) — identical — and the run is repeated in three other part orders.
The engine section of `check.js` and its parts section (part alone; NAND build at LIB cost and delay; alternative
builds) are ported. `node tools/design-v15/check.js` still passes.

## Decisions, and where I left the design text

1. **`tools/design-v15/parts.js` `install`** threw when LIB already had a part. It now accepts the shipped entry
   when pins, kind, cost, delay, state, clock, comb, name and desc are the design's, and marks it `_v15` (check.js
   asks for the mark). So the design tools now run the shipped `next` / `out`; a test compares those with the
   design's on every 0/1 input.
2. **Keeping state over an edit (§3.6).** The design keeps part states by id. Tried first as written: with all nets
   X after the edit, a latch part reads X on S and R for a moment and loses its bit. So `powerOn(M, inputs, keep)`
   with `keep = SPICE.seq.keep(M0, st0)` also keeps **net values by driving pin**: the edited circuit goes on from
   the old values like a step, an edit that changes nothing changes nothing, and seq-1's two-NOR latch (no part with
   memory) keeps its bit too. The design's stricter reading is still there: `keep = { parts }` alone (nets from X,
   parts hold still until the gates settle; a plain gate loop loses its bit). The board agent should use the full
   `keep`; 「重新上电」 is `powerOn(M, inputs)`.
3. **Warnings are quieter than the reference's.** The reference reports "clock pulse too short" / "uncertain
   clock edge" whenever they happen. Here a part reports only when it *ends the step with an unknown bit*, once per
   part, and not during a power-on from X (the OR-gated clock of seq-4's wrong circuit raised four "时钟不确定" at
   power-on, where nothing was stored yet). Added: the hold-rule warning for level parts
   (「{id} 的输入没稳住就又变了，结果未知。」), which the reference does not raise (seq-3's pulse-latch wrong circuit
   now says why). The oscillation warning lists net names (N3、Q), at most six.
4. **Step message**: `第 {k} 步：…` with k = `row.step`, 0-based (power-on is 第 0 步, as the design counts). X prints
   as `?（未知）`, Z as `悬空`. Several wrong lamps are joined by 「；」 after one 「第 k 步：」.
5. **`row.sim` is a getter** (built on first read, then kept): a full SimResult per row would cost more than the
   run. `Object.assign`, spread and JSON read it like a value.
6. **Oscillation is not `ok: false`.** In the old engine an oscillating row fails outright. Here the step is judged
   by its lamps (the NAND ring recovers when D = 0, as the design asserts), so `sim.ok` stays true, `status` 'ok',
   with `sim.oscillated` and the warning. Only a two-driver net gives `ok: false` ('conflict'); those nets read X.
7. **`eval` of the new parts = all 0** (as the design), not X: on a level that is not a sequence level a DFF is a
   dead part. No shipped level offers one.
8. **Speed**: ternary answers are cached per part type (key = inputs as a base-3 number), events live in time
   buckets. Warm, in Node: a whole reference run 0.13–0.47 ms (reference simulator 0.2–1.0), a live step 2–5 µs,
   view ≤ 20 µs, compile ≤ 0.13 ms; the first run of a process is 2–5 ms (JIT and cache fill). In Chromium a run
   is under 1 ms (mean of 20, checked < 2 ms in the e2e).
9. **Chip names on small bodies** (found by the new e2e on 390 × 844): `DLATCH` covered `Q`, `RAM2` covered `DI1`.
   `_chipLabelAt` keeps its six spots; when none is clear it searches every row and half row for a free stretch
   (usual margins, then tight ones), and as a last resort draws the name in smaller letters (never under 0.8;
   DLATCH on a phone ≈ 0.9). The v1.4 chips are untouched (they find one of the six spots; e2e-v14-board passes).
10. The v1.4 test "more than three inputs → one comment" got the exception "or clocked" (E4 asks for it).

## Left for others / open

- **Palette icon of DLATCH** (ui.js): the six letters overflow the small chip icon in the 零件栏. Not E2's chip
  drawing; for the board / UI agent.
- The 真值表 still treats a sequence level as a truth table (`null` shown as 「?」); E6 replaces it. The board still
  calls `SPICE.simulate` (= power-on view, no state across clicks) until E5 uses `SPICE.seq`.
- `ui.js` rewrites failing-row messages for grouped levels (`row.message` + `row.expected`): E6 decides what a
  grouped step message reads like (the engine's message is per lamp).
- seqDelay's work cap (2 × 10^6) is not covered by a test (no circuit of 32 parts reaches it).
- Commit trailer: COMMON.md names one model in the trailer, the session's own attribution rule another; the
  commits here carry the session's.

## Results

- `node --test tests/`: 614 tests, 614 pass (537 before; +77 in engine-v15.test.js).
- `node tools/check-text.js`: 0 errors, 0 warnings. `node tools/design-v15/check.js`: all checks passed.
- Browser suites (Chromium, one at a time): e2e.js 993 / 0, e2e-board 252 / 0, e2e-v14-board 276 / 0,
  e2e-v14-truth 693 / 0, e2e-hints-gate 6151 / 0, e2e-lastrow 1784 / 0,
  e2e-v15-chips 126 / 0.
