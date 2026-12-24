# NOTES — fix round 2, fixer "logic"

Working copy: `/home/user/spice-stage/fix2/logic`. Scratch scripts and screenshots: `scratch/` there
(`scratch/place.js` places parts from the 零件栏 by click/tap at 1440×900, 390×844 touch and 844×390 touch and
prints clearances; `scratch/wired.js` also wires them with real pointer input; `scratch/moved-locked.js`;
screenshots `scratch/shots/before-*.png` and `after-*.png`).

Files changed: `src/logic.js`, `src/editor.js` (only the `SPICE.autoPlace` call in `addComponent`),
`src/levels/mos-4.js` (one tutorial sentence), `tests/logic.test.js`, `docs/CONTRACT.md`.
`tests/e2e.js` is unchanged (it does not depend on where auto-placed parts land).

Final checks in the working copy: `node --test tests/` 135 pass, 0 fail; `node build.js` ok;
`node tests/e2e.js` PASSED: 265 checks passed, 0 failed.

## The four auto-placement bugs (one root cause, one fix)

| bug | reproduced on the current build | after the fix |
|---|---|---|
| design-gate-a:B1 (chain packed right to left) | yes. gate-4 NOT, NOT, NAND → X1 (500,300), X2 (500,400), X3 (400,300); gate-2 second part under the first | X1 (320,300), X2 (500,300), X3 (680,300); all 5 wires drawn by mouse and by touch run left to right |
| design-gate-b:B1 (pins interleave) | yes. gate-5, three NAND: footprints overlap by 20 units, pins of different parts 28 units apart | pins of different parts ≥ 60 units apart (63 measured), bodies ≥ 100 |
| design-adder:ADD-B2 (FA/MAJ overlap) | yes. FA+FA and MAJ+MAJ bodies overlap by 20 units, HA+FA touch (gap 0) | FA (320,300), FA (500,300): bodies 108 apart, pins ≥ 60 |
| design-mos:B1 (transistors too close) | yes. mos-4 PMOS (500,300), NMOS (500,400): facing drains 20 units apart; mos-5 cluster around the centre | PMOS (320,200), NMOS (320,400): facing drains 120 apart; mos-5 P, P, N, N → (320,200) (460,200) (320,400) (460,400) |

Same numbers at 1440×900, 390×844 touch and 844×390 touch (placement is in world units; the view scale
differs: 0.73 / 0.364 / 0.492).

**Root cause.** `autoPlace` treated every part as a point: it took the grid spot nearest the board centre
that was ≥ 90 units from every other part centre, and ignored `type`. A 2-input gate is 120 units from
input pin to output pin, FA/MAJ are 120 tall, a transistor's D and S stick out 40 above and below. And
"nearest the centre" has no direction: the third part went left of the first.

**Fix (`src/logic.js`).**
- `SPICE.partGeom(type)` (new, exported): body box, pin offsets and `rect` (body plus pins) of every part
  type. logic.js loads before editor.js and must run under Node, so it keeps its own table (`SYMBOLS` +
  `chipSymbol`) with the editor's numbers (`baseGeom` / `chipGeom` in editor.js). A unit test loads
  editor.js under Node and compares the two for every `SPICE.LIB` type, so they cannot drift apart silently.
- `SPICE.autoPlace(level, playerCircuit, type, onBoard?)`, one rule for all types:
  1. a spot is free when the new footprint keeps 60 units of clear space (across or up/down) from every
     footprint on the board (fixed IO, rails, locked parts, player parts);
  2. reading order: along a row from x = 320 to the right, then the next row;
  3. rows nearest the type's home row first, below before above; home = 300, PMOS 200 (VDD side),
     NMOS 400 (GND side);
  4. footprint ≥ 20 units inside the board, 60 units clear of the IO pins' columns, and between the rails;
  5. crowded board: spots left of 320 → 40 units of clear space → the rest of the board (60, then 40) →
     20 units → the roomiest spot. Always on the 20 grid, deterministic, never throws.
  Capacity at full spacing: 15 two-input gates (3 columns × 5 rows), 9 FA/MAJ, 8 transistors of one kind
  between the rails (more than any level's reference solution needs).
- `src/editor.js` call site: `addComponent` now passes its live parts as `onBoard`. Without it autoPlace
  used the level position of locked parts, although the player may move them. Checked in the browser:
  mos-2, drag the locked R0 onto (320,400), click NMOS → M1 lands at (440,400), not on top of R0.
- `parseNetlist` uses the same function for new netlist lines (unchanged call).

**Decisions worth knowing.**
- The first part no longer lands in the board centre but at the left of the middle row (320,300), so that
  three gates in a row are centred on the board (320/500/680) and a chain grows toward the outputs.
- Review finding R10 ("second part below the first") is superseded for gates: the second part goes to the
  right of the first. Its intent (PMOS near VDD over NMOS near GND, no part above the earlier one) is kept
  by the home rows. The R10 unit test was rewritten.
- Parallel branches placed in a row (gate-4: NOT, NOT, then NAND) still need one wire that passes the first
  NOT (B → X2.A). A placer cannot know whether the player builds a chain or two branches; the wires now all
  run left to right and nothing overlaps. Screenshot `scratch/shots/after-wired-desk-gate-4-NOTNOTNAND.png`.

**Tests (`tests/logic.test.js`).** New suites "partGeom: logic.js and the editor use the same symbol sizes"
and "autoPlace: footprint-aware, reading order" (one test per bug id, plus locked/moved parts, crowded
board, parseNetlist); the old "≥ 90 from every other comp" test and the R10 test were rewritten. With the
original `src/logic.js` put back, 13 tests fail (the 10 placement/geometry tests and the 3 wording tests);
with the fix all 135 pass.

**Level text.** `src/levels/mos-4.js`, tutorial step 3: "先把两只管子上下拉开一点" was a workaround for this bug
and is no longer true (the two transistors land 200 units apart). New text:
`零件也能挪：按住零件本身（不是引脚）拖动，想放哪就放哪。再想想：谁接 VDD，谁接 GND，栅极接谁？`
(still the only place that teaches dragging parts; target and `until` unchanged).

## design-gate-a:B4 — run-time conflict message said 网络

- Reproduced: gate-2, two NOT outputs wired to Y, 「运行测试」 → "…连到了同一个网络 Y" in the fail banner and
  the live chip. The parser's two-driver errors also said "网络 N1 被…同时驱动".
- Root cause: two words for one concept; the manual and the tutorials say 节点.
- Fix: `src/logic.js` — run-time message is now
  `两个输出接在了一起：X1 的输出 Y、X2 的输出 Y 接到了同一个节点 Y`; parser errors are now
  `节点 N1 被两个输出同时驱动（…）`. No 网络 is left in logic.js. `docs/CONTRACT.md` examples updated, with the
  rule "player-facing messages call a net 节点".
- Tests: the wording assertions in `tests/logic.test.js` (3 tests) now expect 节点; they fail on the old code.
- Evidence: `scratch/wired.js` at all three sizes prints the fail-message and the live chip with 节点;
  screenshot `scratch/shots/after-wired-phone-gate-2-NOTNOT.png`.

## Contract changes (docs/CONTRACT.md)

- Section 2: `SPICE.partGeom(type)` added; `SPICE.autoPlace` documented with the new rule and the optional
  4th argument `onBoard`. This replaces "inside x∈[200,800], y∈[100,500], at least 90 units from every
  other component centre": centres may now be anywhere the footprint fits (for example y = 60 or 540 for a
  2-input gate on a gate level).
- Section 3: example error "节点 N1 被两个输出同时驱动". Section 5: full run-time example with 节点.
- Section 6: `ed.addComponent` passes the live parts to autoPlace.

## Not fixed / left for others

- `docs/NOTES-logic.md` line 16 and `docs/NOTES-fixes.md` lines 37-41 still describe the old autoPlace and
  the old 网络 wording. I do not own those files; this note supersedes them.
- `src/levels/mos-5.js` hint 3 says "上面那只 / 下面那只" for the two series NMOS. Auto-placed NMOS sit side by
  side (before this round too). Not changed: it describes the circuit, and the level designer owns it.
- Whoever changes a symbol in editor.js must update `SYMBOLS` in logic.js (the unit test will say so).
- The suggestion in gate-a:B1 to teach dragging parts in an early tutorial is level design, not done here.
