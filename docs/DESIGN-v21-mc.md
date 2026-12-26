# v2.1 design: tier 11 「多核与存储层次」 (mc-1 … mc-4)

The four main levels and their editors ship in v2.1. `node tools/design-v21/check.js` verifies the engines, alternate solutions, failure cases and text round trips. See §6 for browser checks.

| File | What | State |
|---|---|---|
| `src/stages/lanes-engine.js` | the stage `lanes`: rules, judge, text, and the description of the picture | done |
| `src/levels/mc-1.js` … `mc-4.js` | the levels | done |
| `src/i18n/zh-CN/mc.js` | every string of the tier (`mc.*`), 说明 and tab names included | done |
| `tools/design-v21/check.js` | the proof | done |
| `src/stages/lanes-view.js`, `src/styles/stage-lanes.css` | the view | done |
| `tests/workbenches.test.js`, `tests/e2e-mc.js`, `tests/e2e-workbenches.js` | tests of the game | done |

## 0. The tier in one table

| # | Level | The player decides | Pass | Extra star for size ≤ | Extra star for time ≤ | Start |
|---|---|---|---|---|---|---|
| 1 | mc-1 别等锅刷完才切菜 (guided) | three latches, two bypasses, the order of eight instructions | all numbers right in ≤ 12 beats | 4 parts | 11 beats | 32 beats |
| 2 | mc-2 常用工具放手边 | the job of each of six address bits, in two caches, and the ways | right pages, ≥ 90 % without the warehouse | 6 comparators | 167 beats | no bit has a job |
| 3 | mc-3 卖光了记得喊一声 | a table of 3 states × 4 events: what is called out, what the note becomes | no old number in any order of events, today in ≤ 115 beats | 6 rules | 88 beats | writes the ledger, calls nobody |
| 4 | mc-4 全城点亮 (boss) | which of six nodes counts each of twenty blocks, whom the bus asks first | the whole map in under 40 s | 15 calls | 35 s | every block to the nearest node: 48 s |

Passing earns one star. The two limits award a star each, independently. The levels teach overlap, caching, broadcasting changes and sharing one bus. They unlock no new parts.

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
| `on` | selected rules and tools have a cyan outline. The colour of the chip still identifies its owner. |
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
| ‹ number › over a chart with `by: 'beat'` | move a column back or ahead. Columns start at 1. With no selection, ‹ starts at the end and › at the beginning. The targets are 44 × 44 px. |
| an option with `off` | disabled, 38 % |

Chips, options and the two step buttons are `<button>`s (Tab, Enter); with the chart in focus ← → do what ‹ › do. Lanes are the
only targets lower than 44 px (18 to 40 px): a wrong lane costs nothing, because a pick changes no work, and sliding corrects it.
No drag is needed anywhere. `merge`: mc-1 `up`/`down` pass `{ merge: 'order' }`, so a line moved four places is one 撤销.

### 3.3 States

1. **Editing**: today's tape, trace or day; wrong cells are red while the player works. The strip says what to do, or what the
   picked thing does.
2. **Looking** (`ui.beat` set, or a lane picked): the chips that work at that beat are `lit`; the strip tells that step in one sentence.
3. **Running**: §3.4.
4. **After a run that failed**: `ui.run` stays until the work changes, so the picture is the tape or the order of events that
   failed. The first bad read or page stays selected. Choosing a brush restores its explanation. Selecting a chart column shows the event again. A folded failure card sits on the goal line on phones.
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
Group titles appear on the desktop and are exposed by `aria-label` on phones. On low screens the desk and timeline scroll above the tool strip so that all six bit labels remain reachable.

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

目标 「八条指令要在 12 拍以内念完（原来要 32 拍），而且两块板子报出来的数一个都不能错。」

**Reference**: three latches, 「递给隔一条」, order `IN R0 · IN R2 · MOV R1 · MOV R3 · ADD R1 · ADD R3 · OUT R1 · OUT R3`: 4 parts, 11 beats.
**Par 4 / 11.** Fewer than three latches is always too slow (≥ 18 beats). Eight instructions through four stations need 11 beats. With no
bypass no order works within 12 beats, a wait at any place included, so 3 + 1 is the least. Of all orders without waiting, 40 work with both bypasses, 4 with the
first alone, 2 with the second alone.

| Build | Result |
|---|---|
| all latches, both bypasses, order as given (what the bubbles lead to) | 5 parts, 11 beats: ★★ |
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

A value is read at decode. The register receives its new value only after writeback. The two bypasses cover different gaps between dependent instructions.

**提示**

1. 算出来的数要等写回那一拍过完才会放进寄存器。紧跟着的后一条、以及隔一条的指令，去寄存器里拿都太早了，必须走旁路直接从前面递过来。
2. 先后顺序不动、两根旁路都接上，结果就全对了，只是多用了一个零件。想省掉一根，就别让任何指令碰上它负责的那种间隔：挪一挪先后，不行再等一拍。
3. 两块板子的活儿互不相干，不必等一块全做完才摸下一块。如果只留「递给隔一条」，就不能有指令等着紧挨着前一条刚算的数。那两块板的指令该怎么排？
4. 试着先各自读一个数进来。当第一块板还没来得及把数存进寄存器时，第二块板正好占住下一拍，这样就把两条有依赖的指令隔开了。
5. 把两块板的四条指令各写成一列，横着按行读下去。两条 IN 后面跟着两条 MOV，接下来该轮到哪两条？
6. 保留三处隔板和「递给隔一条」这条旁路。让两块板子的指令交错执行，依次各做一次 IN、MOV、ADD、OUT，每块板内部原本的先后顺序不变。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 一行是一条指令，从前往后是一拍一拍。现在一条走完四道工序，下一条才进门，要 32 拍。 | `chart` | `next` |
| 2 | 先在取指和译码之间放一块隔板：这样前一条刚去译码，后一条就能立刻进来取指了。 | `cut:0` | `work:cut:0` |
| 3 | 再把另外两道缝隙也放上隔板，让四道工序各自同时干活。 | `stations` | `work:cuts` |
| 4 | 现在只要 11 拍了，可是红格拿错了数。MOV R1,R0 在译码时就去读 R0，这时新数还没写回寄存器。 | `row:1` | `next` |
| 5 | 接上「递给后一条」的旁路：写回工序手里的数，可以直接顺手递给正在执行的那一条指令。 | `by:0` | `work:by:0` |
| 6 | 不过每块板子还剩下一条是红的。点一下那条红指令，看看它差的是谁算出来的数。 | `row:2` | `next` |
| 7 | 怎么补由你决定：再接一根旁路、让它等一拍，或者挪动指令的先后。没有红格了就点「运行测试」。 | `run` | `ran` |

Simplified: no jumps, so nothing is thrown away (said in 说明); every station takes one beat; no write-through cabinet.

### 4.2 mc-2 常用工具放手边 (machine `cache`)

- Pages have six bits, A5 … A0. 频率表 4–7, 电池清单 36–39, 值班表 52–55: A3 and A2 are the same in all three, A5 and A4 tell them apart,
  A1 and A0 are the page in the table. The desk shows exactly this.
- 手边 (L1) has 4 cells, 1 beat; 柜台 (L2) 16 cells, 4 beats; 仓库 20 beats. Each bit gets a job per cache: 对暗号 (one 同或门 per way),
  挑行, 挑格 (only from A0 upwards without a gap: a line holds neighbours; the engine takes the lower bits along) or 不看.
- Ways 1, 2 or 4, the longest unused leaves first. Cells = 2^(挑行+挑格) × ways. A bit nobody looks at makes two pages the same page.
- The day, 56 pages: four customers in four rounds, each round in another order: frequency, battery, frequency again; after each round two names
  of the duty list. Size: comparators. Speed: beats.

目标 「给两级缓存分配好页码的每一位：要求拿到的页全都正确，并且九成以上不用跑去仓库。」

**Reference**: L1 `itttto`, L2 `iittoo`, one way each: 6 comparators, 94.6 % (three trips), 167 beats. **Par 6 / 167.** Of the 7296 pairs of caches 152
pass. Four cells at hand leave four bits to compare and sixteen at the counter two, so 6 is the least; 21 pairs have that, with 167, 200, 209, 218, 221,
224 … beats. 167 is also the fastest of all pairs, so ★★★ asks for the best near cache and nothing hidden.

| Build | Result |
|---|---|
| counter as in hint 2, the near cache as in the book (`ttttoo`) | 6 / 224: ★★ |
| the counter with two ways and one line bit | 10 / 167: ★★ |
| four single pages at hand, any page anywhere (`tttttt`, 4 ways) | 26 / 218: ★ |

| Wrong build | What the game says |
|---|---|
| the start; or L1 without A5 | 第 2 次要电池第 36 页，手边却递来了频率第 4 页：有几位没人对暗号，认错了页。 |
| the counter without A3 (today nothing goes wrong) | 柜台的 A3 还没派活：第 4 页和第 12 页会被当成同一页。 |
| L1 `iittto` | 手边只有 4 格，这样分要占 8 格。 |
| L2 `iittoo` with 2 ways | 柜台只有 16 格，这样分要占 32 格。 |
| both as in the book: low bits the cell, the next ones the line (`ttttoo`, `ttiioo`) | 页都对，可 56 次里有 40 次跑了仓库：只有 28.5 % 不用跑，要到 90 %。 |
| the counter `tttioo` with 2 ways | 页都对，可 56 次里有 9 次跑了仓库：只有 83.9 % 不用跑，要到 90 %。 |

Each tool names its effect on the page number. The guide starts with A1 and A0 in the near cache (手边), then waits for its remaining bits to be assigned. The layout of the second cache (柜台) is left to the player.

**提示**

1. 页码的每一位都必须派上活儿：不是用来对暗号，就是用来挑行或挑格。如果漏掉了哪一位，只差这一位的两页就会被误认成同一页。
2. 三张表的 A3 和 A2 一模一样，拿它们来挑行，三张表就会全挤进同一行里你进我出。柜台可以用能分开它们的 A5、A4 挑行，用 A1、A0 挑格，剩下的位对暗号。
3. 手边缓存总共只有 4 格。办一位客人常要翻频率、电池、再翻频率，接着又常翻紧挨着的那一页。别让频率和电池挤同一行，这 4 格该分几行、一行几格？
4. 相邻的两页常常会一起用到。把 A0 留出来负责挑格，这样每次搬回一行两页。手边四格分成了两行，还得再挑一位负责挑行。
5. 对比一下频率页和电池页的页码，挑一个刚好能把它们区分开的高位。另外两级缓存都别漏掉剩下的暗号位，不然会认错页。
6. 两级缓存都采用一路。L1 用 A5 挑行、A0 挑格；L2 用 A5 和 A4 挑行、A1 和 A0 挑格。每一级剩下的所有位全用来对暗号。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 这三张表的页码都写成六位二进制。先看看哪几位三张表都一样，哪几位能把它们区分开。 | `pages` | `next` |
| 2 | 先选「挑格」，再点手边的 A1。这样 A1、A0 就一起负责挑格，一行能放下挨着的 4 页。 | `strip` | `work:offset` |
| 3 | 手边剩下的四位都用来「对暗号」。这几位和要的页码一样，才算找到了。每一位都要用一个同或门。 | `strip` | `work:L1` |
| 4 | 柜台有 16 格。多一位「挑行」，行数就翻倍。时间图里一列代表一次要页，点开一列，看看那一次是怎么找的。 | `chart` | `next` |

Simplified: reading only; a page found far away is copied into every nearer cache; six bits instead of thirty-two.

### 4.3 mc-3 卖光了记得喊一声 (machine `share`)

- One number, a ledger, six nodes, each with a note that is 空白 (I), 抄本 (S) or 独占 (M). A rule says what is called out and what the note becomes, for:
  自己要念, 自己要改, 听见要数, 听见作废. Calls: 喊要数 (brings the ledger's number), 喊作废, 记总账; who hears 要数 may 记总账 first.
- The judge walks through **every order of events** for 2, 3 and 6 nodes (under a thousand situations, because nodes are alike) and looks for a
  read of an old number; then it runs the day: 24 events, first number 3. The shortest order that fails is told with names and numbers.
- Costs in beats: own note 1, 要数 4, 记总账 4, 作废 1. Size: rules that do something. Speed: beats of the day.

目标 「填好缓存规矩表：保证六处无论先后顺序，都不会念到旧数；同时今天的流水在 115 拍以内跑完。」

**Reference** (the protocol MSI): 空白·要念 → 喊要数，抄本; 空白·要改 → 喊作废，独占; 抄本·要改 → 喊作废，独占; 抄本·听见作废 → 空白; 独占·听见要数 → 记总账，抄本;
独占·听见作废 → 空白. 6 rules, 88 beats. **Par 6 / 88.** Right tables with 2 … 6 rules: 2, 1, 156, 1004, 10124; within 115 beats: 0, 0, 8, 12, 732; with
88 beats or less: 16, all with 6 rules, and each of them has a state in which a change needs no call. So four rules are enough to pass; the two more buy 独占.

| Build | Result |
|---|---|
| every change into the ledger and called out | 4 rules, 113 beats: ★★ |
| only the one who changed keeps a note | 4 rules: ★★ |

| Wrong build | What the game says (after replaying the order) |
|---|---|
| 开局原样：改了只记总账，谁也不喊 | 换个先后就出错：电池铺改成了 0，仓库念自己的小抄本，还是 3。电池铺改的时候是「空白」：记总账。 |
| 喊了作废，听见的不理 | 换个先后就出错：电池铺改成了 0，仓库念自己的小抄本，还是 3。电池铺改的时候是「空白」：喊作废。 |
| 抄本上改了不喊 | 换个先后就出错：电池铺改成了 0，仓库念自己的小抄本，还是 3。电池铺改的时候是「抄本」：不喊。 |
| 独占的听见要数，不记总账 | 换个先后就出错：电池铺改成了 0，仓库去总账要数，拿到的还是 3。电池铺听见要数的时候是「独占」：不理。 |
| 记了总账，却还算独占 | 换个先后就出错：电池铺改成了 5，仓库念自己的小抄本，还是 0。电池铺改的时候是「独占」：不喊。 |
| 独占的听见作废，不理 | 换个先后就出错：仓库改成了 5，电池铺念自己的小抄本，还是 0。仓库改的时候是「空白」：喊作废。 |
| 空白的小抄本也敢念 | 电池铺念自己的小抄本，可上头是空白的，什么也没有。 |
| 干脆不记小抄本，回回跑总账 | 怎么排都不会念到旧数，可今天的流水跑了 120 拍，得在 115 拍以内。 |

Each step states the old state, event, action and beat cost. A stale read names the writer and the rule in effect at the change, or the missing response to a read. Inspect the trace with ‹ and ›.

**提示**

1. 改数的时候要喊「作废」，别处听见以后，就把自己手里的那份变成「空白」，下次要念时再去重新要。要是喊了没人理，那就等于没喊。
2. 不管是「抄本」上改，还是「空白」上改，都必须喊。改一次就记一次总账虽然也不会出错，只是记总账一趟要 4 拍，改得越勤快就越吃亏。
3. 喊过「作废」之后，自己手里就是独一份，记成「独占」，接着再改谁也不用惊动。可总账从这时起就变旧了，如果别人来要数，独占的那一家该怎么办？
4. 独占的时候自己再改，可以安安静静地改。但要是别人来要数，就必须先把最新的数写回总账。交出去之后，自己手里的就不再是独一份了。
5. 只要听见别处喊了「作废」，不管自己原来是什么状态，都立刻退回空白。等到下次自己要念的时候，再去重新要一份新的。
6. 读空白时先喊要数，拿到抄本；改空白或抄本时喊「作废」，转为独占；独占时听到别人要数，就先记总账再退回抄本；只要听到「作废」一律退回空白。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 表格里每一格是一条规矩，管喊什么、变成什么状态。「空白」没记数，「抄本」跟总账一样，「独占」只有自己记着。 | `rules` | `next` |
| 2 | 这是今天的流水，红的是有人念到了旧数。点那一列看看怎么回事。 | `chart` | `next` |
| 3 | 点「运行测试」不光会跑完今天的流水，还会把所有可能发生的先后顺序都试一遍，专挑会出错的那一种。 | `run` | `ran` |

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

目标 「把二十个街区分给六处节点同时计算，排好总线问话的先后顺序。拼出全图必须少于 40 秒。」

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

A boundary call costs two seconds on the shared bus and assembly costs one second per block. A home block selects its own colour. The guide asks the player to assign block 2 to the warehouse.

**提示**

1. 每处挨着别家的街区都要在总线上喊一声，一次 2 秒，而且同一时间只能有一处喊。所以把各家的地盘连成一团，需要喊话的次数就会变少。
2. 街区不用平均分配：要是碰上特别耗时的格子，就少拿几格，甚至只算自己那一格也行。每一格最后还要花 1 秒来拼装，一处最多只能拿 6 格。
3. 看看最后拼完的那一处：它自己的活儿早就算完了，是在干等哪一处喊数呢？总得有一处排在最后喊，想想让谁排最后才最不耽误大家？
4. 可以试着让修理铺和俱乐部各自只守住自己那一格。让仓库拿满六格，让电池铺拿五格，先把这四家的地盘连妥当。
5. 把耗时 9 秒的那个街区交给地下室，再分给它相邻的两格，剩下的四格归急诊间。排列总线顺序时，试着让俱乐部排在急诊间前面报数。
6. 按照规划分好街区，并固定依次询问电池铺、仓库、地下室、修理铺、俱乐部和急诊间。这样在第 35 秒就能拼出完整的调度图。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 一格是一个街区，数字是要算几秒。写着名字的是各家自己的街区，不能让给别人。 | `map` | `next` |
| 2 | 先选一处据点，再点一个没写名字的街区，就归它算。试着换一家来算这一格。 | `block:2` | `work:give` |
| 3 | 带圆点的街区挨着别家，算完要上总线喊一声。一次只能一处喊，一声 2 秒。听齐了再拼自己的，一格 1 秒。 | `chart` | `next` |
| 4 | 几处同时要喊时，总线就按这个顺序轮流问。点一下名字会往前挪一位，点头一个名字会排到最后。 | `ask` | `next` |

Simplified: every block is counted once, neighbours' numbers are needed only for joining; the sum of all blocks is 98 s, so "三天三夜" for one board is
explained by its small store (说明 5), not simulated.

## 5. The live text · 配置文件 (tab 配置)

Always shown, typing optional, `parse(text(work))` is the work again (checked for hundreds of random works), each kind of mistake has its line and message.

    mc-1  .latch  IF/ID ID/EX EX/WB        mc-2  L1: block                          mc-3  transition(M, OtherGet, S)  { writeback; }
          .bypass WB->ID                           WAYS <= 1;                       mc-4  row 1: shop    shop    depot   depot   depot
                                                   LINE <= A5;                            …
          IN R0                                    CELL <= A0;                            arbiter fixed: shop > depot > base > repair > club > clinic
          NOP          (等一拍)                    HIT  <= VALID and (A4 xnor T4) and …;
                                                 end block;

Tabs on the phone: 时间图 / 文字. 说明 has a section of five sentences (`mc.manual.1 … 5`).

## 6. Verification

- `node tools/design-v21/check.js` verifies all four machines and alternative scores.
- `node --test tests/workbenches.test.js` covers reference scores, configuration round trips, cache tools, coherence rules and bus scheduling.
- After `node build.js`, use `node tests/e2e-mc.js` for the guides, correct and incorrect runs and replay. `node tests/e2e-workbenches.js` checks the failure card, manual and configuration tab. The five viewport sizes are 1440 × 900, 1366 × 650, 390 × 844, 390 × 664 and 375 × 553.


## 7. Decided

1. **One kind of stage for the tier**, four machines, the picture described by the engine. Another tier may use `lanes` with a machine of its own.
2. **No board of parts.** A pipeline of real REG4s would need dozens of parts per level; the tier is about time, and the board has no time axis.
3. **mc-1 keeps tier 8's instructions** and adds only the time chart. Waiting is allowed, because that is the honest third way out of a hazard, but it can
   never replace a bypass within 12 beats.
4. **mc-2 may be built wrong**: a missing comparator hands over the wrong page. That is what the row of 同或门 is for.
5. **mc-3 is judged over all orders**, not over a list of tests. The player sees one order at a time, the one that fails.
6. **mc-4 uses fixed numbers, not chance**: the same map gives the same time.
7. The revised help and guides leave the owner’s narrative and briefs unchanged.
8. **Words for the six nodes** in mc-3 and mc-4 come from the tier's opening: 电池铺, 仓库, 地下室, 修理铺, 急诊间, 俱乐部.

Not proven here: how the picture looks in a browser. Widths are estimates (12 px a character, 7.2 px a digit); mc-3 and mc-4 have the least room on a phone, so look at them first.
