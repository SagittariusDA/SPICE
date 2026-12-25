# v1.6 notes: tests, documents, texts

Branch `v16-tests`, from v16-integ a30bed1; v16-integ d456492 and v15-levels 0c451af are merged in. The rules are in
CONTRACT (§4c the engine, §2 and §5 data and stars, §6 tests, guide and hints, §7 and §8 board and screen). This file:
what was done, what was found, what is left.

## What is there

- **`tests/engine-v16.test.js`** (63 tests, 5 s): the checks of `tools/design-v16/check.js` on the shipped code, picked,
  not copied. Solver against formulas, currents of every net, bad starts, numbers as people and cards write them, every
  message, shorts and burnt parts, `view()`, order of parts and wires, deck and reader, values, sheet and scan bar. The
  five waveform levels of tier 7 run in it as fixtures from `tools/design-v16/levels-v16.js`, so v1.7 finds the engine
  working. 38 deliberate faults were put into solver.js and analog.js, one at a time: the tests noticed all 38.
- **`tests/fixtures/ngspice-v16.json`**: 25 circuits as ngspice-42 computes them (every reference and mistakes, a latch, a
  transistor that runs backwards, periods). The test needs no ngspice. `node tests/fixtures/ngspice-v16.js` records it
  again: after a change of a part model or of a level's cards; look at the diff before it is committed.
- **`tests/levels.test.js`, `hints-steps.test.js`, `tests/steps/can.js`** and the older engine, side, text pack, prompt, art
  and language tests know six tiers. A level in volts gets the equivalent check, not an exemption: lines of the sheet
  instead of 2^n rows, reference with three stars at the designed par, every mistake fails with the message of the
  design, extra circuits earn their stars, values are on the lists. For the hints: who follows hint 1 to 3 gets a circuit
  that passes, and hint 3 leaves exactly one step (proved over all steps of the value lists).
- **Documents**: CONTRACT (new §4c, and what a level in volts changes in every other section but §12), LEVELS.md (tier 6),
  README, art/README, the rewrite prompt and text/README (26 empty slots of CANCER, last line of the epilogue), the
  translator's prompt with its glossary (72 terms).
- **`/home/user/spice-stage/v16/out/audit-modes.md`**: the audit of every branch on a level's mode (item 4 of the task).

## Changed in src/

- `src/textpack.js`: the name of the fifth part of a text pack was missing in `PART_NAMES`.
- `src/i18n/zh-CN.js`: `manual.goal.1` names the 打印纸 beside 真值表 and 步骤表; `manual.spice.gate` says 「门电路和其他层级的关」,
  because tier 6, which comes later, is not meant there.
- Three level texts whose last row held one or two characters (measured in the reference fonts at nine sizes; also in
  the design, its data and the prompt): goal of can-3 「只比它低约 0.7 V」, hint 3 of can-3 「可电池直接接上 OUT」,
  hint 3 of can-4 「最难的是电池只剩 6 V 时」 and 「电阻最大能是多少」.
- No fault was found in the engine or in the level data.

## Known and left as it is

- The solver gives up (「算不出稳定的电压…」) on about 0.03 % of random small circuits: 2 of 20 100 one- and two-part circuits
  on can-3/4/5 (two NPN in series with BAT straight on a base; 「超过 10 A」 would be the better sentence), 18 of 54 873
  two-part circuits on can-6 (two stacked PMOS, a net that only leakage feeds). No wrong number was found, only the sentence.
- A run that stops early would call a line it never reached `sim.analog.noConv`. It takes a level with both checked lines and a
  measured period; there is none.
- `view()`: the S pin of a MOS leaves out the current of its bulk diode, which matters only when a net leaves the rails.
- `node tools/design-v16/check.js` ends with 89 complaints, all of them "… is in the game already", as on v16-integ.

## The old browser suites

None was run as a suite. All 23 were read. Changed: e2e, e2e-hints-gate, e2e-hints-ui, e2e-i18n, e2e-keyboard, e2e-lastrow,
e2e-transition, e2e-v13-ui, e2e-v14-board, e2e-v15-slots, e2e-v15-steps. Nothing to change: e2e-artpack, e2e-board, e2e-dialogue,
e2e-flow, e2e-overlays, e2e-portraits, e2e-side, e2e-textpack, e2e-v14-truth, e2e-v15-board, e2e-v15-chips, e2e-v15-levels.

Every function that was changed there ran at least once on the six levels in volts, one function at a time, against a trial
merge of v16-integ, board, sheet and play (last: f2c3c47, 11e42ef, 21322b5). They merge without a conflict, and all 763 unit
tests of the merged tree pass. These runs left one fault of the game, and it is CSS:

- **The result card in a window 330×500 without touch** (`e2e.js --only=row330`, 「no sideways scroll」): the card is 172 px wide there,
  and numbers with units make its table 16 to 31 px too wide on all six levels. These rules in `src/styles/result.css` repair it
  (tried with the suite's own checks on the six levels and on eight of the other tiers):

      .res-card.is-tiny .res-tbl :is(thead, tbody) { display:block; }
      .res-card.is-tiny .res-tbl tr { display:grid; grid-template-columns:1fr 1fr 20px; border-bottom:1px solid var(--line); }
      .res-card.is-tiny .res-tbl :is(th, td) { border:0; }
      .res-card.is-tiny .res-tbl :is(th, td):first-child { grid-column:1 / -1; padding-bottom:0; }

## Left for others

- 说明: nine texts at 390×844 and three at 1440×900 end on two characters (no suite measures them; two are new: `manual.analog.2`,
  `manual.spice.analog.1`, on the phone). `.man-body p, .man-body li { text-wrap:balance; }` repairs all of them (measured).
- `manual.analog.2` says 「画布下面会出现它的档位」, a word for a place on the screen. It is the design's text and it is true at
  every size, so it stands.
- CONTRACT §7 and §8 describe the board and the screen as the three branches had them at 12:40; read them once more after the merge.
- Time: with `tests/paper.test.js` (sheet, about 8 s) all unit tests take about 50 s of processor time. By the clock it was 53 s
  while other agents kept the four cores busy; an idle machine was not to be had.

## Merging v1.7 (tried in a scratch copy of v17-integ 5bad01f)

- `docs/LEVELS.md`: v1.7's title line; both tier sections, can first, without my last paragraph 「Tier 7 … not in the game」.
- `tools/i18n-context.js`: v1.7's `ui.select.ending`. Then `node tools/i18n.js export` settles the files in `text/i18n/`.
- `tests/i18n.test.js` then asks for the true numbers in the glossary and in `text/i18n/PROMPT-translate.md`: 41 关主线, seven tiers with
  SPICE among their names, the new last line of the story. After that 744 of 744 unit tests pass.
- No unit test asks for these: README (six tiers, 36 main levels), CONTRACT §0 (a paragraph on v1.7), the translators' note on
  `ui.end.next`, and in the browser suites the last level, the counts, 1.6.0 and 「下一层级：SPICE」: `tests/e2e.js` (`MAIN_COUNT`,
  `LAST_MAIN`, the end card, the footer), `e2e-v15-slots.js`, `e2e-v13-ui.js` (V), `e2e-keyboard.js` (parts still to come),
  `e2e-hints-gate.js` (the list of levels).

## Results

- `node --test tests/`: 731 tests, 731 pass (658 at the base, 37 of them failing).
- `node build.js` builds; `node tools/check-text.js`: 0 errors, 0 warnings, 56 待补; `node tools/i18n.js export` leaves no diff.
