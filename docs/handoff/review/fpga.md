# Review of fpga

Played and looked at fpga-1…4 as a player at 1440x900, common laptop windows (1366x650, 1536x730, 1440x780, 1024x768) and phone sizes (390x664, 360x640, 375x553, 393x727, 390x844, 844x390). All wrong answers of the level files were run. Claims about routes and stars were checked with the game's own engines.

The puzzles and pictures are good. fpga-1 is clear, and fpga-3 has the best picture of the tier. The weak points:

(1) LAYOUT. The page test plays only 1440x900 and 390x844, where everything just fits. At the real visible area of an iPhone and in normal laptop windows, working parts leave the stage. The worst case is fpga-2, whose only editor is out of sight. I tried a CSS repair by injecting it into the built page: docs/handoff/review/fpga-layout.css. It brings the working parts back at the sizes I tried and hides nothing at 390x844 and 1440x900. fpga-5 needs a small code change instead.

(2) fpga-2 is too steep for second place, for two reasons that can be repaired. The rule the only solution rests on (the day's picture may be redrawn) is never said before hint 2. The three hints end at one star. The third star itself is fair (436 different ways), but ★★ is almost as hard as ★★★; a patch par of 8 repairs that and leaves ★★★ as it is.

(3) DIFFICULTY CURVE. It runs guided, very steep, medium, then easy: a plain beat-by-beat filling passes the boss fpga-4 in 52–76 % of first runs, and its limit of 19 clicks never bites.

Failure messages are exact and true everywhere. In fpga-3 on the phone the red card lies over the mark it speaks about in three of seven cases.

No brief of the owner needs to change, so every ownerText is false. Nothing in the worktree was changed.

## Works well, do not change
- The red thread of the tier: four times a small table (what a function answers, what two circuits do, when a gate is open, how wide a pulse is). It is visible in the picture each time and fits the owner's story: the selectors from the swimming pool, 4.2 seconds, ten strokes, 「咔哒连跳十余下」.
- Everything is done by taps, with no typing and no dragging. Every control I tapped on the phone is big enough for a finger, and the 配置 text always shows the same state.
- fpga-1: the tree of selectors with the lit road, the guide that lets the player fill, flip and swap, filled cells that travel with their line, and the idea that burnt cells are avoided by rewiring. All six swaps of two lines show at once whether a cross is left.
- fpga-2: the core idea (two circuits, only the difference is written, the counter keeps running), the live beats of LAMP and TX with × where they are wrong, and the meter of seconds. The 5-second limit must stay: every plan in time takes exactly 4.2 s, as the story says. The third star is fair, with 436 different ways.
- fpga-3: the picture is readable on both sizes. Lightning per ns runs down the side, the hatched ns stands for told but not yet open, long lines push the window down, and each gate's share is drawn in its colour. The first fault of the chosen stroke is marked live. Its three hints lead to three stars and leave one step.
- fpga-4: live sums at the cell (「差 n」, buffer, 「歇」, 「改写中」, 「头两口 1 格」), pale beats after the first overflow, and ★★ 15 / ★★★ 2, which need real planning. Hint 3 leaves a nice last step.
- Failure messages: all 27 wrong answers in the level files end with the right, exact sentence that names picture, input, beat or ns and the reason. The stage jumps to the place, and the red card folds at the first touch.
- The pars are proven by exhaustive search (tools/design-v20/check.js), and the level files carry other answers and wrong answers as data. Keep that when numbers change.
- The layouts at 1440x900 and 390x844 need no change.

## fpga-1 (high) fpga-2
**Problem.** On an iPhone and in ordinary laptop windows, the strip of the chosen slice lies below the edge of the stage. It holds the two pickers and the four cells, the only place on the stage where anything can be edited. The guide says 「点一片就能改」, the player taps a slice, and only a cyan ring moves. Nothing shows that there is more below or that the stage scrolls, so the player is stuck at the first move.

**Evidence.** Visible height of .fb-strip: 390x664 0 of 158 px, 360x640 0, 375x553 0 (the four beats are gone too), 393x727 63, 844x390 0 of 166, 1366x650 2, 1024x768 10, 1536x730 82. With the guide on at 390x664, after tapping K3: stage 199–600, strip 600–758, scrollTop 0. The cut falls exactly between two rows, so not even a corner of the strip shows. Pictures: (未保留) fpga/p5.png, (未保留) fpga/b8.png. tapCol() in fabric-view.js only repaints, and no guide step targets `strip`. tests/e2e-fpga.js already fails when 'the stage has to be scrolled', but it only plays 1440x900 and 390x844.

**Proposed fix.** stage-fabric.css: keep the strip and the beats in view.
- `.fb-slices .fb-strip{position:sticky;bottom:-6px;z-index:2}` (.wide: bottom -12px)
- `.fb-slices .fb-scope{position:sticky;bottom:158px;z-index:2}` with an opaque ground (.wide: bottom 164px)
- `.fb.wide .fb-map` min-height 290 → 236
- For `(max-width:760px) and (max-height:800px)`, hide the 目标 chip of .stage-fabric (the job line under the tabs says the same, and 任务 has the whole goal) and put its red card at `bottom:4px`.
Tried by injection: strip and beats are whole at 390x664, 360x640, 393x727, 1366x650, 1536x730 and 1024x768; nothing is hidden at 390x844 and 1440x900; no failing mark lies under the red card on the phone. The exact rules are in docs/handoff/review/fpga-layout.css.
Add 390x664 and 1366x650 to tests/e2e-fpga.js and let look() demand that .fb-strip, .fb-scope, .fb-line and .st-brush lie inside the stage.

**Files.** src/styles/stage-fabric.css, tests/e2e-fpga.js

**Verifier.** real=True, worth fixing=True. Real, high; every number reproduced (strip 0 of 158 px at 390x664 and 360x640, 2 of 166 at 1366x650, 10 at 1024x768, 82 at 1536x730). But the proposed CSS pushes another thing out of sight: the switches DARK, MOVE, RX show only 5 of 44 px at 390x664 and 1024x768, 0 at 360x640 and 1366x650, 23 at 1536x730, and on a phone on its side (750x342) the sticky parts leave 9 of 236 px of the map.

**Better fix (use this).** The proposed rules plus these, also saved as docs/handoff/review/fpga-layout-extra.css:
@media (max-height:800px) and (min-height:501px) {
.fb-slices.wide { display:grid; grid-template-columns:minmax(0,5fr) minmax(0,6fr); grid-template-rows:auto auto minmax(236px,1fr) auto auto; }
.fb-slices.wide > .fb-top, .fb-slices.wide > .fb-job, .fb-slices.wide > .fb-map, .fb-slices.wide > .fb-strip { grid-column:1 / -1; }
.fb-slices.wide > .fb-probe { position:sticky; bottom:164px; z-index:2; background:#0a1730; box-shadow:0 0 0 5px #0a1730; }
.fb-slices.wide .fb-sw { flex-direction:column; gap:0; font-size:14px; } .fb-slices.wide .fb-sw small { font-size:12px; }
.fb-slices.wide .fb-beat { gap:8px; } .fb-slices.wide .fb-scope { gap:5px; }
}
@media (max-height:500px) { .fb-slices .fb-strip, .fb-slices.wide .fb-scope, .fb-slices:not(.wide) .fb-scope { position:static; } }
@media (max-width:760px) and (min-height:600px) { .fb-slices:not(.wide) > .fb-probe { position:sticky; bottom:205px; z-index:2; background:#0a1730; box-shadow:0 0 0 3px #0a1730; } }
For stages up to 500 px high tapCol() should scroll the strip into view (block: 'nearest'). Measured: switches, beats and strip whole at 390x664 (map 131 of 196 px, the rest by scrolling) and at 1366x650 (map 191 of 236); 1536x730 and 1440x780 fit without scrolling; 390x844 and 1440x900 do not change.

## fpga-2 (high) fpga-2
**Problem.** The rule on which every solution rests is told nowhere before hint 2: the day's picture may be redrawn, only the behaviour of the lamp counts, and changes by day cost no time. The first words point the other way: 「芯片里是官方的节能灯，已经接好。」 A sensible player therefore keeps the lamp and works only on 「夜里」, where the task is impossible. The guide does not help: three bubbles to read on the most complex stage of the tier. It never shows the strip or the pins, and the player does nothing.

**Evidence.** Search over all lamps of five tables (tools/design-v20/search.js, run again): 41 of 42 lamps have a night in time, and the official one is the one that has none. With it, three tables plus 引脚 = 4 slices = 5.6 s. The rule is missing from the goal, both job lines, the guide and 说明 (fpga.manual.3 speaks only of the night). The only half hint is 「点一片就能改」 while the 白天 tab is open. All three steps are `until:'next'`, although the engine already knows `work:differs`, `day`, `night` and `intime`.

**Proposed fix.** fpga-2.js, a guide with four steps:
1. target `strip`, next: 「芯片里是官方的节能灯。一片是一张小表：听两根线，填四个格子。点一片，它的表就在这里，点一下就改。」
2. target `pic:day`, next: 「白天的图也归你改：灯照样亮就行，改它不算时间。」
3. target `meter`, until `work:differs`: 「打开「夜里」，点写着 LAMP 的那一片，把 LAMP 换成「不接」。改过的片变黄，一片重写 1.4 秒。」
4. the present counter bubble.
I tried these four steps in the real frame on phone and desktop (step 3 with slightly different words): step 3 goes on by itself and the meter shows 「重写 1 片，1.4 秒」. Do not use target `pins` for step 3: on the phone its bubble covers the picker.
zh-CN/fpga.js: append 「里面怎么接都行。」 to `fpga.view.job.day`, so the rule stays on the stage after the guide.
Adapt the guide steps in tests/e2e-fpga.js.

**Files.** src/levels/fpga-2.js, src/i18n/zh-CN/fpga.js, tests/e2e-fpga.js

**Verifier.** real=True, worth fixing=True. Real, high. Goal, both job lines, guide, 说明 and story were read: the rule comes first in hint 2. My own search: with the official lamp none of 3 317 760 pairs of tables gives a night in time; with K2 = 异或 there are 36. Step 3 at target `meter`, as proposed, has a new fault: its bubble covers the LAMP head that the text tells the player to tap (0 % free at 390x664 and 390x844, 67 % at 1366x650).

**Better fix (use this).** The same four texts and the addition to the job line, but step 3 gets the target `pins`, and that target follows the player. In target() of the slices view in fabric-view.js:
if (k === 'pins') return pic !== 'night' ? tabs.by.night : sel !== IO ? cols[cols.length - 1].b.querySelector('.hd') : pop ? pop.querySelector('.fb-pop') : pins[0].b;
The ring then goes from the 夜里 tab to the LAMP head, the picker and the open list. Tried at 390x664, 360x640, 390x844, 1366x650 and 1440x900: every thing to tap is 100 % free, the step goes on by itself and the meter shows 「重写 1 片，1.4 秒」.

## fpga-3 (medium) fpga-2
**Problem.** A player who follows all three hints gets one star, and nothing points to the other two. The idea behind them is to store a table the other way round so that day and night keep the same cells. ★★ is also no step in between, because a patch of 6 needs nearly the same trick as ★★★. So the second level of the tier has one reachable star and two that look out of reach.

**Evidence.** Straight on from hint 3 (K2 异或; at night K3 = RX 异或 K2, K4 = K3 且 非 MOVE), the engine gives patch 10, 6 cells, one star; the result card says 「还能更好」 twice. The more careful way (K3 keeps 同或 at night) gives patch 8, 4 cells, still one star. Of 15 184 ways in time, 436 have three stars, and every way without a rewritten cell already has a patch ≤ 6. With a patch par of 8 those 436 stay the same, two-star ways go from 1 870 to 6 793, and the careful way gets ★★. Hint 3 of fpga-1 and fpga-3 begins with 「三颗星」 and that of fpga-4 with 「最少十五下」; only here do the hints stop at passing.

**Proposed fix.** fpga-2.js: `par.size` 6 → 8. The design document names this fallback itself; the 5 seconds stay. By the counts above, the limits in tools/design-v20/check.js and both `also` entries still hold.
Hints, each under 100 characters and each claim proven with the engine:
① 「白天的图也归你改：灯照样亮就行，改它不花时间。官方的灯原样留着，夜里至少要重写四片，来不及。」
② 「夜里的钥匙是 T1 和 T0 相异。让白天的 K2 先算好它，夜里就省下一片：K2 现在是“T1 或 T0”，两根都是 1 的那一拍有 K1 管着，灯照样亮。」
③ 「三颗星，夜里只换线：K3 改听 RX，K4 改听 MOVE，格子不动，K4 出来的正好和 TX 相反。白天哪两片一起反过来写，灯照样亮，TX 也就对了？」
The step left is K4 stored inverted and K5 reading it inverted: patch 4, 0 cells, three stars. Update §4.2 of the design document.

**Files.** src/levels/fpga-2.js, docs/DESIGN-v20-fpga.md

**Verifier.** real=True, worth fixing=True. Real, medium. Engine: straight on from hint 3 gives patch 10 with 6 cells, one star; the careful way 8/4 is one star today and two with par 8; the way of the new hint 3 gives 4/0, three stars. My count of all 15 184 ways in time: two-star ways 1 870 to 6 793, three-star ways 436 unchanged. All claims of the new hints hold; 46, 79 and 76 characters, no short last row. The design document names par 8 as its own fallback.

## fpga-4 (medium) fpga-1
**Problem.** On a phone the digit of every cell, the thing the player fills in, is cut in half. The row of lines to swap and the 「试拨」 row are partly or wholly below the edge. When the guide says 「格 12 烧坏了，写 1 也读出 0」, its bubble covers cell 12, and its ring hangs over the toolbar because the lines are out of sight. At 360x640 a player without the guide does not see that lines can be swapped at all.

**Evidence.** 390x664: the stage shows 421 of 495 px, the lines 28 of 46 px, 「试拨」 0 of 44; 8 of the 22 px of each digit are cut off, also at 393x727 and 412x780. 360x640: lines 3 of 46. 375x553: lines 0. Step `line:0` at 390x664: the bubble at 438–560 covers cells 8–15, and the target row at 572–618 ends below the stage (600). Pictures: (未保留) fpga/ph-w1.png, (未保留) fpga/b11.png.

**Proposed fix.** stage-fabric.css, for `.fb:not(.wide)`:
- `.fb-cell .ix, .fb-cell .who {line-height:1}` and `.fb-cell .bit {font-size:18px;line-height:1}`
- `.fb-lines {position:sticky;bottom:-6px;z-index:2}` with an opaque ground
- under 800 px height, hide the 目标 chip (as in fpga-1), hide the VHDL line in `.fb-job` and set its min-height to 38px.
Tried by injection: at 390x664 the whole stage fits (481 of 481 px), all digits are whole, and the red card hides none of the failing cells.
fabric-view.js, table view: add the frame's own hook `guideRoom(step)`, which for the step on `line` returns `{ ban: [the two burnt cells], soft: [], goal: 0.3, side: 0.3, own: 1 }`. Tried: the bubble moves up over the tree, and cell 12 with its red × stays visible ((未保留) fpga/s/b12.png).

**Files.** src/styles/stage-fabric.css, src/stages/fabric-view.js

**Verifier.** real=True, worth fixing=True. Real, medium. The digits lose 9 of 26 px at 390x664, 360x640, 393x727 and 412x785; the row of lines shows 28 of 46 px (3 at 360x640, 0 at 375x553), 试拨 0 of 44. In step line:0 only 13-18 % of cell 12 is free, at 390x844 too. With the CSS and guideRoom, cell 12 and the lines are 100 % free on 390x664, 360x640, 390x844 and desktop, and the whole stage fits at 390x664.

## fpga-5 (medium) fpga-1
**Problem.** In a normal laptop window the four line buttons left of the tree overlap, and D's button covers the name of C. C is the late line that hint 3 and the third star are about, and these buttons are what the guide asks the player to tap. What is left of C reads 「晚 3 6 ns」.

**Evidence.** The buttons are 46 px high and stand at the centres of their layers. With the minimum tree height of 430 px, those centres are only 28 px apart (tops 192, 136, 108, 79). Overlap: 18 px at 1366x650, 1536x730 and 1024x768, 14 px at 1440x780, 1 px at 1440x860. Picture: (未保留) fpga/lap3.png, left as it is, right with 48 px spacing.

**Proposed fix.** fabric-view.js, layout(): give the button its own height on the wide layout, `yb = l ? Math.min(y, previous yb - 48) : mid`, and set `top: yb - 23`. The 122 px gutter above the buttons is empty, so there is room. Let the line of the layer start at the button and bend to its layer: `[[104, yb], [112, yb], [112, y], [right, y], …]`. Windows of 1440x900 and more stay as they are, because the layers there are already more than 48 px apart. Check it at 1366x650 in tests/e2e-fpga.js (no two .fb-line rectangles overlap).

**Files.** src/stages/fabric-view.js, tests/e2e-fpga.js

**Verifier.** real=True, worth fixing=True. Real, medium. Overlap 18 px at 1366x650, 1536x730 and 1024x768, 14 px at 1440x780, none at 1440x900. With the fix it is 0 everywhere. The same windows have a second fault the fix leaves: the lower row of cells is cut (43 of 86 px at 1366x650, 51 of 86 at 1024x768) and 试拨 is out of sight (0 of 44).

**Better fix (use this).** The button fix as proposed (yb = Math.min(y, previous yb - 48), line starting at the button), and in the same place let the tree fit low windows: cell height `ch = wide ? Math.max(62, Math.min(88, H * 0.205)) : …` in layout() and `.fb.wide .fb-tree { min-height:322px }` instead of 430. Tried: at 1366x650, 1024x768 and 1536x730 the whole stage fits; 1440x780 and 1440x900 stay as they are.

## fpga-6 (medium) fpga-4
**Problem.** On a phone the three things needed for every tap lie at opposite ends of a scroll: the pulse widths under the table, 「差 n」 and the names of the batteries above it, and the last beats in between. To place a pulse of another width in beat 1, the player scrolls down, picks it, scrolls up and has forgotten the sums. In low laptop windows the row of widths lies over the cells of beat 7.

**Evidence.** Visible height of .st-brush: 390x664, 360x640, 375x553 and 844x390 0 of 46 px, 393x727 11 px; at 390x664 the stage shows 400 of 566 px. The guide scrolls down to the brush and then back up. At 1366x650 and 1024x768 the brush covers 15 px of the cells of beat 7 (a click in their lower part hits a width), and 「闸跳 15 / 19」 is half hidden ((未保留) fpga/s/b4-fpga-4-1366x650.png). Cause: `.st.wide .st-grid` keeps min-height 440, but its rows need 465.

**Proposed fix.** stage-storm.css:
- `.st-boards .st-brush{position:sticky;bottom:-6px;z-index:3}` with an opaque ground (.wide: -12px)
- the heads stay on top: `.st-brd` and `.st-corner` sticky at top -6px, `.st-bat` at 14px (.wide: -12px and 15px), opaque
- `.st.wide .st-grid{min-height:466px}`.
Tried by injection: brush and heads are whole at every phone size and laptop window I tried, nothing overlaps, and the red card hides no mark. Leave the 目标 chip of this level as it is: the red card lies over it. The exact rules are in docs/handoff/review/fpga-layout.css.

**Files.** src/styles/stage-storm.css, tests/e2e-fpga.js

**Verifier.** real=True, worth fixing=True. Real, medium. The brush shows 0 of 46 px at 390x664, 360x640, 375x553 and on a phone on its side, 11 at 393x727; at 1366x650 and 1024x768 it lies over beat 7 (28 of 44 px free). With the fix brush, state line and heads are whole at every size and scroll position; 390x844 and desktop keep everything.

## fpga-7 (medium) fpga-4
**Closed, do not do this.** The owner keeps the limit at 19 (a bit easy is fine). Decided 2026-12-25.

**Problem.** The boss is easier to pass than fpga-2, so the curve of the tier runs guided, very steep, medium, easy. Whoever fills beat by beat, each board giving the widest pulse it can, usually passes without planning. The rule written into the goal, 「闸最多跳十九下」, never stops such a player. It only bites for someone who nibbles with ones, so the breaker has no role in passing the level.

**Evidence.** I modelled a plain player with the game's engine: 5 000 runs each, random order of the boards, no look ahead. 52 % pass at the first run. 67–76 % pass if he does a beat again when the live buffer turns red. His passing plans have 15 to 18 pulses, never 19. My count over all plans: 7.9e10 pass with 19 pulses, 1.1e10 with 18, 9.0e8 with 17, 4.4e7 with 16, 8.6e5 with 15. With a limit of 16, the plain player passes in 27–37 %, and hint ② (「少跳几下，就得每一下都开宽」) becomes useful for passing.

**Proposed fix.** fpga-4.js: `clicks: 19` → 16, and in the goal 「闸最多跳十六下」. Replace the 18-pulse example in `also` by plan('00440000', '04003000', '00044100', '32100000', '00400400', '00011044'): 16 pulses, buffer 4, one star (judged with the engine at limit 16). The reference (15 / 2) and the other `also` entry still pass, and ★★ 15 and ★★★ 2 stay. check.js: 十九 → 十六 and 19 → 16. Update §4.4 of the design document and run `node tools/i18n.js export`. The story's 「咔哒连跳十余下」 stays true (15 or 16).

**Files.** src/levels/fpga-4.js, tools/design-v20/check.js, docs/DESIGN-v20-fpga.md

**Verifier.** real=True, worth fixing=True. Real, medium. A plain player passes at the first try in 52-76 % (the reviewer's model, run again) or 88-93 % (mine, which also uses what is left of a board). I first feared that 16 is too tight, since 15 is the least possible, but it holds: of the plans that pass today, a player who gives one wide pulse per board and beat (what hint 2 teaches) is under 16 at once in 55 %, after re-planning one battery in 34 % more, two batteries in 11 %; the player who nibbles gets there in 13, 32 and 45 %. So the rule bites, hint 2 helps and nobody is stuck. The reference (15/2) keeps three stars, the other example two, the new 16-click example passes with one, the 18-click example must go, and the wrong answers still fail. If the owner finds it too hard, 17 is the milder step.

## fpga-8 (medium) fpga-4
**Problem.** The special battery of the finale, 设计费电池, has a rule of its own: its first two pulses may only be 1 wide. The player learns it only by breaking it, or from hint 2. The line of rules under the table looks complete but leaves it out, so a plan made with care (10 = 4 + 4 + 2) falls apart at a rule nobody told. That one pulse is one click of the breaker is not said either.

**Evidence.** `fpga.view.rules.boards` (on the stage and in 任务) reads 「每拍用掉的不能多过来电加缓冲；没用完的进缓冲，最多存 4 格。一块板一拍 4 格，两节都接要歇 1 格换挡。每节正好充满 10 格。」 The guide has three steps, none on this battery. 「头两口 1 格」 appears only in a cell that already breaks the rule. The design document lists both points among the rules of the level.

**Proposed fix.** zh-CN/fpga.js: 「…两节都接要歇 1 格换挡。设计费电池头两口每口只能 1 格。每给一次电，闸跳一下。每节正好充满 10 格。」 This is 94 characters and keeps the phrases check.js looks for.
fpga-4.js: a fourth bubble, target `cell:5:1` (battery index, beat), next: 「设计费电池从没充过电，头两口每口只能给 1 格。」 Tried in the real frame: the ring sits on the cell on phone and desktop. The name `cell:B6:1` finds nothing.

**Files.** src/i18n/zh-CN/fpga.js, src/levels/fpga-4.js

**Verifier.** real=True, worth fixing=True. Real, medium. Neither the rules line nor the guide mentions the two pulses of 1 or that one pulse is one click; hint 2 is the first place. Tried: the rules line takes three rows at 390 px and four at 360 px, and bubble 4 rings the right cell at 390x664, 360x640, 390x844, 1366x650 and 1440x900.

## fpga-9 (medium) fpga-3
**Problem.** On a phone the red card of a failed run lies over the lower part of the picture. For faults after about 16 ns it covers the very red band it speaks about, so the player reads 「到 23 ns 空开超过 2 ns」 and sees no mark. The limits themselves are also out of reach there. The goal only says 「不重叠过久」 and 「不空开」, the numbers stand in the rules line below the edge, and the guide does not give them.

**Evidence.** 390x664, all seven wrong answers of the level file: in three (overlap at 16 ns, full capacitor at 18 ns, closed too late at 23 ns) the band lies under the card (for example band 561–573, card 480–596). With the card at the top all seven are free ((未保留) fpga/b13.png). The stage shows 421 of 478 px, and the hidden part is the rules line.

**Proposed fix.** stage-storm.css: in the last rule for the red card write `.st:not(.wide)` instead of `.st-boards:not(.wide)`. The card of fpga-3 then lies over the goal and the stepper, as in fpga-4.
fpga-3.js: put the numbers into the goal, 52 characters: 「四路开关轮流接住闪电：雷在时总有一路接着，交接最多同开 1 ns，没雷时最多空开 2 ns。十次都要过。」 The 32 already stands on every capacitor. Then run `node tools/i18n.js export`.

**Files.** src/styles/stage-storm.css, src/levels/fpga-3.js

**Verifier.** real=True, worth fixing=True. Real, medium. The band lies under the red card in 3 of 7 wrong answers at 390x664, 4 of 7 at 360x640 and 1 of 7 at 390x844. With the card at the top all are free at 390x664 and 390x844. At 360x640 the 23 ns band stays below the edge of the stage (582-593, edge 576), and the 52-character goal takes a third row there.

**Better fix (use this).** As proposed, and at the end of play() scroll the stage to the red mark. A shorter goal (49 characters) keeps two rows at 360 px too and has no short last row anywhere: 「四路开关轮流接闪电：雷在时总有一路接着，最多同开 1 ns，没雷时最多空开 2 ns。十次都要过。」

## fpga-10 (low) fpga-1
**Problem.** 「× 还有 n 个叉」 counts the crosses of both pictures together, while the player sees only the open one. After filling 「表决器」 correctly he reads 「× 还有 1 个叉」 in red and finds no cross on the screen. He starts to doubt a table that is right.

**Evidence.** Read from the page, desktop and phone. Empty start: 「还有 2 个叉」 with one cross in sight (cell 14). 「表决器」 filled correctly: 「还有 1 个叉」 with no cross in sight; it belongs to the still empty 「比较器」. State line in paint() of the table view: `L.bad`, which counts burnt cells whose wish differs in either picture.

**Proposed fix.** fabric-view.js, table view: say where the cross is. Put a small red × on the tab of each picture that still has one (`L.cells.some((c) => c.bad[pic])`), and let the state line count only the open picture. The guide's 「没有红叉了就点「运行测试」」 then needs no guessing, because a × on the other tab is visible too.

**Files.** src/stages/fabric-view.js, src/styles/stage-fabric.css

**Verifier.** real=True, worth fixing=True. Real, low. Empty start: 「还有 2 个叉」 with one in sight; 表决器 filled: 「还有 1 个叉」 with none in sight, on phone and desktop. The × on the tab and the count of the open picture work in a trial copy.

## fpga-11 (low) fpga-1…4 (说明)
**Problem.** Opened in this tier, the manual explains the stars wrongly and leaves out the words the star lines use. It says ★★ is the cost in NAND and ★★★ the delay for all other tiers. Here they count moved lines, the patch, delay steps, clicks and the buffer. 「补丁 n 处」 is defined nowhere, and neither is the 1 ns that each selector costs, on which the third star of fpga-1 rests.

**Evidence.** 说明 opened in fpga-2: 「门电路和其他层级的关：成本（NAND 当量）不比标准答案高」 and 「…延迟也不比标准答案长」 (manual.stars.2 and .3), while 任务 shows 「补丁 ≤ 6 处」 and 「补丁只换线，改写的格子 ≤ 0 个」. `fpga.manual.1` to `.5` contain neither 补丁 nor the time per layer.

**Proposed fix.** zh-CN.js: end manual.stars.2 and .3 with 「；画面不是电路板的关：以「任务」里「星级」写的为准」. This also covers the other stage tiers.
zh-CN/fpga.js:
- manual.2, add 「信号每过一层选择器慢 1 ns。」
- manual.3 → 「两张图：夜里的图只存和白天不一样的片，每片重写 1.4 秒；没动过的片一拍不停。白天的图可以重画，不算时间。补丁数的是两张图不一样的地方：线、格子、引脚各算一处。」
Then run `node tools/i18n.js export`.

**Files.** src/i18n/zh-CN.js, src/i18n/zh-CN/fpga.js

**Verifier.** real=True, worth fixing=True. Real, low. manual.stars.2 and .3 speak of NAND 当量 and delay, and fpga.manual.* explains neither 补丁 nor the 1 ns per layer. Both new fpga sentences are true for the engine and fit.

**Better fix (use this).** Take the two fpga.manual sentences as proposed. For the star lines use vhdl-10 (the level's own two goals) while a stage level is open; the added half sentence in manual.stars.2 and .3 is then needed only where 说明 is opened without a stage level.
