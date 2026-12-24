# v1.1 round 4 — overlays (tutorial bubble, part tooltip, toasts, level transition)

Branch `v11-r4-overlays`, from master 9e77c78. Items O-1 … O-5 come from the round-3 play reports
(play-phone F2/F18, play-desktop F7/F8/F10/F14, critic G8).

Scratch folder (scripts, screenshots, logs): `/home/user/spice-stage/v11/fix-out/r4/overlays/`
- `survey.js <dist> <outdir> [levels] [sizes]`: walks every tutorial step of mos-1, mos-2, mos-3, mos-4, gate-1,
  gate-7, add-1 at 844×390, 390×844, 1024×768, 1440×900; prints the bubble rect and what it covers, one
  screenshot per step. `before.txt` + `shots/before/` are master, `after1.txt`/`after2.txt` + `shots/after/` this branch.
- `master/`: `git archive 9e77c78`, built there. `overlays-on-master.txt` and `transition-on-master.txt` are the
  new checks run against that build.
- `trans.js` (frames of gate-3 → gate-4, `shots/trans/`), `shots34.js`, `shot4.js` (tooltip and toast shots).

## O-1 — the step's target is brought into view; the bubble does not hide it

What was wrong (master, `before.txt`): at 844×390 the 真值表 steps of mos-1, gate-7 and add-1 showed 0 rows
(the table was below the fold; the bubble lay on the brief and the goal).

Changed, all in `src/ui.js` (tutorial section) and `src/style.css` (`.tut-bubble.dock`):
- `tutReveal(target)`, called from `showStep()`, and from `placeTutorial()` when the player comes back to the
  step's tab or the window changes size (rotation): a DOM target is scrolled to the middle of each scrolling box
  around it (`scrollBoxes`, block and inline centre; a target taller than the box: its top). A canvas target that
  was panned or zoomed out of the canvas gets `ed.fit()`. It runs once per step, not on the 120 ms poll, so the
  player can scroll away afterwards.
- Docking (`tutDockPlace`, `tutUndock`, `tutFocusEl`): when no candidate place is clear of the target and the
  target sits in a scrolling box (the 真值表 fills the 任务 tab on a phone on its side), the bubble gets class `dock`
  (up to 640 px wide, so the text needs fewer lines), sits at the top edge of the box, and the box is scrolled
  once so the table (`.tt-wrap`) starts 10 px under the bubble. When the content cannot scroll that far the bottom
  edge is tried and the one that shows more of the table wins. Arrow and ring then use the table's rect.
- Scoring in `placeTutorial()` (shared with O-2): see below.

Result (`after1.txt`, `after2.txt`, tests): 844×390 add-1 step 2 shows all 4 rows under the bubble
(`shots/after/844x390-add-1-02.png`); mos-1 2/2 rows; gate-7 4 of 8 rows (see "left").

## O-2 — bubbles over empty board space; hidden during a run

- `placeTutorial()` scoring, `src/ui.js`: new costs for what the player reads. Brief and goal 1 per px², the table
  1 (0.4 for its section + 0.6 for `.tt-wrap`), heading/tip and star goals 0.4, the 网表 column 0.3. Parts now
  count with their pins (rects grown by 14 px) and weigh 12 (was 3), the 零件栏 and toolbar 12 (was 3), so a free
  patch of board always beats a side column, and a side column beats lying on a part or its pins. On a
  「运行测试」 step with a side column on screen the board itself costs 0.5: the player may still be wiring (mos-3
  leaves two wires to them), so the star goals are preferred to the middle of the board.
- Run: `tutRunSync()` toggles class `tut-run` on the tutorial layer from `S.running` (called at the start of a run
  through `tutEvent('ran')`, and on every placement poll, so it is back at most 120 ms after the run ends).
  CSS `.tut-layer.tut-run { opacity:0; visibility:hidden }`: bubble, ring and arrow go, and take no clicks.
  `runInner` itself is untouched.

Result at 1440×900 and 1024×768 (42 steps each): the bubble overlaps neither brief nor goal on any step; on master
it did on 14 steps at 1440×900 and 8 at 1024×768 (brief, goal or 真值表 section; `before.txt`).

## O-3 — part tooltip next to a bubble

`PartTip.show()` in `src/ui.js`: the sides with room are collected in the old order (below, above, right, left);
the first one that does not touch the tutorial bubble (`tutBubbleRect()`, 4 px margin) wins; a spot that touches it
may slide along its side to just past the bubble while it still touches the anchor's span. If every side meets the
bubble and the bubble points at this very 零件栏 button, the tooltip is held back; for any other anchor the old spot
is used (the holding back was removed in the repair round, see N1 below). Without a tutorial nothing changes.
mos-2 step 1 at 1440×900: the tooltip is clear of the bubble (`shots/o3-1440-mos2-tip.png`; which side it takes
depends on where the bubble is in that run).

## O-4 — toasts clear of the bubble and the status chip

`placeToast()` in `src/ui.js`: the toast still lives in the canvas area (never on the toolbar), now positioned
by `top`: the lowest place in its column that is clear (8 px) of `live-chip`, `run-chip`, `goal-chip` and the
tutorial bubble; the old place only if the whole column is taken. `placeTutorial()` calls `placeToast()` again
when a toast is up, so a toast follows when the bubble moves. Shots: `shots/o4-1440-gate4-toast.png` (above the
status chip), `shots/o4-390-mos2-toast.png` (「这两个引脚已经连在一起了」 above the bubble of mos-2 step 7).

## O-5 — gate-3 → gate-4: OR lands on an 「已入库」 badge

- `src/transition.js` `play()`: new option `badge` (text). With no target button and a badge text, the overlay
  gets a `div.tr-badge` (testid `transition-badge`: an empty slot + the text) after the last 零件栏 button, in the
  middle of an empty 零件栏, or at the top of the board when there is no room (phone on its side). The part glyph
  flies into the slot; the flight ends at 80 % of the 1.2 s (so part and badge rest together), the badge fades in
  from 36 %, gets class `landed` (solid border, glow) and both fade in the last 7 %. Nothing is flown into the
  零件栏, no button gets `tr-await`, no landing sound. Length (1.2 s), the 1.5 s limit, click/tap/Esc skip and
  `?fast=1` are the same code as before. With prefers-reduced-motion: no badge, the plain 250 ms fade.
  The overlay is now added to the page before the destination is measured (same tick as before).
- `src/styles/transition.css`: `.tr-badge`, `.tr-badge-slot`, `.tr-badge.landed`.
- `src/ui.js` `playTransition()`: passes `badge: '<short name> 已入库'` when `prev.unlocks` has no button in the next
  零件栏, and the part icon also in that case.
- Every pair checked (test "every level pair"): 12 pairs land on a button, mos-4 → mos-5 unlocks nothing (plain
  fade, unchanged), gate-3 → gate-4 is the only pair with a badge.
- Frames looked at: `shots/trans/` at 1440×900, 390×844, 844×390 (sheets `t1.png`, `t2.png`).

## Tests

- New `tests/e2e-overlays.js` (89 checks): every tutorial step of the 7 levels at the 4 sizes (inside the
  window, not on header/tabs/零件栏/toolbar, not on its target, 真值表 rows on screen and clear, no brief/goal overlap
  with a side column), add-1 at 844×390 (scrolled, free scrolling afterwards, tab round trip), rotation, bubble
  hidden on every frame of a run and back afterwards, tooltip vs bubble (mos-2, mos-4, gate-1 at 1440×900 and
  1024×768), toast vs bubble and status chip (mos-2 step 7 at three sizes, gate-4 max parts at two), undo toast.
- `tests/e2e-transition.js`: +64 checks (section 5b: badge at three sizes, timing, skip by click and Esc, reduced
  motion, all 15 level pairs).
- Against master's build (`SPICE_DIST=…/master/dist/SPICE-MVP.html`): e2e-overlays 71 passed / 18 failed (O-1:
  rows, scroll, tab round trip, rotation; O-2: brief/goal/真值表 overlap at 1024 and 1440, bubble visible during
  the run; O-3: 4 tooltip checks; O-4: toast on the bubble at 844×390 and on the status chip elsewhere);
  e2e-transition 124 passed / 12 failed (all in 5b: no badge on gate-3 → gate-4).

## Full test set (final run, second session; logs `full3.log`, `rerun3.log` … `rerun6.log` in the scratch folder)

The machine was shared the whole time (load 1.9 at the start of the run, 15 to 21 from the second suite on; it never
came back under 6, so "alone, load under 6" could not be had).

| suite | result | load (1 min) |
|---|---|---|
| `node build.js` | built, 683.8 KiB | 0.8 |
| `node --test tests/` | 218 / 218 | 0.8 |
| `tests/e2e.js` | 373 / 373 | 1.9 |
| `tests/e2e-dialogue.js` | 222 / 222 | 17.4 |
| `tests/e2e-hints-gate.js` | 586 / 586 | 16.7 |
| `tests/e2e-hints-ui.js` | run 1: 367 / 370 (load 21.6), run 2: 369 / 370 (load 4.9 rising to 6.3), run 3: 370 / 370 (load 13.2) | |
| `tests/e2e-portraits.js` | 65 / 65 | 18.2 |
| `tests/e2e-textpack.js` | run 1: 188 / 191 (load 18.6), run 2: 188 / 191 (load 6.6 rising to 14), run 3: 191 / 191 (load 14.4) | |
| `tests/e2e-transition.js` | 137 / 137 (73 at master + 64 new) | 20.6 |
| `tests/e2e-overlays.js` (new) | 89 / 89 | 16.0 |

The failures in the two suites are timing checks only (hints-ui: row spacing of the paced run and "card within 2.0 s";
textpack: RV-1 "answered at once", 4 to 9 s for fill, click and report). Master's own build and tests, run in the
scratch copy at the same time, fail the same checks under the same load: e2e-textpack 188 / 191 at load 9.4 (the same
three RV-1 lines, 5.5 to 6.3 s), e2e-hints-ui 368 / 370 at load 12.4 (`rerun4.log`, `rerun5.log`). Neither suite
touches code changed here, and both passed in full on this branch on a later run.

## Left as it is, and why

(State after the first round. The first two points and the tooltip being held back were fixed in the repair
round: see "Repair round" at the end.)

- gate-7 at 844×390: the 8-row table (about 360 px) is taller than the screen under the header (about 290 px).
  The docked bubble leaves 4 rows visible; the rest is one swipe away. A two-column table or a narrower table
  beside the bubble would fix it, but the 任务 panel layout is not in this group's files.
- 390×844, 真值表 steps of gate-7 and add-1: the table is fully visible, the bubble lies on the brief/goal above it.
  The panel's content is barely taller than the screen, so there is no free place; below the table the bubble
  would not fit without covering rows.
- 1024×768, last step of mos-3 (and the 「运行测试」 steps of mos-1, add-1): the bubble lies on the star goals and
  the table's tip; on mos-3 it reaches 17 px into the last table row. The alternative is the middle of the board,
  on the pins the player still has to wire (tests/e2e.js "tablet mos-3" failed with the bubble there).
- 网表 steps on phones: the panel fills the tab, so the bubble is over its empty lower part (unchanged).
- Tutorial texts in `src/levels/*.js` still use position words (左边, 上面, 下面, 顶部, 底部). Level files belong
  to another group; see openIssues in the report.
- The toast for a refused wire on a phone can lie on the lower edge of the board for its 2.4 s when the bubble
  holds the bottom of the canvas (`shots/o4-390-mos2-toast.png`): the canvas has no other free place there.

## Repair round

The verifier marked O-2 to O-5 fixed and O-1 partly fixed, and found one minor problem (N1) and six nits
(N2 to N7). All are handled below. Scratch files of this round: `/home/user/spice-stage/v11/fix-out/r4/overlays/rep/`
(`walk.js` and `sum.py` are the verifier's walk, run without `?fast=1` at 8 sizes: `walk-base.json` is the build
before this round, `walk-new.json` the build after it; `shots/new-*.png` one screenshot per step; `head/` is a
build of 2a671e0, the branch before this round).

### O-1 — the rest

- **gate-7 at 844×390 (4 of 8 rows).** `tutDockPlace()` in `src/ui.js` now goes two steps further when the table
  does not fit beside the docked bubble. First the bubble becomes one flat bar (class `slim`, only in windows at
  least 600 px wide: step label, text and buttons in one row, about 50 px high instead of 115). If that is still
  not enough, the rows of the 真值表 get lower for this step (class `tut-dense` on the `truth` section, row height
  in `--tut-row`, worked out from the room that is left, 22 to 30 px). Both go when the step ends, the tab or the
  orientation changes, or the tutorial closes (`tutDockOff()`). CSS: `.tut-bubble.dock.slim` and
  `.truth.tut-dense` in `src/style.css`, in the tutorial block. Result: 8 of 8 rows at 844×390, 932×430 and
  667×375 (`shots/new-844x390-gate-7-01.png`, `shots/new-667x375-gate-7-01.png`). The rows are 23 to 27 px high
  there; they stay tappable, and the step asks to tap "any row".
- **390×844, the bubble on the brief (gate-7 step 1, add-1 step 2).** Docking is now also tried when every free
  place lies on the brief or the goal. The bubble then sits at the edge of the 任务 column that shows more of the
  table and, when both show all of it, hides less of what the player reads; this is the bottom edge, under the
  table, on the star goals (`shots/new-390x844-add-1-02.png`, `shots/new-390x844-gate-7-01.png`). If docking is no
  better than the free place it is undone (`'reject'`). The choice is made once per step (`T.noDock`), so the
  poll never scrolls the panel later.
- `tutReads()` is the one list of what the player reads in the 任务 column (it was inline in `placeTutorial()`);
  rects are now cut to the visible part of the column, and the brief and the goal weigh 2 (they weighed 1).

### New problems

- **N1 (tooltip held back at 844×390, gate-1 step 2).** `PartTip.show()` no longer holds the tooltip back. When
  every side of the button meets the bubble, the tooltip goes just past the bubble's far edge, on the side nearest
  to the button and not on the button; the old place is used only when even that has no room. At 844×390 and
  667×375 the NAND tooltip now shows under the bubble (`shots/n1-844x390-gate1-nand.png`).
- **N2 (focus lost after a run).** `tutRunSync()` remembers which bubble button had the keyboard focus when the
  layer is hidden and gives it back when the layer returns, unless a card is open or something else took the focus.
- **N3 (bubble on the toolbar / 零件栏, CONTRACT wording).** In `placeTutorial()` the tools are now out of bounds
  as long as any place is clear of them: the candidates are scored first without the tools and with 12 px of air
  around the target and the pins, then without the tools and with 3 px, then on the tools with 3 px, and last as
  before. New candidates lie right at the canvas edges and right against the target. A small phone held upright
  (at most 520 px wide and 700 px high) gets the flatter bubble that a phone on its side already had
  (`src/style.css`); without it the bubble did not fit between the 零件栏 and a pin at 360×640. Result: no step
  of the 7 levels overlaps the toolbar or the 零件栏 at any of the 8 sizes (before: 2 steps at 667×375, 9 at
  360×640). 1280×720 mos-2 step 6 (网表): on a step that only asks to read a side column, parts on the board now
  weigh less than the brief, the goal or the table (0.8; the player's own parts 4), so the bubble lies on the
  board, at the 网表 column's side, and no longer on the brief (`shots/dbg-1280x720-mos-2-6.png`). CONTRACT §11
  now says "avoids" and names the two cases where the bubble shares its target's box.
- **N4 (test did not make the reported toast).** `tests/e2e-overlays.js` now wires IN:A to M1.G again through the
  UI at mos-2 step 7 (tap, tap on phones; drag with the mouse) at 390×844, 844×390, 1024×768 and 1440×900.
  On master this check fails at the first three sizes, as the verifier found.
- **N5 (overlay in the page before `end()` exists).** `play()` in `src/transition.js` wraps the set-up in
  try/catch: on an error the layer is removed, `tr-await` is taken off the button and the promise resolves.
- **N6 (notes).** The O-3 section above now says "clear of the bubble".
- **N7 (every size change scrolled the target back).** `placeTutorial()` re-reveals the target only when the
  layout changes (orientation, or the tabs coming or going). Any other size change only places the bubble again.

### Tests of this round

- `tests/e2e-overlays.js`: 89 → 142 checks. The step walk now also runs at 667×375, 360×640 and 1280×720, waits
  until the bubble stands still (`settle()`), wants every 真值表 row on screen at every size, and wants the brief
  and the goal uncovered on the 真值表 steps at 390×844. New sections: N7 (height changes), N2 (focus), N1
  (long-press at 844×390, 667×375, 390×844), N4 (real toast, four sizes).
- `tests/e2e-transition.js`: 137 → 141 checks (section "N5").
- Against the branch before this round (`rep/head`, 2a671e0): e2e-overlays 127 passed / 15 failed (gate-7 rows at
  844×390 and 667×375, brief/goal at 390×844, tools at 667×375 and 360×640, brief at 1280×720, rotation back
  upright, three N7 checks, N2, four N1 checks); e2e-transition 138 / 3 (the N5 section). Logs:
  `rep/ov-on-head.log`, `rep/tr-on-head.log`.
- Against master's build: e2e-overlays 108 passed / 34 failed (`rep/ov-on-master.log`). The N7 and N2 checks pass
  on master, which neither scrolls the panel nor hides the bubble; they guard code that this branch added.

### Still left

- 1024×768, last step of mos-3: unchanged, the bubble lies on the star goals and reaches into the last table row
  (5480 px²). 1280×720, mos-3 steps 1 and 2: it covers about 3500 px² of the table. The other free places are on
  pins the player has to wire.
- 网表 steps on phones: the panel fills the tab, so the bubble lies on its lower part (unchanged).
- Phones on their side, 真值表 steps of mos-1 and add-1: the docked bubble is at the top of the column, and the
  end of the goal box is behind it; the table is fully visible.
- 667×375, gate-7 step 1: all 8 rows show, but they are 23 px high for that step. Smaller windows than that are
  not covered by a test.
- Tutorial texts in `src/levels/*.js` still use position words; level files belong to another group.

### Full test set of this round

One run on the code of commit 03f6806 (log `rep/full-repair.log`); every suite passed on the first run. The load
(1 min) was 6.1 at the start and fell to 3.5; other agents were still working on the machine.

| suite | result | load at start |
|---|---|---|
| `node build.js` | built, 693.3 KiB | 6.1 |
| `node --test tests/` | 218 / 218 | 6.1 |
| `tests/e2e.js` | 373 / 373 | 4.9 |
| `tests/e2e-dialogue.js` | 222 / 222 | 6.7 |
| `tests/e2e-hints-gate.js` | 586 / 586 | 6.4 |
| `tests/e2e-hints-ui.js` | 370 / 370 | 5.9 |
| `tests/e2e-portraits.js` | 65 / 65 | 5.5 |
| `tests/e2e-textpack.js` | 191 / 191 | 5.2 |
| `tests/e2e-transition.js` | 141 / 141 | 4.4 |
| `tests/e2e-overlays.js` | 142 / 142 | 3.4 |

Earlier in the round, at load 17, the O-2 check "hidden on every frame of the run" saw only 4 frames of the run
and failed its own minimum of 5; the minimum is now 3.
