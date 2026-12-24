# v1.1 f5-small: the integration failure and round 4's small leftovers

Branch `v11-f5-small`, from the integration build 0a7a1a5. Scratch files (scripts, logs, screenshots, the 0a7a1a5
build used for the "fails before" runs): `/home/user/spice-stage/v11/fix-out/f5/small/` (`base/` is a `git archive`
of 0a7a1a5, built there).

| Item | Result | Where | Regression check (run against the 0a7a1a5 build) |
|---|---|---|---|
| INT-1 | fixed | `src/editor.js` `_focusScale`; `src/style.css` (`.goal-chip` in a short split window); `tests/e2e-hints-gate.js` `goalChipClear` | `goalChipClear`: 4 of 199 checks fail on 0a7a1a5; `e2e-board --only=f5`: 2 more |
| HN-8 | fixed | `tests/e2e-hints-gate.js` `pinnedRows` | `fontprobe.js` (scratch): 7 of 96 stale answers before, 0 of 96 after |
| KR-1 | fixed | `src/ui.js` `hintNextKey` | `e2e-keyboard --only=kr`: 10 of 36 fail on 0a7a1a5 (KR-1 and KR-2 together) |
| KR-2 | fixed | `src/ui.js` `hintNextKey` | same section |
| BR-1 | fixed | `src/editor.js` `_applyFocus`, `_layout`, `focusParts` | `e2e-board --only=f5`: 11 of 46 fail on 0a7a1a5 (BR-1, BR-3, INT-1) |
| BR-2 | fixed in the repair round (see the end) | `src/ui.js` `PalDrag.place`, `PalDrag.finish` | `e2e-board --only=rr`: 2 of 37 fail on 0a7a1a5 |
| BR-3 | fixed | `src/style.css` (landscape rail, `max-height:372px`) | same part `f5` |
| OR-1 | fixed down to a 358 px tall window; partly below that (see the item) | `src/ui.js` `tutDockPlace` (`denseRows`) | `e2e-overlays` sections "f5 OR-1", "f5 OR-3": 8 of 38 fail on 0a7a1a5 |
| OR-3 | fixed | `src/ui.js` `tutDockPlace`; `src/style.css` (small upright phone block) | same sections |
| AV-1 | fixed | `src/artpack.js` (the slot row in the 立绘 section) | `e2e-artpack --only=repair2`: 1 of 5 new checks fails on 0a7a1a5 |

## INT-1: the 目标 chip on switch A1 at 1024×600 (add-3)

**Cause.** Neither branch alone: at 1024×600 the canvas is 269 px tall and the whole board fits at scale 0.402, which
shows chip pins 16 px apart, under the 19 px at which the editor wants its close-up. The close-up's lower limit
(pins 20 px apart, "the view then pans up and down") made the board 300 px tall in a 269 px canvas, so the first row
of switches moved up under the chip. That was already so for a part placed from the 零件栏 before round 4;
r4-board's repair made `load()` start the same close-up for a circuit that arrives with parts, which is what
`goalChipClear` does (`setCircuit` with the solution). r4-hints' longer goal is not the cause: at the whole-board
scale the one-line chip ends 9 px above A1.

**Fix (editor).** `_focusScale`: where the board's height is what limits it (the canvas is short, not narrow) and the
UI has chips on the canvas (`insets` set), the close-up never goes past the height. On such a canvas that means no
close-up at all: showing less of the board's width wins nothing there. Phones are unchanged (not so for short upright phones: corrected in the repair round, NP-1): upright they are
limited by their width; on their side they have no chips on the canvas (`syncInsets` passes none) and keep the 20 px
floor. Measured (`chip.js` in the scratch folder, add-3 with its solution):

| Window | 0a7a1a5 | now |
|---|---|---|
| 1024×600 | scale 0.5, close-up, chip covers A1 | scale 0.402, whole board, nothing covered |
| 1100×560 | scale 0.5, covers A1, S2, X2 | scale 0.335, nothing covered |
| 1024×768, 390×844, 360×740 | nothing covered | the same views, nothing covered |
| 900×600 | covers A1, S2, X2 | covers A1 (the chip takes two lines there) |
| 820×600 | covers A1, B1, X2 | covers A1, S2, X2 (two lines; the canvas is 209 px tall) |

**Fix (chip).** The r4-hints re-verifier's NP-7: in DejaVu Sans the chip wrapped at 1024 px (628 px wide against a
612 px limit) and its second line covered A1 and S2. In the split layout with a window up to 640 px tall the chip is
now 12 px text with 5/9 px padding (`src/style.css`, after the split-layout block). add-3's goal is then one line in
both fonts at 1024×600: 536 px in Inter, 580 px in DejaVu Sans (limit 612), 31 px tall. The goal text was not
changed, so no level file, `tests/levels.test.js` or `tests/hints-steps.test.js` changed.

**Test.** `goalChipClear` now measures two frames after `setCircuit`. The UI tells the editor where the chips are
from a ResizeObserver, which runs before the first paint; read in the same task as `setCircuit`, the editor's view
is one that is never painted (it still has no insets and starts the close-up, which the first `setInsets` takes
back). The check fails on 0a7a1a5 with the wait as well. New checks: at 1024×600 with the chip forced to DejaVu
Sans the chip is one line and covers nothing (skipped with a SKIP line where that font is missing), and the board
that arrives with parts is not in the close-up. `tests/e2e-board.js` part `f5`: two parts placed from the 零件栏 at
1024×600 do not change the view, every switch and lamp is in the canvas and none is under the chip.

Screenshots looked at: `shots/int1-base-dejavu-1024x600.png` (0a7a1a5: two-line chip on A1, the board cut at the
top) and `shots/int1-fix-dejavu-1024x600.png` (one line, whole board, A1 clear).

**Left.** 900×600 and 820×600 still have a two-line chip on a switch; they did on master too, and no suite checks
them. The whole-board view at 1024×600 leaves the bottom switch (B0) close to the status line, as on master.

## HN-8: the pinned-font check asked for the fonts before a layout

`pinnedRows` reads `getBoundingClientRect()` of every pinned element in the same `evaluate` that sets the inline
font, then waits one animation frame, before `CSS.getPlatformFontsForNode`. `fontprobe.js` (page font forced to
DejaVu Sans, goal panel and chip of the 16 levels at 1024×768, three passes): asked at once, 7 of 96 answers still
named DejaVu Sans; after the layout and the frame, 0 of 96.

## KR-1, KR-2: the hint card's key guard (`hintNextKey`)

- The first keydown of a press decides whether the press counts (`hintKeyEaten`); repeated keydowns no longer
  touch that decision. A Space held past the key-repeat delay on 「看第 k 条提示」 reveals one hint when it is let
  go; a held Enter reveals one on its first keydown (its repeats are always cancelled).
- A repeated keydown whose press did not begin on the reveal button (`hintKeyDown` does not match: a key held on
  「提示」, the focus arriving mid-press) is ignored together with its keyup. This keeps round 4's N-1.
- Every ignored keydown restarts the 400 ms, so only a press after 400 ms without one reveals: 2, 6 or 10 quick
  presses on 「提示」 reveal nothing.
- Mouse clicks and taps are not delayed (checked).
- Tests: `tests/e2e-keyboard.js`, new section, `--only=kr` runs it alone (36 checks). On 0a7a1a5 ten fail: Space
  held 700 ms, 1.5 s, and 900 ms after Tab reveal 0; six and ten quick presses reveal 1 or 2.
- `docs/CONTRACT.md` §11 (hint keys) rewritten for the new rule.

## BR-1: the close-up after a rotation

- `_applyFocus`: when the canvas needs no close-up, the whole board shows and the wish (`_wantFocus`) is kept.
- `_layout`: a wish waits while the canvas needs no close-up (it used to be dropped on the first layout), and ends
  when the player has zoomed or panned by hand. A close-up panned by an edge drag (repair N4) that returned to the
  whole board on a rotation leaves the wish too.
- `focusParts`: a part placed where no close-up is needed (the phone on its side) leaves the wish, so the close-up
  starts when the phone is turned upright. This goes one step past the item, for the same reason.
- `fit()` (「适配」), `setHighlight` on the board (a tutorial ring), a new empty level and the player's own zoom end
  the wish, as before.
- Measured at 390×844, add-3 with an FA: scale 0.600 and close-up; 844×390 0.492 whole board; back 0.600 and
  close-up, 引脚 24 px apart (0a7a1a5: 0.364, 14.6 px).
- `docs/CONTRACT.md` §7 "View" has the rule.

## BR-2: not changed, patch ready

The click-or-drag decision is in `PalDrag.finish` in `src/ui.js`. This group's part of `ui.js` is the hint key
guard, the tutorial placement and the chip row only, so the change was not made on the branch. The fix and its
check are in the scratch folder, tested on a copy of this branch:

- `br2-ui.patch` (3 lines): `PalDrag.place` remembers that the ghost was over the board (`d.wasOver`);
  `PalDrag.finish` counts a release on the starting button as a click only when it never was.
- `br2-test.patch` for `tests/e2e-board.js` (part `rr`, "Repair N1 desktop"): the existing check "a drag that comes
  back to its button places one part" dragged 90 px down, which is over the board at 1440×900, so it asserts the
  behaviour BR-2 removes. The patch makes that drag stay inside the 零件栏 and adds: carried over the board and back
  onto the button places nothing; released over the board still places the part.
- With both patches `e2e-board --only=rr` gives 37 passed; with the test patch on this branch's build 2 of 37 fail.

## BR-3: six parts in the landscape rail

`@media (max-height:372px)` instead of 370: six buttons need 306 px (6 × 46 + 5 × 4 + 10) and the rail is the
window height less 67 px. Checked at 800 px wide and heights 360, 368, 370–375 and 390 on gate-6 (six parts) and
gate-7 (seven): nothing is cut off and nothing scrolls; gate-6 has two columns up to 372 px and one from 373 px.
On 0a7a1a5 the rail overflows by 2 px at 371 and by 1 px at 372.

## OR-1, OR-3: the tutorial's compact 真值表 and the bubble's buttons

- `tutDockPlace` has one function for the compact rows (`denseRows`). It runs when the dock is decided, and again
  when only the window's height changed while the bubble is docked at the 真值表 (`T.dock.vh`). The second case
  does not scroll the panel (round 4's N7 stays: a check scrolls to the brief, changes the height, and the panel
  stays at 0).
- On a height change the table is compact only while its usual rows do not fit beside the bubble, wherever the
  panel is scrolled to. gate-7 step 1 at 390×844 (`n7.js`): usual rows (33 px) at 844 and 780, compact 24 px rows
  at 390×500, usual rows again back at 844. On 0a7a1a5 the rows stayed 33 px at 390×500. Three checks for this were
  added to the N7 section.
- Rows are 24 to 30 px (was 22 to 30). To make eight 24 px rows fit at 740×360 the compact table sits 6 px under
  the bubble instead of 10.
- 360×640: the bubble's buttons are 40 px again (the 34 px rule was taken out of the small-upright-phone block).
  The 42 tutorial steps at that size still pass "never covers the 零件栏 or the toolbar". On a phone on its side
  the buttons stay 34 px; the item asks for 360×640 only.

Measured on gate-7 step 1 (rows on screen and clear of the bubble / row height):

| Window | 0a7a1a5 | now |
|---|---|---|
| 844×390 | 8 of 8, 26 px | 8 of 8, 27 px |
| 844×360 (a 30 px bar) | 7 of 8, 26 px | 8 of 8, 24 px |
| 844×340 (a 50 px bar) | 6 of 8, 26 px | 7 of 8, 24 px |
| 667×375 | 8 of 8, 24 px | 8 of 8, 25 px |
| 667×360 | 7 of 8, 24 px | 8 of 8, 24 px |
| 667×325 (50 px) | 6 of 8, 24 px | 6 of 8, 24 px |
| 740×360 | 8 of 8, 22.7 px | 8 of 8, 24 px |
| 740×310 (50 px) | 6 of 8, 22.7 px | 6 of 8, 24 px |

**Partly.** The two wishes pull against each other. Eight 24 px rows, the table's head (42 px) and the one-line
bubble need a window about 358 px tall. In a lower window the rows stay 24 px and the table scrolls in its panel
(checked: there is more to scroll to). So the re-verifier's exact case, a 50 px bar on these three phones, still
shows 6 or 7 of 8 rows; showing all 8 there would need rows of 18 to 21 px on a step that asks for a tap on a row.
A tap on row 5 of the compact table selects it at all three sizes (checked).

Screenshots looked at: `shots/or1-base-740x310.png` (0a7a1a5: six rows), `shots/or1-fix-740x360.png` (eight 24 px
rows under the one-line bubble), `shots/or3-fix-360x640-mos-2.png` (the bubble between the board and the toolbar,
40 px buttons).

## AV-1: 恢复内置 on a row that reads 内置

`src/artpack.js`, the slot row: 恢复内置 is offered when the slot has a stored picture (also a dead one), or a stored
镜像 while the slot shows the build's picture. A 镜像-only entry whose build picture cannot be decoded resolves to
the built-in drawing: the row reads 内置 and now has no 恢复内置. The entry stays in storage (it has no effect) and
「恢复全部内置」 removes it; nothing is deleted behind the player's back. `tests/e2e-artpack.js` (`repair2`, the build
with an undecodable `art/xiaofu.png`): five checks, one fails on 0a7a1a5. `docs/CONTRACT.md` §12 has the rule.

## Tests

Full set at 3bac44e (the last code commit; the commit after it only adds this table), after `node build.js`, one
suite after the other (`fix-out/f5/small/run-all.sh`, logs in `fix-out/f5/small/logs/full-2/`). Other agents were
using the machine; the load is the 1-minute average when each suite started. Nothing failed, so nothing was run
again.

| Suite | Result | At 0a7a1a5 | Load |
|---|---|---|---|
| `node --test tests/` | 296 pass, 0 fail | 296 | 11.0 |
| `tests/e2e.js` | 537 / 0 | 537 | 12.8 |
| `tests/e2e-dialogue.js` | 270 / 0 | 270 | 17.0 |
| `tests/e2e-hints-gate.js` | 1524 / 0 | 1520 of 1521 | 15.2 |
| `tests/e2e-hints-ui.js` | 404 / 0 | 404 | 10.9 |
| `tests/e2e-keyboard.js` | 122 / 0 | 87 | 7.4 |
| `tests/e2e-portraits.js` | 65 / 0 | 65 | 5.5 |
| `tests/e2e-textpack.js` | 207 / 0 | 207 | 5.5 |
| `tests/e2e-transition.js` | 143 / 0 | 143 | 4.4 |
| `tests/e2e-artpack.js` | 305 / 0 | 300 | 6.0 |
| `tests/e2e-board.js` | 234 / 0 | 188 | 5.7 |
| `tests/e2e-overlays.js` | 183 / 0 | 142 | 5.0 |

New checks against the 0a7a1a5 build (`fix-out/f5/small/base/`, `SPICE_DIST=…`, or the test file copied into that
tree for the art-pack suite, which builds its own pages): hints-gate goal chip part 4 of 199 fail; keyboard
`--only=kr` 10 of 36; board `--only=f5` 11 of 46; overlays f5 sections 8 of 38; artpack `--only=repair2` 1 of 50.

## Repair round

After the adversarial verifier's report (its scripts and logs: `fix-out/f5/verify-small/`). Scratch files of this
round: `fix-out/f5/small/repair/` (`prev/` and `prevtree/` are the build of 49c97ab, the state the verifier saw;
`logs/`; the verifier's scripts copied and pointed at three builds: 0a7a1a5, 49c97ab, this branch).

| Item | Result | Where | Check (fails on) |
|---|---|---|---|
| BR-2 | fixed | `src/ui.js` `PalDrag.place`, `PalDrag.finish`; CONTRACT §8 (one sentence) | `e2e-board --only=rr`: 2 of 37 fail on 0a7a1a5 |
| OR-1 | still partly: not changed in this round (see below) | — | — |
| NP-1 (minor) | fixed | `src/editor.js` `setInsets`, `_focusScale`; `src/ui.js` `syncInsets` | `e2e-board --only=f5`: 3 checks fail on 49c97ab |
| NP-2 | fixed | `src/style.css` (the short split window rule, now up to 700 px tall) | `e2e-hints-gate` goal chip part: see "Tests" |
| NP-3 | fixed | `src/editor.js` `_wish`, `_layout` | `e2e-board --only=f5`: 2 checks fail on 49c97ab |
| NP-4 | fixed | `src/style.css` (small upright phone block) | `e2e-overlays`: 1 check fails on 49c97ab |
| NP-5 | fixed | `src/artpack.js` `refresh` | `e2e-artpack --only=repair2`: 1 of 52 fails on 49c97ab |
| NP-6 | kept, now written down | CONTRACT §7 "View" | — |
| NP-7 | nothing to change (load) | — | — |

### BR-2: a part carried over the board and back onto its button

The first round left this because `PalDrag` is not in this group's part of `src/ui.js`. The item belongs to this
group and cannot be fixed anywhere else (the click-or-drag decision is made only in `PalDrag.finish`), so the
3-line patch is now on the branch, in its own commit (580476e) so that it can be taken or dropped alone. The other
fixer's branch (v11-f5-result) changes `ui.js` only around lines 1938–2091; `PalDrag` is at 1360–1390.

- `PalDrag.place` remembers that the ghost was over the board (`d.wasOver`); `PalDrag.finish` counts a release on
  the starting button as a click only when it never was. A slip of a few pixels, or a drag that stays inside the
  零件栏, is still a click.
- `tests/e2e-board.js` part `rr`: the old check "a drag that comes back to its button places one part" dragged
  90 px down, which is over the board at 1440×900: it asserted what BR-2 removes. It now stays inside the 零件栏;
  two new checks (carried over the board and back: nothing placed; released over the board: placed).
- CONTRACT §8's sentence on the 零件栏 says so (§8 is not this group's section either; one sentence).

### NP-1: short upright phones had lost the close-up

INT-1's rule ("no close-up past the canvas height where the height limits the board and chips lie on the canvas")
also caught upright phones with a short canvas (390×520, 360×500, 320×480): the whole board with pins 13 px apart.
The earlier claim in these notes and in CONTRACT §7 that phones are unchanged was wrong for them.

- The canvas size cannot tell the two cases apart (the split layout's canvas at 820×600 is 428 px wide, a phone's
  is 376), so the UI says it: `syncInsets` passes `side: true` in the split and the wide layout (`layoutMode()`
  is not `tabs`), and `_focusScale` applies INT-1's rule only then.
- Measured with the verifier's `phones.js` (add-3 and gate-6 with their solutions, 15 sizes from 320×480 to
  819×900): every size is as on 0a7a1a5 again, except 540×720 (NP-6). `int1.js` (25 window sizes, Inter and
  DejaVu Sans): 1024×600 and the other split sizes are as after the first round.
- `tests/e2e-board.js` part `f5`: 390×520 and 360×500 (add-3) and 320×480 (gate-6) show the close-up at scale 0.5.

### NP-2: the goal chip in DejaVu Sans at 1024×641–660

The smaller chip (12 px text) stopped at a window height of 640 px; in DejaVu Sans the chip wrapped onto A1 just
above that. The rule now reaches 700 px. Measured: one line and nothing covered at 1024×600, 640, 641, 660, 680
and 700 in both fonts; from 701 px the chip is the usual size, two lines in DejaVu Sans, and clear of the
switches (as on 0a7a1a5). `goalChipClear` checks 1024×600, 641, 660 and 700 in DejaVu Sans.

### NP-3: the kept close-up on an emptied board

The wish for a close-up (BR-1) is kept only while the player has parts on the board (`_wish`; `_layout` drops a
wish when there are none). 390×844: place an FA, clear the circuit, turn to landscape and back: the whole board
(0.364), as on 0a7a1a5; the next part placed zooms in again. The same after placing and clearing at 1440×900 and
making the window 390×844.

### NP-4: the bubble on the toolbar at 320×568

The 40 px buttons stay for upright phones from 340 px wide; narrower ones (320×568) keep 34 px, as before round
5. With the verifier's `tut2.js` (all 43 steps, 「下一步」 tapped): at 320×568 the overlaps are the same three as on
0a7a1a5 (mos-1 step 3 and gate-1 step 7 on 「提示」/「运行测试」, gate-7 step 2 on the 零件栏; they are not new), and
the two that the 40 px buttons added (mos-1 step 4, mos-2 step 5) are gone. At 340×568, 340×600 and 349×640 the
40 px buttons add no overlap over 0a7a1a5. `tests/e2e-overlays.js` walks the steps at 320×568 too (it does what
each step asks, so it meets a few more touching steps than `tut2.js`, on every build) and checks those two steps.
320×568 has no room to spare for the bubble; the pre-existing overlaps there are not part of this round.

### NP-5: 「恢复全部内置」 with nothing to restore

The button shows only while at least one row offers 恢复内置. A leftover 镜像 entry for a dead build picture stays
in storage without effect (nothing is deleted behind the player's back); a 恢复全部内置 pressed for other rows
removes it.

### NP-6: 540×720 opens a level that arrives with parts in the close-up

Kept. At 540×720 the whole board leaves the 引脚 18.5 px apart, under the 19 px at which the editor wants the
close-up; a part placed from the 零件栏 gets it there on 0a7a1a5 too. A saved circuit did not, only because the
wish was dropped on a first layout made before the chips were known; since BR-1 the wish waits. CONTRACT §7 now
says so.

### OR-1: still partly, and why nothing more was done

The item's own request is met (the row height is worked out again on a height change, the panel is not scrolled).
What is left is the verifier's exact case, a 50 px bar on the three phones: 844×340 shows 7 of 8 rows, 667×325
and 740×310 show 6 of 8. The room at 740×310, read off the verifier's screenshot: the level head ends at about 52 px, the two-line bubble
at 110 px, the table starts at 116 px and has about 186 px; its two head rows take 42 px and eight 24 px rows
195 px. That is about 50 px short (667×325: about 35; 844×340: about 18). The bubble cannot go on the level head (the tabs must stay
reachable) and cannot get lower than its two lines of text. Taking one of the table's two head rows away would
win 21 px: enough for 844×340 only, at the price of a table that does not say which Y is 期望 and which 实际.
So all 8 rows at these sizes need rows of 18 to 21 px, which OR-3 forbids. The table scrolls in its panel, and
the step asks for a tap on any row. If 8 visible rows matter more than 24 px rows below a 358 px window, the
change is one number: the lower limit in `denseRows` (`clamp(…, 24, 30)`).

### INT-1: sizes no suite checks

Unchanged from the first round, as the verifier lists them: 900×600 (two-line chip on A1), 820×600 (two-line
chip; add-3 A1, S2 and X2; gate-6 and add-2 are in the close-up there as on 0a7a1a5), 1199×520, 1024×501 and
960×540 (the canvas is too short for the board to move clear of the chips: the editor ignores the insets when
they would cost more than a fifth of the board's size).

### Tests

Full set at a4fee0c (the last code commit of this round; the commit after it only adds this section), after
`node build.js`, one suite after the other and nothing else of mine running (`fix-out/f5/small/run-all.sh r2`,
logs in `fix-out/f5/small/logs/full-r2/`). The load is the 1-minute average when each suite started. Nothing
failed, so nothing was run again. A first full run at f7d3aa0 (before the NP-4 width went from 350 to 340 px;
`logs/full-r1/`, load 2.8 to 8.1) gave the same counts.

| Suite | Result | After round 1 (49c97ab) | Load |
|---|---|---|---|
| `node --test tests/` | 296 pass, 0 fail | 296 | 2.2 |
| `tests/e2e.js` | 537 / 0 | 537 | 2.4 |
| `tests/e2e-dialogue.js` | 270 / 0 | 270 | 3.4 |
| `tests/e2e-hints-gate.js` | 1533 / 0 | 1524 | 3.6 |
| `tests/e2e-hints-ui.js` | 404 / 0 | 404 | 2.8 |
| `tests/e2e-keyboard.js` | 122 / 0 | 122 | 2.8 |
| `tests/e2e-portraits.js` | 65 / 0 | 65 | 3.7 |
| `tests/e2e-textpack.js` | 207 / 0 | 207 | 3.5 |
| `tests/e2e-transition.js` | 143 / 0 | 143 | 4.6 |
| `tests/e2e-artpack.js` | 307 / 0 | 305 | 4.1 |
| `tests/e2e-board.js` | 248 / 0 | 234 | 4.3 |
| `tests/e2e-overlays.js` | 184 / 0 | 183 | 2.3 |

The new checks against older builds (`SPICE_DIST=…`; for the art-pack suite the test file copied into the tree):

- 0a7a1a5 (`fix-out/f5/small/base/`): `e2e-board --only=rr` 35 pass, 2 fail (the two BR-2 checks).
- 49c97ab (`fix-out/f5/small/repair/prevtree/`): `e2e-board --only=f5` 53 pass, 5 fail (three NP-1, two NP-3);
  `e2e-hints-gate` 5 of 1533 fail (NP-2: 1024×641 and 660 two lines and A1 covered, 1024×700 two lines);
  `e2e-overlays` 183 pass, 1 fail (NP-4); `e2e-artpack --only=repair2` 51 pass, 1 fail (NP-5).

Screenshots looked at: `repair/shots/np1-prev-390x520.png` (49c97ab: the whole board, small, under the 目标 chip)
and `repair/shots/np1-fix-390x520.png` (the close-up, as on 0a7a1a5); the verifier's `or1-fix-*-50.png` for the
OR-1 arithmetic.

NP-7 (two suites failed once under load in the verifier's first pass and passed alone): the three checks are in
code this branch does not touch; they passed in both full runs of this round.

