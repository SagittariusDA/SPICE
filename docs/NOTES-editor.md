# NOTES — editor agent (`src/editor.js`: `SPICE.Editor`, `SPICE.FX`)

Decisions where the contract was silent, extras other modules may use, and things noticed in
other modules. Verified with `node scratch/editor-test.js` (72 Playwright checks: mouse, touch,
pinch, reduced motion, HiDPI, FX fallback) and `node scratch/game-smoke.js` (editor inside the
real UI, desktop + tablet, zero console errors).

## Editor behaviour choices

- **Zoom clamp 0.4×–2.5× is relative to the "whole board fits" scale**, not an absolute
  px-per-unit. `fit()` = zoom 1, centred on the 1000×600 board. The view centre is kept on the
  board while panning.
- **Fixed IO parts (IN/OUT/VDD/GND)** cannot be moved, selected or deleted. Tapping an IN
  emits `toggleInput`. The body of OUT, VDD and GND acts as its single pin `P`, so you can
  press on a lamp or the rail to start or finish a wire (a big touch target).
- **Locked parts** can be moved but not deleted (`invalid` "关卡自带的元件不能删除（可以拖动）").
  Their moved position is remembered by this editor instance across `load()` of the same
  level, but it is not saved (locked parts are not in the player circuit). Moving a locked
  part emits no `change`, because the player circuit did not change.
- `addComponent`:
  - Returns `null` and emits `invalid` "本关最多只能放 N 个元件" when `level.maxParts` is
    reached.
  - Selects the new part (emits `select`) and gives an `R` `value: 10000`.
  - Uses `SPICE.nextId`/`SPICE.autoPlace` and only falls back to its own scan if they are
    missing or collide.
  - With an explicit `worldXY`, snaps to the 20-unit grid.
- **`load()`** emits nothing, except `select null` when it drops a selection that no longer
  exists (for example after a netlist edit). This keeps the UI's delete button state right.
- **`invalid` messages:** "不能把引脚连到它自己" (pin dragged back onto itself) ·
  "这两个引脚已经连在一起了" (duplicate wire) · locked/fixed delete refusals · maxParts.
  Wires between pins already in the same net are allowed, and so is gate-mode multi-driver:
  `simulate` reports conflicts and the editor draws them red with sparks.
- **Delete/Backspace** work while the canvas has focus. They also work at document level when
  focus is on `<body>` or any `<button>` (for example right after tapping a palette button),
  but never while typing in an input or textarea. Other keys, only while the canvas has focus:
  Esc cancels or deselects, `+`/`-`/`0` zoom or fit, arrow keys nudge the selected part by one
  grid step.
- **Touch:**
  - Pin hit radius is 18 CSS px for a mouse and 24 for touch or pen; the rubber band snaps
    within 22 px.
  - A press inside a part's body selects or drags the part, unless it lands within about 55 %
    of the pin radius of a pin.
  - Tap slop is 4 px for a mouse and 10 px for touch.
  - A selected player part or wire shows a small red ✕ badge on the canvas; tapping it
    deletes.
  - While wiring (dragging, or after the first tap of two-tap wiring), every candidate pin
    shows a faint ring.
- **Wire curves:** each end's Bézier handle follows the pin direction about half-way to the
  other end and never overshoots it. Electron dots move from driver (`out` pin) to sink, or
  along `sim.current` hints when present. Weak values are drawn dimmer and slower.
- **Container:** the editor appends an absolutely positioned canvas (`inset:0`) and sets the
  container to `position:relative` if it was `static`. The container must have a size (the
  UI's `.canvas-host` does). A ResizeObserver calls `resize()` automatically.
- **Battery:**
  - The editor redraws on demand. It animates at about 30 fps while only ambient things move
    (electrons, X flicker, short sparks, tutorial pulse), at 60 fps during transient effects,
    and not at all when idle or when the tab is hidden.
  - `prefers-reduced-motion`: static electrons, no flicker or shake, static spark marks, and
    the highlight ring does not pulse.

## Extras (not in the contract; safe to use)

- `ed.clientToWorld(x, y)`, `ed.worldToClient(x, y)`, `ed.getSelection()`, `ed.getView()`
  (returns `{zoom, cx, cy, scale}`), `ed.cancelWire()`.
- `ed.getScreenRect('board')` (or `'canvas'`) returns the board rect. For `pin:` targets it
  returns a 28 px square centred exactly on the pin; e2e can click its centre.
- `SPICE.Editor.geom(type)` returns the symbol geometry (`box`, `pins: {name: [x, y, dirX, dirY]}`)
  in world units relative to the part centre.

## Symbol geometry (world units, relative to the part centre)

| Part | Pins |
| --- | --- |
| 2-input gates | A (-60,-20), B (-60,20), Y (60,0) |
| NOT | A (-60,0), Y (60,0) |
| MUX | A (-60,-20) "0", B (-60,20) "1", S (0,60) bottom, Y (60,0) |
| MAJ/HA/FA chips | inputs on the left at x = -60, outputs on the right at x = 60, 40 apart |
| NMOS | D (20,-40), G (-40,0), S (20,40) |
| PMOS | S (20,-40), G (-40,0), D (20,40) — source on top, towards VDD |
| R | 1 (0,-40), 2 (0,40) |
| IN | P (60,0) |
| OUT | P (-60,0) |
| VDD | P (0,24) |
| GND | P (0,-24) |

If `SPICE.LIB` ever lists pins that a built-in symbol lacks, that type is drawn as a generic
labelled chip.

## SPICE.FX

- `init(bg, top, opts?)` returns `'webgl'` or `'fallback'`. Extra: `SPICE.FX.status()` returns
  `{bg: 'webgl'|'css'|'off', top: 'webgl'|'2d'|'off', gpu, reduced, mood, particles, animating}`.
- **Software GL (SwiftShader, llvmpipe…) is treated as "no WebGL"**, because a full-screen
  shader on the CPU drains batteries. Headless Chromium is SwiftShader, so e2e runs get the
  CSS-gradient background and the Canvas 2D top layer. To force WebGL there, use `?fx=gl` or
  `opts.allowSoftware`; `?fx=off` forces the fallback. When forced on SwiftShader, Chromium
  prints "GL Driver Message … GPU stall due to ReadPixels" console **warnings** (driver
  noise, not errors).
- The background renders at half resolution (at most 1.4 Mpx) and about 30 fps, and pauses
  when the tab is hidden. With reduced motion it draws one still frame.
- The top layer runs only while effects are alive, then clears itself.
- `flash(s)`: a bright bolt behind the UI, a double-blink wash on top, and a faint top bolt
  when s ≥ 0.5.
- `burst(x, y, color)`: shock ring, about 38 streaking sparks and slow embers. With reduced
  motion: the ring only, and a soft wash with no bolts.
- `setMood('tense')`: magenta/red tint, faster charges, lightning every 3.5–9 s instead of
  9–22 s.
- If a canvas has no positioning CSS, `init` gives it fixed, full-window styles. Both canvases
  always get `pointer-events:none`.

## Observations about other modules (not edited)

- ui.js / style.css: on a portrait tablet (820×1180) the canvas column is 428×913 px, so the
  5:3 board fills only about a quarter of it. Giving the canvas the full width in portrait
  (stacking the task panel below or behind a tab) would roughly double the symbol size.
  Players can pinch-zoom meanwhile.
- ui.js `addPart` calls `onCircuitChanged()` itself, and the editor also emits
  `change{reason:'add'}`, so the circuit is re-simulated twice. This is harmless; just noting
  it.
- Contract §9 / package.json: on Node 22, `node --test tests/` fails with "Cannot find module
  '/home/user/spice-game/tests'" because Node 22 no longer accepts a directory argument.
  `node --test tests/*.test.js` or plain `node --test` runs the suites (all passing as of
  this writing).
