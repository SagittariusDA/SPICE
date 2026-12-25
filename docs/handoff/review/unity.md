# Review of unity

Tiers 5-12 share one good frame: header, amber 目标 box, 星级, toolbar, live text beside the picture, one result card. The stages inside it have drifted apart, mostly in words, colours and tables; none of it needs a redesign. I opened tier 5 and tiers 8-12 level by level, tiers 8-12 on desktop and iPhone 13, and measured all 11 voltage levels. Beyond drift, four things are wrong or missing for the player:
- A tier 10 style rule breaks the 任务 panel of tiers 6-7 and the end card.
- 说明 describes a parts-and-wires game on all 20 stage levels.
- mod-2 to mod-5 open without any guidance.
- Three result cards promise a later use of a part that never comes.

One rule per difference, using the best existing form as the model:
- Chosen = cyan ring (tiers 9-11).
- Test table = heading 测试 with wanted and actual side by side (多核).
- Words 期望 / 实际 (tiers 1-5).
- Star lines 「X ≤ n 单位」.
- Restoring the start = 还原.
- Help and editing = the VHDL strip and vhdl.manual.1.
- Stepping through a replay = chevrons with the number between them (fpga-3, 步骤表).

Cheapest set of edits:
- One pass over the strings of five tiers.
- Small edits in four style sheets.
- Five small places in src/ui.js.
- Four `tutorial` arrays.
- One added function in the stage interface, so the player's own parts can appear with name, icon and NAND cost.

I tried the fixes for unity-1, 3, 8, 9 and 10 in a copy of the page or in the open page; they work. The worktree is unchanged. Pictures are in (未保留) unity/shots/.

## Works well, do not change
- One frame for every level of tiers 5-12: header with 委托, amber 目标 box, 星级, toolbar with 提示 and 运行测试, live text at the right with one status line, three tabs on phones. Each tier keeps its own name for the middle tab (电路, 程序, 卡片, 芯片, 时间图, 机房).
- The strip of the VHDL tier is the best way of editing a table: tap a card, its words stay in a row, the choices stand below, ↑ ↓ and 「删掉」 beside them. Use it as the model.
- The picture answers at once while one edits: the lit road through the tree of fpga-1, the time chart of 多核, the switching chain of mod-4.
- Wrong is never shown by colour alone: ✗, hatching or a sentence that names the exact place goes with it.
- The test rows of tier 12 that replay their moment, 走一拍 with 逐拍记录 in the program levels, and the step chip of tier 5.
- The live 「现在 n」 beside the star lines of the voltage levels.
- The red card stands where it hides least (at the head on fpga-1 and fpga-2, at the foot elsewhere) and names the first thing that went wrong.
- One result card for all levels: 指标 / 你的 / 标准, 再优化一次, 下一关. The titles 电路通过, 程序通过 and 测试通过 fit what was made.
- The guide bubbles of tiers 9-11: short, on the thing itself, always with 关闭教程. 撤销 and 重做 are on every stage.

## unity-1 (high) can-1 … can-6, spi-1 … spi-5, end card
**Problem.** A style rule of tier 10 breaks the 任务 panel of all 11 voltage levels and the last card of the game. The stars leave their two lines and stand in a column in the top-left corner. A dark strip 47 px wide lies over the whole height of the panel and hides the heading 任务, half of the client's picture, the first characters of 目标 and of 零件数 / 平均功率, and the left column of 打印纸. On 「主线到此结束」 the big star lies at the card's left edge, over the closing sentence, and the total 195 is cut at its foot.

**Evidence.** src/styles/stage-storm.css line 2 `.st { position:absolute; inset:0; display:flex; flex-direction:column; … background … }` and line 5 `.st > *` are not limited to the stage. The same class name is used by the star lines (src/ui-analog.js:79) and by the end card (src/ui.js:3408). Strip measured on can-1: desktop 11,72 47x817, iPhone 13 7,119 47x538. Pictures: shots/cmp-st.png and shots/cmp-end.png (left: now; right: rule limited). A second leak of the same kind: `.k-table` of stage-kernel.css hits the sections `.vh-block.k-table` of vhdl-1, 2 and 4 (13 px type instead of 14 px).

**Proposed fix.** Rename the bare class. In stage-storm.css every `.st` followed by blank . > : { , or [ becomes `.storm` (38 places). In storm-view.js lines 68 and 186, 'st st-gates' and 'st st-boards' become 'storm st-gates' and 'storm st-boards'. Tried in a copy: star lines and end card are right again, and fpga-3/fpga-4 are identical to the pixel on desktop. Do not only prefix with `.stage-storm`: that raises the specificity and changes fpga-3/4 (tried). In stage-kernel.css write `table.k-table`. Rule: every class in src/styles/stage-*.css carries the prefix of its kind. Add one small unit test over these files that fails on a class without it.

**Files.** src/styles/stage-storm.css, src/stages/storm-view.js, src/styles/stage-kernel.css

**Verifier.** real=True, worth fixing=True. Reproduced on the voltage levels and the end card, desk and phone: the star boxes are absolute and lie over the whole height of 任务 and over the closing sentence. The rename tried in a copy puts everything right, and fpga-3 and fpga-4 look identical on both sizes. The second leak is real too (`.vh-block.k-table`, src/stages/vhdl-view.js:284). It is more complete than mod-1, so use this version and make only this one change.

## unity-2 (high) cpu-5 … cpu-7, vhdl-1 … vhdl-4, fpga-1 … fpga-4, mc-1 … mc-4, mod-1 … mod-5 (all 20 stage levels)
**Problem.** 说明 explains another game. On these 20 levels it says that every level has a truth table, that one must 「用零件和导线搭出电路」, how to drag parts and pins, what the wire colours mean, and that ★★ is the NAND cost. There one edits cards, cells, rules or a list, and the stars count 语句, 补丁, 同或门, 屋子 and so on. In tiers 11 and 12 说明 never says how to edit, nor that a row of the test table can replay its moment. The tier's own notes stand below that and all at once: on mod-1 the player already reads the rules of the last night (mod-5).

**Evidence.** src/ui.js manualSection('play') (from line 4963) prints manual.goal.1-3, manual.mouse.1-6, manual.touch.1-7, manual.colors.* and manual.stars.1-3 on every level; only `<tier>.manual.i` (or the bus/asm notes of tier 8) belongs to the level. Read in the game on mod-1 (desktop) and cpu-5 (phone). manual.touch.7 names the tabs 「任务 / 电路 / 网表」; on mod-1 they are 任务 / 机房 / 清单. The third tab teaches SPICE netlists, also where the live text is VHDL, 配置 or 清单. Keys that do exist are written nowhere: 1-4 for the pulse width (storm-view.js:189), arrows in the chart of 多核 (lanes-view.js:277).

**Proposed fix.** Model: vhdl.manual.1, which says in a few words how to choose, change, add, move and remove. In manualSection, when isStage(S.level): (1) the tier's section first, the note of this level's own machine on top. (2) Instead of goal, mouse, touch and colours, one list manual.stage.1-4, for example 「点一格，再挑一个换上去；带＋的是添一张，「删掉」是去掉一张。」 「挪错了按「撤销」，画面和文本一起退回去。」 「运行以后看「任务」里的表：✗ 是没对上的，能点的行一点就回放那一刻。」 「会写的也可以直接改文本，画面跟着变。」 (3) Of the keys only those that work there, plus the two above. (4) Make manual.stars.2/.3 true for every level: 「★★ 「任务」里「星级」的第二行也做到」 「★★★ 三行都做到」.

**Files.** src/ui.js, src/i18n/zh-CN.js

**Verifier.** real=True, worth fixing=True. Confirmed: on stage levels 说明 speaks of a truth table, parts, pins, wire colours and NAND cost that do not exist there. The tier's own notes come last and all at once, so mod-1 already shows the rules of mod-5. Same function as mc-5.

**Better fix (use this).** As proposed, with three corrections. (1) Keep the present texts manual.stars.1 to .3 on the board levels, where they explain the NAND cost and, in .3, the leakage; use the general star lines only on stage levels. (2) How to edit differs from stage to stage (knobs in mod-4, jobs in mc-2, pulses in fpga-3), so put it into each machine's own note, and check every general line on all 20 levels, or 说明 is false again. (3) First show the notes of this level's own machine; in tier 12 these are 1-2 for mod-1, 3-4 for mod-2, 5 for mod-3, 6-7 for mod-4 and 8 for mod-5. One change together with mc-5.

## unity-3 (high) mod-2, mod-3, mod-4, mod-5
**Problem.** The four last levels each bring a new machine (locks and a gate, block commands, weights, a job list with rights) and open without one word of guidance. Every level of tiers 9-11 opens with 2 to 10 bubbles, and mod-1 has 6. Rules the player needs are not on the stage. mod-2: the boss may drop what is written in 甲账. mod-3: 搬 works row by row, so later rows read what was just written. mod-4: how 备用电 is reckoned. mod-5: every ten seconds unfinished work starts again; the red dashed lines have no caption, yet ★★ reads 「0 件活被清掉重来」 as if this were known.

**Evidence.** Number of `tutorial` steps read from the game: vhdl 10/3/3/2, fpga 6/3/3/3, mc 7/3/3/3, mod 6/0/0/0/0. No bubble appears on mod-2 to mod-5, desktop or iPhone 13. Before the first run the rules stand only in 说明 (mod.manual.4, .5, .7, .8) and in hints (mod-2 hint 3, mod-3 hint 2, mod-5 hint 1). docs/DESIGN-v22-mod.md line 644 gives as reason that the stage is new on mod-1; the drawing code is shared, but the machine and the moves are new on each level.

**Proposed fix.** Model: the three 'next' bubbles of mc-2, mc-3 and fpga-2. Add `tutorial` arrays (until:'next', the run step until:'ran') to the four level files. No other code is needed: the item ids work as targets. I showed these bubbles in the open page on both sizes and they stand well. mod-2: lock:sw 「点一条指令就给它上锁：锁上以后，只有内核能念。」; card:0 「有人请内核动闸，就从 1 号卡往后念。点一张卡，再点带＋的卡，新卡就插在它后面。」; run 「甲账在总管的服务器上，它可以收了不写。先运行一次，看它怎么钻空子。」 mod-3: add:fill 「一条命令动一整块。画和擦一行 1 拍，搬一行 2 拍，每条命令另加 1 拍。」; add:copy 「搬是从头一行往后一行一行做的，刚写下的行，后面还能再读到。」 mod-4: w0 「每处的四个数各乘一个权重，加起来就是分数，分高的先切过来。」; case:0 「每切一处，备用电加上它的存电，减去它的用电。哪一步成了负数，全城就黑了。」 mod-5: job:sw 「哪路空了，就从名单头上找第一件能做的，不往后看。」; no target 「每到红线，也就是整十秒，没做完的活从头再来。」; right:total (on phones better tab:right, not tried) 「点一下门牌换一档：不许、只读、读写。」

**Files.** src/levels/mod-2.js, src/levels/mod-3.js, src/levels/mod-4.js, src/levels/mod-5.js

**Verifier.** real=True, worth fixing=True. The same finding as mod-2, confirmed: no guide step on mod-2 to mod-5. Its drafts must not be added on top of those of mod-2. One gives too much: 「搬是从头一行往后一行一行做的，刚写下的行，后面还能再读到。」 is word for word the first sentence of hint 2 of mod-3 and the trick of that level.

**Better fix (use this).** Use the merged set written under mod-2 (tried on both sizes). It also says how to frame a block and how to step through a run, which this set leaves out, and it includes the line about the rights (「门牌」) from this finding, with the phone solved.

## unity-4 (high) seq-6, spi-4, spi-5
**Problem.** The result card makes a promise that is not kept. For 两格存储器（RAM2）, 上电复位（POR） and 时钟（CLKGEN） it says 「这一层级用不上它，后面的层级会用到。」, but none of the three returns in any later level. The processor boards take RST and CLK from plain switches. This breaks the game's own sentence 「你造出来的东西会变成新零件」 (说明, 零件).

**Evidence.** Read on the cards after passing the three levels (picture shots/unlock-spi-5-desktop.png). Checked over all 107 levels: RAM2, POR and CLKGEN stand in no other palette, no `locked` list and no solution. ACC, announced with the same words, does come (cpu-2). The comment in src/logic.js above LIB.POR says that no 零件栏 offers them yet and no engine runs them.

**Proposed fix.** First make the sentence true. In src/ui.js:3243 show ui.result.partLater only when a later level has the part in `palette` or `locked`; otherwise a new string, for example 「它收进了零件库，在「说明」里随时能看。」. Then keep the promise where it is cheap (optional): on the read-only machine board of cpu-5 to cpu-7 draw the inputs RST and CLK as the chips POR and CLKGEN (drawing only, a branch in _drawIn, src/editor.js:2812), and give the job 「自己的钟」 in mod-5 the CLKGEN glyph (see unity-5).

**Files.** src/ui.js, src/i18n/zh-CN.js, src/editor.js

**Verifier.** real=True, worth fixing=True. Reproduced on the three result cards and checked over all 107 levels: RAM2, POR and CLKGEN stand in no later palette, `locked` list or solution. For ACC the same sentence is true. I would call it medium, not high: one false line on three cards, and nobody gets stuck. The new sentence is true, because the tab 零件 of 说明 lists every unlocked part.

**Better fix (use this).** Do only the sentence: ui.result.partLater when a later level has the part in `palette` or `locked`, otherwise the new string. Leave out the optional chips on the boards of cpu-5 to cpu-7 and the glyph in mod-5; that is more drawing code for little gain.

## unity-5 (medium) cpu-5 … mod-5
**Problem.** What the player built vanishes after cpu-4. From cpu-5 on no level gives a part, and from vhdl-1 on none is shown as a chip with its name, picture or cost, although these levels are made of them. The look-up table is a tree of the player's 二选一选择器. The cache compares with the player's 同或门 (the owner's texts of fpga-1 and mc-2 say both). The twelve jobs of the finale are one from each tier, which the player is never told. The thread 'what you build becomes a part' breaks off in the middle of the game.

**Evidence.** No level from cpu-5 to mod-5 unlocks a part; no view in src/stages/ uses partIcon. On screen: mc-2 has 「同或门 n」 as plain text, fpga-1 draws 15 unnamed selectors, mod-5 shows 「三取二」「算余量」「限压」「自己的钟」 with unrelated icons. docs/DESIGN-v22-mod.md §3.5 lists the job of each tier. partIcon(type) in src/ui.js:308 already draws every part, and SPICE.LIB holds the costs: MUX 4, XNOR 5, MAJ 6, FA 9, SUB4 40, REG4 45, CNT4 60.

**Proposed fix.** One addition to the interface of the stages, then labels; no rule of any level changes. (1) src/ui.js:730 passes `part: (type) => ({ svg: partIcon(type), name: lib(type).name, cost: lib(type).cost })`, and apiOf() in src/ui-stage.js hands it on as api.part. (2) mod-5, the note line of a chosen job: 「三取二：你的三人表决器（MAJ）。随时能做。」; likewise 物理开关 NMOS, 数电池 FA, 算余量 SUB4, 限压 DZ, 自己的钟 CLKGEN. (3) mc-2, gauge: XNOR glyph and 「同或门 n · 5n NAND」. (4) fpga-1, state line: MUX glyph and 「15 个二选一选择器 · 60 NAND」. (5) If time allows: gate glyphs on the slice heads of fpga-2 and CNT4 on its counter; MUX, a gate and DFF on the ＋ cards of vhdl; REG4 on 隔板 of mc-1. Items 2 to 4 give most for least.

**Files.** src/ui.js, src/ui-stage.js, src/stages/kernel-engine.js, src/stages/lanes-engine.js, src/stages/lanes-view.js, src/stages/fabric-view.js, src/i18n/zh-CN/mod.js, src/i18n/zh-CN/mc.js, src/i18n/zh-CN/fpga.js

**Verifier.** real=True, worth fixing=False. Only partly true, and a wish more than a defect. cpu-5 to cpu-7 do show the player's own board with its chips, the brief and a bubble of fpga-1 name the tree of selectors, and mc-2 counts 「同或门」 as its star. That no new part is unlocked there follows from the design, because tiers 9 to 12 have stages of their own. The one real loss, that the twelve jobs of the finale come one from each tier, is mod-6. The fix touches nine files and rewrites the same note line as mod-5 and mod-6.

**Better fix (use this).** The tier name in the note line (「三取二 · 门电路：…」) and the first bubble, both from mod-6, are enough.

## unity-6 (medium) all 20 stage levels (cpu-5 … mod-5)
**Problem.** The same button 清空 does two different things. On boards it removes the player's parts. On stages it brings back the opening state, which is often not empty (the lamp of fpga-2, the shared hall of mod-1, the full list of mod-5). The words around it are wrong there: the tooltip says 「清空自己放的零件和导线」, the screen reader hears 「清空电路」, and on a full list of twelve jobs the game answers 「画布上没有可以清空的东西。」.

**Evidence.** onClear in src/ui.js (about line 1809) calls the stage's clear(), and src/ui-stage.js:50 sets `ed.work = engine.empty(level)`. Pressed on all 20 levels: it always restores the opening state. Strings: ui.tool.clear, clearAria, clearTitle, ui.toast.cleared, ui.toast.nothingToClear (src/i18n/zh-CN.js:160-184).

**Proposed fix.** Rule: 清空 = the board becomes empty, 还原 = back to how the level began. On a stage use own strings: label 「还原」, title and aria 「回到这一关开局的样子」, toasts 「已还原。」 and 「现在就是开局的样子。」. The keys are chosen in src/ui.js where R.clear is built (about line 1512) and in the stage branch of onClear.

**Files.** src/ui.js, src/i18n/zh-CN.js

**Verifier.** real=True, worth fixing=True. Reproduced: on a stage 清空 restores the opening state (in mod-5 the full list of twelve), and on an untouched stage the game says 「画布上没有可以清空的东西。」. The tests find the button only by its testid `clear`, so new words break nothing.

**Better fix (use this).** As proposed, and give the button on stages another picture than the eraser too, because phones show only the picture. It must not look like 「撤销」.

## unity-7 (medium) mod-1 … mod-5
**Problem.** The test table of tier 12 is the only one without a heading, and it is the only one that forgets what was wanted as soon as a run is over: its last column is 要求 before the run and 结果 after it. After a failure one reads 「座椅 读 0x0120 ✗ 每分 14 次」 and no longer that it should be 「放倒 3 档」, or 「供电所看总用电量 让它改成了 ✗」 without 「照常」. To compare, the player must remember the old table or change something so that it comes back.

**Evidence.** src/stages/kernel-engine.js lines 179, 305, 427, 506 and 610: `head: [ …, T(result ? '….h.got' : '….h.want') ]`. src/stages/kernel-view.js sheet() (about line 196) appends only a bare table. Every other tier from 5 on shows a heading (步骤表, 纸带, 测试, 真值表, 四拍一行 …), and vhdl, fpga-1/2 and mc keep wanted and actual side by side.

**Proposed fix.** Model: the sheet of 多核 (查什么 / 要求 / 实际 with ✓ or ✗, heading 测试, src/stages/lanes-view.js:407). Always give three columns: what, wanted, got (empty before a run), plus the mark. In mod-1 join 谁 and 做什么 into one cell (「座椅 读 0x0120」). Put the heading in the frame's `sec-h` form, with one shared key instead of vhdl.sheet.title and mc.view.tests.

**Files.** src/stages/kernel-engine.js, src/stages/kernel-view.js, src/i18n/zh-CN/mod.js

**Verifier.** real=True, worth fixing=True. Confirmed in all five machines: the last column changes from 要求 to 结果, so after a failure the wanted value is gone, and the table has no heading. I tried three columns with the mark and the heading in the 270 px panel and on the phone: nothing spills. The mod-1 table grows from 906 to 1142 px and its first failing row moves down to y 858 of 889 at 1440x900, so keep the gap above the heading small. Take the head words 要求 and 实际 at once, so that unity-12 need not touch them again.

## unity-8 (medium) fpga-1 (phones with a low window: iPhone 13, 360x640)
**Problem.** On an iPhone 13 the 0 or 1 in all 16 cells, the very value the player fills in, is cut in half: the upper row shows the top half, the lower row the bottom half. The four line buttons are cut by the toolbar, and the row 试拨 is out of sight. This is the first screen of tier 10. Editing a table looks clean on phones in every other tier.

**Evidence.** 390x664: cell 298-346, digit 331-353; content 56 px in 46 px. The same at 360x640; 390x844 and Pixel 7 are fine. Pictures shots/fpga1-iphone13.png and shots/fpga1-pixel7.png. Cause: src/stages/fabric-view.js:120, `ch = Math.max(50, Math.min(62, H * 0.158))`, while three rows of type need 58.

**Proposed fix.** Tried in a copy: `Math.max(58, …)` in fabric-view.js:120 and `min-height:276px` instead of 268px for `.fb .fb-tree` in stage-fabric.css:26 show all digits whole. To win the 8 px back, drop `min-height:57px` of `.fb-table .fb-job` on a low stage; it only keeps an empty row under the VHDL line.

**Files.** src/stages/fabric-view.js, src/styles/stage-fabric.css

**Verifier.** real=True, worth fixing=True. Reproduced on the low phone windows (390x664 and 360x640): the 0 or 1 of all 16 cells is cut in half. Tried in a copy (58 instead of 50, 276 px instead of 268 px): every digit is whole. Take the three parts together, because the first two alone cost 8 px that the third gives back.

## unity-9 (medium) mod-1 … mod-5 (and the choices of mc-3)
**Problem.** The mark for 'this is chosen' changes its colour and collides with states. In tiers 9-11 it is a cyan ring. In tier 12 it is an amber ring, but there amber also means 只许内核, 读写 and 氧气阀, and in the whole game it means 目标 and 提示. In mod-2 the four locked instructions look exactly like the one chosen card. In mod-1 the chosen cell, its room and the button 读写 all glow amber. In mc-3 the chosen option takes the colour of its meaning, so green (elsewhere 'right') can mean 'chosen'.

**Evidence.** src/styles/stage-kernel.css lines 29, 33, 36, 49, 51 and 70 use amber for `.on`; line 68 uses it for the lock. src/styles/stage-lanes.css:210 colours `.ln-opt.on` by tone. Seen with the reference loaded and one thing chosen; picture shots/cmp-cyan.png (upper row: now; lower row: with cyan).

**Proposed fix.** Rule: a cyan ring = chosen; amber = goal, hint, wanted value and states. Exceptions stay where cyan already is the signal or the beat (boards, the tree of fpga-1, the list of cpu-5). In stage-kernel.css set `.k-box.on`, `.k-box.btn.on`, `.tab.on::after`, `.cell.on`, `.cell.shut.on` and `.m-gate .card.on` to var(--cyan), and give `.k-box.lock.on` its own quiet amber border without glow. Tried in the page on mod-1, 2 and 5: the chosen thing now stands apart at once. In stage-lanes.css:210 use a cyan border and keep the toned fill.

**Files.** src/styles/stage-kernel.css, src/styles/stage-lanes.css

**Verifier.** real=True, worth fixing=True. Confirmed: in tier 12 chosen, locked, 读写 and 氧气阀 are all amber, so the chosen card of mod-2 looks like the four locked instructions. I tried cyan for the chosen thing in mod-1, mod-2, mod-3 and mod-5: it stands apart at once.

**Better fix (use this).** Only src/styles/stage-kernel.css, as proposed, with one exception: the buttons 「从」 and 「到」 of mod-3 keep amber and cyan (.k-box.btn.from.on stays amber), because these are the colours of their frames on the picture. Leave stage-lanes.css:210 alone: in mc-3 and mc-4 the colour tells the state or the owner, and cyan already belongs to 电池铺 there.

## unity-10 (medium) mod-1, mod-2, mod-4, mod-5 (at 360 px also vhdl-3 and fpga-2)
**Problem.** On phones four of the five titles of the finale are cut with …: 「一人一间屋，谁也…」, 「谁说了算，写死在…」, 「一个不听电网话的…」, 「终战：把总开关还…」. All other level titles of the game can be read on an iPhone 13.

**Evidence.** All 107 levels opened on iPhone 13 and at 360 px and measured (scrollWidth against clientWidth); the room is 172 px and 142 px. Tier 9 solved it for vhdl-3 alone with a rule of its own (src/styles/stage-vhdl.css:186), which still misses by 3 px at 360 px.

**Proposed fix.** One rule for all levels: in buildLevelScreen (src/ui.js:933) set `--n` on the h1 to the number of characters of the title, and in src/style.css under 480 px `.lv .lv-title h1 { font-size:clamp(12px, calc((100vw - 220px) / var(--n, 9)), 17px); letter-spacing:0; line-height:1.35; }`. Remove the rule in stage-vhdl.css. Tried in the page: no title of the 107 is cut, at 390 px and at 360 px. In the trial the rule carried !important, so check the order against the other h1 rules.

**Files.** src/ui.js, src/style.css, src/styles/stage-vhdl.css

**Verifier.** real=True, worth fixing=True. Reproduced on phone widths. I tried the rule without !important: `.lv .lv-title h1` already wins over the other h1 rules, the rule in stage-vhdl.css:186 can go, and of the 107 titles none is cut at 390 or 360 px. The smallest is 12.7 px (mod-1, mod-2 and mod-5 at 360 px). When --n is counted, take half-width letters as about 0.55, so that titles with Latin letters do not get smaller than needed.

## unity-11 (medium) cpu-6, cpu-7
**Problem.** For the owner: these are the only two of the 65 main levels without a client, a brief and dialogue. After the pool story of cpu-5 the player meets two of the harder programs of the tier with nobody asking for them and no reason in the story: the header has no 委托 and 任务 begins with 目标. It breaks the rule that every level is tied to the story.

**Evidence.** text/story.zh-CN.json: client and brief are empty strings and before/after are empty for both; the other 63 main levels have all of them. Seen in the game (picture shots/client-cpu-6-desktop.png). docs/LEVELS.md:181 knows it: the two levels were added by the makers and their story slots are open.

**Proposed fix.** Ask the owner for a client, a brief of one or two sentences and, if wished, two lines of dialogue for each. The slots exist and need no code. What the levels do, as a start for the owner: cpu-6 multiplies pair after pair by adding; cpu-7 finds the greatest common divisor by subtracting. Until then nothing in the game is false, only bare.

**Files.** text/story.zh-CN.json

**Verifier.** real=True, worth fixing=True. True: cpu-6 and cpu-7 are the only two of the 65 main levels without client, brief and dialogue, and docs/LEVELS.md already says that their slots are open. This is the owner's text, so ask him and write nothing in his place. Until then nothing on the screen is false.

## unity-12 (low) tiers 8-12, strings only
**Problem.** The same thing has several names. (a) Wanted and actual: 期望/实际 (tiers 1-5, fpga-1/2), 该报/报了 (cpu-5 to cpu-7), 该是/实际 (vhdl), 要求/实际 (多核), 要求 and 结果 (tier 12). (b) The sentence of the red card: 「应为 …，实际是 …」 on boards, 「该是 …，实际是 …」 in vhdl and fpga. (c) The text of the machine: 「配置文件」 in FPGA, 「配置文字」 with the tab 「文字」 in 多核. (d) Star lines: 「X ≤ n 单位」 almost everywhere, 「…不超过 n …」 on all 8 lines of 多核. (e) Under the result table boards name the metrics (「★★ 成本不超过标准；★★★ 延迟也不超过标准。」), while stages say 「★ 通过 · ★★ 第一项达标 · ★★★ 两项都达标」.

**Evidence.** src/i18n/zh-CN/cpu.js:132-133; vhdl.js:92, 93, 95, 106, 131, 136; mc.js:24, 86-87, 137-138, 184-185, 217-218 and mc.title.net / mc.tab.net; mod.js:49, 85, 101, 115, 136; fpga.js:105-108; src/i18n/zh-CN.js:29 (stage.rule). The sentence ui.result.ruleProgram (cpu.js:148) was written for the programs, but no code uses it.

**Proposed fix.** One pass over the strings, model = the form of tiers 1-5: 期望/实际 in every table and legend (the verb 应报 on the tapes may stay); 「应为 …，实际是 …」 in the messages of vhdl and fpga; 「配置文件」 with the tab 「配置」 in 多核; 「隔板和旁路 ≤ {n} 个」 and so on for its 8 star lines. For (e) build the sentence from the names that resultRows already has: 「★★ {a}不超过标准；★★★ {b}也不超过标准。」 (src/ui.js:3232, src/ui-stage.js). Export the translation source afterwards (node tools/i18n.js export).

**Files.** src/i18n/zh-CN/cpu.js, src/i18n/zh-CN/vhdl.js, src/i18n/zh-CN/fpga.js, src/i18n/zh-CN/mc.js, src/i18n/zh-CN/mod.js, src/i18n/zh-CN.js, src/ui.js, src/ui-stage.js

**Verifier.** real=True, worth fixing=True. The differences are there as listed, but low: 该报 and 报了 mislead nobody. A pass over all the strings of five tiers also has a price, because the browser tests quote some messages.

**Better fix (use this).** One small pass only: 「结果」 becomes 「实际」 in the tables of tier 12 (comes with unity-7); 「该是 …，实际是 …」 becomes 「应为 …，实际是 …」; 「配置文字」 becomes 「配置文件」 with the tab 「配置」; the 8 star lines of 多核 use ≤; the rule under the result table names the two metrics. Leave 该报 and 报了 of cpu-5 to cpu-7, which fit the tape. Search the tests for each quoted word first, and export the translation source afterwards.

## unity-13 (low) mc-1 … mc-4, mod-1, mod-2, mod-3, mod-5
**Problem.** Buttons for the same act look different. (a) Stepping through a run: tier 5 and fpga-3 have ‹ › with the number between them; 多核 has filled triangles ◀ ▶ without a number, and the right one is the play sign of 运行测试 that stands on the same screen. (b) Removing: an outlined red 「删掉」 in vhdl; a filled dark red block at the end of the ＋ cards in mod-2; a bare 「✕」 in mod-3 on phones. (c) All ordinary buttons of tier 12 are filled bright blue, elsewhere they are dark with an outline, so 运行测试 stands out less there. (d) The same right is 「不许进」 in mod-1 and 「不许」 in mod-5.

**Evidence.** src/stages/lanes-view.js:55 (paths 'M13 4v12L5 10z' and 'M7 4v12l8-6z', fill), storm-view.js step() (chevron strokes), stage-kernel.css:28 (`.k-box.btn`), stage-vhdl.css:160-162 (`.vh-act`, `[data-act=cut]`), kernel-engine.js:384 (「✕」 when narrow), mod.js (mod.p.none, mod.f.v.0). Seen on desktop and phone.

**Proposed fix.** Rule: ‹ 第 n 拍 › for stepping, ▶ only for what plays; change the two paths to chevron strokes and put the number of the chosen column between them (it is already known there). Give tier 12 the look of `.vh-act`: dark with an outline for all buttons, red outline for 「删掉」, and write the word on phones too. Use 「不许进」 in both levels.

**Files.** src/stages/lanes-view.js, src/styles/stage-lanes.css, src/styles/stage-kernel.css, src/stages/kernel-engine.js, src/i18n/zh-CN/mod.js

**Verifier.** real=True, worth fixing=True. All four differences are there (seen in pictures and code), but two parts of the fix do not hold. There is no room for a number between the two arrows in the 390 px head row of 多核, where the chosen column is already lit and numbered. Outlined buttons for all of tier 12 are a matter of taste that touches five pages.

**Better fix (use this).** Three small things: chevron strokes instead of the filled triangles in src/stages/lanes-view.js:55, because the right one now looks like 运行测试; the word 「删掉」 instead of 「✕」 on phones in mod-3, if it fits the button; 「不许进」 also in mod-5, in mod.f.note.right and in the new bubble about 「门牌」. Leave the button fill, or judge it together with unity-9 on all five pages.

## unity-14 (low) mod-3
**Problem.** 小伏 is the client of mod-3, but the level shows the neutral clipboard instead of the portrait. In seq-4, cpu-1 and cpu-3 the client 「小伏」 has the portrait, and vhdl-4 「Latot 档案（附注）」 shows Latot.

**Evidence.** The client text is 「小伏（Volty）」. clientFace() in src/ui.js:967 accepts a character's name only alone or followed by a blank. Seen in the 任务 panel.

**Proposed fix.** In clientFace() also accept the name followed by 「（」. Do not change the owner's text.

**Files.** src/ui.js

**Verifier.** real=True, worth fixing=True. Confirmed: the client of mod-3 is 「小伏（Volty）」, and clientFace() accepts a name only alone or before a blank. mod-3 is the only level concerned; 「Latot 档案（附注）」 already shows Latot. tests/artpack.test.js:427-446 repeats the same rule and has to follow.
