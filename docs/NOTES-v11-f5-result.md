# v1.1 round 5 — the result card's row of buttons (f5-result)

Branch `v11-f5-result`, from `v11-integ-trial` 0a7a1a5. Leftovers of round 4's re-verifier
(`fix-out/r4-results/result.json`, key `rever`): RV-1, RV-2, N-5, RV-3, RV-4.
Files changed: `src/ui.js` (`showResult` only, plus two constants), `src/styles/result.css`, `tests/e2e.js`
(one new section in `round4`), `tests/e2e-hints-ui.js` (the star-order check), `docs/CONTRACT.md` (§11, the
result-card bullet). Scratch (scripts, logs, screenshots, the build of 0a7a1a5):
`/home/user/spice-stage/v11/fix-out/f5/result/`.

## The cause (RV-1, RV-2, N-5, RV-3 are one bug)

Round 4's repair (6437b97) let the cue 「▼ 更多」 change the row it sits in: `.res-card.has-more .res-actions`
got `flex-wrap:nowrap`, smaller buttons and 12 px more padding, under a media query on the **screen's** width
(640 px, and a second rule at 340 px). So the layout depended on the cue, and the cue (shown when the card
overflows) depended on the layout:

- 360 px wide: without the cue the two buttons wrapped to two rows (144 px). A card that overflowed a little
  showed the cue, the row became one line (94 px), the card fitted, the cue hid, the buttons wrapped, and so on
  every frame (RV-1).
- 341–350 px: at the end of the card the cue hid, the buttons wrapped, and 36 px were cut again with no cue (RV-2).
- The card is narrower than the screen whenever the screen is 500 px tall or less: the overlay keeps about
  150 px for the HUD (`style.css`, `@media (max-height:500px) .res`). At 667×375 the card is 509 px wide, but
  the screen is over 640 px, so the long label came back and wrapped the row (N-5). At 330×500 the card is
  172 px wide and the 340 px rule squeezed three buttons into it (RV-3).

## What changed

`src/ui.js`, `showResult`:
- New `fitRow()`: reads `card.offsetWidth` (the border box: the same with or without a scrollbar, and not a
  function of the card's content) and sets two classes on the card: `is-narrow` under `RES_NARROW_PX` (560) and
  `is-tiny` under `RES_TINY_PX` (280). Nothing else decides the row's layout.
- `syncMore()` calls `fitRow()` first and decides the cue after it, with the layout fixed. It runs when the card
  is added, on every scroll of the card, from the card's `ResizeObserver` (now always created, also for a card
  without blocks) and on the window's `resize` (new; removed in `closeResult` through `el._off`).

`src/styles/result.css` (the block after `.res-more`):
- No media query on the screen's width is left for the row. `.res-card:not(.end-card) .res-actions` is
  `nowrap` in every layout but `is-tiny`.
- 560 px or more: as before (full label 「▼ 还有：新零件、历史档案」, buttons at their own width). The label can
  shrink with an ellipsis instead of wrapping (a safety for wider fonts; it has about 30 px to spare at 560 px here).
- `is-narrow`: the cue reads 「▼ 更多」 and does not shrink; both buttons are `flex:1 1 auto` with 12 px side
  padding and share the rest of the row, with or without the cue. This is the only visible change on a phone
  with no cue: at 375–412 px the two buttons used to sit at their own width on the right, now they fill the row
  (as round 4 already did at 340 px and under); at 360 px they used to wrap to two rows without the cue.
- `is-tiny` (a window so small that the card is under 280 px): the buttons wrap, each on its own row, and the cue
  has a row to itself above them; the table is set a little smaller and the 新零件 block wraps, so the card does
  not scroll sideways.
- The taller fade of a shown cue is now a pseudo-element above the row (`.has-more .res-actions::before`), not
  12 px more padding: it takes no room.

The invariant, which the new test checks directly: **in every layout the row is as tall with the cue as without
it, or taller.** In the one-row layouts the cue (40 px) is shorter than the buttons (46 or 54 px) and nothing
wraps, so the row's height does not depend on the cue at all. In `is-tiny` the cue adds a row. So showing the
cue can only keep or add overflow, never remove it: there is no feedback left.

`docs/CONTRACT.md` §11: the result-card bullet is split in two; the second states the widths, the classes and
the invariant.

## Per item

| id | status | what |
|---|---|---|
| RV-1 | fixed | 360 px wide: one row with or without the cue; nothing flips; 下一关 takes a tap. Many 360 px cards now fit without a cue (the row is 80 px, it was 144). |
| RV-2 | fixed | 341–350 px: same rule as every other phone width; a press on the cue ends at the end of the card with nothing cut. |
| N-5 | fixed | 641–700 px wide and 500 px tall or less: the card is under 560 px, so the cue reads 「更多」 on one row (68 px, it was 140 px at 667×375). From 720×375 (card 562 px) the full label fits on one row. |
| RV-3 | fixed | 330×500 without touch: the card is 172 px, `is-tiny`: three full-width rows, labels whole, no sideways scroll. |
| RV-4 | fixed | see below |

## RV-4 `tests/e2e-hints-ui.js`: the star-order check

`timedRun` now also records `starPlan`: when the card is added, each star's animation (`getAnimations()[0]`) gives
its scheduled start (`startTime + delay`) and end (`startTime + endTime`); `lightStars` pins `startTime` to the
document's clock, so these are the times on paper. The check 'add-3: the stars still light one after the other'
now reads the plan: three animations, starts and ends strictly in order, first end to last end at least 0.12 s
(only asked when the card was added by 1.56 s: a card that comes later than that has gaps under 60 ms by design).
Every other check of the file is as it was (`starAt`, the frame-time reading, still feeds the other checks).
Measured plan at 1440×900 (`plan.js`): add-3 ends at 104 / 223 / 342 ms after the card, gate-1 at 242 / 462 /
682 ms.

## Tests

New section in `tests/e2e.js` (`round4`): 'f5 RV-1 / RV-2 / N-5 / RV-3: the result card holds still'. For all 16
levels at 360×740 / 760 / 780 / 800, 345×600 / 660, 350×600 / 640 and 667×375 with touch, and 330×500 without:
over 30 frames the cue's state, the row's height and the card's classes do not change; with the cue forced on
the row and the card are at least as tall as with it forced off; the cue shows exactly when more than 8 px are
left to scroll; pressing the cue (at most 4 times, 2 s each) ends at the end of the card with no cue, nothing
cut and the row no taller; one row (card of 280 px or more); both buttons at least 44×40 px, labels whole, no
overlap, no sideways scroll; 下一关 takes a Playwright tap at 360×740 on gate-1. 33 new checks.

The same test file against a build of 0a7a1a5 (`base/` in the scratch folder, from `git archive`; log
`logs/e2e-round4-new-on-base-0a7a1a5.log`): `--only=round4` 178 pass, 19 fail, all 19 in the new section (e.g.
gate-1 360×740: 29 flips in 30 frames, row 144 / 94 px; row with the cue 94 px, without 144 px; 667×375 two rows,
140 px; 330×500 buttons under 44 px). On this branch: 197 pass, 0 fail.

The sweep (`sweep.js` in the scratch folder; `runsweeps.sh`): every level's result card, widths 320–1440 in
10 px steps plus 341, 344, 345, 355, 375, 412, 414, 667, 844 (122 widths; 350, 360, 390 and 740 are on the grid).
Per case: 32 frames sampled (cue state, row height, classes), the cue shown exactly when more than 8 px are
left, nothing cut without a cue, the cue pressed until the end (then no cue, nothing cut, the row no taller),
both buttons on top at their centre, inside the screen, at least 44×40 px and their labels whole, no sideways
scroll of the card or the page, one row for a card of 280–559 px; per level also a real press on 再优化一次 and
on 下一关. Six pages at a time; to keep the machine usable the level screen under the card was not painted
(`visibility:hidden`, no layout change) and the touch pages ran at device scale 1.

| run (all 16 levels) | build | widths × heights | cases | bad |
|---|---|---|---|---|
| touch, `?fast=1` | 35f4ef2 | 122 × 375, 600, 740, 800 | 7808 | 0 |
| mouse, `?fast=1` | 35f4ef2 | 122 × 500, 720, 900 | 5856 | 0 |
| touch, animated | 35f4ef2 | 122 × 375, 740 | 3904 | 0 |
| mouse, animated | 35f4ef2 | 122 × 500, 900 | 3904 | 0 |
| touch, `?fast=1`, heights 320–900 in 20 px steps | final | 22 widths (320, 341, 344, 345, 350, 355, 360, 375, 390, 412, 414, 480, 560, 600, 640, 667, 690, 700, 740, 844, 1024, 1440) × 30 | 10560 | 0 |
| touch, `?fast=1`, everything painted, device scale 2 | final | 13 widths (320 … 844) × 375, 740, 800 | 624 | 0 |
| touch, animated, everything painted, device scale 2 | final | the same | 624 | 0 |
| mouse, animated, everything painted | final | 320, 330, 360, 480, 667, 700, 1024, 1440 × 500, 720, 900 | 384 | 0 |
| touch, `?fast=1`, **build of 0a7a1a5** | base | 320, 341, 345, 350, 360, 375, 390, 412, 667, 690 × 600, 640, 740, 800 | 640 | 915 findings |

33,664 cases on this branch, none bad. Logs: `logs/sweep-*.log` in the scratch folder; load 1.6–5.6 while
they ran. The four full-grid runs used the build of 35f4ef2; the final build differs from it by one CSS line
(the full label's ellipsis, `min-width:0` on `.res-more .lbl`), and the last four runs are on the final build.
The first two rows ran without the check 'the row with the cue forced on is at least as tall as with it forced
off' (it was added to `sweep.js` while they ran); every later row has it.
On 0a7a1a5 the same script reports, among others, 36 cases that flip within 32 frames, 224 where the row is
shorter with the cue than without, 165 where the cue's presses do not reach the end and 30 where the cue could
not be pressed at all.

One run to mention: the first 'mouse, animated, everything painted' run lost one of its three pages
(360 of 384 cases, none bad): after a press on 下一关 the script called `debug.gotoLevel` for the next level
200 ms later and that level's run then gave no result card within 15 s. I did not find the cause. My guess is
the script's own debug call landing in the middle of the level transition, but I did not prove it: `rerun.js`
(run, 再优化一次, run again, 下一关, 64 runs per build) gave a result card every time on this build and on
0a7a1a5. With 1.8 s between 下一关 and the next debug call the same sweep ran through (384 of 384, the row in
the table). The earlier log is kept as `logs/sweep-final-real-mouse-anim-run1-one-worker-lost.log`.

Screenshots I looked at (scratch `shots/`, and `shots/e2e-f5-row-*.png` from the suite): 667×375 add-1 (cue
「更多」, both buttons, one row), 720×375 add-1 (full label, one row), 360×740 gate-1 (whole card fits, two
buttons fill the row, no cue), 320×740 add-1 (cue and both buttons on one row, labels whole), 330×500 without
touch (cue, 再优化一次 and 下一关 / 完成 each on a row, readable). The suite's own 360×740 shot is taken while the pass
flash and its sparks are still on screen; the card under them is the same as in the scratch shot.

## Full test set

Final code (ab5725c; the notes came after and are not part of the build: the dist is byte-identical), run
alone after the sweeps, load 0.6–3.4; logs in the scratch folder, `logs-full/`:

| suite | result | 0a7a1a5 |
|---|---|---|
| `node build.js` | built, 863.1 KiB | 860.9 KiB |
| `node --test tests/` | 296 pass, 0 fail | 296 |
| `tests/e2e.js` | 570 pass, 0 fail (33 new checks) | 537 |
| `tests/e2e-dialogue.js` | 270 pass, 0 fail | 270 |
| `tests/e2e-hints-gate.js` | 1520 pass, 1 fail: 'add-3 1024x600: the goal chip covers no switch, lamp or part', the known INT-1 of the f5-small group, the same line as in `integ/logs-0a7a1a5/` | 1520 of 1521 |
| `tests/e2e-hints-ui.js` | 404 pass, 0 fail (load 2.5) | 404 |
| `tests/e2e-keyboard.js` | 87 pass, 0 fail | 87 |
| `tests/e2e-portraits.js` | 65 pass, 0 fail | 65 |
| `tests/e2e-textpack.js` | 207 pass, 0 fail | 207 |
| `tests/e2e-transition.js` | 143 pass, 0 fail | 143 |
| `tests/e2e-artpack.js` | 300 pass, 0 fail | 300 |
| `tests/e2e-board.js` | 188 pass, 0 fail | 188 |
| `tests/e2e-overlays.js` | 142 pass, 0 fail | 142 |

Round 4's items ride on these suites and all pass: R-1 (last star by 1.95 s, card by 1.7 s: `e2e-hints-ui`
pacing), R-3, R-4, R-5, R-6, R-7, R-8, N-2, N-4, N-6 (`e2e.js` `round4`, 164 older checks).
One earlier run of `e2e-hints-ui.js --only=pacing` while my own sweep was running (six pages, load 4–5) failed
one check that this round does not touch ('add-3: rows about 81 ms apart', first gap 20 ms); the star-order check
passed in it, and the whole suite passed alone afterwards (404 of 404).

## Left as it is

- At 320–350 px wide the HUD buttons (说明, 设置, 声音) lie over the top corner of the result card (the level
  name is partly covered at 320×740). Older than this round and not in the files I own (`style.css`).
- The 8 px threshold of the cue is unchanged: a block can be 2–3 px under the row's fade with no cue (the
  re-verifier called it not visible).
- A screen that is 500 px tall or less and under 440 px wide (no phone; a very small window) gets the `is-tiny`
  card: usable, but the cue and the two buttons take three rows (170 px).
