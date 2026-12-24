# v1.1 — level transition (agent: transition)

Player request: 「每关之间的过场可以稍微有一点点动画效果（比如整张电路图缩小变成一个元器件，放到候选栏上）。」

## What it does

Pressing 「下一关」 on the result card now plays a 1.2 s scene when the next level opens (after the
after-dialogue, before the next level's before-dialogue):

1. 0 – 0.6 s: the solved board (a picture of it, at its old place) shrinks to a small card in the upper
   middle of the board while a chip forms around it: dark body, cyan outline with glow, five pin stubs a side.
   Easing `cubic-bezier(.2,.8,.2,1)`.
2. 0.45 – 0.7 s: the picture inside crossfades into the part's glyph.
3. 0.7 – 1.2 s: it flies in a low arc to the part's button in the 零件栏. That button is an empty dashed
   socket until then (`.tr-await`); on landing it pulses once (`.tr-pop`), `SPICE.FX.burst` fires at the
   landing point and the "place" blip plays.

Variants (decided in `playTransition`, ui.js):

| Solved level | What lands |
| --- | --- |
| unlocks a gate-mode part (mos-5 → NAND, gate-1…8, add-1 → HA, add-2 → FA) | the chip becomes that part's icon (`partIcon(type)`), the icon lands exactly on the button's own icon |
| unlocks a switch part (mos-1 → NMOS, mos-2 → PMOS, mos-3 → R) | a plain chip (DIP notch, the board dimmed inside) drops onto the new button, then the button pops |
| no unlock (mos-4 → mos-5), or the button is not visible | the chip shrinks toward the middle of the 零件栏 (or of the board) and fades; no pulse, no burst |
| last level (add-3) | nothing |

Never in the way:
- a click / tap anywhere, or Esc, skips to the end (the part still lands: pulse + burst); a click on the
  back button during the scene also goes back;
- a timer ends it after 1.5 s whatever happens (a hidden tab, a stalled frame);
- `?fast=1`: no capture, no overlay; `prefers-reduced-motion`: the old board fades out in 250 ms, nothing moves;
- leaving the level (back, anything that changes `S.levelToken`) removes the overlay on the next frame;
- only 「下一关」 starts it (also when replaying a solved level); the level select does not.

## Files

- `src/transition.js` (new) — `SPICE.Transition = { capture(ed), play(snap, opts), cancel(), active(), DURATION, HARD_LIMIT }`.
  One fixed layer (`data-testid="transition"`, z-index 95) with one canvas, drawn every frame. The snapshot
  goes through a chain of half-size copies, so a frame never scales by more than 2× down and never up
  (no blur, no shimmer). The part icon is the SVG of `partIcon` drawn as an image (data: URL), so it is
  sharp at every size.
- `src/editor.js` — `ed.snapshot()` → `{ canvas, rect, dpr } | null`: redraws one clean frame (no selection,
  hover, tutorial ring, flash) and copies the board area in device pixels; `rect` is that area in client px.
- `src/ui.js` — `proceedAfterPass` captures before `closeResult()` and passes `{ transition: { snap, from } }`
  to `enterLevel`; `enterLevel` awaits `playTransition` right before the dialogue (only when that option is
  set: every other path stays synchronous as before); new helper `playTransition(tr, token)`.
- `src/styles/transition.css` (new) — the layer, `.tr-await`, `.tr-pop`.
- `build.js` — `'transition.js'` before `'ui.js'`.
- `tests/e2e-transition.js` (new, 46 checks), `tools/shots-transition.js` (new: writes the frames below).

CONTRACT §10/§11: followed as written, no change. Not in the contract but harmless: `capture` calls
`ed.fit()` first, so the picture is always the whole board.

## Try it

`node build.js`, open `dist/SPICE-MVP.html?unlockall=1`, solve a level, press 「下一关」.
Frames: `node tools/shots-transition.js` → `shots/tr-<desktop|phone>-<gate-1|mos-1|mos-4>-<ms>.png`
(0 / 200 / 500 / 700 / 900 / 1100 ms and after; the script slows the page clock 4× so each shot is one frame).

## Tested

- `node --test tests/` — 136 pass.
- `node tests/e2e.js` — 326 checks pass (it runs with `?fast=1`, so it never sees the scene).
- `node tests/e2e-transition.js` — 46 checks pass: full flow gate-1 → gate-2 with story (overlay appears
  under no dialogue, gone within 2 s, 「新 NOT」 back, a palette click places a part); `?fast=1` never adds
  an overlay; click skips; back during the scene; leaving by code; level select entry; replay; Esc;
  mos-4 → mos-5; last level; reduced motion (about 250 ms); phone 390×844 (covers the screen, tap skips,
  hidden target ends within 1.5 s); no console errors or network requests.
- Looked at the frames for the three routes on 1440×900 and 390×844.

## Known issues / notes for the merge

- The scene was checked in headless Chromium only (frame pacing on a real phone not measured). The layer is a
  full-viewport canvas (backing store capped at about 4.2 MP), cleared and redrawn every frame.
- With the easing asked for, the board is already small after about 0.2 s; the chip then sits for a moment
  while the glyph fades in. This is on purpose (the morph is readable), but it is one constant block in
  `draw()` if the lead wants another rhythm.
- While the scene runs, clicks do not reach the game (they skip the scene); only the back button is passed on.
- `build.js`: other agents add scripts to the same `SCRIPTS` line (textpack.js, portraits.js): a one-line
  merge conflict is likely there; the order must end `… 'editor.js', 'portraits.js', 'transition.js', 'ui.js'`.
- `ui.js`: `enterLevel` is `async` and now has one more `await` (only when `opts.transition` is set).
