# Review of cpu

Tier 8 is well built. The order of ideas is right: op code, a program as numbers in a store, one bus, a jump as a load of the counter, then instruction cards. The live sentence of the walker and the red cards are the best teaching in the tier.

A player from tiers 1-7 will understand the bus, the program counter and the cards. He is let down in four places (all high):
- The guide of level cpu-5 lets a wrong register pass and then says something false.
- In level cpu-2 on a phone the guide asks for a pin that is hidden.
- In levels cpu-5 to cpu-7 on a phone the program list is 1.6 lines high, and in cpu-5 and cpu-7 the register values lie under the toolbar.
- Level cpu-4 asks for the codes of JZ and JMP, never shows them in readable form, and has no guide.

Difficulty: cpu-1 and cpu-2 are easy, cpu-3 is more wiring, cpu-4 is a spike (mostly from the missing codes and guide), cpu-5 relaxes, cpu-6 and cpu-7 rise well. The hints of cpu-5 to cpu-7 lead to three stars.

Known points:
- Number switches that only count up: low, because a tap on a table row sets all switches (cpu-13).
- The netlist of the machine shown only in cpu-1 to cpu-4: right as it is. In cpu-5 to cpu-7 the live text is the 汇编, and the machine is the same fixed board. No change needed.

No brief of levels cpu-1 to cpu-5 says anything false. The only finding on owner text is cpu-10: the story slots of cpu-6 and cpu-7 are empty.

How it was checked: every level opened on both sizes. The guides of cpu-1, cpu-2 and cpu-5 were walked with mouse and finger. The references of cpu-1 to cpu-4 were wired by finger, and my own programs were judged before I read the solutions of cpu-6 and cpu-7. Phone means 390x664 (devices['iPhone 13']); the tier's browser suite uses 390x844, where most of the phone faults do not show. Fixes marked 'tried' were injected into the open page only; the repository is unchanged. Finding ids are not level ids; see the field level.

## Works well, do not change
- The order of ideas: codes and a decoder, a program as numbers in a store with a counter that turns the pages, one speaker on the bus, a jump as a load of the counter, then cards. Twelve switches by hand in cpu-2 before mnemonics in cpu-5 is the right lesson in the right order.
- The live reading beside the twelve switches (「机器读成 ADD R0,R0」, 「加寄存器」, 「用不着」): it shows what the machine understands, bit by bit.
- The walker: the lit road of the instruction and one sentence for each beat, above all 「Z = 1，跳到第 12 行。可是机器会去第 8 行」. Keep the wording.
- The red cards: tape, beat, line and both values; loops (「…一直在第 2 行到第 4 行之间打转：每一圈 R0–R3 和 Z 都一样，出不来了」), unknown Z, unloaded registers, and the clash by name (「R1 和 X1 一起在总线上说话，撞车了」) with the red bus and the pill 「撞车」.
- After a failed run the board, the list, the registers and the 逐拍记录 stand at the beat that went wrong, and a tap on a row goes back to any beat.
- The given program of cpu-4 with Xiaofu's remarks, and the OUT between SUB and the second JZ: it makes remembering Z necessary instead of telling the player to do it.
- The small twists: 20 does not fit into a register that ends at 15 (cpu-5), b = 0 needs no test because 16 a leaves nothing in four bits (cpu-6, the step for the stars), AND #8 on a copy to find the sign (cpu-7).
- The editing of programs: a tap puts a card in, a jump waits for a tap on its line, arrows show every jump, jump numbers move along when lines are put in or moved, − and ＋ count on when held.
- Checking every pair after the tapes, so that a program made only for the shown numbers fails, with its own clear sentence.
- Part cards on hover or tap (ALU4 with its F1F0 list, EX with Z and CAL, DEC24), and table rows that set all switches.
- The hints of cpu-5, cpu-6 and cpu-7: each leaves one real step and leads to three stars.
- The wide layout of the program levels on a computer and the layout on a phone held sideways, where the whole list and the strip are visible together.
- The netlist of the machine only in cpu-1 to cpu-4 and the 汇编 as the live text in cpu-5 to cpu-7: do not add a second text there.

## cpu-1 (high) cpu-5
**Problem.** The guide never secures the register, so a player who follows it to the letter builds a broken loop and is then told that it works. Step 3 「点这张卡片，寄存器和数都能改。先装个 3 试试。」 waits for exactly MOV R2,#3, but the new card says MOV R0,#0 and R2 was named only in the bubble that has just gone. After pressing ＋ three times the guide stands still without a word. Step 4 「接着放 OUT，报 5。再放 SUB，R2 减 1。」 disappears the moment the SUB card is tapped, while the card still says SUB R0,#1 (and OUT may still be #0). The only sentence that asked for R2 is gone. The last bubble then says 「这个圈现在只转三次，只报三台。」, which is false on that board.

**Evidence.** Played with mouse and finger. After three presses on ＋: line 0 = MOV R0,#3, bubble 3/8 still there. After the SUB card: bubble 5/8, program MOV R2,#3 / OUT #5 / SUB R0,#1. Following the rest gives JZ 5 / JMP 1; 「走一拍」 then says 「R0 ← ? − 1 = ?，Z = ?」, 「Z 还是未知，跳不跳说不准」, 「行号是未知，机器不知道该念哪一行」, and bubble 8/8 shows the false sentence. Code: until 'work:line:2:SUB' in src/levels/cpu-5.js; fresh() in src/isa.js starts the first SUB as R0,#1.

**Proposed fix.** src/levels/cpu-5.js: name the register in step 3, e.g. 「点这张卡片来改：收的换成 R2，数用 ＋ 改成 3。」 (until stays work:word:0:MOV R2,#3). Split step 4 in two: 「放 OUT，点 ＋ 改成报 5。」 until 'work:word:1:OUT #5'; 「放 SUB，收的也换成 R2：每报一台，R2 减 1。」 target card:SUB, until 'work:word:2:SUB R2,#1'. Nine bubbles, and every later sentence is then true. Adapt follow() in tests/e2e-cpu.js.

**Files.** src/levels/cpu-5.js, tests/e2e-cpu.js

**Verifier.** real=True, worth fixing=True. Real, high. Reproduced on desktop and phone: after three presses on ＋ the line says MOV R0,#3 and bubble 3/8 stands still without a word; after the SUB card the guide jumps to 5/8 while the line says SUB R0,#1. The new bubbles take one or two rows and no short last row. follow() in tests/e2e-cpu.js must follow the nine steps.

## cpu-2 (high) cpu-2 (phone)
**Problem.** On a phone the twelve switches for line 3 stand open from the first second, although they are needed only in bubble 4. The board keeps 235 px, and the goal line and the two-line live chip leave 127 px of it free. The tap on CNT4 asked for in bubble 1 puts the counter under the live chip: only its top edge can be seen. Bubble 2 「从 Q 拖到程序存储器的 A。」 then asks for a pin that is not on the screen. Panning to Q pushes A out; the guide says 「要找的东西移出视野了。」 and its button 「适配视图」 hides Q again. This is the second level of the tier, with the guide on.

**Evidence.** 390x664: canvas y 185-420, goal 195-229, live chip 356-410. X1 is placed at (320,480): D at y 354, Q and LD at 368, CLK at 383. The pointer driver of the repository gives up there with the guide on ('could not bring (260, 520) into view'). Tried in the browser: with the three switch rows hidden the canvas is 185-564, the pins of X1 stand at y 433-461 and nothing covers them.

**Proposed fix.** src/ui-program.js switches() and src/styles/cpu.css: at max-width 640 px fold the block to its caption 「第 3 行 等你来填」 as a 44 px button (aria-expanded). It opens on a tap and when the guide reaches the step with target rom:XROM.3, and then stays as the player leaves it.

**Files.** src/ui-program.js, src/styles/cpu.css

**Verifier.** real=True, worth fixing=True. Real, high on low phones (390x664); fine at 390x844. The canvas is y 185-420, the live chip (356-410) lies over the pins of X1 (354-383), and panning to Q pushes A under the goal line. With the switch rows folded the guide's steps can be done at once. The block has to open by itself for step 4 (`rom:XROM.3`) and then stay open, as the fix says.

## cpu-3 (high) cpu-5, cpu-6, cpu-7 (phone)
**Problem.** On a phone the program is edited through a slit. The three-line goal, the mode row, the strip of the chosen line and two rows of cards leave the list 71 px (1.6 lines) when a MOV, ADD or SUB card is chosen. A 9 or 12 line program and its jump arrows cannot be seen. The line the player has just tapped is not brought back into view when the strip grows, so it vanishes behind the strip; this happens at 390x844 too. In 看机器 of cpu-5 and cpu-7 the values of R0-R3 and Z and the tape lie under the toolbar and nothing scrolls: the player steps the machine and cannot read its registers.

**Evidence.** cpu-7 with its 12 lines at 390x664: goal 74 px, strip 158, cards 113, list 71 (170 with nothing chosen, 121 with a jump). Tap line 3: strip shows 「3 JZ」, 0 % of line 3 visible. At 390x844 tap line 7: 0 % visible. Register values at y 608-627 (cpu-5), 607-626 (cpu-7), 587-606 (cpu-6); the toolbar starts at 600. pick() in src/stages/asm-view.js calls render() but not show(sel). DESIGN-v18 §11 had promised that the text folds to one line.

**Proposed fix.** (1) src/stages/asm-view.js pick(): call show(sel) after render(). (2) src/styles/stage-asm.css for data-fit=tall: the goal chip above .asm on one line with an ellipsis (the full text stays in 任务); while a line is chosen hide its name and bits (the list shows both) and put up, down and delete beside 收; .asm-board max-height 34vh below 760 px of height. Tried with injected styles: list 71 → 161 px, and registers, Z and tape of cpu-7 are fully visible (y 533-575).

**Files.** src/stages/asm-view.js, src/styles/stage-asm.css

**Verifier.** real=True, worth fixing=True. Real, high. cpu-7 at 390x664: list 70-71 px, tapped line 0 % visible; at 390x844 line 7 shows 0-29 %; in 看机器 the register values lie under the toolbar. Trial at 390x664: list 161 px, tapped line 100 %, registers, Z and tape whole. A phone 844 px high only needs show(sel). On a 360 px phone a plain version of the idea still wraps to three rows, and the layout for low stages has the same trouble (see `missed`).

**Better fix (use this).** show(sel) after render() in pick() at every size, and this CSS (measured with every line of cpu-5 and cpu-7: list at least 161 px at 390x664, 137 px at 360x640, 224 px at 393x727, tapped line always whole, buttons stay 44 px wide except 42 px in the last block). It keeps the note 「十六行都用满了，先删掉一条」 (.asm-bits.bad) visible and leaves 390x844 as it is. `orientation:portrait` is on purpose: a phone on its side is only 750 px wide and shows no goal line.
@media (orientation:portrait) and (max-height:760px) { .canvas-wrap:has(.asm:not([data-fit="wide"])) > .goal-chip { white-space:nowrap; overflow:hidden; text-overflow:ellipsis; display:block; } }
@media (max-height:760px) {
.asm[data-fit="tall"] .asm-board { max-height:34vh; }
.asm:not([data-fit="wide"])[data-mode="edit"] .asm-strip:not(.none) { display:flex; flex-wrap:wrap; align-items:center; gap:5px 4px; padding-left:3px; padding-right:3px; }
.asm:not([data-fit="wide"])[data-mode="edit"] .asm-strip:not(.none) .asm-part { gap:4px; }
.asm:not([data-fit="wide"])[data-mode="edit"] .asm-strip:not(.none) .asm-row { display:contents; }
.asm:not([data-fit="wide"])[data-mode="edit"] .asm-strip:not(.none) :is(.asm-name, .asm-bits:not(.bad)) { display:none; }
.asm:not([data-fit="wide"])[data-mode="edit"] .asm-strip:not(.none) .asm-seg.edit { order:1; }
.asm:not([data-fit="wide"])[data-mode="edit"] .asm-strip:not(.none) .asm-part:nth-child(n+2) { order:2; }
}
@media (max-width:400px) { .asm[data-fit="low"] .asm-strip .asm-seg button { min-width:42px; } .asm[data-fit="low"] .asm-modes button { padding:0 10px; white-space:nowrap; } .asm[data-fit="low"] .asm-count { display:none; } }
Also saved as docs/handoff/review/asm-strip.css.

## cpu-4 (high) cpu-4
**Problem.** The boss of the hardware half asks for a circuit that recognises JZ and JMP by OP3…OP0, but their codes are nowhere in readable form. The list 程序 shows only names, the code table of level cpu-1 has five other codes, and the listing of cpu-2 has no jump. The player can get them only from hex in the netlist header (… 70C …), from the colour of four thin wires after walking 7 and 11 beats, or from hint 3. There is also no guide at all (tutorial: []), although 走一拍, the tapes, the chip EX with CAL, WR and RD, and the instructions IN, OUT, JZ and JMP are all new here. The sentence that explains the whole task, 「Z = 1，跳到第 12 行。可是机器会去第 8 行」, is met only by a player who happens to step seven times.

**Evidence.** Screens of cpu-4 on both sizes; sheet() in src/ui-program.js builds each line from number, I.show(x) and note only. DESIGN-v18 §3.4 prints this very listing with its bits. Tried in the browser: four bits in front of each instruction fit the 285 px panel and no note is cut; 0111, 0111, 1111 stand out against 0011 of OUT, and the common 111 stays the player's own find.

**Proposed fix.** src/ui-program.js sheet(): add a span with I.bits(x).slice(0, 4) before the name; src/styles/cpu.css .pg-pl columns 20px 34px 78px 1fr. Add two bubbles to src/levels/cpu-4.js: 「按「走一拍」，走到第 7 行的 JZ，看看它会去哪里。」 target step, until stepped:7; 「EX 把前几关的零件装在了一起。点一下它，看 Z 和 CAL 说的是什么。」 target comp:XEX, until next. For the first one UP.target must know 'step' (P.walk.stepButton), and the walker in bar() must send ctx.tutEvent('stepped:' + W.k), as asm-view.js does.

**Files.** src/ui-program.js, src/styles/cpu.css, src/levels/cpu-4.js

**Verifier.** real=True, worth fixing=True. Real, high. On desktop and phone 0111 and 1111 are nowhere readable (only as hex in the netlist), the level has no guide, and 「Z = 1，跳到第 12 行。可是机器会去第 8 行」 comes only after seven steps. The code column (20/34/78/1fr) cuts no name and no note. Two parts of the fix do not work as written: src/ui.js 738 gives UIProgram.create no tutEvent, so 'stepped:7' never arrives; and a bubble at target `step` lies on the very sentence the player should read, on desktop and phones, as does the EX bubble that would follow it.

**Better fix (use this).** The code column as proposed. For the guide: (1) pass tutEvent to SPICE.UIProgram.create in src/ui.js 738; (2) turn the order round: first 「EX 把前几关的零件装在了一起。点一下它，看 Z 和 CAL 说的是什么。」 (comp:XEX, next), last 「按「走一拍」，走到第 7 行的 JZ，看看它会去哪里。」 (step, stepped:7); (3) let UP.target('step') return the whole foot, P.walk.stepButton.closest('.pg-foot'), so the bubble stands above the sentence and the buttons. Tried on 1440x900, 390x664, 390x844 and 360x640: the sentence stays free and the guide ends at beat 7. Adapt follow() in tests/e2e-cpu.js.

## cpu-5 (medium) cpu-2
**Problem.** Bubble 4 「第 3 行是空的。十二个开关一位一位拨：前四位说做什么，后四位是数。」 says neither which instruction is wanted nor the one new rule of this step: the first bit is 1 when the instruction uses the number in its own line. Level cpu-1 has just taught ADD = 0001, so the natural answer is 0001 0000 0011. The machine reads 「ADD R0,R0」, 「加寄存器」, 「用不着」, and the bubble stays for good. On a phone neither the wanted instruction (the goal is cut to 「接好取指：RST 让机器从第 0 行念起，每来一次 …」) nor the listing with its examples is on this tab.

**Evidence.** Dialled 0001 0000 0011 on both sizes: bubble 4/5 stays, because until data:XROM.3 is exact. The rule is printed only in hint 3. DESIGN-v18 §3.2 even lists this word among the expected mistakes.

**Proposed fix.** src/levels/cpu-2.js bubble 4: 「第 3 行要写 ADD R0,#3。ADD 是 0001，要用本行的数，最前面一位就拨成 1。后四位是这个数。」 (the number 0011 stays the player's step). src/ui-program.js switches(): show the wanted instruction in the caption until it is reached, e.g. 「第 3 行 要写 ADD R0,#3」, from a field in the level.

**Files.** src/levels/cpu-2.js, src/ui-program.js

**Verifier.** real=True, worth fixing=True. Real, medium. Dialled 0001 0000 0011 on desktop, 390x664 and 390x844: 「机器读成 ADD R0,R0」, bubble 4 stays for good; on the phone the goal line is cut before the instruction (the list in 任务 softens it a little). The new bubble takes three rows and the caption fits on the phone.

## cpu-6 (medium) cpu-1
**Problem.** The first bubble of the tier points at the wrong table. 「先看看表：0001 是 ADD，0010 是 SUB。」 rings the 真值表, whose OP column shows only names. The 操作码表 with the codes is scrolled away and stays away during bubbles 3 to 6, which speak about OP1 and OP2 and ask 「哪些行该是 1？」. Also, that table explains AND as 「每一位都是 1 才得 1」 and OR as 「有一个 1 就得 1」. Read literally that is wrong for a four-bit result (the 真值表 has 12 与 10 = 8).

**Evidence.** Desktop 1440x900: only the rows 0101 and 0110 of the 操作码表 are left at the top edge. Phone: no code is visible at all, only ADD, SUB, MOV … in the ringed table. Code: target 'truth' in src/levels/cpu-1.js; tutReveal in src/ui.js centres that table; UP.target knows only rom:.

**Proposed fix.** src/ui-program.js: keep the node of codes() and return it for target 'codes'. src/ui.js tabForTarget(): 'codes' → 'info'. src/levels/cpu-1.js: bubble 1 gets target 'codes', and the two table texts become 「同一位都是 1 才得 1」 and 「同一位有 1 就得 1」.

**Files.** src/ui-program.js, src/ui.js, src/levels/cpu-1.js

**Verifier.** real=True, worth fixing=True. Real, medium. While the ring is on the 真值表 the rows ADD, SUB and MOV of the code table show 0 of 30 px on desktop and four rows show 0 of 44 px on the phone. The AND and OR sentences are wrong for four-bit numbers (9 AND 5 = 1). With target `codes` and tabForTarget all five rows are visible at 1440x900, 390x664, 390x844 and 360x640.

## cpu-7 (medium) cpu-3
**Problem.** BUF4 and DEC24 stand in the 零件栏 for the first time, no earlier level unlocked them, and the two bubbles speak only about TREG4 and the clash. The cards show only the code names. The hints talk of 「二四译码器」 and 「三态门」, words the player sees only after hovering, or on a phone after placing the part and tapping it. The rule that each new part is introduced with guidance is not met in the level that needs the most wiring.

**Evidence.** BUF4, DEC24 and TREG4 occur in no other level file than src/levels/cpu-3.js. Bubbles 1/2 and 2/2 read on both sizes. The part card of DEC24 appears on hover (desktop) or on tapping the placed part (phone).

**Proposed fix.** src/levels/cpu-3.js: two more bubbles with until next: 「二四译码器：A1A0 是几，第几根 Y 就是 1。四个里只点一个名，正好用它。」 target palette:DEC24; 「N 会一直说。三态门管住它：EN = 1 才放它上总线。」 target palette:BUF4. Neither prints the step that hint 3 leaves (NUM to OFF).

**Files.** src/levels/cpu-3.js

**Verifier.** real=True, worth fixing=True. Real, medium. BUF4 and DEC24 stand in the 零件栏 for the first time here, without a 「新」 mark and without a word except the part card. Both new bubbles fit (two rows) on 390x664, 360x640 and desktop and do not give away the step that hint 3 leaves.

## cpu-8 (medium) cpu-3
**Problem.** Hint 1 leads away from the stars. It says 「“谁说”和“谁听”是两件事，各要一个二四译码器。」 The player who does so has the cleanest board (3 parts, 16 wires) and gets one star. The reference replaces the second decoder by 2 NOT and 4 AND (8 parts, 24 wires), which no hint mentions. CONTRACT §6 wants a player who has read all three hints to reach three stars. On a phone the three-star way also costs eight more wires.

**Evidence.** Run in the game: 电路通过, one star, 成本 33 against 标准 30 「还能更好」, 延迟 9 against 9, 零件数 3 against 8. DESIGN-v18 §3.3 lists it as 「两个二四译码器」 (cost 33, delay 9) → one star.

**Proposed fix.** src/levels/cpu-3.js: par { cost: 33, delay: 9 }, and take the three-part board as the reference (parts, nIn, speak, off and hear are already in the file). Checked with runLevel: with par 33 both the new and the old reference get three stars. Adapt the numbers in docs/LEVELS.md and tests/cpu.test.js. If par 30 is to stay, hint 1 must not name the decoder for 谁听.

**Files.** src/levels/cpu-3.js, docs/LEVELS.md, tests/cpu.test.js

**Verifier.** real=True, worth fixing=True. Real, medium. Engine: the three-part board that hint 1 describes costs 33 with delay 9 and gets one star; the reference is 30/9. docs/CONTRACT.md 782 wants three stars for a player who has read all three hints. With par 33 both boards get three stars and no other board changes its result for the worse. More places to change: docs/DESIGN-v18-cpu.md (rows 22 and 50, §3.3, line 873), docs/LEVELS.md 189, tools/design-v18 (levels, check, search).

## cpu-9 (medium) cpu-5, cpu-6, cpu-7
**Problem.** What an instruction card does is written, but a phone player can never read it. The nine sentences asm.*.desc (JZ: 「最近一次加、减、与、或算出来是 0，就跳到那一行；不是 0，就接着念下一行。」, IN: 「…纸带空了，机器就停在这里等。」) are used only as the title tooltip of the card, so even with a mouse they come late and small. The strip shows just 「IN 收」, and 说明 does not list the instructions. IN is new in cpu-6, AND and OR are new as cards in cpu-7, and both levels have no bubble.

**Evidence.** Phone: the IN card held for 0.9 s shows nothing and is then simply put in; none of the sentences is on the page. The only use in the code is title: t('asm.' + name + '.desc') in src/stages/asm-view.js line 28. manual.asm.1 to 6 explain Z and the four bits, not the nine cards.

**Proposed fix.** src/stages/asm-view.js sheet(): under 逐拍记录 add a section 指令 with one row for each card of level.palette: code, name, nickname, asm.<name>.desc, in the look of the 操作码表 (.pg-codes in src/styles/cpu.css). The sentences exist already. In src/levels/cpu-6.js add one bubble: 「IN 是新卡片：从纸带收下一个数，装进寄存器。」 target card:IN, until next.

**Files.** src/stages/asm-view.js, src/styles/cpu.css, src/levels/cpu-6.js, src/i18n/zh-CN/cpu.js

**Verifier.** real=True, worth fixing=True. Real, medium. The nine sentences are used only as a title (asm-view.js line 28); a held finger shows nothing and 说明 does not explain single cards. IN is new in cpu-6 and AND, OR are new as cards in cpu-7, neither with a word. 任务 has room for the section.

## cpu-10 (medium) cpu-6, cpu-7
**Problem.** These are the only two main levels of all twelve tiers without a client, a 题面 and any dialogue. After the climax of cpu-5 (the doors open) the player gets two bare exercises, the boss of the tier has no reason in the story, and the outro of the tier comes only after them. This misses the owner's rule that levels are tied to the story.

**Evidence.** A scan of text/story.zh-CN.json finds client, brief, before and after empty for cpu-6 and cpu-7 and for no other level. In the game the panel 任务 starts with 目标 and the header has no 委托.

**Proposed fix.** For the owner, not for an engineer: fill the four slots of both levels in text/story.zh-CN.json (who needs the product, who needs the common divisor). The goal lines already say everything the player must know, so nothing in the level files has to change.

**Files.** text/story.zh-CN.json

**Verifier.** real=True, worth fixing=True. Real. cpu-6 and cpu-7 are the only main levels with empty client, brief, before and after. It is the owner's text: ask him, do not write it. tests/cpu.test.js expects these slots to be empty and must change together with the text.

## cpu-11 (medium) cpu-5, cpu-6, cpu-7
**Problem.** Two numberings of the same program stand side by side. The program list, the walker, the jumps and the red cards count lines from 0; the numbers beside the text in 汇编 count from 1. In a tier whose main idea is the line number, 「第 6 行」 on the red card is another instruction in the text beside it, and in the guided level the text shows line 4 as JZ 4, which reads as a jump to itself.

**Evidence.** cpu-6 without MOV: the red card says 「第 6 行报的是 R2」. In 汇编 line 6 is JMP L2, and OUT R2 has the number 7. cpu-5 in step 5 of the guide: list 「3 JZ 4」, text 「4 JZ 4」. Code: renderGutter() in src/ui.js counts from 1 for every kind of level.

**Proposed fix.** src/ui.js renderGutter() and lineMsg(): on levels with stage 'asm' number the lines that hold an instruction from 0 and leave lines with only a remark or a name blank. The test for 'holds an instruction' is already written in parse() of src/stages/asm-engine.js.

**Files.** src/ui.js, src/stages/asm-engine.js

**Verifier.** real=True, worth fixing=True. Real, low to medium. cpu-6: line 4 of the program list is SUB R1,#1, and 汇编 calls the same instruction 「第 5 行：“R9” 这里要写 R0 到 R3…」 after a slip.

**Better fix (use this).** As proposed, but count every line that holds a statement, also a faulty one. assemble() drops faulty lines, so numbers taken from its result would be wrong for every line after a typing mistake, exactly when the player needs them.

## cpu-12 (low) cpu-1, cpu-3, cpu-4 (phone)
**Problem.** A second row of the 零件栏 with only one card (cpu-1, cpu-3) or three cards (cpu-4) takes 57 px from the board on a phone. In cpu-4 only 177 px of board stay free between the goal line and the walker, and wiring the reference took 11 pans.

**Evidence.** Measured at 390x664 with the cards removed in the open page: 零件栏 123 → 66 px, canvas of cpu-4 221 → 278 px, canvas of cpu-1 and cpu-3 358 → 415 px.

**Proposed fix.** Data only, six cards each: src/levels/cpu-1.js without MUX, src/levels/cpu-3.js without OR, src/levels/cpu-4.js with DLATCH, DFF, NOT, NAND, AND, OR. No reference uses a card that goes. The one-star variant with a MUX that DESIGN-v18 lists for cpu-4 would go; adapt its check if a test builds it.

**Files.** src/levels/cpu-1.js, src/levels/cpu-3.js, src/levels/cpu-4.js

**Verifier.** real=True, worth fixing=True. Real, low. One card alone takes a second row of 57 px. With the shorter palettes the references keep three stars and every recorded wrong answer still fails; a saved board that uses a removed part gets the normal message logic.notAllowed.

## cpu-13 (low) cpu-1, cpu-3
**Problem.** The number switches A, B and N go up by one per tap and in no other way: fifteen taps to reach 15, fifteen to go back by one, and holding does nothing. It rarely hurts, because a tap on a row of the 真值表 or 步骤表 sets all switches, but it discourages trying one's own numbers.

**Evidence.** cpu-1 on desktop: two taps 0 → 1 → 2, held for 1.5 s: 3, wheel only zooms, right button does nothing. Code: toggleInput() in src/ui.js adds 1. On a phone the slot is 32x21 px, too small for a − and a ＋ half.

**Proposed fix.** src/editor.js, where the tap on a wide switch sends toggleInput: a press that stays (450 ms) counts on at eight a second, as − and ＋ of the program strip already do (spin() in src/stages/asm-view.js). With a mouse, a click on the lower half of the slot may count down.

**Files.** src/editor.js, src/ui.js

**Verifier.** real=True, worth fixing=False. True but harmless: toggleInput only adds 1, and this concerns only A and B in cpu-1 and N in cpu-3. One tap on a row of the 真值表 or 步骤表 sets all switches, which is also what a player does to check a failing row.

**Better fix (use this).** If it is done at all, only let a held press count on. Leave out 「a click on the lower half counts down」: a hidden rule that makes a click in the middle of a small slot a gamble.
