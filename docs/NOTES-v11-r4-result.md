# v1.1 round 4 — result card, ending, title and level-select footers (r4-result)

Branch `v11-r4-result`, from master 9e77c78. Files changed: `src/ui.js`, `src/style.css` (one rule),
`src/styles/result.css` (new; build.js already takes every `src/styles/*.css`), `tests/e2e-hints-ui.js`,
`tests/e2e.js`, `docs/CONTRACT.md` (§8 save.hints line, §11 Run pacing and a new §11 bullet after it).
Scratch (scripts, logs, screenshots): `/home/user/spice-stage/v11/fix-out/r4/result/`.

## R-1 The whole verdict, third star included, within 2 s (critic G5, desktop F17)

What changed (`src/ui.js`):
- `runInner` constants: `RESULT_AT` 1550 → 1450 ms, `RESULT_BY` 1800 → 1700 ms, new `STARS_BY` 1850 ms. Rows are
  untouched (`min(300, 1300 / rows)` ms). Only the pause after the last row is shorter on 5 rows or more
  (250 → 150 ms); a 2-row level still gets rows 0.6 s + pause 0.3 s, a 4-row level 1.2 s + 0.25 s.
  Why the card moved 0.1 s earlier: with the card at 1.55 s there were 0.3 s for three stars, too tight for stars
  that still light one after the other; desktop F17 also asked for more room under 2.0 s for the card itself.
- `showResult(lvl, res, riseBy, starsBy)` → new `lightStars(el, starEls, n, starsBy)`. Every star gets its final
  class (`lit` / `dim`) when the card is added. On top runs a Web Animation per star (dark → pop → final look),
  first star 30 ms after the card, then 220 ms apart with a 240 ms pop when there is time (2-row level: last star
  about 0.7 s after the card, at about 1.6 s). With less time before `starsBy` the gap and the pop shrink by the
  same factor (5 rows or more: about 120 ms apart, 130 ms pops, over at 1.85 s); with under 60 ms for a pop the
  stars are shown at once (a card that a slow device adds late). The animations' start time is pinned to the
  document clock at the moment the card is added, so a late first paint does not push them back; a timer at
  `starsBy` cancels whatever is left. The star sound follows the same times. `?fast=1` and reduced motion: no
  animation (classes only), as before.
- `src/style.css`: the stars' CSS transition is gone (the animation does the lighting).

Tests: `tests/e2e-hints-ui.js` `timedRun` now also records when each star reaches its final look (class set,
computed opacity 1 / .35, scale 1 / .9, read every frame) → `stars`, `starAt`, `starWait`. New checks: last star
≤ 1950 ms on add-3, gate-7, gate-8, add-2, gate-2, mos-1; stars still one after the other on add-3 (≥ 0.12 s first
to last); gate-1 keeps the unhurried rhythm (≥ 0.35 s first to last) and is over by 1.95 s; a 1.7 s stall → stars
with the card, ≤ 2.0 s; 1.2 s stall and late click ≤ 1.95 s. Existing limits moved with the constants (card added
≤ 1700, the 5 s-entrance cut ≥ 1600). 381 checks (370 before).
On master's build (`SPICE_DIST=…/master/dist/SPICE-MVP.html node tests/e2e-hints-ui.js --only=pacing`): 11 of
40 fail, every one a star check (last star 2.15–3.09 s; log `master-pacing.log`, load 9–10).

Measurements: press (the pointer event's time stamp) → last star at its final look, `measure.js` in the scratch
folder, 3 runs each. ms, best–worst.

Run A, load 1.9–5.1 (R-1 build, before the R-4 cue was added; log `measure-fix-1.log`):

| size | throttle | add-3 | gate-7 | mos-1 |
|---|---|---|---|---|
| 1440×900 | 1x | 1841–1890 | 1863–1907 | 1597–1655 |
| 1440×900 | 4x | 1815–1906 | 1847–1895 | 1608–1666 |
| 390×844 DSF 3 touch | 1x | 1860–1862 | 1832–1848 | 1587–1601 |
| 390×844 | 4x | 1823–1834 | 1816–1830 | 1602–1654 |
| 844×390 DSF 3 touch | 1x | 1811–1851 | 1827–1854 | 1589–1597 |
| 844×390 | 4x | 1806–1865 | 1815–1848 | 1624–1661 |

Run B, final build, load 9.0–11.4 (five other agents busy; log `measure-fix-final.log`):

| size | throttle | add-3 | gate-7 | mos-1 |
|---|---|---|---|---|
| 1440×900 | 1x | 1827–1963 | 1898–1957 | 1582–1633 |
| 1440×900 | 4x | 1764–1997 | 1848–2069 | 1579–1884 |
| 390×844 | 1x | 1836–1871 | 1821–1851 | 1565–1615 |
| 390×844 | 4x | 1840–2003 | 1767–2019 | 1591–1844 |
| 844×390 | 1x | 1833–1869 | 1827–1857 | 1631–1715 |
| 844×390 | 4x | 1792–1871 | 1748–1909 | 1704–1844 |

Master, same script, 1 run each at 1x, load 9.2–10.5 (`measure-master.log`): 2085–3077 ms (add-3 2724–2973,
gate-7 2807–3077, mos-1 2085–2223).

Reading: at load ≤ 5 every run was ≤ 1907 ms, 4x included. At load 9–11 one 1x run of 27 passed 1.95 s
(1963 ms, desktop add-3) and three 4x runs of 27 passed 2.0 s (2003, 2019, 2069 ms). The pops end at 1.85 s by
construction; what is measured above that is the machine not producing frames. See "Left" below.

## R-2 CONTRACT wording (verifier V-1, V-2)

`docs/CONTRACT.md` §11 Run pacing: "The duration set is at least 0.12 s; the cut at 1.7 s can end it sooner"
(and the whole paragraph rewritten for the new times and the stars). §8 save.hints: "(only a finite number
counts; any other value reads as 0)". The comment in `runInner` says the same.

## R-3 A ★★★ row that cannot earn its star yet (desktop F4)

`showResult`: when the ★★ row (gate: 成本; switch: 零件数) is over the standard and the ★★★ row (延迟 /
漏电的测试行) is within it, that row's last cell is `td.wait`: a grey ✓ and 「（先达成 ★★）」, not the green
`td.ok`. Rows carry `data-row`. Styles in `result.css` (grey, no wrap; on a phone the reason goes under the ✓;
table heads no longer wrap).
Rule checked: green ✓ on star rows = stars − 1. `tests/e2e.js` `round4` runs all 8 combinations (gate and switch;
★★ within/over × ★★★ within/over) with real circuits: add-2 solution, gate-6 XOR+NOT, add-2 XOR+XOR+MAJ (the
reported case: cost 14/13, delay 6/8), add-2 with two NOTs in the carry, mos-4 solution, mos-4 resistor pull-up,
mos-4 with a spare NMOS, mos-4 resistor + spare NMOS. Plus the 390×844 layout (no sideways scroll).
Master fails 5 of these checks (both "★★ over, ★★★ within" cases show a green ✓). Shots looked at:
`shots/e2e-r4-ticks-add2-xor-xor-maj.png`, `shots/e2e-r4-ticks-add2-phone.png`.

## R-4 The landscape card hides 新零件 and 历史档案 (phone F4)

`showResult`: a cue button `result-more` in the sticky row of buttons, 「▼ 还有：新零件、历史档案」 (it names the
blocks this card has). Shown while the card can scroll more than 24 px further (`syncMore`, on scroll and on
resize); a press scrolls to the first block; at the end of the card it goes away. While it shows, the sticky row's
fade is taller (`.res-card.has-more`). It is not a tab stop (the buttons keep their order; the card scrolls with
the keyboard as before). `closeResult` disconnects the ResizeObserver.
At 844×390 the add-1 card is 562 px tall in a 372 px box: the cue shows beside 再优化一次 / 下一关. At 390×844
and 1440×900 the card fits and there is no cue (the checks accept either, and require one of: cue shown, or both
blocks fully above the buttons). `round4` checks the cue's place (in view, ≥ 40 px, clear of both buttons, on
top), the scroll, its disappearance at the end and return at the top. Master fails the landscape check.
Shots looked at: `shots/e2e-r4-more-phone-land-cue.png`, and by hand `l-add1-result*.png` in the scratch folder.
I did not change the landscape layout itself (stars beside the title, two columns): the cue is enough to see
that there is more, and the layout is shared with the HUD rule fixed last round.

## R-5 End card (both players F15)

New `showEndCard(opener)` in `src/ui.js` (after `closeResult`): 「试玩版到此结束」, kicker 「SPICE：静电纪元 ·
试玩版 v1.1」, ★ n / 48 (`end-total`), one line on the levels and stars, 「下一层级还在制作中：加/乘法器与运算器。」,
buttons 剧情回顾 (`end-story-log`: closes the card and opens the story log) and 选择关卡 (`end-levels`, focused).
Interface words only; text/story.zh-CN.json is untouched.
When it shows: after the ending has played for the first time — `proceedAfterPass` (完成 on the last level) and
`playMissedEnding` (继续游戏 after the page was closed on the last result card), also when the ending is skipped.
Decision on replays: **not** after 重播 of 尾声 from 剧情回顾 (a replay marks nothing and returns to the list of
scenes, like every other replay), and not when the last level is passed again. So that it is not a one-time
thing, the level list's closing note has a 「通关小结」 button (`open-end-card`) that opens it again. With
`?nostory=1` the ending does not play, so the card does not show by itself (the button still works).
It never blocks: both buttons, Esc, and a press beside the card close it; any screen change closes it. It uses
the result overlay's slot (`S.resultEl`), so the existing Tab trap, `modalOpen()` and `closeAllOverlays()` cover
it without edits to those functions; `debug.state().result` is true while it is open (documented in CONTRACT §11).
`round4` plays this at 1440×900 (mouse and keyboard), 390×844 and 844×390 (touch): reads the ending to its last
line with the 继续 / 好 button, then checks the text, the total, that the card and both buttons fit without
scrolling and are ≥ 40 px, the focus, Tab between the two buttons only, Esc, the footer button, a press beside
the card, 剧情回顾, no card after a replay of 尾声, no card on a second 完成, the count at 45/48, and that going
to the title closes it. Master fails ("after the last line of the ending the end card shows").
Shots looked at: `shots/e2e-r4-end-desktop.png`, `-phone.png`, `-phone-land.png`, `-phone-land-45.png`.

## R-6 Level-select footer at 48/48 (phone F10)

`showSelect`: the closing note (`ending-note`) keeps 「未完待续。下一层级：加/乘法器与运算器。」 as written and then
says 「全部 48 颗星都到手了，干得漂亮。」 at full stars, otherwise 「还差 n 颗星：回头把每一关都拿满三星吧。」.
Checked in `round4` at 48/48 and 45/48. On master: `master-proof.js` prints the old sentence at ★ 48 / 48
(`master-proof.log`).

## R-7 清除进度 on a fresh title (phone F9)

`showTitle`: the reset row is rendered only when the save has something to clear — any key in `done`, `seen`,
`circuits` or `hints` (wider than `anyProgress`, which only looks at `done` and the prologue: a board saved on
an unsolved level, or a revealed hint, is also worth clearing). The click handler and the 6 s 撤销 toast are
unchanged; after 撤销 the title is drawn again with the button.
`tests/e2e.js`: the desktop title check no longer expects the button on a fresh save and checks that it is
absent; `round4` checks fresh / saved board only / passed level / clear / 撤销. Master fails ("a fresh title has
no 清除进度 button").

## R-8 Version (critic G15)

`VERSION = '1.1.0'` → `SPICE.UI.version`; the title footer reads 「试玩版 v1.1：晶体管、门电路、半加器，共 16
关。…」 (`title-foot`), and the end card shows v1.1 too. Checked in `round4`; `master-proof.log` shows 0.1.0 and
no version on master. The `<title>` is in src/index.html, which is not mine: unchanged.

## Left, and why

- **tests/e2e-dialogue.js line 184 needs a one-line change (not my file, so not made).** That check presses
  清除进度 on a save that has only settings, which R-7 no longer offers; the press times out and the suite stops
  there. The fix is to give the save some progress first; the exact patch is
  `/home/user/spice-stage/v11/fix-out/r4/result/e2e-dialogue-R7.patch` (4 added lines). With it applied to a
  copy of the suite, run against this branch's build: 222 passed, 0 failed (`logs/e2e-dialogue-patched.log`).
- **4x CPU throttle on a loaded machine.** At load ≤ 5 all runs, 4x included, were under 1.91 s (that run was on the R-1 build, before the R-4 cue was added). At load 9–11, 3 of 27 4x
  runs reached 2.00–2.07 s, and 1 of 27 1x runs 1.96 s. The task asked for 2.0 s at 4x "where feasible"; I could
  not repeat the final build's runs on a quiet machine (the load stayed above 9 while I worked).
- CONTRACT §8's list of test ids (line 413, `reset-progress`) does not say the button is conditional; that line
  is outside the parts of §8 I own. The behaviour is documented in the new §11 bullet.

## Test counts (final build)

`node build.js` ok. `node --test tests/`: 218 pass. `node tests/e2e.js`: 508 passed (373 + 135 new).
`e2e-hints-gate` 586, `e2e-hints-ui` 381 (370 + 11), `e2e-portraits` 65, `e2e-textpack` 191, `e2e-transition` 73:
all pass (run at load 9–14). `e2e-dialogue`: stops at line 184 as described above; 222 pass with the patch.

## Repair round

After the verifier's report (R-1 "partly", R-2..R-8 fixed, new problems N-1..N-7). Scratch for this round:
`/home/user/spice-stage/v11/fix-out/r4/result/repair/` (scripts `cue.js`, `dbg320.js`; logs `round4-before.log`,
`round4-fix.log`, `measure-1x-a.log`, `measure-b.log`, `logs/`).

### R-1 (verifier: partly, "no code defect found; measure again on a quieter machine")

No code change. Measured again with `measure.js` on the repaired build, 3 runs each, press → last star at its
final look, ms, best–worst.

Run C, load 4.6–9.7 (`measure-b.log`; the quietest the machine got, the load never went under 4):

| size | 1x add-3 | 1x gate-7 | 1x mos-1 | 4x add-3 | 4x gate-7 | 4x mos-1 |
|---|---|---|---|---|---|---|
| 1440×900 (load 4.6–6.4) | 1869–1910 | 1808–1935 | 1581–1657 | 1811–1920 | 1840–2018 | 1423–2022 |
| 390×844 DSF 3 touch (load 5.8–7.9) | 1853–1877 | 1815–1844 | 1581–1609 | 1759–2090 | 1698–1877 | 1846–1933 |
| 844×390 DSF 3 touch (load 7.2–9.7) | 1845–1908 | 1821–1852 | 1592–1632 | 1700–1898 | 1959–2183 | 1754–1992 |

- 1x: all 27 runs ≤ 1935 ms, so the 1.95 s target held on desktop and on both phone sizes at load 4.6–8.
- 4x: 5 of 27 runs over 2.0 s (2005, 2018, 2022, 2090, 2183 ms), at load 5.6–9.7. In the three slow phone runs
  the card itself was added at 2.0–2.18 s (rows catching up, N-3); in the two desktop ones the card was added
  on time and the frame that shows it came late.

Run D, 1x only, load 13.3–16.2 (`measure-1x-a.log`): desktop add-3 1877–2008, gate-7 1903–1997, mos-1 1652–1758;
390×844 1803–1895 / 1833–1873 / 1623–1678; 844×390 1840–1852 / 1764–1926 / 1729–1782. 2 of 27 over 1.95 s
(1997 and 2008 ms, both desktop), with the card added on time (1.46–1.51 s) in both.

Reading: the page's own times are met in every 1x run (card added 1.45–1.53 s, stars due by 1.85 s); what
goes over at high load is the browser not producing a frame for 0.1–0.2 s. I did not shorten the times further:
the pause after the last row is already 150 ms on 5 rows or more, and another 50 ms would not cover a stall of
that size. A run with the load under 3 is still not done (the other fixers and verifiers kept the machine busy).

### N-1 tests/e2e-dialogue.js stops at line 184 — not fixed here (not my file)

The suite still stops there on this branch. The fixer's patch `…/fix-out/r4/result/e2e-dialogue-R7.patch` still
applies to the file as it is on this branch; a patched copy run against the repaired build: 222 passed, 0 failed
(`repair/logs/e2e-dialogue-patched.log`). Whoever merges this branch must apply that patch to
tests/e2e-dialogue.js in the same step.

### N-2 Esc closes the end card only while the focus is inside it — fixed

`showEndCard` (`src/ui.js`): the key handler was on the card's element. It is now a capture-phase `keydown`
handler on the document, removed by `closeResult` (`el._off`). It acts only when the end card is the overlay on
top (`topOverlay() === el`), so with 设置 or 剧情回顾 open over it Esc still closes that one first (onKey), and
because it runs before onKey the same key press cannot close both. onKey is not edited.
Checks (`tests/e2e.js` round4, at 1440×900, 390×844, 844×390): Esc after a press on the card's text (focus
outside the card) closes it; with 设置 open over the card Esc closes 设置 only; the next Esc closes the card; a
further Esc does nothing. On the build before this round (7cc7364) the first of these fails at all three sizes
(`round4-before.log`).

### N-3 At 4x CPU throttle the card can arrive after 2.0 s — measured, no change

See Run C: 3 of 27 4x runs had the card added after 2.0 s, all on phones at load 6.9–8.4; at load 1.9–5.1
(Run A of the first round) no 4x run was over 1.91 s. The rows already skip their repaints when late and the
closing pause drops to nothing, so what is left is the 16 rows' own work at a quarter of the speed on a busy
machine. The brief asks for 2.0 s at 4x "where feasible"; I left the pacing as it is.

### N-4 320×568: a block cut by 19 px with no cue — fixed

`showResult` `syncMore`: the cue shows while more than 8 px are left to scroll (was 24). The cue's press now
goes to the first block, or to the end of the card when that block is already in place, so a press always
leads somewhere (before, at 568×320 three presses on add-1 left 56 px and the cue still showing).

### N-5 568×320: the cue wraps the button row to two lines — fixed

`src/styles/result.css`: up to 640 px wide the cue reads 「▼ 更多」 (the full names stay in its `aria-label`)
and the row does not wrap while the cue shows. Up to 340 px wide the two buttons share one row with or without
the cue: they used to wrap to two rows there, and a cue that put them on one row made the card shorter and so
hid itself again (seen on mos-4 and add-3 at 320×568 while testing).
Checks for N-4 and N-5 (round4, new section, 320×568, 568×320 and 360×640, all 16 levels): no last block under
the buttons without a cue; cue and buttons on one row; every button ≥ 40 px and inside the card; on add-1 the
cue's presses end at the end of the card. On 7cc7364: 5 of these fail. Same measurements by `repair/cue.js` at
844×390, 390×844, 1440×900 and 1024×768: no problems; 390×844, 1440×900, 1024×768 still show no cue on any
level, 844×390 shows it on all 16 with the full label. Shots looked at: `repair/cue-320x568-add-1.png`,
`repair/cue-568x320-add-3.png`, `shots/e2e-r4-small-320x568-add1-cue.png`.

### N-6 End card says 「16 关全部通过」 with one level passed (?unlockall=1) — fixed

`showEndCard`: the line counts the passed levels: 「16 关全部通过」 when all are, otherwise 「已通过 n / 16 关」.
Check (round4, new section): ?unlockall=1, only add-3 passed, ending read to the end → ★ 3 / 48 and
「已通过 1 / 16 关」, and the card still fits 390×844. Fails on 7cc7364.

### N-7 CONTRACT §8 line 413 lists reset-progress as always present — not fixed here (not my line)

Wanted change, for whoever owns that part of §8: `reset-progress` → `reset-progress` (only when the save has
progress, see §11).

### CONTRACT

§11 "Result card, end card, title": the cue's short label, its 8 px rule and where a press leads; the end
card's Esc rule and its line.

### Test counts (repaired build, load 8–13)

`node build.js` ok. `node --test tests/`: 218 pass, 0 fail. `node tests/e2e.js`: 537 passed, 0 failed (508 + 29
new). `e2e-hints-ui` 381, `e2e-hints-gate` 586, `e2e-portraits` 65, `e2e-textpack` 191, `e2e-transition` 73: all
pass. `e2e-dialogue`: stops at line 184 (N-1); the patched copy: 222 passed, 0 failed.
