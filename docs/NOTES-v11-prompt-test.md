# v1.1 notes — prompt test (a smaller model ran the rewrite prompt)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

The player asked for 「一个Prompt文件，让我能够把文本和Prompt交给其它模型来重新生成比较自然且能够直接用在游戏里的文本文件」,
because the dialogue 「有很重的AI味道」. A smaller model was given `text/PROMPT-rewrite-story.md` and `text/story.zh-CN.json`.
It answered in three parts. This note covers what it produced, whether that works in the game, how it reads, and what
changed in the prompt.

All test files are outside the repository, in `/home/user/spice-stage/v11/prompt-test/`:

- `answer-1.json`, `answer-2.json`, `answer-3.json`: the model's three parts. `merged.json`: the three parts merged.
- `PROMPT-as-tested.md`: the prompt the model saw. I rebuilt it by reversing my edits; it is 14,391 bytes, the original
  size. `prompt-as-tested-to-revised.diff`: what changed.
- Logs and reviews: `check-text.log`, `e2e-prompt-test.log`, `review-scene-diff.txt`, `review-endings.txt`,
  `review-classify.txt`, `lint-revised-prompt.log`.
- `pt-*.png`: screenshots. `tools/`: the scripts that made all of the above.

## What the test model produced

The format is perfect. The rewrite is a light polish.

- **Shape.** Three bare JSON parts, with no fence and no prose. Each has `format`, `version`, `lang` and the right
  `"_part"` (1/3, 2/3, 3/3). Part 1 also copied the `_readme` note, which the game ignores.
- **Checker** (`node tools/check-text.js`, textpack worktree):

  | file | errors | warnings | summary |
  | --- | --- | --- | --- |
  | answer-1.json | 0 | 0 | 改动了 5 关：26 句对话、1 条任务说明 |
  | answer-2.json | 0 | 0 | 改动了 8 关：23 句对话 |
  | answer-3.json | 0 | 0 | 改动了 2 关：6 句对话 |
  | `--merge` all three → merged.json | 0 | 0 | 改动了 15 关：55 句对话、1 条任务说明 |

  `merged.json` also passes as a complete file under `build.js`'s rule (`validate(pack)` with no base): 0 errors,
  0 warnings.
- **Fixed fields.** Every key, `who` value, client, keep list, tier name, era and blurb, every character and every fact
  is byte-identical to the original. The longest line has 40 characters or fewer.
- **Briefs.** One brief changed: mos-1 「亮起来」 became 「亮起」.
- **Dialogue.** There are 40 scenes and 189 lines; the answer has 192 lines (`review-classify.txt`):
  - 138 are the original, verbatim.
  - 22 are polish: punctuation, or up to 3 characters changed.
  - 8 are the finished lines from the prompt's own examples, pasted verbatim.
  - 24 are edited further. Most of these trim or rephrase the same sentence; only about 6 add anything new.
  - 11 of the 40 scenes are untouched.
- **The prompt's numeric targets, not met:**
  - Δ still speaks the last line in 32 of 40 scenes. The prompt asked for fewer than half; the original had 34.
  - 「……」 went from 23 to 13; the prompt allowed at most 10.
  - Lines of 17–22 characters, which leave one or two characters on a phone's second row: 43 before, 43 after.

## The checker

It validates exactly what CONTRACT §10 says. The three ways of combining parts give the same pack:
`--merge`, `TextPack.combine` + `merge` in Node, and stacking the parts one at a time in the game (checked in the browser,
below).

Two imprecisions in the summary line (`src/textpack.js`, `summarize`/`summaryText`). Neither affects errors or warnings:

1. **Lines outside the levels are counted as if they were in the levels.**
   - `summarize` adds changed prologue, epilogue and tier intro/outro lines to `lines` (lines 553–556).
   - `summaryText` only says 「都在关卡之外」 when no level changed (line 574).
   - So answer-3 reports 「改动了 2 关：6 句对话」, but 3 of those 6 lines are in the adder outro and the epilogue. For
     merged.json, 16 of the 55 lines are outside the levels.
   - The prologue, tier and epilogue changes are therefore invisible in the summary.
2. **The count is positional (`lineDiff`).**
   - A line inserted early in a scene makes every later line count as changed.
   - Here the effect is small: 55 positional, against 54 new lines by an LCS alignment.
   - The number is an upper bound on how much changed.

By design, the checker passes an answer that barely rewrote anything (0 warnings). It also cannot see a broken thread
(mos-3 below). Those need reading; `text/README.md` now says so and tells players how to spot a polish-only answer.

## In the game

Setup: `cd textpack && node build.js` built `dist/SPICE-MVP.html` (487.1 KiB). Then
`prompt-test/tools/e2e-prompt-test.js` (Playwright, `dist/SPICE-MVP.html?unlockall=1`) ran **27 checks: 27 passed,
0 failed** (`e2e-prompt-test.log`). The textpack worktree has no settings overlay, so the script mounts the 剧情文本
section with `SPICE.TextPack.mountSettings` in a temporary overlay. Imports go through 导入文件… with `setInputFiles`,
as a player would.

- **Parts one at a time** (README step 3):
  - Each part's report said 检查通过. Parts 2 and 3 offered 叠加, already ticked.
  - After 使用这份文本 and the reload, `SPICE.TextPack.current()` equals merged.json.
- **merged.json in one go**, after clearing the import:
  - The report said 「检查通过。改动了 15 关：55 句对话、1 条任务说明。」.
  - After 使用这份文本 and the reload, the game uses merged.json.
- **mos-1's opening**, on a fresh save via 开始游戏:
  - The 18 lines shown (prologue, mos intro, mos-1 before) are merged.json's, in order.
  - Line 18 is the rewritten 「不连电网的电，都得走路。接上，这是第一条补给线。」 (was 「……这是我们的第一条补给线。接上。」).
  - The 任务 panel shows the changed brief.
- **gate-4 still plays:**
  - The gate intro and gate-4's before dialogue come from merged.json.
  - `window.SPICE.UI.debug.setCircuit(SPICE.LEVELS.find(l => l.id === 'gate-4').solution)`, then 运行测试, gives
    `result-pass` with 3 stars.
  - 下一关 plays the rewritten after dialogue (「少一块芯片，就少一处破绽。」), then gate-5's before dialogue, also from
    merged.json.
- **Phone, 390×844:** the same import works, and mos-1 shows the rewritten line.
- No console errors and no page errors.

Screenshots: `pt-1-report-part1.png`, `pt-2-report-merged.png`, `pt-3-mos1-rewritten-line.png`,
`pt-4-gate4-pass.png`, `pt-5-gate4-after-rewritten.png`, `pt-6-phone-mos1-rewritten-line.png`.

## How it reads: what failed

1. **Polish, not a rewrite.**
   - Of the 192 lines, 160 are the original or a polish of it. Everyone still talks the way the player complained about.
   - Δ still lectures in the after dialogues: 「先取反，再与非，出来的就是或。」「先各自取反，再“与”：这就是或非。」
     「一样才开门，这叫同或。」「这叫半加器。说它“半”……」.
   - Some new lines only echo the line before. gate-1: 小伏 「一块与非门，当非门用！」 → Δ 「一块与非门，接成非门，就够了。」
2. **The prompt's examples were pasted.**
   - Six of the seven 原 → 改 examples went in verbatim: 8 of the 10 finished lines (「一种就够……」「满格。」
     「我在一个人说了算的地方待过。」「这箱电池，能多撑一个雷雨季了。」「我脑袋要炸了……」「今晚没人跑错屋顶。」…).
     Only the mos-2 pair was not used.
   - The model treated them as the answer for those spots and left the rest alone.
3. **The named patterns survived, and a new one appeared.**
   - The prompt names 「少一个 A，就少一个 B」. The model kept 「少一块芯片，就少一处破绽」, one character changed.
   - The same pattern survived in the prologue: 「没有电网，就没有眼睛」.
   - Other maxims stayed: 「图是给人看的，网表是给机器看的」, 「我们造的一切，都是在搬运 1 和 0」.
   - Latot's chip line became a new maxim with the banned 「A，才 B」 shape: 「砖要小，才装得进箱子。」. Latot is listed
     as 不会说格言.
4. **A thread broke.**
   - mos-3 lost 「一对冤家」: the whole line 「…一对冤家，记住它们。」 was cut for its 「记住」.
   - mos-4 still has 小伏 say 「让上回那对冤家来值班？」.
5. **The narrator invents an event and an out-of-character beat.**
   - New line: 「（小伏把那节没充电的电池抱在怀里，没再说话。）」.
   - The battery exists only in Δ's joke (「LEG 会付你一节电池。没充电的那种。」).
   - 小伏 falling silent is not her, and 「没再说话」 is a stock AI ending.
6. **Prompt text pasted into the story.** The prompt's notes and lists were read as text to use:
   - adder outro: 「左格 11，右格 11，11 + 11 = 110！」. The prompt's thread list wrote 「11 + 11 = 110」; the line
     now gives both 11s twice.
   - gate-4 before: 小伏 now says 「只塞得下 3 块芯片」. The brief's digit rule leaked into dialogue, and the after line
     still says 「三块芯片」.
   - gate-3 before: 「像我们看流星那样看闪电」, from the world notes. The narration steps out of the world; the original
     said 「像祖先等流星那样」.
   - gate intro: 「（街头广播）」 became 「（全城广播）」, from the Rewop sheet. Harmless.
7. **「……」 was deleted mechanically**, including pauses that carried a joke:
   - 「……全送了？」 → 「全送了？」
   - 「我看到了。……确实漂亮。」 → 「我看到了。确实漂亮。」
   - 「可或门……都被我送去装铃了」 → 「可或门都被我送去装铃了」
8. **「门就是门。」 was cut** from Latot's note, although the prompt uses that very line as Latot's voice sample. The
   「X 就是 Y」 rule caught it.

**What held:**

- every keep word;
- every brief and fact, exact (because they were not touched);
- Rewop getting colder tier by tier;
- the batteries, 或门, 三角饭团 and LEG threads;
- the technical sense of every changed line. I checked N/P 管, CMOS, the 4-NAND XOR, De Morgan, the MUX, and MAJ
  (cost 6, delay 4 in `SPICE.LIB`).

**Good changes:**

- mos-5 after: Δ's 「名字可以吹，电路骗不了人。」 became 「（Δ 把芯片收进小盒，盖上盖子。）」.
- 「数学比军令还管用」 and 「工程就是权衡」 are gone.
- mos-2's parallel lecture became 「电阻平时一直喊“亮”。N 管一开口，灯就听它的。」.

## 5 lines, original → test output

| where | original | test output | |
| --- | --- | --- | --- |
| gate-4 after | Δ「少一块芯片，就少一个破绽。」 | Δ「少一块芯片，就少一处破绽。」 | the maxim the prompt names, one character changed |
| gate-2 after | Δ「Outsmart 说，那个小小的电池图标让人焦虑。我说，它让人自由。」 | 旁白「（Δ 拿起一节电池，看了看上面的图标。）」 Δ「满格。」 | the prompt's example, pasted |
| mos-3 after | Δ「N 管见 1 开门，P 管见 0 开门。一对冤家，记住它们。」 | Δ「N 管见 1 开门，P 管见 0 开门。」 旁白「（小伏把那节没充电的电池抱在怀里，没再说话。）」 | thread cut (mos-4 still says 那对冤家); invented battery; 小伏 out of character |
| mos-5 before | Latot「（芯片背面的刻字）造好一块砖，就能盖起整座城。」 | Latot「（芯片背面的刻字）砖要小，才装得进箱子。」 | one maxim swapped for another, in the banned 「A，才 B」 shape |
| mos-5 after | Δ「名字可以吹，电路骗不了人。」 | 旁白「（Δ 把芯片收进小盒，盖上盖子。）」 | a good change: the maxim became an action |

## What changed in the prompt

Every change answers a failure above. Nothing about the output format changed, so nothing changes in the game or the
checker. Size: 14,391 → 17,945 bytes (3,249 → 4,161 Han characters).

| failure | change in `text/PROMPT-rewrite-story.md` |
| --- | --- |
| polish, not a rewrite | 任务: a new paragraph, 「这是重写，不是润色」. Every scene changes; polish (punctuation, 「……」, one or two characters) counts as copying. Whole lines may stay only if they are a gag or genuinely funny, at most a third of the lines (per part). brief and fact are not the focus. |
| Δ ends 32/40; the global target was ignored | 去 AI 味 2: the limit is given per part (13 scenes → at most 6, 18 → 8, 9 → 4). 输出 gives each part's scene and line counts, so the model can count. |
| named maxims survive with a character changed; new maxims | 去 AI 味 1: changing a word does not remove a maxim (with the 「少一处破绽」 case), and new lines may not use the patterns either. 去 AI 味 3 (new): the 16 worst lines in the file, quoted exactly, to remove. The meaning stays if the plot needs it. |
| examples pasted | 改法示范: seven invented scenes that are not in the file (伞坏了／戴锅, 短路／松手, 你手在抖／冷 …), marked 「只学改法，不要把它们写进文本」. The real lines they replaced are now in rule 3. |
| thread cut along with a line | 必须保留 1: before cutting a line, move any gag or keep word out of it. The 冤家 item now says mos-3 must call them 「一对冤家」 for mos-4 to work. |
| invented event, silent 小伏 | 旁白: no 「没再说话」「沉默了」. Actions fit the person (小伏 doesn't sit and brood). Objects must be really there; things only mentioned in a joke are not. |
| prompt text pasted into the story | 世界观 is marked as background, not lines. The world note reads 「像古人看流星」. The thread list says 「算出二进制的 110」 (no formula) and 「三块芯片」. Brief rule 3 now says it applies to the brief only (「对话照口语写」). Rewop's tags include （街头广播）. |
| lectures, echoes | 去 AI 味 8: the level title and the result screen already name the circuit, so after dialogues don't explain it again. The kept exception is 小伏's own shout (mos-5's 并肩/纵队 line, which holds keep words). 去 AI 味 7: don't repeat the previous line. |
| mechanical 「……」 deletion, 「门就是门」 cut | 去 AI 味 9: 「……」 only for real pauses (the beat before a joke stays, e.g. 「……带两个。」), about ten in all. Rule 1 now targets maxims that preach (「算术就是后勤」), not Latot's terse notes. |
| the self-check was all format | 交付前自检, done per part against the original. It is split into 改写 checks first (count copied lines and Δ endings; rule 3 lines gone; demo lines not copied; both ends of every thread) and then the existing 格式 checks. |

`text/README.md`, 小技巧:

- **改得太少就让它重写.** The report shows 「改动了 … 句对话」. Out of 189 lines, a real rewrite of all three parts shows
  120 or more. A few dozen means polish. The tip gives a reply to send.
- **核对题面、史实和梗.** Broken callbacks (the 冤家 case) are not caught by the checker.

**Checked:**

- `tools/lint-prompt.js` (`lint-revised-prompt.log`):
  - every original line the prompt quotes (rule 3, rule 8, the thread list) is in `story.zh-CN.json` verbatim;
  - no demo line is in the file;
  - the per-part counts (13/62, 18/84, 9/43) and the 34 Δ endings match the file;
  - the demo lines have no banned words or screen-position words.
- `node --test tests/` in this worktree: 136/136 pass. No test reads the prompt or the README.
- `node tests/e2e.js` in this worktree: PASSED, 326 checks passed, 0 failed (124.3 s). No game code changed.
- `text/story.zh-CN.json` is unchanged; it is identical (sha256) in all eight worktrees.

## Known issues / for the lead

- **The revised prompt has not been run by a model yet.** The next step is to give the same smaller model the revised
  prompt and check its answer with `prompt-test/tools/` (`classify.js` and `endings.js` print the copied-line and
  Δ-ending counts the prompt now asks for).
- **No tool checks the rewrite goals.** The share of copied lines, Δ endings, maxims and broken threads are left to the
  prompt's self-check and to the player reading the text. The checker could warn when an import changes fewer than about
  a third of the dialogue lines it covers, but that is a textpack decision.
- **The summary line counts prologue, tier and epilogue lines as level lines** (see "The checker"). This is a wording
  fix in `summaryText`.
- **The phone-row rule** (avoid 17–22-character lines) was ignored by the test model, and no tool checks it. I left the
  rule as it was.
- `node build.js` in the textpack worktree regenerated its `dist/SPICE-MVP.html` (a build artifact, same size as
  before).

## Test 3: prompt v3, answered by model A and model B (2026-12-23)

The full report is `/home/user/spice-stage/v11/prompt-test3/NOTES.md`. Test 2's is `/home/user/spice-stage/v11/prompt-test2/NOTES.md`.

Method and tools are the same as test 2:
- `check-text.js` on each part, then `--merge`
- import in the built game with Playwright: fresh context, gear → 剧情文本, three parts, 使用这份文本, reload
- `measure.js` and `proposed-limits.js` against v3's limits
- 10 pairs per model read as a Chinese reader

Phone orphans were not counted, because the game now fixes them.

**Results**
- **Checker and game:** both answers pass with 0 errors and 0 warnings, and both load (28/28 checks each). The opening and mos-1's after-dialogue show the rewritten lines, with no console errors.
- **model B:** v3 fixes every test-2 miss. The answer stays inside every v3 limit, reads as the best text of the three tests, and could ship as it is.
- **model A:** v3 fixes the counted misses: 「……」, the three stars, phones, narrator lines and the funny lines. Two misses remain: three reworded maxims, and after-scene lines that explain the circuit without naming it. Two problems are new:
  - copying rose from 13% to 39%, which is over the cap in parts 2 and 3, with three scenes copied whole
  - one station of the rice-ball thread is lost, at gate-7

  Not ready to ship.

Test 1 was a single run by a smaller model on prompt v1, so its column serves both models. Bold marks a value outside a v3 limit.

| | v3 limit | Test 1 | model A t2 | model A t3 | model B t2 | model B t3 |
|---|---|---|---|---|---|---|
| Lines (per part) | 68/92/47 | 192 (62/87/43) | 194 (63/86/45) | 204 (65/92/47) | **258 (87/115/56)** | 203 (65/91/47) |
| Opening taps | 20 | 18 | 20 | 17 | **24** | 20 |
| Copied lines (per part) | 20/28/14 | **151 = 79% (46/68/37)** | 25 = 13% (6/9/10) | **80 = 39% (20/35/25)** | 6 = 2% (1/3/2) | 16 = 8% (4/5/7) |
| Scenes copied whole | 0 | **17** | 0 | **3** | 0 | 0 |
| Δ endings | 6/8/4 | **32 (9/17/6)** | 13 (5/5/3) | 17 (5/8/4) | 6 (2/3/1) | 14 (4/7/3) |
| Narrator endings | 4/6/3 | 2 | 6 | 8 (3/4/1) | **17 (5/9/3)** | 4 (1/3/0) |
| Narrator lines | 16/9/5 | 24 | 27 (13/**10**/4) | 26 (13/9/4) | **55** | 26 (13/9/4) |
| 「……」 | 6–12, 2–4 per part | 13 (3/**7**/3) | **1** | 11 (4/4/3) | **6 (1/5/0)** | 8 (2/4/2) |
| 小伏 lines ending ！ | ≤ 60% | 48% | 51% | 50% | **78%** | 52% |
| Rule-3 maxims reworded (by hand) | 0 | – | **3** | **3** | 0 | 0 |
| After-scene lectures (by hand) | 0 | – | **4** | **3 + 1 mild** | 3 short answers | 0 |
| Thread anchors (53) | all | 50 | 53 | 48, **1 station lost** | 53 | 49, all beats hold |
| Phones in the basement | 0 | 0 | **1** | 0 | **5 lines** | 0 |

**Prompt edits after test 3** (`text/PROMPT-rewrite-story.md`, wording only, no limit changed):
1. **去 AI 味 3:** the listed maxims are deleted first. Their meaning comes back, said another way, only if the scene needs it.
2. **去 AI 味 8:** the listed after-scene lines are 删掉 (was 改掉). Taking out the circuit's name and explaining it again in other words still counts as a lecture.
3. **Self-check, copied lines:**
   - The whole-line thread lines and the eight funny lines count toward the cap.
   - A scene whose lines are all copied, or have only one or two characters changed, counts as copied whole.
   - Part 3, where copying is highest in every run so far, needs counting most.
4. **Self-check, threads:** every station of each thread must be there, not only both ends. For example, the rice balls appear at gate-4, gate-5 and gate-7.

Checks after the edits:
- `node --test tests/`: 196/196 pass.
- `lint-v3.js`: all good.
- `measure.js` gives the same results with the edited prompt.

The edits have not been run by a model. Whether edit 3 cures model A's copying needs a run.

For the lead: `text/README.md`'s rule of thumb, 120 or more changed lines means a real rewrite, does not catch model A's answer. The import report counts 162 changed lines, because a line with one character changed counts as changed. A copied-line count by content in the import report would catch it.

## Test 4: the v1.1 prompt, answered by model A and model B (2026-12-23)

The full report is `/home/user/spice-stage/v11/prompt-test4/NOTES-text.md`. The art side of test 4 is `NOTES-art.md` in the same folder.

What changed since test 3:
- the four test-3 edits above;
- the robot Δ: the entry now reads 「秃头三角形机器人（脑袋是光秃秃的金属三角形），前将军，玩家视角。靠那箱旧 LEG 电池活着。」, a bullet under it points to the gate-1 bald line, and the 改法示范 pair is now 小伏「你一晚上没动了。」Δ「省电。」.

The story file is unchanged.

Method and tools are test 3's:
- `check-text.js` on each part, then `--merge`. The checker now counts copied lines by content and warns when a part is over its cap.
- Import in the built game with Playwright, for both models at 1440×900 and at 390×844 with touch: fresh context, gear → 剧情文本, three parts with 叠加, 使用这份文本, reload. Then the opening, mos-1's after-dialogue and 剧情回顾 were checked.
- `measure.js`, `proposed-limits.js` and the other test-3 tools against the prompt's limits, plus a new `robot-check.js`.
- 10 pairs per model, read as a Chinese reader.

**Results**
- **Checker and game:** no errors. model B has no warnings. model A has two of the new copy warnings (parts 2 and 3), each ending with the reply to send. All four runs pass (32/32 at 1440×900, 33/33 at 390×844). The rewritten lines show in the opening, in mos-1's after-dialogue and in 剧情回顾, with no console errors. The README's toast and two-press reset work as described.
- **model B:** inside every count limit, with 9% copied. The robot edits work: 「出厂就没装。少一项保养。」, and no line gives Δ a human body. The remaining tells are small:
  - 小伏 has the last word in 24 of 40 scenes, with 10 adjacent pairs;
  - one 改法示范 line is split across gate-1.after;
  - Latot has one antithesis and one three-part list;
  - one line has 41 characters.

  Ready.
- **model A:** still half a rewrite. 36% of its lines are copied (16/38/17), over the cap in parts 2 and 3, and the game now flags it.
  - The test-3 edits fixed scenes copied whole (3 → 0) and the lost thread station (48 → 53/53), and most of the reworded maxims (3 → 1 mild).
  - After-scene lectures went from 3 + 1 mild to 1 + 2 mild.
  - New: a 48-character exposition line; the gate-3 fact's pointer to gate-4 is dropped again, word for word as in test 3; mos.outro is out of order.
  - The robot edits work here too: 「秃是出厂设置，我没得选。」.
- **Verdict:** the prompt is ready to hand to the player as it is. The one failure left is a weaker model's copying, which the game now catches; the report tells the player what to reply.

Bold marks a value outside the prompt's limit.

| | Limit | model A t3 | model A t4 | model B t3 | model B t4 |
|---|---|---|---|---|---|
| Checker errors / warnings; in the game | 0 errors | 0 / 0; 28/28 | 0 / **2 copy**; 32/32, phone 33/33 | 0 / 0; 28/28 | 0 / 0; 32/32, phone 33/33 |
| Lines (per part) | 68/92/47 | 204 (65/92/47) | 200 (68/87/45) | 203 (65/91/47) | 205 (66/92/47) |
| Opening taps | 20 | 17 | 19 | 20 | 20 |
| Copied lines (per part) | 20/28/14 | **80 = 39% (20/35/25)** | **71 = 36% (16/38/17)** | 16 = 8% (4/5/7) | 18 = 9% (5/8/5) |
| Scenes copied whole | 0 | **3** | 0 | 0 | 0 |
| Δ endings | 6/8/4 | 17 (5/8/4) | 16 (6/7/3) | 14 (4/7/3) | 11 (4/4/3) |
| Narrator endings | 4/6/3 | 8 (3/4/1) | 7 (3/2/2) | 4 (1/3/0) | 3 (1/2/0) |
| Adjacent Δ-Δ / narrator-narrator endings | 0 / 0 | **1** / 0 | 0 / 0 | 0 / 0 | 0 / 0 |
| Narrator lines | 16/9/5 | 26 (13/9/4) | 26 (13/8/5) | 26 (13/9/4) | 23 (12/8/3) |
| 「……」 | 6–12, 2–4 per part | 11 (4/4/3) | 10 (4/4/2) | 8 (2/4/2) | 8 (3/3/2) |
| 小伏 lines ending ！ | ≤ 60% | 50% | 43% | 52% | 52% |
| Longest line (characters) | 60; 最长 40 | 38 | **48** | 39 | **41** |
| Rule-3 maxims reworded (by hand) | 0 | **3** | 1 mild | 0 | 0 |
| After-scene lectures (by hand) | 0 | **3 + 1 mild** | **1** + 2 mild | 0 | 0 (+1 mild) |
| Thread anchors (53) | all | 48, **1 station lost** | 53 | 49, all beats hold | 48, all beats hold |
| Phones in the basement | 0 | 0 | 0 | 0 | 0 |
| gate-3 fact | 只换说法 | **pointer dropped** | **pointer dropped** | unchanged | unchanged |
| 小伏 endings (adjacent pairs; no limit) | – | 13 (0) | 16 (2) | 20 (8) | 24 (10) |
| Lines giving Δ a human body; gate-1 bald line | 0; robot wording | – | 0; adapted | – | 0; adapted |

**Prompt edits after test 4** (`text/PROMPT-rewrite-story.md`, wording only, no limit changed):
1. **必须保留 8:** gate-3's fact keeps 「它还有另一种写法，下一关就用得上。」, because it names no form. model A dropped it in both tests, reading 「gate-3 的 fact 里也不写」 as "remove the mention".
2. **Self-check, rule-8 line:** the self-check now also asks that the same sentence is still there.
3. **Self-check, format line:** added 「过了 40 字的删短或拆成两句」, which matches 硬性格式's 「最长 40 字」. Both models had one line over 40 characters.

Not changed:
- a rule against adjacent 小伏 endings, which would need a model run. It is the first candidate for the next round.
- model A's copying, which the game now warns about.

Checks after the edits:
- `node --test tests/`: 271/271 pass, including `tests/prompt.test.js` (10/10).
- `lint-v3.js`: all good.
- `measure.js` and `after-tech.js` give identical results with the edited prompt.
- The rebuilt game exports the edited prompt byte for byte.

For the lead:
- Test 3's suggestion, a copied-line count by content in the import report, is now in the game, and it is what flags model A's answer.
- `dist/` embeds the prompt for 「导出改写提示词」, so the delivery build must be built from the committed file.
