# SPICE：静电纪元 — world, story and level design · v2.1

The game has 65 main levels and 132 optional exercises across twelve tiers. Tiers 1–4 have 48 exercises. Each of the 42 main levels in tiers 5–12 unlocks two more. See [the exercise list](CONTRACT.md#13-side-levels-支线练习关-v12). Early setting notes below date from the original MVP. `text/story.zh-CN.json` supplies the current story. Each exercise has three clues. Only main levels offer a copyable three-star solution, on hint 4 (23 levels) or hint 6 (42 levels). Passing gives one star plus one per independent metric met in that run.

## The user's original setting (verbatim summary of their files)

- Background: A quantum-wireless-charged world. The inventor, promoter and founder of quantum
  wireless charging is **Latot la Noitcif**. No cars in cities: belts with seats on the ground, or
  floating bubbles with seats inside. People own virtual seats and pay for personalised designs that
  appear when they step in. Every seat has a paid body-building service and an auto-medic: rides
  gradually change your fitness (e.g. over 100 rides), so nobody exercises and hospitals are only
  for emergencies. Fashion: everybody has an afro because the air is always charged with static
  electricity — but they can choose to be bald. Tech companies: **Outsmart** (an Nvidia-like company)
  wants to remove the battery icon from every device; **LEG** (AMD/Intel-like) wants to keep it.
  Everything is powered wirelessly. The government wants to monitor everybody and everything; someone
  inside the government wants to exploit this for his own benefit. The protagonist was an agent of
  that authority but turned against him to protect the people; he was found out, lost a lawsuit and
  his place in government, which delayed the plan for years — but the plan prevailed before the
  game's main story starts. People chase and watch lightning for fun, like we watch shooting stars.
- Protagonist: 三角形人 (a triangle person); the viewpoint character used to be an officer/general;
  fights to stop the coming doomsday (末日).
- Gameplay: SPICE-like puzzle solving; SPICE itself is a mid-game achievement.
- Story progress: from quantum electrons to complicated machines; programs, robots, AI.
- Tech tiers (whole game): 晶体管 → 门电路 → 半加器 → 加/乘法器与运算器 → 时序与存储器 → CANCER → SPICE →
  微处理器 → VHDL → FPGA → 多核与存储层次 → 现代计算机 → (Act II) 程序 → 机器人 → AI.

## Our additions (placeholders the user may rename)

- **Δ（德尔塔）**: the protagonist, a bald triangle, ex-general. Dry humour, military metaphors,
  secretly kind. Lives off-grid in a basement workshop powered by old LEG batteries — anything on
  the wireless grid is watched.
- **小伏**: young lightning chaser with an enormous crackling afro; brings Δ jobs from the street,
  enthusiastic, asks the questions a new player would ask. Use her to explain things.
- **Rewop**（"Power" reversed）: the official behind the plan; now runs **全知电网 (Omnigrid)** — every
  wirelessly powered chip reports to him. Appears only by intercepted broadcasts in the MVP.
- **Latot la Noitcif**: the absent inventor; left an archive ("诺伊特西夫档案") with old designs. In the
  MVP the NAND "quantum gate" chips Δ uses are from that archive.
- LEG keeps the battery icon = in our story, the off-grid battery is freedom from the grid's eyes.
- The doomsday: Rewop's **全网同步日** — the day every device on the grid synchronises under his control.
- Core motivation: every computer on the grid is watched, so Δ must build a computer the grid cannot
  see, from the transistor up. That is the whole game's spine; the MVP covers the first three tiers.

Characters map (`SPICE.CHARACTERS`): `delta`, `xiaofu`, `rewop`, `latot`, `narrator`.

## Story beats for the MVP

- Prologue (before mos-1, ~8 short lines): narrator sets the world (static in the air, afros, wireless
  power, the grid that sees everything); Δ's past in one line (lost the lawsuit, lost the uniform);
  today the 全知电网 went live; Δ in the basement with a box of LEG batteries; 小伏 bursts in.
- Tier intro `mos`: "从电子开始" — transistors are switches made of electrons.
- Tier outro `mos` / intro `gate`: the NAND Δ just built is packaged as a chip; from now on "NAND"
  is a part in the palette (like 1960s logic chips).
- Tier intro `adder`: computers are just very fast counting; 小伏 can't count her LEG batteries.
- Epilogue after add-3: an intercepted Rewop broadcast (smug, ominous); Δ realises hand-wiring is too
  slow for the machines ahead; 小伏 finds an old program name in Latot's archive: **CANCER**
  (Computer Analysis of Nonlinear Circuits, Excluding Radiation) — teaser for the next update, ending
  with "未完待续 · 下一层级：加/乘法器".

## Levels

Switch-mode levels use `rails` VDD/GND, IN switches and OUT lamps. Gate-mode levels have no rails.
Every `palette` list is explicit. Give each level ≥ 2 `wrong` circuits that must fail (typical
mistakes: nothing connected, swapped device type, short circuit, wrong gate).

### Tier `mos` 晶体管 (switch mode)

1. **mos-1 接通** — inputs A, outputs Y, rails false, palette []. Y = A. Solution: one wire IN:A–OUT:Y.
   Full tutorial: point at input switch A ("点一下拨动开关"), then drag from A's pin to Y's pin
   (`until:'wire:IN:A.P-OUT:Y.P'`), toggle A again, point at the netlist ("看，这就是 SPICE 网表…"),
   press run. Story: first light in the dark basement.
2. **mos-2 N 管下拉** — A → Y = NOT A, rails true, palette ['NMOS']. Locked R0 (10k) wired VDD–R0.1 and
   R0.2–OUT:Y. Solution: NMOS M1 D→Y (net of OUT:Y/R0.2), G→A, S→GND. Explain: NMOS conducts when its
   gate is 1 and pulls the output to ground; the resistor pulls up weakly. Wrong: NMOS D→VDD, S→GND, G→A
   (short when A=1); nothing placed. Tutorial steps: place NMOS, wire G to A, D to Y, S to GND, run.
   Note this is how 1970s NMOS logic worked (fact).
3. **mos-3 P 管上拉** — A → Y = NOT A, rails true, palette ['PMOS']. Locked R0 (10k) wired OUT:Y–R0.1,
   R0.2–GND. Solution: PMOS M1 S→VDD, G→A, D→Y. Explain: PMOS conducts when gate is 0. Wrong: PMOS
   S→VDD, D→GND (short when A=0); an NMOS can't be placed (palette) so use "G wired to Y" or empty.
   Short tutorial (2–3 steps).
4. **mos-4 CMOS 反相器** — A → Y = NOT A, rails true, palette ['NMOS','PMOS','R'], no locked parts.
   Solution: PMOS (S VDD, G A, D Y) + NMOS (D Y, G A, S GND) → staticRows 0, parts 2.
   Teach: resistor versions waste current (staticRows > 0 → miss the 3rd star). Wrong: two NMOS;
   PMOS and NMOS swapped (PMOS to GND, NMOS to VDD — in our switch model that gives a short or wrong values; verify).
   Fact: CMOS invented in 1963 (Frank Wanlass, Fairchild); today almost every chip is CMOS.
5. **mos-5 CMOS 与非门** (tier boss) — A, B → Y = NAND, rails true, palette ['NMOS','PMOS'], maxParts 8.
   Solution: PMOS parallel (both S VDD, D Y, gates A / B) + NMOS series (D Y, G A, S n1; D n1, G B, S GND).
   unlocks 'NAND'. Wrong: NMOS in parallel (short/wrong for A≠B); PMOS in series with NMOS in parallel (=NOR, wrong rows).

### Tier `gate` 门电路 (gate mode)

Palettes grow as gates are unlocked. "par" comes from the reference solution, so make each
reference solution good (ideally the minimum NAND-equivalent cost) — the 2nd/3rd star is an
optimisation challenge, not required to progress.

1. **gate-1 非门** — A → Y=¬A; palette ['NAND']; ref: X1 NAND with A on both inputs. Tutorial (place NAND,
   wire A to both inputs, Y). unlocks 'NOT'.
2. **gate-2 与门** — A,B → Y=A∧B; palette ['NAND','NOT']; ref NAND + NOT (cost 2). unlocks 'AND'.
   Story: LEG warehouse door with two keys.
3. **gate-3 或门** — palette ['NAND','NOT','AND']; ref NOT A, NOT B, NAND (cost 3). De Morgan hint. unlocks 'OR'.
4. **gate-4 或非门** — palette ['NAND','NOT','AND','OR']; ref OR + NOT (cost 4). unlocks 'NOR'.
5. **gate-5 异或门** — palette ['NAND','NOT','AND','OR','NOR']; ref 4 NAND (cost 4, delay 3). Hard; hints
   lead to the classic 4-NAND XOR. Story: lightning detector — two sensors disagree = lightning! unlocks 'XOR'.
6. **gate-6 同或门** — palette [… ,'XOR']; ref XOR + NOT (cost 5). Story: compare two keys/codes for equality. unlocks 'XNOR'.
7. **gate-7 选择器** — inputs A, B, S → Y = S ? B : A; palette [… ,'XNOR']; ref NOT S, NAND(A,¬S),
   NAND(B,S), NAND(t1,t2) (cost 4, delay 3). Story: switch the bubble seat's signal between the real
   channel and a decoy. unlocks 'MUX'.
8. **gate-8 三人表决** (tier boss) — A,B,C → Y = majority; palette [… ,'MUX']; ref e.g. t1=NAND(A,B),
   t2=NAND(A,C), t3=NAND(B,C), Y = NAND(AND(t1,t2), t3) (cost 6, delay 4) — verify. Story: three
   resistance cells vote whether to move; a Rewop broadcast interrupts at the end. unlocks 'MAJ'.

### Tier `adder` 半加器 (gate mode)

1. **add-1 一加一等于十** (half adder) — A,B → S, C; palette: all gates so far ['NAND','NOT','AND','OR','NOR','XOR','XNOR','MUX','MAJ'];
   ref XOR + AND (cost 6, delay 3) or the 5-NAND version (cost 5) — choose one and keep par consistent.
   Tutorial bubble explaining binary 1+1 = 10. unlocks 'HA'.
2. **add-2 全加器** — A,B,CIN → S, COUT; palette [… ,'HA']; ref two HA + OR. unlocks 'FA'.
3. **add-3 两位加法器** (tier boss) — inputs A1, A0, B1, B0 → outputs S2, S1, S0 (S2 is the carry,
   value = 2·A1+A0 + 2·B1+B0); palette [… ,'FA']; ref HA(A0,B0) → S0, c; FA(A1,B1,c) → S1, S2.
   16 truth-table rows. Story: compute the beacon frequency offset; epilogue follows.

### Tier `alu` 运算器 (gate mode, v1.4)

Seven main levels, alu-1 … alu-7: 4-bit adder, subtractor, comparator, 2-bit multiplier, 4 × 2-bit multiplier, 1-bit
ALU, 4-bit ALU. Table, goals and hints: `docs/DESIGN-v14-alu.md`.

### Tier `seq` 时序与存储器 (gate mode, sequence levels, v1.5)

The circuits remember. `tests` are steps in order (the 步骤表 takes the place of the 真值表), what is stored at
power-on is unknown (「?」), and CLK is a push button. The seven main levels follow the owner’s script of act II. Data in
`src/levels/seq-*.js`; design, proofs and what changed while building: `docs/DESIGN-v15-seq.md` (§2.9).

| # | id | title | the player builds | in → out (steps) | 零件栏 | unlocks | par parts / cost / delay | the step hint 3 leaves |
|---|---|---|---|---|---|---|---|---|
| 1 | seq-1 | 记住一位 (guided) | two NOR in a loop | S R → Q QN (13) | NOR OR NOT | SR | 2 / 8 / 6 | which NOR takes R |
| 2 | seq-2 | 门控锁存器 | S = D 且 E, R = 非D 且 E, SR | D E → Q (16) | SR AND OR NOT NOR | DLATCH | 4 / 9 / 6 | when R is 1 |
| 3 | seq-3 | 主从触发器 | two D latches in a row, one of them on 非CLK | D CLK → Q (16) | DLATCH SR NOT AND OR NOR | DFF | 3 / 9 / 9 | which latch gets 非CLK |
| 4 | seq-4 | 四位寄存器 | per bit a MUX picks D or the old Q into a DFF | D3‥D0 LD CLK → Q3‥Q0 (25) | DFF MUX AND OR NOT | REG4 | 8 / 48 / 9 | Q back into its own MUX |
| 5 | seq-5 | 四位计数器 | Q + 1 (NOT, HA, HA, XOR) or D, by a MUX per bit, into REG4 | D3‥D0 LD CLK → Q3‥Q0 (32) | REG4 ADD4 HA XOR NOT AND OR MUX | CNT4 | 9 / 76 / 18 | Q0 itself is the carry into bit 1 |
| 6 | seq-6 | 两格存储器 | two REG4, the write decoder, a read MUX per bit | A DI3‥DI0 WE CLK → DO3‥DO0 (31) | REG4 MUX AND OR NOT NOR | RAM2 | 9 / 111 / 9 | LD of word 0 = WE 且 非A |
| 7 | seq-7 | 累加器 (tier boss) | REG4 → ALU4 → back into REG4, B by a MUX per bit, a zero flag | F1 F0 B3‥B0 LD EN CLK → Q3‥Q0 Z (32) | ALU4 REG4 MUX OR NOR NOT | ACC | 10 / 178 / 31 | REG4.LD = LD 或 EN |

What makes them different to play: a loop is the point, not a mistake (seq-1); the clock must not be gated (seq-4: a
gate in front of CLK makes extra edges); computing means "the stored number, changed, stored again" (seq-5, seq-7);
an address picks a word twice, for reading at once and for writing at the edge (seq-6).
The revised tests show 1011 stored in the register, a counter wrapping from 15 to 0, 2 and 4 at two addresses, and a balance of 7 − 2 − 4 = 1 followed by a subtraction to zero. See [the worked steps](DESIGN-v15-seq.md).

### Tier `can` CANCER (DC sweeps)

Each line of the printed sheet is a steady operating point. The two star limits count parts and average power over the sweep. See [the analog design](DESIGN-v16-analog.md).

| id | title | sweep and requirement | parts available | parts / mean power |
|---|---|---|---|---|
| can-1 | 分压器 | 电池 BAT 从 0 升到 9 V，OUT 始终是它的三分之一：9 V 时正好 3 V。 | R | 2 / 1 mW |
| can-2 | 带上负载 | OUT 接着一排灯。灯一盏盏点亮，电流从 0 涨到 1.2 mA，OUT 要一直留在 2.6–3.4 V。 | R | 2 / 125 mW |
| can-3 | 谁高听谁的 | 电网 GRID 从 0 升回 9 V，电池 BAT 一直是 6 V。谁高就由谁供电，OUT 只比它低约 0.7 V。 | R D | 2 / 40 mW |
| can-4 | 稳压管 | 电池 BAT 新的时候 9 V，用旧了只剩 6 V。调谐板接在 OUT 上，不管电池新旧，都要留在 4.95–5.25 V。 | R D DZ | 2 / 130 mW |
| can-5 | 小电流管大电流 | 收音机放大了音量，放大板的电流从 5 mA 涨到 50 mA。电池是 9 V，OUT 要始终留在 4.2–4.7 V。 | R D DZ NPN | 3 / 265 mW |
| can-6 | 翻转点 | 造一只在正中间翻的反相器：IN 到 2.25 V 为止，OUT 都高于 4 V；从 2.75 V 起，OUT 都低于 1 V。 | NMOS PMOS R | 2 / 170 µW |

### Tier `spi` SPICE (analog mode, waveforms, v1.7)

The same parts as in tier CANCER, and time is in the game: the 打印纸 runs down in microseconds, the capacitor is the new
part, and the player ends with a circuit that nobody pushes and that ticks by itself. One line of the sheet is a moment;
some levels also measure the wave (一拍有多长). Main line only, with the story in the owner’s pack. Data in
`src/levels/spi-*.js`, words in `tests/steps/spi.js`; design and proofs: `docs/DESIGN-v16-analog.md` (tiers 6 and 7
were designed together), `tools/design-v16/`.

| # | id | title | the player builds | what the sheet asks (lines) | 零件栏 | unlocks | par parts / power | the step hint 3 leaves |
|---|---|---|---|---|---|---|---|---|
| 1 | spi-1 | 充电要时间 (guided) | R into C | IN jumps to 5 V; OUT climbs and is half way at 10 µs (21) | R C (C is new here: `fresh`) | – | 2 / 200 µW | which R × C makes 0.7RC 10 µs, and which pair of it is cheap to charge |
| 2 | spi-2 | 滤掉嗡嗡声 | D, then C across the backup board | AC swings ±9 V every 10 µs; OUT stays in 7–8.5 V from 3 µs on (41) | R D C | – | 2 / 160 mW | the smallest C that loses at most 1.2 V between two peaks |
| 3 | spi-3 | 停不下来的圈 | five INV in a ring | OUT turns by itself, once round in 0.45–0.55 µs, over 4.5 V and under 0.5 V (41, and 3 measured lines) | INV | – | 5 / 6.5 mW | how many inverters: one round is two trips |
| 4 | spi-4 | 上电复位 | R up, C down, INV | RST high for at least 60 µs after power-on, low from 250 µs at the latest (41) | R C INV | POR | 3 / 650 µW | who goes to VDD, R or C; then the middle of 60 and 250 µs |
| 5 | spi-5 | 自己的时钟 (tier boss) | two INV, C across, R back | CLK beats every 11–13 µs, over 4.5 V and under 0.5 V (41, and 3 measured lines) | INV R C | CLKGEN | 4 / 1.1 mW | the other end of R goes where it always pulls the opposite way |

After spi-5 a line printer's last page comes up (「作业结束」, `level.listing`, `src/listing.js`): every solved level of
tiers 6 and 7 with its average power, then the words that closed a real SPICE listing and the time this device needs to
compute all of them again. 「复制整份网表」 in the 网表 panel (every analog level, since v1.7) copies the whole deck, and a
real SPICE runs it as it is.

What makes them different to play: time is an axis, so 「什么时候」 is part of the answer (spi-1, spi-4); a capacitor
is a small tank and size costs power (spi-1, spi-2); an odd ring never comes to rest (spi-3, against the even ring
of seq-1, which remembers). A slow pull and a fast push produce a beat of the desired length (spi-5). POR and CLKGEN are stored as designs. The CPU boards use their own reset and clock inputs.

### Tier `cpu` 微处理器（汇编） (boards with bus wires, then programs, v1.8)

The parts of tier 5 become a machine, and then the machine gets something to do. cpu-1 … cpu-4 are gate boards with thick
wires (four lines in one); cpu-5 … cpu-7 are programs of instruction cards, and the machine of the four boards runs them in
view, with the 汇编 text of the same words beside the list. The seven levels use the story in the owner’s pack. Data in
`src/levels/cpu-*.js`, the instruction set and the bus: CONTRACT §16; design and proofs: `docs/DESIGN-v18-cpu.md`,
`tools/design-v18/`.

| # | id | title | the player builds or writes | what is tested | 零件栏 / cards | unlocks | par | the step hint 3 leaves |
|---|---|---|---|---|---|---|---|---|
| 1 | cpu-1 | 给操作码起外号 (guided) | operation code → F1 F0 MV, one NOT and one NOR | OP A B → Y (15 rows) | NOT NAND AND OR NOR XOR | DEC | cost 5 / delay 26 | MV = NOR(OP1, OP0) |
| 2 | cpu-2 | 自己翻页的书 (guided) | CNT4 as program counter, RST into LD; line 3 of the program with twelve switches | RST, then LINE and R0 beat by beat (11 steps) | CNT4 REG4 NOT AND OR | PC | 60 / 15 | the number 3 behind 1001 0000 |
| 3 | cpu-3 | 数据搬家公司 | one DEC24 for EN, one for LD, N through BUF4 onto BUS (16 wires) | ten MOV, the value on BUS (10 steps) | BUF4 DEC24 NOT NAND AND NOR | RF | 33 / 9 | NUM also shuts up the registers: OFF |
| 4 | cpu-4 | 学会看脸色拐弯 (boss of the board half) | Z kept in a DLATCH while CAL, LD of the program counter for JMP and JZ | a program of 16 lines on three tapes | DLATCH DFF NOT NAND AND OR | CTL | 11 / 52 | LD = jump AND (OP3 OR the stored Z) |
| 5 | cpu-5 | 游泳馆的秘密客人 (guided) | twenty 5, then a 9: a loop with a counter | one tape, 21 reports | MOV ADD SUB OUT JZ JMP | – | 7 lines / 51 beats | the count: 10 |
| 6 | cpu-6 | 用加法做乘法 | a × b by adding, pair after pair | three tapes, then all 76 pairs with a × b ≤ 15 | MOV ADD SUB IN OUT JZ JMP | – | 9 / 169 | b = 0 needs no test: 16 a is 0 in four bits |
| 7 | cpu-7 | 更相减损 (tier boss) | the greatest common divisor by subtraction | four tapes, then all 64 pairs from 1 to 8 | all nine | – | 12 / 237 | b = b − a |

What makes them different to play: a word is just bits until something reads it (cpu-1, cpu-2); one wire for everybody, so
somebody has to be silent (cpu-3); a condition is a bit kept from an earlier beat (cpu-4); then no wire at all: the same
machine, another list, another job (cpu-5 … cpu-7). The two independent star limits count instructions and total beats over all tapes.

### Tier `vhdl` VHDL · [design and verification](DESIGN-v19-vhdl.md)

| id | title | goal | first metric | second metric | guide steps |
|---|---|---|---|---|---|
| vhdl-1 | 先把接口说死 | 给三块板子定一个插口。没人喊话（CODE = 0）、CODE = KEY 或按着复位，GO = 1；否则 GO = 0。 | 语句 ≤ 2 句 | 延迟 ≤ 10 级 | 10 |
| vhdl-2 | 它们同时干活 | 耗电=底数+噪声。噪声每三拍冒一次 1。底数从 2 起：巡逻机在，每拍减 1，减到 0；走了，冒一次加 1，加到 2。 | 状态 ≤ 6 个 | 箭头 ≤ 8 条 | 6 |
| vhdl-3 | 拿一万个倒霉情况轰它 | 六块板子里藏着两块坏的。写一个测试台，一万拍里把两块都抓出来，好板子一块也不冤枉。 | 卡片 ≤ 7 张 | 两块都抓到 ≤ 2400 拍 | 3 |
| vhdl-4 | 不能只信一本账 | 告警和身份操作，两本账同一拍各记一页。一方被改，另一方当场亮红灯，一直亮到两把钥匙一起按下。 | 语句 ≤ 6 句 | 亮灯延迟 ≤ 0 拍（当拍就亮） | 2 |

### Tier `fpga` FPGA · [design and verification](DESIGN-v20-fpga.md)

| id | title | goal | first metric | second metric | guide steps |
|---|---|---|---|---|---|
| fpga-1 | 万能填空表 | 一张表填两次：先是四票里至少三票才亮，再是 ABCD 拼成的数不小于 10 才亮。两次的接线要一样。 | 挪动的线 ≤ 2 根 | 最慢的线 ≤ 4 ns | 6 |
| fpga-2 | 白天合规，夜里变身 | 白天是节能灯：光线暗才亮，有人亮三拍，没人亮两拍。夜里灯灭，没人时 TX = RX 异或 T1 异或 T0。五秒内换完。 | 补丁 ≤ 8 处 | 补丁里改写的格子 ≤ 0 个 | 4 |
| fpga-3 | 把暴躁的闪电驯顺 | 四路开关轮流接闪电：雷在时总有一路接着，最多同开 1 ns，没雷时最多空开 2 ns。十次都要过。 | 延迟合计 ≤ 2 档 | 最满的电容 ≤ 28 格 | 3 |
| fpga-4 | 闪电不听谁指挥 | 八拍雷暴，每拍来电不一样多。排好每拍给谁充几格：电要够分，缓冲不能撑爆，六节都正好充满，闸最多跳十九下。 | 保护闸 ≤ 15 下 | 缓冲最高 ≤ 2 格 | 4 |

### Tier `mc` 多核与存储层次 · [design and verification](DESIGN-v21-mc.md)

| id | title | goal | first metric | second metric | guide steps |
|---|---|---|---|---|---|
| mc-1 | 别等锅刷完才切菜 | 八条指令 12 拍以内念完（原来要 32 拍），两块板报出来的数一个都不能错。 | 隔板和旁路 ≤ 4 个 | 念完 ≤ 11 拍 | 7 |
| mc-2 | 常用工具放手边 | 给两级缓存派好页码的每一位：拿到的页都对，九成以上不用跑仓库。 | 同或门 ≤ 6 个 | 今天的活 ≤ 167 拍 | 4 |
| mc-3 | 卖光了记得喊一声 | 填好规矩表：六处不管谁先谁后，都不许念到旧数；今天的流水 115 拍以内跑完。 | 要做事的规矩 ≤ 6 条 | 今天的流水 ≤ 88 拍 | 3 |
| mc-4 | 全城点亮 | 把二十个街区分给六处一起算，排好总线先问谁，不到 40 秒吐出全图。 | 总线上喊话 ≤ 15 次 | 全图 ≤ 35 秒 | 4 |

### Tier `mod` 现代计算机 · [design and verification](DESIGN-v22-mod.md)

| id | title | goal | first metric | second metric | guide steps |
|---|---|---|---|---|---|
| mod-1 | 一人一间屋，谁也别串门 | 给三家各发一张页表：本子一家一间，该共用的共用，没它事的门关上。哪家发疯都伤不着别人。 | 用到的屋子 ≤ 6 间 | 给出去的权 ≤ 14（只读 1，读写 2） | 6 |
| mod-2 | 谁说了算，写死在硬件里 | 给指令上锁，再排好大门里的卡：王奶奶点着头才关得了灯，两本账都记下，总管钻不了空子。 | 大门里的卡 ≤ 7 张 | 关着中断的时间 ≤ 4 拍 | 4 |
| mod-3 | 我们的第一块大屏 | 用画、擦、搬三种命令，照着暗影拼出一颗电池，一点不差。头两行是内核的自检行，碰不得。 | 命令 ≤ 5 条 | 用时 ≤ 46 拍 | 2 |
| mod-4 | 一个不听电网话的助手 | 给四个数各定一个权重，让助手排出切换先后：备用电不能成负数，急诊要赶在自己的电池用完前。 | 旋钮加起来 ≤ 5 格 | 四夜里急诊的名次加起来 ≤ 5 | 2 |
| mod-5 | 终战：把总开关还给全城 | 排好十二件活的先后，收好总调度的门牌：急诊不断电，60 秒内把它降级成供电所。 | 重来的活 ≤ 0 件 | 全部做完 ≤ 50 秒 | 4 |

In fpga-4 the board trips above **19** clicks. The additional star for the first metric requires at most **15**. The ending keeps 「试玩版」.

### Board coordinates

Positions: put reference-solution components at sensible world coordinates (board 1000×600, inputs
at x≈70, outputs at x≈930, VDD top, GND bottom) so they look tidy when the editor loads them.
