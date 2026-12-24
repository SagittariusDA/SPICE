# v1.1 hints-mos-adder: the last hint stops giving the answer (mos-1 … mos-5, add-1 … add-3)

The player asked: 「最终的hint也不要直接给出最优答案，而是给出提示，让玩家能比较容易地自己找出最终答案。」
Before this change, the 3rd (last) hint of every level started with 「答案：」 and spelled out the whole wiring.

Changed files: only the `hints` arrays in `src/levels/mos-1.js` … `mos-5.js` and `add-1.js` … `add-3.js`, plus this
note. No code, no tests, no contract. The gate tier (gate-1 … gate-8) belongs to the hints-gate agent and is untouched.

## Update: fix-hints (v1.1 review round)

The hint review found that three of the hint-3 texts below still printed the step that wins ★★★: add-3 (HR-3),
add-2 (HR-4) and mos-4 (HR-6). The lead then set one standard for the last hints of these three levels (and of
gate-2, gate-4, gate-5 and gate-7 in the other notes):

> The last hint leaves the player one real step that is not printed anywhere on the card, in the goal, or in a
> part's tooltip. A question answered by a name or formula already shown in hint 1 or 2, or by the gate's own
> tooltip definition, is a lookup, not a step. It is still a strong nudge: a stuck player who has read all three
> hints finishes with ★★★ within a minute or two, without trial and error over many parts.

What fix-hints changed:
- **Hint 3** of mos-4, add-2 and add-3.
- **Hint 2** of add-3, which named the part for each column.

Each changed level below lists the old 答案 text, the first v1.1 text and the current text, with the reason.
mos-1, mos-2, mos-3, mos-5 and add-1 keep their texts. They do not meet the standard yet (lead's decision; see
CONTRACT §6, "Hints (v1.1)").

2026-12-23 (r4-hints): no longer true. r4-hints rewrote hint 3 of mos-2, mos-3, mos-5 and add-1 (and add-1's
hint 2) to the standard. mos-1 is the one written exception (CONTRACT §6). The "new" texts below for those
levels are history; the current texts and reasons are in `docs/NOTES-v11-r4-hints.md`. r4-hints also changed
mos-1's hint 2 (quote marks) and add-3's goal (H-6).

Repair round (after the verifier's check of fix-hints): the verifier found add-3 only partly fixed (HR-3). The
first fix-hints hint 3 pointed at the lowest FA and its idle CIN, then asked how many numbers that column adds.
The card already answers that count, so only the HA tooltip was left to look up. Hint 3 now asks the player to
compare the two columns, naming neither the column nor CIN. See add-3 below.

Tests and records:
- Full record: `docs/NOTES-v11-fix-hints.md`.
- Regression test: `tests/hints-steps.test.js`. It fails on the first v1.1 texts and passes on the current ones.
  Since the repair round it also fails on the first fix-hints add-3 text.
- Checks run for this round:
  - every claim checked against the simulator;
  - each card checked by eye at 390×844 and 1440×900 (no scrolling, 324–372 px tall on the phone).

## The rule I wrote to

Each level still has exactly 3 hints. They climb **idea → method → final nudge**, and each one adds something the
others don't say:

- **Hint 1, the idea.** Why the circuit works this way.
- **Hint 2, the method.** How to build most of it. It ends with the question that is left.
- **Hint 3, the final nudge.** It answers part of hint 2's question and gives one key connection, or the part count
  that earns ★★★ and the earlier idea it reuses. It then ends with a narrower question. The player makes the last
  inference, which should take under a minute. It never contains 「答案：」, a full list of connections, or a formula
  or netlist of the whole circuit.

On levels where a simple pass earns fewer stars than the best answer, hint 3 gives the part count that earns ★★★.
mos-4 is the exception since fix-hints: its hints 1 and 2 give the count (一对管子, 各放一只).

| Level | Best answer | A simple pass that earns less |
| --- | --- | --- |
| mos-4 | 2 transistors | resistor + NMOS, ★★ |
| mos-5 | 4 transistors | up to 8 parts allowed |
| add-1 | 2 parts | — |
| add-2 | 3 parts | XOR + XOR + MAJ, or an XOR merge, ★ |
| add-3 | HA + FA | FA + FA, ★ |

Each hint is read on its own and re-read later from the new hint card, so each one names its own subject. None
says "上一条".

### Wording rules

- At most 90 characters (all characters, not only CJK). On a 390×844 phone, all three fit in the old card without
  scrolling.
- No screen-position words. I replaced mos-1's 右边/左边 pin, mos-4's 放上面/放下面 and add-1's 左边一位/右边一位.
- Glossary as used in the game: 零件, 零件栏, 引脚, 导线, 节点, 「运行测试」, 真值表.
- Pin and part names exactly as on the board: A, B, Y, S, C, CIN, COUT, A0, A1, B0, B1, S0, S1, S2; G, D, S on
  transistors; VDD, GND.
- Full-width punctuation.
- None of the banned words in `tests/levels.test.js`. For example, add-1 keeps “A、B 不一样”, never “不同时”.
  - 2026-12-23 (r4-hints): add-1's hints no longer say “A、B 不一样”: finding it is now the player's step. mos-5's
    hint 3 has 94 characters; the limit in `tests/levels.test.js` is 100.
- mos-5's hint 2 keeps the story words **纵队** and **并肩**, from 小伏's after-line in mos-5 (`keep` list in
  `text/story.zh-CN.json`).
- No other story wording is quoted, so no new `keep` words are needed.

## Per level

Hints are numbered 1–3. "=" means unchanged.

### mos-1 接通 (one wire, fully guided by the tutorial)

- 1 old: 开关和灯上各有一个小圆点，叫“引脚”。导线总是从一个引脚连到另一个引脚。
- 1 new: 电不会隔空跳过去。开关 A 和灯 Y 之间没有导线时，灯就悬空（Z），收不到任何信号：开关的 1 和 0 得沿着导线走到灯上。
- 2 old: 按住开关 A 右边的引脚，拖到灯 Y 左边的引脚上再松手。也可以先点一个引脚，再点另一个。
- 2 new: 开关和灯上各有一个小圆点，叫“引脚”。导线总是从一个引脚连到另一个引脚：按住一个引脚，拖到另一个引脚上再松手。
- 3 old: 答案：只要一根导线，把 A 的引脚连到 Y 的引脚，再点「运行测试」。
- 3 new: 拖不出导线？也可以先点一个引脚，再点另一个。连好后拨一下开关 A，灯 Y 跟着亮灭就说明接通了；最后点「运行测试」。

Why the player can still finish: the answer here is a single wire, so naming its two ends would give the whole
answer. Hint 1 already says the lamp needs a wire from the switch, and hint 2 says how to drag one. Hint 3 covers
what is left: the tap-tap gesture for players whose drag fails, a self-check (the lamp follows A), and 「运行测试」.

Hint 1 is now the idea (why the lamp is dark) and does not assume the switch state. Hint 2 lost 右边/左边.

2026-12-23 (r4-hints): hint 2 now writes 「引脚」 instead of “引脚” (quote rule). Hint 3 is unchanged: mos-1 is
the written exception to the last-hint standard, for the reason above.

### mos-2 N 管下拉

- 1 =: NMOS 像一道闸门：栅极 G=1 时，D 和 S 之间导通；G=0 时断开。电阻只能轻轻地把 Y 拉向 1。
- 2 old: A=1 时要把 Y 拽到 0：让 NMOS 的 D 接 Y、S 接 GND。那 G 该接谁？
- 2 new: 让 NMOS 守在 Y 和 GND 之间：D 接 Y，S 接 GND。它一导通，就把 Y 狠狠拽到 0，电阻拗不过它。那它该在什么时候导通？
- 3 old: 答案：放一只 NMOS，G 接 A，D 接 Y，S 接 GND。
- 3 new: 门口有人（A=1）时 NMOS 要导通，没人（A=0）时要断开。G=1 才导通，所以栅极 G 要在有人时是 1、没人时是 0：哪个信号正好这样？

Why the player can still finish: D and S are placed by hint 2. Hint 3 turns the last wire into a question whose only
answer is the door sensor A ("1 when someone is there"). Hint 2 now adds "strong beats weak" instead of ending on
the same gate question hint 3 asks.

2026-12-23 (r4-hints): hint 3 above was replaced. It answered its own question (「有人时是 1、没人时是 0」 is A);
see `docs/NOTES-v11-r4-hints.md`.

### mos-3 P 管上拉

- 1 =: PMOS 和 NMOS 正好相反：栅极 G=0 时导通，G=1 时断开。符号上栅极前的小圆圈，就是“反过来”的记号。
- 2 old: A=0 时要把 Y 接到 VDD：PMOS 的 S 接 VDD、D 接 Y。G 接谁，才能让它在 A=0 时导通？
- 2 new: 这回电阻把 Y 往 0 拉，要让 PMOS 守在 VDD 和 Y 之间：S 接 VDD，D 接 Y。它一导通，Y 就接上 VDD，灯亮。那它该在什么时候导通？
- 3 old: 答案：放一只 PMOS，S 接 VDD，G 接 A，D 接 Y。
- 3 new: 电量不足（A=0）时 PMOS 要导通，电量正常（A=1）时要断开。G=0 才导通，所以栅极 G 要在电量不足时是 0、正常时是 1：哪个信号正好这样？

Why the player can still finish: this is the same pattern as mos-2. The question's only answer is A itself, and the
player sees that the PMOS does the inverting. Ruling out GND matters: a gate on GND, which is "always 0", fails the
A=1 row.

2026-12-23 (r4-hints): hint 3 above was replaced for the same reason as mos-2's; see `docs/NOTES-v11-r4-hints.md`.

### mos-4 CMOS 反相器 (★★★ ≠ simple pass: resistor + NMOS gets ★★)

- 1 old: PMOS 在 G=0 时导通，适合把 Y 接到 VDD；NMOS 在 G=1 时导通，适合把 Y 接到 GND。
- 1 new: 用电阻会漏电，最多两颗星。想拿三颗星，换成一对管子：PMOS 在 G=0 时导通，负责把 Y 接到 VDD；NMOS 在 G=1 时导通，负责把 Y 接到 GND。
- 2 old: PMOS 放上面：S 接 VDD，D 接 Y。NMOS 放下面：D 接 Y，S 接 GND。两只管子的栅极该接谁？
- 2 new: 照前两关的接法各放一只：PMOS 的 S 接 VDD、D 接 Y；NMOS 的 D 接 Y、S 接 GND。两只管子的栅极 G 该接谁？
- 3 old: 答案：PMOS 的 S 接 VDD，NMOS 的 S 接 GND，两只的 D 都接 Y，两只的 G 都接 A。
- 3 v1.1 first pass: 两个栅极 G 接在同一个信号上：它是 0 时 PMOS 导通、Y=1；它是 1 时 NMOS 导通、Y=0。两只总有一只关着，不漏电。要让 Y 总和 A 相反，这个信号该是谁？
- 3 now (fix-hints): A=0 时 Y=1，A=1 时 Y=0。每一行只该有一只管子导通，都通就短路：A=0 时是哪一只？A=1 时呢？照它们的导通条件，两个栅极 G 各该接哪里？

Why the first pass was not enough (HR-6): it gave the key connection (both gates on one signal) and then asked for
a signal that makes Y the opposite of A. The goal is Y = 非 A, so the answer was A, a lookup.

Why the player can still finish:

- Hint 2 gives the drain/source wiring, the part count (one of each) and the reuse (mos-2 + mos-3).
- Hint 3 (now) has the player work row by row:
  - when A=0, Y must be 1, so the PMOS must conduct (the NMOS would pull Y to 0);
  - when A=1, the NMOS must conduct;
  - both on is a short, which hint 3 says.
- The step left is to read the conduction conditions from hint 1 or the tooltips:
  - the PMOS conducts at G=0, so its G must be 0 exactly when A=0;
  - the NMOS conducts at G=1, so its G must be 1 exactly when A=1;
  - so both gates go to A.
- Simulator: with hint 2's wiring, of the 16 ways to wire the two gates to A, VDD, GND or Y, only both gates on A
  passes (★★★). Both conducting gives 「短路！」, and both off leaves Y floating.
- Hint 1 now states the star rule (the resistor caps you at ★★). Hint 2 lost 上面/下面.
- Hint 3 avoids the formula "Y = 非 A", which wrapped badly on a phone.

### mos-5 CMOS 与非门 (boss; ★★★ = 4 transistors, up to 8 allowed)

- 1 =: 分两半来想：只有一行要把 Y 接到 GND，那是 NMOS 的活；其余三行要把 Y 接到 VDD，那是 PMOS 的活。
- 2 old (93 characters): 两只管子排成纵队、首尾相接，叫串联：两只都导通才接通，就像“且”。两只并肩站、两头分别接在一起，叫并联：任一只导通就接通，就像“或”。接 GND 的那一路用哪种？接 VDD 的那一路呢？
- 2 new (89, same content): 两只管子排成纵队、首尾相接，叫串联：两只都导通才接通，像“且”。两只并肩站、两头分别接在一起，叫并联：任一只导通就接通，像“或”。接 GND 的一路用哪种？接 VDD 的一路呢？
- 3 old: 答案：两只 PMOS 并联：S 都接 VDD，D 都接 Y。两只 NMOS 串联：第一只的 D 接 Y，它的 S 接第二只的 D，第二只的 S 接 GND。每一对管子的 G 都是一只接 A、一只接 B。
- 3 new: 接 GND 的一路排纵队，接 VDD 的一路并肩站，4 只管子就能拿三颗星。排纵队，就是让一只 NMOS 的 S 接另一只的 D。每一路的两个栅极 G，怎么分给 A 和 B？

Why the player can still finish:

- Hint 3 answers hint 2's question (纵队 to GND, 并肩 to VDD) and gives the one connection beginners don't know
  (the series link S→D). It also gives the ★★★ part count.
- The player still decides the gates. One A and one B per pair is the natural answer, and the wrong example "both
  PMOS gates on A" fails.
- The player also still wires the ends to VDD, Y and GND, which hints 1–2 and mos-2…4 already taught.

2026-12-23 (r4-hints): hint 3 above was replaced. It answered hint 2's question (纵队 to GND, 并肩 to VDD); see
`docs/NOTES-v11-r4-hints.md`.

### add-1 一加一等于十

- 1 old: 列出四种情况：0+0=00，0+1=01，1+0=01，1+1=10。左边一位是进位 C，右边一位是本位 S。
- 1 new: 列出四种情况：0+0=00，0+1=01，1+0=01，1+1=10。每个和都是两位数，比如 10：进位 C=1，本位 S=0。
- 2 =: 看 S 那一列：只有 A、B 不一样时才是 1，这是哪个门？C 那一列：两个都是 1 才为 1，又是哪个门？
- 3 old: 答案：XOR 的输入接 A、B，输出接 S；AND 的输入接 A、B，输出接 C。
- 3 new: S 那一列就是异或门 XOR；C 那一列也是一个你造过的门。两个门都要接 A 和 B：一个开关的引脚可以连出好几根导线。2 个零件就能拿三颗星。

Why the player can still finish:

- Hint 3 names one of the two gates (XOR) and the fan-out trick (one switch pin can feed two gates), which is the
  likely sticking point.
- The C gate is left open. "A gate you built" that is 1 only when both inputs are 1 (hint 2) is the AND from
  门电路 02.
- Hint 1 lost 左边/右边: the digit order now comes from the example.

2026-12-23 (r4-hints): hints 2 and 3 above were replaced. Hint 3 named XOR, and hint 2 described the AND by its
tooltip, so no step was left; see `docs/NOTES-v11-r4-hints.md`.

### add-2 全加器 (★★★ = 3 parts; XOR+XOR+MAJ or an XOR merge passes with ★)

- 1 =: 拆成两次加法：先算 A + B，再把 CIN 加上去。零件栏里的 HA 正好能把两个数相加。
- 2 old: 第一个 HA 的 S 和 CIN 送进第二个 HA，得到 S。两个 HA 各出一个进位 C，有一个是 1 就要进位：用哪个门合成 COUT？
- 2 new: 第一个 HA 算 A + B；它的本位 S 和 CIN 一起送进第二个 HA，第二个 HA 的 S 接灯 S。两个 HA 各出一个进位 C：COUT 该怎么接？
- 3 old: 答案：第一个 HA 接 A、B；第二个 HA 接第一个的 S 和 CIN，S 接 S；两个 C 接 OR 的两个输入，OR 接 COUT。
- 3 v1.1 first pass: 两个 HA 的进位 C 不能直接接到 COUT：两个输出不能接在同一个节点上。再加一个门把它们合起来，3 个零件就能拿三颗星。任一个 C 是 1，COUT 就是 1：用哪个门？
- 3 now (fix-hints): 两个 HA 的进位 C 不能直接接到 COUT：两个输出不能接在同一个节点上。再加一个门把它们合起来，3 个零件就能拿三颗星。1+1+0 和 0+1+1 各是哪个 HA 出的进位？

Why the first pass was not enough (HR-4): "任一个 C 是 1，COUT 就是 1" is the OR gate's tooltip definition
(只要有一个输入为 1，输出就是 1), so the question was a lookup.

Why the player can still finish:

- Hint 2 builds the S path and leaves COUT open.
- Hint 3 heads off the natural mistake the designer saw: both carries straight to COUT, which is a two-driver
  conflict. It says one more gate (3 parts) earns ★★★.
- Hint 3 (now) asks the player to trace two sums, in the goal's order A + B + CIN:
  - in 1+1+0 the first HA carries;
  - in 0+1+1 the second one does.
- The step left is to see that COUT must be 1 when either HA carries, and then to pick that gate: OR.
- The two carries are never 1 together, so XOR also passes, with ★ (cost 14 > 13). A player who picks XOR sees
  that one star and switches, which is at most two tries.
- Simulator: both carries on COUT fail with 「两个输出接在了一起」; the two sums carry from the first and the second
  HA as stated; HA, HA, OR gets ★★★, and OR is the only merging gate that does.
- Hint 2 no longer asks that question itself, so hints 2 and 3 don't repeat each other.

### add-3 两位加法器 (★★★ = HA + FA; FA + FA passes with ★)

- 1 =: 像列竖式那样从最低位算起：每一列写下本位，进位交给高一列。例：11 + 01，最低位 1+1=10，写 0 进 1。
- 2 old: 最低位只加 A0、B0 两个数：用 HA。高一位要加 A1、B1 和低位送来的进位，三个数：用 FA。S2 又从哪里来？
- 2 v1.1 first pass: 每一列用一个加法零件：最低位只加 A0、B0 两个数，用 HA；高一位要加 A1、B1 和低位送来的进位，三个数，用 FA。低位的进位怎么交给高一位？
- 2 now (fix-hints): 每一列用一个加法零件：高一位要加 A1、B1 和低位送来的进位，用 FA，进位接进它的 CIN。最低位也放一个 FA，就能过关。
- 3 old: 答案：HA 接 A0、B0，S 接 S0，C 接 FA 的 CIN；FA 的 A、B 接 A1、B1，S 接 S1，COUT 接 S2。
- 3 v1.1 first pass: 一个 HA 加一个 FA，2 个零件就能拿三颗星。关键的一根导线：HA 的进位 C 接 FA 的 CIN。三盏灯各接哪个输出？别忘了 S2 也是一个进位。
- 3 fix-hints: 两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。看看最低位那个 FA：它的 CIN 接了什么？那一列其实要加几个数？
- 3 now (repair round): 两个 FA 能过关，可只有一颗星；2 个零件就能拿三颗星。比一比两列：每一列真正要加的数一样多吗？

Why the first pass was not enough (HR-3):
- Hint 2 already named the part for each column (HA, then FA).
- Hint 3 named both parts and the one key wire (C→CIN).
- The lamps that were left come straight from the pin names and the goal (「S2 是最高位的进位」), so nothing
  was left to work out.

Why the fix-hints text was not enough either (verifier, HR-3 "partly"):
- It pointed at the exact part and its idle pin (「看看最低位那个 FA：它的 CIN 接了什么？」).
- Its closing question (how many numbers that column adds) is answered on the card: hint 1's 「最低位 1+1=10」, and
  hint 2, which gives the carry to the higher column only.
- So only the choice of the part that adds two numbers was left. That is the HA tooltip's own definition, which
  is a lookup.

Why the player can still finish:

- Hint 2 gives a working pass without naming the HA: an FA per column, the carry into the higher FA's CIN.
  The lowest FA's CIN stays open, which reads 0, and the circuit passes with ★.
- Hint 3 (now) says that this is only ★ and that 2 parts earn ★★★. Then it asks the player to compare what the
  two columns really add. It names neither the column nor CIN.
- The step left is the player's own:
  - **Notice the difference.** The higher column adds A1, B1 and the carry: three numbers. The lowest column has
    nothing below it, so it adds only A0 and B0. Its FA has an idle third input.
  - **Act on it.** A part that adds just two numbers is enough there: the HA (its tooltip, add-1, add-2's hint 1).
    The HA's C then feeds the FA's CIN, the wire hint 2 drew from the lower FA's COUT.
  - The lamps stay as they were: S0 from the lowest part, S1 and S2 from the FA.
- It is still a strong nudge:
  - there are only two columns, and the ★★★ count (2 parts) is given;
  - the only palette parts with a sum and a carry output are HA and FA.
- Simulator (repair round, `claims-repair.log`):
  - FA + FA (lowest CIN open) passes with ★ (cost 18);
  - an FA whose CIN reads 0 gives the HA's S and carry on all four rows;
  - S0 depends on A0 and B0 only, while S1 also needs the carry;
  - an HA in the higher column instead fails, because it has no input for the carry;
  - HA + FA gets ★★★.
- Search over every circuit of 2 parts or fewer:
  - the only ★★★ ones are HA(A0, B0) + FA(A1, B1, HA.C), 12 pin orders;
  - every other passing one is FA + FA with an input of the lower FA left open, and gets ★ (36).

## How to try it

```
cd /home/user/spice-stage/v11/hints-mos-adder
node build.js
# open dist/SPICE-MVP.html?unlockall=1 , pick a level, press 提示 three times
# (the old card reveals one hint per press; the new card from the hint-card agent works the same way through 「看第 k 条提示」)
```

## What I tested

- `node --test tests/` → 136 tests, 136 pass. This includes "exactly 3 hints", the banned-word list and the `keep`
  words.
- `node build.js` → built.
- `node tests/e2e.js` → PASSED: 326 checks passed, 0 failed. No e2e check reads my hint texts: the long-hint layout
  check injects its own `LONG_HINTS` fixture.
- `scratch/hintlint.js` (in this worktree; gitignored) runs over all 8 levels and is clean. It checks:
  - exactly 3 hints, no 答案, at most 90 characters;
  - no position words and no banned or glossary violations (网络, 调色板, 元件, …);
  - no half-width punctuation;
  - every Latin token is a pin, part or IO name of that level (mos-3 hint 1 may name NMOS on purpose);
  - mos-5 hint 2 keeps 纵队/并肩, and every hint ends with 。 or ？.
- `scratch/hinttruth.js` → 34 checks, 34 ok. It checks each factual claim against `SPICE.simulate` / `runLevel`:
  - Y is Z with no wire;
  - the locked resistor gives only a weak value and a conducting transistor wins;
  - resistor + NMOS gets ★★ and leaks;
  - exactly one of the CMOS pair conducts in each row;
  - the reference's series link, parallel pair and A/B gate split;
  - the add-1 columns are XOR and AND, and A fans out;
  - both carries on COUT give the "两个输出接在了一起" failure, and COUT = C1 or C2 on every row;
  - S2 = FA.COUT;
  - every part count given for ★★★ is right, and FA + FA gets only ★.
- Screenshots: `scratch/hintshots.js` goes title → level select → level, skips the tutorial, and presses 提示 until
  all three hints show. Shots, all in `shots/`:
  - phone 390×844 with touch, all 8 levels: `after-<id>-390x844.png`;
  - desktop 1440×900: `after-mos-5-1440x900.png`, `after-add-3-1440x900.png`;
  - before, for comparison: `before-mos-5-390x844.png`, `before-add-3-390x844.png`.

  I looked at every one. On the phone the card fits all three hints without scrolling: card heights are 300–372 px,
  with `scrollHeight` equal to `clientHeight`. After rewording, no pin name or formula is split at a line end.

## Known issues / for other agents

- **ui.js manual text is now wrong** (ui agent / hint-card agent). `src/ui.js` around line 1931 says
  「卡住了就按「提示」，一次给一条，最后一条几乎就是答案。」, but the last hint is no longer almost the answer.
  Suggested text: 「卡住了就按「提示」，一次给一条，越往后越具体；最后一条离答案只差一步。」 I did not edit ui.js
  because it is not mine.
  - Resolved later: the manual now says 「提示从浅到深，最后一条只指方向，不直接给答案。」, which matches the
    fix-hints standard.
  - 2026-12-23 (r4-hints): mos-1 keeps a how-to last hint as the written exception, so the manual should name
    it. Proposed wording in `docs/NOTES-v11-r4-hints.md`; `src/ui.js` is not r4-hints' file.
- **CONTRACT §6 comment.** `hints: ['…','…','…'], // 3 progressive hints, last one ~ gives the answer` no longer
  matches. Suggested: `// 3 progressive hints: idea → method → final nudge (never the full answer)`. I left the
  contract alone; this does not change any interface.
  - Resolved later: §6 now carries the suggested comment. fix-hints added the last-hint standard below the §6
    schema.
- **No automated guard.** Nothing stops a future edit from putting 「答案：」 back. A one-line check in
  `tests/levels.test.js` (levels agent) would do it: no hint starts with 答案, and the last hint is at most 90
  characters. `scratch/hintlint.js` has the fuller list.
  - Resolved later: `tests/levels.test.js` now checks every hint for 答案, screen-position words and a 100-character
    limit.
  - `tests/hints-steps.test.js` (fix-hints) checks that the step stays out of the hints, goal, tutorial and brief
    of mos-4, add-2, add-3 and the four changed gate levels.
    - 2026-12-23 (r4-hints): it now covers every level but mos-1, and checks mos-1's exception instead.
- `tests/e2e.js` `LONG_HINTS` still contains 「答案：…」. It is test data for the card layout, not shown to players,
  so I left it.
- The hints were checked against the simulator, not with real players. "Within a minute" is my judgement from the
  hint ladder, not a measurement.
