> Note (round 2): auto-placement and 撤销 were reworked after this was written. See NOTES-fix2-logic.md, NOTES-fix2-ui.md and NOTES-verify.md.

# NOTES — logic agent (`src/logic.js`, `tests/logic.test.js`)

Choices made where the contract left room, plus observations for other modules.
Tests: `node --test tests/logic.test.js` (85 tests in 8 suites, all green; no dependency on levels.js).

## Circuit model

- **Default IO layout** (`levelFixedComps`): inputs at x=70 and outputs at x=930 spread evenly over
  y∈[120,480] **including both ends** (1 → 300; 2 → 120/480; 3 → 120/300/480; 4 → 120/240/360/480),
  so every default spot is on the 20-unit grid. `level.layout` overrides any fixed comp (also VDD/GND).
- Fixed comps carry `fixed: true`. `fullCircuit` adds `locked: true` to locked comps and locked wires.
  It drops a player comp whose id (case-insensitively) repeats a fixed/locked/earlier id, so
  pin keys never collide; `runLevel` reports such ids as structural errors.
- `nextWireId(playerCircuit, level?)` takes an **optional** level, so it also avoids locked wire ids.
  levels.js uses `lw1`/`lw2`, so the editor's one-argument call is safe.
- `autoPlace` scans the 20-unit grid in x∈[200,800], y∈[100,500] **nearest the board centre (500,300)
  first** (ties: smaller y, then smaller x), so a palette click drops the part where the player looks.
  If no spot is ≥ 90 from everything, it returns the roomiest spot. `type` is unused.
- `cloneCircuit(null)` → empty circuit. Wires with missing ends, unknown comps or a pin wired to itself
  are ignored by the simulator/netlist (never thrown on).

## Netlist (`toNetlist` / `parseNetlist`)

- Comp ordering = **natural id order** (X2 < X10), case-insensitive. `N<k>` and `NC<k>` have
  separate counters; generated names skip any IO name (an input called `N1` would not clash).
- IO name priority on a shared net: GND (`0`) > VDD (`vdd`) > inputs (level order) > outputs (level
  order). Zero-volt lines `V<k> <net> <other IO> DC 0 ; 导线` go **after** the component lines.
- `;` comments start in column 24 (the contract examples' column).
- Switch header: `VDD vdd 0 DC 5` only when `level.rails === true`; one `V<in>` line per input;
  `.MODEL` lines; then locked comps (`; 关卡自带`). Gate header: `.SUBCKT <ID> ins… outs…`, where ID =
  level id upper-cased without punctuation (`gate-5` → `GATE5`), then locked comps.
  Tier name comes from `SPICE.TIERS` (fallback 晶体管/门电路/半加器).
- Parser extras: `Vname n1 n2` with no value means 0 V; `key=value` tokens (e.g. `W=1u`) are ignored with
  a warning; `+` continuation lines are an error (one element per line); element names must match
  `[A-Za-z][A-Za-z0-9_]*`. Reserved names: locked ids, `VDD`, and `V<input>` in switch mode (the header
  sources). Using `vdd`/`0` in a level without rails gives a warning (they are plain nodes there).
- **Locked parts in text**: a locked pin sits on the net name the header showed. Those names are
  recomputed from `toNetlist(level, prevPlayerCircuit)`, so the body can wire into a locked part by
  that name. The header is read-only, so the player cannot disconnect a locked part by editing text.
- **Wire building**: player wires from `prevPlayerCircuit` that still join two pins of the same target
  net are **kept (same ids)**. Any remaining pins are star-wired from a root (gate mode: the driver; switch
  mode: the IO pin, else the first pin). So re-syncing an unchanged netlist never reshuffles the canvas.
  Matching comps keep `x,y` and any extra fields (e.g. a future `flip`).
- `parseNetlist` round trip is exact for comps and nets, **except** the case the contract defines
  away: in gate mode, a net that joins several undriven `in` pins prints as `0` and comes back unwired.
- Gate-mode two-driver errors give the name the player used and list the drivers:
  `网络 N1 被两个输出同时驱动（X1 的输出 Y、X2 的输出 Y）`, with the line of the later driver
  (or of the V line that joined two inputs).

## Simulation

- Gate mode: VDD/GND pins (if a gate level ever had rails) count as drivers. Values use **ternary
  evaluation**: an `X` input is tried both ways, so `NAND(X,0)=1`. When sweeps do not settle, the nets
  that keep flipping become `X` and that X spreads downstream. A conflict outranks oscillation as
  status. A gate input reading Z warns `X3 的输入 B 没有连接，按 0 处理` if the pin is alone, or
  `…没有接到信号源，按 0 处理` if it is wired only to other inputs or a lamp.
- Switch mode: transistors are updated **in id order (Gauss-Seidel)**, starting all off, until a full
  sweep changes nothing. If a sweep ends in a state seen before, the result is `oscillation`
  (also after 4·T+20 sweeps). In-order updates let bistable loops (latches) settle; odd rings still oscillate.
- **Deviation (more physical, no contract shape change):** a transistor gate on a net that directly holds
  an ideal source (VDD/GND/IN pin) reads that source's level even while a short makes its group `X`.
  Without this, "PMOS gate tied to GND + NMOS pulling down" flips the PMOS off/on forever and reports
  oscillation instead of the real short. Net *values* still follow the contract (every net of a
  shorted group reads `X`, listed in `shortNets`).
- A strong-X (shorted) group spreads both 0 and 1 through resistors (→ weak X beyond it).
- Short message names the fighting sources: `短路！电源和地被直接接通`, or
  `短路！输入 A（1）和地被直接接通`.
- `current` = **one hint per wire**, `{from, to}` = that wire's two end pins, oriented away from where
  the net's level comes from. Gate mode: from the driver. Switch mode: from source pins, then through
  conducting transistors (strong), then through resistors (weak). Undriven nets get no hint
  (the editor falls back to pin directions). This matches `editor.js _flowDir`, which looks up `a>b`.

## Level runner

- Structural errors: unknown/IO types, type not in palette, duplicate ids, ids that reuse a
  fixed/locked id, too many parts. Any error → `passed:false`, stars 0. Rows are still simulated, and
  `firstFail` reflects the rows only.
- Metrics are always computed (even on failure). `delay` includes locked gates on the path. The cycle
  check covers only comps that lie on some IN→OUT path, so an unused oscillator elsewhere does not null
  the delay. A direct IN→OUT wire has delay 0.
- Stars: if a level has no `solution` (`par` null), a pass gets ★★★. A player value of `null` (e.g.
  delay with no path) never beats a numeric par.
- `par` is memoised per `level.id` and recomputed if the level object or its `solution` object changes.
- Row messages: `输出 Y 应为 1，实际为 0`, `输出 Y 悬空：没有接到任何信号`,
  `输出 Y 是不确定值 X：上拉和下拉同时在拉它`; failing sims use `sim.message`: `短路！…`,
  `两个输出接在了一起：…`, `电路振荡，无法稳定：…` (the contract's wording, plus a short reason).
- `SPICE._logic` exposes internals (`analyse`, `gateDelay`, …) for tests/debugging only.

## Observations for other modules (not edited by me)

- **`npm test` / CONTRACT §9 `node --test tests/` fails on Node 22**: the directory argument is taken
  as a module path. `node --test tests/*.test.js` works (and does not pick up `scratch/`). The levels
  agent saw the same. `package.json` belongs to the lead.
- Locked parts whose pins are on internal (`N<k>`) nets get header names that depend on id ordering.
  Locked ids that sort first (`R0`, `X0`) keep those names stable while the player edits. The MVP's only
  locked parts (`R0` in mos-2/mos-3) sit on IO nets, so this does not matter yet.
- Checked against the real `src/levels.js`: all 16 reference solutions pass with ★★★, all wrong circuits
  fail, all 63 circuits round-trip through the netlist (except two that are meant to be invalid: mos-1 wrong #1
  uses NMOS outside the palette, gate-2 wrong #2 is a two-driver conflict). In Chromium via the UI debug hook
  (private build in `scratch/`), every level passes, and typing a netlist syncs to the canvas with
  line-numbered errors. Screenshot: `shots/logic-netlist-sync.png`.
