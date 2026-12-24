# NOTES — fix round 2, UI fixer

Files changed: `src/ui.js`, `src/style.css`, `tests/e2e.js`. (`src/index.html` is unchanged.)
Work copy: `/home/user/spice-stage/fix2/ui`. Baseline for "before" measurements: the repo sources built into
`scratch/base/dist/SPICE-MVP.html`.

## Results

| bug | reproduced | result |
|---|---|---|
| design-gate-a:B2 undo toast over the result card | yes | fixed |
| design-adder:ADD-B1 撤销 loses later edits, toast acts under the modal | yes | fixed |
| design-gate-a:B3 零件数 says 还能更好 on 3 stars | yes | fixed |
| design-gate-b:B2 truth-row tap has no visible cue | yes | fixed |
| design-adder:ADD-B3 hint card overflow / under the fail card | yes | fixed |
| design-mos:B2 tutorial bubble over the 零件栏 when the target is missing | no | already fixed; regression checks added |
| story:STORY-1 lone "1。" on the last row (390 px) | yes | fixed in CSS (the text in logic.js is not mine and is unchanged) |
| optional: "?" portrait for clients that are not characters | yes | fixed |

## Per bug

### design-gate-a:B2 and design-adder:ADD-B1 (one design problem: the undo offer)

- **Reproduced** (`scratch/repro1.js before`).
  - Phone 390×844, normal speed, gate-2: delete, then 运行测试. With the result card open the toast was
    still there at x98–293 y690–768, over 再优化一次 (x56–197 y687–741) and 下一关 (x207–357).
    Screenshot `scratch/shots/before-b2-phone-result.png`.
  - Desktop 1440×900, add-2: delete a wire, place a NOT, press 撤销: `X1:HA X2:HA X3:OR X4:NOT` became
    `X1:HA X2:HA X3:OR`. The NOT was lost.
- **Root cause.** `offerDeleteUndo` (and 清空) kept a snapshot of the whole circuit and 撤销 reloaded it.
  Nothing withdrew the toast: not a later edit, not a run, not a modal card. The toast (z-index 90) sits
  above every overlay.
- **Fix (ui.js).**
  - The offer now stores a diff: the parts and wires that the deletion removed (`circuitDiff`). 撤销
    (`restoreGone`) puts exactly those back into the circuit as it is at that moment. Parts placed, moved
    or wired in between stay. 清空 uses the same code.
  - If a part placed after the deletion took the deleted part's id, the restored part gets a fresh id
    (`SPICE.nextId`) and its wires follow it. A restored wire whose id was reused gets a fresh wire id. A
    wire the player already drew again is not added twice.
  - The offer is withdrawn (`withdrawUndo` / `undoGuard`) when it can no longer be honoured cleanly:
    the netlist text rewrote the circuit, `debug.setCircuit` replaced it, the restored parts would exceed
    `level.maxParts`, or 「运行测试」 started.
  - Opening a modal card (`showResult`, `playDialogue`, `openManual`) dismisses any toast. `toast()` refuses
    to show a toast with a button while a modal is open, and the 撤销 handler does nothing if one is.
- **Behaviour change to note.** The undo toast now disappears as soon as 「运行测试」 is pressed (before, it
  lived its 5 s). The contract does not describe the toast. NOTES-fixer.md says "reloads the previous
  circuit": that line is now out of date.
- **Tests (tests/e2e.js, section "round 2").** Phone at normal speed: real tap on a part, 删除, 运行测试; no
  toast when the run starts or over the result; 下一关 and 再优化一次 are the top elements at their centres and
  where the toast used to be; the saved circuit is the one that passed; no toast over the manual. Desktop:
  wire deleted with a real click + Delete, part placed, 撤销 keeps both; part deleted, a new part reuses its
  id and is wired with a real drag, 撤销 restores part and wires with unique ids; 清空 + place + 撤销; the
  offer goes away when the netlist is typed. Against the baseline build 11 of these checks fail.
- **Evidence after.** `scratch/repro1.js after`: toast `null` with the result open; add-2 after 撤销:
  `X1:HA X2:HA X3:OR X4:NOT | wires 8`. `scratch/verify.js`: on gate-4 (maxParts 3) the offer is withdrawn
  when a third part is placed; a move keeps the offer and 撤销 restores X3 with its two wires.

### design-gate-a:B3 parts row on a 3-star result

- **Reproduced.** gate-8 reference with the AND replaced by NAND + NOT: 3 stars, row `零件数 6 5 还能更好`.
- **Root cause.** `showResult` printed 还能更好 for every row over the standard, including rows that carry
  no star (零件数 in gate mode, 晶体管 in switch mode).
- **Fix.** A row without a star that is over the standard shows a muted `不计星`. Rows with a star are
  unchanged (✓ or 还能更好).
- **Tests.** e2e: the gate-8 variant has no 还能更好 row; gate-6 XOR + NOT (★★) still says 还能更好 on the
  delay row. Screenshots `scratch/shots/verify-b3-{phone,land,desk}.png`.

### design-gate-b:B2 truth-row tap

- **Reproduced** by reading the build: the row had only a `title` tooltip.
- **Fix.** A visible line under the table, with a tap icon: `点表里的一行，输入开关就拨成那一行，马上能看到实际输出。`
  (test id `truth-tip`, an extra id that is not in the contract). The `title` stays for mouse users.
- **Tests.** e2e (phone): the cue is visible under the table; tapping row 5 of gate-7 sets A, B, S to that
  row. Screenshots `scratch/shots/look-truth-{phone,land,desk}.png`.

### design-adder:ADD-B3 hint card

- **Reproduced** with three long hints patched into add-3 (`scratch/repro2.js before`). Phone: hint card
  y310–638, fail card y588–728, and the fail card was the top element on the last hint line. Landscape
  844×390: the hint card ran to y398, past the canvas bottom at y383, with no way to scroll.
- **Root cause.** `.hint-card` had no max-height and no scrolling, and its z-index (7) was fixed below the
  fail card's (8).
- **Fix.**
  - style.css: both cards get a max-height inside the canvas area and scroll inside themselves. The hint
    card's title row with its close button is sticky.
  - ui.js: the card opened or touched last is on top (`data-front` on `.canvas-wrap`, set by `frontCard`).
    While both are open and at least 180 px remain, the hint card ends 8 px above the fail card
    (`layoutCards`), so on a portrait phone they do not overlap at all. A new hint scrolls the card to its
    end.
- **Tests.** e2e at 390×844, 844×390 and 1440×900: the hint card stays inside the canvas area; the end of
  the last hint is visible and on top; the close button is reachable; the card scrolls back to the first
  hint; where the cards must overlap (landscape) the hint card is on top and touching the fail card brings
  that to the front. 4 checks fail on the baseline.
- **Evidence after.** Phone: hint card y310–580 (scrolls, 322 px of content in 268 px), fail card from y588.
  Screenshots `scratch/shots/after-hint-{phone,land,desk}.png`.

### design-mos:B2 tutorial bubble with a missing target

- **Not reproduced.** With the reporter's steps (mos-4 patched so step 3 targets `comp:M2`, place the PMOS,
  跳过这一步) the bubble sits at x35 y218 on the phone, below the 零件栏; NMOS, PMOS, 提示 and 运行测试 are all
  the top element at their centres. Same at 844×390 and 1440×900, and on add-3 (11 palette buttons) with a
  missing pin target. The round-1 placement rework (tools cost in `placeTutorial`) already covers the
  target-less case.
- **Tests.** e2e (phone) keeps the scenario as a regression check (4 checks; they pass on the baseline too).

### story:STORY-1 orphan last line

- **Reproduced.** 390×844, gate-3 result: `只要有一个输入为 1，输出就是 ⏎ 1。`
- **Fix (style.css).** `text-wrap: pretty` on prose: `p`, `li`, the goal text, fail text, tutorial text, part
  descriptions, the empty-palette note and toasts. Now `…输出就 ⏎ 是 1。`. Browsers without the property keep
  the old wrapping.
- **Sweep (`scratch/wrap-sweep.js`).** It counts blocks whose last line has 1–2 characters, over every
  tutorial step, hint, brief, goal, fail message, result card, manual page and story line.

  | size | before | after |
  |---|---|---|
  | 390×844 | 12 (3 tutorial, 2 hint, 1 unlock, 6 manual) | 2 (manual list items ending in the whole words 掉它 / 面板) |
  | 844×390 | 14 (incl. 3 dialogue) | 4 (1 manual, 3 dialogue) |
  | 1440×900 | not measured | 0 |

- **Not done: dialogue text.** It is typed out letter by letter, and re-balancing lines while they grow
  would make the text jump, so `.dlg-text` keeps normal wrapping. At 390 px no story line has an orphan
  (shortest last line: 4 characters). At 844×390 three lines end in a 1-character row (prologue line 6,
  epilogue line 2, add-2 after line 3); these are the same as before.
- **Test.** e2e (phone): the unlocked part's description has no last line of 1–2 characters.

### Optional: clients that are not characters

- `clientFace()` in ui.js: a character gets its portrait; a client that starts with a character's first
  name (`Latot 档案`) keeps that portrait; every other client (地下室安保, 电池账本, LEG 仓库, 追电俱乐部, 接地会,
  抵抗小组) gets a neutral work-order icon (clipboard with a bolt) instead of the "?" silhouette.
- e2e: the mos-2 face has an icon without "?". Screenshots `scratch/shots/look-info-mos-2-desk.png`,
  `look-info-mos-5-phone.png`.

## Other changes

- `.fail-msg` background is slightly more opaque (.94 → .97), so text of a card behind it does not show
  through.
- tests/e2e.js: `SPICE_DIST=<file>` tests another build, and `--only=desktop|touch|regressions|round2` runs
  one part. A plain `node tests/e2e.js` is unchanged in what it covers, plus the new section.

## Contract deviations

None in the documented interfaces. Additions outside the contract: test id `truth-tip`; attribute
`data-front` on `.canvas-wrap`; the two e2e options above.

## Checks (in the work copy, final sources)

- `node --test tests/`: 126 tests, 126 pass, 0 fail.
- `node build.js`: built dist/SPICE-MVP.html (422.4 KiB).
- `node tests/e2e.js`: PASSED: 321 checks passed, 0 failed (128.2 s). Before this round: 265 checks.
- The new section against the baseline build
  (`SPICE_DIST=scratch/base/dist/SPICE-MVP.html node tests/e2e.js --only=round2`): 19 of 57 checks fail.
