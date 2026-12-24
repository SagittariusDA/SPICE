# NOTES — ui agent (`src/ui.js`, `src/style.css`, `src/index.html`)

Choices I made where the contract left room. Other modules and the e2e test can rely on them.

## Flow and story

- **Title `start`** opens the first unlocked level that isn't done (or the level select when every level is done).
  On the way it plays, in one dialogue, each story part not yet seen: `prologue`, then `tier:<id>:intro`, then
  `lvl:<id>:before`. The tutorial starts after that.
- **Clicking `level-<id>`** in the level select does the same. It plays the prologue only for the first level.
  A tier intro plays the first time the player enters any level of that tier.
- **The level screen is built first** and the dialogue sits on top of it, so `level-screen` exists while
  `dialogue` is open.
- **`dialogue-skip` skips the whole chain** (prologue, tier intro and level intro together). It marks every key
  in that chain as seen. Clicking anywhere on the dialogue also advances it. Enter/Space advance it, Esc skips it.
- **Pass:** `result-pass` shows straight after the run. Pressing `next` plays `lvl:<id>:after`, then
  `tier:<id>:outro` (when it was the last level of the tier), then `epilogue` (after the last level). After that
  it opens the next level, or the level select after add-3, where a "未完待续" note appears.
- A story part that was already seen is never replayed.
- `?nostory=1` (extra, not in the contract) turns off every dialogue.

## Test ids and behaviour

- `truth-row-<i>` is **0-based**: the same index as `level.tests` and `LevelResult.firstFail`. Clicking a row sets
  the live inputs to that row.
- `fail-message` is always in the DOM inside the canvas area. It carries the `hidden` attribute until a run fails,
  and any circuit edit hides it again.
- These elements exist only while they are open: `dialogue`, `tutorial`, `result-pass`, `manual`.
  Extra test id: `manual-close`.
- `tutorial-next` is present on **every** step:
  - on `until:'next'` steps it reads 下一步 / 知道了;
  - on every other step it reads 跳过这一步 and is a way out.
- `tutorial-skip` (关闭教程) closes the tutorial and marks `tut:<id>` seen. A pass also ends the tutorial.
- `wire:<a>-<b>` counts as done when a direct wire joins a and b, or when the live sim puts both pins on the same net.
- `reset-progress` clears the save **at once**, with no confirm dialog that could block tests. A toast offers
  撤销 (undo) for 6 s.
- `clear` works the same way: immediate, with an undo toast.
- `delete` is never disabled. With nothing selected it shows a toast, unless the editor already reported
  `invalid` for that press.
- `mute` and `open-manual` sit in one fixed HUD (top-right) that stays on every screen, so each id appears once.
- During a run (about 300 ms per row, instant with `?fast=1`), `run` and the palette buttons are disabled.
  `debug.run()` resolves after the animation and after the result overlay has been shown.

## Debug hook (`SPICE.UI.debug`)

- `gotoLevel(id, opts?)`: by default it skips the story and the tutorial. Pass `{story:true, tutorial:true}` to get
  the normal flow. It returns a Promise.
- `setCircuit(c)`: loads `c` into the editor, re-simulates, regenerates the netlist and saves.
- `getCircuit()`, `run()`, `state()`: as in the contract. `state()` returns `screen`, `level`, `inputs`,
  `outputs`, `simStatus`, `running`, `dialogue`, `tutorial` (`{index,total,until,target}`), `result`, `manual`,
  `hintsShown`, `netlistDirty`, `lastResult`, `unlocked`, `fast`, `unlockAll` and `save`.
- Extras:
  - `targetRect(target)`: the client rect of any tutorial target string. Handy for tapping `input:A` or
    `pin:M1.G` in e2e tests.
  - `closeOverlays()`, `showTitle()`, `showSelect()`.
- `?level=<id>` (extra) opens that level directly if it is unlocked.

## Other choices

- **FX:** `SPICE.UI.start` calls `SPICE.FX.init(#fx-bg, #fx-top)` once. It uses `flash` on pass and on title
  power-on, `burst` on pass (at the run button and the canvas centre), and `setMood('tense')` on a live short,
  a failed run and Rewop's lines.
- **Netlist panel:**
  - Canvas edits rewrite the body unless the textarea has focus and unsaved edits.
  - After a successful parse while the textarea is focused, the text is left as typed (no reformat). It is
    regenerated on blur.
  - Lines with errors get a red line number.
  - Tab inserts a space.
  - Ctrl/Cmd+Enter runs the tests from anywhere on the level screen.
- **Responsive:**
  - ≥ 1200 px: three columns. Side columns are 300/340 px, or 340/400 px from 1600 px.
  - 820–1199 px: canvas, plus a side column with 任务/网表 tabs.
  - < 820 px: one column with 任务/电路/网表 tabs.
  - Tutorial steps whose target is on another tab switch to that tab.
  - A failed run on a phone puts a red dot on the 任务 tab.
- **Palette** wraps onto extra rows instead of scrolling. The type unlocked by the previous level is marked 新.
- **Saves:**
  - `done[id]` keeps the best stars; equal stars overwrite the metrics.
  - `circuits[id]` is written 300 ms after each change, on leaving a level, and on `pagehide`.
- **Clients:** a `level.client` that is not a character (e.g. 抵抗小组) gets the Latot silhouette portrait.
- **Sound:** WebAudio is created on the first pointer or key press only, which avoids autoplay warnings.

## Observations for other modules (not edited)

- **editor.js, portrait phones:** the board is fitted to 1000×600, so at 390×844 it is only about 376×226 px,
  with lots of empty height. Pinch-zoom works. A taller initial fit, or a fit to the used area, would help.
  Not a bug.
- **editor.js FX in headless Chromium:** it logs `GL Driver Message … GPU stall due to ReadPixels` *warnings*,
  not errors. The UI itself logs nothing.

## How I tested (all scripts in `scratch/`, not shipped)

- `node build.js && node scratch/smoke.js` covers:
  - title → level select → mos-1 → dialogue → tutorial → solution via the debug hook → run → result → next;
  - a failing run with hints on mos-2;
  - typing a netlist on gate-5 (one bad line, then a good one);
  - the manual, a 1024×768 tablet and a 390×844 touch phone.

  Screenshots: `shots/ui-*.png`.
- `scratch/tut.js [phone]` plays the mos-1 and mos-2 tutorials with real mouse/touch input (drag and two-tap wiring).
- `scratch/full.js` plays all 16 levels through the story with `?fast=1`, then checks:
  - persistence after a reload;
  - real keyboard typing in the netlist;
  - the undo toast, mute and Esc.
- `scratch/reset.js` checks reset progress and its undo.

Zero console errors in all of them.
