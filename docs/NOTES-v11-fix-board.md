# v1.1 review fixes: fix-board (run pacing, hint card, part tooltips, saved data)

Branch `v11-fix-board`, from master 49c5ec3. Review items: `fix-briefs/board.json`. Every item in the group was
confirmed by the verifier (phone-play-1 as "unclear", fixed together with DP-2 and ROB-1) and every one is fixed.
An earlier attempt at this task was cut off; its uncommitted patch was read line by line, re-applied, then changed
(pacing numbers, the result card's entrance) and tested from scratch.

## What changed, per item

| Item | Change | Where | Regression check |
|---|---|---|---|
| DP-2, ROB-1, phone-play-1 | Run pacing with real headroom, see below | `src/ui.js` `runInner`, `showResult(lvl, res, riseBy)`, `rowOutOfView`, constants `RUN_ROW_MS … RESULT_BY` | `tests/e2e-hints-ui.js` `pacing()` |
| CR-3, DP-4, HR-11 | Revealed hints are kept per level in the save: `save.hints = { levelId: count }` | `src/ui.js` `defaultSave`, `loadSave`, `savedHints`, `enterLevel` (the `S.hintsShown` line), `revealHint` | `tests/e2e-hints-ui.js` `hints()` |
| DP-6 | The open hint card moves left of the output lamp column when the board is wide enough | `src/ui.js` `layoutCards`, `placeHintCard` | `tests/e2e-hints-gate.js` `lampsClear()` |
| HR-13 | Formula runs in a hint are rendered in `span.nobr` (white-space: nowrap) | `src/ui.js` `hintTextNodes`, `FORMULA_RE`, `renderHintCard`; `src/styles/hints-ui.css` | `tests/e2e-hints-ui.js` `formulas()` |
| CR-6 | A key press, scroll, resize or overlay hides the tooltip through `PartTip.dismiss()`, which also calls the new `ed.resetHover()`: the next mouse move on the same part shows it again | `src/ui.js` `PartTip.ensure`, `PartTip.dismiss`; `src/editor.js` `resetHover` | `tests/e2e-hints-ui.js` `partTips()` (Shift on a hovered part) |
| phone-play-3 | The long-press tooltip has no time limit while the finger is down; its 3 s start at pointerup / pointercancel | `src/ui.js` `PartTip.bindPalette` | `partTips()` phone part (4.2 s hold) |
| B-X5 | A 零件栏 button with keyboard focus (`:focus-visible`) shows its tooltip; blur hides it | `src/ui.js` `PartTip.bindPalette` | `partTips()` section "for keyboard players" |
| CR-7 | 撤销 after 清除进度 restores the progress, keeps the settings as they are at that moment, and calls `updateMute()` | `src/ui.js` `showTitle` | `tests/e2e.js` `fixBoard()` CR-7 |
| ROB-4 | `loadSave` keeps a `done` entry only when it is an object and cuts `stars` to 0–3; `bestStars` and `isUnlocked` guard the same way | `src/ui.js` `loadSave`, `plainObj`, `clampStars`, `bestStars`, `isUnlocked` | `tests/e2e.js` `fixBoard()` ROB-4 |
| phone-play-5 | On short screens (`max-height: 500px`) the result overlay gives up room on the right, so the card ends left of the HUD buttons | `src/style.css` (`.res` padding-right) | `tests/e2e.js` `fixBoard()` phone-play-5 |
| ROB-3 (doRun part) | `doRun()` returns `null` while `SPICE.Transition.active()` | `src/ui.js` `doRun` | `tests/e2e.js` `fixBoard()` ROB-3 |

Each new check was also run against a build of master (`SPICE_DIST=<master build>`): all of them fail there
(16 failures in `--only=fixboard`; 6 in the hint persistence part, after which that part stops on an exception;
4 in `formulas`; 13 in `tips`; 9 in `pacing`) and pass on this branch.

## Run pacing (request 9)

- Rows: `min(300, 1300 / rows)` ms each (was `1600 / rows`). 16 rows: 81 ms; 8 rows: 163 ms; up to 4 rows: 300 ms.
- Closing pause: `min(300, 1550 − elapsed)`, never negative, no fixed minimum (was `max(120, min(420, 1900 − elapsed))`).
  The card is added at about 1.55 s on 5 rows or more, 1.5 s on 4 rows, 0.9 s on 2 rows. Small tables are paced as before.
- The card's entrance: 0.35 s by default. `runInner` passes the time by which it must be over (1.8 s after the press);
  `showResult` sets `animation-duration` to what is left, once when the card is added and once on the first frame
  (the animation really starts there), never below 0.12 s. With time to spare (2-row tables) the style is untouched.
- Catch-up: a passing row whose whole slot is already over is marked without `renderTruth()` and without a wait; the
  next row on time, or the last row, paints them all. `scrollIntoView` is called only when the row is out of view.
- The brief said "aim at about 1.6 s so the 0.35 s entrance ends by about 1.95 s". Measured that way first: card added
  at 1605–1645 ms, fully opaque at 2017–2060 ms on the desktop (load 2), because the browser starts the animation
  one or two frames after the card is added and shows the last frame late. So the aim moved to 1.55 s and the
  entrance is fitted to end at 1.8 s.

Measured with `fix-out/board/pace.js` (real click or tap on 「运行测试」, reference circuit, in-page clock from
pointerdown; "added" = `.res-card` in the DOM, "full" = first frame with computed opacity ≥ 0.999; best of 3,
all 3 "full" values in brackets). Machine: 4 CPUs shared, load as shown.

| Device | Level | added | full (all 3) | load |
|---|---|---|---|---|
| 390×844 DSF 3 touch, 1x | add-3 | 1563 ms | 1816 ms (1856 / 1816 / 1817) | 5.2 |
| 390×844 DSF 3 touch, 1x | gate-7 | 1559 ms | 1833 ms (1833 / 1853 / 1850) | 4.9 |
| 390×844 DSF 3 touch, 2x CPU throttle | add-3 | 1611 ms | 1830 ms (1830 / 1864 / 1832) | 5.1 |
| 390×844 DSF 3 touch, 2x CPU throttle | gate-7 | 1590 ms | 1855 ms (1855 / 1882 / 1865) | 5.3 |
| 1440×900, 1x | add-3 | 1574 ms | 1866 ms (1890 / 1898 / 1866) | 5.9 |
| 1440×900, 1x | gate-7 | 1567 ms | 1845 ms (1910 / 1937 / 1845) | 6.0 |

At 4x throttle (measured with the entrance ending at 1.85 s, one step before the final 1.8 s; load 3.5–3.8):
phone add-3 1915 ms (1977 / 1924 / 1915), phone gate-7 1917 ms (2008 / 1987 / 1917), desktop add-3 1895 ms
(2031 / 1929 / 1895), desktop gate-7 1925 ms (1925 / 1997 / 1965). Master at 4x was 2.0–2.5 s to the card being
added alone.

`tests/e2e-hints-ui.js` `pacing()` now asserts, at 1x on 1440×900: add-3 and gate-7 card added ≤ 1.8 s and fully
shown (opacity 1) ≤ 2.0 s (best of up to 3 runs, the load is printed), the same for gate-8 and add-2, gate-1 still
300 ms a row, gate-2 fully shown ≤ 2.0 s, and a run blocked for 1.7 s at row 2 of add-3: at most 4 row repaints,
all 16 rows marked, the card ≤ 110 ms after the block ends, entrance 0.12 s. The suite also takes
`--only=hints|formulas|tips|pacing`.

## Revealed hints per level

`save.hints[id]` is written in `revealHint` (with `persist()`), read in `enterLevel` through `savedHints(level)`
(cut to 0…the level's number of hints), `{}` in `defaultSave()` (so 清除进度 clears it and 撤销 brings it back), and
`{}` for a save without the field. The manual's 「看过的提示都留在卡片里，随时可以再看」 is now true and is unchanged.
On return the card is closed and the 提示 button reads e.g. 2/3; no hint is marked new.

## Hint card and the lamps (DP-6)

`placeHintCard` reads the output lamps' screen rectangles from the editor and, when the card would reach into the
lamp column and there is room, sets the card's `right` so it ends 16 px left of the lamps. It runs from
`layoutCards` (card opened, hint revealed, fail panel shown or hidden, window resized). Checked on all 16 levels at
1440×900 and 1024×768, with and without the fail panel (`fix-out/board/lamps.js`, and `lampsClear()` in
`tests/e2e-hints-gate.js`): no lamp and no input switch is under the card. `LAMP_IN_VIEW_DESKTOP` now holds all 8
gate levels (gate-6 and gate-8 included).

## Left as it is, and why

- Phones (board narrower than card + lamp column): the card keeps its place and can still cover a lamp, as before.
  There is no room beside the lamps at 390 px; the card closes with one tap and the hints stay revealed. DP-6 was
  about 1440×900 and 1024×768.
- The card is placed when it opens, when a hint is revealed and on resize. If the player pans or zooms the board
  while the card is open, the card does not follow the lamps.
- ROB-4: entries in `done` for level ids that do not exist are kept (they are never shown or counted; dropping
  them would need the level list inside `loadSave`).
- ROB-3: the `onKey` guard for Ctrl+Enter belongs to fix-keys. With the `doRun` guard alone Ctrl+Enter already does
  nothing during the transition (checked in `fixBoard()`).
- HR-13: a formula run wider than about 230 px (rough estimate at 14 px) is left to wrap like ordinary text, so it
  cannot stick out of the 330 px card. No current hint has one (the longest run is 与非(A, 非B)).
- The manual sentence about tooltips gained 「键盘：用 Tab 键选中零件栏里的零件」. The manual has no timing text.

## Tests

Last full run on this branch (after `node build.js`, load about 4–5 on 4 CPUs), all passing:

| Suite | Result |
|---|---|
| `node --test tests/` | 187 tests, 187 pass |
| `tests/e2e.js` | 373 checks (46 of them the new `fixBoard()` part) |
| `tests/e2e-hints-ui.js` | 360 checks |
| `tests/e2e-hints-gate.js` | 586 checks |
| `tests/e2e-dialogue.js` | 123 checks |
| `tests/e2e-textpack.js` | 107 checks |
| `tests/e2e-portraits.js` | 51 checks |
| `tests/e2e-transition.js` | 46 checks |

Logs: `fix-out/board/run2-*.log`.
