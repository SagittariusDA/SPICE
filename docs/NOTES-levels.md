# NOTES — levels agent (`src/levels.js`, `tests/levels.test.js`)

Decisions where the contract left room, plus observations for other modules.

## Data-shape choices

- **Story lines** (`STORY.prologue`, `tierIntro.*`, `tierOutro.*`, `epilogue`) use the same
  `{who, text}` shape as `dialogueBefore/After`. `who` is always a `SPICE.CHARACTERS` key.
  The epilogue's last line is the narrator's `未完待续 · 下一层级：加/乘法器`.
- **`client`** is a free-form display string. `'小伏'` and `'Δ'` equal a character's `name`
  (ui.js `charByClient` finds them); the others (`诺伊特西夫档案`, `LEG 仓库`, `追电俱乐部`,
  `抵抗小组`, `泡泡座椅改装师`) are not characters (ui.js falls back to the Latot portrait).
- **`tutorial`** is always an array (`[]` when a level has none). Detailed tutorials: mos-1 (7 steps),
  mos-2 (7), gate-1 (7), add-1 (9); short ones: mos-3 (3), mos-4 (1). `pin:`/`wire:` targets name the
  ids the player gets by following the steps (first NMOS = `M1`, first gate = `X1`, second = `X2`).
  Final steps use `until:'ran'` (not `passed`) so a failed run never strands the tutorial.
- **Locked parts**: mos-2/mos-3 lock `R0` (type `R`, `value: 10000`, `locked: true`). Locked wire ids
  are `lw1`, `lw2` (never `w<n>`, so they can't collide with `SPICE.nextWireId`).
- **`layout`** is given for every level, but only for `IN:*`/`OUT:*` (VDD/GND use the defaults).
  gate-7 puts S between A and B on the canvas, and add-3 groups its inputs by bit (A1, B1 over
  A0, B0), so wires don't cross. `inputs` order (= truth-table column order) is unchanged.
- **`tests`** come from a local `truthTable` helper (same algorithm and output shape as
  `SPICE.truthTable`), used always rather than only as a fallback. This keeps levels.js independent of
  logic.js load order. Values are always 0/1 numbers.
- **`unlocks` chain** (every unlocked type is in the very next level's palette):
  mos-1 NMOS · mos-2 PMOS · mos-3 R · mos-4 — · mos-5 NAND · gate-1 NOT · gate-2 AND · gate-3 OR ·
  gate-4 NOR · gate-5 XOR · gate-6 XNOR · gate-7 MUX · gate-8 MAJ · add-1 HA · add-2 FA · add-3 —.
  Every palette type is unlocked by an earlier level, so the result screen always has something
  sensible to announce.
- **Wrong solutions**: every one is palette-legal and within `maxParts`, except `mos-1` wrong #1.
  mos-1's palette is empty, so the only other mistake possible is an illegal part (an NMOS). If e2e
  replays wrong circuits through the UI, `wrong[0]` is palette-legal in every level.

## Par (from the reference solutions; asserted in tests)

| level | ref | par |
| --- | --- | --- |
| mos-1..3 | wire / 1 NMOS / 1 PMOS | parts 0/1/1, staticRows 0/1/1 |
| mos-4 | CMOS inverter | parts 2, staticRows 0 (resistor inverter passes with ★★) |
| mos-5 | 2 PMOS parallel + 2 NMOS series | parts 4, staticRows 0 |
| gate-1..4 | NAND / NAND+NOT / NOT,NOT,NAND / OR+NOT | cost 1/2/3/4, delay 1/2/2/3 |
| gate-5 | 4-NAND XOR | cost 4, delay 3 (OR·NAND·AND version passes with ★) |
| gate-6 | XOR + NOT | cost 5, delay 4 |
| gate-7 | NOT + 3 NAND | cost 4, delay 3 |
| gate-8 | 3 NAND + AND + NAND | cost 6, delay 4 |
| add-1 | XOR + AND | cost 6, delay 3 |
| add-2 | HA + HA + OR | cost 13, delay 8 |
| add-3 | HA + FA | cost 14, delay 9 |

Choices: add-1 uses XOR+AND (the doc allowed this or 5-NAND) so the detailed tutorial ends in ★★★.
The 5-NAND half adder (cost 5) beats par. gate-6 follows the doc (XOR+NOT). The XNOR
`NAND(NAND(A,B), NAND(¬A,¬B))` (2 NOT + 3 NAND) matches cost 5 and beats delay (3). add-2 follows the doc (HA+HA+OR).
The 9-NAND full adder (cost 9, delay 6) beats par. In all three, a better circuit still gets ★★★
(stars use `<=`). Checked with logic.js (`scratch/levels-beatpar.js`): gate-6 alt cost 5 / delay 3,
add-1 5-NAND cost 5 / delay 3, add-2 9-NAND cost 9 / delay 6, all ★★★.

## Observations for other modules

- **package.json / CONTRACT §9: `node --test tests/` fails on Node 22.** Node treats the directory
  argument as a module path (`Cannot find module '/home/user/spice-game/tests'`). `node --test` (no args)
  and `node --test 'tests/*.test.js'` both work. Note: bare `node --test` also finds any `*.test.js`
  under `scratch/`. Not my file, so I left it for the lead.
- logic.js: all 16 reference solutions pass with 3 stars and the par values above; every wrong circuit
  fails with the intended message (short / floating / wrong value / conflict); every reference netlist
  round-trips through `parseNetlist`. No logic.js bugs found from the level side.

## Facts used (all well-established; no uncertain exact dates)

SPICE (UC Berkeley, early 1970s) · Intel 8080 NMOS · Intel 4004 (1971) PMOS · CMOS (Wanlass, Fairchild,
1963) · MOSFET (Atalla & Kahng, Bell Labs, 1959) · TI 7400 = quad 2-input NAND (7400 series, 1960s) ·
Shannon's 1937 MIT master's thesis · De Morgan's laws · Apollo Guidance Computer built from 3-input NOR
gates, NOR functional completeness · Boole, *Laws of Thought* (1854) · Hamming codes (Bell Labs, 1950) ·
FPGA LUT = mux tree, Xilinx XC2064 (1985) · Saturn V LVDC triple modular redundancy · Stibitz's
"Model K" relay adder (1937) · TI 74181 4-bit ALU (no date given) · ripple-carry vs carry-lookahead.

## Scratch tools (not shipped)

- `scratch/levels-sim.js`: an independent mini simulator written from the contract. It checks
  solutions and wrongs without logic.js.
- `scratch/levels-dump.js`: prints each level's netlist and why each wrong circuit fails (uses logic.js).
- `scratch/levels-layout.js`: renders all 16 reference layouts to `shots/levels-layouts.png`.
