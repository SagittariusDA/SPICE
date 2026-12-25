# v1.4 notes — the board (work item E7, question Q7)

Scope: `docs/DESIGN-v14-alu.md` §3 decision 2 and row E7, §8 Q7. Branch `v14-board`.
Files: `src/editor.js`, `docs/CONTRACT.md` (§7), `tests/e2e-v14-board.js`, `tests/fixtures/v14-board.js`.
No player-visible string was added (the label shows the group's name, a number, the level's own word or `?`), so
`text/i18n/` did not change. `src/ui.js` and `src/logic.js` were not touched.

## What was done

1. **Numbers on the board** (`_groupMarks`, `_drawGroups`, drawn after the wires and under the parts). For each
   `level.groups` entry whose bits are all switches or all lamps:
   - a bracket on the outer side of the names: left and cyan for switches, right and amber for lamps;
   - a label above the bracket: name and value as the switches or lamps stand now (`A 9`), the level's word when
     `labels` has one (`F 加`), `?` while a lamp of the group shows no 0 or 1 (nothing wired yet). The label goes
     below the bracket when the board's edge, another switch or lamp, a rail or another label is in the way above
     (alu-2: `D 6` is below D0 because lamp C stands right above D3);
   - a name that reaches the bracket gets a gap in the line (lamp `COUT` at x = 930 ends at 998 of 1000).
   The label's box has room for the widest value of the group, so it does not change as switches flip. Parts keep
   20 units clear of a label, as of a switch (`_ioRects`), at the text's own size whatever the zoom.
   `ed.getGroupMarks()` gives the rects for tests.
2. **Press boxes in a bank** (`_bankHits`, `_compAt`). A switch's box is 44 units tall, the bank pitch is 40: the
   boxes shared a 4-unit strip in which the switch drawn later won. A switch or lamp whose neighbour is closer than
   the boxes are tall now gets half of the gap on that side, without padding. Levels with switches further apart
   are unchanged (the map is empty there).
3. **Chip names** (`_chipLabelAt`). ADD4 has a pin on its middle row on both sides (B3 and S2), so 「ADD4」 in the
   middle was drawn over both pin names (seen in the browser); CMP4 and SUB4 have a pin name on the middle row on
   one side (EQ, D2). The type name now
   stays in the middle when that is clear, else moves sideways off the pin name, else half a row down. HA, FA,
   MAJ and ALU4 keep the old place. Pin names of two sides on one row (A1 / COUT on ADD4) do not meet at either
   size; pin names are 8.5 px tall on a phone and on the desktop.
4. **Fixture** `tests/fixtures/v14-board.js`: builds `dist/SPICE-v14-board.html` = the game plus the design levels
   alu-1, alu-2, alu-5, alu-6, alu-7, alu-2s1, alu-7s2 from `tools/design-v14/levels-v14.js`, as data in one more
   script before the level assembler. A level the game already has is left alone, so the suite keeps running when
   the real level files arrive. Without a tier `alu` the fixture levels sit at the end of the last tier (side
   levels as plain levels with an `x` after the id); alu-7's F gets the words 与 或 加 减 when the data has none.

## Decisions

- Bracket outside the names, label above the bank: between the names and the switches there are 10 units, and
  the pin side carries the wires. The design's banks leave 80 units between two banks, which holds the label.
- The bracket is drawing only. It is not a press target and the netlist does not know it.
- Lamps keep their 48-unit box: the design puts them 60 or more apart. The rule is the same for both, so lamps
  closer than 48 would be cut too.
- An empty board on a phone is still shown whole (the v1.1 rule: a board without the player's parts is shown
  whole). There the ten switches of alu-7 are 14.6 px apart; every one flips by a tap in the test, also 13 units
  (4.7 px) off its middle, but that is small for a finger. After the first part is placed the close-up shows the
  switches 24 px apart. See "Open" below.

## Q7: wiring load

`tests/e2e-v14-board.js --only=s` builds the reference circuit from an empty board as a player would: each part
dragged from the 零件栏, each wire by a drag from pin to pin when both ends are in view, otherwise a tap on each
end with the view dragged over in between. Every step is checked against the circuit.

| Level | Screen | Parts | Wires | Moves | Part drags | Wire drags | Pin taps | View drags | Wrong targets |
|---|---|---|---|---|---|---|---|---|---|
| alu-7 | 390×844 touch | 7 | 32 | 65 | 7 | 18 | 28 | 12 | 0 |
| alu-7 | 1440×900 mouse | 7 | 32 | 39 | 7 | 32 | 0 | 0 | 0 |
| alu-5 | 390×844 touch | 12 | 32 | 57 | 12 | 24 | 16 | 5 | 0 |
| alu-5 | 1440×900 mouse | 12 | 32 | 44 | 12 | 32 | 0 | 0 | 0 |

- No press hit a wrong target, and no hit-test fix was needed beyond the bank boxes. With the finished circuit on
  the board, a press 6 px and 10 px off the middle of every pin (53 and 54 pins, eight directions) is still that
  pin, on both screens. Pins are 24 px apart in the phone's close-up, 29 px on the desktop.
- On the phone the board is 630 of 1000 units wide in the close-up: switches and lamps are never in view together.
  alu-7 needs 12 view drags because every wire from a switch to the second column of ALU1 and every lamp wire
  crosses the screen; alu-5 needs 5. The driver takes the wires in the level's own order; a player who wires
  column by column needs fewer.
- alu-5 is not heavier than alu-7 on a phone by this count (57 moves against 65). Its 13-part 零件栏 takes three
  rows there, which leaves the canvas less height than on alu-7; the board still fits between the chips.
- Both levels end with 3 stars from 「运行测试」.

## Open

- **First look at a bank level on a phone**: switches 14.6 px apart until the first part is placed. Options: turn
  the close-up on for an empty board when the level has a bank (changes the v1.1 rule above), or leave it. Not
  changed here; for the owner of the view rules to decide.
- **alu-7 with `?fast=1` on the desktop**: 「运行测试」 keeps the page busy for about 17 s (1024 rows of the 真值表
  in view), and 2.8 s without `fast`. That is E3/E4, not the board; the suite waits up to 120 s for it.
- **Labels in other languages**: the editor shows `group.labels` as the level object holds them. If the words are
  translated, the level object must carry the translated words (as `title` and `goal` do).
- Lamp names of four letters (`COUT`) reach the board's edge at x = 930; in the small whole-board view of a phone
  names are drawn larger and the bracket's line is broken at each name. Shorter lamp names (`C`) avoid it.
- The fixture's side levels are tested as plain levels until the tier exists; `tests/e2e-v14-board.js` then uses
  the real ids without a change.

## Tests

- `node tests/e2e-v14-board.js`: 177 passed, 0 failed (sections g, h, k, c, w, s; about 8 minutes).
- `node --test tests/`: 463 passed, 0 failed.
- `node build.js`: built. `node tools/check-text.js`: 0 errors, 0 warnings. `node tools/i18n.js export`: no change.
- Browser suites, one at a time on the final code: `e2e.js` 849 passed, 0 failed; `e2e-board.js` 248 passed, 0 failed;
  `e2e-overlays.js` 184 passed, 0 failed; `e2e-keyboard.js` 122 passed, 0 failed.
- Screenshots: `/home/user/spice-stage/v14/out/board-shots/` (desktop and phone; made with `--shots=<folder>`).
