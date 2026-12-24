# v1.1 fix notes — fix-prompt (player request 8)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

Request 8: 「对话有很重的AI味道；文本本身应该是个独立的东西，做一个Prompt文件，让玩家能把文本和Prompt交给其它模型来重新生成比较
自然且能够直接用在游戏里的文本文件。」 The player gives `text/PROMPT-rewrite-story.md` and `text/story.zh-CN.json` to another chat
model and loads its answer into the game.

Test 2 (`/home/user/spice-stage/v11/prompt-test2/NOTES.md`) ran the v2 prompt on model A and model B. The prompt made them
rewrite instead of polish (copied lines 79% → 13% and 2%), but they missed every rule left as prose: length, narrator
use, 「……」, 小伏's ！, lectures and reworded maxims, objects on stage (a telephone), mos-4's stars. The tester wrote a
full proposal (`prompt-test2/PROMPT-proposed.md`). This branch makes it the prompt, with the changes the lead asked for
and the ones below.

Branch `v11-fix-prompt`, from master 49c5ec3. Files changed:

- `text/PROMPT-rewrite-story.md`: v3 of the prompt.
- `tests/prompt.test.js` (new): the prompt checked against the story file.
- `docs/NOTES-v11-prompt.md`: a section 「v3 after test 2」 with the reasons and evidence.
- `docs/NOTES-v11-fix-prompt.md`: this file.

Not changed: `text/README.md` (fix-textpack owns it; wording below), `text/story.zh-CN.json`, all game code,
`docs/CONTRACT.md` (no documented behaviour changed: the output format of the prompt is the same) and the in-game manual
(it does not describe the prompt).

## Items

### P8-1 The tester's proposal becomes the prompt (E1–E6, E8–E15)

- **Change:** `text/PROMPT-rewrite-story.md` is `PROMPT-proposed.md` apart from P8-2 to P8-5. Each prose rule that
  failed in test 2 is now a number or a list, repeated in the self-check:
  - 任务: at most a tenth more lines per part (68 / 92 / 47), an opening of 20 lines at most, and eight funny lines that
    may stay.
  - 世界观: no telephone, screen or networked device in the basement.
  - 角色: 小伏 ends about half her lines with ！ (at most 60%); Rewop's launch broadcast is warm; Latot's regret is never
    said outright; at most 30 narrator lines (16 / 9 / 5); no narrated non-events; objects set up before use.
  - 必须保留: mos-4's three stars.
  - 硬性格式: before 3–7 and after 2–6 lines.
  - 去 AI 味: narrator endings at most 4 / 6 / 3; adjacent scenes don't both end on the narrator or on Δ; reworded
    maxims count as kept; the nine lecture lines listed; 「……」 6–12 in all and 2–4 per part.
  - 输出: each part's cap.
  - 自检: all of the above, per part.
- **Tests:** `tests/prompt.test.js`, tests 7 and 8: every count and cap in the prompt is recomputed from the story (scenes and
  lines per part, the +10% caps, the copy limits, Δ endings 34 of 40 and the under-half caps, the narrator-ending caps,
  narrator lines 12 / 6 / 3 and their caps, 23 「……」, the 18-line opening, the scene ranges, 小伏's ！ share). The
  original keeps every cap it is measured against. The lint (`/home/user/spice-stage/v11/fix-out/prompt/tools/lint-v3.js`)
  says all good. The tester's own `lint-proposed.js` also passes on v3 with the current story.

### P8-2 E7 dropped: no phone-row widths

- **Change:** removed from 硬性格式: the row widths (18–19 characters, 16–18 for the narrator), the 19–22 / 17–22 bands and
  the 「士气尚 / 可。」 example. Removed from the self-check: 「逐句数字数…一句不留」. Kept: 每句最多 60 字 and 最好在 30 字以内，
  最长 40 字.
- **Why:** the game now keeps a dialogue line's last row from holding one or two characters by itself (the lead's note).
  That is another group's change: on branch `v11-fix-keys` (c502aa6), `fitLastRow` in `src/ui.js` narrows the text box
  by whole characters (`--orph` in `src/styles/dialogue.css`, with `text-wrap:pretty`) for any text pack, in the dialogue
  box and the transcripts. It was not on master 49c5ec3 when I checked. Models count characters badly: v2 already warned
  about 17–22-character lines, and the test-2 answers still left one or two characters alone on 27 and 34 lines at
  390 px.
- **Tests:** `tests/prompt.test.js` test 6 fails if a row width, a character band or a counting item comes back (mutation:
  one phone-row line put back into 硬性格式 fails test 6).

### P8-3 gate-3's changed fact: no old formula left

- **Change:** since test 2, gate-3's fact prints only De Morgan's first form (49c5ec3); the second form,
  非(A 或 B) = 非A 且 非B, is gate-4's three-star circuit, and gate-3's keep list is 集合铃, 德·摩根.
  - 必须保留 rule 2's example: 「gate-3 fact 里的公式「非(A 或 B) = 非A 且 非B」」 → 「gate-3 的「德·摩根」」 (as on master).
  - 硬性格式's notation examples: 「A=1、1 + 1 = 10、非(A 或 B)」 → 「A=1、1 + 1 + 1 = 11、非(A 且 B) = 非A 或 非B」.
    「非(A 或 B)」 is no longer in the story, and 「1 + 1 = 10」 never was (the adder blurb writes 1+1=10). Each new example
    is a string of the story, so 「照原样写」 is true of it.
  - Searched the whole proposal for other mentions: no 非(A 或 B), no 两种写法, and the two gate-4 patterns of
    `tests/hints-steps.test.js` for the second form match nothing.
- **Tests:** `tests/prompt.test.js`:
  - test 1: every 「quote」 is story text, a 改法示范 line or a known non-story word;
  - test 3: rule 2's examples are keep words of their level;
  - test 4: the second form is nowhere in the prompt or in gate-3's fact;
  - test 5: the notation examples are in the story.

  The mutation run (`/home/user/spice-stage/v11/fix-out/prompt/mutation/`) shows what they catch:
  - the tester's proposal: tests 1, 3, 4, 5 and 6 fail;
  - the story before 49c5ec3: tests 3 and 4 fail;
  - the old formula put back into rule 2: tests 1, 3 and 4 fail.

### P8-4 New rule: the story does not solve the puzzle

- **Change:** 必须保留 rule 8, and a self-check line that repeats it. It covers the seven levels whose last hint leaves
  the player a step (mos-4, gate-2, gate-4, gate-5, gate-7, add-2, add-3; CONTRACT §6). Their before-dialogue and tier
  intro, and the previous level's after-dialogue and fact, may point a direction (the original 「那就再请德·摩根帮个忙」)
  but never give the wiring. De Morgan's law is written only as 「非(A 且 B) = 非A 或 非B」, the form gate-3's fact gives;
  the other form nowhere before gate-4 is solved, gate-3's fact included. Naming the allowed form keeps the rule clear
  when a model is handed an older export, whose gate-3 fact still gives both forms.
- **Why:** request 5's fix (hint 3 leaves one step) holds for an imported text only if the text does not print the
  step. `tests/hints-steps.test.js` checks the built-in text only, and the validator checks nothing of the kind. Two
  things in the prompt push toward the slip:
  - 去 AI 味 rule 8 asks for before-scenes where 小伏 tries and Δ corrects her;
  - the fact rule allows rewording, and gate-3's 「它还有另一种写法」 invites spelling out a well-known law.

  Test 2's answers printed no step before its level (checked with the hints-steps patterns,
  `/home/user/spice-stage/v11/fix-out/prompt/tools/step-leaks.js`). Their only hit is gate-3's old fact, which they copied
  from the story they were given. So the rule guards against a slip nobody has made yet.
- **Tests:** `tests/prompt.test.js` test 4:
  - rule 8 names exactly the levels of CONTRACT §6's last-hint standard;
  - its quotes are in the story, and the form it allows is the one gate-3's fact gives;
  - it forbids the other form in gate-3's fact too;
  - the self-check repeats it.

  Mutations: rule 8 naming the second form fails tests 1 and 4; add-3 swapped for gate-8 in its list fails test 4.

  `step-leaks.js` finds 0 steps before their level in the built-in text.

### P8-5 A spoiler line for the person who opens the file

- **Change:** the usage line at the top adds 「这份提示里有全篇剧情和几关的解法，还没打通的话小心剧透。」
- **Why:** the game will show the prompt and let the player download it (the lead's note). It quotes every gag, the
  epilogue, and two after-lines that state gate-3's and gate-4's circuits (去 AI 味 rule 8 lists them so the model
  removes them).
- **Tests:** none needed beyond the quote check (test 1). Read as a person would: headings, numbered rules and checklists
  as before, no new Markdown. The file still uses only `##` headings, `**` on the five role names, `-` lists and `- [ ]`
  checklists, as v2 did.

### P8-6 Regression test for the prompt

- **Change:** `tests/prompt.test.js`, 9 tests, loaded by `tests/index.js`. Besides the tests named above, test 2 checks
  that the 改法示范 lines are not in the story and that the eight funny lines are whole story lines. Test 9 checks the format
  rules against CONTRACT §10 and `SPICE.TextPack`:
  - the who keys, `MAX_LINE_CHARS` (60), `LAST_EPILOGUE_LINE` and `LEVEL_IDS` (关卡对照);
  - each banned word, position word and Markdown mark is in the prompt and gets a warning from `validate`;
  - the part-2 example of 输出, filled with the original gate text, validates with 0 errors and 0 warnings.
- **Why:** nothing tested the prompt. When gate-3's fact changed, the prompt and the tester's proposal kept quoting the
  old formula, and only reading caught it.
- **Tests:** the mutation run above. The v2 prompt fails 7 of the 9 tests (1, 2, 4, 5, 6, 7, 8), and one line added to
  gate-5's before-dialogue fails test 7.

### P8-7 README wording (left: fix-textpack owns text/README.md)

`text/README.md` still has a phone tip that describes what the game now handles and the prompt no longer asks for, and
nothing tells the player to look for a solution given away early. Checked against both master and fix-textpack's README
(`v11-fix-textpack` dd7d68e): both lines below are the same on both. Exact wording, for fix-textpack or the lead:

1. Replace the line 「- **在手机上看一遍。** 手机上一行只放得下 16–19 个字，第二行只剩一两个字的句子，删两个字就好看了。」 with:

   `- **在手机上看一遍。** 手机上一行只放得下十几个字，太长的台词要占好几行，读着累就拆成两句。`
2. In the tip 「核对题面、史实和梗」, before 「：这几处要自己看一眼。」, add:

   `，关前对话和 fact 有没有提前说出解法（是哪几关，见提示的「必须保留」第 8 条）`

   It names no formula, so the README gives nothing away itself.

A tip for an answer that is too long is not needed from me: fix-textpack's README already adds 「太长、超限就让它自己数」
(reply 「按自检再数一遍，超出的删掉」), which fits v3's per-part caps and self-check.

### P8-8 Test 3 (left)

Nobody has given v3 to a model yet. That needs model A and model B, which this task does not run: it works alone and
starts no agents. `prompt-test3/` exists and is still empty. The tester's `measure.js`, `proposed-limits.js` and
`threads.js` measure an answer against these limits (`proposed-limits.js` still counts the dropped phone band).

## Full test set

Final run on this branch at 8d990d2, the last commit that changes a file the tests read (the notes commit after it
changes only this file). `node build.js` → `dist/SPICE-MVP.html`, 580.9 KiB, sha256 50b16bc4…, byte for byte the file
built at 274ddc9: on this branch the build reads nothing that the branch changes (not even the prompt). Logs and a
summary: `/home/user/spice-stage/v11/fix-out/prompt/e2e-logs/final/` (the first run, at 274ddc9, is in `e2e-logs/`).
The e2e times are the best of the runs, each with the 1-minute load average when that run started; the unit time is
the final run's.

| suite | result | best time | load | runs |
| --- | --- | --- | --- | --- |
| `node --test tests/` | 196 tests, 196 pass, 0 fail (187 at master + 9 in tests/prompt.test.js) | 2.3 s (node: 2257 ms) | 5.59 | 2 |
| `node tests/e2e.js` | PASSED: 327 checks passed, 0 failed | 131.9 s (its own count; wall 132.2 s) | 5.59 | 3 (132.7 s, 131.9 s, 136.2 s) |
| `node tests/e2e-dialogue.js` | 123 passed, 0 failed | 33.0 s | 5.56 | 2 |
| `node tests/e2e-hints-gate.js` | PASSED: 294 checks passed, 0 failed | 37.6 s | 4.89 | 2 |
| `node tests/e2e-hints-ui.js` | PASSED: 114 checks passed, 0 failed | 37.3 s | 4.33 | 2 |
| `node tests/e2e-portraits.js` | 51 passed, 0 failed | 11.7 s | 3.41 | 2 |
| `node tests/e2e-textpack.js` | PASSED: 107 checks passed, 0 failed | 19.2 s | 3.70 | 2 |
| `node tests/e2e-transition.js` | 46 passed, 0 failed | 24.7 s | 4.08 | 2 |

Every run of every suite passed. Between runs, the e2e times differ by 4.3 s at most (e2e.js, at loads 4.0–5.6); this
branch changes no game code.

Scratch checks (not in the repository), in `/home/user/spice-stage/v11/fix-out/prompt/`:

- `tools/lint-v3.js` → `lint-v3.txt`: all good. On the tester's proposal it reports 11 problems.
- `mutation/A…H`: the regression test against the tester's proposal (fails 1, 3, 4, 5, 6), the v2 prompt (1, 2, 4–8),
  the old story (3, 4), a story with one more line (7), the old formula put back into rule 2 (1, 3, 4), a wrong level in
  rule 8 (4), rule 8 naming the second form (1, 4) and a phone-row line put back (6). Re-run on the final test file.
- `tools/step-leaks.js`: hint steps printed before their level, in the built-in text and the test answers.

## Known issues / for the lead

- **v3 is 24% longer than v2** (22,275 against 17,914 bytes; 5,236 against 4,156 Han characters; 150 lines against
  140). The tester's risk stands: a long prompt may dilute a small model's attention. Dropping E7 took out the rule that
  needed the most counting.
- **Imports are not checked against these rules.** The validator does not count copied lines, caps, narrator lines or
  「……」, and it does not look for a hint step before its level. The tester's §8.2 lists warnings worth adding. The give
  patterns of `tests/hints-steps.test.js` could become an import warning. Both are textpack decisions.
- **An old rewrite can bring gate-4's answer back.** A rewrite made from the story before 49c5ec3 carries gate-3's old
  fact. Checked with the test-2 answers: `TextPack.validate` gives 0 errors and 0 warnings for either model's part 2,
  and `TextPack.merge` replaces gate-3's fact with the one that prints 非(A 或 B) = 非A 且 非B on gate-3's pass card.
  The v3 prompt tells a model to drop that form even from an old file (rule 8), but a file rewritten earlier is
  imported as it is. This is a textpack matter (src/textpack.js), not changed here.
- **The in-game prompt viewer** (another group) should show the file as it is. It is plain text with light Markdown,
  readable without rendering.
