# Review of seqcanspi

The owner's new story fits the levels. I checked every number, pin name and event of the 18 briefs and scenes against the level data. No brief is false or leaves out something the player needs, so no finding changes owner text.

**What does not fit**
- One serious defect (seqcanspi-1): a style rule of tier 10 damages the 任务 panel of all eleven levels of tiers 6 and 7, and the game's end card.
- The step tables of seq-4 to seq-7 still run with the old numbers.
- spi-5 does not explain why the obvious first idea fails.
- Some goals, hints and board labels still tell the old story.
- The reward card promises three parts that never come back.
- ALU4 and INV appear for the first time without the 「新」 mark.

**Difficulty from alu-7 to spi-5**
- The ideas rise evenly. The guided levels seq-1, can-1 and spi-1 are real rests after each boss.
- Wiring work peaks in tier 5: the reference has 24, 29, 33 and 41 wires in seq-4 to seq-7. In each of them 16 wires belong to the same column of four MUX. I leave this as a remark, because each level has its own idea and tier 6 drops to 4 to 6 wires. Only thick wires, which start in cpu-1, would shorten it, and that is a bigger change.
- can-2 has the narrowest values of tier 6 (4 of 169 pairs pass), but the live pencil line leads there.
- spi-5 is the one spike, because of its wiring idea and not its values (9 of 221 pairs pass).

**How far the fixes are checked**
- I tried them in patched copies of the build: `(未保留) seqcanspi/patched.html` and `patched2.html`.
- The style, text and step-table fixes were checked on desktop and phone, the changes to `ui.js` and `ui-analog.js` on desktop only.
- The changed levels still give three stars with the reference circuit, without page errors.
- I did not run the test suites, and the worktree is unchanged.

**Looked at, not raised**
- seq-1 speaks of a red and a green lamp, and both light amber. Red already means a conflict on the board, so I would not recolour them.
- `docs/LEVELS.md` is out of date for these tiers: it lists spi-4 before spi-3 and calls the story slots of seq-6, seq-7 and tier 7 empty.

No finding rests on stored memory.

## Works well, do not change
- The 18 new briefs: every voltage, current, time and pin name in them matches the level data, and none leaves out something the player needs.
- The order of the story: the countdown (22 days, 15, 8, 7, 2, then six hours, 40 and 5 minutes), the receipts running from seq-2 to seq-7, the empty battery under the table, the six old batteries, and TAPE-01 to TAPE-03. The level order follows it, with spi-3 before spi-4.
- Lines that describe the real behaviour of a level: 「你这只反相器翻得太早」 is true for the equal default widths of can-6, and 「一秒钟两百万回」 is the 0.5 µs of spi-3. In can-1, 「三伏出一伏，六伏出两伏，九伏正好出三伏」 are rows the player sees on the 打印纸.
- The guides of seq-1, seq-3, can-1 and spi-1. They still fit the new text, and each opens its new kind of level in small steps.
- The three hints of every level: the third always leaves one real step open, and no new story text gives that step away.
- Natural wrong attempts fail with messages that point at the cause: the gated clock in seq-4, the zero output of ALU4 used for Z in seq-7, a ring of three inverters in spi-3 (0.29 µs) and equal widths in can-6.
- Clumsier but correct circuits still pass: ADD4 in seq-5 gives one star, and most analog levels accept several values while the stars push towards the frugal one.
- The live pencil line on the 打印纸, the value strip and the scan bar: they let a player solve the analog levels by looking, without calculating first.
- The end of tier 7: result card, then the printer's last page, then Δ's scene, then the outro. The boss level and the strongest scene of the act meet there.
- The step tables keep their careful traps (a clock that must not be gated, an address that changes while CLK is 1, LD before EN). The new numbers in seqcanspi-2 keep all of them.

## seqcanspi-1 (high) can-1 to can-6, spi-1 to spi-5, and the end card of the game
**Problem.** The 任务 panel is damaged in all eleven levels of tiers 6 and 7. A dark strip 47 px wide lies over its whole left edge, and three stars are stacked on its header. The strip darkens the first characters of the goal, of 「零件数」 and 「平均功率」, and the BAT/TIME column of the 打印纸. That is the column can-1's second guide bubble explains (「打印纸上，一行是电池的一个电压。…」). The two star lines have lost their stars, so the player cannot see which condition gives which star. The strip also catches presses meant for what lies under it. The same cause breaks the last card of the game: its star sits at the left edge, and a dark band lies over 「65 关全部通过，其中 65 关三星。每一颗星都拿到手了。」.

**Evidence.** src/styles/stage-storm.css line 2 (tier 10) gives the bare class `.st` position:absolute, inset:0 and a background. src/ui-analog.js line 79 and src/ui.js line 3408 use the same class name for a row of star icons. Seen at 1440x900 and on iPhone 13 in (未保留) seqcanspi/: open-can-1-desktop.png, task-can-1-phone.png, end-desktop.png, end-phone.png. In can-1, elementsFromPoint at (24,300), (40,500) and (50,700) returns the star span on top.

**Proposed fix.** In src/styles/stage-storm.css line 2, change the selector `.st` to `.st.st-gates, .st.st-boards`. These are the two roots that src/stages/storm-view.js makes (lines 68 and 186). Checked in a patched copy: the panel and the end card are whole again (fix-can-1-task-phone.png, fixedend-desktop.png), and fpga-3 and fpga-4 keep their size and position. Add a check to the browser suite of the analog levels that `.an-goals .st` is not position:absolute.

**Files.** src/styles/stage-storm.css

**Verifier.** real=True, worth fixing=True. Real, high. Reproduced in can-1, spi-3 and spi-5: `.an-goals .st` takes the storm stage's root style (position:absolute, dark gradient) and lies as a strip 47 px wide and 817 px (desktop) / 538 px (phone) high over the goals; the star of the end card is hit too. With the selector narrowed to the two roots in a patched copy, panels and end card are whole and all 62 storm boxes of fpga-3 and fpga-4 keep size and place.

## seqcanspi-2 (medium) seq-4, seq-5, seq-6, seq-7
**Problem.** The new scenes quote exact numbers, but the step tables still run with the old ones. The player watches one set of numbers on the board and then hears the characters celebrate another, so the payoff of the scene is lost.
- seq-4: 「看，1011。」 The table stores 5, 9, 10, 5.
- seq-5: 「它现在到第十三格了」, 「那就从十三接着数。等四盏灯一起灭」, 「十四，十五……」, 「零。」 The table loads 0 and counts 1 to 4. The step from 15 to 0 comes only at the very end.
- seq-6: 「拨到早班，二。拨回晚班，四。」 The table writes 5 and 6.
- seq-7: 「七减二，减四。还剩一，Z 没亮。」, then one more is taken away and Z lights. The table loads 2, adds 3 twice and subtracts 8.

**Evidence.** Story in text/story.zh-CN.json, tables in the four level files. I wrote new tables that follow the story and checked them with the project's own rules, taken from tests/seq-steps.test.js: the reference keeps three stars, every `wrong` circuit fails, the first ten steps show the idea, and the second specification agrees.
- Circuits one wire away from the reference: seq-4 and seq-5 catch the same ones as today. seq-6 now catches the two that pass today. seq-7 still misses three, but different ones.
- seq-7 also gets better for the player: a zero lamp that misses one bit now fails at 「还剩一」 (step 10 instead of 25).
- Pictures: fix-seq-5-board-desktop.png and fix-seq-7-task-phone.png in (未保留) seqcanspi/.

**Proposed fix.** Replace the step lists (tick = one clock pulse, as in the files):
- seq-4 (25 steps): [{}, {D:11,LD:1}].concat(tick, {D:5}, {LD:0}, tick, {LD:1}, {CLK:1}, {D:10}, {LD:0}, {CLK:0}, {D:13}, {CLK:1}, {LD:1}, {CLK:0}, tick, {D:2,LD:0}, tick, {D:4,LD:1}, tick)
- seq-5 (32 steps; 13, 14, 15, 0, 1, then 6, 7, 8, then 3, 4, then 10, 11): [{}, {D:13,LD:1}].concat(tick, {LD:0}, tick, tick, tick, tick, {LD:1,D:6}, tick, {LD:0}, tick, tick, {LD:1,D:3}, tick, {LD:0}, tick, {LD:1,D:10}, tick, {LD:0}, {CLK:1})
- seq-6 (31 steps): [{}, {DI:2,WE:1}].concat(tick, {A:1,DI:4}, tick, {A:0,WE:0}, {DI:9}, {CLK:1}, {WE:1}, {CLK:0}, {CLK:1}, {A:1}, {CLK:0}, {DI:10}, tick, {A:0,DI:7}, tick, {A:1,DI:3}, tick, {DI:8}, tick, {WE:0,DI:1}, tick, {A:0})
- seq-7 (32 steps; 7, 5, pause, 1, 0 with Z, then load 4, 14, 2, load 10, 8, 15): [{LD:1,B:7}].concat(tick, {LD:0,EN:1,F:3,B:2}, tick, {EN:0}, tick, {EN:1,B:4}, tick, {B:1}, tick, {LD:1,B:4}, tick, {LD:0,B:6}, tick, {F:2,B:4}, tick, {LD:1,EN:0,B:10}, tick, {LD:0,EN:1,F:0,B:13}, tick, {F:1,B:7}, {CLK:1})

Also change:
- the comments above the lists, and the same lists in tools/design-v15/levels-v15.js;
- PASS in tests/seq-steps.test.js: seq-6 `missed: []`, seq-7 `missed: ['X3.S from X10.Y', 'X4.A from IN:B1.P', 'X6.S from X5.Y']`;
- tests/e2e-v15-desk.js line 273, which becomes 「第 12 步：Z 应为 0，实际是 1」;
- the step counts and messages in docs/DESIGN-v15-seq.md and docs/LEVELS.md (seq-6 has 31 steps instead of 30).

**Files.** src/levels/seq-4.js, src/levels/seq-5.js, src/levels/seq-6.js, src/levels/seq-7.js, tools/design-v15/levels-v15.js, tests/seq-steps.test.js, tests/e2e-v15-desk.js, docs/DESIGN-v15-seq.md, docs/LEVELS.md

**Verifier.** real=True, worth fixing=True. Real, medium. The scenes say 1011 / 十三、十四、十五、零 / 二 and 四 / 七减二、减四、还剩一; the tables run with other numbers. I judged the four new lists with the engine: the references pass with three stars, every recorded wrong answer fails, the one-wire-away lists are exactly as claimed, no step has a race.

**Better fix (use this).** As proposed, plus one place the fix does not name: tests/e2e-v15-steps.js line 42, seq-6 `steps: 30` to 31 and `rises: 8` to 9. The other three rows stay right (25/7, 32/12, 32/11).

## seqcanspi-3 (medium) spi-5
**Problem.** The obvious first idea for this boss cannot work, and nothing says why. Δ's line 「还记得第一张图里那段爬坡吗？这回，咱们用得上那点迟到。」, the ring of spi-3 and the first sentence of hint 1 (「「停不下来的圈」太快，要慢下来就得等电容充电。」) all point to the same circuit: the ring of spi-3 with one resistor and one capacitor to GND at its input. No value makes it pass.

The messages make it worse. One value is reported as far too fast and the next one up as too slow, so the player keeps looking for a value in between that does not exist.

**Evidence.** Measured with the game's engine.
- One R and one C at the input of a ring of 1, 3, 5, 7 or 9 INV, C to GND or to VDD, all 221 value pairs each: none passes. The longest period is 4.2 µs with 3 INV, 5.5 µs with 9 and 8.0 µs with 1. The goal is 11–13 µs.
- 3 INV with 47 kΩ and 1 nF: 「CLK 的周期应在 11–13 µs，实际 4.07 µs」. With 47 kΩ and 2.2 nF: 「CLK 在 50 µs 里没翻满两个来回：太慢了，或者正在停下来」.
- Rings do pass with one star in other forms: 3 INV with 2.2 nF to GND on two nodes, or with two or three RC sections. Nothing nudges the player there either.
- Picture: (未保留) seqcanspi/spi5-natural-desktop.png.

**Proposed fix.** Replace hint 1 in src/levels/spi-5.js with this text (82 characters, four rows on the phone): 「「停不下来的圈」加一组电阻和接地的电容，还是太快：电容刚充过 2.5 V，圈一翻又把它放掉。改用两只反相器排成一串：第二只的输出就是 CLK，总和第一只的输入同相。」

The second half is unchanged, so the pattern in tests/hints-steps.test.js line 1090 still matches. Add an assertion there that a ring of 3 INV with one R and one C at its input passes for no value pair (about one second). Make the same change in tools/design-v16/levels-v16.js and docs/DESIGN-v16-analog.md, then run tools/i18n.js export. Leave hints 2 and 3 as they are.

**Files.** src/levels/spi-5.js, tools/design-v16/levels-v16.js, tests/hints-steps.test.js, docs/DESIGN-v16-analog.md

**Verifier.** real=True, worth fixing=True. Real, medium. Ring of 3 or 5 INV with one R and one C to GND: 0 of 221 value pairs pass, longest period 4.16 / 4.70 µs. With 47 kΩ and 1.5 or 2.2 nF the message is 「太慢了，或者正在停下来」, so the proposed words 「还是太快」 are only half true: with bigger values the ring stops.

**Better fix (use this).** Same change, but let hint 1 say both outcomes (84 characters, four rows at 390x844 and 1440x900, the pattern in tests/hints-steps.test.js still matches): 「「停不下来的圈」加上电阻和接地的电容，不是太快就是停住：电容刚过 2.5 V，圈一翻又把它放掉。改用两只反相器排成一串：第二只的输出就是 CLK，总和第一只的输入同相。」

## seqcanspi-4 (medium) spi-2, can-4, can-5, can-1
**Problem.** Goals, hints and board labels still tell the story from before 2026-12-25.
- spi-2: the client is 急诊室备份组 and the brief says 「备份板等不起」, but the load on the board is labelled 「收音机」, and hints 2 and 3 speak of a radio.
- can-4 and can-5: the story now has two boards, 「调谐，五伏」 and 「放大板，四伏半」. Both levels label the load 「收音机」, so the same radio seems to need 4.95–5.25 V in one level and 4.2–4.7 V in the next.
- can-1: the brief says 「先别接灯」, but the goal ends 「9 V 时正好给 3 V 的灯用。」 The scene after the level then shows that this voltage does not hold once lamps are connected.

**Evidence.** `loadName`, `goal` and `hints` in src/levels/can-1.js, can-4.js, can-5.js and spi-2.js, compared with text/story.zh-CN.json. sol-spi-2-phone.png shows 「收音机」 under the backup board's client. In a patched copy the new labels have the same length and fit (fix-can-4-board-desktop.png, fix-can-5-board-phone.png, fix-spi-2-board-phone.png), and no goal or hint ends with a short last row. All pictures are in (未保留) seqcanspi/.

**Proposed fix.** - spi-2: loadName 「备份板」. Hint 2: 「…得有人接着给备份板供电…」. Hint 3: 「…备份板吃 8 mA 左右…」.
- can-4: loadName 「调谐板」. Goal: 「…调谐板接在 OUT 上…」. Hint 3: 「…调谐板照样要吃 5 mA…」.
- can-5: loadName 「放大板」. Goal: 「收音机放大了音量，放大板的电流从 5 mA 涨到 50 mA。电池是 9 V，OUT 要始终留在 4.2–4.7 V。」 Hint 1: 「放大板要 50 mA…」. Hint 2: 「…千万别拿它直接喂放大板…」.
- can-1: goal 「电池 BAT 从 0 升到 9 V，OUT 始终是它的三分之一：9 V 时正好 3 V。」

can-3 keeps 「收音机」, which is right there. Make the same changes in tools/design-v16/levels-v16.js and docs/DESIGN-v16-analog.md. Update tests/engine-v16.test.js line 788 (load names) and tests/hints-steps.test.js lines 955, 970 and 1038, then run tools/i18n.js export.

**Files.** src/levels/spi-2.js, src/levels/can-4.js, src/levels/can-5.js, src/levels/can-1.js, tools/design-v16/levels-v16.js, tests/engine-v16.test.js, tests/hints-steps.test.js, docs/DESIGN-v16-analog.md

**Verifier.** real=True, worth fixing=True. Real, medium, level data only. spi-2 has the client 急诊室备份组 but load and hints say 收音机; can-4 and can-5 are two different boards in the story and both loads are called 收音机; can-1's brief says 「先别接灯」 while the goal ends with the lamp. I measured the new goals and hints in the reference fonts (390x844, 1440x900, goals also 1024x600): no short last row.

## seqcanspi-5 (medium) seq-6, spi-4, spi-5 (result card)
**Problem.** The result card says of the new part 「这一层级用不上它，后面的层级会用到。」 For RAM2 (seq-6), POR (spi-4) and CLKGEN (spi-5) this is false: no later level has them. The player finishes a hard level and is promised a tool that never comes back. The sentence is true only for ACC (seq-7), which is fixed on the board of cpu-2. I rate it medium because it costs the player an expectation, not a solution.

**Evidence.** A search through all 107 levels finds RAM2, POR and CLKGEN in no palette, no locked part and no solution. Result cards read in the browser: the sentence stands under RAM2, ACC, POR and CLKGEN (res-seq-6-desktop.png and res-spi-5-phone.png in (未保留) seqcanspi/). The condition in src/ui.js line 3243 only asks whether another level's palette has the part. docs/DESIGN-v18-cpu.md line 39 says that CLKGEN and POR are not parts of tier 8.

**Proposed fix.** In src/ui.js line 3243, for a level without `bus`, show the sentence only when another level has the part in `locked`. Otherwise show nothing. Leave the variant for the bus levels (`ui.result.partFixed`) as it is. Checked in a patched copy: the line is gone for RAM2, POR and CLKGEN and stays for ACC and for cpu-1. In tests/e2e-v15-desk.js line 295, set seq-6 to false. Set seq-5 to false as well: that row is already out of date, because CNT4 is in cpu-2's palette and its card shows no line today.

**Files.** src/ui.js, tests/e2e-v15-desk.js

**Verifier.** real=True, worth fixing=True. Real, medium to low. RAM2, POR and CLKGEN stand in no later palette, locked part or solution, so the promise on the card is false for them; ACC really is fixed on the board of cpu-2. The proposed condition (another level has the part in `locked`) separates exactly these cases.

## seqcanspi-6 (low) spi-3, seq-7
**Problem.** Two parts stand in the 零件栏 for the first time without the 「新」 mark that every other new part of these tiers gets. In spi-3 it is INV, made in can-6 three levels earlier. In seq-7 it is ALU4, made in alu-7 seven levels earlier and the heart of this boss.

spi-3 also asks for something impossible: the strip under the board says 「点一下带数值的零件，在这里换档」, but the only part of that level has no value.

**Evidence.** src/ui.js, about line 1465: `const fresh = level.fresh || (prev && prev.unlocks);` marks only what the level directly before unlocked. See open-spi-3-desktop.png and open-seq-7-desktop.png, and compare 「新 NPN」 in fix-can-5-board-phone.png (all in (未保留) seqcanspi/). The strip text is `ui.value.empty` in src/ui-analog.js line 134, and spi-3 has `values: {}`.

**Proposed fix.** In src/ui.js, when the part unlocked by the level before is not in this palette, mark the first part of the palette that an earlier main level unlocked and no earlier main level offered. In a patched copy this changes exactly three levels: seq-7 gets 「新 ALU4」, spi-3 gets 「新 INV」, cpu-2 gets 「新 CNT4」. Do not write `fresh: 'INV'` into the level file, because tests/levels.test.js line 827 rejects a part that is new twice.

In src/ui-analog.js line 134, use a second text when `L.values` is empty, for example a new key `ui.value.none` 「这一关的零件没有数值可换」 in src/i18n/zh-CN.js. Then run tools/i18n.js export. Picture: fix2-spi-3-desktop.png.

**Files.** src/ui.js, src/ui-analog.js, src/i18n/zh-CN.js

**Verifier.** real=True, worth fixing=True. Real, low. In spi-3 the strip says 「点一下带数值的零件，在这里换档」 though INV has no value, and INV (spi-3), ALU4 (seq-7) and CNT4 (cpu-2) get no 「新」 mark. The strip text is the half that matters; the mark is polish and can be left out if time is short.
