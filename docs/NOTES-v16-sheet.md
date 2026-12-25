# v1.6 notes: the print-out (打印纸), the printed run, the result card

Branch `v16-sheet` (from d456492). Sections of docs/DESIGN-v16-analog.md: §4.6, §5.1, §5.2, §5.5, §5.11. The first version
was in facd20b; the interfaces are in CONTRACT §8.

## What is there

- **`src/paper.js`** (`SPICE.Paper`): draws a sheet on a 2D context. No DOM, no state, no clock: the same arguments give the
  same picture. The head of the file lists what `draw()` takes and gives back.
- **`src/ui-analog.js`**: `sheet`, `canvas` (dragging, keys), `mounted`, `watchPixels`, `fit`, `paint`, `print`, `failed`.
- **`src/ui.js`**: `runAnalog` (called from `runInner`), `runPassed` has a fifth argument `wanted`, the note of the result card
  on analog levels. The other levels run the same lines as before.
- **`src/styles/paper.css`**: the box of the sheet and the words around it.
- **`tests/paper.test.js`** (Node, a 2D context that keeps a list) and **`tests/e2e-v16-paper.js`** (a browser; ten parts that can
  be run alone: `node tests/e2e-v16-paper.js timing slow`).

## Decisions

1. **Marks are strokes, not characters.** `*`, `X`, `<`, `>` are drawn at the exact value, so they stand in the middle of their
   line in every font, at 4 px a line too. Every mark has a rim of paper: it stays readable on the scan line, on the pencil
   line and on the edge of the band.
2. **The band is one shape** through the exact limits at the middle of every line, with straight edges between the lines, as the
   curve runs. So a mark is in the green exactly when its row passes (tested for 11 levels, all circuits, 7 sizes), and a curve
   that passes does not leave the green between two lines.
3. **Where it goes wrong shows before the run**: the pencil line is red along the lines that fail, with small arrows at the edge
   where it leaves the paper. After a run dots lead from the green to every mark that missed it: which way, and how far.
4. **The message** stands on a slip of paper on the strip, never on the axis. Rows end at a comma wherever a clause fits into a
   row; one or two characters never stand alone at the end. Of all places the slip takes the one that hides the least of the
   band and of the names. The board's own message follows the same word rule where it stands outside the sheet: the status line
   (`.live-chip`) and, on a narrow phone, the goal box (`.gc-m`).
5. **Names of the supplies** (BAT, GRID, IN) keep clear of the band, of every faint curve, and of the pencil line and the marks
   where there is room; the dots of a missed line stop at them.
6. **The box**: `.scroll.analog` now fills the panel, so its height is the room that `fit()` shares out: first lines of 13 px,
   then the legend, then the tip; the sheet goes down to 10.5 px a line before anything scrolls. Where 任务 is a tab of its own
   (phone) both texts are always there.
7. **No work while nothing changes**: a `ResizeObserver` on the panel and on what stands beside the sheet, one media query for the
   pixel ratio, no permanent frame.
8. **Screen readers**: the label is written at once when a level opens, later only after 350 ms of rest, so a drag or a
   printing run is not read out line by line. The message of a broken board is part of the label.
9. **The run** keeps to the clock of the press: a line that is late is printed together with the next one, the last one is never
   left out. An edit, another level, and a panel over the board (说明, 设置) call it off: no mark stays, the board goes back to
   where it was, no card comes. A second press during the print does nothing (the button is off).
10. **Reduced motion**: the sheet is printed at once, the card comes after the usual pause of 0.3 s.
11. **The red card on a short phone** (360 × 640): play's small sheet lies over the board then (`.an-mid.peek`), and the card lies
    on the sheet. It keeps to the half that the named line is not in (`failed().low` → class `an-high`).
12. **One wide column** (600–819 px, a phone on its side, an upright tablet): legend and tip stand beside the sheet.
13. **The badge of a failed run** (`.run-chip`, 「3 行没进带子」) is what the red card is called, so it shows only when the card is
    closed. On an upright phone the card lies where the badge is.

## Interfaces to the other pieces

- `paper.css` uses classes of play's `analog.css`: `.an-mid.peek` (decision 11), `.lv.analog .live-chip` and `.an-goal .gc-m`
  (decision 4). Without them the rules do nothing.
- `SPICE.Paper.rowsOf / height / lineHeight / layout` are the only sizes anybody needs; `layout(box, level, compact)` is also what
  the browser suite uses to find a line on the screen.
- For v1.7: time axis, lines of 41, measured lines and a run that had to stop early (`ui.paper.cut`) are drawn and tested with the
  levels of `tools/design-v16/levels-v16.js`; the browser suite builds its own page with them (`dist/SPICE-v16-paper.html`).

## Checked by eye

All six levels at 1440×900 and 390×844 (empty board, wrong circuit, reference, printing, failed, passed; on the phone the 任务 tab
as well); can-1, 3, 4 and 6 at 1024×768, 360×640 and 844×390; the broken boards at 820×1180 too. The pictures were taken from a
rehearsal: v16-sheet merged with v16-play (9543e38), v16-board (5509bca) and v16-tests (b6b0c0c) in a scratch folder. The four
branches merge without a conflict.

## Tests

| What | Where | Result |
|---|---|---|
| `tests/paper.test.js` | this branch | 32 passed, 0 failed |
| `tests/e2e-v16-paper.js`, all ten parts | the rehearsal, load 5–7 | 228 passed, 0 failed, 89 s |
| the same | this branch before decision 13, load 5–7 | 225 passed, 0 failed, 86 s |
| `timing` alone | this branch | 33 passed, 0 failed |
| `node --test tests/` | the rehearsal | 763 tests, 763 passed |
| `node --test tests/` | this branch | 693 tests, 37 failed: the same 37 as on d456492 (they need v16-tests) |
| `tools/check-text.js` | this branch | 0 errors, 0 warnings, 56 待补 |
| `tests/e2e-v14-truth.js` | an earlier rehearsal | 693 passed, 0 failed |

- The number of checks of `e2e-v16-paper.js` is 227 when no run of `timing` has to be repeated; every second try (best of three
  on a busy machine) adds one.
- Measured on a phone with the CPU slowed down four times: the card at 1.46–1.51 s, the last star at 1.61–1.66 s, the red card at
  1.25–1.29 s after the press.
- At a load above 14 on this machine the desktop part of `timing` can miss its limits in all three tries; alone it passes.

## Left, and good to know

- v1.7: when a run stops early near the bottom of the small sheet, the slip 「后面翻得太快，没有印」 can lie on two marks. No level of
  v1.6 can get there.
- On a phone on its side the red card is one line with an ellipsis, as on every other level; a tap unfolds it. The line it
  speaks of is red on the sheet beside it.
- This Chromium sends no `change` event of the media query when only the emulated pixel ratio changes, so the browser suite sends
  it itself; the canvas is then checked for real.
