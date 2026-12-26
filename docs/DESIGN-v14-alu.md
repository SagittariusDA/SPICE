# v1.4 design: tier 4 「加/乘法器与运算器」 (alu-1 … alu-7)

Status: design proposal on branch `v14-design` (from master = v1.3). Nothing in `src/` changes here. Every level
below was built and run in the shipped simulator: `node tools/design-v14/check.js` (all checks pass) and
`node tools/design-v14/search.js` (exhaustive searches for cheaper circuits). English for the engineering parts,
Chinese for anything a player reads. Player text is a draft for the level designers and the story rewrite.

## 0. The tier in one table

| # | id | title | in → out (rows) | 零件栏 | unlocks | par: parts / cost / delay |
|---|---|---|---|---|---|---|
| 1 | alu-1 | 四位加法器 | A3‥A0 B3‥B0 CIN → COUT S3‥S0 (512) | all gates, HA, FA | **ADD4** | 4 / 36 / 24 |
| 2 | alu-2 | 减法器 | A3‥A0 B3‥B0 → C D3‥D0 (256), VDD/GND on the board | all gates, HA, FA, ADD4 | **SUB4** | 5 / 40 / 13 |
| 3 | alu-3 | 比较器 | A3‥A0 B3‥B0 → GT EQ LT (256) | SUB4, NOT, AND, OR, NOR | **CMP4** | 7 / 53 / 19 |
| 4 | alu-4 | 两位乘法器 | A1 A0 B1 B0 → P3‥P0 (16) | AND, OR, XOR, HA, FA | **MUL2** | 6 / 17 / 8 |
| 5 | alu-5 | 移位相加 | A3‥A0 B1 B0 → P5‥P0 (64) | all gates, HA, FA, ADD4, MUL2 | — | 12 / 44 / 20 |
| 6 | alu-6 | 一位运算单元 | F1 F0 A B CIN → Y COUT (32) | all gates, HA, FA | **ALU1** | 5 / 25 / 12 |
| 7 | alu-7 | 四位运算器 (boss) | F1 F0 A3‥A0 B3‥B0 → C Y3‥Y0 Z (1024) | ALU1, NOT, NAND, AND, OR, NOR | **ALU4** | 7 / 110 / 49 |

12 side levels (2 per new part), all ≤ 4 inputs (§5). Engine work: ten items, the big ones are number groups on the
board and in the 真值表 (E2, E7) and long tables (E3); no bus type, no new simulation mode (§3).

## 1. History line

The tier follows the arithmetic unit from the first stored-program designs to the one-chip ALU, and stops where a
computer needs memory.

| Year | What | Where it shows up |
|---|---|---|
| 1945 | von Neumann's *First Draft of a Report on the EDVAC*: binary numbers and a separate arithmetic unit | tier intro (“算”和“记”两半) |
| 1950s | Booth's multiplication algorithm (early 1950s); carry-lookahead adders (Weinberger & Smith, 1958); early machines multiply by repeated shift-and-add, many clock steps per product | alu-4, alu-5 facts |
| 1960s | TTL 7400 family: the 7483 4-bit binary full adder (carry looked ahead inside the chip), the 7485 4-bit magnitude comparator (cascadable) | alu-1, alu-3 |
| 1970 | TI 74181: a 4-bit ALU on one chip (16 logic + 16 arithmetic functions), used in PDP-11 models and the Xerox Alto | alu-7 (see Q9: add-2's fact already names it) |
| 1971 | Intel 4004: the first commercial single-chip microprocessor, with a 4-bit ALU | alu-7 fact |
| 1975 | AMD Am2901 bit slice: a 4-bit ALU slice, chained to make 16-bit processors | alu-6 fact (our ALU1 slices) |

**Lead-in to 时序与存储器.** The ALU of alu-7 answers the instant its switches change and forgets just as fast. The
next problems need a value to stay put: multiply bigger numbers with *one* adder (shift-and-add over clock ticks:
the 1950s way of alu-5's fact), keep a running total, count. That needs a circuit that holds its own output (the
1918 Eccles–Jordan flip-flop; the gate simulator already detects such loops: `sim.warn.loop`), registers and a clock.
In the story Rewop's 全网同步日 is literally a clock for the whole grid: Δ needs one of his own. The new epilogue
ends with 「未完待续 · 下一层级：时序与存储器」.

## 2. Main levels

Each level: client and goal (Chinese, one sentence each), IO, 零件栏, unlock, par, and the step hint 3 leaves (§7).
Pars come from the reference solutions in `tools/design-v14/levels-v14.js`, run with `check.js`.

**alu-1 四位加法器** (guided tutorial level, like add-1)
- Client: LEG 仓库 — 老管理员要把两排货架的电池数合在一起报给街坊，一排最多 15 节，两位数早就不够用了。
- Goal: `计算 A + B + CIN = S：A 和 B 都是四位数（0 到 15），结果 S 有五位，COUT 是最高位进位。`
- IO: A3 A2 A1 A0 B3 B2 B1 B0 CIN → COUT S3 S2 S1 S0; groups A, B, S (= COUT S3‥S0 read as one 5-bit number).
- 零件栏: all gates, HA, FA. Unlocks ADD4. Par 4 / 36 / 24 (four FA in a ripple chain).
- Why first: nothing new in logic (add-3 already chained an adder), so the player meets the new things (switch banks,
  numbers in the 真值表, a 512-row table) on a level whose idea they know. Step: the carry chain.

**alu-2 减法器**
- Client: LEG 电池铺老板 — 老板每天要算库存减去卖出的数，可手里只有加法器。
- Goal: `计算 D = A − B。够减时 C 亮；不够减时 C 灭，D 显示借了 16 之后的差，例如 3 − 5 得到 14。`
- IO: A3‥A0 B3‥B0 → C D3 D2 D1 D0; `rails: true` (VDD = 常量 1, GND = 常量 0 in gate mode, E5).
- 零件栏: all gates, HA, FA, ADD4. Unlocks SUB4. Par 5 / 40 / 13 (ADD4 + 4 NOT, VDD → CIN, COUT → C).
- One idea: two's complement (invert, then +1). Step: the +1 goes in at CIN, from VDD. A cheaper build exists (bit 0
  from gates + 3 FA: cost 36) but it is slower (delay 20): ★★ — the ADD4 chip wins on delay, as a chip should.

**alu-3 比较器**
- Client: 接地会 — 今晚放哨的人数 A 和巡逻无人机数 B 一比，三盏灯就知道该冲、该躲还是该撤。
- Goal: `比较四位数 A 和 B：A 比 B 大时 GT 亮，相等时 EQ 亮，A 比 B 小时 LT 亮。`
- 零件栏: SUB4, NOT, AND, OR, NOR (narrow on purpose, like gate-4 without OR: with XOR and MUX a ripple comparator
  of gates costs 44, verified, and the SUB4 idea would earn one star). Unlocks CMP4. Par 7 / 53 / 19:
  LT = 非C; N = OR(OR(D3, D2), OR(D1, D0)); EQ = 非N; GT = C 且 N.
- Reuse of alu-2 plus one new idea: a zero detector (the Z flag of alu-7). Step: GT = 够减 且 差不是 0.

**alu-4 两位乘法器** (a small table on purpose: a breather between two 256-row levels)
- Client: 小伏 — 小伏要把电池摆成长方形的阵，想先算出一共几节。
- Goal: `计算 P = A × B：A1A0 和 B1B0 都是两位数（0 到 3），积 P3P2P1P0 有四位，例如 3 × 3 = 9 写成 1001。`
- 零件栏: AND, OR, XOR, HA, FA (no NAND/NOT tricks; with them the best known build is 14, the MUL2 chip cost).
  Unlocks MUL2. Par 6 / 17 / 8, **proved minimal** in this palette (search.js `mul`). The textbook array (4 AND +
  2 HA, cost 18) earns ★. Step for ★★★: the first HA's carry is already P3 (only 3 × 3 = 1001 has P3 = 1, and only
  then are all four partial products 1), so the second HA becomes one XOR.

**alu-5 移位相加**
- Client: 接地会 — 信标的新频率是基准码 A 乘上倍率 B，无人机还没学会乘法。
- Goal: `计算 P = A × B：A 是四位数（0 到 15），B 是两位数（0 到 3），积 P 有六位，例如 15 × 3 = 45 写成 101101。`
- 零件栏: all gates, HA, FA, ADD4, MUL2. No unlock (like add-3). Par 12 / 44 / 20: 8 AND (partial products),
  then per column HA, FA, FA, HA. The obvious build (8 AND + one ADD4, two inputs left open) passes with ★ (52).
- Combines alu-4 (partial products) with add-3's lesson (a column of two numbers needs an HA, not an FA). Step:
  which columns need only an HA. Heaviest wiring of the tier before the boss (32 wires).

**alu-6 一位运算单元**
- Client: Latot 档案 — 档案里夹着一张草图：一位电路，拨两个开关，就能在与、或、加、减之间换。
- Goal: `F1F0 选算法：00 A 且 B，01 A 或 B（COUT=0）；10 A+B+CIN，11 A+非B+CIN；Y 为本位，COUT 为进位。`
- 零件栏: all gates, HA, FA. Unlocks ALU1. Par 5 / 25 / 12: B' = XOR(B, F0) (gate-5s1 「翻转开关」), FA(A, B', CIN);
  logic = MAJ(A, B, F0) (F0 = 0: 与, 1: 或); Y = MUX(logic, S, F1); COUT = AND(FA.COUT, F1). The plain logic half
  (AND + OR + MUX, cost 28) earns ★. Step: MAJ with F0 as its third input.
- A 32-row table full of ideas: the hardest thinking of the tier, but on a small board.

**alu-7 四位运算器** (tier boss)
- Client: Δ — CANCER 要一颗会四种算法、还会报“结果是 0”的运算器，全网同步日前必须造好。
- Goal: `F1F0 选算法：00 与，01 或，10 加，11 减（A − B）。C 是进位，减法时 C=1 表示够减；结果是 0 时 Z 亮。`
- 零件栏: ALU1, NOT, NAND, AND, OR, NOR (no adders or MUX: the bit-slice build is the point; with ADD4 + XOR +
  MAJ + MUX a 104-cost build exists, which is the ALU4 chip's cost). Unlocks ALU4. Par 7 / 110 / 49: four ALU1
  chained, the first CIN = F0, Z = NOR(OR(Y3, Y2), OR(Y1, Y0)).
- Combines alu-1 (chain), alu-2 (+1 at CIN for subtraction), alu-3 (zero flag), alu-6. Step: the first slice's CIN is
  F0 (0 for 加, 1 for 减; harmless for 与/或).

**Why this order climbs smoothly.** One new idea per level, alternating big and small tables: scale-up of a known
idea (1) → one trick (2) → reuse + a flag (3) → new operation, tiny table (4) → two known ideas combined at scale (5)
→ selection logic, small table (6) → everything (7). The parts unlocked are each used by the next level or two
(ADD4 in 2 and 5, SUB4 in 3, MUL2 offered in 5, ALU1 in 7).

## 3. The multi-bit problem: decisions and engine work

**What the code already does (verified with `tools/design-v14/parts.js`, which adds the six parts to `SPICE.LIB` at
run time):** a gate-mode part may have any number of pins (`defGate`); `partGeom`/`chipGeom` draw it as a chip with
pins 40 units apart (ADD4 is 120 × 360 units, ALU4 120 × 400: both fit the 1000 × 600 board); simulation, delay,
cost, `toNetlist`/`parseNetlist` (round trip of every reference passes), `autoPlace` and the result card need no change;
`runLevel` already checks every row; gate mode with `rails: true` already simulates VDD = 1 and GND = 0.

**Decisions.**
1. **No buses.** Every net stays one bit; a "number" is a view (`groups`). Multi-bit parts are ordinary chips. A bus
   type would touch the wire model, netlist syntax, parser and simulator, and would hide exactly what these puzzles
   are about: which bit goes to which pin (shifting = wiring one pin over, alu-1s2 and alu-5).
2. **Board stays 1000 × 600.** Switches of one number sit in a bank at a 40-unit pitch (the chip pin pitch, so a
   4-bit number runs straight into a chip); lamps at ≥ 60 (a lamp is 42 tall). Ten switches fit (alu-7: y 50 … 490).
   On a 390 × 844 phone the existing close-up (`focusParts`, pins 40 apart → 20–24 px) should apply unchanged
   (to confirm in the browser with E7).
3. **真值表 by numbers.** With groups the table shows one column per number in decimal (A 9, B 7, CIN 1 | S 17) and the
   bits on demand; a phone cannot fit 9 + 5 + 5 bit columns. Tapping a row still sets every switch (the mouse-only way
   to dial a 4-bit number).
4. **Check every row, show 16.** Long tables (> 32 rows) show `showRows` (≤ 16 rows the designer picks: carries,
   borrows, equal numbers…) and one summary row 「其余 496 行」. 「运行测试」 animates the shown rows in today's pacing
   (16 rows: 75 ms each, card at 1.25 s) and `runLevel` checks all of them. **Sampling would not be honest:** alu-7's
   wrong circuit 「Z 少看了一位」 fails 62 of 1024 rows and none of its 16 shown rows; alu-3's 「GT 直接接了 C」 fails
   only the 16 rows where A = B. A failing hidden row is added to the table and the run stops on it.
5. **Time.** `runLevel` in Node: 512 rows 47–65 ms, 1024 rows 150–165 ms (about 150 µs a row; half of it is
   `analyse`, redone for every row). The pacing clock starts at the press, so this time is inside the 2 s; E4 halves it
   for slow phones.
6. **Constants** (alu-2 and 5 side levels need a fixed 1 or 0): gate-mode `rails: true`. Players know VDD/GND from
   the 晶体管 tier and the VDD tooltip says 「永远是强 1」. Open chip inputs read 0 (already true, with a warning).
7. **Netlist** stays one `X` line per part (`X1 A3 A2 A1 A0 B3 B2 B1 B0 CIN COUT S3 S2 S1 S0 ADD4`; the longest line of any
   reference is 53 characters, it wraps on a phone as today); the header names the pin order of each chip type used (E8).

**Work items** (each can be picked up alone; files in brackets).

| # | Item | Files |
|---|---|---|
| E1 | Six parts in `LIB` with `defGate`: pins, eval, cost/delay, `desc` exactly as `tools/design-v14/parts.js` (numbers = cheapest flat NAND build, the rule HA 5/3 and FA 9/6 follow; `nand.js` checks them). Editor draws them as chips already; check the 400-unit ALU4 and pin labels such as COUT. | `src/logic.js`, `tests/logic.test.js` (geometry table) |
| E2 | `level.groups = [{ name, bits, labels? }]`: 真值表 columns per group in decimal with a 「按位 / 按数」 toggle; live chip `A=9 B=7 → S=16`; `labels` names values (alu-7's F: 与 或 加 减). Ungrouped signals show as today. | `src/ui.js` (truth table build, `renderTruth`, `renderLiveChip`), `src/styles/truth.css`, `src/i18n/zh-CN.js` |
| E3 | Long tables: `level.showRows` (≤ 16). Table renders only those rows plus a summary row; the run animates them, then marks the summary 「其余 n 行全部通过」; on a hidden failure that row is inserted and the run stops there. `renderTruth` must not touch 1024 rows. CONTRACT §5/§11 text. | `src/ui.js` (`runInner`, `runShowRow`, table), `docs/CONTRACT.md`, `tests/e2e-<bigtable>.js` (verdict ≤ 2 s on alu-7) |
| E4 | `runLevel`: analyse the circuit once and simulate every row on that analysis (today `simulate` re-analyses per row: 75 of 150 ms on alu-7). | `src/logic.js`, perf test in `tests/logic.test.js` |
| E5 | Gate-mode rails: today a GND wire prints as net `0`, which `parseNetlist` reads as “unconnected” in gate mode, so a 网表 round trip drops it (verified). On gate levels with rails: GND net = `0` and parses to GND; undriven input-only nets print `NC<k>`; header comment `* vdd = 常量 1，0 = 常量 0`. Check rail drawing and `autoPlace`'s rail band with tall chips. | `src/logic.js` (`analyse` naming, `parseNetlist`, `toNetlist`), `src/editor.js`, i18n |
| E6 | Open chip inputs: one warning per part 「X1 有 5 个输入没接，按 0 处理」 instead of one per pin (side levels leave up to 5 open by design). | `src/logic.js` (`simGate`), i18n |
| E7 | Switch banks and lamp groups on the board: a bracket with the group's name and decimal value; IN hit boxes shrink to the pitch when neighbours are closer than 44 units. | `src/editor.js` (`_drawIn`, new group layer, hit test) |
| E8 | Netlist header: one comment per chip type used, `* ADD4: A3 A2 A1 A0 B3 B2 B1 B0 CIN → COUT S3 S2 S1 S0`. Optional later: a read-only 「零件库」 view with `.SUBCKT ADD4 … .ENDS` built from the unlocking level's reference (hierarchical SPICE). | `src/logic.js` (`toNetlist`), i18n; optional `src/ui.js` |
| E9 | Tier plumbing: tier `alu` (mode gate; display name, Q1), level prefix `alu`, story keys, epilogue move and new last line 「未完待续 · 下一层级：时序与存储器」, version 1.4.0. Counts on the end card and title come from data already (no 16/48 constants in `ui.js`). | `src/story.js`, `src/textpack.js` (`TIER_KEYS`, `LEVEL_PREFIXES`, `PART_OF_TIER`, `LAST_EPILOGUE_LINE`), `src/logic.js` (`TIER_NAMES`), `text/story.zh-CN.json`, new `text/side-alu.json`, `tools/i18n*.js` export, tests that list tiers or ids (`levels.test.js`, `side.test.js`, `prompt.test.js` regexes, `textpack.test.js`, `e2e*.js`) |
| E10 | Level data and tests: `src/levels/alu-*.js` from `levels-v14.js`; `tests/steps/alu.js` (hint steps, §7), `tests/side-alu.test.js`, SPEC/PAR rows in `levels.test.js`; alu-1 in the guided-tutorial list. | level designers |

## 4. Feasibility proof

`node tools/design-v14/check.js` builds every level of this document (main and side) and runs it in the shipped
`src/logic.js`. Checks: tests equal an independent arithmetic spec; the reference passes with ★★★; every wrong
circuit fails; extra builds earn the stars the hints promise; each unlocked part's eval equals its level and its
LIB numbers equal its NAND build; parts are on the board, 20+ units from each other and from switches and lamps;
the netlist round trip passes; hints ≤ 100 characters, no 答案, no screen-position words, `=` spacing. Result: **all
checks pass.**

| Level | rows | ref passes | par parts/cost/delay | wires | wrong circuits fail | other builds (stars) | runLevel |
|---|---|---|---|---|---|---|---|
| alu-1 | 512 | yes | 4 / 36 / 24 | 17 | 4 / 4 | — | ~50 ms |
| alu-2 | 256 | yes | 5 / 40 / 13 | 18 | 3 / 3 | gates + 3 FA: 36 / 20 → ★★ | ~30 ms |
| alu-3 | 256 | yes | 7 / 53 / 19 | 21 | 3 / 3 | gate ripple comparator if XOR/MUX were offered: 44 / 17 | ~25 ms |
| alu-4 | 16 | yes | 6 / 17 / 8 | 16 | 3 / 3 | textbook 4 AND + 2 HA: 18 → ★ | 1 ms |
| alu-5 | 64 | yes | 12 / 44 / 20 | 32 | 3 / 3 | 8 AND + ADD4: 52 → ★ | 9 ms |
| alu-6 | 32 | yes | 5 / 25 / 12 | 15 | 3 / 3 | AND + OR + MUX: 28 → ★ | 3 ms |
| alu-7 | 1024 | yes | 7 / 110 / 49 | 32 | 4 / 4 | — | ~155 ms |

**Searches** (`node tools/design-v14/search.js <name>`): canonical-order exhaustive search over truth vectors with
iterative deepening on cost, so a result of cost c means nothing cheaper exists in that palette.

| Question | Result |
|---|---|
| `fa`: one adder bit cheaper than FA (9)? NAND only, and every LIB part of cost c is a c-NAND build, so this covers every palette | none with ≤ 8 NANDs (the 9-NAND FA is found at 9): alu-1's 36 is optimal per bit |
| `mul`: alu-4 in its palette | 17 is the minimum (AND ×4, HA, XOR) — the reference; nothing at 16 or less |
| `cmp`: alu-3's flag logic after SUB4 (inputs C D3‥D0), palette NOT AND OR NOR | 13 is the minimum (NOT C; OR, OR, OR; NOT; AND) — the reference; nothing at 12 (11 min, 227 M states) |
| `zeroN`: alu-7's zero flag Z, NAND only (covers every palette) | nothing with ≤ 8 NANDs (5.4 min); cost 9 was not run to completion (stopped after 10 min, ~10× per step). The reference uses 10 (OR, OR, NOR) |
| `alu1`: ALU slice, every gate + HA + FA, ≤ 5 parts | **not settled**: nothing at cost ≤ 8 after 5 min; each step costs ~5× the last, so 25 is out of reach. ALU1's 25 is the cheapest build we know, not a proven minimum |

What this means: alu-1 (36, per bit), alu-3 (53 given SUB4 is used) and alu-4 (17) have proven pars. alu-2's par is
beatable on purpose (gates + 3 FA = 36 → ★★, written into its hints). For alu-5, alu-6 and alu-7 the par is the
reference build and a cheaper one may exist; recommendation (Q4): ship as is and lower par if a player or the
implementer finds one, as the earlier tiers did. Running the slow ones: `node tools/design-v14/search.js cmp`
(~11 min), `zero` / `zeroN` / `alu1` (stop when the per-cost progress lines are enough). With no argument it runs
only the quick ones (`fa`, `mul`, about 1.5 min together).

**Parts** (`node tools/design-v14/nand.js`): every existing gate's LIB cost/delay equals its NAND build (NAND 1/1 …
FA 9/6), which fixes the rule for the new ones:

| Part | Pins (SPICE order) | cost / delay | cheapest build we know | unlocked by |
|---|---|---|---|---|
| ADD4 | A3 A2 A1 A0 B3 B2 B1 B0 CIN → COUT S3 S2 S1 S0 | 36 / 12 | 4 FA | alu-1 |
| SUB4 | A3‥A0 B3‥B0 → C D3 D2 D1 D0 | 40 / 13 | ADD4 + 4 NOT, CIN = 1 | alu-2 |
| CMP4 | A3‥A0 B3‥B0 → GT EQ LT | 44 / 14 | gate ripple comparator (XOR, MUX chain) | alu-3 (whose palette builds 53) |
| MUL2 | A1 A0 B1 B0 → P3 P2 P1 P0 | 14 / 4 | P0 = 非(A0 与非 B0), P1 = XOR of two NANDs, P2/P3 from A1B1 | alu-4 (palette builds 17) |
| ALU1 | F1 F0 A B CIN → Y COUT | 25 / 11 | XOR, FA, MAJ, MUX, AND | alu-6 |
| ALU4 | F1 F0 A3‥A0 B3‥B0 → C Y3 Y2 Y1 Y0 Z | 104 / 22 | 4 XOR + ADD4 + 4 MAJ + 4 MUX + AND + zero detector | alu-7 (whose palette builds 110) |

A chip cheaper than the level that unlocks it follows the FA precedent (FA 9 vs add-2's par 13).

## 5. Side levels (CONTRACT §13 format; data and hints in `levels-v14.js`, all pass `check.js`)

Every palette holds only parts owned after the home level, the practice part plus one distractor that cannot build a
cheaper answer. Five are “meet the part” s1 levels where nothing is left to choose (hint exceptions, like add-1s1).

| id | title | client | brief (draft) | goal | 零件栏 | par | practises |
|---|---|---|---|---|---|---|---|
| alu-1s1 | 大材小用 | 小伏 | 小伏只有两位数要加，手边却是新到的 ADD4。大芯片干小活也行：用不上的引脚空着就当 0。 | 用 ADD4 算两位数相加：A1A0 + B1B0 = S2S1S0。没接线的输入按 0 算。 | ADD4, NOT | 1 / 36 / 12 | meet ADD4; open inputs read 0; the third bit comes from S2, not COUT (exception) |
| alu-1s2 | 乘以三 | LEG 仓库 | 新到的电池一箱 3 节。老管理员报出箱数 A，想马上知道一共几节。 | P = 3 × A：A 是四位数（0 到 15），积 P 有六位。例：3 × 5 = 15，写成 001111。 | ADD4, AND | 1 / 36 / 12 | ×2 is wiring one pin over (shift), the bridge to alu-5 |
| alu-2s1 | 倒计时 | 接地会 | 集合倒计时牌每过一刻减 1，减到 0 再减，就该翻回 15 重新数了。 | D = A − 1。A 是四位数；A 为 0 时不够减，C 灭，D 绕回 15（1111）。 | SUB4, OR (rails) | 1 / 40 / 13 | meet SUB4; a fixed operand from VDD; 0 − 1 wraps (exception) |
| alu-2s2 | 不赊账 | LEG 电池铺老板 | 老板从不赊账：钱不够，就记 0，绝不记成负数。 | Y = A − B，不够减就记 0。A1A0、B1B0 都是两位数。例：3 − 1 得 2；1 − 3 得 0。 | SUB4, AND, OR | 3 / 44 / 15 | C as an enable: AND each bit with C (the COUT gate of alu-6) |
| alu-3s1 | 比身高 | 小伏 | 小伏和邻居家的孩子比谁攒的电池多，两人都不超过 3 节。 | 比较两位数 A1A0 和 B1B0：A 大 GT 亮，一样大 EQ 亮，A 小 LT 亮。 | CMP4, ADD4 | 1 / 44 / 14 | meet CMP4 (exception) |
| alu-3s2 | 及格线 | 接地会 | 接地会考新人，满分 15，不低于 6 分才算过。 | 分数 A 是四位数（0 到 15）。A 不低于 6 分时 OK 亮。 | CMP4, NOT (rails) | 2 / 45 / 15 | a constant operand; “≥” is 非 LT |
| alu-4s1 | 平方 | 小伏 | 小伏的电池阵摆成正方形，边长 A，一共几节？ | P = A × A：A1A0 是两位数，平方 P3P2P1P0 有四位。例：3 × 3 = 9，写成 1001。 | MUL2, HA | 1 / 14 / 4 | meet MUL2; one switch feeds two pins (exception) |
| alu-4s2 | 报批 | LEG 仓库 | 仓库划地块放电池：面积不小于 4 要报批，面积是单数还得单独登记。 | 地块长 A1A0、宽 B1B0。面积 A × B 不小于 4 时 BIG 亮；面积是单数时 ODD 亮。 | MUL2, OR | 2 / 17 / 6 | reading a product's bits |
| alu-6s1 | 四种算法 | 小伏 | 小伏拿到第一片 ALU1，挨个试它的四种算法。 | 把 ALU1 接上：F1F0 = 00 与，01 或，10 加，11 加非B。没接的 CIN 按 0 算。 | ALU1, OR | 1 / 25 / 11 | meet ALU1 and its op codes (exception) |
| alu-6s2 | 两片拼一起 | Latot 档案 | 档案草图的背面写着：一片管一位，两片就能算两位。 | 用 ALU1 做两位加法：A1A0 + B1B0 = C S1 S0（C 是进位）。 | ALU1, OR (rails) | 2 / 50 / 22 | chain slices; fix an op code with VDD |
| alu-7s1 | 对暗号 | 接地会 | 两个人报出的两位暗号一样，才放进门。 | 两位暗号 A1A0、B1B0 一样时 EQ 亮。 | ALU4, OR (rails) | 1 / 104 / 22 | the Z flag after a subtraction |
| alu-7s2 | 相反数 | Δ | Δ 要给 CANCER 备一张负数表：−1、−2…在四位里各写成什么。 | N = −A：A 是四位数，N 是 0 − A 的四位补码。例：A=1 时 N=1111，A=0 时 N=0000。 | ALU4, AND (rails) | 1 / 104 / 22 | 0 − A in SUB mode: two's complement negatives |

No spoilers: alu-1s2 computes 3A (not alu-5's A × B); alu-2s2's palette cannot build alu-3 (no inverter); alu-6s2
chains slices for 加 only, so alu-7's step (CIN = F0) stays untold. Facts (optional for side levels): e.g. alu-1s2
「二进制里乘 2，就像十进制里乘 10：整排往左挪一位，末尾补 0。」, alu-2s1 「补码里，1111 就是 −1。」

## 6. Story beats (中文)

**位置。** 现在的尾声（Rewop 广播“地下那位老朋友”、小伏翻出 CANCER、Δ：“得先有台能算会记的机器。下回先做乘法和运算器。”）
挪到半加器层级的收尾 `tiers.adder.outro` 的后半段，去掉「未完待续」那一行：新玩家在 add-3 之后照常看到它；v1.3 的老玩家已经
看过尾声，也已标记看过 `tier:adder:outro`，不会重放。本层级从 `tiers.alu.intro` 开始，新的尾声放在 alu-7 之后。

**新人物、新地点。** 不加会说话的新角色（新角色要立绘、颜色和代码里的键）。委托人沿用并加深：LEG 仓库老管理员、LEG 电池铺老板
（支线 add-1s2 出现过）、接地会。新地点：**接地会的放哨屋顶**（比较器、信标）、**电池铺柜台**（减法）。贯穿线：Rewop 宣布全网同步日的
倒计时，每过一关近一点；Latot 的批注从“数数”走到“算术”。

**层级开场 `tiers.alu.intro`**（第四层级 · 运算器：会算的那一半）：小伏急着启动 CANCER；Δ 说先造“会算”的一半，“会记”的下回再说。
Latot 批注定下本层级的做法。
- latot：（档案批注）先把一位做对，再照着抄四遍。
- delta：CANCER 要一台会算会记的机器。先造会算的那一半。

**alu-1 四位加法器**（LEG 仓库）。回收队按“架”收电池，老管理员要把两排货架的数合起来报给街坊。两位加法器不够用了：一架就有十三节。
Δ 让小伏照着 add-3 的办法，一位一位往上抄。
- xiaofu：两位不够用啦！光这一架就有十三节。
- delta：那就四位。每一位都一样，进位一路往上递。

**alu-2 减法器**（LEG 电池铺老板）。老板每天要算“库存减卖出”，可手里只有加法器。Δ 的办法：把减数翻个面再加一。为什么重要：
Rewop 的回收队按“配额”扣电池，扣多了要能看出来。
- xiaofu：翻面？电池又不是煎饼。
- delta：每一位都翻过来，再补个 1。减法就成了加法。

**alu-3 比较器**（接地会）。放哨的人在屋顶上数无人机：人比无人机多就冲，一样多就躲，少了就撤。三盏灯，一眼就懂。
- xiaofu：红灯撤，黄灯躲，绿灯冲！
- delta：减一下就知道谁多。差是 0，就是一样多。

**alu-4 两位乘法器**（小伏）。小伏把电池摆成长方形的阵，一行一行地数，数到一半就乱了。Δ：乘法就是错位相加。
- xiaofu：三行三列，我数出来十个。
- delta：九个。一位乘一位，就是个与门。

**alu-5 移位相加**（接地会）。上回的“基准码加偏移码”被无人机摸透了，接地会改成“基准码乘倍率”。只要会挪位和相加就能算。
Rewop 广播：全网同步日定了日子。
- delta：乘 2 不花一个零件，整排往高位挪一格。
- rewop：（广播）全网同步日定在下个月初一。请各位提前给座椅充好电。

**alu-6 一位运算单元**（Latot 档案）。档案里夹着一张草图：一位电路，拨两个开关就能在与、或、加、减之间换。Δ 认出这是“运算器”的
一片。小伏给四种算法起外号。
- latot：（草图批注）一位做全，拼起来就是整台。
- xiaofu：00 是“都要”，01 是“有就行”，10 是“加”，11 是“减”！

**alu-7 四位运算器**（Δ，层级 boss）。CANCER 的第一段程序就要用一台会四种算法、还会报“结果是 0”的运算器。四片拼起来，第一片的
进位要会“看”算法。过关后：机器算出 5 − 3 = 2，小伏一拨开关，答案就没了。它算得飞快，可一松手就忘。
- delta：四片并排，一片一位。最低那片的进位，让算法自己去管。
- xiaofu：（过关后）刚算出来的 2 呢？我一动开关就没了！

**新尾声**（alu-7 之后）：Rewop 广播全城的“同步钟”开始走字；Δ 意识到他靠一只钟让全城同步，自己也要一只钟和会记数的电路；
Latot 批注点题“记事”。
- rewop：（广播）听见了吗？全城的钟今天起一起走。同步日那天，谁都不会掉队。
- latot：（批注）记事，要靠一个会咬住自己尾巴的回路。
- narrator：未完待续 · 下一层级：时序与存储器

**史实注（`fact`，草稿）。**
- alu-1：1960 年代的 TTL 芯片 7483 把四位全加器装进了一颗芯片，芯片里的进位不是一级级慢慢传，而是抄近路提前算好。
- alu-2：补码让减法也走加法器：几乎所有现代处理器都用补码表示负数。
- alu-3：74 系列里的 7485 是四位比较器，还留了级联引脚：几片串起来，就能比更长的数。
- alu-4：二进制的乘法表只有一行：1 × 1 = 1。安德鲁·布斯在 1950 年代初想出的“布斯算法”，让乘法少做很多次加法。
- alu-5：早期的计算机大多没有乘法电路：乘一次，要一遍遍“移位再相加”，花好多个节拍。
- alu-6：把运算器切成一片一片再拼起来，叫“位片”设计。1975 年 AMD 的 Am2901 就是一片四位的位片。
- alu-7：1971 年的 Intel 4004 是第一款商用单片微处理器，它的运算器也只有四位宽。

## 7. Hints (中文; each ≤ 100 characters, checked by `check.js`)

Each main level names the step hint 3 leaves; it is printed in no hint, goal, brief, tutorial (except the guided
alu-1) or the previous level's pass card. Hint 3 is still a strong nudge.

**alu-1** — step: the carry chain (each FA's COUT into the next FA's CIN, the last COUT to the lamp).
1. 列竖式，从最低位算起：每一位把 A、B 和低位送来的进位加起来，写下本位，进位交给高一位。
2. 每一位都要加三个数，所以用 FA。最低位的 FA 接 A0、B0 和开关 CIN，本位 S 接灯 S0；后面三位照样各放一个 FA。
3. 四个 FA 就能拿三颗星，不过接完之后它们还在各算各的。把开关拨成 7 + 1 试试：最低位产生的那个进位 1，应该一路送到哪里去？

Tutorial (guided, draft; the bubbles dictate the answer as add-1's do):
「这一关的开关四个一组：A3A2A1A0 是一个四位数 A，B 也一样。」(target null) → 「真值表把每组读成一个数。表有 512 行，这里摆出
16 行；「运行测试」会把 512 行全查一遍。点一行，开关就拨成那一行。」(truth) → 「先在最低位放一个全加器 FA。」(palette:FA) → three wires
A0, B0, CIN → 「把 FA 的本位输出 S 接到灯 S0 上。」 → 「再放第二个 FA，用来处理第二位 A1 和 B1。」 → 「把低位 FA 的 COUT 接到它的 CIN：进位往上走。」 →
「剩下两位照做，最高位的 COUT 接灯 COUT。」(next) → 「点「运行测试」。」(run).

**alu-2** — step: VDD → ADD4's CIN (the +1). No tutorial (rails are on the board; the VDD tooltip says 永远是强 1).
1. 减去 B，其实就相当于加上 B 的“相反数”。在四位数里只看低四位的话，−1 写成 1111，因为 1111 + 1 = 10000，低四位正好是 0。
2. 把 B 的四位各自取反（用 4 个 NOT），再和 A 一起送进 ADD4，输出 S 接 D，COUT 接 C。接好后拨成 5 − 3 试试看，D 算出来是几？
3. 是不是刚好差了 1？把每一位取反得到的其实是 −B − 1，还得再补上一个 1。这个 1 该从哪里来，又从 ADD4 的哪个引脚进去呢？5 个零件就能拿三颗星。

**alu-3** — step: GT = C 且 “差不是 0” (one AND).
1. 想比较两个数的大小，可以先做一次减法：看 A − B 够不够减、差是不是 0，就能分出三种情况。SUB4 的 C 已经告诉我们够不够减了。
2. 不够减就说明 A 比 B 小，所以 LT 就是 C 取反。差的四位里只要有一个是 1，差就不是 0：可以用或门把 D3、D2、D1、D0 合起来得到这个信号。
3. 把“差不是 0”取反就是 EQ。而 GT 必须同时满足两个条件：是哪两个条件，又该用什么门把它们合起来？只用 7 个零件就能拿三颗星。

**alu-4** — step: the first HA's carry is P3; P2 = A1B1 异或 that carry.
1. 像列竖式做乘法一样：先写下 A × B0 这一行，再把 A × B1 往左错开一位写下一行，然后两行相加。一位乘一位只有 1 × 1 = 1，这正好就是与门。
2. 用 4 个与门算出 A0B0、A1B0、A0B1、A1B1。最低位 P0 直接就是 A0B0；中间那一列是 A1B0 + A0B1，用一个 HA 相加，本位接 P1，进位送去高一列。
3. 高一列再用一个 HA 加上 A1B1 能过关，只有一颗星。三颗星：P3 只在哪一行是 1？那一行里，第一个 HA 的进位是几？

**alu-5** — step: HA for the two-number columns (P1, P4), FA for the three-number ones (P2, P3).
1. 依然可以像列竖式那样算：A × B0 写一行，A × B1 往左错开一位写下一行，然后两行对齐相加。每个部分积用一个与门，一共需要 8 个与门。
2. 最低位 P0 只有 A0B0 一个数。剩下每一列，都要把这一列的部分积和低一列送来的进位加起来，产生的进位再往高一列送。
3. 两行部分积塞进一个 ADD4 也能过关，只有一颗星。数一数每一列要加几个数：两个数用什么，三个数又用什么？

**alu-6** — step: MAJ(A, B, F0) is the whole logic half.
1. 可以分成两半来做：F1=1 是算术运算，交给 FA 处理；F1=0 是逻辑运算，算出“与”和“或”。最后再用一个 MUX 按 F1 的值挑出 Y。
2. 减法要把 B 取反，而且只在 F0=1 时取反：「翻转开关」那一关见过这一招。逻辑那两种 COUT 要是 0，F1 管得住它。
3. 与门、或门再加一个 MUX 能过关，只有一颗星。三颗星：逻辑那一半，有一个三输入的零件，接上 F0 就能一个顶三个。

**alu-7** — step: the first slice's CIN = switch F0.
1. 把四片 ALU1 并排摆好，一片负责一位，做法和四位加法器里的四个 FA 一样：每一片都接同一组 F1、F0，进位一片片往高位传。
2. 做加法时最低位的 CIN 必须是 0，做减法时必须是 1，因为 A − B = A + 非B + 1。灯 Z 要在四位 Y 全是 0 时亮，可以先用或门合起来再取反。
3. 如果最低位的 CIN 空着没接，做减法的每一行就都会少 1。它必须在减法时为 1、加法时为 0：对照一下四种算法的 F1F0，开关里其实有现成的。

## 8. Risks and open questions (with recommendations)

| # | Question | Recommendation |
|---|---|---|
| Q1 | Tier name: 「加/乘法器与运算器」 is long for the level header, the 网表 comment and the level list. | Display name **运算器** (`TIERS[].name`), era 1945 — 1975; the full phrase stays in the v1.3 teaser line players already saw. |
| Q2 | Where does today's epilogue go? | Move it into `tiers.adder.outro` (it plays after add-3, as now; v1.3 players don't see it twice); new epilogue after alu-7 (§6); `LAST_EPILOGUE_LINE` → 时序与存储器. |
| Q3 | Narrow palettes (alu-3, alu-4, alu-7) like gate-4's? | Yes. Without them the intended idea earns one star (alu-3: gate comparator 44 < 53; alu-7: ADD4/XOR/MAJ/MUX 104 < 110). Give each a story reason (控制盒只插得下…). |
| Q4 | Pars that an expert can beat (alu-2: 36 but slower; alu-5: inverted-logic NAND tricks likely ~42). | Keep: stars compare with ≤ par, nothing breaks; the pars are what hint 3 can lead to. |
| Q5 | Constants: gate-mode rails or new 常量 parts? | Rails (E5): zero new parts, players know VDD/GND; fix the GND round trip first. |
| Q6 | 16 shown rows of 1024: will players trust it? | Yes with E3's summary row (「其余 1008 行：全部通过」) and the hidden failing row shown when there is one. Never sample. |
| Q7 | Wiring load on phones: alu-5 and alu-7 have 32 wires. | Acceptable for the last levels (add-3 had 8, gate levels ~10); E7's banks keep wires straight. Playtest alu-5 on 390 × 844 first; fallback: lock the 8 partial-product ANDs in place (wired by the player). |
| Q8 | Open inputs: today one warning per pin on the live chip. | E6 (one line per part). Do not silence it: on main levels an open input is usually a mistake. |
| Q9 | add-2's fact already names the 74181. | Move the 74181 to alu-7's fact and give add-2 a new one (or keep alu-7's 4004 fact as drafted). |
| Q10 | ALU operations: 74181 has 32; we have 4 (与 或 加 减) + flags C, Z. | Keep four: 1024 rows is already the largest table; 减 makes the CIN = F0 step; Z joins alu-3 to the boss. XOR stays a gate. |
| Q11 | A new speaking character? | Not in v1.4 (portrait, colour, code keys); deepen the recurring clients. Revisit for 时序与存储器. |
| Q12 | Slow phones on alu-7: `runLevel` ~150 ms in Node, maybe 3–5× on a low-end phone. | E4 before E3; add a browser timing test on alu-7 (verdict ≤ 2 s at 4× CPU throttle). |
| Q13 | Hint steps of alu-1 (carry chain) and alu-2 (VDD → CIN) are close to “lookups” (FA/ADD4 tooltips name CIN). | Keep them under the standard (the hints don't print the wiring; add-3 set the precedent); if the regression test can't express it, list alu-1 as a guided exception like the s1 levels. |
| Q14 | alu-5 unlocks nothing (a 4 × 2 multiplier part has no later use). | Keep, as add-3 does; the transition after alu-5 is the plain fade. After alu-3 the 零件栏 of alu-4 has no CMP4: the transition lands on a badge (the gate-3 → gate-4 case). |

## Files

- `tools/design-v14/parts.js` — the six proposed parts (pins, eval, cost/delay, tooltip text); `install(SPICE)`.
- `tools/design-v14/nand.js` — flat NAND builds of every gate-mode part; prints LIB vs build cost/delay.
- `tools/design-v14/levels-v14.js` — all 7 main and 12 side levels as level data (with `groups`, `showRows`, hints).
- `tools/design-v14/check.js` — the feasibility run above (exit 1 on a failure).
- `tools/design-v14/search.js` — exhaustive cheaper-circuit searches (`fa`, `mul`, `cmp`, `zero`, `zeroN`, `cmpN`, `alu1`); progress per cost goes to stderr.
