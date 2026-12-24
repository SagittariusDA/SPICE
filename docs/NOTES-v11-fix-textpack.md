# v1.1 review fixes: story text import and export (request 8)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

Branch `v11-fix-textpack`, from master 49c5ec3. Review items: `fix-briefs/textpack.json` (F1–F8, CR-4, DP-3, DP-7,
phone-play-6) plus T-X6. Every item is listed below with what changed and how it was tested.

Files changed: `src/textpack.js`, `build.js`, `src/styles/textpack.css`, `tools/check-text.js`, `text/README.md`,
`tests/textpack.test.js`, `tests/e2e-textpack.js`, `tests/fixtures/textpack/` (new), `docs/CONTRACT.md` (§10 and the
Settings line of §11), and one line in `src/ui.js` `start()`.

## F2, F3, F4, CR-4, DP-7: one parser fix

Root cause: `parseLoose` cut the text from the first `{` to the last `}` and, when that failed, tried up to 40 later `{`.

Change (`src/textpack.js`):
- `jsonProblem` became `scanObject(s, start)`: the same strict scanner, but it scans one value from a given position and
  returns `{ end }` or `{ pos, message, eof }`. `eof` is set wherever the text runs out inside a value, including inside
  an escape (`"x\`, `"x\u00`) and inside a word or number (`tru`, `-`, `1.`, `1e`). Nesting deeper than 64 is an error
  (the scanner is recursive; a hostile text can no longer overflow the stack).
- `parseLoose` is rewritten. A text that is one JSON value is taken as before. Otherwise it walks the text: from each `{`
  that is not inside an object already read it calls `scanObject`.
  - complete object with a known top-level key → a pack; complete object without one → ignored (a `{ "who", "text" }` example);
  - several packs → `combine`d in order, fenced or not (F2);
  - a `{` that fails before the end of the text → prose or a broken example, skipped (F3, CR-4 a and b), unless its first
    key is a pack key or a `_` note: then it is a broken pack and the error is returned at once, even when other packs
    in the text are complete;
  - a `{` whose JSON runs into the end of the text → error with `truncated: true` (F4, DP-7). Scanning stops there, so
    an inner object can never be taken for the pack.
- `jsonError` adds 第 k 个代码块 (several fences) or 第 k 段 JSON (packs came before), and for a cut-off text the sentence
  「这段文本不完整，不能使用。如果是模型没写完，可以对它说「刚才那段没写完，请从这一段的开头重新输出」。」
- When nothing in the text is a pack: the first broken object that starts with a quoted key is reported; else
  「没有找到剧情文本…」 if there were complete objects; else the broken `{` that read the furthest.

Decision to know about: a broken part is an error even if other parts are fine. The brief says to skip fenced blocks
that do not parse when another block parses to a pack; I do that for blocks that are not packs (examples, prose), but
not for a block that starts with a pack key. Skipping a broken real part would bring back F2 (a part dropped with a
passing report).

One strict corner: text that ends in a bare `{` (for example prose cut right after a brace) is reported as cut off even
when complete packs come before it. It cannot be told from the start of another part.

Tests (`tests/textpack.test.js`):
- "F2: several unfenced JSON objects…": case A (two short objects), case B (the three real answers of each model, unfenced,
  fenced and with headings, equal to the combined parts), a broken second part and a broken first part are errors.
- "F3 / CR-4: prose around the JSON…": answer-3 + 「说明：每句都是 {who, text}。」, CR-4 (a) and (b), a valid example block is
  not merged, braces and escaped quotes inside strings, no pack at all.
- "F4 / DP-7: a cut-off answer…": answer-2 cut at 3000 (line = last line, `truncated`), the DP-7 text (第 1 行第 79 列,
  缺少 }), 20 ways of ending inside a value, deep nesting.
- "real answers cut every 7 characters…": the 9 real answers (copied to `tests/fixtures/textpack/{first,model-a,model-b}/`
  from `prompt-test/`, `prompt-test2/model-a/`, `prompt-test2/model-b/`), each alone, and each model's three joined plainly,
  in fences and with prose that holds braces: 31,000+ cuts. A cut inside a part must give an error with `truncated: true`
  and a line and column; a cut between parts must give exactly the whole parts before it. The existing parseLoose tests
  are unchanged and pass.
- Against the old `src/textpack.js` these four tests fail (checked by putting the old file back).
- `tests/e2e-textpack.js` "v1.1 review fixes": the same repros through 设置 → 剧情文本 → 粘贴文本 → 检查, and a cut sweep of
  model-b/answer-2 inside the browser.

## F1: the summary

`summarize()` now returns `levelLines`, `prologueLines`, `tierLines`, `epilogueLines`, `otherLines`, `clients`, `names`
besides the old fields (`lines`, `others`, `total` keep their meaning as sums). `summaryText()`:
- levels and outside: 「改动了 2 关：3 句对话；另有关卡之外的 3 句对话（层级 1 句、尾声 2 句）」
- only levels (wording unchanged): 「改动了 1 关：1 句对话」
- only outside: 「改动了关卡之外的 5 句对话（序章 5 句）」

`refreshStatus()` uses `summaryText` for the status line (it used to say only 「改动了 N 关」). `tools/check-text.js` prints
`summaryText` as before, so it shows the new sentence.
Tests: unit "F1: …" (answer-3 = 2 levels, 3 + 3 lines; answer-1; 5 prologue lines + 1 fact; outside only; the tool's
output). e2e: the report for answer-3, and the status line after an import and reload.

## F5: files that are not UTF-8

Choice: **refuse**, do not guess. `decodeBytes(bytes)` decodes with `TextDecoder('utf-8', { fatal: true })` and returns
「文件不是 UTF-8 编码，请另存为 UTF-8 再导入。」 on failure. I did not add the gb18030 retry: a damaged UTF-8 file often decodes
as GBK without an error, into wrong characters that would pass every check, which is the bug itself.
- 导入文件… reads the file with `readAsArrayBuffer` and `decodeBytes` (it was `readAsText(f, 'utf-8')`).
- `parseLoose` returns the same error, with line and column, for U+FFFD anywhere in the text (pasted text too).
- `validate` (`checkProse`) makes U+FFFD an error in every text field, so `setOverride` and a stored pack refuse it.
- `tools/check-text.js` reads bytes and uses `decodeBytes`.
Tests: unit "F5: …" (GBK, UTF-16, cut UTF-8, BOM, ArrayBuffer, the tool). e2e: a GBK file through 导入文件… is refused with
apply disabled; pasted U+FFFD; `setOverride`; a UTF-8 file with a BOM still imports.

## F6 and DP-3: the prompt in the game

- `build.js`: `text/PROMPT-rewrite-story.md` is inlined as `SPICE.STORY_PROMPT` (script `@story-prompt`, after the story
  text). `jsLiteral()` writes the value as JSON with every `<` as `\u003c` and U+2028/U+2029 escaped, so backticks, quotes,
  `$`, `</script>` and `<!--` are all plain data; the story text uses the same function. The build is now a function:
  `node build.js` builds, `require('./build.js')` exports `build({ out, promptFile, quiet })`, `jsLiteral`, `dataScript`,
  `storyPromptScript`. A missing, empty or non-UTF-8 prompt file stops the build. I did not edit the prompt file.
- `src/textpack.js` `mountSettings`: button 「导出改写提示词」 (`text-export-prompt`) after 「导出当前文本」. `onExport(kind)`
  serves both: download (`PROMPT-rewrite-story.md`, `text/markdown`), and the same text box with 复制 where downloads do
  not work. The help line (`text-help`) reads 「想换一种写法？先点「导出当前文本」和「导出改写提示词」，把这两样一起交给别的模型；…」.
  `TextPack.promptText()` returns the prompt.
Tests: unit "F6 / DP-3: …" (a prompt with `</script>`, `<!--`, backticks, quotes, `${}`, `$&`, U+2028, CRLF round-trips
through the script and through a whole build; the real prompt round-trips). e2e: the download equals the prompt file
read at test time, the text box, 复制, switching between the two exports, the help line; and a build with a hostile prompt
loaded in the browser (nothing runs, same number of scripts, the export returns the text unchanged).

## F7: confirmation after the reload

`setNotice(msg)` stores the message in `sessionStorage['spice.text.notice']` before the reload (apply and reset);
`takeNotice()` returns and removes it. `src/ui.js` `start()` has one added line that shows it as a 4 s toast. Messages:
「已换用剧情文本「名字」。」 and 「已恢复内置剧情文本。」
Tests: unit "F7: …" (once only; no sessionStorage; a throwing sessionStorage). e2e without URL flags: the toast after
使用这份文本 and after 恢复内置文本, on screen, and not again on the next load.

## phone-play-6

`src/styles/textpack.css`: `@media (pointer:coarse) { .tp-text { font-size:16px; } }`. Tests: e2e at 390×844 and 844×390
with touch: paste box and export box are 16px, nothing spills sideways, the four buttons are ≥ 44 px high; with a mouse
the box stays 13px. The iOS zoom itself cannot be reproduced in Chromium.

## T-X6: text/README.md

Step 1 says the game exports both files (and that the text folder holds the same two). Steps 2 and 3 now match the
parser: several parts may go into one paste or one file; a broken or cut-off part stops the import; files must be UTF-8.
New tip: reply 「按自检再数一遍，超出的删掉」 when an answer is too long or breaks the prompt's limits. The error list has the
two new errors.

## Left as it is

- **F8** (schema errors name a path, not a line): refuted by the verifier; not changed.
- `docs/CONTRACT.md` line 35 (§2, load order) still lists the story text and then `textpack.js`; the new `@story-prompt`
  script between them is described in §10. That line is outside the sections this group owns.
- The in-game manual does not mention the 剧情文本 section, so it needed no change.
- `docs/NOTES-v11-prompt.md` lists "several unfenced parts in one paste" as a known limit; that note belongs to another
  group. It is now out of date: such a paste is combined.

## Test counts (final run)

`node --test tests/`: 196 pass, 0 fail (textpack.test.js: 44, of which 9 are new).
`tests/e2e.js` 327, `e2e-dialogue.js` 123, `e2e-hints-gate.js` 294, `e2e-hints-ui.js` 114, `e2e-portraits.js` 51,
`e2e-textpack.js` 161 (was 107), `e2e-transition.js` 46: all pass.

## Repair round

The verifier marked all items fixed and found four new problems. NP-1, NP-2 and NP-3 are fixed here; NP-4 is half
fixed (see below).

### NP-1: a part broken before its first key's colon was dropped next to a complete part

Cause: `parseLoose` took a failing `{` for a broken pack only when `{ "key" :` with a pack key followed it; anything
else was prose, and the objects inside it were then read on their own as examples.
Change, in `src/textpack.js`:
- `scanObject` now also returns `keys`: the top-level keys it read before the break. It also gives the comment message
  (「JSON 里不能写注释…」) when a comment stands where a key should be.
- New `looseKey(s, p)`: the name written where a key should stand, in any spelling: after `//` or `/* */` comments, in
  `" "`, `' '`, `“ ”`, `‘ ’` or `「 」` quotes, or bare and followed by a colon.
- `parseLoose`: a broken `{` is a broken pack (an error, whatever else the text holds) when any of `keys`, the loose key
  right after the `{`, or the loose key at the break is a pack key or a `_` note. So `{ // 第 3 段`, `“format”`,
  `'format'`, `format:`, `"levels" {…}` and `{"note":"x", “levels”: …}` are all errors naming 第 k 段 JSON or 第 k 个代码块.
- After a broken `{` that is not a pack, the search goes on from the place where it broke, not from the next character,
  so objects inside a broken object are never read on their own.
- A `{` followed only by a comment or the start of a quoted key up to the end of the text is reported as cut off
  (`truncated: true`), like the bare `{` at the end was already.
Decision: a bare word without a colon (`{who, text}`, `{levels}`) stays prose, so that a sentence such as
「只改了 {levels} 和 {prologue, epilogue}」 after the JSON does not stop an import (that would bring F3 back).
Tests: unit "NP-1: …": the third answer of each of the 3 models, broken at its head in 8 ways (two comment forms,
`“ ”`, `' '`, `「 」`, unquoted, no colon, full-width colon), as the second, first, middle and fenced part: always an
error with the part and the line and column; the review's short form; a pack key after an unknown first key; a pack
inside a broken wrapper is not taken; prose with bare words still passes. e2e: the short form and three broken heads
through 粘贴文本 → 检查, apply disabled.

### NP-2: one such pack alone said 「没有找到剧情文本」 with no position

Same change: the broken pack is now recognised, so the error is the JSON error with line and column. For `“format”` it
is word for word the message master gave (「JSON 格式有误：第 2 行第 3 列，这里应该是一个用英文双引号 " 括起来的键，却是「“」。」).
When nothing is a pack, a broken object that starts with a key in any spelling still comes before 「没有找到剧情文本」.
Tests: unit "NP-2: …" (the same 8 broken heads on 3 answers, alone; the exact master message; each broken head after a
complete part and cut every character for the first 40 and every 7 after that never passes). e2e: three broken heads
alone report line and column.

### NP-3: pasted text with U+FFFD was told 「文件不是 UTF-8 编码…」

`parseLoose` now says 「文本里有读不出来的字符「�」（第 N 行第 M 列）：原来的文件不是 UTF-8 编码，请另存为 UTF-8 再导入。」. The message for
a file that fails to decode (`decodeBytes`) is unchanged. README error list and CONTRACT §10 follow. Tests: unit F5
test and the e2e paste check now match the whole sentence.

### NP-4: CONTRACT §2 load order; stale line in NOTES-v11-prompt.md

- `docs/CONTRACT.md` §2: I added the rewrite prompt to the load-order sentence (one line, between the story text and
  `textpack.js`). §2 is outside this group's sections; the edit is one clause, so a merge conflict there is unlikely
  but possible.
- `docs/NOTES-v11-prompt.md` is not changed: it belongs to fix-prompt, which is rewriting it at the same time. Its
  "several unfenced parts in one paste" known limit is out of date and should be dropped at merge time.

### Still open after this round

- A broken part whose break comes before any pack key and whose first key is not a pack key (`{"foo": 1,, "levels": …}`)
  reads as a broken example and is skipped when another part is complete. Telling it from a broken example would need
  guessing at the text after the break. CONTRACT §10 states this limit.
- An unquoted first key cut before its colon at the very end of the text (`{ form`) reads as prose, like `{who`.
- A pack wrapped in a second pair of braces (`{{…}}`) alone reports 「没有找到剧情文本」 without a position.

### Test counts (repair round)

After `node build.js`, with the final source: `node --test tests/`: 198 pass, 0 fail (textpack.test.js: 46, 2 new).
`tests/e2e.js` 327, `e2e-dialogue.js` 123, `e2e-hints-gate.js` 294, `e2e-hints-ui.js` 114, `e2e-portraits.js` 51,
`e2e-transition.js` 46: all pass. `e2e-textpack.js`: 167 of 168 in that run; the one failure was a wrong column number
in the new NP-3 check itself (43 for 47). After correcting that number, `e2e-textpack.js` alone: 168 pass (was 161).
Parser timing: 200,000 stray `{` take 0.75 s (load 6 on 4 CPUs); 50,000 `{ //` or `{ /* ` take 2 ms.
Logs: `/home/user/spice-stage/v11/fix-out/textpack/logs/repair/`.

## Round 3

The re-verification of the repair round found RV-1 (the comment patterns backtracked and froze the page), RV-2 (a
complete part dropped at a break) and RV-3 (prose naming a pack key blocked the import). They are fixed on branch
`v11-fix-textpack2`, with the copy count and the gate-4 warning: see `NOTES-v11-fix-textpack2.md`. Of the items listed
under "Still open after this round" above, the first (`{"foo": 1,, "levels": …}`) and the third (`{{…}}`) are closed
there; the second (`{ form` at the end of the text) stands.
