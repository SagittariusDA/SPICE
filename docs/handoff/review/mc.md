# Review of mc

Tier 11 is sound. I played all four levels in the built game on desktop and phone. Every reference gives ★★★, there were no console errors, and the failure messages name places and numbers. One level has a real problem: mc-2 never explains its four jobs, 「1 路」 or why several bits change at once. That makes the tier's second level harder to search than its boss (mc-4). The other findings are small text or one-line fixes: the rule table of mc-3 (cause of a failure, price of a step), when a line reads its numbers in mc-1, the untold costs in mc-4, two guide steps, and the order of the 说明 page. I tried most of the proposed words in the open page or the engine for fit and truth; the game's files were not changed.

I found no brief or story line that is false or leaves out something the player must know, so no finding is marked as owner text. The opening words of the mc-2 brief, 「呼应第 2 层门电路主线：」, read like an author's note, but they are true, so that is the owner's choice.

Two things are not in the findings:
- At window widths of 1280 to 1440 px the 配置文字 panel holds 35 characters. The short rule lines of mc-3 therefore break one character too late. Padding to 27 instead of 28 in share.text heals the lines with 'get' or 'inv' alone; the longer ones still wrap.
- I did not run the unit or browser suites, as instructed.


## Works well, do not change
- The picture answers every tap at once, and the same kind of chart carries through all four levels. Keep this one screen language: things to set, chart, strip.
- mc-1: the guide builds the pipeline step by step up to the last red line and then says 「怎么补由你定」. There are honest ways out (a second bypass, a waiting beat, another order). Laying the two boards between each other is left to the player for ★★★.
- mc-2: tapping a column tells one page request as a small story (「…柜台第 1 行放的是频率第 4 页起 4 页」), with = and ≠ on the chips. The all-red start shows at once that the wrong pages come back.
- mc-3: the judge tries every order of events and shows the shortest failing one as a picture. The start reproduces the story's joke exactly: the shop writes 0 and the warehouse still reads 3. Keeping no notes at all fails fairly (120 beats, limit 115).
- mc-4: the map with coloured areas, the live counts of calls and seconds, and the sentence 「最后拼完的是仓库，第 38 秒：等俱乐部喊数，等到第 32 秒。」 lead straight to the bus order. On that map one tap on 俱乐部 brings 38 s down to 33 s and ★★★. Natural compact maps pass, so the boss is a fair one.
- Failure messages are concrete: who, which page, which second, how many cells. Keep them; finding mc-2 only adds one clause.
- Stars and hints: the pars are right (every reference gives ★★★), ★★ and ★★★ ask for different ideas, and the third hint of each level leaves one real step.
- Layouts are clean at 1440×900, 1024×768, 390×844, 390×664 and 844×390. The red card lets taps through to the strip and goes away when the work changes.
- The story fits the levels: each new part answers the last line of the level before (小抄本, 「作废」, then the whole city), and the facts in the 历史档案 match what I know of them. No owner text needs a change.

## mc-1 (high) mc-2
**Problem.** mc-2 does not explain itself. The player gives each of 12 page-number bits one of four jobs, but the level never says what 「挑行」, 「挑格」 and 「不看」 do, or what the chip 「1 路」 is. The guide, the strip and the hints only use the words. The one explanation is the third bullet of the tier's section in 说明, and nothing points there. The level also never says that one tap can change several bits, or that every 挑行 or 挑格 bit doubles the cells. A player who does not open 说明 is left with hint 2, which dictates the whole counter.

**Evidence.** (1) In the game the strip says 「点手边或柜台的一位，派它「挑行」。」, the same sentence for all four jobs (mc.cache.pick). Changing 「1 路」 to 「2 路」 adds no word. Bubble 2 explains only 「对暗号」. (2) One tap of 「挑格」 on A3 turned A3 to A0 into 格 and showed 「16/4 格」 in red. A tap of 「对暗号」 on A1 then turned A3, A2 and A1 to 对. The only text that says why is a parse error of the text panel (mc.parse.cell). (3) Engine, all 7296 complete set-ups that fit the cells: 152 pass (2 %), all with one of just 4 of the 192 counter set-ups. All bits on 对暗号 gives 「页都对，可 56 次里有 56 次跑了仓库：只有 0 % 不用跑，要到 90 %。」 (4) Simulated player who changes one thing at a time and keeps it unless the live 「… % 不跑仓库」 falls: 58 of 200 games had not passed after 400 tries. A similar player passes the boss mc-4 in every game, with a median of 19 tries.

**Proposed fix.** (a) src/stages/lanes-engine.js, cache.show: give the four job buttons a second line (`sub`, which .ln-opt already draws): 对暗号 「一样才算找到」, 挑行 「去哪一行找」, 挑格 「一行里第几页」, 不看 「分不清也不管」. (b) src/i18n/zh-CN/mc.js: four strip sentences instead of mc.cache.pick, e.g. 「对暗号」：存着的那页，这一位跟要的一样才算找到。一路里一位用一个同或门。 / 「挑行」：这一位说去哪一行找，多一位行数翻一倍。挤在一行的页你进我出，加「路」能多留几份。 / 「挑格」：一行放挨着的几页，这一位说拿第几页。从 A0 起连着派，低的一起跟上。 / 「不看」：只差这一位的两页，会被当成同一页。 (c) src/levels/mc-2.js: let the guide build a plain near cache, so the player meets the jobs one by one. Bubble 2, until 'work:bit': 一行里挨着放几页，由「挑格」定。选「挑格」，再点手边的 A1：A1、A0 一起派上，一行放 4 页。 Bubble 3, until 'work:L1' (the engine's `reached` knows this name): 剩下四位都派「对暗号」：存着的那页这几位跟要的一样，才算找到。一位用一个同或门。 Bubble 4, until 'next': 柜台有 16 格，由你来分。「挑行」多一位，行数翻一倍。派完点一列，看那一次是怎么找的。 The counter and the better near cache stay the player's work: this near cache with the counter of hint 2 gives ★★ (6 gates, 224 beats), and ★★★ still needs hint 3's step. Tried: (a) and (b) fit at 1440×900, 390×664 and 844×390 with the buttons at the same 44 px. After the taps of (c) the run still says 「第 2 次要电池第 36 页…」, which tests/e2e-mc.js expects, so only its GUIDE entry for mc-2 has to follow.

**Files.** src/stages/lanes-engine.js, src/i18n/zh-CN/mc.js, src/levels/mc-2.js, tests/e2e-mc.js

**Verifier.** real=True, worth fixing=True. Reproduced on iPhone 13 (390x664) and at 1440x900. The strip shows the same sentence 「点手边或柜台的一位，派它「…」。」 for all four jobs. One tap of 「挑格」 on A3 turns A3 to A0 and shows a red 「16/4 格」 without a word, and 「1 路」 to 「2 路」 adds no word. Only the third bullet of the tier's section in 说明 explains the jobs. My own count with the engine agrees: 7296 complete set-ups, 152 pass, with only 4 different counters. I built (a), (b), (c) and mc-7 together in a copy: the four buttons stay 44 px high with no word cut, the sentences take two lines, all four bubbles come and advance, and the run still says 「第 2 次要电池第 36 页…」. This near cache with the counter of hint 2 gives ★★ (6 gates, 224 beats; par 6 / 167), so ★★★ stays the player's own step.

**Better fix (use this).** As proposed, with one addition. After a failed run, or after a tap on a column, that column stays looked at, and the strip keeps the column's sentence whichever job button is tapped. So none of the four new sentences appears just when a stuck player looks for them. Let the last tap decide: in src/stages/lanes-view.js set `ui.told = isBrush(c.pick)` in tap(), and `ui.told = false` in look(), in play() and in update() when the work has changed; in cache.show use `if (now && !ui.told)` for the column's sentence. Tried on both sizes, it works. Keep `keep: ['caches']` on bubbles 2 and 3, and do mc-7 in the same change, because the new bubbles speak of A1 and A0.

## mc-2 (medium) mc-3
**Problem.** After a failed run nothing points at the rule that is wrong. The red sentence can also repeat word for word after the player has changed two rules for the better, which reads as if the changes did nothing.

**Evidence.** Played from the start: run; set 抄本·自己要改 to 作废＋记账 and run; set 抄本·听见作废 to 空白 and run. All three runs gave the same 「换个先后就出错：电池铺改成了 0，仓库念自己的小抄本，还是 3。」 Before the third run every gauge was fine (「规矩 4 条」「113 拍」「没念旧数」). The reason is that in this order the shop's note is 「空白」, so the rule 空白·自己要改 applies; changing that one passes with ★★. The step sentence does not name the state (「第 2 步，电池铺改成 0：记总账。」). If a cell is still picked, the strip shows no step after the run but the old question 「小抄本是「抄本」，听见作废：喊什么，然后变成什么？」, because finish() in lanes-view.js sets ui.beat and leaves ui.pick, while look() clears it. At 390×664 the row 「空白」 is scrolled half out of sight at that moment.

**Proposed fix.** (a) src/stages/lanes-view.js, finish(): in the branch for c.by === 'beat' also clear a pick that is not a brush, as look() does. The failing step then stands in the strip. (b) mc.share.step.ok and .bad: name the state of the note (now.state is there): 「第 2 步，电池铺（空白）改成 0：记总账。」 (c) share.judge: add one clause to the red sentence from the `steps` it already has. For mc.share.own: 「{writer}改的时候是「{st}」：{how}。」 with the state and the call of the last writing step. For mc.share.book: 「{writer}听见要数的时候是「{st}」：{how}。」 with the writer's state before the last step and its 听见要数 rule. I ran this over the level's wrong examples. In the six where one node writes and another reads the old number, it names the rule to look at or shows that a call was ignored: 「…还是 3。电池铺改的时候是「空白」：记总账。」, 「…电池铺改的时候是「空白」：喊作废。」 (so the listener ignored it), 「…拿到的还是 3。电池铺听见要数的时候是「独占」：不理。」 The part of the sentence that the tests quote stays as it is.

**Files.** src/stages/lanes-view.js, src/stages/lanes-engine.js, src/i18n/zh-CN/mc.js

**Verifier.** real=True, worth fixing=True. Reproduced: three runs (as given; 抄本·自己要改 to 作废＋记账; 抄本·听见作废 to 空白) gave the same red sentence word for word, and the rule that matters, 空白·自己要改, was named nowhere. With (a), (b) and (c) in a copy the sentence ends with 「电池铺改的时候是「空白」：记总账。」, the strip shows the failing step, and setting that rule to 作废＋记账 then passes with ★★. The words the tests quote stay as they are. On the phone the longer sentence makes the red card three lines high (y 476 to 592), so it covers the strip until it is folded; see the first item of missed.

## mc-3 (medium) mc-3
**Problem.** The goal and the third star count beats (115 and 88), but the game does not say what a step costs. It also does not say what the three kinds of note mean: 「空白」, 「抄本」 and 「独占」 are only row names until hint 3. The player can get from 113 to 88 beats by trying, not by thinking.

**Evidence.** The prices are in the level file (cost: own 1, get 4, wb 4, inv 1). On the screen there is only the total, e.g. 「113 拍」. The only price in any text is in hint 2 (「记总账一趟要 4 拍」). Bubble 1 says 「小抄本是什么样」 without naming the three kinds. The mc-3 entry in 说明 (mc.manual.4) has neither the kinds nor the prices.

**Proposed fix.** (a) share.show and mc.share.step.ok / .bad: end the step sentence with now.price, e.g. 「第 2 步，电池铺（空白）改成 0：记总账，5 拍。」 (tried: one row at 390 px). (b) mc.manual.4: add 「每一步 1 拍，要数、记总账各加 4 拍，喊作废加 1 拍。」 (c) src/levels/mc-3.js, bubble 1, e.g. 「一格是一条规矩：碰上什么事，就喊什么、变成什么。「空白」没记数，「抄本」照总账抄来，「独占」别处都没有。」 (52 characters). Hint 3 keeps its step: what the owner of the note does when somebody asks for the number.

**Files.** src/stages/lanes-engine.js, src/i18n/zh-CN/mc.js, src/levels/mc-3.js

**Verifier.** real=True, worth fixing=True. Confirmed in code and game: the prices (own 1, get 4, wb 4, inv 1) stand only in the level file, the screen shows only the total, and the three kinds of note are not explained before hint 3. The priced sentence (「…记总账，5 拍。」, own 1 + wb 4) is true to the engine. mc.share.step.ok and .bad are the same two strings as in mc-2 (b): write them once, with state and price. Hint 3 keeps its step.

## mc-4 (medium) mc-1
**Problem.** The new idea of the level is that a line fetches its number too early. The level never says when a line fetches it (in 译码), and never says that 「柜子」 is the registers R0 to R3 from tier 8. Without that, the red 「译」 cells, the second bypass 「写回 → 译码」 and the use of a waiting beat stay unexplained.

**Evidence.** Bubble 4: 「MOV R1,R0 去柜子里拿 R0，R0 还在锅里」. Strip: 「MOV R1,R0：IN R0 刚算出的 R0 还没进柜子，拿到的是旧数 9。」 Hint 1 and 说明 (mc.manual.2) say when a number goes in (「写回的数要等这一拍过完才进柜子」); no text says when it is taken out. I searched the game's strings and the story: 「柜子」 is never put next to 「寄存器」, the word of tier 8. There 译码 also means something else (cpu-1, 指令译码器: it turns the operation code into control signals).

**Proposed fix.** src/levels/mc-1.js, bubble 4: 「只要 11 拍了，可红格拿错了数：MOV R1,R0 译码时去柜子（寄存器）里拿 R0，R0 还在锅里。」 (52 characters). src/i18n/zh-CN/mc.js, mc.manual.2: 「流水线：一道工序做一拍。译码时去柜子（寄存器 R0–R3）里拿数，写回的数却要等这一拍过完才进柜子。…」, the rest unchanged.

**Files.** src/levels/mc-1.js, src/i18n/zh-CN/mc.js

**Verifier.** real=True, worth fixing=True. Confirmed by a search of all strings and the story: 「柜子」 never stands next to 「寄存器」, and no text says that 译码 is the moment a line takes its number out. Hint 1 and mc.manual.2 say only when a number goes in. The new bubble has 52 characters, is true to the engine and gives no answer away.

## mc-5 (medium) 说明 page, seen in mc-2 (same code for every stage level)
**Problem.** 说明 is the only place that explains the jobs of mc-2, but it opens with text that is false for this tier: 「每一关都有一张真值表…用零件和导线搭出电路，让每一行都对上」 and 「画布会实时仿真：点一下输入开关…」. These levels have no truth table, no wires and no input switches. The tier's own section comes only after that.

**Evidence.** manualSection('play') in src/ui.js (about line 4985) always prints manual.goal.1 to .3 first and then the stage's section. Opened in mc-2 at 390×664: the tier's section starts at y = 553 of 664, and the bullet about the cache is at y = 785, below the fold.

**Proposed fix.** src/ui.js: when stageLis is not empty, put the stage's section first and replace manual.goal.1 and .2 with one line, e.g. a new string manual.goal.stage in src/i18n/zh-CN.js: 「照目标把图摆好，点「运行测试」，「测试」表里每一行都对上就过关。」 Leave the rest of the page.

**Files.** src/ui.js, src/i18n/zh-CN.js

**Verifier.** real=True, worth fixing=True. Confirmed at 390x664: the tier's section starts at y 553 of 664, after bullets about a truth table, wires and input switches that this level does not have. It is the same function and the same cause as unity-2.

**Better fix (use this).** Do it once, as part of unity-2: the tier's section first, then the short stage list in place of goal, mouse, touch and colours. The extra string manual.goal.stage is then not needed.

## mc-6 (low) mc-4
**Problem.** The boss is about 40 seconds, but two of its costs are told only in hints: one call takes 2 s (hint 1), and joining takes 1 s per block (hint 2). The meaning of the dots on the blocks (these must be called out) and of the switch 「每次从头问」 is told nowhere.

**Evidence.** Level file: talk 2, join 1. Bubble 2 has no numbers: 「挨着别家的街区，算完要在总线上喊一声。听齐了，才能把自己的街区拼起来。」 mc.manual.5 has none of the four facts. Bubble 3 explains the order of the names but not the switch beside them. The effect is small, because every tap repaints the chart and natural play passes, so this is low.

**Proposed fix.** src/levels/mc-4.js, bubble 2: 「带圆点的街区挨着别家，算完要上总线喊一声，一声 2 秒，一次一处。听齐了才拼自己的，一格 1 秒。」 (49 characters). src/i18n/zh-CN/mc.js, mc.manual.5: add the same two numbers and 「「每次从头问」是喊完一声又从头一个问起；点成「接着往下问」，就从刚喊过的那处往后问。」 Optional, in crew.show: a node's own block does nothing when tapped (tried with another node chosen). With `pick: 'brush:' + n` on it the player could choose a node on the map.

**Files.** src/levels/mc-4.js, src/i18n/zh-CN/mc.js, src/stages/lanes-engine.js

**Verifier.** real=True, worth fixing=True. Confirmed: talk 2 and join 1 stand only in hints 1 and 2, and the dots and the switch 「每次从头问」 are explained nowhere. Low, as the reviewer says, because every tap repaints the chart. The new sentence on 「接着往下问」 says only what the switch does, so it is fine in 说明; keep it out of bubbles and hints. The optional tap on a node's own block can be left out.

## mc-7 (low) mc-2 (low phone)
**Problem.** On a low phone (390×664, iPhone 13 in Safari) messages and hints name bits that the player cannot find. The column names A5 to A0 are scrolled out of sight after every run, and the chips carry no name.

**Evidence.** Screen after a run at 390×664: the card says 「柜台的 A3 还没派活：第 4 页和第 12 页会被当成同一页。」, while the twelve chips show only 对, 行, 格 or ？. play() in lanes-view.js scrolls the box to its end. Hint 2 names A5 to A0 as well.

**Proposed fix.** src/stages/lanes-engine.js, cache.show: while no column is looked at, set `sub: 'A' + k` on the bit chips. While a column is looked at, keep today's sub (the bit, = or ≠). Mocked in the open page at 1440×900, 390×664 and 844×390: it fits and reads well.

**Files.** src/stages/lanes-engine.js

**Verifier.** real=True, worth fixing=True. Confirmed at 390x664: a run scrolls the stage to its end, A5 to A0 leave the screen, the chips show only 对, 行, 格 or ？, and the red card then says 「柜台的 A3 还没派活…」. Tried together with mc-1 on phone and desk: A5 to A0 fit under the letter, and 0/1, = and ≠ still take their place while a column is looked at.

## mc-8 (low) mc-1 and mc-3 (guide)
**Problem.** Two guide steps keep pointing at something that is already done. In mc-1, bubble 3 (「另外两道缝也放上，四道工序各干各的。」) rings only the second gap. Once that is filled the ring stays on it, the third gap (still empty) has none, and tapping the ringed one again removes the 隔板. In mc-3, bubble 3 rings 「运行测试」 but waits for 「知道了」. After the run it still lies over the rule table and the head of the chart, just when the story's failing order appears.

**Evidence.** Screens at 390×664: the ring is on the placed 隔板 while the next gap says 「空着」 (step until work:cuts, target cut:1). In mc-3 bubble 3/3, the red card and the ring on 「运行测试」 stand together after the run (step until next, target run).

**Proposed fix.** src/levels/mc-1.js, bubble 3: target 'stations' (the whole row of stations; it resolves to one box on desktop and phone) instead of 'cut:1'. src/levels/mc-3.js, bubble 3: until 'ran' instead of 'next', as in the last bubble of mc-1. One word each. From reading it, tests/e2e-mc.js already handles both kinds of step; I did not run it.

**Files.** src/levels/mc-1.js, src/levels/mc-3.js

**Verifier.** real=True, worth fixing=True. Reproduced: a tap on the ringed gap that is already filled takes the 隔板 out again, and in mc-3 the third bubble stays over the rules and the chart after the run. I tried both one-word changes on phone and desk: 'stations' is found, the ring stands round the whole row while the third gap is still empty, and the mc-3 guide is gone after the run. The guide walk in tests/e2e-mc.js handles both kinds of step (read, not run).
