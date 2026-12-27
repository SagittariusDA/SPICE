# SPICE — MVP interface contract (v1)

This file is the single source of truth shared by every module. If you need something the
contract does not define, choose the simplest thing that keeps every other module working,
and write it down in `docs/NOTES-<your-module>.md`. Never change another module's file.

Game: a single-HTML, mouse/touch-first circuit puzzle game. The player wires circuits on a
canvas; a live SPICE-style netlist is always shown next to the canvas and is editable by
advanced players (two-way sync). All in-game text is Simplified Chinese.

MVP = 3 tiers, 16 levels (see `docs/LEVELS.md` for content):
- tier `mos`   晶体管  (5 levels, **switch mode**: NMOS/PMOS/R + VDD/GND rails)
- tier `gate`  门电路  (8 levels, **gate mode**: NAND and the gates the player built)
- tier `adder` 半加器  (3 levels, gate mode: half adder, full adder, 2-bit adder)

**v1.4:** 4 tiers, 23 main levels and 42 side levels. The fourth tier is `alu` 运算器 (1945 — 1975 年; 7 levels
alu-1 … alu-7, gate mode: 4-bit adder, subtractor, comparator, 2-bit multiplier, 4 × 2-bit multiplier, 1-bit ALU,
4-bit ALU; design and data in `docs/DESIGN-v14-alu.md`, text in `text/story.zh-CN.json` and `text/side-alu.json`).

**v1.5:** 5 tiers, 30 main levels and 42 side levels. The fifth tier is `seq` 时序与存储器 (1940 — 1970 年代; 7 main
levels seq-1 … seq-7, gate mode, **sequence levels**; no side levels yet; design in `docs/DESIGN-v15-seq.md`). Its
story is the owner's script of act II (seq-1 … seq-5, the opening and the closing scene); seq-6 and seq-7 are not in
the script: their keys are in `text/story.zh-CN.json` with empty values (**story slots**, §10).

**v1.6:** 6 tiers, 36 main levels and 42 side levels. The sixth tier is `can` CANCER (1969 — 1971 年; 6 main levels
can-1 … can-6, board mode `'analog'`: **analog levels**, on which a wire has a voltage and a part a current, §4c;
no side levels yet; design in `docs/DESIGN-v16-analog.md`, its data and its proof in `tools/design-v16/`). Its story is the
owner's script too: four scenes for the six levels, at can-1, can-3, can-5 and can-6; can-2 and can-4 are empty slots (§10).
Everything is ready for tier 7 「SPICE」 (v1.7: waveforms, `analysis.type: 'tran'`): its five levels are data in
  `tools/design-v16/levels-v16.js`. The notes above describe the v1.6 milestone.

**v2.1** ships 65 main levels and 132 side levels across 12 tiers. Tiers 7–12 are SPICE, 微处理器, VHDL, FPGA,
多核与存储层次 and 现代计算机. The full play order and star targets are in `docs/LEVELS.md`.
The owner maintains the story pack. A win at mod-5 plays the closing dialogue and then a separate epilogue.
Skipping the first does not mark the second seen. The chapter log includes the three films at the boundaries
crossed by the player, including when loading a save from before films were added.

## 0. Files, ownership, load order

| File | Owner | Purpose |
| --- | --- | --- |
| `src/logic.js` | logic agent | component library, netlist <-> circuit, simulation, level runner, metrics |
| `src/solver.js` | programming (v1.6) | `SPICE._solver`: the arithmetic behind the analog levels (Newton, DC curves, waveforms). Knows no level and no word a player reads (§4c) |
| `src/analog.js` | programming (v1.6) | `SPICE.analog`: everything between an analog level and the solver: part models, run, volts and amperes of the board, numbers of the part cards, deck and its reader (§4c) |
| `src/levels/<id>.js` | one level designer per tier (group) | one file per level: puzzle data only (parts, layout, tests, reference/wrong solutions, hints, tutorial) |
| `src/levels/_lib.js` | programming | shared helpers for level files (`SPICE._lv`: truthTable, circuit, comp, ioLayout, level, …) |
| `text/story.zh-CN.json` | story writer | **all narrative text**, an independent JSON file (§10): characters, tiers, prologue, per-level client/brief/dialogue/fact, epilogue. `text/README.md` + `text/PROMPT-rewrite-story.md` explain how to rewrite it with another model |
| `src/story.js` | programming | adapter: turns the text pack into `TIERS`, `CHARACTERS`, `LEVEL_STORY` (per level: client, brief, dialogueBefore, dialogueAfter, fact), `STORY`; tier modes and character colors (code data) stay here |
| `src/textpack.js` | programming (v1.1; v1.2) | `SPICE.TextPack` (validate / merge / parse / summarize, §10) for the build and `tools/check-text.js`; `dropStored()`; loaded right before story.js |
| `src/artpack.js`, `src/styles/artpack.css` | programming (v1.1; v1.2) | `SPICE.ArtPack` (§12): which picture each art slot shows (the build's, else the drawing of portraits.js); loaded after portraits.js |
| `art/` | art | the pictures `art/<slot>.<ext>`, `art/mirror.txt`, the redraw prompt `art/PROMPT-portraits.md`, `art/README.md`, `art/reference/` (§12) |
| `src/i18n.js`, `src/i18n/zh-CN.js`, `src/styles/i18n.css` | programming (v1.3) | `SPICE.I18N` (§14): the game's language, `t(key, params)`, the table of the interface's Chinese strings (`SPICE.I18N_ZH`), fonts and line breaking per language |
| `text/i18n/` | owner | one translation file per language `<lang>.json` (none yet), the exported Chinese `source.zh-CN.json` + `parts/`, the prompt `PROMPT-translate.md`, `README.md` (§14) |
| `tools/i18n.js`, `tools/i18n-context.js` | programming (v1.3) | export / check / merge / status for the translation files; where each string shows, the glossary, the width hints (§14) |
| `src/levels.js` | programming | assembler: builds `SPICE.LEVELS` from the level files + `LEVEL_STORY`, ordered by tier then num |
| `src/wire-routing.js` | editor agent | `SPICE.WireRouter` (board geometry, routes, crossings and junctions) |
| `src/editor.js` | editor agent | `SPICE.Editor` (Canvas 2D schematic editor) + `SPICE.FX` (WebGL background/effects layer) |
| `src/ui.js`, `src/style.css`, `src/index.html` | ui agent | screens, panels, netlist panel, truth table, tutorial overlay, dialogue, saves, sound |
| `src/paper.js`, `src/styles/paper.css` | programming (v1.6) | `SPICE.Paper`: draws the 打印纸 on a 2D context; no DOM, no state (§8 'The analog board') |
| `src/ui-analog.js`, `src/styles/analog.css` | programming (v1.6) | `SPICE.UIAnalog`: the screen of an analog level: sheet, value strip, scan bar, star lines, printed run; ui.js only asks `isAnalog(level)` in short hooks |
| `src/isa.js`, `src/bus.js`, `src/editor-bus.js`, `src/ui-program.js`, `src/stages/asm-*.js` | programming (v1.8) | tier 微处理器: instruction set, bus wires, program levels (§16) |
| `build.js` | (exists) | inlines src into `dist/index.html` |
| `tests/logic.test.js` | logic agent | `node --test` unit tests |
| `tests/levels.test.js` | levels agent | every reference solution passes, every wrong solution fails, data sanity |
| `tests/e2e.js` | integration agent | Playwright browser checks across all 197 levels |

Browser load order (build.js): `i18n/zh-CN.js`, the language files (`text/i18n/<lang>.json`, inlined as `SPICE.I18N_PACKS`, §14), `i18n.js`, `logic.js`, `solver.js`, `analog.js` (v1.6), `levels/_lib.js`, every `levels/<id>.js` (any order: the
assembler sorts them), the story text (`text/story.zh-CN.json`, inlined as `SPICE.STORY_TEXT`), `textpack.js`,
`story.js`, `levels.js`, the optional panorama and dialogue backgrounds (`SPICE.MEDIA`), `media.js`, `wire-routing.js`, `editor.js`, `portraits.js`, the art data (`art/<slot>.<ext>` inlined as `SPICE.ART`, `art/mirror.txt` as `SPICE.ART_FLIP`, §12), `artpack.js`, `transition.js`, `paper.js`, `ui-analog.js` (v1.6), `ui.js` (v1.1 files: §11).
CSS: `style.css`, then every `src/styles/*.css` in name order (one file per feature). Level designers and the story writer
can work in parallel because each owns separate files. No ES modules, no
external libraries, no network requests, no external fonts. Everything is plain ES2020 scripts.

Every script uses this wrapper so it works both in the browser and under Node (`require`):

```js
(function (root) {
  'use strict';
  const SPICE = root.SPICE = root.SPICE || {};
  // ... define things on SPICE ...
  if (typeof module !== 'undefined' && module.exports) module.exports = SPICE;
})(typeof globalThis !== 'undefined' ? globalThis : this);
```

`logic.js`, `solver.js`, `analog.js`, `levels.js` and `paper.js` must not touch `document`/`window` (they run in Node tests).
In Node, tests do `require('../src/logic.js'); require('../src/levels.js');` and then use `globalThis.SPICE`
(in Node `logic.js` requires `solver.js` and `analog.js`, and the assembler `levels.js` requires `levels/_lib.js`, all
level files and `story.js` itself).

## 1. Modes, pins and the component library (`SPICE.LIB`, logic.js)

Three simulation modes, chosen per level (`level.mode`):
- `'switch'`: transistor-level switch model. Wires are undirected; nets connect `io` terminals.
- `'gate'`: gate-level boolean model. Each net must have at most one driver.
- `'analog'` (v1.6): real voltages and currents (§4c). No 0 / 1, no Z, no X: inputs and outputs are volts. A part that
  exists in two worlds (R, NMOS, PMOS) has one entry in the library, so **ask `level.mode` what kind of board it is,
  never `LIB[type].mode`**, and never let `mode !== 'gate'` mean "switch".

`SPICE.LIB[type]` entries:

```js
{
  type: 'NAND',              // key
  name: '与非门',            // Chinese name (palette tooltip, manual)
  short: 'NAND',             // label drawn on the symbol
  mode: 'gate',              // 'gate' | 'switch' | 'io' | 'analog' (v1.6: a part that only analog levels have)
  pins: [ {name:'A', dir:'in'}, {name:'B', dir:'in'}, {name:'Y', dir:'out'} ], // ORDER = SPICE pin order
  desc: '两个输入都为 1 时输出 0，否则输出 1。',
  // gate mode only:
  eval: (ins) => [ins[0] && ins[1] ? 0 : 1],  // ins: input values (0/1) in input-pin order -> outputs in output-pin order
  cost: 1,                   // NAND-equivalent count
  delay: 1,                  // gate delays (input -> output)
  // switch mode only:
  spice: 'M',                // netlist element letter ('M' MOSFET, 'R' resistor; v1.6 also on the analog parts: C D Q X)
  // v1.6, on R, NMOS and PMOS: the text of the part on an analog level
  analog: { desc: '…' },
}
```
`SPICE.partDesc(type, mode)` (v1.6) → the text of a part on a board of that mode (`LIB[type].analog.desc` on an analog
level, else `desc`). Every place that shows a part's text on a level calls it with `level.mode`.

Pin `dir`: `'in'` (sink), `'out'` (driver), `'io'` (bidirectional terminal: MOSFET D/S, resistor ends).

Required entries:

| type | mode | pins (in SPICE order) | function | cost | delay |
| --- | --- | --- | --- | --- | --- |
| `IN` | io | `P` (out) | level input source (switch mode: strong 0/1) | – | – |
| `OUT` | io | `P` (in) | level output probe / lamp | – | – |
| `VDD` | io | `P` (out) | strong 1 rail (switch mode only) | – | – |
| `GND` | io | `P` (out) | strong 0 rail (switch mode only) | – | – |
| `NMOS` | switch | `D` (io), `G` (in), `S` (io) | D–S conduct when G = 1 | – | – |
| `PMOS` | switch | `D` (io), `G` (in), `S` (io) | D–S conduct when G = 0 | – | – |
| `R` | switch | `1` (io), `2` (io) | weak connection (pull-up/pull-down), `value` ohms, default 10000 | – | – |
| `NAND` | gate | A B → Y | ¬(A∧B) | 1 | 1 |
| `NOT` | gate | A → Y | ¬A | 1 | 1 |
| `AND` | gate | A B → Y | A∧B | 2 | 2 |
| `OR` | gate | A B → Y | A∨B | 3 | 2 |
| `NOR` | gate | A B → Y | ¬(A∨B) | 4 | 3 |
| `XOR` | gate | A B → Y | A⊕B | 4 | 3 |
| `XNOR` | gate | A B → Y | ¬(A⊕B) | 5 | 4 |
| `MUX` | gate | A B S → Y | S ? B : A | 4 | 3 |
| `MAJ` | gate | A B C → Y | at least two of A,B,C are 1 | 6 | 4 |
| `HA` | gate | A B → S C | S=A⊕B, C=A∧B | 5 | 3 |
| `FA` | gate | A B CIN → S COUT | full adder | 9 | 6 |

**Parts with memory (v1.5, tier 5 时序与存储器).** Seven more gate-mode entries. They are state machines, run only by
the sequential engine (§4b), i.e. on a level with `sequence: true`. Extra fields of such an entry:

```js
{
  type: 'REG4', mode: 'gate', pins: [...], desc, cost: 45, delay: 6,   // as every gate-mode part
  clocked: true, clock: 'CLK',  // an edge-triggered part and the name of its clock pin   — or —
  level: true,                  // a level-sensitive part (SR, DLATCH): no clock pin
  state: 4,                     // number of state bits
  next: (s, v) => [...],        // level part: the state for the inputs v, whenever an input changes
                                // clocked part: the state after a rising edge on `clock`
  out: (s, v) => [...],         // the outputs, in output-pin order. May read only the pins of comb.pins
  comb: { pins: ['A'], delay: 3 } | null,   // input pins that reach the outputs without the clock (RAM2's A)
  eval: () => [0, …],           // what the combinational engine sees (a level that is not a sequence level): 0
}
```
`s` = `state` bits (0 / 1), `v` = `{ pinName: 0 | 1 }` for the input pins (a clocked part's clock pin left out).
`next` / `out` are written for 0 / 1 and may answer `null` for "not known" (SR with S = R = 1); the engine extends
them to X inputs and X state by trying both values of every X (at most 14 per part, more → all X). `cost` = the
cheapest flat NAND build we know that passes the part's home level in the sequential engine; `delay` of a clocked
part = clock → output, of a level part = input → output; numbers, pins, kinds and `desc` are exactly
`tools/design-v15/parts.js` (tests/engine-v15.test.js compares them, and `next` / `out` on every 0/1 input).

| type | kind | pins (in SPICE order) | next / out | cost | delay |
| --- | --- | --- | --- | --- | --- |
| `SR` | level | S R → Q QN | S → 1, R → 0, both 0 hold, both 1 unknown; QN = ¬Q | 4 | 3 |
| `DLATCH` | level | D E → Q | E ? D : hold | 4 | 4 |
| `DFF` | clocked | D CLK → Q | ↑: D | 8 | 6 |
| `REG4` | clocked | D3 D2 D1 D0 LD CLK → Q3 Q2 Q1 Q0 | ↑: LD ? D : hold | 45 | 6 |
| `CNT4` | clocked | D3 D2 D1 D0 LD CLK → Q3 Q2 Q1 Q0 | ↑: LD ? D : Q + 1 (mod 16) | 60 | 6 |
| `RAM2` | clocked, comb A | A DI3 DI2 DI1 DI0 WE CLK → DO3 DO2 DO1 DO0 | ↑: WE ? word[A] := DI; DO = word[A] | 105 | 8, A → DO 3 |
| `ACC` | clocked | F1 F0 B3 B2 B1 B0 LD EN CLK → Q3 Q2 Q1 Q0 Z | ↑: LD ? B : EN ? ALU4(F, Q, B) : hold; Z = (Q = 0) | 159 | 11 |

All seven are drawn as chips (§7); a clocked part's clock pin carries a small triangle inside the body's edge, its
name printed behind it (`libClock` / `CLOCK_MARK` in editor.js). Sizes: SR / DLATCH / DFF 120 × 80, REG4 / CNT4
120 × 240, RAM2 120 × 280, ACC 120 × 360.

**Parts of the analog levels (v1.6, tiers 6 and 7).** Five entries with `mode: 'analog'` (C, D, DZ, NPN, INV: no `cost`, no
`delay`, no `eval`) and three that the switch levels have too. What they do is in analog.js (`SPICE._analog.MODELS`,
`PARTS`); the numbers are teaching values, chosen round, and stand as `.MODEL` cards in the netlist (§3).

| type | line | pins (in SPICE order) | `value` | equations |
| --- | --- | --- | --- | --- |
| `R` | `R` | 1 2 | ohms | Ohm's law |
| `C` | `C` | 1 2 | farads | i = C·dv/dt; on a DC curve no current |
| `D` | `D` | A K | – | IS = 1e-14: about 0.7 V in the direction A → K |
| `DZ` | `D` | A K | – | as D, and backwards BV = 5.1 V at IBV = 5 mA |
| `NPN` | `Q` | C B E | – | Ebers–Moll, IS = 1e-14, BF = 100, BR = 1 |
| `NMOS` | `M` | D G S | channel width, metres | Shichman–Hodges (LEVEL 1), VTO = 0.7 V, KP = 50 µA/V², LAMBDA = 0.02; L = 10 µm always; bulk at GND |
| `PMOS` | `M` | D G S | channel width, metres | VTO = −0.7 V, KP = 20 µA/V², else the same; bulk at VDD |
| `INV` | `X` | A → Y | – | a sub-circuit: PMOS 100 µm over NMOS 40 µm, 4 pF at A, 16 pF at Y; flips at 2.5 V |

Junctions are at 27 °C (kT/q = 25.865 mV). No part changes with its place on the board or with the order of the parts.

`SPICE.pinKey(compId, pinName)` → `"${compId}.${pinName}"` (e.g. `"X1.Y"`, `"IN:A.P"`).

## 2. Circuit model

```js
Circuit = {
  comps: [ { id: 'X1', type: 'NAND', x: 420, y: 260, value?: 10000, locked?: true } ],
  wires: [ { id: 'w1', a: { comp: 'X1', pin: 'Y' }, b: { comp: 'OUT:Y', pin: 'P' } } ]
}
```

- Coordinates are **world units**: the canonical board is 1000 × 600, origin top-left, y down.
  `x, y` is the component's centre. The editor may pan/zoom; world coordinates never change.
- Wires are **undirected** (a/b order carries no meaning). No wire may join a pin to itself; no
  duplicate wire between the same two pins. Nets = connected components of pins under wires
  (an unwired pin is a net by itself).
- **Fixed IO components are not stored in saved circuits.** They come from the level:
  `SPICE.levelFixedComps(level)` returns `[{id:'IN:A', type:'IN', name:'A', x, y}, ..., {id:'OUT:Y', type:'OUT', name:'Y', x, y}, {id:'VDD',...}, {id:'GND',...}]`
  (VDD/GND only when `level.rails === true`; v1.6: `rails: 'gnd'` = GND alone, no VDD). Default layout: inputs at x=70 spread evenly in
  y∈[120,480]; outputs at x=930 likewise; VDD at (500, 40); GND at (500, 560). A level may
  override with `level.layout = { 'IN:A': {x,y}, ... }`.
- **Locked components/wires** (`level.locked`, `level.lockedWires`) are always added by the level,
  are never stored in saved circuits, cannot be deleted (may be moved), and their ids are reserved.
- `SPICE.fullCircuit(level, playerCircuit)` → fixed + locked + player comps and lockedWires + player wires.
  Everything in logic.js that simulates/prints works on the full circuit internally; public functions
  take the **player circuit** plus the level.
- Player component ids: switch mode `M<n>` for NMOS/PMOS, `R<n>` for R; gate mode `X<n>`; analog mode (v1.6) the letter of
  the netlist line: `R<n>`, `C<n>`, `D<n>` (D and DZ), `Q<n>`, `M<n>`, `X<n>` (INV).
  `SPICE.nextId(level, playerCircuit, type)` returns the smallest free `<prefix><n>` (n ≥ 1), never
  colliding with locked ids. Wire ids `w<n>` via `SPICE.nextWireId(playerCircuit)`.
- `SPICE.partGeom(type)` → `{ box:[x0,y0,x1,y1], pins:{name:[x,y]}, rect:[x0,y0,x1,y1] }`: the symbol's body
  box and pin offsets relative to the part's centre, and `rect`, the **footprint** (body plus every pin).
  Same numbers as the editor's symbols (`SPICE.Editor.geom`); `tests/logic.test.js` checks that they agree.
  Whoever changes a symbol's size or pins in editor.js must change `SYMBOLS` in logic.js too.
- `SPICE.autoPlace(level, playerCircuit, type, onBoard?)` → `{x, y}` free spot on the 20-unit grid for a
  new part (palette click/tap, new netlist line). Deterministic, never throws. Rule (round 2; it replaces
  "inside x∈[200,800], y∈[100,500], at least 90 units from every other component centre"):
  1. A spot is free when the new part's footprint keeps **60 units of clear space** (across or up/down)
     from the footprint of every part on the board: fixed IO parts, rails, locked parts, player parts.
     So bodies never touch and pins of different parts are at least 60 apart, whatever the part types.
  2. Spots are tried in **reading order**: along a row from left to right, starting at x = 320, then the
     next row. In a row a later part is never left of an earlier one (2-input gates: x = 320, 500, 680).
  3. Rows are tried nearest the type's home row first, below before above. Home row: y = 300; PMOS
     y = 200 (VDD side); NMOS y = 400 (GND side). First PMOS (320,200), first NMOS (320,400).
  4. The footprint stays ≥ 20 units inside the board, 60 units right of the input switches' pins and left
     of the output lamps' pins, and on a level with rails 60 units inside the band between VDD and GND.
  5. Crowded board, in this order: spots left of x = 320; the same area with 40 units of clear space; the
     rest of the board (beside the rails / IO parts) with 60, then 40; 20 units anywhere; the roomiest spot.
  6. If the spot from rules 1–5 would sit on a wire that is already drawn (the straight line between the
     wire's two pins passes within 10 units of the footprint), the part is stacked instead: columns from
     left to right, in each column the row nearest home that is clear of parts (60) and of wires. Example
     (add-1): XOR at (320,300) with its output wired to lamp S, then AND → (320,420), not (500,300).
  `onBoard` (optional): `[{id, type, x, y}]`, everything on the board right now. The editor passes its live
  parts, because the player may have moved locked parts. Without it: `fullCircuit(level, playerCircuit)`.
  Entries without `id` are still obstacles, but wires to them are unknown to rule 6.
- `SPICE.cloneCircuit(c)`, `SPICE.emptyCircuit()` helpers.
- **`value` (v1.6)** of a component is a plain number in SI units: ohms (R), farads (C), or the channel width in metres (NMOS
  and PMOS on an analog level). A part without a value has no `value` key. On an analog level a value is always one of
  `level.values[type]`; a new part gets `SPICE.analog.initial(level, type)`, and a saved board goes through
  `SPICE.analog.tidy(level, circuit)` when its level opens (§4c). Saves keep their format.

## 3. SPICE netlist (two-way sync) — logic.js

`SPICE.toNetlist(level, playerCircuit)` → `{ header, body, footer, netNames }`
- `header`/`footer` are read-only text the UI shows dimmed; `body` is the player's editable part.
- `netNames`: `{ [pinKey]: netName }` for every pin in the full circuit (editor may label nets).

Net naming (first matching rule):
1. net contains the GND pin → `0`; contains the VDD pin → `vdd`
2. contains an IN pin → that input's name (e.g. `A`)
3. contains an OUT pin → that output's name (e.g. `Y`)
4. switch mode, a net with a single pin → `NC<k>`; gate mode, a net with only `in` pins and no driver → `0`
   (an unconnected gate input reads 0). **Gate mode with `rails: true` (v1.4 E5):** node `0` is GND there
   (rule 1), so such a net is named `NC<k>` instead (its own counter; a name the level's IO uses is skipped).
   Two open inputs wired to each other share one `NC<k>` and the wire survives a round trip.
5. otherwise `N<k>` (k = 1,2,… in order of first appearance: walk comps sorted by id, pins in LIB order)

If a net contains more than one named IO pin (e.g. input A wired straight to output Y, or VDD
wired straight to an output), it takes the highest-priority name and, for each other IO pin on it,
the body gets a **zero-volt source** line (the standard SPICE way to short two nodes):
`V<k> A Y DC 0          ; 导线`.

Switch-mode example (`mos-4`):
```
* SPICE —— 晶体管 04 · CMOS 反相器
* 晶体管级网表（开关模型），由画布自动生成
VDD vdd 0 DC 5
VA A 0 DC 0            ; 输入 A：测试时在 0V / 5V 之间切换
.MODEL NMOS NMOS (VTO=0.7)
.MODEL PMOS PMOS (VTO=-0.7)
```
body:
```
M1 Y A vdd vdd PMOS
M2 Y A 0 0 NMOS
```
footer: `.PRINT DC V(Y)` then `.END`. MOSFET lines are `M<n> D G S B MODEL` with B = `0` for NMOS
and `vdd` for PMOS. Resistors: `R<n> n1 n2 10k`. Locked components are printed in the header
(with `; 关卡自带` comment), not the body.

Gate-mode example (`gate-5` XOR):
```
* SPICE —— 门电路 05 · 异或门
* 门级网表：每个 X 实例调用一个已造好的子电路
.SUBCKT GATE5 A B Y
```
body:
```
X1 A B N1 NAND
X2 A N1 N2 NAND
X3 B N1 N3 NAND
X4 N2 N3 Y NAND
```
footer: `.ENDS`. Instance line: `X<n> <net per pin in LIB order> <TYPE>`.

Gate-mode header lines, in this order (v1.4 E5, E8): the title; `* 门级网表：…`; on a level with rails
`* vdd = 常量 1，0 = 常量 0`; one comment per **big chip type** on the board, in order of first use (comps sorted
by id, locked parts included), e.g. `* ADD4: A3 A2 A1 A0 B3 B2 B1 B0 CIN → COUT S3 S2 S1 S0` (the pin order of
its `X` line: inputs, `→`, outputs); `.SUBCKT …`; locked parts. Rule for "big chip": a gate-mode part with
**more than three inputs** (`CHIP_NOTE_INPUTS` in logic.js): ADD4, SUB4, CMP4, MUL2, ALU1, ALU4. The gates, MUX,
MAJ, HA and FA have at most three, so the headers of tiers 1–3 are what they were in v1.3.
v1.5 (E4): a **clocked** part (DFF, REG4, CNT4, RAM2, ACC) always gets its comment, whatever its size, and the
comment names the clock pin: `* DFF: D CLK → Q（CLK 上升沿存）` ('netlist.chipClocked'); the level parts SR and DLATCH
follow the three-input rule (no comment). After the chip comments, one line per clock input of the level
(`level.clocks`, in that order): `* CLK：时钟（按钮）` ('netlist.clock'). Example (the reference of seq-4):
```
* 门级网表：每个 X 实例调用一个已造好的子电路
* DFF: D CLK → Q（CLK 上升沿存）
* CLK：时钟（按钮）
.SUBCKT SEQ4 D3 D2 D1 D0 LD CLK Q3 Q2 Q1 Q0
```
The `X` lines and `parseNetlist` are unchanged (`X2 D N1 N2 DLATCH`, `X2 N7 N8 N9 N10 N11 CLK Q3 Q2 Q1 Q0 REG4`);
the round trip of every tier-5 reference keeps pass, cost and delay (tests/engine-v15.test.js).
Example (`alu-2`, rails, one ADD4 and four NOT):
```
* SPICE —— 运算器 02 · 减法器
* 门级网表：每个 X 实例调用一个已造好的子电路
* vdd = 常量 1，0 = 常量 0
* ADD4: A3 A2 A1 A0 B3 B2 B1 B0 CIN → COUT S3 S2 S1 S0
.SUBCKT ALU2 A3 A2 A1 A0 B3 B2 B1 B0 C D3 D2 D1 D0
```
body: `X1 A3 A2 A1 A0 N1 N2 N3 N4 vdd C D3 D2 D1 D0 ADD4`, `X2 B3 N1 NOT`, …

**The `.SUBCKT` name** (`subcktName` in logic.js) is the level's id in capitals without its dash: `GATE5`, `ADD1`,
`GATE7S1`, `ALU2`. It is never the type of a part in `SPICE.LIB` (v1.4 review P2-6: the netlist teaches that a chip
is a subcircuit, and one name must not have two pin lists): a level whose name would be one keeps its dash as an
underscore, so level `alu-1` (a four-bit adder) is `.SUBCKT ALU_1` and `alu-4` is `.SUBCKT ALU_4`, while the chips
stay `ALU1` and `ALU4`. No type in the library has an underscore; if one ever did, `_` is added until the name is
free. Every other level, all of v1.3's among them, keeps its name (tests/engine-v14.test.js).

`SPICE.parseNetlist(level, bodyText, prevPlayerCircuit)` → `{ circuit, errors, warnings }`
- Errors/warnings: `{ line: 1-based line in bodyText | null, message: Chinese string }`.
  If there are errors, `circuit` is `null`.
- Case-insensitive keywords and net names (`a` = `A`, `GND`/`gnd`/`0` = ground, `VDD` = vdd).
  `*` starts a comment line; `;` starts an inline comment; blank lines ignored; lines starting
  with `.` produce a warning "已忽略指令 …".
- Accepted elements: switch mode `M` (`Mname D G S [B] NMOS|PMOS`), `R` (`Rname n1 n2 [value]`,
  value with optional k / meg / m suffix); gate mode `X` (`Xname nets… TYPE`); both modes `V`
  zero-volt wires only (`Vname n1 n2 [DC] 0`). Anything else is an error.
- Errors (Chinese) for: unknown element letter; wrong number of nodes; unknown model/type;
  type not in `level.palette` ("本关不能使用 XOR（还没解锁，或本关不允许）"); duplicate name; name
  colliding with a locked/fixed id; V with non-zero value; X/M in the wrong mode; gate mode net
  with two drivers ("节点 N1 被两个输出同时驱动"); more components than `level.maxParts`.
- Building the circuit: keep `x,y` of comps whose id and type match `prevPlayerCircuit`; new comps
  get `SPICE.autoPlace`. Wires: for every net name, connect all its pins in a star from one root
  pin (in gate mode the driver). Net `0` in gate mode means "unconnected" (no wires). A net name
  used by only one pin produces no wire.
- Gate mode with `rails: true` (v1.4 E5): net `0` (`gnd`) is the GND pin and `vdd` the VDD pin, both drivers.
  A pin written on `0` is wired to GND; `V1 N1 0` joins N1 to GND (no "已忽略" warning); an output written on
  `0` or `vdd` is a two-driver error ("节点 0 被两个信号源同时驱动（地 GND、X1 的输出 Y）"). `NC<k>` is an ordinary
  net name. Gate levels without rails are unchanged (`0` = unconnected, the two warnings about it stay).
- Round trip: `parseNetlist(level, toNetlist(level, c).body, c).circuit` has the same comps and the
  same nets as `c` (wires may differ in shape). Tested.

**The netlist of an analog level (v1.6;** `SPICE.analog.deck` and `SPICE.analog.parse`; callers go on using `toNetlist` and
`parseNetlist`, whose results have the same shape**).**
- **Header + body + footer is a file that a real SPICE runs as it stands.** Its first line is the title comment; nothing
  after it is Chinese except behind a `;`. `tests/fixtures/ngspice-v16.json` holds what ngspice-42 computes from the
  decks of 25 circuits, and the game has to agree with it (§9).
- Header, in this order: the title; `VDD vdd 0 DC 5` (`rails: true`); one card for each of `level.sources`
  (`VBAT BAT 0 DC 9`, `VIN IN 0 PULSE(0 5 0 10n)`, `VAC AC 0 SIN(0 9 50)`; a load that is swept: `ILOAD OUT 0 DC 0`);
  `.GLOBAL vdd` when an INV is there; the `.MODEL` card of every type on the board and in `level.loads`;
  `.SUBCKT INV A Y` … `.ENDS`; the level's loads and locked parts, each with `; 关卡自带`.
- Footer: `.DC VBAT 0 9 0.5` or `.TRAN 2u 40u 0 400n UIC`; `.PLOT DC V(OUT) V(GRID)` (the outputs, then `level.plot.also`);
  `.MEAS TRAN PERIOD …` for a level that measures one; `.OPTIONS RELTOL=1e-5 CSHUNT=100f` (waveforms); `.END`.
- Body, one line a part: `R1 BAT N1 4.7k` · `C1 OUT 0 330p` · `D1 0 N1 DZ` · `Q1 BAT N1 OUT NPN` ·
  `M1 OUT IN vdd vdd PMOS W=25u L=10u` · `X1 N1 N2 INV`, and `V1 BAT OUT DC 0 ; 导线` for a wire between two named nets.
  Nets are named as on a transistor level (rules 1–5; an open pin is `NC<k>`). Numbers are written the way a card has
  them: `meg` for a million, never `M` (which is a thousandth).

Example (the reference of can-5):
```
* SPICE：静电纪元 —— CANCER 05 · 小电流管大电流
VBAT BAT 0 DC 9
ILOAD OUT 0 DC 0
.MODEL D D(IS=1e-14)
.MODEL DZ D(IS=1e-14 BV=5.1 IBV=5m)
.MODEL NPN NPN(IS=1e-14 BF=100 BR=1)
DLOAD 0 OUT D ; 关卡自带
```
body: `D1 0 N1 DZ`, `Q1 BAT N1 OUT NPN`, `R1 BAT N1 4.7k`; footer: `.DC ILOAD 5m 50m 2.5m`, `.PLOT DC V(OUT)`, `.END`.

Reading it back: every rule above holds (case, comments, `V` = a 0-volt wire only, names that are taken, star wiring,
kept places, `level.maxParts`). New:
- Which letters a line may start with follows the 零件栏 of the level; anything else is `net.err.letterAnalog`, which lists
  them. `D` lines end in `D` or `DZ`, `Q` lines in `NPN`, `X` lines in `INV`; wrong number of nodes, unknown model and
  unreadable value have a message of their own for each letter (`net.err.cap*`, `diode*`, `bjt*`, `width`).
- **A value that is not on the level's list goes to the nearest step** (nearest on the logarithmic scale) with the note
  `net.warn.step`: 「R1：没有 5 kΩ 这一档，改用最近的 4.7 kΩ」. A value or a `W=` that is left out is the one a new part has.
- A number may be followed by any SPICE suffix (T G MEG K M U N P F, any case, µ too) and a unit; it must be more than 0.
- `M` lines: the fourth node may be left out; a bulk that is not `0` (NMOS) or `vdd` (PMOS) and a length that is not 10 µm
  are put right with a note; other parameters are left out with a note.
- A continuation line (`+ …`) is an error; a `.` line in the body is left out with a note.

## 4. Simulation — `SPICE.simulate(level, playerCircuit, inputs)` (logic.js)

`inputs`: `{ A: 0|1, … }` (missing inputs = 0). Returns:

```js
SimResult = {
  ok: true,                      // false on short, conflict, oscillation
  status: 'ok' | 'short' | 'conflict' | 'oscillation',
  message: '',                   // Chinese explanation when !ok
  outputs: { Y: 0 | 1 | 'Z' | 'X' },
  pinValues: { 'X1.Y': 1, 'IN:A.P': 0, … },     // every pin of the full circuit
  nets: [ { name: 'N1', pins: ['X1.Y','X2.B'], value: 0|1|'Z'|'X', strength: 'strong'|'weak'|null } ],
  netOfPin: { 'X1.Y': 0, … },                    // index into nets
  transistors: { M1: true|false|null },          // switch mode: conducting? null = gate floating/unknown
  shortNets: [netIndex, …],                      // switch mode: nets where strong 1 meets strong 0
  current: [ { from: pinKey, to: pinKey } ],     // optional hint for electron animation direction
  warnings: [ '…' ]                              // e.g. 'X3 的输入 B 没有连接，按 0 处理', 'X1 有 5 个输入没接，按 0 处理', 'M2 的栅极悬空'
}
```

Gate mode: drivers of a net = IN pins + `out` pins (+ VDD = 1 and GND = 0 on a level with rails). >1 driver →
`status:'conflict'`. A net with no
driver has value `'Z'`; a gate input reading `'Z'` uses 0 (warning); an OUT reading it reports `'Z'`.
Open-input warnings (v1.4 E6): **one per part**, in part order. A part with one such input names it
(`X3 的输入 B 没有连接，按 0 处理`, or `…没有接到信号源…` when the pin has a wire but the wire has no driver); a part
with two or more counts them (`X1 有 5 个输入没接，按 0 处理`). The warning is never dropped: a tier-4 side level
that leaves chip inputs open by design shows it on every row.
Evaluate by repeated in-order sweeps from all-zero outputs until stable; give up after
`2*comps + 10` sweeps → `'oscillation'`.

Switch mode (classic switch-level model):
1. Nets from wires. Strong sources: VDD → 1, GND → 0, IN → its input value.
2. Group nets joined by **conducting** transistors (NMOS: G = 1; PMOS: G = 0; gate value Z/X →
   not conducting + warning "M2 的栅极悬空" / "…栅极电平冲突", transistor state `null`).
3. A group with strong 1 and strong 0 → value `'X'` for every net in it, status `'short'`
   ("短路！电源和地被直接接通"). A group with one strong value → that value, strength `'strong'`.
4. Groups with no strong value: breadth-first through resistors from strong groups; reached by
   only 1s → weak 1, only 0s → weak 0, both → `'X'` (weak) ; never reached → `'Z'`.
5. Transistor states depend on net values: start all non-conducting, recompute until stable;
   repeat of a previous state set → `'oscillation'`.
OUT reads its net's value (weak counts as the logic value).

An analog level (v1.6): `inputs` are volts, and the result is the one of `SPICE.analog.picture` (§4c), not a SimResult.

## 4b. Sequential engine — `SPICE.seq` (logic.js, v1.5)

Used only for a level with `sequence: true` (tier 5). Nothing in §4 changes for the other levels: `simulate`,
`runLevel` and `computeMetrics` branch on `level.sequence === true` and nowhere else. The spec is
docs/DESIGN-v15-seq.md §3.2; `tools/design-v15/engine.js` is the reference simulator, and
tests/engine-v15.test.js holds the two together (same nets, part states and metrics on every level, wrong circuit
and extra build of the design, in four part orders).

**The model in short.** Values 0, 1, `'X'` (not known), `'Z'` (no driver; an input reads Z as 0). Integer time; a
gate's output changes exactly its `delay` after an input (transport delay: a short pulse still comes out). A part
with memory takes a new state only after its inputs have held for its `delay` (hold rule), else X where the
candidates differ. A clocked part acts on clock 0 → 1; data that changes at the same instant as the edge reads X.
Power-on: every driven net and every state X. A step that is still changing after `M.TLIMIT` (8 × the sum of the
part delays + 64) oscillates: the nets that kept changing become X.

```js
const M = SPICE.seq.compile(level, circuit);       // the circuit as nets and parts. ~0.05–0.15 ms
let st  = SPICE.seq.powerOn(M, inputs);            // 重新上电: everything X, then the switches settle
st      = SPICE.seq.step(M, st, inputs);           // one switch change / button press or release
SPICE.seq.outputs(M, st);                          // { Q: 0 | 1 | 'X' | 'Z', … }
SPICE.seq.view(M, st);                             // a SimResult (§4) for editor.setSimResult and the status line
```

- **`compile(level, circuit)` → `M`.** Compile again after every edit of the circuit (comps or wires); a move of a
  part does not need it. `M` is not changed by running (it only holds scratch buffers), so one `M` serves every
  click until the next edit. Fields a caller may read: `M.level`, `M.parts` = `[{ id, type }]` of the parts with
  memory (comps sorted by id), `M.conflict` = `null` or the Chinese message when two outputs drive one net (the
  net then reads X; `runLevel` fails every step with that message), `M.TLIMIT`. Everything else is internal.
- **`powerOn(M, inputs, keep?)` → `state`.** `inputs` = `{ name: 0 | 1 }` (missing = 0). Without `keep`: power-on
  as above (「重新上电」). With `keep` = `SPICE.seq.keep(M0, state0)` of the board **before an edit**: the circuit goes
  on from there instead of from X. A part with memory that still has the same id **and** type starts with the bits
  it had; a net starts with the value its driving pin had (so a latch the player built from two NOR keeps its bit
  too); anything new (a new part, the outputs of a new part) starts X. Then every part is evaluated once and the
  circuit settles like a step: an edit that changes nothing changes nothing (`tEnd` = 0), a moved or cut wire acts
  as if it had been changed on the live board, and a clock that is 1 after the edit is not an edge. `inputs` may
  differ from the kept ones (that is then part of the same step). `keep` with `parts` alone (`{ parts:
  SPICE.seq.partStates(M0, st0) }`) is the stricter rule of the design text (§3.6): nets start X, and the parts with
  memory hold still until the gates around them have settled; a loop of plain gates loses its bit then.
- **`step(M, state, inputs)` → the next `state`.** `state` is not changed. The switches that differ from
  `state.inputs` change at t = 0 and the circuit runs until nothing is due. A step with equal inputs returns an
  equal state. Level rule (not checked here, the level tests check it): a step that changes a clock changes
  nothing else. On the live board: a toggle = one step; a clock button = one step on pointer down (1), one on
  release (0). Throws `Error('SPICE.seq.step: this state belongs to another circuit')` when `state` does not fit
  `M` (compiled from a circuit with other nets or parts).
- **`state`** — treat as opaque and immutable (the engine shares arrays between states); what a caller may read:
  ```js
  {
    inputs: { D: 1, CLK: 0 },   // the switch values of this state (every level input, 0 | 1)
    warnings: [ 'X1 的时钟脉冲太窄，来不及存，结果未知。' ],   // Chinese (i18n), of THIS step only; [] normally
    notes: [ { kind: 'narrow', id: 'X1' } ],                 // the same, as data: kind 'osc' { nets, ids } |
                                                             // 'narrow' | 'unstable' | 'uncertain' { id }
    oscillated: false,          // this step hit the time limit
    tEnd: 9,                    // the time of the last change of this step, in gate delays
    v, s, clk                   // internal: net values by net index, state bits and last clock value by part
  }
  ```
  A state fits every `M` compiled from the **same circuit** (same comps and wires; positions do not matter), so
  `row.state` of `runLevel` can be shown and stepped on with the board's own `M`. After an edit use `keep`.
- **`outputs(M, state)`** → `{ lampName: 0 | 1 | 'X' | 'Z' }` for every level output.
- **`view(M, state)`** → a `SimResult` exactly as §4 (`outputs`, `pinValues`, `nets`, `netOfPin`, `current`,
  `transistors: {}`, `shortNets: []`, `warnings`) plus `sequence: true` and `oscillated`. `warnings` = the static
  ones of the circuit first (open inputs, as §4), then `state.warnings`. `ok` is `true` and `status` `'ok'` also
  for an oscillating step (its lamps are X and the warning says why); only a two-driver net gives `ok: false`,
  `status: 'conflict'`, `message`. X shows as `'X'` in `pinValues` (the board draws 「?」).
- **`keep(M, state)`** → `{ parts: { partId: { type, bits } }, nets: { drivingPinKey: 0 | 1 | 'X' } }`, plain data
  (ids and pin keys, no net numbers) for `powerOn` after an edit. Take it from the old `M` and state **before**
  compiling the edited circuit (or keep the old `M` around).
- **`partStates(M, state)`** → `{ partId: { type, bits: [0 | 1 | 'X', …] } }` (REG4 / CNT4 / ACC: Q3‥Q0; RAM2:
  word 0 then word 1, MSB first; SR / DLATCH / DFF: one bit).
- **`replay(M, steps, upTo?)`** → the state after step `upTo` (default: the last), from power-on with `steps[0]`.
  `steps` = `level.tests` or plain input objects. `replay(M, level.tests, k)` equals `runLevel(…).rows[k].state`.
- **`SPICE.simulate(level, circuit, inputs)` on a sequence level** = `view(M, powerOn(M, inputs))`: the board just
  after power-on with those switches. It keeps no state; the live board uses `SPICE.seq`.

**Warnings of a step** (i18n keys `sim.warn.seq*`; texts of the design §3.9):
`电路在振荡：{list} 一直在变，按未知处理。` (`list` = the names of the nets that kept changing, at most 6 then ` …`) ·
`{id} 的时钟脉冲太窄，来不及存，结果未知。` (the clock left 1 before the part's delay had passed) ·
`{id} 的输入没稳住就又变了，结果未知。` (a second target before the first was taken) ·
`{id} 的时钟不确定（?），存的数按未知处理。` (clock 0 → X or X → 1). The last three are given only when that part ends
the step with an unknown bit, once per part, and never for a power-on from X (nothing was lost). No reference of
tier 5 runs with a warning.

**Cost.** Per reference: a whole `runLevel` 0.15–0.5 ms, a live `step` 2–5 µs, `view` 2–20 µs, `compile` ≤ 0.15 ms
(Node, warm; the first call of a part type fills a cache of its ternary answers). An oscillating step costs
`TLIMIT` instants (seq-2's AND/OR loop: about 0.1 ms a step).

## 4c. Analog engine — `SPICE.analog` (analog.js, solver.js, v1.6)

Used only for a level with `mode: 'analog'` (tier 6; later tier 7). logic.js hands such a level over in `simulate`,
`runLevel`, `toNetlist` and `parseNetlist`, and nothing in §3–§5 changes for the other levels. The reasons, the equations
and the measurements behind the numbers are in docs/DESIGN-v16-analog.md §4–§6. Every function here is pure: the same
arguments give the same answer, nothing is kept between calls, and there is no DOM.

**The model in short.** Plain numbers in SI units; GND is 0 V. Every ideal source stands between one net and GND, so the
voltage of a net with a source is known and nodal analysis finds the others. The parts and their equations: §1.
- **A DC curve** (`analysis.type: 'dc'`) is one sweep from the first line of the sheet to the last, and each line starts
  from the one before. So a circuit with two stable states shows the one it would really be in on the way up.
- **A waveform** (`'tran'`) starts with the power off: every capacitor is empty at t = 0. Every net has 0.1 pF to GND.
- **Limits are counted, never timed**, so a circuit gets the same answer on every device: Newton 80 iterations a solve (it
  has settled when no net moves by more than 1 µV + 1 ppm), then at most 60 steps of gmin and 60 of source stepping, then an honest
  「算不出稳定的电压…」; a waveform 1100 steps, 6000 iterations, 250 000 iterations × elements, and it ends when an output
  rises through 2.5 V for the ninth time.
- **Order never matters**: parts, wires and wire ends in another order give the same numbers, bit for bit.
- **Two supplies on one net** (a source, VDD, GND) are a short: nothing is computed. **More than 10 A** in a part is a short
  too: the part burns. (In a waveform the run fails for it only when the board uses more than 100 W on the average: the
  spike that charges a capacitor is no short.)
- **A net that no current can reach** from a supply or GND floats: its voltage is `null`, never 0. (In a waveform the
  player's own capacitors are a way for a current; the 0.1 pF and the level's loads are not.)

What the UI calls (`circuit`: always the player's circuit; `result`: what `run` gave; `place`: what `at` gave):

| function | gives |
| --- | --- |
| `run(level, circuit, errors?)` | the run (§5 'Analog levels'); `SPICE.runLevel` calls it |
| `curves(level, circuit, result)` | the lines of the sheet: `{ pencil: { x: [], y: [] } \| null, also: { GRID: { x, y } } }`; DC: four points a printed line; `null` while OUT floats or two supplies touch |
| `trouble(level, result)` | what is wrong with the board itself, in words, or `null` (a short, a burning part, a loose output, no solution). That a line misses the band is not trouble |
| `lines(level)`, `opening(level)` | x of every printed line (V, A or s); where the scan bar stands when the level opens |
| `place(level, x)` | the words of the scan bar: `{ name: 'BAT', value: '4.5 V' }` (`level.sweepLabel` or the source; `t` for a time) |
| `at(level, result, x)` | the computed state nearest to x, `{ x, line, inputs, state }`: a line of the sweep, a step of the waveform (never a value between two steps) |
| `view(level, circuit, place)` | the board at such a place (below) |
| `picture(level, circuit, inputs)` | the board at rest with these voltages: `view()` plus `analog: true`, `outputs`, `warnings: []`. This is what `SPICE.simulate` answers |
| `supplies(level)`, `loads(level)` | how inputs and loads are drawn: `[{ id: 'IN:BAT', name, kind: 'battery' \| 'step' \| 'sine', swept }]`, `[{ id: 'OUT:OUT', name: '收音机', swept }]` |
| `steps(level, type)`, `step(level, comp, dir)`, `initial(level, type)` | the value list or `null`; the value one step up (1) or down (−1); the value of a new part (`undefined`: a part without one) |
| `tidy(level, circuit)` | a copy with every value on today's list (nearest step), for a saved board |
| `numbers(comp, live)`, `range(level, type)` | the lines of a part card: `[own numbers, what flows now]` (`live` = `view().parts[id]`); the one line of the 零件栏 |
| `show(v, unit, digits?)`, `card(v, digits?)`, `read(text)` | 4700 → 「4.7 kΩ」 for people (three digits, a real minus sign); → `4.7k` as a card writes it; and back (`NaN` when it is no number) |
| `deck(level, circuit)`, `parse(level, text, previous)` | §3 |

**`view()`**:
```js
{ ok: true,                      // false: nothing could be computed; then there are no volts, parts, wires, power
  message: null,                 // Chinese: a short, a burning part, no solution
  burnt: 'D1' | null,            // the part (or load) with more than 10 A
  volts: { 'R1.1': 4.5, 'M2.G': null, … },   // every pin of the full circuit; null = floating
  parts: { R1: { v, i, p } },    // volts across it, amperes through it from its first pin to its second, watts.
                                 // NPN: v, i from C to E, ib into B; NMOS, PMOS: from D to S (a PMOS that conducts has
                                 // both below 0); INV: a = V(A), v = V(Y), i out of Y
  wires: { w1: 0.0003 },         // amperes, + from end a to end b; a wire that closes a loop carries 0
  power: 0.0051 | null,          // watts of the whole board; null when a part burns
  short: [ 'IN:BAT.P', … ],      // the pins where it sparks: of the net that two supplies share, or of the part that burns
  netOfPin, nets: [{ name, pins }] }          // what is wired to what, always there
```
- The currents of a net add up to 0 (what is left over is the current of its source), and the power is the sum of `parts`
  and loads: what a player reads on the board obeys Kirchhoff.
- **A state that was computed is shown, never solved again** (`place.state`): on a circuit with two stable states a second
  solve could find the other one. `state: null` is for a line the run did not compute.
- Cost (Node): `view()` and a whole run of tier 6 well under 1 ms each, a waveform 2–20 ms, the longest runaway about 50 ms.

**Messages** (i18n `sim.analog.*`, `run.analog.*`; the whole list with its rules: design §4.6). About the board itself:
「BAT 直接接到了 GND：短路」, 「GRID 和 BAT 直接接在一起：两个电源顶着，短路」, 「D1 里的电流超过 10 A，等于短路：这条路上没有电阻挡着」,
「算不出稳定的电压：…」, 「电路翻得太快，打印纸画不下：…」, 「OUT 悬空：没有一条能走电流的路通到它」. About a line:
「BAT = 9 V 时 OUT 应在 2.85–3.15 V，实际 9 V」, 「IN = 2.25 V 时 OUT 应高于 4 V，实际 0.77 V」. The band and the number are
printed with the same digits, as many as it takes to see that the number is outside; an edge below 0 V or above the
highest supply is not printed (「应高于」 / 「应低于」).

`SPICE._analog` and `SPICE._solver` are internals: the tests, the drawing of the sheet (`xAxis`, `VDD`) and the value strip
(`PARTS[type].unit`) read them, nothing else.

## 5. Level runner — `SPICE.runLevel(level, playerCircuit)` (logic.js)

```js
LevelResult = {
  passed: true|false,
  errors: [ '…' ],               // structural problems (types not in palette, too many parts); passed=false
  rows: [ { inputs:{A:0,B:1}, expected:{Y:1}, actual:{Y:1}, passed:true, message:'', sim: SimResult } ],
  firstFail: -1,
  metrics: { parts, cost, delay, transistors, staticRows },   // v1.6, analog levels: also power
  par: { …same fields, from level.solution… },                // v1.6, analog levels: level.par, { parts, power }
  stars: 0..3
}
```
- Row passes iff `sim.ok` and every expected output equals the actual value exactly (Z/X fail).
  Row `message` examples: "输出 Y 应为 1，实际为 0" · "输出 Y 悬空：没有接到任何信号" · "短路！电源和地被直接接通"
  · "两个输出接在了一起：X1 的输出 Y、X2 的输出 Y 接到了同一个节点 Y" · "电路振荡，无法稳定".
  Player-facing messages (parser errors and run-time messages alike) call a net **节点**, never 网络.
- `parts`: player components (not fixed, not locked). Gate mode: `cost` = Σ LIB cost of player comps,
  `delay` = longest IN→OUT path summing LIB delays (`null` if cyclic or no path), `transistors`/`staticRows` = null.
  Switch mode: `transistors` = player NMOS+PMOS count, `staticRows` = number of test rows in which any
  resistor (locked or player) has a strong 1 on one side and a strong 0 on the other (wasted current);
  `cost`/`delay` = null.
- `par` = metrics of `level.solution` (memoised per level id).
- Every row is always checked (also on a level with `showRows`). Since v1.4 (E4) the circuit is analysed
  **once** per call (nets, gate list, open-input warnings, wire directions) and every row is simulated on that
  analysis; each row still gets its own `sim` object, equal to `SPICE.simulate(level, playerCircuit, row.inputs)`
  (tests/engine-v14.test.js compares the two for every level and its wrong circuits). alu-7's 1024 rows: about
  30 ms in Node, 130–150 ms before.
- A failed run earns 0 stars. A passing run earns one star plus one for **each** independent target met in that run.
  Gates use cost and delay. Switches use parts and staticRows. A value equal to its target qualifies.
  Keep the best total from a single run. A saved one-star pass with both metrics can recover the previously blocked second bonus.
- `SPICE.truthTable(inputNames, outputNames, fn)` helper → tests array, all 2^n rows in binary order
  (first input is the most significant bit); `fn` receives an object `{A:0,B:1}` and returns `{Y:…}`.
- **Every row, always (v1.4).** `runLevel` checks every row of `level.tests` and `rows` has one entry per test, in
  the order of `level.tests`, whatever the level's `showRows` says: `showRows` and `groups` are about what the 真值表
  shows (§8 'The 真值表 by numbers and long tables'), never about what is checked. `firstFail` is an index into
  `level.tests`. alu-7 has 1024 rows.

### Sequence levels (v1.5): `level.sequence === true`

What the engine reads from the level: `sequence: true`; `tests` = the **steps in order** (`tests[0]` is the
power-on step, each later one the switches after that step); `tests[k].expected[o] === null` = lamp `o` is not
checked in step k (shown 「–」); `clocks: ['CLK']` only for the netlist header (§3) — to the engine a clock is an
input like any other. `runLevel` keeps its shape; a row is

```js
{
  step: 3,                       // index into level.tests (0 = power-on); rows[k].step === k
  inputs: { D: 1, CLK: 1 },      // copy of tests[k].inputs
  expected: { Q: 1 },            // copy of tests[k].expected (null = not checked)
  actual: { Q: 0 },              // every level output: 0 | 1 | 'X' | 'Z'
  passed: false,                 // every expected value that is not null equals actual exactly (X and Z fail)
  message: '第 3 步：Q 应为 1，实际是 0',
  state,                         // the SPICE.seq state after this step (§4b): for click-to-replay and the board
  sim                            // SPICE.seq.view of that state (a SimResult), built on first read
}
```
- The state carries from row to row: row 0 = `powerOn(M, tests[0].inputs)`, row k = `step(M, rows[k-1].state,
  tests[k].inputs)`. **Every step is run**, also after a failing one; `firstFail` = the first row with `passed:
  false`, `passed` = no structural error and no failing row.
- `message` ('run.step' + 'run.stepPin', joined by 「；」 when several lamps are wrong, in the order of `expected`):
  `第 {k} 步：{pin} 应为 {exp}，实际是 {act}`. `k` is `row.step` (the power-on step is 第 0 步; its lamps are normally
  not checked). `act` is `0`, `1` or `?（未知）` for X; a lamp without a signal (Z) reads `{pin} 应为 {exp}，实际悬空`
  ('run.stepOpen'). Empty for a passing row. On a circuit with a two-driver net every row fails with the conflict
  message of §5 and `sim.ok === false`.
- `row.sim` is a getter that builds the view once (a run makes up to 32 rows and the game shows one or two);
  `row.sim.warnings` holds the step's warnings after the static ones, `row.state.warnings` only the step's.
- To show row k on the board: `editor.setSimResult(rows[k].sim)`, and go on from it with `SPICE.seq.step(M,
  rows[k].state, inputs)` where `M = SPICE.seq.compile(level, circuit)` of the same circuit. If the circuit was
  edited since the run: `SPICE.seq.replay(M, level.tests, k)`.
- `metrics`: `parts`, `cost` as on every gate level; **`delay` = seqDelay** (design §3.5): the longest path from a
  switch that ends at a lamp, or at a data pin of a clocked part that reaches a lamp. Parts are nodes; a path
  entering a clocked part through its clock pin adds `delay`, through a `comb` pin `comb.delay`, and any other pin
  of a clocked part ends the path. Each part at most once on a path (a latch loop is walked once round), except
  that a path may end at a data pin of a part it already passed (a register feeding itself through logic: the
  clock period). `null` when no path reaches a lamp or the search passes 2 × 10^6 steps. On a circuit without
  loops and clocked parts seqDelay = the delay of §5 (tested on every shipped gate reference).
  `par`, `stars`: one star for a pass plus one each for cost and delay within par.
- `SPICE._logic.seqDelay(level, circuit, opts)` (tests only): `opts.from` = only these switches, `opts.outsOnly` =
  data pins count nothing (a NAND build's own clock → output delay).

### Analog levels (v1.6): `level.mode === 'analog'`

`runLevel` checks the parts themselves as on every level (types not in the 零件栏, too many parts) and hands over to
`SPICE.analog.run` (§4c). Its result has the fields above and a few more; what a 0 / 1 level has and an analog level has
not is `null`.

```js
{
  passed, errors, firstFail, stars,
  rows: [ {
    inputs: { BAT: 9 } | t: 2e-6,    // the line: the value of the sweep, or the time in seconds
    expected: { OUT: [2.85, 3.15] }, // the band, both edges inside; null = this line is not checked
    actual: { OUT: 2.571 },          // volts; null = floating, or a line that the run did not reach
    passed, message,                 // message: '' on a line that passed
    bad: ['OUT'], off: 0.93          // the outputs outside, and how far, in widths of the band
  }, {
    measure: 'period' | 'high' | 'low', of: 'CLK', expected: [4.5e-6, 5.5e-6], actual, passed, message, bad, off
  } ],
  message: 'BAT = 9 V 时 …',          // the one message of a failed run ('' when it passed) …
  named: 18,                          // … and the index of the line it speaks of (−1: about the board as a whole)
  metrics: { parts: 2, power: 0.000925, cost: null, delay: null, transistors: null, staticRows: null },
  par: { parts: 2, power: 0.001 },
  curve | wave, measures              // the numbers the board shows (`at()`); never saved
}
```
- **One message.** It names the line that is farthest outside its band, measured in widths of the band (the first one of
  equals); a measured line (a period) speaks before the others. `firstFail` stays the first line that failed. The UI
  shows `message` and moves the scan bar to `named`; the other lines are red on the sheet.
- **A board that cannot be computed** (a short, a burning part, a run stopped early) has its message in `errors` and in `message`,
  `rows: []`, `firstFail: -1`, `named: -1`. When Newton finds nothing on one line, that line and those after it fail
  with 「算不出稳定的电压…」.
- `power` = the average power of the whole board, loads included, in watts: the mean over the lines of a DC sheet, over
  the time of a waveform; `null` when a line could not be computed. It is reported for a failing board too.
- A line passes when every checked output is inside its band; 1 µV of tolerance, so that rounding decides nothing.
- **Stars**: one star for passing every line plus independent stars for `parts` ≤ `par.parts` and `power` ≤ `par.power`. The par is written in
  the level file, a little above what the reference uses, and is not computed from `level.solution`.
- A row has no `sim`. To show a line on the board: `A.view(level, circuit, A.at(level, result, x))`.

## 6. Level data (src/levels/<id>.js + src/story.js, assembled by levels.js)

The schema below is the assembled `SPICE.LEVELS` entry. In the source, `client`, `brief`, `dialogueBefore`,
`dialogueAfter` and `fact` come from `SPICE.LEVEL_STORY[id]` in `story.js`; every other field comes from
`src/levels/<id>.js`, which pushes `level({...})` onto `SPICE._levelDefs`.

```js
SPICE.TIERS = [ { id:'mos', name:'晶体管', era:'1947 – 1960s', mode:'switch', blurb:'…' }, { id:'gate', … }, { id:'adder', … } ];
SPICE.LEVELS = [ {
  id: 'mos-1', tier: 'mos', num: 1,          // ids: mos-1..mos-5, gate-1..gate-8, add-1..add-3, alu-1..alu-7 (v1.4), seq-1..seq-7 (v1.5), can-1..can-6 (v1.6)
  title: '接通', client: '小伏',
  brief: '…',                                 // 2–4 short sentences, story framing of the job
  goal: '…',                                  // one line, what must be true
  mode: 'switch',
  rails: false,                               // switch mode: show VDD/GND
  inputs: ['A'], outputs: ['Y'],
  palette: [],                                // component types the player may place here
  maxParts: null,
  layout: undefined,                          // optional fixed-comp position overrides
  locked: [], lockedWires: [],
  tests: [ { inputs:{A:0}, expected:{Y:0} }, { inputs:{A:1}, expected:{Y:1} } ],
  solution: { comps:[], wires:[ { id:'w1', a:{comp:'IN:A',pin:'P'}, b:{comp:'OUT:Y',pin:'P'} } ] },
  wrong: [ { why:'什么都没连', circuit:{comps:[],wires:[]} } ],   // ≥ 2, each must fail
  unlocks: null,                              // e.g. 'NAND' (shown on the result screen)
  hints: ['…','…','…'],                        // 3 clues on a side level, 4 or 6 entries including the answer on the main path
  tutorial: [ { text:'…', target:'pin:IN:A.P', until:'wired' } ],   // optional step-by-step guide
  dialogueBefore: [ { who:'xiaofu', text:'…' } ],
  dialogueAfter:  [ { who:'delta',  text:'…' } ],
  fact: '…'                                    // short real-history note shown on the result screen
} ];
SPICE.CHARACTERS = { delta:{name:'Δ', title:'前将军', color:'#ffb627'}, xiaofu:{…}, rewop:{…}, latot:{…}, narrator:{name:'', title:'旁白', color:'#8b97bd'} };
SPICE.STORY = { title:'SPICE', prologue:[…], tierIntro:{mos:[…],gate:[…],adder:[…]}, tierOutro:{…}, epilogue:[…] };
```

**Hints**
- **Every level** (`tests/levels.test.js`) has three initial clues of up to 100 characters each. They lead from
  the idea to a method and a nudge. Each of the 42 extended main levels has two further clues.
  All 65 main levels have a separate final answer of up to 100 characters, at entry 4 or 6. The warning
  and explicit reveal button appear after clue 3 or 5. The read-only solution under the answer comes
  from the current reference. Viewing or copying never changes the work or stars.
  A side level ends at clue 3. On loading older saves, cap its revealed count at 3 and recalculate both totals.
- **For the first three clues, the original last-hint standard applies to mos-2, mos-3, mos-4, mos-5, gate-1, gate-2, gate-3, gate-4, gate-5, gate-6,
  gate-7, gate-8, add-1, add-2, add-3, alu-1, alu-2, alu-3, alu-4, alu-5, alu-6, alu-7, seq-1, seq-2, seq-3, seq-4,
  seq-5, seq-6, seq-7, can-1, can-2, can-3, can-4, can-5, can-6, spi-1, spi-2, spi-3, spi-4 and spi-5**, the first seven tiers' main levels except mos-1
  (the lead's rule for player request 5; fix-hints brought gate-2, gate-4, gate-5, gate-7, add-2, add-3 and mos-4
  under it, r4-hints the other eight; v1.4 the seven 运算器 levels, `tests/steps/alu.js`; v1.5 the seven 时序与存储器
  levels, `tests/steps/seq.js`; v1.6 the six CANCER levels, `tests/steps/can.js`):
  - **Hint 3 leaves one real step.** The step must not be printed in the first three hints, the goal, the tutorial, the
    client, the brief, the dialogue before the level, the tier intro, a part's tooltip, or the previous level's
    pass card (its 历史档案 fact, the new part's text and the dialogue after it). A question whose answer is a
    name or formula from hint 1 or 2, or a part's tooltip definition, is a lookup, not a step. For this reason
    gate-3's fact prints only De Morgan's first form and says a second one exists: the second form,
    非(A 或 B) = 非A 且 非B, is gate-4's three-star circuit.
  - **Guided tutorial levels.** On mos-2, gate-1, add-1, alu-1 (v1.4), seq-1 (v1.5) and can-1 (v1.6) the tutorial places every part
    of the reference and asks for every wire, so it dictates the answer by design. Their tutorial bubbles are left out of the "printed"
    check: the hints serve a player who skipped the bubbles or comes back later. The step must still not be
    printed anywhere else in the list above.
  - **Hint 3 is still a strong nudge.** A stuck player who has read the first three clues should earn ★★★ in a minute
    or two, without trying many parts.
  - **Regression test:** `tests/hints-steps.test.js` keeps each level's step out of print, checks every hint
    claim in the simulator, and fails when a level is neither under the standard nor a listed exception.
- **Wiring lessons** such as mos-1 and the first side levels that introduce a new chip may spell out the wiring from the start.
  The manual explains this exception as well as the opt-in sixth answer.
- **No screen-position words** (`tests/levels.test.js`, v1.1 f6) in hints, goals and tutorial bubbles (左边 右边 上面
  下面 顶部 底部 旁边 中间的 …): a bubble names the pin or the part (栅极 G, 漏极 D, 源极 S, 地 GND, 电源 VDD, as the board
  labels them). A gate's input pins carry no letter on the board, so a bubble says 「圈出的输入引脚」 (the
  tutorial ring marks the target pin) and 「另一个输入引脚」. Keep these bubbles short: a longer add-1 bubble
  covered the toolbar (`tests/e2e-overlays.js`).
- **Quotes** (`tests/levels.test.js`, hints, goals and tutorial bubbles): 「」 for the names of buttons, tabs and
  UI terms (「运行测试」, 「引脚」, 「期望」, 「悬空」) and for text quoted from the screen (gate-4 quotes its goal:
  「只有 A=0 且 B=0 时 Y=1」; a hint that points back to a level names its title as the level list shows it:
  「照「N 管下拉」那一关…」, not 「上一关」 where side levels stand between; an s1 follows its home, so its 上一关 is
  the home); “” for in-world phrases and logic words (“A 通过”, “至少两票赞成”, “探测器”, “且”).
- **Typography** (`tests/levels.test.js`): an = has a space on both sides (Y = 非 A, “B 通过” = B 且 S) or on
  neither (A=1, 1+1=10), never on one side only. Goals are plain words: no code notation (no ASCII ? or :). add-3's
  example sum 11 + 01 = 100（3 + 1 = 4） keeps no-break spaces (U+00A0) so that no screen breaks it; no other goal,
  hint or bubble has one.
- **Last rows** (`tests/e2e-hints-gate.js`): no hint in the hint card and no goal (任务 panel, canvas goal chip)
  leaves one or two characters alone on its last row. Line breaks depend on the fonts, so the check pins the text
  to reference fonts (Inter and WenQuanYi Zen Hei, what the game's font stack falls back to on the Linux test
  machine) and prints SKIP where Chromium cannot draw with them. Players' fonts differ, so this keeps the texts
  tidy but guarantees nothing on their devices; that is the layout's job (ui.js). `SHORT_LAST_ROW_OK` and
  `GOAL_SHORT_OK` list the older texts that still end short.
- **Board order:** the switches on the board follow the 真值表 columns (lv.inputs), except where wires would cross;
  then the level says how its switches are ordered: gate-7's tutorial (S sits between A and B) and add-3's goal
  (开关按位分组: A1, B1 feed the FA, A0, B0 the HA). `tests/levels.test.js` lists the exceptions.

**Sequence levels (v1.5, `src/levels/seq-*.js`).** `sequence: true` and `clocks` (§5) are level fields; `tests` are the
steps in order. The rule of `tests/levels.test.js`: 2 to 32 steps; every clock is 0 in step 0; every later step changes at
least one input, and a step that changes a clock changes nothing else (the engine applies one step's changes at once, so
data and clock in one step would be a race).
- `steps(ins, outs, script, model, groups)` of `src/levels/_lib.js` writes them: `script` = the inputs that change, step
  by step (`{ LD: 1, D: 9 }`; `groups` names the numbers), `model` = the rule of the goal (`init()`, `step(state, prev,
  cur)`, `out(state, cur)`; null = nobody knows yet, so the step does not check it). `rise(prev, cur, 'CLK')` tells a
  rising edge.
- **The steps have to tell wrong circuits from right ones.** `tests/seq-steps.test.js` runs every circuit that is one
  wire away from the reference (a wire missing, an input fed from another source, two inputs crossed) and the mistakes
  players make; each must fail, and the few that pass are listed there with the reason. A new or changed list of steps
  has to keep that test green. Write the start for the eyes: the first ten steps (about what a phone shows of the
  步骤表 without scrolling; a few more while the level has no brief) show the idea of the level, the numbers that catch
  crossed wires come after them.
- The fixtures in `tools/design-v15/levels-v15.js` mirror the seven shipped step lists and the first three hints.
  Seq-4 to seq-7 use 25, 32, 31 and 32 steps, with 7, 12, 9 and 11 rising edges respectively.
- On a split screen the goal of a digital board goes beside the tabs. The editor reserves space for controls
  inside its canvas, including the live value strip. Check the reference switches, lamps and parts after layout
  and after a resize. On short portrait screens an overflowing goal opens in place with a tap.
  Analog boards have their own folding goal and use the sheet beside the board or the temporary strip.
- Room for the parts (`tests/e2e-v15-levels.js`, p): the parts of the reference, dropped one after another where the
  reference has them, stay there. A dropped part takes the nearest free spot on the grid of 20 that is 20 units clear
  of the others (§7 "Where a part may be"), so rows that are too tight send the last part to another column: four MUX
  in one column need rows 140 apart, the first at y = 80 or 100. Lamps that each take one MUX stand on the same rows.
- seq-3, the first level with a clock, has two bubbles that explain it (↑ and ↓; a button to hold). They build nothing:
  only seq-1 is guided.

**Analog levels (v1.6, `src/levels/can-*.js`).** `mode: 'analog'`. `tests` are the lines of the 打印纸, one for each point of the
analysis. `tests/levels.test.js` enforces the rules of this table (and that no other level has these fields).

| field | content |
| --- | --- |
| `rails` | `'gnd'`: GND alone, the inputs are the only supplies; `true`: VDD (5 V) and GND. PMOS and INV need `true` |
| `sources` | one for every input: `{ BAT: { dc: 9 } }`, `{ IN: { pulse: [v1, v2, delay, rise] } }` or `{ AC: { sin: [offset, amplitude, Hz] } }`; and a current that the level draws out of an output: `{ LOAD: { i: 'OUT', dc: 0 } }` (no input of the board) |
| `analysis` | `{ type: 'dc', sweep: 'BAT', from: 0, to: 9, step: 0.5 }`, `sweep` = one of `sources`; or `{ type: 'tran', step, stop, hmax? }` |
| `tests` | `{ inputs: { BAT: 4.5 }, expected: { OUT: [1.4, 1.6] } }`, in time `{ t: 2e-6, expected }`: one for each point of `analysis`, at most 41; `expected.OUT: null` = printed, not checked. After them, on a waveform only, measured lines `{ measure: 'period' \| 'high' \| 'low', of: 'CLK', expected: [lo, hi] }` |
| `plot` | the axis of the sheet, `{ min: 0, max: 9, also: ['GRID'] }` (`also`: inputs drawn as faint lines); it holds every band |
| `values`, `defaults` | for each type of the 零件栏 that has a value, and for no other: its steps, 2 to 19, ascending (`{ R: [1000, 2000, …] }`), and the step a new part starts with |
| `loads` | what the level itself hangs on an output, `[{ type: 'R' \| 'C' \| 'D' \| 'I', id: 'RLOAD', a: 'OUT', b: '0', value \| src }]`. No parts of the player's count, but their power counts. The id must not look like one of the player's (`RLOAD`, never `R9`) |
| `loadName` | the word for that load on the board (灯, 收音机): there exactly when `loads` holds something a player would see |
| `sweepLabel` | the words for the sweep (负载电流): there exactly when no pin of the board has its name |
| `par` | `{ parts, power }`, power in W: written here, a little above what the reference uses (§5) |
| `maxParts` | 24: it bounds what a run can cost |

- `src/levels/_lib.js` writes the lines: `curve(analysis, 'OUT', (x) => [lo, hi] | null)`, `wave(analysis, 'OUT', (t) => …)`, and
  the value lists: `series(E6, from, to)` (1 1.5 2.2 3.3 4.7 6.8). All numbers are in SI units.
- `loadName` and `sweepLabel` are player text (keys `level.<id>.loadName|sweepLabel`, §14).
- **`wrong`**: each one fails with the message the design gives it: what a wrong circuit teaches is the line it misses, and by
  how much. Other builds that pass, with their stars: `tests/fixtures/v16-can.js`.
- The level files are the design's data, field by field (`tools/design-v16/levels-v16.js`; a test compares them).
  The design's own proofs: `node tools/design-v16/check.js` (engine, texts, hints, pars; 15 s; the only thing it still
  reports is 「… is in the game already」 for the 89 strings that v1.6 took over) and `search.js` beside it (no circuit
  with fewer parts than the par passes, whatever its values).
- An analog level has no `sequence`, `clocks`, `groups` or `showRows`.

Tutorial `target` strings (resolved by the UI): `palette:<TYPE>`, `run`, `netlist`, `truth`, `hint`,
`delete`, `input:<name>` (the IN switch on canvas), `output:<name>`, `pin:<compId>.<pin>`, `comp:<compId>`, or `null` (centre bubble).
v1.6, analog levels only: `scan` (the scan bar); `truth` is the 打印纸, on a phone the small one under the board (a short phone
keeps that one back and lays it over the board for such a step).
Tutorial `until` values: `next` (user presses 下一步), `placed:<TYPE>`, `wired` (any new wire),
`wire:<pinKey>-<pinKey>` (that exact connection exists, any order), `toggled` (an input switch was flipped),
`ran` (run pressed), `passed` (level passed), `netlist` (netlist text edited).
v1.6, analog levels only: `value:<compId>` (the value of that part was changed once), `scanned` (the scan bar or a sheet was
moved, or ▶ pressed). The tutorial hears of both when the finger has let go and rested for 0.65 s (at once with `?fast=1`), so that
nobody who tries three values is interrupted. There is no `toggled` there: a supply has no switch.
**Roles (v1.6, analog levels only).** The steps name the parts of `solution` (`R1`, `C1`). On the player's board another part of the
type may stand in that place, and an R or a C has no front: `tutCast()` in ui.js gives the names to the parts that the wires so
far suit best, and the steps, their rings and `debug.state().tutorial` go by the parts of the board. A part that a step asks
for lands where `solution` has it. With its part selected, a `value:` step points at the value strip.

## 7. Editor — `SPICE.Editor` (editor.js, Canvas 2D)

```js
const ed = new SPICE.Editor(containerDiv, { onEvent(type, payload) {} });
ed.load(level, playerCircuit)       // (re)builds the scene: fixed comps + locked + player; keeps the view if same level
ed.getCircuit() -> playerCircuit     // deep copy, player comps + player wires only
ed.addComponent(type, worldXY?) -> id   // uses SPICE.nextId / SPICE.autoPlace (with the live parts as onBoard) when worldXY omitted;
                                      // with worldXY (a drop from the 零件栏): the nearest free spot to that point, see "Where a part may be"
ed.deleteSelection() -> boolean
ed.clear()                            // remove all player comps & wires
ed.setSimResult(sim | null)           // live values: wire glow, lamps, transistor on/off, shorts (v1.6: volts and amperes, 'Analog boards')
ed.setValue(id, value) -> boolean     // v1.6: another value for one of the player's parts on an analog level; true when it changed
ed.select({ kind:'comp'|'wire', id } | null)   // v1.6: what a tap there would select (the guide of an analog level)
ed.setHighlight(targetString | null)  // pulsing ring around a tutorial target
ed.getScreenRect(targetString) -> {x,y,w,h} | null   // client (viewport) coords, for the tutorial overlay
ed.fit()  ed.zoomBy(f)  ed.resize()  ed.flash('success'|'fail')  ed.destroy()
// v1.1 round 4:
ed.setInsets({ top, bottom, side })   // CSS px the UI's chips cover at the top / bottom of the canvas; side: panels stand beside the board. See "View"
ed.focusParts(id?) -> boolean         // the close-up view for small screens, see "View"; true when it is on
ed.getView() -> { zoom, cx, cy, scale, fitScale, focused, auto }   // not for game logic: tests and notes
```
Events (via `onEvent`): `change` `{reason:'add'|'move'|'wire'|'delete'|'clear'}` (only for edits
the player made, not for `load`; v1.6 also `{reason:'value', id}`), `toggleInput` `{name}`, `select` `{kind:'comp'|'wire', id} | null`,
`placed` `{type, id}`, `wired` `{a:pinKey, b:pinKey}`, `invalid` `{message}` (e.g. tried to wire a
pin to itself).
v1.1: `hover` `{ kind:'comp', id, type, clientX, clientY } | null` — mouse only, emitted when the part under the
cursor changes (a pin counts as its part; `null` on leave, on any press, and on wheel zoom; reported again after
the release). The UI anchors the part tooltip on `getScreenRect('comp:<id>')`.

Interaction (Pointer Events — mouse, touch and pen must all work; nothing needs a keyboard):
- Drag a component to move it (snap to 20-unit grid). Locked comps move but cannot be deleted.
- Press on a pin and drag to another pin to create a wire (rubber band; snap to the nearest pin
  within 22 CSS px; pins have ≥ 18 CSS px touch radius). Tapping a pin then tapping another pin
  also creates a wire (two-tap wiring for touch). On a drag back to the source, a neighbouring
  pin on the same component can snap only if it is closer than the source. A direct tap on an
  exposed wire more than 11 CSS px from the pin centre can select it inside the touch radius.
- Tap a component or wire to select it; Delete/Backspace or the UI's delete button removes it.
- Tap an IN component to emit `toggleInput`.
- Drag on empty space pans; wheel and two-finger pinch zoom (clamped 0.4×–2.5×).
Where a part may be (v1.1 round 4). A part's footprint is its body plus every pin (the same box as
`SPICE.partGeom(type).rect`).
- The footprint stays on the board with 20 units to spare, for every way a part moves: a drag, an arrow key,
  a drop from the 零件栏, auto-placement. No pin can leave the board.
- A part never rests on an input switch or an output lamp: a drag that ends with the footprint closer than
  20 units to a switch (body, name and pin) or a lamp moves the part to the nearest grid spot that is clear;
  an arrow-key step onto one is not taken.
- `addComponent(type, worldXY)`: the grid spot nearest to `worldXY` where the footprint is on the board, clear
  of the switches and lamps, and one grid unit clear of every other part's footprint; a board with no such
  spot falls back to `SPICE.autoPlace`.
- `load()` brings a player part back in when a saved circuit (older versions) holds one out of these bounds
  or on a switch or lamp; a part that is fine keeps its exact position (off-grid positions too). Locked parts
  keep their level positions.

View (v1.1 round 4).
- `fit()` (「适配」, key `0`) shows the whole board, and with it every part: a part outside the board (forced
  there by an older version) is framed too. It also hands the view back to the editor (see `focusParts`).
- `setInsets`: the board is fitted between the insets when that costs at most a fifth of its size (otherwise
  they are ignored). It stays in the middle of the canvas when it is clear of them there, else it moves just
  far enough. The UI passes the 目标 chip and the status line (one line on a wide canvas, two on a narrow
  one; nothing on a phone held on its side), and `side: true` in the split and the wide layout, where other
  panels stand beside the board (v1.1 f5; false in the tabs layout of phones).
- `focusParts(id)`: only where the whole-board view shows chip pins (40 units) closer than 19 CSS px, i.e. on
  a phone held upright. The view zooms so they are 20–24 px apart and frames, in this order of preference:
  the input switches with every part; every part with the output lamps; every part; the part `id`. The board
  keeps its full height in view (a very small phone, where that would leave the pins under 20 px, pans up and
  down as well). A canvas with panels beside it (`setInsets` with `side`) that is short rather than narrow and
  carries the UI's chips (the split layout in a 1024×600 window) gets no close-up: the board's height is the
  limit there, and a larger board would put its first row of switches under the 目标 chip (v1.1 f5). Phones (the
  tabs layout) are not touched by this rule, however short: 390×520 keeps its close-up. It does nothing once the player zoomed or panned by hand (pinch, wheel,
  `+`/`-`, one-finger pan), until `fit()`. The UI calls it after a part is placed from the 零件栏, never
  while a tutorial is running.
- `load()` turns the same close-up on by itself (repair round): for a new level that arrives with player
  parts (a saved circuit), and for the same level when the new circuit has more player parts than the old
  one (a part typed into the 网表) and the view is still the editor's. If the canvas has no size yet, the
  close-up starts when it gets one. A level that arrives empty starts with the whole board (v1.4: unless its
  board is dense, below).
- `setHighlight(target)` with a target on the board ends the editor's close-up and shows the whole board
  (the tutorial asks for 导线 between a part and a switch or lamp; both must be in sight). The player's own
  zoom is not touched. (v1.4: on a dense board the close-up stays and moves to the target, below.)
- Zoomed in, a wire or a part dragged to within 28 px of the canvas edge pans the view toward the board that
  is out of sight; a switch or lamp out of sight to the side is named by a small tag at that edge (`‹ A1`,
  `S0 ›`). A close-up panned this way is still the editor's view: a resize keeps it while the canvas still
  needs a close-up, and returns to the whole board when it no longer does (the phone was turned on its side).
- The close-up is a wish that outlives the canvas (v1.1 f5): when a resize leaves a canvas that needs none, the
  whole board shows and the wish is kept, so the close-up returns when the canvas needs it again (the phone
  turned on its side and upright again; also after an edge pan). The same holds for a part placed, or a level
  that arrived with parts, while the canvas needed none. `fit()`, `setHighlight` on the board, a new empty
  level and the player's own zoom or pan end the wish, and so does a board without any of the player's parts
  (cleared: it is shown whole). Dense boards (below) are the exception to the last three. One consequence: at sizes where the whole board leaves the pins just under
  19 px (540×720), a level that arrives with parts opens in the close-up, as it does after a part is placed.
- **Dense boards (v1.4, review P2-4).** `ed.isDense()`: on this canvas a close-up is to be had (`_focusScale() > 0`)
  and the whole-board view would show two switches of the level, or two of its lamps, closer than **22 CSS px**
  (`BANK_BELOW_PX`; the smallest distance between two of a kind in one column, `_bankUnits()`, times `fitScale`).
  On a 390×844 phone (0.364 px a unit) that is every board with switches or lamps 60 units apart or less: the banks
  of tier 4 (40 units = 14.6 px). Every level of tiers 1–3 has them 100 units or more apart and is never dense; no
  board is dense on a desktop. On a dense board, and only there:
  - the board opens in the close-up **while it is empty** (at the switches), stays in it when it is cleared, and
    comes back to it after a resize; the rule "a board without the player's parts is shown whole" holds for every
    other board. `fit()` (「适配」) still shows the whole board, and the player's own zoom or pan is kept, as always;
  - `setHighlight(target, also)` **keeps the close-up** and moves the view sideways so that the target is at least
    44 units (`HL_MARGIN`) inside it. `also` is a list of more targets of the step; ui.js passes the two ends of
    the wire the step asks for (`'pin:IN:A0.P'`, `'pin:X1.A'`). When target and the others fit the view together,
    all are in it; otherwise the target stands at the edge away from the other end, so that the way to it is in
    sight (alu-1 at 390×844: an FA's S pin at the left edge, the lamp's pin just inside the right edge; the two pins
    of all 17 wire steps are in view together), and the edge tags name what is out of view. On a board that is not dense `setHighlight` does what it did (the whole board);
  - the wish for this close-up (`_wantFocus === 'dense'`) is apart from the wish that the player's parts bring
    (`true`): it waits on a canvas that does not show the board dense and never brings a close-up there, so boards
    that are not dense behave exactly as in v1.3, tutorials included;
  - `showTarget()` is what the tutorial bubble's 「适配视图」 button and `tutReveal` call for a board target that
    was moved out of sight: on a dense board the close-up at the target, otherwise `fit()`.
- **The opening view and the chips (v1.5).** The close-up puts the rows of all switches and lamps (`_ioRows(words)`, with the
  words over their groups when they fit) between the goal at the top and the status line at the bottom (`setInsets`): the
  view moves up or down for it, and is a little less close (never under 20 px between two chip pins) where the rows do not
  fit otherwise. `ed.ioFits(top, bottom)` → do these rows fit between chips of that height in the view this level opens
  with? ui.js asks it before it sets the insets (§8 'The goal on the board').

Numbers on the board (v1.4, `level.groups`, docs/DESIGN-v14-alu.md §3). Each group `{ name, bits: [MSB … LSB], labels? }` whose bits are all
input switches (or all output lamps) gets a bracket on the outer side of their names (switches: left, cyan; lamps:
right, amber) and a label above it, or below it when the board's edge, another switch or lamp, a rail or another
label is in the way: the group's name and its value in decimal as the switches or lamps stand now (「A 9」), the
level's word for that value when `labels` has one (「F 加」), 「?」 while a lamp of the group shows no 0 or 1; a group
with `signed: true` shows two's complement (「N −1」; `value` in `getGroupMarks()` stays the unsigned number, `text` is what
is drawn; the label's box has room for the widest value, 「−8」 for four bits). A name
that reaches the bracket (a four-letter lamp name at the board's edge) gets a gap in the line. Drawing only: nothing
of it can be pressed, the netlist and the simulation do not know it. A label is one more thing a part keeps 20 units
clear of (as a switch or lamp). `ed.getGroupMarks() -> [{ name, side: 'in'|'out', value: number|null, text, world:
[x0, y0, x1, y1], rect, label }]` (rect and label in client px) is for tests and notes.
- Banks: switches of one number stand 40 units apart (the chip pin pitch), less than the 44 units of a switch's
  press box. A switch or lamp whose neighbour above or below is closer than the two boxes are tall gets half of the
  gap on that side, with no padding, so every point belongs to the nearer switch. Switches and lamps further apart
  are not changed.
- Chips: the type name stands in the middle of the body unless a pin name is in its way there (ADD4: B3 and S2 on
  the middle row; CMP4: EQ); then it moves sideways off that name, or half a row down between the pin rows. It keeps
  3 units from every pin name at any zoom (v1.5; its letters get smaller for that before they touch one).

**Clock buttons and unknown values (v1.5, E5; sequence levels only).** On a level with `sequence: true` every
input named in `level.clocks` is a **push button** (a square cap with a ↑ mark and its value, sunk and lit while 1),
not a toggle. Every other level, and every other input, is exactly as before.
- Event `pressInput` `{ name, down: true | false, by: 'pointer' | 'key' }`: `down: true` on the pointer's press of the
  button, `down: false` on its release (or cancel), wherever the pointer went meanwhile; a held button never pans,
  drags or starts a wire (a press near the button's pin still starts a wire, as on a switch). The editor does not
  emit `toggleInput` for a clock. Every `down: true` is followed by exactly one `down: false`: also when the canvas
  loses the focus, the page is hidden, or `load()` is called.
- **A second finger** while one finger holds a clock button is a tap of its own, not a pinch: on a plain switch it
  emits `toggleInput` (D flipped while CLK is held, as the levels' own steps do); anywhere else it does nothing.
- **Keys.** With the keyboard focus on the canvas, Space or Enter (no Ctrl / Meta / Alt; Ctrl+Enter stays 运行测试)
  press the level's **first clock** (the first name of `level.inputs` that is a clock) on keydown and release it on
  keyup; key repeat is one press. While the canvas has the keyboard focus that button carries a dashed ring. With
  Space held, the mouse can flip a switch (one mouse cannot do both). A level with two clocks: the keys reach only
  the first (no level has two).
- `ed.heldClock()` → the name of the clock being held (pointer or key) or `null`.
- `ed.pressKey(e)` → a key press meant for the board while something else has the focus: the canvas takes the focus (so the
  release comes here too) and the key is handled as if it had it. `false` when the canvas is not on the screen. ui.js calls it
  for the space bar (§8).
- **Fingers (v1.5 play test; touch only).** A clock button is pressed within 20 px of its middle, sideways and up and down
  (`CLOCK_HIT_PX`), whatever its size in the whole-board view. The tag `‹ CLK` of a clock that is out of sight is that
  button, `‹ LD` that switch; outside the drawn tag the middle of a pin wins (within 11 px, `PIN_FIRM_PX`). A pin that
  has its wire already is hit within 15 px instead of 24 (`PIN_HIT_WIRED_PX`):
  from there on the press belongs to the wire under the finger, or moves the view. Free pins and the second tap of a
  two-tap wire keep the whole 24 px.
- **「?」.** `setSimResult(sim)` with `sim.sequence === true` and `sim.ok !== false` (a view of `SPICE.seq`, §4b):
  a value X means *not known* and is drawn quietly in `--warn`: a lamp with 「?」 in it, a steady wire with a small
  「?」 disc at its middle, pin dots in the same colour; no flicker, no sparks. A conflict (`ok: false`) and every sim
  of the old engine keep the red X.

**Analog boards (v1.6; `level.mode === 'analog'`; the look: docs/DESIGN-v16-analog.md §5.4, §5.6).** Every other level is drawn and
handled exactly as before.
- **`setSimResult(sim)`** takes `sim.analog === true`: a `view()` of §4c, plus `outputs: { OUT: volts | null }`, `expected: { OUT:
  [lo, hi] | null }` (the band of the line the board stands at) and `place: { x, line, inputs }`. There is no 0, 1, Z or X
  anywhere in it. `sim.ok === false`: the board is dead (no colours, no dots) and sparks at the pins of `sim.short`; `sim.burnt`:
  it sparks at that part, a load at its output.
- **A wire's colour is its voltage**, one ramp that gets brighter: slate at 0 V, cyan at 5 V, white at 9 V, magenta below 0;
  a floating net is the dashed grey of Z. `SPICE.Editor.voltColor(volts)` gives the colour (the UI uses it). The dots are the
  current: their direction, and the logarithm of it as their speed; none below 0.1 µA. A part glows with its share of the
  board's power. Every net without a name of its own carries its voltage once; every part carries its id and its value as a
  card writes it (`4.7k`, `25u`).
- **An input is a supply, not a switch**: a battery, a step or a sine (`SPICE.analog.supplies`) with its voltage now. A tap on it
  emits `toggleInput { name }` as on every level, but nothing toggles: the UI answers by flashing the scan bar. A drag that
  starts on it draws a wire. **An output is a gauge**: its scale is the sheet's axis, the band of the present line is
  marked on it, and the load (`loadName`) hangs below it. The other pointer and keyboard rules of this section hold.
- **`setValue(id, value)`** keeps the part's place, the view, the selection and a drag; it may be called many times a second
  (a finger on the slider). `addComponent` gives a new part `SPICE.analog.initial(level, type)`.
- **A press on the words is a press on the thing**: the id and the value beside a part are the part (a finger goes for the value),
  and so is an empty place between them; the voltage of a net is its wire, the load is its gauge. A press belongs to a part
  when it is nearer to the middle of the part than to a pin; while a wire waits for its second tap, a pin in reach wins.
  `getScreenRect('comp:…')` and the ring of a tutorial hold a part with its words. The words keep their places while only
  voltages or a value change.
- Read only, for tests and the UI: `getNetLabels()` (one voltage a net: `{ wire, pins, volts, text, rect }`), `getPartLabels()`
  (`{ id, value, rect, px }`), `getGauge('OUT')` (`{ volts, text, inside, band, scale, load }`), `getFlow()` (wire id → speed of its
  dots, + from its end `a` to its end `b`).
- Symbols and pins (offsets from the centre; R, NMOS, PMOS as on the transistor levels): C 1 (0, −40), 2 (0, 40); D A (−40, 0),
  K (40, 0); DZ K (0, −40), A (0, 40); NPN C (20, −40), B (−40, 0), E (20, 40); INV A (−60, 0), Y (60, 0). `SYMBOLS` in logic.js and
  the editor's symbols say the same (§2 `partGeom`).

Rendering: crisp on HiDPI (devicePixelRatio); dark circuit-board look using the CSS tokens below
(read with `getComputedStyle(document.documentElement)`). IEEE-style gate symbols (NAND/AND/OR/NOR/
XOR/XNOR/NOT with bubbles), MUX trapezoid, MAJ/HA/FA as labelled chips with pin names, MOSFET
schematic symbols (PMOS with gate bubble), resistor zig-zag, VDD rail bar on top, GND symbol at the
bottom, IN = toggle switch showing 0/1, OUT = lamp (glows when 1, red when X, hollow dashed when Z).

Wires follow orthogonal paths with rounded bends around parts. A wire between different pins
of one symbol loops around its outside. A crossing of separate nets has one semicircular
bridge, even when both values are the same. A branch on a shared net has a filled dot.
Connectivity comes from the wire endpoints. Routing adds no nodes to the circuit or save.
The editor caches the paths until a part or wire changes. The snapped preview, hit targets,
selection, delete badge and moving charges use the same geometry as the visible line.
On a board with more than 20 wires (`BIG_BOARD`) each step of a part's drag lays the wires out in one pass (`rough`); the
passes that open more tracks where the wires crowd follow with the release. A wire being drawn there is laid out with the
others once the pointer has rested on its pin for 120 ms (`SNAP_REST_MS`).
Value 1 has a cyan glow with moving electron dots, 0 is dim, Z is dashed grey and X flickers
red. Short circuits show sparks. Show component ids (X1, M2) small next to symbols.

`SPICE.FX` (also editor.js): WebGL layer **behind** the UI (`<canvas id="fx-bg">`, full window):
dark charged-air background with drifting static charges and rare faint lightning; plus a second
transparent WebGL canvas **above** the UI (`<canvas id="fx-top">`, `pointer-events:none`) for
additive effects. API: `SPICE.FX.init(bgCanvas, topCanvas)`, `SPICE.FX.flash(strength0to1)`
(lightning flash), `SPICE.FX.burst(clientX, clientY, colorHex)` (spark burst), `SPICE.FX.setMood('calm'|'tense')`.
Must degrade silently to a CSS gradient if WebGL is unavailable, and respect `prefers-reduced-motion`.

## 8. UI (ui.js, style.css, index.html)

`src/index.html` is a template: `<!doctype html>`, `<meta charset="utf-8">`, viewport meta, title
`SPICE`, the placeholders `<!--@STYLE-->` (in head) and `<!--@SCRIPTS-->` (end of body),
and `<canvas id="fx-bg"></canvas><div id="app"></div><canvas id="fx-top"></canvas>`. ui.js boots on
`DOMContentLoaded` via `SPICE.UI.start(document.getElementById('app'))`.

Stable test ids (`data-testid`), required:
- title screen `title-screen` with `start`, `open-levels` and `title-settings`. An unfinished side level adds `continue-main` (§13).
  Title settings offer `reset-progress` only with progress to clear, then `reset-dialog` with `reset-cancel` and `reset-confirm`.
- level select `level-select`; one button per level `level-<id>` (disabled when locked), side levels too (v1.2: a
  main level with side levels is a `.lvl-cell` holding its `.lvl-btn` chip and a `.side-row` of `.side-btn` nodes);
  `side-total` in the header (支线 ★ a / b, only when the game has side levels)
- v1.2 side levels (§13): the home's result card has a block `result-practice` with the link `practice`; the end
  card has the line `end-side`; the 说明 has the sentence `manual-side`
- v1.5 the 说明 has the section `manual-steps` (步骤表和时钟: the table, 「?」 and 「–」, the clock button, 重新上电, a
  second finger) when the game has sequence levels: right after 目标 on a sequence level, after 颜色 elsewhere
- level screen `level-screen`; `back`; `canvas` (editor container); `palette-<TYPE>` per allowed type;
  `delete`; `clear`; `hint`; `run`; `repower` (v1.5: 「重新上电」, on sequence levels only); `truth` (truth table)
  with rows `truth-row-<i>` (v1.4: also `truth-rest`, `truth-mode-num`, `truth-mode-bits`, see 'The 真值表 by numbers
  and long tables' below; v1.5: on a sequence level the same ids are the 步骤表, plus `steps-legend`, see 'The
  步骤表'); `fail-message`;
  `netlist` (panel) with `netlist-input` (editable textarea for the body) and `netlist-status`
- dialogue overlay `dialogue`, buttons `dialogue-next`, `dialogue-skip`
- tutorial bubble `tutorial`, buttons `tutorial-next`, `tutorial-skip`
- result overlay `result-pass` (stars, metrics vs par, fact, unlocked component), buttons `next`, `retry`
- `manual` overlay and its open button `open-manual`; mute toggle `mute`
- v1.6, on an analog level (in the place of `truth`, which it does not have): `paper` (the 打印纸 in 任务), `paper-strip` (the small
  sheet under or beside the board on a phone), `analog-goals` (the two star lines), `value-strip` with `value-down`,
  `value-slider`, `value-up`, and `scan-bar` with `scan-play`, `scan`; the 说明 has the section `manual-analog` when the game has such levels

Behaviour:
- Live simulation after every change and input toggle (`SPICE.simulate` → `ed.setSimResult`; a sequence level:
  'The live board of a sequence level' below; an analog level: 'The analog board' below).
- **The live board of a sequence level (v1.5, E5; ui.js, the block 'the live board of a sequence level').** On a
  level with `sequence: true` `simulateLive` does not call `SPICE.simulate`: the board has a memory, `S.seq =
  { level, token, sig, M, st }` (the compiled circuit and its `SPICE.seq` state, §4b).
  - The level opens (`enterLevel`): `powerOn(M, inputs)`, everything 「?」. A switch tapped, a clock button pressed,
    a clock button released: one `step` each. An edit of parts or wires (canvas, 网表, 撤销, `debug.setCircuit`):
    `keep = SPICE.seq.keep(M, st)` of the old circuit, compile, `powerOn(M', inputs, keep)`: bits and net values
    stay, a new part starts 「?」. A move of a part changes nothing (the circuit's signature `seqSig` = parts by id
    and type, wires by their two pins). A change of language keeps the state.
  - **「重新上电」** (`repower`, between 提示 and 运行测试; disabled during a run): `powerOn(M, inputs)` with the
    switches as they stand. Icon only where the toolbar is compact (phones), 44 × 44 px at least; a toolbar with it
    has the class `has-repower` (the rail of a phone on its side closes its gaps; under 370 px of panel width the
    hint count and the run button's triangle go).
  - **After 运行测试** the board is in the state of the last step the run showed: the failing step when one fails,
    else the last step; the switches stand as in that step and the next click steps on from it (`runInner`'s
    `showRow` calls `seqShowState(row.state, true)`).
  - The status line shows 「?」 for an unknown lamp (`Q=?`), as the board does.
  - The clock button's tip (mouse): 「按住是 1，松开是 0」 (`ui.clock.tip`, the part card with the input's name as
    its heading); not again after a press until the mouse has left the button.
  - **The space bar is the clock** wherever the last click went (`clockKey` → `ed.pressKey`): after a click on 重新上电,
    a row of the 步骤表 or 按位, and with nothing focused. Not in the 网表 or another field (it types a space there), not
    behind a card, and not after Tab: who came to a button by key presses that button.
  - **For the 步骤表 (E6) and tests** — functions of ui.js, also under `SPICE.UI.debug.seq`:
    - `seqShowState(state, quiet?)` → `true | false`. The board takes over `state`, a `SPICE.seq` state **of the
      circuit that is on the board** (`LevelResult.rows[k].state` of a run on it, or `SPICE.seq.replay`): the
      switches (`S.inputs`) become `state.inputs`, lamps, wires, status line and table are drawn again, and the next
      click steps on from it. `quiet` = take it over without drawing (the caller shows `row.sim` itself). `false`,
      and nothing changes, when the level is no sequence level, `state` is missing, or it belongs to another
      circuit (`SPICE.seq.step` refuses it). Allowed during a run. (`debug.seq.showState(state)`)
    - `seqShowStep(k)` → `true | false`. A click on row k of the 步骤表: replays `level.tests` from power-on through
      step `k` on the circuit as it is now (well under 1 ms, also after an edit since the run), takes the state over
      with `seqShowState`, marks the row (`stepsMark`) and draws; the next click on the board steps on from there.
      `false`, and nothing changes, during a run, for a step the level does not have, and on any other level.
      (`debug.seq.showStep(k)`)
    - `seqBoard()` → `{ M, state }` of the live board, or `null` on any other level. Read only: `M` for
      `SPICE.seq.outputs / partStates / replay`. (`debug.seq.board()`)
    - `onRepower()` (`debug.seq.powerOn()`); `isSeq(level)`; `isClockInput(name)`.
  - `pressInput(name, down, by)` handles the editor's event; a press counts as the tutorial's `toggled`. During a
    run presses are ignored.
- Netlist panel: header/footer dimmed read-only, body in a monospace textarea with line numbers. Where the body
  wraps long lines (narrow screens), each number has the height of its line (`gutterHeights`, a hidden copy of the
  text). The numbers are measured again whenever the field's width changes, **also from no width to some** (v1.4
  review P3-11): on a phone the 网表 is a tab of its own, and a text that arrived while another tab was showing is
  numbered when the tab is opened, without the field ever having the focus.
  Canvas edits regenerate it unless text edits are pending or invalid. Typing → debounce
  400 ms → `SPICE.parseNetlist`; success → `ed.load(level, circuit)` and status "✓ 已同步到画布";
  errors → red list "第 3 行：…", canvas untouched. Leaving the text tab, changing language, hiding the page or leaving a level
  flushes the parser before the pending board save. Invalid input lives in `drafts[id]` until corrected or explicitly discarded.
  Re-entering restores the last valid board and opens the text editor on the unfinished input.
- Run: step through the rows (300 ms each at most, see §11 'Run pacing'; instantly with `?fast=1`), highlight the
  current truth row, show the row's sim on the canvas, stop at the first failure with `fail-message`; on success
  save, `SPICE.FX.flash`/`burst`, show `result-pass`. No run starts while `SPICE.Transition.active()`.
- **The 真值表 by numbers and long tables (v1.4;** ui.js `truthCols`, `truthShown`, `buildTruthTable`, `renderTruth`,
  `renderLiveChip`; `styles/truth.css`**).** Two optional level fields change what the table shows; a level with
  neither has exactly the v1.3 table.
  - `level.groups = [{ name, bits: [MSB … LSB signal names], labels?: { <value>: '<短中文>' }, signed?: true }]`: the signals of a
    group are read as one binary number and get **one column**, placed where the group's first signal stands in
    `level.inputs` / `level.outputs`; signals in no group stay columns of their own (0 / 1). A group is all inputs
    or all outputs; a group that mixes them, names a signal the level does not have, or shares a signal with an
    earlier group is not used. A level with a usable group gets the switch `truth-mode-num` 「按数」 /
    `truth-mode-bits` 「按位」 in the table's heading (`aria-pressed`; the choice lasts while the page is open and
    is the same on every level). 按数 (the default): the number in decimal (A 9, B 7, CIN 1 | S 17), or the
    value's label when `labels` has one (F: 加). 按位: the bits as one string, MSB first (`1001`), and the heading
    names the first and the last signal (`A3…A0`, `COUT…S0`); it is still one column a group, so alu-7's 22 signals
    fit a 390 px phone either way. 实际 shows the same form; a group with an open bit reads `Z` when all its bits
    are open, `?` otherwise. The status line on the board (`.live-chip`) and the inputs in the fail message use
    the same columns and the same form: `A=9 B=7 → S=16`, `F=加 A=9 B=7 → C=1 Y=0 Z=1`,
    「第 18 行没通过（F=与，A=1，B=1）」.
  - **`signed: true`** (v1.4 review P3-8; a group of two bits or more): 按数 reads the group as a two's-complement
    number, so `1111` is 「−1」 and `1000` is 「−8」 (the minus sign is U+2212). It holds wherever the group's number is
    shown: the 真值表 (期望 and 实际), the status line (`A=1 → N=−1`), the fail message and the bracket on the
    board. 按位 shows the bits, as for every group. `labels` are looked up by the unsigned value and win over the
    number. One rule for all of them: `SPICE.groupText(group, n)` and `SPICE.groupNumber(group, n)` in logic.js
    (`n` = the bits as an unsigned number). Used on `alu-7s2` (相反数: N).
  - **The fail message of a row with wrong outputs** (ui.js `failDetail`, review P2-5) says what the table shows.
    按数: **one sentence a wrong group**, with the group's name and its values in the table's form:
    「输出 D 应为 2，实际为 1」, 「输出 N 应为 −1，实际为 1」, the level's words where the group has labels; a group
    with every lamp open: 「输出 D 悬空：没有接到任何信号」 once. Signals in no group, and a group in which only some
    bits are open or X, keep the sentences of logic.js, one a signal (`run.outWrong`, `run.outFloating`, …).
    按位, and every level without groups: the message of logic.js as it is (「输出 D1 应为 1，实际为 0；输出 D0 …」).
    The switch 按数 / 按位 turns a message that is on screen into the other form. Messages about the whole circuit
    (a short, a loop, an oscillation) are not touched. `LevelResult.rows[i].message` itself does not change.
  - **The switch on touch** (review P2-7): under `(pointer: coarse)` each half of 按数 / 按位 is pressed in a box
    44 px tall and at least 46 px wide (the button itself); the switch still looks 34 px tall (drawn by the
    buttons' `::before`), and the 5 px of box above and below it do not make the heading taller. With a mouse it is
    28 px tall, as before.
  - `level.showRows = [index into level.tests, …]` (at most 16, only on levels with more than 32 tests): the table
    shows these rows, in this order, and one **summary row** `truth-rest` 「其余 n 行」 (n = the tests that are not in
    the table). Rows keep the id `truth-row-<index into level.tests>`; a tap on a row sets every switch, as before;
    the summary row does nothing. The heading still counts all tests (「1024 行测试」). A level with more than 32 tests
    and no `showRows` shows all its rows up to 64 tests and its first 16 rows beyond that. **The page never holds
    the rows of a long table:** building the table, `renderTruth` and a run touch only the rows in the page (17 on
    alu-7, 18 after a failure on a row that was not shown).
  - A run on a long table: see §11 'Run pacing' (the shown rows are played, the summary row is marked
    「其余 n 行全部通过」, a failing row that the table did not show is added as `truth-row-<i>` before the summary row).
- **The 步骤表 (v1.5;** ui.js section '步骤表': `stepEdge`, `stepShow`, `stepsHead`, `stepsBuildTable`,
  `stepsRender`, `stepsCurrent`, `stepsMark`, `stepFailDetail`, `stepInsText`; `styles/steps.css`**).**
  On a level with `sequence: true` the panel `truth` is the 步骤表 (section class `truth steps`, table `tt tt-steps`);
  every other level has the 真值表 exactly as before (the old functions leave for the new ones on `isSeq(level)` in
  one line each: `buildTruthTable`, `renderTruth`, `failDetail`, `setInputsFromRow`, and in `buildInfoPanel`,
  `truthModeSwitch`, `runInner`). Test ids are the 真值表's: `truth`, `truth-row-<k>` (k = the step, from 0),
  `truth-tip`, `truth-mode-num` / `truth-mode-bits`; new: `steps-legend`. A tutorial step's target `truth` is this
  section on a sequence level too (the ring is on its table).
  - Heading 「步骤表」, note 「共 n 步」, the switch 按数 / 按位 when the level has groups. Under it the legend
    「? 未知」「– 不检查」 and, on a level with `clocks`, 「↑ 上升沿」. Under the table the tip
    「点一行：从上电开始重放到这一步」 (also every row's `title`).
  - One row a step, in the order of `level.tests`, time downward; no folding (`showRows` is not read; a sequence
    level has at most 32 steps). Columns: `步` (the step's number, 0 = power-on) · the inputs · the outputs · the
    mark (▸ ✓ ✗). The columns are those of `truthCols` (a group is one column, with its labels and `signed`). An
    **output is one column with two halves: 期望 left, 实际 right** (`td.st-out > div.st-ea > span.e + span.a`), so
    seq-7 is 7 columns (F B LD EN CLK | ACC Z). The header's first row reads 步 | 输入 | 期望 实际.
  - Cells: a 1-bit value is a strip down its column (class `w w1`: filled, `w w0`: a thin line) with its digit on
    it; a clock input (`level.clocks`) shows `↑` on the step where it goes 0 → 1 and `↓` on 1 → 0 instead of the
    digit; `?` = X (also a group with a lamp that is not known; 按位 writes `?` for each such bit), `Z` = open,
    `–` = not checked (`expected[o] === null`; a group is `–` when all its lamps are null), `·` = no value yet.
  - 实际 halves: after a run the run's values (green on a passing row; **a wrong value is red**, class `bad`: some
    checked lamp of the column differs); the failing row is red with ✗, the rows after it stay `·` (the run stops
    there, as on the 真值表). Values that are not checked are shown too (`?` after power-on).
  - **A click on a row** (Enter / Space on a focused row) = `seqShowStep(k)` of the live board (see 'The live board of
    a sequence level'): the board is powered on with `tests[0].inputs`, stepped through `tests[1 … k]` and left in
    that state; the switches (`S.inputs`) are those of row k, the status line follows. The rows 0 … k show what the
    replay gave (not judged: no marks, no red), row k is the current row (class `live`).
    `S.stepAt = { lvl, k, state, actual }` (`stepsMark(k, state, actual)`) names the step on the board; `actual` =
    the outputs of the steps 0 … k after a click, `null` in a run (its marks have them). The row is current only
    while the live board is still in that very state (`stepsCurrent`: `S.stepAt.state === S.seq.st`): a switch, a
    clock button, an edit or 重新上电 gives the board another state, and no row is current.
  - **A run**: today's pacing over the steps (`min(RUN_ROW_MS, RUN_ROWS_MS / n)`; §11 'Run pacing'), the running
    row is kept in view as on the 真值表 (`runShowRow`). The badge reads 「测试 i / n」, on a failure
    「第 k 步没通过」 (k from 0, the number in the 步 column).
  - **The fail message of a step.** Title 「这一步没通过（D=5，LD=1，CLK=↑）」: the switches of the step as the table
    shows them (`stepInsText`). Detail: on a level without groups, in 按位, and for a circuit that cannot run
    (two outputs on one net) **the engine's message as it is** (§5: 「第 3 步：Q 应为 1，实际是 0」). 按数 on a level
    with groups: the same sentence (`run.step` + `run.stepPin`), one a wrong column, a group under its name with the
    values of the table: 「第 15 步：Q 应为 9，实际是 6」, 「第 4 步：DO 应为 5，实际是 ?（未知）」 (a group with a lamp
    that is not 0 or 1), 「第 4 步：DO 应为 5，实际悬空」 (all its lamps open; with some of them open those lamps are named:
    「DO1 应为 1，实际悬空」), 「第 2 步：ACC 应为 6，实际是 ?（未知）；Z 应为 0，实际是 ?（未知）」. The
    switch 按数 / 按位 turns a message on screen into the other form. `rows[k].message` itself does not change.
    Behind it, for a step that ends unknown and for which the engine has a note (`row.state.notes`), **why**
    (`stepWhy`, 'run.why*'): 「。E 变成 0 的那一瞬间，圈里的信号乱了，停不下来，值没存住。」 The card starts as its one-line
    strip when the open card would lie on a lamp this step got wrong (`failHidesLamp`) and there is no such sentence.
  - **‹ 第 25 步 ›** (`step-chip`: `step-prev`, `step-at`, `step-next`): while the board stands on a step (a run stopped
    there, or a row was clicked), at the lower right of the board; ‹ and › replay the step before and after it, the
    number brings its row into view (on a phone it opens the 任务 tab). It goes with the row's mark (`stepsCurrent`).
  - **Keys**: the table is one Tab stop, the row that was last chosen (the first at the start); ↑ ↓ and Home / End move over
    the rows, Enter and Space replay the step.
  - Layout. With a mouse: rows 22 px, the header two rows of 22 px; beside the board at 1440×900 the panel holds the
    header and 32 rows at once when the table is at its top (748 of 773 px). On touch: rows 30 px. The table has
    fixed, equal columns in 按数 (步 20 px, the mark 16 px): at 390 px seq-7's 7 columns are 44 px each. In 按位 the
    columns follow their text (a group's bits need more than a switch does). **The header stays while the rows
    scroll**: the table's box does not scroll (`overflow: clip`), the header is sticky in the panel
    (`top: -14px` = the padding of `.p-info .scroll`; change the two together). During a run the box scrolls in
    itself, as the 真值表's does.
- **The analog board (v1.6;** ui-analog.js, paper.js, `styles/analog.css`, `styles/paper.css`; docs/DESIGN-v16-analog.md §5**).** On a
  level with `mode: 'analog'` the 真值表 gives way to a 打印纸, and a value strip and a scan bar stand under the board. ui.js keeps
  the screen and asks `isAnalog(level)` in one-line hooks; everything else is `SPICE.UIAnalog` (`UA` in ui.js).
  - **打印纸** (`SPICE.Paper.draw`: a pure drawing function; its arguments and its answer stand in the header of paper.js). The
    sweep or the time runs down, one line for each test; the voltage runs across. The green band is `expected`. The
    **pencil line** is the circuit as it stands, drawn again at every edit, red along the lines that would fail; there is
    none while OUT floats or two supplies touch: the message stands on the sheet. A run prints `*` for a line in its band, a red
    `X` outside, `<` `>` beyond the axis; an edit wipes the marks. **A mark stands at the exact value and the band's edges
    at the exact limits: a mark is inside the green exactly when its line passes.** Press and drag on a sheet moves the
    line the board stands at; so do ↑ ↓, Page Up, Page Down, Home, End.
  - **Value strip** (always there, so the board never jumps): the part that is selected, its value, what flows in it now,
    −, ＋ (held down they go on) and a slider with one stop for each step of `level.values`. A part that has just been
    placed is selected. A change goes through `ed.setValue`; netlist, numbers and pencil line follow while the finger is
    still down. Typing is never needed.
  - **Scan bar**: a slider with one stop for each line (a waveform: any moment), ▶ (the whole sheet in 3 s, a waveform in 4 s),
    and beside them 「BAT = 4.5 V」, the voltage of OUT and the power. It opens at `A.opening(level)`, goes to the line
    that the message names after a failed run, and flashes when a supply on the board is tapped.
  - **Live loop**: one `A.run` and `A.curves` for every edit of parts, values or wires (moving a part is none), then
    `A.view(level, circuit, A.at(level, result, x))` for the board, also at every move of the scan bar. While the last
    solve took 4 ms or less the answer is there at once; a slower circuit is computed 120 ms after the last edit.
  - **任务**: the goal, two star lines (`analog-goals`: the limit and 「现在 …」, which follows every edit), the sheet. Its
    height is what the panel has room for: 10.5 to 13 px a line. The client and the brief stand above it once they are written.
  - The status line only speaks when something is wrong with the board (`A.trouble`), never of a line that misses, and says nothing
    of an unfinished circuit while a guide has it built wire by wire. The words are in view once: on the small sheet when it stands
    under or beside the board, on a short upright phone under the goal above the board, else in the corner of the board.
  - **Run**: §11 'Run pacing'. The red card: 「n 行没进带子」, 「量出来的数不对」 or 「电路还不能运行」, and the one message of
    the run. The result card has the rows 零件数 (★) and 平均功率 (★).
  - Windows: beside the board stands the big sheet; an upright phone has board, strip, bar and the small sheet under each
    other on one screen (a short one lays the small sheet over the board while a finger is on the strip and while a run
    prints; after a failure it stays until the next press); a phone on its side has the small sheet beside the board. Where 任务
    is a tab of its own, the goal stands above the board, never on it: whole, or cut, or as 「目标」 alone (a tap opens it).
    Nothing scrolls in the 电路 tab.
  - Part cards say `SPICE.partDesc(type, 'analog')` and `A.numbers()`, in the 零件栏 `A.range()`; cost and delay are not named. The
    numbers of an open card go with the board. With a finger the card of a placed part comes with a long press, which selects
    the part and never begins a wire; a tap only selects it (the value strip says the rest).
  - Tests: `debug.analog()` → `{ rows, printed, scan: { x, line }, volts, message, result: { passed, stars, power, named } }`, `null` on
    any other level; `debug.state().inputs` = what every source gives at the place of the scan bar, in volts and amperes.
- Persistence: `localStorage['spice.save.v1']` = `{version:1, done:{[id]:{stars, metrics, last?:{stars, metrics}}}, circuits:{[id]: playerCircuit}, drafts:{[id]:string}, resumeSide:string|null, seen:{[key]:true}, hints:{[id]: revealedCount}, hintStats:{total,tiers}, settings:{sound:true, textSpeed:'normal', master:85, music:55, effects:85, resolution:'auto'}}` (settings since v1.1: see §11). The player's language is `localStorage['spice.lang.v1']` (§14), not part of the save: 清除进度 keeps it. Two sibling keys are not part of the save and survive 清除进度: `spice.text.v1` (an imported story text, §10) and `spice.art.v1` (imported art, §12).
  A preference change writes just its JSON value under `spice.settings.v1.<key>` (`sound`, `textSpeed`, `master`,
  `music`, `effects`, `resolution`). On load these keys override the v1 settings snapshot. A progress save includes
  the latest preferences for compatibility. Clearing progress keeps them. Audio and display changes apply in the active tab.
  Idle menus follow progress changes from other tabs. If another tab has written different progress, the editor keeps
  local work in memory and asks before reloading. On a storage failure `save-alert` remains visible and `save-retry`
  retries pending changes. The pass card still awards the result while showing that saving is pending.
  Each `hintStats.total` and `hintStats.tiers[tierId]` holds `{hints, answers}`. Rebuild from the current levels and saved reveal counts on load, reveal and reset.
  Include side levels and count a sixth reveal once in both columns. Reopening a panel or copying a reference costs nothing.
  Only the level selector displays the totals. The hint page shows the current level's step number.
  `hints` (since the v1.1 fixes) = how many hints the player has revealed on each level; a save without it loads as `{}`,
  and a count is read as 0…the level's number of hints (only a finite number counts; any other value reads as 0). `loadSave` normalises what it reads: `done` keeps only entries
  that are objects, with `stars` cut to 0–3 (so the totals never pass 3 a level), anything else is dropped.
  The highest star count stays at `done[id].stars`. When the last successful run scored fewer stars, `last` holds that run.
  Beginning with the second win, `result-comparison` shows the previous win and the current run for each shared numerical
  score row. The change is current minus previous. Both power readings and their difference share one unit. Failures leave
  the comparison baseline unchanged.
  清除进度 restores `defaultSave()` and keeps settings. For six seconds `reset-undo` can restore the previous save
  even after starting a level. It retains the settings in use at the time of undo.
  Main level i (of `SPICE.MAIN_LEVELS`) opens when i = 0 or main level i-1 is done. Side levels (§13) open when their
  parent is done. `?unlockall=1` unlocks all levels. Side records use their own level ids just like main levels.
  A side level never sets a `lvl:<id>:before` / `:after` key (it plays no scene).
  Story keys: `prologue`, `tier:<id>:intro`, `tier:<id>:outro`, `lvl:<id>:before`, `lvl:<id>:after`, `tut:<id>`, `epilogue`.
  **The ending and old saves (v1.4, v1.5).** `seen.epilogue` belongs to the scene after the *last* main level. When a
  version adds a tier, the old ending's lines move into the closing scene of the tier before (v1.4: `tiers.adder.outro`;
  v1.5: `tiers.alu.outro`; v1.6: the v1.5 ending was the one line 「未完待续 · …」, so nothing moves), whose key an old save already holds, and `loadSave` drops `seen.epilogue` from a save whose
  last main level is not passed, so the new ending plays once. A save that has seen the last tier's opening scene is
  left alone (it is a save of this version); when that scene is empty (a story slot) its key cannot be set, and the
  rule is the last level alone. The check is by value: it changes nothing on the next load.
- Debug hook for tests: `window.SPICE.UI.debug = { gotoLevel(id), setCircuit(playerCircuit), getCircuit(), run() /* Promise<LevelResult> */, state() }`.
- Responsive: desktop ≥ 1200 px three columns (story/truth | canvas | netlist); tablets/phones stack
  panels or use tabs; the canvas always gets the most room. Buttons ≥ 40 px tall for touch (v1.4: a control added
  from now on is pressed in a box of at least 44×44 px on touch, as the 按数 / 按位 switch is).
- Sound: tiny WebAudio blips (place, wire, run tick, pass, fail), off by `mute`.
- 零件栏 (since v1.1 round 4, r4-board; details in §7 and docs/NOTES-v11-r4-board.md): a click or tap on a part places it
  (autoPlace); a drag from its button places it where it is released on the board. A release on the button it started
  from counts as a click only if the part was never carried over the board (carried there and back it places nothing:
  the player cancels; v1.1 f5 BR-2), a release anywhere else off the board places nothing, and on touch a press that is held
  (the tooltip shows) and then dragged also picks the part up. The 说明 says 「点零件栏里的零件，或把它拖到画布上：放置零件」.
- The status line (`live-chip`) and the run badge (`run-chip`) sit in one `.chip-row` at the bottom of the board; ui.js
  writes the row's height to `--chip-h` on `.canvas-wrap`, so the panels and cards above it keep clear of it.
- The 网表 wraps long lines instead of scrolling sideways.
- **The goal on the board (v1.5).** `goal-chip` shows the whole goal. In the layout with tabs, where the level's switches and
  lamps would not fit between it and the status line (`ed.ioFits`), it keeps one row with an ellipsis (class `one`); the
  任务 tab has all of it. At 360×640 these are 9 levels of tiers 4 and 5, at 390×844 none.
- **Ctrl+Z, Ctrl+Y / Ctrl+Shift+Z (v1.5).** `S.hist = { past, next }`: the player's circuits in this level since it was
  opened, 120 at most (`histNote`, `histGo`). Every change is one entry, whoever made it (board, 网表, 清空, a toast's 撤销);
  the moves of the arrow keys and the letters typed into the 网表 that follow each other within a second count as one (the
  `merge` key of `onCircuitChanged`). The switches and the memory of a sequence level are not part of it: the memory goes on
  as after any other edit. In the 网表 and other fields the keys belong to the text there. A wire that causes an error is
  selected and has its own 「撤销」 in a toast.

CSS tokens (`:root` in style.css; the editor reads them):
```
--bg:#070b18; --panel:rgba(13,20,42,.86); --line:#22305a; --text:#e3ebff; --muted:#8b97bd;
--cyan:#39e6ff; --magenta:#ff4fd8; --amber:#ffb627; --good:#3dff9a; --bad:#ff4d6d; --warn:#ffd166; --wire0:#2b3963;
--font-ui:"PingFang SC","Microsoft YaHei","Noto Sans SC",system-ui,sans-serif;
--font-mono:"JetBrains Mono","Cascadia Mono",Consolas,"Courier New",monospace;
```

## 9. Commands

- `node build.js` → `dist/index.html`; `node build.js --fixtures` → `dist/SPICE-fixtures.html` (the game plus the
  fixture side levels of `tests/fixtures/side-levels/`, for `tests/e2e-side.js`; never in the normal build)
- `node --test tests/` → unit + level tests
- `node tests/fixtures/ngspice-v16.js` (v1.6, needs ngspice; not part of the tests) → records `tests/fixtures/ngspice-v16.json`
  again: what a real SPICE computes from the decks of 25 circuits. Run it when a model, a deck or one of those circuits
  changes. `node tools/design-v16/check.js`, `node tools/design-v16/search.js` → the proofs of the v1.6 / v1.7 design
- `node tools/i18n.js export | check <files> | merge <files> | status` → the translation files (§14, `text/i18n/README.md`);
  `node tests/e2e-i18n.js` → languages in the browser (builds `dist/SPICE-i18n-test.html` from `tests/fixtures/i18n/`)
- `node tests/e2e.js` → browser playthrough (Playwright is pre-installed: `require('playwright')`, `chromium.launch()`)
- Do **not** run `git commit` (the lead commits). Do not install npm packages.

## 10. Story text pack — `text/story.zh-CN.json` (v1.1; file-only from v1.2)

All narrative text is one JSON file, separate from the code, so it can be rewritten (by hand or by another
model, see `text/README.md`) and dropped back into the game.

**v1.2: the file is the only source of text.** The game shows `text/story.zh-CN.json` as the build inlined it and
nothing else: there is no import, paste, export or restore in the game, no text is read from the browser's storage, and
the rewrite prompt is not part of the page. The owner's route is files only: give `text/PROMPT-rewrite-story.md` and
`text/story.zh-CN.json` to another model, check the answer with `node tools/check-text.js answer.json`, write it into
the file (`--merge`, or replace the file with a complete answer), `node build.js`. What v1.1 stored
(`localStorage['spice.text.v1']`, `sessionStorage['spice.text.notice']`) is never read; `SPICE.TextPack.dropStored()`,
called by `UI.start()`, removes both without a message. The save `spice.save.v1` is another key and is not touched.

 Shape (keys in this order; every dialogue line
is `{ "who": <character key>, "text": <string> }`):

```json
{
  "_readme": "…",                       // keys starting with _ are notes: ignored by the game
  "format": "spice-story-text", "version": 1, "lang": "zh-CN",
  "game": { "title": "SPICE" },
  "characters": { "delta": { "name": "Δ", "title": "前将军" }, "xiaofu": {…}, "rewop": {…}, "latot": {…}, "narrator": { "name": "", "title": "旁白" } },
  "tiers": { "mos": { "name", "era", "blurb", "intro": [lines], "outro": [lines] }, "gate": {…}, "adder": {…} },
  "prologue": [lines],
  "levels": { "mos-1": { "client", "brief", "before": [lines], "after": [lines], "fact", "keep"?: [words] }, … every level, in play order; a side level (§13): { "client", "brief", "fact"?, "keep"? } },
  "epilogue": [lines]
}
```

- `src/story.js` maps it to the runtime shapes: `levels[id].before/after` → `dialogueBefore/dialogueAfter`,
  `tiers[id].intro/outro` → `STORY.tierIntro/tierOutro`, `game` → `STORY.title`.
- Fixed keys: character keys `delta xiaofu rewop latot narrator`; tier keys `mos gate adder alu seq can` (`TextPack.TIER_KEYS`: the
  tiers the game has; v1.4: `alu`; v1.5: `seq`; v1.6: `can`). The tiers to come are `spi cpu vhdl fpga mc mod`, in that order
  (`TextPack.NEXT_TIERS`): their story is written, their levels are not (see **Acts II–IV** below). **Level ids (v1.2) are
  not a fixed list**: they are the ids of the built-in text, `TextPack.levelIds(base?, opts?)`, in play order
  (`TextPack.LEVEL_IDS`; `MAIN_LEVEL_IDS` for the main path). An id is `<mos|gate|add|alu|seq|can>-<n>` for a main level and
  `<main id>s<n>` for a side level (`parseLevelId`, `isSideId`); the tiers to come use their tier keys as prefixes. Play order
  is tier, n, then the main level before its
  side levels (`sortLevelIds`), the order of `SPICE.LEVELS`.
- **The built-in text (v1.2)** is `text/story.zh-CN.json` with every `text/side-*.json` merged over it in name order
  (`TextPack.loadBuiltin()`, Node only; `build.js` inlines the result as `SPICE.STORY_TEXT`, `src/story.js` reads it
  under Node). A `side-<group>.json` is a partial pack `{ "levels": { "<side id>": { "client", "brief", "fact"?,
  "keep"? } } }`. `build.js` and `tools/check-text.js` validate the result with `opts.levelIds` = the ids of the
  level files (`TextPack.levelFileIds()`): a level file without text is an error, text without a level file a
  warning. `tools/check-text.js --merge` writes a changed side level back to the side file that holds it.
- **Acts II–IV** are written in three manuscripts (`text/story-act*.md`), one tier after the other. A tier whose levels are
  in the game (`TextPack.TIER_KEYS`; from act II: `seq`, `can`, `spi`) has its text in `text/story.zh-CN.json`, like the first four: that
  file is what the game shows. For the tiers to come (`TextPack.NEXT_TIERS`) `node tools/story-from-markdown.js` regenerates
  `text/story.t5-t12.zh-CN.json` (40 mains), `text/story.t8-t12.zh-CN.json` (22 mains) and `text/story.full.zh-CN.json` (the game's text, side levels included, with those
  tiers and the finale). All three use version 1. The compiler checks every planned id. With every tier of `NEXT_TIERS` present,
  `TextPack.validate` and `merge` can use their ids offline. The build still passes the actual puzzle ids.
  The game's own epilogue is one line, the teaser of the next tier: the full pack leaves it out. After `mod-5.after` the game
  plays `epilogue` directly, so `mod.outro` is absent. Every main level has a history note (`fact`): the compiler rejects a missing or blank one.
  **A tier gets its levels**: its key moves from `NEXT_TIERS` to `TIER_KEYS`, `text/story.zh-CN.json` gets the tier and its
  levels with empty slots, `node tools/story-from-markdown.js --hook <tier>` fills them by matching each manuscript id directly to a board id.
  A pre-existing brief stays in place. Rename the continuation pack to reflect the remaining tiers. The tool names every place where the game's
  text of a tier it has differs from the manuscript, and changes nothing. See [the story authoring guide](../text/README.md).
- **Side entries**: `client`, `brief`, `fact` (may be empty or left out: the result card then has no 历史档案 block),
  `keep`. `before`/`after` on a side level is a warning and is ignored by `merge` and `story.js`. The gate-4 check
  reads every side level that comes before gate-4 in play order (the side levels of mos-2 … gate-3).
- `keep`: words that level files (tutorials, wrong examples, hints) quote from that level's story. They must stay
  in that level's text. The built-in file's lists are the authority (the `keep` of a pack that is merged in is ignored).
- **Story slots (v1.5, docs/DESIGN-v15-seq.md §6).** A tier's `intro` / `outro` and a main level's `client`, `brief`,
  `before`, `after` may be **empty** (`""` or `[]`; whitespace counts as empty) in the built-in text: text to be
  written later. The keys must be there. The game skips an empty scene and does not mark it seen (`playDialogue`), so
  it blocks nothing: the next level, the tier boundary and the ending follow as if the scene were not there, and
  剧情回顾 does not list it. While a level's `client` and `brief` are both empty, its 任务 panel has no such block and
  begins with the goal. With one of the two written: an empty `brief` shows the level's `goal` in its place, an empty
  `client` shows no client line (neither in the panel nor in the header) and the neutral work-order face. Nothing else
  may be empty: `fact`, a tier's `name` / `era` / `blurb`, the prologue and the epilogue keep their rules, and so do a
  side level's `client` and `brief` (§13). The current release fills every slot for all 41 playable main levels.
  The 18 Act II boards correspond directly to 7 seq, 6 can and 5 spi entries. The first tape closes seq-7
  in the tier outro, the second follows can-6, and the third precedes spi-5. The printer page runs before
  the last after-scene, tier outro and teaser.
  A complete text may hold a main level that has no level file yet, as long as all four of its slots are empty (the
  slots are reserved: no warning); with any of them filled it is the unknown level of the warnings below.
- A **partial pack** (one part of a chunked rewrite, or a file that holds only what changes) may hold any subset; each field it has replaces the
  built-in one (an array replaces the whole array; `levels.gate-4.before` alone replaces only that dialogue).

Validation (one implementation, `SPICE.TextPack.validate(pack, base, opts?)` in `src/textpack.js`, used by
`build.js` and `tools/check-text.js`; returns `{ errors: [{ path, message }], warnings: [{ path, message }], todo: [{ path, message: '待补' }] }` (v1.5: `todo`), messages in
Chinese, each with a path such as `levels.gate-4.before[2]`). With `base` (the built-in text) the pack may be partial;
`validate(pack)` with no base checks a **complete file** (what `build.js` does): every missing key is an error. Keys may
come in any order; keys starting with `_` are ignored at every depth.
- **`todo` (v1.5)**: the story slots a complete text leaves empty, in file order (`levels.seq-6.client`,
  `levels.seq-6.brief`, …). They are neither errors nor warnings: the build goes on, and `tools/check-text.js`
  prints 「…：0 处错误，0 条提醒，16 处待补」 and one line per tier or level (`待补  seq-6：client、brief、before、after`,
  `TextPack.todoGroups(todo)`), exit code 0; after `--merge` it says how many are left. A partial pack has no list
  of its own (`todo` is `[]`): a slot it leaves empty where the built-in text has text is a **warning**
  (「这里原来有文字，留空会让游戏跳过它。」 for `client` / `brief`, which `merge` does empty; for a scene, 「这里原来有台词，
  留空不会删掉它们：合并时保留原来的这一场。」, because `merge` never replaces a scene by an empty one), and nothing where
  the built-in slot is empty too. A filled slot keeps every rule of its kind.
- **Errors** (`--merge` writes nothing, the build fails): not JSON / not an object; U+FFFD anywhere in a text (the file was not
  UTF-8: 「文件不是 UTF-8 编码，请另存为 UTF-8 再试」); `format` present but not `spice-story-text`, or
  `version` present but not the number 1; a field of the wrong type; an empty prologue or epilogue (v1.5: an empty tier or level scene is a story slot, above); a line whose `who` is
  not a character key (obvious variants such as `Delta`, `Δ`, `小伏`, `旁白`, `Narrator` get “应写作 "delta"”) or whose `text`
  is empty; a `characters`/`tiers` key that does not exist; in a complete file, anything missing.
- **Warnings** (the text can be used; shown in the report): a dialogue line longer than 60 characters (code points); a `keep` word
  missing from its level (judged on the level as merged: the pack's fields over the built-in ones); a technical token of the
  built-in brief missing from the new brief (pin names A, B, C, Y, S, S0…, A1…, CIN, COUT, where `A1A0` counts as A1 and A0;
  NMOS/PMOS/CMOS; numbers); the last epilogue line changed from `未完待续 · 下一层级：微处理器` (`TextPack.LAST_EPILOGUE_LINE`; v1.6; v1.5 ended on `…：CANCER`; since v1.5 the epilogue is this one line, and the five lines of the v1.4 ending close `tiers.alu.outro`; v1.4 ended on `…：时序与存储器`, v1.3 on `…：加/乘法器与运算器`); a glossary or banned word
  (调色板, 元件, 网络, 「运行」, 泡泡座 without 椅; screen-position words 旁边/右边/左边/上方/下方 in dialogue lines only); Markdown
  (`**`, a backtick, a `#` heading at the start of a line); half-width `, ; ? ! :` next to a Chinese character; an empty
  fact or tier name/era/blurb, an empty client or brief of a side level (v1.5: a main level's are story slots); an unknown level id or an unknown key anywhere (ignored; common slips such as
  `dialogueBefore` get “是不是想写 "before"？”); `format`/`version` missing; a complete file whose levels are not in play order;
  gate-4's answer in a text the player reads before solving gate-4 (below).
- **gate-4's answer.** The second form of De Morgan's law, 非(A 或 B) = 非A 且 非B, is gate-4's three-star circuit (§6), so
  the built-in text prints only the first form before gate-4 is solved. A warning names the place and says 「这是 gate-4
  的答案…建议删掉这句」 when the second form stands in: the prologue; `tiers.mos.intro`, `tiers.mos.outro`,
  `tiers.gate.intro`; any tier's `name`/`era`/`blurb`; any field of `mos-1` … `gate-3`; gate-4's `client`, `brief` or
  `before`. Spellings matched: either side first; half- or full-width brackets, or none; other letters or short words for
  A and B (the same two on both sides); 非/NOT/¬/!/~, 或/OR/∨/+/|, 且/与/和/AND/∧/&/·; the postfix spelling
  `(A+B)' = A'B'`; and 「或非 = 非A 且 非B」 either way round. Whatever joins the two sides counts, as long as it is short
  (10 characters) and no sentence ends in it: `=`, 等于, 就等于, 也就是, a colon, an arrow, 可以写成, 「和 … 是一回事」
  (after 「或非」, which names no operands, the join must be an equals word, a colon, an arrow or 写成). The formula split
  over two dialogue lines that follow each other is reported at the first of them (「这一句和下一句连起来写出了…」). The
  first form, and anything after gate-4 is solved, raises nothing. Prose that describes the circuit without the formula
  is not matched. The check reads spellings, not meaning (v1.1 round 4, kept on purpose): a denial (「非(A 或 B) 不是
  非A 且 非B」; 不 is a join like any other) and two lines that only mention one side each (「非(A 或 B) 我懂。」 /
  「那 非A 且 非B 呢？」) raise it too. Both still show the player the two sides next to each other, and it is only a
  warning: nothing is blocked. `text/README.md` says so in its list of warnings.
- The built-in file validates with no errors and no warnings (v1.5: and 8 待补; v1.6: 16).

`SPICE.TextPack` also has: `merge(base, partial)` → a full pack (never mutates base; base's key order, `format`/`version`/
`lang`, `_` notes and `keep` lists are kept; lines are reduced to `{ who, text }`), `combine(a, b)` → two partial packs as
one, `stringify(pack)` (the file's pretty-printing, same as `tools/story-text-json.js`), `parseLoose(text)` (below),
`decodeBytes(bytes)` → `{ text } | { error }` (below), `summarize(base, pack)`, `summaryText(summary)`,
`copyText(summary)`, `copyWarnings(summary)`, `copyCaps(base)` and `copyCount(base, pack)` (below),
`dropStored()` (above). v1.2 removed `current`, `base`, `hasOverride`, `overrideInfo`, `setOverride`, `clearOverride`,
`exportText`, `promptText`, `setNotice`, `takeNotice`, `lastProblem`, `mountSettings` and `SPICE.resolveStoryText`.

`parseLoose(text)` → `{ pack } | { error, line?, column?, truncated?, encoding? }` reads a file or a model's chat answer:
- A text that is one JSON value is taken as it is (an object is the pack; anything else is an error).
- Otherwise the text is searched for complete top-level JSON objects with a strict scanner that knows strings (a brace
  inside a string or in prose never counts). A BOM, ```` ``` ```` fences and prose before, between and after the objects
  are skipped.
- An object is a **pack** when it has at least one known top-level key (`format version lang game characters tiers
  prologue levels epilogue`). Other complete objects (a `{ "who", "text" }` example) are ignored. A complete object that
  is not a pack but holds one under one of its keys, at any depth (`{"data": {"levels": …}}`, `{"parts": [{…}]}`), is an error
  (「把剧情文本包在了 "data" 里面」): the pack would be lost. The inner object counts as a pack when a content key has a
  value of its type (`levels`, `tiers`, `characters`, `game`: an object; `prologue`, `epilogue`: an array) or when it
  has two or more pack keys; `{"meta": {"levels": 3}}` in an example is ignored like any other example.
- Several packs in one text, fenced or not, are combined in order with `combine` (a rewrite in parts; later parts win).
- A `{` that does not start valid JSON is prose or a broken example and is skipped when the text holds a pack. The
  search goes on at the place where it broke, and a `{` that stands exactly there is scanned as a candidate of its own:
  a pack after an example that lost its `}`, or inside a second pair of braces (`{{…}}`), is read like any other.
- A broken object that looks like a pack is a broken pack: an error even when other packs in the text are complete, so
  that part is not dropped silently. It looks like a pack when a key read before the break, at any depth, is a pack key
  (or a `_` note), or when a pack key stands right after the `{` or at the break in any spelling: after `//` or `/* */`
  comments, in `" "`, `' '`, `“ ”` or `「 」` quotes, or bare and followed by a colon (`{levels: …}`). A quoted name is
  a key only when a colon (`:` or `：`), a `{`, a `[`, a quote or the end of the text follows it: `{"levels"}` in a
  sentence is prose, and so is a bare word without a colon (`{who, text}`).
- An object outside every pack that is the value of a pack key (`"levels": {…}` after a break, or with no `{` before
  it) is what is left of a broken pack: an error too (that of the broken `{` before it, or 「"levels" 这一段不在一个完整的
  { } 里面」). So `{"foo": 1,, "levels": …}` next to a complete part is an error. A value that breaks before its first
  key (`"levels": {...}` in a sentence) is prose. A complete value can be a quotation in a sentence, but only in the
  two cases below (v1.1 round 4 and its repair round). The form it must have: on one line, at most 200 characters
  with its key; the sentence goes on after it (a letter or Chinese punctuation follows, after at most three `` ` `` or
  `*` that end inline code or bold: not a comma, a bracket, a quote, a digit, the end of the line, or a Latin letter
  stuck to the `}`); no `}` or `]` later on its line that nothing after the value opened; no broken `{` with a key read
  in it before it; no `{` left open before it on its line, counted from the start of the line or the end of a complete
  pack on it (`{"version: 1, "levels": {…}} 没动。` is an error, whatever stands in that `{`); no broken `{` before it
  that is still open (no `}` since); and before it on its line (300 characters at most) no quote or square bracket,
  and no comma or colon right before the key. Two things are not counted in what stands before it: an ASCII colon or
  comma with a blank and a letter after it (「说明: 我…」, 「OK, 我…」), and a word in Chinese quotes that no colon
  follows (「我把“名称”保留为…」). Then it is a quotation in two cases:
  - The sentence starts before it: what stands before it starts at the start of the line or at the end of a complete
    object on that line, and holds at least two letters, none of `{ } : ,`, and no Latin letter or digit stuck to the
    key. 「每句写成 "prologue": [ {"who": "delta", "text": "好"} ] 。」, 「我保留了 "tiers": {"mos": {"name": "x"}}
    没动。」 and 「我保留了 `"tiers": {…}` 没动。」 are prose, before or after a pack. This case does not look at the
    value: a sentence that quotes a text no pack holds (「更正一下 "levels": {"gate-4": {"fact": "…"}} 请用这一条」) is
    skipped without an error, and its text is not taken. That is the price of the two sentences above; a damage
    that leaves this exact form (the `{` gone, words before the key, words after the value) cannot be told from them.
  - Or skipping it loses nothing (`contentTexts`): every text in it is, word for word, the text that the complete
    packs of the text hold at the same place (`levels.gate-4.fact`; an array is one place and must be the same array;
    the pack may stand anywhere in the text), or has no letter or digit (`"…"`). `"levels": {"gate-4": {"fact": "…"}}
    是例子` is prose. Another text at a place a pack fills is not covered: without the damage it would have replaced
    the pack's text, so `"levels": {"gate-4": {"fact": "更正后的知识。"}} 请用这一条` after a pack with gate-4's fact is
    an error.
  Anything else is what is left of a broken pack: `"levels": {"gate-5": {"fact": "新知识。"}} 这是第二段` next to a
  complete pack is the error 「"levels" 这一段不在一个完整的 { } 里面」, also with an unknown level id or field in it.
  These are judged when the whole text has been read, so an earlier error in the text is reported first.
- When nothing is a pack, the error is that of the first broken object that starts with a key (line and column), or
  「没有找到剧情文本」 when the text only holds complete objects that are not packs.
- JSON that runs into the end of the text is an answer that was cut off: always an error, with `truncated: true`. So is
  a `{` followed only by a comment or the start of a quoted key up to the end of the text. An inner object of a
  cut-off pack is never taken for the pack.
- A part that breaks within the line of its `{` (and within 200 characters) may be a sentence, not JSON: its error ends
  with 「如果这只是说明文字，请删掉它再检查。」 Not when it is a pack for certain: it broke inside or after an inner object or
  array (a compact pack on one line), its first key stands after a comment, or it was cut off after a pack key.
- Time: nothing in the search backtracks. Whitespace and comments are skipped by a loop (a `//` comment runs to the end
  of its line, a `/*` comment to the first `*/`), key patterns are tested at one index, and a key is looked for at most
  2,000 characters past its `{`. A text made of very many broken `{` that each read far is given up on with
  「文本里读不通的 { 太多，没法检查」 (budget: 2,000,000 + 20 × length characters read).
- A JSON error says 第 N 行第 M 列 (counted in the text as given; also in `line`, `column`), plus 第 k 个代码块 (several
  fences) or 第 k 段 JSON (packs came before it). U+FFFD anywhere in the text is an error (`encoding: true`, with line
  and column): 「文本里有读不出来的字符「�」（第 N 行第 M 列）：原来的文件不是 UTF-8 编码，请另存为 UTF-8 再试。」

Encoding: story text is UTF-8 only. `decodeBytes` (used by `tools/check-text.js`) decodes with
`TextDecoder('utf-8', { fatal: true })`, dropping a BOM, and refuses anything else with 「文件不是 UTF-8 编码，请另存为 UTF-8
再试」. A file in another encoding (GBK from Notepad's ANSI, UTF-16) is refused, not guessed at: guessing can turn a
damaged UTF-8 file into wrong characters that pass every check.

`summarize(base, pack)` → what the game would show differently: `{ levels, levelIds, levelLines, briefs, facts, clients,
prologueLines, tierLines, epilogueLines, otherLines, names, lines, others, total }` with `otherLines = prologueLines +
tierLines + epilogueLines`, `lines = levelLines + otherLines`, `others = clients + names`, `total = lines + briefs + facts +
others`. `summaryText(summary)` is the one sentence `tools/check-text.js` prints:
「改动了 2 关：3 句对话、1 条小知识；另有关卡之外的 3 句对话（层级 1 句、尾声 2 句）」; only levels: 「改动了 1 关：1 句对话」; nothing
in levels: 「改动了关卡之外的 5 句对话（序章 5 句）」; no difference: 「和内置文本没有区别」.

Copied lines. `summarize` counts changes by position, which cannot tell a rewrite from a copy, so the summary also has
`held`, `heldParts[5]` (the dialogue lines the pack itself holds, in all and per part), `copied`, `copiedParts[5]` (how
many of them are copies) and `copyCaps[5]` (`copyCaps(base)`; four entries in v1.5, three before). Definitions, the rewrite prompt's own (交付前自检):
- Parts: 1 = prologue and the mos tier (intro, levels, outro), 2 = the gate tier, 3 = the adder and alu tiers and the
  epilogue, 4 = the seq tier (v1.5; written later than the others, from the owner's script: the rewrite prompt leaves
  it alone unless the owner asks for it), 5 = the can and spi tiers (both analog chapters).
- A line is a **copy** when a line of the same scene of the built-in text has the same text, or the same text up to
  punctuation, spaces and 「……」 and at most two other characters (edit distance ≤ 2 on the stripped text, and no more
  than a quarter of the longer line, so a two-character change to a five-character line is a new line). The speaker
  does not matter. Lines the prompt keeps are not counted: a tier's title card (first intro line, 「第…层级 · …」) and
  the epilogue's last line, when unchanged. Lines the pack does not hold are not counted.
- Caps: a third of the part's lines in the built-in text, rounded down (21 / 27 / 14 for the v1.2 text; `tests/prompt.test.js` holds the
  prompt's printed numbers to `copyCaps`).
`copyText(summary)`: 「189 句对话里，照抄或只改了一两个字的有 117 句（第 1 段 21 句、第 2 段 64 句、第 3 段 32 句）」 (only the
parts the pack holds; 「…没有照抄的句子」 for none; `''` when the pack holds no dialogue or changes nothing).
`copyWarnings(summary)` → `[{ path: '', message }]`, one per part over its cap: 「第 2 段（门电路层级）有 64 句是照抄的（…），超过了改写提示词的
上限 27 句。如果这是模型重写的，可以回复它「按自检再数一遍照抄的句子，重写超出的部分」。」 「第 N 段」 here is the prompt's part (1 序章和晶体管层级, 2 门电路层级,
3 半加器、运算器层级和尾声, 4 时序与存储器层级, 5 CANCER 层级), not the Nth piece of JSON of a parser error, so the warning names what the part holds. They are warnings, never errors (a file
edited by hand is full of built-in lines), and they are not part of `validate`:
`tools/check-text.js` adds them to the validator's warnings when there are no errors.

The rewrite prompt `text/PROMPT-rewrite-story.md` is a file for the owner to hand to another model. It quotes and counts
the built-in text (scene and line counts per part, the copy caps, the lines it names), and `tests/prompt.test.js` holds it
to the file: when the text changes, the prompt is brought in line, so the next rewrite starts from the text the game has.
It is not inlined (v1.2). `require('./build.js')` does not build; it exports `build({ out, artDir, quiet })`, `jsLiteral`,
`dataScript`, `artData` (tests). Every inlined value is written as a JSON literal with each `<` as `\u003c` (no
`</script>`, `<script` or `<!--` can appear in the inline script) and U+2028/U+2029 escaped.

The tool: `node tools/check-text.js [file]` (default: the built-in file; exit 1 on errors; files are read with
`decodeBytes` and `parseLoose`; its first line is 「<file>：n 处错误，m 条提醒；」 + `summaryText` + 「；」 + `copyText`, and the
warnings include `copyWarnings`) and
`node tools/check-text.js --merge part1.json [part2.json …] [--out other.json]` (checks each part, merges them over the
built-in text and writes `text/story.zh-CN.json`, pretty-printed; nothing is written when any part has an error).

## 11. v1.1 interfaces between modules

- **Settings** (ui.js) open from `title-settings` or the HUD gear button `open-settings` next to `open-manual` and `mute`; overlay `settings`
  (✕, Esc, backdrop close). Sections: 文字速度 (`text-speed-slow|normal|fast|instant`), 声音 (mirrors `mute`),
  剧情回顾 (not while a dialogue is open). v1.2: the sections 剧情文本 and 立绘 of v1.1 are gone (§10, §12): 设置 changes
  nothing about the text or the pictures, the 说明 names neither, and `UI.start()` calls `SPICE.TextPack.dropStored()`
  and `SPICE.ArtPack.dropStored()` (what v1.1 stored is removed, no toast).
  The three sliders `volume-master`, `volume-music`, `volume-effects` store 0–100. The first and third control sound effects.
  The second multiplies master × music for both the six Masters and each act break's existing soundtrack.
  `src/score.js` maps scene keys and levels to cues. `src/music.js` streams at most two songs during a crossfade,
  releasing blob URLs on retirement. A movie takes exclusive use of the music bus.
  `cinematics/cuts.js` gives the three boundaries. Their `film:<id>` keys in `seen` are stored at completion or skip.
  Saves already beyond a boundary expose the movie for replay without interrupting the next level.
  The offline file carries all six MP3s and the three scored MP4s from `cinematics/ingame/` in inert templates.
  `resolution` selects auto, 720, 1080, 1440 or 2160 by short edge. `SPICE.Display.scale()` controls canvas pixels
  independently from pointer coordinates and CSS layout. The limit is 10 MP per surface, with a 5760 px maximum edge.
  `save.settings.textSpeed` ∈ `slow|normal|fast|instant`, default `normal` (= the v1.0 timing: 26 ms a character,
  150 ms after punctuation; slow ×1.8, fast ×0.45, instant = the whole line at once). 清除进度 keeps settings.
- **Dialogue review** (ui.js): button 「回看」 `dialogue-log` in the dialogue overlay (this scene's lines so far);
  「剧情回顾」 `open-story-log` on the level select → overlay `story-log` listing every scene in `save.seen`, in story order,
  readable and replayable. A speaker name too long for the name column gets a row of its own (`.log-line.wide-who`):
  ui.js `fitWho` (called by `fitLogLines`) measures the rendered name, so a text pack's own names are covered; it runs
  when the lines are in the page, when the transcript's width changes and when the window crosses 820 px.
- **Dialogue text** (ui.js `showDialogueLine`, `src/styles/dialogue.css`): `.dlg-text` holds the whole line from the first
  character, one `<span>` per character; the ones not typed yet have class `off` (`visibility:hidden`), so typing never
  moves a character. The caret `.caret` is absolutely positioned. `.dlg-text` is `aria-hidden`; the line is read from
  `.dlg-live` (`aria-live="polite"`, off screen, set once per line). No line of story text (dialogue box, 回看, 剧情回顾)
  ends with only 1–2 characters on its last row, punctuation not counted: `text-wrap:pretty`, and `fitLastRow` narrows
  the text by whole characters through the CSS variable `--orph` (refitted when the box width changes). A speaker's
  portrait is built once per scene and put back when that speaker talks again (`showFace`), and built again when the
  art pack resolves the speaker's slot to another picture than the kept nodes were built from (§12).
- **Missed scenes** (ui.js `enterLevel`, f6 G3): entering a level with the story on (`story` not `false`: 「继续游戏」,
  the level list, `?level=`, 「下一关」) first plays the unseen after-scene of the level before it, when that level is
  passed (and that tier's closing scene when the tiers differ): what 「下一关」 would have played, if the player left
  the result card through 「再优化一次」, the level list or a reload, or closed the page there. Order: prologue (first
  level only) → that after-scene → the tier's opening scene → the level's own before-scene. A scene is marked seen
  when its dialogue closes, so it plays once and 剧情回顾 lists it from then on. 「继续游戏」 with every level passed
  plays the unseen ending (`playMissedEnding`).
- **Keys and focus** (ui.js `onKey`): Esc closes only the overlay on top (设置 → 剧情回顾 → 说明 → 回看 → hint
  card → the pass card). **Esc on the pass card** (`resultEsc`, f6 G10) does what `retry` (再优化一次) does: the
  card closes, the level stays, the focus goes to `run`. One press closes one thing: for 400 ms after an Esc closed
  a panel, a dialogue or the hint card, and for a held key (`event.repeat`), Esc leaves the card alone. The end card
  has its own Esc (below). **Esc on a dialogue never skips at once**
  (`dialogueEsc`): the first Esc arms the skip and `dialogue-skip` reads 「再按一次 Esc 跳过」 (class `armed`, also said
  in a `role="status"` line) for 2 s; a second Esc within those 2 s skips. Going on to the next line disarms; a held
  key (`event.repeat`) counts once. For 400 ms after a panel over the dialogue closed (回看, 设置 or 说明, however it
  was closed) Esc on the dialogue does nothing. A click on `dialogue-skip` skips at once, armed or not.
  Tab / Shift+Tab stay inside the overlay on top (those, and the result card) and wrap around; while a dialogue is on
  top (回看 closed) the ring is its buttons and then the HUD (`open-manual`, `open-settings`, `mute`), which stays on
  screen above it. Tab is never captured by the 网表 box: Tab and Shift+Tab always leave `netlist-input`.
  Ctrl/⌘+Enter runs the tests only when no such overlay is open and no transition plays.
  Focus after closing: 回看, 设置 or 说明 over a dialogue → `dialogue-next`; 设置 → the gear; 说明 → the button that
  opened it (`openManual(tab, opener)`: the given opener, else the focused button, else 「语法」 for the SPICE tab,
  else `open-manual`); 剧情回顾 → its opener. The hint card takes the focus when it opens and after each reveal:
  opened or revealed by keyboard (a click with `detail === 0`) → `hint-next`, or the card itself (`tabindex="-1"`)
  once every hint is shown; by mouse or touch → the card itself. Closing it with the focus inside (Esc, its ✕)
  returns the focus to `hint`. **A key press that moved the focus must not reveal a hint** (`hintNextKey`): on
  `hint-next`, for 400 ms after the focus arrived there Enter and Space do nothing, and every press ignored this way
  starts the 400 ms again, so only a press after 400 ms without one reveals (v1.1 f5: six quick presses on `hint`
  reveal nothing). A repeated keydown (`event.repeat`) never activates it by itself; whether a press counts is
  decided on its first keydown, so a Space or Enter held past the key-repeat delay on `hint-next` reveals exactly
  one hint, and a held key whose press began on `hint` reveals none. A double, repeated or held Enter/Space on
  `hint` therefore only opens the card. Mouse clicks and taps on `hint-next` are never delayed.
  On screens up to 380 px wide the armed 「再按一次 Esc 跳过」 hides the dialogue's line counter for its 2 s.
- **Hints** (ui.js): the 提示 button `hint` only opens/closes the hint card `hint-card`; it never reveals a hint.
  The card lists the revealed hints and a button 「看第 k 条提示」 `hint-next`. `debug.state().hintsShown` = revealed count.
  The count is kept per level in `save.hints[id]` (§8): written by `revealHint`, restored by `enterLevel`, so the
  hints already seen are still on the card after leaving the level or reloading; 清除进度 forgets them.
  Formula runs in a hint (`与非(A, B)`, `非(非A 且 非B)`, `非B`: an optional operator name + a bracketed group, or 非 + a
  signal name) are rendered in `<span class="nobr">` (white-space: nowrap) so they never break across lines; the hint
  text stays plain data and `li.textContent` is the hint string. On a main level, the final entry (4 or 6)
  also shows a read-only `hint-answer` with the current reference from `toNetlist`. The copy button uses only the editable body.
  The hint page stays in the right panel. `hint-tab-net` and `hint-tab-hint` switch pages without rebuilding
  either page or moving the hint over the board. On compact screens these two controls join the top tab row.
  Testing leaves the selected page available. Invalid editor input takes the player back to that editor.
- **Part info** (ui.js + editor.js): hover (mouse) on a palette button or a placed part shows a tooltip `part-tip`:
  name, type, and for gate-mode parts `NAND 当量 n · 延迟 n 级` (from `SPICE.LIB[type].cost/delay`). Touch: long-press a
  palette button (the tooltip stays while the finger is down and 3 s after the release), or select a placed part (v1.6: on
  an analog board long-press it, §8).
  Keyboard: a palette button with keyboard focus (`:focus-visible`) shows it, blur hides it.
  Editor event `hover` `{ kind:'comp', id, type, clientX, clientY } | null`, emitted when the hovered part changes;
  `ed.resetHover()` makes the next mouse move report the part again (ui.js calls it when a key press, scroll, resize
  or overlay hid the tooltip).
- **Fail card** (`fail-message`, ui.js `showFail` / `placeFail`, f6 G1). The whole card receives pointer input.
  A click on the text folds it into a single line (`compact`). Long text (`scrolls`) stays open for scrolling.
  `fail-close` closes the card, `fail-toggle` folds or expands it (`aria-expanded`), and `.act` handles a refused run.
  A press outside the card can still operate the board and fold the message. Screens under 430 px high start folded.
  On circuit boards the strip tries both edges, swaps the buttons left or right and checks component and pin positions.
  On short or crowded boards the strip can occupy the level title without resizing the canvas. Recheck placement
  after panning, zooming, resizing the window or wrapping the status line. An edit dismisses the message.
- **Pass card and the HUD** (ui.js `showResult` `syncHud`, f6 G8): while the pass card's box meets the HUD's box (a
  narrow phone: the card reaches the corner), the HUD has class `under-card` (`visibility:hidden`); it is back when
  the card closes or no longer reaches it. Nothing in the card moves.
- **Part tooltip after a wire** (f6): a wire that ends on a part (editor event `wired`) shows no tooltip for that
  part; the mouse has to leave the part and come back. A part that was dragged and put down still gets its tooltip
  back. `run`'s title names
  `Ctrl+Enter` only where there is a mouse or trackpad (`touchOnly()`).
- **Run pacing** (ui.js `runInner`; the numbers are those of f6 G9, which took 0.2 s off the long tables: before it
  the rows had 1.3 s, the card came at 1.45 s, its entrance ended at 1.7 s and the stars at 1.85 s): per-row step =
  `min(300, 1200 / rows)` ms (16 rows: 75 ms a row; 8 rows: 150 ms; up to 4 rows: 300 ms). Waits aim at one clock started at the press, so timer lag does not add up; the clock's zero
  is the time stamp of the click or key event being handled (`pressTime()`), which is earlier than the start of the
  handler on a busy page. After the last row
  a pause of `min(300, 1250 − elapsed)` ms, never negative and with no fixed minimum: the result card is added at
  about 1.25 s on 4 rows or more (2 rows: 0.9 s). Its entrance animation (0.35 s by default) is set to
  end 1.5 s after the press (`showResult(lvl, res, riseBy, starsBy)`). The duration set is at least 0.12 s; the cut
  at 1.5 s can end it sooner: a card added with less than 0.12 s left gets no entrance (`animation:none`) and is
  shown at once, and whatever is left of a late entrance 1.5 s after the press is dropped. So the card is fully shown
  about 1.5 s after 「运行测试」 for any truth table (the request's limit is 2.0 s).
  **Long tables (v1.4, `level.showRows`, §8).** `runLevel` checks every row first (inside the same clock: its time
  counts). The run then plays the rows the table shows, in the table's order, with the same step
  (`min(300, 1200 / shown rows)`: 16 shown rows, 75 ms each), and the count in the run badge runs over all the rows
  (测试 64 / 1024 … 测试 1024 / 1024). A shown row that fails stops the run there, as on a short table. When all the
  shown rows pass: if every other row passed too, the summary row is marked 「其余 n 行全部通过」 (✓) and the card
  follows as usual; if another row fails, the first such row (in the order of `level.tests`) is added to the table
  before the summary row (which then counts one row fewer), marked as the failing row, the switches and the board
  show it, and the run stops on it with the usual fail message (「第 18 行没通过（F=与，A=1，B=1）」). The added row is
  a row like the others (a tap sets its switches); the next run takes it away again before it starts. An edit clears
  the summary row's mark with the other marks. Measured on alu-7 (1024 rows, `tests/e2e-v14-truth.js`, with the
  v1.3 `runLevel` that analyses the circuit once per row): the last star is lit 1.6–1.7 s after the press and the
  fail message for a hidden row comes at 1.2–1.25 s; with the CPU slowed down four times `runLevel` alone takes
  0.5–0.8 s and the verdict comes at 1.2–1.7 s (a card that comes late is shown at once, entrance and stars).
  The stars are part of the verdict (since the round-4 fixes; `lightStars`): every star carries its final class
  (`lit` / `dim`) from the moment the card is added, and a Web Animation on top lights them one after the other:
  the first starts 30 ms after the card is added, the next ones 220 ms apart, each with a 240 ms pop (a 2-row level:
  last star at about 1.6 s). When less time than that is left before 1.65 s after the press, the gap and the pop
  shrink together (4 rows or more: about 120 ms apart, 130 ms pops); with less than 60 ms for a pop the stars are
  shown at once; whatever is left 1.65 s after the press is dropped. The animations are pinned to the document
  clock at the moment the card is added, so a late first paint does not push them back. So the last star is fully
  lit about 1.7 s after the press at normal speed (tests: ≤ 1.75 s). `?fast=1` and reduced motion: no star animation.
  Catch-up on a slow device: a passing row whose whole time slot is
  already over is marked without a repaint and without a wait (the next row on time, or the last row, paints them
  all). A run does not scroll the 任务 panel (f6 G7d, `runShowRow`): when the row being tested is out of view and
  the table's top is in view, the table (`.tt-wrap`) gets class `tt-run` and a max-height that fits what is left
  of the panel, and scrolls inside itself with its header in place; when the run ends (`runShowEnd`) it is as
  long as before, and a failing row that is out of view is then scrolled into view. Short rows (< 200 ms) tick softly on every
  other row. `?fast=1`: no waits at all.
  **Analog levels (v1.6).** The printer goes down the sheet, one line in `min(80, 1200 / lines)` ms, on the same clock (a line
  whose slot is over is printed together with the next one), **to the end also when a line fails**: the whole picture is
  the help. Then as above: the result card about 1.25 s after the press, or the red card with the board at the line
  `named`. A board that cannot be computed prints nothing and gets its red card at once. While the printer runs the board
  shows the line it is at; after a pass it goes back to where it was. Reduced motion and `?fast=1`: the whole sheet at once.
- **Result card, end card, title** (round-4 fixes; ui.js `showResult`, `showEndCard`, `showTitle`, `showSelect`;
  styles in `src/styles/result.css`):
  - A green ✓ (`td.ok`) on either star row means that independent bonus was earned. The total is one plus the number of green ticks on star rows.
  - A result card taller than its screen (a phone on its side) shows the cue `result-more` in its sticky row of
    buttons: 「▼ 还有：新零件、历史档案」 (it names the blocks the card has). Pressing it scrolls to the first block,
    or to the end of the card when that block is already in place; it is hidden when the card cannot scroll
    further (8 px or less left), and is not a tab stop.
  - The row's layout follows the card's own width (`offsetWidth`), never the cue (ui.js `showResult` `fitRow`,
    on every resize, before the cue is decided). 560 px or more: the full label, buttons at their own width.
    Under 560 px (class `is-narrow`; a phone, also on its side, where the HUD takes room beside the card): the
    cue reads 「▼ 更多」 and the two buttons share the rest of the one row, with or without the cue. Under 280 px
    (class `is-tiny`; a very small window): the buttons wrap and the cue has a row to itself. Invariant: in every
    layout the row is as tall with the cue as without it, or taller, so showing the cue cannot make the card fit
    again (no feedback between the two; the taller fade under a shown cue is an overlay and takes no room).
  - End card `end-card` (buttons `end-story-log` 剧情回顾, `end-levels` 选择关卡; total `end-total` ★ n / 48):
    shown over the level list when the ending has just played for the first time (after 完成 on the last level, or
    「继续游戏」 playing the missed ending), also when that ending was skipped. Not shown with `?nostory=1`, not when
    the last level is passed again later, and not after a 重播 of 尾声 from 剧情回顾 (a replay returns to the list
    of scenes). The level list's closing note (`ending-note`, there once `seen.epilogue`) has 「通关小结」
    `open-end-card`, which opens it again when every level is passed. It closes with either button, a press
    beside the card, any screen change, and Esc wherever the focus is (its own capture-phase key handler on the
    document, removed by `closeResult`; while 设置 or 剧情回顾 is open over it, Esc closes that one first). Its
    line counts the passed levels (「65 关全部通过」, or 「已通过 n / 65 关」 with `?unlockall=1`); it uses the result overlay's slot (`debug.state().result`
    is true while it is open). Its words are interface text in ui.js, not part of the story text pack.
  - The closing note's last sentence follows the stars: 「全部 195 颗星都到手了，干得漂亮。」 at full stars, otherwise
    「还差 n 颗星：回头把每一关都拿满三星吧。」.
  - Title settings offer `reset-progress` (清除进度) only when a save has records, boards, drafts, a side level to resume,
    seen scenes or hints. The confirmation focuses Cancel. Escape and the backdrop also cancel.
  - Version: `SPICE.UI.version` = `'2.1.0'`. The title footer (`title-foot`) and the end card keep 「试玩版」 and 「v2.1」. The footer
    names the first and the last tier that has main levels (`{first}`, `{last}`, from `SPICE.TIERS`) and counts the levels from the
    data: 「从晶体管到现代计算机　·　主线 65 关，支线 132 关」 (the side part only when the game has side levels).
- **Side levels** (v1.2, §13 "Runtime as built"): ui.js `isSide`, `mainLevels`, `sidesOf`, `homeOf`, `nextMain`,
  `prevMain`, `nextAfter`, `isOpen`, `levelNo`. The transition below plays only from a main level to the next main
  level through 「下一关」; never into or out of a side level.
- **Level transition** (`src/transition.js`, `SPICE.Transition`): after a solved level, the board snapshot
  (`ed.snapshot()` → canvas copy) shrinks into a part and lands in the next level's 零件栏 (the `fresh` button of
  `prev.unlocks`); overlay testid `transition`; skipped with `?fast=1`, a short fade with reduced motion; a click/tap
  or Esc skips it (that Esc is consumed: no other key handler sees it); never blocks input longer than 1.5 s. Its
  canvas backing store is at most about 2 MP, and no frame uses `shadowBlur` (the glows are sprites made at the start).
  When the next level's 零件栏 does not offer `prev.unlocks` (e.g. gate-3 unlocks OR and gate-4 forbids it), ui.js passes `badge: '<short name> 已入库'` and the part lands on a badge inside the overlay (testid
  `transition-badge`, after the last 零件栏 button, or at the top of the board when there is no room), not in the
  零件栏 (v1.4: alu-3 → alu-4 with CMP4 is the second such pair). At the top of the board the badge lands **below
  the 目标 chip** when it would touch it (`opts.avoid`, review P3-10: on a phone the chip lies across the top of the
  board and the badge covered half of the next level's goal); no button gets `tr-await`. Same length, same skip, same 1.5 s limit; with reduced motion there is no badge,
  only the fade. Thirteen main-path pairs use this badge. The full list lives in `tests/e2e-transition.js`.
  When a workbench leads to the next main level, `ui-stage.js` captures the title and a preview of the
  player's current program or configuration from the engine, even when its text tab is closed.
  The chip fades away if no new part was earned.
- **Tutorial bubble** (ui.js `showStep`, `tutReveal`, `placeTutorial`, `tutDockPlace`): when a step shows (and
  when the player comes back to its tab, the phone is turned, or the tabs come or go) its target is brought into view
  once: a DOM target is scrolled to the middle of its scrolling box (`block: center`; a target taller than the box:
  its top), a canvas target that was panned or zoomed out of the canvas gets `ed.showTarget()` (`ed.fit()`, or on a
  dense board the close-up at the target: §7 'Dense boards'). After that the player
  scrolls freely; a new window height alone (browser bar, on-screen keyboard) places the bubble again but scrolls
  nothing. The bubble never covers the header or the tab bar. A step **without a target** stands over the upper
  middle of the board; read on a tab without the board (a phone, the player went to 任务), it takes the place that
  covers least of what is read there, which is the bottom of the screen: not the client's brief or the goal (v1.4
  review P3-16; decided once per step, tab and screen size, so it does not move while the panel scrolls). It avoids its target, and the 零件栏 and the toolbar as
  long as any place is clear of them (first with 12 px of air around the target and the pins of a wiring step, then
  with 3 px; only when there is no such place it lies on the tools, as little as can be). Two cases share the
  target's box: the 网表 panel that fills its tab on a phone (the bubble lies on the panel's lower part) and a docked
  真值表 (below). Among the free places it avoids, in this order, parts on the board, the 任务 column (brief and goal
  count double, the 真值表 once, star goals less), the 网表 column, and the board when the canvas has an empty band.
  **Docking** (class `dock`, up to 640 px wide; decided once per step): when no place is clear of a DOM target (a
  真值表 on a phone on its side) the bubble sits at the top edge of the box the target scrolls in and the box is
  scrolled so the table starts right under it (the bottom edge when that shows more of the table); when every free
  place lies on the brief or the goal (a 真值表 step on a phone held upright) it docks at the edge that shows more of
  the table and then hides less of the 任务 column (in practice under the table, on the star goals), unless that is
  no better. If the table still does not fit beside the docked bubble, the bubble becomes one flat bar (class
  `slim`, windows at least 600 px wide) and then the rows of the 真值表 get lower for that step (class `tut-dense` on
  the `truth` section, row height `--tut-row`, 24 to 30 px: a row is tapped on that step), so all rows are on screen;
  both go when the step ends. When only the window's height changes while the bubble is docked at the 真值表 (a
  browser bar), the row height is worked out again for the new height and the panel is not scrolled (v1.1 f5). Eight
  24 px rows need a window about 358 px tall; in a lower one the rows stay 24 px and the table scrolls in its panel.
  The bubble's buttons are 40 px tall on upright phones (also 360×640) and 34 px on a phone on its side and on
  the narrowest short phones (under 340 px wide and up to 700 px tall: 320×568), where 40 px would put the bubble
  on the toolbar.
  While a run plays (`S.running`) the layer has class `tut-run` (hidden, no clicks) and the editor's highlight of a
  canvas target is off (`setHighlight(null)`); both are back when the run ends and the step goes on, and a bubble
  button that had the keyboard focus gets it back.
  f6 G7: (a) when a step is done, the steps that the circuit already satisfies are passed in one go (`tutAdvance`):
  a 网表 line that places a part and its wires lands on the first step still to do after one 0.45 s pause, not one
  pause per step. The check runs after every circuit change, 网表 sync included (`onCircuitChanged` → `tutSync`).
  (b) The bubble has places in line with one edge of its target among its candidates; a place from which the arrow
  cannot point into the target counts as 150 px further away, and an arrow that still cannot point into the target
  is not shown (`tutAims`; the ring or the editor's highlight marks the target). A `comp:` target is avoided with
  14 px around its box (its pins). On a step that asks for a press on a 零件栏 button the level's own parts weigh
  as little as on a reading step, so the bubble sits right under the button. (c) While the bubble covers the end of
  the 任务 panel's scrolling box, the box has that much extra room after its last row (`--tut-pad`, `tutPadInfo`),
  so the 星级 rows can be scrolled clear of it.
- **Part tooltip and toasts next to a bubble** (ui.js `PartTip.show`, `placeToast`): the tooltip takes the first side
  of its anchor (below, above, right, left, or slid along that side) that keeps clear of the tutorial bubble; when
  none is clear it goes just past the bubble's far edge, nearest to the anchor and not on the anchor (it is never
  held back: NAND 当量 and 延迟 can be read on every step); only when even that has no room, the old place. Deletions use a 44 px row below the visible canvas (`toast-delete`) with a five-second undo. Other notices on the level
  screen sit in the canvas area at the lowest place that is clear of the status chips (`live-chip`, `run-chip`,
  `goal-chip`) and of the tutorial bubble, and move when the bubble moves. They stay clear of the toolbar.
- **Portraits** (`src/portraits.js`, `SPICE.Portraits`): `portrait(who)` → SVG string (`''` when none; keys
  `delta xiaofu rewop latot order`), `titleArt()` → the title-screen SVG; `titleArt({ figure: false })` → its backdrop
  alone (`data-portrait="title-backdrop"`), `titleArt({ backdrop: false })` → Δ alone (`data-portrait="title-figure"`,
  the reference picture of the art pack). ui.js calls these, after asking the art pack (§12).
- New CSS goes in `src/styles/<feature>.css`; new browser checks in `tests/e2e-<feature>.js` (standalone Playwright
  scripts like tests/e2e.js); edit tests/e2e.js only where an existing check no longer matches the new behaviour.

## 12. Built-in pictures — `art/<slot>.<ext>` (v1.1 art pack; file-only from v1.2, `src/artpack.js`, `SPICE.ArtPack`)

The portraits are picture files in `art/`, inlined by the build. The procedural inline SVG of `src/portraits.js` (the
art of v1.0) is the fallback. Six **slots**:

| Slot | Shows | Shape of the picture |
| --- | --- | --- |
| `delta` `rewop` | the dialogue portrait (168×168 CSS px; 96×96 on phones) | square, head and shoulders; Δ faces right, Rewop left |
| `xiaofu` `latot` | the dialogue portrait, and the 56×56 任务 face on the levels whose client is 小伏 or 「Latot 档案」 | square, head and shoulders, facing left |
| `order` | the 任务 face of clients that are not characters | square |
| `title` | the figure on the title screen (box up to 440 px wide, 240 px on phones, 320:380) | portrait, about 4:5, Δ facing left |

Where a slot shows is data in artpack.js (`DIALOGUE_SLOTS` = delta xiaofu rewop latot, `TASK_SLOTS` = xiaofu latot
order): Δ and Rewop are never a level's client. The table of `art/README.md` follows it, and `tests/artpack.test.js`
checks both against the levels' clients and the speakers of `text/story.zh-CN.json`.

**v1.2: the files are the only source of pictures.** Per slot: `art/<slot>.<ext>` of the build (`SPICE.ART`) → the
drawing of portraits.js (no file, or the browser cannot show the picture). There is no import, mirror switch, restore
or export in the game, and no picture is read from the browser's storage. The owner's route is files only: give
`art/PROMPT-portraits.md` to an image model, put the result at `art/<slot>.<ext>` (one file per slot), name the slot in
`art/mirror.txt` if it faces the wrong way, `node build.js`. What v1.1 stored (`localStorage['spice.art.v1']`, and its
probe key `spice.art.probe`) is never read; `SPICE.ArtPack.dropStored()`, called by `UI.start()`, removes it without a
message. The save `spice.save.v1` is another key and is not touched. With no slot file in the build nothing of this
section is on the page: ui.js draws the inline SVG.

**How a picture is shown.** Always through `<img src="data:…;base64,…">` (and the same URL as a CSS `url()` for a
mask); never inlined, so an SVG file cannot run script, handle events or load anything. Markup (built by artpack.js):
`<span class="ap-art ap-<slot>" data-art="<slot>" data-art-src="build" style="--ap-src:url('…')"><span class="ap-pic [ap-flip] [pt-holo]"><img class="ap-img" …>[<span class="ap-lines">]</span>[<span class="ap-hud">…]</span>`;
the title: `<span class="ap-title" data-art="title" data-art-src="build">` + `Portraits.titleArt({ figure: false })` +
`<span class="ap-title-fig delta-idle"><img class="ap-img [ap-flip]" …></span></span>`.
- Fit: `object-fit: contain`, `object-position: 50% 100%`. A picture is never distorted and never cropped; one that
  does not have the box's shape stands on the bottom edge.
- Mirror: `.ap-flip` (`scaleX(-1)`) on the slots that `art/mirror.txt` names (`SPICE.ART_FLIP = { <slot>: true }`); the
  scanlines drawn on the picture turn with it. The drawing of portraits.js is never mirrored. The shipped `mirror.txt`
  names `delta`: the v1.2 picture faces left, and Δ's portrait must face the dialogue text.
- What the game adds: the dialogue box's drop shadow and the talk bob (`.dlg-portrait.talk .ap-art`); over `rewop`
  scanlines, four viewfinder corners and a blinking REC dot (`.ap-lines`, `.ap-hud`, `.ap-rec.pt-rec`); over `latot` a
  green tint (a CSS filter on the image), scanlines and the flicker `pt-holo`. The scanlines are masked by the picture
  itself, so a transparent background stays clear; on the 56 px 任务 face they are drawn at 55% so that the face stays
  readable. The title figure stands in front of the built-in backdrop (the Δ of traces, the charges, the `.bolt` arcs,
  which keep flashing), and breathes (`.delta-idle`); it is shown whole, down to the bottom edge of its box, with no
  fade (only the built-in figure fades out at its own bottom). Reduced motion stops all of it (the global rule in
  style.css).

**API** (`SPICE.ArtPack`; Node-safe: the DOM is only touched by `pictureFailed` and `watchPictures`, the storage only by
`dropStored`):
- `SLOTS`, `SLOT_LABEL`, `STORE_KEY` (`'spice.art.v1'`, kept only so that it can be removed), `EXT_MIME`,
  `DIALOGUE_SLOTS`, `TASK_SLOTS`.
- `slotOf(fileName)` → slot or `null`: the file's stem is a slot name, in any case. `extOf(fileName)`.
- `sniff(bytes)` → `'png' | 'jpeg' | 'webp' | 'gif' | 'avif' | 'svg' | null` (by content, not by name);
  `looksLikeSvg(text)`; `isArtUrl(url)` (a base64 `data:` URL of a PNG, JPEG, WebP or SVG picture).
- `resolve(slot)` → `{ slot, source: 'build' | 'builtin', url, flip }`.
- `portraitHtml(who)` / `titleHtml()` → the markup above, or `''` for the built-in drawing (ui.js `portrait()` and
  `deltaArt()` ask these first); `pictureHtml(slot, { url, flip })`.
- `deadSlots()`, `onDead(fn)`, `pictureFailed(img)`, `watchPictures(document)`, `reload()` (below); `dropStored()`.
- v1.2 removed everything the 立绘 section used: `set`, `setMany`, `setFlip`, `clear`, `clearAll`, `importedSlots`,
  `persisted`, `broken`, `canStore`, `normalize`, `fileArt`, `budgetOf`, `stepSizes`, `limitOf`, `fitInside`, `refusal`,
  `svgUrl`, `currentHtml`, `promptText`, `standaloneSvg`, `crc32`, `zip`, `referenceZip`, `mountSettings`, and
  `Portraits.titleArt({ backdrop: false })` (the reference picture of the export).

**A picture that cannot be shown** (a format this browser does not read, a file in `art/` that only looks like a
picture) does not leave a broken image, on the title, in the 任务 face or on any line of a dialogue.
`pictureFailed(img)` handles one failed `<img class="ap-img">`: when the slot still resolves to that very picture
(same URL) the picture is dead for the session (`deadSlots()`); `resolve` answers `builtin` from then on; every copy in
the document is replaced where it stands by the drawing of portraits.js; and each `onDead(fn)` listener is called with
the slot (`onDead` returns a function that removes the listener). It is called from one capturing `error` listener
on the document (`watchPictures`), and by ui.js from an `error` listener on each `<img>` of the portraits the
dialogue keeps (`faceNodes`), because those wait outside the document while somebody else speaks. ui.js listens with
`artDied(slot)`: it drops the kept portrait of that slot and redraws it if it is the one on screen. Independently,
`showFace` compares the key of the kept nodes (`artKey`: source and URL from `resolve`) with the present one before
putting them back, so a kept portrait is never shown for a slot that resolves to something else by now. A dead
picture stays dead until the page is loaded again (`reload()` forgets it: tests). A picture is only found to be
unshowable when it is first drawn.

**Build** (`build.js`, `artData(dir)` → `{ art, flip, notes }`): every file `art/<slot>.<ext>` (`png webp jpg jpeg svg`,
any case) is inlined as a base64 `data:` URL in `SPICE.ART` (as it is: the build does not resize; a file over 1 MB is
noted). `art/README.md`, `art/PROMPT-portraits.md`, `art/mirror.txt`, dot files and every folder (`art/reference/`: the
drawings of v1.0 as PNG and SVG, for a model that writes SVG) are not slot files; any other file is noted and left
out, readable or not (the name is looked at first). `art/mirror.txt` (optional, UTF-8): slot names separated by
blanks, commas or line breaks, `#` starts a comment; each named slot that has a picture goes into `SPICE.ART_FLIP`, a
named slot without a picture is noted. The build stops when a slot has two files, when a slot file's bytes are not
what its extension says, when a slot file cannot be read (a dangling link), when `art/mirror.txt` names something that
is no slot, or when it is not UTF-8; `node build.js` then prints one line, `build stopped: …`, and exits with 1. The
redraw prompt is not inlined. v1.2 ships six 1024 px WebP pictures (delta, xiaofu, rewop, latot, order 1024×1024;
title 1024×1280; 1.37 MB together), which made the v1.2 offline build about 2.5 MB.

## 13. Side levels (支线练习关, v1.2)

**Why (the player's words, 2026-12-24):** 「前面的关卡难度跳跃有点大，在每一个新的元器件获取之后，设置几个支线关卡，
让玩家能够练习并熟悉各个元器件，特别是新的元器件的效果和用法。」 Each main level unlocks two optional exercises that practise the skill it teaches.
`mos-3` and `gate-5` each unlock three. Side levels have stars, unlock nothing and never block the main path.

**Practice by home level**

| Part | Home level | Side ids | Group |
|---|---|---|---|
| Wiring, branches and crossings | mos-1 | mos-1s1, mos-1s2 | mos |
| NMOS | mos-2 (first teaches it) | mos-2s1, mos-2s2 | mos |
| PMOS, R | mos-3 (teaches PMOS, unlocks R) | mos-3s1, mos-3s2, mos-3s3 | mos |
| CMOS pair | mos-4 | mos-4s1, mos-4s2 | mos |
| NAND | mos-5 (unlocks NAND) | mos-5s1, mos-5s2 | mos |
| NOT, AND, OR, NOR | gate-1, gate-2, gate-3, gate-4 | gate-<n>s1, gate-<n>s2 | gate-a |
| XOR, XNOR, MUX, MAJ | gate-5, gate-6, gate-7, gate-8 | gate-<n>s1, gate-<n>s2; gate-5s3 | gate-b |
| HA, FA | add-1, add-2 | add-1s1, add-1s2, add-2s1, add-2s2 | add |
| Carry propagation and counting | add-3 | add-3s1, add-3s2 | add |
| ADD4, SUB4, CMP4, MUL2 (v1.4) | alu-1, alu-2, alu-3, alu-4 | alu-<n>s1, alu-<n>s2 | alu |
| Shift and add | alu-5 | alu-5s1, alu-5s2 | alu |
| ALU1, ALU4 (v1.4) | alu-6, alu-7 | alu-6s1, alu-6s2, alu-7s1, alu-7s2 | alu |
| Latches, registers and memory | seq-1…7 | s1, s2 each (14) | seq |
| DC sweeps and loads | can-1…6 | s1, s2 each (12) | can |
| Transients and clocks | spi-1…5 | s1, s2 each (10) | spi |
| Bus wiring and assembly | cpu-1…7 | s1, s2 each (14) | cpu |
| Interfaces, state machines, benches and records | vhdl-1…4 | s1, s2 each (8) | vhdl |
| LUTs, slices and storm control | fpga-1…4 | s1, s2 each (8) | fpga |
| Pipelining, memory and scheduling | mc-1…4 | s1, s2 each (8) | mc |
| Pages, system calls, graphics and task scheduling | mod-1…5 | s1, s2 each (10) | mod |

The 65 main levels and 132 optional side levels share the same save format. Each side level offers
exactly three hints. The player never gets an answer, a copy button or a solution insertion action.
The engine uses `solution` internally to check feasibility, scoring and netlist round trips. The
last pair under `mod-5` is optional even after the epilogue.

**Level data.** A side level is a normal level file `src/levels/<id>.js` (§6) with these fields set:
- `id: '<home>s<n>'` (n = 1, 2, 3), `tier`: the home's tier, `side: n`, `parent: '<home>'`,
  `num: <home num> + n / 10` (so the existing sort puts it right after its home), `unlocks: null`.
- `mode` as fits the practice (a NAND side level under mos-5 may be `mode: 'gate'`).
- `palette`: only parts the player owns by then (the home's palette plus the home's `unlocks`), and only what
  the practice needs plus at most one distractor. Combinational truth tables have at most 4 inputs (16 rows).
  Clocked traces, analog sweeps, bus boards and stage work use their own test formats.
- Everything §6 asks of a level: `goal`, `inputs/outputs`, `layout` (switches follow the 真值表 columns),
  `tests`, `solution` (the 3-star reference), `wrong` (≥ 2, each must fail), 3 `hints`, optional `tutorial`
  (short; s1 may guide), no `dialogueBefore/After`.
- **Practice shape.** s1 "meet the part": shows the new part's effect and the plain way to use it, nearly
  hand-held (the player should pass in under a minute). s2 (and s3): use the part in a small new combination,
  a step up, bridging toward the next main level's difficulty.
- **No spoilers.** A side level must not have, print or hint at the function or the 3-star circuit of any later
  main level that the same palette could build (read every main level file first). Its hints obey §6 (last-hint
  standard with a `tests/steps/<group>.js` entry; or an exception with a reason, only for an s1 where nothing is
  left to choose).
- **Text** (client, brief, fact) lives in the text pack, not in the level file: `levels.<id>` = `{ client, brief,
  fact, keep? }`, no `before`/`after` (side levels play no dialogue scenes). client: a cast member or a short
  street client; brief: 1–3 short sentences, in the story's voice, that make the practice a small job; fact:
  optional real-history or how-it-works note (empty string allowed for side levels). All §6/§10 text rules apply
  (glossary, full-width punctuation, no screen-position words, 「」/“” use, spacing around =).

**Runtime (programmer).** `SPICE.LEVELS` holds main and side levels (sorted: tier, num). Add `SPICE.MAIN_LEVELS`
(main only, play order) and `SPICE.sideLevelsOf(id)`. Every notion of "next level", "previous level", progress,
the end card's main level count, tier progress, transitions to the next level and the after-scene logic uses main
levels only. A side level is open once its parent is passed. Level select shows each home's side levels under
it (small nodes, with stars; locked ones dim). The home's result card offers the practice (for example
「练习新零件（2 关）」 in or under the 新零件 block) without crowding the card on phones; a side level's result
card goes 下一关 → the next side level of the same home, else the main level after the home. The end card adds a
side count (支线 a / b). Old v1.1 saves load unchanged. Text pack: level ids come from the built-in file (no fixed
list of 16); side entries take `client`, `brief`, `fact`, `keep`; `before`/`after` on a side level is a warning
(ignored); a complete file must have every side id; play order is the sorted `SPICE.LEVELS` order. There is no
import in the game (§10): side text, like all text, comes from the files at build time. A pack with the 65 main
levels only (a rewrite made from `text/story.zh-CN.json` alone) still checks and merges with
`tools/check-text.js`; the side levels keep the text of their `text/side-*.json`.

**Tests.** `tests/hints-steps.test.js` also reads `tests/steps/*.js` (each exports `{ STEPS, EXCEPTIONS }`).
`tests/levels.test.js` rules apply to every level (main and side). e2e suites that walk the main path use
`MAIN_LEVELS`; per-level checks (goal chip, hints, last rows) cover side levels too.

**Runtime as built (v12-core; details in `docs/NOTES-v12-core.md`).**
- `src/levels.js`: `SPICE.MAIN_LEVELS`, `SPICE.sideLevelsOf(id)`. A level is a side level when it has `side` or
  `parent`. The assembler throws (and `build.js`, which assembles the data in a vm before writing, stops) when a
  side level's parent is missing or is a side level, `side` is not a whole number 1–9, `id !== parent + 's' + side`,
  the tier is not the parent's, `num !== parent.num + side / 10`, `unlocks` is not null, the level file carries
  dialogue, or a main level's id ends in `s<n>`. A side level gets `client`, `brief`, `fact` (`''` when absent) from
  the text; `dialogueBefore` / `dialogueAfter` are always `[]`.
- Text: `text/side-<group>.json` (§10). No `before` / `after`.
- Level list: side nodes (`level-<id>`, class `side-btn`) in a column under their home's chip, each a button: tag
  「支线 n」, title, stars or a padlock; locked ones are disabled, dashed and dim. Header: `★ a / b` is the main
  path's, `side-total` 「支线 ★ a / b」 the side levels'. Tier stars, the closing note and 「通关小结」 go by the main path.
- Level header and result card: 「<tier> 02 · 支线 1」 (`levelNo`); the 「新」 mark in the 零件栏 is the home's `unlocks`.
- The home's result card: a block `result-practice` 「支线练习（n 关）」 after the 新零件 block, with a link `practice`
  (「去练习」; 「接着练习」 when some are passed; 「再玩一遍」 when all are) to the first side level not yet passed. It is a
  block, not a third button: the row keeps 再优化一次 and 下一关, and the cue names at most two blocks (「还有：新零件、
  支线练习等」). The wording is neutral on purpose: the block under mos-2 shows 新零件 PMOS while its side levels
  practise NMOS. The link plays the scenes that 下一关 would play after the home (its after-dialogue, and the tier's
  closing when the home ends a tier), then opens the side level.
- A side level: no scene of any kind (no prologue, tier scene, before / after, and it does not trigger the home's
  missed after-scene: that stays for the next main level). Its tutorial, hints, saved board and stars work as on any
  level. Its result card: 下一关 → the next side level of the same home, else the main level after the home (完成 →
  the level list when there is none); no 新零件 block, no 支线练习 block, 历史档案 only with a fact; no transition. A card
  with no block still has the cue `result-more` when it is cut on a small screen (「还有更多」).
- On entering an open, unfinished side level, `resumeSide` stores its id. The title's 「继续游戏」 resumes that level
  and `continue-main` follows the main path. Completing the exercise or entering a main level clears that preference.
  Ignore a missing, locked or finished target. Other saved exercises remain available in level select.
  The main path controls `?level=`, the ending and the end card (「65 关全部通过」, ★ a / 195), with `end-side` for side totals.
- `tests/e2e-progress.js` covers fast exits, drafts, error messages, resuming a side level, clearing or recovering progress and score comparisons.
- Tests: `tests/e2e-side.js` (the game's side levels, or the fixture build when it has none; `--fixtures` forces the
  fixtures), `tests/steps/*.js` merged by `tests/hints-steps.test.js`, and
  `NODE_OPTIONS="--require ./tests/fixtures/side-preload.js" node --test tests/` runs the unit tests with the fixture
  side levels in place. Every e2e suite takes `SPICE_DIST=dist/SPICE-fixtures.html`.

**v1.3 layout fixes (branch v13-fix-ui; details in `docs/NOTES-v13-fix-ui.md`).**
- Level header: the crumb is two pieces, `.crumb-no` (「晶体管 02 · 支线 1」, key `ui.level.crumb`) and `.crumb-client`
  (testid `crumb-client`, 「委托：…」, key `ui.level.client`). The client wraps below a long number.
  At narrow widths the tier and practice number can also wrap, leaving the title and corner controls clear.
- Netlist: the first comment line of a side level reads 「<层级> 02 · 支线 1 · <关名>」 (`ui.level.sideNo`), like the
  header on circuit puzzles. `.SUBCKT` keeps the id (`GATE7S1`). Workbenches show the engine's own listing.
- Tutorial bubble: it does not lie on the canvas 目标 chip (the chip counts like the goal of the 任务 panel), and it keeps
  off the open hint card; where no place is clear of the card (a phone on its side) the bubble, ring and arrow are
  hidden (class `tut-yield` on the layer) until the card closes.
- Level list on narrow screens: `.select-screen.scrolled::before` is a solid strip behind the three corner buttons
  once the list has moved.
- Editor: a part dropped, moved or loaded keeps `IO_GAP` clear of a power rail and its printed name (`RAIL_KEEP`),
  as it does of a switch or a lamp. The touch drop still rides 44 px above the finger (`PalDrag.LIFT_TOUCH`).
- Tests: `tests/e2e-v13-ui.js` (the fixes above), `tests/e2e-lastrow.js` (no one or two characters alone on the last
  row of tutorial bubbles, briefs, 历史档案, the 支线练习 block and the end card; zh-CN, 390×844 and 1440×900).

## 14. Languages (v1.3) — `SPICE.I18N` (src/i18n.js), `text/i18n/<lang>.json`, `tools/i18n.js`

The game is written in Simplified Chinese. Every other language is a file of translations by key, laid over the
Chinese text; what a file does not translate shows in Chinese, one string at a time. The player picks a language in
设置; nobody changes a text in the game (the owner edits files and runs `node build.js`).

**Where the Chinese lives (unchanged):** level files (`src/levels/`), `text/story.zh-CN.json`, `text/side-*.json`,
the part library of logic.js. New: every string of the interface and of the logic's messages is an entry of
`src/i18n/zh-CN.js` (`SPICE.I18N_ZH`, key → Chinese); `ui.js`, `editor.js` and `logic.js` (v1.6: and `solver.js`,
`analog.js`, `paper.js`, `ui-analog.js`) hold no Chinese text (only the regular expressions that read it, and the names
and texts of the parts in `LIB`). A test keeps it so (`tests/i18n.test.js`).

**Keys.** Stable names, never positions in a file:

| Keys | Text |
| --- | --- |
| `ui.*`, `manual.*`, `editor.*` | interface (ui.js, editor.js), from the table |
| `logic.*`, `net.*`, `sim.*`, `run.*`, `netlist.*`, `list.*` | messages of logic.js and (v1.6) analog.js (netlist errors, simulation, test rows; `sim.analog.*`, `run.analog.*`: a board in volts and its lines; `logic.card.*`: the numbers of a part card), the comment lines of the generated netlist, separators |
| `char.<who>.name|title`, `tier.<id>.name|era|blurb` | story.js data |
| `part.<TYPE>.name|tip` | `SPICE.LIB[TYPE].name|desc`; v1.6 `part.<TYPE>.tipAnalog`: `LIB[TYPE].analog.desc` (R, NMOS, PMOS on an analog level) |
| `level.<id>.title|client|brief|goal|fact`, `level.<id>.hints.<n>`, `level.<id>.tutorial.<n>` | level data (n from 1); v1.6, analog levels: `level.<id>.loadName|sweepLabel` |
| `story.<scene>.<n>` | a dialogue line; scene = `prologue`, `epilogue`, `tier.<id>.intro|outro`, `<levelId>.before|after` |

`I18N.entries(SPICE)` lists them all in the game's order (table first, then the data); an empty string is no entry.

**Placeholders and marks.** `{name}` is replaced from `params`. `{n?one:# star|other:# stars}` picks a plural form
with `Intl.PluralRules` of the language (`#` = the number; `other` is required). `{cn}` is a count in Chinese words
(两, 三…): a string of another language gets the digit (`params.n`), 繁體 gets 兩. `[Tab]` is drawn as a key cap and
`<b>…</b>` as bold by ui.js `rich()`; nothing else in a string is markup (strings are set as text).

**Stale detection.** In the exported source and in a translation file a key carries a mark: `key#<first 6 hex of
sha1(Chinese text)>`. A translation is used when its mark is the mark of the current Chinese text (or it has no
mark: trusted, for hand-written files). A list key (`….<n>`) whose mark fits a sibling index is moved there (a line
was inserted or removed before it). Everything else is out of date: not used (Chinese shows), reported, and kept in
the file under its old mark until it is redone. Unknown keys are ignored with a warning.

**Files.**

- `text/i18n/<lang>.json`: `{ "format": "spice-i18n", "version": 1, "lang": "ja", "name": "日本語", "glossary": { zh: translation }, "strings": { "key#mark": "text" } }`.
  The file's name is the language id (BCP 47: `en`, `ja`, `zh-TW`, `pt-BR`); `zh-CN.json`, `source.*` and
  subfolders are not languages. `name` is optional for the preset languages (`I18N.NAMES`). `glossary` is for the
  next translation round; the game does not read it.
- `text/i18n/source.zh-CN.json` (`format: "spice-i18n-source"`): every string as `"key#mark": { zh, where, who?, max?, note? }`
  — where it shows, who says it, a width hint (CJK = 2, Latin = 1), a note for the translator (`tools/i18n-context.js`).
  `text/i18n/parts/source.zh-CN.part-<i>of<n>.json`: the same, cut at scene and level boundaries (about 8000
  Chinese characters a part). Both are generated; a unit test fails when they are not what `export` writes now.
- `text/i18n/todo/` (git-ignored): what one language still lacks (`export --lang`).
- `text/i18n/PROMPT-translate.md`: the prompt for the translating model; `text/i18n/README.md`: the owner's steps.

**Tool** (`node tools/i18n.js …`): `export [--parts N] [--max-chars N]`; `export --lang <id> [--all]`;
`check <files…>` (one answer in one or more files; reads JSON inside code fences and text; exit 1 on errors);
`merge <files…> [--lang id] [--out file]` (check, then write `text/i18n/<lang>.json` over what it holds; writes
nothing on errors); `status`; `--dir <folder>` for another folder (tests). Messages are Chinese sentences that say
which key and what to do.

Errors (the file is not used; the build stops): not JSON, wrong shape, `lang` missing/invalid/`zh-CN`/not the
file's name, a value that is not a string, a placeholder missing / unknown / malformed plural, a technical token
(part type, pin, signal name of the level) missing in a goal, hint, tutorial step, part tip or logic message.
Warnings (used; the build goes on): unknown key, out-of-date key, key cap or `<b>` lost, a line break or Markdown
added, a lost Latin word or number elsewhere, a 「」 reference that is not the translation the file gives that
label, longer than `max`, Chinese characters in a language that has none, glossary term translated two ways.

**Build.** `build.js` `i18nPacks(game, opts)` reads every `text/i18n/<lang>.json` through the same checker, prints one
line per language (used / missing / out of date / warnings) and inlines `SPICE.I18N_PACKS = { <lang>: { name, strings } }`
(fresh strings only, keys without marks) before `i18n.js`. Errors stop the build with the file's name.
`build({ i18nDir, out })`: another folder and output (tests). No file → Chinese only, and 设置 says so.

**Runtime** (`SPICE.I18N`; no DOM at load; under Node the language is Chinese unless a test sets one):

```js
I18N.lang                      // 'zh-CN' | a pack's id | 'xx-pseudo'
I18N.t(key, params)            // the string in the language, else Chinese; an unknown key returns the key (and warns once)
I18N.format(str, params, lang) // placeholders and plural forms
I18N.languages()               // [{ id, name }]: zh-CN first, then the packs in the preset order; names in their own language
I18N.pick(navigator.languages) // exact id, then zh-TW/HK/MO/Hant → zh-TW (else zh-CN; any zh → zh-CN), then the primary subtag; else zh-CN
I18N.init({ query, languages })// ?lang=<id> → localStorage 'spice.lang.v1' → pick(languages) → zh-CN; saves nothing
I18N.setLang(id, { save })     // sets the language and writes it into the game's data (below); save: the player's choice
I18N.localize()                // LEVELS, TIERS, CHARACTERS, STORY, LIB texts ← the language, in place
I18N.entries(S) / zh(key) / has(key) / pseudo(str) / unspaced() / dense() / htmlLang()
```

- Data strings are **written into the game's data in place** (`LEVELS[i].title`, `STORY.prologue[i].text`,
  `LIB.NAND.name` …) from the Chinese captured at the first call, so every reader of the data shows the language
  without knowing about it. Code that compares a data text with a Chinese constant must use `I18N.zh(key)`
  (ui.js matches a level's client to a character by the Chinese name).
- A string that falls back to Chinese is formatted as Chinese.
- Not translated, in every language: the netlist panel's code, part types (NAND, NMOS…), pin and signal names,
  0 / 1 / Z / X, key names; v1.6: numbers with their units (4.7 kΩ, 12 mA, 25 µm) and the marks of the 打印纸. The comment lines of the netlist are (`netlist.*`).
- ui.js: `start()` calls `I18N.init`; `applyDocLang()` sets `<html lang>`, `data-lang`, `document.title` and the
  CSS variable `--t-boss`; `setLanguage(id)` (the picker; `debug.setLanguage`) switches without a reload: the
  screen is built again where it stands — a level keeps its board, switches, hints, tutorial step, an open result
  card, hint card, 设置, 游戏说明, 剧情回顾; a dialogue goes on at its line. `debug.state().lang`.
- 设置 → 语言 (`settings-lang-sec`, first section): a `<select data-testid="settings-lang">` of native names; with
  one language a line says the others are being translated. The label carries the word "Language" in Latin
  letters so a player in the wrong language finds it.
- `?lang=<id>` picks a language for this page without saving it (tests, a link for a translator).

**Pseudo language** `xx-pseudo` (`?lang=xx-pseudo`, never in the picker): every Chinese character becomes 3 to 5
accented Latin letters (short labels grow the most), Chinese punctuation its Latin form; placeholders, marks and
Latin tokens stay. Text that still shows Chinese is not keyed; a box that overflows is too small for a real language.

**Layout and fonts** (`src/styles/i18n.css`, by `html:lang()`): a system font stack per script (no font files:
Latin/Cyrillic/Vietnamese/Turkish system-ui…, 繁體 PingFang TC / JhengHei / Noto Sans TC, 日本語 Hiragino / Yu
Gothic / Meiryo / Noto Sans JP, 한국어 Apple SD Gothic Neo / Malgun / Noto Sans KR, ไทย Leelawadee / Thonburi /
Noto Sans Thai, हिन्दी Nirmala / Kohinoor / Noto Sans Devanagari); taller lines for Thai and Devanagari;
`overflow-wrap:break-word` and `hyphens:auto` for languages written in words, `word-break:keep-all` for Korean;
outside Chinese a button's label may take a second row, a side level's name two rows, the title's foot line follows
the buttons. Rules made for Chinese typography apply to Chinese (and Japanese) only: the dialogue's last-row rule
(`fitLastRow`, `I18N.unspaced()`), the typewriter's pace per character (`I18N.dense()`), `tools/check-text.js`
(it checks the Chinese story text, never a translation). Right-to-left scripts are not laid out.

**Adding a string to the interface:** add `'<area>.<name>': '中文'` to `src/i18n/zh-CN.js`, use `tx('<area>.<name>', params)`
(ui.js), `tx` (editor.js) or `T` (logic.js); add a note or a width hint in `tools/i18n-context.js` when the place is
tight or the string has placeholders that need a word of explanation; run `node tools/i18n.js export`. Never build
a sentence from translated pieces: one key per sentence, placeholders for what varies.

**Tests:** `tests/i18n.test.js` (runtime, checker, export, round trip export → answer → check → merge → build → every
key resolves, files in sync), `tests/e2e-i18n.js` (picker, switch in place, fallback, persistence, browser
language, `<html lang>`, the pseudo language on every screen: no Chinese left, no overflow), sample
`tests/fixtures/i18n/en.json` (29 hand-made strings; not a translation).

## 15. Stages (v1.8 onward, cpu-5 to cpu-7 and tiers 9 to 12) — `SPICE.Stage` (src/stage.js), src/ui-stage.js

A level that is not a board of parts has `mode: 'stage', stage: '<kind>'`. Files of a kind, picked up by the build by their names:
`src/stages/<kind>-engine.js` (pure, Node and page), `src/stages/<kind>-view.js` (page), `src/styles/stage-<kind>.css`, `src/i18n/zh-CN/<tier>.js`
(`Object.assign(SPICE.I18N_ZH, { '<tier>.…': '…' })`). Optional strings of the frame: `<tier>.tab.main`, `<tier>.tab.net`, `<tier>.title.net`,
`<tier>.manual.1`, `.2` … (a section of 说明).

    SPICE.Stage.engine(kind, { empty(level) → work, judge(level, work) → { passed, stars, message, at, metrics: { size, speed }, rows: [{ ok, … }] },
      text(level, work), parse(level, text) → { work, errors: [{ line, message }] }, stars(level) → [{ label, limit, name? }], reached(level, work, name) })
    SPICE.Stage.view(kind, { mount(host, level, api) → { update(work), play(result, ms) → Promise, target(name) → Element or rect, resize(), destroy() },
      sheet(host, level, api) → { update(work, result | null) } })
    api = { get(), set(work, { merge }), t(key, vars), touch, size() → { w, h }, sound(name) }

- `work` is plain JSON; the save, 撤销 and the 网表 panel see it as the circuit `{ comps: [], wires: [], work }`.
- `set` is the only way to change it: history, saving, the text and `update` follow. `merge: 'x'`: a run of quick changes is one 撤销 step.
- `play` shows the verdict in about `ms` (≤ 1200; 0: at once); the frame waits at most ms + 400. An `update` during it means that the run was called off.
- A pass earns one star plus independent stars for `metrics.size` within `par.size` and `metrics.speed` within `par.speed`. par: `level.par` or the numbers of `level.solution`.
- A tutorial step's `target` is `run`, `netlist`, `truth` (the sheet), `hint` or a name for `target()`; `until: 'work:<name>'` asks `reached`.
- `重来` restores the level's starting work, including prefilled cards. Its undo offer sits in the toolbar while the board is visible, leaving controls on the stage usable. First-time guides follow undo and redo.
  A player who dismisses a guide stays out of it. The manual opens with the rules for the active workbench.
- On a short phone, a folded goal takes one row and expands on tap. The failure message uses the space above
  the controls. Keep the first failing item visible or scroll it into view. A pass can put the engine's
  `message` on the result card. mod-3 and mod-5 reserve up to 400 ms of the playback for the completed image.
- Test with `tests/workbenches.test.js`, `tests/e2e-workbenches.js`, `tests/e2e-tutorial-history.js`,
  `tests/e2e-stage.js` and the per-tier browser scripts. Use `SPICE.Stage.circuitOf(level.solution)`
  for a workbench reference. The browser tests include 390×664, 375×553 and 1366×650.

## 16. Tier 微处理器 (v1.8): bus wires and programs — `SPICE.isa`, `SPICE.bus`, `SPICE.asm`

Design, proofs and the reasons: `docs/DESIGN-v18-cpu.md`. cpu-1 … cpu-4 are gate levels with `bus: true`; cpu-5 … cpu-7 are stages
of the kind `asm` (§15). All of them run on the same engine: `SPICE.seq`, bit by bit.

| File | What |
| --- | --- |
| `src/isa.js` | `SPICE.isa`: the instruction set, assembler, listing, the edits of the card list, the interpreter. Pure |
| `src/bus.js` | `SPICE.bus`: the parts of the tier, bus pins, the netlist with buses, runner, live board, sentences. Pure |
| `src/editor-bus.js` | how a bus board is drawn and touched (the hooks in editor.js say `this._bus`) |
| `src/stages/asm-engine.js`, `asm-view.js`, `src/styles/stage-asm.css` | the program levels: `SPICE.asm`, the list with its cards and the machine beside it |
| `src/ui-program.js`, `src/styles/cpu.css` | `SPICE.UIProgram`: the machine walked beat by beat, tapes, 逐拍记录; the panels of cpu-1 … cpu-4 |
| `src/i18n/zh-CN/cpu.js` | every word of the tier |

### The instruction set
A word has 12 bits, `OP R N`, four each. OP: the highest bit says that the operand is the number N; the other three are the code.
R = D1 D0 S1 S0. N is a number or a line. A program is an array of at most 16 words; the word 0 does nothing.

| | OP | | | OP | | | OP |
|---|---|---|---|---|---|---|---|
| ADD Rd,Rs / Rd,#n | 0001 / 1001 | AND Rd,Rs / Rd,#n | 0101 / 1101 | IN Rd | 1000 with N = 0 |
| SUB Rd,Rs / Rd,#n | 0010 / 1010 | OR Rd,Rs / Rd,#n | 0110 / 1110 | JZ n | 0111 |
| MOV Rd,Rs / Rd,#n | 0100 / 1100 | OUT Rs / #n | 0011 / 1011 | JMP n | 1111 |

ADD, SUB, AND and OR set Z (the result is 0); the others leave it alone. IN waits for the tape. One instruction, one beat.
- `show(word)` → `'SUB R2,#1'`; `asm(text)` → words; `assemble(text)` → `{ words, errors: [{ line, kind, what }] }`; `source(words)` →
  text with labels that assembles back. Full-width signs, small letters, a missing `#`, Chinese labels and `;` remarks are read.
- `insert(words, i, word)`, `remove(words, i)`, `move(words, from, to)`, `put(words, i, word)`: jumps follow the card they point at. A card put in
  at the end, or the last one taken away, changes no jump. A 17th line → `null`.
- `run(words, tape, { limit, expect, loop })` → `{ beats: [what each beat did], outs, end, count, … }`: the interpreter. The tapes of a
  level run on the board, bit by bit; only the pairs of `every` run here (check.js proves that both say the same).

### Bus boards: `level.bus === true`
- `inputs` and `outputs` stay bits (`A3`, `A2`, …); `groups: [{ name, bits, split?, labels? }]` makes one field of four of them: board pin
  `IN:A` / `OUT:Y` with pin `P`. `split`: separate switches under one name (OP). `labels`: the words for its values.
- A bus pin (`D`, `Q`, `A`, `Y`, `N`, …) stands for four bit pins, one thick wire for four thin ones; thick joins only thick. In the
  circuit it is an ordinary wire: `{ a: { comp: 'XPC', pin: 'Q' }, b: { comp: 'XROM', pin: 'A' } }`. `SPICE.bus.expand` makes bits of it.
- Three-state parts (BUF4, TREG4) may share one wire. Nobody speaks: `Z`; two at once: a clash, the run fails and names them.
- `circuit.data = { XROM: [16 words] }`: what the player filled into a part of the level. `level.data`: what it holds at the start;
  `level.open: { XROM: [3] }`: the lines he may change.
- One of: `rows: [{ in: { OP, A, B }, out: { Y }, say }]` (combinations), `beats: [{ in, before?, after?, say }]` (a step = one whole beat: values
  before and after the edge, counted from 1 on the screen), `tapes: [{ name, tape, expect }]` (a program in the ROM runs; no table, the bar walks).
  `codes`: the table of codes of cpu-1. `regs`: registers that are checked at the end. `par` is written down; check.js proves it.
- Netlist: `XROM LINE[3:0] OP3 … N[3:0] ROM`, its content in a `+ DATA=X$…$` line, a wire between fixed nodes `V1 D[3:0] N[3:0] DC 0`.
- logic.js hands `runLevel`, `simulate`, `toNetlist`, `parseNetlist` and `parOf` of such a level to `SPICE.bus` (results in the shapes of §3
  and §5; with tapes also `at` = `{ tape, beat }` and `message`, the sentence of the red card).
- New in `SPICE.LIB`: BUF4 DEC24 TREG4 SEL4 DEC PC ROM REG1 CTL RF EX (`tier8: true`). `partGeom(type, true)`: the chip with its bus pins.

### The editor
`new Editor(host, { readOnly: true })`: a board to look at, always seen whole, no pulses, `tapped` only. `setData(data)` / `getData()`: the ROM lines;
`setBits(on)`: thick wires read as bits or as a number; `Editor.busBoard(on)`: the geometry of a bus board in tests without a page.

### Program levels: `mode: 'stage', stage: 'asm'`
- Level: `palette` (names of instructions), `tapes: [{ name, tape, expect }]`, `every: { what, tapes }` (pairs that are only tried, so that a program
  made for the shown tapes fails), `pair: { say: '{a} × {b}' }`, `par: { size, speed }` (lines that say something; beats over all `tapes`), `solution` /
  `wrong[].work` = `asm(text)` (levels/_lib.js).
- `work = { rom: [words], src? }`; `src` is the typed text, kept while it says the same words. `SPICE.asm.board(level)` = the machine with these
  tapes, `circuitOf(work)` = its circuit: the machine of cpu-1 … cpu-4 with CTL, all of it on the board.
- Beyond §15 the view has `guideRoom(step | { toast: true })` → `{ ban, … }` (what a bubble or a toast must not cover) and uses `api.event(name)`
  (something the guide waits for).
- `data-fit` on `.asm`: `wide` (list and machine side by side), `tall` (phone: 改程序 / 看机器, `data-mode`), `low` (phone on its side).
- Assembly addresses begin at 0. Blank lines, comments and standalone labels have no instruction address.
  A parse error still identifies a physical source line. The card guide checks the opcode and operands.
  Tapping an instruction on a narrow screen shows what it does and keeps the selected line in view.

### Steps of the guide
`target`: `rom:XROM.3` (the twelve switches), `until`: `data:XROM.3` (line 3 is as in the reference), `work:line:2:SUB`, `work:word:4:JMP 1`, `stepped:4`.

### Test ids
Boards: `codes`, `rom-line-<k>`, `rom-switches`, `rom-bit-<0…11>`, `beat-reset`, `beat-step`, `beat-play`, `beat-say`, `beat-regs`, `beat-tape`, `tape-<k>`,
`trace`, `trace-row-<k>`. Programs: `asm-card-<name>`, `asm-line-<k>`, `asm-num-<k>` (breakpoint), `asm-mode-edit`, `asm-mode-run`, `asm-strip`,
`asm-d-R<k>`, `asm-s-R<k>`, `asm-less`, `asm-number`, `asm-more`, `asm-up`, `asm-down`, `asm-delete`, `asm-board`, `asm-count`.

### Proof
`node --test tests/cpu.test.js` (rules of the tier, every reference and every mistake through `runLevel`); `node tests/e2e-cpu.js [cpu-1 …]
[--size=desktop|phone] [--shots=<folder>]` (all seven levels built by hand, with mouse and with touch); `node tools/design-v18/check.js [n]` (the long
proof: pars by search, the board against the interpreter on random programs).
