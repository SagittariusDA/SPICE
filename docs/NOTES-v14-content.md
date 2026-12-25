# v1.4 content — tier 运算器 (alu): E9 plumbing and E10 level data

Branch `v14-content`, built on c332a24 (E1: the tier-4 chips in LIB). Design: `docs/DESIGN-v14-alu.md` §2, §5–§8, E9/E10.
Engine, the 真值表 groups/showRows UI and the board switch banks were done by other agents at the same time; this
branch only uses `level.groups`, `level.showRows` and `level.rails` as COMMON.md describes them.

## E9 tier plumbing

- Tier `alu`: mode gate, display name 运算器, era 1945 — 1975, level prefix `alu`, story keys `tiers.alu.intro/outro`
  and `levels.alu-N.before/after` (`src/story.js` TIER_MODES/TIER_NAMES, `src/textpack.js` TIER_KEYS / LEVEL_PREFIXES,
  `src/logic.js`, `src/levels/_lib.js` with two new helpers `num(v, bits)` and `bitsOf(outs, n)`).
- The old epilogue is now the second half of `tiers.adder.outro`, whole lines, without its 「未完待续」 line. A v1.3
  save that had seen the epilogue loses `seen.epilogue` in `loadSave`, so it sees the new epilogue after alu-7; the
  adder outro it already saw is not shown again (its key was seen).
- The new epilogue (after alu-7) ends 「未完待续 · 下一层级：时序与存储器」 (LAST_EPILOGUE_LINE).
- VERSION `1.4.0`; title footer and CONTRACT §11 read 「v1.4」 and 「共 23 关主线、42 关支线练习」; the zh footer
  lists 「晶体管、门电路、半加器、运算器」.
- Rewrite prompt (`text/PROMPT-rewrite-story.md`): PART_OF_TIER alu = 3, so part 3 is 「半加器、运算器层级和尾声」
  (25 scenes, 111 lines, cap 122). Caps, the 关卡对照, rule 8 (the 二十二关), the 必须保留 threads (老管理员的电池,
  全网同步日, 会算不会记) and the counts were updated; `text/README.md` too (it also had mos/gate-b side counts of 8
  where there are 9: fixed).
- i18n: `tools/i18n-context.js` and `text/i18n/PROMPT-translate.md` gain the glossary entry 运算器 (ALU); the export
  now writes 6 parts (part-*of5 removed, part-*of6 added).
- CONTRACT: a v1.4 line under the tiers, §6 (ids, last-hint list, guided alu-1, the exceptions sentence), §10 (tier
  key, prefix), §11 (version), §13 (ADD4/SUB4/CMP4/MUL2/ALU1/ALU4 rows). The groups/showRows schema is the UI
  agent's to document.

## E10 levels

| id | title | rows | notes |
|---|---|---|---|
| alu-1 | 四位加法器 | 512 (showRows 16) | guided tutorial (four FA, one after another); unlocks ADD4 |
| alu-2 | 减法器 | 256 (showRows) | |
| alu-3 | 比较器 | 256 (showRows) | unlocks CMP4, which alu-4 does not offer: the transition lands on the 「CMP4 已入库」 badge |
| alu-4 | 两位乘法器 | 16 | |
| alu-5 | 移位相加 | 64 (showRows) | unlocks nothing |
| alu-6 | 一位运算单元 | 32 | F group with `labels` |
| alu-7 | 四位运算器 | 1024 (showRows) | F group with `labels`; last main level, then the new epilogue |

Side levels (`text/side-alu.json`, 12): alu-1s1 大材小用, alu-1s2 乘以三, alu-2s1 倒计时, alu-2s2 不赊账, alu-3s1 比身高,
alu-3s2 及格线, alu-4s1 平方, alu-4s2 报批, alu-6s1 四种算法, alu-6s2 两片拼一起, alu-7s1 对暗号, alu-7s2 相反数.
alu-5 has none (as designed).

- Hints-steps exceptions (`tests/steps/alu.js`, named in `manual.hints` and CONTRACT §6): alu-1s1, alu-2s1, alu-3s1,
  alu-4s1, alu-6s1 — "meet the chip" levels with nothing left to choose once the chip is named. `manual.hints` names
  「验货」「数到二」「数到三」「大材小用」 as examples.
- Clients: side clients are 小伏 or the work order (artpack rule), so alu-6s2 is 小伏 (it was a Latot 档案 in the
  draft), brief 「小伏在档案草图背面看到一行字：一片管一位，两片就能算两位。…」.
- Story: four 「……」 in my own alu lines were trimmed so the prompt's ellipsis count holds (10 in all; the owner's
  lines untouched): alu.outro 「那得多少张纸啊！」, alu-4.after 「我就看看它还亮不亮嘛。」, alu-5.before
  「下个月初一？那不就剩二十来天！」, alu-7.before 「跟四位加法器一个样嘛！那减法呢？」.
- Board layout, nothing near the top edge (the first layouts failed two browser checks):
  - e2e-flow G1 (844×390, 667×375): the fail card's × sat on alu-1 S0, alu-2 D0, alu-3 LT, alu-4 P0 and alu-5 P1 (lamps
    or their pins). On alu-1, alu-3, alu-4 and alu-5 the top lamp is now at y ≥ 150 (alu-7: 120), so the buttons can go
    to the top right corner; alu-3's AND/NOT moved with GT/LT.
  - e2e-hints-gate H-6 (1024×600, canvas about 270 px tall): the goal chip covered the top switch, and parts, on
    alu-1, alu-2, alu-4, alu-5, alu-6 and alu-7. Switches now start at y 100 (alu-1, alu-2) or 120–140 (alu-5, alu-6,
    alu-7, whose goals take two rows), and the top parts moved down by 10–35 (alu-4 X1, alu-5 X11/X12, alu-6 X3, alu-7
    X2/X4).
- Last rows (e2e-hints-gate, reference fonts): five texts left 1–2 characters alone and were reworded:
  - alu-1 hint 1 「…写下本位，进位交给高一位。」 → 「…写下本位，把进位交给高一位。」 (「一位。」 alone at 390×844 and 1440×900)
  - alu-3s1 hint 3 「…拨几行开关核对一下。」 → 「…拨几行开关仔细核对一下。」
  - alu-1s1 goal 「…没接线的输入按 0 算。」 → 「…没接线的输入都按 0 算。」 (1440×900 panel)
  - alu-3s2 goal 「…A 不低于 6 分时 OK 亮。」 → 「…A 不低于 6 分时，OK 灯就亮。」 (390×844 chip)
  - alu-7 goal 「…；结果是 0 时 Z 亮。」 → 「…；结果是 0 时，Z 灯会亮。」 (1440×900 panel, 1024×600 and 390×844 chip).
    `docs/DESIGN-v14-alu.md` §2 still quotes the old alu-7 goal (it is the design record).
- Last rows (e2e-lastrow): ten of my texts, reworded the same way (none is the owner's text):
  - alu-1 tutorial 「…进位往上走。」 → 「…进位往高位走。」; 「…接灯 COUT：和的第五位。」 → 「…接灯 COUT：第五位。」
  - alu-3 brief 「…只插得下 SUB4 和几样小门。」 → 「…和另外几样小门。」; alu-3 fact 「…就能比更长的数。」 → 「…就能比位数更长的数。」
  - alu-6 brief 「…COUT 是进位。」 → 「…COUT 是进位输出。」
  - alu-2s1 fact 「…四位全变回 0。」 → 「…四位全变回 0000。」; alu-2s2 fact 「…跳到另一头。」 → 「…跳到另外一头。」
  - alu-6s2 fact 「…就是一台十六位的运算器。」 → 「…就成了一台十六位的运算器。」
  - alu-7s2 brief 「…N 是 0 − A 的四位补码。」 → 「…N 是 0 − A，用四位补码来写。」; fact 「…再加 1。」 → 「…再加上 1。」
  - `tools/check-text.js` gave 0/0 on all of them before; only the browser suites measure rows.

## Code outside the level files

- `src/ui.js` tutStepState: a `placed:TYPE` step used to count as done as soon as one part of that type existed, so
  alu-1's four 「放一块 FA」 steps skipped each other. The n-th `placed:TYPE` step now waits for the n-th such part
  (tutResumeIndex passes the steps).
- `src/ui.js` loadSave: a save that has seen the epilogue but not passed the last main level (alu-7) loses
  `seen.epilogue` — unless it has seen `tier:alu:intro`, which no v1.3 save holds (e2e-dialogue builds such a save
  for the 剧情回顾 list; checked by hand: a v1.3 save drops the flag, a save with the alu intro or alu-7 done keeps it).
- `src/ui.js` partRects: a switch's or lamp's pin (at the end of a 60-unit stub, outside its box) counts as a part, so
  placeFail does not put the fail card's buttons over it. This is the UI agent's function; the change is additive.
- `tests/side-gate-a.test.js` / `tests/side-mos.test.js`: alu-7 has 10 inputs, and permuting them (10!) hung the unit
  run for over 10 minutes. canon() is now a map lookup with an input-count cutoff, and the mos tables only compare
  levels with the same input count — the same comparisons as before for every pair that can match. gate-2s2's
  4-input AND is the same column as alu-4's P3: allowed in SAME_COLUMN_OK with the reason, and the test checks that
  the overlap still holds.

## Tests

All on the final tree, one suite at a time (reference fonts Inter + WenQuanYi Zen Hei present, so no last-row SKIP):

| run | result |
|---|---|
| `node --test tests/` | 505 tests, 505 pass |
| `node build.js` | ok |
| `node tools/check-text.js` | 0 errors, 0 warnings |
| `node tools/i18n.js export` | regenerated, committed (6 parts) |
| e2e.js | 993 passed, 0 failed (1478 s) |
| e2e-side.js | 148 passed, 0 failed |
| e2e-flow.js | 151 passed, 0 failed |
| e2e-transition.js | 151 passed, 0 failed |
| e2e-dialogue.js | 254 passed, 0 failed |
| e2e-hints-gate.js | 6151 passed, 0 failed |
| e2e-lastrow.js | 1784 passed, 0 failed |
| e2e-i18n.js | 369 passed, 0 failed |
| e2e-textpack.js | 27 passed, 0 failed |
| e2e-v13-ui.js (its version line changed) | 94 passed, 0 failed |

Test edits beyond the counts: e2e.js uses `LAST_MAIN = 'alu-7'` for the end card and the ending (the r4 end checks
named add-3), and checks 「时序与存储器」 and v1.4; e2e-flow's G1 message counts its levels instead of saying 16; tests
that list tiers or ids (side, levels, textpack, prompt, artpack, e2e-hints-gate, e2e-transition) include alu. No check
was loosened.

This tree's UI does not read `groups`/`showRows` yet (the UI agent's work); still no suite failed because the truth
table cannot show alu-7's 1024 rows, so there is nothing to record under that heading. The level data sets them as
COMMON.md describes (showRows on alu-1, alu-2, alu-3, alu-5, alu-7: the levels with more than 32 rows).

## Open issues

- `docs/DESIGN-v14-alu.md` quotes texts as first drafted (the alu-7 goal, alu-6s2's client); the levels and the text
  files are the reference now.
- The groups/showRows schema is not in CONTRACT (the UI agent's part).
- The partRects change in `src/ui.js` (pins count for the fail card) touches the UI agent's function: check it when
  merging.
