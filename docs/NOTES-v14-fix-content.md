# v1.4 fix-content — playtest review fixes in level data, text and tests

Branch `v14-fix-content`, from the integration commit d30e0d6. Review: `out/review/REVIEW-v14.md` (build d30e0d6).
A parallel fix-code branch handles P2-4, P2-5, P2-6, P2-7, P3-8, P3-10, P3-11 and P3-16 in `src/ui.js`,
`src/editor.js` and `src/logic.js` (and adds `signed: true` to one line of `src/levels/alu-7s2.js`); this branch
does not touch those items. P3-9 (the hidden failing row's fail message) is in neither list: not done here.

## P2

- **P2-1, bank gaps.** alu-7's switches are now F 120 / 160, A 240 … 360, B 440 … 560: 80 units between banks,
  as the design's §3 decision 2 says. The label 「A n」 sits in the gap above A3, clear of F0's name; 「B n」 goes above
  B3 as well (before it went below B0). Every other alu level already kept 80 or more between its banks (checked
  by measuring every label against every switch and lamp name on both sizes).
  - The board check that let this through: `tests/e2e-v14-board.js` section k now also checks each label against
    the name of every switch and lamp, at the size it is drawn, and runs over every level with `groups` (all 19
    alu levels), not only the fixture's seven. With alu-7's old layout it fails on 「A」 / F0 three times
    (desktop, phone close-up, phone whole board); with the new one it passes. The editor's own collision test
    (`_groupMarks`, fix-code's file) still does not count names; the test is the guard.
  - **COUT at the board's edge.** On alu-1, alu-6 and alu-6s1 the lamp name COUT ended at 998 of 1000 on the
    desktop and at 1013 in the phone's whole-board view (past the edge), and alu-1's S bracket broke around it.
    I did not rename it to C: on these three levels the lamp is the COUT pin of the part the level becomes (ADD4,
    ALU1), and alu-6s1's hint says 「Y、COUT 接同名的灯」. Instead their lamps stand at x = 900 (`ioLayout` takes
    an optional `outX`); names now end at 983 on the phone, and the S bracket has no cut.
  - The three e2e-v14-board failures (A3/A2 press boxes, alu-7 bracket clear of everything) were caused by the
    40-unit gap; they pass with the layout, no expectation changed.
- **P2-2, 加非B.** alu-6 and alu-6s1 label F = 11 「加非B」; 「减」 stays on alu-7 only. alu-6's brief said 「在与、或、加、
  减之间换」: now 「在与、或、加、加非B 四种算法之间换，做减法就靠最后一种」. The goals already said A + 非B + CIN /
  加非B. 小伏's nickname 「11 叫“减”」 stays (a nickname, and Δ answers 「外号随你」). The truth-table fixture
  (`tests/fixtures/v14-truth.js`) labels its copy of alu-6 the same way, and e2e-v14-truth expects 加非B there.
  「加非B」 fits the 390 px table (e2e-v14-truth, e2e-lastrow pass).
- **P2-3, alu-1s2 hints.** 1 is unchanged. 2: 「2 × A 不用零件：A 整排往高位挪一位就是。可 ADD4 只有四位，A3 再往上挪就
  没有引脚了。换个办法：先把最低位单独拿出来。」 3: 「2 × A 的末位是 0，所以 P0 等于 A0，不必进 ADD4。其余五盏灯合起来，
  是 A 加上“A 去掉最低位”：这两个数各进 ADD4 的哪一组、哪几位？」 The review's wording for 3 named P5…P1, which the
  step's `hintsOnly` pattern (S0|P5) forbids, and 「上面」 is a screen-position word: reworded. The step left is
  the alignment (A3A2A1 into B2B1B0, the sum one lamp higher). `tests/side-alu.test.js` proves the new claims
  (no room in four bits, P0 = A0, P5…P1 = A + A>>1 for all 16 A, the sum fits five bits).

## P3 — taken / not taken

| item | done | why |
|---|---|---|
| P3-1 EDVAC | taken: tier blurb 「1945 年，冯·诺依曼的 EDVAC 报告把计算机分成五大部件，头一个就是运算器。这回从四位加法器起步，一块块拼出来。」 | the era starts at 1945 and nothing said why; the report lists the arithmetic part first |
| P3-2 74181 twice | taken: alu-6s1's fact is now about the 操作码 (「后来的处理器，每条指令里都有几位“操作码”，告诉运算器这一步算什么，就像这里的 F1F0。」) | add-2's 74181 fact is shipped text; the review's own proposal was not a history fact |
| P3-3 Booth / early multiply | taken, moved: alu-5's fact holds both (shift-and-add took tens of steps; Booth, early 1950s, signed numbers, fewer additions on runs of 1s) | Booth's algorithm is a shift-and-add method, so it belongs on the shift-and-add level; alu-4's fact is then free for P3-15 |
| P3-4 intro repeats the title | taken: Δ 「记事那一手，往后放。先教它算。」 | calls back Latot's 「两手：数数，记事」 of the adder intro instead of repeating 「那一半」 |
| P3-5 Latot maxim | taken: alu-6 before 「（草图批注）两根线，四个档。本想做十六个，没赶上。」 | as proposed |
| P3-6 epilogue voice | taken: Rewop 「（广播）各位听见了吗？全城的钟从今天起一起走。同步日那天，保证您不会掉队。」 (the review's line was 43 characters, over the prompt's 40); Latot 「（批注）记事：让回路咬住自己的尾巴。两扇门，交叉接。」 | polite register; a note, not a maxim, still pointing at the latch |
| P3-7 架 / 排 | taken: alu-1 brief 「两架电池数 A、B……一架最多 15 节」 | |
| P3-12 27 lines in a row | taken, as a split (`src/ui.js` enterLevel): when 继续游戏 / a level opens after the last level of another tier, that level's after-scene and the tier's closing scene play as one dialogue and the new tier's opening + the level's before-scene as a second (18, then 9 for alu-1), as through 「下一关」 with the transition between them. No line is moved, so v1.3 saves need nothing new (the owner's adder outro, with the moved epilogue, keeps its key). New check in e2e-dialogue DP-5. | moving the owner's lines to the alu intro would have shown them again to v1.3 players (they hold `tier:adder:outro`, not `tier:alu:intro`); dropping one of our lines changes the rewrite prompt's counts and caps for little |
| P3-13 alu-2 hint 3 | not taken | the proposed hint names the unused input and the constant 1 outright: an easier hint, not a sharper step; the current hint asks where the 1 comes from and where it goes in |
| P3-14 alu-6 hint 3 | taken: 「逻辑那一半用与门、或门再加一个按 F0 挑的 MUX，能过关，只有一颗星。三颗星：有一个三输入的零件，第三个输入接 F0，就能一个顶三个。」 | the claims test was updated to the new sentences (the 1-star circuit already uses a MUX on F0) |
| P3-15 alu-4 ★ for the textbook build | taken: alu-4's fact 「教科书上的“阵列乘法器”就是这样搭的：与门算出每个部分积，加法器一列列加起来。位数再多，也照这个样子往外铺。」 | the pass card now says the AND + adder build is the real multiplier |

Other text: the manual's star rules (`manual.stars.2/3`, `manual.spice.gate` in `src/i18n/zh-CN.js`) said
「门电路和半加器关」; the 运算器 tier has the gate rules too: now 「门电路、半加器和运算器关」. The rewrite prompt's
thread line quotes Δ's new intro line. All edited story text is v1.4 text (ours); no owner line was changed.

## Tests changed

- `tests/e2e-hints-ui.js` pacing: a level with more than 32 rows and `showRows` steps through its shown rows; the
  check expects that count (alu-1, alu-2, alu-3, alu-5, alu-7: 16) instead of every row. A run that fell behind the
  clock (the UI marks an overdue row without stepping it, by design) is run again, up to the existing three tries,
  instead of being judged: alu-6 (32 rows, 37.5 ms each) did that twice on the loaded machine.
- `tests/e2e-keyboard.js`: the tiers are 晶体管 switch, 门电路 / 半加器 / 运算器 gate, and the star rules name 运算器.
- `tests/e2e-v14-board.js` k: labels vs names, all grouped levels (above).
- `tests/e2e-dialogue.js` DP-5: the tier-boundary split (above).
- `tests/e2e-v14-truth.js`, `tests/fixtures/v14-truth.js`: 加非B on alu-6.
- `tests/side-alu.test.js`, `tests/hints-steps.test.js`: claims of the reworded hints.

## Results (final tree, one suite at a time)

| run | result |
|---|---|
| `node --test tests/` | 536 tests, 536 pass |
| `node build.js` | ok |
| `node tools/check-text.js` | 0 errors, 0 warnings |
| `node tools/i18n.js export` | regenerated and committed (manual.stars / manual.spice.gate changed) |
| `node tools/design-v14/check.js` | all checks passed (design data; unchanged) |
| e2e-hints-ui.js | 1058 passed, 0 failed (third run; the first had alu-6 one row behind, fixed by the retry; the second the known gate-1 star-rhythm flake) |
| e2e-keyboard.js | 122 passed, 0 failed |
| e2e-v14-board.js | 237 passed, 0 failed (k now covers all 19 grouped levels) |
| e2e-hints-gate.js | 6151 passed, 0 failed |
| e2e-lastrow.js | 1784 passed, 0 failed |
| e2e-flow.js | 151 passed, 0 failed |
| e2e-side.js | 148 passed, 0 failed |
| e2e-dialogue.js | 257 passed, 0 failed (3 new checks) |
| e2e-transition.js | 151 passed, 0 failed |
| e2e-v14-truth.js | 502 passed, 0 failed |
| e2e.js | 993 passed, 0 failed |

`e2e-hints-ui.js --only=pacing` alone fails 「add-3: rows about 75 ms apart」 (first gap about 30 ms) on this machine;
the base commit d30e0d6 does the same (checked in a scratch copy), and the full suite passes it.

## Open

- `tools/design-v14/levels-v14.js` and `docs/DESIGN-v14-alu.md` keep alu-7's old layout, the 减 label of alu-6 and
  the old alu-1s2 hints (design record; the level files are the reference). check.js still passes on them.
- The editor's label placement (`_groupMarks` free test) does not count switch names; only the board test does.
- P3-9 (say in the fail message that a hidden row was added) is not done (not in either list).
- e2e-hints-ui: alu-6's 32 rows at 37.5 ms can fall a row behind on a busy machine (seen twice of three runs while
  other agents ran suites); the retry covers it, but on a slow phone one row is marked without its flash.
