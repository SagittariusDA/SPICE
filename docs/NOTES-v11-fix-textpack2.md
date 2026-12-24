# v1.1 round 3: story text import (request 8)

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

Branch `v11-fix-textpack2`, from master 60d09e2. Items: RV-1, RV-2, RV-3 (left by the re-verification of the last
round), NEW-1, NEW-2 (found by prompt test 3), DOC-1, DOC-2. The earlier rounds are in `NOTES-v11-fix-textpack.md`.

Files changed: `src/textpack.js`, `tools/check-text.js`, `text/README.md`, `tests/textpack.test.js`,
`tests/e2e-textpack.js`, `tests/prompt.test.js` (one new test), `tests/fixtures/textpack/test3-model-a/` and
`test3-model-b/` (new: the six answers of prompt test 3), `docs/CONTRACT.md` §10, `docs/NOTES-v11-prompt.md` (one item),
`docs/NOTES-v11-fix-textpack.md` (a pointer to this file).

Scratch folder: `/home/user/spice-stage/v11/fix-out/textpack2/` (`master/` is a build of master 60d09e2 from
`git archive`; `mtest/` runs the new tests on master's source; `logs/`; `rv.js`, `dropfuzz.js`, `copy.js`, `spoil.js`,
`timing.js`, `runall.sh`).

## RV-1: the comment patterns froze the page

Cause: the prefix `(?:\s|\/\/[^\n]*|\/\*[\s\S]*?\*\/)*` in `looseKey` and in `parseLoose`'s cut-off test can split one
comment in many ways, and both patterns fail on such text, so every split was tried.

Change, in `src/textpack.js`:
- New `skipGap(s, p)`: a loop that skips whitespace and comments. A `//` comment runs to the end of its line, a `/*`
  comment to the first `*/` (to the end of the text when it never closes). It looks at most 2,000 characters ahead.
- `looseKey(s, p)` calls `skipGap` and tests one sticky pattern (`LOOSE_KEY`, flag `y`) at that index. Its quantifiers
  are all bounded.
- New `cutAfterBrace(s, a)` replaces the cut-off pattern: `skipGap`, then one sticky character-class run.
- Other patterns that rescanned on hostile text:
  - `parseLoose` trimmed the text with `/\s+$/`, which is quadratic on a long run of spaces inside the text. Now
    `trimEnd()`.
  - The Markdown heading check in `validate` (`(^|\n)\s*#`) rescanned a field made of newlines from every line. It now
    skips blanks on one line only (`[^\S\n]*`); it matches the same texts.
- `parseLoose` has a work budget: 2,000,000 + 20 × length characters read by failed `{`. Past it the answer is
  「文本里读不通的 { 太多，没法检查。请只留下模型回答里从 { 到 } 的 JSON，再试一次。」 A megabyte of `{//` or `{/*` gets this
  in about 0.1 s; real text never comes near it.
- `scanObject` throws a plain object, not an `Error`: no stack is captured for each broken `{`.

I read every other pattern in the file (`BANNED`, `HALF_WIDTH`, `techTokens`, the number patterns in `scanObject`,
`lineCol`, `jsonError`): none nests an unbounded quantifier or is applied from many start positions to a long text.

Timing (best of 3, load 5.2 on 4 CPUs; `timing.js`): 200 slashes 0.03 ms, 200 block comments 0.14 ms, 50 lines of
`// a // b` 0.06 ms; 30 slashes already take 62 ms on master. 200,000 stray `{`: 390 ms (master 337 ms). The three real
answers together: 0.9 ms.

Tests:
- Unit "RV-1: comments after a "{"…": 200 and 40 slashes, 200 block comments, 50 lines of `// a // b`, an unclosed
  `/*`, each alone, after a complete part and as prose after a pack, each under 100 ms; seven texts of 120,000 to 200,000
  characters of broken starts or spaces under 1.5 s; `validate` on 100,000 newlines.
- Unit "RV-1: seeded fuzz…": 3,000 strings (mulberry32, seed 20261223) over `/ * { } " ' : ,` newline, space, letters,
  `levels`, `who`, `//`, `/*`, `*/`, `“ ” ： [ ] \`. Each string favours three symbols so that long runs turn up. 300
  of them are 5,000 characters long; two thirds have a real pack before or after. Every call must finish under 100 ms
  (best of 3 when slow) and give a pack or an error. The whole test takes about 0.5 s.
- e2e "round 3": the three texts pasted in 设置 → 剧情文本 → 粘贴文本 → 检查 on a page with 8 s timeouts: report within
  3 s, comment error, apply disabled; and `parseLoose` under 100 ms in the page.
- On master: both unit tests never finish (killed after 45 s, `logs/master-rv.log`); the e2e check gets no report in
  8 s (`logs/e2e-textpack-master.log`).

## RV-2: a complete part dropped at a break

Cause: after a broken `{` the search resumed one character past the break when a `{` stood there.

Change, in `parseLoose`:
- The search goes on at the break (`a = Math.max(a + 1, r.pos)`), so a `{` at the break is the next candidate.
- `scanObject` records the keys it read at **any depth** (it kept only the outermost). A broken object with a pack
  key at any depth is a broken pack.
- New `wrapperKey(v)`: a complete object that is not a pack but holds one further down (`{"data": {"levels": …}}`,
  `{"parts": [{…}]}`) is an error: 「这个 { } 把剧情文本包在了 "data" 里面，游戏读不到…请去掉外面这一层」. It used to count
  as an example and vanish.
- New `keyBefore(s, a)` and `leftover`: an object outside every pack that is the value of a pack key
  (`"levels": {…}`, `"prologue": [ {…}`) is what is left of a broken pack: an error. This closes the limit the last
  round left open (`{"foo": 1,, "levels": …}` next to a complete part). The error is that of the broken `{` before it;
  with none before it: 「"levels" 这一段不在一个完整的 { } 里面…」. A value that breaks before its first key
  (`"levels": {...}` in a sentence) stays prose.

Outcomes for the three layouts:
- (a) a part in a second pair of braces: **combined** (also `{{…}}` alone, which reported 「没有找到剧情文本」).
- (b) an example without its `}` before a part: **both parts imported**, as master and dd7d68e did.
- (c) a broken wrapper with the pack key one level down: **error** 「第 2 段 JSON：第 2 行第 48 列…」.

Two expectations of the last round's NP-1 test changed with the rules: `{{…}}` is now read, and a broken example with
a pack key one level down (`{"who": …, "text": {"levels": …} 坏了}`) is now an error.

Tests:
- Unit "RV-2: a complete part is never dropped…": (a), (b) in three spellings and three positions, (c), the sound
  wrapper (one and two levels, an array), the unknown first key, the leftover with no `{`, a heading that ends in a
  colon before a complete pack, the layouts with the real answers.
- Unit "RV-2: seeded property check…": 12,000 texts made of one to three complete packs with braces, broken and whole
  examples, wrappers, quotes and fences around them. Whenever the text passes, every pack must be in the result. The
  same check over 150,000 texts (`dropfuzz.js`): 0 drops; master drops a pack in 5,896 of 40,000.
- e2e: (a), (b), (c) and the unknown first key through the settings overlay.
- On master all of these fail.

## RV-3: prose that names a pack key

Change:
- `LOOSE_KEY`: a quoted name is a key only when a colon (`:` or `：`), a `{`, a `[`, a quote or the end of the text
  follows. `scanObject` records a key under the same condition. So `{"levels"}` and `{"who": “levels”}` are prose.
  `{"levels" {…}`, `{"levels"： …}`, `{"format" "x"}`, `{levels: …}` are still broken packs (the NP-1 test is
  unchanged for these).
- `jsonError`: when the part breaks on the line of its `{` and within 200 characters, the message ends with
  「如果这只是说明文字，请删掉它再检查。」 (the 200 keeps it off a pack written on one long line).

Tests: unit "RV-3: …" (seven prose forms before and after a pack; nine broken forms with the sentence; four cut-off
ends; no sentence for a part that breaks further down). e2e: the review's sentence passes; `{levels: 只改了一关}` is an
error ending in the sentence. Both fail on master.

## NEW-1: the copy count

Change:
- `scenesOf(pack)`: the dialogue scenes a pack holds, each with its part (1: prologue and the mos tier; 2: the gate
  tier; 3: the adder tier and the epilogue).
- `copyCaps(base)`: a third of each part's lines in the built-in text, rounded down: 20 / 28 / 14.
- `isCopy(line, scene)`: the line's text equals a line of the same built-in scene, or differs from one by at most two
  characters once punctuation, spaces and 「……」 are stripped, and by no more than a quarter of the longer line. This is
  measure.js's `verbatim` + `polish`. `isFixedLine`: tier title cards and the epilogue's last line are not counted.
- `copyCount(base, pack)` counts over the pack's **own** scenes only. `summarize()` adds `held`, `heldParts`,
  `copied`, `copiedParts`, `copyCaps`.
- `copyText(summary)` (internal name `copiedText`): 「204 句对话里，照抄或只改了一两个字的有 80 句（第 1 段 20 句、第 2 段 35 句、
  第 3 段 25 句）」. `copyWarnings(summary)`: one 提醒 per part over its cap, with the part, the count, the cap and
  「按自检再数一遍照抄的句子，重写超出的部分」.
- Shown in the check report (`showReport`), the status line (`refreshStatus`) and `tools/check-text.js`.

Results on prompt test 3: model A 80 (20/35/25), model B 16 (4/5/7), for the three parts together, for a full merged
file, and for each part alone. **No difference from measure.js.**

Decisions to know about:
- The warnings are not in `validate`. `validate(BASE, BASE)` must stay silent, and the built-in text against itself
  is all copies. The report and the tool add them to the validator's warnings when there are no errors.
- measure.js takes the nearest original line (first on a tie) and then applies the quarter rule; `isCopy` asks whether
  **any** line of the scene passes. The two can differ only when two original lines of a scene are equally near and
  one fails the quarter rule; it does not happen in the six test answers.
- A full file edited by hand in one place holds 184 copied lines and gets three warnings. The warning says
  「如果这是模型重写的，可以回复它…」 and the README says to ignore it for a hand edit. Not counting untouched scenes would
  hide exactly the copy the count is for (a model that returns a part with half its scenes untouched).

Tests:
- Unit "NEW-1: summarize counts the copied lines…" (both models: merged, as a full file, each part, through the
  parser; the sentences; part 1 at its cap gets no warning), "NEW-1: what counts as a copied line" (0 to 3 characters
  changed, punctuation only, another speaker, another scene, the quarter rule, fixed lines, lines the pack does not
  hold, wrong types, the hand-edited file), "NEW-1: tools/check-text.js…".
- `tests/prompt.test.js` "prompt: the copy limits printed in 自检 are the caps the game's import report uses": the
  prompt's three numbers equal `TP.copyCaps(story)`, and the game's parts hold the prompt's line counts (62/84/43).
- e2e: the model A and model B reports, the two warnings, the count of 提醒 in the first line, one part alone, the status
  line after the import.
- On master all fail. The e2e checks of the last rounds that compared a whole summary now expect the copy sentence
  too (five checks).

A bug I made and the unit tests did not see: `mountSettings` has its own `copyText` (the clipboard), which hid the new
function, so the report showed the warning but not the sentence. The e2e run caught it; hence the internal name.

## NEW-2: gate-4's answer before gate-4

Change, in `validate`: `SPOILERS`, four patterns built from small pieces, and a last pass (`spoil`) over the texts read
before gate-4 is solved. A match is a 提醒 at the field's path: 「这里写出了「非(A 或 B) = 非A 且 非B」：这是 gate-4 的答案，
玩家在解开 gate-4 之前就会读到。建议删掉这句。」
- Where: the prologue; `tiers.mos.intro`, `tiers.mos.outro`, `tiers.gate.intro`; every tier's `name`, `era`, `blurb`
  (the level select shows them from the start); every field of mos-1 … gate-3; gate-4's `client`, `brief`, `before`.
- Spellings: either side first; `( )`, `（ ）` or no brackets; other letters or short words for A and B, the same two
  on both sides (back-references); 非 / NOT / ¬ / ! / ~; 或 / OR / ∨ / + / |; 且 / 与 / 和 / AND / ∧ / & / ·; `=`,
  `＝`, ≡, 等于, 就是, 相当于…; 「或非 = 非A 且 非B」 and its reverse.
- Every quantifier is bounded (RV-1's lesson).

Results: the built-in story 0; both test-3 answers 0; the story at 71c530e: one, at `levels.gate-3.fact`. The three
older answer sets in `tests/fixtures/textpack/` (made from the old story) each raise it at gate-3's fact, which is the
case the warning is for.

Tests: unit "NEW-2: …" (21 spellings; 12 texts that must not match, the first form among them; the 14 places that
count and the 11 that do not; a long hostile field; the tool's output). e2e: the old fact through the overlay. Both
fail on master.

## DOC-1 and DOC-2

- `text/README.md`: the two edits from the prompt fixer, verbatim (the phone tip; the insertion in 核对题面、史实和梗).
  The tip 「改得太少就让它重写」 now explains the copy sentence and the three caps instead of the 120-line rule. Read
  whole against the v3 prompt, the report and the buttons: step 3 now quotes the report's first line and says where the
  same two sentences show after an import; it says what the 「如果这只是说明文字…」 ending means; the error list has the
  wrapped and the half-pasted pack; the warning list has the copy cap and the gate-4 warning (without the formula). The
  button names, `_part`, 「继续」 and the 60-character limit already matched.
- `docs/NOTES-v11-prompt.md`: the known issue "several parts pasted in one box: only the last one survives" now says
  they are combined.
- `docs/CONTRACT.md` §10: the parser rules above, the copy count, the gate-4 warning. §11 needed no change.
- The in-game manual does not describe the text import; nothing to change there.

## Left as it is

- An unquoted first key cut before its colon at the very end of the text (`{ form`) still reads as prose, like `{who`.
- A text that is one JSON array of packs (`[{…}, {…}]`) is still 「文本包必须是一个 JSON 对象…现在是数组」: an error,
  so nothing is dropped.
- The gate-4 warning matches formulas, not prose: 「两个都取反再与起来就是或非」 before gate-4 is not caught. (The repair round widened which formulas match; see below.) The README tip
  still tells the player to read those scenes.
- Commits: RV-1, RV-2 and RV-3 are one commit (they change the same loop), NEW-1 and NEW-2 another, the documents a
  third.

## Test counts (final run)

At 302d8fb (the last commit that changes code or tests; the commit after it adds these notes only), after
`node build.js` (rc 0, 660.8 KiB), load 4 to 7 on 4 CPUs. Logs: `fix-out/textpack2/logs/final/`.

| suite | result |
| --- | --- |
| `node --test tests/` | 217 pass, 0 fail (207 at master; textpack.test.js has 9 new tests, prompt.test.js 1) |
| `tests/e2e.js` | 373 passed, 0 failed |
| `tests/e2e-dialogue.js` | 204 passed, 0 failed |
| `tests/e2e-hints-gate.js` | 586 passed, 0 failed |
| `tests/e2e-hints-ui.js` | 360 passed, 0 failed |
| `tests/e2e-portraits.js` | 65 passed, 0 failed |
| `tests/e2e-textpack.js` | 187 passed, 0 failed (168 at master; 19 new) |
| `tests/e2e-transition.js` | 73 passed, 0 failed |

The new checks on master (`fix-out/textpack2/logs/`): `tests/e2e-textpack.js` against master's build fails 20 checks
(15 new ones and the 5 that now expect the copy sentence; of the 4 other new ones, 2 do not run because the page
is frozen and 2 are negative checks that hold on master too); the two RV-1 unit tests do not finish; the other eight new unit tests fail.

## Repair round

The verifier marked all seven items fixed and found one minor problem and five nits (NP-A … NP-F). This round fixes
all six. Commits: 1f2c78e (code and tests, NP-A to NP-E), 0ea7b0f (README and CONTRACT, NP-D and NP-F), and the commit
that adds this section. Scratch: `fix-out/textpack2/pre/` is a build of 9446621 (the branch before this round) from
`git archive`; `npa.js`, `npbc.js`; logs in `logs/repair/` and `logs/repair-final/`.

### NP-A (minor): the gate-4 warning missed the formula with other joins

`src/textpack.js`, `SPOILERS` and `validate` (the `spoil` pass):
- Between the two sides of the formula the patterns took only white space, an equals word and white space. They now
  take any 10 characters that do not end a sentence (`JOIN`: not 。！？?；; or a newline). The operands are the same on
  both sides (back-references), so a loose join cannot pair two unrelated formulas. Caught now: 就等于, 也就是, a
  colon, →, 其实就是, 可以写成, 「和 … 是一回事」.
- Two new patterns for the postfix spelling: `(A+B)' = A'B'` and its reverse (', ′ or ’; single letters; the same
  two letters on both sides).
- After 「或非」, which names no operands, the join must still say "is"; that list grew by a colon, an arrow, 写成, 写作,
  叫 (`IS`). It stays strict on purpose: 「或非门不难，非常简单且非常好用」 must not match.
- The formula split over two dialogue lines that follow each other: `spoilLines` joins the end of a line (its closing
  punctuation dropped) and the start of the next, and reports a match at the first line: 「这一句和下一句连起来写出了「…」：
  这是 gate-4 的答案…建议删掉这两句里的式子。」 A line that holds the formula whole is reported once.
- Every quantifier is still bounded. Hostile fields of 200,000 to 330,000 characters: 105 ms at worst (`npa.js`),
  39 ms at worst in the verifier's `new2.js`.

Still not matched, as before: prose that describes the circuit without a formula; an overbar spelling.

Tests: unit "NEW-2: …" has 14 new spellings that must match (the verifier's eight among them), 9 that must not (the
first form with the same joins, a sentence end between the sides, the postfix first form, other operands), the split
over two lines (reported once, at the first line; a question and its answer; not after gate-4; not the first form) and
five hostile fields. e2e: 「其实就是」 in gate-2's fact and the split in gate-3's `before`, through the overlay. Both fail
on master and on 9446621. The built-in story and both test-3 answers still raise nothing; the story at 71c530e and the
three older fixture sets raise exactly one, at gate-3's fact; the verifier's 22 negatives still raise nothing.

### NP-B (nit): an example with a pack-key name inside was refused as a wrapper

`wrapperKey` asked only for a key name. New `innerPack(x)`: an inner object is a pack when a content key has a value of
its type (`levels`, `tiers`, `characters`, `game`: an object; `prologue`, `epilogue`: an array) or when it has two or
more pack keys. So `{"who":"x","text":"y","meta":{"levels":3}}` and `{"info":{"version":2}}` are examples again, and
`{"data":{"levels":{…}}}`, `{"data":{"format":…,"version":1}}` are still errors.

### NP-C (nit): a quoted key with a small sound value blocked the import

`parseLoose`, `leftover(a, end)`: a complete value after a pack key is a quotation in the prose, and skipped, when all
of these hold: it is on one line; with its key it is at most 200 characters (`QUOTED`, the same number the
说明文字 sentence uses); the sentence goes on after it on the same line (the next character is not a comma, `}`, `]` or
the end of the line; for an array, its `]` must close on that line first); and no broken `{` with a key came before it
since the last complete pack. So 「每句写成 "prologue": [ {"who":"delta","text":"好"} ] 。」 and 「我保留了 "tiers": {…}
没动。」 pass. Still errors: the same value at the end of its line or of the text (「我改了 "levels": {…}」, the last
round's test), before a comma or a bracket, over several lines, longer than 200 characters, or after
`{"foo": 1,, `.

This is a judgement call: a one-line fragment followed by prose is now read as prose. A complete pack is still never
dropped: `dropfuzz.js` (150,000 texts) and the verifier's `drop.js` (60,000 texts) both report 0 drops after the change.

Tests for NP-B and NP-C: unit "repair round, NP-B and NP-C: …" (7 examples before and after a pack; 7 wrappers alone,
before and after a pack; 5 quotations before and after a pack; 8 pieces of JSON that stay errors). e2e: an example and
a quotation before a pack pass; a real wrapper is still an error. On 9446621 the unit test and the first e2e check
fail. On master the example and the quotation were imported (the last round introduced both problems), so there the
positive checks hold and the test fails only at the wrapper, which master ignored.

### NP-D (nit): 「第 N 段」 had two meanings

`copyWarnings` names what the part holds: 「第 2 段（门电路层级）有 35 句是照抄的…」 (`PART_NAMES`: 序章和晶体管层级 / 门电路层级
/ 半加器层级和尾声, the tier names of the built-in text). The summary sentence is unchanged (it is the brief's wording).
README: the tip 「改得太少就让它重写」 says that these are the prompt's three parts, not the pieces of JSON pasted, and
which levels each holds; the warning list names them too. CONTRACT §10 says the same. Tests: the unit and e2e checks
of the warning text expect the names (they fail on 9446621).

### NP-E (nit): 说明文字 was appended to packs that break in their first line

`jsonError` gets `noProse` when the part is a pack for certain:
- it broke inside an inner object or array, or after one was read whole (`scanObject` now returns `nested`): a
  compact pack on one line with a trailing comma;
- a pack key stands after a comment right after the `{`;
- the text was cut off after a pack key (`{"levels"`, `{"levels":`): the advice there is to ask for the part again.
`{"levels" {…`, `{levels: 只改了一关}`, `{"note":"x", "levels" {…` and a cut-off `{“台词` keep the sentence (the RV-3
test is unchanged for them; only `{"levels"` moved to the new list).

Tests: nine forms in the unit test "RV-3: …", alone and after a pack; one e2e check. They fail on 9446621. (Master has
no such sentence at all.)

### NP-F (nit): wording in the docs

- `docs/CONTRACT.md` §10: the full-width semicolon is gone (「the summary is `summaryText` and `copyText`」).
- `text/README.md`: the list of places for the gate-4 warning now has all of them: the prologue, the three tiers'
  names and blurbs, the mos tier's intro and outro, the gate tier's intro, every field of mos-1 to gate-3, gate-4's
  client, brief and `before`; and it says the formula split over two lines counts.
- CONTRACT §10 also follows NP-A, NP-B, NP-C and NP-E.

### Things to know

- The three code changes NP-A to NP-E are one commit, not one per item: their tests sit in the same two files and
  interactive staging is not available here.
- Two lines read together can raise the gate-4 warning when the first ends its sentence, as in a question and its
  answer (「非(A 或 B) 等于什么？」 / 「非A 且 非B。」). That is meant. A sentence end in the middle of either line stops it.
- The build is 665.2 KiB (660.8 before this round).

### Test counts (repair round)

At 0ea7b0f (the last commit that changes code, tests or documents the tests read; the commit after it adds this
section only), after `node build.js` (rc 0), load 1.7 to 3.8 on 4 CPUs. Logs: `fix-out/textpack2/logs/repair-final/`.

| suite | result |
| --- | --- |
| `node --test tests/` | 218 pass, 0 fail (217 before this round; 1 new test, 3 extended) |
| `tests/e2e.js` | 373 passed, 0 failed |
| `tests/e2e-dialogue.js` | 204 passed, 0 failed |
| `tests/e2e-hints-gate.js` | 586 passed, 0 failed |
| `tests/e2e-hints-ui.js` | 360 passed, 0 failed |
| `tests/e2e-portraits.js` | 65 passed, 0 failed |
| `tests/e2e-textpack.js` | 191 passed, 0 failed (187 before; 4 new) |
| `tests/e2e-transition.js` | 73 passed, 0 failed |

The changed checks on the older code (`logs/repair/`): on a build of 9446621, `tests/e2e-textpack.js` fails 4 checks
(NP-A, NP-B/NP-C, NP-E, and the copy warning's new wording) and the five touched unit tests fail; on master's build it
fails 22 (the 20 of the last round, NP-A, and the wrapper check).

Timing (best of 3, load 1.6): 200 slashes 0.03 ms, 200 block comments 0.16 ms, 50 lines of `// a // b` 0.07 ms,
200,000 stray `{` 319 ms, three real answers 0.86 ms. The verifier's fuzz (`rv23.js`, 3,000 strings): 9.1 ms at worst.
