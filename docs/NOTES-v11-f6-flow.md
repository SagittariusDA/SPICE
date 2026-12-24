# v1.1 f6 — gameplay-flow fixes

Branch `v11-f6-flow`, on top of the integration build `ab2729b`. Files touched: `src/ui.js`, `src/style.css`,
`src/styles/result.css`, `docs/CONTRACT.md`, `tests/e2e-flow.js` (new), `tests/e2e-hints-ui.js` and `tests/e2e.js`
(only where a check pinned the old behaviour, listed below). Nothing in `src/levels/`, `src/artpack.js`, `art/` or
`tests/e2e-artpack.js`.

The regression checks are in `tests/e2e-flow.js` (`node tests/e2e-flow.js`, `--only=g1,g10,g8,g9,g3,g7,small` runs
some sections). Each section was also run on a build of `ab2729b` (`SPICE_DIST=<that build>`); what failed there is
in the table at the end.

## G1 — the fail card never blocks the board (major)

Change (`showFail`, `placeFail`, `setFailCompact`, `failBoardPress`; style.css `.fail-msg`):

- The card has `pointer-events:none`. Only its buttons take presses: × (`fail-close`), 展开 / 收起 (`fail-toggle`)
  and the action of a refused run (「放弃网表改动」). A press on a switch, a pin or the board under the card goes to
  the board.
- The first press on the board folds the card into a one-line strip (title and detail on one line, cut with an
  ellipsis). 展开 brings the whole text back; the next press on the board folds it again.
- In a window under 430 px tall (844×390, 667×375) the card is the strip from the start: 44 px tall, not 95.
- The strip is put above the status line or at the top of the canvas, its buttons at either end: the place where
  the buttons lie on no switch, lamp or part and the strip itself covers the fewest of them. It is placed again
  after a pan or zoom and on resize.
- Desktop and upright phones still get the whole text at once (same card; a second small button under × folds it).
- While the hint card lies over the fail card, a press on the fail card brings it to the front, as before.
- 说明 → 玩法 has one new paragraph about the red card.

Test (`g1`): at 844×390 and 667×375, after a failed run of add-2 with both carries on COUT and of the first wrong
circuit of all 16 levels, `elementFromPoint` at the centre of every switch, lamp, part and wired pin inside the
canvas is the canvas (241 and 222 places); the strip is at most 52 px tall and names the row; a tap on CIN toggles
it; 展开, fold by a board press, ×; the refused-run strip and its action. At 390×844 and 1440×900: whole text at
first, the point under the text belongs to the board, first press folds, 展开, ×.

Left: the open card's × can lie over a lamp when both ends of the card are taken (add-2 at 1024×768: CIN at one
end, COUT at the other). A press there closes the card, which is what × is for; every other point goes through.
`tests/e2e.js` "round 2: hint card and fail card": two checks read "which card is on top" with `elementFromPoint`,
which never returns the fail card now; they read the stacking order (`data-front`, z-index) instead.

## G10 — Esc on the pass card

Change (`onKey`, `resultEsc`): Esc on the pass card closes it and stays on the level, like 再优化一次; the focus goes
to 「运行测试」. One press closes one thing: for 400 ms after an Esc closed 设置, 剧情回顾, 说明, a dialogue or the
hint card, and for a held key, Esc leaves the card alone. The end card keeps its own handler. 说明 → 键盘 says so.

Test (`g10`): Ctrl+Enter → Esc closes, level and save kept, focus on `run`; 设置 over the card: Esc closes 设置 only,
a second Esc right after and a key repeat leave the card, a later Esc closes it; the 说明 line.

## G8 — HUD buttons over the pass card's title

Change (`showResult` `syncHud`, result.css `.hud.under-card`): while the pass card's box meets the HUD's box the
HUD is not shown (`visibility:hidden`); it is back when the card closes. The card's layout is untouched, so the
f5 no-flicker checks in `tests/e2e.js` are not affected (they pass).

Test (`g8`): 360×740 (gate-4, add-3), 320×568 (gate-4, mos-1), 380×700: no HUD button over the title's text or over
the card, the topmost element at the end of the title is the card, three HUD buttons again after 再优化一次;
1440×900: the HUD stays.

Left: while the card is open on such a phone, 说明 / 设置 / 静音 cannot be reached (they can be before and after).

## G9 — run to fully lit card

Change (constants in `ui.js`): rows `min(300, 1200 / rows)` ms (was 1300), card at 1.25 s (1.45), entrance over by
1.5 s (1.7), last star by 1.65 s (1.85). The stars keep the rhythm they had on long tables (about 120 ms apart,
130 ms pops) and their order; 2-row levels keep the unhurried 220 ms rhythm.

Measured (load 1.6–1.7): add-3 1631–1645 ms, gate-7 1620 ms, gate-2 1608–1616 ms from the press to the last star,
at 1440×900 and 390×844; card at 1.21–1.27 s; all 16 / 8 / 4 rows seen stepping.

Test (`g9`): add-3, gate-7, gate-2 at both sizes: last star within 1.75 s (best of 3), card not before 1.15 s, rows
seen one by one, stars scheduled in order. `tests/e2e-hints-ui.js` pinned the old timing, so its numbers changed:
STARS 1950 → 1750, card ≤ 1700 → ≤ 1500, "not rushed" ≥ 1400 → ≥ 1200 (three places), the 5 s-entrance cut
1600–2000 → 1400–1800, the short stall 1.2 s → 1.0 s, row spacing comments 81 → 75 ms and 163 → 150 ms. Its
star-order check and its 2 s checks are unchanged and pass.

## G3 — missed after-scenes

Change (`enterLevel`): entering a level with the story on also plays first the unseen after-scene of the level
before it when that level is passed (it did so only for 继续游戏). `playDialogue` leaves out seen scenes, so it
plays once; 剧情回顾 lists it once seen.

Test (`g3`, fresh save, real clicks): pass mos-1 → 再优化一次 → 关卡 → 剧情回顾 does not list the scene → mos-2: the
dialogue starts with mos-1's after-scene and mos-2's before-scene follows; both seen; opening mos-2 again plays
nothing; 剧情回顾 lists it once; reload in the middle of mos-2's after-scene → mos-3 from the list plays it first.

Left: the last level has no next level to enter. After add-3 → 再优化一次 → level list, its after-scene and the
ending still come only through 继续游戏 (`playMissedEnding`), as before.

## G7 — tutorial

(a) Change (`tutAdvance`): the check already ran after every circuit change, 网表 sync included, but each step that
was already done was shown for 0.45 s before the next, so one 网表 line that did three steps looked stuck for
1.35 s (the playtester read the step 0.9 s after typing). Now the steps the circuit already satisfies are passed in
one go. Test (`g7` a): add-1 by keyboard, 「X1 A B S XOR」 → the AND step 0.75 s after sync; 「X2 A B C AND」 →
「运行测试」; deleting the AND line steps back.

(b) Change (`placeTutorial`, `tutAims`): places in line with one edge of the target; a place from which the arrow
cannot point into the target counts as 150 px further away, and such an arrow is not drawn; a `comp:` target is
avoided with 14 px around its box; on a 零件栏 step the level's own parts weigh as on a reading step. Result at
1440×900: mos-1 step 7 above 「运行测试」 with the arrow in the button; mos-2 step 1 right under NMOS (27 px, was
187 px); mos-4 step 3 27 px from the PMOS (was 16 px, on its pins). Test (`g7` b): those three, and every arrow of
all tutorials lines up with its target.
Left: mos-2 step 1 now lies on the 「VDD」 label of the rail (the rail itself is clear) and 12 px on the 任务
panel's edge; mos-4 step 1 (PMOS, a taller bubble) is still 187 px under its button, with a true arrow.

(c) Change (`tutPadInfo`, `--tut-pad`): while the bubble covers the end of the 任务 panel's scrolling box, the box
has that much extra room after its last row. Test (`g7` c, 390×844): mos-1 step 6, mos-1 step 7 and mos-2 step 1
seen from the 任务 tab: scrolled to the end, the last 星级 row is above the bubble; padding back to 14 px after.

(d) Change (`runShowRow`, `runShowEnd`, `tutRunSync`; `.tt-wrap.tt-run`): a run no longer scrolls the 任务 panel;
the table scrolls inside itself during the run and is as long as before afterwards; a failing row out of view is
scrolled into view at the end. The editor's ring around a canvas target is off during a run. Test (`g7` d):
add-3 and gate-7 at 1440×900 and 1280×720: panel scrollTop stays 0, the tested row always in view, class and
max-height gone after; a late failing row ends in view; gate-7 tutorial: no highlight and no layer during the run.

## Small

(a) A wire that ends on a part shows no tooltip for it (editor `wired` → `PartTip.quiet()`); leaving the part and
coming back shows it. A part dragged and put down still gets its tooltip back: `tests/e2e-hints-ui.js` requires
that, so the fix is for wires only. (b) `run`'s title is 「运行测试」 without 「（Ctrl+Enter）」 where there is no
mouse or trackpad (`touchOnly()`); the visible label never had it. (c) `.title-foot` has both edges set and
`text-wrap:balance`: at 390 px the lines are 「试玩版 v1.1：晶体管、门电路、半加」 / 「器，共 16 关。鼠标和触屏都能玩。」.
Test (`small`).

## Checks on the build before these fixes

`SPICE_DIST=<build of ab2729b from git archive> node tests/e2e-flow.js`: 77 passed, 62 failed (the run stops a
section early where a button of the new card does not exist, so fewer checks run). On this branch: 151 passed.
What fails there, by item:

| Item | Checks that fail on `ab2729b` |
|---|---|
| G1 | 844×390 and 667×375 add-2: CIN, COUT and their pins under the card; card 95 px tall; a tap on CIN does nothing; no 展开. 390×844 and 1440×900: the point under the card's text is the card, no fold |
| G10 | Esc leaves the card (focus stays on 下一关); the 说明 line |
| G8 | 360×740 gate-4, 320×568 gate-4 and mos-1: one HUD button over the level name, three over the card |
| G9 | all six runs: last star at 1816–1898 ms (limit 1750) |
| G3 | mos-2 starts with its own scene; mos-1's after-scene never seen, not in 剧情回顾; the reload case |
| G7a | 0.75 s after the 网表 line the tutorial is on step 5, not 7; then on 8, not 11 |
| G7b | mos-1 step 7 (arrow over 提示), mos-2 step 1 (187 px away), mos-4 step 3 (16 px), and six more arrows that do not line up with their target |
| G7c | mos-1 step 6 and 7, mos-2 step 1: the last 星级 row is under the bubble at the end of the scroll |
| G7d | add-3 and gate-7: the panel scrolls 17–351 px during the run; the ring on S stays during the run |
| Small | tooltip up 0.7 s after a wire ends on the FA; `（Ctrl+Enter）` in the run button's title on touch; footer's last line 「玩。」 (390 px) and 「都能玩。」 (360 px) |

## Full test run on this branch

On commit c9abb2e (the code of this branch; only this file changed after it), every suite passes:
`node --test tests/` 296; `tests/e2e.js` 570; `e2e-flow` 151 (new); `e2e-hints-ui` 404; `e2e-keyboard` 122;
`e2e-overlays` 184; `e2e-board` 248; `e2e-dialogue` 270; `e2e-transition` 143; `e2e-portraits` 65; `e2e-textpack` 207;
`e2e-artpack` 307; `e2e-hints-gate` 1533. Another fixer's tests ran on the same machine at the time (load 2–3).
An earlier run of `e2e-hints-ui` had one timing check off by 3 ms under that load (gate-1 star spread 347 ms for a
limit of 350); it passed on the next run and is not changed by this branch (2-row levels keep the old star rhythm).
