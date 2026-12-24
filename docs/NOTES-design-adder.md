# design-adder: add-1, add-2, add-3 (半加器 tier, gate mode)

Working copy: /home/user/spice-stage/work/design-adder. Changed files: src/levels/add-1.js, add-2.js and add-3.js.
Copies are in ./levels/. No other file differs from /home/user/spice-stage/base, apart from dist/ (rebuilt), shots/ and scratch/.

## How I played

- **Desktop, 1440x900, real mouse.** I played the gate-8 → add-1 transition and every add-1 tutorial step. In add-2 I
  made a natural mistake, read the fail message, opened the hints one by one, fixed the circuit by selecting wires and
  pressing 删除, and got ★★★. In add-3 I tried FA+FA (★), two HAs (fail), opened the hints, built HA+FA (★★★) and
  watched the finale flow.
- **Phone, 390x844 (hasTouch, isMobile), taps and CDP finger drags.**
  - add-3 from start to finish: level select, dialogue, the 任务 tab, part bar taps, dragging parts, two-tap wiring,
    a natural mistake, the fail message, hints, tap a wire + 删除, rewiring, ★★★.
  - The whole add-1 tutorial.
- **Scripts** (all in scratch/):
  - Playtests: play-add1-tut.js, play-add1-phone.js, play-add2.js, play-add3.js, play-add3-phone.js, finale.js.
  - ref-shots.js renders the reference solutions.
  - geo.js checks wire crossings, wires running under parts and wires passing near pins. It uses the editor's
    own Bézier handle formula.
  - check-undo.js, hint-fit.js and autoplace-chips.js collect the bug evidence below.
- **Screenshots**: shots/adder-*.png.

## add-1 一加一等于十 (tutorial)

What I saw:
- The tutorial works with the mouse and with taps, and ends at ★★★ (cost 6/6, delay 3/3). On the phone, step 2 switches to
  the 任务 tab and step 3 switches back (shots/adder-p1-step2.png, adder-p1-step8.png).
- The sum is written C S (1+1 = "10"). But the truth table and the lamps list S before C (the output order is fixed),
  so the 1+1 row reads "0 1". Nothing told the player how to read that row.
- Wire steps said '把输入 A 连到 XOR 的输入 A'. "Input A" appears twice and means two things: the switch and the
  gate's pin. This is the same problem that was fixed in gate-1.
- The hints already go nudge → narrower → answer. The 3 wrong examples are natural and all fail.
- The reference layout has one crossing (A→AND.A × B→XOR.B). It is unavoidable with A above B.

Changes:
- goal: 'A + B 的和写成两位二进制数 C S：C 是进位，S 是本位。例：1 + 1 = 10，即 C=1，S=0。'
- Tutorial step 1 now ties the number to the names ('写成 10：进位 C=1，本位 S=0').
- Step 2 explains the column order ('真值表先列本位 S，再列进位 C：1+1 那一行是 S=0、C=1。…').
- The wiring steps use the UI's words 开关 / 输入引脚 / 灯 ('把开关 A 连到 XOR 上面的输入引脚。', 'XOR 的输出接到灯 S。', …).
- Still 11 steps. Targets and untils are unchanged.

## add-2 全加器

What I saw:
- The natural mistake is to wire both half-adder carries straight to COUT. The fail message is clear about what went
  wrong ('两个输出接在了一起：X1 的输出 C、X2 的输出 C 连到了同一个网络 COUT').
- The old hint 2 said '把两个进位合起来，就是 COUT', which describes exactly that mistake.
- The old hint 3 named X1/X2/X3. Those ids depend on the order in which the player placed the parts.
- In the reference, the wire X1.C→X3.A ran under X2 and passed 3 units from pin X2.A, so it looked connected to X2.
  There were also 2 crossings (shots/adder-try-a2-cur.png, from geo.js).
- The goal had no example.

Changes:
- goal: 'A + B + CIN 的和写成两位二进制数 COUT S：COUT 是进位，S 是本位。例：1 + 1 + 1 = 11。'
- layout: the COUT lamp moved from y 400 to 440, next to the OR.
- reference:
  - Parts: X1 HA (260,220), X2 HA (580,240), X3 OR (740,440).
  - Wiring: X2.C→OR.A and X1.C→OR.B.
  - Geometry: one crossing (CIN × the first carry, in open space), no wire under a part, no wire near a foreign pin.
  - Metrics unchanged: 3 parts, cost 13, delay 8.
  - Picture: shots/adder-ref-add-2-desk.png and -phone.png.
- wrong:
  - New: both carries wired straight to COUT ('两个进位直接接到 COUT：…要先用门合起来'). It fails at row 1 with the
    two-driver message.
  - The positions follow the new reference. The XOR/XOR/AND example was moved so that no wire runs under a part.
  - 4 examples in total, all of which fail.
- hints:
  1. '拆成两次加法：先算 A + B，再把 CIN 加上去。零件栏里的 HA 正好能把两个数相加。'
  2. '第一个 HA 的 S 和 CIN 送进第二个 HA，得到 S。两个 HA 各出一个进位 C，有一个是 1 就要进位：用哪个门合成 COUT？'
  3. '答案：第一个 HA 接 A、B；第二个 HA 接第一个的 S 和 CIN，S 接 S；两个 C 接 OR 的两个输入，OR 接 COUT。' (by role, not by id)

## add-3 两位加法器 (tier finale)

What I saw:
- FA+FA, with the low FA's CIN left open, passes with ★ only (cost 18/14, delay 12/9, '还能更好').
  - This is a good optimisation step: the lowest bit has no carry-in, so an HA is enough there. I kept it as the
    route from ★ to ★★★.
- Two HAs without a carry chain fail at row 6 ('输出 S1 应为 1，实际为 0'). The message is clear.
- On the phone I made a natural mistake: the FA's top pin S went to the top lamp S2.
  - The fail message is '输出 S2 应为 0，实际为 1；输出 S1 应为 1，实际为 0', which is easy to diagnose.
  - I added it as a wrong example.
- The old hints were a question, then a hint that named the FA, then an answer that named X ids.
- In the old reference, the carry crossed the S0 wire about 20 units from the HA's S pin, which looked like a junction.
- The boss is still the smallest circuit (REV-2): the par values are fixed by the tests. So the payoff has to come from:
  - the column-addition idea;
  - the 16-row run lighting up the three lamps;
  - the ★ → ★★★ step;
  - the story (see the story requests).

Changes:
- goal: 'A1 A0 + B1 B0 = S2 S1 S0，S2 是最高位的进位。例：11 + 01 = 100（3 + 1 = 4）。'
  - The example shows a carry passing through both bits.
- reference:
  - HA (300,450) at the bottom left and FA (600,210) at the top right, so the carry climbs to the FA's CIN.
  - Two crossings remain, and both are unavoidable with these pinouts:
    - the carry rising past the S0 wire;
    - the FA's S/COUT crossing on the way to S1/S2.
  - Both crossings are ≥ 50 units from any pin. No wire runs under a part.
  - Metrics unchanged: 2 parts, cost 14, delay 9. Picture: shots/adder-ref-add-3-desk.png and -phone.png.
- wrong:
  - New: 'FA 的 S 和 COUT 接反了：最上面的 S2 要接进位 COUT'.
  - Positions updated. 4 examples, all of which fail.
- hints:
  1. Column addition with a worked example: '像列竖式那样从最低位算起：…例：11 + 01，最低位 1+1=10，写 0 进 1。'
  2. Two numbers → HA, three numbers → FA, plus 'S2 又从哪里来？'
  3. An answer by role: 'HA 接 A0、B0，S 接 S0，C 接 FA 的 CIN；FA 的 A、B 接 A1、B1，S 接 S1，COUT 接 S2。'
  - I shortened the hints so that all three fit above the fail card on a 390x844 phone (scratch/hint-fit.js: an 18 px
    gap, shots/adder-fit-add-3.png).

Unchanged in all three levels: id, tier, num, title, mode, inputs, outputs, tests, unlocks and par. The palettes stay
the same: the tests fix them through the unlock chain. No maxParts.

## Checks (in my copy)

- `node --test tests/` → tests 126, pass 126, fail 0
- `node build.js` → built dist/SPICE-MVP.html (400.0 KiB)
- `node tests/e2e.js` → PASSED: 205 checks passed, 0 failed (77.2 s)

## Bugs outside my files (not fixed)

1. **[medium/ui, src/ui.js offerDeleteUndo + toast] Undo after a single deletion restores a stale snapshot, and the toast
   floats over the result card.**
   - offerDeleteUndo keeps the whole circuit from before the deletion. Pressing 撤销 within the 5 s toast reloads that
     snapshot, so every part or wire added after the deletion is silently lost.
   - The toast is not dismissed by later edits or by the result overlay. It stays on top of the result card (its rect
     overlaps the result buttons by 4 px at 1440x900 and by about 7 px at 390x844), and its 撤销 still works under
     the modal.
   - Evidence (1440x900, add-2): node scratch/check-undo.js prints
     - '1) after placing NOT within 5 s: X1:HA X2:HA X3:OR X4:NOT'
     - '1) after 撤销: X1:HA X2:HA X3:OR | wire back: true'
     - '2) toast over result: toastTop true, toast y 760-816, result buttons y 710-764'
   - Screenshots: shots/adder-undo-over-result.png, shots/adder-a2b-result.png, and shots/adder-p3-result.png
     (phone, after deleting two wires and rewiring).
   - Suggested fix: dismiss the delete-undo toast on the next circuit change and when the result opens. Better still,
     make 撤销 re-add only the deleted part or wire to the current circuit instead of reloading `before`.
2. **[low/logic, src/logic.js autoPlace] Parts placed from the part bar ignore chip size, so FA and MAJ chips overlap.**
   - autoPlace assumes that every part has the same footprint (code comment: 'type is unused') and only keeps
     centres ≥ 90 apart.
   - FA and MAJ are 120 units tall and HA is 80, so the second chip lands 100 units below the first:
     - FA+FA and MAJ+MAJ overlap by 20 units;
     - HA+FA touch.
   - On the add-3 ★ route (two FAs), the second FA covers the first one's CIN/COUT corner. X1.CIN and X2.A end up
     20 units apart, which is about 7 px on the phone.
   - Evidence: node scratch/autoplace-chips.js, for example 'desk FA+FA X1:FA@500,300 X2:FA@500,400 … vertical overlap
     px 20'. Screenshots: shots/adder-autoplace-desk-FAFA.png, shots/adder-autoplace-phone-FAFA.png,
     shots/adder-p3-placed.png.
   - Suggested fix: use the symbol's height in autoPlace and keep a gap of at least 30 units between boxes.
3. **[low/style, src/style.css .hint-card] The hint card has no max-height or scrolling, and the fail card
   (z-index 8) sits on top of it (z-index 7).**
   - On a 390x844 phone, with three longer hints open after a failed run, the fail card hid the last line of the
     answer.
   - Evidence: shots/adder-p3b-hint3.png. This was add-3 before I shortened its hints: '…COUT 接 S2。' is hidden under
     the fail card.
   - My levels now fit. Other levels with long hints can still hit this.
   - Suggested fix: give .hint-card a max-height that leaves room for the fail card and overflow:auto, or close or
     move the fail card while the hints are open.

Seen but not reported again (already known or being fixed elsewhere):
- the two-driver message's '网络' versus the manual's 节点;
- 'ending note 下一层级：加/乘法器' (REV-9);
- the phone board size (R6);
- the delete badge (R4).

## Story requests (for the story writer)

- **tierOutro.adder (optional, for the finale payoff).** 小伏's line '两位加法器！电池一共……让我按一下……' stops
  before the answer.
  - Let her finish the battery count with the new adder, for example
    '两位加法器！10 + 11 = 101：电池一共 5 节，这回只有一个答案！'
  - This closes the tier intro's '我数了三遍，三个答案' and makes the boss level the moment the machine counts right.
  - add-3's goal now uses the same notation (11 + 01 = 100).
  - A sum ≤ 6 fits a two-bit adder.
