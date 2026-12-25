# v1.4 notes: the 真值表 by numbers and long tables (work items E2 and E3)

Branch `v14-truth`, on top of c332a24. Design: `docs/DESIGN-v14-alu.md` §3 decisions 3–5, rows E2 and E3.
The rules are in `docs/CONTRACT.md`: §5 (every row is checked), §8 'The 真值表 by numbers and long tables', §11 'Run
pacing' (long tables).

## What was built

**E2, `level.groups`** (`src/ui.js`: `truthCols`, `colShow`, `buildTruthTable`, `truthModeSwitch`, `renderTruth`,
`renderLiveChip`; `src/styles/truth.css`; six strings in `src/i18n/zh-CN.js`).
- One column per group, where the group's first signal stands; signals in no group are columns as before.
- 「按数」 (default): decimal, or the value's label (`labels`, e.g. F: 与 或 加 减). 「按位」: the bits as one string
  (`1001`), heading `A3…A0` / `COUT…S0`. The switch is in the table's heading (`truth-mode-num`, `truth-mode-bits`);
  the choice lasts while the page is open.
- The status line on the board and the inputs in the fail message use the same columns:
  `A=8 B=8 CIN=0 → S=16`, `F=加 A=9 B=7 → C=1 Y=0 Z=1`, 「第 18 行没通过（F=与，A=1，B=1）」.
- A level without groups: nothing changes. Checked two ways: the suite writes the v1.3 markup out from the level data
  and compares (4 levels, 2 sizes), and, once by hand, the base commit's build and this build were compared on all
  46 v1.3 levels at 1440×900 and 390×844: the 真值表's HTML (fresh, with a live row, after a passing run, after a
  failing run), the status line and the fail message: 552 comparisons, 0 differences.

**E3, `level.showRows`** (`truthShown`, `buildTruthTable`, `rebuildTruth`, `runInner`).
- The table has the shown rows and one summary row `truth-rest` 「其余 n 行」. alu-7: 17 rows in the page, never 1024
  (the suite counts every `<tr>` the page makes).
- 「运行测试」: `runLevel` checks all rows; the shown rows are played with today's pacing (16 rows, 75 ms each); the
  run badge counts over all rows (测试 64 / 1024 … 1024 / 1024); then the summary row reads 「其余 n 行全部通过」 ✓.
- All shown rows pass and another row fails: that row (the first one in table order) is added before the summary
  row, marked ✗, the switches and the board show it, the fail message names it. The next run takes it away first.
- A shown row that fails stops the run there, as on a short table.

## Decisions I made (change them if they are wrong)

1. **按位 is still one column a group** (the bits as a string), not one column a bit: alu-7 has 10 + 6 + 6 signal
   columns, which no phone fits. With it both views fit 390 px (346 px table box) with no sideways scroll.
2. **A table with more than 32 tests and no `showRows`** shows all its rows up to 64 tests (so the design's alu-5, 64
   rows and no `showRows`, looks like a v1.3 table and still gets its verdict in time), and its first 16 rows beyond
   that. `showRows` on a table of 32 tests or fewer is ignored (COMMON: only on levels with more than 32 rows).
3. **The summary row counts the rows that are not in the table**: after a hidden failure it reads 「其余 1007 行」.
4. **No row for the live combination.** When the switches show a combination that the table does not list, no row is
   highlighted; the status line on the board shows the values. A "current" row was considered and left out: the
   table would have 18 rows on opening some levels, against "only those rows plus one summary row".
5. **An open group** reads `Z` when all its bits are open (as a single lamp does) and `?` when only some are.
6. **The tip under the table** got `text-wrap:balance` (`truth.css`). At 390 px its last row was 「输出。」 alone on
   every level, v1.3 ones too, which the last-row rule forbids; it is the one thing that changes on levels without
   groups (the words and the markup are the same, only where the row breaks).
7. `truth-row-<i>` keeps meaning the index into `level.tests` (so alu-7's rows are `truth-row-202` …, not 0…15).

## For the other agents

- **Level designers (E10):** `labels` is not in `tools/design-v14/levels-v14.js`; add
  `labels: { 0: '与', 1: '或', 2: '加', 3: '减' }` to the F group of alu-6, alu-7 and alu-6s1 if wanted.
  alu-5 has 64 tests and no `showRows`: fine with decision 2, or give it `showRows`.
- **The task said alu-3's 「GT 直接接了 C」 fails on an added hidden row. It does not with the design's showRows:**
  it fails the 16 rows with A = B, and four of them are shown (7·7, 0·0, 15·15, 10·10), so the run stops on the shown
  row A 7, B 7 (「第 120 行没通过（A=7，B=7）」). That is the better outcome and it is tested as such. For the
  hidden-row case the fixture has `alu-3x`: alu-3 with shown rows that never have A = B. alu-7's 「Z 少看了一位」 is the
  only wrong circuit of the design that fails no shown row (62 of 1024 rows, first one row 18).
- **Board agent (E7):** nothing shared; the group's number on the board is yours. `truthCols(level)` in ui.js gives the
  columns if the editor wants the same grouping rules.
- **Engine agent (E4):** `runInner` uses `res.rows` (one entry per test, with `passed`, `actual`, `inputs`, `sim`) as
  before; nothing else is needed from `runLevel`.

## Timing (alu-7, 1024 rows, the v1.3 `runLevel`; this machine was shared, load 4–7)

| case | 1440×900 | 390×844 |
|---|---|---|
| pass: last star lit | 1.67–1.70 s (one run 1.85 s) | 1.61–1.63 s |
| hidden failing row: fail message | 1.23–1.25 s | 1.19 s |
| CPU 4× slower: `runLevel` alone | 0.53–1.1 s | 0.50–0.78 s |
| CPU 4× slower: pass | 1.49–1.71 s | 1.23–1.41 s |
| CPU 4× slower: hidden failing row | 1.32–1.79 s | 1.32–1.49 s |

Five runs of the suite. Margin to the 2 s limit: 0.3–0.4 s without throttling (the same as every other level: the
card is aimed at 1.25 s and the stars at 1.65 s; one run of five had 0.15 s), 0.2–0.75 s at 4×. The limit holds while
the throttled `runLevel` stays under about 1.2 s. Two throttled runs went over 2 s (alu-1 pass 2.10 s, alu-7 pass
2.53 s) when three other agents were running and the load was 6–7 (`runLevel` took 1.1 s then); each passed on the
retry (the suite takes the best of three, like e2e-flow G9). E4 (analyse once) should halve the `runLevel` part.

## Tests

- `tests/e2e-v14-truth.js` (new; builds its own fixture game with `tests/fixtures/v14-truth.js` →
  `dist/SPICE-v14-truth.html`: alu-1, alu-3, alu-3x, alu-4, alu-5, alu-6, alu-7 of the design as side levels of
  add-3, ids add-3s3 … add-3s9). Sections: A grouped columns and the switch; B labels, ungrouped signals, status
  line; C showRows, summary row, row count, `?fast=1`; D passing run on alu-7 at both sizes; E hidden failing row
  (alu-7, alu-3x), shown failing row (alu-7, alu-3); F 4× CPU throttle; G layout at 390×844 and 1440×900 (no
  sideways scroll, nothing cut, last-row rule, button sizes, status line); H v1.3 levels unchanged.
- Results on this branch: `node --test tests/` 463 pass, 0 fail; `node tools/check-text.js` 0 errors, 0 warnings;
  `node build.js` builds; `node tools/i18n.js export` run and committed. Browser suites, one at a time:
  `e2e-v14-truth.js` 502 passed, 0 failed (five runs); `e2e.js` 849 passed, 0 failed; `e2e-hints-ui.js` 794 passed,
  0 failed; `e2e-overlays.js` 184 passed, 0 failed; `e2e-i18n.js` 369 passed, 0 failed; `e2e-lastrow.js` 1312 passed,
  0 failed. Not run: the other suites (board, dialogue, flow, side, transition, artpack, textpack, portraits,
  keyboard, hints-gate, v13-ui).
- When the real alu levels are in `src/levels/`, the suite can run on them with small changes (the ids in
  `FX.IDS`, and alu-3x stays a fixture); until then it does not depend on them.

## Left open

- The 4× throttle check depends on the machine's load (see above); E4 gives it room.
- On a phone the added failing row is at the end of the table on the 任务 tab; the tab gets its red dot as before.
- Translations: the six new strings are in `text/i18n/source.zh-CN.json`; other languages show Chinese for them
  until translated.
