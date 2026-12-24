# v1.2 side levels, group mos (支线练习关)

The player's request (2026-12-24): after each new part, a few side levels to practise it, above all the new
part's effect and use. CONTRACT §13 hangs the mos group's side levels under mos-2 (NMOS), mos-3 (PMOS, R),
mos-4 (a CMOS pair, optional) and mos-5 (NAND). Eight levels:

| id | title | goal | 零件栏 | practises |
|---|---|---|---|---|
| mos-2s1 | 一管两灯 | Y = 非 A，Z = 非 A | NMOS | NMOS pull-down; one transistor pulls a whole node, both lamps on it |
| mos-2s2 | 暗号 | A=0 灯亮；A=1 时 Y 跟着 B | NMOS | an NMOS joins D and S: S on a switch, not only on GND |
| mos-3s1 | 两盏警示灯 | Y = 非 A，Z = 非 A | PMOS | PMOS pull-up (mos-2s1 turned over) |
| mos-3s2 | 充电指示灯 | 只有 A=1、B=0 时 Y 亮 | PMOS | a PMOS joins D and S: S on a switch, not only on VDD |
| mos-3s3 | 往哪边拉 | Y = 非 A，Z = 非 B，各配一只电阻 | R | R as pull-up (beside an NMOS) and as pull-down (beside a PMOS) |
| mos-4s1 | 不漏电的充电灯 | 和充电指示灯一样，别用电阻 | NMOS, PMOS, R | mos-4's idea on a new job: a transistor in place of the leaking resistor |
| mos-5s1 | 验货 | Y = 非(A 且 B) | NAND | the NAND chip in gate mode (guided) |
| mos-5s2 | 暗号不全 | C=1 而暗号不全时 Y=0 | NAND | one chip's output into another chip's input |

Text (client, brief, fact) is in `text/side-mos.json`; hint steps in `tests/steps/mos.js`; checks in
`tests/side-mos.test.js` (30 tests). Scratch searches: `/home/user/spice-stage/v12/out/mos/search.js` (switch mode:
every circuit of up to 2 palette parts, terminals on fixed nodes or one internal node) and `gsearch.js` (gate mode).

## What the main levels allow (why the side levels look the way they do)

Before gate-1 the switch-mode palettes can build every two-input function, and almost all of them belong to a later
main level: NAND (mos-5), AND (gate-2), OR (gate-3), NOR (gate-4), XOR, XNOR, then MUX and MAJ with three inputs.
Series NMOS under a pull-up is a NAND, parallel ones a NOR, so no side level puts two transistors in series or in
parallel (that is also mos-5's step: which network is series, which parallel). A lamp that equals a switch is one wire
(mos-1), so a buffer level is no practice either. What is left, and what the side levels use:

- inverters again, on two lamps at once (mos-2s1, mos-3s1, mos-3s3);
- the two-input functions no main level has: 非A 或 B (mos-2s2) and A 且 非B (mos-3s2, mos-4s1), built with one
  transistor whose S sits on a switch (a pass transistor). The goals say them in story words, never as a formula.

No side level before mos-4 lets a PMOS and an NMOS drive the same lamp: that pair, gates on one signal, is mos-4's
answer. mos-2s* hold NMOS only (PMOS is owned after mos-2 but mos-3 teaches it), mos-3s1/3s2 PMOS only, mos-3s3 the
resistor only, with its two locked transistors on different lamps and different switches (joining the lamps shorts).

Under mos-5 the NAND practice ties no inputs together (gate-1's NOT), leaves none open (gate-1's experiment), puts no
NOT before or after a NAND (gate-2, gate-3, gate-4), and its functions are neither NOT, AND, OR nor NOR of two switches
at any chip (`tests/side-mos.test.js` checks every chip's output column).

`tests/side-mos.test.js` also checks, for every side level: its function (and, unless the home solved it, its complement)
is no later main level's function under any renaming of the inputs; no later main reference passes it and its reference
passes no later main level; and none of its texts (title, goal, hints, tutorial, client, brief, fact) matches a give-away
pattern of a later main level's hint step (the STEPS of `tests/hints-steps.test.js`, read from that file). A side
level's pass card is the last screen before the next main level, so its fact must not print that level's step either.

## The levels

### mos-2s1 一管两灯 (NMOS, s1)
- **Practises:** mos-2 again without the full guide, plus one idea: a conducting NMOS pulls its whole D node to 0, so one
  NMOS serves two lamps if both sit on its D node. Two locked pull-ups (RY, RZ). The tutorial places the NMOS and asks for
  G → A and S → GND; D is left to the player.
- **Eases the jump to mos-3:** the player now wires an NMOS alone and has seen that a node, not a pin, is what gets pulled.
  mos-3 mirrors exactly this with a PMOS (mos-3s1 is the mirror).
- **Spoils nothing:** one input, function 非 A (mos-2's own). No PMOS, no second kind of transistor. Checked against
  mos-3 … add-3 (functions, references, step patterns).
- **Reference (★★★):** parts 1, transistors 1, staticRows 1 (D on Z, Z wired to Y). One NMOS per lamp: parts 2, ★.
- **Hint-3 step:** D's node must hold both lamps (D to Y and Z, or the lamps joined). Hint 3: only D's node gets
  pulled to 0; how to wire so that Y and Z go dark together?

### mos-2s2 暗号 (NMOS, s2)
- **Practises:** an NMOS is a switch between D and S; S does not have to be GND. 小伏's password switch B: at the door
  (A=1) the lamp follows B. Locked pull-up R0 as in mos-2. Only one-transistor answer (scratch search): G on A, D on Y,
  S on switch B.
- **Eases the jump:** to mos-3 (the transistor is just a switch between two nodes) and further to mos-5, where an NMOS's
  S sits on another NMOS's D, not on GND.
- **Spoils nothing:** function 非A 或 B (0 only at A=1, B=0) is no main level's function; one transistor, no series or
  parallel pair. The hints write 「让 A 管着栅极」, not 「栅极 G 接 A」, which mos-4's step pattern catches.
- **Reference (★★★):** parts 1, transistors 1, staticRows 1 (A=1, B=0). A spare transistor: ★.
- **Hint-3 step:** S goes to switch B. Hint 3: with S on GND the row A=1, B=1 goes dark; Y must equal B when A=1 —
  what kind of node should S sit on?

### mos-3s1 两盏警示灯 (PMOS, s1)
- **Practises:** PMOS pull-up, two lamps with locked pull-downs; the mirror of mos-2s1 (G=0 conducts, D's node goes to
  VDD). Tutorial: place PMOS, S → VDD, G → A; D is left to the player.
- **Eases the jump to mos-4:** the player has built a PMOS pull-up alone, as mos-4 needs, without seeing it next to an NMOS.
- **Spoils nothing:** function 非 A (mos-2's, mos-3's). PMOS only, so no CMOS pair. Checked against mos-4 … add-3.
- **Reference (★★★):** parts 1, transistors 1, staticRows 1. One PMOS per lamp: ★.
- **Hint-3 step:** D's node must hold both lamps.

### mos-3s2 充电指示灯 (PMOS, s2)
- **Practises:** a PMOS joins S and D: LEG 电池铺's charging lamp, lit only while the charger is in (A=1) and the battery
  is not full (B=0). Locked pull-down R0. Only one-transistor answer: G on B, D on Y, S on switch A. (A feeds S and B the
  gate so that, with A above B on the board, no wire crosses.)
- **Eases the jump:** to mos-4 (the row-by-row question "which rows does it conduct, where does it connect Y") and sets
  up mos-4s1, which builds this lamp without the leaking resistor.
- **Spoils nothing:** function A 且 非B, no main level's (gate-7's 「“A 通过” = A 且 非S」 is printed nowhere; the goal
  says it in story words; gate-7's step patterns do not match). PMOS only.
- **Reference (★★★):** parts 1, transistors 1, staticRows 1 (A=1, B=0). A spare transistor: ★.
- **Hint-3 step:** S goes to switch A.

### mos-3s3 往哪边拉 (R, s3)
- **Practises:** the resistor that mos-3 unlocks, as pull-up and as pull-down. Two locked transistors: an NMOS pulls lamp Y
  to 0 when A=1, a PMOS pushes lamp Z to 1 when B=0. The player only places resistors: Y's to VDD, Z's to GND. The 零件栏
  holds R only (a transistor more would let one lamp become a CMOS inverter, mos-4's answer).
- **Eases the jump to mos-4:** mos-4 is about getting rid of the resistor; here the player learns what the resistor does
  (a default value that the transistor overrides) and sees it leak (staticRows 3 at par; the star rule names it).
- **Spoils nothing:** functions 非 A and 非 B; the two transistors are on different lamps and different switches, so
  joining the lamps shorts (A=1, B=0) instead of making a CMOS inverter (tested). The locked wires cross twice: each lamp
  needs both rails, and this placement keeps the player's resistor wires free of crossings.
- **Reference (★★★):** parts 2, transistors 0, staticRows 3. The only 2-part answer (scratch search). Three resistors: ★.
- **Hint-3 step:** which rail each resistor goes to. Hint 3: Y has only an N tube pulling to 0, Z only a P tube pushing to
  1; in the rows where the tube is off, should each lamp be lit or dark, and which rail does each resistor go to?

### mos-4s1 不漏电的充电灯 (CMOS pair, s1, the optional one)
- **Practises:** mos-4's idea on a new job with two inputs: mos-3s2's charging lamp leaks while lit (the resistor has 1 at
  one end, 0 at the other); replace the resistor by a transistor that conducts only when Y must be pulled low. Reference:
  PMOS (S on A, G on B, D on Y) and NMOS (D on Y, G on B, S on GND).
- **Eases the jump from mos-4 to mos-5:** the player meets two inputs and a P/N pair whose gates share one switch while
  another switch feeds a source, and reasons row by row about which transistor conducts in each row and what that row
  connects Y to — mos-5's hint 1 ("分两半来想") in small.
- **Spoils nothing in mos-5:** no series or parallel pair (each path to Y holds one transistor), function A 且 非B (no main
  level's), no mos-5 step pattern matches. mos-4 is solved by then (it is the home).
- **Reference (★★★):** parts 2, transistors 2, staticRows 0. mos-3s2's PMOS plus a resistor to GND: ★★ (staticRows 1);
  an NMOS pull-down with a resistor from A: ★★. The only ★★★ circuit of at most 2 parts (scratch search).
- **Hint-3 step:** the new transistor is an NMOS with its gate on B. Hint 3: it sits between Y and GND; in which rows must
  it conduct, and in which row would conducting join A to GND through the P tube? From those rows pick the tube and its gate.

### mos-5s1 验货 (NAND, s1, guided)
- **Practises:** the chip mos-5 unlocks, in gate mode: two unlabeled input pins, one output, no rails. The tutorial places
  the chip and asks for every wire, then a toggle and 「运行测试」.
- **Eases the jump to gate-1:** the first gate-mode board, the chip's pins and its truth table, before gate-1 asks for a trick.
- **Spoils nothing:** it does not leave an input open (gate-1's tutorial experiment) or tie the inputs; its function is
  mos-5's NAND (its complement is gate-2's AND, which the test allows because the home solved NAND).
- **Reference (★★★):** parts 1, cost 1, delay 1. A spare chip: ★.
- **Hint 3:** exception (`EXCEPTIONS` in `tests/steps/mos.js`, allowed by §13 for an s1): nothing is left to choose. One chip,
  A and B into its inputs either way round, output to Y. The hints are a how-to that ends on 「运行测试」.

### mos-5s2 暗号不全 (NAND, s2)
- **Practises:** one chip's output into another chip's input. The door gets a two-part password (A, B both pressed);
  with someone at the door (C=1) and the password incomplete, lamp Y goes dark: Y = 与非(与非(A, B), C).
- **Eases the jump:** gate-1 … gate-8 all chain chips; this is the first chain, with only NAND and no trick.
- **Spoils nothing:** no tied inputs, no open inputs, nothing inverted on its way into a NAND; no chip computes NOT, AND, OR
  or NOR of two switches (tested). Function A 且 B 或 C=0 is no main level's (gate-7 MUX, gate-8 MAJ and the adders' columns
  compared under every renaming). gate-8's three-input NAND (last NAND fed by a detector and an AND of the other two) is not
  this circuit, and gate-8's step patterns do not match. The fact (delay of a TTL NAND) is the last pass card before gate-1
  and holds none of gate-1's step patterns.
- **Reference (★★★):** parts 2, cost 2, delay 2. The only circuit of at most 3 chips that computes Y without an idle chip
  (scratch search); a spare chip: ★.
- **Hint-3 step:** the password signal is a first NAND of A and B, wired into Y's NAND next to C. Hint 3: that signal has
  to be computed first and then fed into Y's chip; with only NAND in the 零件栏, what can it compute from A and B?

## Hints: claims and the 1–2 minute rule

Every claim is proven in `tests/side-mos.test.js` (each test first asserts that the hint still says it): the half-built
circuits the hints describe (D on one lamp, S on GND, S on VDD, the leaky charging lamp, one switch beside C), their failing
rows, the leaking row, the short at A=1, B=0 in mos-4s1, and ★★★ for the circuit hint 3 points to. After hint 3 each level
leaves one wire or one choice of two: which node D or S joins, which rail a resistor takes, which gate a new NMOS gets, or
which chip feeds which.

## Notes for the runtime and integration (not changed here)

- With these files in `src/levels/`, 11 existing unit tests fail until the v1.2 runtime and test updates land (§13): the
  16-level ORDER/SPEC/PAR tables and the "level data loads" count in `tests/levels.test.js`; `client`/`brief`/`fact` and
  non-empty dialogue required for every level; the unlock chain's "next level holds the unlocked part" (mos-2 → mos-2s1 has
  no PMOS, mos-3 → mos-3s1 no R: it must use `MAIN_LEVELS`); `tests/hints-steps.test.js` (side ids not in its STEPS;
  its `GUIDED` list gains mos-5s1); the art-pack README/client list test; the textpack `resolveStoryText` test. On the base
  commit all 301 pass.
- The level header shows `晶体管 2.1` for mos-2s1 (it prints `num`); a side label may read better.
- mos-3s3 is the first level with locked transistors (MY, MZ): they render, simulate and round-trip through the netlist
  (header lines 「关卡自带」), and can be dragged like the locked resistors.
- The e2e "last row" check (`tests/e2e-hints-gate.js`) was not run (shared machine); it should run on the side levels'
  hints and goals once the runtime is merged.

## Main path

No change needed for these side levels. The largest conceptual jump on the main path stays mos-4 → mos-5 (series and
parallel pairs): a side level cannot teach pairs before mos-5 without handing over mos-5's step (which network is series),
so mos-4s1 only rehearses the row-by-row reasoning with two inputs. If playtests still find mos-5 steep, the place to
soften it is mos-5 itself (for example a tutorial bubble that lets the player try two NMOS in a row on the board), not a
side level before it.
