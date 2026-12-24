# v1.1 round 4: story text import (request 8)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

Branch `v11-r4-textpack`, from master 9e77c78. Items come from the textpack2 re-verifier (NV-1, NV-2) and the
completeness critic (G10, G13). Scratch files (scripts, logs, the master build, screenshots) are in
`/home/user/spice-stage/v11/fix-out/r4/textpack/`.

## T-1 (NV-1, critic G10): a damaged part with prose after it passed without an error

**What was wrong.** The NP-C rule of the last round skipped any short, complete `"key": {…}` on one line with text after
it. So `"levels": {"gate-5":{"fact":"新知识。"}} 这是第二段` next to a good pack gave 「检查通过」 and gate-5 was not
imported. The same after a `{` whose first key cannot be read (`{"version: 1, "levels": {…}} 没动。`).

**What changed** (`src/textpack.js`, `parseLoose` → `leftover`, new `contentPaths`, `lostQuote`, `proseLed`, `openBrace`).
A complete value of a pack key outside every pack must have the quotation's form: one line, at most 200 characters
with its key, and the sentence goes on after it. "Goes on" is now stricter: a letter or Chinese punctuation follows
(not a quote, a digit, a `{`, or a Latin letter stuck to the `}`). It is never a quotation after a broken `{` that a key
was read in (as before), or when a `{` is left open before it on its line (new: whatever stands in that `{`). Then it
is prose in two cases only:

1. **The sentence starts before it.** Between the start of the line (or the end of a complete object on that line) and
   the key there are at least two letters, none of `{ } [ ] " ' “ ” ‘ ’ 「 」 : ,`, no Latin letter or digit stuck to the
   key, and at most 300 characters. And no broken `{` before it is still open (no `}` since it), also on an earlier
   line. This keeps NP-C's two sentences.
2. **Skipping it loses nothing.** Every text in the value stands at a place that a complete pack of the text fills too
   (`contentPaths`: `levels.gate-4.fact`, an array is one place), or has no letter or digit (`"…"`). The pack may come
   later in the text, so these values are kept in `quotes` and judged after the whole text is read (`lostQuote`).

Everything else is the error it was at 9446621: that of the broken `{` before it, or 「"levels" 这一段不在一个完整的
{ } 里面…」. A value with an unknown level id or field (`"gat-1"`, `"fct"`) is an error too: it is a typo in a part,
not prose.

One side effect: a value judged at the end is reported after any other error in the text (before, the first problem in
reading order always won). With no pack at all in the text, a lone `"levels": {…} 没动。` now gets the 「不在一个完整的
{ } 里面」 error where it got 「没有找到剧情文本」.

**Tests.**
- `tests/textpack.test.js`: 「round 4, T-1 (NV-1): a damaged part with prose after it is an error, not a quotation」
  holds the re-verifier's texts (before a pack, after it, on its line, alone), the unreadable-key texts with and without
  the outer `}`, an open `{` on an earlier line, non-sentence leads and tails, and the texts that must still import
  (NP-C's sentences; covered values; placeholders; a pack that comes later). 「…seeded property check…」 is the
  re-verifier's `mut2.js` without the old build: 40,000 damaged texts; when one passes with its `"levels"` value intact
  and gate-1 missing, it must have the sentence form, and at most 5 may.
- `tests/e2e-textpack.js` (round 3 section, 9 new checks): the four NV-1 texts after a good pack give an error with
  使用这份文本 disabled in the real overlay; NP-C's two sentences still give 「检查通过」 before and after a pack.
  Screenshot `textpack-round4-1-damaged-part.png` (looked at: red report 「JSON 格式有误（第 2 段 JSON）：第 2 行第 1 列，
  "levels" 这一段不在一个完整的 { } 里面…」, the apply button dimmed).
- On a build of master (git archive 9e77c78 in the scratch folder, with this branch's test files): both unit tests fail
  (`master-unit-round4.log`) and 5 of the 9 e2e checks fail (`master-e2e-textpack.log`; the 4 NP-C checks pass there, as
  they should).
- The existing NP-B/NP-C, RV-2 and RV-3 tests pass unchanged.

**The re-verifier's scripts on this build** (logs in the scratch folder; `mut2.js`, `single.js` and `perf.js` are copies
with the path of the build changed, nothing else):

| Script | Result |
| --- | --- |
| `mut2.js` 600,000 texts, the re-verifier's seed 4242 | same 600,000; err→ok 0; ok→err 0; new drops 0 (master: 321 new drops, 614 err→ok) |
| `mut2.js` 600,000 texts each, seeds 1, 777, 31337, 9, 5 | 3,000,000 texts: err→ok 5, ok→err 0; 2 of the 5 are drops with the value intact (listed below) |
| `drop-fixedrng.js` 80,000 texts | pass 47,257, err 32,743, drops 0 |
| the repair's `dropfuzz.js` 150,000 texts | passes 99,480, errors 50,520, drops 0 |
| `single.js`, all 159,210 single-character damages | 0 new drops |
| `items.js` | same output as on master except the two NV-1 texts, which are now errors (and timings) |
| `perf.js` and my `perf2.js` (best of 3) | load 13.5 on 4 CPUs: 20,000 quotation lines 111 ms (46 ms at load 5), 200,000 stray `{` 554 ms (385 ms at load 5); 20,000 quotations on one line 194 ms (58 ms at load 4.4) |

**What is left, and why it is prose.** The differential fuzz is at 0 on the re-verifier's own run (seed 4242). Over five more seeds (3,000,000 texts) five
texts pass that were errors at 9446621 (`mut2-final.log`):

| Text (after or before the good pack) | Why it is prose |
| --- | --- |
| ` 说明 "levels": {"gate-1": {"fact": "新知识。"}} 好` (seed 1) | Case 1: the damage itself wrote a sentence. The `{` became 「 说明 」, the last `}` was deleted, and a word follows. Nothing of JSON is left before the key on the line. |
| ` 说明 "levels": {"gate-1":{"fact": "新知识。"}} 没动。` (seed 777) | The same. |
| ` 说明 "levels": {"gate-1": {"fact": "新知识。"}, "proloue": [{…}]} 没动。` (seed 777) | The same form (the value is damaged too). |
| ` 说明 "levels": {"gate-1": {"fact": "新识。"}} 没动。` (seed 31337) | The same form (the value is damaged too). |
| `"levels": {"gate-1": {"fact": "。"}}， {` (seed 1) | Case 2: the value holds no words, so nothing is lost. |

The first four have exactly the form of 「我保留了 "tiers": {"mos": {"name": "x"}} 没动。」, which must keep importing:
words, the key and its value, words. No rule that reads the text alone can tell them apart, and each needs three
damages that happen to spell a sentence (4 in 3,600,000). If the lead wants these to be errors too, the price is NP-C's
first sentence when the pack does not hold `tiers.mos.name`; case 2 alone would then decide.

Limits kept from before: the value must sit on one line within 200 characters. A damage that destroys the key itself
(`{xlevels": {…}}`) was prose before NP-C as well and still is, unless a `{` is left open on its line before a later
quoted key.

## T-2 (critic G13): README step 3's example could not happen; steps 2 and 3 disagreed

- `text/README.md` step 3 now quotes the report line of `tests/fixtures/textpack/test3-model-b/answer-2.json`, read from
  the real overlay (`readme-line.js`, `readme-line.log` in the scratch folder): 「检查通过。改动了 8 关：82 句对话；另有
  关卡之外的 8 句对话（层级 8 句）。91 句对话里，照抄或只改了一两个字的有 5 句（第 2 段 5 句）。」 A short sentence after
  it says how the line starts when there are 提醒.
- Step 2 now reads 「说明文字里有 `{` `}` 也没关系（长得像 JSON 的除外，见下一步）」. Step 3's bullet about prose that
  looks like JSON has a second example for T-1's rule (a line that is only 「"levels": {…} 没动」).
- Test: 「round 4, T-2: the report line in text/README.md is the real line of a real answer」 rebuilds the overlay's
  first line from the fixture and requires the README to quote it exactly; it also checks every such example in the
  README for copies ≥ lines − changed lines. Fails on master.

## T-3 (NV-2): the gate-4 warning on a denial and on two lines that mention both sides

Behaviour kept. `docs/CONTRACT.md` §10 (gate-4's answer) and the README's entry 「这是 gate-4 的答案」 now say that the
warning reads spellings and not meaning, that a denial and two lines with one side each raise it, and that it is only a
提醒. Test: 「round 4, T-3 (NV-2)…」 pins the two cases (one warning each, no error) and the two documents. Fails on
master (the documents).

## Not changed

- `tools/check-text.js` and `text/PROMPT-rewrite-story.md`: nothing in these items needs them.
- `tests/e2e-textpack.js` writes its screenshots to `shots/` (not in git), as before.

## Full test set

Run on the final build (`node build.js`: 672.5 KiB), load 9.5 to 11.2 on 4 CPUs (other agents); nothing failed, so no
suite was repeated. Logs: `logs/` in the scratch folder.

| Suite | Passed | Failed | At master |
| --- | --- | --- | --- |
| `node --test tests/` | 222 | 0 | 218 |
| `tests/e2e.js` | 373 | 0 | 373 |
| `tests/e2e-dialogue.js` | 222 | 0 | 222 |
| `tests/e2e-hints-gate.js` | 586 | 0 | 586 |
| `tests/e2e-hints-ui.js` | 370 | 0 | 370 |
| `tests/e2e-portraits.js` | 65 | 0 | 65 |
| `tests/e2e-textpack.js` | 200 | 0 | 191 |
| `tests/e2e-transition.js` | 73 | 0 | 73 |

## Repair round

The verifier marked T-1 "partly" and found NEW-1, NEW-2 and NEW-3. T-2 and T-3 were marked fixed and are unchanged,
except one README sentence (NEW-3). Scripts and logs of this round are in
`/home/user/spice-stage/v11/fix-out/r4/textpack/repair/`. Where this section and the sections above disagree, this one
holds: "skipping it loses nothing" above described places, and the rule now compares the text.

### T-1 and NEW-1: another text at a place a pack fills was dropped without an error

**What was wrong.** Case 2 took a quoted value for covered when a complete pack filled the same places, whatever the
text. `{"levels":{"gate-4":{"fact":"新知识。"}}}` followed by `"levels": {"gate-4":{"fact":"完全不同的另一条知识。"}}
这是第二段` gave 「检查通过」, and the second text was not imported. Without the damage it would have replaced the first.

**What changed** (`src/textpack.js`: `contentTexts` replaces the body of `contentPaths`; `lostQuote`; in `parseLoose`
`lead` replaces `proseLed`, new `strayClose`, `packEnd`, `JSON_BEFORE`).
- **Text, not place.** `lostQuote` now asks that every text in the value is, word for word, the text the complete
  packs hold at the same place (an array must be the same array), or has no letter or digit. Another text is the
  error 「"levels" 这一段不在一个完整的 { } 里面…」, as at 9446621.
- **Nothing of JSON around it, in both cases.** Before the key on its line there may be no quote and no square
  bracket, and no comma or colon right before the key. After the value there may be no `}` or `]` on the line that
  nothing opened. This closes three more drops the verifier's fuzz found: `"_part": "2/3", "tiers": {…}（其余不变）`,
  `{"prologuho": "delta", "text": "…"}, "tiers": {…} 没动。` and `我改了 "levels": {…}：} 没动。`
- **An open `{` is counted from the end of the last complete pack on the line** (`packEnd`), so a `{` inside a text
  of that pack no longer makes a sentence after it an error (the verifier's `c3.json`, first text).

**What is left, and why it is prose.** Only the sentence form (case 1): words, the key, a complete value, words, with
nothing of JSON before the key on its line. Case 1 does not look at the value, because 「我保留了 "tiers": {"mos":
{"name": "x"}} 没动。」 must import whatever the pack holds. So these pass, and their text is not imported:
- `如下 "levels": {"gate-2": {"fact": "MARK。"}} 这是第二段`, `第二段 "levels": {…} 这是第二段`, `好的"levels": {…}（其余不变）`,
  `如下 "epilogue": [{…}] unchanged`: the verifier's fuzz writes these itself (it puts 「如下 」, 「第二段 」 or 「我改了 」
  before the part and a sentence after it), and one more damage removes the `{`.
- The same form with a damaged key or text inside the value (`{"f（act": …}`, `{"gate好的-2": …}`, `"：MARK。"`).
- 「更正一下 "levels": {"gate-4": {"fact": "更正后的知识。"}} 请用这一条」 (the verifier's `c3.json`): a sentence that
  quotes a correction. CONTRACT §10 and README step 3 now say plainly that a quotation in a sentence is not imported.

Counts on this build: the verifier's `fuzz.js` gives 8, 4 and 4 drops in 400,000 texts each (seeds 20261223, 777,
31337; the fixer's build gave 30 and 36 on the first two, master 503). All 16 have the sentence form (listed in
`fuzz-*.log`, read one by one). `mut2.js` over seven seeds (4,200,000 texts): 6 texts pass that were errors at
9446621, 3 of them with the value intact; five are ` 说明 "levels": {…} 没动。` and one holds a value without words.
Making the sentence form an error is possible only by giving up NP-C's first sentence whenever the pack does not hold
the same text; I did not do that, because the brief asks to keep it.

### NEW-2: the usual ways to quote JSON in a sentence were errors again

`src/textpack.js`, `leftover` and `lead` (`LEAD_MARKS`). These are prose again, as on master:
- Inline code and bold: up to three `` ` `` or `*` may stand between the value and the rest of the sentence
  (「我保留了 `"tiers": {…}` 没动。」).
- An ASCII colon or comma in the sentence before it, when a blank and a letter follow (「说明: 我保留了 …」,
  「OK, 我保留了 …」). `ersion: 1, "tiers": {…}` is still an error: a digit or a quote follows there.
- A word in Chinese quotes that no colon follows (「我把“名称”保留为 …」, also in 「 」). `“version”: 1, …` is still an
  error.

Still errors, on purpose: a colon or comma right before the key (「说明: "tiers": {…} 没动。」, since that is also how
a pack without its `{` looks), an ASCII-quoted word before the key, and a lone `{` earlier on the line (「花括号 { 是
开头，我保留了 …」). The report ends with 「如果这只是说明文字，请删掉它再检查。」 for each.

### NEW-3: the notes and one README example said more than the rule does

- README step 3: the example was 「单独一行的 "levels": {…} 没动」. It now says the line is taken for a broken part
  when its text differs from the complete JSON's text at the same place, and adds that a short piece quoted inside a
  full sentence is skipped and not imported.
- CONTRACT §10: the paragraph on quotations is rewritten for the rule above, and says that case 1 does not look at the
  value.
- These notes: see the first paragraph of this section.

### Tests

- `tests/textpack.test.js`, 「round 4, T-1 (NV-1): a damaged part…」: the "pack wins" cases now expect an error
  (another text, a correction, a longer array, a later pack with another text); the same text still passes. New
  cases for JSON around a covered value, for NEW-2's forms and their damaged look-alikes, and for a `{` inside a text
  of the pack before the sentence.
- New test 「repair round, NEW-1: seeded property check…」: the verifier's `fuzz.js` without the old builds (40,000
  texts, a good pack that can fill the damaged part's place). A text that passes with the key and its value whole
  and the text missing must have the sentence form, and at most 5 may.
- `tests/e2e-textpack.js` (round 3 section, 7 new checks): two texts with another text at gate-4's place give an
  error with 使用这份文本 disabled; the same text is still skipped; four NEW-2 sentences give 「检查通过」. Screenshot
  `repair/textpack-round4-2-other-text-same-place.png` (looked at: red report 「JSON 格式有误（第 2 段 JSON）：第 2 行
  第 1 列，"levels" 这一段不在一个完整的 { } 里面…」, the apply button dimmed).
- On the fixer's build (git archive efb1f3b, with this round's test files): the T-1 unit test and the new property
  test fail, and 6 of the 7 new e2e checks fail (`efb-e2e-textpack.log`). On a build of master: 5 unit tests fail, and
  the two NEW-1 e2e checks fail with the five T-1 checks (`master-e2e-textpack.log`); NEW-2's sentences pass there,
  as they should. Both runs also failed the three RV-1 timing checks; the load was 18 when they ended (see below).

### Scripts on this build

| Script | Result |
| --- | --- |
| verifier's `fuzz.js`, 400,000 texts each, seeds 20261223, 777, 31337 | drops 8, 4, 4 (all the sentence form); stricter than both master and 9446621: 0; now an error but passing at 9446621: 0 |
| `mut2.js` 600,000 texts, seed 4242 | err→ok 0, ok→err 0, new drops 0 |
| `mut2.js` 600,000 texts each, seeds 1, 777, 31337, 9, 5, 8675309 | err→ok 6, ok→err 0; 3 drops with the value intact (the sentence form) |
| `drop-fixedrng.js` 80,000 texts | pass 47,257, err 32,743, drops 0 |
| `dropfuzz.js` 150,000 texts | passes 99,480, errors 50,520, drops 0 |
| `single.js`, 159,210 single-character damages | 0 new drops |
| verifier's `real.js` (18 fixture and text files, 20 concatenations) | same result as master for every one |
| `perf.js`, `perf2.js`, verifier's `real.js` timings, load 11 to 15 | 20,000 quotation lines 176 ms; 20,000 prose-led quotations on one line 395 ms; 200,000 stray `{` 1,257 ms (533 ms best in the second script; master 512 to 642 ms); 100,000 × `"levels": {} 好` on one line 810 ms (master 153 ms) |

### Full test set

Run on the final build (`node build.js`: 674.9 KiB) while other agents kept the load between 11 and 19 on 4 CPUs.
Logs: `repair/logs/`.

| Suite | Passed | Failed | Notes |
| --- | --- | --- | --- |
| `node --test tests/` | 223 | 0 | 222 before this round |
| `tests/e2e.js` | 373 | 0 | |
| `tests/e2e-dialogue.js` | 222 | 0 | |
| `tests/e2e-hints-gate.js` | 586 | 0 | |
| `tests/e2e-hints-ui.js` | 370 | 0 | run 3, load 4.6 to 4.8 |
| `tests/e2e-portraits.js` | 65 | 0 | |
| `tests/e2e-textpack.js` | 207 | 0 | run 2, load 6.8 to 10.3; 200 before this round |
| `tests/e2e-transition.js` | 73 | 0 | |

The two suites with timing checks failed under load before they passed:
- **`e2e-hints-ui.js`:** run 1 at load 14.1 to 12.9: 365 passed, 5 failed. Run 2 at load 8.3 to 10.5: 369 passed, 1
  failed. Run 3 at load 4.6: 370 passed. All failures are row-pacing and card-timing checks, different ones each run.
  This branch does not touch `src/ui.js`.
- **`e2e-textpack.js`:** run 1 at load 13.3 to 12.5: 204 passed, 3 failed, all three the RV-1 "answered at once"
  checks (3.2 to 3.6 s against a 3 s limit; the verifier measured that this time is Playwright filling the 30 KB
  text, on master too). Run 2 at load 6.8: 207 passed.
