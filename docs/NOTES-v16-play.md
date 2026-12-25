# v1.6 notes: the way of playing (value strip, scan bar, screens, guide, part card)

Branch `v16-play`, from v16-integ d456492. The rules are in CONTRACT §6 (guide), §7 and §8 'The analog board'; the reasons
in DESIGN-v16-analog §5. This file: how it is built, what was decided on the way and why, what is left.

## Where things are

- `src/ui-analog.js`: `tools()` builds strip, bar and small sheet; `arrange()` decides what the window has room for;
  `renderStrip()`, `renderBar()`, `renderNote()` write the words; the block "the finger on the strip" knows what is held.
- `src/styles/analog.css`: the three ways to stand (`--an-lay: under | column | side`, by media queries) and the classes that
  `arrange()` sets by the free height: `tall`, `text`, `flat` on `.an-mid`, `above` on the bar. **The heights are written in
  both files** (strip 70 or 52, bar 48 or 52, goal 18 a line + 18): change them together.
- `src/ui.js`: short hooks. New for the guide: `tutCast`, `castPart`, `castPin`, `tutNow`, `tutSpot`, `tutPoint`, `tutPress`.
  New for the card: `PartTip.bindHold`, `PartTip.refresh`. `src/editor.js` got one line, `select()`.

| window | way | what stands there |
|---|---|---|
| 1200 px and wider; 820–1199 on its side | under | board, strip, bar; the big sheet beside them |
| upright, about 700 px high and more | column, tall | goal, board, strip, bar, small sheet, all at once |
| 375×667 | column, text | no small sheet: it lies over the board while a finger is on the strip and while a run prints |
| 360×640 | column, flat | the same, and the words of strip and bar stand above their sliders |
| a phone on its side | side, flat | board and small sheet side by side, strip and bar in one row under them |

## Decisions

- **The goal never lies on the board.** On a phone the board is about 290 px high and BAT, OUT and GND stand at its edges, so
  the chip of the older tiers would hide one of them. The editor is told to keep that band free (`UA.insets()`): the goal
  stands whole, cut to the lines there are, or as 「目标」 in the corner; when it is not whole a tap opens it.
- **What is wrong is said once, where the pencil line is missing**: on the small sheet; on a short phone in the goal's box; on
  wide windows in the status line, because the sheet may be behind another tab. Half a circuit is no mistake while a guide has
  it built.
- **Nothing jumps.** The strip has one height for every part and for none; the numbers of the bar stand in boxes as wide as
  their longest text. What has no room leaves as a whole piece: first the power, then the current, then the voltage. In a
  language with longer words the bar's words go above its slider, and there the name gives way, never the number.
- **The finger decides when things go on.** − and ＋ act on the press, go on after 420 ms, nine a second. The guide waits until
  the finger has rested for 0.65 s; the sheet over the board stays 0.5 s after the slider and 1.1 s after a tap, so that
  the next tap finds it there. The tick sounds at most every 70 ms.
- **A long press shows the card, a tap only selects.** With a finger every tap used to bring the card up over the strip, which
  says the same. A long press never begins a wire, not even near a pin.
- **The guide goes by roles.** Whoever places R2 first, wires a resistor the other way round, or takes an equal point of the
  net is told the right thing about his own board. Assumption: the reference has at most five parts of a type that play.
- **The bubble says what it needs** (`UA.guideRoom`): while a value is chosen the part, the strip and the sheet stay free,
  while the bar is moved the bar, BAT and OUT. On phones on their side it is as wide as the board at most. (A second tap on the
  part used to land on 「跳过这一步」.)
- **A press at the strip or the bar ends the typing in the 网表**: what stands there is read first, so nothing is lost, and
  the next step writes the 网表 anew.

## The suite: `tests/e2e-v16-play.js`

Nineteen parts, each by itself with `--only`; the header says what each is for. Every press is a real pointer: a mouse at
1440×900, one finger (CDP touches) on the phones. `flaws()` is the picture as a list of sentences: use it when a screen
changes (`--only layout --shots <folder>`). `tests/fixtures/v16-play.js` builds a second page with the five waveform levels
of v1.7, so the bar over time and the guide of spi-1 are tested before that tier exists.

- Aim at a part's body, not at the middle of `targetRect('comp:R1')`: that box holds the words too.
- `film()` looks at every frame. A busy machine drops frames, so checks on steps allow for two missed ones, checks on time do not.

## Left

- The 任务 panel scrolls at 1024×600 (can-6), 360×640, 375×667 and on phones on their side. Accepted: the goal is above the
  board there, the small sheet beside it.
- Below 360 px (320×568, 568×320) everything can be used, but the sliders are short.
- `R1 BAT 680` typed in the 网表 is a resistor to a net called 680, as on the older tiers: right in SPICE, a trap for a beginner.
