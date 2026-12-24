# v1.1 notes — prompt (a prompt the player can hand to another model to rewrite the story text)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

The player's request: 「文本内容这方面，对话是有很重的AI味道，文本本身应该是个独立的东西吧，你做一个Prompt文件，让我能够把文本和Prompt交给其它模型来重新生成比较自然且能够直接用在游戏里的文本文件。」

The text is already a separate file (`text/story.zh-CN.json`, CONTRACT §10). The `textpack` agent makes a rewritten file
usable in the game. This part adds the prompt and a guide for the player. No code changed.

## What changed

- **`text/PROMPT-rewrite-story.md`** (new, Chinese, about 3,250 Han characters, 14 KB). The player pastes it into any chat
  model together with `story.zh-CN.json`. Sections:
  - 任务: what the file holds; that the game shows one line per tap; that goals, 真值表 and 提示 teach the puzzle, so the
    story should not; what "AI 味" means here; that plot, puzzles and gags stay; a one-line map of what each level builds.
  - 世界观, 角色: setting facts, and for each `who` key a voice sheet (说话 / 在乎 / 不会说 / 例). The sample lines come
    from the file itself.
  - 必须保留:
    - the running threads and gags (taken from `docs/NOTES-story-threads.md`);
    - the `keep` arrays, because tutorials and hints quote them;
    - every letter string and digit in the brief, written as it is (3 stays 3);
    - unchanged facts;
    - the last epilogue line;
    - fields to copy as they are (format, version, lang, game, characters, tier name and era, client, keep; Δ is never a
      client);
    - the glossary and the words the unit tests ban.
  - 硬性格式: §10's errors and warnings written as rules. Also how many characters fit on a phone row, line counts per
    scene, no Markdown, full-width punctuation and no ASCII `"` inside text, and no words for places on the screen.
  - 去 AI 味: 8 concrete rules and 7 bad → better pairs, each with a real line from the file and its rewrite.
  - 输出:
    - JSON only: the answer starts with `{` and ends with `}`, with no fence.
    - Three parts unless the model is sure it can write the whole file at once. Part 1 is game, characters, prologue,
      tiers.mos and mos-1…5. Part 2 is tiers.gate and gate-1…8. Part 3 is tiers.adder, add-1…3 and epilogue.
    - Each part is a valid partial pack with format, version and lang, plus `"_part": "1/3"` and so on. Keys that start
      with `_` are ignored.
    - The prompt shows what part 2 looks like and tells the model to wait for 「继续」 between parts.
    - A model with short replies may split a part again between two levels.
    - A request for only some of the text (「只做第 2 段」「只改序章和 gate-4」) gets only those keys.
  - 交付前自检: a 7-item checklist.
- **`text/README.md`** (new, Chinese, for the player):
  - what is in `text/`, which JSON key shows where in the game, and the `who` keys;
  - three steps:
    1. Give the prompt and the JSON to a model. 设置 → 剧情文本 → 「导出当前文本」 gives the same JSON.
    2. Save each part as a UTF-8 `.json` file, one part per file. Prose and code fences around the JSON can stay.
    3. Load it in the game: 齿轮（设置）→ 剧情文本 → 「导入文件…」 or 「粘贴文本」 → 「检查」 → read the report → 「使用这份文本」.
       Import parts one at a time with 「叠加在已导入的「…」之上」 ticked. 「恢复内置文本」 takes two clicks.
  - a section for developers:
    - `node tools/check-text.js file.json` checks a file;
    - `node tools/check-text.js --merge part1.json part2.json part3.json` merges files into the built-in text;
    - `--out` writes the merge somewhere else;
    - `node build.js` and `node --test tests/` rebuild and test.
    - It says to check a new file *before* it replaces the built-in one, which the textpack notes asked for. Checked
      afterwards, the file is only compared with itself.
  - one line on each error (错误) and warning (提醒) in the report, in the textpack draft's wording;
  - tips: try one tier first, compare models with 剧情回顾, edit partial files by hand, export and continue, check the
    brief and facts by hand, read it on a phone;
  - what to keep when editing by hand.
- No other file changed. `text/story.zh-CN.json` and the shared files are untouched. There is no CSS and no
  `tests/e2e-prompt.js`, because nothing in the browser changed.

## Why it is written this way

- **The rules come from measuring the current text.** A scratch checker (`scratch/prompt-selftest/check-pack.js`,
  gitignored) counted the patterns in `story.zh-CN.json`:
  - 40 scenes: prologue, 3 × intro/outro, 16 × before/after, epilogue. 34 of them end on a Δ line, usually a maxim.
  - 「我们」 16 times, 「…就是…」 10, 「这叫/这就是」 6, 「，才」 6, 「记住」 4, 「——」 2, 「不在…在于」 1, and 23 「……」.

  Each pattern became one 去 AI 味 rule with a number the model can aim at, such as "fewer than half of the scenes end on
  Δ" and "at most 10 「……」". The examples are lines from the file, so the model sees exactly what to change.
- **Every rule the game depends on is in the prompt, and the checker backs it up.**
  - These come from the code and tests: who keys, line length, non-empty scenes, `keep` words, brief tokens, the last
    epilogue line, banned words (§10 and `tests/levels.test.js`), and that Δ is never a client.
  - The threads list is there because a rewrite done one tier at a time easily breaks the callbacks: the batteries, the
    OR chips, the 三角饭团, 一对冤家, the LEG warehouse.
- **Three parts:** the file is 29.7 KB. Pretty-printed, the parts are 11.8 KB, 15.9 KB and 7.3 KB, which most chat models
  can write in one reply. Each part is a valid partial pack (§10), so it can be imported alone, stacked in the game, or
  merged with `--merge`.
- **Phone rows:** I measured the dialogue box with Playwright.
  - At 390 px a row holds about 18 characters (narrator, Rewop and 小伏 at 18 px) or 19 (Δ at 16.5 px). At 360 px it is
    about 16 or 18.
  - Lines of 17–22 characters often leave one to three characters alone on the second row. The current text never does
    this.
  - So the prompt asks for lines of 30 characters or fewer (40 at most) and warns about the 17–22 range.

## Self-test: the prompt applied to the prologue and gate-4

I followed the prompt as the other model would, for the subset 「只改序章和 gate-4」. The answer is in
`scratch/prompt-selftest/answer-gate4-prologue.json` (gitignored). The first and second drafts are `.v1.json` and
`.v2.json`.

**Results on the final answer:**

- **My own checker** (§10 errors and warnings, plus the prompt's rules): 0 errors, 0 warnings.
  - Line counts: prologue 11 (was 10), gate-4 before 7 (6), after 7 (5).
  - `keep`, client and brief tokens are unchanged.
  - 2 of 3 scenes end on Δ, and 2 lines use 「……」.
- **The textpack draft's `tools/check-text.js`**, run read-only from its worktree: 「0 处错误，0 条提醒；改动了 1 关：24 句对话、1 条任务说明、1 条小知识」.
  The same answer wrapped in prose, a ```` ```json ```` fence and `"_part": "2/3"` gives the same result.
- **Merged into a copy of this worktree**: `node build.js` succeeds and `node --test tests/` passes 136/136. Those tests
  check the text's banned words, line lengths, keep words and epilogue.
- **Screenshots** of every line at 1440×900, 390×844 and 360×640, with a dump of where each line breaks: no page errors,
  and no line leaves 3 or fewer characters on its last row.

**What went wrong in my drafts, and what changed in the prompt:**

1. **Lines that broke badly on phones.** The first draft had five lines that left one or two characters alone on the
   second row on a phone (「士气尚 / 可。」「出 / 动了。」「取 / 电。」「倒 / 戈了。」「灭 / 了。」) and one line of 41
   characters. I added the 16–19-characters-a-row rule and the 17–22 warning to 硬性格式.
2. **An A/B mapping added to the brief.** The second draft wrote 「门口的探头是 A，通风口的是 B」, which the original
   brief does not say.
   - It happens to match the level data: gate-4's wrong-answer text 「只看了门口的探头，忘了通风口」 is wired to A.
   - But a model cannot see the level data, and no checker can tell when such a mapping is wrong.
   - Rule 3 of 必须保留 now says 「原文没写明的对应（比如哪个探头是 A）也不要自己补」, and the final answer keeps the
     original wording.
3. **Requests for part of the text.** The prompt only covered whole parts (「只做第 2 段」), but what I did was a
   subset. I added the subset rule: format, version and lang, plus only the changed keys.
4. **Part numbers.** A single example `"_part": "1/3"` could be copied into every part. The prompt now spells out 1/3,
   2/3 and 3/3 and shows what part 2 looks like (`tiers.gate`, `levels.gate-1…`), because a partial file most easily
   breaks at that level of nesting.
5. **Smaller fixes:**
   - 「16 关…一个不少」 contradicted the three-part split. It now says 「分段输出时，几段合起来一个不少」.
   - The Δ-ending count in the prompt said 31. The measured count is 34.
   - I added the option to split a part again between two levels.

What the self-test answer reads like (gate-4 after; the original ended on Δ's maxim 「少一块芯片，就少一个破绽。」):

```
xiaofu    绿灯亮了！三块芯片，刚好塞满控制盒。
narrator  （门外一阵嗡嗡声。绿灯灭了。）
delta     别出声。
narrator  （嗡嗡声远了。绿灯又亮了。）
xiaofu    两个先取反，再与一下，就是或非！德·摩根果然不占地方。
xiaofu    我去买早饭，顺路把或门要回来。给你带个三角饭团？
delta     ……带两个。
```

## How to try it

1. Open a new chat with any model. Paste all of `text/PROMPT-rewrite-story.md` and attach `text/story.zh-CN.json`, or
   paste it after the prompt. Reply 「继续」 after each part.
2. Save each part as a `.json` file.
3. Check it. You need the textpack branch for steps 3 and 4.
   - In a terminal: `node tools/check-text.js part1.json`.
   - In the game, which also needs the dialogue branch for the gear: 设置 → 剧情文本 → 「导入文件…」 → 「检查」 →
     「使用这份文本」.
4. To build the text in: run `node tools/check-text.js --merge part1.json part2.json part3.json`, then `node build.js`.
   Add `--out try.json` to write the merge somewhere else.

## Tested

- `node build.js`: built dist/SPICE-MVP.html (431.8 KiB).
- `node --test tests/`: 136 tests, 136 pass, 0 fail.
- `node tests/e2e.js`: PASSED: 326 checks passed, 0 failed (122.5 s).
- The self-test above: both checkers, 136/136 unit tests on the merged copy, and screenshots at three sizes, viewed one by
  one.
- I checked every UI label and command in `text/README.md` against the textpack and dialogue worktrees as they stand
  today:
  - the labels in `src/textpack.js`, the gear in the HUD on every screen, and 剧情回顾 on the level select;
  - the errors and warnings in `src/textpack.js`;
  - `tools/check-text.js` with `--merge` and `--out`.

## Known issues / for the lead

- **Several parts pasted in one box are combined** (fixed in `parseLoose` by the fix-textpack rounds; this used to be a
  known limit: only the last object survived). Fenced or not, the parts are combined in order, and a broken or cut-off
  part stops the import with its part number, line and column (CONTRACT §10). `text/README.md` says so.
- **The README depends on other branches.** It names UI from the textpack and dialogue branches (the gear/设置,
  剧情文本, 导出当前文本, 导入文件…, 粘贴文本, 检查, 使用这份文本, 叠加在已导入的「…」之上, 恢复内置文本 with two
  clicks, 剧情回顾) and also `tools/check-text.js`. If any of these change in the merge, update `text/README.md`. The
  textpack help line points to 「text 文件夹里的改写提示词」, which is this prompt.
- **No tool catches short last rows.** Nothing checks for a line that leaves 1–3 characters on its second row on a phone,
  because the break depends on the speaker's font size and the screen width. The prompt asks the model to avoid such
  lines, and the README says to read the text on a phone.
- **Some changes are only caught by reading.**
  - Facts and the meaning of the brief are compared only by tokens. A model can change a year in a fact, or swap what A
    and B mean in a brief, and get no warning. The prompt forbids both, and the README asks the player to check both by
    eye.
  - The validator does not compare the fields the prompt says to copy (game, characters, tier name and era, client) with
    the built-in text, so a model that renames them gets no warning. My scratch checker does compare them.
  - The style goals (fewer than half of the scenes ending on Δ, at most ten 「……」) are not checked by any tool.
- **Not yet tried with a real outside model.** I wrote the self-test answer myself. Weaker models are most likely to slip
  on ASCII quotes inside text, the 60-character limit, dropped brief tokens, and not stopping between parts. The checker
  reports the first three; the parser handles the fourth only when the parts are fenced (see the first item).

## v3 after test 2

Test 2 (`/home/user/spice-stage/v11/prompt-test2/NOTES.md`) gave the v2 prompt and the story file to model A and model B.
Both rewrote instead of polishing: copied lines fell from 79% (test 1) to 13% and 2%, and scenes ending on Δ from 32
of 40 to 13 and 6. Both kept every rule that the self-check turns into a number. Every rule left as prose was missed by
one model or both:

| rule in v2 | original | model A | model B |
| --- | --- | --- | --- |
| length (not stated) | 189 lines, opening 18 taps | 194, 20 | **258, 24** |
| 旁白少用 | 21 narrator lines | 27 | **55**, 17 scenes end on a stage direction |
| 「……」 about ten | 23 | **1** | 6 |
| 小伏 感叹号多 | 49% of her lines end in ！ | 51% | **78%** |
| after-scenes don't explain the circuit | | **4 lecture lines**, 3 reworded maxims | 3 short answers to her questions |
| objects must be on stage | | **a telephone** (gate-2) | **telephones** (gate-2, add-2), paper, 饭团 |
| mos-4's stars (not stated) | three stars | **one star** | three |

The tester wrote a full proposal, `prompt-test2/PROMPT-proposed.md`, that turns each of these into a counted limit or
an explicit list and repeats it in the self-check. **v3 is that proposal with the changes below.** Size: 17,914 →
22,275 bytes (4,156 → 5,236 Han characters, 140 → 150 lines).

### Kept from the proposal

The tester's notes number the edits E1–E15 (§7 there). All are in v3 except E7:

- 任务 (E1, E2): each part may grow at most a tenth (68 / 92 / 47 lines); the opening (prologue, mos intro, mos-1
  before) stays at 20 lines or fewer (18 in the original); scene ranges are caps, not targets. Eight funny lines may be
  kept word for word, inside the one-third budget.
- 世界观 (E3): no telephone, screen or networked device in the basement. News comes by people, by knocking, or from a
  radio that only receives (the epilogue's radio).
- 角色 (E4, E5): 小伏 ends about half her lines with ！ (at most 60%). Rewop's launch broadcast is warm, with no threat on
  the surface. Latot never says outright that he regrets it. The narrator: at most 30 lines (16 / 9 / 5 per part, the
  original has 12 / 6 / 3), nothing that does not happen, 「看了很久」 joins the stock phrases, and an object is set up
  before it is used.
- 必须保留 (E6): mos-4's 「三颗星，只发给不漏电的设计」, because the game scores it that way.
- 硬性格式 (E8): before 3–7 lines, after 2–6 (the original is inside both).
- 去 AI 味 (E9–E13): adjacent scenes don't both end on the narrator or both on Δ; narrator endings at most 4 / 6 / 3;
  a maxim with a word changed is not removed; the nine lecture lines of the after-scenes are listed word for word;
  「……」 6–12 in all and 2–4 per part, keeping the pause before a joke; the line before a punchline does not give it
  away.
- 输出 and 自检 (E14, E15): each part names its cap, and the self-check counts everything above per part.

### Where v3 differs from the proposal, and why

1. **E7 is dropped: no phone-row widths and no character counting.** The proposal gave the dialogue box's row widths
   (18–19 characters, 16–18 for the narrator), asked to avoid lines of 19–22 characters (17–22 for the narrator), and
   added a self-check item to count every line. Two reasons to drop it:
   - The game now keeps a dialogue line's last row from holding one or two characters by itself (the lead's note for
     this fix round; the change is another group's).
   - Models count characters badly. v2 already warned about lines of 17–22 characters, and the answers still left one
     or two characters alone on the last row in 27 (model A) and 34 (model B) lines at 390 px; the original has none.

   The 60-character hard limit and the advice (30 characters or fewer, 40 at most) stay.
2. **gate-3's fact.** Since test 2, gate-3's fact no longer prints 非(A 或 B) = 非A 且 非B, which is gate-4's
   three-star circuit (master 49c5ec3, CONTRACT §6). It prints the first form and says another form exists, and
   gate-3's keep list is 集合铃 and 德·摩根.
   - 必须保留 rule 2's example is 「gate-3 的「德·摩根」」, as master already had it.
   - 硬性格式's notation examples were 「A=1、1 + 1 = 10、非(A 或 B)」. The last two are no longer in the story (the adder
     tier's blurb writes 1+1=10 without spaces). They are now 「A=1、1 + 1 + 1 = 11、非(A 且 B) = 非A 或 非B」, each written
     as in the story. The formula also shows that 非A takes no space, which the spacing rule in the next sentence would
     otherwise "fix".
   - Nothing else in the proposal mentioned the old fact or formula. Checked: no 非(A 或 B), no 两种写法, and neither
     of the gate-4 patterns of `tests/hints-steps.test.js` for the second form matches.
3. **New 必须保留 rule 8: the story does not solve the puzzle.** It applies to the seven levels whose last hint leaves
   the player one step (mos-4, gate-2, gate-4, gate-5, gate-7, add-2, add-3; CONTRACT §6, player request 5). Their
   before-dialogue and tier intro, and the previous level's after-dialogue and fact, may point a direction (the
   original 「那就再请德·摩根帮个忙」 is the example) but never give the wiring. De Morgan's law is written only as
   「非(A 且 B) = 非A 或 非B」, the form gate-3's fact gives; the other form is written nowhere before gate-4 is solved,
   gate-3's fact included. Naming the allowed form keeps the rule clear for a model that is handed an older export,
   whose gate-3 fact still gives both forms. The self-check repeats the rule. Why it is needed:
   - `tests/hints-steps.test.js` checks the step against the built-in text only. An imported rewrite is not checked.
   - 去 AI 味 rule 8 asks for before-scenes where 小伏 tries, is wrong and is corrected. That invites the correction to
     state the wiring.
   - The fact rule allows rewording, and 「它还有另一种写法，下一关就用得上」 is an obvious place to spell out a famous law.
   - Test 2's answers print no step before its level by the same patterns. The only hit in them is gate-3's old fact,
     which they copied unchanged from the story they were given. So the rule guards against a failure that has not
     been seen yet, apart from that fact.
   - Importing such an answer today puts the old fact back: `TextPack.validate` gives 0 errors and 0 warnings for
     either test-2 part 2, and `merge` replaces gate-3's fact with the one that prints gate-4's circuit.
4. **One sentence for a person who opens the file.** The game will show the prompt and let the player download it. It
   quotes the whole plot and two after-lines that state gate-3's and gate-4's circuits, so the usage line now says
   「这份提示里有全篇剧情和几关的解法，还没打通的话小心剧透。」

### Checked

- **Lint.** `/home/user/spice-stage/v11/fix-out/prompt/tools/lint-v3.js` (output in `…/fix-out/prompt/lint-v3.txt`):
  all good. It is the tester's `lint-proposed.js` with this worktree's paths and these checks added:
  - every 「quote」 is in the story, in the invented 改法示范, or on a short list of non-story words (section names,
    patterns, banned words, replies to the model);
  - rule 2's examples are keep words of their level;
  - rule 8 names the seven levels of CONTRACT §6, quotes the story, and allows only the form of De Morgan's law that
    gate-3's fact gives;
  - the notation examples are in the story;
  - neither the old fact nor De Morgan's second form is anywhere in the prompt;
  - the phone-row rule is gone;
  - the format rules match CONTRACT §10 and `SPICE.TextPack` (below).

  On `PROMPT-proposed.md` the same lint reports 11 problems: the old formula in rule 2 and 硬性格式, the phone rows, and
  no rule 8. The tester's own `lint-proposed.js` also passes on v3 with the current story.
- **CONTRACT §10.** Every error and warning of the validator has a rule in the prompt:

  | §10 | in the prompt |
  | --- | --- |
  | not JSON, not an object | 输出: JSON only, from { to }; self-check: JSON.parse, no fences, comments or trailing commas, no ASCII " in text |
  | `format` / `version` | every part carries format, version (the number 1) and lang |
  | wrong type, empty dialogue, unknown `who`, empty `text` | 硬性格式: {"who", "text"}, the five keys; before 3–7 and after 2–6 lines |
  | unknown or missing keys, levels out of order | 硬性格式: the same keys in the same order, nothing missing once the parts are combined |
  | `_` keys ignored | "_part" |
  | more than 60 characters | 每句最多 60 字 (a hard limit in the prompt, a warning in the game) |
  | keep word missing; brief token missing; last epilogue line | 必须保留 rules 2, 3 and 5 |
  | banned words; position words; Markdown; half-width punctuation | rule 7's 不要写 list (all five words the validator knows, and more); 硬性格式 |

  The lint and the new unit test check this against `src/textpack.js` itself: `CHARACTER_KEYS`, `MAX_LINE_CHARS`,
  `LAST_EPILOGUE_LINE`, `LEVEL_IDS`, and a warning from `validate` for each banned word, position word and Markdown mark.
  The part-2 example of 输出, filled with the original gate text, validates with 0 errors and 0 warnings.
- **Regression test.** `tests/prompt.test.js`, 9 tests, part of `node --test tests/`. It fails when the prompt and the
  story drift apart. A mutation run (`/home/user/spice-stage/v11/fix-out/prompt/mutation/`) shows what it catches:
  - the tester's proposal: 5 tests fail;
  - the v2 prompt: 7 fail;
  - the story before 49c5ec3: 2 fail;
  - one line added to gate-5's before-dialogue: 1 fails;
  - the old formula put back into rule 2: 3 fail;
  - add-3 swapped for gate-8 in rule 8: 1 fails;
  - rule 8 naming the second form instead of the first: 2 fail;
  - a phone-row line put back into 硬性格式: 1 fails.
- **Steps before a level** (`…/fix-out/prompt/tools/step-leaks.js`, with the give patterns of `tests/hints-steps.test.js`):
  0 in the built-in text. In test 1's and both test-2 answers, the only hit is gate-3's old fact.

### Not done

- **Test 3.** Nobody has given v3 to a model yet. That needs the same two models, then the tester's `measure.js`,
  `proposed-limits.js` and `threads.js` on the answers. `prompt-test3/` exists, still empty.
- **Length.** v3 is 24% longer than v2. The tester's warning stands: a long prompt may dilute a small model's
  attention.
- **Nothing checks an imported text against these rules.** The validator does not count copied lines, line caps,
  narrator lines or 「……」, and it does not look for a step printed before its level. The patterns of
  `tests/hints-steps.test.js` could become import warnings; that is a textpack decision. Until then, a rewrite made
  from the story before 49c5ec3 (the test-2 answers, for one) brings gate-3's old fact back without a warning.
- **text/README.md** belongs to fix-textpack. Its phone tip (「手机上一行只放得下 16–19 个字，第二行只剩一两个字的句子，删两个字就好看了。」)
  describes the problem that the game now handles and the prompt no longer mentions. Wording for it, and for a check
  that the text does not give a solution away early, is in docs/NOTES-v11-fix-prompt.md.

### Two known issues above, as of this round

- 「Several parts pasted in one box: only the last one survives」 is fixed on `v11-fix-textpack` (8f32242, a parser
  that reads every balanced object): such a paste is combined, and that branch's README says so. Out of date once that
  branch is merged.
- 「No tool catches short last rows」: on `v11-fix-keys` (c502aa6) the game itself narrows the text box when the last row
  of a line would hold one or two characters (`fitLastRow` in `src/ui.js`), whatever text pack is loaded. That is why
  v3 drops the phone-row rule. Neither change is on master 49c5ec3, which this branch starts from.
