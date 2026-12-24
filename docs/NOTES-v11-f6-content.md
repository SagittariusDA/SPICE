# v1.1 f6-content: last art-pack and text fixes

> v1.2: the in-game import, export and mirror described here are gone. Text comes only from text/story.zh-CN.json and pictures only from art/<slot>.<ext>, both at build time. See docs/NOTES-v12-files.md.

Branch `v11-f6-content`, from the integration build `ab2729b`. Source of the items: `final-f5.json`
(`critic.gaps` G2, G4, G5, G6, G12, G13, G14, G16 and the two playthroughs' findings).

## What changed

| Item | Gap | Result | Where |
| --- | --- | --- | --- |
| 1 | G2 | fixed | `art/samples/{delta,xiaofu,rewop}.svg`, `art/README.md` |
| 2 | G4 | fixed | `src/artpack.js` (`README_TEXT`, `DIALOGUE_SLOTS`, `TASK_SLOTS`, preview) |
| 3 | G5 | fixed | `src/artpack.js` (`NEEDS_ALPHA`, `OPAQUE_NOTE`, preview) |
| 4 | G6 | partly: the README line only | `art/README.md` |
| 5 | G16 | fixed | `src/artpack.js` (`showImport` → `check`) |
| 6 | G13, G14 | partly: level strings done, story file left | `src/levels/{mos-1,mos-2,mos-3,gate-1,gate-7,add-1}.js` |
| 7 | G16 | left: the text is made in `src/ui.js` | see "For the owner of ui.js" |
| 8 | G12 | fixed | `tests/e2e-artpack.js` (`chooseFiles`) |

### 1. The sample set (G2)

- `art/samples/` holds the three SVGs that a chat model wrote from `PROMPT-portraits.md` (copied from
  `prompt-test4/svg-model-b/`). Each was read before copying: plain SVG, 8 to 10 KB, one `<style>` with the blink and
  glow animations, no script, no event handler, no `<image>`, `<text>` or `<foreignObject>`, and every `href` and
  `url()` points inside the file.
- `art/README.md` has a new section 「现成的样例：先看看机器人 Δ」: the samples are not built in; choose the three
  files in 设置 → 立绘 → 导入图片… and press 「使用这 3 张图片」.
- `build.js` needed no change: `artData` already skips every folder in `art/`. Two tests pin this
  (`tests/artpack.test.js`, "f6 G2"): the shipped `art/` gives no built-in picture, and a build with a `samples/`
  folder does not contain the sample.
- e2e (`tests/e2e-artpack.js`, part `f6`): the three files are chosen by path, matched to their slots, applied, and
  the robot Δ shows in a dialogue and 小伏 on mos-1's 任务 panel.

### 2. Where a slot shows (G4)

- The clients of the 16 levels are 小伏 (mos-1, mos-3, gate-1, gate-5, add-1), 「Latot 档案」 (mos-5) and ten
  clients who are no character (the work-order icon). Δ and Rewop are never a client.
- `README_TEXT` now says: delta and rewop are dialogue portraits only; xiaofu and latot are also the 任务 face on the
  levels they commission; order is the 任务 face for the other clients.
- The import preview draws 「对话」 only for delta, xiaofu, rewop and latot, and 「任务」 only for xiaofu, latot and
  order. Before, every slot but title got both (the work-order icon got a dialogue box it never has).
- Test "f6 G4": the zip README lines, the table of `art/README.md`, `TASK_SLOTS` and `DIALOGUE_SLOTS` agree with the
  levels' clients (same rule as `clientFace` in ui.js) and with the speakers in `text/story.zh-CN.json`.
- `art/README.md`'s table said 「标题画面右边」 for title; it now says 「标题画面」.

### 3. Opaque pictures (G5)

A raster without any see-through pixel chosen for rewop, latot or title gets an amber note in its row
(`data-testid=art-file-opaque`): 「这张图不透明，在游戏里会变成一整块方块。先用抠图工具去掉背景，存成 PNG 再导入。」
It follows the 「用在」 choice, and it does not block 使用. delta, xiaofu and order get no note: a plain dark
background is fine there, as the README says.

### 4. Safari sizes (G6)

`art/README.md` now says that in Safari (iPhone and iPad included) transparent pictures are kept smaller (portraits
320 to 384 px, the title about 480×600) and points to 办法二, 办法三 or SVG.

Not done: a larger title budget for PNG. Safari allows about 2.5 M characters of storage; six pictures already take
up to 1.8 M, next to the save and an imported story text. A larger title would push more sets into the "half the
budget" retry, which makes all six pictures smaller. No Safari was available to measure, so the budgets stay.

### 5. The 使用 button (G16)

- No usable file: the button is hidden and the other button reads 「关闭」 (was a disabled 「使用这张图片」 next to
  「取消」).
- Several usable files, none placed: 「使用这些图片」, disabled. One placed: 「使用这张图片」. N placed: 「使用这 N 张图片」.

### 6. Tutorial texts (G13, G14)

What the board labels: G, D and S on a transistor, VDD and GND on the rails, the switch and lamp names. A gate's
input pins carry no letter, so the bubbles that point at one say 「圈出的输入引脚」 (the tutorial ring is on that
pin) and 「另一个输入引脚」. They are no longer than the old sentences: a first, longer wording of add-1 step 8 made
the bubble cover the toolbar (`tests/e2e-overlays.js`).

| Level | Before | After |
| --- | --- | --- |
| mos-1 | 开关右边的小圆点叫「引脚」。 | 开关 A 上的小圆点叫「引脚」。 |
| mos-1 | 这叫“悬空”，记作 Z。 | 这叫「悬空」，记作 Z。 |
| mos-2 | NMOS 有三个引脚。左边的栅极 G 是开关把手 | NMOS 有三个引脚，管子上标着 G、D、S。栅极 G 是开关把手 |
| mos-2 | 把上面的漏极 D 连到灯 Y。 | 把漏极 D 连到灯 Y。 |
| mos-2 | 把下面的源极 S 连到底部的地 GND。 | 把源极 S 连到地 GND。 |
| mos-3 | PMOS 的源极 S 在上面。把它连到顶部的电源 VDD。 | 找到 PMOS 上标着 S 的引脚，这是源极。把它连到电源 VDD。 |
| mos-3 hint 1 | 就是“反过来”的记号。 | 意思就是反过来。 |
| gate-1 | 把左边的开关 A 连到与非门上面那个输入引脚（A）。 | 把开关 A 连到与非门圈出的那个输入引脚（A）。 |
| gate-1 | 下面那个输入引脚空着 | 与非门的另一个输入引脚空着 |
| gate-7 | 中间的 S 是选择开关： | S 是选择开关，画布上排在 A 和 B 之间： |
| add-1 | XOR 上面的 / 下面的输入引脚 | XOR 圈出的输入引脚 / XOR 另一个输入引脚 |
| add-1 | AND 上面的 / 下面的输入引脚 | AND 圈出的输入引脚 / AND 另一个输入引脚 |

- **A pinned sentence changed with its test**: gate-7's bubble was pinned by `tests/levels.test.js` (board order,
  r4-hints H-6) as `/^中间的 S 是选择开关/`; the test now pins `/^S 是选择开关，画布上排在 A 和 B 之间/`. The bubble
  still tells the player how the switches are ordered, which is what that test is for.
- New test "f6: hints, tutorial bubbles and goals have no screen-position words" (all 16 levels), with the new
  sentences pinned by their target pin.
- Other strings with such words: only the `why` lines of the wrong-circuit lists (add-3, gate-5, mos-4, mos-5).
  The game never shows them (ui.js does not read `why`), so they stay.

**Quotes.** The level texts follow a tested rule from r4-hints (CONTRACT §6): 「」 for UI words and text quoted from
the screen, “” for logic words and in-world phrases (“且”, “或”, “A 通过”, “探测器”). 14 hint lines use “”
that way, and `tests/hints-steps.test.js` pins many of them. I kept the rule and fixed the two strings that did not
fit it: 悬空 is a word of the run messages, so it takes 「」 (added to the test's UI list); “反过来” is neither, so
the sentence lost its quotes. Making every hint use 「」 would put 「非」 in a hint under a brief that says “非” in the
same panel, because the brief comes from the story file.

**Left: 「“功能完备”」 and 「“行波进位加法器”」.** They are `fact` texts in `text/story.zh-CN.json` (gate-4, add-3),
which this round must not change. That file uses “” in 35 lines, and `text/PROMPT-rewrite-story.md` tells the
rewriting model 「引号用“”」. One style for the whole game means changing the story file, that prompt line and the
level hints together.

### 7. mos-1's 「零件数 ≤ 0」

The star rule text is built in `src/ui.js` (about line 770), not in level data. See below.

### 8. e2e-artpack under load (G12)

`chooseFiles` now writes file sets over 1 MB to the test's temp folder and gives Playwright the paths (no megabytes
of base64 through the protocol), and both waits are 120 s. It waits for the list's note line, because the 使用
button can now be hidden. The 21 MB refusal set goes through the same helper. Nothing checked afterwards changed.

## Tests

- `tests/artpack.test.js`: 4 new tests (f6 G2 ×2, G4, G5/G16).
- `tests/levels.test.js`: 1 new test; the gate-7 pin and the UI word list changed as said above.
- `tests/e2e-artpack.js`: new part `f6` (27 checks), 3 new checks in the refused-files part, the preview-count
  check now tells Δ and Rewop (one preview) from 小伏 and Latot (two).
- On a build of `ab2729b` (`fix-out/f6/content/base/`), part `f6` fails on the 任务 preview of Δ and Rewop and on
  the opaque note, and stops there; the new unit tests fail there too (no samples, old README lines, old texts).

## For the owner of ui.js

- **mos-1 star rule (item 7).** In `buildInfoPanel`, `g2` is `'零件数 ≤ ' + P.parts`. Suggested:
  `P.parts === 0 ? '不放零件' : '零件数 ≤ ' + P.parts`. No test of mine pins the old text.
- Nothing else is needed from ui.js, editor.js or the CSS: the opaque note uses the existing classes `tp-note`,
  `tp-amber` and `ap-prev-note`.

## Full test run (final texts, one suite at a time)

| Suite | Result |
| --- | --- |
| `node --test tests/` | 301 pass (was 296) |
| `tests/e2e.js` | 570 |
| `tests/e2e-artpack.js` | 336 (was 307) |
| `tests/e2e-hints-gate.js` | 1533 |
| `tests/e2e-hints-ui.js` | 404 |
| `tests/e2e-dialogue.js` | 270 |
| `tests/e2e-keyboard.js` | 122 |
| `tests/e2e-portraits.js` | 65 |
| `tests/e2e-textpack.js` | 207 |
| `tests/e2e-transition.js` | 143 |
| `tests/e2e-board.js` | 248 |
| `tests/e2e-overlays.js` | 184 |

All pass, none failed. Two things the first full run found, both fixed before this table:
- `e2e-overlays` failed once (183 / 1): the first, longer wording of add-1 step 8 made the tutorial bubble cover the
  toolbar. The bubbles were shortened to the old length.
- `e2e-artpack` failed once (331 / 1): the test browser does not read a file path with Chinese characters, so
  `chooseFiles` gives such a file as a buffer, as before.
