# SPICE：静电纪元 — world, story and level design (MVP, 16 levels)

All player-facing text is Simplified Chinese, short, warm and a little funny. Every level needs
guidance (tutorial steps on the first levels of a tier, three progressive hints everywhere),
a story reason, and a real-history note (`fact`). Use only well-established facts; if unsure of an
exact date, leave the date out.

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

Positions: put reference-solution components at sensible world coordinates (board 1000×600, inputs
at x≈70, outputs at x≈930, VDD top, GND bottom) so they look tidy when the editor loads them.
