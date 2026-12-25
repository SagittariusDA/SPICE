# v2.1 design: tier 11 「多核与存储层次」 (mc-1 … mc-4)

Status: ready to build. The engine, the four level files and the strings on this branch are the ones that ship; the view is
still to be written (§3, §6). `node tools/design-v21/check.js` proves every number below (12 s; `--fast` 3 s).
English for the engineering parts, Chinese for what the player reads.

| File | What | State |
|---|---|---|
| `src/stages/lanes-engine.js` | the stage `lanes`: rules, judge, text, and the description of the picture | done |
| `src/levels/mc-1.js` … `mc-4.js` | the levels | done |
| `src/i18n/zh-CN/mc.js` | every string of the tier (`mc.*`), 说明 and tab names included | done |
| `tools/design-v21/check.js` | the proof | done |
| `src/stages/lanes-view.js`, `src/styles/stage-lanes.css` | the painter | to build, §3 |
| `tests/mc.test.js`, `tests/steps/mc.js`, `tests/e2e-mc.js` | tests of the game | to build, §6 |

## 0. The tier in one table

| # | Level | The player decides | ★ | ★★ 不超过 | ★★★ 不超过 | Start |
|---|---|---|---|---|---|---|
| 1 | mc-1 别等锅刷完才切菜 (guided) | three latches, two bypasses, the order of eight instructions | all numbers right in ≤ 12 beats | 4 parts | 11 beats | 32 beats |
| 2 | mc-2 常用工具放手边 | the job of each of six address bits, in two caches, and the ways | right pages, ≥ 90 % without the warehouse | 6 comparators | 167 beats | no bit has a job |
| 3 | mc-3 卖光了记得喊一声 | a table of 3 states × 4 events: what is called out, what the note becomes | no old number in any order of events, today in ≤ 115 beats | 6 rules | 88 beats | writes the ledger, calls nobody |
| 4 | mc-4 全城点亮 (boss) | which of six nodes counts each of twenty blocks, whom the bus asks first | the whole map in under 40 s | 15 calls | 35 s | every block to the nearest node: 48 s |

One idea per level: overlap, a small store at hand, calling out a change, and all three together with an arbiter. Nothing is
unlocked (`unlocks: null`): the tier builds machines, not parts for the 零件栏. The tier needs no extra level.

## 1. Idea

All four machines are the same picture: **who does what at which beat**. A lane is an instruction, a cache, a note-keeper or a
node; time runs along it. So one stage kind, `lanes`, is enough, and the player reads the same chart in four levels: gaps
are waste, a red cell is a wrong number, an arrow is a number handed over. What the player changes stands above the chart as
chips to tap, and the chart follows at once. There is no blind trying: the chart shows today's tape or trace while editing;
the run then tries what the player does not see (253 other tapes, every order of events) and brings back the case that fails.

What the owner's script says of the levels, and why it is true:

| The script | In the level |
|---|---|
| mc-1 同时开工；旁路转发让下一条命令直接接过上一条刚算出的数 | the latches let four instructions overlap; the wires 写回→执行 and 写回→译码 hand a number on before it is in the cabinet |
| mc-1 非得把一块板的报告归档完才摸下一块板 | the given program reads, doubles and reports board 1, then board 2, one instruction at a time |
| mc-1 吞吐量翻了快三倍，没撞出一笔假账 | 32 → 11 beats (2.9×), or 12 (2.7×), no old number on any of the 256 tapes |
| mc-2 一排同或门逐位比对，全对上才亮灯 | each bit with the job 对暗号 is one comparator per way; a hit is all of them equal |
| mc-2 频率表和电池清单放手边；命中率飙到九成以上 | 48 of the 56 pages asked for are these two; passing needs ≥ 90 % |
| mc-3 发完了最后三节，仓库盯着旧缓存 | the first number is 3; the start fails with exactly that order: 仓库 reads 3, 电池铺 changes it to 0, 仓库 reads its own note, 3 |
| mc-3 六个节点的库存瞬间对得分毫不差 | the judge tries every order of events for 2, 3 and 6 nodes |
| mc-3 历史档案: 只要还独占，再改就不用喊了 | the state 独占 of the reference does this, and it is what ★★★ needs |
| mc-4 六处节点并网，总线仲裁与分布式调度 | the map is the scheduling, the list 总线先问谁 is the arbiter |
| mc-4 单板要算三天三夜，不到四十秒吐出全图 | passing is < 40 s; one board alone cannot hold the map (at most 6 blocks), said in 说明 |

**题面 adaptations: none.** Every `client`, `brief`, dialogue and `fact` stays word for word.

## 2. The stage `lanes`: engine

`src/stages/lanes-engine.js`, pure, no DOM. `level.machine` picks the rules: `pipe`, `cache`, `share`, `crew`; the machine's data
is in the level under the same name (`level.pipe`, …). It has the contract's functions (`empty judge text parse stars reached`) and
three more, which the view reaches by `SPICE.Stage.engineOf(level)`:

    show(level, work, { pick, beat, run }) → { desk, chart, strip, gauge }      the picture, §3.1
    act(level, work, act)                  → new tidy work                       a tap on something that has `act`
    sheet(level, work, run | null)         → { head: [查什么, 要求, 实际], rows: [{ ok: true|false|null, cells: [3] }] }

`judge` returns beside the contract's fields what the picture needs to replay a failure: mc-1 `tape` (the pair that failed), mc-3
`story: { events, nodes }` (the shortest order that fails). Any old or odd saved work is tidied first; no function throws on it.
A verdict takes ≤ 9 ms here, one picture ≤ 1 ms.

| Level | `work` |
|---|---|
| mc-1 | `{ cut: [0\|1 ×3], by: [写回→执行, 写回→译码], order: [0 … 7, −1 … −4 = 等一拍] }` |
| mc-2 | `{ L1: { roles: 'itttto', ways: 1\|2\|4 }, L2: … }`, roles from A5 to A0: `t` 对暗号, `i` 挑行, `o` 挑格, `-` 不看 |
| mc-3 | `{ I: { read, write, get, inv }, S: …, M: … }`, each `{ say: ''\|'get'\|'inv'\|'wb'\|'inv wb', to: 'I'\|'S'\|'M' }` |
| mc-4 | `{ map: [20 × node 0…5], ask: [the six nodes], turn: false\|true }` |

## 3. The view: `lanes-view.js`

The view paints descriptions and **knows no rule of any machine**. It holds `ui = { pick, beat, run }` (all null at first) and paints
`E.show(level, api.get(), ui)` after every change. `level.machine` goes to `data-machine` on the root, for the sizes in the css only.

### 3.1 Shapes

    desk   [{ id, title, heads?: [text], cols, join?, rows: [{ id?, head?, sub?, tone?, chips: [Chip | null] }] }]
    Chip   { id, text, sub?, tone?, on?, lit?, lock?, wide?, dot?, mark?: 'ok'|'bad'|'say'|null,  act? or pick? }
    chart  { id: 'chart', by: 'lane'|'beat', axis?: 'edge', unit, to, limit|null, title, beat?,
             lanes: [{ id, name, sub, tone, pick?, on? }],
             bars:  [{ lane, at, len, kind: 'span'|'dot'|'gap', text, short?, val?, tone, hollow?, mark? }],
             links: [{ from: [lane, beat], to: [lane, beat], tone: 'hand'|'bad'|'wait' }] }
    strip  { id: 'strip', title, say, rows: [[{ id, text, sub?, tone?, on?, off?, act? or pick? }]] }
    gauge  [{ text, tone? }]                                                     tones: a…f, ok, bad, warn, idle, dim, ''

| Field | Painted as |
|---|---|
| `on` | filled with 16 % of its tone, border in the tone; off: border `--line-2`, text `--muted` |
| `lit` | brighter border and glow: this chip works at the beat looked at |
| `lock` | no button, a small lock or a double border: the node's own block |
| `dot` | a 6 px dot in a corner: this block must be called out |
| `mark` | `ok` a green, `bad` a red frame, `say` a ring that pulses once (this block is on the bus) |
| `join` (group) | neighbours of one tone are drawn as one area: no gap and no border between them, a 2 px line where the tone changes |
| `wide` | takes the room that is left in its row |
| bar `span`, `hollow`, `gap`, `dot` | filled bar, outlined bar, dashed and muted (waiting), small disc with its text beside or in it |
| `val` | a number after the text (mc-1: what 执行 has just made), only when there is room |
| bar text | `text` if it fits, else `short`, else nothing; never cut off |
| `limit` | an amber dashed line at that beat; beyond it the ground is faintly red |
| `axis` | default: a column is a beat, numbered from 1 in its middle; `edge`: 0, 5, 10 … stand on the lines (seconds, mc-4) |
| links | 1.5 px arrow in the column: `hand` cyan, `bad` red and dashed, `wait` muted and dashed |

Colours: a `--cyan`, b `--amber`, c `--magenta`, d `#6fdca0`, e `#a99bff`, f `#dfe8fb`, ok `--good`, bad `--bad`, warn `--warn`, idle
`#7f93b8`, dim `--muted` at 60 %. Names or numbers stand beside every colour that matters. Digits and code in `--font-mono`.

### 3.2 What the player can do

| Tap or click | The view |
|---|---|
| a chip or option with `act` | `api.set(E.act(level, api.get(), act))`, `api.sound('place')`; `ui.pick` stays. An act that changes nothing: no sound |
| a chip or option with `pick` | `ui.pick = pick`; the same one again → null, but a `brush:` stays. `api.sound('click')` |
| the chart, `by: 'lane'` | the lane under the finger has a `pick` → `ui.pick = it`; pressing and sliding moves the pick from lane to lane |
| the chart, `by: 'beat'` | `ui.beat = the column`; sliding scrubs; a tap on the chosen column → null; `ui.pick = null` unless it is a `brush:` |
| ◀ ▶ in the chart's head (only `by: 'beat'`) | one column back or on (null → the first or the last), 44 × 44 px |
| an option with `off` | disabled, 38 % |

Chips, options and the two step buttons are `<button>`s (Tab, Enter); with the chart in focus ← → do what ◀ ▶ do. Lanes are the
only targets lower than 44 px (18 to 40 px): a wrong lane costs nothing, because a pick changes no work, and sliding corrects it.
No drag is needed anywhere. `merge`: mc-1 `up`/`down` pass `{ merge: 'order' }`, so a line moved four places is one 撤销.

### 3.3 States

1. **Editing**: today's tape, trace or day; wrong cells are red while the player works. The strip says what to do, or what the
   picked thing does.
2. **Looking** (`ui.beat` set, or a lane picked): the chips that work at that beat are `lit`; the strip tells that step in one sentence.
3. **Running**: §3.4.
4. **After a run that failed**: `ui.run` stays until the work changes, so the picture is the tape or the order of events that
   failed. For `by: 'beat'` also `ui.beat = run.at` if it is less than `chart.to`: the strip tells the step that went wrong.
5. **After a run that passed**: the frame's result card; under it the full picture.

`update(work)`: if the work is another one, `ui.run = null`; clamp `ui.beat`; paint. Any `update` or `destroy` ends a running animation.
`resize()`: measure and paint. `target(name)`: the element with that `data-id` (`chart` is the plot, `strip` the whole strip).

### 3.4 The run

`play(result, ms)`: `run = result.stage`, `ui.run = run`, `ui.beat = null`, `d = show(…)`, `end = run.passed || run.at == null ? d.chart.to : min(run.at, d.chart.to)`.
A cursor (a band of one column, cyan at 14 %) goes from 0 to `end` in 0.85 · ms; at each new beat, but at most 30 times, the view
paints `show(level, work, { pick, beat: k, run })`: the stations take in the instructions, the caches compare, the rules that fire
light up, the blocks fill the map. Bars after the cursor stand at 25 %. At the end:

- **failed**: the cursor stops at the bad beat and turns red, the bar with `mark: 'bad'` flashes twice. Too slow: it stops at the limit line.
- **passed**: all bars full, the gauge glows once in `--good`.

`ms` < 60 or `prefers-reduced-motion`: the end state at once. mc-4's cursor passes all seven lanes together, so the player sees the bus busy
without a gap while six nodes count: that is the picture of the tier.

### 3.5 Layout

Desk, chart, strip from top to bottom, on both devices. The chart takes the height that is left. **Phone, 376 × 440**, 2 px at the
sides, text 12 px or more; `check.js` measures every word against these widths and heights ("the words fit the phone"):

| | Desk | Chart's head | Lanes | Strip |
|---|---|---|---|---|
| mc-1 | 7 columns, 4 × 56 and 3 × 44 wide, 46 high; two bypasses 183 × 44 | 20 (title and gauge in one line) | name 100 wide; 8 × 27 (12 × 18 with four waits); axis 14 | say 2 lines, 4 buttons 88 × 44 |
| mc-2 | lead 64, 7 columns 42 + 2; heads 16, 4 rows × 18, 2 rows × 46 | 44 (title over gauge, ◀ ▶) | name 118; 3 × 40 | say 2 lines, 4 brushes 88 × 44 |
| mc-3 | lead 40, 4 columns 80; heads 18, 3 rows × 46 | 44 | name 40; 7 × 23 (a failing order mostly has 3 lanes: × 40) | say 1 line, up to 4 + 3 options 50 × 44 in one line, two-line text allowed |
| mc-4 | 5 columns 72, 4 rows × 44; six names 46 × 44 and the switch 80 × 44 | 20 | name 90; 7 × 15; axis 14 | say 1 line, 6 brushes 59 × 44 |

    mc-1, phone                                      mc-3, phone
    [取指]|隔板|[译码]|隔板|[执行]|隔板|[写回]              自己要念 自己要改 听见要数 听见作废
    [递给后一条 写回→执行][递给隔一条 写回→译码]           空白  喊要数   喊作废   不理     不理
    纸带 3、5 → 报出 6、10     零件 4 · 11 拍                    →抄本    →独占    →空白    →空白
    IN R0      板1 |取|译|执|写|                           抄本  …
    IN R2      板2 |  |取|译|执|写|                        独占  …
    MOV R1,R0  板1 |     |取|译|执|写|                     今天的流水，开头库存 3 节              ◀ ▶
    …                                                     规矩 6 条 · 88 拍 · 没念旧数
    MOV R3,R2：R2 从锅边直接接过来，没绕柜子。               电池铺 |3| | ■0 …
    [往前] [往后] [先等一拍] [不等了]                        总账   | |  |  …
                                                          [喊什么 ×4 | 变成什么 ×3]

Nothing jumps: the strip keeps the height of its fullest state (mc-3 with no cell picked shows the sentence only, the room stays).
Group titles (`desk[].title`, `strip.title`) are shown on the desktop and are `aria-label`s on the phone.

**Desktop, about 900 × 700**: the same order, 8 px gaps, group titles 13 px. Stations 140 × 60 with gaps 84 × 60; mc-2 rows 26 and 52, lead 150,
columns 90; mc-3 rows 60, lead 80, columns 190, its options in two rows; mc-4 blocks 100 × 56, centred. Lanes at most 48 high, names 150 wide,
bar text 13 to 14 px, buttons 44 high and at most 150 wide.

`sheet(host, level, api)`: a table with `E.sheet(level, work, result && result.stage)`: its head, then a row each with ✓, ✗ or nothing (not run yet).

## 4. The levels

### 4.1 mc-1 别等锅刷完才切菜 (machine `pipe`, guided)

Two boards of the shop. Tier 8's machine reads each reading, doubles it and reports it:

    IN R0 / MOV R1,R0 / ADD R1,R0 / OUT R1        IN R2 / MOV R3,R2 / ADD R3,R2 / OUT R3

- Four stations, one beat each. Stations with no latch between them are one room: one instruction at a time.
- 译码 looks into the cabinet; a number that is being written is there one beat later. 「递给后一条」 (写回→执行) helps the next instruction,
  「递给隔一条」 (写回→译码) the one after it. What yesterday left in the cabinet (9, 4, 1, 12) is what comes out too early.
- 「先等一拍」 puts a bubble in (at most four). Size: latches and bypasses. Speed: beats.
- Tests: tapes [3,5] → [6,10], [7,2] → [14,4], [1,6] → [2,12]; the judge tries the other 253 pairs too.

目标 「八条指令 12 拍以内念完（原来要 32 拍），两块板报出来的数一个都不能错。」

**Reference**: three latches, 「递给隔一条」, order `IN R0 · IN R2 · MOV R1 · MOV R3 · ADD R1 · ADD R3 · OUT R1 · OUT R3`: 4 parts, 11 beats.
**Par 4 / 11.** Fewer than three latches is always too slow (≥ 18 beats). Eight instructions through four stations need 11 beats. With no
bypass no order works within 12 beats, a wait at any place included, so 3 + 1 is the least. Of all orders without waiting, 40 work with both bypasses, 4 with the
first alone, 2 with the second alone.

| Build | Result |
|---|---|
| all latches, both bypasses, order as given (what the bubbles lead to) | 5 parts, 11 beats: ★ |
| one bypass, a line moved and one wait, e.g. IN R0 · MOV R1 · IN R2 · 等 · ADD R1 · OUT R1 · MOV R3 … with 「递给后一条」 | 4 parts, 12 beats: ★★ |
| one bypass and a whole new order | ★★★ |

| Wrong build | What the game says |
|---|---|
| the start | 数都对，可念完要 32 拍，得在 12 拍以内。 |
| one latch only | 数都对，可念完要 25 拍，得在 12 拍以内。 |
| all latches, no bypass; or 「递给隔一条」 only | 第 4 拍，MOV R1,R0 要的 R0 还没进柜子，拿到旧数 9；IN R0 刚算出来的是 3。 |
| 「递给后一条」 only, order as given | 第 4 拍，ADD R1,R0 要的 R0 还没进柜子，拿到旧数 9；IN R0 刚算出来的是 3。 |
| OUT before ADD | 先后排错了：纸带 3、5 该报 6、10，照这个先后一条一条念也只会报 3、10。 |
| no bypass, all four waits | 第 10 拍，OUT R1 要的 R1 还没进柜子，拿到旧数 3；ADD R1,R0 刚算出来的是 6。 |

提示
1. 「数要到写回那一拍过完才放进柜子。紧跟着的那条、隔一条的那条，去柜子里拿都太早，得有人从锅边递过来。」
2. 「先后不动，两根旁路都接上，数就全对了，只是多用一个零件。想省一根，就别让任何一条指令碰上它管的那种间隔：动一动先后，不行再等一拍。」
3. 「两块板互不相干，不必修完一块再摸下一块。只留「递给隔一条」，就不能有哪条指令等着它前一条刚算的数。两块板的指令该怎么排？」 (leaves the interleaving)

Bubbles (target → goes on when)
1. chart → 下一步 「一行是一条指令，从前往后是一拍一拍。现在一条走完四道工序，下一条才进门，要 32 拍。」
2. `cut:0` → placed 「在取指和译码之间放一块隔板：前一条去译码，后一条就能来取指。」
3. `cut:1` → all three 「另外两道缝也放上，四道工序各干各的。」
4. `row:1` → 下一步 「只要 11 拍了，可变红的那几条拿错了数：MOV R1,R0 去柜子里拿 R0，R0 还在锅里。」
5. `by:0` → placed 「接上「递给后一条」：写回手里的数，顺手递给正在执行的那条。」
6. `row:2` → 下一步 「每块板还剩一条是红的。点一下这条，看它差谁的数。」
7. run → run 「怎么补由你定：再接一根旁路，等一拍，或者挪先后。没有红格了就点「运行测试」。」

Simplified: no jumps, so nothing is thrown away (said in 说明); every station takes one beat; no write-through cabinet.

### 4.2 mc-2 常用工具放手边 (machine `cache`)

- Pages have six bits, A5 … A0. 频率表 4–7, 电池清单 36–39, 值班表 52–55: A3 and A2 are the same in all three, A5 and A4 tell them apart,
  A1 and A0 are the page in the table. The desk shows exactly this.
- 手边 (L1) has 4 cells, 1 beat; 柜台 (L2) 16 cells, 4 beats; 仓库 20 beats. Each bit gets a job per cache: 对暗号 (one 同或门 per way),
  挑行, 挑格 (only from A0 upwards without a gap: a line holds neighbours; the engine takes the lower bits along) or 不看.
- Ways 1, 2 or 4, the longest unused leaves first. Cells = 2^(挑行+挑格) × ways. A bit nobody looks at makes two pages the same page.
- The day, 56 pages: four customers in four rounds, each round in another order: frequency, battery, frequency again; after each round two names
  of the duty list. Size: comparators. Speed: beats.

目标 「给两级缓存派好页码的每一位：拿到的页都对，九成以上不用跑仓库。」

**Reference**: L1 `itttto`, L2 `iittoo`, one way each: 6 comparators, 94.6 % (three trips), 167 beats. **Par 6 / 167.** Of the 7296 pairs of caches 152
pass. Four cells at hand leave four bits to compare and sixteen at the counter two, so 6 is the least; 21 pairs have that, with 167, 200, 209, 218, 221,
224 … beats. 167 is also the fastest of all pairs, so ★★★ asks for the best near cache and nothing hidden.

| Build | Result |
|---|---|
| counter as in hint 2, the near cache as in the book (`ttttoo`) | 6 / 224: ★★ |
| the counter with two ways and one line bit | 10 / 167: ★ |
| four single pages at hand, any page anywhere (`tttttt`, 4 ways) | 26 / 218: ★ |

| Wrong build | What the game says |
|---|---|
| the start; or L1 without A5 | 第 2 次要电池第 36 页，手边却递来了频率第 4 页：有几位没人对暗号，认错了页。 |
| the counter without A3 (today nothing goes wrong) | 柜台的 A3 还没派活：第 4 页和第 12 页会被当成同一页。 |
| L1 `iittto` | 手边只有 4 格，这样分要占 8 格。 |
| L2 `iittoo` with 2 ways | 柜台只有 16 格，这样分要占 32 格。 |
| both as in the book: low bits the cell, the next ones the line (`ttttoo`, `ttiioo`) | 页都对，可 56 次里有 40 次跑了仓库：只有 28.5 % 不用跑，要到 90 %。 |
| the counter `tttioo` with 2 ways | 页都对，可 56 次里有 9 次跑了仓库：只有 83.9 % 不用跑，要到 90 %。 |

提示
1. 「每一位都得有活：不是对暗号，就是挑行、挑格。漏了哪一位，只差这一位的两页就会被认成同一页。」
2. 「三张表的 A3、A2 一模一样，拿它们挑行，三张表就挤进同一行，你进我出。柜台可以用分得开三张表的 A5、A4 挑行，A1、A0 挑格，余下的对暗号。」
3. 「手边只有 4 格。办一位客人要翻频率、电池、再翻频率，接着常要紧挨着的那一页。别让频率和电池挤一行，这 4 格该分几行、一行几格？」 (leaves L1)

Bubbles
1. `pages` → 下一步 「三张表的页码都写成六位。哪几位三张表都一样，哪几位分得开它们？」
2. `strip` → a bit has a job 「先选一样活，再点手边或柜台的一位。对暗号的一位要用一个同或门。」
3. chart → 下一步 「一列是一次要页，画在找到它的那一层。点一列，看那一次是怎么找的。」

Simplified: reading only; a page found far away is copied into every nearer cache; six bits instead of thirty-two.

### 4.3 mc-3 卖光了记得喊一声 (machine `share`)

- One number, a ledger, six nodes, each with a note that is 空白 (I), 抄本 (S) or 独占 (M). A rule says what is called out and what the note becomes, for:
  自己要念, 自己要改, 听见要数, 听见作废. Calls: 喊要数 (brings the ledger's number), 喊作废, 记总账; who hears 要数 may 记总账 first.
- The judge walks through **every order of events** for 2, 3 and 6 nodes (under a thousand situations, because nodes are alike) and looks for a
  read of an old number; then it runs the day: 24 events, first number 3. The shortest order that fails is told with names and numbers.
- Costs in beats: own note 1, 要数 4, 记总账 4, 作废 1. Size: rules that do something. Speed: beats of the day.

目标 「填好规矩表：六处不管谁先谁后，都不许念到旧数；今天的流水 115 拍以内跑完。」

**Reference** (the protocol MSI): 空白·要念 → 喊要数，抄本; 空白·要改 → 喊作废，独占; 抄本·要改 → 喊作废，独占; 抄本·听见作废 → 空白; 独占·听见要数 → 记总账，抄本;
独占·听见作废 → 空白. 6 rules, 88 beats. **Par 6 / 88.** Right tables with 2 … 6 rules: 2, 1, 156, 1004, 10124; within 115 beats: 0, 0, 8, 12, 732; with
88 beats or less: 16, all with 6 rules, and each of them has a state in which a change needs no call. So four rules are enough to pass; the two more buy 独占.

| Build | Result |
|---|---|
| every change into the ledger and called out | 4 rules, 113 beats: ★★ |
| only the one who changed keeps a note | 4 rules: ★★ |

| Wrong build | What the game says (after replaying the order) |
|---|---|
| the start; or 作废 is called but not heard | 换个先后就出错：电池铺改成了 0，仓库念自己的小抄本，还是 3。 |
| 独占 does not write the ledger when somebody asks | 换个先后就出错：电池铺改成了 0，仓库去总账要数，拿到的还是 3。 |
| … writes it, but stays 独占 | 换个先后就出错：电池铺改成了 5，仓库念自己的小抄本，还是 0。 |
| 独占 does not mind 作废 | 换个先后就出错：仓库改成了 5，电池铺念自己的小抄本，还是 0。 |
| 空白 reads without asking | 电池铺念自己的小抄本，可上头是空白的，什么也没有。 |
| no notes at all | 怎么排都不会念到旧数，可今天的流水跑了 120 拍，得在 115 拍以内。 |

提示
1. 「改数的喊「作废」，听见的把自己那份变成「空白」，下回要念就得重新去要。喊了没人理，等于没喊。」
2. 「「抄本」上改、「空白」上改，都得喊。改一回记一回总账，也不会出错，只是记总账一趟要 4 拍，改得越勤越吃亏。」
3. 「喊过「作废」，手里就是独一份：记成「独占」，接着改谁也不用惊动。可总账从这时起就是旧的，有人要数，独占的那位该怎么办？」 (leaves 独占·听见要数)

Bubbles
1. `rules` → 下一步 「一格是一条规矩：小抄本是什么样、碰上什么事，就喊什么、变成什么。」
2. chart → 下一步 「这是今天的流水，红的是有人念到了旧数。点那一列看看怎么回事。」
3. run → 下一步 「「运行测试」不光跑今天的流水，还会试遍所有先后，专挑会出错的那一种。」

Simplified (said in 说明): one event at a time on the bus, one number per note, no note is ever thrown out for lack of room.

### 4.4 mc-4 全城点亮 (machine `crew`, boss)

- Twenty blocks, 5 × 4, with the seconds to count them; six are the nodes' own and stay theirs:

      A4  8  3  3 B2        A 电池铺  B 仓库  C 地下室
       5  3  6  5  4        D 修理铺  E 急诊间  F 俱乐部
       8 C4  9 E3  8
      D2  3  8  7 F3

- A node counts its blocks one after the other, those beside a foreign block first; each of these it calls out once on the bus (2 s, one voice at a
  time, all hear it); when it has counted all of its own and heard every foreign neighbour, it joins its blocks, 1 s each. At most 6 blocks a node.
- The arbiter: when several want to speak, the bus asks down the list. A tap moves a name one place forward (the first goes to the end); the switch
  每次从头问 / 接着往下问 is fixed priority or round robin. Size: calls. Speed: seconds.

目标 「把二十个街区分给六处一起算，排好总线先问谁，不到 40 秒吐出全图。」

**Reference**: `AABBB AACBB ACCEB DEEEF`, asked 电池铺 仓库 地下室 修理铺 俱乐部 急诊间, every time from the start: 15 calls, 33 s.
**Par 15 / 35.** A call costs 2 s of the one bus, so fewer borders are faster: the best times found with 14 … 20 calls are 34, 33, 35, 37, 39, 41, 43 s. 33 s is
the best that a long search finds (no proof), so ★★★ has two seconds of room: 585 maps found that reach it.

| Build | Result |
|---|---|
| the same map, the list untouched | 15 calls, 38 s: ★★ (仓库 waits for 俱乐部; one tap on 俱乐部 makes it 33) |
| the same map, 接着往下问 | 34 s: ★★★ |
| `AABBB AACBB ACCEF DDFFF`, the list untouched | 33 s: ★★★ |
| `AABBB AACBB ACCEF DDDEF` | 16 calls, 37 s: ★ |

Not too hard, not blind: of 616 connected maps with ≤ 15 calls 66 % pass with the list as it is, 39 have ★★★ at once and 105 after one or two taps on
the arbiter. A player who only swaps blocks at random and keeps what is faster passes after about 23 runs.

| Wrong build | What the game says |
|---|---|
| the start: every block to the nearest node | 地下室分到 7 格，小抄本只装得下 6 格。 |
| the same, one block given to 修理铺 | 全图要 44 秒，没赶在 40 秒之前：最后拼完的是地下室，光自己算就算到第 38 秒。 |
| 电池铺 has too much work | 全图要 40 秒，没赶在 40 秒之前：最后拼完的是电池铺，光自己算就算到第 34 秒。 |
| areas cut to pieces | 全图要 46 秒，没赶在 40 秒之前：最后拼完的是修理铺，它等俱乐部喊数，等到第 43 秒。 |

提示
1. 「挨着别家的街区都得在总线上喊一声，一声 2 秒，一次只能一处喊。各处的地盘连成一团，要喊的就少。」
2. 「街区不必平分：碰上要算很久的，就少拿几格，只算自己那一格也行。每格最后还要拼 1 秒，一处最多 6 格。」
3. 「看最后拼完的那一处：自己的早就算完了，它在干等谁喊数？总有一处要最后喊，让谁最后喊才最不耽误大家？」 (leaves the arbiter)

Bubbles
1. `map` → a block given 「一格是一个街区，数字是要算几秒。先选一处，再点街区，就归它算。写着名字的是各家自己的街区。」
2. chart → 下一步 「挨着别家的街区，算完要在总线上喊一声。听齐了，才能把自己的街区拼起来。」
3. `ask` → 下一步 「几处同时要喊，总线就按这个先后问。点一下名字，它往前挪一位；点头一个，它排到最后。」

Simplified: every block is counted once, neighbours' numbers are needed only for joining; the sum of all blocks is 98 s, so "三天三夜" for one board is
explained by its small store (说明 5), not simulated.

## 5. The live text

Always shown, typing optional, `parse(text(work))` is the work again (checked for hundreds of random works), each kind of mistake has its line and message.

    mc-1  .latch  IF/ID ID/EX EX/WB        mc-2  L1: block                          mc-3  transition(M, OtherGet, S)  { writeback; }
          .bypass WB->ID                           WAYS <= 1;                       mc-4  row 1: shop    shop    depot   depot   depot
                                                   LINE <= A5;                            …
          IN R0                                    CELL <= A0;                            arbiter fixed: shop > depot > base > repair > club > clinic
          NOP          (等一拍)                    HIT  <= VALID and (A4 xnor T4) and …;
                                                 end block;

Tabs on the phone: 时间图 / 文字. 说明 has a section of five sentences (`mc.manual.1 … 5`).

## 6. Build plan

Do not merge this branch: its base is old. Take the files: `git checkout v21-design -- src/stages/lanes-engine.js src/levels/mc-1.js src/levels/mc-2.js
src/levels/mc-3.js src/levels/mc-4.js src/i18n/zh-CN/mc.js tools/design-v21/check.js docs/DESIGN-v21-mc.md`. In a scratch copy of the frame's commit they load, get their story, give
three stars through `SPICE.runLevel` for every reference, and `node build.js` builds.

| Piece | Lines | Notes |
|---|---|---|
| `lanes-view.js` | ~380 | mount and ui state 60, desk 70, chart (SVG) 130, strip and gauge 40, play 50, sheet 20 |
| `stage-lanes.css` | ~140 | sizes of §3.5 per `data-machine`, phone below 600 px of host width |
| `tests/mc.test.js` | ~60 | references three stars, `wrong` says what it says, text there and back through runLevel / toNetlist / parseNetlist |
| `tests/steps/mc.js` | ~30 | the steps the last hints leave: the patterns are in `check.js` (`STEPS`) |
| `tests/e2e-mc.js` | ~120 | play all four by these taps, desktop and phone |

Taps from the start to three stars, by `data-id` (`up` and `off` are strip buttons; `check.js` and a script walked them through `show` and `act`):

- mc-1 (13): `cut:0 cut:1 cut:2 by:1`, `row:4 up up up`, `row:5 up up`, `row:6 up`
- mc-2 (14): `brush:i bit:L1:5 bit:L2:5 bit:L2:4`, `brush:t bit:L1:4 bit:L1:3 bit:L1:2 bit:L1:1 bit:L2:3 bit:L2:2`, `brush:o bit:L1:0 bit:L2:1`
- mc-3 (13): `cell:I.write say:inv to:M`, `cell:S.write say:inv to:M`, `cell:S.inv to:I`, `cell:M.get say:wb to:S`, `cell:M.inv to:I`
- mc-4 (11): `brush:0 block:6 block:10`, `brush:1 block:2 block:8 block:14`, `brush:4 block:16 block:17`, `ask:5`

Tests of the game that expect a board of every level (`tests/levels.test.js`, `tests/i18n.test.js`: inputs, outputs, palette, `solution.comps`, `wrong[].circuit`, words of
the tutorial's `until`) need an exemption for `mode: 'stage'`; that is the same for tiers 9 to 12, so do it once. Then `node tools/i18n.js export`.

## 7. Decided

1. **One kind of stage for the tier**, four machines, the picture described by the engine. Another tier may use `lanes` with a machine of its own.
2. **No board of parts.** A pipeline of real REG4s would need dozens of parts per level; the tier is about time, and the board has no time axis.
3. **mc-1 keeps tier 8's instructions** and adds only the time chart. Waiting is allowed, because that is the honest third way out of a hazard, but it can
   never replace a bypass within 12 beats.
4. **mc-2 may be built wrong**: a missing comparator hands over the wrong page. That is what the row of 同或门 is for.
5. **mc-3 is judged over all orders**, not over a list of tests. The player sees one order at a time, the one that fails.
6. **mc-4 uses fixed numbers, not chance**: the same map gives the same time.
7. **No unlocks, no extra level, no 题面 changed.** In mc-2's 题面 the words 「呼应第 2 层门电路主线：」 read like a note to the author; they are true, so they stay
   until the owner says otherwise.
8. **Words for the six nodes** in mc-3 and mc-4 come from the tier's opening: 电池铺, 仓库, 地下室, 修理铺, 急诊间, 俱乐部.

Not proven here: how the picture looks in a browser. Widths are estimates (12 px a character, 7.2 px a digit); mc-3 and mc-4 have the least room on a phone, so look at them first.
