# v1.5 notes: the 步骤表 (E6) and the tutorial target `truth` (UI half of E10)

Branch `v15-steps` (from v15-engine 41abfc0). Design: docs/DESIGN-v15-seq.md §3.7, §3.9, §3.10. The rules are in
**CONTRACT §8 'The 步骤表'**.

## What is there

- `src/ui.js`, one section '步骤表' (before `buildInfoPanel`): `isSeq`, `stepEdge`, `stepShow`, `stepInsText`,
  `stepFailDetail`, `stepsHead`, `stepsBuildTable`, `stepsCurrent`, `stepsMark`, `stepsRender`, `seqShowStep`.
  The old code leaves for it in one line each, all marked `v1.5`: `buildTruthTable`, `renderTruth`, `failDetail`,
  `setInputsFromRow` (first line `if (isSeq(…)) return …`), `buildInfoPanel` (heading, legend, tip),
  `truthModeSwitch` (aria label), `runInner` (`showRow` marks the current step; the fail title and badge).
- `src/styles/steps.css` (new; only `.truth.steps` / `.tt-steps` / `.st-*`).
- `src/i18n/zh-CN.js`: `ui.steps.title / count / col / legend.x / legend.none / legend.rise / tip / modeAria`,
  `ui.run.stepFailed`, `ui.run.stepFailedWith`; translator notes in `tools/i18n-context.js`; export regenerated.
- `tests/e2e-v15-steps.js` (new), `tests/fixtures/v15-seq.js` (`opts.extra`: a copy of a design level under another
  id, here seq-1t with a fixture tutorial).

## Decisions (change them if they are wrong)

1. **An output is one column with two halves, 期望 left and 实际 right**, not two columns as on the 真值表. The
   design counts seq-7 as 7 columns of at least 44 px on a 390 px phone; with 实际 as columns of its own it is 9
   (34 px). The header's first row says 「期望 实际」 over the outputs, in the colours of the halves (amber / white).
2. **The fail message.** Title 「这一步没通过（D=5，LD=1，CLK=↑）」, detail = the step's message, badge
   「第 k 步没通过」. The title does not say 第 k 步 because the engine's message starts with it. Grouped levels in
   按数: the engine's own sentence with the group's name and number, 「第 15 步：Q 应为 9，实际是 6」; a group with
   an unknown lamp is 「?（未知）」 once (not four sentences); 按位 and levels without groups: the engine's message
   untouched. (The task's example had 「输出 Q … 实际为 ?」; I kept the engine's wording 「应为 …，实际是 …」 so the
   two forms differ only in what they name.)
3. **Step numbers start at 0** everywhere (the 步 column, the badge, the message), as the engine counts.
4. **The current row** is the step the board shows: after a click, and after a run (its last or failing step).
   It is tied to `S.sim` being that view, so any other simulation result (a switch, an edit) drops it without a
   hook in the board's code. The 真值表's "row with the same switches" has no meaning here and is not used.
5. **After a click on row k the rows 0 … k show their 实际 values** (the replay has them anyway), unjudged.
6. **「↑ 上升沿」 is in the legend only on levels with `clocks`** (seq-1 and seq-2 have no clock).
7. **Rows are 30 px on touch** (the 真值表's height; 22 px with a mouse). 32 steps are 960 px there; the panel
   scrolls and the header stays.
8. **"32 rows × 22 px without scrolling" at 1440×900** holds for the table: header + 32 rows = 748 px, the panel
   shows 773. It does not hold for the whole 任务 panel: the brief, the goal and the heading stand above the table
   (about 350 px on seq-5), so the player scrolls the panel once to have all 32 rows in view; the header is sticky
   meanwhile. To have it without any scrolling the brief / goal would have to fold on sequence levels: not done,
   it is the panel's layout, not the table's. With the empty brief of E7 the room above shrinks.
9. **按位 does not keep 44 px columns** on the phone (seq-7: a 4-bit group twice in ACC needs 60 px; the switches
   get about 30). It fits 390 px without sideways scroll; 按数 is the default.
10. A run stops at the first failing step (the 真值表's rule), though the engine runs them all: the rows after it
    stay `·`. A click on a later row shows it.
11. The sticky header uses `top: -14px` (the panel's padding) and separate borders on this table: with `top: 0`
    Chromium holds the header 14 px under the panel's edge and rows show above it; with collapsed borders the
    rows showed through the header's lines.

## For the merge

- **Board agent**: `seqShowStep(k)` is the only place that puts a state on the board for the table. It sets
  `S.inputs`, `S.sim`, `editor.setSimResult(view)` and `S.stepAt = { lvl, k, sim, actual, M, state }`. Replace its
  middle with your "show this state" and keep `stepsMark(k, <the sim object you put in S.sim>, { actual })`: the
  table's current row needs `S.stepAt.sim === S.sim`. If your live board keeps its own `M` / state, take
  `S.stepAt.M` and `.state` (or the row's `state` after a run) as the state to step on from: today a switch after
  a click goes through `simulateLive` = power-on, so the board forgets the replayed step (the suite checks only
  that no row stays current then).
- **Levels agent**: the tutorial target `truth` works on sequence levels as it is (the section keeps `R.truth` and
  `.tt-wrap`); nothing to add to `domTarget`. Tested with seq-1t: ring on the table, the 任务 tab opens on the
  phone, rows stay pressable, 22 px rows are not made taller by the tutorial's compact mode.
  **seq-6's goal ends with 「不变。」 alone on its last row at 390 px** (任务 panel): the last-row rule will catch it
  once the level is real.
- The 说明 (`manual.goal.1/2`) still speaks of the 真值表 only.

## Checks

- All 65 levels as before: the base build (41abfc0) and this build compared at 1440×900 and 390×844 on every level
  that is not a sequence level: the 真值表's HTML, the status line, the fail message and the table's sizes, fresh,
  after a click on a row, after a failing run and after a passing run: 2080 comparisons, 0 differences (by hand,
  once). Section o of the suite keeps a lighter form of it.
- `tests/e2e-v15-steps.js`, each section at both sizes: s columns, every cell from the level's tests, arrows,
  strips, layout (44 px columns, 22 px rows, 32 rows in view, sticky header, nothing cut), 按位; r every reference
  with real pacing: rows tick down, verdict ≤ 2 s (best of three), all ✓; w all 29 wrong circuits of the design on the desktop and 10
  on the phone: failing step, red cell, message in both forms; c click-to-replay (lamps, switches, two steps with
  the same switches, a wrong circuit, a switch afterwards, Enter); t the tutorial; o the other levels.

## Results

- `node --test tests/`: 614 tests, 614 pass. `node tools/check-text.js`: 0 errors, 0 warnings. i18n export in sync.
- Browser suites (Chromium, one at a time): e2e-v15-steps 1290 / 0, e2e.js 993 / 0, e2e-v14-truth 693 / 0,
  e2e-hints-ui 1058 / 0, e2e-overlays 184 / 0, e2e-v13-ui 139 / 0, e2e-lastrow 1784 / 0, e2e-v15-chips 126 / 0.
- Commit trailer: as on the engine branch, the commits carry the session's attribution line, not the model name
  COMMON.md gives.
