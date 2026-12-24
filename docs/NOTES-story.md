# Story pass: src/story.js

Owner: story writer. Only `src/story.js` changed (copy: `out/story/story.js`). Level files, UI and tests are untouched.
Scratch tools used for checking are in `/home/user/spice-stage/work/story/scratch/` (story-lint.js, story-wrap.js,
story-facts.js, story-shots.js, story-unlock-wrap.js).

## Outline: one line per level (in-world request → story beat)

- **Prologue (10 lines)**: In the static era everyone has an afro. Latot's wireless charging got rid of plugs, but wherever the power comes from, someone is watching. Δ was Rewop's general. He turned against him to protect people and held the plan off for years, then lost the lawsuit and his uniform. Rewop switches on 全知电网 live ("您的每一度电，我都替您看着"). In the off-grid basement, 小伏 chases a lightning bolt to Δ's door: "别碰那箱电池。"
- **晶体管 intro**: build a computer the grid can't see, starting from the smallest part. 小伏's wireless lamp "also reports when you go to sleep".
- **mos-1 (小伏)**: the basement lamp needs a wire, the "first supply line" (power that's off the grid has to walk). → The lamp lights. Everything we build just moves 1s and 0s. The netlist is the picture written for machines. "欢迎来到地下室，新兵。"
- **mos-2 (地下室安保)**: footsteps outside. Light leaking under the door is a target, so the door sensor has to switch the lamp off with an N 管. → The Outsmart salesman walks away. The resistor sets the "default" and the transistor gives the "command". Δ warns that the resistor leaks, which sets up mos-4.
- **mos-3 (小伏)**: Outsmart ("no battery icon") and LEG ("see your own charge") fight with billboards. Δ is on the battery side, and 小伏 builds a low-battery lamp that needs a P 管. → "LEG 会付你一节电池。没充电的那种。" N and P are "一对冤家".
- **mos-4 (电池账本)**: the ledger is in the red because both lamps are quietly leaking. Build a NOT gate that wastes nothing (★★★ = no leak). → CMOS. "漏电的部队打不了持久战。"
- **mos-5 (Latot 档案)**: the last "量子门 · L.N." chip sits in Latot's archive with half its manual burnt. Rebuild it in CMOS. Latot's inscription: "造好一块砖，就能盖起整座城。" → The copy matches the chip. A burnt manual scrap says "量子门" was a name to make investors pay. **Outro**: "Latot 的档案怎么会在你这儿？" "……说来话长。" NAND goes into chips (1960s).
- **门电路 intro**: Rewop: "市民透明度提升百分之百". "他看得见你，你看不见他。我们得快。" There is one part and one slogan: "两个都是 1，我就说 0。"
- **gate-1 (小伏)**: her afro charge sensor wilts, so she wants a reminder lamp built only from NAND. Running gag: Δ is bald by choice, triangle by birth. → "一种零件，前线什么都能造。" She goes up to the roof to recharge.
- **gate-2 (LEG 仓库)**: LEG's last batteries with the icon sit behind a two-key door whose lock is broken (AND), and the Outsmart "recycling crew" is around the corner ("狐狸回收鸡蛋"). → The recycling truck honks outside. "那个小小的电池图标让人焦虑。我说，它让人自由。"
- **gate-3 (追电俱乐部)**: a storm night with two rooftop sentries and one rally bell. OR comes from De Morgan, and the whole city looks up, so nobody looks down. → Lightning like a glowing tree. 小伏 gives every OR gate away to the club: "……全送了？"
- **gate-4 (地下室安保)**: blank spots appear on the grid map ("是说我们"), and drones are out. The green light needs both sensors quiet, and every OR gate is now inside a bell (NOR via De Morgan). → 小伏 goes out for breakfast: "给你带个三角饭团？" "……带两个。"
- **gate-5 (小伏)**: a lightning detector built from a sketch in Latot's archive (XOR, 4-NAND challenge). → Δ admits the lightning is beautiful. Note on the back of the sketch: "闪电不归任何人管。我本想让电也这样。" XOR will be the star of addition.
- **gate-6 (接地会)**: a knock code. 接地会, "the last people in the city who refuse the grid", need a door that opens only when the codes match (XNOR), and it has to be fast because of the drones. → Three members with ever bigger afros. "坐那边，别碰电池。"
- **gate-7 (接地会)**: 小伏 needs one more ride for her 100-ride bubble-seat abs. The seat switches to the pattern she bought, so it knows her, and the auto-medic reports everything. Decoy switch (MUX). → On ride 100 the grid thinks she is at the swimming pool. "腹肌归你，记录归游泳馆。"
- **gate-8 (接地会)**: drones circle the hideout, and three cells vote on whether to move (majority). Δ: "一个人说了算，才最危险——这个我比谁都清楚。" → Rewop: report neighbours who hoard batteries (prize: a year of free bubble seats). "他在找我们。" **Outro**: the full set of gates. "关好它们。电网在听。"
- **半加器 intro**: Latot note: "机器只会两件事：数数，和记住。先教它数数。" 小伏 counts the batteries three times and gets three answers. Binary needs only two fingers.
- **add-1 (小伏)**: 1 + 1 = "10", "一零" (her teacher would cry). → It is called a half adder because it can't take a carry.
- **add-2 (LEG 仓库)**: Rewop's battery-recycling week ("全网同步日之前，城里不该再剩一节电池"). The LEG manager wants to hand batteries out to the neighbours, so they need an inventory (full adder). → COUT is a three-way vote, and MAJ is faster but costs more (the REV-13 trade-off). The batteries go out tonight.
- **add-3 (接地会)**: the beacon frequency is base + offset. Last night half of them went to the wrong roof and got photographed. → Everyone is on one channel. **Outro**: 小伏 adds up the battery box, 11 + 11 = 110, only six. "难怪你天天喊‘别碰’！" Multiplication, memory and programs are still ahead.
- **Epilogue (12)**: an intercepted broadcast says every chip reports to Rewop at once on 全网同步日. Then Rewop to Δ: "至于地下那位老朋友……电池总有用完的一天。我等你。" Δ: "他在猜。" Hand wiring is too slow. CANCER turns up in Latot's archive ("它会长成别的东西"). Last line: `未完待续 · 下一层级：加/乘法器与运算器`.

## What changed and why

- **Every level is now a problem inside the world.** Each brief says why this circuit matters now: the basement's light, the batteries, the drones, the club, 接地会. The dialogue-before gives the stakes, and the dialogue-after lands the idea in one line and moves the plot one step. Everything players need to solve the puzzle stays in the level files' goal and hints. The story gives no wiring:
  - mos-4's brief and dialogue no longer describe the PMOS-up / NMOS-down structure.
  - gate-7's dialogue no longer repeats S=0/S=1 before the puzzle. The brief still states the spec.
- **Δ's past is stated and paid off.** He was Rewop's general and turned against him (prologue). "一个人说了算，才最危险——这个我比谁都清楚" (gate-8). Rewop calls him "老朋友" (epilogue).
- **Rewop gets colder each tier**: launch-day PR (prologue), then "transparency" (gate intro), then report your neighbours (gate-8), then no battery left before 全网同步日 (add-2), then a personal threat (epilogue). 全网同步日 is now set up in add-2 rather than only in the epilogue.
- **Latot speaks only through notes**: the chip inscription and burnt manual (mos-5), the back of the sketch (gate-5), an archive note (adder intro), and the CANCER note (epilogue). The question of why Δ has Latot's archive is planted in the mos outro and left open.
- **The resistance is named 接地会** (client of gate-6/7/8 and add-3; it was 抵抗小组). "接地" (grounded) is a pun for people who stay off the grid. They are introduced in the gate-6 brief and dialogue.
- **The setting is used inside the puzzles**:
  - afros and static (prologue, gate-1, gate-6)
  - bald by choice (gate-1)
  - bubble seats: the pattern changes to yours, fitness builds over 100 rides, the auto-medic reports (gate-7)
  - Outsmart vs LEG over the battery icon (mos-3, gate-2, add-2)
  - lightning chasing (prologue, gate-1, gate-3, gate-5, add-3)
- **Running gags with payoffs**:
  - "别碰那箱电池": prologue, then gate-6, then the adder outro, where it turns out there are only six.
  - The OR chips she gives away: gate-3, then gate-4's brief and dialogue.
  - 三角饭团: gate-4, then gate-7.
  - 小伏's 100th seat ride: gate-7.
- **Pacing**:
  - Tier intros are shorter: 晶体管 6 → 4 lines, 门电路 8 → 6.
  - 半加器 intro is 5 → 6, with the Latot note added.
  - mos outro 4 → 3. adder outro 2 → 3, with the six-batteries payoff.
  - Epilogue 13 → 12. The prologue stays at 10 but now includes Rewop's own launch line.
  - The most lines between two puzzles is 18 (start → mos-1 and mos-5 → gate-1, where base had 19 and 21).
- **Facts.** Each is one short fact tied to the puzzle.
  - gate-5: Boole 1854 → Hamming 1950. Parity with XOR fits the XOR level.
  - gate-6: Hamming → Vernam 1917. XOR with a key fits the door-code level.
  - gate-3: now gives both forms of De Morgan and still contains `非(A 或 B) = 非A 且 非B`, which gate-4's hint 1 quotes.
  - mos-1, mos-2, mos-5, gate-2, add-1, add-3: tightened.
  - mos-3, mos-4, gate-1, gate-4, gate-7, gate-8, add-2: unchanged.
- **Tiers and characters**: blurbs polished. ids, modes, names and eras are unchanged. CHARACTERS is unchanged.
- **Line breaks.** Every line was measured in the real dialogue box at 390×844, 1440×900 and 360×640, and every fact and brief in the result card and task panel at the same widths:
  - No line leaves a last row of 1–3 characters, and no row starts with punctuation.
  - The one exception is the required last line, which wraps at 360px.
  - All 184 lines fit on one row on desktop. On a 390px phone, 92 fit on one row and 92 on two.
- **Limits**:
  - Longest line: 40 characters. Average: 22.4.
  - Every level dialogue has 2–6 lines.
  - `scratch/story-lint.js` checks the banned words and every hard rule in the task.

## Bugs seen outside story.js

- **LOW, src/logic.js (OR part description)**: in the result card's "新零件入库" box on a 390px phone, the OR description strands one character on its last row: "只要有一个输入为 1，输出就是 ⏎ 1。" (gate-3).
  - Evidence: output of `node scratch/story-unlock-wrap.js`, and `scratch/shots/phone/result-gate-3.png`.
  - Possible fix: "只要有一个输入为 1，就输出 1。"
- Already known and not re-reported:
  - The crumb label 委托人：
  - 静态耗电行 in the mos star text
  - 延迟 ≤ N 级门
  - Non-character clients (接地会, LEG 仓库, …) use Latot's "?" portrait (NOTES-levels.md, NOTES-fixes.md)

## Checks (in /home/user/spice-stage/work/story)

- `node --test tests/`: tests 126, pass 126, fail 0
- `node build.js`: built dist/SPICE-MVP.html (400.4 KiB)
- `node tests/e2e.js`: PASSED: 203 checks passed, 0 failed (73.5 s)
- Screenshots reviewed (`scratch/shots/{phone,desktop}/sheet-*.png`, `info-*.png`, `result-*.png`): prologue, every tier intro and outro, all level dialogues, epilogue.

## Follow-up (second pass, in /home/user/spice-stage/work/story2)

Starting point: the first-pass story (`out/story/story.js`). The designers' final level files were copied over `src/levels/`: `out/design-mos/levels` (mos-1..5), `out/design-gate-a/levels` (gate-1..4), `out/design-gate-b/levels` (gate-5..8) and `out/design-adder/levels` (add-1..3). All 16 match the designers' copies. Only `src/story.js` changed. The voice and outline are the same as the first pass. Scratch tools are in `/home/user/spice-stage/work/story2/scratch/`. `story-lint.js` now also checks the words that level texts quote and bans screen-position words.

### Designer requests

- **design-mos, mos-1 netlist line (done).** The request quoted the base text. The first pass had the same two problems: 小伏 asked "旁边那几行字是什么？", and Δ named the 网表 that tutorial step 5 now introduces.
  - Now 小伏: "那几行网表，念起来像咒语。" Δ: "图是给人看的，网表是给机器看的。" (the designer's wording). Then "……欢迎来到地下室，新兵。" is its own line. As one line it broke "欢迎 ⏎ 来到" on a 390px phone.
  - The mos-1 fact also began "旁边的网表格式…". It is now "这种网表格式来自 SPICE…".
- **design-gate-a, gate-4's 3-part limit (done).** The story reason is the door's control box (控制盒).
  - Brief: "可或门全在俱乐部的铃里，控制盒又小，只塞得下 3 块芯片。"
  - Before: 小伏 "可或门……都被我送去装铃了。控制盒又小，只塞得下三块芯片。" Δ "那就再请德·摩根帮个忙。他不占地方。"
  - After: 小伏 "绿灯亮了！三块芯片，刚好塞满控制盒。"
- **design-gate-a, Δ names the insight (done, adapted).** Δ: "先各自取反，再“与”：这就是或非。" and then the designer's own "少一块芯片，就少一个破绽。"
  - I used this rather than "与非门后面跟个非门，就是与门" for three reasons:
    - It describes the circuit the player just built (NOT, NOT, AND). Every 3-part solution is "negate each input, then AND".
    - It echoes gate-3's "先取反、再与非，就得到了或".
    - It fits one row on a 390px phone.
  - Hint 2 already says that NAND followed by NOT is one AND.
  - The old line "两边都说“没有”，才算安全。这叫或非。" is gone. 小伏's breakfast line no longer starts with "绿灯亮了！".
- **design-gate-a, keep the quoted words (done).** These are unchanged:
  - 电荷不足（A=0） and 提醒灯 (gate-1 brief and before)
  - 两把钥匙 and 门 (gate-2)
  - 集合铃 (gate-3)

  The lint now fails if any of them leaves the brief and the before-dialogue. The same goes for the words that the gate-4/6/7/8 wrongs and hints quote (探头, 门口, 通风口, 绿灯, 暗号, 开门, 真实信号, 诱饵, 三个小组, 赞成). The header comment lists them.
- **design-adder, finish the battery count (done, adapted).** 小伏: "我拿两位加法器数电池：左格 11，右格 11，加起来 110！" Δ: "六节。这回只有一个答案。" This closes the tier intro's "我数了三遍，三个答案".
  - I kept six batteries rather than the suggested five (10 + 11 = 101), for two reasons:
    - 11 + 11 = 110 is the largest sum a 2-bit adder gives.
    - "Only six" is the punchline of the 别碰那箱电池 running gag, and it makes the epilogue's "电池总有用完的一天" bite.
  - The outro's last line is now "现在你知道了。兵力不足，士气尚可。", which bookends the prologue. The old line "加法会了；乘法、记忆、程序，都还在前面。" is gone because the epilogue says the same two taps later.
- **design-gate-b**: no requests. Its notes cite the base gate-7 line "S=0 送真信号 A…". The first pass moved that spec to the gate-7 brief, which the new gate-7 tutorial matches.

### Other changes

- **mos-4 before**: "有点将军的样子了。三颗星，只发给不漏电的设计。" I dropped "用电阻也能过关", because the goal and the new tutorial step 1 already say it ("电阻能用，但会漏电，最多两颗星").
- **gate-5 before**: new first line, narrator "（小伏拎回两个饭团、一盒或门。）" It pays off gate-4's "带两个" and "把或门要回来", and it explains why OR is back in gate-5's 零件栏.
- **add-2 after**: "1 + 1 + 1 = 11！S=1，COUT=1！" This uses the spaced notation of the goal ("例：1 + 1 + 1 = 11。").
- **Header comment**:
  - Removed the stale note that gate-4's hint 1 quotes gate-3's fact. The new hint does not, but the gate-4.js comment still builds on the formula, so gate-3's fact keeps it.
  - Added the threads: OR chips gate-3 → gate-4 → gate-5, 三角饭团, the battery count, and the 控制盒.
  - Added the story words that level files quote, and the rule against screen-position words (旁边, 右边…) in dialogue and facts.

### Checked and left unchanged

- gate-6 and gate-7 against the new tutorials (delay, the S switch): nothing is repeated or contradicted. The gate-6 brief's "开门信号要快" and Δ's "要快" stay.
- mos-5 after keeps 并肩/纵队, which mos-5 hint 2 uses.
- add-1 keeps S/C and add-2 keeps CIN/COUT, as their goals do.
- The add-3 brief keeps the compact "A1A0、B1B0 … S2S1S0". I tried the goal's spaced "A1 A0" form, but it stranded "合。" at 390px and split "B1 / B0" at 360px.
- Epilogue unchanged. On a 390px phone the two Rewop lines break inside words ("全网同 ⏎ 步日", "一 ⏎ 天"), which is normal in Chinese text, and nothing is flagged.
  - Rewordings that break on punctuation either needed a 19-character row with no slack, or added a line to the longest run (add-3 → end, 18 taps).

### Outline updates (these replace the matching lines in the outline above)

- **mos-1 (小伏)**: … → The lamp lights, and everything we build just moves 1s and 0s. "那几行网表，念起来像咒语。" "图是给人看的，网表是给机器看的。" "……欢迎来到地下室，新兵。"
- **mos-4 (电池账本)**: … Δ: "三颗星，只发给不漏电的设计。" → CMOS.
- **gate-4 (地下室安保)**: blank spots on the grid map ("是说我们"), and the drones are out. The green light needs both sensors quiet. Every OR gate is inside a club bell, and the door's 控制盒 holds only three chips ("那就再请德·摩根帮个忙。他不占地方。"). → "三块芯片，刚好塞满控制盒。" "先各自取反，再“与”：这就是或非。" "少一块芯片，就少一个破绽。" Breakfast: "……带两个。"
- **gate-5 (小伏)**: opens with 小伏 back with two rice balls and a box of OR gates. The rest is unchanged.
- **add-2 (LEG 仓库)**: → "1 + 1 + 1 = 11！S=1，COUT=1！"
- **Adder outro (4 lines)**: 小伏 counts the box with the 2-bit adder: 11 + 11 = 110. "六节。这回只有一个答案。" "才六节？！难怪你天天喊‘别碰’！" "现在你知道了。兵力不足，士气尚可。"

### Line breaks and limits

- 189 lines (first pass: 184). Longest: 40 characters. Average: 22.1. Every level dialogue has 2–6 lines. Prologue 10, epilogue 12.
- Most lines between two puzzles: 18 (start → mos-1, mos-5 → gate-1, add-3 → end). gate-4 → gate-5 is 11.
- Dialogue (`story-wrap.js`), flagged lines:
  - 390×844: 0. 98 lines fit on one row and 91 on two.
  - 1440×900: 0. All 189 lines fit on one row.
  - 360×640: only the required last line ("…运 ⏎ 算器").
- Briefs and facts (`story-facts.js`): flagged 0 at all three widths.
- Browser review: `story-shots.js` captured every line at 1440×900 and 390×844, with no orphans or bad breaks.
  - Viewed: the prologue, the mos intro and outro, the gate intro, the adder outro and the epilogue.
  - Level dialogue: mos-1, mos-5, gate-4, gate-5 and add-3.
  - Also `info-gate-4` (phone and desktop) and `result-mos-1` (phone).

### Bugs seen outside story.js

- Still present from the first pass: **LOW, src/logic.js (OR part description)**. In the result card's "新零件入库" box (gate-3), at 390px it reads "只要有一个输入为 1，输出就是 ⏎ 1。".
  - Evidence: `node scratch/story-unlock-wrap.js` in story2.
  - Possible fix: "只要有一个输入为 1，就输出 1。"
- Nothing new.

### Checks (in /home/user/spice-stage/work/story2)

- `node scratch/story-lint.js`: no problems
- `node build.js`: built dist/SPICE-MVP.html (412.6 KiB)
- `node --test tests/`: tests 126, suites 12, pass 126, fail 0
- `node tests/e2e.js`: PASSED: 223 checks passed, 0 failed (97.9 s)
