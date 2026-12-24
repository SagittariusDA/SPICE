# NOTES v1.1: hints-gate (gate-1 … gate-8 hints)

The player's request (verbatim): 「最终的hint也不要直接给出最优答案，而是给出提示，让玩家能比较容易地自己找出最终答案。」

Before this change, every gate level's hint 3 started with 「答案：」 and spelled out the whole wiring or netlist.
In four levels (gate-1, gate-2, gate-3, gate-6), hint 2 also already described the whole circuit in words.

## Update: fix-hints (v1.1 review round)

The hint review found that in four levels the first v1.1 texts still printed the step that wins ★★★, or only
moved it from hint 3 into hint 2: gate-5 (HR-1), gate-7 (HR-2), gate-4 (HR-5) and gate-2 (HR-10). The lead then
set one standard for the last hints of these four levels (and of add-2, add-3 and mos-4 in the other notes):

> The last hint leaves the player one real step that is not printed anywhere on the card, in the goal, or in a
> part's tooltip. A question answered by a name or formula already shown in hint 1 or 2, or by the gate's own
> tooltip definition, is a lookup, not a step. It is still a strong nudge: a stuck player who has read all three
> hints finishes with ★★★ within a minute or two, without trial and error over many parts.

What fix-hints changed:
- **Hint 3** of gate-2, gate-4, gate-5 and gate-7.
- **Hint 2** of gate-4, gate-5 and gate-7, where hint 2 printed the step.
- The comment above gate-5's hints.

Each changed level below lists the old 答案 text, the first v1.1 text and the current text, with the reason.
gate-1, gate-3, gate-6 and gate-8 keep their texts; I corrected only the sentences that pointed at text that
changed. They do not meet the standard yet (lead's decision; see CONTRACT §6, "Hints (v1.1)").

2026-12-23 (r4-hints): no longer true. r4-hints rewrote hint 3 of gate-1, gate-3, gate-6 and gate-8 to the
standard. Their "new" texts below are history; the current texts and reasons are in `docs/NOTES-v11-r4-hints.md`.
r4-hints also changed gate-4's hint 1 (quote marks), gate-7's goal and gate-7's hint 2 (spacing).

Repair round (after the verifier's check of fix-hints):
- **VH-2:** the first fix-hints texts made the gate-5 and gate-7 cards one line taller (348 px), over lamp Y on a
  1440×900 desktop. gate-5's hint 3 and gate-7's hint 2 are now shorter, with the same content, and both cards
  are back to master's 324 px. `tests/e2e-hints-gate.js` now checks that lamp Y stays in view there.
- **VH-3:** two search claims below were slightly wrong (gate-4: "every 3-part NOR is two inverters plus an AND";
  gate-7: "3 of them NANDs"). Both are corrected from a new search.

Tests and records:
- Full record: `docs/NOTES-v11-fix-hints.md`.
- Regression test: `tests/hints-steps.test.js`. It fails on the first v1.1 texts and passes on the current ones.
- Checks run for this round:
  - every claim checked against the simulator (`runLevel` / `simulate`);
  - each card checked by eye at 390×844 and 1440×900;
  - `node tests/e2e-hints-gate.js` → PASSED: 288 checks.

## What changed

Files:
- `src/levels/gate-1.js` … `gate-8.js`: only the `hints` arrays, plus the comment above gate-3's hints. That
  comment described the old hints 2 and 3.
- `tests/e2e-hints-gate.js` (new): a standalone Playwright check of the gate hints on a phone and a desktop.
- `docs/NOTES-v11-hints-gate.md`: this file.

Rules applied to every level:
- **Hint 3 is a nudge, not the answer.** It never says 答案, and never lists every connection or gives the
  formula or netlist of the whole circuit. It takes one of three forms:
  - the truth-table row that decides the circuit;
  - the structure plus one key connection, followed by a question about the rest;
  - where ★★★ differs from the simple pass: how many parts the 3-star solution has and which earlier idea it
    reuses.
  - The second form failed the lead's later standard in gate-2, gate-4, gate-5 and gate-7. The key connection
    plus the question left only a lookup. See "Update: fix-hints" above.
- **The ladder climbs: 1 idea → 2 method → 3 final nudge.** Some old hints 2 gave the whole circuit (gate-1,
  gate-2, gate-3, gate-6). In those levels I moved hint 2's last step into hint 3 as a question, so hint 2 no
  longer gives everything away and hint 3 still adds something.
- **I don't use the word 答案 anywhere.** The 3-star circuit is called 「三星解法」, which matches the existing
  「高手解法」 in gate-5's hint 2.
- **Kept:**
  - the story words the hints quote: 两把钥匙 (gate-2), 集合铃 (gate-3), 三组 and 赞成 (gate-8);
  - the glossary (零件, 零件栏, 引脚, 导线, 真值表), pin names as on the board (A, B, C, S, Y), full-width
    punctuation, and the formula style already in use: 与非(A, B), 非(非A 且 非B);
  - no screen-position words.
- **Length:** at most 52 CJK characters per hint, and at most 100 characters counting ASCII (gate-5 hint 3,
  which contains formulas). Every phone card fits without scrolling (see Tests).
  - After fix-hints, gate-7's hint 3 has 57 CJK characters (87 in all) and gate-5's hint 2 has 94 in all.
  - The limit that `tests/levels.test.js` enforces is 100 characters, and every card still fits without
    scrolling. After the repair round the four changed gate cards are 301 px (gate-2, gate-4) and 324 px
    (gate-5, gate-7) tall on a 390×844 phone and a 1440×900 desktop. gate-6 and gate-8 (unchanged) are the
    tallest gate cards, at 372 px.
  - 2026-12-23 (r4-hints): the r4-hints hint 3 texts of gate-3, gate-6 and gate-8 have 83–95 characters, more
    than 52 CJK characters. Card heights after r4-hints are in `docs/NOTES-v11-r4-hints.md`.
  - 2026-12-23 (r4-hints repair round): gate-3's hint 3 has 64 characters now and its card is 301 px tall.

## Per level

Star targets come from `SPICE.runLevel(level, empty).par`: ★★ = cost ≤ par cost, ★★★ = also delay ≤ par delay.
"Pass" is the simple answer most players find first.

### gate-1 非门: par cost 1, delay 1. Pass = ★★★ (a single NAND with both inputs on A)
- Hint 1: unchanged.
- Hint 2:
  - old: 把 A 同时接到与非门的两个输入上：1 与非 1 = 0，0 与非 0 = 1。
  - new: 两个输入一样时：1 与非 1 = 0，0 与非 0 = 1，输出总是和输入相反，正好是“非”。所以要让与非门的两个输入永远一样。
- Hint 3:
  - old: 答案：放一个 NAND，A 接它的 A 和 B 两个输入，它的输出接灯 Y。
  - new: 看真值表里 A=1 那一行：Y 要是 0，与非门的两个输入就必须都是 1——这时开关 A 正好是 1。一个引脚可以连出好几根导线；空着的输入引脚按 0 算。
- Why the player can finish:
  - The row A=1 forces both inputs to 1, and the only 1 there is switch A. So the player wires A to both
    inputs and sees that one pin can take two wires.
  - The last clause explains the usual failure (lamp always lit).
- 2026-12-23 (r4-hints): hint 3 above was replaced. It printed the step (A on both inputs, and one pin can take
  two wires); see `docs/NOTES-v11-r4-hints.md`.

### gate-2 与门: par cost 2, delay 2. Pass = ★★★ (NAND + NOT)
- Hint 1: unchanged.
- Hint 2:
  - old: 再“非”一次就抵消了：先用与非门算出 非(A 且 B)，再接一个非门把它取反。
  - new: 再“非”一次就抵消了：两次“非”等于没有“非”，就像负负得正。零件栏里正好有非门（NOT）。
- Hint 3:
  - old: 答案：NAND 的两个输入接 A、B，输出接一个 NOT，NOT 的输出接 Y。
  - v1.1 first pass: 两把钥匙 A、B 都接进与非门。看真值表里 A=1、B=1 那一行：Y 要是 1，与非门却输出 0。它的输出要先经过哪个零件，才能接到 Y？
  - now (fix-hints): 两把钥匙 A、B 都接进与非门，再把它的输出直接接到 Y：真值表四行全都反了。非门接在哪里，才能把四行一起扳回来？
- Why the first pass was not enough (HR-10):
  - It placed the missing part between the NAND's output and Y, and asked only which part.
  - Hint 2 had just named that part (零件栏里正好有非门（NOT）), so the question was a lookup.
- Why the player can finish now:
  - Hint 3 gives the starting circuit and what the player sees when running it: all four rows are reversed.
  - The step left is where the NOT goes. Only a NOT on the output flips every row back.
  - NOTs on both inputs flip only two rows (that circuit is an OR), so a player who tries that sees why it is
    wrong.
  - Simulator: NAND straight to Y gets every row reversed; NAND → NOT → Y gets ★★★; NOTs on the inputs fail.

### gate-3 或门: par cost 3, delay 2. Pass = 非(非A 且 非B) built literally, 4 parts, ★ (cost 5, delay 4); ★★★ = NOT, NOT, NAND
- Hint 1: unchanged.
- Hint 2:
  - old: 铃不响 = 非A 且 非B，所以铃响 = 非(非A 且 非B)：这就是德·摩根定律。而“非(… 且 …)”正好是一块与非门。
  - new: 铃不响 = 非A 且 非B，所以铃响 = 非(非A 且 非B)：这就是德·摩根定律。照着它搭，就能过关。
- Hint 3:
  - old: 答案：一个 NOT 接 A，一个 NOT 接 B，两个结果接一个 NAND，NAND 的输出接 Y。
  - new: 照着 非(非A 且 非B) 搭，要 NOT、NOT、AND、NOT 四个零件；三星解法只要三个。AND 后面跟一个 NOT，合起来是哪一块芯片？
- Why the player can finish:
  - Hint 3 gives the 3-star part count and reuses gate-2's idea (与非 = 先“与”、再“非”). The player only has to
    answer "NAND".
  - gate-4's hint 3 is the reverse question: which two connected parts of NOT, NOT, NAND, NOT make one chip?
    Since fix-hints it does not name the pair (NAND then NOT = AND), so gate-3's idea is the help gate-4 gives.
    The first v1.1 text of gate-4's hint 2 named the pair.
- Comment in gate-3.js updated to match.
- 2026-12-23 (r4-hints): hint 3 above was replaced, and the comment in gate-3.js with it. It named the pair
  (AND, then NOT), so 与非 was a lookup. The new hint 3 asks the player to find the pair and the chip, the same
  question that gate-4's hint 3 asks; see `docs/NOTES-v11-r4-hints.md`.
- 2026-12-23 (r4-hints repair round): hint 3 was replaced again. It no longer says that two connected parts fit
  in one chip; it says three parts are enough and asks how to save one (「得省掉一块：怎么省？」). See
  `docs/NOTES-v11-r4-hints.md`, Repair round.

### gate-4 或非门: par cost 4, delay 3, max 3 parts. Pass = ★★★ (NOT, NOT, AND); every ★★★ circuit is two inverters plus an AND
- Hint 1: unchanged.
- Hint 2:
  - v1.1 first pass (unchanged from v1.0): 先造“或”再取反，要 NOT、NOT、NAND、NOT 四个零件，超了。可 NAND 后面跟一个 NOT，合起来就是一个 AND。
  - now (fix-hints): 先照上一关用 NOT、NOT、NAND 搭出“或”，再接一个 NOT 取反：四个零件就能算出 Y，可控制盒只塞得下 3 块，得省掉一块。
- Hint 3:
  - old: 答案：NOT 接 A，NOT 接 B，两个结果接 AND，AND 接 Y。
  - v1.1 first pass: A=0 就是 非A=1。先给 A、B 各接一个非门，“A=0 且 B=0”就变成了“两个都是 1”。剩下一个零件：哪个门只在两个输入都是 1 时输出 1？
  - now (fix-hints): NOT、NOT、NAND、NOT 这四个零件里，有两个相连的合起来，正好是零件栏里的一块芯片。是哪两个？换上它就是三星解法。
- Why the first pass was not enough (HR-5):
  - Hint 2 already said that NAND followed by NOT is one AND.
  - Hint 3 then gave the first half (a NOT on each input) and asked for the AND by its tooltip definition, so the
    player only had to look it up.
- Why the player can finish now:
  - Hint 2 builds the 4-part chain from gate-3's OR, which the player already knows. It is right on every row,
    but the level refuses it (「零件太多了：本关最多 3 个」), and hint 2 says one part must go.
  - The step left is to see which connected pair is one chip. NAND then NOT is the AND; a NOT into a NAND is no
    chip, so the answer is unique.
  - It is gate-3's hint-3 idea turned round (AND then NOT = NAND), so it is quick.
  - Simulator: NOT, NOT, AND gets ★★★. Search (repair round, corrected): every passing circuit has 3 parts.
    - Every ★★★ circuit is two inverters (NOT, or a NAND with both inputs on one signal) plus an AND.
    - The ★★ circuits (delay 4) invert one input and reuse it in a NAND, in place of the second inverter. An
      example is NOT(A), 与非(B, 非A), AND.
    - Counted once per wiring, that is 8 ★★★ and 16 ★★ circuits. Counting each order in which the parts can
      be placed gives 16 + 16, the numbers in the comment in `gate-4.js` and in the verifier's search.
- 2026-12-23 (r4-hints): hint 1 now quotes the goal with 「」 instead of “” (quote rule, CONTRACT §6).

### gate-5 异或门: par cost 4, delay 3. Pass = (A 或 B) 且 与非(A, B), 3 parts, ★ (cost 6, delay 4); ★★★ = the 4-NAND XOR (the only 3-star circuit)
- Hint 1: unchanged.
- Hint 2:
  - v1.1 first pass (unchanged from v1.0): Y = (A 或 B) 且 与非(A, B)：3 个零件就能过关。高手解法：先用一个与非门算出 与非(A, B)，再让它分别和 A、B 做与非。
  - now (fix-hints): Y = (A 或 B) 且 与非(A, B)：3 个零件就能过关。高手解法用“探测器”：与非(A, 非B) 只在 A=1、B=0 时输出 0。A=0、B=1 那行也配一个，再用与非门汇总。
- Hint 3:
  - old: 答案：X1=NAND(A,B)；X2=NAND(A,X1)；X3=NAND(B,X1)；Y=NAND(X2,X3)。X2 只在 A=1、B=0 时输出 0，X3 只在 A=0、B=1 时输出 0；有一个是 0，Y 就是 1。
  - v1.1 first pass: 两块与非门当“探测器”：与非(A, 与非(A, B)) 只在 A=1、B=0 时输出 0，与非(B, 与非(A, B)) 只在 A=0、B=1 时输出 0。Y 正好在这两行为 1：第四块与非门怎么接？
  - fix-hints: 两个探测器加一个汇总，要用两个非门，一共 5 个零件。只用 4 块与非门的关键：A=1 时，与非(A, B) 和 非B 一样吗？B=1 时，它又和谁一样？
  - now (repair round, VH-2): 探测器要用两个非门，一共 5 个零件。只用 4 块与非门的关键：A=1 时，与非(A, B) 和 非B 一样吗？B=1 时，它又和谁一样？
    - Why: the fix-hints text made the card one line taller (348 px), and on a 1440×900 desktop it covered
      lamp Y. Dropping 「两个探测器加一个汇总」 keeps the content, because hint 2 introduces the detectors and the
      collector and 「一共 5 个零件」 still counts them. The card is back to 324 px.
- Why the first pass was not enough (HR-1):
  - Hint 2 already described the whole 4-NAND circuit, and hint 3 wrote out three of its four NANDs as
    formulas.
  - The question that was left (how to wire the collector) was the last connection of a printed circuit.
- Why the player can finish now:
  - Hint 2 teaches the detector with one example, 与非(A, 非B), and says the other row needs one too, plus a NAND
    collector.
    - That gives a working 5-part circuit, but only ★ (cost 5, par 4).
    - It also introduces the word 探测器, which gate-6 to gate-8 build on.
  - Hint 3 says why it is 5 parts (two NOTs) and points at the one trick that saves a part: when A=1, 与非(A, B)
    equals 非B, and when B=1 it equals 非A.
  - The step left is to see that each detector only needs 非B (or 非A) in the rows where A=1 (or B=1). So one
    shared 与非(A, B) can replace both NOTs.
  - Simulator: the hinted 5-part circuit passes with ★; the shared 4-NAND circuit gets ★★★ and is the only
    ★★★ circuit (search); two separate 与非(A, B) parts make 5 NANDs and ★.

### gate-6 同或门: par cost 5, delay 3. Pass = XOR + NOT, ★★ (delay 4); ★★★ = two NAND detectors + a NAND collector (5 parts), or NAND(NAND(A,B), OR(A,B)) (3 parts)
- Hint 1: unchanged.
- Hint 2:
  - old: 用与非门当“探测器”：与非(A, B) 只在都是 1 时输出 0，与非(非A, 非B) 只在都是 0 时输出 0。再用一个与非门汇总：有一个探测器输出 0，Y 就是 1。
  - new: 用与非门当“探测器”：与非(A, B) 只在 A、B 都是 1 时输出 0。“都是 0”也要一个探测器。最后用一个与非门汇总：有一个探测器输出 0，Y 就是 1。
- Hint 3:
  - old: 答案：X1=NOT(A)；X2=NOT(B)；X3=NAND(A,B)；X4=NAND(X1,X2)；Y=NAND(X3,X4)。（X1、X2、X4 换成一个 OR(A,B) 也一样快。）
  - new: “都是 0”的探测器只该在 A=0、B=0 时输出 0。像造或非门时那样，先把 A、B 各自取反，“都是 0”就成了“都是 1”。（零件栏里也有一个门只在都是 0 时输出 0。）
- Why the player can finish:
  - Hint 2 now teaches the pattern with one detector and the collector. Hint 3 gives the missing piece as gate-4's
    idea (invert first, then "both 0" is "both 1").
    - gate-4's hints no longer print that idea since fix-hints. Still, every ★★★ circuit of gate-4 inverts A
      and B first (two inverters plus an AND), and a player who follows gate-4's hints builds NOT, NOT, AND. So
      "像造或非门时那样" still points at something the player has built.
    - Corrected in the repair round (VH-3): this used to say every circuit that passes gate-4 does so. The ★★
      ones invert only one input and reuse it in a NAND.
  - The aside points at OR, the 3-part route.
  - No part count is given, because 3-part and 5-part 3-star circuits both exist.
- 2026-12-23 (r4-hints): hint 3 above was replaced. It printed the step (invert A and B first) and pointed at
  the OR; see `docs/NOTES-v11-r4-hints.md`.

### gate-7 选择器: par cost 4, delay 3. Pass = AND/AND/OR + NOT S, ★ (cost 8, delay 5); ★★★ = 4 parts (search: every 3-star circuit has exactly 4)
- Hint 1: unchanged.
- Hint 2:
  - v1.1 first pass (unchanged from v1.0): “A 通过”= A 且 非S，“B 通过”= B 且 S，两路再“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器，再用与非门汇总。
  - fix-hints: “B 通过”= B 且 S。“A 通过”也写成一个“且”，两路再“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器，再用与非门汇总。
  - now (repair round, VH-2): “B 通过”= B 且 S，“A 通过”也是一个“且”，两路“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器和汇总。
    - Why: the fix-hints text broke into 4 lines, which made the card one line taller (348 px) and covered lamp
      Y on a 1440×900 desktop. The new text says the same in 65 characters and 3 lines, with room left on the
      last line at 360 px wide. The card is back to 324 px.
    - It still leaves “A 通过” for the player to write (A 且 非S), and still does not print 非S.
- Hint 3:
  - old: 答案：X1=NOT(S)；X2=NAND(A,X1)；X3=NAND(S,B)；Y=NAND(X2,X3)。X2 在 S=0 且 A=1 时输出 0，X3 在 S=1 且 B=1 时输出 0。
  - v1.1 first pass: 三星解法正好 4 个零件。“A 通过”的探测器是 与非(A, 非S)：只在 S=0 且 A=1 时输出 0，不管 B 是多少。“B 通过”的探测器该接哪两个信号？
  - now (fix-hints): 三星解法正好 4 个零件：两个探测器、一个汇总，还多一个。“A 通过”的探测器要在 S=0、A=1 时输出 0，可与非门要两个输入都是 1 才输出 0：多出的那个零件怎么用？
- Why the first pass was not enough (HR-2):
  - Hint 3 printed the hard detector, 与非(A, 非S), and asked for the easy one.
  - Hint 2 had already written “B 通过”= B 且 S, so the answer, 与非(B, S), was a lookup.
  - Swapping which detector is asked about would only move the step: hint 2 also printed A 且 非S.
- Why the player can finish now:
  - Hint 2 still gives the pass. It writes the easy path (B 且 S) and leaves “A 通过” to the player as one
    “且”: hint 1 says Y=A when S=0, so it is A 且 非S. The AND/AND/OR + NOT circuit gets ★.
  - Hint 3 gives the ★★★ shape (two detectors, a collector, one more part) and the condition for the A
    detector: 0 exactly when S=0 and A=1.
  - It also restates the NAND tooltip (0 only when both inputs are 1). The step left is to see that S=0 has to
    become a 1 first, so the extra part inverts S.
    - The usual way is a NOT, or a NAND with both inputs on S.
    - 与非(A, S) also works, because it equals 非S whenever A=1 (gate-5's trick).
  - Simulator:
    - without the inversion the circuit fails;
    - NOT S, 与非(A, 非S), 与非(B, S) and a NAND collector get ★★★;
    - search shows that every ★★★ circuit has exactly 4 parts. They are two NAND detectors, a NAND collector
      and one extra part, which is NOT S, 与非(S, S) or 与非(A, S). With the last two, all four parts are NANDs
      (corrected in the repair round, VH-3: this used to say "3 of them NANDs").
- 2026-12-23 (r4-hints): hint 2 now writes “B 通过” = B 且 S, with spaces around =, and the goal now reads
  「S=0 时 Y=A，S=1 时 Y=B。」, with no ternary.

### gate-8 三人表决: par cost 6, delay 4. Pass = sum of products (★, cost 12) or MUX(A, C, A⊕B) (★, cost 8); ★★★ = 3 pair detectors + AND + NAND (5 parts) or the 4-part NAND(NAND(A,B), NAND(C, OR(A,B)))
- Hints 1 and 2: unchanged. Hint 2 stops at the real step up: the collector would need a 3-input NAND.
- Hint 3:
  - old: 答案：X1=NAND(A,B)；X2=NAND(A,C)；X3=NAND(B,C)；X4=AND(X1,X2)；Y=NAND(X4,X3)。与门先把两个探测器并成一个，三输入的与非门就有了。
  - new: 三输入的与非门：三个输入都是 1 才输出 0。“三个都是 1”，就是“其中两个都是 1”且“第三个也是 1”。先用哪个门算出“两个都是 1”？一共 5 个零件就够。
- Why the player can finish:
  - Hint 3 splits the 3-input NAND into "two of them both 1" and "the third also 1", and asks which gate does
    the first half (AND).
  - The rest is the 2-input NAND the player has used since gate-1, and "5 个零件就够" confirms the plan.
  - The wording says 「就够」 (5 parts are enough), not 「最少」, because a 4-part 3-star circuit exists.
- 2026-12-23 (r4-hints): hint 3 above was replaced. Its question (which gate makes 「两个都是 1」) was answered
  by the AND tooltip; see `docs/NOTES-v11-r4-hints.md`.

## How to try it

1. `node build.js`, then open `dist/SPICE-MVP.html?unlockall=1&nostory=1`.
2. Choose 关卡 → any 门电路 level and press 提示 three times. With the v1.1 card (CONTRACT §11): press 提示, then
   「看第 k 条提示」.
3. Run `node tests/e2e-hints-gate.js` (about 35 s). It writes `shots/hints-gate-<id>-390x844.png` and
   `shots/hints-gate-<id>-1440x900.png`.

## What I tested

- **Unit tests:** `node --test tests/` → tests 136, pass 136, fail 0. This includes exactly 3 hints per level
  and the banned-word list.
- **Claims check:** a scratch script checked every claim in the new hints with the game's own `logic.js`
  (`simulate` / `runLevel`):
  - every row and output a hint names;
  - each detector outputs 0 on exactly the row it claims (gate-5, 6, 7);
  - the literal gate-3 build passes with ★ only;
  - the palette has the gate each question points to;
  - an empty input reads 0 (gate-1);
  - the decomposition of the 3-input NAND (gate-8);
  - every reference still gets ★★★.
- **Exhaustive search** of small circuits per level (scratch script) for the part counts the hints state:
  - gate-3: ★★★ needs exactly 3 parts; the literal 4-part build costs 5.
  - gate-5: the only ★★★ circuit is the 4-NAND XOR.
  - gate-6: ★★★ with 3 or 5 parts, so hint 3 states no count.
  - gate-7: every ★★★ circuit has exactly 4 parts.
  - gate-8: ★★★ with 4 or 5 parts (also 6, with AND as NAND + NOT), so hint 3 says 「5 个零件就够」.
- **New browser check:** `node tests/e2e-hints-gate.js` → PASSED: 288 checks, 0 failed. For all 8 levels at
  390×844 (touch taps) and at 1440×900 (mouse), it:
  - opens the level through the level select;
  - reveals the hints;
  - checks that the card lists the 3 hints in order with no 答案, stays inside the canvas area, and shows each
    hint uncovered;
  - checks for no console or page errors.
- **Full playthrough:** `node tests/e2e.js` → see the result below.
- **By eye:**
  - phone 390×844, all three hints open: gate-1, gate-5, gate-6, gate-8 (gate-6 and gate-8 have the tallest
    cards, 348 px);
  - desktop 1440×900: gate-3, gate-7.
  - Every card fits inside the board without scrolling, and nothing is cut off. gate-5's nested formula
    与非(A, 与非(A, B)) wraps at a space on the phone but stays readable, as hint 2's formula already did.

Result of `node tests/e2e.js` in this worktree (after the hint changes): PASSED: 326 checks passed, 0 failed (125.0 s).

## Known issues / for the lead

- **ui.js manual:** the manual still says 「卡住了就按「提示」，一次给一条，最后一条几乎就是答案。」
  (`src/ui.js`, help text near line 1931). For the gate tier that is no longer true.
  - ui.js is not mine, and the hint-card agent may rewrite this text anyway.
  - Suggested text: 「卡住了就按「提示」，一条一条地看；最后一条是最强的提示，但不直接给答案。」
  - Resolved later: the manual now says 「提示从浅到深，最后一条只指方向，不直接给答案。」 That matches the
    fix-hints standard, so fix-hints left it alone.
- **Contract §6 comment:** CONTRACT §6 still documents `hints` as "3 progressive hints, last one ~ gives the
  answer".
  - Suggested: "last one is the strongest nudge, never the full answer (v1.1)".
  - I did not edit CONTRACT.md, so that the two hints agents do not write the same line.
  - Resolved later: §6 now says `// 3 hints: idea → method → final nudge (never the full answer)`. fix-hints
    added the last-hint standard below the §6 schema.
- **Old design notes:** `docs/NOTES-design-gate-a.md` and `-b.md` quote the old hint texts. They are history,
  so I left them.
- **gate-1 tutorial:** it still dictates the full wiring. That is the tutorial's job (an experiment that shows
  why both inputs are needed), not a hint, and it is outside my files.
- **Hint 3 depends on hint 2 in a few levels.** gate-6's and gate-7's hint 3 use the 探测器 and “A 通过” wording
  that hint 2 introduces. With the v1.1 card the revealed hints stay listed together, so this reads fine.
  It would not work if a future card showed hint 3 alone.
  - Since fix-hints this also holds for gate-4 and gate-5. gate-4's hint 3 names the four parts that hint 2
    builds, and gate-5's hint 3 counts the detectors and collector that hint 2 introduces.
- **`tests/e2e-hints-gate.js` and the new card:**
  - It reveals hints with `hint-next` whenever that button is visible, and otherwise with `hint`, so it works
    with both the old and the §11 card.
  - It finds the card as `[data-testid=hint-card]`, falling back to `.hint-card`.
  - If the new card shows hints in a different element, the "lists all 3 hints" check still works: it looks
    for any element whose whole text is the hint.
