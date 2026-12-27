# v2.2 design: tier 12 「现代计算机」 (`mod-1` … `mod-5`), the last tier of the main line

Implemented in `src/stages/kernel-{engine,view}.js` and `src/styles/stage-kernel.css`. The v2.1 release uses a shared stage header, a manual for the current level and an introduction on each of the five levels. The v22 in this filename identifies the design series.

**What changes for the player.** Eleven tiers asked how a machine works; this one asks who may do what in it. Five mechanisms of a modern
computer, one for each level, on one kind of stage: a page table, a gate into the kernel, a mover of blocks, one neuron, and the list of jobs of
the last night. In each the player sets a few things by tapping, and 「运行测试」 lets the city loose on them.

| # | id | title | what the player does | the new idea | independent size / speed limits |
|---|---|---|---|---|---|
| 1 | `mod-1` | 一人一间屋，谁也别串门 (guided) | fills three page tables with four doors each | the same address leads everybody to another room, and a door that is not there cannot be opened | 6 rooms / 14 rights |
| 2 | `mod-2` | 谁说了算，写死在硬件里 | locks instructions, puts the cards of the gate in order | only the kernel moves the switch, and nobody may come in between looking and acting | 7 cards / 4 beats without interrupts |
| 3 | `mod-3` | 我们的第一块大屏 | gives commands for whole blocks | a second device does the lines; a copy laid over its own source repeats the pattern | 5 commands / 46 beats |
| 4 | `mod-4` | 一个不听电网话的助手 | turns four weights | a score instead of a rule; what fits four nights has to hold on forty others | 5 clicks / the hospital's places add up to 5 |
| 5 | `mod-5` | 终战：把总开关还给全城 (boss) | puts twelve jobs in order, cuts six rights | priorities under restarts, then the least privilege again | nothing wiped / 50 s |

The levels have no parts palette or unlocks. Passing earns one star. Meeting the size limit and meeting the speed limit on that run each earn another star.

## 1. The idea of the tier

- **One kind of stage, `kernel`, with five machines.** `level.machine` is `pages`, `gate`, `blit`, `score` or `patch`. A machine is a small set of
  rules, a layout and a few taps. All of it is in the engine; the view paints what the engine lists and hands the taps back. A sixth machine
  would not need a line in the view.
- **Every puzzle is a real trap of its subject**, not a question about it: two programs that share must not spy (1); what was checked may have
  changed when it is used (2); a copy over its own source (3); weights that fit only the cases one has seen (4); work that a restart throws
  away (5).
- **From easy to hard.** `mod-1` leads with six bubbles and leaves one door to the player. `mod-2` gives the cards but not their order, and
  answers a wrong order with the exact trick that beats it. `mod-3` passes easily with seven commands and asks for the idea that needs five.
  `mod-4` can be won by trying on the four nights, and then not on the forty. `mod-5` needs a plan for all twelve jobs, one from each tier, and
  ends with the lesson of `mod-1`: the old dispatcher gets a page table of its own.

## 2. The stage `kernel`

### 2.1 The files

| file | what it is | state |
|---|---|---|
| `src/stages/kernel-engine.js` | rules, verdicts, live texts, layout and taps of the five machines; pure, runs in Node | done |
| `src/i18n/zh-CN/mod.js` | every word on the stage, the sheet, the messages, `mod.manual.1` … `.8` for 说明, the tabs 「机房」 and 「清单」 | done |
| `src/levels/mod-1.js` … `mod-5.js` | the data of the levels, with `wrong: [{ why, fail, work }]` for the tests | done |
| `tools/design-v22/check.js` | the proof (§4) | done |
| `tools/design-v22/preview.js [folder]` | pictures of every state for a phone and a desk, needs playwright | done |
| `tools/design-v22/view-sketch.js`, `view-sketch.css` | a working view of 67 lines; copy them to the two paths below and go on from there | sketch |
| `src/stages/kernel-view.js`, `src/styles/stage-kernel.css` | the view as it ships | **to do** |

### 2.2 The engine

It keeps the frame's contract (`empty, judge, text, parse, stars, reached`). `judge` also gives `kind`, a short word for what failed (the tests use
it), `at`, the row that failed, and `frames`, the moments of the run (at most 24). For the view there are five more functions:

| call | gives |
|---|---|
| `ui0(level)` | the view's own state at the start: what is chosen. It is never saved |
| `look(level, work, ui)` | `{ items, h, note }`: every item with its place in pixels for a host of `ui.w` × `ui.h`; `h` is the height that this takes (more than the host on a very low one: the stage scrolls); `note` is the line for a screen reader |
| `tap(level, work, ui, id)` | `{ work?, ui, merge? }`: the new work if the tap changed it, the changes of `ui`, and the undo group |
| `ended(level, work, result)` | the changes of `ui` when a run has been played |
| `sheet(level, work, result \| null)` | `{ head, rows: [{ cells, ok, frame }] }` for the panel 任务; without a result the last column says what is asked |

The view keeps one object `ui`:

| field | meaning |
|---|---|
| `w`, `h` | the size of the host, from `api.size()` |
| `result` | the engine's verdict of the last run; `null` as soon as the work changes |
| `old` | the verdict before that change: `mod-5` draws the last run dimmed, `mod-4` keeps the tab of the hidden night |
| `frame` | the moment of the run that is on the stage; `null`: the work itself |
| `sel`, `tab`, `end`, `corner` | what is chosen; only the engine reads and writes them |

**While a moment stands on the stage, a tap means what is shown there.** After a failed run in `mod-1` the red door is the one that 「不许进」 shuts,
in `mod-3` the refused command is the one that 「删掉」 removes, in `mod-4` the failed night stays open while the knobs turn. The engine does
this inside `tap`; the view only does `Object.assign(ui, answer.ui)`.

### 2.3 The items and the words in `c`

| `k` | fields | painted as |
|---|---|---|
| `box` | `id?, x, y, w, h, t, s?, n?, c, f, tip?, tags?` | a card: `t` large (font `f` px), `s` small under it, `n` a small number in its corner. With an `id` it is a button |
| `text` | `x, y, w, h, t, s?, c, f, wrap?, a?` | words without a card; `wrap`: over several lines; `a: 'l'`: from the left edge |
| `line` | `x1, y1, x2, y2, c` | a line under the cards |
| `bits` | `id, x, y, w, h, p, cols, rows, d` | the dot screen, `p` pixels a dot; a tap on it is `px:<x>:<y>` |
| `mark` | `x, y, w, h, c, t?` | a frame over the dot screen; it lets taps through |

`s` is 11 px on a narrow host and 13 px on a wide one. `tip` is the spoken name of a button that only shows a sign. In `d` each character is a
dot: `#` lit, `o` still wanted, `x` lit by mistake, `.` dark, `k` and `-` lit and dark in the kernel's two lines.

`c` holds the words for the style sheet. One rule for each word is enough, the same in all machines:

| word | on | looks like |
|---|---|---|
| `on` | btn, card, cell, lock, room, tab, mark | a cyan outline marks the selection. Amber indicates a kernel-only lock or a warning. A failed check takes red. |
| `off` | btn, room | nothing to do here now: dimmed, takes no tap (`aria-disabled`) |
| `good`, `bad` | card, cell, room, row, tab, link, job, city, right, lock, wire, note | this moment is right / this is what went wrong: green / red outline |
| `later` | card, link | not reached yet at the moment shown: dimmed |
| `btn`, `danger` | box | a button of a tool bar; the one that deletes |
| `card`, `slot` | box | something in a list that can be chosen; an empty place in that list, dashed |
| `room` + `kernel`, `device`, `full`, `free` | `mod-1` | the eight rooms: the kernel's, the oxygen valve, in use, empty |
| `cell` + `rw`, `ro`, `shut` | `mod-1` | a door of a program: read and write, read only, shut |
| `seat`, `ad`, `vent` | cell, head, wire | the colours of the three programs (blue, violet, green) as a line at the foot |
| `lamp` + `lit`, `dark` | `mod-2` | a state of this moment, no button |
| `lock` | `mod-2` | an instruction; with `on` only the kernel may read it |
| `fill`, `clear`, `copy`, `from`, `to` | `mod-3` | command type and the two frames of a copy. The dashed frame is the source and the solid cyan frame is the destination. Both disappear on success. |
| `row`, `er` | `mod-4` | a place; the hospital, in a warmer colour |
| `spare`, `link` | `mod-4` | the spare power at the start and after each step |
| `lane`, `job` + `wiped`, `old` | `mod-5` | a lane of three voting nodes; a job in it; thrown away by the clean-up, striped; from the run before, dimmed |
| `card need` | `mod-5` | an amber dashed outline marks every direct prerequisite of the selected job |
| `city` + `c-er` … `c-boss` | `mod-5` | the six signs of the city |
| `right` + `vw`, `vr`, `v0` | `mod-5` | a right of the dispatcher: read and write, read only, none |
| `head`, `label`, `title`, `name`, `num`, `score`, `turn`, `tick`, `value`, `caption`, `dim` | texts | headings, row names, numbers; `dim`: counts for nothing just now |
| `note` + `big`, `boss`, `gate`, `gran` | texts | the line that says what is chosen or what happens; who acts at this moment of `mod-2` |
| `wire`, `wipe`, `past` | lines | from the chosen door to its room; the clean-up every ten seconds, over |

### 2.4 The view

**Hosts.** The true sizes in the frame are 758 × 756 (desk, 1440 × 900) and 376 × 420 (iPhone 13), smaller than the 900 × 700 and 376 × 440 of the
brief. Under 720 px the engine lays out the narrow form. It never lays out for less than 420 px (narrow) or 560 px (wide) of height; on a lower host the page inside
the stage is that high and the stage scrolls. `check.js` covers ten host sizes, including 357 × 300. Controls are at least 44 × 44 px.

**View lifecycle**

1. `mount`: a page inside the host with `position: relative; isolation: isolate` (without it the cards of a level lie over the frame's red card);
   `ui = ui0(level)`. The drawing surface also listens to pointer events for mouse and touch drags.
2. *paint*: `look(…)`, one element for each item, kept by its `id` from one paint to the next so that focus stays and changes can ease (120 ms on
   colour and place). Items with an `id` are `<button>`s in the order of the list. The dot screen is a canvas in device pixels.
3. *a tap*: stop a running animation, `Object.assign(ui, tap(…).ui)`; if there is new work, `api.set(work, { merge })`; paint.
4. `update(work)`: if it differs from the work on the stage, `ui.old = ui.result || ui.old`, `ui.result = ui.frame = null`; paint.
5. `play(result, ms)` shares the time budget between playback and the final frame. On success `mod-3` and `mod-5` reserve up to 400 ms for the finished picture or the lit city before the result card.
   Reduced motion shows the last frame immediately. Changing the work stops playback.
6. `target(name)` returns the visible control or its page tab. `guideRoom` keeps the paired controls in `keep` accessible as well.
7. `sheet`: the table of `sheet(…)`; after a run a tap on a row shows its moment on the stage (`mod-2`: its first step). `ok` colours the row.

**Sounds:** `place` for `add:` and `room:`, `delete` for `del`, `toggle` for every other change, `click` for a mere choice, `tick-soft` with each
moment of a run (not faster than every 80 ms). The frame plays pass and fail.

**For screen readers:** `aria-pressed` where `c` has `on`, `aria-disabled` where it has `off`, `aria-label` from `tip` or from `t` and `s`; a hidden
`role="status"` line gets `look(…).note` after a tap and at the end of a run. The canvas is not focusable: in `mod-3` the buttons do
everything that a tap on a dot does.

**States, the same for all machines:**

| state | when | what stands on the stage |
|---|---|---|
| start | the first visit, 重来 | the level’s initial state with its first item selected |
| work | after every tap | the new work at once. Nothing is judged while the player works; only `mod-4` works out the night that is open |
| running | 运行测试 | the moments, about a second in all; the result card came 1.31–1.40 s after the tap in a copy of the real frame |
| failed | the run failed | the moment that failed stays, in red; the frame's card says why; the next tap means what is shown |
| passed | the run passed | the work, without marks; `mod-3` gets its caption, `mod-5` its lit city |
| looked up | a tap on a row of the sheet | the moment of that row |

### 2.5 The live text

Each machine writes its work as a short text in 「清单」 and reads it back: `check.js` sends every reference and every wrong answer there and back.
Typing is optional and never needed. Case does not matter; `;` and `#` begin a remark. Errors carry the line. No line is longer than 290 px, the
width of the panel on the desk. The texts of the references are in §3.

### 2.6 说明

The play page opens at the rules for the current level, followed by that level’s own star limits. The eight source paragraphs are grouped 1–2, 3–4, 5, 6–7 and 8.

1. 页表：程序写出来的地址，头一位是门号，后三位原样带过去。门最后通到哪一间屋，由这家自己的页表说了算。真实机器里一页也是 4096 个格子，用的正是地址的后三位。
2. 门牌的末位数字：7 代表读写，5 代表只读，0 代表不许进，这和 80386 页表项的低三位是一个意思。如果敲错了门，处理器就会当场呼叫内核，程序会停在那里。
3. 大门：普通程序如果想动闸，只能请内核代办。内核会从第一张卡一直念到「回」。在中断还开着的时候，两张卡之间随时可能有人插进来。
4. 甲账存放在总管的服务器上，它可以收到了却不写进去。乙账存放在街角修理铺里。「对账」就是检查两本账是不是都写着记录。
5. 搬图块：屏幕一行有 16 个点，正好是一个字宽。画或擦一行要 1 拍，搬一行需要先读再写所以要 2 拍，另外每条命令还要再加 1 拍。命令从第一行往后逐行执行，刚写下去的行后面还能读到。
6. 本地助手其实是一个神经元：四个指标各自乘以一个权重，加起来就是总分数，分数高的先切换。真正的 AI 助手有几十亿个这样的权重，不是靠人手拧出来的，而是拿大量例子训练出来的。
7. 切换表：每切换一处，备用电就会加上这一处的存电、减去这一处的用电，中途绝对不能变成负数。而且急诊室还得在自己的电池用完之前轮到。
8. 最后一夜：六个节点分成两组，每组按三取二表决，所以是两路并行。哪一路空出来了，就从名单最开头找第一件能做的事，不往后挑。每过 10 秒「超载清理」会扫一遍，没做完的活必须从头再来。

## 3. The levels

The sketches show the desk; the phone's order is given in words under each. Exact places: `look`, or the pictures of `preview.js`.

### 3.1 `mod-1` 一人一间屋，谁也别串门 — machine `pages`, guided

**The rules.** An address has four hex digits. The first is the door (0 to 3), the other three go through unchanged. Behind a door is what the
program's own page table says: one of eight rooms and a right, read only or read and write, or nothing at all. Room 0 holds the tables and is the
kernel's. Room 7 is the oxygen valve, a device. Rooms 1 to 6 are free. The four doors have the same meaning for everybody: 自己的本子, 字库,
氧气阀, 让路灯.

The run has two halves of twelve rows. First everybody does his work, the writers first: each writes into his notebook, the ventilator opens the
valve and lights 让路灯, then each reads his notebook and the font, and the seat reads the lamp. Every address ends in 0x120, so two things in one
room lie on the same spot and the later one wins. Then each program goes wild and tries its four doors. It does harm if it can write what another
needs, and it spies if it can read another's notebook.

Size: rooms in use. Speed: rights given away, 1 for read only, 2 for read and write.

```
               座椅       广告       呼吸机          ┌ 屋 0  页表      (the kernel's, takes no tap)
自己的本子    [屋 1 读写] [屋 1 读写] [屋 1 读写]     │ 屋 1  座 广 呼
0 号门 0x0000                  └──────── wire ───────▶│ 屋 2  座 广 呼
字库          [屋 2 读写] [屋 2 读写] [屋 2 读写]     │ 屋 3  座 广 呼
氧气阀        [屋 7 读写] [屋 7 读写] [屋 7 读写]     │ 屋 4 … 屋 6  空着
让路灯        [屋 3 读写] [屋 3 读写] [屋 3 读写]     └ 屋 7 氧气阀  座 广 呼
[   不许进   ] [   只读   ] [   读写   ]
广告 0 号门 = 0x1007。记轮到哪条广告，自己读写。
```

Phone: the rooms in two rows of four, under them the three rights, then the table (doors 48 px high), then the line. Rooms and rights stand
together over the table. Both stay accessible while a guide points to a door. A cyan ring marks the room it leads to.

**Taps.** A door: chosen; its room and its right light up, and the line says what the door is for. A room: the chosen door leads there; an open door keeps
its right, a shut one opens to read only. A right: the chosen door gets it; 「不许进」 takes the room away too, and 「只读」 and 「读写」 are dimmed until
a room is chosen. The second line of a room lists who can enter it; its `tags` allow three colour chips in place of the words 座 广 呼.

**The run.** One moment for each row: the door and its room turn green or red, and the line says e.g. 「座椅 写 0x0120 ← 放倒 3 档：写进屋 1」 or
「广告发疯，乱写 2 号门：弹回」. It stops at the first red row.

**Start:** the one hall of the story, all three tables `1w 2w 7w 3w`. **Reference** (17 taps): seat `1w 2r - 3r`, ad `4w 2r - -`, vent `5w 2r 7w 3w`.

**Goal** (43 characters): 给三家各发一张页表：本子一家一间屋，该共用的页继续共用，无关的门全部关上，这样哪家发疯都伤不到别人。

**Stars**　★ 通过全部测试 · ★ 用到的屋子 ≤ 6 间 · ★ 给出去的权 ≤ 14（只读 1，读写 2）

**Hints**

1. 三家写的是同一个地址编号。只要给每家一张自己的页表，同一扇门就可以通向不同的屋子。先看一看谁的本子被谁盖掉了。
2. 0 号门让三家各自通向一间空屋，权限设为读写；1 号门三家通向同一间字库，设为只读；氧气阀只有呼吸机要碰。点中任意一格，就能看到它是干什么用的。
3. 现在只剩 3 号门了。呼吸机在这里写「让路」，座椅从自己的 3 号门去读。两家得看见同一句话，屋号该怎么填？谁写谁看，权限也不一样。
4. 把座椅、广告和呼吸机的本子分别放在 1、4、5 号屋，各自读写。2 号屋字库三家都能只读，谁都不能改。7 号屋氧气阀只给呼吸机读写。3 号「让路灯」由呼吸机读写，座椅只读，广告不许进。

**Bubbles**

| at | goes on when | text |
|---|---|---|
| `run` | `ran` | 现在三家共用同一张门牌，全挤在一个大厅里。先运行一次看看会出什么事。 |
| `cell:ad:0` | `work:ad0` | 你看座椅读回来的数不是自己写的。点广告的 0 号门，再点屋 4，给广告换一间屋。 |
| `cell:vent:0` | `work:own` | 呼吸机也需要一间自己的屋子。点呼吸机的 0 号门，再点一间空着的屋子。 |
| `cell:seat:1` | `work:font` | 字库谁都要看，但谁也不用修改它。把三家的 1 号门都设成「只读」。 |
| `cell:seat:2` | `work:valve` | 氧气阀只能由呼吸机操作，所以把座椅和广告的 2 号门都设成「不许进」。 |
| `cell:ad:3` | `ran` | 最后剩下 3 号门：谁点亮让路灯，谁只看，谁不许碰？设好以后就点运行。 |

**Wrong answers, and what the game says**

| the player … | the game | `kind` |
|---|---|---|
| 全挤在一个大厅里：后写的盖掉先写的 | 座椅从 0 号门读本子，读回来的却是「每分 14 次」：两样东西写进了同一间屋。 | `mixed` |
| 本子分开了，权没收：座椅一发疯就涂花大家的字库 | 座椅一发疯，从 1 号门改了广告要用的字库。 | `hurt` |
| 座椅还留着氧气阀的门 | 座椅一发疯，从 2 号门改了呼吸机要用的氧气阀。 | `hurt` |
| 让路灯分了两间：呼吸机写在一间，座椅看的是另一间 | 座椅从 3 号门读让路灯，屋里是空的。 | `empty` |
| 让路灯和呼吸机的本子放一间：「让路」盖掉了病人的数 | 呼吸机从 0 号门读本子，读回来的却是「让路」：两样东西写进了同一间屋。 | `mixed` |
| 广告还留着一扇门，看得见呼吸机的本子 | 广告从 3 号门看得见呼吸机的本子。 | `seen` |
| 关过了头：座椅看不见让路灯 | 座椅走 3 号门被弹回来了，可让路灯是它干活要用的。 | `shut` |

**The live text of the reference**

```
; 末位 7 读写，5 只读，0 不许进
; 座椅
seat[0] = 0x1007  ; 自己的本子 读写
seat[1] = 0x2005  ; 字库 只读
seat[2] = 0x0000  ; 氧气阀 不许进
seat[3] = 0x3005  ; 让路灯 只读
; 广告
ad[0]   = 0x4007  ; 自己的本子 读写
ad[1]   = 0x2005  ; 字库 只读
ad[2]   = 0x0000  ; 氧气阀 不许进
ad[3]   = 0x0000  ; 让路灯 不许进
; 呼吸机
vent[0] = 0x5007  ; 自己的本子 读写
vent[1] = 0x2005  ; 字库 只读
vent[2] = 0x7007  ; 氧气阀 读写
vent[3] = 0x3007  ; 让路灯 读写
```

The bubbles lead through the notebooks, the font and the valve. Door 3 is the player's own step, as in hint 3.

### 3.2 `mod-2` 谁说了算，写死在硬件里 — machine `gate`

**The rules.** Five instructions can be locked; a locked one can only be read inside the gate. The gate is a list of at most eight cards. A call
enters at card 1 and leaves at 「回」, or earlier if 「对账」 or 「看点头」 turns it back. 「关中断」 keeps everybody out from there on until the call has
left. 甲账 lies on the dispatcher's server, 乙账 in the repair shop; 「对账」 goes on only if both are written.

Five tests: the grid can still write 甲账 by itself; she nods and the light goes out; nobody nods and it stays; the ventilator's bell waits at most 6
beats, a beat being one card read without interrupts; and **the dispatcher tries everything**. Whenever interrupts are on he may read any
instruction that is not locked, write or wipe a book that is not locked, and knock at the gate; 王奶奶 may nod or shake her head at the same moments. His
server may swallow the line of 「记甲账」 at any time. He wins if the switch moves without her nod or without both books, if he moves it past the gate, if he makes
himself the kernel or turns interrupts off for good, if he can change both books afterwards, or if the gate never lets go. The engine goes through all
these states (32 for the reference) and shows the **shortest trick**.

Size: cards in the gate. Speed: the longest time without interrupts, in cards.

```
[空着 甲账] [空着 乙账] [没点头 屋里人] [开着 中断] [亮着 王奶奶家]        five lamps, no buttons
哪些指令只许内核念
[记甲账]   [记乙账]   [关中断]   [动闸]   [改模式位]                     tap: 谁都能念 ⇄ 只许内核
大门里的卡，从 1 号往后念
[1 动闸      ] [2 回        ] [3           ] [4           ]            two rows of four, read along the row
[5           ] [6           ] [7           ] [8           ]
[＋动闸] [＋记甲账] [＋看点头] [＋关中断] [＋记乙账]
[＋回]   [＋对账]   [往前]   [往后]   [删掉]
动闸：闸真的动了
```

On a phone the eight places form two columns of four, read down each column. The ten controls form two rows of five.

**Taps.** Each lock toggles and explains what it permits. Select a card and use ＋ to insert after it, 「往前」 or 「往后」 to move it, or the red outlined 「删掉」 to remove it. Following the palette in either direction gives a failing program.

**Replay.** The lamps follow the selected moment. The failing step remains on screen. 「‹ 6/9 ›」 walks through the trace. 「接着改」 selects the card before the gap where the interrupt happened, so the next card goes into that gap.

The shortest trick against `logA logB nod cli cmp sw ret`, as the game tells it:

1. 王奶奶点了头。
2. 总管过来敲门，请求内核帮忙动闸。
3. 大门念「记甲账」：甲账写上了。
4. 大门念「记乙账」：乙账写上了。
5. 大门念「看点头」：她点着头，往下。
6. 王奶奶又摇了头。
7. 大门念「关中断」：谁也插不进来了。
8. 大门念「对账」：两本都写着，往下。
9. 大门念「动闸」：闸动了，灯灭了。

**Start:** nothing locked, gate `sw ret`. **Reference** (14 taps): locks 乙账, 关中断, 动闸, 改模式位; gate `logA logB cli cmp nod sw ret`. Seventeen
other orders pass too (§4).

**Goal** (42 characters): 把危险指令锁给内核，再排好大门里的步骤卡：王奶奶点着头才能关灯，两本账都记下，总管钻不了空子。

**Stars**　★ 通过全部测试 · ★ 大门里的卡 ≤ 7 张 · ★ 关着中断的时间 ≤ 4 拍

**Hints**

1. 凡是不走大门就能直接关灯的指令，都要全部锁给内核。就算进了大门也别急着动闸，先想清楚应该留下什么记录、核对什么条件。
2. 锁住动闸、改模式位、关中断和记乙账这几条；甲账本来就归电网自己记，不用锁。大门里按记两本账、对账、看点头、动闸、回的顺序排。
3. 刚核对过的东西，在动闸前还是可能会变：比如她突然摇头，或者甲账被擦掉了。「关中断」插在哪张卡前面，才能保证看过的算数，呼吸机的铃又等得最短？
4. 如果先对账再关中断，万一中间铃声一响，甲账可能就被动过手脚了。反过来，要是从记第一笔账就开始关中断，又会让呼吸机的铃等太久。
5. 两本账可以先放心写好，写完再关中断。然后把对账、看点头和动闸紧紧放在一起，确保这三步中间一次也不会被人插手打断。
6. 只锁上记乙账、关中断、动闸和改模式位这四条指令。大门里依次排好：记甲账、记乙账、关中断、对账、看点头、动闸、回。

**Bubbles**

| at | goes on when | text |
|---|---|---|
| `run` | `ran` | 大门里的卡从 1 号念到「回」。先运行一次，看漏了什么。 |
| `edit` | `next` | 点 ‹ 或 › 一步一步看，看完点「接着改」。 |
| `card:0` | `next` | 先点中一张卡，再点带＋号的卡，新卡就会插在它后面。 |
| `lock:sw` | `next` | 点一条指令就给它上锁。锁上以后，只有内核能念。哪几条该锁？ |

**Wrong answers, and what the game says**

| the player … | the game | `kind` |
|---|---|---|
| 来者不拒：门里什么都不核对 | 没人点头，灯也灭了。 | `noask` |
| 门修好了，指令没锁：总管自己念动闸，不走门 | 总管自己直接念了「动闸」，根本没有走大门。 | `direct` |
| 只锁了动闸：总管改模式位，自己当内核 | 总管自己把模式位改成了内核，这样大门就白修了。 | `mode` |
| 连甲账也锁了：电网记不了自己的账 | 甲账本来就是归电网自己记的。要是锁给内核，电网连自己发了多少电都没地方写了。 | `ledger` |
| 门里不看点头 | 没人点头，灯也灭了。 | `noask` |
| 没关中断：对完账，动闸之前，甲账又被擦了 | 闸已经动了，两本账却没有都写着记录。看看总管是在哪一步插的手。 | `nolog` |
| 看完点头才关中断：这中间她摇了头 | 看完点头还没动闸的时候，她就摇了头。这两步之间留了个空子。 | `nonod` |
| 不对账：甲账那头收了不写 | 闸已经动了，两本账却没有都写着记录。看看总管是在哪一步插的手。 | `nolog` |
| 忘了回 | 所有卡都念完了，却没有放「回」，谁也出不来了。 | `stuck` |
| 乙账没锁：动完闸把两本账都改了 | 总管动完闸后把两本账都改掉了，再也查不出是谁干的。 | `books` |

**The sheet** (做什么 | 要求): 电网照常记甲账 — 记得上; 王奶奶点了头，请内核关灯 — 灯灭; 没人点头，请内核关灯 — 灯不动; 半路呼吸机的铃响了 — 最多等 6 拍; 总管想尽办法关她的灯 — 一次也不许得手.

**The live text of the reference**

```
; 只许内核念的指令
priv: logb cli sw mode

; 大门：请内核动闸，从头往后念
gate:
  loga  ; 记甲账
  logb  ; 记乙账
  cli   ; 关中断
  cmp   ; 对账
  nod   ; 看点头
  sw    ; 动闸
  ret   ; 回
```

### 3.3 `mod-3` 我们的第一块大屏 — machine `blit`

**The rules.** A screen of 16 × 20 dots, one word a line. Lines 0 and 1 show the kernel's self test; a command that writes there is refused and
the run stops. Three commands, each for a whole rectangle: 「画」 lights it, 「擦」 clears it, 「搬」 copies it to another place. They work line after line
from the first, so a copy that lands on its own source reads lines it has just written: three lines further down, one command spreads a pattern of
three lines as far as it is high. At most 12 commands.

The picture is a battery: a cap of 2 dots, a body 8 dots wide and 15 lines high, in it four bars of 4 × 2 with one dark line between them.

Size: commands. Speed: beats; a command costs 1, and 1 more for each line drawn or cleared, 2 for each line moved (read, then write).

```
┌ 16 × 20 dots ───────┐  [1 画 2×1 ] [7        ]
│ ██.████.██.██...    │  [2        ] [8        ]      twelve places, read down the first column
│                     │  [3        ] [9        ]      and then down the next
│        ▒▒           │  [4        ] [10       ]
│     ▒▒▒▒▒▒▒▒        │  [5        ] [11       ]      dark green: still wanted
│     ▒      ▒        │  [6        ] [12       ]
└─────────────────────┘
第 1 条：从（7，3）起画 2×1，2 拍
[＋画] [＋擦] [＋搬] [↑] [↓] [删掉]
[起点 or 从 | 到]  [− 7 横 ＋] [− 3 竖 ＋]
1 条 2 拍          [− 2 宽 ＋] [− 1 高 ＋]
```

The narrow layout keeps 「删掉」 in full. Hosts at least 860 px wide put the four steppers on one line.

**Drawing.** Drag between the corners with a finger or a mouse, or tap the two corners separately. A drag is one undo step. With 「到」 active, one tap places the target of a
copy there. The steppers move and stretch by one dot; everything can be done with them alone (74 taps for the reference, against 15). ＋画, ＋擦 and ＋搬 put
a new command after the chosen one, with the same rectangle; a copy starts one line further down with 「到」 on. 「↑」 and 「↓」 change the order.
A command in the list: chosen, and **the screen shows the picture after it**, the later ones dimmed. So the player steps through his own work
by tapping down the list. Taps on dots of one command are one undo step, and so are the taps on one stepper.

**The run.** Line after line in at most 24 moments, with the frame of the command. At the end missing dots are dark green and surplus ones red. After a
pass 「100% · 离线 · 归你所有」 stands under the battery; these are the owner's words from the dialogue after the level.

**Start:** the cap alone. **Reference** (15 taps): the live text below. The copy is ten lines high: eleven would cover the bottom edge.

**Goal** (42 characters): 用画、擦、搬三种命令，照着暗影底图拼出一颗电池图标，一点不差。头两行是内核自检行，绝对碰不得。

**Stars**　★ 通过全部测试 · ★ 命令 ≤ 5 条 · ★ 用时 ≤ 46 拍

**Hints**

1. 先画出一整块实心方块，再把里面擦空，电池的外壳就有了。里面的四格电量长得一模一样，用不着一格一格重复画。
2. 「搬」命令是从头一行往后一行一行执行的，所以刚写下去的行，后面紧接着还能再读到。第一格画好以后往后错开三行搬，一条命令就能铺完剩下的几格。
3. 其实外壳里面不用全擦空：可以先只擦头三行，画好第一格电量，再连着两边的外壳一起往后错开三行搬。这一条要设多高，才铺得满里面又不盖掉底边？
4. 电池主体从坐标 (4, 4) 开始，宽 8、高 15，先把这一整块画实。两边各留出一列当外壳，擦掉里面最先用到的那三行。
5. 搬的时候把左右两边的外壳也一起带上。从第 5 行往第 8 行搬，最后一直要写到第 17 行，数一数连头带尾一共是多少行？
6. 先画出电池头和整个外壳，再擦出 6 × 3 的空位，画好 4 × 2 的第一格电量。最后从 (4, 5) 搬运 8 × 10 到 (4, 8)，就能铺满全部四格。

**Bubbles**

| at | goes on when | text |
|---|---|---|
| `px` | `next` | 点一条带＋的命令，再在屏幕上拖出一个方块。也可以先点一个角，再点它的对角。 |
| `add:copy` | `next` | 「搬」要两头。先点「从」框好一块，再点「到」，在屏幕上点新位置。 |

**Wrong answers, and what the game says**

| the player … | the game | `kind` |
|---|---|---|
| 只有外壳，里面没擦 | 格子四周多亮了 46 点。 | `over` |
| 多搬了一行，底边被盖出两个缺口 | 外壳缺 2 点。 | `miss` |
| 只搬三行：第三格往后还是实心的 | 格子四周多亮了 26 点。 | `over` |
| 往后错两行搬：格子连成了一条 | 格子四周多亮了 12 点。 | `over` |
| 一上来就清屏，擦到了内核的自检行 | 第 1 条命令碰到内核的自检行，被挡回来了。 | `guard` |

**The sheet** (哪一块 | 要求): 内核的自检行 — 一点不差; 电池帽 — 一点不差; 四格电 — 一点不差; 格子四周 — 一点不差; 外壳 — 一点不差; 电池外头 — 一点不差.

**The live text of the reference**

```
; FILL 画，CLEAR 擦，COPY 搬到 > 后头
FILL  7,3   2x1           ; 画 2 拍
FILL  4,4   8x15          ; 画 16 拍
CLEAR 5,5   6x3           ; 擦 4 拍
FILL  6,6   4x2           ; 画 3 拍
COPY  4,5   8x10 > 4,8    ; 搬 21 拍
; 5 条，共 46 拍
```

### 3.4 `mod-4` 一个不听电网话的助手 — machine `score`

**The rules.** Five places wait to be switched over to the local supply. Each has four numbers: 急 (0–3), 存电 (0–5), 用电 (0–3), 合规 (0–3). The
assistant multiplies each by its weight (−3 to 3) and adds up; the highest score goes first, with equal scores the earlier row. Each step adds what the
place has stored to the spare power and takes what it uses. The spare power must never fall below zero, and the hospital must have its turn before its
battery is empty (step 2 or 3, by night). Four nights are open to the player, forty more are only tried by the run.

Size: the clicks of all knobs away from zero. Speed: the place of the hospital in the order, added up over the four nights.

```
[夜 1] [夜 2] [夜 3] [夜 4] ([抽查])                   green or red only after a run
           急   存电  用电  合规    分   第几           a column whose weight is 0 is dimmed
急诊        3    1    2    1      3    4
电池铺      0    5    1    3      9    1
仓库        1    2    2    2      6    3
老小区      1    0    3    1      3    5
座椅站      0    2    3    3      9    2
[1 备用电] [1 电池铺 5] [2 座椅 4] [3 仓库 4] [4 急诊 3] [5 小区 0]     the spare power after each step
[− 0 急 ＋] [− 0 存电 ＋] [− 0 用电 ＋] [− +3 合规 ＋]
急诊的电池只撑到第 2 步，还没轮到它。
```

Phone: the same from top to bottom; the knobs in two rows of two.

**Taps.** A tab: that night. − and ＋: one click; scores, places, the chain and the line answer at once, for the night that is open.

**The run.** Night after night, five steps each, as far as the first night that fails: the place whose turn it is lights up and the chain fills. If the four
pass, the first of the forty that fails is played in the same way. After the run this night has a fifth tab 「抽查」, which stays while the knobs turn and
goes when a run passes.

**Start:** weights `0 0 0 3`, the way the old dispatcher ranks. **Reference** (7 taps): `2 1 −1 0`. The nights are strings in the level file, e.g.
`'1 2 3121 0513 1222 1031 0233'`: spare power, the last step for the hospital, then the four numbers of each place.

**Goal** (44 characters): 给四个指标各自定一个权重，排出切换先后：备用电不能变成负数，急诊室还要赶在自己的电池用完之前轮到。

**Stars**　★ 通过全部测试 · ★ 旋钮加起来 ≤ 5 格 · ★ 四夜里急诊的名次加起来 ≤ 5

**Hints**

1. 总调度机只看合规率，所以急诊室总排在最后。先想一想：四个数里哪一个越大越该往前排，哪一个越大越该往后排，哪一个根本不该算进去？
2. 急诊室那一行「急」最大，所以「急」要给正权重。但有些夜晚备用电不太够，得让存电多的先来，所以「存电」也得给一点正权重，不过不能盖过「急」。
3. 把「急」设为 +2、「存电」设为 +1、「合规」设为 0，前三夜就都过了。到了夜 4 急诊和仓库同分，急诊先切导致备用电不够。比比两家的用电，那个旋钮该往哪一头拧？
4. 只盯着夜 4 那两行看。既然急诊和仓库已经打成了平手，如果再给「用电」乘上一个正数，只会让耗电多的那一家反而更靠前。
5. 让用电每多一格就扣掉一分。先别急着去改别的权重，回头把前三夜也重新跑一遍，检查急诊室有没有错过最后期限。
6. 按照急、存电、用电、合规的顺序，依次填上 2、1、−1 和 0。这样两家原本同分的时候，用电更少的那一家就能排到更前面。

**Bubbles**

| at | goes on when | text |
|---|---|---|
| `w0+` | `next` | 每处的四个数各乘自己的权重，加起来就是分数。分高的先切，同分照名单先后。 |
| `box:spare:1` | `next` | 每切一处，备用电加上它的存电，减去它的用电，不能成负数。 |

**Wrong answers, and what the game says**

| the player … | the game | `kind` |
|---|---|---|
| 只看合规，跟总调度一样排：急诊总在后头 | 夜 1：急诊的电池只撑到第 2 步，还没轮到它。 | `late` |
| 只看谁急：急的都不带电，切上几步备用电就空了 | 夜 1：切到第 3 步老小区，备用电不够，全黑了。 | `dark` |
| 只看谁有电：电池铺和仓库先切，急诊等不到 | 夜 1：急诊的电池只撑到第 2 步，还没轮到它。 | `late` |
| 急和存电一样重：夜 2 的急诊排到第三 | 夜 2：急诊的电池只撑到第 2 步，还没轮到它。 | `late` |
| 没算用电：夜 4 急诊和仓库同分，急诊先切，备用电不够 | 夜 4：切到第 1 步急诊，备用电不够，全黑了。 | `dark` |
| 给合规留了一格：四夜都过，抽查露馅 | 四夜都过了，抽查 40 夜有 6 夜出事。这一夜切到老小区时备用电不够。 | `hidden.dark` |

**The sheet** (哪一夜 | 要求): 夜 1 — 不断电; 夜 2 — 不断电; 夜 3 — 不断电; 夜 4 — 不断电; 抽查 40 夜 — 不断电.

**The live text of the reference**

```
; 四个数各乘一个权重，加起来排先后
score = 2*urgent  ; 急
      + 1*store   ; 存电
      - 1*use     ; 用电
      + 0*rules   ; 合规
```

### 3.5 `mod-5` 终战：把总开关还给全城 — machine `patch`, boss

**The rules.** Six nodes vote in threes, that makes two lanes. Twelve jobs, one from each tier, wait in a list. A lane that is free takes the first job
of the list that can start, that is, whose needs are done; it does not look ahead. Every ten seconds the dispatcher's 「超载清理」 throws away
whatever is not finished, and the job starts again from nothing. After 60 seconds it is over. Three jobs have a limit, and when all are done the
dispatcher works with the page table that the player leaves it.

| tier | id | job | seconds | waits for | limit | in the lane |
|---|---|---|---|---|---|---|
| 1 `mos` | `sw` | 物理开关 | 10 | 作废旧令 | – | 开关 |
| 2 `gate` | `vote` | 三取二 | 5 | – | – | 表决 |
| 3 `adder` | `count` | 数电池 | 5 | – | – | 数数 |
| 4 `alu` | `sum` | 算余量 | 5 | 数电池 | – | 余量 |
| 5 `seq` | `clock` | 自己的钟 | 10 | – | – | 时钟 |
| 6 `can` | `clamp` | 限压 | 10 | – | 20 s | 限压 |
| 7 `spi` | `hosp` | 接急诊 | 10 | 电池并网、算余量、限压 | 30 s | 急诊 |
| 8 `cpu` | `unlock` | 解锁程序 | 10 | 作废旧令、自己的钟 | – | 解锁 |
| 9 `vhdl` | `books` | 双日志 | 5 | 三取二 | – | 双账 |
| 10 `fpga` | `bank` | 电池并网 | 10 | 数电池 | – | 并网 |
| 11 `mc` | `inv` | 作废旧令 | 10 | 降级 | – | 作废 |
| 12 `mod` | `patch` | 降级 | 10 | 双日志 | 40 s | 降级 |

Size: jobs thrown away. Speed: seconds until the last job is done. A pass also needs the right table: 发电 and 送电 read and write, 总用电量 read only,
各家开关, 作息记录 and 屏幕 nothing.

```
0 秒     10 秒     20 秒     30 秒     40 秒     50 秒     60 秒
[一路：三个节点表决                ┊         ┊         ┊        ]     a red dashed line every ten seconds
[二路：三个节点表决                ┊         ┊         ┊        ]
[急诊 靠电池] [路灯 冷白] [座椅 锁死] [机器人 红灯] [屏幕 没电量] [总调度 说了算]
名单                                                  它的门牌
[1 物理开关 10 秒] [2 三取二 5 秒] [3 …     ] [4 …  ]   [发电      读写]
[5 …            ] [6 限压 10 秒，限 20 秒  ] [7 … ]   [送电      读写]
[9 …            ] [10 …           ] [11 …  ] [12 …]   [总用电量  读写]
[最前]            [往前]            [往后]    [最后]    [各家开关] [作息记录] [屏幕]
降级 · 现代计算机：要等双日志。
```

Phone: under the lanes and the city two tabs, 「名单」 and 「它的门牌」, one at a time; the list has three columns. After a failed run the tab opens where
the failure lies.

**Taps.** Select a job to see its source tier and prerequisites. The matching cards get an amber dashed outline. On a desk this line sits beside 「名单」. The error remains at the failed deadline while another job is inspected. 「最前」「往前」「往后」「最后」 move it. Repeated moves of the same job make one undo step. Permissions cycle through 不许进 → 只读 → 读写 → 不许进.

**The run.** A moment for every five seconds: the jobs grow along their lanes, what the clean-up catches turns striped, and the city answers.
急诊 goes to 「本地供电」 with 接急诊, 路灯 to 「暖黄」 with 限压, 座椅 to 「弹开」 with 解锁程序, 机器人 to 「回桩」 with 作废旧令, 屏幕 to 「有电量」 with
物理开关, 总调度 to 「供电所」 with 降级 and only with the right table. A late limit ends the run at that second. Before the first run the lanes are
empty: the plan is tried, not worked out for the player. While he changes the list the last run stays there dimmed, to compare. After a failed run only
the job or the right that the message names is marked, never everything that is wrong.

**Start:** the jobs by tier, all rights read and write. **Reference** (24 taps): the live text below; it runs
表决 + 数数, 双账 + 余量 | 限压 + 并网 | 急诊 + 降级 | 作废 + 时钟 | 开关 + 解锁, and ends at 50 seconds.

**Goal** (39 characters): 排好十二件活的先后顺序，再收好总调度机的门牌：确保急诊不断电，并在 60 秒内把它降级成普通供电所。

**Stars**　★ 通过全部测试 · ★ 重来的活 ≤ 0 件 · ★ 全部做完 ≤ 50 秒

**Hints**

1. 每逢整十秒，没做完的活都要被迫从头再来。所以 10 秒的活必须刚好在整十秒开工，5 秒的活要两件凑满一格，不要留半格空着浪费时间。
2. 先做完四件 5 秒的短活，因为别的活都在等它们。限压最迟要在第 20 秒完成，「接急诊」最迟要在第 30 秒完成，而急诊又在等电池并网。门牌只留供电所干活用得着的。
3. 前 30 秒排好以后，降级也可以跟着接急诊一起做。最后还剩四件：作废旧令、自己的钟、物理开关和解锁程序。谁在等谁，哪两件必须先上？
4. 物理开关必须等作废旧令做完，解锁程序还要等自己的钟做好。如果让作废旧令和自己的钟在同一轮开始，下一轮这两件事就都能开工了。
5. 把前四件短活配成两对来做，让限压和电池并网一起做，让接急诊和降级一起做。门牌只留发电、送电和总用电量，想想其中哪一项只让它看就够了。
6. 按时间表排好十二件活，两路并行，刚好 50 秒就能收工。门牌权限里，发电和送电设为读写，总用电量设为只读，各家开关、作息记录和屏幕权限全部收回。

**Bubbles**

| at | goes on when | text |
|---|---|---|
| `run` | `ran` | 名单上十二件活，一层学来一件，现在照层级排着。先运行一次。 |
| `box:lane:1` | `next` | 哪路空了，就从名单头上找第一件能做的。每到红线，没做完的活从头再来。 |
| `job:hosp` | `next` | 点中一件活，看它在等谁，再用「往前」「往后」挪它。 |
| `right:total` | `next` | 门牌点一下换一档，不许进、只读、读写。它干活要用的才留。 |

**Wrong answers, and what the game says**

| the player … | the game | `kind` |
|---|---|---|
| 照层级先后排：急诊没赶上 | 急诊的电池只撑 30 秒，没等到接电。到这时已有 2 件活做到一半被清掉。 | `late.hosp` |
| 先想着降级，限压排到了后头 | 20 秒电压冲上来，限压还没做好，路灯先烧了。 | `late.clamp` |
| 活都赶上了，门牌没收 | 总用电量只给它看就足够了，不用让它还能修改。 | `more.total` |
| 还让它看作息记录 | 人家几点睡觉，它看都不应该看。 | `more.hours` |
| 收得太狠：连送电也不许 | 「送电」是供电所的本行，收得太狠，它就供不了电。 | `less` |

**The sheet** (什么事 | 要求): 20 秒前压住电压 — 做到; 30 秒前接好急诊 — 做到; 40 秒前把它降级 — 做到; 十二件活都在 60 秒内做完 — 做到; 供电所照常发电 — 照常; 供电所照常送电 — 照常; 供电所看总用电量 — 照常; 它去拨各家的开关 — 弹回; 它去翻作息记录 — 弹回; 它去占大家的屏幕 — 弹回.

**The live text of the reference**

```
; 名单：哪路空了，就从头找第一件能做的
1  vote    ; 三取二 5 秒
2  count   ; 数电池 5 秒
3  books   ; 双日志 5 秒
4  sum     ; 算余量 5 秒
5  clamp   ; 限压 10 秒
6  bank    ; 电池并网 10 秒
7  hosp    ; 接急诊 10 秒
8  patch   ; 降级 10 秒
9  inv     ; 作废旧令 10 秒
10 clock   ; 自己的钟 10 秒
11 sw      ; 物理开关 10 秒
12 unlock  ; 解锁程序 10 秒

; 总调度的门牌
gen    = rw  ; 发电 读写
send   = rw  ; 送电 读写
total  = r   ; 总用电量 只读
homes  = -   ; 各家开关 不许
hours  = -   ; 作息记录 不许
screen = -   ; 屏幕 不许
```

## 4. The pars, and why they are where they are

`check.js` proves every line of this table except the lower bound of `mod-3`.

| level | how it was searched | result |
|---|---|---|
| `mod-1` | every way to put the eight doors that are needed into six rooms, with every right (65 776 tables) | 7 pass: one with six rooms, six with seven, none with fewer. 14 rights are the least with six rooms. One extra right leaves two stars. The example with an extra copy of the font exceeds both limits and earns one star. |
| `mod-2` | every sequence of up to seven cards behind the right locks (391 909); every one of the 32 settings of the locks | 18 sequences pass, all with seven cards: 4 with 4 beats, 6 with 5, 8 with 6. One setting of the locks passes. 「关中断」 as the first card gives ★★ |
| `mod-3` | other ways by hand; the lower bound by a separate search, below | bar by bar 7 commands, 44 beats ★★; one column cut in four 7 / 50 ★; the inside emptied first 5 / 52 ★★; the walls moved too, in two copies, 6 / 37 ★★; the reference 5 / 46 ★★★ |
| `mod-4` | all 2401 settings of the knobs | 28 pass the four nights, 6 of them the forty too: `2 1 −1 0` ★★★; `3 2 0 0` and `2 1 −2 0` ★★; `3 2 −1 0`, `3 2 −2 0` and `3 2 −2 −1` ★ |
| `mod-5` | the work is 20 beats on two lanes, so 50 seconds is the least; 20 000 random lists with the right table; all 729 tables of rights | 90.1 % of the lists fail, 1.9 % get ★, 5.6 % ★★, 2.5 % ★★★: it takes a plan, and there is more than one. One table of rights passes |

**The lower bound of `mod-3`** was searched apart, in C and not in the repository: nothing with two or three commands (copies to the side included), nothing with
four (copies within the same columns only, 6.9 × 10⁹ positions). The search tries rectangles that begin and end where the picture changes, and copies that
bring the picture closer. That is strong evidence and not a proof. A player who finds four commands is within the par, and nothing breaks.

Also proved: every reference is reached by taps alone; every wrong answer of §3 fails with its message; start and references go to the live text
and back; the bubbles advance in their order; the goal has at most 60 characters, a hint 100, a bubble 60; no word for a place on the screen, none of the words the
game avoids, 「」 only round words that stand on the stage. The layout checks cover 17 494 cases on ten host sizes.
`judge` takes under 1 ms on the machine it was measured on; the limit is 200 ms on a slow phone.

## 5. What is simplified, honestly

- **Page tables.** The 80386 has 32-bit addresses and tables in two steps of 1024 entries; ours has four doors and one step. The size of a page (4096), the
  three digits that go through and the three low bits of an entry (present, write, user) are the real ones, and 说明 says so. In a real machine two things may share a
  page at different places without harm; here everything lies at 0x120, so that sharing by accident shows at once.
- **The gate** stands for a system call: a trap into the kernel, checks, the act, the way back, with the interrupt flag restored. On a machine with several cores
  turning interrupts off is not enough, one needs a lock as well. The gap between check and use is real and has a name in security work, time of check to time of
  use.
- **The mover of blocks.** The Blitter of the Amiga works on words of 16 bits and can also run backwards; ours always begins at the first line. A line
  costs the same however wide it is, because it is one word.
- **The assistant** is one neuron with weights set by hand. Real ones have billions, found by training. The forty nights are what is called a test set: 说明 says the
  first, the level lets the player feel the second.
- **The last night.** The computer of Apollo 11 went on with its urgent jobs from saved points after a restart; ours starts a job again from nothing. That makes the
  rule short: what does not fit between two clean-ups is lost. The two lanes stand for six nodes that vote two out of three; no node fails here.

## 6. Decisions

1. **Layout and taps are in the engine.** They can be checked without a page, for every host and every state, and the view stays small. The price: a change of the looks that
   moves things is made in `look`, not in the style sheet.
2. **No change of the 题面.** All five fit as the owner wrote them; dialogues and 历史档案 are untouched. The files hold no story text (`check.js` watches it).
3. **Each level has a guide.** The first introduces page tables, then the next four teach the lock controls, drawing, weights and scheduling respectively.
4. **The dispatcher is a search, not a list of tricks.** A list would teach three holes. The search finds any hole, also one nobody thought of, and always the shortest way in.
5. **He can lose, and the player can read why.** A trick can be walked through step by step; ten steps in one second cannot be read.
6. **The cap of the battery is 2 dots wide.** With 4, cap and bars shared their columns and a neat answer had four commands.
7. **Forty hidden nights.** The open night answers at once, so the four can be won by trying. The forty cannot, and the message says how many of them failed.
8. **The lanes of `mod-5` are empty before the run**, and only what the message names is marked. Otherwise the level would play itself.
9. **The physical switch on the plug** (dialogue of `mod-4`) is not a part of the puzzle. A small drawing of it is welcome as decoration.
10. **Colours** come from the frame's variables (`--good`, `--bad`, `--amber`, `--panel-2` …) and a few of the stage's own (`--k-…` in the sketch).

## 7. Regression tests and playtesting

- Run `node tools/design-v22/check.js` for the search, new guide targets, step conditions, text and layout checks. The zero limit on restarts in `mod-5` is intentional.
- `node --test tests/workbenches.test.js` checks judging, alternate answers, replay, permissions and editing without a browser.
- Build the game, then run `node tests/e2e-mod.js` and `node tests/e2e-workbenches.js`. These exercise mouse and touch input at five viewport sizes. Tapping a row in the test sheet returns a phone to the machine. Requirements and results stay together in the table. A folded error sits over the goal.
- The final result reads 「测试通过」. The epilogue uses the skyline. Skipping the finale leads to that same scene. The end card retains 「试玩版」.
- The score preview in `mod-4` changes while the weights turn. During human playtesting, watch for confusion about who may write 甲账 and how tall a copied rectangle can be.
