# Story threads and cross-references (writers' notes)

Moved here from the header of the old `src/story.js` (v1.0) when the text moved to `text/story.zh-CN.json`.
Keep these consistent when the story is rewritten; `text/README.md` and the rewrite prompt summarise them in Chinese.

SPICE：静电纪元 — all narrative text: tiers, characters, per-level story, prologue, interludes, epilogue.
Data only: no DOM access, safe under Node.
SPICE.LEVEL_STORY[id] gives each level its client, brief, dialogueBefore, dialogueAfter and fact;
src/levels.js merges them into SPICE.LEVELS. Keep tier ids and modes as they are: the level files rely on them.

Threads that run through the levels (keep them consistent when editing):
 - Rewop's broadcasts get colder each tier: launch-day PR (prologue) → "transparency" (gate intro)
   → report your neighbours (gate-8) → no battery left before 全网同步日 (add-2) → "old friend" (epilogue).
 - Latot speaks only through notes: chip back (mos-5), burnt manual (mos-5 after), sketch (gate-5),
   adder intro, CANCER (epilogue).
 - Running gags: 别碰那箱电池 (prologue → gate-6 → adder outro: there are only six, so the epilogue's
   "电池总有用完的一天" bites; Δ's 兵力不足，士气尚可 bookends prologue and adder outro),
   三角饭团 (gate-4 → gate-5 → gate-7), 小伏's 100th seat ride (gate-7),
   the OR chips she gives away (gate-3 → gate-4 → she brings them back in gate-5, where OR returns to the palette),
   小伏's battery count (adder intro: 三遍三个答案 → adder outro: 110, 只有一个答案).
 - gate-4's maxParts 3 is the door control box (控制盒) that holds three chips (brief, before, after).
 - Level files quote these story words; if you rename one, tell the level owner:
   gate-1 tutorial: 电荷不足（A=0）, 小伏的提醒灯 · gate-2 wrongs: 两把钥匙, 门 · gate-3 hints: 集合铃 ·
   gate-4 wrongs: 探头, 门口, 通风口, 绿灯 · gate-6 wrongs: 暗号, 开门 · gate-7 wrongs: 真实信号, 诱饵 ·
   gate-8 hints: 三组, 赞成 (its wrongs say 出发 for the brief's 转移) · mos-5 hint 2: 纵队, 并肩
   (小伏's mos-5 after line).
 - gate-3's fact gives only De Morgan's first form, 非(A 且 B) = 非A 或 非B, and says a second form exists:
   gate-4's player has to find 非(A 或 B) = 非A 且 非B, which is gate-4's three-star circuit. Don't print the
   second form before gate-4 is solved (v1.1 hint standard, docs/CONTRACT.md §6). gate-3's hint 2 quotes 德·摩根.
 - No screen-position words (旁边, 右边…) in dialogue or facts: on phones the 网表 and 真值表 are tabs.
