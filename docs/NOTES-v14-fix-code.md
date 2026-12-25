# v1.4 notes: review fixes, code side (fix-code)

Branch `v14-fix-code`, on top of the integration commit d30e0d6. Source: the playtest review
`out/review/REVIEW-v14.md` (items P2-4, P2-5, P2-6, P2-7, P3-8, P3-10, P3-11, P3-16). The level data, story text,
hints and the tests e2e-hints-ui / e2e-keyboard belong to the parallel fix-content agent and were not touched, with
one exception that the task gave me: the `signed: true` line in `src/levels/alu-7s2.js`.

No player-visible string was added or changed (`text/i18n/` is unchanged; `node tools/i18n.js export` writes the
same files).

## What was done

| Item | Change | Where |
|---|---|---|
| P2-4 | A **dense board** opens in the close-up while empty and keeps it during the tutorial; the view moves to the tutorial's target | `src/editor.js` (`_bankUnits`, `_dense`, `isDense`, `setHighlight(target, also)`, `showTarget`, `_applyFocus`, `_layout`, `load`, `_wish`), `src/ui.js` (`showStep`, `tutReveal`, the bubble's 「适配视图」 button) |
| P2-5 | 按数: the fail message has one sentence a wrong group, in the table's form | `src/ui.js` (`failDetail`, the switch re-words a message that is on screen) |
| P2-6 | A level's `.SUBCKT` name is never a part type: `ALU_1`, `ALU_4` | `src/logic.js` (`subcktName`) |
| P2-7 | Each half of 按数 / 按位 is pressed in a 46×44 px box on touch; it looks as before | `src/styles/truth.css` |
| P3-8 | `signed: true` on a group: two's complement in 按数, on the board, in the status line and the fail message | `src/logic.js` (`SPICE.groupText`, `SPICE.groupNumber`), `src/ui.js` (`truthCols`, `colShow`), `src/editor.js` (`_groupMarks`), `src/levels/alu-7s2.js` |
| P3-10 | The 「已入库」 badge lands below the 目标 chip when it would touch it | `src/transition.js` (`opts.avoid`), `src/ui.js` (`playTransition`) |
| P3-11 | The 网表 gutter is measured when the field gets a width (its tab is opened), not only on typing | `src/ui.js` (`gutterHeights`) |
| P3-16 | A tutorial bubble without a target, read on the 任务 tab, goes to the bottom of the screen | `src/ui.js` (`placeTutorial`) |

All of it is written down in `docs/CONTRACT.md`: §4 (the `.SUBCKT` name), §7 'Dense boards' and 'Numbers on the
board', §8 (the groups schema with `signed`, the fail message, the switch on touch, the netlist gutter, the badge,
the tutorial bubble).

## Decisions

1. **Dense = under 22 px, measured on the level's own switches and lamps.** `isDense()`: a close-up is to be had on
   this canvas, and the whole-board view would show two switches (or two lamps) of one column closer than 22 CSS px.
   On a 390×844 phone that is a distance of 60 units or less. It is true for 16 of the 19 tier-4 boards (all with a
   40-unit bank, and alu-2s1, alu-5, alu-6, alu-6s1 through their 50- and 60-unit rows) and false for alu-1s2, alu-4,
   alu-4s1 and for every level of tiers 1–3 (their switches and lamps are 100 units or more apart). Nothing is dense
   on a desktop or on a phone held on its side. So v1.1's rule "an empty board is shown whole" holds for all 46
   levels of v1.3, checked level by level in `e2e-v14-board.js --only=z`.
2. **The tutorial keeps the close-up only on dense boards.** On every other board `setHighlight` shows the whole
   board, as since v1.1, so the tutorials of tiers 1–3 look as they did. The review's other option ("close-up during
   any guided tutorial that points at the board") would have changed the shipped tutorials of tiers 1–3 on phones,
   which e2e-hints-ui and e2e-dialogue check and which I was not to touch.
3. **Where the view goes.** The target is kept 44 units inside the view. ui.js also passes the two ends of the wire
   the step asks for; when both fit the view (630 units on a 390 px phone) both are shown, otherwise the target
   stands at the edge away from the other end, so the way to it is in sight and the edge tags (`‹ A0`, `S0 ›`) name
   the rest. On alu-1 at 390×844, with the four FAs where the 零件栏 puts them, the two pins of all 17 wire steps
   are in the view together, and two taps make each wire (measured by section z of the board suite: an FA's S pin
   stands at the left edge and the lamp's pin, 570 units away, is just inside the right edge). A part the player
   has moved far to the left can still leave a lamp out of view; then the edge tag names it and a wire dragged to
   the edge moves the view.
4. **`fit()` is unchanged**: 「适配」 shows the whole board, also on a dense one. The next part placed brings the
   close-up back, as on every level. The bubble's button for a target that was dragged out of sight now calls
   `showTarget()` (whole board, or on a dense board the close-up at the target); its label is still 「适配视图」.
5. **The fail message is built in ui.js, not in logic.js.** `rows[i].message` of `runLevel` is unchanged (unit
   tests, the netlist-free callers and 按位 use it). ui.js has the mode and the columns, so `failDetail` writes the
   sentence for 按数 with the existing key `run.outWrong` (`out` = the group's name, `want` / `got` = what the
   table's cells show). Added beyond the task: a group with every lamp open says 「输出 D 悬空：没有接到任何信号」
   once instead of once a bit (an empty alu-2 had five sentences); a group with only some bits open or X keeps the
   sentences per bit, since there is no number to show.
6. **`.SUBCKT` names**: only a name that is a LIB type changes, and it changes to the id with its dash as an
   underscore (`ALU_1`, `ALU_4`). All other names are what they were (`ALU2`, `GATE7S1`; the unit test compares every
   level with the old rule). The review's other idea, naming the subckt after the part the level unlocks
   (alu-1 → `ADD4`), was not taken: alu-6 would then be `.SUBCKT ALU1`, which is the collision again in the
   reviewer's reading, and a side level that uses the chip would show one name for two things on one screen.
   No test or text quoted `ALU1` / `ALU4` as a level's name.
7. **The switch on touch**: the buttons themselves are 44 px tall (so tests and assistive tools see the real box),
   the 34 px look is drawn by `::before`, and a negative margin of 5 px keeps the heading 34 px tall, as it was
   (section G of e2e-v14-truth.js, the 390 px layout checks, passes unchanged). With a mouse nothing changed.
8. **Signed groups**: `labels` are looked up by the unsigned value and win; a group of one bit is never signed;
   `getGroupMarks()[i].value` stays the unsigned number (the tests of the board use it), `text` is what is drawn.
   The minus sign is U+2212, as in the level's goal text. alu-7s2's goal still says 「A=1 时 N=1111」; the table now
   shows −1 in 按数 and 1111 in 按位, which fits it.
9. **The badge** only moves when it lands at the top of the board and would touch the 目标 chip (a phone held
   upright). Beside the 零件栏 buttons (desktop) it is where it was.

## Tests

New checks:
- `tests/engine-v14.test.js`: `.SUBCKT` names (no level's name is a part type, every other name is the old one).
- `tests/e2e-v14-truth.js` section **I**: the fail message for every wrong circuit and the empty board of alu-2,
  alu-2s1, alu-6, alu-7s2 at both sizes (按数, 按位, switching while the message is up, a run started in 按位), a
  level without groups; alu-7s2 signed (table, status line, live cell, brackets, label box); the switch's boxes on
  touch (size, presses at the corners reach the button, the look, the heading's height) and with a mouse.
- `tests/e2e-v14-board.js` section **z**: which of all 65 empty boards open in the close-up on a phone; 「适配」, a
  cleared board; the whole alu-1 tutorial by touch (24 steps: close-up, target in view, bubble off the target, both
  ends in view where they fit, wires made by two taps); a target dragged out of sight; the first bubble on the 任务
  tab (alu-1 and three more levels); add-1's tutorial still shows the whole board; desktop.
- `tests/e2e-v13-ui.js` section **U7**: gutter numbers against the wrapped lines without the field ever having the
  focus (390×844, 360×740, 1440×900; alu-2, alu-3, alu-7s1), and the `.SUBCKT` names in the panel.
- `tests/e2e-transition.js`: the badge against the 目标 chip, four screen sizes, both pairs that have a badge.

One existing check had to follow the new rule: `tests/e2e-board.js` B-4 ("on every level … the frame is inside the
canvas", every level with an empty board at four sizes). On the phone the 16 dense boards now open in the close-up,
which is wider than the canvas and uses its full height, as the close-up does on any level once a part is placed.
For those boards the check now asks that the 目标 chip and the status line lie on no switch, lamp, rail or number
label and that the frame's top and bottom are inside the canvas; for every other board it is what it was. One check
was added there (only tier-4 boards are in the close-up while empty, and only on the phone). In
`tests/e2e-v14-board.js` section h, the label of the phone's first pass reads 「as the board opens」 instead of
「whole board」 (alu-7's switches are 24.0 px apart there now, 14.6 px before); no expectation changed.

What was checked against the code without the fix: the badge check fails twice with `avoid` taken out of ui.js
(P3-10); on the review build `SPICE-v14-d30e0d6.html` a probe measured the switch at 46×32 px and the gutter at one
row a line with alu-2's wrapped ADD4 line (P2-7, P3-11), and the review's own logs give the old view (scale 0.364,
not focused) and the old fail message. The other new checks were not run against the old build.

## Results on the final code

Suites run one at a time, on `dist/SPICE-MVP.html` built from this branch.

| Check | Result |
|---|---|
| `node --test tests/` | 537 passed, 0 failed |
| `node build.js` | built |
| `node tools/check-text.js` | 0 errors, 0 warnings |
| `node tools/i18n.js export` | no file changed |
| `e2e-v14-truth.js` | 693 passed, 0 failed |
| `e2e-v14-board.js` | 213 passed, 3 failed: the three known ones, alu-7's layout (below) |
| `e2e-v13-ui.js` | 139 passed, 0 failed |
| `e2e-overlays.js` | 184 passed, 0 failed |
| `e2e-transition.js` | 171 passed, 0 failed |
| `e2e-i18n.js` | 369 passed, 0 failed |
| `e2e-lastrow.js` | 1784 passed, 0 failed |
| `e2e.js` | 993 passed, 0 failed |
| `e2e-board.js` | 252 passed, 0 failed (after the B-4 change above; 247 passed, 1 failed before it) |
| `e2e-dialogue.js` | 254 passed, 0 failed |
| `e2e-flow.js` | 151 passed, 0 failed |
| `e2e-hints-ui.js` (not mine to edit) | 1053 passed, 5 failed |
| `e2e-keyboard.js` (not mine to edit) | 121 passed, 1 failed |

e2e-v14-truth, e2e-v14-board, e2e-v13-ui, e2e-lastrow, e2e.js, e2e-overlays, e2e-transition, e2e-i18n and e2e-board ran
on the last source. e2e-dialogue, e2e-flow, e2e-hints-ui and e2e-keyboard ran once, before the last change to
`tests/e2e-board.js` only (no source change after them).

The failures that are left, none from this branch:
- `e2e-v14-board.js` (3): 「A3 (top of its bank) keeps its full box upwards」 on the desktop and on the phone, and
  「alu-7 (whole board): 4 bracket(s) clear of everything」 (`A` label on `IN:F0`). All three are alu-7's real layout,
  F0 40 units above A3 (review P2-1), which fix-content is changing.
- `e2e-hints-ui.js` (5): 「alu-1 / alu-2 / alu-3 / alu-5 / alu-7: the card is fully shown within 2.0 s」. The timing is
  inside the limit (card fully shown at 1.51–1.59 s); the check also expects as many stepped rows as the level has
  tests (512, 256, 256, 64, 1024) and a long table steps its 16 shown rows. An expectation of that suite.
- `e2e-keyboard.js` (1): 「which matches the tiers」 lists three tiers and the game has four (运算器).

Not run: e2e-hints-gate, e2e-side, e2e-artpack, e2e-textpack, e2e-portraits.

## Left open

- `e2e-v14-board.js`: three checks fail on alu-7's real layout (F0 40 units above A3: review P2-1). They failed
  before this branch and are fix-content's to repair; nothing here touches them.
- Outside the tutorial nothing moves the view for the player: on a phone the close-up shows 630 of the board's 1000
  units, so wiring a switch to a part on the right, or a part on the left to a lamp, still takes a view drag or a
  wire dragged to the edge (the wiring-load numbers of section s are what they were: alu-7 65 moves, alu-5 57).
- The 22 px threshold is exact: a board with rows 60 units apart is dense at 390 px wide (21.8 px) and not at
  400 px (22.4 px). Both views work; the difference is only which one an empty board opens in.
- 按位 keeps the old wording, one sentence a bit, as the task asked. The review's alternative (「输出 D 应为 0010，
  实际为 0001」) would be a small change in `failDetail`.
- P3-9 (the fail message does not say that a hidden failing row was added to the table) is not in this branch.
