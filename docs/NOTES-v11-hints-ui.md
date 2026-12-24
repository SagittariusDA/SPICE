# v1.1 hints-ui: hint card, part info tooltip, run pacing

Three pieces of playtest feedback:

1. 「每个门电路的NAND当量和延迟也都应该在hover的时候显示。」
2. 「查看hint点击按钮不应该直接显示下一个hint，有时候想要重新看一下已经显示的hint，而不是看新的hint。」
3. 「检测电路是否全部正确的速度要保证全部检查结束不超过两秒钟…应该根据行数调整速度。」

## What changed

### Hint card (src/ui.js: updateHintBtn, onHint, closeHintCard, revealHint, scrollHintCard, renderHintCard)
- The 「提示」 button only opens and closes the card (`hint-card`). It never reveals a hint.
- The card: header 「提示 k/n」 + ✕ (`hint-close`); the revealed hints as a numbered list that scrolls inside the
  card; a button 「看第 k+1 条提示」 (`hint-next`) while hints remain. With nothing revealed the list is replaced by
  「提示一共 n 条，从浅到深。先自己想想，卡住了再看。」; after the last one a muted 「这是最后一条提示了。」.
- The new hint keeps the `new` highlight and is scrolled into view (the end of the list, or the hint's first line
  when it is taller than the card). A re-read hint is not highlighted.
- Unchanged: the k/n counter on the button, frontCard / layoutCards with the fail card, the phone layouts, Esc,
  closing when 「运行测试」 starts, `debug.state().hintsShown` = revealed count (reset per level visit, as before).
- The button's title is now 「提示（打开提示卡：看过的可以再看，要不要看新的由你决定）」; it carries `aria-expanded`.
- Manual (怎么玩, last paragraph): hints already seen stay in the card; 「看下一条提示」 gives a new one; from light
  to deep, the last one points the way. The same paragraph now also says how to see a part's NAND 当量 and 延迟
  (hover; on touch: long-press in the 零件栏 or select the part), because long-press is otherwise undiscoverable.

### Part info tooltip (src/ui.js `PartTip`, src/editor.js `hover` event, src/styles/hints-ui.css)
- One floating card `part-tip` (appended to `<body>`, `position:fixed`, `pointer-events:none`).
  Content: name + type (与非门 NAND); for gate-mode parts 「NAND 当量 n · 延迟 n 级」 from `SPICE.LIB[type].cost/.delay`;
  the one-line desc. Switch-mode parts (NMOS, PMOS, R): name + desc only. IN / OUT / VDD / GND: no tooltip (the
  input switch is clicked all the time; a card popping up next to it each time is noise).
- Mouse: 250 ms over a 零件栏 button (tooltip below it) or over a placed part (tooltip above it, anchored on the
  part's box + 10 px, so it covers neither the part nor the cursor). Falls back to the other side / left / right
  and is clamped to the window.
- Touch: a 450 ms long-press on a 零件栏 button shows the tip; the release places nothing (the click that ends
  the press is swallowed once; the browser's context menu is suppressed). It stays about 3 s. Sliding the finger
  more than 10 px (scrolling the 零件栏) cancels the press. A tap on a placed part (selecting it, or already
  selected) shows the tip below the part (the ✕ badge is above) until it is deselected or 3 s pass.
- Hidden by: leaving, any press anywhere (so drags and wiring), wheel, scroll, key press, resize, window blur,
  any edit of the circuit, 「运行测试」, leaving the level, and any overlay being added (toasts excepted).
- The 零件栏 buttons lost their `title` attribute (the browser tooltip would double up); `aria-label` stays.
- Editor: `_hoverAt` now ends with `_emitHover(...)`: `onEvent('hover', { kind:'comp', id, type, clientX, clientY })`
  when the part under the mouse changes (a pin counts as its part), `null` when nothing is hovered, on
  pointerleave, on every pointerdown and on wheel; reported again by the `_hoverAt` call that already follows
  the release. The UI does not need per-frame positions: it anchors on `ed.getScreenRect('comp:<id>')`.

### Run pacing (src/ui.js runInner, Sound)
- Row step = `min(300, 1600 / rows)` ms, 60/40 inside the row as before. Waits aim at one clock started when the
  stepping starts, so timer lag does not add up over 16 rows.
- Closing pause = `min(420, 1900 − elapsed)` ms: 420 ms up to 4 rows, about 300 ms from 6 rows on.
  **This differs from the contract's "then the 420 ms pause"**: 16 × 100 + 420 = 2020 ms plus rendering is over
  the player's 2 s. Measured now (press → result card visible): add-3 1.93 s, gate-7 / gate-8 / add-2 1.91 s,
  gate-2 1.63 s, gate-1 1.03 s. CONTRACT §11 is updated to say this.
- Tick sound: rows shorter than 200 ms play a softer, shorter tick (`tick-soft`, gain 0.022 instead of 0.05) on
  every other row; longer rows are unchanged.

### Contract
- §7: the `hover` event. §11 Run pacing: the pause formula and the soft tick. Nothing else changed.

## How to try it
`node build.js`, open `dist/SPICE-MVP.html?unlockall=1&nostory=1`.
- Any level: press 「提示」 (opens, 0/3), 「看第 1 条提示」, close, reopen: the same hint, nothing new.
- 门电路 07: hover the 零件栏 buttons and the placed parts. On a phone (or device emulation with touch): long-press a
  零件栏 button; tap a placed part.
- 加法器 03 with the reference solution (`SPICE.UI.debug.setCircuit(SPICE.LEVELS[15].solution)`): 「运行测试」 → the
  result is up in under 2 s. 门电路 01 still steps at 300 ms a row.

## Tested
- `node --test tests/`: 136 pass.
- `node tests/e2e.js`: 327 checks pass (was 326: the "hint button reveals hint 1" check became two; the two loops
  that pressed `hint` n times now open the card and press `hint-next`).
- `node tests/e2e-hints-ui.js` (new, no `?fast`): 114 checks pass. Hint card on desktop and phone; tooltips for
  every gate-7 and mos-3 palette part against `SPICE.LIB`; placed part hover, drag, wiring, wheel, delete;
  phone long-press (real touch events through CDP), swallowed click, short tap, slide-off, touch select;
  timings for add-3, gate-7, gate-8, add-2, gate-1, gate-2 and a failing add-3 run.
- Looked at screenshots at 1440×900 and 390×844 (shots/hints-ui-*.png).

## Known issues / notes for the merge
- The timing checks need a machine that is not badly overloaded: add-3 is asserted ≤ 2.0 s (measured 1.93 s) as
  well as ≤ 2.3 s. If other suites run in parallel on the same cores, the 2.0 s check is the first to go.
- Long-press was tested with Chromium's touch emulation only. On a real iOS / Android browser the click after a
  long-press may or may not fire; both paths are handled (swallowed once, flag cleared by the next press), but
  not verified on a device.
- On a phone the long-press tooltip sits below the button, so the finger can hide part of it while pressing; it
  stays 3 s after the release. Above the button it covered the level title and the tabs, which looked worse.
- A keyboard-only player gets no tooltip (the title attribute is gone); the manual's 零件 page lists the same
  numbers.
- src/ui.js edits outside the hint / palette / runInner areas are one line each: the Sound `tick-soft` case, the
  `hover` / `select` / `change` cases of onEditorEvent, `PartTip.hide()` in teardownLevel, Esc in onKey.
- The manual says 「看下一条提示」 while the button reads 「看第 k 条提示」 (the paragraph adds 「按钮上写着第几条」).
