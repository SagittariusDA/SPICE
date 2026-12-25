# v1.6 board notes (the canvas of the levels in volts)

Branch `v16-board` (from v16-integ a30bed1, merged up to d456492). What a player sees on a level with `mode: 'analog'`:
design §5.4 and §5.6 of docs/DESIGN-v16-analog.md. Interfaces: CONTRACT §7 'Analog boards' (written on the tests branch);
what that text does not say yet stands below under 'For the contract'. Every other level draws and behaves as before.

## What is there

- `src/editor.js`. The class asks one flag, `this._an`; everything analog stands in one block at the end of the class
  ('v1.6: the analog levels'), its constants and the colour ramp above the class behind `rectGap`.
  - `_takeVolts(sim)` turns `setSimResult()` into `this._av` = `{ live, volts, parts, flow, share, short }`: speeds of
    the dots, shares of the watts, pins that spark. The loads get their current from the wires at their output.
  - `_plan()` finds the places of all words (id and value beside a part, the letters of its pins, one voltage per
    nameless net) from a list of spots with a price for each thing they would lie on. It runs when a part, a wire or the
    zoom changes, never for a volt or a value, so the words keep still under the scan bar and the slider (`_widest`
    keeps room for every value).
  - `_drawWiresA`, `_drawCompA`, `_drawSupply`, `_drawGauge`, `_drawLoad`, `_drawRail`, `_drawWatts`, `_drawWords`.
  - `_hitAnalog`: what a press means (below).
- Shared code with a branch for `this._an`: `load`, `addComponent`, `setSimResult`, `_focusScale`, `_buildScene`,
  `_ioRects` (`_keepOf`), `_insideBox` (`_boxOf`), `_compRect`, `_badgeWorld`, `_hitTest` (its last lines are `_wireAt`
  now), `_snapTarget` (`_wireEnd`), `_pointerMove`, `_step`, `_drawOffscreenIO`, `_draw`, `_drawComp`, `_drawPins`,
  `fixedCompsFor` (fallback). `select(sel)` is the play branch's method, word for word, so that both branches merge.
- `tests/e2e-v16-board.js` and its page `tests/fixtures/v16-board.js` (one board alone, all levels, the five waveform
  levels of v1.7 too; `build({ editor })` puts another editor.js in, to compare two versions).

## Decisions

1. **Brightness carries the voltage, not the hue alone.** The ramp rises in luminance from 0 to 9 V at every step
   (checked), so it reads without colour vision; below 0 V the magenta is darker than 0 V. The wire with the higher
   voltage lies on top where two cross. A resistor carries the ramp from one end to the other.
2. **Words keep their size on a phone and choose their places.** At 0.36 px a unit the values stand in 10.5 px, voltages
   in 10 px, ids in 9 px, pin letters in 8 px, never more than 30 units. In the 63 circuits of the levels no word lies
   on a part, a pin, a wire or another word (a net's voltage stands on its own wire).
3. **Words are pressed as their part**: a finger goes for the value it wants to change, and a resistor is 9 px wide on
   a phone; so is the gap between a symbol and its words, where nothing else is. The voltage of a net is its wire. A pin
   still wins right at the pin, and always while a wire waits for its second end.
4. **A supply is no switch**: a tap says `toggleInput` (the UI flashes the scan bar), a drag from it draws a wire. On
   the levels before, a drag on a switch still does nothing.
5. **The swept battery** has an amber arrow through it, as a schematic marks a part that can be turned; so has the box
   of a swept load on a large board, on a phone its amber edge says it. Its fill is its share of the largest voltage of
   the sweep. An unswept battery shows + and −.
6. **OUT**: the needle says where, the green arc where it should be, the number stands in the open end of the rim and
   keeps clear of the load's lead. The rim turns green only inside the band. 「悬空」 stands in a dashed rim.
7. **A dead board** keeps the text of the supplies (the scan bar still moves them), shows no other volts, no dots, no
   glow, and red wires and pins where it is shorted.
8. **Dots**: 26 units apart, on a phone 15 px; a dark ring keeps them visible on a white wire. A new result lets them
   go on from where they are.
9. **The close-up view** of phones starts later (72 units instead of 40 as the smallest pin distance): an analog board
   is read as a whole, supply and gauge included. All boards of tier 6 are shown whole at every size the UI has.
10. A tag at the edge of a zoomed board says the voltage of what it names (「‹ BAT 4.5 V」).
11. **The ✕ of a selected part** tries the sides before the corners, in five rings instead of three. With the old rule 9 of 146
    parts had none on a phone, and on 15 it stood on another wire, as if it were that wire's.

## For the contract

§7 'Analog boards' on the tests branch has everything but two lines:

- On an analog board the close-up view of `focusParts` starts at 72 units between two pins instead of 40, so every board of
  tier 6 is shown whole.
- The ✕ of a selected part stands on its nearest side that is off every pin, every word and every other wire.

## Numbers

- 2226 pictures, rectangles and press maps of the 72 levels of tiers 1–5 (two sizes, several states), old editor against
  this one: the same, bit for bit.
- Frame on an old level, both editors in turns (745×452): script 3.7 → 3.8 ms in sum over six boards with this one opened
  second, 3.6 → 3.5 ms with it opened first; the old one against itself differs by as much. Nothing got slower.
- Frame on an analog board with dots on: 0.4–0.9 ms script, 2–9 ms with pixels; 1.0–1.2 ms script while a part moves a
  step in every frame (the words are placed anew). `setValue` under 0.01 ms, `setSimResult` 0.02 ms.

## Tests

- `tests/e2e-v16-board.js`: 254 passed, 0 failed, under 30 s. The suite itself was tested: @MUT@ single changes of
  `editor.js` (a colour, a sign, a missing branch) make it fail, each of them.
- Old board suites with this editor:
  - `e2e-v15-board` 493 / 0.
  - `e2e-v14-board` @V14@: a ReferenceError of the suite itself (`touchSession`), repaired on the tests branch.
  - `e2e-board` @BOARD@: part B-4 finds the 目标 chip on analog boards at 1024×768 and 390×844; the play branch's
    screen leaves room for it (17 / 0 there).
  - `e2e-keyboard` 126 / 4 and `e2e-transition` 186 / 2: the same failures as without this branch.
- `node --test tests/`: @NODE@.
- Merged with the play branch (21322b5), its suite `e2e-v16-play`: @PLAY@

## Left

- E13 of the audit (all levels before v1.6): the edge tag of a switch that is on is never cyan, because `_drawOffscreenIO`
  compares with the number 1 instead of `'1'`. Left alone here, these levels must not change in v1.6; one character.
- On a 320 px wide phone a unit is 0.29 px and the cap of 30 units makes the values 8.8 px.
- spi-3 on a phone: the id of one inverter touches the empty corner of the next one's box (7 units).
