# design-gate-b: gate-5 to gate-8 (门电路, second half)

Files: `levels/gate-5.js`, `levels/gate-6.js`, `levels/gate-7.js`, `levels/gate-8.js`. They are copies of
`/home/user/spice-stage/work/design-gate-b/src/levels/`. I changed nothing else, and no story text.

## How I played

- **Desktop, 1440x900, real mouse.** I entered each level through 关卡 → level button and read the dialogue,
  brief and goal. I followed the tutorial, built a natural wrong circuit and ran it, then opened the hints
  one at a time. After that I solved the level by hand twice: once the easy way (pass) and once for ★★★.
  I played every level three times: v0 (base), v1 (after the main edits) and v2 (final). The scripts are
  `/home/user/spice-stage/work/design-gate-b/scratch/gb-play.js` and `gb-plans.js`. The screenshots are
  `/home/user/spice-stage/work/design-gate-b/shots/gb-gate-<n>-v<k>-*.png`.
- **Phone, 390x844 (hasTouch, isMobile).** I played gate-7 with taps and touch drags, before and after my
  changes: tutorial, a wrong circuit, three hints, the ★★★ solve. Script: `scratch/gb-phone7.js`.
  Screenshots: `shots/gb-gate-7-phone-v0-*.png` and `shots/gb-gate-7-phone-v2-*.png`.
- **Phone and tablet (1024x768) for all four levels:**
  - palette taps plus two-tap wiring at the autoPlace spots, which is what e2e does (`scratch/gb-autoplace-taps.js`);
  - hint-card height with all three hints open (`scratch/gb-hintsize.js`);
  - goal-chip fit (`scratch/gb-goalchip.js`);
  - the gate-6 tutorial bubble (`scratch/gb-tut6-phone.js`);
  - truth-row taps during the gate-7 tutorial (`scratch/gb-tut7-rowclick.js`).
- **Node, against the real logic.js.** I computed stars for the reference and for the alternatives a player
  is likely to find. I also checked that every wrong example fails, and on which row (`scratch/gb-check.js`).

## The idea that links the four levels

All four ★★★ solutions use one trick. Each NAND is a **detector**: it outputs 0 in exactly one case. A final
NAND **collects** them and outputs 1 if any detector outputs 0. The base hints gave each answer as a bare
netlist. So each ★★★ answer looked like a new trick to memorise, and the "德·摩根" hints in gate-6 and gate-7
asked for an algebra step that the game never taught. Now the hints build this one idea across the tier:

- gate-5, hint 3: explains why the 4-NAND XOR works. X2 fires only on A=1,B=0, X3 only on A=0,B=1.
- gate-6, hint 2: names and teaches the pattern. It is the speed level, where the pattern is the point.
- gate-7, hint 2: "像上一关那样".
- gate-8, hint 2: three detectors. It stops at the real step up (the collector would need a 3-input NAND
  and the palette NAND has two inputs) and leaves AND + NAND to the player.

Each hint list still goes nudge → narrower → full answer.

## gate-5 异或门 (XOR, expert target 4 NANDs)

**What I saw**
- The goal and Δ's line "四块与非门就够，找到那条捷径" set up the challenge well.
- Natural mistake: OR (it sounds like "either one"). Fail message: `第 4 行没通过（A=1，B=1） 输出 Y 应为 0，实际为 1`.
  That is clear.
- Base hint 1 already gave the whole formula for passing. Base hint 2 ("先算 N1 = 与非(A, B)，再分别算…") gave 3 of
  the 4 gates. Base hint 3 gave the netlist with no reason, so gate-6 to gate-8 could not build on it.
- In the base reference, wire B→X3.A crossed wire X1.Y→X3.B (`shots/gb-gate-5-v0-solve-fourNand-canvas.png`).
- Stars:
  - AND(OR, NAND): ★ (cost 6, delay 4).
  - Two NOTs plus three NAND detectors: ★ (cost 5).
  - 4 NANDs: ★★★.
  So the ★★★ trick is that NAND(A,B) is computed once and shared by both detectors. Hint 3 now says this.

**Changes**
- Hints:
  1. A nudge: Y is OR except for one row.
  2. The 3-part pass formula, plus the shape of the expert solution.
  3. The answer, plus why it works (when X2 and X3 output 0, and why one 0 lights Y).
- Reference: I swapped X3's input pins (X1.Y→X3.A, B→X3.B). Now no wire crosses another
  (`shots/gb-gate-5-v2-solve-fourNand-canvas.png`). Parts, cost and delay are unchanged (4/4/3).
- Wrong examples: I reworded #3 and added one: four NANDs with an AND last, a likely slip after hint 3. It
  fails row 1.
- No tutorial. The level does not need one.

## gate-6 同或门 (XNOR, the speed level)

**What I saw**
- XOR was just unlocked, so XOR + NOT passes at once with ★★ (cost 5, delay 4). Only the star list
  (`延迟 ≤ 3 级门`) shows that speed is the puzzle, and no earlier tutorial explains what 延迟 counts. A new
  player stops at ★★ and does not know what to improve (`shots/gb-gate-6-v0-solve-xorNot-result.png`).
- Base hint 2 asked the player to turn AND-OR into NAND-NAND "（德·摩根）". That is a leap the game never taught.
- The base reference had several crossings, and wires ran close to the NOT bodies
  (`shots/gb-gate-6-v0-solve-ref-canvas.png`).
- Another 3-part ★★★ solution exists: NAND(NAND(A,B), OR(A,B)). Hint 3 now mentions it.

**Changes**
- Goal: I added "（高手挑战：延迟不超过 3 级。）". It follows the same form as gate-5's challenge, and the brief
  already says "开门信号要快".
- New one-step tutorial (target null, `next`). It says what delay counts and how many levels NAND, NOT, AND,
  OR and XOR each add. Checked on phone and tablet (`shots/gb-tut6-phone.png`, `shots/gb-tut6-tab.png`).
- Hints:
  1. XOR + NOT passes but is one level slower, and "一样" has two cases.
  2. The detector pattern: NAND(A,B) fires on both-1, NAND(非A,非B) on both-0, and a NAND collects them.
  3. The answer, plus the OR(A,B) variant, which is just as fast.
- Reference relaid: NOT A above A's row, NAND(A,B) between the rows, NOT B below B's row. One crossing is
  left, and no layout can avoid it; it is in open space (`shots/gb-gate-6-v2-solve-ref-canvas.png`).
  Metrics are unchanged (5/5/3).
- Wrong examples: reworded in the story's terms (暗号, 开门). I added one: the two detectors collected by an AND,
  which gives XOR and fails row 1.

## gate-7 选择器 (2-to-1 MUX)

**What I saw**
- This is the first level with three inputs (8 rows) and the first control input. The truth table already
  has a useful feature: tapping a row sets all three switches. But the only cue is a hover tooltip, and no
  level mentions it (see bug B2).
- Natural mistake: AND(A,S) + AND(S,B) + OR, forgetting to invert S. Fail message:
  `第 5 行没通过（A=1，B=0，S=0） 输出 Y 应为 1，实际为 0`. That is clear.
- Base hint 2 relied on "德·摩根" again, and base hint 3 was a bare netlist.
- In the base reference, NOT S sat on S's row, so the wire S→X3 ran underneath it.

**Changes**
- New two-step tutorial:
  1. Target `truth`, `next`: the table now has 8 rows, and tapping a row sets the switches.
  2. Target `input:S`, `toggled`: what S is for (it is not a signal that gets sent out; it chooses whether Y
     follows A or B), then toggle S.

  e2e plays it on phone and tablet. I also played it by hand on the phone
  (`shots/gb-gate-7-phone-v2-tut0.png`, `-tut1.png`). Tapping a truth row during step 1 works at all three
  viewports.
- Hints:
  1. Split the 8 rows by S.
  2. The AND/OR pass formula, then "像上一关那样" detectors.
  3. The answer, plus the case in which each detector outputs 0.
- Reference: NOT moved to (260,230). No wire runs under a part and none cross
  (`shots/gb-gate-7-v2-solve-ref-canvas.png`). Metrics are unchanged (4/4/3).
- Wrong examples: added the forgot-NOT mistake, the most natural one, which fails row 5. I moved the other
  examples to the new layout.

## gate-8 三人表决 (majority, tier boss)

**What I saw**
- The goal is clear. Natural mistake: forgetting the A,C pair. Fail message:
  `第 6 行没通过（A=1，B=0，C=1） 输出 Y 应为 1，实际为 0`.
- Base hint 1 gave the full sum-of-products formula as the first nudge. Base hint 2 named the three NAND
  detectors but did not say how to combine them. Base hint 3 was a bare netlist.
- Stars:
  - Sum of products: ★ (cost 12).
  - MUX(A, C, A⊕B), using the part just unlocked: ★ (cost 8, delay 6).
  - NAND(NAND(A,B), NAND(C, OR(A,B))): ★★★ with only 4 parts.
  - The reference: ★★★.
- The reference has two crossings at the inputs. No layout avoids them with all three pair detectors in one
  column, so I kept it.

**Changes**
- Hints:
  1. "至少两票赞成" means that some pair both voted yes; three groups make exactly three pairs. It says 组 to
     match the story's three groups.
  2. One NAND detector per pair; collecting three needs a 3-input NAND, but the palette NAND has two inputs.
  3. The answer, plus how the AND merges two detectors into one.
- Wrong examples: added the AND-collector slip, which fails row 1.
- Goal, layout and reference are unchanged.

## Other checks

- With all three hints open, the hint card fits inside the canvas area at every viewport I tested:
  - gate-6, the tallest, is 352 px. On the tablet it ends at y=557 and the canvas at y=696. On the phone it
    ends at y=604 and the canvas at y=780.
  - Screenshots: `shots/gb-hints3-phone-gate-8.png`, `shots/gb-hints3-tab-gate-5.png`.
- The long goals (gate-5, gate-6) wrap to two lines in the goal chip on the phone and do not cover the board
  (`shots/gb-goalchip-phone-gate-6.png`).
- On the phone, the gate-7 tutorial's first bubble sits over the brief on the 任务 tab until 下一步 is tapped
  (`shots/gb-gate-7-phone-v2-tut0.png`). The player has just read the brief in the dialogue, so I left it.

## Story requests

None. The briefs and dialogue already fit the changes:
- gate-5: Δ "四块与非门就够".
- gate-6: the brief's "开门信号要快" and Δ's "要快".
- gate-7: Δ "S=0 送真信号 A，S=1 送诱饵 B".

## Checks (final copy)

- `node build.js`: built dist/SPICE-MVP.html (403.7 KiB)
- `node --test tests/`: tests 126, pass 126, fail 0
- `node tests/e2e.js`: PASSED: 219 checks passed, 0 failed (105.5 s). The baseline was 203. The 16 extra
  checks come from e2e playing the new gate-6 and gate-7 tutorials on phone and tablet.

## Bugs outside my files

**B1 [low] logic / editor: autoPlace puts a new part's output pin on its neighbour's input pins**
(`src/logic.js` `autoPlace`, `PLACE_SPOTS`)
- What happens: autoPlace only keeps parts 90 units apart. A 2-input gate is 120 units from input pin to
  output pin (pins at x ±60), so parts placed side by side get interleaved pins.
- Steps: phone 390x844 with hasTouch and isMobile, gate-5. Tap the NAND palette button three times without
  dragging.
- Result:
  - The parts land at (500,300), (500,400) and (400,300).
  - X3's output pin centre is at x=180.4 px, while X1's body starts at x=179 px.
  - X3.Y is 10.3 px from both of X1's input pins.
  - In the screenshot, X3's output-pin circle touches X1's input-pin circles, so they look connected even
    though no wire exists.
  - Tapping 9 px to the right of X3.Y selects X1 instead of starting a wire.
- Evidence: `/home/user/spice-stage/work/design-gate-b/shots/gb-autoplace-gap-phone.png`, made by
  `scratch/gb-autoplace-gap.js`.
- Not the same as REVIEW R6 (the board is drawn small) or R10 (the tie order).
- Suggested fix: make the clearance test footprint-aware. Count a spot as free only if |dx| ≥ 140 or
  |dy| ≥ 100 from every part, or try the spots straight above and below before the ones beside a part.

**B2 [low] ui: the truth-row tap is only discoverable on hover** (`src/ui.js` truth table, around line 679)
- What happens: tapping a truth-table row sets all inputs to that row (`setInputsFromRow`). The only cue is
  the row's `title` tooltip '点一下：把输入设成这一行'. Touch players never see it, and no tutorial before my
  gate-7 one mentions it.
- Why it matters: on 8-row levels (gate-7, gate-8, the adders) it is the quickest way to check the failing
  row named in the fail message.
- Evidence: phone screenshot `/home/user/spice-stage/work/design-gate-b/shots/gb-gate-7-phone-v2-tut0.png`.
  The table has no visible cue; my tutorial bubble is the only explanation.
- Suggested fix: add a visible cue, for example "点一行可以试这一行" next to "8 行测试" in the 真值表 header.
  Or make the row number in the fail message set that row's inputs when tapped.
