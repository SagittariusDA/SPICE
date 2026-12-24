# v1.3 — UI fixes from the v1.2 playtest (branch v13-fix-ui)

From v12-integ ade581e. The list is section UI (U1–U7) of the review and playtest findings; the playtest's
screenshots are the `l-*` (phone on its side), `m-*` (phone) and `d-*` (desktop) files named below. Level content,
`text/side-*.json` and the 说明 / 支线练习 / end-card strings belong to the content fixes on another branch and
were not touched here.

## What changed, item by item

### U1 — phone on its side: the tutorial bubble lay on 「看第 3 条提示」

**Cause.** The bubble's placement (`placeTutorial` in ui.js) knew the board, the tools and the 任务 column, but not
the hint card. At 844×390 the card fills the middle of the board, the bubble sat on its lower edge, and a tap meant
for the next hint pressed 「跳过这一步」 or 「关闭教程」.

**Fix.** The open hint card is out of bounds for the bubble, as long as any place is clear of it. Where none is (the
phone on its side once the card has two hints), the bubble, its ring and its arrow are hidden — class `tut-yield` on
the layer, the same look as `tut-run` during a run — and come back when the card is closed. The bubble is placed
again at once when the card opens, grows or closes (not only on the 120 ms poll).

**Seen.** 844×390, mos-3s1 and mos-3, tutorial at its last step: hints 1, 2 and 3 can be tapped, the tutorial stays
on its step, the bubble is back after closing the card. At 390×844, 1024×768 and 1440×900 the bubble stays in view
beside the card. Also in the pseudo language.

### U2 — phone header dropped the client on side levels

**Cause.** One line, 「晶体管 02 · 支线 1  委托：地下室安保」, 221 px of text in 172 px, cut with an ellipsis. At
360 px wide the main levels with a longer client were cut too (7 of 16).

**Fix.** The crumb is two pieces (`.crumb-no`, `.crumb-client`); they sit side by side where they fit and the
client takes a second row where they do not. The header keeps its height (57 px at 390×844): on narrow screens the
crumb is 11 px (was 12) and the three rows are set close. A first version let the header grow by 7 px; at 320×568
that took the 7 px the bubble of mos-2 step 5 needed above the toolbar (`tests/e2e-overlays.js` NP-4 caught it).
At 844×390 everything still fits one row. Key `ui.level.crumbClient` is gone, `ui.level.client` (「委托：{client}」)
is new: translations of the old key are simply not used any more.

**Seen.** 390×844 and 360×740: no piece is cut on any of the 44 levels. In the pseudo language each piece still ends
in an ellipsis (four times the length; an ellipsis on the crumb is the decision of the v1.3 language notes), and now
shows the start of the client instead of nothing.

### U3 — phone: the first tutorial bubble covered the 目标 chip

**Cause.** In the bubble's score the canvas chips weighed 0.01 per px², next to nothing; a step that points at a
零件栏 button put the bubble right under the button, which on a phone is where the 目标 chip is. Not only the six
levels of the finding: 41 steps on 21 levels at 390×844, main levels included (mos-2 steps 1–4, mos-4 step 1,
gate-1 step 1, add-1 steps 4–6 …).

**Fix.** The 目标 chip counts like the goal in the 任务 column (2 per px²); the live-values chip keeps its 0.01. New
candidate places right under the chip. An arrow that would cross the chip on its way to the target is not drawn
(it would point at the chip); the ring on the button marks the target. On a 320 px phone, where every place lies on
the tools anyway, the chip keeps its old weight, so that it cannot push the bubble onto 「提示」 or 「运行测试」.

**Seen.** 0 steps on the chip at 390×844 (78 steps), first steps at 360×740 and in the pseudo language. The bubble
now sits under the chip when the board's top is empty, and under the board when the VDD rail is there.

### U4 — the netlist said 「晶体管 2.1」

**Cause.** `levelNum` in logic.js printed `level.num`, which is 2.1 for a side level by construction (§13).

**Fix.** A side level prints 「02 · 支线 1」 through the header's own key (`ui.level.sideNo`):
`* SPICE：静电纪元 —— 晶体管 02 · 支线 1 · 一管两灯`. `.SUBCKT GATE7S1` is unchanged (an identifier).

### U5 — phone level list: the three corner buttons floated over the level chips

**Fix.** A solid strip (`.select-screen.scrolled::before`, narrow screens only) sits behind the buttons once the
list has moved; the chips scroll under it. At the top of the list there is no strip (nothing is under the buttons
there, and a strip would cut through the page's glow). The page's own head keeps clear of the buttons by its
padding, as before, and lies above the strip.

### U6 — a touch-dropped part landed 80–130 board units above the finger

**Checked: it is meant.** `PalDrag.LIFT_TOUCH` = 44 CSS px: the ghost rides above the finger so that the finger does
not hide it, and the part lands where the ghost is (`tests/e2e-board.js` B-2 asserts both). On a phone the board is
drawn at about 0.37, so 44 px are about 120 board units. Kept.

**What was wrong.** The spot check after a drop knew the switches, the lamps and other parts' footprints, but a
rail's footprint is its bar and its pin, not its printed name: a PMOS could land on 「VDD」 (118 of 2842 grid drops
on mos-5).

**Fix.** `RAIL_KEEP` in editor.js: the rail's bar or symbol with its name (「VDD」, 「+5V」, 「GND」), kept clear by
`IO_GAP` like a switch or a lamp. It applies to a drop, to a part moved by hand and to a saved circuit when it loads.
The rail's pin is not in the box, so a PMOS can still sit right under VDD and an NMOS right above GND. No reference
circuit, wrong circuit or locked part of any level comes closer than 36 units to these boxes, so nothing moves.

### U7 — last rows

`tests/e2e-lastrow.js`, zh-CN, 390×844 and 1440×900: every tutorial step in its bubble, every brief, every
历史档案 text, the 支线练习 block (fresh / some / all passed, once per number of side levels; the sentence is measured
without the link that follows it) and the end card in three states of the save. A text of more than one row must
have three characters on its last row, punctuation not counted. Fonts are pinned as in `e2e-hints-gate.js`.

Two short rows are allowed by name (`OWNER_STORY_TEXT` in the suite): the briefs of mos-3 (「上 1。」) and gate-5
(「Y 亮。」) at 1440×900 are in `text/story.zh-CN.json`, the owner's story text, which is not reworded for a line
break.

It fails today, as expected: the other texts are being reworded on the content branch (v13-fix-content). On this
branch 43 short rows fail; the table also shows the two allowed ones, in brackets:

| | 390×844 | 1440×900 |
|---|---|---|
| tutorial | mos-1 步 4 「亮灭。」, 步 6 「输出。」; mos-3 步 3 「测试」。」; gate-1 步 3 「脚（A）。」, 步 9 「醒灯。」; gate-1s1 步 4 「测试」。」; gate-5s1 步 2 「A 变。」; add-1 步 9 「引脚。」 | the same eight |
| brief | gate-1s1 「非门。」, gate-4s1 「回来。」, gate-6s1 「进去。」, gate-7s1 「间屋。」, add-2s2 「就省。」 | [mos-3 「上 1。」], mos-3s2 「0 拉。」, mos-4s1 「的灯。」, mos-5s1 「一对。」, gate-1s2 「一块。」, gate-2s1 「都灭。」, gate-4s2 「芯片。」, [gate-5 「Y 亮。」], gate-8s1 「才开。」 |
| 历史档案 | gate-1s2 「冲器。」, gate-5s1 「一份。」, gate-5s2 「一位。」 | add-1s1 「的数。」 |
| 支线练习 | all passed 「玩。」 (homes with 1, 2 and 3 side levels) | fresh and some passed 「来。」 (homes with 2 and 3) |
| end card | line 1 「手了。」 (every star); line 2 「回去。」 (side levels left) | — |

The review's list (c9) is all in there. New against it: the tutorial steps of the main levels mos-1, mos-3, gate-1
and add-1, the briefs of mos-3, gate-5 and gate-1s1, and the end card's second line 「…随时可以回去。」.
`KNOWN_SHORT` in the suite holds the two story briefs only; it is the place for a text that is kept.

## Version

`VERSION` = `1.3.0` (ui.js); the title footer and the end card say v1.3. The footer already counted the levels from
the data (「共 16 关主线、28 关支线练习」 here; it will read 30 with the two new side levels). `tests/e2e.js` and
CONTRACT §11 follow.

## Tests

- `tests/e2e-v13-ui.js` (new, 94 checks): U1–U6 and the version, as described at its top. On the build before
  the fixes 35 of them fail.
- `tests/e2e-lastrow.js` (new): U7.
- `tests/logic.test.js`: the netlist's first line on a side level.
- `tests/e2e.js`: v1.3.
- `text/i18n/source.zh-CN.json` and `parts/` regenerated (one key replaced).

Counts on b039e9c (`node build.js`, then one suite after the other):

| Suite | Result |
|---|---|
| `node --test tests/` | 455 pass, 0 fail |
| e2e-v13-ui | 94 / 0 |
| e2e-side | 147 / 0 |
| e2e-flow | 151 / 0 |
| e2e-textpack | 27 / 0 |
| e2e-dialogue | 254 / 0 |
| e2e-transition | 143 / 0 |
| e2e-keyboard | 122 / 0 |
| e2e-portraits | 65 / 0 |
| e2e-artpack | 108 / 0 |
| e2e-board | 248 / 0 |
| e2e-overlays | 184 / 0 |
| e2e-hints-ui | 770 / 0 (one earlier run missed gate-1's star rhythm by timing, the known unsteady check) |
| e2e-hints-gate | 4150 / 0 |
| e2e-i18n | 369 / 0 |
| e2e | 841 / 0 |
| e2e-lastrow | 1257 / 43 (the short rows listed above) |

## For whoever merges

- `src/i18n/zh-CN.js`: one line changed here (`ui.level.crumbClient` → `ui.level.client`), far from `manual.*`
  and the result and end-card strings. After the merge: `node tools/i18n.js export` and commit the generated files.
- `tests/e2e-lastrow.js` goes green only when the texts above are reworded (or listed); the content branch
  rewords the level files and the interface strings, so most of the list should go with the merge.
- The unit tests with the fixture side levels (`NODE_OPTIONS="--require ./tests/fixtures/side-preload.js"`) have 4
  failures on this branch and on ade581e alike (hint steps, gate-a, side mos, F6 / DP-3): not from here.
- Not done: the live-values chip still weighs 0.01 for the bubble; on a phone a bubble under the board covers a
  few px of it on some first steps.
