# Tier 9 「VHDL」 — design (v1.9)

Four VHDL workbenches use `mode: "stage"` and `stage: "vhdl"` (CONTRACT §15). The view, the engines and the card editor ship with the game. A passing result earns one star, with one additional star for each independent limit.

| file | state |
|---|---|
| `src/stages/vhdl-engine.js` | done: rules, judges, VHDL text and its reader, and **everything the view shows** (words, choices, edits, sheets, pictures) |
| `src/i18n/zh-CN/vhdl.js` | done: every word of the stage (`vhdl.*`), the two sections of 说明, tab names |
| `src/levels/vhdl-1.js` … `vhdl-4.js` | done: puzzle data (story text stays in `text/story.zh-CN.json`) |
| `tools/design-v19/check.js` | done: `node tools/design-v19/check.js` exits 0; with `GHDL=<binary>` a real compiler checks every text and every verdict |
| `src/stages/vhdl-view.js`, `src/styles/stage-vhdl.css` | editor, replay, card descriptions and diagrams (§3) |

## 1. The idea

The player writes hardware with **cards**. A card is one VHDL statement, or one row of a table; its words can be exchanged by tap. The VHDL text
beside it is always the whole, compilable file and can be typed in. What the tier teaches is what the owner's script says:

| level | the use of the stage | the new idea | tempo |
|---|---|---|---|
| vhdl-1 先把接口说死 | the pins of one module, its port map on three boards, its inside | the entity first (names, directions, widths), then the inside | guided; the inside is the puzzle |
| vhdl-2 它们同时干活 | two state machines that read each other | everything works at the same time; the output hangs on the state alone (Moore) | two small tables |
| vhdl-3 拿一万个倒霉情况轰它 | a test bench against six sealed boards | rules that are checked in every beat; two mishaps that meet; a rule too many accuses the innocent | the roles are turned round: the player is the tester |
| vhdl-4 不能只信一本账 | one entity used twice, wired crosswise | nobody checks his own book | boss: needs port map, 「当…否则」, a register that remembers, the same beat |

Contrast to tier 8: there one line of the program works at a time, and a cursor runs over it. Here **all cards of a block flash together** in every
beat. That is the picture of the tier, and the only animation of the cards.

History and truth: the text is VHDL-93 (`entity`, `port map`, conditional assignment, `rising_edge`, `case`, `with … select`, `assert`), checked with
GHDL (`--std=93`, comments in Chinese need `--mb-comments`). What the game refuses before a run, the compiler refuses too, except for the things
listed in §6.

## 2. The data

`work` is plain JSON: `{ <block>: [card, …] }`, `card = { f: <form>, <slot>: value, … }`.

| task | blocks | forms (slots) | most |
|---|---|---|---|
| `socket` | `port` (4 fixed rows), `body` | `port` (n m w b1 b2 b3), `when` (y x a c b z), `gate` (y a op b) | body 6 |
| `states` | `A`, `B` | `state` (v c1 t1 c2 t2) | 9 each, at least 1 |
| `bench` | `acts`, `laws` | `outage` `online` `jitter` (n), `glitch` `badcode` `goodcode` (–), `law` (on must) | 8, 4 |
| `books` | `port` (3 fixed rows), `body` | `port` (u1 u2), `log` (we), `when`, `gate`, `reg` (y d) | body 10 |

Signals are named by ids (`rst code key go`, `alm who k1 k2 ev other mine red`, `S1`…); constants are written as in VHDL (`'0'`, `"0000"`).

What the view asks the engine (`SPICE.Stage.engine('vhdl')`). All of it is pure; all words are ready to print:

    blocks(level, work)   → [{ id, kind: 'table' | 'code', title, heads: [..] | null, rows: [{ cells: [{ s, t }], code? }], add: [{ f, t, note }], full }]
                            s: the slot (null: a word that stays); code: the VHDL of an act or a rule, small print; full: '' or the sentence why no card fits
    slots(level, work, block, row)        → [{ s, t, label }]                    the words of the chosen card
    options(level, work, { block, row, slot }) → { kind: 'pick', v, list: [{ v, t, note? }] } | { kind: 'number', v, min, max }
    edit(level, work, op) → { work, at: { block, row } | null }                  op: { do: 'set', block, row, slot, v } | { do: 'add', block, f, after }
                                                                                     | { do: 'cut', block, row } | { do: 'move', block, row, by: -1 | 1 }
    sheet(level, work, result | null)     → { spec: [line] | null, heads: [..] | null, rows: [{ ok, title?, cells?, lines?: [{ t, v: [..], bad }], text? }] }
    frames(level, work, result)           → [at, …]                              the pictures of a run, at most 16; [] when a card is wrong before anything runs
    scene(level, work, result | null, at | null) → one picture (§3.3)

`edit` looks after everything that hangs together: states keep their arrows when a state is moved, added or cut; a comparison with a wider signal
gets a constant of its width; a pin of a board holds one wire; a new card writes the first output nobody writes yet.

## 3. The view (`vhdl-view.js`, `stage-vhdl.css`)

### 3.1 Layout

Three parts from top to bottom: **picture** (fixed), **cards** (scrolls), **strip** (fixed). `h` = height of the host.

| | desktop (900×700) | phone (376×440) | `h` < 340 (landscape) |
|---|---|---|---|
| picture | 230 px | 128 px (states 150) | hidden |
| cards | the rest, 366 px; two blocks side by side in `states` and `bench` | the rest, ≈ 216 px, one column | the rest |
| strip | 104 px: two rows of 48 | 96 px: two rows of 46 | 96 px |

Desktop, vhdl-1:

    ┌────────────────────────────────────────────────────────────────────────────┐
    │ 接地会                 ┌───────── NOSYNC ─────────┐                          │
    │   按钮  CLR ──── 0 ───▶│ RST                      │                          │  picture
    │   天线  RX  ══4═ 9 ═══▶│ CODE                  GO │──── 1 ───▶ OK  灯 (●)    │  230
    │   拨码  ID  ══4═ 6 ═══▶│ KEY                      │                          │
    │                        └──────────────────────────┘                          │
    ├────────────────────────────────────────────────────────────────────────────┤
    │ 插口 entity                                                                  │
    │  名字      方向     线数     修理铺     接地会     电池铺                       │
    │ [RST ]    [in  ]   [1 根]   [RST ]     [CLR ]     [重来]                      │  cards
    │  CODE     [in  ]   [4 根]   [CODE]     [RX  ]     [喊话]                      │  (scrolls)
    │  …                                                                           │
    │ 里面 architecture                                                            │
    │ ┃[GO] <= ['1'] when [CODE] [=] [KEY] else [S1];                              │
    │  ＋ 当…否则    ＋ 一个门                                                      │
    ├────────────────────────────────────────────────────────────────────────────┤
    │ 写进 GO │ 送出 '1' │ 前一个 CODE │ 怎么比 = │ 后一个 KEY │▌否则 S1▐    ↑  ↓  删掉 │  strip
    │  '0'   '1'   RST   GO   S1   S2   S3                                          │  104
    └────────────────────────────────────────────────────────────────────────────┘

Phone, vhdl-2 (states) and vhdl-3 (bench):

    ┌──────────── 376 ────────────┐      ┌──────────── 376 ────────────┐
    │  甲机  (2)→(1)→(0)  ↺         │      │ [1][2][3✕][4][5✕][6]   2392拍 │
    │  乙机  (0)→(0)→(1)  ↺         │ 150  │ 掉电 ▁▁▁▁▁▁▁▁▁█▁▁              │ 128
    │  巡逻机 ▁▁██▁▁▁▁██▁▁  3 2 1 0  │      │ 暗号 A5 · · · 5A · A5          │
    ├──────────────────────────────┤      ├──────────────────────────────┤
    │ 甲机                          │      │ 倒霉事：一圈一圈地灌             │
    │ 状态 耗电 要是  就去 再要是 就去 │      │ 好暗号                         │
    │ A0  [2] [来了][A1][—  ][—]    │ ≈194 │ 连续断网 [6 拍]                 │ ≈216
    │ A1  [1] [来了][A2][B2 时][A0] │      │ 时钟抖动 [1 拍]                 │
    │ ＋ 状态                       │      │ ＋连续断网 ＋联网 ＋时钟抖动 …     │
    ├──────────────────────────────┤      ├──────────────────────────────┤
    │ 耗电 1│要是 来了│就去 A2│…  ↑ ↓ 删 │ 96   │ 几拍 6                 ↑ ↓ 删掉 │ 96
    │  −      1      ＋              │      │  −        6        ＋           │
    └──────────────────────────────┘      └──────────────────────────────┘

- Table rows: 44 px high on both (`touch`: 46). Phone column widths (376 less 2 × 6 padding), vhdl-1: 44 52 44 and 3 × 68; vhdl-2: 32 40 86 50 86 50;
  vhdl-4: 60 52 and 2 × 120; gaps 4. Every exchangeable cell is a button that fills its cell.
- Code rows: one line of words in the mono font, 14 px (phone 13), wrapping, at least 44 px high (`touch`: 46). An exchangeable word is a box
  (`--panel-2`, 1 px `--line-2`, padding 3 px 7 px), the rest is plain text in `--muted`. `code` stands under the words of an act or a rule,
  11 px, `--muted`, one line, cut with an ellipsis.
- 「＋」 buttons: under the last card of the block, 44 px high, wrapping. `full` ≠ '' : disabled, and the sentence stands beside them.
- Block titles 14 px bold; `vhdl.block.empty` where a block has no card.
- Colours: `--panel`, `--line` for the frames, `--cyan` for what is chosen, `--amber` for a value 1, `--wire0` for 0, `--good` / `--bad` for the
  verdict. No colour stands alone: a wrong row also carries ✕, a right one ✓.

### 3.2 What a tap does

State of the view: `sel = { block, row, slot } | null`. It is not part of the work.

| tap on | what happens |
|---|---|
| a word of a card or a cell | that card and that word are chosen; the strip shows the card's words and the choices of this word |
| a card beside its words (whole row) | the card is chosen, the word that was chosen before stays if the card has it, else its first word |
| a word in the strip's first row | this word is chosen |
| a choice in the second row | `api.set(edit(set).work)`; the choice lights; **the word stays chosen**, so another choice is one tap |
| − / ＋ of a number | `edit(set)` with v ∓ 1 inside min…max, `merge: block.row.slot`; at an end the button is disabled |
| ＋ a card | `edit(add, after: the chosen row if it is in this block, else the end)`; the new card is chosen, its first word too, and scrolled into sight |
| ↑ ↓ (往前挪, 往后挪) | `edit(move)`; the card stays chosen. Hidden in blocks without `add` |
| 删掉 | `edit(cut)`; the card that `at` names is chosen. No question: 撤销 brings it back |
| the picture | nothing |

Selecting a card or keyword shows its description in the editor on touch and mouse devices. Named signal explanations include MINE, OTHER and RED. In the state table, when both conditions hold the first wins. The guide builds machine 乙 before the player finishes 甲.

The strip without a choice says `vhdl.strip.none`; a card without exchangeable words (掉电毛刺, 畸形暗号, 好暗号) says `vhdl.strip.fixed`. Both rows scroll
sideways when they are too long (phone: 6 words of 「当…否则」); the three buttons ↑ ↓ 删掉 keep their place at the right, 44 px each. The chosen word is
scrolled into sight. `label` stands small above the word in the first row; `note` small under a choice (pins: 按钮, 天线, 拨码开关, 灯).
A long press shows the tip `add[].note` on 「＋」 buttons; on desktop it is the `title`.

After `update(work)` (undo, typed text, 清空) `sel` stays if the row still exists, else null. Every `update` clears the marks of the last run and
draws `scene(level, work, null, null)`.

Accessibility: words are `<button>`s with `aria-label` = label + word; the chosen one `aria-pressed`; Tab and Enter come for free.

### 3.3 The pictures (`scene`), one SVG each, `viewBox` = the size of the band, text ≥ 11 px on phones

- **`chip`** (vhdl-1): `{ name, board, ports: [{ t, m, w, pin, what, v }], ok, want }`. The module in the middle never moves; around it the board
  changes: at the left the pins of the `in` ports with what they are (按钮, 天线, 拨码开关), at the right the `out` port with its lamp. A wire of
  `w` > 1 is thick and carries a stroke with the number; `v` stands on the wire. `pin` = — : the wire ends in the air, dashed, `--bad`.
  `ok === false`: the lamp gets a red ring and 「该是 want」.
- **`rings`** (vhdl-2): `{ machines: [{ title, states: [{ t, v, on }], arrows: [{ from, to, t, hot }] }], near, want, got, beat }`. Each machine is a ring:
  state k of n at the angle −90° + 360° k / n, radius of a state 17 (phone 13, from 6 states on 9), its number `v` inside, its name outside; one state:
  in the centre. Arrows are curved (quadratic, bent 14 px to the right of their way, so A→B and B→A do not cover each other), a loop back to itself is
  a small ear outside the ring; `t` stands at the middle of the arrow, on phones only on `hot` ones. `on`: filled `--cyan`; `hot`: `--cyan`.
  Beside the rings (phone: under them, 44 px) the curve of 12 beats: `near` as blocks at the foot, `want` as a grey stair, `got` as a cyan stair up
  to `beat`; the first beat where they differ gets a red column.
- **`jury`** (vhdl-3): `{ boards: [{ n, t, mark, beat }], beat, wave }`. Six small boards in a row, each with its number and, once `mark` is there, the word
  `vhdl.mark.*` and ✓ or ✕ (`caught` and `ok` are ✓ in `--good`, `slipped` and `wronged` ✕ in `--bad`); the counter `vhdl.pic.beats`. `wave`: twelve
  beats of the board that matters: a row per signal, 0/1 rows as bars, 暗号 and CNT as numbers, column `bad` framed red; first column = beat `from`.
  On phones the wave shows 掉电, 暗号, 抖动, CNT, DOOR in rows of 14 px; at rest there is no wave but the first line of the 规格书.
- **`books`** (vhdl-4): `{ event: { t, n, logged }, keys: [b, b], books: [{ t, pages: [3], bad: [3], red, hit }], name, beat }`. In the middle the event of the beat
  and two keys (pressed: `--amber`); at each side a book with three pages, oldest left, newest right, and its lamp. `bad` page: number crossed out,
  `--bad`; `hit`: a red flash on the book. `red`: the lamp glows. Under the lamp the name of its side (一号, 二号).

### 3.4 The run: `play(result, ms)`

1. `result.at.block` (a compiler's complaint, no picture): `sel` = `at` (row null: only the block's title is marked), the card shakes once
   (180 ms, a red edge that stays until the next change); resolve.
2. Otherwise `F = frames(level, work, result.stage)`, one picture every `min(110, ms / F.length)` ms: draw `scene(level, work, result.stage, at)` and
   flash **all cards of its `lit` at the same moment** (background `--cyan-dim`, 60 % of the step). `ms` = 0 or reduced motion: only the last.
3. A failure keeps its red marks. In the state and book diagrams, use ‹ and › to inspect earlier beats through the first mismatch. The first edit ends replay. The result card names the two metrics and shows the judge’s final sentence. The test-bench report gives the two detection beats and the number of intact boards.

`frames` ends at the beat that went wrong. A verdict itself takes 1–20 ms on a desk computer (the first one, the slowest, is the bench of vhdl-3), a whole run ≤ 1.2 s.

`target(name)` resolves the visible cell, row, strip, picture or card group. On a phone the editor reveals the requested target before positioning the guide. Keep sticky controls and the strip clear. The test-bench counter also gives the number of beats in a round.

### 3.5 The sheet in the 任务 panel: `sheet`

The sheet shows the current specification, the expected and actual values and the first discrepancy. The two-machine trace gives the beat and marks the discrepancy in red. Text errors use 「电池铺第 2 行，重来 = 0，自家 = 3，喊话 = 0：绿灯 应为 1，实际是 0。」.

**As built** (src/stages/vhdl-view.js, src/styles/stage-vhdl.css). The engine got three things for the view: `tidy(level, work)` makes an old or odd saved work
readable, `todo(level, work, name)` names the next cell a guided step still asks for (the ring goes there), and `scene()` says before a run which board or day to
draw, after a run which lamp of vhdl-4 is wrong and which beat of vhdl-3 the message names. A bubble may point at `cards`, the cards with their strip: the frame
keeps a bubble off its target, so the last one of vhdl-1 lies on the picture while the player writes the two statements.

## 4. The words

All in `src/i18n/zh-CN/vhdl.js`: tabs (「卡片」, 「VHDL」), two sections of 说明, card names and tips, labels of the strip, compiler complaints
(`vhdl.err.*`), run messages (`vhdl.run.*`), complaints about typed text (`vhdl.read.*`), pictures and sheets. The view adds none. Names of boards,
of the days and the lines of the 规格书 are level data.

## 5. The levels

All: `unlocks: null`, no side level. The owner's briefs stand unchanged. In the tables of wrong answers the right column is the engine's own sentence.

### 5.1 vhdl-1 先把接口说死

- Client 地下同盟修理铺. Brief (owner's): 先写清 `entity`（对外引脚与位宽），再写 `architecture`（内部逻辑）。把三个据点各自为政、接口乱套的防同步板子统一成标准组件。
- Goal (60): 「给三块板子统一插口：没人喊话（CODE = 0）、CODE = KEY 或正在复位时 GO = 1，否则 GO = 0。」
- In: reset (1), CODE (4), KEY (4). Out: GO (1). The board against synchronisation lets the house's own code through and nobody else's.
- Three boards with the pins as their owners named them: 修理铺 RST CODE KEY GO (own code 10); 接地会 RX CLR OK ID (own code 6); 电池铺 P1「绿灯」 P2「重来」
  P3「自家」 P4「喊话」 (own code 3). The dialogue's joke is the data: `RST`, `CLR`, “重来”.
- Free for the player: the name of the reset pin (RST, CLR, 重来; “重来” is no VHDL name, the compiler says so), four directions, four widths, twelve
  wires, the inside (「当…否则」, 「一个门」, S1–S3).
- Tests: five rows per board: reset with a foreign code; nobody speaks; the own code; two foreign codes, one a single bit away. Then all
  512 combinations on each board.
- Start: no name, everything `in`, one wire each, the 修理铺 column filled, no inside.
- Reference: `S1 <= '1' when CODE = "0000" else RST;` `GO <= '1' when CODE = KEY else S1;`
- Par 2 / 10. No single statement does it (exhaustive). Delay is counted in the gates the statement becomes, with the delays of the 零件 of tiers 1–5
  (AND, OR 2; NAND, NOT 1; NOR, XOR 3; XNOR 4): comparing with 0000 takes 5, comparing two codes 8, each 「当…否则」 with `'1'` one OR more. The slow
  comparison last: 10; the other order, just as right: 12. That is the third star.

| wrong answer | what the game says |
|---|---|
| 开局原样就跑 | 复位脚还没起名字。 |
| 用了电池铺老板的名字 | “重来”当不了名字：VHDL 的名字只用英文字母、数字和下划线，开头得是字母。 |
| GO 还是 in | 修理铺：板子上的 GO 是灯，等人送信号；插口的 GO 是 in，也在等。 |
| CODE 只有一根线 | 修理铺：板子上的 CODE 是 4 根线，插口的 CODE 是 1 根，接不上。 |
| 接地会的板子还空着一只脚 | 接地会：KEY 还没接。 |
| 电池铺的“喊话”和“自家”接反了 | 电池铺第 2 行，重来 = 0，自家 = 3，喊话 = 0：绿灯 应为 1，实际是 0。 |
| 里面还没写 | 里面还一句都没有。 |
| 只认自家暗号 | 修理铺第 1 行，RST = 1，CODE = 5，KEY = 10：GO 应为 1，实际是 0。 |
| 忘了复位 | 修理铺第 1 行，RST = 1，CODE = 5，KEY = 10：GO 应为 1，实际是 0。 |
| 里面读了 GO | GO 是 out，只出不进，里面读不到它。先写进中间信号，再送出去。 |
| 两句都写 GO | GO 有两句同时在写，撞车了。一个信号只归一句管。 |
| 读了没人写的 S2 | S2 没有人写，读出来是 U（未知）。 |

**Stars**　★ 通过全部测试 · ★ 语句 ≤ 2 句 · ★ 延迟 ≤ 10 级

**Hints**

1. 先看插口：四只引脚里哪一只往外送，哪两只要四根线？三个据点的名字虽然不同，看看它接的是按钮、天线还是灯，就能对上哪一行。
2. 让 GO 变成 1 的理由有三个：没人喊话（CODE 是 0000）、暗号对上，或者按着复位。一张卡只问一件事，“否则”后面可以写另一个信号，让它接着问。
3. 两句就够了：一句写进内部信号 S1，另一句写进 GO，“否则”接 S1。复位不用专门写条件，因为它本身就是 1。想把延迟降下来，算得慢的那一句该先算还是最后算？
4. RST 设为一位输入，CODE 和 KEY 设为四位输入，GO 设为一位输出。CODE 全为 0 时 S1 置 1，否则跟着 RST。CODE 等于 KEY 时 GO 置 1，否则跟着 S1。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 三块板子归三个老板管，同一只复位脚却起了三个名字。我们先把对外的插口统一说死。 | `block:port` | `next` |
| 2 | 先给复位脚定一个统一名字，只能用英文字母。点这里，然后挑一个名字填上去。 | `cell:port.0.n` | `work:named` |
| 3 | GO 接的是外面的灯，信号往板子外面送，所以把它的方向改成 out。 | `cell:port.3.m` | `work:out` |
| 4 | 暗号是四位二进制数，所以把 CODE 和 KEY 的线数都改成 4 根线。 | `cell:port.1.w` | `work:wide` |
| 5 | 在接地会的板子上，复位按钮叫做 CLR。把它对上填进来。 | `cell:port.0.b2` | `work:club0` |
| 6 | 其余引脚也照着对应接好：天线 RX 接听来的暗号，拨码开关 ID 是自家的暗号。 | `cell:port.1.b2` | `work:club` |
| 7 | 电池铺的板子上写着“重来”“喊话”“自家”“绿灯”，也照样一对一接上。 | `cell:port.0.b3` | `work:store` |
| 8 | 对外插口说死了，现在开始写里面。加一张「当…否则」语句卡片。 | `add:body.when` | `work:card` |
| 9 | 每一句就是一块电路：条件成立时送出前一个值，不成立时送出“否则”后面的值。 | `row:body.0` | `next` |
| 10 | “否则”后面也能填信号名，接到另一句的结果上。写好以后点「运行测试」。 | `cards` | `ran` |

**Reference verdict**　三块板子 1536 种情况全对。

### 5.2 vhdl-2 它们同时干活

- Client 接地会据点. Brief (owner's): 写一套拟态伪装状态机：平时装成节能灯微耗一点合规噪声电，巡逻机接近时切入休眠，离开后平滑恢复，避开“用电空洞”断暖警报。
- Goal (59): 「耗电等于底数加噪声。噪声每三拍冒一次 1。底数从 2 起，巡逻机在时每拍减 1 到 0，走后每冒一次加 1 到 2。」
- In: NEAR (is the patrol there), sampled at the clock edge. Out: POWER = what machine 甲 draws + what machine 乙 draws. The curve never lies flat at 0:
  that is the “用电空洞” of the story; it falls and rises by steps of 1: 平滑恢复.
- A state: what it draws (0–3) and two arrows (要是 … 就去 …, 再要是 … 就去 …): 来了, 没来, 总是, or 「B2 时」 (the other machine stands there). The first
  condition that holds wins; without one the machine stays. Both machines look at the old states and jump at the same edge. The first state is the start.
- Tests: 一直没来 000000000000; 来了不走 001111111111; 路过 011000000000; 杀个回马枪 000110001100; then every order in which the patrol can come and go (all
  reachable states of player × rule, the shortest counterexample is shown under 换个来去的次序).
- Start: 甲机 one state that draws 2, 乙机 one state that draws 0, no arrows: right for two beats, wrong in the third.
- Reference: 甲 A0 draws 2 (来了→A1); A1 draws 1 (来了→A2, B2 时→A0); A2 draws 0 (来了→A2, B2 时→A1); 乙 B0, B1, B2 draw 0, 0, 1 (总是→ the next).
- Par 6 / 8. The rule has nine states that can all be told apart, so one machine needs nine (★: 10 / 18 with the idle second one), and two machines with five
  states together make six pairs at most. Beside the noise machine (three arrows, it must always move) no table with four arrows works (4428
  tried), one with five does. Whoever writes staying as an arrow of its own (A0: 没来→A0) has six states and nine arrows: ★★.

| wrong answer | what the game says |
|---|---|
| 开局原样：不冒噪声 | “一直没来”第 3 拍，巡逻机不在：耗电应为 3，实际是 2。 |
| 噪声两拍一冒 | “一直没来”第 2 拍，巡逻机不在：耗电应为 2，实际是 3。 |
| 一开始就冒 | “一直没来”第 1 拍，巡逻机不在：耗电应为 2，实际是 3。 |
| 巡逻机一来，2 直接掉到 0 | “来了不走”第 4 拍，巡逻机在：耗电应为 1，实际是 0。 |
| 最低那个状态没防着：巡逻机还在，一冒就往上走 | “来了不走”第 7 拍，巡逻机在：耗电应为 0，实际是 1。 |
| 往上走不等噪声 | “路过”第 5 拍，巡逻机不在：耗电应为 0，实际是 1。 |
| 先看噪声，再看巡逻机 | “路过”第 4 拍，巡逻机不在：耗电应为 0，实际是 2。 |
| 箭头只填了一半 | A0 有一条箭头只填了一半：要是什么，就去哪里，两样都得有。 |

**Stars**　★ 通过全部测试 · ★ 状态 ≤ 6 个 · ★ 箭头 ≤ 8 条

**Hints**

1. 题目其实讲了两件事：一件是每三拍冒一次噪声且从不停，另一件是看巡逻机的脸色。全塞进一台机器要九个状态，分给两台让它们一起走就简单多了。
2. 乙机只管冒噪声：三个状态围成一圈，只有最后一个状态耗电为 1。甲机也有三个状态，耗电分别是 2、1、0，巡逻机来了就往下走一个；没画箭头就表示原地不动。
3. 底数往上走得等冒噪声的那一拍。甲机看得见乙机站在哪里，所以条件里可以直接写乙机的状态。耗电 0 的那个状态还缺一条：要是巡逻机还在又赶上冒噪声，该怎么办？
4. 先只看乙机，排成 B0、B1、B2 再回到 B0，三个状态的耗电依次填 0、0、1。记住别让巡逻机打断这个三拍的圈。
5. 甲机写两条条件时，先检查巡逻机在不在，再检查 B2。底数降到 0 之后如果两件事同时发生，先写的那条条件必须把它留在 0。
6. 甲机的 A0、A1、A2 分别输出耗电 2、1、0；巡逻机在时逐级降到底并保持在 0，不在时遇到乙机到 B2 就升一级，最高升到 2。乙机每三拍循环一次。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 每一行是一个状态，写着耗多少电、遇到什么条件就去哪个状态。两条都成立，走前一条。都不成立，就留在原地。 | `row:A.0` | `next` |
| 2 | 乙机负责发出噪声，每三拍来一次，需要三个状态。点「＋」再加两个。 | `add:B.state` | `work:three` |
| 3 | 只有冒出噪声的那一拍耗电 1。把最后一个状态的耗电改成 1。 | `cell:B.2.v` | `work:burst` |
| 4 | 乙机谁也不看，一拍走一步：三行的条件都选「总是」。 | `cell:B.0.c1` | `work:ring` |
| 5 | 甲机和乙机两台状态机听同一个时钟，时钟一跳，两台同时往前走，谁也不等谁。 | `block:B` | `next` |
| 6 | 把这两台机器各自算出来的耗电加起来，才是电网表上真正看到的读数。 | `pic` | `next` |

**Reference verdict**　不管巡逻机怎么来、怎么走，全都测试过了，一拍不差。

### 5.3 vhdl-3 拿一万个倒霉情况轰它

- Client 地下同盟质量组. Brief (owner's): 编写自动化 Testbench，不再靠手拨开关验货，而是自动注入掉电毛刺、畸形暗号、连续断网、时钟抖动等上万组边界激励。
- Goal (41): 「六块板子里藏着两块坏的。写好一个测试台，在一万拍内把两块坏板都抓出来，好板子一块也不冤枉。」
- The board: in RST, LINK, CODE (8); out CNT (0–15), DOOR. 规格书, shown on the sheet:
  1. 掉过电（RST = 1），下一拍 CNT = 0，DOOR = 0。
  2. 断着网，CNT 每拍多 1，数到 12 为止都得准，再往后各家随便；连着网，下一拍 CNT = 0。
  3. 来了好暗号 A5，下一拍 DOOR = 1；来了畸形暗号，下一拍 DOOR = 0；没人喊，DOOR 随便。
- 倒霉事 (palette): 连续断网 n, 联网 n, 时钟抖动 n (beats of 6 ns instead of 10, everything else unchanged), 掉电毛刺 (RST for one beat), 畸形暗号 (one beat, the
  next of 254 from a shift register with feedback, seed 2A), 好暗号 (one beat A5). A round is played from first to last, then again, until 10 000 beats are full.
- 规矩: 每当 (掉过电, 断着网, 连着网, 来了好暗号, 来了畸形暗号, 时钟一跳), 下一拍 (CNT = 0, CNT 多 1, DOOR = 1, DOOR = 0): 24 possible rules.
- The six sealed boards (`tools/design-v19/keepers.vhd` has them in VHDL): 1 good, stays at 15. 2 good, stays at 12. **3 bad: the carry into the fourth bit needs
  8 ns; a beat of 6 ns at CNT = 7 while the net is down gives 0.** 4 good, goes on from 15 to 0. **5 bad: a power cut in the beat right after the code
  5A (A5 with its halves crossed): the lock never opens again.** 6 good, stays at 13, and its door stays as it is until the next code.
- Passed: both bad boards break a rule, no good board does.
- Start: what 小伏 did until today: 连续断网 3, 联网 1, 好暗号, one rule 来了好暗号 → DOOR = 1. Nothing is found.
- Reference: 好暗号, 连续断网 6, 时钟抖动 1, 畸形暗号, 掉电毛刺; rules 断着网 → CNT 多 1, 来了好暗号 → DOOR = 1. Board 3 is caught in beat 19, board 5 in beat 2392.
- Par 7 / 2400. Each of the five mishaps is needed (without any one of them a bad board gets through), and of the 24 rules exactly one catches
  board 3 without accusing a good board and exactly one board 5. So 7 cards are the least; 84 benches of seven cards pass (a round counted once, wherever it begins). 5A is the 239th bad code, so
  the round decides the speed: 10 beats (twelve benches) 2392–2398, 11 beats 2631–2639, 12: 2870–2879, 13: 3109–3119. Ten beats need the thought that the good code
  is itself one beat of the outage. Longer rounds than 13 count past 12 and accuse board 2.

| wrong answer | what the game says |
|---|---|
| 拨两下开关，灯一亮就喊过关 | 3 号板混过去了。要是把它装到门上，断网断到一半，时钟一抖，CNT 就会掉回 0。还有 5 号也混过去了。 |
| 一条规矩也没有 | 还没有写规矩：这样不管板子做什么都不算错。先写一条规矩吧。 |
| 什么也不灌 | 一件倒霉事也没往里灌，跑满一万拍也是白跑。 |
| 断网断太久：好板子各走各的也算错 | 冤枉了 2 号：第 15 拍，断网时 CNT 数过了 12。规格书只管到 12，再往后各走各的。 |
| 自己加的规矩：没人喊话门就得关 | 冤枉了 1 号：第 2 拍它没守“每当时钟一跳，下一拍 DOOR = 0”，可规格书没这么说。 |
| 抖动早了一拍 | 3 号板混过去了。要是把它装到门上，断网断到一半，时钟一抖，CNT 就会掉回 0。 |
| 畸形暗号和掉电之间隔了一拍 | 5 号板混过去了。如果装上门：有人把暗号两半念反了，下一拍就掉电，从此谁来都不开门。 |
| 只查断网数数，不查开门 | 5 号板混过去了。如果装上门：有人把暗号两半念反了，下一拍就掉电，从此谁来都不开门。 |
| 只查复位 | 3 号板混过去了。要是把它装到门上，断网断到一半，时钟一抖，CNT 就会掉回 0。还有 5 号也混过去了。 |
| 一圈太长，畸形暗号喊不完 | 5 号怕的那个畸形暗号还没轮到：一圈太长，一万拍只喊了 218 个，一共有 254 个。 |

**Stars**　★ 通过全部测试 · ★ 卡片 ≤ 7 张 · ★ 两块都抓到 ≤ 2400 拍

**Hints**

1. 先立规矩，再灌倒霉事。规格书里的每一句话，都能改写成一条“每当……就必须……”的断言。要是没有规矩，灌再多倒霉事也查不出毛病。
2. 两块坏板都怕两件倒霉事凑到一起：3 号板怕断网数数时时钟抖动，5 号板怕畸形暗号刚进来就掉电。而且事后还得再来一次好暗号，才能看得出门开不开。
3. 规矩只需要两条：连续断网时计数就得多 1，来了好暗号就得开门。畸形暗号要紧挨着掉电放。3 号板怕 CNT 从 7 跳到 8 的那一拍正好抖动，从掉电开始算，连续断网该断几拍？
4. 试着把这一轮的开头接在上一轮的结尾看。掉电之后紧跟的好暗号也占了一拍，要是漏数了这一拍，时钟抖动就会晚到一拍。
5. 好暗号之后再连续断网六拍，下一拍安排一次时钟抖动；再把畸形暗号和掉电毛刺排在末尾，让下一轮开头的好暗号立刻去试门。
6. 循环排列好暗号、连续断网六拍、时钟抖动一拍、畸形暗号和掉电毛刺。两条规矩分别检查断网时计数是否递增，以及好暗号之后门是否打开。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 定好的规矩每一拍都会检查一遍，哪块板子破了规矩，测试台就会当场报错。 | `block:laws` | `next` |
| 2 | 你排好的倒霉事会从前往后挨个灌进去，灌完一圈再重新来一圈，一直灌满一万拍。 | `block:acts` | `next` |
| 3 | 规格书里没有写死的地方，好板子也可能各走各的路，所以不要拿那种地方来立规矩。 | `pic` | `next` |

**Reference verdict**　3 号第 19 拍露馅，5 号第 2392 拍露馅，四块好板一次也没冤枉。

### 5.4 vhdl-4 不能只信一本账 (boss)

- Client Latot 档案（附注）. Brief (owner's): 实现“双通道交叉核验日志”模块：关键告警与身份操作必须同时写入隔离的两套校验记录，单方改动立即报错。在此揭开 Δ 当年输掉官司的真相。
- Goal (46): 「每次告警或身份操作，两本账在同一拍各记一页。只要一方被改，另一方当场亮红灯，一直亮到两把钥匙一起按下。」
- The module CHANNEL (one side): in ALM, WHO, K1, K2, EV (4), OTHER (12 = three pages); buffer MINE (12), RED. The board LEDGER holds it twice. Free: the six wires
  OTHER, MINE, RED of 一号账房 and 二号账房 (BOOK1, BOOK2, RED1, RED2; the other pins are the same on both sides) and the inside: 「记一页」 (`MINE <= MINE(7 downto 0) & EV when
  rising_edge(CLK) and … = '1';`), 「当…否则」, 「一个门」, 「寄存器」, S1–S4.
- What must be seen: an alarm or an identity operation is in both books after the edge, anything else in none; when a page of one book is changed, **the lamp of
  the other side** lights in the same beat (one beat later is right, too: ★★), stays on when the page is put right again or has left the book, and goes out
  after both keys were pressed together. The lamp of the side that was changed is not judged: who owns that side owns its lamp. No false alarm.
- Tests, beat by beat (a alarm, w identity, b both, . chatter, with the number; k1 k2 kk keys; `1:0^5`: in book 1 the newest page is changed by 5):

| day | beats | note on the sheet |
|---|---|---|
| 平常的一天 | a3 w7 .5 b12 k1 .9 a6 k2 w1 kk .2 w14 | 告警、身份操作各记一页，闲聊不记。没人动账，灯不亮。 |
| 改一号账 | a3 w7 b12 1:1^9 .5 a6 w2 b8 .4 kk .1 a5 | 一号账被改了一页，二号当场亮灯。那页翻出去了，灯还亮着。 |
| 改二号账 | w5 a9 2:0^6 .1 a4 .8 w13 b2 kk .7 w3 | 换一边改，这回该一号亮灯。 |
| 改完又改回去 | a3 w7 1:0^1 .5 1:back .5 .2 a11 .6 kk .3 w9 | 只歪了一拍就改回原样，灯也不能灭。 |
| 一把钥匙，两把钥匙 | b10 a4 2:2^3 .6 w8 a1 b15 k1 k2 k1 kk .5 a7 | 一个人按钥匙，灯照亮；两个人一起按，灯才灭。 |
| 换个时候、换一页改 | 7 beats × 2 sides × 3 pages × 15 values = 630 days | |

- Start: nothing wired, nothing written.
- Reference: `S1 <= ALM or WHO;` 「记一页」 with S1; `RED <= '1' when MINE /= OTHER else S4;` `S2 <= K1 nand K2;` `S3 <= RED and S2;` `S4 <= S3 when rising_edge(CLK);` ONE: OTHER => BOOK2,
  MINE => BOOK1, RED => RED1; TWO the mirror.
- Par 6 / 0. Recording needs two statements; the lamp needs four (exhaustive over the functions of three). With the lamp behind its register (`RED <= S4 when
  rising_edge(CLK);`) it is as short, right, and one beat late: ★★. The order of the statements never matters (checked).

| wrong answer | what the game says |
|---|---|
| 还没接线 | 一号账房：OTHER 还没接。 |
| 两边都写一号账 | 两边都往 BOOK1 上写，撞车了。 |
| 自己看自己的账 | “改一号账”第 5 拍：一号账被改了一页，二号的灯没亮。它看的 OTHER 就是自己的账。 |
| 只记告警 | “平常的一天”第 3 拍：一号账应为 0 3 7，实际是 0 0 3。 |
| 灯不记事：改回去就灭了 | “改一号账”第 7 拍：二号的灯自己灭了，两把钥匙还没一起按。 |
| 一把钥匙就灭灯 | “一把钥匙，两把钥匙”第 8 拍：一号的灯自己灭了，两把钥匙还没一起按。 |
| 没有灭灯的办法 | “改一号账”第 10 拍：两把钥匙一起按过了，二号的灯还亮着。 |
| 灯自己等自己，没有寄存器 | RED 绕了一圈又在等自己，中间没有寄存器，谁也停不下来。 |

**Stars**　★ 通过全部测试 · ★ 语句 ≤ 6 句 · ★ 亮灯延迟 ≤ 0 拍（当拍就亮）

**Hints**

1. 两间账房共用同一个模块，但是接法要交叉起来：各自记自己的账，检查的时候看对方的账。要是一直跟自己对账，那永远都对得上。
2. 记一页那句话需要一个“该不该记”的条件，就是告警或身份操作。红灯有两个理由亮起来：两本账不一样，或者刚才已经亮过；“刚才”得用寄存器记着。
3. 一共六句就够了。寄存器存的是红灯状态，但两把钥匙一起按时要存 0：先用与非门检查两把钥匙，再和红灯合起来。如果想当拍就亮灯，红灯该接在寄存器前面还是后面？
4. 先顺着两根账线检查一遍：一号账房的 MINE 要和二号账房的 OTHER 接同一本账。如果一间账房读的就是自己写的，怎么改都比不出差别。
5. 把“两本账不相等”的结果直接送到红灯，不要先等时钟。两本账相等的时候，再去看上一拍存在寄存器里的灯状态，存下一拍之前记得先检查两把钥匙。
6. 让一号账房和二号账房交叉读账，由告警或身份操作触发记一页。两本账不等时立即亮红灯，相等时沿用寄存器里的记忆位；记忆位在两把钥匙同时按下时清零。

**Guide**

| bubble | text | points at | goes on when |
|---|---|---|---|
| 1 | 同一个模块用两次，两个账房各放一个。OTHER 是对方的账，MINE 是自己的账，RED 是自己的灯。 | `block:port` | `next` |
| 2 | 账房内部的逻辑只需要写一遍，两边都会照着同一套规矩来做。 | `block:body` | `next` |

**Reference verdict**　改了 630 次账，每次对方都当场亮灯。

## 6. Where the game is simpler than the real thing

- VHDL-93 also allows names with other Western letters and `\…\` names; the game says letters, digits, underscore.
- Two writers of one `std_logic` (or of one book), a signal nobody writes, an output pin left `open` and an empty architecture are legal VHDL (the values
  are X and U); the game stops there with the reason, because the result is never what was meant. A ring of statements without a register is legal, too,
  and refused; so is an arrow without a goal (the text shows `null;`).
- The delay of vhdl-1 is an estimate with the game's own gates, not what a synthesis tool of the 1980s would make.
- 5A and the slow carry are invented faults of a usual kind: an illegal state that a reset does not clear, and a path that is too slow for a short beat.
- A pause between two boards, the shape of a glitch and metastability are left out: RST and CODE change at the beginning of a beat only.
- vhdl-4 changes a register from outside, which no VHDL statement can do; it stands for the hand on the server of the story.

## 7. Adaptations of the owner's text

None. Titles without the bracket (as on the other tiers), briefs, dialogues and 历史档案 word for word. Checked against the levels: three names of the reset pin
(vhdl-1), 一起通电干活 and Moore's output (vhdl-2), 两个隐藏虫子 and the 10 000 beats (vhdl-3), two books, 单方改动立即报错, 模拟篡改立刻爆红 (vhdl-4).

## 8. Checks

- `node tools/design-v19/check.js` tests the score limits, the VHDL reader and writer, the exhaustive traces and the six boards.
- `node --test tests/workbenches.test.js` covers all four references, bad examples and alternate answers. It checks the priority of simultaneous conditions.
- Build with `node build.js`, then run `node tests/e2e-vhdl.js` for the guided steps, failure replay, editing and real card selections on a desktop, a short laptop and three portrait phones. `node tests/e2e-workbenches.js` covers shared controls and the per-level help.


## 9. Questions, decided

1. One engine with four tasks or two kinds of stage? One: cards, strip and text are the same; a task is a list of blocks and a judge.
2. Free text only? No: every level can be solved by tap; typing is read with the line and the word that is wrong.
3. Is vhdl-1 only filling in? The ports are (that is the lesson, and they are guided); the inside has several right answers and two speeds.
4. Board 2 stops at 12. This separates short programs from quick detection, so the two extra stars measure different things.
5. The first failure describes the symptom. It leaves the exact counter value and stimulus sequence to be found. The reference verdict records the two detection beats.
6. May the lamp of the attacked side be asked for? No: whoever can write that book can put out that lamp. It is the point of the level.
