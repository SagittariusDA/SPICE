> Note (round 2): auto-placement and 撤销 were reworked after this was written. See NOTES-fix2-logic.md, NOTES-fix2-ui.md and NOTES-verify.md.

# NOTES — UI fixer (review round)

Files: src/editor.js, src/ui.js, src/style.css, tests/e2e.js. (src/index.html and build.js unchanged.)
Logic/levels fixes are in NOTES-fixes.md.

## Findings

| id | result |
|---|---|
| R1 run button clipped | fixed: the toolbar compacts by its own width (container query), not the viewport |
| R2 tutorial bubble traps phone tabs | fixed: hidden/off-screen targets, bubble never over header/tabs, 回到电路 button |
| R3 landscape phones | fixed: short-landscape layout with rails; IN-switch tap; flatter bubble |
| R4 delete badge trap | fixed: badge keeps (badge + pin radius) from every pin, or is not shown; undo toast for deletes |
| R5 tutorial restarts | fixed: resumes from the circuit; steps back when an earlier step is undone |
| R6 phone board too small | partly fixed (see "Known gaps") |
| R7 undo toast covers run | fixed: level toasts sit at the bottom of the visible canvas |
| R8 hint card "null" | fixed |
| R9 run ignores netlist error | fixed: run is refused with a message and a 放弃网表改动 button |
| R10 mute during dialogue | fixed: .hud z-index 76 |
| R11 result actions below fold | fixed: sticky actions + compact card under 700 px height |
| REV-8 ★★★ text | fixed: "漏电的测试行不比标准答案多" (+ note when the level's own resistor leaks) |
| REV-15 toasts survive screens | fixed: teardownLevel dismisses the toast |

Also applied the ui.js/editor.js wording requests from NOTES-fixes.md (REV-5 委托：, REV-9 加/乘法器与运算器,
REV-10 零件, REV-11 漏电的测试行 / 延迟 ≤ N 级).

## Decisions (where the contract left room)

- **Layout modes (style.css is the single source of truth).** wide = 3 columns (≥ 1200 px wide and > 500 px
  tall); split = canvas + 任务/网表 column (820–1199 px, landscape, > 500 px tall); tabs = one column with
  任务/电路/网表 (< 820 px, portrait screens < 1200 px, or ≤ 500 px tall). Portrait tablets (768×1024,
  820×1180) now use tabs: board 778×467 instead of 416×250. Short landscape (≤ 500 px tall) puts header and
  tabs in one row, the palette in a left rail, the toolbar in a right rail, and hides the goal chip (the goal
  is on 任务): board 492×295 at 844×390 (was 187×112; add-3 had no canvas at all).
  ui.js `layoutMode()` reads the mode from the tab bar's computed style instead of repeating breakpoints;
  `isPhone()` now means "tabs mode".
- **Toolbar.** `.p-main` is an inline-size container. Under 620 px the toolbar hides button labels (运行测试
  keeps its label and takes the free width), under 340 px it also drops the hint counter. The full toolbar
  needs ~570 px. Hint count is `<span class="cnt">`.
- **Tutorial state.** On start the tutorial resumes after the last `placed:`/`wire:` step the restored
  circuit already satisfies (an earlier unsatisfied circuit step wins). After every circuit change, if an
  earlier circuit step no longer holds (part deleted, wire removed, netlist edit) the tutorial goes back to
  it, except steps the player skipped with 跳过这一步. Steps that wait for an action (toggled/ran/next/…)
  are never "undone".
- **Tutorial bubble.** Views: `ok`, `hidden` (target's panel is on another tab, or the canvas has no size),
  `offscreen` (canvas target panned out of view). For hidden/offscreen the bubble docks at the bottom with a
  note and a button: test id `tutorial-goto` (回到电路 / 切到任务 / 切到网表 / 适配视图). Not in the contract;
  `debug.state().tutorial.view` was added. Placement: never over the header/tab bar; hard no-go = target
  and, for wiring steps, both pins (+12 px); soft costs = the box between the pins ×6, parts ×3, toolbar and
  palette ×3, the board ×0.05 only when the canvas has an empty band that can hold the bubble (portrait
  phones/tablets), goal/live chips ×0.01, distance to the target ×2; candidates = around the target, canvas
  bands, just above/below the board, screen corners and a 32 px grid; 600-point bonus for staying put.
  Target-less steps aim at the upper canvas middle the same way. Moves > 60 px jump instead of sliding
  (a sliding bubble swept across the board and swallowed a tap meant for a pin). Short landscape uses a
  flatter, wider bubble.
- **Toasts.** On the level screen a toast is centred on the visible canvas, 12 px above its bottom, so it
  never covers the toolbar. `teardownLevel()` removes any toast. Single deletions (✕ badge, Delete key,
  toolbar 删除) show `已删除 X1。` / `已删除一根导线。` with 撤销 (5 s; reloads the previous circuit).
- **Run with an unparsable netlist** is refused: fail-message `网表有错，没有运行` + first error + a
  `放弃网表改动` button (re-syncs the textarea from the canvas). `S.nl.errors` keeps the last parse errors.
- **Result card.** `.res-actions` is sticky at the card bottom with a fade; under 700 px height the card is
  compacted (smaller stars/heading/blocks). 下一关 is on screen at 360×640 and 844×390 without scrolling.
- **HUD** (mute/manual) z-index 40 → 76: above dialogue (75) and result (72), below the manual (80).
- **Editor ✕ badge.** A press goes to the badge only if it is nearer than any pin, so the badge must be at
  least badge radius + pin radius from every pin on the board (touch 20 + 24 = 44 px, mouse 14 + 18 = 32 px).
  Spots are tried ring by ring (12, 22, 34 px off the part box, corners/edges; wires: above/below the middle,
  then the thirds) and must be inside the canvas; if none qualifies there is no badge (删除 button / Delete
  key still work). No badge while the tutorial highlights a pin of the selected part. Touch vs. mouse comes
  from `(pointer: coarse)` at start, then from the last pointerdown anywhere on the page (capture listener,
  removed in destroy()). Draw and hit-test use the same `_badgeWorld()`.
- **Editor hit test.** Inside a part's body, a pin within 0.55 R still wins only if the press is nearer to the
  pin than to the body centre (or a two-tap wire is pending). At small scales the whole IN switch was within
  R of its pin, so a tap on the switch started a wire instead of flipping it.

## Tests

- `node --test tests/` 125/125; `node build.js`; `node tests/e2e.js` 245 checks (was 203). New e2e section
  "layout + review regressions": run button inside the viewport and the panel and on top at 820×1180,
  768×1024, 900×700, 1200×800, 844×390, 667×375 (mos-1 and add-3), canvas ≥ 300×200, switch tap on
  landscape phones; phone tabs during the tutorial + `tutorial-goto`; taps near M1.G never delete M1;
  tutorial resume and step-back; hint card without "null"; broken-netlist run refused + 放弃网表改动; delete
  undo toast clear of run; no toast after leaving; mute clickable during dialogue; 下一关 visible at 360×640
  and 844×390. Against the pre-fix UI (scratch/fixer-baseline, same logic/levels) 22 of the new checks fail.
- Scratch (not shipped): scratch/fix-sweep.js (20 viewports), fix-smoke.js, fix-badge.js, fix-land.js,
  fix-tuttour.js (every tutorial at 6 sizes: bubble never over target/pins/nav/run), fix-phoneboard.js.

## Known gaps

- **R6 on portrait phones.** The board is still width-limited (364×218 at 390×844): every level's parts span
  x 36–955 of the 1000-wide board, so fitting the view to the parts would gain < 10 %. Rotating the board
  for portrait would conflict with the VDD-top / GND-bottom convention the tutorials and story use
  ("上方的电源 VDD", "下面的地 GND"). Canvas labels stay at their current size (bigger labels collide inside
  chip symbols); pinch-zoom remains the tool for small pins. The tutorial bubble now uses the empty bands
  above/below the board instead of covering parts.
- On short landscape phones the bubble still covers part of the board (the canvas is ~300 px tall); it avoids
  the target, both pins of a wiring step, parts where it can, and the toolbar.
