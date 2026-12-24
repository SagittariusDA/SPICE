# NOTES v1.1 r4-hints: the last hints (player request 5) and a few level texts

Branch `v11-r4-hints`, from master 9e77c78, 2026-12-23.

Player request 5 (verbatim): 「最终的hint也不要直接给出最优答案，而是给出提示，让玩家能比较容易地自己找出最终答案。」

fix-hints brought seven levels under the lead's last-hint standard (gate-2, gate-4, gate-5, gate-7, add-2, add-3,
mos-4). This round brings the other eight under it (mos-2, mos-3, mos-5, gate-1, gate-3, gate-6, gate-8, add-1),
writes down mos-1 as the one exception, and fixes four text findings from the v1.1 playtests (desktop F13 and F16,
phone F12 and F13). The standard, in the words of two bullets of CONTRACT §6:

> Hint 3 leaves one real step. The step must not be printed in any hint, the goal, the tutorial, the client, the
> brief, the dialogue before the level, the tier intro, a part's tooltip, or the previous level's pass card (its
> 历史档案 fact, the new part's text and the dialogue after it). A question whose answer is a name or formula from
> hint 1 or 2, or a part's tooltip definition, is a lookup, not a step. Hint 3 is still a strong nudge: a stuck
> player who has read all three hints should earn ★★★ in a minute or two, without trying many parts.

On the guided tutorial levels (mos-2, gate-1, add-1) the tutorial bubbles are left out of the "printed" check.

2026-12-23, repair round: the verifier's five new problems (NP-1 … NP-5) are handled in "Repair round" at the end.
It replaces gate-3's hint 3 and add-3's goal as quoted below, the proposed 说明 wording, the reason given for
mos-1's exception, and gate-3's card size; the sections below say where.

## Summary

| Item | What | Status | Where |
| --- | --- | --- | --- |
| H-1 | hint 3 of mos-3, mos-5, gate-3, gate-6, gate-8 | fixed | `hints[2]` of each level file; gate-3's comment |
| H-2 | tutorial levels mos-1, mos-2, gate-1, add-1 | fixed; mos-1 is the written exception | `hints` of mos-2, gate-1, add-1 (add-1 also hint 2); mos-1 hint 2 and two bubbles (quotes) |
| H-3 | the standard enforced for all 16 levels | fixed | `tests/hints-steps.test.js`, CONTRACT §6 |
| H-4 | gate-7 hint 2 spacing around = | fixed | gate-7 `hints[1]`; check in `tests/levels.test.js` |
| H-5 | gate-7 goal opened with C notation | fixed | gate-7 `goal`; check in `tests/levels.test.js` |
| H-6 | add-3 switch order against the 真值表 columns | fixed with a goal sentence; switches not moved | add-3 `goal`; check in `tests/levels.test.js` and `tests/e2e-hints-gate.js` |
| H-7 | quote style | fixed | mos-1 hint 2 and bubbles 3 and 6, gate-4 hint 1; rule in CONTRACT §6; check in `tests/levels.test.js` |

Open items for other owners are under "Left, and why" at the end, updated under "Repair round": the 说明
sentence in `src/ui.js` (wording given), rule 8 of `text/PROMPT-rewrite-story.md` (`tests/prompt.test.js` fails
until it is updated; patch given), four older hints with a two-character last row, and the goal chip at 820 and
900 px wide (pre-existing).

## Files changed

- `src/levels/mos-1.js`: hint 2 and tutorial bubbles 3 and 6 (quotes only).
- `src/levels/mos-2.js`, `mos-3.js`, `mos-5.js`, `gate-1.js`, `gate-6.js`, `gate-8.js`: hint 3.
- `src/levels/gate-3.js`: hint 3 and the comment above the level.
- `src/levels/gate-4.js`: hint 1 (quotes).
- `src/levels/gate-7.js`: goal and hint 2.
- `src/levels/add-1.js`: hints 2 and 3.
- `src/levels/add-3.js`: goal, and a comment that says why the switches keep their order.
- `tests/hints-steps.test.js`: STEPS for the eight levels, mos-1 as the listed exception, the coverage test,
  claims tests for the eight levels, and `says()` anchors in every claims test.
- `tests/levels.test.js`: four new checks (spacing around =, plain goals, quotes, switch order). Nothing removed.
- `tests/e2e-hints-gate.js`: all 16 levels instead of the gate tier, the goal chip check, the last-row check.
- `docs/CONTRACT.md` §6: the Hints paragraph.
- `docs/NOTES-v11-fix-hints.md`, `NOTES-v11-hints-gate.md`, `NOTES-v11-hints-mos-adder.md`: dated lines where a
  statement went stale.

## H-3: how the standard is checked

`tests/hints-steps.test.js` holds, for every level under the standard, an entry in `STEPS`:

- `step`: the step hint 3 leaves, in English.
- `give`: patterns that would print the step. They are checked against the three hints and against everything
  else the player reads for that level (`shownText`): the goal, the tutorial bubbles, the client, the brief,
  the dialogue before the level, the tier intro, the tooltips of the palette parts, and the previous level's
  pass card (its fact, the unlocked part's tooltip, the dialogue after it).
- `hintsOnly`: broader patterns checked against the hints only, such as the name of the part that is the answer
  (gate-3: NAND, 与非; gate-6: OR, 或门, 取反; gate-8: AND, 与门; add-1: XOR, 异或).
- `OLD`: the texts that gave each step away; a test proves the patterns catch every one of them.

`GUIDED` is computed, not listed: a level is guided when its tutorial asks for every part and every wire of the
reference. It finds mos-1, mos-2, gate-1 and add-1; on those `shownText` leaves the bubbles out. `EXCEPTIONS`
holds mos-1 alone, with its reason. The coverage test fails when a level is in neither or in both, and checks that
mos-1's reason still holds (empty 零件栏, a reference of one wire from A to Y, a goal that starts with "Y = A：",
a brief that says 缺一根导线, a hint 3 that ends on 「运行测试」).

Every claim a hint makes is proven in the simulator by a claims test for that level. Each claims test starts with
`says(id, n, ...patterns)`, which asserts that hint n still says the sentences the test proves; a reworded hint
fails there until its claims are proven again. `circuitsFor()` searches every circuit of up to n palette parts
under a cost cap (gate-3 and gate-7 use it to prove a part count is the minimum).

For the hints' part counts I also ran an exhaustive search of small circuits (scratch `gsearch.js`: every palette
part type, every way to wire it to the inputs and earlier parts, kept if every 真值表 row is right, then graded by
`SPICE.runLevel`). The results are quoted per level below; logs are in the scratch folder.

## H-1 and H-2, per level

Star targets come from `SPICE.runLevel(level, empty).par`. "Path" is what a stuck player does after hint 3.

### mos-2 N 管下拉 (guided)

- Old hint 3: 「门口有人（A=1）时 NMOS 要导通，没人（A=0）时要断开。G=1 才导通，所以栅极 G 要在有人时是 1、没人时是 0：哪个信号正好这样？」
  It answered its own question: a signal that is 1 when someone is there and 0 when not is A.
- New hint 3: 「门口有人（A=1）时灯要灭，NMOS 得导通；没人（A=0）时灯要亮，它得断开。照 NMOS 的导通条件，栅极 G 接哪个信号，两行才都对？」
- Step left: put hint 1's condition (G=1 conducts) against the two rows: G must be 1 when A=1 and 0 when A=0, so
  G goes to A.
- Proof (claims test): the rows are A=0 → Y=1 and A=1 → Y=0; with hint 2's wires, G on VDD gives Y=0 on both rows,
  G on GND gives Y=1 on both rows, and of G on A, VDD, GND, Y or left open only G on A passes, with ★★★ (1 part).
- Path: a handful of signals at most (A, VDD, GND, Y); reasoning gives A at once.

### mos-3 P 管上拉 (H-1)

- Old hint 3: 「电量不足（A=0）时 PMOS 要导通，电量正常（A=1）时要断开。G=0 才导通，所以栅极 G 要在电量不足时是 0、正常时是 1：哪个信号正好这样？」
  Same flaw as mos-2's.
- New hint 3: 「电量不足（A=0）时灯要亮，PMOS 得导通；电量正常（A=1）时灯要灭，它得断开。照 PMOS 的导通条件，栅极 G 接哪个信号，两行才都对？」
- Step left: G=0 conducts (hint 1), so G must be 0 when A=0 and 1 when A=1: G goes to A.
- Proof: rows A=0 → Y=1, A=1 → Y=0; with hint 2's wires, G on GND gives Y=1 on both rows, G on VDD gives 0 on
  both, and of A, VDD, GND, Y or open only G on A passes, ★★★.

### mos-5 CMOS 与非门 (H-1)

- Old hint 3: 「接 GND 的一路排纵队，接 VDD 的一路并肩站，4 只管子就能拿三颗星。排纵队，就是让一只 NMOS 的 S 接另一只的 D。每一路的两个栅极 G，怎么分给 A 和 B？」
  It answered hint 2's question (which path is series, which parallel) and left only a lookup.
- New hint 3: 「4 只管子就够三颗星：每一路两只，栅极一只接 A、一只接 B。A=1、B=0 时，每一路都是一只导通、一只断开，可 Y 得接到 VDD、不能接到 GND。那么，哪一路排纵队，哪一路并肩站？」
- Step left: with one transistor on and one off, a 纵队 (series) path is open and a 并肩 (parallel) path conducts;
  Y must reach VDD and not GND, so the VDD path stands 并肩 and the GND path 排纵队. Hint 2 defines both words.
- Proof: NMOS in series reach GND only at A=1, B=1; in parallel when either conducts; PMOS in series reach VDD only
  at A=0, B=0, in parallel when either conducts; at A=1, B=0 Y must be 1; of the four series/parallel choices with
  the gates split between A and B only series to GND with parallel to VDD passes, with 4 parts and ★★★.
- Path: one row to reason about, two choices.

### gate-1 非门 (guided)

- Old hint 3: 「看真值表里 A=1 那一行：Y 要是 0，与非门的两个输入就必须都是 1——这时开关 A 正好是 1。一个引脚可以连出好几根导线；空着的输入引脚按 0 算。」
  It printed the step: A on both inputs, and that one pin can take two wires.
- New hint 3: 「只把开关 A 接到一个输入引脚时，另一个空着，按 0 算：与非门一直输出 1，灯一直亮。要让两个输入永远一样，另一个输入引脚该接到哪里？」
- Step left: the second input goes to switch A too, a second wire from the same pin. The hints do not say that a
  pin can take several wires; the tutorial bubbles (left out on guided levels) do.
- Proof: A on input A only, or on input B only, gives Y=1 on both rows (the lamp stays on); hint 2's 1 与非 1 = 0,
  0 与非 0 = 1; both inputs on A get ★★★ (1 part).

### gate-3 或门 (H-1)

- Old hint 3: 「照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件；三星解法只要三个。AND 后面跟一个 NOT，合起来是哪一块芯片？」
  It named the pair; the chip was then a tooltip lookup (NAND: 两个输入都为 1 时输出 0).
- New hint 3: 「照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件，只有一颗星。三星解法只要三个：其中有两个相连的零件，能换成零件栏里的一块芯片。是哪两个零件，又该换成哪一块？」
- Step left: find that the AND and the NOT after it are one NAND (the same kind of step gate-4's hint 3 asks for).
- Proof: the literal build passes with ★ and 4 parts; AND then NOT has the truth table of the NAND chip and of no
  other palette part; a NOT into one AND input is no chip; NAND(非A, 非B) gets ★★★ with 3 parts; no circuit of
  2 parts or fewer with cost ≤ 3 computes Y.
- Exhaustive search (up to 3 parts, cost ≤ 3): 8 correct circuits, 4 of them ★★★, all NAND(非A, 非B) with 非 as
  NOT or NAND(x, x). So "三星解法只要三个" is exact.
- Path: three connected pairs to look at (two NOT→AND, one AND→NOT), three chips.
- Repair round: this hint 3 left too shallow a step (NP-3) and was replaced by
  「照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件，只有一颗星；三星解法只要三个。得省掉一块：怎么省？」; see NP-3.

### gate-6 同或门 (H-1)

Targets: ★★ cost ≤ 5, ★★★ delay ≤ 3.

- Old hint 3: 「“都是 0”的探测器只该在 A=0、B=0 时输出 0。像造或非门时那样，先把 A、B 各自取反，“都是 0”就成了“都是 1”。（零件栏里也有一个门只在都是 0 时输出 0。）」
  It printed the step (invert first) and pointed at the OR.
- New hint 3: 「汇总的与非门算 1 级，两个探测器就都得在 2 级以内。与非(A, B) 只要 1 级；“都是 0”的探测器只该在 A=0、B=0 时输出 0。2 级以内，它怎么搭？」
- Step left: build the "both 0" detector within 2 levels: OR(A, B) (its tooltip says it outputs 1 whenever an
  input is 1, so it is 0 only at A=0, B=0), or NAND(非A, 非B).
- Proof: XOR + NOT passes one level over the challenge (hint 1); the challenge is delay 3 and a NAND is 1 level;
  NAND(A, B) is 0 only at A=1, B=1 (hint 2); OR as the detector gets ★★★; NOT, NOT and a NAND as the detector get
  ★★★; a NOR there fails; an XOR there is too slow for ★★★.
- Exhaustive search (up to 5 parts, cost ≤ 5, delay ≤ 3): 5 circuits, all NAND(NAND(A, B), D) with D = OR(A, B)
  (3 parts) or NAND(非A, 非B) with 非 as NOT or NAND(x, x) (5 parts). The hint promises no part count.
- Path: of the palette parts, only NAND, NOT, AND and OR take 2 levels or fewer, and of the two-input ones only OR
  outputs 0 at A=0, B=0 and on no other row.

### gate-8 三人表决 (H-1)

Targets: ★★ cost ≤ 6, ★★★ delay ≤ 4.

- Old hint 3: 「三输入的与非门：三个输入都是 1 才输出 0。“三个都是 1”，就是“其中两个都是 1”且“第三个也是 1”。先用哪个门算出“两个都是 1”？一共 5 个零件就够。」
  It printed the split, and the gate for 「两个都是 1」 was the AND tooltip.
- New hint 3: 「三输入的与非门可以用两块零件拼：最后一块是两输入的与非门，只在两个输入都是 1 时输出 0。要它只在三个探测器都输出 1 时输出 0，它的两个输入各接什么？算上探测器，一共 5 个零件就够。」
- Step left: one input takes one detector, the other an AND of the other two detectors.
- Proof: the palette NAND has two inputs (hint 2); NAND(x, AND(y, z)) is 0 exactly when x, y and z are all 1, on
  all 8 combinations; on every 真值表 row Y is 0 exactly when every detector outputs 1; three detectors plus that
  pair get ★★★ with 5 parts.
- Exhaustive search (up to 6 parts, cost ≤ 6, delay ≤ 4): 48 ★★★ circuits: 3 with 5 parts (the hinted shape, one
  per choice of the lone detector), 3 with 4 parts (NAND(NAND(x, y), NAND(z, OR(x, y)))), 42 with 6. "5 个零件就够"
  is true; it does not claim 5 is the minimum.
- Path: the last NAND has two inputs and there are three detectors, so one input takes a pair; the pair must be 1
  only when both detectors are 1, which is the AND tooltip once the player has found that.

### add-1 一加一等于十 (guided; hints 2 and 3)

Targets: ★★ cost ≤ 6, ★★★ delay ≤ 3.

- Old hint 2: 「看 S 那一列：只有 A、B 不一样时才是 1，这是哪个门？C 那一列：两个都是 1 才为 1，又是哪个门？」 It
  described S by the XOR tooltip, so S was a lookup.
- Old hint 3: 「S 那一列就是异或门 XOR；C 那一列也是一个你造过的门。两个门都要接 A 和 B：一个开关的引脚可以连出好几根导线。2 个零件就能拿三颗星。」 It named XOR.
- New hint 2: 「S、C 两列各是一个门的输出。C 那一列只有 1+1 那行是 1：两个都是 1 才为 1，正是你造过的与门 AND。S 那一列又是哪个门？」
- New hint 3: 「S 那一列依次是 0、1、1、0：A、B 怎样的时候它才是 1？这样的门，你在门电路层级造过。两个门都要接 A 和 B，用 2 个零件就能拿三颗星。」
- Step left: read the S column as "1 exactly when A and B differ", and know that gate as XOR (built in gate-5).
- Proof: the rows run 0+0, 0+1, 1+0, 1+1; C reads 0, 0, 0, 1 and is the AND; S reads 0, 1, 1, 0 and is the XOR;
  gate-5 is a gate-tier level whose goal is Y = A 异或 B and which unlocks XOR; AND and XOR on A and B get ★★★ with
  2 parts.
- Exhaustive search (up to 6 parts, cost ≤ 6, delay ≤ 3): 33 ★★★ circuits; the only 2-part one is AND + XOR.
- The sentence about one pin feeding several wires went: gate-1 taught it, and add-1's tutorial shows it.

### mos-1 接通: the written exception (H-2)

The goal (Y = A：开关拨到 1 灯亮，拨到 0 灯灭。), the brief (中间缺一根导线) and the dialogue before the level already
say the whole answer: one wire from switch A to lamp Y, with an empty 零件栏. No step can be left, so the hints teach
how to wire, and hint 3 stays a how-to:

> 拖不出导线？也可以先点一个引脚，再点另一个。连好后拨一下开关 A，灯 Y 跟着亮灭就说明接通了；最后点「运行测试」。

Only hint 2 changed (「引脚」, H-7). CONTRACT §6 names the exception and its reason, and the coverage test checks
that the reason still holds.

Repair round (NP-2): the goal does not say the wire. It is Y = A, which leaves nothing to choose; the brief
(中间缺一根导线) and Δ's line before the level (开关和灯之间，缺一根导线。) say it. CONTRACT §6 now gives that reason.

The 说明 says of all hints 「提示从浅到深，最后一条只指方向，不直接给答案。」 (`src/ui.js`, the manual dialog), which
is no longer true for mos-1. Proposed wording, to replace that sentence (I did not edit `src/ui.js`):

> 提示从浅到深，最后一条只指方向，不直接给答案。只有第一关「接通」例外：它的目标已经说出接法，提示教的是怎么连线。

Repair round (NP-2): this wording is replaced, because mos-1's goal does not say how to wire. The new wording is in
CONTRACT §6 and under NP-2.

## H-4: spacing around =

gate-7 hint 2: 「“B 通过”= B 且 S，…」 → 「“B 通过” = B 且 S，…」. The new check in `tests/levels.test.js` reads every
goal, hint and tutorial bubble: an = has a space on both sides (Y = 非 A) or on neither (A=1, 1+1=10). On master it
finds this one slip and no other (scratch `scan-slips.js` lists all, not only the first). The story text has none.

## H-5: gate-7's goal

「Y = S ? B : A：S=0 时 Y=A，S=1 时 Y=B。」 → 「S=0 时 Y=A，S=1 时 Y=B。」. The ternary went; the plain sentence was
already the whole goal. The new check fails on any goal with an ASCII ? or :. No other goal had one.

## H-6: add-3's switches against the 真值表 columns

The board stacks A1, B1, A0, B0; the 真值表 columns are A1 A0 B1 B0. I built the reference circuit with the
switches in table order and compared screenshots with the shipped order at 1440×900 and 390×844 (scratch
`shots/h6-add3-tableorder-*.png`, `shots/h6-add3-shipped-*.png`). In table order A0's wire to the HA crosses
B1's wire to the FA; in the shipped order no input wires cross. The crossing cannot be routed away: the FA takes
A1, B1 and the HA A0, B0, so table order interleaves the two pairs. Moving the switches would make the wiring
worse, so they stay, and the goal says it in one short sentence:

- Goal: 「A1 A0 + B1 B0 = S2 S1 S0，S2 是最高位的进位。例：11 + 01 = 100（3 + 1 = 4）。」 →
  「A1 A0 + B1 B0 = S2 S1 S0，S2 是进位。例：11 + 01 = 100（3 + 1 = 4）。开关按位分组。」
- 最高位的 went so that the canvas goal chip stays one line at 1024 px wide: with a second line the chip covers
  switch A1 at 1024×600. Measured (scratch `chip-candidates.js`): the chosen text is one line, 34 px tall, 9 px
  above A1. S2's lamp is the top one and the goal still calls S2 the carry.
- Repair round (NP-4): the goal above wrapped badly and was reordered:
  「A1 A0 + B1 B0 = S2 S1 S0。例：11 + 01 = 100（3 + 1 = 4）。开关按位分组。S2 是进位。」, with no-break spaces in the
  example. The chip is still one line at 1024 px. See NP-4.

Other levels: the new check sorts every level's switches by board position and compares them with the table. Only
gate-7 and add-3 differ. gate-7 (board A, S, B) already says so in its tutorial (中间的 S 是选择开关…); the check
lists both as explained exceptions. The lamps follow their columns on every level.

Saved circuits: wires refer to pins by name (`IN:A1.P`), not by position. Scratch `save-load-add3.js` saved add-3's
reference (moved around) in the master build, loaded that save in the branch build as shipped and with the switches
in table order: the circuit loads unchanged (parts, positions, wires), passes with ★★★, and the page logs no
console errors or warnings. All checks ok.

`tests/e2e-hints-gate.js` gained `goalChipClear`: with the reference on the board, the goal chip covers no switch,
lamp or part, on all 16 levels at 1024×768, 1024×600, 390×844 and 360×740.

## H-7: quotes

Rule, now in CONTRACT §6: 「」 for the names of buttons, tabs and UI terms (「运行测试」, 「引脚」, 「期望」) and for
text quoted from the screen; “” for in-world phrases and logic words (“A 通过”, “至少两票赞成”, “探测器”, “且”).

Fixed: mos-1 hint 2 (“引脚” → 「引脚」), gate-4 hint 1 (it quotes its goal: “只有 A=0 且 B=0 时 Y=1” → 「…」), and
mos-1 tutorial bubbles 3 and 6 (“引脚”, “期望”, “实际” → 「」). The bubbles are tutorial text, a little beyond "hints
and goals"; I changed them because hint 2 and bubble 3 introduce the same word and should agree. They are two
quote swaps; revert them if the lead wants the bubbles untouched (the check would then need the bubbles left out).
Bubble 3 still says 开关右边 as on master: the position-word check covers hints, the bubble points at the pin
itself, and the pin sits to the right of the switch on every device. I left that word alone.

The check reads goals, hints and bubbles: a UI word from a fixed list may not stand in “”, text quoted from the goal
may not stand in “”, and 「」 may hold only a UI word or goal text. The story text and `src/ui.js` have no UI word in
“”.

## Hint card: last rows

While checking the cards I found hint texts that leave one or two characters alone on the card's last row
(`text-wrap: pretty` on the card's `li` does not prevent it in Chromium). My first texts for mos-5, gate-3, gate-8
and add-1 did, and so did master's mos-2 and gate-3 hint 3. I reworded the four tails a little (claims and step
unchanged): every hint of an r4-hints level now ends with at least three characters on its last row at 390×844 and
1440×900, where the card is 330 px wide. `tests/e2e-hints-gate.js` checks every hint at both sizes. Four older
hints outside these items still end on two characters and are listed in `SHORT_LAST_ROW_OK`: mos-5 hint 2 (路呢？),
gate-3 hint 1 (情况。), gate-8 hint 1 (和 C。), add-2 hint 2 (么接？). At 360 px gate-4 hint 2 also ends on two
(一块。); the check does not run at 360 px.

Repair round (NP-5): these rows were measured in whatever fonts this machine had. The check now pins the text to
reference fonts and skips where Chromium cannot draw with them; see NP-5.

## Card sizes

Open card with all three hints, width × height in px (scratch `cardh.js`). The card is the same at 390×844 and
1440×900. No card scrolls.

| Level | master | r4-hints |
| --- | --- | --- |
| mos-1 | 330×324 | 330×324 |
| mos-2 | 330×348 | 330×348 |
| mos-3 | 330×372 | 330×372 |
| mos-5 | 330×396 | 330×420 |
| gate-1 | 330×324 | 330×324 |
| gate-3 | 330×324 | 330×348 |
| gate-4 | 330×301 | 330×301 |
| gate-6 | 330×372 | 330×372 |
| gate-7 | 330×324 | 330×324 |
| gate-8 | 330×372 | 330×396 |
| add-1 | 330×348 | 330×348 |
| add-3 | 330×324 | 330×324 |

Repair round (NP-3): gate-3's card is 330×301 now.

The other levels are unchanged. mos-5's card is the tallest, 420 px; at 1440×900 it ends at y = 575, above the GND
symbol, and covers no switch or lamp (the e2e checks pass at 1440×900 and 1024×768, also with the fail panel).

## Screenshots looked at

With Read, at 390×844: the hint cards of mos-1, mos-2, mos-3, mos-5, gate-1, gate-3, gate-4, gate-6, gate-7, gate-8,
add-1 and add-3 (mos-5, gate-3, gate-8 and add-1 before and after the tail rewording). At 1440×900: mos-1, mos-2,
mos-3, mos-5, gate-1, gate-3, gate-4, gate-6, gate-7, gate-8, add-1, add-3. The add-3 goal chip at 390×844 and
1024×600, and add-3's board in both switch orders at 1440×900 and 390×844. Each card shows its three hints in order,
readable, inside the canvas area; on the desktop it leaves the lamps in view.

## Regression checks fail on master

Scratch folder `master-9e77c78/`: a fresh `git archive` of master 9e77c78 with this branch's test files copied in.

- `node --test tests/hints-steps.test.js tests/levels.test.js`: 61 tests, 40 pass, 21 fail. Failing: the step
  tests of mos-2, mos-3, mos-5, gate-1, gate-3, gate-6, gate-8 and add-1 (each names the master hint that prints its
  step); the claims tests of gate-7, mos-2, mos-3, mos-5, gate-1, gate-3, gate-6, gate-8 and add-1 (their hints no
  longer say what the tests prove); the spacing check (gate-7 hint 2), the plain-goal check (gate-7's goal), the
  quote check (mos-1 hint 2) and the switch-order check (add-3 says nothing). The same files pass 61 of 61 here.
- `node tests/e2e-hints-gate.js` against the master build: 4 of 1178 checks fail, all the last-row check (mos-2
  hint 3 「这样？」 and gate-3 hint 3 「芯片？」, at 390×844 and 1440×900). Here: 1178 of 1178 pass.
- Repair round: the numbers with this round's test files are under "Repair round".

## Full test set

Run from the worktree, one suite after another (scratch `fulltests.sh`, logs in `full/`), load from
`/proc/loadavg` (1-minute value before → after). Other fixers ran browsers at the same time; the load stayed
between 5.6 and 18.7.

| Suite | Result | Load |
| --- | --- | --- |
| `node build.js` | built `dist/SPICE-MVP.html` (668.9 KiB) | 5.6 |
| `node --test tests/` | 240 tests, 239 pass, 1 fail | 5.6 → 6.3 |
| `node tests/e2e.js` | 373 of 373 | 6.3 → 10.9 |
| `node tests/e2e-dialogue.js` | 222 of 222 | 10.9 → 15.4 |
| `node tests/e2e-hints-gate.js` | 1178 of 1178 | 15.4 → 13.1 |
| `node tests/e2e-hints-ui.js` | 369 of 370 (timing, see below) | 13.1 → 8.7 |
| `node tests/e2e-portraits.js` | 65 of 65 | 8.7 → 7.8 |
| `node tests/e2e-textpack.js` | 188 of 191 (timing, see below) | 7.8 → 15.0 |
| `node tests/e2e-transition.js` | 71 of 73 (timing, see below); alone again: 73 of 73 | 15.0 → 17.6; 16.0 → 17.5 |

- The unit failure is `tests/prompt.test.js` "rule 8 names the levels of CONTRACT §6": rule 8 of the story
  prompt still lists seven levels, CONTRACT §6 now fifteen. See "Left, and why"; the prompt is not my file.
- `e2e-hints-ui`, timing of the result card's rows. Full run: add-3's second row gap 33 ms (at least 40). Alone, three
  more times: 368 of 370 at load 17.5 → 18.7 (gate-7 gaps; gate-8's card fully shown after 2043 ms, limit 2000),
  368 of 370 at 14.3 → 13.0 (add-3 gap 33 ms, gate-7 gap 92 ms), 369 of 370 at 10.3 → 12.7 (add-3 gap 30 ms). Best
  369 of 370, worst 368 of 370. Master's own suite and build at load 13.8 → 10.5: 369 of 370, the same add-3 check
  (gap 19 ms). My changes touch no timing code.
- `e2e-textpack`, RV-1 "answered at once" (limit 3000 ms for fill, click and report). Full run: 5118, 5159 and
  7263 ms. Alone, three more times, 188 of 191 each: worst 7580 ms at load 18.7 → 16.1, best 3033 ms at load
  7.1 → 10.3 (the three times 3347, 3033, 3538 ms). Master's own suite and build at load 15.7 → 14.2: 190 of 191,
  RV-1 3379 ms.
- `e2e-transition`: the two failures were "half-transparent glow pixels are drawn around the chip" (−1: the
  overlay was already gone when the check looked); alone at the same load it passed 73 of 73.

## Left, and why

- **The 说明 sentence** (`src/ui.js`, not my file): it should name mos-1's exception. Wording above, under mos-1.
  Repair round: that wording is replaced; the current one is in CONTRACT §6 and under NP-2.
- **Rule 8 of `text/PROMPT-rewrite-story.md`** (not my file) lists the seven levels of the fix-hints round, and
  `tests/prompt.test.js` checks that it names the levels of CONTRACT §6. With §6 now naming fifteen levels,
  `tests/prompt.test.js` fails ("rule 8 names the levels of CONTRACT §6") until the prompt's owner updates rule 8.
  The rule matters: a story rewrite must not print the step of any of the fifteen levels. A patch that applies
  cleanly and makes `tests/prompt.test.js` pass 10 of 10 (checked on a copy) is in the scratch folder,
  `prompt-rule8.patch`. It changes:
  - rule 8: 「mos-4、gate-2、gate-4、gate-5、gate-7、add-2、add-3 这七关的提示」 → 「mos-2、mos-3、mos-4、mos-5、gate-1、
    gate-2、gate-3、gate-4、gate-5、gate-6、gate-7、gate-8、add-1、add-2、add-3 这十五关（也就是除了 mos-1 的每一关）的提示」;
  - the self-check line: 「第 8 条那七关」 → 「第 8 条那十五关」;
  - `tests/prompt.test.js`: `r8.split('这七关')` → `r8.split(/这[一二三四五六七八九十]+关/)`, and the comment "the seven
    levels" → "the levels".
- **Four older hints end on two characters** (mos-5 hint 2, gate-3 hint 1, gate-8 hint 1, add-2 hint 2; gate-4
  hint 2 at 360 px). They are outside my items. Either the card's wrapping (ui.js, for example a last-row fix like
  the dialogue's) or a reworded tail would fix them; `SHORT_LAST_ROW_OK` then shrinks.
- **The goal chip at 820×600 and 900×600** already covers switch A1 and lamp S2 of add-3 on master (and part X2 at
  820 px). That is the chip's layout, not the goal's length; my check runs at 1024 and phone widths only.
- **gate-7's switch order** is explained in its tutorial only, as before; a player who skipped the bubbles sees
  S between A and B with no word. The task accepted the tutorial; the check holds it in place.

## Scratch folder

`/home/user/spice-stage/v11/fix-out/r4/hints/`: `gsearch.js` and `*-3star.log` (exhaustive searches),
`claims.js`, `drafts.js`, `dump-shown.js` (what the player reads per level), `scan-slips.js`, `lastline.js` and
`orphan-search.js` (last rows), `cardh.js` and `cardh.log`, `chip-candidates.js`, `board-add3.js`,
`save-load-add3.js` and its log, `master-9e77c78/` with `master-proof-final.log` and
`master-e2e-hints-gate.log`, `prompt-rule8.patch`, `full/` (the full test set logs), `shots/`.

## Repair round

2026-12-23, same branch. The verifier marked H-1 … H-7 fixed and found five new problems. This round fixes NP-3,
NP-4 and NP-5, and NP-2 as far as this branch's files reach. NP-1 and the 说明 itself are in files this branch does
not own; they stay open, and the patch and the wording were checked again on this round's HEAD. Commits: 6208e4b
(NP-3), 92fdb46 (NP-4), 0bd557a (NP-5, with NP-4's browser check), ba47fa0 and 1a89671 (NP-2), and the notes.

| Item | Severity | Problem | Status | Where |
| --- | --- | --- | --- | --- |
| NP-1 | major | `tests/prompt.test.js` fails: rule 8 of the story prompt lists 7 levels, CONTRACT §6 lists 15 | left (not this branch's files); patch checked again | scratch `prompt-rule8.patch` |
| NP-2 | minor | the 说明 is untrue for mos-1, and the proposed wording said mos-1's goal gives the wire | partly: reason and wording fixed; the 说明 is `src/ui.js`'s | CONTRACT §6; `tests/hints-steps.test.js` |
| NP-3 | nit | gate-3's hint 3 left a shallow step | fixed (deepened) | gate-3 `hints[2]`; STEPS, OLD and claims test |
| NP-4 | nit | add-3's longer goal wrapped badly | fixed | add-3 `goal`; `tests/levels.test.js`; `goalRows` in `tests/e2e-hints-gate.js` |
| NP-5 | nit | the last-row check depended on this machine's fonts | fixed in the check; players' fonts stay the layout's job | `tests/e2e-hints-gate.js`; CONTRACT §6 |

### NP-3: gate-3's hint 3 leaves the whole step

- r4-hints text: 「照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件，只有一颗星。三星解法只要三个：其中有两个相连的零件，能换成零件栏里的一块芯片。是哪两个零件，又该换成哪一块？」
  It gave away how to save a part (two connected parts are one chip), so all that was left was to look over three
  pairs and three chips.
- Now (`src/levels/gate-3.js`, `hints[2]`, 64 characters instead of 93; the comment above the hints says why):
  「照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件，只有一颗星；三星解法只要三个。得省掉一块：怎么省？」
  It stops where the verifier suggested and ends on the question.
- Step left: no part can simply go, so two parts must become one: the AND and the NOT after it are the NAND. The
  palette holds only NAND, NOT and AND, and gate-2's reference builds the AND as a NAND and then a NOT, so a stuck
  player has one other chip to try and built the mirror case one level earlier. gate-4's hint 3 names the merge
  idea for gate-4 (unchanged); a player meets that hint only after gate-3.
- Proof (claims test): the literal build passes with ★ and 4 parts. Leaving out the last NOT (the circuit is then
  the NOR) or the two NOTs in front (the NAND) fails. AND then NOT has the truth table of the NAND chip and of no
  other palette part. A NOT into one AND input is no chip. NAND(非A, 非B) gets ★★★ with 3 parts, and no circuit of
  2 parts or fewer within cost 3 computes Y.
- Test (`tests/hints-steps.test.js`): gate-3's `give` patterns also catch the merge idea itself (两个相连的; 换成…
  一块芯片 or 零件; 合起来, 合成, 并成 or 拼成…一块; 一块芯片顶两个), checked against the hints and everything else the
  player reads for gate-3. `OLD` holds the r4-hints text and the patterns catch it. The claims test checks the new
  sentences with `says()` and the two failing shortcuts.
- Card: 330×301 at 390×844 and 1440×900 (r4-hints 330×348, master 330×324). Hint 3 takes three rows; its last row,
  in the reference fonts, is 「法只要三个。得省掉一块：怎么省？」 (13 characters; scratch `gate3-rows.js`). Looked at
  with Read at both sizes: three hints in order, readable.

### NP-4: add-3's goal

- r4-hints text: 「A1 A0 + B1 B0 = S2 S1 S0，S2 是进位。例：11 + 01 = 100（3 + 1 = 4）。开关按位分组。」 In the
  reference fonts (NP-5) it broke inside the example in the 390×844 chip (「…例：11 +」 / 「01 = 100…」) and panel
  (「…例：11」 / 「+ 01 = 100…」) and in the 1440×900 panel (「…（3 + 1 =」 / 「4）。…」), and it left 「分组。」 alone in
  the 任务 panel at 1024×768, 1024×600 and 360×740.
- Now (`src/levels/add-3.js`, `goal`): 「A1 A0 + B1 B0 = S2 S1 S0。例：11 + 01 = 100（3 + 1 = 4）。开关按位分组。S2 是进位。」
  The spaces inside the example are no-break spaces (U+00A0), so no font and no width can break 11 + 01 = 100 or
  3 + 1 = 4. The example follows the sum it illustrates, and the two short notes come last, where a short last row
  is a whole sentence. The words are the same as before; 最高位的 stays out.
- Rows now, in the reference fonts (scratch `goal-rows-all.js`, logs `goal-rows-all-before.log` and `-after.log`):
  - 任务 panel 1024×768 and 1024×600: 「A1 A0 + B1 B0 = S2 S1 S0。例：」 / 「11 + 01 = 100（3 + 1 = 4）。开关按位分组。」 / 「S2 是进位。」
  - 任务 panel and goal chip 390×844, chip 360×740: 「A1 A0 + B1 B0 = S2 S1 S0。例：11 + 01 = 100」 / 「（3 + 1 = 4）。开关按位分组。S2 是进位。」
  - 任务 panel 1440×900: 「…S0。例：」 / 「11 + 01 = 100（3 + 1 = 4）。开关按」 / 「位分组。S2 是进位。」; 360×740: 「…S0。例：」 / 「11 + 01 = 100（3 + 1 = 4）。开关按位分」 / 「组。S2 是进位。」
  - goal chip 1024×768 and 1024×600: one line, as before; `goalChipClear` still finds it clear of switch A1.
- Looked at with Read: add-3 at 1024×600 (任务 panel, and the chip over the board), 390×844 (chip and 任务 tab),
  1440×900 and 360×740 (任务 panel). The example reads whole everywhere; nothing is cut off.
- Tests: `tests/levels.test.js` checks the example's no-break spaces, that the example follows the sum, and that no
  other goal, hint or tutorial bubble has a no-break space (the = spacing check already counts U+00A0 as a space).
  The board-order exception for add-3 no longer needs 开关按位分组 at the end. `tests/e2e-hints-gate.js` gained
  `goalRows`: on all 16 levels at 1440×900, 1024×768, 1024×600, 390×844 and 360×740, the goal in the 任务 panel
  and in the canvas goal chip shows the level's goal; add-3's example sits on one row (in any font); and, in the
  reference fonts, no goal leaves one or two characters alone on its last row.
- Four older goals already end on two characters at one size each, on master too: mos-1 (灯灭。) and gate-5 (非门。)
  in the 1440×900 panel, mos-2 (亮。) in the 390×844 chip, mos-4 (漏电。) in the 360×740 panel. They are outside the
  verifier's items; `GOAL_SHORT_OK` lists them (see "Left" below).
- The chip at 820 and 900 px wide still takes two lines for add-3, as on master and for every wording I measured;
  that is the chip's layout (`src/ui.js`), listed under "Left, and why" since the first round.

### NP-5: the last-row checks and fonts

- Problem: the last-row check measured where rows break in whatever fonts the machine had. The game asks for
  "PingFang SC", "Microsoft YaHei", "Noto Sans SC", system-ui, sans-serif (`--font-ui`); this machine has none of
  the first three, so Chromium draws Latin letters and digits in Inter and Chinese in WenQuanYi Zen Hei. On another
  machine the same text could fail the check, or pass it while players see short rows.
- How much it matters (scratch `font-sensitivity.js`, `font-sensitivity.log`): every hint card of every level at
  390×844 and 1440×900, measured as the first check did (unpinned) with the page's font stack replaced, and with
  the hint text pinned to the reference fonts (the new check).

  | Page fonts | Short last rows, unpinned | Pinned |
  | --- | --- | --- |
  | the game's (Inter + WenQuanYi Zen Hei here) | 0 | 0 |
  | DejaVu Sans + WenQuanYi Zen Hei | 4 (gate-4 hint 2 「一块。」, add-2 hint 3 「进位？」, both sizes) | 0 |
  | Liberation Sans + IPAPGothic | 12 | 0 |
  | FreeSans + WenQuanYi Zen Hei | 4 (mos-2 hint 3 「都对？」, mos-3 hint 2 「导通？」, both sizes) | 0 |

  The older texts listed in `SHORT_LAST_ROW_OK` are left out of the counts.
- Change (`tests/e2e-hints-gate.js`): `pinnedRows` sets the measured elements' font-family to the reference fonts
  ("Inter", "WenQuanYi Zen Hei"), asks Chromium which platform fonts it drew their text with (`usedFonts`: DevTools
  protocol `CSS.getPlatformFontsForNode`), measures the rows, and restores the font. The check runs only when every
  font drawn is a reference font and Latin and Chinese text each used theirs; otherwise it prints SKIP and counts
  neither way. `SPICE_REF_FONTS="<latin>,<cjk>"` names other reference fonts. The run ends with a line such as
  `last-row checks in the reference fonts "Inter", "WenQuanYi Zen Hei": 176 run, 0 skipped`. Both last-row checks
  use it: the hint card (`playLevel`) and the goal (`goalRows`). The font query reads each element's own text; the
  nested spans (the card's formula spans `.nobr`, the chip's 目标 label) set no font-family of their own and draw
  with the pinned one.
- The skip path, run with `SPICE_REF_FONTS="Liberation Sans,Noto Sans CJK SC"` (Noto Sans CJK SC is not installed,
  so Chinese fell back to WenQuanYi Zen Hei): 176 skipped, 0 run, 1249 checks passed and none failed (the 272
  pinned checks counted neither way).
- What it does not do: it keeps the texts tidy in the reference fonts; it guarantees nothing on players' devices.
  That needs the layout: `src/ui.js` already keeps dialogue lines from ending on one or two characters
  (`fitLastRow`, `lastRowShort`); doing the same for `.hint-card li`, `.goal .txt` and `.goal-chip` would hold in
  every font. Not my file; see "Left" below.

### NP-2: the reason for mos-1's exception, and the 说明

- The first-round notes, CONTRACT §6 and `tests/hints-steps.test.js` said that mos-1's goal gives the wire. Its goal
  is 「Y = A：开关拨到 1 灯亮，拨到 0 灯灭。」 It leaves nothing to choose, but the wire is in the brief (中间缺一根导线) and
  in Δ's line before the level (开关和灯之间，缺一根导线。).
- CONTRACT §6 now gives the reason from level data: mos-1 is the first level, its 零件栏 is empty and its reference
  is one wire from switch A to lamp Y; with the goal Y = A there is nothing to choose, and the brief and Δ's line say
  the wire outright. The test file's header, the `EXCEPTIONS` reason and the coverage test's comment say the same.
- Proposed 说明 wording, in place of 「提示从浅到深，最后一条只指方向，不直接给答案。」 (CONTRACT §6):

  > 提示从浅到深，最后一条只指方向，不直接给答案。只有第一关「接通」例外：那一关只要接一根导线，它的提示教的是怎么连线。

  It rests on level data only (the first level, its title, one wire), so a story text pack cannot make it untrue;
  a wording that points at the brief would rest on story text, which a pack may rewrite. 连线 is the 说明's own word
  (「从一个引脚按住拖到另一个引脚：连线」), and the sentence has no screen-position words. The coverage test now
  also checks that mos-1 is the first level and is titled 接通.
- A todo test in `tests/hints-steps.test.js` reads `src/ui.js` and checks that the 说明 names the exception. It does
  not fail the run (node:test todo), it shows the open issue in every run (「# todo 1」), and it passes once
  `src/ui.js` takes the sentence. Checked on a copy with the sentence patched in: the todo test passes and every
  other unit test gives the same result as without it. v11-r4-keys rewrites the sentence before this one but keeps
  「提示从浅到深，最后一条只指方向，不直接给答案。」, so the replacement and the todo test fit that branch too.

### NP-1: rule 8 of the story prompt

`text/PROMPT-rewrite-story.md` and `tests/prompt.test.js` are not this branch's files, so the failure stays until
their owner takes the patch. Checked again on a `git archive` of 1a89671 (scratch `repair/np1-verify/`):
`prompt-rule8.patch` applies cleanly, and `node --test tests/` then gives 242 tests, 241 pass, 0 fail, 1 todo (NP-2's).
No other r4 branch changes the two files (`git diff --name-only 9e77c78...v11-r4-<x>`, read only).

### Regression checks fail before the repair

Scratch `repair/prerepair-7a28a3a/` and `repair/master-9e77c78/`: `git archive` builds of the r4-hints HEAD before
this round and of master, with this round's `tests/hints-steps.test.js` and `tests/levels.test.js` copied in.

- Before the repair (7a28a3a), `node --test tests/hints-steps.test.js tests/levels.test.js`: 63 tests, 59 pass,
  3 fail, 1 todo. Failing: gate-3 leaves the player the step (the r4-hints hint 3 prints 两个相连的零件), gate-3
  claims (the hint no longer says what the test proves), add-3's no-break spaces. Master: 63 tests, 40 pass, 22 fail,
  1 todo (the first round's 21 and the no-break spaces). Here: 63 tests, 62 pass, 1 todo.
- `tests/e2e-hints-gate.js` against the build before the repair: 6 of 1521 checks fail, all add-3's goal rows (the
  six listed under NP-4). Against master: 4 of 1521 fail, master's mos-2 and gate-3 hint 3 last rows at 390×844 and
  1440×900 (fixed in the first round); master's shorter add-3 goal passes the goal checks, and the unit check of
  the no-break spaces fails there. Both runs drew in the reference fonts (176 run, 0 skipped). Here: 1521 of 1521.

### Full test set (repair round)

Run from the worktree at 1a89671, one suite after another (scratch `repair/fulltests.sh`, logs in `repair/full/`),
load from `/proc/loadavg` (1-minute value before → after). The load stayed between 1.0 and 3.1, and no suite
needed a second run.

| Suite | Result | Load |
| --- | --- | --- |
| `node build.js` | built `dist/SPICE-MVP.html` (669.3 KiB) | 1.0 |
| `node --test tests/` | 242 tests, 240 pass, 1 fail, 1 todo | 1.0 → 1.7 |
| `node tests/e2e.js` | 373 of 373 | 1.7 → 3.1 |
| `node tests/e2e-dialogue.js` | 222 of 222 | 3.1 → 2.6 |
| `node tests/e2e-hints-gate.js` | 1521 of 1521; last-row checks 176 run, 0 skipped | 2.6 → 1.9 |
| `node tests/e2e-hints-ui.js` | 370 of 370 | 1.9 → 2.2 |
| `node tests/e2e-portraits.js` | 65 of 65 | 2.2 → 2.2 |
| `node tests/e2e-textpack.js` | 191 of 191 | 2.2 → 2.1 |
| `node tests/e2e-transition.js` | 73 of 73 | 2.1 → 2.6 |

- The unit failure is NP-1, as before: in `tests/prompt.test.js`, the test "prompt: De Morgan's second form
  (gate-4's answer) is printed nowhere, and rule 8 keeps it out of the rewrite" fails at "rule 8 names the levels
  of CONTRACT §6" (rule 8 lists 7 levels, §6 15). With `prompt-rule8.patch` applied (on a copy) the unit tests
  give 242 tests, 241 pass, 0 fail, 1 todo.
- The todo is NP-2's 说明 check (`# TODO src/ui.js: CONTRACT §6, mos-1 bullet`); it does not count as a failure.
- The timing checks that failed under load in the first round (e2e-hints-ui's result-card rows, e2e-textpack's
  RV-1, e2e-transition's glow) all passed at this load on the first run.

### Left, and why (repair round)

- **NP-1**: rule 8 of `text/PROMPT-rewrite-story.md` and `tests/prompt.test.js`; patch `prompt-rule8.patch`, checked
  on this round's HEAD (above).
- **NP-2, the 说明** (`src/ui.js`): replace 「提示从浅到深，最后一条只指方向，不直接给答案。」 with the sentence above;
  the todo test then passes and its todo flag can go.
- **Short last rows on players' devices** (`src/ui.js`, `src/style.css`): the hint card's `li`, the 任务 panel's
  `.goal .txt` and the goal chip need the dialogue's last-row fix (`fitLastRow`); the e2e check only holds the texts
  in the reference fonts. Until then `SHORT_LAST_ROW_OK` (mos-5 hint 2, gate-3 hint 1, gate-8 hint 1, add-2 hint 2)
  and `GOAL_SHORT_OK` (mos-1, gate-5, mos-2, mos-4, one size each) list the older texts that end short; both lists
  can shrink once the layout prevents it.
- **The goal chip at 820 and 900 px** (`src/ui.js`), as in the first round.
- **Screen-position words in the 说明** (`src/ui.js`, as on master): 「左边是输入，右边是期望的输出」 (the 真值表),
  「窄屏上用顶部的「任务 / 电路 / 网表」切换面板」 and 「右边的网表会跟着变」. The rule for player text says no such words in
  the 说明; I did not change them.

### Scratch folder (repair round)

`/home/user/spice-stage/v11/fix-out/r4/hints/repair/`: `goal-wrap.js` (add-3 goal candidates at many sizes),
`goal-rows-all.js` and its logs, `font-sensitivity.js` and its log, `card-fonts.js`, `cardh.log`,
`e2e-hints-gate-1.log` (this build), `e2e-hints-gate-otherref.log` (the skip path), `prerepair-7a28a3a/` and
`master-9e77c78/` with their unit and e2e logs, `np1-verify/` and `np1-verify-unit.log`, `np2-ui/` (the copy with
the 说明 patched in), `gate3-rows.js` and its log, `tools/stage-hunks.py`, `fulltests.sh`, `rerun.sh`, `full/`
(the full test set logs), `shots/`.
