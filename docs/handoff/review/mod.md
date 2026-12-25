# Review of mod

Tier 12 and the finale, attempted on desktop 1440x900 and iPhone 13 (also sideways) before I read the solutions. The puzzles are good and nobody hits a dead end. Fix the CSS clash (mod-1) first: it breaks the end card, the last screen of the game, and the 任务 panel of all eleven CANCER and SPICE levels.

Answers to your questions:
- Clear what to do and why: yes in mod-1, and the failure messages are precise in all five levels.
- Rules told in the game: no for mod-2…mod-5. Four new machines have no guide; their rules stand only in 说明, the hints or the 清单.
- mod-2: locks, gate and attack search are excellent, but the ＋ buttons stand in the order of the three-star answer.
- mod-3: the copy trick is a real idea, but dragging on the picture does not work.
- mod-4: trying knobs is not too easy. 6 of 2401 settings pass.
- mod-5 as climax: a real plan for twelve jobs, one per tier, but the player is never told that. The lit city is covered after about 0.15 s.
- Ending: the owner's text carries it (after-scene, epilogue, 全剧终, end card, level list, no teaser). It is staged in front of the wrong picture.
- Briefs of mod-1…5: none is false or leaves out something needed, so no finding touches the owner's text.
- Phone layout: nothing overflows; the only trouble is the red card lying on what it speaks of.

I tried two fixes on copies in my own folder: the class rename for mod-1, and draft guides for mod-2…mod-5. The worktree is unchanged. Scripts and pictures are in (未保留) mod/.

From memory, not checked here: v2.0 is already delivered, so the CSS clash is probably in the delivered build (its commit d21928d is dated 17:06 UTC, the delivery 17:30). Also from memory: only the owner rewords his story, and hint 3 must be a nudge.

Worth remembering: the page reads ?unlockall=1 (src/ui.js:14); ?unlock=all does nothing. Root class names in src/styles/stage-*.css need a prefix of their own.

## Works well, do not change
- mod-1: the six-bubble guide that leaves the last door (3 号门) to the player, the line that tells each door's job when tapped, and messages that name who hurt whom.
- mod-2: the search that answers a wrong gate with the exact trick that beats it, and the replay with 上一步 / 下一步 / 接着改. Keep the par of 7 cards and 4 beats.
- mod-3: the overlapping copy as the three-star idea. The plain way with 7 commands and 44 beats gives ★; 5 commands and 46 beats give ★★★. The two targets pull against each other.
- mod-4: not a guessing game. Of 2401 settings 6 pass, and 22 more pass the four nights but fail the hidden forty; the tab 「抽查」 then shows a real counterexample. Keep the four nights, the forty and the par.
- mod-5: two lanes, twelve jobs, six rights. The start list in tier order fails, wiped jobs are striped, the city lamps follow the clock, and the rights bring back the lesson of mod-1. Each wrong right has a fitting message, and the phone opens the tab where the mistake is.
- The hint ladders of all five levels: each hint 3 nudges and leaves one real step.
- The order of the ending: result card, after-scene, epilogue, 全剧终, end card, level list with 通关小结, and no teaser for more.
- The verdict comes after about 1.3 seconds, the live text is always in step with the stage, and rows of the 任务 table can be tapped to show their moment.
- Phone layout, upright and sideways: large buttons and nothing cut off; the sideways stage scrolls inside its own panel.
- Player texts of the tier use neither 「元件」 nor 「网络」, and the briefs say nothing false about their levels.

## mod-1 (high) Finale (end card after mod-5); same cause in can-1…can-6 and spi-1…spi-5
**Problem.** The storm stage of tier 10 uses the bare class `.st` as its root. Its rule (position:absolute; inset:0; flex column; overflow:auto; a background) also hits two older star icons with the same class. On the end card the star is torn from the total to the left edge, and a dark band lies over 「65 关全部通过，其中 65 关三星。每一颗星都拿到手了。」 and the foot of 「195」. In all eleven CANCER and SPICE levels the two star goals have lost their stars. The stars stand in a dark strip 47 px wide over the full height of 任务, which dims the start of the goal's lines, the star goals and the TIME column of the 打印纸.

**Evidence.** Cause: src/styles/stage-storm.css:2. Hit: src/ui.js:3408 (`.end-total .st`, result.css:65) and src/ui-analog.js:79 (`.an-goals .st`, analog.css:7). Measured on the end card: star box absolute, 518x56 at (461,421) on the desk and 372x56 on the phone, while the number stands at (635,380). In can-1…6 and spi-1…5: two absolute boxes of 47x817 each on the desk; on the phone 47x538 (measured in spi-1). Pictures in (未保留) mod/shots/: g-end-2500-desk.png, g-end-2500-phone.png, st-spi-1-desk.png, st-task-phone.png. The rule came with commit d21928d (tier 10).

**Proposed fix.** Rename the storm root class, for example `st` to `storm`: every standalone `.st` in src/styles/stage-storm.css (38 places, not the `.st-…` names) and the two roots in src/stages/storm-view.js (lines 68 and 186). tests/e2e-fpga.js uses only `.st-…` names. I tried this on a copy of the page: end card and spi-1 are right again and fpga-3 still looks right (p-end-desk.png, p-spi-1-desk.png, p-fpga-3-desk.png). Add a small test that a bare root class of src/styles/stage-*.css is not used in src/ui*.js; my search found `.st` as the only real clash today.

**Files.** src/styles/stage-storm.css, src/stages/storm-view.js

**Verifier.** real=True, worth fixing=True. Reproduced and measured on the end card and in the voltage levels. After the rename in a copy the two goal stars and the star of the end card stand in their lines again, and fpga-3 and fpga-4 look identical on desk and phone. It is the same defect as unity-1: make one change, in the wider version of unity-1 (with `.k-table` and the small test).

## mod-2 (high) mod-2, mod-3, mod-4, mod-5
**Problem.** Each of these levels is a new machine with its own rules, and none has a guide. This breaks the rule that each new part is introduced with guidance; tiers 9, 10 and 11 guide every level. mod-2: that ＋ inserts after the chosen card is shown only when the gate is empty. mod-3: that one can tap the picture is said nowhere. mod-4: how the spare power is counted stands only in 说明, and that equal scores go by the order of the list shows only in hint 3. mod-5: that unfinished work restarts every ten seconds stands only in 说明 and hint 1; how a lane picks its next job stands only in 说明 and as a comment in the 清单, which on a phone is another tab. So hint 1 of the last level is spent on a rule instead of the puzzle.

**Evidence.** Guide steps: mod-1 6, mod-2…mod-5 0; vhdl 10/3/3/2, fpga 6/3/3/3, mc 7/3/3/3. docs/DESIGN-v22-mod.md §6.3 decided it so. A simulated player who turns the knobs of mod-4 without knowing the rules needs a median of 91 runs when he succeeds, and 1926 of 4000 gave up after 400 runs; reasoning with the rules took me about 8 presses and 3–4 runs. In mod-5 90.1 % of random lists fail (design doc §4).

**Proposed fix.** Add a `tutorial` to the four level files; the engine needs no change. I set these drafts on the running page: every bubble finds its target on desk and phone, and in mod-2 and mod-5 also after a real failed run (u-mod-2-2-phone.png, t-mod-5-2-phone.png). Format: target/until 「text」.
mod-2: run/ran 「大门里的卡从 1 号念到「回」。先运行一次，看漏了什么。」; edit/next 「「上一步」「下一步」一拍一拍地看，看完点「接着改」。」; card:0/next 「点中一张卡，再点带＋的卡，就插在它后面。」; lock:sw/next 「总管自己也会念指令。点一下「动闸」，就只许内核念。还有哪几条该锁？」
mod-3: px/next 「在屏幕上点一个角，再点对角，这条命令就框好了一块。」; add:copy/next 「「搬」要两头：先点「从」框好一块，再点「到」，在屏幕上点新位置。」
mod-4: w0+/next 「分数是四个数各乘自己的权重，再加起来。分高的先切，同分照名单先后。」; box:spare:1/next 「每切一处，备用电加上它的存电，减去它的用电，不能成负数。」
mod-5: run/ran 「名单上十二件活，一层学来一件，现在照层级排着。先跑一遍。」; box:lane:1/next 「哪路空了，就从名单头上找第一件能做的。每到整十秒，没做完的从头再来。」; job:hosp/next 「点中一件活，看它在等谁，再用「往前」「往后」挪它。」
None of them gives an answer away.

**Files.** src/levels/mod-2.js, src/levels/mod-3.js, src/levels/mod-4.js, src/levels/mod-5.js

**Verifier.** real=True, worth fixing=True. Confirmed: mod-1 has 6 guide steps, mod-2 to mod-5 have none, and before the first run the rules stand only in 说明 and in hints. docs/DESIGN-v22-mod.md §6.3 chose this because the stage is not new, but the machine and the moves are new on each of these levels, so the rule that new things come with guidance is broken. The draft for the locks in mod-2 names 动闸 and so gives one of the four locks away.

**Better fix (use this).** One set for the four files, merged from this finding and unity-3. I walked through it in a copy at 390x664 and 1440x900: every target is found and the bubbles keep off it. Format target/until 「text」. mod-2: run/ran 「大门里的卡从 1 号念到「回」。先运行一次，看漏了什么。」; edit/next 「「上一步」「下一步」一拍一拍地看，看完点「接着改」。」; card:0/next 「点中一张卡，再点带＋的卡，就插在它后面。」; lock:sw/next 「点一条指令就给它上锁：锁上以后，只有内核能念。哪几条该锁？」. mod-3: px/next 「点一条带＋的命令，再在屏幕上点一个角、点它的对角，就框好了一块。」; add:copy/next 「「搬」要两头：先点「从」框好一块，再点「到」，在屏幕上点新位置。」. mod-4: w0+/next 「每处的四个数各乘自己的权重，加起来就是分数。分高的先切，同分照名单先后。」; box:spare:1/next 「每切一处，备用电加上它的存电，减去它的用电，不能成负数。」. mod-5: run/ran 「名单上十二件活，一层学来一件，现在照层级排着。先运行一次。」; box:lane:1/next 「哪路空了，就从名单头上找第一件能做的。每到红线，没做完的活从头再来。」; job:hosp/next 「点中一件活，看它在等谁，再用「往前」「往后」挪它。」; right:total/next 「门牌点一下换一档：不许、只读、读写。它干活要用的才留。」. On the phone the last target is on the other tab; one line in src/stages/kernel-view.js solves it (tried): `target: (name) => els.get(name) || els.get('tab:' + String(name).split(':')[0]) || null`.

## mod-3 (medium) mod-2 谁说了算，写死在硬件里
**Problem.** The ＋ buttons stand in exactly the order of the three-star answer. Whoever deletes the two start cards, presses every ＋ once from first to last and sets the four right locks has ★★★, including the one hard thought of the level: where 关中断 goes. Hints 2 and 3 then ask for what the buttons already show. At the same time a player with his own idea of the order cannot move a card, and cannot put one in front of card 1, because ＋ always inserts behind the chosen card.

**Evidence.** src/stages/kernel-engine.js:185 `CARDS = ['logA','logB','cli','cmp','nod','sw','ret']`, drawn by `CARDS.concat('del')`; the level's solution is the same list. Played in the browser on desk and phone: 删掉 twice, all seven ＋ in order, locks 记乙账 关中断 动闸 改模式位, result 测试通过, 7/7 and 4/4, ★★★. With these locks only 4 of the 5040 orders of the seven cards give ★★★ and 14 give ★★. docs/DESIGN-v22-mod.md §1 says mod-2 gives the cards but not their order. In `tap`, a new card goes to `sel + 1`.

**Proposed fix.** In `gate.look` draw the palette in a mixed order, for example `['sw','logA','nod','cli','logB','ret','cmp']` (I checked: it fails read in either direction). Keep `CARDS` as it is for parsing and the live text. Add the two move buttons that mod-3 and mod-5 already have; the words `mod.up` 「往前」 and `mod.down` 「往后」 exist. The palette then has ten buttons: two rows of five on both sizes.

**Files.** src/stages/kernel-engine.js

**Verifier.** real=True, worth fixing=True. Confirmed: the ＋ buttons stand in the order of the solution. With the right locks only 4 of the 5040 orders of the seven cards give ★★★ and 14 give ★★, and pressing ＋ from first to last on an empty gate is one of the 4. The proposed mixed order fails when read in either direction, also when the two start cards stay. I built the ten buttons in two rows of five: 70x44 at 390 px, 64x44 at 360 px, 139x64 on the desk, no label cut. 「往前」 and 「往后」 work, and the ids stay the same, so the taps in tests/e2e-mod.js still fit.

## mod-4 (medium) mod-3 我们的第一块大屏
**Problem.** The picture invites the player to drag out a block, and dragging fails. With the mouse the block collapses to a single dot where the button is let go. With a finger nothing happens at all. What works, tapping one corner and then the opposite one, is told neither on the stage nor in 说明 nor in the hints, and on the phone the stage has no line of help. A tapped corner also stays armed after 撤销, so the next single tap draws a large block.

**Evidence.** src/stages/kernel-view.js listens only to `click` on the host. Desk: a drag from (4,4) to (11,18) gives a 1x1 block at (11,18). Phone, with touch events: the 清单 is unchanged after the drag. After 撤销 one tap at (4,4) made an 8x15 block, because `update()` does not clear `ui.corner`.

**Proposed fix.** In kernel-view.js use pointer events on the canvas: pointerdown remembers the dot, pointermove beyond half a dot previews the block between the two dots in one undo group, pointerup finishes it. With 「到」 on, a drag moves the copy. A press without movement stays the present two-tap way. Set `touch-action:none` on `.k-bits` in stage-kernel.css, and clear `ui.corner` in `update(w)`.

**Files.** src/stages/kernel-view.js, src/styles/stage-kernel.css

**Verifier.** real=True, worth fixing=True. Reproduced: a mouse drag from (4,4) to (11,18) leaves a 1x1 block at (11,18), a finger drag does nothing, and after 撤销 one tap draws an 8x15 block because the old corner is still armed.

**Better fix (use this).** Drag as proposed and keep the two taps, but do not clear ui.corner on every update(w). tap() calls api.set(), which calls update() at once, so a plain clear breaks the two-tap way (tried: the two corners then give 1x1 instead of 8x15). Clear it only for changes from outside: `if (!quiet) ui.corner = null;` in update(). Tried: two taps still give 8x15, and after 撤销 the next tap gives a fresh 1x1. I did not build the drag itself.

## mod-5 (medium) mod-5 终战：把总开关还给全城
**Problem.** Which job waits for which is the whole puzzle, but it can be read only one job at a time, in one line at the foot of the stage. After a failed run the red card lies exactly on that line, on desk and phone. Tapping another job folds the card, but the folded card still covers the line until the player closes it or moves a job. The same tap also turns the lost city green: 急诊 goes from 「断电」 to 「本地供电」 and 座椅 to 「弹开」, while the red card says that the hospital died at 30 seconds.

**Evidence.** Measured after the failed start run and a tap on a job. Phone: line at y 580–595, folded card at y 550–594. Desk: line at y 787–807, card at y 778–822. Pictures m5-run1-phone.png, i-sel-after-fail-phone.png, i-sel-after-fail-desk.png. In kernel-engine.js `patch.look` a tap sets `ui.frame` to null, so t becomes 60 seconds and `patch.city` shows the end of the night. The cards carry only 「10 秒，限 30 秒」 and no needs.

**Proposed fix.** In `patch.look`: (1) add the word `need` to the class of every card that the chosen job waits for, with an amber dashed border in stage-kernel.css, so the answer is visible whatever the red card covers. (2) On the desk draw the note in the title row of 「名单」 (26 px high, about 480 px wide, otherwise empty) instead of at the foot. (3) While the last run has failed, call `patch.city` with the time of the failure; the chart may still go on to 60 seconds.

**Files.** src/stages/kernel-engine.js, src/styles/stage-kernel.css

**Verifier.** real=True, worth fixing=True. Reproduced on desk and phone. After the failed first run the red card, open or folded, lies on the only line that says what a job waits for. A tap on a job turns 急诊 back to 「本地供电」 while the card says that the hospital died at 30 seconds. All three parts of the fix are right. The `need` marks matter most, because the third guide bubble (see mod-2) asks the player to see what a job waits for.

**Better fix (use this).** As proposed, and on the phone also move the folded card. It covers not only the note line (y 580 to 595) but two thirds of 「最前」「往前」「往后」「最后」 (card y 550 to 594, buttons 531 to 575). With the change in the first item of missed both come free (tried).

## mod-6 (medium) mod-5 终战：把总开关还给全城
**Problem.** The best idea of the finale stays invisible: the twelve jobs are one from each of the twelve tiers, and the start list is the order in which the player learned them. No goal, brief, note, card, hint or 说明 says so. The player sees twelve names such as 「三取二」 and 「双日志」 and misses that the whole game is standing on the list.

**Evidence.** src/levels/mod-5.js comment 'one from every tier, 1 to 12' and the wrong example 「照层级先后排：急诊没赶上」, which is the start list. src/i18n/zh-CN/mod.js names no tier anywhere.

**Proposed fix.** Two small steps. (a) The first guide bubble from finding mod-2: 「名单上十二件活，一层学来一件，现在照层级排着。先跑一遍。」 (b) Name the tier in the line of the chosen job, for example 「三取二 · 门电路：随时能做。」: add `tier` to each job in mod-5.js (sw mos, vote gate, count adder, sum alu, clock seq, clamp can, hosp spi, unlock cpu, books vhdl, bank fpga, inv mc, patch mod), take the name from SPICE.TIERS in `patch.note`, and leave it out where SPICE.TIERS is missing. By count of characters the longest line fits the phone.

**Files.** src/levels/mod-5.js, src/stages/kernel-engine.js, src/i18n/zh-CN/mod.js

**Verifier.** real=True, worth fixing=True. Confirmed: the start list is the twelve tiers in order, from sw (mos) to patch (mod), and no text of the level, of mod.js or of 说明 says so. The tier names fit: the longest note line stays in one row at 390 px, where there is room for about 31 characters. The first bubble is already in the merged guide under mod-2.

## mod-7 (medium) mod-3 and mod-5, the passing run
**Problem.** The picture each level works for is covered before it can be seen. In mod-5 the fully lit city, the reward of the whole game, stands for about 0.15 seconds before the result card blurs it. In mod-3 the finished battery with the owner's words 「100% · 离线 · 归你所有」 stands for about 0.1 second. Under the card the frames 「从」 and 「到」 of the last command still lie on the battery.

**Evidence.** Normal speed, from the press on 运行测试. mod-5: six lamps lit at 1136 ms, card at 1271 ms (desk); 1107 and 1268 ms (phone). mod-3: caption at 1160 ms, card at 1273 ms (desk). Pictures m5-play4-desk.png, m5-result-desk.png, k-m3-won-desk.png, j-m3-won-phone.png.

**Proposed fix.** In `play()` of kernel-view.js reserve the end of a passing run for the final picture: `hold = result.passed ? Math.min(400, ms / 3) : 0`, `each = Math.min(110, (ms - hold) / F.length)`, paint the end state after the last moment and resolve `hold` later. The run stays at 1.2 seconds, so the card time and the 2-second rule are untouched. In `blit.look` leave out the 从/到 frames after a pass until the next tap.

**Files.** src/stages/kernel-view.js, src/stages/kernel-engine.js

**Verifier.** real=True, worth fixing=True. Reproduced at normal speed: in my measurement the finished picture stands only 38 to 54 ms before the result card comes. With the hold built into a copy it stands about 450 ms in all five levels, no moment of the run is dropped, and the card still comes at 1.26 to 1.28 s, so the 2-second rule is kept.

**Better fix (use this).** As proposed, with one care: `done` must stay set during the hold, or stop() cannot end the run (leaving the level, 「接着改」). In play(): `end(); if (!hold) { done = null; ok(); return; } timer = setTimeout(() => { if (my !== run) return; done = null; ok(); }, Math.max(0, t0 + ms - performance.now()));`. This is the version I tried.

## mod-8 (medium) Finale: scene after mod-5 and epilogue
**Problem.** The epilogue plays outdoors in a thunderstorm (「屋顶挤满了扛小板凳看闪电的人」, the tin shelter, 「那道特别亮！」), but the picture behind 22 of its 23 lines is the basement workshop. Only 「全剧终 · SPICE（完）」 gets the skyline, which shows just this scene: lightning, and people watching from the balcony. The victory scene and the epilogue also run as one dialogue counted 1 to 30. So there is no cut at 「三个月后。」, and one press on 「跳过」 in the victory scene drops the whole epilogue; after that it is only in 剧情回顾.

**Evidence.** src/ui.js:3612 gives the skyline in the epilogue only when `i === seg.lines.length - 1`. That rule came with commit 8c84ea2, when the ending had 6 lines. Picture per line as measured: 1–3 workshop, 4–5 skyline (Rewop), 6–29 workshop, 30 skyline. 跳过 on line 1 led straight to the end card. Pictures f-dlg26-desk.png and f-dlg29-desk.png.

**Proposed fix.** In src/ui.js:3612 use the skyline for the whole segment `epilogue`; optionally also for the narrator lines of `lvl:mod-5:after`, which describe the streets. In `proceedAfterPass` and `playMissedEnding` play the epilogue as a second dialogue after the level's own scene, with the same check of `S.levelToken` in between, so that 跳过 leaves only the scene it is pressed in. No story text changes.

**Files.** src/ui.js

**Verifier.** real=True, worth fixing=True. Confirmed: src/ui.js:3612 gives the skyline only to the last line of the epilogue, so lines 8 to 29 of the 30 stand before the workshop while the text is outdoors. The 跳过 half is smaller, because 剧情回顾 still has the epilogue. No story text changes. Both proceedAfterPass and playMissedEnding must change, and the row 「尾声最后一幕」 in art/scenes/README.md has to follow.

## mod-9 (low) mod-2 谁说了算，写死在硬件里
**Problem.** The five locks do not explain themselves. Tapping one leaves the line at the foot on the chosen card, for example 「动闸：闸真的动了」. What 「改模式位」 does is explained nowhere before the player loses to it.

**Evidence.** In `gate.tap` a lock returns only the new work, and in `gate.look` the note always comes from the chosen card. The first text about the mode bit is the failure message 「总管自己把模式位改成内核，大门白修了。」; the 说明 does not mention it.

**Proposed fix.** Remember the last tapped lock in `ui` and show one line for it until a card is tapped. Drafts that do not give the answer: 改模式位 「谁念了这条，自己就成了内核。」; 关中断 「谁念了这条，别人就插不进来，铃也得等。」; 动闸 「谁念了这条，闸就真的动。」; 记甲账 and 记乙账 「谁念了这条，这本账就能写也能擦。」

**Files.** src/stages/kernel-engine.js, src/i18n/zh-CN/mod.js

**Verifier.** real=True, worth fixing=True. Confirmed: a tap on a lock leaves the note on the chosen card, and nothing explains 「改模式位」 before the failure message does. The drafts are true to the engine, at most 24 characters long, and do not say which lock is needed. They share one line with the note of the chosen card, so the last tap has to decide, as the fix says.

## mod-10 (low) End card and title screen
**Closed, do not do this.** The owner keeps the word 「试玩版」. Decided 2026-12-25.

**Problem.** Right after 「全剧终 · SPICE（完）」 the end card opens with 「SPICE · 试玩版 v2.0」. With all twelve tiers in the game, the word 试玩版 tells the player that he has only finished a demo. The title screen says it too.

**Evidence.** src/i18n/zh-CN.js:291 `ui.end.kicker` and lines 51–52 `ui.title.foot` / `ui.title.footSide`; also README.md:13. Pictures g-end-2500-phone.png and g-title-desk.png.

**Proposed fix.** Drop the word from the three strings, so that they read 「SPICE · v2.0」 and 「v2.0 · 从晶体管到现代计算机 · …」. These are interface words, not story text, but whether the game still counts as a 试玩版 is the owner's call, so ask him first.

**Files.** src/i18n/zh-CN.js, README.md

**Verifier.** real=True, worth fixing=True. True: the end card opens with 「试玩版 v2.0」 right after 「全剧终 · SPICE（完）」. Whether the game still counts as a 试玩版 is the owner's decision, so this is first a question for him. If he agrees, the places are src/i18n/zh-CN.js lines 51, 52 and 291, README.md:13, and tests/e2e.js:1454, which looks for 试玩版 in the title footer.

## mod-11 (low) mod-1 一人一间屋，谁也别串门 (phone)
**Problem.** The first run that the guide asks for fails on purpose. On the phone the second bubble then lies over the first line of the red card. When the last step fails, the open red card covers the lower half of the row 「让路灯」, the very row that is wrong: its rights cannot be read.

**Evidence.** iPhone 13, pictures m1-t1-phone.png and m1-t5run-phone.png.

**Proposed fix.** In `showFail` of src/ui.js start with the folded card while a guide bubble is up: `f._compact = window.innerHeight < FAIL_SHORT_PX || !!S.tut`. The folded card is 44 px high at the foot, so by the measured positions both the bubble and the row stay clear; the player can still open it. I did not try this one.

**Files.** src/ui.js

**Verifier.** real=True, worth fixing=True. Reproduced, on the phone only. Bubble 2 (y 411 to 533) lies over the open red card (508 to 594), and after the last step the open card (531 to 594) covers the row 「让路灯」 (504 to 552). Low.

**Better fix (use this).** The literal `|| !!S.tut` would fold the message in every guided level of the game, also on the desktop where there is room. Limit it: `f._compact = window.innerHeight < FAIL_SHORT_PX || (!!S.tut && isPhone() && isStage(S.level));`. Tried with the same condition in a slightly different form: the card then starts at y 550 and bubble 2 is clear. It does not solve the second half, because the guide is already over when showFail runs after the last step. There one press on the board folds the card; with the folded card at the top (first item of missed) the row 「让路灯」 should then be free.
