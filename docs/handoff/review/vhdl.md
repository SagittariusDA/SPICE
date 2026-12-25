# Review of vhdl

Tier 9 is well made and true to its subject: four different tasks on one card screen, runs of about 1.2 s at most, and very good failure messages. All 38 recorded wrong answers give a precise sentence and mark the card or beat. The weakness is where the rules are told: several that the player needs stand only in the design document or in mouse tooltips.

- vhdl-2 is the worst case. Its key rule (the first arrow that holds wins) is told nowhere. A player with the right idea in the second place gets exactly the same failure as without it.
- vhdl-4 never says what ALM, WHO, OTHER and MINE mean, or what 「记一页」 does.
- On a phone, no card of vhdl-3 or vhdl-4 explains itself.
- Guidance: all four levels do have bubbles (10, 3, 3, 2), but only vhdl-1 guides by doing. The other three are press-next only, although vhdl-2 is the first level of the whole game with state tables.
- vhdl-3 is guessable, rather too easily: the first failure gives away the exact beat.
- Difficulty: vhdl-1 is easy, vhdl-2 is a wall, vhdl-3 is easier than vhdl-2, and vhdl-4 is a fair boss once its names are explained.
- Phone: the four screens fit at 390x664, 320x568 and sideways; on the last two there is no picture, by design. One real fault: in vhdl-1 the ring of the guide lies on the wrong element at heights of 553, 640 and 664 px (it is right at 785 and 844).

No brief of the owner is false or leaves out something the player must know, so no finding touches the owner's text.

What I played: vhdl-1 along its bubbles, vhdl-2 and vhdl-3 by finger from the failure messages, and vhdl-4 by finger up to the first wrong lamp. Not checked: real devices (only Chromium with phone profiles), and the test suites, as instructed. The worktree is unchanged; my scripts and pictures are in (未保留) vhdl/.

## Works well, do not change
- Failure messages: all 38 recorded wrong answers give a precise sentence (board or day, beat, wanted and real value), mark the card, cell or beat, and bring it into sight. Keep their form; finding vhdl-7 only takes two numbers out of one of them.
- vhdl-1's guide by doing: the ring goes from the cell to its choices in the strip, the pin choices carry notes (天线, 按钮, 灯, 拨码开关), and the last two statements are left to the player.
- vhdl-1's joke as data: the reset pin with three names, and the compiler's answer to 「重来」. The third star for putting the slow comparison last is a good second look.
- vhdl-2's idea: two small machines instead of nine states, with the wanted curve beside them. Taps that fill in the obvious (a new condition gets its goal at once) save work.
- vhdl-3's idea of rules that wrongly accuse good boards (「冤枉了 2 号…规格书只管到 12，再往后各走各的。」), and its star ladder: eight cards, seven cards, then a round of ten beats.
- vhdl-4: one module used twice and wired crosswise, statements whose order never matters, the lamp of the attacked side not judged, and messages such as 「它看的 OTHER 就是自己的账。」 and 「RED 绕了一圈又在等自己，中间没有寄存器，谁也停不下来。」
- The hints go from idea to method to a last nudge, none prints the whole answer, and all three fit on the phone's hint card at 390x664.
- Phone screen: the goal, cards, strip and run button fit without sideways scrolling, no typing is needed, and the red card leaves the strip free. Leaving the picture out on very low screens is the right choice, because the numbers stand in 任务.
- The complete VHDL text stands live beside the cards, so the player always sees what a card means in the real language.
- The owner's briefs, dialogues and 历史档案 fit their levels; nothing in them needs a change.

## vhdl-1 (high) vhdl-2
**Problem.** The rule that decides this level is not told in the game: when both arrows of a state hold, the first one wins. A player who finds the right idea (the state with 耗电 0 stays while the patrol is there) and puts it into the free second place gets exactly the same failure as without it, so he concludes the idea was wrong. Hint 3 (「耗电 0 的那个状态还差一条：巡逻机还在，又赶上冒，它该怎么办？」) leads straight into this trap.

**Evidence.** Engine line 175 takes the first arrow that holds. Only docs/DESIGN-v19-vhdl.md §5.2 says so ('The first condition that holds wins'). Bubble 1 (「…看见什么就去哪里。没写，就站着不动。」), the card tip, the heads 「要是 / 就去 / 再要是 / 就去」, the hints, 说明 and the story do not; only the word elsif in the VHDL text implies it. The rule cannot be avoided: I enumerated all 343 arrow pairs per state beside the noise ring. A1 has exactly one right table (来了→A2, then B2 时→A0) and A2 exactly one (来了→A2, then B2 时→A1); both are wrong in the other order. Played on the iPhone 13 and checked with the game's own judge: A2 with only 「B2 时→A1」 gives 「“来了不走”第 7 拍，巡逻机在：耗电该是 0，实际是 1。」, and with 「再要是 来了 就去 A2」 added behind it gives the identical sentence (picture (未保留) vhdl/v2p-6-guard-second.png).

**Proposed fix.** 1) src/levels/vhdl-2.js, bubble 1: 「一行是一个状态：站在这里耗多少电，看见什么就去哪里。两条都成立，走前一条；都不成立，站着不动。」 2) src/i18n/zh-CN/vhdl.js: vhdl.head.elsif and vhdl.slot.c2 「再要是」 → 「不然要是」 (which is what elsif means), and end vhdl.card.state.tip with the same rule. Hint 3 can stay as it is. Re-export the translation source afterwards.

**Files.** src/levels/vhdl-2.js, src/i18n/zh-CN/vhdl.js

**Verifier.** real=True, worth fixing=True. Real, high. A2 with 「B2 时→A1」 first and 「来了→A2」 second fails at the same beat with the same sentence as A2 without the second arrow, and no text in the game says that the first arrow that holds wins. The new bubble has 50 characters in three rows; the head 「不然要是」 is not cut at 390 px. Tried in one copy with vhdl-4, vhdl-5 and vhdl-8.

## vhdl-2 (high) vhdl-4
**Problem.** The boss level asks the player to wire and combine names that nobody has explained. OTHER, MINE, RED, ALM, WHO, K1, K2 and EV appear without a meaning, and two cards that are new in this tier (「记一页」, 「寄存器」) come without a word of introduction.

**Evidence.** On the phone the strip offers 「ALM WHO K1 K2 RED S1 S2 …」. The port table says only 「OTHER 12 根」, 「MINE 12 根」, 「RED 1 根」. The card 「记一页」 reads MINE <= MINE(7 downto 0) & EV when rising_edge(CLK) and ALM = '1'; (picture (未保留) vhdl/sheet-v4play.png). The meanings stand only in the comments of the VHDL text. On the desktop they are cut off: the text box shows 298 of 672 px and the line ends at 'CLK, ALM, WHO, K1, K2 : in std_lo'. On the phone they are in another tab. The two bubbles (「同一个模块用两次：一号账房一个，二号账房一个。」, 「里面只写一遍，两边都照着做。」) name neither pins nor cards. vhdl-1 does this right: its pin choices carry a small note (天线, 按钮, 灯, 拨码开关), and the view already prints a note when there is one.

**Proposed fix.** 1) src/stages/vhdl-engine.js: give CHANNEL and NETS a note and pass it on in options(): ALM 告警, WHO 身份, K1 钥匙 1, K2 钥匙 2, EV 要记的事, OTHER 对方的账, MINE 自己的账, RED 红灯, BOOK1 一号账, BOOK2 二号账. The strings go into src/i18n/zh-CN/vhdl.js; vhdl.pic.alarm, vhdl.pic.who, vhdl.pic.key and vhdl.book.1/.2 already exist. 2) rowOf(): show the same note under OTHER / MINE / RED in the port table. 3) src/levels/vhdl-4.js: add to bubble 1 「OTHER 是对方的账，MINE 是自己的账，RED 是自己的灯。」 and add two bubbles at add:body.log and add:body.reg that say what the two cards do, in the words of their tips.

**Files.** src/stages/vhdl-engine.js, src/i18n/zh-CN/vhdl.js, src/levels/vhdl-4.js

**Verifier.** real=True, worth fixing=True. Real, high. On the phone the strip offers 「ALM WHO K1 K2 RED S1 …」 and the port table has no meanings. Tried: small notes in the choices and under the names, and the longer bubble 1; all fits at 390x664, 360x640, 390x844 and desktop, the choices stay 44 px high.

**Better fix (use this).** Do 1), 2) and the sentence for bubble 1. Leave out the two extra bubbles at add:body.log and add:body.reg: the note line of vhdl-3 stands in the card the moment it is added and says the same, on every level and also without the guide.

## vhdl-3 (high) vhdl-3, vhdl-4
**Problem.** What a card does can only be read in a mouse tooltip on its 「＋」 button. With a finger it cannot be read at all, and once a card is placed it never explains itself on any device. The player of vhdl-3 is asked to choose mishaps without being told what a mishap does.

**Evidence.** src/stages/vhdl-view.js line 288 puts the tip into the title attribute only, and the file has no handler for a held finger, although the design (§3.2) promises 'A long press shows the tip'. A finger held for 1.2 s on 「＋时钟抖动」 at 390x664 and 390x844 shows nothing. After placing 「畸形暗号」 the strip says 「这张卡没有可换的词。」. These rules stand nowhere else (bubbles, hints, 说明): 「断网 n 拍。之后一直断着，直到「联网」。」, needed because the start bench has a 联网 card and the three-star answer drops it; 「接下来 n 拍每拍只有 6 ns，平常是 10 ns。别的都不动。」; 「254 个里抽一个，不重样，抽完再从头来。」; and in vhdl-4 the tips of 「记一页」 and 「寄存器」. At 390x664 the wave after a run also leaves out the row 「联网」, so the player cannot see that the net stays down.

**Proposed fix.** src/stages/vhdl-engine.js, blocks(): give every row of a code block note = T('card.' + form + '.tip'). src/stages/vhdl-view.js, rowHtml(): print it as a small second line inside the chosen card. A card that was just added is chosen, so the player reads the tip at the right moment, and the list scrolls, so no other layout changes. In drawStrip() show nothing instead of strip.fixed for cards without words. Style the line in src/styles/stage-vhdl.css.

**Files.** src/stages/vhdl-view.js, src/stages/vhdl-engine.js, src/styles/stage-vhdl.css

**Verifier.** real=True, worth fixing=True. Real, high. After 「畸形暗号」 the strip says 「这张卡没有可换的词。」, a long press on ＋ shows nothing, and the rule of 断网 stands nowhere else. Tried: the note line in the chosen card is fully visible, 18 px in one row, 36 px in two rows at 360 px width.

## vhdl-4 (high) vhdl-1
**Problem.** On phones the guide of the tier's first level points at the wrong thing twice. When a step moves on to its next cell, that cell is scrolled out of sight and the ring lies on the strip of words. In step 6 it circles 「电池铺 —」 of the row KEY; a tap there opens the wrong cell and the step does not go on. The player can recover only by scrolling on his own.

**Evidence.** Measured in the guide: step 6 after ID, and step 7 after 喊话 and after 自家. 390x664 (iPhone 13 in the browser): the cards end at y = 492, the ring centres are at y = 510, 496 and 511. 375x553: cards end at 381, rings at 389 and 400. 360x640: cards end at 468, rings at 487. The wanted cells are port.3.b2, port.2.b3 and port.3.b3. At 412x785 and 390x844 it is right, which is why tests/e2e-vhdl.js (390x844) does not see it. Cause: target() in vhdl-view.js moves to the next cell of the step, but the frame scrolls a target into sight only when a step begins (tutReveal in showStep, src/ui.js 4243). Pictures: (未保留) vhdl/ring-phone-club-go.png and ring-phone-store-go.png.

**Proposed fix.** src/stages/vhdl-view.js, target(): remember the cell asked for last; when E.todo() names another one, call reveal() on that cell once (not on every call, or the player could no longer scroll). Add 390x664 to tests/e2e-vhdl.js with the check that the centre of the target lies inside .vh-cards or the strip's choices, whichever the step means.

**Files.** src/stages/vhdl-view.js, tests/e2e-vhdl.js

**Verifier.** real=True, worth fixing=True. Real, high on low phones. At 390x664 the wanted cells show 5, 19 and 4 of 46 px and the ring lies on the strip; at 375x553 15, 38 and 4 of 46. With one reveal per new cell in target() every cell is whole; desktop and 390x844 do not change.

## vhdl-5 (medium) vhdl-2
**Problem.** The difficulty jumps here. After the filling-in of vhdl-1 the player gets state tables for the first time in the whole game. He must invent two machines, eight arrows, a condition on the other machine and the order of arrows at once, with three bubbles that only talk. vhdl-3, which comes later, is easier to pass.

**Evidence.** No earlier level has states with arrows, and the word 状态机 occurs in no other level. All three bubbles are until: 'next'; the first level of every other tier guides by doing. By finger on the phone: vhdl-3 passed after 18 taps from its messages alone. vhdl-2 needed 12 taps for the noise ring, 21 for the way down and 35 for the way up, and at 40 taps it was still failing (finding vhdl-1).

**Proposed fix.** Guide the easy half by doing and leave 甲机 to the player. In src/levels/vhdl-2.js add three steps between bubbles 1 and 2: add:B.state until work:three (「乙机管噪声：每三拍冒一次，要三个状态。点「＋」加两个。」), cell:B.2.v until work:burst (「冒的那一拍耗电 1：把最后一个状态的耗电改成 1。」), cell:B.0.c1 until work:ring (「乙机谁也不看，一拍走一步：三行的条件都选“总是”。」; edit() already fills in the goal, so the ring closes by itself). In src/stages/vhdl-engine.js add the three names to DONE and CELLS and let todo() know block B (it knows only port). The real steps (up only with 乙机's burst, and the guard of the lowest state) stay the player's.

**Files.** src/levels/vhdl-2.js, src/stages/vhdl-engine.js

**Verifier.** real=True, worth fixing=True. Real, medium. The three bubbles only talk, on the first state machine of the game. The three doing steps were played on phone and desktop: ＋ twice, 耗电 1, three times 「总是」, the ring closes by itself, and 甲机 stays the player's. Needs the reveal of vhdl-4 on phones, and todo() must know block B.

## vhdl-6 (medium) vhdl-2, vhdl-4
**Problem.** The run is a film of about 0.1 s a beat, and afterwards only the failing beat can be seen. That beat shows the wrong result but not its cause, which lies one or more beats earlier. The player cannot step back; he can only press run again and watch the same flicker.

**Evidence.** Measured at normal speed: 98 to 110 ms a picture. vhdl-2, 「“来了不走”第 7 拍」: 甲机 stands in A1 and the lit arrow is the one it takes next (「来了」); nothing shows that it left A2 by 「B2 时」 in beat 6, which is the mistake (picture (未保留) vhdl/v2p-6-guard-second.png). vhdl-4, 「“改一号账”第 7 拍：二号的灯自己灭了，两把钥匙还没一起按。」: the page was changed in beat 5, visible for 0.1 s, and the beats of the day are listed nowhere (the sheet has only a sentence per day). A click on the curve or on a digit of the sheet does nothing.

**Proposed fix.** src/stages/vhdl-view.js: keep the list of frames of the last run. After the run, a tap on the left or right half of the picture goes one beat back or forward, with small arrows beside 「第 k 拍」 as the sign. It only calls drawPic(result, F[i]) again; the engine's scene() can already draw every beat. Style in src/styles/stage-vhdl.css.

**Files.** src/stages/vhdl-view.js, src/styles/stage-vhdl.css

**Verifier.** real=True, worth fixing=True. Real, medium. At normal speed the beats follow after 107-110 ms and only the last one stays; in vhdl-2 (A1 leaves by 「B2 时」) the cause is one beat earlier. Tried: tap left or right half, label 「‹ 第 k 拍 ›」; works in vhdl-2 and vhdl-4 on phone and desktop and lights the arrow of that beat. Two details: the beat label drops out when the name of the day is long, so check that the arrows still show for 「来了不走」 on the phone; and clear the film in rest() and update().

## vhdl-7 (medium) vhdl-3
**Problem.** The level is guessable, but the first press of 「运行测试」 on the untouched start bench already gives the recipe: which board, which mishap, which beat and which count. That is as much as the last hint and more than hint 2, so building the test bench becomes copying a sentence.

**Evidence.** First run: 「3 号混过去了。装上门以后：断网第 8 拍，时钟一抖，CNT 从 7 掉回 0。还有 5 号也混过去了。」 Hint 2 says only 「3 号怕断网数数的时候时钟抖」; the 7 to 8 comes in hint 3. Following the message word for word caught board 3 after 14 taps and passed after 18. A vaguer message would not turn the level into blind search. With the game's judge, 好暗号, 连续断网 1, 时钟抖动 6 to 9, 畸形暗号, 掉电毛刺 and the two rules pass, so shaking the clock through the outage is enough, and the exact beat becomes a matter of the third star.

**Proposed fix.** src/i18n/zh-CN/vhdl.js, vhdl.run.slip3: 「3 号混过去了。装上门以后：断网断到一半，时钟一抖，CNT 就掉回 0。」 Keep the 7 and 8 for hint 3 and leave the message of board 5 as it is. The recorded wrong answers only look for 「3 号混过去了」, so they still hold; update the table in docs/DESIGN-v19-vhdl.md §5.3.

**Files.** src/i18n/zh-CN/vhdl.js, docs/DESIGN-v19-vhdl.md

**Verifier.** real=True, worth fixing=True. Real, low to medium. The untouched bench answers 「3 号混过去了。装上门以后：断网第 8 拍，时钟一抖，CNT 从 7 掉回 0。还有 5 号也混过去了。」, and the same sentence comes for every wrong length, so it also answers the one question hint 3 leaves (断网该断几拍). The vaguer message does not make a blind search: 时钟抖动 6 gives three stars, 7 to 9 two.

**Better fix (use this).** Same idea with two more words, because a player who did shake the clock in the middle of the outage would otherwise read exactly what he has just done: 「3 号混过去了。装上门以后：断网断到一半，有一拍时钟一抖，CNT 就掉回 0。」

## vhdl-8 (low) vhdl-2, vhdl-1
**Problem.** Three phrases can be misread. In the goal of vhdl-2, 「每拍降 1 到 0；走了，冒一次升 1 到 2」 can be read as 'falls from 1 to 0, rises from 1 to 2' instead of 'by 1, down to 0, up to 2'. The conditions 「来了」/「没来」 do not match the goal, the messages and the curve, which say 巡逻机在/不在; after the patrol has come and gone, the condition that holds is still called 「没来」. In vhdl-1, bubble 4 calls the code 「四位数」, which in Chinese means a number of four decimal digits, while the test table shows 5, 10 and 11.

**Evidence.** Goal text in src/levels/vhdl-2.js; vhdl.if.near and vhdl.if.away against vhdl.run.near1/near0 in src/i18n/zh-CN/vhdl.js; the test “路过” (011000000000); bubble 4 「暗号是四位数：CODE 和 KEY 都改成 4 根线。」 in src/levels/vhdl-1.js. The goals are level data, not the owner's story text.

**Proposed fix.** Goal of vhdl-2: 「…底数从 2 起：巡逻机在，每拍减 1，减到 0；走了，冒一次加 1，加到 2。」 (62 characters instead of 60). vhdl.if.near/away: 「在」/「不在」. Bubble 4 of vhdl-1: 「暗号是四位二进制数：CODE 和 KEY 都改成 4 根线。」

**Files.** src/levels/vhdl-2.js, src/levels/vhdl-1.js, src/i18n/zh-CN/vhdl.js

**Verifier.** real=True, worth fixing=True. Real, low. All three phrases can be read wrongly as described. The new goal, 「在」/「不在」 and 「四位二进制数」 fit at 390x844, 1440x900 and 1024x600, no short last row.

## vhdl-9 (low) vhdl-1, vhdl-2, vhdl-3, vhdl-4
**Problem.** When a level is passed, the sentence that says what the run found is never shown. vhdl-3 loses its pay-off (which boards were bad, and when they were caught). Its third star (2400 beats) depends on the length of one round, which the screen never shows either.

**Evidence.** The engine writes 「3 号第 19 拍露馅，5 号第 2392 拍露馅，四块好板一次也没冤枉。」, 「改了 630 次账，每次对方都当场亮灯。」, 「三块板子 1536 种情况全对。」 and 「巡逻机怎么来、怎么去，都试过了，一拍不差。」. With the reference solutions I checked that none of them is on the page after a pass. In src/ui.js, runStage() prints res.message only on a failure and showResult() never does. The mc levels (src/stages/lanes-engine.js) write such sentences too.

**Proposed fix.** src/ui.js, showResult(): for a stage level print res.message as one line under the stars when it is not empty. Optional: in blocks() of src/stages/vhdl-engine.js add the length of a round to the title of the mishaps, e.g. 「倒霉事：一圈一圈地灌（一圈 11 拍）」.

**Files.** src/ui.js, src/stages/vhdl-engine.js

**Verifier.** real=True, worth fixing=True. Real, low. After a pass the sentence is nowhere on the page. Eight levels write one (vhdl-1 to 4, mc-1 to 4, 15-37 characters). With the line under the stars the card grows from 460 to 529 px at 390x664 and still needs no scrolling.

## vhdl-10 (low) vhdl-1, vhdl-2, vhdl-3, vhdl-4
**Problem.** Opened on a level of this tier, 说明 states rules that are false here. It is low only because the 任务 panel lists the right star goals.

**Evidence.** Second star in 说明: 「门电路和其他层级的关：成本（NAND 当量）不比标准答案高」; third star: 「门电路和其他层级的关：延迟也不比标准答案长」. In this tier the pairs are 语句/延迟, 状态/箭头, 卡片/拍数 and 语句/亮灯晚几拍. The opening 「每一关都有一张真值表…用零件和导线搭出电路」 does not fit either: there are no parts, no wires and no truth table.

**Proposed fix.** src/ui.js, manualSection('play'): on a stage level replace the second and third star lines by the level's own two goals (the ones UIStage.starGoals already lists) and leave out manual.goal.1 and manual.goal.2, since the tier's own section follows directly. This helps every stage tier at once.

**Files.** src/ui.js, src/i18n/zh-CN.js

**Verifier.** real=True, worth fixing=True. Real, low. 说明 opened in vhdl-3 speaks of 真值表, 零件和导线, NAND 当量 and 延迟. Tried with the level's own lines (「★★ 卡片 ≤ 7 张」, 「★★★ 两块都抓到 ≤ 2400 拍」) and without goal.1 and goal.2: right and shorter. It helps cpu-5 to 7, fpga, mc and mod too.
