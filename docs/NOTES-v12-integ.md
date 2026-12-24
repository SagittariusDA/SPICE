# v1.2 integration: files-only text and art, the side-level runtime, 28 side levels

Branch `v12-integ` = master 1c7643c + `v12-files` + the four content branches (`v12-mos`, `v12-gate-a`, `v12-gate-b`,
`v12-add`) + `v12-core`. This note says how `v12-core` was merged, what was fixed after the merge, and what the
tests say. Background: `docs/NOTES-v12-files.md`, `docs/NOTES-v12-core.md`, `docs/NOTES-v12-side-*.md`, CONTRACT §13.

## The merge of `v12-core`

Seven files conflicted. The rule: from `v12-files`, no way to change text or pictures in the game (no import, paste,
override, export or prompt, for side text either); from `v12-core`, level ids read from the data, side validation
and merge, the build-time merge of `text/side-*.json`, `node build.js --fixtures`.

| File | Kept |
|---|---|
| `build.js` | core's `scripts(opts)`, `storyText(opts)` (through `TextPack.loadBuiltin`), `assemble`, the fixture build and its exports; files' script list without `@story-prompt` / `@art-prompt`, `ART_FLIP`, no `promptFile`, no `storyPromptScript`. |
| `src/textpack.js` | files' version (no stored override, export, prompt, settings); core's `SIDE_FILE_RE` and everything outside the conflict (ids, side validation, `loadBuiltin`, `levelFileIds`, `sideFiles`). `builtinText()` reads `SPICE.STORY_TEXT` or the files: `SPICE.STORY_TEXT_BASE` no longer exists. |
| `tools/check-text.js` | both headers: the validator is the build's; the built-in text is the story file with the side files. |
| `docs/CONTRACT.md` | `validate(pack, base, opts?)`, "used by `build.js` and `tools/check-text.js`" (no in-game import). |
| `tests/artpack.test.js` | core's `MAIN_LEVELS.length === 16` in files' rewritten G4 test. |
| `tests/textpack.test.js` | files' tests (the override tests core had touched are gone); core's `FILE` / `FILE_BASE` / `ENV` helpers. |
| `tests/e2e-textpack.js` | files' rewrite (shipped text shown, stored v1.1 record dropped, no import in the page). From core only what still applies: `BASE` is the built-in text as the build makes it (story file + side files, fixtures' text for the fixture build). Core's other edits were inside the import and export checks that no longer exist. |

Follow-ups of the merge, in the merge commit:

- `tests/levels.test.js` read `SPICE.STORY_TEXT_BASE`; it reads `SPICE.STORY_TEXT` or `TextPack.loadBuiltin()`.
- `tests/textpack.test.js`: `MAIN_LEVELS.length` where a test counted 16 levels; the lazy-rewrite helper walks
  `MAIN_LEVEL_IDS` (a side level has no scenes); the generated script's label is `text/story.zh-CN.json (+ text/side-*.json)`.
- `tests/side-gate-a.test.js`: the play-order slice stops at gate-5 without assuming gate-5 has no side levels, and
  checks that gate-5 follows gate-4s2.
- `tests/side-add.test.js` quoted add-1's pass card from the v1.1 text (`就是“10”`); the built-in text reads `真是“10”`.
  The check (the home's pass card reads the digits off) holds; the pattern takes either word.

## Fixes after the merge

1. **Last rows** (`tests/e2e-hints-gate.js`, 44 failures on the trial tree): 17 hints and 8 goals in 18 side levels
   left one or two characters alone on their last row. Each was reworded (list below), none padded with spaces or
   punctuation. The claim tests (`says(...)` in `tests/side-*.test.js`) quote the new wording where they pinned
   the old one; every claim is still proved in the simulator, and `tests/steps/*.js` hold unchanged.
2. **gate-1s1**: the last tutorial step (`until: 'ran'`) points at `run`.
3. **gate-7**: the first bubble said three inputs were new. It reads 「这一关有三个输入，真值表是 8 行。点表里任意一行，
   三个开关就会拨成那一行，方便你一行一行地慢慢检查。」 (the wording asked for left 「检查。」 alone at 390×844, so the last
   clause is three characters longer). No other main-level text claims a "first" that a side level now takes.
4. **Version**: `SPICE.UI.version` is `'1.2.0'`; the title footer and the end card say v1.2. The footer counts from
   the data: 「试玩版 v1.2：晶体管、门电路、半加器，共 16 关主线、28 关支线练习。鼠标和触屏都能玩。」
5. **任务 face of a side client**: side clients are 小伏 or a place or group (地下室安保, LEG 电池铺老板, 电池账本, 街角修理铺,
   LEG 仓库, 追电俱乐部, 接地会, 街口电池铺). `clientFace` already gives the work-order picture (`order`) to any client
   that is not a character, so no code changed: `TASK_SLOTS` stays `xiaofu latot order`. `tests/artpack.test.js`
   now checks every side client, and `art/README.md` names them in the `order` row.
6. **Rewrite prompt**: `text/PROMPT-rewrite-story.md` says 16 关主线 and ends with a section 支线练习关 (the four files and
   their counts, the fields, the answer's shape, what must not change). `tests/prompt.test.js` checks the counts
   and file names against the data and that the answer it asks for validates.
7. **Where side text lives**: the four `text/side-*.json` stay separate files, one per group. The build and
   `tools/check-text.js` read them with the story file; `--merge` writes a side level back to its own file.
   `text/README.md` has a section 支线练习关的文本 for the owner; the tool's usage text says the same.
8. **CONTRACT**: §13 no longer says a v1.1 pack imports in the game; §11 gives version 1.2.0 and the footer.
9. `tests/e2e-textpack.js`: the per-level check takes a side level as it is (no scenes, `fact` may be missing) and
   counts the side levels of the files in the page.

## Reworded texts

Hints (the card is the same width at 390×844 and 1440×900):

| Level | Old | New |
|---|---|---|
| mos-2s1 hint 3 | 要让 Y、Z 一起灭，导线该怎么连？ | 要让 Y、Z 两盏灯一起灭，导线该怎么连？ |
| mos-2s2 hint 2 | S 接 GND，Y 就是 0。 | S 要是接 GND，Y 就是 0。 |
| mos-3s1 hint 3 | 要让 Y、Z 一起亮，导线该怎么连？ | 要让 Y、Z 两盏灯一起亮，导线该怎么连？ |
| mos-3s2 hint 3 | S 那头该接一个什么样的节点？ | S 那头该接什么样的节点？ |
| mos-3s3 hint 1 | 管子一导通，就盖过它。 | 管子一导通，就把这个默认值盖过去。 |
| mos-4s1 hint 2 | 换一只管子，只在该拉低的时候导通。 | 换一只管子，让它只在该把 Y 拉低的时候导通。 |
| mos-4s1 hint 3 | 照这些行，选管子、接栅极。 | 照着这些行，选好管子、接好栅极。 |
| mos-5s1 hint 1 | 两个输入、一个输出，不用再接电源和地。 | 两个输入、一个输出，电源和地都不用自己再接了。 |
| mos-5s1 hint 2 | 哪个开关接哪个都行。 | 哪个开关接哪个引脚都行。 |
| gate-1s2 hint 2 | 送进焊死的非门。 | 送进焊死的那个非门。 |
| gate-2s2 hint 3 | 别让四把钥匙排成一串。 | 别让四把钥匙全排成一长串。 |
| gate-3s1 hint 2 | 它输出 1，就说明这两边至少有一边看到了闪电。 | 它输出 1，就说明这两个哨兵里至少有一个看到了闪电。 |
| gate-3s1 hint 3 | 第二个或门有两个输入引脚：各该接什么？ | 第二个或门也有两个输入引脚：这两个引脚各该接什么？ |
| gate-4s1 hint 2 | 可零件栏里没有或门，只剩非门。 | 可零件栏里没有或门，只剩下非门可用。 |
| gate-6s2 hint 3 | 三对里，真的每一对都非比不可吗？ | 这三对里面，真的每一对都非比不可吗？ |
| gate-8s1 hint 1 | 这一关要一个零件两样都会，S 说用哪样就用哪样。 | 这一关要让同一个零件两样都会，S 说用哪样，它就用哪样。 |
| add-1s1 hint 3 | 对上了，1 个零件就能拿三颗星。 | 对上了，只用 1 个零件就能拿三颗星。 |

Goals (checked in the 任务 panel and the goal chip at 1440×900, 1024×768, 1024×600, 390×844, 360×740):

| Level | Old | New |
|---|---|---|
| mos-2s1 | …门口有人（A=1）时，两盏灯都灭。 | …门口有人（A=1）时，两盏灯要一起灭。 |
| mos-2s2 | 门口没人（A=0）时灯亮；有人（A=1）时，灯 Y 跟着暗号开关 B 亮灭。 | 门口没人（A=0）时灯 Y 亮；有人（A=1）时，灯 Y 跟着暗号开关 B 一起亮灭。 |
| mos-3s1 | …电量不足（A=0）时，两盏灯都亮。 | …电量不足（A=0）时，两盏灯要一起亮。 |
| gate-1s1 | …拨动开关 A，两盏灯总是一亮一灭。 | …拨动开关 A，两盏灯总是一盏亮、一盏灭。 |
| gate-4s1 | …两个探头都是 0 时绿灯 Y 亮，否则红灯 Z 亮。 | …两个探头都是 0 时绿灯 Y 亮，否则轮到红灯 Z 亮。 |
| gate-5s2 | …（高手挑战：延迟不超过 6 级。） | …（高手挑战：把电路延迟压到 6 级以内。） |
| gate-8s2 | …但只要 V=1，Y 一律是 0。 | …但只要 V=1，Y 无论如何都是 0。 |
| add-2s2 | Q 是全票灯：三票都赞成才亮。T 是通过灯：至少两票赞成就亮。 | 全票灯 Q 要三票都赞成才亮；通过灯 T 至少两票赞成就亮。 |

The card and the panel wrap with the browser's orphan avoidance, so one or two added characters are often pulled
up or pushed down with a neighbour; the texts were measured in the page (same measure as the suite) until every
size held.

## Tests

`node build.js` (2647.5 KiB), `node build.js --fixtures`, `node tools/check-text.js` (0 errors, 0 warnings),
`node --test tests/`: 430 tests, 430 pass.

Browser suites, one after the other on the shared machine (load 0.7 to 1.9), commit 259d64a:

| Suite | Checks | Result |
|---|---|---|
| e2e | 841 | pass |
| e2e-side | 147 | pass (148 on the fixture build, `SPICE_DIST=dist/SPICE-fixtures.html`) |
| e2e-flow | 151 | pass |
| e2e-textpack | 27 | pass |
| e2e-dialogue | 254 | pass |
| e2e-transition | 143 | pass |
| e2e-keyboard | 122 | pass |
| e2e-portraits | 65 | pass |
| e2e-artpack | 108 | pass |
| e2e-board | 248 | pass |
| e2e-overlays | 184 | pass |
| e2e-hints-ui | 770 | pass |
| e2e-hints-gate | 4150 | pass |

The run before it (commit ffbbc9d) had two failures. `e2e-textpack` 25 / 26: the per-level check compared a side
level's missing scenes and fact with the page's empty ones (a fault of the merged test, fixed in 259d64a).
`e2e-hints-ui` 769 / 770: gate-6s1's last star lit at 1752 ms against the 1750 ms limit; run alone right after, the
suite passed 770 / 770, and it passed again in the full run of 259d64a. That is the star-rhythm check known to
depend on frame times; it was not changed.

`NODE_OPTIONS="--require ./tests/fixtures/side-preload.js" node --test tests/` (the fixture side levels inside the
unit tests) fails in 4 tests now that the game has side levels of its own: the fixtures hang under gate-1 and
mos-5, which have real side levels, so tests that list a home's side levels, take its first side level for the
exception, or compare the page's text with the disk see the fixtures too. The preload was a tool for the time before the content existed; `e2e-side` on the fixture build
still passes.

Logs: `/home/user/spice-stage/v12/out/integ/logs-259d64a/`, `logs-ffbbc9d/`, `logs-rerun1/`, `logs-rerun2/`.
Screenshots: `/home/user/spice-stage/v12/out/integ/shots/`.

## Not done, and things to know

- The side branches were written against the v1.1 story text (they branched before 1c7643c). Their tests pass on the
  new text, with the one quote above adjusted; no side brief was reread line by line against the new dialogue.
- At 390×844 the title footer breaks as 「共 16 关 / 主线、28 关支线练习」: readable, no lone last row.
- The end card's side line and the level list were looked at in the screenshots; nothing was changed there.
