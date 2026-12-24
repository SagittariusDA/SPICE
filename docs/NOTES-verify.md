# NOTES — final verification of fix round 2

Both deliveries (`fix2-out/logic`, `fix2-out/ui`) were copied over a clean repo, reviewed as one diff, and
played. Nothing is committed. Scratch scripts: `scratch/vlib.js` (player helpers), `scratch/verify-desktop.js`,
`scratch/verify-touch.js`, `scratch/verify-undo.js`; their logs and about 140 screenshots are in
`scratch/verify/` (`desktop-log.txt` holds every dialogue line, tutorial step, netlist and result card of the
playthrough).

## Checks (final sources)

- `node --test tests/`: `# tests 136`, `# pass 136`, `# fail 0`
- `node build.js`: `built dist/SPICE-MVP.html (433.2 KiB)` (443,569 bytes)
- `node tests/e2e.js`: `PASSED: 326 checks passed, 0 failed (124.1 s)`

Straight after the install, before my changes: 135 unit tests pass, build 429.7 KiB, e2e 321 checks pass.

## What I changed

Two real problems, both where the two fixes meet. Each has a regression test.

1. **add-1: the tutorial put the AND on a wire.** The tutorial wires the XOR's output to lamp S and then asks
   for an AND. The new row placement put the AND at (500,300), on that wire, and the A/B wires then ran
   around the XOR (the old "second part below the first" rule existed for exactly this level).
   - `src/logic.js`: `autoPlace` rule 6. If the spot found by rules 1–5 sits on a wire that is already
     drawn (the straight line between the wire's two pins passes within 10 units of the footprint), the
     part is stacked instead: columns left to right, in each column the row nearest home that is clear of
     parts and wires. add-1 now gives XOR (320,300), AND (320,420). Nothing changes while no wire is in
     the way, so every position the logic fixer reported stays as it was.
   - `src/editor.js`: the live part list passed to `autoPlace` now carries `id` (needed to find the wires).
   - `docs/CONTRACT.md`: rule 6 and the `id` field of `onBoard`.
   - `tests/logic.test.js`: one new test (136 tests now). `tests/e2e.js`: after the add-1 tutorial by touch
     (phone and tablet) no wire runs through a part.
2. **撤销 could put the restored part exactly on top of another part.** Delete X1, place a new part (it takes
   the freed spot), press 撤销: both parts sat at (320,300). The old snapshot undo could not do this; the
   new "restore what was deleted" undo could.
   - `src/ui.js` (`restoreGone`, `footOf`, `footHit`): a restored part whose footprint overlaps a part that
     is on the board now gets a free spot from `SPICE.autoPlace`, like a new part. Its wires follow it.
   - `tests/e2e.js`: three checks in the round-2 undo section.

No other file was edited. `src/index.html`, the level files and `src/story.js` are as delivered.

## Review of the merged diff

- The two deliveries touch disjoint files, and `tests/e2e.js` (from the UI fixer) does not depend on where
  auto-placed parts land; it passed unchanged on the merged build.
- `partGeom` in `logic.js` uses `hasOwn`, which is declared further down in the same scope. That is safe:
  it is only called after the script has loaded.
- The UI's undo guard withdraws the offer on netlist rewrites, `setCircuit`, `maxParts` overflow and a run.
  Reading the code I found no path where a stale offer survives; e2e covers delete → run and delete →
  type in the netlist, and the UI fixer's notes cover the `maxParts` case on gate-4 (I did not replay it).
- Tutorial texts were re-read against the new positions (mos-2 "上面的漏极 D", gate-1 and add-1
  "上面/下面的输入引脚"): they all still match what is on screen.
- No `网络` is left in player-facing text (`全知电网` is the story's word and is something else).

## Fresh-save playthrough, 1440×900, real mouse, normal speed, no `unlockall`

Title → prologue → all 16 levels in order → epilogue → level select. Every part came from the 零件栏 by a
click, every wire is a pin-to-pin drag, the tutorial was obeyed step by step wherever one ran, parts were
dragged to the reference positions on mos-4, mos-5, gate-5, gate-8 and add-3 and left where auto-placement
put them on the other levels.

- All 16 levels pass with 3 stars; each result card is inside the viewport with both buttons reachable and
  no toast over it; the save matches the card.
- Each level unlocks the next. On a fresh save only mos-1 is open; at the end the select screen shows 48/48.
- New parts arrive as promised and are marked 新 in the 零件栏: NMOS, PMOS, R, NAND, NOT, AND, NOR, XOR, XNOR,
  MUX, MAJ, HA, FA. One exception is deliberate: gate-3 unlocks OR and gate-4 holds it back (the story
  says the OR gates were given away).
- Reload in the middle of gate-3 (one part, one wire): the title offers 继续游戏, levels up to gate-3 are
  open, the circuit is restored, no story is replayed.
- All dialogue was read line by line (prologue, three tier intros, three outros, 32 before/after scenes,
  epilogue): no empty line, no clipped text, the card always inside the viewport. All 43 tutorial steps
  were shown and advanced.
- No console error, page error, UI warning or network request.

## Touch, 390×844 and 844×390

mos-1 (from 开始游戏, with the prologue and the full tutorial), gate-5 and add-3, taps only (tap-tap wiring),
normal speed. All pass with 3 stars at both sizes, no issue. gate-5 and add-3 were opened from the level
select after marking the earlier levels done in the save; the unlock chain itself was played on desktop
only. On 844×390 the result card scrolls; 下一关 and 再优化一次 stay visible.

## Final screenshots (`shots/`, deviceScaleFactor 1, all looked at)

| file | shows |
|---|---|
| `final-desktop-title.png` | title screen on a fresh save: logo, Δ, 开始游戏 |
| `final-desktop-level-select.png` | level select after the playthrough: all 16 levels with 3 stars, 48/48 |
| `final-desktop-mos-1-tutorial.png` | mos-1 with tutorial step 1 pointing at switch A, empty netlist |
| `final-desktop-mos-5-live.png` | mos-5 reference circuit built by hand, A=1 B=0, current flowing, lamp Y lit |
| `final-desktop-gate-5-netlist.png` | gate-5 four-NAND XOR with its four netlist lines, A=1, lamp lit |
| `final-desktop-add-3-result.png` | add-3 result card: 3 stars, metrics table, history note, 完成 |
| `final-desktop-dialogue.png` | prologue line 9 of 18: 小伏 with her portrait |
| `final-phone-mos-1.png` | 390×844, mos-1 with tutorial step 1 |
| `final-phone-gate-5.png` | 390×844, gate-5 built with taps (auto-placed), A=1, lamp lit |
| `final-phone-add-3.png` | 390×844, add-3 built with taps (HA + FA), 11 parts in the 零件栏 |
| `final-landscape-mos-1.png` | 844×390, mos-1 with tutorial step 1 |
| `final-landscape-gate-5.png` | 844×390, gate-5 built with taps, A=1, lamp lit |
| `final-landscape-add-3.png` | 844×390, add-3 built with taps |

## Known issues and rough edges, most important first

1. **Parts placed in one go and wired afterwards look tangled.** Auto-placement fills a row; when the
   circuit is two branches and not a chain (gate-5, gate-6, gate-7), wires run across other parts until
   the player drags them apart. See `scratch/verify/d-gate-7-1-built.png` and `shots/final-phone-gate-5.png`.
   Rule 6 only helps when the blocking wire is already drawn. Dragging parts is taught once, in mos-4.
2. **Portrait phone: the board is small.** At 390×844 the board is about 370 px wide; pin names and part
   ids are barely readable and the space above and below the board is unused.
3. **Rule 6 works on straight lines**, while the editor draws curves. It can miss a curve that bulges into
   a spot, or stack a part that would have been clear. It is a heuristic for the common case.
4. **Symbol sizes exist twice** (`editor.js` and `SYMBOLS` in `logic.js`). A unit test compares them, so a
   change in one place fails the tests until the other follows.
5. **Left column at 1440×900:** with an 8-row truth table (gate-7, gate-8, add-2) the 星级 list is partly
   below the fold and needs a scroll; the new truth-table cue takes two more lines.
6. **mos-1, tutorial step 1 on desktop:** the bubble hangs under switch A and covers part of the truth
   table in the left column (`final-desktop-mos-1-tutorial.png`). Readable, not pretty. Same before this round.
7. **Orphan lines:** `text-wrap: pretty` only works in browsers that support it (Chromium does). Dialogue
   text is excluded; at 844×390 three story lines still end in a one-character row.
8. **844×390 result card** scrolls, and the unlocked part and history note start below the fold behind
   the sticky buttons.
9. **Text that no longer matches:** mos-5 hint 3 says "上面那只 / 下面那只" for the two series NMOS, which
   auto-place side by side. `docs/NOTES-logic.md` line 16, `docs/NOTES-fixes.md` lines 37-41 and the undo
   line in `docs/NOTES-fixer.md` describe the old behaviour.
10. **Level select intro at 1440 px** breaks 解锁 across two lines ("解 / 锁下一关").
11. **A part keeps its selection frame and red ✕ badge** after it was moved or wired last; it shows in
    screenshots of freshly built circuits until the player taps the board.

## Not checked

- Sound (headless browser), real phones, browsers other than Chromium.
- Dragging parts by touch, pinch zoom and panning were not part of this run (e2e covers some of it).
- On touch only mos-1, gate-5 and add-3 were played; the other 13 levels were played on desktop only
  (e2e plays every tutorial level by touch with `?fast=1`).
