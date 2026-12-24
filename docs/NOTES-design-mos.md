# design-mos: mos-1 to mos-5 (晶体管 tier, switch mode)

Files: `levels/mos-1.js` … `levels/mos-5.js` (copies of `work/design-mos/src/levels/`). Nothing else in the
work copy differs from base except `scratch/`, `shots/` and `dist/`.

How I played: the built game (`dist/SPICE-MVP.html`), real pointer input only. Mouse press/move/release from
pin to pin at 1440x900. A 390x844 phone context (hasTouch, isMobile) with taps, two-tap wiring and finger drags
sent as CDP touch events. The debug hook only opened levels and read state. Scripts are in
`work/design-mos/scratch/`: `play-mos1-desktop.js`, `play-mos1-phone.js`, `play-level.js` with `plans.js`,
`ref-shots.js`, `layout-lint.js` (rebuilds the editor's Bézier wires and reports crossings, wires under parts
and wires over pins), `mos5-search.js` / `mos5-try.js` / `mos5-render.js` (mos-5 layout work), and
`play-transition.js` (mos-5 → gate-1). Screenshots are in `work/design-mos/shots/`. `mos-base-*` were taken
before my changes; `mos-v2-*`, `mos-v3-*` and `mos-v4-*` after.

Ramp after the changes:

| Level | Tutorial |
|---|---|
| mos-1 | a wire, fully guided |
| mos-2 | one NMOS, fully guided (7 steps) |
| mos-3 | one PMOS, half guided: the tutorial wires S, then asks a question |
| mos-4 | two transistors: the tutorial places them and teaches moving parts; the wiring is the puzzle |
| mos-5 | four transistors, no tutorial: the boss |

In every level the hints go nudge → narrower clue → answer, and no hint names part ids.

## mos-1 接通

Observed (base):

- Desktop (`mos-base-m1-d-*`): 19 dialogue lines play before the first click. Review item REV-4
  already proposes shortening them, so I did not change or report it. The tutorial worked.
- Natural mistake: I pressed 运行测试 before wiring. The fail message `第 1 行没通过（A=0） 输出 Y 悬空：没有接到任何信号`
  is clear.
- That run left switch A on the failing row (A=0). After I wired, step 4 still said “灯亮了！” over a dark lamp
  (`mos-base-m1-d-tut3.png`).
- The word 引脚 was used in the wire step but explained only in hint 1.
- The click-click (two-tap) way to wire was never mentioned in the tutorial.
- `Y=Z` (live chip and 实际 column) and the 期望 / 实际 columns were never explained.
- Phone taps (`mos-base-m1-p-*`): every step works. The phone switches tabs by itself for the 网表 and 真值表 steps.
  Result ★★★.

Changed (the step structure e2e depends on is unchanged):

- Step 2 explains “悬空” / Z.
- Step 3 says what a 引脚 is and offers both drag and tap-tap.
- Step 4 no longer assumes the lamp state: “接通了！再拨一下开关 A，看灯 Y 跟着亮灭。”
- The 网表 step says the text can be edited later.
- The 真值表 step explains 期望 / 实际.
- The run step says what passing means.
- Hints are lightly reworded (右边 / 左边 pin, 导线).

Re-played: desktop with the same run-first mistake (`mos-v2-m1-d-*`) and phone taps (`mos-v2-m1-p-*`). Both
reach ★★★, and the texts fit the phone bubble.

## mos-2 N 管下拉

Observed (base, `mos-base-m2-*`):

- The tutorial worked.
- Mistake S→VDD gives `第 2 行没通过（A=1） 输出 Y 应为 0，实际为 1`.
- Deleting the wire (click it, 删除) works and shows an undo toast. Result ★★★.
- Weak spots:
  - The toggle step asked a state-dependent yes/no question.
  - The 网表 step listed field names but never said what node 0 is.
  - Hint 1 said “三只脚” (pins are 引脚 everywhere else).
  - Hint 2 gave D and S away.

Changed:

- Tutorial texts:
  - Introduce the story's alias “NMOS（N 管）”.
  - Say “三个引脚” and what the built-in resistor does.
  - Describe both switch states.
  - Decode `M1 Y A 0 0 NMOS` (“D、G、S、衬底所接的节点和型号。节点 0 就是地 GND”).
- Hints:
  - 1: what the gate does and what the resistor does.
  - 2: D to Y, S to GND, then asks which pin G should go to.
  - 3: the answer.
- Wrong reasons now name the misplaced pin.

Re-played: desktop with the S→VDD mistake, all three hints, delete and re-wire (`mos-v2-m2-*`), and the phone
(`mos-v2-m2p-*`). Both reach ★★★.

## mos-3 P 管上拉

Observed (base, `mos-base-m3-*`):

- The 3-step tutorial worked, but its last step dictated the answer (“G 接 A，D 接 Y”).
- Natural mistake from the mos-2 habit (PMOS between Y and GND) gives `第 1 行没通过（A=0） 输出 Y 应为 1，实际为 0`,
  which is clear.
- Swapping D and S still passes, which is right for the switch model.

Changed:

- Step 1 says the part bar now holds PMOS (P 管) and explains the circle on its gate.
- The last step poses the goal instead of the answer: “要让 A=0 时 PMOS 导通，把 Y 接上 VDD”.
- Hint 2 now asks the gate question.
- Wrong reasons reworded.

Re-played: desktop (`mos-v2-m3-*`) and phone (`mos-v2-m3p-*`). The bubble sits below the board on the phone,
so it does not cover the two wires left to the player.

## mos-4 CMOS 反相器

Observed (base):

- The single tutorial step said “试试一只 PMOS 加一只 NMOS”.
- Mistake N-on-top / P-on-bottom gives `第 1 行没通过（A=0） 输出 Y 应为 1，实际为 0`.
- The resistor inverter (R + NMOS) gets ★★, as designed; CMOS gets ★★★.
- Auto-placement puts the NMOS 100 units under the PMOS. Their drains are then 20 units apart, and the two D→Y
  wires knot into a crossing (`mos-v2-m4-wired.png`).
- No level so far taught that parts can be dragged, yet mos-5 drops four parts in a tight cluster.

Changed:

- The tutorial now has 3 steps:
  1. Place a PMOS, with the 2-star / 3-star rule and the roles “PMOS 负责拉高，NMOS 负责拉低”.
  2. Place an NMOS.
  3. A `next` step on `comp:M1`: “零件也能挪：按住零件本身（不是引脚）拖动。先把两只管子上下拉开一点，再想想：谁接 VDD，谁接 GND，栅极接谁？”
- I target M1 rather than M2 so the step still has an anchor if the player skips the NMOS step. With `comp:M2`
  the phone bubble covered the part bar; see bug B2.
- Hints:
  - 1: which transistor suits pulling up or down.
  - 2: where each goes and how S and D connect; asks about the gates.
  - 3: the answer.
- Wrong reasons spelled out.
- `tutorial[0]` still targets `palette:PMOS` (REV-12).

Re-played: desktop and phone, dragging both parts apart with mouse and finger, then wiring cleanly to ★★★
(`mos-v4-m4-*`, `mos-v4-m4p-*`).

## mos-5 CMOS 与非门

Observed (base):

- No tutorial, which is right for the boss.
- Natural mistake: copying the PMOS pair, so the NMOS are in parallel. Result:
  `第 2 行没通过（A=0，B=1） 短路！电源和地被直接接通`, with red wires and sparks. A great teaching moment
  (`mos-v2-m5-parallel-fail.png`).
- The hint ladder was off:
  - Hint 1 already gave the series-NMOS answer and hint 2 the parallel-PMOS answer.
  - Hint 3 was one long sentence with a fixed A/B order.
- `wrong[0].why` used “A、B 不同时”, the wording REV-1 bans.
- The reference had 4 wire crossings (`mos-base-ref-mos-5-d.png`).

Layout finding:

- Every gate pin faces left and parts cannot rotate. So in any CMOS NAND, one PMOS gate sits inside the loop
  VDD → PMOS → Y → PMOS → VDD, and its input wire must cross that loop.
- A search over part positions and wiring trees (`scratch/mos5-search.js`) found nothing with fewer than two
  crossings. Its “one crossing” results hid the second crossing over a pin stub.

Changed:

- IO layout: A y=180, B y=330, Y y=255.
- New reference, `mos-cand-D2-d.png`:
  - PMOS pair at x 300 / 560; NMOS stack in the right column.
  - A drives the left PMOS and the lower NMOS; B drives the right PMOS and the upper NMOS.
  - Exactly two crossings, both close to right angles. No wire runs under a part or over a pin.
  - Metrics still 4 / 4 / 0.
- Hints:
  - 1: split the truth table into the single GND row (NMOS's job) and the three VDD rows (PMOS's job).
  - 2: series = 且, parallel = 或, using Δ's 纵队 / 并肩 images; asks which goes where.
  - 3: the answer, without ids or a fixed gate order.
- Wrong examples:
  - Reworded the short-circuit reason (“A、B 一个 0、一个 1 时”).
  - Moved the circuits to the new layout.
  - Added #4 “两只 PMOS 的栅极都接了 A”. It fails at A=1, B=0 with Y floating.
- Kept on purpose:
  - Palette NMOS + PMOS. With R in the palette, a 3-part resistor NAND would pass ★★ and contradict the story
    (“四只管子”, fact “4 管 CMOS 与非门”).
  - maxParts 8. No tutorial.

Re-played:

- Desktop: the parallel-NMOS mistake, the three hints, deleting two wires, the series fix → ★★★ (`mos-v2-m5-*`).
- Phone: built entirely by finger, four drags and eleven two-tap wires → ★★★ (`mos-v2-m5p-*`).
- mos-5 → 下一关 → gate-1: the story runs mos-5 after → tier outro (“新零件：与非门芯片”) → gate tier intro →
  gate-1's 7-step tutorial (“现在的零件是整块芯片…”). The step into the next tier reads well
  (`mos-v4-gate1-start.png`).

## Story requests

- **mos-1 `dialogueAfter[2]`** (“旁边那几行字叫网表。图是给人看的，网表是给机器看的。”):
  - Tutorial step 5 now introduces the 网表 and says it can be edited, so this line repeats it.
  - On phones the 网表 is a separate tab, so “旁边” is wrong there.
  - Suggestion: “那几行字就是网表。图是给人看的，网表是给机器看的。”

## Bugs outside my files

- **B1 [low, logic `autoPlace`]** The second part placed from the part bar lands 100 world units straight
  below the first.
  - For a PMOS with an NMOS under it (mos-4), the facing drains end up 20 units apart: about 7 px on a 390x844
    phone, where the view scale is 0.364.
  - Two D→Y wires then knot into a crossing.
  - In mos-5 the four parts land in a cluster around (500,300), with gate and drain pins 34 to 56 units apart.
  - Steps: 1440x900, mouse. Open mos-4, place PMOS then NMOS, and drag both D pins to Y. Evidence:
    `work/design-mos/shots/mos-v2-m4-wired.png` and `mos-v2-m5-placed.png`.
  - Suggested fix: keep at least ~140 units vertically between auto-placed transistors, or try the next spot to
    the side when the new part would sit right under a transistor. That keeps facing pins at least ~60 units
    apart. This is not R10, which was only about the tie direction.
  - mos-4 now teaches dragging parts apart to work around it.
- **B2 [low, ui `placeTutorial`]** If a tutorial step's canvas target does not exist (for example `comp:M2`
  after the player skipped the step that places it), the bubble falls back to the “no target” spot at the upper
  middle. On a phone that is the part bar.
  - Steps: 390x844 touch, `scratch/dbg-missing-target.js`. The script patches mos-4 step 3 to target `comp:M2`.
    Place the PMOS, then tap 跳过这一步 on “再放一只 NMOS”.
  - Result: the bubble sits at x35 y150, 320x172. `elementFromPoint` at the NMOS button's centre returns the
    bubble. The step can still be dismissed. Evidence: `work/design-mos/shots/mos-evidence-missing-target-phone.png`.
  - Suggested fix: for null or unresolved targets in the narrow layout, add the part bar and toolbar to the
    avoid list, or dock the bubble in the canvas' empty band, as targeted steps already do.
  - My shipped mos-4 targets `comp:M1`, so it does not hit this. This may overlap the R2 bubble-docking work.
- Note for tutorial writers, not a bug: a test run leaves the input switches on the failing (or last) row. That
  helps debugging, but tutorial text must not assume the switch state. This is why mos-1 step 4 and mos-2 step 5
  are now state-independent.

## Checks (work copy)

- `node --test tests/` → `# tests 126`, `# pass 126`, `# fail 0`
- `node build.js` → `built dist/SPICE-MVP.html (400.9 KiB)`
- `node tests/e2e.js` → `PASSED: 204 checks passed, 0 failed (75.3 s)`
