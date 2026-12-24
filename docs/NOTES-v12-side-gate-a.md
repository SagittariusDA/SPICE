# v1.2 side levels, group gate-a (gate-1s1 … gate-4s2)

Player request (2026-12-24): 「前面的关卡难度跳跃有点大，在每一个新的元器件获取之后，设置几个支线关卡，让玩家能够练习并熟悉各个元器件，特别是新的元器件的效果和用法。」
Spec: CONTRACT §13 (ids, fields, practice shape, no spoilers), §6 (hints, last-hint standard, typography).

Files (all new): `src/levels/gate-1s1.js` … `gate-4s2.js`, `text/side-gate-a.json` (client, brief, fact, keep),
`tests/steps/gate-a.js` (STEPS, no EXCEPTIONS), `tests/side-gate-a.test.js` (34 tests, all pass).

Metrics are what `SPICE.runLevel` reports for the reference (`par`). Each par was checked by exhaustive search
over the palette (every circuit up to the part limit, or 4 parts, within the par cost): nothing is cheaper, and nothing
of the same cost is faster (the test `no circuit beats the par` repeats the search).

## Overview

| id | title | goal (short) | palette | practises | par parts / cost / delay |
|---|---|---|---|---|---|
| gate-1s1 | 一亮一灭 | Y = A，Z = 非 A | NOT, NAND | the NOT; one switch feeding a part and a lamp | 1 / 1 / 1 |
| gate-1s2 | 焊死的非门 | Y = A，Z = 非 A, lamp Y on a locked NOT | NOT, NAND (+ locked NOT X0) | two NOTs in a row; one part output feeding two places | 1 / 1 / 2 |
| gate-2s1 | 放行 | Y = A 且 E，Z = B 且 E | AND, NOT | the AND as a gate that lets a signal through (E=1) or holds it at 0 | 2 / 4 / 2 |
| gate-2s2 | 四把钥匙 | Y = A 且 B 且 C 且 D | AND, NOT | chaining 2-input ANDs; delay (chain vs tree) | 3 / 6 / 4 |
| gate-3s1 | 三个哨兵 | Y = A 或 B 或 C | OR, AND | the OR; a 3-input OR from two | 2 / 6 / 4 |
| gate-3s2 | 布防 | E=1 时 A、B 至少一个为 1，Y=1 | OR, AND, NOT | OR and AND together; factoring E out | 2 / 5 / 4 |
| gate-4s1 | 红灯绿灯 | Y = 非(A 或 B)，Z = A 或 B | NOR, NOT | the NOR; a NOT on its output (OR again) | 2 / 5 / 4 |
| gate-4s2 | 三个探头 | Y = 非(A 或 B 或 C), ≤ 3 parts | NOR, NOT, AND | NOR inside a bigger circuit; gate-4's “invert, then AND” once more | 3 / 7 / 5 |

Palettes: each is a subset of the home's palette plus the home's unlock (gate-4 sides have no OR: gate-4 holds OR
back and the gate-3 after-scene sent the ORs to the club; gate-4s1's brief says 或门还没要回来). Each holds the
home's new part, used by the reference, and at most one distractor.

## Per level

### gate-1s1 一亮一灭 (under gate-1, unlock NOT)
- **Practises:** what the NOT does (s1, near hand-held: the tutorial places the NOT and wires it to Z, then leaves Y
  to the player; it is not a guided tutorial level in the sense of `hints-steps.test.js`, since it does not ask for
  the Y wire). Flipping A shows the two lamps swap.
- **Eases gate-2:** the player has now used the NOT as a part of its own and has wired one switch pin to two places.
- **Hint-3 step:** lamp Y needs no part at all: a second wire from switch A straight to Y. Hint 3 says that two
  NOTs for Y pass with one star and that ★★★ uses one part, and asks whether Y needs a part.
- **Sloppy:** Y through two NOTs passes, cost 3, ★.
- **No spoiler:** only 非A and A are computed; no NOT next to a NAND (gate-2 is NAND → NOT, gate-3 NOTs → NAND).
  Checked against gate-2 … add-3.

### gate-1s2 焊死的非门 (under gate-1)
- **Practises:** two NOTs in a row cancel; one part's output can feed two places. Lamp Y hangs on a locked NOT
  (X0, `locked` + `lockedWires`, can be dragged but not deleted; a one-bubble tutorial says so). Wiring A straight to
  Y is refused (两个信号源接在了一起), so Y = A needs 非A at X0's input: the player's NOT.
- **Eases gate-2:** a NOT that sits at the end flips everything before it, and a part's output can go on into
  another part. It also prepares gate-5 (an output shared by several parts) without its functional insight.
- **Hint-3 step:** Z takes 非A from the output of the player's NOT (no second NOT). Hint 3: a second NOT passes with
  one star; is 非A already in the circuit?
- **Sloppy:** a second NOT for Z, cost 2, ★.
- **No spoiler:** functions A and 非A only; NOT → NOT is no main level's circuit. gate-2's step (the NOT goes after the
  NAND) is not shown: no NAND is involved. The fact (two inverters = a buffer) restates gate-2's hint 2 (两次“非”等于没有
  “非”), which is printed there, and none of gate-2's step patterns match it.

### gate-2s1 放行 (under gate-2, unlock AND)
- **Practises:** the AND's effect read as gating: one input at 0 holds the output at 0, at 1 lets the other through.
  Two belts A, B, one permission switch E, two lamps.
- **Eases gate-3:** the AND is now a known part with a use, not just “NAND + NOT”.
- **Hint-3 step:** the one switch E goes to the free input of both ANDs.
- **Sloppy:** an extra NOT pair on Y, cost 6, ★.
- **No spoiler:** only E=1 lets a signal through. Passing on E=0 (a NOT on E into an AND) would be gate-7's step
  (“A 通过” needs 非S) and also half of gate-4's NOT, NOT, AND: neither appears. Checked against gate-3 … add-3.

### gate-2s2 四把钥匙 (under gate-2)
- **Practises:** chaining 2-input ANDs, and delay. A one-bubble tutorial says what delay is (与门算 2 级). The chain
  A 且 B, 且 C, 且 D passes with cost 6 and delay 6, ★★; the tree (two pairs, then one AND) has delay 4, ★★★.
- **Eases:** gate-3 to gate-8 all score ★★★ on delay; gate-6 is the level that races for it. This is the first
  place where the player sees that the same parts in another arrangement are faster.
- **Hint-3 step:** the tree. Hint 3 says ★★★ wants delay 4, each key may pass at most two ANDs, the same three ANDs,
  only arranged differently, not as one line.
- **No spoiler:** AND4 is no main level's function. Combining ANDs to take more inputs is related to gate-8's hint 3
  (a 3-input NAND from two parts), but gate-8 prints that idea itself; its step (which detector outputs go to the AND
  and which to the final NAND, with the NAND's inversion) is not here. The brief suggests chains as practice.

### gate-3s1 三个哨兵 (under gate-3, unlock OR)
- **Practises:** the OR, and a 3-input OR from two (east, west, north sentries; the bell rings on any).
- **Eases gate-4:** the OR's table (“0 only when all are 0”) is fresh in mind when gate-4 asks for 「只有 A=0 且 B=0 时 Y=1」.
- **Hint-3 step:** the second OR takes the first OR's output and C. Hint 3 asks what its two input pins take.
- **Sloppy:** three ORs (A, B), (B, C), then both: cost 9, ★.
- **No spoiler:** palette OR, AND (no NOT, no NAND): NOR cannot be built. Checked against gate-4 … add-3.

### gate-3s2 布防 (under gate-3)
- **Practises:** OR and AND in one circuit. The goal is in words (E=1 时，A、B 至少一个为 1，Y 就是 1；E=0 时 Y 总是 0),
  not a formula, so the factored form is not printed. Hint 1 splits the table on E; hint 2 gives the row-by-row
  build (two ANDs, then an OR: passes, 3 parts, ★).
- **Eases gate-4:** gate-4 is a “save a part” level (four parts, box of three); here the player saves a part with an
  idea of their own (E guards once).
- **Hint-3 step:** OR the door and window first, then one AND with E. Hint 3: 3 parts give one star, ★★★ takes 2, both
  ANDs wait for the same E: can E guard only once?
- **No spoiler:** the NOT is only a distractor; nothing inverts. The fact prints the distributive law (after the level is
  solved); it is no gate-4 step and TextPack's gate-4 check raises nothing on it. (A 或 B) 且 X is also the shape of
  gate-5's one-star circuit, but gate-5 prints that in its own hint 2; its step (4 NANDs) is untouched. MAJ and MUX
  were checked: (A 或 B) 且 E is neither.

### gate-4s1 红灯绿灯 (under gate-4, unlock NOR)
- **Practises:** the NOR (green lamp = one NOR) and a NOT on its output for the red lamp (= OR). A one-bubble tutorial
  shows the NOR in the 零件栏.
- **Eases gate-5:** gate-5's hint 2 starts from (A 或 B); here the player has made “或” again from what is at hand.
- **Hint-3 step:** the NOT goes after the NOR, on lamp Y's node, and drives Z. Hint 3 says NOTs between the probes
  and the NOR do not give Z (proved for every such placement) and that Z is the opposite of Y on every row.
- **Sloppy:** a tied NOR as the inverter for Z, cost 8, ★.
- **No spoiler:** NOR and OR are earlier functions; nothing of gate-5 … add-3.

### gate-4s2 三个探头 (under gate-4)
- **Practises:** the NOR inside a bigger circuit: a 3-input NOR in a box of 3 parts (maxParts 3, as gate-4's 控制盒).
  The NOR takes two probes; C joins through an AND, which wants 1 for “quiet”, so C goes through a NOT first.
  Without the limit, NOT, NOT, NOT, AND, AND would also score cost 7 / delay 5 and skip the NOR (the hint test checks
  that it does not fit).
- **Eases gate-5:** three parts of three kinds, where each part's job has to be thought out: the step up toward
  gate-5's four-part circuit.
- **Hint-3 step:** a NOT on C before the AND. Hint 3: the AND needs two 1s; the NOR side is 1 when quiet, the C side 0.
- **Sloppy:** NOR, NOT, NOR (OR of A, B, then NOR with C): cost 9, delay 7, ★.
- **No spoiler:** 3-input NOR is no main level's function; the NOT → AND here is gate-4's own (solved) idea.

## Spoiler checks (tests/side-gate-a.test.js)
- Every text of each side level (title, goal, hints, tutorial, client, brief, fact) against the `give` patterns of the
  STEPS of every later main level (read from `tests/hints-steps.test.js`).
- Every output and every node of each reference, as a function of the inputs it depends on (any order), against the
  functions of every later main level (XOR, XNOR, MUX, MAJ, HA, FA …); functions of main levels up to the home are
  allowed (OR after gate-3).
- gate-1s* … gate-3s*: every text through `TextPack.validate` as a pre-gate-4 field: no 「gate-4 的答案」 warning
  (and the probe 非(A 或 B) = 非A 且 非B still raises it). No NOT feeds a NAND or AND, no NAND feeds a NOT in their
  references (gate-2/3/4's circuits).
- The level's own STEPS: no hint matches `give` or `hintsOnly`; no shown text (goal, tutorial, client, brief, tier
  intro, palette tooltips, the previous level's fact, unlock and after-scene) matches `give`.

## Other checks in the test
ids / side / parent / num / tier / mode / unlocks: null; sort order right after the home; no story text in level
files; palette ⊆ home palette + unlock and ⊆ parts owned; ≤ 1 distractor; ≤ 4 inputs; full truth tables in binary
order against an independent spec; switches and lamps in 真值表 order; parts ≥ 90 apart; reference ★★★ with the par
above; every wrong fails (≥ 3 each, inside palette and maxParts); a sloppy correct circuit passes with fewer stars;
hints 3, ≤ 100 characters, no 答案, no screen-position words, even = spacing, quotes rule, glossary, full-width
punctuation; tutorial vocabulary, bubbles ≤ 60 characters, not guided; every hint claim proven in the simulator; the
text fragment has client + brief (1–3 sentences) for each id, in play order, no before/after, keep words present in
the text and quoted by the level file, and passes TextPack checks in a main slot (only the slot's pin-token warning
is expected; the brief names every pin of its own level).

## Browser look
`node build.js`, then dist/SPICE-MVP.html?unlockall=1&nostory=1 with `SPICE.UI.debug.gotoLevel(id, {tutorial:true})`:
all eight boards load, the tutorial bubbles show, the locked X0 of gate-1s2 draws with its padlock and locked wire,
and `setCircuit(reference)` + run gives ★★★ on each (no page errors). The client/brief panel is empty there until the
runtime merges the side text; the header reads 门电路 1.2 etc. (num), which the runtime may want to show differently.

## For the runtime programmer / lead
- With these files in place, 11 existing unit tests fail, all on “16 levels / main path” assumptions that §13 asks the
  runtime to change: levels.test.js (ORDER and SPEC lists, 16-level counts, LEVEL_STORY entry for side ids,
  required client and non-empty before-dialogue, unlock chain “next level has the unlock” and “gate palettes only
  grow”, `PAR` lookup), hints-steps.test.js (STEPS/EXCEPTIONS must read tests/steps/*.js), artpack.test.js and
  textpack.test.js (16-level counts). Without my files the suite passes (301/301).
- `hints-steps.test.js` `shownText` uses the previous entry of `SPICE.LEVELS` as “the pass card before”; with side
  levels in the list, gate-2's previous level is gate-1s2, etc. My test checks my facts against the later main levels'
  steps either way, so both readings are safe.
- gate-1s2 is the first gate-mode level with a locked gate part (X0); logic.js and editor.js already handle it.
