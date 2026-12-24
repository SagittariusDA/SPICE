# NOTES v1.1 fix-hints: the last hint leaves the player one step

Player request 5 (verbatim): 「最终的hint也不要直接给出最优答案，而是给出提示，让玩家能比较容易地自己找出最终答案。」

The hint review (HR-1 … HR-10) found last hints that still printed the winning step, or only moved it into
hint 2. The verifier marked each finding as taste. The lead decided to apply one standard:

> The last hint must leave the player one real step that is not printed anywhere on the card, in the goal, or in
> a part's tooltip; a question answered by a name or formula already shown in hint 1 or 2, or by the gate's own
> tooltip definition, is a lookup, not a step. It must still be a strong nudge: a stuck player who has read all
> three hints finishes with three stars within a minute or two, without trial and error over many parts.

This round applies the standard to gate-2, gate-4, gate-5, gate-7, add-2, add-3 and mos-4. The other nine levels
keep their texts. The ladder stays idea → method → final nudge.

2026-12-23 (r4-hints): no longer true. r4-hints brought eight of the nine under the standard (mos-2, mos-3,
mos-5, gate-1, gate-3, gate-6, gate-8 and add-1). mos-1 is the one written exception. See `docs/NOTES-v11-r4-hints.md`.

The verifier then marked HR-3 partly fixed and found three smaller problems (VH-1 … VH-3). The "Repair round"
section at the end records that work. It changes add-3's hint 3 again and trims gate-5's hint 3 and gate-7's
hint 2. Where a per-item section below shows a "new" text that the repair round replaced, the repair round has
the current text.

## Summary

| Item | Level | Status | What changed |
| --- | --- | --- | --- |
| HR-1 | gate-5 异或门 | fixed | hint 2 and hint 3 |
| HR-2 | gate-7 选择器 | fixed | hint 2 and hint 3 |
| HR-3 | add-3 两位加法器 | fixed in the repair round | hint 2; hint 3 (rewritten again in the repair round) |
| HR-4 | add-2 全加器 | fixed | hint 3 |
| HR-5 | gate-4 或非门 | fixed | hint 2 and hint 3 |
| HR-6 | mos-4 CMOS 反相器 | fixed | hint 3 |
| HR-10 | gate-2 与门 | fixed | hint 3 |
| HR-7 | mos-5 CMOS 与非门 | left | not in the lead's list |
| HR-8 | gate-3 或门 | left | not in the lead's list |
| HR-9 | gate-6 同或门 | left | not in the lead's list |
| HR-12 | manual (button name) | left | intended wording, tested elsewhere |

## Files changed

- `src/levels/{gate-2,gate-4,gate-5,gate-7,add-2,add-3,mos-4}.js`: only the `hints` array of the `level({...})`
  object that each file pushes onto `SPICE._levelDefs`.
  - In `gate-5.js` I also updated the comment above `SPICE._levelDefs.push`. It said "hint 3 says how the answer
    works" and now describes what hints 2 and 3 do.
  - Nothing else in these files changed: tests, solutions, wrong examples, tutorials and palettes are as before.
- `tests/hints-steps.test.js` (new): the regression test, loaded by `node --test tests/` through `tests/index.js`.
- `docs/CONTRACT.md` §6: a short "Hints (v1.1)" paragraph after the level schema, stating the standard. The
  `hints` comment in the schema was already right ("never the full answer").
- `docs/NOTES-v11-hints-gate.md` and `docs/NOTES-v11-hints-mos-adder.md`: an "Update: fix-hints" section, and
  for each changed level the old 答案 text → first v1.1 text → current text, with the reason.
  - I also corrected sentences in the other levels' sections that pointed at changed text: gate-3 and gate-6
    pointed at gate-4's old wording, and gate-5 said hint 3 introduces 探测器.
  - Their "known issues" about the manual and the contract are marked as resolved.
- `docs/NOTES-v11-fix-hints.md`: this file.

Not changed:
- `src/ui.js`. The manual (search 卡住了) already says 「提示从浅到深，最后一条只指方向，不直接给答案。」, which
  matches the standard.
  - 2026-12-23 (r4-hints): mos-1 now keeps a how-to last hint as the written exception, so the manual should
    name it. The proposed wording is in `docs/NOTES-v11-r4-hints.md`; `src/ui.js` is not r4-hints' file.
- The other nine levels. I checked that none of them now reads inconsistently with the new texts; see "Left".
  - 2026-12-23 (r4-hints): eight of them were rewritten later; see `docs/NOTES-v11-r4-hints.md`.

## Per item

The texts below are the full new hints. A hint not listed is unchanged. "Step" is what the player still has to
work out after reading all three hints.

### HR-1 gate-5 异或门 (par cost 4, delay 3; ★★★ only with the 4-NAND XOR)

- Hint 2 (`src/levels/gate-5.js`, `hints[1]`):
  - old: Y = (A 或 B) 且 与非(A, B)：3 个零件就能过关。高手解法：先用一个与非门算出 与非(A, B)，再让它分别和 A、B 做与非。
  - new: Y = (A 或 B) 且 与非(A, B)：3 个零件就能过关。高手解法用“探测器”：与非(A, 非B) 只在 A=1、B=0 时输出 0。A=0、B=1 那行也配一个，再用与非门汇总。
- Hint 3 (`hints[2]`):
  - old: 两块与非门当“探测器”：与非(A, 与非(A, B)) 只在 A=1、B=0 时输出 0，与非(B, 与非(A, B)) 只在 A=0、B=1 时输出 0。Y 正好在这两行为 1：第四块与非门怎么接？
  - new: 两个探测器加一个汇总，要用两个非门，一共 5 个零件。只用 4 块与非门的关键：A=1 时，与非(A, B) 和 非B 一样吗？B=1 时，它又和谁一样？
  - now (repair round, VH-2: one line shorter, same step): 探测器要用两个非门，一共 5 个零件。只用 4 块与非门的关键：A=1 时，与非(A, B) 和 非B 一样吗？B=1 时，它又和谁一样？
- Why the old texts failed the standard: hint 2 described three of the four NANDs, hint 3 printed them as
  formulas, and the only question left was the collector.
- Step left: a detector ignores its second input in the rows where its first input is 0. So 与非(A, B) can stand
  in for 非B and for 非A at once, and one shared NAND replaces both NOTs.
- The help hint 3 still gives:
  - it names the cost of the hinted circuit (5 parts);
  - it gives the identity to test (A=1: 与非(A, B) = 非B).
- Versus the reviewer's replacement: that version still printed 与非(A, B) feeding both detectors and left an A/B
  choice. Here the shared NAND is the step itself.
- Tests (`tests/hints-steps.test.js`):
  - "gate-5 leaves the player the step": no hint, goal or brief prints 与非(A, 与非(A, B)), 「分别和 A、B 做与非」,
    「共用」 or the like.
  - "gate-5 claims hold": 与非(A, 非B) is 0 only at A=1, B=0; the 5-part detector circuit passes with ★; at A=1,
    与非(A, B) = 非B, and at B=1 it equals 非A; the shared 4-NAND circuit gets ★★★.

### HR-2 gate-7 选择器 (par cost 4, delay 3; every ★★★ circuit has 4 parts)

- Hint 2 (`src/levels/gate-7.js`, `hints[1]`):
  - old: “A 通过”= A 且 非S，“B 通过”= B 且 S，两路再“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器，再用与非门汇总。
  - new: “B 通过”= B 且 S。“A 通过”也写成一个“且”，两路再“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器，再用与非门汇总。
  - now (repair round, VH-2: one line shorter, same content): “B 通过”= B 且 S，“A 通过”也是一个“且”，两路“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器和汇总。
- Hint 3 (`hints[2]`):
  - old: 三星解法正好 4 个零件。“A 通过”的探测器是 与非(A, 非S)：只在 S=0 且 A=1 时输出 0，不管 B 是多少。“B 通过”的探测器该接哪两个信号？
  - new: 三星解法正好 4 个零件：两个探测器、一个汇总，还多一个。“A 通过”的探测器要在 S=0、A=1 时输出 0，可与非门要两个输入都是 1 才输出 0：多出的那个零件怎么用？
- Why the old texts failed the standard:
  - Hint 3 printed the hard detector and asked for the easy one, 与非(B, S). Hint 2 had already written B 且 S,
    so the answer was a lookup.
  - Hint 2 also printed 非S, so the reviewer's replacement (ask how to use the extra part) would only have moved
    the step.
- Step left: S=0 has to become a 1 before the A detector can see it, so the extra part inverts S.
  - A NOT works, and so does a NAND with both inputs on S.
  - 与非(A, S) also works, because it equals 非S whenever A=1.
- Help still given:
  - Hint 1 says Y=A when S=0, so 「“A 通过”也写成一个“且”」 is quick: A 且 非S. The ★ pass with AND/AND/OR stays
    reachable.
  - Hint 3 gives the ★★★ shape and the exact condition for the A detector.
- Tests:
  - "gate-7 leaves the player the step": no 非S, 「S 取反」, 「NOT S」 or 「S 接非门」 anywhere in the hints, goal,
    tutorial or brief.
  - "gate-7 claims hold":
    - AND/AND/OR with a NOT on S passes;
    - without inverting S it fails;
    - 与非(A, S) is not the A detector;
    - NOT S plus three NANDs gets ★★★ with 4 parts;
    - a search over every circuit of at most 3 parts with cost ≤ 4, using the simulator's own `SPICE.LIB[t].eval`,
      finds none that computes Y. Each part costs at least 1, so every ★★★ circuit has exactly 4 parts, as hint 3
      says.

### HR-3 add-3 两位加法器 (★★★ = HA + FA; FA + FA passes with ★)

- Hint 2 (`src/levels/add-3.js`, `hints[1]`):
  - old: 每一列用一个加法零件：最低位只加 A0、B0 两个数，用 HA；高一位要加 A1、B1 和低位送来的进位，三个数，用 FA。低位的进位怎么交给高一位？
  - new: 每一列用一个加法零件：高一位要加 A1、B1 和低位送来的进位，用 FA，进位接进它的 CIN。最低位也放一个 FA，就能过关。
- Hint 3 (`hints[2]`):
  - old: 一个 HA 加一个 FA，2 个零件就能拿三颗星。关键的一根导线：HA 的进位 C 接 FA 的 CIN。三盏灯各接哪个输出？别忘了 S2 也是一个进位。
  - new: 两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。看看最低位那个 FA：它的 CIN 接了什么？那一列其实要加几个数？
  - now (repair round, HR-3 "partly"): 两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。比一比两列：每一列真正要加的数一样多吗？
  - The verifier found the "new" text still pointed at the idle pin. "Step left", "Help still given" and "Tests"
    below describe that text; "Repair round", HR-3, has the current ones.
- Why the old texts failed the standard:
  - Hint 2 named the part for each column, and hint 3 gave the key wire.
  - The lamps that were left come from the pin names and the goal (「S2 是最高位的进位」).
- Step left: the lowest FA's CIN is connected to nothing, so that column adds only two numbers. That is the HA's
  job, and the HA tooltip says so (「把两个一位二进制数相加」).
- Help still given:
  - Hint 2 gives the ★ pass with the carry wire.
  - Hint 3 points at the idle pin and asks how many numbers that column adds.
- Versus the reviewer's replacement: it still named HA and FA, and asked which FA input takes the HA's carry. With
  A1 and B1 taken, CIN is the only input left, so that was a lookup too. Here choosing the HA is the step.
- Tests:
  - "add-3 leaves the player the step": no hint names HA or 半加器, prints 「C 接 FA 的 CIN」 or says the lowest
    column adds two numbers.
  - "add-3 claims hold": FA + FA (lowest CIN open) passes with ★; HA + FA gets ★★★ with 2 parts.

### HR-4 add-2 全加器 (★★★ = HA, HA, OR)

- Hint 3 (`src/levels/add-2.js`, `hints[2]`):
  - old: 两个 HA 的进位 C 不能直接接到 COUT：两个输出不能接在同一个节点上。再加一个门把它们合起来，3 个零件就能拿三颗星。任一个 C 是 1，COUT 就是 1：用哪个门？
  - new: 两个 HA 的进位 C 不能直接接到 COUT：两个输出不能接在同一个节点上。再加一个门把它们合起来，3 个零件就能拿三颗星。1+1+0 和 0+1+1 各是哪个 HA 出的进位？
- Why the old text failed the standard: 「任一个 C 是 1，COUT 就是 1」 is the OR tooltip's definition
  (只要有一个输入为 1，输出就是 1), so the question was a lookup.
- Step left: the two sums show that each HA can be the one that carries. So COUT is 1 when either carries, and
  the gate is the OR.
- Picking XOR instead also passes, but with ★ (cost 14 > 13), because the two carries are never 1 together. That
  is at most a second try, not trial over many parts.
- Versus the reviewer's replacement: 「哪种门合得对，又最省？」 reached OR by trying gates. Tracing the two sums
  gets there by reasoning.
- Tests:
  - "add-2 leaves the player the step": no hint says 「任一个 C 是 1」, names 或门 or OR, or uses 「只要有一个」
    or 「至少一个」.
  - "add-2 claims hold":
    - both carries straight on COUT are refused with the two-outputs error;
    - 1+1+0 carries from the first HA and 0+1+1 from the second (`SPICE.simulate`);
    - HA, HA, OR gets ★★★ with 3 parts.

### HR-5 gate-4 或非门 (par cost 4, delay 3, at most 3 parts)

- Hint 2 (`src/levels/gate-4.js`, `hints[1]`):
  - old: 先造“或”再取反，要 NOT、NOT、NAND、NOT 四个零件，超了。可 NAND 后面跟一个 NOT，合起来就是一个 AND。
  - new: 先照上一关用 NOT、NOT、NAND 搭出“或”，再接一个 NOT 取反：四个零件就能算出 Y，可控制盒只塞得下 3 块，得省掉一块。
- Hint 3 (`hints[2]`):
  - old: A=0 就是 非A=1。先给 A、B 各接一个非门，“A=0 且 B=0”就变成了“两个都是 1”。剩下一个零件：哪个门只在两个输入都是 1 时输出 1？
  - new: NOT、NOT、NAND、NOT 这四个零件里，有两个相连的合起来，正好是零件栏里的一块芯片。是哪两个？换上它就是三星解法。
- Why the old texts failed the standard: hint 2 said that NAND followed by NOT is an AND. Hint 3 placed both NOTs
  and asked for a gate by its tooltip definition.
- Step left: find the connected pair that is one chip: NAND then NOT is the AND. A NOT into the NAND is no chip,
  so the answer is unique.
- Help still given:
  - Hint 2 builds the 4-part chain from gate-3's OR, which the player knows. It is right on every row, but the
    level refuses it for having too many parts.
  - gate-3's hint 3 taught the same move the other way round (AND then NOT = NAND).
- Versus the reviewer's replacement: it had the player rewrite 「A=0 且 B=0」. The chip question keeps the
  De Morgan idea in hint 1 and gate-3's merging idea, and needs no new formula.
- Tests:
  - "gate-4 leaves the player the step": no 「NAND 后面跟一个 NOT」, 「各接一个非门」, the AND definition,
    「合起来…AND」 or 「换成 AND」.
  - "gate-4 claims hold":
    - NOT, NOT, NAND, NOT is right on every row but refused with 零件太多;
    - with `SPICE.LIB[t].eval`, NAND then NOT matches exactly one palette chip (AND), and a NOT into the NAND
      matches none;
    - NOT, NOT, AND gets ★★★.

### HR-6 mos-4 CMOS 反相器 (★★★ = PMOS + NMOS; a resistor caps at ★★)

- Hint 3 (`src/levels/mos-4.js`, `hints[2]`):
  - old: 两个栅极 G 接在同一个信号上：它是 0 时 PMOS 导通、Y=1；它是 1 时 NMOS 导通、Y=0。两只总有一只关着，不漏电。要让 Y 总和 A 相反，这个信号该是谁？
  - new: A=0 时 Y=1，A=1 时 Y=0。每一行只该有一只管子导通，都通就短路：A=0 时是哪一只？A=1 时呢？照它们的导通条件，两个栅极 G 各该接哪里？
- Why the old text failed the standard: it gave the key connection (both gates on one signal). Its question was
  answered by the goal (Y = 非 A).
- Step left: work out per row which transistor must conduct (A=0: the PMOS pulls Y up; A=1: the NMOS pulls it
  down). Then read the conduction conditions from hint 1 or the tooltips: PMOS at G=0, NMOS at G=1. So both gates
  go to A.
- Versus the reviewer's replacement: it printed which transistor conducts in each row. Here the player also works
  that out, from hint 1 and the rule that both conducting is a short.
- Tests:
  - "mos-4 leaves the player the step": no 「同一个信号」, 「总和 A 相反」 or 「G 接 A」 / 「都接 A」.
  - "mos-4 claims hold": with hint 2's D/S wiring, of the 16 ways to wire the two gates to A, VDD, GND or Y,
    only both on A passes, with ★★★; both conducting is reported as a short (短路).

### HR-10 gate-2 与门 (★★★ = NAND + NOT)

- Hint 3 (`src/levels/gate-2.js`, `hints[2]`):
  - old: 两把钥匙 A、B 都接进与非门。看真值表里 A=1、B=1 那一行：Y 要是 1，与非门却输出 0。它的输出要先经过哪个零件，才能接到 Y？
  - new: 两把钥匙 A、B 都接进与非门，再把它的输出直接接到 Y：真值表四行全都反了。非门接在哪里，才能把四行一起扳回来？
- Why the old text failed the standard: it placed the missing part (between the NAND output and Y). It then asked
  which part, and hint 2 had just named the NOT.
- Step left: reason from "all four rows are reversed" to "invert the output", rather than the inputs. NOTs on
  both inputs flip only two rows (that is an OR).
- Versus the reviewer's replacement: 「输入上，还是输出上？两种都试试」 was a coin flip. This version gives the
  reason to choose.
- The story keep word 两把钥匙 stays.
- Tests:
  - "gate-2 leaves the player the step": no 「经过哪个零件」, 「与非门的输出接非门」 or 「非门接在输出」.
  - "gate-2 claims hold": NAND straight to Y reverses all four rows; NAND → NOT gets ★★★; NOTs on the inputs fail.

## How it was tested

Scratch scripts and logs are in `/home/user/spice-stage/v11/fix-out/hints/`. The scratch scripts load the
simulator from the worktree, the same way `tests/levels.test.js` does.

- **Claims** (`claims.js` → `claims.log`): every factual claim in the 7 changed levels' hints checked against
  `SPICE.runLevel` / `SPICE.simulate`, and the circuit the three hints lead to gets ★★★. ALL OK: 57 checks,
  0 failed.
- **Exhaustive search** (`search.js`):
  - bitmask search over small circuits, every hit re-run through `runLevel`;
  - it backs every "only" or part-count claim (gate-4, gate-5, gate-7, add-2, add-3).
- **Text lint** (`lint.js`): all 48 hints are clean. It checks:
  - at most 100 characters;
  - no 答案 and no screen-position words;
  - the glossary (no 网络, 调色板, 元件, …);
  - full-width punctuation outside formulas;
  - only the level's own pin, part and IO names;
  - the story keep words.
- **Regression test** (`tests/hints-steps.test.js`): 15 tests, all pass, about 0.3 s.
  - Run against a copy of the master texts (`oldtree/`), it fails all 7 "leaves the player the step" tests and
    passes the simulator tests. The simulator facts did not change; the texts did.
  - Its circuit search has a positive control (`search-control.js`):
    - it finds the known 4-part gate-7 circuits, gate-2's NAND + NOT and gate-4's 3-part NORs;
    - with MUX added to gate-7's palette it finds the 1-part MUX, so the "no 3-part circuit" check would catch
      such a change.
- **Browser, every changed card** (`shots.js` → `shots.log`, `shots/<id>-<w>x<h>.png`, built `dist/`):
  - all 7 levels at 390×844 (touch) and 1440×900 (mouse);
  - PASSED: 196 checks, 0 failed (31.2 s, load 0.06);
  - each card is 330 px wide and 301–372 px tall, with no scrolling;
  - no formula is split across lines and there are no console errors.
  - I looked at the screenshots. gate-4's hint 3 lost a one-word last line after I shortened 「换成那一块，就是」 to
    「换上它就是」.
- **`node tests/e2e-hints-gate.js`**: PASSED, 288 checks, 0 failed (36.6 s, load 0.00 → 0.79).
- **Full test set** (see "Full test set" below).

## Left, and why

- **HR-7 (mos-5), HR-8 (gate-3), HR-9 (gate-6):** the lead's list leaves these nine levels alone. I checked that
  they read consistently with the new texts:
  - gate-6's hint 3 「像造或非门时那样，先把 A、B 各自取反」 still points at something a gate-4 player built.
    Every ★★★ circuit of gate-4 is two inverters plus an AND, and following gate-4's hints builds NOT, NOT, AND.
    (Corrected in the repair round, VH-3: this used to say every circuit that passes gate-4. The ★★ ones invert
    one input and reuse it in a NAND.)
  - gate-3's hint 3 (AND then NOT = NAND) is now the idea gate-4's hint 3 builds on.
  - gate-6's hint 2, gate-7 and gate-8 use 探测器 and the NAND collector. gate-5's hint 2 now introduces them.
  - mos-5's hint 1 (which half pulls Y to GND, which to VDD) continues mos-4's new row-by-row hint.
  - The tutorials do not print any of the steps; for example mos-4's tutorial asks 「栅极接谁？」. The test checks
    goals, tutorials and briefs.
  - 2026-12-23 (r4-hints): HR-7, HR-8 and HR-9 are fixed now. The gate-3 and gate-6 hint 3 texts quoted above were
    replaced; see `docs/NOTES-v11-r4-hints.md`.
- **HR-12 (manual says 「看下一条提示」):** the verifier found it intended and documented. `tests/e2e-hints-ui.js`
  checks the phrase, and the text is in `src/ui.js`, which is not in my files.
- **HR-11, HR-13, CR-3, DP-4** (hint card persistence, formula wrapping) are the board fixer's items.
  - For HR-13: with the current texts no formula breaks across lines at 330 px in headless Chromium
    (`shots.log`, "split formulas" all empty).
  - Another font can break lines elsewhere. The board fixer's nowrap change in `renderHintCard` would cover
    that.
  - If the board fixer instead edits the hints of `src/levels/gate-5.js`, that conflicts with this branch's hint
    lines; the merge should keep these texts.
- **Not measured with players.** "A minute or two" is a judgement from the hint ladder and the simulator checks,
  not a play test.

## Full test set

Run in this worktree after the last text change, one after another, with a fresh `node build.js`. The script
and logs are in `/home/user/spice-stage/v11/fix-out/hints/full/` (`run-all.sh`, `summary.log`, one log per
step). Load is `/proc/loadavg` before → after each step. Every check passed on its first run, so nothing was
repeated.

| Command | Result | Time | Load |
| --- | --- | --- | --- |
| `node --test tests/` | 187 tests, 187 pass, 0 fail (172 before, plus 15 in `hints-steps.test.js`) | 1.1 s | 0.02 |
| `node tests/e2e.js` | PASSED: 327 checks, 0 failed | 124.3 s | 0.02 → 1.63 |
| `node tests/e2e-dialogue.js` | OK: 123 passed, 0 failed | 31.6 s | 1.63 → 1.30 |
| `node tests/e2e-hints-gate.js` | PASSED: 288 checks, 0 failed | 35.8 s | 1.30 → 1.00 |
| `node tests/e2e-hints-ui.js` | PASSED: 114 checks, 0 failed | 37.2 s | 1.00 → 1.00 |
| `node tests/e2e-portraits.js` | 51 passed, 0 failed | 11.4 s | 1.00 → 1.08 |
| `node tests/e2e-textpack.js` | PASSED: 107 checks, 0 failed | 18.3 s | 1.08 → 1.06 |
| `node tests/e2e-transition.js` | 46 passed, 0 failed | 24.4 s | 1.06 → 1.19 |

Timing check (player request 9, in `e2e-hints-ui.js`): the 16-row add-3 table showed its result after 1921 ms,
under the 2 s limit, on the first run at load 1.00.

The 9 player requests still work. Each is covered by a suite above that passes:

| Request | Covered by |
| --- | --- |
| 1, part tooltips with NAND 当量 and delay | `e2e-hints-ui.js` |
| 2, transition animation | `e2e-transition.js` |
| 3, portraits | `e2e-portraits.js` |
| 4, hint card re-shows seen hints | `e2e-hints-ui.js` |
| 5, last hints (this change) | `hints-steps.test.js`, `e2e-hints-gate.js` |
| 6, dialogue review | `e2e-dialogue.js` |
| 7, text speed setting | `e2e-dialogue.js` |
| 8, text pack and prompt | `textpack.test.js`, `e2e-textpack.js` |
| 9, run pacing | `e2e-hints-ui.js` |

## Repair round

The verifier checked commit 71c530e adversarially. It marked HR-3 partly fixed, and HR-7, HR-8, HR-9 and HR-12
not fixed: those four are outside the lead's list, and its own note for them says there is nothing to do this
round. It also found three new problems: VH-1 (minor), VH-2 and VH-3 (nits). This round fixes HR-3 and VH-1 …
VH-3, and leaves the other four as the lead decided.

| Item | Where | Verifier | Now | What changed |
| --- | --- | --- | --- | --- |
| HR-3 | add-3 两位加法器 | partly | fixed | hint 3 rewritten again; 7 more give patterns and 2 more claims in the test |
| VH-1 (minor) | `docs/CONTRACT.md` §6 | new | fixed | the last-hint standard is scoped to the seven levels |
| VH-2 (nit) | gate-5, gate-7 | new | fixed | gate-5 hint 3 and gate-7 hint 2 one line shorter; cards back to 324 px; lamp check in `e2e-hints-gate.js` |
| VH-3 (nit) | notes | new | fixed | the gate-7 and gate-4 search claims corrected |
| HR-7 | mos-5 CMOS 与非门 | not fixed | left | not in the lead's list |
| HR-8 | gate-3 或门 | not fixed | left | not in the lead's list |
| HR-9 | gate-6 同或门 | not fixed | left | not in the lead's list |
| HR-12 | manual (`src/ui.js`) | not fixed | left | not my file; the wording is intended |

2026-12-23 (r4-hints): HR-7, HR-8 and HR-9 were fixed later, and the VH-1 scoping was replaced: CONTRACT §6 now
applies the standard to every level but mos-1. See `docs/NOTES-v11-r4-hints.md`.

### Files changed in this round

- `src/levels/add-3.js` `hints[2]`, `src/levels/gate-5.js` `hints[2]` and `src/levels/gate-7.js` `hints[1]`:
  only these three strings. Nothing else in the level files changed.
- `tests/hints-steps.test.js`:
  - more add-3 give patterns;
  - `OLD` holds a list of texts per level, and add-3's list also has the first fix-hints text;
  - `shownText` covers everything the player reads besides the hints: the goal, the tutorial, the client, the
    brief, the dialogue before the level, the tier intro and the tooltips of the level's palette parts. The
    failure message now says "text the player reads besides the hints" instead of "goal/tutorial/brief";
  - the add-3 claims test checks two more facts.
- `tests/e2e-hints-gate.js`: the lamp check for VH-2.
- `docs/CONTRACT.md` §6, "Hints (v1.1)": VH-1.
- `docs/NOTES-v11-hints-gate.md` and `docs/NOTES-v11-hints-mos-adder.md`: a repair-round paragraph, the scoped
  standard, the old → new texts with reasons, and the corrected claims.
- This file: the pointer after the standard, the HR-3 row of the summary, "now (repair round)" lines under HR-1,
  HR-2 and HR-3, the corrected gate-6 sentence under "Left, and why", and this section.

### HR-3 add-3: hint 3 no longer points at the idle pin

- What the verifier found:
  - The fix-hints hint 3 pointed at the exact part and its idle pin (「看看最低位那个 FA：它的 CIN 接了什么？」).
  - Its closing question, how many numbers that column adds, is answered on the card. Hint 1's example adds
    two numbers in the lowest column (「最低位 1+1=10」), and hint 2 gives the carry to the higher column only.
  - So only the HA tooltip was left to look up.
- Hint 3 (`src/levels/add-3.js`, `hints[2]`):
  - fix-hints: 两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。看看最低位那个 FA：它的 CIN 接了什么？那一列其实要加几个数？
  - now: 两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。比一比两列：每一列真正要加的数一样多吗？
  - The first sentence stays, and the comparison is the one the verifier suggested. 49 characters, 3 lines on
    every card.
- Step left, in two moves the player makes:
  - **Notice the difference.** The higher column adds A1, B1 and the carry. The lowest column has nothing below
    it, so it adds only A0 and B0, and its FA's third input does nothing.
  - **Act on it.** The part that adds just two numbers, the HA, takes that column, and its C feeds the FA's CIN.
    That is the wire hint 2 drew from the lower FA's COUT.
  - No hint names the column, the part, the pin or the count.
- It is still a strong nudge:
  - there are only two columns to compare, and hint 3 gives the part count (2);
  - HA and FA are the only palette parts with a sum and a carry output, and the HA tooltip says it adds two
    one-bit numbers;
  - a player who built hint 2's ★ circuit only has to swap one part.
- Simulator (`claims-repair.log`):
  - FA + FA passes with ★ (cost 18, delay 12); HA + FA gets ★★★ (cost 14, delay 9);
  - S0 depends on A0 and B0 only, and S1 = A1 ⊕ B1 ⊕ the carry;
  - an FA whose CIN reads 0 gives the HA's S and carry on all four rows;
  - an HA in the higher column fails (「输出 S1 应为 1，实际为 0」), so the step is about the lowest column.
- Search over every circuit of at most 2 parts (`search-repair.js`, `search-repair.log`):
  - the only ★★★ circuits are HA(A0, B0) + FA(A1, B1, HA.C), in 12 pin orders;
  - every other passing circuit is FA + FA with an input of the lower FA left open, with ★ (36).
- Regression checks (`tests/hints-steps.test.js`):
  - "add-3 leaves the player the step" also rejects these, in the hints and in everything else the player reads:
    - 「CIN 接了什么」 and 「要加几个数」;
    - 「最低位那个 FA」 (or 那块, 的);
    - CIN called idle (空着, 没接, 闲着, 悬空, 用不上, 没用), in either order;
    - 「最低位…不用 FA」 and 「最低位…没有…进位」.
  - "the patterns catch the texts that gave the step away" also checks the fix-hints add-3 text.
  - "add-3 claims hold" also checks that an FA with CIN = 0 adds like an HA, and that an HA in the higher column
    fails.
  - Proof: on a copy of the 71c530e texts (`repair/tree-head/`) the file fails only "add-3 leaves the player the
    step" (14 pass, 1 fail). On the master texts (`repair/tree-master/`) it fails the 7 "leaves the step" tests,
    as before.

### VH-1: CONTRACT §6 scoped to the seven levels

- Old: the "Hints (v1.1)" paragraph stated the standard as if every level met it.
- Now it has three parts:
  - **Every level:** the format rules that `tests/levels.test.js` enforces, and the idea → method → final nudge
    ladder.
  - **The standard:** it applies to gate-2, gate-4, gate-5, gate-7, add-2, add-3 and mos-4. It lists everything
    the player reads, as `shownText` does, and names the regression test.
  - **The other nine levels do not meet it yet:**
    - mos-1, mos-2, gate-1 and add-1 are tutorial levels: their tutorial dictates the wiring by design;
    - mos-3, mos-5, gate-3, gate-6 and gate-8 were left by the lead's decision;
    - to bring a level under the standard, rewrite its hints and add it to `tests/hints-steps.test.js`.
  - 2026-12-23 (r4-hints): r4-hints did that for all of them but mos-1, which stays as the written exception.
- I checked the five left levels against the contract's sentence about them:
  - mos-3's hint 3 asks for the signal that the goal gives (A);
  - mos-5's hint 3 answers hint 2's question (the GND side in series, the VDD side in parallel);
  - gate-3's hint 3 asks for the chip whose name is AND plus NOT (与非);
  - gate-6's hint 3 builds the 「都是 0」 detector that hint 2 leaves open (invert A and B first), and its aside
    describes the OR by what it does;
  - gate-8's hint 3 asks which gate makes 「两个都是 1」, which is the AND tooltip (「两个输入都为 1 时输出 1」).
- The two hint notes files now say the same where they quote the standard.

### VH-2: gate-5 and gate-7 cards back to 324 px

- What the verifier found: the fix-hints texts made the gate-5 and gate-7 cards one line taller (324 → 348 px).
  At 1440×900 the card then ends at y = 503 and covers the middle of lamp Y (y 468–505).
- gate-5 hint 3 (`hints[2]`):
  - fix-hints: 两个探测器加一个汇总，要用两个非门，一共 5 个零件。只用 4 块与非门的关键：A=1 时，与非(A, B) 和 非B 一样吗？B=1 时，它又和谁一样？
  - now: 探测器要用两个非门，一共 5 个零件。只用 4 块与非门的关键：A=1 时，与非(A, B) 和 非B 一样吗？B=1 时，它又和谁一样？
  - 69 characters, 3 lines (72 px spare on the last line at 1440×900, 41 px at 360 px wide).
  - Hint 2 already introduces the two detectors and the collector, and 「一共 5 个零件」 still counts them. The
    step is unchanged: one shared 与非(A, B) in place of both NOTs.
- gate-7 hint 2 (`hints[1]`):
  - fix-hints: “B 通过”= B 且 S。“A 通过”也写成一个“且”，两路再“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器，再用与非门汇总。
  - now: “B 通过”= B 且 S，“A 通过”也是一个“且”，两路“或”起来就能过关。想更省更快：像上一关那样，用与非门当探测器和汇总。
  - 65 characters, 3 lines (58 px spare on the last line at 1440×900, 40 px at 360 px wide).
  - It still leaves “A 通过” (A 且 非S) for the player to write, and still does not print 非S.
- Cards with every hint open (`cards-repair.log`, `measure-allgate.log`):
  - gate-5 and gate-7 are 324 px tall at 390×844, 360×780 and 1440×900, as on master.
  - At 1440×900 the card ends at y = 479. It overlaps only the top 11 of lamp Y's 37 px, as on master, and the
    lamp's middle is in view.
- The claims of both hints still hold (`claims-repair.log`):
  - gate-5: the 5-part detector circuit passes with ★ (cost 5, delay 3); 与非(A, B) = 非B at A=1 and 非A at
    B=1; the shared 4-NAND circuit gets ★★★;
  - gate-7: 「B 且 S」 is Y on the S=1 rows; AND, AND, OR with NOT S passes with ★ (cost 8, delay 5); the NAND
    version gets ★★★ (cost 4, delay 3).
- Regression check (`tests/e2e-hints-gate.js`): at 1440×900, with every hint open, the card must leave the middle
  of each lamp in view on gate-1, gate-2, gate-3, gate-4, gate-5 and gate-7 (`LAMP_IN_VIEW_DESKTOP`).
  - Proof: against a build of 71c530e (`repair/headfull/dist/`, run with `SPICE_DIST`) the suite fails exactly
    the gate-5 and gate-7 lamp checks (292 of 294 pass). Against this round's build it passes 294 of 294.
  - gate-6 and gate-8 are left out. Their texts did not change, and their 372-px cards already covered lamp Y's
    middle on master. That comes from where the card sits, not from the hint text.

### VH-3: two claims in the notes

- gate-7, in `NOTES-v11-hints-gate.md`:
  - old: every ★★★ circuit has exactly 4 parts, "3 of them NANDs";
  - now: two NAND detectors, a NAND collector and one extra part, which is NOT S, 与非(S, S) or 与非(A, S);
    with the last two, all four parts are NANDs;
  - search (`search-repair.log`): 32 ★★★ circuits counted once per wiring (96 counting part orders), all with
    4 parts. The extra part is NOT(S), NAND(S, S), NAND(A, S) or NAND(S, A).
- gate-4, in `NOTES-v11-hints-gate.md` (the gate-4 heading and simulator bullet, the gate-6 bullet) and in this
  file under "Left, and why":
  - old: every circuit that passes gate-4 (every 3-part NOR) is two inverters plus an AND;
  - now: every ★★★ circuit is two inverters plus an AND; the ★★ ones invert one input and reuse it in a NAND;
  - search: 24 passing circuits, all with 3 parts. 8 get ★★★: two inverters (NOT, or a NAND with both inputs on
    one signal) plus an AND. 16 get ★★ (delay 4), for example NOT(A), 与非(B, 非A), AND. Counting part orders
    gives 16 + 16, the verifier's count and the one in the `gate-4.js` comment.
- gate-6's hint 3 (「像造或非门时那样，先把 A、B 各自取反」) still points at something the player built: following
  gate-4's hints builds NOT, NOT, AND, and every ★★★ gate-4 circuit inverts both inputs.

### Left in this round

- **HR-7 (mos-5), HR-8 (gate-3), HR-9 (gate-6):** not in the lead's list. CONTRACT §6 now says these levels do not
  meet the standard yet.
- **HR-12 (manual wording):** the text is in `src/ui.js`, which is not my file. The verifier found the wording
  intended, and `tests/e2e-hints-ui.js` checks it.
- **The comment in `src/levels/gate-4.js`** ("Every 3-part NOR is two inverters + AND (scratch search: 16 circuits
  with delay 3, 16 slower ones with delay 4)"):
  - its numbers are right, but its first clause holds only for the 16 with delay 3;
  - it is outside the hints field I own, so I left it. Whoever owns the file can write "Every ★★★ NOR".
- **Where the card sits** (the board fixer's area; the same on master):
  - at 1440×900, the 372-px gate-6 and gate-8 cards cover lamp Y's middle, the add-3 card covers S2 and S1, the
    add-2 card covers S and the mos-4 card covers Y;
  - at 1280×800 and 1366×768, every gate card covers lamp Y's middle;
  - on phones, every open card covers lamps.
  - If the board fixer moves the card, gate-6, gate-8 and the other sizes can join `LAMP_IN_VIEW_DESKTOP`.
- **Not measured with players,** as before.

### How this round was tested

Scratch scripts and logs are in `/home/user/spice-stage/v11/fix-out/hints/repair/`.

| Check | Result |
| --- | --- |
| `claims-repair.js` → `claims-repair.log` | ALL OK, 22 checks: the add-3, gate-5 and gate-7 claims and the VH-3 searches |
| `search-repair.js` → `search-repair.log` (written for this round; it does not reuse `../search.js`) | add-3, at most 2 parts: 12 ★★★ and 36 ★. gate-7, at most 4 parts and cost 4: 32 ★★★ and 16 ★★. gate-4, at most 3 parts: 8 ★★★ and 16 ★★. With `ORDERED=1`: gate-4 16 + 16, gate-7 96 ★★★. Every hit re-run through `SPICE.runLevel` |
| `scan-shown.js` → `scan-shown.log` | the give patterns over the hints and everything else the player reads for the 7 levels: no matches |
| `../lint.js` | all 48 hints clean. add-3 hint 3 has 49 characters, gate-5 hint 3 69, gate-7 hint 2 65 |
| `cards-repair.js` → `cards-repair.log`, `shots/` | PASSED: 146 checks, 0 failed (57.2 s, load 0.06 → 0.85). Details below |
| `tests/hints-steps.test.js` on the 71c530e texts | fails "add-3 leaves the player the step" only (14 pass, 1 fail) |
| `tests/e2e-hints-gate.js` on the 71c530e build | FAILED: the gate-5 and gate-7 lamp checks (292 of 294 pass) |

`cards-repair.js` covers the 7 changed levels:
- at 390×844 and 360×780 with touch, and at 1440×900 with the mouse;
- each opened from the level select with real taps or clicks.

It checks that:
- each card shows the hints from `src`, does not scroll and splits no formula, with no console errors;
- at 1440×900, the gate-5 and gate-7 cards leave the middle of every lamp in view;
- at all three sizes, the hinted circuits of add-3, gate-5 and gate-7 get ★★★ through the real 「运行测试」, and
  their hint-2 circuits get ★.

I also looked at `shots/add-3-390x844.png`, `add-3-1440x900.png`, `gate-5-1440x900.png` and
`gate-7-1440x900.png`. The cards read cleanly, and the gate-5 and gate-7 cards end above lamp Y.

### Full test set (repair round)

Run in this worktree after the last hint and test change, one after another, with a fresh `node build.js`. The
script and logs are in `/home/user/spice-stage/v11/fix-out/hints/repair/full/` (`run-all.sh`, `summary.log`, one
log per step). Load is `/proc/loadavg` before → after each step. Every check passed on its first run, so nothing
was repeated.

After this run only one assertion message in `tests/hints-steps.test.js` changed (see "Files changed in this
round"). `node --test tests/` then passed again: 187 of 187, 0.9 s, load 0.18. The proof runs on the 71c530e and
master texts gave the same results as before.

| Command | Result | Time | Load |
| --- | --- | --- | --- |
| `node build.js` | built `dist/SPICE-MVP.html` (580.8 KiB) | under 0.1 s | 0.43 |
| `node --test tests/` | 187 tests, 187 pass, 0 fail | 1.0 s | 0.43 |
| `node tests/e2e.js` | PASSED: 327 checks, 0 failed | 119.7 s | 0.43 → 0.93 |
| `node tests/e2e-dialogue.js` | OK: 123 passed, 0 failed | 30.7 s | 0.93 → 0.93 |
| `node tests/e2e-hints-gate.js` | PASSED: 294 checks, 0 failed (288 before, plus 6 lamp checks) | 35.3 s | 0.93 → 0.91 |
| `node tests/e2e-hints-ui.js` | PASSED: 114 checks, 0 failed | 36.1 s | 0.91 → 0.76 |
| `node tests/e2e-portraits.js` | 51 passed, 0 failed | 10.8 s | 0.76 → 1.45 |
| `node tests/e2e-textpack.js` | PASSED: 107 checks, 0 failed | 16.8 s | 1.45 → 1.50 |
| `node tests/e2e-transition.js` | 46 passed, 0 failed | 24.3 s | 1.50 → 1.34 |

- The unit count stays at 187: this round adds checks inside existing tests, not new tests.
- Timing check (player request 9, in `e2e-hints-ui.js`): the 16-row add-3 table showed its result after
  1915 ms, under the 2 s limit, with rows 97–101 ms apart. That was the first run, at load 0.91.
- The 9 player requests still work: every suite in the table under "Full test set" above passes again.
