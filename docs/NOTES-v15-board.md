# v1.5 board notes (E5)

Branch `v15-board` (from v15-engine 41abfc0). Item E5 of docs/DESIGN-v15-seq.md §3.10 (§3.6): the clock button,
the live sequential state, 「重新上电」, 「?」 for unknown values, the board after a run; and the open issue of the
engine notes (palette icon of DLATCH). The interfaces are in **CONTRACT §7 'Clock buttons and unknown values'** and
**§8 'The live board of a sequence level'**.

## What is there

- `src/editor.js`
  - `load()` reads `level.clocks` on a `sequence` level (`this._clocks`); `_drawClockIn` draws those inputs as push
    buttons (cap with ↑ and the value, sunk and lit while 1).
  - Event `pressInput { name, down, by }`: pointer down on the button = `down: true`, release / cancel = `false`
    (`_pressClock`, `_releaseClock`, gesture mode `'press'`: no pan, no drag). Space / Enter on the focused canvas
    press the level's first clock (keydown / keyup; repeat ignored; a dashed ring marks the button). Released also on
    blur, a hidden page and `load()`. `ed.heldClock()`.
  - A second finger while a finger holds a clock is a tap (flips a plain switch), not a pinch.
  - `setSimResult`: `this._unk` for a view of the sequential engine; X is then drawn as 「?」 (lamp, wire disc, pin
    dots, in `--warn`, no flicker).
- `src/ui.js` (one block, 'v1.5 (E5): the live board of a sequence level', before `setInputsFromRow`): `isSeq`,
  `seqSig`, `seqLive`, `seqBoard`, `seqShowState`, `seqShowStep`, `onRepower`, `pressInput`, `isClockInput`. Outside
  the block, one line each: `simulateLive` (branch to `seqLive`), `onEditorEvent` (`pressInput`), the toolbar
  (`R.repower`), `setRunUi` (disables it), `runInner`'s `showRow` (`seqShowState(row.state, true)`),
  `renderLiveChip` (X → ?), `PartTip.info` / `onHover` (the clock's tip), the icon `power`, `debug.seq`.
  `partIcon`'s default branch (chips) was rewritten.
- `src/style.css`: `.toolbar.has-repower` rules (rail of a phone on its side; panel under 370 px).
- `src/i18n/zh-CN.js`: `ui.tool.repower` 「重新上电」, `ui.tool.repowerTitle` 「重新上电：存着的值全部变回未知（?）」,
  `ui.clock.tip` 「按住是 1，松开是 0」; translator notes; `text/i18n/` regenerated.
- `tests/e2e-v15-board.js` (new), `tests/fixtures/v15-seq.js` (`build({ out, extra })`: a suite's own page and
  levels; the suite adds `seqt-parts`, seq-7 with the seven new chips in its 零件栏).

## Decisions

1. **Edits keep nets too** (`SPICE.seq.keep`, the full form, as the engine notes ask): seq-1's two-NOR latch keeps
   its bit when a wire elsewhere moves. Whether the circuit changed is decided by a signature of parts and wires
   (`seqSig`), so every path that changes the circuit (canvas, 网表, 撤销, tests) is covered without touching them,
   and a moved part costs nothing.
2. **The run hands its state to the board in `showRow`** (one line in `runInner`), not after the run: the state
   then always matches what the board shows, also in the pause before the result card and when a run is aborted
   by an edit. This is the one line inside the run code that the 步骤表 work may also touch (merge: keep the call
   wherever a row is shown on the board; calling `seqShowState` twice is harmless).
3. **One mouse cannot hold CLK and flip D**, and the levels' steps do exactly that (seq-3: D changes while CLK is
   1). So: with Space held the mouse flips switches; on touch a second finger taps switches while the first holds
   the button. Not in the design text; without it those steps could not be tried by hand.
4. **Keyboard = the canvas's focus**, not a DOM button per clock: Tab to the board, Space / Enter. With two clocks
   the keys would reach only the first; no level has two. The 说明's 键盘 list does not mention it yet (a sentence
   about tier 5 in a text every player reads: left for the content agent, e.g. 「时序关：在画布上按住空格，就是按住
   时钟按钮」).
5. **「?」 is quiet** (yellow, steady): the whole board is unknown at power-on and must not look like a fault. A
   two-driver conflict keeps the red flicker.
6. **The tip of the clock button** uses the part card; touch has no such tip (a press there is a clock pulse).
7. **Toolbar**: 重新上电 between 提示 and 运行测试; phones show the icon only (aria-label and title carry the name).
   Measured: 390×844, 360×640, 844×390, 667×375, 1440×900, no overflow, 44 × 44 px or more.
8. **Palette icons**: a name of five letters or more gets a wider body and is fitted (DLATCH); chips with more than
   two outputs spread them over the body (REG4, CNT4, RAM2, ACC and the v1.4 chips ADD4 …: their third output line
   and beyond used to fall outside the picture); a clocked part's clock pin has its small triangle. Pictures only.
9. Commit trailer: as the engine notes say, the session's attribution rule.

## Left for others / open

- The 真值表 still shows `X` in 实际 on sequence levels and its row click (`setInputsFromRow`) is one step with
  several switches: E6 replaces both (`seqShowStep(k)`).
- The fail message of a sequence level is still the 真值表's (「第 n 行没通过」): E6.
- E10 (seq-1 tutorial): a clock press emits the tutorial event `toggled` like a switch.
- A press that starts on a clock button and turns into a pan is a clock pulse (by design: pointer down = 1).

## Results

- `node --test tests/`: 614 tests, 614 pass. `node tools/check-text.js`: 0 errors, 0 warnings.
- Browser suites (Chromium, one at a time): e2e-v15-board 481 / 0 (new), e2e.js 993 / 0, e2e-board 252 / 0,
  e2e-v14-board 276 / 0, e2e-v13-ui 139 / 0, e2e-overlays 184 / 0, e2e-keyboard 122 / 0, e2e-lastrow 1784 / 0,
  e2e-v15-chips 126 / 0. (e2e.js, e2e-board, e2e-v14-board and e2e-v13-ui ran before the last one-line change in
  editor.js, a call removed that does nothing without a held clock button; the other five ran after it.)
