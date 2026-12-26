# Tier 8 design · 微处理器（汇编） (cpu-1 … cpu-7)

All seven levels ship in v2.1. The design notes below retain the background to the original prototype. See §13 for the current editor. `node tools/design-v18/check.js` verifies the seven puzzles with the live level data. The owner’s story pack supplies the narrative and briefs.

**What changes for the player.** The board gets thick wires: a **总线** carries a number of four bits, and one drag joins
all four. With the parts of tiers 2–5 the player builds the four organs of a processor, one a level: the decoder, the
page-turning hand, four registers that share one bus, and the jump. Then the whole machine stands on the board and he
**writes its program**: he taps instruction cards into a list, the assembly text *is* that list, and 「走一拍」 shows
the instruction travel through the wires he laid. It is his machine that runs it, gate by gate, not a picture of one.

## 0. The tier in one table

| # | id | title | the new idea | the test | 零件栏 / cards | hands on | reference | par |
|---|---|---|---|---|---|---|---|---|
| 1 | cpu-1 | 给操作码起外号 (guided) | a code becomes control bits; thick wires | 15 rows: 5 codes × 3 pairs | NOT NAND AND OR NOR XOR | **DEC** | NOT, NOR; 6 wires | 5 / 26 |
| 2 | cpu-2 | 自己翻页的书 (guided) | the program lies in a memory; one line is written bit by bit | 11 steps, 8 different lines | CNT4 REG4 NOT AND OR + twelve switches | **PC** | CNT4; 4 wires; `1001 0000 0011` | 60 / 15 |
| 3 | cpu-3 | 数据搬家公司 | one bus, one speaker at a time | 10 moves | BUF4 DEC24 NOT NAND AND NOR | **RF** | BUF4, 2 DEC24, 16 wires | 33 / 9 |
| 4 | cpu-4 | 学会看脸色拐弯 (boss) | a stored flag decides the next line | a given program of 16 lines on 3 tapes, 74 beats | DLATCH DFF NOT NAND AND OR | **CTL** | DLATCH, 2 AND, 3 NAND; 14 wires | 11 / 52 |
| 5 | cpu-5 | 游泳馆的秘密客人 (guided) | the first program: a loop that counts | 1 tape: twenty times 5, then 9 | MOV ADD SUB OUT JZ JMP | – | 7 instructions | 7 / 51 |
| 6 | cpu-6 | 用加法做乘法 | numbers come in; a sum that grows; start over | 3 tapes of 2 pairs, then 76 more pairs | + IN | – | 9 instructions | 9 / 169 |
| 7 | cpu-7 (boss) | 更相减损 | a decision that is not “is it 0”; a copy to try things on | 4 tapes of 3 pairs, then 64 more pairs | all nine | – | 12 instructions | 12 / 237 |

Par of cpu-1 … cpu-4: cost / delay, as in tiers 2–5. Par of cpu-5 … cpu-7: 指令 / 拍数.

- **Tier**: id `cpu`, name 「微处理器（汇编）」, 「1971 — 1978 年代」, blurb, opening and closing scene: from the script.
- **Stars.** Passing the tests earns one star. The two independent limits are cost and delay on boards, or instruction count and total beats over the tapes on programs. Each limit met adds one star. Empty lines take no instruction slots.
- **The slope.** cpu-1 is guided and has two parts. cpu-2 needs one part and four wires and puts the first instruction in
  the player's hands as twelve switches. cpu-3 is the biggest wiring job and one idea. cpu-4 is the hardest thought of
  the hardware half with six small parts. cpu-5 starts at the bottom again: guided, no wires, one loop. cpu-6 and cpu-7
  add one idea each.
- **What the player gets back here.** Tier 2: MUX (four of them are `SEL4`), XOR and friends. Tier 4: ALU4 with its F1F0
  and its lamp Z. Tier 5: CNT4 (the counter that turns the pages), REG4 (the registers), ACC (the working half of
  cpu-2), DLATCH and DFF (the flag). Tier 7's `CLKGEN` and `POR` are where CLK and RST come from in the story.
- **What it hands on**: `DEC` `PC` `RF` `CTL`, bus wires, the program editor with its cards, strip, listing and step bar,
  a table of bits one can switch: tiers 9–12 are built out of these (appendix A).
- **Engine and screen work**: ten items (§8). The engine part is a port of code that runs.

What it takes to enter a reference with a finger (counted by `check.js`, with fresh cards as in §6.4):

| level | parts to place | wires to drag | other taps |
|---|---|---|---|
| cpu-1 | 2 | 6 | – |
| cpu-2 | 1 | 4 | open the line, 4 switches |
| cpu-3 | 3 | 16 | – |
| cpu-4 | 6 | 14 | – |
| cpu-5 | 7 cards | – | 2 registers, 15 steps of a number, 2 targets: 26 taps in all |
| cpu-6 | 9 cards | – | 6 registers, 3 targets: 18 |
| cpu-7 | 12 cards | – | 9 registers, 8 steps of a number, 4 targets: 33 |

What the thick wire saves is above all the picture: the fixed boards of cpu-1 … cpu-4 would carry 6 to 24 lines more, the
machine of the programs 79 instead of 37.

## 1. History (verified dates)

### 1.1 What was checked

| Year | What (checked) | Source | Where it shows |
|---|---|---|---|
| c. 300 BC | Euclid, Elements VII 1–2: take the smaller number from the larger, again and again | en.wikipedia.org (Euclidean algorithm) | cpu-7 |
| 1st c. | 《九章算术》, 约分术: 「可半者半之；不可半者，副置分母、子之数，以少减多，更相减损，求其等也。以等数约之。」 The book was finished by the 1st century | legacy-www.math.harvard.edu/~knill (ninechapters1.pdf); en.wikipedia.org (The Nine Chapters) | cpu-7: title and 历史档案 |
| 1945 | “First Draft of a Report on the EDVAC”, 30 June 1945: program and numbers in one memory | computerhistory.org/tdih/june/30 | cpu-2, 历史档案 of the script |
| 1947 | Booth and Britten, “Coding for A.R.C.”, September 1947: called the first published assembly language; Kathleen Britten became Kathleen Booth in 1950 | albert.ias.edu (the report's record); en.wikipedia.org (Automatic Relay Calculator); mathshistory.st-andrews.ac.uk | reserve, see below |
| 1949 | EDSAC runs its first program on 6 May 1949. Orders are typed as a letter and a decimal address (A add, S subtract); 31 wired “initial orders” by David Wheeler turn them into bits | cl.cam.ac.uk/events/EDSAC99; cl.cam.ac.uk/relics/orders.notes.html; people.computing.clemson.edu/~mark/edsac.html | why cards have names (§4.2) |
| 1951 | Maurice Wilkes: control bits as a table in a memory (“microprogramming”), Manchester | moca.ncl.ac.uk/firmware/uprog.html; en.wikipedia.org (Maurice Wilkes) | the decoder that is a table: left to fpga-1 (§4.3) |
| 1969–71 | Busicom asks Intel for twelve chips, Intel answers with four; the 4004 is advertised in Electronic News on 15 November 1971: 2 300 transistors, 4 bits, program in a ROM of its own | intel.com (museum story of the 4004); computerhistory.org/tdih/november/15; en.wikipedia.org (Intel 4004) | era; size of our machine (§5.6) |
| 1972, 1974 | 8008 (April 1972), 8080 (1974) | intel.com (the 8008; 50 years 8080) | era |
| 1975 | Altair 8800: Popular Electronics, January 1975; no keyboard, no screen; switches and lamps, “DEPOSIT NEXT”; the manual's first program adds two numbers | en.wikipedia.org (Altair 8800); ubuntourist.codeberg.page/Altair-8800 (the manual) | the twelve switches of cpu-2; cpu-6 历史档案 |
| 1975 | MOS 6502: September 1975, 25 dollars; `#` in front of a number, as in our text | en.wikipedia.org (MOS Technology 6502) | the `#` of §4.4 |
| 1976 | PIC1650 (General Instrument): instruction words of 12 bits | tcm.computerhistory.org (Chap35 PIC1650) | our word length is not odd (§4.2) |
| 2003 | 渡波郁, 『CPUの創りかた』: a processor of ten chips, 4 bits, 12 instructions, one instruction a beat | qiita.com/ymeguro (a build); scrapbox.io/10cho (the book) | weighed in §4.3 |

### 1.2 历史档案, era, blurb
The owner's version de1b2c2 has a history note for every main level of the script, so five of the seven are his and
stay as they are (his sources: `text/history-sources.md`). Two are ours, for the two levels that are not in the script:

| level | whose | text | characters |
|---|---|---|---|
| cpu-1 | script | 早期通用处理器的译码器把指令里的几位“操作码”翻译成控制总线开关信号，这也是汇编语言里 ADD、SUB 等助记符的由来。 | 60 |
| cpu-2 | script | 冯·诺依曼结构的核心之一，是把指令和数据存在同一片存储空间里，靠程序计数器（PC）按顺序一条条取出执行。 | 52 |
| cpu-3 | script | 德州仪器的 74LS670 里正好有四个四位寄存器。关掉读使能，输出引脚就进入“高阻态”，既不拉高也不拉低，把总线让给别的芯片。 | 64 |
| cpu-4 | script | 条件跳转（Branch）是图灵完备计算机的灵魂——没有它，再快的机器也只是超级计算器；有了它，程序才学会“看情况办事”。 | 60 |
| cpu-5 | script | 1976 年问世的 Z80 有条循环指令 DJNZ，把寄存器 B 里的数减 1，结果不为 0 就跳转。让 B 从 20 开始，每办完一户就用它往回跳，正好跑完这二十户。 | 84 |
| cpu-6 | **ours** | 1975 年的 Altair 8800 没有键盘，也没有屏幕，程序靠面板上的一排开关一位一位拨进去。说明书里教的第一个程序，就是把两个数加起来。 | 72 |
| cpu-7 | **ours** | 约两千年前的《九章算术》教人约分：“以少减多，更相减损，求其等也。” “等”就是最大公约数。欧几里得的《几何原本》里也有同样的办法。 | 66 |

- All five of his fit the boards: the 74LS670 of cpu-3 *is* the part `RF` (four registers of four bits, outputs that fall
  silent); the DJNZ of cpu-5 is our `SUB` + `JZ` + `JMP` in one, with a register that can hold 20, which ours cannot:
  that is the puzzle of the level.
- One nuance: his note for cpu-2 speaks of program and data in one memory (EDVAC). Our machine keeps the program in a
  memory of its own, as the 4004 did. Nothing on the board contradicts the note; nothing to change.
- **Reserve** (checked, not used; for side levels): the sixteen pins of the 4004 and its four shared lines (address,
  instruction and data take turns: three clocks, two, three); Britten and Booth 1947; the initial orders of EDSAC.

## 2. The script and the board

### 2.1 What the script fixes
Said aloud in the dialogues, therefore true in the game and **frozen**: the codes `0001 ADD`, `0010 SUB`, `0100 MOV`; the
registers `R0`–`R3`; one shared bus on which one speaks at a time; the program counter that counts 0, 1, 2, 3 …; the flag
`Z`; `JZ` and `JMP`; the uses of the registers (R0 password, R1 floor, R2 tries, R3 waste bin).

### 2.2 Script, board, 题面
The 题面 stands above the goal and is the owner's. **None of the five has to be changed.** The goal line is ours: it says
the exact task of the board.

| level | 题面 (script, unchanged) | what the dialogue says about it | what the level asks on the board | where board and words differ |
|---|---|---|---|---|
| cpu-1 | 以前拨 F1F0 换算法，现在让机器自己读二进制指令。搭指令译码器：把操作码（Opcode）翻成控制信号，决定做加、减、与、或还是搬运数据。 | “0001 叫 ADD，0010 叫 SUB，0100 叫 MOV … 加、减、搬砖”; “塞进 0010，它连想都不想就自己切到减法档了” | From OP make F1, F0 and MV for ALU4 and a selector; five codes, three pairs of numbers each | Nothing. AND and OR (0101, 0110) are named by the 题面, their codes are ours. One can put in 0010 by hand and see F1F0 = 11 |
| cpu-2 | 把第 5 层的计数器升级成程序计数器（PC）：每执行完一条指令自动加 1，指向下一条存储单元，形成取指循环。 | “0 号、1 号、2 号、3 号……一条接一条念下来了”; “只会一条道走到黑，不会拐弯” | CNT4 turns the pages of the program memory; RST puts it on line 0; the player fills in line 3 himself, twelve switches | The word 升级: here the counter gets its reset wire and its place in the machine; the chip `PC` he then owns has both built in |
| cpu-3 | 把几组四位寄存器并成寄存器堆（R0–R3），接上共享总线，听译码器指挥倒腾中间结果。 | “两家抽屉一块往外倒非撞车不可，得排好谁先说谁闭嘴”; “来回搬了十趟，一个数都没撞丢” | Two “who”: who speaks (S), who listens (D); a number N may speak too. Ten moves are tested, as she says | 听译码器指挥: the orders come from switches S, D, NUM and from the steps, the instruction decoder joins in at cpu-4 |
| cpu-4 | 接入第 4 层做过的报零灯 Z（零标志位），实现 JZ（结果为零就跳转）和 JMP（无条件跳转），让汇编程序能做判断和循环。 | “得立刻换频段重试三次，不通就撤”; “两数一减等于零就是暗号对上，直接跳去开门”; “不对就自动绕回来重算，对上咔哒就跳出去” | Store Z, jump on JMP always, on JZ when the stored Z is 1. The test is her program: password in R0, floor in R1, three tries in R2, R3 the waste bin | Nothing. “换频段” is not on the board (no part of it is a radio) |
| cpu-5 | 整合成迷你微处理器，写下并运行第一段真正的汇编程序：循环伪造老小区二十台泡泡座椅和门禁的离线合规心跳，全部上报成“正在游泳馆放松”，悄悄解锁楼门。 | “敲完最后一行助记符”; “那二十户定位……全改成市郊游泳馆”; “这回得一次跑通” | Report 5 (the pool) twenty times, then 9 (open the door) | The heartbeats are numbers on the printer: 5 = 正在游泳馆放松, 9 = 开门, written beside the numbers. “二十台座椅和门禁” = twenty fives and one nine |

### 2.3 The last two programs
After the guided loop, cpu-6 introduces input and multiplication by addition. The last program uses bitwise operations to compare numbers. Both have story scenes and short first-use guides.

## 3. The levels

Notation: **bold** pins and lamps are thick (four lines, §5.2). Boards are 1000 × 600 units, grid 20, every part at least
20 units from its neighbour; positions are in `levels-v18.js`. `X1 …` are the player's parts, the others are fixed. “Also
builds” lists other right answers with their stars; “mistakes” are wrong answers a player really gives, each with the
sentence the red card shows (made by `say.js` from the verdict, printed by `check.js`).

### 3.1 cpu-1 给操作码起外号（指令译码器）(guided) → `DEC`

**题面** (script): 以前拨 F1F0 换算法，现在让机器自己读二进制指令。搭指令译码器：把操作码（Opcode）翻成控制信号，决定做加、减、与、或还是搬运数据。
**目标**　读取操作码 OP，输出 F1、F0 和 MV，让 Y 等于这条指令的结果。MV = 1 时做搬运，Y = B。只考察表里的五个操作码。

- **Board**: `OP3` `OP2` `OP1` `OP0` **`A`** **`B`** → **`Y`**. Fixed: `XALU` ALU4 and `XSEL` SEL4 with their buses (A and B into the ALU, the ALU's Y and B
  into the selector, the selector's Y to the lamp). Open: `F1` `F0` of the ALU and `S` of the selector, called `MV` in the
  netlist. OP3 … OP0 are four switches with a caption that names the code (`0001 ADD`), A and B are number symbols.
- **The table on the left** (操作码表) replaces the 真值表 head of this level; its rows are the test, in numbers:

| 操作码 | 外号 | 要做的事 |
|---|---|---|
| 0001 | ADD 加 | Y = A + B |
| 0010 | SUB 减 | Y = A − B |
| 0100 | MOV 搬 | Y = B |
| 0101 | AND 与 | 每一位都是 1 才得 1 |
| 0110 | OR 或 | 有一个 1 就得 1 |

- **Test**: fifteen rows, values as numbers (按数) or bits (按位):

| OP | three rows: Y must be |
|---|---|
| 0001 ADD | A = 9, B = 5 → **14**; A = 12, B = 10 → **6**; A = 3, B = 13 → **0** |
| 0010 SUB | A = 9, B = 5 → **4**; A = 12, B = 10 → **2**; A = 3, B = 13 → **6** |
| 0100 MOV | A = 9, B = 5 → **5**; A = 12, B = 10 → **10**; A = 3, B = 13 → **13** |
| 0101 AND | A = 9, B = 5 → **1**; A = 12, B = 10 → **8**; A = 3, B = 13 → **1** |
| 0110 OR | A = 9, B = 5 → **13**; A = 12, B = 10 → **14**; A = 3, B = 13 → **15** |

- **零件栏**: `NOT` `NAND` `AND` `OR` `NOR` `XOR`. **Unlocks**: `DEC` 指令译码器.
- **Reference** (2 parts, 6 wires, par cost 5 / delay 26). F0 = OP1, F1 = NOT OP2, MV = NOR(OP1, OP0):

```spice
X1 OP2 F1 NOT
X2 OP1 OP0 MV NOR
V1 OP1 F0 DC 0
```

- **Why this par**: `search.js` goes through every circuit of these gates: 5 is the least, and it is reached in one way
  only. The delay is the ALU's 22 + the selector's 3 + 1.
- **Also builds**: “MOV 认全三位” (cost 7, delay 26) → ★★; “MV 用 OR 加 NOT” (cost 5, delay 26) → ★★★.
- **New**: a number that says what to do; thick wires. One code out of the table is no surprise: 0000, 0011 and 0111 are
  not asked for, the goal says so.

| wrong circuit | what the player reads |
|---|---|
| F0 看错了一位（接了 OP0）：ADD 变成减 | 0001 ADD，A = 9，B = 5：Y 应为 14，实际是 4 |
| F1 少了 NOT：加减和与或对调了 | 0001 ADD，A = 9，B = 5：Y 应为 14，实际是 1 |
| 看到 OP2 是 1 就当搬运：与和或也变成搬运 | 0101 AND，A = 9，B = 5：Y 应为 1，实际是 5 |
| MV 空着：MOV 搬不过来 | 0100 MOV，A = 9，B = 5：Y 应为 5，实际是 1 |
| 后两位里有 0 就当搬运（NAND）：加减也变成搬运 | 0001 ADD，A = 9，B = 5：Y 应为 14，实际是 5 |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 以前要靠你手动拨 F1F0 来换算法，现在机器只拿到一个四位操作码。先看表：0001 是 ADD，0010 是 SUB。 | `codes` | `next` |
| 2 | 画面上的粗线是总线，一根就能顶四根，像 A、B、Y 这样的四位数都走总线。细线还是一根只管一位。 | `comp:XALU` | `next` |
| 3 | 减法和或运算都要求 F0 = 1，而它们操作码里的 OP1 也刚好都是 1。所以直接把 OP1 接到 F0。 | `input:OP1` | `wire:IN:OP1.P-XALU.F0` |
| 4 | 再看 F1，它和 OP2 正好相反。从零件栏放一个非门 NOT 到画布上。 | `palette:NOT` | `placed:NOT` |
| 5 | 把 OP2 接进这个 NOT，再把 NOT 的输出接到 F1 上。 | `pin:XALU.F1` | `wire:X1.Y-XALU.F1` |
| 6 | 现在还差控制线 MV，它控制选择器的 S：为 1 就直接搬运 B。哪些行应该为 1？接好后点「运行测试」。 | `pin:XSEL.S` | `ran` |

**提示**

1. 把五个操作码竖着排在一起，一列一列地找规律。最前面那一位 OP3 在这五行里全都是 0，先不用管它。
2. 加和减两行的 OP2 是 0，与和或两行是 1；减和或两行的 OP1 都是 1。对照运算器的 F1F0：00 与、01 或、10 加、11 减。
3. 所以 F0 就是 OP1，F1 是 OP2 取反。现在只剩下 MV 了：五行里只有 MOV 要求它是 1，把它的后两位和另外四行比一比？
4. 把 OP2 经过一个 NOT 接到 F1，把 OP1 直接接到 F0。再把 OP1 和 OP0 接进一个 NOR，输出接到 MV。这样低两位都是 0 时就会搬运 B。

The step hint 3 leaves: MV = NOR(OP1, OP0).

### 3.2 cpu-2 自己翻页的书（程序计数器 PC 与取指）(guided) → `PC`

**题面** (script): 把第 5 层的计数器升级成程序计数器（PC）：每执行完一条指令自动加 1，指向下一条存储单元，形成取指循环。
**目标**　接好取指电路：RST 让机器回到第 0 行开始念，每来一次 CLK 往下念一行。把第 3 行的 ADD R0,#3 拨成十二位。

- **Board**: `RST` `CLK` → **`LINE`** **`R0`**. Fixed: `XROM` ROM (the program memory), `XDEC` DEC, `XACC` ACC, wired to each other and to CLK:
  the machine's back half, which carries out whatever line it is given. Missing: the hand that turns the pages.
- **The program** (lines 8 … 15 are empty). Line 3 is open: the player fills it in, twelve switches (§6.3):

```
 0  1100 0000 1001  MOV R0,#9
 1  1001 0000 0100  ADD R0,#4
 2  1010 0000 0110  SUB R0,#6
 3  1001 0000 0011  ADD R0,#3      <- the open line
 4  1101 0000 1100  AND R0,#12
 5  1110 0000 0001  OR R0,#1
 6  1010 0000 1001  SUB R0,#9
 7  1100 0000 1111  MOV R0,#15
```

- **Test**: eleven steps. A step sets RST, looks, gives one CLK pulse, looks again:

| step | what | line read (before the edge) | after the edge: LINE, R0 |
|---|---|---|---|
| 1 | RST = 1 | – | 0 |
| 2 | `MOV R0,#9` | 0 | 1, 9 |
| 3 | `ADD R0,#4` | 1 | 2, 13 |
| 4 | `SUB R0,#6` | 2 | 3, 7 |
| 5 | `ADD R0,#3` | 3 | 4, 10 |
| 6 | `AND R0,#12` | 4 | 5, 8 |
| 7 | `OR R0,#1` | 5 | 6, 9 |
| 8 | `SUB R0,#9` | 6 | 7, 0 |
| 9 | `MOV R0,#15` | 7 | 8, 15 |
| 10 | RST = 1 | – | 0 |
| 11 | `MOV R0,#9` | 0 | 1, 9 |

- **零件栏**: `CNT4` `REG4` `NOT` `AND` `OR`. **Unlocks**: `PC` 程序计数器 (CNT4 with a reset pin that wins over LD).
- **Reference** (1 part, 4 wires, par cost 60 / delay 15). A counter whose D is open loads 0000 when LD = 1, so RST goes to LD:

```spice
X1 0 RST CLK LINE[3:0] CNT4
V1 LINE[3:0] A[3:0] DC 0
```

- **Why this par**: nothing else in the 零件栏 counts; CNT4 costs 60. The delay is counter 6 + memory 6 + decoder 3.
- **Also builds**: “第 3 行写成 MOV R0,#10” (cost 60, delay 15) → ★★★ (the numbers are right, and it is a fair answer).
- **New**: a program is a list of numbers in a memory; an address chooses the line; `#` and the first bit of the code.
- **Why ACC**: it is the working half of a machine with one register, and the player made it himself in tier 5. With only
  one register on the board `ADD R1,#3` cannot be right: the check says so in its own sentence (`regs: 1`).
- Of the twelve switches ten matter. The last two of the middle group do nothing beside a number; the reading beside
  them says 「R0 收」 and no more.

| wrong circuit | what the player reads |
|---|---|
| 没接 RST：上电以后停在哪一行谁也不知道 | 第 1 步 RST 之后，行号 LINE 应为 0，实际是未知 |
| 第 3 行没填 | 第 5 步 ADD R0,#3 之后，R0 应为 10，实际是 0 |
| 第 3 行写成 0001 0000 0011：忘了把最前面一位改成 1，机器没用后面的数 | 第 5 步 ADD R0,#3 之后，R0 应为 10，实际是 7 |
| 第 3 行写成减 | 第 5 步 ADD R0,#3 之后，R0 应为 10，实际是 4 |
| 第 3 行写成 ADD R1,#3：数是对的，可是这块板上没有 R1 | 数都对，可是第 3 行写的是 ADD R1,#3：这块板上只有 R0 |
| RST 和 CLK 接反了 | 第 1 步 RST 之后，行号 LINE 应为 0，实际是未知 |
| Q 又接回 D：RST 时装进去的还是那个未知数 | 第 1 步 RST 之后，行号 LINE 应为 0，实际是未知 |
| 用寄存器代替计数器：行号不会加 1 | 第 2 步 MOV R0,#9 之后，行号 LINE 应为 1，实际是 0 |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 机器的后半截已经接好了，只要给它一行指令，它就照着做一次。现在缺一只自动翻页的手，放一个 CNT4。 | `palette:CNT4` | `placed:CNT4` |
| 2 | 把 CNT4 的输出 Q 拖到程序存储器的 A 上。粗线总线一次就能接好四根线。 | `pin:XROM.A` | `wire:X1.Q-XROM.A` |
| 3 | 把 LINE 灯也接上 Q，这样就能看见现在读到第几行了。 | `output:LINE` | `wire:X1.Q-OUT:LINE.P` |
| 4 | 把 CLK 接到时钟。这样每来一次 CLK 脉冲，行号就会自动加 1。 | `input:CLK` | `wire:IN:CLK.P-X1.CLK` |
| 5 | 第 3 行要写 ADD R0,#3。ADD 是 0001，要用本行的数，最前面一位就拨成 1。后四位是这个数。 | `rom:XROM.3` | `data:XROM.3` |
| 6 | 刚上电时停在哪一行谁也不知道。RST = 1 时必须回到第 0 行，想想 RST 该接哪只脚？接好按「运行测试」。 | `input:RST` | `ran` |

**提示**

1. 刚通电的时候，计数器停在哪一行是说不准的。得先让 RST 把它拉回第 0 行，再谈往下逐行读取。
2. 计数器的输出 Q 就是当前的行号：用一根总线把它送到程序存储器的 A，再送到 LINE 灯。D 端空着不接，读出来就是 0000。
3. 把 RST 接到 LD。第 3 行前四位是操作码：ADD 是 0001，要是想用这一行自带的数字，就把最前面一位改成 1。中间四位是 R0 全为 0，后四位呢？
4. CNT4 的 CLK 接时钟，LD 接 RST，D 端留空；Q 同时接 LINE 和程序存储器的 A。第 3 行拨成 1001 0000 0011，这就是 ADD R0,#3。

The step hint 3 leaves: N = 3 = 0011 behind 1001 0000.

### 3.3 cpu-3 数据搬家公司（寄存器堆与共享总线）→ `RF`

**题面** (script): 把几组四位寄存器并成寄存器堆（R0–R3），接上共享总线，听译码器指挥倒腾中间结果。
**目标**　四个寄存器共用一条总线：S 选中的那个把数送上总线，D 选中的那个把数存下来。NUM = 1 时，四个寄存器都不往总线上送数，改由 N 来送。

- **Board**: `S1` `S0` `NUM` `D1` `D0` **`N`** `CLK` → **`BUS`**. Fixed: `XR0` … `XR3`, four TREG4 (REG4 with a three-state door behind it). All four Q and all
  four D hang on the one bus, CLK reaches all four. Open: every LD, every EN, and N.
- S1 S0 name the one who speaks, D1 D0 the one who listens (captions `R0` … `R3` under both pairs); NUM = 1: the number N
  speaks instead of a register.
- **Test**: ten moves, one CLK pulse each; the lamp BUS is read before the edge. The first six fill three registers and
  swap R0 and R1 by way of R3, the waste bin. S and N carry junk whenever they should not matter:

| step | what | S | NUM | D | N | on the bus |
|---|---|---|---|---|---|---|
| 1 | `MOV R0,#6` | 1 | 1 | 0 | 6 | 6 |
| 2 | `MOV R1,#13` | 0 | 1 | 1 | 13 | 13 |
| 3 | `MOV R2,#3` | 3 | 1 | 2 | 3 | 3 |
| 4 | `MOV R3,R1` | 1 | 0 | 3 | 10 | 13 |
| 5 | `MOV R1,R0` | 0 | 0 | 1 | 11 | 6 |
| 6 | `MOV R0,R3` | 3 | 0 | 0 | 10 | 13 |
| 7 | `MOV R3,#10` | 2 | 1 | 3 | 10 | 10 |
| 8 | `MOV R0,R2` | 2 | 0 | 0 | 8 | 3 |
| 9 | `MOV R2,R1` | 1 | 0 | 2 | 11 | 6 |
| 10 | `MOV R1,R3` | 3 | 0 | 1 | 15 | 10 |

- **零件栏**: `BUF4` `DEC24` `NOT` `NAND` `AND` `NOR`. **Unlocks**: `RF` 寄存器堆.
- **Reference** (3 parts, 16 wires, cost 33 / delay 9). The first DEC24 reads S and selects one EN, with NUM on OFF. The second reads D and selects one LD. Its OFF stays low. BUF4 lets N drive BUS when NUM is high.

```spice
X1 N[3:0] NUM BUS[3:0] BUF4
X2 S1 S0 NUM R0_EN R1_EN R2_EN R3_EN DEC24
X3 D1 D0 0 R0_LD R1_LD R2_LD R3_LD DEC24
```

- **Why this par.** Two decoders use 13 units each and the buffer uses 7. This gives three stars to the direct construction in the hints. Replacing the receiving decoder with two NOT and four AND gates costs 30. A further simplification reaches 29. Both have delay 9 and also earn three stars.
- **New**: a wire on which several could speak; an output that can fall silent. When two speak, the bus turns red and the
  two are named, live, before any test runs.

| wrong circuit | what the player reads |
|---|---|
| NUM = 1 时寄存器没闭嘴：两家一起往外倒，撞车 | 第 1 步 MOV R0,#6：R1 和 X1 一起在总线上说话，撞车了 |
| N 没过三态门，直接接上总线：它一直在说 | 第 4 步 MOV R3,R1：R1 和 N 一起在总线上说话，撞车了 |
| 说和听接反了：D 管 EN，S 管 LD | 第 4 步 MOV R3,R1：总线上应为 13，实际是 3 |
| 译码器的两位接反了：1 号和 2 号对调 | 第 4 步 MOV R3,R1：总线上应为 13，实际是 3 |
| 四个 LD 都接 Y0：搬一次，四个一起收 | 第 4 步 MOV R3,R1：总线上应为 13，实际是 6 |
| N 没有接上来：该 N 说话时总线上没有人 | 第 1 步 MOV R0,#6：总线上应为 6，实际是 0 |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 这四个都是三态寄存器：LD = 1 时存下总线上的数，EN = 1 时把数送上总线。它们的出口全接在同一条总线上。 | `comp:XR0` | `next` |
| 2 | 要是两家同时往总线上送数，数据就会撞车，总线会变红，谁的数都听不清。得自己排好顺序，一次只让一家送。 | `output:BUS` | `next` |
| 3 | 二四译码器：A1A0 是几，第几根 Y 就是 1。四个里只点一个名，正好用它。 | `palette:DEC24` | `next` |
| 4 | N 会一直说。三态门管住它：EN = 1 才放它上总线。 | `palette:BUF4` | `next` |

**提示**

1. 同一时间总线上只允许一家送数。“谁来送数”和“谁来存数”是两件独立的事，各自需要一个二四译码器。
2. S1S0 是几，第几个寄存器的 EN 就必须是 1；D1D0 是几，第几个的 LD 就必须是 1。译码器工作时，四根输出 Y 里只有一根是 1，刚好一根管一个。
3. 数 N 要送上总线，也得经过三态门，EN 接 NUM。不过 NUM = 1 时，寄存器还在送数，两边会撞在一起。看看管 S 的译码器，能不能用它空着的那个引脚让寄存器先停下来？
4. 把 NUM 拨成 1 看看：此时 BUF4 必须打开，四个寄存器的 EN 必须全关。译码器上有个 OFF 引脚，正好能让它的四个输出一起归零。
5. D 选择谁来存数，和 NUM 没有关系。让另一个译码器一直听 D1、D0 的，把四根输出 Y 按编号接到四个寄存器的 LD。
6. 数 N 经 BUF4 送上 BUS。两个 DEC24 分别接 S 和 D，四根 Y 按编号接 EN 和 LD。NUM 接 BUF4 的 EN 和管 S 的 OFF，管 D 的 OFF 留空。

The step hint 3 leaves: NUM also goes to OFF of the speaking decoder.

### 3.4 cpu-4 学会看脸色拐弯（条件跳转与 Z 标志）(boss of the hardware half) → `CTL`

**题面** (script): 接入第 4 层做过的报零灯 Z（零标志位），实现 JZ（结果为零就跳转）和 JMP（无条件跳转），让汇编程序能做判断和循环。
**目标**　让机器学会跳转：JMP 一定跳到第 N 行；JZ 只有最近一次算出来是 0 时才跳，就算中间隔着别的指令也不能忘。

- **Board**: `RST` `CLK` **`IN`** → **`LINE`** **`OUT`** `WR` `RD`. Fixed: `XPC` PC, `XROM` ROM, `XEX` EX (执行部件: decoder, registers, bus and ALU of the levels
  before, in one chip, so that the board fits a phone). Open: `D` and `LD` of the PC; the lamps `Z` and `CAL` of the EX.
- **The program is given** and is Xiaofu's own: three tries, then give up. It stands beside the board with its remarks:

```
 0  1100 0000 0110  MOV R0,#6 ; 密码
 1  1100 0100 0001  MOV R1,#1 ; 楼层
 2  1110 0100 1000  OR R1,#8  ; 加上开门的记号
 3  1100 1000 0011  MOV R2,#3 ; 能试三次
 4  1000 1100 0000  IN R3     ; 收一个暗号
 5  1101 1100 0111  AND R3,#7 ; 擦掉最高位的干扰
 6  0010 1100 0000  SUB R3,R0 ; 和密码比
 7  0111 0000 1100  JZ 12     ; 对上了，去开门
 8  1010 1000 0001  SUB R2,#1 ; 少一次
 9  0011 0010 0000  OUT R2    ; 报还剩几次
10  0111 0000 1110  JZ 14     ; 一次不剩，撤
11  1111 0000 0100  JMP 4     ; 再收一个
12  0011 0001 0000  OUT R1    ; 开门
13  1111 0000 0000  JMP 0     ; 等下一位
14  1011 0000 1111  OUT #15   ; 撤的记号
15  1111 0000 0000  JMP 0     ; 等下一位
```

- **Test**: three tapes; the machine must go through the same lines as the instruction set says, 74 beats in all:

| tape | takes | must report |
|---|---|---|
| 第一次就对 | 6 | 9 |
| 第二次才对，后面还有一位 | 2 14 6 | 2 9 9 |
| 三次都不对，撤，再来一位 | 7 0 5 6 | 2 1 0 15 9 |

- **零件栏**: `DLATCH` `DFF` `NOT` `NAND` `AND` `OR`. **Unlocks**: `CTL` 控制器 (the decoder with everything it has learned since).
- **Reference** (6 parts, 14 wires, par cost 11 / delay 52). A latch holds Z, open while the ALU calculates (CAL = 1); three ones
  behind OP3 mean “jump”; LD = that AND (OP3 OR the stored Z), made of NAND:

```spice
X1 Z CAL N1 DLATCH
X2 OP2 OP1 N2 AND
X3 N2 OP0 N3 AND
X4 N3 OP3 N4 NAND
X5 N3 N1 N5 NAND
X6 N4 N5 LD NAND
V1 D[3:0] N[3:0] DC 0
```

- **Why this par**: `search.js`: no jump logic costs less than 7, for all 32 cases, and also for the 17 the program can
  show. The latch costs 4, a DFF with its selector 12.
- **Other builds.** 「J 与 (OP3 或 Z)」 costs 13 with delay 54 (★). 「锁存器只在 CLK = 0 时开门」 costs 14 with delay 52 (★★). In the reference, CAL falls before the new Z arrives.
- **New**: a result of the past decides the way. An `OUT` stands between `SUB` and the second `JZ` on purpose: a flag
  that is stored every beat has forgotten by then.
- The program was chosen by a search over jump logics so that nothing cheaper than the right one runs it: both kinds of
  OUT, AND, OR, and a JMP reached while the stored Z is 1 are all in it.

| wrong circuit | what the player reads |
|---|---|
| 没有存 Z，直接看运算器的 Z：念到 JZ 时它已经在算别的了 | 「第一次就对」第 8 拍：第 7 行 JZ 12，存着的 Z 应为 1，下一行应是第 12 行，实际到了第 8 行 |
| 每一拍都存 Z：SUB 和 JZ 之间隔着一条 OUT，就忘了 | 「三次都不对，撤，再来一位」第 27 拍：第 10 行 JZ 14，存着的 Z 应为 1，下一行应是第 14 行，实际到了第 11 行 |
| JMP 也要看 Z：不是 0 就跳不回去 | 「第二次才对，后面还有一位」第 12 拍：第 11 行 JMP 4 之后应到第 4 行，实际到了第 12 行 |
| 没看 Z：JZ 也一定跳 | 「第二次才对，后面还有一位」第 8 拍：第 7 行 JZ 12，存着的 Z 应为 0，下一行应是第 8 行，实际到了第 12 行 |
| 只看了 OP1、OP0：OUT 也成了跳转 | 「第二次才对，后面还有一位」第 17 拍：第 12 行 OUT R1 之后应到第 13 行，实际到了第 0 行 |
| N 没接到 PC 的 D：一跳就回第 0 行 | 「第一次就对」第 8 拍：第 7 行 JZ 12，存着的 Z 应为 1，下一行应是第 12 行，实际到了第 0 行 |
| 不是 0 才跳：NAND 前面多了一个 NOT | 「第一次就对」第 8 拍：第 7 行 JZ 12，存着的 Z 应为 1，下一行应是第 12 行，实际到了第 8 行 |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | EX 把前几关的零件装在了一起。点一下它，看 Z 和 CAL 说的是什么。 | `comp:XEX` | `next` |
| 2 | 按「走一拍」，走到第 7 行的 JZ，看看它会去哪里。 | `step` | `stepped:7` |

**提示**

1. JZ 问的是最近一次运算的结果。可是念到 JZ 那一行的时候，运算器可能已经去忙别的事了，所以 Z 的值必须先存起来。
2. 只有 CAL = 1 的那一拍才真的算过数，这时候才该更新存着的 Z，别的时候要守住旧值。把目标行号 N 接到 PC 的 D，让 LD = 1 就能跳过去。
3. 操作码后三位都是 1 才是跳转指令：最前面一位是 1 就是 JMP（一定跳），是 0 就是 JZ（要看存着的 Z）。把这两种“该跳”合成一根线，接到 LD。
4. 先让运算结果等于 0，再执行一次数据搬运。这时实时 Z 可能已经变了，但跳转要看的还是上一次运算的结果，所以只在 CAL 有效时更新锁存器。
5. 把 OP2、OP1、OP0 取与，就得到了“是跳转指令”。然后一条路再看 OP3，另一条路看锁存下来的 Z，只要任何一条成立就拉高 LD 装入新地址。
6. 用 DLATCH 在 CAL 有效时保存 Z。当 OP2、OP1、OP0 全为 1 时，只要 OP3 或存下来的 Z 为 1 就拉高 LD，同时把跳转地址 N 接到 PC 的 D。

The step hint 3 leaves: LD = J · (OP3 + Z).

### 3.5 The machine of the program levels

From cpu-5 on the board is finished and fixed: every chip on it is one the player built or met, wired as he wired it.
`RST` `CLK` **`IN`** → **`OUT`** `WR` `RD`. Parts: `XPC` PC, `XROM` ROM, `XCTL` CTL, `XN` BUF4, `XI` BUF4, `XRF` RF, `XALU` ALU4, `XSEL` SEL4, `XZ` REG1, `XOUT` REG4. Together 556 NAND without the program memory, 37 wires. The left half fetches (PC → ROM → CTL), the middle remembers and
calculates (RF, ALU4), the right half chooses, stores and reports (SEL4, REG1 for Z, REG4 for the printer).

```spice
* A[3:0] = A[3] A[2] A[1] A[0]
* PC: D[3:0] LD R CLK -> Q[3:0]
* ROM: A[3:0] -> OP3 OP2 OP1 OP0 R[3:0] N[3:0]
* CTL: OP3 OP2 OP1 OP0 ZF -> F1 F0 MV WE CAL EN RD WR JP
* RF: R[3:0] DI[3:0] WE OFF CLK -> A[3:0] B[3:0]
* ALU4: F1 F0 A[3:0] B[3:0] -> C Y[3:0] Z
* SEL4: A[3:0] B[3:0] S -> Y[3:0]
* REG1: D LD CLK -> Q
* REG4: D[3:0] LD CLK -> Q[3:0]
.SUBCKT CPU6 RST CLK IN[3:0] OUT[3:0] WR RD
XPC N[3:0] JP RST CLK PC[3:0] PC
XROM PC[3:0] OP3 OP2 OP1 OP0 R[3:0] N[3:0] ROM
+ DATA=X$800 840 C80 180 A41 707 F03 320
+ F00$
XCTL OP3 OP2 OP1 OP0 ZF F1 F0 MV WE CAL EN RD WR JP CTL
XN N[3:0] EN BUS[3:0] BUF4
XI IN[3:0] RD BUS[3:0] BUF4
XRF R[3:0] DI[3:0] WE OP3 CLK A[3:0] BUS[3:0] RF
XALU F1 F0 A[3:0] BUS[3:0] C Y[3:0] Z ALU4
XSEL Y[3:0] BUS[3:0] MV DI[3:0] SEL4
XZ Z CAL CLK ZF REG1
XOUT BUS[3:0] WR CLK OUT[3:0] REG4
```

### 3.6 cpu-5 游泳馆的秘密客人（第一段脱网汇编程序）(guided)

**题面** (script): 整合成迷你微处理器，写下并运行第一段真正的汇编程序：循环伪造老小区二十台泡泡座椅和门禁的离线合规心跳，全部上报成“正在游泳馆放松”，悄悄解锁楼门。
**目标**　给二十台座椅各报一个 5（表示在游泳馆放松），再报一个 9（表示开门）。寄存器最大只装得下 15，想想怎么凑出二十次。

- **Cards**: `MOV` `ADD` `SUB` `OUT` `JZ` `JMP`. **Tape**: nothing comes in. The printer must show 5 twenty times, then 9. Beside the
  numbers stand their meanings: 5 游泳馆, 9 开门.
- **Reference** (par 7 instructions / 51 beats):

```
 0  1100 1000 1010  MOV R2,#10
 1  1011 0000 0101  OUT #5
 2  1011 0000 0101  OUT #5
 3  1010 1000 0001  SUB R2,#1
 4  0111 0000 0110  JZ 6
 5  1111 0000 0001  JMP 1
 6  1011 0000 1001  OUT #9
```

- **Why this par**: `search.c` tried every program of up to six instructions (two registers, numbers 1 2 4 5 6 9 10 15,
  with and without running over line 15): 3 391 158 331 runs, none reports the right thing; with seven it finds the
  reference. The walk (`walk.js`) finds nothing faster within seven.
- **Also**: “每圈报五次，转四圈：快，但是长” (10 instructions, 33 beats) → ★★; “数到 0 也行：从 6 往上加，加到 16 变回 0” (7 instructions, 51 beats) → ★★★; “两个寄存器套两圈” (10 instructions, 87 beats) → ★.
- **New**: a loop. The twist is the register that ends at 15: twenty does not fit, so either two reports a round or two
  counters. That is the difference to the Z80 of the 历史档案, whose B can hold 20.
- The bubbles have the player build the loop with 3 rounds; how to reach twenty is left to him.

| wrong program | what the player reads |
|---|---|
| 每圈只报一次：报了 10 台就开门 | 「二十台座椅」第 11 个数应报 5（游泳馆），实际报了 9（开门） |
| 跳回了第 0 行：次数又被装回去，永远报不完 | 「二十台座椅」第 21 个数应报 9（开门），实际报了 5（游泳馆） |
| 先减再报：最后一圈没报就出去了 | 「二十台座椅」第 19 个数应报 5（游泳馆），实际报了 9（开门） |
| 少了 JMP：报两台就开门 | 「二十台座椅」第 3 个数应报 5（游泳馆），实际报了 9（开门） |
| 没装次数就开始减：R2 里是什么谁也不知道 | 「二十台座椅」第 4 拍：第 3 行的 JZ 不知道该不该跳，Z 还是未知。前面算过数吗？用到的寄存器装过数吗？ |
| 装了 4：二十台只报了八台 | 「二十台座椅」第 9 个数应报 5（游泳馆），实际报了 9（开门） |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 译码器、程序计数器、寄存器堆和总线全在这块板上了。这回不用接线，而是写程序：不用自己拨十二位二进制，改用助记符来写。 | `comp:XCTL` | `next` |
| 2 | 点一下卡片 MOV，把它放到第 0 行。它用来把循环次数装进寄存器 R2 里。 | `card:MOV` | `work:line:0:MOV` |
| 3 | 点一下刚放好的卡片，把「收」改成 R2，再点 ＋ 把数字调到 3。 | `operands` | `work:word:0:MOV R2,#3` |
| 4 | 接着放一张 OUT 卡片，点 ＋ 把要报的数调到 5。 | `card:OUT` | `work:word:1:OUT #5` |
| 5 | 再放一张 SUB 卡片，把「收」也改成 R2。这样每报一台，R2 就减 1。 | `card:SUB` | `work:word:2:SUB R2,#1` |
| 6 | 再放一张 JZ 卡片：要是刚才减出 0，它就会跳走。点 ＋ 号改行号，让它跳到第 5 行。 | `card:JZ` | `work:word:3:JZ 5` |
| 7 | 最后放一张 JMP 卡片，再点第 1 行：只要还没减到 0，就跳回第 1 行接着报。 | `card:JMP` → `line:1` | `work:word:4:JMP 1` |
| 8 | 现在按一下「走一拍」，电路板上亮起来的导线，就是当前这一条指令走过的路径。 | `step` | `stepped:4` |
| 9 | 现在这个循环只会转三次，也就只报三台。怎么改动才能凑满二十台，剩下的交给你。 | – | `next` |

**提示**

1. 先搭一个基本的循环：每转一圈报一次 5，把记次数的寄存器减 1，减到 0 就跳出循环，不然就跳回去继续报。
2. JZ 看的是刚才那次减法的结果：如果是 0，就跳到报 9 开门的那一行；不是 0，就顺着念下一行，用 JMP 跳回循环的开头。
3. 一个四位寄存器最多装到 15，装不下 20。如果在循环里放两张 OUT #5，每转一圈就会报两台，那开头该装几呢？
4. 先把计数器装成 10。记住要等两次报 5 都执行完以后再减 1，要是放在两次输出中间，最后一台就容易被漏掉。
5. 把 JZ 紧跟在减法指令后面，让数到 0 的那一圈直接跳去开门。平时则用 JMP 跳回第一张 OUT，千万别跳回开头初始化那一行。
6. 让 R2 从 10 开始倒数，每轮循环输出两个 5，再给 R2 减 1。归零就用 JZ 跳去输出 9 开门，否则用 JMP 跳回第一张 OUT。

The step hint 3 leaves: the count 10.

### 3.7 cpu-6 用加法做乘法

**目标**　每次接收两个数 a 和 b，报出它们的乘积 a × b，然后再收下一组。运算器没有乘法，只能一次次相加，而且 b 为 0 时也必须算对。

- **Cards**: `MOV` `ADD` `SUB` `IN` `OUT` `JZ` `JMP` (new: IN).
- **Test**: three tapes, then every other pair whose product fits: 乘积不超过 15 的每一对数 (76).

| tape | takes | must report |
|---|---|---|
| 两组平常的 | 3 5 4 2 | 15 8 |
| 有一个是 0 | 5 0 0 6 | 0 0 |
| 再来两组 | 7 2 2 6 | 14 12 |

- **Reference** (par 9 instructions / 169 beats):

```
 0  1000 0000 0000  IN R0
 1  1000 0100 0000  IN R1
 2  1100 1000 0000  MOV R2,#0
 3  0001 1000 0000  ADD R2,R0
 4  1010 0100 0001  SUB R1,#1
 5  0111 0000 0111  JZ 7
 6  1111 0000 0011  JMP 3
 7  0011 0010 0000  OUT R2
 8  1111 0000 0000  JMP 0
```

- **Why this par**: `search.c`: no program of up to seven instructions does it (three registers; number 0 with 15, which is
  `SUB #1`: 2 276 928 011 runs; 0 with 1: 3 051 076 708 runs). Eight is possible only by letting the machine run over
  line 15 back to line 0; that is a nice find and gets its stars. The walk finds nothing below 8, and 166 beats at best.
- **Also**: “先看 b 是不是 0” (10 instructions, 123 beats) → ★★; “最后一行不跳：念完第 15 行，自己回到第 0 行” (8 instructions, 190 beats) → ★★; “报数放在第 15 行：不用跳回去，也不白走” (8 instructions, 166 beats) → ★★★.
- **New**: input, three registers with three jobs, and starting over: the second pair shows whether the sum was cleared.
- b = 0 needs no test of its own: the loop then runs sixteen times, and sixteen times a is 0 in four bits. Hint 3 points
  there without saying it.

| wrong program | what the player reads |
|---|---|
| 第二组没有从 0 攒起：MOV 放到了圈外面 | 4 × 2 应报 8，实际报了 7 |
| 忘了清零：R2 里是什么谁也不知道 | 「两组平常的」第 22 拍：第 6 行报的是 R2，可是谁也不知道里面是几。先装个数进去 |
| 先减再加：少加了一次 | 3 × 5 应报 15，实际报了 12 |
| 跳回了清零那一行：永远攒不起来 | 3 × 5 应报 15，实际报了 3 |
| 报完没有回头：第二组没人收，一直报同一个数 | 4 × 2 应报 8，实际报了 15 |
| 从 a 攒起：多加了一次 | 3 × 5 应报 15，实际报了 2 |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 新卡片 IN 从纸带收一个数，装进你选的寄存器。纸带空了，它就停下来等。 | `card:IN` | `next` |

**提示**

1. a × b 其实就是把 a 连续加上 b 次。三个寄存器就够用了：一个放 a，一个放 b，另一个从 0 开始一点点攒结果。
2. 「游泳馆的秘密客人」里的循环可以直接搬过来用：把循环里的 OUT 换成加 a，记次数的寄存器换成 b。报完结果别忘了跳回开头读下一组。
3. 如果 b 是 0，减 1 就会绕回 15，循环会一口气转十六次。四位数只留得下 16 以内的零头，想想把 a 连加十六次，最后留下的是几？
4. 拿 3 乘 2 走一遍试试：R0 放 3，R1 放 2，R2 从 0 开始。每轮 R2 多 3、R1 少 1。跑完两轮以后，哪个寄存器该送出去报结果？
5. 算 3 乘 2 时，最后一轮 R2 是 6，R1 才是 0，所以要让 JZ 紧跟在给 R1 减 1 的指令后面。而且每次收到下一组数，记得先把 R2 清零。
6. 用 R2 反复累加 R0，同时每轮把 R1 减 1，减到 0 就输出 R2。当乘数为 0 时循环会转满十六次，四位结果刚好绕回 0，不会算错。

The step hint 3 leaves: 16 a mod 16 = 0: no test for b = 0 is needed.

### 3.8 cpu-7 更相减损 (boss of the tier)

**目标**　每次接收两个 1 到 8 之间的数，报出它们的最大公约数，再收下一组。用老办法就行：用大的减去小的，一直减到两个数相等。

- **Cards**: `MOV` `ADD` `SUB` `AND` `OR` `IN` `OUT` `JZ` `JMP`.
- **Test**: four tapes, then every other pair: 1 到 8 的每一对数 (64). The twelve pairs alone can be met by a program that
  computes nothing (the walk found one of 11 instructions), so the rest is tried too; it is in the list of mistakes.

| tape | takes | must report |
|---|---|---|
| 第一条纸带 | 6 4 3 6 5 5 | 2 3 5 |
| 第二条纸带 | 8 4 5 3 4 8 | 4 1 4 |
| 第三条纸带 | 7 2 7 7 6 8 | 1 7 2 |
| 第四条纸带 | 1 8 6 3 8 2 | 1 3 2 |

- **Reference** (par 12 instructions / 237 beats), as cards and as the text view shows it:

```
 0  1000 0000 0000  IN R0
 1  1000 0100 0000  IN R1
 2  0010 0001 0000  SUB R0,R1
 3  0111 0000 1010  JZ 10
 4  0100 1000 0000  MOV R2,R0
 5  1101 1000 1000  AND R2,#8
 6  0111 0000 0010  JZ 2
 7  0001 0001 0000  ADD R0,R1
 8  0010 0100 0000  SUB R1,R0
 9  1111 0000 0010  JMP 2
10  0011 0001 0000  OUT R1
11  1111 0000 0000  JMP 0
```

```
L1:  IN R0
     IN R1
L2:  SUB R0,R1
     JZ L3
     MOV R2,R0
     AND R2,#8
     JZ L2
     ADD R0,R1
     SUB R1,R0
     JMP L2
L3:  OUT R1
     JMP L1
```

- **Why this par**: too long for the exhaustive search. The walk (58.6 and 64.0 million programs, 90 s each) finds
  nothing below 12 instructions but the line-15 trick (11), and nothing faster than 237 beats but the same trick (229).
  Whichever of the two numbers is read first, the four tapes take 237 beats.
- **Also**: “先比再减” (13 instructions, 262 beats) → ★; “报数放在第 15 行” (11 instructions, 229 beats) → ★★★.
- **New**: “which is larger” has to be made out of “is it 0”: AND #8 keeps the sign bit, on a copy, because AND destroys.
- The word 更相减损 is the method's old name; the goal line says it in plain words.

| wrong program | what the player reads |
|---|---|
| 不看谁大，一直用 a 减 b | 「第一条纸带」从第 4 拍起一直在第 2 行到第 4 行之间打转：每一圈 R0–R3 和 Z 都一样，出不来了 |
| 直接在 a 上试最高位：AND 把 a 改坏了 | 「第一条纸带」从第 19 拍起一直在第 2 行到第 8 行之间打转：每一圈 R0–R3 和 Z 都一样，出不来了 |
| 减成负数以后没有把 a 恢复回来 | 「第一条纸带」从第 6 拍起一直在第 2 行到第 8 行之间打转：每一圈 R0–R3 和 Z 都一样，出不来了 |
| 正负看反了：a 大的时候反而去改 b | 6 和 4 应报 2，实际报了 14 |
| 报了 a：它已经减成 0 了 | 6 和 4 应报 2，实际报了 0 |
| 照着四条纸带凑出来的：纸带全对，换一对数就错 | 纸带全对了，抽查时出了错：1 和 1 应报 1，实际报了 0 |

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | AND 逐位做与运算。想单看哪一位，就让另一个数只有那一位是 1。 | `card:AND` | `next` |
| 2 | OR 逐位做或运算。和 AND 一样，结果全是 0 时，Z 才会亮。 | `card:OR` | `next` |

**提示**

1. 先做一次减法看看：如果 a − b 等于 0，说明两个数已经相等了，直接报出来。如果不等于 0，再判断谁大谁小。
2. 两个数都不超过 8，所以一旦 a 比 b 小，a − b 的结果就会是负数，它的最高位一定是 1。用 AND #8 只留下最高位，再看 Z 就能知道正负。
3. 不过 AND 会把寄存器里的原数改掉，所以要先用 MOV 复制一份到 R2 再拿去测试。差为正就当作新的 a 继续减；差为负的话，先加上 b 恢复出原来的 a，然后呢？
4. 拿 3 和 5 试着走一遍。第一次减完 R0 里是 14，也就是四位数里的负 2；加回 5 就恢复成了 3，接下来该让 5 去减 3。
5. 两数相等时，刚减完的 R0 已经变成 0 了，所以真正要报出来的是 R1。正差分支直接继续减，负差分支得先恢复 R0，再从 R1 里减掉它。
6. 先减再判零，再用副本的最高位判断差的正负。负差分支里做一次 ADD 恢复原数和一次 SUB 减另一边，两数相等时输出 R1，然后读入下一对。

The step hint 3 leaves: b = b − a.

### 3.9 After the last level, and side levels later
- `cpu.outro` plays after cpu-7.
  `ui.select.ending`, `ui.end.next` and the last line of the ending name 「VHDL」 as the next tier.
- **Side levels** (later, on the finished machine, one data file each): the larger of two; sum of a tape that ends with
  0; count the ones of a number; divide by subtracting; 用十六行写完 (a program that must fit). On the hardware side: the
  four-pin bus of the 4004 (address, instruction and data take turns).

## 4. The instruction set

### 4.1 The word
Twelve bits in three groups of four, so a line is three hex digits and the bits can be read aloud:

```
OP (4)   what to do; its first bit: 1 = the operand is the number N of this line, 0 = a register
R  (4)   D1 D0 S1 S0: D listens (takes the result), S speaks
N  (4)   a number 0 … 15, or the line to go to
```

| card | nickname | code (OP) | what the card says |
|---|---|---|---|
| `MOV` | 搬 | 0100 Rs, 1100 #n | 把后面的数装进寄存器，原来的就没了。Z 不变。 |
| `ADD` | 加 | 0001 Rs, 1001 #n | 把后面的数加到寄存器上。超过 15 就丢掉进位，从 0 接着数。Z 跟着变。 |
| `SUB` | 减 | 0010 Rs, 1010 #n | 从寄存器里减去后面的数。不够减，就从 16 往回数：2 − 3 = 15。Z 跟着变。 |
| `AND` | 与 | 0101 Rs, 1101 #n | 一位一位地看：两边都是 1，这一位才留下 1。Z 跟着变。 |
| `OR` | 或 | 0110 Rs, 1110 #n | 一位一位地看：有一边是 1，这一位就是 1。Z 跟着变。 |
| `IN` | 收 | 1000 | 从纸带收一个数，装进寄存器。纸带空了，机器就停在这里等。Z 不变。 |
| `OUT` | 报 | 0011 Rs, 1011 #n | 把一个数报出去。Z 不变。 |
| `JZ` | 零则跳 | 0111 | 最近一次加、减、与、或算出来是 0，就跳到那一行；不是 0，就接着念下一行。 |
| `JMP` | 跳 | 1111 | 一定跳到那一行，什么都不看。 |

An empty line is `0000 0000 0000` and does nothing (MOV R0,R0). `IN` and `0000` are the only codes the first bit does not
follow. Z changes with ADD, SUB, AND, OR only. The program counter runs 15 → 0. One instruction = one beat of CLK.

### 4.2 Why these codes, names, lengths
- `0001 ADD` `0010 SUB` `0100 MOV` are said aloud in the script. With those three fixed, 0101 AND, 0110 OR and 0011 OUT
  make the control bits wires: F0 = OP1, F1 = NOT OP2, MV = NOR(OP1, OP0), number = OP3. That is the par of cpu-1.
- `x111` for both jumps: one three-input AND finds a jump, OP3 says whether it asks. That is the par of cpu-4.
- Names instead of bits is what EDSAC's initial orders did in 1949; the cards arrive in cpu-5 after the player has thrown
  twelve switches by hand in cpu-2. That order is the lesson.
- Twelve bits: three groups fit three rows of four 44-px switches on a phone. The PIC1650 had the same length (§1.1).

### 4.3 Weighed and left
- **Accumulator machine** (LDA/ADD/STA …): fewer wires, but the script has R0–R3, 「垃圾桶」 and one bus. Left.
- **TD4** (one adder, two registers, a source selector): no flag Z of its own worth a level, no bus. Its “ten chips, one
  instruction a beat” is what we keep.
- **Decoder as a table** the player switches on cell by cell (Wilkes 1951): the better puzzle for `fpga-1`, where a
  table *is* the hardware. Here gates, because three wires and two gates are the surprise.
- **Data memory** (LDR/STR): needs four more bits in the word and no level asks for it.

### 4.4 Assembly text
One instruction a line: `[name:] OP Rd,Rs | Rd,#n | #n | target [; remark]`. Small letters, full-width signs (，：；＃),
Chinese line names, a missing `#` beside a number and 0x / 0b / #-1 … #-8 are accepted. `#` marks a number as on the 6502.
`I.assemble(text)` → `{ words, errors, lines, notes }`; errors carry the line and one of nine kinds: `label twice name
missing extra reg number where long` (+ `nameHere`: not in this level's cards) → strings `asm.err.*`. `I.source(words)`
writes text back with names `L1 L2 …` for lines that are jumped to; `I.listing(words)` gives `{ at, bits, text, ref }`.
4 096 words print and assemble back. The gutter starts at 0 in both views. Only instruction lines carry an address. Blank lines, comments and labels have none. Parse errors still identify the physical source line.

## 5. Circuit model and engine

### 5.1 Decisions
A bus is a drawing and a netlist convention, not a new engine: **a bus pin stands for four bit pins, one thick wire joins
two bus pins, `expand` turns both into bits before `SPICE.seq` sees them.** So every part, every check and every rule of
tier 5 holds. A number travels on a bus, a control bit on its own wire: no tap, no splitter, no bus of eight.
Left: a register-level engine on numbers (a second truth to keep in step), buses that can be opened (a fiddly part and
no level needs it), a separate “machine view” (the board *is* the view).

### 5.2 Bus pins and groups
`SHOW[type]` in `parts.js` says how a type stands on a **bus board** (`level.bus`): `left` and `right` list pins, a pin
that is an array `['D', 'D3', 'D2', 'D1', 'D0']` is thick, most significant first. Without `level.bus` the older parts keep
their single pins. Switches and lamps form `groups: [{ name, bits, split?, labels? }]`: one symbol with one thick pin,
or (`split`) single switches with a common caption. A thick pin takes only a thick wire and the other way round
(`editor.bus.width`). Fixed boards name their nets with `nodes`.

### 5.3 Shared nets
On a net where a three-state output hangs (`BUF4.Y`, `TREG4.Q`, `RF.B`) several may be joined. `expand` puts a hidden part
`BUS@net` there: nobody speaks → `Z`, which every reader takes as 0; two that differ → `X`, and `clashes(level, circuit, state)` gives the
net and the speakers' names. A thick wire between two outputs is refused as before when neither can fall silent.

### 5.4 New parts
| type | name | bus board pins: left → right | cost / delay | card text |
|---|---|---|---|---|
| `BUF4` | 三态门 | **A** EN → **Y** | 7 / 2 | EN=1 时把 A 送上总线；EN=0 时松手，总线让给别人说。几个三态门的 Y 可以接在同一条总线上，但一次只许一个说话。 |
| `DEC24` | 二四译码器 | A1 A0 OFF → Y0 Y1 Y2 Y3 | 13 / 7 | A1A0 是几，第几根 Y 就是 1，另外三根是 0。OFF=1 时四根全是 0。OFF 不接就当 0。 |
| `TREG4` | 三态寄存器 | **D** LD EN CLK → **Q** | 52 / 6 | 四位寄存器，出口带三态门。LD=1 时在 CLK 上升沿收下 D；EN=1 时把存着的数送上总线，EN=0 时不出声。 |
| `SEL4` | 四位选择器 | **A** **B** S → **Y** | 13 / 3 | 四个 MUX 并排，共用一个 S：S 为 0 时 Y = A，为 1 时 Y = B。 |
| `DEC` | 指令译码器 | OP3 OP2 OP1 OP0 → F1 F0 MV | 5 / 3 | 「给操作码起外号」里搭的那个：看操作码后三位，告诉运算器算哪一种（F1F0），以及这一条是不是搬运（MV）。 |
| `PC` | 程序计数器 | **D** LD R CLK → **Q** | 69 / 6 | 记着念到第几行。CLK 上升沿时：R=1 回到第 0 行；否则 LD=1 跳到第 D 行；否则到下一行（15 之后回到 0）。 |
| `ROM` | 程序存储器 | **A** → OP3 OP2 OP1 OP0 **R** **N** | 0 / 6 | 十六行，每行十二位：OP 是做什么，R 是哪两个寄存器，N 是一个数。A 是几，出口上就是第几行。机器只能读它，不能改。 |
| `REG1` | 一位寄存器 | D LD CLK → Q | 12 / 6 | 一个 D 触发器，前面加一个 MUX：LD=1 才换成 D，LD=0 就保持。 |
| `RF` | 寄存器堆 | **R** **DI** WE OFF CLK → **A** **B** | 275 / 10 | R0 到 R3。A 上总是第 D 个寄存器的数；OFF=0 时，第 S 个寄存器在 B 上说话。CLK 上升沿时，WE=1 就把 DI 收进第 D 个。 |
| `CTL` | 控制器 | OP3 OP2 OP1 OP0 ZF → F1 F0 MV WE CAL EN RD WR JP | 24 / 10 | 长大了的指令译码器。F1F0、MV 管运算，WE 让寄存器收数，CAL 表示这一条在算，EN 让 N 说话，RD 收一个数，WR 报一个数，JP 跳转。 |
| `EX` | 执行部件 | OP3 OP2 OP1 OP0 **R** **N** **IN** CLK → Z CAL **OUT** WR RD | – | 指令译码器、寄存器堆、总线和运算器都装在里面，还有收数和报数的口。Z=1：这一拍算出来是 0。CAL=1：这一拍在算（加、减、与、或）。 |

Cost = its NAND build, delay = the longest road, both recomputed by `check.js` from the gate builds (`P.builds`).
`EX` is a macro: `MACROS.EX` is a circuit and `expand` puts its inside on the board (names `XEX/…`).

### 5.5 Three patches to `src/logic.js`
1. `outX(type, inputs, state)`: a type may give its outputs for unknown inputs itself (ROM, RF, three-state parts).
2. `nextX`: the same for the state after an edge (RF with an unknown address, PC with R = 1).
3. `arcs(type)`: which input reaches which output, so that a road through ROM or RF counts, and one into a register ends.
Nothing changes for the types of tiers 1–7: their paths are untouched and the tests of tier 5 stay as they are.

### 5.6 The machine
556 NAND ≈ 2 200 transistors (the 4004 had 2 300). One beat = 49 gate delays: PC 6 + ROM 6 + CTL 10 + BUF4 2 + ALU4 22 +
SEL4 3. Power-on: registers, Z and PC are `X`; RST = 1 for one edge sets PC = 0 and nothing else. The tape reader looks at
RD at the edge and holds the clock while the tape is empty; the printer takes `BUS` when WR = 1 at the edge.
`isa.run` (0.16 µs a beat) and the gate-level board (≈ 11 µs) agree bit by bit on 5 000 random programs.

### 5.7 Level data (added to CONTRACT §6)
| field | meaning |
|---|---|
| `bus: true` | bus board; the runner takes the branch `SPICE.bus.judge` |
| `groups` | §5.2 |
| `rows` | cpu-1: `{ in: { OP, A, B }, out: { Y }, say }` |
| `beats` | cpu-2, cpu-3: one CLK pulse each: `{ in, before?, after?, say }` (`before` read ahead of the edge) |
| `tapes` | cpu-4 … 7: `{ name, tape, expect }`; a run ends with the last expected report |
| `program: true` | the board is fixed, the player writes `circuit.data.XROM`; par is `{ words, beats }` |
| `every` | `{ what, tapes }` tried after the tapes; only the first failure is told |
| `pair` | names a case by its numbers: `'{a} × {b}'`, `'{a} 和 {b}'` |
| `data`, `open` | the words of a ROM; `open: { XROM: [3] }` = the lines the player fills in |
| `regs`, `nodes`, `limit`, `codes`, `notes`, `codesOut` | registers that exist (cpu-2), net names, beats per tape (400), the table of codes, remarks beside a given program, meanings of reported numbers |

`circuit.data = { XROM: [word × 16] }` is part of the player's answer: saved, cloned, undone, compared. An empty word at
the end or in the middle is no instruction for the star, but it costs a beat when the machine walks over it.

### 5.8 Judge
`judge(level, circuit)` → `{ pass, kind, index, … }` with `kind` one of `row after during clash reg start line lineZ
lineLost out pair every noOut loop loopOne tape unknownZ unknownOut empty`; `say.verdict(level, circuit, verdict)` makes the
sentence (`run.cpu.*`). Every sentence names the case, the step or beat, the line and both values. A run stops at the first
wrong report, at an empty tape, at an unknown jump or report, after 400 beats, or when registers, Z, line and tape
position have all been there before with nothing reported since (`loop`). For cpu-4 the expected lines come from `isa.run`.
Stars: `starsFor` (cost, then delay) for boards; words, then beats over the named tapes for programs.

### 5.9 The lit path
`path(level, circuit, w, z)` → the wires and parts that instruction uses: PC → ROM → CTL always; RF.A and ALU4 only when it
calculates; one speaker on the bus; SEL4 → RF only when WE = 1; Z only when CAL = 1; N → PC.D only when it jumps.

### 5.10 API
`src/isa.js` → `SPICE.isa`: `LINES FORMS NAMES BY_NAME make split bits hex bin clean show isJump length alu run assemble
listing source fresh insert put remove move`. `src/bus.js` → `SPICE.bus`: `SHOW MACROS joins expand machine reload reset
beat waits inside at runBoard judge metrics starsFor clashes path deck parse beatText say`. Both are plain scripts that hang on `SPICE`,
without DOM, usable in Node.

## 6. The screen
Mock-ups drawn into the game's look: `/home/user/spice-stage/v18/out/scratch-design/mock/`.

### 6.1 Where things stand
| | hardware levels (cpu-1 … 4) | program levels (cpu-5 … 7) |
|---|---|---|
| 1440 × 900 | left 任务 with the table of codes / steps; middle 零件栏 + board; right 网表 | left 任务 with tapes; middle 指令 cards + board + step bar; right 「卡片 / 文字 / 网表」 |
| 390 × 844 | tabs 任务 / 电路 / 网表 as before; steps and switches in 任务 or a sheet over the board | tab 电路 becomes 程序: *editing* = list on top, strip, cards below; *running* = board on top, step bar, 逐拍记录. 「改程序」 and the step icon change between them |
| 844 × 390 | as in tier 5 | board left, 250-px column with the list, toolbar column |

### 6.2 Board
Thick wires 6 units wide in the same rounded orthogonal look; thick pins are bars. A pill on each thick net shows its number
(decimal, or four bits with 「按位」); pills never cover a pin. While stepping, the lit path is cyan and the rest dims to
30 %. Chips show what is in them when the scale is ≥ 0.6: PC its line, ROM its instruction, RF its four registers, Z, OUT; on a phone
only the type name and one value. A clash paints the net red with the pill 「撞车」. The board always shows the line that is
about to be done: 「走一拍」 does it.

### 6.3 Tables and switches
- **cpu-1**: 操作码表 above the steps; a tap on a row sets the switches to that row.
- **cpu-2**: a foldable caption names line 3 and `ADD R0,#3`. The twelve switches expand on demand in groups of four. The guide opens them when the data step starts.
- **cpu-2, cpu-3**: 步骤表 of tier 5 with number columns; a tap on a step sets switches and shows the board there.
- **cpu-4**: look up JZ and JMP in the opcode table and use both codes in the introduction.

### 6.4 The program editor (cpu-5 … 7), mouse or finger only
The list *is* the assembly listing: `line number · instruction in text · twelve grey bits`, jump arrows at the left edge.
1. **Put in a card**: tap it. It goes behind the chosen line, or to the end, and is chosen. Or drag it into a gap.
   Sixteen lines used: toast `ui.prog.full`. A new card says what the nearest card of its kind above says (`I.fresh`),
   the first of its kind `R0,#1` for ADD and SUB, `R0,#0` for MOV AND OR, `#0` for OUT, `R0` for IN.
2. **Change it**: the strip under the list shows the chosen line in three parts: 收 `R0 R1 R2 R3` │ 说 `R0 R1 R2 R3` or `− #n ＋`
   (touching one side decides between register and number; numbers run round 15 ↔ 0; hold = 8 a second) │ ↑ ↓ 删除.
3. **Jump**: right after it is put in, JZ/JMP waits for its target: tap the line (the grey next free line too), or − ＋.
   The strip says 「跳到第 n 行，或在程序里点它」.
4. **Move and delete**: drag (mouse 6 px, finger after 250 ms) or ↑ ↓; targets move with their lines. A jump whose target is
   deleted points at the line that takes its place. 「重来」 resets the program and guide. 「撤销」 restores the previous work and guide step.
5. **Text**: 「汇编」 is a text field with the same program; 0.4 s after the last key it is assembled, the board follows
   only when there is no error; the first error stands below it. Typed line names live until a card is changed.
6. **Breakpoint**: tap a line number; 「连着走」 stops before that line.
Any change of the program goes back to the start (line 0, tape rewound).

### 6.5 Stepping, trace, tape
Step bar: 从头来 · 走一拍 · 连着走/停, then R0–R3, Z, 第 k 拍. Under it one sentence for the beat (`say.beat`): “R2 ← 3 − 1 = 2，Z = 0”.
逐拍记录: beat, line, instruction, registers, Z, reported; the changed value is amber; a tap goes back to that beat (states are
values, going back is free). Tape strip: 收 (taken numbers struck out), 该报, 报了; a tap chooses the tape for stepping.
Pace of 连着走: 2 beats a second, with the wire animation; faster while held.

### 6.6 运行测试
Computed in ≤ 10 ms, shown in ≤ 1.2 s: hardware levels tick through their rows as in tier 5; program levels run the list's
highlight down the first tape quickly and fill the printed numbers; the card stands by 1.25 s. The red card says the
sentence of §5.8 and offers 「看这一拍」, which puts board, list and trace on that beat. Result card: 指令 and 拍数 instead of cost and delay.
`CLKGEN` and `POR` of tier 7 are not parts of these levels.

### 6.7 Tutorials, sound, strings, access
- Bubbles distinguish the chosen card from a completed instruction. The nine steps of cpu-5 check full operands and target addresses. The later two guides introduce IN, AND and OR. Each program has its own instruction sheet in 任务.
- Sound: card in = `place`, number = `tick-soft`, beat = `tick`, clash = `error`, report = `type`. Nothing new.
- The live strings and the instruction descriptions are in `src/i18n/zh-CN/cpu.js`.
- Cards, lines, switches and strip buttons are real `<button>`s, ≥ 44 px on touch, with `aria-label` (`ui.prog.lineAria`,
  `ui.rom.bitAria`), focus ring, `aria-pressed`; lines form a list. State is never colour only: chosen line has a bar, breakpoint a dot.
- Test ids: `asm-card-ADD` `asm-line-3` `asm-num-3` `asm-strip` `asm-d-R0` `asm-s-R1` `asm-less` `asm-more` `asm-up` `asm-down` `asm-delete` `asm-clear`
  `asm-view-cards|text|net` `asm-text` `asm-error` `asm-count` `beat-reset` `beat-step` `beat-play` `beat-say` `beat-regs` `trace` `trace-row-5` `tape-0`
  `rom-line-3` `rom-bit-0 … 11` `rom-reads` `codes` `codes-row-0`.

## 7. Netlist
`deck(level, circuit)` → `{ header, body }`: one `.SUBCKT` per board, one element line per chip, a thick net as
`NAME[3:0]`, the ROM's content as `DATA=X$…$` continuation lines. `parse(level, circuit, text)` reads it back: nodes with
`[3:0]` only on thick pins (`net.err.bus`), order of lines free, the words of the program too. Ten kinds of error are
named. The game says 「网表」 and never that some tool would run this text.

## 8. Items
| # | item | files | needs |
|---|---|---|---|
| E1 | instruction set, text, list edits | `src/isa.js`, `tests/isa.test.js` | – |
| E2 | parts and the three patches | `src/logic.js` (LIB, patches) | – |
| E3 | bus engine, judge, sentences, netlist | `src/bus.js`, branch in `runLevel`, `cloneCircuit` keeps `data`, `tests/bus.test.js` | E1 E2 |
| E4 | levels and tier | `src/levels/cpu-*.js`, `src/textpack.js`, `src/story.js`, `src/logic.js` TIER_NAMES, `docs/LEVELS.md` | E3 |
| E5 | board: thick pins and wires, groups, pills, chip contents, path, clash | `src/editor.js`, `src/wire-routing.js` (lane width) | E3 |
| E6 | program screen | `src/ui-cpu.js`, `src/styles/cpu.css`, hooks in `src/ui.js` | E1 E3 |
| E7 | stepping, trace, tapes, run, result card | `src/ui-cpu.js`, hooks | E3 E5 E6 |
| E8 | code table, twelve switches, step tables | `src/ui-cpu.js` | E3 E5 |
| E9 | bubbles, hints, 说明, strings | `src/i18n/zh-CN.js`, tutorial targets in `src/ui.js` | E6–E8 |
| E10 | tests: every reference entered by hand at two sizes, mistakes, save and undo | `tests/steps/cpu.js`, `tests/e2e/…` | all |

Order: E1–E4 (a port of the prototype) → E5 → E8 → E6 → E7 → E9 → E10.

## 9. What is proved
`node tools/design-v18/check.js` checks every reference, wrong program and alternate star count. It tries single faults (moved wires or gates, flipped switches and changed instructions). For cpu-3, all 101 tested faults fail. In cpu-4, 92 of 95 fail and the other three are equivalent connections. The simulator and interpreter are compared over randomized programs. The checks cover guide order, line addresses, reference sizes and the fixed tape limits.
Not proved: drawing and touch (mock-ups only), speed on an old phone, how the levels feel.

## 10. Story sources
`text/story.zh-CN.json` supplies the client, brief, dialogue and history of all seven levels as well as the opening and closing scenes. The puzzle files keep their goals, tests and hints separate.

## 11. Decided, and what could be wrong
- **cpu-6 and cpu-7** are in. Without them the owner's wish “a game of assembly” is one guided program.
- **Speed of the router** with the fixed boards: route them once per level and size, keep the result; only the player's wires are routed live.
- **Height on the phone**: the 题面 folds to one line after the first reading.
- **The latch in cpu-4** is safe by delay, and the DFF way is allowed (★): both are honest, neither is a trap.
- **cpu-3 below par** (29) keeps three stars.

## 12. One version
v1.8, one tier 「微处理器（汇编）」, seven levels.

## 13. As built
The interface that stands is CONTRACT §16; this is what differs from the plan above.
- **Program levels are a stage** (CONTRACT §15, kind `asm`), not a mode of their own: `src/stages/asm-engine.js`, `asm-view.js`,
  `src/styles/stage-asm.css`. What boards and programs share (walker, tapes, 逐拍记录) is `src/ui-program.js`, the drawing of a bus
  board `src/editor-bus.js`, the strings `src/i18n/zh-CN/cpu.js`. There is no `ui-cpu.js`.
- **The text of the program is the panel 汇编**, where a gate level has its 网表 (on a phone the third tab). The netlist of the
  machine itself is not shown in cpu-5 … cpu-7: it is the board of cpu-1 … cpu-4, where the player has read it.
- **On a phone** the list and the machine are two views under one tab, 「改程序」 and 「看机器」; on its side they stand side by side
  with narrower rows.
- **Jump numbers**: a card put in between others, moved or taken away takes the jumps to it along, as planned; a card put in **at
  the end**, or the last one taken away, changes none. With the plan's rule 「JZ 5」 became 「JZ 6」 when the player put in line 5 next.
- **No 「看这一拍」 on the red card**: after a failed run board, list, registers and 逐拍记录 already stand at that beat.
- **连着走** goes on at one pace and stops at a breakpoint; holding − or ＋ counts on at eight a second and is one 撤销 step.
- **cpu-5 has nine bubbles**. The strip keeps the selected line visible after a tap. Small portrait and landscape screens keep the operands, card tray and registers clear of the toolbar.
- **Tests**: `tests/cpu.test.js` (instead of `isa.test.js`, `bus.test.js`) and `tests/e2e-cpu.js`, which builds all seven by hand with
  mouse and touch.

## Appendix A. Tiers 9–12 in one line each
The longer form is `/home/user/spice-stage/v18/out/ISA-and-outlook.md`, handed to the designers of those tiers.

| id | title (script) | what could carry it |
|---|---|---|
| vhdl-1 | 先把接口说死 | one `entity` for three boards that name the same pin differently; bus pins and groups |
| vhdl-2 | 它们同时干活 | a state machine as table, circles and `case`; shuffling statement cards changes nothing |
| vhdl-3 | 拿一万个倒霉情况轰它 | the player writes the test; it must catch every broken circuit of a set |
| vhdl-4 | 不能只信一本账 | two records, a comparer, an alarm |
| fpga-1 | 万能填空表 | LUT = the ROM of cpu-2 with one output bit; build it from MUX, then fill tables |
| fpga-2 | 白天合规，夜里变身 | crossings that open and close; two pictures, few bits between them |
| fpga-3 | 把暴躁的闪电驯顺 | place blocks, meet the clock edge: delay per road |
| fpga-4 | 闪电不听谁指挥 | a schedule for six batteries: state machine and a sheet |
| mc-1 | 别等锅刷完才切菜 | the machine of §5.6 opened: registers across the road of 49 delays |
| mc-2 | 常用工具放手边 | four lines with tags, XNOR to compare, tapes of addresses |
| mc-3 | 卖光了记得喊一声 | state × event table for two caches on one bus |
| mc-4 | 全城点亮 | an arbiter for the bus of cpu-3, one job shared by many |
| mod-1 | 一人一间屋，谁也别串门 | a page table between machine and memory |
| mod-2 | 谁说了算，写死在硬件里 | one bit “kernel”; a forced jump sets it; the test plays the attacker |
| mod-3 | 我们的第一块大屏 | a frame buffer and a copying unit beside the program |
| mod-4 | 一个不听电网话的助手 | open weights in a small table |
| mod-5 | 终战：把总开关还给全城 | the chips of all tiers in one plan |

Shared pieces to settle once: a table editor (rows × fields), solved levels as chips (`MACROS`), a log with one line per beat.

## Files
- `tools/design-v18/`: `isa.js` (→ `src/isa.js`), `parts.js` `engine.js` `say.js` (→ `src/bus.js`), `levels-v18.js` (→
  `src/levels/cpu-*.js`), `strings.js` (→ `src/i18n/zh-CN.js`), `check.js`, `search.js`, `search.c`, `walk.js`.
- Mock-ups (not in git): `/home/user/spice-stage/v18/out/scratch-design/mock/*.png`.
