# NOTES: design-gate-a (gate-1 to gate-4, first half of 门电路)

I changed only `src/levels/gate-1.js` … `gate-4.js`; copies are in `levels/`. I did not edit story text
(`src/story.js`); the requests for it are listed below. Screenshots are in
`/home/user/spice-stage/out/design-gate-a/shots/` (copies of `/home/user/spice-stage/work/design-gate-a/shots/`).
The playtest scripts are in `/home/user/spice-stage/work/design-gate-a/scratch/`.

## How I played

- **Desktop, 1440x900, real mouse:** every drag goes from pin to pin with `page.mouse`, and every
  palette, hint and run click is a real click. I played every level before and after my changes.
  - `scratch/play-g1.js`: the gate-1 tutorial step by step. With `VW/VH` set it also runs at 1024x768
    (tablet).
  - `scratch/play-g1-mistake.js`: gate-1 with the natural mistake, then the hints.
  - `scratch/play-level.js <id> <tag>`: gate-2/3/4. Each run reads the dialogue, brief and goal, makes one
    natural mistake and reads the fail message, takes the hints one at a time, solves by hand and goes
    for 3 stars.
- **Phone, 390x844 with hasTouch and isMobile, taps only** (`scratch/play-phone.js`): the whole gate-1
  tutorial, and gate-4 from the first try to 3 stars.
- **Tablet, 1024x768:** the gate-1 tutorial.
- **Exhaustive search** (`scratch/search.js`): every small gate circuit within each palette, scored with
  `runLevel`, so I know all the 2- and 3-star answers.
- **Reference layouts** (`scratch/ref-layouts.js`): `shots/ref-gate-1..4.png`, all clean.

## Ramp (mos-5 → gate-5)

| level | idea | ref parts / wires | par (parts/cost/delay) |
|---|---|---|---|
| mos-5 | build the NAND "brick" from 4 MOSFETs | 4 / 11 | – |
| gate-1 | tie both inputs together: NAND becomes NOT (tutorial) | 1 / 3 | 1/1/1 |
| gate-2 | double negation: NAND + NOT = AND | 2 / 4 | 2/2/2 |
| gate-3 | De Morgan: ask when the bell is *silent*; 非(… 且 …) is one NAND | 3 / 5 | 3/3/2 |
| gate-4 | the other reading: 非(A 或 B) = 非A 且 非B, in at most 3 parts | 3 / 5 | 3/4/3 |
| gate-5 | XOR from 4 NANDs (first real search) | 4 / 9 | – |

**Before my changes**, these were the problems:
- gate-1's tutorial dictated every wire, so the player never saw why both inputs are needed.
- gate-2's first hint already said "只差一个非".
- gate-3's first hint was the whole De Morgan formula.
- gate-4 could be solved by rebuilding gate-3's OR and appending a NOT, with full 3 stars. That made it
  gate-2's "append a NOT" idea again. The REVIEW had flagged this, and holding back OR alone did not
  prevent it.

**After my changes**, each level has one idea that the player discovers, and the hints climb from a
question to the answer. The difficulty rises steadily: 3 → 4 → 5 → 5 wires. gate-4 is also the first
part limit of the tier. gate-5 is still a big jump (9 wires), but that belongs to the second half of the
tier.

## gate-1 非门

**Observed (base):**
- The tutorial was 7 steps: place NAND, wire A→X1.A, wire A→X1.B, wire X1.Y→Y, netlist, run. The player
  just traced the answer. The sentence "一个信号可以同时送到好几个地方" explained nothing about *why*.
  It passed 3 stars without any thinking (`shots/g1base-result.png`).
- The natural mistake is to wire only one input. The run then fails with
  "第 2 行没通过（A=1） 输出 Y 应为 0，实际为 1", and the live chip says
  "X1 的输入 B 没有连接，按 0 处理" (`shots/g1v3-fail.png`). Both messages are clear.
- The hints were already a good nudge → narrower → answer ladder (`shots/g1v3-hints.png`). I kept them.

**Changed:**
- The tutorial is now a 9-step experiment:
  1. The welcome step also says what a NAND does.
  2. The player wires only A→X1.A and X1.Y→Y.
  3. "拨一下开关 A，盯着灯看。" The lamp stays lit, and the live chip shows
     "X1 的输入 B 没有连接，按 0 处理" (`shots/g1v4-step5-after.png`).
  4. The bubble explains the result: the empty pin reads 0, and anything NAND 0 is 1. Then it asks for
     the second wire to B.
  5. "再拨几下 A". Now the lamp follows the switch inverted (`shots/g1v4-step7.png`).
  6. Netlist step: "X1 A A Y NAND", both inputs on 节点 A.
  7. 「运行测试」.
- Every reference wire and part is still placed by the tutorial. Wording follows the contract: 零件栏,
  引脚, 节点, 网表, 真值表, 「运行测试」.
- wrong[1].why now names the effect the player sees: "空着的引脚按 0 算，与非门永远输出 1，灯一直亮".

**Why:**
- The player now *sees* the idea instead of copying it.
- They also learn the gate-mode rule "an empty input reads 0". That rule explains the most common slip in
  gate-2..4: a forgotten input wire.

**Re-played:**
- Desktop (`g1v4-*`), tablet 1024x768 (`g1tab-*`) and phone taps (`shots/ph-g1-step5-after.png`,
  `ph-g1-step7-after.png`, `ph-g1-result.png`).
- Every step advanced and the result was 3 stars.
- A player who is ahead of the tutorial is safe: ui.js `showStep` auto-skips steps whose wire already
  exists.

## gate-2 与门

**Observed (base):**
- No tutorial; palette NAND, NOT. The brief is clear (two keys, the door opens only with both).
- Mistake (NAND only): "第 1 行没通过（A=0，B=0） 输出 Y 应为 0，实际为 1" (`shots/g2base-fail1.png`).
- Hint 1 ("与门和与非门只差一个“非”") was already the idea, and hint 2 was the answer in words.
  Nothing was left to discover.
- NAND + NOT gives 3 stars. The auto-placed NOT lands at (500,400), below the NAND, so its wire doubles
  back (`shots/g2base-wired-autoplace.png`, bug B1).

**Changed:**
- The hints are now:
  1. "与非 = 先“与”、再“非”。多出来的那个“非”，怎么抵消掉？"
  2. "再“非”一次就抵消了：先用与非门算出 非(A 且 B)，再接一个非门把它取反。"
  3. The answer, unchanged.
- wrong[2].why now says why the circuit is wrong ("两个非门的输出接到了同一盏灯上：两路信号打架"),
  where before it only described it.
- New wrong[3]: B left unconnected. Its why is "钥匙 B 没接上：空着的输入按 0 算，两把钥匙都插上门也不开".

**Why:**
- The hints are now a real ladder.
- The new wrong example covers the most likely wiring slip and uses the rule taught in gate-1.
- I kept the level without a tutorial: it is the first unguided level, with 2 parts and 4 wires.

**Re-played** (`shots/g2v2-hint1.png`, `g2v2-hint2.png`, `g2v2-result.png`): fail → hint 1 → hint 2 →
solved, 3 stars.

## gate-3 或门

**Observed (base):**
- Mistake (AND only): "第 2 行没通过（A=0，B=1） 输出 Y 应为 1，实际为 0".
- Hint 1 was the complete formula "A 或 B = 非(非A 且 非B)" (`shots/g3base-hint1.png`).
- Building that formula literally (NOT, NOT, AND, then NOT) passes with only 1 star: cost 5 > 3,
  delay 4 > 2 (`shots/g3base-result-literal.png`). The auto-placed 4-part layout is spaghetti
  (`shots/g3base-literal-wired.png`, bug B1).

**Changed:**
- The hints are now:
  1. "反过来想：集合铃什么时候不响？只有一种情况。"
  2. "铃不响 = 非A 且 非B，所以铃响 = 非(非A 且 非B)：这就是德·摩根定律。而“非(… 且 …)”正好是一块与非门。"
  3. The answer, unchanged.

**Why:**
- The player now finds the silent case (非A 且 非B) on their own.
- Building it (NOT, NOT, AND) fails on row 1 because it is exactly inverted (`shots/g3v2-fail2.png`).
  Adding a NOT passes with 1 star (`shots/g3v2-result1.png`).
- Hint 2 then names De Morgan and shows that 非(… 且 …) is one NAND, which gives 3 stars
  (`shots/g3v2-result3.png`).
- The stars now push the player from the literal translation to the NAND merge. gate-4 then needs the
  reverse merge (NAND + NOT = AND).
- The search (≤ 3 parts) finds 16 three-star circuits (cost 3, delay 2) and 16 two-star ones
  (delay 3). No OR uses fewer than 3 parts.

## gate-4 或非门

**Observed (base):**
- The natural first try after gate-3 is gate-3's OR (NOT, NOT, NAND) plus a NOT. That passed with
  **3 stars**: cost 4 = par, delay 3 = par. The only blemish was "零件数 4 / 3 还能更好"
  (`shots/g4base-result-ornot.png`). So the level was gate-2's "append a NOT" idea again, even with OR
  held back.
- Hint 1 was the formula itself ("上一关的历史档案：非(A 或 B) = 非A 且 非B"), and hint 2 was the answer
  in words.

**Changed:**
- `maxParts: 3`.
- The goal is now "Y = 非(A 或 B)：只有 A=0 且 B=0 时 Y=1。没有或门，最多 3 个零件。"
- The hints are now:
  1. "再读一遍目标里的“只有 A=0 且 B=0 时 Y=1”。这里面藏着一个“且”。"
  2. "先造“或”再取反，要 NOT、NOT、NAND、NOT 四个零件，超了。可 NAND 后面跟一个 NOT，合起来就是一个 AND。"
  3. The answer, unchanged.
- Palette (NAND, NOT, AND; OR held back, as `tests/levels.test.js` requires), reference solution and wrong
  examples are unchanged.

**Why:**
- The OR + NOT detour and the 4-NAND NOR no longer fit. The player has to see that the NAND + NOT they
  wanted is one AND, which is De Morgan's other reading.
- Search result (≤ 3 parts): every NOR is two inverters plus an AND. That gives 16 three-star circuits
  (cost 4, delay 3) and 16 two-star ones (delay 4, e.g. AND(NAND(B,B), NAND(A,¬B))). Nothing smaller
  works.

**Re-played:**
- Desktop (`shots/g4v2-fail-or.png`, `g4v2-limit-toast.png`, `g4v3-hint2.png`, `g4v2-result.png`):
  1. The 3-part OR fails with "第 1 行没通过（A=0，B=0） 输出 Y 应为 1，实际为 0".
  2. Clicking a 4th NOT is refused with a toast.
  3. After hints 1 and 2, swapping the NAND for an AND gives 3 stars.
- Phone taps (`shots/ph-g4-or-wired.png`, `ph-g4-limit.png`, `ph-g4-result.png`): the same path, 3 stars.

## Story requests (src/story.js is not mine)

1. **gate-4, brief or dialogueBefore:** give the new 3-chip limit a reason in the story.
   - Option: append to the brief "门口的控制盒很小，最多塞得下 3 块芯片。"
   - Option: after Δ's "没有或门，就再请德·摩根帮个忙。" add 小伏: "控制盒也小，只塞得下三块芯片。"
   - Why: the goal now says "没有或门，最多 3 个零件。". The story explains the missing OR but not the limit.
2. **gate-4, dialogueAfter (optional):** add a Δ line that names what the player just did, e.g.
   "与非门后面跟个非门，就是与门。少一块芯片，就少一个破绽。"
   - Why: the level's insight (NAND + NOT = AND) is never said after the solve.
3. **Keep in sync:** these texts quote the story.
   - gate-1 tutorial step 7 quotes "电荷不足（A=0）时灯就亮" and step 9 quotes 小伏's "提醒灯".
   - gate-2 wrong[3] uses the two keys.
   - gate-3 hint 1 uses "集合铃".

   If those story words change, tell the level owner.

## Bugs outside my files

These do not repeat REVIEW-sprint1.md items. Related items are named.

### B1 [medium] Auto-placed parts are packed and placed right to left, so chains double back

Area: `src/logic.js:273-291` `autoPlace`; `src/editor.js:392`.

Steps:
1. At 1440x900 open gate-4 (or gate-3).
2. Click NOT, NOT, NAND in the 零件栏. The parts land at X1 (500,300), X2 (500,400) and X3 (400,300):
   the third part goes *left* of the first, 100 units away.
3. Wire A→X1.A, B→X2.A, X1.Y→X3.A, X2.Y→X3.B, X3.Y→Y.

Result: the wires from X1 and X2 run back to the left across the part bodies.

Evidence:
- `shots/g4v2-limit-toast.png`
- `shots/g3base-literal-wired.png` (4 parts)
- `shots/ph-g4-or-wired.png` (phone, 390x844)
- `shots/g2base-wired-autoplace.png` (gate-2: the 2nd part goes under the 1st)

Dragging parts is never taught in any tutorial, so a new player lives with this layout. This is not
REVIEW R10, which was about tie order and is fixed.

Fix:
- Place new parts left to right: the next free column right of the right-most part, step ≥ 180 units,
  same y as the board centre, then alternate rows. Or require ≥ 150 units of horizontal clearance.
- Also teach dragging once.

### B2 [medium] On the phone, the delete-undo toast stays on top of the result card

Area: `src/ui.js:1244` `showResult` never calls `dismissToast()`; `placeToast` (`ui.js:1869`).

Steps (390x844, touch, normal speed; `scratch/toast-result.js`):
1. In gate-2 (reference circuit plus a stray IN:A→X2.A wire), tap the stray wire, then 删除. The toast
   "已删除一根导线。撤销" appears for 5 s.
2. Tap 运行测试 at once. The result card appears 2.3 s later, and the toast sits over its buttons:
   - toast: x98-293, y690-768
   - 撤销: x127-182, y723-757 (elementFromPoint returns this button)
   - 下一关: x207-357
   - 再优化一次: x56-197

Result:
- A tap at (230,740), on the left of 下一关, is swallowed.
- A tap at (154,740), on the right half of 再优化一次, triggers 撤销. The circuit behind the "电路通过 ★★★"
  card is restored with the stray wire (canvas wires 5, saved wires 5, simStatus conflict, Y=X).
- Closing the card shows the broken circuit, and that circuit is saved.

Evidence:
- `shots/toast-on-result.png`
- `shots/toast-on-result-after.png`
- `shots/toast-undo-editor.png`
- `shots/ph-g4-result.png` (the "已删除 X3。撤销" toast over the result card again)

Related but different: REVIEW R7 (toast over 运行测试; that fix now parks the toast exactly where the
phone result buttons are) and REV-15 (toasts survive screen changes).

Fix:
- Call `dismissToast()` in `showResult` (and when any overlay opens).
- Or ignore the undo while `S.resultEl` is open.

### B3 [low] Gate-mode result card says "还能更好" for parts on a 3-star result

Area: `src/ui.js:1249-1261`.

In gate mode, 零件数 is not a star criterion: its star label is empty. Still, the row shows the amber
"还能更好" whenever parts > par, so the player is told to improve something that earns nothing.

Evidence:
- `shots/g4base-result-ornot.png` (base gate-4: 3 stars plus "零件数 4 3 还能更好").
- Still reachable in this copy (checked in node with `runLevel`): replace the AND by NAND + NOT in
  gate-8's reference (6 parts vs par 5) or add-1's (3 vs 2). Both give 3 stars with the same cost and
  delay.

Fix: in gate mode show the parts row as neutral (no "还能更好"), or mark it "仅供参考".

### B4 [low] Run-time conflict message says 网络 where the game teaches 节点

Area: `src/logic.js:941`.

The fail banner and live chip say "…连到了同一个网络 Y". The manual and gate-1's tutorial say 节点.
NOTES-fixes (line 39) keeps 网络 in *parser* errors because the contract example uses it, but this
message is the canvas run/live-chip message.

Evidence:
- `shots/g2-conflict-fail.png` (1440x900, gate-2: two NOT outputs on Y give
  "两个输出接在了一起：X1 的输出 Y、X2 的输出 Y 连到了同一个网络 Y").
- `shots/toast-undo-editor.png` (phone live chip).

Fix: "…接到了同一个节点 Y".

## Suggestions (not bugs)

- After a failed run, show the actual value for every row; today the run stops at the first failing row.
  An inverted circuit, like gate-3's NOT, NOT, AND, would be obvious at a glance.
- ui.js never shows `wrong[].why`. When a failing circuit has the same truth table as one of the level's
  wrong examples, the fail banner could add that why as a diagnosis. The whys in my levels are written
  for players.

## Checks (in /home/user/spice-stage/work/design-gate-a)

- `node --test tests/`: `# tests 126`, `# pass 126`, `# fail 0`
- `node build.js`: `built dist/SPICE-MVP.html (400.7 KiB)`
- `node tests/e2e.js`: `PASSED: 204 checks passed, 0 failed (81.4 s)` (the base had 203)
