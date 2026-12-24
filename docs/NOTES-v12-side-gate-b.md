# v1.2 side levels, group gate-b (XOR, XNOR, MUX, MAJ)

Eight practice levels under gate-5 … gate-8 (CONTRACT §13). Files:

- `src/levels/gate-5s1.js` … `src/levels/gate-8s2.js`: level data (`side`, `parent`, `num`, `unlocks: null`).
- `text/side-gate-b.json`: client, brief and fact for each level, in play order (partial text pack; `keep` where a
  level file quotes a story word).
- `tests/steps/gate-b.js`: the last-hint step of each level (`STEPS`, no `EXCEPTIONS`).
- `tests/side-gate-b.test.js`: data, stars, text, steps, hint claims, and the spoiler checks below.

| id | title | goal | palette | ★★★ reference | parts / cost / delay |
|---|---|---|---|---|---|
| gate-5s1 | 翻转开关 | S=0 时 Y=A；S=1 时 Y 和 A 相反。 | XOR, NOT | XOR(A, S) | 1 / 4 / 3 |
| gate-5s2 | 校验灯 | A、B、C、D 里 1 的个数是奇数时 Y=1。（高手挑战：把电路延迟压到 6 级以内。） | XOR, OR | XOR(XOR(A,B), XOR(C,D)) | 3 / 12 / 6 |
| gate-6s1 | 放行 | A 和 B 一样时 Y = M；不一样时 Y=0。 | XNOR, AND, XOR | AND(XNOR(A,B), M) | 2 / 7 / 6 |
| gate-6s2 | 三台对表 | A、B、C 三个读数全都一样时 Y=1。 | XNOR, AND, OR | AND(XNOR(A,B), XNOR(B,C)) | 3 / 12 / 6 |
| gate-7s1 | 换道 | S=0 时 Y=A、Z=B；S=1 时两路对调：Y=B、Z=A。 | MUX, NOT | Y = MUX(A,B,S), Z = MUX(B,A,S) | 2 / 8 / 3 |
| gate-7s2 | 发射开关 | S=0 时送出 A，S=1 时送出 B；但只有 E=1 时才送得到 Y，E=0 时 Y=0。 | MUX, AND, OR | AND(MUX(A,B,S), E) | 2 / 6 / 5 |
| gate-8s1 | 宽严开关 | S=0 时，A、B 都是 1 才 Y=1；S=1 时，A、B 有一个是 1 就 Y=1。 | MAJ, OR | MAJ(A, B, S) | 1 / 6 / 4 |
| gate-8s2 | 一票否决 | A、B、C 至少两个是 1 时 Y=1；但只要 V=1，Y 无论如何都是 0。 | MAJ, NOT, AND, NOR | AND(MAJ(A,B,C), NOT V) | 3 / 9 / 6 |

Every palette is the home's palette plus its unlock, cut down to what the practice needs plus at most one distractor.
An exhaustive search (in the test) shows that no circuit of the palette is cheaper than the reference, so ★★ and ★★★
mean what the hints say. Each level has a sloppy but correct circuit that passes with fewer stars (in the test).

## Per level

**gate-5s1 翻转开关 (s1, XOR).** Practises XOR's second face: one input carries a signal, the other says whether to
flip it ("controlled inverter"). Nearly hand-held: a two-bubble tutorial points at XOR and asks to flip S. Eases gate-6
(XNOR) and gate-7 (a control input that changes what Y does). Spoils nothing: its function is XOR itself; gate-6's
three-star circuit is NAND detectors, and gate-6's own hint 1 already says XOR + NOT passes.
Sloppy: XOR(非A, 非S), ★. **Hint-3 step:** the XOR's two inputs take A and S (an input at 0 lets the other through, at
1 flips it). Hint 3 asks exactly that question about XOR, so the player wires it in seconds.

**gate-5s2 校验灯 (s2, XOR).** Practises XOR as "odd number of 1s" and introduces delay before gate-6, the speed
level: the chain of three XORs passes with ★★ (delay 9), the tree gets ★★★ (delay 6). A tutorial bubble explains
delay and the 16-row table. **Spoiler judgement (add-2):** add-2's S column is the parity of three bits, and the ★★
chain contains a three-bit parity on the way. It does not hand over add-2: add-2's hints 1 and 2 already print the S
chain (two HAs, S into the second), and its step is the carry: COUT from the two HA carries through an OR. Nothing here
carries; the ★★★ tree never builds a three-bit parity; no text speaks of sums or 本位. Four-bit parity is no column of
add-3 (checked). Other checks: gate-6's step (the both-0 detector: OR, or NAND of the inverted inputs) is not printed
(the fact names no gate). **Hint-3 step:** pair the switches (A with B and C with D at once, then join the two
results). Hint 3 says the chain is 9 levels and asks whether every switch can pass at most 2 XORs.

**gate-6s1 放行 (s1, XNOR).** Practises XNOR as an equality check whose answer opens a gate: a message M passes only
when the codes match. One-bubble tutorial introduces XNOR. Eases gate-7: "signal passes when a condition holds" is
the “且” gate-7's hint 2 prints (“B 通过” = B 且 S); gate-7's step (inverting S for the A path) is not touched.
Sloppy: an extra AND with M, ★. **Hint-3 step:** the gate is AND. Hint 3 describes its behaviour (0 forces 0, 1 copies
M) and asks which part of the 零件栏 does that.

**gate-6s2 三台对表 (s2, XNOR).** Three readings all the same: comparing all three pairs passes with ★ (5 parts); ★★★
sees that two comparisons sharing a switch already force the third. First 8-row table of the gate tier, a step toward
gate-7. Spoils nothing: unanimity is not majority (gate-8 needs all three pairs and a three-input collector, which is
not built here); no carry, no sum. **Hint-3 step:** two comparisons that share a switch are enough (A=B and B=C give
A=C). Hint 3 says 5 parts is ★, 3 parts is ★★★, and asks whether every pair must really be compared.

**gate-7s1 换道 (s1, MUX).** MUX as a switchable route: one switch swaps two lines. The bubble explains the inputs
marked 0 and 1 (the board labels a MUX that way, not A/B). Eases MUX use in gate-8 and the adder tier. A NOT on S for
the second MUX passes with ★; ★★★ swaps the data wires instead. Spoils nothing: routing only, no majority, no computed
select. **Hint-3 step:** the second MUX takes B on the input marked 0 and A on the input marked 1.

**gate-7s2 发射开关 (s2, MUX).** MUX plus an enable E. Gating both data lines before the MUX passes with ★ (two ANDs);
★★★ gates once after it. 16 rows. Spoils nothing in gate-8: the select is always the switch S (gate-8's MUX pass is
MUX(A, C, A⊕B), a computed select), the 零件栏 has no NAND (gate-8's ★★★ is NAND detectors), and no three-input gate is
built from two-input parts (gate-8's step). The fact (74157's strobe input) is the last pass card before gate-8 and
names no gate-8 step. **Hint-3 step:** one AND after the MUX. Hint 3 says E=0 must give 0 whatever S picks and asks
where one AND is enough.

**gate-8s1 宽严开关 (s1, MAJ).** MAJ with one input as a mode switch: 0 makes it "both" (AND), 1 makes it "either"
(OR). The story: two sentries open the door; by day one is enough, by night both. Eases MAJ use in add-2's
reflection ("COUT 其实就是三人表决", said after add-2). **Spoiler judgement (add-2):** Y is MAJ, which is add-2's COUT
column, unavoidably: it is the part itself. add-2's ★★★ circuit is HA, HA, OR (MAJ + two XORs costs 14 > 13 and gets ★),
its step is the OR on the two carries, and nothing here speaks of carries or sums. The test lists this one column match
on purpose. **Hint-3 step:** S goes to the MAJ's third input (on a tie, the third input decides).

**gate-8s2 一票否决 (s2, MAJ).** A vote with a veto: Y = MAJ(A, B, C) 且 非V. 16 rows. NOR(V, 非MAJ) passes with ★.
Last level before the adder tier; one output, no XOR, so neither add-1 (S = A⊕B, C = A·B) nor add-2 is touched.
The fact (UN Security Council veto) is the pass card before add-1 and avoids add-1's step words. **Hint-3 step:** V goes
through a NOT before the AND. Hint 3 notes the AND needs two 1s while V=1 must block, and asks what V must become.

## Checks in tests/side-gate-b.test.js

- ids, `side`, `parent`, `num` (home + n/10), tier, mode, `unlocks: null`, sort position; no story keys in level files.
- Palette ⊆ home palette + home unlock; the unlock is practised; at most one distractor.
- Truth tables against an independent spec; board order of switches and lamps; parts ≥ 90 apart; tutorial vocabulary.
- Reference ★★★ with the par above; every wrong fails; netlist round trip; a sloppy circuit gets fewer stars.
- Hints: 3, ≤ 100 characters, no 答案, no screen-position words, = spacing, 「」/“” rule, banned words.
- Text: client and brief for every level, play order, `keep` words present and quoted, the game's own validator
  (`TextPack.validate`) clean.
- Steps: the hints and everything shown (goal, tutorial, client, brief, gate tier intro, palette tooltips, the previous
  level's pass card) leave each step; the patterns catch sample give-away texts.
- No spoilers: no side text matches the step patterns of any later main level (read from tests/hints-steps.test.js);
  no side level computes a later main level's function under any renaming of inputs (only the listed part columns
  match: XOR = add-1's S, MAJ = add-2's COUT); no HA/FA; no NAND or MAJ under gate-7.
- Every hint claim is proven in the simulator, and the hinted circuit gets ★★★.

## For the runtime programmer and the lead

- With these files in `src/levels/`, 11 existing tests fail only because they assume 16 levels (counts, ORDER, SPEC,
  PAR, LEVEL_STORY entries, non-empty dialogue, STEPS/EXCEPTIONS) or that gate-mode palettes only grow (side palettes
  are cut down on purpose: restrict that rule to `MAIN_LEVELS`). Without them the suite is green (301/301).
- `shownText` in tests/hints-steps.test.js takes the previous level of `SPICE.LEVELS`; with side levels sorted in, the
  pass card before gate-6/7/8 and add-1 is a side level's. Our facts avoid those levels' steps (tested), but the main
  levels' own checks then no longer read their real predecessor's after-dialogue: use `MAIN_LEVELS` there.
- **Main path wording (not changed):** gate-7's first tutorial bubble says 「第一次有三个输入，真值表变成了 8 行」.
  gate-6s1 and gate-6s2 have 3 inputs and gate-5s2 has 4, so for a player who did the practice it is not the first time.
  Suggested: 「这一关有三个输入，真值表是 8 行。点表里任意一行，三个开关就会拨成那一行，方便一行一行地检查。」
  (or keep "第一次" and read it as the main path). Other groups' side levels may have the same effect.
- Browser: `node build.js` and `?unlockall=1&nostory=1` with `SPICE.UI.debug.gotoLevel(id)` loads all eight boards; the
  reference circuits run to ★★★ in the game. The text pack is not merged yet, so the 委托 card is empty there.
