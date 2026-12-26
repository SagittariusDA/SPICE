# v1.5 design: tier 5 「时序与存储器」 (seq-1 … seq-7)

This document records the original v1.5 design and the v2.1 fixtures. Tier 5 has seven main levels.
The delivered step lists, prompts and scoring below follow `src/levels/seq-*.js`.
Recheck with `node tools/design-v15/check.js` and `node --test tests/seq-steps.test.js`.
The prototype search in `tools/design-v15/search.js` explores cheaper circuits.

**As built** (items E9, E10): the tables, goals and hints below are the ones in the game. Building and playing the
levels changed the step lists of seq-4 … seq-7, most boards, five goals and three hints; §2.9 lists every change and
why. `tools/design-v15/levels-v15.js` and `src/levels/seq-*.js` are compared field by field by
`tests/seq-steps.test.js`.

## 0. The tier in one table

| # | id | title | in → out (steps) | 零件栏 | unlocks | par: parts / cost / delay |
|---|---|---|---|---|---|---|
| 1 | seq-1 | 记住一位 (guided) | S R → Q QN (13) | NOR, OR, NOT | **SR** | 2 / 8 / 6 |
| 2 | seq-2 | 门控锁存器 | D E → Q (16) | SR, AND, OR, NOT, NOR | **DLATCH** | 4 / 9 / 6 |
| 3 | seq-3 | 主从触发器 | D CLK → Q (16; 4 rising edges) | DLATCH, SR, NOT, AND, OR, NOR | **DFF** | 3 / 9 / 9 |
| 4 | seq-4 | 四位寄存器 | D3‥D0 LD CLK → Q3‥Q0 (25; 7) | DFF, MUX, AND, OR, NOT | **REG4** | 8 / 48 / 9 |
| 5 | seq-5 | 四位计数器 | D3‥D0 LD CLK → Q3‥Q0 (32; 12), VDD/GND | REG4, ADD4, HA, XOR, NOT, AND, OR, MUX | **CNT4** | 9 / 76 / 18 |
| 6 | seq-6 | 两格存储器 | A DI3‥DI0 WE CLK → DO3‥DO0 (31; 9) | REG4, MUX, AND, OR, NOT, NOR | **RAM2** | 9 / 111 / 9 |
| 7 | seq-7 | 累加器 (boss) | F1 F0 B3‥B0 LD EN CLK → Q3‥Q0 Z (32; 11) | ALU4, REG4, MUX, OR, NOR, NOT | **ACC** | 10 / 178 / 31 |

Tier id `seq`, level prefix `seq`, display name 「时序与存储器」 (the name the v1.4 ending promises), years
「1918 — 1970 年」. Each level unlocks the part the next ones use, and the tier ends on exactly the parts tier 8
(微处理器 + 汇编) needs: **REG4** (registers, instruction register), **CNT4** (program counter), **RAM2** (memory,
widened later), **ACC** (accumulator = REG4 + ALU4 with load and a zero flag). Engine work: ten items (§3.10); the
big ones are the sequential engine (E1), the board's clock button and live state (E5) and the step table (E6).

## 1. History line (verified dates)

The tier follows memory from the first flip-flop to the memory chip that replaced magnetic cores.

| Year | What (checked) | Where it shows up |
|---|---|---|
| 1918 | W. H. Eccles and F. W. Jordan file the patent for the “trigger relay” (two valves, two stable states) on 21 June 1918; paper in *The Electrician*, 19 Sept 1919 | seq-1 历史档案, tier blurb |
| 1946 | ENIAC announced (14 Feb 1946): 20 accumulators, each holding a ten-digit decimal number and adding into it | seq-7 历史档案 (named after the part, so out of order on purpose) |
| 1948 | Manchester “Baby” (SSEM) runs the first program held in electronic memory, a Williams tube, on 21 June 1948 | seq-2 历史档案 |
| 1949 | EDSAC (Cambridge) runs its first program on 6 May 1949; main memory: 32 mercury delay lines (“tanks”), sound pulses circulating in mercury | seq-3 历史档案 |
| 1953 | MIT Whirlwind gets magnetic-core memory in August 1953 (Forrester; a 32 × 32 plane per bit) | seq-4 历史档案 |
| 1960s | TTL 7400 family: the 7474 dual D flip-flop (the six-NAND edge-triggered circuit DFF's cost comes from), the 74161 4-bit counter with load. No exact year is claimed | DFF cost (§4.2), seq-5 历史档案 |
| 1969 | Intel's first product, the 3101: a 64-bit bipolar static RAM (April 1969) | seq-6 历史档案 |
| 1970 | Intel 1103: 1024-bit dynamic RAM (October 1970), the chip that displaced core | seq-6 历史档案, end of the era |

**Is 历史档案 story? Recommendation: no, it is history.** It is one checked sentence per level, the same kind of
text as the tier blurb and the part descriptions, and the player needs no plot to read it. So it is written here
(field `fact`, drafts in `levels-v15.js`, each ≤ 120 characters). The owner can still treat it as story; then the
field joins the empty slots of §6 and nothing else changes (Q2).

Tier blurb (history, same reasoning): 「1918 年，两只电子管第一次学会了“记住”。这回从记住一位起步，一直做到会一拍一拍自己算下去的累加器。」
(It does not print seq-1's step: the v1.4 epilogue's Latot note 「两扇门，交叉接」 already hints it.)

## 2. Main levels

Every level is a **sequence level** (§3.3): its tests are steps in order, and the state carries from step to step.
Goals (§5) and hints (§7) are the ones in the game. The wrong circuits (≥ 4 per level) and the extra builds are in
`levels-v15.js`, each run by `check.js`; §2.9 says what changed when the levels were built.

### 2.1 seq-1 记住一位 (guided) → SR
- S R → Q QN. 零件栏 NOR, OR, NOT. Par 2 / 8 / 6 (two cross-coupled NOR). 13 steps: set, hold, reset, hold,
  set twice, reset twice; power-on with S = R = 0 leaves Q unknown, so step 0 is not checked (「–」).
- First guided level of the tier (like alu-1): the bubbles explain steps, power-on 「?」 and 「–」, place both NOR,
  ask for every wire of the reference, then ask the player to flip S and back (「它记住了」) and to run.
- Teaches: feedback = memory; power-on is unknown. OR + NOT per side (same cost, delay) earns ★★★ too.

### 2.2 seq-2 门控锁存器 → DLATCH
- D E → Q. 零件栏 SR, AND, OR, NOT, NOR. Par 4 / 9 / 6: S = D 且 E, R = 非D 且 E, SR.
- The MUX loop made of AND/OR/NOT (cost 8, cheaper) **fails**: when E falls, the AND that holds the 1 rises one
  gate later than the other falls, the OR sees two 0s for a moment, and the pulse runs round the loop for ever
  (X, oscillation warning). That is the lesson of the level: a loop of plain gates has hazards; the SR part does not.
- Search: nothing at cost ≤ 8 passes (§4.3).

### 2.3 seq-3 主从触发器 → DFF
- D CLK → Q, CLK is a clock (push button). 零件栏 DLATCH, SR, NOT, AND, OR, NOR. Par 3 / 9 / 9: master DLATCH
  (E = 非CLK) → slave DLATCH (E = CLK).
- Wrongs: one latch (transparent), both on CLK, NOT on the other latch (falling edge), and the cheapest circuit the
  search finds below par before the hold rule existed: CLK 与 非CLK as a 1-unit pulse that opens one latch (cost 7).
  It fails on the hold rule (§3.2: a memory part needs its inputs to hold for its delay), which also stops the same
  trick on a DFF in seq-4.
- Two bubbles (not a guide: they build nothing) say what a clock is: ↑ and ↓ in the 步骤表, and that CLK is a button
  to hold (as built, §2.9).

### 2.4 seq-4 四位寄存器 → REG4
- D3‥D0 LD CLK → Q3‥Q0; groups D, Q. 零件栏 DFF, MUX, AND, OR, NOT. Par 8 / 48 / 9: per bit a MUX picks
  LD ? D : Q into the DFF; CLK straight to all four.
- The steps change LD while CLK = 1 and while CLK = 0, so **gating the clock with AND or OR fails** (extra edges),
  and a pulse clock fails on the hold rule. A *correct* gated clock (a MUX latch holds LD while CLK = 1, AND passes
  CLK: the textbook clock-gating cell) passes at 38 / 11: cheaper but slower → ★★. The par is beatable on purpose,
  like alu-2's; hint 2 says not to gate the clock, and the result card's ★★ tells the player there is a faster way.

### 2.5 seq-5 四位计数器 → CNT4
- Same IO as seq-4, VDD/GND on the board. 零件栏 REG4, ADD4, HA, XOR, NOT, AND, OR, MUX. Par 9 / 76 / 18:
  REG4 with LD = VDD; incrementer NOT, HA, HA, XOR (bit 0 … 3); load MUX per bit.
- ADD4 as the incrementer (B = 0, CIN = VDD) passes at 97 / 21 → ★. A third HA in place of the XOR
  costs 77 / 18 → ★★. It misses the cost target by one and still earns the delay star.
  In 32 steps, load 13 and count through wraparound to 1. Then load 6 and cross 7 → 8, load 3 and count to 4, load 10 and reach 11.

### 2.6 seq-6 两格存储器 → RAM2
- A DI3‥DI0 WE CLK → DO3‥DO0; groups DI, DO. 零件栏 REG4, MUX, AND, OR, NOT, NOR. Par 9 / 111 / 9: two REG4
  (word 0, word 1), LD0 = WE 且 非A, LD1 = WE 且 A (NOT + 2 AND, proven minimal: §4.3), read MUX per bit by A.
- DO reads at once (no clock); writes on the rising edge. Steps write each word, read both, clock once with WE = 0,
  change A and WE while CLK = 1 (a clock gated with A or WE writes too often), and check the other word is untouched.
- NOR in the write decoder (LD0 = NOR(A, 非WE) with the NOT on WE) passes too, but costs 113 / 9 → ★★.

### 2.7 seq-7 累加器 (boss) → ACC
- F1 F0 B3‥B0 LD EN CLK → Q3‥Q0 Z; groups F (labels 与 或 加 减), B, ACC. 零件栏 ALU4, REG4, MUX, OR, NOR, NOT
  (no AND, on purpose: masking ALU4's inputs would need it, and is dearer anyway). Par 10 / 178 / 31: REG4 → ALU4.A,
  ALU4.Y vs B by a MUX on LD → REG4.D, REG4.LD = LD 或 EN, Z = NOR(OR(Q3, Q2), OR(Q1, Q0)).
- Wrong on purpose: Z from ALU4's own Z, which is “is the *next* value 0”, not the stored one; the MUX driven by EN
  instead of LD (LD wins when both are 1: the goal says so and step 17 checks it).
- Delay 31 is the clock period: REG4 clock → Q (6) + ALU4 (22) + MUX (3) back to REG4's D (§3.5).

### 2.8 After the last level, and side levels later
- After seq-7, play its closing scene and the tier outro, then continue to CANCER. The epilogue follows mod-5.
- Side levels later: a side level of a sequence level is a sequence level (the CONTRACT §13 format plus
  `sequence`, `clocks`); ≤ 4 inputs and ≤ 16 steps would be the side rule. Nothing in this design prevents them.

### 2.9 As built: what changed after the design, and why
**Steps.** The design's lists passed `check.js`, but a player's near miss could pass too. `tests/seq-steps.test.js`
now runs, for every level, each circuit that is one wire away from the reference (a wire missing, an input fed from
any other source, two inputs crossed) and the mistakes players make. With the design's lists 8, 10, 42 and 80 such
circuits passed on seq-4 … seq-7, and six of the plausible mistakes. The new lists (seq-1 … seq-3 are the design's):

| level | steps, rising edges | what the list does | one-wire circuits that still pass |
|---|---|---|---|
| seq-4 | 25, 7 | store 1011, hold, load 5, hold, load 13, hold, load 4 | none |
| seq-5 | 32, 12 | Q after each edge is 13, 14, 15, 0, 1, 6, 7, 8, 3, 4, 10, 11 | none |
| seq-6 | 31, 9 | first write 2 and 4, read with WE = 0, change address and test both banks. DO on rising edges is 2, 4, 2, 9, 10, 7, 3, 8, 8 | none |
| seq-7 | 32, 11 | start with 7 − 2, pause, subtract 4, then subtract 1 to light Z. Test LD with EN, borrow, overflow and both logic operations. ACC reaches 7, 5, 5, 1, 0, 4, 14, 2, 10, 8, 15 | 3 of 1904 |

The three that still pass are listed in the test with the reason (32 steps are not enough for them).

**Boards.** Two things decided them, both found by playing.
- *Room.* A part dropped from the 零件栏 keeps 20 units from every other part and stands on the grid of 20. A MUX is
  108 units tall, so a column of four needs rows 140 apart; the first boards had them 130 apart, and the fourth MUX of
  seq-4 … seq-7, dropped where the reference has it, jumped to another column (seq-6: 500 units away, to the other end
  of the board). The rows are at 100, 240, 380, 520 now, and so are the lamps of seq-4 and seq-6, where a player puts one
  MUX in front of each lamp. All parts of all seven references stay where they are dropped (checked in
  `tests/e2e-v15-levels.js`), one row per bit, parts of one kind in one column.
- *The goal* lies over the board's top left corner. In a small landscape window (1024 × 600) a goal of one line hides
  everything above y ≈ 53, one of two lines everything above y ≈ 90, and the live values line hides a switch below
  y ≈ 515. So the goals of seq-6 and seq-7 fit one line there, CLK is at 510, and the first MUX of a column is drawn at
  108 in the reference (dropped there, it lands at 100).

**Goals.** seq-1, seq-2, seq-5, seq-6 and seq-7 each left one or two characters alone on a last row at one of the
window sizes (goal chip or 任务 panel). Reworded with that: seq-1 says what the player sees (点亮, 熄灭); seq-5 says that
Q is unknown at power-on, so the first job is a load; seq-6 says what WE = 0 does; seq-7 is shorter, same content.

**Hints.** seq-2 hint 1 names 「记住一位」 instead of 「上一关」. seq-5 hint 3 asked which part adds a carry (the 零件栏
answers that) and left the rest of the chain to find; it now names every part and leaves one step, the carry into bit 1. seq-7
hint 3 spoke only to a player who had wired EN to REG4.LD; it now helps the one who wired LD as well.
`tests/steps/seq.js` holds the step each hint 3 leaves, as data.

**Wrong circuits.** One or two more per level where play shows a likely mistake (`levels-v15.js`): R as the opposite of
S, a bit that is not held, D3 and D0 crossed, LD0 without WE, a clock gated with A, the MUX driven by EN, a zero flag
that misses a bit.

**seq-1 tutorial.** 13 bubbles instead of 12: one says what 「?」 and 「–」 mean, and the flip of S is two bubbles (on:
「Q 亮了」; back: 「看看 Q 灭不灭」), so the player sees the memory work before being told. The order of the two loop wires
matters: the live board keeps the value of every net while the player builds, so the wire that closes the loop
decides what the latch holds. With Q → second NOR first, the loop closed with Q already lit and the flip of S showed
nothing. QN → first NOR comes first now: Q is out when the loop closes, and S lights it.

**seq-3 bubbles.** Two, new: 「CLK 是时钟。它从 0 变 1 的那一下叫上升沿，表里标着 ↑；从 1 变回 0 标着 ↓。」 at the 步骤表,
then 「时钟是个按钮：按住是 1，松开是 0，按一下就是一拍。按一下 CLK 试试。」 at the button. The clock is the one new control of the tier, its
tip shows only under a mouse, and on a phone nothing on screen said that it has to be held.

## 3. The sequential engine: decisions and spec

### 3.1 Decisions (and the one rejected)
1. **Event-driven simulation with transport delays = the LIB delays**, values 0 / 1 / X / Z, exact ternary gate
   evaluation (the existing `evalTernary`). This is the cheapest model under which every textbook circuit of the
   tier works and every classic mistake fails for the reason a teacher would give.
2. **Rejected: delay-independent ternary analysis** (Eichelberger's two-phase X propagation, which is
   order-independent by construction and needs no time). Built and run first: it makes the textbook master-slave
   flip-flop, the four-NAND latch and the six-NAND 7474 all fail (each has a race under *some* assignment of
   delays), so the reference of seq-3 fails and the live board shows 「?」 for correct circuits. Too pessimistic for
   a game whose parts have fixed, printed delays.
3. **Transport, not inertial, for gates**: a pulse shorter than a gate's delay still comes out. That is what makes
   the AND/OR latch of seq-2 fail (inertial delay would swallow its hazard and let a cheaper wrong design pass).
4. **Hold rule for memory parts** (level and clocked): a part with memory takes a new state only after its inputs
   have held for its delay; otherwise X where the candidates differ. It is the game's version of setup time and
   minimum pulse width, and it stops every pulse trick the searches found (§2.3, §2.4).
5. **Memory parts are behavioural** (a state machine per part), not expanded gates; their cost and delay are those
   of their cheapest NAND build, which passes the home level in the same engine (§4.2).
6. **No buses, no new mode**: gate mode, one bit per net, number groups as in v1.4.

### 3.2 Spec (the simulator in `tools/design-v15/engine.js` is this text in code)
- **Values.** 0, 1, X (not known), Z (no driver; an input reads Z as 0, as today).
- **Parts.** Gates as today (`evalTernary`, `delay`). Two new kinds in `LIB` (gate mode):
  - `level: true` (SR, DLATCH): `state` bits, `next(s, v)` (the state for inputs v), `out(s)`.
  - `clocked: true` (DFF, REG4, CNT4, RAM2, ACC): `clock` pin name, `state`, `next(s, v)` (state after a rising
    edge), `out(s, v)` (outputs; may read only the `comb.pins`, RAM2's A), `comb: { pins, delay }`.
  `next`/`out` are written for 0/1 and may answer null (= X, e.g. SR with S = R = 1); the engine extends them to X
  by trying both values of every X input or state bit (exact ternary extension, like `evalTernary`).
- **Time.** Integer time; at each instant t: (1) apply every net change due at t; (2) take the memory-part states
  whose hold ends at t (their outputs change at t); (3) evaluate every part that reads a changed net (and every
  level part that just took a state) on the same values, in any order — the result does not depend on it (Jacobi:
  one driver per net, every part reads the same values; `check.js` runs three other orders); (4) a gate's new
  outputs are due at t + delay (transport: a net's change is not scheduled if it equals the net's projected value).
- **Level parts.** When inputs change at t: target = `next(s, inputs)`. When several of its inputs change at the
  same t, they are applied one at a time **in every order** and the results joined (⊔: equal bits stay, others X).
  So S and R released together, or D changing as E falls, give X; S rising as R falls gives Q = 1.
- **Clocked parts.** Clock 0 → 1 at t is a rising edge; 0 → X or X → 1 an uncertain edge. Data pins are sampled
  as (value before t) ⊔ (value after t): data that changes at the same instant as the edge reads X.
  Rising: target = `next(s, sample)`; uncertain: target = s ⊔ `next(s, sample)` (warning). A change on a comb pin
  shows on the outputs at t + `comb.delay`.
- **Hold rule.** A memory part that gets a target ≠ its state waits `delay`, then takes it. If before that it gets
  another target (inputs changed again, the clock left 1), it waits again, from now, for the join of both. A
  clocked part's wait is cancelled into a join when the clock changes before it ends (warning 「时钟脉冲太窄」).
  After taking a state, a level part looks at its inputs again (a transparent latch recovers from X).
- **Power-on.** Every driven net X, every state X; at t = 0 the switches and rails take their values and every
  part is evaluated once (a memory part's outputs show its X state at t + delay).
- **Step.** From the settled state of the step before, the switches that change change at t = 0; run until nothing
  is due. Level rule (checked for every level): **a step that changes a clock changes no other input**, and every
  clock is 0 at power-on. So a player never races the clock with a switch.
- **Oscillation.** A step still changing at t > TLIMIT = 8 × (sum of all part delays) + 64 oscillates: every net
  that changed in the last half of that time becomes X, pending states join in, and X spreads by ternary sweeps
  (monotone, so they end). Warning 「电路在振荡」 naming the nets. A loop that never gets a value (a NOT fed by
  itself from power-on) is X without a warning: X is its fixed point.
- **Checking a step.** `expected[o] = null` means not checked (shown 「–」). Otherwise the step passes only when the
  lamp shows exactly that value: X and Z fail. Every level's step 0 leaves outputs unknown until the first
  set/load: those are `null`.

### 3.3 Level data and `runLevel` (CONTRACT §5, §6)
- New level fields: `sequence: true`; `clocks: ['CLK']` (inputs drawn as push buttons); `tests` are steps in order
  (≤ 32); `expected[o]` may be `null`. `levels.test.js`'s rule “a gate table has 2^n rows” gets the exception
  `sequence` (instead: ≤ 32 steps, the clock rule, each step changes ≥ 1 input).
- `runLevel(level, circuit)` keeps its return shape: `{ passed, errors, rows, firstFail, metrics, stars, par }`,
  with per row `{ inputs, expected, actual, passed, message, sim: { warnings } }` plus `step: k` and `state` (an
  opaque snapshot: net values and part states, for click-to-replay and the live board). `passed` = no structural
  error and every step passes. `message` for a failing step: 「第 {k} 步：{pin} 应为 {exp}，实际是 {act}」.
  Cost per run: ≤ 1 ms for every reference (`check.js` times it), so the verdict needs no new pacing: rows are shown
  with today's `min(RUN_ROW_MS, RUN_ROWS_MS / n)`, result at 1250 ms, stars by 1650 ms — under 2 s.
- `parOf` uses the reference metrics. Passing earns one star and `starsFor` adds one each for cost and delay within par.

### 3.4 Built-in state parts (numbers in §4.2; `desc` strings in `parts.js`)

| part | name | pins (in → out) | kind | cost / delay | next / out |
|---|---|---|---|---|---|
| SR | 置位复位锁存器 | S R → Q QN | level | 4 / 3 | S → 1, R → 0, both 0 hold, both 1 X; QN = 非Q |
| DLATCH | D 锁存器 | D E → Q | level | 4 / 4 | E ? D : hold |
| DFF | D 触发器 | D CLK → Q | clocked | 8 / 6 | ↑: D |
| REG4 | 四位寄存器 | D3‥D0 LD CLK → Q3‥Q0 | clocked | 45 / 6 | ↑: LD ? D : hold |
| CNT4 | 四位计数器 | D3‥D0 LD CLK → Q3‥Q0 | clocked | 60 / 6 | ↑: LD ? D : Q + 1 (mod 16) |
| RAM2 | 两格存储器 | A DI3‥DI0 WE CLK → DO3‥DO0 | clocked, comb A | 105 / 8, A → DO 3 | ↑: WE ? word[A] := DI; DO = word[A] |
| ACC | 累加器 | F1 F0 B3‥B0 LD EN CLK → Q3‥Q0 Z | clocked | 159 / 11 | ↑: LD ? B : EN ? ALU(F, Q, B) : hold; Z = (Q = 0) |

Chip sizes from `partGeom` (pins 40 apart): SR/DLATCH/DFF 120 × 80, REG4/CNT4 120 × 240, RAM2 120 × 280, ACC 120 ×
360: all fit the 1000 × 600 board with the switches (checked).

### 3.5 Delay and stars for circuits with loops
`gateDelay` (longest IN → OUT path) is null for cyclic circuits, so sequence levels get **seqDelay**:
- Parts are nodes. A path enters a part through an input pin and leaves through its outputs, adding the part's
  delay. A clocked part entered through its clock pin adds `delay` (clock → output), through a comb pin
  `comb.delay`; **any other pin of a clocked part ends the path** (the next edge takes it), counted only when that
  part reaches a lamp — also when it is already on the path (a register feeding itself through logic: that path is
  the clock period). Level parts are like gates (any pin, `delay`).
- A path ends at a lamp; otherwise each part at most once on a path (a latch loop is walked once round).
  delay = the longest such path from any switch.
- Implementation: strongly connected components (Tarjan); memoise outside nontrivial components, depth-first
  search inside them; a work cap (2 × 10^6 steps) gives null (no ★★★ comparison, like today's null delay).
- Chip numbers: cost = the cheapest NAND build we know that passes the home level in this engine (the rule HA
  and FA follow); for clocked chips the clock goes straight to every flip-flop of the build (no gated clock);
  `delay` = its clock → output path, `comb.delay` = A → DO. `check.js` asserts all of it.

### 3.6 Clock on the board, live state, reset
- A clock input is an IN drawn as a **push button** (rounded, with a ↑ mark): pointer down = 1, up = 0 (two live
  steps); keyboard Space / Enter press and release the focused button. Ordinary switches stay toggles.
- **The board keeps state across clicks**: each switch change or button press is one `step` from the board's
  current state (power-on when the level opens). Lamps and wires show 0 / 1 / 「?」 for X as today.
- **「重新上电」** (toolbar, next to 运行测试): back to power-on with the current switch positions (all X).
- Edits: the board re-powers with the *part states kept* by part id (a part that is still there with the same
  type keeps its state; new parts start X), then settles. So moving a wire does not wipe a stored number.
- After 运行测试 the board shows the state after the last step run (the failing step when one fails).

### 3.7 Timing view: the 步骤表 (replaces the 真值表 for sequence levels)
- One row per step, time running **downward**; columns: inputs (number groups as one column, F with its labels),
  then outputs (expected / actual as today). A clock column shows ↑ on a rising step and ↓ on a falling one; a 1-bit
  column draws its value as a vertical waveform strip (filled = 1); 「?」 = X, 「–」 = not checked, failing cells red.
- Click a row: the board replays from power-on through that step (≤ 1 ms) and shows it; the switches are set to that
  row. During a run the rows tick down with today's pacing.
- 1440 × 900: the step table is the side panel; 32 rows × 22 px fit without scrolling. 390 × 844: the bottom sheet as
  today; with groups the widest level (seq-7, 9 inputs + 5 outputs) is 7 columns (F, B, LD, EN, CLK | ACC, Z) at
  ≥ 44 px each; the sheet scrolls rows, the header row stays. E6 adds an e2e at both sizes.
- No folding: sequence levels have ≤ 32 steps (`TT_LONG` = 32), so `showRows` is not used.

### 3.8 SPICE netlist
Unchanged syntax: one `X` line per part, nets named as today, the new parts are subcircuit names
(`X2 D N1 N2 DLATCH`, `X2 N7 N8 N9 N10 N11 CLK Q3 Q2 Q1 Q0 REG4`). Header comments (existing E8 chip comment):
`* DFF: D CLK → Q（CLK 上升沿存）` for every clocked part, and `* CLK：时钟（按钮）` for each clock input.
`parseNetlist` needs nothing new; the round trip of every reference passes in `check.js` (cost and delay kept).

### 3.9 New UI strings (中文, final)
「重新上电」; clock tooltip 「按住是 1，松开是 0」; 「步骤表」, column 「步」, legend 「? 未知」「– 不检查」「↑ 上升沿」;
「点一行：从上电开始重放到这一步」; warnings 「电路在振荡：{list} 一直在变，按未知处理。」,
「{id} 的时钟脉冲太窄，来不及存，结果未知。」, 「{id} 的输入没稳住就又变了，结果未知。」,
「{id} 的时钟不确定（?），存的数按未知处理。」; step failure 「第 {k} 步：{pin} 应为 {exp}，实际是 {act}」;
result-card delay note for sequence levels 「延迟：从开关到灯、或到下一次存数的最长路径」; tier name 「时序与存储器」,
era 「1918 — 1970 年」; group labels F: 与 / 或 / 加 / 减.

### 3.10 Engine items

| # | What | Files | Depends on |
|---|---|---|---|
| E1 | Sequential engine core: `level`/`clocked` part kinds, event loop, power-on, step, hold rule, oscillation, `runLevel` branch for `level.sequence` (rows with `step`, `state`), messages | `src/logic.js`, `tests/engine-v15.test.js` (port of `check.js`'s engine section and parts-alone runs), CONTRACT §1, §4, §5, §6 | — |
| E2 | The seven parts in `LIB` (pins, kinds, `next`/`out`, cost/delay, `desc` exactly as `parts.js`); clock-pin mark (small triangle) on chips | `src/logic.js`, `src/editor.js`, `tests/logic.test.js` | E1 |
| E3 | seqDelay in `computeMetrics` for sequence levels (§3.5) | `src/logic.js`, tests | E1 |
| E4 | Netlist header comments for clocked parts and clock inputs; round-trip test for seq levels | `src/logic.js` (`toNetlist`), i18n, tests | E2 |
| E5 | Board: clock push button, live sequential state across clicks, re-power on edit keeping part states, 「重新上电」, ? on X | `src/editor.js`, `src/ui.js`, `style.css`, i18n, e2e | E1 (API) |
| E6 | 步骤表: rows down, ↑/↓, waveform cells, –/?, click-to-replay, run pacing; e2e at 390 × 844 and 1440 × 900; verdict ≤ 2 s | `src/ui.js`, `style.css`, `tests/e2e-v15-steps.js` | E1 (API) |
| E7 | Story slots (§6): 待补 count in `validate`, empty brief → goal, empty client → no crumb, save migration, epilogue move, prompt and README sections | `src/textpack.js`, `src/story.js`, `src/ui.js`, `tools/check-text.js`, `text/story.zh-CN.json`, `text/PROMPT-rewrite-story.md`, `text/README.md`, `tests/textpack.test.js`, `tests/prompt.test.js` | — |
| E8 | Tier plumbing: `seq` in TIER_KEYS / LEVEL_PREFIXES / PART_OF_TIER (`seq: 4`: the prompt's fourth part, so a rewrite of this tier is its own hand-over) / TIER_MODES / TIER_NAMES, VERSION 1.5.0, new i18n strings, `levels.test.js` sequence rule, hint-steps list, e2e level lists | `src/textpack.js`, `src/story.js`, `src/logic.js`, `src/i18n.js`, `text/i18n/*.json`, tests | E7 for the story keys |
| E9 | Level files `src/levels/seq-1.js` … `seq-7.js` from `levels-v15.js`, a `steps()` helper in `_lib.js`, `tests/steps/seq.js` (hint-3 step data) | `src/levels/`, `tests/` | E2 |
| E10 | seq-1 tutorial: existing `until` kinds (`next`, `placed:NOR`, `wire:…`, `toggled`, `ran`) plus the target `truth` meaning the 步骤表 | `src/ui.js` (target lookup), e2e | E6 |

Parallelism: E1–E4 are one agent (all in `logic.js`), starting first; it publishes the `runLevel` row shape and a
`SPICE.seq` API (`compile`, `powerOn(M, inputs, seedStates)`, `step`, `outputs`) on day one so that E5, E6 and E9
can be written against this spec at the same time. E7 is independent of everything. E8 after E7's keys, E10 after
E6. Integration: `check.js` becomes `tests/engine-v15.test.js` + the level tests; the design tools stay as the
reference.

## 4. Feasibility proof

`node tools/design-v15/check.js` (real `LIB` from `src/logic.js`, the parts of `parts.js`, the engine of §3):
**all checks passed**.

### 4.1 Levels

| Level | steps (edges) | ref passes, 3 orders | par parts/cost/delay | wires | wrongs fail | other builds (stars) | run |
|---|---|---|---|---|---|---|---|
| seq-1 | 13 | yes | 2 / 8 / 6 | 6 | 4 / 4 | OR + NOT per side: 8 / 6 (★★★) | 0.2 ms |
| seq-2 | 16 | yes | 4 / 9 / 6 | 8 | 5 / 5 (AND/OR loop: X, oscillation) | — | 0.4 ms |
| seq-3 | 16 (4) | yes | 3 / 9 / 9 | 6 | 4 / 4 (pulse latch: X) | — | 0.5 ms |
| seq-4 | 25 (7) | yes | 8 / 48 / 9 | 24 | 6 / 6 (AND, OR, pulse clocks) | gating cell: 38 / 11 (★★) | 3 ms |
| seq-5 | 32 (12) | yes | 9 / 76 / 18 | 29 | 5 / 5 | ADD4 incrementer: 97 / 21 (★); third HA for the XOR: 77 / 18 (★★) | 2 ms |
| seq-6 | 31 (9) | yes | 9 / 111 / 9 | 33 | 6 / 6 | — | 3 ms |
| seq-7 | 32 (11) | yes | 10 / 178 / 31 | 41 | 6 / 6 | — | 1.5 ms |

Also checked per level: the steps equal an independent spec written in `check.js`; ≤ 32 steps; the clock rule; no
warnings while the reference runs; wrong circuits fail in two part orders alike; palette (only parts owned by then);
groups; tutorial wires are reference wires; layout (parts ≥ 20 units apart and from switches/lamps, on the board;
also for every wrong and extra circuit); netlist round trip keeps pass, cost and delay; hint/goal text rules
(CONTRACT §6); each run < 250 ms (all are a few ms at most).

Engine behaviour fixed by §3 (asserted): power-on latch = X; NOT fed by itself = X, no warning; NAND(D, itself)
oscillates at D = 1 (X, warning) and recovers at D = 0; D wired to CLK = X, D one NOT later = the old value;
a 1-wide clock pulse = X (warning), 7 wide = taken; a 1-wide E pulse on a latch = X; SR with S = R = 1 = X;
D falling with E = X, D falling 2 later = held.

### 4.2 Parts: LIB numbers = NAND builds (`nand.js`)

| part | build (NAND, NOT, AND; earlier chips) | cost | delay | build passes home level | part alone passes |
|---|---|---|---|---|---|
| SR | Q = NAND(非S, QN), QN = NAND(非R, Q) | 4 | 3 | seq-1 | yes |
| DLATCH | four-NAND latch: s = NAND(D, E), r = NAND(s, E), cross pair | 4 | 4 | seq-2 | yes |
| DFF | six-NAND 7474 (one three-input NAND = AND + NAND) | 8 | 6 (CLK → Q) | seq-3 | yes |
| REG4 | 4 DFF + per bit 3-NAND MUX, one shared 非LD | 45 | 6 | seq-4 | yes |
| CNT4 | 4 DFF + NOT, HA, HA, XOR + MUX per bit | 60 | 6 | seq-5 | yes |
| RAM2 | 8 DFF + load decode (5) + write MUX per bit + read MUX | 105 | 8, A → DO 3 | seq-6 | yes |
| ACC | 4 DFF + ALU4 build + load MUX + LD 或 EN + zero detect | 159 | 11 | seq-7 | yes |

Also passing (asserted): the five-NAND latch (cost 5) and the master-slave DFF of two such latches (cost 10). The
event engine is what makes the four-NAND latch and the 7474 valid; the rejected ternary model failed both.
Note DFF (8) is cheaper than seq-3's par (9): the chip uses the 7474 circuit, the player builds master-slave from
the parts on offer; same rule as every chip so far (Q6).

### 4.3 Searches (`node tools/design-v15/search.js`)
Every circuit of the palette within the cost (input pins from any switch or part output, loops allowed; lamps from
any source), pruning only what a cheaper circuit covers (a part nothing else reads, the order of identical parts,
the two inputs of symmetric gates). `--par` repeats each at the par's cost, where it must (and does) find the
reference.

| search | space | result |
|---|---|---|
| seq-1, cost ≤ 7 | NOR, OR, NOT, ≤ 7 parts (every circuit of that cost) | none of 26 211 passes; at 8: 9 pass (two NOR, and the forms with OR + NOT) |
| seq-2, cost ≤ 8 | SR, AND, OR, NOT, NOR, ≤ 8 parts | none of 230 971 passes (29 s); at 9: SR, 2 AND, NOT and its mirror forms |
| seq-3, cost ≤ 8 | DLATCH, SR, NOT, AND, OR, NOR, ≤ 8 parts | none of 261 221 passes (29 s); at 9 (≤ 5 parts): the master-slave reference. Before the hold rule the pulse latch (7) passed |
| seq-6 load decode, cost ≤ 4 | LD0, LD1 from A, WE over MUX, AND, OR, NOT, NOR | none of 2 331; at 5: NOT + 2 AND |

What this means: seq-1, seq-2, seq-3 have proven pars; seq-6's load logic is minimal (the rest of seq-6 is two
REG4 and four MUX, which nothing on the palette replaces more cheaply: a per-bit hold MUX in front of a REG4 already
costs more). seq-4's cost par is beaten on purpose by the gating cell (★★, §2.4); nothing faster than 9 exists
without the MUX (any gated clock puts a latch and a gate in front of the DFF: ≥ 3 + 2 + 6 = 11). seq-5's and seq-7's
pars are the cheapest builds we know, not proven minima (like v1.4's alu-5 … alu-7): the incrementer search
(NOT + HA + HA + XOR = 15) and the ACC datapath are beyond exhaustive reach. Alternatives checked by hand for seq-7:
masking ALU4's A to 1111 with OR and forcing F = AND under LD costs 22 > 16 (the four MUX); Z by two NOR and an AND
form costs 14 > 10.

## 5. Goals and group labels (中文, as in the game)

| level | goal |
|---|---|
| seq-1 | S=1 时把 Q 点亮（置位），R=1 时把 Q 熄灭（复位），S 和 R 都是 0 时 Q 保持不变。QN 的值始终和 Q 相反。 |
| seq-2 | E=1 时 Q 跟着 D 变化；E=0 时 Q 锁住不变，不管 D 怎么拨动。 |
| seq-3 | Q 只在 CLK 从 0 变到 1 的那一瞬取 D 的值；其余时间不管 D 怎么变化，Q 都保持不变。 |
| seq-4 | CLK 从 0 变 1 时，如果 LD=1 就把 D 存进来，如果 LD=0 就保持原来的数不变。Q 输出当前存着的数。 |
| seq-5 | CLK 从 0 变 1 时：LD=1 就装入 D，LD=0 就把当前值加 1（15 再加 1 回到 0）。刚上电时 Q 是未知的，得先装入一个数。 |
| seq-6 | DO 输出第 A 格里存的数。CLK 从 0 变 1 时：WE=1 就把 DI 写进第 A 格，另一格不变；WE=0 时两格都不变。 |
| seq-7 | CLK 从 0 变 1 时：LD=1 装入 B；否则 EN=1 按 F 算 ACC 和 B 并存回 ACC；都为 0 保持不变。ACC 为 0 时 Z 亮。 |

Groups: seq-4/5 D, Q; seq-6 DI, DO; seq-7 F (0 与, 1 或, 2 加, 3 减), B, ACC. Part descriptions: `parts.js`.

## 6. Story

The owner maintains the tier intro, outro, dialogue, client, brief and history in `text/story.zh-CN.json`.
The traces in §2 follow the numbers in those scenes. Use `tests/seq-steps.test.js` to check each step
after a circuit change. The step table numbers displayed to players start at 1.

## 7. Hints

The first three hints guide the player. The final item is a separate answer. The two shorter lists
have four entries, and the other five have six.

### seq-1 记住一位

1. 想让电路记住状态，输出就得绕回来接到输入上，让回路咬住自己的尾巴。记住或非门的规律：只要有一个输入是 1，它的输出就一定是 0。
2. 用两个或非门：一个输出 Q，一个输出 QN，把各自的输出接到对方的一个输入上，围成一个圈。剩下的两个输入引脚，一个接 S，一个接 R。
3. 圈围好了，可是把 S 拨到 1 时灯 Q 反而灭了？因为或非门只要有一个输入变成 1，自己的输出就会被压成 0。想想 R=1 的时候，应该被压灭的是哪一盏灯？
4. 用两块 NOR。第一块接 R、输出接 Q，第二块接 S、输出接 QN，再把每一块的输出接回另一块空着的输入脚。这样松开开关以后，信号还能在圈里继续保持下去。

### seq-2 门控锁存器

1. 「记住一位」里造好的 SR 锁存器正好能用上：S=1 时存下 1，R=1 时存下 0。在 E=0 的时候，必须让 S 和 R 全都是 0，它才会保持原来的值不变。
2. 在 E=1 时，D=1 要变成 S=1，所以可以用一个与门把 D 和 E 合起来接到 S。至于 R 那一边，同样也得受开关 E 的控制。
3. 如果只接好了 S，那 D 从 1 拨到 0 时 Q 还会一直亮着，因为没人给它复位。在 E=1 的时候，R 应该在 D 是几的时候变成 1 呢？4 个零件就能拿三颗星。
4. 把 D 和 E 送进第一个 AND，输出接 SR 的 S；再把 D 取反后和 E 一起送进第二个 AND，输出接 R；最后把 SR 的 Q 接到灯。这样 E=0 时两路都不会动作，账就锁住了。

### seq-3 主从触发器

1. 一个 D 锁存器在 E=1 期间一直是敞开的，D 一变 Q 就跟着变。如果想只在“那一下”取值，得把两个锁存器排成一队，像船闸的两道门那样轮流开合。
2. 前面一个叫主锁存器，接输入 D；后面一个叫从锁存器，接主的 Q，从的 Q 再接到灯。两道门不能同时打开，所以一个的 E 直接接 CLK，另一个的 E 要先过一个非门。
3. 哪一个直接接 CLK，哪一个先接非门呢？在 CLK=1 时灯 Q 会跟着主走，这时候主的门必须关上，新的 D 才进不来。3 个零件就能拿三颗星。
4. 试着把 CLK 停在 0，然后来回拨动 D。这时候第一个锁存器应该跟着 D 变化，第二个必须稳稳守住原来的值不动。
5. 把 CLK 拨到 1 时，两个锁存器就要互换职责了。也就是说，两只 E 引脚需要接上一对正好相反的信号。
6. 第一个 DLATCH 的 D 接输入 D，E 接取反后的 CLK，再把它的 Q 接到第二个 DLATCH 的 D。第二个的 E 直接接 CLK，Q 接到输出灯，这样就能只在上升沿锁存数据。

### seq-4 四位寄存器

1. 四个 DFF 各自存一位数据，时钟 CLK 接到每一个 DFF 上。难点在于 LD=0 时要保持旧数，因为 DFF 每个上升沿都会取一次 D，躲不开。
2. 不要去挡住时钟线：如果用与门把 CLK 和 LD 合起来，在 CLK=1 时 LD 一变就会多出一个假上升沿。应该让 DFF 每一拍都取值，只是把要取的数先挑好。
3. LD=1 时 DFF 该取新来的开关 D；那 LD=0 时它该取什么，存着的数才算没变？给每一位配一个 MUX 来挑选，8 个零件就能拿三颗星。
4. 先试着只搭第 0 位。从 DFF 的输出 Q 拉一根线，送回 MUX 的其中一个输入。只要重写一次旧值，就相当于保持原样。
5. 把 LD 接到选择端上：LD=0 时选送回来的旧值 Q，LD=1 时选新的输入 D0。接好后先装入一个 1，再试着把开关拨回 0 看看。
6. 给每一位都放一个 MUX 和一个 DFF，MUX 的输出给 DFF 的 D。MUX 的 A 接本位 Q、B 接本位 D、S 接 LD；四只 DFF 共用同一个时钟 CLK。

### seq-5 四位计数器

1. 计数其实就是每一拍把“当前的数加 1”存回寄存器：从 REG4 的 Q 算出 Q + 1，再接回它的 D。REG4 每一拍都要收新数，所以它的 LD 直接接 VDD。
2. 在「装入 D」和“加 1”之间二选一，可以给每一位放一个 MUX：LD=0 选 Q + 1，LD=1 选开关 D。用 ADD4 来算 Q + 1 也能过关，只是只有一颗星。
3. 其实加 1 用不着 ADD4：Q0 取反，Q1 和 Q2 各用一个 HA 加上低位的进位，最高位 Q3 只要一个 XOR。NOT 没有进位引脚，Q0 是几的时候才会进位？9 个零件就能拿三颗星。
4. 把 0 加 1 和 1 加 1 列出来看。最低位每一次都会翻转，但只有它原本是 1 的时候才会产生进位。所以要从原来的 Q0 分一根线出来。
5. 把原来的 Q0 送去和 Q1 相加，再把产生的进位交给 Q2。最高位只管本位结果，不用再管溢出。可以用 0111 跳到 1000 来检查进位对不对。
6. 先让 Q0 取反，接着用两块 HA 和一块 XOR 算出高三位加 1 的结果。用四块 MUX 按 LD 选择自增值或 D，最后接回 REG4，REG4 的 LD 接 VDD。

### seq-6 两格存储器

1. 每一格就是一个 REG4，两格一共放两个，把 DI 同时接到两个的 D 上。读出的时候按 A 挑出一格送到 DO，每一位各用一个 MUX 就行。
2. 写入时只能改写第 A 格，所以两个 REG4 的 LD 不能直接都接 WE。不过时钟 CLK 两个都要接上，不要去挡住时钟线。
3. 第 1 格的 LD 应该在 WE=1 且 A=1 的时候才是 1。那么第 0 格的 LD 又该在什么时候为 1 呢？9 个零件就能拿三颗星。
4. 先把读和写分开考虑。两个格子其实可以同时看见 DI 和 CLK，只要没有被选中的那一格收不到装入信号，它里面的数就不会被改写。
5. 第 0 格只有在 WE 有效且 A 为 0 的时候才允许写入。而读出数据不需要等下一拍，只要切换开关 A，输出就应该立刻显示另一格。
6. 两格 REG4 共用 DI 和 CLK。把 WE 和取反的 A 接进与门，控制第 0 格的 LD。WE 和 A 接进另一个与门，控制第 1 格的 LD。用四块 MUX 按 A 选出四位送到 DO。

### seq-7 累加器

1. 让 ALU4 负责算，让 REG4 负责记：把 REG4 的输出 Q 接回 ALU4 的 A 输入，再把 ALU4 的结果 Y 存回 REG4 的 D。B 和 F 直接接开关就行。
2. 装入的时候 REG4 要收的是 B 而不是 Y，所以每一位放一个 MUX 按 LD 来挑。灯 Z 看的是存着的数：照「四位运算器」那一关的办法，先用或门合起来再取反。
3. 如果 REG4 的 LD 只接开关 EN，装入的时候它就不会收数；如果只接开关 LD，做运算的时候又不会收。它到底在哪几种情况下都得收数？10 个零件就能拿三颗星。
4. 把 LD 和 EN 同时拨成 1 试试看。既然装入优先，那送往寄存器的数据就必须是 B。只有当 LD 和 EN 两个都是 0 时，寄存器才该关门不写。
5. 用一个或门管什么时候写入，用四个 MUX 管写进什么数据。记得灯 Z 要看已经存下来的数，否则光拨动开关 B，灯就可能跟着乱变。
6. 把 REG4 的 Q 回送给 ALU4 的 A。用四块 MUX 按 LD 挑运算结果或 B 送给 REG4；把 LD 和 EN 取或后接 REG4 的 LD。最后把 Q 四位两两取或再取或非得到 Z。

## 8. Original v1.5 questions and recommendations (historical)

These questions belong to the original proposal. The current story is in §6 and the play order in §2.

| # | Question | Recommendation |
|---|---|---|
| Q1 | Tier display name: 「时序与存储器」 or the shorter 「存储器」 (other tiers use 3 characters) | 「时序与存储器」: it is what the v1.4 ending promised the player |
| Q2 | Is 历史档案 story text? | No: history, written now (`fact`); if yes, it becomes 7 more 待补 slots and nothing else changes |
| Q3 | Epilogue: move the current five lines into `tiers.alu.outro`, new epilogue 「未完待续 · 下一层级：CANCER」 | Yes (v1.4 did the same); the next tier's name is the owner's (LEVELS.md lists CANCER) |
| Q4 | Tiers 6–8 order and scope (appendix) | Accept as a direction only; no work this round |

**Design** (recommendation already in the design; reverse if you disagree):

| # | Risk / question | Recommendation |
|---|---|---|
| Q5 | SR with S = R = 1 gives X, while the player's two-NOR latch gives Q = QN = 0 | Keep X: otherwise a 6-cost “latch” (S = E, R = D 且 E, Q = QN) beats seq-2 by abusing the forbidden state (found by the search before this rule). The part's `desc` says it |
| Q6 | DFF costs 8 (7474 circuit) though seq-3's par is 9 | Keep the one rule (cheapest NAND build); its `desc` or the 历史档案 can name the 7474 |
| Q7 | The hold rule and transport delays are more physics than earlier tiers needed | Players meet them only through warnings in wrong designs; the levels never need them to pass. Keep, and keep the warning texts plain (§3.9) |
| Q8 | seq-4's cost par is beatable (gating cell 38 → ★★) | Keep: real technique, honest stars; same as alu-2 |
| Q9 | seq-5 / seq-7 pars are not proven minima | Accept (v1.4 precedent); a cheaper find later only lowers par |
| Q10 | Live board semantics after edits (state kept by part id) may surprise | Keep, plus 「重新上电」 always visible; e2e covers move-a-wire-keeps-the-number |
| Q11 | Phone layout of seq-6/seq-7 (7 and 9 switches; ACC 360 tall) | Board layout is checked; E6's e2e at 390 × 844 is the gate for the step table |
| Q12 | `levels.test.js`, hint-step tests and e2e lists assume truth tables | E8/E9 update them; the sequence rule replaces 2^n |
| Q13 | Engine run time on the live board (every click is a step) | ≤ 1 ms per step for every reference; no worker needed |

## Appendix: gameplay concepts for tiers 6–8 (direction only)

**Tier 6 「CANCER」 — circuits that are not switches.** CANCER (Computer Analysis of Nonlinear Circuits, Excluding
Radiation; the story's name) is a circuit-analysis program, so the tier turns the game's own question round: not
“which gates”, but “what voltage”. New board mode `analog`: resistors, a source, diodes and the familiar transistor;
puzzles ask for node voltages or currents within a tolerance (DC operating point: Kirchhoff + Newton iterations
for the nonlinear parts). It explains, after the fact, why a gate has a threshold and fan-out costs (several inputs
load an output). Netlist becomes a literal SPICE deck (`R1 1 2 1k`, `D1 2 0`). No tier-5 part is needed.

**Tier 7 「SPICE」 — time.** Capacitors and transient analysis: why every gate in tiers 2–5 has a delay (RC), why
a ring of three NOT oscillates and at what period, why the hold rule of tier 5 exists (a pulse too short never
charges the node), and a debounced clock button (RC + threshold). The tier's boss is SPICE itself as an achievement:
the player edits the netlist as text and the game simulates it (the netlist panel becomes an input, not only a
view). Engine: a small transient solver (backward Euler) on the analog board.

**Tier 8 「微处理器 + 汇编」 — the computer.** Built from tier 5's parts on the gate board: **CNT4** as program
counter, a **ROM** part (new: contents are level data or the player's program), **REG4** as instruction register,
**ACC** with its Z flag, **RAM2** (widened to RAM4/RAM8 by a decoder level) for data, and a control unit made of a
decoder (opcode → F1 F0 LD EN WE, CNT4.LD for jumps) and a DFF that toggles fetch / execute. Levels: 译码器, 取指
(PC → ROM → IR), 执行 (ACC ops from IR), 跳转 (JMP, JZ via Z and CNT4.LD), boss: the CPU runs a given program
(sequence tests on its outputs). Then **汇编** levels: an 8-instruction 4-bit ISA (LDA n, ADD n, SUB n, AND n, OR n,
STA a, JMP a, JZ a); the player writes programs as text (assembler → ROM words) for small tasks (count down,
multiply by repeated addition, sum two cells); stars by program length and by cycles. Engine: tier 5's sequential
engine unchanged; new ROM part, an assembler, a program panel beside the step table.

## Files
- `tools/design-v15/parts.js` — the seven parts as `LIB` entries (`install(SPICE)`), with Chinese descriptions.
- `tools/design-v15/engine.js` — the sequential simulator of §3.2 and seqDelay of §3.5 (design-only).
- `tools/design-v15/levels-v15.js` — level data: steps (via a `steps()` helper), references, wrong circuits,
  extras, hints, goals, tutorial, facts.
- `tools/design-v15/nand.js` — NAND builds of the parts; `node tools/design-v15/nand.js` prints LIB vs build.
- `tools/design-v15/check.js` — the feasibility check of §4 (`all checks passed`).
- `tools/design-v15/search.js` — the exhaustive searches of §4.3 (`--par`, `--parts N`).
