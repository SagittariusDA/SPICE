# v1.6 and v1.7 design: tier 6 「CANCER」 (can-1 … can-6) and tier 7 「SPICE」 (spi-1 … spi-5)

Status: design proposal on branch `v16-design` (v1.4 plus the v1.5 engine, 步骤表 and board; the v1.5 level files are
written elsewhere). Nothing in `src/` changes here. Main line only (no side levels). No story text this round: the story
slots exist and stay empty (§10). Every level below was built and run in the design-only solver of `tools/design-v16/`,
which is §4–§6 in code: `node tools/design-v16/check.js` (36 096 checks, all pass, 15 s) and
`node tools/design-v16/search.js` (every circuit with fewer parts than par, with every value: none passes). Every deck
was also run through a real SPICE (ngspice-42). English for the engineering parts, Chinese for anything a player reads.

**What changes for the player.** The world of 0 and 1 ends: a wire carries volts. The 真值表 becomes the **打印纸**, a
line printer's sheet that runs downward, one line for one voltage of the battery (tier 6) or for one moment (tier 7). A
green band on it is the goal, a pencil line is the circuit as it stands, and 「运行测试」 prints a `*` on every line:
**让曲线走进绿带**. A resistor, a capacitor and a transistor have a value: tap the part, slide, and the whole pencil
line answers at once. The netlist beside the board is a deck that a real SPICE runs as it is, and prints the same sheet.

## v2.1

The loads in can-4, can-5 and spi-2 are 调谐板, 放大板 and 备份板. Can-1 measures the voltage with the lamp disconnected. In spi-5 the three-inverter ring with one feedback resistor and a grounded capacitor misses the clock specification for all 221 available pairs. The test in `tests/hints-steps.test.js` runs those circuits.

A passing circuit earns one star. Part count and average power each earn another star independently. The historical notes below are design references. The released dialogue, briefs and archive entries come from the owner's `text/story.zh-CN.json`.

## 0. The two tiers in two tables

**Tier 6 「CANCER」: the curve** (what a circuit does at every voltage; v1.6)

| # | id | title | the test (rows) | 零件栏: values from–to (steps) | unlocks | reference | par: parts / average power |
|---|---|---|---|---|---|---|---|
| 1 | can-1 | 分压器 (guided) | BAT 0 → 9 V (19): OUT = BAT ÷ 3 ± 0.05–0.15 V | R 1k–100k (7) | – | 20k over 10k, 925 µW | 2 / 1 mW |
| 2 | can-2 | 带上负载 | load 0 → 1.2 mA (13): 2.6–3.4 V | R 100–10k (13) | **D** | 680 over 330, 82 mW | 2 / 125 mW |
| 3 | can-3 | 谁高听谁的 | GRID 0 → 9 V, BAT 6 V (19): the higher one − 0.5…0.9 V | R 330–10k (4), D | **DZ** | two D, 39.2 mW | 2 / 40 mW |
| 4 | can-4 | 稳压管 | BAT 6 → 9 V, 1 kΩ load (13): 4.95–5.25 V | R 10–1k (13), D, DZ | **NPN** | 150 Ω, DZ, 125 mW | 2 / 130 mW |
| 5 | can-5 | 小电流管大电流 | load 5 → 50 mA (19): 4.2–4.7 V | R 100–10k (13), D, DZ, NPN | – | 4.7k, DZ, NPN, 253 mW | 3 / 265 mW |
| 6 | can-6 | 翻转点 (boss) | IN 0 → 5 V (21): > 4 V up to 2.25 V, < 1 V from 2.75 V | NMOS 10u–100u (6), PMOS 10u–100u (6), R 1k–470k (6) | **INV** | PMOS 25 µm, NMOS 10 µm, 101 µW | 2 / 170 µW |

**Tier 7 「SPICE」: the waveform** (what it does at every moment; v1.7)

| # | id | title | the test (rows) | 零件栏: values from–to (steps) | unlocks | reference | par: parts / average power |
|---|---|---|---|---|---|---|---|
| 1 | spi-1 | 充电要时间 (guided) | 0 → 40 µs (21): through 2.5 V at 8.5–12 µs | R 1k–100k (13), C 100p–100n (19) | – | 47k, 330p, 191 µW | 2 / 200 µW |
| 2 | spi-2 | 滤掉嗡嗡声 | 0 → 40 µs, 100 kHz, 1 kΩ load (41): 7–8.5 V from 3 µs | R 100–10k (13), D, C 1n–1u (19) | – | D, 68n, 122 mW | 2 / 160 mW |
| 3 | spi-3 | 停不下来的圈 | 0 → 2 µs (41 + 3 measured): period 0.45–0.55 µs, 0.5 … 4.5 V | INV | – | five INV, 6.09 mW | 5 / 6.5 mW |
| 4 | spi-4 | 上电复位 | 0 → 400 µs (41): > 4.5 V to 60 µs, < 0.5 V from 250 µs | R 1k–100k (13), C 100p–100n (19), INV | **POR** | 100k, 2.2n, INV, 610 µW | 3 / 650 µW |
| 5 | spi-5 | 自己的时钟 (boss) | 0 → 50 µs (41 + 3 measured): period 11–13 µs, 0.5 … 4.5 V | INV, R 10k–1meg (13), C 22p–10n (17) | **CLKGEN** | 47k, 100p, two INV, 913 µW | 4 / 1.1 mW |

- The tier ids and level prefixes are `can` and `spi`. Names on screen are 「CANCER」 and 「SPICE」, years 「1969 — 1971 年」 and
  「1973 — 1975 年」.
- **Stars**. Passing every check earns the first star. Part count and average power each award one more star independently (§4.5).
- **The slope.** can-1 is guided; can-2 is the same board with a load; then one new part per level (diode, zener,
  transistor), and the boss brings tier 1's transistors back in volts. spi-1 is guided again (the capacitor); then one
  capacitor on a diode, inverters alone, an inverter on a timing circuit, and all of it in the boss. No reference has more than five
  parts, and every value can be worked out from the goal and the part cards (§2, §3: “the way to the value”).
- **What the tiers hand on**: `INV` (can-6: the gate of tiers 2–5 with its real switching point and its real delay),
  `POR` (spi-4) and `CLKGEN` (spi-5). The last two are saved in the parts library. They do not appear on a later board.
- Engine work: fourteen items (§7), ten for v1.6 and three for v1.7, one for both.

## 1. History (verified dates)

### 1.1 Tier 6: from Ohm to CANCER

| Year | What (checked) | Source | Where it shows up |
|---|---|---|---|
| 1827 | Georg Simon Ohm's book on the galvanic circuit: current = voltage ÷ resistance | mathshistory.st-andrews.ac.uk | can-1 历史档案 |
| 1874 | Ferdinand Braun: contacts on some crystals conduct one way only | computerhistory.org, The Silicon Engine | can-3 历史档案 |
| 1934 | Clarence Zener's paper on the breakdown of insulators in a strong field; Bell Labs named the diode after him later | Wikipedia (Clarence Zener, Zener diode) | can-4 历史档案 |
| 1952 | IEC 63: the preferred values E6, E12, E24 (the American makers had a list of their own in 1936) | Wikipedia (E series of preferred numbers) | can-2 历史档案, the value lists |
| 1954 | Ebers and Moll, “Large-signal behavior of junction transistors”, Proc. IRE 42 (12) | the paper's record | can-5 历史档案, the NPN's equations |
| 1968 | Shichman and Hodges, IEEE J. Solid-State Circuits, September 1968: the MOS model that SPICE calls LEVEL 1 | the paper's record, SPICE manual | the NMOS/PMOS equations |
| 1969–70 | Ronald Rohrer's class at Berkeley writes a circuit simulator | ETHW (IEEE Milestone: SPICE) | era, tier blurb |
| 1970–71 | CANCER, “Computer Analysis of Nonlinear Circuits, Excluding Radiation”: Nagel's Master's report 11 Dec 1970; ISSCC 18 Feb 1971; Nagel and Rohrer, IEEE JSSC SC-6 (4), August 1971, 166–182 | ETHW; Nagel, “The Life of SPICE” | era, tier blurb |
| after 1970 | Hodges came to the faculty from Bell Labs (1970); the Shichman–Hodges model “was put into SPICE in a weekend” so that he could teach MOS circuits; before that it “only had models for bipolar transistors” | engineering.berkeley.edu (2022); “The Life of SPICE” | can-6 历史档案 |

“Excluding radiation” was a statement: the program would never simulate radiation effects, which the defence money of
the day wanted (Nagel). The blurb keeps it as the joke it was.

### 1.2 Tier 7: SPICE

| Year | What (checked) | Source | Where it shows up |
|---|---|---|---|
| 1895–96 | Karol Pollak patents a bridge of four rectifiers (Britain, December 1895; Germany, January 1896), and in 1896 the electrolytic capacitor | Wikipedia (Diode bridge, Karol Pollak) | spi-2 历史档案 |
| 1959 | IBM 1403 line printer: 600 lines a minute | Wikipedia (IBM 1403) | spi-3 历史档案, the 打印纸 |
| 1973 | SPICE: Nagel and Pederson, memo ERL-M382, 12 April 1973, 16th Midwest Symposium on Circuit Theory; “an improvement of the CANCER program”; at most 101 points in a sweep, plots for a line printer; in the public domain from the start | the memo (Berkeley ERL); “The Life of SPICE” | spi-1 历史档案, era, blurb |
| 1970s | Intel 8224: clock generator with a power-up reset for the 8080A | the data sheet | spi-4 历史档案 (no exact year claimed) |
| 1975 | SPICE2: Nagel's thesis, ERL-M520, 9 May 1975 | the thesis | spi-5 历史档案, era |
| 1981 | SPICE 2G user's guide, 10 August 1981: the first line is the title and is printed as it stands, `.END` is the last card, `.PLOT` prints an `X` where curves meet | the guide | the look of the sheet and the deck |
| 2011 | IEEE Milestone for SPICE | ETHW | spi-5 历史档案 |

Not used because it was not verified to the year or the wording: Kirchhoff's rules (1845) as a level fact.

### 1.3 历史档案, era and blurb

The rule of v1.5 §1: 历史档案 is history, not story, so it is written now (field `fact`, ≤ 120 characters; all eleven).
As built (v1.6): the owner's script of tier 6 brings its own for can-1 (CANCER itself) and can-3 (Newton–Raphson), and those are
in the game; the two below are not.

| level | 历史档案 (characters) |
|---|---|
| can-1 | 1827 年，德国教师欧姆在书里写下：电流等于电压除以电阻。今天电阻的单位就叫欧姆，用希腊字母 Ω 表示。 (53) |
| can-2 | 1952 年，国际标准给电阻定了档位：10、15、22、33、47、68，一档比一档大五成左右。抽屉里找不到 3 kΩ，只有 2.2 和 3.3。 (73) |
| can-3 | 1874 年，德国的布劳恩发现，有些晶体只让电流往一个方向走。这种“单行道”比晶体管早了七十多年。 (49) |
| can-4 | 1934 年，物理学家齐纳研究绝缘体怎样被强电场击穿。后来贝尔实验室用他的名字，给这种反着用的二极管起名叫齐纳二极管。 (59) |
| can-5 | 1954 年，贝尔实验室的埃伯斯和莫尔用几条公式写出了三极管的脾气。直到今天，SPICE 里参数填得最少的三极管，用的还是它。 (63) |
| can-6 | SPICE 起初只认得双极型三极管。霍奇斯教授从贝尔实验室来到伯克利，要开课讲 MOS 管电路，MOS 模型一个周末就加了进去。 (64) |
| spi-1 | 1973 年 4 月，伯克利的内格尔和佩德森发表了 SPICE。它由 CANCER 改进而来，从第一天起就谁都可以免费拿去用。 (63) |
| spi-2 | 1895 年底，波拉克为“整流桥”申请了英国专利：四只“单行道”围成一圈，正负两半都用得上。1896 年他又发明了电解电容。今天的充电器里，两样都还在。 (76) |
| spi-3 | 早期的 SPICE 没有屏幕可看，曲线由行式打印机一行行打出来，每行一个星号。1959 年的 IBM 1403 一分钟就能打 600 行。 (69) |
| spi-4 | 1970 年代，8080 处理器常配一颗小芯片 8224：一半当时钟，一半管上电复位。没有它们，处理器醒来都不知道从哪儿开始。 (63) |
| spi-5 | 1975 年，内格尔在博士论文里写出 SPICE2，从此设计芯片离不开它。2011 年，IEEE 把 SPICE 列为电气工程的里程碑。 (68) |

- CANCER: era 「1969 — 1971 年」, blurb
  「1970 年前后，伯克利的师生写出 CANCER：非线性电路计算机分析，不含辐射。这回不再只有 0 和 1：真实的电压一格格升起来，曲线要走进带子里。」
- SPICE: era 「1973 — 1975 年」, blurb
  「1973 年，CANCER 换了新名字：SPICE。这回算的是时间：电容慢慢充电，波形一行行打出来，最后造出自己的时钟。」

## 2. Tier 6 「CANCER」

Every level is an **analog level** (§4.3): `mode: 'analog'`, 13 to 41 lines on the sheet. GND is always on the board;
VDD (5 V) only in can-6. The inputs are the supplies, drawn as batteries; what a level hangs on OUT (a load) is drawn
into OUT's symbol. Bands, sources, wrong circuits and hints are in `levels-v16.js`, each run by `check.js`; the hints
stand in §11. In the netlists below a backtick ends a line of the body.

### 2.1 can-1 分压器 (guided)
- **Goal** 「电池 BAT 从 0 升到 9 V 时，OUT 始终保持在它的三分之一，这样不接灯时，9 V 就能分出 3 V。」 Test: BAT 0 → 9 V in steps of
  0.5 V; the band is BAT ÷ 3, ± 50 mV at 0 V, ± 150 mV at 9 V.
- **零件栏** **R** 1k · 2k · 5k · 10k · 20k · 50k · 100k Ω (starts at 10k). A 1-2-5 list, so that a third is exactly a
  third in the first level.
- **Reference** `R1 BAT OUT 20k` `R2 OUT 0 10k` → 2 parts, 925 µW. **Par 2 / 1 mW.** Also: three equal resistors in
  series: 925 µW → ★; the right ratio with small resistors (2k : 1k): 9.25 mW → ★★; even larger resistors (100k : 50k):
  185 µW → ★★★.
- **New**: one current, two resistors, the voltage divides like the resistances. **The way to the value**: OUT keeps 3
  of 9 V, the other resistor the remaining 6 V: twice as much resistance. ★★★ asks for large resistors; whoever follows
  the bubbles ends at 20 k over 10 k and has it, so power is met without a lesson.

| wrong circuit | what the player reads |
|---|---|
| 只串了一个电阻：没有电流，就没有压降，OUT 和电池一样高 | BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 9 V |
| 两个电阻放反了：OUT 拿到三分之二 | BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 6 V |
| 两个电阻一样大：OUT 拿到一半 | BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 4.5 V |
| 比例差了一档（5 : 2）：线从带子的下沿漏出去 | BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 2.57 V |
| 电池没接上：OUT 被电阻拉到 0 V | BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 0 V |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 到了这一层级，电路里不再只有 0 和 1：每根导线上的都是真实电压，几伏都可能出现。 | `input:BAT` | `next` |
| 2 | 打印纸上的每一行代表一个电池电压。绿色那一段是合格带子，OUT 算出来必须落在里面。 | `truth` | `next` |
| 3 | 先从零件栏放一个电阻到画布上，让电流从电池流过来。 | `palette:R` | `placed:R` |
| 4 | 把电池 BAT 接到这个电阻圈出来的引脚上。 | `pin:R1.1` | `wire:IN:BAT.P-R1.1` |
| 5 | 再把电阻的另一头接到 OUT 上。现在电流没有去处，所以 OUT 和电池电压一样高。 | `pin:R1.2` | `wire:R1.2-OUT:OUT.P` |
| 6 | 再放第二个电阻到画布上，给电流留一条流回地线的路。 | `palette:R` | `placed:R` |
| 7 | 把它的一头接到第一个电阻和 OUT 相连的那个节点上。 | `pin:R2.1` | `wire:R1.2-R2.1` |
| 8 | 再把它的另一头接到地 GND 上。 | `pin:R2.2` | `wire:R2.2-GND.P` |
| 9 | 点一下圈出来的电阻，换一档阻值看看，观察打印纸上的铅笔线往哪边移动。 | `comp:R1` | `value:R1` |
| 10 | 拖动扫描条让电池从 0 升到 9 V，画板上的电压数值就会跟着一起变化。 | `scan` | `scanned` |
| 11 | 只要铅笔线整条都落进了绿色带子里，就可以点「运行测试」了。 | `run` | `ran` |

After bubble 8 the pencil line runs beside the band (10 k over 10 k: a half); one tap on ＋ at R1 puts it inside.

### 2.2 can-2 带上负载 → D
- **Goal** 「OUT 后面接着一排灯。灯一盏盏点亮、电流从 0 涨到 1.2 mA 时，OUT 要一直保持在 2.6–3.4 V 之间。」 BAT stays at 9 V; the test
  draws the current of a row of lamps from OUT, 0 → 1.2 mA in 0.1 mA.
- **零件栏** **R** 100 · 150 · 220 · 330 · 470 · 680 · 1k · 1.5k · 2.2k · 3.3k · 4.7k · 6.8k · 10k Ω (starts at 10k).
  From here on the lists are the real E6 steps.
- **Reference** `R1 BAT OUT 680` `R2 OUT 0 330` → 2 parts, 82 mW. **Par 2 / 125 mW.** Also: one step stiffer (470 :
  220): 119 mW → ★★★; stiff by brute force (220 : 100): 255 mW → ★★.
- The load is an ideal current source with a diode from GND beside it (`ILOAD`, `DLOAD`, both 关卡自带): an overdrawn
  OUT stops at −0.6 V instead of minus some kilovolts.
- **New**: the load. The same board as can-1, whose values collapse here: the lamps' current also runs through the
  upper resistor. Small resistors hold OUT, and burn power for nothing: the first trade-off, and the reason why the
  third star is power. **The way to the value**: slide both down until the line lies in the band, then back up as far as
  it goes; or compute: 1.2 mA × (680 ∥ 330 = 222 Ω) = 0.27 V below the unloaded 2.94 V.

| wrong circuit | what the player reads |
|---|---|
| 照「分压器」那样用大电阻：灯一亮，OUT 就垮了 | 负载电流 = 1.2 mA 时 OUT 应在 2.6–3.4 V，实际 −0.6 V |
| 电阻还是偏大：灯全亮时掉出带子 | 负载电流 = 1.2 mA 时 OUT 应在 2.6–3.4 V，实际 2.49 V |
| 只串一个电阻：灯不亮时 OUT 是 9 V | 负载电流 = 0 mA 时 OUT 应在 2.6–3.4 V，实际 9 V |
| 两个电阻放反了：OUT 太高 | 负载电流 = 0 mA 时 OUT 应在 2.6–3.4 V，实际 6.06 V |

### 2.3 can-3 谁高听谁的 → DZ
- **Goal** 「电网 GRID 从 0 升回 9 V，电池 BAT 保持在 6 V。谁电压高就由谁供电，OUT 只比它低约 0.7 V。」 GRID 0 → 9 V in
  0.5 V, a radio of 1 kΩ on OUT; the band is 0.5 to 0.9 V below the higher one.
- **零件栏** **R** 330 · 1k · 3.3k · 10k Ω (starts at 1k); D. The resistor is a decoy.
- **Reference** `D1 GRID OUT D` `D2 BAT OUT D` → 2 parts, 39.2 mW. **Par 2 / 40 mW.**
- **New**: the diode, a one-way street; two supplies that must not meet. It is the world of the game: the battery takes
  over when the grid is gone, by itself. No value to choose: a rest after can-2.

| wrong circuit | what the player reads |
|---|---|
| 两个电源直接接在一起：短路 | GRID 和 BAT 直接连在了一起，两个电源互相顶着，发生短路了 |
| 用两个电阻合在一起：OUT 是两边的平均，谁高也不算数 | GRID = 0 V 时 OUT 应在 5.1–5.5 V，实际 2.58 V |
| 电池直接接 OUT：电网再高，OUT 也被按在 6 V | D1 里的电流超过了 10 A，相当于短路，因为这条路上没有电阻限制电流 |
| 只有电网那一只二极管：电网一停，没人接班 | GRID = 0 V 时 OUT 应在 5.1–5.5 V，实际 0 V |
| 电池那只二极管放反了 | D1 里的电流超过了 10 A，相当于短路，因为这条路上没有电阻限制电流 |

### 2.4 can-4 稳压管 → NPN
- **Goal** 「电池 BAT 新时 9 V、旧时 6 V。调谐板接在 OUT 上，不管电池新旧，OUT 都要留在 4.95–5.25 V 之间。」 BAT 6 → 9
  V in 0.25 V, a radio of 1 kΩ on OUT.
- **零件栏** **R** 10 · 15 · 22 · 33 · 47 · 68 · 100 · 150 · 220 · 330 · 470 · 680 · 1k Ω (starts at 470); D; DZ.
- **Reference** `D1 0 OUT DZ` `R1 BAT OUT 150` → 2 parts, 125 mW. **Par 2 / 130 mW.** Also: a smaller resistor (100):
  holds, burns more: 186 mW → ★★.
- **New**: a part that holds a voltage, and a worst case to design for. **The way to the value**: at 6 V only 0.9 V is
  left for the resistor, and the radio still takes 5.1 mA: at most 176 Ω, so 150 Ω. At 9 V the zener carries the rest
  (21 mA).

| wrong circuit | what the player reads |
|---|---|
| 稳压管直接跨在电池上：没有电阻挡着，等于短路 | D1 里的电流超过了 10 A，相当于短路，因为这条路上没有电阻限制电流 |
| 稳压管放反了：它像普通二极管一样把 OUT 压在 0.7 V | BAT = 6 V 时 OUT 应在 4.95–5.25 V，实际 0.75 V |
| 电阻太大：电池新的时候还行，掉到 7 V 就喂不饱调谐板 | BAT = 6 V 时 OUT 应在 4.95–5.25 V，实际 4.08 V |
| 用两个电阻分压：电池掉多少，OUT 就跟着掉多少 | BAT = 6 V 时 OUT 应在 4.95–5.25 V，实际 3.4 V |
| 稳压管串在路上：OUT 总比电池低 5.1 V | BAT = 6 V 时 OUT 应在 4.95–5.25 V，实际 0.94 V |

### 2.5 can-5 小电流管大电流
- **Goal** 「收音机调大音量后，放大板的电流从 5 mA 涨到 50 mA。电池是 9 V，OUT 要一直保持在 4.2–4.7 V 之间。」 BAT stays at 9 V; the
  test draws 5 → 50 mA in 2.5 mA.
- **零件栏** **R** 100 · 150 · 220 · 330 · 470 · 680 · 1k · 1.5k · 2.2k · 3.3k · 4.7k · 6.8k · 10k Ω (starts at 1k); D;
  DZ; NPN.
- **Reference** `D1 0 N1 DZ` `Q1 BAT N1 OUT NPN` `R1 BAT N1 4.7k` → 3 parts, 253 mW. **Par 3 / 265 mW.** Also: a divider
  instead of the zener holds the base (680 : 1k): 295 mW → ★★; a small resistor at the zener (470): holds, burns more:
  319 mW → ★★.
- **New**: the transistor: a small current steers a large one. The zener of can-4 holds the base, the emitter follows
  0.7 V below (4.28 … 4.36 V). **The way to the value**: 50 mA ÷ 100 = 0.5 mA for the base, 3.9 V over the resistor:
  below 7.8 kΩ. Every step from 100 Ω to 6.8 kΩ passes and those from 2.2 kΩ up earn ★★★: the wiring is the puzzle, the
  value only the star.

| wrong circuit | what the player reads |
|---|---|
| 照「稳压管」那一关，不用三极管：本关最小的 100 Ω 也只喂得起 39 mA，而且 OUT 偏高 | 负载电流 = 5 mA 时 OUT 应在 4.2–4.7 V，实际 5.15 V |
| 基极直接接电池：OUT 只比 9 V 低 0.7 V | 负载电流 = 5 mA 时 OUT 应在 4.2–4.7 V，实际 8.3 V |
| C 和 E 接反了：放大的本事几乎没了 | 负载电流 = 42.5 mA 时 OUT 应在 4.2–4.7 V，实际 −0.75 V |
| 电阻太大：连基极那一小份也喂不饱 | 负载电流 = 50 mA 时 OUT 应在 4.2–4.7 V，实际 3.29 V |
| OUT 接在稳压管上，三极管空着 E | 负载电流 = 42.5 mA 时 OUT 应在 4.2–4.7 V，实际 −0.73 V |

### 2.6 can-6 翻转点 (boss) → INV
- **Goal** 「做出一只翻转点居中的反相器。IN 不超过 2.25 V 时，OUT 至少为 4 V。IN 从 2.75 V 起，OUT 不超过 1 V。」 IN 0 → 5 V in
  0.25 V; VDD on the board; the line at 2.5 V is not checked.
- **零件栏** **NMOS** 10u · 16u · 25u · 40u · 63u · 100u m (starts at 25u); **PMOS** 10u · 16u · 25u · 40u · 63u · 100u
  m (starts at 25u); **R** 1k · 4.7k · 10k · 47k · 100k · 470k Ω (starts at 10k).
- **Reference** `M1 OUT IN vdd vdd PMOS W=25u L=10u` `M2 OUT IN 0 0 NMOS W=10u L=10u` → 2 parts, 101 µW.
  **Par 2 / 170 µW.** Also: the same ratio, four times as wide (100 : 40): 405 µW → ★★; the same ratio, one step wider
  (40 : 16): 162 µW → ★★★.
- **New**: why a gate has a threshold at all. The player's first inverter (mos-4) comes back with real transistors: as
  IN rises one pulls harder and the other lets go, and where they are equal OUT flips. With equal widths that is 2.1 V,
  because a PMOS has two fifths of the strength. **The way to the value**: the PMOS card says
  「力气只有 NMOS 的五分之二」, so it must be 2.5 times as wide; four pairs of the list are, the two narrow ones earn
  ★★★ (both conduct at the flip).
- **INV** is what the player built, as a sub-circuit with the same ratio (100 : 40 µm) and its own capacitance (4 pF at
  the input, 16 pF at the output): the first gate of the game with a voltage and, in tier 7, a delay of about 50 ns.

| wrong circuit | what the player reads |
|---|---|
| 两只管子一样宽：NMOS 力气大，2.1 V 就翻了 | IN = 2.25 V 时 OUT 应高于 4 V，实际 0.77 V |
| NMOS 更宽：翻得更早 | IN = 2.25 V 时 OUT 应高于 4 V，实际 0.26 V |
| PMOS 加宽过了头：要到 2.9 V 才翻 | IN = 2.75 V 时 OUT 应低于 1 V，实际 4.57 V |
| 照「N 管下拉」用电阻代替 PMOS：线是斜坡，不是台阶 | IN = 2.25 V 时 OUT 应高于 4 V，实际 2.06 V |

## 3. Tier 7 「SPICE」

The sheet now runs down in time, from the moment the power comes on: every capacitor is empty at 0 (`UIC`). VDD is on
the board from spi-3 on, where OUT also carries the 2 pF of a probe (`CPROBE`, 关卡自带).

### 3.1 spi-1 充电要时间 (guided)
- **Goal** 「在 0 时刻让 IN 从 0 跳到 5 V，OUT 要慢慢爬升上去，大约 10 µs 时达到一半（2.5 V）。」 21 lines, 0 → 40 µs; the band
  is the corridor between a charge that is half done after 8.5 µs and one after 12 µs.
- **零件栏** **R** 1k · 1.5k · 2.2k · 3.3k · 4.7k · 6.8k · 10k · 15k · 22k · 33k · 47k · 68k · 100k Ω (starts at 10k);
  **C** 100p · 150p · 220p · 330p · 470p · 680p · 1n · 1.5n · 2.2n · 3.3n · 4.7n · 6.8n · 10n · 15n · 22n · 33n · 47n ·
  68n · 100n F (starts at 10n). C is new with this level (marked 「新」 by the field `fresh`, §4.3).
- **Reference** `C1 OUT 0 330p` `R1 IN OUT 47k` → 2 parts, 191 µW. **Par 2 / 200 µW.** Also: the same R × C with a big
  capacitor (10k, 1.5n): 872 µW → ★★; the smallest capacitor that fits (100k, 150p): 87.3 µW → ★★★.
- **New**: the capacitor; a voltage takes time. It is the reason why every gate of tiers 2–5 had a delay.
  **The way to the value**: 0.7 × R × C = 10 µs, so R × C ≈ 15 µs. Thirteen pairs of the lists pass; the three with the
  smallest capacitors earn ★★★ (every charge costs C × V²).

| wrong circuit | what the player reads |
|---|---|
| 没有电容：OUT 立刻跟着跳到 5 V | 通电后 2 µs 时 OUT 应在 0.55–0.75 V，实际 5 V |
| 电容大了十倍：40 µs 过去还没爬到一半 | 通电后 40 µs 时 OUT 应在 4.5–4.81 V，实际 1.17 V |
| R 和 C 换了位置：OUT 先跳到 5 V，再往下掉 | 通电后 2 µs 时 OUT 应在 0.55–0.75 V，实际 4.38 V |
| R × C 小了一档（10 µs）：爬得太快 | 通电后 2 µs 时 OUT 应在 0.55–0.75 V，实际 0.9 V |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 从这一层级开始，打印纸上往后推进的是时间：从通电那一刻起，一行比一行晚。 | `truth` | `next` |
| 2 | 先从零件栏放一个电阻到画布上，用来限制电流，让它慢慢流。 | `palette:R` | `placed:R` |
| 3 | 把输入 IN 接到这个电阻圈出来的引脚上。 | `pin:R1.1` | `wire:IN:IN.P-R1.1` |
| 4 | 把电阻的另一头接到输出 OUT 上。因为没有电容，现在 OUT 会立刻跟着 IN 跳变。 | `pin:R1.2` | `wire:R1.2-OUT:OUT.P` |
| 5 | 这一关的新零件是电容：把电流慢慢灌进去以后，它两端的电压才会逐渐升起来。 | `palette:C` | `placed:C` |
| 6 | 把电容的一头接到电阻和 OUT 相连的那个节点上。 | `pin:C1.1` | `wire:R1.2-C1.1` |
| 7 | 再把电容的另一头接到地 GND 上。 | `pin:C1.2` | `wire:C1.2-GND.P` |
| 8 | 点一下电容，换几档不同的容量试试，看看打印纸上的铅笔线是变陡还是变平。 | `comp:C1` | `value:C1` |
| 9 | 按一下播放键，时间就会慢慢往前走，你可以看清电流是怎么灌进电容的。 | `scan` | `scanned` |
| 10 | 等到铅笔线整条都落进绿色带子里了，就点「运行测试」。 | `run` | `ran` |

After bubble 7 (10 kΩ, 10 nF) the line is far too flat; C alone reaches the band in five taps on −.

### 3.2 spi-2 滤掉嗡嗡声
- **Goal** 「线圈 AC 每 10 µs 在正负 9 V 之间来回一次。从第 3 µs 起，OUT 要稳稳留在 7–8.5 V 之间。」 41 lines, 0 → 40 µs; a
  radio of 1 kΩ on OUT.
- **零件栏** **R** 100 · 150 · 220 · 330 · 470 · 680 · 1k · 1.5k · 2.2k · 3.3k · 4.7k · 6.8k · 10k Ω (starts at 1k); D;
  **C** 1n · 1.5n · 2.2n · 3.3n · 4.7n · 6.8n · 10n · 15n · 22n · 33n · 47n · 68n · 100n · 150n · 220n · 330n · 470n ·
  680n · 1u F (starts at 10n).
- **Reference** `C1 OUT 0 68n` `D1 AC OUT D` → 2 parts, 122 mW. **Par 2 / 160 mW.** Also: a much bigger capacitor (1
  µF): flat, but costly to fill: 1.08 W → ★★; 100 nF: 156 mW → ★★★.
- **New**: AC, and a capacitor that carries a load over a gap: the power that comes through the air, made usable.
  **The way to the value**: 8 mA × 10 µs ÷ 1.2 V = 67 nF. A much larger one also passes, but its first charge costs
  power.

| wrong circuit | what the player reads |
|---|---|
| 只有二极管：波谷里没人供电，OUT 掉到 0 | 通电后 5 µs 时 OUT 应在 7–8.5 V，实际 0 V |
| 二极管放反了：OUT 是负的 | 通电后 8 µs 时 OUT 应在 7–8.5 V，实际 −8.24 V |
| 电容太小：两个波峰之间就放空了 | 通电后 10 µs 时 OUT 应在 7–8.5 V，实际 3.99 V |
| 电容接在二极管前面：线圈自己晃，电容帮不上忙 | 通电后 5 µs 时 OUT 应在 7–8.5 V，实际 0 V |
| 用电阻代替二极管：正的负的都过来，平均是 0 | 通电后 40 µs 时 OUT 应在 7–8.5 V，实际 −1.97 V |

### 3.3 spi-3 停不下来的圈
- **Goal** 「不接外部输入，让 OUT 自己一直翻转。周期为 0.45–0.55 µs，高电平至少为 4.5 V，低电平不超过 0.5 V。」 41 lines, 0
  → 2 µs, without a band; below them three measured lines: 周期, 高电平, 低电平.
- **零件栏** INV. **Reference** `X1 OUT N1 INV` `X2 N1 N2 INV` `X3 N2 N3 INV` `X4 N3 N4 INV` `X5 N4 OUT INV` → 5 parts,
  6.09 mW, period 494.1 ns. **Par 5 / 6.5 mW.**
- **New**: a loop that never comes to rest, and the measured lines. seq-1's two gates in a ring were a memory; an odd
  number is an oscillator. **The way to the value**: 0.5 µs ÷ (2 × 50 ns) = 5. A breather before the boss: one kind of
  part.

| wrong circuit | what the player reads |
|---|---|
| 一只反相器接回自己：停在 2.5 V 不动 | 输出 OUT 一直停在 2.5 V 不动，没有持续翻转下去 |
| 两只围成圈：记住一位，停住了 | 输出 OUT 一直停在 0 V 不动，没有持续翻转下去 |
| 四只围成圈：偶数只总能安定下来 | 输出 OUT 一直停在 0 V 不动，没有持续翻转下去 |
| 三只围成圈：翻是翻了，太快 | OUT 的周期应在 0.45–0.55 µs，实际 0.29 µs |
| 七只围成圈：太慢 | OUT 的周期应在 0.45–0.55 µs，实际 0.69 µs |

### 3.4 spi-4 上电复位 → POR
- **Goal** 「通电后的前 60 µs，RST 不能低于 4.5 V。从 250 µs 起，RST 不能超过 0.5 V。」 41 lines, 0 → 400 µs;
  nothing is checked between 60 and 250 µs.
- **零件栏** **R** 1k · 1.5k · 2.2k · 3.3k · 4.7k · 6.8k · 10k · 15k · 22k · 33k · 47k · 68k · 100k Ω (starts at 10k);
  **C** 100p · 150p · 220p · 330p · 470p · 680p · 1n · 1.5n · 2.2n · 3.3n · 4.7n · 6.8n · 10n · 15n · 22n · 33n · 47n ·
  68n · 100n F (starts at 10n); INV.
- **Reference** `C1 N1 0 2.2n` `R1 vdd N1 100k` `X1 N1 RST INV` → 3 parts, 610 µW. **Par 3 / 650 µW.** Also: R and C
  swapped, with two inverters: 631 µW → ★; a big capacitor (10k, 22n): 1.65 mW → ★★; no resistor: an inverter with its
  input on GND charges the capacitor (68n; found by the search): 4.43 mW → ★★.
- **New**: a slow voltage and a threshold make a clean edge: INV earns its place. **The way to the value**: 0.7 × R × C
  in the middle of 60 and 250 µs; 23 of 247 pairs pass, so the player decides which part goes where and then hits a wide
  mark.
- **POR** (a block with one output, RST) goes to tier 8: it clears the program counter when the power comes on.

| wrong circuit | what the player reads |
|---|---|
| 只有电阻和电容：RST 慢慢滑下来，中间那段既不是 1 也不是 0 | 通电后 60 µs 时 RST 应高于 4.5 V，实际 2.74 V |
| R 和 C 换了位置：RST 先低后高，正好反了 | 通电后 10 µs 时 RST 应高于 4.5 V，实际 0 V |
| 电容太小：7 µs 就松手了 | 通电后 20 µs 时 RST 应高于 4.5 V，实际 0 V |
| 电容太大：250 µs 还没松手 | 通电后 250 µs 时 RST 应低于 0.5 V，实际 4.5 V |
| 接了两只反相器：RST 从低变高 | 通电后 10 µs 时 RST 应高于 4.5 V，实际 0 V |

### 3.5 spi-5 自己的时钟 (boss) → CLKGEN
- **Goal** 「搭出一个时钟电路，让 CLK 自己往复翻转。周期为 12 µs（11–13 µs），高电平至少为 4.5 V，低电平不超过 0.5 V。」 41 lines, 0 → 50 µs,
  without a band; the same three measured lines.
- **零件栏** INV; **R** 10k · 15k · 22k · 33k · 47k · 68k · 100k · 150k · 220k · 330k · 470k · 680k · 1meg Ω (starts at
  10k); **C** 22p · 33p · 47p · 68p · 100p · 150p · 220p · 330p · 470p · 680p · 1n · 1.5n · 2.2n · 3.3n · 4.7n · 6.8n ·
  10n F (starts at 100p).
- **Reference** `C1 N1 CLK 100p` `R1 N1 N2 47k` `X1 N1 N2 INV` `X2 N2 CLK INV` → 4 parts, 913 µW, period 11.72 µs.
  **Par 4 / 1.1 mW.** Also: the same R × C with a smaller resistor (10k, 470p): 2.12 mW → ★★; the same R × C with a
  larger resistor (100k, 47p): 704 µW → ★★★; no resistor: a third inverter tied to itself pulls the input back (470p;
  found by the search): 4.2 mW → ★★.
- **New**: the ring slowed down by a charge that is pushed over and pulled back, the clock circuit of countless real
  boards. It needs everything of the tier: R × C (spi-1), the threshold (spi-4), the loop that cannot rest
  (spi-3). **The way to the value**: hint 3 gives 2.5 × R × C for a beat, so R × C ≈ 4.7 µs; nine pairs pass.
- **CLKGEN** (a block with one output, CLK) is the clock of tier 8: 12 µs = 240 gate delays of 50 ns, printed on the
  chip.

| wrong circuit | what the player reads |
|---|---|
| 只用一只反相器，电阻接回输入：停在 2.5 V | 输出 CLK 一直停在 2.5 V 不动，没有持续翻转下去 |
| 电阻和电容换了位置：锁住不动 | 输出 CLK 一直停在 0 V 不动，没有持续翻转下去 |
| 电容另一头接了 GND：没人推那一把，停在 2.5 V | 输出 CLK 一直停在 2.5 V 不动，没有持续翻转下去 |
| R × C 小了一档：太快 | CLK 的周期应在 11–13 µs，实际 8.49 µs |
| R × C 大了一档：太慢 | CLK 的周期应在 11–13 µs，实际 16.55 µs |

### 3.6 After the last level, and side levels later
- After spi-5: its `after` dialogue (empty → skipped), the tier outro (empty → skipped), the listing 「作业结束」
  (§5.10), then the epilogue: the one narrator line 「未完待续 · 下一层级：微处理器」. While v1.6 is out alone the same
  line says 「…下一层级：SPICE」 after can-6. `LAST_EPILOGUE_LINE`, `ui.select.ending`, `ui.end.next` follow (§10).
- Side levels later (none now; the CONTRACT §13 format takes them): three taps from one divider; an LED at 10 mA from 5
  to 9 V; a clipper with two diodes; a comparator from two NPN; the bridge of Pollak; a debounced button; a ring that
  stops when a switch says so. A side level's rule: ≤ 21 lines and parts the player owns.

## 4. The analog engine: decisions and spec

### 4.1 Decisions (and the ones rejected)
1. **One new board mode `analog` for both tiers**, one solver: a DC curve is a row of operating points, a waveform is
   the same solver with capacitors. The switch, gate and sequence engines stay as they are.
2. **Nodal analysis, not modified nodal analysis.** Every supply of the game stands between one net and GND, so the
   voltage of its net is simply known; the unknowns are the other nets: one to five in the solutions, some thirty on a
   full board. No zero on the diagonal, no extra rows. (CANCER and the first SPICE did the same; SPICE2 brought the
   modified form.) Rejected: MNA, which only floating sources or inductors would need, and no main-line level has any.
3. **Newton–Raphson with SPICE's own step limits** (`pnjlim`, `fetlim`, `limvds`), then gmin stepping, then source
   stepping, then an honest message. It is the method the tier is named after, and it settled all 5000 random circuits
   made of the levels' own parts (§8.1); relaxation and look-up tables were not tried.
4. **TR-BDF2 with a step control** for time. Tried at the same number of solves and rejected: backward Euler, which
   v1.5's appendix had pencilled in (the ring of five 1.4 % fast, the clock of spi-5 no clock at all), and the
   trapezoidal rule with a fixed step (periods right to 0.3 %, but after an edge the currents of the capacitors
   alternate from step to step, up to 230 steps long; the board shows these currents and the third star adds them up: up
   to 38 % wrong).
5. **Time starts with the power off** (all capacitors at 0 V, `UIC`): it is what the player does, it needs no operating
   point, and an oscillator starts by itself without a kick.
6. **Every net has 0.1 pF to GND in a transient**: real wires have it; without it a net held by capacitors alone, or a
   gate that nothing drives, has no answer. The deck says so (`.OPTIONS CSHUNT`), and a real SPICE then agrees.
7. **Limits are counted, never timed** (steps, iterations, iterations × elements, beats): a run ends at the same place,
   with the same message, on a slow device and on a fast one. (`Math.exp` may differ in the last bit between browsers:
   far below any band.)
8. **INV is two real transistors and two capacitors**, not a switch with a delay: its threshold is can-6's, its delay
   comes out of the charge, and it stands in the deck as a `.SUBCKT`.
9. **Nothing depends on order**: elements and nets are sorted before anything is added up. `check.js` shuffles parts,
   wires and wire ends: the same numbers, bit by bit.
10. Rejected as parts: PNP, inductor, op-amp, a potentiometer (the value strip is one). No main-line level needs them.

### 4.2 The solver (`tools/design-v16/engine.js` is this text in code)
- **Nets.** Wires join pins to nets (as today). A net with a supply, an input or GND on it is *fixed*. Two different
  drivers on one net: 短路, named, nothing is computed. A net that no conducting part (R, D, NPN, a MOS channel; in time
  also the player's C) joins to a fixed net *floats*: in DC it is left out and the board writes 「悬空」 on it.
- **Newton.** Voltages of the free nets by Gaussian elimination with pivoting; `gmin` = 1e-12 S from every free net to
  GND and across every junction. Settled when no net moves more than 1 µV + 1 ppm and no limit was active; at most 80
  iterations. If not: gmin steps from 1 S down to 0, then the supplies turned up from 0; both with steps that adapt, at
  most 60 of each.
- **Curve.** The rows in order, each from the voltages of the row before (as `.DC` does). More than 10 A in any part is
  a short in all but name (「等于短路」).
- **Waveform.** TR-BDF2 (γ = 2 − √2): one trapezoidal stage, one BDF2 stage, second order, L-stable. The step follows
  the local error of the capacitor voltages (5 mV), at most `hmax` of the level; two very short backward-Euler steps at
  0 and after each corner of a source; every printed row is hit exactly. The run ends at 1100 steps, 6000 iterations,
  250 000 iterations × elements, or when an output has risen through 2.5 V more than eight times (its period is known by
  then).
- **Power.** The sum of v · i over all parts and loads, which is what the supplies deliver; in time integrated with the
  same weights as the method. The charge of a capacitor costs what the closed form says, to 0.1 %.
- **Models** in §4.4; the exponential goes on as a straight line above 80 kT/q, so nothing overflows.

### 4.3 Level data and `runLevel` (CONTRACT §5, §6)
```js
{ id: 'can-4', tier: 'can', mode: 'analog', rails: 'gnd',          // 'gnd': only GND; true: VDD (5 V) too
  inputs: ['BAT'], outputs: ['OUT'],                                      // one supply per input pin
  sources: { BAT: { dc: 9 } },                                            // dc | pulse: [v1, v2, delay, rise] | sin: [offset, amplitude, Hz];
                                                                          // { LOAD: { i: 'OUT', dc: 0 } } draws a current from OUT
  loads: [{ type: 'R', id: 'RLOAD', a: 'OUT', b: '0', value: 1000 }],     // R, D, C, or I with src: 'LOAD'; drawn into OUT, 关卡自带 in the deck
  loadName: '收音机',                                                      // the word beside it: 灯, 收音机
  analysis: { type: 'dc', sweep: 'BAT', from: 6, to: 9, step: 0.25 },     // or { type: 'tran', step, stop, hmax }
  plot: { min: 3, max: 7, also: ['BAT'] },                                // the sheet's axis; also: faint second curves
  sweepLabel: '负载电流',                                                  // can-2, can-5: the sweep is no pin, so it needs a name
  palette: ['R', 'D', 'DZ'], values: { R: [10, 15, …, 1000] }, defaults: { R: 470 }, maxParts: 24,
  tests: [{ inputs: { BAT: 6 }, expected: { OUT: [4.95, 5.25] } }, …],    // time: { t, expected }; null = not checked;
                                                                          // measured: { measure: 'period'|'high'|'low', of: 'CLK', expected: [lo, hi] }
  par: { parts: 2, power: 0.13 }, solution, unlocks, hints, tutorial, fact, fresh }
```
- `rails: 'gnd'` is new (`levelFixedComps` today asks `rails === true`). `fresh: 'C'` (spi-1 only) puts 「新」 on a
  part that no level before has unlocked (today the mark comes from the previous level's `unlocks`). `loadName` and
  `sweepLabel` are read by players, so they join the level texts of the language packs (`src/i18n.js` 174:
  `level.<id>.loadName`, `level.<id>.sweepLabel`).
- **`par` is written in the level file** (`parOf` returns it), a little above the reference: power has a next-door
  value, and 470/220 is as good an answer to can-2 as 680/330. Everywhere else par stays the reference's own metrics.
- `runLevel(level, circuit)` keeps its shape: `{ passed, errors, rows, firstFail, metrics, par, stars }` with
  `metrics: { parts, power }`, plus `message`, `named` (the row it speaks of) and `curve` or `wave` (the numbers the
  board shows, never saved). A row is `{ inputs | t, expected, actual, passed, message }`, a measured one
  `{ measure, of, expected, actual, passed, message }`; `message` is `''` when the row passed. `structuralErrors` (a
  part that is not in the 零件栏, more than `maxParts`) come first, as today.
- **A board that cannot be computed** (two supplies on one net, more than 10 A, no solution, far too fast) has its
  message in `errors`, **no rows** and `firstFail: -1`. `runInner` shows such a run at once as 「电路还不能运行」
  already; nothing is printed.
- **The message names one line: the one farthest outside its band**, in widths of the band; a failing measured line goes
  first. (The first failing line of a sweep from 0 V is the smallest of its errors: 「BAT = 1 V 时…实际 0.5 V」 says
  little, 「BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 4.5 V」 says it all.) Band and value get as many digits as it takes
  to see the difference; a band's edge outside the supplies is not printed (「应低于 0.5 V」).
- **Measured** (`period`, `high`, `low`): between the second and the third rise through 2.5 V, as the deck's `.MEAS`
  card says. Not two whole periods: 「停在 … 不动」 when everything is at rest, 「太慢了，或者正在停下来」 when
  something still moves.
- `levels.test.js`: the rule “a gate table has 2^n rows” gets the exception `analog` (≤ 41 lines + 3 measured, the rows
  are exactly the points of `analysis`, one band per output).

### 4.4 Parts and models

| part | 名字 | card | value | model | 描述 (零件栏, part card) |
|---|---|---|---|---|---|
| R | 电阻 | `R1 a b 4.7k` | Ω | – | 电流 = 两端的电压 ÷ 阻值。阻值越大，电流越小，耗费的电也越少。 |
| C | 电容 | `C1 a b 68n` | F | – | 存电的小桶：灌进电流时两端电压慢慢上升，放出电流时慢慢下降，容量越大变化越慢。不动的直流电压过不去。 |
| D | 二极管 | `D1 A K D` | – | `.MODEL D D(IS=1e-14)` | 单行道：A 端比 K 端高出约 0.7 V 才导通，反过来就会堵死。 |
| DZ | 稳压管 | `D1 A K DZ` | – | `.MODEL DZ D(IS=1e-14 BV=5.1 IBV=5m)` | 正向接法和普通二极管一样。反向接时，K 端比 A 端高出 5.1 V 才导通，把多出来的电压压住。 |
| NPN | 三极管 | `Q1 C B E NPN` | – | `.MODEL NPN NPN(IS=1e-14 BF=100 BR=1)` | 基极 B 进一份小电流，集电极 C 就放过一百份大电流，一起从发射极 E 流出去。导通时 B 比 E 高约 0.7 V。 |
| NMOS | N 型晶体管 | `M1 D G S 0 NMOS W=10u L=10u` | channel width | `.MODEL NMOS NMOS(VTO=0.7 KP=50u LAMBDA=0.02)` | 栅极 G 比源极 S 高出 0.7 V 才开始导通。电压高得越多、沟道越宽，下拉得就越狠。 |
| PMOS | P 型晶体管 | `M1 D G S vdd PMOS W=25u L=10u` | channel width | `.MODEL PMOS PMOS(VTO=-0.7 KP=20u LAMBDA=0.02)` | 和 NMOS 相反：栅极 G 比源极 S 低 0.7 V 以上才导通。在同样宽度下，驱动力只有 NMOS 的五分之二。 |
| INV | 反相器 | `X1 A Y INV` | – | `.SUBCKT INV`: P 100 µm, N 40 µm, 4 pF at A, 16 pF at Y | 「翻转点」那一关造出的反相器：输入过了 2.5 V 输出就会翻转。每经过一只大约耽误 50 ns。 |

- Channel length 10 µm for every MOS; bulk to 0 or vdd, not on the board; bulk junctions as SPICE's (they conduct only
  when a net leaves the rails). Temperature 27 °C. R, NMOS and PMOS exist already: in this mode they get the name and
  text above from `LIB[t].analog`, their 0/1 text stays for tier 1. C, D, DZ, NPN, INV are new entries
  (`mode: 'analog'`, no cost, no delay).
- The numbers are teaching values, chosen round: BF = 100 (「一百份」), KP 50 : 20 (「五分之二」), VTO = ±0.7, BV = 5.1.
- Value lists: 1-2-5 in can-1, E6 afterwards, widths in steps of 1.6. At most 19 steps, so that a finger finds them.

### 4.5 Stars
`starsFor` counts each bonus on a pass, giving 1 + (parts ≤ par) + (average power ≤ par). A failed run earns zero.
- **Average power** is what all supplies deliver together, averaged over the lines of the curve or over the time of the
  waveform. It is honest: it falls out of the same run, the loads are the same for everybody, and it is what the
  trade-offs of these tiers are about (a stiff divider, a zener at full battery, a wide inverter, a big capacitor all
  cost it).
- Rejected: accuracy (distance from the middle of the band) as a star: it rewards trying values one by one. Rejected:
  the price of the values, component area: a rule the player cannot see on the board.
- Pars: parts are proven minima (§8.3). Power lies a little above the reference, so that one neighbour or two also earn
  ★★★ and nobody hunts the last microwatt; in can-3, can-4 and spi-3 the reference is the only answer with three
  stars.

### 4.6 What a player reads when something is wrong

| case | message |
|---|---|
| a supply on GND; two supplies on one net | 「BAT 直接接到了 GND：短路」; 「GRID 和 BAT 直接连在了一起，两个电源互相顶着，发生短路了」 |
| more than 10 A | 「D1 里的电流超过了 10 A，相当于短路，因为这条路上没有电阻限制电流」 |
| nothing feeds the output | 「OUT 悬空：没有一条能走电流的路通到它」 |
| a line outside the band | 「BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 6 V」; 「通电后 60 µs 时 RST 应高于 4.5 V，实际 2.74 V」 |
| a measured line | 「CLK 的周期应在 11–13 µs，实际 8.49 µs」 |
| it should run on and rests; it is far too slow | 「输出 CLK 一直停在 2.5 V 不动，没有持续翻转下去」; 「CLK 在 50 µs 里没翻满两个来回：太慢了，或者正在停下来」 |
| it turns far too fast | 「电路翻转得太快，打印纸画不下，请检查有没有哪条回路缺了电容」 |
| Newton gives up (2 of 2500 absurd random circuits) | 「算不出稳定的电压：回路里的信号互相冲突，请检查绕回来的导线」 |

All strings stand in `tools/design-v16/strings.js` under their i18n keys (`sim.analog.*`, `run.analog.*`, `net.*`).

### 4.7 The module and its API: `src/analog.js`, `SPICE.analog`
A file of its own (logic.js has 2400 lines), loaded right after `logic.js`. `logic.js` only branches: `runLevel`,
`simulate`, `parOf`, `starsFor`, `toNetlist`, `parseNetlist`, `levelFixedComps`, `nextId` hand over when
`level.mode === 'analog'`. Everything is a pure function of its arguments.
**`tools/design-v16/api.js` answers every one of these calls today**, over the prototype (`check.js` goes through all of
them for 94 circuits), so board, sheet and strip can be built from the first day:
```js
SPICE.analog = {
  run(level, circuit),                // = runLevel for these levels
  curves(level, circuit, result),     // { pencil: { x, y } | null, also: { GRID: { x, y } } }: the live line (DC: four points a row)
  trouble(level, result),             // what is wrong with the board itself, in words, or null (a missed band is no trouble)
  lines(level), opening(level),       // x of every printed line; where the scan bar stands at first
  place(level, x),                    // { name: 'BAT', value: '4.5 V' }: the scan bar's words
  at(level, result, x),               // { x, line, inputs, state }: the stored state nearest to x, a row or a step
  view(level, circuit, at),           // { ok, message, burnt: 'D1' | null, volts: { 'R1.1': 4.5 | null (悬空) }, parts: { R1: { v, i, p } },
                                      //   wires: { w1: A (+ from a to b) }, power: W | null }
  supplies(level), loads(level),      // [{ id: 'IN:BAT', kind: 'battery' | 'step' | 'sine', swept }], [{ id: 'OUT:OUT', name: '收音机', swept }]
  steps(level, type), step(level, comp, dir),        // the value list; the next value up or down
  numbers(comp, live), range(level, type),           // the lines of the part card on the board; in the 零件栏
  show(v, unit), card(v), read(text), // 4700 → '4.7 kΩ', '4.7k'; '4.7k' → 4700
  deck(level, circuit),               // { header, body, footer, netNames }, as toNetlist
  parse(level, text, previous) }      // { circuit, errors, warnings }, as parseNetlist
```
`view` never solves again for a line that has been computed: a circuit with two stable states must show on the board the
one the sheet shows.

### 4.8 Cost

| run | Node, 2.1 GHz server core | Chromium, CPU throttled 4× / 6× (median) |
|---|---|---|
| a curve (can-1 … can-6), whole run | 0.03–0.15 ms | ≤ 0.2 / 0.2 ms |
| the board's picture at one line | ≤ 0.1 ms | ≤ 0.12 ms |
| spi-1, spi-2, spi-4 | 0.2–2 ms | ≤ 2.9 / 5.3 ms |
| spi-3, spi-5 | 4–11 ms | ≤ 14.5 / 20.2 ms |
| dearest runaways (rings of 3 … 21 inverters in spi-3/4/5) | 13–50 ms | ≤ 108 / 108 ms (worst single run 159) |
| 24 random parts, the board's limit | ≤ 20 ms, ≤ 21 ms with the live curve (29 while other jobs ran) | not measured; 6 × 29 = 0.17 s |

So a DC board can solve at every tick of a slider, and a run is over before its first line is printed. Rule for the live
loop: **solve at once while the last solve took ≤ 4 ms, otherwise 120 ms after the last change** (and on release of the
slider). No worker. `maxParts: 24` (five times the largest par) bounds the rest.

## 5. The board and the panels

Mock-ups were drawn into the real game at 1440 × 900 and 390 × 844 with `paper.js`; the sizes below come from them.

### 5.1 What stands where

**1440 × 900.** The 任务 panel shows the brief, goal, two live star criteria and the full sheet.
It is normally 300 px wide. On boards with measurement rows, it can grow to 400 px so that longer
translations leave enough height for the graph. The middle column holds the parts, board, value
strip, scan bar and toolbar. The netlist stays on the right.

The sheet reserves 40 px plus the sample rows. Measured waveforms also need 6 px and 15 px per
measurement. Each sample uses **clamp((free height − the rest) ÷ lines, 10.5, 13)** pixels.
When space is tight, the optional tip and then the legend give way first. All 41 samples and the
three measurements of `spi-5` fit at 1440 × 900, with the full brief visible.

**390 × 844**, tab 电路: 零件栏 66 px, goal chip + board (371 × 226), value strip (70), scan bar (44),
**the sheet without its numbers** (195 px: 8 px a line at 21 lines, 4 px at 41), toolbar 57. So the finger moves a
slider and the eye sees the board above it and the line below it, on one screen. Tab 任务 has the full sheet with its
numbers. Tab 网表 as today.

**The other sizes** of today's stylesheet (not mocked up; the e2e of E6 looks at one of each):

| screen | what changes |
|---|---|
| 820–1199 px wide, landscape (one side panel) | strip and bar under the board as on the desktop; the sheet in the side panel's 任务 tab |
| upright phone too short for a sheet of 110 px (360 × 640) | board, strip without its text line, bar. While a finger is on the value slider the sheet without numbers lies over the board, and leaves half a second after the finger: the value slider is about the curve, the scan bar about the board |
| phone on its side (844 × 390, about 700 × 330 px beside the two rails) | board on the left (448 × 269), the sheet without numbers on the right of it (240 px wide), strip and bar side by side in one row under both |

On a short landscape phone the preview gets up to half the available width. The value selector
can use the space below the parts rail, and the scan readings can stack above the slider. If the
warning would run past the last sample, the renderer reduces padding and line spacing. On very
small screens the warning may use the entire preview until the player fixes the circuit.
The full sheet remains in the 任务 tab.

### 5.2 打印纸 (`paper.js` draws it; the mock-ups and `check.js` use the same function)
- A canvas in the place of the 真值表 (`testid="paper"`), head 「打印纸」 and 「21 行」. Paper: dark, pale bars every
  second pair of lines, tractor holes on the edge; column heads as a listing has them (`IN`/`V`, `OUT`/`V`), one axis on
  top.
- **The independent variable runs down**, one line for one row, as every line printer had it. Left the value of the row
  and the value of OUT, right the strip with the band (green, edges drawn), a faint dashed line for the supplies
  (`plot.also`).
- **Pencil line**: the circuit as it stands, recomputed at every edit; none while OUT floats or two supplies touch (the
  message stands on the paper instead). DC: four points per row, so that a step looks steep.
- **Print**: `*` in the band, a red `X` outside, `<` `>` beyond the axis. The mark stands at the exact value, not in a
  character column: a `*` is inside the green exactly when its row passes (checked for all 249 sheets). An edit wipes
  the marks.
- **Scan line**: amber, at the row the board shows; press and drag on the sheet moves it (same as the scan bar).
- **Measured lines** (spi-3, spi-5) under the strip: 「周期 0.49 µs 0.45–0.55 µs」; they print only at a run.
- Under the sheet, where 40 px are free (all of tier 6, spi-1, always on the phone): the legend
  「绿带是目标范围，铅笔线是现在的电路，* 是打印出来的采样结果」 and the tip 「按住纸上下拖…」.
- It is not a costume: given the same deck, ngspice prints the same sheet (can-6, six of its 21 lines; `+` is OUT,
  `*` IN):
```
 v-sweep    v(out)   0.00e+00  1.00e+00  2.00e+00  3.00e+00  4.00e+00  5.00e+00
----------------------|---------|---------|---------|---------|---------|
 1.750e+00  4.753e+00 .         .      *  .         .         .      +  .
 2.000e+00  4.562e+00 .         .         *         .         .    +    .
 2.250e+00  4.229e+00 .         .         . *       .         . +       .
 2.500e+00  2.500e+00 .         .         .   +*    .         .         .
 2.750e+00  7.708e-01 .      +  .         .      *  .         .         .
 3.000e+00  4.394e-01 .   +     .         .         *         .         .
```

### 5.3 数值条 (choosing a value with one finger)
- **Tap a part that has a value** (or place one: a new part is selected already): the strip under the board shows its
  name, its value and what flows now (「R1 电阻  4.7 kΩ  两端 3.95 V，电流 840 µA，功率 3.32 mW」; the phone leaves out
  the power when the line is too long), a **−** and a **＋** (48 × 44 px) and between them a slider with one detent per
  step of the list. Buttons are exact, the slider is fast; both change the part at once, the netlist and the pencil line
  follow while the finger is still down.
- The slider is a range input: ← → and Home/End work, `aria-valuetext` says 「4.7 kΩ，第 11 档，共 13 档」.
- A part without a value (diode, NPN, INV) shows its numbers only; nothing selected: 「点一下带数值的零件，就可以在这里换档」.
  The strip never disappears, so the board does not jump.
- Rejected: a popover at the part (covers the wires one is looking at, and half the phone's board); typing (players use
  mouse or finger; whoever wants to type has the netlist); a wheel or free values (hunting).
- Editor: `ed.setValue(id, value)` → `change { reason: 'value' }`; `addComponent` gives `level.defaults[type]` instead
  of 10 k.
- On the board every part carries its value (`4.7k`, `68n`, `25u`), as the netlist writes it.
- Saved boards keep their format (`S.save.circuits` holds whole parts, `value` included). A saved value that a later
  version no longer lists becomes the nearest one when the level opens.

### 5.4 扫描条 and the live board
- **DC**: a slider with one detent per line of the sheet; the board shows that line. Opens at the supply's nominal
  value; ▶ runs through the lines in 3 s. **Time**: any step of the waveform; opens at a quarter of the span; ▶ plays
  the whole sheet in 4 s. (⏸ stops; at the end it stays.) Readout beside it: 「BAT = 4.5 V」 「OUT 1.5 V」 (phone: two
  lines), for a curve on the desktop also 「总功率 675 µW」. After a failing run it stands at the line the message
  names.
- **Voltages**: every net that is not an input, output or rail carries its voltage once, at its longest wire; a loose
  net says 「悬空」. Inputs, outputs and rails show theirs in the symbol.
- **Wire colour is the voltage**: slate at 0 V, the game's cyan at 5 V, white-hot at 9 V, magenta below 0; one ramp,
  brighter = higher, so it also reads without colour vision. A floating net is the dashed grey of today.
- **Current** as the dots of today: along the wires of the net's tree, in the direction of the conventional current,
  speed by the logarithm of the current, none below 0.1 µA. A closed loop of wires shows them on its tree only.
- **Power**: a part glows with its share of the board's power: the resistor of can-2 burning for nothing is visible.
  Over 10 A: the sparks of today.
- **Supplies** instead of switches: a battery (the swept one with an arrow and its present value), a step, a sine;
  tapping one flashes the scan bar. **OUT** is a small gauge: its scale is the sheet's axis, the band of the present
  line is marked on it, the needle is the voltage; its load is drawn beside it with its name (灯, 收音机).
- Status line under the board: the first problem in words (§4.6), otherwise nothing: the numbers stand at the scan bar.

### 5.5 运行测试 (verdict within 2 s)
| time after the press | what happens |
|---|---|
| 0 | the run is computed (≤ 0.03 s on a slow phone, 0.16 s for the worst runaway, §4.8), the toolbar says 「测试中…」 |
| 0–1.2 s | the print head goes down the sheet, all lines in 1.2 s at most (`min(80 ms, 1200 ÷ lines)` each), a dry tick of sound per line, at most 20 a second. A failing run is printed to its end too: the whole picture is the help |
| 1.25 s | passed: the result card (as today); failed: the red card with the one message, the sheet and the scan bar go to its line |
| ≤ 1.65 s | the last star |

Red card: title 「7 行没进带子」 (or 「量出来的数不对」, 「电路还不能运行」), then the message. Result card: rows 零件数
(★★) and 平均功率 (★★★), rule 「★★ 零件数不超过标准；★★★ 平均功率也不超过标准。」

### 5.6 Parts: symbols, card, 零件栏
- Real schematic symbols, drawn like tier 1's (`_drawMos`, `_drawRes`): two plates for C, triangle and bar for D, the
  bent bar for DZ, bar and arrow for NPN, the NOT triangle with 「INV」 for INV. Offsets on the 1000 × 600 board (R,
  NMOS, PMOS as shipped):

| part | pins (x, y) | body |
|---|---|---|
| R | 1 (0, −40) 2 (0, 40) | −13, −26, 13, 26 |
| C | 1 (0, −40) 2 (0, 40) | −18, −26, 18, 26 |
| D | A (−40, 0) K (40, 0) | −26, −16, 26, 16 |
| DZ | K (0, −40) A (0, 40) | −18, −26, 18, 26 |
| NPN | C (20, −40) B (−40, 0) E (20, 40) | −26, −28, 28, 28 |
| NMOS | D (20, −40) G (−40, 0) S (20, 40) | −26, −28, 28, 28 |
| PMOS | S (20, −40) G (−40, 0) D (20, 40) | −26, −28, 28, 28 |
| INV | A (−60, 0) Y (60, 0) | −40, −30, 40, 30 |

- **Part card** (hover, long press): name, text (§4.4), then the numbers: in the 零件栏 the range
  (「10 Ω 到 1 kΩ，共 13 档」), on the board the part's own numbers and what flows now, `PartTip.info(type, comp)`. The
  NAND line of today's card stays away from these parts. A player cannot see which end of a part is pin 1, so no sign
  depends on it (`cardNumbers`, checked on 597 cards):

| part | own numbers | live |
|---|---|---|
| R (can-4) | 阻值 150 Ω | 两端 3.86 V，电流 25.8 mA，功率 99.5 mW |
| D (can-3) | 导通约 0.7 V | 两端 698 mV，电流 5.3 mA，功率 3.7 mW |
| DZ (can-4) | 导通约 0.7 V，反着 5.1 V | 反着 5.14 V，电流 20.6 mA，功率 106 mW |
| NPN (can-5) | 放大 100 倍，B 到 E 约 0.7 V | C 到 E 4.72 V，电流 49.5 mA，功率 234 mW |
| NMOS (can-6) | 宽 10 µm，长 10 µm，开启 0.7 V | D 到 S 4.23 V，电流 65.1 µA，功率 276 µW |
| PMOS (can-6) | 宽 25 µm，长 10 µm，开启 −0.7 V | S 到 D 771 mV，电流 65.1 µA，功率 50.2 µW |
| C (spi-1) | 容量 330 pF | 两端 1.42 V，电流 76.1 µA |
| INV (spi-5) | 翻转 2.5 V，输入 4 pF，输出 16 pF | 输入 4.16 V，输出 128 mV，功率 21.3 µW |

### 5.7 Tutorials
can-1 (11 bubbles) and spi-1 (10) as tabled in §2.1 and §3.1. New target `scan`; new `until` kinds: `value:<id>`
(its value was changed once), `scanned` (the bar or the sheet was moved, or ▶ pressed). `truth` means the sheet, on the
phone the one in the 电路 tab (no change of tab); `comp:R1` rings the part and, once it is selected, the strip. On the
phone the bubble must keep clear of the strip and the bar it talks about: they stand between the board and the sheet, so
the bubble goes over the board.

### 5.8 Sound
Existing `Sound` only: a soft tick per step of a value, the printer's tick per line, today's sounds for pass, fail,
stars.

### 5.9 New strings
All 97 new keys, final Chinese, are in `tools/design-v16/strings.js`; where the game has the words already, its own keys
are used again (23, mostly of the netlist reader). `check.js` proves that no key is missing and none is there twice. The
ones a player sees most:

- `ui.paper.title` 打印纸
- `ui.paper.rows` {n} 行
- `ui.paper.legend` 绿带是目标范围，铅笔线是现在的电路，* 是打印出来的采样结果
- `ui.paper.tip` 按住打印纸上下拖动，板子就会停在那一行，每一处的电压都看得见
- `ui.paper.aria` 打印纸：{n} 行里有 {k} 行在带子里
- `ui.paper.cut` 后面翻转得太快，没有印出来
- `ui.scan.aria` 扫描条：{name}
- `ui.scan.at` {name} = {v}
- `ui.scan.tip` 拖动它：看板上每一处的电压怎么变
- `ui.scan.play` 播放
- `ui.scan.pause` 暂停
- `ui.scan.power` 总功率 {p}
- `ui.value.empty` 点一下带数值的零件，就可以在这里换档
- `ui.value.down` 小一档
- `ui.value.up` 大一档
- `ui.value.aria` {id} 的数值
- `ui.value.at` {v}，第 {k} 档，共 {n} 档
- `ui.goal.power` 平均功率 ≤ {p}
- `ui.goal.now` 现在 {v}
- `ui.run.outOfBand` {n} 行没进带子
- `ui.run.measureFailed` 量出来的数不对
- `ui.result.power` 平均功率
- `ui.result.ruleAnalog` ★★ 零件数不超过标准；★★★ 平均功率也不超过标准。
- `editor.floating` 悬空
- `ui.net.analog` 电路级
- `ui.net.copyAll` 复制整份网表
- `ui.net.copied` 已经复制好了。存成 .cir 文件，真正的 SPICE 也能运行。
- `ui.net.copyFailed` 没能复制成功，请选中网表里的文字，再手动复制。
- `ui.listing.title` 作业结束
- `ui.listing.line` {title} {power}
- `ui.listing.skip` 点一下跳过

The 说明 gets a short section 「电压关」 and three lines in its SPICE tab:

- `manual.analog` 电压关
- `manual.analog.1` CANCER 和 SPICE
  两个层级，线上是真实的电压。真值表换成了一张打印纸，越往下，电源的电压（或者时间）走得越远。绿带是目标，铅笔线是你现在的电路。
- `manual.analog.2` 点一下带数值的零件，画布下面会出现它的档位：拖滑块，或者按 − 和 ＋。铅笔线马上跟着变。
- `manual.analog.3` 拖动扫描条，板子就停在纸上的那一行：导线越亮，电压越高；光点是电流，走得越快，电流越大。
- `manual.analog.4` 点「运行测试」，打印机把每一行印出来：* 在带子里，X 在带子外。
- `manual.colors.5` 电压关里，导线的颜色就是它的电压：0 V 是暗的，越高越亮，负电压是品红色
- `manual.stars.2` ★★ 晶体管关和电压关：零件不比标准答案多；门电路和其他层级的关：成本（NAND 当量）不比标准答案高
- `manual.stars.3` ★★★ 晶体管关：漏电的测试行也不比标准答案多（电阻一头接 1、一头接 0
  就算漏电）；电压关：平均功率也不比标准答案大；门电路和其他层级的关：延迟也不比标准答案长
- `manual.spice.analog` 电压关
- `manual.spice.analog.1` 数值后面的字母代表倍数：k 是一千，meg 是一百万，m 是千分之一，u、n、p 再依次各小一千倍。
- `manual.spice.analog.2` 开头和结尾也是真的 SPICE：.DC 是一条曲线，.TRAN 是一段时间，.MODEL 是零件的脾气。
- `manual.spice.c.cap` 电容：两端节点 + 容量
- `manual.spice.c.diode` 二极管写法：正极 负极 型号。
- `manual.spice.c.bjt` 三极管：C B E 型号

### 5.10 The milestone: tier 7 is called SPICE because it is one
1. **The deck is real.** 「复制整份网表」 on the netlist panel (v1.7): title, supplies, models, parts, analysis, `.END`.
   Saved as a `.cir` file it runs in a real SPICE without one change, prints the same sheet and measures the same period
   (ngspice: `period = 1.172916e-05` for spi-5, the game: 11.72 µs). Toast:
   「已经复制好了。存成 .cir 文件，真正的 SPICE 也能运行。」 (A page opened from a file has no clipboard API in some browsers:
   fall back to a selected text area and `execCommand('copy')`.)
2. **The last page.** After spi-5's result card a listing in the printer's face rolls over the screen for two seconds
   (tap skips it): one line per solved level of both tiers with its power, then `JOB CONCLUDED` and `TOTAL JOB TIME`,
   the words that closed a real SPICE listing. No story text in it; title 「作业结束」, 「点一下跳过」.
3. The netlist panel's subtitle is 「电路级」 (tier 1: 晶体管级, tiers 2–5: 门级).

### 5.11 Accessibility and tests
- Sheet: `role="img"`, label 「打印纸：21 行里有 18 行在带子里」 (kept up to date), focusable, ↑ ↓ move the scan line.
  Scan bar and slider are range inputs. Reduced motion: no dots, the sheet prints at once, ▶ still works (the player
  asked for it).
- Test ids: `paper`, `paper-strip` (phone), `value-strip`, `value-down`, `value-up`, `value-slider`, `scan`,
  `scan-play`, `net-copy`. A read-only `SPICE.UI.debug.analog()` → `{ rows, printed, scan, volts, message }`, like
  `seqBoard()`.

## 6. Netlist

### 6.1 The panel shows a real deck
Header and footer stay read-only, the body is the player's. Header: title line (a deck's first line always is), `VDD`
when the board has it, one `V` or `I` card per source, the `.MODEL` cards of the types in use, `.SUBCKT INV`, the
level's loads with 「; 关卡自带」. Footer: `.DC` or `.TRAN … UIC`, `.PLOT`, `.MEAS`, `.OPTIONS`, `.END`. A wire from pin
to pin of two named nets is a 0 V source, as today. Longest card 45 characters.

```spice
* SPICE：静电纪元 —— CANCER 05 · 小电流管大电流
VBAT BAT 0 DC 9
ILOAD OUT 0 DC 0
.MODEL D D(IS=1e-14)
.MODEL DZ D(IS=1e-14 BV=5.1 IBV=5m)
.MODEL NPN NPN(IS=1e-14 BF=100 BR=1)
DLOAD 0 OUT D ; 关卡自带

D1 0 N1 DZ
Q1 BAT N1 OUT NPN
R1 BAT N1 4.7k

.DC ILOAD 5m 50m 2.5m
.PLOT DC V(OUT)
.END
```

```spice
* SPICE：静电纪元 —— SPICE 05 · 自己的时钟
VDD vdd 0 DC 5
.GLOBAL vdd
.MODEL NMOS NMOS(VTO=0.7 KP=50u LAMBDA=0.02)
.MODEL PMOS PMOS(VTO=-0.7 KP=20u LAMBDA=0.02)
.SUBCKT INV A Y
MP Y A vdd vdd PMOS W=100u L=10u
MN Y A 0 0 NMOS W=40u L=10u
CA A 0 4p
CY Y 0 16p
.ENDS
CPROBE CLK 0 2p ; 关卡自带

C1 N1 CLK 100p
R1 N1 N2 47k
X1 N1 N2 INV
X2 N2 CLK INV

.TRAN 1.25u 50u 0 250n UIC
.PLOT TRAN V(CLK)
.MEAS TRAN PERIOD TRIG V(CLK) VAL=2.5 RISE=2
+ TARG V(CLK) VAL=2.5 RISE=3
.OPTIONS RELTOL=1e-5 CSHUNT=100f
.END
```

### 6.2 Values
Written as SPICE writes them: `4.7k`, `68n`, `330p`, `1meg`, `25u` (never `M` for a million: SPICE reads it as milli,
and the 说明 says so). Read: any case, `T G MEG K M U N P F`, `µ`, a trailing unit (`4.7kohm`, `10nF`), exponents.

### 6.3 Typing it back
The game's own reader (`parseNetlist`) with four more letters; its rules and its words stay: half-width conversion,
comments, skipped directives, names, V as a wire, positions and wires kept.

| typed | what happens |
|---|---|
| `R1 BAT OUT 5k` | read; note 「R1：没有 5 kΩ 这一档，改用最近的 4.7 kΩ」 (nearest on a logarithmic scale); the text is written back with 4.7k |
| `R1 BAT OUT` | read with the level's default value |
| `M1 OUT IN 0 vdd NMOS W=16u` | read; note 「M1：衬底固定接 0，已经替你改好」. `L=5u`: 「M1：沟道长度固定为 10 µm」 |
| `M1 OUT IN 0 NMOS` | read (bulk and width may be left out) |
| `.DC VBAT 0 9 1` | skipped with today's note (「已忽略指令 .DC…」) |
| `L1 BAT OUT 1m` | 「看不懂 “L1”：本关的正文只能写 R（电阻）、D（二极管）、Q（三极管）或 V（0 伏导线）开头的行」 (the letters of this level) |
| `C1 OUT 0 abc` | 「电容 C1 的容量 “abc” 看不懂：请写成 10n、4.7n、330p 或 1u 这样的形式」 |
| `D1 0 OUT ZZ` | 「D1 的最后一项应该是型号 D 或 DZ（稳压管），这里写的是 “ZZ”」 |
| `Q1 BAT N1 NPN` | 「Q1 的节点数不对：三极管要写集电极 C、基极 B、发射极 E 三个节点，最后写型号，例如 Q1 BAT N1 OUT NPN」 |
| `C1 OUT 0 1n` in tier 6 | today's 「本关不能使用 C（还没解锁，或本关不允许）」 |
| `VBAT BAT 0 DC 9`, `DLOAD 0 OUT D` | today's messages for a taken name |

Every circuit of the level files, typed back as shown, in lower case and with odd blanks and comments, gives the same
numbers (`check.js`), and so do the 27 single cases above and beside them.

## 7. Items

`v` = the release that needs it. Files marked * are new.

| # | v | What | Files | Depends on |
|---|---|---|---|---|
| E1 | 1.6 | **Solver**: port of `engine.js` (DC and time, both now: tier 7 only adds use), golden tests: closed forms, robustness, order independence, the ngspice numbers as a fixture | `src/analog.js`*, `build.js` (load list: all three new scripts at once, `paper.js` and `ui-analog.js` as stubs), `tests/engine-v16.test.js`*, `tests/fixtures/ngspice-v16.json`* | — |
| E2 | 1.6 | **Levels and parts in volts**: compile, run, rows and messages, stars, par from the file, `curves`, `view`, `at`, value lists, part numbers (§4.3–§4.7); LIB entries C D DZ NPN INV and `analog` texts of R NMOS PMOS; `partGeom`; branches in logic.js | `src/analog.js`, `src/logic.js`, `src/i18n/zh-CN.js` (`sim. run. logic.`), `tests/logic.test.js`, CONTRACT §1 §4 §5 | E1 |
| E3 | 1.6 | **Deck and reader** (§6) | `src/analog.js`, `src/logic.js` (`toNetlist`, `parseNetlist`), i18n `net.*`, tests | E2 |
| E4 | 1.6 | **Board in volts**: symbols, values on parts, wire colour, net voltages, dots from currents, warm parts, supplies, gauge with load; `setValue`, defaults; e2e | `src/editor.js`, `tests/e2e-v16-board.js`*, CONTRACT §7 | §4.7 (`api.js`) |
| E5 | 1.6 | **打印纸**: drawing (from `paper.js`), print animation, press and drag, label | `src/paper.js`*, `src/styles/paper.css`*, `tests/paper.test.js`* | §4.7 (`api.js`) |
| E6 | 1.6 | **Value strip, scan bar, live loop, layout** at all sizes of §5.1, the two star lines, part card | `src/ui-analog.js`*, `src/styles/analog.css`*, one-line branches in `src/ui.js`, `tests/e2e-v16-play.js`* | E4, E5 (interfaces) |
| E7 | 1.6 | **Run**: pacing, fail line, red card, result card (power through `show`), printing sound; verdict ≤ 2 s at 6× throttling | `src/ui-analog.js`, `src/ui.js` (`runInner`, `showResult`), e2e | E5, E6 |
| E8 | 1.6 | **Tier plumbing**: keys, prefixes, modes, names, part 5 of the rewrite prompt, 待补 slots, endings, `levels.test.js` rule, textpack and prompt tests | `src/textpack.js`, `src/story.js`, `src/logic.js` (`TIER_NAMES`), `text/*`, `src/i18n/zh-CN.js` (`ui.select` `ui.end`), tests | — |
| E9 | 1.6 | **Level files** can-1 … can-6 from `levels-v16.js`; helpers `series`, `curve`, `wave` in `_lib.js`; the two new level texts in the language packs; hint-step data | `src/levels/can-*.js`*, `src/levels/_lib.js`, `src/i18n.js`, `tests/steps/can.js`*, `tests/levels.test.js` | E2 (data shape), E8 (tier id) |
| E10 | 1.6 | **Tutorials**: target `scan`, `value:`, `scanned`, bubble places on the phone, the text of can-1 | `src/ui.js` (tutorial), e2e | E6, E9 |
| E11 | 1.7 | **Time on the board**: C symbol live, ▶ through a waveform, waveforms debounced, sine and step supplies, measured lines, cut sheets | `src/editor.js`, `src/paper.js`, `src/ui-analog.js`, e2e | E4–E7 |
| E12 | 1.7 | **Level files** spi-1 … spi-5, tutorial, `fresh`, tier plumbing `spice`, POR and CLKGEN entries, hint-step data, endings | `src/levels/spi-*.js`*, `tests/steps/spi.js`*, the files of E8 | E11 |
| E13 | 1.7 | **Milestone** (§5.10): copy button, last page | `src/ui-analog.js`, `src/styles/analog.css`, i18n, e2e | E3, E7 |
| E14 | both | **Gate**: CONTRACT, 说明, README, LEVELS.md, version; all e2e at 390 × 844 and 1440 × 900; `check.js` against `src/` instead of the prototype | docs, `src/i18n/zh-CN.js` (`manual.*`), tests | all |

**Parallel plan for v1.6** (five agents): A: E1 → E2 → E3. B: E4. C: E5 → E7. D: E6 → E10. E: E8 → E9 (E9's data is
finished: it needs E2's fields and E8's tier id). B, C, D work against `tools/design-v16/api.js` until E2 lands: the
same calls, the same answers. Shared files and their owners: `logic.js` A, `editor.js` B, `ui.js` D (C asks for its two
branches), `zh-CN.js` by key prefix. Merge order: A, E, B, C, D. **v1.7** (three agents): E11; E12 after E11's
interfaces; E13 beside both. The third mode touches every `mode === 'switch' ? … : …` of today: logic.js 615 and 818
(analyse, parseNetlist), 779 (footer), 1538–1545 (simulate), 2269 (metrics), 2354 (runLevel); ui.js 954, 1243, 1384,
2753. In each the `else` means “gate”, so a level with `mode: 'analog'` that slips through is treated as gates: the
first test of E2 greps for it.

## 8. Feasibility proof

`node tools/design-v16/check.js`: **all checks passed (36 096)**.

### 8.1 Engine

| check | result |
|---|---|
| closed forms, DC | divider 1.0e-7 V; loaded divider 1.3e-9 V; diode + resistor against Lambert's W (10 Ω – 10 MΩ, 0.3 – 9 V) 4.5e-6 V; zener + resistor 4.9e-10 V; emitter follower 1.4e-11 V; level-1 NMOS, saturated and linear, 3.9e-7 V; switching point of an inverter 1.3e-8 V |
| closed forms, time | RC step 5.1e-5 V; energy of a charge 0.10 %; RC with a sine 3.5e-3 V; periods of ring and clock against steps eight times finer 0.13 % |
| Kirchhoff on the live board | 285 pictures, 2371 pins: no net is off by more than 9.0e-6 of the largest current |
| order of parts, wires, wire ends | 249 shuffles of the level circuits, 400 of random ones: the same numbers, bit by bit |
| random circuits | 5000 DC with a level's own parts: 4516 solved, 484 over 10 A, 0 unsolved. 2500 DC of any parts and values up to 12 parts: 2 unsolved, with a message. 900 + 300 in time: 1 too fast for the paper, 0 unsolved. No exception, no NaN, slowest 42 ms (64 while other jobs ran) |
| clear messages | 15 classic mistakes, each with the message of §4.6 |
| a real SPICE (ngspice-42) | 79 decks exactly as the panel shows them: accepted; DC within 4.9 mV, waveforms within 3.7 mV, periods within 0.11 %; the 11 reference decks also print their own `.PLOT`, the same 289 lines |
| the sheet | 249 sheets, 6465 marks: inside the green exactly when the row passes |
| the interface of §4.7 | every call for 94 circuits; a run has every field of today's `runLevel`, of the same kind; the board's OUT equals the sheet's number at every line (2514 places) |
| the part card | 597 cards of every circuit at three places of its test: no broken number, no hidden sign, 「超过 10 A」 instead of an astronomic current |

### 8.2 Levels

| level | lines | parts, power | par | ★★★ / pass / values | margin | closest call | wrong circuits | one run |
|---|---|---|---|---|---|---|---|---|
| can-1 分压器 | 19 | 2, 925 µW | 2 / 1 mW | 2 / 4 / 49 | 50 % | 50 % at 100k/50k (in) | 5 + 3 other builds | 0.03 ms |
| can-2 带上负载 | 13 | 2, 82 mW | 2 / 125 mW | 2 / 4 / 169 | 9 % | 9 % at 680/330 (in) | 4 + 2 other builds | 0.03 ms |
| can-3 谁高听谁的 | 19 | 2, 39.2 mW | 2 / 40 mW | 1 / 1 / 1 | 45 % | – | 5 + 0 other builds | 0.08 ms |
| can-4 稳压管 | 13 | 2, 125 mW | 2 / 130 mW | 1 / 8 / 13 | 38 % | 11 % at 220 (out) | 5 + 1 other builds | 0.05 ms |
| can-5 小电流管大电流 | 19 | 3, 253 mW | 3 / 265 mW | 4 / 12 / 13 | 15 % | 8 % at 6.8k (in) | 5 + 2 other builds | 0.07 ms |
| can-6 翻转点 | 21 | 2, 101 µW | 2 / 170 µW | 2 / 4 / 36 | 22 % | 21 % at 63u/25u (in) | 4 + 2 other builds | 0.05 ms |
| spi-1 充电要时间 | 21 | 2, 191 µW | 2 / 200 µW | 3 / 13 / 247 | 28 % | 28 % at 47k/330p (in) | 4 + 2 other builds | 0.21 ms |
| spi-2 滤掉嗡嗡声 | 41 | 2, 122 mW | 2 / 160 mW | 2 / 8 / 19 | 18 % | 4 % at 47n (out) | 5 + 2 other builds | 0.56 ms |
| spi-3 停不下来的圈 | 44 | 5, 6.09 mW | 5 / 6.5 mW | 1 / 1 / 1 | 44 % | – | 5 + 0 other builds | 9.5 ms |
| spi-4 上电复位 | 41 | 3, 610 µW | 3 / 650 µW | 5 / 23 / 247 | 59 % | 12 % at 33k/3.3n (out) | 5 + 3 other builds | 0.96 ms |
| spi-5 自己的时钟 | 44 | 4, 913 µW | 4 / 1.1 mW | 6 / 9 / 221 | 36 % | 20 % at 150k/33p (in) | 5 + 3 other builds | 4.3 ms |

★★★/pass/values: of all pairs of values in the reference's wiring, how many earn three stars, how many pass, how many
there are. Margin: how far the reference stays inside its band, in widths of the band; closest call: the value that
comes nearest to an edge, in or out. Also checked per level: the bands equal an independent spec; ≤ 41 lines; reference
needs no gmin stepping; wrong circuits use only what the player can place; palette (only parts owned by then); layout of
every circuit (parts ≥ 120 units apart, ≥ 96 from the fixed ones); tutorials bubble by bubble; netlist round trips; text
rules (CONTRACT §6); every number in a hint; time of a run.

### 8.3 Searches (`node tools/design-v16/search.js`)
Every wiring of the parts of the 零件栏 (each pin on any net; every shape at least once),
**every value of the level's lists**; in time a coarse grid first, every value where it comes near. Nothing with fewer
parts than par passes, in any level:

| level | parts | wirings / runs | passes |
|---|---|---|---|
| can-1, can-2, can-3, can-4 | ≤ 1 | 5 / 17, 5 / 29, 13 / 22, 13 / 37 | none |
| can-5 | ≤ 2 | 2726 / 6206 | none |
| can-6 | ≤ 1 | 59 / 334 | none |
| spi-1, spi-2 | ≤ 1 | 7 / 37, 11 / 41 | none |
| spi-3 | ≤ 4 | 762 / 762 | none |
| spi-4 | ≤ 2 | 76 / 1853 | none |
| spi-5 | ≤ 3 | 683 / 22 476 | none |

With exactly par's number of parts (`--par`), what else passes:

| level | wirings / runs | pass (within par power) | what they are |
|---|---|---|---|
| can-1 | 6 / 294 | 4 (2) | the divider |
| can-2 | 6 / 1014 | 4 (2) | the divider |
| can-3 | 78 / 324 | 1 (1) | the two diodes |
| can-4 | 120 / 1560 | 8 (1) | resistor and zener |
| can-5 | 262 044 / 810 384 | 20 (4) | the follower with a zener (★★★) or a divider (★★) at its base |
| can-6 | 5412 / 194 832 | 16 (8) | the inverter: four width pairs, each with D and S of a transistor either way round |
| spi-1 | 21 / 1708 | 13 (3) | R into C |
| spi-2 | 78 / 1866 | 8 (2) | diode into C |
| spi-3 | 5383 / 5383 | 3 (1) | the ring of five; two tangles at 9.8 mW (★★) |
| spi-4 | 791 / 108 135 | 25 (5) | the reference's wiring: 23; an inverter with its input on GND instead of the resistor: 2 (4.4 and 6.2 mW, ★★) |
| spi-5 | 9556 / 1 954 142 (19 min) | 29 (18) | the reference's loop: 9, listed twice (its two inner nets can be numbered either way); the same loop with CLK at the first inverter: 8; a third inverter, tied to itself, instead of the resistor: 3 (4.2 mW, ★★) |

So the parts pars are proven minima, and no odd circuit earns three stars.

### 8.4 What the proof does not cover
The board's drawing, the strip and the bar exist as mock-ups only; the timing on a real old phone is extrapolated from
CPU throttling (4×, 6×) on a shared server; how the levels *feel* needs the owner's playtest (§13).

## 9. Titles and goals (中文, final drafts)

| level | title | goal (characters) |
|---|---|---|
| can-1 | 分压器 | 电池 BAT 从 0 升到 9 V 时，OUT 始终保持在它的三分之一，这样不接灯时，9 V 就能分出 3 V。 (44) |
| can-2 | 带上负载 | OUT 后面接着一排灯。灯一盏盏点亮、电流从 0 涨到 1.2 mA 时，OUT 要一直保持在 2.6–3.4 V 之间。 (53) |
| can-3 | 谁高听谁的 | 电网 GRID 从 0 升回 9 V，电池 BAT 保持在 6 V。谁电压高就由谁供电，OUT 只比它低约 0.7 V。 (58) |
| can-4 | 稳压管 | 电池 BAT 新时 9 V、旧时 6 V。调谐板接在 OUT 上，不管电池新旧，OUT 都要留在 4.95–5.25 V 之间。 (62) |
| can-5 | 小电流管大电流 | 收音机调大音量后，放大板的电流从 5 mA 涨到 50 mA。电池是 9 V，OUT 要一直保持在 4.2–4.7 V 之间。 (59) |
| can-6 | 翻转点 | 做出一只翻转点居中的反相器。IN 不超过 2.25 V 时，OUT 至少为 4 V。IN 从 2.75 V 起，OUT 不超过 1 V。 (68) |
| spi-1 | 充电要时间 | 在 0 时刻让 IN 从 0 跳到 5 V，OUT 要慢慢爬升上去，大约 10 µs 时达到一半（2.5 V）。 (51) |
| spi-2 | 滤掉嗡嗡声 | 线圈 AC 每 10 µs 在正负 9 V 之间来回一次。从第 3 µs 起，OUT 要稳稳留在 7–8.5 V 之间。 (58) |
| spi-3 | 停不下来的圈 | 不接外部输入，让 OUT 自己一直翻转。周期为 0.45–0.55 µs，高电平至少为 4.5 V，低电平不超过 0.5 V。 (63) |
| spi-4 | 上电复位 | 通电后的前 60 µs，RST 不能低于 4.5 V。从 250 µs 起，RST 不能超过 0.5 V。 (53) |
| spi-5 | 自己的时钟 | 搭出一个时钟电路，让 CLK 自己往复翻转。周期为 12 µs（11–13 µs），高电平至少为 4.5 V，低电平不超过 0.5 V。 (68) |

No goal uses a screen position or a half-width `?` or `:`. Pin names: BAT, GRID, IN, AC, OUT, RST, CLK.

## 10. Story

The owner supplies the two complete chapters in `text/story.zh-CN.json`.
The load names, hints and goal labels follow the corresponding commissions.
The next chapter after spi-5 is 微处理器. The epilogue follows mod-5.

## 11. Hints

First three clues and the step that remains for the player. The last column is for reviewers only.

| level | 1 | 2 | 3 | the step hint 3 leaves |
|---|---|---|---|---|
| can-1 | 两只电阻从 BAT 串联到 GND，流过它们的电流是一样的。阻值更大的那一只，两端的电压也更大，也就是说电压会按阻值大小分家。 | OUT 接在两只电阻相连的地方，量到的是接 GND 那只电阻两端的电压。你可以点一下电阻换个阻值，观察铅笔线怎么移动。 | OUT 只要三分之一，剩下的电压都归接 BAT 的那只电阻。那它应该是另一只的几倍呢？比例调对了再看功耗：电阻越大，白白流过的电流就越小。 | the resistor to BAT is twice the one to GND (and both large: ★★★) |
| can-2 | 灯要从 OUT 取走电流，这股电流也得先流过接 BAT 的那只电阻。流过的电流变大了，那只电阻两端分走的电压也跟着变大，OUT 就会往下掉。 | 两只电阻的阻值越小，灯电流造成的压降就越少。保持和「分压器」相同的比例，把两只电阻一起往小调，打印纸上的铅笔线就会慢慢变平。 | 不过电阻越小，从电池直接白白流向 GND 的电流也就越大。铅笔线不用完全放平，试着从最小的阻值往回调，调到哪一档还稳稳留在绿色带子里呢？ | the largest pair that still holds the band: 680 Ω and 330 Ω (470 and 220 also earn ★★★) |
| can-3 | 二极管就像一条单行道：A 端比 K 端高出约 0.7 V 时电流才过得去，反过来就会堵死。如果把两个电源直接连到一起，它们会互相顶着造成短路。 | 先让 GRID 经过一只二极管连到 OUT，这样电网电压高的时候就对了。等电网掉到 0 时，这只二极管会自动堵住，OUT 的电也不会倒流回电网里。 | 电网停电时 OUT 跟着掉到 0，这时该由电池接班了。可要是把电池直接接在 OUT 上，就算电网再高，OUT 也会被电池按死在 6 V。电池和 OUT 之间缺了什么？ | the battery needs its own diode to OUT |
| can-4 | 稳压管要反过来接才能稳压：K 端接电压高的一头，A 端接地 GND。只要电压超过 5.1 V，它就会放一部分电流流过去，把多出来的电压牢牢压住。 | 不能把稳压管直接跨接在电池两端，前面必须串一只电阻，让电池多出来的电压都落在电阻上。输出 OUT 就接在电阻和稳压管相连的那个节点上。 | 最吃紧的情况是电池只剩 6 V 的时候：这时电阻两端只有 0.9 V 可用，而调谐板照样要吃掉 5 mA 电流。算算这只电阻最大能取多少？再大的话稳压管就没电可压了。 | R ≤ 0.9 V ÷ 5 mA: the largest step below 176 Ω is 150 Ω |
| can-5 | 放大板要吃 50 mA，全靠一只电阻硬喂太费电。三极管可以放大电流：从基极 B 进去一份小电流，集电极 C 就能放过一百份大电流，然后一起从发射极 E 流出去。 | 先用一只电阻和稳压管稳出一个 5.1 V 的参考点，但它只能出很少的电流，千万别直接接给放大板。大电流要走另一条路：集电极 C 接电池，发射极 E 接 OUT。 | 三极管导通时，发射极 E 的电压总比基极 B 低 0.7 V 左右。既然 OUT 要在 4.2–4.7 V，那基极 B 该待在几伏？接好后可以把电阻往大调，基极只需要那一小份电流。 | the base goes to the 5.1 V point between resistor and zener (then a large resistor) |
| can-6 | IN 往上升的时候，NMOS 拉低的力气越来越大，PMOS 拉高的力气越来越小，两边势均力敌的那一刻输出 OUT 就翻转了。如果两只管子一样宽，翻转点就会偏早。 | 晶体管越宽，电流力气就越大。在同样的宽度下，PMOS 的力气只有 NMOS 的五分之二：它天生吃点亏，需要靠做得更宽来补回来。 | 想让两只管子在 2.5 V 势均力敌，PMOS 该做到 NMOS 的几倍宽呢？比例对的组合有好几对；翻转瞬间两只管子会同时导通，管子越窄漏掉的电就越少。 | the PMOS 2.5 times as wide as the NMOS (and both narrow: ★★★) |
| spi-1 | 可以把电容想象成一只水桶：电流灌进去，电压才会慢慢升上来。电阻则像水管，阻值越大，流得就越慢。 | 让 IN 经过电阻通到 OUT，电容从 OUT 接到 GND。充到一半电压大约需要 0.7 × R × C 这么久，电阻和电容里随便哪一个大一倍，时间就长一倍。 | 10 kΩ 配 1 nF 时，0.7 × R × C 是 7 µs，还不到 10 µs。算算 R × C 该是多少？能凑出来的搭配有好几对，电容越小，充一次电越省。 | R × C ≈ 15 µs (10 µs ÷ 0.7), made with a small C |
| spi-2 | 线圈电压一会儿正、一会儿负。先用一只二极管，只放正的那一半过来。不过两个波峰之间没人供电，OUT 又会掉回 0。 | 波峰过去以后，得有人接着给备份板供电：电容在波峰时把电存下来，到低谷时再放出来。它应该接在二极管后面，跨接在 OUT 和 GND 之间。 | 电容掉下去的电压等于 电流 × 时间 ÷ C。备份板大概要吃 8 mA，两个波峰间隔 10 µs，OUT 最多只能掉 1.2 V，那么 C 至少要多大？太大了也会更费电。 | C ≥ 8 mA × 10 µs ÷ 1.2 V = 67 nF: 68 nF |
| spi-3 | 在「记住一位」那一关里，两只门围成圈会咬住自己的尾巴，稳定停在 0 或 1。想让回路停不下来，就得让信号绕一圈回来时，总是和原来相反。 | 一只反相器会取一次反。如果圈里有偶数只，绕一圈又变回原样，电路就安定了；如果有奇数只，绕一圈正好相反，电路就永远安定不下来。 | 每一只反相器大约耽误 50 ns。OUT 从高变低信号要绕一圈，从低变高又要绕一圈。整个来回周期要 0.5 µs，圈里应该放几只？ | five inverters: one trip round takes 250 ns, one period two trips |
| spi-4 | 刚通电的时候电容是空的，两端电压为 0 V，得过一会儿才能充满。「充电要时间」那一关里的这段充电时间差，正好可以拿来计时。 | 电容上的电压是慢慢爬升的，可是 RST 需要切换得干脆利落。让电容去推一只反相器：输入爬过 2.5 V 的时候，输出就会一下子翻到底。 | 既然通电时 RST 要高，反相器的输入就得先低后高，想想 R 和 C 谁接 VDD、谁接 GND？再按 0.7 × R × C 算一下，让翻转落在 60 和 250 µs 正中间最稳妥。 | R to VDD and C to GND (so the inverter's input starts low) |
| spi-5 | 「停不下来的圈」太快了。只用电阻和接地的电容来拖慢它，电容刚过 2.5 V，圈一翻又把它放掉了。试试把两只反相器排成一串，第二只的输出 CLK 和第一只的输入同相。 | 把一只电容从 CLK 接回第一只反相器的输入。这样 CLK 每次翻转，都会顺带把输入狠狠推过去一把，让翻转变得干脆，不会卡在半路。 | 输进来的电平被推过去以后，还得有一只电阻把它慢慢拉回来，等着下一次翻转。电阻另一头该接哪里，才能总是往反方向拉？一拍大约是 2.5 × R × C。 | the resistor's other end goes to the first inverter's output (CLK is in phase with the input, that one is not) |

`levels-v16.js` records the phrasing that would give the step away. See `tests/steps/can.js`
and `tests/steps/spi.js` for the checks against the shipped puzzles.

### Further clues and answers

#### can-1 分压器

4. 在 BAT 和 OUT 之间接一只 20 kΩ 电阻，在 OUT 和地之间接一只 10 kΩ 电阻。总阻值是 30 kΩ，10 kΩ 那只正好分到三分之一电压，电池到 9 V 时灯上刚好是 3 V。

#### can-2 带上负载

4. 在 BAT 和 OUT 之间接 680 Ω 的电阻，在 OUT 和地之间接 330 Ω 的电阻。这样把负载推到 1.2 mA 时，输出电压依然稳稳落在要求的范围里。

#### can-3 谁高听谁的

4. 放两只二极管，把它们的 A 端分别接到 GRID 和 BAT 上，再把两个 K 端都接到 OUT 上。这样哪一路电压高，哪一路就负责供电，另一只二极管会自动挡住电流回流。

#### can-4 稳压管

4. 让 BAT 先经过一只 150 Ω 电阻接到 OUT，再把稳压管反着接，K 端接 OUT，A 端接地。接好后把电池从 9 V 调到 6 V，看看输出是不是还能稳在 5 V 左右。

#### can-5 小电流管大电流

4. 先只检查稳压管有没有接反：带横杠标记的 K 脚要接基极所在的节点，A 脚接地 GND。要是接反了，基极电压连 1 V 都到不了。
5. 把负载电流调到 50 mA 再挑选阻值。这时基极大约需要 0.5 mA，电阻还得给稳压管留出一点电流。不妨算一算 3.9 V 除以 4.7 kΩ 是多少？
6. 让 BAT 经过一只 4.7 kΩ 电阻接到基极和稳压管的 K 端，稳压管的 A 端接地。再把 NPN 三极管的集电极 C 接到 BAT，发射极 E 接到 OUT，就能稳稳输出大电流。

#### can-6 翻转点

4. 把两只管子的栅极都接到 IN，两个漏极都接到 OUT。然后把输入调到 2.5 V 看看，如果这时候 OUT 已经很低了，就说明负责拉高的那一边力气还不够。
5. 不妨先选一只 10 µm 宽的 NMOS。那么 PMOS 需要选多宽，打个四折之后力气才刚好抵得上这 10 µm 呢？
6. 把 PMOS 接在 VDD 上，宽度选 25 µm；把 NMOS 接在地 GND 上，宽度选 10 µm。两个漏极一起连到 OUT，两只栅极都接到 IN，翻转点就能落在正中间。

#### spi-1 充电要时间

4. 让 IN 经过一只 47 kΩ 电阻接到 OUT，再从 OUT 接一只 330 pF 电容到地。这样看波形爬到 2.5 V 的位置，大约是在 10.8 µs。

#### spi-2 滤掉嗡嗡声

4. 把二极管的 A 端接 AC，K 端接 OUT；再在 OUT 和地之间接一只 68 nF 的电容。波峰过去之后，电容就会继续给负载供电，电压不会掉到 0。

#### spi-3 停不下来的圈

4. 绕一圈其实只翻转了一次，一个完整周期需要走完两圈，所以每一圈只能用掉 250 ns。先试着用这个时间除以一只反相器的延迟看看。
5. 把最后一只的输出接回第一只的输入。想把波形引出来看，从圈里现有的一根线上分一根给 OUT 就行，不要再额外串一只反相器。
6. 把五只 INV 首尾相连围成一个圈，再把最后一只的输出同时接到第一只的输入和 OUT。信号每走五次翻转极性就会相反，再走一圈才回到原样。

#### spi-4 上电复位

4. 电容在刚通电的一瞬还没充上电，所以让它一端接地，另一端接反相器的输入；电阻则从电源 VDD 给这个节点充电。
5. 可以先选一只 100 kΩ 的电阻。想在 155 µs 左右翻转的话，电容大约要用 155 µs 除以 70 kΩ。选数值时注意看清是不是 nF 档。
6. VDD 经 100 kΩ 电阻接 INV 输入，输入再经 2.2 nF 电容接地，输出接 RST。刚通电时输入低，RST 高。约 154 µs 后，电容充到一半，INV 翻转，RST 降下来。

#### spi-5 自己的时钟

4. 沿着这两只反相器顺着看过去。第一只的输出和它自己的输入总是想往相反方向走，正适合隔着电阻把输入慢慢拉回来。
5. 可以先选 100 pF 的电容。算一算 12 µs 除以 2.5，再除以这个电容值。看看零件档位里哪一档电阻离 48 kΩ 最近。
6. 把两只 INV 串联起来，第二只的输出接到 CLK。在第一只的输入和输出之间接一只 47 kΩ 电阻，再在第一只的输入和 CLK 之间接一只 100 pF 电容。

## 12. Risks and open questions (with recommendations)

**Owner-only** (decide before E8 merges):

| # | Question | Recommendation |
|---|---|---|
| Q1 | One release or two? | Two: v1.6 = CANCER with the whole analog engine, v1.7 = SPICE (§13) |
| Q2 | The names 「CANCER」 and 「SPICE」 in Latin letters; the first is also the word for the disease (its author wrote that this made it unpopular) | Keep: it is the program's real name, v1.4 and v1.5 already announce it, and the blurb spells it out as 「非线性电路计算机分析，不含辐射」 |
| Q3 | Goals speak of lamps, radio, coil, battery: the world of the game, without characters | Keep; when the story is written the client's job can stand on it |
| Q4 | When the briefs are written, a 41-line sheet no longer fits the desktop panel: it will scroll by the height of the brief | Then fold the brief to one line after the first visit; nothing to do now |
| Q5 | Does tier 8's processor run by itself from CLKGEN, or by the push button of tier 5? | Both: the button steps, a switch lets the clock run (appendix). Needed only in tier 8 |

**Design** (recommendation already in the design; say so if you disagree):

| # | Risk / question | Recommendation |
|---|---|---|
| R1 | The pencil line shows the answer before the test: is 「运行测试」 still an event? | Yes: marks, sound, measured lines and stars come only from the run; the live line is what makes a value a thing one sees instead of a number one guesses |
| R2 | Players slide until it fits instead of thinking | Fine for ★; ★★★ needs the thought (which way is cheaper), and the wiring is never found by sliding |
| R3 | Power as the third star in both tiers, not accuracy | Keep (§4.5) |
| R4 | The star card (★, ★★, ★★★) becomes two lines above the sheet | Needed for the 41-line sheets, and 「现在」 makes the two measures live; 「通过全部测试」 goes without saying, the result card still explains the rule |
| R5 | A transient re-run after every edit costs a whole run (≤ 20 ms on a slow phone, a runaway ≈ 0.11 s) | Debounce of §4.8; the slider itself never waits |
| R6 | 50 ns per inverter is slow for a chip and right for 1970s CMOS on a board | Keep: it lets one clock beat hold 240 gate delays, which tier 8 needs |
| R7 | Circuits with two stable states depend on the direction of the sweep | Marks, message and board all use the one stored sweep, upward as in the deck; documented in the CONTRACT |
| R8 | The game's numbers against another SPICE: 4.9 mV at worst (its tolerances, `gmin`) | Bands leave ≥ 8 % of their width around every reference; no level hangs on a millivolt |
| R9 | can-5 is the hardest wiring of the tier (three parts, six wires) | Keep: a circuit with a bipolar transistor is what CANCER was written for. If v1.6 must shrink, it is the level to leave out: nothing depends on it |
| R10 | 47 nF in spi-2 misses by 4 % of the band | Right: the hint's arithmetic says 67 nF, and the sheet shows the miss at every trough |
| R11 | Copying from a page opened as a file | Fallback in §5.10; e2e opens the built file by `file://` |

## 13. One version or two?

**Two: v1.6 「CANCER」, then v1.7 「SPICE」.**
- The risk is in the new way of playing (strip, sheet, scan bar on a phone), not in the engine. Six levels are enough
  for the owner to judge it, and what the playtest changes is changed before the second tier is built on it.
- The engine is written once: v1.6 already contains the transients (E1), so v1.7 is five level files, the time bar, the
  measured lines and the milestone: a small, safe release.
- SPICE is the name of the game. It deserves to arrive alone, not as the second half of a list.
- If one release is wanted anyway: the item table does not change; E11–E13 follow E7 without a stop, and the gate runs
  once.

## Appendix: what tier 8 「微处理器 + 汇编」 needs from here
- **CLKGEN and POR as blocks of the gate board** (`mode: 'gate'`, no inputs, no cost): CLKGEN drives CLK, POR drives RST
  for the first beats. The analog solver does not run there: tier 8 stays on v1.5's sequential engine, one gate-delay
  unit ≙ 50 ns, one beat = 240 units.
- **The budget**: the longest path from one edge to the next must fit into a beat. ACC's 31 units (1.55 µs) + ROM +
  decoder ≈ 60 units: four times inside 240. A level can make it a goal (「一拍之内要算完」) and `seqDelay` already
  measures it. That is the reward for building the clock.
- **Running**: a run mode beside the push button: ▶ lets CLKGEN step the board (some beats a second on screen, at once
  in a test), ⏸, one beat. POR resets CNT4 (today the player loads 0 by hand after power-on, seq-5).
- **From tier 5**: CNT4 (program counter), REG4 (instruction register), ACC with Z, RAM2 and a decoder; new: a ROM part
  whose words are the player's program, and a CNT4 with a reset pin (or POR on its LD with D = 0).
- **汇编**: the program as **instruction cards** (LDA n, ADD n, SUB n, AND n, OR n, STA a, JMP a, JZ a): tap to add, a
  stepper for the operand, drag to move, the listing beside them as text (typing optional, like the netlist). The value
  strip of §5.3 is the operand picker and the sheet of §5.2 the trace printer (one line per beat: PC, IR, ACC, Z), so
  both should be built without the word 「电压」 in their code.
- Levels in outline (five + three): 译码器, 取指, 执行, 跳转, boss: the processor runs a given program; then 汇编: count
  down, multiply by adding, sum two cells. The searchable measure for programs: words, then beats.

## Files
- `tools/design-v16/engine.js`: the solver of §4.2 (no dependency on the game).
- `tools/design-v16/analog.js`: parts, compile, run, stars, live board, deck and reader of §4.3–§4.7 and §6.
- `tools/design-v16/api.js`: `SPICE.analog` of §4.7 over the prototype, for the agents that build on it.
- `tools/design-v16/strings.js`: the new strings by i18n key.
- `tools/design-v16/levels-v16.js`: the eleven levels: bands, references, wrong circuits, other builds, hints,
  tutorials, facts.
- `tools/design-v16/paper.js`: the sheet of §5.2 as a drawing function.
- `tools/design-v16/check.js`: the proof of §8 (15 s). `ngspice.js`: the real SPICE for it, when one is installed
  (skipped otherwise).
- `tools/design-v16/search.js`: the searches of §8.3 (`--par`, `--grid`, `--sets`, level ids).
