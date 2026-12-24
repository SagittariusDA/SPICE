> Note (round 2): auto-placement and 撤销 were reworked after this was written. See NOTES-fix2-logic.md, NOTES-fix2-ui.md and NOTES-verify.md.

# NOTES — fixes after the review round

## logic.js / levels.js fixer (src/logic.js, src/levels.js, tests/logic.test.js, tests/levels.test.js)

### Engine decisions (where the contract left room)

- **R1, locked pins in `parseNetlist`.** A locked pin that the level's own locked wires tie to a fixed
  pin (IN/OUT/VDD/GND) is named from the level alone (`analyse(level, fullCircuit(level, empty))`):
  mos-2 R0 = `vdd`/`Y`, mos-3 R0 = `Y`/`0`. Anything else the player joined to that node is a body
  line (V line or part) and can be deleted again. Only locked pins on internal nets still take the
  name the previous header showed. Limitation: no current level has such a pin. If one is added, a join
  made there can only be undone on the canvas.
- **R3.** Before parsing, each body line maps full-width ASCII (U+FF01–U+FF5E) and the ideographic space
  to half-width. So `；` and `＊` comments work, and so do full-width letters and digits.
- **R4 (gate mode, node 0 = unconnected).** A V line with node 0 at either end is ignored, with a
  warning on its line. A gate output written on node 0 gets a warning. Inputs on 0 stay silent, as the
  contract defines.
- **R5.** A forbidden type now gets the palette error before any node-count error (X, M and R lines).
  `V1 A Y DC` without a value says so, instead of "must be 0".
- **R6/R9, two-driver messages.** The count is written in Chinese plus a noun that fits the drivers:
  输入 (input switches only), 输出 (gate outputs only), or 信号源 (mixed). Example: `网络 A 被两个信号源同时驱动（输入 A、X1 的输出 Y）`.
  When a V line joined two driven nodes, the error goes on that V line:
  `V1 把节点 A 和 B 接在了一起，结果两个输入同时驱动它们（…）`. The contract's example wording
  `网络 N1 被两个输出同时驱动` is kept for gate outputs.
- **R7, switch mode.** After the normal relaxation settles, if a transistor gate floats (Z) on a net
  that a transistor or resistor could drive, the solver tries twice more. Those floating nets start at 0
  and then at 1, with charge storage. If either run fails to settle, the result is `oscillation`. This
  catches dangling ring oscillators and self-fed inverters that the all-off start never kicked. A
  floating gate nothing can drive is unchanged (warning only).
- **R8, gate mode.** After the all-zero sweeps settle, a ternary sweep runs from all-X, with inputs
  pinned. Nodes that stay X there but got 0/1 before depend on the power-up state. Those become X, with
  the warning `电路里的回路会“记住”状态：… 的输出取决于上电时的情况`. An X output fails its row with
  `输出 Y 不确定：…`. The all-zero sweep still decides values, conflicts and oscillation (contract §4). This
  only adds the X check. A circuit whose loops the inputs fully decide still passes. scratch/rev-cyclic.js
  enumerates every stable state of 248 random cyclic circuits that pass and finds none whose result
  depends on the start state.
- **R10.** `autoPlace` ties now prefer larger y (below), then smaller x. The 2nd palette part lands at
  (500,400), under the 1st. (NOTES-logic.md line 17 still says "smaller y".)
- **Wording.** All logic.js messages say 零件 for parts (was 元件 in five places). HA/FA descriptions say
  一位二进制数. The parser still says 网络 for a net in two-driver errors, as the contract example does.
  The manual says 节点. Unifying that would be a contract decision.

### Level changes that differ from docs/LEVELS.md

- **gate-4 (REV-2).** The palette is `['NAND','NOT','AND']`; LEVELS.md had OR too. With OR, the level was
  just OR + NOT, the same "append a NOT" idea as gate-2, and the goal line printed the circuit. Now NOR
  has to come from 非(A 或 B) = 非A 且 非B, the formula in gate-3's fact. Reference: NOT, NOT, AND (par
  parts 3 / cost 4 / delay 3). scratch/fix-par-search.js searches exhaustively and finds no cheaper or
  faster circuit. OR comes back in gate-5. The brief and dialogue give the story reason: the OR chips
  went into the club's bell. levels.test.js has a `HELD_BACK = { OR: 'gate-4' }` exception. Gate
  palettes still only grow.
- **gate-6 (REV-2).** The reference is the NAND-NAND form (X1 = NOT A, X2 = NOT B, X3 = NAND(A,B),
  X4 = NAND(X1,X2), Y = NAND(X3,X4)), with par parts 5 / cost 5 / delay 3. XOR + NOT now passes with ★★
  (delay 4). NAND(NAND(A,B), OR(A,B)) also gets ★★★. The goal is `Y = A 同或 B：A 和 B 一样时 Y=1。`
  The brief and dialogue say the door signal must be fast, which motivates the delay star.
- **Epilogue (REV-9).** The last line is `未完待续 · 下一层级：加/乘法器与运算器`, the tier's full name
  from LEVELS.md:27. LEVELS.md:60 had the short form. Two lines before it say CANCER needs a machine that
  can compute and remember first, which keeps the agreed tier order.
- **Clients (REV-5).** Δ is the player, so he is never a client. mos-2 is 地下室安保, mos-4 电池账本,
  gate-4 地下室安保, mos-5 Latot 档案 and gate-7 抵抗小组. Δ's build lines say 我们.
- **add-2 and MAJ (REV-13).** The star rules are unchanged: contract §5 gives ★★ for cost ≤ par, then
  ★★★ for delay ≤ par. XOR, XOR, MAJ stays ★, because its cost 14 is over par 13, even though its
  delay of 6 beats par 8. add-2's after-dialogue now names this trade-off (COUT is the majority of
  A, B and CIN; MAJ is faster but costs more), so the result is explained, not silent.
- **Tutorials.** add-1 now has 11 steps: the AND gets one step per wire (R2/REV-7). mos-4's single step
  targets `palette:PMOS` with `until:'placed:PMOS'` (REV-12). Tutorials and hints say 零件栏, 节点 and
  「运行测试」.
- **Story trims (REV-4).** mos-1 dialogueBefore is down to its last 3 lines. add-1 dialogueBefore picks
  up from the adder tier intro (3 lines, no second battery count). tierOutro.mos was rewritten so it
  doesn't repeat mos-5's after-dialogue.

### UI-side items (ui.js / editor.js, not my files)

- The UI-side wording for these findings is already in src/ui.js and src/editor.js, as of 04:29,
  done by the UI fixer:
  - REV-5: the crumb reads `委托：`.
  - REV-9: the ending note names `加/乘法器与运算器`.
  - REV-11: the star goal reads `延迟 ≤ N 级`, and `漏电的测试行` replaces `静态耗电行`.
  - REV-10: the toast, the canvas aria-label and the manual say 零件.
  These match the level text and the epilogue above.
- Optional: non-character clients (地下室安保, 电池账本, LEG 仓库, 追电俱乐部, 抵抗小组, Latot 档案) show
  the "?" placeholder portrait (shots/fix-mos4-tut.png).
- Optional: the '新' badge only marks the previous level's unlock. OR (unlocked by gate-3) first appears
  in gate-5's palette without a badge, because gate-5 badges NOR.
- Observation (low): at 1440×900, the mos-4 tutorial bubble now sits under the PMOS button. It covers the
  right edge of the 任务 panel's brief (shots/fix-mos4-tut.png), the same as mos-3's PMOS step.

- tests/e2e.js, new "desktop 1280×800" section (as of 04:34). Two harness problems, not product bugs.
  - `domRect` returns null for `position: fixed` elements, because Chromium gives them no
    `offsetParent`. The undo toast is fixed and visible: at 1280×800 it spans y 664–720, above
    运行测试 at y 739. Yet 'delete shows an undo toast that does not cover run' fails.
  - `await dbg(page, () => SPICE.UI.debug.gotoLevel('mos-3', { story: true }))` waits for
    `enterLevel`, which resolves only after the dialogue closes. The dialogue is never dismissed, so
    the evaluate hangs and the run never finishes. Fix: don't return the promise.
  - In a scratch copy of the 04:30 sources with only these two lines changed, the whole suite
    passed: 245 checks, 0 failed.

### Stale lines in other roles' notes (not edited: not my files)

- NOTES-levels.md: the epilogue line (l.9); the client list (l.10-12); the add-1 tutorial length (9 → 11);
  "every unlocked type is in the very next level's palette" (gate-4 holds OR back); and the par rows for
  gate-4 (OR+NOT → NOT,NOT,AND, parts 3) and gate-6 (XOR+NOT delay 4 → NAND-NAND delay 3).
- NOTES-logic.md: autoPlace ties (l.17); the locked-parts-in-text rule (l.37-39, now as in R1 above); gate
  sweep and switch relaxation (l.52-59, now with the R8 and R7 checks).

## UI fixer (src/ui.js, src/editor.js, src/style.css, tests/e2e.js)

Details in NOTES-fixer.md. Applied the requests above for ui.js/editor.js: crumb `委托：` (REV-5), ending
note `下一层级：加/乘法器与运算器。` (REV-9), 零件 in the editor toasts/aria-label and the manual (REV-10),
`漏电的测试行` in the star goals and result metrics and `延迟 ≤ N 级` (REV-11). The mos-4 bubble no longer
covers the 任务 panel at 1440×900 (bubble placement was reworked for R2/R6). Not done: portraits for
non-character clients and the '新' badge for OR in gate-5 (optional, need design input).
