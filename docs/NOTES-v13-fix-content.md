# v1.3 fix-content — level content after the v1.2 review and playtest

Branch `v13-fix-content` (from v12-integ ade581e). Items are the CONTENT section of the v1.2 findings (C1–C5, c1–c10).
Story text (`text/story.zh-CN.json`) is the owner's: only the one phrase of c7 changed there.
Old → new texts are quoted as the player reads them.

## C1 说明 sentence about hints (`src/i18n/zh-CN.js` `manual.hints`)

- Old: 「提示从浅到深，最后一条只指方向，不直接给答案。只有第一关「接通」例外：那一关只要接一根导线，它的提示教的是怎么连线。」
- New: 「提示从浅到深，最后一条只指方向，不直接给答案。例外是第一关「接通」和几关认识新零件的支线（如「验货」「数到二」「数到三」）：那几关没什么可选，提示教的是怎么接。」
- gate-5s1 「翻转开关」 (XOR, one part, A and S are its only inputs) and gate-8s1 「宽严开关」 (MAJ, one part, three
  switches on three alike inputs) have nothing left to choose once the part is named, so they moved to the
  `EXCEPTIONS` of `tests/steps/gate-b.js`, with reasons. They are s1 "meet the part" levels, which the sentence covers.
- gate-3s1 was fixed instead (cheap): hint 2 no longer wires the first OR, so hint 3 leaves the arrangement open.
  - hint 2 old 「先用一个或门管东、西两个哨兵 A 和 B：它输出 1，就说明这两个哨兵里至少有一个看到了闪电。」
    → new 「一块或门输出 1，就说明它的两个输入里至少有一个是 1。它的输出也是一个信号，可以再接进别的零件。」
  - hint 3 old 「北边的哨兵 C 还没接上，零件栏里还有或门。第二个或门也有两个输入引脚：这两个引脚各该接什么？」
    → new 「两块或门就能拿三颗星。三个哨兵、两块或门，每块只有两个输入引脚：怎么接，才能哪个哨兵看到闪电，铃都会响？」
- Final exception list: **mos-1, mos-5s1, gate-5s1, gate-8s1, add-1s1, add-2s1** (mos-1 or an s1, the rule of
  `tests/hints-steps.test.js`). `tests/hints-steps.test.js` now reads the sentence from `src/i18n/zh-CN.js`, checks that
  every level title it names is an exception, and that every exception is mos-1 or an s1. CONTRACT §6 gained the
  v1.3 sentence and the list.

## C2 gate-7 hint 2

「…想更省更快：像上一关那样，用与非门当探测器和汇总。」 → 「…像「同或门」那一关那样，用与非门当探测器，也用它汇总。」 (the end reworded so the last row holds three characters, c9)

## C3 mos-5s2 hints 2–3

- hint 2 old 「…另一个输入要在暗号不全时为 1、暗号全对时为 0。开关 A、B 单独接上去都不行。」 → new ends 「…暗号全对时为 0。」
- hint 3 old 「那个信号得先算出来，再送进 Y 那块：零件栏里只有与非门，它能从 A、B 算出什么？」
  → new 「开关 A、B 单独接上去都不行：你要的这个信号，电路里现在还没有。它得从哪儿来？」

## C4 new side level mos-4s2 「谁来都灭」 and C5 new side level gate-5s3 「只认一行」

| id | title | goal | palette | par | practises |
|---|---|---|---|---|---|
| mos-4s2 | 谁来都灭 | 门口 A、楼梯口 B 只要有一处有人（为 1），灯 Y 就灭；两处都没人时，Y 亮着。 | NMOS, PMOS (distractor); locked pull-up R0 | parts 2, transistors 2, staticRows 3 | two NMOS side by side (parallel) to GND under a resistor load: "either switch pulls the node down", the bridge from mos-4 to mos-5's series/parallel networks |
| gate-5s3 | 只认一行 | 只有 A=1、B=0 那一行，灯 Y 灭；其余三行，灯 Y 都亮着。 | NAND, NOT | cost 2, delay 2 (2 parts) | a NAND as a "detector" that outputs 0 on exactly one row, moved to another row by inverting an input (the idea of the 3-star circuits of gate-5…8) |

mos-4s2 (`src/levels/mos-4s2.js`, text in `text/side-mos.json`):
- client 地下室安保; brief 「楼上那个闲不住的老头，总爱从楼梯口探头往下瞧。安保在楼梯口也装了传感器 B：门口 A、楼梯口 B，哪边有人，门灯 Y 都得灭。灯座里的电阻焊死了，拆不掉。」;
  fact 「1970 年代的 NMOS 芯片里到处是这样的上拉负载，输出一拉低就漏电：1978 年的 Intel 8086 要耗一两瓦。后来的 CMOS 版 80C86，静止时几乎不耗电。」; keep: none.
- Hints: 1 「电阻一直把灯 Y 往 1 拉。挑出 Y=0 的三行：A=1 的两行，还有 A=0、B=1 那一行。两个开关，谁是 1 都得能把灯拽灭。」
  2 「一只 N 管只听它栅极上的一个开关。照「N 管下拉」那一关接一只、栅极接 A，A=1 的两行就对了；A=0、B=1 那行灯还亮着：B 也得有自己的一只。」
  3 「2 个零件就能拿三颗星（电阻焊死了，灯灭的三行谁也省不掉那点漏电）。B 那只管子导通时，不管 A 那只通不通，都得把 Y 拽到 0：它的 D 和 S 各该接在哪个节点上？」
  The step left: where B's NMOS goes (D on Y, S on GND, beside A's, not in series under it). `tests/steps/mos.js` forbids
  "D 接 Y / S 接 GND", "并联/并排…", "和 A 那只一样" in any shown text.
- Wrong circuits (each fails): only A's NMOS; the two NMOS in series; B's NMOS with S on switch A (a short when both are 1). Sloppy: a third NMOS → ★.
- Exhaustive search (`switch-search.js mos-4s2 2`, 573 094 circuits): 8 pass, all 2 parts, ★★★, static 3, one shape
  (two NMOS each Y↔GND, gates A and B); nothing with fewer parts or less leak.
- Spoilers: the function is gate-4's (NOR), in switch mode with transistors; gate-4 is a gate-mode level whose step
  (building NOR from NAND/NOT in 3 chips) is untouched by knowing the truth table, and gate-4's palette has no
  transistors. `tests/side-mos.test.js` lists it as `SAME_FUNCTION_OK` with that check (mode differs). mos-5's step
  (which network is in series, which in parallel, with PMOS on top) stays open: mos-4s2 has no PMOS network, and mos-5's
  own hint 2 already prints "parallel = or".

gate-5s3 (`src/levels/gate-5s3.js`, text in `text/side-gate-b.json`):
- client 地下室安保; brief 「门口那盏暗号灯是用晶体管搭的，焊点老松。安保想换成芯片：门口有人（A=1）、暗号开关 B 没按（B=0）时，灯 Y 灭；其余时候都亮。」;
  fact 「芯片手册里常见“低电平有效”的引脚：平时是 1，要它干活时才拉到 0。这种引脚的名字上会画一道横线。这一关的灯也一样：灭了，才是在报信。」
- Hints: 1 「与非门只在两个输入都是 1 时输出 0，其余三行都输出 1。只在一行输出 0 的与非门，就是一个“探测器”：Y 正好要这样一个。」
  2 「A、B 直接接进与非门，它守的是 A=1、B=1 那一行，不是你要的那一行。要换一行，得先改一改送进去的信号。」
  3 「2 个零件就能拿三颗星。A=1、B=0 那一行，与非门的两个输入都得是 1：A 已经是 1 了，哪个开关不够格？零件栏里还剩什么能帮它？」
  The step left: B goes through the NOT (not A, not the output). Hints name the detector idea, never gate-6/7/8's
  circuits. `tests/steps/gate-b.js` forbids 非 B / B 取反 / 与非(A, 非 B) in any shown text and 取反/翻过来 in hints.
- Wrong circuits: A, B straight into the NAND; NOT on A; NOT after the NAND. Sloppy: three NOTs → ★.
- Exhaustive search (`gate-search.js gate-5s3`, cost ≤ 4): par cost 2 / delay 2; 8 three-star circuits (NOT B, or
  NAND(B,B), or NAND(A,B) as the second input with A: gate-5's own trick also wins), none better, none cheaper.
- Spoilers: no later main level computes Y = 非(A 且 非 B); `tests/side-gate-b.test.js` checks every later main level.

## c1 hints that lean on 「上一关」

- gate-4 hint 2 「先照上一关用 NOT、NOT、NAND…」 → 「先照「或门」那一关，用 NOT、NOT、NAND 搭出“或”，…」
- mos-4 hint 2 「照前两关的接法各放一只：…」 → 「照「N 管下拉」「P 管上拉」两关的接法各放一只：…两只管子的栅极 G 又该接谁？」 (「又」 keeps three characters on the last row)
- mos-2s2 hint 2 「像上一关那样，让 A 管着栅极…」 → 「像「N 管下拉」那一关，让 A 管着栅极…」;
  hint 3 「照上一关把 S 接 GND…S 那头该接一个什么样的节点？」 → 「照「N 管下拉」那一关把 S 接 GND…S 那头该接一个什么样的节点？」;
  wrong why 「照搬上一关，S 接了 GND…」 → 「照搬「N 管下拉」那一关，S 接了 GND…」
- mos-3s3 (was mos-3s2) hint 3 「照上一关把 S 接 VDD…」 → 「照「P 管上拉」那一关把 S 接 VDD…」; wrong why likewise.
- Rule recorded in CONTRACT §6 (Quotes): a hint may name an earlier level's title in 「」; 「上一关」 is not used where
  side levels stand between. An s1 follows its home, so its 「上一关」 is the home: the s1 texts that say 「上一关」
  (mos-5s1, add-1s1, add-2s1) are left as they are. `tests/levels.test.js` and the four side tests accept 「title」 of an
  earlier level.

## c2 weak last steps

Hints reworked so that hint 3 leaves a real step (no new exceptions):
- gate-4s2 hint 3 old 「最后用与门汇总：两个输入都是 1，它才输出 1。或非门那一路没动静时是 1，C 那一路没动静时却是 0。怎么办？」
  → new 「最后用一块与门汇总：两个输入都是 1，它才输出 1。三个探头都没动静的那一行，与门的两个输入该是几？它们各从哪儿来？」
- gate-8s2 hint 2 old 「…这又是一个“且”：表决通过，并且没人按 V，Y 才是 1。」 → new 「…这又要用到“且”：用一块与门，把表决结果和 V 那一路合起来。」;
  hint 3 old 「…V 进与门之前，得先变成什么样？」 → new 「…可 V=1 的时候恰恰要拦住：第三块零件该用哪一种，放在哪儿？」
- gate-4s1 hint 3 old 「把非门放在探头和或非门之间，算出来的不是 Z。红灯 Z 和绿灯 Y 每一行都正好相反：非门该接在哪里？」
  → new 「2 个零件就能拿三颗星。把非门放在探头和或非门之间，算出来的不是 Z。对照真值表，拿 Z 那一列和电路里已经有的信号比一比：非门该接在哪里？」
- gate-6s1 hint 1 old 「…再看 M，只有这个信号是 1 时，M 才送得出去。」 → new 「…再看这个信号怎么和 M 一起决定 Y 的值。」;
  hint 3 old 「2 个零件就能拿三颗星。XNOR 输出 0 时，不管 M 是什么，Y 都得是 0；输出 1 时，Y 照抄 M。零件栏里哪个门正好这样？」
  → new 「2 个零件就能拿三颗星。按 XNOR 的输出把真值表分成两半：输出 0 的那几行，Y 全是 0；输出 1 的那几行，Y 跟着谁走？哪个门正好这样？」
- gate-7s1 hint 2 old 「…Z 再用一个 MUX，它在 S=0 时要送出 B。」 → new 「…Z 也用一个 MUX。」;
  hint 3 old 「…不加零件也行：S=0 时，MUX 送出的是哪个输入上的信号？」 → new 「…2 个零件就能拿三颗星：S 照旧接选择端，Z 的 MUX 还能在别处动什么手脚？」

## c3 mos-4s1 stands on its own

- goal 「和充电指示灯一样：只有 A=1、B=0 时 Y=1。想拿三颗星：别用电阻。」 → 「只有电池放上充电座（A=1）、还没充满（B=0）时 Y=1。想拿三颗星：别用电阻。」
- client 电池账本 → LEG 电池铺老板; brief 「账本又亮了红字：LEG 电池铺那盏充电灯也在漏电。…不用电阻，重造一盏一样的灯。」
  → 「LEG 电池铺老板托小伏捎话：充电座那盏灯一亮，电阻就发烫，白白漏电。灯还照原样亮：电池放上充电座（A=1）、还没充满（B=0）时亮。这回别用电阻。」 (also c7: the basement ledger no longer "sees" a street shop)
- hint 1 「先照充电指示灯接：PMOS 的 S 接 A…」 → 「先搭一盏会漏电的：PMOS 的 S 接 A、栅极 G 接 B、D 接 Y，再用一只电阻把 Y 拉向 0。…」
- wrong why 「…没插充电器时灯也亮」 → 「…充电座上没电池时灯也亮」

## c4 duplicate title

gate-6s1 「放行」 → 「信使进门」 (gate-2s1 keeps 「放行」).

## c5 order under mos-3: swapped (done)

`git mv`: mos-3s2 is now 「往哪边拉」 (resistor pull-up / pull-down, palette R only), mos-3s3 is 「充电指示灯」 (PMOS with
S on a switch). Why: the resistor practice is the easy one (one choice per lamp: which rail) and belongs right after
mos-3 unlocks R; the charging lamp is the hardest mos-3 practice and now stands right before mos-4 and mos-4s1, which
rebuilds that very lamp without the resistor. ids, `side`, `num`, comments, `text/side-mos.json` order, steps and the
side tests were updated; v1.2 is unreleased, so no save carries the old ids. The charging lamp's wording follows c7
(goal 「只有电池放上充电座（A=1）、还没充满（B=0）时，灯 Y 才亮。」; brief 「…电池放上充电座（A=1）、还没充满（B=0）时亮，其余时候灭。灯上挂着一只电阻，平时把它拉成 0。」).

## c6 gate-5s2 reworked; tutorials no longer claim novelty

- gate-5s2 「校验灯」 (four-bit parity, chain → tree for the third star: gate-2s2's lesson again, and gate-2s2's fact
  prints the tree) → 「回打核对」: goal 「A、B 一对，C、D 一对：只要有一对不一样，Y=1；两对都一样时 Y=0。」, palette XOR, OR,
  reference OR(XOR(A,B), XOR(C,D)), par cost 11 / delay 5 (3 parts). It practises the XOR as a pair comparator, and
  the one row where XOR and OR part when two results are merged (both pairs differ: a third XOR gives 0, the OR 1).
  Exhaustive search: 16 three-star circuits, all that one shape; nothing better. No later main level's function
  (add-3's columns compared under every renaming). No tutorial (the 16-row tip moved to gate-2s2).
  - brief 「小伏用手电给对面屋顶打信号，一次四位…四位里 1 的个数是奇数时亮，而且要亮得快。」
    → 「小伏用手电给对面屋顶打两位信号，对面照着回打一遍。第一位打出去是 A、回来是 B，第二位打出去是 C、回来是 D。只要有一位对不上，提醒灯 Y 就亮，她好重打。」
  - fact (parity bit) → 「老式电脑终端有一种“回送”方式：你敲的每个字先送到远处的主机，再由主机发回来显示。屏幕上的字和你敲的不一样，就知道信号在路上出了错。」
  - hints 1 「异或门比的正是一对：两个输入不一样时输出 1，一样时输出 0。A、B 一对，C、D 一对，各配一块异或门。」
    2 「两块异或门各说一句“这一对对不上”。Y 要把两句话合成一路：两块异或门的输出，还得再经过一块门才能接到 Y。」
    3 「3 个零件就能拿三颗星。合成一路，顺手再拿一块异或门？先看两对都对不上的那几行：Y 该是几，那块门又会给出几？」
- gate-2s2 tutorial: 「这一关也看速度。延迟 = …与门算 2 级。延迟越小越好。」 → two bubbles:
  「四个开关，真值表有 16 行。点表里任意一行，四个开关就会拨成那一行。」 and 「这一关还要比速度。延迟 = 信号从开关走到灯，最多要穿过几级门：与门算 2 级。」
- gate-6 tutorial 「这一关比的是速度。延迟 = 信号从输入走到输出最多要经过几级门：与非门、非门各算 1 级，与门、或门 2 级，异或门 3 级。」
  → 「这一关的第三颗星看速度。延迟 = 信号从输入走到输出，最多要穿过几级门：与非门、非门各算 1 级，与门、或门各算 2 级，异或门算 3 级。」
- gate-1 tutorial 1 「欢迎来到门电路层级！零件不再是一只只晶体管，而是整块芯片。…」 → 「欢迎来到门电路层级！这一层只用整块芯片搭电路。…」

## c7 story consistency

- gate-4s2: 天窗 → 楼梯口 (brief 「楼梯口也装了一个探头。门口 A、通风口 B、楼梯口 C…控制盒还是那么小，只塞得下 3 块芯片。」, keep 楼梯口/探头,
  hint 2 「…还剩楼梯口的探头 C…」, both wrong whys).
- mos-3s1 brief 「…在自己床头也放一盏 Z，省得天天跑去看电池箱。」 → 「…在工作台上也放一盏 Z，省得老往电池箱跟前凑。」
- add-1s2 client 街口电池铺 → LEG 电池铺老板; brief 「电池铺老板用二进制记账…」 → 「街角 LEG 电池铺的老板用二进制记账…」.
  The same rename in `text/PROMPT-rewrite-story.md` and `art/README.md`.
- gate-2s1 brief 「仓库开始往外运电池。两条传送带 A、B 各配一盏出货灯 Y、Z；值班员打开放行开关 E，灯才跟着传送带亮，关上就都灭。」
  → 「仓库连夜把电池往内库搬。两条传送带 A、B 各配一盏灯 Y、Z；老管理员打开放行开关 E，灯才跟着传送带亮，关上开关，两盏灯就都灭了。」 (c9 lengthened the end)
- 插着充电器 → 电池放上充电座 (mos-3s3, mos-4s1).
- mos-4s1: see c3.
- **Story file, the one change:** mos-4 before-scene, Δ: 「前两盏灯里的电阻。一边高一边低，电全白漏了。」 → 「前面那几盏灯里的电阻。一边高一边低，电全白漏了。」
  Left for the owner: mos-4's brief (same file) still says 「前两盏灯都在偷偷漏电」.
- gate-8s1 brief 「据点门口有两个哨兵…」 → 「接地会搬进了新据点，门口照旧两个哨兵，各守一个按钮：A 和 B。…」

## c8 wording

- gate-4s1 goal 「…否则轮到红灯 Z 亮。」 → 「…否则就换红灯 Z 亮。」
- gate-8s1 hint 1 「“都是 1 才行”是与，“有一个就行”是或。…」 → 「“都是 1 才行”是“且”，“有一个就行”是“或”。…」
- gate-1s2 hints 2, 3 「非A」 → 「非 A」.

## c9 one or two characters alone on a last row

Measured with `/home/user/spice-stage/v13/out/fix/content/measure-last-rows.js` (scratch copy; Playwright, 390×844 touch and
1440×900, text pinned to Inter + WenQuanYi Zen Hei as in `tests/e2e-hints-gate.js`, last row ≥ 3 characters without
punctuation; the practice block's link button not counted as text): every tutorial bubble step, every 任务 brief, every
result-card fact, the practice block of every home level in its three states (none / some / all side levels passed),
and the end card (all stars and all sides; a star short and some sides). 434 rows measured; after the changes the only
short ones are two main-level briefs in the owner's story file (mos-3 「…把它推上 1。」 and gate-5 「…报警灯 Y 亮。」 at
1440×900), left for the owner.

Changed (old end → new):
- Tutorials: gate-1s1 step 4 「…它怎么接，交给你。接好了点「运行测试」。」 → 「…怎么接交给你。接好了，就点「运行测试」看看。」;
  gate-5s1 step 2 (see c10); mos-1 step 4 「…看灯 Y 跟着亮灭。」 → 「…看灯 Y 跟着它亮、跟着它灭。」;
  mos-1 step 6 「…「实际」是你的电路现在给出的输出。」 → 「…「实际」是你的电路现在的输出。」;
  mos-3 step 3 「…接好后点「运行测试」。」 → 「…接好了，点「运行测试」试试。」;
  gate-1 step 9 「…对照真值表检验小伏的提醒灯。」 → 「…对照真值表检验一下小伏的提醒灯。」;
  add-1 step 9 「开关 B 也一样，接到 AND 另一个输入引脚。」 → 「开关 B 也照样拉一根导线，接到 AND 另一个输入引脚。」;
  gate-6 step 1 (see c6).
- Briefs: gate-1s1 「…零件栏里有现成的非门。」 → 「…零件栏里已经有现成的非门。」; gate-1s2 「芯片要钱，能少用一块就少用一块。」 → 「芯片要钱，能省一块是一块。」;
  gate-2s1 (see c7); gate-4s1 「或门还没要回来。」 → 「或门到现在还没要回来。」; gate-4s2 「控制盒还是只塞得下 3 块芯片。」 → 「控制盒还是那么小，只塞得下 3 块芯片。」;
  gate-6s1 「对不上，Y 一直是 0，什么也传不进去。」 → 「对不上，Y 就一直是 0，什么消息也传不进去。」;
  gate-7s1 「…哪条线通哪间屋。」 → 「…哪条线通哪间屋子。」; add-2s2 「经费紧，零件能省就省。」 → 「经费紧，零件能省一个是一个。」;
  mos-5s1 「…和档案里的说明对一对。」 → 「…和档案里的说明逐条对一对。」; mos-3s3 and mos-4s1 (see c5, c3).
- Facts: gate-1s2 「这样的一对叫缓冲器。」 → 「这样一对反相器，就叫缓冲器。」; gate-5s1 「不用另存一份。」 → 「不用另外存一份。」;
  add-1s1 「1703 年，莱布尼茨发表了介绍二进制算术的论文：只用 0 和 1，就能写出所有的数。」 → 「1703 年，莱布尼茨发表论文介绍二进制算术：只用 0 和 1，就能写出所有的数。」;
  gate-5s2 and gate-5s3 were worded for it.
- Hints and goals that this round's rewording had left short (found by `tests/e2e-hints-gate.js`, reworded and
  checked again): mos-2s2 hint 3, mos-4 hint 2, gate-6s1 hint 1, gate-7 hint 2, gate-7s1 hint 3 (texts under c1, c2,
  C2 above), the goals of mos-4s2 and gate-5s3 (table above).
- UI strings (`src/i18n/zh-CN.js`):
  `ui.result.practiceOffer` 「想把这一关的零件用熟？有 {n} 个小练习，不影响主线，随时可以回来。」 → 「想把这一关的零件用熟？有 {n} 个小练习，不影响主线。」;
  `ui.result.practiceDone` 「这一关的支线练习都通过了，随时可以再玩。」 → 「这一关的支线练习全都通过了。想再玩，随时可以回来。」;
  `ui.end.allStars` 「每一颗星都到手了。」 → 「每一颗星都拿到手了。」;
  `ui.end.sideSome` 「支线 {passed} / {n}：练习关不影响通关，想练手随时可以回去。」 → 「…想练手的话随时可以回去。」

## c10 gate-5s1 tutorial step 2

`until: 'toggled'` passed the step on any toggle of S, before anything was wired. Now
「接好以后拨一拨 S，看灯 Y 怎么跟着 A 变。」 (until toggled) → 「接好后拨一拨 S，看灯 Y 怎么跟着 A 变，再点「运行测试」。」 (until ran; the step now points at 「运行测试」, as every
step that waits for a run does, `tests/e2e.js`).

## Other files

- `text/README.md`, `text/PROMPT-rewrite-story.md`: 30 关支线练习关; side-mos.json and side-gate-b.json hold 9 levels each.
- `docs/CONTRACT.md`: §13 table (mos-4s2, gate-5s3), §6 hint exceptions and the 「」-title rule, side count 30.
- `text/i18n/source.zh-CN.json` and `parts/` regenerated with `node tools/i18n.js export`.
