# Tier 10 「FPGA」 (v2.0): design of fpga-1 … fpga-4

Decided and ready to build. The engines, strings and level files in this tree are the ones that ship; the views and the two style sheets
are what is left to write. `node tools/design-v20/check.js` proves references, stars, wrong answers, pars and texts (4 s; `-v` prints the numbers).

| File | State |
|---|---|
| `src/stages/fabric-engine.js`, `src/stages/storm-engine.js` | done (pure, Node and page, no dependency) |
| `src/i18n/zh-CN/fpga.js` | done: every sentence of the engines and every word of the views (`fpga.*`) |
| `src/levels/fpga-1.js` … `fpga-4.js` | done |
| `tools/design-v20/check.js`, `search.js` | done |
| `src/stages/fabric-view.js`, `src/stages/storm-view.js`, `src/styles/stage-fabric.css`, `stage-storm.css` | **to build**, §3 |

## 1. The tier

A blank chip does what is written into small tables of 0 and 1. That is all the player ever edits, four times in another way:

| Level | The table says | New idea | Kind |
|---|---|---|---|
| fpga-1 万能填空表 | what a function answers | a look-up table = 16 cells + a tree of selectors; which line drives which layer is a choice | `fabric`, type `table` |
| fpga-2 白天合规，夜里变身 | what two circuits do, day and night | only the difference is written, while the rest keeps running | `fabric`, type `slices` |
| fpga-3 把暴躁的闪电驯顺 | when a gate is open | a counter picks the cell, so a table is a pattern in time; lines and pins delay it; windows of nanoseconds | `storm`, type `gates` |
| fpga-4 闪电不听谁指挥 | how wide a pulse is | pulse width, energy per beat; needs the other three | `storm`, type `boards` |

Two kinds of stage, each used twice. No board editor, no dragging: every move is a tap on a cell, a line or a pin.

## 2. Engines: what a view needs to know

`const E = SPICE.Stage.engine('fabric')` (or `'storm'`). Besides the functions of CONTRACT §15:
`E.look(level, work)` = everything to draw, as plain data, cheap enough to call after every tap; `E.edit(level).<move>(level, work, …)` = a new work, to be
handed to `api.set()`; `E.probe(…)` (fabric) = the values in the chip for one set of inputs. The view never changes `work` itself.

**fabric, `level.chip.type === 'table'`** · `work = { lines: ['A','B','C','D'], vote: '16 × 0/1', cmp: '16 × 0/1' }`, `lines[0]` sits next to Y; cell number = 8·lines[0] + 4·lines[1] + 2·lines[2] + lines[3].

    look → { cells: [16 × { i, inputs: { A, B, C, D }, n, ones: ['A','B'], stuck: null | 0 | 1, vote: 0/1, cmp: 0/1, bad: { vote, cmp } }],
             lines: [4 × { name, home, late, passes, delay }], moved, delay, bad }      bad = burnt cells whose wish differs from what they read
    probe(level, work, pic, { A, B, C, D }) → { cell, Y, left: [5 × { from, count }] }  the cells still in the race after 0, 1, … 4 layers
    edit: flip(level, work, pic, i) · swap(level, work, layerA, layerB)                 swap takes the filled cells along
    rows of judge: { ok, pic, in, n, want, got, cell, stuck }

**fabric, `'slices'`** · `work = { day: { cells: [5 × { in: ['T1','T0'], t: '0110' }], pins: { LAMP: 'K5', TX: '' } }, night: { cells: [5 × null | cell], pins: null | pins } }`; `t` = the cells 00 01 10 11, first input first; `''` = not connected, reads 0; `null` = as by day.

    look → { day | night: { cells: [5 × { name, in, t, gate, formula, same }], pins: { LAMP, TX }, loops: ['K2', …] },
             changed: { K3: ['in0','t1'], IO: ['LAMP','TX'] }, slices, time, patch, bits, tooLong }
    probe(level, work, 'day' | 'night', { DARK, MOVE, RX, T1, T0 }) → { values: { K1: 0/1, … }, pins: { LAMP, TX }, loop }
    edit: pick(level, work, pic, k, 0 | 1, source) · flip(level, work, pic, k, i) · pin(level, work, pic, 'LAMP' | 'TX', source) · same(level, work, k)   k = -1: the pins
    E.Slices.sources(level) → the ten lines that a picker offers
    rows of judge: 4 by day, 1 { ok, load: true, slices, time, limit, changed: ['K3', 'IO'] }, 4 at night; the eight are { ok, pic, in, pin, want: '0110', got: '0111', why }
      why = null | { pin, beat, inputs: { DARK, MOVE, RX, T1, T0 }, want, got, quiet, names } the first beat that is wrong. why.pin may be the other pin, the one that has to be silent
          | { loop: ['K2', 'K3'] }, got is then '????'

**storm, `level.storm.type === 'gates'`** · `work = { pins: [4 × { delay: 0–3, on: '001000' }] }`.

    look → { span, pins: [4 × { id, line, delay, on, shift, windows: [{ from, to }], open: [0/1 per ns], load }],
             strokes: [10 × { name, at, wave, ok, fail: null | { kind: 'gap' | 'both' | 'idle' | 'full', t, pins }, load: [4], peak, take: [per ns: 4 numbers], early }],
             first, hardest, peak, delays }      first = index of the first stroke that fails, -1 = none; hardest = index of the one with the fullest capacitor
    edit: toggle(level, work, pin, beat) · delay(level, work, pin, n)                   n runs round 0 … 3
    rows of judge: { ok, no, name, at, peak, load, fail, early }

`windows` = told to be open, `open` = really conducts: 1 ns later, closed at once.

**storm, `'boards'`** · `work = { cells: [6 lists of 8 widths 0–4] }`.

    look → { beats: [8 × { beat, come, had, used, left, short, burst, boards: [3 × { id, sum, both, over, reload }], barred: [{ k, why: 'reload' | 'sip' }], full: [k], level: [6] }],
             cells: [6 × { id, size, has, got, level, ok, sips, pulses }], clicks, peak, left }      got = what the plan gives it, level = has + got at the end
    edit: put(level, work, battery, beat, width)      the same width again takes the pulse away · set(level, work, battery, beat, width)
    rows of judge: 8 beats { ok, beat, come, used, had, left, level, why }, 6 batteries { ok, cell, level, size, why }, 1 × { ok, clicks, limit, why }

`why.kind` is the last part of the sentence's key: `fpga.boards.<kind>`.

## 3. Views

### 3.0 Rules for all four

- Buttons and SVG, no canvas. Phone layout when the host is narrower than 620 px; `resize()` lays out again. Padding 6 px on the phone (2 px round the overview of fpga-2).
- **View state** lives in the view, never in `work`: open picture, chosen slice, probe switches, chosen stroke, width of the brush. It survives `update`.
- `update(work)` draws from `look()`, takes the marks of the last run away and ends a running animation (a token that each `play` and `update` renews).
- `play(result, ms)`: one step per row of `result.rows`, `ms / rows` each; `ms` 0 draws the end at once. It stops at `result.at`; the marks of that row stay until the next `update`. Sounds: `api.sound('tick-soft')` per row, nothing else (the frame plays pass and fail).
- Taps: `api.sound('toggle')` for a cell, `'wire'` for a line that moved or was picked, `'click'` for tabs and probes. Quick taps on one cell: `api.set(work, { merge: 'cell' })`.
- Colours: 1 = `--cyan`, text and a 14 % fill; 0 = `--muted` on `--panel`; changed at night = border `--amber`; wrong = `--bad`; good = `--good`; chosen = 2 px `--cyan` ring. Never colour alone: a wrong cell also has a ×, a changed slice also says 「1.4 秒」.
- Each cell is a `<button aria-pressed>`; the `fpga.view.…Aria` strings are the labels. Focus and Enter come with it.
- `api.t('fpga.view.…')` for every word, all are there. Names of lines, slices and pins and the line of VHDL are the same in every language: plain constants. Numbers in `--font-mono`.

### 3.1 fabric, one table (fpga-1)

```
phone 376 × 440                                 desktop 900 × 700
┌─────────────────────────────────────┐ 0       tabs + state 44, job 40, tree 4 × 84,
│[表决器][比较器]   挪动 2 根 · 最慢 4 ns│ 44      cells one row of 16 (48 × 88) right under
│ 四张票 A B C D，至少三票是 1，Y 就亮。 │ 48      the leaves they belong to, probe 56.
│ Y <= '1' when votes >= 3 else '0';    │        The line buttons (96 × 48) stand at the
├────┬────────────────────────────────┤ 92      left end of their layer.
│[A ]│              Y                 │
│[B ]│        ┌─────┴─────┐           │ 4 × 44
│[C³]│     ┌──┴──┐     ┌──┴──┐        │ the tree; lit = the road of the probe
│[D ]│   ┌─┴┐  ┌─┴┐  ┌─┴┐  ┌─┴┐       │
├────┴────────────────────────────────┤ 270
│ 0 │ 1 │ 2 │ 3 │ 4 │ 5 │ 6 │ 7       │ 48      cell: number (small), who voted yes / N
│ 8 │ 9 │10 │11 │12×│13 │14 │15       │ 48      (small), the bit (large)
├─────────────────────────────────────┤ 370
│ 试拨 [A 1][B 0][C 1][D 0]  格 10 Y = 1 │ 44
└─────────────────────────────────────┘ 414
```

- **Tabs** (44 px): the picture that is filled and shown. Job line `fpga.view.job.<pic>`, below it one line of VHDL in mono: `Y <= '1' when votes >= 3 else '0';` or `Y <= '1' when N >= 10 else '0';` (tier 9's language: this is what gets filled in).
- **Tree**: four layers, 1 + 2 + 4 + 8 selectors, a layer belongs to one line. A line's button shows its name, 「晚 3」 on C, and the running total 「n ns」 at the layer (`lines[l].delay`); the slowest is amber.
- **Swap**: tap a line (ring, and the state text says `fpga.view.swapPick`), tap another: they change places in 200 ms and the small labels of the cells turn over; what was filled in moves along. The same line again: nothing.
- **Cells**: a tap flips the bit of the open picture. Small label: 表决器 the names of the lines that are 1 (「ABD」, 「—」), 比较器 the number. The two **burnt** cells have a scorched, hatched ground (`fpga.view.burnt` as title and on the desktop in the cell); the large figure is what they read; when the figure that was written differs, it stands beside it, small and struck out, with a red ×.
- **Probe**: four switches of the view, at the right `fpga.view.probeAt`. The road from the cell to Y is lit; the halves that a selector has thrown out go dark layer by layer.
- **State** (right of the tabs): `fpga.view.moved`, `fpga.view.slowest`, and `fpga.view.crosses` when `bad > 0`.
- **Run**: the 16 rows of picture 1 (the road of each row flashes, the cell gets a green or red edge), the tab flips to the other picture (120 ms: the sixteen bits turn over like the leaves of a departure board), 16 rows of picture 2. A miss stops there: road and cell red.
- **Sheet**: both pictures, 16 rows each: A B C D | 票数 (`fpga.sheet.votes`) or 数 (`fpga.sheet.number`) | 期望 | 实际 (after a run).
- **Targets**: `tree`, `probe`, `line:<layer>`, `cell:<i>`, `pic:<pic>`, and `fill:<pic>` = the tab of that picture while it is closed, its cells once it is open. (So a guide that waits for a filled table never points at the wrong picture.)

### 3.2 fabric, slices (fpga-2)

```
phone 376 × 440
┌──────────────────────────────────────┐ 0
│[白天][夜里]          重写 3 片，4.2 秒 │ 44    amber; red and fpga.view.rewriteLate over 5 s
│                 补丁 4 处 · 其中格子 0 个│
│ 灯一直灭。没人：TX = RX 异或 T1 异或 T0…│ 32
├──────────────────────────────────────┤ 80
│计数器 │ K1  │ K2  │[K3] │ K4  │ K5  │引脚│ 34    name, short gate name; changed = amber
│ 不停  │ 与  │异或 │同或 │或非 │甲非乙│    │
│ DARK ─────────────────────●──────────│ 10 tracks × 13: one per line, see below;
│ MOVE ───────────────●────────────────│ a dot where a slice listens (cyan = first input,
│ RX ───────────●──────────────────────│ magenta = second), its output runs on its own
│ T1 ●──●──●───────────────────────────│ track. Lit = 1 at this beat
│ …                                    │
├──────────────────────────────────────┤ 246
│[DARK 1][MOVE 0][RX 1]  拍 01  LAMP ● TX ○│ 44   probe switches of the view, the beat runs
├──────────────────────────────────────┤ 292
│ K3 = RX 和 K2 相同      [恢复成白天的] │ 44    the strip of the chosen slice
│ 甲 [RX ▾]    乙 [K2 ▾]               │ 44
│ 00 [1]   01 [0]   10 [0]   11 [1]     │ 50
└──────────────────────────────────────┘ 432
desktop: columns 118 px, tracks 26 px (overview 880 × 330); probe row; the strip 880 × 150 with cells 72 × 64, to the
right of it four beats of LAMP and TX as steps, for the switches as they stand.
```

- **Tabs**: which picture is shown and edited. At night an unchanged slice is drawn at 60 % and says 「和白天一样」; the first change makes it a slice of its own (the engine does that), amber border, 「1.4 秒」 at its foot. Changing it back by hand or with 「恢复成白天的」 (`edit.same`) makes it plain again.
- **Tracks**: DARK, MOVE, RX, T1, T0 begin in the counter's column (the seven columns take the full width of the phone), their names stand there; K1 … K5 begin at the foot of their own column, a small square, and run both ways.
- **Column** (53 × 164 on the phone, all of it one button): chooses the slice. The counter is locked: a tap shakes it and says 「不停」. The pins are the last column; their strip has two rows, LAMP and TX, with one picker each.
- **Picker** (44 px): opens a sheet over the strip, 4 × 3 chips of 84 × 44: 「不接」, DARK, MOVE, RX, T1, T0, K1 … K5; the slice itself is greyed. One tap picks and closes; a tap beside it closes.
- **Four cells**: a tap flips. Above them the headings 00 01 10 11, the pair that is read at this beat has a ring. The headline `formula` says what the table does.
- **Live**: the beat runs 00 01 10 11 at 400 ms (stands still with reduced motion; a tap on 「拍」 steps). Tracks, LAMP and TX follow `probe()`. A loop: its slices red, the lamps show 「?」.
- **Run**: tab 白天, four rows × four beats; then the **reload**: the tab flips to 夜里 and the changed columns are wiped with amber from top to bottom, one after another (`rows[4].changed`, 120 ms each, `fpga.view.reloading`), while the counter's two lamps go on blinking without a hitch and the other columns stay lit; then the four night rows. A miss: switches and beat jump to `why.inputs` and `why.beat`, the lamp of `why.pin` blinks red. A loop: its columns blink. Too late: the wipe stops at the fourth column.
- **Sheet**: one row per test: the inputs in words (`fpga.say.*`), 期望 and 实际 as four small lamps (beats 0–3); between day and night one row, `fpga.sheet.load` and `fpga.sheet.seconds`: 「重写」 「4.2 秒」.
- **Targets**: `slice:<k>` (0 = K1), `counter`, `pins`, `pic:<pic>`, `meter` (the state at the right of the tabs), `strip`.

### 3.3 storm, gates (fpga-3)

```
phone 376 × 440: time runs down, 12.5 px per ns
┌───────────────────────────────────────┐ 0
│[‹] 第 3 次 · 中雷 [›] ○●●●○○○○○○  延迟档 2│ 44
├──────┬───────┬───────┬───────┬────────┤ 46
│  ns  │  G1   │G2 线+2│G3 线+1│  G4    │ 52   button: a tap = next delay 0 1 2 3;
│      │延迟 0 │延迟 0 │延迟 2 │延迟 0  │      the ground fills with load / 32
├──────┼───────┼───────┼───────┼────────┤ 98
│0     │ □     │ □     │ □     │ □      │ 6 beats × 50: left 28 px the cell of the table,
│1     │ □     │ □     │ □     │ □      │ right 46 px the real window, moved down by line
│2 ▒▒▒ │ ■ ▨██ │ ■     │ □     │ □      │ and delay; its first ns hatched (▨, told, not yet
│  ▒▒▒▒│   ██  │   ▨██ │       │        │ open); a thin line joins cell and window
│3 ▒▒  │ □     │ □ ██  │ ■     │ ■ ▨██  │
│4 ▒   │ □     │ □     │ ■ ▨██ │ □      │
├──────┴───────┴───────┴───────┴────────┤ 398, a tail of 3 ns for what comes late (clipped there:
└───────────────────────────────────────┘ 434  every stroke is over at 22 ns)
desktop: gutter 200, columns 4 × 160, 21 px per ns (beats of 84), stepper row with the rules (fpga.view.rules.gates) beside it.
```

- **Gutter**: the chosen stroke as bars, one per ns, long = strong (5 px per unit on the phone, 12 on the desktop); all ten lie under it at 12 %, so that the spread of 1 ns is seen. The part that a gate takes gets the colour of its column.
- **Cell**: the whole column × one beat (74 × 50) is the button, `edit.toggle`. A pressed neighbour below joins into one window.
- **Delay**: a tap on the head of the column, `edit.delay(…, delay + 1)`; the windows slide 120 ms. `aria-label` = `fpga.view.setDelayAria`.
- **Stepper**: which stroke is shown (view state; starts with 近雷 at 9 ns). `strokes[i]` gives its loads, and its first fault is marked at once, as a live board does: a red band over the row of ns `fail.t` with `fpga.view.mark.<kind>`. The verdict on all ten comes with the run: ten dots, green or red (6 px, not buttons). At its right two short lines, `fpga.view.delays` and `fpga.view.fullest` (of all ten). On the desktop an eleventh stop, `fpga.view.allStrikes`: all ten silhouettes at once, no marks.
- **Run**: ten strokes, 100 ms each: the bars fall through the open gates, the capacitors fill; dots turn green one by one. A miss: this stroke stays chosen, its band red.
- **Sheet**: ten rows 次 · 雷 · 到达 · 最满 (of 32) · ✓/× (`fpga.sheet.no`, `.stroke`, `.arrive`, `.peak`); under it the rules.
- **Targets**: `cell:<pin>:<beat>`, `bar:<pin>`, `delay:<pin>`, `strokes` (the stepper), `gutter`.

### 3.4 storm, boards (fpga-4)

```
phone 376 × 440
┌──────┬───────────┬───────────┬───────────┐ 0    each head: B6 and 「设计费」 (`fpga.cell.short.B6`), ground = gauge,
│来电  │ B1  B2    │ B3  B4    │ B5  B6     │ 40   level / 10, 「差 4」, 「满」 green; a line above joins the two of a
│缓冲  │ 一号 二号  │ 三号 四号  │ 五号 设计费 │      board, amber 「改写中」 over board 3 while beat 0 is looked at
├──────┼─────┬─────┼─────┬─────┼─────┬─────┤ 40
│0  3 0│     │ ▆3  │     │     │▨▨▨▨▨│▨▨▨▨▨│ 8 beats × 44, columns 50, gutter 76:
│1  6 1│ █4  │     │     │     │     │ ▂1  │ beat, bar and number of what comes,
│2 10 2│ █4  │     │ █4  │     │     │ ▂1  │ what is left in the buffer (red over 4
│3 12 2│     │ █4  │ █4  │     │     │ █4  │ and under 0)
│…     │     │     │     │     │     │     │
├──────┴─────┴─────┴─────┴─────┴─────┴─────┤ 392
│脉宽 [1][2][3][4]      闸跳 15 / 19 · 缓冲最高 2│ 44
└───────────────────────────────────────────┘ 436
desktop: gutter 180, columns 6 × 112 with the full names, the board's name on the line above them, beats 64, brush row with the rules
(fpga.view.rules.boards) beside it.
```

- **Brush**: width 1–4, starts at 4; on the desktop the keys 1–4 choose it. **Cell**: `edit.put(…, brush)`; the same width again clears. A pulse is a block, as wide in the cell as its number (n / 4), the number in it.
- **Live sums**: buffer, need of each battery, clicks and buffer peak follow every tap. A rule that a cell breaks shows at the cell at once: `barred` → red hatch with 「改写中」 or 「头两口 1 格」; `boards[i].over` → red bracket round the two cells; `both` → a hatched quarter 「歇」 between them; `full` → 「过头」. These are sums, not verdicts; the verdict on the whole comes with the run.
- Beat 0 of board 3 is hatched from the start, 「改写中」; it stays a button (the engine tells why it cannot be).
- **Run**: beat by beat, 100 ms: a flash of the bar's length, the pulses of the beat light, the gauges rise, the buffer moves, the click counter ticks (`tick-soft` per pulse, at most 3 per beat); then the six gauges turn green one after another. A miss: the beat's row red, or the gauge that is not full.
- **Sheet**: eight beats 拍 · 来电 · 用掉 · 留在缓冲, six batteries 电池 · 现有 · 还差 (`fpga.sheet.cell`, `.has`, `.need`), then the rules.
- **Targets**: `brush`, `cell:<battery>:<beat>`, `board:<P1…P3>` (its two heads), `buffer` (the column of the gutter), `clicks`.

## 4. The levels

Story text is the owner's, in `text/story.zh-CN.json`; client, dialogues and 历史档案 stay as they are. One brief is adapted (§4.1). No level unlocks a part.

### 4.1 fpga-1 万能填空表 · 街角修理铺 · guided

- **Goal** 一张表填两次：先是四票里至少三票才亮，再是 ABCD 拼成的数不小于 10 才亮。两次的接线要一样。
- **Brief, adapted** (the owner's says how the tier hangs together; the board has to hear about the burnt cells): 查找表（LUT）就是一棵多路选择器树，每一层听哪根线由你接。把 VHDL 逻辑“填表”烧进空板里，省去反复焊接散装芯片。这块老板子有两格烧坏了。
- **Board**: lines A B C D at home, both tables empty. Cell 12 reads 0 for ever, cell 14 reads 1. C comes 3 ns late, each selector takes 1 ns.
- **Tests**: 32 rows, all 16 inputs for 表决器, then for 比较器.
- **Why it is a puzzle**: with the lines at home, cell 12 is the number 12 and has to be 1. Other wirings bring other numbers to the burnt cells. 10 of the 24 wirings work.
- **Reference** C B A D: 2 lines moved, 4 ns. **Par** 2 / 4: nothing passes with fewer lines or in less time (all 24 tried). Swapping B and D passes as well with 2 lines, but C then sits in layer 3: 6 ns, two stars. All four moved (C D A B) also earn two stars for passing in 4 ns.
- **Wrong answers**: lines at home → 「比较器：ABCD = 1100（12）时 Y 应为 1，实际是 0。它读的是格 12，那一格烧坏了，读出来总是 0。」; D B C A → the same for cell 14 and the number 7; at least two votes → 「表决器：ABCD = 0011，2 票赞成，Y 应为 0，实际是 1，读的是格 9。」; greater than 10, or table two empty → 「比较器：ABCD = 1010，也就是 10，Y 应为 1，实际是 0，读的是格 10。」
- **Hints** ① 四根线各管一层选择器，拼起来就是格子的号码。换了线的层次，同一格就轮到另一组票，坏格碰上的数也就变了。 ② 坏的两格：格 12 读出来总是 0，格 14 总是 1。表决器怎么换都没事，只看比较器：让格 12 等到一个比 10 小的数，格 14 等到一个不小于 10 的数。 ③ 三颗星：只对调两根线，还得让最晚到的 C 少过几层选择器。C 该换到哪一层？ ④ 12 和 14 写成二进制是 1100 和 1110，只差第三位。把影响大小判断的 A 挪到这一位，看看两格各会遇到哪个数。 ⑤ 让最晚到的 C 管离 Y 最近的那一层，跟 A 交换位置。格 12 就碰到 6，格 14 碰到 14，坏格读出的值刚好都能用。 ⑥ 两种用途都按 C、B、A、D 接 S1 到 S4。按这个顺序逐格填，表决器得到 0000000100010111，比较器得到 0000001100110011。
  ④ 12 和 14 写成二进制是 1100 和 1110，只差第三位。把影响大小判断的 A 挪到这一位，看看两格各会遇到哪个数。
  ⑤ 让最晚到的 C 管离 Y 最近的那一层，跟 A 交换位置。格 12 就碰到 6，格 14 碰到 14，坏格读出的值刚好都能用。
  ⑥ 两种用途都按 C、B、A、D 接 S1 到 S4。按这个顺序逐格填，表决器得到 0000000100010111，比较器得到 0000001100110011。
- **Bubbles** `tree` / `next` Y 是几，由四层选择器挑：一根线管一层，一层筛掉一半，最后剩下一格，格里的数就是 Y。 · `probe` / `next` 点 A、B、C、D 试拨几下，看亮着的路走到哪一格。 · `fill:vote` / `work:vote` 先填「表决器」：格子上写着谁投了赞成。三票以上的格子点成 1，别的留 0。 · `fill:cmp` / `work:cmp` 点「比较器」：还是这张表，接线不动，重填一遍。ABCD 拼成的数不小于 10 的都点成 1，坏格也照点。 · `line:0` / `work:swap` 格 12 烧坏了，写 1 也读出 0。点一层的线，再点另一层的线，两根就对调。 · `run` / `ran` 填好的数跟着线走。没有红叉了就点「运行测试」；还有，就再换两根。
- **True to the story**: “扒开一看，全是选择器” (the tree is drawn), “重填十六个数就变成四位比较器” (same wiring, 16 new bits).

### 4.2 fpga-2 白天合规，夜里变身 · 接地会

- **Goal** 白天是节能灯：光线暗才亮，有人亮三拍，没人亮两拍。夜里灯灭，没人时 TX = RX 异或 T1 异或 T0。五秒内换完。
- **Brief**: the owner's, unchanged: the pickers are its “路由开关矩阵”.
- **Board**: five slices with a table of two inputs each, a counter T1 T0 that nobody can touch, one slice of pins. In it: the official lamp, right as it is (K1 = T1 且 T0, K2 = T1 或 T0, K3 = MOVE 和 K2 相同, K4 = K1 或 K3, K5 = DARK 且 K4, LAMP = K5). The night is still the same as the day.
- **Tests**: day, DARK MOVE = 00, 01, 10, 11 → LAMP 0000, 0000, 1001, 0111 with TX 0 all the time (RX either way); the reload within 5 s at 1.4 s a slice; night, MOVE RX = 00, 01, 10, 11 → TX 0110, 1001, 0000, 0000 with LAMP 0 (DARK either way).
- **Why it is a puzzle**: 5 s are three slices, the pins are one of them, so two tables may change. A lamp of this kind takes all five tables; there are 42 ways to build one, and the official one is the only one of which no night can be had with two tables. So the day has to be drawn again, equally right, with something in it that the night can use. The nearest: T1 或 T0 → T1 异或 T0 in K2 (beat 3 is K1's anyway).
- **Every plan in time writes exactly 3 slices, 4.2 s** (no night needs only one table: all lamps, all tables tried). “只用了四点二秒” is true of every answer.
- **Reference**: K2 异或, K4 and K5 stored the other way round (或非, 且非); at night K3 listens to RX, K4 to MOVE, LAMP off, TX = K4. Not one cell of a table changes, only two pickers and two pins: patch 4.
- **Par** 8 changes and 0 rewritten cells. Among 15 184 switches that finish in time, 7 955 earn one star, 6 793 earn two, and 436 earn three. The three-star version stores K4 inverted and lets K5 read that inverted signal by day. At night only two signal sources and two pins change. A patch of 8 with four cell changes earns two stars.
- **Wrong answers**: nothing changed → 「夜里灯得一直灭着。光线暗、没人，第 0 拍，灯亮了。」; lamp kept, three tables written at night → 「夜里和白天差 4 片（K2、K3、K4、引脚），重写要 5.6 秒。五秒一过，巡逻机器人就拐回来了。」; lamp not off → 「夜里灯得一直灭着。光线暗、没人、RX = 0，第 1 拍，灯亮了。」; TX not silent with somebody there → 「夜里，有人、RX = 0，第 1 拍：TX 应为 0，实际是 1。」; TX connected by day → 「白天不能往外发。没人，第 0 拍，TX 有了信号，巡检会听见。」; one beat too many → 「白天，光线暗、有人，第 0 拍：LAMP 应为 0，实际是 1。」; a loop → 「白天的图里，K2、K3 接成了一个圈，都在等对方先出结果。」
- **Hints** ① 白天的图也归你改：灯照样亮就行，改它不算时间。官方的灯原样留着，夜里至少要重写四片，来不及。 ② 夜里的钥匙是 T1 和 T0 相异。让白天的 K2 先算好它，夜里就省下一片：K2 现在是“T1 或 T0”，两根都是 1 的那一拍有 K1 管着，灯照样亮。 ③ 三颗星，夜里只换线，格子和白天一样：K3 改听 RX，K4 改听 MOVE，K4 出来的正好和 TX 相反。白天哪两片一起反过来写，灯照样亮，夜里 TX 也就对了？ ④ 先把 K2 的 11 格改成 0。试试白天，灯还对吗？夜里要让 K3 看 RX 和 K2 是否相同，再由 K4 拦住有人经过的那几拍。 ⑤ 白天把 K4 的四格全翻过来，再让 K5 看反过来的 K4。这样白天的灯不变，夜里也不用重填格子了。 ⑥ 白天按 00、01、10、11 的顺序填：K2 填 0110，K4 填 1000，K5 填 0010。夜里把 K3、K4 的第一根线换成 RX、MOVE，LAMP 不接，TX 接 K4。
  ④ 先改白天的 K2。把或换成异或，只有 11 那格不同，而那一格已经由 K1 保住了。先单独验一次灯。
  ⑤ 夜里保留 K2。让 K3 看 RX 和 K2 是否相同。只有它们不同，而且没人经过，才该把 TX 拉高。
  ⑥ 白天 K2 取异或。夜里只改 K3、K4 和引脚。K3 取 RX 与 K2 的同或，K4 取 MOVE 与 K3 的或非，TX 接 K4，灯灭。
- **Bubbles** `strip` / `next` 芯片里是官方的节能灯。一片是一张小表：听两根线，填四个格子。点一片，它的表就在这里，点一下就改。 · `pic:day` / `next` 白天的图也归你改：灯照样亮就行，改它不算时间。 · `pins` / `work:differs` 打开「夜里」，点写着 LAMP 的那一片，把 LAMP 换成「不接」。改过的片变黄，一片重写 1.4 秒。 · `counter` / `next` 重写的时候，没动过的片一拍不停。计数器全程在跑，它不能动。

### 4.3 fpga-3 把暴躁的闪电驯顺 · 追电俱乐部

- **Goal** 四路开关轮流接闪电：雷在时总有一路接着，最多同开 1 ns，没雷时最多空开 2 ns。十次都要过。
- **Brief**: the owner's, unchanged (pins, protection windows of nanoseconds, shunt capacitors: all there).
- **Rules** (`fpga.view.rules.gates`): 开关接到命令后 1 ns 才接通。雷在时总得有一路接着；交接时两路最多同开 1 ns；没雷时最多空开 2 ns；每个电容最多装 32。 A beat is 4 ns; the lines to G1 … G4 are 0, 2, 1, 0 ns long; a pin's delay is 0 to 3 ns. Two gates open at once share the energy.
- **Tests**: ten strokes, five shapes, each at 9 and at 10 ns: 远雷, 中雷, 近雷, 长雷, 连闪 (12 ns long, energy per ns 2 to 12).
- **Reference**: G1 beat 2, G2 beat 2 (its long line makes it 2 ns later), G4 beat 3, G3 beats 3 and 4 with delay 2: told [8,12) [10,14) [12,16) [15,23). Fullest capacitor 26.
- **Par** delay steps 2 / fullest 28. All tables and delays tried: 600 plans pass, 310 with one star, 278 with two, 12 with three; no plan without any delay, none under a peak of 25. G3 with delay 1 passes with three stars too (1 / 28). In the order G1 G2 G3 G4 it takes five steps and still earns the peak-load bonus. G1 taking the tail as well: 2 / 31, two stars.
- **Wrong answers**: one beat for each gate → 「第 1 次（远雷，9 ns 到）：12 ns 时没有一路接通，雷直接进了板子，烧了。」; the whole plan half a beat (2 ns) early → 「第 2 次（远雷，10 ns 才到）：G1 开得太早，空等超过 2 ns，电容漏电。」, half a beat late → 「第 1 次（远雷，9 ns 到）：9 ns 时没有一路接通，…烧了。」 (the story's “快半拍漏电，慢半拍炸板”, checked); one gate for all → 「…G1 的电容超过 32 格，鼓包了。它分到的这一段太重。」; two gates for a whole beat → 「…G2 和 G3 还同时开着，两个电容互相倒电。交接最多重叠 1 ns。」; the last one too long → 「…雷已经过去，G3 还开着，到 23 ns 空开超过 2 ns，电容漏电。」
- **Hints** ① 把雷切成四段，一段一路。前一路关上的那一刻，后一路要已经接通。命令到了还要 1 ns 才接通，所以后一路得提前 1 ns 下令。 ② 延迟档能让一路晚到，板上的长线也能：G2 本来就晚 2 ns，G3 晚 1 ns。让长线去接前一路的班，延迟档就省下来了。雷头最重，头两路每路只接几纳秒。 ③ 三颗星：G1 和 G2 都开第 2 拍，G4 开第 3 拍，延迟都是 0，交接正好各叠 1 ns。剩下的雷尾全归 G3，它开第 3、4 两拍。它该延迟几档？ ④ 把 G3 和 G4 都放在第 3 拍开始。就算不加延迟，G3 这条线也会比 G4 晚到 1 ns。先把这一格算进去。 ⑤ 每拍 4 ns，想留 1 ns 交接，两路开头得错开 3 ns。长线已经替你等了 1 ns，剩下的再用引脚补。 ⑥ G1、G2 只开第 2 拍，G4 只开第 3 拍。G3 连开第 3、4 拍，延迟填 2。其余三路的延迟全填 0。
  ④ 把 G3 和 G4 都放在第 3 拍开始。就算不加延迟，G3 这条线也会比 G4 晚到 1 ns。先把这一格算进去。
  ⑤ 每拍 4 ns，想留 1 ns 交接，两路开头得错开 3 ns。长线已经替你等了 1 ns，剩下的再用引脚补。
  ⑥ G1、G2 只开第 2 拍，G4 只开第 3 拍。G3 连开第 3、4 拍，延迟填 2。其余三路的延迟全填 0。
- **Bubbles** `cell:0:2` / `work:opened` 一列是一路开关，一行是一拍，4 ns。点一格，这一路就在这一拍打开，闪电流进它的电容。 · `bar:0` / `next` 斜线那 1 ns 还没接通。板上线长的，整条会自己往后挪：先看清它几时真的接通。 · `delay:1` / `next` 点「延迟」，整列再晚 1、2、3 ns。十次雷各看一遍，红色标着哪一纳秒出了事。

### 4.4 fpga-4 闪电不听谁指挥 · 六节旧 LEG 电池 · boss

- **Goal** 八拍雷暴，每拍来电不一样多。排好每拍给谁充几格：电要够分，缓冲不能撑爆，六节都正好充满，闸最多跳十九下。
- **Brief**: the owner's, unchanged (several boards, the old box, the 设计费电池).
- **Rules** (`fpga.view.rules.boards`): 每拍用掉的不能多过来电加缓冲；没用完的进缓冲，最多存 4 格。一块板一拍 4 格，两节都接要歇 1 格换挡。每节正好充满 10 格。 Storm 3 6 10 12 4 8 5 2 (50 for 48). Batteries hold 2 3 | 1 4 | 2 0 of 10. The 设计费电池 B6 takes 1 at most in its first two pulses. Board 3 cannot charge in beat 0. The breaker clicks once per pulse, 19 at most.
- **Needs the whole tier**: tables that hold widths (1), a board that is still being rewritten from the lamp (2), a gap when a board changes over and one capacitor between storm and load (3).
- **Reference**: B1 04400000, B2 30040000, B3 00440010, B4 00000420, B5 00004400, B6 01140040: 15 pulses, buffer at most 2.
- **Par** 15 / 2: 15 is the least possible (8 → 2 pulses, 7 → 2, 9 → 3, 6 → 2, 8 → 2, 10 with two sips → 4); with the buffer at 1 no plan exists. Every plan tried: 861 198 with 15 pulses, 10 587 of them with the buffer at 2 or less. Every plan that passes clicks 15 to 19 times: the story's “咔哒连跳十余下”.
- **Wrong answers**: board 3 in beat 0 → 「第 0 拍：三号板还在从灯板改写成充电板，五号电池这时接不上。」; B6 at once with 4 → 「第 1 拍：设计费电池空得太久，头两口每口只能给 1 格。」; 2 + 2 on one board → 「…一号板一拍里接了两节电池，换挡要歇 1 格，合计 5 格，超过了 4 格。」; 4 of 3 → 「第 0 拍：来电 3 格，缓冲里有 0 格，三块板却要 4 格。不够分，电压塌了。」; a board idle in the peak → 「第 2 拍：还有 6 格没人要，缓冲只装得下 4 格，撑爆了。」; too much for one → 「第 6 拍：一号电池充过头了，它只装得下 10 格。」; one short → 「雷暴过去了，三号电池只有 9 格，没有充满 10 格。」; 21 small pulses → 「保护闸跳了 21 下。闸老了，一场雷暴最多经得起 19 下。」
- **Hints** ① 先算每节还差几格，再看每拍来电几格。来得多的第 2、3 拍，缓冲只能替你留 4 格，三块板都得忙起来。 ② 一下最宽 4 格，少跳几下，就得每一下都开宽。一块板一拍只接一节才开得到 4 格。设计费电池头两口只能各给 1 格，越早喂完这两口，后面越宽裕。 ③ 最少十五下：B6 开 1、1、4、4，在第 1、2、3、6 拍；B5 的两个 4 在第 4、5 拍；第 2、3 拍另两块板也全开 4 格。第 0 拍只来 3 格，哪节电池正好用得上一个 3？ ④ B2 缺 7 格。第 0 拍先给它 3 格，第 3 拍补 4 格。中间两拍留给同一块板上的 B1，正好各充 4 格。 ⑤ 第 2、3 拍让 B3 各吃 4 格，它只差 1 格。第 5 拍先给 B4 充 4 格。剩下那一点，可以放在第 6 拍一起补。 ⑥ 照下表从第 0 拍填到第 7 拍。第 6 拍给 B3、B4、B6 分别补 1、2、4 格。第 7 拍全关，六节都正好充满。
  ④ B2 缺 7 格。第 0 拍先给它 3 格，第 3 拍补 4 格。中间两拍留给同一块板上的 B1，正好各充 4 格。
  ⑤ 第 2、3 拍让 B3 各吃 4 格，它只差 1 格。第 5 拍先给 B4 充 4 格。剩下那一点，可以放在第 6 拍一起补。
  ⑥ 照下表从第 0 拍填到第 7 拍。第 6 拍给 B3、B4、B6 分别补 1、2、4 格。第 7 拍全关，六节都正好充满。
- **Bubbles** `brush` / `work:pulse` 先选脉宽，再点表里的一拍：那一拍就给那节电池充这么多。同样的宽度再点一次，收回。 · `board:P1` / `next` 一块板带两节电池。一拍只接一节，最宽 4 格；两节都接，换挡要歇 1 格。 · `buffer` / `next` 来电没用完，先进缓冲，最多存 4 格。不够用，电压就塌；存不下，缓冲就爆。 · `cell:5:1` / `next` 设计费电池从没充过电，头两口每口只能给 1 格。

## 5. The live text

The 网表 panel (「配置」) shows the configuration as rows; it can be typed, `parse` refuses a row with its number and a sentence (`fpga.parse.*`).

    S1 = C   # 离 Y 最近            [白天]                                              G2  DELAY = 0  OPEN = 00 10 00                           [P1]
    S2 = B                          K2 = 0110 ( T1 , T0 )  # 异或                        G3  DELAY = 2  OPEN = 00 01 10                           B1 = 0 4 4 0 0 0 0 0   # 还差 8 格
    INIT 表决器 = 0000 0001 …       [夜里] / K1 = 不变 / K3 = 1001 ( RX , K2 ) / TX = K4

Rows left out keep what the level starts with; full-width `＝ （ ） ，` are read as well.

## 6. True to the real thing, and where it is simplified

- A look-up table is a 16-bit memory and a tree of selectors (XC2064, 1985). Real chips fix which pin drives which layer and swap the *signals* on the pins, rewriting the table to suit; seen from outside that is what fpga-1 does. That pins of one table differ in speed is true. That a chip with known bad cells is used for a design that does not mind them is a later practice; in the story these are leftovers of a store room.
- The comparator compares with a fixed 10, not two numbers.
- fpga-2: rewriting only what differs while the neighbours run on is what the AT6000 could do (the level's 历史档案). A cell with a table of two inputs is close to that chip's small cells. The time is stretched: really it is micro- to milliseconds, here 1.4 s a slice for the story's 4.2 s. XOR with two counter bits is a toy cipher.
- fpga-3: strokes of 12 ns are far too short (lightning takes microseconds); the scale is the chip's, so that lines, pins and windows matter. The optional input delay of the XC4000E is one step; finer ones came with later families. A gate that opens later than it is told and closes at once is the simplest dead time.
- fpga-4: energy in whole units per beat instead of currents; one switch per board, so a change of battery costs a quarter of the beat; a deeply empty cell gets small sips first (trickle charge) for two pulses instead of until a voltage is reached; losses are left out.

## 7. Build plan

| Piece | Size | Notes |
|---|---|---|
| `fabric-view.js`, type `table` | ~200 lines | tree in SVG, cells and lines as buttons |
| `fabric-view.js`, type `slices` | ~260 lines | SVG overview, strip, picker sheet, clock of the live beat |
| `storm-view.js`, type `gates` | ~200 lines | columns as buttons, windows and strokes in SVG |
| `storm-view.js`, type `boards` | ~170 lines | grid of buttons, live sums |
| two style sheets | ~90 lines each | |
| four sheets for 任务 | ~80 lines | in the view files |
| page test | ~120 lines | each level: reference by taps → three stars, one wrong answer, phone and desktop |

The two views have nothing in common with each other and can be built at the same time. Order inside a view: static drawing from `look()`, taps, `target()`, `play()`, sheet.

For whoever puts it into the game:
- The tier has to be registered in `text/story.zh-CN.json`. It is in the tree of the frame, not in this one: here `src/levels.js` throws on tier `fpga`, which is why `check.js` loads the level files directly. With the frame all four levels load, run and read back (tried in a copy).
- The brief of fpga-1 (§4.1) goes into that file; then `node tools/i18n.js export`.
- `tests/hints-steps.test.js` (line 61, `lv.solution.wires`) and about eleven tests of `tests/levels.test.js` (required fields, 2^n rows, circuits, palette, net list, targets, 「」 words) take every level for a board. They have to skip `mode: 'stage'`; for the 「」 rule a word counts as an interface word when it is a string of the tier (`check.js` does it that way). The counts of levels in `textpack.test.js` change with every tier.
- `par.speed` is 0 on fpga-2. The frame compares with `!= null`, so 0 is shown and counted; keep it so.
- The level files carry `also` (other answers with their stars) and `wrong` (with `says`, the key of the sentence): data for tests, the page does not use them.

## 8. Decisions

- **No free routing with a mouse.** Pickers for the two inputs of a slice say the same as switches on a grid, are two taps on a phone, and leave the tables readable.
- **The counter is not part of the puzzle**, only part of the picture: it must visibly go on blinking through the reload. That is the tier's 历史档案.
- **fpga-2 counts the patch, not the parts.** Slices and seconds are the same for all answers, so the stars look at how alike day and night are.
- **fpga-3 shows faults of the chosen stroke at once, fpga-4 its sums at once.** The run is for all ten strokes and for the whole storm. Guessing by running again and again would teach nothing.
- **fpga-4 has numbers, no waveforms.** The voltage engine of tier 6 could do it, but thirty beats of switching are neither quick to compute on a phone nor readable at 376 px.
- **No extra level.** The step from fpga-2 to fpga-3 (a table as a pattern in time) is made by the picture itself: rows are beats.

Open, with what I would do: the first stroke that is shown in fpga-3 is 近雷 at 9 ns (the hardest); if players get lost, begin with 远雷. If fpga-2 proves too hard, raise the par of the patch to 8, never the 5 seconds: the story's 4.2 s hangs on them.
